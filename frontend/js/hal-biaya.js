/* BIAYA & HARGA KATALOG — isi HPP (dan harga standar) per parameter, paket jasa, dan komponen biaya.
 * Hak per peran dikirim server (biaya.list → hak). Manajer Teknis hanya melihat & mengisi HPP (tanpa harga jual).
 * Ketikan disimpan di memori halaman; semua perubahan dikirim sekali (1 panggilan) lewat tombol Simpan. */
aksiBaca('biaya.list');

var TAB_BIAYA = [['param', 'Parameter uji'], ['paket', 'Paket jasa'], ['komp', 'Komponen biaya']];
function angkaIsi(v) { return v === '' || v === null || v === undefined || Number(v) === 0 ? '' : Math.round(Number(v)).toLocaleString('id-ID'); }

var Biaya = {
  s: function () { return st('biaya', { tab: 'param', cari: '', mat: 'ALL', isi: 'ALL', ubah: {} }); },
  nilai: function (s, tab, r, f) { var u = s.ubah[tab + '|' + r.id]; return u && (f in u) ? u[f] : r[f]; },
  batas: function (D, hpp, persen) {
    var c = D.cfg; if (!c || persen || !(hpp > 0)) return 0;
    var d = (1 - c.PPH_PERSEN / 100) * (1 - c.MARGIN_MIN / 100 - c.FEE_DEFAULT_PERSEN / 100);
    return d > 0 ? Math.ceil(hpp / d / 1000) * 1000 : 0;
  },
  margin: function (D, hpp, harga, persen) {
    var c = D.cfg; if (!c || persen || !(hpp > 0) || !(harga > 0)) return null;
    return Math.round((1 - c.FEE_DEFAULT_PERSEN / 100 - hpp / (harga * (1 - c.PPH_PERSEN / 100))) * 1000) / 10;
  },
  htmlHitung: function (D, s, tab, r) {
    var hpp = Biaya.nilai(s, tab, r, 'hpp'), harga = Biaya.nilai(s, tab, r, 'harga'), bb = Biaya.batas(D, hpp, r.persen), m = Biaya.margin(D, hpp, harga, r.persen);
    return { bb: bb ? rp(bb) : '<span class="redup">-</span>',
      m: m === null ? '<span class="redup">-</span>' : '<b style="color:var(--' + (m >= D.cfg.MARGIN_MIN ? 'hijau' : m >= batasMargin_(2, D.cfg) ? 'kuning' : 'merah') + ')">' + String(m).replace('.', ',') + '%</b>' };
  },
  jumlahUbah: function (s) { return Object.keys(s.ubah).length; }
};

