/**
 * MY LEADS — prospek, anti-duplikat PT & No. HP (aturan konsultan), 2 CP, riwayat follow-up.
 */
function objLead_(r) {
  return { id: r.ID, tanggal: r.Date, company: r.Company_Name, industri: r.Industry, cp1: r.Contact_Person, email1: r.Email, hp1: String(r.Phone || ''),
    kota: r.City, sumber: r.Source, kebutuhan: r.Needs, status: r.Status, lastFollowUp: r.Last_FollowUp, catatan: r.Notes, sales: r.Sales_Name,
    cabang: r.Cabang, nextAction: isoTgl_(r.Next_Action_Date), jabatan1: r.Jabatan_1, cp2: r.Contact_Person_2, jabatan2: r.Jabatan_2,
    hp2: String(r.Phone_2 || ''), email2: r.Email_2, dateWon: r.Date_Won,
    alamatSite: r.Alamat_Site || '', alamatTagih: r.Alamat_Penagihan || '', npwp: String(r.NPWP || ''), kontakTambahan: kontakJson_(r.Kontak_Tambahan_Json), kontakArsip: kontakJson_(r.Riwayat_Kontak_Nonaktif) };
}

/** Nama pemilik data lain hanya ditampilkan ke peran manajemen; sales melihat "sales lain". */
function pemilikUntuk_(u, ow, ganti) { return punyaPeran_(u, ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'ADMIN_SUPPORT']) ? ow : (ganti === undefined ? 'sales lain' : ganti); }

/** Port findDuplicateLead_: nama PT sama → duplikat; No. HP sama → duplikat kecuali via konsultan / pemilik sama. */
function cariDuplikatLead_(namaBersih, hp, namaUser, kecualiId) {
  var inp = String(namaBersih || '').trim().toLowerCase(), h = teks_(hp), cur = String(namaUser || '').trim().toLowerCase(), inpVia = viaKonsultan_(namaBersih);
  return DB.find('Leads', function (r) {
    if (kecualiId && r.ID === kecualiId) return false;
    var db = teks_(r.Company_Name);
    if (inp && normalNamaPT_(db).toLowerCase() === inp) return true;
    if (h && String(r.Phone || '').trim() === h) {
      var samaPemilik = cur && teks_(r.Sales_Name).toLowerCase() === cur;
      if (!samaPemilik && !inpVia && !viaKonsultan_(db)) return true;
    }
    return false;
  });
}

aksi('lead.list', { cache: true, fn: function (ctx, p) {
  var u = ctx.user, lk = lingkup_(u), semua = !!(p && p.termasukWon);
  return DB.all('Leads').filter(function (r) { return r.ID && (semua || r.Status !== 'Won') && bolehLihat_(u, lk, r.Sales_Name, r.Cabang); })
    .map(objLead_).reverse();
} });

/** Isian prospek di luar data perusahaan (data perusahaan ditangani patchPT_). */
function dataLeadDariForm_(p) {
  return { Source: teks_(p.sumber), Needs: teks_(p.kebutuhan), Next_Action_Date: isoTgl_(p.nextAction) };
}

aksi('lead.simpan', { tulis: true, roles: PERAN.SALES_MENU, fn: function (ctx, p) {
  var u = ctx.user, nama = normalNamaPT_(p.company), hp = teks_(p.hp1), ts = sekarang_();
  if (!nama && !hp) throw tolak_('Isi minimal nama perusahaan atau nomor HP.');
  siapkanKolomPT_('Leads');
  var data = dataLeadDariForm_(p); data.Company_Name = nama; data.Status = teks_(p.status) || 'New Lead';

  if (p.id) {   // edit / follow-up
    var lama = DB.get('Leads', p.id);
    if (!lama) throw tolak_('Data lead tidak ditemukan.');
    if (!bolehLihat_(u, lingkup_(u), lama.Sales_Name, lama.Cabang)) throw galat_('FORBIDDEN', 'Akses ditolak.');
    var dup = cariDuplikatLead_(nama, hp, lama.Sales_Name, p.id);
    if (dup && teks_(dup.Sales_Name).toLowerCase() !== teks_(lama.Sales_Name).toLowerCase()) throw galat_('DUPLIKAT', 'Perusahaan / nomor HP ini sudah dikelola oleh ' + pemilikUntuk_(u, dup.Sales_Name) + '.', { pemilik: pemilikUntuk_(u, dup.Sales_Name, ''), perusahaan: dup.Company_Name });
    if (teks_(p.catatanBaru)) data.Notes = catatanBaru_(lama.Notes, '[' + tglIndo_() + '] ' + teks_(p.catatanBaru));
    if (teks_(p.catatanBaru) || data.Status !== lama.Status) data.Last_FollowUp = ts;
    if (p.cabang && lingkup_(u) === 'global') data.Cabang = teks_(p.cabang);
    if (data.Status === 'Won' && lama.Status !== 'Won') data.Date_Won = ts;
    Object.assign(data, patchPT_('Leads', lama, p));
    var baris = DB.update('Leads', p.id, data);
    if (data.Status === 'Won') pastikanCustomerDariLead_(baris, u); else lengkapiCustomerDariLead_([baris], true);
    catat_(u.email, 'Update Lead: ' + (nama || hp) + ' -> ' + data.Status);
    return { pesan: 'Data prospek diperbarui.' };
  }

  var d2 = cariDuplikatLead_(nama, hp, u.nama);
  if (d2) throw galat_('DUPLIKAT', 'Perusahaan / nomor HP ini sudah dikelola oleh ' + pemilikUntuk_(u, d2.Sales_Name) + '.', { pemilik: pemilikUntuk_(u, d2.Sales_Name, ''), perusahaan: d2.Company_Name });
  data.ID = idBaru_('LD'); data.Date = ts; data.Last_FollowUp = ts; data.Sales_Name = u.nama; data.Cabang = u.cabang;
  data.Notes = teks_(p.catatanBaru) ? '[' + tglIndo_() + '] ' + teks_(p.catatanBaru) : '';
  if (data.Status === 'Won') data.Date_Won = ts;
  Object.assign(data, patchPT_('Leads', {}, p));
  DB.insert('Leads', [data]);
  if (data.Status === 'Won') pastikanCustomerDariLead_(data, u); else lengkapiCustomerDariLead_([data], true);
  catat_(u.email, 'Add Lead: ' + (nama || hp));
  return { pesan: 'Data prospek tersimpan.', id: data.ID };
} });

