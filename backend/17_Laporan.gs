/**
 * LAPORAN — Executive Summary (dual-tracking Sales vs Finance, SCQA), Analytics (saluran prospek, lost reasons),
 * Leaderboard Sales. Semua omzet dihitung dari Nilai_DPP (sebelum PPN 11%); Win Rate = Won / (Won + Terkirim + Lost).
 */
var PERAN_LAP_GLOBAL = ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'FINANCE', 'ADMIN_SUPPORT'];
var PERAN_LAP = PERAN_LAP_GLOBAL.concat(['KEPALA_CABANG', 'SPV_SALES', 'SPV']);
var NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

/** Cakupan laporan: global (semua cabang) atau kode cabang user. p.cabang (kode) boleh dipilih oleh user global. */
function cakupanLap_(u, p) {
  var global = punyaPeran_(u, PERAN_LAP_GLOBAL), pilih = teks_(p && p.cabang).toUpperCase();
  if (global) return { global: !pilih || pilih === 'ALL', kode: pilih && pilih !== 'ALL' ? pilih : '' };
  return { global: false, kode: kodeCabang_(u.cabang) };
}
function cocokCabang_(ck, namaAtauKode) {
  if (ck.global) return true;
  var v = teks_(namaAtauKode).toUpperCase();
  return (/^[A-Z]{3}$/.test(v) ? v : kodeCabang_(v)) === ck.kode;
}
function omzet_(q) { var d = angka_(q.Nilai_DPP); return d > 0 ? d : angka_(q.Nilai_Total); }
function bbQL_(q) {
  var b = normalBulanBuku_(q.Bulan_Tutup_Buku);
  return /^\d{4}-\d{2}$/.test(b) ? b : bulanBuku_(tglObj_(q.Timestamp) || new Date());
}
function tglWonQL_(q) {
  var d = tglObj_(q.Tanggal_Won); if (d) return d;
  var b = bbQL_(q); return new Date(+b.slice(0, 4), +b.slice(5, 7) - 1, 15);
}
function geserBB_(bb, n) { var y = +bb.slice(0, 4), m = +bb.slice(5, 7) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + ('0' + (m + 1)).slice(-2); }
/** Rentang tanggal riil satu bulan buku (mengikuti cut-off reguler & akhir tahun). */
function rentangBB_(bb) {
  var y = +bb.slice(0, 4), m = +bb.slice(5, 7), c = cutoff_();
  var akhir = m === 12 ? cutoffAkhirTahun_(y) : new Date(y, m - 1, c.hari);
  var lalu = m === 1 ? cutoffAkhirTahun_(y - 1) : new Date(y, m - 2, c.hari);
  return { mulai: new Date(lalu.getFullYear(), lalu.getMonth(), lalu.getDate() + 1), selesai: akhir };
}
/**
 * Periode laporan. p.periode: BULAN (bulan buku berjalan / p.bulan), BULAN_LALU, TAHUN, ALL, CUSTOM (p.mulai, p.selesai).
 * cocokBB(bb) untuk data berbulan buku; cocokTgl(d) untuk tanggal mentah (CUSTOM) atau bulan buku tanggal itu.
 */
