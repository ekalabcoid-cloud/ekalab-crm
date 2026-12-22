/* Uji mandiri (tanpa data asli): capaian penjualan per sales — hak lihat, hitungan bulan buku, target.
 * Pakai: node tools/sim/uji-capaian.js */
'use strict';
const S = require('./gas-sim'), path = require('path');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (info ? '  ' + info : '')); if (!ok) gagal++; };

S.jalankanFungsi(ctx, 'setupAplikasi');
const TH = '2025';
ctx.__seed = function () {
  const now = ctx.sekarang_();
  const usr = (Nama, Email, Role, Cabang) => ({ Timestamp: now, Nama, Email, Password: 'rahasia123', Role, Cabang });
  ctx.DB.insert('Users', [usr('Manda', 'mgr@uji.id', 'MANAGER_SALES', 'Pusat'), usr('Seno', 'spv@uji.id', 'SPV_SALES', 'Semarang'), usr('Ani', 'ani@uji.id', 'SALES', 'Semarang'),
    usr('Budi', 'budi@uji.id', 'SALES, ADMIN_INPUT', 'Pusat'), usr('Rudi', 'rudi@uji.id', 'RESIGN', 'Semarang'), usr('Lab', 'lab@uji.id', 'ANALIS', 'Pusat')]);
  let n = 0;
  const ql = (Sales_Name, Status_QL, bb, Nilai_DPP, Kode_Cabang) => ({ QL_ID: 'Q' + (++n), Nomor_QL: 'QL-' + n, Nama_Perusahaan: 'PT ' + n, Kategori_Layanan: '01', Timestamp: '2025-01-10', Tanggal_Won: '2025-01-10', Sales_Name, Status_QL, Bulan_Tutup_Buku: bb, Nilai_DPP, Nilai_Total: Nilai_DPP * 1.11, Kode_Cabang });
  ctx.DB.insert('Quotations', [ql('Ani', 'Won', '2025-01', 100, 'SMG'), ql('ANI ', 'Won', '2025-02', 50, 'SMG'), ql('Ani', 'Terkirim', '2025-02', 70, 'SMG'), ql('Ani', 'Lost', '2025-02', 10, 'SMG'), ql('Ani', 'Won', '2024-01', 40, 'SMG'),
    ql('Seno', 'Won', '2025-01', 30, 'SMG'), ql('Budi', 'Won', '2025-01', 200, 'PST'), ql('Rudi', 'Won', '2025-01', 7, 'SMG'), ql('Orang Lama', 'Won', '2025-01', 5, 'PST'), ql('Ani', 'Draft', '2025-01', 999, 'SMG'), ql('Ani', 'Digantikan', '2025-01', 999, 'SMG')]);
  ctx.flush_();
};
S.jalankanFungsi(ctx, '__seed');
const tok = {};
['mgr', 'spv', 'ani', 'budi', 'lab'].forEach(k => { const l = S.post(ctx, 'auth.login', { email: k + '@uji.id', password: 'rahasia123' }); if (!l.ok) throw new Error(l.error.message); tok[k] = l.data.token; });
const data = (k, p) => S.post(ctx, 'capaian.data', Object.assign({ tahun: TH }, p), tok[k]);
const nama = r => r.data.sales.map(x => x.nama).sort().join(',');
const jml = a => a.reduce((t, v) => t + v, 0);
const cari = (r, n) => r.data.sales.find(x => x.nama === n);

console.log('1. Hak lihat');
let r = data('ani'); cek('Sales hanya melihat dirinya', nama(r) === 'Ani' && r.data.lingkup === 'sendiri', nama(r));
r = data('budi'); cek('Sales merangkap Admin Input tetap hanya dirinya', nama(r) === 'Budi', nama(r));
r = data('spv'); cek('SPV melihat dirinya + sales cabangnya (termasuk yang resign)', nama(r) === 'Ani,Rudi,Seno', nama(r));
r = data('mgr'); cek('Manajer melihat semua', nama(r) === 'Ani,Budi,Orang Lama,Rudi,Seno', nama(r));
cek('Peran lab ditolak', S.post(ctx, 'capaian.data', {}, tok.lab).error.code === 'FORBIDDEN');
cek('Rincian rekan ditolak untuk Sales', S.post(ctx, 'capaian.rinci', { tahun: TH, sales: 'Budi' }, tok.ani).error.code === 'FORBIDDEN');
cek('Rincian cabang lain ditolak untuk SPV', S.post(ctx, 'capaian.rinci', { tahun: TH, sales: 'Budi' }, tok.spv).error.code === 'FORBIDDEN');
{ const x = S.post(ctx, 'capaian.rinci', { tahun: TH, sales: 'Orang Lama' }, tok.spv); cek('Nama tanpa akun dari cabang lain tidak bocor ke SPV', x.ok && x.data.data.length === 0); }

