/* EVALUASI SALES MINGGUAN/BULANAN + AI + ACTION PLAN, dan widget action plan di Home milik sales. */
var PRIORITAS = ['Tinggi', 'Sedang', 'Rendah'], ST_RENCANA = ['Belum Mulai', 'Sedang Berjalan', 'Selesai'];
function payloadEval(s) { var p = { mode: s.mode }; if (s.mulai && s.selesai) { p.mulai = s.mulai; p.selesai = s.selesai; } if (s.sales && s.sales !== 'ALL') p.sales = s.sales; return p; }
function lencanaPrioritas(p) { return '<span class="lencana ' + ({ Tinggi: 'merah', Sedang: 'kuning', Rendah: 'biru' }[p] || '') + '">' + esc(p || 'Sedang') + '</span>'; }
function lencanaRencana(s) { return '<span class="lencana ' + ({ 'Selesai': 'hijau', 'Sedang Berjalan': 'biru' }[s] || '') + '">' + esc(s || 'Belum Mulai') + '</span>'; }

var EvalAksi = {
  barisRencana: function (a, i) {
    a = a || {};
    return '<div class="rencana-baris" data-rencana>' + '<input class="in" data-r="tindakan" placeholder="Tindakan konkret" value="' + esc(a.tindakan || '') + '">' +
      '<select class="in" data-r="prioritas">' + UI.pilihan(PRIORITAS, a.prioritas || 'Sedang') + '</select><input class="in" data-r="pic" placeholder="PIC" value="' + esc(a.pic || '') + '">' +
      '<input class="in" data-r="tenggat" type="date" value="' + esc(/^\d{4}-\d{2}-\d{2}$/.test(a.tenggat || '') ? a.tenggat : '') + '"><input class="in" data-r="target_hasil" placeholder="Target hasil terukur" value="' + esc(a.target_hasil || '') + '">' +
      '<button type="button" class="btn kecil ikon merah" data-hapus-rencana title="Hapus baris">' + ikon('tutup') + '</button></div>';
  },
  /* form evaluasi (dari AI atau manual) → eval.simpan */
  form: function (d, h, ev) {
    h = h || {}; var baru = !ev, sumber = ev || h;
    var hambatan = (sumber.hambatan || []).map(function (x) { return typeof x === 'string' ? x : [x.kategori, x.temuan, x.dampak].filter(Boolean).join(' | '); }).join('\n');
    var m = UI.modal({ judul: baru ? 'Evaluasi ' + (d.mode === 'MONTHLY' ? 'bulanan' : 'mingguan') + ' · ' + (d.sales === 'ALL' ? 'Tim' : d.sales) : 'Ubah evaluasi', sub: (ev ? ev.label : d.label), lebar: true, tanpaFokus: true, isi: '<div class="form">' +
      (h.provider ? '<div class="penuh banner">' + ikon('spark') + ' Draf dari AI (' + esc(h.provider) + '). Periksa dan sunting sebelum disimpan.</div>' : '') +
      UI.bidang('Skor performa (0–100)', UI.input('skor', sumber.skor || '', { tipe: 'number', attr: ' min="0" max="100"' })) +
      UI.bidang('Status', '<div class="in statis">' + esc(h.status || (ev ? ev.status : 'Manual')) + '</div>') +
      UI.bidang('Ringkasan eksekutif (satu poin per baris)', UI.area('ringkasan', (sumber.ringkasan || []).join('\n'), { baris: 4 }), { penuh: true }) +
      UI.bidang('Pencapaian kunci (satu per baris)', UI.area('pencapaian', (sumber.pencapaian || []).map(function (x) { return typeof x === 'string' ? x : x.teks || JSON.stringify(x); }).join('\n'), { baris: 3 }), { penuh: true }) +
      UI.bidang('Hambatan (format: kategori | temuan | dampak)', UI.area('hambatan', hambatan, { baris: 3 }), { penuh: true }) +
      '<div class="penuh"><label>Rencana tindakan (action plan)</label><div class="rencana-kepala kecil redup"><span>Tindakan</span><span>Prioritas</span><span>PIC</span><span>Tenggat</span><span>Target hasil</span><span></span></div><div data-daftar-rencana>' +
      ((sumber.rencana || []).length ? sumber.rencana.map(EvalAksi.barisRencana).join('') : EvalAksi.barisRencana({ pic: d.sales !== 'ALL' ? d.sales : '' })) + '</div>' +
      '<button type="button" class="btn kecil" data-tambah-rencana style="margin-top:8px">' + ikon('plus') + ' Tambah tindakan</button></div>' +
      UI.bidang('Catatan coaching manajer', UI.area('coaching', sumber.coaching || '', { baris: 3 }), { penuh: true }) + '</div>',
      tombol: [{ label: 'Batal' }, { label: 'Simpan & kirim ke Home sales', kelas: 'utama', aksi: function (m, b) {
        var f = UI.dataForm(m.el), baris = function (t) { return String(t || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); };
        var lamaR = ev ? ev.rencana || [] : [];
        var rencana = $$('[data-rencana]', m.el).map(function (r, i) {
          var o = {}; $$('[data-r]', r).forEach(function (x) { o[x.getAttribute('data-r')] = x.value.trim(); });
          var l = lamaR[i] || {}; o.status = l.status || 'Belum Mulai'; o.catatan_progres = l.catatan_progres || ''; return o;
        }).filter(function (o) { return o.tindakan; });
        var p = { mode: ev ? ev.mode : d.mode, label: ev ? ev.label : d.label, mulai: ev ? ev.mulai : d.mulai, selesai: ev ? ev.selesai : d.selesai, sales: ev ? ev.sales : d.sales, skor: f.skor,
          ringkasan: baris(f.ringkasan), pencapaian: baris(f.pencapaian), hambatan: baris(f.hambatan).map(function (x) { var a = x.split('|').map(function (y) { return y.trim(); }); return { kategori: a[0] || '', temuan: a[1] || a[0] || '', dampak: a[2] || '' }; }),
          rencana: rencana, coaching: f.coaching, provider: h.provider || (ev ? ev.provider : '') };
        if (ev) p.id = ev.id;
        simpanLalu('eval.simpan', p, b, { modal: m }).catch(function () { });
      } }] });
    m.el.addEventListener('click', function (e) {
      if (e.target.closest('[data-tambah-rencana]')) $('[data-daftar-rencana]', m.el).insertAdjacentHTML('beforeend', EvalAksi.barisRencana({ pic: d.sales !== 'ALL' ? d.sales : '' }));
      var hp = e.target.closest('[data-hapus-rencana]'); if (hp) hp.closest('[data-rencana]').remove();
    });
  },
  /* ubah status satu tindakan (dipakai di Home & Riwayat) */
  status: function (r) {
    var m = UI.modal({ judul: 'Perbarui progres tindakan', isi: '<div class="form"><div class="penuh"><b>' + esc(r.tindakan) + '</b><div class="kecil redup">' + esc(r.target || r.target_hasil || '') + '</div></div>' +
      UI.bidang('Status', UI.pilih('status', ST_RENCANA, r.status || 'Belum Mulai')) + UI.bidang('Catatan progres', UI.area('catatan', r.catatan || r.catatan_progres || '', { baris: 3 }), { penuh: true }) + '</div>',
      tombol: [{ label: 'Batal' }, { label: 'Simpan', kelas: 'utama', aksi: function (m, b) { var f = UI.dataForm(m.el); simpanLalu('eval.aksiStatus', { id: r.id, indeks: r.indeks, status: f.status, catatan: f.catatan }, b, { modal: m }).catch(function () { }); } }] });
    return m;
  }
};

