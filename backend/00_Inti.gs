/**
 * EKALAB CRM v4 — INTI BACKEND (REST JSON)
 * Pola: gas-pro-api + gas-scale-turbo2 + gas-rahasia-script-properties
 *
 * Kontrak: POST text/plain { action, token, payload }
 *   → { ok, data, error:{code,message,fields}, ms, v, cached?, tokenBaru?, sesudah? }
 *
 * Seluruh akses Sheets lewat DB.* (tabel di memori + cache berversi) dan flush_() sekali.
 */
var APP_VERSION = '4.0.0-f5t';

// Registry aksi: A['modul.aksi'] = { roles:[...]|null, tulis:bool, publik:bool, cache:bool, fn:function(ctx,p) }
var A = {};
function aksi(nama, def) { A[nama] = def; }

// ============================================================
// PINTU MASUK
// ============================================================
function doPost(e) {
  var t0 = Date.now(), req, res;
  try { req = JSON.parse(e.postData.contents); }
  catch (x) { return json_({ ok: false, error: { code: 'VALIDATION', message: 'Format permintaan tidak valid.' } }); }
  try {
    if (req.action === 'batch') {
      var calls = (req.payload && req.payload.calls) || [];
      res = { ok: true, data: calls.slice(0, 10).map(function (c) {
        var a = A[c.action];
        if (!a || a.tulis) return { ok: false, error: { code: 'VALIDATION', message: 'Batch hanya untuk aksi baca.' } };
        return jalankan_({ action: c.action, token: req.token, payload: c.payload || {} });
      }) };
    } else {
      var sesudah = req.payload && req.payload._sesudah;
      if (sesudah) delete req.payload._sesudah;
      res = jalankan_(req);
      if (res.ok && sesudah) res.sesudah = bacaSesudah_(sesudah, res, req.token);
    }
  } catch (err) {
    res = { ok: false, error: { code: 'SERVER', message: pesanAman_(err) } };
  }
  res.ms = Date.now() - t0; res.v = APP_VERSION;
  if (res.ms > 5000) console.warn('LAMBAT ' + req.action + ' ' + res.ms + ' ms');
  return json_(res);
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.w) return json_({ ok: true, data: hangatkan_(String(p.w)) });
  return json_({ ok: true, data: { app: 'Ekalab CRM', versi: APP_VERSION } });
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function pesanAman_(err) {
  var m = String((err && err.message) || err || 'Terjadi kesalahan.');
  return m.replace(/(token|secret|password|key)\s*[:=]\s*\S+/ig, '$1=[DISAMARKAN]').slice(0, 400);
}

/** Jalankan satu aksi: verifikasi token, RBAC, cache L2, eksekusi. */
function jalankan_(req) {
  var a = A[req.action];
  if (!a) return { ok: false, error: { code: 'VALIDATION', message: 'Aksi tidak dikenal: ' + req.action } };
  var p = req.payload || {}, sesi = {}, user = null;
  if (!a.publik) {
    user = verifikasiToken_(req.token, sesi);
    if (!user) return { ok: false, error: { code: 'AUTH_REQUIRED', message: 'Sesi berakhir. Silakan masuk kembali.' } };
    if (a.roles && !punyaPeran_(user, a.roles)) return { ok: false, error: { code: 'FORBIDDEN', message: 'Peran Anda tidak memiliki akses ke fitur ini.' } };
  }
  var kunci = null;
  if (!a.tulis && a.cache && !p._fresh) {
    kunci = 'r_' + versi_('data') + '_' + (user ? user.email : 'publik') + '_' + req.action + '_' + hashPendek_(JSON.stringify(p));
    var hit = CacheX.get(kunci);
    if (hit) { hit.cached = true; if (sesi.tokenBaru) hit.tokenBaru = sesi.tokenBaru; return hit; }
  }
  delete p._fresh;
  var res;
  try {
    var ctx = { user: user, req: req, setelah: [] };
    if (a.pra) p._pra = a.pra(ctx, p);                    // kerja lambat (unggah Drive) di LUAR lock
    var data = a.tulis ? kunci_(function () { return a.fn(ctx, p); }) : a.fn(ctx, p);
    ctx.setelah.forEach(function (f) { try { f(); } catch (e) { console.warn('setelah: ' + e); } });   // mis. buang berkas lama ke Trash
    res = { ok: true, data: data };
  } catch (e) {
    if (p._pra && p._pra.urlBaru) p._pra.urlBaru.forEach(function (u) { try { buangBerkasUrl_(u); } catch (x) { } });   // batalkan unggahan
    res = { ok: false, error: { code: e.code || 'SERVER', message: pesanAman_(e), fields: e.fields || null } };
    if (!e.code) console.error(req.action + ': ' + (e.stack || e));
  }
  if (kunci && res.ok) CacheX.put(kunci, res, 300);
  if (sesi.tokenBaru) res.tokenBaru = sesi.tokenBaru;
  if (!a.tulis && (Object.keys(_PEND).length || _LOG.length)) kunciDanFlush_();   // aksi baca yang mencatat log
  return res;
}

