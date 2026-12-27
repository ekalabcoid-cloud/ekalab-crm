/* CAPAIAN SALES — omzet PO Won per sales terhadap target. Server mengirim 12 bulan sekaligus; ganti periode dihitung di peramban (instan). */
var BULAN_PENUH = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
var Capaian = {
  jml: function (arr, idx) { return idx.reduce(function (t, i) { return t + (+(arr || [])[i] || 0); }, 0); },
  /** Ringkas satu sales pada bulan-bulan terpilih (idx 0..11). target 0 = belum diisi. */
  ringkas: function (x, idx) {
    var j = this.jml, r = { nama: x.nama, cabang: x.cabang, aktif: x.aktif, won: j(x.won, idx), wonN: j(x.wonN, idx), kirim: j(x.kirim, idx), kirimN: j(x.kirimN, idx), lostN: j(x.lostN, idx), lalu: j(x.lalu, idx), target: j(x.target, idx) };
    return this.hitung(r);
  },
  hitung: function (r) {
    var terbit = r.wonN + r.kirimN + r.lostN;
    r.persen = r.target ? r.won / r.target * 100 : null; r.sisa = Math.max(0, r.target - r.won); r.winRate = terbit ? Math.round(r.wonN / terbit * 100) : null;
    return r;
  },
  total: function (daftar) {
    var t = { won: 0, wonN: 0, kirim: 0, kirimN: 0, lostN: 0, lalu: 0, target: 0 };
    daftar.forEach(function (r) { Object.keys(t).forEach(function (k) { t[k] += r[k]; }); });
    return this.hitung(t);
  },
  /** Total tim terhadap target: omzet orang yang belum punya target tidak ikut menaikkan persentase. */
  persenTim: function (daftar) {
    var b = daftar.filter(function (r) { return r.target > 0; }); return b.length ? this.total(b) : null;
  },
  persenTeks: function (p) { return p >= 100 ? Math.floor(p) + '%' : persen(Math.floor(p * 10) / 10); },   // dibulatkan ke bawah: 99,96% bukan 100%
  meter: function (p, label) {
    return '<div class="cap-meter' + (p >= 100 ? ' penuh' : '') + '" role="img" aria-label="' + esc(label) + '"><i style="width:' + Math.max(0, Math.min(100, p)).toFixed(1) + '%"></i></div>';
  },
  sisaHari: function (d) { var h = selisihHari(d.selesai); return h === null || h < 0 ? '' : h === 0 ? 'tutup buku hari ini' : 'tutup buku ' + tglId(d.selesai) + ' (' + h + ' hari lagi)'; },
  /** Setelah tutup buku Desember, buku yang berjalan sudah Januari tahun depan: sebutkan bahwa buku tahun ini sudah ditutup. */
  bukuLalu: function (d) { var th = isoHari().slice(0, 4), des = ((Sesi.boot || {}).pengaturan || {}).cutoffDes; return d.kini.slice(0, 4) > th && des ? 'Buku ' + th + ' sudah ditutup ' + tglId(des) + '.' : ''; },
  kartuHome: function (d) {
    var m = +d.kini.slice(5, 7) - 1, daftar = d.sales.map(function (x) { return Capaian.ringkas(x, [m]); }), tim = d.lingkup !== 'sendiri', t = this.total(daftar), b = tim ? this.persenTim(daftar) : (t.target ? t : null);
    var punya = daftar.filter(function (r) { return r.target > 0; }), capai = punya.filter(function (r) { return r.persen >= 100; }).length;
    return '<a class="kartu cap-home" href="#/capaian"><div class="cap-home-ik">' + ikon('target') + '</div><div class="isi-penuh"><div class="kecil redup">Capaian ' + (tim ? (d.lingkup === 'cabang' ? 'tim cabang ' + esc(d.cabangSaya) : 'semua sales') : 'Anda') + ' · buku ' + BULAN_PENUH[m] + ' ' + d.kini.slice(0, 4) + (this.sisaHari(d) ? ' · ' + this.sisaHari(d) : '') + (this.bukuLalu(d) ? '<br>' + this.bukuLalu(d) : '') + '</div>' +
      '<div class="cap-home-nilai"><b>' + rpRingkas(t.won) + '</b> <span class="kecil redup">' + t.wonN + ' PO Won</span></div>' +
      (b ? this.meter(b.persen, this.persenTeks(b.persen) + ' dari target') + '<div class="kecil redup">' + this.persenTeks(b.persen) + ' dari target ' + rpRingkas(b.target) + (tim ? ' · ' + capai + ' dari ' + punya.length + ' sales sudah mencapai target' : b.sisa ? ' · kurang ' + rpRingkas(b.sisa) : ' · target tercapai') + '</div>' : '') +
      '</div>' + ikon('panah') + '</a>';
  }
};
function stCapaian() { return st('capaian', { tahun: '', mode: 'BULAN', bulan: '', tri: '', cabang: 'ALL', urut: 'omzet', lihat: 'tim' }); }
function pCapaian(s) { return s.tahun ? { tahun: s.tahun } : {}; }

