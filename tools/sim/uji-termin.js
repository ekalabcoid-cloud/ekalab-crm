/* Uji mandiri (tanpa data asli): daftar termin bersama dari penawaran sampai invoice, laporan, dan data per peran.
 * Pakai: node tools/sim/uji-termin.js */
'use strict';
const S = require('./gas-sim'), path = require('path');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); if (!ok) gagal++; };
S.jalankanFungsi(ctx, 'setupAplikasi');
const SKEMA = 'Termin 50% DP - 50% Pelunasan';
ctx.__seed = function () {
  const now = ctx.sekarang_(), J = [], Q = [];
  ctx.DB.insert('Users', [['Ani', 'SALES'], ['Fina', 'FINANCE'], ['Tono', 'SAMPLING'], ['Andi', 'ANALIS'], ['Rina', 'REPORTING'], ['Dimas', 'DIREKTUR']]
    .map(a => ({ Timestamp: now, Nama: a[0], Email: a[0].toLowerCase() + '@uji.id', Password: 'rahasia123', Role: a[1], Cabang: 'Pusat' })));
  const ql = (id, status, skema, dpp, job, n, tambah) => {
    Q.push(Object.assign({ QL_ID: id, Timestamp: now, Nomor_QL: 'QL.01.PST.0' + id.slice(1) + '.XII.2026', Nama_Perusahaan: 'PT Uji ' + id, Kategori_Layanan: '01', Kode_Cabang: 'PST', Sales_Name: 'Ani', Nilai_DPP: dpp, Status_PPN: 'Non PPN',
      Nilai_Total: dpp, Status_QL: status, Bulan_Tutup_Buku: '2026-12', Tanggal_Won: status === 'Won' ? now : '', Skema_Kontrak_Bayar: skema, Link_PO: 'https://po/' + id }, tambah || {}));
    for (let i = 1; i <= (n || 0); i++) J.push(Object.assign({ Job_ID: 'J' + id + '-' + i, QL_ID: id, Nomor_QL: 'QL.01.PST.0' + id.slice(1) + '.XII.2026', Nama_Perusahaan: 'PT Uji ' + id, Unit_Cerobong: 'C' + i, Kategori_Layanan: '01', Kode_Cabang: 'PST',
      Sales_Name: 'Ani', Tanggal_Won: now, Skema_Tagihan_Termin: skema, Status_Bayar: 'Belum Invoice' }, job || {}));
  };
  ql('Q101', 'Terkirim', '', 10e6);
  ql('Q102', 'Won', SKEMA, 48e6, { Status_Bayar: 'Termin 1 Terkirim (40%)', Nomor_Invoice: 'INV-1', Link_Invoice: 'https://inv/1' }, 1);
  ql('Q103', 'Won', '100% Setelah Selesai', 60e6, { Rincian_Termin_Json: JSON.stringify({ nominalTertagih: 12e6 }), Nomor_Invoice: 'INV-3' }, 3);
  ql('Q104', 'Won', 'Kontrak Triwulan (3 Bulan) [Tahap 1/4] • TOP 30 Hari', 20e6, {}, 1);
  ql('Q105', 'Won', 'CBD (Lunas Sebelum LHU)', 20e6, { Link_Dokumen_Sampling: 'https://ba', Link_QL_Tanpa_Nominal: 'https://scope', Link_FPPS: 'https://fpps', Folder_Job_ID: 'F1', Status_Titik_Lapangan: 'Sudah Disesuaikan di QL: DPP Awal Rp 9.000.000 -> Realisasi Rp 10.000.000 (x)', Catatan_Finance: 'sisa Rp 5.000.000' }, 1,
    { Catatan_Perubahan_Titik: 'DPP Awal Rp 9.000.000 -> Realisasi Rp 10.000.000 (x)' });
  ql('Q106', 'Won', 'TOP 14 Hari', 30e6, {}, 2);
  ql('Q107', 'Won', 'Termin 40% - 20% - 40% (CEMS/Proyek)', 100e6, { Status_Bayar: 'Termin 2 Terkirim (60%)' }, 1);
  ql('Q108', 'Terkirim', '', 10e6);
  ctx.DB.insert('Quotations', Q); ctx.DB.insert('Job_Tracking', J);
  ctx.DB.insert('Penawaran', [{ ID_Draft: 'P1', QL_ID: 'Q101', Nomor_QL: 'x', Nama_Pelanggan: 'PT Uji Q101', Kategori_CRM: '01', Termin: 'DP 30% - Pelunasan 70% setelah LHU', DPP: 10e6, Total: 10e6, Status: 'Terkirim' }]);
  ctx.flush_();
};
S.jalankanFungsi(ctx, '__seed'); S.resetCache();
const tok = {}; const masuk = n => tok[n] || (tok[n] = S.post(ctx, 'auth.login', { email: n + '@uji.id', password: 'rahasia123' }).data.token);
const kirim = (n, aksi, p) => S.post(ctx, aksi, p, masuk(n));
const job = (n, id) => kirim(n, 'tracking.list', {}).data.jobs.find(j => j.id === id);
const ql = id => kirim('ani', 'ql.list', {}).data.find(q => q.id === id);
const db = (t, id) => { ctx.__b = () => JSON.parse(JSON.stringify(ctx.DB.get(t, id))); return S.jalankanFungsi(ctx, '__b').hasil; };
const baris = (nama, jenis, nilai, waktu, x) => Object.assign({ nama, jenis, nilai, waktu, tgl: '', tempo: '' }, x || {});
let r, q, j;

