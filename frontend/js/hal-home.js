/* HOME — sapaan, ringkasan, dan 4 kolom alarm terpadu (Canvassing, Leads, Penawaran, Retensi Customer). */
function cariDi(aksi, payload, id, kolom) {
  return Q(aksi, payload || {}).then(function (d) {
    var arr = Array.isArray(d) ? d : (d && d.data) || [];
    var x = arr.filter(function (r) { return String(r[kolom || 'id']) === String(id); })[0];
    if (!x) throw new ApiError('VALIDATION', 'Data tidak ditemukan (mungkin sudah berubah). Tekan Segarkan.');
    return x;
  });
}

Router.daftar('home', {
  kerangka: 'dasbor',
  muat: function () { var s = st('home'); return [['home.data', s.sales && s.sales !== 'ALL' ? { sales: s.sales } : {}]].concat(Router.bolehBuka('capaian') ? [['capaian.data', {}]] : [], ((Sesi.boot || {}).badge || {}).approved ? [['dok.kunciList', {}]] : []); },
  render: function (ctx) {
    var s = st('home', { sales: 'ALL' }), def = this;
    var muat = this.muat(), mCap = muat.filter(function (x) { return x[0] === 'capaian.data'; })[0], cap = mCap ? Q(mCap[0], mCap[1]).catch(function () { return null; }) : null;   // satu perjalanan dengan home.data; gagal = kartu capaian saja yang tidak tampil
    return Promise.all([Q.apply(null, muat[0]), cap]).then(function (hasil) {
      var kj = hasil[0].kunci || (Sesi.boot || {}).badge || {};
      return (kj.approved ? Q('dok.kunciList', {}).catch(function () { return []; }) : Promise.resolve([])).then(function (l) {
        var saya = String((Sesi.me || {}).email || '').toLowerCase();
        hasil.push(l.filter(function (e) { return e.status === 'APPROVED' && String(e.requesterEmail || '').toLowerCase() === saya; })); return hasil;
      });
    }).then(function (hasil) {
      if (ctx.basi()) return;
      var d = hasil[0], capaian = hasil[1], izin = hasil[2];
      var me = Sesi.me || {}, jam = new Date().getHours();
      var waktu = jam < 11 ? 'Pagi' : jam < 15 ? 'Siang' : jam < 18 ? 'Sore' : 'Malam';
      var j = d.jumlah || {}, total = (j.aktivitas || 0) + (j.leads || 0) + (j.ql || 0) + (j.customer || 0), k = d.kunci || Sesi.boot.badge || {};
      var html = '<div class="hero"><span class="pita">EKALAB CRM v4 · ' + esc(String(me.cabang || '').toUpperCase()) + '</span>' +
        '<h2>Semangat ' + waktu + ', <em>' + esc(String(me.nama || '').split(' ')[0]) + '</em>!</h2>' +
        '<p>' + (total ? 'Ada <b>' + total + '</b> tindak lanjut yang menunggu hari ini. Mulai dari yang paling lama terlewat.' : 'Semua tindak lanjut sudah beres. Waktunya mencari prospek baru!') + '</p></div>';

      if (capaian) html += Capaian.kartuHome(capaian);

      var tunggu = function (n, teks, ke, label) { return n ? '<div class="banner kuning" style="margin-top:16px">' + ikon('alarm') + '<div class="isi-penuh"><b>' + n + ' ' + teks + '</b> menunggu keputusan Anda.</div><a class="btn kecil utama" href="#/' + ke + '">' + label + '</a></div>' : ''; };
      html += tunggu(d.approval, 'penawaran dengan harga khusus', 'rab', 'Tinjau') + tunggu(d.ownership, 'pengajuan alih data customer', 'ownership', 'Tinjau');
      if (k.pending) html += '<div class="banner kuning" style="margin-top:16px">' + ikon('kunci') + '<div class="isi-penuh"><b>' + k.pending + ' permintaan buka kunci dokumen</b> menunggu keputusan Anda.</div><button class="btn kecil utama" data-aksi="tinjau-kunci">Tinjau</button></div>';
      if (k.approved) html += '<div class="banner hijau" style="margin-top:16px">' + ikon('bukaKunci') + '<div class="isi-penuh"><b>' + k.approved + ' dokumen</b> sudah diizinkan untuk diganti 1x.' + (izin.length ? '' : ' Buka menu Penawaran atau Tracking untuk mengunggah ulang.') + izin.map(function (e, i) {
        return '<div class="baris antara izin-dok"><span class="isi-penuh"><b>' + esc(e.docLabel) + '</b> · <span class="mono">' + esc(e.nomor) + '</span><br><span class="kecil redup">' + esc([e.company, e.reason ? 'Alasan: ' + e.reason : ''].filter(Boolean).join(' · ')) + '</span></span><button class="btn kecil hijau" data-aksi="izin-dok" data-id="' + i + '">Unggah ulang</button></div>';
      }).join('') + '</div></div>';

      if (typeof widgetRencana === 'function') html += widgetRencana(d.rencana);
      html += '<div class="baris antara" style="margin:22px 0 12px"><h3 style="margin:0;font-size:17px">' + ikon('alarm') + ' Pusat Tindak Lanjut</h3>' + filterSalesHtml(s.sales) + '</div>';
      html += '<div class="kisi kisi-4" style="margin-bottom:18px">' +
        stat('Canvassing', j.aktivitas, 'g2') + stat('Leads Utama', j.leads, 'g4') + stat('Penawaran (QL)', j.ql, 'g3') + stat('Retensi Customer', j.customer, 'g1') + '</div>';
      html += '<div class="kisi kisi-4">' +
        kolom('Canvassing', 'list', d.aktivitas, j.aktivitas, kartuAkt) + kolom('Leads Utama', 'users', d.leads, j.leads, kartuLead) +
        kolom('Penawaran (QL)', 'file', d.ql, j.ql, kartuQL) + kolom('Retensi Customer', 'building', d.customer, j.customer, kartuCust) + '</div>';
      ctx.el.innerHTML = html;
      pasangAlat(ctx, s);

      ctx.aksi('rencana', function (i) { EvalAksi.status(d.rencana[+i]); });
      ctx.aksi('izin-dok', function (i) { DokKunci.bukaDokumen(izin[+i]); });
      ctx.aksi('tinjau-kunci', function () { if (window.DokKunci) DokKunci.tinjau(); });
      ctx.aksi('akt', function (id) { cariDi('aktivitas.list', {}, id).then(function (a) { AktAksi.form(a); }, UI.galat); });
      ctx.aksi('lead', function (id) { cariDi('lead.list', {}, id).then(function (l) { LeadAksi.form(l); }, UI.galat); });
      ctx.aksi('ql-fu', function (id) { var x = (d.ql || []).filter(function (q) { return q.id === id; })[0]; QLAksi.followUp({ id: id, nomor: x && x.nomor, company: x && x.judul }); });
      ctx.aksi('ql-deal', function (id) { cariDi('ql.list', {}, id).then(function (q) { QLAksi.deal(q); }, UI.galat); });
      ctx.aksi('ql-po', function (id) { QLAksi.turunPO(id); });
      ctx.aksi('cust', function (id, el) { cariDi('customer.list', {}, id).then(function (c) { var l = (c.layanan || []).filter(function (x) { return x.orderId === el.getAttribute('data-order'); })[0]; if (l) CustAksi.layanan(c, l, true); else CustAksi.detail(c); }, UI.galat); });
    });
    function stat(l, n, g) { return '<div class="kartu stat warna ' + g + '"><div class="lbl">' + l + '</div><div class="nilai">' + (n || 0) + '</div></div>'; }
    function kolom(judul, ik, item, n, fn) {
      return '<div class="kolom-alarm"><h3>' + ikon(ik) + esc(judul) + '<span class="lencana jml ' + (n ? 'merah' : 'hijau') + '">' + (n || 0) + '</span></h3>' +
        ((item || []).length ? item.map(fn).join('') + (n > item.length ? '<div class="redup kecil" style="text-align:center">+' + (n - item.length) + ' lainnya di menu terkait</div>' : '') : UI.kosong('Tidak ada yang tertunda.')) + '</div>';
    }
    function kelas(h) { return h < 0 ? 'telat' : h === 0 ? 'hari-ini' : ''; }
    function wa(hp, teks) { var u = waLink(hp, teks); return u ? '<a class="btn kecil wa" target="_blank" rel="noopener" href="' + u + '">' + ikon('wa') + ' WA</a>' : ''; }
    function kartuAkt(a) {
      return '<div class="alarm ' + kelas(a.hari) + '"><div class="oleh">Oleh: ' + esc(a.sales) + '</div><h4><span>' + esc(a.judul) + '</span>' + lencanaHari(a.hari) + '</h4>' +
        '<div class="kecil redup">' + esc(a.cp || '-') + '</div>' + (a.ket ? '<div class="ket">"' + esc(a.ket) + '"</div>' : '<div style="height:10px"></div>') +
        '<div class="aksi">' + wa(a.hp) + '<button class="btn kecil lembut" data-aksi="akt" data-id="' + esc(a.id) + '">' + ikon('edit') + ' Update</button></div></div>';
    }
    function kartuLead(a) {
      return '<div class="alarm ' + kelas(a.hari) + '"><div class="oleh">Oleh: ' + esc(a.sales) + '</div><h4><span>' + esc(a.judul) + '</span>' + lencanaHari(a.hari) + '</h4>' +
        '<div class="kecil redup">' + esc(a.cp || '-') + '</div><div class="ket">' + esc(a.ket) + '</div>' +
        '<div class="aksi">' + wa(a.hp) + '<button class="btn kecil lembut" data-aksi="lead" data-id="' + esc(a.id) + '">' + ikon('edit') + ' Follow Up</button></div></div>';
    }
    function kartuQL(a) {
      var harga = Sesi.hak('sensorHarga') ? '' : '<div class="kecil tebal">' + rp(a.total || a.dpp) + '</div>';
      var kontrak = a.status === 'Jadwal Kontrak';
      return '<div class="alarm ' + kelas(a.hari) + '"><div class="oleh">Oleh: ' + esc(a.sales) + (a.followUp ? ' · FU ' + a.followUp + 'x' : '') + '</div><h4><span>' + esc(a.judul) + '</span>' + lencanaHari(a.hari) + '</h4>' +
        '<div class="mono redup">' + esc(a.nomor) + '</div>' + harga + (kontrak ? '<div class="ket">Jadwal kontrak berkala. Klik Turun PO saat PO tahap ini diterima.</div>' : a.ket ? '<div class="ket">' + esc(a.ket) + '</div>' : '<div style="height:10px"></div>') +
        (a.sisaBerlaku !== null && a.sisaBerlaku !== undefined && !kontrak ? '<div class="kecil" style="margin:-4px 0 8px;color:' + (a.sisaBerlaku < 0 ? 'var(--merah)' : 'var(--redup)') + '">' + (a.sisaBerlaku < 0 ? 'Masa berlaku QL lewat ' + (-a.sisaBerlaku) + ' hari' : 'Berlaku ' + a.sisaBerlaku + ' hari lagi') + '</div>' : '') +
        '<div class="aksi">' + (kontrak ? '<button class="btn kecil hijau" data-aksi="ql-po" data-id="' + esc(a.id) + '">Turun PO</button>'
          : '<button class="btn kecil lembut" data-aksi="ql-fu" data-id="' + esc(a.id) + '">Follow Up</button><button class="btn kecil hijau" data-aksi="ql-deal" data-id="' + esc(a.id) + '">Deal</button>') + '</div></div>';
    }
    function kartuCust(a) {
      return '<div class="alarm ' + kelas(a.hari) + '"><div class="oleh">PIC: ' + esc(a.sales) + '</div><h4><span>' + esc(a.judul) + '</span>' + lencanaHari(a.hari) + '</h4>' +
        '<div class="kecil">' + esc(a.layanan) + '</div><div class="kecil redup" style="margin-bottom:10px">Jadwal uji: ' + tglId(a.tgl) + '</div>' +
        '<div class="aksi">' + wa(a.hp, 'Halo, kami dari Ekalab ingin mengingatkan jadwal pengujian ' + a.layanan + ' yang jatuh tempo ' + tglId(a.tgl) + '.') +
        '<button class="btn kecil lembut" data-aksi="cust" data-id="' + esc(a.id) + '" data-order="' + esc(a.orderId) + '">Perbarui</button></div></div>';
    }
  }
});
