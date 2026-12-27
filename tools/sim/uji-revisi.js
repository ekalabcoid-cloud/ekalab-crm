/* Uji mandiri (tanpa data asli): riwayat revisi berkas pekerjaan & invoice per termin, folder lintas tahun, dan penyatuan folder CRM lama.
 * Pakai: node tools/sim/uji-revisi.js */
'use strict';
const S = require('./gas-sim'), path = require('path');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); if (!ok) gagal++; };
S.jalankanFungsi(ctx, 'setupAplikasi');
ctx.__seed = function () {
  const now = ctx.sekarang_();
  ctx.DB.insert('Users', [['Fina', 'FINANCE'], ['Andi', 'ANALIS'], ['Rina', 'REPORTING'], ['Dimas', 'DIREKTUR'], ['Tono', 'SAMPLING']]
    .map(a => ({ Timestamp: now, Nama: a[0], Email: a[0].toLowerCase() + '@uji.id', Password: 'rahasia123', Role: a[1], Cabang: 'Pusat' })));
  ctx.DB.insert('Quotations', [1, 2, 3].map(n => ({ QL_ID: 'Q' + n, Timestamp: now, Nomor_QL: 'QL.01.PST.000' + n + '.XII.2026', Nama_Perusahaan: n === 3 ? 'PT A/B: Uji' : 'PT Uji', Kategori_Layanan: '01', Kode_Cabang: 'PST', Sales_Name: 'Ani',
    Nilai_DPP: 10e6, Nilai_Total: 10e6, Status_QL: 'Won', Tanggal_Won: '2026-12-20 09:00:00', Skema_Kontrak_Bayar: 'Termin 50% DP - 50% Pelunasan' })));
  ctx.DB.insert('Job_Tracking', [1, 2, 3].map(n => ({ Job_ID: 'J' + n, QL_ID: 'Q' + n, Nomor_QL: 'QL.01.PST.000' + n + '.XII.2026', Nama_Perusahaan: n === 3 ? 'PT A/B: Uji' : 'PT Uji', Kategori_Layanan: '01', Kode_Cabang: 'PST',
    Tanggal_Won: '2026-12-20 09:00:00', Skema_Tagihan_Termin: 'Termin 50% DP - 50% Pelunasan', Status_Bayar: 'Belum Invoice' })));
  ctx.flush_();
};
S.jalankanFungsi(ctx, '__seed'); S.resetCache();
const tok = {}, masuk = n => tok[n] || (tok[n] = S.post(ctx, 'auth.login', { email: n + '@uji.id', password: 'rahasia123' }).data.token);
const kirim = (n, aksi, p) => S.post(ctx, aksi, p, masuk(n));
const job = (n, id) => kirim(n, 'tracking.list', {}).data.jobs.find(j => j.id === id);
const f = nama => ({ data: Buffer.from('%PDF-' + nama).toString('base64'), mime: 'application/pdf', nama });
const berkas = url => S.DRIVE[url.match(/\/d\/([^/]+)/)[1]];
const isi = d => d.sub.filter(x => !x.trashed);
let r, j;
const izin = (n, id, slot) => { kirim(n, 'dok.mintaIzin', { targetType: 'JOB', targetId: id, docSlot: slot, docLabel: slot, reason: 'Revisi' }); return kirim('dimas', 'dok.putuskan', { reqKey: 'JOB:' + id + ':' + slot, keputusan: 'APPROVED' }).ok; };

