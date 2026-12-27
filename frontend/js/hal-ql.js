/* PENAWARAN (QL) — draft → kirim (PDF + PPN 11%) → follow-up → Deal/Won (4 dokumen terkunci, kontrak berkala) / Lost / Revisi. */
var KATEGORI_QL = [['01', '01 - Monling'], ['02', '02 - Konsultan'], ['03', '03 - CEMS'], ['04', '04 - SPARING'], ['05', '05 - IPAL'], ['06', '06 - Kalibrasi']];
var STATUS_PPN = [['Belum Termasuk PPN 11%', 'Belum Termasuk PPN 11%'], ['Sudah Termasuk PPN 11%', 'Sudah Termasuk PPN 11%'], ['Non PPN', 'Non PPN (Tidak Kena Pajak)']];
var SIKLUS = [['6_BULAN', '6 Bulan (Semesteran Monling)'], ['CEMS_INTEGRASI_DAN_AUDIT', 'Integrasi CEMS (3 Thn) + Audit (1 Thn)'], ['12_BULAN_AUDIT', '1 Tahun (Audit Tahunan / Kalibrasi)'],
  ['36_BULAN_REINTEGRASI', '3 Tahun (Re-integrasi CEMS)'], ['3_BULAN', '3 Bulan (Triwulan)'], ['1_BULAN', '1 Bulan (Bulanan)'], ['ONCE', 'Sekali Jalan (Proyek Putus)']];
var POLA_KONTRAK = [['SINGLE', 'Sekali Jalan (1x Pekerjaan)'], ['BERKALA_1BLN', 'Kontrak Berkala Bulanan (Tiap 1 Bulan)'], ['BERKALA_3BLN', 'Kontrak Berkala Triwulan (Tiap 3 Bulan)'], ['BERKALA_6BLN', 'Kontrak Berkala Semester (Tiap 6 Bulan)']];
var SKEMA_BAYAR = ['100% Setelah Selesai', 'Termin 40% - 20% - 40% (CEMS/Proyek)', 'Termin 50% DP - 50% Pelunasan', 'Back-to-Back (Dibayar Setelah Customer/Konsultan Dibayar oleh User)',
  'Termin DP + Pelunasan Back-to-Back (Setelah Customer Dibayar User)', 'CBD (Lunas Sebelum LHU)', 'TOP 14 Hari', 'TOP 30 Hari'];
var SLOT_DOK = [['DOC_QL', 'linkPdf', 'Dokumen Penawaran (QL PDF)'], ['DOC_PO', 'linkPo', '1. Bukti PO / Email Approve'], ['DOC_SPK', 'linkSpk', '2. SPK / Kontrak'], ['DOC_SCOPE', 'linkScope', '3. QL Approve Tanpa Nominal']];

