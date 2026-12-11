/**
 * AKTIVITAS HARIAN (Canvassing) — catat kunjungan/telepon, peringatan duplikat lunak, eskalasi ke Lead.
 */
function objAktivitas_(r) {
  return { id: r.Activity_ID, timestamp: r.Timestamp, tanggal: isoTgl_(r.Tanggal_Aktivitas), sales: r.Sales_Name, cabang: r.Cabang,
    jenis: r.Jenis_Aktivitas, target: r.Nama_Target, kota: r.Kota, cp: r.Contact_Person, hp: String(r.No_HP || ''), email: r.Email,
    hasil: r.Hasil_Aktivitas, catatan: r.Catatan, nextAction: isoTgl_(r.Next_Action_Date), konversi: r.Konversi_ke_Lead };
}

aksi('aktivitas.list', { cache: true, fn: function (ctx) {
  var u = ctx.user, lk = lingkup_(u);
  return DB.all('Daily_Activities').filter(function (r) { return r.Activity_ID && bolehLihat_(u, lk, r.Sales_Name, r.Cabang); })
    .map(objAktivitas_).reverse();
} });

aksi('aktivitas.simpan', { tulis: true, roles: PERAN.SALES_MENU, fn: function (ctx, p) {
  var u = ctx.user, target = normalNamaPT_(p.target), kunci = target.toLowerCase(), hp = teks_(p.hp);
  if (!target) throw tolak_('Nama target / perusahaan wajib diisi.');
  if (!p.tanggal) throw tolak_('Tanggal aktivitas wajib diisi.');
  var data = { Tanggal_Aktivitas: isoTgl_(p.tanggal), Jenis_Aktivitas: teks_(p.jenis), Nama_Target: target, Kota: teks_(p.kota), Contact_Person: teks_(p.cp),
    No_HP: hp, Email: teks_(p.email), Hasil_Aktivitas: teks_(p.hasil), Catatan: teks_(p.catatan), Next_Action_Date: isoTgl_(p.nextAction) };

  if (p.id) {   // edit
    var lama = DB.get('Daily_Activities', p.id);
    if (!lama) throw tolak_('Data aktivitas tidak ditemukan.');
    if (!bolehLihat_(u, lingkup_(u), lama.Sales_Name, lama.Cabang)) throw galat_('FORBIDDEN', 'Anda tidak berhak mengedit aktivitas ini.');
    DB.update('Daily_Activities', p.id, data);
    catat_(u.email, 'Update Aktivitas: ' + target);
    return { pesan: 'Log aktivitas diperbarui.' };
  }

  if (!p.paksa) {   // peringatan duplikat lunak (bisa tetap disimpan)
    var dAkt = DB.find('Daily_Activities', function (r) {
      return r.Konversi_ke_Lead !== 'Yes' && (normalNamaPT_(r.Nama_Target).toLowerCase() === kunci || (hp && String(r.No_HP || '').trim() === hp));
    });
    if (dAkt) {
      var sama = teks_(dAkt.Sales_Name).toUpperCase() === String(u.nama).toUpperCase();
      throw galat_('DUPLIKAT_LUNAK', sama
        ? 'Perusahaan "' + target + '" sudah ada di log aktivitas Anda (' + isoTgl_(dAkt.Tanggal_Aktivitas) + '). Perbarui yang lama atau tetap simpan sebagai entri baru.'
        : 'Perusahaan "' + target + '" sudah pernah dicatat oleh ' + dAkt.Sales_Name + ' pada ' + isoTgl_(dAkt.Tanggal_Aktivitas) + '. Pastikan sudah berkoordinasi.', { idLama: dAkt.Activity_ID, sumber: 'Aktivitas' });
    }
    var dLead = DB.find('Leads', function (r) { return r.Status !== 'Won' && r.Status !== 'Lost' && (kunciPT_(r.Company_Name) === kunci || (hp && String(r.Phone || '').trim() === hp)); });
    if (dLead) throw galat_('DUPLIKAT_LUNAK', 'Perusahaan "' + target + '" sedang aktif sebagai Lead milik ' + dLead.Sales_Name + ' (Status: ' + dLead.Status + '). Tetap simpan bila Anda menghubungi cabang/divisi berbeda.', { sumber: 'Leads' });
    var dCust = DB.find('Customers', function (r) { return kunciPT_(r.Company_Name) === kunci; });
    if (dCust) throw galat_('DUPLIKAT_LUNAK', 'Perusahaan "' + target + '" sudah menjadi Customer milik ' + dCust.Sales_In_Charge + '. Tetap simpan bila canvassing kebutuhan cabang/proyek baru.', { sumber: 'Customers' });
  }
  data.Activity_ID = idBaru_('ACT'); data.Timestamp = sekarang_(); data.Sales_Name = u.nama; data.Cabang = u.cabang; data.Konversi_ke_Lead = 'No';
  DB.insert('Daily_Activities', [data]);
  catat_(u.email, 'Input Aktivitas: ' + data.Jenis_Aktivitas + ' - ' + target + (p.paksa ? ' [Kolaboratif]' : ''));
  return { pesan: 'Laporan aktivitas harian tersimpan.', id: data.Activity_ID };
} });

aksi('aktivitas.eskalasi', { tulis: true, roles: PERAN.SALES_MENU, fn: function (ctx, p) {
  var u = ctx.user, a = DB.get('Daily_Activities', p.id);
  if (!a) throw tolak_('Aktivitas tidak ditemukan.');
  if (a.Konversi_ke_Lead === 'Yes') throw tolak_('Aktivitas ini sudah dieskalasi menjadi Lead.');
  var target = normalNamaPT_(a.Nama_Target), dup = cariDuplikatLead_(target, a.No_HP, u.nama);
  if (dup) throw galat_('DUPLIKAT', 'Perusahaan/nomor ini sudah ada di Leads (milik ' + dup.Sales_Name + ').', { pemilik: dup.Sales_Name, perusahaan: dup.Company_Name });
  DB.update('Daily_Activities', p.id, { Konversi_ke_Lead: 'Yes' });
  var ts = sekarang_();
  DB.insert('Leads', [{ ID: idBaru_('LD'), Date: ts, Company_Name: target, Contact_Person: a.Contact_Person, Email: a.Email, Phone: String(a.No_HP || ''), City: a.Kota,
    Source: 'Hasil Canvassing / Kunjungan', Status: 'New Lead', Last_FollowUp: ts, Notes: '[' + tglIndo_() + '] Eskalasi dari Aktivitas Harian:\n"' + teks_(a.Catatan) + '"',
    Sales_Name: u.nama, Cabang: u.cabang }]);
  catat_(u.email, 'Eskalasi Aktivitas ke Lead: ' + target);
  return { pesan: 'Aktivitas berhasil dieskalasi menjadi prospek.' };
} });

aksi('aktivitas.hapus', { tulis: true, roles: PERAN.HAPUS, fn: function (ctx, p) {
  var a = DB.get('Daily_Activities', p.id); if (!a) throw tolak_('Aktivitas tidak ditemukan.');
  DB.hapus('Daily_Activities', p.id);
  catat_(ctx.user.email, 'Hapus Aktivitas: ' + a.Nama_Target + ' (' + p.id + ')');
  return { pesan: 'Aktivitas dihapus.' };
} });
