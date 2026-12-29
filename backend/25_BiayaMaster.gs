/**
 * BIAYA & HARGA KATALOG — layar pengisian HPP dan harga standar per peran.
 *   Melihat halaman  : Superadmin, Admin, Direktur, Manajer Teknis, Manajer Sales, Finance
 *   Mengubah HPP     : Superadmin, Admin, Direktur, Manajer Teknis
 *   Mengubah harga   : Superadmin, Admin, Direktur
 *   Melihat harga jual & batas bawah: semua di atas KECUALI Manajer Teknis (hanya HPP & data teknis).
 * Simpan massal = 1 panggilan; nilai yang diisi di v4 tidak ditimpa migrasi ulang (JAGA_BILA_ISI).
 */
var PERAN_BIAYA = ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_TEKNIS', 'MANAGER_SALES', 'FINANCE'];
var PERAN_UBAH_HPP = ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_TEKNIS'];
var PERAN_UBAH_HARGA = ['SUPERADMIN', 'ADMIN', 'DIREKTUR'];
var PERAN_LIHAT_HARGA_KATALOG = ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'FINANCE'];

function hakBiaya_(u) {
  return { hpp: punyaPeran_(u, PERAN_UBAH_HPP), harga: punyaPeran_(u, PERAN_UBAH_HARGA), lihatHarga: punyaPeran_(u, PERAN_LIHAT_HARGA_KATALOG) };
}

/* tabel katalog: kunci singkat → { tab, pk, kolom HPP, kolom harga } */
var TABEL_BIAYA = {
  param: { tab: 'M_Parameter', pk: 'ID_Parameter', hpp: 'HPP', harga: 'Harga_Standar', jejak: true },
  paket: { tab: 'M_Paket_Jasa', pk: 'ID_Paket', hpp: 'HPP', harga: 'Harga_Standar' },
  komp: { tab: 'M_Komponen_Biaya', pk: 'Kode', hpp: 'Tarif_HPP', harga: 'Harga_Jual_Standar' }
};
/**
 * Partikulat emisi tercatat dengan beberapa ID (nama berbeda per regulasi). Harganya cukup diisi satu kali:
 * satu untuk 'partikulat' (tanpa isokinetik) dan satu untuk 'iso' (harga gabungan partikulat + isokinetik + pendukung).
 */
var NAMA_GRUP_ISO = { partikulat: ['Partikulat emisi, tanpa isokinetik', 'Satu harga untuk semua regulasi emisi cerobong'], iso: ['Partikulat emisi, isokinetik', 'Satu harga: sudah termasuk partikulat, Persen Isokinetik, dan semua parameter pendukung'] };
function grupIso_(r) { var p = peranIso_(r); return NAMA_GRUP_ISO[p] ? p : ''; }
/** Salin HPP atau harga standar yang baru diubah ke parameter lain di grup yang sama. */
function sebarHargaIso_(r, patch, u) {
  var g = grupIso_(r), isi = {}; if (!g) return;
  ['HPP', 'Harga_Standar'].forEach(function (k) { if (k in patch) isi[k] = patch[k]; });
  if (!Object.keys(isi).length) return;
  isi.Diperbarui_Oleh = u.nama; isi.Diperbarui_Pada = sekarang_();
  DB.all('M_Parameter').forEach(function (x) { if (x.ID_Parameter !== r.ID_Parameter && grupIso_(x) === g) DB.update('M_Parameter', x.ID_Parameter, isi); });
}
/** Gabungkan baris satu grup menjadi satu baris isian. */
function gabungIso_(rows) {
  var ada = {};
  return rows.filter(function (r) {
    var g = r.grup, a = ada[g]; if (!g) return true;
    if (!a) { ada[g] = r; r.nama = NAMA_GRUP_ISO[g][0]; r.ket = NAMA_GRUP_ISO[g][1]; return true; }
    ['hpp', 'harga'].forEach(function (k) { if (r[k] > 0 && !(a[k] >= r[k])) a[k] = r[k]; });
    a.nReg += r.nReg; r.mat.forEach(function (m) { if (a.mat.indexOf(m) < 0) a.mat.push(m); });
    return false;
  });
}
function angkaKosong_(v) { return v === '' || v === null || v === undefined ? '' : nomor_(v); }

