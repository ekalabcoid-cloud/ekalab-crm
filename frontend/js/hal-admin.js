/* ADMINISTRASI — Ownership Request (alih kepemilikan data) dan Superadmin (akun, handover, pengaturan, mesin AI, log audit). */
var OwnAksi = {
  ajukan: function (company, pemilik) {
    var m = UI.modal({ judul: 'Ajukan alih kepemilikan data', isi: '<div class="form">' +
      UI.bidang('Nama perusahaan / nomor WA', UI.input('company', company || '', { ph: 'Mis. PT Maju Jaya atau 0812…' }), { wajib: true, penuh: true, bantu: 'Manajemen akan meninjau. Bila disetujui, Lead dan Customer perusahaan ini pindah ke nama Anda.' }) +
      (pemilik ? '<div class="penuh banner kuning">' + ikon('users') + ' Saat ini tercatat milik <b>' + esc(pemilik) + '</b>.</div>' : '') + '</div>',
      tombol: [{ label: 'Batal' }, { label: 'Kirim pengajuan', kelas: 'utama', aksi: function (m, b) {
        if (!UI.wajib(m.el, ['company'])) return;
        var d = UI.dataForm(m.el); if (pemilik) d.owner = pemilik;
        UI.proses(b, function () { return T('ownership.ajukan', d, { sesudah: [['ownership.list', {}]] }); }).then(function (r) {
          m.tutup(); UI.toast(r.pesan, 'ok'); if (Router.aktif === 'ownership' && Router.ctx) Router.ctx.muatUlang();
        }, function (e) { if (e.fields) UI.tandaiSalah(m.el, e.fields); UI.galat(e); });
      } }] });
    return m;
  },
  /* dipanggil saat server menolak dengan KONFLIK (data milik sales lain) */
  tawarkan: function (e) {
    var f = (e && e.fields) || {};
    UI.konfirmasi(e.message + '\n\nAjukan alih kepemilikan ke Manajemen sekarang?', { judul: 'Data milik sales lain', label: 'Ajukan Ownership Request' })
      .then(function (y) { if (y) OwnAksi.ajukan(f.perusahaan, f.pemilik); });
  }
};

