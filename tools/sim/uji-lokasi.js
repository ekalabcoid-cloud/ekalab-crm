/* Uji mandiri (tanpa data asli): QL banyak lokasi setelah Deal — pelunasan menunggu semua LHU, tambah lokasi tanpa dobel, dan singkatan nama.
 * Pakai: node tools/sim/uji-lokasi.js */
'use strict';
const S = require('./gas-sim'), path = require('path'), fs = require('fs'), vm = require('vm');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); if (!ok) gagal++; };
S.jalankanFungsi(ctx, 'setupAplikasi');
const jalan = f => { ctx.__f = f; const h = S.jalankanFungsi(ctx, '__f').hasil; S.resetCache(); return h; };
const sub = a => JSON.stringify(a.map(x => ({ company: x[0], stack: x[1] || '', layanan: x[2] || '', siklusCode: 'ONCE', siklusLabel: 'Sekali Jalan (Putus)' })));
jalan(() => {
  const now = ctx.sekarang_();
  ctx.DB.insert('Users', [{ Timestamp: now, Nama: 'Dimas', Email: 'd@uji.id', Password: 'rahasia123', Role: 'SUPERADMIN', Cabang: 'Pusat' }]);
  const q = (id, lokasi, skema) => ({ QL_ID: 'QL-' + id, Timestamp: now, Nomor_QL: 'QL.' + id, Nama_Perusahaan: 'PT Klien ' + id, Kategori_Layanan: '03', Kode_Cabang: 'PST', Sales_Name: 'Dimas', Nilai_DPP: 100e6, Status_PPN: 'Non PPN', Nilai_Total: 100e6,
    Status_QL: 'Won', Tanggal_Won: now, Bulan_Tutup_Buku: '2026-12', Skema_Kontrak_Bayar: skema || 'Termin 50% DP - 50% Pelunasan', Sub_Companies_Json: lokasi ? sub(lokasi) : '' });
  ctx.DB.insert('Quotations', [q('A', [['PT A', 'CPP'], ['PT B', 'CPP'], ['PT C', 'CPP']]), q('B', [['PT A', 'CPP']]), q('C', [['PT A', 'C1'], ['PT B', 'C1']]), q('D', [['PT A', 'C1'], ['PT B', 'C1']]), q('E', null, '100% Setelah Selesai'),
    q('F', [['PT A', 'C1', 'RCA'], ['PT B', 'C1', 'RCA']]), q('G', [['PT D', ''], ['PT A', ''], ['PT B', ''], ['PT C', '']])]);
  // jejak kejadian lama: lokasi PT D disisipkan di atas, Tracking berisi PT C dua kali
  ctx.DB.insert('Job_Tracking', ['A', 'B', 'C', 'C'].map((c, i) => ({ Job_ID: 'JOB-G-S' + (i + 1), QL_ID: 'QL-G', Nomor_QL: 'QL.G', Nama_Perusahaan: 'PT ' + c, Tanggal_Won: now })));
  ctx.flush_();
});
const tok = S.post(ctx, 'auth.login', { email: 'd@uji.id', password: 'rahasia123' }).data.token, kirim = (a, p) => S.post(ctx, a, p, tok);
const fe = vm.createContext({ console, Date, tambahHari: () => '', selisihHari: () => 0, tglId: x => x, isoHari: () => '2026-12-29', Router: { daftar() {} } });
['termin.js', 'hal-tracking.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '../../frontend/js', f), 'utf8'), fe));
const semua = id => kirim('tracking.list', {}).data.jobs.filter(j => j.qlId === 'QL-' + id).reverse();
const daftar = id => semua(id).map(j => j.id.replace('JOB-' + id, '') + ' ' + j.company + (j.cerobong ? '|' + j.cerobong : ''));
const alur = (id, n) => fe.alurJob(semua(id)[n], 10, 2);
const edit = (id, t, x) => kirim('ql.edit', Object.assign({ id: 'QL-' + id, subText: t }, x || {}));
const lhu = id => kirim('tracking.simpan', { jobId: id, stage: 'REPORTING', stRep: 'LHU Final (Sudah TTD)' });
const bayar = (j, t, semuaJob) => kirim('tracking.simpan', { jobId: j.id, stage: 'FINANCE', syncQl: !!semuaJob, termin: { ver: semua(j.qlId.slice(3)).find(x => x.id === j.id).termin.ver, bayar: t } });
let r, a;

console.log('Pelunasan menunggu semua lokasi');
cek('tiga lokasi menjadi tiga pekerjaan', daftar('A').length === 3, daftar('A'));
cek('DP bisa ditagih sejak Won', alur('A', 0).tagihLbl === 'DP 50%', alur('A', 0).tagihLbl);
r = bayar(semua('A')[0], { t1: { st: 'Lunas', no: 'INV-1' } }, true); cek('DP lunas untuk semua lokasi', r.ok, r.error);
lhu('JOB-A-S1'); a = alur('A', 0);
cek('LHU 1 dari 3: pelunasan belum siap ditagih', !a.tagih.length && a.tunggu && a.tunggu[0] === 1 && a.tunggu[1] === 3 && a.tungguLbl === 'Pelunasan', a);
cek('bukan antrean Finance selama menunggu', a.jeda === true);
lhu('JOB-A-S2'); cek('LHU 2 dari 3: masih menunggu', !alur('A', 1).tagih.length);
lhu('JOB-A-S3'); cek('LHU lengkap: pelunasan siap ditagih di semua lokasi', [0, 1, 2].every(n => alur('A', n).tagihLbl === 'Pelunasan 50%' && !alur('A', n).tunggu), alur('A', 0));
bayar(semua('D')[0], { t1: { st: 'Lunas' } }, false); lhu('JOB-D-S1');
cek('penagihan terpisah: memakai LHU-nya sendiri', alur('D', 0).tagihLbl === 'Pelunasan 50%', alur('D', 0));
lhu('JOB-E'); cek('satu lokasi: langsung siap ditagih', alur('E', 0).tagihLbl === 'Pelunasan 100%', alur('E', 0));
r = kirim('tracking.batch', { qlId: 'QL-E' }); cek('batch tidak menahan pekerjaan utama', r.ok && alur('E', 0).tagih.length === 1, r.error);

console.log('Tambah lokasi setelah Deal');
lhu('JOB-C-S1');
r = edit('C', 'PT Baru (C9)\nPT A (C1)\nPT B (C1)'); cek('disisipkan di atas: satu pekerjaan baru, tidak dobel', JSON.stringify(daftar('C')) === JSON.stringify(['-S1 PT A|C1', '-S2 PT B|C1', '-S3 PT Baru|C9']), daftar('C'));
cek('pesan menyebut pekerjaan baru', /1 pekerjaan baru/.test(r.data && r.data.pesan), r);
edit('C', 'PT Baru (C9)\nPT A (C1)\nPT B (C1)'); cek('disimpan ulang: tidak bertambah', daftar('C').length === 3, daftar('C'));
edit('C', 'PT B (C1)\nPT Baru (C9)\nPT A (C1)'); cek('urutan ditukar: tidak bertambah', daftar('C').length === 3, daftar('C'));
cek('progres pekerjaan lama tetap', semua('C')[0].stRep === 'LHU Final (Sudah TTD)');
r = edit('C', 'PT B (C1)\nPT Baru (C9)\nPT A (C2)'); cek('cerobong ditulis ulang: tidak dobel dan dikabarkan', daftar('C').length === 3 && /masih tertulis: PT A \(C1\)/.test(r.data.pesan), r);
r = edit('C', 'PT B (C1)\nPT A (C1)'); cek('lokasi dihapus: pekerjaan tetap ada dan dikabarkan', daftar('C').length === 3 && /tidak ada di daftar baru: PT Baru \(C9\)/.test(r.data.pesan), r);
edit('B', 'PT Z (C1)\nPT A (CPP)'); a = daftar('B');
cek('dari satu lokasi menjadi dua: yang lama tetap PT A', a.length === 2 && a[0].indexOf(' PT A') === 0 && a[1].indexOf('PT Z') > 0, a);
edit('B', 'PT Y (C1)\nPT Z (C1)\nPT A (CPP)'); cek('ditambah lagi di atas: tiga pekerjaan', daftar('B').length === 3, daftar('B'));
edit('F', 'CGA:\nPT A (C1)\nRCA:\nPT A (C1)\nPT B (C1)'); a = semua('F').map(j => j.catSampling);
cek('lokasi sama dengan paket uji lain dianggap pekerjaan baru', a.length === 3 && a[2] === 'Paket Uji: CGA', a);
edit('G', undefined, { dpp: 90e6 }); cek('hanya nilai yang diubah: daftar pekerjaan lama tidak disentuh', daftar('G').length === 4, daftar('G'));
jalan(() => ctx.sinkronSemuaJob_()); cek('sinkron menyeluruh tidak menambah pekerjaan', ['A', 'B', 'C', 'F', 'G'].map(k => daftar(k).length).join() === '3,3,3,3,4');

console.log('Singkatan nama');
[['PT GCNS', 'PT GCNS'], ['GCNS', 'GCNS'], ['OSMI', 'OSMI'], ['PT Bukit BSI', 'PT Bukit BSI'], ['PT ASTRA AGRO LESTARI', 'PT Astra Agro Lestari'], ['PT ASTRA AGRO LESTARI TBK', 'PT Astra Agro Lestari TBK'], ['pt gcns jaya', 'PT Gcns Jaya'],
  ['PT ITSS INDONESIA', 'PT Itss Indonesia'], ['Rsud Depok', 'RSUD Depok'], ['PT INDOCEMENT', 'PT Indocement'], ['PT GCNS MOROWALI', 'PT GCNS Morowali'], ['PT. Astra Agro', 'PT Astra Agro']]
  .forEach(x => { const y = ctx.normalNamaPT_(x[0]); cek(x[0] + ' → ' + x[1], y === x[1] && ctx.normalNamaPT_(y) === y, y); });
cek('GCNS dan Gcns dianggap perusahaan yang sama', ctx.kunciPT_('PT Gcns') === ctx.kunciPT_('PT GCNS'));
console.log(gagal ? '\n' + gagal + ' GAGAL' : '\nSemua lulus'); process.exit(gagal ? 1 : 0);
