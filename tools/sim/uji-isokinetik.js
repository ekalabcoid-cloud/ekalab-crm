/* Uji mandiri (tanpa data asli): emisi isokinetik, parameter pendukung, dan batas bawah sales.
 * Pakai: node tools/sim/uji-isokinetik.js */
'use strict';
const S = require('./gas-sim'), path = require('path');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); if (!ok) gagal++; };
S.jalankanFungsi(ctx, 'setupAplikasi');
const P = (id, nama, sat, met, hpp, harga) => ({ ID_Parameter: id, Nama_Parameter: nama, Satuan: sat, Metode_Analisis: met || '', HPP: hpp === undefined ? '' : hpp, Harga_Standar: harga === undefined ? '' : harga, Aktif: 'Y' });
const RP = (reg, daftar) => daftar.map((x, i) => ({ ID_Regulasi: reg, ID_Parameter: x[0], Urutan: i + 1, Baku_Mutu: x[1] || '', Waktu_Pengukuran: '', Wajib: 'Y' }));
ctx.__seed = function () {
  ctx.setProp_('FOLDER_QL_ID', ctx.DriveApp.createFolder('QL').getId()); ctx.flushProp_();
  ctx.DB.insert('Users', [['Sari', 'SALES'], ['Sinta', 'SPV_SALES'], ['Mana', 'MANAGER_SALES'], ['Dira', 'DIREKTUR'], ['Teka', 'MANAGER_TEKNIS']].map(a => ({ Timestamp: ctx.sekarang_(), Nama: a[0], Email: a[0].toLowerCase() + '@uji.id', Password: 'rahasia123', Role: a[1], Cabang: 'Pusat' })));
  ctx.DB.insert('M_Matriks', [{ Kode_Matriks: 'UE', Nama_Matriks: 'Udara Emisi', Satuan_Default: 'Titik', Aktif: 'Y' }, { Kode_Matriks: 'UA', Nama_Matriks: 'Udara Ambien', Aktif: 'Y' }]);
  ctx.DB.insert('M_Parameter', [P('SO2', 'Sulfur Dioksida (SO2)', 'mg/Nm3', '', 60000, 150000), P('CO', 'Karbon Monoksida (CO)', 'mg/Nm3', '', 50000, 125000), P('O2', 'Oksigen (O2)', '%', '', 20000, 50000), P('TS', 'Suhu Cerobong (TS)', 'C'), P('VS', 'Kecepatan Linier/Velocity (VS)', 'm/s'),
    P('PM1', 'Total Partikulat', 'mg/Nm3', 'SNI 7117.17:2009', 280000, 700000), P('PM2', 'Partikel', 'mg/Nm3', 'SNI 7117.17:2009'), P('ISO1', 'Persen Isokinetik (%I)', '%', 'SNI 7117.17:2009', 1000000, 2500000), P('ISO2', 'Persen Isokinetik', '%', 'SNI 7117.17:2009'),
    P('TL', 'Jumlah Titik Lintas', '---'), P('MD', 'Bobot Molekul Gas Kering (Md)', 'g/g-mol'), P('BW', 'Kadar Uap Air (BWS)', '---'), P('TSP', 'Partikulat Debu (TSP)', 'µg/Nm3', 'SNI 7119-3:2017', 80000, 200000)]);
  ctx.DB.insert('M_Regulasi', [['BOILER', 'UE'], ['GENSET', 'UE'], ['MOBIL', 'UE'], ['AMBIEN', 'UA']].map(r => ({ ID_Regulasi: r[0], Nama_Sheet_LHU: r[0], Judul_Regulasi: 'Peraturan ' + r[0], Kode_Matriks: r[1], Aktif: 'Y' })));
  ctx.DB.insert('M_Regulasi_Parameter', RP('BOILER', [['SO2', '750'], ['CO', '---'], ['O2', '-'], ['PM1', '350'], ['ISO1'], ['TL'], ['MD'], ['BW'], ['TS'], ['VS', '---']])
    .concat(RP('GENSET', [['CO', '540'], ['PM2', '95'], ['O2'], ['TS']]), RP('MOBIL', [['CO', '4'], ['O2', '']]), RP('AMBIEN', [['TSP', '230']])));
  ctx.flush_();
};
S.jalankanFungsi(ctx, '__seed'); S.resetCache();
const jalan = f => { ctx.__f = f; return S.jalankanFungsi(ctx, '__f').hasil; };
const tok = {}, masuk = n => tok[n] || (tok[n] = S.post(ctx, 'auth.login', { email: n + '@uji.id', password: 'rahasia123' }).data.token);
const kirim = (n, aksi, p) => S.post(ctx, aksi, p, masuk(n));
const wajib = r => { if (!r.ok) throw new Error(JSON.stringify(r.error)); return r.data; };
const rel = reg => wajib(kirim('teka', 'master.regParam', { id: reg })).reduce((o, r) => (o[r.ID_Parameter] = r.Wajib, o), {});
const quote = (reg, ids, harga, tambah) => Object.assign({ Kategori_CRM: '01', Tipe_Penawaran: 'RAB', Nama_Pelanggan: 'PT Uji Iso', Termin: 'Pelunasan 100% setelah LHU', Status_PPN: 'Belum Termasuk PPN 11%', lokasi: [], ketentuan: [], variabel: { tanpa_biaya: true, hp_sales: '0812 3456 7890', periode_sampling: 'Semester I 2027' },
  sections: [{ kode: 'A', judul: 'Uji', items: [{ Tipe: 'Pengujian', Kode_Matriks: 'UE', ID_Regulasi: reg, params: ids.map(id => ({ id, dipilih: true })), Deskripsi: 'Udara Emisi', Qty: 1, Satuan_Qty: 'Titik', Frek: 1, Satuan_Frek: 'Kali', Harga_Satuan: harga }] }] }, tambah || {});