Router.daftar('capaian', {
  kerangka: 'laporan',
  muat: function (q) {
    var s = stCapaian(), p = pCapaian(s), m = [['capaian.data', p]];
    if (q && q.sales) m.push(['capaian.rinci', Object.assign({ sales: q.sales }, p)]);
    return m;
  },
  render: function (ctx) {
    var s = stCapaian(), p = pCapaian(s);
    return Q('capaian.data', p).then(function (d) {
      var kiniTh = d.kini.slice(0, 4), blnKini = +d.kini.slice(5, 7);
      if (!s.bulan) s.bulan = String(blnKini);
      if (!s.tri) s.tri = String(Math.ceil(blnKini / 3));
      var sendiri = d.lingkup === 'sendiri', diTim = d.sales.some(function (x) { return x.nama.toLowerCase() === d.saya.toLowerCase(); });
      var siapa = sendiri ? d.saya : ctx.q.sales || (s.lihat === 'saya' && diTim ? d.saya : '');
      if (!siapa) return { d: d };
      return Q('capaian.rinci', Object.assign({ sales: siapa }, p)).then(function (r) { return { d: d, r: r, siapa: siapa, diTim: diTim }; });
    }).then(function (h) {
      if (ctx.basi()) return;
      var d = h.d, sendiri = d.lingkup === 'sendiri', berjalan = d.tahun === d.kini.slice(0, 4);
      var idx = s.mode === 'TAHUN' ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : s.mode === 'TRI' ? [0, 1, 2].map(function (i) { return (+s.tri - 1) * 3 + i; }) : [+s.bulan - 1];
      var label = s.mode === 'TAHUN' ? 'Tahun buku ' + d.tahun : s.mode === 'TRI' ? 'Triwulan ' + s.tri + ' ' + d.tahun : 'Buku ' + BULAN_PENUH[+s.bulan - 1] + ' ' + d.tahun;
      var cakupIni = berjalan && idx.indexOf(+d.kini.slice(5, 7) - 1) > -1;
      var html = '<div class="alat">';
      if (d.lingkup === 'cabang' && d.sales.some(function (x) { return x.nama.toLowerCase() === d.saya.toLowerCase(); }) && !ctx.q.sales) html += pilPil([['tim', 'Tim saya'], ['saya', 'Capaian saya']], s.lihat, 'lihat');
      html += pilPil([['BULAN', 'Bulan'], ['TRI', 'Triwulan'], ['TAHUN', 'Setahun']], s.mode, 'mode');
      if (s.mode === 'BULAN') html += '<select class="in ringkas" data-f="bulan" aria-label="Bulan buku">' + UI.pilihan(BULAN_PENUH.map(function (b, i) { return [String(i + 1), b]; }), s.bulan) + '</select>';
      if (s.mode === 'TRI') html += '<select class="in ringkas" data-f="tri" aria-label="Triwulan">' + UI.pilihan([['1', 'Jan–Mar'], ['2', 'Apr–Jun'], ['3', 'Jul–Sep'], ['4', 'Okt–Des']], s.tri) + '</select>';
      html += '<select class="in ringkas" data-f="tahun" aria-label="Tahun buku">' + UI.pilihan(d.tahunAda, d.tahun) + '</select>';
      html += h.siapa ? htmlSatu() : htmlTim();
      ctx.el.innerHTML = html;
      pasangAlat(ctx, s);
      ctx.aksi('buka-sales', function (id) { Router.ke('capaian', { sales: id }); });
      ctx.aksi('kembali-tim', function () { Router.ke('capaian'); });
      ctx.aksi('atur-target', function () { formTarget(d); });

      function kepala(r, b, orangan) {
        var sub = 'Tahun lalu, periode sama: ' + rpRingkas(r.lalu);
        return '<div class="kisi kisi-4 cap-kisi" style="margin-bottom:16px">' +
          statK('Omzet PO Won', rpRingkas(r.won), r.wonN + ' PO · ' + sub, 'g1') +
          (b ? statK('Capaian target', Capaian.persenTeks(b.persen), 'Target ' + rpRingkas(b.target) + (orangan ? ' · ' + orangan : ''), 'g2') + statK(b.sisa ? 'Kurang' : 'Target tercapai', b.sisa ? rpRingkas(b.sisa) : 'Lebih ' + rpRingkas(b.won - b.target), cakupIni ? 'Buku ' + BULAN_PENUH[+d.kini.slice(5, 7) - 1] + ': ' + (Capaian.sisaHari(d) || '-') : label, 'g4')
            : statK('Capaian target', '-', 'Target periode ini belum diisi', 'g2') + statK('Win rate', r.winRate === null ? '-' : r.winRate + '%', 'Won ÷ penawaran terbit', 'g4')) +
          statK('Masih menunggu', rpRingkas(r.kirim), r.kirimN + ' penawaran terkirim', 'g3') + '</div>';
      }
      function grafik(daftar, judul) {
        var tiap = function (k) { return idx12().map(function (i) { return daftar.reduce(function (t, x) { return t + (+(x[k] || [])[i] || 0); }, 0); }); };
        var won = tiap('won'), tgt = tiap('target'), n = tiap('wonN'), ada = tgt.some(Boolean);
        return Grafik.tempat(ctx, { jenis: 'kolom', penuh: true, judul: judul, sub: ada ? 'Omzet PO Won (DPP) dan target per bulan buku' : 'Omzet PO Won (DPP) per bulan buku, dibanding tahun lalu', kolomLabel: 'Bulan', label: BLN.slice(),
          seri: [{ nama: 'Omzet ' + d.tahun, nilai: won }, ada ? { nama: 'Target', nilai: tgt } : { nama: 'Omzet ' + (+d.tahun - 1), nilai: tiap('lalu') }], format: rp, formatSumbu: rpRingkas,
          tipEkstra: function (i) { return '<div class="redup">' + n[i] + ' PO' + (tgt[i] ? ' · ' + Capaian.persenTeks(won[i] / tgt[i] * 100) + ' dari target' : '') + '</div>'; } });
      }
      function idx12() { return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; }

      function htmlTim() {
        var kode = function (x) { return x.cabang || 'Tanpa cabang'; }, cab = {};
        d.sales.forEach(function (x) { cab[kode(x)] = 1; });
        var alat = '';
        if (d.lingkup === 'global' && Object.keys(cab).length > 1) alat += '<select class="in ringkas" data-f="cabang" aria-label="Cabang">' + UI.pilihan([['ALL', 'Semua cabang']].concat(Object.keys(cab).sort().map(function (c) { return [c, c]; })), s.cabang) + '</select>';
        var sumber = d.sales.filter(function (x) { return s.cabang === 'ALL' || !cab[s.cabang] || kode(x) === s.cabang; });
        // sales aktif selalu tampil; nama lain (nonaktif, admin) hanya bila ada angkanya, agar total sama dengan Executive Summary
        var semua = sumber.map(function (x) { return Capaian.ringkas(x, idx); }), baris = semua.filter(function (r) { return r.aktif || r.won || r.kirim || r.target; });
        var adaTarget = baris.some(function (r) { return r.target > 0; });
        if (adaTarget) alat += '<select class="in ringkas" data-f="urut" aria-label="Urutkan">' + UI.pilihan([['omzet', 'Urut omzet'], ['persen', 'Urut % target']], s.urut) + '</select>';
        if (d.bolehTarget) alat += '<span class="isi-penuh"></span><button class="btn utama" data-aksi="atur-target">' + ikon('target') + ' Atur target</button>';
        alat += '</div>';
        baris.sort(function (a, b) { return (adaTarget && s.urut === 'persen' ? (b.persen === null ? -1 : b.persen) - (a.persen === null ? -1 : a.persen) : 0) || b.won - a.won || a.nama.localeCompare(b.nama); });
        var maks = Math.max.apply(null, [1].concat(baris.map(function (r) { return r.won; }))), punya = baris.filter(function (r) { return r.target > 0; }).length;
        var o = alat + '<h3 class="judul-bagian" style="margin-top:0">' + esc(label) + '</h3>' + kepala(Capaian.total(semua), Capaian.persenTim(semua), punya + ' dari ' + baris.length + ' orang punya target');
        o += '<div class="kartu cap-daftar" style="margin-bottom:16px"><div class="cap-judul"><b>Capaian per sales</b><span class="kecil redup">' + (adaTarget ? 'Panjang batang = % dari target' : 'Panjang batang = omzet dibanding yang tertinggi') + ' · ketuk nama untuk rincian</span></div>' +
          (baris.length ? baris.map(function (r) {
            var bar = adaTarget ? (r.target ? Capaian.meter(r.persen, Capaian.persenTeks(r.persen) + ' dari target') : '<div class="kecil redup">Belum ada target</div>') : Capaian.meter(r.won / maks * 99.9, rp(r.won));
            return '<button type="button" class="cap-baris" data-aksi="buka-sales" data-id="' + esc(r.nama) + '"><span class="avatar">' + esc(r.nama.slice(0, 2).toUpperCase()) + '</span>' +
              '<span class="cap-nama"><b>' + esc(r.nama) + '</b><small>' + esc(r.cabang || '-') + (r.aktif ? '' : ' · bukan sales aktif') + '</small></span>' +
              '<span class="cap-tengah">' + bar + '<small>' + r.wonN + ' PO · win rate ' + (r.winRate === null ? '-' : r.winRate + '%') + ' · menunggu ' + rpRingkas(r.kirim) + '</small></span>' +
              '<span class="cap-angka"><b>' + rpRingkas(r.won) + '</b><small>' + (r.target ? (r.persen >= 100 ? '✓ ' : '') + Capaian.persenTeks(r.persen) + ' dari ' + rpRingkas(r.target) : '&nbsp;') + '</small></span>' + ikon('panah') + '</button>';
          }).join('') : UI.kosong('Belum ada sales di cakupan ini.')) + '</div>';
        return o + grafik(sumber, 'Perjalanan tim tahun ' + d.tahun);
      }

      function htmlSatu() {
        var x = d.sales.filter(function (y) { return y.nama.toLowerCase() === h.siapa.toLowerCase(); })[0] || { nama: h.siapa, cabang: '' }, r = Capaian.ringkas(x, idx);
        var pilih = h.r.data.filter(function (q) { return idx.indexOf(q.bulan - 1) > -1; }), won = pilih.filter(function (q) { return q.status === 'Won'; }), kirim = pilih.filter(function (q) { return q.status !== 'Won'; });
        var o = (ctx.q.sales && !sendiri ? '<span class="isi-penuh"></span><button class="btn" data-aksi="kembali-tim">' + ikon('kiri') + ' Semua sales</button>' : '') + '</div>';
        o += '<div class="baris" style="gap:12px;margin-bottom:14px"><span class="avatar besar">' + esc(x.nama.slice(0, 2).toUpperCase()) + '</span><div><h3 style="margin:0">' + esc(x.nama) + '</h3><div class="kecil redup">' + esc(x.cabang || '') + (x.cabang ? ' · ' : '') + esc(label) + '</div></div></div>';
        o += kepala(r, r.target ? r : null, '');
        if (r.target) o += '<div class="kartu isi" style="margin-bottom:16px">' + Capaian.meter(r.persen, Capaian.persenTeks(r.persen) + ' dari target') + '<div class="baris antara kecil" style="margin-top:8px"><span><b>' + rp(r.won) + '</b> tercapai</span><span class="redup">target ' + rp(r.target) + '</span></div></div>';
        o += grafik([x], 'Perjalanan tahun ' + d.tahun);
        var tabel = function (kunci, judul, isi, kosong) {
          return '<h3 class="judul-bagian">' + judul + ' (' + isi.length + ')</h3>' + UI.tabelBertahap(ctx, kunci, isi, function (q) {
            return '<tr><td><div class="judul">' + esc(q.company) + '</div><div class="sub">' + esc(q.nomor) + '</div></td><td data-l="Layanan">' + esc(q.kategori) + '</td><td data-l="Tanggal">' + tglId(q.tanggal) + '</td><td class="tebal" data-l="Nilai DPP">' + rp(q.dpp) + '</td></tr>';
          }, ['Perusahaan', 'Layanan', 'Tanggal', 'Nilai DPP'], { kosong: kosong });
        };
        return o + tabel('won', 'PO Won', won, 'Belum ada PO Won di periode ini.') + tabel('kirim', 'Penawaran yang masih menunggu', kirim, 'Tidak ada penawaran yang menunggu di periode ini.');
      }
    });
  }
});

