/* Uji Fase 4a: migrasi master RAB + penawaran berbasis RAB. Data asli hanya di /tmp/simdata (tidak di-commit). */
'use strict';
const S = require('./gas-sim'), path = require('path'), fs = require('fs');
const LAMA = process.env.LAMA_JSON || '/tmp/simdata/lama.json', RABJ = process.env.RAB_JSON || '/tmp/simdata/rab.json';
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
S.muatSpreadsheetJson('LAMAxxxxxxxxxxxxxxxxxxxxxxxxx', LAMA);
S.muatSpreadsheetJson('RABxxxxxxxxxxxxxxxxxxxxxxxxxx', RABJ);
let gagal = 0;
const cek = (nama, kondisi, info) => { console.log((kondisi ? '  ✓ ' : '  ✗ ') + nama + (info ? '  ' + info : '')); if (!kondisi) gagal++; };
function ukur(label, fn) { const r0 = S.statistik.baca, w0 = S.statistik.tulis, t0 = Date.now(); const res = fn(); console.log(`  · ${label}: baca=${S.statistik.baca - r0} tulis=${S.statistik.tulis - w0} ${Date.now() - t0}ms${res && res.cached ? ' (cache)' : ''}`); return res; }

console.log('0. Mesin hitung identik di backend & frontend');
cek('dok-penawaran.js = 24_DokPenawaran.gs', fs.readFileSync(path.join(__dirname, '../../backend/24_DokPenawaran.gs'), 'utf8') === fs.readFileSync(path.join(__dirname, '../../frontend/js/dok-penawaran.js'), 'utf8'));
cek('hitung-rab.js = 22_HitungRab.gs', fs.readFileSync(path.join(__dirname, '../../backend/22_HitungRab.gs'), 'utf8') === fs.readFileSync(path.join(__dirname, '../../frontend/js/hitung-rab.js'), 'utf8'));

console.log('1. Setup + migrasi CRM + migrasi master RAB');
S.jalankanFungsi(ctx, 'setupAplikasi');
S.propStore().SUMBER_SPREADSHEET_ID = 'LAMAxxxxxxxxxxxxxxxxxxxxxxxxx';
S.jalankanFungsi(ctx, 'migrasiSalin');
S.propStore().RAB_SUMBER_ID = 'RABxxxxxxxxxxxxxxxxxxxxxxxxxx';
const rabSrc = S.SPREADSHEETS['RABxxxxxxxxxxxxxxxxxxxxxxxxxx'], snap = JSON.stringify(rabSrc.sheets.map(s => s.data));
let r = S.jalankanFungsi(ctx, 'migrasiRabPindai');
r.hasil.forEach(l => console.log('    ' + JSON.stringify(l)));
r = S.jalankanFungsi(ctx, 'migrasiRabSalin');
r.log.forEach(l => console.log('    ' + l));
cek('DB RAB tidak berubah', JSON.stringify(rabSrc.sheets.map(s => s.data)) === snap);
const v4 = S.SPREADSHEETS[S.propStore().SPREADSHEET_ID];
const jml = t => v4.getSheetByName(t).data.length - 1;
cek('master tersalin (12 matriks, 73 regulasi, 334 parameter, 1185 relasi)', jml('M_Matriks') === 12 && jml('M_Regulasi') === 73 && jml('M_Parameter') === 334 && jml('M_Regulasi_Parameter') === 1185,
  ['M_Matriks', 'M_Regulasi', 'M_Parameter', 'M_Regulasi_Parameter', 'M_Paket_Jasa', 'M_Komponen_Biaya', 'M_Ketentuan'].map(t => t + '=' + jml(t)).join(' '));
const kat = v4.getSheetByName('M_Paket_Jasa').data; cek('kategori paket jadi kode 2 digit', kat.slice(1).every(x => /^\d\d$/.test(String(x[1]))), kat.slice(1).map(x => x[1]).join(','));
r = S.jalankanFungsi(ctx, 'migrasiRabSalin');
cek('migrasi RAB ulang idempoten', r.log.filter(l => /: \+0 baru, 0 diperbarui/.test(l)).length >= 7, r.log.filter(l => !/\+0 baru, 0 diperbarui/.test(l)).join(' | '));
// HPP diisi di v4 → tidak ditimpa sumber
const shP = v4.getSheetByName('M_Parameter'), hP = shP.data[0], iH = hP.indexOf('HPP'), iId = hP.indexOf('ID_Parameter');
const barisUji = shP.data.find((x, i) => i > 0 && !Number(x[iH])); barisUji[iH] = 12345;
S.resetCache(); S.jalankanFungsi(ctx, 'migrasiRabSalin');
cek('HPP yang diisi di v4 tidak ditimpa sumber', Number(shP.data.find(x => x[iId] === barisUji[iId])[iH]) === 12345);
barisUji[iH] = ''; S.resetCache();
const peng = v4.getSheetByName('Pengaturan').data, ambilP = k => (peng.find(x => x[0] === k) || [])[1];
cek('pengaturan RAB terisi (kop & rekening)', !!ambilP('KOP_ALAMAT') && !!ambilP('REKENING_TEXT') && String(ambilP('MARGIN_MIN')) === '40');

