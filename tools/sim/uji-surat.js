/* Uji mandiri (tanpa data asli): nomor QL setahun, surat penawaran PDF, kop surat, dan tanda tangan.
 * Pakai: node tools/sim/uji-surat.js */
'use strict';
const S = require('./gas-sim'), path = require('path'), fs = require('fs');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); if (!ok) gagal++; };
S.jalankanFungsi(ctx, 'setupAplikasi');
ctx.__seed = function () {
  ctx.setProp_('FOLDER_QL_ID', ctx.DriveApp.createFolder('QL').getId()); ctx.flushProp_();
  ctx.DB.insert('Users', [['Super', 'SUPERADMIN'], ['Sari', 'SALES'], ['Budi', 'SALES']].map(a => ({ Timestamp: ctx.sekarang_(), Nama: a[0], Email: a[0].toLowerCase() + '@uji.id', Password: 'rahasia123', Role: a[1], Cabang: 'Pusat' })));
  ctx.DB.insert('M_Paket_Jasa', [{ ID_Paket: 'PJ1', Kategori_CRM: '01', Nama_Paket: 'Paket Uji', Satuan: 'paket', HPP: 1e6, Harga_Standar: 5e6, Aktif: 'Y' }]);
  ctx.DB.insert('Quotations', ['QL.01.PST.0007.II.2027', 'QL.01.DPK.0012.I.2027', 'QL.01.PST.0099.XII.2026', 'QL.01.PST.0050.III.2027-R1'].map((n, i) => ({ QL_ID: 'Q' + i, Nomor_QL: n, Status_QL: 'Won' })));
  ctx.flush_();
};
S.jalankanFungsi(ctx, '__seed'); S.resetCache();
const jalan = f => { ctx.__f = f; return S.jalankanFungsi(ctx, '__f').hasil; };
const tok = {}, masuk = n => tok[n] || (tok[n] = S.post(ctx, 'auth.login', { email: n + '@uji.id', password: 'rahasia123' }).data.token);
const kirim = (n, aksi, p) => S.post(ctx, aksi, p, masuk(n));
let r;

console.log('Nomor QL');
cek('urutan berlanjut walau ganti bulan', jalan(() => ctx.nomorQLBaru_('01', 'PST', new Date(2027, 2, 5))) === 'QL.01.PST.0013.III.2027');
cek('tahun baru mulai dari 0001', jalan(() => ctx.nomorQLBaru_('01', 'PST', new Date(2028, 0, 3))) === 'QL.01.PST.0001.I.2028');

console.log('Kop surat dan tanda tangan');
const jpeg = (l, t, tanda) => Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xC0, 0, 17, 8, t >> 8, t & 255, l >> 8, l & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]), Buffer.from(tanda), Buffer.from([0xFF, 0xD9])]).toString('base64');
const unggah = (n, jenis, data) => kirim(n, 'admin.dokGambarSimpan', { jenis, data });
cek('sales tidak bisa mengganti kop atau melihat gambar tanda tangan', !unggah('sari', 'KOP', jpeg(10, 10, 'x')).ok && !kirim('sari', 'admin.dokGambar', {}).ok);
cek('bukan gambar JPEG ditolak', !unggah('super', 'TTD', Buffer.from('halo').toString('base64')).ok);

const ket = ['Berlaku {masa_berlaku} hari.', 'Termin pembayaran: {termin}', 'Transfer ke Rekening:\n{rekening}', 'Hubungi:\nEmail: a@uji.idTelepon: (021) 555 (Kantor)\nMobile: {hp_sales} ({nama_sales})'];
const quote = id => ({ ID_Draft: id, Kategori_CRM: '01', Tipe_Penawaran: 'RAB', Nama_Pelanggan: 'PT Klien (Uji) SO₂', Termin: 'DP 30% di awal; Pelunasan 70% setelah LHU', Status_PPN: 'Belum Termasuk PPN 11%', lokasi: [], ketentuan: ket, variabel: { tanpa_biaya: true, hp_sales: '0812 3456 7890', periode_sampling: 'Semester I 2027' },
  sections: [{ kode: 'A', judul: 'Jasa', items: [{ Tipe: 'Paket', ID_Paket: 'PJ1', Deskripsi: 'Paket Uji', Qty: 1, Satuan_Qty: 'paket', Frek: 1, Harga_Satuan: 5e6 }] }] });
