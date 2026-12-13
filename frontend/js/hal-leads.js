/* MY LEADS — prospek, anti-duplikat PT & No. HP, 2 contact person, riwayat follow-up. */
var SUMBER_LEAD = ['WhatsApp / Chat', 'Email Masuk', 'Website / SEO', 'Referensi', 'Hasil Canvassing / Kunjungan', 'Pameran / Event', 'Penawaran Langsung (QL)', 'Lainnya'];
var STATUS_LEAD = [['New Lead', '🔵 New Lead'], ['Follow Up', '🟡 Follow Up'], ['Negotiation', '🟣 Negotiation'], ['Won', '🟢 Won (Deal!)'], ['Lost', '🔴 Lost / Batal']];

var LeadAksi = {
  form: function (l) {
    l = l || {}; var baru = !l.id;
    var sumber = SUMBER_LEAD.indexOf(l.sumber) > -1 || !l.sumber ? SUMBER_LEAD : SUMBER_LEAD.concat([l.sumber]);
    var m = UI.modal({ judul: baru ? 'Tambah Prospek (Lead)' : 'Follow Up / Edit Lead', sub: baru ? '' : l.sales, lebar: true, isi: '<div class="form">' +
      UI.bidang('Nama perusahaan', UI.input('company', l.company, { ph: 'PT ... (tulis [via Konsultan] bila lewat konsultan)' }), { penuh: true, wajib: true, bantu: 'Boleh dikosongkan bila hanya punya nomor HP.' }) +
      UI.bidang('Industri', UI.input('industri', l.industri)) + UI.bidang('Kota', UI.input('kota', l.kota)) +
      '<fieldset><legend>Contact person utama</legend>' + UI.bidang('Nama', UI.input('cp1', l.cp1)) + UI.bidang('Jabatan', UI.input('jabatan1', l.jabatan1)) +
      UI.bidang('No. HP / WA', UI.input('hp1', l.hp1, { tipe: 'tel', ph: '08...' })) + UI.bidang('Email', UI.input('email1', l.email1, { tipe: 'email' })) + '</fieldset>' +
      '<fieldset><legend>Contact person kedua (opsional)</legend>' + UI.bidang('Nama', UI.input('cp2', l.cp2)) + UI.bidang('Jabatan', UI.input('jabatan2', l.jabatan2)) +
      UI.bidang('No. HP / WA', UI.input('hp2', l.hp2, { tipe: 'tel' })) + UI.bidang('Email', UI.input('email2', l.email2, { tipe: 'email' })) + '</fieldset>' +
      UI.bidang('Sumber', UI.pilih('sumber', sumber, l.sumber, '-- Pilih sumber --')) + UI.bidang('Status', UI.pilih('status', STATUS_LEAD, l.status || 'New Lead')) +
      UI.bidang('Kebutuhan / layanan', UI.input('kebutuhan', l.kebutuhan, { ph: 'Monling, CEMS, IPAL, ...' })) +
      UI.bidang('Tindak lanjut berikutnya', UI.input('nextAction', l.nextAction || tambahHari(3), { tipe: 'date' })) +
      UI.bidang(baru ? 'Catatan awal' : 'Catatan follow-up baru', UI.area('catatanBaru', '', { ph: 'Hasil komunikasi terbaru...' }), { penuh: true }) +
      (l.catatan ? UI.bidang('Riwayat catatan', '<div class="riwayat">' + esc(l.catatan) + '</div>', { penuh: true }) : '') + '</div>',
      tombol: [{ label: 'Batal' }].concat(!baru ? [{ label: ikon('file') + ' Buat Penawaran', kelas: 'lembut', aksi: function (m) { m.tutup(); buatPenawaran({ company: l.company, leadId: l.id }); } }] : [])
        .concat([{ label: baru ? 'Simpan' : 'Simpan follow-up', kelas: 'utama', aksi: function (m, b) {
          var d = UI.dataForm(m.el); if (!baru) d.id = l.id;
          if (!d.company && !d.hp1) return UI.tandaiSalah(m.el, { company: 'Isi nama perusahaan atau nomor HP.' });
          var jalan = function () { simpanLalu('lead.simpan', d, b, { modal: m }).catch(function () { }); };
          if (d.status === 'Won' && l.status !== 'Won') UI.konfirmasi('Tandai Won? Prospek ini otomatis dibuatkan kartu Customer.', { label: 'Ya, Won' }).then(function (y) { if (y) jalan(); });
          else jalan();
        } }]) });
    m.el.querySelector('[name=status]').addEventListener('change', function () { if (this.value === 'Won' || this.value === 'Lost') m.el.querySelector('[name=nextAction]').value = ''; });
  },
  hapus: function (l, btn) {
    UI.konfirmasi('Hapus permanen prospek "' + (l.company || l.hp1) + '"? Tindakan ini tidak bisa dibatalkan.', { bahaya: true, label: 'Hapus permanen' }).then(function (y) {
      if (y) simpanLalu('lead.hapus', { id: l.id }, btn).catch(function () { });
    });
  }
};