/** Data halaman awal per menu (dipakai '@awal' di _sesudah login: user operasional langsung mendapat data Tracking). */
var MUAT_HALAMAN = { home: [['home.data', {}], ['capaian.data', {}]], tracking: [['tracking.list', {}], ['dok.kunciList', {}]], ql: [['ql.list', {}], ['dok.kunciList', {}]], rab: [['ql.list', {}], ['dok.kunciList', {}]] };
function bacaSesudah_(daftar, res, tokenAwal) {
  var token = res.tokenBaru || (res.data && res.data.token) || tokenAwal, luas = [];
  (daftar || []).forEach(function (c) {
    if (c[0] !== '@awal') return luas.push(c);
    var u = verifikasiToken_(token, {}); if (!u) return;
    (MUAT_HALAMAN[halamanAwal_(u, menuUntuk_(u))] || []).forEach(function (x) { luas.push(x.concat([1])); });
  });
  return luas.slice(0, 6).map(function (c) {
    if (c[2]) { var r0 = jalankan_({ action: c[0], token: token, payload: Object.assign({}, c[1] || {}) }); r0.minta = [c[0], c[1] || {}]; return r0; }
    var a = A[c[0]];
    if (!a || a.tulis) return { ok: false, error: { code: 'VALIDATION', message: '_sesudah hanya untuk aksi baca.' } };
    return jalankan_({ action: c[0], token: token, payload: c[1] || {} });
  });
}

function galat_(code, message, fields) { var e = new Error(message); e.code = code; if (fields) e.fields = fields; return e; }
function tolak_(message) { return galat_('VALIDATION', message); }

// ============================================================
// SCRIPT PROPERTIES (baca sekali, tulis sekali per eksekusi)
// ============================================================
var _PROP = null, _PROP_UBAH = {};
function PROPS_() { return PropertiesService.getScriptProperties(); }
function prop_(k, def) { if (!_PROP) _PROP = PROPS_().getProperties(); var v = _PROP[k]; return v === undefined || v === null || v === '' ? (def === undefined ? '' : def) : v; }
function setProp_(k, v) { if (v === '' || v === null || v === undefined) return delProp_(k); if (!_PROP) _PROP = PROPS_().getProperties(); _PROP[k] = String(v); _PROP_UBAH[k] = String(v); }   // nilai kosong = hapus (editor Script Properties menolak nilai kosong)
function delProp_(k) { PROPS_().deleteProperty(k); if (_PROP) delete _PROP[k]; delete _PROP_UBAH[k]; }
function flushProp_() { if (Object.keys(_PROP_UBAH).length) { PROPS_().setProperties(_PROP_UBAH); _PROP_UBAH = {}; } }

// ============================================================
// CACHEX (nilai besar dipecah) + VERSI CACHE
// ============================================================
var CacheX = {
  SZ: 45000,   // karakter; aman untuk batas 100 KB per nilai walau ada teks multibyte
  c: function () { return CacheService.getScriptCache(); },
  get: function (key) {
    try {
      var c = this.c(), head = c.get(key); if (head == null) return null;
      if (head.indexOf('__chunks:') !== 0) return JSON.parse(head);
      var n = +head.slice(9), keys = []; for (var i = 0; i < n; i++) keys.push(key + '#' + i);
      var parts = c.getAll(keys), s = '';
      for (var j = 0; j < n; j++) { if (parts[keys[j]] == null) return null; s += parts[keys[j]]; }
      return JSON.parse(s);
    } catch (e) { return null; }
  },
  put: function (key, val, ttl) {
    try {
      var s = JSON.stringify(val), c = this.c();
      if (s.length <= this.SZ) { c.put(key, s, ttl); return true; }
      var n = Math.ceil(s.length / this.SZ); if (n > 60) return false;
      var m = {}; for (var i = 0; i < n; i++) m[key + '#' + i] = s.substr(i * this.SZ, this.SZ);
      c.putAll(m, ttl); c.put(key, '__chunks:' + n, ttl); return true;
    } catch (e) { return false; }
  }
};

