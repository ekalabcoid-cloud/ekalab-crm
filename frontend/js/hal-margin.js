/* LAPORAN MARGIN RAB — setara menu Laporan EkalabRAB: angka ringkas, margin & nilai per sales, kategori alasan,
 * penawaran di bawah margin minimal, parameter/regulasi terpopuler, rekap subkon. Satu panggilan (rabLap.ringkas). */
aksiBaca('rabLap.ringkas');

function awalMargin() { var t = new Date(); return { dari: t.getFullYear() + '-01-01', sampai: tglIso(t), cabang: 'ALL' }; }
function tglIso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function payloadMargin(s) { var p = { dari: s.dari, sampai: s.sampai }; if (s.cabang && s.cabang !== 'ALL') p.cabang = s.cabang; return p; }
function persenId(v) { return v === null || v === undefined || v === '' ? '-' : String(Math.round(v * 10) / 10).replace('.', ',') + '%'; }
function warnaMargin(m, min) { return m === null || m === undefined ? '' : m >= min ? 'hijau' : m >= min / 2 ? 'kuning' : 'merah'; }

Router.daftar('margin', {
  kerangka: 'laporan',
  muat: function () { return [['rabLap.ringkas', payloadMargin(st('margin', awalMargin()))]]; },
  render: function (ctx) {
    var s = st('margin', awalMargin());
    return Q('rabLap.ringkas', payloadMargin(s)).then(function (d) {
      if (ctx.basi()) return;
      var k = d.kpi, min = d.marginMin, ps = d.perSales || [];
      var tblBtn = function (id) { return '<button class="btn mini tanpa-cetak" data-aksi="xls" data-id="' + id + '">' + ikon('unggah') + ' Excel</button>'; };
      var judulT = function (t, id, sub) { return '<div class="baris-antara" style="margin:18px 0 8px"><h3 class="judul-bagian" style="margin:0">' + t + (sub ? ' <span class="redup kecil">' + sub + '</span>' : '') + '</h3>' + (id ? tblBtn(id) : '') + '</div>'; };

      var h = '<div class="baris-antara" style="margin-bottom:10px"><div class="redup">Penawaran dari RAB, tanpa revisi yang sudah digantikan. Margin minimal ' + persenId(min) + '.</div>' +
        '<button class="btn tanpa-cetak" data-aksi="cetak">Cetak</button></div>';
      h += '<div class="alat tanpa-cetak"><input class="in ringkas" type="date" data-fm="dari" value="' + esc(s.dari) + '" aria-label="Dari tanggal"><span class="redup">s/d</span>' +
        '<input class="in ringkas" type="date" data-fm="sampai" value="' + esc(s.sampai) + '" aria-label="Sampai tanggal">';
      if (d.lintasCabang) h += '<select class="in ringkas" data-f="cabang" aria-label="Cabang">' + UI.pilihan([['ALL', 'Semua cabang']].concat(['PST', 'SMG', 'DPK'].map(function (c) { return [c, NAMA_CABANG[c] || c]; })), s.cabang) + '</select>';
      h += '</div><div class="cetak-saja redup">Periode ' + esc(s.dari) + ' s/d ' + esc(s.sampai) + '</div>';

      h += '<div class="kisi kisi-5" style="margin:12px 0 16px">' +
        statK('Jumlah penawaran', angkaId(k.jumlah), '', 'g1') + statK('Nilai DPP', rpRingkas(k.nilaiDPP), rp(k.nilaiDPP), 'g2') +
        statK('Nilai deal', rpRingkas(k.nilaiDeal), k.nilaiDPP ? Math.round(k.nilaiDeal / k.nilaiDPP * 100) + '% dari DPP' : '-', 'g3') +
        statK('Rata-rata margin', persenId(k.rataMargin), 'penawaran yang ada HPP-nya', 'g4') +
        statK('Di bawah ' + persenId(min), angkaId(k.bawahBatas), 'penawaran', k.bawahBatas ? 'g5' : 'g6') + '</div>';

      if (!k.jumlah) { ctx.el.innerHTML = h + UI.kosong('Belum ada penawaran RAB pada periode ini.'); pasangMargin(ctx, s, d); return; }

      // grafik: dua ukuran beda skala → dua grafik terpisah (tanpa sumbu ganda)
      var top = ps.slice(0, 12), lbl = top.map(function (x) { return x.sales + (d.lintasCabang ? ' (' + x.cabang + ')' : ''); });
      var kat = Object.keys(d.alasan || {}).map(function (x) { return [x, d.alasan[x]]; }).sort(function (a, b) { return b[1] - a[1]; });
      var tp = (d.topParam || []).slice(0, 10);
      h += '<div class="kisi grafik-kisi">' +
        Grafik.tempat(ctx, { jenis: 'hbar', penuh: true, judul: 'Nilai DPP per sales', sub: 'Semua penawaran dan yang deal', kolomLabel: 'Sales', label: lbl,
          seri: [{ nama: 'DPP', nilai: top.map(function (x) { return x.dpp; }) }, { nama: 'Deal', nilai: top.map(function (x) { return x.dealDpp; }) }], format: rp, formatSumbu: rpRingkas }) +
        Grafik.tempat(ctx, { jenis: 'hbar', penuh: true, judul: 'Rata-rata margin per sales', sub: 'Persen, minimal ' + persenId(min), kolomLabel: 'Sales', label: lbl,
          seri: [{ nama: 'Margin', nilai: top.map(function (x) { return x.rataMargin || 0; }) }], format: persenId, formatSumbu: persenId }) +
        (kat.length ? Grafik.tempat(ctx, { jenis: 'hbar', penuh: true, judul: 'Kategori alasan approval', sub: 'Jumlah pengajuan', kolomLabel: 'Kategori', label: kat.map(function (x) { return x[0]; }),
          seri: [{ nama: 'Pengajuan', nilai: kat.map(function (x) { return x[1]; }) }], format: angkaId, formatSumbu: angkaId }) : '') +
        (tp.length ? Grafik.tempat(ctx, { jenis: 'hbar', penuh: true, judul: 'Parameter paling sering ditawarkan', sub: 'Jumlah titik uji', kolomLabel: 'Parameter', label: tp.map(function (x) { return x.parameter; }),
          seri: [{ nama: 'Titik', nilai: tp.map(function (x) { return x.titik; }) }], format: angkaId, formatSumbu: angkaId }) : '') + '</div>';

      // tabel per sales
      h += judulT('Margin per sales', 'sales');
      h += '<div class="kartu wadah-tabel"><table class="tb responsif"><thead><tr><th>Sales</th><th>Cabang</th><th style="text-align:right">Penawaran</th><th style="text-align:right">DPP</th><th style="text-align:right">Rata margin</th><th style="text-align:right">Di bawah min</th><th style="text-align:right">Deal</th><th style="text-align:right">Nilai deal</th><th style="text-align:right">Win rate</th></tr></thead><tbody>' +
        ps.map(function (x) {
          return '<tr><td data-l="Sales"><b>' + esc(x.sales) + '</b></td><td data-l="Cabang">' + esc(NAMA_CABANG[x.cabang] || x.cabang) + '</td><td class="angka" data-l="Penawaran">' + x.jumlah + '</td><td class="angka" data-l="DPP">' + rp(x.dpp) +
            '</td><td class="angka" data-l="Rata margin"><span class="lencana ' + warnaMargin(x.rataMargin, min) + '">' + persenId(x.rataMargin) + '</span></td><td class="angka" data-l="Di bawah min">' + (x.bawahBatas || '-') +
            '</td><td class="angka" data-l="Deal">' + x.deal + '</td><td class="angka" data-l="Nilai deal">' + rp(x.dealDpp) + '</td><td class="angka" data-l="Win rate">' + x.winRate + '%</td></tr>';
        }).join('') + '</tbody></table></div>';

      // penawaran di bawah margin minimal
      var bb = d.bawahBatas || [];
      h += judulT('Penawaran di bawah margin ' + persenId(min), 'bawah', bb.length + ' penawaran');
      h += UI.tabelBertahap(ctx, 'bawah', bb, function (x) {
        return '<tr class="klik" data-aksi="buka-rab" data-id="' + esc(x.id) + '"><td data-l="Tanggal">' + esc(x.Tanggal) + '</td><td data-l="No. QL">' + esc(x.Nomor_QL || '-') + '</td><td data-l="Pelanggan">' + esc(x.Nama_Pelanggan || '-') +
          '</td><td data-l="Sales">' + esc(x.Sales_Nama || '-') + '</td><td class="angka" data-l="DPP">' + rp(x.DPP) + '</td><td class="angka" data-l="Margin"><span class="lencana ' + warnaMargin(x.Margin, min) + '">' + persenId(x.Margin) +
          '</span></td><td data-l="Alasan">' + esc(x.Kategori_Alasan || '-') + (x.Alasan_Detail ? '<div class="kecil redup">' + esc(x.Alasan_Detail) + '</div>' : '') +
          '</td><td data-l="Approval">' + esc(x.Status_Approval || '-') + (x.Approver ? '<div class="kecil redup">' + esc(x.Approver) + '</div>' : '') + '</td><td data-l="Status">' + lencanaStatus(x.Status) + '</td></tr>';
      }, ['Tanggal', 'No. QL', 'Pelanggan', 'Sales', 'DPP', 'Margin', 'Alasan', 'Approval', 'Status'], { kosong: 'Tidak ada penawaran di bawah margin minimal.' });

      // regulasi & subkon
      h += judulT('Regulasi paling sering dipakai', 'reg');
      h += UI.tabelBertahap(ctx, 'reg', d.topReg || [], function (x) {
        return '<tr><td data-l="Regulasi">' + esc(x.regulasi) + '</td><td class="angka" data-l="Item">' + x.item + '</td><td class="angka" data-l="Titik">' + angkaId(x.titik) + '</td><td class="angka" data-l="Nilai">' + rp(x.nilai) + '</td></tr>';
      }, ['Regulasi', 'Item', 'Titik', 'Nilai'], { kosong: 'Belum ada item pengujian.' });
      h += judulT('Rekap parameter subkon', 'subkon', 'untuk negosiasi harga dengan lab mitra');
      h += UI.tabelBertahap(ctx, 'subkon', d.subkon || [], function (x) {
        return '<tr><td data-l="Lab">' + esc(x.lab) + '</td><td data-l="Parameter">' + esc(x.parameter) + '</td><td class="angka" data-l="Titik ditawarkan">' + angkaId(x.titik) + '</td><td class="angka" data-l="Titik deal">' + angkaId(x.titikDeal) +
          '</td><td class="angka" data-l="Biaya subkon deal">' + rp(x.biayaDeal) + '</td></tr>';
      }, ['Lab', 'Parameter', 'Titik ditawarkan', 'Titik deal', 'Biaya subkon (deal)'], { kosong: 'Tidak ada parameter subkon pada periode ini.' });

      ctx.el.innerHTML = h;
      pasangMargin(ctx, s, d);
    });
  }
});