Router.daftar('evaluasi', {
  kerangka: 'laporan',
  muat: function () { return [['eval.data', payloadEval(st('evaluasi', { mode: 'WEEKLY', sales: 'ALL', mulai: '', selesai: '' }))]]; },
  render: function (ctx) {
    var s = st('evaluasi', { mode: 'WEEKLY', sales: 'ALL', mulai: '', selesai: '' });
    return Q('eval.data', payloadEval(s)).then(function (d) {
      if (ctx.basi()) return;
      var g = d.agregat || {};
      var html = '<div class="alat">' + pilPil([['WEEKLY', 'Mingguan'], ['MONTHLY', 'Bulanan']], s.mode, 'mode') +
        '<input class="in ringkas" type="date" data-fe="mulai" value="' + esc(s.mulai || d.mulai) + '" aria-label="Mulai"><span class="redup">s/d</span><input class="in ringkas" type="date" data-fe="selesai" value="' + esc(s.selesai || d.selesai) + '" aria-label="Selesai">' +
        '<select class="in ringkas" data-f="sales" aria-label="Sales">' + UI.pilihan([['ALL', 'Semua sales (tim)']].concat((d.opsiSales || []).map(function (x) { return [x, x]; })), s.sales) + '</select>' +
        (s.mulai ? '<button class="btn kecil" data-aksi="reset">' + ikon('tutup') + ' Periode berjalan</button>' : '') + '<span class="isi-penuh"></span>' +
        '<button class="btn" data-aksi="manual">' + ikon('edit') + ' Isi manual</button><button class="btn utama" data-aksi="ai">' + ikon('spark') + ' Generate evaluasi AI</button></div>';
      html += '<div class="banner" style="margin-bottom:14px">' + ikon('jam') + '<span><b>' + esc(d.label) + '</b> · ' + esc(d.sales === 'ALL' ? 'Seluruh tim' : d.sales) + (d.ai && !d.ai.siap ? ' · <span class="redup">API key AI belum diatur di Superadmin, gunakan Isi manual.</span>' : '') + '</span></div>';
      html += '<div class="kisi kisi-4" style="margin-bottom:14px">' +
        statK('Aktivitas', angkaId(g.aktivitas), g.visit + ' visit · ' + g.call + ' call · ' + g.wa + ' WA · ' + g.email + ' email', 'g1') + statK('Lead baru', angkaId(g.leadBaru), g.leadAktif + ' lead aktif · ' + g.leadTerlewat + ' FU terlewat', 'g4') +
        statK('QL terbit', angkaId(g.qlTerbit), rpRingkas(g.qlTerbitDpp) + ' · ' + g.qlMacet + ' macet >14 hari', 'g2') + statK('PO Won', angkaId(g.qlWon), rpRingkas(g.qlWonDpp) + ' · win rate ' + g.winRate + '%', 'g3') + '</div>';
      if ((d.diagnosa || []).length) html += '<div class="diagnosa">' + d.diagnosa.map(function (x) { return '<div class="banner ' + ({ merah: 'merah', kuning: 'kuning', hijau: 'hijau' }[x.level] || '') + '">' + ikon(x.level === 'hijau' ? 'cek' : 'alarm') + '<div><b>' + esc(x.judul) + '</b><div class="kecil">' + esc(x.isi) + '</div></div></div>'; }).join('') + '</div>';
      // rincian per sales
      html += '<h3 class="judul-bagian">Rincian per sales</h3><div class="kartu wadah-tabel"><table class="tb responsif"><thead><tr><th>Sales</th><th style="text-align:right">Aktivitas</th><th style="text-align:right">Visit</th><th style="text-align:right">FU terlewat</th><th style="text-align:right">Lead baru</th><th style="text-align:right">QL terbit</th><th style="text-align:right">QL macet</th><th style="text-align:right">Won</th><th style="text-align:right">Nilai Won</th><th style="text-align:right">Win rate</th></tr></thead><tbody>' +
        (d.rinci || []).map(function (r) { return '<tr><td><div class="judul">' + esc(r.sales) + '</div><div class="sub">' + esc(r.cabang || '') + ' · ' + r.hariAktif + ' hari aktif</div></td><td class="angka" data-l="Aktivitas">' + r.aktivitas + '</td><td class="angka" data-l="Visit">' + r.visit + '</td><td class="angka" data-l="FU terlewat">' + (r.aktTerlewat + r.leadTerlewat) + '</td><td class="angka" data-l="Lead baru">' + r.leadBaru + '</td><td class="angka" data-l="QL terbit">' + r.qlTerbit + '</td><td class="angka" data-l="QL macet">' + r.qlMacet + '</td><td class="angka" data-l="Won">' + r.qlWon + '</td><td class="angka" data-l="Nilai Won">' + rp(r.qlWonDpp) + '</td><td class="angka" data-l="Win rate">' + r.winRate + '%</td></tr>'; }).join('') + '</tbody></table></div>';
      // daftar bukti
      var lip = function (judul, arr, kepala, fn) { return '<details class="kartu lipat"><summary>' + esc(judul) + ' <span class="lencana">' + arr.length + '</span></summary>' + (arr.length ? '<div class="wadah-tabel"><table class="tb"><thead><tr>' + kepala.map(function (k) { return '<th>' + k + '</th>'; }).join('') + '</tr></thead><tbody>' + arr.slice(0, 100).map(fn).join('') + '</tbody></table></div>' : UI.kosong('Tidak ada.')) + '</details>'; };
      html += '<h3 class="judul-bagian">Bukti data periode ini</h3><div class="daftar-lipat">' +
        lip('Follow-up terlewat', d.terlewat || [], ['Sumber', 'Perusahaan', 'Sales', 'Rencana', 'Terlewat'], function (x) { return '<tr><td>' + esc(x.sumber) + '</td><td>' + esc(x.company) + '<div class="sub">' + esc(x.catatan || '') + '</div></td><td>' + esc(x.sales) + '</td><td>' + tglId(x.tgl) + '</td><td><span class="lencana merah">' + x.hari + ' hari</span></td></tr>'; }) +
        lip('Penawaran macet > 14 hari', d.macet || [], ['QL', 'Perusahaan', 'Sales', 'DPP', 'Umur'], function (x) { return '<tr><td class="mono">' + esc(x.nomor) + '</td><td>' + esc(x.company) + '<div class="sub">' + esc(x.catatan || '') + '</div></td><td>' + esc(x.sales) + '</td><td class="angka">' + rp(x.dpp) + '</td><td>' + x.umur + ' hari · FU ' + x.fu + 'x</td></tr>'; }) +
        lip('Penawaran terbit', d.ql || [], ['QL', 'Perusahaan', 'Sales', 'DPP', 'Status'], function (x) { return '<tr><td class="mono">' + esc(x.nomor) + '</td><td>' + esc(x.company) + (x.alasan ? '<div class="sub">' + esc(x.alasan) + '</div>' : '') + '</td><td>' + esc(x.sales) + '</td><td class="angka">' + rp(x.dpp) + '</td><td>' + lencanaStatus(x.status) + '</td></tr>'; }) +
        lip('Penawaran lost', d.lost || [], ['QL', 'Perusahaan', 'Sales', 'DPP', 'Alasan'], function (x) { return '<tr><td class="mono">' + esc(x.nomor) + '</td><td>' + esc(x.company) + '</td><td>' + esc(x.sales) + '</td><td class="angka">' + rp(x.dpp) + '</td><td>' + esc(x.alasan) + '</td></tr>'; }) +
        lip('Lead baru', d.leads || [], ['Tanggal', 'Perusahaan', 'Sales', 'Status', 'Kebutuhan'], function (x) { return '<tr><td>' + tglId(x.tgl) + '</td><td>' + esc(x.company) + '</td><td>' + esc(x.sales) + '</td><td>' + lencanaStatus(x.status) + '</td><td>' + esc(x.kebutuhan || '') + '</td></tr>'; }) +
        lip('Log aktivitas', d.log || [], ['Tanggal', 'Sales', 'Kanal', 'Target', 'Hasil'], function (x) { return '<tr><td>' + tglId(x.tgl) + '</td><td>' + esc(x.sales) + '</td><td>' + esc(x.kanal) + '</td><td>' + esc(x.target) + '<div class="sub">' + esc(x.catatan || '') + '</div></td><td>' + esc(x.hasil || '') + (x.konversi ? ' <span class="lencana hijau">Konversi</span>' : '') + '</td></tr>'; }) +
        lip('Jadwal uji customer jatuh tempo', d.jatuhTempo || [], ['Perusahaan', 'Layanan', 'Sales', 'Jadwal', 'Sisa'], function (x) { return '<tr><td>' + esc(x.company) + '</td><td>' + esc(x.layanan) + '</td><td>' + esc(x.sales) + '</td><td>' + tglId(x.tgl) + '</td><td>' + lencanaHari(x.sisa) + '</td></tr>'; }) + '</div>';
      // riwayat
      html += '<h3 class="judul-bagian">Riwayat evaluasi & action plan</h3>' + ((d.riwayat || []).length ? '<div class="kisi kisi-2">' + d.riwayat.map(function (e, ie) {
        return '<div class="kartu isi riwayat-eval"><div class="baris antara"><div><div class="tebal">' + esc(e.sales) + ' · ' + esc(e.label) + '</div><div class="kecil redup">' + esc(e.mode === 'MONTHLY' ? 'Bulanan' : 'Mingguan') + ' · oleh ' + esc(e.evaluator) + ' · ' + tglId(e.tanggal) + (e.provider ? ' · ' + esc(e.provider) : '') + '</div></div>' +
          '<div class="skor-eval ' + (e.skor >= 75 ? 'hijau' : e.skor >= 50 ? 'kuning' : 'merah') + '">' + (e.skor || '-') + '</div></div>' +
          (e.ringkasan.length ? '<ul class="kecil">' + e.ringkasan.slice(0, 3).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
          (e.rencana.length ? '<div class="daftar-rencana">' + e.rencana.map(function (a, i) { return '<div class="rencana-item"><div class="isi-penuh"><div>' + esc(a.tindakan) + '</div><div class="kecil redup">' + lencanaPrioritas(a.prioritas) + ' ' + esc(a.pic || '') + (a.tenggat ? ' · tenggat ' + tglId(a.tenggat) : '') + (a.catatan_progres ? ' · ' + esc(a.catatan_progres) : '') + '</div></div><button class="btn kecil" data-aksi="st-rencana" data-id="' + ie + ':' + i + '">' + lencanaRencana(a.status) + '</button></div>'; }).join('') + '</div>' : '') +
          (e.coaching ? '<div class="ket kecil">Coaching: ' + esc(e.coaching) + '</div>' : '') +
          '<div class="aksi" style="margin-top:10px"><button class="btn kecil" data-aksi="ubah-eval" data-id="' + ie + '">' + ikon('edit') + ' Ubah</button><button class="btn kecil merah" data-aksi="hapus-eval" data-id="' + ie + '">' + ikon('hapus') + '</button></div></div>';
      }).join('') + '</div>' : '<div class="kartu isi">' + UI.kosong('Belum ada evaluasi tersimpan untuk filter ini.') + '</div>');
      ctx.el.innerHTML = html;
      pasangAlat(ctx, s);
      ctx.on('change', 'input[data-fe]', function (el) { s[el.getAttribute('data-fe')] = el.value; if (!s.mulai) s.mulai = d.mulai; if (!s.selesai) s.selesai = d.selesai; ctx.muatUlang(); });
      ctx.on('click', '[data-pil="mode"] button', function () { s.mulai = ''; s.selesai = ''; });
      ctx.aksi('reset', function () { s.mulai = ''; s.selesai = ''; ctx.muatUlang(); });
      ctx.aksi('manual', function () { EvalAksi.form(d, {}); });
      ctx.aksi('ai', function (id, b) {
        UI.proses(b, function () { return T('eval.ai', payloadEval(s), { batasMs: 90000 }); }).then(function (h) { EvalAksi.form(d, h); }, function (e) {
          if (e.code === 'AI_KUNCI') { UI.toast(e.message + ' Form manual dibuka.', 'peringatan'); EvalAksi.form(d, {}); } else UI.galat(e);
        });
      });
      ctx.aksi('ubah-eval', function (i) { EvalAksi.form(d, {}, d.riwayat[+i]); });
      ctx.aksi('hapus-eval', function (i, b) { var e = d.riwayat[+i]; UI.konfirmasi('Hapus evaluasi ' + e.sales + ' · ' + e.label + '? Action plan di Home sales ikut hilang.', { label: 'Hapus', bahaya: true }).then(function (y) { if (y) simpanLalu('eval.hapus', { id: e.id }, b).catch(function () { }); }); });
      ctx.aksi('st-rencana', function (k) { var a = k.split(':'), e = d.riwayat[+a[0]], r = e.rencana[+a[1]]; EvalAksi.status({ id: e.id, indeks: +a[1], tindakan: r.tindakan, target: r.target_hasil, status: r.status, catatan: r.catatan_progres }); });
    });
  }
});

/** Widget Home: action plan yang ditugaskan manajer ke sales yang sedang login. */
function widgetRencana(daftar) {
  if (!daftar || !daftar.length) return '';
  return '<div class="kartu isi" style="margin-top:16px"><div class="baris antara" style="margin-bottom:8px"><h3 style="margin:0;font-size:16px">' + ikon('spark') + ' Action plan dari Manajer</h3><span class="lencana kuning">' + daftar.length + ' terbuka</span></div>' +
    '<div class="daftar-rencana">' + daftar.map(function (r, i) {
      var h = r.tenggat && /^\d{4}-/.test(r.tenggat) ? selisihHari(r.tenggat) : null;
      return '<div class="rencana-item"><div class="isi-penuh"><div class="tebal">' + esc(r.tindakan) + '</div><div class="kecil redup">' + lencanaPrioritas(r.prioritas) + ' ' + esc(r.label) + ' · oleh ' + esc(r.evaluator) + (r.target ? ' · target: ' + esc(r.target) : '') + '</div>' +
        (r.catatan ? '<div class="kecil">Progres: ' + esc(r.catatan) + '</div>' : '') + '</div>' + (h !== null ? lencanaHari(h) : '') + '<button class="btn kecil" data-aksi="rencana" data-id="' + i + '">' + lencanaRencana(r.status) + '</button></div>';
    }).join('') + '</div></div>';
}