/* Kop surat dan tanda tangan PDF penawaran: gambar dirapikan di browser, disimpan di folder Drive privat. */
var GambarDok = {
  JENIS: [['KOP', 'Kop surat', 'Gambar satu halaman A4 penuh (JPG atau PNG).'], ['TTD', 'Tanda tangan dan stempel', 'PNG transparan atau foto di kertas putih. Tepi kosong dipotong otomatis.']],
  /* Daftar master penawaran di browser ini memuat pengaturan lama: ambil ulang saat dibuka lagi. */
  lupakan: function () { delete Data.c[Data.kunci('rab.master', {})]; Pen._kop = null; },
  muat: function (el) {
    T('admin.dokGambar', {}).then(function (d) {
      if (!el.isConnected) return;
      el.innerHTML = GambarDok.JENIS.map(function (j) {
        var g = d[j[0]] || {};
        return UI.bidang(j[1], '<div class="kartu isi" style="min-height:120px;display:flex;align-items:center;justify-content:center;background:#fff">' +
          (g.data ? '<img alt="' + j[1] + '" src="data:image/jpeg;base64,' + g.data + '" style="max-width:100%;max-height:' + (j[0] === 'KOP' ? 260 : 110) + 'px">' : '<span class="kecil" style="color:#64748b">' + esc(g.galat || 'Belum diunggah') + '</span>') + '</div>' +
          '<div class="baris" style="margin-top:8px"><input class="in isi-penuh" type="file" accept="image/png,image/jpeg" data-unggah="' + j[0] + '" aria-label="Unggah ' + j[1] + '">' + (g.data ? '<button type="button" class="btn kecil merah" data-buang="' + j[0] + '">Hapus</button>' : '') + '</div>', { bantu: j[2] });
      }).join('');
      $$('[data-unggah]', el).forEach(function (i) { i.addEventListener('change', function () {
        var jenis = i.getAttribute('data-unggah'); if (!i.files[0]) return; i.disabled = true;
        GambarDok.rapikan(i.files[0], jenis).then(function (b64) { return T('admin.dokGambarSimpan', { jenis: jenis, data: b64 }); })
          .then(function (r) { UI.toast(r.pesan, 'ok'); GambarDok.lupakan(); GambarDok.muat(el); }).catch(function (e) { i.disabled = false; i.value = ''; UI.galat(e); });
      }); });
      $$('[data-buang]', el).forEach(function (t) { t.addEventListener('click', function () {
        UI.konfirmasi('Penawaran berikutnya akan dicetak tanpa gambar ini.', { judul: 'Hapus gambar?', label: 'Hapus', bahaya: true }).then(function (y) {
          if (y) UI.proses(t, function () { return T('admin.dokGambarSimpan', { jenis: t.getAttribute('data-buang'), hapus: true }); }).then(function (r) { UI.toast(r.pesan, 'ok'); GambarDok.lupakan(); GambarDok.muat(el); }).catch(function (e) { UI.galat(e); });
        });
      }); });
    }).catch(function (e) { if (el.isConnected) el.innerHTML = '<div class="kecil redup penuh">Bagian ini tersedia setelah backend diperbarui ke versi terbaru. (' + esc(e.message) + ')</div>'; });
  },
  /* Hasil: JPEG base64 di atas putih. Kop: 1240 px lebar A4. Tanda tangan: dipotong sampai tepi goresan, maksimal 700 px. */
  rapikan: function (f, jenis) {
    return new Promise(function (ok, gagal) {
      var img = new Image(), url = URL.createObjectURL(f);
      img.onerror = function () { gagal(new ApiError('VALIDATION', 'Gambar tidak bisa dibaca. Pilih berkas JPG atau PNG.')); };
      img.onload = function () {
        var kop = jenis === 'KOP', rasio = img.width / img.height, hasil, b;
        if (kop && (rasio < 0.66 || rasio > 0.76)) return gagal(new ApiError('VALIDATION', 'Kop surat harus gambar satu halaman A4 tegak, bukan potongan bagian atas saja.'));
        var gambar = function (sx, sy, sl, st, l, t) {
          var k = document.createElement('canvas'), x = k.getContext('2d'); k.width = Math.round(l); k.height = Math.round(t);
          x.fillStyle = '#fff'; x.fillRect(0, 0, k.width, k.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, sx, sy, sl, st, 0, 0, k.width, k.height); return k;
        };
        if (kop) hasil = gambar(0, 0, img.width, img.height, 1240, 1754);
        else {
          var s1 = Math.min(1, 1000 / Math.max(img.width, img.height)), k = gambar(0, 0, img.width, img.height, img.width * s1, img.height * s1), d = k.getContext('2d').getImageData(0, 0, k.width, k.height).data;
          var x0 = k.width, y0 = k.height, x1 = -1, y1 = -1;
          for (var y = 0; y < k.height; y++) for (var x = 0; x < k.width; x++) {
            var n = (y * k.width + x) * 4;
            if (Math.min(d[n], d[n + 1], d[n + 2]) < 170) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
          }
          if (x1 < 0) return gagal(new ApiError('VALIDATION', 'Tidak ada goresan yang terbaca di gambar ini.'));
          x0 = Math.max(0, x0 - 4); y0 = Math.max(0, y0 - 4); x1 = Math.min(k.width, x1 + 5); y1 = Math.min(k.height, y1 + 5);
          var s2 = Math.min(1, 700 / (x1 - x0));
          hasil = gambar(x0 / s1, y0 / s1, (x1 - x0) / s1, (y1 - y0) / s1, (x1 - x0) * s2, (y1 - y0) * s2);
        }
        URL.revokeObjectURL(url);
        for (var mutu = 0.88; mutu > 0.4; mutu -= 0.1) { b = hasil.toDataURL('image/jpeg', mutu).split(',')[1]; if (b.length * 0.75 < (kop ? 390 : 140) * 1024) break; }
        ok(b);
      };
      img.src = url;
    });
  }
};