console.log('1. LHUS & draft LHU lebih dari satu revisi');
const lhus = (n, nama, alasan, x) => kirim(n, 'tracking.simpan', Object.assign({ jobId: 'J1', stage: 'LAB', stLab: 'LHUS Terbit', files: { JOB_LHUS: f(nama) }, alasanFile: { JOB_LHUS: alasan } }, x));
r = lhus('andi', 'lhus.pdf', ''); cek('unggahan pertama tersimpan', r.ok, r.error);
const awal = job('andi', 'J1').linkLhus;
r = lhus('andi', 'lhus.pdf', ''); cek('ganti file tanpa izin ditolak', !r.ok && r.error.code === 'LOCKED', r);
r = lhus('andi', 'lhus.pdf', 'Salah satuan'); cek('alasan saja tidak cukup tanpa izin SPV', !r.ok && r.error.code === 'LOCKED', r);
izin('andi', 'J1', 'JOB_LHUS'); r = lhus('andi', 'lhus.pdf', 'Salah satuan'); cek('revisi 1 setelah izin diterima', r.ok, r.error);
r = lhus('andi', 'lhus.pdf', 'Lagi'); cek('izin hanya berlaku 1x', !r.ok && r.error.code === 'LOCKED', r);
izin('andi', 'J1', 'JOB_LHUS'); r = lhus('andi', '[02_LAB_LHUS] Rev.1 lhus.pdf', 'Tambah parameter'); cek('revisi 2 diterima', r.ok, r.error);
j = job('andi', 'J1');
cek('3 versi berurutan, yang terakhir dipakai', j.riwayat.JOB_LHUS.map(x => x.n).join() === '0,1,2' && j.riwayat.JOB_LHUS[2].u === j.linkLhus, j.riwayat);
cek('alasan dan pengunggah tercatat', j.riwayat.JOB_LHUS[2].a === 'Tambah parameter' && j.riwayat.JOB_LHUS[2].o === 'Andi');
cek('berkas lama tetap ada di Drive', !berkas(awal).trashed);
cek('nama berkas memuat nomor revisi', berkas(j.linkLhus).name === '[02_LAB_LHUS] Rev.2 lhus.pdf', berkas(j.linkLhus).name);
r = kirim('andi', 'tracking.simpan', { jobId: 'J1', stage: 'LAB', stLab: 'LHUS Terbit', kosongkan: ['JOB_LHUS'], alasanFile: { JOB_LHUS: 'x' } }); cek('mengosongkan tetap perlu izin', !r.ok && r.error.code === 'LOCKED', r);
const lhu = (s, a) => (a && s === 'JOB_DRAFT_LHU' && izin('rina', 'J1', s), kirim('rina', 'tracking.simpan', { jobId: 'J1', stage: 'REPORTING', stRep: 'Draft LHU', files: { [s]: f('lhu.pdf') }, alasanFile: { [s]: a } }));
r = [lhu('JOB_DRAFT_LHU', ''), lhu('JOB_DRAFT_LHU', 'Revisi klien 1'), lhu('JOB_DRAFT_LHU', 'Revisi klien 2')]; cek('draft LHU bisa direvisi berkali-kali', r.every(x => x.ok) && job('rina', 'J1').riwayat.JOB_DRAFT_LHU.length === 3, r);
r = [lhu('JOB_FINAL_LHU', ''), lhu('JOB_FINAL_LHU', 'ganti')]; cek('LHU final tetap terkunci', r[0].ok && !r[1].ok && r[1].error.code === 'LOCKED', r);
r = kirim('dimas', 'tracking.simpan', { jobId: 'J1', stage: 'SAMPLING', stSampling: 'Terjadwal' }); cek('peran tanpa hak tahap tetap ditolak', !r.ok);

console.log('2. Data lama: berkas tanpa riwayat menjadi versi awal');
ctx.__lama = function () { ctx.DB.update('Job_Tracking', 'J2', { Link_LHUS: 'https://drive.google.com/file/d/LAMA/view' }); ctx.flush_(); }; S.jalankanFungsi(ctx, '__lama'); S.resetCache();
cek('tanpa riwayat tidak menambah isi layar', !job('andi', 'J2').riwayat);
izin('andi', 'J2', 'JOB_LHUS');
r = kirim('andi', 'tracking.simpan', { jobId: 'J2', stage: 'LAB', stLab: 'LHUS Terbit', files: { JOB_LHUS: f('b.pdf') }, alasanFile: { JOB_LHUS: 'Koreksi' } });
j = job('andi', 'J2'); cek('berkas lama tercatat sebagai versi awal', r.ok && j.riwayat.JOB_LHUS[0].u.includes('LAMA') && j.riwayat.JOB_LHUS[1].n === 1, r.error || j.riwayat);

