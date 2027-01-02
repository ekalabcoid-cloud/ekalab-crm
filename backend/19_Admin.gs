/**
 * OWNERSHIP REQUEST & SUPERADMIN CONTROL CENTER
 * - Ownership: Sales mengajukan alih kepemilikan PT (anti self-request & anti duplikat pending); Manajemen menyetujui → Leads & Customers pindah.
 * - Superadmin: akun & multi-role (sandi selalu di-hash), nonaktif/aktif 1 klik, handover sales resign, pengaturan sistem (allowlist),
 *   selaraskan bulan buku Desember, konfigurasi AI (kunci di Script Properties, hanya tampil tersamar), audit log.
 */
var PERAN_OWNERSHIP = ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SPV'];
var PERAN_HANDOVER = ['SUPERADMIN', 'DIREKTUR', 'MANAGER_SALES'];

// ============================================================ OWNERSHIP
function milikPemohon_(u, r) { return teks_(r.Requester_Email).toLowerCase() === teks_(u.email).toLowerCase(); }
/** Pengajuan alih data yang bisa diputuskan user ini (untuk pemberitahuan di Home). */
function jumlahOwnershipSaya_(u) {
  if (!punyaPeran_(u, PERAN_OWNERSHIP)) return 0;
  var global = punyaPeran_(u, PERAN.GLOBAL);
  return DB.all('OwnershipRequests').filter(function (r) { return r.Request_ID && teks_(r.Status) === 'Pending' && (global || !milikPemohon_(u, r)); }).length;
}

aksi('ownership.ajukan', { tulis: true, roles: PERAN.SALES_MENU, fn: function (ctx, p) {
  var u = ctx.user, target = normalNamaPT_(p.company) || teks_(p.company), pemilik = teks_(p.owner);
  if (!target) throw tolak_('Nama perusahaan / target tidak valid.');
  if (!pemilik) {   // cari pemilik saat ini dari Customers lalu Leads
    var kp = kunciPT_(target), c = DB.find('Customers', function (r) { return kunciPT_(r.Company_Name) === kp; }), l = c ? null : DB.find('Leads', function (r) { return kunciPT_(r.Company_Name) === kp; });
    pemilik = teks_(c ? c.Sales_In_Charge : l ? l.Sales_Name : '');
  }
  if (pemilik && pemilik.toUpperCase() === teks_(u.nama).toUpperCase()) throw tolak_('Data ini sudah tercatat atas nama Anda sendiri.');
  var ada = DB.find('OwnershipRequests', function (r) { return r.Status === 'Pending' && teks_(r.Company).toLowerCase() === target.toLowerCase() && teks_(r.Requester_Name).toLowerCase() === teks_(u.nama).toLowerCase(); });
  if (ada) throw tolak_('Anda sudah punya pengajuan berstatus Menunggu untuk perusahaan ini.');
  DB.insert('OwnershipRequests', [{ Request_ID: idBaru_('REQ'), Timestamp: sekarang_(), Company: target, Requester_Name: u.nama, Requester_Email: u.email, Current_Owner: pemilik, Status: 'Pending' }]);
  catat_(u.email, 'Request alih data: ' + target);
  return { pesan: 'Pengajuan alih kepemilikan terkirim ke Manajemen.' };
} });

aksi('ownership.list', { cache: true, roles: PERAN.SALES_MENU, fn: function (ctx) {
  var u = ctx.user, approver = punyaPeran_(u, PERAN_OWNERSHIP), hp = {};
  DB.all('Leads').forEach(function (l) { var d = String(l.Phone || '').replace(/\D/g, ''); if (d && l.Company_Name) hp[d] = l.Company_Name; });
  DB.all('Customers').forEach(function (c) { var d = String(c.Phone_1 || '').replace(/\D/g, ''); if (d && c.Company_Name) hp[d] = c.Company_Name; });
  var data = DB.all('OwnershipRequests').filter(function (r) {
    return r.Request_ID && (approver || teks_(r.Requester_Email).toLowerCase() === u.email || teks_(r.Requester_Name).toUpperCase() === teks_(u.nama).toUpperCase());
  }).map(function (r) {
    var raw = teks_(r.Company), dig = raw.replace(/\D/g, ''), hpSaja = dig.length >= 9 && !/[a-z]/i.test(raw);
    return { id: r.Request_ID, tanggal: r.Timestamp, company: raw, companyTerurai: hpSaja ? hp[dig] || '' : '', pemohon: r.Requester_Name, pemohonEmail: approver ? r.Requester_Email : '', pemilik: r.Current_Owner, status: teks_(r.Status) || 'Pending' };
  }).reverse();
  return { data: data, approver: approver };
} });

