/**
 * LAPORAN MARGIN PENAWARAN RAB (setara menu Laporan EkalabRAB).
 * Satu panggilan mengembalikan: angka ringkas, margin per sales/cabang, kategori alasan approval,
 * penawaran di bawah margin minimal, parameter & regulasi terpopuler, rekap parameter subkon.
 * Penawaran yang sudah digantikan revisi tidak dihitung agar nilai tidak dobel.
 */
var PERAN_LAPORAN_RAB = ['KEPALA_CABANG', 'MANAGER_SALES', 'DIREKTUR', 'FINANCE', 'ADMIN', 'SUPERADMIN'];   // SPV tetap melihat HPP saat approval, bukan laporannya
var STATUS_DEAL = ['Won', 'Jadwal Kontrak'];

aksi('rabLap.ringkas', { cache: true, roles: PERAN_LAPORAN_RAB, fn: function (ctx, p) {
  var u = ctx.user, cfg = cfgRab_(), mMin = cfg.MARGIN_MIN;
  var thn = new Date().getFullYear(), dari = teks_(p.dari) || thn + '-01-01', sampai = teks_(p.sampai) || '9999-12-31', cab = teks_(p.cabang).toUpperCase();
  var ql = {}; DB.all('Quotations').forEach(function (q) { ql[q.QL_ID] = q; });
  var apr = {}; DB.all('Approval').forEach(function (a) { var x = apr[a.ID_Draft]; if (!x || String(a.Tanggal_Ajukan) >= String(x.Tanggal_Ajukan)) apr[a.ID_Draft] = a; });
  var heads = DB.all('Penawaran').filter(function (h) {
    var tg = String(h.Tanggal || '').slice(0, 10), q = ql[h.QL_ID];
    if (!tg || tg < dari || tg > sampai) return false;
    if (q && teks_(q.Status_QL) === 'Digantikan') return false;
    if (cab && teks_(h.Kode_Cabang).toUpperCase() !== cab) return false;
    return bolehPenawaran_(u, h);
  });
  var kpi = { jumlah: 0, nilaiDPP: 0, nilaiDeal: 0, rataMargin: 0, bawahBatas: 0 }, nM = 0, sM = 0, sales = {}, alasan = {}, bawah = [], idSet = {}, dealSet = {};
  heads.forEach(function (h) {
    var q = ql[h.QL_ID] || {}, st = teks_(q.Status_QL) || teks_(h.Status) || 'Draft', deal = STATUS_DEAL.indexOf(st) > -1, dpp = nomor_(h.DPP), m = nomor_(h.Margin_Persen), adaBiaya = nomor_(h.Total_HPP) > 0;
    idSet[h.ID_Draft] = 1; if (deal) dealSet[h.ID_Draft] = 1;
    kpi.jumlah++; kpi.nilaiDPP += dpp; if (deal) kpi.nilaiDeal += dpp;
    var kunci = (teks_(h.Sales_Nama) || '-') + '|' + (teks_(h.Kode_Cabang) || '-'), s = sales[kunci] = sales[kunci] || { sales: teks_(h.Sales_Nama) || '-', cabang: teks_(h.Kode_Cabang) || '-', jumlah: 0, dpp: 0, sM: 0, nM: 0, bawahBatas: 0, deal: 0, dealDpp: 0 };
    s.jumlah++; s.dpp += dpp; if (deal) { s.deal++; s.dealDpp += dpp; }
    if (adaBiaya) { sM += m; nM++; s.sM += m; s.nM++; }
    var a = apr[h.ID_Draft];
    if (a && teks_(a.Status) !== 'Dibatalkan') { var kat = teks_(a.Kategori_Alasan) || 'Tanpa kategori'; alasan[kat] = (alasan[kat] || 0) + 1; }
    if (adaBiaya && m < mMin) {
      kpi.bawahBatas++; s.bawahBatas++;
      bawah.push({ Tanggal: String(h.Tanggal).slice(0, 10), Nomor_QL: h.Nomor_QL, Nama_Pelanggan: h.Nama_Pelanggan, Sales_Nama: h.Sales_Nama, DPP: dpp, Margin: m,
        Kategori_Alasan: a ? teks_(a.Kategori_Alasan) : '', Alasan_Detail: a ? teks_(a.Alasan_Detail) : '', Status_Approval: teks_(h.Approval_Status) || 'Belum diajukan', Approver: a ? teks_(a.Approver) : '', Status: st, id: h.ID_Draft });
    }
  });
  kpi.rataMargin = nM ? Math.round(sM / nM * 10) / 10 : 0;
  var perSales = Object.keys(sales).map(function (k) { var s = sales[k];
    return { sales: s.sales, cabang: s.cabang, jumlah: s.jumlah, dpp: s.dpp, rataMargin: s.nM ? Math.round(s.sM / s.nM * 10) / 10 : null, bawahBatas: s.bawahBatas, deal: s.deal, dealDpp: s.dealDpp, winRate: s.jumlah ? Math.round(s.deal / s.jumlah * 100) : 0 };
  }).sort(function (a, b) { return b.dpp - a.dpp; });
  bawah.sort(function (a, b) { return a.Tanggal < b.Tanggal ? 1 : -1; });

  // parameter, regulasi, subkon (dari rincian item)
  var par = {}; DB.all('M_Parameter').forEach(function (r) { par[teks_(r.ID_Parameter)] = r; });
  var reg = {}; DB.all('M_Regulasi').forEach(function (r) { reg[teks_(r.ID_Regulasi)] = r; });
  var tp = {}, tr = {}, sk = {};
  DB.all('Penawaran_Item').forEach(function (it) {
    if (!idSet[it.ID_Draft] || it.Tipe !== 'Pengujian') return;
    var titik = nomor_(it.Qty) * (nomor_(it.Frek) || 1), deal = !!dealSet[it.ID_Draft], rg = reg[teks_(it.ID_Regulasi)] || {}, nmReg = rg.Nama_Sheet_LHU || rg.Judul_Regulasi || teks_(it.ID_Regulasi) || '-';
    var t = tr[nmReg] = tr[nmReg] || { regulasi: nmReg, item: 0, titik: 0, nilai: 0 }; t.item++; t.titik += titik; t.nilai += nomor_(it.Harga_Total);
    var pj = json_aman_(it.Parameter_Json, {});
    (pj.params || []).forEach(function (x) {
      if (x.dipilih === false) return;
      var m = par[teks_(x.id)] || {}, nm = m.Nama_Parameter || x.nama || x.id;
      var a = tp[nm] = tp[nm] || { parameter: nm, titik: 0 }; a.titik += titik;
      var lab = teks_(m.Lab_Subkon) || (teks_(m.Pelaksana).toLowerCase() === 'subkon' ? 'Subkon (lab belum diisi)' : '');
      if (lab) { var kk = lab + '|' + nm, b = sk[kk] = sk[kk] || { lab: lab, parameter: nm, titik: 0, titikDeal: 0, biayaDeal: 0 }; b.titik += titik; if (deal) { b.titikDeal += titik; b.biayaDeal += titik * nomor_(m.HPP); } }
    });
  });
  var urut = function (o, k) { return Object.keys(o).map(function (x) { return o[x]; }).sort(function (a, b) { return b[k] - a[k]; }); };
  return { dari: dari, sampai: sampai, cabang: cab, marginMin: mMin, kpi: kpi, perSales: perSales, alasan: alasan, bawahBatas: bawah.slice(0, 500),
    topParam: urut(tp, 'titik').slice(0, 30), topReg: urut(tr, 'titik').slice(0, 30), subkon: urut(sk, 'titik'), lintasCabang: lingkup_(u, ['FINANCE']) === 'global' };
} });

