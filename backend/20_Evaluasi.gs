/**
 * EVALUASI SALES MINGGUAN & BULANAN + ACTION PLAN + AI (SCQA)
 * Khusus Manajer/SPV/Kepala Cabang/Direktur/Superadmin. Data dibaca dari tabel aktif (tanpa mengubahnya);
 * hasil evaluasi disimpan di Sales_Evaluations dan action plan tampil di Home milik sales terkait.
 */
var PERAN_EVAL = ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SPV'];

function kanalAktivitas_(j) {
  var s = String(j || '').toLowerCase();
  if (/visit|kunjung|survey|lapangan|ketemu|canvass/.test(s)) return 'Visit / Kunjungan';
  if (/meeting|presentasi|zoom|online/.test(s)) return 'Meeting / Presentasi';
  if (/telp|telepon|call/.test(s)) return 'Telepon / Call';
  if (/\bwa\b|whatsapp|chat/.test(s)) return 'WhatsApp / Chat';
  if (/email|surat|penawaran/.test(s)) return 'Email / Penawaran';
  return 'Lainnya';
}
function jsonAman_(v, def) { try { var o = JSON.parse(v || ''); return o == null ? def : o; } catch (e) { return def; } }

/** Rentang evaluasi: minggu berjalan (Senin–Minggu) atau bulan kalender, kecuali p.mulai & p.selesai diisi. */
function rentangEval_(p) {
  var mode = teks_(p.mode).toUpperCase() === 'MONTHLY' ? 'MONTHLY' : 'WEEKLY', n = new Date(), h = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  var a = tglObj_(p.mulai), b = tglObj_(p.selesai);
  if (!a || !b) {
    if (mode === 'MONTHLY') { a = new Date(h.getFullYear(), h.getMonth(), 1); b = new Date(h.getFullYear(), h.getMonth() + 1, 0); }
    else { var g = h.getDay() === 0 ? -6 : 1 - h.getDay(); a = new Date(h.getFullYear(), h.getMonth(), h.getDate() + g); b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 6); }
  }
  a = new Date(a.getFullYear(), a.getMonth(), a.getDate()); b = new Date(b.getFullYear(), b.getMonth(), b.getDate(), 23, 59, 59);
  var label = mode === 'MONTHLY' ? NAMA_BULAN[a.getMonth()] + ' ' + a.getFullYear() : tglIndo_(a) + ' s/d ' + tglIndo_(b);
  return { mode: mode, mulai: a, selesai: b, hari: h, label: teks_(p.label) || label };
}

