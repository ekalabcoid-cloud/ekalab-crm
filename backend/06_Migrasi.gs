/**
 * MIGRASI DATA CRM v3.7 → v4 (gas-migrasi-database)
 * - Spreadsheet LAMA hanya dibaca (openById), tidak pernah ditulis.
 * - Pencocokan berbasis NAMA HEADER, upsert idempoten per kunci (aman diulang), dry-run dulu.
 * - Password lama tidak pernah disalin sebagai teks: langsung dijadikan hash + salt.
 * - Delta sync: jalankan migrasiSalin() lagi (atau pasang pemicu) sampai hari pindah.
 *
 * Cara pakai (editor Apps Script):
 *   1. Script Properties: SUMBER_SPREADSHEET_ID = ID spreadsheet CRM lama.
 *   2. Jalankan migrasiPindai()  → baca laporan di Log eksekusi.
 *   3. Jalankan migrasiSalin()   → data tersalin. Ulangi kapan saja (delta).
 */
var URUTAN_MIGRASI = ['Pengaturan', 'Users', 'Leads', 'Customers', 'Layanan_Customer', 'Daily_Activities', 'Quotations', 'Job_Tracking', 'OwnershipRequests', 'Sales_Evaluations', 'Activity_Log'];
/** Kolom yang TIDAK ditimpa oleh data lama (keputusan di v4 menang). */
var KOLOM_DIJAGA = { Users: ['Pass_Hash', 'Pass_Salt', 'Last_Login', 'Password'] };
/** Kolom yang hanya diisi dari sumber selama di v4 masih kosong (setelah diisi di v4, nilai v4 menang). */
var JAGA_BILA_ISI = {};

/** Kolom termin & penagihan: setelah diisi lewat daftar termin v4, CRM lama tidak lagi menimpanya. */
function kolomTerminV4_(t, r) {
  if (t !== 'Quotations' && t !== 'Job_Tracking') return [];
  var q = t === 'Quotations' ? r : DB.get('Quotations', r.QL_ID) || {}, o = json_aman_(q.Termin_Json || (t === 'Job_Tracking' ? r.Rincian_Termin_Json : ''), null);
  if (!o || !o.rows) return [];
  if (t === 'Quotations') return ['Skema_Kontrak_Bayar'];
  return ['Skema_Tagihan_Termin'].concat(o.bayar && (o.bayar['*'] || o.bayar[r.Job_ID]) ? ['Status_Bayar', 'Nomor_Invoice', 'Link_Invoice', 'Tgl_Jatuh_Tempo_Invoice', 'Rincian_Termin_Json'] : []);
}

function sumber_() {
  var id = String(prop_('SUMBER_SPREADSHEET_ID')).trim(), m = id.match(/\/d\/([A-Za-z0-9_-]{20,})/); if (m) id = m[1];
  if (!id) throw new Error('Isi Script Properties SUMBER_SPREADSHEET_ID dengan ID spreadsheet CRM lama.');
  if (id === prop_('SPREADSHEET_ID')) throw new Error('SUMBER_SPREADSHEET_ID sama dengan database v4. Masukkan ID spreadsheet LAMA.');
  return SpreadsheetApp.openById(id);
}

/** Baca tab lama → { head, rows:[obj] } berdasarkan nama header. Activity_Log lama tidak punya baris header. */
function bacaSumber_(ss, t) {
  var sh = ss.getSheetByName(t); if (!sh || sh.getLastRow() < 1) return null;
  var v = sh.getRange(1, 1, sh.getLastRow(), Math.max(1, sh.getLastColumn())).getValues(), head = v[0].map(function (h) { return String(h).trim(); }), mulai = 1;
  if (t === 'Activity_Log' && head.indexOf('Email') < 0) { head = ['Timestamp', 'Email', 'Activity']; mulai = 0; }
  if (t === 'Users') head = head.map(function (h) { return h === 'Name' ? 'Nama' : h; });
  var rows = [];
  for (var i = mulai; i < v.length; i++) {
    if (v[i].join('') === '') continue;
    var o = {}; head.forEach(function (h, j) { if (h) o[h] = keString_(v[i][j]); }); rows.push(o);
  }
  return { head: head.filter(String), rows: rows };
}

