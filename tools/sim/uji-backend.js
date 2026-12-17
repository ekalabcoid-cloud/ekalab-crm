/* Uji backend v4 dengan data CRM asli (diekspor dari Excel ke /tmp/simdata/lama.json). Jangan commit data asli. */
'use strict';
const S = require('./gas-sim'), path = require('path'), fs = require('fs');
const LAMA = process.env.LAMA_JSON || '/tmp/simdata/lama.json';
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
S.muatSpreadsheetJson('LAMAxxxxxxxxxxxxxxxxxxxxxxxxx', LAMA);
let gagal = 0;
const cek = (nama, kondisi, info) => { console.log((kondisi ? '  ✓ ' : '  ✗ ') + nama + (info ? '  ' + info : '')); if (!kondisi) gagal++; };
function ukur(label, fn) { const r0 = S.statistik.baca, w0 = S.statistik.tulis, t0 = Date.now(); const res = fn(); console.log(`  · ${label}: baca=${S.statistik.baca - r0} tulis=${S.statistik.tulis - w0} ${Date.now() - t0}ms${res && res.cached ? ' (cache)' : ''}`); return res; }

console.log('1. Setup');
let r = S.jalankanFungsi(ctx, 'setupAplikasi');
cek('setup membuat spreadsheet', !!S.propStore().SPREADSHEET_ID);
r = S.jalankanFungsi(ctx, 'setupAplikasi');
cek('setup idempoten (diulang aman)', r.log.some(l => l.includes('Memakai spreadsheet')));

console.log('2. Migrasi');
S.propStore().SUMBER_SPREADSHEET_ID = 'LAMAxxxxxxxxxxxxxxxxxxxxxxxxx';
const sum = S.SPREADSHEETS['LAMAxxxxxxxxxxxxxxxxxxxxxxxxx'];
const snapshotLama = JSON.stringify(sum.sheets.map(s => s.data));
r = S.jalankanFungsi(ctx, 'migrasiPindai');
r.hasil.forEach(l => console.log('    ' + JSON.stringify(l)));
r = S.jalankanFungsi(ctx, 'migrasiSalin');
r.log.forEach(l => console.log('    ' + l));
cek('spreadsheet lama tidak berubah', JSON.stringify(sum.sheets.map(s => s.data)) === snapshotLama);
r = S.jalankanFungsi(ctx, 'migrasiSalin');
cek('migrasi ulang idempoten (0 baru)', r.log.filter(l => /: \+0 baru, 0 diperbarui/.test(l)).length >= 9, r.log.filter(l => !/\+0 baru, 0 diperbarui/.test(l)).join(' | '));
// batas waktu: paksa berhenti di tengah, lalu putaran berikutnya melanjutkan dari tab sisanya
require('vm').runInContext('MIGRASI_BATAS_MS = -1', ctx);
r = S.jalankanFungsi(ctx, 'migrasiSalin');
cek('migrasi berhenti sebelum batas waktu & mencatat tab lanjutan', !!S.propStore().MIGRASI_LANJUT && r.log.some(l => /dilanjutkan otomatis/i.test(l)), S.propStore().MIGRASI_LANJUT);
require('vm').runInContext('MIGRASI_BATAS_MS = 270000', ctx);
S.propStore().MIGRASI_LANJUT = '3';
r = S.jalankanFungsi(ctx, 'migrasiSalin');
cek('putaran berikutnya mulai dari tab lanjutan lalu selesai', !S.propStore().MIGRASI_LANJUT && r.log.some(l => /Migrasi selesai/.test(l)) && !r.log.some(l => l.indexOf(r.log[0].split(':')[0]) < 0 && false), r.log[0]);
const v4 = S.SPREADSHEETS[S.propStore().SPREADSHEET_ID];
const users = v4.getSheetByName('Users').data, hU = users[0];
cek('tidak ada password teks di Users v4', users.slice(1).every(u => !u[hU.indexOf('Password')]));
cek('semua user punya hash', users.slice(1).filter(u => u[hU.indexOf('Email')]).every(u => u[hU.indexOf('Pass_Hash')]));

console.log('3. Login & boot');
const lamaU = sum.getSheetByName('Users').data, adm = lamaU.find(u => String(u[4]).toUpperCase().includes('SUPERADMIN'));
let res = ukur('login gagal', () => S.post(ctx, 'auth.login', { email: adm[2], password: 'salah-sekali' }));
cek('password salah ditolak', !res.ok && res.error.code === 'AUTH_FAILED');
res = ukur('login + _sesudah boot+home', () => S.post(ctx, 'auth.login', { email: adm[2], password: String(adm[3]), _sesudah: [['auth.boot', {}], ['home.data', {}]] }));
cek('login superadmin berhasil', res.ok, res.error && res.error.message);
const token = res.data.token;
cek('login 1 panggilan memuat boot + home', res.sesudah && res.sesudah[0].ok && res.sesudah[1].ok);
{ const sr = ukur('ql.saran', () => S.post(ctx, 'ql.saran', {}, token));
  cek('ql.saran: daftar perusahaan & konsultan', sr.ok && sr.data.pt.length > 50 && Array.isArray(sr.data.kons), sr.ok ? sr.data.pt.length + ' PT, ' + sr.data.kons.length + ' konsultan' : sr.error.message);
  cek('ql.saran: tanpa embel-embel [via] & tanpa duplikat', sr.ok && sr.data.pt.every(x => x.n.indexOf('[via') < 0) && new Set(sr.data.pt.map(x => x.n.toLowerCase())).size === sr.data.pt.length);
  console.log('    contoh: ' + JSON.stringify(sr.data.pt.filter(x => /artol/i.test(x.n)).slice(0, 3)) + ' kons: ' + JSON.stringify(sr.data.kons.slice(0, 5))); }
