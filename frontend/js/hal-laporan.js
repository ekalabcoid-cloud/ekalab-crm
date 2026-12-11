/* LAPORAN — Executive Summary (dual-tracking Sales vs Finance + SCQA + Export PDF), Analytics & Laporan, Leaderboard. */
var NAMA_CABANG = { PST: 'Pusat', SMG: 'Semarang', DPK: 'Depok' };
function awalLap() { return { periode: 'BULAN', bulan: '', tahun: String(new Date().getFullYear()), mulai: '', selesai: '', cabang: 'ALL' }; }
function payloadLap(s) {
  var p = { periode: s.periode };
  if (s.periode === 'BULAN' && s.bulan) p.bulan = s.bulan;
  if (s.periode === 'TAHUN') p.tahun = s.tahun;
  if (s.periode === 'CUSTOM') { p.mulai = s.mulai; p.selesai = s.selesai; }
  if (s.cabang && s.cabang !== 'ALL') p.cabang = s.cabang;
  return p;
}
function alatPeriode(s, d, ekstra) {
  var th = new Date().getFullYear(), h = '<div class="alat">' + pilPil([['BULAN', 'Bulan buku'], ['BULAN_LALU', 'Bulan lalu'], ['TAHUN', 'Tahun buku'], ['ALL', 'Semua'], ['CUSTOM', 'Rentang tanggal']], s.periode, 'periode');
  if (s.periode === 'BULAN') h += '<input class="in ringkas" type="month" data-fp="bulan" value="' + esc(s.bulan || d.bb || '') + '" aria-label="Bulan buku">';
  if (s.periode === 'TAHUN') h += '<select class="in ringkas" data-f="tahun" aria-label="Tahun buku">' + UI.pilihan([th + 1, th, th - 1, th - 2, th - 3].map(String), s.tahun) + '</select>';
  if (s.periode === 'CUSTOM') h += '<input class="in ringkas" type="date" data-fp="mulai" value="' + esc(s.mulai) + '" aria-label="Mulai"><span class="redup">s/d</span><input class="in ringkas" type="date" data-fp="selesai" value="' + esc(s.selesai) + '" aria-label="Selesai">';
  if (d.bolehCabang) {
    var daftar = s.cabangDaftar = s.cabangDaftar || ['PST', 'SMG', 'DPK'];
    Object.keys(d.cabangStat || {}).forEach(function (k) { if (daftar.indexOf(k) < 0) daftar.push(k); });
    h += '<select class="in ringkas" data-f="cabang" aria-label="Cabang">' + UI.pilihan([['ALL', 'Semua cabang']].concat(daftar.map(function (k) { return [k, NAMA_CABANG[k] || k]; })), s.cabang) + '</select>';
  }
  return h + (ekstra || '') + '</div>';
}
function pasangPeriode(ctx, s) {
  pasangAlat(ctx, s);
  ctx.on('change', 'input[data-fp]', function (el) { s[el.getAttribute('data-fp')] = el.value; if (s.periode !== 'CUSTOM' || (s.mulai && s.selesai)) ctx.muatUlang(); });
}
function statK(label, nilai, sub, g) { return '<div class="kartu stat warna ' + (g || 'g1') + '"><div class="lbl">' + label + '</div><div class="nilai">' + nilai + '</div>' + (sub ? '<div class="kecil redup">' + sub + '</div>' : '') + '</div>'; }