aksi('ownership.proses', { tulis: true, roles: PERAN_OWNERSHIP, fn: function (ctx, p) {
  var u = ctx.user, r = DB.get('OwnershipRequests', p.id), status = p.status === 'Approved' ? 'Approved' : 'Rejected';
  if (!r) throw tolak_('Pengajuan tidak ditemukan.');
  if (teks_(r.Status) !== 'Pending') throw tolak_('Pengajuan ini sudah diproses (' + r.Status + ').');
  if (milikPemohon_(u, r) && !punyaPeran_(u, PERAN.GLOBAL)) throw galat_('FORBIDDEN', 'Pengajuan Anda sendiri harus diputuskan oleh atasan.');
  DB.update('OwnershipRequests', r.Request_ID, { Status: status });
  var pindah = { lead: 0, cust: 0 };
  if (status === 'Approved') {
    var pemohon = DB.get('Users', r.Requester_Email), cabang = teks_(pemohon && pemohon.Cabang) || 'Pusat', nama = teks_(r.Requester_Name);
    var comp = teks_(r.Company), kp = kunciPT_(comp), dig = comp.replace(/\D/g, ''), modeHp = dig.length >= 9 && !/[a-z]/i.test(comp);
    var cocok = function (namaPT, hp) { return (kp && kunciPT_(namaPT) === kp) || teks_(namaPT).toLowerCase() === comp.toLowerCase() || (modeHp && String(hp || '').replace(/\D/g, '') === dig); };
    DB.all('Leads').forEach(function (l) { if (cocok(l.Company_Name, l.Phone)) { DB.update('Leads', l.ID, { Sales_Name: nama, Cabang: cabang }); pindah.lead++; } });
    DB.all('Customers').forEach(function (c) { if (cocok(c.Company_Name, c.Phone_1)) { DB.update('Customers', c.ID, { Sales_In_Charge: nama, Cabang: cabang }); pindah.cust++; } });
  }
  catat_(u.email, 'Ownership ' + status + ': ' + r.Company + ' ke ' + r.Requester_Name);
  return { pesan: status === 'Approved' ? 'Disetujui. ' + pindah.lead + ' lead dan ' + pindah.cust + ' customer dipindahkan ke ' + r.Requester_Name + '.' : 'Pengajuan ditolak.' };
} });

// ============================================================ SUPERADMIN
var PERAN_SEMUA = ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SPV', 'SALES', 'SAMPLING', 'TEKNIS', 'CS_LAB', 'ANALIS', 'LAB',
  'REPORTING', 'MANAGER_TEKNIS', 'FINANCE', 'ADMIN_SUPPORT', 'ADMIN_INPUT', 'RESIGN', 'NONAKTIF'];
/** Kunci Pengaturan yang boleh diubah dari layar (Kelas C). DOC_UNLOCK_REQUESTS_JSON dikelola sistem. */
var PENGATURAN_BOLEH = PENGATURAN_BAWAAN.map(function (r) { return r[0]; }).filter(function (k) { return k !== 'DOC_UNLOCK_REQUESTS_JSON'; }).concat(['PRICING_APP_URL']);

aksi('admin.data', { cache: true, roles: ['SUPERADMIN'], fn: function () {
  var users = DB.all('Users').filter(function (r) { return r.Email; }).map(function (r) {
    return { nama: teks_(r.Nama), email: teks_(r.Email).toLowerCase(), role: teks_(r.Role) || 'SALES', cabang: teks_(r.Cabang) || 'Pusat', login: teks_(r.Last_Login), sandiAman: !!r.Pass_Hash, roleSebelum: teks_(r.Role_Sebelum) };
  }).sort(function (a, b) { return a.nama.localeCompare(b.nama); });
  var ket = {}, awal = {}; PENGATURAN_BAWAAN.forEach(function (r) { ket[r[0]] = r[2]; awal[r[0]] = r[1]; });
  var set = PENGATURAN_BOLEH.map(function (k) { var r = DB.get('Pengaturan', k); var mg = /^MARGIN_/.test(k);   // arti batas margin berubah di f5i: keterangan lama di sheet tidak dipakai
    return { key: k, value: r ? String(r.Setting_Value) : mg ? awal[k] : '', desc: (!mg && r && teks_(r.Keterangan)) || ket[k] || '' }; });
  var log = DB.all('Activity_Log').slice(-200).reverse().map(function (l) { return { t: l.Timestamp, email: l.Email, aktivitas: l.Activity }; });
  var cabang = {}; users.forEach(function (x) { cabang[x.cabang] = 1; });
  return { users: users, pengaturan: set, log: log, ai: statusAi_(), peran: PERAN_SEMUA, cabang: Object.keys(cabang).sort(), saya: '' };
} });