function dataEval_(u, p) {
  var R = rentangEval_(p || {}), global = punyaPeran_(u, PERAN.GLOBAL), kodeU = kodeCabang_(u.cabang), f = teks_(p && p.sales).toUpperCase() || 'ALL';
  var dalam = function (d) { return !!d && d >= R.mulai && d <= R.selesai; };
  var ember = {}, b = function (nm, cb) {
    var c = teks_(nm); if (!c) return null; var k = c.toUpperCase();
    return ember[k] = ember[k] || { sales: c, cabang: teks_(cb) || 'Pusat', aktivitas: 0, hariAktif: {}, kanal: {}, eskalasi: 0, aktTerlewat: 0, leadBaru: 0, leadAktif: 0, leadTerlewat: 0,
      qlTerbit: 0, qlTerbitDpp: 0, qlWon: 0, qlWonDpp: 0, qlPipeline: 0, qlPipelineDpp: 0, qlLost: 0, qlMacet: 0, customer: 0, jatuhTempo: 0, rencanaTerbuka: 0 };
  };
  var cabangOk = function (cb) { return global || kodeCabang_(cb) === kodeU; };
  var cakup = function (nm, cb) { return cabangOk(cb) && (f === 'ALL' || teks_(nm).toUpperCase() === f); };
  DB.all('Users').forEach(function (r) {
    var rr = parsePeran_(r.Role);
    if (!teks_(r.Nama) || rr.indexOf('RESIGN') > -1 || rr.indexOf('NONAKTIF') > -1 || !cabangOk(r.Cabang)) return;
    if (punyaPeran_({ roles: rr }, ['SALES', 'SPV_SALES', 'SPV', 'MANAGER_SALES', 'KEPALA_CABANG'])) b(r.Nama, r.Cabang);
  });
  var log = [], terlewat = [], leadPer = [], qlPer = [], macet = [], lost = [], jatuh = [];
  DB.all('Daily_Activities').forEach(function (a) {
    if (!a.Activity_ID || !cabangOk(a.Cabang)) return;
    var e = b(a.Sales_Name, a.Cabang), d = tglObj_(a.Tanggal_Aktivitas || a.Timestamp), nx = tglObj_(a.Next_Action_Date), konv = String(a.Konversi_ke_Lead || '').toLowerCase() === 'yes';
    if (!konv && nx && nx < R.hari) {
      if (e) e.aktTerlewat++;
      if (cakup(a.Sales_Name, a.Cabang)) terlewat.push({ sumber: 'Aktivitas', sales: a.Sales_Name, company: a.Nama_Target || '-', kanal: a.Jenis_Aktivitas, tgl: isoTgl_(nx), hari: Math.floor((R.hari - nx) / 864e5), catatan: String(a.Catatan || a.Hasil_Aktivitas || '').slice(0, 140) });
    }
    if (!dalam(d)) return;
    var k = kanalAktivitas_(a.Jenis_Aktivitas);
    if (e) { e.aktivitas++; e.hariAktif[isoTgl_(d)] = 1; e.kanal[k] = (e.kanal[k] || 0) + 1; if (konv) e.eskalasi++; }
    if (cakup(a.Sales_Name, a.Cabang)) log.push({ tgl: isoTgl_(d), sales: a.Sales_Name, kanal: k, target: a.Nama_Target || '-', hasil: a.Hasil_Aktivitas || '-', catatan: String(a.Catatan || '').slice(0, 140), konversi: konv });
  });
  DB.all('Leads').forEach(function (l) {
    if (!l.ID || !cabangOk(l.Cabang)) return;
    var e = b(l.Sales_Name, l.Cabang), st = teks_(l.Status), buka = ['won', 'lost', 'cancel'].indexOf(st.toLowerCase()) < 0, nx = tglObj_(l.Next_Action_Date);
    if (buka && e) e.leadAktif++;
    if (buka && nx && nx < R.hari) {
      if (e) e.leadTerlewat++;
      if (cakup(l.Sales_Name, l.Cabang)) terlewat.push({ sumber: 'My Leads', sales: l.Sales_Name, company: l.Company_Name || '-', kanal: st || 'Lead', tgl: isoTgl_(nx), hari: Math.floor((R.hari - nx) / 864e5), catatan: String(l.Notes || '').slice(0, 140) });
    }
    if (dalam(tglObj_(l.Date))) { if (e) e.leadBaru++; if (cakup(l.Sales_Name, l.Cabang)) leadPer.push({ tgl: isoTgl_(l.Date), company: l.Company_Name || '-', status: st, sales: l.Sales_Name, kebutuhan: l.Needs || '-' }); }
  });
  DB.all('Quotations').forEach(function (q) {
    if (!q.QL_ID) return;
    var kc = teks_(q.Kode_Cabang).toUpperCase() || 'PST'; if (!global && kc !== kodeU) return;
    var st = teks_(q.Status_QL).toLowerCase(); if (st === 'draft' || st === 'revisi' || st === 'digantikan') return;
    var nm = teks_(q.Sales_Name), e = b(nm, kc), dpp = angka_(q.Nilai_DPP), dq = tglObj_(q.Timestamp), dw = tglObj_(q.Tanggal_Won) || dq, ck = cakup(nm, kc);
    if (st === 'terkirim' && dq) {
      var umur = Math.floor((R.hari - dq) / 864e5);
      if (umur >= 14) { if (e) e.qlMacet++; if (ck) macet.push({ nomor: q.Nomor_QL, company: q.Nama_Perusahaan, sales: nm, dpp: dpp, tgl: isoTgl_(dq), umur: umur, fu: +q.FollowUp_Count || 0, catatan: String(q.Catatan_FollowUp || '').slice(0, 140) || 'Belum ada catatan follow-up' }); }
    }
    if (dalam(dq)) {
      if (e) { e.qlTerbit++; e.qlTerbitDpp += dpp; if (st === 'terkirim') { e.qlPipeline++; e.qlPipelineDpp += dpp; } else if (st === 'lost') e.qlLost++; }
      if (ck) { qlPer.push({ nomor: q.Nomor_QL, company: q.Nama_Perusahaan, kategori: q.Kategori_Layanan, sales: nm, dpp: dpp, status: q.Status_QL, alasan: q.Alasan_Lost || '' }); if (st === 'lost') lost.push({ nomor: q.Nomor_QL, company: q.Nama_Perusahaan, sales: nm, dpp: dpp, alasan: q.Alasan_Lost || 'Alasan tidak diisi' }); }
    }
    if (st === 'won' && dalam(dw) && e) { e.qlWon++; e.qlWonDpp += dpp; }
  });
  var pemilik = {};
  DB.all('Customers').forEach(function (c) { if (!c.ID || !cabangOk(c.Cabang)) return; var e = b(c.Sales_In_Charge, c.Cabang); if (e) e.customer++; pemilik[c.ID] = c; });
  DB.all('Layanan_Customer').forEach(function (l) {
    var c = pemilik[teks_(l.Customer_ID)]; if (!c || /terbarui|nonaktif/i.test(l.Status || '')) return;
    var d = tglObj_(l.Tgl_Uji_Berikutnya); if (!d) return;
    var sisa = Math.ceil((d - R.hari) / 864e5); if (sisa > 30) return;
    var e = b(c.Sales_In_Charge, c.Cabang); if (e) e.jatuhTempo++;
    if (cakup(c.Sales_In_Charge, c.Cabang)) jatuh.push({ company: l.Nama_Perusahaan || c.Company_Name, layanan: l.Nama_Layanan, unit: l.Unit_Cerobong || '', tgl: isoTgl_(d), sisa: sisa, sales: c.Sales_In_Charge });
  });
  var riwayat = [];
  DB.all('Sales_Evaluations').forEach(function (r) {
    if (!r.Eval_ID || !cabangOk(r.Cabang)) return;
    var ap = jsonAman_(r.Action_Plan_Json, []), buka = ap.filter(function (a) { return String(a.status || '').toLowerCase() !== 'selesai'; }).length, e = ember[teks_(r.Sales_Name).toUpperCase()];
    if (e) e.rencanaTerbuka += buka;
    if (f === 'ALL' || teks_(r.Sales_Name).toUpperCase() === f || /semua sales/i.test(r.Sales_Name)) riwayat.push(objEval_(r));
  });
  riwayat.reverse();
  var agr = { aktivitas: 0, visit: 0, meeting: 0, call: 0, wa: 0, email: 0, lain: 0, eskalasi: 0, aktTerlewat: 0, leadBaru: 0, leadAktif: 0, leadTerlewat: 0, qlTerbit: 0, qlTerbitDpp: 0, qlWon: 0, qlWonDpp: 0, qlPipeline: 0, qlPipelineDpp: 0, qlLost: 0, qlMacet: 0, customer: 0, jatuhTempo: 0, rencanaTerbuka: 0 };
  var rinci = Object.keys(ember).map(function (k) {
    var e = ember[k], kn = e.kanal, it = { sales: e.sales, cabang: e.cabang, aktivitas: e.aktivitas, hariAktif: Object.keys(e.hariAktif).length, visit: kn['Visit / Kunjungan'] || 0, meeting: kn['Meeting / Presentasi'] || 0,
      call: kn['Telepon / Call'] || 0, wa: kn['WhatsApp / Chat'] || 0, email: kn['Email / Penawaran'] || 0, lain: kn['Lainnya'] || 0, eskalasi: e.eskalasi, aktTerlewat: e.aktTerlewat, leadBaru: e.leadBaru, leadAktif: e.leadAktif,
      leadTerlewat: e.leadTerlewat, qlTerbit: e.qlTerbit, qlTerbitDpp: e.qlTerbitDpp, qlWon: e.qlWon, qlWonDpp: e.qlWonDpp, qlPipeline: e.qlPipeline, qlPipelineDpp: e.qlPipelineDpp, qlLost: e.qlLost, qlMacet: e.qlMacet,
      customer: e.customer, jatuhTempo: e.jatuhTempo, rencanaTerbuka: e.rencanaTerbuka };
    var pi = it.qlWon + it.qlPipeline + it.qlLost; it.winRate = pi ? Math.round(it.qlWon / pi * 100) : 0;   // Won ÷ (Won + Terkirim + Lost)
    if (f === 'ALL' || it.sales.toUpperCase() === f) Object.keys(agr).forEach(function (x) { agr[x] += it[x] || 0; });
    return it;
  });
  var pa = agr.qlWon + agr.qlPipeline + agr.qlLost; agr.winRate = pa ? Math.round(agr.qlWon / pa * 100) : 0;
  rinci.sort(function (a, c) { return (c.qlWonDpp - a.qlWonDpp) || (c.aktivitas - a.aktivitas); });
  terlewat.sort(function (a, c) { return c.hari - a.hari; }); macet.sort(function (a, c) { return c.umur - a.umur; }); jatuh.sort(function (a, c) { return a.sisa - c.sisa; });
  var diag = [];
  if (!agr.aktivitas) diag.push({ level: 'merah', judul: 'Belum ada log aktivitas di periode ini', isi: 'Pastikan sales rutin mencatat kunjungan, telepon, dan WhatsApp di menu Aktivitas Harian.' });
  else if (!(agr.visit + agr.meeting) && agr.aktivitas >= 5) diag.push({ level: 'kuning', judul: 'Aktivitas didominasi non-tatap muka (0 visit/meeting)', isi: 'Jadwalkan kunjungan lapangan atau meeting teknis untuk mempercepat closing.' });
  if (macet.length) diag.push({ level: 'kuning', judul: macet.length + ' penawaran Terkirim lebih dari 14 hari belum closing', isi: 'Perlu follow-up intensif atau review kendala harga/teknis bersama SPV.' });
  if (terlewat.length) diag.push({ level: 'merah', judul: terlewat.length + ' jadwal follow-up terlewat', isi: 'Tuntaskan follow-up yang sudah lewat tanggal rencana agar prospek tidak dingin.' });
  if (jatuh.length) diag.push({ level: 'biru', judul: jatuh.length + ' jadwal uji customer jatuh tempo ≤ 30 hari', isi: 'Peluang repeat order: kirim penawaran perpanjangan lebih awal.' });
  if (!diag.length) diag.push({ level: 'hijau', judul: 'Disiplin aktivitas & follow-up terjaga', isi: 'Tidak ada penumpukan follow-up terlewat atau QL macet yang signifikan.' });
  return { mode: R.mode, mulai: isoTgl_(R.mulai), selesai: isoTgl_(R.selesai), label: R.label, sales: f === 'ALL' ? 'ALL' : (ember[f] ? ember[f].sales : teks_(p.sales)),
    opsiSales: rinci.map(function (x) { return x.sales; }).sort(), agregat: agr, rinci: rinci, log: log.slice(-80).reverse(), leads: leadPer.slice(-40).reverse(), ql: qlPer.slice(-40).reverse(),
    macet: macet.slice(0, 25), lost: lost.slice(0, 20), terlewat: terlewat.slice(0, 25), jatuhTempo: jatuh.slice(0, 25), riwayat: riwayat.slice(0, 30), diagnosa: diag, ai: statusAi_() };
}
function objEval_(r) {
  var ring = jsonAman_(r.Ringkasan_Eksekutif, null); if (!Array.isArray(ring)) ring = r.Ringkasan_Eksekutif ? [String(r.Ringkasan_Eksekutif)] : [];
  return { id: r.Eval_ID, tanggal: r.Timestamp, mode: r.Periode_Tipe, label: r.Periode_Label, mulai: isoTgl_(r.Tgl_Mulai), selesai: isoTgl_(r.Tgl_Selesai), sales: r.Sales_Name, cabang: r.Cabang,
    evaluator: r.Evaluator_Name, provider: r.AI_Provider, skor: +r.Skor_Performa || 0, ringkasan: ring, pencapaian: jsonAman_(r.Pencapaian_Kunci_Json, []), hambatan: jsonAman_(r.Hambatan_Json, []),
    rencana: jsonAman_(r.Action_Plan_Json, []), coaching: r.Catatan_Coaching || '', status: r.Status_Eval || 'Aktif', diperbarui: r.Last_Updated };
}

