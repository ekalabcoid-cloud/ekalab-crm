/* AKTIVITAS HARIAN (Canvassing) — catat, peringatan duplikat lunak, eskalasi ke Lead. */
var JENIS_AKT = ['Visit / Canvassing', 'Cold Call', 'WhatsApp Blast', 'Email', 'Lainnya'];
var HASIL_AKT = [['Intro / Perkenalan', '🔵 Intro / Perkenalan'], ['Tertarik / Minta Info', '🟡 Tertarik / Minta Info'], ['Janji Temu / Meeting', '🟢 Janji Temu / Meeting'], ['Menolak / Tidak Respon', '🔴 Menolak / Tidak Respon']];

var AktAksi = {
  form: function (a) {
    a = a || {}; var baru = !a.id;
    var m = UI.modal({ judul: baru ? 'Catat Aktivitas Harian' : 'Update Aktivitas', sub: baru ? '' : a.sales, isi: '<div class="form">' +
      UI.bidang('Tanggal aktivitas', UI.input('tanggal', a.tanggal || isoHari(), { tipe: 'date' }), { wajib: true }) +
      UI.bidang('Jenis aktivitas', UI.pilih('jenis', JENIS_AKT, a.jenis || JENIS_AKT[0])) +
      UI.bidang('Nama perusahaan / target', UI.input('target', a.target, { ph: 'PT ...' }), { wajib: true, penuh: true }) +
      UI.bidang('Kota', UI.input('kota', a.kota)) + UI.bidang('Contact person', UI.input('cp', a.cp)) +
      UI.bidang('No. HP / WA', UI.input('hp', a.hp, { tipe: 'tel', ph: '08...' })) + UI.bidang('Email', UI.input('email', a.email, { tipe: 'email' })) +
      UI.bidang('Hasil aktivitas', UI.pilih('hasil', HASIL_AKT, a.hasil || HASIL_AKT[0][0])) +
      UI.bidang('Tindak lanjut berikutnya', UI.input('nextAction', a.nextAction || tambahHari(3), { tipe: 'date' }), { bantu: 'Muncul di alarm Home pada tanggal ini.' }) +
      UI.bidang('Catatan', UI.area('catatan', a.catatan, { ph: 'Hasil pembicaraan, kebutuhan, dll.' }), { penuh: true }) + '</div>',
      tombol: [{ label: 'Batal' }, { label: baru ? 'Simpan' : 'Simpan perubahan', kelas: 'utama', aksi: function (m, b) {
        if (!UI.wajib(m.el, ['tanggal', 'target'])) return;
        var d = UI.dataForm(m.el); if (!baru) d.id = a.id;
        if (/menolak/i.test(d.hasil)) d.nextAction = d.nextAction || '';
        simpanLalu('aktivitas.simpan', d, b, { modal: m, bolehPaksa: true }).catch(function () { });
      } }] });
    m.el.querySelector('[name=hasil]').addEventListener('change', function () { if (/menolak/i.test(this.value)) m.el.querySelector('[name=nextAction]').value = ''; });
  },
  eskalasi: function (a, btn) {
    UI.konfirmasi('Eskalasi "' + a.target + '" menjadi Lead (prospek)? Data aktivitas akan ditandai sudah dikonversi.', { label: 'Eskalasi ke Lead' }).then(function (y) {
      if (y) simpanLalu('aktivitas.eskalasi', { id: a.id }, btn).catch(function () { });
    });
  },
  hapus: function (a, btn) {
    UI.konfirmasi('Hapus permanen aktivitas "' + a.target + '"?', { bahaya: true, label: 'Hapus' }).then(function (y) { if (y) simpanLalu('aktivitas.hapus', { id: a.id }, btn).catch(function () { }); });
  }
};