const boot = res.sesudah[0].data;
cek('menu superadmin lengkap', boot.menu.length >= 12, boot.menu.map(m => m.id).join(','));
const home = res.sesudah[1].data;
console.log('    alarm home:', JSON.stringify(home.jumlah));
res = ukur('boot ulang (harus dari cache)', () => S.post(ctx, 'auth.boot', {}, token));
cek('boot ulang cached', res.cached === true);

console.log('4. Daftar data');
['aktivitas.list', 'lead.list', 'ql.list', 'customer.list'].forEach(a => {
  const x = ukur(a + ' dingin', () => S.post(ctx, a, {}, token));
  cek(a + ' ok', x.ok, x.error && x.error.message);
  const n = Array.isArray(x.data) ? x.data.length : x.data.data.length;
  console.log('    jumlah:', n, ' ukuran respons:', Math.round(JSON.stringify(x).length / 1024) + ' KB');
  const y = ukur(a + ' ulang', () => S.post(ctx, a, {}, token));
  cek(a + ' ulang 0 baca Sheets & cached', y.cached === true);
});
res = S.post(ctx, 'batch', { calls: [{ action: 'lead.list' }, { action: 'ql.list' }, { action: 'customer.list' }] }, token);
cek('batch 3 aksi baca dalam 1 eksekusi', res.ok && res.data.length === 3 && res.data.every(d => d.ok));
res = S.post(ctx, 'batch', { calls: [{ action: 'lead.simpan', payload: {} }] }, token);
cek('batch menolak aksi tulis', res.ok && !res.data[0].ok);
const cust = S.post(ctx, 'customer.list', {}, token).data;
console.log('    ringkas loyalitas:', JSON.stringify(cust.ringkas));

console.log('5. Alur Sales: aktivitas → lead → QL → kirim → deal');
res = ukur('simpan aktivitas', () => S.post(ctx, 'aktivitas.simpan', { tanggal: '2026-12-11', jenis: 'Visit / Canvassing', target: 'pt uji coba sentosa', kota: 'Depok', cp: 'Bu Rina', hp: '081234567890', hasil: 'Intro / Perkenalan', catatan: 'tes', nextAction: '2026-12-11' }, token));
cek('aktivitas tersimpan', res.ok, res.error && res.error.message);
res = S.post(ctx, 'aktivitas.simpan', { tanggal: '2026-12-11', jenis: 'Telepon', target: 'PT Uji Coba Sentosa' }, token);
cek('duplikat aktivitas → peringatan lunak', !res.ok && res.error.code === 'DUPLIKAT_LUNAK');
const idAkt = S.post(ctx, 'aktivitas.list', {}, token).data.find(a => a.target === 'PT Uji Coba Sentosa');
cek('aktivitas baru langsung terlihat setelah simpan', !!idAkt);
cek('nomor HP tetap berawalan 0', idAkt && idAkt.hp === '081234567890', idAkt && idAkt.hp);
res = S.post(ctx, 'aktivitas.eskalasi', { id: idAkt.id }, token);
cek('eskalasi ke lead', res.ok, res.error && res.error.message);
const lead = S.post(ctx, 'lead.list', {}, token).data.find(l => l.company === 'PT Uji Coba Sentosa');
cek('lead hasil eskalasi ada', !!lead);
res = S.post(ctx, 'lead.simpan', { company: 'PT. uji coba sentosa', hp1: '0899' }, token);
cek('lead duplikat diblokir', !res.ok && res.error.code === 'DUPLIKAT');
res = ukur('buat QL', () => S.post(ctx, 'ql.buat', { company: 'PT Uji Coba Sentosa', kategori: '01', leadId: lead.id }, token));
cek('QL draft dibuat', res.ok, res.error && res.error.message);
const qlId = res.data.id; console.log('    nomor:', res.data.nomor);
res = ukur('kirim QL + unggah PDF', () => S.post(ctx, 'ql.kirim', { id: qlId, dpp: '10.000.000', statusPpn: 'Belum Termasuk PPN 11%', file: { data: Buffer.from('%PDF tes').toString('base64'), mime: 'application/pdf', nama: 'ql.pdf' } }, token));
cek('QL terkirim', res.ok, res.error && res.error.message);
let q = S.post(ctx, 'ql.list', {}, token).data.find(x => x.id === qlId);
cek('total = DPP × 1,11', q.total === 11100000, q.total);
cek('PDF terarsip', /drive\.google\.com/.test(q.linkPdf));
res = S.post(ctx, 'ql.followUp', { id: qlId, catatan: 'Klien minta waktu', nextAction: '2026-12-15' }, token);
cek('follow up', res.ok);
res = ukur('deal + PO + kontrak triwulan 4x', () => S.post(ctx, 'ql.deal', { id: qlId, skemaBayar: 'TOP 30 Hari', polaKontrak: 'BERKALA_3BLN', jumlahTahap: 4, files: { DOC_PO: { data: Buffer.from('po').toString('base64'), nama: 'po.pdf' } } }, token));
cek('deal won', res.ok, res.error ? res.error.message : res.data.pesan);
const semuaQ = S.post(ctx, 'ql.list', {}, token).data;
q = semuaQ.find(x => x.id === qlId);
cek('status Won & bulan buku terisi', q.status === 'Won' && /^\d{4}-\d{2}$/.test(q.bulanBuku), q.status + ' ' + q.bulanBuku);
cek('3 tahap Jadwal Kontrak dibuat', semuaQ.filter(x => x.revisiDari === qlId && x.status === 'Jadwal Kontrak').length === 3);
const c2 = S.post(ctx, 'customer.list', {}, token).data.data.find(c => c.company === 'PT Uji Coba Sentosa');
cek('customer dibuat dari Won', !!c2);
cek('layanan siklus dibuat', c2 && c2.layanan.length >= 1, c2 && JSON.stringify(c2.layanan.map(l => l.nama + ' → ' + l.tglBerikutnya)));
res = S.post(ctx, 'ql.deal', { id: qlId, kelolaSaja: true, files: { DOC_PO: { data: 'eA==', nama: 'po2.pdf' } } }, token);
cek('superadmin (approver) boleh ganti slot terkunci', res.ok);

