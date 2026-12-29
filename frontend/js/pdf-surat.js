/**
 * SURAT PENAWARAN (PDF) — fungsi murni (tanpa API Google) yang menyusun berkas PDF langsung, mengikuti format Word 2026:
 * kop surat sepenuh halaman di SETIAP halaman, tabel harga setelah kalimat pembuka, ketentuan, lalu tanda tangan.
 * Berkas ini SAMA PERSIS dengan frontend/js/pdf-surat.js (disalin oleh tools/salin-hitung.sh), jadi pratinjau = PDF arsip.
 *
 * pdfSurat_(q, c, st, gbr) → isi PDF sebagai string biner (satu karakter = satu byte)
 *   q, c, st : sama dengan dokPenawaran_ di 24_DokPenawaran.gs
 *   gbr      : { kop: string biner JPEG, ttd: string biner JPEG, catatanTtd: teks bila belum bertanda tangan }
 */
var PDF_LEBAR = {
  F1: '250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541,350,500,350,333,500,444,1000,500,500,333,1000,556,333,889,350,611,350,350,333,333,444,444,350,500,1000,333,980,389,333,722,350,444,722,250,333,500,500,500,500,200,500,333,760,276,500,564,333,760,333,400,564,300,300,333,500,453,250,333,300,310,500,750,750,750,444,722,722,722,722,722,722,889,667,611,611,611,611,333,333,333,333,722,722,722,722,722,722,722,564,722,722,722,722,722,722,556,500,444,444,444,444,444,444,667,444,444,444,444,444,278,278,278,278,500,500,500,500,500,500,500,564,500,500,500,500,500,500,500,500',
  F2: '250,333,555,500,500,1000,833,278,333,333,500,570,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,570,570,570,500,930,722,667,722,722,667,611,778,778,389,500,778,667,944,722,778,611,778,722,556,667,722,722,1000,722,722,667,333,278,333,581,500,333,500,556,444,556,444,333,500,556,278,333,556,278,833,556,500,556,556,444,389,333,556,500,722,500,500,444,394,220,394,520,350,500,350,333,500,500,1000,500,500,333,1000,556,333,1000,350,667,350,350,333,333,500,500,350,500,1000,333,1000,389,333,722,350,444,722,250,333,500,500,500,500,220,500,333,747,300,500,570,333,747,333,400,570,300,300,333,556,540,250,333,300,330,500,750,750,750,500,722,722,722,722,722,722,1000,722,667,667,667,667,389,389,389,389,722,722,778,778,778,778,778,570,778,722,722,722,722,722,611,556,500,500,500,500,500,500,722,444,444,444,444,444,278,278,278,278,500,556,500,500,500,500,500,570,500,556,556,556,556,500,556,500',
  F3: '250,333,420,500,500,833,778,214,333,333,500,675,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,675,675,675,500,920,611,611,667,722,611,611,722,722,333,444,667,556,833,667,722,611,722,611,500,556,722,611,833,611,556,556,389,278,389,422,500,333,500,500,444,500,444,278,500,500,278,278,444,278,722,500,500,500,500,389,389,278,500,444,667,444,444,389,400,275,400,541,350,500,350,333,500,556,889,500,500,333,1000,500,333,944,350,556,350,350,333,333,556,556,350,500,889,333,980,389,333,667,350,389,556,250,389,500,500,500,500,275,500,333,760,276,500,675,333,760,333,400,675,300,300,333,500,523,250,333,300,310,500,750,750,750,500,611,611,611,611,611,611,889,667,611,611,611,611,333,333,333,333,722,667,722,722,722,722,722,675,722,722,722,722,722,556,611,500,500,500,500,500,500,500,667,444,444,444,444,444,278,278,278,278,500,500,500,500,500,500,500,675,500,500,500,500,500,444,500,444'
};
/** Huruf di luar Latin-1 yang tersedia di huruf standar PDF (WinAnsi). */
var PDF_WIN = { 0x20AC: 128, 0x201A: 130, 0x201E: 132, 0x2026: 133, 0x2030: 137, 0x2018: 145, 0x2019: 146, 0x201C: 147, 0x201D: 148, 0x2022: 149, 0x2013: 150, 0x2014: 151, 0x2122: 153 };
var PDF_GANTI = { 0x2264: '<=', 0x2265: '>=', 0x2212: '-', 0x2010: '-', 0x2011: '-', 0x03BC: '\xB5', 0x03B1: 'alfa', 0x03B2: 'beta', 0x03B3: 'gamma', 0x03A9: 'Ohm', 0x2126: 'Ohm', 0x2192: '->', 0x2032: "'", 0x2033: '"', 0x2003: ' ', 0x2002: ' ', 0x2009: ' ', 0x202F: ' ', 0x00A0: ' ', 0x200B: '', 0xFEFF: '', 0x0009: ' ', 0x208A: '+', 0x208B: '-', 0x207A: '+', 0x207B: '-', 0x2248: '~' };