console.log('2. Login & master');
const lamaU = S.SPREADSHEETS['LAMAxxxxxxxxxxxxxxxxxxxxxxxxx'].getSheetByName('Users').data;
const adm = lamaU.find(u => String(u[4]).toUpperCase().includes('SUPERADMIN'));
const tA = S.post(ctx, 'auth.login', { email: adm[2], password: String(adm[3]) }).data.token;
const salesU = lamaU.find(u => String(u[4]).toUpperCase().trim() === 'SALES' && u[3]);
const lsS = S.post(ctx, 'auth.login', { email: salesU[2], password: String(salesU[3]) }), tS = lsS.data.token, namaS = lsS.data.me.nama;
let m = ukur('rab.master superadmin (dingin)', () => S.post(ctx, 'rab.master', {}, tA));
cek('rab.master ok', m.ok, m.error && m.error.message);
console.log('    ukuran:', Math.round(JSON.stringify(m.data).length / 1024) + ' KB', 'regulasi', m.data.regulasi.length, 'param', m.data.parameter.length, 'relasi', m.data.regParam.length);
cek('rab.master ulang dari cache', ukur('rab.master ulang', () => S.post(ctx, 'rab.master', {}, tA)).cached === true);
const mS = S.post(ctx, 'rab.master', {}, tS).data;
cek('sales tidak menerima HPP & fee', mS.parameter.every(p => p.HPP === undefined) && mS.paket.every(p => p.HPP === undefined) && mS.komponen.every(k => k.Tarif_HPP === undefined && k.Kelompok !== 'Lain-lain'));
cek('sales tetap menerima harga standar', mS.parameter.some(p => p.Harga_Standar > 0));
const M = m.data;

