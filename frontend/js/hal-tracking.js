/* TRACKING 5 TAHAP LAB & PLANNER SAMPLING — tabel stepper, kalender planner, modal per tahap (8 slot dokumen terkunci), batch & input lampau. */
var ST_SAMPLING = [['Menunggu Jadwal', 'Menunggu Jadwal'], ['Terjadwal', 'Terjadwal (masuk kalender planner)'], ['Sedang Sampling', 'Sedang Sampling di Lokasi'], ['Selesai Sampling', 'Selesai Sampling Lapangan'],
  ['Sampel Diantar Klien (Drop-Off)', '📦 Sampel Diantar Klien (Drop-Off ke CS Lab)'], ['Proyek Instalasi / CEMS (Non-Sampel)', '⚙️ Proyek Instalasi / CEMS / Konsultan']];
var ST_TITIK = [['Sesuai QL Awal', '✅ Sesuai Penawaran (QL) Awal'], ['⚠️ Ada Penambahan Titik di BAS (Perlu Penyesuaian QL/Invoice)', '⚠️ Ada PENAMBAHAN titik di BAS'],
  ['⚠️ Ada Pengurangan Titik di BAS (Perlu Penyesuaian QL/Invoice)', '⚠️ Ada PENGURANGAN titik di BAS']];
var ST_REG = [['Menunggu Sampel', 'Menunggu Sampel Masuk'], ['Dokumen/Sampel Kurang Lengkap', '⚠️ Dokumen / Sampel Kurang Lengkap (Revisi)'], ['Lengkap & Terverifikasi', '✅ Lengkap & Terverifikasi (Siap Masuk Lab)']];
var ST_LAB = [['Menunggu Kodefikasi', 'Menunggu Kodefikasi'], ['Antrian Analisa', 'Antrian Analisa'], ['Sedang Dianalisa', '🧪 Sedang Dianalisa di Lab'], ['Menunggu Hasil Subkon', '⏳ Menunggu Hasil Lab Subkon'], ['LHUS Terbit', '✅ LHUS Terbit (Selesai Uji)']];
var ST_SUBKON = [['Internal Penuh', 'Internal Penuh (100% Lab Ekalab)'], ['Ada Parameter Subkon (Proses Lab Luar)', '🔄 Ada Parameter Subkon (Uji di Lab Luar)'], ['Subkon Selesai (Hasil Sudah Diterima)', '✅ Subkon Selesai (Hasil Lab Luar Diterima)']];
var ST_REP = [['Menunggu LHUS', 'Menunggu LHUS dari Lab'], ['Draft LHU', '📄 Penyusunan Draft LHU'], ['Review / Revisi', '🔍 Review Internal / Konfirmasi Klien'], ['LHU Final (Sudah TTD)', '✅ LHU Final (Sudah TTD Resmi)']];
var ST_PENANDA = [['', 'Tidak ada'], ['Carry-Over / Pekerjaan Bulan Depan', '🗓️ Carry-Over (kerja/tagih bulan depan)'], ['Menunggu Customer Dibayar oleh User (Back-to-Back)', '⏳ Menunggu customer dibayar oleh user (Back-to-Back)']];
var TAHAP = [
  { k: 'SAMPLING', n: 1, label: 'Planner & Sampling', tim: 'Tim Sampling', warna: 'biru' },
  { k: 'REGISTRASI', n: 2, label: 'Registrasi & Kode WO', tim: 'CS Lab / Reporting', warna: 'ungu' },
  { k: 'LAB', n: 3, label: 'Analisa Lab & LHUS', tim: 'Analis Lab', warna: 'kuning' },
  { k: 'REPORTING', n: 4, label: 'Draft & Final LHU', tim: 'Tim Reporting', warna: 'nila' },
  { k: 'FINANCE', n: 5, label: 'Invoice & Ekspedisi', tim: 'Tim Finance', warna: 'hijau' }
];
var SLOT_JOB = { JOB_SAMPLING: ['linkSampling', 'BA / Form Sampling'], JOB_LHUS: ['linkLhus', 'LHUS Lab'], JOB_DRAFT_LHU: ['linkDraft', 'Draft LHU'], JOB_FINAL_LHU: ['linkFinal', 'LHU Final (TTD)'],
  JOB_INVOICE: ['linkInvoice', 'Invoice'], JOB_RESI: ['linkResi', 'Bukti ekspedisi LHU / dokumen lain'], JOB_FPPS: ['linkFpps', 'FPPS'], JOB_SCOPE: ['linkScope', 'QL Approve Tanpa Nominal'] };
var CEKLIS = [['BA', 'Berita Acara Sampling (BAS)'], ['FORM', 'Form Data Lapangan'], ['FISIK', 'Fisik & Wadah Sampel Sesuai']];
var BULAN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function jb(j, k) { return j[k] === undefined || j[k] === null ? '' : j[k]; }
function basAda(s) { s = String(s || '').toLowerCase(); return !!s && s !== 'sesuai ql awal' && s.indexOf('✅') !== 0 && /tambah|kurang|perubahan|addendum|beda/.test(s); }
function targetLhuEfektif(j, sla) { return j.targetLhu || (j.tglReg ? tambahHari(sla, j.tglReg) : j.tglMasukLab ? tambahHari(sla, j.tglMasukLab) : ''); }
function planDraft(j, sla, hMin) { var t = targetLhuEfektif(j, sla); return t ? tambahHari(-Math.abs(hMin), t) : ''; }

/** Posisi alur kerja satu job (port getJobWorkflowState_ CRM v3.7). */
function alurJob(j, sla, hMin) {
  var s1 = jb(j, 'stSampling') || 'Menunggu Jadwal', s2 = jb(j, 'stReg') || 'Menunggu Sampel', s3 = jb(j, 'stLab') || 'Menunggu Kodefikasi', s4 = jb(j, 'stRep') || 'Menunggu LHUS', s5 = jb(j, 'stBayar') || 'Belum Invoice';
  var d1 = s1 === 'Selesai Sampling' || s1.indexOf('Drop-Off') > -1 || s1.indexOf('Non-Sampel') > -1, d2 = s2 === 'Lengkap & Terverifikasi', d3 = s3 === 'LHUS Terbit' || !!j.linkLhus;
  var d4 = s4 === 'LHU Final (Sudah TTD)' || !!j.linkFinal, d5 = s5 === 'Lunas (Paid)', draftJalan = s4 === 'Draft LHU' || s4 === 'Review / Revisi' || !!j.linkDraft;
  var aktif = d5 && d4 ? 6 : d4 ? 5 : (d3 || draftJalan) ? 4 : (d2 || s3 === 'Sedang Dianalisa' || s3 === 'Menunggu Hasil Subkon') ? 3 : (d1 || j.tglReg) ? 2 : 1;
  var pct = { 1: (s1 === 'Terjadwal' || s1 === 'Sedang Sampling') ? 20 : 10, 2: 35, 3: 55, 4: draftJalan ? 80 : 70, 5: s5 !== 'Belum Invoice' ? 92 : 85, 6: 100 }[aktif];
  var target = targetLhuEfektif(j, sla), draft = planDraft(j, sla, hMin), draftSelesai = draftJalan || d4;
  var hDraft = !draftSelesai && draft ? selisihHari(draft) : null, hTempo = j.jatuhTempo && !d5 ? selisihHari(j.jatuhTempo) : null;
  var o = { selesai: [d1, d2, d3, d4, d5], aktif: aktif, pct: pct, target: target, draft: draft, hDraft: hDraft, hTempo: hTempo,
    bas: basAda(j.stTitik), sla: hDraft !== null && hDraft <= 2, telat: hTempo !== null && hTempo < 0 };
  // termin yang sudah waktunya ditagih (DP sejak Won, CBD sejak sampel diregistrasi), tidak menunggu LHU
  // termin setelah LHU menunggu LHU semua lokasi yang ditagih bersama; lhuQL: [LHU terbit, jumlah lokasi]
  var L = j.lhuQL, siap = function (lhu) { return j.termin ? siapTagihTermin_(j.termin.rows, j.termin.bayar, { lab: aktif >= 3, lhu: lhu }, isoHari()) : []; };
  o.tagih = siap(L ? L[0] >= L[1] : d4);
  o.tungguLbl = d4 && L && L[0] < L[1] ? siap(true).filter(function (r) { return !o.tagih.some(function (x) { return x.id === r.id; }); }).map(function (r) { return r.nama; }).join(', ') : '';
  o.tunggu = o.tungguLbl ? L : null;
  o.jeda = !!o.tunggu && !o.tagih.length && !j.termin.rows.some(function (r) { return stTermin_(j.termin.bayar, r.id) === 'Terkirim'; });   // belum ada yang bisa dikerjakan Finance
  o.tahanLhu = j.tahanLhu && !d5 && aktif >= 4 ? j.tahanLhu : '';
  o.peringatan = o.bas || o.sla || o.telat || !!o.tahanLhu;
  if (aktif === 1) { o.tahap = 'SAMPLING'; o.judul = s1 === 'Menunggu Jadwal' ? 'Menunggu Jadwal Sampling' : s1; o.giliran = j.petugas ? 'Petugas: ' + j.petugas : 'Giliran: Tim Sampling'; o.cta = s1 === 'Menunggu Jadwal' ? 'Jadwalkan' : 'Update Sampling'; o.warna = s1 === 'Menunggu Jadwal' ? 'kuning' : 'biru'; }
  else if (aktif === 2) { o.tahap = 'REGISTRASI'; o.judul = s2.indexOf('Kurang') > -1 ? 'Dokumen/Sampel Kurang' : 'Menunggu Registrasi & WO'; o.giliran = 'Giliran: CS Lab / Reporting'; o.cta = 'Isi Kode WO'; o.warna = s2.indexOf('Kurang') > -1 ? 'merah' : 'ungu'; }
  else if (aktif === 3) { o.tahap = 'LAB'; o.judul = s3 === 'Menunggu Kodefikasi' ? 'Siap Masuk Lab' : s3; o.giliran = j.targetLab ? 'Target lab: ' + tglId(j.targetLab) : 'Giliran: Analis Lab'; o.cta = 'Update Lab'; o.warna = 'kuning'; }
  else if (aktif === 4) { o.tahap = 'REPORTING'; o.judul = s4 === 'Menunggu LHUS' ? 'LHUS Terbit • Buat Draft LHU' : s4; o.giliran = target ? 'Target final: ' + tglId(target) : 'Giliran: Tim Reporting'; o.cta = 'Proses LHU'; o.warna = 'nila'; }
  else if (aktif === 5) { o.tahap = 'FINANCE'; o.judul = s5 === 'Belum Invoice' ? 'LHU Terbit • Siap Tagih' : s5; o.giliran = 'Giliran: Tim Finance'; o.cta = 'Update Invoice'; o.warna = 'hijau';
    if (o.jeda) { o.judul = 'LHU Terbit • Menunggu Lokasi Lain'; o.giliran = 'LHU terbit ' + o.tunggu[0] + ' dari ' + o.tunggu[1] + ' lokasi'; o.cta = 'Lihat Detail'; o.warna = 'kuning'; } }
  else { o.tahap = 'FINANCE'; o.judul = 'Selesai & Lunas 100%'; o.giliran = j.invoice ? 'Inv: ' + j.invoice : 'Order tuntas'; o.cta = 'Lihat Detail'; o.warna = 'hijau'; }
  o.tagihLbl = o.tagih.map(function (r) { return r.nama + (r.jenis === 'P' ? ' ' + persenTermin_(r.nilai) : ''); }).join(', ');
  return o;
}
function stepper(a) {
  return '<div class="langkah5" aria-label="Tahap ' + Math.min(a.aktif, 5) + ' dari 5">' + TAHAP.map(function (t, i) {
    var kls = a.selesai[i] ? 'ok' : a.aktif === i + 1 ? 'kini' : ''; return '<i class="' + kls + '" title="' + esc(t.n + '. ' + t.label) + '">' + (a.selesai[i] ? '✓' : t.n) + '</i>';
  }).join('') + '</div>';
}

