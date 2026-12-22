/**
 * CAPAIAN PENJUALAN PER SALES — omzet PO Won (DPP) per bulan buku dibandingkan target.
 * Hak lihat: Sales = dirinya sendiri; SPV / Kepala Cabang = dirinya + sales di cabangnya; Manajer Sales ke atas = semua.
 * Satu panggilan membawa 12 bulan sekaligus, jadi ganti bulan / triwulan di layar tidak perlu ke server lagi.
 * Target disimpan di sheet Pengaturan (TARGET_SALES_<tahun>, JSON { email: [12 angka] }), sehingga tidak ada tab baru.
 */
var PERAN_TARGET = PERAN.GLOBAL;

/** Tidak memakai lingkup_(): di sana ADMIN_INPUT/ADMIN_SUPPORT ikut 'global', padahal Sales yang merangkap peran itu tidak boleh melihat omzet rekannya. */
function lingkupCapaian_(u) { return punyaPeran_(u, PERAN.GLOBAL) ? 'global' : punyaPeran_(u, PERAN.CABANG) ? 'cabang' : 'sendiri'; }

/** Peta orang: kunci nama huruf kecil → { nama, email, cabang, aktif, lapangan }. Akun aktif diutamakan bila nama kembar. */
function petaOrang_() {
  var peta = {};
  DB.all('Users').forEach(function (r) {
    var nm = teks_(r.Nama), k = nm.toLowerCase(); if (!nm) return;
    var rr = parsePeran_(r.Role), aktif = rr.indexOf('RESIGN') < 0 && rr.indexOf('NONAKTIF') < 0;
    var lap = aktif && (rr.indexOf('SALES') > -1 || rr.indexOf('SPV_SALES') > -1 || rr.indexOf('SPV') > -1) && k.indexOf('ekalab ') !== 0 && k.indexOf('admin') < 0;
    if (peta[k] && (peta[k].lapangan || (peta[k].aktif && !lap))) return;
    peta[k] = { nama: nm, email: teks_(r.Email).toLowerCase(), cabang: teks_(r.Cabang), aktif: aktif, lapangan: lap };
  });
  return peta;
}
/** kodeCab dipakai hanya untuk nama yang tidak punya akun (data lama). */
function bolehCapaian_(u, lk, nama, orang, kodeCab) {
  if (lk === 'global' || teks_(nama).toLowerCase() === teks_(u.nama).toLowerCase()) return true;
  if (lk !== 'cabang') return false;
  return (orang ? kodeCabang_(orang.cabang) : teks_(kodeCab).toUpperCase() || 'PST') === kodeCabang_(u.cabang);
}
function tahunCapaian_(p) { var t = teks_(p && p.tahun); return /^20\d{2}$/.test(t) ? t : bulanBuku_(new Date()).slice(0, 4); }
function bacaTarget_(tahun) { try { return JSON.parse(pengaturan_('TARGET_SALES_' + tahun, '{}')) || {}; } catch (e) { return {}; } }
function nol12_() { return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; }

aksi('capaian.data', { cache: true, roles: PERAN.SALES_MENU, fn: function (ctx, p) {
  var u = ctx.user, lk = lingkupCapaian_(u), th = tahunCapaian_(p), lalu = String(+th - 1), orang = petaOrang_(), target = bacaTarget_(th), kini = bulanBuku_(new Date()), r = rentangBB_(kini);
  var stat = {}, tahunAda = {}; tahunAda[kini.slice(0, 4)] = 1; tahunAda[th] = 1;
  var init = function (nama) {
    var k = nama.toLowerCase(), o = orang[k];
    return stat[k] = stat[k] || { nama: o ? o.nama : nama, cabang: o ? o.cabang : '', aktif: !!(o && o.lapangan), won: nol12_(), wonN: nol12_(), kirim: nol12_(), kirimN: nol12_(), lostN: nol12_(), lalu: nol12_(),
      target: o && Array.isArray(target[o.email]) ? target[o.email] : null };
  };
  Object.keys(orang).forEach(function (k) { var o = orang[k]; if (o.lapangan && bolehCapaian_(u, lk, o.nama, o)) init(o.nama); });
  if (lk === 'sendiri') init(teks_(u.nama));
  DB.all('Quotations').forEach(function (q) {
    var st = teks_(q.Status_QL); if (!q.QL_ID || (st !== 'Won' && st !== 'Terkirim' && st !== 'Lost')) return;
    var nm = teks_(q.Sales_Name) || 'Tanpa nama sales', o = orang[nm.toLowerCase()];
    if (!bolehCapaian_(u, lk, nm, o, q.Kode_Cabang)) return;
    var bb = bbQL_(q), y = bb.slice(0, 4), m = +bb.slice(5, 7) - 1; if (!(m >= 0 && m < 12)) return;
    if (st === 'Won') tahunAda[y] = 1;
    if (y === lalu && st === 'Won') { init(nm).lalu[m] += omzet_(q); return; }
    if (y !== th) return;
    var s = init(nm);
    if (st === 'Won') { s.won[m] += omzet_(q); s.wonN[m]++; }
    else if (st === 'Terkirim') { s.kirim[m] += omzet_(q); s.kirimN[m]++; }
    else s.lostN[m]++;
  });
  return { tahun: th, kini: kini, mulai: fmtTgl_(r.mulai), selesai: fmtTgl_(r.selesai), tahunAda: Object.keys(tahunAda).sort().reverse(), lingkup: lk, saya: teks_(u.nama),
    cabangSaya: teks_(u.cabang), bolehTarget: punyaPeran_(u, PERAN_TARGET), sales: Object.keys(stat).map(function (k) { return stat[k]; }) };
} });