function periodeLap_(p) {
  p = p || {};
  var tipe = teks_(p.periode).toUpperCase() || 'BULAN', kini = bulanBuku_(new Date()), o = { tipe: tipe, bbKini: kini };
  if (tipe === 'CUSTOM') {
    var a = tglObj_(p.mulai), b = tglObj_(p.selesai);
    if (!a || !b) { tipe = o.tipe = 'BULAN'; }
    else {
      b = new Date(b.getFullYear(), b.getMonth(), b.getDate(), 23, 59, 59);
      o.mulai = a; o.selesai = b; o.tahun = String(a.getFullYear());
      o.label = tglIndo_(a) + ' s/d ' + tglIndo_(b);
      o.cocokTgl = function (d) { return !!d && d >= a && d <= b; };
      o.cocokBB = function () { return true; };
      return o;
    }
  }
  if (tipe === 'BULAN' || tipe === 'BULAN_LALU') {
    var bb = tipe === 'BULAN_LALU' ? geserBB_(kini, -1) : (/^\d{4}-\d{2}$/.test(teks_(p.bulan)) ? teks_(p.bulan) : kini), r = rentangBB_(bb);
    o.bb = bb; o.tahun = bb.slice(0, 4); o.mulai = r.mulai; o.selesai = r.selesai;
    o.label = tglIndo_(r.mulai) + ' s/d ' + tglIndo_(r.selesai) + ' (Buku ' + NAMA_BULAN[+bb.slice(5, 7) - 1] + ' ' + bb.slice(0, 4) + ')';
    o.cocokBB = function (x) { return x === bb; };
  } else if (tipe === 'TAHUN') {
    var th = /^\d{4}$/.test(teks_(p.tahun)) ? teks_(p.tahun) : kini.slice(0, 4);
    o.tahun = th; o.label = 'Tahun Buku ' + th + ' (cut-off ' + tglIndo_(cutoffAkhirTahun_(+th - 1)) + ' s/d ' + tglIndo_(cutoffAkhirTahun_(+th)) + ')';
    o.cocokBB = function (x) { return String(x).slice(0, 4) === th; };
  } else {
    o.tipe = 'ALL'; o.tahun = kini.slice(0, 4); o.label = 'Seluruh periode database';
    o.cocokBB = function () { return true; };
  }
  o.cocokTgl = function (d) { return !!d && o.cocokBB(bulanBuku_(d)); };
  return o;
}

/** Realisasi Finance per QL dari Job_Tracking (status bayar + rincian termin). */
function finansialJob_() {
  var peta = {};
  DB.all('Job_Tracking').forEach(function (j) {
    var id = teks_(j.QL_ID); if (!id) return;
    var t = {}; try { t = JSON.parse(j.Rincian_Termin_Json || '{}') || {}; } catch (e) { }
    var f = peta[id] = peta[id] || { status: [], tertagih: 0, lunas: 0, jumlah: 0 };
    f.status.push(teks_(j.Status_Bayar) || 'Belum Invoice'); f.jumlah++;
    f.tertagih += angka_(t.nominalTertagih); f.lunas += angka_(t.nominalLunas);
  });
  return peta;
}
/** Porsi tertagih & lunas sebuah job berdasarkan status bayar (dipakai bila nominal termin tidak diisi). */
function porsiBayar_(sb) {
  var s = String(sb || '');
  if (s === 'Lunas (Paid)' || s === 'Lunas 100% (Paid)') return [1, 1];
  if (s === 'Invoice Terkirim') return [1, 0];
  if (/Termin 2/.test(s) && /60%/.test(s)) return [0.6, /Lunas/.test(s) ? 0.6 : 0];
  if (/Termin 1/.test(s) && /40%/.test(s)) return [0.4, /Lunas/.test(s) ? 0.4 : 0];
  if (/Termin 1/.test(s) && /50%/.test(s)) return [0.5, /Lunas/.test(s) ? 0.5 : 0];
  return [0, 0];
}
function realisasiQL_(nilai, f) {
  if (!f) return { inv: 0, lunas: 0, co: nilai };
  var inv = 0, lunas = 0;
  if (f.tertagih > 0) inv = Math.min(nilai, f.tertagih);
  else f.status.forEach(function (s) { inv += nilai / f.jumlah * porsiBayar_(s)[0]; });
  if (f.lunas > 0) lunas = Math.min(nilai, f.lunas);
  else f.status.forEach(function (s) { lunas += nilai / f.jumlah * porsiBayar_(s)[1]; });
  inv = Math.round(inv); lunas = Math.round(Math.min(lunas, inv || lunas));
  return { inv: inv, lunas: lunas, co: Math.max(0, nilai - inv) };
}

