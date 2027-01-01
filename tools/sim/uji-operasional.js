/* Uji mandiri (tarif contoh, bukan tarif asli): biaya operasional per provinsi, tiket pesawat, dan mob-demob.
 * Pakai: node tools/sim/uji-operasional.js */
'use strict';
const S = require('./gas-sim'), path = require('path');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); if (!ok) gagal++; };
S.jalankanFungsi(ctx, 'setupAplikasi');
ctx.__seed = function () {
  ctx.DB.insert('Users', [['Super', 'SUPERADMIN'], ['Sari', 'SALES'], ['Tek', 'MANAGER_TEKNIS']].map(a => ({ Timestamp: ctx.sekarang_(), Nama: a[0], Email: a[0].toLowerCase() + '@uji.id', Password: 'rahasia123', Role: a[1], Cabang: 'Pusat' })));
  ctx.flush_();
  ['M_Tarif_Daerah', 'M_Aturan_Ops', 'M_Tarif_Kargo'].forEach(t => ctx.ss_().deleteSheet(ctx.ss_().getSheetByName(t)));   // database yang sudah berjalan belum punya tab ini
};
let s0 = S.jalankanFungsi(ctx, '__seed'); if (s0 && s0.galat) console.log(s0); S.resetCache();
const tok = {}, masuk = n => tok[n] || (tok[n] = S.post(ctx, 'auth.login', { email: n + '@uji.id', password: 'rahasia123' }).data.token);
const kirim = (n, aksi, p) => S.post(ctx, aksi, p, masuk(n));
const quote = (items, id) => ({ ID_Draft: id, Kategori_CRM: '01', Tipe_Penawaran: 'RAB', Nama_Pelanggan: 'PT Klien Uji', Termin: '100% Setelah Selesai', Status_PPN: 'Belum Termasuk PPN 11%', lokasi: [], ketentuan: [], variabel: {}, sections: [{ kode: 'A', judul: 'Jasa', items }] });
const item = (Ops, x) => Object.assign({ Tipe: 'Operasional', Deskripsi: 'Uji ' + Ops.jenis, Qty: 1, Satuan_Qty: 'Paket', Frek: 1, Satuan_Frek: 'Kali', Harga_Satuan: 9e6, Ops }, x);
const hitung = (ops, x, n) => { const r = kirim(n || 'super', 'pen.hitung', { quote: quote([item(ops, x)]) }); if (!r.ok) console.log(r.error); return r.data; };
let r;

r = kirim('sari', 'rab.master', {}); cek('sebelum tab dibuat: form penawaran tetap terbuka', r.ok && r.data.tarif.length === 0, r.error);
r = kirim('tek', 'master.tabel', { tabel: 'M_Tarif_Daerah' }); cek('tab Tarif Operasional kosong bisa dibuka dan diisi Manajer Teknis', r.ok && r.data.tambah && r.data.rows.length === 0 && r.data.kolom.includes('Kargo_Per_Kg'), r.error || r.data);
const A = { Kode: 'Aa', Provinsi: 'Contoh Satu', Makan_Teknisi: 10000, Makan_SPV: 11000, Makan_Manajer: 12000, Makan_Eksternal: 10000, Inap_Teknisi: 100000, Inap_SPV: 110000, Inap_Manajer: 120000, Inap_Eksternal: 100000, Sewa_Mobil: 200000,
  Perdiem_Internal_24: 50000, Perdiem_Internal_Sesaat: 30000, Perdiem_Eksternal_24: 70000, Perdiem_Eksternal_Sesaat: 40000, Tiket_PP: 1000000, Kargo_Per_Kg: 5000 };
