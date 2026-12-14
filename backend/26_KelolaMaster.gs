/**
 * MASTER DATA (setara menu Master Data EkalabRAB) — grid per tab, tambah baris, kenaikan massal, impor/ekspor Excel
 * (berkas dibaca di peramban, server hanya menerima baris), parameter per regulasi, dan usulan parameter dari sales.
 *   Lihat          : PERAN_BIAYA (Superadmin, Admin, Direktur, Manajer Teknis, Manajer Sales, Finance)
 *   Ubah teknis+HPP: PERAN_UBAH_HPP (Superadmin, Admin, Direktur, Manajer Teknis)
 *   Ubah harga jual & ketentuan penawaran: PERAN_UBAH_HARGA (Superadmin, Admin, Direktur)
 *   Manajer Teknis tidak menerima kolom harga jual dan komponen fee (Lain-lain).
 */
var KELOLA_MASTER = {
  M_Parameter: { judul: 'Parameter & HPP', key: 'ID_Parameter', awalan: 'PAR', nama: 'Nama_Parameter', harga: ['Harga_Standar'], ro: ['Sumber', 'Diperbarui_Oleh', 'Diperbarui_Pada'], sembunyi: ['Kunci_Impor'] },
  M_Regulasi: { judul: 'Regulasi', key: 'ID_Regulasi', awalan: 'REG', nama: 'Judul_Regulasi', ro: ['Status_Impor'] },
  M_Matriks: { judul: 'Matriks', key: 'Kode_Matriks', manual: true, nama: 'Nama_Matriks' },
  M_Paket_Jasa: { judul: 'Paket Jasa', key: 'ID_Paket', awalan: 'PJ', nama: 'Nama_Paket', harga: ['Harga_Standar'] },
  M_Komponen_Biaya: { judul: 'Komponen Biaya', key: 'Kode', manual: true, nama: 'Nama', harga: ['Harga_Jual_Standar'] },
  M_Ketentuan: { judul: 'Ketentuan', key: 'ID', awalan: 'KET', nama: 'Teks', komersial: true },
  M_Lab_Subkon: { judul: 'Lab Subkon', key: 'ID', awalan: 'LAB', nama: 'Nama_Lab' },
  Usulan_Parameter: { judul: 'Usulan Parameter', key: 'ID', baca: true }
};
var KOLOM_ANGKA_MASTER = ['HPP', 'Harga_Standar', 'Tarif_HPP', 'Harga_Jual_Standar', 'Siklus_Bulan', 'Lama_Uji_Hari', 'Urutan'];

function hakMaster_(u) { var h = hakBiaya_(u); h.teknis = h.hpp; return h; }
function konfMaster_(tabel) { var k = KELOLA_MASTER[tabel]; if (!k) throw tolak_('Tabel master tidak dikenal.'); return k; }
function kolomMaster_(tabel, hak) {
  var k = konfMaster_(tabel), semua = SKEMA[tabel].kolom.slice();
  try { muatTabel_(tabel).head.forEach(function (h) { if (h && semua.indexOf(h) < 0) semua.push(h); }); } catch (e) { }
  return semua.filter(function (c) { return (k.sembunyi || []).indexOf(c) < 0 && (hak.lihatHarga || (k.harga || []).indexOf(c) < 0); });
}
function bolehUbahKolom_(tabel, kol, hak) {
  var k = konfMaster_(tabel);
  if (k.baca || (k.ro || []).indexOf(kol) > -1) return false;
  if ((k.harga || []).indexOf(kol) > -1 || k.komersial) return hak.harga;
  return hak.teknis;
}
function barisTampakMaster_(tabel, r, hak) { return hak.lihatHarga || tabel !== 'M_Komponen_Biaya' || r.Kelompok !== 'Lain-lain'; }

