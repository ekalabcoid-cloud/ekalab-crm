/**
 * UTILITAS BISNIS — tanggal, normalisasi nama PT, bulan buku (cut-off), PPN 11%, siklus regulasi.
 * Diport dari CRM v3.7 dengan perilaku yang sama.
 */
var TZ = 'Asia/Jakarta';
var BULAN_ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
var KATEGORI = { '01': '01 - Monling', '02': '02 - Konsultan', '03': '03 - CEMS', '04': '04 - SPARING', '05': '05 - IPAL', '06': '06 - Kalibrasi' };

function sekarang_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }
function hariIni_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function fmtTgl_(d, pola) { return Utilities.formatDate(d, TZ, pola || 'yyyy-MM-dd'); }
function idBaru_(prefix) { return prefix + '-' + Date.now() + (Math.floor(Math.random() * 90) + 10); }
function angka_(v) { if (typeof v === 'number') return v; return parseFloat(String(v === undefined || v === null ? '' : v).replace(/[^\d]/g, '')) || 0; }
function teks_(v) { return String(v === undefined || v === null ? '' : v).trim(); }

/** Terima 'yyyy-MM-dd[ HH:mm]', 'dd/MM/yyyy', atau Date → Date (jam 00:00) atau null. */
function tglObj_(v) {
  if (!v || v === '-') return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : new Date(v.getFullYear(), v.getMonth(), v.getDate());
  var raw = String(v).trim().split(/[ T]/)[0], p = raw.indexOf('/') > -1 ? raw.split('/') : raw.split('-');
  if (p.length !== 3) return null;
  var d, m, y;
  if (raw.indexOf('/') > -1 || p[0].length !== 4) { d = +p[0]; m = +p[1] - 1; y = +p[2]; }
  else { y = +p[0]; m = +p[1] - 1; d = +p[2]; }
  if (isNaN(d) || isNaN(m) || isNaN(y)) return null;
  return new Date(y, m, d);
}
function isoTgl_(v) { var d = tglObj_(v); return d ? fmtTgl_(d) : ''; }

// ---------- Pengaturan (sheet Pengaturan, dimemo per eksekusi) ----------
var _SET = null;
function pengaturan_(k, def) {
  if (!_SET) { _SET = {}; DB.all('Pengaturan').forEach(function (r) { _SET[String(r.Setting_Key)] = r.Setting_Value; }); }
  var v = _SET[k];
  return v === undefined || v === null || v === '' ? (def === undefined ? '' : def) : String(v);
}

// ---------- Nama perusahaan ----------
function normalNamaPT_(str) {
  if (!str) return '';
  var s = String(str).replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
  var khusus = ['pt', 'cv', 'ud', 'tbk', 'pma', 'pmdn', 'rs', 'rsud', 'rsia'], kata = s.split(' ');
  var inti = kata.filter(function (w) { return khusus.indexOf(w.toLowerCase()) < 0 && w.toLowerCase() !== '[via'; });
  var campur = inti.some(function (w) { return /[a-z]/.test(w); });
  return kata.map(function (w) {
    var k = w.toLowerCase();
    if (khusus.indexOf(k) > -1 || singkatan_(w, campur, inti.length)) return w.toUpperCase();
    return k.charAt(0).toUpperCase() + k.slice(1);
  }).join(' ');
}
/**
 * Singkatan yang diketik huruf besar dipertahankan (GCNS, ITSS, RNI). Nama yang seluruhnya diketik huruf besar
 * ("PT ASTRA AGRO") tetap dirapikan, jadi di sana hanya kata tanpa huruf vokal yang dianggap singkatan.
 */
function singkatan_(kata, campur, jumlahKata) {
  var h = kata.replace(/[^A-Za-z]/g, ''), n = h.length;
  if (n < 2 || n > 6 || h !== h.toUpperCase()) return false;
  return campur || (n >= 3 && !/[AIUEOY]/.test(h)) || (jumlahKata === 1 && n <= 4);
}
/** Nama dasar tanpa embel-embel [via Konsultan], huruf kecil — kunci anti-duplikat. */
function kunciPT_(nama) { var n = normalNamaPT_(nama); if (n.indexOf('[via ') > -1) n = n.split('[via ')[0].trim(); return n.toLowerCase(); }
function viaKonsultan_(nama) { return /\[\s*via\s+[^\]]+\]/i.test(String(nama || '')); }