/** Teks bebas → teks WinAnsi (tiap karakter 0–255). Angka kecil seperti SO₂ ditulis SO2. */
function pdfTeks_(s) {
  s = String(s === undefined || s === null ? '' : s); var o = '';
  for (var i = 0; i < s.length; i++) {
    var k = s.charCodeAt(i);
    if (PDF_GANTI.hasOwnProperty(k)) o += PDF_GANTI[k];
    else if (PDF_WIN[k]) o += String.fromCharCode(PDF_WIN[k]);
    else if (k >= 0x2080 && k <= 0x2089) o += String(k - 0x2080);
    else if (k === 0x2070 || (k >= 0x2074 && k <= 0x2079)) o += String(k - 0x2070);
    else if (k === 10 || (k >= 32 && k < 127) || (k >= 161 && k < 256)) o += s.charAt(i);
    else if (k > 255) o += '?';
  }
  return o;
}
function pdfLebar_(s, f, uk) {
  var w = PDF_LEBAR[f]; if (typeof w === 'string') w = PDF_LEBAR[f] = w.split(',').map(Number);
  for (var i = 0, n = 0; i < s.length; i++) n += w[s.charCodeAt(i) - 32] || 0;
  return n * uk / 1000;
}
/** Pecah menjadi baris selebar maks. Baris terakhir tiap paragraf ditandai akhir (tidak diratakan kanan-kiri). */
function pdfBungkus_(s, f, uk, maks) {
  var out = [];
  pdfTeks_(s).split('\n').forEach(function (par) {
    var baris = '';
    par.split(' ').forEach(function (kata) {
      if (!kata) return;
      if (baris && pdfLebar_(baris + ' ' + kata, f, uk) <= maks) { baris += ' ' + kata; return; }
      if (baris) { out.push({ t: baris }); baris = ''; }
      while (pdfLebar_(kata, f, uk) > maks && kata.length > 1) {                     // kata lebih panjang dari kolom: potong
        var n = kata.length; while (n > 1 && pdfLebar_(kata.slice(0, n), f, uk) > maks) n--;
        out.push({ t: kata.slice(0, n) }); kata = kata.slice(n);
      }
      baris = kata;
    });
    out.push({ t: baris, akhir: true });
  });
  return out;
}
function pdfAngka_(n) { return String(Math.round(n * 100) / 100); }
function pdfKutip_(s) {
  return s.replace(/[\\()]/g, '\\$&').replace(/[^\x20-\x7e]/g, function (c) { return '\\' + ('00' + c.charCodeAt(0).toString(8)).slice(-3); });
}
/** Lebar, tinggi, dan jumlah warna JPEG; null bila bukan JPEG yang bisa ditanam. */
function pdfJpeg_(b) {
  if (!b || b.charCodeAt(0) !== 0xFF || b.charCodeAt(1) !== 0xD8) return null;
  for (var i = 2; i + 9 < b.length;) {
    if (b.charCodeAt(i) !== 0xFF) { i++; continue; }
    var m = b.charCodeAt(i + 1);
    if (m === 0xFF) { i++; continue; }
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
      var n = b.charCodeAt(i + 9); if (n !== 3 && n !== 1) return null;
      return { t: b.charCodeAt(i + 5) * 256 + b.charCodeAt(i + 6), l: b.charCodeAt(i + 7) * 256 + b.charCodeAt(i + 8), n: n };
    }
    if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
    i += 2 + b.charCodeAt(i + 2) * 256 + b.charCodeAt(i + 3);
  }
  return null;
}

