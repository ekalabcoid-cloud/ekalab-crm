/* Uji mandiri (tanpa data asli): jenjang approval harga SPV, Manajer Sales, dan Direktur.
 * Pakai: node tools/sim/uji-approval.js */
'use strict';
const S = require('./gas-sim'), path = require('path');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); if (!ok) gagal++; };
S.jalankanFungsi(ctx, 'setupAplikasi');
ctx.__seed = function () {
  ctx.setProp_('FOLDER_QL_ID', ctx.DriveApp.createFolder('QL').getId()); ctx.flushProp_();
  ctx.DB.insert('Users', [['Super', 'SUPERADMIN'], ['Sari', 'SALES'], ['Sinta', 'SPV_SALES'], ['Sandi', 'SPV_SALES'], ['Kaca', 'KEPALA_CABANG'], ['Mana', 'MANAGER_SALES'], ['Dira', 'DIREKTUR']].map(a => ({ Timestamp: ctx.sekarang_(), Nama: a[0], Email: a[0].toLowerCase() + '@uji.id', Password: 'rahasia123', Role: a[1], Cabang: 'Pusat' })));
  ctx.DB.insert('M_Paket_Jasa', [{ ID_Paket: 'PJ1', Kategori_CRM: '01', Nama_Paket: 'Ber-HPP', Satuan: 'paket', HPP: 1e6, Harga_Standar: 2e6, Aktif: 'Y' }, { ID_Paket: 'PJ2', Kategori_CRM: '01', Nama_Paket: 'Tanpa HPP', Satuan: 'paket', HPP: '', Harga_Standar: 1e6, Aktif: 'Y' }]);
  ctx.flush_();
};
S.jalankanFungsi(ctx, '__seed'); S.resetCache();
const jalan = f => { ctx.__f = f; return S.jalankanFungsi(ctx, '__f').hasil; };
const tok = {}, masuk = n => tok[n] || (tok[n] = S.post(ctx, 'auth.login', { email: n + '@uji.id', password: 'rahasia123' }).data.token);
const kirim = (n, aksi, p) => S.post(ctx, aksi, p, masuk(n));
const quote = (harga, id, paket) => ({ ID_Draft: id, Kategori_CRM: '01', Tipe_Penawaran: 'RAB', Nama_Pelanggan: 'PT Klien Uji', Termin: 'Pelunasan 100% setelah LHU', Status_PPN: 'Belum Termasuk PPN 11%', lokasi: [], ketentuan: [], variabel: { tanpa_biaya: true, hp_sales: '0812 3456 7890', periode_sampling: 'Semester I 2027' },
  sections: [{ kode: 'A', judul: 'Jasa', items: [{ Tipe: 'Paket', ID_Paket: paket || 'PJ1', Deskripsi: 'Uji', Qty: 1, Satuan_Qty: 'paket', Frek: 1, Harga_Satuan: harga }] }] });
const hargaUntuk = m => Math.ceil(1e6 / 0.98 / (1 - m / 100) / 1000) * 1000;     // PPh 2%
const draft = (n, harga, paket) => { const r = kirim(n, 'pen.simpan', { quote: Object.assign(quote(harga, undefined, paket), { Nama_Pelanggan: 'PT Klien ' + n }) }); if (!r.ok) throw new Error(JSON.stringify(r.error)); return r.data; };
const tierDari = id => jalan(() => Number(ctx.DB.get('Penawaran', id).Approval_Tier_Perlu));
let r;

console.log('Tingkat dari margin');
cek('sales: margin 45% tetapi di bawah harga rekomendasi (batas bawah sales) → SPV', tierDari(draft('sari', hargaUntuk(45)).id) === 1 && tierDari(draft('sari', 2e6).id) === 0);
[[40, 1], [39.5, 1], [35, 1], [34.5, 1.5], [31, 1.5], [30.5, 2], [10, 2]].forEach(x => { const d = draft('sari', hargaUntuk(x[0])); cek('margin ' + x[0] + '% → tingkat ' + x[1], tierDari(d.id) === x[1], tierDari(d.id)); });
cek('potongan item tanpa HPP tetap: 10% SPV, di atasnya Direktur', tierDari(draft('sari', 9e5, 'PJ2').id) === 1 && tierDari(draft('sari', 8e5, 'PJ2').id) === 2);