function totalPpn(dpp, st) { var n = angka(dpp); return /belum|exclude/i.test(st || '') ? Math.round(n * 1.11) : n; }
function bulanBukuIni() {
  // sama dengan bulanBuku_ di backend: Desember memakai tanggal tutup buku tahun itu, bulan lain memakai tanggal reguler
  var d = new Date(), P = (Sesi.boot && Sesi.boot.pengaturan) || {}, c = P.cutoff || 25, m = d.getMonth() + 1, y = d.getFullYear(), des = String(P.cutoffDes || '');
  if (m === 12 && des.slice(0, 4) === String(y) ? isoHari(d) > des : d.getDate() > c) m++;
  if (m > 12) { m = 1; y++; }
  return y + '-' + ('0' + m).slice(-2);
}
/* Bulan sebuah QL untuk filter: Won/Jadwal Kontrak memakai bulan tutup buku (lalu tanggal Won), lainnya bulan QL dibuat. */
function bulanQL(q) {
  var ym = function (v) { var m = String(v || '').match(/^(\d{4})-(\d{2})/); return m ? m[1] + '-' + m[2] : ''; };
  if (q.status === 'Won' || q.status === 'Jadwal Kontrak') return ym(q.bulanBuku) || ym(q.tanggalWon) || ym(q.tanggal);
  return ym(q.tanggal);
}
/* Pilihan bulan dikelompokkan per tahun (terbaru di atas) agar tetap ringkas meski data bertahun-tahun. */
function opsiBulanHtml(opsi, nilai) {
  var h = '<option value="ALL"' + (nilai === 'ALL' ? ' selected' : '') + '>Semua bulan</option>', thn = '';
  opsi.forEach(function (o) {
    var y = o[0].slice(0, 4);
    if (y !== thn) { h += (thn ? '</optgroup>' : '') + '<optgroup label="' + y + '">'; thn = y; }
    h += '<option value="' + o[0] + '"' + (o[0] === nilai ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
  });
  return h + (thn ? '</optgroup>' : '');
}
function namaBulanBuku(b) { var p = String(b || '').split('-'); return p.length === 2 ? BLN[+p[1] - 1] + ' ' + p[0] : (b || '-'); }
function inputRupiah(nama, nilai) { return '<input class="in" name="' + nama + '" inputmode="numeric" data-rupiah value="' + (nilai ? Math.round(nilai).toLocaleString('id-ID') : '') + '" placeholder="0">'; }
function pasangRupiah(akar, fn) {
  $$('[data-rupiah]', akar).forEach(function (el) {
    el.addEventListener('input', function () { var n = angka(el.value); el.value = n ? n.toLocaleString('id-ID') : ''; if (fn) fn(); });
  });
  $$('select', akar).forEach(function (el) { el.addEventListener('change', function () { if (fn) fn(); }); });
}
function pratinjauPpn(m) {
  var el = $('[data-pratinjau]', m.el); if (!el) return;
  var dpp = angka($('[name=dpp]', m.el).value), stv = $('[name=statusPpn]', m.el).value, tot = totalPpn(dpp, stv);
  el.innerHTML = 'DPP ' + rp(dpp) + (tot !== dpp ? ' + PPN 11% ' + rp(tot - dpp) : '') + '<br>Nilai total: <b>' + rp(tot) + '</b>';
}
/* Tautan singkat berkas QL langsung di baris daftar (PDF penawaran, PO, SPK, QL tanpa nominal). */
var LABEL_CHIP = { DOC_QL: 'PDF', DOC_PO: 'PO', DOC_SPK: 'SPK', DOC_SCOPE: 'Tanpa nominal' };
function chipDok(q) {
  var h = SLOT_DOK.filter(function (s) { return q[s[1]]; }).map(function (s) {
    return '<a class="chip-dok" target="_blank" rel="noopener" href="' + esc(q[s[1]]) + '" title="' + esc(s[2]) + '">' + ikon('tautan') + ' ' + LABEL_CHIP[s[0]] + '</a>';
  }).join('');
  return h ? '<div class="baris-chip">' + h + '</div>' : '';
}
function linkDok(url, label) { return url ? '<a class="btn kecil" target="_blank" rel="noopener" href="' + esc(url) + '">' + ikon('tautan') + ' ' + esc(label) + '</a>' : ''; }
function petaKunciQL() { var o = {}; (Data.c[Data.kunci('dok.kunciList', {})] || { d: [] }).d.forEach(function (e) { o[e.reqKey] = e; }); return o; }

/* Autocomplete form QL: perusahaan (Customers + Leads) & konsultan. Daftar dari 'ql.saran' (cache klien), disaring lokal. */
function saranQL() { return Q('ql.saran', {}, { ttl: 120000 }); }
/* terpilih(h): dipanggil saat perusahaan yang sudah terdaftar dipilih atau selesai diketik (h.c nama kontak, h.a alamat). */
function pasangSaranQL(el, awal, terpilih) {
  var inp = $('[name=company]', el), stEl = $('[data-status-pt]', el), dipilih = null;
  function status(h) {
    if (!stEl) return;
    if (!inp.value.trim()) { stEl.innerHTML = ''; return; }
    if (!h) { stEl.innerHTML = '<span class="lencana">Baru</span> Belum ada di Leads/Customers. Lead baru dibuat otomatis.'; return; }
    var jenis = h.s === 'C' ? 'Customer' : 'Lead';
    stEl.innerHTML = h.m ? '<span class="lencana hijau">' + jenis + '</span> Sudah terdaftar' + (h.o ? ' · ' + esc(h.o) : '') + '. QL akan ditautkan ke data ini.'
      : '<span class="lencana kuning">' + jenis + ' milik ' + esc(h.o || 'sales lain') + '</span> Perlu Ownership Request sebelum membuat QL.';
  }
  function cari(t) {
    var k = String(t || '').toLowerCase().replace(/\./g, ' ').replace(/\s+/g, ' ').trim(), d = (Data.c[Data.kunci('ql.saran', {})] || {}).d;
    if (!d || !k) return null;
    for (var i = 0; i < d.pt.length; i++) if (d.pt[i].n.toLowerCase() === k) return d.pt[i];
    return null;
  }
  UI.saran(inp, {
    daftar: function () { return saranQL().then(function (d) { return d.pt.map(function (x) { return { n: x.n, s: x.s, m: x.m, o: x.o, id: x.id, c: x.c, cs: x.cs, a: x.a, k: x.k,
      sub: (x.s === 'C' ? 'Customer' : 'Lead') + (x.o ? ' · ' + esc(x.o) : '') + (x.m ? '' : ' · milik sales lain') }; }); }); },
    pilih: function (h) { dipilih = h; status(h); if (terpilih) terpilih(h); },
    ubah: function (t) { dipilih = cari(t); status(dipilih); }
  });
  if (terpilih) inp.addEventListener('change', function () { terpilih(cari(inp.value) || { n: inp.value.trim() }); });
  var inpK = $('[name=konsultan]', el);
  UI.saran(inpK, { semua: true, daftar: function () { return saranQL().then(function (d) { return d.kons.map(function (n) { return { n: n, sub: 'Konsultan' }; }); }); },
    pilih: function () { inpK.dispatchEvent(new Event('change', { bubbles: true })); } });
  if (inp.value) saranQL().then(function () { var h = cari(inp.value); status(h); if (h && terpilih) terpilih(h, true); });
  saranQL();                                                     // muat di latar sejak modal dibuka
}

/* Input pekerjaan lampau (Admin Input / Admin / Superadmin): tanggal mundur, nomor QL manual, sales pemilik. */
function htmlBackdate() {
  if (!Sesi.hak('backdate')) return '';
  return '<details class="penuh"><summary class="kecil tebal" style="cursor:pointer">Input pekerjaan lampau (tanggal mundur / nomor QL manual)</summary><div class="form" style="margin-top:10px">' +
    UI.bidang('Tanggal penawaran', UI.input('tanggal', '', { tipe: 'date' }), { bantu: 'Kosongkan = hari ini. Bulan tutup buku ikut tanggal ini.' }) +
    UI.bidang('Nomor QL (manual)', UI.input('nomorManual', '', { ph: 'Mis. QL.01.PST.0123.III.2026' }), { bantu: 'Kosongkan = nomor otomatis sesuai bulan tanggal di atas.' }) +
    UI.bidang('Sales pemilik', UI.pilih('salesPemilik', [['', 'Saya sendiri']].concat((Sesi.boot.sales || []).map(function (x) { return [x, x]; })), '')) + '</div></details>';
}

/* Termin QL dari server; backend yang belum diperbarui hanya mengirim teks skemanya. */
function terminDariQL(q) {
  if (q.termin) return q.termin;
  var h = uraiTermin_(q.skema); return { ver: 0, rows: h.rows, bayar: { t: {} }, kira: !h.pasti };
}

var QLAksi = {
  buat: function (awal) {
    awal = awal || {};
    var m = UI.modal({ judul: 'Buat Penawaran Baru (Draft QL)', lebar: true, isi: '<div class="form">' +
      UI.bidang('Nama perusahaan', UI.input('company', awal.company, { ph: 'Ketik nama perusahaan, mis. PT Artolite' }) + '<div class="status-pt" data-status-pt></div>', { wajib: true, penuh: true, bantu: 'Ketik 2–3 huruf, lalu pilih dari daftar. Nomor QL dibuat otomatis: QL.{kategori}.{cabang}.{urut}.{bulan}.{tahun}.' }) +
      UI.bidang('Kategori layanan', UI.pilih('kategori', KATEGORI_QL, awal.kategori || '01'), { wajib: true }) +
      UI.bidang('Via konsultan (opsional)', UI.input('konsultan', awal.konsultan, { ph: 'Kosongkan bila langsung ke klien' })) +
      UI.bidang('Siklus regulasi', UI.pilih('siklus', SIKLUS, '', 'Otomatis sesuai kategori')) +
      UI.bidang('Rincian uji / layanan', UI.input('rincianUji', '', { ph: 'Mis. Uji Emisi Cerobong' })) +
      UI.bidang('Multi lokasi / cerobong (opsional)', UI.area('subText', '', { ph: 'Satu baris per lokasi, mis.\nPT Anak A (Cerobong Boiler 1)\nPT Anak B (Genset 2)', baris: 4 }), { penuh: true }) + htmlBackdate() + '</div>',
      tombol: [{ label: 'Batal' }, { label: 'Buat Draft', kelas: 'utama', aksi: function (m, b) {
        if (!UI.wajib(m.el, ['company'])) return;
        var d = UI.dataForm(m.el); if (awal.leadId) d.leadId = awal.leadId;
        simpanLalu('ql.buat', d, b, { modal: m, diam: true }).then(function (r) {
          if (!r) return;
          UI.toast(r.pesan + (r.leadBaru ? ' · Lead baru dibuat otomatis.' : ''), 'ok');
          UI.konfirmasi('Draft ' + r.nomor + ' dibuat. Unggah PDF dan nilai penawaran sekarang?', { judul: 'Lanjut kirim?', label: 'Kirim sekarang', batal: 'Nanti saja' })
            .then(function (y) { if (y) QLAksi.kirim({ id: r.id, nomor: r.nomor, company: r.company }); });
        }).catch(function (e) { if (e && e.code === 'KONFLIK') OwnAksi.tawarkan(e); });
      } }] });
    pasangSaranQL(m.el, awal);
  },
  kirim: function (q) {
    if (q.rabId) return QLAksi.kirimRab(q);
    var m = UI.modal({ judul: 'Kirim Penawaran', sub: q.nomor, isi: '<p class="redup" style="margin-top:0">' + esc(q.company) + '</p><div class="form">' +
      UI.bidang('Nilai DPP (sebelum pajak)', inputRupiah('dpp', q.dpp), { wajib: true }) + UI.bidang('Status PPN', UI.pilih('statusPpn', STATUS_PPN, q.statusPpn || STATUS_PPN[0][0])) +
      '<div class="penuh pratinjau" data-pratinjau></div>' +
      UI.bidang('PDF penawaran', '<input class="in" type="file" name="file" accept="application/pdf,.pdf">', { penuh: true, bantu: q.linkPdf ? 'Sudah ada PDF. Unggah lagi hanya bila ingin mengganti (perlu izin bila terkunci).' : 'Maksimal 20 MB. Disimpan ke folder arsip Google Drive.' }) + '</div>',
      tombol: [{ label: 'Batal' }, { label: 'Simpan & tandai Terkirim', kelas: 'utama', aksi: function (m, b) {
        if (!angka($('[name=dpp]', m.el).value)) return UI.tandaiSalah(m.el, { dpp: 'Nilai DPP wajib diisi.' });
        UI.proses(b, function () { return UI.berkas($('[name=file]', m.el)); }).then(function (f) {
          var d = { id: q.id, dpp: angka($('[name=dpp]', m.el).value), statusPpn: $('[name=statusPpn]', m.el).value }; if (f) d.file = f;
          return simpanLalu('ql.kirim', d, b, { modal: m });
        }).catch(function (e) { if (e && !e.ditampilkan) UI.galat(e); });
      } }] });
    pasangRupiah(m.el, function () { pratinjauPpn(m); }); pratinjauPpn(m);
  },
  /* Penawaran RAB: nilai & PDF diambil dari isi penawaran, tidak perlu mengetik DPP atau mengunggah berkas. */
  kirimRab: function (q) {
    var perlu = q.aprTier > 0 && q.aprStatus !== 'Disetujui';
    if (perlu) {
      return UI.modal({ judul: 'Belum bisa dikirim', sub: q.nomor, isi: '<p style="margin-top:0">Harga penawaran ini perlu approval <b>' + (q.aprTier > 1 ? 'Direktur' : 'SPV / Manajer Sales') + '</b> sebelum dikirim ke klien.</p>' +
        '<p class="redup">' + (q.aprStatus === 'Menunggu' ? 'Pengajuan sedang menunggu keputusan.' : q.aprStatus === 'Ditolak' ? 'Pengajuan ditolak. Perbaiki harga lalu ajukan lagi.' : 'Buka penawaran, lalu klik <b>Ajukan approval</b> di panel Ringkasan.') + '</p>',
        tombol: [{ label: 'Tutup' }, { label: ikon('calc') + ' Buka penawaran', kelas: 'utama', aksi: function (m) { m.tutup(); Router.ke('rab', { ed: q.rabId }); } }] });
    }
    UI.modal({ judul: 'Kirim Penawaran', sub: q.nomor, isi: '<p class="redup" style="margin-top:0">' + esc(q.company) + '</p>' +
      (q.total ? '<div class="kartu isi" style="margin-bottom:12px"><div class="baris antara"><span>Nilai DPP</span><b>' + rp(q.dpp) + '</b></div><div class="baris antara"><span>Total</span><b>' + rp(q.total) + '</b></div></div>' : '') +
      '<p style="margin:0 0 10px">PDF bertanda tangan dibuat dan disimpan ke Google Drive, lalu status menjadi <b>Terkirim</b>. Setelah itu buka PDF-nya dan kirimkan sendiri ke klien lewat email atau WhatsApp.</p>' +
      '<details><summary class="kecil redup" style="cursor:pointer">Pakai PDF sendiri (opsional)</summary><div style="margin-top:8px"><input class="in" type="file" name="file" accept="application/pdf,.pdf"></div></details>',
      tombol: [{ label: 'Batal' }, { label: ikon('unggah') + ' Buat PDF & tandai Terkirim', kelas: 'utama', aksi: function (m, b) {
        UI.proses(b, function () { return UI.berkas($('[name=file]', m.el)); }).then(function (f) {
          var d = { id: q.id }; if (f) d.file = f;
          return simpanLalu('ql.kirim', d, b, { modal: m }).then(function (r) {
            if (!r || !r.url) return;
            UI.modal({ judul: 'PDF siap dikirim ke klien', sub: q.nomor, isi: '<p style="margin:0">Buka PDF-nya, periksa, lalu kirimkan ke klien lewat email atau WhatsApp. Aplikasi ini tidak mengirimkannya otomatis.</p>',
              tombol: [{ label: 'Tutup' }, { label: ikon('file') + ' Buka PDF', kelas: 'utama', aksi: function (m2) { window.open(r.url, '_blank', 'noopener'); m2.tutup(); } }] });
          });
        }).catch(function (e) { if (e && !e.ditampilkan) UI.galat(e); });
      } }] });
  },
  followUp: function (q) {
    UI.modal({ judul: 'Follow Up Penawaran', sub: q.nomor, isi: '<p class="redup" style="margin-top:0">' + esc(q.company || '') + '</p><div class="form">' +
      UI.bidang('Hasil follow-up', UI.area('catatan', '', { ph: 'Mis. Klien minta revisi titik, menunggu approval direksi...' }), { wajib: true, penuh: true }) +
      UI.bidang('Follow-up berikutnya', UI.input('nextAction', tambahHari(3), { tipe: 'date' })) + '</div>' +
      (q.catatan ? '<div style="margin-top:12px"><label class="kecil redup tebal">Riwayat</label><div class="riwayat">' + esc(q.catatan) + '</div></div>' : ''),
      tombol: [{ label: 'Batal' }, { label: 'Simpan follow-up', kelas: 'utama', aksi: function (m, b) {
        if (!UI.wajib(m.el, ['catatan'])) return;
        var d = UI.dataForm(m.el); d.id = q.id; simpanLalu('ql.followUp', d, b, { modal: m }).catch(function () { });
      } }] });
  },
  revisi: function (q, btn) {
    UI.konfirmasi('Buat revisi dari ' + q.nomor + '? QL ini akan berstatus "Digantikan" dan draft baru ' + String(q.nomor).split('-R')[0] + '-R' + ((q.revisiKe || 0) + 1) + ' dibuat.', { label: 'Buat revisi' })
      .then(function (y) { if (y) simpanLalu('ql.revisi', { id: q.id }, btn).then(function (r) { if (!r) return; if (r.rabId) Router.ke('rab', { ed: r.rabId }); else QLAksi.kirim({ id: r.id, nomor: r.nomor, company: q.company, dpp: q.dpp, statusPpn: q.statusPpn }); }).catch(function () { }); });
  },
  lost: function (q) {
    UI.modal({ judul: 'Tandai Lost', sub: q.nomor, isi: '<div class="form">' + UI.bidang('Alasan lost', UI.pilih('pilihan', ['Harga terlalu tinggi', 'Kalah dengan kompetitor', 'Proyek dibatalkan / ditunda', 'Tidak ada respon', 'Lainnya'], '', '-- Pilih alasan --')) +
      UI.bidang('Keterangan', UI.input('ket', '')) + '</div>',
      tombol: [{ label: 'Batal' }, { label: 'Tandai Lost', kelas: 'merah', aksi: function (m, b) {
        var d = UI.dataForm(m.el), alasan = [d.pilihan, d.ket].filter(Boolean).join(': ');
        if (!alasan) return UI.tandaiSalah(m.el, { pilihan: 'Pilih atau tulis alasan.' });
        simpanLalu('ql.lost', { id: q.id, alasan: alasan }, b, { modal: m }).catch(function () { });
      } }] });
  },
  hapus: function (q, btn) { UI.konfirmasi('Hapus permanen ' + q.nomor + '?', { bahaya: true, label: 'Hapus permanen' }).then(function (y) { if (y) simpanLalu('ql.hapus', { id: q.id }, btn).catch(function () { }); }); },
  turunPO: function (id, btn) { UI.konfirmasi('PO untuk tahap kontrak ini sudah diterima? Tahap akan berstatus Won dan masuk buku bulan berjalan.', { label: 'Ya, Turun PO' }).then(function (y) { if (y) simpanLalu('ql.turunPO', { id: id }, btn).catch(function () { }); }); },

  /* Deal / Won + kelola 4 dokumen terkunci */
  deal: function (q) {
    var won = q.status === 'Won', approver = Sesi.hak('approverDok');
    var tampil = function (kunci) {
      return SLOT_DOK.map(function (s) {
        var url = q[s[1]], k = 'QL:' + q.id + ':' + s[0], e = kunci[k], terkunci = url && !approver && !(e && e.status === 'APPROVED');
        var status = !url ? '<span class="lencana">Belum ada</span>' : terkunci ? '<span class="lencana">' + ikon('kunci') + ' Terkunci</span>' + (e && e.status === 'PENDING' ? ' <span class="lencana kuning">Menunggu izin</span>' : '')
          : '<span class="lencana hijau">' + ikon('bukaKunci') + (approver && url && !(e && e.status === 'APPROVED') ? ' Bisa diganti (approver)' : ' Izin ganti 1x') + '</span>';
        return '<div class="slot ' + (terkunci ? 'terkunci' : '') + '"><div class="isi-penuh"><div class="tebal">' + esc(s[2]) + '</div><div style="margin-top:4px" class="baris">' + status + linkDok(url, 'Lihat') + '</div></div>' +
          (terkunci ? (e && e.status === 'PENDING' ? '' : '<button class="btn kecil" data-minta="' + s[0] + '">Minta izin ganti</button>')
            : '<input type="file" class="in" style="max-width:260px" data-slot="' + s[0] + '" accept="application/pdf,image/*,.pdf">' + (url ? '<label class="kecil redup"><input type="checkbox" data-kosong="' + s[0] + '"> kosongkan</label>' : '')) + '</div>';
      }).join('');
    };
    var m = UI.modal({ judul: won ? 'Kelola Dokumen Deal' : 'Deal / Won', sub: q.nomor, lebar: true, isi: '<p class="redup" style="margin-top:0">' + esc(q.company) + '</p><div class="form">' +
      UI.bidang('Nilai DPP deal', inputRupiah('dpp', q.dpp), { bantu: 'Kosongkan bila sama dengan nilai penawaran.' }) + UI.bidang('Status PPN', UI.pilih('statusPpn', STATUS_PPN, q.statusPpn || STATUS_PPN[0][0])) +
      '<div class="penuh pratinjau" data-pratinjau></div>' +
      (won || !Sesi.hak('backdate') ? '' : UI.bidang('Tanggal Won', UI.input('tanggalWon', '', { tipe: 'date' }), { bantu: 'Kosongkan = hari ini. Isi untuk pekerjaan lampau.' })) +
      (won ? '' : UI.bidang('Pola kontrak', UI.pilih('polaKontrak', POLA_KONTRAK, 'SINGLE')) + UI.bidang('Jumlah tahap', UI.input('jumlahTahap', '1', { tipe: 'number', attr: ' min="1" max="24"' }), { bantu: 'Untuk kontrak berkala: tahap 2 dst. otomatis dijadwalkan.' })) +
      '<fieldset class="penuh"><legend>Termin pembayaran</legend><div class="penuh" data-termin></div></fieldset>' +
      '<div class="penuh"><label>Dokumen deal (otomatis terkunci setelah diunggah)</label><div data-slot-akar style="display:grid;gap:8px">' + tampil(petaKunciQL()) + '</div></div>' +
      UI.bidang('Rincian multi lokasi / cerobong (opsional)', UI.area('subText', '', { ph: 'Satu baris per lokasi/cerobong. Kosongkan bila tidak berubah.', baris: 3 }), { penuh: true }) +
      UI.bidang('Siklus regulasi', UI.pilih('siklus', SIKLUS, '', 'Otomatis sesuai kategori')) + UI.bidang('Rincian uji', UI.input('rincianUji', '')) + '</div>',
      tombol: [{ label: 'Batal' }, { label: won ? 'Simpan dokumen' : 'Simpan Deal (Won)', kelas: 'hijau', aksi: function (m, b) {
        var salahT = form.periksa(); if (salahT) { $('[data-termin]', m.el).scrollIntoView({ block: 'center' }); return UI.toast(salahT, 'peringatan'); }
        var d = UI.dataForm(m.el), files = {}, kos = [], tugas = [];
        $$('[data-slot]', m.el).forEach(function (inp) { if (inp.files && inp.files[0]) tugas.push(UI.berkas(inp).then(function (f) { files[inp.getAttribute('data-slot')] = f; })); });
        $$('[data-kosong]', m.el).forEach(function (c) { if (c.checked) kos.push(c.getAttribute('data-kosong')); });
        UI.proses(b, function () { return Promise.all(tugas); }).then(function () {
          var p = { id: q.id, dpp: d.dpp ? angka(d.dpp) : '', statusPpn: d.statusPpn, files: files, kosongkan: kos };
          if (!won || form.berubah()) { p.termin = { ver: tm.ver, rows: form.rows(), alasan: form.alasan() }; p.skemaBayar = teksTermin_(form.rows()); }
          if (!won) { p.polaKontrak = d.polaKontrak; p.jumlahTahap = d.jumlahTahap; if (d.tanggalWon) p.tanggalWon = d.tanggalWon; } else p.kelolaSaja = true;
          if (d.subText) { p.subText = d.subText; p.siklus = d.siklus; p.rincianUji = d.rincianUji; }
          if (!won && !Object.keys(files).length && !q.linkPo && !q.linkSpk) {
            return UI.konfirmasi('Belum ada bukti PO / SPK yang diunggah. Tetap simpan sebagai Won? Dokumen bisa disusulkan nanti.', { label: 'Tetap simpan' }).then(function (y) { if (y) return simpanLalu('ql.deal', p, b, { modal: m }); });
          }
          return simpanLalu('ql.deal', p, b, { modal: m });
        }).catch(function (e) { if (e && !e.ditampilkan) UI.galat(e); });
      } }] });
    var tm = terminDariQL(q), form = TerminForm($('[data-termin]', m.el), { rows: tm.rows, kunci: (tm.bayar || {}).t, kira: tm.kira, teksLama: tm.teks || (tm.kira ? intiSkema_(q.skema) : ''), log: tm.log, alasan: won,
      total: function () { return totalPpn($('[name=dpp]', m.el).value || q.dpp, $('[name=statusPpn]', m.el).value); } });
    pasangRupiah(m.el, function () { pratinjauPpn(m); form.segar(); }); pratinjauPpn(m);
    m.el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-minta]'); if (!t) return;
      var s = SLOT_DOK.filter(function (x) { return x[0] === t.getAttribute('data-minta'); })[0];
      DokKunci.minta({ targetType: 'QL', targetId: q.id, docSlot: s[0], docLabel: s[2], nomor: q.nomor, company: q.company, currentUrl: q[s[1]] }, function () {
        Q('dok.kunciList', {}, { paksa: true }).then(function () { $('[data-slot-akar]', m.el).innerHTML = tampil(petaKunciQL()); });
      });
    });
  },
  edit: function (q) {
    var won = q.status === 'Won';
    var m = UI.modal({ judul: won ? 'Edit QL / Sesuaikan Titik (BAS)' : 'Edit Penawaran', sub: q.nomor, lebar: true, isi: '<div class="form">' +
      UI.bidang('Nama perusahaan', UI.input('company', q.company), { penuh: true }) + UI.bidang('Nama konsultan', UI.input('konsultan', q.konsultan)) +
      UI.bidang('Nilai DPP' + (won ? ' realisasi' : ''), inputRupiah('dpp', q.dpp)) + UI.bidang('Status PPN', UI.pilih('statusPpn', STATUS_PPN, q.statusPpn || STATUS_PPN[0][0])) +
      '<div class="pratinjau" data-pratinjau></div>' +
      (won ? UI.bidang('Alasan penyesuaian (BAS)', UI.input('alasanTitik', '', { ph: 'Mis. Penambahan 2 titik sesuai BAS' }), { penuh: true, bantu: (q.dppAwal ? 'DPP awal: ' + rp(q.dppAwal) + '. ' : '') + (q.catatanTitik ? esc(q.catatanTitik) : '') }) : '') +
      UI.bidang('Rincian lokasi / cerobong', UI.area('subText', '', { ph: q.lokasi ? 'Saat ini: ' + q.lokasi + '\n(kosongkan bila tidak diubah)' : 'Satu baris per lokasi', baris: 3 }), { penuh: true }) + '</div>',
      tombol: [{ label: 'Batal' }, { label: 'Simpan', kelas: 'utama', aksi: function (m, b) {
        var d = UI.dataForm(m.el), p = { id: q.id, company: d.company, konsultan: d.konsultan, dpp: angka(d.dpp) || '', statusPpn: d.statusPpn };
        if (won) p.alasanTitik = d.alasanTitik;
        if (d.subText) p.subText = d.subText;
        simpanLalu('ql.edit', p, b, { modal: m }).catch(function () { });
      } }] });
    pasangRupiah(m.el, function () { pratinjauPpn(m); }); pratinjauPpn(m);
    UI.saran($('[name=konsultan]', m.el), { daftar: function () { return saranQL().then(function (d) { return d.kons.map(function (n) { return { n: n, sub: 'Konsultan' }; }); }); } });
  },
  detail: function (q) {
    var sensor = Sesi.hak('sensorHarga');
    var info = [['Perusahaan', esc(q.company)], ['Konsultan', esc(q.konsultan || '-')], ['Kategori', esc(q.kategori)], ['Sales', esc(q.sales) + ' · ' + esc(q.cabang || '')],
      ['Tanggal', tglId(q.tanggal, true)], ['Status', lencanaStatus(q.status) + (q.revisiKe ? ' <span class="lencana">Revisi ' + q.revisiKe + '</span>' : '')]];
    if (!sensor) info.push(['Nilai', rp(q.total) + ' <span class="redup kecil">(DPP ' + rp(q.dpp) + ', ' + esc(q.statusPpn || '-') + ')</span>']);
    if (q.status === 'Won') info.push(['Bulan buku', namaBulanBuku(q.bulanBuku)], ['Skema', esc(q.skema || '-')]);
    if (!sensor && q.termin && q.termin.rows.length > 1) info.push(['Termin', q.termin.rows.map(function (r) { var s = stTermin_(q.termin.bayar, r.id); return esc(teksTermin_([r])) + ' <span class="lencana ' + (s === 'Lunas' ? 'hijau' : s === 'Terkirim' ? 'biru' : '') + '">' + esc(s === 'Belum' ? 'Belum ditagih' : s === 'Terkirim' ? 'Invoice terkirim' : s) + '</span>'; }).join('<br>')]);
    if (q.lokasi) info.push(['Lokasi / cerobong', esc(q.lokasi)]);
    if (q.alasanLost) info.push(['Alasan lost', esc(q.alasanLost)]);
    if (q.basBerubah) info.push(['Titik BAS', '<span class="lencana kuning">Perlu penyesuaian</span> ' + esc(q.catatanTitik || q.statusTitik || '')]);
    var md = UI.modal({ judul: 'Detail Penawaran', sub: q.nomor, lebar: true, isi: '<table class="tb"><tbody>' + info.map(function (r) { return '<tr><td class="redup" style="width:170px">' + r[0] + '</td><td>' + r[1] + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<div class="baris" style="margin:14px 0">' + (q.rabId ? '<a class="btn kecil lembut" href="#/rab?ed=' + encodeURIComponent(q.rabId) + '" data-tutup-modal>' + ikon('calc') + ' Rincian RAB</a>' : '') + SLOT_DOK.map(function (s) { return linkDok(q[s[1]], s[2]); }).join('') + '</div>' +
      (q.catatan ? '<label class="kecil redup tebal">Riwayat follow-up</label><div class="riwayat">' + esc(q.catatan) + '</div>' : ''), tombol: [{ label: 'Tutup' }] });
    md.el.addEventListener('click', function (e) { if (e.target.closest('[data-tutup-modal]')) md.tutup(); });
  }
};

/* Kunci dokumen: minta izin (sales) & tinjau (approver). */
var DokKunci = {
  /* Langsung ke tempat unggah dokumen yang sudah diizinkan: tahap pekerjaannya, atau dokumen QL-nya. */
  bukaDokumen: function (e) {
    var slot = String(e.docSlot).split('#')[0];
    if (e.targetType === 'JOB') {
      var tahap = { JOB_SAMPLING: 'REGISTRASI', JOB_LHUS: 'LAB', JOB_FPPS: 'REPORTING', JOB_DRAFT_LHU: 'REPORTING', JOB_FINAL_LHU: 'REPORTING', JOB_INVOICE: 'FINANCE', JOB_RESI: 'FINANCE', JOB_BAYAR: 'FINANCE' }[slot];
      return Q('tracking.list', {}).then(function () { var j = JobAksi.cari(e.targetId); if (!j) throw new ApiError('VALIDATION', 'Pekerjaan ' + e.nomor + ' tidak ditemukan.'); JobAksi.buka(j, tahap); }).catch(UI.galat);
    }
    return cariDi('ql.list', {}, e.targetId).then(function (q) {
      if (q.status === 'Won') return QLAksi.deal(q);
      HST.ql = { cari: q.nomor, status: 'ALL', kat: 'ALL', sales: 'ALL', bulan: 'ALL' }; Router.ke('rab');
    }).catch(UI.galat);
  },
  minta: function (o, selesai) {
    UI.modal({ judul: 'Minta Izin Ganti Dokumen', sub: o.nomor, isi: '<p class="redup" style="margin-top:0">' + esc(o.docLabel) + ' · ' + esc(o.company) + '</p><div class="form">' +
      UI.bidang('Alasan', UI.input('reason', '', { ph: 'Mis. salah upload / revisi PO dari klien' }), { penuh: true, wajib: true }) + '</div>',
      tombol: [{ label: 'Batal' }, { label: 'Kirim permintaan', kelas: 'utama', aksi: function (m, b) {
        if (!UI.wajib(m.el, ['reason'])) return;
        var p = Object.assign({}, o, { reason: UI.dataForm(m.el).reason });
        UI.proses(b, function () { return T('dok.mintaIzin', p); }).then(function (r) { m.tutup(); UI.toast(r.pesan, 'ok'); if (selesai) selesai(); }, UI.galat);
      } }] });
  },
  tinjau: function () {
    Q('dok.kunciList', {}, { paksa: true }).then(function (daftar) {
      var tunggu = daftar.filter(function (e) { return e.status === 'PENDING'; });
      var m = UI.modal({ judul: 'Permintaan Buka Kunci Dokumen', lebar: true, isi: tunggu.length ? '<div style="display:grid;gap:10px">' + tunggu.map(function (e) {
        return '<div class="slot"><div class="isi-penuh"><div class="tebal">' + esc(e.docLabel) + ' · <span class="mono">' + esc(e.nomor) + '</span></div><div class="kecil redup">' + esc(e.company) + ' · oleh ' + esc(e.requesterName) + ' (' + esc(e.branch || '') + ') · ' + tglId(e.requestedAt, true) + '</div>' +
          '<div class="kecil">Alasan: ' + esc(e.reason) + '</div></div>' + linkDok(e.currentUrl, 'Dokumen saat ini') +
          '<button class="btn kecil merah" data-putus="REJECTED" data-k="' + esc(e.reqKey) + '">Tolak</button><button class="btn kecil hijau" data-putus="APPROVED" data-k="' + esc(e.reqKey) + '">Izinkan 1x</button></div>';
      }).join('') + '</div>' : UI.kosong('Tidak ada permintaan yang menunggu.'), tombol: [{ label: 'Tutup' }] });
      m.el.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-putus]'); if (!b) return;
        UI.proses(b, function () { return T('dok.putuskan', { reqKey: b.getAttribute('data-k'), keputusan: b.getAttribute('data-putus') }, { sesudah: [['auth.boot', {}]] }); }).then(function (r) {
          UI.toast(r.pesan, 'ok'); b.closest('.slot').remove();
          var bb = Data.c[Data.kunci('auth.boot', {})]; if (bb) { Sesi.terapkanBoot(bb.d); Shell.gambarMenu(); }
          if (Router.ctx) Router.ctx.muatUlang();
        }, UI.galat);
      });
    }, UI.galat);
  }
};