r = kirim('tek', 'master.simpan', { tabel: 'M_Tarif_Daerah', rows: [A, { Kode: 'Bb', Provinsi: 'Contoh Dua', Makan_Teknisi: 10000 }] }); cek('tarif tersimpan, tab dibuat otomatis', r.ok && r.data.baru === 2, r);
r = kirim('tek', 'master.simpan', { tabel: 'M_Aturan_Ops', rows: [['MAKAN_MAKS', 3], ['PERDIEM_RCA', 90000], ['TAMBAH_ISO', 5000], ['MOTOR_KM', 100], ['MOTOR_MIN', 3000], ['MOTOR_MAKS', 12000], ['CADANGAN', 10], ['ASURANSI', 0.5]].map(a => ({ Kode: a[0], Nama: a[0], Nilai: a[1] })) }); cek('aturan tersimpan', r.ok, r);
r = kirim('tek', 'master.simpan', { tabel: 'M_Tarif_Kargo', rows: [{ Kode: 'Aa-01', Kode_Provinsi: 'Aa', Provinsi: 'Contoh Satu', Tujuan: 'Kota Uji', Kabupaten: 'Kab. Uji', Darat_Per_Kg: 6000, Darat_Min_Kg: 50, Darat_Hari: '1-2', Udara_Per_Kg: 20000, Udara_Min_Kg: 10, Udara_Hari: '1-2' }, { Kode: 'Bb-01', Kode_Provinsi: 'Bb', Tujuan: 'Kota Lain', Darat_Per_Kg: 9000 }] }); cek('tarif kargo per kota tersimpan', r.ok && r.data.baru === 2, r);
S.resetCache();
cek('sales tidak bisa membuka tab tarif', !kirim('sari', 'master.tabel', { tabel: 'M_Tarif_Daerah' }).ok);
r = kirim('sari', 'rab.master', {}).data; cek('sales hanya menerima nama provinsi', JSON.stringify(r.tarif[0]) === JSON.stringify({ Kode: 'Aa', Provinsi: 'Contoh Satu', adaTiket: true, adaKargo: true }) && r.aturanOps === undefined, r.tarif[0]);
cek('sales melihat kota, berat minimal, dan lama kirim, tanpa ongkosnya', r.kargo[0].Tujuan === 'Kota Uji' && r.kargo[0].Darat_Min === 50 && r.kargo[0].Darat_Hari === '1-2' && r.kargo[0].adaUdara && r.kargo[0].Darat === undefined && r.kargo[0].Udara === undefined, r.kargo[0]);

