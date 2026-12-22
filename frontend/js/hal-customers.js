/* CUSTOMERS — 1 PT = 1 kartu, tier loyalitas, kontak tak terbatas + arsip beralasan, layanan & siklus regulasi. */
var BULAN_SIKLUS = { '6_BULAN': 6, 'CEMS_INTEGRASI_DAN_AUDIT': 12, '12_BULAN_AUDIT': 12, '36_BULAN_REINTEGRASI': 36, '3_BULAN': 3, '1_BULAN': 1, 'ONCE': 0 };
var TIPE_CUST = ['Direct', 'End-User (via Konsultan)', 'Konsultan / Mitra'];
function kodeSiklusDariLabel(l) { l = String(l || '').toLowerCase(); if (/integrasi cems \(3/.test(l)) return 'CEMS_INTEGRASI_DAN_AUDIT'; if (/3 tahun|re-integrasi/.test(l)) return '36_BULAN_REINTEGRASI'; if (/1 tahun|tahunan/.test(l)) return '12_BULAN_AUDIT'; if (/3 bulan/.test(l)) return '3_BULAN'; if (/1 bulan/.test(l)) return '1_BULAN'; if (/sekali/.test(l)) return 'ONCE'; return '6_BULAN'; }
function tambahBulanIso(iso, n) { var d = tglObj(iso) || new Date(); return n ? isoHari(new Date(d.getFullYear(), d.getMonth() + n, d.getDate())) : ''; }
function lencanaTier(c) { return '<span class="lencana ' + (c.tier === 'VIP' ? 'kuning' : c.tier === 'REGULAR' ? 'biru' : 'hijau') + '">' + (c.tier === 'VIP' ? ikon('bintang') + ' VIP' : c.tier === 'REGULAR' ? 'Regular' : 'New') + '</span>'; }

/* Pencarian Customers: nama PT, konsultan, end-user di layanan & penawaran, semua kontak. Tanda baca dan awalan PT/CV diabaikan. */
var CariCust = {
  norm: function (t) { return String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); },
  kueri: function (t) {
    var n = this.norm(t), kata = n.split(' ').filter(function (w) { return w && !/^(pt|cv|ud|tbk)$/.test(w); });
    return { n: n, kata: kata, hp: /[a-z]/i.test(t) ? '' : String(t || '').replace(/\D/g, '').replace(/^(62|0)/, '') };
  },
  /* cocok bila frasa ada di teks, atau semua kata menjadi awal kata dalam teks yang sama (urutan bebas) */
  teks: function (q, t) {
    if (!q.n) return true; t = ' ' + this.norm(t);
    return t.indexOf(q.n) > -1 || (q.kata.some(function (w) { return w.length > 1; }) && q.kata.every(function (w) { return t.indexOf(' ' + w) > -1; }));
  },
  adaCocok: function (q, daftar) { var me = this; return daftar.some(function (t) { return t && me.teks(q, t); }); },
  /* 0 = tidak cocok, 3 = nama PT, 2 = data lain di kartu, 1 = lewat perusahaan terkait (c._lewat berisi namanya) */
  nilai: function (q, c) {
    var me = this; c._lewat = '';
    if (!q.n || me.teks(q, c.company)) return 3;
    var kontak = (c.kontakTambahan || []), lay = c.layanan || [];
    if (me.adaCocok(q, [c.konsultan, c.kota, c.industri, c.sales, c.relasi, c.cp1, c.cp2, c.email1, c.email2, c.cpKonsultan, c.emailKonsultan]
      .concat(kontak.map(function (k) { return k.nama; }), kontak.map(function (k) { return k.email; })))) return 2;
    if (q.hp.length >= 4 && [c.hp1, c.hp2, c.hpKonsultan].concat(kontak.map(function (k) { return k.hp; })).some(function (h) { return String(h || '').replace(/\D/g, '').indexOf(q.hp) > -1; })) return 2;
    if (me.adaCocok(q, [].concat.apply([], lay.map(function (l) { return [l.cerobong, l.nomorQl]; })))) return 2;
    var nama = lay.map(function (l) { return l.perusahaan; }).concat(lay.map(function (l) { return l.konsultan; }), (c.terkait || []).map(function (t) { return t.n; }))
      .filter(function (n) { return n && me.teks(q, n); })[0];
    if (nama) { c._lewat = nama; return 1; }
    return 0;
  }
};

