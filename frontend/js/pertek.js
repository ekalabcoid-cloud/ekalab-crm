/* PERTEK — persetujuan teknis milik satu perusahaan: parameter dan baku mutunya berbeda di tiap customer.
 * Diisi dari form penawaran (boleh menyalin regulasi yang mendasarinya), langsung bisa dipakai, lalu Manajer Teknis mencocokkan salinannya dengan dokumen di Master Data (isi pertek sendiri sudah disetujui regulator).
 * Di master, pertek adalah regulasi yang punya Perusahaan, dan hanya muncul di penawaran untuk perusahaan itu. */
var Pertek = {
  STATUS: { Menunggu: ['kuning', 'belum dicocokkan dengan dokumen'], Disetujui: ['hijau', 'sudah cocok dengan dokumen'], Perbaiki: ['merah', 'perlu dibetulkan'] },
  tersedia: function () { return !!Pen.E.M.pertek; },
  kunci: function (s) { return String(s || '').toLowerCase().split('[via')[0].replace(/[^a-z0-9]+/g, ' ').split(' ').filter(function (k) { return k && ['pt', 'cv', 'ud', 'tbk'].indexOf(k) < 0; }).join(' '); },
  /* perusahaan di penawaran ini: pelanggan dan end-user di daftar lokasi */
  perusahaan: function () {
    var q = Pen.E.q, lihat = {};
    return [q.Nama_Pelanggan].concat((q.lokasi || []).map(function (l) { return l.company; })).map(function (n) { return String(n || '').trim(); }).filter(function (n) { var k = Pertek.kunci(n); if (!k || lihat[k]) return false; lihat[k] = 1; return true; });
  },
  cocok: function (r) { var k = Pertek.kunci(r.Perusahaan); return !r.Perusahaan || Pertek.perusahaan().some(function (n) { return Pertek.kunci(n) === k; }); },
  reg: function (id) { return Pen.E.M.regulasi.filter(function (r) { return r.ID_Regulasi === id; })[0]; },
  /* baris di bawah pilihan regulasi: status pertek yang dipakai, atau tawaran memakai/mengisi pertek */
  html: function (it, k) {
    if (!Pertek.tersedia()) return '';
    var r = Pertek.reg(it.ID_Regulasi), kunci = Pen.terkunci(), b = function (h) { return '<div class="baris kecil baris-pertek">' + h + '</div>'; };
    if (r && r.Perusahaan) {
      var s = Pertek.STATUS[r.Status_Pertek] || Pertek.STATUS.Disetujui, boleh = !kunci && r.Status_Pertek !== 'Disetujui' && r.Status_Pertek && (r.Dibuat_Oleh === Sesi.me.nama || Sesi.hak('lintasSales'));
      return b('<span class="lencana ' + s[0] + '">' + s[1] + '</span><span class="redup">Pertek milik ' + esc(r.Perusahaan) + '</span>' + (boleh ? '<button type="button" class="btn mini" data-aksi="pertek" data-id="' + k + '|' + esc(r.ID_Regulasi) + '">' + ikon('edit') + ' Ubah</button>' : '')) +
        (r.Catatan ? b('<span style="color:var(--merah)">Catatan Manajer Teknis: ' + esc(r.Catatan) + '</span>') : '') +
        (Pertek.cocok(r) ? '' : b('<span style="color:var(--merah)">Nama perusahaan di penawaran ini berbeda dengan pemilik pertek. Periksa lagi sebelum dikirim.</span>'));
    }
    if (kunci) return '';
    var ada = Pen.E.M.regulasi.filter(function (x) { return x.Perusahaan && (!it.Kode_Matriks || x.Kode_Matriks === it.Kode_Matriks) && Pertek.cocok(x); });
    return b(ada.map(function (x) { return '<button type="button" class="btn mini" data-aksi="pertek-pakai" data-id="' + k + '|' + esc(x.ID_Regulasi) + '">Pakai ' + esc(x.Nama_Sheet_LHU) + '</button>'; }).join('') +
      '<button type="button" class="btn mini" data-aksi="pertek" data-id="' + k + '">' + ikon('plus') + ' Pertek customer</button>' + (ada.length ? '' : '<span class="redup">bila customer punya baku mutu sendiri</span>'));
  },
  pasang: function (ctx) {
    ctx.aksi('pertek', function (id) { var p = id.split('|'); Pertek.form(p[0], p[1]); });
    ctx.aksi('pertek-pakai', function (id) { var p = id.split('|'), it = Pen.item(p[0]); it.ID_Regulasi = p[1]; it._manual = false; Pen.pakaiReg(it); });
  },
  salin: function (idReg) { return Pen.paramReg(idReg).map(function (x) { return { id: x.p.ID_Parameter, n: x.p.Nama_Parameter, s: x.p.Satuan, waktu: x.rel[3], bm: x.rel[4], wajib: x.rel[5] === 'Pendukung' ? 'Pendukung' : 'Y' }; }); },
  form: function (k, id) {
    var it = Pen.item(k), M = Pen.E.M, lama = id ? Pertek.reg(id) : null, pts = lama ? [lama.Perusahaan] : Pertek.perusahaan(), asal = lama ? null : Pertek.reg(it.ID_Regulasi);
    if (!pts.length) { UI.toast('Isi dulu nama perusahaan di penawaran.', 'peringatan'); return; }
    if (asal && asal.Perusahaan) asal = null;
    var rows = lama ? Pertek.salin(id) : asal ? Pertek.salin(asal.ID_Regulasi) : [];
    var m = UI.modal({ judul: lama ? 'Ubah pertek' : 'Pertek customer', sub: pts.length === 1 ? pts[0] : 'baku mutu khusus satu perusahaan', lebar: true, isi: '<div class="form">' +
      (pts.length > 1 ? UI.bidang('Pemilik pertek', UI.pilih('perusahaan', pts, pts[0]), { penuh: true }) : '') +
      UI.bidang('Nomor pertek', UI.input('nomor', lama ? lama.Nomor_Pertek : '', { ph: 'sesuai dokumen' }), { wajib: true }) + UI.bidang('Tanggal pertek', UI.input('tanggal', lama ? lama.Tanggal_Pertek || '' : '', { tipe: 'date' })) +
      UI.bidang('Matriks', UI.pilih('matriks', M.matriks.map(function (x) { return [x.Kode_Matriks, x.Nama_Matriks]; }), lama ? lama.Kode_Matriks : it.Kode_Matriks, '-- Pilih --'), { wajib: true }) +
      UI.bidang('Dokumen pertek (PDF)', '<input class="in" type="file" name="berkas" accept="application/pdf,image/*">', { bantu: lama ? 'Kosongkan bila dokumennya tidak berubah.' : 'Opsional, untuk mencocokkan isian dan acuan tim reporting.' }) +
      UI.bidang('Salin parameter dari regulasi', '<input class="in" data-ptk-dasar placeholder="Ketik nama regulasi, mis. Permen LH…">', { penuh: true, bantu: 'Daftar di bawah terisi dari regulasi itu, lalu tinggal ubah baku mutunya sesuai pertek.' }) + '</div><div data-ptk-rows style="margin-top:12px"></div>' +
      '<div class="form" style="margin-top:12px"><div class="penuh"><label>Tambah parameter</label><div class="baris" style="flex-wrap:nowrap"><div class="isi-penuh" style="min-width:0"><input class="in" data-ptk-tambah placeholder="Ketik nama parameter…"></div><button type="button" class="btn kecil" data-ptk-usul>Usulkan baru</button></div><div class="bantu">Tidak ada di daftar? Ketik namanya lalu klik Usulkan baru.</div></div></div>',
      tombol: [{ label: 'Batal' }, { label: ikon('cek') + ' Simpan pertek', kelas: 'utama', aksi: function (m, b) {
        if (!UI.wajib(m.el, ['nomor', 'matriks'])) return;
        if (!rows.length) { UI.toast('Tambahkan minimal satu parameter.', 'galat'); return; }
        var f = UI.dataForm(m.el);
        UI.proses(b, function () {
          return UI.berkas($('[name=berkas]', m.el), 15).then(function (berkas) { return T('pen.pertekSimpan', { id: id || '', perusahaan: f.perusahaan || pts[0], nomor: f.nomor, tanggal: f.tanggal, matriks: f.matriks, file: berkas || undefined, rows: rows.map(function (r) { return { id: r.id, bm: r.bm, waktu: r.waktu, wajib: r.wajib }; }) }); });
        }).then(function (r) {
          var R = r.regulasi; M.regulasi = M.regulasi.filter(function (x) { return x.ID_Regulasi !== R.ID_Regulasi; }).concat([R]); M.regParam = M.regParam.filter(function (x) { return x[0] !== R.ID_Regulasi; }).concat(r.regParam);
          m.tutup(); UI.toast(r.pesan, 'ok'); it.Kode_Matriks = R.Kode_Matriks; it.ID_Regulasi = R.ID_Regulasi; it._manual = false; Pen.pakaiReg(it);
        }, function (e) { UI.galat(e, m.el); });
      } }] });
    var w = $('[data-ptk-rows]', m.el);
    var gambar = function () {
      w.innerHTML = '<div class="wadah-tabel"><table class="tb ed-tb"><thead><tr><th>Parameter</th><th>Satuan</th><th>Baku mutu</th><th>Waktu ukur</th><th></th></tr></thead><tbody>' + (rows.length ? rows.map(function (r, i) {
        var inp = function (f, l, lebar) { return '<input class="in" data-i="' + i + '" data-f="' + f + '" value="' + esc(r[f] || '') + '" aria-label="' + l + ' ' + esc(r.n) + '" style="min-width:' + lebar + 'px">'; };
        return '<tr><td>' + esc(r.n) + (r.wajib === 'Pendukung' ? ' <span class="lencana">pendukung</span>' : '') + '</td><td>' + esc(r.s || '-') + '</td><td>' + inp('bm', 'Baku mutu', 90) + '</td><td>' + inp('waktu', 'Waktu ukur', 90) + '</td><td><button type="button" class="btn mini" data-hapus="' + i + '" aria-label="Hapus ' + esc(r.n) + '">' + ikon('hapus') + '</button></td></tr>';
      }).join('') : '<tr><td colspan="5">' + UI.kosong('Belum ada parameter. Salin dari regulasi atau tambahkan satu per satu.') + '</td></tr>') + '</tbody></table></div>';
    };
    var tambah = function (p) { if (rows.some(function (r) { return r.id === p.ID_Parameter; })) { UI.toast(p.Nama_Parameter + ' sudah ada di daftar.', 'peringatan'); return; } rows.push({ id: p.ID_Parameter, n: p.Nama_Parameter, s: p.Satuan, bm: '', waktu: '', wajib: 'Y' }); gambar(); var x = $('[data-i="' + (rows.length - 1) + '"]', w); if (x) x.focus(); };
    w.addEventListener('input', function (e) { var i = e.target.getAttribute('data-i'); if (i !== null) rows[+i][e.target.getAttribute('data-f')] = e.target.value; });
    w.addEventListener('click', function (e) { var b = e.target.closest('[data-hapus]'); if (b) { rows.splice(+b.getAttribute('data-hapus'), 1); gambar(); } });
    var inT = $('[data-ptk-tambah]', m.el), inD = $('[data-ptk-dasar]', m.el);
    UI.saran(inT, { daftar: function () { return Promise.resolve(M.parameter.map(function (p) { return { n: p.Nama_Parameter, sub: esc([p.Satuan, p.Metode_Analisis].filter(Boolean).join(' · ')), p: p }; })); }, pilih: function (h) { inT.value = ''; tambah(h.p); } });
    UI.saran(inD, { semua: true, kosong: 'Tidak ada regulasi yang cocok.',
      daftar: function () { return Promise.resolve(M.regulasi.filter(function (r) { return r.ID_Regulasi !== id && Pertek.cocok(r); }).map(function (r) { return { n: r.Nama_Sheet_LHU || r.Judul_Regulasi, sub: esc(r.Judul_Regulasi || ''), cari: r.Judul_Regulasi, r: r }; })); },
      pilih: function (h) {
        var isi = Pertek.salin(h.r.ID_Regulasi), mt = $('[name=matriks]', m.el); if (!mt.value) mt.value = h.r.Kode_Matriks;
        var ganti = function () { rows = isi; gambar(); };
        if (!rows.length) ganti(); else UI.konfirmasi('Ganti ' + rows.length + ' parameter yang sudah ada dengan isi "' + h.n + '"?', { judul: 'Salin parameter', label: 'Ganti' }).then(function (y) { if (y) ganti(); else inD.value = ''; });
      } });
    $('[data-ptk-usul]', m.el).addEventListener('click', function (e) {
      var nama = inT.value.trim(); if (!nama) { inT.focus(); UI.toast('Ketik dulu nama parameternya.', 'peringatan'); return; }
      var ada = M.parameter.filter(function (p) { return String(p.Nama_Parameter).toLowerCase() === nama.toLowerCase(); })[0]; if (ada) { inT.value = ''; tambah(ada); return; }
      UI.proses(e.currentTarget, function () { return T('pen.usulParam', { nama: nama, regulasi: 'Pertek ' + (($('[name=nomor]', m.el) || {}).value || '') + ' ' + pts[0] }); }).then(function (r) {
        var p = M.parameter.filter(function (x) { return x.ID_Parameter === r.id; })[0]; if (!p) { p = { ID_Parameter: r.id, Nama_Parameter: nama, Satuan: '', Metode_Analisis: '', Harga_Standar: 0, Aktif: 'Usulan' }; M.parameter.push(p); }
        inT.value = ''; tambah(p); UI.toast('"' + nama + '" diusulkan ke Manajer Teknis.', 'ok');
      }, function (x) { UI.galat(x); });
    });
    gambar();
  }
};