const tim = { jenis: 'lap', kode: 'Aa', kegiatan: 'biasa', durasi: '24', tek: 2, hari: 3, standby: 1, makan: 5, malam: 3, kend: 'mobil', nKend: 1, hariKend: 4, sekamar: 1, bbm: 50000 };
const O = d => d.totals.Operasional;
// perdiem 2x3x50rb + makan 2x(3x3+3)x10rb + inap 2x3x100rb + mobil 4x200rb + bbm
cek('tim biasa: perdiem, makan maks 3x, standby hanya makan, inap, mobil, BBM', O(hitung(tim)) === 300000 + 240000 + 600000 + 800000 + 50000, O(hitung(tim)));
cek('RAB memuat rinciannya', hitung(tim).rab.operasional.length === 5);
r = hitung({ jenis: 'lap', kode: 'Aa', kegiatan: 'biasa', durasi: 'sesaat', tek: 1, hari: 1, makan: 1, kend: 'tidak', bbm: 20000 }, { Frek: 12 });
cek('kontrak 12 kali: 1 orang x 12 kali, bukan 12 orang', O(r) === 12 * (30000 + 10000 + 20000) && r.rab.operasional.length === 3 && r.rab.operasional.every(b => b.Vol === 1 && b.Qty === 12 && b.Stn2 === 'Kali'), r.rab.operasional);
r = hitung(tim, { Qty: 2, Frek: 12 }); const pd = r.rab.operasional[0], mk = r.rab.operasional[1];
cek('tim beberapa hari x 12 kali: orang tetap, hari dikalikan, jumlah cocok', pd.Vol === 4 && pd.Qty === 36 && pd.Stn2 === 'Hari' && pd.Uraian.includes('(3 Hari × 12 Kali)') && mk.Qty === 144 && r.rab.operasional.every(b => b.Vol * b.Qty * b.Harga_Satuan === b.Jumlah) && r.rab.operasional.reduce((s, b) => s + b.Jumlah, 0) === O(r), r.rab.operasional);
const dasar = Object.assign({}, tim, { standby: 0, malam: 0, kend: 'tidak', bbm: 0, makan: 0 });
cek('isokinetik menambah perdiem', O(hitung(Object.assign({}, dasar, { kegiatan: 'iso', tek: 3 }))) === 3 * 3 * 55000);
cek('RCA/CGA perdiem tetap', O(hitung(Object.assign({}, dasar, { kegiatan: 'rca', eks: 1 }))) === 3 * 3 * 90000);
cek('sesaat, tim eksternal', O(hitung(Object.assign({}, dasar, { durasi: 'sesaat', tek: 0, eks: 2 }))) === 2 * 3 * 40000);
cek('dua orang sekamar', O(hitung(Object.assign({}, dasar, { tek: 3, hari: 0, malam: 2, sekamar: 2 }))) === 2 * 2 * 100000);
const motor = km => O(hitung(Object.assign({}, dasar, { hari: 0, kend: 'motor', nKend: 1, hariKend: 1, km })));
cek('motor: minimal, sesuai jarak, maksimal', motor(10) === 3000 && motor(50) === 5000 && motor(500) === 12000, [motor(10), motor(50), motor(500)]);
cek('tiket: harga yang diisi + cadangan, per orang', O(hitung({ jenis: 'tiket', kode: 'Aa', harga: 2000000 }, { Qty: 2 })) === 4400000);
cek('tiket: kosong memakai tabel', O(hitung({ jenis: 'tiket', kode: 'Aa' }, { Qty: 2 })) === 2200000);
cek('mob-demob per kg dua arah', O(hitung({ jenis: 'mob', kode: 'Aa', cara: 'kg', kg: 100 })) === 1100000);
cek('mob-demob borongan', O(hitung({ jenis: 'mob', kode: 'Aa', cara: 'borong', nilai: 3000000 })) === 3300000);
const mob = x => O(hitung(Object.assign({ jenis: 'mob', kode: 'Aa', cara: 'kg', kota: 'Aa-01', kg: 100 }, x)));
cek('kota: ongkos darat', mob({}) === 100 * 2 * 6600, mob({}));
cek('kota: berat minimal ditagih', mob({ kg: 20 }) === 50 * 2 * 6600, mob({ kg: 20 }));
cek('kota: ongkos udara', mob({ lewat: 'udara' }) === 100 * 2 * 22000);
cek('ongkos yang diisi didahulukan', mob({ harga: 1000 }) === 100 * 2 * 1100);
cek('pickup, packing, dan asuransi dua arah ditambahkan', mob({ pickup: 300000, packing: 50000, nilaiAlat: 10000000 }) === 1320000 + 300000 + 50000 + 100000, mob({ pickup: 300000, packing: 50000, nilaiAlat: 10000000 }));
cek('pickup juga berlaku untuk borongan', O(hitung({ jenis: 'mob', kode: 'Aa', cara: 'borong', nilai: 1000000, pickup: 200000 })) === 1300000);
cek('kota milik provinsi lain tidak dipakai', mob({ kota: 'Bb-01' }) === 1100000);
r = hitung({ jenis: 'mob', kode: 'Aa', cara: 'kg', kg: 10, lewat: 'udara' }); cek('udara tanpa kota: diberi peringatan', r.warnings.some(w => w.includes('ongkos kirim')), r.warnings);
r = hitung({ jenis: 'tiket', kode: 'Bb' }); cek('tarif belum ada: ada peringatan, bukan diam-diam margin tinggi', r.warnings.some(w => w.includes('harga tiket')), r.warnings);
r = kirim('super', 'pen.hitung', { quote: quote([{ Tipe: 'Operasional', Deskripsi: 'Tiket manual', Qty: 1, Frek: 1, Harga_Satuan: 1e6 }]) }).data; cek('operasional biasa tanpa HPP juga diberi peringatan', r.warnings.some(w => w.includes('Tiket manual')), r.warnings);