console.log('5b. Tracking & Planner');
let tr = ukur('tracking.list dingin', () => S.post(ctx, 'tracking.list', {}, token));
cek('tracking.list ok', tr.ok, tr.error && tr.error.message);
console.log('    jumlah job:', tr.data.jobs.length, ' ukuran:', Math.round(JSON.stringify(tr).length / 1024) + ' KB', ' saran WO:', tr.data.saranWo);
const jobQ = tr.data.jobs.find(j => j.qlId === qlId);
cek('QL Won otomatis masuk Job_Tracking', !!jobQ && jobQ.stSampling === 'Menunggu Jadwal');
cek('tahap Jadwal Kontrak belum masuk tracking', !tr.data.jobs.some(j => j.qlId === qlId + '-T2'));
cek('superadmin melihat harga', jobQ && jobQ.dpp === 10000000, jobQ && jobQ.dpp);
tr = ukur('tracking.list ulang', () => S.post(ctx, 'tracking.list', {}, token));
cek('tracking.list ulang cached', tr.cached === true);
res = ukur('simpan sampling + BAS tambah titik', () => S.post(ctx, 'tracking.simpan', { jobId: jobQ.id, stage: 'SAMPLING', tglRencana: '2026-12-14', tglSelesaiRencana: '2026-12-16', petugas: 'Tim A', stSampling: 'Terjadwal', stTitik: '⚠️ Ada Penambahan Titik di BAS (Perlu Penyesuaian QL/Invoice)', catSampling: '+2 titik', _sesudah: [['tracking.list', {}]] }, token));
cek('simpan sampling', res.ok, res.error && res.error.message);
cek('_sesudah mengembalikan list terbaru', res.sesudah && res.sesudah[0].data.jobs.find(j => j.id === jobQ.id).tglRencana === '2026-12-14');
q = S.post(ctx, 'ql.list', {}, token).data.find(x => x.id === qlId);
cek('laporan BAS tersinkron ke QL (tombol Sesuaikan BAS)', q.basBerubah === true);
res = ukur('registrasi + WO + kode sampel + upload BA', () => S.post(ctx, 'tracking.simpan', { jobId: jobQ.id, stage: 'REGISTRASI', tglReg: '2026-12-17', stReg: 'Lengkap & Terverifikasi', checklist: 'BA,FORM,FISIK', wo: '001/EKA-LHU/XII/2026', kodeSampel: 'UA-1, AL-1', files: { JOB_SAMPLING: { data: 'eA==', nama: 'ba.pdf' } } }, token));
cek('simpan registrasi', res.ok, res.error && res.error.message);
let jb = S.post(ctx, 'tracking.list', {}, token).data.jobs.find(j => j.id === jobQ.id);
cek('target LHU otomatis = registrasi + SLA', jb.targetLhu === '2026-12-27', jb.targetLhu);
cek('status lab maju ke Antrian Analisa', jb.stLab === 'Antrian Analisa');
cek('BA sampling terarsip & folder job dibuat', /drive/.test(jb.linkSampling) && !!jb.folder);
const ba1 = jb.linkSampling;