function kunciMigrasi_(t, r) {
  if (t === 'Activity_Log') return [r.Timestamp, r.Email, r.Activity].join('|');
  if (SKEMA[t] && SKEMA[t].kunci) { var kk = SKEMA[t].kunci.map(function (c) { return teks_(r[c]); }); return kk.every(String) ? kk.join('|') : ''; }
  var k = teks_(r[pk_(t)]);
  return t === 'Users' ? k.toLowerCase() : k;
}

function rencanaTab_(t, src) {
  var tgt = muatTabel_(t), idx = {}, lap = { tab: t, sumber: src.rows.length, tambah: 0, ubah: 0, sama: 0, lewatTanpaKunci: 0, duplikatSumber: 0, kolomHilang: [], kolomEkstra: [] };
  lap.kolomHilang = SKEMA[t].kolom.filter(function (k) { return src.head.indexOf(k) < 0 && (KOLOM_DIJAGA[t] || []).indexOf(k) < 0 && t !== 'Activity_Log'; });
  lap.kolomEkstra = src.head.filter(function (k) { return tgt.head.indexOf(k) < 0; });
  tgt.rows.forEach(function (r, i) { var k = kunciMigrasi_(t, r); if (k) idx[k] = i; });
  var jaga = KOLOM_DIJAGA[t] || [], lihat = {}, tambah = [], ubah = [];
  src.rows.forEach(function (s) {
    var k = kunciMigrasi_(t, s);
    if (!k) { lap.lewatTanpaKunci++; return; }
    if (lihat[k]) { lap.duplikatSumber++; return; }
    lihat[k] = 1;
    var bersih = {};
    tgt.head.forEach(function (h) { if (h && s[h] !== undefined && jaga.indexOf(h) < 0) bersih[h] = s[h]; });
    if (t === 'Quotations' && bersih.Bulan_Tutup_Buku !== undefined) bersih.Bulan_Tutup_Buku = normalBulanBuku_(bersih.Bulan_Tutup_Buku);
    if (t === 'Users') { bersih.Email = k; if (String(s.Password || '') !== '') bersih._passLama = String(s.Password); }
    if (idx[k] === undefined) { tambah.push(bersih); lap.tambah++; return; }
    var r = tgt.rows[idx[k]], beda = false;
    teks_(r.Diisi_Di_V4).split(',').forEach(function (h) { if (h) delete bersih[h]; });   // data perusahaan yang diisi di v4 tidak ditimpa / dikosongkan
    kolomTerminV4_(t, r).forEach(function (h) { delete bersih[h]; });
    (JAGA_BILA_ISI[t] || []).forEach(function (h) { if (teks_(r[h]) !== '') delete bersih[h]; });
    Object.keys(bersih).forEach(function (h) { if (h.charAt(0) !== '_' && String(r[h] === undefined ? '' : r[h]) !== String(bersih[h])) beda = true; });
    if (beda) { ubah.push({ i: idx[k], data: bersih }); lap.ubah++; } else lap.sama++;
  });
  return { lap: lap, tambah: tambah, ubah: ubah };
}

function migrasiPindai() {
  var src = sumber_(), hasil = [];
  URUTAN_MIGRASI.forEach(function (t) {
    var s = bacaSumber_(src, t);
    if (!s) { hasil.push({ tab: t, catatan: 'Tidak ada di spreadsheet lama (dilewati).' }); return; }
    hasil.push(rencanaTab_(t, s).lap);
  });
  hasil.forEach(function (l) { Logger.log(JSON.stringify(l)); });
  Logger.log('Pindai selesai. Tidak ada data yang ditulis. Jalankan migrasiSalin() untuk menyalin.');
  return hasil;
}

/** Salin/upsert semua tab (idempoten). Aman diulang sebagai sinkron delta.
 *  Hemat waktu: berhenti sebelum batas 6 menit Google dan melanjutkan tab sisanya pada putaran berikutnya.
 *  Kunci dipegang per tab (bukan sepanjang migrasi) agar pengguna yang sedang menyimpan tidak tertahan lama. */