console.log('Siapa yang boleh memutuskan');
const ajukan = (n, m) => { const d = draft(n, hargaUntuk(m)), a = kirim(n, 'pen.ajukan', { id: d.id, alasan: 'uji' }); return Object.assign(d, { pesan: a.ok ? a.data.pesan : a.error.message }); };
const putus = (n, d) => kirim(n, 'pen.putuskan', { id: d.id, setuju: true });
let d = ajukan('sari', 37); cek('37% diajukan ke SPV dan disetujui SPV', /ke SPV/.test(d.pesan) && putus('sinta', d).ok, d.pesan);
d = ajukan('sari', 37); cek('37% juga bisa disetujui Manajer Sales', putus('mana', d).ok);
d = ajukan('sari', 33); cek('33% diajukan ke Manajer Sales', /ke Manajer Sales/.test(d.pesan), d.pesan);
r = putus('sinta', d); cek('33% ditolak untuk SPV dan Kepala Cabang', !r.ok && /Manajer Sales/.test(r.error.message) && !putus('kaca', d).ok, r);
r = kirim('sari', 'ql.kirim', { id: d.qlId }); cek('33% belum bisa dikirim', !r.ok && /approval Manajer Sales/.test(r.error.message), r.error);
cek('33% disetujui Manajer Sales, lalu bisa dikirim', putus('mana', d).ok && kirim('sari', 'ql.kirim', { id: d.qlId }).ok);
d = ajukan('sari', 33); cek('33% juga bisa disetujui Direktur', putus('dira', d).ok);
d = ajukan('sari', 28); cek('28% ditolak untuk Manajer Sales, disetujui Direktur', !putus('mana', d).ok && putus('dira', d).ok);
d = ajukan('sinta', 37); cek('37% buatan SPV diajukan ke Manajer Sales', /ke Manajer Sales/.test(d.pesan) && tierDari(d.id) === 1.5, d.pesan);
cek('37% buatan SPV ditolak untuk SPV lain dan Kepala Cabang, disetujui Manajer Sales', !putus('sandi', d).ok && !putus('kaca', d).ok && putus('mana', d).ok);
r = kirim('sinta', 'pen.hitung', { quote: Object.assign(quote(hargaUntuk(37)), { Level_Pembuat: 0 }) }); cek('tingkat pembuat ditentukan server, bukan kiriman peramban', r.ok && r.data.totals.Tier === 1.5, r.error);
d = draft('sinta', hargaUntuk(45)); cek('45% buatan SPV tetap tanpa approval', tierDari(d.id) === 0 && kirim('sinta', 'ql.kirim', { id: d.qlId }).ok);
d = ajukan('sinta', 28); cek('28% buatan SPV tetap ke Direktur', !putus('mana', d).ok && putus('dira', d).ok);
d = ajukan('sinta', 37); jalan(() => { const a = ctx.DB.all('Approval').filter(x => x.ID_Draft === d.id)[0]; ctx.DB.update('Approval', a.ID_Approval, { Tingkat: 1 }); ctx.flush_(); });
cek('ajuan lama buatan SPV juga ikut aturan baru', !putus('sandi', d).ok && putus('mana', d).ok);
d = ajukan('mana', 33); cek('Manajer Sales tidak bisa menyetujui penawarannya sendiri', !putus('mana', d).ok && putus('dira', d).ok);
d = ajukan('sari', 33); putus('mana', d); r = kirim('sari', 'pen.simpan', { quote: Object.assign(quote(hargaUntuk(28), d.id), { Nama_Pelanggan: 'PT Klien sari' }) });
cek('harga turun ke tingkat Direktur membatalkan persetujuan', r.ok && jalan(() => ctx.DB.get('Penawaran', d.id).Approval_Status) !== 'Disetujui', r.error);
d = ajukan('sari', 37); jalan(() => { const a = ctx.DB.all('Approval').filter(x => x.ID_Draft === d.id)[0]; ctx.DB.update('Approval', a.ID_Approval, { Tingkat: 2 }); ctx.flush_(); });
cek('ajuan lama untuk Direktur (tingkat 2) tetap hanya Direktur', !putus('mana', d).ok && putus('dira', d).ok);