var CustAksi = {
  detail: function (c) {
    var sensor = Sesi.hak('sensorHarga');
    var kontak = [[c.cp1, c.jabatan1, c.hp1, c.email1], [c.cp2, c.jabatan2, c.hp2, c.email2]].concat((c.kontakTambahan || []).map(function (k) { return [k.nama, k.jabatan, k.hp, k.email]; }))
      .filter(function (k) { return k[0] || k[2] || k[3]; });
    var lay = c.layanan || [];
    var m = UI.modal({ judul: c.company, sub: c.tipe, lebar: true, isi:
      '<div class="baris" style="margin-bottom:12px">' + lencanaTier(c) + '<span class="redup kecil">' + esc(c.alasanTier || '') + '</span>' + (sensor ? '' : '<span class="lencana">Total Won ' + rpRingkas(c.totalWon) + ' · ' + (c.jumlahQLWon || 0) + ' QL</span>') + '</div>' +
      '<div class="kisi kisi-2"><div><label class="kecil redup tebal">Profil</label><table class="tb"><tbody>' +
      [['Industri', c.industri], ['Kota', c.kota], ['Alamat site', c.alamatSite], ['Alamat penagihan', c.alamatTagih], ['NPWP', c.npwp], ['Konsultan', c.konsultan], ['Relasi / cerobong', c.relasi], ['Terkait di penawaran', (c.terkait || []).map(function (t) { return t.n + (t.ql ? ' (' + t.ql + ')' : ''); }).join('; ')], ['PIC Sales', (c.sales || '-') + ' · ' + (c.cabang || '')], ['Customer sejak', tglId(c.dateWon) + (c.tenor ? ' (' + c.tenor + ')' : '')]]
        .filter(function (r) { return r[1]; }).map(function (r) { return '<tr><td class="redup" style="width:130px">' + r[0] + '</td><td>' + (r[0] === 'Customer sejak' ? r[1] : esc(r[1])) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div><label class="kecil redup tebal">Kontak (' + kontak.length + ')</label>' + (kontak.length ? kontak.map(function (k) {
        var wa = waLink(k[2]);
        return '<div class="slot" style="margin-top:8px"><div class="isi-penuh"><div class="tebal">' + esc(k[0] || '-') + '</div><div class="kecil redup">' + esc([k[1], k[2], k[3]].filter(Boolean).join(' · ')) + '</div></div>' + (wa ? '<a class="btn kecil wa" target="_blank" rel="noopener" href="' + wa + '">' + ikon('wa') + '</a>' : '') + '</div>';
      }).join('') : UI.kosong('Belum ada kontak.')) +
      ((c.kontakArsip || []).length ? '<details style="margin-top:8px"><summary class="kecil redup">Kontak diarsipkan (' + c.kontakArsip.length + ')</summary>' + c.kontakArsip.map(function (k) { return '<div class="kecil" style="margin-top:6px">' + esc(k.nama) + ' · ' + esc(k.hp || '') + ' — <i>' + esc(k.alasan || '') + '</i></div>'; }).join('') + '</details>' : '') + '</div></div>' +
      '<div class="baris antara" style="margin:18px 0 8px"><label class="kecil redup tebal">Layanan & jadwal uji (' + lay.length + ')</label><button class="btn kecil lembut" data-l="baru">' + ikon('plus') + ' Tambah layanan</button></div>' +
      '<div class="wadah-tabel"><table class="tb responsif"><thead><tr><th>Layanan</th><th>Siklus</th><th>Uji terakhir</th><th>Uji berikutnya</th><th>Status</th><th></th></tr></thead><tbody>' +
      (lay.length ? lay.map(function (l) {
        var h = l.tglBerikutnya ? selisihHari(l.tglBerikutnya) : null, hist = /terbarui|nonaktif/i.test(l.status);
        return '<tr style="' + (hist ? 'opacity:.55' : '') + '"><td><div class="judul">' + esc(l.nama) + '</div><div class="sub">' + esc([l.perusahaan !== c.company ? l.perusahaan : '', l.cerobong, l.nomorQl].filter(Boolean).join(' · ')) + '</div></td>' +
          '<td data-l="Siklus" class="kecil">' + esc(l.siklus || '-') + '</td><td data-l="Terakhir">' + tglId(l.tglTerakhir) + '</td>' +
          '<td data-l="Berikutnya">' + (l.tglBerikutnya ? tglId(l.tglBerikutnya) + (hist ? '' : '<div>' + lencanaHari(h) + '</div>') : '-') + '</td><td data-l="Status">' + lencanaStatus(hist ? 'Historis' : l.status) + '</td>' +
          '<td><div class="aksi">' + (hist ? '' : '<button class="btn kecil hijau" data-l="perbarui" data-o="' + esc(l.orderId) + '" title="Catat uji baru; riwayat lama disimpan">Perbarui</button>') +
          '<button class="btn kecil" data-l="edit" data-o="' + esc(l.orderId) + '">' + ikon('edit') + '</button><button class="btn kecil merah" data-l="hapus" data-o="' + esc(l.orderId) + '">' + ikon('hapus') + '</button></div></td></tr>';
      }).join('') : '<tr><td colspan="6">' + UI.kosong('Belum ada layanan tercatat.') + '</td></tr>') + '</tbody></table></div>',
      tombol: (Sesi.hak('hapus') ? [{ label: ikon('hapus') + ' Hapus customer', kelas: 'merah', aksi: function (m, b) { CustAksi.hapus(c, b, m); } }] : [])
        .concat([{ label: 'Tutup' }, { label: ikon('edit') + ' Edit profil & kontak', kelas: 'utama', aksi: function (m) { m.tutup(); CustAksi.form(c); } }]) });
    m.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-l]'); if (!b) return;
      var jenis = b.getAttribute('data-l'), l = lay.filter(function (x) { return x.orderId === b.getAttribute('data-o'); })[0];
      if (jenis === 'baru') { m.tutup(); CustAksi.layanan(c, null); }
      else if (jenis === 'perbarui') { m.tutup(); CustAksi.layanan(c, l, true); }
      else if (jenis === 'edit') { m.tutup(); CustAksi.layanan(c, l, false); }
      else if (jenis === 'hapus') UI.konfirmasi('Hapus layanan "' + l.nama + '"?', { bahaya: true, label: 'Hapus' }).then(function (y) { if (y) simpanLalu('layanan.hapus', { orderId: l.orderId }, b, { modal: m }).catch(function () { }); });
    });
  },
  form: function (c) {
    c = c || {}; var baru = !c.id, tambahan = (c.kontakTambahan || []).slice(), arsip = (c.kontakArsip || []).slice();
    var baris = function () {
      return tambahan.map(function (k, i) {
        return '<div class="slot" data-kt="' + i + '" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr)) auto;gap:6px">' +
          ['nama', 'jabatan', 'hp', 'email'].map(function (f) { return '<input class="in" data-f="' + f + '" placeholder="' + { nama: 'Nama', jabatan: 'Jabatan', hp: 'No. HP', email: 'Email' }[f] + '" value="' + esc(k[f]) + '">'; }).join('') +
          '<button class="btn kecil merah" data-arsip="' + i + '" title="Arsipkan kontak">Arsipkan</button></div>';
      }).join('') || '<div class="kecil redup">Belum ada kontak tambahan.</div>';
    };
    var m = UI.modal({ judul: baru ? 'Tambah Customer' : 'Edit Customer', lebar: true, isi: '<div class="form">' +
      UI.bidang('Nama perusahaan', UI.input('company', c.company), { wajib: true, penuh: true }) +
      UI.bidang('Tipe customer', UI.pilih('tipe', TIPE_CUST, c.tipe || 'Direct')) + UI.bidang('Industri', UI.input('industri', c.industri)) +
      UI.bidang('Kota', UI.input('kota', c.kota)) + UI.bidang('NPWP', UI.input('npwp', c.npwp)) +
      UI.bidang('Alamat site', UI.area('alamatSite', c.alamatSite, { baris: 2 })) + UI.bidang('Alamat penagihan', UI.area('alamatTagih', c.alamatTagih, { baris: 2 })) +
      '<fieldset><legend>Contact person utama</legend>' + UI.bidang('Nama', UI.input('cp1', c.cp1)) + UI.bidang('Jabatan', UI.input('jabatan1', c.jabatan1)) + UI.bidang('No. HP', UI.input('hp1', c.hp1, { tipe: 'tel' })) + UI.bidang('Email', UI.input('email1', c.email1, { tipe: 'email' })) + '</fieldset>' +
      '<fieldset><legend>Contact person kedua</legend>' + UI.bidang('Nama', UI.input('cp2', c.cp2)) + UI.bidang('Jabatan', UI.input('jabatan2', c.jabatan2)) + UI.bidang('No. HP', UI.input('hp2', c.hp2, { tipe: 'tel' })) + UI.bidang('Email', UI.input('email2', c.email2, { tipe: 'email' })) + '</fieldset>' +
      '<div class="penuh"><div class="baris antara"><label>Kontak tambahan (tidak terbatas)</label><button class="btn kecil lembut" data-tambah-kontak>' + ikon('plus') + ' Tambah kontak</button></div><div data-kt-akar style="display:grid;gap:6px">' + baris() + '</div></div>' +
      '<fieldset><legend>Konsultan (bila via konsultan)</legend>' + UI.bidang('Nama konsultan', UI.input('konsultan', c.konsultan)) + UI.bidang('CP konsultan', UI.input('cpKonsultan', c.cpKonsultan)) +
      UI.bidang('No. HP konsultan', UI.input('hpKonsultan', c.hpKonsultan, { tipe: 'tel' })) + UI.bidang('Email konsultan', UI.input('emailKonsultan', c.emailKonsultan, { tipe: 'email' })) + '</fieldset>' +
      UI.bidang('Relasi / daftar cerobong', UI.input('relasi', c.relasi), { penuh: true }) +
      (!baru && Sesi.hak('lintasSales') ? UI.bidang('PIC Sales', UI.pilih('sales', (Sesi.boot.sales || []).concat(c.sales && (Sesi.boot.sales || []).indexOf(c.sales) < 0 ? [c.sales] : []), c.sales)) : '') + '</div>',
      tombol: [{ label: 'Batal' }, { label: 'Simpan', kelas: 'utama', aksi: function (m, b) {
        if (!UI.wajib(m.el, ['company'])) return;
        ambilTambahan();
        var d = UI.dataForm(m.el);
        d.kontakTambahan = tambahan.filter(function (k) { return k.nama || k.hp || k.email; }); d.kontakArsip = arsip;
        if (!baru) d.id = c.id;
        simpanLalu('customer.simpan', d, b, { modal: m }).catch(function () { });
      } }] });
    function ambilTambahan() { $$('[data-kt]', m.el).forEach(function (r) { var i = +r.getAttribute('data-kt'); $$('[data-f]', r).forEach(function (x) { tambahan[i][x.getAttribute('data-f')] = x.value.trim(); }); }); }
    m.el.addEventListener('click', function (e) {
      if (e.target.closest('[data-tambah-kontak]')) { e.preventDefault(); ambilTambahan(); tambahan.push({ nama: '', jabatan: '', hp: '', email: '' }); $('[data-kt-akar]', m.el).innerHTML = baris(); return; }
      var a = e.target.closest('[data-arsip]'); if (!a) return;
      e.preventDefault(); ambilTambahan();
      var i = +a.getAttribute('data-arsip'), k = tambahan[i];
      if (!k.nama && !k.hp && !k.email) { tambahan.splice(i, 1); $('[data-kt-akar]', m.el).innerHTML = baris(); return; }
      UI.modal({ judul: 'Arsipkan kontak', sub: k.nama || k.hp, isi: '<div class="form">' + UI.bidang('Alasan', UI.pilih('alasan', ['Resign', 'Pindah divisi / jabatan', 'Nomor tidak aktif', 'Lainnya'], 'Resign'), { penuh: true }) + UI.bidang('Keterangan', UI.input('ket', ''), { penuh: true }) + '</div>',
        tombol: [{ label: 'Batal' }, { label: 'Arsipkan', kelas: 'merah', aksi: function (m2) {
          var d2 = UI.dataForm(m2.el);
          arsip.push(Object.assign({}, k, { alasan: [d2.alasan, d2.ket].filter(Boolean).join(': '), tglArsip: isoHari(), oleh: Sesi.me.nama }));
          tambahan.splice(i, 1); $('[data-kt-akar]', m.el).innerHTML = baris(); m2.tutup();
          UI.toast('Kontak diarsipkan. Klik Simpan untuk menyimpan perubahan.', 'peringatan');
        } }] });
    });
  },
  layanan: function (c, l, perbarui) {
    l = l || {}; var baru = !l.orderId || perbarui, kode = kodeSiklusDariLabel(l.siklus), terakhir = perbarui ? isoHari() : (l.tglTerakhir || isoHari());
    var m = UI.modal({ judul: perbarui ? 'Perbarui Siklus Uji' : l.orderId ? 'Edit Layanan' : 'Tambah Layanan', sub: c.company, isi:
      (perbarui ? '<div class="banner hijau" style="margin-bottom:12px">' + ikon('cek') + '<div class="kecil">Uji baru dicatat sebagai baris baru. Baris lama otomatis menjadi <b>Terbarui (Historis)</b> sehingga riwayat tidak hilang.</div></div>' : '') +
      '<div class="form">' + UI.bidang('Nama layanan', UI.input('nama', l.nama, { ph: 'Mis. Uji Emisi Cerobong' }), { wajib: true, penuh: true }) +
      UI.bidang('Perusahaan (end-user)', UI.input('perusahaan', l.perusahaan || c.company)) + UI.bidang('Unit / cerobong', UI.input('cerobong', l.cerobong)) +
      UI.bidang('Siklus regulasi', UI.pilih('siklusKode', SIKLUS.concat([['MANUAL', 'Input tanggal manual']]), kode)) + UI.bidang('Nomor QL asal', UI.input('nomorQl', l.nomorQl)) +
      UI.bidang('Tanggal uji terakhir', UI.input('tglTerakhir', terakhir, { tipe: 'date' })) + UI.bidang('Tanggal uji berikutnya', UI.input('tglBerikutnya', perbarui ? tambahBulanIso(terakhir, BULAN_SIKLUS[kode]) : l.tglBerikutnya, { tipe: 'date' }), { bantu: 'Terisi otomatis dari siklus, bisa diubah.' }) +
      UI.bidang('Keterangan', UI.input('ket', perbarui ? '' : l.ket), { penuh: true }) + '</div>',
      tombol: [{ label: 'Batal' }, { label: 'Simpan', kelas: 'utama', aksi: function (m, b) {
        if (!UI.wajib(m.el, ['nama'])) return;
        var d = UI.dataForm(m.el), lab = SIKLUS.filter(function (x) { return x[0] === d.siklusKode; })[0];
        d.custId = c.id; d.siklus = lab ? lab[1] : 'Input Tanggal Manual'; d.konsultan = c.konsultan || '';
        if (perbarui) { d.perbarui = true; d.dariOrderId = l.orderId; } else if (l.orderId) d.orderId = l.orderId;
        simpanLalu('layanan.simpan', d, b, { modal: m }).catch(function () { });
      } }] });
    var hitung = function () { var k = $('[name=siklusKode]', m.el).value, n = BULAN_SIKLUS[k]; if (n !== undefined && k !== 'MANUAL') $('[name=tglBerikutnya]', m.el).value = tambahBulanIso($('[name=tglTerakhir]', m.el).value, n); };
    $('[name=siklusKode]', m.el).addEventListener('change', hitung); $('[name=tglTerakhir]', m.el).addEventListener('change', hitung);
  },
  hapus: function (c, btn, modal) {
    UI.konfirmasi('Hapus permanen customer "' + c.company + '" beserta semua layanannya?', { bahaya: true, label: 'Hapus permanen' }).then(function (y) { if (y) simpanLalu('customer.hapus', { id: c.id }, btn, { modal: modal }).catch(function () { }); });
  }
};

