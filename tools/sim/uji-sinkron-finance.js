/* Uji mandiri (tanpa data asli): sinkron Tahap 5 Finance ke semua pekerjaan dalam 1 QL/PO (port v3.8.0 CRM lama).
 * Pakai: node tools/sim/uji-sinkron-finance.js */
'use strict';
const S = require('./gas-sim'), path = require('path');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (info ? '  ' + info : '')); if (!ok) gagal++; };

S.jalankanFungsi(ctx, 'setupAplikasi');
ctx.__seed = function () {
  const now = ctx.sekarang_();
  ctx.DB.insert('Users', [{ Timestamp: now, Nama: 'Fina', Email: 'fin@uji.id', Password: 'rahasia123', Role: 'FINANCE', Cabang: 'PST' }]);
  const job = (id, ql, no, pt, stack) => Object.assign({ Job_ID: id, QL_ID: ql, Nomor_QL: no, Nama_Perusahaan: pt, Unit_Cerobong: stack, Kategori_Layanan: 'CEMS',
    Status_Sampling: 'Selesai Sampling', Status_Bayar: 'Belum Invoice', Nomor_WO_LHU: 'WO-' + id, Catatan_Sampling: 'asli-' + id });
  ctx.DB.insert('Job_Tracking', [job('J1', 'Q1', 'QL-001', 'PT A', 'CAF 1'), job('J2', 'Q1', 'QL-001', 'PT B', 'CAF 2'), job('J3', 'Q1', 'QL-001', 'PT C', 'CAF 3'), job('J9', 'Q9', 'QL-009', 'PT Lain', '')]);
  ctx.flush_();
};
S.jalankanFungsi(ctx, '__seed');
const l = S.post(ctx, 'auth.login', { email: 'fin@uji.id', password: 'rahasia123' });
cek('login FINANCE', l.ok, l.error && l.error.message);
const t = l.data.token;
const baris = () => { const sh = S.SPREADSHEETS[S.propStore().SPREADSHEET_ID].getSheetByName('Job_Tracking').data, h = sh[0];
  const o = {}; sh.slice(1).forEach(r => { const x = {}; h.forEach((k, i) => x[k] = r[i]); o[x.Job_ID] = x; }); return o; };

let r = S.post(ctx, 'tracking.simpan', { jobId: 'J1', stage: 'FINANCE', syncQl: true, invoice: 'INV/QL-001/T1', stBayar: 'Termin 1 Terkirim (40%)', skemaTermin: 'Termin 40% - 20% - 40% (CEMS/Proyek)',
  jatuhTempo: '2027-01-20', terminJson: { t1No: 'INV/QL-001/T1', t1Status: 'Terkirim' }, ekspedisi: '', catFin: 'DP 40% seluruh QL', files: { JOB_INVOICE: { data: 'eA==', nama: 'inv.pdf' } } }, t);
cek('simpan dengan sinkron QL', r.ok && r.data.sinkron === 2, r.ok ? r.data.pesan : r.error.message);
let b = baris();
cek('J2 & J3 ikut status bayar + nomor invoice', ['J2', 'J3'].every(k => b[k].Status_Bayar === 'Termin 1 Terkirim (40%)' && b[k].Nomor_Invoice === 'INV/QL-001/T1'));
cek('J2 & J3 ikut termin, jatuh tempo, file invoice', ['J2', 'J3'].every(k => String(b[k].Rincian_Termin_Json).includes('Terkirim') && b[k].Link_Invoice && b[k].Link_Invoice === b.J1.Link_Invoice && b[k].Skema_Tagihan_Termin.includes('40%')));
cek('Tahap 1–4 tiap site tidak berubah', ['J1', 'J2', 'J3'].every(k => b[k].Catatan_Sampling === 'asli-' + k && b[k].Nomor_WO_LHU === 'WO-' + k));
cek('QL lain tidak tersentuh', b.J9.Status_Bayar === 'Belum Invoice' && !b.J9.Nomor_Invoice);

r = S.post(ctx, 'tracking.simpan', { jobId: 'J2', stage: 'FINANCE', syncQl: false, invoice: 'INV/B-KHUSUS', stBayar: 'Lunas (Paid)' }, t);
b = baris();
cek('tanpa centang: hanya baris ini', r.ok && r.data.sinkron === 0 && b.J2.Status_Bayar === 'Lunas (Paid)' && b.J1.Status_Bayar === 'Termin 1 Terkirim (40%)' && b.J3.Nomor_Invoice === 'INV/QL-001/T1');
cek('link invoice saudara tidak dihapus bila file tidak diganti', !!b.J1.Link_Invoice && !!b.J3.Link_Invoice);

console.log(gagal ? '\n✗ ' + gagal + ' gagal' : '\n✓ semua lulus');
process.exit(gagal ? 1 : 0);