aksi('admin.userSimpan', { tulis: true, roles: ['SUPERADMIN'], fn: function (ctx, p) {
  var email = teks_(p.email).toLowerCase(), nama = teks_(p.nama), roles = parsePeran_(p.role), cabang = teks_(p.cabang) || 'Pusat', baru = !p.lama;
  var f = {};
  if (!nama) f.nama = 'Nama wajib diisi.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) f.email = 'Email tidak valid.';
  if (!roles.length) f.role = 'Pilih minimal satu peran.';
  var asing = roles.filter(function (r) { return PERAN_SEMUA.indexOf(r) < 0; });
  if (asing.length) f.role = 'Peran tidak dikenal: ' + asing.join(', ');
  var sandi = String(p.sandi || '');
  if (sandi && (sandi.length < 8 || !/\d/.test(sandi) || !/[A-Za-z]/.test(sandi))) f.sandi = 'Minimal 8 karakter, memuat huruf dan angka.';
  if (Object.keys(f).length) throw galat_('VALIDATION', 'Periksa kembali isian akun.', f);
  var ada = DB.get('Users', email), dibuat = '';
  if (baru && ada) throw galat_('VALIDATION', 'Email sudah terdaftar.', { email: 'Email sudah terdaftar.' });
  if (!baru && teks_(p.lama).toLowerCase() !== email) throw tolak_('Email akun tidak dapat diubah. Buat akun baru lalu hapus akun lama.');
  if (!baru && !ada) throw tolak_('Akun tidak ditemukan.');
  if (!baru && email === ctx.user.email && roles.indexOf('SUPERADMIN') < 0) throw tolak_('Anda tidak bisa mencabut peran SUPERADMIN dari akun yang sedang dipakai.');
  var patch = { Nama: nama, Role: roles.join(', '), Cabang: cabang };
  if (baru && !sandi) { sandi = acak_(12); dibuat = sandi; }
  if (sandi) { var salt = Utilities.getUuid(); patch.Pass_Hash = hashPass_(sandi, salt); patch.Pass_Salt = salt; patch.Password = ''; }
  if (baru) { patch.Email = email; patch.Timestamp = sekarang_(); DB.insert('Users', [patch]); }
  else {
    var ubahPeran = parsePeran_(ada.Role).join(',') !== roles.join(',');
    DB.update('Users', email, patch);
    if (ubahPeran || sandi || teks_(ada.Cabang) !== cabang || teks_(ada.Nama) !== nama) cabutSesi_(email);   // token lama memuat peran lama
  }
  catat_(ctx.user.email, 'Superadmin ' + (baru ? 'buat' : 'ubah') + ' akun: ' + email + ' (' + roles.join(', ') + ')');
  return { pesan: baru ? 'Akun dibuat.' : 'Akun diperbarui.' + (sandi ? ' Sandi baru aktif, sesi lama ditutup.' : ''), sandiAwal: dibuat };
} });

aksi('admin.userStatus', { tulis: true, roles: ['SUPERADMIN'], fn: function (ctx, p) {
  var email = teks_(p.email).toLowerCase(), r = DB.get('Users', email);
  if (!r) throw tolak_('Akun tidak ditemukan.');
  if (email === ctx.user.email) throw tolak_('Tidak dapat menonaktifkan akun yang sedang dipakai.');
  DB.pastikanKolom('Users', ['Role_Sebelum']);
  var aktif = parsePeran_(r.Role).indexOf('NONAKTIF') < 0 && parsePeran_(r.Role).indexOf('RESIGN') < 0, baru;
  if (aktif) { baru = 'NONAKTIF'; DB.update('Users', email, { Role: baru, Role_Sebelum: teks_(r.Role) }); }
  else { baru = parsePeran_(p.role || r.Role_Sebelum || 'SALES').filter(function (x) { return x !== 'NONAKTIF' && x !== 'RESIGN'; }).join(', ') || 'SALES'; DB.update('Users', email, { Role: baru, Role_Sebelum: '' }); }
  cabutSesi_(email);
  catat_(ctx.user.email, 'Superadmin ubah status akun ' + email + ' -> ' + baru);
  return { pesan: aktif ? 'Akun dinonaktifkan. Login dikunci, histori tetap aman.' : 'Akun diaktifkan kembali sebagai ' + baru + '.' };
} });

