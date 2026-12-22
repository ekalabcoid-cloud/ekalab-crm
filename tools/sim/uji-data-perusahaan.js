/* Uji mandiri (tanpa data asli): alamat, NPWP, dan kontak perusahaan di Lead & Customer, akses Finance, dan keamanan dari sinkron CRM lama.
 * Pakai: node tools/sim/uji-data-perusahaan.js */
'use strict';
const S = require('./gas-sim'), path = require('path'), fs = require('fs'), os = require('os');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (!ok && info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!ok) gagal++; };

// ---------- CRM lama (hanya kolom versi lama; NPWP & alamat customer ada tetapi kosong) ----------
const KOLOM_BARU = ['Alamat_Site', 'Alamat_Penagihan', 'NPWP', 'Kontak_Tambahan_Json', 'Riwayat_Kontak_Nonaktif', 'Diisi_Di_V4'];
const hL = ctx.SKEMA.Leads.kolom.filter(k => !KOLOM_BARU.includes(k)), hC = ctx.SKEMA.Customers.kolom.filter(k => k !== 'Diisi_Di_V4');
const brs = (h, o) => h.map(k => o[k] === undefined ? '' : o[k]);
const lead = (ID, nama, x) => Object.assign({ ID, Date: '2026-12-01', Company_Name: nama, City: 'Karawang', Contact_Person: 'Andi', Phone: '08111111111', Status: 'Follow Up', Sales_Name: 'Sari', Cabang: 'Pusat' }, x);
const cust = (ID, nama, x) => Object.assign({ ID, Date_Won: '2026-01-05', Company_Name: nama, City: 'Bekasi', Contact_Person_1: 'Bima', Phone_1: '08222222222', Sales_In_Charge: 'Sari', Cabang: 'Pusat', Tipe_Customer: 'Direct' }, x);
const LAMA = 'LAMAxxxxxxxxxxxxxxxxxxxxxxxxx', tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'uji-')), 'lama.json');
fs.writeFileSync(tmp, JSON.stringify({
  Users: [['Name', 'Email', 'Password', 'Role', 'Cabang']].concat([['Sari', 'SALES'], ['Budi', 'SALES'], ['Fina', 'FINANCE'], ['Lab', 'ANALIS']].map(x => [x[0], x[0].toLowerCase() + '@uji.id', 'rahasia123', x[1], 'Pusat'])),
  Leads: [hL, brs(hL, lead('L1', 'PT Semen Maju')), brs(hL, lead('L2', 'PT Kertas Baru', { Phone: '08333333333' }))],
  Customers: [hC, brs(hC, cust('C1', 'PT Baja Timur')), brs(hC, cust('C2', 'PT Gula Manis', { Sales_In_Charge: 'Budi', Phone_1: '08444444444' })), brs(hC, cust('C3', 'PT Baja Timur', { City: '', Contact_Person_1: '', Phone_1: '' }))]
}));
const lama = S.muatSpreadsheetJson(LAMA, tmp);
S.jalankanFungsi(ctx, 'setupAplikasi');
S.propStore().SUMBER_SPREADSHEET_ID = LAMA;
// Database yang sudah dipakai: kolom baru belum ada, tanpa menjalankan setup ulang.
const v4 = S.SPREADSHEETS[S.propStore().SPREADSHEET_ID];
[['Leads', KOLOM_BARU], ['Customers', ['Diisi_Di_V4']]].forEach(([t, k]) => { const sh = v4.getSheetByName(t); sh.data[0] = sh.data[0].filter(x => !k.includes(x)); if (t === 'Leads') Object.keys(sh.teks).forEach(i => { if (+i >= sh.data[0].length) delete sh.teks[i]; }); });
S.resetCache();
const sinkron = () => S.jalankanFungsi(ctx, 'migrasiSalin');
sinkron();

const token = {}; ['sari', 'budi', 'fina', 'lab'].forEach(n => { token[n] = S.post(ctx, 'auth.login', { email: n + '@uji.id', password: 'rahasia123' }).data.token; });
const pakai = (n, a, p) => S.post(ctx, a, p || {}, token[n]);
const kartu = (n, nama) => pakai(n, 'customer.list').data.data.find(c => c.company === nama);
const prospek = nama => pakai('sari', 'lead.list', { termasukWon: true }).data.find(l => l.company === nama);
const F = ['company', 'tipe', 'industri', 'kota', 'alamatSite', 'alamatTagih', 'npwp', 'cp1', 'jabatan1', 'hp1', 'email1', 'cp2', 'jabatan2', 'hp2', 'email2', 'konsultan', 'cpKonsultan', 'hpKonsultan', 'emailKonsultan', 'relasi', 'kontakTambahan', 'kontakArsip'];
/* Meniru form: seluruh isian dikirim bersama isi awal saat form dibuka. */
const form = (o, ubah) => { const awal = {}; F.forEach(f => { awal[f] = o[f] === undefined || o[f] === null ? '' : JSON.parse(JSON.stringify(o[f])); }); return Object.assign({ id: o.id }, awal, { status: o.status }, ubah, { awal }); };
let r;