Router.daftar('leads', {
  muat: function () { return [['lead.list', {}]]; },
  render: function (ctx) {
    var s = st('leads', { cari: '', status: 'AKTIF', sales: 'ALL' });
    return Q('lead.list', {}).then(function (data) {
      if (ctx.basi()) return;
      var n = { AKTIF: 0, OVERDUE: 0, 'New Lead': 0, 'Follow Up': 0, Negotiation: 0, Lost: 0 };
      var dasar = data.filter(function (l) {
        l._h = l.nextAction ? selisihHari(l.nextAction) : null;
        if (s.sales !== 'ALL' && String(l.sales).toLowerCase() !== s.sales.toLowerCase()) return false;
        return cocokCari(l, s.cari, ['company', 'cp1', 'cp2', 'hp1', 'hp2', 'kota', 'kebutuhan', 'sales', 'industri']);
      });
      dasar.forEach(function (l) { if (n[l.status] !== undefined) n[l.status]++; if (l.status !== 'Lost') { n.AKTIF++; if (l._h !== null && l._h <= 0) n.OVERDUE++; } });
      var saring = dasar.filter(function (l) {
        if (s.status === 'AKTIF') return l.status !== 'Lost';
        if (s.status === 'OVERDUE') return l.status !== 'Lost' && l._h !== null && l._h <= 0;
        return s.status === 'ALL' || l.status === s.status;
      });
      if (s.status === 'OVERDUE') saring.sort(function (a, b) { return a._h - b._h; });
      var html = '<div class="alat"><div class="cari">' + ikon('cari') + '<input class="in" data-cari placeholder="Cari perusahaan, CP, nomor HP, kota..." value="' + esc(s.cari) + '"></div>' +
        filterSalesHtml(s.sales) + '<button class="btn utama" data-aksi="baru">' + ikon('plus') + ' Tambah Lead</button></div>' +
        '<div style="margin-bottom:12px">' + pilPil([['AKTIF', 'Aktif', n.AKTIF], ['OVERDUE', '⚠️ Terlewat / hari ini', n.OVERDUE], ['New Lead', 'New Lead', n['New Lead']], ['Follow Up', 'Follow Up', n['Follow Up']],
          ['Negotiation', 'Negotiation', n.Negotiation], ['Lost', 'Lost', n.Lost]], s.status, 'status') + '</div>';
      html += UI.tabelBertahap(ctx, 'utama', saring, function (l) {
        var wa = waLink(l.hp1);
        return '<tr class="klik ' + (l.status !== 'Lost' && l._h !== null ? (l._h < 0 ? 'telat' : l._h === 0 ? 'hari-ini' : '') : '') + '" data-aksi="buka" data-id="' + esc(l.id) + '">' +
          '<td><div class="judul">' + esc(l.company || 'Prospek (' + (l.hp1 || '-') + ')') + '</div><div class="sub">' + esc([l.industri, l.kota].filter(Boolean).join(' · ')) + '</div></td>' +
          '<td data-l="Kontak"><div>' + esc(l.cp1 || '-') + '</div><div class="sub">' + esc(l.hp1 || '') + '</div></td>' +
          '<td data-l="Kebutuhan">' + esc(l.kebutuhan || '-') + '<div class="sub">' + esc(l.sumber || '') + '</div></td>' +
          '<td data-l="Status">' + lencanaStatus(l.status) + '</td>' +
          '<td data-l="Tindak lanjut">' + (l.nextAction ? tglId(l.nextAction) + '<div>' + lencanaHari(l._h) + '</div>' : '-') + '</td>' +
          '<td data-l="Sales">' + esc(l.sales) + '</td>' +
          '<td><div class="aksi">' + (wa ? '<a class="btn kecil wa" target="_blank" rel="noopener" href="' + wa + '">' + ikon('wa') + '</a>' : '') +
          '<button class="btn kecil lembut" data-aksi="ql" data-id="' + esc(l.id) + '" title="Buat penawaran">' + ikon('file') + ' QL</button>' +
          (Sesi.hak('hapus') ? '<button class="btn kecil merah" data-aksi="hapus" data-id="' + esc(l.id) + '">' + ikon('hapus') + '</button>' : '') + '</div></td></tr>';
      }, ['Perusahaan', 'Kontak', 'Kebutuhan', 'Status', 'Tindak lanjut', 'Sales', ''], { kosong: 'Tidak ada prospek yang cocok.' });
      ctx.el.innerHTML = html;
      pasangAlat(ctx, s);
      var cari = function (id) { return data.filter(function (l) { return l.id === id; })[0]; };
      ctx.aksi('baru', function () { LeadAksi.form(); });
      ctx.on('click', 'tr[data-aksi="buka"]', function (tr, e) { if (e.target.closest('a,button')) return; LeadAksi.form(cari(tr.getAttribute('data-id'))); });
      ctx.aksi('ql', function (id) { var l = cari(id); buatPenawaran({ company: l.company, leadId: l.id }); });
      ctx.aksi('hapus', function (id, b) { LeadAksi.hapus(cari(id), b); });
      if (ctx.q.id) ctx.nanti(function () { var l = cari(ctx.q.id); if (l) LeadAksi.form(l); history.replaceState(null, '', '#/leads'); });
    });
  }
});