/** Rincian satu sales: PO Won dan penawaran yang masih menunggu, dalam satu tahun buku. */
aksi('capaian.rinci', { cache: true, roles: PERAN.SALES_MENU, fn: function (ctx, p) {
  var u = ctx.user, lk = lingkupCapaian_(u), th = tahunCapaian_(p), nama = teks_(p.sales) || teks_(u.nama), k = nama.toLowerCase(), o = petaOrang_()[k];
  if (lk === 'sendiri' && k !== teks_(u.nama).toLowerCase()) throw galat_('FORBIDDEN', 'Anda hanya dapat melihat capaian Anda sendiri.');
  if (lk === 'cabang' && o && !bolehCapaian_(u, lk, nama, o)) throw galat_('FORBIDDEN', 'Sales ini di luar cabang Anda.');
  var out = [];
  DB.all('Quotations').forEach(function (q) {
    var st = teks_(q.Status_QL); if (!q.QL_ID || (st !== 'Won' && st !== 'Terkirim')) return;
    if ((teks_(q.Sales_Name) || 'Tanpa nama sales').toLowerCase() !== k || !bolehCapaian_(u, lk, nama, o, q.Kode_Cabang)) return;
    var bb = bbQL_(q); if (bb.slice(0, 4) !== th) return;
    out.push({ id: q.QL_ID, nomor: teks_(q.Nomor_QL), company: teks_(q.Nama_Perusahaan), kategori: KATEGORI[kodeKategori_(q.Kategori_Layanan)] || '', status: st, bulan: +bb.slice(5, 7), dpp: omzet_(q),
      tanggal: isoTgl_(st === 'Won' ? q.Tanggal_Won || q.Timestamp : q.Timestamp) });
  });
  out.sort(function (a, b) { return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : b.dpp - a.dpp; });
  return { sales: o ? o.nama : nama, tahun: th, data: out };
} });

/** p: { tahun, items: [{ sales, bulan: [12 angka rupiah] }] }. Hanya sales yang dikirim yang berubah; semua nol = target dihapus. */
aksi('capaian.targetSimpan', { tulis: true, roles: PERAN_TARGET, fn: function (ctx, p) {
  var th = teks_(p.tahun), items = Array.isArray(p.items) ? p.items : [], orang = petaOrang_(), nama = [];
  if (!/^20\d{2}$/.test(th)) throw tolak_('Tahun target tidak valid.');
  if (!items.length) throw tolak_('Tidak ada target yang diubah.');
  var key = 'TARGET_SALES_' + th, peta = bacaTarget_(th);
  items.forEach(function (it) {
    var o = orang[teks_(it.sales).toLowerCase()];
    if (!o || !o.aktif || !o.email) throw tolak_('Sales "' + teks_(it.sales) + '" tidak ditemukan atau sudah nonaktif.');
    var b = it.bulan;
    if (!Array.isArray(b) || b.length !== 12 || !b.every(function (v) { return typeof v === 'number' && isFinite(v) && v >= 0 && v <= 1e12; })) throw tolak_('Target ' + o.nama + ' harus berupa 12 angka rupiah yang tidak negatif.');
    b = b.map(Math.round);
    if (b.some(function (v) { return v > 0; })) peta[o.email] = b; else delete peta[o.email];
    nama.push(o.nama);
  });
  var isi = JSON.stringify(peta);
  if (isi.length > 45000) throw tolak_('Data target terlalu besar untuk disimpan.');
  if (DB.get('Pengaturan', key)) DB.update('Pengaturan', key, { Setting_Value: isi });
  else DB.insert('Pengaturan', [{ Setting_Key: key, Setting_Value: isi, Keterangan: 'Target omzet DPP per sales tahun buku ' + th + ' (diatur dari menu Capaian Sales)' }]);
  _SET = null;   // pengaturan sudah dimemo saat membaca target lama; tanpa ini, baca _sesudah masih memakai target lama
  catat_(ctx.user.email, 'Atur target penjualan ' + th + ': ' + nama.join(', '));
  return { pesan: 'Target ' + th + ' untuk ' + nama.length + ' sales tersimpan.' };
} });
