/**
 * TERMIN PEMBAYARAN — fungsi murni (tanpa API Google).
 * Berkas ini SAMA PERSIS dengan frontend/js/termin.js (disalin oleh tools/salin-hitung.sh).
 *
 * Baris rencana : { id:'t1', nama, jenis:'P' persen | 'R' rupiah | 'S' sisanya, nilai, waktu, tgl, tempo(hari) }
 * Penagihan     : { t: { t1: { st:'Belum'|'Terkirim'|'Lunas', no, tgl, jt, url, n(nominal saat ditagih) } }, p: penanda, b: bulan eksekusi, nt/nl: nominal catatan lama }
 */
var TERMIN_WAKTU = [['AWAL', 'Di awal pekerjaan'], ['SEBELUM_LHU', 'Sebelum LHU diserahkan'], ['SETELAH_LHU', 'Setelah LHU terbit'], ['TANGGAL', 'Tanggal tertentu'],
  ['B2B', 'Setelah customer dibayar user (back-to-back)']];
var TERMIN_PENANDA = ['Carry-Over / Pekerjaan Bulan Depan', 'Menunggu Customer Dibayar oleh User (Back-to-Back)'];
/** 8 pilihan lama sebagai isi cepat. "kira": persentase tidak tertulis di teks lama, jadi hanya perkiraan. */
var TERMIN_CEPAT = [
  { label: '100% Setelah Selesai', rows: [['Pelunasan', 100, 'SETELAH_LHU', '']] },
  { label: 'Termin 40% - 20% - 40% (CEMS/Proyek)', rows: [['Termin 1', 40, 'AWAL', ''], ['Termin 2', 20, 'SEBELUM_LHU', ''], ['Pelunasan', 40, 'SETELAH_LHU', '']] },
  { label: 'Termin 50% DP - 50% Pelunasan', rows: [['DP', 50, 'AWAL', ''], ['Pelunasan', 50, 'SETELAH_LHU', '']] },
  { label: 'Back-to-Back (Dibayar Setelah Customer/Konsultan Dibayar oleh User)', rows: [['Pelunasan', 100, 'B2B', '']] },
  { label: 'Termin DP + Pelunasan Back-to-Back (Setelah Customer Dibayar User)', kira: true, rows: [['DP', 50, 'AWAL', ''], ['Pelunasan', 50, 'B2B', '']] },
  { label: 'CBD (Lunas Sebelum LHU)', rows: [['Pelunasan', 100, 'SEBELUM_LHU', '']] },
  { label: 'TOP 14 Hari', rows: [['Pelunasan', 100, 'SETELAH_LHU', 14]] },
  { label: 'TOP 30 Hari', rows: [['Pelunasan', 100, 'SETELAH_LHU', 30]] }
];