console.log('3. Simpan penawaran RAB (sales)');
const parHpp = M.parameter.filter(p => p.HPP > 0).map(p => p.ID_Parameter);
const relasi = M.regParam.filter(x => parHpp.indexOf(x[1]) > -1)[0];
const reg = relasi[0], parReg = M.regParam.filter(x => x[0] === reg).map(x => x[1]).slice(0, 6);
const std = parReg.reduce((s, id) => s + (M.parameter.find(p => p.ID_Parameter === id) || {}).Harga_Standar, 0);
const paketCems = M.paket.find(p => p.ID_Paket === 'PJ-RCA');
const quote = {
  Nama_Pelanggan: 'PT Uji Rab Sejahtera', Kategori_CRM: '01', Status_PPN: 'Belum Termasuk PPN 11%', Perihal: 'Penawaran Harga Pengujian',
  Nama_Konsultan: 'PT Konsultan Uji', lokasi: [{ company: 'PT End User A', stack: 'Boiler 1' }, { company: 'PT End User B', stack: 'Genset 2' }],
  sections: [{ kode: 'A', judul: 'Pengujian', items: [
    { Tipe: 'Pengujian', ID_Regulasi: reg, Deskripsi: 'Uji parameter', Qty: 2, Satuan_Qty: 'Titik', Frek: 1, Satuan_Frek: 'Kali', Harga_Satuan: std, params: parReg.map(id => ({ id })) },
    { Tipe: 'Paket', ID_Paket: 'PJ-RCA', Deskripsi: paketCems.Nama_Paket, Qty: 2, Satuan_Qty: 'Stack', Frek: 1, Satuan_Frek: 'Kali', Harga_Satuan: paketCems.Harga_Standar },
    { Tipe: 'Operasional', Kode_Komponen: 'TRA', Deskripsi: 'Transportasi dan Akomodasi', Qty: 1, Satuan_Qty: 'Hari', Frek: 1, Satuan_Frek: 'Paket', Harga_Satuan: 700000, Ditanggung: true }
  ] }]
};
// angka di klien (tanpa HPP) = angka di server
const hitungKlien = (() => { const vm = require('vm'), c = {}; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(__dirname, '../../frontend/js/hitung-rab.js'), 'utf8'), c); return c.hitungPenawaran_; })();
const cKlien = hitungKlien(JSON.parse(JSON.stringify(quote)), mS, mS.cfg);
let res = ukur('pen.simpan (baru)', () => S.post(ctx, 'pen.simpan', { quote }, tS));
cek('pen.simpan ok', res.ok, res.error && res.error.message);
const simpan = res.data;
console.log('    ' + simpan.pesan + ' DPP=' + simpan.calc.totals.DPP + ' margin=' + simpan.calc.totals.Margin + ' tier=' + simpan.calc.totals.Tier);
cek('nomor QL resmi otomatis', /^QL\.01\.[A-Z]{3}\.\d{4}\.[IVX]+\.\d{4}$/.test(simpan.nomor), simpan.nomor);
cek('total klien = total server (seketika tanpa server)', cKlien.totals.DPP === simpan.calc.totals.DPP && cKlien.totals.Total === simpan.calc.totals.Total, cKlien.totals.DPP + ' vs ' + simpan.calc.totals.DPP);
cek('item ditanggung pelanggan tidak menambah harga', simpan.calc.sections[0].items[2].Harga_Total === 0);
cek('respons sales tanpa HPP', JSON.stringify(simpan.calc).indexOf('HPP_Satuan') < 0 && simpan.calc.totals.Laba === undefined);
cek('harga standar → tidak perlu approval', simpan.calc.totals.Tier_Potongan === 0);
const ql = S.post(ctx, 'ql.list', {}, tS).data.find(x => x.id === simpan.qlId);
cek('muncul di daftar penawaran dengan penanda RAB', ql && ql.rabId === simpan.id && ql.status === 'Draft');
cek('Quotations: DPP & konsultan & lokasi terisi', ql && ql.dpp === simpan.calc.totals.DPP && ql.konsultan === 'PT Konsultan Uji' && /End User A \(Boiler 1\)/.test(ql.lokasi), ql && ql.lokasi);
const leadBaru = S.post(ctx, 'lead.list', {}, tS).data.find(l => l.company === 'PT Uji Rab Sejahtera');
cek('Lead dibuat otomatis berstatus Negotiation', leadBaru && leadBaru.status === 'Negotiation', leadBaru && leadBaru.status);

console.log('4. Ubah: potongan → approval');
const g = S.post(ctx, 'pen.get', { id: simpan.id }, tS);
cek('pen.get ok + tanpa HPP untuk sales', g.ok && JSON.stringify(g.data).indexOf('"hpp"') < 0, g.error && g.error.message);
const q2 = g.data.quote; q2.sections[0].items[0].Harga_Satuan = Math.round(std * 0.95);
res = S.post(ctx, 'pen.simpan', { quote: q2 }, tS);
cek('potongan 5% pada item ber-HPP → tidak memicu approval potongan (cukup margin)', res.ok && res.data.calc.totals.Tier_Potongan === 0 && res.data.calc.totals.Tier === Math.max(res.data.calc.totals.Tier_Margin, res.data.calc.totals.Tier_Batas), res.ok ? JSON.stringify(res.data.calc.totals) : res.error.message);
q2.sections[0].items[0].Harga_Satuan = Math.round(std * 0.8);
res = S.post(ctx, 'pen.simpan', { quote: q2 }, tS);
cek('potongan 20% pada item ber-HPP → approval hanya dari margin/batas', res.ok && res.data.calc.totals.Tier_Potongan === 0 && res.data.calc.totals.Tier === Math.max(res.data.calc.totals.Tier_Margin, res.data.calc.totals.Tier_Batas), res.ok ? JSON.stringify(res.data.calc.approval.alasan) : '');
cek('item dihapus/diganti tetap konsisten (3 item)', v4.getSheetByName('Penawaran_Item').data.filter(x => x[1] === simpan.id).length === 3);
q2.sections[0].items.splice(2, 1);
res = S.post(ctx, 'pen.simpan', { quote: q2 }, tS);
cek('hapus 1 item → 2 baris item', res.ok && v4.getSheetByName('Penawaran_Item').data.filter(x => x[1] === simpan.id).length === 2);
const gA = S.post(ctx, 'pen.get', { id: simpan.id }, tA);
cek('superadmin melihat HPP & margin', gA.ok && gA.data.calc.totals.Laba !== undefined && gA.data.calc.sections[0].items[0].HPP_Satuan !== undefined, gA.ok ? 'margin ' + gA.data.calc.totals.Margin + '%' : gA.error.message);
res = S.post(ctx, 'pen.hitung', { quote: q2 }, tS);
cek('pen.hitung (tanpa simpan) ok', res.ok && res.data.totals.DPP > 0);