r = kirim('sari', 'pen.simpan', { quote: quote() }); const d = r.data; cek('draft dibuat', r.ok, r.error);
const surat = n => { const x = kirim(n || 'sari', 'pen.surat', { id: d.id }); return x.ok ? Object.assign(x.data, { isi: Buffer.from(x.data.data, 'base64').toString('latin1') }) : x; };
let s = surat(); cek('tanpa kop dan tanda tangan surat tetap terbentuk', s.isi && s.isi.startsWith('%PDF-1.4') && s.isi.endsWith('%%EOF') && s.isi.indexOf('DCTDecode') < 0, s);
r = unggah('super', 'KOP', jpeg(1240, 1754, 'GAMBARKOP')); cek('kop tersimpan', r.ok, r.error);
r = unggah('super', 'TTD', jpeg(600, 280, 'GAMBARTTD')); cek('tanda tangan tersimpan', r.ok, r.error);
S.resetCache();
s = surat(); cek('draft: ada kop, tanpa tanda tangan, ada catatan', s.isi.indexOf('GAMBARKOP') > -1 && s.isi.indexOf('GAMBARTTD') < 0 && s.isi.indexOf('Tanda tangan tercetak') > -1 && s.ttd === false);
cek('sales lain tidak bisa membuka surat', !kirim('budi', 'pen.surat', { id: d.id }).ok);
r = kirim('sari', 'ql.kirim', { id: d.qlId }); cek('penawaran dikirim', r.ok, r.error);
const arsip = () => jalan(() => { const q = ctx.DB.get('Quotations', d.qlId), p = ctx.DB.get('Penawaran', d.id), f = ctx.DriveApp.getFileById(ctx.idDariUrl_(q.Link_PDF)); return { sama: q.Link_PDF === p.Link_PDF, buang: f.trashed, isi: Buffer.from(Array.from(f.blob.getBytes()).map(x => x & 255)).toString('latin1') }; });
let a = arsip(); cek('PDF yang diarsipkan saat kirim bertanda tangan', a.isi.indexOf('GAMBARTTD') > -1 && a.isi.indexOf('Tanda tangan tercetak') < 0);
s = surat(); cek('pratinjau setelah terkirim bertanda tangan', s.ttd && s.isi.indexOf('GAMBARTTD') > -1);
r = kirim('sari', 'pen.pdf', { id: d.id, jenis: 'penawaran' }); a = arsip(); cek('arsip ulang: tautan di daftar penawaran ikut diperbarui', r.ok && a.sama && !a.buang, r.error || a.sama);
cek('harga menunggu approval tidak bertanda tangan', jalan(() => ctx.bolehTtd_({ Approval_Tier_Perlu: 1, Approval_Status: 'Menunggu', QL_ID: d.qlId })) === false);
const posisi = s.isi.match(/startxref\n(\d+)/)[1], tabel = s.isi.slice(+posisi).match(/\d{10} 00000 n/g);
cek('alamat setiap objek PDF tepat', tabel.every((x, i) => s.isi.substr(+x.slice(0, 10), String(i + 1).length + 6) === (i + 1) + ' 0 obj'));
r = kirim('super', 'admin.dokGambarSimpan', { jenis: 'TTD', hapus: true }); S.resetCache(); cek('tanda tangan bisa dihapus', r.ok && surat().ttd === false, r.error);

console.log('Nama kontak dan alamat otomatis');
jalan(() => { ctx.DB.insert('Leads', [{ ID: 'L1', Company_Name: 'PT Kontak Satu', Contact_Person: 'Rina', Jabatan_1: 'HSE', Alamat_Site: 'Jl. Satu', Sales_Name: 'Sari' }]); ctx.DB.insert('Customers', [{ ID: 'C1', Company_Name: 'PT Kontak Satu', Contact_Person_1: '-', Alamat_Penagihan: 'Jl. Dua', Sales_In_Charge: 'Sari' }]); ctx.flush_(); }); S.resetCache();
const saran = n => kirim(n, 'ql.saran', {}).data.pt.filter(x => x.n === 'PT Kontak Satu');
r = saran('sari'); cek('pemilik mendapat kontak dan alamat', r.length === 1 && r[0].c === 'Rina (HSE)' && r[0].a === 'Jl. Dua', r);
jalan(() => { ctx.DB.update('Leads', 'L1', { Contact_Person_2: 'Tono', Kontak_Tambahan_Json: JSON.stringify([{ nama: 'Wati', jabatan: 'Purchasing' }, { nama: 'rina' }]) }); ctx.DB.insert('Quotations', [{ QL_ID: 'QK', Nomor_QL: 'QL.01.PST.0100.XII.2026', Nama_Perusahaan: 'PT Kontak Satu', Nama_Konsultan: 'PT Titip Jaya', Status_QL: 'Terkirim', Sales_Name: 'Sari' }]); ctx.flush_(); }); S.resetCache();
r = saran('sari')[0]; cek('semua kontak terdaftar tanpa ganda, konsultan terakhir diketahui', JSON.stringify(r.cs) === '["Rina (HSE)","Tono","Wati (Purchasing)"]' && r.k === 'PT Titip Jaya', r);
jalan(() => { ctx.DB.update('Customers', 'C1', { Nama_Konsultan: 'PT Titip Jaya', CP_Konsultan: 'Dewi' }); ctx.flush_(); }); S.resetCache();
cek('kontak konsultan hanya untuk pemilik data', JSON.stringify(kirim('sari', 'ql.saran', {}).data.kontakKons) === '{"pt titip jaya":["Dewi"]}' && JSON.stringify(kirim('budi', 'ql.saran', {}).data.kontakKons) === '{}');
r = saran('budi'); cek('sales lain tidak melihat kontak dan alamat', r.length === 1 && !('c' in r[0]) && !('a' in r[0]) && !('cs' in r[0]) && !('k' in r[0]), r);

