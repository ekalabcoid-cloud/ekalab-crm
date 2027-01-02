/**
 * SKEMA DATABASE — 11 sheet baku CRM (nama kolom sama persis dengan CRM v3.7) + tabel Penawaran & RAB (Fase 4).
 * Kolom baru selalu additive di sisi kanan. Kolom `teks` diformat '@' agar nol di depan No. HP tidak hilang.
 */
var SKEMA = {
  Users: { pk: 'Email', kolom: ['Timestamp', 'Nama', 'Email', 'Password', 'Role', 'Cabang', 'Pass_Hash', 'Pass_Salt', 'Last_Login'], teks: ['Password', 'Pass_Hash', 'Pass_Salt'] },
  Leads: { pk: 'ID', kolom: ['ID', 'Date', 'Company_Name', 'Industry', 'Contact_Person', 'Email', 'Phone', 'City', 'Source', 'Needs', 'Status', 'Last_FollowUp', 'Notes', 'Sales_Name', 'Cabang', 'Next_Action_Date', 'Jabatan_1', 'Contact_Person_2', 'Jabatan_2', 'Phone_2', 'Email_2', 'Date_Won', 'Alamat_Site', 'Alamat_Penagihan', 'NPWP', 'Kontak_Tambahan_Json', 'Riwayat_Kontak_Nonaktif', 'Diisi_Di_V4'], teks: ['Phone', 'Phone_2', 'NPWP'] },
  Customers: { pk: 'ID', kolom: ['ID', 'Date_Won', 'Company_Name', 'Industry', 'City', 'Alamat_Site', 'Alamat_Penagihan', 'Contact_Person_1', 'Jabatan_1', 'Email_1', 'Phone_1', 'Contact_Person_2', 'Jabatan_2', 'Email_2', 'Phone_2', 'NPWP', 'Layanan_Uji', 'Tgl_Uji_Terakhir', 'Tgl_Uji_Berikutnya', 'Sales_In_Charge', 'Cabang', 'Nama_Konsultan', 'CP_Konsultan', 'Phone_Konsultan', 'Email_Konsultan', 'Tipe_Customer', 'Daftar_Klien_atau_Cerobong', 'Kontak_Tambahan_Json', 'Riwayat_Kontak_Nonaktif', 'Diisi_Di_V4'], teks: ['Phone_1', 'Phone_2', 'NPWP', 'Phone_Konsultan'] },
  Layanan_Customer: { pk: 'Order_ID', kolom: ['Order_ID', 'Customer_ID', 'Nama_Layanan', 'Tgl_Uji_Terakhir', 'Tgl_Uji_Berikutnya', 'Status', 'Keterangan', 'Timestamp', 'Nama_Perusahaan', 'Unit_Cerobong', 'Siklus_Regulasi', 'Tipe_Masuk', 'Nama_Konsultan', 'Nomor_QL_Asal'], teks: [] },
  Daily_Activities: { pk: 'Activity_ID', kolom: ['Activity_ID', 'Timestamp', 'Tanggal_Aktivitas', 'Sales_Name', 'Cabang', 'Jenis_Aktivitas', 'Nama_Target', 'Kota', 'Contact_Person', 'No_HP', 'Email', 'Hasil_Aktivitas', 'Catatan', 'Next_Action_Date', 'Konversi_ke_Lead'], teks: ['No_HP'] },
  Quotations: { pk: 'QL_ID', kolom: ['QL_ID', 'Timestamp', 'Nomor_QL', 'Lead_Cust_ID', 'Nama_Perusahaan', 'Kategori_Layanan', 'Kode_Cabang', 'Sales_Name', 'Nilai_DPP', 'Status_PPN', 'Nilai_Total', 'Revisi_Ke', 'Status_QL', 'Alasan_Lost', 'Link_PDF', 'Folder_ID', 'Revisi_Dari_ID', 'Bulan_Tutup_Buku', 'Link_PO', 'Next_Action_Date', 'FollowUp_Count', 'Catatan_FollowUp', 'Tanggal_Won', 'Link_SPK', 'Skema_Kontrak_Bayar', 'Nilai_DPP_Awal', 'Catatan_Perubahan_Titik', 'Link_QL_Tanpa_Nominal', 'Nama_Konsultan', 'Rincian_Lokasi_Perusahaan', 'Sub_Companies_Json', 'Termin_Json'], teks: ['Kategori_Layanan', 'Bulan_Tutup_Buku'] },
  Job_Tracking: { pk: 'Job_ID', kolom: ['Job_ID', 'QL_ID', 'Nomor_QL', 'Nama_Perusahaan', 'Kategori_Layanan', 'Kode_Cabang', 'Sales_Name', 'Tanggal_Won', 'Tgl_Rencana_Sampling', 'Tgl_Realisasi_Sampling', 'Petugas_Sampling', 'Status_Sampling', 'Catatan_Sampling', 'Tgl_Registrasi_Sampel', 'Status_Registrasi', 'Checklist_Kelengkapan', 'Nomor_WO_LHU', 'Kode_Sampel_Lab', 'Link_Dokumen_Sampling', 'Catatan_Registrasi', 'Tgl_Masuk_Lab', 'Target_Selesai_Lab', 'Status_Lab', 'Link_LHUS', 'Catatan_Lab', 'Status_Reporting', 'Link_Draft_LHU', 'Link_LHU_Final', 'Catatan_Reporting', 'Nomor_Invoice', 'Status_Bayar', 'Link_Invoice', 'Info_Ekspedisi', 'Link_Bukti_Ekspedisi', 'Catatan_Finance', 'Last_Updated', 'Updated_By', 'Tgl_Selesai_Rencana', 'Status_Titik_Lapangan', 'Info_Subkon_Lab', 'Skema_Tagihan_Termin', 'Rincian_Termin_Json', 'Tgl_Jatuh_Tempo_Invoice', 'Target_LHU_Final', 'Link_FPPS', 'Link_QL_Tanpa_Nominal', 'Folder_Job_ID', 'Nama_Konsultan', 'Unit_Cerobong', 'Siklus_Regulasi'], teks: ['Kategori_Layanan', 'Nomor_WO_LHU'] },
  OwnershipRequests: { pk: 'Request_ID', kolom: ['Request_ID', 'Timestamp', 'Company', 'Requester_Name', 'Requester_Email', 'Current_Owner', 'Status'], teks: [] },
  Activity_Log: { pk: 'Timestamp', kolom: ['Timestamp', 'Email', 'Activity'], teks: [], tanpaCache: true },
  Pengaturan: { pk: 'Setting_Key', kolom: ['Setting_Key', 'Setting_Value', 'Keterangan'], teks: ['Setting_Value'] },
  Sales_Evaluations: { pk: 'Eval_ID', kolom: ['Eval_ID', 'Timestamp', 'Periode_Tipe', 'Periode_Label', 'Tgl_Mulai', 'Tgl_Selesai', 'Sales_Name', 'Cabang', 'Evaluator_Name', 'Evaluator_Role', 'AI_Provider', 'Skor_Performa', 'Ringkasan_Eksekutif', 'Pencapaian_Kunci_Json', 'Hambatan_Json', 'Action_Plan_Json', 'Catatan_Coaching', 'Status_Eval', 'Last_Updated'], teks: [] },

  // ---------- Fase 4: master katalog (dari DB Penawaran & RAB) ----------
  M_Matriks: { pk: 'Kode_Matriks', kolom: ['Kode_Matriks', 'Nama_Matriks', 'Kategori_CRM_Default', 'Metode_Sampling', 'Satuan_Default', 'Aktif'], teks: ['Kode_Matriks', 'Kategori_CRM_Default'] },
  M_Regulasi: { pk: 'ID_Regulasi', kolom: ['ID_Regulasi', 'Nama_Sheet_LHU', 'Kode_Matriks', 'Judul_Regulasi', 'Lampiran_Tabel', 'Wilayah', 'Catatan_Baku_Mutu', 'Aktif', 'Status_Impor',
    'Perusahaan', 'Nomor_Pertek', 'Tanggal_Pertek', 'Link_Dokumen', 'Status_Pertek', 'Dibuat_Oleh'], teks: ['Lampiran_Tabel', 'Nomor_Pertek', 'Tanggal_Pertek'] },
  M_Parameter: { pk: 'ID_Parameter', kolom: ['ID_Parameter', 'Nama_Parameter', 'Satuan', 'Metode_Analisis', 'Terakreditasi', 'Insitu', 'Pelaksana', 'Lab_Subkon', 'HPP', 'Harga_Standar', 'Lama_Uji_Hari', 'Sumber', 'Aktif', 'Diperbarui_Oleh', 'Diperbarui_Pada', 'Kunci_Impor'], teks: ['Satuan', 'Metode_Analisis'] },
  M_Regulasi_Parameter: { pk: 'ID_Regulasi', kunci: ['ID_Regulasi', 'ID_Parameter'], kolom: ['ID_Regulasi', 'ID_Parameter', 'Urutan', 'Waktu_Pengukuran', 'Baku_Mutu', 'Wajib'], teks: ['Waktu_Pengukuran', 'Baku_Mutu'] },
  M_Paket_Jasa: { pk: 'ID_Paket', kolom: ['ID_Paket', 'Kategori_CRM', 'Nama_Paket', 'Deskripsi_Default', 'Satuan', 'HPP', 'Harga_Standar', 'Aktif', 'Siklus_Bulan'], teks: ['Kategori_CRM'] },
  M_Komponen_Biaya: { pk: 'Kode', kolom: ['Kode', 'Nama', 'Kelompok', 'Satuan_1', 'Satuan_2', 'Tarif_HPP', 'Harga_Jual_Standar', 'Tipe', 'Aktif'], teks: [] },
  M_Tarif_Daerah: { pk: 'Kode', kolom: ['Kode', 'Provinsi', 'Makan_Teknisi', 'Makan_SPV', 'Makan_Manajer', 'Makan_Eksternal', 'Inap_Teknisi', 'Inap_SPV', 'Inap_Manajer', 'Inap_Eksternal', 'Sewa_Mobil', 'Perdiem_Internal_24', 'Perdiem_Internal_Sesaat', 'Perdiem_Eksternal_24', 'Perdiem_Eksternal_Sesaat', 'Tiket_PP', 'Kargo_Per_Kg', 'Aktif'], teks: ['Kode'] },
  M_Tarif_Kargo: { pk: 'Kode', kolom: ['Kode', 'Kode_Provinsi', 'Provinsi', 'Tujuan', 'Kabupaten', 'Darat_Per_Kg', 'Darat_Min_Kg', 'Darat_Hari', 'Udara_Per_Kg', 'Udara_Min_Kg', 'Udara_Hari', 'Aktif'], teks: ['Kode', 'Kode_Provinsi', 'Darat_Hari', 'Udara_Hari'] },
  M_Aturan_Ops: { pk: 'Kode', kolom: ['Kode', 'Nama', 'Nilai', 'Satuan', 'Keterangan'], teks: ['Kode'] },
  M_Ketentuan: { pk: 'ID', kolom: ['ID', 'Kategori_CRM', 'Urutan', 'Teks', 'Default'], teks: ['Kategori_CRM'] },
  M_Lab_Subkon: { pk: 'ID', kolom: ['ID', 'Nama_Lab', 'Kontak', 'Catatan', 'Kontak_Json', 'Rekening_Json'], teks: ['Kontak'] },
  Usulan_Parameter: { pk: 'ID', kolom: ['ID', 'Tanggal', 'Pengusul', 'Nama_Parameter', 'Regulasi_Terkait', 'Satuan', 'Metode', 'Alasan', 'Status', 'Diverifikasi_Oleh', 'Catatan_Teknis', 'ID_Parameter_Baru'], teks: [] },

  // ---------- Fase 4: penawaran berbasis RAB (tertaut ke Quotations lewat QL_ID) ----------
  Penawaran: { pk: 'ID_Draft', kolom: ['ID_Draft', 'Nomor_QL', 'Revisi_Ke', 'Revisi_Dari_ID', 'Tanggal', 'Kategori_CRM', 'Kode_Cabang', 'Sales_Email', 'Sales_Nama', 'Nama_Pelanggan', 'ID_Customer_CRM', 'Alamat', 'Kepada_Yth', 'Nama_Konsultan',
    'Lokasi_Perusahaan_Json', 'Perihal', 'Paragraf_Pembuka', 'Ketentuan_Json', 'Diskon_Persen', 'Diskon_Nominal', 'Status_PPN', 'Subtotal', 'DPP', 'PPN', 'Total', 'Total_HPP', 'Margin_Persen', 'Status', 'Alasan_Lost', 'Link_PDF',
    'Link_QL_Tanpa_Nominal', 'Link_RAB_PDF', 'Folder_ID', 'Dibuat_Pada', 'Diperbarui_Pada', 'Biaya_Internal_Json', 'Lain_Json', 'PPh_Persen', 'Lokasi_Pekerjaan', 'Mulai', 'Selesai', 'Approval_Margin', 'Approval_Tier_Perlu',
    'Catatan_Status', 'Variabel_Json', 'HPP_Kosong', 'QL_ID', 'Lead_Cust_ID', 'Tipe_Penawaran', 'Nomor_Tender', 'Deadline_Tender', 'Hasil_Tender', 'Termin', 'Potongan_Maks_Persen', 'Approval_Status'], teks: ['Kategori_CRM', 'Nomor_Tender'] },
  Penawaran_Item: { pk: 'ID_Item', kolom: ['ID_Item', 'ID_Draft', 'Bagian', 'Judul_Bagian', 'Urutan', 'Tipe', 'Kode_Matriks', 'ID_Regulasi', 'Deskripsi', 'Lokasi_Titik', 'Qty', 'Satuan_Qty', 'Frek', 'Satuan_Frek', 'Harga_Satuan', 'Harga_Total',
    'HPP_Satuan', 'Harga_Batas_Bawah', 'Harga_Rekomendasi', 'Margin_Item_Persen', 'Catatan_Item', 'Parameter_Json', 'ID_Paket', 'Kode_Komponen', 'Ditanggung', 'Status_Approval_Item', 'Harga_Standar', 'Potongan_Persen'], teks: [] },
  RAB: { pk: 'ID_RAB', kolom: ['ID_RAB', 'ID_Draft', 'Nilai_Invoice', 'PPN', 'DPP', 'PPh_Persen', 'PPh_Nominal', 'Penerimaan_Bersih', 'Total_Material', 'Total_Operasional', 'Total_Lain_Lain', 'Total_Pengeluaran', 'Laba', 'Margin_Persen',
    'Lokasi', 'Mulai', 'Selesai', 'Diajukan_Oleh', 'Disetujui_Oleh', 'Versi', 'Diperbarui_Pada', 'Detail_Json'], teks: [] },
  Approval: { pk: 'ID_Approval', kolom: ['ID_Approval', 'ID_Draft', 'ID_Item', 'Tingkat', 'Margin_Diminta', 'Harga_Diminta', 'Harga_Batas_Bawah', 'Kategori_Alasan', 'Alasan_Detail', 'Lampiran_URL', 'Pemohon', 'Tanggal_Ajukan', 'Status',
    'Approver', 'Catatan_Approver', 'Tanggal_Putus', 'Kode_Cabang', 'Keputusan_Item_Json', 'Jenis', 'Potongan_Persen'], teks: [] }
};