console.log('4b. Dokumen PDF');
const dokKlien = (() => { const vm = require('vm'), c = {}; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(__dirname, '../../frontend/js/dok-penawaran.js'), 'utf8'), c); return c.dokPenawaran_; })();
const suratTeks = (q, c, st) => ctx.pdfSurat_(q, c, st, {}).replace(/\\([()\\])/g, '$1');
const mS2 = S.post(ctx, 'rab.master', {}, tS).data;
cek('rab.master membawa kop dokumen', mS2.dok && mS2.dok.NAMA_PERUSAHAAN && 'KOP_ALAMAT' in mS2.dok && mS2.dok.matriks && Object.keys(mS2.dok.matriks).length === 12);
const qDok = S.post(ctx, 'pen.get', { id: simpan.id }, tS).data;
const htmlP = suratTeks(qDok.quote, qDok.calc, mS2.dok), htmlS = dokKlien('scope', qDok.quote, qDok.calc, mS2.dok);
cek('pratinjau surat: nomor, pelanggan, total', htmlP.indexOf(simpan.nomor) > -1 && htmlP.indexOf(qDok.quote.Nama_Pelanggan) > -1 && htmlP.indexOf(String(qDok.calc.totals.Total).replace(/\B(?=(\d{3})+(?!\d))/g, '.')) > -1, qDok.quote.Nama_Pelanggan + ' ' + qDok.calc.totals.Total);
cek('pratinjau lingkup teknis tanpa harga', htmlS.indexOf('LINGKUP TEKNIS') > -1 && htmlS.indexOf(String(qDok.calc.totals.Total).replace(/\B(?=(\d{3})+(?!\d))/g, '.')) < 0 && htmlS.indexOf('Harga') < 0);
cek('variabel ketentuan diganti', !/\{(masa_berlaku|rekening|lama_analisa)\}/.test(htmlP));
res = S.post(ctx, 'pen.pdf', { id: simpan.id, jenis: 'rab' }, tS);
cek('sales tidak bisa membuat PDF RAB', !res.ok && res.error.code === 'FORBIDDEN', res.ok ? 'lolos' : res.error.code);
res = S.post(ctx, 'pen.pdf', { id: simpan.id, jenis: 'scope' }, tS);
cek('arsip PDF lingkup teknis ke Drive', res.ok && /drive\.google\.com\/file/.test(res.data.url) && /QL_Tanpa_Nominal/.test(res.data.nama), res.ok ? res.data.nama : res.error.message);
res = S.post(ctx, 'pen.pdf', { id: simpan.id, jenis: 'rab' }, tA);
cek('superadmin arsip PDF RAB', res.ok, res.error && res.error.message);