Router.daftar('aktivitas', {
  muat: function () { return [['aktivitas.list', {}]]; },
  render: function (ctx) {
    var s = st('aktivitas', { cari: '', hasil: 'ALL', sales: 'ALL', tab: 'aktif' });
    return Q('aktivitas.list', {}).then(function (data) {
      if (ctx.basi()) return;
      var n = { aktif: 0, telat: 0, lead: 0, semua: data.length };
      var saring = data.filter(function (a) {
        var h = a.nextAction ? selisihHari(a.nextAction) : null; a._h = h;
        if (s.sales !== 'ALL' && String(a.sales).toLowerCase() !== s.sales.toLowerCase()) return false;
        if (!cocokCari(a, s.cari, ['target', 'cp', 'hp', 'kota', 'catatan', 'sales'])) return false;
        if (s.hasil !== 'ALL' && String(a.hasil || '').indexOf(s.hasil) !== 0) return false;
        var konv = a.konversi === 'Yes';
        if (!konv) n.aktif++; if (konv) n.lead++; if (!konv && h !== null && h <= 0) n.telat++;
        if (s.tab === 'aktif') return !konv;
        if (s.tab === 'telat') return !konv && h !== null && h <= 0;
        if (s.tab === 'lead') return konv;
        return true;
      });
      var html = '<div class="alat"><div class="cari">' + ikon('cari') + '<input class="in" data-cari placeholder="Cari perusahaan, CP, kota, catatan..." value="' + esc(s.cari) + '"></div>' +
        '<select class="in ringkas" data-f="hasil">' + UI.pilihan([['ALL', 'Semua hasil']].concat(HASIL_AKT), s.hasil) + '</select>' + filterSalesHtml(s.sales) +
        '<button class="btn utama" data-aksi="baru">' + ikon('plus') + ' Catat Aktivitas</button></div>' +
        '<div style="margin-bottom:12px">' + pilPil([['aktif', 'Belum dieskalasi', n.aktif], ['telat', '⚠️ Terlewat / hari ini', n.telat], ['lead', 'Sudah jadi Lead', n.lead], ['semua', 'Semua', n.semua]], s.tab, 'tab') + '</div>';
      html += UI.tabelBertahap(ctx, 'utama', saring, function (a) {
        var konv = a.konversi === 'Yes', wa = waLink(a.hp);
        return '<tr class="' + (!konv && a._h !== null ? (a._h < 0 ? 'telat' : a._h === 0 ? 'hari-ini' : '') : '') + '">' +
          '<td data-l="Tanggal"><div>' + tglId(a.tanggal) + '</div><div class="sub">' + esc(a.jenis) + '</div></td>' +
          '<td><div class="judul">' + esc(a.target) + '</div><div class="sub">' + esc([a.cp, a.kota].filter(Boolean).join(' · ')) + '</div>' + (a.catatan ? '<div class="sub" style="max-width:420px">' + esc(String(a.catatan).slice(0, 140)) + '</div>' : '') + '</td>' +
          '<td data-l="Hasil"><span class="lencana">' + esc(a.hasil || '-') + '</span></td>' +
          '<td data-l="Tindak lanjut">' + (konv ? '<span class="lencana hijau">Lead</span>' : a.nextAction ? tglId(a.nextAction) + '<div>' + lencanaHari(a._h) + '</div>' : '-') + '</td>' +
          '<td data-l="Sales">' + esc(a.sales) + '</td>' +
          '<td><div class="aksi">' + (wa ? '<a class="btn kecil wa" target="_blank" rel="noopener" href="' + wa + '">' + ikon('wa') + '</a>' : '') +
          '<button class="btn kecil" data-aksi="edit" data-id="' + esc(a.id) + '">' + ikon('edit') + '</button>' +
          (!konv ? '<button class="btn kecil lembut" data-aksi="eskalasi" data-id="' + esc(a.id) + '">Jadikan Lead</button>' : '') +
          (Sesi.hak('hapus') ? '<button class="btn kecil merah" data-aksi="hapus" data-id="' + esc(a.id) + '">' + ikon('hapus') + '</button>' : '') + '</div></td></tr>';
      }, ['Tanggal', 'Target', 'Hasil', 'Tindak lanjut', 'Sales', ''], { kosong: 'Belum ada aktivitas yang cocok dengan filter.' });
      ctx.el.innerHTML = html;
      pasangAlat(ctx, s);
      var cari = function (id) { return data.filter(function (a) { return a.id === id; })[0]; };
      ctx.aksi('baru', function () { AktAksi.form(); });
      ctx.aksi('edit', function (id) { AktAksi.form(cari(id)); });
      ctx.aksi('eskalasi', function (id, b) { AktAksi.eskalasi(cari(id), b); });
      ctx.aksi('hapus', function (id, b) { AktAksi.hapus(cari(id), b); });
    });
  }
});
