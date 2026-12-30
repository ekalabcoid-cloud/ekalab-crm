/* HITUNGAN OPERASIONAL — jendela isian biaya tim, tiket pesawat, dan mob-demob peralatan di editor penawaran.
 * Rumusnya di hitung-rab.js (hitungOps_), sama persis dengan server. Sales mengisi tim dan hari tanpa melihat tarifnya:
 * HPP dihitung server, yang tampil hanya harga jual rekomendasi. */
var OpsForm = {
  KEGIATAN: [['biasa', 'Sampling biasa'], ['iso', 'Emisi isokinetik'], ['rca', 'RCA / CGA']],
  JUDUL: { lap: 'Biaya tim di lapangan', tiket: 'Tiket pesawat', mob: 'Mob-demob peralatan' },
  daerah: function (kode) { return (Pen.E.M.tarif || []).filter(function (t) { return t.Kode === kode; })[0] || {}; },
  kota: function (kode) { return (Pen.E.M.kargo || []).filter(function (t) { return t.Kode === kode; })[0] || {}; },
  tersedia: function () { return Array.isArray(Pen.E.M.tarif); },
  ringkas: function (o) {
    var t = OpsForm.daerah(o.kode).Provinsi || 'provinsi belum dipilih', orang = (o.tek || 0) + (o.spv || 0) + (o.man || 0) + (o.eks || 0);
    if (o.jenis === 'tiket') return 'Tiket pesawat · ' + t;
    if (o.jenis === 'mob') return 'Mob-demob · ' + (OpsForm.kota(o.kota).Tujuan ? OpsForm.kota(o.kota).Tujuan + ', ' : '') + t + (o.cara === 'kg' ? ' · ' + angkaId(o.kg) + ' kg ' + (o.lewat === 'udara' ? 'udara' : 'darat/laut') : ' · borongan');
    return 'Tim lapangan · ' + t + ' · ' + orang + ' orang · ' + o.hari + ' hari' + (o.standby ? ' + ' + o.standby + ' standby' : '') + ' · ' + o.malam + ' malam';
  },

  /* si: nomor bagian; k: kunci item yang diubah ("0.2"), kosong = tambah baru */
  buka: function (si, k) {
    var E = Pen.E, M = E.M, it = k ? Pen.item(k) : null, awal = it ? it.Ops : null, jenis = awal ? [awal.jenis] : ['lap', 'tiket', 'mob'];
    if (!M.tarif.length) { UI.toast('Tabel tarif masih kosong. Isi dulu di Master Data, tab Tarif Operasional.', 'galat'); return; }
    var v = Object.assign({ kode: '', kegiatan: 'biasa', durasi: '24', tek: 2, spv: 0, man: 0, eks: 0, hari: 1, standby: 0, makan: 3, malam: 0, sekamar: 1, kend: 'mobil', nKend: 1, hariKend: 1, km: 0, bbm: 0, cara: 'kg', lewat: 'darat', kota: '', kg: '', harga: '', nilai: '', pickup: '', packing: '', nilaiAlat: '' }, awal || {});
    var sentuh = {};                                                          // isian yang sudah diketik tidak ditimpa usulan otomatis
    if (awal) ['tek', 'makan', 'malam', 'hariKend'].forEach(function (x) { sentuh[x] = 1; });
    var ang = function (nama, label, nilai, bantu) { return UI.bidang(label, UI.input(nama, nilai === undefined ? '' : nilai, { tipe: 'number', attr: ' min="0" step="any" inputmode="decimal"' }), { bantu: bantu }); };
    var uang = function (nama, label, nilai, bantu) { return UI.bidang(label, UI.input(nama, nilai ? Math.round(nilai).toLocaleString('id-ID') : '', { attr: ' inputmode="numeric" data-rupiah' }), { bantu: bantu }); };
    var blok = function (j, isi) {
      return '<fieldset data-blok="' + j + '"><legend>' + (awal ? OpsForm.JUDUL[j] : '<label class="cek"><input type="checkbox" name="pakai_' + j + '"' + (j === 'lap' ? ' checked' : '') + '> ' + OpsForm.JUDUL[j] + '</label>') + '</legend>' + isi + '</fieldset>';
    };
    var isi = {
      lap: UI.bidang('Kegiatan', UI.pilih('kegiatan', OpsForm.KEGIATAN, v.kegiatan)) + UI.bidang('Lama kerja per hari', UI.pilih('durasi', [['24', '24 jam'], ['sesaat', 'Sesaat']], v.durasi)) +
        '<div class="penuh ops-kecil">' + ang('tek', 'Teknisi', v.tek) + ang('spv', 'SPV', v.spv) + ang('man', 'Manajer', v.man) + ang('eks', 'Tim eksternal', v.eks) + '</div>' +
        '<div class="penuh ops-kecil">' + ang('hari', 'Hari kerja', v.hari) + ang('standby', 'Hari standby', v.standby) + ang('malam', 'Malam menginap', v.malam) + ang('makan', 'Makan per hari', v.makan) + '</div>' +
        '<div class="penuh bantu">Standby hanya dihitung uang makan 3 kali sehari, tanpa perdiem.</div>' +
        UI.bidang('Kamar teknisi dan eksternal', UI.pilih('sekamar', [['1', '1 orang per kamar'], ['2', '2 orang per kamar']], String(v.sekamar))) +
        UI.bidang('Kendaraan', UI.pilih('kend', [['mobil', 'Sewa mobil'], ['motor', 'Motor'], ['tidak', 'Tidak ada']], v.kend)) +
        '<div class="penuh ops-kecil" data-kend>' + ang('nKend', 'Jumlah kendaraan', v.nKend) + ang('hariKend', 'Hari pakai', v.hariKend) + '<div data-motor>' + ang('km', 'Km PP per hari', v.km || '') + '</div></div>' +
        uang('bbm', 'BBM, tol, parkir (total perkiraan)', v.bbm, 'Tidak ada di tabel tarif, jadi isi perkiraannya.'),
      tiket: (awal ? '' : ang('orangTiket', 'Jumlah orang', 2) + ang('kaliTiket', 'Berapa kali PP', 1)) +
        uang('hargaTiket', 'Harga tiket per orang, PP', awal && awal.jenis === 'tiket' ? v.harga : '', '<span data-ket-tiket></span>'),
      mob: UI.bidang('Cara menghitung', UI.pilih('cara', [['kg', 'Berat x ongkos per kg'], ['borong', 'Harga borongan PP']], v.cara)) +
        (!M.kargo ? '' : UI.bidang('Kota tujuan', '<select class="in" name="kota"></select>') + '<div data-cara="kg">' + UI.bidang('Lewat', UI.pilih('lewat', [['darat', 'Darat / laut'], ['udara', 'Udara']], v.lewat)) + '</div>') +
        '<div data-cara="kg">' + ang('kg', 'Berat peralatan (kg)', v.kg, 'Untuk barang besar tetapi ringan, isi berat volumenya: P x L x T (cm) dibagi 4.000 lewat darat, 6.000 lewat udara.') + '</div><div data-cara="kg">' + uang('hargaKg', 'Ongkos per kg, sekali jalan', awal && awal.jenis === 'mob' ? v.harga : '', '<span data-ket-kargo></span>') + '</div>' +
        '<div data-cara="borong">' + uang('nilai', 'Harga borongan PP', v.nilai, 'Truk, ekspedisi, atau sewa pikap untuk pergi dan pulang.') + '</div>' +
        (!M.kargo ? '' : '<div class="penuh ops-kecil tiga">' + uang('pickup', 'Pickup dan antar (total)', v.pickup) + uang('packing', 'Packing kayu (total)', v.packing) + uang('nilaiAlat', 'Nilai alat untuk asuransi', v.nilaiAlat) + '</div>' +
        '<div class="penuh bantu">Tiga isian ini opsional. Isi hanya bila ada biayanya.</div>')
    };
    var m = UI.modal({ judul: awal ? 'Ubah hitungan operasional' : 'Hitung biaya operasional', lebar: true, isi: '<div class="form">' +
      UI.bidang('Provinsi lokasi pekerjaan', UI.pilih('kode', M.tarif.map(function (t) { return [t.Kode, t.Provinsi]; }), v.kode, '-- Pilih provinsi --'), { wajib: true, penuh: true }) +
      jenis.map(function (j) { return blok(j, isi[j]); }).join('') + '<div class="penuh" data-hasil></div></div>',
      tombol: [{ label: 'Batal' }, { label: ikon('cek') + (awal ? ' Pakai' : ' Tambahkan'), kelas: 'utama', aksi: function (m) {
        if (!UI.wajib(m.el, ['kode'])) return;
        var hasil = baca(), salah = hasil.map(periksa).filter(Boolean)[0];
        if (!hasil.length) salah = 'Centang minimal satu biaya.';
        if (salah) { UI.toast(salah, 'galat'); return; }
        m.tutup();
        if (it) { it.Ops = hasil[0].ops; if (!it._manualDesk && it.Deskripsi === OpsForm.uraian(awal)) it.Deskripsi = OpsForm.uraian(it.Ops); otomatis(it); }
        else hasil.forEach(function (h) {
          var baru = { Tipe: 'Operasional', Ops: h.ops, Deskripsi: OpsForm.uraian(h.ops), Lokasi_Titik: '', Harga_Satuan: 0, params: [], Kode_Komponen: '', Qty: h.qty, Satuan_Qty: h.sat, Frek: h.frek, Satuan_Frek: h.satF };
          otomatis(baru); E.q.sections[si].items.push(baru);
        });
        Pen.ubah({ items: true });
      } }] });
    function otomatis(x) { x._hargaOto = true; x._manual = false; }
    function baca() {
      var f = UI.dataForm(m.el), d = function (x) { return angkaDesimal(f[x]); };
      return jenis.filter(function (j) { return awal || f['pakai_' + j]; }).map(function (j) {
        if (j === 'tiket') return { ops: rapiOps_({ jenis: j, kode: f.kode, harga: angka(f.hargaTiket) }), qty: awal ? 1 : d('orangTiket'), sat: 'Orang', frek: awal ? 1 : d('kaliTiket'), satF: 'PP' };
        if (j === 'mob') return { ops: rapiOps_({ jenis: j, kode: f.kode, cara: f.cara, lewat: f.lewat, kota: f.kota, kg: d('kg'), harga: angka(f.hargaKg), nilai: angka(f.nilai), pickup: angka(f.pickup), packing: angka(f.packing), nilaiAlat: angka(f.nilaiAlat) }), qty: 1, sat: 'Paket', frek: 1, satF: 'PP' };
        var o = { jenis: j, kode: f.kode, kegiatan: f.kegiatan, durasi: f.durasi, kend: f.kend, sekamar: f.sekamar, bbm: angka(f.bbm) };
        ['tek', 'spv', 'man', 'eks', 'hari', 'standby', 'makan', 'malam', 'nKend', 'hariKend', 'km'].forEach(function (x) { o[x] = d(x); });
        return { ops: rapiOps_(o), qty: 1, sat: 'Paket', frek: 1, satF: 'Kali' };
      });
    }
    function periksa(h) {
      var o = h.ops, t = OpsForm.daerah(o.kode);
      if (!(h.qty > 0) || !(h.frek > 0)) return 'Jumlah orang dan berapa kali PP harus lebih dari 0.';
      if (o.jenis === 'tiket') return o.harga || t.Tiket_PP > 0 || t.adaTiket ? '' : 'Isi perkiraan harga tiket. Tabel tarif belum punya harga untuk provinsi ini.';
      if (o.jenis === 'mob') return o.cara === 'borong' ? (o.nilai ? '' : 'Isi harga borongan mob-demob.') : !o.kg ? 'Isi berat peralatan.' : o.harga || ongkos(o.kode, o.kota, o.lewat).ada ? '' : 'Isi ongkos per kg. Tabel belum punya ongkos ' + (o.lewat === 'udara' ? 'udara' : 'darat') + ' untuk tujuan ini' + (o.kota ? '.' : ', atau pilih kota tujuannya.');
      if (!(o.tek + o.spv + o.man + o.eks)) return 'Isi jumlah orang di tim.';
      if (!(o.hari + o.standby)) return 'Isi jumlah hari.';
      return o.kend === 'motor' && !o.km ? 'Isi jarak motor (km PP per hari).' : '';
    }
    /* ongkos per kg yang akan dipakai bila isian dikosongkan (nilai hanya untuk peran ber-HPP) */
    function ongkos(prov, kode, lewat) {
      var k = OpsForm.kota(kode), t = OpsForm.daerah(prov), u = lewat === 'udara', nilai = u ? k.Udara : k.Darat || t.Kargo_Per_Kg;
      return { nilai: nilai, ada: nilai > 0 || (u ? k.adaUdara : k.adaDarat || t.adaKargo), min: u ? k.Udara_Min : k.Darat_Min, hari: u ? k.Udara_Hari : k.Darat_Hari };
    }
    function isiKota(prov, nilai) {
      var e = $('[name=kota]', m.el); if (!e) return;
      var ada = (M.kargo || []).filter(function (k) { return k.Prov === prov; });
      e.innerHTML = UI.pilihan(ada.map(function (k) { return [k.Kode, k.Tujuan + (k.Kab && k.Kab.replace(/^(Kab\w*|Kota)\W+/i, '') !== k.Tujuan ? ' (' + k.Kab + ')' : '')]; }), nilai, ada.length ? '-- Belum tahu kotanya --' : '-- Belum ada daftar kota --');
      e.setAttribute('data-prov', prov);
    }
    function segar() {
      var f = UI.dataForm(m.el), isiF = function (n, x) { var e = $('[name=' + n + ']', m.el); if (e && !sentuh[n]) e.value = x; }, t = OpsForm.daerah(f.kode);
      if (jenis.indexOf('lap') > -1) {
        var hari = angkaDesimal(f.hari) + angkaDesimal(f.standby);
        isiF('tek', f.kegiatan === 'iso' ? 3 : 2); isiF('makan', f.durasi === '24' ? 3 : 2); isiF('malam', Math.max(0, hari - 1)); isiF('hariKend', hari);
        $('[data-kend]', m.el).hidden = f.kend === 'tidak'; $('[data-motor]', m.el).hidden = f.kend !== 'motor';
      }
      if (jenis.indexOf('mob') > -1 && M.kargo && $('[name=kota]', m.el).getAttribute('data-prov') !== f.kode) { isiKota(f.kode, awal && f.kode === awal.kode ? awal.kota : ''); f.kota = $('[name=kota]', m.el).value; }
      if (jenis.indexOf('mob') > -1) $$('[data-cara]', m.el).forEach(function (x) { x.hidden = x.getAttribute('data-cara') !== f.cara; });
      jenis.forEach(function (j) { if (!awal) $$('[data-blok=' + j + '] > :not(legend)', m.el).forEach(function (x) { if (!x.hasAttribute('data-cara') || x.getAttribute('data-cara') === f.cara) x.hidden = !f['pakai_' + j]; }); });
      var ket = function (s, ada, nilai) { var e = $(s, m.el); if (e) e.textContent = !f.kode ? '' : nilai > 0 ? 'Kosongkan untuk memakai tabel: ' + rp(nilai) + '.' : ada ? 'Boleh kosong, harga dari tabel dipakai.' : 'Belum ada di tabel. Isi harga yang Anda temukan hari ini.'; };
      ket('[data-ket-tiket]', t.adaTiket, t.Tiket_PP);
      if (jenis.indexOf('mob') > -1) {
        var g = ongkos(f.kode, f.kota, f.lewat), e = $('[data-ket-kargo]', m.el); ket('[data-ket-kargo]', g.ada, g.nilai);
        if (f.kode && (g.min || g.hari)) e.textContent += (g.min ? ' Berat minimal ' + g.min + ' kg.' : '') + (g.hari ? ' Lama kirim ' + g.hari + ' hari.' : '');
      }
      var h = baca(), a = $('[data-hasil]', m.el);
      if (!f.kode || !h.length) { a.innerHTML = ''; return; }
      if (!M.lihatHpp) { a.innerHTML = '<div class="kecil redup">Harga jual rekomendasi terisi otomatis setelah ditambahkan.</div>'; return; }
      var tot = 0, kurang = [], baris = [];
      h.forEach(function (x) { var r = hitungOps_(x.ops, M), n = x.qty * x.frek; tot += r.total * n; kurang = kurang.concat(r.kurang); r.lines.forEach(function (l) { var b = barisOps_(l, { Qty: x.qty, Frek: x.frek, Satuan_Frek: x.satF }); baris.push('<tr><td>' + esc(b.Uraian) + '</td><td>' + angkaId(b.Vol) + ' ' + esc(b.Stn) + (b.Stn2 ? ' × ' + angkaId(b.Qty) + ' ' + esc(b.Stn2) : '') + '</td><td class="angka">' + rp(b.Harga_Satuan) + '</td><td class="angka">' + rp(b.Jumlah) + '</td></tr>'); }); });
      a.innerHTML = '<div class="wadah-tabel"><table class="tb"><thead><tr><th>Rincian HPP</th><th>Volume</th><th class="angka">Tarif</th><th class="angka">Jumlah</th></tr></thead><tbody>' + baris.join('') +
        '<tr class="tebal"><td colspan="3">Total HPP operasional</td><td class="angka">' + rp(tot) + '</td></tr></tbody></table></div>' +
        (kurang.length ? '<div class="kecil" style="color:var(--kuning);margin-top:6px">⚠ Belum ada tarif untuk: ' + esc(kurang.filter(function (x, i) { return kurang.indexOf(x) === i; }).join(', ')) + '</div>' : '');
    }
    m.el.addEventListener('input', function (e) {
      var n = e.target.name; if (n) sentuh[n] = 1;
      if (e.target.hasAttribute('data-rupiah')) { var x = angka(e.target.value); e.target.value = x ? x.toLocaleString('id-ID') : ''; }
      segar();
    });
    segar();
  },
  /* uraian yang tercetak di penawaran: tanpa angka biaya */
  uraian: function (o) {
    var t = OpsForm.daerah(o.kode).Provinsi || '', di = t ? ' (' + t + ')' : '', orang = o.tek + o.spv + o.man + o.eks;
    if (o.jenis === 'tiket') return 'Tiket pesawat pulang pergi' + di;
    if (o.jenis === 'mob') { var kota = OpsForm.kota(o.kota).Tujuan; return 'Mobilisasi dan demobilisasi peralatan' + (kota ? ' (' + kota + (t ? ', ' + t : '') + ')' : di); }
    return 'Akomodasi, transportasi, dan perdiem tim sampling' + di + ', ' + orang + ' orang, ' + (o.hari + o.standby) + ' hari';
  },
  /* harga jual mengikuti rekomendasi selama belum diketik sendiri; true bila ada yang berubah */
  isiHarga: function () {
    var E = Pen.E, ubah = false;
    E.q.sections.forEach(function (s, si) { s.items.forEach(function (it, ii) {
      var o = it.Ops && it._hargaOto && !it._manual && E.calc.sections[si] && E.calc.sections[si].items[ii]; if (!o || o._batasTunggu) return;
      var v = o.Harga_Rekomendasi || 0; if (v === it.Harga_Satuan) return;
      it.Harga_Satuan = v; ubah = true;
      var h = $('[data-it="' + si + '.' + ii + '"][data-k=Harga_Satuan]', Pen.akar()); if (h) h.value = v ? v.toLocaleString('id-ID') : '';
    }); });
    return ubah;
  }
};
