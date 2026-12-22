/* Uji Analisis Daerah & Industri dengan data karangan (tanpa data asli): node tools/sim/uji-analisis.js */
'use strict';
const S = require('./gas-sim'), path = require('path'), vm = require('vm');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (ok ? '' : '  ' + JSON.stringify(info))); if (!ok) gagal++; };
const js = (kode, arg) => { ctx.__a = arg; return JSON.parse(JSON.stringify(vm.runInContext(kode, ctx) || null)); };

console.log('1. Pembakuan daerah');
[['Bekasi', 'Jawa Barat', 'Bekasi'], ['Kab. Bekasi', 'Jawa Barat', 'Bekasi'], ['Cikarang Barat', 'Jawa Barat', 'Bekasi'], ['Tanggerang Selatan', 'Banten', 'Tangerang Selatan'],
  ['Jl. Raya Bekasi KM 21, Kec. Cakung, Jakarta Timur', 'DKI Jakarta', 'Jakarta Timur'], ['Kec. Purwakarta, Kota Cilegon, Banten 42433', 'Banten', 'Cilegon'], ['Pangkatan, Kabupaten Labuhan Batu, Provinsi Sumatera Utara', 'Sumatera Utara', 'Labuhanbatu'],
  ['Kec. Ujung Batu, Kab. Rokan Hulu Prov Riau', 'Riau', 'Rokan Hulu'], ['jakarta', 'DKI Jakarta', ''], ['Banten', 'Banten', ''], ['Jambi', 'Jambi', ''], ['Kota Jambi', 'Jambi', 'Jambi'], ['Puwakarta', 'Jawa Barat', 'Purwakarta'], ['Kota Batu', 'Jawa Timur', 'Batu'], ['Yogyakarta', 'DI Yogyakarta', 'Yogyakarta']
].forEach(([t, p, k]) => { const h = js('daerahBaku_(__a)', t); cek(t + ' → ' + p + ' / ' + (k || '-'), h && h.prov === p && h.kota === k, h); });
['', '-', 'Jl. Batu Indah No. 3', 'tidak tahu'].forEach(t => cek('tidak menebak: "' + t + '"', js('daerahBaku_(__a)', t) === null, js('daerahBaku_(__a)', t)));

console.log('2. Pembakuan industri');
[['Sawit', 'Perkebunan & Kelapa Sawit'], ['Industri Perkebunan Kelapa Sawit', 'Perkebunan & Kelapa Sawit'], ['Kontruksi', 'Konstruksi & Infrastruktur'], ['Sppg', 'Dapur MBG (SPPG)'], ['Penghuni Satuan Rumah Susun', 'Properti & Pusat Belanja'],
  ['Industri', 'Manufaktur Lainnya'], ['Asuransi', 'Lainnya'], ['-', '']].forEach(([t, g]) => cek((t || '(kosong)') + ' → ' + (g || '(kosong)'), (js('industriBaku_(__a)', t) || '') === g, js('industriBaku_(__a)', t)));

