/**
 * KEAMANAN — sesi HMAC tanpa penyimpanan, hash sandi + salt, RBAC multi-role.
 * Semua rahasia hanya di Script Properties (aturan gas-rahasia-script-properties).
 */
var SESI_JAM = 24 * 7;   // sesi geser 7 hari (diperbarui otomatis bila sudah lewat separuh)

// ---------- Kriptografi ----------
function acak_(n, huruf) {
  huruf = huruf || 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  var s = '';
  while (s.length < n) {
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Math.random())
      .forEach(function (b) { if (s.length < n) s += huruf[(b & 0xff) % huruf.length]; });
  }
  return s;
}
function hashPass_(pass, salt) {
  var h = String(pass);
  for (var i = 0; i < 300; i++) h = Utilities.base64Encode(Utilities.computeHmacSha256Signature(h + salt, salt));
  return h;
}
function samaAman_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function samarkan_(v) { v = String(v || ''); return !v ? '' : v.length <= 8 ? '••••••' : v.slice(0, 4) + '••••••' + v.slice(-3); }

// ---------- Token sesi ----------
function secret_() { var s = prop_('SESSION_SECRET'); if (!s) { s = acak_(64); setProp_('SESSION_SECRET', s); flushProp_(); } return s; }
function hmac_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, secret_())).replace(/=+$/, ''); }
function signToken_(p) { var body = Utilities.base64EncodeWebSafe(JSON.stringify(p)).replace(/=+$/, ''); return body + '.' + hmac_(body); }
function buatSesi_(u) {
  var now = Date.now();
  return signToken_({ e: u.email, n: u.nama, r: u.role, b: u.cabang, i: now, x: now + SESI_JAM * 3600e3 });
}
/** Kembalikan user {email,nama,role,cabang,roles[]} atau null. sesi.tokenBaru diisi bila perlu diperbarui. */
function verifikasiToken_(t, sesi) {
  try {
    var parts = String(t || '').split('.');
    if (parts.length !== 2 || !samaAman_(hmac_(parts[0]), parts[1])) return null;
    var b = parts[0]; while (b.length % 4) b += '=';
    var p = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(b)).getDataAsString());
    if (!p.x || p.x < Date.now()) return null;
    var rev = Number(CacheService.getScriptCache().get('rev_' + p.e) || prop_('REV_' + p.e) || 0);
    if (p.i < rev) return null;
    var u = { email: p.e, nama: p.n || '', role: p.r || '', cabang: p.b || 'Pusat' };
    u.roles = parsePeran_(u.role);
    if (sesi && p.x - Date.now() < (SESI_JAM * 3600e3) / 2) sesi.tokenBaru = buatSesi_(u);
    return u;
  } catch (e) { return null; }
}
/** Cabut semua sesi milik email (dipakai saat peran/status akun berubah). */
function cabutSesi_(email) {
  var t = String(Date.now());
  setProp_('REV_' + String(email).toLowerCase(), t);
  CacheService.getScriptCache().put('rev_' + String(email).toLowerCase(), t, 21600);
}
function rotasiSecretSesi() { setProp_('SESSION_SECRET', acak_(64)); flushProp_(); Logger.log('SESSION_SECRET dirotasi. Semua sesi aktif berakhir.'); }

// ---------- Peran (RBAC) ----------
var PERAN = {
  GLOBAL: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES'],
  CABANG: ['KEPALA_CABANG', 'SPV_SALES', 'SPV'],
  SALES_MENU: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SPV', 'SALES'],
  OPERASIONAL: ['SAMPLING', 'TEKNIS', 'CS_LAB', 'ANALIS', 'LAB', 'REPORTING', 'MANAGER_TEKNIS', 'FINANCE', 'ADMIN_SUPPORT', 'ADMIN_INPUT'],
  HAPUS: ['SUPERADMIN', 'ADMIN'],
  SENSOR_HARGA: ['SAMPLING', 'TEKNIS', 'CS_LAB', 'ANALIS', 'LAB', 'REPORTING', 'MANAGER_TEKNIS']
};
function parsePeran_(raw) {
  return String(raw || '').toUpperCase().split(/[,\/|]+/).map(function (r) { return r.trim().replace(/\s+/g, '_'); }).filter(Boolean);
}
function punyaPeran_(user, daftar) {
  var roles = user.roles || parsePeran_(user.role);
  for (var i = 0; i < daftar.length; i++) {
    var t = String(daftar[i]).toUpperCase();
    if (roles.indexOf(t) > -1) return true;
    if (t === 'ADMIN_SUPPORT' && roles.indexOf('ADMINSUPPORT') > -1) return true;
    if (t === 'ADMIN_INPUT' && roles.indexOf('ADMININPUT') > -1) return true;
    if (t === 'SPV_SALES' && roles.indexOf('SPV') > -1) return true;
  }
  return false;
}
/**
 * Lingkup data baris untuk user: 'global' | 'cabang' | 'sendiri'.
 * ekstraGlobal: peran tambahan yang melihat semua (mis. FINANCE untuk QL).
 */