console.log('Lead');
r = pakai('sari', 'lead.simpan', form(prospek('PT Semen Maju'), { alamatSite: 'Jl. Industri No. 5\nKarawang 41361', npwp: '012345678901000', jabatan1: 'HSE', kontakTambahan: [{ nama: 'Citra', jabatan: 'Purchasing', hp: '08155', email: '' }, { nama: 'Dedi', jabatan: 'Finance', hp: '08166', email: '' }] }));
cek('alamat, NPWP, dan banyak CP tersimpan tanpa setup ulang', r.ok, r.error);
let l = prospek('PT Semen Maju');
cek('nol di depan NPWP tetap ada', l.npwp === '012345678901000', l.npwp);
cek('kontak tambahan + jabatan terbaca', l.kontakTambahan.length === 2 && l.kontakTambahan[0].jabatan === 'Purchasing', l.kontakTambahan);
r = pakai('sari', 'lead.simpan', form(l, { npwp: '123' }));
cek('NPWP salah jumlah digit ditolak', !r.ok && r.error.fields && r.error.fields.npwp, r);
r = pakai('sari', 'lead.simpan', { id: 'L1', company: 'PT Semen Maju', hp1: '08111111111', cp1: 'Andi', kota: 'Karawang', status: 'Follow Up' });
cek('tampilan lama (tanpa isian baru) tidak mengosongkan alamat', r.ok && prospek('PT Semen Maju').alamatSite.includes('Industri'));
sinkron();
l = prospek('PT Semen Maju');
cek('sinkron CRM lama tidak menghapus isian Lead', l.npwp === '012345678901000' && l.jabatan1 === 'HSE' && l.kontakTambahan.length === 2, l);
lama.getSheetByName('Leads').data[1][hL.indexOf('City')] = 'Purwakarta'; lama.getSheetByName('Leads').data[1][hL.indexOf('Status')] = 'Negotiation';
sinkron(); l = prospek('PT Semen Maju');
cek('isian yang tidak disentuh di v4 tetap mengikuti CRM lama', l.kota === 'Purwakarta' && l.status === 'Negotiation', [l.kota, l.status]);

console.log('Lead menjadi Customer');
r = pakai('sari', 'lead.simpan', form(l, { status: 'Won' }));
let c = kartu('sari', 'PT Semen Maju');
cek('Won di v4: data Lead terbawa utuh', r.ok && c.npwp === l.npwp && c.alamatSite === l.alamatSite && c.kontakTambahan.length === 2 && c.jabatan1 === 'HSE', c);
r = pakai('sari', 'lead.simpan', form(prospek('PT Kertas Baru'), { alamatSite: 'Jl. Kertas 9', npwp: '0123456789012345', cp1: 'Eka', kontakTambahan: [{ nama: 'Gita', jabatan: 'Pajak', hp: '08177', email: '' }] }));
lama.getSheetByName('Leads').data[2][hL.indexOf('Status')] = 'Won';
lama.getSheetByName('Customers').data.push(brs(hC, cust('L2', 'PT Kertas Baru', { Contact_Person_1: 'Andi', Phone_1: '08333333333' })));
sinkron(); c = kartu('sari', 'PT Kertas Baru');
cek('Won di CRM lama: alamat, NPWP, kontak tetap terbawa', c && c.npwp === '0123456789012345' && c.alamatSite === 'Jl. Kertas 9' && c.kontakTambahan.some(k => k.nama === 'Gita'), c);
const sblm = JSON.stringify(c); sinkron(); sinkron();
cek('sinkron berulang tidak menggandakan apa pun', JSON.stringify(kartu('sari', 'PT Kertas Baru')) === sblm);
r = pakai('sari', 'customer.simpan', form(c, { npwp: '', kontakTambahan: [] })); sinkron(); c = kartu('sari', 'PT Kertas Baru');
cek('isian yang sengaja dikosongkan tidak muncul lagi', r.ok && !c.npwp && c.kontakTambahan.length === 0, [c.npwp, c.kontakTambahan]);

