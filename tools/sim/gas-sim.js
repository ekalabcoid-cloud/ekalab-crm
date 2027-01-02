/**
 * Simulator Google Apps Script untuk uji lokal (Node).
 * Menjalankan berkas backend/*.gs apa adanya di vm dengan tiruan SpreadsheetApp, CacheService (batas 100 KB),
 * PropertiesService, LockService, Utilities, DriveApp, ContentService. Menghitung getValues/setValues.
 * Tidak untuk produksi.
 */
'use strict';
process.env.TZ = 'Asia/Jakarta';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

const statistik = { baca: 0, tulis: 0, eksekusi: 0 };

// ---------------- Spreadsheet ----------------
const RE_TGL = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}(:\d{2})?)?$/;
function keSel(v, teks) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') {
    if (v.startsWith("'")) return v.slice(1);
    if (teks) return v;
    if (RE_TGL.test(v)) return new Date(v.replace(' ', 'T') + (v.length === 10 ? 'T00:00:00' : ''));
    if (/^-?\d+(\.\d+)?$/.test(v) && v.length < 16 && !/^0\d/.test(v)) return Number(v);
    if (/^0\d+$/.test(v)) return Number(v);   // perilaku Sheets: nol di depan hilang bila kolom bukan teks
  }
  return v;
}
class Range {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() {
    statistik.baca++;
    const out = [];
    for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) { const v = (this.sh.data[this.r - 1 + i] || [])[this.c - 1 + j]; row.push(v === undefined ? '' : (v instanceof Date ? new Date(v) : v)); } out.push(row); }
    return out;
  }
  getDisplayValues() { return this.getValues().map(r => r.map(v => v instanceof Date ? v.toISOString() : String(v))); }
  setValues(vals) {
    statistik.tulis++;
    if (vals.length !== this.nr || vals[0].length !== this.nc) throw new Error(`setValues ukuran tidak cocok: data ${vals.length}x${vals[0].length}, range ${this.nr}x${this.nc}`);
    for (let i = 0; i < this.nr; i++) { const ri = this.r - 1 + i; while (this.sh.data.length <= ri) this.sh.data.push([]); for (let j = 0; j < this.nc; j++) this.sh.data[ri][this.c - 1 + j] = keSel(vals[i][j], this.sh.teks[this.c - 1 + j]); }
    if (this.sh.data.length > this.sh.maxRows) this.sh.maxRows = this.sh.data.length;
    return this;
  }
  setValue(v) { return this.setValues([[v]]); }
  clearContent() { for (let i = 0; i < this.nr; i++) { const row = this.sh.data[this.r - 1 + i]; if (row) for (let j = 0; j < this.nc; j++) row[this.c - 1 + j] = ''; } this.sh.trim(); return this; }
  setNumberFormat(f) { if (f === '@') for (let j = 0; j < this.nc; j++) this.sh.teks[this.c - 1 + j] = true; return this; }
  setFontWeight() { return this; } setBackground() { return this; }
}
class Sheet {
  constructor(name, data) { this.name = name; this.data = data || []; this.teks = {}; this.maxRows = Math.max(1000, this.data.length); }
  trim() { while (this.data.length && this.data[this.data.length - 1].every(v => v === '' || v === null || v === undefined)) this.data.pop(); }
  getName() { return this.name; }
  getLastRow() { this.trim(); return this.data.length; }
  getLastColumn() { let m = 0; this.data.forEach(r => { for (let j = r.length - 1; j >= 0; j--) if (r[j] !== '' && r[j] !== undefined && r[j] !== null) { m = Math.max(m, j + 1); break; } }); return m; }
  getMaxRows() { return this.maxRows; } getMaxColumns() { return 26; }
  insertRowsAfter(_, n) { this.maxRows += n; }
  getRange(r, c, nr, nc) { if (typeof r === 'string') throw new Error('A1 tidak didukung simulator'); return new Range(this, r, c, nr || 1, nc || 1); }
  getDataRange() { return new Range(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  appendRow(row) { statistik.tulis++; this.data.push(row.map((v, j) => keSel(v, this.teks[j]))); }
  setFrozenRows() { }
}
class Spreadsheet {
  constructor(id, name) { this.id = id; this.name = name; this.sheets = []; }
  getId() { return this.id; } getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id; }
  getSheetByName(n) { return this.sheets.find(s => s.name === n) || null; }
  getSheets() { return this.sheets.slice(); }
  insertSheet(n) { const s = new Sheet(n); this.sheets.push(s); return s; }
  deleteSheet(s) { this.sheets = this.sheets.filter(x => x !== s); }
}
const SPREADSHEETS = {};
function muatSpreadsheetJson(id, jsonPath) {
  const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8')), ss = new Spreadsheet(id, 'Lama');
  Object.keys(raw).forEach(n => { ss.sheets.push(new Sheet(n, raw[n].map(r => r.map(v => (v && typeof v === 'object' && v.$d) ? new Date(v.$d) : v)))); });
  SPREADSHEETS[id] = ss; return ss;
}

// ---------------- Cache / Properties / Lock ----------------
let cacheStore = new Map(), propStore = {};
const CacheMock = {
  get(k) { const e = cacheStore.get(k); if (!e) return null; if (e.x < Date.now()) { cacheStore.delete(k); return null; } return e.v; },
  put(k, v, ttl) { v = String(v); if (Buffer.byteLength(v) > 100 * 1024) throw new Error('Argument too large: cache ' + k); cacheStore.set(k, { v, x: Date.now() + (ttl || 600) * 1000 }); },
  getAll(ks) { const o = {}; ks.forEach(k => { const v = this.get(k); if (v !== null) o[k] = v; }); return o; },
  putAll(m, ttl) { Object.keys(m).forEach(k => this.put(k, m[k], ttl)); },
  remove(k) { cacheStore.delete(k); }
};
const PropsMock = {
  getProperties() { return Object.assign({}, propStore); },
  getProperty(k) { return propStore[k] === undefined ? null : propStore[k]; },
  setProperty(k, v) { propStore[k] = String(v); }, setProperties(o) { Object.keys(o).forEach(k => propStore[k] = String(o[k])); },
  deleteProperty(k) { delete propStore[k]; }
};
let terkunci = false;
const LockMock = { tryLock() { if (terkunci) return false; terkunci = true; return true; }, waitLock() { terkunci = true; }, releaseLock() { terkunci = false; } };

// ---------------- Utilities ----------------
function fmt(d, tz, pola) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz || 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(d);
  const g = t => p.find(x => x.type === t).value, map = { yyyy: g('year'), MM: g('month'), dd: g('day'), HH: g('hour') === '24' ? '00' : g('hour'), mm: g('minute'), ss: g('second') };
  return pola.replace(/yyyy|MM|dd|HH|mm|ss/g, m => map[m]);
}
const bytes = b => Array.from(b).map(x => (x > 127 ? x - 256 : x));
const buf = a => Buffer.from(Array.isArray(a) ? a.map(x => x & 255) : a);
const Utilities = {
  sleep() { },
  formatDate: fmt,
  getUuid: () => crypto.randomUUID(),
  DigestAlgorithm: { MD5: 'md5', SHA_256: 'sha256' },
  computeDigest: (alg, s) => bytes(crypto.createHash(alg).update(String(s), 'utf8').digest()),
  computeHmacSha256Signature: (v, k) => bytes(crypto.createHmac('sha256', String(k)).update(String(v), 'utf8').digest()),
  base64Encode: a => buf(typeof a === 'string' ? Buffer.from(a) : a).toString('base64'),
  base64EncodeWebSafe: a => buf(typeof a === 'string' ? Buffer.from(a) : a).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
  base64Decode: s => bytes(Buffer.from(String(s), 'base64')),
  base64DecodeWebSafe: s => bytes(Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
  newBlob: function nb(data, mime, name) { const b = { data, mime, name, getDataAsString: () => buf(data).toString('utf8'), getBytes: () => (typeof data === 'string' ? bytes(Buffer.from(data)) : data), getContentType: () => b.mime };
    b.getAs = m => { const x = nb(data, m, name); x.dariHtml = mime === 'text/html'; return x; }; b.setName = n => { b.name = n; return b; }; return b; }
};

// ---------------- Drive ----------------
let fid = 0; const DRIVE = {};
const iter = l => { let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; };
class Folder {
  constructor(name) { this.id = 'FOLDER' + (++fid).toString().padStart(22, '0'); this.name = name; this.sub = []; this.files = []; this.trashed = false; DRIVE[this.id] = this; }
  getId() { return this.id; } getUrl() { return 'https://drive.google.com/drive/folders/' + this.id; } getName() { return this.name; }
  createFolder(n) { const f = new Folder(n); f.parent = this; this.sub.push(f); return f; }
  setName(n) { this.name = n; return this; } isTrashed() { return this.trashed; } setTrashed(t) { this.trashed = t; return this; }
  getFolders() { return iter(this.sub.slice()); }
  getFiles() { return iter(this.files.filter(f => !f.trashed)); }
  getParents() { return iter(this.parent ? [this.parent] : []); }
  getFoldersByName(n) { return iter(this.sub.filter(f => f.name === n)); }
  createFile(blob) {
    const f = { id: 'FILE' + (++fid).toString().padStart(24, '0'), name: blob.name, trashed: false, blob, induk: this };
    f.getUrl = () => 'https://drive.google.com/file/d/' + f.id + '/view'; f.getId = () => f.id; f.getBlob = () => blob; f.setTrashed = t => { f.trashed = t; };
    f.getParents = () => iter([f.induk]); f.moveTo = ke => { f.induk.files = f.induk.files.filter(x => x !== f); f.induk = ke; ke.files.push(f); return f; };
    this.files.push(f); DRIVE[f.id] = f; return f;
  }
}
const DriveApp = {
  getStorageUsed: () => 12.4 * 1073741824, getStorageLimit: () => 15 * 1073741824,
  createFolder: n => new Folder(n), getRootFolder: () => DRIVE.root || (DRIVE.root = new Folder('root')),
  getFolderById: id => { if (!DRIVE[id]) throw new Error('Folder tidak ada: ' + id); return DRIVE[id]; },
  getFileById: id => { if (!DRIVE[id]) throw new Error('Berkas tidak ada: ' + id); return DRIVE[id]; }
};

// ---------------- Konteks ----------------
function buatKonteks(dirBackend) {
  let ssid = 0;
  const ctx = {
    console: { log() { }, warn() { }, error: (...a) => process.env.SIM_DEBUG && console.error(...a) },
    Logger: { log: (...a) => { ctx.__log.push(a.join(' ')); } }, __log: [],
    SpreadsheetApp: {
      openById: id => { if (!SPREADSHEETS[id]) throw new Error('Spreadsheet tidak ada: ' + id); return SPREADSHEETS[id]; },
      create: n => { const id = 'SS' + (++ssid) + 'x'.repeat(40); const s = new Spreadsheet(id, n); s.sheets.push(new Sheet('Sheet1')); SPREADSHEETS[id] = s; return s; },
      flush() { }
    },
    CacheService: { getScriptCache: () => CacheMock },
    PropertiesService: { getScriptProperties: () => PropsMock },
    LockService: { getScriptLock: () => LockMock },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ s, setMimeType() { return this; }, getContent() { return this.s; } }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'pemilik@contoh.id' }), getScriptTimeZone: () => 'Asia/Jakarta' },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() { } }) }) }), deleteTrigger() { } },
    UrlFetchApp: { fetch: (url, o) => { FETCH.log.push({ url, o }); const r = FETCH.handler(url, o || {}); return { getResponseCode: () => r.kode, getContentText: () => typeof r.isi === 'string' ? r.isi : JSON.stringify(r.isi) }; } },
    Utilities, DriveApp, Date, Math, JSON, Object, Array, String, Number, RegExp, Error, isNaN, parseInt, parseFloat, Intl
  };
  vm.createContext(ctx);
  fs.readdirSync(dirBackend).filter(f => f.endsWith('.gs')).sort().forEach(f => vm.runInContext(fs.readFileSync(path.join(dirBackend, f), 'utf8'), ctx, { filename: f }));
  return ctx;
}
const FETCH = { log: [], handler: () => ({ kode: 401, isi: '{"error":"tanpa jaringan di simulator"}' }) };
function eksekusiBaru(ctx) { statistik.eksekusi++; terkunci = false; vm.runInContext('_DB={};_PEND={};_LOG=[];_PROP=null;_PROP_UBAH={};_VERS=null;_SS=null;_SET=null;', ctx); }
function post(ctx, action, payload, token) {
  eksekusiBaru(ctx);
  return JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ action, payload: payload || {}, token }) } }).getContent());
}
function jalankanFungsi(ctx, nama) { eksekusiBaru(ctx); ctx.__log = []; const r = ctx[nama](); return { hasil: r, log: ctx.__log.slice() }; }

module.exports = { FETCH, buatKonteks, post, jalankanFungsi, statistik, muatSpreadsheetJson, SPREADSHEETS, propStore: () => propStore, resetCache: () => { cacheStore = new Map(); }, DRIVE };