function bilTermin_(v) { var n = Number(v); return isNaN(n) ? 0 : n; }
function rpTermin_(n) { return 'Rp ' + String(Math.round(bilTermin_(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function persenTermin_(n) { return String(Math.round(bilTermin_(n) * 100) / 100).replace('.', ',') + '%'; }
function tambahHariIso_(iso, n) {
  var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return '';
  var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + bilTermin_(n))); return d.toISOString().slice(0, 10);
}
function barisCepat_(c) { return c.rows.map(function (r, i) { return { id: 't' + (i + 1), nama: r[0], jenis: 'P', nilai: r[1], waktu: r[2], tgl: '', tempo: r[3] }; }); }

/** Awalan kontrak berkala ("Kontrak … [Tahap 1/4] • ") dipisah dari teks skemanya. */
function awalanSkema_(teks) { var i = String(teks || '').lastIndexOf(' • '); return i < 0 ? '' : String(teks).slice(0, i + 3); }
function intiSkema_(teks) { return String(teks || '').slice(awalanSkema_(teks).length).trim(); }

function waktuDariTeks_(s, urut, jumlah) {
  s = String(s || '').toLowerCase();
  if (/back.?to.?back|dibayar (oleh )?user/.test(s)) return 'B2B';
  if (/\bcbd\b|sebelum/.test(s)) return 'SEBELUM_LHU';
  if (/\bdp\b|down|di ?muka|di awal|\bpo\b|\bspk\b/.test(s)) return 'AWAL';
  if (/setelah|sesudah|selesai|\btop\b|hari/.test(s)) return 'SETELAH_LHU';
  return jumlah > 1 && urut === 0 ? 'AWAL' : urut === jumlah - 1 ? 'SETELAH_LHU' : 'SEBELUM_LHU';
}
/** Teks termin (pilihan lama atau ketikan bebas) → { rows, pasti }. pasti=false: isinya hanya perkiraan. */
function uraiTermin_(teks) {
  var s = intiSkema_(teks), i, c;
  if (!s) return { rows: barisCepat_(TERMIN_CEPAT[0]), pasti: true };
  for (i = 0; i < TERMIN_CEPAT.length; i++) { c = TERMIN_CEPAT[i]; if (c.label.toLowerCase() === s.toLowerCase()) return { rows: barisCepat_(c), pasti: !c.kira }; }
  var re = /(\d+(?:[.,]\d+)?)\s*%/g, m, ket = [], total = 0;
  while ((m = re.exec(s))) { ket.push({ n: parseFloat(m[1].replace(',', '.')), a: m.index, z: re.lastIndex }); total += ket[ket.length - 1].n; }
  var hari = function (x) { var h = String(x).match(/(?:\btop\s*)?(\d+)\s*hari/i); return h ? +h[1] : ''; };
  if (!ket.length || Math.abs(total - 100) > 0.5) {
    return { rows: [{ id: 't1', nama: 'Pelunasan', jenis: 'P', nilai: 100, waktu: waktuDariTeks_(s, 0, 1), tgl: '', tempo: hari(s) }], pasti: false };
  }
  var pisah = /[;,+\n]|\s[-–]\s|\bdan\b|\blalu\b/i, depan = [], belakang = [];
  ket.forEach(function (k, n) {
    var sela = s.slice(n ? ket[n - 1].z : 0, k.a), p = sela.split(pisah);
    depan[n] = p[p.length - 1];
    if (n) belakang[n - 1] = p.length > 1 ? p.slice(0, -1).join(' ') : '';
  });
  belakang[ket.length - 1] = s.slice(ket[ket.length - 1].z);
  return { pasti: true, rows: ket.map(function (k, n) {
    var t = depan[n] + ' ' + belakang[n], dp = /\bdp\b|down|di ?muka/i.test(t);
    return { id: 't' + (n + 1), nama: dp ? 'DP' : /lunas|sisa/i.test(t) || n === ket.length - 1 ? 'Pelunasan' : 'Termin ' + (n + 1), jenis: 'P', nilai: k.n,
      waktu: waktuDariTeks_(t, n, ket.length), tgl: '', tempo: hari(belakang[n]) };
  }) };
}

function samaBarisTermin_(a, b, denganNama) {
  var k = ['jenis', 'waktu', 'tgl', 'tempo'].concat(denganNama ? ['nama'] : []);
  return (a.jenis === 'S' || bilTermin_(a.nilai) === bilTermin_(b.nilai)) && k.every(function (x) { return String(a[x] === undefined || a[x] === null ? '' : a[x]) === String(b[x] === undefined || b[x] === null ? '' : b[x]); });
}
function samaTermin_(a, b) { return a.length === b.length && a.every(function (r, i) { return r.id === b[i].id && samaBarisTermin_(r, b[i], true); }); }
/** Kalimat termin untuk dokumen, daftar, dan kolom skema. Pola yang sama dengan pilihan lama memakai tulisan lamanya. */
function teksTermin_(rows) {
  for (var i = 0; i < TERMIN_CEPAT.length; i++) {
    var c = TERMIN_CEPAT[i], b = barisCepat_(c);
    if (!c.kira && b.length === rows.length && b.every(function (r, n) { return samaBarisTermin_(r, rows[n], true); })) return c.label;
  }
  var w = { AWAL: 'di awal', SEBELUM_LHU: 'sebelum LHU', SETELAH_LHU: 'setelah LHU', B2B: 'setelah customer dibayar user (back-to-back)' };
  return rows.map(function (r) {
    return r.nama + ' ' + (r.jenis === 'S' ? '(sisa)' : r.jenis === 'R' ? rpTermin_(r.nilai) : persenTermin_(r.nilai)) + ' ' +
      (r.waktu === 'TANGGAL' ? 'tanggal ' + String(r.tgl || '').split('-').reverse().join('/') : w[r.waktu] || '') + (bilTermin_(r.tempo) ? ' (tempo ' + bilTermin_(r.tempo) + ' hari)' : '');
  }).join('; ');
}

/** Nominal tiap baris terhadap nilai total QL. Baris yang sudah ditagih memakai nominal saat ditagih. */
function nominalTermin_(rows, total, bayar) {
  var t = (bayar && bayar.t) || {}, jml = 0, sisa = -1, n = rows.map(function (r, i) {
    var b = t[r.id], x;
    if (b && b.st && b.st !== 'Belum' && b.n > 0) x = b.n;
    else if (r.jenis === 'S') { sisa = i; return 0; }
    else x = r.jenis === 'R' ? bilTermin_(r.nilai) : Math.round(bilTermin_(total) * bilTermin_(r.nilai) / 100);
    jml += x; return x;
  });
  if (sisa > -1) { n[sisa] = Math.max(0, bilTermin_(total) - jml); jml += n[sisa]; }
  return { n: n, selisih: Math.round(bilTermin_(total) - jml) };
}
/** Pesan galat susunan termin, atau '' bila benar. */
function cekSusunanTermin_(rows, total, bayar) {
  if (!rows.length) return 'Isi paling sedikit satu termin.';
  if (rows.length > 24) return 'Paling banyak 24 termin.';
  var persen = 0, semuaP = true, sisa = 0;
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i], nm = r.nama || 'Termin ' + (i + 1);
    if (r.jenis !== 'S' && !(bilTermin_(r.nilai) > 0)) return nm + ': nilai harus lebih dari 0.';
    if (r.waktu === 'TANGGAL' && !/^\d{4}-\d{2}-\d{2}$/.test(String(r.tgl || ''))) return nm + ': tanggal tagih wajib diisi.';
    if (r.jenis === 'P') persen += bilTermin_(r.nilai); else semuaP = false;
    if (r.jenis === 'S') sisa++;
  }
  if (sisa > 1) return 'Pilihan "Sisanya" hanya boleh dipakai satu termin.';
  if (semuaP && Math.abs(persen - 100) <= 0.011) return '';
  if (persen > 100.011) return 'Jumlah persentase termin ' + persenTermin_(persen) + ', melebihi 100%.';
  if (!(bilTermin_(total) > 0)) return semuaP ? 'Jumlah termin baru ' + persenTermin_(persen) + '. Lengkapi sampai 100%.' : '';
  var h = nominalTermin_(rows, total, bayar);
  if (Math.abs(h.selisih) <= Math.max(100, rows.length)) return '';
  return h.selisih > 0 ? 'Jumlah termin masih kurang ' + rpTermin_(h.selisih) + ' dari nilai total.' : 'Jumlah termin melebihi nilai total sebesar ' + rpTermin_(-h.selisih) + '.';
}