// ============================================================ EXECUTIVE SUMMARY
aksi('exec.data', { cache: true, roles: PERAN_LAP, fn: function (ctx, p) {
  var u = ctx.user, ck = cakupanLap_(u, p), per = periodeLap_(p), fin = finansialJob_();
  var kat = {}; Object.keys(KATEGORI).forEach(function (k) { kat[k] = { kode: k, label: KATEGORI[k], won: 0, wonN: 0, pipeline: 0, n: 0 }; });
  var k = { won: 0, tagihanWon: 0, wonN: 0, pipeline: 0, terkirimN: 0, lostN: 0, draftN: 0, inv: 0, lunas: 0, co: 0, coN: 0, kontrak: 0, kontrakN: 0 };
  var bulan = {}, cabang = {}, tahunTren = per.tahun;
  DB.all('Quotations').forEach(function (q) {
    if (!q.QL_ID) return;
    var stt = teks_(q.Status_QL), kc = teks_(q.Kode_Cabang).toUpperCase() || 'PST';
    if (!ck.global && kc !== ck.kode) return;
    var nilai = omzet_(q), bb = bbQL_(q), kd = kodeKategori_(q.Kategori_Layanan), r = stt === 'Won' ? realisasiQL_(nilai, fin[q.QL_ID]) : null;
    // tren bulanan (tahun periode, atau semua bila ALL)
    if (['Won', 'Terkirim', 'Lost'].indexOf(stt) > -1 && (per.tipe === 'ALL' || bb.slice(0, 4) === tahunTren)) {
      var m = bulan[bb] = bulan[bb] || { bulan: bb, qlN: 0, qlNilai: 0, wonN: 0, won: 0, inv: 0, lunas: 0, co: 0, lostN: 0, terkirimN: 0 };
      m.qlN++; m.qlNilai += nilai;
      if (stt === 'Won') { m.wonN++; m.won += nilai; m.inv += r.inv; m.lunas += r.lunas; m.co += r.co; }
      else if (stt === 'Lost') m.lostN++; else m.terkirimN++;
    }
    if (/^jadwal kontrak$/i.test(stt)) { k.kontrak += nilai; k.kontrakN++; }
    var lolos = per.tipe === 'CUSTOM' ? per.cocokTgl(stt === 'Won' ? tglWonQL_(q) : tglObj_(q.Timestamp)) : per.cocokBB(bb);
    if (!lolos) return;
    kat[kd].n++;
    if (stt === 'Won') {
      k.won += nilai; k.tagihanWon += angka_(q.Nilai_Total); k.wonN++; k.inv += r.inv; k.lunas += r.lunas; k.co += r.co; if (r.co > 0) k.coN++;
      kat[kd].won += nilai; kat[kd].wonN++;
      var cb = cabang[kc] = cabang[kc] || { won: 0, n: 0 }; cb.won += nilai; cb.n++;
    } else if (stt === 'Terkirim') { k.pipeline += nilai; k.terkirimN++; kat[kd].pipeline += nilai; }
    else if (stt === 'Lost') k.lostN++;
    else if (stt === 'Draft') k.draftN++;
  });
  var leads = 0;
  DB.all('Leads').forEach(function (l) { if (l.ID && cocokCabang_(ck, l.Cabang) && per.cocokTgl(tglObj_(l.Date))) leads++; });
  var terbit = k.wonN + k.terkirimN + k.lostN, putus = k.wonN + k.lostN;
  var loyal = null;
  try { var cr = A['customer.list'].fn(ctx, {}); loyal = cr.ringkas; } catch (e) { }
  return {
    label: per.label, periode: per.tipe, bb: per.bb || '', bbKini: per.bbKini, tahun: per.tahun, cabang: ck.global ? 'ALL' : ck.kode, bolehCabang: punyaPeran_(u, PERAN_LAP_GLOBAL),
    kpi: { won: k.won, tagihanWon: k.tagihanWon, wonN: k.wonN, pipeline: k.pipeline, terkirimN: k.terkirimN, lostN: k.lostN, draftN: k.draftN, terbitN: terbit,
      winRate: terbit ? Math.round(k.wonN / terbit * 100) : 0, winRateTutup: putus ? Math.round(k.wonN / putus * 100) : 0, rataDeal: k.wonN ? Math.round(k.won / k.wonN) : 0, leads: leads },
    finance: { inv: k.inv, lunas: k.lunas, co: k.co, coN: k.coN, kontrak: k.kontrak, kontrakN: k.kontrakN },
    kategori: Object.keys(kat).sort().map(function (x) { return kat[x]; }),
    bulanan: Object.keys(bulan).sort().map(function (b) { var m = bulan[b]; m.konversi = m.qlN ? Math.round(m.wonN / m.qlN * 100) : 0; return m; }),
    cabangStat: cabang,
    loyal: loyal,
    ai: statusAi_()
  };
} });