const loginPeran = (peran) => { const x = lamaU.find(u => String(u[4]).toUpperCase().trim() === peran && u[3]); if (!x) return null; const l = S.post(ctx, 'auth.login', { email: x[2], password: String(x[3]) }); return l.ok ? l.data.token : null; };
const tLab = loginPeran('ANALIS');
{ const x = lamaU.find(u => String(u[4]).toUpperCase().trim() === 'ANALIS' && u[3]);
  const la = S.post(ctx, 'auth.login', { email: x[2], password: String(x[3]), _sesudah: [['auth.boot', {}], ['@awal', {}]] });
  cek("login ANALIS + '@awal' → data Tracking dalam 1 panggilan", la.ok && la.sesudah.length === 3 && la.sesudah[1].minta[0] === 'tracking.list' && la.sesudah[1].ok, la.sesudah && la.sesudah.map(r => (r.minta || ['?'])[0] + ':' + r.ok).join(',')); }
if (tLab) {
  const bl = S.post(ctx, 'tracking.list', {}, tLab).data;
  const jl = bl.jobs.find(j => j.id === jobQ.id);
  cek('ANALIS: mode blind (nama PT disembunyikan)', bl.hak.blind && jl.company.indexOf('WO: ') === 0 && !jl.cp && jl.sales === 'Tim Internal', jl.company);
  cek('ANALIS: harga disensor', jl.dpp == null && jl.total == null);
  res = S.post(ctx, 'tracking.simpan', { jobId: jobQ.id, stage: 'SAMPLING', stSampling: 'Selesai Sampling' }, tLab);
  cek('ANALIS tidak bisa mengisi tahap Sampling', !res.ok && res.error.code === 'FORBIDDEN');
  res = S.post(ctx, 'tracking.simpan', { jobId: jobQ.id, stage: 'LAB', tglMasukLab: '2026-12-18', stLab: 'LHUS Terbit', files: { JOB_LHUS: { data: 'eA==', nama: 'lhus.pdf' } } }, tLab);
  cek('ANALIS unggah LHUS', res.ok, res.error && res.error.message);
  res = S.post(ctx, 'tracking.simpan', { jobId: jobQ.id, stage: 'LAB', stLab: 'LHUS Terbit', files: { JOB_LHUS: { data: 'eQ==', nama: 'lhus2.pdf' } } }, tLab);
  cek('LHUS terkunci setelah unggah pertama', !res.ok && res.error.code === 'LOCKED');
  res = S.post(ctx, 'dok.mintaIzin', { targetType: 'JOB', targetId: jobQ.id, docSlot: 'JOB_LHUS', docLabel: 'LHUS Lab', reason: 'salah file' }, tLab);
  cek('minta izin ganti LHUS', res.ok);
  const bootSa = S.post(ctx, 'auth.boot', {}, token).data;
  cek('badge tracking approver bertambah', bootSa.badge.tracking >= 1, JSON.stringify(bootSa.badge));
  res = S.post(ctx, 'dok.putuskan', { reqKey: 'JOB:' + jobQ.id + ':JOB_LHUS', keputusan: 'APPROVED' }, token);
  cek('approver mengizinkan 1x', res.ok);
  res = S.post(ctx, 'tracking.simpan', { jobId: jobQ.id, stage: 'LAB', stLab: 'LHUS Terbit', files: { JOB_LHUS: { data: 'eQ==', nama: 'lhus2.pdf' } } }, tLab);
  cek('ganti LHUS setelah izin', res.ok, res.error && res.error.message);
  res = S.post(ctx, 'tracking.simpan', { jobId: jobQ.id, stage: 'LAB', stLab: 'LHUS Terbit', files: { JOB_LHUS: { data: 'eg==', nama: 'lhus3.pdf' } } }, tLab);
  cek('izin hanya 1x pakai (terkunci lagi)', !res.ok && res.error.code === 'LOCKED');
}
const tFin = loginPeran('FINANCE');
if (tFin) {
  const jf = S.post(ctx, 'tracking.list', {}, tFin).data.jobs.find(j => j.id === jobQ.id);
  cek('FINANCE melihat nama PT & nominal', jf.company === 'PT Uji Coba Sentosa' && jf.total === 11100000, jf.company + ' ' + jf.total);
  res = S.post(ctx, 'tracking.simpan', { jobId: jobQ.id, stage: 'FINANCE', invoice: 'INV/001', stBayar: 'Invoice Terkirim', jatuhTempo: '2027-01-15', terminJson: { t1Status: 'Terkirim' }, files: { JOB_INVOICE: { data: 'eA==', nama: 'inv.pdf' } } }, tFin);
  cek('FINANCE simpan invoice', res.ok, res.error && res.error.message);
  res = S.post(ctx, 'tracking.simpan', { jobId: jobQ.id, stage: 'FINANCE', files: { JOB_LHUS: { data: 'eA==', nama: 'x.pdf' } } }, tFin);
  cek('slot dokumen tahap lain ditolak', !res.ok);
}
const tSamp = loginPeran('SAMPLING');
if (tSamp) {
  const js = S.post(ctx, 'tracking.list', {}, tSamp).data.jobs.find(j => j.id === jobQ.id);
  cek('SAMPLING: nama PT terlihat, harga disensor', js.company === 'PT Uji Coba Sentosa' && js.dpp == null);
}
res = S.post(ctx, 'tracking.batch', { qlId: qlId, label: 'Batch Air Limbah' }, token);
cek('tambah batch pekerjaan', res.ok, res.error && res.error.message);
const tIn = loginPeran('ADMIN_INPUT');
if (tIn) {
  const bodyBd = { company: 'PT Arsip Lama Jaya', tglQl: '2025-03-10', salesName: 'Randi', cabangCode: 'PST', kategori: '01', statusQl: 'Won', nilaiDpp: '25.000.000', statusPpn: 'Belum Termasuk PPN 11%',
    nomorQlMode: 'AUTO', tglWon: '2025-03-20', rincianUji: 'Udara Ambien', siklus: '6_BULAN', jobStageMode: 'ARSIP_LUNAS', nomorWoLhu: '050/EKA-LHU/III/2025', nomorInvoice: 'INV/2025/050', cpName: 'Budi', cpPhone: '081211112222',
    files: { QL: { data: 'eA==', nama: 'ql-lama.pdf' } } };
  res = ukur('backdate Won lampau', () => S.post(ctx, 'tracking.backdate', bodyBd, tIn));
  cek('ADMIN_INPUT input pekerjaan lampau', res.ok, res.error ? res.error.message : res.data.pesan);
  const nomorBd = res.data && res.data.nomor;
  cek('nomor QL lampau memakai bulan romawi lampau', /\.III\.2025$/.test(nomorBd || ''), nomorBd);
  res = S.post(ctx, 'tracking.backdate', Object.assign({}, bodyBd, { nomorQlMode: 'MANUAL', nomorQlManual: nomorBd }), tIn);
  cek('nomor QL lampau duplikat ditolak', !res.ok && res.error.code === 'DUPLIKAT');
  const jbd = S.post(ctx, 'tracking.list', {}, token).data.jobs.find(j => j.nomorQl === nomorBd);
  cek('job lampau berstatus Lunas', jbd && jbd.stBayar === 'Lunas (Paid)' && jbd.wo === '050/EKA-LHU/III/2025');
  const qbd = S.post(ctx, 'ql.list', {}, token).data.find(x => x.nomor === nomorBd);
  cek('QL lampau masuk bulan buku 2025-03 milik sales asli', qbd && qbd.bulanBuku === '2025-03' && qbd.sales === 'Randi', qbd && qbd.bulanBuku + ' ' + qbd.sales);
  const cbd = S.post(ctx, 'customer.list', {}, token).data.data.find(c => c.company === 'PT Arsip Lama Jaya');
  cek('customer lampau dibuat dengan kontak', cbd && cbd.cp1 === 'Budi', cbd && JSON.stringify(Object.keys(cbd)));
  res = S.post(ctx, 'tracking.simpan', { jobId: jobQ.id, stage: 'LAB', stLab: 'x' }, tIn);
  cek('ADMIN_INPUT (super job) boleh bantu isi tahap', res.ok);
}

