/* TANYA AI — panel samping di menu laporan. Browser hanya mengirim filter dan pertanyaan; angkanya dihitung ulang server sesuai hak penanya.
 * Percakapan disimpan di memori per laporan dan hilang saat aplikasi dimuat ulang. */
var TanyaAi = {
  LAPORAN: { capaian: 1, executive: 1, analytics: 1, analisis: 1, parameter: 1, evaluasi: 1, margin: 1, leaderboard: 1 },
  CEPAT: ['Apa maksud laporan ini?', 'Apa yang paling perlu diperhatikan?', 'Kenapa bisa terjadi?', 'Apa solusi dan tindak lanjutnya?'],
  LAYAR: ['mode', 'bulan', 'tri', 'cabang', 'prov', 'kota', 'ind', 'kat', 'jalur', 'basis', 'mat'],   // filter yang dihitung di peramban; kotak pencarian tidak ikut
  id: null, obrolan: {}, sibuk: false,
  halaman: function (id) {
    var boleh = !!this.LAPORAN[id] && !!Sesi.hak('tanyaAi'); this.id = boleh ? id : null;
    $('#btn-tanya').classList.toggle('tersembunyi', !boleh);
    if (!boleh) this.tutup(); else if (this.terbuka() && this.tampil !== id) this.gambar();
  },
  terbuka: function () { return document.body.classList.contains('ai-buka'); },
  tutup: function () { if (!this.terbuka()) return; document.body.classList.remove('ai-buka'); $('#btn-tanya').setAttribute('aria-expanded', 'false'); window.dispatchEvent(new Event('resize')); },
  buka: function () {
    document.body.classList.add('ai-buka'); $('#btn-tanya').setAttribute('aria-expanded', 'true'); this.gambar(); window.dispatchEvent(new Event('resize'));
    if (window.innerWidth > 760) $('#panel-ai textarea').focus();
  },
  kosongkan: function () { this.tutup(); this.obrolan = {}; this.id = this.tampil = null; $('#panel-ai').innerHTML = ''; },   // keluar: percakapan tidak boleh terbaca pengguna berikutnya
  daftar: function () { return this.obrolan[this.id] = this.obrolan[this.id] || []; },
  pesan: function (x) {
    var d = x.d, li = function (a) { return a.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join(''); }, h = '<div class="ai-t">' + esc(x.t) + '</div>';
    if (x.galat) return h + '<div class="ai-j"><p style="color:var(--merah)">' + esc(x.galat) + '</p><button type="button" class="btn kecil" data-ulang>Coba lagi</button></div>';
    if (!d) return h + '<div class="ai-j redup" role="status">Membaca laporan…</div>';
    return h + '<div class="ai-j">' + d.jawaban.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + (d.langkah.length ? '<h3>Tindak lanjut</h3><ol>' + li(d.langkah) + '</ol>' : '') +
      (d.cek.length ? '<h3>Perlu dipastikan</h3><ul>' + li(d.cek) + '</ul>' : '') + '<div class="kecil redup" style="margin-top:8px">' + esc((d.periode ? d.periode + ' · ' : '') + d.sumber) + '</div></div>';
  },
  gambar: function () {
    var p = $('#panel-ai'), l = this.daftar(), lama = $('textarea', p), draf = this.tampil === this.id && lama ? lama.value : ''; this.tampil = this.id;
    p.innerHTML = '<div class="ai-k">' + ikon('spark') + '<div><h2>Tanya AI</h2><div class="kecil redup">' + esc($('#judul-hal').textContent) + '</div></div>' + (l.length ? '<button type="button" class="btn kecil" data-bersih>Mulai baru</button>' : '') + '<button type="button" class="btn ikon kecil" data-tutup-ai aria-label="Tutup">' + ikon('tutup') + '</button></div>' +
      '<div class="ai-i" aria-live="polite">' + (l.length ? l.map(this.pesan).join('') : '<p class="redup" style="margin:0">Jawaban memakai angka laporan dan filter yang sedang tampil. Pilih pertanyaan di bawah atau tulis sendiri.</p>') + '</div>' +
      '<div class="ai-b"><div class="ai-c">' + this.CEPAT.map(function (t) { return '<button type="button" class="btn kecil" data-cepat>' + esc(t) + '</button>'; }).join('') + '</div>' +
      '<form><textarea class="in" rows="2" maxlength="600" aria-label="Pertanyaan" placeholder="Tulis pertanyaan…">' + esc(draf) + '</textarea><button class="btn utama" type="submit">Tanya</button></form>' +
      '<div class="kecil redup">Nama customer tidak dikirim ke AI dan nama sales disamarkan. Jangan menulis data rahasia di pertanyaan. AI bisa keliru, cocokkan dengan laporan.</div></div>';
    if (this.sibuk) $$('[data-cepat], form button, [data-ulang], [data-bersih]', p).forEach(function (b) { b.disabled = true; });
    var i = $('.ai-i', p), akhir = $$('.ai-t', i).pop(); if (akhir) i.scrollTop = akhir.offsetTop - i.offsetTop - 8;
  },
  tanya: function (teks) {
    teks = String(teks || '').trim(); if (!teks || this.sibuk || !this.id) return;
    var self = this, id = this.id, l = this.daftar(), def = Halaman[id], m = def.muat(Router.ctx ? Router.ctx.q : {})[0], s = st(id), layar = {}, x = { t: teks };
    this.LAYAR.forEach(function (k) { if (s[k]) layar[k] = s[k]; });
    var riwayat = l.filter(function (y) { return y.d; }).slice(-4).map(function (y) { return { t: y.t, j: y.d.jawaban.concat(y.d.langkah).join(' ') }; });
    l.push(x); this.sibuk = true; var ta = $('#panel-ai textarea'); if (ta) ta.value = ''; this.gambar();
    T('ai.tanya', { hal: id, filter: m[1], layar: layar, tanya: teks, riwayat: riwayat }).then(function (d) { x.d = d; }, function (e) { x.galat = e.message; }).then(function () { self.sibuk = false; if (self.terbuka() && self.id) self.gambar(); });
  },
  pasang: function () {
    var self = this, p = $('#panel-ai');
    $('#btn-tanya').onclick = function () { if (self.terbuka()) self.tutup(); else self.buka(); };
    p.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-tutup-ai')) { self.tutup(); $('#btn-tanya').focus(); }
      else if (b.hasAttribute('data-cepat')) self.tanya(b.textContent);
      else if (b.hasAttribute('data-bersih')) { self.obrolan[self.id] = []; self.gambar(); }
      else if (b.hasAttribute('data-ulang')) { var x = self.daftar().pop(); self.gambar(); self.tanya(x.t); }
    });
    p.addEventListener('submit', function (e) { e.preventDefault(); self.tanya($('textarea', p).value); });
    p.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { self.tutup(); $('#btn-tanya').focus(); }
      else if (e.key === 'Enter' && !e.shiftKey && e.target.tagName === 'TEXTAREA') { e.preventDefault(); self.tanya(e.target.value); }
    });
  }
};
TanyaAi.pasang();