/* Kapasitas Google Drive akun pemasang dan isi database Sheets. */
var Kapasitas = {
  gb: function (b) { var g = b / 1073741824; return (g >= 1024 ? (g / 1024).toFixed(2) + ' TB' : g >= 1 ? g.toFixed(1) + ' GB' : Math.round(b / 1048576) + ' MB').replace('.', ','); },
  meter: function (p, label) { return '<div class="meter-k ' + (p >= 90 ? 'merah' : p >= 75 ? 'kuning' : '') + '" role="img" aria-label="' + esc(label) + '"><i style="width:' + Math.max(1, Math.min(100, p)).toFixed(1) + '%"></i></div>'; },
  html: function (d) {
    var p = d.batas ? d.terpakai / d.batas * 100 : 0, ps = d.sel === null ? 0 : d.sel / d.selMaks * 100, pr = function (v) { return (v < 1 && v > 0 ? '<1' : String(Math.round(v))) + '%'; };
    var h = '<div class="kisi kisi-2"><div class="kartu isi"><h3 style="margin-top:0">' + ikon('file') + ' Google Drive</h3>';
    if (d.terpakai === null) h += '<p class="redup">Kapasitas tidak bisa dibaca. (' + esc(d.galatDrive || '') + ')</p>';
    else if (!d.batas) h += '<div class="nilai-k">' + this.gb(d.terpakai) + '</div><p class="redup">terpakai. Google tidak memberi angka batas untuk akun ini.</p>';
    else h += '<div class="nilai-k">' + this.gb(d.terpakai) + ' <span>dari ' + this.gb(d.batas) + '</span></div>' + this.meter(p, pr(p) + ' terpakai') + '<p style="margin:8px 0 0"><b>' + pr(p) + '</b> terpakai, sisa <b>' + this.gb(Math.max(0, d.batas - d.terpakai)) + '</b>.</p>' +
      (p >= 75 ? '<div class="banner ' + (p >= 90 ? 'merah' : 'kuning') + '" style="margin-top:12px">' + ikon('alarm') + '<span>' + (p >= 90 ? 'Hampir penuh. Bila penuh, PDF penawaran, LHU, dan invoice tidak bisa diunggah.' : 'Mulai siapkan tambahan kapasitas atau rapikan berkas besar.') + '</span></div>' : '');
    h += '<p class="kecil redup" style="margin-bottom:0">' + (d.akun ? 'Akun penyimpan: ' + esc(d.akun) + '. ' : '') + 'Gmail dan Google Foto akun ini memakai kapasitas yang sama. <a target="_blank" rel="noopener" href="https://drive.google.com/drive/quota">Lihat berkas terbesar</a></p></div>';
    h += '<div class="kartu isi"><h3 style="margin-top:0">' + ikon('list') + ' Database (Google Sheets)</h3>' + (d.sel === null ? '<p class="redup">Isi database tidak bisa dibaca. (' + esc(d.galatSheet || '') + ')</p>' :
      '<div class="nilai-k">' + pr(ps) + ' <span>dari batas 10 juta sel</span></div>' + this.meter(ps, pr(ps) + ' terpakai') + '<table class="tb" style="margin-top:10px"><thead><tr><th>Tabel terbesar</th><th style="text-align:right">Baris data</th></tr></thead><tbody>' +
      d.tab.map(function (x) { return '<tr><td>' + esc(x.nama) + '</td><td class="angka">' + angkaId(x.baris) + '</td></tr>'; }).join('') + '</tbody></table>') + '</div></div>';
    return h;
  },
  muat: function (el) {
    T('admin.kapasitas', {}).then(function (d) { if (el.isConnected || el.parentNode) el.innerHTML = Kapasitas.html(d); })
      .catch(function (e) { el.innerHTML = '<div class="kartu isi redup">' + (/tidak dikenal/i.test(e.message) ? 'Bagian ini tersedia setelah backend diperbarui ke versi terbaru.' : esc(e.message)) + '</div>'; });
  }
};