console.log('3. Invoice per termin');
const inv = (id, a, x) => { const t = job('fina', 'J1').termin; return kirim('fina', 'tracking.simpan', { jobId: 'J1', stage: 'FINANCE', filesTermin: { [id]: f('inv-' + id + '.pdf') }, termin: Object.assign({ ver: t.ver, bayar: { [id]: { st: 'Terkirim', no: 'INV-' + id } }, alasanFile: { [id]: a } }, x) }); };
r = [inv('t1', ''), inv('t2', '')]; j = job('fina', 'J1');
cek('termin 1 dan 2 punya file sendiri', r.every(x => x.ok) && j.termin.bayar.t.t1.url && j.termin.bayar.t.t1.url !== j.termin.bayar.t.t2.url, r);
const invLama = j.termin.bayar.t.t1.url;
r = inv('t1', 'Alamat salah'); cek('ganti invoice tanpa izin ditolak', !r.ok && r.error.code === 'LOCKED', r);
izin('fina', 'J1', 'JOB_INVOICE#T1');
r = inv('t1', 'Alamat salah'); j = job('fina', 'J1');
cek('setelah izin, revisi invoice termin 1 tercatat', r.ok && j.termin.bayar.t.t1.rv.length === 2 && j.termin.bayar.t.t1.rv[1].a === 'Alamat salah' && !berkas(invLama).trashed, r.error || j.termin.bayar);
cek('invoice termin 2 tidak ikut berubah', j.termin.bayar.t.t2.rv.length === 1);
r = kirim('fina', 'tracking.simpan', { jobId: 'J1', stage: 'FINANCE', termin: { ver: j.termin.ver, bayar: { t1: { st: 'Lunas' } } } }); cek('simpan biasa tidak menghapus riwayat', r.ok && job('fina', 'J1').termin.bayar.t.t1.rv.length === 2, r.error);
cek('peran tanpa akses harga tidak menerima riwayat invoice', !JSON.stringify(job('rina', 'J1')).includes(invLama) && !JSON.stringify(job('andi', 'J1')).includes(invLama));

console.log('4. Satukan folder dengan CRM lama');
const D = ctx.DriveApp, induk = D.createFolder('Ekalab CRM System'), qlLama = induk.createFolder('Arsip Quotation (QL)'), opsLama = induk.createFolder('Arsip Operasional & LHU (Job Tracking)');
const jobLama = opsLama.createFolder('PT Uji').createFolder('2027').createFolder('QL.01.PST.0001.XII.2026'); opsLama.createFolder('PT A/B: Uji');
ctx.__prop = function () { ctx.setProp_('FOLDER_LAMA_QL_ID', qlLama.getUrl()); ctx.flushProp_(); }; S.jalankanFungsi(ctx, '__prop');
const sebelum = job('rina', 'J1'), idV4 = sebelum.folder;
cek('cekFolderLama hanya melihat', S.jalankanFungsi(ctx, 'cekFolderLama').hasil === false && job('rina', 'J1').folder === idV4);
r = S.jalankanFungsi(ctx, 'gabungFolderLama'); S.resetCache(); j = job('rina', 'J1');
cek('pindah tuntas', r.hasil === true, r.log);
cek('J2 ikut pindah ke folder lama', berkas(job('andi', 'J2').linkLhus).induk.parent.parent.parent === opsLama);
cek('link berkas tidak berubah', j.linkDraft === sebelum.linkDraft && !berkas(j.linkDraft).trashed);
cek('folder pekerjaan diperbarui', j.folder !== idV4 && !S.DRIVE[j.folder].trashed && S.DRIVE[idV4].trashed);
cek('hanya ada satu folder per PT', isi(opsLama).filter(x => x.name === 'PT Uji').length === 1);
cek('diulang tetap aman', S.jalankanFungsi(ctx, 'gabungFolderLama').hasil === true);