console.log('4c. Batas bawah & approval harga');
const loginPeran = peran => { const x = lamaU.find(u => String(u[4]).toUpperCase().trim() === peran && u[3]); return x ? S.post(ctx, 'auth.login', { email: x[2], password: String(x[3]) }).data.token : null; };
const tMS = loginPeran('MANAGER_SALES'), tDir = loginPeran('DIREKTUR');
const qB = S.post(ctx, 'pen.get', { id: simpan.id }, tS).data.quote;
const cA = S.post(ctx, 'pen.get', { id: simpan.id }, tA).data.calc, it0 = cA.sections[0].items[0];
cek('batas bawah & batas Direktur dihitung', it0.Harga_Batas_Bawah > 0 && it0.Harga_Batas_Direktur > 0 && it0.Harga_Batas_Direktur <= it0.Harga_Batas_Bawah, 'bb ' + it0.Harga_Batas_Bawah + ' dir ' + it0.Harga_Batas_Direktur);
qB.sections[0].items[0].Harga_Satuan = it0.Harga_Batas_Bawah;
res = S.post(ctx, 'pen.hitung', { quote: qB }, tS);
cek('harga = batas bawah → tidak kena batas', res.ok && res.data.totals.Tier_Batas === 0 && res.data.sections[0].items[0].Harga_Batas_Bawah === it0.Harga_Batas_Bawah, res.ok ? '' : res.error.message);
cek('sales menerima batas bawah & rekomendasi tanpa HPP', res.ok && res.data.sections[0].items[0].Harga_Rekomendasi > 0 && JSON.stringify(res.data).indexOf('HPP_Satuan') < 0);
qB.sections[0].items[0].Harga_Satuan = it0.Harga_Batas_Bawah - 1000;
res = S.post(ctx, 'pen.simpan', { quote: qB }, tS);
cek('di bawah batas → perlu approval', res.ok && res.data.calc.totals.Tier_Batas === 1 && res.data.calc.approval.bawahBatas.length === 1 && res.data.calc.sections[0].items[0].Di_Bawah_Batas === true, res.ok ? JSON.stringify(res.data.calc.approval.alasan) : res.error.message);
const tierSkrg = res.data.calc.totals.Tier;
res = S.post(ctx, 'ql.kirim', { id: simpan.qlId }, tS);
cek('kirim ditolak sebelum approval', !res.ok && /perlu approval/.test(res.error.message), res.ok ? 'lolos' : res.error.message);
res = S.post(ctx, 'pen.ajukan', { id: simpan.id }, tS);
cek('ajukan tanpa alasan ditolak', !res.ok && res.error.code === 'VALIDATION');
res = S.post(ctx, 'pen.ajukan', { id: simpan.id, alasan: 'Klien repeat order, volume besar' }, tS);
cek('ajukan approval → Menunggu', res.ok && res.data.approvalStatus === 'Menunggu', res.ok ? res.data.pesan : res.error.message);
cek('daftar menampilkan status Menunggu', S.post(ctx, 'ql.list', {}, tS).data.find(x => x.id === simpan.qlId).aprStatus === 'Menunggu');
res = S.post(ctx, 'pen.putuskan', { id: simpan.id, setuju: true }, tS);
cek('sales tidak bisa menyetujui', !res.ok && res.error.code === 'FORBIDDEN');
if (tierSkrg === 2 && tMS) { res = S.post(ctx, 'pen.putuskan', { id: simpan.id, setuju: true }, tMS); cek('tingkat Direktur tidak bisa diputus Manajer Sales', !res.ok && res.error.code === 'FORBIDDEN'); }
res = S.post(ctx, 'pen.putuskan', { id: simpan.id, setuju: false }, tDir || tA);
cek('tolak tanpa alasan ditolak', !res.ok && res.error.code === 'VALIDATION');
res = S.post(ctx, 'pen.putuskan', { id: simpan.id, setuju: false, catatan: 'Naikkan sedikit' }, tDir || tA);
cek('Direktur menolak → Ditolak', res.ok && res.data.approvalStatus === 'Ditolak', res.ok ? res.data.catatanStatus : res.error.message);
res = S.post(ctx, 'ql.kirim', { id: simpan.qlId }, tS);
cek('kirim tetap ditolak setelah penolakan', !res.ok && /ditolak/.test(res.error.message), res.ok ? 'lolos' : res.error.message);
res = S.post(ctx, 'pen.simpan', { quote: qB }, tS);
cek('simpan ulang → boleh ajukan lagi', res.ok && res.data.approvalStatus === '');
S.post(ctx, 'pen.ajukan', { id: simpan.id, alasan: 'Sudah nego ulang' }, tS);
res = S.post(ctx, 'pen.putuskan', { id: simpan.id, setuju: true, catatan: 'OK khusus proyek ini' }, tDir || tA);
cek('Direktur menyetujui', res.ok && res.data.approvalStatus === 'Disetujui', res.ok ? res.data.catatanStatus : res.error.message);
const qB2 = S.post(ctx, 'pen.get', { id: simpan.id }, tS).data.quote;
res = S.post(ctx, 'pen.simpan', { quote: qB2 }, tS);
cek('simpan tanpa ubah harga → tetap Disetujui', res.ok && res.data.approvalStatus === 'Disetujui', res.ok ? res.data.approvalStatus : res.error.message);
qB2.sections[0].items[0].Harga_Satuan -= 1000;
res = S.post(ctx, 'pen.simpan', { quote: qB2 }, tS);
cek('harga diturunkan lagi → approval batal', res.ok && res.data.approvalStatus === '' && /ajukan approval ulang/i.test(res.data.catatanStatus), res.ok ? res.data.catatanStatus : res.error.message);
qB2.sections[0].items[0].Harga_Satuan += 1000;
S.post(ctx, 'pen.simpan', { quote: qB2 }, tS);
S.post(ctx, 'pen.ajukan', { id: simpan.id, alasan: 'Kembali ke harga yang disetujui' }, tS);
res = S.post(ctx, 'pen.putuskan', { id: simpan.id, setuju: true }, tDir || tA);
cek('disetujui lagi', res.ok && res.data.approvalStatus === 'Disetujui');
cek('riwayat approval tercatat di tab Approval', v4.getSheetByName('Approval').data.filter(x => x[1] === simpan.id).length === 3, v4.getSheetByName('Approval').data.filter(x => x[1] === simpan.id).map(x => x[12]).join(','));
const bootS = S.post(ctx, 'auth.boot', {}, tS).data, bootD = tDir ? S.post(ctx, 'auth.boot', {}, tDir).data : null;
cek('hak approvalHarga: sales 0, Direktur 2', bootS.hak.approvalHarga === 0 && (!bootD || bootD.hak.approvalHarga === 2));