var _VERS = null;
function versi_(lingkup) {
  if (!_VERS) { var raw = CacheService.getScriptCache().get('vers'); _VERS = raw ? JSON.parse(raw) : {}; }
  if (!_VERS[lingkup]) { _VERS[lingkup] = Utilities.getUuid().slice(0, 8); CacheService.getScriptCache().put('vers', JSON.stringify(_VERS), 21600); }
  return _VERS[lingkup];
}
function naikkanVersi_(lingkup) {
  var c = CacheService.getScriptCache(), raw = c.get('vers'); _VERS = raw ? JSON.parse(raw) : {};
  lingkup.forEach(function (s) { _VERS[s] = Utilities.getUuid().slice(0, 8); });
  c.put('vers', JSON.stringify(_VERS), 21600);
}
/** Jalankan manual dari editor setelah mengedit langsung di Google Sheets. */
function bersihkanCache() { CacheService.getScriptCache().remove('vers'); _VERS = null; }
function hashPendek_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s)).slice(0, 16); }

// ============================================================
// MESIN DB: tabel di memori + unit-of-work + cache tabel write-through
// ============================================================
var _SS = null, _DB = {}, _PEND = {}, _LOG = [];
function ss_() {
  if (!_SS) {
    var id = prop_('SPREADSHEET_ID');
    if (!id) throw galat_('SETUP', 'SPREADSHEET_ID belum diatur. Jalankan setupAplikasi() di editor Apps Script.');
    _SS = SpreadsheetApp.openById(id);
  }
  return _SS;
}
function sheet_(t) { var sh = ss_().getSheetByName(t); if (!sh) throw galat_('SETUP', 'Tab "' + t + '" tidak ada. Jalankan setupAplikasi().'); return sh; }

function keString_(v) {
  if (v instanceof Date) {
    if (isNaN(v.getTime())) return '';
    var tz = 'Asia/Jakarta', jam = Utilities.formatDate(v, tz, 'HH:mm');
    if (v.getFullYear() < 1901) return jam;
    return Utilities.formatDate(v, tz, jam === '00:00' ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm');
  }
  if (typeof v === 'number' && Math.abs(v) > 1e11 && Math.floor(v) === v) return String(v);   // no. HP/NPWP tersimpan sebagai angka
  return v;
}

function muatTabel_(t) {
  if (_DB[t]) return _DB[t];
  var key = 't_' + t + '_' + versi_('tab_' + t), hit = CacheX.get(key);
  if (hit) { _DB[t] = { head: hit.head, rows: hit.rows, n0: hit.rows.length, idx: null, hapus: {} }; return _DB[t]; }
  var sh = sheet_(t), last = sh.getLastRow(), lastCol = Math.max(1, sh.getLastColumn());
  var head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
  while (head.length && !head[head.length - 1]) head.pop();
  var vals = last > 1 && head.length ? sh.getRange(2, 1, last - 1, head.length).getValues() : [];
  var rows = vals.map(function (r) {
    var o = {}, kosong = true;
    head.forEach(function (h, j) { if (h) { o[h] = keString_(r[j]); if (o[h] !== '' && o[h] !== null) kosong = false; } });
    if (kosong) o.__kosong = true;
    return o;
  });
  _DB[t] = { head: head, rows: rows, n0: rows.length, idx: null, hapus: {} };
  if (!(SKEMA[t] && SKEMA[t].tanpaCache)) CacheX.put(key, { head: head, rows: rows }, 3600);
  return _DB[t];
}
function pk_(t) { return (SKEMA[t] && SKEMA[t].pk) || 'ID'; }
function indeks_(t) {
  var d = muatTabel_(t), pk = pk_(t);
  if (!d.idx || d.idxN !== d.rows.length) {
    d.idx = {};
    d.rows.forEach(function (r, i) { var k = String(r[pk] || '').trim(); if (k && !d.hapus[i]) d.idx[t === 'Users' ? k.toLowerCase() : k] = i; });
    d.idxN = d.rows.length;
  }
  return d.idx;
}
function sel_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') v = JSON.stringify(v);
  if (typeof v === 'string' && /^[=+@]/.test(v)) v = "'" + v;
  if (typeof v === 'string' && /^-/.test(v) && !/^-?\d/.test(v) && v !== '-') v = "'" + v;
  if (typeof v === 'string' && v.length > 49000) v = v.slice(0, 49000);
  return v;
}