aksi('eval.data', { cache: true, roles: PERAN_EVAL, fn: function (ctx, p) { return dataEval_(ctx.user, p || {}); } });

aksi('eval.ai', { roles: PERAN_EVAL, fn: function (ctx, p) {
  var d = dataEval_(ctx.user, p || {}), target = d.sales === 'ALL' ? 'Semua Sales (Tim)' : d.sales;
  var ringkas = {
    periode_tipe: d.mode === 'MONTHLY' ? 'EVALUASI BULANAN (strategis & pencapaian target)' : 'EVALUASI MINGGUAN (taktis & disiplin aktivitas)', periode: d.label, rentang: d.mulai + ' s/d ' + d.selesai, target_sales: target,
    angka: d.agregat, perbandingan_sales: d.sales === 'ALL' ? d.rinci.slice(0, 15) : d.rinci.filter(function (x) { return x.sales === d.sales; }),
    sampel_aktivitas: d.log.slice(0, 35), lead_baru: d.leads.slice(0, 20), penawaran: d.ql.slice(0, 25), ql_macet_14_hari: d.macet.slice(0, 15), ql_lost: d.lost.slice(0, 12),
    followup_terlewat: d.terlewat.slice(0, 15), uji_jatuh_tempo_30_hari: d.jatuhTempo.slice(0, 15),
    action_plan_sebelumnya: d.riwayat.slice(0, 3).map(function (e) { return { periode: e.label, sales: e.sales, rencana: e.rencana.map(function (a) { return { tindakan: a.tindakan, status: a.status }; }) }; })
  };
  var sys = ['Anda Analis Manajemen Penjualan Senior & Coach B2B untuk PT Eka Akurasi Envitama (Ekalab), laboratorium pengujian lingkungan & industri (Monling, Konsultan, CEMS, SPARING, IPAL, Kalibrasi).',
    'Baca data aktivitas, leads, penawaran (QL), dan customer jatuh tempo, lalu susun evaluasi yang rapi, tajam, objektif, dan mudah dilaksanakan oleh Manajer/SPV dan Sales.',
    'Bahasa Indonesia bisnis yang padat. Sebutkan nama perusahaan atau angka nyata dari data bila relevan.', aiKonteks_(),
    'WAJIB balas HANYA JSON valid dengan skema:',
    '{"skor_performa":0-100,"status_performa":"Sangat Baik|Baik|Perlu Peningkatan|Perlu Perhatian Khusus",',
    '"ringkasan_eksekutif":["[S - Situation] ...","[C - Complication] ...","[Q - Question] ...","[A - Answer] ..."],',
    '"pencapaian_kunci":["2-4 poin"],"hambatan_lapangan":[{"kategori":"Aktivitas & Visit|Follow-Up|Pipeline & Harga|Repeat Order Customer","temuan":"...","dampak":"..."}],',
    '"rencana_tindakan_perbaikan":[{"tindakan":"...","prioritas":"Tinggi|Sedang|Rendah","pic":"...","tenggat":"...","target_hasil":"..."}],',
    '"catatan_coaching":"1 paragraf panduan 1-on-1"}'].filter(Boolean).join('\n');
  var r = panggilAi_(sys, 'Analisa data CRM Ekalab berikut:\n' + JSON.stringify(ringkas));
  if (!r.ok) throw galat_(r.tanpaKunci ? 'AI_KUNCI' : 'AI', r.tanpaKunci ? 'API key AI belum diatur. Minta Superadmin mengisinya di menu Superadmin → AI Engine.' : 'AI sedang tidak bisa dihubungi (' + r.pesan + '). Coba lagi sebentar, atau isi evaluasi manual.');
  var o = uraiJsonAi_(r.teks), skor = Math.max(0, Math.min(100, parseInt(o.skor_performa, 10) || 75));
  var arr = function (v) { return Array.isArray(v) ? v.map(function (x) { return teks_(x); }).filter(Boolean) : teks_(v) ? [teks_(v)] : []; };
  var hasil = {
    skor: skor, status: teks_(o.status_performa) || (skor >= 80 ? 'Sangat Baik' : skor >= 65 ? 'Baik' : 'Perlu Perhatian Khusus'),
    ringkasan: arr(o.ringkasan_eksekutif), pencapaian: arr(o.pencapaian_kunci),
    hambatan: (Array.isArray(o.hambatan_lapangan) ? o.hambatan_lapangan : []).map(function (h) { return typeof h === 'string' ? { kategori: 'Umum', temuan: h, dampak: '-' } : { kategori: teks_(h.kategori) || 'Umum', temuan: teks_(h.temuan), dampak: teks_(h.dampak) || '-' }; }).filter(function (h) { return h.temuan; }),
    rencana: (Array.isArray(o.rencana_tindakan_perbaikan) ? o.rencana_tindakan_perbaikan : []).map(function (a) {
      var pr = String(a.prioritas || '').toLowerCase();
      return { tindakan: teks_(a.tindakan), prioritas: pr.indexOf('tinggi') > -1 ? 'Tinggi' : pr.indexOf('rendah') > -1 ? 'Rendah' : 'Sedang', pic: teks_(a.pic) || target, tenggat: teks_(a.tenggat) || 'Maks. 5 hari kerja', target_hasil: teks_(a.target_hasil), status: 'Belum Mulai', catatan_progres: '' };
    }).filter(function (a) { return a.tindakan; }),
    coaching: teks_(o.catatan_coaching), provider: r.provider + ' / ' + r.model
  };
  catat_(ctx.user.email, 'Generate AI evaluasi sales (' + r.provider + '/' + r.model + ') ' + d.mode + ' ' + target);
  return hasil;
} });