console.log('4d. Biaya & harga katalog per peran');
const tTek = loginPeran('MANAGER_TEKNIS');
let bl = S.post(ctx, 'biaya.list', {}, tTek);
cek('Manajer Teknis: lihat HPP tanpa harga jual', bl.ok && bl.data.hak.hpp && !bl.data.hak.harga && !bl.data.hak.lihatHarga && bl.data.param.every(x => x.harga === undefined) && !bl.data.cfg, bl.ok ? JSON.stringify(bl.data.hak) : bl.error.message);
cek('Manajer Teknis: fee (Lain-lain) tidak tampil', bl.data.komp.every(x => !/Lain-lain/.test(x.ket)));
const pUji = bl.data.param.find(x => x.nReg > 0);
res = S.post(ctx, 'biaya.simpan', { ubah: [{ tabel: 'param', id: pUji.id, hpp: 123000 }] }, tTek);
cek('Manajer Teknis simpan HPP', res.ok && res.data.n === 1, res.ok ? res.data.pesan : res.error.message);
res = S.post(ctx, 'biaya.simpan', { ubah: [{ tabel: 'param', id: pUji.id, harga: 999000 }] }, tTek);
cek('Manajer Teknis tidak boleh ubah harga', !res.ok && res.error.code === 'FORBIDDEN');
res = S.post(ctx, 'biaya.simpan', { ubah: [{ tabel: 'param', id: pUji.id, hpp: -5 }] }, tA);
cek('nilai negatif ditolak', !res.ok && res.error.code === 'VALIDATION');
res = S.post(ctx, 'biaya.simpan', { ubah: [{ tabel: 'param', id: pUji.id, harga: 400000 }, { tabel: 'paket', id: 'PJ-RCA', hpp: 15000000 }] }, tA);
cek('Superadmin ubah harga & HPP paket (1 panggilan)', res.ok && res.data.n === 2, res.ok ? res.data.pesan : res.error.message);
const mA2 = S.post(ctx, 'rab.master', {}, tA).data;
cek('rab.master langsung memakai HPP & harga baru', mA2.parameter.find(x => x.ID_Parameter === pUji.id).HPP === 123000 && mA2.parameter.find(x => x.ID_Parameter === pUji.id).Harga_Standar === 400000 && mA2.paket.find(x => x.ID_Paket === 'PJ-RCA').HPP === 15000000);
bl = S.post(ctx, 'biaya.list', {}, tA);
cek('Superadmin: semua hak + harga + jejak pengubah', bl.data.hak.hpp && bl.data.hak.harga && bl.data.cfg && bl.data.param.find(x => x.id === pUji.id).oleh !== '', bl.data.param.find(x => x.id === pUji.id).oleh);
const tMS2 = loginPeran('MANAGER_SALES');
bl = S.post(ctx, 'biaya.list', {}, tMS2);
cek('Manajer Sales: lihat saja', bl.ok && !bl.data.hak.hpp && !bl.data.hak.harga && bl.data.hak.lihatHarga);
cek('Sales tidak bisa membuka biaya', S.post(ctx, 'biaya.list', {}, tS).error.code === 'FORBIDDEN');
cek('menu Biaya & Harga: Manajer Teknis ada, Sales tidak', S.post(ctx, 'auth.boot', {}, tTek).data.menu.some(m => m.id === 'biaya') && !S.post(ctx, 'auth.boot', {}, tS).data.menu.some(m => m.id === 'biaya'));
S.resetCache(); S.jalankanFungsi(ctx, 'migrasiRabSalin');
cek('migrasi ulang tidak menimpa HPP & harga yang diubah', S.post(ctx, 'rab.master', {}, tA).data.parameter.find(x => x.ID_Parameter === pUji.id).Harga_Standar === 400000);

