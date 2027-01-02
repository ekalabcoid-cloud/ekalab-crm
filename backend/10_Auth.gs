/**
 * AUTENTIKASI & BOOT — login (hash + salt, migrasi otomatis dari sandi lama), boot 1 panggilan, menu per peran.
 */
var MENU = [
  { id: 'home', label: 'Home', grup: 'utama', ikon: 'home', peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SPV', 'SALES'] },
  { id: 'aktivitas', label: 'Aktivitas Harian', grup: 'utama', ikon: 'list', peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SPV', 'SALES'] },
  { id: 'leads', label: 'My Leads', grup: 'utama', ikon: 'users', peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SPV', 'SALES'] },
  { id: 'rab', label: 'Penawaran & RAB', grup: 'utama', ikon: 'calc', peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SPV', 'SALES', 'ADMIN_INPUT'] },
  { id: 'customers', label: 'Customers', grup: 'utama', ikon: 'building', badge: 'WON', peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SPV', 'SALES', 'ADMIN_INPUT', 'FINANCE'] },
  { id: 'tracking', label: 'Tracking & Planner', grup: 'utama', ikon: 'flask', badge: 'LAB', fase: 2, peran: null },
  { id: 'capaian', label: 'Capaian Sales', grup: 'laporan', ikon: 'target', peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SPV', 'SALES'] },
  { id: 'executive', label: 'Executive Summary', grup: 'laporan', ikon: 'briefcase', fase: 3, peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'FINANCE', 'ADMIN_SUPPORT'] },
  { id: 'analytics', label: 'Analytics & Laporan', grup: 'laporan', ikon: 'chart', fase: 3, peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'FINANCE', 'ADMIN_SUPPORT'] },
  { id: 'analisis', label: 'Analisis Daerah & Industri', grup: 'laporan', ikon: 'chart', fase: 3, peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'FINANCE', 'ADMIN_SUPPORT'] },
  { id: 'parameter', label: 'Parameter & Komoditas', grup: 'laporan', ikon: 'flask', fase: 3, peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'FINANCE', 'ADMIN_SUPPORT', 'MANAGER_TEKNIS'] },
  { id: 'evaluasi', label: 'Evaluasi Sales & AI', grup: 'laporan', ikon: 'spark', badge: 'MGR', fase: 3, peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG'] },
  { id: 'margin', label: 'Laporan Margin RAB', grup: 'laporan', ikon: 'chart', peran: ['KEPALA_CABANG', 'MANAGER_SALES', 'DIREKTUR', 'FINANCE', 'ADMIN', 'SUPERADMIN'] },
  { id: 'leaderboard', label: 'Leaderboard', grup: 'laporan', ikon: 'trophy', fase: 3, peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SALES'] },
  { id: 'ownership', label: 'Ownership Request', grup: 'laporan', ikon: 'swap', fase: 3, peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SPV', 'SALES'] },
  { id: 'biaya', label: 'Isi Biaya (HPP)', grup: 'admin', ikon: 'calc', peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_TEKNIS', 'MANAGER_SALES', 'FINANCE'] },
  { id: 'master', label: 'Master Data', grup: 'admin', ikon: 'file', peran: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_TEKNIS', 'MANAGER_SALES', 'FINANCE'] },
  { id: 'superadmin', label: 'Superadmin', grup: 'admin', ikon: 'shield', fase: 3, peran: ['SUPERADMIN'] }
];
var FASE_AKTIF = 3;

function menuUntuk_(user) {
  var murniInput = punyaPeran_(user, ['ADMIN_INPUT']) && !punyaPeran_(user, PERAN.SALES_MENU);
  return MENU.filter(function (m) {
    if (murniInput && (m.id === 'home' || m.id === 'aktivitas' || m.id === 'leads')) return false;
    return !m.peran || punyaPeran_(user, m.peran);
  }).map(function (m) { return { id: m.id, label: m.label, grup: m.grup, ikon: m.ikon, badge: m.badge || '', segera: (m.fase || 1) > FASE_AKTIF }; });
}
function halamanAwal_(user, menu) {
  var ids = menu.map(function (m) { return m.id; });
  if (ids.indexOf('home') > -1) return 'home';
  if (ids.indexOf('rab') > -1 && punyaPeran_(user, ['ADMIN_INPUT'])) return 'rab';
  return 'tracking';
}

// ---------- login ----------
aksi('auth.login', { publik: true, tulis: true, fn: function (ctx, p) {
  var email = teks_(p.email).toLowerCase(), pass = String(p.password || '');
  if (!email || !pass) throw tolak_('Email dan password wajib diisi.');
  var c = CacheService.getScriptCache(), kGagal = 'gagal_' + hashPendek_(email), nGagal = +(c.get(kGagal) || 0);
  if (nGagal >= 5) throw galat_('LOCKED', 'Terlalu banyak percobaan gagal. Coba lagi 15 menit lagi.');
  var u = DB.get('Users', email);
  var cocok = false;
  if (u) {
    if (u.Pass_Hash && u.Pass_Salt) cocok = samaAman_(hashPass_(pass, u.Pass_Salt), u.Pass_Hash);
    else if (String(u.Password || '') !== '' && samaAman_(String(u.Password).trim(), pass.trim())) {
      cocok = true;   // akun lama: sandi teks biasa → langsung diubah menjadi hash
      var salt = Utilities.getUuid();
      DB.update('Users', email, { Pass_Hash: hashPass_(pass.trim(), salt), Pass_Salt: salt, Password: '' });
    }
  }
  if (!cocok) { c.put(kGagal, String(nGagal + 1), 900); throw galat_('AUTH_FAILED', 'Email atau password salah.'); }
  var roles = parsePeran_(u.Role);
  if (roles.indexOf('RESIGN') > -1 || roles.indexOf('NONAKTIF') > -1) throw galat_('AUTH_FAILED', 'Akun ini berstatus Resign / Nonaktif. Silakan hubungi Superadmin.');
  c.remove(kGagal);
  var user = { email: email, nama: teks_(u.Nama) || 'Pengguna', role: teks_(u.Role) || 'SALES', cabang: teks_(u.Cabang) || 'Pusat' };
  DB.update('Users', email, { Last_Login: sekarang_() });
  catat_(email, 'Login Successful (v4)');
  user.roles = parsePeran_(user.role);
  return { token: buatSesi_(user), me: profil_(user) };
} });

function profil_(u) { return { email: u.email, nama: u.nama, role: u.role, cabang: u.cabang, inisial: String(u.nama || '?').charAt(0).toUpperCase() }; }

// ---------- boot: semua yang dibutuhkan kerangka app dalam 1 panggilan ----------
aksi('auth.boot', { cache: true, fn: function (ctx) {
  var u = ctx.user, menu = menuUntuk_(u), tt = tungguTeknis_(u), nT = (tt.M_Regulasi || 0) + (tt.Usulan_Parameter || 0);
  menu.forEach(function (m) { if (m.id === 'master' && nT) m.badge = nT + ' cek'; });
  return {
    me: profil_(u),
    menu: menu,
    awal: halamanAwal_(u, menu),
    hak: {
      hapus: punyaPeran_(u, PERAN.HAPUS),
      hapusQL: punyaPeran_(u, ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES']),
      approverDok: approverDok_(u),
      sensorHarga: sensorHarga_(u),
      lintasSales: lingkup_(u) !== 'sendiri',
      dataPT: true,                                        // backend sudah mengenal alamat/NPWP/kontak tambahan di Lead
      custDataSaja: !punyaPeran_(u, PERAN_CUST),           // Finance: hanya melengkapi alamat, NPWP, dan kontak
      backdate: punyaPeran_(u, ['SUPERADMIN', 'ADMIN', 'ADMIN_INPUT']),
      approvalHarga: levelApprover_(u),
      tanyaAi: true
    },
    badge: badgeKunci_(u),
    sales: daftarSalesAktif_(u),
    pengaturan: { alarmHari: +pengaturan_('ALARM_CUSTOMER_DAYS', '15'), qlBerlaku: +pengaturan_('QL_VALID_DAYS', '30'), cutoff: +pengaturan_('CUTOFF_DAY_REGULAR', '25'), cutoffDes: fmtTgl_(cutoffAkhirTahun_(new Date().getFullYear())) },
    kategori: KATEGORI,
    versi: APP_VERSION
  };
} });

aksi('auth.gantiSandi', { tulis: true, fn: function (ctx, p) {
  var u = DB.get('Users', ctx.user.email);
  if (!u) throw tolak_('Akun tidak ditemukan.');
  var lama = String(p.lama || ''), baru = String(p.baru || '');
  var cocok = u.Pass_Hash ? samaAman_(hashPass_(lama, u.Pass_Salt), u.Pass_Hash) : samaAman_(String(u.Password || ''), lama);
  if (!cocok) throw tolak_('Password lama salah.');
  if (baru.length < 8 || !/\d/.test(baru) || !/[A-Za-z]/.test(baru)) throw tolak_('Password baru minimal 8 karakter dan memuat huruf serta angka.');
  var salt = Utilities.getUuid();
  DB.update('Users', ctx.user.email, { Pass_Hash: hashPass_(baru, salt), Pass_Salt: salt, Password: '' });
  catat_(ctx.user.email, 'Ganti password');
  return { pesan: 'Password berhasil diganti.' };
} });

aksi('app.sop', { cache: true, fn: function () { return { teks: pengaturan_('SOP_TEXT', '') }; } });

/** Daftar Sales lapangan aktif (untuk filter audit), sesuai lingkup cabang. */
function daftarSalesAktif_(user) {
  var lk = lingkup_(user, ['FINANCE']), out = [], lihat = {};
  if (lk === 'sendiri') return [user.nama];
  DB.all('Users').forEach(function (r) {
    var nm = teks_(r.Nama); if (!nm) return;
    var rr = parsePeran_(r.Role);
    if (rr.indexOf('RESIGN') > -1 || rr.indexOf('NONAKTIF') > -1) return;
    if (!(rr.indexOf('SALES') > -1 || rr.indexOf('SPV_SALES') > -1 || rr.indexOf('SPV') > -1)) return;
    var up = nm.toUpperCase(); if (up.indexOf('ADMIN') > -1 || up.indexOf('EKALAB ') === 0) return;
    if (lk === 'cabang' && teks_(r.Cabang).toUpperCase() !== String(user.cabang).toUpperCase()) return;
    if (!lihat[nm.toLowerCase()]) { lihat[nm.toLowerCase()] = 1; out.push(nm); }
  });
  return out.sort(function (a, b) { return a.localeCompare(b); });
}
