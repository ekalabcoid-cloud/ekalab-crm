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
