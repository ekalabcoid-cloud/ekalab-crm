/* PARAMETER & KOMODITAS — apa yang paling sering diuji: komoditas (matriks sampel), parameter, dan regulasi.
 * Data satu periode diambil sekali (lap.parameter); penyaringan dan pengelompokan dihitung di peramban. */
aksiBaca('lap.parameter');
function awalParam() { return Object.assign(awalLap(), { periode: 'TAHUN', basis: 'DEAL', mat: '', cari: '' }); }

/** Jumlahkan baris menurut kunci. kunci(x) boleh mengembalikan beberapa kunci (satu item punya banyak parameter). */
function rekapParam(baris, kunci) {
  var m = {};
  baris.forEach(function (x) {
    kunci(x).forEach(function (k) {
      var o = m[k] = m[k] || { k: k, titik: 0, deal: 0, item: 0, nilai: 0, _pt: {}, _q: {}, _m: {} };
      o.titik += x[4]; if (x[1] === 'D') o.deal += x[4]; o.item++; o.nilai += x[5]; o._pt[x[6]] = 1; o._q[x[0]] = 1; o._m[x[2]] = 1;
    });
  });
  return Object.keys(m).map(function (k) { var o = m[k]; o.pt = Object.keys(o._pt).length; o.q = Object.keys(o._q).length; return o; }).sort(function (a, b) { return b.titik - a.titik || b.q - a.q || (a.k < b.k ? -1 : 1); });
}