aksi('master.tabel', { cache: true, roles: PERAN_BIAYA, fn: function (ctx, p) {
  var hak = hakMaster_(ctx.user), tabel = teks_(p.tabel) || 'M_Parameter', k = konfMaster_(tabel), kol = kolomMaster_(tabel, hak);
  var rows = DB.all(tabel).filter(function (r) { return barisTampakMaster_(tabel, r, hak); }).map(function (r) { var o = {}; kol.forEach(function (c) { o[c] = r[c] === undefined ? '' : r[c]; }); return o; });
  if (tabel === 'Usulan_Parameter') rows.reverse();
  return { tabel: tabel, key: k.key, manual: !!k.manual, kolom: kol, ubah: kol.filter(function (c) { return bolehUbahKolom_(tabel, c, hak); }),
    tambah: !k.baca && (k.komersial ? hak.harga : hak.teknis), angka: KOLOM_ANGKA_MASTER, hak: hak, rows: rows,
    tabs: Object.keys(KELOLA_MASTER).map(function (t) { return [t, KELOLA_MASTER[t].judul]; }) };
} });

aksi('master.simpan', { tulis: true, roles: PERAN_BIAYA, fn: function (ctx, p) {
  var u = ctx.user, hak = hakMaster_(u), tabel = teks_(p.tabel), k = konfMaster_(tabel), rows = p.rows || [], ts = sekarang_(), upd = 0, baru = [];
  if (k.baca) throw tolak_('Tab ini tidak bisa diubah langsung.');
  if (!rows.length) throw tolak_('Tidak ada perubahan.');
  if (rows.length > 2000) throw tolak_('Maksimal 2000 baris sekali simpan.');
  var kol = SKEMA[tabel].kolom, dipakai = {};
  rows.forEach(function (src, n) {
    var id = teks_(src[k.key]), lama = id ? DB.get(tabel, id) : null, patch = {}, label = teks_(src[k.nama]) || id || ('baris ' + (n + 1));
    kol.forEach(function (c) {
      if (c === k.key || !(c in src) || !bolehUbahKolom_(tabel, c, hak)) return;
      var v = src[c];
      if (KOLOM_ANGKA_MASTER.indexOf(c) > -1) {
        v = v === '' || v === null || v === undefined ? '' : typeof v === 'number' ? v : Number(String(v).replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.'));
        if (v !== '' && (isNaN(v) || v < 0)) throw tolak_('Kolom ' + c.replace(/_/g, ' ') + ' pada "' + label + '" harus angka ≥ 0.');
      } else v = teks_(v);
      if (!lama || String(lama[c]) !== String(v)) patch[c] = v;
    });
    if (lama) {
      if (!Object.keys(patch).length) return;
      if (tabel === 'M_Parameter') { patch.Diperbarui_Oleh = u.nama; patch.Diperbarui_Pada = ts; }
      DB.update(tabel, id, patch); upd++; return;
    }
    // baris baru
    if (!(k.komersial ? hak.harga : hak.teknis)) throw galat_('FORBIDDEN', 'Peran Anda tidak boleh menambah data di tab ' + k.judul + '.');
    if (!teks_(src[k.nama])) throw tolak_('Baris baru di tab ' + k.judul + ' wajib mengisi ' + k.nama.replace(/_/g, ' ') + '.');
    if (k.manual) { if (!id) throw tolak_('Baris baru wajib mengisi ' + k.key.replace(/_/g, ' ') + '.'); }
    else if (!id) id = k.awalan + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
    if (dipakai[id]) throw tolak_('Kode ' + id + ' dobel.'); dipakai[id] = 1;
    var o = {}; kol.forEach(function (c) { o[c] = ''; }); Object.keys(patch).forEach(function (c) { o[c] = patch[c]; });
    o[k.key] = id;
    if ('Aktif' in o && !o.Aktif) o.Aktif = 'Y';
    if (tabel === 'M_Parameter') { o.Sumber = 'v4'; o.Diperbarui_Oleh = u.nama; o.Diperbarui_Pada = ts; }
    baru.push(o);
  });
  if (baru.length) DB.insert(tabel, baru);
  catat_(u.email, 'Master ' + k.judul + ': ' + upd + ' diperbarui, ' + baru.length + ' baru');
  return { pesan: 'Tersimpan: ' + upd + ' diperbarui, ' + baru.length + ' baru.', diperbarui: upd, baru: baru.length };
} });

/** Kenaikan / penurunan massal (%) HPP atau harga standar parameter. Dibulatkan ke atas per Rp 500. */
aksi('master.naikMassal', { tulis: true, roles: PERAN_BIAYA, fn: function (ctx, p) {
  var u = ctx.user, hak = hakMaster_(u), kolom = teks_(p.kolom), persen = Number(p.persen), ids = p.ids || [], n = 0, ts = sekarang_();
  if (['HPP', 'Harga_Standar'].indexOf(kolom) < 0) throw tolak_('Kolom tidak dikenal.');
  if (!bolehUbahKolom_('M_Parameter', kolom, hak)) throw galat_('FORBIDDEN', 'Peran Anda tidak boleh mengubah ' + kolom.replace(/_/g, ' ') + '.');
  if (isNaN(persen) || !persen || persen < -90 || persen > 500) throw tolak_('Isi persen antara -90 dan 500.');
  ids.forEach(function (id) {
    var r = DB.get('M_Parameter', teks_(id)); if (!r || !(nomor_(r[kolom]) > 0)) return;
    var v = Math.ceil(nomor_(r[kolom]) * (1 + persen / 100) / 500) * 500, patch = { Diperbarui_Oleh: u.nama, Diperbarui_Pada: ts }; patch[kolom] = v;
    DB.update('M_Parameter', r.ID_Parameter, patch); n++;
  });
  catat_(u.email, 'Kenaikan massal ' + kolom + ' ' + persen + '% untuk ' + n + ' parameter');
  return { pesan: n + ' parameter diperbarui (' + (persen > 0 ? '+' : '') + persen + '%).', diperbarui: n };
} });

aksi('master.regParam', { roles: PERAN_BIAYA, fn: function (ctx, p) {
  var id = teks_(p.id), par = {};
  DB.all('M_Parameter').forEach(function (r) { par[teks_(r.ID_Parameter)] = r; });
  return DB.all('M_Regulasi_Parameter').filter(function (r) { return teks_(r.ID_Regulasi) === id; }).sort(function (a, b) { return nomor_(a.Urutan) - nomor_(b.Urutan); }).map(function (r) {
    var m = par[teks_(r.ID_Parameter)] || {};
    return { ID_Parameter: teks_(r.ID_Parameter), Nama_Parameter: m.Nama_Parameter || r.ID_Parameter, Satuan: m.Satuan || '', Waktu_Pengukuran: teks_(r.Waktu_Pengukuran), Baku_Mutu: teks_(r.Baku_Mutu), Wajib: teks_(r.Wajib) || 'Opsional' };
  });
} });

aksi('master.simpanRegParam', { tulis: true, roles: PERAN_UBAH_HPP, fn: function (ctx, p) {
  var id = teks_(p.id), reg = DB.get('M_Regulasi', id); if (!reg) throw tolak_('Regulasi tidak ditemukan.');
  var seen = {}, rows = (p.rows || []).filter(function (r) { var k = teks_(r.ID_Parameter); if (!k || seen[k] || !DB.get('M_Parameter', k)) return false; seen[k] = 1; return true; });
  DB.hapusBila('M_Regulasi_Parameter', function (r) { return teks_(r.ID_Regulasi) === id; });
  DB.insert('M_Regulasi_Parameter', rows.map(function (r, i) { return { ID_Regulasi: id, ID_Parameter: teks_(r.ID_Parameter), Urutan: i + 1, Waktu_Pengukuran: teks_(r.Waktu_Pengukuran), Baku_Mutu: teks_(r.Baku_Mutu), Wajib: teks_(r.Wajib) === 'Y' ? 'Y' : 'Opsional' }; }));
  catat_(ctx.user.email, 'Parameter regulasi ' + (reg.Nama_Sheet_LHU || id) + ': ' + rows.length + ' parameter');
  return { pesan: 'Parameter regulasi disimpan (' + rows.length + ' parameter).', n: rows.length };
} });

/* ---------- usulan parameter: sales mengusulkan dari editor, Manajer Teknis memverifikasi ---------- */
aksi('pen.usulParam', { tulis: true, roles: PERAN_RAB, fn: function (ctx, p) {
  var u = ctx.user, nama = teks_(p.nama);
  if (!nama) throw galat_('VALIDATION', 'Nama parameter wajib diisi.', { nama: 'Wajib diisi.' });
  var sama = DB.find('M_Parameter', function (r) { return teks_(r.Nama_Parameter).toLowerCase() === nama.toLowerCase() && teks_(r.Satuan).toLowerCase() === teks_(p.satuan).toLowerCase(); });
  if (sama) return { pesan: 'Parameter "' + nama + '" sudah ada di master.', id: teks_(sama.ID_Parameter), ada: true };
  var idPar = 'PAR-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase(), ts = sekarang_();
  DB.insert('M_Parameter', [{ ID_Parameter: idPar, Nama_Parameter: nama, Satuan: teks_(p.satuan), Metode_Analisis: teks_(p.metode), Terakreditasi: 'N', Insitu: 'N', Pelaksana: '', Lab_Subkon: '', HPP: '', Harga_Standar: nomor_(p.harga) || '',
    Lama_Uji_Hari: '', Sumber: 'Usulan', Aktif: 'Usulan', Diperbarui_Oleh: u.nama, Diperbarui_Pada: ts, Kunci_Impor: '' }]);
  DB.insert('Usulan_Parameter', [{ ID: 'USL-' + Date.now(), Tanggal: ts, Pengusul: u.nama, Nama_Parameter: nama, Regulasi_Terkait: teks_(p.regulasi), Satuan: teks_(p.satuan), Metode: teks_(p.metode), Alasan: teks_(p.alasan),
    Status: 'Menunggu', Diverifikasi_Oleh: '', Catatan_Teknis: '', ID_Parameter_Baru: idPar }]);
  catat_(u.email, 'Usulan parameter baru: ' + nama);
  return { pesan: 'Usulan terkirim ke Manajer Teknis. Parameter sudah bisa dipakai di penawaran ini (ditandai belum terverifikasi).', id: idPar };
} });

aksi('master.verifikasi', { tulis: true, roles: PERAN_UBAH_HPP, fn: function (ctx, p) {
  var u = ctx.user, us = DB.get('Usulan_Parameter', teks_(p.id)); if (!us) throw tolak_('Usulan tidak ditemukan.');
  if (teks_(us.Status) !== 'Menunggu') throw tolak_('Usulan ini sudah diputuskan.');
  var setuju = teks_(p.status) === 'Disetujui', par = p.param || {}, idPar = teks_(us.ID_Parameter_Baru);
  if (setuju && !teks_(par.Nama_Parameter)) throw tolak_('Nama parameter wajib diisi.');
  var patch = setuju ? { Nama_Parameter: teks_(par.Nama_Parameter), Satuan: teks_(par.Satuan), Metode_Analisis: teks_(par.Metode_Analisis), Pelaksana: teks_(par.Pelaksana), Lab_Subkon: teks_(par.Lab_Subkon),
    Terakreditasi: teks_(par.Terakreditasi) === 'Y' ? 'Y' : 'N', Aktif: 'Y', Diperbarui_Oleh: u.nama, Diperbarui_Pada: sekarang_() } : { Aktif: 'N', Diperbarui_Oleh: u.nama, Diperbarui_Pada: sekarang_() };
  if (setuju && par.HPP !== undefined && par.HPP !== '') patch.HPP = nomor_(par.HPP);
  if (idPar && DB.get('M_Parameter', idPar)) DB.update('M_Parameter', idPar, patch);
  DB.update('Usulan_Parameter', us.ID, { Status: setuju ? 'Disetujui' : 'Ditolak', Diverifikasi_Oleh: u.nama, Catatan_Teknis: teks_(p.catatan) });
  catat_(u.email, (setuju ? 'Setujui' : 'Tolak') + ' usulan parameter ' + us.Nama_Parameter);
  return { pesan: 'Usulan ' + (setuju ? 'disetujui. Parameter aktif di master.' : 'ditolak.') };
} });