var DB = {
  all: function (t) { var d = muatTabel_(t); return d.rows.filter(function (r, i) { return !r.__kosong && !d.hapus[i]; }); },
  get: function (t, id) { var i = indeks_(t)[t === 'Users' ? String(id).toLowerCase().trim() : String(id).trim()]; return i === undefined ? null : muatTabel_(t).rows[i]; },
  find: function (t, fn) { var a = DB.all(t); for (var i = 0; i < a.length; i++) if (fn(a[i])) return a[i]; return null; },
  insert: function (t, rows) {
    var d = muatTabel_(t), p = _PEND[t] = _PEND[t] || { tambah: [], ubah: {}, tulisUlang: false };
    rows.forEach(function (r) { d.rows.push(r); p.tambah.push(r); });
    d.idx = null;
    return rows;
  },
  update: function (t, id, patch) {
    var d = muatTabel_(t), i = indeks_(t)[t === 'Users' ? String(id).toLowerCase().trim() : String(id).trim()];
    if (i === undefined) throw tolak_('Data ' + id + ' tidak ditemukan di ' + t + '.');
    Object.keys(patch).forEach(function (k) { d.rows[i][k] = patch[k]; });
    var p = _PEND[t] = _PEND[t] || { tambah: [], ubah: {}, tulisUlang: false };
    if (i < d.n0) p.ubah[i] = 1;
    return d.rows[i];
  },
  /** Hapus permanen (jarang): tabel ditulis ulang utuh saat flush. */
  hapus: function (t, id) {
    var d = muatTabel_(t), i = indeks_(t)[String(id).trim()];
    if (i === undefined) throw tolak_('Data ' + id + ' tidak ditemukan di ' + t + '.');
    d.hapus[i] = 1; d.idx = null;
    var p = _PEND[t] = _PEND[t] || { tambah: [], ubah: {}, tulisUlang: false };
    p.tulisUlang = true;
  },
  /** Hapus permanen semua baris yang cocok (untuk tabel berkunci gabungan, mis. M_Regulasi_Parameter). */
  hapusBila: function (t, fn) {
    var d = muatTabel_(t), n = 0;
    d.rows.forEach(function (r, i) { if (!r.__kosong && !d.hapus[i] && fn(r)) { d.hapus[i] = 1; n++; } });
    if (n) { d.idx = null; var p = _PEND[t] = _PEND[t] || { tambah: [], ubah: {}, tulisUlang: false }; p.tulisUlang = true; }
    return n;
  },
  /** Tab yang belum dibuat dianggap kosong (tabel baru sebelum pertama kali diisi). */
  allBila: function (t) { return _DB[t] || ss_().getSheetByName(t) ? DB.all(t) : []; },
  /** Buat tab baru dari SKEMA bila belum ada, tanpa perlu menjalankan setupAplikasi() lagi. */
  pastikanTab: function (t) {
    if (_DB[t] || ss_().getSheetByName(t)) return;
    var kol = SKEMA[t].kolom, sh = ss_().insertSheet(t);
    sh.getRange(1, 1, 1, kol.length).setValues([kol]);
    sh.getRange(1, 1, 1, kol.length).setFontWeight('bold').setBackground('#e8eefc');
    (SKEMA[t].teks || []).forEach(function (k) { sh.getRange(1, kol.indexOf(k) + 1, sh.getMaxRows(), 1).setNumberFormat('@'); });   // "1-2" hari tidak berubah menjadi tanggal
    sh.setFrozenRows(1);
  },
  /** Kolom baru ditambahkan di sisi kanan (additive) bila belum ada. */
  pastikanKolom: function (t, kolom) {
    var d = muatTabel_(t), baru = kolom.filter(function (k) { return d.head.indexOf(k) < 0; });
    if (!baru.length) return;
    var sh = sheet_(t);
    sh.getRange(1, d.head.length + 1, 1, baru.length).setValues([baru]);
    baru.forEach(function (k, i) { if (((SKEMA[t] || {}).teks || []).indexOf(k) > -1) sh.getRange(1, d.head.length + 1 + i, sh.getMaxRows(), 1).setNumberFormat('@'); });   // nomor seperti 12/5 tidak berubah menjadi tanggal
    baru.forEach(function (k) { d.head.push(k); });
    var p = _PEND[t] = _PEND[t] || { tambah: [], ubah: {}, tulisUlang: false };
    p.kepala = true;
  }
};