aksi('eval.simpan', { tulis: true, roles: PERAN_EVAL, fn: function (ctx, p) {
  var u = ctx.user, id = teks_(p.id) || idBaru_('EVAL'), lama = p.id ? DB.get('Sales_Evaluations', id) : null, rencana = Array.isArray(p.rencana) ? p.rencana : [];
  var sales = teks_(p.sales) && p.sales !== 'ALL' ? teks_(p.sales) : 'Semua Sales (Tim)';
  if (!rencana.length && !(p.ringkasan || []).length && !teks_(p.coaching)) throw tolak_('Isi minimal ringkasan, catatan coaching, atau satu rencana tindakan.');
  var pemilik = DB.find('Users', function (r) { return teks_(r.Nama).toUpperCase() === sales.toUpperCase(); });
  rencana = rencana.map(function (a) { return { tindakan: teks_(a.tindakan), prioritas: teks_(a.prioritas) || 'Sedang', pic: teks_(a.pic) || sales, tenggat: teks_(a.tenggat), target_hasil: teks_(a.target_hasil), status: teks_(a.status) || 'Belum Mulai', catatan_progres: teks_(a.catatan_progres) }; }).filter(function (a) { return a.tindakan; });
  var selesai = rencana.length && rencana.every(function (a) { return a.status.toLowerCase() === 'selesai'; });
  var row = { Periode_Tipe: teks_(p.mode) || 'WEEKLY', Periode_Label: teks_(p.label), Tgl_Mulai: isoTgl_(p.mulai), Tgl_Selesai: isoTgl_(p.selesai), Sales_Name: sales,
    Cabang: teks_(pemilik && pemilik.Cabang) || u.cabang, Evaluator_Name: u.nama, Evaluator_Role: u.role, AI_Provider: teks_(p.provider) || 'Manual / Manajer', Skor_Performa: +p.skor || 0,
    Ringkasan_Eksekutif: JSON.stringify(p.ringkasan || []), Pencapaian_Kunci_Json: JSON.stringify(p.pencapaian || []), Hambatan_Json: JSON.stringify(p.hambatan || []), Action_Plan_Json: JSON.stringify(rencana),
    Catatan_Coaching: teks_(p.coaching), Status_Eval: selesai ? 'Selesai' : 'Aktif', Last_Updated: sekarang_() };
  if (lama) DB.update('Sales_Evaluations', id, row); else { row.Eval_ID = id; row.Timestamp = sekarang_(); DB.insert('Sales_Evaluations', [row]); }
  catat_(u.email, 'Simpan evaluasi & action plan ' + row.Periode_Tipe + ' untuk ' + sales);
  return { id: id, pesan: 'Evaluasi untuk ' + sales + ' disimpan' + (rencana.length ? ' dan action plan tampil di Home sales terkait.' : '.') };
} });