var MIGRASI_BATAS_MS = 270000;
function migrasiSalin() {
  var t0 = Date.now(), P = PropertiesService.getScriptProperties(), mulai = Number(P.getProperty('MIGRASI_LANJUT') || 0) || 0;
  if (mulai >= URUTAN_MIGRASI.length) mulai = 0;
  var src = sumber_(), lapAll = [];
  for (var i = mulai; i < URUTAN_MIGRASI.length; i++) {
    if (Date.now() - t0 > MIGRASI_BATAS_MS) { P.setProperty('MIGRASI_LANJUT', String(i)); Logger.log('Waktu hampir habis. Dilanjutkan otomatis dari tab ' + URUTAN_MIGRASI[i] + ' pada putaran berikutnya.'); return lapAll; }
    var t = URUTAN_MIGRASI[i], s = bacaSumber_(src, t); if (!s) continue;
    var l = LockService.getScriptLock();
    if (!l.tryLock(30000)) { P.setProperty('MIGRASI_LANJUT', String(i)); Logger.log('Server sedang sibuk. Tab ' + t + ' dilanjutkan pada putaran berikutnya.'); return lapAll; }
    try { _DB = {}; _VERS = null; var lap = tulisRencana_(t, s); lapAll.push(lap); if (lap.tambah || lap.ubah) bersihkanCache(); }
    finally { l.releaseLock(); }
  }
  // Lead yang ditandai Won di CRM lama: alamat, NPWP, dan kontak yang diisi di v4 ikut terbawa ke kartu Customer.
  try { kunci_(function () { lengkapiCustomerDariLead_(DB.all('Leads'), true); }); } catch (e) { Logger.log('Data Lead ke Customer dilanjutkan pada putaran berikutnya: ' + e.message); }
  P.deleteProperty('MIGRASI_LANJUT');
  setPengaturanLangsung_('MIGRASI_TERAKHIR', sekarang_());
  bersihkanCache();
  Logger.log('Migrasi selesai. Cache dibersihkan.');
  return lapAll;
}
/** Terapkan rencana upsert satu tab: ubah di memori, lalu tulis seluruh isi tab dengan 1 setValues. */
function tulisRencana_(t, s) {
  var rc = rencanaTab_(t, s), tgt = muatTabel_(t);
  rc.ubah.forEach(function (u) { var r = tgt.rows[u.i]; Object.keys(u.data).forEach(function (h) { if (h.charAt(0) !== '_') r[h] = u.data[h]; }); });
  rc.tambah.forEach(function (r) {
    if (t === 'Users') {
      if (r._passLama) { r.Pass_Salt = Utilities.getUuid(); r.Pass_Hash = hashPass_(r._passLama.trim(), r.Pass_Salt); }
      r.Password = ''; delete r._passLama;
    }
    tgt.rows.push(r);
  });
  if (t === 'Activity_Log') tgt.rows.sort(function (a, b) { return String(a.Timestamp) < String(b.Timestamp) ? -1 : 1; });
  if (rc.tambah.length || rc.ubah.length) {
    var sh = sheet_(t), head = tgt.head, data = tgt.rows.filter(function (r) { return !r.__kosong; }).map(function (r) { return head.map(function (h) { return h ? sel_(r[h]) : ''; }); });
    if (sh.getMaxRows() < data.length + 1) sh.insertRowsAfter(sh.getMaxRows(), data.length + 1 - sh.getMaxRows());
    if (data.length) sh.getRange(2, 1, data.length, head.length).setValues(data);
  }
  Logger.log(t + ': +' + rc.lap.tambah + ' baru, ' + rc.lap.ubah + ' diperbarui, ' + rc.lap.sama + ' sama, ' + rc.lap.lewatTanpaKunci + ' tanpa kunci (dilewati).');
  return rc.lap;
}

function setPengaturanLangsung_(k, v) {
  var sh = sheet_('Pengaturan'), vals = sh.getDataRange().getValues();
  for (var i = 1; i < vals.length; i++) if (String(vals[i][0]) === k) { sh.getRange(i + 1, 2).setValue(v); return; }
  sh.appendRow([k, v, 'Diisi otomatis oleh migrasi']);
}

/** Sinkron delta otomatis tiap 15 menit selama masa uji paralel. */
function pasangSinkronDelta() {
  hapusSinkronDelta();
  ScriptApp.newTrigger('migrasiSalin').timeBased().everyMinutes(15).create();
  Logger.log('Pemicu sinkron delta tiap 15 menit dipasang.');
}
function hapusSinkronDelta() {
  ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getHandlerFunction() === 'migrasiSalin') ScriptApp.deleteTrigger(tr); });
}