console.log('1. Penawaran → Deal → Finance');
q = ql('Q101');
cek('termin penawaran bebas (30/70) terbaca di Deal', q.termin.rows.map(x => x.nilai).join() === '30,70' && q.termin.rows[1].waktu === 'SETELAH_LHU', q.termin);
r = kirim('ani', 'ql.deal', { id: 'Q101', dpp: '', termin: { ver: q.termin.ver, rows: q.termin.rows } });
cek('Deal tersimpan', r.ok, r.error); j = job('fina', 'JOB-Q101');
cek('Finance menerima DP 30% + Pelunasan 70%', j.termin.rows.map(x => x.nama + x.nilai).join() === 'DP30,Pelunasan70', j.termin);
cek('ringkasan ikut tertulis di kolom lama', /DP 30%/.test(db('Job_Tracking', 'JOB-Q101').Skema_Tagihan_Termin));

const isi = { Nama_Pelanggan: 'PT Uji Baru', Kategori_CRM: '01', Status_PPN: 'Non PPN', Termin: 'DP 20% di awal; Pelunasan 80% setelah LHU', terminRows: [baris('DP', 'P', 20, 'AWAL'), baris('Pelunasan', 'P', 80, 'SETELAH_LHU')], variabel: {}, ketentuan: [], lokasi: [],
  sections: [{ kode: 'A', judul: 'Uji', items: [{ Tipe: 'Komponen', Kode_Komponen: '', Deskripsi: 'Uji emisi', Qty: 1, Frek: 1, Harga_Satuan: 5e6 }] }] };
r = kirim('ani', 'pen.simpan', { quote: isi });
cek('penawaran RAB menyimpan daftar termin ke QL', r.ok && ql(r.data.qlId).termin.rows.map(x => x.nilai).join() === '20,80', r.error);
if (r.ok) {
  const g = kirim('ani', 'pen.get', { id: r.data.id }); cek('termin terbaca lagi di editor', g.ok && g.data.quote.terminRows.length === 2, g.error);
  const s2 = kirim('ani', 'pen.simpan', { quote: Object.assign({}, g.data.quote, { terminRows: [baris('DP', 'P', 20, 'AWAL')] }) }); cek('termin yang belum 100% ditolak', !s2.ok && /Termin/.test(s2.error.message), s2);
  const v2 = kirim('ani', 'ql.revisi', { id: r.data.qlId }); cek('revisi membawa termin yang sama', v2.ok && ql(v2.data.id).termin.rows[0].nilai === 20, v2.error);
}

