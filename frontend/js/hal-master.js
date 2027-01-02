/* MASTER DATA — grid per tab (setara Master Data EkalabRAB): ubah sel langsung, tambah baris, kenaikan massal,
 * impor/ekspor Excel, parameter per regulasi, verifikasi usulan parameter.
 * Kolom yang boleh diubah dikirim server per peran (master.tabel → ubah). Ketikan disimpan di memori halaman;
 * semua perubahan tab dikirim sekali lewat tombol Simpan (1 panggilan, daftar langsung terbarui). */
aksiBaca('master.tabel master.regParam');

var PILIHAN_MASTER = { Aktif: ['Y', 'N', 'Usulan'], Terakreditasi: ['Y', 'N'], Insitu: ['Y', 'N'], Pelaksana: ['Internal', 'Subkon', ''], Kelompok: ['Operasional', 'Lain-lain'], Tipe: ['Nominal', 'Persen'],
  Default: ['Y', 'N'], Wilayah: ['Nasional', 'Provinsi', 'Kawasan', 'Pertek'], Wajib: ['Y', 'Pendukung', 'Opsional'] };
var PANJANG_MASTER = ['Teks', 'Judul_Regulasi', 'Deskripsi_Default', 'Alasan', 'Catatan_Teknis'];
var PER_HAL_MASTER = 100;

/* LAB SUBKON — satu lab boleh punya banyak kontak dan banyak rekening (disimpan sebagai daftar di Kontak_Json & Rekening_Json). */
var LabSubkon = {
  KOLOM: { Kontak_Json: 'Kontak', Rekening_Json: 'Rekening' },
  ISIAN: { kontak: [['nama', 'Nama'], ['jabatan', 'Jabatan'], ['hp', 'No. HP / WA'], ['email', 'Email']], rekening: [['bank', 'Bank'], ['nomor', 'No. rekening'], ['atasNama', 'Atas nama'], ['ket', 'Keterangan']] },
  urai: function (v) { try { var a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } },
  teks: function (c, v) {
    return LabSubkon.urai(v).map(function (x) {
      return c === 'Kontak_Json' ? [x.nama + (x.jabatan ? ' (' + x.jabatan + ')' : ''), x.hp, x.email].filter(Boolean).join(' · ') : x.bank + ' ' + x.nomor + ' a.n. ' + x.atasNama + (x.ket ? ' (' + x.ket + ')' : '');
    });
  },
  form: function (ctx, D, id) {
    var r = Object.assign({}, D.rows.filter(function (x) { return x.ID === id; })[0], (Master.s().ubah.M_Lab_Subkon || {})[id]), boleh = !!(D.hak || {}).teknis;
    var isi = { kontak: LabSubkon.urai(r.Kontak_Json), rekening: LabSubkon.urai(r.Rekening_Json) };
    if (!isi.kontak.length && r.Kontak) isi.kontak = [{ nama: String(r.Kontak) }];      // catatan kontak lama ikut terbawa
    if (boleh) ['kontak', 'rekening'].forEach(function (j) { if (!isi[j].length) isi[j].push({}); });
    var bagian = function (j, judul) {
      return '<div class="penuh"><div class="baris antara"><label>' + judul + '</label>' + (boleh ? '<button type="button" class="btn kecil lembut" data-lab-tambah="' + j + '">' + ikon('plus') + ' Tambah ' + j + '</button>' : '') + '</div><div data-lab-akar="' + j + '" style="display:grid;gap:6px"></div></div>';
    };
    var m = UI.modal({ judul: id ? 'Lab subkon' : 'Tambah lab subkon', sub: r.Nama_Lab || '', lebar: true, isi: '<div class="form">' +
      UI.bidang('Nama lab', UI.input('nama', r.Nama_Lab || '', { attr: boleh ? '' : ' disabled' }), { wajib: true, penuh: true }) + bagian('kontak', 'Kontak') + bagian('rekening', 'Rekening') +
      UI.bidang('Catatan', UI.area('catatan', r.Catatan || '', { baris: 2 }), { penuh: true }) + '</div>',
      tombol: !boleh ? [{ label: 'Tutup' }] : [{ label: 'Batal' }, { label: ikon('cek') + ' Simpan', kelas: 'utama', aksi: function (m, b) {
        if (!UI.wajib(m.el, ['nama'])) return;
        baca(); var f = UI.dataForm(m.el);
        UI.proses(b, function () { return T('master.simpanLab', { id: id, nama: f.nama, catatan: f.catatan, kontak: isi.kontak, rekening: isi.rekening }, { sesudah: [['master.tabel', { tabel: 'M_Lab_Subkon' }], ['master.tabel', { tabel: 'M_Parameter' }]] }); })
          .then(function (h) { var u = Master.s().ubah.M_Lab_Subkon; if (u) delete u[id]; m.tutup(); UI.toast(h.pesan, 'ok'); ctx.muatUlang(); }, function (e) { UI.galat(e, m.el); });
      } }] });
    if (!boleh) $('[name=catatan]', m.el).disabled = true;
    function gambar(j) {
      $('[data-lab-akar=' + j + ']', m.el).innerHTML = isi[j].map(function (x, i) {
        return '<div class="slot kontak-pt" data-lab-baris="' + i + '">' + LabSubkon.ISIAN[j].map(function (k) {
          return '<input class="in" data-f="' + k[0] + '" placeholder="' + k[1] + '" aria-label="' + k[1] + '" value="' + esc(x[k[0]] || '') + '"' + (k[0] === 'nomor' ? ' inputmode="numeric"' : '') + (boleh ? '' : ' disabled') + '>';
        }).join('') + (boleh ? '<button type="button" class="btn kecil merah" data-lab-hapus="' + j + ':' + i + '" aria-label="Hapus ' + j + '">' + ikon('hapus') + '</button>' : '') + '</div>';
      }).join('') || '<div class="kecil redup">Belum ada ' + j + '.</div>';
    }
    function baca() { ['kontak', 'rekening'].forEach(function (j) { $$('[data-lab-akar=' + j + '] [data-lab-baris]', m.el).forEach(function (w) { var x = isi[j][+w.getAttribute('data-lab-baris')]; $$('[data-f]', w).forEach(function (e) { x[e.getAttribute('data-f')] = e.value.trim(); }); }); }); }
    m.el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-lab-tambah],[data-lab-hapus]'); if (!t) return;
      e.preventDefault(); baca();
      var j = t.getAttribute('data-lab-tambah');
      if (j) { isi[j].push({}); gambar(j); $$('[data-lab-akar=' + j + '] [data-lab-baris]', m.el).pop().querySelector('input').focus(); return; }
      var h = t.getAttribute('data-lab-hapus').split(':'); isi[h[0]].splice(+h[1], 1); gambar(h[0]);
    });
    gambar('kontak'); gambar('rekening');
  }
};