Router.daftar('ownership', {
  muat: function () { return [['ownership.list', {}]]; },
  render: function (ctx) {
    var s = st('ownership', { status: 'Pending', cari: '' });
    return Q('ownership.list', {}).then(function (d) {
      if (ctx.basi()) return;
      var n = { ALL: d.data.length, Pending: 0, Approved: 0, Rejected: 0 }; d.data.forEach(function (r) { n[r.status] = (n[r.status] || 0) + 1; });
      var baris = d.data.filter(function (r) { return (s.status === 'ALL' || r.status === s.status) && cocokCari(r, s.cari, ['company', 'companyTerurai', 'pemohon', 'pemilik']); });
      var html = '<div class="alat"><div class="cari">' + ikon('cari') + '<input class="in" data-cari placeholder="Cari perusahaan atau sales…" value="' + esc(s.cari) + '"></div>' +
        pilPil([['Pending', 'Menunggu', n.Pending], ['Approved', 'Disetujui', n.Approved], ['Rejected', 'Ditolak', n.Rejected], ['ALL', 'Semua', n.ALL]], s.status, 'status') +
        '<button class="btn utama" data-aksi="ajukan">' + ikon('plus') + ' Ajukan alih data</button></div>';
      if (!d.approver) html += '<div class="banner" style="margin-bottom:12px">' + ikon('swap') + '<span>Ajukan bila perusahaan yang Anda tangani tercatat milik sales lain. Keputusan diambil Manajer/Kepala Cabang.</span></div>';
      html += UI.tabelBertahap(ctx, 'utama', baris, function (r) {
        var st2 = { Pending: '<span class="lencana kuning">Menunggu</span>', Approved: '<span class="lencana hijau">Disetujui</span>', Rejected: '<span class="lencana merah">Ditolak</span>' }[r.status] || esc(r.status);
        return '<tr><td><div class="judul">' + esc(r.companyTerurai || r.company) + '</div>' + (r.companyTerurai ? '<div class="sub">WA ' + esc(r.company) + '</div>' : '') + '<div class="sub">' + tglId(r.tanggal, true) + '</div></td>' +
          '<td data-l="Pemohon">' + esc(r.pemohon) + (r.pemohonEmail ? '<div class="sub">' + esc(r.pemohonEmail) + '</div>' : '') + '</td><td data-l="Pemilik saat ini">' + esc(r.pemilik || '-') + '</td><td data-l="Status">' + st2 + '</td>' +
          '<td><div class="aksi">' + (d.approver && r.status === 'Pending' && (((Sesi.boot || {}).hak || {}).approvalHarga >= 1.5 || String(r.pemohonEmail).toLowerCase() !== String((Sesi.me || {}).email).toLowerCase()) ? '<button class="btn kecil hijau" data-aksi="setuju" data-id="' + esc(r.id) + '">' + ikon('cek') + ' Setujui</button><button class="btn kecil merah" data-aksi="tolak" data-id="' + esc(r.id) + '">Tolak</button>' : '') + '</div></td></tr>';
      }, ['Perusahaan', 'Pemohon', 'Pemilik saat ini', 'Status', ''], { kosong: s.status === 'Pending' ? 'Tidak ada pengajuan yang menunggu.' : 'Tidak ada pengajuan.' });
      ctx.el.innerHTML = html;
      pasangAlat(ctx, s);
      var cari = function (id) { return d.data.filter(function (r) { return r.id === id; })[0]; };
      ctx.aksi('ajukan', function () { OwnAksi.ajukan(); });
      ctx.aksi('setuju', function (id, b) { var r = cari(id); UI.konfirmasi('Pindahkan semua Lead & Customer "' + (r.companyTerurai || r.company) + '" ke ' + r.pemohon + '?', { label: 'Setujui' }).then(function (y) { if (y) simpanLalu('ownership.proses', { id: id, status: 'Approved' }, b).catch(function () { }); }); });
      ctx.aksi('tolak', function (id, b) { UI.konfirmasi('Tolak pengajuan ini?', { label: 'Tolak', bahaya: true }).then(function (y) { if (y) simpanLalu('ownership.proses', { id: id, status: 'Rejected' }, b).catch(function () { }); }); });
    });
  }
});

