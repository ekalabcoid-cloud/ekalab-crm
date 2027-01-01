/* Ekalab CRM v4 — inti frontend: API, lapisan data SWR, sesi, router, kerangka & komponen UI.
 * Standar gas-scale-turbo2: 1 klik ≤ 1 perjalanan jaringan, kembali ke menu = 0 panggilan, F5 tanpa menunggu. */
'use strict';
var CFG = window.CONFIG || {};
var VERSI_APP = '4.0.0-f5q';

// ============================================================ utilitas
function $(s, el) { return (el || document).querySelector(s); }
function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
function esc(v) { return String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function debounce(fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; }
function jeda(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
function rp(n) { n = Number(n) || 0; return 'Rp ' + Math.round(n).toLocaleString('id-ID'); }
function rpRingkas(n) { n = Number(n) || 0; if (n >= 1e9) return 'Rp ' + (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace('.', ',') + ' M'; if (n >= 1e6) return 'Rp ' + (n / 1e6).toFixed(n >= 1e8 ? 0 : 1).replace('.', ',') + ' Jt'; return rp(n); }
function angka(v) { return parseFloat(String(v === undefined || v === null ? '' : v).replace(/[^\d]/g, '')) || 0; }
var BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
function tglObj(s) { if (!s) return null; var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/); if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)); var d = new Date(s); return isNaN(d) ? null : d; }
function tglId(s, jam) { var d = tglObj(s); if (!d) return s ? esc(s) : '-'; var t = d.getDate() + ' ' + BLN[d.getMonth()] + ' ' + d.getFullYear(); return jam && (d.getHours() || d.getMinutes()) ? t + ', ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) : t; }
function isoHari(d) { d = d || new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function tambahHari(n, dari) { var d = dari ? tglObj(dari) : new Date(); d.setDate(d.getDate() + n); return isoHari(d); }
function selisihHari(s) { var d = tglObj(s); if (!d) return null; var h = new Date(); h.setHours(0, 0, 0, 0); d.setHours(0, 0, 0, 0); return Math.round((d - h) / 864e5); }
function labelHari(h) { if (h === null || h === undefined) return ''; if (h === 0) return 'Hari ini'; if (h < 0) return 'Lewat ' + (-h) + ' hari'; return h + ' hari lagi'; }
function waLink(hp, teks) { var n = String(hp || '').replace(/\D/g, ''); if (!n) return ''; if (n.charAt(0) === '0') n = '62' + n.slice(1); else if (n.indexOf('62') !== 0 && n.length < 13) n = '62' + n; return 'https://wa.me/' + n + (teks ? '?text=' + encodeURIComponent(teks) : ''); }
function hashData(d) { var s = typeof d === 'string' ? d : JSON.stringify(d), h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; }
function cocokCari(obj, q, kolom) { if (!q) return true; q = q.toLowerCase(); for (var i = 0; i < kolom.length; i++) { var v = obj[kolom[i]]; if (v && String(v).toLowerCase().indexOf(q) > -1) return true; } return false; }

// ============================================================ ikon SVG (tanpa CDN)
var IKON = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7"/><path d="M16 4a4 4 0 0 1 0 8M22 21c0-3-1.5-5.5-4-6.5"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7 15h10"/>',
  calc: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h4"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 17l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  cari: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  segar: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  keluar: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/>',
  bulan: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  matahari: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  tutup: '<path d="M18 6 6 18M6 6l12 12"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/>',
  hapus: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  wa: '<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/><path d="M9 9.5c.5 2 2 3.5 4 4l1-1 2 1c-.3 1-1 1.5-2 1.5-3 0-6-3-6-6 0-1 .5-1.7 1.5-2l1 2z"/>',
  telp: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  naik: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  kunci: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  bukaKunci: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  unggah: '<path d="M12 16V4M7 9l5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  tautan: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  cek: '<path d="M5 12l5 5L20 7"/>',
  jam: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alarm: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21h4"/>',
  panah: '<path d="M9 18l6-6-6-6"/>',
  kiri: '<path d="M15 18l-6-6 6-6"/>',
  tanya: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.7M12 17h.01"/>',
  sandi: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l2 2M15 8l2 2"/>',
  bintang: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'
};
function ikon(n, kelas) { return '<svg class="ik ' + (kelas || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (IKON[n] || IKON.file) + '</svg>'; }

// ============================================================ bilah progres
var Muat = {
  n: 0, el: null,
  mulai: function () { this.el = this.el || $('#progres'); if (!this.el) return; if (this.n++ === 0) { this.el.className = ''; void this.el.offsetWidth; this.el.className = 'jalan'; } },
  selesai: function () { if (!this.el) return; this.n = Math.max(0, this.n - 1); if (!this.n) this.el.className = 'selesai'; }
};

// ============================================================ klien API (POST text/plain → tanpa preflight)
var BACA = {};
function aksiBaca(daftar) { daftar.split(/\s+/).forEach(function (a) { if (a) BACA[a] = 1; }); }
aksiBaca('auth.boot home.data aktivitas.list lead.list ql.list customer.list dok.kunciList app.sop tracking.list exec.data analytics.data leaderboard.data capaian.data capaian.rinci ownership.list admin.data eval.data ql.saran');
/* Aksi AI: tidak mengubah data (cache tidak perlu dibuang) tetapi juga TIDAK diulang otomatis (mahal & lambat). */
var NETRAL = { 'exec.scqa': 1, 'eval.ai': 1, 'admin.aiUji': 1, 'ai.tanya': 1, 'admin.kapasitas': 1 };
function ApiError(code, message, fields) { this.code = code || 'SERVER'; this.message = message || 'Terjadi kesalahan.'; this.fields = fields || null; }
ApiError.prototype = Object.create(Error.prototype);

var API = {
  token: '', putus: false, lastMs: 0, versiServer: '',
  panggil: function (action, payload, o) {
    o = o || {};
    var self = this, req = { action: action, token: this.token, payload: payload || {} };
    if (o.sesudah) req.payload._sesudah = o.sesudah;
    if (!CFG.GAS_API_URL || /XXXX/.test(CFG.GAS_API_URL)) return Promise.reject(new ApiError('KONFIG', 'URL server (GAS_API_URL) belum diisi di js/config.js.'));
    if (!o.diam) Muat.mulai();
    return this._kirim(req, o, 0).then(function (res) {
      if (!o.diam) Muat.selesai();
      if (res.tokenBaru) { self.token = res.tokenBaru; Sesi.simpanToken(res.tokenBaru); }
      if (res.ms != null) self.lastMs = res.ms;
      if (res.v) self.versiServer = res.v;
      if (!res.ok) {
        var er = res.error || {};
        if (er.code === 'AUTH_REQUIRED' && action !== 'auth.login') Sesi.berakhir(er.message);
        throw new ApiError(er.code, er.message, er.fields);
      }
      if (!BACA[action] && !NETRAL[action] && action !== 'batch') {
        if (/^(biaya|master)\.|^admin\.pengaturanSimpan$/.test(action)) delete Data.c[Data.kunci('rab.master', {})];   // harga katalog berubah: penawaran tidak boleh memakai salinan lama
        Data.setelahTulis(o.sesudah, res.sesudah);
      }
      return o.lengkap ? res : res.data;
    }, function (err) {
      if (!o.diam) Muat.selesai();
      throw err instanceof ApiError ? err : new ApiError('JARINGAN', (err && err.message) || 'Koneksi gagal.');
    });
  },
  _kirim: function (req, o, coba) {
    var self = this, ctrl = window.AbortController ? new AbortController() : null;
    var batas = setTimeout(function () { if (ctrl) ctrl.abort(); }, o.batasMs || (req.payload && (req.payload.file || req.payload.files) ? 120000 : 45000));
    var bolehUlang = BACA[req.action] || req.action === 'batch';
    return fetch(CFG.GAS_API_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(req), redirect: 'follow', signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) { clearTimeout(batas); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (t) { try { return JSON.parse(t); } catch (e) { throw new Error('Respons server bukan JSON. Periksa URL /exec dan akses "Anyone".'); } })
      .then(function (res) {
        self.putus = false;
        if (!res.ok && res.error && res.error.code === 'SERVER_BUSY' && coba < 2) return jeda(700 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        return res;
      }, function (err) {
        clearTimeout(batas);
        if (bolehUlang && coba < 2) return jeda(600 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        self.putus = true;
        throw new ApiError('JARINGAN', err && err.name === 'AbortError' ? 'Server tidak merespons (batas waktu). Coba lagi.' : (err && /JSON/.test(err.message) ? err.message : 'Tidak dapat terhubung ke server.'));
      });
  },
  hangatkan: function (lingkup) {
    try {
      if (!CFG.GAS_API_URL) return;
      var k = 'warm_' + lingkup, t = +sessionStorage.getItem(k) || 0; if (Date.now() - t < 240000) return;
      sessionStorage.setItem(k, Date.now()); fetch(CFG.GAS_API_URL + '?w=' + lingkup, { mode: 'no-cors' }).catch(function () { });
    } catch (e) { }
  }
};

// ============================================================ lapisan data: SWR + dedupe + epoch + batcher + prefetch
var Data = {
  c: {}, inflight: {}, epoch: 0, dipakai: {}, antre: null, SEGAR: 30000,
  kunci: function (a, p) { return a + '|' + JSON.stringify(p || {}); },
  ambil: function (a, p, o) {
    o = o || {}; var k = this.kunci(a, p), e = this.c[k], segar = o.ttl == null ? this.SEGAR : o.ttl;
    this.dipakai[k] = 1;
    if (e && !o.paksa && !e.tulis) {
      if (e.basi || Date.now() - e.t > segar) this._jaringan(a, p, k, true);
      return Promise.resolve(e.d);
    }
    return this._jaringan(a, p || {}, k, false, o.paksa);
  },
  ada: function (a, p) { var e = this.c[this.kunci(a, p)]; return !!(e && !e.tulis); },
  _jaringan: function (a, p, k, latar, segarServer) {
    var self = this, ep = this.epoch;
    if (this.inflight[k]) return this.inflight[k];
    var kirim = segarServer ? Object.assign({ _fresh: true }, p) : p;
    var pr = this._antre(a, kirim, latar).then(function (d) {
      delete self.inflight[k];
      if (ep !== self.epoch && latar) return d;
      var lama = self.c[k], h = hashData(d);
      self.c[k] = { d: d, t: Date.now(), h: h };
      self.simpanSesi();
      if (latar && lama && lama.h !== h && self.dipakai[k]) Router.segarkanDiam();
      return d;
    }, function (er) { delete self.inflight[k]; if (latar) return null; throw er; });
    this.inflight[k] = pr; return pr;
  },
  _antre: function (a, p, diam) {
    var self = this;
    return new Promise(function (ok, gagal) {
      if (!self.antre) { self.antre = []; setTimeout(function () { self._kirimAntre(); }, 0); }
      self.antre.push({ a: a, p: p, ok: ok, gagal: gagal, diam: diam });
    });
  },
  _kirimAntre: function () {
    var q = this.antre; this.antre = null;
    while (q && q.length) {
      var paket = q.splice(0, 10);
      if (paket.length === 1) { var j = paket[0]; API.panggil(j.a, j.p, { diam: j.diam }).then(j.ok, j.gagal); continue; }
      (function (paket) {
        API.panggil('batch', { calls: paket.map(function (j) { return { action: j.a, payload: j.p }; }) }, { diam: paket.every(function (j) { return j.diam; }) })
          .then(function (hasil) {
            paket.forEach(function (j, i) {
              var r = hasil[i] || {};
              if (r.tokenBaru) { API.token = r.tokenBaru; Sesi.simpanToken(r.tokenBaru); }
              if (r.ok) j.ok(r.data);
              else { if (r.error && r.error.code === 'AUTH_REQUIRED') Sesi.berakhir(r.error.message); j.gagal(new ApiError((r.error || {}).code, (r.error || {}).message)); }
            });
          }, function (er) { paket.forEach(function (j) { j.gagal(er); }); });
      })(paket);
    }
  },
  setelahTulis: function (minta, hasil) {
    this.epoch++; var c = this.c, self = this;
    Object.keys(c).forEach(function (k) { c[k].basi = true; c[k].tulis = true; });
    (hasil || []).forEach(function (r, i) { var q = (r && r.minta) || (minta && minta[i]); if (r && r.ok && q) self.c[self.kunci(q[0], q[1])] = { d: r.data, t: Date.now(), h: hashData(r.data) }; });
    this.simpanSesi();
  },
  hapusSemua: function () { this.c = {}; this.inflight = {}; this.dipakai = {}; this.epoch++; try { sessionStorage.removeItem('swr_' + Sesi.uid()); } catch (e) { } },
  prefetch: function (daftar, segera) {
    var self = this, f = function () { daftar.forEach(function (x) { var k = self.kunci(x[0], x[1]); if (!self.c[k] && !self.inflight[k]) self._jaringan(x[0], x[1] || {}, k, true); }); };
    if (segera) f(); else if (window.requestIdleCallback) requestIdleCallback(f, { timeout: 2500 }); else setTimeout(f, 900);
  },
  simpanSesi: debounce(function () {
    try {
      var o = {}, n = 0;
      Object.keys(Data.c).sort(function (a, b) { return Data.c[b].t - Data.c[a].t; }).forEach(function (k) {
        var s = JSON.stringify(Data.c[k]); if (n + s.length > 3500000 || Object.keys(o).length >= 30) return; o[k] = Data.c[k]; n += s.length;
      });
      sessionStorage.setItem('swr_' + Sesi.uid(), JSON.stringify(o));
    } catch (e) { }
  }, 1200),
  pulihkanSesi: function () { try { var o = JSON.parse(sessionStorage.getItem('swr_' + Sesi.uid()) || '{}'); Object.keys(o).forEach(function (k) { o[k].basi = true; delete o[k].tulis; Data.c[k] = o[k]; }); } catch (e) { } }
};
function Q(a, p, o) { return Data.ambil(a, p, o); }
function T(a, p, o) { return API.panggil(a, p, o); }

// ============================================================ sesi
var Sesi = {
  boot: null, me: null,
  uid: function () { return (this.me && this.me.email) || 'anon'; },
  simpanToken: function (t) { try { localStorage.setItem('ekl_token', t); } catch (e) { } },
  simpan: function (token, me) { API.token = token; this.me = me; this.simpanToken(token); try { localStorage.setItem('ekl_me', JSON.stringify(me)); } catch (e) { } },
  pulihkan: function () { try { API.token = localStorage.getItem('ekl_token') || ''; this.me = JSON.parse(localStorage.getItem('ekl_me') || 'null'); } catch (e) { } return !!(API.token && this.me); },
  bootTersimpan: function () { try { return JSON.parse(sessionStorage.getItem('boot_' + this.uid()) || 'null'); } catch (e) { return null; } },
  terapkanBoot: function (b) { this.boot = b; this.me = b.me; try { sessionStorage.setItem('boot_' + this.uid(), JSON.stringify(b)); localStorage.setItem('ekl_me', JSON.stringify(b.me)); } catch (e) { } },
  hak: function (k) { return !!(this.boot && this.boot.hak && this.boot.hak[k]); },
  punya: function (peran) { var r = String((this.me && this.me.role) || '').toUpperCase(); return peran.some(function (p) { return r.indexOf(p) > -1; }); },
  masuk: function (email, password) {
    Data.hapusSemua();
    return T('auth.login', { email: email, password: password }, { lengkap: true, sesudah: [['auth.boot', {}], ['@awal', {}]] }).then(function (res) {   // '@awal' = data halaman awal sesuai peran
      Sesi.simpan(res.data.token, res.data.me);
      var boot = res.sesudah && res.sesudah[0];
      if (!boot || !boot.ok) return Q('auth.boot', {}, { paksa: true }).then(function (b) { Sesi.terapkanBoot(b); return b; });
      Sesi.terapkanBoot(boot.data);
      return boot.data;
    });
  },
  hapus: function () {
    try { sessionStorage.removeItem('boot_' + this.uid()); localStorage.removeItem('ekl_token'); localStorage.removeItem('ekl_me'); } catch (e) { }
    Data.hapusSemua(); API.token = ''; this.boot = null; this.me = null; HST = {};
  },
  keluar: function () { this.hapus(); location.hash = ''; Shell.tampilLogin(); },
  berakhir: function (pesan) { if (!API.token) return; this.hapus(); Shell.tampilLogin(); UI.toast(pesan || 'Sesi berakhir. Silakan masuk kembali.', 'peringatan'); }
};

// ============================================================ router instan
var Halaman = {}, HST = {};
function st(id, awal) { if (!HST[id]) HST[id] = Object.assign({}, awal || {}); return HST[id]; }
var Router = {
  seq: 0, aktif: null, ctx: null,
  daftar: function (id, def) { Halaman[id] = def; },
  urai: function () {
    var h = location.hash.replace(/^#\/?/, ''), bag = h.split('?'), q = {};
    (bag[1] || '').split('&').forEach(function (x) { if (!x) return; var kv = x.split('='); q[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || ''); });
    return { id: bag[0] === 'ql' ? 'rab' : (bag[0] || ''), q: q };   // tautan lama #/ql → menu Penawaran & RAB
  },
  ke: function (id, q) { var s = '#/' + id + (q ? '?' + Object.keys(q).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); }).join('&') : ''); if (location.hash === s) this.tampilkan(); else location.hash = s; },
  bolehBuka: function (id) { var m = (Sesi.boot && Sesi.boot.menu) || []; return m.some(function (x) { return x.id === id; }); },
  tampilkan: function (opsi) {
    opsi = opsi || {};
    if (!Sesi.boot) return;
    var r = this.urai(), id = r.id;
    if (!id || !Halaman[id] || !this.bolehBuka(id)) { id = Sesi.boot.awal || 'home'; if (!Halaman[id]) id = 'segera'; history.replaceState(null, '', '#/' + id); }
    var def = Halaman[id], seq = ++this.seq, isi = $('#isi'), self = this, gantiHal = this.aktif !== id;
    var menuItem = ((Sesi.boot.menu || []).filter(function (m) { return m.id === id; })[0]) || {};
    this.aktif = id;
    $('#judul-hal').textContent = def.judul || menuItem.label || 'Ekalab CRM';
    document.title = (def.judul || menuItem.label || 'Ekalab') + ' · Ekalab CRM';
    Shell.tandaiMenu(id);
    if (window.TanyaAi) TanyaAi.halaman(id);
    document.body.classList.remove('menu-buka');
    var el = document.createElement('div'); el.className = 'isi-hal';
    var ctx = this.ctx = {
      id: id, q: r.q, el: el, menu: menuItem, seq: seq,
      basi: function () { return seq !== self.seq; },
      on: function (ev, sel, fn) { el.addEventListener(ev, function (e) { var t = e.target.closest && e.target.closest(sel); if (t && el.contains(t)) fn(t, e); }); },
      aksi: function (nama, fn) { ctx.on('click', '[data-aksi="' + nama + '"]', function (t, e) { e.preventDefault(); fn(t.getAttribute('data-id'), t, e); }); },
      nanti: function (fn) { ctx._nanti.push(fn); }, _nanti: [],
      muatUlang: function () { self.tampilkan({ diam: true }); }
    };
    var gulir = opsi.diam ? window.scrollY : 0, kerangka = null;
    if (!opsi.diam) {
      kerangka = setTimeout(function () { if (seq === self.seq) { isi.innerHTML = '<div class="isi-hal">' + Kerangka[def.kerangka || 'tabel']() + '</div>'; } }, 90);
    } else { var lama = isi.firstElementChild; if (lama) lama.classList.add('meredup'); }
    Promise.resolve().then(function () { return def.render(ctx); }).then(function () {
      clearTimeout(kerangka);
      if (ctx.basi()) return;
      isi.innerHTML = ''; isi.appendChild(el);
      if (opsi.diam) { el.style.animation = 'none'; window.scrollTo(0, gulir); } else if (gantiHal) window.scrollTo(0, 0);
      ctx._nanti.forEach(function (f) { try { f(); } catch (e) { console.error(e); } });
    }).catch(function (er) {
      clearTimeout(kerangka);
      if (ctx.basi()) return;
      console.error(er);
      isi.innerHTML = '<div class="isi-hal"><div class="kartu isi" style="text-align:center;padding:40px">' + ikon('alarm') +
        '<h3>Gagal memuat halaman</h3><p class="redup">' + esc(er && er.message) + '</p><button class="btn utama" onclick="Router.segarkan()">' + ikon('segar') + ' Coba lagi</button></div></div>';
    });
  },
  segarkanDiam: debounce(function () { if (!$('.modal')) Router.tampilkan({ diam: true }); else Router._tertunda = true; }, 120),
  segarkan: function () {
    var def = Halaman[this.aktif]; if (!def) return;
    var muat = def.muat ? def.muat(this.ctx ? this.ctx.q : {}) : [];
    Promise.all(muat.map(function (x) { return Q(x[0], x[1], { paksa: true }); })).then(function () { Router.tampilkan({ diam: true }); UI.toast('Data terbaru dimuat.', 'ok'); }, function (e) { UI.galat(e); });
  }
};
var Kerangka = {
  tabel: function () { var s = '<div class="rangka" style="height:44px;margin-bottom:14px"></div><div class="kartu isi">'; for (var i = 0; i < 7; i++) s += '<div class="rangka" style="height:38px;margin:10px 0"></div>'; return s + '</div>'; },
  laporan: function () { var s = '<div class="rangka" style="height:44px;margin-bottom:14px"></div><div class="kisi kisi-4" style="margin-bottom:18px">'; for (var i = 0; i < 4; i++) s += '<div class="rangka" style="height:96px"></div>'; return s + '</div><div class="rangka" style="height:300px;margin-bottom:18px"></div><div class="rangka" style="height:300px"></div>'; },
  dasbor: function () { var s = '<div class="rangka" style="height:150px;border-radius:22px;margin-bottom:18px"></div><div class="kisi kisi-4" style="margin-bottom:18px">'; for (var i = 0; i < 4; i++) s += '<div class="rangka" style="height:84px"></div>'; s += '</div><div class="kisi kisi-4">'; for (i = 0; i < 4; i++) s += '<div class="rangka" style="height:260px"></div>'; return s + '</div>'; }
};

// ============================================================ komponen UI
var UI = {
  toast: function (pesan, jenis, judul) {
    var akar = $('#toast-akar'), el = document.createElement('div');
    el.className = 'toast ' + (jenis || '');
    el.innerHTML = (judul ? '<b>' + esc(judul) + '</b>' : '') + esc(pesan);
    akar.appendChild(el);
    setTimeout(function () { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(function () { el.remove(); }, 320); }, jenis === 'galat' ? 6000 : 3500);
  },
  galat: function (e) { UI.toast((e && e.message) || String(e), 'galat', e && e.code === 'JARINGAN' ? 'Koneksi' : 'Gagal'); },
  /* modal({ judul, isi, tombol:[{label,kelas,aksi(m),id}], lebar, saatTutup }) → { el, tutup, tombol(id) } */
  modal: function (o) {
    var akar = $('#modal-akar'), latar = document.createElement('div');
    latar.className = 'latar';
    latar.innerHTML = '<div class="modal ' + (o.lebar ? 'lebar' : '') + '" role="dialog" aria-modal="true"><div class="mk"><h3>' + esc(o.judul) + '</h3>' +
      (o.sub ? '<span class="lencana biru">' + esc(o.sub) + '</span>' : '') + '<button class="btn ikon kecil" data-tutup aria-label="Tutup">' + ikon('tutup') + '</button></div>' +
      '<div class="mi">' + (o.isi || '') + '</div>' + ((o.tombol || []).length ? '<div class="mf"></div>' : '') + '</div>';
    var m = { el: latar.querySelector('.modal'), latar: latar, tutup: function () { latar.remove(); document.removeEventListener('keydown', esc_); if (o.saatTutup) o.saatTutup(); if (!$('.modal') && Router._tertunda) { Router._tertunda = false; Router.segarkanDiam(); } } };
    var mf = latar.querySelector('.mf');
    (o.tombol || []).forEach(function (t) {
      var b = document.createElement('button'); b.className = 'btn ' + (t.kelas || ''); b.innerHTML = t.label; if (t.id) b.setAttribute('data-id', t.id);
      b.onclick = function () { if (!t.aksi) return m.tutup(); try { t.aksi(m, b); } catch (e) { console.error(e); UI.galat('Tombol ini gagal dijalankan: ' + e.message + '. Kirim gambar pesan ini ke pengelola.'); } };
      mf.appendChild(b);
    });
    m.tombol = function (id) { return latar.querySelector('.mf [data-id="' + id + '"]'); };
    latar.addEventListener('mousedown', function (e) { if (e.target === latar && !o.wajib) m.tutup(); });
    latar.querySelector('[data-tutup]').onclick = m.tutup;
    function esc_(e) { if (e.key === 'Escape' && !o.wajib) m.tutup(); }
    document.addEventListener('keydown', esc_);
    akar.appendChild(latar);
    var pertama = latar.querySelector('.mi input:not([type=hidden]):not([readonly]), .mi select, .mi textarea');
    if (pertama && !o.tanpaFokus && window.innerWidth > 760) setTimeout(function () { pertama.focus(); }, 30);
    return m;
  },
  konfirmasi: function (pesan, o) {
    o = o || {};
    return new Promise(function (ok) {
      var selesai = false;
      UI.modal({ judul: o.judul || 'Konfirmasi', isi: '<p style="margin:0;white-space:pre-line">' + esc(pesan) + '</p>', saatTutup: function () { if (!selesai) ok(false); },
        tombol: [{ label: o.batal || 'Batal' }, { label: o.label || 'Ya, lanjutkan', kelas: o.bahaya ? 'merah' : 'utama', aksi: function (m) { selesai = true; m.tutup(); ok(true); } }] });
    });
  },
  /* jalankan tombol: tampilkan memuat, nonaktifkan, jalankan janji, kembalikan */
  proses: function (btn, janji) {
    if (btn) { btn.disabled = true; btn.classList.add('memuat'); }
    return Promise.resolve().then(janji).then(function (r) { if (btn) { btn.disabled = false; btn.classList.remove('memuat'); } return r; },
      function (e) { if (btn) { btn.disabled = false; btn.classList.remove('memuat'); } throw e; });
  },
  dataForm: function (akar) {
    var o = {};
    $$('[name]', akar).forEach(function (el) {
      if (el.type === 'file') return;
      if (el.type === 'checkbox') o[el.name] = el.checked; else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; } else o[el.name] = el.value.trim();
    });
    return o;
  },
  tandaiSalah: function (akar, fields) {
    $$('.salah', akar).forEach(function (x) { x.classList.remove('salah'); var p = $('.pesan-salah', x); if (p) p.remove(); });
    Object.keys(fields || {}).forEach(function (k) {
      var el = $('[name="' + k + '"]', akar); if (!el) return; var w = el.closest('div'); if (!w) return;
      w.classList.add('salah'); if (typeof fields[k] === 'string') w.insertAdjacentHTML('beforeend', '<div class="pesan-salah">' + esc(fields[k]) + '</div>');
    });
  },
  wajib: function (akar, daftar) {
    var f = {}; daftar.forEach(function (k) { var el = $('[name="' + k + '"]', akar); if (el && !String(el.value).trim()) f[k] = 'Wajib diisi.'; });
    UI.tandaiSalah(akar, f); if (Object.keys(f).length) { var el = $('[name="' + Object.keys(f)[0] + '"]', akar); if (el) el.focus(); return false; } return true;
  },
  /* baca berkas (PDF dikecilkan dulu tanpa mengubah kualitas) → { data(base64), mime, nama } */
  berkas: function (input, maksMB) {
    var f = input && input.files && input.files[0]; if (!f) return Promise.resolve(null);
    maksMB = maksMB || 20;
    return UI.kecilkanPdf(f).then(function (isi) {
      if (isi.size > maksMB * 1048576) throw new ApiError('VALIDATION', 'Ukuran berkas "' + f.name + '" ' + UI.ukuran(isi.size) + ', melebihi ' + maksMB + ' MB' + (isi !== f ? ' walau sudah dikecilkan' : '') + '.');
      if (isi !== f && f.size - isi.size > 51200) UI.toast(f.name + ': ' + UI.ukuran(f.size) + ' menjadi ' + UI.ukuran(isi.size) + ', kualitas tetap.', 'ok', 'PDF dikecilkan');
      return new Promise(function (ok, gagal) {
        var r = new FileReader();
        r.onload = function () { ok({ data: String(r.result).split(',')[1], mime: f.type || 'application/pdf', nama: f.name }); };
        r.onerror = function () { gagal(new ApiError('VALIDATION', 'Berkas tidak bisa dibaca.')); };
        r.readAsDataURL(isi);
      });
    });
  },
  ukuran: function (b) { return b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; },
  /* Selalu berhasil: bila bukan PDF, tidak jadi lebih kecil, atau ada kendala, berkas aslinya yang dipakai. */
  kecilkanPdf: function (f) {
    if (!(f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) || f.size < 51200 || f.size > 60 * 1048576 || !window.Worker || !window.WebAssembly) return Promise.resolve(f);
    return new Promise(function (ok) {
      var w, batas, selesai = function (b) { clearTimeout(batas); if (w) w.terminate(); ok(b && b.byteLength > 1000 && b.byteLength < f.size * 0.98 ? new Blob([b], { type: 'application/pdf' }) : f); };
      try {
        w = new Worker('js/kompres-pdf.js?v=' + VERSI_APP); batas = setTimeout(selesai, 45000);
        w.onmessage = function (e) { selesai(e.data.ok); }; w.onerror = function (e) { e.preventDefault(); selesai(); };
        f.arrayBuffer().then(function (b) { w.postMessage(b, [b]); }).catch(function () { selesai(); });
      } catch (e) { selesai(); }
    });
  },
  pilihan: function (daftar, nilai, kosong) {
    var s = kosong !== undefined ? '<option value="">' + esc(kosong) + '</option>' : '';
    return s + daftar.map(function (x) { var v = Array.isArray(x) ? x[0] : x, l = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(v) + '"' + (String(v) === String(nilai || '') ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('');
  },
  bidang: function (label, html, o) { o = o || {}; return '<div class="' + (o.penuh ? 'penuh' : '') + '"><label class="' + (o.wajib ? 'wajib' : '') + '">' + esc(label) + '</label>' + html + (o.bantu ? '<div class="bantu">' + o.bantu + '</div>' : '') + '</div>'; },
  input: function (nama, nilai, o) { o = o || {}; return '<input class="in" name="' + nama + '" type="' + (o.tipe || 'text') + '" value="' + esc(nilai) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.attr || '') + '>'; },
  /* Autocomplete ringan: daftar dimuat sekali, disaring lokal tiap ketikan (tanpa panggilan server).
     o.daftar(): Promise<[{n, sub?, ...}]> · o.pilih(item) · o.ubah(teks) dipanggil saat isi berubah. */
  saran: function (inp, o) {
    if (!inp) return;
    var bungkus = document.createElement('div'); bungkus.className = 'saran-bungkus';
    inp.parentNode.insertBefore(bungkus, inp); bungkus.appendChild(inp);
    inp.setAttribute('autocomplete', 'off'); inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-autocomplete', 'list');
    var ul = document.createElement('div'); ul.className = 'saran-daftar'; ul.setAttribute('role', 'listbox'); ul.hidden = true; bungkus.appendChild(ul);
    var data = null, hasil = [], aktif = -1;
    function norm(t) { return String(t || '').toLowerCase().replace(/\./g, ' ').replace(/\s+/g, ' ').trim(); }
    function muat() { if (!data) { data = []; o.daftar().then(function (d) { data = d || []; if (document.activeElement === inp) saring(); }, function () { data = null; }); } }
    function saring() {
      var q = norm(inp.value), kata = q.split(' ').filter(function (k) { return k && ['pt', 'cv', 'ud', 'tbk'].indexOf(k) < 0; });
      if (!kata.length && !o.semua) { tutup(); return; }
      var awal = [], isi = [];
      for (var i = 0; i < data.length && awal.length + isi.length < 400; i++) {
        var n = norm(data[i].n), teks = data[i].cari ? n + ' ' + norm(data[i].cari) : n, cocok = true;
        for (var j = 0; j < kata.length; j++) if (teks.indexOf(kata[j]) < 0) { cocok = false; break; }
        if (!cocok) continue;
        if (n === q) continue;                                  // persis sama: tidak perlu disarankan lagi
        (kata.length && n.replace(/^(pt|cv|ud) /, '').indexOf(kata[0]) === 0 ? awal : isi).push(data[i]);
      }
      hasil = awal.concat(isi).slice(0, o.semua ? 200 : 8); aktif = -1; gambar();
    }
    function tebal(t) {
      var e = esc(t); norm(inp.value).split(' ').filter(function (k) { return k.length > 1; }).forEach(function (k) {
        e = e.replace(new RegExp('(' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<b>$1</b>'); });
      return e;
    }
    function gambar() {
      if (!hasil.length) { tutup(); if (o.kosong && norm(inp.value)) { ul.innerHTML = '<div class="kecil redup" style="padding:8px 10px">' + esc(o.kosong) + '</div>'; ul.hidden = false; } return; }
      ul.innerHTML = hasil.map(function (h, i) { return '<div class="saran-item' + (i === aktif ? ' aktif' : '') + '" role="option" data-i="' + i + '"><span>' + tebal(h.n) + '</span>' + (h.sub ? '<small>' + h.sub + '</small>' : '') + '</div>'; }).join('');
      ul.hidden = false; inp.setAttribute('aria-expanded', 'true');
    }
    function tutup() { ul.hidden = true; aktif = -1; inp.setAttribute('aria-expanded', 'false'); }
    function pilih(i) { var h = hasil[i]; if (!h) return; inp.value = h.n; tutup(); if (o.pilih) o.pilih(h); }
    inp.addEventListener('focus', function () { if (o.semua && data) saring(); else muat(); });
    inp.addEventListener('input', function () { muat(); if (o.ubah) o.ubah(inp.value); saring(); });
    inp.addEventListener('keydown', function (e) {
      if (ul.hidden) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); aktif = (aktif + (e.key === 'ArrowDown' ? 1 : -1) + hasil.length) % hasil.length; gambar(); }
      else if (e.key === 'Enter' && aktif > -1) { e.preventDefault(); pilih(aktif); }
      else if (e.key === 'Escape') { e.stopPropagation(); tutup(); }
    });
    inp.addEventListener('blur', function () { setTimeout(tutup, 120); });
    ul.addEventListener('mousedown', function (e) { e.preventDefault(); var it = e.target.closest('.saran-item'); if (it) pilih(+it.getAttribute('data-i')); });
  },
  area: function (nama, nilai, o) { o = o || {}; return '<textarea class="in" name="' + nama + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.baris ? ' rows="' + o.baris + '"' : '') + '>' + esc(nilai) + '</textarea>'; },
  pilih: function (nama, daftar, nilai, kosong, attr) { return '<select class="in" name="' + nama + '"' + (attr || '') + '>' + UI.pilihan(daftar, nilai, kosong) + '</select>'; },
  /* select yang tidak pernah membuang nilai tersimpan: nilai di luar daftar ikut ditampilkan sebagai pilihan */
  pilihAman: function (nama, daftar, nilai) { var ada = !nilai || daftar.some(function (x) { return String(Array.isArray(x) ? x[0] : x) === String(nilai); }); return UI.pilih(nama, ada ? daftar : [[nilai, nilai]].concat(daftar), nilai); },
  kosong: function (teks) { return '<div class="kosong">' + esc(teks) + '</div>'; },
  /* tabel dengan "muat lagi" (render bertahap untuk ratusan baris) */
  tabelBertahap: function (ctx, kunci, baris, fnBaris, kepala, o) {
    o = o || {}; var s = st(ctx.id), n = s['n_' + kunci] || 60;
    var html = '<div class="kartu wadah-tabel"><table class="tb responsif"><thead><tr>' + kepala.map(function (k) { return '<th' + (k === '' ? ' style="text-align:right"' : '') + '>' + k + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (baris.length ? baris.slice(0, n).map(fnBaris).join('') : '<tr><td colspan="' + kepala.length + '">' + UI.kosong(o.kosong || 'Tidak ada data.') + '</td></tr>') + '</tbody></table></div>';
    if (baris.length > n) html += '<button class="btn lagi" data-aksi="lagi-' + kunci + '">Tampilkan lagi (' + (baris.length - n) + ' tersisa)</button>';
    if (!ctx['_lagi_' + kunci]) { ctx['_lagi_' + kunci] = 1; ctx.aksi('lagi-' + kunci, function () { s['n_' + kunci] = n + 100; ctx.muatUlang(); }); }
    return html;
  }
};
function lencanaStatus(s) {
  var w = { 'Won': 'hijau', 'Terkirim': 'biru', 'Draft': '', 'Lost': 'merah', 'Digantikan': '', 'Jadwal Kontrak': 'ungu', 'New Lead': 'biru', 'Follow Up': 'kuning', 'Negotiation': 'ungu',
    'Aktif': 'hijau', 'Expired': 'merah', 'VIP': 'kuning', 'REGULAR': 'biru', 'NEW': 'hijau' }[s];
  return '<span class="lencana ' + (w || '') + '">' + esc(s || '-') + '</span>';
}
function lencanaHari(h) { if (h === null || h === undefined) return ''; return '<span class="lencana ' + (h < 0 ? 'merah' : h === 0 ? 'kuning' : 'biru') + '">' + labelHari(h) + '</span>'; }
function filterSalesHtml(nilai, nama) {
  if (!Sesi.hak('lintasSales')) return '';
  return '<select class="in ringkas" name="' + (nama || 'sales') + '" data-filter-sales>' + UI.pilihan([['ALL', 'Semua Sales']].concat((Sesi.boot.sales || []).map(function (s) { return [s, s]; })), nilai || 'ALL') + '</select>';
}
function pilPil(daftar, aktif, nama) {
  return '<div class="pil" data-pil="' + nama + '">' + daftar.map(function (x) { return '<button data-nilai="' + esc(x[0]) + '" class="' + (String(x[0]) === String(aktif) ? 'aktif' : '') + '">' + esc(x[1]) + (x[2] !== undefined ? '<span class="n">' + x[2] + '</span>' : '') + '</button>'; }).join('') + '</div>';
}
/* pasang perilaku standar alat filter: cari (debounce), pil, select → simpan di HST lalu render ulang tanpa jaringan */
function pasangAlat(ctx, s) {
  ctx.on('input', 'input[data-cari]', debounce(function (el) { s.cari = el.value; s.n_utama = 60; var pos = el.selectionStart; ctx.muatUlang(); setTimeout(function () { var x = $('input[data-cari]'); if (x) { x.focus(); try { x.setSelectionRange(pos, pos); } catch (e) { } } }, 30); }, 220));
  ctx.on('click', '[data-pil] button', function (b) { s[b.parentNode.getAttribute('data-pil')] = b.getAttribute('data-nilai'); s.n_utama = 60; ctx.muatUlang(); });
  ctx.on('change', 'select[data-f]', function (el) { s[el.getAttribute('data-f')] = el.value; s.n_utama = 60; ctx.muatUlang(); });
  ctx.on('change', 'select[data-filter-sales]', function (el) { s.sales = el.value; s.n_utama = 60; ctx.muatUlang(); });
}


/* Tulis + baca halaman aktif dalam 1 perjalanan (_sesudah), lalu render ulang tanpa layar putih. */
function simpanLalu(aksi, payload, btn, o) {
  o = o || {};
  var def = Halaman[Router.aktif], muat = def && def.muat ? def.muat({}) : [];
  return UI.proses(btn, function () { return T(aksi, payload, { sesudah: muat }); }).then(function (r) {
    if (o.modal) o.modal.tutup();
    if (r && r.pesan && !o.diam) UI.toast(r.pesan, 'ok');
    if (Router.ctx) Router.ctx.muatUlang();
    return r;
  }, function (e) {
    if (e.code === 'DUPLIKAT_LUNAK' && o.bolehPaksa) {
      return UI.konfirmasi(e.message, { judul: 'Data serupa sudah ada', label: 'Tetap simpan' }).then(function (y) {
        if (!y) return null; payload.paksa = true; return simpanLalu(aksi, payload, btn, o);
      });
    }
    if (e.fields && o.modal) UI.tandaiSalah(o.modal.el, e.fields);
    UI.galat(e); e.ditampilkan = true; throw e;
  });
}

// ============================================================ kerangka aplikasi
var Shell = {
  tampilLogin: function () {
    $('#app').classList.add('tersembunyi'); $('#layar-login').classList.remove('tersembunyi');
    API.hangatkan('login');
    if (window.TanyaAi) TanyaAi.kosongkan();
    var f = $('#form-login'); if (f) { f.reset(); setTimeout(function () { var e = $('#login-email'); if (e) e.focus(); }, 50); }
  },
  tampilApp: function () {
    $('#layar-login').classList.add('tersembunyi'); $('#app').classList.remove('tersembunyi');
    this.gambarMenu(); this.gambarProfil();
  },
  gambarMenu: function () {
    var b = Sesi.boot, nav = $('#nav'), grup = { utama: 'Menu Utama', laporan: 'Laporan & Evaluasi', admin: 'Administrasi' }, html = '', g0 = '';
    var kunci = b.badge || {};
    (b.menu || []).forEach(function (m) {
      if (m.grup !== g0) { g0 = m.grup; html += '<div class="grup-menu">' + esc(grup[m.grup] || m.grup) + '</div>'; }
      var nTitik = (m.id === 'ql' || m.id === 'rab') ? kunci.ql : m.id === 'tracking' ? kunci.tracking : 0;
      var titik = nTitik ? '<span class="titik" title="Permintaan buka kunci dokumen">' + nTitik + '</span>' : '';
      var tag = m.segera ? '<span class="tag segera">Segera</span>' : m.badge ? '<span class="tag ' + (m.badge === 'LAB' ? 'lab' : m.badge === 'MGR' ? 'mgr' : '') + '">' + esc(m.badge) + '</span>' : '';
      html += '<a class="menu" href="#/' + m.id + '" data-menu="' + m.id + '" title="' + esc(m.label) + '">' + ikon(m.ikon) + '<span class="lbl">' + esc(m.label) + '</span>' + titik + tag + '</a>';
    });
    nav.innerHTML = html;
    if (Router.aktif) this.tandaiMenu(Router.aktif);
  },
  gambarProfil: function () {
    var me = Sesi.me || {};
    $('#profil').innerHTML = '<div class="avatar">' + esc(me.inisial || '?') + '</div><div style="min-width:0"><div class="nm">' + esc(me.nama) + '</div><div class="rl">' + esc(String(me.role || '').replace(/,/g, ', ')) + ' · ' + esc(me.cabang) + '</div></div>';
  },
  tandaiMenu: function (id) { $$('#nav .menu').forEach(function (a) { a.classList.toggle('aktif', a.getAttribute('data-menu') === id); }); },
  tema: function (gelap) {
    if (gelap === undefined) gelap = !document.documentElement.classList.contains('gelap');
    document.documentElement.classList.toggle('gelap', gelap);
    try { localStorage.setItem('ekl_tema', gelap ? 'gelap' : 'terang'); } catch (e) { }
    $$('[data-tema]').forEach(function (b) { b.innerHTML = ikon(gelap ? 'matahari' : 'bulan') + '<span class="teks">' + (gelap ? 'Terang' : 'Gelap') + '</span>'; });
  },
  prefetchPeran: function () {
    var daftar = [];
    ((Sesi.boot && Sesi.boot.menu) || []).slice(0, 6).forEach(function (m) { var d = Halaman[m.id]; if (d && d.muat && !m.segera) daftar = daftar.concat(d.muat({})); });
    Data.prefetch(daftar);
  }
};

function gantiSandi() {
  var m = UI.modal({ judul: 'Ganti Password', isi: '<div class="form">' +
    UI.bidang('Password lama', UI.input('lama', '', { tipe: 'password', attr: ' autocomplete="current-password"' }), { wajib: true, penuh: true }) +
    UI.bidang('Password baru', UI.input('baru', '', { tipe: 'password', attr: ' autocomplete="new-password"' }), { wajib: true, bantu: 'Minimal 8 karakter, berisi huruf dan angka.' }) +
    UI.bidang('Ulangi password baru', UI.input('ulang', '', { tipe: 'password', attr: ' autocomplete="new-password"' }), { wajib: true }) + '</div>',
    tombol: [{ label: 'Batal' }, { label: 'Simpan', kelas: 'utama', aksi: function (m, b) {
      var d = UI.dataForm(m.el); if (!UI.wajib(m.el, ['lama', 'baru', 'ulang'])) return;
      if (d.baru !== d.ulang) return UI.tandaiSalah(m.el, { ulang: 'Tidak sama dengan password baru.' });
      UI.proses(b, function () { return T('auth.gantiSandi', { lama: d.lama, baru: d.baru }); }).then(function (r) { m.tutup(); UI.toast(r.pesan, 'ok'); }, UI.galat);
    } }] });
  return m;
}

// ============================================================ boot aplikasi
function mulaiApp() {
  try { if (localStorage.getItem('ekl_tema') === 'gelap') document.documentElement.classList.add('gelap'); } catch (e) { }
  Shell.tema(document.documentElement.classList.contains('gelap'));
  try { if (localStorage.getItem('ekl_mini') === '1') document.body.classList.add('mini'); } catch (e) { }

  $('#form-login').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('#login-email').value.trim(), pass = $('#login-pass').value, btn = $('#btn-login'), pesan = $('#login-pesan');
    pesan.textContent = '';
    if (!email || !pass) { pesan.textContent = 'Email dan password wajib diisi.'; return; }
    UI.proses(btn, function () { return Sesi.masuk(email, pass); }).then(function () {
      Shell.tampilApp(); Router.tampilkan(); Shell.prefetchPeran();
      UI.toast('Selamat datang, ' + (Sesi.me.nama || '') + '.', 'ok');
    }, function (er) { pesan.textContent = er.message; });
  });
  $('#btn-menu').onclick = function () { if (window.innerWidth <= 960) document.body.classList.toggle('menu-buka'); else { document.body.classList.toggle('mini'); try { localStorage.setItem('ekl_mini', document.body.classList.contains('mini') ? '1' : '0'); } catch (e) { } } };
  $('#tirai').onclick = function () { document.body.classList.remove('menu-buka'); };
  $$('[data-tema]').forEach(function (b) { b.onclick = function () { Shell.tema(); }; });
  $('#btn-keluar').onclick = function () { UI.konfirmasi('Keluar dari aplikasi?', { label: 'Keluar' }).then(function (y) { if (y) Sesi.keluar(); }); };
  $('#btn-sandi').onclick = gantiSandi;
  $('#btn-segarkan').onclick = function () { Router.segarkan(); };
  window.addEventListener('hashchange', function () { Router.tampilkan(); });

  // prefetch niat: kursor/jari mendekati menu → ambil data halaman itu lebih dulu
  var niat = {};
  ['mouseover', 'touchstart', 'focusin'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#/"]'); if (!a || !Sesi.boot) return;
      var id = a.getAttribute('href').slice(2).split(/[?\/]/)[0], d = Halaman[id];
      if (!d || !d.muat || Date.now() - (niat[id] || 0) < 30000) return;
      niat[id] = Date.now(); Data.prefetch(d.muat({}), true);
    }, { passive: true });
  });

  // F5 tanpa menunggu: gambar dari boot tersimpan + cache SWR, lalu boot diam-diam di latar
  if (Sesi.pulihkan()) {
    var lama = Sesi.bootTersimpan();
    if (lama) {
      Sesi.terapkanBoot(lama); Data.pulihkanSesi(); Shell.tampilApp(); Router.tampilkan();
      Data._antre('auth.boot', {}, true).then(function (b) {   // ikut 1 batch dengan revalidasi halaman
        if (hashData(b) !== hashData(lama)) { Sesi.terapkanBoot(b); Shell.gambarMenu(); Shell.gambarProfil(); }
        Shell.prefetchPeran();
      }).catch(function (er) { if (er.code === 'AUTH_REQUIRED') Sesi.berakhir(er.message); });
    } else {
      $('#layar-login').classList.add('tersembunyi');
      $('#isi').innerHTML = Kerangka.dasbor(); $('#app').classList.remove('tersembunyi');
      Q('auth.boot', {}).then(function (b) { Sesi.terapkanBoot(b); Shell.tampilApp(); Router.tampilkan(); Shell.prefetchPeran(); })
        .catch(function (er) { if (er.code !== 'AUTH_REQUIRED') UI.galat(er); Sesi.hapus(); Shell.tampilLogin(); });
    }
  } else Shell.tampilLogin();

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { });
}

// halaman cadangan untuk modul fase berikutnya
Router.daftar('segera', {
  judul: '', kerangka: 'tabel',
  render: function (ctx) {
    var m = ctx.menu || {}, fase = { tracking: 2, executive: 3, analytics: 3, evaluasi: 3, leaderboard: 3, ownership: 3, superadmin: 3, rab: 4 }[Router.urai().id] || 2;
    ctx.el.innerHTML = '<div class="kartu segera"><div class="logo">' + ikon(m.ikon || 'spark') + '</div><h2 style="margin:0 0 6px">' + esc(m.label || 'Modul') + '</h2>' +
      '<p class="redup" style="max-width:520px;margin:0 auto">Modul ini sedang dibangun dan akan aktif pada <b>Fase ' + fase + '</b>. Data lama tetap aman dan akan langsung tampil di sini saat modulnya siap.</p></div>';
  }
});

document.addEventListener('DOMContentLoaded', mulaiApp);