// ============================================================ EXECUTIVE SUMMARY
Router.daftar('executive', {
  kerangka: 'laporan',
  muat: function () { return [['exec.data', payloadLap(st('executive', awalLap()))]]; },
  render: function (ctx) {
    var s = st('executive', awalLap()), p = payloadLap(s), kunciSnap = JSON.stringify(p);
    if (s.cetakScqa === undefined) s.cetakScqa = true;
    return Q('exec.data', p).then(function (d) {
      if (ctx.basi()) return;
      var k = d.kpi, f = d.finance, L = d.loyal || {}, sc = (s.scqa && s.scqa.kunci === kunciSnap) ? s.scqa : null;
      var cab = d.cabang && d.cabang !== 'ALL' ? (NAMA_CABANG[d.cabang] || d.cabang) : 'Semua cabang';
      var html = alatPeriode(s, d, '<span class="isi-penuh"></span><button class="btn utama" data-aksi="cetak">' + ikon('file') + ' Export PDF</button>');
      html += '<div class="kepala-cetak"><h2>Executive Summary · Ekalab CRM</h2><div>PT Eka Akurasi Envitama · ' + esc(d.label) + ' · ' + esc(cab) + ' · dicetak ' + tglId(isoHari()) + '</div></div>';
      html += '<div class="banner" style="margin-bottom:14px">' + ikon('jam') + '<span><b>' + esc(d.label) + '</b> · ' + esc(cab) + '. Omzet dihitung dari DPP (sebelum PPN 11%).</span></div>';
      html += '<div class="kisi kisi-4" style="margin-bottom:16px">' +
        statK('PO Won (DPP)', rpRingkas(k.won), k.wonN + ' PO · tagihan inkl. PPN ' + rpRingkas(k.tagihanWon), 'g3') +
        statK('Pipeline terkirim', rpRingkas(k.pipeline), k.terkirimN + ' QL menunggu keputusan', 'g1') +
        statK('Win rate', k.winRate + '%', 'Won ÷ QL terbit · ' + k.winRateTutup + '% dari yang sudah diputuskan', 'g4') +
        statK('Rata-rata nilai deal', rpRingkas(k.rataDeal), k.lostN + ' lost · ' + k.leads + ' leads masuk', 'g2') + '</div>';
      // SCQA
      html += '<div class="kartu isi scqa' + (s.cetakScqa ? '' : ' tanpa-cetak') + '" style="margin-bottom:16px"><div class="baris antara" style="margin-bottom:10px"><h3 style="margin:0">' + ikon('spark') + ' Ringkasan Eksekutif (SCQA)</h3>' +
        '<div class="baris tanpa-cetak"><label class="cek"><input type="checkbox" data-cetak-scqa' + (s.cetakScqa ? ' checked' : '') + '> Cetak di PDF</label>' +
        '<button class="btn kecil utama" data-aksi="scqa">' + ikon('spark') + (sc ? ' Generate ulang' : ' Generate dengan AI') + '</button></div></div>' +
        (sc ? '<div class="kecil redup tanpa-cetak" style="margin-bottom:8px">Sumber: ' + esc(sc.sumber) + '. Teks bisa diedit sebelum dicetak.</div>' : '<div class="kecil redup tanpa-cetak" style="margin-bottom:8px">Klik Generate. Tanpa API key AI, sistem menyusun SCQA dari angka riil periode ini.</div>') +
        '<div class="kisi kisi-2">' + [['situation', 'S · Situation'], ['complication', 'C · Complication'], ['question', 'Q · Question'], ['answer', 'A · Answer']].map(function (x) {
          var v = sc ? sc.data[x[0]] || '' : '';
          return '<div><label>' + x[1] + '</label><textarea class="in tanpa-cetak" rows="4" data-scqa="' + x[0] + '" placeholder="Belum dibuat">' + esc(v) + '</textarea><div class="cetak-saja teks-cetak" data-scqa-cetak="' + x[0] + '">' + esc(v) + '</div></div>';
        }).join('') + '</div></div>';
      // dual tracking
      var porsi = function (a) { return k.won ? Math.round(a / k.won * 100) + '% dari PO Won' : '-'; };
      html += '<h3 class="judul-bagian">Dual-tracking: Sales vs Finance</h3><div class="kisi kisi-4" style="margin-bottom:16px">' +
        statK('Invoice terbit', rpRingkas(f.inv), porsi(f.inv), 'g1') + statK('Sudah lunas', rpRingkas(f.lunas), f.inv ? Math.round(f.lunas / f.inv * 100) + '% dari invoice' : '-', 'g3') +
        statK('Carry-over (belum ditagih)', rpRingkas(f.co), f.coN + ' PO · ' + porsi(f.co), 'g2') + statK('Kontrak berkala', rpRingkas(f.kontrak), f.kontrakN + ' jadwal kontrak', 'g4') + '</div>';
      // grafik
      var bl = d.bulanan || [], lb = bl.map(function (b) { return labelBulan(b.bulan); });
      html += '<div class="kisi grafik-kisi">' +
        Grafik.tempat(ctx, { jenis: 'hbar', penuh: true, judul: 'Omzet per kategori layanan', sub: 'PO Won dan pipeline terkirim (DPP)', kolomLabel: 'Kategori', label: d.kategori.map(function (x) { return x.label; }),
          seri: [{ nama: 'PO Won', nilai: d.kategori.map(function (x) { return x.won; }) }, { nama: 'Pipeline terkirim', nilai: d.kategori.map(function (x) { return x.pipeline; }) }], format: rp, formatSumbu: rpRingkas }) +
        Grafik.tempat(ctx, { jenis: 'kolom', penuh: true, judul: 'Penawaran terbit vs PO Won per bulan buku', sub: 'Nilai DPP', kolomLabel: 'Bulan', label: lb,
          seri: [{ nama: 'QL terbit', nilai: bl.map(function (b) { return b.qlNilai; }) }, { nama: 'PO Won', nilai: bl.map(function (b) { return b.won; }) }], format: rp, formatSumbu: rpRingkas,
          tipEkstra: function (i) { return '<div class="redup">' + bl[i].qlN + ' QL · ' + bl[i].wonN + ' PO · konversi ' + bl[i].konversi + '%</div>'; } }) +
        Grafik.tempat(ctx, { jenis: 'garis', penuh: true, judul: 'PO Won vs invoice terbit per bulan buku', sub: 'Selisih = carry-over yang belum ditagih', kolomLabel: 'Bulan', label: lb,
          seri: [{ nama: 'PO Won', nilai: bl.map(function (b) { return b.won; }) }, { nama: 'Invoice terbit', nilai: bl.map(function (b) { return b.inv; }) }], format: rp, formatSumbu: rpRingkas }) + '</div>';
      // tabel bulanan
      html += '<div class="kartu wadah-tabel" style="margin:16px 0"><table class="tb"><thead><tr><th>Bulan buku</th><th style="text-align:right">QL terbit</th><th style="text-align:right">Nilai QL</th><th style="text-align:right">PO Won</th><th style="text-align:right">Nilai Won</th><th style="text-align:right">Konversi</th><th style="text-align:right">Invoice</th><th style="text-align:right">Lunas</th><th style="text-align:right">Carry-over</th></tr></thead><tbody>' +
        (bl.length ? bl.map(function (b) { return '<tr><td>' + esc(labelBulan(b.bulan)) + '</td><td class="angka">' + b.qlN + '</td><td class="angka">' + rp(b.qlNilai) + '</td><td class="angka">' + b.wonN + '</td><td class="angka">' + rp(b.won) + '</td><td class="angka">' + b.konversi + '%</td><td class="angka">' + rp(b.inv) + '</td><td class="angka">' + rp(b.lunas) + '</td><td class="angka">' + rp(b.co) + '</td></tr>'; }).join('')
          : '<tr><td colspan="9">' + UI.kosong('Belum ada data di periode ini.') + '</td></tr>') + '</tbody></table></div>';
      // loyalitas + corong
      var maksC = Math.max(1, k.leads, k.terbitN, k.wonN), corong = [['Leads masuk', k.leads], ['QL terbit', k.terbitN], ['PO Won', k.wonN]];
      html += '<div class="kisi kisi-2"><div class="kartu isi"><h3 style="margin-top:0">' + ikon('bintang') + ' Loyalitas customer</h3><div class="kisi kisi-3">' +
        statK('VIP', L.vip || 0, rpRingkas(L.vipWon), 'g4') + statK('Regular loyal', L.reg || 0, rpRingkas(L.regWon), 'g1') + statK('Baru', L.baru || 0, rpRingkas(L.baruWon), 'g3') + '</div>' +
        '<p class="kecil redup" style="margin-bottom:0">' + (L.total || 0) + ' customer aktif · ' + (L.repeat || 0) + ' repeat order · retensi ' + (L.retensi || 0) + '% (seluruh periode).</p></div>' +
        '<div class="kartu isi"><h3 style="margin-top:0">' + ikon('chart') + ' Corong penjualan</h3><div class="corong">' + corong.map(function (c, i) {
          var konv = i ? (corong[i - 1][1] ? Math.round(c[1] / corong[i - 1][1] * 100) + '% dari tahap sebelumnya' : '') : 'periode ini';
          return '<div class="corong-b"><div class="baris antara"><span class="tebal">' + c[0] + '</span><span><b>' + angkaId(c[1]) + '</b> <span class="kecil redup">' + konv + '</span></span></div><div class="corong-bar"><i style="width:' + Math.max(2, c[1] / maksC * 100) + '%"></i></div></div>';
        }).join('') + '</div></div></div>';
      ctx.el.innerHTML = html;
      pasangPeriode(ctx, s);
      ctx.aksi('cetak', function () { window.print(); });
      ctx.on('change', 'input[data-cetak-scqa]', function (el) { s.cetakScqa = el.checked; $('.scqa', ctx.el).classList.toggle('tanpa-cetak', !el.checked); });
      ctx.on('input', 'textarea[data-scqa]', function (el) { var key = el.getAttribute('data-scqa'); $('[data-scqa-cetak="' + key + '"]', ctx.el).textContent = el.value; if (s.scqa && s.scqa.kunci === kunciSnap) s.scqa.data[key] = el.value; });
      ctx.aksi('scqa', function (id, b) {
        var top = d.kategori.slice().sort(function (a, c) { return c.won - a.won; })[0];
        var snap = { won: k.won, wonN: k.wonN, winRate: k.winRate, pipeline: k.pipeline, terkirimN: k.terkirimN, inv: f.inv, co: f.co, coN: f.coN, lostN: k.lostN, topKategori: top && top.won ? top.label : '-', periode: d.label, cabang: cab };
        UI.proses(b, function () { return T('exec.scqa', { snap: snap }); }).then(function (r) {
          s.scqa = { kunci: kunciSnap, data: r.scqa, sumber: r.sumber }; ctx.muatUlang(); UI.toast('SCQA siap. Sumber: ' + r.sumber, 'ok');
        }, UI.galat);
      });
    });
  }
});

