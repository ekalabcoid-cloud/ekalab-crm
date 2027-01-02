/**
 * MASTER DATA (setara menu Master Data EkalabRAB) — grid per tab, tambah baris, kenaikan massal, impor/ekspor Excel
 * (berkas dibaca di peramban, server hanya menerima baris), parameter per regulasi, dan usulan parameter dari sales.
 *   Lihat          : PERAN_BIAYA (Superadmin, Admin, Direktur, Manajer Teknis, Manajer Sales, Finance)
 *   Ubah teknis+HPP: PERAN_UBAH_HPP (Superadmin, Admin, Direktur, Manajer Teknis)
 *   Ubah harga jual & ketentuan penawaran: PERAN_UBAH_HARGA (Superadmin, Admin, Direktur)
 *   Manajer Teknis tidak menerima kolom harga jual dan komponen fee (Lain-lain).
 */
var KELOLA_MASTER = {
  M_Parameter: { judul: 'Parameter & HPP', key: 'ID_Parameter', awalan: 'PAR', nama: 'Nama_Parameter', harga: ['Harga_Standar'], ro: ['Sumber', 'Diperbarui_Oleh', 'Diperbarui_Pada'], sembunyi: ['Kunci_Impor'] },
  M_Regulasi: { judul: 'Regulasi', key: 'ID_Regulasi', awalan: 'REG', nama: 'Judul_Regulasi', ro: ['Status_Impor', 'Status_Pertek'], sembunyi: ['Tanggal_Pertek', 'Link_Dokumen', 'Dibuat_Oleh'] },
  M_Matriks: { judul: 'Matriks', key: 'Kode_Matriks', manual: true, nama: 'Nama_Matriks' },
  M_Paket_Jasa: { judul: 'Paket Jasa', key: 'ID_Paket', awalan: 'PJ', nama: 'Nama_Paket', harga: ['Harga_Standar'] },
  M_Komponen_Biaya: { judul: 'Komponen Biaya', key: 'Kode', manual: true, nama: 'Nama', harga: ['Harga_Jual_Standar'] },
  M_Tarif_Daerah: { judul: 'Tarif Operasional', key: 'Kode', manual: true, nama: 'Provinsi' },
  M_Tarif_Kargo: { judul: 'Tarif Kargo', key: 'Kode', manual: true, nama: 'Tujuan' },
  M_Aturan_Ops: { judul: 'Aturan Operasional', key: 'Kode', manual: true, nama: 'Nama' },
  M_Ketentuan: { judul: 'Ketentuan', key: 'ID', awalan: 'KET', nama: 'Teks', komersial: true },
  M_Lab_Subkon: { judul: 'Lab Subkon', key: 'ID', awalan: 'LAB', nama: 'Nama_Lab', ro: ['Kontak_Json', 'Rekening_Json'] },
  Usulan_Parameter: { judul: 'Usulan Parameter', key: 'ID', baca: true }
};
JAGA_BILA_ISI.M_Lab_Subkon = ['Nama_Lab', 'Kontak', 'Catatan'];   // isian v4 tidak ditimpa migrasi ulang DB RAB
var KOLOM_ANGKA_MASTER = ['HPP', 'Harga_Standar', 'Tarif_HPP', 'Harga_Jual_Standar', 'Siklus_Bulan', 'Lama_Uji_Hari', 'Urutan', 'Nilai']
  .concat(SKEMA.M_Tarif_Daerah.kolom.slice(2, -1), ['Darat_Per_Kg', 'Darat_Min_Kg', 'Udara_Per_Kg', 'Udara_Min_Kg']);

function hakMaster_(u) { var h = hakBiaya_(u); h.teknis = h.hpp; return h; }
function konfMaster_(tabel) { var k = KELOLA_MASTER[tabel]; if (!k) throw tolak_('Tabel master tidak dikenal.'); return k; }
function kolomMaster_(tabel, hak) {
  var k = konfMaster_(tabel), semua = SKEMA[tabel].kolom.slice();
  try { muatTabel_(tabel).head.forEach(function (h) { if (h && semua.indexOf(h) < 0) semua.push(h); }); } catch (e) { }
  return semua.filter(function (c) { return (k.sembunyi || []).indexOf(c) < 0 && (hak.lihatHarga || (k.harga || []).indexOf(c) < 0); });
}
function bolehUbahKolom_(tabel, kol, hak) {
  var k = konfMaster_(tabel);
  if (k.baca || (k.ro || []).indexOf(kol) > -1) return false;
  if ((k.harga || []).indexOf(kol) > -1 || k.komersial) return hak.harga;
  return hak.teknis;
}
function barisTampakMaster_(tabel, r, hak) { return hak.lihatHarga || tabel !== 'M_Komponen_Biaya' || r.Kelompok !== 'Lain-lain'; }