console.log('Konsultan perantara');
const qK = (peran, fee, tipe) => Object.assign(quote(), { Nama_Pelanggan: 'PT Klien Titipan', Nama_Konsultan: 'PT Titip Jaya', variabel: { peran_konsultan: peran, fee_konsultan: fee, fee_konsultan_tipe: tipe } });
const simpanK = (...a) => { const x = kirim('sari', 'pen.simpan', { quote: qK(...a) }); if (!x.ok) return x; const g = kirim('super', 'pen.get', { id: x.data.id }).data; return { ok: true, t: g.calc.totals, rab: g.calc.rab, pdf: Buffer.from(kirim('sari', 'pen.surat', { id: x.data.id }).data.data, 'base64').toString('latin1') }; };
const k0 = simpanK('PERANTARA', 0), k1 = simpanK('PERANTARA', 10, 'Persen'), k2 = simpanK('PERANTARA', 250000, 'Nominal'), k3 = simpanK('PEMBELI', 10, 'Persen');
cek('perantara tidak tercetak', k1.pdf.indexOf('Titip Jaya') < 0 && k1.pdf.indexOf('(PT Klien Titipan)') > -1);
cek('konsultan pembeli: surat ditujukan ke konsultan untuk pekerjaan di klien', k3.pdf.indexOf('(PT Titip Jaya)') > -1 && k3.pdf.indexOf('(PT Klien Titipan)') < 0 && jalan(() => ctx.pembukaSurat_({ Nama_Pelanggan: 'PT Klien Titipan', Nama_Konsultan: 'PT Titip Jaya', variabel: { peran_konsultan: 'PEMBELI' } })).indexOf('untuk pekerjaan di PT Klien Titipan. ') > -1);
cek('fee persen dari penerimaan bersih mengurangi laba', k0.t.Laba - k1.t.Laba === Math.round(k1.t.Penerimaan_Bersih * 0.1) && Math.abs(k0.t.Margin - k1.t.Margin - 10) < 0.02, [k0.t, k1.t]);
cek('fee nominal mengurangi laba, tercatat di RAB', k0.t.Laba - k2.t.Laba === 250000 && k2.rab.lain.some(x => /Fee konsultan PT Titip Jaya/.test(x.Uraian)), k2.rab.lain);
cek('fee konsultan pembeli ikut dihitung, dan tidak tercetak di surat', k3.t.Laba === k1.t.Laba && !/fee/i.test(k3.pdf));
const k4 = simpanK(undefined, 10, 'Persen'); cek('penawaran lama tanpa peran: tanpa fee', k4.t.Laba === k0.t.Laba);
r = simpanK('PERANTARA', 90, 'Persen'); cek('fee di atas 50% ditolak', !r.ok && r.error.code === 'VALIDATION');

console.log('Isi ketentuan');
const brs = (t, v, st) => jalan(() => ctx.barisKetentuan_(t, { Termin: 'DP 30% di awal; Pelunasan 70% setelah LHU', variabel: v || {}, Sales_Nama: 'Sari' }, st || { REKENING_PILIHAN: ['Bank Satu\nNo 111', 'Bank Dua\nNo 222'] })).map(b => (b.b ? '*' : '') + b.t).join('|');
cek('termin bertahap dipecah per baris', brs(ket[1]) === 'Termin pembayaran:|DP 30% di awal|Pelunasan 70% setelah LHU', brs(ket[1]));
cek('hanya rekening utama yang tercetak', brs(ket[2]) === 'Transfer ke Rekening:|*Bank Satu|*No 111', brs(ket[2]));
cek('kontak yang menempel dipisah, HP kosong tidak dicetak', brs(ket[3]) === 'Hubungi:|*Email: a@uji.id|*Telepon: (021) 555 (Kantor)', brs(ket[3]));
cek('HP terisi dicetak', /\*Mobile: 0812 \(Sari\)$/.test(brs(ket[3], { hp_sales: '0812' })));
cek('salinan frontend sama', fs.readFileSync(path.join(__dirname, '../../backend/31_PdfSurat.gs'), 'utf8') === fs.readFileSync(path.join(__dirname, '../../frontend/js/pdf-surat.js'), 'utf8'));

console.log(gagal ? '\n✗ ' + gagal + ' gagal' : '\n✓ semua lulus');
process.exit(gagal ? 1 : 0);
