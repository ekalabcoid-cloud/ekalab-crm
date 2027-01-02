/**
 * TRACKING 5 TAHAP LAB (ISO/IEC 17025) & PLANNER SAMPLING — sinkron QL Won → Job_Tracking, mode blind (LAB/ANALIS),
 * sensor harga, simpan per tahap dengan 8 slot dokumen terkunci dan riwayat revisi berkas, batch kontrak berkala, input pekerjaan lampau (backdate).
 */
var STATUS_AWAL_JOB = { Status_Sampling: 'Menunggu Jadwal', Status_Registrasi: 'Menunggu Sampel', Status_Lab: 'Menunggu Kodefikasi', Status_Reporting: 'Menunggu LHUS',
  Status_Bayar: 'Belum Invoice', Status_Titik_Lapangan: 'Sesuai QL Awal', Info_Subkon_Lab: 'Internal Penuh' };
var PERAN_SUPER_JOB = ['SUPERADMIN', 'ADMIN', 'ADMIN_SUPPORT', 'ADMIN_INPUT'];
var TAHAP_JOB = {
  SAMPLING: { peran: ['TEKNIS', 'SAMPLING', 'MANAGER_TEKNIS', 'CS_LAB', 'REPORTING'], label: 'Sampling', tim: 'SAMPLING / TEKNIS / MANAGER_TEKNIS / CS_LAB' },
  REGISTRASI: { peran: ['REPORTING', 'CS_LAB', 'MANAGER_TEKNIS'], label: 'Registrasi & Kodefikasi Sampel', tim: 'CS_LAB / REPORTING / MANAGER_TEKNIS' },
  LAB: { peran: ['LAB', 'ANALIS', 'MANAGER_TEKNIS'], label: 'Analisa Lab & LHUS', tim: 'ANALIS / LAB / MANAGER_TEKNIS' },
  REPORTING: { peran: ['REPORTING', 'CS_LAB', 'MANAGER_TEKNIS'], label: 'Draft & Final LHU', tim: 'REPORTING / CS_LAB / MANAGER_TEKNIS' },
  FINANCE: { peran: ['FINANCE'], label: 'Invoicing & Ekspedisi', tim: 'FINANCE' }
};
var SLOT_JOB = {
  JOB_SAMPLING: { kolom: 'Link_Dokumen_Sampling', tahap: 'REGISTRASI', tahapLain: 'SAMPLING', label: 'BA/Form Sampling', awalan: '01_SAMPLING' },
  JOB_LHUS: { kolom: 'Link_LHUS', tahap: 'LAB', label: 'LHUS Lab', awalan: '02_LAB_LHUS' },
  JOB_DRAFT_LHU: { kolom: 'Link_Draft_LHU', tahap: 'REPORTING', label: 'Draft LHU', awalan: '03_DRAFT_LHU' },
  JOB_FINAL_LHU: { kolom: 'Link_LHU_Final', tahap: 'REPORTING', label: 'LHU Final (TTD)', awalan: '04_LHU_FINAL' },
  JOB_INVOICE: { kolom: 'Link_Invoice', tahap: 'FINANCE', label: 'Invoice', awalan: '05_INVOICE' },
  JOB_RESI: { kolom: 'Link_Bukti_Ekspedisi', tahap: 'FINANCE', label: 'Bukti Ekspedisi/Resi', awalan: '06_EKSPEDISI' },
  JOB_FPPS: { kolom: 'Link_FPPS', tahap: '*', label: 'FPPS', awalan: '00_FPPS' },
  JOB_SCOPE: { kolom: 'Link_QL_Tanpa_Nominal', tahap: '*', label: 'QL Tanpa Nominal', awalan: '00_QL_NO_PRICE' }
};