/** SCQA otomatis dari angka (cadangan bila AI belum diatur / sibuk). */
function scqaCadangan_(s) {
  var fm = function (v) { v = Number(v) || 0; return v >= 1e9 ? 'Rp ' + (v / 1e9).toFixed(2).replace('.', ',') + ' M' : v >= 1e6 ? 'Rp ' + (v / 1e6).toFixed(1).replace('.', ',') + ' Jt' : 'Rp ' + Math.round(v).toLocaleString('id-ID'); };
  var per = s.periode || 'periode berjalan', cb = s.cabang || 'semua cabang', coN = +s.coN || 0;
  var sit = 'Pada ' + per + ' (' + cb + '), Ekalab membukukan kontrak PO Won ' + fm(s.won) + ' (' + (s.wonN || 0) + ' deal, Win Rate ' + (s.winRate || 0) + '%) dengan kontributor utama ' + (s.topKategori || '01 - Monling') +
    '. Pipeline penawaran aktif ' + fm(s.pipeline) + ' dari ' + (s.terkirimN || 0) + ' QL Terkirim; realisasi invoice Finance ' + fm(s.inv) + '.';
  var cp = [];
  if (coN > 0 && s.co > 0) cp.push('masih ada ' + coN + ' job carry-over senilai ' + fm(s.co) + ' yang belum terbit invoice');
  if (s.pipeline > s.won * 2 && s.terkirimN > 0) cp.push('pipeline aktif (' + fm(s.pipeline) + ') jauh lebih besar dari realisasi closing (' + fm(s.won) + ')');
  if (s.lostN > 0) cp.push(s.lostN + ' penawaran Lost perlu dievaluasi penyebabnya');
  var comp = cp.length ? 'Tantangan utama: ' + cp.join('; ') + '.' : 'Pertumbuhan kontrak berjalan baik; ketepatan waktu LHU & invoice serta konversi penawaran besar tetap perlu dijaga menjelang tutup buku.';
  var q = coN > 0 ? 'Bagaimana mempercepat ' + coN + ' job carry-over (' + fm(s.co) + ') menjadi invoice sekaligus mengonversi minimal 20% pipeline aktif sebelum tutup buku?'
    : 'Langkah apa yang paling efektif menjaga Win Rate ' + (s.winRate || 0) + '% dan mempercepat konversi pipeline ' + fm(s.pipeline) + ' di bulan buku berikutnya?';
  var a = '1) Prioritaskan penyelesaian LHU & penagihan job carry-over bernilai terbesar. 2) Review mingguan 10 QL Terkirim bernilai tertinggi bersama SPV/Manajer. ' +
    '3) Jaga retensi pelanggan VIP/Regular dengan pengingat jadwal uji berikutnya dan penawaran perpanjangan lebih awal.';
  return { situation: sit, complication: comp, question: q, answer: a };
}
aksi('exec.scqa', { roles: PERAN_LAP, fn: function (ctx, p) {
  var s = (p && p.snap) || {}, cad = scqaCadangan_(s);
  var sys = ['Anda adalah Chief Strategy & Business Analyst untuk Direksi PT Eka Akurasi Envitama (Ekalab — laboratorium pengujian lingkungan & industri: Monling, Konsultan, CEMS, SPARING, IPAL, Kalibrasi).',
    'Susun Ringkasan Eksekutif metode SCQA (Situation, Complication, Question, Answer) yang singkat, tajam, berbasis angka riil, siap dicetak untuk Direksi.',
    'Bahasa Indonesia eksekutif, masing-masing 2-3 kalimat. Sebutkan nominal & persentase nyata.', aiKonteks_(),
    'WAJIB balas HANYA JSON valid: {"situation":"...","complication":"...","question":"...","answer":"..."}'].filter(Boolean).join('\n');
  var r = panggilAi_(sys, 'Snapshot Executive Summary:\n' + JSON.stringify(s));
  if (!r.ok) return { scqa: cad, sumber: r.tanpaKunci ? 'Template data riil (API key AI belum diatur)' : 'Template data riil (AI sedang sibuk)' };
  try {
    var j = uraiJsonAi_(r.teks);
    catat_(ctx.user.email, 'Generate SCQA Executive (' + r.provider + '/' + r.model + ')');
    return { scqa: { situation: teks_(j.situation) || cad.situation, complication: teks_(j.complication) || cad.complication, question: teks_(j.question) || cad.question, answer: teks_(j.answer) || cad.answer },
      sumber: 'AI (' + r.provider + ' / ' + r.model + ')' };
  } catch (e) { return { scqa: cad, sumber: 'Template data riil (respons AI tidak valid)' }; }
} });

