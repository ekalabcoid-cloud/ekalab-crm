/* Uji mandiri (tanpa data asli): pertek per customer dan laporan Parameter & Komoditas.
 * Pakai: node tools/sim/uji-pertek.js */
'use strict';
const S = require('./gas-sim'), path = require('path');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); if (!ok) gagal++; };
const skemaReg = ctx.SKEMA.M_Regulasi, kolomBaru = skemaReg.kolom;
skemaReg.kolom = kolomBaru.slice(0, 9); S.jalankanFungsi(ctx, 'setupAplikasi'); skemaReg.kolom = kolomBaru;   // sheet dibuat sebelum ada pertek
ctx.__seed = function () {
  const t = ctx.sekarang_();
  ctx.setProp_('FOLDER_QL_ID', ctx.DriveApp.createFolder('QL').getId()); ctx.flushProp_();
  ctx.DB.insert('Users', [['Super', 'SUPERADMIN'], ['Sari', 'SALES'], ['Budi', 'SALES'], ['Mana', 'MANAGER_SALES'], ['Teka', 'MANAGER_TEKNIS']].map(a => ({ Timestamp: t, Nama: a[0], Email: a[0].toLowerCase() + '@uji.id', Password: 'rahasia123', Role: a[1], Cabang: 'Pusat' })));
  ctx.DB.insert('M_Matriks', [{ Kode_Matriks: 'AL', Nama_Matriks: 'Air Limbah', Satuan_Default: 'Titik', Aktif: 'Y' }, { Kode_Matriks: 'UE', Nama_Matriks: 'Udara Emisi', Aktif: 'Y' }]);
  ctx.DB.insert('M_Parameter', [['PH', 'pH', 50000], ['COD', 'COD', 100000], ['TSS', 'TSS', 80000], ['O2', 'Oksigen', 30000], ['SO2', 'SO2', 150000]].map(a => ({ ID_Parameter: a[0], Nama_Parameter: a[1], HPP: a[2] / 5, Harga_Standar: a[2], Aktif: 'Y', Pelaksana: a[0] === 'COD' ? 'Subkon' : 'Internal' })));
  ctx.DB.insert('M_Regulasi', [{ ID_Regulasi: 'R1', Nama_Sheet_LHU: 'PermenLH 5', Judul_Regulasi: 'Air limbah', Kode_Matriks: 'AL', Aktif: 'Y' }, { ID_Regulasi: 'R2', Nama_Sheet_LHU: 'Boiler', Judul_Regulasi: 'Emisi', Kode_Matriks: 'UE', Aktif: 'Y' }]);
  ctx.DB.insert('M_Regulasi_Parameter', [['R1', 'PH', 'Y'], ['R1', 'COD', 'Y'], ['R1', 'TSS', 'Y'], ['R2', 'SO2', 'Y'], ['R2', 'O2', 'Pendukung']].map((a, i) => ({ ID_Regulasi: a[0], ID_Parameter: a[1], Urutan: i, Baku_Mutu: '100', Wajib: a[2] })));
  ctx.flush_();
};
S.jalankanFungsi(ctx, '__seed'); S.resetCache();
const tok = {}, masuk = n => tok[n] || (tok[n] = S.post(ctx, 'auth.login', { email: n + '@uji.id', password: 'rahasia123' }).data.token);
const kirim = (n, aksi, p) => S.post(ctx, aksi, p || {}, masuk(n)), jalan = f => { ctx.__f = f; return S.jalankanFungsi(ctx, '__f').hasil; };
const ptk = o => Object.assign({ perusahaan: 'PT Sumber Air', nomor: 'S.12/PTK/2026', tanggal: '2026-05-04', matriks: 'AL', rows: [{ id: 'PH', bm: '6-9' }, { id: 'COD', bm: '80' }] }, o);
let r, m;