/** Nilai bawaan sheet Pengaturan (Kelas C — boleh terlihat). Tidak menimpa nilai yang sudah ada. */
var PENGATURAN_BAWAAN = [
  ['ALARM_CUSTOMER_DAYS', '15', 'Hari pengingat sebelum jadwal uji berikutnya jatuh tempo'],
  ['VIP_NOMINAL', '100000000', 'VIP bila akumulasi DPP Won langsung (bukan lewat konsultan) mencapai nilai ini'],
  ['VIP_MIN_BULAN', '12', 'ATAU VIP bila sudah selama ini (bulan sejak Won pertama) dan uji berulang (>= 2x)'],
  ['REGULAR_MIN_REPEAT', '2', 'Minimal frekuensi Regular Loyal'],
  ['REGULAR_NOMINAL', '30000000', 'Minimal akumulasi DPP Regular Loyal'],
  ['SAMPLE_MATRIX_CODES', 'UA,UK,EST,ESB,KB,GT,PC,IK,AL,AP,AB,AM,B3,TN', 'Kode matriks sampel'],
  ['WO_FORMAT_TEMPLATE', '{NO}/EKA-LHU/{BULAN}/{TAHUN}', 'Template nomor WO/LHU'],
  ['SLA_LHU_DAYS', '10', 'Hari kerja penerbitan LHU Final sejak registrasi sampel'],
  ['DRAFT_LHU_H_MINUS', '2', 'Draft LHU H-minus sebelum target LHU Final'],
  ['CUTOFF_DAY_REGULAR', '25', 'Tanggal tutup buku bulanan (Jan–Nov)'],
  ['YEAR_END_CUTOFF_JSON', '{}', 'Tanggal tutup buku Desember per tahun, cth {"2026":"2026-12-20"}'],
  ['QL_VALID_DAYS', '30', 'Masa berlaku harga penawaran (hari)'],
  ['CABANG_KODE_JSON', '{"SEMARANG":"SMG","DEPOK":"DPK"}', 'Pemetaan nama cabang → kode QL (selain itu PST)'],
  ['DOC_UNLOCK_REQUESTS_JSON', '{}', 'Antrean izin buka kunci dokumen 1x pakai'],
  ['SOP_TEXT', '', 'Teks Panduan SOP (Markdown)'],
  // Fase 4 — Penawaran & RAB (nilai diambil dari DB RAB saat migrasiRabSalin bila masih kosong)
  ['MARGIN_MIN', '40', 'Margin minimal (%) tanpa approval (berlaku bila HPP terisi)'],
  ['MARGIN_TIER2', '35', 'Margin (%) terendah yang cukup disetujui SPV; di bawahnya Manajer Sales'],
  ['MARGIN_DIREKTUR', '31', 'Margin (%) terendah yang cukup disetujui Manajer Sales; di bawahnya Direktur'],
  ['MARGIN_TARGET', '50', 'Margin target untuk harga rekomendasi bila harga standar kosong'],
  ['POTONGAN_SPV_MAKS', '10', 'Potongan dari harga standar (%) yang cukup disetujui SPV/Manajer Sales; di atasnya Direktur'],
  ['PPN_PERSEN', '11', 'Tarif PPN (%)'],
  ['PPH_PERSEN', '2', 'Tarif PPh 23 di RAB (%)'],
  ['FEE_DEFAULT_PERSEN', '0', 'Total fee persen default (branch/marketing/management fee)'],
  ['LAMA_ANALISA_HARI', '14', 'Lama analisa default (hari kerja)'],
  ['NAMA_PERUSAHAAN', 'PT Eka Akurasi Envitama', 'Nama perusahaan di PDF penawaran'],
  ['KOP_ALAMAT', '', 'Alamat pada kop PDF'],
  ['KOTA_SURAT', '', 'Kota pada tanggal surat'],
  ['PENANDATANGAN_DEFAULT', '', 'Nama penanda tangan PDF penawaran'],
  ['REKENING_TEXT', '', 'Rekening kantor utama (dicetak di ketentuan penawaran). Bila diisi beberapa rekening yang dipisah baris kosong, yang pertama menjadi rekening utama.'],
  ['REKENING_LAIN_TEXT', '', 'Rekening kantor lain yang bisa dipilih di penawaran. Tulis seperti rekening utama, pisahkan tiap rekening dengan satu baris kosong.'],
  ['KONTAK_MARKETING', '', 'Kontak tim marketing (dicetak di ketentuan)'],
  ['LOGO_FILE_ID', '', 'ID berkas logo di Google Drive untuk kop PDF']
];