// ============================================================ SATUKAN FOLDER DRIVE DENGAN CRM LAMA
/**
 * Berkas v4 masuk ke folder arsip CRM lama, dengan susunan yang sama: {PT}/{Tahun}/...
 *   1. cekFolderLama()    : hanya melihat, tidak mengubah apa pun.
 *   2. gabungFolderLama() : arahkan v4 ke folder lama, lalu pindahkan berkas v4 yang sudah ada ke sana. Aman diulang.
 * Folder lama dicari dari letak spreadsheet CRM lama. Bila tidak ketemu, isi Script Properties FOLDER_LAMA_QL_ID
 * dengan link folder "Arsip Quotation (QL)" milik CRM lama. Berkas yang dipindah tetap memakai link yang sama.
 */
var NAMA_ARSIP_QL = 'Arsip Quotation (QL)', NAMA_ARSIP_OPS = 'Arsip Operasional & LHU (Job Tracking)';
function folderLama_() {
  var id = idFolder_(prop_('FOLDER_LAMA_QL_ID')), ql = null, induk = null, par;
  if (id) { ql = DriveApp.getFolderById(id); par = ql.getParents(); induk = par.hasNext() ? par.next() : null; }
  else {
    par = DriveApp.getFileById(sumber_().getId()).getParents();
    while (!ql && par.hasNext()) { induk = par.next(); ql = subFolderAda_(induk, NAMA_ARSIP_QL); }
  }
  if (!ql) throw new Error('Folder "' + NAMA_ARSIP_QL + '" milik CRM lama tidak ketemu di sebelah spreadsheet lama. Isi Script Properties FOLDER_LAMA_QL_ID dengan link folder itu, lalu jalankan lagi.');
  if (!induk) throw new Error('Folder induk dari "' + ql.getName() + '" tidak bisa dibuka oleh akun ini.');
  if (prop_('FOLDER_ROOT_ID') && induk.getId() === prop_('FOLDER_ROOT_ID')) throw new Error('Folder yang ditemukan adalah folder v4 sendiri. Isi FOLDER_LAMA_QL_ID dengan folder milik CRM lama.');
  return { induk: induk, ql: ql, ops: subFolderAda_(induk, NAMA_ARSIP_OPS) };
}
function idFolder_(s) { var m = String(s || '').trim().match(/folders\/([A-Za-z0-9_-]{20,})/); return m ? m[1] : String(s || '').trim(); }
function cekFolderLama() {
  var L = folderLama_(), sama = prop_('FOLDER_QL_ID') === L.ql.getId();
  Logger.log('Folder CRM lama ditemukan di "' + L.induk.getName() + '":');
  Logger.log('- QL: ' + L.ql.getUrl());
  Logger.log('- Operasional & LHU: ' + (L.ops ? L.ops.getUrl() : 'belum ada, akan dibuat'));
  Logger.log(sama ? 'v4 sudah memakai folder ini.' : 'v4 masih memakai foldernya sendiri. Bila folder di atas benar, jalankan gabungFolderLama().');
  return sama;
}
function gabungFolderLama() {
  var t0 = Date.now(), P = PropertiesService.getScriptProperties(), L = folderLama_(), ops = L.ops || L.induk.createFolder(NAMA_ARSIP_OPS);
  var sisa = json_aman_(P.getProperty('FOLDER_GABUNG_SISA'), null) || [prop_('FOLDER_QL_ID'), prop_('FOLDER_OPS_ID')];
  // Diarahkan lebih dulu, agar unggahan yang masuk selama pemindahan langsung ke folder yang benar.
  P.setProperties({ FOLDER_GABUNG_SISA: JSON.stringify(sisa), FOLDER_QL_ID: L.ql.getId(), FOLDER_OPS_ID: ops.getId() }); _PROP = null;
  var peta = {}, hit = { berkas: 0 }, tuntas = true, habis = function () { return Date.now() - t0 > MIGRASI_BATAS_MS; };
  try {
    [[sisa[0], L.ql, 9], [sisa[1], ops, 2]].forEach(function (x) { if (x[0] && x[0] !== x[1].getId() && !pindahIsi_(DriveApp.getFolderById(x[0]), x[1], peta, hit, habis, x[2])) tuntas = false; });
  } finally {
    if (Object.keys(peta).length) kunci_(function () { DB.all('Job_Tracking').forEach(function (j) { var b = peta[teks_(j.Folder_Job_ID)]; if (b) DB.update('Job_Tracking', j.Job_ID, { Folder_Job_ID: b }); }); });
  }
  if (tuntas) P.deleteProperty('FOLDER_GABUNG_SISA');
  Logger.log('v4 sekarang memakai folder CRM lama. ' + hit.berkas + ' berkas v4 dipindahkan.' + (tuntas ? ' Selesai.' : ' Waktu hampir habis, jalankan gabungFolderLama() sekali lagi untuk melanjutkan.'));
  return tuntas;
}
/** Pindahkan isi folder ke folder tujuan. Folder senama digabung; di tingkat pekerjaan dicocokkan lewat nomor QL. */
function pindahIsi_(dari, ke, peta, hit, habis, tingkatJob) {
  var kunci = function (f) { return tingkatJob === 0 ? kunciFolderJob_(f.getName()) : bersihNamaFolder_(f.getName()); }, ada = {}, it = ke.getFolders(), daftar = [], f;
  while (it.hasNext()) { f = it.next(); if (!f.isTrashed()) ada[kunci(f)] = f; }
  it = dari.getFiles(); while (it.hasNext()) daftar.push(it.next());
  for (var i = 0; i < daftar.length; i++) { if (habis()) return false; daftar[i].moveTo(ke); hit.berkas++; }
  it = dari.getFolders(); daftar = []; while (it.hasNext()) daftar.push(it.next());
  for (i = 0; i < daftar.length; i++) {
    if (habis()) return false;
    f = daftar[i]; if (f.isTrashed()) continue;
    var t = ada[kunci(f)];
    if (!pindahIsi_(f, t || (t = ke.createFolder(f.getName())), peta, hit, habis, tingkatJob - 1)) { peta[f.getId()] = t.getId(); return false; }
    peta[f.getId()] = t.getId(); ada[kunci(f)] = t; f.setTrashed(true);
  }
  return true;
}