Router.daftar('parameter', {
  judul: 'Parameter & Komoditas', kerangka: 'laporan',
  muat: function () { return [['lap.parameter', payloadLap(st('parameter', awalParam()))]]; },
  render: function (ctx) {
    var s = st('parameter', awalParam());
    return Q('lap.parameter', payloadLap(s)).then(function (d) {
      if (ctx.basi()) return;
      var deal = s.basis !== 'SEMUA', dasar = d.baris.filter(function (x) { return !deal || x[1] === 'D'; }), nmMat = function (k) { return d.mat[k] || k || 'Belum diisi'; }, nmPar = function (k) { return (d.par[k] || {}).n || k; };
      var baris = s.mat ? dasar.filter(function (x) { return x[2] === s.mat; }) : dasar;
      var kom = rekapParam(dasar, function (x) { return [x[2]]; }), par = rekapParam(baris, function (x) { return x[8]; }), duk = rekapParam(baris, function (x) { return x[9]; }), reg = rekapParam(baris, function (x) { return [x[3]]; });
      var tot = rekapParam(baris, function () { return ['x']; })[0] || { titik: 0, q: 0, pt: 0 }, semuaTitik = kom.reduce(function (a, x) { return a + x.titik; }, 0), c = d.cakup;
      var mats = {}; d.baris.forEach(function (x) { mats[x[2]] = 1; }); if (s.mat) mats[s.mat] = 1;
      var unit = deal ? 'PO Won' : 'penawaran', persen = function (v, t) { return t ? (Math.round(v / t * 1000) / 10).toString().replace('.', ',') + '%' : '-'; };

      var h = alatPeriode(s, d) + '<div class="baris tanpa-cetak" style="gap:10px;margin-bottom:14px">' + pilPil([['DEAL', 'Yang dikerjakan (PO Won)'], ['SEMUA', 'Semua yang ditawarkan']], deal ? 'DEAL' : 'SEMUA', 'basis') +
        '<select class="in ringkas" data-f="mat" aria-label="Komoditas">' + UI.pilihan(Object.keys(mats).map(function (k) { return [k, nmMat(k)]; }).sort(function (a, b) { return a[1].localeCompare(b[1]); }), s.mat, 'Semua komoditas') + '</select></div>';
      h += '<div class="banner" style="margin-bottom:14px">' + ikon('jam') + '<span><b>' + esc(d.label) + '</b>' + (d.cabang !== 'ALL' ? ' · ' + esc(NAMA_CABANG[d.cabang] || d.cabang) : '') +
        '. Dihitung per titik uji (jumlah titik × frekuensi). ' + (c.won ? '<b>' + c.wonRinci + ' dari ' + c.won + ' PO Won</b> punya rincian parameter; sisanya tidak dibuat lewat Penawaran & RAB, atau bukan pekerjaan uji.' : 'Belum ada PO Won di periode ini.') + '</span></div>';
      h += '<div class="kisi kisi-4" style="margin-bottom:16px">' + statK('Titik uji', angkaId(tot.titik), 'dari ' + tot.q + ' ' + unit + ' · ' + tot.pt + ' perusahaan', 'g1') +
        statK('Komoditas teratas', kom.length ? esc(nmMat(kom[0].k)) : '-', kom.length ? persen(kom[0].titik, semuaTitik) + ' dari semua titik' : '', 'g3') +
        statK('Parameter teratas', par.length ? esc(nmPar(par[0].k)) : '-', par.length ? angkaId(par[0].titik) + ' titik' : '', 'g4') + statK('Jenis parameter', angkaId(par.length), 'di luar data pendukung', 'g2') + '</div>';
      if (!baris.length) { ctx.el.innerHTML = h + '<div class="kartu isi">' + UI.kosong(deal ? 'Belum ada PO Won yang punya rincian parameter di periode ini. Coba "Semua yang ditawarkan" atau periode lain.' : 'Belum ada penawaran uji di periode ini.') + '</div>'; pasangPeriode(ctx, s); return; }

      var bat = function (judul, sub, kolom, l, nama) { return Grafik.tempat(ctx, { jenis: 'hbar', penuh: true, judul: judul, sub: sub, kolomLabel: kolom, label: l.map(function (x) { return nama(x.k); }), seri: [{ nama: 'Titik uji', nilai: l.map(function (x) { return x.titik; }) }], format: angkaId, formatSumbu: angkaId,
        tipEkstra: function (i) { return '<div class="redup">' + l[i].q + ' ' + unit + ' · ' + l[i].pt + ' perusahaan</div>'; } }); };
      h += '<div class="kisi grafik-kisi">' + (s.mat ? '' : bat('Komoditas paling sering diuji', 'Jumlah titik uji', 'Komoditas', kom.slice(0, 12), nmMat)) +
        bat('Parameter paling sering diuji', (s.mat ? nmMat(s.mat) + ' · ' : '') + (par.length > 15 ? '15 teratas dari ' + par.length : 'Jumlah titik uji'), 'Parameter', par.slice(0, 15), nmPar) + '</div>';
      var kepala = function (judul, id) { return '<div class="baris-antara" style="margin:18px 0 10px"><h3 class="judul-bagian" style="margin:0">' + judul + '</h3><button class="btn kecil tanpa-cetak" data-aksi="xls" data-id="' + id + '">' + ikon('unggah') + ' Excel</button></div>'; };
      var sel = function (l, v, tebal) { return '<td class="angka' + (tebal ? ' tebal' : '') + '" data-l="' + l + '">' + v + '</td>'; }, kaLabel = function (a) { return a.map(function (t, i) { return i ? '<th style="text-align:right">' + t + '</th>' : '<th>' + t + '</th>'; }).join(''); };
      var tabelKR = function (kol, l, nama) { return '<div class="kartu wadah-tabel"><table class="tb responsif"><thead><tr>' + kaLabel([kol, 'Titik uji', 'Porsi'].concat(deal ? ['PO Won'] : ['Penawaran', 'Titik Won'], ['Perusahaan'], d.lihatNilai ? ['Nilai item'] : [])) + '</tr></thead><tbody>' +
        l.map(function (x) { var t = l.reduce(function (a, y) { return a + y.titik; }, 0); return '<tr><td>' + nama(x.k) + '</td>' + sel('Titik uji', angkaId(x.titik), 1) + sel('Porsi', persen(x.titik, t)) + sel(deal ? 'PO Won' : 'Penawaran', x.q) + (deal ? '' : sel('Titik Won', angkaId(x.deal))) + sel('Perusahaan', x.pt) + (d.lihatNilai ? sel('Nilai item', rp(x.nilai)) : '') + '</tr>'; }).join('') + '</tbody></table></div>'; };
      if (!s.mat) h += kepala('Komoditas', 'kom') + tabelKR('Komoditas', kom, function (k) { return '<button class="btn mini" data-aksi="pilih-mat" data-id="' + esc(k) + '" title="Lihat parameternya">' + esc(nmMat(k)) + '</button>'; });
      h += kepala('Parameter', 'par') + '<div class="cari" style="margin-bottom:12px">' + ikon('cari') + '<input class="in" data-cari placeholder="Cari parameter…" value="' + esc(s.cari) + '"></div>';
      var no = {}; par.forEach(function (x, i) { no[x.k] = i + 1; });
      h += UI.tabelBertahap(ctx, 'utama', par.filter(function (x) { return cocokCari({ n: nmPar(x.k) }, s.cari, ['n']); }), function (x) {
        var p = d.par[x.k] || {};
        return '<tr><td data-l="Peringkat">' + no[x.k] + '</td><td><b>' + esc(nmPar(x.k)) + '</b><div class="sub">' + esc([p.s, p.sub && 'lab ' + p.sub].filter(Boolean).join(' · ')) + '</div></td><td data-l="Komoditas">' + esc(Object.keys(x._m).map(nmMat).join(', ')) + '</td>' +
          sel('Titik uji', angkaId(x.titik), 1) + (deal ? '' : sel('Titik Won', angkaId(x.deal))) + sel(deal ? 'PO Won' : 'Penawaran', x.q) + sel('Perusahaan', x.pt) + '</tr>';
      }, ['#', 'Parameter', 'Komoditas', 'Titik uji'].concat(deal ? ['PO Won'] : ['Titik Won', 'Penawaran'], ['Perusahaan']), { kosong: 'Tidak ada parameter yang cocok.' });
      if (duk.length) h += '<p class="kecil redup">Data pendukung emisi tidak masuk peringkat karena selalu ikut diukur: ' + esc(duk.slice(0, 8).map(function (x) { return nmPar(x.k) + ' (' + angkaId(x.titik) + ')'; }).join(', ')) + (duk.length > 8 ? ', dan ' + (duk.length - 8) + ' lainnya' : '') + '.</p>';
      var nmReg = function (k) { var r = d.reg[k] || {}; return (r.n || k || '-') + (r.pt ? ' · ' + r.pt : ''); };
      h += kepala('Regulasi dan pertek', 'reg') + tabelKR('Regulasi', reg.slice(0, 50), function (k) { return esc(nmReg(k)); });
      ctx.el.innerHTML = h;
      pasangPeriode(ctx, s);
      ctx.aksi('pilih-mat', function (k) { s.mat = k; s.n_utama = 60; ctx.muatUlang(); window.scrollTo(0, 0); });
      ctx.aksi('xls', function (id) {
        var umum = function (x, nama) { var o = nama; o.Titik_Uji = x.titik; o.Titik_Won = x.deal; o[deal ? 'PO_Won' : 'Penawaran'] = x.q; o.Perusahaan = x.pt; if (d.lihatNilai && id !== 'par') o.Nilai_Item = x.nilai; return o; };
        var isi = id === 'kom' ? kom.map(function (x) { return umum(x, { Komoditas: nmMat(x.k) }); }) : id === 'reg' ? reg.map(function (x) { return umum(x, { Regulasi: nmReg(x.k) }); }) :
          par.map(function (x) { var p = d.par[x.k] || {}; return umum(x, { Parameter: nmPar(x.k), Satuan: p.s, Lab_Subkon: p.sub, Komoditas: Object.keys(x._m).map(nmMat).join(', ') }); });
        Excel.ekspor(isi, { kom: 'komoditas', par: 'parameter', reg: 'regulasi' }[id] + ' ' + d.label.replace(/ \(.*$/, ''), { kom: 'Komoditas', par: 'Parameter', reg: 'Regulasi' }[id]);
      });
    });
  }
});