console.log('Finance & marketing saling melengkapi');
cek('Finance mendapat menu Customers, halaman awal tetap', (() => { const b = pakai('fina', 'auth.boot').data; return b.menu.some(m => m.id === 'customers') && b.hak.custDataSaja && b.awal === 'tracking'; })());
const bukaSari = kartu('sari', 'PT Baja Timur'), bukaFina = kartu('fina', 'PT Baja Timur');   // keduanya membuka form bersamaan
r = pakai('fina', 'customer.simpan', form(bukaFina, { company: 'PT Diganti Finance', tipe: 'Konsultan / Mitra', npwp: '098765432109000', alamatTagih: 'Gedung Pajak Lt. 2', kontakTambahan: [{ nama: 'Hana', jabatan: 'Finance', hp: '08188', email: '' }] }));
cek('Finance menyimpan NPWP, alamat penagihan, kontak', r.ok, r.error);
r = pakai('sari', 'customer.simpan', form(bukaSari, { alamatSite: 'Jl. Baja 1', kontakTambahan: [{ nama: 'Ivan', jabatan: 'HSE', hp: '08199', email: '' }] }));
c = kartu('sari', 'PT Baja Timur');
cek('Marketing menyimpan dari form lama: isian Finance tidak hilang', r.ok && c && c.npwp === '098765432109000' && c.alamatTagih === 'Gedung Pajak Lt. 2' && c.alamatSite === 'Jl. Baja 1', c);
cek('kontak dari Finance dan Marketing sama-sama ada', c.kontakTambahan.map(k => k.nama).sort().join() === 'Hana,Ivan', c.kontakTambahan);
cek('Finance tidak bisa mengubah nama / tipe perusahaan', c.tipe === 'Direct' && !kartu('fina', 'PT Diganti Finance'));
sinkron(); c = kartu('sari', 'PT Baja Timur');
cek('sinkron CRM lama tidak mengosongkan isian Customer', c.npwp === '098765432109000' && c.alamatSite === 'Jl. Baja 1' && c.kontakTambahan.length === 2, c);
const awalKontak = c;
r = pakai('sari', 'customer.simpan', form(c, { kontakTambahan: c.kontakTambahan.filter(k => k.nama !== 'Ivan'), kontakArsip: [{ nama: 'Ivan', hp: '08199', alasan: 'Resign' }] })); c = kartu('sari', 'PT Baja Timur');
cek('mengarsipkan satu kontak', c.kontakTambahan.length === 1 && c.kontakArsip.length === 1, [c.kontakTambahan, c.kontakArsip]);
r = pakai('fina', 'customer.simpan', form(awalKontak, { kota: 'Cikarang' })); c = kartu('sari', 'PT Baja Timur');
cek('form lama tidak menghidupkan kontak yang sudah diarsipkan', r.ok && c.kota === 'Cikarang' && c.kontakTambahan.length === 1, c.kontakTambahan);

console.log('Hak akses');
r = pakai('sari', 'customer.simpan', form(kartu('fina', 'PT Gula Manis'), { npwp: '098765432109000' }));
cek('sales tidak bisa mengubah customer sales lain', !r.ok && r.error.code === 'FORBIDDEN', r);
r = pakai('fina', 'customer.simpan', { company: 'PT Baru Finance' }); cek('Finance tidak bisa menambah customer', !r.ok && r.error.code === 'FORBIDDEN', r);
r = pakai('lab', 'customer.simpan', { id: 'C1', npwp: '' }); cek('peran lain ditolak', !r.ok && r.error.code === 'FORBIDDEN', r);
r = pakai('sari', 'lead.simpan', { company: 'PT Gula Manis', hp1: '0877', kota: 'Kediri', npwp: '098765432109000', status: 'New Lead' });
cek('Lead sales lain yang belum Won tidak mengisi kartu Customer milik sales lain', r.ok && !kartu('fina', 'PT Gula Manis').npwp, r);
r = pakai('sari', 'customer.simpan', { company: 'PT Tambah Langsung', tipe: 'Direct', npwp: '0123456789012345', alamatSite: 'Jl. Baru' }); c = kartu('sari', 'PT Tambah Langsung');
cek('Tambah Customer langsung', r.ok && c.npwp === '0123456789012345' && c.alamatSite === 'Jl. Baru', r);

console.log(gagal ? '\n✗ ' + gagal + ' gagal' : '\n✓ semua lulus');
process.exit(gagal ? 1 : 0);
