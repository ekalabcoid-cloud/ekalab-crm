/**
 * HOME — 4 kolom alarm terpadu dihitung di server (payload kecil, instan):
 * Canvassing, Leads Utama, Penawaran (QL), Retensi Customer. Filter audit per Sales.
 */
function selisihHari_(tgl, ref) { var d = tglObj_(tgl); if (!d) return null; return Math.round((d.getTime() - ref.getTime()) / 864e5); }

aksi('home.data', { cache: true, roles: PERAN.SALES_MENU, fn: function (ctx, p) {
  var u = ctx.user, lk = lingkup_(u), lkQ = lingkup_(u, ['FINANCE']), salesF = teks_(p && p.sales), today = tglObj_(hariIni_());
  var cocokSales = function (s) { return !salesF || salesF === 'ALL' || teks_(s).toLowerCase() === salesF.toLowerCase(); };
  var batasQL = +pengaturan_('QL_VALID_DAYS', '30'), alarmHari = +pengaturan_('ALARM_CUSTOMER_DAYS', '15'), maks = 60;

  var akt = [];
  DB.all('Daily_Activities').forEach(function (r) {
    if (!r.Next_Action_Date || r.Konversi_ke_Lead === 'Yes' || !bolehLihat_(u, lk, r.Sales_Name, r.Cabang) || !cocokSales(r.Sales_Name)) return;
    var h = selisihHari_(r.Next_Action_Date, today); if (h === null || h > 0) return;
    akt.push({ id: r.Activity_ID, sales: r.Sales_Name, judul: r.Nama_Target, cp: r.Contact_Person, hp: String(r.No_HP || ''), ket: r.Catatan, hari: h });
  });

  var lead = [];
  DB.all('Leads').forEach(function (r) {
    if (!r.Next_Action_Date || r.Status === 'Won' || r.Status === 'Lost' || !bolehLihat_(u, lk, r.Sales_Name, r.Cabang) || !cocokSales(r.Sales_Name)) return;
    var h = selisihHari_(r.Next_Action_Date, today); if (h === null || h > 0) return;
    lead.push({ id: r.ID, sales: r.Sales_Name, judul: r.Company_Name || ('Prospek (' + (r.Phone || '-') + ')'), cp: r.Contact_Person, hp: String(r.Phone || ''), ket: 'Status: ' + r.Status, hari: h });
  });

  var ql = [], kodeSaya = kodeCabang_(u.cabang), nm = String(u.nama).toUpperCase();
  DB.all('Quotations').forEach(function (r) {
    var st = teks_(r.Status_QL); if (st !== 'Terkirim' && st !== 'Jadwal Kontrak') return;
    if (lkQ === 'sendiri' && teks_(r.Sales_Name).toUpperCase() !== nm) return;
    if (lkQ === 'cabang' && teks_(r.Kode_Cabang || 'PST').toUpperCase() !== kodeSaya && teks_(r.Sales_Name).toUpperCase() !== nm) return;
    if (!cocokSales(r.Sales_Name)) return;
    var target = r.Next_Action_Date ? tglObj_(r.Next_Action_Date) : null;
    if (!target && r.Timestamp) { target = tglObj_(r.Timestamp); if (target) target.setDate(target.getDate() + 3); }
    if (!target) return;
    var h = Math.round((target - today) / 864e5);
    if (st === 'Jadwal Kontrak' ? h > 14 : h > 0) return;
    var dibuat = tglObj_(r.Timestamp), sisa = dibuat ? batasQL - Math.round((today - dibuat) / 864e5) : null;
    ql.push({ id: r.QL_ID, sales: r.Sales_Name, judul: r.Nama_Perusahaan, nomor: r.Nomor_QL, status: st, total: angka_(r.Nilai_Total), dpp: angka_(r.Nilai_DPP),
      followUp: +r.FollowUp_Count || 0, ket: String(r.Catatan_FollowUp || '').split('\n\n---')[0].slice(0, 160), hari: h, sisaBerlaku: sisa, konsultan: r.Nama_Konsultan });
  });

  var cust = [], custBoleh = {};
  DB.all('Customers').forEach(function (c) {
    if (bolehLihat_(u, lingkup_(u, ['FINANCE']), c.Sales_In_Charge, c.Cabang) && cocokSales(c.Sales_In_Charge)) custBoleh[teks_(c.ID)] = c;
  });
  DB.all('Layanan_Customer').forEach(function (l) {
    var c = custBoleh[teks_(l.Customer_ID)]; if (!c) return;
    if (/terbarui|nonaktif/i.test(l.Status || '') || !l.Tgl_Uji_Berikutnya) return;
    var h = selisihHari_(l.Tgl_Uji_Berikutnya, today); if (h === null || h > alarmHari) return;
    cust.push({ id: c.ID, orderId: l.Order_ID, sales: c.Sales_In_Charge, judul: uraiPerusahaan_(c.Company_Name, c.Nama_Konsultan).company || c.Company_Name, layanan: l.Nama_Layanan,
      tgl: isoTgl_(l.Tgl_Uji_Berikutnya), hp: String(c.Phone_1 || ''), hari: h });
  });

  var urut = function (a, b) { return a.hari - b.hari; };
  akt.sort(urut); lead.sort(urut); ql.sort(urut); cust.sort(urut);
  return { aktivitas: akt.slice(0, maks), leads: lead.slice(0, maks), ql: ql.slice(0, maks), customer: cust.slice(0, maks),
    jumlah: { aktivitas: akt.length, leads: lead.length, ql: ql.length, customer: cust.length }, kunci: badgeKunci_(u), rencana: rencanaSaya_(u),
    approval: jumlahApprovalSaya_(u), ownership: jumlahOwnershipSaya_(u) };
} });