console.log('5. Pergantian tahun & nama PT');
ctx.__kosong = function () { ctx.DB.update('Job_Tracking', 'J1', { Folder_Job_ID: '' }); ctx.flush_(); };
isi(isi(opsLama).find(x => x.name === 'PT Uji')).find(x => x.name === '2026').sub.filter(x => x.name.includes('0001')).forEach(x => x.setTrashed(true));
S.jalankanFungsi(ctx, '__kosong'); S.resetCache(); r = lhu('JOB_DRAFT_LHU', 'Revisi 2027');
cek('pekerjaan 2026 memakai foldernya yang sudah ada di 2027', r.ok && job('rina', 'J1').folder === jobLama.getId(), r.error || job('rina', 'J1').folder);
r = kirim('andi', 'tracking.simpan', { jobId: 'J3', stage: 'LAB', stLab: 'LHUS Terbit', files: { JOB_LHUS: f('c.pdf') } });
cek('nama PT dengan garis miring memakai folder lama yang sama', r.ok && isi(opsLama).length === 2, isi(opsLama).map(x => x.name));

console.log('6. Folder tahun penawaran revisi');
ctx.__rev = function () {
  ctx.DB.insert('Users', [{ Timestamp: ctx.sekarang_(), Nama: 'Ani', Email: 'ani@uji.id', Password: 'rahasia123', Role: 'SALES', Cabang: 'Pusat' }]);
  ctx.DB.insert('Quotations', [['R1', '-R1', 'Draft'], ['R2', '-R2', 'Terkirim']].map(a => ({ QL_ID: 'Q' + a[0], Nomor_QL: 'QL.01.PST.0009.XII.2026' + a[1], Nama_Perusahaan: 'PT Revisi', Kategori_Layanan: '01', Kode_Cabang: 'PST', Sales_Name: 'Ani', Status_QL: a[2], Nilai_DPP: 5e6 })));
  ctx.flush_();
}; S.jalankanFungsi(ctx, '__rev'); S.resetCache();
r = kirim('ani', 'ql.kirim', { id: 'QR1', dpp: 5e6, statusPpn: 'Non PPN', file: f('r1.pdf') });
const ptR = () => isi(isi(qlLama).find(x => x.name === 'PT Revisi'));
cek('PDF revisi masuk folder 2026, bukan 2026-R1', r.ok && ptR().map(x => x.name).join() === '2026', r.error || ptR().map(x => x.name));
const salahR = isi(qlLama).find(x => x.name === 'PT Revisi').createFolder('2026-R2'), fR = salahR.createFile({ name: 'lama-R2.pdf' });
ctx.__fid = function () { ctx.DB.update('Quotations', 'QR2', { Folder_ID: salahR.getId() }); ctx.flush_(); }; S.jalankanFungsi(ctx, '__fid'); S.resetCache();
r = kirim('ani', 'ql.deal', { id: 'QR2', files: { DOC_PO: f('po.pdf') }, skemaBayar: '100% Setelah Selesai' });
cek('dokumen deal revisi tidak lagi masuk folder 2026-R2', r.ok && salahR.files.length === 1, r.error || salahR.files.length);
const pemicu = ctx.ScriptApp.getProjectTriggers; ctx.ScriptApp.getProjectTriggers = () => [{ getHandlerFunction: () => 'migrasiSalin' }];
r = S.jalankanFungsi(ctx, 'rapikanFolderTahun'); cek('berkas pindah ke 2026, folder kosong dibiarkan selama sinkron', r.hasil && fR.induk.name === '2026' && !salahR.trashed, r.log);
ctx.ScriptApp.getProjectTriggers = pemicu;
r = S.jalankanFungsi(ctx, 'rapikanFolderTahun'); cek('setelah sinkron mati, folder kosong dibuang', r.hasil && salahR.trashed && ptR().length === 1, r.log);

