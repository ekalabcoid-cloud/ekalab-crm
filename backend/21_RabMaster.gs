/**
 * MASTER KATALOG PENAWARAN & RAB (Fase 4)
 * - Migrasi master dari DB "Ekalab Penawaran & RAB" (hanya dibaca), idempoten, aman diulang.
 *   HPP / harga standar yang sudah diisi di v4 tidak ditimpa lagi oleh sumber.
 * - Aksi 'rab.master': satu paket master ringkas untuk editor penawaran (di-cache, disensor per peran).
 *
 * Cara pakai (editor Apps Script):
 *   1. Script Properties: RAB_SUMBER_ID = ID spreadsheet DB Penawaran & RAB.
 *   2. Jalankan setupAplikasi()  → tab baru (M_*, Penawaran, dst.) dibuat.
 *   3. Jalankan migrasiRabPindai() → laporan di Log eksekusi (tidak menulis apa pun).
 *   4. Jalankan migrasiRabSalin()  → master tersalin. Boleh diulang.
 */
var TAB_RAB_MASTER = ['M_Matriks', 'M_Regulasi', 'M_Parameter', 'M_Regulasi_Parameter', 'M_Paket_Jasa', 'M_Komponen_Biaya', 'M_Ketentuan', 'M_Lab_Subkon', 'Usulan_Parameter'];
JAGA_BILA_ISI.M_Parameter = ['HPP', 'Harga_Standar', 'Metode_Analisis', 'Pelaksana', 'Lab_Subkon', 'Lama_Uji_Hari', 'Diperbarui_Oleh', 'Diperbarui_Pada'];
JAGA_BILA_ISI.M_Regulasi_Parameter = ['Wajib'];   // tanda Pendukung tidak kembali menjadi wajib
JAGA_BILA_ISI.M_Paket_Jasa = ['HPP', 'Harga_Standar', 'Siklus_Bulan'];
JAGA_BILA_ISI.M_Komponen_Biaya = ['Tarif_HPP', 'Harga_Jual_Standar'];
/** Pengaturan yang disalin dari DB RAB bila di v4 masih kosong / masih nilai bawaan. */
var PENGATURAN_DARI_RAB = ['MARGIN_MIN', 'MARGIN_TIER2', 'MARGIN_TARGET', 'PPN_PERSEN', 'PPH_PERSEN', 'FEE_DEFAULT_PERSEN', 'LAMA_ANALISA_HARI', 'NAMA_PERUSAHAAN', 'KOP_ALAMAT', 'KOTA_SURAT',
  'PENANDATANGAN_DEFAULT', 'REKENING_TEXT', 'KONTAK_MARKETING', 'LOGO_FILE_ID'];

function sumberRab_() {
  var id = String(prop_('RAB_SUMBER_ID')).trim(), m = id.match(/\/d\/([A-Za-z0-9_-]{20,})/); if (m) id = m[1];
  if (!id) throw new Error('Isi Script Properties RAB_SUMBER_ID dengan ID spreadsheet DB Penawaran & RAB.');
  if (id === prop_('SPREADSHEET_ID')) throw new Error('RAB_SUMBER_ID sama dengan database v4. Masukkan ID spreadsheet DB RAB.');
  return SpreadsheetApp.openById(id);
}
function kodeKat2_(v) { var s = teks_(v); if (!s || /^all$/i.test(s)) return s ? 'ALL' : ''; var n = parseInt(s, 10); return isNaN(n) ? s : ('0' + n).slice(-2); }
function normalRab_(t, rows) {
  rows.forEach(function (r) {
    if (r.Kategori_CRM !== undefined) r.Kategori_CRM = kodeKat2_(r.Kategori_CRM);
    if (r.Kategori_CRM_Default !== undefined) r.Kategori_CRM_Default = kodeKat2_(r.Kategori_CRM_Default);
    if (r.Aktif !== undefined && teks_(r.Aktif) === '') r.Aktif = 'Y';
  });
  return rows;
}
function bacaSumberRab_(src, t) { var s = bacaSumber_(src, t); if (s) normalRab_(t, s.rows); return s; }