aksi('eval.aksiStatus', { tulis: true, roles: PERAN.SALES_MENU, fn: function (ctx, p) {
  var u = ctx.user, r = DB.get('Sales_Evaluations', p.id); if (!r) throw tolak_('Data evaluasi tidak ditemukan.');
  var mgr = punyaPeran_(u, PERAN_EVAL);
  if (!mgr && teks_(r.Sales_Name).toUpperCase() !== teks_(u.nama).toUpperCase()) throw galat_('FORBIDDEN', 'Anda hanya dapat memperbarui tindakan yang ditugaskan kepada Anda.');
  var ap = jsonAman_(r.Action_Plan_Json, []), i = parseInt(p.indeks, 10);
  if (!(i >= 0 && i < ap.length)) throw tolak_('Rencana tindakan tidak valid.');
  var st = ['Belum Mulai', 'Sedang Berjalan', 'Selesai'].indexOf(p.status) > -1 ? p.status : 'Sedang Berjalan';
  ap[i].status = st; if (p.catatan !== undefined) ap[i].catatan_progres = teks_(p.catatan); ap[i].updated_by = u.nama; ap[i].updated_at = sekarang_();
  var semua = ap.every(function (a) { return String(a.status).toLowerCase() === 'selesai'; });
  DB.update('Sales_Evaluations', r.Eval_ID, { Action_Plan_Json: JSON.stringify(ap), Status_Eval: semua ? 'Selesai' : 'Aktif', Last_Updated: sekarang_() });
  catat_(u.email, 'Update action plan ' + r.Eval_ID + ' #' + (i + 1) + ' -> ' + st);
  return { pesan: 'Status tindakan diperbarui: ' + st + '.' };
} });