aksi('admin.userHapus', { tulis: true, roles: ['SUPERADMIN'], fn: function (ctx, p) {
  var email = teks_(p.email).toLowerCase();
  if (email === ctx.user.email) throw tolak_('Tidak dapat menghapus akun yang sedang dipakai.');
  if (!DB.get('Users', email)) throw tolak_('Akun tidak ditemukan.');
  DB.hapus('Users', email); cabutSesi_(email);
  catat_(ctx.user.email, 'Superadmin hapus akun: ' + email);
  return { pesan: 'Akun dihapus.' };
} });

aksi('admin.handover', { tulis: true, roles: PERAN_HANDOVER, fn: function (ctx, p) {
  var dari = teks_(p.dari), ke = teks_(p.ke), D = dari.toUpperCase();
  if (!dari || !ke) throw tolak_('Pilih sales lama (resign) dan sales penerima.');
  if (D === ke.toUpperCase()) throw tolak_('Sales penerima tidak boleh sama dengan sales lama.');
  var penerima = DB.find('Users', function (r) { return teks_(r.Nama).toUpperCase() === ke.toUpperCase(); }), cabang = teks_(p.cabang) || teks_(penerima && penerima.Cabang) || 'Pusat';
  var n = { cust: 0, lead: 0, ql: 0, job: 0 }, pindahQl = {};
  DB.all('Customers').forEach(function (c) { if (teks_(c.Sales_In_Charge).toUpperCase() === D) { DB.update('Customers', c.ID, { Sales_In_Charge: ke, Cabang: cabang }); n.cust++; } });
  DB.all('Leads').forEach(function (l) { if (teks_(l.Sales_Name).toUpperCase() === D && l.Status !== 'Won') { DB.update('Leads', l.ID, { Sales_Name: ke, Cabang: cabang }); n.lead++; } });
  // QL Won/Lost historis TETAP atas nama sales lama agar omzet bulanan tidak berubah
  DB.all('Quotations').forEach(function (q) { if (teks_(q.Sales_Name).toUpperCase() === D && ['Draft', 'Terkirim', 'Jadwal Kontrak'].indexOf(teks_(q.Status_QL)) > -1) { DB.update('Quotations', q.QL_ID, { Sales_Name: ke }); pindahQl[q.QL_ID] = 1; n.ql++; } });
  // Rincian RAB ikut pindah, kalau tidak sales penerima tidak bisa membuka atau merevisinya
  DB.all('Penawaran').forEach(function (h) { if (pindahQl[h.QL_ID]) DB.update('Penawaran', h.ID_Draft, { Sales_Nama: ke, Sales_Email: teks_(penerima && penerima.Email) || h.Sales_Email }); });
  DB.all('Job_Tracking').forEach(function (j) { if (teks_(j.Sales_Name).toUpperCase() === D && j.Status_Bayar !== 'Lunas (Paid)') { DB.update('Job_Tracking', j.Job_ID, { Sales_Name: ke }); n.job++; } });
  if (p.tandaiResign !== false) {
    var lama = DB.find('Users', function (r) { return teks_(r.Nama).toUpperCase() === D; });
    if (lama) { DB.pastikanKolom('Users', ['Role_Sebelum']); DB.update('Users', lama.Email, { Role: 'RESIGN', Role_Sebelum: teks_(lama.Role) }); cabutSesi_(lama.Email); }
  }
  catat_(ctx.user.email, 'Handover sales resign: ' + dari + ' -> ' + ke + ' (' + n.cust + ' cust, ' + n.lead + ' lead, ' + n.ql + ' QL, ' + n.job + ' job)');
  return { pesan: 'Handover selesai: ' + n.cust + ' customer, ' + n.lead + ' lead aktif, ' + n.ql + ' QL berjalan, ' + n.job + ' job dipindahkan ke ' + ke + '. Histori QL Won/Lost tetap atas nama ' + dari + '.' };
} });