const SEMUA = ['SO2', 'CO', 'O2', 'PM1', 'ISO1', 'TL', 'MD', 'BW', 'TS', 'VS'], NON = SEMUA.filter(x => ['ISO1', 'TL', 'MD', 'BW'].indexOf(x) < 0);
const hitung = (n, q) => wajib(kirim(n, 'pen.hitung', { quote: q })), item = c => c.sections[0].items[0];
let r, c, it;

console.log('Tandai parameter pendukung');
r = wajib(kirim('teka', 'master.tandaiDukung', {}));
cek('pratinjau tidak mengubah data', r.n === 9 && rel('BOILER').TS === 'Y', r);
cek('sales tidak boleh menandai', !kirim('sari', 'master.tandaiDukung', { terapkan: true }).ok);
r = wajib(kirim('teka', 'master.tandaiDukung', { terapkan: true, pilih: { GENSET: ['O2', 'CO'] } }));
cek('pilih sebagian: hanya yang dicentang, yang berbaku mutu tetap ditolak', r.n === 1 && rel('GENSET').O2 === 'Pendukung' && rel('GENSET').CO === 'Y' && rel('GENSET').TS === 'Y' && rel('BOILER').TS === 'Y', r);
wajib(kirim('teka', 'master.tandaiDukung', { terapkan: true }));
let b = rel('BOILER'), g = rel('GENSET');
cek('boiler: O2, CO, suhu, kecepatan, titik lintas, bobot molekul, uap air = pendukung', ['O2', 'CO', 'TS', 'VS', 'TL', 'MD', 'BW'].every(k => b[k] === 'Pendukung'), b);
cek('boiler: SO2, partikulat, dan persen isokinetik tetap wajib', ['SO2', 'PM1', 'ISO1'].every(k => b[k] === 'Y'), b);
cek('genset: CO berbaku mutu tetap wajib, O2 pendukung', g.CO === 'Y' && g.O2 === 'Pendukung', g);
cek('emisi kendaraan dan udara ambien tidak ikut', Object.values(rel('MOBIL')).concat(Object.values(rel('AMBIEN'))).every(x => x === 'Y'));
cek('diulang: tidak ada yang tersisa', wajib(kirim('teka', 'master.tandaiDukung', { terapkan: true })).n === 0);
wajib(kirim('teka', 'master.simpanRegParam', { id: 'GENSET', rows: wajib(kirim('teka', 'master.regParam', { id: 'GENSET' })) }));
cek('simpan ulang regulasi mempertahankan tanda pendukung', rel('GENSET').O2 === 'Pendukung');

console.log('Hitungan');
c = hitung('sinta', quote('BOILER', SEMUA, 2650000)); it = item(c);
cek('isokinetik: SO2 + harga gabungan, pendukung dan partikulat Rp 0', it.Harga_Standar === 2650000 && it.HPP_Satuan === 1060000 && it.Mode_Iso === 'iso', it);
cek('isokinetik: tidak ada peringatan HPP kosong', !c.hppKosong.length, c.hppKosong);
c = hitung('sinta', quote('BOILER', NON, 850000)); it = item(c);
cek('tanpa isokinetik: SO2 + partikulat', it.Harga_Standar === 850000 && it.HPP_Satuan === 340000 && it.Mode_Iso === 'non' && !c.hppKosong.length, it);
it = item(hitung('sinta', quote('GENSET', ['CO', 'O2', 'TS'], 1)));
cek('genset: CO tetap berharga', it.Harga_Standar === 125000 && it.HPP_Satuan === 50000, it.Harga_Standar);
c = hitung('sinta', quote('GENSET', ['CO', 'PM2', 'O2', 'TS', 'ISO1', 'TL', 'MD', 'BW'], 1));
cek('regulasi tanpa %I: ditambah dari master, data khusus otomatis pendukung', item(c).Harga_Standar === 2625000 && !c.hppKosong.length, [item(c).Harga_Standar, c.hppKosong]);
it = item(hitung('sinta', Object.assign(quote('AMBIEN', ['TSP'], 1))));
cek('debu ambien tidak dianggap partikulat cerobong', it.Mode_Iso === '' && it.Harga_Standar === 200000, it.Mode_Iso);