// ============================================================ ANALYTICS
function kelasSumber_(raw) {
  var c = teks_(raw), l = c.toLowerCase();
  if (!c) return 'Tidak Terdata';
  if (l.indexOf('penawaran langsung') > -1 || l.indexOf('(ql)') > -1 || l === 'direct ql') return 'Penawaran Langsung (QL)';
  if (/repeat|pelanggan|customer lama|retensi/.test(l)) return 'Repeat Order / Pelanggan';
  if (/^ref/.test(l) || l.indexOf('konsultan') > -1) return 'Referensi';
  if (/whatsapp|chat/.test(l) || /\bwa\b/i.test(c)) return 'WhatsApp / Chat';
  if (/seo|^web|website/.test(l)) return 'Website / SEO';
  if (/^email/.test(l)) return 'Email Masuk';
  if (/canvass|kunjung|visit/.test(l)) return 'Hasil Canvassing / Kunjungan';
  if (/event|pameran/.test(l)) return 'Pameran / Event';
  if (/^lain/.test(l)) return 'Lainnya';
  return c;
}
aksi('analytics.data', { cache: true, roles: PERAN_LAP, fn: function (ctx, p) {
  var u = ctx.user, ck = cakupanLap_(u, p), per = periodeLap_(p);
  var sumber = {}, sales = {}, semua = [], perId = {}, perPT = {}, leadId = {}, leadPT = {}, custId = {}, custPT = {};
  var tot = { leads: 0, baru: 0, won: 0 };
  DB.all('Customers').forEach(function (c) { if (!c.ID) return; var o = { company: c.Company_Name, kota: c.City, sales: teks_(c.Sales_In_Charge), cp: c.Contact_Person_1, hp: String(c.Phone_1 || '') }; custId[c.ID] = o; var k = kunciPT_(c.Company_Name); if (k) custPT[k] = o; });
  function tambah(item) {
    var s = sumber[item.sumber] = sumber[item.sumber] || { total: 0, won: 0, item: [] };
    s.total++; if (item.status === 'Won') s.won++; s.item.push(item); semua.push(item);
    if (item.sales && item.sales !== '-') { var x = sales[item.sales] = sales[item.sales] || { total: 0, won: 0 }; x.total++; if (item.status === 'Won') x.won++; }
    tot.leads++; if (item.status === 'Won') tot.won++;
  }
  DB.all('Leads').forEach(function (l) {
    if (!l.ID) return;
    var src = kelasSumber_(l.Source), meta = { id: l.ID, company: l.Company_Name, sumber: src, detail: teks_(l.Source), sales: teks_(l.Sales_Name), kota: l.City, cp: l.Contact_Person, hp: String(l.Phone || '') };
    leadId[l.ID] = meta; var kp = kunciPT_(l.Company_Name); if (kp) leadPT[kp] = meta;
    if (!cocokCabang_(ck, l.Cabang)) return;
    var dibuat = per.cocokTgl(tglObj_(l.Date)), won = l.Status === 'Won' && per.cocokTgl(tglObj_(l.Date_Won));
    if (!dibuat && !won) return;
    if (dibuat) tot.baru++;
    var it = { id: l.ID, company: l.Company_Name || '(' + (l.Phone || '-') + ')', sumber: src, detail: teks_(l.Source), status: teks_(l.Status), sales: teks_(l.Sales_Name), kota: l.City, cp: l.Contact_Person, hp: String(l.Phone || ''),
      tanggal: isoTgl_(won && !dibuat ? l.Date_Won : l.Date) };
    tambah(it); perId[l.ID] = it; if (kp) perPT[kp] = it;
  });
  var ql = { pipeline: 0, won: 0, tagihan: 0, wonN: 0, lost: {} }, ekstra = {};
  DB.all('Quotations').forEach(function (q) {
    if (!q.QL_ID) return;
    var stt = teks_(q.Status_QL), kc = teks_(q.Kode_Cabang).toUpperCase() || 'PST';
    if (!ck.global && kc !== ck.kode) return;
    var lolos = per.tipe === 'CUSTOM' ? per.cocokTgl(stt === 'Won' ? tglWonQL_(q) : tglObj_(q.Timestamp)) : per.cocokBB(bbQL_(q));
    if (!lolos) return;
    var nilai = omzet_(q);
    if (stt === 'Terkirim') ql.pipeline += nilai;
    else if (stt === 'Won') { ql.won += nilai; ql.tagihan += angka_(q.Nilai_Total); ql.wonN++; }
    else if (stt === 'Lost') { var al = teks_(q.Alasan_Lost) || 'Tanpa keterangan / lainnya'; ql.lost[al] = (ql.lost[al] || 0) + 1; }
    if (['Won', 'Terkirim', 'Lost'].indexOf(stt) < 0) return;
    var lc = teks_(q.Lead_Cust_ID), kp = kunciPT_(q.Nama_Perusahaan), ada = (lc && perId[lc]) || (kp && perPT[kp]);
    if (ada) {
      if (stt === 'Won' && ada.status !== 'Won') {
        ada.status = 'Won'; tot.won++; sumber[ada.sumber].won++;
        var sx = sales[ada.sales || q.Sales_Name] = sales[ada.sales || q.Sales_Name] || { total: 1, won: 0 }; sx.won++;
      }
      return;
    }
    var kunci = lc || kp || q.QL_ID, st2 = stt === 'Won' ? 'Won' : stt === 'Terkirim' ? 'Negotiation' : 'Lost', e = ekstra[kunci];
    if (e) { if (st2 === 'Won') { e.status = 'Won'; e.tanggal = isoTgl_(q.Tanggal_Won) || e.tanggal; } else if (st2 === 'Negotiation' && e.status === 'Lost') e.status = 'Negotiation'; return; }
    var ml = (lc && leadId[lc]) || (kp && leadPT[kp]), mc = (lc && custId[lc]) || (kp && custPT[kp]);
    var src = 'Penawaran Langsung (QL)', det = 'Penawaran langsung (' + q.Nomor_QL + ')';
    if (ml && ml.sumber !== 'Tidak Terdata') { src = ml.sumber; det = ml.detail; }
    else if (mc || /^CUST-/.test(lc)) { src = 'Repeat Order / Pelanggan'; det = 'Repeat order (' + q.Nomor_QL + ')'; }
    ekstra[kunci] = { id: lc || q.QL_ID, company: q.Nama_Perusahaan || (mc || ml || {}).company || '-', sumber: src, detail: det, status: st2, sales: teks_(q.Sales_Name) || (ml || mc || {}).sales || '-',
      kota: (mc || ml || {}).kota || '', cp: (mc || ml || {}).cp || '', hp: (mc || ml || {}).hp || '', tanggal: isoTgl_(stt === 'Won' ? q.Tanggal_Won : q.Timestamp) };
  });
  Object.keys(ekstra).forEach(function (x) { tambah(ekstra[x]); });
  var daftarSumber = Object.keys(sumber).map(function (s) { var x = sumber[s]; return { sumber: s, total: x.total, won: x.won, item: x.item }; }).sort(function (a, b) { return b.total - a.total; });
  return {
    label: per.label, periode: per.tipe, cabang: ck.global ? 'ALL' : ck.kode, bolehCabang: punyaPeran_(u, PERAN_LAP_GLOBAL),
    total: tot, sumber: daftarSumber,
    sales: Object.keys(sales).map(function (n) { return { nama: n, total: sales[n].total, won: sales[n].won }; }).sort(function (a, b) { return b.won - a.won || b.total - a.total; }),
    ql: { pipeline: ql.pipeline, won: ql.won, tagihan: ql.tagihan, wonN: ql.wonN, lost: Object.keys(ql.lost).map(function (a) { return { alasan: a, n: ql.lost[a] }; }).sort(function (a, b) { return b.n - a.n; }) }
  };
} });