/* Atur target: isi setahun lalu dibagi rata, atau rinci per bulan. Hanya baris yang berubah yang dikirim. */
function formTarget(d) {
  var daftar = d.sales.filter(function (x) { return x.aktif; }).sort(function (a, b) { return a.nama.localeCompare(b.nama); });
  var isi = daftar.map(function (x) { return (x.target || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).slice(); }), awal = isi.map(String);
  var f = function (v) { return v ? Math.round(v).toLocaleString('id-ID') : ''; }, jml = function (a) { return a.reduce(function (t, v) { return t + v; }, 0); };
  var m = UI.modal({ judul: 'Target penjualan ' + d.tahun, lebar: true, tanpaFokus: true, isi:
    '<p class="redup" style="margin-top:0">Nilai DPP (sebelum PPN). Isi target setahun, sistem membaginya rata ke 12 bulan. Buka "Per bulan" bila tiap bulan berbeda.</p>' +
    (daftar.length ? daftar.map(function (x, i) {
      return '<div class="cap-target" data-i="' + i + '"><div class="cap-target-b"><div class="isi-penuh"><b>' + esc(x.nama) + '</b><div class="kecil redup">' + esc(x.cabang || '-') + '</div></div>' +
        '<input class="in" inputmode="numeric" data-th placeholder="Target setahun" aria-label="Target setahun ' + esc(x.nama) + '" value="' + f(jml(isi[i])) + '"><button type="button" class="btn kecil" data-rinci aria-expanded="false">Per bulan</button></div>' +
        '<div class="cap-bulan tersembunyi">' + BLN.map(function (b, j) { return '<label>' + b + '<input class="in" inputmode="numeric" data-bl="' + j + '" placeholder="0" value="' + f(isi[i][j]) + '"></label>'; }).join('') + '</div></div>';
    }).join('') : UI.kosong('Belum ada akun sales aktif.')),
    tombol: [{ label: 'Batal' }, { label: 'Simpan target', kelas: 'utama', aksi: function (m, b) {
      var items = []; daftar.forEach(function (x, i) { if (String(isi[i]) !== awal[i]) items.push({ sales: x.nama, bulan: isi[i] }); });
      if (!items.length) { UI.toast('Belum ada target yang diubah.', 'peringatan'); return; }
      simpanLalu('capaian.targetSimpan', { tahun: d.tahun, items: items }, b, { modal: m }).catch(function () { });
    } }] });
  m.el.addEventListener('click', function (e) {
    var b = e.target.closest('[data-rinci]'); if (!b) return;
    var w = $('.cap-bulan', b.closest('.cap-target')), tutup = w.classList.toggle('tersembunyi'); b.setAttribute('aria-expanded', String(!tutup));
  });
  m.el.addEventListener('input', function (e) {
    var el = e.target, w = el.closest('.cap-target'); if (!w) return;
    var i = +w.getAttribute('data-i'), v = angka(el.value);
    if (el.hasAttribute('data-th')) {
      var dasar = Math.floor(v / 12); isi[i] = BLN.map(function (_, j) { return j === 11 ? v - dasar * 11 : dasar; });   // sisa pembagian masuk Desember agar jumlahnya persis
      $$('[data-bl]', w).forEach(function (x, j) { x.value = f(isi[i][j]); });
    } else { isi[i][+el.getAttribute('data-bl')] = v; $('[data-th]', w).value = f(jml(isi[i])); }
    el.value = f(v);
  });
}