// ============================================================ SUPERADMIN
var AdminAksi = {
  akun: function (d, u) {
    var baru = !u; u = u || { nama: '', email: '', role: 'SALES', cabang: 'Pusat' };
    var punya = String(u.role).toUpperCase().split(/\s*,\s*/);
    var m = UI.modal({ judul: baru ? 'Tambah akun' : 'Ubah akun', sub: baru ? '' : u.email, lebar: true, isi: '<div class="form">' +
      UI.bidang('Nama tampilan', UI.input('nama', u.nama), { wajib: true }) +
      UI.bidang('Email login', UI.input('email', u.email, { tipe: 'email', attr: baru ? '' : ' readonly' }), { wajib: true, bantu: baru ? '' : 'Email tidak dapat diubah.' }) +
      UI.bidang('Cabang', '<input class="in" name="cabang" list="dl-cabang" value="' + esc(u.cabang) + '"><datalist id="dl-cabang">' + d.cabang.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>') +
      UI.bidang(baru ? 'Sandi awal (opsional)' : 'Sandi baru (opsional)', UI.input('sandi', '', { tipe: 'password', attr: ' autocomplete="new-password"' }), { bantu: baru ? 'Kosongkan agar sistem membuat sandi acak 12 karakter.' : 'Kosongkan bila tidak diganti. Mengganti sandi menutup sesi lama.' }) +
      '<div class="penuh" data-wadah-role><label class="wajib">Peran (boleh lebih dari satu)</label><div class="kisi-peran">' + d.peran.map(function (p) {
        return '<label class="cek"><input type="checkbox" data-peran value="' + p + '"' + (punya.indexOf(p) > -1 ? ' checked' : '') + '> ' + esc(p) + '</label>'; }).join('') + '</div><input type="hidden" name="role"></div></div>',
      tombol: [{ label: 'Batal' }, { label: 'Simpan', kelas: 'utama', aksi: function (m, b) {
        var role = $$('input[data-peran]:checked', m.el).map(function (x) { return x.value; }).join(', ');
        $('input[name=role]', m.el).value = role;
        if (!UI.wajib(m.el, ['nama', 'email'])) return;
        var p = UI.dataForm(m.el); if (!baru) p.lama = u.email;
        simpanLalu('admin.userSimpan', p, b, { modal: m, diam: true }).then(function (r) {
          if (!r) return; UI.toast(r.pesan, 'ok');
          if (r.sandiAwal) UI.modal({ judul: 'Sandi awal akun baru', isi: '<p style="margin-top:0">Berikan sandi ini kepada <b>' + esc(p.email) + '</b>. Sandi hanya tampil sekali dan bisa diganti pengguna lewat menu Ganti Password.</p>' +
            '<div class="baris"><code class="sandi-awal">' + esc(r.sandiAwal) + '</code><button class="btn kecil" data-salin-sandi>Salin</button></div>', tombol: [{ label: 'Sudah dicatat', kelas: 'utama' }] }).el.querySelector('[data-salin-sandi]').onclick = function () {
              try { navigator.clipboard.writeText(r.sandiAwal).then(function () { UI.toast('Sandi tersalin.', 'ok'); }); } catch (e) { } };
        }).catch(function () { });
      } }] });
  },
  ai: function () { return (Data.c[Data.kunci('admin.data', {})] || {}).d; }
};

Router.daftar('superadmin', {
  judul: 'Superadmin',
  muat: function () { return [['admin.data', {}]]; },
  render: function (ctx) {
    var s = st('superadmin', { tab: 'AKUN', cari: '' });
    return Q('admin.data', {}).then(function (d) {
      if (ctx.basi()) return;
      var html = '<div class="alat">' + pilPil([['AKUN', 'Akun pengguna', d.users.length], ['HANDOVER', 'Handover sales'], ['PENGATURAN', 'Pengaturan sistem'], ['AI', 'Mesin AI'], ['KAPASITAS', 'Kapasitas'], ['LOG', 'Log audit']], s.tab, 'tab') + '</div>';
      var nmUser = d.users.filter(function (u) { return !/NONAKTIF|RESIGN/i.test(u.role); }).map(function (u) { return [u.nama, u.nama + ' · ' + u.role]; });
      if (s.tab === 'AKUN') {
        var baris = d.users.filter(function (u) { return cocokCari(u, s.cari, ['nama', 'email', 'role', 'cabang']); });
        html += '<div class="alat"><div class="cari">' + ikon('cari') + '<input class="in" data-cari placeholder="Cari nama, email, peran…" value="' + esc(s.cari) + '"></div><button class="btn utama" data-aksi="tambah">' + ikon('plus') + ' Tambah akun</button></div>';
        html += UI.tabelBertahap(ctx, 'utama', baris, function (u) {
          var mati = /NONAKTIF|RESIGN/i.test(u.role);
          return '<tr class="' + (mati ? 'redup-baris' : '') + '"><td><div class="judul">' + esc(u.nama) + '</div><div class="sub">' + esc(u.email) + '</div></td><td data-l="Peran">' + u.role.split(/\s*,\s*/).map(function (r) { return '<span class="lencana ' + (mati ? 'merah' : '') + '">' + esc(r) + '</span>'; }).join(' ') +
            (u.roleSebelum ? '<div class="sub">Sebelumnya: ' + esc(u.roleSebelum) + '</div>' : '') + '</td><td data-l="Cabang">' + esc(u.cabang) + '</td><td data-l="Login terakhir">' + (u.login ? tglId(u.login, true) : '<span class="redup">Belum pernah</span>') + '</td>' +
            '<td data-l="Sandi">' + (u.sandiAman ? '<span class="lencana hijau">' + ikon('kunci') + ' Hash</span>' : '<span class="lencana merah">Belum diset</span>') + '</td>' +
            '<td><div class="aksi"><button class="btn kecil" data-aksi="ubah" data-id="' + esc(u.email) + '">' + ikon('edit') + '</button><button class="btn kecil" data-aksi="status" data-id="' + esc(u.email) + '">' + (mati ? 'Aktifkan' : 'Nonaktifkan') + '</button>' +
            '<button class="btn kecil merah" data-aksi="hapus" data-id="' + esc(u.email) + '" title="Hapus akun">' + ikon('hapus') + '</button></div></td></tr>';
        }, ['Pengguna', 'Peran', 'Cabang', 'Login terakhir', 'Sandi', ''], { kosong: 'Tidak ada akun yang cocok.' });
      } else if (s.tab === 'HANDOVER') {
        html += '<div class="kartu isi" style="max-width:760px"><h3 style="margin-top:0">' + ikon('swap') + ' Handover sales resign</h3><p class="redup">Memindahkan Customer, Lead aktif, QL Draft/Terkirim, dan job yang belum lunas ke sales penerima. QL Won/Lost historis tetap atas nama sales lama agar omzet bulanan tidak berubah.</p>' +
          '<form class="form" data-handover>' + UI.bidang('Sales lama (resign)', UI.pilih('dari', d.users.filter(function (u) { return /SALES|SPV/i.test(u.role) || /RESIGN/i.test(u.role); }).map(function (u) { return [u.nama, u.nama + ' · ' + u.role]; }), '', 'Pilih…'), { wajib: true }) +
          UI.bidang('Sales penerima', UI.pilih('ke', nmUser, '', 'Pilih…'), { wajib: true }) + UI.bidang('Cabang tujuan (opsional)', UI.pilih('cabang', d.cabang, '', 'Ikut cabang penerima')) +
          '<div><label>&nbsp;</label><label class="cek"><input type="checkbox" name="tandaiResign" checked> Tandai akun lama RESIGN (login dikunci)</label></div>' +
          '<div class="penuh"><button type="button" class="btn utama" data-aksi="handover">' + ikon('swap') + ' Jalankan handover</button></div></form></div>';
      } else if (s.tab === 'PENGATURAN') {
        html += '<div class="kartu isi" style="margin-bottom:16px"><h3 style="margin-top:0">' + ikon('file') + ' Kop surat dan tanda tangan penawaran</h3><p class="redup">Cukup diunggah sekali. Kop surat dicetak di setiap halaman, termasuk draft. Tanda tangan hanya tercetak setelah penawaran dikirim.</p><div class="form" data-gambar>Memuat…</div></div>' +
          '<div class="kartu isi"><form class="form" data-set>' + d.pengaturan.map(function (x) {
          var panjang = /JSON|TEXT|TEMPLATE|URL/.test(x.key);
          return UI.bidang(x.key, panjang ? UI.area(x.key, x.value, { baris: /^(SOP|REKENING_LAIN)_TEXT$/.test(x.key) ? 6 : x.key === 'REKENING_TEXT' ? 3 : 2 }) : UI.input(x.key, x.value), { penuh: panjang, bantu: esc(x.desc) });
        }).join('') + '<div class="penuh"><button type="button" class="btn utama" data-aksi="simpan-set">Simpan pengaturan</button></div></form></div>' +
          '<div class="kartu isi" style="margin-top:16px;max-width:760px"><h3 style="margin-top:0">' + ikon('jam') + ' Selaraskan bulan buku Desember</h3><p class="redup">Setelah mengisi tanggal tutup buku Desember di <code>YEAR_END_CUTOFF_JSON</code>, hitung ulang bulan buku QL bertanggal Desember tahun itu.</p>' +
          '<div class="baris"><input class="in" data-tahun-des type="number" min="2020" max="2099" value="' + new Date().getFullYear() + '" style="width:110px"><button class="btn" data-aksi="des">Selaraskan</button></div></div>';
      } else if (s.tab === 'AI') {
        var a = d.ai;
        html += '<div class="kartu isi" style="max-width:820px"><div class="baris antara"><h3 style="margin:0">' + ikon('spark') + ' Mesin AI (SCQA & Evaluasi Sales)</h3>' +
          (a.siap ? '<span class="lencana hijau">' + ikon('cek') + ' Siap · ' + esc(a.provider) + '</span>' : '<span class="lencana kuning">API key belum diatur · memakai template data riil</span>') + '</div>' +
          '<p class="redup">API key disimpan hanya di Script Properties server. Layar ini hanya menampilkan versi tersamar.</p><form class="form" data-ai>' +
          UI.bidang('Provider utama', UI.pilih('provider', [['GEMINI', 'Google Gemini'], ['GROK', 'Groq / xAI Grok']], a.provider)) +
          UI.bidang('Model', UI.input('model', a.model, { ph: 'Kosongkan untuk model bawaan' }), { bantu: 'Gemini: model dicari otomatis bila nama tidak tersedia.' }) +
          UI.bidang('API key Gemini', UI.input('kunciGemini', '', { tipe: 'password', ph: a.adaGemini ? 'Tersimpan: ' + a.geminiTersamar : 'Belum ada', attr: ' autocomplete="off"' }), { bantu: (a.adaGemini ? '<label class="cek"><input type="checkbox" data-hapus-kunci="kunciGemini"> Hapus kunci tersimpan</label> · ' : '') + 'Kosongkan bila tidak diganti.' }) +
          UI.bidang('API key Groq/xAI', UI.input('kunciGrok', '', { tipe: 'password', ph: a.adaGrok ? 'Tersimpan: ' + a.grokTersamar + (a.grokJenis ? ' (' + a.grokJenis + ')' : '') : 'Belum ada', attr: ' autocomplete="off"' }), { bantu: (a.adaGrok ? '<label class="cek"><input type="checkbox" data-hapus-kunci="kunciGrok"> Hapus kunci tersimpan</label> · ' : '') + 'Kunci gsk_ dikenali sebagai Groq.' }) +
          UI.bidang('Konteks perusahaan untuk AI (opsional)', UI.area('konteks', a.konteks, { baris: 3, ph: 'Mis. target omzet tahun ini, fokus layanan, gaya bahasa laporan…' }), { penuh: true }) +
          '<div class="penuh baris"><button type="button" class="btn utama" data-aksi="simpan-ai">Simpan konfigurasi</button><button type="button" class="btn" data-aksi="uji-ai" data-id="GEMINI">Uji Gemini</button><button type="button" class="btn" data-aksi="uji-ai" data-id="GROK">Uji Groq/xAI</button></div></form></div>';
      } else if (s.tab === 'KAPASITAS') {
        html += '<div data-kapasitas>' + Kerangka.tabel() + '</div>';
      } else {
        var log = d.log.filter(function (l) { return cocokCari(l, s.cari, ['email', 'aktivitas']); });
        html += '<div class="alat"><div class="cari">' + ikon('cari') + '<input class="in" data-cari placeholder="Cari email atau aktivitas…" value="' + esc(s.cari) + '"></div><span class="kecil redup">200 catatan terakhir</span></div>';
        html += UI.tabelBertahap(ctx, 'utama', log, function (l) { return '<tr><td class="mono kecil">' + esc(l.t) + '</td><td data-l="Pengguna">' + esc(l.email) + '</td><td data-l="Aktivitas">' + esc(l.aktivitas) + '</td></tr>'; }, ['Waktu', 'Pengguna', 'Aktivitas']);
      }
      ctx.el.innerHTML = html;
      pasangAlat(ctx, s);
      ctx.on('click', '[data-pil="tab"] button', function () { s.cari = ''; });
      var cariU = function (e) { return d.users.filter(function (u) { return u.email === e; })[0]; };
      ctx.aksi('tambah', function () { AdminAksi.akun(d); });
      ctx.aksi('ubah', function (e) { AdminAksi.akun(d, cariU(e)); });
      ctx.aksi('status', function (e, b) { var u = cariU(e), mati = /NONAKTIF|RESIGN/i.test(u.role);
        UI.konfirmasi(mati ? 'Aktifkan kembali akun ' + u.nama + ' sebagai ' + (u.roleSebelum || 'SALES') + '?' : 'Nonaktifkan akun ' + u.nama + '? Login dikunci dan sesi aktif ditutup. Data histori tetap aman.', { label: mati ? 'Aktifkan' : 'Nonaktifkan', bahaya: !mati })
          .then(function (y) { if (y) simpanLalu('admin.userStatus', { email: e }, b).catch(function () { }); }); });
      ctx.aksi('hapus', function (e, b) { UI.konfirmasi('Hapus akun ' + e + ' secara permanen? Sebaiknya pakai Nonaktifkan agar jejak data tetap jelas.', { label: 'Hapus', bahaya: true }).then(function (y) { if (y) simpanLalu('admin.userHapus', { email: e }, b).catch(function () { }); }); });
      ctx.aksi('handover', function (id, b) {
        var f = $('[data-handover]', ctx.el); if (!UI.wajib(f, ['dari', 'ke'])) return; var p = UI.dataForm(f);
        UI.konfirmasi('Pindahkan seluruh data aktif ' + p.dari + ' ke ' + p.ke + '?', { label: 'Jalankan handover', bahaya: true }).then(function (y) { if (y) simpanLalu('admin.handover', p, b).catch(function () { }); });
      });
      if ($('[data-kapasitas]', ctx.el)) Kapasitas.muat($('[data-kapasitas]', ctx.el));
      if ($('[data-gambar]', ctx.el)) GambarDok.muat($('[data-gambar]', ctx.el));
      ctx.aksi('simpan-set', function (id, b) {
        var f = $('[data-set]', ctx.el), v = UI.dataForm(f), items = d.pengaturan.filter(function (x) { return String(v[x.key]) !== String(x.value); }).map(function (x) { return { key: x.key, value: v[x.key] }; });
        if (!items.length) return UI.toast('Tidak ada perubahan.', '');
        simpanLalu('admin.pengaturanSimpan', { items: items }, b).then(GambarDok.lupakan).catch(function (e) { if (e.fields) UI.tandaiSalah(f, e.fields); });
      });
      ctx.aksi('des', function (id, b) { var th = $('[data-tahun-des]', ctx.el).value; UI.konfirmasi('Hitung ulang bulan buku QL Desember ' + th + '?', { label: 'Selaraskan' }).then(function (y) { if (y) simpanLalu('admin.selaraskanDes', { tahun: th }, b).catch(function () { }); }); });
      ctx.aksi('simpan-ai', function (id, b) {
        var f = $('[data-ai]', ctx.el), p = UI.dataForm(f);
        $$('[data-hapus-kunci]:checked', f).forEach(function (x) { p[x.getAttribute('data-hapus-kunci')] = '__HAPUS__'; });
        simpanLalu('admin.aiSimpan', p, b).catch(function (e) { if (e.fields) UI.tandaiSalah(f, e.fields); });
      });
      ctx.aksi('uji-ai', function (prov, b) { UI.proses(b, function () { return T('admin.aiUji', { provider: prov }); }).then(function (r) { UI.toast(r.pesan, 'ok'); }, UI.galat); });
    });
  }
});