/** Kertas A4: y dihitung dari ATAS halaman; pena mengurus pindah halaman. */
function pdfKertas_(adaKop) {
  var K = { W: 595.28, H: 841.89, kiri: 56.7, kanan: 538.58, atas: adaKop ? 104 : 56.7, bawah: 757, hal: [], y: 0 };
  K.lebar = K.kanan - K.kiri;
  K.baru = function () { K.hal.push([]); K.y = K.atas; };
  K.muat = function (t) { return K.y + t <= K.bawah; };
  K.perlu = function (t) { if (!K.muat(t)) { K.baru(); return true; } return false; };
  K.op = function (s) { K.hal[K.hal.length - 1].push(s); };
  K.tulis = function (x, y, s, f, uk, warna, spasi) {
    if (s) K.op('BT /' + f + ' ' + uk + ' Tf ' + (warna || '0 0 0') + ' rg ' + (spasi ? pdfAngka_(spasi) + ' Tw ' : '') + pdfAngka_(x) + ' ' + pdfAngka_(K.H - y) + ' Td (' + pdfKutip_(s) + ') Tj' + (spasi ? ' 0 Tw' : '') + ' ET');
  };
  K.kotak = function (x, y, l, t, isi, garis) {
    K.op('q ' + (isi ? isi + ' rg ' : '') + '0.45 0.45 0.45 RG 0.5 w ' + pdfAngka_(x) + ' ' + pdfAngka_(K.H - y - t) + ' ' + pdfAngka_(l) + ' ' + pdfAngka_(t) + ' re ' + (isi && garis !== false ? 'B' : isi ? 'f' : 'S') + ' Q');
  };
  /** Paragraf di dalam margin. o: { f, uk, x, l, rata, jarak, warna } */
  K.paragraf = function (s, o) {
    o = o || {}; var f = o.f || 'F1', uk = o.uk || 11, x = o.x || K.kiri, l = o.l || K.kanan - x, tb = o.tb || uk * 1.22;
    pdfBungkus_(s, f, uk, l).forEach(function (b) {
      K.perlu(tb);
      var sp = b.t.split(' ').length - 1, sisa = l - pdfLebar_(b.t, f, uk);
      K.tulis(x, K.y + uk * 0.9, b.t, f, uk, o.warna, o.rata && !b.akhir && sp ? sisa / sp : 0);
      K.y += tb;
    });
    K.y += o.jarak || 0;
  };
  K.baru();
  return K;
}

/** Kalimat pembuka bawaan sesuai format 2026, menyesuaikan kategori layanan. */
function pembukaSurat_(q) {
  var jasa = { '02': 'jasa konsultan lingkungan', '03': 'pekerjaan CEMS', '04': 'pekerjaan SPARING', '05': 'pekerjaan IPAL', '06': 'jasa kalibrasi' }[q.Kategori_CRM] || 'jasa laboratorium pengujian lingkungan';
  return 'Berdasarkan informasi yang kami dapatkan, perusahaan Bapak/Ibu sedang membutuhkan ' + jasa + ' untuk ' + (konsultanTercetak_(q) && q.Nama_Pelanggan ? 'pekerjaan di ' + q.Nama_Pelanggan + (q.Lokasi_Pekerjaan ? ', ' + q.Lokasi_Pekerjaan : '') : q.Lokasi_Pekerjaan ? 'pekerjaan di ' + q.Lokasi_Pekerjaan : q.Nama_Pelanggan || 'kegiatan Bapak/Ibu') +
    '. Bersama ini, perkenankan kami untuk menyampaikan penawaran harga sebagai berikut :';
}
/**
 * Satu butir ketentuan → baris [{ t, b }]. Isi {rekening} dan {kontak_marketing} dicetak tebal di baris sendiri,
 * termin yang bertahap dipecah per baris, dan baris nomor HP yang belum diisi tidak dicetak.
 */