console.log('Pertek');
r = kirim('sari', 'pen.pertekSimpan', ptk({ file: { data: Buffer.from('%PDF uji').toString('base64'), mime: 'application/pdf', nama: 'a.pdf' } })); const id = r.ok && r.data.regulasi.ID_Regulasi;
cek('sales menyimpan pertek, status menunggu', r.ok && r.data.regulasi.Status_Pertek === 'Menunggu' && r.data.regParam.length === 2, r.error || r.data);
cek('judul memuat nama, nomor, tanggal', /Persetujuan Teknis .*Sumber Air Nomor S\.12\/PTK\/2026 tanggal 04\/05\/2026/i.test(r.data.regulasi.Judul_Regulasi), r.data.regulasi);
const ada = n => kirim(n, 'rab.master', {}).data, punya = n => { const x = ada(n); return [x.regulasi.some(y => y.ID_Regulasi === id), x.regParam.some(y => y[0] === id)].join(); };
cek('tampil untuk pembuatnya dan pimpinan', punya('sari') === 'true,true' && punya('mana') === 'true,true', [punya('sari'), punya('mana')]);
cek('tidak dikirim ke sales lain', punya('budi') === 'false,false', punya('budi'));
cek('regulasi umum tetap utuh', ada('budi').regulasi.length === 2 && ada('budi').regParam.length === 5);
r = kirim('sari', 'pen.pertekSimpan', ptk({ nomor: 's 12 ptk 2026' })); cek('nomor sama untuk perusahaan sama ditolak', !r.ok && r.error.code === 'VALIDATION', r);
r = kirim('budi', 'pen.pertekSimpan', ptk({ perusahaan: 'PT Lain Jaya', rows: [{ id: 'PH', bm: '5-8' }] })); cek('perusahaan lain boleh bernomor sama, baku mutunya sendiri', r.ok && r.data.regParam[0][4] === '5-8', r.error);
const idB = r.data.regulasi.ID_Regulasi;
r = kirim('sari', 'pen.pertekSimpan', ptk({ nomor: 'X1', rows: [{ id: 'TIDAKADA' }] })); cek('tanpa parameter yang sah ditolak', !r.ok);
r = kirim('budi', 'pen.pertekSimpan', ptk({ id: id })); cek('sales lain tidak bisa mengubahnya', !r.ok && r.error.code === 'FORBIDDEN', r);
m = kirim('teka', 'master.tabel', { tabel: 'M_Regulasi' }).data;
cek('Manajer Teknis melihat jumlah yang perlu dicek dan dokumennya', m.tunggu.M_Regulasi === 2 && !!m.pertek[id].link && m.kolom.indexOf('Link_Dokumen') < 0, [m.tunggu, m.pertek]);
cek('lencana di menu Master Data', kirim('teka', 'auth.boot').data.menu.find(x => x.id === 'master').badge === '2 cek' && !kirim('mana', 'auth.boot').data.menu.find(x => x.id === 'master').badge);
cek('sales tidak bisa menyetujui', !kirim('sari', 'master.pertekPutus', { id, setuju: true }).ok);
cek('minta perbaikan wajib beralasan', !kirim('teka', 'master.pertekPutus', { id, setuju: false }).ok);
r = kirim('teka', 'master.pertekPutus', { id, setuju: false, catatan: 'COD 70' }); m = ada('sari').regulasi.find(x => x.ID_Regulasi === id); cek('catatan sampai ke sales', r.ok && m.Status_Pertek === 'Perbaiki' && m.Catatan === 'COD 70', m);
r = kirim('sari', 'pen.pertekSimpan', ptk({ id: id, rows: [{ id: 'PH', bm: '6-9' }, { id: 'COD', bm: '70' }, { id: 'TSS', bm: '30' }] })); cek('setelah diperbaiki menunggu lagi, parameter diganti', r.ok && r.data.regulasi.Status_Pertek === 'Menunggu' && ada('sari').regParam.filter(x => x[0] === id).length === 3, r.error);
cek('dokumen lama tidak hilang saat diubah tanpa berkas', !!jalan(() => ctx.DB.get('M_Regulasi', id).Link_Dokumen));
cek('disetujui', kirim('teka', 'master.pertekPutus', { id, setuju: true }).ok && !kirim('sari', 'pen.pertekSimpan', ptk({ id: id })).ok);
cek('kolom lain di grid master tetap bisa disimpan', kirim('teka', 'master.simpan', { tabel: 'M_Regulasi', rows: [{ ID_Regulasi: idB, Nama_Sheet_LHU: 'Pertek B' }] }).ok && jalan(() => ctx.DB.get('M_Regulasi', idB).Perusahaan) !== '');