console.log('2. Berubah di tengah jalan');
let v = j.termin.ver, R = j.termin.rows;
r = kirim('fina', 'tracking.simpan', { jobId: j.id, stage: 'FINANCE', termin: { ver: v, bayar: { t1: { st: 'Terkirim', no: 'INV-DP', tgl: '2026-12-10', jt: '' } } }, filesTermin: { t1: { data: 'eA==', nama: 'dp.pdf' } } });
cek('DP ditagih dengan nomor & file sendiri', r.ok, r.error); j = job('fina', 'JOB-Q101');
cek('status dihitung dari baris: Termin 1/2 Terkirim (30%)', j.stBayar === 'Termin 1/2 Terkirim (30%)', j.stBayar);
cek('nominal DP dibekukan Rp 3 jt', j.termin.bayar.t.t1.n === 3e6 && !!j.termin.bayar.t.t1.url, j.termin.bayar);
r = kirim('ani', 'ql.deal', { id: 'Q101', kelolaSaja: true, termin: { ver: v, rows: R, alasan: 'x' } });
cek('form lama marketing ditolak setelah finance menyimpan', !r.ok && /baru saja diubah/.test(r.error.message), r);
v = ql('Q101').termin.ver;
const tiga = [R[0], baris('Termin 2', 'R', 2e6, 'TANGGAL', { tgl: '2026-12-20' }), baris('Pelunasan', 'S', 0, 'SETELAH_LHU', { tempo: 14 })];
r = kirim('ani', 'ql.deal', { id: 'Q101', kelolaSaja: true, termin: { ver: v, rows: tiga } });
cek('perubahan setelah Won wajib beralasan', !r.ok && /alasan/i.test(r.error.message), r);
r = kirim('ani', 'ql.deal', { id: 'Q101', kelolaSaja: true, termin: { ver: v, rows: [Object.assign({}, R[0], { nilai: 40 }), Object.assign({}, R[1], { nilai: 60 })], alasan: 'x' } });
cek('termin yang sudah ditagih terkunci', !r.ok && /sudah ditagih/.test(r.error.message), r);
r = kirim('ani', 'ql.deal', { id: 'Q101', kelolaSaja: true, termin: { ver: v, rows: tiga.slice(0, 2), alasan: 'x' } });
cek('jumlah yang belum pas ditolak', !r.ok && /kurang/.test(r.error.message), r);
r = kirim('ani', 'ql.deal', { id: 'Q101', kelolaSaja: true, termin: { ver: v, rows: tiga, alasan: 'Klien minta dipecah 3' } });
cek('marketing memecah sisa menjadi rupiah + sisanya', r.ok, r.error); j = job('fina', 'JOB-Q101');
cek('finance melihat 3 termin dan riwayatnya', j.termin.rows.length === 3 && j.termin.log[0].o === 'Ani' && j.termin.log[0].a === 'Klien minta dipecah 3' && j.termin.bayar.t.t1.no === 'INV-DP', j.termin);
r = kirim('ani', 'ql.deal', { id: 'Q101', kelolaSaja: true });
cek('simpan dokumen saja tidak menyentuh termin', r.ok && ql('Q101').termin.ver === j.termin.ver);
const rows3 = j.termin.rows, sm = {}; rows3.forEach(x => sm[x.id] = { st: 'Lunas' });
r = kirim('fina', 'tracking.simpan', { jobId: j.id, stage: 'FINANCE', termin: { ver: j.termin.ver, bayar: sm } });
cek('semua baris lunas → Lunas (Paid)', r.ok && job('fina', 'JOB-Q101').stBayar === 'Lunas (Paid)', r.error);
r = kirim('fina', 'tracking.simpan', { jobId: j.id, stage: 'FINANCE', stBayar: 'Belum Invoice', invoice: '' });
cek('layar versi lama tidak bisa menimpa termin baru', !r.ok && job('fina', 'JOB-Q101').stBayar === 'Lunas (Paid)');

console.log('3. Data lama & banyak pekerjaan');
j = job('fina', 'JQ102-1');
cek('status lama "Termin 1 (40%)" pada skema 50/50 menempel ke DP', j.termin.bayar.t.t1.st === 'Terkirim' && j.termin.bayar.t.t1.no === 'INV-1' && j.termin.bayar.t.t1.url === 'https://inv/1', j.termin);
r = kirim('ani', 'ql.deal', { id: 'Q104', kelolaSaja: true });
cek('awalan kontrak berkala tidak hilang saat dokumen disimpan', /^Kontrak Triwulan.*TOP 30 Hari$/.test(db('Quotations', 'Q104').Skema_Kontrak_Bayar), db('Quotations', 'Q104').Skema_Kontrak_Bayar);
r = kirim('ani', 'ql.deal', { id: 'Q104', kelolaSaja: true, termin: { ver: 0, rows: [baris('DP', 'P', 25, 'AWAL'), baris('Pelunasan', 'P', 75, 'SETELAH_LHU')], alasan: 'nego' } });
cek('awalan tetap ada setelah termin diganti', r.ok && /^Kontrak Triwulan.*• DP 25%/.test(db('Job_Tracking', 'JQ104-1').Skema_Tagihan_Termin), db('Job_Tracking', 'JQ104-1').Skema_Tagihan_Termin);
r = kirim('fina', 'tracking.simpan', { jobId: 'JQ106-1', stage: 'FINANCE', syncQl: true, termin: { ver: 0, bayar: { t1: { st: 'Terkirim', no: 'INV-6', tgl: '2026-12-01' } } } });
cek('satu invoice untuk semua pekerjaan QL; tempo 14 hari otomatis', r.ok && job('fina', 'JQ106-2').stBayar === 'Invoice Terkirim' && db('Job_Tracking', 'JQ106-2').Tgl_Jatuh_Tempo_Invoice === '2026-12-15', r.error || db('Job_Tracking', 'JQ106-2'));
r = kirim('fina', 'tracking.batch', { qlId: 'Q106', label: 'Batch 3' }); r = r.ok ? r : kirim('ani', 'tracking.batch', { qlId: 'Q106', label: 'Batch 3' });
cek('batch baru tidak mewarisi tagihan', r.ok && job('fina', r.data.id).stBayar === 'Belum Invoice', r.error);
const v6 = job('fina', 'JQ106-2').termin.ver;
r = kirim('fina', 'tracking.simpan', { jobId: 'JQ106-2', stage: 'FINANCE', syncQl: false, termin: { ver: v6, bayar: { t1: { st: 'Lunas' } } } });
cek('tanpa centang: hanya pekerjaan ini yang lunas', r.ok && job('fina', 'JQ106-2').stBayar === 'Lunas (Paid)' && job('fina', 'JQ106-1').stBayar === 'Invoice Terkirim', r.error);