console.log('Harga partikulat diisi satu kali');
r = wajib(kirim('dira', 'biaya.list', {})).param;
cek('satu baris isokinetik dan satu baris tanpa isokinetik', r.filter(x => x.grup === 'iso').length === 1 && r.filter(x => x.grup === 'partikulat').length === 1);
cek('pendukung ditandai tanpa harga', r.find(x => x.id === 'TS').dukung && !r.find(x => x.id === 'CO').dukung);
wajib(kirim('dira', 'biaya.simpan', { ubah: [{ tabel: 'param', id: r.find(x => x.grup === 'partikulat').id, harga: 800000, hpp: 300000 }, { tabel: 'param', id: r.find(x => x.grup === 'iso').id, harga: 2600000 }] }));
let h = jalan(() => ctx.DB.all('M_Parameter').reduce((o, x) => (o[x.ID_Parameter] = [Number(x.HPP), Number(x.Harga_Standar)], o), {}));
cek('tersalin ke semua ID partikulat dan isokinetik', h.PM1[1] === 800000 && h.PM2[1] === 800000 && h.PM2[0] === 300000 && h.ISO1[1] === 2600000 && h.ISO2[1] === 2600000 && h.TSP[1] === 200000, h);
wajib(kirim('dira', 'master.naikMassal', { kolom: 'Harga_Standar', persen: 10, ids: ['PM1', 'PM2'] }));
h = jalan(() => ['PM1', 'PM2'].map(k => Number(ctx.DB.get('M_Parameter', k).Harga_Standar)));
cek('kenaikan massal hanya sekali per grup', h[0] === 880000 && h[1] === 880000, h);
wajib(kirim('dira', 'master.simpan', { tabel: 'M_Parameter', rows: [{ ID_Parameter: 'PM2', Harga_Standar: 700000 }] }));
cek('ubah lewat Master Data juga tersalin', jalan(() => Number(ctx.DB.get('M_Parameter', 'PM1').Harga_Standar)) === 700000);
wajib(kirim('dira', 'master.simpan', { tabel: 'M_Parameter', rows: [{ ID_Parameter: 'ISO1', Harga_Standar: 100000 }] }));
cek('harga isokinetik lebih kecil dari partikulat: keduanya tetap dihitung', item(hitung('sinta', quote('BOILER', SEMUA, 1))).Harga_Standar === 950000);
wajib(kirim('dira', 'master.simpan', { tabel: 'M_Parameter', rows: [{ ID_Parameter: 'ISO1', Harga_Standar: 2500000 }] }));

console.log('Yang diterima sales');
const DILARANG = /margin|hpp|laba|penerimaan|batas_manajer|batas_direktur|batas_sales|tier_item|pengeluaran|fee/i;
const kunciTerlarang = (o, jalur) => o && typeof o === 'object' ? Object.keys(o).reduce((a, k) => a.concat(DILARANG.test(k) ? [jalur + '.' + k] : [], kunciTerlarang(o[k], jalur + '.' + k)), []) : [];
c = hitung('sari', quote('BOILER', SEMUA, 2000000)); it = item(c);
cek('tidak ada margin, HPP, atau batas pimpinan', !kunciTerlarang(c, 'c').length && !/margin/i.test(JSON.stringify(c)), kunciTerlarang(c, 'c'));
cek('satu batas: rekomendasi menjadi batas bawah sales', it.Harga_Batas_Bawah === 2650000 && it.Harga_Rekomendasi === 2650000 && it.Di_Bawah_Batas, it);
r = wajib(kirim('sari', 'rab.master', {}));
cek('master sales tanpa pengaturan margin', JSON.stringify(Object.keys(r.cfg).sort()) === '["BATAS_SALES","ISO","PPN_PERSEN"]' && r.parameter.every(p => !('HPP' in p)), r.cfg);
cek('SPV tetap menerima margin', hitung('sinta', quote('BOILER', SEMUA, 2000000)).totals.Margin > 0 && wajib(kirim('sinta', 'rab.master', {})).cfg.MARGIN_MIN === 40);

