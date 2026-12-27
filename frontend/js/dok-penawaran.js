/**
 * DOKUMEN PENAWARAN — fungsi murni (tanpa API Google) yang merakit HTML:
 *   'penawaran' : surat penawaran + lampiran harga (untuk klien)
 *   'scope'     : QL tanpa nominal / lingkup teknis (untuk tim lab & sampling)
 *   'rab'       : rencana anggaran biaya (hanya peran yang boleh melihat HPP)
 * Berkas ini SAMA PERSIS dengan frontend/js/dok-penawaran.js (disalin oleh tools/salin-hitung.sh):
 * pratinjau di layar tampil seketika tanpa server, dan PDF yang diarsipkan server memakai HTML yang sama.
 *
 * dokPenawaran_(jenis, q, c, st)
 *   q  : penawaran (bentuk editor)      c : hasil hitungPenawaran_
 *   st : { NAMA_PERUSAHAAN, KOP_ALAMAT, KOTA_SURAT, PENANDATANGAN_DEFAULT, REKENING_TEXT, KONTAK_MARKETING,
 *          PPN_PERSEN, LAMA_ANALISA_HARI, LOGO (URL/data URL gambar, boleh kosong), matriks: { kode: nama }, approver }
 */
var DOK_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function dokEsc_(s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function dokBr_(s) { return dokEsc_(s).replace(/\n/g, '<br>'); }
function dokRp_(n) { n = Math.round(Number(n) || 0); var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return (n < 0 ? '-' : '') + s; }
function dokTgl_(s) {
  var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? Number(m[3]) + ' ' + DOK_BULAN[Number(m[2]) - 1] + ' ' + m[1] : String(s || '');
}
function dokLokasi_(l) {
  if (!l) return '';
  if (typeof l === 'string') return l;
  return [l.company, l.stack, l.layanan].filter(function (x) { return String(x || '').trim(); }).join(' — ');
}
function dokVar_(text, q, st) {
  var v = q.variabel || {};
  var map = {
    masa_berlaku: v.masa_berlaku || 30, periode_sampling: v.periode_sampling || '-', lama_analisa: v.lama_analisa || st.LAMA_ANALISA_HARI || 14,
    termin: q.Termin || v.termin || '100% pembayaran setelah hasil analisa diterima.', rekening: v.rekening || st.REKENING_TEXT || '-', kontak_marketing: st.KONTAK_MARKETING || '-',
    nama_sales: q.Sales_Nama || '', hp_sales: v.hp_sales || '-', nomor_tender: q.Nomor_Tender || '-'
  };
  return String(text || '').replace(/\{(\w+)\}/g, function (all, k) { return map.hasOwnProperty(k) ? map[k] : all; });
}

var DOK_CSS = '<style>@page{size:A4;margin:16mm 14mm}body{font-family:Arial,Helvetica,sans-serif;font-size:10pt;color:#111;line-height:1.35;margin:0}' +
  '.kop{border-bottom:2px solid #0e7490;padding-bottom:6px;margin-bottom:10px}.kop td{vertical-align:middle}.kop .nm{font-size:14pt;font-weight:bold;color:#0e7490}' +
  '.kop .al{font-size:8pt;color:#444}table{border-collapse:collapse;width:100%}.grid th,.grid td{border:1px solid #555;padding:4px 5px;font-size:8.5pt;vertical-align:top}' +
  '.grid th{background:#e0f2fe;text-align:center}.r{text-align:right}.c{text-align:center}.b{font-weight:bold}.sec td{background:#f1f5f9;font-weight:bold}' +
  '.muted{color:#555;font-size:8pt}.pb{page-break-before:always}h3{font-size:11pt;margin:8px 0 4px}ol{margin:4px 0 4px 18px;padding:0}li{margin-bottom:3px}' +
  '.sign td{vertical-align:top;padding-top:6px}.draft{color:#b91c1c;font-weight:bold}</style>';

function dokKop_(st) {
  return '<table class="kop"><tr>' + (st.LOGO ? '<td style="width:70px"><img src="' + dokEsc_(st.LOGO) + '" alt="" onerror="this.style.display=\'none\'" style="max-height:52px;max-width:70px"></td>' : '') +
    '<td><div class="nm">' + dokEsc_(st.NAMA_PERUSAHAAN || '') + '</div><div class="al">' + dokBr_(st.KOP_ALAMAT || '') + '</div></td></tr></table>';
}
function dokNomor_(q) { return q.Nomor_QL ? dokEsc_(q.Nomor_QL) : '<span class="draft">DRAFT (belum bernomor)</span>'; }
function dokParam_(it) { return (it.params || []).filter(function (p) { return p.dipilih !== false; }).map(function (p) { return dokEsc_(p.nama); }).join(', '); }
function dokPpn_(q) { var s = String(q.Status_PPN || '').toLowerCase(); return s.indexOf('sudah') > -1 ? 'sudah' : s.indexOf('non') > -1 ? 'non' : 'belum'; }

function dokSurat_(q, c, st) {
  var t = c.totals, tender = q.Tipe_Penawaran === 'Tender', ppn = dokPpn_(q);
  var h = dokKop_(st);
  h += '<p>' + dokEsc_(st.KOTA_SURAT || '') + (st.KOTA_SURAT ? ', ' : '') + dokTgl_(q.Tanggal) + '</p>';
  h += '<table style="width:auto"><tr><td>No</td><td>: ' + dokNomor_(q) + '</td></tr>' +
    (tender && q.Nomor_Tender ? '<tr><td>Ref. Tender</td><td>: ' + dokEsc_(q.Nomor_Tender) + '</td></tr>' : '') +
    '<tr><td>Lamp</td><td>: ' + dokEsc_((q.variabel || {}).lampiran || '1 (satu) berkas') + '</td></tr><tr><td>Perihal&nbsp;&nbsp;</td><td>: <b>' + dokEsc_(q.Perihal || (tender ? 'Penawaran Harga Tender' : 'Penawaran Harga')) + '</b></td></tr></table>';
  h += '<p>Kepada Yth,<br>' + dokBr_(q.Kepada_Yth || 'Pimpinan') + '<br><b>' + dokEsc_(q.Nama_Pelanggan || '') + '</b>' +
    (q.Nama_Konsultan ? '<br>u.p. ' + dokEsc_(q.Nama_Konsultan) : '') + (q.Alamat ? '<br>' + dokBr_(q.Alamat) : '') + '</p>';
  h += '<p>Dengan hormat,</p><p style="text-align:justify">' + dokBr_(q.Paragraf_Pembuka || ('Bersama ini kami sampaikan penawaran harga jasa pengujian/pekerjaan lingkungan untuk ' + (q.Nama_Pelanggan || 'Bapak/Ibu') + ' dengan rincian sebagaimana terlampir.')) + '</p>';
  var ket = (q.ketentuan || []).filter(function (k) { return String(k || '').trim(); });
  if (ket.length) h += '<p class="b">KETENTUAN</p><ol>' + ket.map(function (k) { return '<li>' + dokBr_(dokVar_(k, q, st)) + '</li>'; }).join('') + '</ol>';
  if (q.Termin) h += '<p><b>Termin pembayaran:</b> ' + dokBr_(q.Termin) + '</p>';
  h += '<p>Demikian yang dapat kami sampaikan, atas perhatian dan kerja samanya kami ucapkan terima kasih.</p>';
  h += '<table class="sign"><tr><td style="width:50%">Hormat kami,<br><b>' + dokEsc_(st.NAMA_PERUSAHAAN || '') + '</b><br><br><br><br><br><u>' + dokEsc_(st.PENANDATANGAN_DEFAULT || '...........................') + '</u></td>' +
    '<td>Persetujuan Biaya dan Parameter Analisis:<br><b>' + dokEsc_(q.Nama_Pelanggan || '') + '</b><br><br><br><br>Tanda tangan &amp; Cap Perusahaan<br>Nama&nbsp;&nbsp;&nbsp;: ...........................<br>Jabatan : ...........................</td></tr></table>';

  h += '<div class="pb"></div><h3>Lampiran Penawaran ' + dokNomor_(q) + '</h3>';
  h += '<table class="grid"><tr><th style="width:24px">No</th><th>Deskripsi Pekerjaan</th><th>Qty</th><th>Satuan</th><th>Frek</th><th>Satuan</th><th>Harga Satuan<br>(Rp)</th><th>Harga Total<br>(Rp)</th></tr>';
  c.sections.forEach(function (s) {
    h += '<tr class="sec"><td class="c">' + dokEsc_(s.kode) + '</td><td colspan="7">' + dokEsc_(s.judul || '') + '</td></tr>';
    s.items.forEach(function (it, i) {
      var desc = '<b>' + dokEsc_(it.Deskripsi) + '</b>' + (it.Lokasi_Titik ? ' <span class="muted">(' + dokEsc_(it.Lokasi_Titik) + ')</span>' : '');
      if (it.Tipe === 'Pengujian') desc += '<br><span class="muted">Regulasi : ' + dokEsc_(it.Regulasi_Judul || '-') + '</span><br><span class="muted">Parameter : ' + dokParam_(it) + '</span>';
      else if (it.Deskripsi_Panjang) desc += '<br><span class="muted">' + dokBr_(it.Deskripsi_Panjang) + '</span>';
      if (it.Catatan_Item) desc += '<br><span class="muted"><i>' + dokBr_(it.Catatan_Item) + '</i></span>';
      h += '<tr><td class="c">' + (i + 1) + '</td><td>' + desc + '</td><td class="c">' + it.Qty + '</td><td class="c">' + dokEsc_(it.Satuan_Qty) + '</td><td class="c">' + it.Frek + '</td><td class="c">' + dokEsc_(it.Satuan_Frek) + '</td>' +
        (it.Ditanggung ? '<td colspan="2" class="c"><i>Ditanggung Pelanggan</i></td>' : '<td class="r">' + dokRp_(it.Harga_Satuan) + '</td><td class="r">' + dokRp_(it.Harga_Total) + '</td>') + '</tr>';
    });
    if (c.sections.length > 1) h += '<tr><td colspan="7" class="r b">Sub Total ' + dokEsc_(s.kode) + '</td><td class="r b">' + dokRp_(s.subtotal) + '</td></tr>';
  });
  var lbl = c.sections.map(function (s) { return s.kode; }).join(' + ');
  h += '<tr><td colspan="7" class="r b">Total' + (c.sections.length > 1 ? ' ' + lbl : '') + '</td><td class="r b">' + dokRp_(t.Subtotal) + '</td></tr>';
  if (t.Diskon) h += '<tr><td colspan="7" class="r">Diskon' + (Number(q.Diskon_Persen) && !Number(q.Diskon_Nominal) ? ' ' + q.Diskon_Persen + '%' : '') + '</td><td class="r">(' + dokRp_(t.Diskon) + ')</td></tr>';
  if (ppn === 'belum') {
    if (t.Diskon) h += '<tr><td colspan="7" class="r">Total Setelah Diskon</td><td class="r">' + dokRp_(t.DPP) + '</td></tr>';
    h += '<tr><td colspan="7" class="r">PPN ' + (st.PPN_PERSEN || 11) + '%</td><td class="r">' + dokRp_(t.PPN) + '</td></tr>';
  }
  h += '<tr><td colspan="7" class="r b">Total Keseluruhan' + (ppn === 'sudah' ? ' (sudah termasuk PPN)' : ppn === 'non' ? ' (Non PPN)' : '') + '</td><td class="r b">' + dokRp_(t.Total) + '</td></tr></table>';
  var lok = (q.lokasi || []).map(dokLokasi_).filter(function (x) { return x; });
  if (lok.length) h += '<p class="muted"><b>Lokasi / End-user:</b><br>' + lok.map(function (l, i) { return (i + 1) + '. ' + dokEsc_(l); }).join('<br>') + '</p>';
  return h;
}

function dokScope_(q, c, st) {
  var labMap = {}, rekap = {}, mat = st.matriks || {};
  var h = dokKop_(st) + '<h3 style="text-align:center;font-size:13pt">LINGKUP TEKNIS PEKERJAAN<br><span style="font-size:9pt;font-weight:normal">(QL Approve Tanpa Nominal)</span></h3>';
  h += '<table style="width:auto"><tr><td>Nomor QL</td><td>: <b>' + dokNomor_(q) + '</b></td></tr><tr><td>Pelanggan</td><td>: ' + dokEsc_(q.Nama_Pelanggan || '') + '</td></tr>' +
    (q.Nama_Konsultan ? '<tr><td>Konsultan</td><td>: ' + dokEsc_(q.Nama_Konsultan) + '</td></tr>' : '') +
    '<tr><td>Alamat</td><td>: ' + dokBr_(q.Alamat || '-') + '</td></tr><tr><td>Periode Sampling&nbsp;&nbsp;</td><td>: ' + dokEsc_((q.variabel || {}).periode_sampling || '-') + '</td></tr><tr><td>Sales</td><td>: ' + dokEsc_(q.Sales_Nama || '') + '</td></tr></table>';
  var lok = (q.lokasi || []).map(dokLokasi_).filter(function (x) { return x; });
  if (lok.length) h += '<p class="muted"><b>Lokasi / End-user / Cerobong:</b> ' + lok.map(dokEsc_).join('; ') + '</p>';
  c.sections.forEach(function (s) {
    h += '<h3>' + dokEsc_(s.kode) + '. ' + dokEsc_(s.judul || '') + '</h3>';
    var counter = {};
    s.items.forEach(function (it, i) {
      if (it.Tipe === 'Operasional') return;
      var titik = it.Qty * it.Frek;
      if (it.Tipe === 'Paket') {
        h += '<table class="grid" style="margin-bottom:8px"><tr><td style="width:24px" class="c">' + (i + 1) + '</td><td><b>' + dokEsc_(it.Deskripsi) + '</b>' + (it.Deskripsi_Panjang ? '<br><span class="muted">' + dokBr_(it.Deskripsi_Panjang) + '</span>' : '') +
          '</td><td style="width:110px" class="c">' + it.Qty + ' ' + dokEsc_(it.Satuan_Qty) + ' × ' + it.Frek + ' ' + dokEsc_(it.Satuan_Frek) + '</td></tr></table>';
        return;
      }
      var kode = it.Kode_Matriks || '', codes = [];
      for (var n = 0; n < it.Qty && n < 60; n++) { counter[kode] = (counter[kode] || 0) + 1; codes.push(kode + '-' + ('0' + counter[kode]).slice(-2)); }
      rekap[kode] = (rekap[kode] || 0) + titik;
      h += '<table class="grid" style="margin-bottom:2px"><tr class="sec"><td colspan="6">' + (i + 1) + '. ' + dokEsc_(it.Deskripsi) + (it.Lokasi_Titik ? ' (' + dokEsc_(it.Lokasi_Titik) + ')' : '') +
        ' — Matriks <b>' + dokEsc_(kode) + '</b> ' + dokEsc_(mat[kode] || '') + ' — ' + it.Qty + ' ' + dokEsc_(it.Satuan_Qty || 'Titik') + ' × ' + it.Frek + ' ' + dokEsc_(it.Satuan_Frek || 'Kali') + '</td></tr>' +
        '<tr><td colspan="6"><span class="muted">Saran kode sampel: <b>' + codes.join(', ') + '</b><br>Regulasi (sheet Master LHU): <b>' + dokEsc_(it.Regulasi_Sheet || '-') + '</b><br>' + dokEsc_(it.Regulasi_Judul || '') + '</span></td></tr>' +
        '<tr><th style="width:24px">No</th><th>Parameter</th><th>Baku Mutu</th><th>Satuan</th><th>Metode Analisis</th><th>Keterangan</th></tr>';
      (it.params || []).filter(function (p) { return p.dipilih !== false; }).forEach(function (p, pi) {
        var ket = [];
        if (p.akr) ket.push('Terakreditasi');
        if (p.ins) ket.push('Insitu');
        if (String(p.pel).toLowerCase() === 'subkon') { ket.push('Subkon' + (p.lab ? ': ' + p.lab : '')); var lk = p.lab || 'Lab subkon (belum ditentukan)'; labMap[lk] = labMap[lk] || {}; labMap[lk][p.nama] = (labMap[lk][p.nama] || 0) + titik; }
        if (p.usulan) ket.push('Belum terverifikasi');
        h += '<tr><td class="c">' + (pi + 1) + '</td><td>' + dokEsc_(p.nama) + (p.waktu ? ' <span class="muted">(' + dokEsc_(p.waktu) + ')</span>' : '') + '</td><td class="c">' + dokEsc_(p.baku) + '</td><td class="c">' + dokEsc_(p.satuan) + '</td><td>' + dokEsc_(p.metode) + '</td><td>' + dokEsc_(ket.join(', ')) + '</td></tr>';
      });
      h += '</table>' + (it.Catatan_Item ? '<p class="muted"><i>Catatan: ' + dokBr_(it.Catatan_Item) + '</i></p>' : '') + '<br>';
    });
  });
  var kodeRekap = Object.keys(rekap);
  if (kodeRekap.length) h += '<h3>Ringkasan Titik per Matriks</h3><table class="grid" style="width:auto"><tr><th>Kode Matriks</th><th>Total Titik × Frek</th></tr>' +
    kodeRekap.map(function (k) { return '<tr><td class="c">' + dokEsc_(k) + '</td><td class="c">' + rekap[k] + '</td></tr>'; }).join('') + '</table>';
  var labs = Object.keys(labMap);
  if (labs.length) h += '<h3>Parameter Subkon (persiapan pengiriman sampel)</h3><table class="grid"><tr><th>Lab Subkon</th><th>Parameter (jumlah sampel)</th></tr>' +
    labs.map(function (l) { return '<tr><td>' + dokEsc_(l) + '</td><td>' + Object.keys(labMap[l]).map(function (p) { return dokEsc_(p) + ' (' + labMap[l][p] + ')'; }).join(', ') + '</td></tr>'; }).join('') + '</table>';
  return h + '<p class="muted" style="margin-top:14px">Dokumen ini adalah acuan teknis untuk tim Sampling, CS Lab, Analis, dan Reporting. Perubahan titik/parameter saat sampling dicatat melalui BAS di CRM.</p>';
}

function dokRab_(q, c, st) {
  var t = c.totals, huruf = 'abcdefghijklmnopqrstuvwxyz';
  var baris = function (no, r) {
    var hs = r.Harga_Satuan === '' || r.Harga_Satuan === undefined ? (r.Persen !== '' && r.Persen !== undefined ? r.Persen + '% × PB' : '') : dokRp_(r.Harga_Satuan);
    return '<tr><td class="c">' + no + '</td><td>' + dokEsc_(r.Uraian) + '</td><td class="c">' + (r.Vol === '' || r.Vol === undefined ? '' : r.Vol) + '</td><td class="c">' + dokEsc_(r.Stn) + '</td><td class="c">' +
      (r.Qty === '' || r.Qty === undefined ? '' : r.Qty) + '</td><td class="c">' + dokEsc_(r.Stn2) + '</td><td class="r">' + hs + '</td><td class="r">' + dokRp_(r.Jumlah) + '</td></tr>';
  };
  var rab = c.rab || {}, mat = rab.material || [], ops = rab.operasional || [], lain = rab.lain || [];
  var h = dokKop_(st) + '<h3 style="text-align:center;font-size:13pt">RENCANA ANGGARAN BIAYA</h3>';
  h += '<table class="grid"><tr><td style="width:22%">Nomor Project / QL</td><td>' + dokNomor_(q) + '</td><td style="width:18%">Marketing / PIC</td><td>' + dokEsc_(q.Sales_Nama || '') + '</td></tr>' +
    '<tr><td>Client</td><td>' + dokEsc_(q.Nama_Pelanggan || '') + '</td><td>Kontrak/SPK/PO</td><td></td></tr><tr><td>Pekerjaan</td><td>' + dokEsc_(q.Perihal || '') + '</td><td>Mulai</td><td>' + dokEsc_(dokTgl_(q.Mulai)) + '</td></tr>' +
    '<tr><td>Lokasi</td><td>' + dokEsc_(q.Lokasi_Pekerjaan || '') + '</td><td>Selesai</td><td>' + dokEsc_(dokTgl_(q.Selesai)) + '</td></tr></table><br>';
  h += '<table class="grid"><tr class="sec"><td style="width:24px">A</td><td colspan="6">PENERIMAAN</td><td></td></tr>' +
    '<tr><td class="c">1</td><td colspan="6">Nilai Invoice</td><td class="r">' + dokRp_(t.Total) + '</td></tr>' +
    '<tr><td class="c">2</td><td colspan="6">PPN</td><td class="r">' + dokRp_(t.PPN) + '</td></tr>' +
    '<tr><td class="c">3</td><td colspan="6">Dasar Perhitungan Pajak (DPP) (1 − 2)</td><td class="r">' + dokRp_(t.DPP) + '</td></tr>' +
    '<tr><td class="c">4</td><td colspan="6">PPh ' + (t.PPh_Persen || 0) + '%</td><td class="r">' + dokRp_(t.PPh) + '</td></tr>' +
    '<tr><td></td><td colspan="6" class="b">PENERIMAAN BERSIH (3 − 4)</td><td class="r b">' + dokRp_(t.Penerimaan_Bersih) + '</td></tr>' +
    '<tr class="sec"><td>B</td><td colspan="7">PENGELUARAN</td></tr><tr><th>No</th><th>Uraian</th><th>Vol</th><th>Stn</th><th>Qty</th><th>Stn</th><th>Harga Satuan</th><th>Jumlah</th></tr>' +
    '<tr class="sec"><td>I</td><td colspan="7">MATERIAL / BIAYA ANALISA</td></tr>';
  mat.forEach(function (r, i) { h += baris(huruf[i % 26], r); });
  h += '<tr><td colspan="7" class="r b">TOTAL MATERIAL</td><td class="r b">' + dokRp_(t.Material) + '</td></tr><tr class="sec"><td>II</td><td colspan="7">OPERASIONAL &amp; TENAGA KERJA</td></tr>';
  ops.forEach(function (r, i) { h += baris(huruf[i % 26], r); });
  h += '<tr><td colspan="7" class="r b">TOTAL OPERASIONAL</td><td class="r b">' + dokRp_(t.Operasional) + '</td></tr>' +
    '<tr><td colspan="7" class="r b">TOTAL BIAYA PRODUKSI (I + II)</td><td class="r b">' + dokRp_((t.Material || 0) + (t.Operasional || 0)) + '</td></tr><tr class="sec"><td>III</td><td colspan="7">LAIN-LAIN</td></tr>';
  lain.forEach(function (r, i) { h += baris(huruf[i % 26], r); });
  h += '<tr><td colspan="7" class="r b">TOTAL LAIN-LAIN</td><td class="r b">' + dokRp_(t.Lain_Lain) + '</td></tr>' +
    '<tr><td colspan="7" class="r b">TOTAL PENGELUARAN</td><td class="r b">' + dokRp_(t.Pengeluaran) + '</td></tr>' +
    '<tr class="sec"><td>C</td><td colspan="6">LABA (RUGI)</td><td class="r">' + dokRp_(t.Laba) + '</td></tr>' +
    '<tr><td></td><td colspan="6" class="b">MARGIN (Laba ÷ Penerimaan Bersih)</td><td class="r b">' + (t.Margin || 0) + '%</td></tr></table>';
  h += '<br><table class="sign"><tr><td class="c" style="width:50%">Diajukan oleh,<br><br><br><br><u>' + dokEsc_(q.Sales_Nama || '') + '</u></td><td class="c">Disetujui oleh,<br><br><br><br><u>' +
    dokEsc_(st.approver || '...........................') + '</u></td></tr></table>';
  return h;
}

function dokPenawaran_(jenis, q, c, st) {
  st = st || {};
  var isi = jenis === 'scope' ? dokScope_(q, c, st) : jenis === 'rab' ? dokRab_(q, c, st) : dokSurat_(q, c, st);
  return '<!DOCTYPE html><html><head><meta charset="utf-8">' + DOK_CSS + '</head><body>' + isi + '</body></html>';
}

function dokNamaBerkas_(jenis, q) {
  var no = q.Nomor_QL || 'DRAFT', n = jenis === 'scope' ? '[QL_APPROVE_NO_PRICE] QL_Tanpa_Nominal - ' + no : jenis === 'rab' ? 'RAB - ' + no : no + ' - ' + (q.Nama_Pelanggan || '');
  return String(n).replace(/[\\\/:*?"<>|]/g, ' ').trim() + '.pdf';
}