function stTermin_(bayar, id) { var b = bayar && bayar.t && bayar.t[id]; return (b && b.st) || 'Belum'; }
/** Status bayar keseluruhan, dihitung dari baris termin. */
function statusTermin_(rows, bayar, total) {
  var nT = 0, nL = 0, akhir = '', n = nominalTermin_(rows, total || 100000000, bayar).n, x = 0, semua = 0;
  rows.forEach(function (r, i) { var s = stTermin_(bayar, r.id); semua += n[i]; if (s === 'Belum') return; nT++; x += n[i]; akhir = s; if (s === 'Lunas') nL++; });
  if (!nT) return (bayar && bayar.p) || 'Belum Invoice';
  if (nL === rows.length) return 'Lunas (Paid)';
  if (nT === rows.length) return 'Invoice Terkirim';
  return 'Termin ' + nT + '/' + rows.length + ' ' + (nL === nT ? 'Lunas' : 'Terkirim') + ' (' + persenTermin_(semua ? Math.round(x / semua * 100) : 0) + ')';
}
/** Bagian nilai yang sudah ditagih dan sudah lunas (0..1). */
function porsiTermin_(rows, bayar, total) {
  var dasar = bilTermin_(total) || 100000000, n = nominalTermin_(rows, dasar, bayar).n, a = 0, b = 0, semuaT = true, semuaL = true;
  rows.forEach(function (r, i) { var s = stTermin_(bayar, r.id); if (s === 'Belum') { semuaT = semuaL = false; return; } a += n[i]; if (s === 'Lunas') b += n[i]; else semuaL = false; });
  return [semuaT && rows.length ? 1 : Math.min(1, a / dasar), semuaL && rows.length ? 1 : Math.min(1, b / dasar)];
}
/** Jatuh tempo terdekat dari termin yang belum lunas. */
function tempoTermin_(rows, bayar) {
  return rows.map(function (r) { var b = (bayar && bayar.t && bayar.t[r.id]) || {}; return b.st !== 'Lunas' && b.jt ? b.jt : ''; }).filter(String).sort()[0] || '';
}
/** Baris yang sudah waktunya ditagih. pos: { lab: sampel sudah diregistrasi, lhu: LHU final terbit }. */
function siapTagihTermin_(rows, bayar, pos, hariIni) {
  var p = (bayar && bayar.p) || '', bln = (bayar && bayar.b) || '';
  if (p === TERMIN_PENANDA[0] && (!bln || bln > String(hariIni).slice(0, 7))) return [];
  return rows.filter(function (r) {
    if (stTermin_(bayar, r.id) !== 'Belum') return false;
    if (r.waktu === 'AWAL') return true;
    if (r.waktu === 'SEBELUM_LHU') return !!(pos.lab || pos.lhu);
    if (r.waktu === 'TANGGAL') return !!r.tgl && r.tgl <= hariIni;
    if (r.waktu === 'B2B') return !!pos.lhu && p !== TERMIN_PENANDA[1];
    return !!pos.lhu;
  });
}

