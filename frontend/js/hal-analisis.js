/* ANALISIS PASAR — nilai penjualan per daerah, industri, layanan, dan jalur konsultan.
 * Data satu periode diambil sekali (analisis.pasar); filter, pengelompokan, dan penelusuran dihitung di peramban tanpa menunggu server. */
aksiBaca('analisis.pasar');

var KOSONG_AP = '-', GRUP_AP = [['PROV', 'Provinsi'], ['KOTA', 'Kota / Kab.'], ['IND', 'Industri'], ['KAT', 'Layanan'], ['KONS', 'Konsultan']];
function awalAnalisis() { return Object.assign(awalLap(), { periode: 'TAHUN', grup: 'PROV', prov: '', kota: '', ind: '', kat: '', jalur: '', cari: '', isian: 'ALL' }); }
function labelKotaAp(k) { var x = k.split('|'); return x[0] === KOSONG_AP ? 'Daerah belum diisi' : x[1] || x[0] + ' (kota belum diisi)'; }

/** Baris server (larik ringkas) → objek dengan kunci tiap dimensi. */
function uraiAnalisis(d) {
  if (d._baris) return d._baris;
  var b = (d.baris || []).map(function (x) {
    var p = d.pt[x[4]] || {}, prov = p.prov || KOSONG_AP;
    return { id: x[0], nomor: x[1], status: x[2], tgl: x[3], ptK: x[4], nilai: x[5], kat: x[6], kons: x[7], sales: x[8], alasan: x[9], pt: p.n || x[4], p: p,
      PROV: prov, KOTA: prov + '|' + (p.kota || ''), IND: p.ind || KOSONG_AP, KAT: x[6], KONS: x[7] || KOSONG_AP };
  });
  Object.defineProperty(d, '_baris', { value: b, enumerable: false });   // tidak ikut tersimpan di sessionStorage
  return b;
}
function labelGrupAp(d, grup, k) {
  if (grup === 'KOTA') return labelKotaAp(k);
  if (grup === 'KAT') return (d.kategori || {})[k] || k;
  if (k !== KOSONG_AP) return k;
  return { PROV: 'Daerah belum diisi', IND: 'Industri belum diisi', KONS: 'Langsung (tanpa konsultan)' }[grup];
}
/** Jumlahkan per kunci. Jumlah QL dihitung unik, karena satu QL bisa terbagi ke beberapa perusahaan. */
function rekapAp(baris, kunci) {
  var m = {}, urut = [];
  baris.forEach(function (b) {
    var k = kunci(b), o = m[k];
    if (!o) { o = m[k] = { k: k, won: 0, pipeline: 0, lost: 0, _w: {}, _t: {}, _l: {}, _p: {}, contoh: b }; urut.push(o); }
    if (b.status === 'Won') { o.won += b.nilai; o._w[b.id] = 1; } else if (b.status === 'Terkirim') { o.pipeline += b.nilai; o._t[b.id] = 1; } else { o.lost += b.nilai; o._l[b.id] = 1; }
    o._p[b.ptK] = 1;
  });
  urut.forEach(function (o) {
    o.wonN = Object.keys(o._w).length; o.terkirimN = Object.keys(o._t).length; o.lostN = Object.keys(o._l).length; o.ptN = Object.keys(o._p).length;
    var n = o.wonN + o.terkirimN + o.lostN; o.winRate = n ? Math.round(o.wonN / n * 100) : 0;
  });
  return urut.sort(function (a, b) { return b.won - a.won || b.pipeline - a.pipeline || b.lost - a.lost; });
}
function saringAp(baris, s) {
  return baris.filter(function (b) {
    return (!s.prov || b.PROV === s.prov) && (!s.kota || b.KOTA === s.kota) && (!s.ind || b.IND === s.ind) && (!s.kat || b.KAT === s.kat) &&
      (!s.jalur || (s.jalur === 'LANGSUNG' ? !b.kons : s.jalur === 'KONSULTAN' ? !!b.kons : b.kons === s.jalur.slice(2)));
  });
}