console.log('4. Laporan');
const ada = id => { ctx.__r = () => { const q = ctx.DB.get('Quotations', id); return ctx.realisasiQL_(ctx.angka_(q.Nilai_DPP), q, ctx.petaJobQL_()[id]); }; return S.jalankanFungsi(ctx, '__r').hasil; };
cek('nominal Rp 12 jt di 3 pekerjaan dihitung sekali', ada('Q103').inv === 12e6, ada('Q103'));
cek('DP 50% dari Rp 48 jt = Rp 24 jt', ada('Q102').inv === 24e6 && ada('Q102').lunas === 0, ada('Q102'));
cek('40-20-40 termin 1 & 2 = 60%', ada('Q107').inv === 60e6, ada('Q107'));
cek('sudah lunas = 100%', ada('Q101').lunas === 10e6, ada('Q101'));
r = kirim('dimas', 'exec.data', { tipe: 'ALL' }); cek('Executive Summary terbuka', r.ok, r.error);

console.log('5. Per peran');
j = job('tono', 'JQ105-1');
cek('Sampling tidak menerima nominal, PO, atau termin', !/9\.000\.000|5\.000\.000/.test(JSON.stringify(j)) && !j.linkPo && !j.termin && !j.dpp, j);
r = kirim('tono', 'tracking.simpan', { jobId: 'JQ105-1', stage: 'SAMPLING', stSampling: 'Selesai Sampling', stTitik: j.stTitik });
cek('catatan titik asli tidak terhapus saat Sampling menyimpan', r.ok && /9\.000\.000/.test(db('Job_Tracking', 'JQ105-1').Status_Titik_Lapangan), r.error);
r = kirim('tono', 'tracking.simpan', { jobId: 'JQ102-1', stage: 'SAMPLING', stSampling: 'Selesai Sampling', files: { JOB_SAMPLING: { data: 'eA==', nama: 'ba.pdf' } } });
cek('Sampling bisa mengunggah BA dari tahap 1', r.ok && !!db('Job_Tracking', 'JQ102-1').Link_Dokumen_Sampling, r.error);
j = kirim('andi', 'tracking.list', {}).data.jobs.find(x => x.id === 'JQ105-1');
cek('Analis tidak menerima BA, FPPS, QL tanpa nominal, folder', !j.linkSampling && !j.linkScope && !j.linkFpps && !j.folder && !j.termin, j);
cek('Reporting diperingatkan CBD belum lunas, tanpa nominal', job('rina', 'JQ105-1').tahanLhu === 'Pelunasan' && !job('rina', 'JQ105-1').termin);

console.log('6. Sinkron CRM lama');
ctx.__m = () => ['Q101', 'Q103'].map(id => { const head = Object.keys(ctx.DB.get('Job_Tracking', id === 'Q101' ? 'JOB-Q101' : 'JQ103-1')); const jid = id === 'Q101' ? 'JOB-Q101' : 'JQ103-1';
  const rc = ctx.rencanaTab_('Job_Tracking', { head, rows: [{ Job_ID: jid, QL_ID: id, Status_Bayar: 'Belum Invoice', Nomor_Invoice: 'LAMA', Petugas_Sampling: 'Budi' }] }); return rc.ubah[0].data; });
const m = S.jalankanFungsi(ctx, '__m').hasil;
cek('penagihan yang diisi di v4 tidak ditimpa CRM lama', m[0].Status_Bayar === undefined && m[0].Nomor_Invoice === undefined && m[0].Petugas_Sampling === 'Budi', m[0]);
cek('pekerjaan yang belum disentuh di v4 tetap mengikuti CRM lama', m[1].Nomor_Invoice === 'LAMA', m[1]);

console.log(gagal ? '\n✗ ' + gagal + ' gagal' : '\n✓ semua lulus');
process.exit(gagal ? 1 : 0);
