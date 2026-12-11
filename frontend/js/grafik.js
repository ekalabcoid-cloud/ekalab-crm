/* GRAFIK SVG ringan tanpa pustaka: batang horizontal, kolom berkelompok, garis.
   Aturan: satu sumbu nilai, warna seri tetap (s1 biru, s2 oranye), tooltip saat kursor/jari di atas data,
   legenda bila ≥ 2 seri, tombol "Tabel" untuk tampilan data, ikut tema gelap, siap dicetak. */
var Grafik = {
  spek: {}, n: 0,
  /** Kembalikan HTML kartu grafik; digambar setelah masuk DOM agar lebarnya nyata.
   *  s = { jenis:'hbar'|'kolom'|'garis', judul, sub, label:[..], seri:[{nama, nilai:[..]}], format(v), formatSumbu(v), penuh, labelUjung } */
  tempat: function (ctx, s) {
    var id = 'g' + (++this.n); this.spek[id] = s;
    ctx.nanti(function () { Grafik.gambar(id); });
    var leg = s.seri.length > 1 ? '<div class="legenda">' + s.seri.map(function (x, i) { return '<span><i class="lg' + (i + 1) + '"></i>' + esc(x.nama) + '</span>'; }).join('') + '</div>' : '';
    var t = s.jenis === 'hbar' ? Math.max(90, s.label.length * (s.seri.length * 14 + 16) + 30) : (s.tinggi || 260);
    return '<div class="kartu grafik-k' + (s.penuh ? ' penuh' : '') + '"><div class="grafik-kepala"><div><h3>' + esc(s.judul) + '</h3>' + (s.sub ? '<div class="kecil redup">' + esc(s.sub) + '</div>' : '') + '</div>' +
      '<button type="button" class="btn kecil tanpa-cetak" data-tabel-g="' + id + '" aria-pressed="false">' + ikon('list') + ' Tabel</button></div>' + leg +
      '<div class="grafik" id="' + id + '" style="height:' + t + 'px" role="img" aria-label="' + esc(s.judul) + '"></div>' +
      '<div class="grafik-tabel tersembunyi" data-tabel-isi="' + id + '">' + this.tabel(s) + '</div></div>';
  },
  tabel: function (s) {
    var f = s.format || String;
    return '<div class="wadah-tabel"><table class="tb"><thead><tr><th>' + esc(s.kolomLabel || 'Kategori') + '</th>' + s.seri.map(function (x) { return '<th style="text-align:right">' + esc(x.nama) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      s.label.map(function (l, i) { return '<tr><td>' + esc(l) + '</td>' + s.seri.map(function (x) { return '<td class="angka">' + esc(f(x.nilai[i] || 0)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  },
  langkah: function (maks, n, bulat) {
    if (maks <= 0) return { maks: 1, step: 1 };
    if (bulat && maks <= (n || 4)) return { maks: Math.max(1, Math.ceil(maks)), step: 1 };
    var kasar = maks / (n || 4); if (bulat && kasar < 1) kasar = 1; var p = Math.pow(10, Math.floor(Math.log10(kasar))), r = kasar / p, step = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * p;
    return { maks: Math.ceil(maks / step) * step, step: step };
  },
  potong: function (t, n) { t = String(t); return t.length > n ? t.slice(0, Math.max(1, n - 1)) + '…' : t; },
  /* batang dengan ujung data membulat 4px; pangkal rata di garis dasar */
  batangH: function (x, y, w, h, k) { if (w <= 0) return ''; var r = Math.min(4, w, h / 2); return '<path class="s' + k + '" d="M' + x + ' ' + y + 'h' + (w - r) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + r + 'v' + (h - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 -' + r + ' ' + r + 'h-' + (w - r) + 'z"/>'; },
  batangV: function (x, y0, w, h, k) { if (h <= 0) return ''; var r = Math.min(4, h, w / 2), y = y0 - h; return '<path class="s' + k + '" d="M' + x + ' ' + y0 + 'v-' + (h - r) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' -' + r + 'h' + (w - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + r + 'v' + (h - r) + 'z"/>'; },
  gambar: function (id) {
    var el = document.getElementById(id), s = this.spek[id]; if (!el || !s) return;
    var W = Math.max(260, el.clientWidth || 600), H = el.clientHeight || 260, f = s.format || String, fs = s.formatSumbu || f, n = s.label.length, k = s.seri.length;
    var maks = 0; s.seri.forEach(function (x) { x.nilai.forEach(function (v) { if (+v > maks) maks = +v; }); });
    var svg = '';
    if (s.jenis === 'hbar') {
      var kiri = Math.min(190, Math.round(W * 0.36)), kanan = s.labelUjung === false ? 12 : 74, atas = 6, bawah = 22, lebar = W - kiri - kanan, baris = (H - atas - bawah) / Math.max(1, n);
      var L = this.langkah(maks, W < 420 ? 3 : 4, s.format === angkaId), sk = function (v) { return lebar * (+v || 0) / L.maks; }, tb = 12, sela = 2;
      for (var t = 0; t <= L.maks + 1e-9; t += L.step) { var gx = kiri + sk(t); svg += '<line class="grid" x1="' + gx + '" x2="' + gx + '" y1="' + atas + '" y2="' + (H - bawah) + '"/><text class="sumbu" x="' + gx + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(fs(t)) + '</text>'; }
      s.label.forEach(function (l, i) {
        var y0 = atas + i * baris, tinggiGrup = k * tb + (k - 1) * sela, yg = y0 + (baris - tinggiGrup) / 2;
        svg += '<text class="lbl" x="' + (kiri - 8) + '" y="' + (y0 + baris / 2 + 4) + '" text-anchor="end">' + esc(Grafik.potong(l, Math.floor(kiri / 6.6))) + '</text>';
        s.seri.forEach(function (x, j) {
          var w = sk(x.nilai[i]), y = yg + j * (tb + sela);
          svg += Grafik.batangH(kiri, y, w, tb, j + 1);
          if (k === 1 && s.labelUjung !== false) svg += '<text class="nilai" x="' + (kiri + w + 6) + '" y="' + (y + tb - 2) + '">' + esc(f(x.nilai[i] || 0)) + '</text>';
        });
        svg += '<rect class="kena" data-gi="' + i + '" x="0" y="' + y0 + '" width="' + W + '" height="' + baris + '"/>';
      });
      svg += '<line class="dasar" x1="' + kiri + '" x2="' + kiri + '" y1="' + atas + '" y2="' + (H - bawah) + '"/>';
    } else {
      var kiri2 = W < 420 ? 48 : 64, kanan2 = 10, atas2 = 12, bawah2 = 26, lebar2 = W - kiri2 - kanan2, tinggi = H - atas2 - bawah2, band = lebar2 / Math.max(1, n);
      var L2 = this.langkah(maks, 4, s.format === angkaId), sy = function (v) { return tinggi * (+v || 0) / L2.maks; }, dasar = atas2 + tinggi;
      for (var t2 = 0; t2 <= L2.maks + 1e-9; t2 += L2.step) { var gy = dasar - sy(t2); svg += '<line class="grid" x1="' + kiri2 + '" x2="' + (W - kanan2) + '" y1="' + gy + '" y2="' + gy + '"/><text class="sumbu" x="' + (kiri2 - 6) + '" y="' + (gy + 4) + '" text-anchor="end">' + esc(fs(t2)) + '</text>'; }
      var loncat = Math.ceil(n / Math.max(1, Math.floor(lebar2 / 46)));
      s.label.forEach(function (l, i) { if (i % loncat === 0) svg += '<text class="sumbu" x="' + (kiri2 + band * (i + .5)) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(Grafik.potong(l, 8)) + '</text>'; });
      if (s.jenis === 'kolom') {
        var bw = Math.max(3, Math.min(18, (band * 0.72 - (k - 1) * 2) / k));
        s.label.forEach(function (l, i) {
          var x0 = kiri2 + band * i + (band - (k * bw + (k - 1) * 2)) / 2;
          s.seri.forEach(function (x, j) { svg += Grafik.batangV(x0 + j * (bw + 2), dasar, bw, sy(x.nilai[i]), j + 1); });
        });
      } else {
        s.seri.forEach(function (x, j) {
          var d = x.nilai.map(function (v, i) { return (i ? 'L' : 'M') + (kiri2 + band * (i + .5)).toFixed(1) + ' ' + (dasar - sy(v)).toFixed(1); }).join('');
          svg += '<path class="garis l' + (j + 1) + '" d="' + d + '"/>';
        });
        s.seri.forEach(function (x, j) { x.nilai.forEach(function (v, i) { svg += '<circle class="titik s' + (j + 1) + '" cx="' + (kiri2 + band * (i + .5)).toFixed(1) + '" cy="' + (dasar - sy(v)).toFixed(1) + '" r="4"/>'; }); });
        svg += '<line class="silang" data-silang x1="0" x2="0" y1="' + atas2 + '" y2="' + dasar + '" style="display:none"/>';
      }
      svg += '<line class="dasar" x1="' + kiri2 + '" x2="' + (W - kanan2) + '" y1="' + dasar + '" y2="' + dasar + '"/>';
      s.label.forEach(function (l, i) { svg += '<rect class="kena" data-gi="' + i + '" data-cx="' + (kiri2 + band * (i + .5)) + '" x="' + (kiri2 + band * i) + '" y="' + atas2 + '" width="' + band + '" height="' + tinggi + '"/>'; });
    }
    el.innerHTML = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' + svg + '</svg>';
  },
  tip: function (e, el) {
    var g = el.closest('.grafik'), s = g && this.spek[g.id]; if (!s) return;
    var i = +el.getAttribute('data-gi'), f = s.format || String, t = $('#gtip');
    if (!t) { t = document.createElement('div'); t.id = 'gtip'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.innerHTML = '<b>' + esc(s.label[i]) + '</b>' + s.seri.map(function (x, j) { return '<div><i class="lg' + (j + 1) + '"></i>' + (s.seri.length > 1 ? esc(x.nama) + ': ' : '') + '<span>' + esc(f(x.nilai[i] || 0)) + '</span></div>'; }).join('') + (s.tipEkstra ? s.tipEkstra(i) : '');
    t.style.display = 'block';
    var x = e.clientX + 14, y = e.clientY + 14, r = t.getBoundingClientRect();
    if (x + r.width > window.innerWidth - 8) x = e.clientX - r.width - 14;
    if (y + r.height > window.innerHeight - 8) y = e.clientY - r.height - 14;
    t.style.left = Math.max(8, x) + 'px'; t.style.top = Math.max(8, y) + 'px';
    $$('.kena.aktif', g).forEach(function (k) { k.classList.remove('aktif'); }); el.classList.add('aktif');
    var sl = $('[data-silang]', g); if (sl) { var cx = el.getAttribute('data-cx'); sl.setAttribute('x1', cx); sl.setAttribute('x2', cx); sl.style.display = ''; }
  },
  sembunyi: function (g) { var t = $('#gtip'); if (t) t.style.display = 'none'; if (g) { $$('.kena.aktif', g).forEach(function (k) { k.classList.remove('aktif'); }); var sl = $('[data-silang]', g); if (sl) sl.style.display = 'none'; } },
  gambarSemua: function () { var self = this; Object.keys(this.spek).forEach(function (id) { if (document.getElementById(id)) self.gambar(id); else delete self.spek[id]; }); }
};
document.addEventListener('mousemove', function (e) { var k = e.target.closest && e.target.closest('.grafik .kena'); if (k) Grafik.tip(e, k); });
document.addEventListener('mouseout', function (e) { var g = e.target.closest && e.target.closest('.grafik'); if (g && !(e.relatedTarget && g.contains(e.relatedTarget))) Grafik.sembunyi(g); });
document.addEventListener('click', function (e) {
  var k = e.target.closest && e.target.closest('.grafik .kena'); if (k) { Grafik.tip(e, k); return; }
  Grafik.sembunyi();
  var b = e.target.closest && e.target.closest('[data-tabel-g]'); if (!b) return;
  var id = b.getAttribute('data-tabel-g'), tb = $('[data-tabel-isi="' + id + '"]'), g = document.getElementById(id), buka = tb.classList.contains('tersembunyi');
  tb.classList.toggle('tersembunyi', !buka); g.classList.toggle('tersembunyi', buka); b.setAttribute('aria-pressed', String(buka));
  b.innerHTML = buka ? ikon('chart') + ' Grafik' : ikon('list') + ' Tabel'; if (!buka) Grafik.gambar(id);
});
window.addEventListener('resize', debounce(function () { Grafik.gambarSemua(); }, 150));
window.addEventListener('beforeprint', function () { Grafik.gambarSemua(); });
function labelBulan(b) { var m = String(b || '').match(/^(\d{4})-(\d{2})/); return m ? BLN[+m[2] - 1] + ' ' + m[1].slice(2) : String(b || ''); }
function persen(v) { return (Math.round((+v || 0) * 10) / 10).toString().replace('.', ',') + '%'; }
function angkaId(v) { return (Math.round(+v || 0)).toLocaleString('id-ID'); }
