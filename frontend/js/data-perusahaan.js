/* DATA PERUSAHAAN — bagian form yang sama untuk Lead & Customer: alamat lengkap, NPWP, dan contact person tak terbatas per jabatan.
   Isi form saat dibuka ikut dikirim (awal), sehingga server hanya menulis isian yang benar-benar diubah user ini. */
var JABATAN_UMUM = ['Direktur', 'Plant Manager', 'HSE / EHS', 'Environment', 'Purchasing / Procurement', 'Finance / Accounting', 'Pajak', 'Engineering', 'Maintenance', 'HRD / GA', 'Legal', 'Admin'];

var DataPT = {
  /* Isian yang masih kosong pada satu perusahaan (untuk penanda "data belum lengkap"). */
  kurang: function (c) {
    var adaKontak = [[c.cp1, c.hp1, c.email1], [c.cp2, c.hp2, c.email2]].concat((c.kontakTambahan || []).map(function (k) { return [k.nama, k.hp, k.email]; }))
      .some(function (k) { return k[0] && (k[1] || k[2]); });
    return [!c.alamatSite && 'alamat lokasi', !c.alamatTagih && 'alamat penagihan', !c.npwp && 'NPWP', !adaKontak && 'contact person'].filter(Boolean);
  },
  alamatHtml: function (d) {
    return '<fieldset><legend>Alamat & pajak</legend>' +
      UI.bidang('Kabupaten / Kota', UI.input('kota', d.kota, { ph: 'Mis. Kabupaten Karawang' })) +
      UI.bidang('NPWP', UI.input('npwp', d.npwp, { ph: '15 atau 16 digit', attr: ' inputmode="numeric"' }), { bantu: 'Boleh dikosongkan dan dilengkapi nanti.' }) +
      UI.bidang('Alamat lengkap lokasi / pabrik', UI.area('alamatSite', d.alamatSite, { baris: 2, ph: 'Jalan, nomor, kawasan, kecamatan, provinsi, kode pos' }), { penuh: true }) +
      UI.bidang('Alamat penagihan (sesuai NPWP / invoice)', UI.area('alamatTagih', d.alamatTagih, { baris: 2 }) +
        '<button type="button" class="btn kecil lembut" data-salin-alamat style="margin-top:6px">Samakan dengan alamat lokasi</button>', { penuh: true }) + '</fieldset>';
  },
  kontakHtml: function (d) {
    var orang = function (n, judul) {
      return '<fieldset><legend>' + judul + '</legend>' + UI.bidang('Nama', UI.input('cp' + n, d['cp' + n])) + UI.bidang('Jabatan', UI.input('jabatan' + n, d['jabatan' + n], { attr: ' list="dl-jabatan"' })) +
        UI.bidang('No. HP / WA', UI.input('hp' + n, d['hp' + n], { tipe: 'tel', ph: '08...' })) + UI.bidang('Email', UI.input('email' + n, d['email' + n], { tipe: 'email' })) + '</fieldset>';
    };
    return '<datalist id="dl-jabatan">' + JABATAN_UMUM.map(function (j) { return '<option value="' + esc(j) + '">'; }).join('') + '</datalist>' +
      orang(1, 'Contact person utama') + orang(2, 'Contact person kedua (opsional)');
  },
  /* Arahkan ke tempat kontak yang masih kosong: utama, kedua, atau baris tambahan baru. */
  keKontakKosong: function (m) {
    var n = [1, 2].filter(function (i) { return !['cp', 'hp', 'email'].some(function (f) { return $('[name=' + f + i + ']', m.el).value.trim(); }); })[0], el;
    if (n) el = $('[name=cp' + n + ']', m.el); else { $('[data-tambah-kontak]', m.el).click(); el = $$('[data-kt] [data-f="nama"]', m.el).pop(); }
    setTimeout(function () { el.scrollIntoView({ block: 'center' }); el.focus(); }, 60);
  },
  tambahanHtml: function () {
    return '<div class="penuh"><div class="baris antara"><label>Contact person lain (tidak terbatas, sesuai jabatan)</label><button type="button" class="btn kecil lembut" data-tambah-kontak>' + ikon('plus') + ' Tambah kontak</button></div>' +
      '<div data-kt-akar style="display:grid;gap:6px"></div></div>';
  },
  /* Aktifkan daftar kontak & tombol alamat di modal m. Kembalikan ambil(): data form siap kirim. */
  pasang: function (m, d) {
    var salin = function (l) { return (l || []).map(function (k) { return Object.assign({}, k); }); };
    var tambahan = salin(d.kontakTambahan), arsip = salin(d.kontakArsip), akar = $('[data-kt-akar]', m.el);
    var KOLOM = { nama: 'Nama', jabatan: 'Jabatan', hp: 'No. HP', email: 'Email' };
    function gambar() {
      akar.innerHTML = tambahan.map(function (k, i) {
        return '<div class="slot kontak-pt" data-kt="' + i + '">' + Object.keys(KOLOM).map(function (f) {
          return '<input class="in" data-f="' + f + '" placeholder="' + KOLOM[f] + '" aria-label="' + KOLOM[f] + '" value="' + esc(k[f]) + '"' + (f === 'jabatan' ? ' list="dl-jabatan"' : '') + '>';
        }).join('') + '<button type="button" class="btn kecil merah" data-arsip="' + i + '" title="Arsipkan kontak">Arsipkan</button></div>';
      }).join('') || '<div class="kecil redup">Belum ada kontak tambahan.</div>';
    }
    function baca() { $$('[data-kt]', akar).forEach(function (r) { var k = tambahan[+r.getAttribute('data-kt')]; $$('[data-f]', r).forEach(function (x) { k[x.getAttribute('data-f')] = x.value.trim(); }); }); }
    gambar();
    var awal = UI.dataForm(m.el); awal.kontakTambahan = salin(d.kontakTambahan); awal.kontakArsip = salin(d.kontakArsip);
    m.el.addEventListener('click', function (e) {
      if (e.target.closest('[data-salin-alamat]')) { e.preventDefault(); $('[name=alamatTagih]', m.el).value = $('[name=alamatSite]', m.el).value; return; }
      if (e.target.closest('[data-tambah-kontak]')) {
        e.preventDefault(); baca(); tambahan.push({ nama: '', jabatan: '', hp: '', email: '' }); gambar();
        var baru = $$('[data-f="nama"]', akar).pop(); if (baru) baru.focus(); return;
      }
      var a = e.target.closest('[data-arsip]'); if (!a) return;
      e.preventDefault(); baca();
      var i = +a.getAttribute('data-arsip'), k = tambahan[i];
      if (!k.nama && !k.hp && !k.email) { tambahan.splice(i, 1); gambar(); return; }
      UI.modal({ judul: 'Arsipkan kontak', sub: k.nama || k.hp, isi: '<div class="form">' + UI.bidang('Alasan', UI.pilih('alasan', ['Resign', 'Pindah divisi / jabatan', 'Nomor tidak aktif', 'Lainnya'], 'Resign'), { penuh: true }) + UI.bidang('Keterangan', UI.input('ket', ''), { penuh: true }) + '</div>',
        tombol: [{ label: 'Batal' }, { label: 'Arsipkan', kelas: 'merah', aksi: function (m2) {
          var d2 = UI.dataForm(m2.el);
          arsip.push(Object.assign({}, k, { alasan: [d2.alasan, d2.ket].filter(Boolean).join(': '), tglArsip: isoHari(), oleh: Sesi.me.nama }));
          tambahan.splice(i, 1); gambar(); m2.tutup();
          UI.toast('Kontak diarsipkan. Klik Simpan untuk menyimpan perubahan.', 'peringatan');
        } }] });
    });
    return function () {
      baca(); var h = UI.dataForm(m.el);
      h.kontakTambahan = tambahan.filter(function (k) { return k.nama || k.hp || k.email; }); h.kontakArsip = arsip; h.awal = awal;
      return h;
    };
  }
};