function kodeKategori_(raw) {
  if (!raw) return '01';
  var s = String(raw).trim(), m = s.match(/\d+/);
  if (m) { var n = parseInt(m[0], 10); if (n >= 1 && n <= 6) return ('00' + n).slice(-2); }
  var l = s.toLowerCase();
  if (l.indexOf('monling') > -1 || l.indexOf('lingkungan') > -1) return '01';
  if (l.indexOf('konsultan') > -1) return '02';
  if (l.indexOf('cems') > -1) return '03';
  if (l.indexOf('sparing') > -1) return '04';
  if (l.indexOf('ipal') > -1) return '05';
  if (l.indexOf('kalibrasi') > -1) return '06';
  return '01';
}
function kodeCabang_(cabang) {
  var b = String(cabang || '').toUpperCase(), peta = {};
  try { peta = JSON.parse(pengaturan_('CABANG_KODE_JSON', '{"SEMARANG":"SMG","DEPOK":"DPK"}')); } catch (e) { }
  var ks = Object.keys(peta);
  for (var i = 0; i < ks.length; i++) if (b.indexOf(ks[i].toUpperCase()) > -1 || b === String(peta[ks[i]]).toUpperCase()) return peta[ks[i]];
  return 'PST';
}

// ---------- Bulan buku (cut-off reguler + akhir tahun) ----------
function cutoff_() {
  var hari = parseInt(pengaturan_('CUTOFF_DAY_REGULAR', '25'), 10);
  if (isNaN(hari) || hari < 1 || hari > 28) hari = 25;
  var peta = {}; try { peta = JSON.parse(pengaturan_('YEAR_END_CUTOFF_JSON', '{}')) || {}; } catch (e) { }
  return { hari: hari, peta: peta };
}
function cutoffAkhirTahun_(tahun) {
  var c = cutoff_(), s = c.peta[String(tahun)];
  var d = s ? tglObj_(s) : null;
  return d || new Date(Number(tahun), 11, c.hari);
}
/** 'YYYY-MM' bulan buku untuk tanggal (Date atau string). */
function bulanBuku_(tgl) {
  var dt = tgl instanceof Date ? tgl : (tglObj_(tgl) || new Date());
  var c = cutoff_(), d = dt.getDate(), m = dt.getMonth() + 1, y = dt.getFullYear();
  if (m === 12) {
    if (new Date(y, 11, d).getTime() > cutoffAkhirTahun_(y).getTime()) { m = 1; y += 1; }
  } else if (d > c.hari) { m += 1; if (m > 12) { m = 1; y += 1; } }
  return y + '-' + ('0' + m).slice(-2);
}

// ---------- PPN 11% ----------
/** Bulan buku selalu 'yyyy-MM' (data lama tersimpan sebagai tanggal 'yyyy-MM-01' karena Sheets mengubah teksnya). */
function normalBulanBuku_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM');
  var s = teks_(v), m = s.match(/^(\d{4})-(\d{2})/);
  return m ? m[1] + '-' + m[2] : s;
}
function totalPlusPpn_(dpp, statusPpn) {
  var n = angka_(dpp), st = String(statusPpn || '').toLowerCase();
  return (st.indexOf('belum') > -1 || st.indexOf('exclude') > -1) ? Math.round(n * 1.11) : n;
}