function migrasiRabPindai() {
  var src = sumberRab_(), hasil = [];
  TAB_RAB_MASTER.forEach(function (t) {
    var s = bacaSumberRab_(src, t);
    hasil.push(s ? rencanaTab_(t, s).lap : { tab: t, catatan: 'Tidak ada di DB RAB (dilewati).' });
  });
  hasil.push({ tab: 'Pengaturan', akanDiisi: rencanaPengaturanRab_(src).map(function (x) { return x[0]; }) });
  hasil.forEach(function (l) { Logger.log(JSON.stringify(l)); });
  Logger.log('Pindai selesai. Tidak ada data yang ditulis. Jalankan migrasiRabSalin() untuk menyalin.');
  return hasil;
}

function migrasiRabSalin() {
  var l = LockService.getScriptLock(); if (!l.tryLock(30000)) throw new Error('Sedang ada proses lain. Coba lagi.');
  try {
    var src = sumberRab_(), lap = [];
    TAB_RAB_MASTER.forEach(function (t) { var s = bacaSumberRab_(src, t); if (s) lap.push(tulisRencana_(t, s)); });
    var isi = rencanaPengaturanRab_(src);
    isi.forEach(function (x) { setPengaturanLangsung_(x[0], x[1]); });
    if (isi.length) Logger.log('Pengaturan diisi dari DB RAB: ' + isi.map(function (x) { return x[0]; }).join(', '));
    bersihkanCache();
    Logger.log('Migrasi master RAB selesai. Cache dibersihkan.');
    return lap;
  } finally { l.releaseLock(); }
}

/** [key, nilai] yang akan diisi: hanya bila v4 kosong atau masih sama dengan nilai bawaan. */
function rencanaPengaturanRab_(src) {
  var sh = src.getSheetByName('Pengaturan'); if (!sh || sh.getLastRow() < 2) return [];
  var v = sh.getRange(1, 1, sh.getLastRow(), 2).getValues(), rab = {};
  v.slice(1).forEach(function (r) { rab[teks_(r[0])] = r[1]; });
  var bawaan = {}; PENGATURAN_BAWAAN.forEach(function (r) { bawaan[r[0]] = r[1]; });
  var kini = {}; muatTabel_('Pengaturan').rows.forEach(function (r) { kini[teks_(r.Setting_Key)] = teks_(r.Setting_Value); });
  return PENGATURAN_DARI_RAB.filter(function (k) {
    var nilai = teks_(rab[k]); if (nilai === '') return false;
    return (kini[k] === undefined || kini[k] === '' || kini[k] === teks_(bawaan[k])) && kini[k] !== nilai;
  }).map(function (k) { return [k, teks_(rab[k])]; });
}

// ---------- hak akses harga ----------
var PERAN_RAB = PERAN_QL;
/** Boleh melihat HPP, margin rinci, dan RAB internal. */
var PERAN_LIHAT_HPP = ['SPV_SALES', 'SPV', 'KEPALA_CABANG', 'MANAGER_SALES', 'DIREKTUR', 'FINANCE', 'ADMIN', 'SUPERADMIN'];
function lihatHpp_(u) { return punyaPeran_(u, PERAN_LIHAT_HPP); }

function aktif_(r) { var a = teks_(r.Aktif).toUpperCase(); return a !== 'N' && a !== 'TIDAK'; }
function nomor_(v) { var n = Number(v); return isNaN(n) ? 0 : n; }