/** Catat log aktivitas (append-only, tidak dimuat ke memori). */
function catat_(email, aktivitas) { _LOG.push([sekarang_(), String(email || ''), String(aktivitas || '').slice(0, 500)]); }

function flush_() {
  var ubahTab = [];
  Object.keys(_PEND).forEach(function (t) {
    var p = _PEND[t], d = _DB[t], sh = sheet_(t), head = d.head;
    var baris = function (r) { return head.map(function (c) { return c ? sel_(r[c]) : ''; }); };
    if (p.tulisUlang) {
      var sisa = d.rows.filter(function (r, i) { return !d.hapus[i]; });
      var lama = Math.max(sh.getLastRow() - 1, 0);
      if (sisa.length + 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), sisa.length + 1 - sh.getMaxRows() + 200);
      if (sisa.length) sh.getRange(2, 1, sisa.length, head.length).setValues(sisa.map(baris));
      if (lama > sisa.length) sh.getRange(2 + sisa.length, 1, lama - sisa.length, head.length).clearContent();
      d.rows = sisa; d.hapus = {}; d.n0 = sisa.length; d.idx = null;
    } else {
      var idx = Object.keys(p.ubah).map(Number).sort(function (a, b) { return a - b; }), i = 0;
      while (i < idx.length) {
        var a = idx[i], b = a;
        while (i + 1 < idx.length && idx[i + 1] - b <= 1) { i++; b = idx[i]; }
        sh.getRange(a + 2, 1, b - a + 1, head.length).setValues(d.rows.slice(a, b + 1).map(baris));
        i++;
      }
      if (p.tambah.length) {
        var mulai = d.n0 + 2, perlu = mulai + p.tambah.length - 1, maks = sh.getMaxRows();
        if (perlu > maks) sh.insertRowsAfter(maks, perlu - maks + 200);
        sh.getRange(mulai, 1, p.tambah.length, head.length).setValues(p.tambah.map(baris));
        d.n0 = d.rows.length;
      }
    }
    ubahTab.push(t);
  });
  if (_LOG.length) {
    try {
      var shL = sheet_('Activity_Log'), m = shL.getLastRow() + 1;
      shL.getRange(m, 1, _LOG.length, 3).setValues(_LOG);
    } catch (e) { console.warn('Log gagal: ' + e); }
    _LOG = [];
  }
  if (ubahTab.length) {
    naikkanVersi_(ubahTab.map(function (t) { return 'tab_' + t; }).concat(['data']));
    ubahTab.forEach(function (t) { var d = _DB[t]; if (!(SKEMA[t] && SKEMA[t].tanpaCache)) CacheX.put('t_' + t + '_' + versi_('tab_' + t), { head: d.head, rows: d.rows }, 3600); });
  }
  _PEND = {};
  flushProp_();
}

function kunci_(fn) {
  var l = LockService.getScriptLock();
  if (!l.tryLock(20000)) throw galat_('SERVER_BUSY', 'Server sedang sibuk. Mencoba ulang otomatis…');
  try { _DB = {}; _VERS = null; _SET = null; var r = fn(); flush_(); return r; }
  catch (e) { _PEND = {}; _DB = {}; _LOG = []; _PROP_UBAH = {}; throw e; }
  finally { l.releaseLock(); }
}
function kunciDanFlush_() { var l = LockService.getScriptLock(); if (!l.tryLock(15000)) return; try { flush_(); } finally { l.releaseLock(); } }

// ============================================================
// HANGATKAN CACHE (ping frontend + pemicu tiap menit)
// ============================================================
function hangatkan_(lingkup) {
  var c = CacheService.getScriptCache(), flag = 'warm_' + lingkup;
  if (c.get(flag)) return 'lewati';
  c.put(flag, '1', lingkup === 'tick' ? 50 : 60);
  ['Users', 'Pengaturan', 'Leads', 'Quotations', 'Customers', 'Daily_Activities', 'Layanan_Customer', 'Job_Tracking'].forEach(function (t) { try { muatTabel_(t); } catch (e) { } });
  return 'ok';
}
/** Pasang sebagai pemicu waktu tiap 1 menit (opsional, lihat panduan). */
function pemicuMenit() { if (prop_('KEEP_WARM', 'on') !== 'off') hangatkan_('tick'); }