function namaRevisi(n) { return +n ? 'Rev.' + n : 'Versi awal'; }
/** Daftar versi berkas, terbaru di atas. */
function riwayatBerkas(daftar, kini) {
  if (!daftar || !daftar.length || (daftar.length < 2 && !daftar[0].x)) return '';
  return '<details class="riwayat"><summary>Riwayat ' + daftar.length + ' versi</summary>' + daftar.slice().reverse().map(function (x) {
    return '<div class="versi"><b>' + namaRevisi(x.n) + '</b>' + (x.u === kini ? ' <span class="lencana hijau">Dipakai</span>' : '') + ' ' + linkDok(x.u, 'Lihat') +
      '<div class="kecil redup">' + esc([x.t ? tglId(x.t, true) : '', x.o || ''].filter(Boolean).join(' · ')) + (x.a ? (x.t ? ' · ' : '') + 'Alasan: ' + esc(x.a) : '') + (x.x ? (x.t ? ' · ' : '') + 'dikosongkan ' + esc(tglId(x.xt, true) + ' oleh ' + (x.xo || '')) : '') + '</div></div>';
  }).join('') + '</details>';
}
function revKini(daftar, kini) { var x = (daftar || []).filter(function (v) { return v.u === kini; })[0]; return x && +x.n ? ' <span class="lencana biru">Rev.' + x.n + '</span>' : ''; }
/** Isian file. Bila sudah ada berkas, memilih file baru memunculkan isian alasan revisi (terisi dari alasan saat minta izin). */
function isianFile(attr, ada, izin) {
  return '<span class="unggah" data-unggah><input type="file" class="in" ' + attr + ' accept="application/pdf,image/*,.pdf,.doc,.docx,.xls,.xlsx">' +
    (ada ? '<input class="in tersembunyi" data-alasan-file maxlength="200" placeholder="Alasan revisi (wajib)" aria-label="Alasan revisi" value="' + esc((izin && izin.status === 'APPROVED' && izin.reason) || '') + '">' : '') + '</span>';
}
/* Berkas milik tiap termin: nama isian di data termin (sama dengan BERKAS_TERMIN di backend). */
var BERKAS_TERMIN = {
  JOB_INVOICE: { url: 'url', rv: 'rv', files: 'filesTermin', kos: 'kosongkan', alasan: 'alasanFile', label: 'File invoice', minta: 'Invoice' },
  JOB_RESI: { url: 'ru', rv: 'rr', files: 'filesResi', kos: 'kosongkanResi', alasan: 'alasanResi', label: 'Bukti ekspedisi', minta: 'Bukti ekspedisi' },
  JOB_BAYAR: { url: 'ub', rv: 'rb', files: 'filesBayar', kos: 'kosongkanBayar', alasan: 'alasanBayar', label: 'Bukti pembayaran', minta: 'Bukti pembayaran' }
};
/** Status tagihan untuk daftar: per termin bila sedikit, ringkasan bila banyak. '' bila belum ada yang ditagih. */
function lencanaTagihan(j) {
  if (!j.termin || !j.stBayar || j.stBayar === 'Belum Invoice') return '';
  var rows = j.termin.rows, st = rows.map(function (r) { return stTermin_(j.termin.bayar, r.id); }), lunas = st.every(function (x) { return x === 'Lunas'; });
  var teks = rows.length > 3 || st.every(function (x) { return x === 'Belum'; }) ? j.stBayar : rows.map(function (r, i) { return r.nama + ': ' + { Belum: 'belum ditagih', Terkirim: 'invoice terkirim', Lunas: 'lunas' }[st[i]]; }).join(' · ');
  return '<span class="lencana panjang ' + (lunas ? 'hijau' : 'biru') + '">💳 ' + esc(teks) + '</span>';
}
/* Parameter dan baku mutu yang harus dikerjakan dan dilaporkan, dari penawaran/pertek. Dimuat saat dibuka. */
var Lingkup = {
  pasang: function (el, j) {
    var w = $('[data-lingkup]', el); if (!w) return;
    var isi = $('.lingkup-isi', w), D = null, muat = function () {
      isi.innerHTML = '<p class="redup">Memuat…</p>';
      T('tracking.lingkup', { id: j.id }).then(function (r) { D = r; isi.innerHTML = Lingkup.html(r); }, function (e) { isi.innerHTML = '<p class="redup">' + esc(e.message || 'Gagal memuat.') + ' <button type="button" class="btn mini" data-ulang>Coba lagi</button></p>'; });
    };
    w.addEventListener('toggle', function () { if (w.open && !D) muat(); });
    w.addEventListener('click', function (e) {
      if (e.target.closest('[data-ulang]')) return muat();
      var b = e.target.closest('[data-salin]'); if (!b) return;
      var baris = [['No', 'Parameter', 'Satuan', 'Baku mutu', 'Waktu ukur', 'Metode']].concat(D.items[+b.getAttribute('data-salin')].params.filter(function (p) { return !p.dukung; }).map(function (p, i) { return [i + 1, p.n, p.s, String(p.bm || '').replace(/(\d)\s*-\s*(?=\d)/g, '$1 – '), p.w, p.m]; }));   // "6-9" dibaca Excel sebagai tanggal
      var teks = baris.map(function (r) { return r.map(function (x) { return String(x === undefined ? '' : x).replace(/[\t\r\n]+/g, ' '); }).join('\t'); }).join('\n');
      var gagal = function () { UI.toast('Browser menolak menyalin. Blok tabelnya lalu salin manual.', 'peringatan'); };
      try { navigator.clipboard.writeText(teks).then(function () { UI.toast('Tabel tersalin. Tempel di Excel.', 'ok'); }, gagal); } catch (x) { gagal(); }
    });
  },
  html: function (r) {
    if (!r.items.length) return '<p class="redup">' + (r.lain ? 'Semua pertek di penawaran ini milik perusahaan lain.' : 'Penawaran ini tidak punya rincian parameter di CRM. Pakai dokumen QL tanpa nominal.') + '</p>';
    return r.items.map(function (o, i) {
      return '<section><div class="baris lingkup-kepala"><div class="isi-penuh"><div class="tebal">' + esc(o.d || o.mat) + '</div><div class="kecil redup">' + esc([o.d ? o.mat : '', o.lok, o.qty + ' ' + o.sq + ' × ' + o.frek + ' ' + o.sf].filter(Boolean).join(' · ')) + '</div>' +
        (o.reg ? '<div class="kecil">' + esc(o.reg) + '</div>' : '') + '<div class="baris" style="margin-top:4px">' + (o.khusus ? '<span class="lencana biru">Baku mutu pertek</span>' : '') +
        (o.st === 'Menunggu' || o.st === 'Perbaiki' ? '<span class="lencana ' + Pertek.STATUS[o.st][0] + '">' + Pertek.STATUS[o.st][1] + '</span>' : '') + linkDok(o.link, 'Dokumen pertek') + '</div></div>' +
        '<button type="button" class="btn kecil" data-salin="' + i + '">Salin tabel</button></div>' +
        (o.kurang.length ? '<div class="banner kuning"><span>Ada di pertek, tetapi tidak dipesan di penawaran: <b>' + esc(o.kurang.join(', ')) + '</b></span></div>' : '') +
        '<div class="wadah-tabel"><table class="tb"><thead><tr><th>Parameter</th><th>Satuan</th><th>Baku mutu</th><th>Waktu ukur</th><th>Metode</th></tr></thead><tbody>' + o.params.map(function (p) {
          return '<tr><td>' + esc(p.n) + (p.dukung ? ' <span class="lencana">pendukung</span>' : '') + '</td><td>' + esc(p.s || '-') + '</td><td><b>' + esc(p.bm || '-') + '</b>' + (p.dulu ? '<div class="kecil redup">di penawaran: ' + esc(p.dulu) + '</div>' : '') + '</td><td>' + esc(p.w || '-') + '</td><td>' + esc(p.m || '-') + '</td></tr>';
        }).join('') + '</tbody></table></div></section>';
    }).join('') + (r.lain ? '<p class="kecil redup">' + r.lain + ' pertek lain di penawaran ini milik perusahaan lain dan tidak ditampilkan di sini.</p>' : '');
  }
};
var JobAksi = {
  data: function () { var e = Data.c[Data.kunci('tracking.list', {})]; return e ? e.d : { jobs: [], hak: {}, matriks: [] }; },
  cari: function (id) { return this.data().jobs.filter(function (j) { return j.id === id; })[0]; },
  /* slot dokumen: kosong → unggah; terisi → 🔒 kecuali izin 1x / approver */
  slot: function (j, kode, boleh) {
    var d = SLOT_JOB[kode], url = j[d[0]], riw = (j.riwayat || {})[kode], peta = petaKunciQL(), e = peta['JOB:' + j.id + ':' + kode] || (kode === 'JOB_SCOPE' ? peta['QL:' + j.qlId + ':DOC_SCOPE'] : null);
    var approver = Sesi.hak('approverDok'), terkunci = url && !approver && !(e && e.status === 'APPROVED');
    var status = !url ? '<span class="lencana">Belum ada file</span>' : terkunci ? '<span class="lencana">' + ikon('kunci') + ' Terkunci</span>' + (e && e.status === 'PENDING' ? ' <span class="lencana kuning">Menunggu izin</span>' : '')
      : '<span class="lencana hijau">' + ikon('bukaKunci') + (e && e.status === 'APPROVED' ? ' Izin ganti 1x' : ' Bisa diganti (approver)') + '</span>';
    var kanan = !boleh ? '' : terkunci ? (e && e.status === 'PENDING' ? '' : '<button type="button" class="btn kecil" data-minta="' + kode + '">Minta izin ganti</button>')
      : isianFile('data-slot="' + kode + '"', url, e) + (url ? '<label class="kecil redup"><input type="checkbox" data-kosong="' + kode + '"> kosongkan</label>' : '');
    return '<div class="slot ' + (terkunci ? 'terkunci' : '') + '" data-slot-wadah="' + kode + '"><div class="isi-penuh"><div class="tebal">' + esc(d[1]) + '</div><div class="baris" style="margin-top:4px">' + status + revKini(riw, url) + linkDok(url, 'Lihat') + '</div>' + riwayatBerkas(riw, url) + '</div>' + kanan + '</div>';
  },
  /* file invoice, bukti ekspedisi, atau bukti pembayaran milik satu termin (terkunci setelah diunggah, sama seperti slot dokumen lain) */
  berkasTermin: function (j, r, b, boleh, slot) {
    var d = BERKAS_TERMIN[slot], url = b[d.url], riw = b[d.rv], e = petaKunciQL()['JOB:' + j.id + ':' + slot + '#' + r.id.toUpperCase()], kunci = url && !Sesi.hak('approverDok') && !(e && e.status === 'APPROVED');
    return '<label>' + d.label + '</label><div class="baris">' + linkDok(url, 'Lihat') + revKini(riw, url) + (!boleh ? (url ? '' : '<span class="redup kecil">Belum ada</span>') : kunci ? '<span class="lencana">' + ikon('kunci') + ' Terkunci</span>' +
      (e && e.status === 'PENDING' ? '<span class="lencana kuning">Menunggu izin</span>' : '<button type="button" class="btn kecil" data-minta="' + slot + '#' + r.id.toUpperCase() + '">Minta izin ganti</button>')
      : isianFile('data-file-termin="' + r.id + '" data-jenis="' + slot + '"', url, e) + (url ? '<label class="cek kecil"><input type="checkbox" data-kosong-termin="' + r.id + '" data-jenis="' + slot + '"> kosongkan</label>' : '')) + '</div>' + riwayatBerkas(riw, url);
  },
  /* pekerjaan lain dalam 1 QL/PO (multi-perusahaan / multi-cerobong / batch) */
  saudaraQL: function (j) {
    var qid = String(j.qlId || '').trim().toUpperCase(), nql = String(j.nomorQl || '').trim().toUpperCase();
    return this.data().jobs.filter(function (x) {
      var a = String(x.qlId || '').trim().toUpperCase(), b = String(x.nomorQl || '').trim().toUpperCase();
      return (qid && a === qid) || (nql && b === nql);
    });
  },
  /* port v3.8.0: centang "terapkan Tahap 5 ke semua pekerjaan dalam QL ini" (Tahap 1–4 tetap per site) */
  kotakSinkronQL: function (j, boleh) {
    var sib = this.saudaraQL(j); if (sib.length < 2 || this.data().hak.blind) return '';
    // multi-perusahaan/cerobong → default dicentang; batch kontrak berkala (PT & cerobong sama) biasanya ditagih per batch → default tidak
    var multi = sib.some(function (x) { return x.company !== j.company || (x.cerobong || '') !== (j.cerobong || ''); });
    return '<div class="penuh banner" style="display:block">' +
      '<label class="cek" style="align-items:flex-start"><input type="checkbox" name="syncQl" value="1"' + (multi ? ' checked' : '') + (boleh ? '' : ' disabled') + '> <span><b>Terapkan status bayar, nomor invoice, termin &amp; file invoice ke semua ' + sib.length + ' pekerjaan dalam ' + esc(j.nomorQl || j.qlId) + ' sekaligus</b><br>' +
      '<span class="kecil">Cocok untuk 1 PO/termin konsultan (mis. DP 40% atau lunas seluruh QL). Tahap 1–4 tiap perusahaan/cerobong tetap terpisah. Hilangkan centang bila penagihan baris ini dipisah.</span></span></label>' +
      '<div class="baris" style="margin-top:6px;flex-wrap:wrap;gap:4px">' + sib.map(function (x) {
        return '<span class="lencana' + (x.id === j.id ? ' biru' : '') + '">' + esc(x.company || '-') + (x.cerobong ? ' [' + esc(x.cerobong) + ']' : '') + ' · ' + esc(x.stBayar || 'Belum Invoice') + '</span>';
      }).join('') + '</div></div>';
  },
  buka: function (j, tahapAwal) {
    var D = this.data(), hak = D.hak || {}, sla = D.sla || 10, hMin = D.hMinus || 2, a = alurJob(j, sla, hMin), aktif = tahapAwal || a.tahap, self = this;
    var boleh = function (t) { return (hak.tahap || []).indexOf(t) > -1; };
    var info = [];
    if (!j.blind || !hak.blind) {
      info.push('<span class="lencana">' + esc(j.kategori) + '</span>');
      if (j.konsultan) info.push('<span class="lencana ungu">🤝 ' + esc(j.konsultan) + '</span>');
      if (j.cerobong) info.push('<span class="lencana">' + esc(j.cerobong) + '</span>');
      if (j.siklus) info.push('<span class="lencana biru">' + esc(j.siklus) + '</span>');
    }
    var kontak = hak.blind ? '' : [j.sales ? 'Sales: ' + esc(j.sales) : '', j.kota ? esc(j.kota) : '', j.cp ? 'CP: ' + esc(j.cp) + (j.hp ? ' <a href="' + waLink(j.hp) + '" target="_blank" rel="noopener">' + esc(j.hp) + '</a>' : '') : ''].filter(Boolean).join(' · ');
    var kepala = '<div class="kepala-job"><div><div class="judul-job">' + esc(j.company) + '</div><div class="kecil redup mono">' + esc(j.nomorQl) + (j.wo && !hak.blind ? ' · WO ' + esc(j.wo) : '') + '</div>' +
      (kontak ? '<div class="kecil redup">' + kontak + '</div>' : '') + '<div class="baris" style="margin-top:6px">' + info.join('') + '</div></div>' +
      '<div class="baris">' + linkDok(j.linkScope, 'QL tanpa nominal') + linkDok(j.linkFpps, 'FPPS') + (j.folder ? linkDok('https://drive.google.com/drive/folders/' + j.folder, 'Folder Drive') : '') + '</div></div>';
    var tab = '<div class="tab-tahap" role="tablist">' + TAHAP.map(function (t, i) {
      return '<button type="button" role="tab" data-tab="' + t.k + '" class="' + (t.k === aktif ? 'aktif ' : '') + (a.selesai[i] ? 'ok' : '') + '"><i>' + (a.selesai[i] ? '✓' : t.n) + '</i><span>' + esc(t.label) + '</span></button>';
    }).join('') + '</div>';
    var panel = function (k, isi) { return '<form class="form panel-tahap' + (k === aktif ? '' : ' tersembunyi') + '" data-panel="' + k + '"' + (boleh(k) ? '' : ' data-baca') + '>' +
      (boleh(k) ? '' : '<div class="penuh banner">' + ikon('kunci') + ' Tahap ini diisi oleh ' + esc(TAHAP.filter(function (t) { return t.k === k; })[0].tim) + '. Anda hanya dapat melihat.</div>') + isi + '</form>'; };
    var B = UI.bidang, I = UI.input, P = UI.pilih, A = UI.area;
    var tgl = function (n, v) { return I(n, v || '', { tipe: 'date' }); };
    var ceklis = String(j.checklist || '').toUpperCase();
    var matriks = (D.matriks || []).map(function (m) { return [m.kode, m.kode + ' · ' + m.label]; });
    var tm = j.termin, byr = (tm && tm.bayar) || { t: {} };
    var html = kepala + (hak.lingkup ? '<details class="lipat kartu lingkup" data-lingkup><summary>Parameter &amp; baku mutu</summary><div class="lingkup-isi"></div></details>' : '') + tab +
      panel('SAMPLING', B('Rencana mulai sampling', tgl('tglRencana', j.tglRencana)) + B('Rencana selesai (multi hari)', tgl('tglSelesaiRencana', j.tglSelesaiRencana)) +
        B('Realisasi sampling', tgl('tglRealisasi', j.tglRealisasi)) + B('Petugas sampling', I('petugas', j.petugas, { ph: 'Nama petugas / tim' })) +
        B('Status sampling', P('stSampling', ST_SAMPLING, j.stSampling || 'Menunggu Jadwal')) + B('Titik lapangan (BAS vs QL)', UI.pilihAman('stTitik', ST_TITIK, j.stTitik || 'Sesuai QL Awal'), { bantu: 'Penambahan/pengurangan titik memunculkan tombol Sesuaikan BAS di menu Penawaran.' }) +
        B('Catatan sampling', A('catSampling', j.catSampling, { baris: 2 }), { penuh: true }) + (hak.blind ? '' : '<div class="penuh">' + this.slot(j, 'JOB_SAMPLING', boleh('SAMPLING')) + '</div>')) +
      panel('REGISTRASI', B('Tanggal terima / registrasi sampel', tgl('tglReg', j.tglReg)) +
        B('Target terbit LHU Final', '<div class="baris">' + tgl('targetLhu', j.targetLhu) + '<button type="button" class="btn kecil" data-hitung-sla>Hitung +' + sla + ' hari</button></div>', { bantu: '<span data-pratinjau-draft></span>' }) +
        B('Status registrasi', P('stReg', ST_REG, j.stReg || 'Menunggu Sampel')) + B('Titik lapangan (BAS)', UI.pilihAman('stTitik', ST_TITIK, j.stTitik || 'Sesuai QL Awal')) +
        '<div class="penuh"><label>Checklist kelengkapan</label><div class="baris">' + CEKLIS.map(function (c) { return '<label class="cek"><input type="checkbox" data-ceklis="' + c[0] + '"' + (ceklis.indexOf(c[0]) > -1 ? ' checked' : '') + '> ' + esc(c[1]) + '</label>'; }).join('') + '</div></div>' +
        B('Nomor WO / LHU', I('wo', j.wo, { ph: D.saranWo }), { bantu: j.wo ? '' : '<a href="#" data-saran-wo>Pakai saran: <b class="mono">' + esc(D.saranWo || '') + '</b></a>' }) +
        B('Kode sampel lab', I('kodeSampel', j.kodeSampel, { ph: 'Mis. UA-1, UA-2, AL-1' }), { bantu: '<span class="baris">' + P('mx', matriks, '', 'Matriks…', ' data-mx style="max-width:190px"') + '<input class="in" data-mx-n type="number" min="1" max="50" value="1" style="width:70px"><button type="button" class="btn kecil" data-mx-tambah>+ Tambah kode</button></span>' }) +
        B('Catatan registrasi', A('catReg', j.catReg, { baris: 2 }), { penuh: true }) + (hak.blind ? '' : '<div class="penuh">' + this.slot(j, 'JOB_SAMPLING', boleh('REGISTRASI')) + '</div>')) +
      panel('LAB', B('Tanggal masuk lab', tgl('tglMasukLab', j.tglMasukLab)) + B('Target selesai lab', tgl('targetLab', j.targetLab)) +
        B('Status analisa', P('stLab', ST_LAB, j.stLab || 'Menunggu Kodefikasi')) + B('Info subkontrak lab', P('subkon', ST_SUBKON, j.subkon || 'Internal Penuh')) +
        (hak.blind ? '<div class="penuh banner">' + ikon('shield') + ' Mode blind ISO/IEC 17025: identitas klien disembunyikan. Kode sampel: <b class="mono">' + esc(j.kodeSampel || '-') + '</b></div>' : '') +
        B('Catatan lab', A('catLab', j.catLab, { baris: 2 }), { penuh: true }) + '<div class="penuh">' + this.slot(j, 'JOB_LHUS', boleh('LAB')) + '</div>') +
      panel('REPORTING', (j.tahanLhu ? '<div class="penuh banner kuning">⚠️ <span><b>' + esc(j.tahanLhu) + ' belum lunas.</b> Termin ini harus lunas sebelum LHU diserahkan. Pastikan ke Finance dulu.</span></div>' : '') + B('Nomor LHU', I('wo', j.wo, { ph: D.saranWo })) + B('Status reporting', P('stRep', ST_REP, j.stRep || 'Menunggu LHUS')) +
        B('Target terbit LHU Final', tgl('targetLhu', targetLhuEfektif(j, sla))) + B('Plan keluar Draft LHU (H-' + hMin + ')', '<div class="in statis" data-plan-draft>' + (a.draft ? tglId(a.draft) : '-') + '</div>') +
        B('Catatan reporting', A('catRep', j.catRep, { baris: 2 }), { penuh: true }) +
        '<div class="penuh" style="display:grid;gap:8px">' + (hak.blind ? '' : this.slot(j, 'JOB_FPPS', boleh('REPORTING'))) + this.slot(j, 'JOB_DRAFT_LHU', boleh('REPORTING')) + this.slot(j, 'JOB_FINAL_LHU', boleh('REPORTING')) + '</div>') +
      panel('FINANCE', (hak.harga ? '<div class="penuh ringkas-nilai">' +
          '<div><span class="redup kecil">DPP</span><b>' + (j.dppAwal && j.dppAwal !== j.dpp ? '<s class="redup">' + rp(j.dppAwal) + '</s> ' : '') + rp(j.dpp) + '</b></div>' +
          '<div><span class="redup kecil">' + esc(j.statusPpn || 'PPN') + '</span><b>' + rp(j.total) + '</b></div><div><span class="redup kecil">Bulan buku</span><b>' + namaBulanBuku(j.bulanBuku) + '</b></div>' +
          '<div class="baris">' + linkDok(j.linkPo, 'PO') + linkDok(j.linkSpk, 'SPK/Kontrak') + '</div>' + (j.catTitikQl ? '<div class="penuh kecil">' + esc(j.catTitikQl) + '</div>' : '') + '</div>'
        : '<div class="penuh banner">' + ikon('shield') + ' Sensor harga aktif untuk peran Anda.</div>') +
        this.kotakSinkronQL(j, boleh('FINANCE')) +
        (hak.harga ? '<fieldset class="penuh"><legend>Termin & invoice</legend>' + (tm ? '<div class="penuh" data-termin></div>' +
          B('Penanda', P('penanda', ST_PENANDA, byr.p || '')) + B('Bulan eksekusi (carry-over)', I('bulan', byr.b || '', { tipe: 'month' })) +
          (byr.nt ? '<div class="penuh kecil redup">Nominal tertagih di catatan lama: ' + rp(byr.nt) + '</div>' : '') : '<div class="penuh banner kuning">Backend belum diperbarui. Daftar termin muncul setelah kode Apps Script versi baru dipasang.</div>') + '</fieldset>'
          : B('Status bayar', '<div class="in statis">' + esc(j.stBayar || 'Belum Invoice') + '</div>')) +
        B('Info ekspedisi LHU / dokumen lain', I('ekspedisi', j.ekspedisi, { ph: 'Kurir & no. resi' })) + B('Catatan finance', A('catFin', j.catFin, { baris: 2 })) +
        '<div class="penuh" style="display:grid;gap:8px">' + this.slot(j, 'JOB_RESI', boleh('FINANCE')) + '</div>');
    var m = UI.modal({ judul: hak.blind ? 'Pekerjaan Lab (Blind)' : 'Tracking Pekerjaan', sub: j.blind ? '' : (j.wo || j.nomorQl), lebar: true, isi: html, tanpaFokus: true,
      tombol: [{ label: 'Tutup' }, { label: 'Simpan tahap', kelas: 'utama', id: 'simpan', aksi: function (m, b) { self.simpan(j, m, b); } }] });
    m.el.classList.add('modal-job'); Lingkup.pasang(m.el, j);
    $$('form[data-baca] input, form[data-baca] select, form[data-baca] textarea', m.el).forEach(function (el) { el.disabled = true; });
    pasangRupiah(m.el);
    var wT = $('[data-termin]', m.el);
    m.termin = wT ? TerminForm(wT, { rows: tm.rows, kunci: tm.kunci || byr.t, bayar: byr, kira: tm.kira, teksLama: tm.kira ? intiSkema_(j.skemaTermin) : '', log: tm.log, alasan: true, baca: !boleh('FINANCE'),
      siap: a.tagih.map(function (r) { return r.id; }), total: function () { return j.total || j.dpp || 0; }, resi: tm.resi, bukti: tm.bukti,
      berkas: function (r, b, slot) { return self.berkasTermin(j, r, b, boleh('FINANCE'), slot); } }) : null;
    var tampilTab = function (k) {
      aktif = k;
      $$('[data-tab]', m.el).forEach(function (b) { b.classList.toggle('aktif', b.getAttribute('data-tab') === k); });
      $$('[data-panel]', m.el).forEach(function (p) { p.classList.toggle('tersembunyi', p.getAttribute('data-panel') !== k); });
      var t = TAHAP.filter(function (x) { return x.k === k; })[0], tb = m.tombol('simpan');
      tb.innerHTML = 'Simpan tahap ' + t.n; tb.classList.toggle('tersembunyi', !boleh(k));
    };
    tampilTab(aktif);
    var pratinjauDraft = function () {
      var f = $('[data-panel="REGISTRASI"]', m.el), t = $('[name=targetLhu]', f).value, el = $('[data-pratinjau-draft]', m.el);
      if (el) el.innerHTML = t ? '📝 Plan keluar Draft LHU (H-' + hMin + '): <b>' + tglId(tambahHari(-hMin, t)) + '</b>' : '';
    };
    pratinjauDraft();
    m.el.addEventListener('change', function (e) {
      var f = e.target.closest('[data-panel]'); if (!f) return;
      if (e.target.type === 'file') { var al = $('[data-alasan-file]', e.target.closest('[data-unggah]')); if (al) { al.classList.toggle('tersembunyi', !e.target.files.length); if (e.target.files.length) al.focus(); } return; }
      if (e.target.name === 'targetLhu') { $$('[name=targetLhu]', m.el).forEach(function (x) { if (x !== e.target) x.value = e.target.value; }); pratinjauDraft(); var pd = $('[data-plan-draft]', m.el); if (pd) pd.textContent = e.target.value ? tglId(tambahHari(-hMin, e.target.value)) : '-'; }
      if (e.target.name === 'tglReg' && !$('[name=targetLhu]', f).value && e.target.value) { $('[name=targetLhu]', f).value = tambahHari(sla, e.target.value); pratinjauDraft(); }
      if (e.target.name === 'tglRencana') { var sel = $('[name=tglSelesaiRencana]', f); if (sel && (!sel.value || sel.value < e.target.value)) sel.value = e.target.value; }
      if (e.target.name === 'wo') $$('[name=wo]', m.el).forEach(function (x) { if (x !== e.target) x.value = e.target.value; });
    });
    m.el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-tab],[data-hitung-sla],[data-saran-wo],[data-mx-tambah],[data-minta]'); if (!t) return;
      if (t.hasAttribute('data-tab')) return tampilTab(t.getAttribute('data-tab'));
      e.preventDefault();
      var f = $('[data-panel="REGISTRASI"]', m.el);
      if (t.hasAttribute('data-hitung-sla')) { var reg = $('[name=tglReg]', f); if (!reg.value) reg.value = isoHari(); $('[name=targetLhu]', f).value = tambahHari(sla, reg.value); pratinjauDraft(); UI.toast('Target LHU Final +' + sla + ' hari: ' + tglId($('[name=targetLhu]', f).value), 'ok'); }
      if (t.hasAttribute('data-saran-wo')) $$('[name=wo]', m.el).forEach(function (x) { x.value = D.saranWo || ''; });
      if (t.hasAttribute('data-mx-tambah')) {
        var kode = $('[data-mx]', f).value, n = Math.max(1, Math.min(50, +$('[data-mx-n]', f).value || 1)), inp = $('[name=kodeSampel]', f); if (!kode) return UI.toast('Pilih kode matriks dulu.', 'peringatan');
        var ada = inp.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean), mulai = ada.filter(function (x) { return x.indexOf(kode + '-') === 0; }).length;
        for (var i = 1; i <= n; i++) ada.push(kode + '-' + (mulai + i));
        inp.value = ada.join(', ');
      }
      if (t.hasAttribute('data-minta')) {
        var kd = t.getAttribute('data-minta');
        var idT = kd.split('#')[1], tT = idT && ((byr.t || {})[idT.toLowerCase()] || {});
        DokKunci.minta({ targetType: 'JOB', targetId: j.id, docSlot: kd, docLabel: idT ? BERKAS_TERMIN[kd.split('#')[0]].minta + ' ' + tm.rows.filter(function (r) { return r.id === idT.toLowerCase(); })[0].nama : SLOT_JOB[kd][1], nomor: j.wo || j.nomorQl, company: j.company, currentUrl: idT ? tT[BERKAS_TERMIN[kd.split('#')[0]].url] : j[SLOT_JOB[kd][0]] }, function () {
          if (idT) { t.outerHTML = '<span class="lencana kuning">Menunggu izin</span>'; return Q('dok.kunciList', {}, { paksa: true }); }
          Q('dok.kunciList', {}, { paksa: true }).then(function () { var w = $('[data-slot-wadah="' + kd + '"]', m.el); if (w) w.outerHTML = self.slot(j, kd, true); });
        });
      }
    });
  },
  simpan: function (j, m, b) {
    var f = $('[data-panel]:not(.tersembunyi)', m.el), k = f.getAttribute('data-panel'), d = UI.dataForm(f), files = {}, kos = [], tugas = [];
    var tanpaAlasan = $$('[data-alasan-file]:not(.tersembunyi)', f).filter(function (x) { return !x.value.trim(); })[0];
    if (tanpaAlasan) { tanpaAlasan.focus(); return UI.toast('Tulis alasan revisi untuk file yang diganti.', 'peringatan'); }
    var alasan = function (inp) { var x = $('[data-alasan-file]', inp.closest('[data-unggah]')); return x ? x.value.trim() : ''; };
    var p = { jobId: j.id, stage: k };
    if (k === 'SAMPLING') ['tglRencana', 'tglSelesaiRencana', 'tglRealisasi', 'petugas', 'stSampling', 'stTitik', 'catSampling'].forEach(function (x) { p[x] = d[x]; });
    if (k === 'REGISTRASI') {
      ['tglReg', 'targetLhu', 'stReg', 'stTitik', 'wo', 'kodeSampel', 'catReg'].forEach(function (x) { p[x] = d[x]; });
      p.checklist = $$('[data-ceklis]', f).filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute('data-ceklis'); }).join(',');
      if (p.stReg === 'Lengkap & Terverifikasi' && !p.wo) return UI.toast('Isi Nomor WO / LHU sebelum menandai Lengkap & Terverifikasi.', 'peringatan');
    }
    if (k === 'LAB') ['tglMasukLab', 'targetLab', 'stLab', 'subkon', 'catLab'].forEach(function (x) { p[x] = d[x]; });
    if (k === 'REPORTING') ['wo', 'stRep', 'targetLhu', 'catRep'].forEach(function (x) { p[x] = d[x]; });
    if (k === 'FINANCE') {
      ['ekspedisi', 'catFin'].forEach(function (x) { p[x] = d[x]; });
      if (!m.termin) return UI.toast('Backend belum diperbarui, jadi Tahap 5 belum bisa disimpan. Pasang kode Apps Script versi baru dulu.', 'peringatan');
      var salahT = m.termin.periksa(); if (salahT) return UI.toast(salahT, 'peringatan');
      p.termin = { ver: j.termin.ver, bayar: m.termin.bayar(), penanda: d.penanda, bulan: d.bulan };
      if (m.termin.berubah()) { p.termin.rows = m.termin.rows(); p.termin.alasan = m.termin.alasan(); }
      Object.keys(BERKAS_TERMIN).forEach(function (s) {
        var x = BERKAS_TERMIN[s], pilih = '[data-jenis="' + s + '"]'; p[x.files] = {}; p.termin[x.alasan] = {};
        p.termin[x.kos] = $$('[data-kosong-termin]' + pilih, f).filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute('data-kosong-termin'); });
        $$('[data-file-termin]' + pilih, f).forEach(function (inp) { if (!inp.files || !inp.files[0]) return; var id = inp.getAttribute('data-file-termin'); p.termin[x.alasan][id] = alasan(inp); tugas.push(UI.berkas(inp).then(function (h) { p[x.files][id] = h; })); });
      });
      var cekSync = $('[name=syncQl]', f); p.syncQl = !!(cekSync && cekSync.checked);
    }
    p.alasanFile = {};
    $$('[data-slot]', f).forEach(function (inp) { if (!inp.files || !inp.files[0]) return; var s = inp.getAttribute('data-slot'); p.alasanFile[s] = alasan(inp); tugas.push(UI.berkas(inp).then(function (x) { files[s] = x; })); });
    $$('[data-kosong]', f).forEach(function (c) { if (c.checked) kos.push(c.getAttribute('data-kosong')); });
    UI.proses(b, function () { return Promise.all(tugas); }).then(function () {
      p.files = files; p.kosongkan = kos;
      return simpanLalu('tracking.simpan', p, b, { modal: m });
    }).catch(function (e) { if (e && !e.ditampilkan) UI.galat(e); });
  },
  batch: function (j) {
    UI.modal({ judul: 'Tambah Batch Pekerjaan', sub: j.nomorQl, isi: '<p class="redup" style="margin-top:0">' + esc(j.company) + '. Batch baru masuk antrean Tracking dengan status awal (untuk kontrak berkala / pengiriman sampel bertahap).</p><div class="form">' +
      UI.bidang('Label batch', UI.input('label', '', { ph: 'Mis. Batch Februari / Tahap 2 Air Limbah' }), { penuh: true, wajib: true }) + '</div>',
      tombol: [{ label: 'Batal' }, { label: 'Tambah batch', kelas: 'utama', aksi: function (m, b) {
        if (!UI.wajib(m.el, ['label'])) return; simpanLalu('tracking.batch', { qlId: j.qlId, label: UI.dataForm(m.el).label }, b, { modal: m }).catch(function () { });
      } }] });
  },
  backdate: function () {
    var sales = (Sesi.boot.sales || []).map(function (s) { return [s, s]; }), cust = Data.c[Data.kunci('customer.list', {})];
    var dl = cust && cust.d && cust.d.data ? '<datalist id="dl-cust">' + cust.d.data.slice(0, 800).map(function (c) { return '<option value="' + esc(c.company) + '">'; }).join('') + '</datalist>' : '';
    var B = UI.bidang, I = UI.input, P = UI.pilih;
    var m = UI.modal({ judul: 'Input Pekerjaan Lampau (Backdate)', lebar: true, isi: '<p class="redup" style="margin-top:0">Untuk entri arsip pekerjaan historis. Omset masuk ke Sales asli pada bulan buku lampau; layanan lama ditandai <b>Terbarui (Historis)</b> agar tidak memicu alarm.</p>' + dl +
      '<div class="form"><fieldset class="penuh"><legend>Penawaran</legend>' +
      B('Nama perusahaan', I('company', '', { attr: ' list="dl-cust" autocomplete="off"', ph: 'PT ... (bisa ditambah [via Konsultan])' }), { penuh: true, wajib: true }) +
      B('Nama konsultan (opsional)', I('konsultan', '')) + B('Sales pemilik proyek', P('salesName', sales, '', 'Pilih sales…'), { wajib: true }) +
      B('Cabang', P('cabangCode', [['PST', 'Pusat'], ['DPK', 'Depok'], ['SMG', 'Semarang'], ['MKS', 'Makassar']], 'PST')) + B('Kategori', P('kategori', KATEGORI_QL, '01')) +
      B('Tanggal QL lampau', I('tglQl', '', { tipe: 'date' }), { wajib: true }) + B('Penomoran QL', P('nomorQlMode', [['AUTO', 'Otomatis (bulan sesuai tanggal, urutan setahun)'], ['MANUAL', 'Manual (nomor arsip lama)']], 'AUTO')) +
      B('Nomor QL arsip', I('nomorQlManual', '', { ph: 'QL.01.PST.0123.III.2025' }), { bantu: 'Diisi bila mode Manual. Nomor yang sudah ada ditolak.' }) +
      B('Status akhir', P('statusQl', [['Won', 'Won (Deal)'], ['Terkirim', 'Terkirim (belum deal)'], ['Lost', 'Lost']], 'Won')) +
      B('Nilai DPP', inputRupiah('nilaiDpp', 0), { wajib: true }) + B('Status PPN', P('statusPpn', STATUS_PPN, STATUS_PPN[0][0])) +
      B('Tanggal Won', I('tglWon', '', { tipe: 'date' }), { bantu: 'Kosong = sama dengan tanggal QL.' }) + B('Bulan buku (opsional)', I('bulanBuku', '', { tipe: 'month' }), { bantu: 'Kosong = dihitung dari tanggal QL & cut-off.' }) +
      B('Skema bayar', P('skemaBayar', SKEMA_BAYAR, SKEMA_BAYAR[0])) + B('Alasan lost', I('alasanLost', '', { ph: 'Bila Lost' })) + '</fieldset>' +
      '<fieldset class="penuh"><legend>Lokasi & layanan</legend>' + B('Rincian uji', I('rincianUji', '', { ph: 'Mis. Udara Ambien, Emisi' })) + B('Siklus regulasi', P('siklus', SIKLUS, '', 'Otomatis sesuai kategori')) +
      B('Unit / cerobong', I('unitCerobong', '')) + B('Multi lokasi / cerobong (opsional)', UI.area('subText', '', { baris: 2, ph: 'Satu baris per lokasi' }), { penuh: true }) + '</fieldset>' +
      '<fieldset class="penuh"><legend>Kontak (bila customer baru)</legend>' + B('Nama CP', I('cpName', '')) + B('No. HP CP', I('cpPhone', '', { tipe: 'tel' })) + B('Email CP', I('cpEmail', '', { tipe: 'email' })) +
      B('Kota', I('city', '')) + B('Industri', I('industry', '')) + '</fieldset>' +
      '<fieldset class="penuh"><legend>Posisi pekerjaan & dokumen</legend>' +
      B('Posisi akhir pekerjaan', P('jobStageMode', [['ARSIP_LUNAS', 'Selesai & Lunas'], ['LHU_SELESAI_INVOICE_TERKIRIM', 'LHU selesai, invoice terkirim'], ['LHU_SELESAI_BELUM_TAGIH', 'LHU selesai, belum ditagih'], ['MASIH_PROSES_LAB', 'Masih proses (mulai dari Sampling)']], 'ARSIP_LUNAS')) +
      B('Nomor WO / LHU', I('nomorWoLhu', '')) + B('Nomor invoice', I('nomorInvoice', '')) +
      B('Link PDF QL (opsional)', I('linkPdfQl', '', { tipe: 'url', ph: 'https://drive.google.com/...' })) + B('atau unggah PDF QL', '<input type="file" class="in" data-bd="QL" accept="application/pdf,image/*">') +
      B('Link PO (opsional)', I('linkPo', '', { tipe: 'url' })) + B('atau unggah PO', '<input type="file" class="in" data-bd="PO" accept="application/pdf,image/*">') +
      B('Catatan', I('catatan', ''), { penuh: true }) + '</fieldset></div>',
      tombol: [{ label: 'Tutup' }, { label: 'Simpan & input lagi', kelas: '', aksi: function (m, b) { kirim(m, b, true); } }, { label: 'Simpan', kelas: 'utama', aksi: function (m, b) { kirim(m, b, false); } }] });
    pasangRupiah(m.el);
    function kirim(m, b, lagi) {
      if (!UI.wajib(m.el, ['company', 'salesName', 'tglQl', 'nilaiDpp'])) return;
      var d = UI.dataForm(m.el), files = {}, tugas = [];
      if (d.nomorQlMode === 'MANUAL' && !d.nomorQlManual) return UI.tandaiSalah(m.el, { nomorQlManual: 'Wajib pada mode Manual.' });
      $$('[data-bd]', m.el).forEach(function (inp) { if (inp.files && inp.files[0]) tugas.push(UI.berkas(inp).then(function (x) { files[inp.getAttribute('data-bd')] = x; })); });
      UI.proses(b, function () { return Promise.all(tugas); }).then(function () {
        d.nilaiDpp = angka(d.nilaiDpp); d.files = files;
        return simpanLalu('tracking.backdate', d, b, lagi ? {} : { modal: m }).then(function (r) {
          if (lagi && r) { ['company', 'konsultan', 'nomorQlManual', 'nilaiDpp', 'tglWon', 'nomorWoLhu', 'nomorInvoice', 'linkPdfQl', 'linkPo', 'catatan', 'subText', 'unitCerobong', 'cpName', 'cpPhone', 'cpEmail'].forEach(function (n) { var el = $('[name="' + n + '"]', m.el); if (el) el.value = ''; });
            $$('[data-bd]', m.el).forEach(function (x) { x.value = ''; }); $('[name=company]', m.el).focus(); }
        });
      }).catch(function (e) { if (e && !e.ditampilkan) UI.galat(e); });
    }
  },
  hari: function (k, daftar) {
    var nm = { S: '🚐 Sampling', D: '📝 Plan Draft LHU', F: '🏁 Target LHU Final' };
    var m = UI.modal({ judul: 'Jadwal ' + tglId(k), isi: '<div style="display:grid;gap:8px">' + daftar.map(function (e) {
      return '<button class="slot" style="text-align:left;cursor:pointer" data-buka="' + esc(e.j.id) + '" data-tahap="' + (e.t === 'S' ? 'SAMPLING' : 'REPORTING') + '"><div class="isi-penuh"><div class="tebal">' + esc(e.j.company) + '</div><div class="kecil redup">' + nm[e.t] + ' · ' + esc(e.j.wo || e.j.nomorQl) + (e.j.petugas ? ' · ' + esc(e.j.petugas) : '') + '</div></div>' + ikon('panah') + '</button>';
    }).join('') + '</div>', tombol: [{ label: 'Tutup' }] });
    m.el.addEventListener('click', function (ev) { var b = ev.target.closest('[data-buka]'); if (!b) return; m.tutup(); JobAksi.buka(JobAksi.cari(b.getAttribute('data-buka')), b.getAttribute('data-tahap')); });
  }
};