console.log('7. Bukti ekspedisi per termin');
const resi = (id, a, x) => { const t = job('fina', 'J2').termin; return kirim('fina', 'tracking.simpan', { jobId: 'J2', stage: 'FINANCE', filesResi: { [id]: f('resi-' + id + '.pdf') }, termin: Object.assign({ ver: t.ver, bayar: { [id]: { ek: 'JNE ' + id } }, alasanResi: { [id]: a } }, x) }); };
r = [resi('t1', ''), resi('t2', '')]; j = job('fina', 'J2'); const B2 = () => job('fina', 'J2').termin.bayar.t;
cek('tiap termin punya resi dan bukti sendiri', r.every(x => x.ok) && j.termin.resi === 1 && B2().t1.ek === 'JNE t1' && B2().t2.ek === 'JNE t2' && B2().t1.ru && B2().t2.ru && B2().t1.ru !== B2().t2.ru, r.map(x => x.error));
const ruLama = B2().t1.ru; cek('nama berkas memakai awalan ekspedisi', berkas(ruLama).name.indexOf('[06_EKSPEDISI]') === 0, berkas(ruLama).name);
r = resi('t1', 'Salah foto'); cek('ganti bukti tanpa izin ditolak', !r.ok && r.error.code === 'LOCKED', r);
izin('fina', 'J2', 'JOB_INVOICE#T1'); r = resi('t1', 'Salah foto'); cek('izin invoice tidak membuka bukti ekspedisi', !r.ok && r.error.code === 'LOCKED', r);
izin('fina', 'J2', 'JOB_RESI#T1'); r = resi('t1', 'Salah foto');
cek('setelah izin, Rev.1 tercatat dan bukti lama tetap ada', r.ok && B2().t1.rr.length === 2 && B2().t1.rr[1].a === 'Salah foto' && !berkas(ruLama).trashed && !B2().t1.rv, r.error || B2());
r = resi('t1', 'Lagi'); cek('izin bukti hanya 1x', !r.ok && r.error.code === 'LOCKED', r);
r = kirim('fina', 'tracking.simpan', { jobId: 'J2', stage: 'FINANCE', termin: { ver: job('fina', 'J2').termin.ver, bayar: { t1: { st: 'Terkirim', no: 'INV-9' } } }, filesTermin: { t1: f('inv.pdf') } });
cek('simpan invoice tidak menghapus bukti ekspedisi', r.ok && B2().t1.url && B2().t1.ru && B2().t1.ek === 'JNE t1', r.error || B2());
r = kirim('dimas', 'tracking.simpan', { jobId: 'J2', stage: 'FINANCE', termin: { ver: job('fina', 'J2').termin.ver, bayar: {}, kosongkanResi: ['t2'] } });
cek('peran di luar Finance tidak bisa mengosongkan', !r.ok && B2().t2.ru, r);

