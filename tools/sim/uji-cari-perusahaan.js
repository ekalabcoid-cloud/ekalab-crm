/* Uji mandiri (tanpa data asli): pencarian perusahaan di Customers, termasuk yang masuk lewat konsultan / pihak ketiga.
 * Pakai: node tools/sim/uji-cari-perusahaan.js */
'use strict';
const S = require('./gas-sim'), path = require('path'), fs = require('fs'), vm = require('vm');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (info ? '  ' + info : '')); if (!ok) gagal++; };

S.jalankanFungsi(ctx, 'setupAplikasi');
ctx.__seed = function () {
  const now = ctx.sekarang_(), user = (Nama, Role, Cabang) => ({ Timestamp: now, Nama, Email: Nama.toLowerCase() + '@uji.id', Password: 'rahasia123', Role, Cabang });
  ctx.DB.insert('Users', [user('Sari', 'SALES', 'Pusat'), user('Budi', 'SALES', 'Semarang'), user('Spv', 'SPV_SALES', 'Semarang'), user('Dina', 'DIREKTUR', 'Pusat'), user('Fina', 'FINANCE', 'Pusat')]);
  const cust = (ID, n, s, c, x) => Object.assign({ ID, Company_Name: n, Sales_In_Charge: s, Cabang: c, Tipe_Customer: 'Direct', Date_Won: now }, x);
  ctx.DB.insert('Customers', [
    cust('C1', 'PT Konsultan Hijau', 'Sari', 'Pusat', { Tipe_Customer: 'Konsultan / Mitra', Kontak_Tambahan_Json: JSON.stringify([{ nama: 'Rahmat Lapangan', hp: '0813-7777-1234' }]) }),
    cust('C2', 'PT Semen Nusantara', 'Sari', 'Pusat', { Nama_Konsultan: 'PT Konsultan Hijau' }),
    cust('C3', 'PT Baja Timur', 'Budi', 'Semarang', { Phone_2: '081299990000' })]);
  ctx.DB.insert('Layanan_Customer', [{ Order_ID: 'O1', Customer_ID: 'C1', Nama_Layanan: 'Uji Emisi', Nama_Perusahaan: 'PT Kertas Tersembunyi', Unit_Cerobong: 'Boiler 7', Status: 'Aktif' }]);
  const ql = (id, main, kons, st, sales, cab, sub, teks) => ({ QL_ID: id, Timestamp: now, Nomor_QL: 'QL-' + id, Nama_Perusahaan: main, Nama_Konsultan: kons, Status_QL: st, Sales_Name: sales, Kode_Cabang: cab,
    Nilai_DPP: 1000, Sub_Companies_Json: sub ? JSON.stringify(sub) : '', Rincian_Lokasi_Perusahaan: teks || '' });
  ctx.DB.insert('Quotations', [
    ql('1', 'PT Konsultan Hijau', '', 'Terkirim', 'Sari', 'PST', [{ company: 'PT Gula Manis', stack: 'S-01' }, { company: 'PT Semen Nusantara', stack: '' }]),
    ql('2', 'PT Tekstil Jaya [via CV Mitra Baru]', '', 'Lost', 'Budi', 'SMG', null),
    ql('3', 'PT Konsultan Hijau', '', 'Won', 'Budi', 'SMG', null, '1. PT Kopi Data Lama (S-01) - Uji Emisi; 2. PT Baja Timur - Uji Emisi'),
    ql('4', 'PT Revisi Lama', '', 'Digantikan', 'Sari', 'PST', null)]);
  ctx.flush_();
};
S.jalankanFungsi(ctx, '__seed');
const list = n => { const t = S.post(ctx, 'auth.login', { email: n + '@uji.id', password: 'rahasia123' }).data.token, r = S.post(ctx, 'customer.list', {}, t); if (!r.ok) throw new Error(r.error.message); return r.data; };
const D = { sari: list('sari'), budi: list('budi'), spv: list('spv'), dina: list('dina'), fina: list('fina') };

// CariCust asli dari frontend
const w = { Router: { daftar() { } } }; vm.createContext(w);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../frontend/js/hal-customers.js'), 'utf8'), w);
const cari = (peran, teks) => { const q = w.CariCust.kueri(teks), d = D[peran];
  return { kartu: d.data.filter(c => w.CariCust.nilai(q, c) > 0).map(c => c.company), lain: d.lain.filter(x => w.CariCust.adaCocok(q, [x.n, x.kons, x.ql])).map(x => x.n) }; };
const sama = (a, b) => JSON.stringify(a.slice().sort()) === JSON.stringify(b.slice().sort());
const uji = (nama, peran, teks, kartu, lain) => { const h = cari(peran, teks); cek(peran + ' cari "' + teks + '": ' + nama, sama(h.kartu, kartu) && sama(h.lain, lain), JSON.stringify(h)); };

console.log('Celah lama');
uji('end-user di penawaran belum Won', 'sari', 'gula manis', ['PT Konsultan Hijau'], ['PT Gula Manis']);
uji('end-user hanya di Layanan_Customer', 'sari', 'kertas tersembunyi', ['PT Konsultan Hijau'], []);
uji('QL Lost + nama konsultan dari [via ...]', 'budi', 'mitra baru', [], ['PT Tekstil Jaya', 'CV Mitra Baru']);
uji('data lama tanpa Sub_Companies_Json', 'budi', 'kopi data', [], ['PT Kopi Data Lama']);
uji('titik dan urutan kata diabaikan', 'sari', 'PT. Nusantara Semen', ['PT Konsultan Hijau', 'PT Semen Nusantara'], []);
uji('kontak tambahan (nama)', 'sari', 'rahmat', ['PT Konsultan Hijau'], []);
uji('nomor HP dengan format berbeda', 'sari', '+62 813 7777', ['PT Konsultan Hijau'], []);
uji('HP kontak kedua', 'budi', '081299990000', ['PT Baja Timur'], []);
uji('cari konsultan menampilkan kliennya, termasuk yang belum punya kartu', 'dina', 'konsultan hijau', ['PT Konsultan Hijau', 'PT Semen Nusantara', 'PT Baja Timur'], ['PT Gula Manis', 'PT Kopi Data Lama']);
uji('QL yang sudah digantikan tidak ikut', 'sari', 'revisi lama', [], []);
uji('huruf tunggal tidak mencocokkan semua', 'dina', 'pt z', [], []);

console.log('Hak lihat per peran');
uji('data Sari tidak terlihat', 'budi', 'gula manis', [], []);
uji('data Budi tidak terlihat', 'sari', 'tekstil', [], []);
uji('SPV melihat QL cabangnya', 'spv', 'tekstil', [], ['PT Tekstil Jaya']);
uji('SPV tidak melihat QL cabang lain', 'spv', 'gula', [], []);
uji('Direktur melihat semua', 'dina', 'tekstil', [], ['PT Tekstil Jaya']);
uji('Finance (tanpa menu QL) tidak melihat QL belum Won', 'fina', 'gula', [], []);
uji('Finance melihat yang Won', 'fina', 'kopi', ['PT Konsultan Hijau'], ['PT Kopi Data Lama']);
cek('kartu tidak bertambah (statistik VIP/retensi tetap)', D.dina.data.length === 3 && D.dina.ringkas.total === 3);

console.log(gagal ? '\n✗ ' + gagal + ' gagal' : '\n✓ semua lulus');
process.exit(gagal ? 1 : 0);