function lingkup_(user, ekstraGlobal) {
  if (punyaPeran_(user, PERAN.GLOBAL.concat(['ADMIN_SUPPORT', 'ADMIN_INPUT']).concat(ekstraGlobal || []))) return 'global';
  if (punyaPeran_(user, PERAN.CABANG)) return 'cabang';
  return 'sendiri';
}
function bolehLihat_(user, lk, salesBaris, cabangBaris) {
  if (lk === 'global') return true;
  var nm = String(user.nama || '').trim().toUpperCase();
  if (lk === 'cabang') return String(cabangBaris || '').trim().toUpperCase() === String(user.cabang || '').trim().toUpperCase() || String(salesBaris || '').trim().toUpperCase() === nm;
  return String(salesBaris || '').trim().toUpperCase() === nm;
}
function sensorHarga_(user) {
  return punyaPeran_(user, PERAN.SENSOR_HARGA) && !punyaPeran_(user, PERAN.GLOBAL.concat(PERAN.CABANG, ['SALES', 'FINANCE', 'ADMIN_SUPPORT']));
}

// ---------- Redaksi log ----------
var POLA_RAHASIA = /(token|password|passwd|sandi|secret|rahasia|credential|api[_-]?key|apikey|hash|salt|authorization|otp|pin)/i;
function redaksi_(o, depth) {
  depth = depth || 0;
  if (o === null || typeof o !== 'object' || depth > 4) return o;
  if (Array.isArray(o)) return o.map(function (x) { return redaksi_(x, depth + 1); });
  var out = {};
  Object.keys(o).forEach(function (k) { out[k] = POLA_RAHASIA.test(k) ? '[DISAMARKAN]' : redaksi_(o[k], depth + 1); });
  return out;
}

// ---------- Lupa password Superadmin ----------
/** Dijalankan pemilik proyek dari editor Apps Script: membuat password baru untuk akun Superadmin, lalu menampilkannya di Log eksekusi.
 *  Akun yang dipilih: yang emailnya sama dengan akun Google yang menjalankan; bila tidak ada, Superadmin aktif pertama. */
function resetAksesDarurat() {
  var saya = String(Session.getEffectiveUser().getEmail() || '').toLowerCase().trim();
  var daftar = DB.all('Users').filter(function (x) { var r = parsePeran_(x.Role); return r.indexOf('SUPERADMIN') > -1 && r.indexOf('NONAKTIF') < 0 && r.indexOf('RESIGN') < 0; });
  var u = daftar.filter(function (x) { return teks_(x.Email).toLowerCase() === saya; })[0] || daftar[0];
  if (!u) { Logger.log('Tidak ada akun Superadmin yang aktif. Di sheet Users, isi kolom Role salah satu akun dengan SUPERADMIN, lalu jalankan lagi.'); return; }
  var email = teks_(u.Email).toLowerCase(), p = acak_(12, 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz') + acak_(2, '23456789'), salt = Utilities.getUuid();
  DB.update('Users', email, { Pass_Hash: hashPass_(p, salt), Pass_Salt: salt, Password: '' });
  cabutSesi_(email);
  CacheService.getScriptCache().remove('gagal_' + hashPendek_(email));
  ['EMERGENCY_SALT', 'EMERGENCY_PASS_HASH', 'DARURAT_KUNCI_SAMPAI'].forEach(delProp_);   // sisa cara lama yang tidak pernah dibaca saat login
  catat_(email, 'Password Superadmin dibuat ulang dari editor Apps Script');
  flush_(); flushProp_();
  Logger.log('Password baru (catat sekarang, hanya tampil sekali): email = ' + email + '  password = ' + p + '  Setelah masuk, segera ganti lewat tombol kunci di kanan atas.');
}