console.log('4e. Master Data, usulan parameter, laporan margin');
let mt = S.post(ctx, 'master.tabel', { tabel: 'M_Parameter' }, tTek);
cek('Master: Manajer Teknis tanpa kolom harga, boleh ubah teknis+HPP', mt.ok && mt.data.kolom.indexOf('Harga_Standar') < 0 && mt.data.ubah.indexOf('HPP') > -1 && mt.data.ubah.indexOf('Metode_Analisis') > -1 && mt.data.tambah, mt.ok ? mt.data.kolom.join(',') : mt.error.message);
mt = S.post(ctx, 'master.tabel', { tabel: 'M_Ketentuan' }, tTek);
cek('Master: ketentuan hanya dibaca Manajer Teknis', mt.ok && mt.data.ubah.length === 0 && !mt.data.tambah);
res = S.post(ctx, 'master.simpan', { tabel: 'M_Lab_Subkon', rows: [{ ID: '', Nama_Lab: 'Lab Uji Baru', Kontak: '0811' }] }, tTek);
cek('Master: tambah lab subkon', res.ok && res.data.baru === 1, res.ok ? res.data.pesan : res.error.message);
res = S.post(ctx, 'master.simpan', { tabel: 'M_Parameter', rows: [{ ID_Parameter: pUji.id, Harga_Standar: 1 }] }, tTek);
cek('Master: kolom harga dari Manajer Teknis diabaikan', res.ok && res.data.diperbarui === 0);
res = S.post(ctx, 'master.simpan', { tabel: 'M_Parameter', rows: [{ ID_Parameter: pUji.id, Metode_Analisis: 'SNI uji baru', Lama_Uji_Hari: 1.5 }] }, tTek);
cek('Master: ubah data teknis', res.ok && res.data.diperbarui === 1 && S.post(ctx, 'master.tabel', { tabel: 'M_Parameter' }, tA).data.rows.find(r => r.ID_Parameter === pUji.id).Lama_Uji_Hari === 1.5);
res = S.post(ctx, 'master.simpan', { tabel: 'M_Komponen_Biaya', rows: [{ Kode: '', Nama: 'Tanpa kode' }] }, tA);
cek('Master: kode manual wajib', !res.ok);
res = S.post(ctx, 'master.naikMassal', { kolom: 'HPP', persen: 10, ids: [pUji.id] }, tTek);
cek('Master: kenaikan massal HPP 10% (bulat ke atas Rp 500)', res.ok && S.post(ctx, 'rab.master', {}, tA).data.parameter.find(x => x.ID_Parameter === pUji.id).HPP === 135500, res.ok ? res.data.pesan : res.error.message);
cek('Master: kenaikan harga oleh Manajer Teknis ditolak', S.post(ctx, 'master.naikMassal', { kolom: 'Harga_Standar', persen: 10, ids: [pUji.id] }, tTek).error.code === 'FORBIDDEN');
const rp1 = S.post(ctx, 'master.regParam', { id: reg }, tTek).data;
res = S.post(ctx, 'master.simpanRegParam', { id: reg, rows: rp1.slice(1).concat([rp1[0]]).map((r, i) => Object.assign({}, r, { Baku_Mutu: i === 0 ? 'BM baru' : r.Baku_Mutu })) }, tTek);
const rp2 = S.post(ctx, 'master.regParam', { id: reg }, tTek).data;
cek('Master: parameter regulasi diurutkan ulang & baku mutu diubah', res.ok && rp2.length === rp1.length && rp2[0].ID_Parameter === rp1[1].ID_Parameter && rp2[0].Baku_Mutu === 'BM baru', res.ok ? rp2.length + '/' + rp1.length : res.error.message);
cek('Master: regulasi lain tidak tersentuh', v4.getSheetByName('M_Regulasi_Parameter').data.length - 1 === 1185);
res = S.post(ctx, 'pen.usulParam', { nama: 'Parameter Uji Usulan', satuan: 'mg/L', metode: 'APHA', alasan: 'diminta klien' }, tS);
cek('Usulan parameter dari sales → bisa langsung dipakai', res.ok && /^PAR-/.test(res.data.id), res.ok ? res.data.pesan : res.error.message);
const idUsul = res.data.id;
cek('Usulan tampil sebagai Usulan di master sales', S.post(ctx, 'rab.master', {}, tS).data.parameter.some(p => p.ID_Parameter === idUsul && p.Aktif === 'Usulan'));
const us = S.post(ctx, 'master.tabel', { tabel: 'Usulan_Parameter' }, tTek).data.rows[0];
res = S.post(ctx, 'master.verifikasi', { id: us.ID, status: 'Disetujui', catatan: 'OK', param: { Nama_Parameter: 'Parameter Uji Usulan', Satuan: 'mg/L', Metode_Analisis: 'APHA 1234', Pelaksana: 'Subkon', Lab_Subkon: 'Lab Uji Baru', Terakreditasi: 'N', HPP: 50000 } }, tTek);
cek('Manajer Teknis verifikasi usulan → aktif + HPP', res.ok && S.post(ctx, 'rab.master', {}, tA).data.parameter.find(p => p.ID_Parameter === idUsul).HPP === 50000, res.ok ? res.data.pesan : res.error.message);
let lap = S.post(ctx, 'rabLap.ringkas', { dari: '2026-01-01', sampai: '2026-12-31' }, tA);
cek('Laporan margin: angka ringkas & per sales', lap.ok && lap.data.kpi.jumlah >= 1 && lap.data.perSales.length >= 1 && lap.data.marginMin === 40, lap.ok ? JSON.stringify(lap.data.kpi) : lap.error.message);
cek('Laporan margin: kategori alasan approval tercatat', lap.ok && Object.keys(lap.data.alasan).length >= 1, JSON.stringify(lap.data.alasan));
cek('Laporan margin: parameter & regulasi terpopuler', lap.data.topParam.length > 0 && lap.data.topReg.length > 0);
cek('Laporan margin: sales tidak bisa membuka', S.post(ctx, 'rabLap.ringkas', {}, tS).error.code === 'FORBIDDEN');
lap = S.post(ctx, 'rabLap.ringkas', { dari: '2020-01-01', sampai: '2020-12-31' }, tA);
cek('Laporan margin: rentang kosong', lap.ok && lap.data.kpi.jumlah === 0);