console.log('8. Bukti pembayaran per termin');
const bukti = (st, a) => kirim('fina', 'tracking.simpan', { jobId: 'J2', stage: 'FINANCE', filesBayar: { t1: f('transfer.pdf') }, termin: { ver: job('fina', 'J2').termin.ver, bayar: { t1: { st: st } }, alasanBayar: { t1: a || '' } } });
r = bukti('Lunas'); let b1 = B2().t1;
cek('lunas dengan bukti dan tanggal bayar', r.ok && b1.st === 'Lunas' && b1.ub && b1.tb === ctx.hariIni_() && berkas(b1.ub).name.indexOf('[07_BUKTI_BAYAR]') === 0, r.error || b1);
cek('nama berkas menyebut terminnya', / DP - transfer\.pdf$/.test(berkas(b1.ub).name), berkas(b1.ub).name);
cek('invoice dan bukti ekspedisi tetap ada', b1.url && b1.ru && b1.no === 'INV-9', b1);
r = bukti('Lunas', 'Salah file'); cek('ganti bukti bayar tanpa izin ditolak', !r.ok && r.error.code === 'LOCKED', r);
izin('fina', 'J2', 'JOB_BAYAR#T1'); r = bukti('Lunas', 'Salah file'); cek('setelah izin menjadi Rev.1, tanggal bayar tetap', r.ok && B2().t1.rb.length === 2 && B2().t1.tb === b1.tb, r.error);
cek('nama revisi: Rev.1 lalu terminnya', berkas(B2().t1.ub).name === '[07_BUKTI_BAYAR] Rev.1 DP - transfer.pdf', berkas(B2().t1.ub).name);
const st2 = (st, x) => kirim('fina', 'tracking.simpan', { jobId: 'J3', stage: 'FINANCE', termin: { ver: job('fina', 'J3').termin.ver, bayar: { t2: Object.assign({ st: st }, x) } } }), B3 = () => { const b = job('fina', 'J3').termin.bayar; return b.t.t2 || {}; };
r = st2('Lunas'); cek('langsung Lunas: tanggal tagih kosong, tanggal bayar terisi', r.ok && !B3().tgl && B3().tb === ctx.hariIni_(), r.error || B3());
st2('Belum', { tb: '' }); r = st2('Terkirim'); cek('Invoice terkirim: tanggal tagih tetap terisi hari ini', r.ok && B3().tgl === ctx.hariIni_(), r.error || B3());
cek('Sampling dan Analis tidak menerima bukti bayar', !JSON.stringify([job('tono', 'J2'), job('andi', 'J2')]).includes(b1.ub));
r = kirim('tono', 'tracking.simpan', { jobId: 'J2', stage: 'FINANCE', termin: { ver: 1, bayar: {} }, filesBayar: { t2: f('x.pdf') } }); cek('selain Finance tidak bisa mengunggah', !r.ok, r);

console.log('9. Lingkup Tracking untuk Sales');
ctx.__sl = function () {
  ctx.DB.insert('Users', [['Budi', 'SALES'], ['Sari', 'SPV_SALES'], ['Maya', 'MANAGER_SALES'], ['Rangkap', 'SALES, REPORTING']].map(a => ({ Timestamp: ctx.sekarang_(), Nama: a[0], Email: a[0].toLowerCase() + '@uji.id', Password: 'rahasia123', Role: a[1], Cabang: 'Depok' })));
  ctx.DB.update('Job_Tracking', 'J1', { Sales_Name: 'budi ' }); ctx.DB.update('Job_Tracking', 'J2', { Sales_Name: 'Ani' }); ctx.DB.update('Job_Tracking', 'J3', { Sales_Name: 'Ani' }); ctx.flush_();
}; S.jalankanFungsi(ctx, '__sl'); S.resetCache();
const lihat = n => kirim(n, 'tracking.list', {}).data.jobs, jml = lihat('dimas').length;
cek('sales hanya melihat pekerjaannya sendiri', lihat('budi').map(x => x.id).join() === 'J1', lihat('budi').map(x => x.id));
cek('sales tidak melihat pekerjaan sales lain', lihat('ani').every(x => x.sales === 'Ani') && lihat('ani').length > 1);
cek('SPV, Manajer, dan tim operasional melihat semua', ['sari', 'maya', 'fina', 'tono', 'andi', 'rina', 'rangkap'].every(n => lihat(n).length === jml) && jml >= 3);
r = kirim('budi', 'tracking.batch', { qlId: 'Q2', label: 'X' }); cek('sales tidak bisa menambah batch di QL sales lain', !r.ok && r.error.code === 'FORBIDDEN', r);