Router.daftar('analisis', {
  judul: 'Analisis Daerah & Industri', kerangka: 'laporan',
  muat: function () { return [['analisis.pasar', payloadLap(st('analisis', awalAnalisis()))]]; },
  render: function (ctx) {
    var s = st('analisis', awalAnalisis());
    return Q('analisis.pasar', payloadLap(s)).then(function (d) {
      if (ctx.basi()) return;
      if (s.kota && s.kota.split('|')[0] !== s.prov) s.kota = '';
      var semua = uraiAnalisis(d), baris = saringAp(semua, s), tot = rekapAp(baris, function () { return 'x'; })[0] || { won: 0, pipeline: 0, wonN: 0, terkirimN: 0, lostN: 0, winRate: 0, ptN: 0 };

      // pilihan filter diambil dari data periode ini; pilihan aktif tetap ditampilkan walau periodenya kosong
      var opsi = function (dim, aktif, sumber) {
        var o = rekapAp(sumber || semua, function (b) { return b[dim]; }).map(function (x) { return [x.k, labelGrupAp(d, dim, x.k)]; });
        if (aktif && !o.some(function (x) { return x[0] === aktif; })) o.push([aktif, labelGrupAp(d, dim, aktif)]);
        return o.sort(function (a, b) { return a[1].localeCompare(b[1]); });
      };
      var pilih = function (f, label, daftar) { return '<select class="in ringkas" data-f="' + f + '" aria-label="' + label + '" style="flex:1 1 140px;max-width:240px;min-width:0">' + UI.pilihan(daftar, s[f], label) + '</select>'; };
      var kons = opsi('KONS', '').filter(function (x) { return x[0] !== KOSONG_AP; }).map(function (x) { return ['K:' + x[0], '· ' + x[1]]; });
      if (s.jalur.indexOf('K:') === 0 && !kons.some(function (x) { return x[0] === s.jalur; })) kons.push([s.jalur, '· ' + s.jalur.slice(2)]);
      var adaFilter = s.prov || s.kota || s.ind || s.kat || s.jalur;
      var saringan = pilih('prov', 'Semua provinsi', opsi('PROV', s.prov)) +
        (s.prov && s.prov !== KOSONG_AP ? pilih('kota', 'Semua kota', opsi('KOTA', s.kota, semua.filter(function (b) { return b.PROV === s.prov; }))) : '') +
        pilih('ind', 'Semua industri', opsi('IND', s.ind)) + pilih('kat', 'Semua layanan', opsi('KAT', s.kat)) +
        pilih('jalur', 'Langsung & konsultan', [['LANGSUNG', 'Langsung saja'], ['KONSULTAN', 'Via konsultan saja']].concat(kons)) +
        (adaFilter ? '<button class="btn kecil" data-aksi="hapus-filter">' + ikon('tutup') + ' Hapus filter</button>' : '');
      var html = alatPeriode(s, d) + '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px" class="tanpa-cetak">' + saringan + '</div>';   // di luar .alat (menempel di atas) agar tidak menutupi layar HP
      html += '<div class="banner" style="margin-bottom:14px">' + ikon('jam') + '<span><b>' + esc(d.label) + '</b>' + (d.cabang !== 'ALL' ? ' · ' + esc(NAMA_CABANG[d.cabang] || d.cabang) : '') +
        '. Nilai DPP sebelum PPN. Daerah dan industri mengikuti perusahaan lokasi pekerjaan, juga bila dibeli lewat konsultan.</span></div>';

      // angka ringkas
      var wonL = baris.filter(function (b) { return b.status === 'Won'; }), jml = function (f) { return wonL.reduce(function (a, b) { return a + (f(b) ? b.nilai : 0); }, 0); };
      var persen = function (v) { return tot.won ? Math.round(v / tot.won * 100) + '%' : '-'; };
      html += '<div class="kisi kisi-4" style="margin-bottom:16px">' +
        statK('PO Won (DPP)', rpRingkas(tot.won), tot.wonN + ' PO · ' + rekapAp(wonL, function (b) { return b.ptK; }).length + ' perusahaan', 'g3') +
        statK('Pipeline terkirim', rpRingkas(tot.pipeline), tot.terkirimN + ' QL menunggu keputusan', 'g1') +
        statK('Win rate', tot.winRate + '%', 'Won ÷ QL terbit · ' + tot.lostN + ' lost', 'g4') +
        statK('Data lengkap', persen(jml(function (b) { return b.p.prov && b.p.ind; })), 'dari nilai Won · daerah ' + persen(jml(function (b) { return b.p.prov; })) + ', industri ' + persen(jml(function (b) { return b.p.ind; })), 'g2') + '</div>';

      // kelompok
      var grup = rekapAp(baris, function (b) { return b[s.grup]; }), nama = GRUP_AP.filter(function (g) { return g[0] === s.grup; })[0][1];
      html += '<div class="baris-antara" style="margin-bottom:10px">' + pilPil(GRUP_AP, s.grup, 'grup') + '<button class="btn kecil" data-aksi="xls-grup">' + ikon('unggah') + ' Excel</button></div>';
      if (!baris.length) html += '<div class="kartu isi">' + UI.kosong('Tidak ada penawaran untuk pilihan ini.') + '</div>';
      else {
        var atas = grup.slice(0, 12);
        html += Grafik.tempat(ctx, { jenis: 'hbar', penuh: true, judul: 'Penjualan per ' + nama.toLowerCase(), sub: grup.length > 12 ? '12 teratas dari ' + grup.length + '; selengkapnya di tabel' : 'PO Won dan pipeline terkirim (DPP)', kolomLabel: nama,
          label: atas.map(function (x) { return labelGrupAp(d, s.grup, x.k); }),
          seri: [{ nama: 'PO Won', nilai: atas.map(function (x) { return x.won; }) }, { nama: 'Pipeline terkirim', nilai: atas.map(function (x) { return x.pipeline; }) }], format: rp, formatSumbu: rpRingkas,
          tipEkstra: function (i) { return '<div class="redup">' + atas[i].wonN + ' PO · ' + atas[i].ptN + ' perusahaan · win rate ' + atas[i].winRate + '%</div>'; } });
        var ka = function (t) { return '<th style="text-align:right">' + t + '</th>'; };
        html += '<div class="kartu wadah-tabel" style="margin:16px 0"><table class="tb responsif"><thead><tr><th>' + nama + '</th>' + ['Nilai Won', 'Porsi', 'PO', 'Pipeline', 'Lost', 'Win rate', 'Perusahaan'].map(ka).join('') + '</tr></thead><tbody>' +
          grup.map(function (x) {
            return '<tr><td><button class="btn mini" data-aksi="telusuri" data-id="' + esc(x.k) + '" title="Saring ke kelompok ini">' + esc(labelGrupAp(d, s.grup, x.k)) + '</button></td><td class="angka tebal" data-l="Nilai Won">' + rp(x.won) + '</td><td class="angka" data-l="Porsi">' + persen(x.won) +
              '</td><td class="angka" data-l="PO">' + x.wonN + '</td><td class="angka" data-l="Pipeline">' + rp(x.pipeline) + '</td><td class="angka" data-l="Lost">' + x.lostN + '</td><td class="angka" data-l="Win rate">' + x.winRate + '%</td><td class="angka" data-l="Perusahaan">' + x.ptN + '</td></tr>';
          }).join('') + '</tbody></table></div><p class="kecil redup" style="margin-top:-8px">Klik nama kelompok untuk menelusuri lebih dalam. PO untuk beberapa perusahaan dibagi rata per lokasi, jadi jumlah PO antarkelompok bisa melebihi total.</p>';
      }

      // perusahaan
      var pt = rekapAp(baris, function (b) { return b.ptK; }), tanpaD = function (x) { return !x.contoh.p.prov || !x.contoh.p.kota; }, tanpaI = function (x) { return !x.contoh.p.ind; };
      var nD = pt.filter(tanpaD).length, nI = pt.filter(tanpaI).length;
      var tampil = pt.filter(function (x) { return (s.isian === 'ALL' || (s.isian === 'DAERAH' ? tanpaD(x) : tanpaI(x))) && cocokCari({ n: x.contoh.pt, a: x.contoh.p.kotaAsli, k: x.contoh.p.kota, p: x.contoh.p.prov, i: x.contoh.p.indAsli, g: x.contoh.p.ind }, s.cari, ['n', 'a', 'k', 'p', 'i', 'g']); });
      html += '<div class="baris-antara" style="margin:18px 0 10px"><h3 class="judul-bagian" style="margin:0">Perusahaan</h3><button class="btn kecil" data-aksi="xls-rinci">' + ikon('unggah') + ' Excel rincian per penawaran</button></div>' +
        '<div style="margin-bottom:10px">' + pilPil([['ALL', 'Semua', pt.length], ['DAERAH', 'Kota belum diisi', nD], ['INDUSTRI', 'Industri belum diisi', nI]], s.isian, 'isian') + '</div>' +
        '<div class="cari" style="margin-bottom:12px">' + ikon('cari') + '<input class="in" data-cari placeholder="Cari perusahaan, kota, industri…" value="' + esc(s.cari) + '"></div>';
      html += UI.tabelBertahap(ctx, 'utama', tampil, function (x) {
        var p = x.contoh.p, hal = x.wonN ? 'customers' : 'leads', kurang = (tanpaD(x) || tanpaI(x)) && Router.bolehBuka(hal);
        return '<tr><td><div class="judul">' + esc(x.contoh.pt) + '</div>' + (x.contoh.kons ? '<div class="sub">via ' + esc(x.contoh.kons) + '</div>' : '') + '</td>' +
          '<td data-l="Daerah"><div>' + esc(p.prov ? labelKotaAp(p.prov + '|' + p.kota) : 'Belum diisi') + '</div>' + (p.prov && p.kota ? '<div class="sub">' + esc(p.prov) + '</div>' : !p.prov && p.kotaAsli ? '<div class="sub">Tidak dikenali: ' + esc(p.kotaAsli.slice(0, 60)) + '</div>' : '') + '</td>' +
          '<td data-l="Industri"><div>' + esc(p.ind || 'Belum diisi') + '</div>' + (p.indAsli && p.indAsli.toLowerCase() !== p.ind.toLowerCase() ? '<div class="sub">' + esc(p.indAsli.slice(0, 60)) + '</div>' : '') + '</td>' +
          '<td class="angka tebal" data-l="Nilai Won">' + rp(x.won) + '</td><td class="angka" data-l="Pipeline">' + rp(x.pipeline) + '</td><td class="angka" data-l="PO / QL">' + x.wonN + ' / ' + (x.wonN + x.terkirimN + x.lostN) + '</td>' +
          '<td class="aksi">' + (kurang ? '<button class="btn kecil" data-aksi="lengkapi" data-id="' + esc(x.contoh.pt) + '" data-hal="' + hal + '">' + ikon('edit') + ' Lengkapi</button>' : '') + '</td></tr>';
      }, ['Perusahaan', 'Daerah', 'Industri', 'Nilai Won', 'Pipeline', 'PO / QL', ''], { kosong: 'Tidak ada perusahaan yang cocok.' });
      ctx.el.innerHTML = html;
      pasangPeriode(ctx, s);

      ctx.aksi('hapus-filter', function () { s.prov = s.kota = s.ind = s.kat = s.jalur = ''; ctx.muatUlang(); });
      ctx.aksi('telusuri', function (k) {
        s.n_utama = 60;
        if (s.grup === 'PROV') { s.prov = k; s.kota = ''; s.grup = k === KOSONG_AP ? 'IND' : 'KOTA'; }
        else if (s.grup === 'KOTA') { s.prov = k.split('|')[0]; s.kota = s.prov === KOSONG_AP ? '' : k; s.grup = 'IND'; }
        else if (s.grup === 'IND') { s.ind = k; s.grup = 'PROV'; }
        else if (s.grup === 'KAT') { s.kat = k; s.grup = 'IND'; }
        else { s.jalur = k === KOSONG_AP ? 'LANGSUNG' : 'K:' + k; s.grup = 'PROV'; }
        ctx.muatUlang();
      });
      ctx.aksi('lengkapi', function (nm, t) {
        var hal = t.getAttribute('data-hal');
        if (hal === 'customers') Object.assign(st('customers', { cari: '', tier: 'ALL', sales: 'ALL', urut: 'jadwal' }), { cari: nm, tier: 'ALL', sales: 'ALL' });
        else Object.assign(st('leads', { cari: '', status: 'AKTIF', sales: 'ALL' }), { cari: nm, status: 'ALL', sales: 'ALL' });
        Router.ke(hal);
      });
      var berkas = function (x) { return x + ' ' + d.label.replace(/ \(cut-off.*$/, ''); };
      ctx.aksi('xls-grup', function () {
        Excel.ekspor(grup.map(function (x) {
          var o = {}; if (s.grup === 'KOTA') o.Provinsi = labelGrupAp(d, 'PROV', x.k.split('|')[0]);
          o[nama] = labelGrupAp(d, s.grup, x.k);
          return Object.assign(o, { 'Nilai Won (DPP)': x.won, 'Jumlah PO': x.wonN, 'Pipeline (DPP)': x.pipeline, 'QL terkirim': x.terkirimN, 'QL lost': x.lostN, 'Win rate %': x.winRate, 'Perusahaan': x.ptN });
        }), berkas('Analisis per ' + nama), nama);
      });
      ctx.aksi('xls-rinci', function () {
        Excel.ekspor(baris.map(function (b) {
          return { 'Nomor QL': b.nomor, 'Tanggal': b.tgl, 'Status': b.status, 'Perusahaan': b.pt, 'Provinsi': b.p.prov, 'Kota / Kab.': b.p.kota, 'Kota (isian asli)': b.p.kotaAsli, 'Kelompok industri': b.p.ind, 'Industri (isian asli)': b.p.indAsli,
            'Layanan': labelGrupAp(d, 'KAT', b.kat), 'Jalur': b.kons ? 'Via konsultan' : 'Langsung', 'Konsultan': b.kons, 'Sales': b.sales, 'Nilai DPP': b.nilai, 'Alasan lost': b.alasan };
        }), berkas('Rincian analisis'), 'Rincian');
      });
    });
  }
});