// ============================================================ LEADERBOARD
/** Poin: Visit/Canvassing 3 · Call 2 · WA/Email/lainnya 1 · Lead baru 1 · Won 20. Hanya Sales lapangan aktif. */
aksi('leaderboard.data', { cache: true, roles: PERAN.SALES_MENU, fn: function (ctx, p) {
  var u = ctx.user, global = punyaPeran_(u, PERAN_LAP_GLOBAL), kodeU = kodeCabang_(u.cabang), f = teks_(p && p.periode).toUpperCase() || 'BULAN';
  var kini = bulanBuku_(new Date()), hari = new Date(); hari.setHours(0, 0, 0, 0);
  var masuk = function (d) {
    if (f === 'ALL') return true; if (!d) return false;
    if (f === 'MINGGU') { var s = (hari - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5; return s >= 0 && s <= 7; }
    if (f === 'TAHUN') return bulanBuku_(d).slice(0, 4) === kini.slice(0, 4);
    return bulanBuku_(d) === kini;
  };
  var stat = {}, kanon = {}, keluar = {};
  DB.all('Users').forEach(function (r) {
    var nm = teks_(r.Nama); if (!nm) return;
    var rr = parsePeran_(r.Role), low = nm.toLowerCase(); kanon[low] = nm;
    var lapangan = rr.indexOf('SALES') > -1 || rr.indexOf('SPV_SALES') > -1 || rr.indexOf('SPV') > -1;
    if (rr.indexOf('RESIGN') > -1 || rr.indexOf('NONAKTIF') > -1 || !lapangan || low.indexOf('ekalab ') === 0 || low.indexOf('admin') > -1) { keluar[low] = 1; return; }
    if (global || kodeCabang_(r.Cabang) === kodeU) stat[nm] = { nama: nm, cabang: teks_(r.Cabang), visit: 0, call: 0, blast: 0, leads: 0, won: 0, omzet: 0, poin: 0, _wq: 0, _wc: 0 };
  });
  var kunci = function (raw) { var t = teks_(raw), l = t.toLowerCase(); if (!t || keluar[l] || l.indexOf('admin') > -1 || l.indexOf('ekalab ') === 0) return ''; return kanon[l] || t; };
  var init = function (n, cb) { return stat[n] = stat[n] || { nama: n, cabang: cb || '', visit: 0, call: 0, blast: 0, leads: 0, won: 0, omzet: 0, poin: 0, _wq: 0, _wc: 0 }; };
  DB.all('Daily_Activities').forEach(function (a) {
    var n = kunci(a.Sales_Name); if (!n || (!global && kodeCabang_(a.Cabang) !== kodeU) || !masuk(tglObj_(a.Tanggal_Aktivitas))) return;
    var s = init(n, a.Cabang), j = String(a.Jenis_Aktivitas || '').toLowerCase();
    if (/visit|canvass|kunjung/.test(j)) { s.visit++; s.poin += 3; } else if (/call|telp/.test(j)) { s.call++; s.poin += 2; } else { s.blast++; s.poin += 1; }
  });
  DB.all('Leads').forEach(function (l) {
    var n = kunci(l.Sales_Name); if (!n || !l.ID || (!global && kodeCabang_(l.Cabang) !== kodeU) || !masuk(tglObj_(l.Date))) return;
    var s = init(n, l.Cabang); s.leads++; s.poin += 1;
  });
  DB.all('Customers').forEach(function (c) {
    var n = kunci(c.Sales_In_Charge); if (!n || !c.ID || (!global && kodeCabang_(c.Cabang) !== kodeU) || !masuk(tglObj_(c.Date_Won))) return;
    init(n, c.Cabang)._wc++;
  });
  DB.all('Quotations').forEach(function (q) {
    if (teks_(q.Status_QL) !== 'Won') return;
    var n = kunci(q.Sales_Name); if (!n || (!global && (teks_(q.Kode_Cabang).toUpperCase() || 'PST') !== kodeU)) return;
    var bb = bbQL_(q), ok = f === 'ALL' ? true : f === 'BULAN' ? bb === kini : f === 'TAHUN' ? bb.slice(0, 4) === kini.slice(0, 4) : masuk(tglWonQL_(q));
    if (!ok) return;
    var s = init(n); s._wq++; s.omzet += omzet_(q);
  });
  var hasil = Object.keys(stat).map(function (k) { var s = stat[k]; s.won = Math.max(s._wq, s._wc); s.poin += s.won * 20; delete s._wq; delete s._wc; return s; });
  hasil.sort(function (a, b) { return b.poin - a.poin || b.omzet - a.omzet; });
  return { periode: f, bb: kini, data: hasil, saya: u.nama, sensor: sensorHarga_(u) };
} });