/** Status lama "Termin 1 Terkirim (40%)" → { ke, st, persen }. */
function statusLama_(s) {
  var m = String(s || '').match(/^Termin (\d) (Terkirim|Lunas)(?: \((\d+)%\))?/); return m ? { ke: +m[1], st: m[2], persen: +m[3] || 0 } : null;
}
/** Susunan termin dari teks lama; disesuaikan bila status bayar lama menunjukkan termin yang tidak tertulis di teksnya. */
function rencanaLama_(teks, daftarStatus) {
  var h = uraiTermin_(teks), maks = 0, persen1 = 0;
  (daftarStatus || []).forEach(function (s) { var l = statusLama_(s); if (l) { maks = Math.max(maks, l.ke); if (l.ke === 1) persen1 = l.persen; } });
  if (maks && h.rows.length <= 1) return { rows: barisCepat_(TERMIN_CEPAT[1]), pasti: false };
  if (!h.pasti && h.rows.length === 2 && persen1) { h.rows[0].nilai = persen1; h.rows[1].nilai = 100 - persen1; }
  return h;
}
/** Penagihan dari kolom lama. o: { stBayar, invoice, linkInvoice, jatuhTempo, rincian:{t1No,t1Status,…,nominalTertagih,bulanEksekusi} } */
function bayarLama_(rows, o) {
  var r = o.rincian || {}, t = {}, s = String(o.stBayar || ''), l = statusLama_(s), out = { t: t };
  var isi = function (i) { return rows[i] ? (t[rows[i].id] = t[rows[i].id] || { st: 'Belum' }) : {}; };
  [1, 2, 3].forEach(function (n) { if (!rows[n - 1]) return; var st = r['t' + n + 'Status'], no = r['t' + n + 'No']; if (st && st !== 'Belum') isi(n - 1).st = st; if (no) isi(n - 1).no = no; });
  if (/^Lunas/.test(s)) rows.forEach(function (x, i) { isi(i).st = 'Lunas'; });
  else if (s === 'Invoice Terkirim') rows.forEach(function (x, i) { var b = isi(i); if (b.st === 'Belum') b.st = 'Terkirim'; });
  else if (l) for (var i = 0; i < Math.min(l.ke, rows.length); i++) { var b = isi(i); if (l.st === 'Lunas') b.st = 'Lunas'; else if (b.st === 'Belum') b.st = 'Terkirim'; }
  if (TERMIN_PENANDA.indexOf(s) > -1) out.p = s;
  if (r.bulanEksekusi) out.b = r.bulanEksekusi;
  if (bilTermin_(r.nominalTertagih)) out.nt = bilTermin_(r.nominalTertagih);
  if (bilTermin_(r.nominalLunas)) out.nl = bilTermin_(r.nominalLunas);
  var akhir = 0, akhirBelumLunas = -1;
  rows.forEach(function (x, n) { var st = stTermin_(out, x.id); if (st !== 'Belum') akhir = n; if (st === 'Terkirim') akhirBelumLunas = n; });
  var adaTagih = rows.some(function (x) { return stTermin_(out, x.id) !== 'Belum'; });
  if (o.invoice && !rows.some(function (x) { return t[x.id] && t[x.id].no; })) isi(akhir).no = o.invoice;
  if (o.linkInvoice) isi(akhir).url = o.linkInvoice;
  if (o.jatuhTempo && (akhirBelumLunas > -1 || !adaTagih)) isi(akhirBelumLunas > -1 ? akhirBelumLunas : 0).jt = o.jatuhTempo;
  return out;
}
