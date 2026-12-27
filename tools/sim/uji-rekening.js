/* Uji mandiri (tanpa data asli): pilihan rekening kantor di penawaran.
 * Pakai: node tools/sim/uji-rekening.js */
'use strict';
const S = require('./gas-sim'), path = require('path');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); if (!ok) gagal++; };
S.jalankanFungsi(ctx, 'setupAplikasi');
ctx.__seed = function () {
  ctx.DB.insert('Users', [['Super', 'SUPERADMIN'], ['Sari', 'SALES']].map(a => ({ Timestamp: ctx.sekarang_(), Nama: a[0], Email: a[0].toLowerCase() + '@uji.id', Password: 'rahasia123', Role: a[1], Cabang: 'Pusat' })));
  ctx.DB.insert('M_Paket_Jasa', [{ ID_Paket: 'PJ1', Kategori_CRM: '01', Nama_Paket: 'Paket Uji', Satuan: 'paket', HPP: 1e6, Harga_Standar: 5e6, Aktif: 'Y' }]);
  ctx.flush_();
};
S.jalankanFungsi(ctx, '__seed'); S.resetCache();
const tok = {}, masuk = n => tok[n] || (tok[n] = S.post(ctx, 'auth.login', { email: n + '@uji.id', password: 'rahasia123' }).data.token);
const kirim = (n, aksi, p) => S.post(ctx, aksi, p, masuk(n));
const A = 'Bank Satu\nNomor Rekening: 1110001112223\nAtas Nama: PT Uji', B = 'Bank Dua\nNomor Rekening: 2220003334445\nAtas Nama: PT Uji', C = 'Bank Tiga\nNo. 333-000-4445\na.n. PT Uji';
const atur = x => kirim('super', 'admin.pengaturanSimpan', { items: Object.keys(x).map(k => ({ key: k, value: x[k] })) });
const quote = (rek, id) => ({ ID_Draft: id, Tanggal: '2026-12-27', Kategori_CRM: '01', Tipe_Penawaran: 'RAB', Nama_Pelanggan: 'PT Klien Uji', Termin: '100% Setelah Selesai', Status_PPN: 'Belum Termasuk PPN 11%', lokasi: [], ketentuan: ['Transfer ke:\n{rekening}'], variabel: rek === undefined ? {} : { rekening: rek }, biayaInternal: [], lain: [],
  sections: [{ kode: 'A', judul: 'Jasa', items: [{ Tipe: 'Paket', ID_Paket: 'PJ1', Deskripsi: 'Paket Uji', Qty: 1, Satuan_Qty: 'paket', Frek: 1, Harga_Satuan: 5e6 }] }] });
const simpan = (rek, id) => kirim('sari', 'pen.simpan', { quote: quote(rek, id) });
const dok = id => { ctx.__d = function () { const q = ctx.bacaPenawaran_(ctx.DB.get('Penawaran', id)); return ctx.dokVar_('{rekening}', q, ctx.dokSt_(false)); }; return S.jalankanFungsi(ctx, '__d').hasil; };
let r;

r = atur({ REKENING_TEXT: A, REKENING_LAIN_TEXT: B + '\n\n' + C }); cek('dua rekening tambahan tersimpan', r.ok, r.error);
r = atur({ REKENING_LAIN_TEXT: 'Bank Dua\n\nNomor 2220003334445' }); cek('baris kosong di tengah satu rekening ditolak', !r.ok, r);
cek('daftar pilihan sampai ke form penawaran', JSON.stringify(kirim('sari', 'rab.master', {}).data.dok.REKENING_PILIHAN) === JSON.stringify([A, B, C]));
r = simpan(); const id1 = r.ok && r.data.id; cek('tanpa pilihan memakai rekening utama', r.ok && dok(id1) === A, r.error || dok(id1));
r = simpan(B); const id2 = r.ok && r.data.id; cek('rekening pilihan yang tercetak', r.ok && dok(id2) === B, r.error || r.data);
r = simpan('Bank Palsu\nNomor Rekening: 9999999999'); cek('rekening di luar daftar ditolak', !r.ok && r.error.code === 'VALIDATION', r);
atur({ REKENING_LAIN_TEXT: C });
cek('rekening dihapus dari daftar: penawaran lama tidak berubah', dok(id2) === B && simpan(B, id2).ok);
cek('tetapi tidak bisa dipakai di penawaran baru', !simpan(B).ok);


atur({ REKENING_TEXT: A.replace(/\n/g, ' \r\n') + '\n\n' + B, REKENING_LAIN_TEXT: B + '\n\n' + C });
r = kirim('sari', 'rab.master', {}).data.dok.REKENING_PILIHAN; cek('rekening utama berisi dua bank dipecah tanpa ganda', r.length === 3 && r[1] === B && r[2] === C, r);
r = simpan(); cek('tanpa pilihan hanya satu bank tercetak', r.ok && dok(r.data.id).indexOf('Bank Satu') === 0 && dok(r.data.id).indexOf('Bank Dua') < 0, r.error);
r = simpan(B.replace(/\n/g, '  \n').replace('PT Uji', 'PT  Uji')); cek('beda spasi tetap dikenali', r.ok && dok(r.data.id) === B, r.error);
r = simpan('SEMUA'); cek('semua rekening bisa dicetak', r.ok && ['Bank Satu', 'Bank Dua', 'Bank Tiga'].every(b => dok(r.data.id).indexOf(b) > -1), r.error);

console.log(gagal ? '\n✗ ' + gagal + ' gagal' : '\n✓ semua lulus');
process.exit(gagal ? 1 : 0);
