/* Uji mandiri (tanpa data asli): Tanya AI tidak membocorkan nama, kapasitas, pemberitahuan Home, handover, dan alih data.
 * Pakai: node tools/sim/uji-tanya-ai.js */
'use strict';
const S = require('./gas-sim'), path = require('path');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (ok || !info ? '' : '  ' + info)); if (!ok) gagal++; };
S.jalankanFungsi(ctx, 'setupAplikasi');
ctx.__seed = function () {
  const now = ctx.sekarang_(), usr = (Nama, e, Role, Cabang) => ({ Timestamp: now, Nama, Email: e + '@uji.id', Password: 'rahasia123', Role, Cabang });
  ctx.DB.insert('Users', [usr('Supra Admin', 'sup', 'SUPERADMIN', 'Pusat'), usr('Manda Putri', 'mgr', 'MANAGER_SALES', 'Pusat'), usr('Seno', 'spv', 'SPV_SALES', 'Semarang'), usr('Ani Lestari', 'ani', 'SALES', 'Semarang'), usr('Budi Santoso', 'budi', 'SALES', 'Pusat')]);
  const ql = (id, s, st, x) => Object.assign({ QL_ID: id, Nomor_QL: 'QL.01.NOMOR.' + id, Nama_Perusahaan: 'PT RAHASIA ' + id, Kategori_Layanan: '01', Timestamp: now, Tanggal_Won: st === 'Won' ? now : '', Bulan_Tutup_Buku: ctx.bulanBuku_(new Date()), Nilai_DPP: 1000000, Nilai_Total: 1110000, Status_QL: st, Sales_Name: s, Kode_Cabang: 'PST' }, x);
  ctx.DB.insert('Quotations', [ql('A', 'Ani Lestari', 'Won', { Kode_Cabang: 'SMG' }), ql('B', 'Ani Lestari', 'Draft', { Kode_Cabang: 'SMG' }), ql('C', 'Budi Santoso', 'Lost', { Alasan_Lost: 'Lainnya: kalah dari PT RAHASIA PESAING' }),
    ql('D', 'Budi Santoso', 'Terkirim'), ql('E', 'Budi Santoso', 'Jadwal Kontrak')]);
  const pen = (id, q, nm, em, k, apr) => ({ ID_Draft: id, QL_ID: q, Nomor_QL: 'QL.01.NOMOR.' + q, Nama_Pelanggan: 'PT RAHASIA ' + q, Tanggal: ctx.hariIni_(), Sales_Nama: nm, Sales_Email: em + '@uji.id', Kode_Cabang: k, DPP: 1000000, Total_HPP: 700000, Margin_Persen: 30, Approval_Status: apr, Approval_Tier_Perlu: 1 });
  ctx.DB.insert('Penawaran', [pen('P1', 'B', 'Ani Lestari', 'ani', 'SMG', 'Menunggu'), pen('P2', 'D', 'Budi Santoso', 'budi', 'PST', '')]);
  ctx.DB.insert('OwnershipRequests', [{ Request_ID: 'R1', Timestamp: now, Company: 'PT RAHASIA A', Requester_Name: 'Seno', Requester_Email: 'spv@uji.id', Current_Owner: 'Ani Lestari', Status: 'Pending' }]);
  ctx.DB.insert('Leads', [{ ID: 'L1', Date: now, Company_Name: 'PT RAHASIA A', Contact_Person: 'Kontak Rahasia', Phone: '0812999', Source: 'Website', Status: 'Won', Date_Won: now, Sales_Name: 'Ani Lestari', Cabang: 'Semarang' }]);
  ctx.flush_();
};
S.jalankanFungsi(ctx, '__seed');
const tok = {}; ['sup', 'mgr', 'spv', 'ani', 'budi'].forEach(k => { tok[k] = S.post(ctx, 'auth.login', { email: k + '@uji.id', password: 'rahasia123' }).data.token; });
const P = (k, a, p) => S.post(ctx, a, p || {}, tok[k]);