/**
 * PARAMETER & KOMODITAS — apa yang paling sering diuji. Komoditas = matriks sampel (air limbah, udara emisi, dan seterusnya).
 * Satu baris per item pengujian; penyaringan dan pengelompokan dihitung di peramban.
 * Hanya penawaran dari RAB yang punya rincian parameter, jadi cakupannya terhadap semua PO Won ikut dikirim.
 */
var PERAN_LAP_PARAM = PERAN_LAP.concat(['MANAGER_TEKNIS']);
aksi('lap.parameter', { cache: true, roles: PERAN_LAP_PARAM, fn: function (ctx, p) {
  var u = ctx.user, lihatNilai = punyaPeran_(u, PERAN_LAP), ck = lihatNilai ? cakupanLap_(u, p) : { global: true, kode: '' }, per = periodeLap_(p);
  var ql = {}, cakup = { won: 0, wonRinci: 0 }, dukung = {}, draft = {}, rinci = {}, pakaiP = {}, pakaiR = {}, pt = {}, baris = [];
  DB.all('Quotations').forEach(function (q) {
    var s = teks_(q.Status_QL), st = STATUS_DEAL.indexOf(s) > -1 ? 'D' : s === 'Terkirim' ? 'T' : s === 'Lost' ? 'L' : '', kc = teks_(q.Kode_Cabang).toUpperCase() || 'PST';
    if (!q.QL_ID || !st || (!ck.global && kc !== ck.kode)) return;
    if (!(per.tipe === 'CUSTOM' ? per.cocokTgl(st === 'D' ? tglWonQL_(q) : tglObj_(q.Timestamp)) : per.cocokBB(bbQL_(q)))) return;
    ql[q.QL_ID] = { st: st, kat: kodeKategori_(q.Kategori_Layanan), pt: uraiPerusahaan_(q.Nama_Perusahaan, q.Nama_Konsultan).company || teks_(q.Nama_Perusahaan) };
    if (s === 'Won') cakup.won++;
  });
  DB.all('Penawaran').forEach(function (h) { if (ql[h.QL_ID]) draft[h.ID_Draft] = h.QL_ID; });
  DB.all('M_Regulasi_Parameter').forEach(function (r) { if (teks_(r.Wajib) === 'Pendukung') dukung[teks_(r.ID_Regulasi) + '|' + teks_(r.ID_Parameter)] = 1; });
  DB.all('Penawaran_Item').forEach(function (it) {
    var qid = draft[it.ID_Draft]; if (!qid || it.Tipe !== 'Pengujian') return;
    var q = ql[qid], reg = teks_(it.ID_Regulasi), utama = [], ikut = [], kp = kunciPT_(q.pt);
    (json_aman_(it.Parameter_Json, {}).params || []).forEach(function (x) { if (x.dipilih === false) return; var id = teks_(x.id); pakaiP[id] = x.nama || id; (dukung[reg + '|' + id] ? ikut : utama).push(id); });
    if (q.st === 'D') rinci[qid] = 1;
    pakaiR[reg] = 1; pt[kp] = q.pt;
    baris.push([qid, q.st, teks_(it.Kode_Matriks), reg, nomor_(it.Qty) * (nomor_(it.Frek) || 1), lihatNilai ? nomor_(it.Harga_Total) : 0, kp, q.kat, utama, ikut]);
  });
  DB.all('Quotations').forEach(function (q) { if (rinci[q.QL_ID] && teks_(q.Status_QL) === 'Won') cakup.wonRinci++; });
  var par = {}, mat = {}, reg = {};
  DB.all('M_Parameter').forEach(function (r) { var id = teks_(r.ID_Parameter); if (pakaiP[id]) { par[id] = { n: teks_(r.Nama_Parameter) || id, s: teks_(r.Satuan), sub: teks_(r.Lab_Subkon) || (teks_(r.Pelaksana).toLowerCase() === 'subkon' ? 'Subkon' : '') }; delete pakaiP[id]; } });
  Object.keys(pakaiP).forEach(function (id) { par[id] = { n: pakaiP[id], s: '', sub: '' }; });
  DB.all('M_Matriks').forEach(function (r) { mat[teks_(r.Kode_Matriks)] = teks_(r.Nama_Matriks); });
  DB.all('M_Regulasi').forEach(function (r) { var id = teks_(r.ID_Regulasi); if (pakaiR[id]) reg[id] = { n: teks_(r.Nama_Sheet_LHU) || teks_(r.Judul_Regulasi) || id, pt: teks_(r.Perusahaan) }; });
  return { label: per.label, periode: per.tipe, bb: per.bb || '', cabang: ck.global ? 'ALL' : ck.kode, bolehCabang: punyaPeran_(u, PERAN_LAP_GLOBAL), lihatNilai: lihatNilai, kategori: KATEGORI, cakup: cakup, par: par, mat: mat, reg: reg, pt: pt, baris: baris };
} });