aksi('lead.hapus', { tulis: true, roles: PERAN.HAPUS, fn: function (ctx, p) {
  var r = DB.get('Leads', p.id); if (!r) throw tolak_('Data lead tidak ditemukan.');
  DB.hapus('Leads', p.id);
  catat_(ctx.user.email, 'Delete Lead (Permanen): ' + r.Company_Name + ' (ID: ' + p.id + ')');
  return { pesan: 'Prospek ' + r.Company_Name + ' dihapus permanen.' };
} });

/** Port addToCustomerSheet: Lead Won → kartu Customer (+ layanan bila ada kebutuhan). */
function pastikanCustomerDariLead_(lead, u, ekstra) {
  ekstra = ekstra || {};
  var ts = lead.Date_Won || sekarang_(), pc = uraiPerusahaan_(lead.Company_Name, ekstra.konsultan), nama = pc.company || normalNamaPT_(lead.Company_Name);
  var kons = pc.konsultan || '', kunci = nama.toLowerCase(), tglUji = isoTgl_(ts) || hariIni_();
  var cm = metaSiklus_(ekstra.siklus || '', ekstra.kategori || '01'), berikut = tambahBulan_(tglUji, cm.months);
  var ada = DB.find('Customers', function (c) { return c.ID === lead.ID || (kunci && (uraiPerusahaan_(c.Company_Name, c.Nama_Konsultan).company || '').toLowerCase() === kunci); });
  var idCust = ada ? ada.ID : lead.ID;
  if (!ada) {
    DB.insert('Customers', [{ ID: idCust, Date_Won: ts, Company_Name: nama, Industry: lead.Industry, City: lead.City, Contact_Person_1: lead.Contact_Person,
      Jabatan_1: lead.Jabatan_1, Email_1: lead.Email, Phone_1: String(lead.Phone || ''), Contact_Person_2: lead.Contact_Person_2, Jabatan_2: lead.Jabatan_2,
      Email_2: lead.Email_2, Phone_2: String(lead.Phone_2 || ''), Layanan_Uji: lead.Needs, Tgl_Uji_Terakhir: tglUji, Tgl_Uji_Berikutnya: berikut,
      Sales_In_Charge: lead.Sales_Name || u.nama, Cabang: lead.Cabang || u.cabang, Nama_Konsultan: kons, Tipe_Customer: kons ? 'End-User (via Konsultan)' : 'Direct',
      Daftar_Klien_atau_Cerobong: pc.stack ? 'Cerobong/Stack: ' + pc.stack : '' }]);
  }
  lengkapiCustomerDariLead_([lead], false);
  if (teks_(lead.Needs) && !ekstra.tanpaLayanan) {
    DB.insert('Layanan_Customer', [{ Order_ID: idBaru_('ORD'), Customer_ID: idCust, Nama_Layanan: pc.stack ? lead.Needs + ' (' + pc.stack + ')' : lead.Needs,
      Tgl_Uji_Terakhir: tglUji, Tgl_Uji_Berikutnya: berikut, Status: 'Aktif', Keterangan: 'Auto-generated from Won Deal' + (kons ? ' • via ' + kons : ''),
      Timestamp: sekarang_(), Nama_Perusahaan: nama, Unit_Cerobong: pc.stack || '', Siklus_Regulasi: cm.label, Tipe_Masuk: kons ? 'Via Konsultan' : 'Direct',
      Nama_Konsultan: kons, Nomor_QL_Asal: ekstra.nomorQl || '' }]);
  }
  return idCust;
}