/**
 * Rapikan folder "2026-R1", "2026-T2", dan sejenisnya di Arsip Quotation (QL): isinya dipindah ke folder tahunnya ("2026").
 * Link berkas tidak berubah. Aman diulang. Folder kosongnya baru dibuang setelah sinkron CRM lama dimatikan,
 * karena CRM lama masih bisa menyimpan berkas ke folder itu.
 */
function rapikanFolderTahun() {
  var t0 = Date.now(), habis = function () { return Date.now() - t0 > MIGRASI_BATAS_MS; }, root = DriveApp.getFolderById(prop_('FOLDER_QL_ID')), pt = {}, hit = { berkas: 0 }, nFolder = 0, tuntas = true;
  var sinkron = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'migrasiSalin'; });
  DB.all('Quotations').forEach(function (q) { if (/-[RT]\d+/i.test(teks_(q.Nomor_QL)) && teks_(q.Nama_Perusahaan)) pt[teks_(q.Nama_Perusahaan)] = 1; });
  var daftar = Object.keys(pt), ganti = {};
  for (var i = 0; i < daftar.length && tuntas; i++) {
    if (habis()) { tuntas = false; break; }
    var nama = daftar[i], induk = subFolderAda_(root, nama) || subFolderAda_(root, bersihNamaFolder_(nama)); if (!induk) continue;
    var it = induk.getFolders(), salah = [], f, m;
    while (it.hasNext()) { f = it.next(); if (!f.isTrashed() && FOLDER_TAHUN_REVISI.test(f.getName())) salah.push(f); }
    for (var k = 0; k < salah.length; k++) {
      m = salah[k].getName().match(FOLDER_TAHUN_REVISI); f = subFolderAda_(induk, m[1]) || induk.createFolder(m[1]);
      if (!pindahIsi_(salah[k], f, {}, hit, habis, 9)) { tuntas = false; break; }
      nFolder++; if (!sinkron) { ganti[salah[k].getId()] = f.getId(); salah[k].setTrashed(true); }
    }
  }
  if (Object.keys(ganti).length) kunci_(function () { DB.all('Quotations').forEach(function (q) { var b = ganti[teks_(q.Folder_ID)]; if (b) DB.update('Quotations', q.QL_ID, { Folder_ID: b }); }); });
  Logger.log(hit.berkas + ' berkas dipindah dari ' + nFolder + ' folder revisi ke folder tahunnya.' + (sinkron && nFolder ? ' Folder kosongnya dibiarkan selama sinkron CRM lama menyala.' : '') + (tuntas ? ' Selesai.' : ' Waktu hampir habis, jalankan sekali lagi.'));
  return tuntas;
}