/* ---------- kalender planner ---------- */
function plannerHtml(D, s) {
  var th = s.kalTahun, bl = s.kalBulan, sla = D.sla || 10, hMin = D.hMinus || 2, peta = {};
  plannerHtml.peta = peta;
  var dorong = function (k, ev) { if (k) (peta[k] = peta[k] || []).push(ev); };
  D.jobs.forEach(function (j) {
    if ((s.kalF === 'ALL' || s.kalF === 'SAMPLING') && j.tglRencana) {
      var a = tglObj(j.tglRencana), z = tglObj(j.tglSelesaiRencana || j.tglRencana) || a, g = 0;
      if (a && z >= a) for (var d = new Date(a); d <= z && g < 31; d.setDate(d.getDate() + 1), g++) dorong(isoHari(d), { t: 'S', j: j });
      else dorong(j.tglRencana, { t: 'S', j: j });
    }
    if (s.kalF === 'ALL' || s.kalF === 'DRAFT') dorong(planDraft(j, sla, hMin), { t: 'D', j: j });
    if (s.kalF === 'ALL' || s.kalF === 'FINAL') dorong(targetLhuEfektif(j, sla), { t: 'F', j: j });
  });
  var pertama = new Date(th, bl, 1), mulai = (pertama.getDay() + 6) % 7, jml = new Date(th, bl + 1, 0).getDate(), hariIni = isoHari(), sel = '';
  for (var i = 0; i < mulai; i++) sel += '<div class="hari luar"></div>';
  var totalBulan = { S: 0, D: 0, F: 0 };
  for (var t = 1; t <= jml; t++) {
    var k = th + '-' + ('0' + (bl + 1)).slice(-2) + '-' + ('0' + t).slice(-2), ev = peta[k] || [], dw = (mulai + t - 1) % 7;
    ev.forEach(function (e) { totalBulan[e.t]++; });
    sel += '<div class="hari' + (k === hariIni ? ' ini' : '') + (dw >= 5 ? ' libur' : '') + (ev.length ? ' ada' : '') + '"><div class="tgl"><b>' + t + '</b><span class="nm-hari">' + ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'][dw] + '</span>' + (ev.length > 3 ? '<span class="lencana">' + ev.length + '</span>' : '') + '</div>' +
      ev.slice(0, 4).map(function (e) {
        var lbl = e.t === 'S' ? '🚐 ' : e.t === 'D' ? '📝 ' : '🏁 ';
        return '<button class="ev ev-' + e.t + '" data-aksi="buka-ev" data-id="' + esc(e.j.id) + '" data-tahap="' + (e.t === 'S' ? 'SAMPLING' : 'REPORTING') + '" title="' + esc((e.t === 'S' ? 'Sampling' : e.t === 'D' ? 'Plan Draft LHU' : 'Target LHU Final') + ': ' + e.j.company) + '">' + lbl + esc(e.j.company) + '</button>';
      }).join('') + (ev.length > 4 ? '<button class="ev lagi-ev" data-aksi="hari" data-id="' + k + '">+' + (ev.length - 4) + ' lainnya</button>' : '') + '</div>';
  }
  return '<div class="kartu isi planner"><div class="kepala-kal"><div class="baris"><button class="btn ikon kecil" data-aksi="bulan" data-id="-1" aria-label="Bulan sebelumnya">' + ikon('kiri') + '</button>' +
    '<h3 style="margin:0;min-width:150px;text-align:center">' + BULAN_PANJANG[bl] + ' ' + th + '</h3><button class="btn ikon kecil" data-aksi="bulan" data-id="1" aria-label="Bulan berikutnya">' + ikon('panah') + '</button>' +
    '<button class="btn kecil" data-aksi="bulan" data-id="0">Bulan ini</button></div>' +
    pilPil([['ALL', 'Semua'], ['SAMPLING', '🚐 Sampling', totalBulan.S], ['DRAFT', '📝 Draft LHU (H-' + hMin + ')', totalBulan.D], ['FINAL', '🏁 LHU Final', totalBulan.F]], s.kalF, 'kalF') + '</div>' +
    '<div class="kal"><div class="nama-hari">Sen</div><div class="nama-hari">Sel</div><div class="nama-hari">Rab</div><div class="nama-hari">Kam</div><div class="nama-hari">Jum</div><div class="nama-hari">Sab</div><div class="nama-hari">Min</div>' + sel + '</div>' +
    (totalBulan.S + totalBulan.D + totalBulan.F ? '' : '<p class="redup" style="text-align:center">Belum ada jadwal pada bulan ini.</p>') + '</div>';
}