Router.daftar('customers', {
  muat: function () { return [['customer.list', {}]]; },
  render: function (ctx) {
    var s = st('customers', { cari: '', tier: 'ALL', sales: 'ALL', urut: 'jadwal' }), sensor = Sesi.hak('sensorHarga');
    return Q('customer.list', {}).then(function (res) {
      if (ctx.basi()) return;
      var data = res.data || [], r = res.ringkas || {}, alarm = res.alarmHari || 15, q = CariCust.kueri(s.cari), skor = {};
      var saring = data.filter(function (c) {
        if (s.sales !== 'ALL' && String(c.sales).toLowerCase() !== s.sales.toLowerCase()) return false;
        if (s.tier === 'ALARM') { if (!c._next) hitungNext(c); if (c._h === null || c._h > alarm) return false; }
        else if (s.tier !== 'ALL' && c.tier !== s.tier) return false;
        return (skor[c.id] = CariCust.nilai(q, c)) > 0;
      });
      saring.forEach(function (c) { if (c._next === undefined) hitungNext(c); });
      if (s.urut === 'jadwal') saring.sort(function (a, b) { if (a._h === null) return 1; if (b._h === null) return -1; return a._h - b._h; });
      else if (s.urut === 'nilai') saring.sort(function (a, b) { return (b.totalWon || 0) - (a.totalWon || 0); });
      else if (s.urut === 'nama') saring.sort(function (a, b) { return a.company.localeCompare(b.company); });
      if (q.n) saring = [3, 2, 1].reduce(function (h, n) { return h.concat(saring.filter(function (c) { return skor[c.id] === n; })); }, []);   // nama PT yang dicari selalu di atas
      var lain = q.n.length < 2 || s.tier !== 'ALL' ? [] : (res.lain || []).filter(function (x) {
        return (s.sales === 'ALL' || String(x.sales).toLowerCase() === s.sales.toLowerCase()) && CariCust.adaCocok(q, [x.n, x.kons, x.ql]);
      });
      var nAlarm = data.filter(function (c) { if (c._next === undefined) hitungNext(c); return c._h !== null && c._h <= alarm; }).length;
      var html = '<div class="kisi kisi-4" style="margin-bottom:16px">' +
        '<div class="kartu stat warna g3"><div class="lbl">VIP</div><div class="nilai">' + (r.vip || 0) + '</div>' + (sensor ? '' : '<div class="kecil">' + rpRingkas(r.vipWon) + '</div>') + '</div>' +
        '<div class="kartu stat warna g2"><div class="lbl">Regular</div><div class="nilai">' + (r.reg || 0) + '</div>' + (sensor ? '' : '<div class="kecil">' + rpRingkas(r.regWon) + '</div>') + '</div>' +
        '<div class="kartu stat warna g1"><div class="lbl">New</div><div class="nilai">' + (r.baru || 0) + '</div>' + (sensor ? '' : '<div class="kecil">' + rpRingkas(r.baruWon) + '</div>') + '</div>' +
        '<div class="kartu stat warna g4"><div class="lbl">Retensi (repeat order)</div><div class="nilai">' + (r.retensi || 0) + '%</div><div class="kecil">' + (r.repeat || 0) + ' dari ' + (r.total || 0) + ' customer</div></div></div>';
      html += '<div class="alat"><div class="cari">' + ikon('cari') + '<input class="in" data-cari placeholder="Cari perusahaan, end-user, konsultan, kontak, kota..." value="' + esc(s.cari) + '"></div>' +
        '<select class="in ringkas" data-f="urut">' + UI.pilihan([['jadwal', 'Urut: jadwal uji terdekat'], ['nilai', 'Urut: nilai won terbesar'], ['nama', 'Urut: nama A–Z']], s.urut) + '</select>' + filterSalesHtml(s.sales) +
        '<button class="btn utama" data-aksi="baru">' + ikon('plus') + ' Tambah Customer</button></div>' +
        '<div style="margin-bottom:12px">' + pilPil([['ALL', 'Semua', data.length], ['ALARM', '⏰ Jatuh tempo ≤ ' + alarm + ' hari', nAlarm], ['VIP', 'VIP', r.vip], ['REGULAR', 'Regular', r.reg], ['NEW', 'New', r.baru]], s.tier, 'tier') + '</div>';
      html += UI.tabelBertahap(ctx, 'utama', saring, function (c) {
        var wa = waLink(c.hp1), aktif = (c.layanan || []).filter(function (l) { return !/terbarui|nonaktif/i.test(l.status); }).length;
        return '<tr class="klik ' + (c._h !== null && c._h <= alarm ? (c._h < 0 ? 'telat' : 'hari-ini') : '') + '" data-aksi="buka" data-id="' + esc(c.id) + '">' +
          '<td><div class="judul">' + esc(c.company) + '</div><div class="sub">' + esc([c.tipe, c.konsultan && !/konsultan \//i.test(c.tipe) ? 'via ' + c.konsultan : '', c.kota].filter(Boolean).join(' · ')) + '</div>' +
          (c._lewat ? '<div class="sub">' + ikon('tautan') + ' Terkait: <b>' + esc(c._lewat) + '</b></div>' : '') + '</td>' +
          '<td data-l="Tier">' + lencanaTier(c) + '<div class="sub">' + esc(c.alasanTier || '') + '</div></td>' +
          '<td data-l="Kontak"><div>' + esc(c.cp1 || '-') + '</div><div class="sub">' + esc(c.hp1 || '') + '</div></td>' +
          '<td data-l="Layanan">' + aktif + ' aktif' + (c._next ? '<div class="sub">' + esc(c._next.nama) + '</div>' : '') + '</td>' +
          '<td data-l="Uji berikutnya">' + (c._next ? tglId(c._next.tglBerikutnya) + '<div>' + lencanaHari(c._h) + '</div>' : '-') + '</td>' +
          (sensor ? '' : '<td data-l="Total won">' + (c.totalWon ? rpRingkas(c.totalWon) : '-') + '</td>') +
          '<td data-l="PIC">' + esc(c.sales || '-') + '</td>' +
          '<td><div class="aksi">' + (wa ? '<a class="btn kecil wa" target="_blank" rel="noopener" href="' + wa + '">' + ikon('wa') + '</a>' : '') + '<button class="btn kecil" data-aksi="edit" data-id="' + esc(c.id) + '">' + ikon('edit') + '</button></div></td></tr>';
      }, ['Customer', 'Tier', 'Kontak', 'Layanan', 'Uji berikutnya'].concat(sensor ? [] : ['Total won']).concat(['PIC', '']), { kosong: lain.length ? 'Tidak ada di daftar customer. Lihat hasil dari penawaran di bawah.' : 'Tidak ada customer yang cocok.' });
      if (lain.length) {
        var bisaQL = Router.bolehBuka('rab');
        html += '<h3 class="judul-bagian">Tercatat di penawaran, belum ada di daftar customer (' + lain.length + ')</h3>' +
          UI.tabelBertahap(ctx, 'lain', lain, function (x) {
            return '<tr><td><div class="judul">' + esc(x.n) + '</div>' + (x.kons ? '<div class="sub">via ' + esc(x.kons) + '</div>' : '') + '</td>' +
              '<td data-l="Penawaran terakhir"><span class="mono kecil">' + esc(x.ql || '-') + '</span></td><td data-l="Status">' + lencanaStatus(x.st) + '</td><td data-l="PIC">' + esc(x.sales || '-') + '</td>' +
              '<td><div class="aksi">' + (bisaQL && x.ql ? '<button class="btn kecil" data-aksi="lihat-ql" data-id="' + esc(x.ql) + '">Lihat penawaran</button>' : '') + '</div></td></tr>';
          }, ['Perusahaan', 'Penawaran terakhir', 'Status', 'PIC', '']);
      }
      ctx.el.innerHTML = html;
      pasangAlat(ctx, s);
      var cari = function (id) { return data.filter(function (c) { return c.id === id; })[0]; };
      ctx.on('click', 'tr[data-aksi="buka"]', function (tr, e) { if (e.target.closest('a,button')) return; CustAksi.detail(cari(tr.getAttribute('data-id'))); });
      ctx.aksi('baru', function () { CustAksi.form(); });
      ctx.aksi('lihat-ql', function (no) { HST.ql = { cari: no, status: 'ALL', kat: 'ALL', sales: 'ALL', bulan: 'ALL' }; Router.ke('rab'); });
      ctx.aksi('edit', function (id) { CustAksi.form(cari(id)); });
    });
    function hitungNext(c) {
      var n = (c.layanan || []).filter(function (l) { return l.tglBerikutnya && !/terbarui|nonaktif/i.test(l.status); })[0] || null;
      c._next = n; c._h = n ? selisihHari(n.tglBerikutnya) : null;
    }
  }
});