/**
 * Siapkan folder tahun buku berjalan ("2027") untuk PT yang aktif, di Arsip Quotation (QL) dan Arsip Operasional & LHU.
 *   1. cekFolderTahun()     : hanya menghitung dan menulis PT yang belum punya, tidak mengubah apa pun.
 *   2. siapkanFolderTahun() : membuat yang belum ada. Folder dan berkas yang sudah ada tidak disentuh. Aman diulang.
 * PT aktif = punya QL (bukan Lost/Digantikan) atau pekerjaan bernomor tahun lalu atau tahun ini. PT lain dibuatkan otomatis saat unggah pertama.
 */
function cekFolderTahun() { return folderTahun_(false); }
function siapkanFolderTahun() { return folderTahun_(true); }
function folderTahun_(buat) {
  var t0 = Date.now(), P = PropertiesService.getScriptProperties(), kunci = 'FOLDER_TAHUN_' + (buat ? 'SIAP' : 'CEK'), th = bulanBuku_(new Date()).slice(0, 4), lalu = json_aman_(P.getProperty(kunci), null);
  if (!lalu || lalu.th !== th) lalu = { th: th, i: 0, ada: 0, kurang: 0 };
  var ql = {}, ops = {}, aktif = function (nomor) { return tahunQL_(nomor) >= +th - 1; };
  DB.all('Quotations').forEach(function (q) { var n = teks_(q.Nama_Perusahaan); if (n && aktif(q.Nomor_QL) && ['Lost', 'Digantikan'].indexOf(teks_(q.Status_QL)) < 0) ql[n] = 1; });
  DB.all('Job_Tracking').forEach(function (j) { var n = teks_(j.Nama_Perusahaan); if (n && aktif(j.Nomor_QL)) ops[n] = 1; });
  var rQl = DriveApp.getFolderById(prop_('FOLDER_QL_ID')), rOps = folderJobInduk_(), daftar = [];
  Object.keys(ql).sort().forEach(function (n) { daftar.push([rQl, n, 'QL']); }); Object.keys(ops).sort().forEach(function (n) { daftar.push([rOps, n, 'Operasional']); });
  var i = lalu.i, baru = [];
  for (; i < daftar.length && Date.now() - t0 < MIGRASI_BATAS_MS; i++) {
    var d = daftar[i], pt = subFolderAda_(d[0], d[1]) || subFolderAda_(d[0], bersihNamaFolder_(d[1]));
    if (pt && subFolderAda_(pt, th)) { lalu.ada++; continue; }
    lalu.kurang++; baru.push(d[2] + ': ' + d[1]);
    if (buat) subFolder_(pt || subFolder_(d[0], d[1]), th);
  }
  var tuntas = i >= daftar.length;
  if (tuntas) P.deleteProperty(kunci); else { lalu.i = i; P.setProperty(kunci, JSON.stringify(lalu)); }
  if (baru.length) Logger.log((buat ? 'Dibuat' : 'Belum ada') + ' folder ' + th + ':\n' + baru.slice(0, 150).join('\n') + (baru.length > 150 ? '\n... dan ' + (baru.length - 150) + ' lagi' : ''));
  Logger.log('Folder ' + th + ': ' + lalu.ada + ' sudah ada, ' + lalu.kurang + (buat ? ' dibuat.' : ' belum ada.') + (tuntas ? ' Selesai.' : ' Baru ' + i + ' dari ' + daftar.length + ' yang diperiksa. Waktu hampir habis, jalankan sekali lagi untuk melanjutkan.'));
  return tuntas;
}