Router.daftar('tracking', {
  judul: 'Tracking Pekerjaan & Planner Sampling',
  muat: function () { return [['tracking.list', {}], ['dok.kunciList', {}]]; },
  render: function (ctx) {
    var now = new Date(), s = st('tracking', { cari: '', tahap: 'ALL', cepat: 'ALL', tampil: 'TABEL', kalTahun: now.getFullYear(), kalBulan: now.getMonth(), kalF: 'ALL' });
    return Promise.all([Q('tracking.list', {}), Q('dok.kunciList', {})]).then(function (h) {
      if (ctx.basi()) return;
      var D = h[0], hak = D.hak || {}, sla = D.sla || 10, hMin = D.hMinus || 2, kunciJob = {}; h[1].forEach(function (e) { if (e.targetType === 'JOB' && e.status === 'PENDING') kunciJob[e.targetId] = 1; });
      var hitung = { ALL: 0, SAYA: 0, PERINGATAN: 0, SELESAI: 0 }, perTahap = TAHAP.map(function () { return { aktif: 0, selesai: 0, tunggu: 0 }; });
      var baris = [];
      D.jobs.forEach(function (j) {
        var a = alurJob(j, sla, hMin), selesai = a.aktif === 6, saya = !selesai && ((!a.jeda && (hak.tahap || []).indexOf(a.tahap) > -1) || (a.tagih.length && (hak.tahap || []).indexOf('FINANCE') > -1));
        a.selesai.forEach(function (x, i) { if (x) perTahap[i].selesai++; });
        if (!selesai) { perTahap[a.aktif - 1].aktif++; if (a.aktif === 1 && (j.stSampling || 'Menunggu Jadwal') === 'Menunggu Jadwal') perTahap[0].tunggu++; }
        if (!cocokCari(j, s.cari, ['company', 'nomorQl', 'wo', 'kodeSampel', 'konsultan', 'sales', 'petugas', 'invoice', 'cerobong'])) return;
        hitung.ALL++; if (saya) hitung.SAYA++; if (a.peringatan) hitung.PERINGATAN++; if (selesai) hitung.SELESAI++;
        if (s.tahap !== 'ALL' && (selesai || (a.tahap !== s.tahap && !(s.tahap === 'FINANCE' && a.tagih.length)))) return;
        if (s.cepat === 'SAYA' && !saya) return;
        if (s.cepat === 'PERINGATAN' && !a.peringatan) return;
        if (s.cepat === 'SELESAI' && !selesai) return;
        if (s.cepat === 'ALL' && s.tahap === 'ALL' && selesai && !s.cari) return;   // default: sembunyikan yang tuntas
        baris.push({ j: j, a: a });
      });
      var izinTunggu = h[1].filter(function (e) { return e.status === 'PENDING' && e.targetType === 'JOB'; }).length;
      var html = '';
      if (Sesi.hak('approverDok') && izinTunggu) html += '<div class="banner kuning">' + ikon('kunci') + ' <span><b>' + izinTunggu + '</b> permintaan buka kunci dokumen operasional menunggu persetujuan Anda.</span><button class="btn kecil" data-aksi="tinjau">Tinjau</button></div>';
      html += '<div class="tahap5">' + TAHAP.map(function (t, i) {
        var p = perTahap[i];
        return '<button class="kartu tahap-k ' + t.warna + (s.tahap === t.k ? ' aktif' : '') + '" data-aksi="tahap" data-id="' + t.k + '"><span class="no">' + t.n + '</span><span class="nm">' + esc(t.label) + '</span>' +
          '<span class="angka">' + p.aktif + '</span><span class="kecil redup">' + (i === 0 && p.tunggu ? p.tunggu + ' menunggu jadwal · ' : '') + p.selesai + ' selesai</span></button>';
      }).join('') + '</div>';
      html += '<div class="alat"><div class="cari">' + ikon('cari') + '<input class="in" data-cari placeholder="Cari perusahaan, QL, WO, kode sampel, petugas…" value="' + esc(s.cari) + '"></div>' +
        '<span class="lencana ' + (hak.blind ? 'ungu' : hak.harga ? '' : 'hijau') + '">' + ikon('shield') + ' ' + (hak.blind ? 'Blind ISO 17025' : hak.harga ? 'Akses komersial' : 'Sensor harga aktif') + '</span>' +
        '<div class="pil" data-pil="tampil"><button data-nilai="TABEL" class="' + (s.tampil === 'TABEL' ? 'aktif' : '') + '">' + ikon('list') + ' Tabel</button><button data-nilai="PLANNER" class="' + (s.tampil === 'PLANNER' ? 'aktif' : '') + '">' + ikon('jam') + ' Planner</button></div>' +
        (Sesi.hak('approverDok') ? '<button class="btn" data-aksi="tinjau">' + ikon('kunci') + ' Izin dokumen' + (izinTunggu ? ' <span class="lencana merah">' + izinTunggu + '</span>' : '') + '</button>' : '') +
        (hak.backdate ? '<button class="btn utama" data-aksi="backdate">' + ikon('plus') + ' Input pekerjaan lampau</button>' : '') + '</div>';
      if (s.tampil === 'PLANNER') html += plannerHtml(D, s);
      else {
        html += '<div style="margin-bottom:12px">' + pilPil([['ALL', 'Berjalan'], ['SAYA', 'Antrean saya', hitung.SAYA], ['PERINGATAN', '⚠️ Perlu perhatian', hitung.PERINGATAN], ['SELESAI', 'Tuntas', hitung.SELESAI]], s.cepat, 'cepat') +
          (s.tahap !== 'ALL' ? ' <button class="btn kecil" data-aksi="tahap" data-id="ALL">' + ikon('tutup') + ' Tahap ' + esc(TAHAP.filter(function (t) { return t.k === s.tahap; })[0].label) + '</button>' : '') + '</div>';
        html += UI.tabelBertahap(ctx, 'utama', baris, function (x) {
          var j = x.j, a = x.a, bolehT = hak.tahap || [], milik = a.aktif < 6 && !a.jeda && bolehT.indexOf(a.tahap) > -1, tagih = !milik && a.tagih.length > 0 && bolehT.indexOf('FINANCE') > -1, izin = kunciJob[j.id];
          var berkala = !hak.blind && j.qlId && (/kontrak/i.test(j.skemaTermin || j.skemaQl || '') || /-T\d/.test(j.nomorQl || ''));
          var peringatan = (a.bas ? '<span class="lencana kuning">⚠️ BAS berubah</span>' : '') + (a.sla ? '<span class="lencana ' + (a.hDraft < 0 ? 'merah' : 'kuning') + '">Draft LHU ' + labelHari(a.hDraft) + '</span>' : '') +
            (a.tagih.length ? '<span class="lencana hijau">💰 Siap ditagih: ' + esc(a.tagihLbl) + '</span>' : '') + (a.tunggu ? '<span class="lencana kuning">⏳ ' + esc(a.tungguLbl) + ' menunggu LHU: ' + a.tunggu[0] + '/' + a.tunggu[1] + ' lokasi</span>' : '') + (a.tahanLhu ? '<span class="lencana kuning">⚠️ ' + esc(a.tahanLhu) + ' belum lunas, tahan LHU</span>' : '') +
            (a.telat ? '<span class="lencana merah">Invoice lewat ' + (-a.hTempo) + ' hari</span>' : '') + (izin ? '<span class="lencana kuning">' + ikon('kunci') + ' izin diminta</span>' : '') + lencanaTagihan(j);
          var jadwal = [j.tglRencana ? '🚐 ' + tglId(j.tglRencana) + (j.tglSelesaiRencana && j.tglSelesaiRencana !== j.tglRencana ? ' – ' + tglId(j.tglSelesaiRencana) : '') : '',
            a.draft && a.aktif < 5 ? '📝 Draft ' + tglId(a.draft) : '', a.target && a.aktif < 5 ? '🏁 Final ' + tglId(a.target) : '', j.jatuhTempo && a.aktif < 6 ? '💳 Tempo ' + tglId(j.jatuhTempo) : ''].filter(Boolean);
          return '<tr class="klik' + (a.telat || (a.sla && a.hDraft < 0) ? ' telat' : a.peringatan ? ' hari-ini' : '') + '" data-aksi="buka" data-id="' + esc(j.id) + '">' +
            '<td><div class="judul">' + esc(j.company) + (j.konsultan ? ' <span class="lencana ungu">🤝 ' + esc(j.konsultan) + '</span>' : '') + '</div>' +
            '<div class="sub mono">' + esc(j.nomorQl) + (j.wo && !hak.blind ? ' · WO ' + esc(j.wo) : '') + (j.kodeSampel ? ' · ' + esc(j.kodeSampel) : '') + '</div>' +
            '<div class="sub">' + esc([j.cerobong, hak.blind ? '' : j.kota, j.sales && !hak.blind ? 'Sales ' + j.sales : ''].filter(Boolean).join(' · ')) + '</div></td>' +
            '<td data-l="Tahap"><span class="lencana ' + a.warna + '">' + esc(a.judul) + '</span><div class="progres-job"><i style="width:' + a.pct + '%"></i></div>' + stepper(a) + '<div class="sub">' + esc(a.giliran) + '</div></td>' +
            '<td data-l="Jadwal">' + (jadwal.length ? '<div class="sub" style="margin:0">' + jadwal.join('<br>') + '</div>' : '<span class="redup">-</span>') + (peringatan ? '<div class="baris" style="margin-top:4px">' + peringatan + '</div>' : '') + '</td>' +
            '<td><div class="aksi"><button class="btn kecil ' + (milik || tagih ? 'utama' : '') + '" data-aksi="cta" data-id="' + esc(j.id) + '"' + (tagih ? ' data-tahap="FINANCE"' : '') + '>' + esc(tagih ? 'Tagih' : milik || a.aktif === 6 ? a.cta : 'Lihat') + '</button>' +
            (berkala && hak.batch ? '<button class="btn kecil" data-aksi="batch" data-id="' + esc(j.id) + '" title="Tambah batch pekerjaan">' + ikon('plus') + ' Batch</button>' : '') +
            (j.folder ? '<a class="btn kecil" target="_blank" rel="noopener" href="https://drive.google.com/drive/folders/' + esc(j.folder) + '" title="Folder Drive">' + ikon('tautan') + '</a>' : '') + '</div></td></tr>';
        }, ['Pekerjaan', 'Tahap aktif', 'Jadwal & peringatan', ''], { kosong: s.cepat === 'SAYA' ? 'Tidak ada pekerjaan di antrean Anda.' : 'Tidak ada pekerjaan yang cocok.' });
      }
      ctx.el.innerHTML = html;
      pasangAlat(ctx, s);
      var cari = function (id) { return D.jobs.filter(function (j) { return j.id === id; })[0]; };
      ctx.on('click', 'tr[data-aksi="buka"]', function (tr, e) { if (e.target.closest('a,button')) return; JobAksi.buka(cari(tr.getAttribute('data-id'))); });
      ctx.aksi('cta', function (id, b) { JobAksi.buka(cari(id), b.getAttribute('data-tahap') || undefined); });
      ctx.aksi('buka-ev', function (id, b) { JobAksi.buka(cari(id), b.getAttribute('data-tahap')); });
      ctx.aksi('batch', function (id) { JobAksi.batch(cari(id)); });
      ctx.aksi('backdate', function () { JobAksi.backdate(); });
      ctx.aksi('tinjau', function () { DokKunci.tinjau(); });
      ctx.aksi('tahap', function (id) { s.tahap = s.tahap === id ? 'ALL' : id; s.tampil = 'TABEL'; s.n_utama = 60; if (s.cepat === 'SELESAI') s.cepat = 'ALL'; ctx.muatUlang(); });
      ctx.aksi('bulan', function (id) { var d = +id; if (!d) { s.kalTahun = now.getFullYear(); s.kalBulan = now.getMonth(); } else { var x = new Date(s.kalTahun, s.kalBulan + d, 1); s.kalTahun = x.getFullYear(); s.kalBulan = x.getMonth(); } ctx.muatUlang(); });
      ctx.aksi('hari', function (k) { JobAksi.hari(k, (plannerHtml.peta || {})[k] || []); });
    });
  }
});