Router.daftar('biaya', {
  muat: function () { return [['biaya.list', {}]]; },
  render: function (ctx) {
    var s = Biaya.s();
    return Q('biaya.list', {}).then(function (D) {
      if (ctx.basi()) return;
      var hak = D.hak, lh = hak.lihatHarga, tab = s.tab, semua = D[tab] || [];
      var kosong = function (r) { if (r.dukung) return false; var v = Biaya.nilai(s, tab, r, 'hpp'); return v === '' || !(Number(v) > 0); };                  // pendukung emisi memang tanpa HPP
      var n = {}; TAB_BIAYA.forEach(function (t) { n[t[0]] = (D[t[0]] || []).length; });
      var baris = semua.filter(function (r) {
        if (s.mat !== 'ALL' && tab === 'param' && r.mat.indexOf(s.mat) < 0) return false;
        if (s.isi === 'KOSONG' && !kosong(r)) return false;
        if (s.isi === 'ISI' && kosong(r)) return false;
        return cocokCari(r, s.cari, ['nama', 'id', 'ket', 'pel', 'lab']);
      });
      var terisi = semua.filter(function (r) { return !kosong(r); }).length;
      var peran = hak.harga ? 'Anda bisa mengubah <b>HPP</b> dan <b>harga standar</b>.' : hak.hpp ? 'Anda bisa mengisi <b>HPP</b>.' + (lh ? ' Harga standar hanya bisa diubah Direktur/Admin.' : '') : 'Halaman ini hanya untuk dilihat.';
      var html = '<div class="kartu isi" style="margin-bottom:14px"><div class="baris antara" style="flex-wrap:wrap;gap:8px"><div><div class="tebal">Biaya katalog untuk RAB</div>' +
        '<div class="kecil redup">' + peran + ' HPP dipakai untuk menghitung batas bawah dan margin di setiap penawaran.' +
        (lh && D.cfg ? ' Batas bawah = margin minimal ' + D.cfg.MARGIN_MIN + '% setelah PPh ' + D.cfg.PPH_PERSEN + '%' + (D.cfg.FEE_DEFAULT_PERSEN ? ' dan fee ' + D.cfg.FEE_DEFAULT_PERSEN + '%' : '') + '.' : '') + '</div></div>' +
        '<div class="kecil"><b>' + terisi + '</b> dari ' + semua.length + ' ' + TAB_BIAYA.filter(function (t) { return t[0] === tab; })[0][1].toLowerCase() + ' sudah ber-HPP</div></div></div>';
      html += '<div style="margin-bottom:12px">' + pilPil(TAB_BIAYA.map(function (t) { return [t[0], t[1], n[t[0]]]; }), tab, 'tab') + '</div>';
      html += '<div class="alat"><div class="cari">' + ikon('cari') + '<input class="in" data-cari placeholder="Cari nama, kode, metode..." value="' + esc(s.cari) + '"></div>' +
        (tab === 'param' ? '<select class="in ringkas" data-f="mat">' + UI.pilihan([['ALL', 'Semua matriks']].concat(D.matriks), s.mat) + '</select>' : '') +
        '<select class="in ringkas" data-f="isi">' + UI.pilihan([['ALL', 'Semua'], ['KOSONG', 'HPP belum diisi'], ['ISI', 'HPP sudah diisi']], s.isi) + '</select></div>';
      var kepala = ['Item'].concat(lh ? ['Harga standar'] : [], ['HPP'], lh ? ['Batas bawah', 'Margin di harga standar'] : []);
      html += UI.tabelBertahap(ctx, 'utama', baris, function (r) {
        var k = tab + '|' + r.id, u = s.ubah[k] || {}, hit = lh ? Biaya.htmlHitung(D, s, tab, r) : null, sfx = r.persen ? ' %' : '';
        var sel = function (f, boleh) {
          var v = Biaya.nilai(s, tab, r, f);
          if (!boleh) return v === '' ? '<span class="redup">-</span>' : (r.persen ? v + '%' : rp(v));
          return '<input class="in angka-biaya' + (f in u ? ' diubah' : '') + '" inputmode="numeric" data-ed="' + esc(k) + '|' + f + '" value="' + angkaIsi(v) + '" placeholder="' + (f === 'hpp' ? 'isi HPP' : 'belum ada') + '">' + (sfx ? '<span class="kecil redup">' + sfx + '</span>' : '');
        };
        var tanda = (r.aktif === 'Usulan' ? ' <span class="lencana kuning">usulan</span>' : r.aktif === 'N' || r.aktif === 'TIDAK' ? ' <span class="lencana">nonaktif</span>' : '') + (r.akr ? ' <span class="lencana hijau">KAN</span>' : '') + (r.lab ? ' <span class="lencana">subkon</span>' : '') +
          (r.grup === 'iso' ? ' <span class="lencana biru">isokinetik</span>' : r.grup ? ' <span class="lencana">tanpa isokinetik</span>' : '') + (r.dukung ? ' <span class="lencana hijau">pendukung, tanpa harga</span>' : '');
        return '<tr data-baris="' + esc(k) + '"><td><div class="judul">' + esc(r.nama || r.id) + tanda + '</div><div class="sub"><span class="mono">' + esc(r.id) + '</span>' + (r.ket ? ' · ' + esc(r.ket) : '') +
          (r.nReg !== undefined ? ' · dipakai ' + r.nReg + ' regulasi' : '') + (r.oleh && !/impor/i.test(r.oleh) ? ' · diubah ' + esc(r.oleh) : '') + '</div></td>' +
          (lh ? '<td data-l="Harga standar">' + sel('harga', hak.harga) + '</td>' : '') +
          '<td data-l="HPP">' + sel('hpp', hak.hpp) + '</td>' +
          (lh ? '<td data-l="Batas bawah" data-bb="' + esc(k) + '">' + hit.bb + '</td><td data-l="Margin" data-mg="' + esc(k) + '">' + hit.m + '</td>' : '') + '</tr>';
      }, kepala, { kosong: 'Tidak ada data yang cocok.' });
      var nU = Biaya.jumlahUbah(s);
      html += '<div class="bilah-simpan" data-bilah' + (nU ? '' : ' hidden') + '><span data-n-ubah>' + nU + ' perubahan belum disimpan</span>' +
        '<button class="btn" data-aksi="batal-biaya">Batalkan</button><button class="btn utama" data-aksi="simpan-biaya">' + ikon('cek') + ' Simpan</button></div>';
      ctx.el.innerHTML = html;
      pasangAlat(ctx, s);

      var asli = {}; ['param', 'paket', 'komp'].forEach(function (t) { (D[t] || []).forEach(function (r) { asli[t + '|' + r.id] = r; }); });
      var segarBilah = function () { var nn = Biaya.jumlahUbah(s), b = $('[data-bilah]', ctx.el); b.hidden = !nn; $('[data-n-ubah]', b).textContent = nn + ' perubahan belum disimpan'; };
      ctx.on('input', 'input[data-ed]', function (inp) {
        var p = inp.getAttribute('data-ed').split('|'), k = p[0] + '|' + p[1], f = p[2], r = asli[k];
        var v = inp.value.replace(/[^\d]/g, ''); v = v === '' ? '' : Number(v);
        inp.value = angkaIsi(v);
        var awal = r[f] === '' || r[f] === null || r[f] === undefined || Number(r[f]) === 0 ? '' : Math.round(Number(r[f]));
        var u = s.ubah[k] = s.ubah[k] || {};
        if (String(v) === String(awal)) { delete u[f]; if (!Object.keys(u).length) delete s.ubah[k]; } else u[f] = v;
        inp.classList.toggle('diubah', f in (s.ubah[k] || {}));
        if (lh) { var hit = Biaya.htmlHitung(D, s, p[0], r), bb = $('[data-bb="' + k + '"]', ctx.el), mg = $('[data-mg="' + k + '"]', ctx.el); if (bb) bb.innerHTML = hit.bb; if (mg) mg.innerHTML = hit.m; }
        segarBilah();
      });
      ctx.aksi('batal-biaya', function () { s.ubah = {}; ctx.muatUlang(); });
      ctx.aksi('simpan-biaya', function (_, btn) {
        var daftar = Object.keys(s.ubah).map(function (k) { var p = k.split('|'), o = { tabel: p[0], id: p.slice(1).join('|') }; Object.keys(s.ubah[k]).forEach(function (f) { o[f] = s.ubah[k][f]; }); return o; });
        UI.proses(btn, function () { return T('biaya.simpan', { ubah: daftar }, { sesudah: [['biaya.list', {}]] }); })
          .then(function (r) { s.ubah = {}; UI.toast(r.pesan, 'ok'); ctx.muatUlang(); }, function (e) { UI.galat(e); });
      });
    });
  }
});

window.addEventListener('beforeunload', function (e) { var s = HST.biaya; if (s && s.ubah && Object.keys(s.ubah).length) { e.preventDefault(); e.returnValue = ''; } });