/**
 * SETUP IDEMPOTEN — jalankan sekali dari editor Apps Script (aman diulang).
 * Membuat spreadsheet database v4 baru (bila belum ada), semua tab + header, format kolom teks,
 * nilai bawaan Pengaturan, SESSION_SECRET, dan folder arsip uji.
 */
function setupAplikasi() {
  var id = prop_('SPREADSHEET_ID'), ss;
  if (!id) {
    ss = SpreadsheetApp.create('Database Ekalab CRM v4');
    setProp_('SPREADSHEET_ID', ss.getId());
    Logger.log('Spreadsheet database baru dibuat: ' + ss.getUrl());
  } else {
    ss = SpreadsheetApp.openById(id);
    Logger.log('Memakai spreadsheet database: ' + ss.getUrl());
  }
  _SS = ss;
  Object.keys(SKEMA).forEach(function (t) {
    var def = SKEMA[t], sh = ss.getSheetByName(t);
    if (!sh) { sh = ss.insertSheet(t); Logger.log('Tab dibuat: ' + t); }
    var lastCol = sh.getLastColumn();
    var head = lastCol ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
    var kurang = def.kolom.filter(function (k) { return head.indexOf(k) < 0; });
    if (kurang.length) sh.getRange(1, head.filter(String).length + 1, 1, kurang.length).setValues([kurang]);
    head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    (def.teks || []).forEach(function (k) { var i = head.indexOf(k); if (i > -1) sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@'); });
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, head.length).setFontWeight('bold').setBackground('#e8eefc');
  });
  var s1 = ss.getSheetByName('Sheet1'); if (s1 && ss.getSheets().length > 1) ss.deleteSheet(s1);

  // Pengaturan bawaan (tidak menimpa)
  var shP = ss.getSheetByName('Pengaturan'), vals = shP.getDataRange().getValues(), ada = {};
  vals.forEach(function (r) { ada[String(r[0])] = 1; });
  var tambah = PENGATURAN_BAWAAN.filter(function (r) { return !ada[r[0]]; });
  if (tambah.length) shP.getRange(shP.getLastRow() + 1, 1, tambah.length, 3).setValues(tambah);

  secret_();
  if (!prop_('FOLDER_ROOT_ID')) {
    var root = DriveApp.createFolder('Ekalab CRM v4 (Arsip)');
    setProp_('FOLDER_ROOT_ID', root.getId());
    setProp_('FOLDER_QL_ID', root.createFolder('Arsip Quotation (QL)').getId());
    setProp_('FOLDER_OPS_ID', root.createFolder('Arsip Operasional & LHU (Job Tracking)').getId());
    Logger.log('Folder arsip v4 dibuat: ' + root.getUrl());
  }
  flushProp_();
  bersihkanCache();

  // Akun Superadmin awal bila sheet Users masih kosong (tidak terjadi bila sudah migrasi)
  var shU = ss.getSheetByName('Users');
  if (shU.getLastRow() < 2) {
    var sandi = acak_(12), salt = Utilities.getUuid(), email = Session.getEffectiveUser().getEmail() || 'superadmin@ekalab';
    shU.getRange(2, 1, 1, 9).setValues([[sekarang_(), 'Superadmin', email, '', 'SUPERADMIN', 'Pusat', hashPass_(sandi, salt), salt, '']]);
    Logger.log('Akun Superadmin awal: ' + email + ' / ' + sandi + '  (catat sekarang, segera ganti setelah masuk)');
  }
  Logger.log('Setup selesai. Langkah berikut: Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).');
}