console.log('10. Menu khusus Manajer ke atas');
const T3 = [['executive', 'exec.data'], ['evaluasi', 'eval.data'], ['margin', 'rabLap.ringkas']];
const buka = n => { const b = kirim(n, 'auth.boot', {}).data.menu.map(m => m.id); return T3.map(t => { const a = kirim(n, t[1], {}).ok, m = b.includes(t[0]); return a === m ? (a ? 1 : 0) : 'beda'; }).join(''); };
cek('SPV dan Sales tidak bisa membuka ketiganya', buka('sari') === '000' && buka('budi') === '000', [buka('sari'), buka('budi')]);
cek('Manajer dan Direktur bisa membuka ketiganya', buka('maya') === '111' && buka('dimas') === '111', [buka('maya'), buka('dimas')]);
cek('Finance hanya Executive dan Margin', buka('fina') === '101', buka('fina'));
cek('SPV tetap bisa membuka Capaian, Analytics, Leaderboard, dan melihat HPP', kirim('sari', 'capaian.data', {}).ok && kirim('sari', 'analytics.data', {}).ok && kirim('sari', 'leaderboard.data', {}).ok && ctx.lihatHpp_({ peran: ['SPV_SALES'], role: 'SPV_SALES' }));

console.log('11. Siapkan folder tahun buku berjalan');
const th11 = ctx.bulanBuku_(new Date()).slice(0, 4), lain = String(+th11 - 5);
ctx.__ft = function () {
  ctx.DB.insert('Quotations', [['A', th11, 'Terkirim', 'PT Baru: Aktif'], ['L', th11, 'Lost', 'PT Kalah'], ['T', lain, 'Won', 'PT Lama Sekali']].map(a => ({ QL_ID: 'QF' + a[0], Nomor_QL: 'QL.01.PST.0011.I.' + a[1], Status_QL: a[2], Nama_Perusahaan: a[3], Kode_Cabang: 'PST', Sales_Name: 'Ani' }))); ctx.flush_();
}; S.jalankanFungsi(ctx, '__ft'); S.resetCache();
const hitungF = () => Object.values(S.DRIVE).filter(x => x && x.sub).length, awalF = hitungF();
r = S.jalankanFungsi(ctx, 'cekFolderTahun'); cek('cekFolderTahun hanya melihat', r.hasil === true && hitungF() === awalF, r.log);
r = S.jalankanFungsi(ctx, 'siapkanFolderTahun');
const punya = (akar, n) => { const p = isi(akar).filter(x => x.name === n); return p.length === 1 && isi(p[0]).filter(x => x.name === th11).length === 1; };
cek('folder tahun dibuat di kedua arsip', r.hasil && punya(qlLama, 'PT Baru- Aktif') && punya(qlLama, 'PT Uji') && punya(opsLama, 'PT Uji'), r.log);
cek('PT yang kalah atau lama tidak dibuatkan', !isi(qlLama).some(x => /Kalah|Lama Sekali/.test(x.name)));
const n1 = hitungF(); r = S.jalankanFungsi(ctx, 'siapkanFolderTahun'); cek('diulang tidak membuat folder ganda', r.hasil && hitungF() === n1, r.log);
const batas = ctx.MIGRASI_BATAS_MS; ctx.MIGRASI_BATAS_MS = -1; r = S.jalankanFungsi(ctx, 'cekFolderTahun'); ctx.MIGRASI_BATAS_MS = batas;
cek('waktu habis: berhenti lalu bisa dilanjutkan', r.hasil === false && S.jalankanFungsi(ctx, 'cekFolderTahun').hasil === true, r.log);

console.log(gagal ? '\n✗ ' + gagal + ' gagal' : '\n✓ semua lulus');
process.exit(gagal ? 1 : 0);
