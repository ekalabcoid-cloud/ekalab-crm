/* Uji mandiri (tanpa data asli): kontak & rekening lab subkon lebih dari satu, pilihan lab di parameter, dan hak akses.
 * Pakai: node tools/sim/uji-lab-subkon.js */
'use strict';
const S = require('./gas-sim'), path = require('path');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); if (!ok) gagal++; };
const kolomBaru = ctx.SKEMA.M_Lab_Subkon.kolom;
ctx.SKEMA.M_Lab_Subkon.kolom = kolomBaru.slice(0, 4);      // sheet yang sudah terpasang belum punya kolom baru
S.jalankanFungsi(ctx, 'setupAplikasi');
ctx.SKEMA.M_Lab_Subkon.kolom = kolomBaru;
ctx.__seed = function () {
  ctx.DB.insert('Users', [['Tina', 'MANAGER_TEKNIS'], ['Fina', 'FINANCE'], ['Sari', 'SALES']].map(a => ({ Timestamp: ctx.sekarang_(), Nama: a[0], Email: a[0].toLowerCase() + '@uji.id', Password: 'rahasia123', Role: a[1], Cabang: 'Pusat' })));
  ctx.DB.insert('M_Lab_Subkon', [{ ID: 'LAB-1', Nama_Lab: 'PT Lab Contoh', Kontak: '', Catatan: '' }]);
  ctx.DB.insert('M_Parameter', [1, 2].map(n => ({ ID_Parameter: 'P' + n, Nama_Parameter: 'Uji ' + n, Pelaksana: n === 1 ? 'Subkon' : 'Internal', Lab_Subkon: n === 1 ? 'PT Lab Contoh' : '', Aktif: 'Y' })));
  ctx.flush_();
};
S.jalankanFungsi(ctx, '__seed'); S.resetCache();
const tok = {}, masuk = n => tok[n] || (tok[n] = S.post(ctx, 'auth.login', { email: n + '@uji.id', password: 'rahasia123' }).data.token);
const kirim = (n, aksi, p) => S.post(ctx, aksi, p, masuk(n));
const tabel = (n, t) => kirim(n, 'master.tabel', { tabel: t }).data, lab = id => tabel('tina', 'M_Lab_Subkon').rows.find(r => r.ID === id);
const kontak = [{ nama: 'Ani', jabatan: 'Marketing', hp: '081200000001', email: 'ani@lab.id' }, { nama: 'Budi', hp: '081200000002' }, { nama: 'Cici', jabatan: 'Finance', email: 'cici@lab.id' }, {}];
const rekening = [{ bank: 'BCA', nomor: '0012345678', atasNama: 'PT Lab Contoh' }, { bank: 'Mandiri', nomor: '123-00-9876543-2', atasNama: 'PT Lab Contoh', ket: 'Khusus pajak' }];
const simpan = (n, x) => kirim(n, 'master.simpanLab', Object.assign({ id: 'LAB-1', nama: 'PT Lab Contoh', catatan: '', kontak, rekening }, x));
let r;

console.log('1. Kontak dan rekening');
cek('sebelum kolom baru ada, tab tetap terbuka', tabel('tina', 'M_Lab_Subkon').rows.length === 1);
r = simpan('tina'); cek('tiga kontak dan dua rekening tersimpan', r.ok && JSON.parse(lab('LAB-1').Kontak_Json).length === 3 && JSON.parse(lab('LAB-1').Rekening_Json).length === 2, r.error || lab('LAB-1'));
cek('nol di depan nomor rekening dan HP tidak hilang', JSON.parse(lab('LAB-1').Rekening_Json)[0].nomor === '0012345678' && JSON.parse(lab('LAB-1').Kontak_Json)[0].hp === '081200000001');
r = simpan('tina', { rekening: [{ bank: 'BCA', nomor: '', atasNama: 'X' }] }); cek('rekening tidak lengkap ditolak', !r.ok && /Rekening ke-1/.test(r.error.message), r);
r = simpan('tina', { kontak: [{ nama: 'Ani', email: 'salah' }] }); cek('email salah ditolak', !r.ok, r);
r = simpan('tina', { id: '', nama: 'pt lab contoh' }); cek('nama lab ganda ditolak', !r.ok, r);
r = simpan('tina', { id: '', nama: 'PT Lab Dua', kontak: [], rekening: [] }); cek('lab baru tersimpan', r.ok && lab(r.data.id).Nama_Lab === 'PT Lab Dua', r);

console.log('2. Pilihan lab di parameter');
cek('daftar lab dikirim ke tab parameter', tabel('tina', 'M_Parameter').lab.join() === 'PT Lab Contoh,PT Lab Dua', tabel('tina', 'M_Parameter').lab);
r = simpan('tina', { nama: 'PT Lab Contoh Jaya' });
const par = id => tabel('tina', 'M_Parameter').rows.find(x => x.ID_Parameter === id).Lab_Subkon;
cek('ganti nama lab ikut mengganti parameternya', r.ok && par('P1') === 'PT Lab Contoh Jaya' && par('P2') === '', r.error || par('P1'));
r = kirim('tina', 'master.simpan', { tabel: 'M_Lab_Subkon', rows: [{ ID: 'LAB-1', Nama_Lab: 'PT Lab Contoh', Rekening_Json: '[]' }] });
cek('ganti nama lewat tabel juga berlaku, rekening tidak terhapus', r.ok && par('P1') === 'PT Lab Contoh' && JSON.parse(lab('LAB-1').Rekening_Json).length === 2, r);

console.log('3. Hak akses');
cek('Finance melihat rekening tetapi tidak bisa mengubah', JSON.parse(tabel('fina', 'M_Lab_Subkon').rows[0].Rekening_Json).length === 2 && simpan('fina').error.code === 'FORBIDDEN');
cek('Sales tidak bisa membuka tab ini', !kirim('sari', 'master.tabel', { tabel: 'M_Lab_Subkon' }).ok);
r = kirim('sari', 'rab.master', {}); cek('rekening tidak ikut terkirim ke Sales', !JSON.stringify(r).includes('0012345678'));

console.log(gagal ? '\n✗ ' + gagal + ' gagal' : '\n✓ semua lulus');
process.exit(gagal ? 1 : 0);