aksi('master.tabel', { cache: true, roles: PERAN_BIAYA, fn: function (ctx, p) {
  var hak = hakMaster_(ctx.user), tabel = teks_(p.tabel) || 'M_Parameter', k = konfMaster_(tabel), kol = kolomMaster_(tabel, hak);
  var rows = DB.allBila(tabel).filter(function (r) { return barisTampakMaster_(tabel, r, hak); }).map(function (r) { var o = {}; kol.forEach(function (c) { o[c] = r[c] === undefined ? '' : r[c]; }); return o; });
  if (tabel === 'Usulan_Parameter') rows.reverse();
  var info = {};
  if (tabel === 'M_Regulasi') DB.all(tabel).forEach(function (r) { if (teks_(r.Status_Pertek)) info[teks_(r.ID_Regulasi)] = { tgl: teks_(r.Tanggal_Pertek), link: teks_(r.Link_Dokumen), oleh: teks_(r.Dibuat_Oleh) }; });
  return { tunggu: tungguTeknis_(ctx.user), pertek: info, tabel: tabel, key: k.key, manual: !!k.manual, kolom: kol, ubah: kol.filter(function (c) { return bolehUbahKolom_(tabel, c, hak); }),
    tambah: !k.baca && (k.komersial ? hak.harga : hak.teknis), angka: KOLOM_ANGKA_MASTER, hak: hak, rows: rows, lab: DB.all('M_Lab_Subkon').map(function (r) { return teks_(r.Nama_Lab); }).filter(String).sort(),
    tabs: Object.keys(KELOLA_MASTER).map(function (t) { return [t, KELOLA_MASTER[t].judul]; }) };
} });