function lencanaApr(q) {
  if (q.aprStatus === 'Disetujui') return '<span class="lencana hijau">disetujui</span>';
  if (q.aprStatus === 'Menunggu') return '<span class="lencana kuning">menunggu approval</span>';
  if (q.aprStatus === 'Ditolak') return '<span class="lencana merah">approval ditolak</span>';
  return '<span class="lencana ' + (q.aprTier === 2 ? 'merah' : 'kuning') + '">perlu approval</span>';
}
/* Kartu untuk approver: penawaran yang menunggu keputusannya (dari data daftar, 0 panggilan tambahan). */
function htmlTungguApr(data) {
  var lv = (Sesi.boot && Sesi.boot.hak && Sesi.boot.hak.approvalHarga) || 0; if (!lv) return '';
  var saya = String(Sesi.me && Sesi.me.nama || '').toUpperCase();
  var d = data.filter(function (q) { return q.rabId && q.status === 'Draft' && q.aprStatus === 'Menunggu' && q.aprTier <= lv && (lv >= 2 || String(q.sales).toUpperCase() !== saya); });
  if (!d.length) return '';
  return '<div class="kartu isi peringatan" style="margin-bottom:14px"><div class="tebal" style="margin-bottom:6px">' + ikon('kunci') + ' ' + d.length + ' penawaran menunggu approval Anda</div>' +
    d.slice(0, 8).map(function (q) { return '<a class="baris antara kecil" style="padding:4px 0" href="#/rab?ed=' + encodeURIComponent(q.rabId) + '"><span><span class="mono">' + esc(q.nomor) + '</span> · ' + esc(q.company) + ' · ' + esc(q.sales) + '</span><span class="tebal">' + (q.total ? rp(q.total) : '') + ' ›</span></a>'; }).join('') + '</div>';
}