console.log('Batas bawah sales');
const tier = (n, harga, t) => hitung(n, quote('BOILER', SEMUA, harga, t)).totals.Tier;
cek('tepat di batas: tanpa approval', tier('sari', 2650000) === 0);
cek('di bawah batas sales, margin masih aman: SPV', tier('sari', 2600000) === 1);
cek('harga sama buatan SPV: tanpa approval', tier('sinta', 2600000) === 0);
cek('diskon global tidak bisa melewati batas', tier('sari', 2650000, { Diskon_Persen: 2 }) === 1 && tier('sari', 2800000, { Diskon_Persen: 2 }) === 0);
cek('margin sangat rendah tetap ke Direktur', tier('sari', 1200000) === 2);
r = wajib(kirim('sari', 'pen.simpan', { quote: quote('BOILER', SEMUA, 2600000) }));
cek('belum bisa dikirim sebelum disetujui', !kirim('sari', 'ql.kirim', { id: r.qlId }).ok);
cek('SPV menyetujui, lalu bisa dikirim', kirim('sari', 'pen.ajukan', { id: r.id, alasan: 'uji' }).ok && kirim('sinta', 'pen.putuskan', { id: r.id, setuju: true }).ok);
const ubah = p => { const q = wajib(kirim('sari', 'pen.get', { id: r.id })).quote; Object.assign(q, p.q || {}); Object.assign(q.sections[0].items[0], p.it || {}); return wajib(kirim('sari', 'pen.simpan', { quote: q })).approvalStatus; };
cek('simpan tanpa mengubah harga: persetujuan tetap', ubah({ q: { Perihal: 'Baru' } }) === 'Disetujui');
cek('tambah diskon setelah disetujui: persetujuan batal', ubah({ q: { Diskon_Persen: 1 } }) !== 'Disetujui');

console.log('Surat dan lingkup teknis');
const dok = ids => jalan(() => { const q = quote('BOILER', ids, 2650000), k = ctx.hitungPenawaran_(q, ctx.masterRab_(), ctx.cfgRab_()), st = ctx.dokSt_(false); return { surat: ctx.pdfSurat_(q, k, st, { kop: '', ttd: '' }), scope: ctx.dokPenawaran_('scope', q, k, st) }; });
const teks = s => { const zlib = require('zlib'); let o = '', m; const re = /stream\r?\n([\s\S]*?)\r?\nendstream/g; while ((m = re.exec(s))) { let t = m[1]; try { t = zlib.inflateSync(Buffer.from(t, 'latin1')).toString('latin1'); } catch (e) { } o += t; } return (o.match(/\((?:\\.|[^\\)])*\)/g) || []).map(x => x.slice(1, -1).replace(/\\(.)/g, '$1')).join(' ').replace(/\s+/g, ' '); };
let d = dok(SEMUA), t = teks(d.surat);
cek('surat isokinetik: pendukung tidak ditulis, keterangan ada', /Persen Isokinetik/.test(t) && /secara isokinetik/.test(t) && !/Titik Lintas|Suhu Cerobong|Oksigen/.test(t), t.slice(0, 900));
cek('lingkup teknis: lengkap dan bertanda pendukung', /ISOKINETIK/.test(d.scope) && /Titik Lintas/.test(d.scope) && (d.scope.match(/>Pendukung/g) || []).length === 7);
d = dok(NON); t = teks(d.surat);
cek('tanpa isokinetik: tertulis di surat dan lingkup', /tanpa isokinetik/.test(t) && !/Persen Isokinetik/.test(t) && /TANPA ISOKINETIK/.test(d.scope));

console.log('Hapus regulasi');
cek('sales tidak boleh menghapus', !kirim('sari', 'master.hapusRegulasi', { id: 'MOBIL' }).ok);
r = wajib(kirim('teka', 'master.hapusRegulasi', { id: 'BOILER' }));
cek('yang dipakai di penawaran tidak dihapus', r.dipakai === 1 && Object.keys(rel('BOILER')).length === 10, r);
r = wajib(kirim('teka', 'master.hapusRegulasi', { id: 'MOBIL' }));
cek('yang belum dipakai dihapus beserta daftar parameternya, regulasi lain utuh', !r.dipakai && !wajib(kirim('teka', 'master.tabel', { tabel: 'M_Regulasi' })).rows.some(x => x.ID_Regulasi === 'MOBIL') && !Object.keys(rel('MOBIL')).length && Object.keys(rel('GENSET')).length === 4 && !!jalan(() => ctx.DB.get('M_Parameter', 'CO')));

console.log(gagal ? '\nGAGAL: ' + gagal : '\nSemua lolos');
process.exit(gagal ? 1 : 0);