console.log('Pengaturan batas');
const atur = o => kirim('super', 'admin.pengaturanSimpan', { items: Object.keys(o).map(k => ({ key: k, value: o[k] })) });
console.log('Pernyataan biaya tambahan dari sales');
const bBiaya = (n, v, rows, id, m) => { const k = Object.assign(quote(hargaUntuk(m || 60), id), { Nama_Pelanggan: 'PT Klien ' + n, variabel: Object.assign({ hp_sales: '0812 3456 7890', periode_sampling: 'Semester I 2027' }, v) }); if (rows) k.biayaInternal = rows; const a = kirim(n, 'pen.simpan', { quote: k }); return a.ok ? a.data : a; };
const kirimQL = (n, d) => kirim(n, 'ql.kirim', { id: d.qlId }), variabel = d => jalan(() => ctx.json_aman_(ctx.DB.get('Penawaran', d.id).Variabel_Json, {}));
d = bBiaya('sari', {}); r = kirimQL('sari', d); cek('belum diisi dan belum dicentang: tidak bisa dikirim', !r.ok && /Tidak ada biaya tambahan/.test(r.error.message), r);
d = bBiaya('sari', { tanpa_biaya: true }, [], d.id); cek('centang dicatat dengan nama dan tanggal dari server', /^sari, \d\d\/\d\d\/\d{4}$/i.test(variabel(d).tanpa_biaya), variabel(d));
cek('setelah dicentang bisa dikirim', kirimQL('sari', d).ok);
r = kirim('sari', 'ql.revisi', { id: d.qlId }); cek('revisi harus dinyatakan ulang', r.ok && !kirim('sari', 'ql.kirim', { id: r.data.id }).ok, r.error);
d = bBiaya('sari', { tanpa_biaya: true }, [{ Uraian: 'Sewa genset', Vol: 1, Qty: 1, Harga_Satuan: 1000 }]); cek('mengisi biaya menggugurkan centang, dan bisa dikirim', !variabel(d).tanpa_biaya && kirimQL('sari', d).ok);
d = bBiaya('sari', {}, [{ Uraian: 'Sewa genset', Vol: 1, Qty: 1, Harga_Satuan: 0 }]); r = kirimQL('sari', d); cek('biaya tanpa harga ditahan', !r.ok && /Sewa genset/.test(r.error.message), r);
d = bBiaya('sari', {}, undefined, undefined, 37); r = kirim('sari', 'pen.ajukan', { id: d.id, alasan: 'uji' }); cek('pengajuan approval juga ditahan', !r.ok && /Tidak ada biaya tambahan/.test(r.error.message), r);
console.log('Nomor HP dan periode sampling');
const TB = { tanpa_biaya: true }, isi = o => bBiaya('sari', Object.assign({}, TB, o)), tahan = (o, pola) => { const x = kirimQL('sari', isi(o)); return !x.ok && pola.test(x.error.message); };
cek('draft tanpa HP dan periode tetap bisa disimpan', !!isi({ hp_sales: '', periode_sampling: '' }).id);
cek('tanpa HP dan periode tidak bisa dikirim', tahan({ hp_sales: '', periode_sampling: '' }, /nomor HP .* dan periode sampling/));
cek('periode berisi spasi atau strip saja ditahan', tahan({ periode_sampling: ' - ' }, /isi dulu periode sampling/));
cek('nomor HP asal isi ditahan', tahan({ hp_sales: '-' }, /nomor HP/) && tahan({ hp_sales: '12345' }, /nomor HP/));
cek('bentuk nomor HP yang lazim diterima', ['081234567890', '+62 812-3456-7890', '0812 3456 7890 / 0813 1111 2222'].every(h => kirimQL('sari', isi({ hp_sales: h })).ok));
d = bBiaya('mana', { periode_sampling: '' }); cek('berlaku juga untuk pimpinan', !kirimQL('mana', d).ok);
d = bBiaya('sari', Object.assign({ hp_sales: '' }, TB), undefined, undefined, 37); r = kirim('sari', 'pen.ajukan', { id: d.id, alasan: 'uji' }); cek('pengajuan approval juga ditahan', !r.ok && /nomor HP/.test(r.error.message), r);
d = bBiaya('sinta', {}); cek('SPV tidak wajib menyatakan', kirimQL('sinta', d).ok);

r = atur({ MARGIN_DIREKTUR: '36' }); cek('batas Direktur di atas batas Manajer Sales ditolak', !r.ok && !!r.error.fields.MARGIN_DIREKTUR, r);
cek('bukan angka ditolak', !atur({ MARGIN_MIN: 'empat puluh' }).ok);
r = atur({ MARGIN_DIREKTUR: '32,5' }); S.resetCache(); cek('koma diterima dan langsung berlaku', r.ok && tierDari(draft('sari', hargaUntuk(32)).id) === 2 && tierDari(draft('sari', hargaUntuk(33)).id) === 1.5, r.error);
jalan(() => { ctx.DB.update('Pengaturan', 'MARGIN_DIREKTUR', { Setting_Value: '' }); ctx.flush_(); }); S.resetCache();
cek('batas yang belum diisi memakai 31', jalan(() => ctx.cfgRab_().MARGIN_DIREKTUR) === 31);
cek('server lama tanpa batas Manajer Sales: aturan lama', ctx.batasMargin_(2, { MARGIN_MIN: 40, MARGIN_TIER2: 35 }) === 35);

console.log(gagal ? '✗ ' + gagal + ' gagal' : '✓ semua lulus'); process.exit(gagal ? 1 : 0);
