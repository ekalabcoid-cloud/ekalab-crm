/**
 * SKEMA DATABASE — 11 sheet baku (nama kolom sama persis dengan CRM v3.7).
 * Kolom baru selalu additive di sisi kanan. Kolom `teks` diformat '@' agar nol di depan No. HP tidak hilang.
 */
var SKEMA = {
  Users: { pk: 'Email', kolom: ['Timestamp', 'Nama', 'Email', 'Password', 'Role', 'Cabang', 'Pass_Hash', 'Pass_Salt', 'Last_Login'], teks: ['Password', 'Pass_Hash', 'Pass_Salt'] },
  Leads: { pk: 'ID', kolom: ['ID', 'Date', 'Company_Name', 'Industry', 'Contact_Person', 'Email', 'Phone', 'City', 'Source', 'Needs', 'Status', 'Last_FollowUp', 'Notes', 'Sales_Name', 'Cabang', 'Next_Action_Date', 'Jabatan_1', 'Contact_Person_2', 'Jabatan_2', 'Phone_2', 'Email_2', 'Date_Won'], teks: ['Phone', 'Phone_2'] },
  Customers: { pk: 'ID', kolom: ['ID', 'Date_Won', 'Company_Name', 'Industry', 'City', 'Alamat_Site', 'Alamat_Penagihan', 'Contact_Person_1', 'Jabatan_1', 'Email_1', 'Phone_1', 'Contact_Person_2', 'Jabatan_2', 'Email_2', 'Phone_2', 'NPWP', 'Layanan_Uji', 'Tgl_Uji_Terakhir', 'Tgl_Uji_Berikutnya', 'Sales_In_Charge', 'Cabang', 'Nama_Konsultan', 'CP_Konsultan', 'Phone_Konsultan', 'Email_Konsultan', 'Tipe_Customer', 'Daftar_Klien_atau_Cerobong', 'Kontak_Tambahan_Json', 'Riwayat_Kontak_Nonaktif'], teks: ['Phone_1', 'Phone_2', 'NPWP', 'Phone_Konsultan'] },
  Layanan_Customer: { pk: 'Order_ID', kolom: ['Order_ID', 'Customer_ID', 'Nama_Layanan', 'Tgl_Uji_Terakhir', 'Tgl_Uji_Berikutnya', 'Status', 'Keterangan', 'Timestamp', 'Nama_Perusahaan', 'Unit_Cerobong', 'Siklus_Regulasi', 'Tipe_Masuk', 'Nama_Konsultan', 'Nomor_QL_Asal'], teks: [] },
  Daily_Activities: { pk: 'Activity_ID', kolom: ['Activity_ID', 'Timestamp', 'Tanggal_Aktivitas', 'Sales_Name', 'Cabang', 'Jenis_Aktivitas', 'Nama_Target', 'Kota', 'Contact_Person', 'No_HP', 'Email', 'Hasil_Aktivitas', 'Catatan', 'Next_Action_Date', 'Konversi_ke_Lead'], teks: ['No_HP'] },
  Quotations: { pk: 'QL_ID', kolom: ['QL_ID', 'Timestamp', 'Nomor_QL', 'Lead_Cust_ID', 'Nama_Perusahaan', 'Kategori_Layanan', 'Kode_Cabang', 'Sales_Name', 'Nilai_DPP', 'Status_PPN', 'Nilai_Total', 'Revisi_Ke', 'Status_QL', 'Alasan_Lost', 'Link_PDF', 'Folder_ID', 'Revisi_Dari_ID', 'Bulan_Tutup_Buku', 'Link_PO', 'Next_Action_Date', 'FollowUp_Count', 'Catatan_FollowUp', 'Tanggal_Won', 'Link_SPK', 'Skema_Kontrak_Bayar', 'Nilai_DPP_Awal', 'Catatan_Perubahan_Titik', 'Link_QL_Tanpa_Nominal', 'Nama_Konsultan', 'Rincian_Lokasi_Perusahaan', 'Sub_Companies_Json'], teks: ['Kategori_Layanan', 'Bulan_Tutup_Buku'] },
  Job_Tracking: { pk: 'Job_ID', kolom: ['Job_ID', 'QL_ID', 'Nomor_QL', 'Nama_Perusahaan', 'Kategori_Layanan', 'Kode_Cabang', 'Sales_Name', 'Tanggal_Won', 'Tgl_Rencana_Sampling', 'Tgl_Realisasi_Sampling', 'Petugas_Sampling', 'Status_Sampling', 'Catatan_Sampling', 'Tgl_Registrasi_Sampel', 'Status_Registrasi', 'Checklist_Kelengkapan', 'Nomor_WO_LHU', 'Kode_Sampel_Lab', 'Link_Dokumen_Sampling', 'Catatan_Registrasi', 'Tgl_Masuk_Lab', 'Target_Selesai_Lab', 'Status_Lab', 'Link_LHUS', 'Catatan_Lab', 'Status_Reporting', 'Link_Draft_LHU', 'Link_LHU_Final', 'Catatan_Reporting', 'Nomor_Invoice', 'Status_Bayar', 'Link_Invoice', 'Info_Ekspedisi', 'Link_Bukti_Ekspedisi', 'Catatan_Finance', 'Last_Updated', 'Updated_By', 'Tgl_Selesai_Rencana', 'Status_Titik_Lapangan', 'Info_Subkon_Lab', 'Skema_Tagihan_Termin', 'Rincian_Termin_Json', 'Tgl_Jatuh_Tempo_Invoice', 'Target_LHU_Final', 'Link_FPPS', 'Link_QL_Tanpa_Nominal', 'Folder_Job_ID', 'Nama_Konsultan', 'Unit_Cerobong', 'Siklus_Regulasi'], teks: ['Kategori_Layanan', 'Nomor_WO_LHU'] },
  OwnershipRequests: { pk: 'Request_ID', kolom: ['Request_ID', 'Timestamp', 'Company', 'Requester_Name', 'Requester_Email', 'Current_Owner', 'Status'], teks: [] },
  Activity_Log: { pk: 'Timestamp', kolom: ['Timestamp', 'Email', 'Activity'], teks: [], tanpaCache: true },
  Pengaturan: { pk: 'Setting_Key', kolom: ['Setting_Key', 'Setting_Value', 'Keterangan'], teks: ['Setting_Value'] },
  Sales_Evaluations: { pk: 'Eval_ID', kolom: ['Eval_ID', 'Timestamp', 'Periode_Tipe', 'Periode_Label', 'Tgl_Mulai', 'Tgl_Selesai', 'Sales_Name', 'Cabang', 'Evaluator_Name', 'Evaluator_Role', 'AI_Provider', 'Skor_Performa', 'Ringkasan_Eksekutif', 'Pencapaian_Kunci_Json', 'Hambatan_Json', 'Action_Plan_Json', 'Catatan_Coaching', 'Status_Eval', 'Last_Updated'], teks: [] }
};

/** Nilai bawaan sheet Pengaturan (Kelas C — boleh terlihat). Tidak menimpa nilai yang sudah ada. */
var PENGATURAN_BAWAAN = [
  ['ALARM_CUSTOMER_DAYS', '15', 'Hari pengingat sebelum jadwal uji berikutnya jatuh tempo'],
  ['VIP_MIN_REPEAT', '7', 'Minimal frekuensi uji untuk VIP jalur rutin'],
  ['VIP_NOMINAL_RUTIN', '35000000', 'Minimal akumulasi DPP VIP rutin (Monling, IPAL, Kalibrasi)'],
  ['VIP_NOMINAL_PROYEK', '300000000', 'Minimal akumulasi DPP VIP proyek (CEMS, SPARING)'],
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
  ['SOP_TEXT', '', 'Teks Panduan SOP (Markdown)']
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