console.log('2. Hitungan');
const ani = cari(r, 'Ani');
cek('Won per bulan buku, ejaan nama disatukan', ani.won[0] === 100 && ani.won[1] === 50 && jml(ani.wonN) === 2);
cek('Terkirim & Lost terpisah, Draft & Digantikan tidak dihitung', jml(ani.kirim) === 70 && jml(ani.lostN) === 1);
cek('Pembanding tahun lalu', ani.lalu[0] === 40);
const ex = S.post(ctx, 'exec.data', { periode: 'TAHUN', tahun: TH }, tok.mgr);
cek('Total semua sales = PO Won di Executive Summary', ex.ok && jml(r.data.sales.map(x => jml(x.won))) === ex.data.kpi.won, ex.ok ? String(ex.data.kpi.won) : ex.error.message);
{ const x = S.post(ctx, 'capaian.rinci', { tahun: TH }, tok.ani); cek('Rincian milik sendiri: 2 Won + 1 Terkirim', x.ok && x.data.data.length === 3 && x.data.sales === 'Ani'); }

console.log('3. Target');
const dua = v => Array(12).fill(v), simpan = (k, items) => S.post(ctx, 'capaian.targetSimpan', { tahun: TH, items }, tok[k]);
cek('Sales tidak bisa mengubah target', simpan('ani', [{ sales: 'Ani', bulan: dua(1) }]).error.code === 'FORBIDDEN');
cek('SPV tidak bisa mengubah target', simpan('spv', [{ sales: 'Ani', bulan: dua(1) }]).error.code === 'FORBIDDEN');
cek('Manajer menyimpan target', simpan('mgr', [{ sales: 'Ani', bulan: dua(80) }]).ok);
cek('Simpan sales lain tidak menghapus yang sudah ada', simpan('mgr', [{ sales: 'Budi', bulan: dua(90) }]).ok && cari(data('mgr'), 'Ani').target[0] === 80 && cari(data('mgr'), 'Budi').target[11] === 90);
{ const x = S.post(ctx, 'capaian.targetSimpan', { tahun: TH, items: [{ sales: 'Ani', bulan: dua(80.4) }, { sales: 'Seno', bulan: dua(33) }], _sesudah: [['capaian.data', { tahun: TH }]] }, tok.mgr);
  cek('Layar langsung menerima target baru setelah simpan', x.ok && x.sesudah[0].data.sales.find(y => y.nama === 'Seno').target[0] === 33); }
cek('Sales melihat targetnya', cari(data('ani'), 'Ani').target[0] === 80);
cek('Target tahun lain tidak terpengaruh', cari(data('ani', { tahun: '2024' }), 'Ani').target === null);
cek('Angka negatif, kurang bulan, dan nama asing ditolak', !simpan('mgr', [{ sales: 'Ani', bulan: dua(-1) }]).ok && !simpan('mgr', [{ sales: 'Ani', bulan: [1] }]).ok && !simpan('mgr', [{ sales: 'Rudi', bulan: dua(1) }]).ok);
cek('Semua nol menghapus target', simpan('mgr', [{ sales: 'Ani', bulan: dua(0) }]).ok && cari(data('mgr'), 'Ani').target === null);

console.log('4. Menu & Home');
const m = k => S.post(ctx, 'auth.boot', {}, tok[k]).data.menu.some(x => x.id === 'capaian');
cek('Menu tampil untuk sales, SPV, manajer; tidak untuk lab', m('ani') && m('spv') && m('mgr') && !m('lab'));
const lg = S.post(ctx, 'auth.login', { email: 'ani@uji.id', password: 'rahasia123', _sesudah: [['auth.boot', {}], ['@awal', {}]] });
cek('Login membawa data Home + capaian dalam 1 panggilan', lg.sesudah.length === 3 && lg.sesudah.every(x => x.ok));

console.log(gagal ? '\n✗ ' + gagal + ' gagal' : '\n✓ semua lulus');
process.exit(gagal ? 1 : 0);