Router.daftar('ql', {
  muat: function () { return [['ql.list', {}], ['dok.kunciList', {}]]; },
  render: function (ctx) {
    var s = st('ql', { cari: '', status: 'AKTIF', kat: 'ALL', sales: 'ALL', bulan: 'ALL' }), sensor = Sesi.hak('sensorHarga');
    return Promise.all([Q('ql.list', {}), Q('dok.kunciList', {})]).then(function (h) {
      if (ctx.basi()) return;
      var data = h[0], kunci = {}; h[1].forEach(function (e) { kunci[e.reqKey] = e; });
      Data.prefetch([['ql.saran', {}]]);
      var bb = bulanBukuIni(), n = { AKTIF: 0, Draft: 0, Terkirim: 0, Won: 0, 'Jadwal Kontrak': 0, Lost: 0, ALL: 0 }, nilai = { kirim: 0, won: 0, nWon: 0 };
      var adaBulan = {}; data.forEach(function (q) { var b = bulanQL(q); if (b) adaBulan[b] = 1; });
      var opsiBulan = Object.keys(adaBulan).sort().reverse().map(function (b) { return [b, namaBulanBuku(b)]; });
      var dasar = data.filter(function (q) {
        if (s.sales !== 'ALL' && String(q.sales).toLowerCase() !== s.sales.toLowerCase()) return false;
        if (s.kat !== 'ALL' && q.kategori !== s.kat) return false;
        if (s.bulan !== 'ALL' && bulanQL(q) !== s.bulan) return false;
        return cocokCari(q, s.cari, ['nomor', 'company', 'konsultan', 'sales', 'lokasi']);
      });
      dasar.forEach(function (q) {
        n.ALL++; if (n[q.status] !== undefined) n[q.status]++;
        if (q.status === 'Draft' || q.status === 'Terkirim') n.AKTIF++;
        if (q.status === 'Terkirim') nilai.kirim += q.total;
        if (q.status === 'Won' && q.bulanBuku === bb) { nilai.won += q.dpp; nilai.nWon++; }
        if (q.status === 'Won') { nilai.wonSaring = (nilai.wonSaring || 0) + q.dpp; nilai.nWonSaring = (nilai.nWonSaring || 0) + 1; }
      });
      var saring = dasar.filter(function (q) { return s.status === 'ALL' ? q.status !== 'Digantikan' : s.status === 'AKTIF' ? (q.status === 'Draft' || q.status === 'Terkirim') : q.status === s.status; });
      var html = sensor ? '' : htmlTungguApr(data);
      html += sensor ? '' : '<div class="kisi kisi-4" style="margin-bottom:16px">' +
        '<div class="kartu stat"><div class="lbl">Penawaran aktif (terkirim)</div><div class="nilai">' + rpRingkas(nilai.kirim) + '</div><div class="kecil redup">' + n.Terkirim + ' QL</div></div>' +
        '<div class="kartu stat"><div class="lbl">Won bulan buku ' + namaBulanBuku(bb) + ' (DPP)</div><div class="nilai" style="color:var(--hijau)">' + rpRingkas(nilai.won) + '</div><div class="kecil redup">' + nilai.nWon + ' deal</div></div>' +
        '<div class="kartu stat"><div class="lbl">Draft belum dikirim</div><div class="nilai">' + n.Draft + '</div></div>' +
        '<div class="kartu stat"><div class="lbl">Jadwal kontrak berkala</div><div class="nilai">' + n['Jadwal Kontrak'] + '</div></div></div>';
      html += '<div class="alat"><div class="cari">' + ikon('cari') + '<input class="in" data-cari placeholder="Cari nomor QL, perusahaan, konsultan..." value="' + esc(s.cari) + '"></div>' +
        '<select class="in ringkas" data-f="bulan" title="Won: bulan tutup buku · lainnya: bulan QL dibuat">' + opsiBulanHtml(opsiBulan, s.bulan) + '</select>' +
        '<select class="in ringkas" data-f="kat">' + UI.pilihan([['ALL', 'Semua kategori']].concat(KATEGORI_QL), s.kat) + '</select>' + filterSalesHtml(s.sales) +
        (Sesi.hak('approverDok') ? '<button class="btn" data-aksi="tinjau">' + ikon('kunci') + ' Izin dokumen' + (Sesi.boot.badge && Sesi.boot.badge.pending ? ' <span class="lencana merah">' + Sesi.boot.badge.pending + '</span>' : '') + '</button>' : '') +
        '<button class="btn utama" data-aksi="baru">' + ikon('plus') + ' Buat Penawaran</button></div>' +
        '<div style="margin-bottom:12px">' + pilPil([['AKTIF', 'Aktif', n.AKTIF], ['Terkirim', 'Terkirim', n.Terkirim], ['Draft', 'Draft', n.Draft], ['Won', 'Won', n.Won], ['Jadwal Kontrak', 'Jadwal Kontrak', n['Jadwal Kontrak']], ['Lost', 'Lost', n.Lost], ['ALL', 'Semua', n.ALL]], s.status, 'status') + '</div>' +
        (s.bulan !== 'ALL' && !sensor ? '<div class="kartu" style="margin-bottom:12px;padding:12px 16px">Won <b>' + namaBulanBuku(s.bulan) + '</b>: <b style="color:var(--hijau)">' + rp(nilai.wonSaring || 0) + '</b> DPP dari <b>' + (nilai.nWonSaring || 0) + '</b> deal' +
          (s.status !== 'Won' && n.Won ? ' · <button class="btn kecil hijau" data-aksi="lihat-won">Lihat yang Won</button>' : '') + '<div class="kecil redup">Won dihitung per bulan tutup buku; status lain per bulan QL dibuat. Filter kategori &amp; sales ikut berlaku.</div></div>' : '');
      html += UI.tabelBertahap(ctx, 'utama', saring, function (q) {
        var h = q.status === 'Terkirim' && q.nextAction ? selisihHari(q.nextAction) : null, a = [];
        var milik = String(q.sales).toUpperCase() === String(Sesi.me.nama).toUpperCase() || Sesi.hak('lintasSales');
        var izin = SLOT_DOK.some(function (x) { var e = kunci['QL:' + q.id + ':' + x[0]]; return e && e.status === 'PENDING'; });
        if (milik) {
          if (q.status === 'Draft') a.push('<button class="btn kecil utama" data-aksi="kirim" data-id="' + q.id + '">' + ikon('unggah') + ' Kirim</button>');
          if (q.status === 'Terkirim') a.push('<button class="btn kecil lembut" data-aksi="fu" data-id="' + q.id + '">Follow Up</button><button class="btn kecil hijau" data-aksi="deal" data-id="' + q.id + '">Deal</button><button class="btn kecil" data-aksi="revisi" data-id="' + q.id + '" title="Buat revisi">Revisi</button>');
          if (q.status === 'Draft' || q.status === 'Terkirim') a.push('<button class="btn kecil merah" data-aksi="lost" data-id="' + q.id + '">Lost</button>');
          if (q.status === 'Won') a.push('<button class="btn kecil" data-aksi="deal" data-id="' + q.id + '">' + ikon('kunci') + ' Dokumen</button><button class="btn kecil ' + (q.basBerubah ? 'lembut' : '') + '" data-aksi="edit" data-id="' + q.id + '">' + (q.basBerubah ? '⚠️ Sesuaikan BAS' : ikon('edit')) + '</button>');
          if (q.status === 'Jadwal Kontrak') a.push('<button class="btn kecil hijau" data-aksi="po" data-id="' + q.id + '">Turun PO</button>');
          if (q.status === 'Draft') a.push(q.rabId ? '<button class="btn kecil lembut" data-aksi="rab" data-id="' + q.id + '">' + ikon('calc') + ' Buka RAB</button>' : '<button class="btn kecil" data-aksi="edit" data-id="' + q.id + '">' + ikon('edit') + '</button>');
          else if (q.rabId) a.push('<button class="btn kecil" data-aksi="rab" data-id="' + q.id + '" title="Lihat rincian RAB">' + ikon('calc') + '</button>');
        }
        if (Sesi.hak('hapusQL')) a.push('<button class="btn kecil merah" data-aksi="hapus" data-id="' + q.id + '">' + ikon('hapus') + '</button>');
        return '<tr class="klik ' + (h !== null ? (h < 0 ? 'telat' : h === 0 ? 'hari-ini' : '') : '') + '" data-aksi="buka" data-id="' + q.id + '">' +
          '<td><div class="mono tebal">' + esc(q.nomor) + '</div><div class="sub">' + tglId(q.tanggal) + (q.rabId ? ' <span class="lencana biru">' + (q.rabTipe === 'Tender' ? 'Tender' : 'RAB') + '</span>' : '') +
          (q.rabId && q.status === 'Draft' && q.aprTier ? ' ' + lencanaApr(q) : '') + '</div>' + chipDok(q) + '</td>' +
          '<td><div class="judul">' + esc(q.company) + '</div><div class="sub">' + esc([q.konsultan ? 'via ' + q.konsultan : '', q.lokasi].filter(Boolean).join(' · ')) + '</div></td>' +
          '<td data-l="Kategori"><span class="lencana">' + esc(q.kategori) + '</span></td>' +
          (sensor ? '' : '<td data-l="Nilai"><div class="tebal">' + (q.total ? rp(q.total) : '-') + '</div><div class="sub">' + (q.status === 'Won' ? 'Buku ' + namaBulanBuku(q.bulanBuku) : esc(q.statusPpn || '')) + '</div></td>') +
          '<td data-l="Status">' + lencanaStatus(q.status) + (q.revisiKe ? ' <span class="lencana">R' + q.revisiKe + '</span>' : '') + (q.followUp ? '<div class="sub">FU ' + q.followUp + 'x</div>' : '') +
          (h !== null ? '<div>' + lencanaHari(h) + '</div>' : '') + (izin ? '<div><span class="lencana kuning">' + ikon('kunci') + ' izin diminta</span></div>' : '') + (q.basBerubah ? '<div><span class="lencana kuning">BAS berubah</span></div>' : '') + '</td>' +
          '<td data-l="Sales">' + esc(q.sales) + '</td><td><div class="aksi">' + a.join('') + '</div></td></tr>';
      }, ['Nomor QL', 'Perusahaan', 'Kategori'].concat(sensor ? [] : ['Nilai']).concat(['Status', 'Sales', '']), { kosong: 'Tidak ada penawaran yang cocok.' });
      ctx.el.innerHTML = html;
      pasangAlat(ctx, s);
      var cari = function (id) { return data.filter(function (q) { return q.id === id; })[0]; };
      ctx.on('click', 'tr[data-aksi="buka"]', function (tr, e) { if (e.target.closest('a,button')) return; QLAksi.detail(cari(tr.getAttribute('data-id'))); });
      ctx.aksi('baru', function () { buatPenawaran(); });
      ctx.aksi('lihat-won', function () { s.status = 'Won'; s.n_utama = 60; ctx.muatUlang(); });
      ctx.aksi('rab', function (id) { var q = cari(id); if (q && q.rabId) Router.ke('rab', { ed: q.rabId }); });
      ctx.aksi('tinjau', function () { DokKunci.tinjau(); });
      ctx.aksi('kirim', function (id) { QLAksi.kirim(cari(id)); });
      ctx.aksi('fu', function (id) { QLAksi.followUp(cari(id)); });
      ctx.aksi('deal', function (id) { QLAksi.deal(cari(id)); });
      ctx.aksi('revisi', function (id, b) { QLAksi.revisi(cari(id), b); });
      ctx.aksi('lost', function (id) { QLAksi.lost(cari(id)); });
      ctx.aksi('edit', function (id) { QLAksi.edit(cari(id)); });
      ctx.aksi('po', function (id, b) { QLAksi.turunPO(id, b); });
      ctx.aksi('hapus', function (id, b) { QLAksi.hapus(cari(id), b); });
    });
  }
});