// ============================================================ ANALYTICS
Router.daftar('analytics', {
  kerangka: 'laporan',
  muat: function () { return [['analytics.data', payloadLap(st('analytics', awalLap()))]]; },
  render: function (ctx) {
    var s = st('analytics', awalLap());
    return Q('analytics.data', payloadLap(s)).then(function (d) {
      if (ctx.basi()) return;
      var t = d.total, q = d.ql, sumber = d.sumber || [];
      if (!s.sumber || !sumber.some(function (x) { return x.sumber === s.sumber; })) s.sumber = sumber[0] ? sumber[0].sumber : '';
      var html = alatPeriode(s, d);
      html += '<div class="banner" style="margin-bottom:14px">' + ikon('jam') + '<span><b>' + esc(d.label) + '</b>' + (d.cabang && d.cabang !== 'ALL' ? ' · ' + esc(NAMA_CABANG[d.cabang] || d.cabang) : '') + '</span></div>';
      html += '<div class="kisi kisi-4" style="margin-bottom:16px">' + statK('Leads & prospek', angkaId(t.leads), t.baru + ' lead baru', 'g1') + statK('Prospek jadi Won', angkaId(t.won), t.leads ? Math.round(t.won / t.leads * 100) + '% konversi' : '-', 'g3') +
        statK('Pipeline QL terkirim', rpRingkas(q.pipeline), 'Menunggu keputusan klien', 'g2') + statK('PO Won (DPP)', rpRingkas(q.won), q.wonN + ' PO · inkl. PPN ' + rpRingkas(q.tagihan), 'g4') + '</div>';
      var sl = (d.sales || []).slice(0, 12), lost = (q.lost || []).slice(0, 10);
      html += '<div class="kisi grafik-kisi kisi-2">' +
        Grafik.tempat(ctx, { jenis: 'hbar', judul: 'Saluran prospek', sub: 'Jumlah prospek dan yang menjadi Won', kolomLabel: 'Saluran', label: sumber.map(function (x) { return x.sumber; }),
          seri: [{ nama: 'Prospek', nilai: sumber.map(function (x) { return x.total; }) }, { nama: 'Won', nilai: sumber.map(function (x) { return x.won; }) }], format: angkaId }) +
        Grafik.tempat(ctx, { jenis: 'hbar', judul: 'Kinerja per sales', sub: 'Prospek dikelola dan Won', kolomLabel: 'Sales', label: sl.map(function (x) { return x.nama; }),
          seri: [{ nama: 'Prospek', nilai: sl.map(function (x) { return x.total; }) }, { nama: 'Won', nilai: sl.map(function (x) { return x.won; }) }], format: angkaId }) + '</div>';
      html += '<div style="margin:16px 0">' + (lost.length ? Grafik.tempat(ctx, { jenis: 'hbar', judul: 'Alasan penawaran Lost', sub: '10 alasan teratas', kolomLabel: 'Alasan', label: lost.map(function (x) { return x.alasan; }), seri: [{ nama: 'QL lost', nilai: lost.map(function (x) { return x.n; }) }], format: angkaId })
        : '<div class="kartu isi">' + UI.kosong('Tidak ada penawaran Lost di periode ini.') + '</div>') + '</div>';
      var aktif = sumber.filter(function (x) { return x.sumber === s.sumber; })[0], item = aktif ? aktif.item.filter(function (i) { return cocokCari(i, s.cari, ['company', 'sales', 'kota', 'cp', 'detail']); }) : [];
      html += '<h3 class="judul-bagian">Daftar perusahaan per saluran</h3><div style="margin-bottom:10px">' + pilPil(sumber.map(function (x) { return [x.sumber, x.sumber, x.total]; }), s.sumber, 'sumber') + '</div>' +
        '<div class="alat"><div class="cari">' + ikon('cari') + '<input class="in" data-cari placeholder="Cari perusahaan, sales, kota…" value="' + esc(s.cari || '') + '"></div></div>';
      html += UI.tabelBertahap(ctx, 'utama', item, function (i) {
        return '<tr><td><div class="judul">' + esc(i.company) + '</div><div class="sub">' + esc(i.detail || '') + '</div></td><td data-l="Status">' + lencanaStatus(i.status) + '</td><td data-l="Sales">' + esc(i.sales || '-') + '</td>' +
          '<td data-l="Kota">' + esc(i.kota || '-') + '</td><td data-l="Kontak">' + esc(i.cp || '-') + (i.hp && waLink(i.hp) ? ' <a target="_blank" rel="noopener" href="' + waLink(i.hp) + '">' + esc(i.hp) + '</a>' : '') + '</td><td data-l="Tanggal">' + tglId(i.tanggal) + '</td></tr>';
      }, ['Perusahaan', 'Status', 'Sales', 'Kota', 'Kontak', 'Tanggal'], { kosong: 'Tidak ada data di saluran ini.' });
      ctx.el.innerHTML = html;
      pasangPeriode(ctx, s);
    });
  }
});