aksi('biaya.list', { cache: true, roles: PERAN_BIAYA, fn: function (ctx) {
  var u = ctx.user, hak = hakBiaya_(u), lh = hak.lihatHarga;
  var regMat = {}, matNama = {}, parMat = {}, parReg = {}, bukanDukung = {};
  DB.all('M_Matriks').forEach(function (m) { matNama[teks_(m.Kode_Matriks)] = m.Nama_Matriks; });
  DB.all('M_Regulasi').forEach(function (r) { regMat[teks_(r.ID_Regulasi)] = teks_(r.Kode_Matriks); });
  DB.all('M_Regulasi_Parameter').forEach(function (r) {
    var id = teks_(r.ID_Parameter), m = regMat[teks_(r.ID_Regulasi)];
    parReg[id] = (parReg[id] || 0) + 1; if (teks_(r.Wajib) !== 'Pendukung') bukanDukung[id] = 1;
    if (m) (parMat[id] = parMat[id] || {})[m] = 1;
  });
  var harga = function (v) { return lh ? angkaKosong_(v) : undefined; };
  return {
    hak: hak, cfg: lh ? cfgRab_() : null,
    matriks: Object.keys(matNama).map(function (k) { return [k, matNama[k]]; }),
    param: gabungIso_(DB.all('M_Parameter').filter(function (r) { return teks_(r.ID_Parameter); }).map(function (r) {
      var id = teks_(r.ID_Parameter);
      return { id: id, nama: r.Nama_Parameter, ket: [r.Satuan, r.Metode_Analisis].filter(Boolean).join(' · '), akr: teks_(r.Terakreditasi) === 'Y', ins: teks_(r.Insitu) === 'Y',
        pel: teks_(r.Pelaksana), lab: teks_(r.Lab_Subkon), aktif: teks_(r.Aktif) || 'Y', hpp: angkaKosong_(r.HPP), harga: harga(r.Harga_Standar),
        mat: Object.keys(parMat[id] || {}), nReg: parReg[id] || 0, oleh: teks_(r.Diperbarui_Oleh), pada: teks_(r.Diperbarui_Pada),
        grup: grupIso_(r), dukung: !!parReg[id] && !bukanDukung[id] };
    })),
    paket: DB.all('M_Paket_Jasa').filter(function (r) { return teks_(r.ID_Paket); }).map(function (r) {
      return { id: teks_(r.ID_Paket), nama: r.Nama_Paket, ket: [r.Kategori_CRM ? 'Kategori ' + r.Kategori_CRM : '', r.Satuan].filter(Boolean).join(' · '), aktif: teks_(r.Aktif) || 'Y',
        hpp: angkaKosong_(r.HPP), harga: harga(r.Harga_Standar) };
    }),
    komp: DB.all('M_Komponen_Biaya').filter(function (r) { return teks_(r.Kode) && (lh || r.Kelompok !== 'Lain-lain'); }).map(function (r) {
      return { id: teks_(r.Kode), nama: r.Nama, ket: [r.Kelompok, [r.Satuan_1, r.Satuan_2].filter(Boolean).join(' / ')].filter(Boolean).join(' · '), aktif: teks_(r.Aktif) || 'Y',
        hpp: angkaKosong_(r.Tarif_HPP), harga: harga(r.Harga_Jual_Standar), persen: teks_(r.Tipe) === 'Persen' };
    })
  };
} });

aksi('biaya.simpan', { tulis: true, roles: PERAN_BIAYA, fn: function (ctx, p) {
  var u = ctx.user, hak = hakBiaya_(u), daftar = (p && p.ubah) || [], ts = sekarang_(), n = 0, ringkas = [];
  if (!daftar.length) throw tolak_('Tidak ada perubahan.');
  if (daftar.length > 1000) throw tolak_('Maksimal 1000 perubahan sekali simpan.');
  daftar.forEach(function (x) {
    var T = TABEL_BIAYA[x.tabel]; if (!T) throw tolak_('Tabel tidak dikenal.');
    var id = teks_(x.id), r = DB.get(T.tab, id); if (!r) throw tolak_('Data ' + id + ' tidak ditemukan. Muat ulang halaman.');
    var patch = {};
    ['hpp', 'harga'].forEach(function (f) {
      if (!(f in x)) return;
      if (f === 'hpp' && !hak.hpp) throw galat_('FORBIDDEN', 'Peran Anda tidak boleh mengubah HPP.');
      if (f === 'harga' && !hak.harga) throw galat_('FORBIDDEN', 'Peran Anda tidak boleh mengubah harga standar.');
      var v = x[f] === '' || x[f] === null ? '' : Number(x[f]);
      if (v !== '' && (isNaN(v) || v < 0)) throw tolak_('Nilai ' + (f === 'hpp' ? 'HPP' : 'harga') + ' untuk ' + (r.Nama_Parameter || r.Nama_Paket || r.Nama || id) + ' tidak valid.');
      if (v !== '') v = Math.round(v * 100) / 100;
      if (String(r[T[f]]) !== String(v)) { patch[T[f]] = v; ringkas.push(id + ' ' + (f === 'hpp' ? 'HPP' : 'harga') + ' ' + (r[T[f]] === '' ? '-' : r[T[f]]) + '→' + (v === '' ? '-' : v)); }
    });
    if (!Object.keys(patch).length) return;
    if (T.jejak) { patch.Diperbarui_Oleh = u.nama; patch.Diperbarui_Pada = ts; }
    DB.update(T.tab, id, patch); n++;
    if (x.tabel === 'param') sebarHargaIso_(r, patch, u);
  });
  if (n) catat_(u.email, 'Ubah biaya katalog (' + n + ' baris): ' + ringkas.slice(0, 15).join('; ') + (ringkas.length > 15 ? '; dll.' : ''));
  return { pesan: n ? n + ' data biaya disimpan. Batas bawah penawaran langsung memakai nilai baru.' : 'Tidak ada nilai yang berubah.', n: n };
} });