console.log('1. Tanya AI');
let r = P('mgr', 'ai.tanya', { hal: 'executive', tanya: 'Apa maksudnya?' });
cek('Tanpa kunci AI: penjelasan bawaan, tidak ada panggilan keluar', r.ok && r.data.tanpaAi && r.data.jawaban[0].includes('Win rate') && !S.FETCH.log.length);
ctx.__kunci = () => { ctx.setProp_('AI_GEMINI_KEY', 'K'.repeat(39)); ctx.flushProp_(); }; S.jalankanFungsi(ctx, '__kunci'); S.resetCache();
let isi = '';
S.FETCH.handler = (url, o) => { isi = o.payload; const m = /Sales-\d+/.exec(JSON.parse(JSON.parse(o.payload).contents[0].parts[0].text).pertanyaan); return { kode: 200, isi: { candidates: [{ content: { parts: [{ text: JSON.stringify({ jawaban: [(m ? m[0] : 'Tim') + ' perlu dibantu.'], langkah: ['Telepon customer'], cek: [] }) }] } }] } }; };
['capaian', 'executive', 'analytics', 'analisis', 'evaluasi', 'margin', 'leaderboard'].forEach(h => {
  isi = ''; r = P('mgr', 'ai.tanya', { hal: h, tanya: 'Bagaimana hasil ani lestari dan Budi?', filter: h === 'evaluasi' ? { mode: 'MONTHLY' } : {}, riwayat: [{ t: 'Siapa Ani?', j: 'Ani Lestari sales' }] });
  cek(h + ': terjawab, nama asli kembali', r.ok && r.data.jawaban[0] === 'Ani Lestari perlu dibantu.', JSON.stringify(r.error || r.data));
  cek(h + ': tidak ada nama, kontak, nomor QL yang terkirim', isi && !/RAHASIA|Kontak|0812999|NOMOR|\bAni\b|Lestari|Budi|Santoso|Seno|Manda|@uji/i.test(isi), (isi.match(/.{30}(RAHASIA|Kontak|0812999|NOMOR|\bAni\b|Lestari|Budi|Santoso|Seno|Manda|@uji).{20}/i) || [])[0]);
});
cek('Filter provinsi dihitung server', (() => { P('mgr', 'ai.tanya', { hal: 'analisis', tanya: 'x', layar: { prov: 'Bali' } }); return JSON.parse(JSON.parse(isi).contents[0].parts[0].text).data.provinsi.length === 0; })());
cek('Sales ditolak di laporan margin dan executive', ['margin', 'executive'].every(h => P('ani', 'ai.tanya', { hal: h, tanya: 'x' }).error.code === 'FORBIDDEN'));
P('ani', 'ai.tanya', { hal: 'capaian', tanya: 'x' });
cek('Sales di Capaian hanya mengirim angkanya sendiri', JSON.parse(JSON.parse(isi).contents[0].parts[0].text).data.sales.length === 1);
cek('Laporan asing ditolak', !P('mgr', 'ai.tanya', { hal: 'constructor', tanya: 'x' }).ok && !P('mgr', 'ai.tanya', { hal: 'superadmin', tanya: 'x' }).ok);
for (let i = 0; i < 30; i++) r = P('budi', 'ai.tanya', { hal: 'capaian', tanya: 'x' });
cek('Pertanyaan ke-30 masih boleh, ke-31 dibatasi', r.ok && P('budi', 'ai.tanya', { hal: 'capaian', tanya: 'x' }).error.code === 'LIMIT');
S.FETCH.handler = () => ({ kode: 503, isi: 'sibuk' });

console.log('2. Kapasitas');
r = P('sup', 'admin.kapasitas'); cek('Superadmin melihat kapasitas Drive dan database', r.ok && r.data.batas > r.data.terpakai && r.data.sel > 0 && r.data.tab.length === 5, JSON.stringify(r));
cek('Peran lain ditolak', P('mgr', 'admin.kapasitas').error.code === 'FORBIDDEN');

console.log('3. Pemberitahuan Home dan wewenang');
const home = k => P(k, 'home.data').data;
cek('Approval harga: SPV cabangnya & Manajer 1, Sales 0', home('spv').approval === 1 && home('mgr').approval === 1 && home('ani').approval === 0);
cek('Alih data: pemohon tidak dihitung, Manajer dihitung', home('spv').ownership === 0 && home('mgr').ownership === 1 && home('ani').ownership === 0);
cek('SPV tidak bisa menyetujui pengajuannya sendiri', P('spv', 'ownership.proses', { id: 'R1', status: 'Approved' }).error.code === 'FORBIDDEN');
cek('Manajer bisa', P('mgr', 'ownership.proses', { id: 'R1', status: 'Approved' }).ok);
cek('SPV tidak bisa mengubah penawaran cabang lain', P('spv', 'ql.followUp', { id: 'D', catatan: 'x' }).error.code === 'FORBIDDEN' && P('spv', 'ql.followUp', { id: 'B', catatan: 'x' }).ok);

console.log('4. Handover');
r = P('mgr', 'admin.handover', { dari: 'Budi Santoso', ke: 'Ani Lestari' });
const q = P('ani', 'ql.list').data.map(x => x.id).sort().join('');
cek('Jadwal kontrak ikut pindah, Lost tetap', r.ok && q === 'ABDE', q + JSON.stringify(r));
cek('Penerima bisa membuka RAB-nya', P('ani', 'pen.get', { id: 'P2' }).ok);
console.log(gagal ? gagal + ' GAGAL' : 'SEMUA LOLOS'); process.exit(gagal ? 1 : 0);