var Master = {
  s: function () { return st('master', { tab: 'M_Parameter', cari: '', isi: 'ALL', pel: '', mat: '', hal: 0, ubah: {}, baru: {} }); },
  angka: function (D, c) { return (D.angka || []).indexOf(c) > -1; },
  urai: function (v) { v = String(v === null || v === undefined ? '' : v).trim(); if (v === '') return ''; var n = Number(v.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.')); return isNaN(n) ? v : n; },
  tampil: function (D, c, v) { return Master.angka(D, c) && v !== '' && v !== null && v !== undefined && !isNaN(Number(v)) ? Number(v).toLocaleString('id-ID', { maximumFractionDigits: 2 }) : (v === null || v === undefined ? '' : String(v)); },
  nilai: function (s, D, r) { var u = (s.ubah[D.tabel] || {})[r[D.key]]; return function (c) { return u && (c in u) ? u[c] : r[c]; }; },
  jumlahUbah: function (s, t) { return Object.keys(s.ubah[t] || {}).length + (s.baru[t] || []).length; },
  saring: function (s, D) {
    var q = String(s.cari || '').toLowerCase(), t = D.tabel;
    return D.rows.filter(function (r) {
      var v = Master.nilai(s, D, r);
      if (q && Object.keys(r).map(function (c) { return v(c); }).join(' ').toLowerCase().indexOf(q) < 0) return false;
      if (t === 'M_Parameter') {
        if (s.isi === 'HPP' && Number(v('HPP')) > 0) return false;
        if (s.isi === 'HARGA' && Number(v('Harga_Standar')) > 0) return false;
        if (s.isi === 'USULAN' && v('Aktif') !== 'Usulan') return false;
        if (s.pel && v('Pelaksana') !== s.pel) return false;
      }
      if (t === 'M_Regulasi' && s.mat && v('Kode_Matriks') !== s.mat) return false;
      if (t === 'M_Regulasi' && s.ptk && (s.ptk === 'UMUM' ? r.Perusahaan : s.ptk === 'CEK' ? r.Status_Pertek !== 'Menunggu' : !r.Perusahaan)) return false;
      return true;
    });
  },
  sel: function (D, c, v, boleh, kunci) {
    if (LabSubkon.KOLOM[c]) return '<td class="sel-panjang">' + (LabSubkon.teks(c, v).map(esc).join('<br>') || '<span class="redup">Belum ada</span>') + '</td>';
    var tv = Master.tampil(D, c, v), atr = ' data-k="' + esc(kunci) + '" data-c="' + esc(c) + '"';
    if (!boleh) return '<td class="' + (Master.angka(D, c) ? 'angka' : PANJANG_MASTER.indexOf(c) > -1 ? 'sel-panjang' : '') + '">' + (tv === '' ? '<span class="redup">-</span>' : esc(tv)) + '</td>';
    var pil = c === 'Lab_Subkon' && D.lab ? [''].concat(D.lab) : PILIHAN_MASTER[c];
    if (pil) { var op = pil.indexOf(String(v)) > -1 ? pil : [String(v)].concat(pil);
      return '<td><select class="in sel-grid"' + atr + '>' + op.map(function (o) { return '<option value="' + esc(o) + '"' + (String(v) === o ? ' selected' : '') + '>' + esc(o === '' ? '(kosong)' : o) + '</option>'; }).join('') + '</select></td>'; }
    if (PANJANG_MASTER.indexOf(c) > -1) return '<td class="sel-panjang"><textarea class="in sel-grid" rows="2"' + atr + '>' + esc(tv) + '</textarea></td>';
    return '<td><input class="in sel-grid' + (Master.angka(D, c) ? ' angka' : '') + '"' + (Master.angka(D, c) ? ' inputmode="decimal"' : '') + atr + ' value="' + esc(tv) + '"></td>';
  }
};

Router.daftar('master', {
  muat: function () { return [['master.tabel', { tabel: Master.s().tab }]]; },
  render: function (ctx) {
    var s = Master.s();
    if (s.tabLalu !== s.tab) { s.tabLalu = s.tab; s.cari = ''; s.isi = 'ALL'; s.pel = ''; s.mat = ''; s.ptk = ''; s.hal = 0; }
    return Q('master.tabel', { tabel: s.tab }).then(function (D) {
      if (ctx.basi()) return;
      var t = D.tabel, hak = D.hak || {}, usulan = t === 'Usulan_Parameter', bisaUbah = D.ubah.length > 0;
      var labBaru = t === 'M_Lab_Subkon' && D.kolom.indexOf('Kontak_Json') > -1;   // backend lama belum punya kolom ini
      var kol = labBaru ? ['ID', 'Nama_Lab', 'Kontak_Json', 'Rekening_Json', 'Catatan'] : D.kolom, baru = s.baru[t] = s.baru[t] || [], rows = Master.saring(s, D);
      var hlm = Math.max(1, Math.ceil(rows.length / PER_HAL_MASTER)); if (s.hal >= hlm) s.hal = 0;
      var tampak = rows.slice(s.hal * PER_HAL_MASTER, (s.hal + 1) * PER_HAL_MASTER);

      var h = '<div class="alat tanpa-cetak" style="margin-bottom:10px">' + pilPil(D.tabs.map(function (x) { var n = Master.jumlahUbah(s, x[0]), tg = (D.tunggu || {})[x[0]]; return [x[0], x[1] + (tg ? ' (' + tg + ' perlu dicek)' : ''), n ? n : undefined]; }), t, 'tab') + '</div>';
      h += '<div class="alat"><div class="cari">' + ikon('cari') + '<input class="in" data-cari placeholder="Cari di tab ini…" value="' + esc(s.cari) + '"></div>';
      if (t === 'M_Parameter') {
        h += '<select class="in ringkas" data-f="isi" aria-label="Saring isi">' + UI.pilihan([['ALL', 'Semua parameter'], ['HPP', 'HPP kosong']].concat(hak.lihatHarga ? [['HARGA', 'Harga kosong']] : []).concat([['USULAN', 'Usulan sales']]), s.isi) + '</select>' +
          '<select class="in ringkas" data-f="pel" aria-label="Pelaksana">' + UI.pilihan([['', 'Semua pelaksana'], ['Internal', 'Internal'], ['Subkon', 'Subkon']], s.pel) + '</select>';
      }
      if (t === 'M_Regulasi') {
        var mats = {}; D.rows.forEach(function (r) { if (r.Kode_Matriks) mats[r.Kode_Matriks] = 1; });
        h += '<select class="in ringkas" data-f="mat" aria-label="Matriks">' + UI.pilihan([['', 'Semua matriks']].concat(Object.keys(mats).sort()), s.mat) + '</select>';
        if (D.tunggu) h += '<select class="in ringkas" data-f="ptk" aria-label="Jenis regulasi">' + UI.pilihan([['', 'Regulasi & pertek'], ['UMUM', 'Regulasi umum'], ['PTK', 'Pertek customer'], ['CEK', 'Pertek perlu dicek']], s.ptk) + '</select>';
      }
      h += '<span class="redup kecil">' + angkaId(rows.length) + ' baris</span><span style="flex:1"></span>';
      if (D.tambah) h += '<button class="btn" data-aksi="tambah-baris">' + ikon('plus') + ' Baris</button>';
      if (t === 'M_Parameter' && (D.ubah.indexOf('HPP') > -1 || D.ubah.indexOf('Harga_Standar') > -1)) h += '<button class="btn" data-aksi="naik-massal">% Kenaikan massal</button>';
      if (t === 'M_Regulasi' && (D.hak || {}).teknis) h += '<button class="btn" data-aksi="tandai-dukung">Tandai pendukung emisi</button>';
      h += '<button class="btn" data-aksi="ekspor">' + ikon('unggah') + ' Excel</button>';
      if (bisaUbah) h += '<label class="btn" style="cursor:pointer">' + ikon('unggah') + ' Impor Excel<input type="file" data-impor accept=".xlsx,.xls,.csv" hidden></label>';
      h += '</div>';
      if (!bisaUbah && !usulan) h += '<div class="redup kecil" style="margin:-4px 0 8px">Mode lihat saja. Perubahan hanya oleh peran yang berwenang.</div>';
      if (!hak.lihatHarga) h += '<div class="redup kecil" style="margin:-4px 0 8px">Kolom harga jual dan komponen fee tidak ditampilkan untuk peran Anda.</div>';

      var ekstra = t === 'M_Regulasi' || labBaru ? 1 : usulan && hak.teknis ? 1 : 0;
      h += '<div class="kartu wadah-tabel grid-master"><table class="tb ed-tb"><thead><tr>' + (ekstra ? '<th></th>' : '') + kol.map(function (c) { return '<th' + (Master.angka(D, c) ? ' style="text-align:right"' : '') + '>' + esc(LabSubkon.KOLOM[c] || c.replace(/_/g, ' ')) + '</th>'; }).join('') + '</tr></thead><tbody>';
      // baris baru (di atas)
      baru.forEach(function (r) {
        h += '<tr class="baris-baru" data-baru="' + esc(r._id) + '">' + (ekstra ? '<td><button class="btn mini" data-aksi="hapus-baru" data-id="' + esc(r._id) + '" aria-label="Buang baris baru">' + ikon('hapus') + '</button></td>' : '') +
          kol.map(function (c) { if (c === D.key && !D.manual) return '<td class="redup kecil">otomatis</td>'; return Master.sel(D, c, r[c] === undefined ? '' : r[c], c === D.key || D.ubah.indexOf(c) > -1, r._id); }).join('') + '</tr>';
      });
      h += tampak.map(function (r) {
        var k = r[D.key], v = Master.nilai(s, D, r), u = (s.ubah[t] || {})[k];
        var depan = t === 'M_Regulasi' ? '<td><button class="btn mini" data-aksi="reg-param" data-id="' + esc(k) + '">Parameter</button>' + (hak.teknis ? ' <button class="btn mini merah" data-aksi="hapus-reg" data-id="' + esc(k) + '" title="Hapus regulasi" aria-label="Hapus regulasi">' + ikon('hapus') + '</button>' : '') + '</td>' :
          labBaru ? '<td><button class="btn mini" data-aksi="lab" data-id="' + esc(k) + '">' + (hak.teknis ? 'Kontak &amp; rekening' : 'Lihat') + '</button></td>' :
          usulan && hak.teknis ? '<td>' + (r.Status === 'Menunggu' ? '<button class="btn mini utama" data-aksi="verifikasi" data-id="' + esc(k) + '">Verifikasi</button>' : '') + '</td>' : '';
        return '<tr data-baris="' + esc(k) + '"' + (u ? ' class="diubah"' : '') + '>' + depan + kol.map(function (c) { return Master.sel(D, c, v(c), c !== D.key && D.ubah.indexOf(c) > -1, k); }).join('') + '</tr>';
      }).join('');
      if (!tampak.length && !baru.length) h += '<tr><td colspan="' + (kol.length + ekstra) + '">' + UI.kosong('Tidak ada data yang cocok.') + '</td></tr>';
      h += '</tbody></table></div>';
      if (hlm > 1) h += '<div class="alat" style="justify-content:center;margin-top:10px"><button class="btn" data-aksi="hal" data-id="' + (s.hal - 1) + '"' + (s.hal ? '' : ' disabled') + '>' + ikon('kiri') + ' Sebelumnya</button>' +
        '<span class="redup">Halaman ' + (s.hal + 1) + ' dari ' + hlm + '</span><button class="btn" data-aksi="hal" data-id="' + (s.hal + 1) + '"' + (s.hal + 1 < hlm ? '' : ' disabled') + '>Berikutnya ' + ikon('panah') + '</button></div>';
      var nU = Master.jumlahUbah(s, t);
      h += '<div class="bilah-simpan" data-bilah' + (nU ? '' : ' hidden') + '><span data-n-ubah>' + nU + ' baris berubah belum disimpan</span>' +
        '<button class="btn" data-aksi="batal-master">Batalkan</button><button class="btn utama" data-aksi="simpan-master">' + ikon('cek') + ' Simpan</button></div>';
      ctx.el.innerHTML = h;
      pasangAlat(ctx, s);
      pasangMaster(ctx, s, D);
    });
  }
});

function pasangMaster(ctx, s, D) {
  var t = D.tabel, asli = {}, baruIdx = {};
  D.rows.forEach(function (r) { asli[r[D.key]] = r; });
  (s.baru[t] || []).forEach(function (r) { baruIdx[r._id] = r; });
  var segarBilah = function () { var n = Master.jumlahUbah(s, t), b = $('[data-bilah]', ctx.el); if (!b) return; b.hidden = !n; $('[data-n-ubah]', b).textContent = n + ' baris berubah belum disimpan'; };
  var catat = function (el) {
    var k = el.getAttribute('data-k'), c = el.getAttribute('data-c'), v = Master.angka(D, c) ? Master.urai(el.value) : el.value;
    if (baruIdx[k]) { baruIdx[k][c] = v; return segarBilah(); }
    var r = asli[k]; if (!r) return;
    var semua = s.ubah[t] = s.ubah[t] || {}, u = semua[k] = semua[k] || {};
    var awal = r[c] === null || r[c] === undefined ? '' : r[c];
    if (String(v) === String(awal) || (Master.angka(D, c) && Number(v) === Number(awal) && v !== '' && awal !== '')) delete u[c]; else u[c] = v;
    if (!Object.keys(u).length) delete semua[k];
    var tr = el.closest('tr'); if (tr) tr.classList.toggle('diubah', !!semua[k]);
    segarBilah();
  };
  ctx.on('input', '.sel-grid', catat);
  ctx.on('change', '.sel-grid', function (el) {
    catat(el);
    if (el.getAttribute('data-c') === 'Lab_Subkon' && el.value) {      // lab dipilih berarti pelaksananya subkon
      var pel = $('[data-c="Pelaksana"]', el.closest('tr')); if (pel && pel.value !== 'Subkon') { pel.value = 'Subkon'; catat(pel); }
    }
    if (Master.angka(D, el.getAttribute('data-c'))) el.value = Master.tampil(D, el.getAttribute('data-c'), Master.urai(el.value)); });
  ctx.on('click', '[data-pil="tab"] button', function () { s.hal = 0; });
  ctx.aksi('hal', function (id) { s.hal = Math.max(0, +id); ctx.muatUlang(); setTimeout(function () { var g = $('.grid-master'); if (g) g.scrollIntoView({ block: 'start' }); }, 30); });
  ctx.aksi('lab', function (id) { LabSubkon.form(ctx, D, id); });
  ctx.aksi('tambah-baris', function () {
    if (t === 'M_Lab_Subkon' && D.kolom.indexOf('Kontak_Json') > -1) return LabSubkon.form(ctx, D, '');
    var o = { _id: '+' + Date.now() }; D.kolom.forEach(function (c) { o[c] = ''; }); if ('Aktif' in o) o.Aktif = 'Y';
    s.baru[t] = [o].concat(s.baru[t] || []); s.cari = ''; ctx.muatUlang();
    setTimeout(function () { var x = $('.baris-baru .sel-grid'); if (x) x.focus(); }, 40);
  });
  ctx.aksi('hapus-baru', function (id) { s.baru[t] = (s.baru[t] || []).filter(function (r) { return r._id !== id; }); ctx.muatUlang(); });
  ctx.aksi('batal-master', function () { delete s.ubah[t]; s.baru[t] = []; ctx.muatUlang(); });
  ctx.aksi('simpan-master', function (_, btn) {
    var rows = Object.keys(s.ubah[t] || {}).map(function (k) { var o = {}; o[D.key] = k; var u = s.ubah[t][k]; Object.keys(u).forEach(function (c) { o[c] = u[c]; }); return o; })
      .concat((s.baru[t] || []).map(function (r) { var o = {}; D.kolom.forEach(function (c) { if (r[c] !== '' || c === D.key) o[c] = r[c]; }); return o; }));
    if (!rows.length) return;
    UI.proses(btn, function () { return T('master.simpan', { tabel: t, rows: rows }, { sesudah: [['master.tabel', { tabel: t }]] }); })
      .then(function (r) { delete s.ubah[t]; s.baru[t] = []; UI.toast(r.pesan, 'ok'); ctx.muatUlang(); }, function (e) { UI.galat(e); });
  });
  ctx.aksi('ekspor', function () {
    var rows = (s.baru[t] || []).concat(Master.saring(s, D).map(function (r) { var v = Master.nilai(s, D, r), o = {}; D.kolom.forEach(function (c) { o[c] = v(c); }); return o; }))
      .map(function (r) { var o = {}; D.kolom.forEach(function (c) { o[c] = LabSubkon.KOLOM[c] ? LabSubkon.teks(c, r[c]).join('; ') : r[c] === undefined ? '' : r[c]; }); return o; });
    Excel.ekspor(rows, t + '_' + tglIso(new Date()), t);
  });
  ctx.on('change', 'input[data-impor]', function (inp) {
    var f = inp.files && inp.files[0]; if (!f) return;
    Excel.baca(f).then(function (json) {
      var cocok = 0, br = 0, lewat = 0;
      json.forEach(function (j) {
        var k = String(j[D.key] === undefined ? '' : j[D.key]).trim(), r = k && asli[k];
        if (r) {
          var semua = s.ubah[t] = s.ubah[t] || {}, u = semua[k] || {}, ada = false;
          D.ubah.forEach(function (c) {
            if (!(c in j) || c === D.key) return;
            var v = Master.angka(D, c) ? (typeof j[c] === 'number' ? j[c] : Master.urai(j[c])) : String(j[c]).trim();
            var awal = r[c] === null || r[c] === undefined ? '' : r[c];
            if (String(v) !== String(awal)) { u[c] = v; ada = true; }
          });
          if (ada) { semua[k] = u; cocok++; } else lewat++;
        } else if (D.tambah) {
          var o = { _id: '+' + Date.now() + '-' + br }; D.kolom.forEach(function (c) { o[c] = c in j && (c === D.key || D.ubah.indexOf(c) > -1) ? (Master.angka(D, c) && typeof j[c] !== 'number' ? Master.urai(j[c]) : j[c]) : ''; });
          if (!D.manual) o[D.key] = '';
          if ('Aktif' in o && !o.Aktif) o.Aktif = 'Y';
          s.baru[t] = (s.baru[t] || []).concat([o]); br++;
        } else lewat++;
      });
      UI.toast('Dibaca ' + json.length + ' baris: ' + cocok + ' berubah, ' + br + ' baru, ' + lewat + ' sama/dilewati. Periksa lalu klik Simpan.', 'ok', 'Impor Excel');
      ctx.muatUlang();
    }, function (e) { UI.galat(e); });
    inp.value = '';
  });
  ctx.aksi('naik-massal', function () { naikMassal(ctx, s, D); });
  ctx.aksi('hapus-reg', function (id, b) { hapusRegulasi(ctx, s, D, id, b); });
  ctx.aksi('tandai-dukung', function (_, b) { tandaiDukung(ctx, b); });
  ctx.aksi('reg-param', function (id) { editorRegParam(ctx, D, id); });
  ctx.aksi('verifikasi', function (id) { verifikasiUsulan(ctx, D, id); });
}

function naikMassal(ctx, s, D) {
  var opsi = ['HPP', 'Harga_Standar'].filter(function (c) { return D.ubah.indexOf(c) > -1; });
  var ids = Master.saring(s, D).map(function (r) { return r.ID_Parameter; }).filter(Boolean);
  var m = UI.modal({ judul: 'Kenaikan massal', sub: ids.length + ' parameter sesuai saringan', isi: '<div class="form">' +
    UI.bidang('Kolom', UI.pilih('kolom', opsi.map(function (c) { return [c, c.replace(/_/g, ' ')]; }), opsi[0])) +
    UI.bidang('Kenaikan (%)', UI.input('persen', '', { tipe: 'number', ph: 'mis. 10, atau -5 untuk penurunan' }), { wajib: true, bantu: 'Hasil dibulatkan ke atas per Rp 500. Parameter yang nilainya masih kosong dilewati.' }) + '</div>',
    tombol: [{ label: 'Batal' }, { label: 'Terapkan', kelas: 'utama', aksi: function (m, b) {
      if (!UI.wajib(m.el, ['persen'])) return;
      var f = UI.dataForm(m.el);
      UI.proses(b, function () { return T('master.naikMassal', { kolom: f.kolom, persen: Number(f.persen), ids: ids }, { sesudah: [['master.tabel', { tabel: D.tabel }]] }); })
        .then(function (r) { m.tutup(); UI.toast(r.pesan, 'ok'); ctx.muatUlang(); }, function (e) { UI.galat(e); });
    } }] });
  return m;
}

/* Hapus regulasi yang belum pernah dipakai; yang sudah dipakai di penawaran hanya bisa dinonaktifkan. */
function hapusRegulasi(ctx, s, D, id, btn) {
  var r = D.rows.filter(function (x) { return x.ID_Regulasi === id; })[0] || {}, nama = r.Nama_Sheet_LHU || r.Judul_Regulasi || id, sesudah = { sesudah: [['master.tabel', { tabel: 'M_Regulasi' }]] };
  var beres = function (h) { delete (s.ubah.M_Regulasi || {})[id]; UI.toast(h.pesan, 'ok'); ctx.muatUlang(); }, salah = function (e) { UI.galat(e); };
  UI.konfirmasi('Hapus regulasi "' + nama + '" beserta daftar parameternya?\nParameter dan harganya di tab Parameter & HPP tidak ikut terhapus. Penghapusan tidak bisa dibatalkan.', { judul: 'Hapus regulasi', bahaya: true, label: 'Hapus' }).then(function (ya) {
    if (!ya) return;
    UI.proses(btn, function () { return T('master.hapusRegulasi', { id: id }, sesudah); }).then(function (h) {
      if (!h.dipakai) return beres(h);
      if (String(r.Aktif).toUpperCase() === 'N') { UI.toast('Regulasi ini dipakai di ' + h.dipakai + ' penawaran, jadi tidak bisa dihapus. Statusnya sudah nonaktif.', 'peringatan'); return; }
      UI.konfirmasi('Regulasi "' + nama + '" sudah dipakai di ' + h.dipakai + ' penawaran, jadi tidak bisa dihapus.\nNonaktifkan saja? Regulasi tidak lagi muncul di pilihan penawaran, dan bisa diaktifkan lagi lewat kolom Aktif.', { judul: 'Regulasi sudah dipakai', label: 'Nonaktifkan' }).then(function (ya2) {
        if (ya2) UI.proses(null, function () { return T('master.simpan', { tabel: 'M_Regulasi', rows: [{ ID_Regulasi: id, Aktif: 'N' }] }, sesudah); }).then(function () { beres({ pesan: 'Regulasi "' + nama + '" dinonaktifkan.' }); }, salah);
      });
    }, salah);
  });
}

/* Tandai parameter pendukung emisi cerobong: centang per regulasi atau per parameter, lalu terapkan sekali. */
function tandaiDukung(ctx, btn) {
  UI.proses(btn, function () { return T('master.tandaiDukung', {}); }).then(function (r) {
    if (!r.n) { UI.toast(r.pesan, 'ok'); return; }
    var bisa = !!r.regulasi[0].ids;                                         // server sebelum f5l hanya bisa menandai semua
    var cek = function (atribut, teks) { return '<label style="display:inline-flex;gap:6px;align-items:center;margin:0 14px 4px 0;cursor:pointer"><input type="checkbox" checked ' + atribut + '>' + teks + '</label>'; };
    var m = UI.modal({ judul: 'Tandai parameter pendukung emisi', sub: r.n + ' parameter di ' + r.regulasi.length + ' regulasi', lebar: true,
      isi: '<p class="kecil redup" style="margin-top:0">Parameter ini tidak punya baku mutu di regulasinya. Setelah ditandai, harganya Rp 0 di penawaran dan namanya tidak ditulis di surat, tetapi tetap tercantum di lingkup teknis untuk lab dan sampling.' + (bisa ? ' Hapus centang yang tidak ingin ditandai.' : '') + '</p>' +
        (bisa ? '<div class="baris" style="margin-bottom:8px"><button type="button" class="btn kecil" data-dk-semua="1">Centang semua</button><button type="button" class="btn kecil" data-dk-semua="0">Kosongkan semua</button></div>' : '') +
        r.regulasi.map(function (g, i) {
          if (!bisa) return '<div class="kartu isi kecil" style="margin-bottom:8px"><b>' + esc(g.nama) + '</b><div class="redup">' + esc(g.param.join(', ')) + '</div></div>';
          return '<div class="kartu isi kecil" style="margin-bottom:8px">' + cek('data-dk-reg="' + i + '"', '<b>' + esc(g.nama) + '</b>') + '<div style="padding-left:22px">' +
            g.param.map(function (n, j) { return cek('data-dk="' + i + '" value="' + esc(g.ids[j]) + '"', esc(n)); }).join('') + '</div></div>';
        }).join(''),
      tombol: [{ label: 'Batal' }, { label: ikon('cek') + ' <span data-dk-n>Tandai semua</span>', kelas: 'utama', aksi: function (m, b) {
        var kirim = { terapkan: true };
        if (bisa) {
          kirim.pilih = {};
          $$('[data-dk]:checked', m.el).forEach(function (c) { var id = r.regulasi[+c.getAttribute('data-dk')].id; (kirim.pilih[id] = kirim.pilih[id] || []).push(c.value); });
          if (!Object.keys(kirim.pilih).length) { UI.toast('Centang minimal satu parameter.', 'peringatan'); return; }
        }
        UI.proses(b, function () { return T('master.tandaiDukung', kirim, { sesudah: [['master.tabel', { tabel: 'M_Regulasi' }]] }); })
          .then(function (h) { m.tutup(); UI.toast(h.pesan, 'ok'); ctx.muatUlang(); }, function (e) { UI.galat(e); });
      } }] });
    if (!bisa) return;
    var segar = function () {
      r.regulasi.forEach(function (g, i) { var n = $$('[data-dk="' + i + '"]:checked', m.el).length, c = $('[data-dk-reg="' + i + '"]', m.el); c.checked = n > 0; c.indeterminate = n > 0 && n < g.ids.length; });
      $('[data-dk-n]', m.el).textContent = 'Tandai ' + $$('[data-dk]:checked', m.el).length + ' parameter';
    };
    m.el.addEventListener('change', function (e) { var i = e.target.getAttribute('data-dk-reg'); if (i !== null) $$('[data-dk="' + i + '"]', m.el).forEach(function (c) { c.checked = e.target.checked; }); segar(); });
    m.el.addEventListener('click', function (e) { var t = e.target.closest('[data-dk-semua]'); if (!t) return; $$('[data-dk]', m.el).forEach(function (c) { c.checked = t.getAttribute('data-dk-semua') === '1'; }); segar(); });
    segar();
  }, function (e) { UI.galat(e); });
}

/* keputusan Manajer Teknis untuk pertek yang diisi sales. Perubahan parameter disimpan dulu lewat tombol Simpan. */
function tombolPertek(ctx, reg) {
  if (reg.Status_Pertek !== 'Menunggu' && reg.Status_Pertek !== 'Perbaiki') return [];
  var kirim = function (isi, b, m, m2) { UI.proses(b, function () { return T('master.pertekPutus', Object.assign({ id: reg.ID_Regulasi }, isi), { sesudah: [['master.tabel', { tabel: 'M_Regulasi' }]] }); }).then(function (r) { if (m2) m2.tutup(); m.tutup(); UI.toast(r.pesan, 'ok'); ctx.muatUlang(); }, function (e) { UI.galat(e, m2 && m2.el); }); };
  return [{ label: 'Minta perbaikan', aksi: function (m) {
    UI.modal({ judul: 'Minta perbaikan pertek', sub: reg.Nama_Sheet_LHU, isi: '<div class="form">' + UI.bidang('Yang perlu diperbaiki', UI.area('catatan', '', { baris: 3 }), { wajib: true, penuh: true }) + '</div>',
      tombol: [{ label: 'Batal' }, { label: 'Kirim catatan', kelas: 'utama', aksi: function (m2, b) { if (UI.wajib(m2.el, ['catatan'])) kirim({ setuju: false, catatan: UI.dataForm(m2.el).catatan }, b, m, m2); } }] });
  } }, { label: 'Cocok dengan dokumen', aksi: function (m, b) { kirim({ setuju: true }, b, m); } }];
}
function editorRegParam(ctx, D, regId) {
  var reg = D.rows.filter(function (r) { return r.ID_Regulasi === regId; })[0] || {}, boleh = !!(D.hak || {}).teknis, rows = null;
  var m = UI.modal({ judul: 'Parameter regulasi', sub: reg.Nama_Sheet_LHU || regId, lebar: true, isi: '<div data-rpe>' + Kerangka.tabel() + '</div>',
    tombol: boleh ? [{ label: 'Tutup' }].concat(tombolPertek(ctx, reg)).concat([{ label: ikon('cek') + ' Simpan', kelas: 'utama', id: 'simpan', aksi: function (m, b) {
      if (!rows) return;
      UI.proses(b, function () { return T('master.simpanRegParam', { id: regId, rows: rows }, { sesudah: [['master.tabel', { tabel: 'M_Regulasi' }]] }); })
        .then(function (r) { m.tutup(); UI.toast(r.pesan, 'ok'); ctx.muatUlang(); }, function (e) { UI.galat(e); });
    } }]) : [{ label: 'Tutup' }] });
  var wadah = $('[data-rpe]', m.el), ptk = (D.pertek || {})[regId];
  var gambar = function () {
    wadah.innerHTML = '<p class="redup kecil" style="margin:0 0 8px">' + esc(reg.Judul_Regulasi || '') + (ptk ? '<br>Diisi ' + esc(ptk.oleh || '-') + (reg.Status_Pertek ? ' · status: ' + esc(reg.Status_Pertek) : '') + (ptk.link ? ' · <a href="' + esc(ptk.link) + '" target="_blank" rel="noopener">Buka dokumen pertek</a>' : ' · tanpa dokumen') : '') + '</p>' +
      '<div class="wadah-tabel"><table class="tb ed-tb"><thead><tr><th>#</th><th>Parameter</th><th>Satuan</th><th>Waktu</th><th>Baku mutu</th><th>Wajib</th>' + (boleh ? '<th></th>' : '') + '</tr></thead><tbody>' +
      (rows.length ? rows.map(function (r, i) {
        var dis = boleh ? '' : ' disabled';
        return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.Nama_Parameter) + '</td><td>' + esc(r.Satuan) + '</td>' +
          '<td><input class="in" data-i="' + i + '" data-f="Waktu_Pengukuran" value="' + esc(r.Waktu_Pengukuran) + '"' + dis + '></td>' +
          '<td><input class="in" data-i="' + i + '" data-f="Baku_Mutu" value="' + esc(r.Baku_Mutu) + '"' + dis + '></td>' +
          '<td><select class="in" data-i="' + i + '" data-f="Wajib"' + dis + '>' + UI.pilihan([['Y', 'Wajib'], ['Pendukung', 'Pendukung (tanpa harga)'], ['Opsional', 'Opsional']], ['Y', 'Pendukung'].indexOf(r.Wajib) > -1 ? r.Wajib : 'Opsional') + '</select></td>' +
          (boleh ? '<td style="white-space:nowrap">' + (i ? '<button class="btn mini" data-naik="' + i + '" aria-label="Naikkan">' + ikon('naik') + '</button> ' : '') + '<button class="btn mini" data-hapus="' + i + '" aria-label="Hapus">' + ikon('hapus') + '</button></td>' : '') + '</tr>';
      }).join('') : '<tr><td colspan="7">' + UI.kosong('Belum ada parameter.') + '</td></tr>') + '</tbody></table></div>' +
      (boleh ? '<div class="form" style="margin-top:12px"><div class="penuh"><label>Tambah parameter (ketik nama, pilih dari master)</label><input class="in" data-tambah placeholder="mis. TSS, BOD, Kebisingan…"></div></div>' : '');
    if (boleh) UI.saran($('[data-tambah]', wadah), {
      daftar: function () { return Q('master.tabel', { tabel: 'M_Parameter' }).then(function (d) { return d.rows.filter(function (p) { return p.Aktif !== 'N'; }).map(function (p) { return { n: p.Nama_Parameter, sub: [p.Satuan, p.Metode_Analisis].filter(Boolean).join(' · '), p: p }; }); }); },
      pilih: function (it) {
        if (rows.some(function (r) { return r.ID_Parameter === it.p.ID_Parameter; })) { UI.toast('Parameter itu sudah ada di regulasi ini.', 'galat'); return; }
        rows.push({ ID_Parameter: it.p.ID_Parameter, Nama_Parameter: it.p.Nama_Parameter, Satuan: it.p.Satuan || '', Waktu_Pengukuran: '', Baku_Mutu: '', Wajib: 'Y' }); gambar();
        setTimeout(function () { var x = $('[data-tambah]', wadah); if (x) x.focus(); }, 20);
      }
    });
  };
  wadah.addEventListener('change', function (e) { var x = e.target; if (x.hasAttribute('data-i')) rows[+x.getAttribute('data-i')][x.getAttribute('data-f')] = x.value; });
  wadah.addEventListener('click', function (e) {
    var b = e.target.closest('[data-naik],[data-hapus]'); if (!b) return;
    if (b.hasAttribute('data-hapus')) rows.splice(+b.getAttribute('data-hapus'), 1);
    else { var i = +b.getAttribute('data-naik'), x = rows[i - 1]; rows[i - 1] = rows[i]; rows[i] = x; }
    gambar();
  });
  Q('master.regParam', { id: regId }).then(function (r) { rows = r.map(function (x) { return Object.assign({}, x); }); gambar(); }, function (e) { wadah.innerHTML = UI.kosong(e.message); });
}

function verifikasiUsulan(ctx, D, id) {
  var u = D.rows.filter(function (r) { return r.ID === id; })[0]; if (!u) return;
  var info = '<div class="kartu isi kecil" style="margin-bottom:12px"><b>Diusulkan ' + esc(u.Pengusul || '-') + '</b> · ' + esc(String(u.Tanggal || '').slice(0, 10)) +
    (u.Regulasi_Terkait ? '<br>Regulasi: ' + esc(u.Regulasi_Terkait) : '') + (u.Alasan ? '<br>Alasan: ' + esc(u.Alasan) : '') + '</div>';
  UI.modal({ judul: 'Verifikasi usulan parameter', sub: u.Nama_Parameter, isi: info + '<div class="form">' +
    UI.bidang('Keputusan', UI.pilih('status', [['Disetujui', 'Disetujui (aktifkan di master)'], ['Ditolak', 'Ditolak']], 'Disetujui')) +
    UI.bidang('Nama parameter (baku)', UI.input('Nama_Parameter', u.Nama_Parameter), { wajib: true }) +
    UI.bidang('Satuan', UI.input('Satuan', u.Satuan)) + UI.bidang('Metode analisis', UI.input('Metode_Analisis', u.Metode)) +
    UI.bidang('Pelaksana', UI.pilih('Pelaksana', ['Internal', 'Subkon'], 'Internal')) + UI.bidang('Lab subkon (jika subkon)', D.lab ? UI.pilih('Lab_Subkon', [['', '(kosong)']].concat(D.lab), '') : UI.input('Lab_Subkon', '')) +
    UI.bidang('Terakreditasi', UI.pilih('Terakreditasi', ['N', 'Y'], 'N')) + UI.bidang('HPP per sampel (Rp)', UI.input('HPP', '', { attr: ' inputmode="numeric"' })) +
    UI.bidang('Catatan teknis', UI.area('catatan', '', { baris: 2 }), { penuh: true }) + '</div>',
    tombol: [{ label: 'Batal' }, { label: 'Simpan keputusan', kelas: 'utama', aksi: function (m, b) {
      var f = UI.dataForm(m.el);
      if (f.status === 'Disetujui' && !UI.wajib(m.el, ['Nama_Parameter'])) return;
      if (f.status === 'Ditolak' && !f.catatan) { UI.tandaiSalah(m.el, { catatan: 'Tulis alasan penolakan.' }); return; }
      var hpp = Master.urai(f.HPP);
      UI.proses(b, function () {
        return T('master.verifikasi', { id: id, status: f.status, catatan: f.catatan, param: { Nama_Parameter: f.Nama_Parameter, Satuan: f.Satuan, Metode_Analisis: f.Metode_Analisis, Pelaksana: f.Pelaksana, Lab_Subkon: f.Lab_Subkon, Terakreditasi: f.Terakreditasi, HPP: hpp } },
          { sesudah: [['master.tabel', { tabel: 'Usulan_Parameter' }]] });
      }).then(function (r) { m.tutup(); UI.toast(r.pesan, 'ok'); ctx.muatUlang(); }, function (e) { UI.galat(e); });
    } }] });
}

window.addEventListener('beforeunload', function (e) { var s = HST.master; if (s && (Object.keys(s.ubah || {}).some(function (t) { return Object.keys(s.ubah[t]).length; }) || Object.keys(s.baru || {}).some(function (t) { return (s.baru[t] || []).length; }))) { e.preventDefault(); e.returnValue = ''; } });