// ---------- Perusahaan + cerobong + konsultan ----------
function uraiPerusahaan_(raw, konsultanEksplisit) {
  var full = String(raw || '').replace(/\r|\n/g, ' ').trim().replace(/^\s*(?:\d+[\.\)\-]|[•\-\*])\s*/, '').trim();
  var konsultan = teks_(konsultanEksplisit);
  if (full.indexOf('[via ') > -1) {
    var vp = full.split('[via '); full = vp[0].trim();
    var kp = vp[1].replace(/\]/g, '').trim(); if (!konsultan && kp) konsultan = kp;
  }
  if (konsultan) konsultan = normalNamaPT_(konsultan);
  var stack = '', base = full, pm = full.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (pm) {
    var dalam = teks_(pm[2]), low = dalam.toLowerCase();
    if (dalam && ['persero', 'tbk', 'pma', 'pmdn', 'persero tbk'].indexOf(low) < 0) { base = teks_(pm[1]); stack = dalam; }
  }
  var company = normalNamaPT_(base), cws = stack ? company + ' (' + stack + ')' : company;
  return { company: company, stack: stack, konsultan: konsultan, companyWithStack: cws, displayFull: konsultan ? cws + ' [via ' + konsultan + ']' : cws };
}
function metaSiklus_(kode, kategori) {
  var c = String(kode || '').trim().toUpperCase(), k = String(kategori || '01');
  if (c === 'CEMS_INTEGRASI_DAN_AUDIT') return { code: c, label: 'Integrasi CEMS (3 Thn) + Audit Tahunan (1 Thn)', months: 12, isDualCems: true };
  if (c === '36_BULAN_REINTEGRASI' || c === '3_TAHUN') return { code: '36_BULAN_REINTEGRASI', label: '3 Tahun (Re-integrasi CEMS)', months: 36 };
  if (c === '12_BULAN_AUDIT' || c === '1_TAHUN') return { code: '12_BULAN_AUDIT', label: '1 Tahun (Audit Tahunan / Kalibrasi)', months: 12 };
  if (c === '3_BULAN') return { code: c, label: '3 Bulan (Triwulan)', months: 3 };
  if (c === '1_BULAN') return { code: c, label: '1 Bulan (Bulanan)', months: 1 };
  if (c === 'ONCE' || c === 'SEKALI_JALAN') return { code: 'ONCE', label: 'Sekali Jalan (Putus)', months: 0 };
  if (c === 'MANUAL') return { code: c, label: 'Input Tanggal Manual', months: 0 };
  if (c === '6_BULAN') return { code: c, label: '6 Bulan (Semesteran Monling)', months: 6 };
  if (k.indexOf('03') === 0) return { code: 'CEMS_INTEGRASI_DAN_AUDIT', label: 'Integrasi CEMS (3 Thn) + Audit Tahunan (1 Thn)', months: 12, isDualCems: true };
  if (k.indexOf('06') === 0) return { code: '12_BULAN_AUDIT', label: '1 Tahun (Kalibrasi Tahunan)', months: 12 };
  if (k.indexOf('02') === 0 || k.indexOf('05') === 0) return { code: 'ONCE', label: 'Sekali Jalan (Proyek)', months: 0 };
  return { code: '6_BULAN', label: '6 Bulan (Semesteran Monling)', months: 6 };
}
function tambahBulan_(tgl, bulan) {
  var m = parseInt(bulan, 10) || 0; if (m <= 0) return '';
  var d = tglObj_(tgl) || new Date();
  return fmtTgl_(new Date(d.getFullYear(), d.getMonth() + m, d.getDate()));
}
function uraiMultiLokasi_(rawText, siklus, layananDefault, konsultan, kategori) {
  var hasil = [], grup = teks_(layananDefault), cm = metaSiklus_(siklus, kategori);
  String(rawText || '').split(/\r?\n/).forEach(function (ln) {
    ln = teks_(ln); if (!ln) return;
    var h = ln.replace(/^[#\*_\s]+|[#\*_\s]+$/g, '').trim();
    if (/^lokasi\s+pekerjaan/i.test(h) || /:$/.test(h)) { var g = h.replace(/:$/, '').replace(/^lokasi\s+pekerjaan\s*/i, '').trim(); if (g) grup = g; return; }
    var p = uraiPerusahaan_(ln, konsultan); if (!p.company) return;
    hasil.push({ company: p.company, stack: p.stack || '', konsultan: p.konsultan || (konsultan ? normalNamaPT_(konsultan) : ''), layanan: grup || layananDefault || '', siklusCode: cm.code, siklusLabel: cm.label });
  });
  return hasil;
}
function ringkasLokasi_(list) {
  if (!list || !list.length) return '';
  return list.map(function (it, i) { return (i + 1) + '. ' + (it.company || '') + (it.stack ? ' (' + it.stack + ')' : '') + (it.layanan ? ' - ' + it.layanan : ''); }).join('; ');
}
function kontakJson_(raw) {
  try { var a = JSON.parse(String(raw || '').trim() || '[]'); return Array.isArray(a) ? a.filter(function (x) { return x && (x.nama || x.hp || x.email); }) : []; } catch (e) { return []; }
}
/** Tambahkan catatan bertanggal di atas riwayat lama (format CRM v3). */
function catatanBaru_(lama, entri) { return lama ? entri + '\n\n---\n\n' + lama : entri; }
function tglIndo_(d) { return Utilities.formatDate(d || new Date(), TZ, 'dd/MM/yyyy'); }
