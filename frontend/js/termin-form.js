/* DAFTAR TERMIN: satu komponen untuk penawaran, Deal, dan Tahap 5 Finance. Aturan hitungnya di termin.js (sama dengan backend). */
var ST_TERMIN = [['Belum', 'Belum ditagih'], ['Terkirim', 'Invoice terkirim'], ['Lunas', 'Lunas']];
/**
 * o: { rows, kunci:{id:{st,n}} baris yang sudah ditagih, total:fn nilai total, baca, kira, alasan (minta alasan bila berubah), ubah:fn,
 *      bayar: { t:{…} } → menampilkan isian penagihan, siap:[id], berkas:fn(baris, tagihan, slot) → html, resi & bukti: tampilkan isian ekspedisi & pembayaran }
 */
function TerminForm(wadah, o) {
  var awal = JSON.parse(JSON.stringify(o.rows)), rows = JSON.parse(JSON.stringify(o.rows)), kunci = o.kunci || {}, tagih = o.bayar ? JSON.parse(JSON.stringify(o.bayar.t || {})) : null, F = {};
  var terkunci = function (r) { var k = kunci[r.id]; return !!(k && k.st && k.st !== 'Belum'); }, adaKunci = function () { return rows.some(terkunci); };
  var pasti = function (id) { return tagih[id] = tagih[id] || { st: 'Belum' }; };
  F.rows = function () { return rows; };
  F.berubah = function () { return !samaTermin_(awal, rows); };
  F.salah = function () { return cekSusunanTermin_(rows, o.total ? o.total() : 0, { t: kunci }); };
  F.alasan = function () { var a = $('[name=terminAlasan]', wadah); return a ? a.value.trim() : ''; };
  F.bayar = function () { var h = {}; rows.forEach(function (r) { var b = tagih[r.id] || {}; h[r.id] = { st: b.st || 'Belum', no: b.no || '', tgl: b.tgl || '', jt: b.jt || '' }; if (o.resi) h[r.id].ek = b.ek || ''; if (o.bukti) h[r.id].tb = b.tb || ''; }); return h; };
  F.isi = function (baru) { rows = JSON.parse(JSON.stringify(baru)); gambar(); };
  F.segar = function () { angkaSaja(); };
  /* Pesan bila belum bisa disimpan ('' bila siap); isian yang kurang ikut ditandai. */
  F.periksa = function () {
    if (!F.berubah()) return '';
    var s = F.salah(); if (s) return s;
    if (o.alasan && !F.alasan()) { UI.tandaiSalah(wadah, { terminAlasan: 'Wajib diisi bila termin berubah.' }); return 'Tulis alasan perubahan termin.'; }
    return '';
  };
  function pilihan(k, daftar, v, mati) { return '<select class="in" data-tm="' + k + '"' + (mati ? ' disabled' : '') + '>' + UI.pilihan(daftar, v) + '</select>'; }
  function kotak(label, isi, kelas) { return '<div class="' + (kelas || '') + '"><label>' + label + '</label>' + isi + '</div>'; }
  function wadahBerkas(r, b, slot, kelas) { return '<div class="tm-berkas' + kelas + '" data-tm-berkas="' + r.id + ':' + slot + '">' + (o.berkas ? o.berkas(r, b, slot) : '') + '</div>'; }
  function barisHtml(r, i) {
    var m = o.baca || terkunci(r), d = m ? ' disabled' : '', b = tagih && (tagih[r.id] || {}), siap = (o.siap || []).indexOf(r.id) > -1 && (!b || !b.st || b.st === 'Belum');
    var nilai = r.jenis === 'S' ? '<input class="in" value="Otomatis" disabled>' : r.jenis === 'R' ? '<input class="in" data-tm="nilai" inputmode="numeric" value="' + (r.nilai ? Math.round(r.nilai).toLocaleString('id-ID') : '') + '" placeholder="0"' + d + '>'
      : '<input class="in" data-tm="nilai" type="number" step="any" min="0" max="100" value="' + esc(r.nilai || '') + '" placeholder="0"' + d + '>';
    return '<div class="tm-baris' + (m && !o.baca ? ' terkunci' : '') + '" data-tm-i="' + i + '"><div class="tm-isi">' +
      kotak('Nama termin', '<input class="in" data-tm="nama" maxlength="60" value="' + esc(r.nama) + '"' + d + '>', 'tm-nama') +
      kotak('Nilai', '<div class="tm-nilai">' + nilai + pilihan('jenis', [['P', '%'], ['R', 'Rp'], ['S', 'Sisanya']], r.jenis, m) + '</div>', 'tm-angka') +
      kotak('Waktu tagih', pilihan('waktu', TERMIN_WAKTU, r.waktu, m), 'tm-waktu') +
      (r.waktu === 'TANGGAL' ? kotak('Tanggal tagih', '<input class="in" type="date" data-tm="tgl" value="' + esc(r.tgl || '') + '"' + d + '>') : '') +
      kotak('Tempo (hari)', '<input class="in" type="number" min="0" data-tm="tempo" value="' + esc(r.tempo || '') + '" placeholder="-"' + d + '>', 'tm-tempo') +
      '<div class="tm-ujung"><b data-tm-rp></b>' + (siap ? '<span class="lencana hijau">Siap ditagih</span>' : m && !o.baca ? '<span class="lencana" title="Termin yang sudah ditagih tidak bisa diubah">' + ikon('kunci') + ' ' + esc((kunci[r.id] || {}).st) + '</span>' : '') +
      (m || rows.length < 2 ? '' : '<button type="button" class="btn kecil merah" data-tm-hapus title="Hapus termin" aria-label="Hapus termin">' + ikon('hapus') + '</button>') + '</div></div>' +
      (tagih ? '<div class="tm-tagih">' + kotak('Status', pilihan('b.st', ST_TERMIN, b.st || 'Belum', o.baca)) + kotak('Nomor invoice', '<input class="in" data-tm="b.no" value="' + esc(b.no || '') + '"' + (o.baca ? ' disabled' : '') + '>') +
        kotak('Tanggal tagih', '<input class="in" type="date" data-tm="b.tgl" value="' + esc(b.tgl || '') + '"' + (o.baca ? ' disabled' : '') + '>' + (b.st === 'Lunas' && !b.tgl && !o.baca ? '<div class="bantu">Isi sesuai tanggal invoice.</div>' : '')) +
        kotak('Jatuh tempo', '<input class="in" type="date" data-tm="b.jt" value="' + esc(b.jt || '') + '"' + (o.baca ? ' disabled' : '') + '>') +
        wadahBerkas(r, b, 'JOB_INVOICE', '') +
        (o.resi ? kotak('Kurir &amp; no. resi', '<input class="in" data-tm="b.ek" maxlength="80" value="' + esc(b.ek || '') + '" placeholder="Mis. JNE 0123456789"' + (o.baca ? ' disabled' : '') + '>', 'tm-kurir') + wadahBerkas(r, b, 'JOB_RESI', ' tm-resi') : '') +
        (o.bukti && (b.st === 'Lunas' || b.ub || b.rb) ? kotak('Tanggal bayar', '<input class="in" type="date" data-tm="b.tb" value="' + esc(b.tb || '') + '"' + (o.baca || b.st !== 'Lunas' ? ' disabled' : '') + '>', 'tm-kurir') + wadahBerkas(r, b, 'JOB_BAYAR', ' tm-resi') : '') + '</div>' : '') + '</div>';
  }
  function gambar() {
    var simpanFile = {}, alasan = F.alasan();                       // file yang sudah dipilih tidak hilang saat baris digambar ulang
    $$('[data-tm-berkas]', wadah).forEach(function (x) { var f = $('input[type=file]', x); if (f && f.files.length) simpanFile[x.getAttribute('data-tm-berkas')] = f.closest('[data-unggah]') || f; });
    wadah.innerHTML = (o.kira ? '<div class="bantu tm-kira">Termin lama hanya berupa tulisan' + (o.teksLama ? ' <b>"' + esc(o.teksLama) + '"</b>' : '') + '. Susunan di bawah adalah perkiraan, mohon diperiksa.</div>' : '') +
      (o.baca || adaKunci() ? '' : '<div class="tm-cepat"><select class="in" data-tm-cepat aria-label="Isi cepat termin"><option value="">Isi cepat dari pilihan umum…</option>' + TERMIN_CEPAT.map(function (c, i) { return '<option value="' + i + '">' + esc(c.label) + '</option>'; }).join('') + '</select></div>') +
      rows.map(barisHtml).join('') +
      '<div class="tm-kaki">' + (o.baca ? '' : '<button type="button" class="btn kecil" data-tm-tambah>' + ikon('plus') + ' Tambah termin</button>') + '<span data-tm-jumlah></span></div>' +
      (o.alasan && !o.baca ? '<div class="tm-alasan tersembunyi"><label class="wajib">Alasan perubahan termin</label><input class="in" name="terminAlasan" value="' + esc(alasan) + '" placeholder="Mis. klien minta DP lebih kecil"></div>' : '') +
      (o.log && o.log.length ? '<details class="tm-log"><summary>Riwayat perubahan termin (' + o.log.length + ')</summary>' + o.log.map(function (l) { return '<div><b>' + esc(l.o) + '</b> · ' + tglId(l.t, true) + '<br>' + esc(l.k) + (l.a ? '<br><span class="redup">Alasan: ' + esc(l.a) + '</span>' : '') + '</div>'; }).join('') + '</details>' : '');
    Object.keys(simpanFile).forEach(function (id) { var x = $('[data-tm-berkas="' + id + '"] input[type=file]', wadah); if (x) (x.closest('[data-unggah]') || x).replaceWith(simpanFile[id]); });
    angkaSaja();
  }
  function angkaSaja() {
    var total = o.total ? o.total() : 0, h = nominalTermin_(rows, total, { t: kunci }), salah = F.salah();
    $$('[data-tm-rp]', wadah).forEach(function (x, i) { x.textContent = total ? rp(h.n[i]) : ''; });
    var persen = rows.reduce(function (s, r) { return s + (r.jenis === 'P' ? bilTermin_(r.nilai) : 0); }, 0), semuaP = rows.every(function (r) { return r.jenis === 'P'; });
    var ganti = F.berubah(), selisih = !salah && total && Math.abs(h.selisih) > 100;
    $('[data-tm-jumlah]', wadah).innerHTML = salah && (ganti || !o.alasan) ? '<span class="tm-salah">' + esc(salah) + '</span>'
      : selisih ? '<span class="tm-salah">Selisih ' + rp(Math.abs(h.selisih)) + ' dengan nilai total QL (nilai QL berubah setelah termin ditagih).</span>'
        : '<span class="tm-pas">' + ikon('cek') + ' ' + (semuaP ? 'Jumlah ' + persenTermin_(persen) : 'Jumlah sudah pas') + (total ? ' · ' + rp(total) : '') + '</span>';
    var a = $('.tm-alasan', wadah); if (a) a.classList.toggle('tersembunyi', !ganti);
  }
  function lapor() { if (o.ubah) o.ubah(rows, F); }
  wadah.classList.add('tm');
  wadah.addEventListener('input', function (e) {
    var k = e.target.getAttribute('data-tm'), w = e.target.closest('[data-tm-i]'); if (!k || !w || e.target.tagName === 'SELECT') return;
    e.stopPropagation();
    var r = rows[+w.getAttribute('data-tm-i')], v = e.target.value;
    if (k.indexOf('b.') === 0) { pasti(r.id)[k.slice(2)] = v; return; }
    if (k === 'nilai' && r.jenis === 'R') { v = angka(v); e.target.value = v ? v.toLocaleString('id-ID') : ''; }
    r[k] = k === 'nilai' ? +v || 0 : k === 'tempo' ? (+v > 0 ? Math.round(+v) : '') : v;
    angkaSaja(); lapor();
  });
  wadah.addEventListener('change', function (e) {
    if (e.target.hasAttribute('data-tm-cepat')) { if (e.target.value === '') return; rows = barisCepat_(TERMIN_CEPAT[+e.target.value]); gambar(); return lapor(); }
    var k = e.target.getAttribute('data-tm'), w = e.target.closest('[data-tm-i]'); if (!k || !w || e.target.tagName !== 'SELECT') return;
    e.stopPropagation();
    var r = rows[+w.getAttribute('data-tm-i')], v = e.target.value;
    if (k === 'b.st') {
      var b = pasti(r.id); b.st = v;
      if (v === 'Terkirim' && !b.tgl) b.tgl = isoHari();            // langsung Lunas: tanggal invoice tidak ditebak
      if (v === 'Lunas' && !b.tb) b.tb = isoHari();
      if (v === 'Terkirim' && !b.jt && r.tempo) b.jt = tambahHari(r.tempo, b.tgl);
      return gambar();
    }
    if (k === 'jenis') {                                             // nilai dikonversi agar tidak perlu mengetik ulang
      var total = o.total ? o.total() : 0, n = nominalTermin_(rows, total, { t: kunci }).n[+w.getAttribute('data-tm-i')];
      r.nilai = v === 'S' ? 0 : v === 'R' ? Math.round(n) : total ? Math.round(n / total * 10000) / 100 : 0;
    }
    if (k === 'waktu' && v !== 'TANGGAL') r.tgl = '';
    r[k] = v; gambar(); lapor();
  });
  wadah.addEventListener('click', function (e) {
    var h = e.target.closest('[data-tm-hapus],[data-tm-tambah]'); if (!h) return;
    e.preventDefault();
    if (h.hasAttribute('data-tm-hapus')) rows.splice(+h.closest('[data-tm-i]').getAttribute('data-tm-i'), 1);
    else {
      var maks = rows.concat(awal).reduce(function (m, r) { return Math.max(m, +String(r.id).slice(1) || 0); }, 0), sisa = 100 - rows.reduce(function (s, r) { return s + (r.jenis === 'P' ? bilTermin_(r.nilai) : 0); }, 0);
      rows.push({ id: 't' + (maks + 1), nama: 'Termin ' + (rows.length + 1), jenis: 'P', nilai: rows.every(function (r) { return r.jenis === 'P'; }) && sisa > 0 ? Math.round(sisa * 100) / 100 : 0, waktu: 'SETELAH_LHU', tgl: '', tempo: '' });
    }
    gambar(); lapor();
  });
  gambar();
  return F;
}