function superJob_(u) { return punyaPeran_(u, PERAN_SUPER_JOB); }
function bolehTahap_(u, tahap) { return superJob_(u) || (TAHAP_JOB[tahap] && punyaPeran_(u, TAHAP_JOB[tahap].peran)); }
function bolehSalahSatuTahap_(u) { return Object.keys(TAHAP_JOB).some(function (t) { return bolehTahap_(u, t); }); }
/** Sales hanya melihat pekerjaannya sendiri. SPV, Kepala Cabang, Manajer, dan tim operasional tetap melihat semua. */
function salesSaja_(u) { return punyaPeran_(u, ['SALES']) && !punyaPeran_(u, PERAN.GLOBAL.concat(PERAN.CABANG, PERAN.OPERASIONAL)); }
function milikSales_(u, r) { return teks_(r.Sales_Name).toUpperCase() === teks_(u.nama).toUpperCase(); }
function modeBlind_(u) { var r = u.roles || parsePeran_(u.role); return r.length > 0 && r.every(function (x) { return x === 'LAB' || x === 'ANALIS'; }); }
function bolehLihatHarga_(u) {
  return superJob_(u) || punyaPeran_(u, ['DIREKTUR', 'MANAGER_SALES', 'FINANCE', 'SALES', 'SPV_SALES', 'KEPALA_CABANG']);
}
function bolehBackdate_(u) { return punyaPeran_(u, ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SPV', 'ADMIN_INPUT', 'ADMIN_SUPPORT']); }

/** Baris Job_Tracking baru dengan status awal. */
function barisJobBaru_(id, q, ekstra) {
  var o = { Job_ID: id, QL_ID: q.QL_ID, Nomor_QL: q.Nomor_QL, Nama_Perusahaan: q.Nama_Perusahaan, Kategori_Layanan: kodeKategori_(q.Kategori_Layanan),
    Kode_Cabang: q.Kode_Cabang || 'PST', Sales_Name: q.Sales_Name, Tanggal_Won: q.Tanggal_Won || q.Timestamp || sekarang_(),
    Skema_Tagihan_Termin: q.Skema_Kontrak_Bayar || '100% Setelah Selesai', Link_QL_Tanpa_Nominal: q.Link_QL_Tanpa_Nominal || '',
    Last_Updated: sekarang_(), Updated_By: 'System Auto-Sync' };
  Object.keys(STATUS_AWAL_JOB).forEach(function (k) { o[k] = STATUS_AWAL_JOB[k]; });
  Object.keys(ekstra || {}).forEach(function (k) { o[k] = ekstra[k]; });
  return o;
}

function lokasiQL_(q) { var a = json_aman_(q && q.Sub_Companies_Json, []); return Array.isArray(a) ? a : []; }
function pekerjaanQL_(qlId) { return DB.all('Job_Tracking').filter(function (j) { return teks_(j.QL_ID) === qlId; }); }
/**
 * Pasangkan daftar lokasi QL dengan pekerjaan yang sudah ada, berdasarkan nama & cerobong (bukan nomor baris),
 * jadi lokasi baru boleh disisipkan di baris mana pun. Hasil: { baru: [indeks lokasi tanpa pekerjaan], beda: [{ job, lokasi }], sisa: [job] }.
 */
function pasangLokasi_(sub, jobs, dasar) {
  var kunci = function (nama, unit) { var p = uraiPerusahaan_(nama); return { c: (p.company || '').toLowerCase(), s: teks_(unit || p.stack).toLowerCase() }; };
  var L = sub.map(function (s, i) { var k = kunci(s.company, s.stack); k.l = teks_(s.layanan).toLowerCase(); k.i = i; return k; });
  var J = jobs.filter(function (j) { return !/-B\d+-\d+$/.test(teks_(j.Job_ID)); }).map(function (j) {           // batch tambahan bukan lokasi QL
    var k = kunci(j.Nama_Perusahaan, j.Unit_Cerobong), m = teks_(j.Catatan_Sampling).match(/^Paket Uji: (.*)/); k.l = m ? m[1].trim().toLowerCase() : ''; k.j = j; return k;
  });
  var beda = [], pasang = function (cocok, longgar) {
    L = L.filter(function (l) {
      for (var n = 0; n < J.length; n++) if (cocok(l, J[n])) { if (longgar) beda.push({ job: J[n].j, lokasi: sub[l.i] }); J.splice(n, 1); return false; }
      return true;
    });
  };
  pasang(function (l, j) { return l.c === j.c && l.s === j.s && l.l === j.l; });
  pasang(function (l, j) { return l.c === j.c && l.s === j.s; });
  pasang(function (l, j) { return l.c === j.c; }, true);                                                         // cerobongnya ditulis ulang
  pasang(function (l, j) { var id = teks_(j.j.Job_ID); return id === dasar + '-S' + (l.i + 1) || (l.i === 0 && id === dasar); }, true);   // namanya ditulis ulang
  return { baru: L.map(function (l) { return l.i; }), beda: beda, sisa: J.map(function (j) { return j.j; }) };
}
/**
 * QL Won → baris Job_Tracking (1 per lokasi bila multi-lokasi). Idempoten, tanpa Drive (folder dibuat saat unggahan pertama).
 * lokasiBerubah: daftar lokasinya baru saja diganti. Selain itu, pekerjaan hanya ditambah sampai jumlahnya sama dengan jumlah lokasi.
 */
function sinkronJobDariQL_(q, petaJob, lokasiBerubah) {
  if (!q || teks_(q.Status_QL) !== 'Won') return 0;
  var qlId = teks_(q.QL_ID); if (!qlId) return 0;
  var jobs = petaJob ? petaJob[qlId] || [] : pekerjaanQL_(qlId), dasar = 'JOB-' + qlId.replace(/^QL-/, ''), sub = lokasiQL_(q), baru = [];
  if (sub.length > 1) {
    var idx = pasangLokasi_(sub, jobs, dasar).baru, ada = {}, no = 0;
    if (!lokasiBerubah) idx = idx.slice(0, Math.max(0, sub.length - jobs.length));
    if (idx.length) DB.all('Job_Tracking').forEach(function (j) { ada[teks_(j.Job_ID)] = 1; });
    idx.forEach(function (i) {
      var s = sub[i], id = dasar + '-S' + (i + 1); while (ada[id]) id = dasar + '-S' + (++no);
      ada[id] = 1;
      var p = uraiPerusahaan_(s.company || q.Nama_Perusahaan, s.konsultan || q.Nama_Konsultan);
      baru.push(barisJobBaru_(id, q, { Nama_Perusahaan: p.displayFull, Catatan_Sampling: s.layanan ? 'Paket Uji: ' + s.layanan : '',
        Nama_Konsultan: p.konsultan || '', Unit_Cerobong: s.stack || p.stack || '', Siklus_Regulasi: s.siklusLabel || '' }));
    });
  } else if (!jobs.length && !DB.get('Job_Tracking', dasar)) {
    var p1 = uraiPerusahaan_(q.Nama_Perusahaan, q.Nama_Konsultan), cm = metaSiklus_((sub[0] && sub[0].siklusCode) || '', kodeKategori_(q.Kategori_Layanan));
    baru.push(barisJobBaru_(dasar, q, { Nama_Konsultan: p1.konsultan || '', Unit_Cerobong: p1.stack || '', Siklus_Regulasi: cm.label || '' }));
  }
  if (baru.length) DB.insert('Job_Tracking', baru);
  return baru.length;
}
/** Daftar lokasi QL Won diganti: tambah pekerjaan untuk lokasi baru saja, lalu kabarkan pekerjaan yang tidak lagi cocok dengan daftarnya. */
function sinkronLokasiBaru_(q, lokasiLama) {
  if (!q || teks_(q.Status_QL) !== 'Won') return '';
  var qlId = teks_(q.QL_ID), dasar = 'JOB-' + qlId.replace(/^QL-/, ''), sub = lokasiQL_(q), l0 = lokasiLama.length === 1 ? lokasiLama[0] : null, j0 = DB.get('Job_Tracking', dasar);
  if (sub.length > 1 && l0 && teks_(l0.company) && j0) {      // dari 1 lokasi menjadi banyak: pekerjaan pertamanya memakai nama klien, jadi diberi nama lokasinya dulu
    var p0 = uraiPerusahaan_(l0.company, l0.konsultan || q.Nama_Konsultan);
    DB.update('Job_Tracking', dasar, { Nama_Perusahaan: p0.displayFull, Unit_Cerobong: teks_(l0.stack) || p0.stack || teks_(j0.Unit_Cerobong) });
  }
  var n = sinkronJobDariQL_(q, null, true), h = sub.length > 1 ? pasangLokasi_(sub, pekerjaanQL_(qlId), dasar) : { beda: [], sisa: [] };
  var nama = function (c, s) { var p = uraiPerusahaan_(c); s = teks_(s || p.stack); return p.company + (s ? ' (' + s + ')' : ''); }, nJ = function (j) { return nama(j.Nama_Perusahaan, j.Unit_Cerobong); };
  return (n ? ' ' + n + ' pekerjaan baru ditambahkan di Tracking.' : '') +
    (h.beda.length ? ' Di Tracking masih tertulis: ' + h.beda.map(function (b) { return nJ(b.job) + ' (di daftar baru: ' + nama(b.lokasi.company, b.lokasi.stack) + ')'; }).join('; ') + '.' : '') +
    (h.sisa.length ? ' Masih ada di Tracking tetapi tidak ada di daftar baru: ' + h.sisa.map(nJ).join('; ') + '.' : '');
}
function jobHilang_() {
  var adaQL = {};
  DB.all('Job_Tracking').forEach(function (j) { if (j.QL_ID) adaQL[teks_(j.QL_ID)] = 1; });
  return DB.all('Quotations').filter(function (q) { return teks_(q.Status_QL) === 'Won' && q.QL_ID && !adaQL[teks_(q.QL_ID)]; }).length;
}
function sinkronSemuaJob_() {
  var peta = petaJobQL_(), n = 0;
  DB.all('Quotations').forEach(function (q) { n += sinkronJobDariQL_(q, peta); });
  return n;
}

/** Sinkron laporan BAS (tambah/kurang titik) ke catatan QL. */
function sinkronBasKeQL_(qlId, statusTitik, catatan) {
  var q = qlId && DB.get('Quotations', qlId); if (!q) return;
  var ada = teks_(q.Catatan_Perubahan_Titik), dpp = angka_(q.Nilai_DPP), awal = angka_(q.Nilai_DPP_Awal), sudahSesuai = awal > 0 && awal !== dpp;
  if (basBerubah_(statusTitik)) {
    var info = '⚠️ Info Lapangan/BAS: ' + statusTitik + (teks_(catatan) ? ' (' + teks_(catatan) + ')' : '');
    if (!ada || ada.indexOf('⚠️ Info Lapangan/BAS:') === 0) DB.update('Quotations', qlId, { Catatan_Perubahan_Titik: info });
  } else if (!sudahSesuai && ada.indexOf('⚠️ Info Lapangan/BAS:') === 0) DB.update('Quotations', qlId, { Catatan_Perubahan_Titik: '' });
}

// ---------- Folder arsip operasional ----------
function folderJobInduk_() {
  var id = prop_('FOLDER_OPS_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  var root = prop_('FOLDER_QL_ID');
  if (!root) throw galat_('SETUP', 'FOLDER_QL_ID belum diatur di Script Properties.');
  var ql = DriveApp.getFolderById(root), par = ql.getParents(), induk = par.hasNext() ? par.next() : ql;
  var f = subFolder_(induk, 'Arsip Operasional & LHU (Job Tracking)');
  setProp_('FOLDER_OPS_ID', f.getId()); flushProp_();
  return f;
}
/** {PT}/{Tahun}/"{WO} ({Nomor QL})" — dibuat atau diganti nama bila WO baru terbit. */
function folderJob_(j, wo) {
  var bersihQl = teks_(j.Nomor_QL || j.Job_ID).replace(/[\/\\]/g, '-'), bersihWo = teks_(wo).replace(/[\/\\]/g, '-');
  var nama = bersihWo ? bersihWo + ' (' + bersihQl + ')' : bersihQl;
  if (j.Folder_Job_ID) {
    try { var f0 = DriveApp.getFolderById(j.Folder_Job_ID); if (!f0.isTrashed()) { if (f0.getName() !== nama) f0.setName(nama); return f0; } } catch (e) { }
  }
  var tahun = (tglObj_(j.Tanggal_Won) || new Date()).getFullYear();
  var pt = subFolder_(folderJobInduk_(), teks_(j.Nama_Perusahaan) || 'Dokumen_Operasional_Lab'), thn = subFolder_(pt, String(tahun));
  // CRM lama memakai tahun saat unggah, jadi pekerjaan yang melewati tahun baru bisa berada di folder tahun lain
  var daftar = [thn], it = pt.getFolders();
  while (it.hasNext()) { var y = it.next(); if (/^\d{4}$/.test(y.getName()) && y.getId() !== thn.getId() && !y.isTrashed()) daftar.push(y); }
  for (var i = 0; i < daftar.length; i++) {
    var isi = daftar[i].getFolders();
    while (isi.hasNext()) {
      var f = isi.next(), n = f.getName(); if (kunciFolderJob_(n) !== bersihQl || f.isTrashed()) continue;
      if (bersihWo && n !== nama) f.setName(nama); return f;
    }
  }
  return thn.createFolder(nama);
}
/** "001-EKA-LHU-I-2027 (QL.01...)" → "QL.01..." */
function kunciFolderJob_(n) { var m = String(n).match(/\((.+)\)$/); return m ? m[1] : String(n); }
/** "[05_INVOICE] Rev.1 DP - invoice.pdf". termin: nama termin, hanya untuk berkas per termin. */
function namaBerkasTahap_(awalan, file, rev, termin) {
  var asli = teks_(file && file.nama).replace(/^\[0[0-7]_[A-Z_]+\]\s*/i, '').replace(/^Rev\.\d+\s+/i, '') || (awalan + '_' + capWaktu_() + '.pdf');
  var t = teks_(termin) ? teks_(termin) + ' - ' : ''; if (t && asli.toUpperCase().indexOf(t.toUpperCase()) === 0) t = '';
  return '[' + awalan + '] ' + (rev > 0 ? 'Rev.' + rev + ' ' : '') + t + asli;
}

// ---------- Riwayat revisi berkas ----------
/**
 * Berkas yang diganti tidak dibuang, tetapi dicatat sebagai versi sebelumnya:
 *   Job_Tracking.Riwayat_Berkas_Json = { <slot>: [{ n: revisi ke-, u: url, t: waktu, o: oleh, a: alasan, x: 1 bila dikosongkan }] }
 * Riwayat invoice per termin disimpan di baris terminnya (rv). Berkas lama tanpa riwayat dibaca sebagai versi awal.
 */
var RIWAYAT_MAKS = 30;
function versiBerkas_(daftar, kini) {
  daftar = Array.isArray(daftar) ? daftar.slice() : [];
  if (teks_(kini) && !daftar.some(function (x) { return x.u === kini; })) daftar.push({ n: revBerikut_(daftar), u: kini });
  return daftar;
}
function revBerikut_(daftar) { return daftar.length ? (+daftar[daftar.length - 1].n || 0) + 1 : 0; }
function catatVersi_(daftar, lama, baru, u, alasan) {
  var d = versiBerkas_(daftar, lama), a = teks_(alasan).slice(0, 200);
  if (baru) { var o = { n: revBerikut_(d), u: baru, t: sekarang_(), o: u.nama }; if (a) o.a = a; d.push(o); }
  else if (d.length) { var z = d[d.length - 1], y = {}; Object.keys(z).forEach(function (k) { y[k] = z[k]; }); y.x = 1; y.xt = sekarang_(); y.xo = u.nama; d[d.length - 1] = y; }
  return d.slice(-RIWAYAT_MAKS);
}
/** Batas sel Sheets 50.000 karakter: bila hampir penuh, versi paling awal dilepas dari daftar (berkasnya tetap di Drive). */
function isiRiwayat_(R) {
  var s = JSON.stringify(R);
  while (s.length > 45000) { var k = Object.keys(R).sort(function (a, b) { return R[b].length - R[a].length; })[0]; if (R[k].length < 2) break; R[k] = R[k].slice(1); s = JSON.stringify(R); }
  return s;
}
/** Riwayat untuk layar: hanya slot yang berkasnya memang boleh dilihat peran tersebut, dan hanya bila ada versi lain. */
function riwayatLayar_(j, blind, harga) {
  var R = json_aman_(j.Riwayat_Berkas_Json, null), out = {}, ada = 0; if (!R) return null;
  Object.keys(SLOT_JOB).forEach(function (s) {
    if (!R[s] || !R[s].length || (s === 'JOB_INVOICE' && !harga) || (blind && ['JOB_SAMPLING', 'JOB_FPPS', 'JOB_SCOPE'].indexOf(s) > -1)) return;
    out[s] = versiBerkas_(R[s], j[SLOT_JOB[s].kolom]); ada = 1;
  });
  return ada ? out : null;
}

// ============================================================ TERMIN PER QL
/**
 * Satu daftar termin per QL di Quotations.Termin_Json, dipakai bersama oleh penawaran, Deal, dan Finance:
 *   { v, ver, rows:[rencana], bayar:{ '*': penagihan bersama, '<Job_ID>': penagihan terpisah }, log:[{ t, o, a, k }] }
 * Kolom lama (Skema_*, Status_Bayar, Nomor_Invoice, Link_Invoice, jatuh tempo) tetap diisi sebagai ringkasan.
 * QL yang belum punya Termin_Json dibaca dari kolom lama, tanpa mengubah datanya.
 */
function bacaTermin_(q, jobs) {
  jobs = jobs || (q ? DB.all('Job_Tracking').filter(function (j) { return teks_(j.QL_ID) === teks_(q.QL_ID); }) : []);
  var o = json_aman_(q ? q.Termin_Json : (jobs[0] || {}).Rincian_Termin_Json, null);
  if (o && Array.isArray(o.rows) && o.rows.length) return { v4: true, pasti: true, ver: o.ver || 1, rows: o.rows, bayar: o.bayar || {}, log: o.log || [] };
  var teks = jobs.map(function (j) { return teks_(j.Skema_Tagihan_Termin); }).filter(String)[0] || teks_(q && q.Skema_Kontrak_Bayar);
  var h = rencanaLama_(teks, jobs.map(function (j) { return teks_(j.Status_Bayar); }));
  return { v4: false, pasti: h.pasti, ver: 0, rows: h.rows, bayar: {}, log: [] };
}
/** Penagihan satu pekerjaan: miliknya sendiri, milik bersama QL, atau dibaca dari kolom lama. */
function bayarJob_(T, j) {
  var b = T.bayar[teks_(j.Job_ID)] || T.bayar['*'];
  if (b) return b;
  var r = json_aman_(j.Rincian_Termin_Json, {});
  return bayarLama_(T.rows, { stBayar: teks_(j.Status_Bayar), invoice: teks_(j.Nomor_Invoice), linkInvoice: teks_(j.Link_Invoice), jatuhTempo: isoTgl_(j.Tgl_Jatuh_Tempo_Invoice), rincian: r && !r.rows ? r : {} });
}
/** Status tertinggi tiap baris di semua pekerjaan QL: baris yang sudah ditagih di satu pekerjaan saja sudah terkunci. */
function bayarGabung_(T, jobs) {
  var urut = { Belum: 0, Terkirim: 1, Lunas: 2 }, t = {};
  jobs.forEach(function (j) { var b = bayarJob_(T, j).t || {}; Object.keys(b).forEach(function (id) { var s = b[id].st || 'Belum'; if (!t[id] || urut[s] > urut[t[id].st]) t[id] = { st: s, n: b[id].n }; }); });
  return { t: t };
}
/** LHU final yang sudah terbit di antara pekerjaan yang ditagih bersama: [terbit, jumlah]. null bila pekerjaan ini ditagih sendiri (penagihan terpisah atau batch). */
function lhuBersama_(T, j, jobs) {
  var sendiri = function (x) { var b = T.bayar[teks_(x.Job_ID)]; return !!b && !b.lama; }, nomor = teks_(j.Nomor_QL);
  if (sendiri(j)) return null;
  var grup = jobs.filter(function (x) { return teks_(x.Nomor_QL) === nomor && !sendiri(x); });
  return grup.length > 1 ? [grup.filter(function (x) { return teks_(x.Status_Reporting) === 'LHU Final (Sudah TTD)' || !!teks_(x.Link_LHU_Final); }).length, grup.length] : null;
}
function totalQL_(q) { return q ? angka_(q.Nilai_Total) || angka_(q.Nilai_DPP) : 0; }
function rapikanTermin_(rows) {
  var pakai = {}, maks = 0;
  (rows || []).forEach(function (r) { var m = String(r.id || '').match(/^t(\d+)$/); if (m) maks = Math.max(maks, +m[1]); });
  return (rows || []).slice(0, 25).map(function (r, i) {
    var id = /^t\d+$/.test(String(r.id || '')) && !pakai[r.id] ? r.id : 't' + (++maks); pakai[id] = 1;
    var jenis = r.jenis === 'R' || r.jenis === 'S' ? r.jenis : 'P', waktu = TERMIN_WAKTU.some(function (w) { return w[0] === r.waktu; }) ? r.waktu : 'SETELAH_LHU', tempo = Math.max(0, Math.round(nomor_(r.tempo)));
    return { id: id, nama: teks_(r.nama).replace(/[;•]/g, ' ').slice(0, 60) || 'Termin ' + (i + 1), jenis: jenis, nilai: jenis === 'S' ? 0 : jenis === 'R' ? Math.round(nomor_(r.nilai)) : Math.round(nomor_(r.nilai) * 100) / 100,
      waktu: waktu, tgl: waktu === 'TANGGAL' ? isoTgl_(r.tgl) : '', tempo: tempo || '' };
  });
}
function logTermin_(T, u, alasan, kejadian) { T.log = T.log.concat([{ t: sekarang_(), o: u.nama, a: teks_(alasan).slice(0, 300), k: String(kejadian).slice(0, 600) }]).slice(-30); }

/** Ganti susunan termin. Menolak bila versinya sudah berubah, baris tertagih ikut berubah, atau jumlahnya tidak pas. */
function gantiRencana_(T, q, jobs, p, u, wajibAlasan) {
  if (p.ver !== undefined && +p.ver !== T.ver) throw galat_('KONFLIK_DATA', 'Termin ini baru saja diubah' + (T.log.length ? ' oleh ' + T.log[T.log.length - 1].o : '') + '. Tutup form, klik Segarkan, lalu ulangi perubahan Anda.');
  var baru = rapikanTermin_(p.rows), gab = bayarGabung_(T, jobs), total = totalQL_(q);
  T.rows.forEach(function (r) {
    if (stTermin_(gab, r.id) === 'Belum') return;
    var b = baru.filter(function (x) { return x.id === r.id; })[0];
    if (!b || !samaBarisTermin_(r, b, true)) throw tolak_(r.nama + ' sudah ditagih atau lunas, jadi tidak bisa diubah atau dihapus. Ubah termin lain yang belum ditagih.');
  });
  if (samaTermin_(T.rows, baru) && T.v4) return false;
  var salah = cekSusunanTermin_(baru, total, gab); if (salah) throw tolak_(salah);
  var berubah = !samaTermin_(T.rows, baru);
  if (berubah && wajibAlasan && !teks_(p.alasan)) throw galat_('VALIDATION', 'Tulis alasan perubahan termin.', { terminAlasan: 'Wajib diisi bila termin berubah.' });
  // penagihan dari kolom lama ikut disimpan, agar tetap menempel ke baris yang sama setelah susunannya berubah
  jobs.forEach(function (j) { if (T.bayar['*'] || T.bayar[j.Job_ID]) return; var b = bayarJob_(T, j); if (Object.keys(b.t).length || b.p || b.b) { T.bayar[j.Job_ID] = bekukan_(T.rows, b, total); T.bayar[j.Job_ID].lama = 1; } });
  if (berubah) logTermin_(T, u, p.alasan, teksTermin_(T.rows) + ' → ' + teksTermin_(baru));
  T.rows = baru; T.ver++;
  return berubah;
}
/** Catat nominal saat ditagih, agar invoice yang sudah keluar tidak ikut berubah bila nilai QL disesuaikan. */
function bekukan_(rows, b, total) {
  var n = nominalTermin_(rows, total, b).n;
  rows.forEach(function (r, i) { var x = b.t[r.id]; if (!x) return; if ((x.st || 'Belum') === 'Belum') delete x.n; else if (!(x.n > 0) && total > 0) x.n = n[i]; });
  return b;
}
function isiTermin_(T) {
  var o = { v: 1, ver: T.ver, rows: T.rows, bayar: T.bayar, log: T.log }, s = JSON.stringify(o);
  while (s.length > 45000 && o.log.length) { o.log = o.log.slice(1); s = JSON.stringify(o); }
  if (s.length > 45000) throw tolak_('Data termin terlalu besar. Terapkan penagihan ke semua pekerjaan dalam QL ini sekaligus.');
  return s;
}
/** Simpan ke QL lalu perbarui ringkasan di kolom lama Quotations & Job_Tracking. Job tanpa QL menyimpan di barisnya sendiri. */
function simpanTermin_(T, q, jobs) {
  var isi = isiTermin_(T), teks = teksTermin_(T.rows), total = totalQL_(q);
  if (q) { DB.pastikanKolom('Quotations', ['Termin_Json']); DB.update('Quotations', q.QL_ID, { Termin_Json: isi, Skema_Kontrak_Bayar: awalanSkema_(q.Skema_Kontrak_Bayar) + teks }); }
  jobs.forEach(function (j) {
    var patch = { Skema_Tagihan_Termin: awalanSkema_(j.Skema_Tagihan_Termin) + teks };
    if (T.bayar['*'] || T.bayar[j.Job_ID]) ringkasBayar_(T, j, total, patch);
    if (!q) patch.Rincian_Termin_Json = isi;
    DB.update('Job_Tracking', j.Job_ID, patch);
  });
}
function ringkasBayar_(T, j, total, patch) {
  var b = bayarJob_(T, j), no = [], url = '', r = {};
  T.rows.forEach(function (x, i) {
    var t = b.t[x.id] || {}; if (t.no && no.indexOf(t.no) < 0) no.push(t.no); if (t.url) url = t.url;
    if (i < 3) { r['t' + (i + 1) + 'No'] = t.no || ''; r['t' + (i + 1) + 'Status'] = t.st || 'Belum'; }
  });
  if (b.b) r.bulanEksekusi = b.b;
  patch.Status_Bayar = statusTermin_(T.rows, b, total); patch.Nomor_Invoice = no.join(', '); patch.Link_Invoice = url; patch.Tgl_Jatuh_Tempo_Invoice = tempoTermin_(T.rows, b); patch.Rincian_Termin_Json = JSON.stringify(r);
}
/** Penagihan dari form Finance: status, nomor, tanggal, jatuh tempo, info ekspedisi (ek), tanggal bayar (tb), serta file invoice (url), bukti ekspedisi (ru), dan bukti pembayaran (ub) per baris. */
function terapkanBayar_(T, q, j, jobs, p, url, u) {
  var lama = bayarJob_(T, j), total = totalQL_(q), b = { t: {} }, kejadian = [], isi = p.bayar || {};
  T.rows.forEach(function (r) {
    var x = isi[r.id] || {}, l = (lama.t || {})[r.id] || {}, st = ['Belum', 'Terkirim', 'Lunas'].indexOf(x.st) > -1 ? x.st : l.st || 'Belum', o = { st: st };
    ['no', 'tgl', 'jt', 'ek', 'tb'].forEach(function (k) { var v = x[k] === undefined ? teks_(l[k]) : k === 'no' || k === 'ek' ? teks_(x[k]).slice(0, 80) : isoTgl_(x[k]); if (v) o[k] = v; });
    if (st === 'Terkirim' && !o.tgl && (l.st || 'Belum') === 'Belum') o.tgl = hariIni_();   // langsung Lunas: tanggal invoice diisi Finance, tidak ditebak
    if (st === 'Terkirim' && !o.jt && o.tgl && nomor_(r.tempo)) o.jt = tambahHariIso_(o.tgl, r.tempo);
    if (st !== 'Lunas') delete o.tb; else if (!o.tb && l.st !== 'Lunas') o.tb = hariIni_();
    if (l.n > 0) o.n = l.n;
    BERKAS_TERMIN.forEach(function (d) {
      var kini = l[d.url], baru = (url[d.slot] || {})[r.id], a = teks_((p[d.alasan] || {})[r.id]);
      if (baru) o[d.url] = baru; else if (kini && (p[d.kos] || []).indexOf(r.id) < 0) o[d.url] = kini;
      var rv = teks_(o[d.url]) !== teks_(kini) ? catatVersi_(l[d.rv], kini, baru, u, a).slice(-10) : l[d.rv];
      if (rv && rv.length) o[d.rv] = rv;
      if (kini && baru) kejadian.push(r.nama + ': file ' + d.label + ' Rev.' + rv[rv.length - 1].n + (a ? ' (' + a.slice(0, 120) + ')' : ''));
    });
    if (st !== (l.st || 'Belum')) kejadian.push(r.nama + ': ' + (l.st || 'Belum') + ' → ' + st + (o.no ? ' (' + o.no + ')' : ''));
    if (st !== 'Belum' || o.no || o.jt || o.url || o.tgl || o.rv || o.ek || o.ru || o.rr || o.ub || o.rb) b.t[r.id] = o;
  });
  if (TERMIN_PENANDA.indexOf(teks_(p.penanda)) > -1) b.p = teks_(p.penanda);
  if (/^\d{4}-\d{2}$/.test(teks_(p.bulan))) b.b = teks_(p.bulan);
  bekukan_(T.rows, b, total);
  // tanpa susunan baru pun, penagihan lama pekerjaan lain dalam QL tetap terbaca dari kolomnya masing-masing
  if (p.semua) { jobs.forEach(function (x) { delete T.bayar[x.Job_ID]; }); T.bayar['*'] = b; } else T.bayar[j.Job_ID] = b;
  if (kejadian.length) logTermin_(T, u, '', kejadian.join('; '));
  T.ver++;
  return kejadian;
}
/** Bentuk ringkas untuk layar. */
function objTermin_(T, bayar, gab) {
  var o = { ver: T.ver, rows: T.rows, bayar: bayar, resi: 1, bukti: 1 }; if (gab) o.kunci = gab.t; if (!T.pasti) o.kira = 1; if (T.log.length) o.log = T.log.slice(-10).reverse(); return o;
}

// ---------- Baca ----------
function objJob_(r, o) {
  var blind = o.blind, harga = o.harga, ci = o.kontak[kunciPT_(r.Nama_Perusahaan)] || {}, qi = o.ql[teks_(r.QL_ID)] || {};
  var wo = teks_(r.Nomor_WO_LHU), jobs = o.jobQL[teks_(r.QL_ID)] || [r], T = o.termin(r), byr = bayarJob_(T, r), stLab = teks_(r.Status_Lab), stRep = teks_(r.Status_Reporting);
  var bersih = function (s) { return harga ? s : tanpaRupiah_(s); }, skema = teks_(r.Skema_Tagihan_Termin || qi.Skema_Kontrak_Bayar) || '100% Setelah Selesai';
  // peringatan untuk Reporting (tanpa nominal): termin yang harus lunas sebelum LHU diserahkan
  var tahan = blind || !(T.v4 || /\bcbd\b|sebelum/i.test(skema)) ? '' : T.rows.filter(function (t) { return t.waktu === 'SEBELUM_LHU' && stTermin_(byr, t.id) !== 'Lunas'; }).map(function (t) { return t.nama; }).join(', ');
  return {
    id: r.Job_ID, qlId: r.QL_ID, nomorQl: blind ? (wo || r.Job_ID) : r.Nomor_QL,
    company: blind ? (wo ? 'WO: ' + wo : '[ Menunggu Kodefikasi WO • ' + r.Job_ID + ' ]') : r.Nama_Perusahaan,
    kategori: kodeKategori_(r.Kategori_Layanan), cabang: r.Kode_Cabang || 'PST', sales: blind ? 'Tim Internal' : r.Sales_Name, tglWon: isoTgl_(r.Tanggal_Won),
    kota: blind ? '' : ci.kota || '', site: blind ? '' : ci.site || '', cp: blind ? '' : ci.cp || '', hp: blind ? '' : ci.hp || '',
    konsultan: blind ? '' : r.Nama_Konsultan || '', cerobong: r.Unit_Cerobong || '', siklus: r.Siklus_Regulasi || '',
    // info kontrak dari QL (nominal disensor untuk peran teknis)
    dpp: harga ? angka_(qi.Nilai_DPP) : null, dppAwal: harga ? angka_(qi.Nilai_DPP_Awal) : null, statusPpn: harga ? qi.Status_PPN || '' : '',
    total: harga ? angka_(qi.Nilai_Total) : null, bulanBuku: normalBulanBuku_(qi.Bulan_Tutup_Buku), linkPo: harga ? qi.Link_PO || '' : '', linkSpk: harga ? qi.Link_SPK || '' : '',
    skemaQl: bersih(qi.Skema_Kontrak_Bayar || ''), catTitikQl: harga ? qi.Catatan_Perubahan_Titik || '' : '', tahanLhu: tahan,
    // 1. sampling
    tglRencana: isoTgl_(r.Tgl_Rencana_Sampling), tglSelesaiRencana: isoTgl_(r.Tgl_Selesai_Rencana), tglRealisasi: isoTgl_(r.Tgl_Realisasi_Sampling),
    petugas: r.Petugas_Sampling || '', stSampling: r.Status_Sampling || STATUS_AWAL_JOB.Status_Sampling, catSampling: r.Catatan_Sampling || '',
    stTitik: titikTampil_(r.Status_Titik_Lapangan, harga),
    // 2. registrasi
    tglReg: isoTgl_(r.Tgl_Registrasi_Sampel), stReg: r.Status_Registrasi || STATUS_AWAL_JOB.Status_Registrasi, checklist: r.Checklist_Kelengkapan || '',
    wo: wo, kodeSampel: r.Kode_Sampel_Lab || '', linkSampling: blind ? '' : r.Link_Dokumen_Sampling || '', catReg: r.Catatan_Registrasi || '', targetLhu: isoTgl_(r.Target_LHU_Final),
    // 3. lab
    tglMasukLab: isoTgl_(r.Tgl_Masuk_Lab), targetLab: isoTgl_(r.Target_Selesai_Lab), stLab: r.Status_Lab || STATUS_AWAL_JOB.Status_Lab, linkLhus: r.Link_LHUS || '',
    catLab: r.Catatan_Lab || '', subkon: r.Info_Subkon_Lab || 'Internal Penuh',
    // 4. reporting
    stRep: r.Status_Reporting || STATUS_AWAL_JOB.Status_Reporting, linkDraft: r.Link_Draft_LHU || '', linkFinal: r.Link_LHU_Final || '', catRep: r.Catatan_Reporting || '',
    // berkas yang memuat nama klien tidak dikirim ke layar blind (Lab/Analis)
    linkFpps: blind ? '' : r.Link_FPPS || '', linkScope: blind ? '' : r.Link_QL_Tanpa_Nominal || qi.Link_QL_Tanpa_Nominal || '', folder: blind ? '' : r.Folder_Job_ID || '',
    // 5. finance
    invoice: r.Nomor_Invoice || '', stBayar: (T.v4 && (T.bayar['*'] || T.bayar[r.Job_ID]) ? statusTermin_(T.rows, byr, totalQL_(qi)) : r.Status_Bayar) || STATUS_AWAL_JOB.Status_Bayar, linkInvoice: harga ? r.Link_Invoice || '' : '', ekspedisi: r.Info_Ekspedisi || '',
    linkResi: r.Link_Bukti_Ekspedisi || '', catFin: bersih(r.Catatan_Finance || ''), skemaTermin: bersih(skema),
    termin: harga ? objTermin_(T, byr, jobs.length > 1 ? bayarGabung_(T, jobs) : null) : null, jatuhTempo: tempoTermin_(T.rows, byr), lhuQL: blind ? null : lhuBersama_(T, r, jobs),
    riwayat: riwayatLayar_(r, blind, harga), diperbarui: r.Last_Updated || '', oleh: r.Updated_By || ''
  };
}
/** Nominal rupiah tidak ikut terkirim ke peran tanpa akses harga. */
function tanpaRupiah_(s) { return String(s || '').replace(/Rp\.?\s?\d[\d.,]*/gi, 'Rp •••'); }
var TITIK_DISESUAIKAN = 'Sudah Disesuaikan di QL';
function titikTampil_(s, harga) { s = teks_(s) || 'Sesuai QL Awal'; return harga ? s : s.indexOf(TITIK_DISESUAIKAN) === 0 ? TITIK_DISESUAIKAN : tanpaRupiah_(s); }
/** Buang kolom kosong agar respons ringkas (klien memperlakukan yang hilang sebagai ''). */
function ringkasObj_(o) { Object.keys(o).forEach(function (k) { if (o[k] === '' || o[k] === null || o[k] === undefined) delete o[k]; }); return o; }

/** Nomor urut WO/LHU berikutnya: melanjutkan nomor terbesar pada tahun kalender yang sama, jadi tiap Januari mulai lagi dari 001. */
function urutWoBaru_(jobs, tpl, thn) {
  var pola = teks_(tpl).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\{NO\\}', '(\\d+)').replace(/\\\{[A-Z]+\\\}/g, '.+?'), re = new RegExp('^\\s*' + pola + '\\s*$', 'i'), maks = 0, n = 0;
  jobs.forEach(function (j) {
    var wo = teks_(j.Nomor_WO_LHU); if (!wo) return;
    var y = wo.match(/(?:^|\D)(20\d{2})(?!\d)/g), th = y ? +y[y.length - 1].slice(-4) : (tglObj_(j.Tgl_Registrasi_Sampel) || tglObj_(j.Tanggal_Won) || new Date(0)).getFullYear();
    if (th !== thn) return;
    n++; var m = wo.match(re); if (m) maks = Math.max(maks, +m[1]);
  });
  return (maks || n) + 1;
}
function petaJobQL_() { var m = {}; DB.all('Job_Tracking').forEach(function (j) { var id = teks_(j.QL_ID); if (id && j.Job_ID) (m[id] = m[id] || []).push(j); }); return m; }
aksi('tracking.list', { cache: true, fn: function (ctx) {
  if (jobHilang_() > 0) { kunci_(function () { return sinkronSemuaJob_(); }); }
  var u = ctx.user, blind = modeBlind_(u), harga = bolehLihatHarga_(u) && !blind, kontak = {}, ql = {};
  if (!blind) DB.all('Customers').forEach(function (c) { var k = kunciPT_(c.Company_Name); if (k && !kontak[k]) kontak[k] = { kota: c.City || '', site: c.Alamat_Site || '', cp: c.Contact_Person_1 || '', hp: c.Phone_1 || '' }; });
  DB.all('Quotations').forEach(function (q) { if (q.QL_ID) ql[teks_(q.QL_ID)] = q; });
  var jobQL = petaJobQL_(), T = {}, termin = function (r) {
    var id = teks_(r.QL_ID), q = ql[id]; if (!q) return bacaTermin_(null, [r]);
    return T[id] = T[id] || bacaTermin_(q, jobQL[id]);
  };
  var matriks = pengaturan_('SAMPLE_MATRIX_CODES', 'UA:Udara Ambien,AL:Air Limbah').split(',').map(function (s) {
    var p = String(s).split(':'), kode = teks_(p[0]).toUpperCase(); return kode ? { kode: kode, label: teks_(p[1] || p[0]) } : null; }).filter(Boolean);
  var sendiri = salesSaja_(u);
  var jobs = DB.all('Job_Tracking').filter(function (r) { return !!r.Job_ID && (!sendiri || milikSales_(u, r)); })
    .map(function (r) { return ringkasObj_(objJob_(r, { blind: blind, harga: harga, kontak: kontak, ql: ql, jobQL: jobQL, termin: termin })); }).reverse();
  var tpl = pengaturan_('WO_FORMAT_TEMPLATE', '{NO}/EKA-LHU/{BULAN}/{TAHUN}'), now = new Date();
  return {
    jobs: jobs, matriks: matriks, woTemplate: tpl,
    saranWo: tpl.replace('{NO}', (function (x) { return x.length < 3 ? ('00' + x).slice(-3) : x; })(String(urutWoBaru_(DB.all('Job_Tracking'), tpl, now.getFullYear())))).replace('{BULAN}', BULAN_ROMAWI[now.getMonth()]).replace('{TAHUN}', String(now.getFullYear())).replace('{CABANG}', 'EKA'),
    sla: +pengaturan_('SLA_LHU_DAYS', '10') || 10, hMinus: +pengaturan_('DRAFT_LHU_H_MINUS', '2') || 2,
    hak: { blind: blind, harga: harga, termin: 1, lingkup: 1, tahap: Object.keys(TAHAP_JOB).filter(function (t) { return bolehTahap_(u, t); }), backdate: bolehBackdate_(u), batch: !blind && (bolehSalahSatuTahap_(u) || punyaPeran_(u, PERAN.SALES_MENU)) }
  };
} });

/* ---------- Parameter & baku mutu untuk sampling, lab, dan reporting (tanpa harga) ----------
 * Parameter mengikuti isi penawaran. Baku mutu pertek dibaca dari master, supaya pembetulan setelah penawaran dikirim ikut terbaca;
 * regulasi umum memakai baku mutu saat penawaran dibuat. Lab/Analis (blind) tidak menerima nama customer, nomor pertek, atau dokumennya. */
aksi('tracking.lingkup', { fn: function (ctx, p) {
  var u = ctx.user, j = DB.get('Job_Tracking', p.id), blind = modeBlind_(u);
  if (!j) throw tolak_('Data pekerjaan tidak ditemukan.');
  if (salesSaja_(u) && !milikSales_(u, j)) throw galat_('FORBIDDEN', 'Pekerjaan ini milik sales lain.');
  var h = penawaranDariQL_(teks_(j.QL_ID)); if (!h) return { items: [] };
  var reg = {}, rel = {}, nama = {}, mat = {}, lain = 0, pt = kunciPT_(j.Nama_Perusahaan), ptQL = {};
  DB.all('Job_Tracking').forEach(function (r) { if (teks_(r.QL_ID) === teks_(j.QL_ID)) ptQL[kunciPT_(r.Nama_Perusahaan)] = 1; });
  DB.all('M_Regulasi').forEach(function (r) { reg[teks_(r.ID_Regulasi)] = r; });
  DB.all('M_Matriks').forEach(function (r) { mat[teks_(r.Kode_Matriks)] = teks_(r.Nama_Matriks); });
  DB.all('M_Parameter').forEach(function (r) { nama[teks_(r.ID_Parameter)] = teks_(r.Nama_Parameter); });
  DB.all('M_Regulasi_Parameter').forEach(function (r) { var k = teks_(r.ID_Regulasi); (rel[k] = rel[k] || {})[teks_(r.ID_Parameter)] = r; });
  var items = DB.all('Penawaran_Item').filter(function (r) { return r.ID_Draft === h.ID_Draft && r.Tipe === 'Pengujian'; }).sort(function (a, b) { return nomor_(a.Urutan) - nomor_(b.Urutan); }).map(function (r) {
    var id = teks_(r.ID_Regulasi), R = reg[id] || {}, pj = json_aman_(r.Parameter_Json, {}) || {}, khusus = !!teks_(R.Perusahaan), master = rel[id] || {}, ada = {};
    var milik = kunciPT_(R.Perusahaan); if (khusus && milik !== pt && ptQL[milik]) { lain++; return null; }   // pertek perusahaan lain dalam QL yang sama
    var params = (pj.params || []).filter(function (x) { return x.dipilih !== false; }).map(function (x) {
      var m = master[x.id], dulu = teks_(x.baku), kini = m ? teks_(m.Baku_Mutu) : ''; ada[x.id] = 1;
      return { n: x.nama || nama[x.id] || x.id, s: x.satuan || '', m: x.metode || '', w: khusus && m ? teks_(m.Waktu_Pengukuran) : x.waktu || '', bm: khusus && m ? kini : dulu || kini,
        dulu: khusus && m && dulu !== kini ? dulu || '-' : undefined, dukung: x.dukung ? 1 : undefined };
    });
    var o = { mat: mat[teks_(r.Kode_Matriks)] || teks_(r.Kode_Matriks), qty: nomor_(r.Qty), sq: teks_(r.Satuan_Qty) || 'Titik', frek: nomor_(r.Frek), sf: teks_(r.Satuan_Frek) || 'Kali', khusus: khusus, params: params,
      kurang: khusus ? Object.keys(master).filter(function (k) { return !ada[k] && teks_(master[k].Wajib) !== 'Pendukung'; }).map(function (k) { return nama[k] || k; }) : [] };
    if (!blind) { o.d = teks_(r.Deskripsi); o.lok = teks_(r.Lokasi_Titik); o.reg = teks_(R.Judul_Regulasi) || teks_(pj.regJudul); o.nomor = teks_(R.Nomor_Pertek); o.pt = teks_(R.Perusahaan); o.link = teks_(R.Link_Dokumen); o.st = teks_(R.Status_Pertek); }
    return o;
  }).filter(Boolean);
  return { items: items, lain: lain };
} });

// ---------- Simpan per tahap ----------
function slotDiminta_(p) {
  var f = p.files || {}, kos = p.kosongkan || [];
  return Object.keys(SLOT_JOB).filter(function (s) { return (f[s] && f[s].data) || kos.indexOf(s) > -1; });
}
function cekSlotJob_(ctx, j, p, tahap) {
  var peta = petaKunci_(), u = ctx.user;
  slotDiminta_(p).forEach(function (s) {
    var d = SLOT_JOB[s];
    if (d.tahap !== '*' && d.tahap !== tahap && d.tahapLain !== tahap) throw tolak_('Dokumen ' + d.label + ' hanya bisa diunggah dari tahap ' + TAHAP_JOB[d.tahap].label + '.');
    var k = s === 'JOB_SCOPE' ? 'QL:' + j.QL_ID + ':DOC_SCOPE' : 'JOB:' + j.Job_ID + ':' + s;
    var kj = 'JOB:' + j.Job_ID + ':' + s;
    var e = peta[k] || peta[kj];
    if (teks_(j[d.kolom]) && !((e && e.status === 'APPROVED') || approverDok_(u)))
      throw galat_('LOCKED', '🔒 File ' + d.label + ' sudah terkunci. Klik "Minta Izin Ganti File" ke SPV/Manajer terlebih dahulu.');
  });
}

/** Berkas milik tiap termin (invoice, bukti ekspedisi, bukti pembayaran): terkunci setelah diunggah seperti dokumen lain (izin 1x atau approver). url/rv = nama isiannya di data termin. */
var BERKAS_TERMIN = [
  { slot: 'JOB_INVOICE', url: 'url', rv: 'rv', files: 'filesTermin', kos: 'kosongkan', alasan: 'alasanFile', label: 'invoice', awalan: '05_INVOICE' },
  { slot: 'JOB_RESI', url: 'ru', rv: 'rr', files: 'filesResi', kos: 'kosongkanResi', alasan: 'alasanResi', label: 'bukti ekspedisi', awalan: '06_EKSPEDISI' },
  { slot: 'JOB_BAYAR', url: 'ub', rv: 'rb', files: 'filesBayar', kos: 'kosongkanBayar', alasan: 'alasanBayar', label: 'bukti pembayaran', awalan: '07_BUKTI_BAYAR' }
];
function kunciTermin_(j, d, id) { return 'JOB:' + j.Job_ID + ':' + d.slot + '#' + String(id).toUpperCase(); }
function berkasTerminAda_(p, d) { var f = p.termin && p[d.files] || {}; return Object.keys(f).filter(function (id) { return f[id] && f[id].data; }); }
function cekFileTermin_(j, p, u) {
  var q = DB.get('Quotations', j.QL_ID), T = bacaTermin_(q, q ? undefined : [j]), b = bayarJob_(T, j).t || {}, peta = petaKunci_();
  BERKAS_TERMIN.forEach(function (d) {
    berkasTerminAda_(p, d).concat((p.termin && p.termin[d.kos]) || []).forEach(function (id) {
      if (!/^t\d+$/.test(id)) throw tolak_('Termin tidak dikenal.');
      var e = peta[kunciTermin_(j, d, id)] || (d.slot === 'JOB_INVOICE' ? peta['JOB:' + j.Job_ID + ':JOB_INVOICE'] : null);
      if (b[id] && b[id][d.url] && !((e && e.status === 'APPROVED') || approverDok_(u))) throw galat_('LOCKED', '🔒 File ' + d.label + ' termin ini sudah terkunci. Klik "Minta izin ganti" ke SPV/Manajer terlebih dahulu.');
    });
  });
}

aksi('tracking.simpan', { tulis: true,
  pra: function (ctx, p) {
    var tahap = String(p.stage || '').toUpperCase(), u = ctx.user, out = { urlBaru: [], url: {} };
    if (!TAHAP_JOB[tahap]) throw tolak_('Tahap tidak dikenal.');
    if (!bolehTahap_(u, tahap)) throw galat_('FORBIDDEN', 'Akses Ditolak: Tahap ' + TAHAP_JOB[tahap].label + ' hanya dapat diisi oleh ' + TAHAP_JOB[tahap].tim + ' atau Admin.');
    var j = DB.get('Job_Tracking', p.jobId); if (!j) throw tolak_('Data pekerjaan tidak ditemukan.');
    cekSlotJob_(ctx, j, p, tahap);
    if (tahap === 'FINANCE') cekFileTermin_(j, p, u);
    var adaT = tahap === 'FINANCE' && BERKAS_TERMIN.some(function (d) { return berkasTerminAda_(p, d).length; });
    var files = p.files || {}, ada = Object.keys(files).filter(function (s) { return SLOT_JOB[s] && files[s] && files[s].data; });
    var woBaru = (p.wo !== undefined && teks_(p.wo) !== '') ? teks_(p.wo) : teks_(j.Nomor_WO_LHU);
    var perluFolder = ada.length || adaT || (woBaru !== teks_(j.Nomor_WO_LHU) && j.Folder_Job_ID);
    if (!perluFolder) return out;
    var folder = folderJob_(j, woBaru); out.folder = folder.getId();
    var R = json_aman_(j.Riwayat_Berkas_Json, {}) || {}, rev = function (d, kini) { return revBerikut_(versiBerkas_(d, kini)); };
    ada.forEach(function (s) { var r = simpanBerkas_(folder, files[s], namaBerkasTahap_(SLOT_JOB[s].awalan, files[s], rev(R[s], j[SLOT_JOB[s].kolom])).replace(/\.[A-Za-z0-9]{1,5}$/, '')); out.url[s] = r.url; out.urlBaru.push(r.url); });
    out.urlTermin = {}; var qT = adaT && DB.get('Quotations', j.QL_ID), TT = adaT ? bacaTermin_(qT, qT ? undefined : [j]) : null, byr = adaT ? bayarJob_(TT, j).t || {} : {};
    var namaT = {}; if (adaT) TT.rows.concat((p.termin && p.termin.rows) || []).forEach(function (x) { if (x.id) namaT[x.id] = teks_(x.nama); });
    if (adaT) BERKAS_TERMIN.forEach(function (d) {
      var ft = p[d.files], url = out.urlTermin[d.slot] = {};
      berkasTerminAda_(p, d).forEach(function (id) { var x = byr[id] || {}, r = simpanBerkas_(folder, ft[id], namaBerkasTahap_(d.awalan, ft[id], rev(x[d.rv], x[d.url]), namaT[id]).replace(/\.[A-Za-z0-9]{1,5}$/, '')); url[id] = r.url; out.urlBaru.push(r.url); });
    });
    return out;
  },
  fn: function (ctx, p) {
    var u = ctx.user, tahap = String(p.stage || '').toUpperCase(), j = DB.get('Job_Tracking', p.jobId);
    if (!j) throw tolak_('Data pekerjaan tidak ditemukan.');
    cekSlotJob_(ctx, j, p, tahap);
    if (tahap === 'FINANCE') cekFileTermin_(j, p, u);
    var pr = p._pra || { url: {} }, kos = p.kosongkan || [], patch = {}, peta = petaKunci_(), petaUbah = false, ql = teks_(j.QL_ID), jejak = [];
    if (p.stTitik !== undefined && teks_(p.stTitik) === titikTampil_(j.Status_Titik_Lapangan, bolehLihatHarga_(u))) p.stTitik = teks_(j.Status_Titik_Lapangan) || 'Sesuai QL Awal';   // tidak diubah: tulisan aslinya dipertahankan
    var v = function (k, def) { return p[k] === undefined ? def : teks_(p[k]); };
    if (tahap === 'SAMPLING') {
      patch.Tgl_Rencana_Sampling = v('tglRencana', ''); patch.Tgl_Selesai_Rencana = v('tglSelesaiRencana', '') || patch.Tgl_Rencana_Sampling;
      patch.Tgl_Realisasi_Sampling = v('tglRealisasi', ''); patch.Petugas_Sampling = v('petugas', '');
      patch.Status_Sampling = v('stSampling', '') || 'Terjadwal'; patch.Catatan_Sampling = v('catSampling', '');
      if (p.stTitik !== undefined) { patch.Status_Titik_Lapangan = v('stTitik') || 'Sesuai QL Awal'; sinkronBasKeQL_(ql, patch.Status_Titik_Lapangan, patch.Catatan_Sampling); }
    } else if (tahap === 'REGISTRASI') {
      patch.Tgl_Registrasi_Sampel = v('tglReg', ''); patch.Status_Registrasi = v('stReg', '') || 'Lengkap & Terverifikasi';
      patch.Checklist_Kelengkapan = v('checklist', ''); patch.Nomor_WO_LHU = v('wo', ''); patch.Kode_Sampel_Lab = v('kodeSampel', ''); patch.Catatan_Registrasi = v('catReg', '');
      if (teks_(p.stTitik)) { patch.Status_Titik_Lapangan = teks_(p.stTitik); sinkronBasKeQL_(ql, patch.Status_Titik_Lapangan, patch.Catatan_Registrasi); }
      var target = v('targetLhu', '') || isoTgl_(j.Target_LHU_Final);
      if (!target && patch.Tgl_Registrasi_Sampel) { var d0 = tglObj_(patch.Tgl_Registrasi_Sampel); if (d0) { d0.setDate(d0.getDate() + (+pengaturan_('SLA_LHU_DAYS', '10') || 10)); target = fmtTgl_(d0); } }
      if (target) patch.Target_LHU_Final = target;
      if (patch.Kode_Sampel_Lab && (!teks_(j.Status_Lab) || j.Status_Lab === 'Menunggu Kodefikasi')) patch.Status_Lab = 'Antrian Analisa';
    } else if (tahap === 'LAB') {
      patch.Tgl_Masuk_Lab = v('tglMasukLab', ''); patch.Target_Selesai_Lab = v('targetLab', ''); patch.Status_Lab = v('stLab', '') || 'Sedang Dianalisa';
      patch.Catatan_Lab = v('catLab', ''); if (p.subkon !== undefined) patch.Info_Subkon_Lab = v('subkon') || 'Internal Penuh';
    } else if (tahap === 'REPORTING') {
      if (teks_(p.wo)) patch.Nomor_WO_LHU = teks_(p.wo);
      patch.Status_Reporting = v('stRep', '') || 'Draft LHU'; patch.Catatan_Reporting = v('catRep', '');
      if (p.targetLhu !== undefined) patch.Target_LHU_Final = v('targetLhu', '');
    } else if (tahap === 'FINANCE') {
      patch.Info_Ekspedisi = v('ekspedisi', ''); patch.Catatan_Finance = v('catFin', '');
    }
    if (tahap === 'FINANCE' && p.termin) {
      var q = DB.get('Quotations', ql), jobs = q ? petaJobQL_()[ql] : [j], T = bacaTermin_(q, jobs);
      if (+p.termin.ver !== T.ver) gantiRencana_(T, q, jobs, { ver: p.termin.ver, rows: T.rows }, u);      // versi berbeda: tolak dengan pesan konflik
      if (p.termin.rows && gantiRencana_(T, q, jobs, p.termin, u, true)) jejak.push('susunan termin diubah');
      p.termin.semua = !q || (!!p.syncQl && jobs.length > 1);
      jejak = jejak.concat(terapkanBayar_(T, q, j, jobs, p.termin, pr.urlTermin || {}, u));
      BERKAS_TERMIN.forEach(function (d) {
        Object.keys((pr.urlTermin || {})[d.slot] || {}).concat(p.termin[d.kos] || []).forEach(function (id) {
          [kunciTermin_(j, d, id)].concat(d.slot === 'JOB_INVOICE' ? ['JOB:' + j.Job_ID + ':JOB_INVOICE'] : []).forEach(function (k) { if (peta[k]) { delete peta[k]; petaUbah = true; } });
        });
      });
      simpanTermin_(T, q, jobs);
      ['Nomor_Invoice', 'Status_Bayar', 'Skema_Tagihan_Termin', 'Rincian_Termin_Json', 'Tgl_Jatuh_Tempo_Invoice', 'Link_Invoice'].forEach(function (k) { patch[k] = j[k]; });
    } else if (tahap === 'FINANCE') {                                     // layar versi lama (belum disegarkan)
      if (json_aman_((DB.get('Quotations', ql) || {}).Termin_Json, null)) throw tolak_('Tahap Invoice sudah memakai daftar termin baru. Muat ulang halaman (tarik ke bawah atau tekan F5), lalu isi kembali.');
      patch.Nomor_Invoice = v('invoice', ''); patch.Status_Bayar = v('stBayar', '') || 'Belum Invoice';
      if (p.skemaTermin !== undefined) patch.Skema_Tagihan_Termin = v('skemaTermin', '');
      if (p.terminJson !== undefined) patch.Rincian_Termin_Json = typeof p.terminJson === 'string' ? p.terminJson : JSON.stringify(p.terminJson || {});
      if (p.jatuhTempo !== undefined) patch.Tgl_Jatuh_Tempo_Invoice = v('jatuhTempo', '');
    }
    var label = [], riw = json_aman_(j.Riwayat_Berkas_Json, {}) || {}, riwUbah = false;
    Object.keys(SLOT_JOB).forEach(function (s) {
      var d = SLOT_JOB[s], lama = j[d.kolom];
      if (!(pr.url[s] || kos.indexOf(s) > -1)) return;
      if (lama || pr.url[s]) { riw[s] = catatVersi_(riw[s], lama, pr.url[s], u, (p.alasanFile || {})[s]); riwUbah = true; }
      patch[d.kolom] = pr.url[s] || '';
      label.push(d.label + (!pr.url[s] ? ' (dikosongkan)' : lama ? ' Rev.' + riw[s][riw[s].length - 1].n : ''));
      ['JOB:' + j.Job_ID + ':' + s].concat(s === 'JOB_SCOPE' ? ['QL:' + ql + ':DOC_SCOPE'] : []).forEach(function (k) { if (peta[k]) { delete peta[k]; petaUbah = true; } });
      if (s === 'JOB_SCOPE' && ql && DB.get('Quotations', ql)) DB.update('Quotations', ql, { Link_QL_Tanpa_Nominal: patch[d.kolom] });
    });
    if (riwUbah) { DB.pastikanKolom('Job_Tracking', ['Riwayat_Berkas_Json']); patch.Riwayat_Berkas_Json = isiRiwayat_(riw); }
    if (petaUbah) simpanPetaKunci_(peta);
    if (pr.folder && pr.folder !== j.Folder_Job_ID) patch.Folder_Job_ID = pr.folder;
    patch.Last_Updated = sekarang_(); patch.Updated_By = u.nama + ' (' + u.role + ')';
    DB.update('Job_Tracking', j.Job_ID, patch);
    var nSinkron = tahap === 'FINANCE' && p.syncQl ? sinkronFinanceSeQL_(j, patch) : 0;
    catat_(u.email, 'Update Job Tracking [' + tahap + ']: ' + j.Nomor_QL + (label.length ? ' (' + label.join(', ') + ')' : '') + (jejak.length ? ' [' + jejak.join('; ') + ']' : '') + (nSinkron ? ' + sinkron Finance ke ' + nSinkron + ' pekerjaan lain dalam QL' : ''));
    return { pesan: 'Progres tahap ' + TAHAP_JOB[tahap].label + ' tersimpan.' + (nSinkron ? ' Tahap 5 ikut diterapkan ke ' + nSinkron + ' pekerjaan lain dalam QL yang sama.' : '') + (label.length ? ' Dokumen terkunci otomatis.' : ''), sinkron: nSinkron };
  } });

/** Pekerjaan lain dalam 1 QL/PO yang sama (multi-perusahaan / multi-cerobong / batch): cocok QL_ID atau Nomor_QL. */
function saudaraQL_(j) {
  var qid = teks_(j.QL_ID).toUpperCase(), nql = teks_(j.Nomor_QL).toUpperCase();
  if (!qid && !nql) return [];
  return DB.all('Job_Tracking').filter(function (r) {
    if (!r.Job_ID || teks_(r.Job_ID) === teks_(j.Job_ID)) return false;
    var a = teks_(r.QL_ID).toUpperCase(), b = teks_(r.Nomor_QL).toUpperCase();
    return (qid && a === qid) || (nql && b === nql);
  });
}

/**
 * Port v3.8.0 CRM lama (syncAllInSameQl): terapkan Tahap 5 Finance (status bayar, nomor invoice, termin,
 * jatuh tempo, catatan, file invoice) ke seluruh pekerjaan dalam QL yang sama. Tahap 1–4 tiap site tidak disentuh.
 * Info ekspedisi & file resi hanya ikut bila diisi/diganti pada simpanan ini.
 */
function sinkronFinanceSeQL_(j, patch) {
  var kolom = ['Nomor_Invoice', 'Status_Bayar', 'Catatan_Finance', 'Skema_Tagihan_Termin', 'Rincian_Termin_Json', 'Tgl_Jatuh_Tempo_Invoice', 'Link_Invoice', 'Link_Bukti_Ekspedisi'];
  var dasar = {};
  kolom.forEach(function (k) { if (patch[k] !== undefined) dasar[k] = patch[k]; });
  if (teks_(patch.Info_Ekspedisi)) dasar.Info_Ekspedisi = patch.Info_Ekspedisi;
  var sib = saudaraQL_(j);
  sib.forEach(function (r) {
    var o = {}; Object.keys(dasar).forEach(function (k) { o[k] = dasar[k]; });
    o.Last_Updated = patch.Last_Updated; o.Updated_By = patch.Updated_By + ' • sinkron QL';
    DB.update('Job_Tracking', r.Job_ID, o);
  });
  return sib.length;
}

/** Batch pekerjaan baru untuk QL kontrak berkala / pengiriman sampel bertahap. */
aksi('tracking.batch', { tulis: true, fn: function (ctx, p) {
  var u = ctx.user;
  if (modeBlind_(u) || !(bolehSalahSatuTahap_(u) || punyaPeran_(u, PERAN.SALES_MENU))) throw galat_('FORBIDDEN', 'Peran Anda tidak dapat menambah batch pekerjaan.');
  var q = DB.get('Quotations', p.qlId); if (!q) throw tolak_('Data QL induk tidak ditemukan.');
  if (salesSaja_(u) && !milikSales_(u, q)) throw galat_('FORBIDDEN', 'Akses Ditolak: QL ini milik sales lain.');
  var n = DB.all('Job_Tracking').filter(function (j) { return teks_(j.QL_ID) === teks_(p.qlId); }).length + 1;
  var label = teks_(p.label) || 'Batch ' + n, id = 'JOB-' + teks_(p.qlId).replace(/^QL-/, '') + '-B' + n + '-' + String(Date.now()).slice(-3);
  var pc = uraiPerusahaan_(q.Nama_Perusahaan, q.Nama_Konsultan);
  var T = json_aman_(q.Termin_Json, null);
  if (T && T.bayar && T.bayar['*']) { T.bayar[id] = { t: {} }; T.ver++; DB.update('Quotations', q.QL_ID, { Termin_Json: isiTermin_(T) }); }   // batch baru ditagih sendiri
  DB.insert('Job_Tracking', [barisJobBaru_(id, q, { Nomor_QL: q.Nomor_QL + ' [' + label + ']', Tanggal_Won: sekarang_(), Catatan_Sampling: '[' + label + ']',
    Nama_Konsultan: pc.konsultan || '', Unit_Cerobong: pc.stack || '', Updated_By: u.nama + ' (' + u.role + ')' })]);
  catat_(u.email, 'Buat Batch Pekerjaan Baru: ' + q.Nomor_QL + ' [' + label + '] (' + q.Nama_Perusahaan + ')');
  return { pesan: 'Batch "' + q.Nomor_QL + ' [' + label + ']" masuk antrean Tracking.', id: id };
} });

// ---------- Input pekerjaan lampau (backdate) ----------
aksi('tracking.backdate', { tulis: true,
  pra: function (ctx, p) {
    if (!bolehBackdate_(ctx.user)) throw galat_('FORBIDDEN', 'Akses Ditolak: Anda tidak memiliki otoritas untuk menginput pekerjaan lampau.');
    var out = { urlBaru: [] }, f = p.files || {};
    if (!(f.QL && f.QL.data) && !(f.PO && f.PO.data)) return out;
    var nama = uraiPerusahaan_(p.company, p.konsultan).company || normalNamaPT_(p.company), thn = (tglObj_(p.tglQl) || new Date()).getFullYear();
    var folder = folderQL_(nama, thn); out.folder = folder.getId();
    if (f.QL && f.QL.data) { out.ql = simpanBerkas_(folder, f.QL, 'QL_LAMPAU_' + teks_(f.QL.nama || 'QL').replace(/\.[A-Za-z0-9]{1,5}$/, '')).url; out.urlBaru.push(out.ql); }
    if (f.PO && f.PO.data) { out.po = simpanBerkas_(folder, f.PO, 'PO_LAMPAU_' + teks_(f.PO.nama || 'PO').replace(/\.[A-Za-z0-9]{1,5}$/, '')).url; out.urlBaru.push(out.po); }
    return out;
  },
  fn: function (ctx, p) {
    var u = ctx.user, pr = p._pra || {}, raw = teks_(p.company);
    if (!raw) throw tolak_('Nama Perusahaan wajib diisi.');
    var tglQ = tglObj_(p.tglQl); if (!tglQ) throw tolak_('Tanggal Penawaran (QL) lampau wajib dipilih dengan benar.');
    var sales = teks_(p.salesName); if (!sales) throw tolak_('Nama Sales pemilik proyek wajib dipilih (agar omset masuk ke Sales asli).');
    var cab = ['PST', 'DPK', 'SMG', 'MKS'].indexOf(teks_(p.cabangCode).toUpperCase()) > -1 ? teks_(p.cabangCode).toUpperCase() : 'PST';
    var cabNama = { PST: 'Pusat', DPK: 'Depok', SMG: 'Semarang', MKS: 'Makassar' }[cab], kat = kodeKategori_(p.kategori || '01');
    var st = teks_(p.statusQl) === 'Lost' ? 'Lost' : teks_(p.statusQl) === 'Terkirim' ? 'Terkirim' : 'Won';
    var dpp = angka_(p.nilaiDpp); if (dpp <= 0) throw tolak_('Nilai DPP Penawaran wajib diisi lebih dari Rp 0.');
    var ppn = teks_(p.statusPpn) || 'Belum Termasuk PPN 11%', total = totalPlusPpn_(dpp, ppn);
    var nomor = teks_(p.nomorQlManual);
    if (String(p.nomorQlMode || 'MANUAL').toUpperCase() === 'MANUAL') { if (!nomor) throw tolak_('Nomor QL Arsip wajib diisi pada mode Manual (atau pilih Auto-Generate Bulan Lampau).'); }
    else nomor = nomorQLBaru_(kat, cab, tglQ);
    var dup = DB.find('Quotations', function (r) { return teks_(r.Nomor_QL).toUpperCase() === nomor.toUpperCase(); });
    if (dup) throw galat_('DUPLIKAT', '⚠️ Duplikat Ditolak: Nomor QL "' + nomor + '" sudah ada untuk "' + (dup.Nama_Perusahaan || '-') + '" (Sales: ' + (dup.Sales_Name || '-') + ').');
    var tsQ = fmtTgl_(tglQ) + ' 09:00:00', bb = /^\d{4}-\d{2}$/.test(teks_(p.bulanBuku)) ? teks_(p.bulanBuku) : bulanBuku_(tglQ);
    var tglW = st === 'Won' ? (tglObj_(p.tglWon) || tglQ) : null, tsW = tglW ? fmtTgl_(tglW) + ' 10:00:00' : '';
    var pc = uraiPerusahaan_(raw, p.konsultan), kons = pc.konsultan || '', tampil = pc.displayFull || normalNamaPT_(raw), bersih = pc.company || normalNamaPT_(raw);
    var sub = teks_(p.subText) ? uraiMultiLokasi_(p.subText, p.siklus, p.rincianUji, kons, kat)
      : [{ company: bersih, stack: pc.stack || teks_(p.unitCerobong), konsultan: kons, layanan: teks_(p.rincianUji) || KATEGORI[kat], siklusCode: metaSiklus_(p.siklus, kat).code, siklusLabel: metaSiklus_(p.siklus, kat).label }];
    // tautkan ke customer/lead yang sudah ada
    var idEnt = teks_(p.customerId), kunci = kunciPT_(bersih);
    if (!idEnt) { var c = DB.find('Customers', function (r) { return kunciPT_(r.Company_Name) === kunci; }); if (c) idEnt = c.ID; }
    if (!idEnt) { var l = DB.find('Leads', function (r) { return kunciPT_(r.Company_Name) === kunci; }); if (l) idEnt = l.ID; }
    if (!idEnt) {
      idEnt = 'LD-HIST-' + Date.now();
      DB.insert('Leads', [{ ID: idEnt, Date: tsQ, Company_Name: tampil, Industry: teks_(p.industry), Contact_Person: teks_(p.cpName), Email: teks_(p.cpEmail), Phone: teks_(p.cpPhone),
        City: teks_(p.city), Source: 'Data Historis / Lampau', Needs: teks_(p.rincianUji) || KATEGORI[kat], Status: st === 'Won' ? 'Won' : st === 'Lost' ? 'Lost' : 'Negotiation',
        Last_FollowUp: tsQ, Notes: '[Input Lampau oleh ' + u.nama + '] Ref: ' + nomor + ' (' + bb + ')', Sales_Name: sales, Cabang: cabNama, Date_Won: tsW }]);
    }
    var qlId = 'QL-HIST-' + Date.now() + '-' + (Math.floor(Math.random() * 900) + 100), skema = teks_(p.skemaBayar) || '100% Setelah Selesai';
    var q = { QL_ID: qlId, Timestamp: tsQ, Nomor_QL: nomor, Lead_Cust_ID: idEnt, Nama_Perusahaan: tampil, Kategori_Layanan: kat, Kode_Cabang: cab, Sales_Name: sales,
      Nilai_DPP: dpp, Status_PPN: ppn, Nilai_Total: total, Revisi_Ke: 0, Status_QL: st, Alasan_Lost: st === 'Lost' ? (teks_(p.alasanLost) || 'Harga / Kompetitor (Data Lampau)') : '',
      Link_PDF: teks_(p.linkPdfQl) || pr.ql || '', Folder_ID: pr.folder || '', Bulan_Tutup_Buku: bb, Link_PO: st === 'Won' ? (teks_(p.linkPo) || pr.po || '') : '',
      FollowUp_Count: 1, Catatan_FollowUp: '[Input Lampau oleh ' + u.nama + ' pada ' + tglIndo_() + ']' + (teks_(p.catatan) ? ' ' + teks_(p.catatan) : ''), Tanggal_Won: tsW,
      Skema_Kontrak_Bayar: st === 'Won' ? skema : '', Nilai_DPP_Awal: dpp, Nama_Konsultan: kons, Rincian_Lokasi_Perusahaan: ringkasLokasi_(sub), Sub_Companies_Json: JSON.stringify(sub) };
    DB.insert('Quotations', [q]);
    var nJob = 0;
    if (st === 'Won') {
      sinkronWonKeCustomer_(q);
      tandaiHistoris_(nomor, fmtTgl_(tglW));
      // lengkapi kontak customer baru bila diisi
      var cust = DB.find('Customers', function (r) { return kunciPT_(r.Company_Name) === kunci; });
      if (cust) {
        var cp = {}; if (!cust.Contact_Person_1 && teks_(p.cpName)) cp.Contact_Person_1 = teks_(p.cpName); if (!cust.Phone_1 && teks_(p.cpPhone)) cp.Phone_1 = teks_(p.cpPhone);
        if (!cust.Email_1 && teks_(p.cpEmail)) cp.Email_1 = teks_(p.cpEmail); if (!cust.City && teks_(p.city)) cp.City = teks_(p.city); if (!cust.Industry && teks_(p.industry)) cp.Industry = teks_(p.industry);
        if (Object.keys(cp).length) DB.update('Customers', cust.ID, cp);
      }
      nJob = jobBackdate_(q, sub, p, u, bb, fmtTgl_(tglW));
    }
    catat_(u.email, 'Input Pekerjaan Lampau [' + bb + ']: ' + nomor + ' - ' + tampil + ' (' + st + ', Sales: ' + sales + ', DPP: ' + dpp + ')');
    return { pesan: '✅ Pekerjaan lampau ' + nomor + ' (' + bb + ') untuk ' + tampil + ' tersimpan atas nama Sales ' + sales + '.' + (nJob ? ' ' + nJob + ' baris tracking dibuat.' : ''),
      nomor: nomor, bulanBuku: bb, status: st };
  } });

/** Layanan dari input lampau: bila sudah ada uji lebih baru → baris ini Historis; uji aktif yang lebih tua → Historis. */
function tandaiHistoris_(nomor, tglIso) {
  var baru = DB.all('Layanan_Customer').filter(function (l) { return teks_(l.Nomor_QL_Asal) === nomor; });
  baru.forEach(function (b) {
    var lebihBaru = false;
    DB.all('Layanan_Customer').forEach(function (l) {
      if (l === b || teks_(l.Nomor_QL_Asal) === nomor) return;
      var sama = (b.Customer_ID && teks_(l.Customer_ID) === teks_(b.Customer_ID)) || teks_(l.Nama_Perusahaan).toLowerCase() === teks_(b.Nama_Perusahaan).toLowerCase();
      if (!sama) return;
      if (teks_(b.Unit_Cerobong) && teks_(l.Unit_Cerobong) && teks_(l.Unit_Cerobong).toLowerCase() !== teks_(b.Unit_Cerobong).toLowerCase()) return;
      var t = isoTgl_(l.Tgl_Uji_Terakhir);
      if (t && t > tglIso) lebihBaru = true;
      else if (t && t < tglIso && teks_(l.Status).toLowerCase() === 'aktif') DB.update('Layanan_Customer', l.Order_ID, { Status: 'Terbarui (Historis)' });
    });
    if (lebihBaru) DB.update('Layanan_Customer', b.Order_ID, { Status: 'Terbarui (Historis)' });
  });
}

function jobBackdate_(q, sub, p, u, bb, tglIso) {
  var mode = String(p.jobStageMode || 'ARSIP_LUNAS').toUpperCase(), skema = q.Skema_Kontrak_Bayar || '100% Setelah Selesai';
  var s = { Status_Sampling: 'Selesai Sampling', Status_Registrasi: 'Lengkap & Terverifikasi', Status_Lab: 'LHUS Terbit', Status_Reporting: 'LHU Final (Sudah TTD)', Status_Bayar: 'Lunas (Paid)' };
  if (mode === 'LHU_SELESAI_INVOICE_TERKIRIM') s.Status_Bayar = 'Invoice Terkirim';
  else if (mode === 'LHU_SELESAI_BELUM_TAGIH') s.Status_Bayar = /back-to-back/i.test(skema) ? 'Menunggu Customer Dibayar oleh User (Back-to-Back)' : 'Belum Invoice';
  else if (mode === 'MASIH_PROSES_LAB') s = { Status_Sampling: 'Menunggu Jadwal', Status_Registrasi: 'Menunggu Sampel', Status_Lab: 'Menunggu Kodefikasi', Status_Reporting: 'Menunggu LHUS', Status_Bayar: 'Belum Invoice' };
  var selesai = mode !== 'MASIH_PROSES_LAB', tgl = selesai ? tglIso : '', cat = 'Input Data Lampau (' + bb + ') oleh ' + u.nama;
  var item = sub.length > 1 ? sub : [{ company: q.Nama_Perusahaan, stack: sub[0] && sub[0].stack, konsultan: q.Nama_Konsultan, siklusLabel: sub[0] && sub[0].siklusLabel }];
  var dasar = 'JOB-' + String(q.QL_ID).replace(/^QL-/, '');
  var baris = item.map(function (it, i) {
    var pi = uraiPerusahaan_(it.company || q.Nama_Perusahaan, it.konsultan || q.Nama_Konsultan);
    var o = barisJobBaru_(item.length > 1 ? dasar + '-S' + (i + 1) : dasar, q, { Nama_Perusahaan: pi.displayFull || q.Nama_Perusahaan, Tanggal_Won: q.Tanggal_Won,
      Tgl_Rencana_Sampling: tgl, Tgl_Realisasi_Sampling: tgl, Catatan_Sampling: cat, Tgl_Registrasi_Sampel: tgl, Checklist_Kelengkapan: selesai ? 'BA,FORM,FISIK' : '',
      Nomor_WO_LHU: teks_(p.nomorWoLhu), Tgl_Masuk_Lab: tgl, Target_Selesai_Lab: tgl, Nomor_Invoice: teks_(p.nomorInvoice),
      Catatan_Finance: s.Status_Bayar === 'Lunas (Paid)' ? 'Arsip Lunas (' + bb + ')' : cat, Updated_By: u.nama + ' (Backdate)', Tgl_Selesai_Rencana: tgl, Target_LHU_Final: tgl,
      Nama_Konsultan: pi.konsultan || '', Unit_Cerobong: it.stack || pi.stack || '', Siklus_Regulasi: it.siklusLabel || '' });
    Object.keys(s).forEach(function (k) { o[k] = s[k]; });
    return o;
  });
  DB.insert('Job_Tracking', baris);
  return baris.length;
}