console.log('3. Nilai per perusahaan lokasi');
S.jalankanFungsi(ctx, 'setupAplikasi');
const ql = (id, pt, nilai, status, x) => Object.assign({ QL_ID: id, Nomor_QL: id, Timestamp: '2026-05-04 09:00:00', Nama_Perusahaan: pt, Kategori_Layanan: '01', Kode_Cabang: 'PST', Sales_Name: 'Sales A', Nilai_DPP: nilai, Nilai_Total: nilai, Status_QL: status, Bulan_Tutup_Buku: '2026-05', Tanggal_Won: status === 'Won' ? '2026-05-06' : '' }, x);
ctx.__d = {
  Customers: [{ ID: 'C1', Company_Name: 'PT Alfa Uji', City: 'Kab. Bekasi', Industry: 'Manufaktur' }, { ID: 'C2', Company_Name: 'PT Beta Uji', City: '', Industry: '' }, { ID: 'C3', Company_Name: 'PT Konsul Uji', City: 'Depok', Industry: 'Konsultan' }],
  Leads: [{ ID: 'L1', Company_Name: 'PT Beta Uji', City: 'Banten', Industry: 'Sawit' }, { ID: 'L2', Company_Name: 'PT Alfa Uji', City: 'Surabaya', Industry: 'Hotel' }],
  Daily_Activities: [{ Activity_ID: 'A1', Nama_Target: 'PT Beta Uji', Kota: 'Kota Cilegon' }],
  Quotations: [ql('Q1', 'PT Alfa Uji', 1000, 'Won'), ql('Q2', 'PT Konsul Uji', 100, 'Won', { Nama_Konsultan: 'PT Konsul Uji', Sub_Companies_Json: JSON.stringify([{ company: 'PT Alfa Uji', stack: '1' }, { company: 'PT Beta Uji' }, { company: 'PT Alfa Uji', stack: '2' }]) }),
    ql('Q3', 'PT Beta Uji [via PT Konsul Uji]', 500, 'Terkirim'), ql('Q4', 'PT Gama Uji', 70, 'Lost', { Kode_Cabang: 'SMG', Alasan_Lost: 'Harga' }), ql('Q5', 'PT Alfa Uji', 900, 'Digantikan'), ql('Q6', 'PT Alfa Uji', 900, 'Draft')]
};
vm.runInContext('kunci_(function () { Object.keys(__d).forEach(function (t) { DB.insert(t, JSON.parse(JSON.stringify(__d[t]))); }); })', ctx);
const token = (role, cabang) => vm.runInContext("buatSesi_({ email: '" + role + "@contoh.id', nama: 'Uji', role: '" + role + "', cabang: '" + cabang + "' })", ctx), adm = token('SUPERADMIN', 'Pusat');
const ambil = (p, t) => S.post(ctx, 'analisis.pasar', p, t || adm), th = { periode: 'TAHUN', tahun: '2026' };
let r = ambil(th); cek('aksi berhasil', r.ok, r.error);
const d = r.data, jml = (st, f) => d.baris.filter(b => b[2] === st && (!f || f(b))).reduce((a, b) => a + b[5], 0);
cek('total Won tidak terhitung dua kali', jml('Won') === 1100, jml('Won'));
const ex = S.post(ctx, 'exec.data', th, adm).data.kpi;
cek('Won & pipeline sama dengan Executive Summary', ex.won === jml('Won') && ex.pipeline === jml('Terkirim'), ex);
const q2 = d.baris.filter(b => b[0] === 'Q2');
cek('QL multi-perusahaan dibagi per lokasi, jumlahnya tetap', q2.length === 2 && q2[0][5] === 67 && q2[1][5] === 33 && q2.every(b => b[7] === 'PT Konsul Uji'), q2);
cek('Draft & Digantikan tidak dihitung', !d.baris.some(b => b[0] === 'Q5' || b[0] === 'Q6'));
cek('Customers didahulukan dari Leads', d.pt['pt alfa uji'].kota === 'Bekasi' && d.pt['pt alfa uji'].ind === 'Manufaktur Lainnya', d.pt['pt alfa uji']);
cek('provinsi dari Leads diperjelas kota dari Aktivitas', d.pt['pt beta uji'].kota === 'Cilegon' && d.pt['pt beta uji'].ind === 'Perkebunan & Kelapa Sawit', d.pt['pt beta uji']);
cek('perusahaan tanpa data tetap kosong', d.pt['pt gama uji'].prov === '' && d.pt['pt gama uji'].ind === '', d.pt['pt gama uji']);

console.log('4. Hak akses');
r = ambil(th, token('KEPALA_CABANG', 'Semarang')); cek('kepala cabang hanya melihat cabangnya', r.ok && r.data.baris.length === 1 && r.data.baris[0][0] === 'Q4', r);
r = ambil({ periode: 'TAHUN', tahun: '2026', cabang: 'PST' }, token('KEPALA_CABANG', 'Semarang')); cek('kepala cabang tidak bisa memilih cabang lain', r.ok && r.data.cabang === 'SMG', r.data && r.data.cabang);
['SALES', 'ANALIS'].forEach(x => { r = ambil(th, token(x, 'Pusat')); cek(x + ' ditolak', !r.ok && r.error.code === 'FORBIDDEN', r); });
console.log(gagal ? '\n' + gagal + ' GAGAL' : '\nSEMUA LULUS'); process.exit(gagal ? 1 : 0);