r = hitung(tim, {}, 'sari'); const it = r.sections[0].items[0];
cek('sales mendapat harga rekomendasi tanpa HPP', it.Harga_Rekomendasi > 1990000 && it.HPP_Satuan === undefined && !(r.rab.operasional || []).length && r.totals.Operasional === undefined, it);
cek('sales tidak bisa menitipkan HPP sendiri', hitung(tim, { HPP_Manual: 1 }, 'sari').sections[0].items[0].Harga_Rekomendasi === it.Harga_Rekomendasi);
const biaya = (n, x, id, rows) => { const k = quote([item(tim, x)], id); if (rows) k.biayaInternal = rows; return kirim(n, 'pen.simpan', { quote: k }); };
const GENSET = { Uraian: 'Sewa genset', Vol: 1, Stn: 'Unit', Qty: 2, Stn2: 'Hari', Harga_Satuan: 500000 }, simpanan = id => { ctx.__id = id; return S.jalankanFungsi(ctx, '__baca').hasil; };
ctx.__baca = () => { const h = ctx.DB.get('Penawaran', ctx.__id), v = h.Biaya_Internal_Json; return { rows: typeof v === 'string' ? JSON.parse(v) : v, hpp: h.Total_HPP }; };
r = biaya('sari', {}, undefined, [GENSET, { Uraian: 'BBM genset', Vol: -5, Qty: 1, Harga_Satuan: -90000 }]); cek('sales menyimpan biaya tambahan', r.ok, r.error); const idB = r.data.id;
cek('biaya sales masuk RAB, angka negatif dijadikan nol', simpanan(idB).hpp === O(hitung(tim)) + 1000000 && simpanan(idB).rows.length === 2 && simpanan(idB).rows.every(b => b.Sales && b.Harga_Satuan >= 0), simpanan(idB));
r = kirim('super', 'pen.get', { id: idB }).data; cek('pimpinan melihat rinciannya di RAB', r.calc.rab.operasional.some(b => b.Uraian === 'Sewa genset' && b.Jumlah === 1000000));
r = biaya('super', {}, idB, r.quote.biayaInternal.concat([{ Uraian: 'Rahasia kantor', Vol: 1, Qty: 1, Harga_Satuan: 70000 }])); cek('pimpinan menambah baris sendiri', r.ok, r.error);
r = kirim('sari', 'pen.get', { id: idB }).data; cek('sales hanya melihat barisnya sendiri, tanpa HPP dan margin', r.quote.biayaInternal.length === 2 && r.quote.lain === undefined && r.calc.totals.Margin === undefined && !r.calc.rab.operasional.length, r.quote.biayaInternal);
biaya('sari', {}, idB, [GENSET]); cek('sales menyimpan lagi: baris pimpinan tetap ada', simpanan(idB).rows.map(b => b.Uraian).join() === 'Rahasia kantor,Sewa genset', simpanan(idB).rows);
biaya('sari', {}, idB); cek('tampilan lama tanpa kiriman biaya: yang tersimpan utuh', simpanan(idB).rows.length === 2);
r = biaya('sari', {}, idB, [Object.assign({}, GENSET, { Harga_Satuan: 4000000 })]); cek('biaya besar membuat penawaran perlu approval', r.ok && r.data.calc.totals.Tier > 0, r.data && r.data.calc.totals);
cek('biaya tanpa uraian ditolak', !biaya('sari', {}, idB, [{ Uraian: '', Vol: 1, Qty: 1, Harga_Satuan: 5000, Sales: 1 }]).ok);

r = kirim('sari', 'pen.simpan', { quote: quote([item(Object.assign({ titipan: 'x', }, tim, { tek: -2, spv: 2 }))]) }); cek('tersimpan', r.ok, r.error);
const q = kirim('sari', 'pen.get', { id: r.data.id }).data.quote.sections[0].items[0]; cek('dibuka lagi: isian utuh, angka negatif dan titipan dibuang', q.Ops && q.Ops.spv === 2 && q.Ops.tek === 0 && q.Ops.titipan === undefined && q.Ops.kode === 'Aa', q.Ops);
cek('RAB tersimpan lengkap di server', kirim('super', 'pen.get', { id: r.data.id }).data.calc.totals.Operasional === 300000 + 264000 + 660000 + 800000 + 50000);

console.log(gagal ? '\n✗ ' + gagal + ' gagal' : '\n✓ semua lulus');
process.exit(gagal ? 1 : 0);
