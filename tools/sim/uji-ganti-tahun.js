/* Uji mandiri (tanpa data asli): tutup buku Desember, penomoran QL dan WO saat ganti tahun, serta bulan buku di layar.
 * Pakai: node tools/sim/uji-ganti-tahun.js */
'use strict';
const S = require('./gas-sim'), path = require('path'), fs = require('fs'), vm = require('vm');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); if (!ok) gagal++; };
S.jalankanFungsi(ctx, 'setupAplikasi');
const jalan = fn => { ctx.__x = fn; return S.jalankanFungsi(ctx, '__x').hasil; };
const tgl = s => new Date(s + 'T10:00:00');
jalan(() => { ctx.DB.update('Pengaturan', 'YEAR_END_CUTOFF_JSON', { Setting_Value: '{"2026":"2026-12-23"}' }); ctx.flush_(); }); S.resetCache();

console.log('1. Tutup buku 23 Desember 2026');
[['2026-12-23', '2026-12'], ['2026-12-24', '2027-01'], ['2026-12-31', '2027-01'], ['2027-01-25', '2027-01'], ['2027-01-26', '2027-02'], ['2027-12-25', '2027-12'], ['2027-12-26', '2028-01']]
  .forEach(([d, bb]) => { const h = jalan(() => ctx.bulanBuku_(tgl(d))); cek(d + ' masuk buku ' + bb, h === bb, h); });
const p = jalan(() => { const o = ctx.periodeLap_({ periode: 'TAHUN', tahun: '2027' }); return o.label; });
cek('tahun buku 2027 mulai setelah 23 Desember 2026', /cut-off 23\/12\/2026/.test(p), p);

console.log('2. Nomor QL');
jalan(() => { ctx.DB.insert('Quotations', [{ QL_ID: 'A', Nomor_QL: 'QL.01.PST.0041.XII.2026', Status_QL: 'Draft' }, { QL_ID: 'B', Nomor_QL: 'QL.01.PST.0007.I.2026', Status_QL: 'Won' }]); ctx.flush_(); });
const no = d => jalan(() => ctx.nomorQLBaru_('01', 'PST', tgl(d)));
cek('24 Desember tetap melanjutkan nomor Desember 2026', no('2026-12-24') === 'QL.01.PST.0042.XII.2026', no('2026-12-24'));
cek('1 Januari 2027 mulai dari 0001', no('2027-01-01') === 'QL.01.PST.0001.I.2027', no('2027-01-01'));

console.log('3. Nomor WO');
const T = '{NO}/EKA-LHU/{BULAN}/{TAHUN}', J = a => a.map(w => ({ Nomor_WO_LHU: w, Tanggal_Won: '2026-12-20' })), urut = (a, th, t) => jalan(() => ctx.urutWoBaru_(J(a), t || T, th));
const wo26 = ['017/EKA-LHU/XI/2026', '018/EKA-LHU/XII/2026', '018/EKA-LHU/XII/2026', '', '250/EKA-LHU/XII/2025'];
cek('Desember 2026 melanjutkan nomor terbesar', urut(wo26, 2026) === 19, urut(wo26, 2026));
cek('Januari 2027 mulai dari 1', urut(wo26, 2027) === 1);
cek('WO kedua Januari 2027 menjadi 2', urut(wo26.concat('001/EKA-LHU/I/2027'), 2027) === 2);
cek('format lain tetap terhitung', urut(['EKA-A', 'EKA-B'], 2026) === 3 && urut(['LHU.007(2027)'], 2027, 'LHU.{NO}({TAHUN})') === 8);

console.log('4. Bulan buku di layar sama dengan backend');
const src = fs.readFileSync(path.join(__dirname, '../../frontend/js/hal-ql.js'), 'utf8').match(/function bulanBukuIni\(\) \{[\s\S]*?\n\}/)[0];
const layar = (d, des) => { const D = tgl(d); return vm.runInNewContext(src + ';bulanBukuIni()', { Date: function () { return D; }, String, Sesi: { boot: { pengaturan: { cutoff: 25, cutoffDes: des } } },
  isoHari: x => x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2) }); };
['2026-11-25', '2026-11-26', '2026-12-21', '2026-12-23', '2026-12-24', '2026-12-31', '2027-01-01', '2027-01-26'].forEach(d => { const a = layar(d, '2026-12-23'), b = jalan(() => ctx.bulanBuku_(tgl(d))); cek(d + ' → ' + b, a === b, a); });

console.log(gagal ? '\n✗ ' + gagal + ' gagal' : '\n✓ semua lulus');
process.exit(gagal ? 1 : 0);