aksi('admin.pengaturanSimpan', { tulis: true, roles: ['SUPERADMIN'], fn: function (ctx, p) {
  var daftar = (p && p.items) || [], f = {}, ubah = 0, rek = false, mg = {};
  ['MARGIN_MIN', 'MARGIN_TIER2', 'MARGIN_DIREKTUR'].forEach(function (k) { mg[k] = cfgRab_()[k]; });
  daftar.forEach(function (it) {
    var k = teks_(it.key).toUpperCase(), v = String(it.value === undefined ? '' : it.value).trim();
    if (PENGATURAN_BOLEH.indexOf(k) < 0) return;
    if (/_DAYS$|_REPEAT$|_NOMINAL|_H_MINUS$|^CUTOFF_DAY/.test(k) && !/^\d+$/.test(v)) f[k] = 'Harus angka bulat.';
    if (k === 'CUTOFF_DAY_REGULAR' && (+v < 1 || +v > 28)) f[k] = 'Antara 1 dan 28.';
    if (/_JSON$/.test(k)) { try { JSON.parse(v || '{}'); } catch (e) { f[k] = 'Format JSON tidak valid.'; } }
    if (/^MARGIN_/.test(k)) { v = v.replace(',', '.'); if (!/^\d+(\.\d+)?$/.test(v) || +v <= 0 || +v >= 100) f[k] = 'Isi angka di antara 0 dan 100, mis. 35.'; else mg[k] = +v; }
    if (k === 'WO_FORMAT_TEMPLATE' && v.indexOf('{NO}') < 0) f[k] = 'Wajib memuat {NO}.';
    if (k === 'PRICING_APP_URL' && v && !/^https:\/\//.test(v)) f[k] = 'Harus diawali https://';
    if (k === 'REKENING_LAIN_TEXT' && uraiRekening_(v).some(function (r) { return r.replace(/\D/g, '').length < 5; })) f[k] = 'Setiap rekening harus memuat nomornya. Baris kosong hanya untuk memisahkan rekening.';
    if (f[k]) return;
    var r = DB.get('Pengaturan', k);
    if (r) { if (String(r.Setting_Value) !== v) { DB.update('Pengaturan', k, { Setting_Value: v }); ubah++; rek = rek || /^REKENING/.test(k); } }
    else { DB.insert('Pengaturan', [{ Setting_Key: k, Setting_Value: v, Keterangan: '' }]); ubah++; rek = rek || /^REKENING/.test(k); }
  });
  if (!f.MARGIN_TIER2 && mg.MARGIN_TIER2 > mg.MARGIN_MIN) f.MARGIN_TIER2 = 'Tidak boleh lebih besar dari MARGIN_MIN (' + mg.MARGIN_MIN + ').';
  if (!f.MARGIN_DIREKTUR && mg.MARGIN_DIREKTUR > mg.MARGIN_TIER2) f.MARGIN_DIREKTUR = 'Tidak boleh lebih besar dari MARGIN_TIER2 (' + mg.MARGIN_TIER2 + ').';
  if (Object.keys(f).length) throw galat_('VALIDATION', 'Ada pengaturan yang tidak valid.', f);
  catat_(ctx.user.email, 'Superadmin ubah pengaturan sistem (' + ubah + ' nilai' + (rek ? ', termasuk rekening kantor' : '') + ')');
  return { pesan: ubah ? ubah + ' pengaturan disimpan.' : 'Tidak ada perubahan.' };
} });

/** Hitung ulang Bulan_Tutup_Buku QL bertanggal Desember tahun target (setelah tanggal tutup buku akhir tahun ditetapkan). */
aksi('admin.selaraskanDes', { tulis: true, roles: ['SUPERADMIN'], fn: function (ctx, p) {
  var th = parseInt(p.tahun, 10); if (!(th >= 2020 && th <= 2099)) throw tolak_('Tahun tidak valid.');
  _SET = null; var n = 0;
  DB.all('Quotations').forEach(function (q) {
    var d = q.Status_QL === 'Won' && tglObj_(q.Tanggal_Won) ? tglObj_(q.Tanggal_Won) : tglObj_(q.Timestamp);
    if (!d || d.getFullYear() !== th || d.getMonth() !== 11) return;
    var bb = bulanBuku_(d); if (normalBulanBuku_(q.Bulan_Tutup_Buku) !== bb) { DB.update('Quotations', q.QL_ID, { Bulan_Tutup_Buku: bb }); n++; }
  });
  catat_(ctx.user.email, 'Selaraskan bulan buku Des ' + th + ' (' + n + ' QL)');
  return { pesan: 'Penyelarasan Desember ' + th + ' selesai (cut-off ' + tglIndo_(cutoffAkhirTahun_(th)) + '). ' + n + ' QL diperbarui.' };
} });

/** Simpan konfigurasi AI. Kunci kosong = tidak berubah; '__HAPUS__' = hapus. Kunci hanya ke Script Properties. */
aksi('admin.aiSimpan', { tulis: true, roles: ['SUPERADMIN'], fn: function (ctx, p) {
  var prov = teks_(p.provider).toUpperCase() === 'GROK' ? 'GROK' : 'GEMINI';
  setProp_('AI_PROVIDER', prov); setProp_('AI_MODEL', teks_(p.model) || AI_MODEL_BAWAAN[prov]); setProp_('AI_CUSTOM_PROMPT', String(p.konteks || '').trim().slice(0, 2000));
  [['kunciGemini', 'AI_GEMINI_KEY'], ['kunciGrok', 'AI_GROK_KEY']].forEach(function (x) {
    var v = String(p[x[0]] || '').trim();
    if (v === '__HAPUS__') delProp_(x[1]); else if (v) { if (v.length < 20 || /\s/.test(v)) throw galat_('VALIDATION', 'Format API key tidak valid.', (function () { var o = {}; o[x[0]] = 'Format API key tidak valid.'; return o; })()); setProp_(x[1], v); }
  });
  CacheService.getScriptCache().remove('ai_model_gemini');
  catat_(ctx.user.email, 'Superadmin ubah konfigurasi AI (' + prov + ')');
  return { pesan: 'Konfigurasi AI disimpan di Script Properties.', ai: statusAi_() };
} });

aksi('admin.aiUji', { roles: ['SUPERADMIN'], fn: function (ctx, p) {
  var c = konfigAi_(), prov = teks_(p.provider).toUpperCase() === 'GROK' ? 'GROK' : teks_(p.provider) ? 'GEMINI' : c.provider, t0 = Date.now();
  var r = panggilAi_('Anda asisten uji koneksi. Balas hanya JSON valid: {"status":"OK"}', 'Tes koneksi Ekalab CRM.', { provider: prov, model: prov === c.provider ? c.model : AI_MODEL_BAWAAN[prov], kunci: c.kunci[prov] || '' });
  if (!r.ok) throw galat_('AI', r.tanpaKunci ? 'API key ' + prov + ' belum tersimpan.' : 'Gagal terhubung ke ' + prov + ': ' + r.pesan);
  return { pesan: 'Koneksi ' + r.provider + ' (' + r.model + ') berhasil dalam ' + (Date.now() - t0) + ' ms.' };
} });

/**
 * Kapasitas Google Drive akun yang menjalankan backend, dan isi database Sheets (batas Google: 10 juta sel per spreadsheet).
 * batas 0 = Google tidak memberi batas untuk akun ini.
 */
aksi('admin.kapasitas', { roles: ['SUPERADMIN'], fn: function () {
  var o = { terpakai: null, batas: null, akun: '', sel: null, selMaks: 10000000, tab: [], waktu: sekarang_() };
  try { o.terpakai = Number(DriveApp.getStorageUsed()); o.batas = Math.max(0, Number(DriveApp.getStorageLimit()) || 0); } catch (e) { o.galatDrive = pesanAman_(e); }
  try { o.akun = Session.getEffectiveUser().getEmail(); } catch (e) { }
  try {
    var semua = ss_().getSheets().map(function (sh) { return { nama: sh.getName(), baris: Math.max(0, sh.getLastRow() - 1), sel: sh.getMaxRows() * sh.getMaxColumns() }; });
    o.sel = semua.reduce(function (t, x) { return t + x.sel; }, 0);
    o.tab = semua.sort(function (a, b) { return b.sel - a.sel || b.baris - a.baris; }).slice(0, 5);
  } catch (e) { o.galatSheet = pesanAman_(e); }
  return o;
} });