// ============================================================ LEADERBOARD
Router.daftar('leaderboard', {
  kerangka: 'laporan',
  muat: function () { return [['leaderboard.data', { periode: st('leaderboard', { periode: 'BULAN' }).periode }]]; },
  render: function (ctx) {
    var s = st('leaderboard', { periode: 'BULAN' });
    return Q('leaderboard.data', { periode: s.periode }).then(function (d) {
      if (ctx.basi()) return;
      var data = d.data || [], saya = String(d.saya || '').toUpperCase();
      var html = '<div class="alat">' + pilPil([['MINGGU', '7 hari'], ['BULAN', 'Bulan buku ini'], ['TAHUN', 'Tahun buku'], ['ALL', 'Semua']], s.periode, 'periode') +
        '<span class="kecil redup">Poin: visit 3 · call 2 · aktivitas lain 1 · lead baru 1 · PO Won 20</span></div>';
      if (!data.length) { ctx.el.innerHTML = html + '<div class="kartu isi">' + UI.kosong('Belum ada aktivitas sales di periode ini.') + '</div>'; pasangAlat(ctx, s); return; }
      var medali = ['🥇', '🥈', '🥉'], urut = [1, 0, 2].filter(function (i) { return data[i]; });
      html += '<div class="podium">' + urut.map(function (i) {
        var x = data[i];
        return '<div class="kartu podium-k juara' + (i + 1) + (String(x.nama).toUpperCase() === saya ? ' saya' : '') + '"><div class="medali">' + medali[i] + '</div><div class="avatar besar">' + esc(String(x.nama).slice(0, 2).toUpperCase()) + '</div>' +
          '<div class="tebal">' + esc(x.nama) + '</div><div class="kecil redup">' + esc(x.cabang || '') + '</div><div class="poin">' + angkaId(x.poin) + ' <span>poin</span></div>' +
          '<div class="kecil">' + x.won + ' PO Won' + (d.sensor ? '' : ' · ' + rpRingkas(x.omzet)) + '</div></div>';
      }).join('') + '</div>';
      html += '<div class="kartu wadah-tabel"><table class="tb responsif"><thead><tr><th>#</th><th>Sales</th><th style="text-align:right">Visit</th><th style="text-align:right">Call</th><th style="text-align:right">Blast/lain</th><th style="text-align:right">Lead baru</th><th style="text-align:right">PO Won</th>' + (d.sensor ? '' : '<th style="text-align:right">Omzet DPP</th>') + '<th style="text-align:right">Poin</th></tr></thead><tbody>' +
        data.map(function (x, i) {
          return '<tr class="' + (String(x.nama).toUpperCase() === saya ? 'baris-saya' : '') + '"><td class="tebal">' + (i + 1) + '</td><td><div class="judul">' + esc(x.nama) + '</div><div class="sub">' + esc(x.cabang || '') + '</div></td>' +
            '<td class="angka" data-l="Visit">' + x.visit + '</td><td class="angka" data-l="Call">' + x.call + '</td><td class="angka" data-l="Blast/lain">' + x.blast + '</td><td class="angka" data-l="Lead baru">' + x.leads + '</td><td class="angka" data-l="PO Won">' + x.won + '</td>' +
            (d.sensor ? '' : '<td class="angka" data-l="Omzet">' + rp(x.omzet) + '</td>') + '<td class="angka tebal" data-l="Poin">' + angkaId(x.poin) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
      ctx.el.innerHTML = html;
      pasangAlat(ctx, s);
    });
  }
});