r = kirim('mana', 'pen.pertekSimpan', ptk({ nomor: '12/5', perusahaan: 'PT Tanggal' })); S.resetCache();
cek('nomor mirip tanggal tetap sebagai teks', r.ok && ada('mana').regulasi.find(x => x.ID_Regulasi === r.data.regulasi.ID_Regulasi).Nomor_Pertek === '12/5', r.error);
console.log('Dipakai di penawaran');
const q = (pt, items) => ({ Kategori_CRM: '01', Tipe_Penawaran: 'RAB', Nama_Pelanggan: pt, Termin: 'Pelunasan 100% setelah LHU', Status_PPN: 'Belum Termasuk PPN 11%', lokasi: [], ketentuan: [], variabel: { tanpa_biaya: true, hp_sales: '081234567890', periode_sampling: '2027' }, lain: [], sections: [{ kode: 'A', judul: 'Jasa', items }] });
const it = (reg, mat, ids, qty, harga) => ({ Tipe: 'Pengujian', Kode_Matriks: mat, ID_Regulasi: reg, Deskripsi: 'Uji ' + reg, Qty: qty, Satuan_Qty: 'Titik', Frek: 2, Harga_Satuan: harga, params: ids.map(i => ({ id: i, dipilih: true })) });
const a = kirim('sari', 'pen.simpan', { quote: q('PT Sumber Air', [it(id, 'AL', ['PH', 'COD', 'TSS'], 3, 230000)]) }), b = kirim('budi', 'pen.simpan', { quote: q('PT Lain Jaya', [it('R2', 'UE', ['SO2', 'O2'], 1, 150000), it('R1', 'AL', ['PH'], 1, 50000)]) });
cek('harga dihitung dari master', a.ok && kirim('super', 'pen.get', { id: a.data.id }).data.calc.sections[0].items[0].Harga_Standar === 230000, a.error);
cek('bisa dikirim', kirim('sari', 'ql.kirim', { id: a.data.qlId }).ok && kirim('budi', 'ql.kirim', { id: b.data.qlId }).ok);
cek('pertek yang dipakai tidak bisa dihapus', kirim('teka', 'master.hapusRegulasi', { id }).data.dipakai === 1);

console.log('Parameter & Komoditas');
const lap = (n, p) => kirim(n, 'lap.parameter', Object.assign({ periode: 'ALL' }, p));
jalan(() => { ctx.DB.update('Quotations', a.data.qlId, { Status_QL: 'Won', Tanggal_Won: ctx.hariIni_() }); ctx.DB.insert('Quotations', [{ QL_ID: 'LAMA', Nomor_QL: 'QL.LAMA', Nama_Perusahaan: 'PT Lama', Status_QL: 'Won', Timestamp: ctx.sekarang_(), Tanggal_Won: ctx.hariIni_(), Nilai_DPP: 1e6, Kategori_Layanan: '01', Kode_Cabang: 'PST', Sales_Name: 'Sari' }]); ctx.flush_(); }); S.resetCache();
r = lap('mana'); const won = r.data.baris.filter(x => x[1] === 'D'), kirimB = r.data.baris.filter(x => x[1] === 'T');
cek('titik = jumlah × frekuensi, hanya parameter terpilih', won.length === 1 && won[0][4] === 6 && won[0][8].join() === 'PH,COD,TSS', r.data.baris);
cek('parameter pendukung dipisah', kirimB.some(x => x[8].join() === 'SO2' && x[9].join() === 'O2'), kirimB);
cek('cakupan jujur: 1 dari 2 PO punya rincian', r.data.cakup.won === 2 && r.data.cakup.wonRinci === 1, r.data.cakup);
cek('nama pertek dan pemiliknya ikut', r.data.reg[id].n === 'Pertek No. S.12/PTK/2026' && /Sumber Air/i.test(r.data.reg[id].pt), r.data.reg);
r = lap('teka'); cek('Manajer Teknis tidak menerima nilai rupiah', r.ok && !r.data.lihatNilai && r.data.baris.every(x => x[5] === 0), r.error);
cek('sales tidak punya akses', !lap('sari').ok && !kirim('sari', 'auth.boot').data.menu.some(x => x.id === 'parameter'));
jalan(() => { ctx.setProp_('AI_GEMINI_KEY', 'K'.repeat(39)); ctx.flushProp_(); });
let kirimAi = ''; S.FETCH.handler = (u, o) => { kirimAi += JSON.stringify(o || {}); return { kode: 200, isi: { candidates: [{ content: { parts: [{ text: '{"jawaban":["ok"]}' }] } }] } }; };
r = kirim('mana', 'ai.tanya', { hal: 'parameter', filter: { periode: 'ALL' }, layar: { basis: 'SEMUA' }, tanya: 'apa maksudnya' });
cek('Tanya AI: nama perusahaan dan nomor pertek tidak keluar', r.ok && /COD/.test(kirimAi) && !/Sumber Air|Lain Jaya|S\.12/i.test(kirimAi), r.error || kirimAi.slice(0, 600));
console.log(gagal ? '\n✗ ' + gagal + ' gagal' : '\nSemua lolos'); process.exit(gagal ? 1 : 0);