function pasangMargin(ctx, s, d) {
  pasangAlat(ctx, s);
  ctx.on('change', 'input[data-fm]', function (el) { s[el.getAttribute('data-fm')] = el.value; if (s.dari && s.sampai) ctx.muatUlang(); });
  ctx.aksi('cetak', function () { window.print(); });
  ctx.aksi('buka-rab', function (id) { if (id) location.hash = '#/rab?ed=' + encodeURIComponent(id); });
  ctx.aksi('xls', function (id) {
    var dt = Data.c[Data.kunci('rabLap.ringkas', payloadMargin(s))]; dt = dt ? dt.d : d;
    var nm = function (x) { return x + '_' + s.dari + '_sd_' + s.sampai; }, peta = {
      sales: [(dt.perSales || []).map(function (x) { return { Sales: x.sales, Cabang: x.cabang, Penawaran: x.jumlah, DPP: x.dpp, Rata_Margin: x.rataMargin, Di_Bawah_Min: x.bawahBatas, Deal: x.deal, Nilai_Deal: x.dealDpp, Win_Rate: x.winRate }; }), 'margin-per-sales'],
      bawah: [(dt.bawahBatas || []).map(function (x) { var o = Object.assign({}, x); delete o.id; return o; }), 'penawaran-bawah-margin'],
      reg: [(dt.topReg || []).map(function (x) { return { Regulasi: x.regulasi, Item: x.item, Titik: x.titik, Nilai: x.nilai }; }), 'regulasi-terpopuler'],
      subkon: [(dt.subkon || []).map(function (x) { return { Lab: x.lab, Parameter: x.parameter, Titik: x.titik, Titik_Deal: x.titikDeal, Biaya_Subkon_Deal: x.biayaDeal }; }), 'rekap-subkon']
    }[id];
    if (peta) Excel.ekspor(peta[0], nm(peta[1]), peta[1]);
  });
}