function barisKetentuan_(teks, q, st) {
  var v = q.variabel || {}, map = dokIsi_(q, st), termin = String(map.termin).split(/;\s*/).filter(String);
  map.hp_sales = v.hp_sales ? map.hp_sales : '\u0002'; if (termin.length > 1) map.termin = '\n' + termin.join('\n');
  map.rekening = '\u0001' + String(map.rekening).split('\n').join('\n\u0001');
  map.kontak_marketing = '\u0001' + String(map.kontak_marketing).split('\n').join('\n\u0001');
  return String(teks || '').replace(/\r/g, '').replace(/\{(\w+)\}/g, function (all, k) { return map.hasOwnProperty(k) ? map[k] : all; })
    .replace(/([^\n\u0001 ]) *\u0001/g, '$1\n\u0001').replace(/([^\s(])(?=(Telepon|Telp|Mobile)\.? ?:)/g, '$1\n')
    .split('\n').filter(function (b, i) { return b.indexOf('\u0002') < 0 && (i === 0 || b.trim()); })
    .map(function (b) { var kontak = /^\s*(Email|Telepon|Telp|Mobile)\b.{0,2}:/i.test(b); return { t: b.replace(/\u0001/g, '').trim(), b: b.indexOf('\u0001') > -1 || kontak }; });
}

function tabelSurat_(K, q, c, st) {
  var lebar = [22, 0, 27, 40, 28, 40, 62, 70], judul = ['No', 'Deskripsi Pekerjaan', 'Qty', 'Satuan', 'Frek', 'Satuan', 'Harga Satuan (Rp)', 'Harga Total (Rp)'], X = [K.kiri], uk = 9, tb = 10.8, pad = 4;
  lebar[1] = K.lebar - lebar.reduce(function (a, b) { return a + b; }, 0);
  lebar.forEach(function (l, i) { X.push(X[i] + l); });
  var tulisSel = function (i, n, y, s, f, rata, warna) {
    var w = pdfLebar_(s, f, uk), x0 = X[i], l = X[i + n] - X[i];
    K.tulis(rata === 'r' ? x0 + l - pad - w : rata === 'c' ? x0 + (l - w) / 2 : x0 + pad, y, s, f, uk, warna);
  };
  var kepala = function () {
    var sel = judul.map(function (t, i) { return pdfBungkus_(t, 'F2', uk, lebar[i] - 4); }), n = Math.max.apply(null, sel.map(function (s) { return s.length; })), t = n * tb + 6;
    sel.forEach(function (s, i) { K.kotak(X[i], K.y, lebar[i], t, '0.86 0.93 0.99'); s.forEach(function (b, k) { tulisSel(i, 1, K.y + 3 + (n - s.length) * tb / 2 + k * tb + 8, b.t, 'F2', 'c'); }); });
    K.y += t;
  };
  var pindah = function (t) { if (K.perlu(t)) kepala(); };
  var satuBaris = function (kiri, kanan, f, isi) {                                  // baris bagian dan jumlah
    var brs = pdfBungkus_(kiri, f, uk, (kanan === null ? K.lebar : X[7] - X[0]) - 2 * pad), t = brs.length * tb + 5; pindah(t);
    if (kanan === null) { K.kotak(X[0], K.y, K.lebar, t, isi); brs.forEach(function (b, k) { K.tulis(X[0] + pad, K.y + 3 + k * tb + 8, b.t, f, uk); }); }
    else { K.kotak(X[0], K.y, X[7] - X[0], t, '1 1 1'); K.kotak(X[7], K.y, lebar[7], t, '1 1 1'); brs.forEach(function (b, k) { tulisSel(0, 7, K.y + 3 + k * tb + 8, b.t, f, 'r'); }); tulisSel(7, 1, K.y + 11, kanan, f, 'r'); }
    K.y += t;
  };
  if (!K.muat(70)) K.baru();
  kepala();
  c.sections.forEach(function (s) {
    if (c.sections.length > 1 || s.judul) { if (!K.muat(50)) pindah(1000); satuBaris(s.kode + '.  ' + (s.judul || ''), null, 'F2', '0.95 0.96 0.98'); }
    s.items.forEach(function (it, i) {
      var l = lebar[1] - 2 * pad, brs = [], tambah = function (t, f, w) { pdfBungkus_(t, f, f === 'F2' ? uk : 8.5, l).forEach(function (b) { brs.push({ t: b.t, f: f, w: w, u: f === 'F2' ? uk : 8.5 }); }); };
      tambah(it.Deskripsi + (it.Lokasi_Titik ? ' (' + it.Lokasi_Titik + ')' : ''), 'F2');
      if (it.Tipe === 'Pengujian') {
        if (it.Regulasi_Judul) tambah('Regulasi : ' + it.Regulasi_Judul, 'F1', '0.2 0.2 0.2');
        var dipilih = (it.params || []).filter(function (p) { return p.dipilih !== false; }), utama = dipilih.filter(function (p) { return !p.dukung; });   // pendukung hanya di lingkup teknis
        tambah('Parameter : ' + (utama.length ? utama : dipilih).map(function (p) { return p.nama; }).join(', '), 'F1', '0.2 0.2 0.2');
      } else if (it.Deskripsi_Panjang) tambah(it.Deskripsi_Panjang, 'F1', '0.2 0.2 0.2');
      if (teksIso_(it)) tambah(teksIso_(it), 'F3', '0.2 0.2 0.2');
      if (it.Catatan_Item) tambah(it.Catatan_Item, 'F3', '0.2 0.2 0.2');
      var angka = [String(it.Qty), it.Satuan_Qty, String(it.Frek), it.Satuan_Frek].map(function (t, k) { return pdfBungkus_(t, 'F1', uk, lebar[k + 2] - 4); });
      var min = Math.max.apply(null, angka.map(function (a) { return a.length; })), awal = true, n0 = brs.length;
      if (it.Ditanggung) min = Math.max(min, 1);
      if (!K.muat(Math.min(Math.max(brs.length, min), 4) * tb + 6)) pindah(1000);
      while (awal || brs.length) {                                                   // daftar parameter panjang boleh menyeberang halaman
        var muat = Math.max(1, Math.floor((K.bawah - K.y - 6) / tb)), ambil = brs.splice(0, muat), t = Math.max(ambil.length, awal ? Math.min(min, muat) : 1) * tb + 6;
        for (var k = 0; k < 8; k++) { if (it.Ditanggung && k === 7) continue; K.kotak(X[k], K.y, it.Ditanggung && k === 6 ? lebar[6] + lebar[7] : lebar[k], t, '1 1 1'); }
        ambil.forEach(function (b, n) { K.tulis(X[1] + pad, K.y + 3 + n * tb + 8, b.t, b.f, b.u, b.w); });
        if (awal) {
          tulisSel(0, 1, K.y + 11, String(i + 1), 'F1', 'c');
          angka.forEach(function (a, kk) { a.slice(0, muat).forEach(function (b, n) { tulisSel(kk + 2, 1, K.y + 11 + n * tb, b.t, 'F1', 'c'); }); });
          if (it.Ditanggung) tulisSel(6, 2, K.y + 11, 'Ditanggung Pelanggan', 'F3', 'c');
          else { tulisSel(6, 1, K.y + 11, dokRp_(it.Harga_Satuan), 'F1', 'r'); tulisSel(7, 1, K.y + 11, dokRp_(it.Harga_Total), 'F1', 'r'); }
        }
        K.y += t; awal = false;
        if (brs.length) { K.baru(); kepala(); }
      }
    });
    if (c.sections.length > 1) satuBaris('Sub Total ' + s.kode, dokRp_(s.subtotal), 'F2');
  });
  var t = c.totals, ppn = dokPpn_(q), jml = [];
  if (t.Diskon || ppn === 'belum') jml.push(['Total' + (c.sections.length > 1 ? ' ' + c.sections.map(function (s) { return s.kode; }).join(' + ') : ''), dokRp_(t.Subtotal), 'F2']);
  if (t.Diskon) jml.push(['Diskon' + (Number(q.Diskon_Persen) && !Number(q.Diskon_Nominal) ? ' ' + q.Diskon_Persen + '%' : ''), '(' + dokRp_(t.Diskon) + ')', 'F1']);
  if (t.Diskon && ppn === 'belum') jml.push(['Total Setelah Diskon', dokRp_(t.DPP), 'F1']);
  if (ppn === 'belum') jml.push(['PPN ' + (st.PPN_PERSEN || 11) + '%', dokRp_(t.PPN), 'F1']);
  jml.push(['Total Keseluruhan' + (ppn === 'sudah' ? ' (sudah termasuk PPN)' : ppn === 'non' ? ' (Non PPN)' : ''), dokRp_(t.Total), 'F2']);
  if (!K.muat(jml.length * (tb + 5))) pindah(1000);
  jml.forEach(function (b) { satuBaris(b[0], b[1], b[2]); });
}

function pdfSurat_(q, c, st, gbr) {
  st = st || {}; gbr = gbr || {};
  var kop = pdfJpeg_(gbr.kop), ttd = pdfJpeg_(gbr.ttd), K = pdfKertas_(!!kop), v = q.variabel || {}, tender = q.Tipe_Penawaran === 'Tender', nomor = q.Nomor_QL || 'DRAFT (belum bernomor)';
  if (!kop) {                                                                        // kop surat belum diunggah: kop teks sederhana di halaman pertama
    K.paragraf(st.NAMA_PERUSAHAAN || '', { f: 'F2', uk: 15, warna: '0.05 0.45 0.56' });
    if (st.KOP_ALAMAT) K.paragraf(st.KOP_ALAMAT, { uk: 8.5, warna: '0.25 0.25 0.25' });
    K.op('q 0.05 0.45 0.56 RG 1.5 w ' + K.kiri + ' ' + pdfAngka_(K.H - K.y - 4) + ' m ' + K.kanan + ' ' + pdfAngka_(K.H - K.y - 4) + ' l S Q'); K.y += 16;
  }
  var tgl = pdfTeks_((st.KOTA_SURAT ? st.KOTA_SURAT + ', ' : '') + dokTgl_(q.Tanggal));
  K.tulis(K.kanan - pdfLebar_(tgl, 'F1', 11), K.y + 10, tgl, 'F1', 11); K.y += 15;
  var kepala = [['No', nomor]]; if (tender && q.Nomor_Tender) kepala.push(['Ref. Tender', q.Nomor_Tender]);
  kepala.push(['Lamp', v.lampiran || '-'], ['Perihal', q.Perihal || (tender ? 'Penawaran Harga Tender' : 'Penawaran Harga')]);
  var lk = tender && q.Nomor_Tender ? 62 : 40;
  kepala.forEach(function (b) { K.tulis(K.kiri, K.y + 9.9, b[0], 'F1', 11); K.tulis(K.kiri + lk, K.y + 9.9, ':', 'F1', 11); K.paragraf(b[1], { x: K.kiri + lk + 8 }); });
  K.y += 13;
  K.paragraf('Kepada Yth,'); K.paragraf(q.Kepada_Yth || 'Bapak/ Ibu Pimpinan'); K.paragraf(konsultanTercetak_(q) ? q.Nama_Konsultan : q.Nama_Pelanggan || '');   // dibeli konsultan: surat ditujukan ke konsultan
  if (q.Alamat) K.paragraf(q.Alamat, { l: 300 });
  K.y += 13;
  K.paragraf('Dengan hormat,'); K.paragraf(q.Paragraf_Pembuka || pembukaSurat_(q), { rata: true, jarak: 8 });

  tabelSurat_(K, q, c, st); K.y += 10;
  var lok = (q.lokasi || []).map(dokLokasi_).filter(function (x) { return x; });
  if (lok.length) { K.perlu(36); K.paragraf('Lokasi / End-user:', { f: 'F2', uk: 9 }); lok.forEach(function (l, i) { K.paragraf((i + 1) + '. ' + l, { uk: 9 }); }); K.y += 8; }

  var ket = (q.ketentuan || []).filter(function (k) { return String(k || '').trim(); });
  if (q.Termin && !ket.some(function (k) { return /\{termin\}|termin\s+pembayaran/i.test(k); })) ket.push('Termin pembayaran : {termin}');
  if (ket.length) {
    K.perlu(50); K.tulis(K.kiri, K.y + 9, 'KETENTUAN', 'F2', 10);
    K.op('0.6 w ' + K.kiri + ' ' + pdfAngka_(K.H - K.y - 10.5) + ' m ' + pdfAngka_(K.kiri + pdfLebar_('KETENTUAN', 'F2', 10)) + ' ' + pdfAngka_(K.H - K.y - 10.5) + ' l S'); K.y += 14;
    ket.forEach(function (k, i) {
      var brs = barisKetentuan_(k, q, st), l = K.kanan - K.kiri - 36, tinggi = brs.reduce(function (a, b) { return a + pdfBungkus_(b.t, b.b ? 'F2' : 'F1', 10, l).length * 12.4; }, 0);
      K.perlu(Math.min(tinggi, 200));                                                // satu butir (mis. rekening) tidak terbelah halaman
      K.tulis(K.kiri + 18, K.y + 9, (i + 1) + '.', 'F1', 10);
      brs.forEach(function (b) { K.paragraf(b.t, { x: K.kiri + 36, uk: 10, tb: 12.4, f: b.b ? 'F2' : 'F1' }); });
    });
    K.y += 6;
  }

  K.perlu(26 + 14 + 122);                                                            // penutup dan tanda tangan selalu satu halaman
  K.paragraf('Demikian yang dapat kami sampaikan atas perhatian dan penerimaan bapak ibu kami ucapkan terimakasih.', { rata: true, jarak: 14 });
  var y = K.y, nama = pdfTeks_(st.PENANDATANGAN_DEFAULT || '.............................');
  K.tulis(K.kiri, y + 14, pdfTeks_(st.NAMA_PERUSAHAAN || ''), 'F1', 11); K.tulis(K.kiri, y + 27.5, 'Hormat kami,', 'F1', 11);
  if (ttd) {
    var sk = Math.min(150 / ttd.l, 60 / ttd.t), l = ttd.l * sk, t = ttd.t * sk;
    K.op('q /G1 gs ' + pdfAngka_(l) + ' 0 0 ' + pdfAngka_(t) + ' ' + pdfAngka_(K.kiri) + ' ' + pdfAngka_(K.H - y - 32 - (60 - t) / 2 - t) + ' cm /Im2 Do Q');
  } else if (gbr.catatanTtd) pdfBungkus_(gbr.catatanTtd, 'F3', 8.5, 170).forEach(function (b, i) { K.tulis(K.kiri, y + 54 + i * 10, b.t, 'F3', 8.5, '0.5 0.5 0.5'); });
  K.tulis(K.kiri, y + 106, nama, 'F1', 11);
  var bx = K.kiri + 257, bl = K.kanan - bx, bt = 113, r = 9, a = r * 0.4477, x2 = bx + bl, yA = K.H - y, yB = yA - bt, P = pdfAngka_;
  K.op('q 1 1 1 rg 0 0 0 RG 1.5 w ' + P(bx + r) + ' ' + P(yA) + ' m ' + P(x2 - r) + ' ' + P(yA) + ' l ' + [x2 - a, yA, x2, yA - a, x2, yA - r].map(P).join(' ') + ' c ' + P(x2) + ' ' + P(yB + r) + ' l ' +
    [x2, yB + a, x2 - a, yB, x2 - r, yB].map(P).join(' ') + ' c ' + P(bx + r) + ' ' + P(yB) + ' l ' + [bx + a, yB, bx, yB + a, bx, yB + r].map(P).join(' ') + ' c ' + P(bx) + ' ' + P(yA - r) + ' l ' +
    [bx, yA - a, bx + a, yA, bx + r, yA].map(P).join(' ') + ' c b Q');
  var tengah = function (s, yy, f, uk, w) { K.tulis(bx + (bl - pdfLebar_(s, f, uk)) / 2, yy, s, f, uk, w); };
  tengah('Persetujuan Biaya dan Parameter Analisis:', y + 17, 'F2', 9.5); tengah('Tandatangan & Cap Perusahaan', y + 50, 'F1', 9.5, '0.65 0.65 0.65');
  [['Nama', 82], ['Jabatan', 99]].forEach(function (b) { K.tulis(bx + 13, y + b[1], b[0], 'F2', 9.5); K.tulis(bx + 50, y + b[1], ': ................................................................', 'F2', 9.5); });

  if (K.hal.length > 1) K.hal.forEach(function (h, i) {
    var s = pdfTeks_((q.Nomor_QL ? q.Nomor_QL + '  |  ' : '') + 'Halaman ' + (i + 1) + ' dari ' + K.hal.length), w = pdfLebar_(s, 'F1', 8);
    h.push('BT /F1 8 Tf 0.4 0.4 0.4 rg ' + P(K.kanan - w) + ' ' + P(K.H - 772) + ' Td (' + pdfKutip_(s) + ') Tj ET');
  });
  return pdfRakit_(K, kop && { d: gbr.kop, i: kop }, ttd && { d: gbr.ttd, i: ttd }, dokNamaBerkas_('penawaran', q).replace(/\.pdf$/, ''));
}

var CATATAN_TTD = 'Tanda tangan tercetak otomatis setelah penawaran dikirim.';

/** Susun objek PDF 1.4. Gambar JPEG ditanam apa adanya (tidak dikompres ulang). */
function pdfRakit_(K, kop, ttd, judul) {
  var obj = [], tambah = function (s) { obj.push(s); return obj.length; }, alir = function (kamus, isi) { return '<< ' + kamus + ' /Length ' + isi.length + ' >>\nstream\n' + isi + '\nendstream'; };
  tambah('<< /Type /Catalog /Pages 2 0 R >>'); tambah('');
  ['Times-Roman', 'Times-Bold', 'Times-Italic'].forEach(function (f) { tambah('<< /Type /Font /Subtype /Type1 /BaseFont /' + f + ' /Encoding /WinAnsiEncoding >>'); });
  var gs = tambah('<< /Type /ExtGState /BM /Multiply >>'), x = '';
  [[kop, 'Im1'], [ttd, 'Im2']].forEach(function (g) {
    if (!g[0]) return;
    x += '/' + g[1] + ' ' + tambah(alir('/Type /XObject /Subtype /Image /Width ' + g[0].i.l + ' /Height ' + g[0].i.t + ' /ColorSpace /' + (g[0].i.n === 1 ? 'DeviceGray' : 'DeviceRGB') + ' /BitsPerComponent 8 /Filter /DCTDecode', g[0].d)) + ' 0 R ';
  });
  var sumber = tambah('<< /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> /ExtGState << /G1 ' + gs + ' 0 R >> /XObject << ' + x + '>> >>');
  var anak = K.hal.map(function (h) {
    var isi = (kop ? 'q ' + K.W + ' 0 0 ' + K.H + ' 0 0 cm /Im1 Do Q\n' : '') + h.join('\n'), n = tambah(alir('', isi));
    return tambah('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + K.W + ' ' + K.H + '] /Resources ' + sumber + ' 0 R /Contents ' + n + ' 0 R >>') + ' 0 R';
  });
  obj[1] = '<< /Type /Pages /Count ' + anak.length + ' /Kids [' + anak.join(' ') + '] >>';
  var info = tambah('<< /Title (' + pdfKutip_(pdfTeks_(judul)) + ') /Producer (Ekalab CRM) >>'), out = ['%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'], pos = out[0].length, xref = '';
  obj.forEach(function (o, i) { var s = (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; xref += ('0000000000' + pos).slice(-10) + ' 00000 n \n'; out.push(s); pos += s.length; });
  out.push('xref\n0 ' + (obj.length + 1) + '\n0000000000 65535 f \n' + xref + 'trailer\n<< /Size ' + (obj.length + 1) + ' /Root 1 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + pos + '\n%%EOF');
  return out.join('');
}