aksi('eval.hapus', { tulis: true, roles: PERAN_EVAL, fn: function (ctx, p) {
  if (!DB.get('Sales_Evaluations', p.id)) throw tolak_('Data evaluasi tidak ditemukan.');
  DB.hapus('Sales_Evaluations', p.id); catat_(ctx.user.email, 'Hapus evaluasi ' + p.id);
  return { pesan: 'Riwayat evaluasi dihapus.' };
} });

/** Action plan terbuka yang ditugaskan ke user (widget Home). */
function rencanaSaya_(u) {
  var nm = teks_(u.nama).toUpperCase(), out = [];
  DB.all('Sales_Evaluations').slice().reverse().forEach(function (r) {
    if (out.length >= 12 || teks_(r.Sales_Name).toUpperCase() !== nm) return;
    jsonAman_(r.Action_Plan_Json, []).forEach(function (a, i) {
      if (String(a.status || '').toLowerCase() === 'selesai') return;
      out.push({ id: r.Eval_ID, indeks: i, mode: r.Periode_Tipe, label: r.Periode_Label, evaluator: r.Evaluator_Name, tindakan: a.tindakan, prioritas: a.prioritas || 'Sedang', tenggat: a.tenggat || '-', target: a.target_hasil || '', status: a.status || 'Belum Mulai', catatan: a.catatan_progres || '' });
    });
  });
  return out.slice(0, 12);
}