function cfgRab_() {
  return { MARGIN_MIN: nomor_(pengaturan_('MARGIN_MIN', '40')), MARGIN_TIER2: nomor_(pengaturan_('MARGIN_TIER2', '35')), MARGIN_DIREKTUR: nomor_(pengaturan_('MARGIN_DIREKTUR', '31')), MARGIN_TARGET: nomor_(pengaturan_('MARGIN_TARGET', '50')),
    POTONGAN_SPV_MAKS: nomor_(pengaturan_('POTONGAN_SPV_MAKS', '10')), PPN_PERSEN: nomor_(pengaturan_('PPN_PERSEN', '11')), PPH_PERSEN: nomor_(pengaturan_('PPH_PERSEN', '2')),
    FEE_DEFAULT_PERSEN: nomor_(pengaturan_('FEE_DEFAULT_PERSEN', '0')), ISO: 1, BATAS_SALES: 1 };
}

/**
 * Master lengkap untuk mesin hitung (server). Bentuk sama dengan yang dikirim ke klien,
 * hanya klien menerima versi tersensor.
 */
function masterRab_() {
  return {
    matriks: DB.all('M_Matriks').filter(aktif_).map(function (r) { return { Kode_Matriks: teks_(r.Kode_Matriks), Nama_Matriks: r.Nama_Matriks, Kategori_CRM_Default: r.Kategori_CRM_Default, Metode_Sampling: r.Metode_Sampling, Satuan_Default: r.Satuan_Default || 'Titik' }; }),
    regulasi: DB.all('M_Regulasi').filter(aktif_).map(function (r) { return { ID_Regulasi: teks_(r.ID_Regulasi), Nama_Sheet_LHU: r.Nama_Sheet_LHU, Kode_Matriks: teks_(r.Kode_Matriks), Judul_Regulasi: r.Judul_Regulasi, Wilayah: r.Wilayah,
      Perusahaan: teks_(r.Perusahaan) || undefined, Nomor_Pertek: teks_(r.Nomor_Pertek) || undefined, Tanggal_Pertek: teks_(r.Tanggal_Pertek) || undefined, Status_Pertek: teks_(r.Status_Pertek) || undefined, Dibuat_Oleh: teks_(r.Dibuat_Oleh) || undefined,
      Catatan: teks_(r.Status_Pertek) === 'Perbaiki' ? teks_(r.Catatan_Baku_Mutu) : undefined }; }),
    parameter: DB.all('M_Parameter').filter(function (r) { return aktif_(r) || teks_(r.Aktif) === 'Usulan'; }).map(function (r) {
      return { ID_Parameter: teks_(r.ID_Parameter), Nama_Parameter: r.Nama_Parameter, Satuan: r.Satuan, Metode_Analisis: r.Metode_Analisis, Terakreditasi: r.Terakreditasi, Insitu: r.Insitu,
        Pelaksana: r.Pelaksana, Lab_Subkon: r.Lab_Subkon, HPP: nomor_(r.HPP), Harga_Standar: nomor_(r.Harga_Standar), Aktif: r.Aktif };
    }),
    regParam: DB.all('M_Regulasi_Parameter').map(function (r) { return [teks_(r.ID_Regulasi), teks_(r.ID_Parameter), nomor_(r.Urutan) || 999, teks_(r.Waktu_Pengukuran), teks_(r.Baku_Mutu), teks_(r.Wajib) || 'Opsional']; }),
    paket: DB.all('M_Paket_Jasa').filter(aktif_).map(function (r) { return { ID_Paket: teks_(r.ID_Paket), Kategori_CRM: r.Kategori_CRM, Nama_Paket: r.Nama_Paket, Deskripsi_Default: r.Deskripsi_Default, Satuan: r.Satuan, HPP: nomor_(r.HPP), Harga_Standar: nomor_(r.Harga_Standar), Siklus_Bulan: nomor_(r.Siklus_Bulan) }; }),
    komponen: DB.all('M_Komponen_Biaya').filter(aktif_).map(function (r) { return { Kode: teks_(r.Kode), Nama: r.Nama, Kelompok: r.Kelompok, Satuan_1: r.Satuan_1, Satuan_2: r.Satuan_2, Tarif_HPP: nomor_(r.Tarif_HPP), Harga_Jual_Standar: nomor_(r.Harga_Jual_Standar), Tipe: r.Tipe || 'Nominal' }; }),
    ketentuan: DB.all('M_Ketentuan').filter(function (r) { return teks_(r.Teks); }).map(function (r) { return { ID: teks_(r.ID), Kategori_CRM: teks_(r.Kategori_CRM) || 'ALL', Urutan: nomor_(r.Urutan), Teks: r.Teks, Default: teks_(r.Default) !== 'N' }; })
      .sort(function (a, b) { return a.Urutan - b.Urutan; }),
    tarif: DB.allBila('M_Tarif_Daerah').filter(aktif_).map(function (r) { var o = { Kode: teks_(r.Kode), Provinsi: teks_(r.Provinsi) }; SKEMA.M_Tarif_Daerah.kolom.slice(2, -1).forEach(function (k) { o[k] = nomor_(r[k]); }); return o; }),
    kargo: DB.allBila('M_Tarif_Kargo').filter(aktif_).map(function (r) {
      return { Kode: teks_(r.Kode), Prov: teks_(r.Kode_Provinsi), Tujuan: teks_(r.Tujuan), Kab: teks_(r.Kabupaten), Darat: nomor_(r.Darat_Per_Kg), Darat_Min: nomor_(r.Darat_Min_Kg), Darat_Hari: teks_(r.Darat_Hari),
        Udara: nomor_(r.Udara_Per_Kg), Udara_Min: nomor_(r.Udara_Min_Kg), Udara_Hari: teks_(r.Udara_Hari) };
    }),
    aturanOps: DB.allBila('M_Aturan_Ops').reduce(function (o, r) { o[teks_(r.Kode)] = nomor_(r.Nilai); return o; }, {}),
    lab: DB.all('M_Lab_Subkon').map(function (r) { return { ID: teks_(r.ID), Nama_Lab: r.Nama_Lab }; })
  };
}