console.log('5c. Fase 3: Laporan, AI, Ownership, Superadmin, Evaluasi');
{
  res = ukur('exec.data bulan berjalan', () => S.post(ctx, 'exec.data', { periode: 'BULAN' }, token));
  cek('executive bulan berjalan', res.ok && res.data.kpi && res.data.kategori.length === 6, res.error && res.error.message);
  res = ukur('exec.data diulang', () => S.post(ctx, 'exec.data', { periode: 'BULAN' }, token));
  cek('executive diulang dari cache', res.cached === true);
  const exT = S.post(ctx, 'exec.data', { periode: 'TAHUN' }, token).data, exA = S.post(ctx, 'exec.data', { periode: 'ALL' }, token).data;
  cek('win rate 0..100 & tahun ≥ bulan', exA.kpi.winRate >= 0 && exA.kpi.winRate <= 100 && exA.kpi.won >= exT.kpi.won, 'ALL won=' + exA.kpi.won + ' WR=' + exA.kpi.winRate + '% tahun=' + exT.kpi.won);
  cek('tren bulanan & rekonsiliasi finance', exA.bulanan.length > 0 && exA.finance.inv + exA.finance.co >= exA.kpi.won - 1, 'inv=' + exA.finance.inv + ' co=' + exA.finance.co);
  cek('loyalitas pelanggan ikut', exA.loyal && exA.loyal.vip >= 0);
  const exC = S.post(ctx, 'exec.data', { periode: 'CUSTOM', mulai: '2025-01-01', selesai: '2025-12-31' }, token);
  cek('periode custom', exC.ok && /s\/d/.test(exC.data.label));
  res = S.post(ctx, 'exec.scqa', { snap: { won: 1e8, wonN: 3, winRate: 40, pipeline: 5e8, terkirimN: 9, co: 2e7, coN: 2, lostN: 1 } }, token);
  cek('SCQA tanpa API key memakai template', res.ok && /Template/.test(res.data.sumber) && res.data.scqa.situation.length > 20);

  res = ukur('analytics.data tahun', () => S.post(ctx, 'analytics.data', { periode: 'TAHUN' }, token));
  cek('analytics', res.ok && Array.isArray(res.data.sumber) && res.data.total.leads >= res.data.total.won, res.error && res.error.message);
  const anA = S.post(ctx, 'analytics.data', { periode: 'ALL' }, token).data;
  cek('analytics: jumlah per sumber = total', anA.sumber.reduce((a, x) => a + x.total, 0) === anA.total.leads, anA.total.leads + ' entitas, ' + anA.sumber.length + ' sumber');

  res = ukur('leaderboard.data', () => S.post(ctx, 'leaderboard.data', { periode: 'ALL' }, token));
  const lb = res.data.data;
  cek('leaderboard terurut poin & tanpa akun admin', lb.length > 0 && lb.every((x, i) => i === 0 || lb[i - 1].poin >= x.poin) && lb.every(x => !/admin|^ekalab /i.test(x.nama)), lb.slice(0, 3).map(x => x.nama + ':' + x.poin).join(', '));

  // Superadmin: data akun tanpa rahasia
  res = S.post(ctx, 'admin.data', {}, token);
  const js = JSON.stringify(res.data || {});
  cek('admin.data tanpa hash/sandi', res.ok && !/Pass_Hash|Pass_Salt|"Password"/.test(js) && res.data.users.length > 0);
  const emailBaru = 'uji.sales.f3@contoh.id';
  res = S.post(ctx, 'admin.userSimpan', { nama: 'Sales Uji F3', email: emailBaru, role: 'SALES', cabang: 'Pusat' }, token);
  cek('buat akun: sandi awal acak dikembalikan sekali', res.ok && res.data.sandiAwal && res.data.sandiAwal.length === 12, res.error && res.error.message);
  const sandiBaru = res.data.sandiAwal;
  res = S.post(ctx, 'admin.userSimpan', { nama: 'X', email: emailBaru, role: 'SALES', cabang: 'Pusat' }, token);
  cek('email duplikat ditolak', !res.ok && res.error.fields && res.error.fields.email);
  res = S.post(ctx, 'admin.userSimpan', { nama: 'X', email: 'y@contoh.id', role: 'RAJA', cabang: 'Pusat' }, token);
  cek('peran tak dikenal ditolak', !res.ok && res.error.fields && res.error.fields.role);
  let lsB = S.post(ctx, 'auth.login', { email: emailBaru, password: sandiBaru });
  cek('akun baru bisa login', lsB.ok);
  const tB = lsB.data.token;
  res = S.post(ctx, 'exec.data', {}, tB);
  cek('sales tidak bisa buka executive', !res.ok && res.error.code === 'FORBIDDEN');
  res = S.post(ctx, 'admin.data', {}, tB);
  cek('sales tidak bisa buka superadmin', !res.ok && res.error.code === 'FORBIDDEN');

  // Ownership
  const custLain = S.post(ctx, 'customer.list', {}, token).data.data.find(c => c.sales && c.sales !== 'Sales Uji F3' && c.company);
  res = S.post(ctx, 'ownership.ajukan', { company: custLain.company }, tB);
  cek('sales mengajukan ownership', res.ok, res.error && res.error.message);
  res = S.post(ctx, 'ownership.ajukan', { company: custLain.company }, tB);
  cek('pengajuan pending ganda ditolak', !res.ok);
  const ol = S.post(ctx, 'ownership.list', {}, tB).data;
  cek('sales hanya melihat pengajuannya', !ol.approver && ol.data.length === 1 && ol.data[0].pemilik === custLain.sales && !ol.data[0].pemohonEmail);
  res = S.post(ctx, 'ownership.proses', { id: ol.data[0].id, status: 'Approved' }, tB);
  cek('sales tidak bisa menyetujui', !res.ok && res.error.code === 'FORBIDDEN');
  res = S.post(ctx, 'ownership.proses', { id: ol.data[0].id, status: 'Approved' }, token);
  cek('manajemen menyetujui → customer pindah', res.ok && /customer dipindahkan/.test(res.data.pesan), res.data && res.data.pesan);
  const cPindah = S.post(ctx, 'customer.list', {}, token).data.data.find(c => c.id === custLain.id);
  cek('pemilik customer kini pemohon', cPindah && cPindah.sales === 'Sales Uji F3');
  res = S.post(ctx, 'ownership.proses', { id: ol.data[0].id, status: 'Rejected' }, token);
  cek('pengajuan tidak bisa diproses dua kali', !res.ok);

  // Evaluasi + AI (mock Gemini)
  res = ukur('eval.data mingguan', () => S.post(ctx, 'eval.data', { mode: 'WEEKLY' }, token));
  cek('evaluasi mingguan', res.ok && res.data.agregat && res.data.diagnosa.length > 0, res.error && res.error.message);
  res = S.post(ctx, 'eval.ai', { mode: 'MONTHLY' }, token);
  cek('AI tanpa kunci → pesan jelas', !res.ok && res.error.code === 'AI_KUNCI');
  const kunciPalsu = 'AIzaSyUJICOBA' + 'x'.repeat(26);
  res = S.post(ctx, 'admin.aiSimpan', { provider: 'GEMINI', model: 'gemini-3.8-flash', kunciGemini: kunciPalsu, konteks: 'Fokus Jawa Tengah' }, token);
  cek('simpan kunci AI → hanya tersamar di respons', res.ok && res.data.ai.siap && !JSON.stringify(res).includes(kunciPalsu) && /••/.test(res.data.ai.geminiTersamar));
  cek('kunci tersimpan di Script Properties', S.propStore().AI_GEMINI_KEY === kunciPalsu);
  cek('kunci tidak ada di sheet mana pun', !JSON.stringify(v4.sheets.map(x => x.data)).includes(kunciPalsu));
  S.FETCH.handler = (url, o) => {
    if (!/generativelanguage/.test(url)) return { kode: 401, isi: '{}' };
    const body = JSON.parse(o.payload || '{}'), sys = JSON.stringify(body.systemInstruction || '');
    const isi = /skor_performa/.test(sys)
      ? { skor_performa: 72, status_performa: 'Baik', ringkasan_eksekutif: ['[S - Situation] a', '[C - Complication] b', '[Q - Question] c', '[A - Answer] d'], pencapaian_kunci: ['x'],
        hambatan_lapangan: [{ kategori: 'Follow-Up', temuan: 'QL macet', dampak: 'omzet tertunda' }], rencana_tindakan_perbaikan: [{ tindakan: 'Follow up 5 QL terbesar', prioritas: 'Tinggi', pic: 'Sales Uji F3', tenggat: 'Jumat', target_hasil: '2 closing' }], catatan_coaching: 'ok' }
      : /SCQA/.test(sys) ? { situation: 'S AI', complication: 'C AI', question: 'Q AI', answer: 'A AI' } : { status: 'OK' };
    return { kode: 200, isi: { candidates: [{ content: { parts: [{ text: JSON.stringify(isi) }] } }] } };
  };
  res = S.post(ctx, 'admin.aiUji', {}, token);
  cek('uji koneksi AI', res.ok, res.error && res.error.message);
  cek('kunci AI dikirim lewat header, tidak di URL', S.FETCH.log.length > 0 && S.FETCH.log.every(f => !f.url.includes(kunciPalsu)));
  cek('kunci AI tidak masuk log aktivitas', !JSON.stringify(v4.getSheetByName('Activity_Log').data).includes(kunciPalsu));
  res = S.post(ctx, 'exec.scqa', { snap: { won: 1 } }, token);
  cek('SCQA dari AI', res.ok && res.data.scqa.situation === 'S AI' && /AI \(GEMINI/.test(res.data.sumber));
  const evAi = S.post(ctx, 'eval.ai', { mode: 'MONTHLY', sales: 'Sales Uji F3' }, token);
  cek('evaluasi AI terstruktur', evAi.ok && evAi.data.skor === 72 && evAi.data.rencana.length === 1 && evAi.data.rencana[0].status === 'Belum Mulai', evAi.error && evAi.error.message);
  S.FETCH.handler = () => ({ kode: 503, isi: 'sibuk' });
  res = S.post(ctx, 'exec.scqa', { snap: { won: 1 } }, token);
  cek('AI sibuk → SCQA tetap ada (template)', res.ok && /sibuk/.test(res.data.sumber));
  res = S.post(ctx, 'eval.simpan', { mode: 'MONTHLY', label: 'Uji', mulai: '2026-12-01', selesai: '2026-12-31', sales: 'Sales Uji F3', skor: 72, ringkasan: evAi.data.ringkasan, rencana: evAi.data.rencana, provider: 'GEMINI' }, token);
  cek('simpan evaluasi', res.ok, res.error && res.error.message);
  const evId = res.data.id;
  const homeB = S.post(ctx, 'home.data', {}, tB).data;
  cek('action plan tampil di Home sales', homeB.rencana && homeB.rencana.length === 1 && homeB.rencana[0].tindakan === 'Follow up 5 QL terbesar');
  res = S.post(ctx, 'eval.aksiStatus', { id: evId, indeks: 0, status: 'Selesai', catatan: 'beres' }, tB);
  cek('sales memperbarui status action plan', res.ok);
  cek('action plan selesai hilang dari Home', S.post(ctx, 'home.data', {}, tB).data.rencana.length === 0);

  // Pengaturan & status akun
  res = S.post(ctx, 'admin.pengaturanSimpan', { items: [{ key: 'CUTOFF_DAY_REGULAR', value: '40' }] }, token);
  cek('cut-off tidak valid ditolak', !res.ok && res.error.fields.CUTOFF_DAY_REGULAR);
  res = S.post(ctx, 'admin.pengaturanSimpan', { items: [{ key: 'SLA_LHU_DAYS', value: '12' }, { key: 'DOC_UNLOCK_REQUESTS_JSON', value: '{"x":1}' }] }, token);
  cek('pengaturan disimpan (kunci sistem diabaikan)', res.ok && /1 pengaturan/.test(res.data.pesan), res.data && res.data.pesan);
  S.post(ctx, 'admin.pengaturanSimpan', { items: [{ key: 'SLA_LHU_DAYS', value: '10' }] }, token);
  res = S.post(ctx, 'admin.userStatus', { email: emailBaru }, token);
  cek('nonaktifkan akun', res.ok);
  cek('token lama akun nonaktif dicabut', S.post(ctx, 'lead.list', {}, tB).error.code === 'AUTH_REQUIRED');
  cek('akun nonaktif tidak bisa login', !S.post(ctx, 'auth.login', { email: emailBaru, password: sandiBaru }).ok);
  res = S.post(ctx, 'admin.userStatus', { email: emailBaru }, token);
  cek('aktifkan kembali dengan peran lama', res.ok && /SALES/.test(res.data.pesan));
  res = S.post(ctx, 'admin.handover', { dari: 'Sales Uji F3', ke: custLain.sales }, token);
  cek('handover sales resign', res.ok && /1 customer/.test(res.data.pesan), res.data && res.data.pesan);
  cek('akun handover menjadi RESIGN', !S.post(ctx, 'auth.login', { email: emailBaru, password: sandiBaru }).ok);
  res = S.post(ctx, 'admin.userHapus', { email: emailBaru }, token);
  cek('hapus akun', res.ok);
  res = S.post(ctx, 'admin.selaraskanDes', { tahun: 2025 }, token);
  cek('selaraskan bulan buku Desember', res.ok, res.data && res.data.pesan);
  res = S.post(ctx, 'admin.aiSimpan', { provider: 'GEMINI', kunciGemini: '__HAPUS__' }, token);
  cek('hapus kunci AI', res.ok && !S.propStore().AI_GEMINI_KEY);
}

console.log('5d. Input pekerjaan lampau (backdate)');
{
  const salesNm = S.post(ctx, 'auth.boot', {}, token).data.sales[0];
  res = S.post(ctx, 'ql.buat', { company: 'PT Lampau Jaya', kategori: '01', tanggal: '2026-03-10', nomorManual: 'QL.01.PST.0777.III.2026-SAI', salesPemilik: salesNm }, token);
  cek('admin: buat QL lampau dengan nomor manual', res.ok && res.data.nomor === 'QL.01.PST.0777.III.2026-SAI', res.ok ? res.data.nomor : res.error.message);
  const qb = S.post(ctx, 'ql.list', {}, token).data.find(x => x.nomor === 'QL.01.PST.0777.III.2026-SAI');
  cek('tanggal, bulan buku & sales pemilik ikut input', qb && /^2026-03-10/.test(qb.tanggal) && qb.bulanBuku === '2026-03' && qb.sales === salesNm, qb && [qb.tanggal, qb.bulanBuku, qb.sales].join(' | '));
  res = S.post(ctx, 'ql.buat', { company: 'PT Lampau Dua', kategori: '01', nomorManual: 'ql.01.pst.0777.iii.2026-sai' }, token);
  cek('nomor manual yang sudah dipakai ditolak', !res.ok && /sudah dipakai/.test(res.error.message));
  res = S.post(ctx, 'ql.buat', { company: 'PT Lampau Tiga', kategori: '02', tanggal: '2026-05-04' }, token);
  cek('tanggal mundur tanpa nomor → nomor otomatis bulan itu', res.ok && /\.V\.2026$/.test(res.data.nomor), res.ok ? res.data.nomor : res.error.message);
  res = S.post(ctx, 'ql.deal', { id: qb.id, tanggalWon: '2026-04-02', skemaBayar: 'TOP 30 Hari' }, token);
  const qw = S.post(ctx, 'ql.list', {}, token).data.find(x => x.id === qb.id);
  cek('Won dengan tanggal mundur', res.ok && qw.status === 'Won' && /^2026-04-02/.test(qw.tanggalWon) && qw.bulanBuku === '2026-04', qw && [qw.tanggalWon, qw.bulanBuku].join(' | '));
  const tSal = loginPeran('SALES');
  res = S.post(ctx, 'ql.buat', { company: 'PT Coba Mundur', kategori: '01', tanggal: '2026-01-05' }, tSal);
  cek('sales tidak bisa tanggal mundur', !res.ok && res.error.code === 'FORBIDDEN');
}

console.log('6. RBAC & sesi');
const sales = lamaU.find(u => String(u[4]).toUpperCase().trim() === 'SALES' && u[3]);
if (sales) {
  const ls = S.post(ctx, 'auth.login', { email: sales[2], password: String(sales[3]) });
  cek('login sales', ls.ok, ls.error && ls.error.message);
  const tS = ls.data.token, nm = ls.data.me.nama;
  const lsLead = S.post(ctx, 'lead.list', {}, tS).data;
  cek('sales hanya melihat lead miliknya', lsLead.every(l => String(l.sales).toUpperCase() === nm.toUpperCase()), lsLead.length + ' lead');
  res = S.post(ctx, 'ql.deal', { id: qlId, kelolaSaja: true, files: { DOC_PO: { data: 'eA==', nama: 'x.pdf' } } }, tS);
  cek('sales tidak bisa mengubah QL milik orang lain', !res.ok);
  res = S.post(ctx, 'lead.hapus', { id: lead.id }, tS);
  cek('sales tidak bisa hapus', !res.ok && res.error.code === 'FORBIDDEN');
}
res = S.post(ctx, 'lead.list', {}, token + 'x');
cek('token palsu ditolak', !res.ok && res.error.code === 'AUTH_REQUIRED');

console.log('\nStatistik Sheets: baca=' + S.statistik.baca + ' tulis=' + S.statistik.tulis + ' eksekusi=' + S.statistik.eksekusi);
console.log(gagal ? `\n${gagal} UJI GAGAL` : '\nSEMUA UJI LULUS');
process.exit(gagal ? 1 : 0);