console.log('5. Kirim → revisi → hak akses → hapus');
res = S.post(ctx, 'ql.kirim', { id: simpan.qlId }, tS);
cek('kirim ok tanpa ketik DPP & tanpa unggah (PDF otomatis)', res.ok && /otomatis/.test(res.data.pesan), res.ok ? res.data.pesan : res.error.message);
const qlKirim = S.post(ctx, 'ql.list', {}, tS).data.find(x => x.id === simpan.qlId);
const dppAkhir = S.post(ctx, 'pen.get', { id: simpan.id }, tS).data.calc.totals.DPP;
cek('QL Terkirim dengan PDF & DPP dari RAB', qlKirim.status === 'Terkirim' && /drive\.google\.com\/file/.test(qlKirim.linkPdf) && qlKirim.dpp === dppAkhir, qlKirim.status + ' ' + qlKirim.dpp);
res = S.post(ctx, 'pen.simpan', { quote: q2 }, tS);
cek('penawaran terkirim tidak bisa diubah langsung', !res.ok && /revisi/i.test(res.error.message));
res = S.post(ctx, 'ql.revisi', { id: simpan.qlId }, tS);
cek('revisi menyalin rincian RAB', res.ok && res.data.rabId, res.error && res.error.message);
const rev = S.post(ctx, 'pen.get', { id: res.data.rabId }, tS);
cek('revisi: nomor -R1, item ikut', rev.ok && /-R1$/.test(rev.data.quote.Nomor_QL) && rev.data.quote.sections[0].items.length === 2, rev.ok && rev.data.quote.Nomor_QL);
const lain = lamaU.find(u => String(u[4]).toUpperCase().trim() === 'SALES' && u[3] && u[2] !== salesU[2]);
if (lain) {
  const t2 = S.post(ctx, 'auth.login', { email: lain[2], password: String(lain[3]) }).data.token;
  res = S.post(ctx, 'pen.get', { id: simpan.id }, t2);
  cek('sales lain tidak bisa membuka penawaran ini', !res.ok && res.error.code === 'FORBIDDEN');
}
res = S.post(ctx, 'pen.simpan', { quote: Object.assign({}, quote, { Nama_Pelanggan: '' }) }, tS);
cek('validasi: nama wajib', !res.ok && res.error.fields && res.error.fields.Nama_Pelanggan);
const qlRev = S.post(ctx, 'ql.list', {}, tA).data.find(x => x.rabId === rev.data.quote.ID_Draft);
res = S.post(ctx, 'ql.hapus', { id: qlRev.id }, tA);
cek('hapus QL ikut menghapus rincian RAB', res.ok && !v4.getSheetByName('Penawaran').data.some(x => x[0] === rev.data.quote.ID_Draft));

console.log('\nStatistik Sheets: baca=' + S.statistik.baca + ' tulis=' + S.statistik.tulis);
console.log(gagal ? `\n${gagal} UJI GAGAL` : '\nSEMUA UJI LULUS');
process.exit(gagal ? 1 : 0);