/** Sensor master untuk peran tanpa hak HPP: buang HPP & tarif internal. Komponen "Lain-lain" (fee) disembunyikan. */
function sensorMaster_(u, m) {
  if (lihatHpp_(u)) return m;
  m.parameter.forEach(function (p) { delete p.HPP; });
  m.paket.forEach(function (p) { delete p.HPP; });
  m.komponen = m.komponen.filter(function (k) { return k.Kelompok !== 'Lain-lain'; });
  m.komponen.forEach(function (k) { delete k.Tarif_HPP; });
  m.tarif = m.tarif.map(function (d) { return { Kode: d.Kode, Provinsi: d.Provinsi, adaTiket: d.Tiket_PP > 0, adaKargo: d.Kargo_Per_Kg > 0 }; });   // sales memilih provinsi tanpa melihat tarifnya
  m.kargo.forEach(function (k) { k.adaDarat = k.Darat > 0; k.adaUdara = k.Udara > 0; delete k.Darat; delete k.Udara; });
  delete m.aturanOps;
  return m;
}

aksi('rab.master', { cache: true, roles: PERAN_RAB, fn: function (ctx) {
  var m = saringPertek_(ctx.user, sensorMaster_(ctx.user, masterRab_())); m.pertek = true;
  m.cfg = cfgRab_(); if (!lihatHpp_(ctx.user)) m.cfg = { PPN_PERSEN: m.cfg.PPN_PERSEN, ISO: m.cfg.ISO, BATAS_SALES: m.cfg.BATAS_SALES };   // batas margin tidak dikirim ke sales
  m.lihatHpp = lihatHpp_(ctx.user); m.biayaSales = true; m.wajibBiaya = true;                // sales boleh menambah biaya RAB sendiri (f5o)
  m.kosong = !m.regulasi.length && !m.paket.length;
  m.dok = dokSt_(false);
  return m;
} });