aksi('master.simpan', { tulis: true, roles: PERAN_BIAYA, fn: function (ctx, p) {
  var u = ctx.user, hak = hakMaster_(u), tabel = teks_(p.tabel), k = konfMaster_(tabel), rows = p.rows || [], ts = sekarang_(), upd = 0, baru = [];
  if (k.baca) throw tolak_('Tab ini tidak bisa diubah langsung.');
  if (!rows.length) throw tolak_('Tidak ada perubahan.');
  if (rows.length > 2000) throw tolak_('Maksimal 2000 baris sekali simpan.');
  DB.pastikanTab(tabel); if (tabel === 'M_Regulasi') DB.pastikanKolom(tabel, KOLOM_PERTEK);
  var kol = SKEMA[tabel].kolom, dipakai = {};
  rows.forEach(function (src, n) {
    var id = teks_(src[k.key]), lama = id ? DB.get(tabel, id) : null, patch = {}, label = teks_(src[k.nama]) || id || ('baris ' + (n + 1));
    kol.forEach(function (c) {
      if (c === k.key || !(c in src) || !bolehUbahKolom_(tabel, c, hak)) return;
      var v = src[c];
      if (KOLOM_ANGKA_MASTER.indexOf(c) > -1) {
        v = v === '' || v === null || v === undefined ? '' : typeof v === 'number' ? v : Number(String(v).replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.'));
        if (v !== '' && (isNaN(v) || v < 0)) throw tolak_('Kolom ' + c.replace(/_/g, ' ') + ' pada "' + label + '" harus angka ≥ 0.');
      } else v = teks_(v);
      if (!lama || String(lama[c]) !== String(v)) patch[c] = v;
    });
    if (lama) {
      if (!Object.keys(patch).length) return;
      if (tabel === 'M_Parameter') { patch.Diperbarui_Oleh = u.nama; patch.Diperbarui_Pada = ts; }
      if (tabel === 'M_Lab_Subkon' && patch.Nama_Lab !== undefined) { if (!patch.Nama_Lab) throw tolak_('Nama lab wajib diisi.'); gantiNamaLab_(lama.Nama_Lab, patch.Nama_Lab, u); }
      DB.update(tabel, id, patch); upd++;
      if (tabel === 'M_Parameter') sebarHargaIso_(lama, patch, u);
      return;
    }
    // baris baru
    if (!(k.komersial ? hak.harga : hak.teknis)) throw galat_('FORBIDDEN', 'Peran Anda tidak boleh menambah data di tab ' + k.judul + '.');
    if (!teks_(src[k.nama])) throw tolak_('Baris baru di tab ' + k.judul + ' wajib mengisi ' + k.nama.replace(/_/g, ' ') + '.');
    if (k.manual) { if (!id) throw tolak_('Baris baru wajib mengisi ' + k.key.replace(/_/g, ' ') + '.'); }
    else if (!id) id = k.awalan + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
    if (dipakai[id]) throw tolak_('Kode ' + id + ' dobel.'); dipakai[id] = 1;
    var o = {}; kol.forEach(function (c) { o[c] = ''; }); Object.keys(patch).forEach(function (c) { o[c] = patch[c]; });
    o[k.key] = id;
    if ('Aktif' in o && !o.Aktif) o.Aktif = 'Y';
    if (tabel === 'M_Parameter') { o.Sumber = 'v4'; o.Diperbarui_Oleh = u.nama; o.Diperbarui_Pada = ts; }
    baru.push(o);
  });
  if (baru.length) DB.insert(tabel, baru);
  catat_(u.email, 'Master ' + k.judul + ': ' + upd + ' diperbarui, ' + baru.length + ' baru');
  return { pesan: 'Tersimpan: ' + upd + ' diperbarui, ' + baru.length + ' baru.', diperbarui: upd, baru: baru.length };
} });

/* ---------- lab subkon: kontak dan rekening boleh lebih dari satu ---------- */
/** Parameter menyimpan nama lab, jadi ikut diganti saat nama lab berubah. */
function gantiNamaLab_(lama, baru, u) {
  lama = teks_(lama); if (!lama || lama === baru) return 0;
  var n = 0, ts = sekarang_();
  DB.all('M_Parameter').filter(function (r) { return teks_(r.Lab_Subkon) === lama; }).forEach(function (r) { DB.update('M_Parameter', r.ID_Parameter, { Lab_Subkon: baru, Diperbarui_Oleh: u.nama, Diperbarui_Pada: ts }); n++; });
  return n;
}
function daftarIsian_(rows, kolom) {
  return (rows || []).slice(0, 30).map(function (r) { var o = {}; kolom.forEach(function (k) { o[k] = teks_((r || {})[k]).slice(0, 120); }); return o; })
    .filter(function (o) { return kolom.some(function (k) { return o[k]; }); });
}
aksi('master.simpanLab', { tulis: true, roles: PERAN_UBAH_HPP, fn: function (ctx, p) {
  var u = ctx.user, id = teks_(p.id), nama = teks_(p.nama), lama = id ? DB.get('M_Lab_Subkon', id) : null;
  if (id && !lama) throw tolak_('Data lab tidak ditemukan. Klik Segarkan lalu coba lagi.');
  if (!nama) throw galat_('VALIDATION', 'Nama lab wajib diisi.', { nama: 'Wajib diisi.' });
  if (DB.find('M_Lab_Subkon', function (r) { return teks_(r.ID) !== id && teks_(r.Nama_Lab).toLowerCase() === nama.toLowerCase(); })) throw galat_('VALIDATION', 'Lab "' + nama + '" sudah ada.', { nama: 'Sudah ada.' });
  var kontak = daftarIsian_(p.kontak, ['nama', 'jabatan', 'hp', 'email']), rek = daftarIsian_(p.rekening, ['bank', 'nomor', 'atasNama', 'ket']);
  kontak.forEach(function (k, i) {
    if (!k.nama) throw tolak_('Kontak ke-' + (i + 1) + ': nama wajib diisi.');
    if (k.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k.email)) throw tolak_('Email "' + k.email + '" tidak valid.');
  });
  rek.forEach(function (r, i) {
    if (!r.bank || !r.nomor || !r.atasNama) throw tolak_('Rekening ke-' + (i + 1) + ': bank, nomor, dan atas nama wajib diisi.');
    if (!/^[\d .\-]{5,}$/.test(r.nomor)) throw tolak_('Nomor rekening "' + r.nomor + '" hanya boleh berisi angka.');
  });
  var patch = { Nama_Lab: nama, Kontak: kontak.length ? [kontak[0].nama, kontak[0].hp].filter(String).join(' - ') : '', Catatan: teks_(p.catatan), Kontak_Json: JSON.stringify(kontak), Rekening_Json: JSON.stringify(rek) };
  var rekUbah = teks_(lama && lama.Rekening_Json) !== patch.Rekening_Json && !!(rek.length || teks_(lama && lama.Rekening_Json)), n = 0;
  DB.pastikanKolom('M_Lab_Subkon', ['Kontak_Json', 'Rekening_Json']);
  if (lama) { n = gantiNamaLab_(lama.Nama_Lab, nama, u); DB.update('M_Lab_Subkon', id, patch); }
  else { patch.ID = 'LAB-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase(); DB.insert('M_Lab_Subkon', [patch]); }
  catat_(u.email, 'Lab subkon ' + nama + ': ' + (lama ? 'diperbarui' : 'baru') + ', ' + kontak.length + ' kontak, ' + rek.length + ' rekening' + (rekUbah ? ' (data rekening diubah)' : ''));
  return { pesan: 'Lab "' + nama + '" tersimpan.' + (n ? ' Nama lab di ' + n + ' parameter ikut diganti.' : ''), id: lama ? id : patch.ID };
} });

/** Kenaikan / penurunan massal (%) HPP atau harga standar parameter. Dibulatkan ke atas per Rp 500. */
aksi('master.naikMassal', { tulis: true, roles: PERAN_BIAYA, fn: function (ctx, p) {
  var u = ctx.user, hak = hakMaster_(u), kolom = teks_(p.kolom), persen = Number(p.persen), ids = p.ids || [], n = 0, grup = {}, ts = sekarang_();
  if (['HPP', 'Harga_Standar'].indexOf(kolom) < 0) throw tolak_('Kolom tidak dikenal.');
  if (!bolehUbahKolom_('M_Parameter', kolom, hak)) throw galat_('FORBIDDEN', 'Peran Anda tidak boleh mengubah ' + kolom.replace(/_/g, ' ') + '.');
  if (isNaN(persen) || !persen || persen < -90 || persen > 500) throw tolak_('Isi persen antara -90 dan 500.');
  ids.forEach(function (id) {
    var r = DB.get('M_Parameter', teks_(id)); if (!r || !(nomor_(r[kolom]) > 0)) return;
    var g = grupIso_(r); if (g && grup[g]) return; if (g) grup[g] = 1;          // satu grup naik satu kali
    var v = Math.ceil(nomor_(r[kolom]) * (1 + persen / 100) / 500 - 1e-9) * 500, patch = { Diperbarui_Oleh: u.nama, Diperbarui_Pada: ts }; patch[kolom] = v;
    DB.update('M_Parameter', r.ID_Parameter, patch); sebarHargaIso_(r, patch, u); n++;
  });
  catat_(u.email, 'Kenaikan massal ' + kolom + ' ' + persen + '% untuk ' + n + ' parameter');
  return { pesan: n + ' parameter diperbarui (' + (persen > 0 ? '+' : '') + persen + '%).', diperbarui: n };
} });

aksi('master.regParam', { roles: PERAN_BIAYA, fn: function (ctx, p) {
  var id = teks_(p.id), par = {};
  DB.all('M_Parameter').forEach(function (r) { par[teks_(r.ID_Parameter)] = r; });
  return DB.all('M_Regulasi_Parameter').filter(function (r) { return teks_(r.ID_Regulasi) === id; }).sort(function (a, b) { return nomor_(a.Urutan) - nomor_(b.Urutan); }).map(function (r) {
    var m = par[teks_(r.ID_Parameter)] || {};
    return { ID_Parameter: teks_(r.ID_Parameter), Nama_Parameter: m.Nama_Parameter || r.ID_Parameter, Satuan: m.Satuan || '', Waktu_Pengukuran: teks_(r.Waktu_Pengukuran), Baku_Mutu: teks_(r.Baku_Mutu), Wajib: teks_(r.Wajib) || 'Opsional' };
  });
} });

aksi('master.simpanRegParam', { tulis: true, roles: PERAN_UBAH_HPP, fn: function (ctx, p) {
  var id = teks_(p.id), reg = DB.get('M_Regulasi', id); if (!reg) throw tolak_('Regulasi tidak ditemukan.');
  var seen = {}, rows = (p.rows || []).filter(function (r) { var k = teks_(r.ID_Parameter); if (!k || seen[k] || !DB.get('M_Parameter', k)) return false; seen[k] = 1; return true; });
  DB.hapusBila('M_Regulasi_Parameter', function (r) { return teks_(r.ID_Regulasi) === id; });
  DB.insert('M_Regulasi_Parameter', rows.map(function (r, i) { return { ID_Regulasi: id, ID_Parameter: teks_(r.ID_Parameter), Urutan: i + 1, Waktu_Pengukuran: teks_(r.Waktu_Pengukuran), Baku_Mutu: teks_(r.Baku_Mutu), Wajib: ['Y', 'Pendukung'].indexOf(teks_(r.Wajib)) > -1 ? teks_(r.Wajib) : 'Opsional' }; }));
  catat_(ctx.user.email, 'Parameter regulasi ' + (reg.Nama_Sheet_LHU || id) + ': ' + rows.length + ' parameter');
  return { pesan: 'Parameter regulasi disimpan (' + rows.length + ' parameter).', n: rows.length };
} });

/** Hapus regulasi beserta daftar parameternya. Yang sudah dipakai di penawaran tidak dihapus: jumlah penawarannya dikembalikan agar layar menawarkan nonaktif. */
aksi('master.hapusRegulasi', { tulis: true, roles: PERAN_UBAH_HPP, fn: function (ctx, p) {
  var id = teks_(p.id), reg = DB.get('M_Regulasi', id); if (!reg) throw tolak_('Regulasi tidak ditemukan. Klik Segarkan lalu coba lagi.');
  var draft = {}; DB.allBila('Penawaran_Item').forEach(function (r) { if (teks_(r.ID_Regulasi) === id) draft[r.ID_Draft] = 1; });
  var n = Object.keys(draft).length, nama = reg.Nama_Sheet_LHU || reg.Judul_Regulasi || id;
  if (n) return { dipakai: n };
  var np = DB.hapusBila('M_Regulasi_Parameter', function (r) { return teks_(r.ID_Regulasi) === id; });
  DB.hapus('M_Regulasi', id);
  catat_(ctx.user.email, 'Hapus regulasi ' + nama + ' (' + id + ', ' + np + ' parameter)');
  return { pesan: 'Regulasi "' + nama + '" dihapus.' };
} });

/**
 * Tandai parameter pendukung di semua regulasi emisi cerobong sekaligus. Hanya parameter tanpa baku mutu yang ditandai (calonDukung_),
 * jadi CO yang punya baku mutu (mis. genset) tetap berharga. Regulasi emisi kendaraan tidak ikut karena tidak punya data cerobong.
 * Tanpa p.terapkan hanya mengembalikan daftarnya untuk diperiksa. p.pilih = { ID_Regulasi: [ID_Parameter] } membatasi yang ditandai.
 */
aksi('master.tandaiDukung', { tulis: true, roles: PERAN_UBAH_HPP, fn: function (ctx, p) {
  var par = {}, mat = {}, reg = {}, hasil = [], n = 0, pilih = p.pilih || null;
  DB.all('M_Parameter').forEach(function (r) { par[teks_(r.ID_Parameter)] = r; });
  DB.all('M_Matriks').forEach(function (r) { if (teks_(r.Kode_Matriks) === 'UE' || /emisi/i.test(r.Nama_Matriks)) mat[teks_(r.Kode_Matriks)] = 1; });
  DB.all('M_Regulasi').forEach(function (r) { if (mat[teks_(r.Kode_Matriks)]) reg[teks_(r.ID_Regulasi)] = { id: teks_(r.ID_Regulasi), nama: r.Nama_Sheet_LHU || r.Judul_Regulasi, rows: [], cerobong: false }; });
  DB.all('M_Regulasi_Parameter').forEach(function (r) {
    var g = reg[teks_(r.ID_Regulasi)], m = par[teks_(r.ID_Parameter)]; if (!g) return;
    g.rows.push(r); if (m && (peranIso_(m) || /cerobong/i.test(m.Nama_Parameter))) g.cerobong = true;
  });
  Object.keys(reg).forEach(function (id) {
    var g = reg[id]; if (!g.cerobong) return;
    var tandai = g.rows.filter(function (r) { var m = par[teks_(r.ID_Parameter)]; return m && teks_(r.Wajib) !== 'Pendukung' && calonDukung_(m, teks_(r.Baku_Mutu)) && (!pilih || (pilih[id] || []).indexOf(teks_(r.ID_Parameter)) > -1); });
    if (!tandai.length) return;
    n += tandai.length; hasil.push({ id: id, nama: g.nama, ids: tandai.map(function (r) { return teks_(r.ID_Parameter); }), param: tandai.map(function (r) { return par[teks_(r.ID_Parameter)].Nama_Parameter; }) });
    if (!p.terapkan) return;
    DB.hapusBila('M_Regulasi_Parameter', function (r) { return teks_(r.ID_Regulasi) === id; });
    DB.insert('M_Regulasi_Parameter', g.rows.map(function (r) { var o = {}; Object.keys(r).forEach(function (k) { if (k.charAt(0) !== '_') o[k] = r[k]; }); if (tandai.indexOf(r) > -1) o.Wajib = 'Pendukung'; return o; }));
  });
  if (p.terapkan && n) catat_(ctx.user.email, 'Tandai parameter pendukung emisi: ' + n + ' parameter di ' + hasil.length + ' regulasi');
  return { n: n, regulasi: hasil, pesan: !n ? (pilih ? 'Tidak ada parameter yang ditandai.' : 'Semua parameter pendukung sudah ditandai.') : n + ' parameter di ' + hasil.length + ' regulasi emisi ditandai sebagai pendukung.' };
} });

/* ---------- usulan parameter: sales mengusulkan dari editor, Manajer Teknis memverifikasi ---------- */
aksi('pen.usulParam', { tulis: true, roles: PERAN_RAB, fn: function (ctx, p) {
  var u = ctx.user, nama = teks_(p.nama);
  if (!nama) throw galat_('VALIDATION', 'Nama parameter wajib diisi.', { nama: 'Wajib diisi.' });
  var sama = DB.find('M_Parameter', function (r) { return teks_(r.Nama_Parameter).toLowerCase() === nama.toLowerCase() && teks_(r.Satuan).toLowerCase() === teks_(p.satuan).toLowerCase(); });
  if (sama) return { pesan: 'Parameter "' + nama + '" sudah ada di master.', id: teks_(sama.ID_Parameter), ada: true };
  var idPar = 'PAR-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase(), ts = sekarang_();
  DB.insert('M_Parameter', [{ ID_Parameter: idPar, Nama_Parameter: nama, Satuan: teks_(p.satuan), Metode_Analisis: teks_(p.metode), Terakreditasi: 'N', Insitu: 'N', Pelaksana: '', Lab_Subkon: '', HPP: '', Harga_Standar: nomor_(p.harga) || '',
    Lama_Uji_Hari: '', Sumber: 'Usulan', Aktif: 'Usulan', Diperbarui_Oleh: u.nama, Diperbarui_Pada: ts, Kunci_Impor: '' }]);
  DB.insert('Usulan_Parameter', [{ ID: 'USL-' + Date.now(), Tanggal: ts, Pengusul: u.nama, Nama_Parameter: nama, Regulasi_Terkait: teks_(p.regulasi), Satuan: teks_(p.satuan), Metode: teks_(p.metode), Alasan: teks_(p.alasan),
    Status: 'Menunggu', Diverifikasi_Oleh: '', Catatan_Teknis: '', ID_Parameter_Baru: idPar }]);
  catat_(u.email, 'Usulan parameter baru: ' + nama);
  return { pesan: 'Usulan terkirim ke Manajer Teknis. Parameter sudah bisa dipakai di penawaran ini (ditandai belum terverifikasi).', id: idPar };
} });

aksi('master.verifikasi', { tulis: true, roles: PERAN_UBAH_HPP, fn: function (ctx, p) {
  var u = ctx.user, us = DB.get('Usulan_Parameter', teks_(p.id)); if (!us) throw tolak_('Usulan tidak ditemukan.');
  if (teks_(us.Status) !== 'Menunggu') throw tolak_('Usulan ini sudah diputuskan.');
  var setuju = teks_(p.status) === 'Disetujui', par = p.param || {}, idPar = teks_(us.ID_Parameter_Baru);
  if (setuju && !teks_(par.Nama_Parameter)) throw tolak_('Nama parameter wajib diisi.');
  var patch = setuju ? { Nama_Parameter: teks_(par.Nama_Parameter), Satuan: teks_(par.Satuan), Metode_Analisis: teks_(par.Metode_Analisis), Pelaksana: teks_(par.Pelaksana), Lab_Subkon: teks_(par.Lab_Subkon),
    Terakreditasi: teks_(par.Terakreditasi) === 'Y' ? 'Y' : 'N', Aktif: 'Y', Diperbarui_Oleh: u.nama, Diperbarui_Pada: sekarang_() } : { Aktif: 'N', Diperbarui_Oleh: u.nama, Diperbarui_Pada: sekarang_() };
  if (setuju && par.HPP !== undefined && par.HPP !== '') patch.HPP = nomor_(par.HPP);
  if (idPar && DB.get('M_Parameter', idPar)) DB.update('M_Parameter', idPar, patch);
  DB.update('Usulan_Parameter', us.ID, { Status: setuju ? 'Disetujui' : 'Ditolak', Diverifikasi_Oleh: u.nama, Catatan_Teknis: teks_(p.catatan) });
  catat_(u.email, (setuju ? 'Setujui' : 'Tolak') + ' usulan parameter ' + us.Nama_Parameter);
  return { pesan: 'Usulan ' + (setuju ? 'disetujui. Parameter aktif di master.' : 'ditolak.') };
} });

/* ---------- pertek (persetujuan teknis): baku mutu khusus satu perusahaan ----------
 * Disimpan sebagai regulasi yang punya Perusahaan, jadi harga, surat, lingkup teknis, dan laporan memakai alur regulasi biasa.
 * Sales mengisi dari form penawaran dan langsung memakainya; Manajer Teknis memeriksa (Status_Pertek: Menunggu / Disetujui / Perbaiki). */
var KOLOM_PERTEK = ['Perusahaan', 'Nomor_Pertek', 'Tanggal_Pertek', 'Link_Dokumen', 'Status_Pertek', 'Dibuat_Oleh'];

/** Jumlah pertek dan usulan parameter yang menunggu Manajer Teknis. */
function tungguTeknis_(u) {
  if (!punyaPeran_(u, PERAN_UBAH_HPP)) return {};
  return { M_Regulasi: DB.all('M_Regulasi').filter(function (r) { return teks_(r.Status_Pertek) === 'Menunggu'; }).length,
    Usulan_Parameter: DB.allBila('Usulan_Parameter').filter(function (r) { return teks_(r.Status) === 'Menunggu'; }).length };
}
/** Sales hanya menerima pertek yang dibuatnya atau milik perusahaan yang dipegangnya. */
function saringPertek_(u, m) {
  if (lingkup_(u) !== 'sendiri' || !m.regulasi.some(function (r) { return r.Perusahaan; })) return m;
  var nm = String(u.nama).toUpperCase(), milik = {}, buang = {};
  DB.all('Customers').forEach(function (r) { if (teks_(r.Sales_In_Charge).toUpperCase() === nm) milik[kunciPT_(r.Company_Name)] = 1; });
  DB.all('Leads').forEach(function (r) { if (teks_(r.Sales_Name).toUpperCase() === nm) milik[kunciPT_(r.Company_Name)] = 1; });
  m.regulasi = m.regulasi.filter(function (r) { var ok = !r.Perusahaan || r.Dibuat_Oleh === u.nama || milik[kunciPT_(r.Perusahaan)]; if (!ok) buang[r.ID_Regulasi] = 1; return ok; });
  m.regParam = m.regParam.filter(function (x) { return !buang[x[0]]; });
  return m;
}
function cekPertekUbah_(u, id) {
  var r = DB.get('M_Regulasi', id); if (!r || !teks_(r.Status_Pertek)) throw tolak_('Pertek tidak ditemukan. Muat ulang halaman.');
  if (punyaPeran_(u, PERAN_UBAH_HPP)) return r;
  if (teks_(r.Status_Pertek) === 'Disetujui') throw tolak_('Pertek ini sudah disetujui Manajer Teknis. Minta Manajer Teknis mengubahnya di Master Data.');
  if (lingkup_(u) === 'sendiri' && teks_(r.Dibuat_Oleh) !== u.nama) throw galat_('FORBIDDEN', 'Hanya pembuat pertek ini yang bisa mengubahnya.');
  return r;
}

aksi('pen.pertekSimpan', { tulis: true, roles: PERAN_RAB,
  pra: function (ctx, p) {
    if (teks_(p.id)) cekPertekUbah_(ctx.user, teks_(p.id));
    if (!(p.file && p.file.data)) return {};
    if (!teks_(p.perusahaan) || !teks_(p.nomor)) throw tolak_('Nama perusahaan dan nomor pertek wajib diisi.');
    var nama = normalNamaPT_(p.perusahaan), s = simpanBerkas_(folderQL_(nama), p.file, 'Pertek ' + teks_(p.nomor).replace(/[\/\\]/g, '-').slice(0, 80) + ' - ' + nama);
    return { url: s.url, urlBaru: [s.url] };
  },
  fn: function (ctx, p) {
    var u = ctx.user, id = teks_(p.id), lama = id ? cekPertekUbah_(u, id) : null, nama = lama ? teks_(lama.Perusahaan) : normalNamaPT_(p.perusahaan), nomor = teks_(p.nomor).slice(0, 120), mat = teks_(p.matriks), f = {};
    if (!nama) throw tolak_('Isi dulu nama perusahaan di penawaran.');
    if (!nomor) f.nomor = 'Wajib diisi.';
    if (!DB.get('M_Matriks', mat)) f.matriks = 'Pilih matriksnya.';
    var lihat = {}, rows = (p.rows || []).filter(function (r) { var k = teks_(r.id); if (!k || lihat[k] || !DB.get('M_Parameter', k)) return false; lihat[k] = 1; return true; });
    if (Object.keys(f).length) throw galat_('VALIDATION', 'Lengkapi isian pertek.', f);
    if (!rows.length) throw tolak_('Tambahkan minimal satu parameter.');
    DB.pastikanKolom('M_Regulasi', KOLOM_PERTEK);
    var k = kunciPT_(nama), rapi = function (s) { return teks_(s).toLowerCase().replace(/[^a-z0-9]/g, ''); };
    if (DB.find('M_Regulasi', function (r) { return teks_(r.Perusahaan) && aktif_(r) && teks_(r.ID_Regulasi) !== id && kunciPT_(r.Perusahaan) === k && rapi(r.Nomor_Pertek) === rapi(nomor) && teks_(r.Kode_Matriks) === mat; }))
      throw galat_('VALIDATION', 'Pertek nomor ini untuk matriks yang sama sudah ada.', { nomor: 'Sudah terdaftar untuk ' + nama + '.' });
    var tgl = teks_(p.tanggal).slice(0, 10), teknis = punyaPeran_(u, PERAN_UBAH_HPP);
    var isi = { Nama_Sheet_LHU: 'Pertek No. ' + nomor, Kode_Matriks: mat, Judul_Regulasi: 'Persetujuan Teknis ' + nama + ' Nomor ' + nomor + (tgl ? ' tanggal ' + tglIndo_(tglObj_(tgl)) : ''), Wilayah: 'Pertek', Aktif: 'Y',
      Perusahaan: nama, Nomor_Pertek: nomor, Tanggal_Pertek: tgl, Status_Pertek: teknis ? 'Disetujui' : 'Menunggu' };
    if (p._pra && p._pra.url) isi.Link_Dokumen = p._pra.url;
    if (lama) {
      if (teks_(lama.Status_Pertek) === 'Perbaiki') isi.Catatan_Baku_Mutu = '';
      DB.update('M_Regulasi', id, isi); DB.hapusBila('M_Regulasi_Parameter', function (r) { return teks_(r.ID_Regulasi) === id; });
    } else { id = 'PTK-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase(); isi.ID_Regulasi = id; isi.Dibuat_Oleh = u.nama; DB.insert('M_Regulasi', [isi]); }
    var rel = rows.map(function (r, i) { return { ID_Regulasi: id, ID_Parameter: teks_(r.id), Urutan: i + 1, Waktu_Pengukuran: teks_(r.waktu).slice(0, 60), Baku_Mutu: teks_(r.bm).slice(0, 60), Wajib: teks_(r.wajib) === 'Pendukung' ? 'Pendukung' : 'Y' }; });
    DB.insert('M_Regulasi_Parameter', rel);
    catat_(u.email, (lama ? 'Ubah' : 'Tambah') + ' pertek ' + nomor + ' untuk ' + nama + ' (' + rel.length + ' parameter)');
    return { pesan: 'Pertek tersimpan' + (teknis ? '.' : ' dan sudah bisa dipakai. Manajer Teknis akan mencocokkannya dengan dokumen.'),
      regulasi: { ID_Regulasi: id, Nama_Sheet_LHU: isi.Nama_Sheet_LHU, Kode_Matriks: mat, Judul_Regulasi: isi.Judul_Regulasi, Wilayah: 'Pertek', Perusahaan: nama, Nomor_Pertek: nomor, Tanggal_Pertek: tgl, Status_Pertek: isi.Status_Pertek, Dibuat_Oleh: lama ? teks_(lama.Dibuat_Oleh) : u.nama },
      regParam: rel.map(function (r) { return [id, r.ID_Parameter, r.Urutan, r.Waktu_Pengukuran, r.Baku_Mutu, r.Wajib]; }) };
  } });

aksi('master.pertekPutus', { tulis: true, roles: PERAN_UBAH_HPP, fn: function (ctx, p) {
  var id = teks_(p.id), r = DB.get('M_Regulasi', id), ok = !!p.setuju, cat = teks_(p.catatan);
  if (!r || !teks_(r.Status_Pertek)) throw tolak_('Pertek tidak ditemukan.');
  if (!ok && !cat) throw galat_('VALIDATION', 'Tulis apa yang perlu diperbaiki.', { catatan: 'Wajib diisi.' });
  DB.update('M_Regulasi', id, { Status_Pertek: ok ? 'Disetujui' : 'Perbaiki', Catatan_Baku_Mutu: ok ? (teks_(r.Status_Pertek) === 'Perbaiki' ? '' : teks_(r.Catatan_Baku_Mutu)) : cat });
  catat_(ctx.user.email, (ok ? 'Setujui' : 'Minta perbaikan') + ' pertek ' + r.Nomor_Pertek + ' (' + r.Perusahaan + ')');
  return { pesan: ok ? 'Pertek ditandai cocok dengan dokumen.' : 'Catatan dikirim. Pembuatnya melihatnya di form penawaran.' };
} });
