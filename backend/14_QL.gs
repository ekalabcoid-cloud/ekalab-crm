/**
 * PENAWARAN (QL) — nomor resmi, draft → terkirim (PDF + PPN 11%), follow-up, revisi berantai,
 * Deal/Won (PO, SPK, QL tanpa nominal, kontrak berkala, termin), Lost, susulkan dokumen, sesuaikan titik BAS.
 */
var PERAN_QL = PERAN.SALES_MENU.concat(['ADMIN_INPUT']);
var SLOT_QL = {
  DOC_QL: { kolom: 'Link_PDF', label: 'Dokumen Penawaran (QL PDF)' },
  DOC_PO: { kolom: 'Link_PO', label: '1. Bukti PO / Email Approve' },
  DOC_SPK: { kolom: 'Link_SPK', label: '2. SPK / Kontrak' },
  DOC_SCOPE: { kolom: 'Link_QL_Tanpa_Nominal', label: '3. QL Approve Tanpa Nominal' }
};

function basBerubah_(s) {
  s = String(s || '').trim().toLowerCase();
  if (!s || s === 'sesuai ql awal' || s === 'sesuai penawaran (ql)' || s.indexOf('✅') === 0) return false;
  return /tambah|kurang|perubahan|addendum|beda/.test(s);
}

/** Termin untuk layar penawaran: dari Termin_Json, dari teks termin penawaran RAB, atau dari kolom lama. */
function terminQL_(r, jobs, rab) {
  if (!teks_(r.Termin_Json) && !jobs && rab && rab.termin && !teks_(r.Skema_Kontrak_Bayar)) { var h = uraiTermin_(rab.termin); return { ver: 0, rows: h.rows, bayar: { t: {} }, kira: h.pasti ? undefined : 1, teks: h.pasti ? undefined : rab.termin }; }
  var T = bacaTermin_(r, jobs || []); return objTermin_(T, bayarGabung_(T, jobs || []));
}
function objQL_(r, bas, rab, jobs) {
  var dpp = angka_(r.Nilai_DPP), awal = angka_(r.Nilai_DPP_Awal), b = bas || {};
  return { id: r.QL_ID, tanggal: r.Timestamp, nomor: r.Nomor_QL, leadId: r.Lead_Cust_ID, company: r.Nama_Perusahaan, kategori: kodeKategori_(r.Kategori_Layanan),
    cabang: r.Kode_Cabang, sales: r.Sales_Name, dpp: dpp, statusPpn: r.Status_PPN, total: angka_(r.Nilai_Total), revisiKe: +r.Revisi_Ke || 0, status: r.Status_QL,
    alasanLost: r.Alasan_Lost, linkPdf: r.Link_PDF, revisiDari: r.Revisi_Dari_ID, bulanBuku: normalBulanBuku_(r.Bulan_Tutup_Buku), linkPo: r.Link_PO, nextAction: isoTgl_(r.Next_Action_Date),
    followUp: +r.FollowUp_Count || 0, catatan: r.Catatan_FollowUp, tanggalWon: r.Tanggal_Won, linkSpk: r.Link_SPK, skema: r.Skema_Kontrak_Bayar, dppAwal: awal,
    catatanTitik: r.Catatan_Perubahan_Titik, linkScope: r.Link_QL_Tanpa_Nominal, konsultan: r.Nama_Konsultan, lokasi: r.Rincian_Lokasi_Perusahaan,
    subJson: r.Sub_Companies_Json, statusTitik: b.statusTitik || '', catatanBas: b.catatan || '',
    basBerubah: !!(b.berubah || teks_(r.Catatan_Perubahan_Titik) || (awal > 0 && awal !== dpp)),
    rabId: rab ? rab.id : '', rabTipe: rab ? rab.tipe : '', aprTier: rab ? rab.tier : 0, aprStatus: rab ? rab.apr : '',
    termin: terminQL_(r, jobs, rab) };
}

function petaBas_() {
  var m = {};
  try {
    DB.all('Job_Tracking').forEach(function (j) {
      var id = teks_(j.QL_ID); if (!id) return;
      var st = teks_(j.Status_Titik_Lapangan);
      if (basBerubah_(st)) m[id] = { berubah: true, statusTitik: st, catatan: teks_(j.Catatan_Sampling || j.Catatan_Registrasi) };
      else if (!m[id]) m[id] = { berubah: false, statusTitik: st, catatan: '' };
    });
  } catch (e) { }
  return m;
}

aksi('ql.list', { cache: true, roles: PERAN_QL, fn: function (ctx) {
  var u = ctx.user, lk = lingkup_(u, ['FINANCE']), bas = petaBas_(), rab = petaRabQL_(), jobQL = petaJobQL_(), kodeSaya = kodeCabang_(u.cabang), nm = String(u.nama).toUpperCase();
  return DB.all('Quotations').filter(function (r) {
    if (!r.QL_ID) return false;
    if (lk === 'global') return true;
    if (lk === 'cabang') return teks_(r.Kode_Cabang || 'PST').toUpperCase() === kodeSaya || teks_(r.Sales_Name).toUpperCase() === nm;
    return teks_(r.Sales_Name).toUpperCase() === nm;
  }).map(function (r) { return objQL_(r, bas[r.QL_ID], rab[r.QL_ID], jobQL[teks_(r.QL_ID)]); }).reverse();
} });

function ambilQLBoleh_(ctx, id, ekstraGlobal) {
  var q = DB.get('Quotations', id); if (!q) throw tolak_('Data penawaran tidak ditemukan.');
  var u = ctx.user, lk = lingkup_(u, ekstraGlobal || ['FINANCE']);
  var milik = teks_(q.Sales_Name).toUpperCase() === String(u.nama).toUpperCase();   // sama dengan saringan ql.list
  if (!milik && (lk === 'sendiri' || (lk === 'cabang' && teks_(q.Kode_Cabang || 'PST').toUpperCase() !== kodeCabang_(u.cabang)))) throw galat_('FORBIDDEN', 'Anda tidak berwenang atas penawaran ini.');
  return q;
}

/** Nomor urut berlanjut sepanjang tahun dan kembali ke 0001 hanya saat ganti tahun; bulan romawi tetap mengikuti tanggal. */
function nomorQLBaru_(kat, kodeCab, tgl) {
  var bln = tgl.getMonth() + 1, thn = tgl.getFullYear(), rom = BULAN_ROMAWI[bln - 1], maks = 0;
  DB.all('Quotations').forEach(function (r) {
    var n = teks_(r.Nomor_QL); if (!n || n.indexOf('-R') > -1) return;
    var pp = n.split('.');
    if (pp.length >= 6 && parseInt(pp[5], 10) === thn) { var x = parseInt(pp[3], 10); if (!isNaN(x) && x > maks) maks = x; }
  });
  return 'QL.' + kat + '.' + kodeCab + '.' + ('0000' + (maks + 1)).slice(-4) + '.' + rom + '.' + thn;
}

/**
 * Input pekerjaan lampau (backdate): tanggal mundur, nomor QL manual, sales pemilik.
 * Hanya SUPERADMIN, ADMIN, ADMIN_INPUT. Sales selalu memakai tanggal hari ini & nomor otomatis.
 */
var PERAN_BACKDATE = ['SUPERADMIN', 'ADMIN', 'ADMIN_INPUT'];
function bacaBackdate_(u, p) {
  var ada = teks_(p.tanggal) || teks_(p.nomorManual) || teks_(p.salesPemilik);
  if (!ada) return null;
  if (!punyaPeran_(u, PERAN_BACKDATE)) throw galat_('FORBIDDEN', 'Tanggal mundur dan nomor QL manual hanya untuk Admin Input / Admin.');
  var out = { tgl: new Date(), nomor: '', sales: null };
  if (teks_(p.tanggal)) {
    var d = tglObj_(p.tanggal); if (!d) throw galat_('VALIDATION', 'Format tanggal tidak dikenali.', { tanggal: 'Tanggal tidak valid.' });
    if (d.getTime() > Date.now() + 86400000) throw galat_('VALIDATION', 'Tanggal tidak boleh di masa depan.', { tanggal: 'Tidak boleh di masa depan.' });
    out.tgl = d;
  }
  if (teks_(p.nomorManual)) {
    var n = teks_(p.nomorManual).replace(/\s+/g, ''), kunci = n.toUpperCase();
    if (DB.find('Quotations', function (r) { return teks_(r.Nomor_QL).toUpperCase() === kunci; })) throw galat_('VALIDATION', 'Nomor QL ' + n + ' sudah dipakai.', { nomorManual: 'Nomor sudah dipakai.' });
    out.nomor = n;
  }
  if (teks_(p.salesPemilik)) {
    var nm = teks_(p.salesPemilik).toUpperCase(), us = DB.find('Users', function (r) { return teks_(r.Nama).toUpperCase() === nm; });
    if (!us) throw galat_('VALIDATION', 'Sales "' + p.salesPemilik + '" tidak ditemukan di daftar pengguna.', { salesPemilik: 'Tidak ditemukan.' });
    out.sales = { nama: teks_(us.Nama), cabang: teks_(us.Cabang) };
  }
  return out;
}
function cap_(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd') + (fmtTgl_(d) === hariIni_() ? Utilities.formatDate(new Date(), TZ, ' HH:mm:ss') : ' 09:00:00'); }

/** Cek konflik kepemilikan (Customers lalu Leads). Kembalikan ID lead/customer yang dipakai. */
function cekPemilikPT_(u, namaBersih) {
  var kunci = kunciPT_(namaBersih), nm = String(u.nama).toUpperCase(), global = punyaPeran_(u, ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'ADMIN_SUPPORT']);
  var c = DB.find('Customers', function (r) { return kunciPT_(r.Company_Name) === kunci; });
  if (c) {
    var ow = teks_(c.Sales_In_Charge);
    if (!global && ow && ow.toUpperCase() !== nm) throw galat_('KONFLIK', 'Perusahaan ini sudah menjadi Customer milik sales lain. Ajukan Ownership Request terlebih dahulu.', { perusahaan: c.Company_Name });
  }
  var l = DB.find('Leads', function (r) { return kunciPT_(r.Company_Name) === kunci; });
  if (l) {
    var ow2 = teks_(l.Sales_Name);
    if (!global && ow2 && ow2.toUpperCase() !== nm) throw galat_('KONFLIK', 'Perusahaan ini sedang dikelola sebagai Lead oleh sales lain. Ajukan Ownership Request terlebih dahulu.', { perusahaan: l.Company_Name });
  }
  return (c && c.ID) || (l && l.ID) || '';
}

aksi('ql.buat', { tulis: true, roles: PERAN_QL, fn: function (ctx, p) {
  var u = ctx.user, nama = normalNamaPT_(p.company), now = new Date(), ts = sekarang_();
  if (!nama) throw tolak_('Nama perusahaan wajib diisi.');
  var bd = bacaBackdate_(u, p);
  if (bd) { now = bd.tgl; ts = cap_(bd.tgl); if (bd.sales) u = Object.assign({}, u, { nama: bd.sales.nama, cabang: bd.sales.cabang || u.cabang }); }
  var idLead = teks_(p.leadId) || cekPemilikPT_(u, nama), leadBaru = false, kat = kodeKategori_(p.kategori);
  if (p.leadId) cekPemilikPT_(u, nama);
  var pc = uraiPerusahaan_(p.company, p.konsultan), kons = pc.konsultan || '';
  var sub = teks_(p.subText) ? uraiMultiLokasi_(p.subText, p.siklus, p.rincianUji, kons, kat)
    : (pc.stack ? [{ company: pc.company, stack: pc.stack, konsultan: kons, layanan: teks_(p.rincianUji), siklusCode: metaSiklus_(p.siklus, kat).code, siklusLabel: metaSiklus_(p.siklus, kat).label }] : []);
  var ringkas = ringkasLokasi_(sub);
  if (!idLead) {
    idLead = idBaru_('LD'); leadBaru = true;
    DB.insert('Leads', [{ ID: idLead, Date: ts, Company_Name: nama, Source: 'Penawaran Langsung (QL)', Needs: 'Penawaran: ' + (KATEGORI[kat] || kat), Status: 'Negotiation',
      Last_FollowUp: ts, Notes: '[' + tglIndo_() + '] Auto-Generated dari Pembuatan Penawaran Baru' + (ringkas ? ' | Lokasi: ' + ringkas : ''), Sales_Name: u.nama, Cabang: u.cabang }]);
    catat_(u.email, 'Auto-Create Lead: ' + nama + ' (ID: ' + idLead + ') dari QL');
  }
  var nomor = (bd && bd.nomor) || nomorQLBaru_(kat, kodeCabang_(u.cabang), now), id = idBaru_('QL');
  DB.insert('Quotations', [{ QL_ID: id, Timestamp: ts, Nomor_QL: nomor, Lead_Cust_ID: idLead, Nama_Perusahaan: nama, Kategori_Layanan: kat, Kode_Cabang: kodeCabang_(u.cabang),
    Sales_Name: u.nama, Revisi_Ke: 0, Status_QL: 'Draft', Bulan_Tutup_Buku: bulanBuku_(now), FollowUp_Count: 0, Nama_Konsultan: kons, Rincian_Lokasi_Perusahaan: ringkas,
    Sub_Companies_Json: sub.length ? JSON.stringify(sub) : '' }]);
  catat_(ctx.user.email, 'Create Draft QL: ' + nomor + ' untuk ' + nama + (bd ? ' [input lampau: ' + fmtTgl_(now) + (bd.sales ? ', sales ' + u.nama : '') + ']' : ''));
  return { pesan: 'Draft QL dibuat: ' + nomor, id: id, nomor: nomor, leadBaru: leadBaru, leadId: idLead, company: nama };
} });

/** Kirim: unggah PDF QL + DPP + PPN → status Terkirim. */
/** Penawaran RAB yang perlu approval tidak boleh dikirim sebelum disetujui. */
function cekApprovalKirim_(pen) {
  var tier = pen ? nomor_(pen.Approval_Tier_Perlu) : 0, st = pen ? teks_(pen.Approval_Status) : '';
  if (!tier || st === 'Disetujui') return;
  throw tolak_('Harga penawaran ' + pen.Nomor_QL + ' perlu approval ' + namaTingkatApr_(tier) + ' sebelum dikirim' +
    (st === 'Menunggu' ? ' (sedang menunggu keputusan).' : st === 'Ditolak' ? ' (ditolak, perbaiki harga lalu ajukan lagi).' : '. Buka penawaran lalu klik Ajukan approval.'));
}

aksi('ql.kirim', { tulis: true, roles: PERAN_QL,
  pra: function (ctx, p) {
    var q = ambilQLBoleh_(ctx, p.id), out = { urlBaru: [] }, pen = penawaranDariQL_(p.id);
    cekApprovalKirim_(pen); cekBiayaSales_(ctx.user, pen); cekIsianSurat_(pen);
    if (pen && !(p.file && p.file.data)) {                       // penawaran RAB: PDF dibuat otomatis dari isi penawaran
      if (teks_(q.Status_QL) !== 'Draft') throw tolak_('Penawaran ' + q.Nomor_QL + ' sudah berstatus ' + q.Status_QL + '.');
      cekSlot_(petaKunci_(), 'QL:' + p.id + ':DOC_QL', q.Link_PDF, ctx.user, SLOT_QL.DOC_QL.label);
      var d = pdfPenawaran_(ctx.user, pen, 'penawaran', true), fo = folderQL_(q.Nama_Perusahaan, tahunQL_(q.Nomor_QL)), fl = fo.createFile(d.blob);
      out.url = fl.getUrl(); out.folder = fo.getId(); out.urlBaru.push(out.url); out.otomatis = true;
    } else if (p.file && p.file.data) {
      cekSlot_(petaKunci_(), 'QL:' + p.id + ':DOC_QL', q.Link_PDF, ctx.user, SLOT_QL.DOC_QL.label);
      var f = folderQL_(q.Nama_Perusahaan, tahunQL_(q.Nomor_QL));
      var s = simpanBerkas_(f, p.file, q.Nomor_QL + ' - ' + q.Nama_Perusahaan + ' - ' + capWaktu_());
      out.url = s.url; out.folder = f.getId(); out.urlBaru.push(s.url);
    }
    return out;
  },
  fn: function (ctx, p) {
    var q = ambilQLBoleh_(ctx, p.id), pr = p._pra || {}, peta = petaKunci_(), pen = penawaranDariQL_(p.id);
    cekApprovalKirim_(pen); cekBiayaSales_(ctx.user, pen); cekIsianSurat_(pen);
    var dpp = angka_(p.dpp), st = teks_(p.statusPpn) || 'Belum Termasuk PPN 11%', total = totalPlusPpn_(dpp, st);
    if (pen) { dpp = nomor_(pen.DPP); st = teks_(pen.Status_PPN) || st; total = nomor_(pen.Total) || totalPlusPpn_(dpp, st); }   // nilai resmi = hasil hitung RAB
    if (!dpp) throw tolak_('Nilai DPP wajib diisi.');
    var fu = new Date(); fu.setDate(fu.getDate() + 3);
    var patch = { Nilai_DPP: dpp, Status_PPN: st, Nilai_Total: total, Status_QL: 'Terkirim', Next_Action_Date: fmtTgl_(fu), FollowUp_Count: 0,
      Catatan_FollowUp: '[' + tglIndo_() + '] Dokumen Penawaran Terkirim ke Klien.' };
    if (pr.url) {
      var k = 'QL:' + p.id + ':DOC_QL';
      if (q.Link_PDF) { var lama = q.Link_PDF; ctx.setelah.push(function () { buangBerkasUrl_(lama); }); }
      if (peta[k]) { delete peta[k]; simpanPetaKunci_(peta); }
      patch.Link_PDF = pr.url; patch.Folder_ID = pr.folder;
    }
    DB.update('Quotations', p.id, patch);
    if (pen) DB.update('Penawaran', pen.ID_Draft, { Status: 'Terkirim', Link_PDF: pr.url || pen.Link_PDF || '' });
    if (q.Lead_Cust_ID && DB.get('Leads', q.Lead_Cust_ID)) majukanLead_(q.Lead_Cust_ID, 'Penawaran ' + q.Nomor_QL + ' dikirim ke klien.');
    catat_(ctx.user.email, 'Kirim QL: ' + q.Nomor_QL + ' (DPP Rp ' + dpp.toLocaleString('id-ID') + ' | Total Rp ' + total.toLocaleString('id-ID') + ')');
    return { pesan: 'Penawaran tersimpan' + (pr.otomatis ? '. PDF dibuat otomatis dan diarsipkan ke Google Drive.' : pr.url ? ' dan PDF diarsipkan ke Google Drive.' : '.'), url: pr.url || '' };
  } });

aksi('ql.followUp', { tulis: true, roles: PERAN_QL, fn: function (ctx, p) {
  var q = ambilQLBoleh_(ctx, p.id), n = (+q.FollowUp_Count || 0) + 1;
  if (!teks_(p.catatan)) throw tolak_('Catatan follow-up wajib diisi.');
  DB.update('Quotations', p.id, { Next_Action_Date: isoTgl_(p.nextAction), FollowUp_Count: n,
    Catatan_FollowUp: catatanBaru_(q.Catatan_FollowUp, '[' + tglIndo_() + ' - Follow Up #' + n + ' oleh ' + ctx.user.nama + ']\n' + teks_(p.catatan)) });
  catat_(ctx.user.email, 'Follow Up QL #' + n + ': ' + q.Nomor_QL);
  return { pesan: 'Follow up #' + n + ' tercatat.' };
} });

aksi('ql.revisi', { tulis: true, roles: PERAN_QL, fn: function (ctx, p) {
  var q = ambilQLBoleh_(ctx, p.id), asli = String(q.Nomor_QL).split('-R')[0], ke = (+q.Revisi_Ke || 0) + 1, nomor = asli + '-R' + ke, id = idBaru_('QL');
  DB.update('Quotations', p.id, { Status_QL: 'Digantikan', Next_Action_Date: '' });
  DB.insert('Quotations', [{ QL_ID: id, Timestamp: sekarang_(), Nomor_QL: nomor, Lead_Cust_ID: q.Lead_Cust_ID, Nama_Perusahaan: q.Nama_Perusahaan, Kategori_Layanan: q.Kategori_Layanan,
    Kode_Cabang: q.Kode_Cabang, Sales_Name: ctx.user.nama, Revisi_Ke: ke, Status_QL: 'Draft', Folder_ID: q.Folder_ID, Revisi_Dari_ID: p.id, Bulan_Tutup_Buku: q.Bulan_Tutup_Buku,
    FollowUp_Count: 0, Nama_Konsultan: q.Nama_Konsultan, Rincian_Lokasi_Perusahaan: q.Rincian_Lokasi_Perusahaan, Sub_Companies_Json: q.Sub_Companies_Json,
    Nilai_DPP: q.Nilai_DPP, Status_PPN: q.Status_PPN, Nilai_Total: q.Nilai_Total, Termin_Json: q.Termin_Json || '' }]);
  if (q.Termin_Json) DB.pastikanKolom('Quotations', ['Termin_Json']);
  var rabId = salinPenawaranRevisi_(p.id, { QL_ID: id, Nomor_QL: nomor, Revisi_Ke: ke }, ctx.user);
  catat_(ctx.user.email, 'Buat Revisi QL: ' + nomor + (rabId ? ' (rincian RAB ikut disalin)' : ''));
  return { pesan: 'Draft revisi dibuat: ' + nomor, id: id, nomor: nomor, rabId: rabId || '' };
} });

aksi('ql.lost', { tulis: true, roles: PERAN_QL, fn: function (ctx, p) {
  var q = ambilQLBoleh_(ctx, p.id);
  if (!teks_(p.alasan)) throw tolak_('Alasan Lost wajib diisi.');
  DB.update('Quotations', p.id, { Status_QL: 'Lost', Alasan_Lost: teks_(p.alasan), Next_Action_Date: '' });
  var ld = q.Lead_Cust_ID && DB.get('Leads', q.Lead_Cust_ID);
  if (ld) DB.update('Leads', q.Lead_Cust_ID, { Last_FollowUp: sekarang_(), Notes: catatanBaru_(ld.Notes, '[' + tglIndo_() + '] Penawaran ' + q.Nomor_QL + ' Lost: ' + teks_(p.alasan)) });
  catat_(ctx.user.email, 'QL Lost: ' + q.Nomor_QL + ' (' + teks_(p.alasan) + ')');
  return { pesan: 'Status QL diubah menjadi Lost.' };
} });

aksi('ql.hapus', { tulis: true, roles: ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES'], fn: function (ctx, p) {
  var q = DB.get('Quotations', p.id); if (!q) throw tolak_('Data penawaran tidak ditemukan.');
  DB.hapus('Quotations', p.id);
  hapusPenawaranQL_(p.id);
  catat_(ctx.user.email, 'Delete QL (Permanen): ' + q.Nomor_QL);
  return { pesan: 'Penawaran ' + q.Nomor_QL + ' dihapus permanen.' };
} });

/**
 * DEAL (Won) & KELOLA DOKUMEN DEAL — 4 slot dokumen terkunci, kontrak berkala, skema bayar.
 * p: { id, dpp?, statusPpn?, skemaBayar, polaKontrak: SINGLE|BERKALA_1BLN|BERKALA_3BLN|BERKALA_6BLN, jumlahTahap,
 *      termin?: { ver, rows, alasan },  (susunan termin; tanpa ini, termin yang sudah ada tidak diubah)
 *      files: { DOC_QL?, DOC_PO?, DOC_SPK?, DOC_SCOPE? }, kosongkan: ['DOC_SPK'...], subText?, siklus?, rincianUji?, kelolaSaja? }
 */
aksi('ql.deal', { tulis: true, roles: PERAN_QL,
  pra: function (ctx, p) {
    var q = ambilQLBoleh_(ctx, p.id), peta = petaKunci_(), out = { urlBaru: [], url: {} }, files = p.files || {}, kos = p.kosongkan || [];
    Object.keys(SLOT_QL).forEach(function (s) {
      if ((files[s] && files[s].data) || kos.indexOf(s) > -1) cekSlot_(peta, 'QL:' + p.id + ':' + s, q[SLOT_QL[s].kolom], ctx.user, SLOT_QL[s].label);
    });
    var ada = Object.keys(files).filter(function (s) { return files[s] && files[s].data && SLOT_QL[s]; });
    if (!ada.length) return out;
    var folder; try { folder = q.Folder_ID ? DriveApp.getFolderById(q.Folder_ID) : null; } catch (e) { folder = null; }
    if (!folder || FOLDER_TAHUN_REVISI.test(folder.getName())) folder = folderQL_(q.Nama_Perusahaan, tahunQL_(q.Nomor_QL));   // folder "2026-R1" buatan versi lama tidak dipakai lagi
    out.folder = folder.getId();
    var awalan = { DOC_QL: '', DOC_PO: 'PO - ', DOC_SPK: 'SPK_KONTRAK - ', DOC_SCOPE: '[QL_APPROVE_NO_PRICE] QL_Tanpa_Nominal - ' };
    ada.forEach(function (s) {
      var r = simpanBerkas_(folder, files[s], awalan[s] + q.Nomor_QL + ' - ' + q.Nama_Perusahaan + ' - ' + capWaktu_());
      out.url[s] = r.url; out.urlBaru.push(r.url);
    });
    return out;
  },
  fn: function (ctx, p) {
    var u = ctx.user, q = ambilQLBoleh_(ctx, p.id), pr = p._pra || { url: {} }, peta = petaKunci_(), petaUbah = false, kos = p.kosongkan || [], label = [];
    var sudahWon = teks_(q.Status_QL) === 'Won' || !!p.kelolaSaja, patch = {};
    if (pr.folder && pr.folder !== q.Folder_ID) patch.Folder_ID = pr.folder;
    Object.keys(SLOT_QL).forEach(function (s) {
      var kol = SLOT_QL[s].kolom, k = 'QL:' + p.id + ':' + s, lama = q[kol];
      if (pr.url[s] || kos.indexOf(s) > -1) {
        if (lama) ctx.setelah.push(function () { buangBerkasUrl_(lama); });
        patch[kol] = pr.url[s] || '';
        if (peta[k]) { delete peta[k]; petaUbah = true; }
        label.push(SLOT_QL[s].label + (pr.url[s] ? '' : ' (dikosongkan)'));
      }
    });
    if (petaUbah) simpanPetaKunci_(peta);

    var dpp = (p.dpp !== undefined && String(p.dpp).trim() !== '') ? angka_(p.dpp) : angka_(q.Nilai_DPP);
    var st = teks_(p.statusPpn) || q.Status_PPN || 'Belum Termasuk PPN 11%', total = totalPlusPpn_(dpp, st);
    patch.Nilai_DPP = dpp; patch.Status_PPN = st; patch.Nilai_Total = total;
    // termin: susunan baru dari form, atau yang sudah ada (penawaran / Finance). Teks skema hanya ringkasannya.
    var jobs = petaJobQL_()[teks_(p.id)] || [], T = bacaTermin_(q, jobs), pen = penawaranDariQL_(p.id), qNilai = Object.assign({}, q, { Nilai_DPP: dpp, Nilai_Total: total });
    if (!T.v4 && !sudahWon && pen && teks_(pen.Termin)) T.rows = uraiTermin_(pen.Termin).rows;
    var skemaLama = !(p.termin && p.termin.rows) && !!teks_(p.skemaBayar) && !T.v4, sentuhTermin = !sudahWon || !!(p.termin && p.termin.rows) || skemaLama;
    if (p.termin && p.termin.rows) { if (gantiRencana_(T, qNilai, jobs, p.termin, u, sudahWon)) label.push('Termin pembayaran'); }
    else if (skemaLama) T.rows = uraiTermin_(p.skemaBayar).rows;                       // layar versi lama
    var skema = sentuhTermin ? teksTermin_(T.rows) : intiSkema_(q.Skema_Kontrak_Bayar) || '100% Setelah Selesai', pola = teks_(p.polaKontrak || 'SINGLE'), tahap = Math.max(1, parseInt(p.jumlahTahap, 10) || 1);
    var POLA = { BERKALA_1BLN: ['Kontrak Bulanan (1 Bulan)', 1], BERKALA_3BLN: ['Kontrak Triwulan (3 Bulan)', 3], BERKALA_6BLN: ['Kontrak Semester (6 Bulan)', 6] };
    var polaLabel = POLA[pola] ? POLA[pola][0] : 'Sekali Jalan (1x)', interval = POLA[pola] ? POLA[pola][1] : 0;
    var ringkasSkema = (!sudahWon && interval && tahap > 1) ? polaLabel + ' [Tahap 1/' + tahap + '] • ' + skema : awalanSkema_(q.Skema_Kontrak_Bayar) + skema;
    patch.Skema_Kontrak_Bayar = ringkasSkema;
    var now = new Date(), ts = sekarang_();
    if (teks_(p.tanggalWon)) {                                     // input pekerjaan lampau: tanggal Won mundur
      if (!punyaPeran_(u, PERAN_BACKDATE)) throw galat_('FORBIDDEN', 'Tanggal Won mundur hanya untuk Admin Input / Admin.');
      var dw = tglObj_(p.tanggalWon); if (!dw || dw.getTime() > Date.now() + 86400000) throw galat_('VALIDATION', 'Tanggal Won tidak valid.', { tanggalWon: 'Tanggal tidak valid.' });
      now = dw; ts = cap_(dw);
    }
    var bb = bulanBuku_(now);
    if (!sudahWon) {
      patch.Bulan_Tutup_Buku = bb; patch.Status_QL = 'Won'; patch.Next_Action_Date = ''; patch.Tanggal_Won = ts;
      if (!q.Nilai_DPP_Awal) patch.Nilai_DPP_Awal = dpp;
      if (interval && tahap > 1) patch.Catatan_Perubahan_Titik = 'Tahap 1/' + tahap + ' (' + polaLabel + ') - Masuk Buku ' + bb;
    }
    var pc = uraiPerusahaan_(q.Nama_Perusahaan, q.Nama_Konsultan || p.konsultan);
    if (pc.konsultan) patch.Nama_Konsultan = pc.konsultan;
    if (p.subText !== undefined && teks_(p.subText)) {
      var sub = uraiMultiLokasi_(p.subText, p.siklus, p.rincianUji, pc.konsultan, q.Kategori_Layanan);
      patch.Rincian_Lokasi_Perusahaan = ringkasLokasi_(sub); patch.Sub_Companies_Json = JSON.stringify(sub);
      label.push('Rincian ' + sub.length + ' lokasi/cerobong');
    }
    if (sudahWon) {
      var log = label.length ? label.join(', ') : 'Data Skema/Nilai Deal';
      patch.Catatan_FollowUp = catatanBaru_(q.Catatan_FollowUp, '[' + tglIndo_() + ' - Susulkan/Perbarui Dokumen Deal oleh ' + u.nama + ']\nDokumen diperbarui & otomatis terkunci kembali: ' + log);
    }
    var lokasiLama = lokasiQL_(q), qBaru = DB.update('Quotations', p.id, patch);
    if (sentuhTermin) { T.ver = T.ver || 1; simpanTermin_(T, qBaru, jobs); }

    // Sinkron ke Job_Tracking (slot 3) bila job sudah ada; skema bayarnya sudah diperbarui oleh simpanTermin_
    DB.all('Job_Tracking').forEach(function (j) {
      if (j.QL_ID === p.id) { if (patch.Link_QL_Tanpa_Nominal !== undefined) DB.update('Job_Tracking', j.Job_ID, { Link_QL_Tanpa_Nominal: patch.Link_QL_Tanpa_Nominal }); }
    });

    var jadwal = 0;
    if (!sudahWon) {
      if (interval && tahap > 1) {
        var dasar = String(q.Nomor_QL).replace(/-T\d+$/i, ''), baris = [];
        for (var t = 2; t <= tahap; t++) {
          var tgl = new Date(now.getFullYear(), now.getMonth() + (t - 1) * interval, now.getDate());
          var rT = T.rows.map(function (r) { return r.waktu === 'TANGGAL' && r.tgl ? Object.assign({}, r, { tgl: tambahBulan_(r.tgl, (t - 1) * interval) }) : r; });
          baris.push({ QL_ID: p.id + '-T' + t, Termin_Json: isiTermin_({ ver: 1, rows: rT, bayar: {}, log: [] }), Timestamp: ts, Nomor_QL: dasar + '-T' + t, Lead_Cust_ID: q.Lead_Cust_ID, Nama_Perusahaan: q.Nama_Perusahaan,
            Kategori_Layanan: q.Kategori_Layanan, Kode_Cabang: q.Kode_Cabang, Sales_Name: q.Sales_Name, Nilai_DPP: dpp, Status_PPN: st, Nilai_Total: total,
            Revisi_Ke: q.Revisi_Ke, Status_QL: 'Jadwal Kontrak', Link_PDF: qBaru.Link_PDF, Folder_ID: qBaru.Folder_ID, Revisi_Dari_ID: p.id, Bulan_Tutup_Buku: '-',
            Next_Action_Date: fmtTgl_(tgl), FollowUp_Count: 0, Link_SPK: qBaru.Link_SPK, Skema_Kontrak_Bayar: polaLabel + ' [Tahap ' + t + '/' + tahap + '] • ' + skema,
            Nilai_DPP_Awal: dpp, Catatan_Perubahan_Titik: 'Jadwal Kontrak Tahap ' + t + '/' + tahap + ' (Target: ' + tglIndo_(tgl) + ')', Link_QL_Tanpa_Nominal: qBaru.Link_QL_Tanpa_Nominal,
            Catatan_FollowUp: '[Jadwal Kontrak Berkala Tahap ' + t + '/' + tahap + '] Target Eksekusi / Turun PO: ' + tglIndo_(tgl) + '. Klik "Turun PO" saat PO tahap ini diterima.' });
        }
        DB.insert('Quotations', baris); jadwal = baris.length;
      }
      if (q.Lead_Cust_ID && DB.get('Leads', q.Lead_Cust_ID)) {
        DB.update('Leads', q.Lead_Cust_ID, { Status: 'Won', Date_Won: ts });
        pastikanCustomerDariLead_(DB.get('Leads', q.Lead_Cust_ID), u, { tanpaLayanan: true, kategori: kodeKategori_(q.Kategori_Layanan), nomorQl: q.Nomor_QL });
      }
    }
    sinkronWonKeCustomer_(DB.get('Quotations', p.id));
    var infoJob = '', qAkhir = DB.get('Quotations', p.id);
    if (sudahWon && patch.Sub_Companies_Json !== undefined) infoJob = sinkronLokasiBaru_(qAkhir, lokasiLama); else sinkronJobDariQL_(qAkhir);
    catat_(u.email, (sudahWon ? 'Update/Susulkan Dokumen Deal QL: ' : 'Upload PO/SPK & Won QL: ') + q.Nomor_QL + ' (' + (label.join(', ') || ringkasSkema) + ')');
    return { pesan: sudahWon ? 'Dokumen deal tersimpan, tersinkron, dan otomatis terkunci kembali.' + infoJob
      : 'Deal (Won) tersimpan dan dokumen dikunci otomatis.' + (jadwal ? ' Tahap 1 masuk buku ' + bb + ' dan ' + jadwal + ' tahap berikutnya dijadwalkan.' : '') };
  } });

/** Turun PO untuk tahap kontrak berkala (Jadwal Kontrak → Won pada bulan buku berjalan). */
aksi('ql.turunPO', { tulis: true, roles: PERAN_QL, fn: function (ctx, p) {
  var q = ambilQLBoleh_(ctx, p.id);
  if (teks_(q.Status_QL) !== 'Jadwal Kontrak') throw tolak_('Hanya tahap berstatus Jadwal Kontrak yang bisa diturunkan PO-nya.');
  var now = new Date();
  DB.update('Quotations', p.id, { Status_QL: 'Won', Tanggal_Won: sekarang_(), Bulan_Tutup_Buku: bulanBuku_(now), Next_Action_Date: '',
    Catatan_FollowUp: catatanBaru_(q.Catatan_FollowUp, '[' + tglIndo_() + '] PO tahap diterima oleh ' + ctx.user.nama + '. Masuk buku ' + bulanBuku_(now) + '.') });
  sinkronWonKeCustomer_(DB.get('Quotations', p.id));
  if (typeof sinkronJobDariQL_ === 'function') sinkronJobDariQL_(DB.get('Quotations', p.id));
  catat_(ctx.user.email, 'Turun PO Kontrak Berkala: ' + q.Nomor_QL);
  return { pesan: 'PO tahap ' + q.Nomor_QL + ' masuk buku ' + bulanBuku_(now) + '.' };
} });

/** Edit QL: nama PT, konsultan, lokasi, DPP/PPN, penyesuaian titik BAS untuk QL Won. */
aksi('ql.edit', { tulis: true, roles: PERAN_QL.concat(['FINANCE']), fn: function (ctx, p) {
  var u = ctx.user, q = DB.get('Quotations', p.id); if (!q) throw tolak_('Data penawaran tidak ditemukan.');
  var boleh = punyaPeran_(u, ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SPV', 'FINANCE']) || teks_(q.Sales_Name).toUpperCase() === String(u.nama).toUpperCase();
  if (!boleh) throw galat_('FORBIDDEN', 'Anda tidak berwenang mengedit penawaran ini.');
  var patch = {}, status = teks_(q.Status_QL), dppLama = angka_(q.Nilai_DPP), cat = '';
  if (teks_(p.company)) patch.Nama_Perusahaan = teks_(p.company);
  var pc = uraiPerusahaan_(patch.Nama_Perusahaan || q.Nama_Perusahaan, p.konsultan !== undefined ? p.konsultan : q.Nama_Konsultan);
  patch.Nama_Konsultan = pc.konsultan || '';
  if (p.subText !== undefined) {
    if (teks_(p.subText)) { var sub = uraiMultiLokasi_(p.subText, p.siklus, p.rincianUji, pc.konsultan, q.Kategori_Layanan); patch.Rincian_Lokasi_Perusahaan = ringkasLokasi_(sub); patch.Sub_Companies_Json = JSON.stringify(sub); }
    else { patch.Rincian_Lokasi_Perusahaan = ''; patch.Sub_Companies_Json = ''; }
  }
  var dpp = (p.dpp !== undefined && String(p.dpp).trim() !== '') ? angka_(p.dpp) : dppLama, st = teks_(p.statusPpn) || q.Status_PPN || 'Belum Termasuk PPN 11%';
  if (p.dpp !== undefined && String(p.dpp).trim() !== '') {
    patch.Nilai_DPP = dpp; cat = ' DPP: Rp ' + dpp.toLocaleString('id-ID');
    if (status === 'Won' && (dpp !== dppLama || teks_(p.alasanTitik))) {
      var awal = angka_(q.Nilai_DPP_Awal) || dppLama || dpp, alasan = teks_(p.alasanTitik) || 'Penyesuaian Realisasi Titik Lapangan (BAS)';
      var ringkas = 'DPP Awal Rp ' + awal.toLocaleString('id-ID') + ' -> Realisasi Rp ' + dpp.toLocaleString('id-ID') + ' (' + alasan + ')';
      patch.Nilai_DPP_Awal = awal; patch.Catatan_Perubahan_Titik = ringkas;
      patch.Catatan_FollowUp = catatanBaru_(q.Catatan_FollowUp, '[' + tglIndo_() + ' - Addendum/Realisasi Titik Lapangan oleh ' + u.nama + ']\n' + ringkas);
      DB.all('Job_Tracking').forEach(function (j) { if (j.QL_ID === p.id) DB.update('Job_Tracking', j.Job_ID, { Status_Titik_Lapangan: 'Sudah Disesuaikan di QL: ' + ringkas }); });
    }
  }
  patch.Status_PPN = st; patch.Nilai_Total = totalPlusPpn_(dpp, st);
  var lokasiLama = lokasiQL_(q), infoJob = '';
  DB.update('Quotations', p.id, patch);
  if (status === 'Won') {
    var qBaru = DB.get('Quotations', p.id); sinkronWonKeCustomer_(qBaru);
    if (patch.Sub_Companies_Json !== undefined) infoJob = sinkronLokasiBaru_(qBaru, lokasiLama); else sinkronJobDariQL_(qBaru);
  }
  catat_(u.email, 'Edit QL ' + q.Nomor_QL + ': "' + (patch.Nama_Perusahaan || q.Nama_Perusahaan) + '"' + cat + ' [Status: ' + status + ']');
  return { pesan: 'Penawaran ' + q.Nomor_QL + ' diperbarui.' + infoJob };
} });

/** Saran isian form QL: nama perusahaan (Customers + Leads, tanpa embel-embel [via]) dan nama konsultan.
 *  Dipakai autocomplete di klien (sekali muat, lalu disaring lokal → tanpa jeda saat mengetik). */
aksi('ql.saran', { cache: true, roles: PERAN_QL, fn: function (ctx) {
  var u = ctx.user, nm = String(u.nama).toUpperCase(), global = punyaPeran_(u, ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'ADMIN_SUPPORT']);
  var pt = {}, kons = {}, kontakKons = {};
  function tambahKons(k) { k = normalNamaPT_(String(k || '').replace(/[\[\]]/g, '').replace(/^via\s+/i, '')); if (k && k !== '-') kons[k.toLowerCase()] = kons[k.toLowerCase()] || k; }
  function tambah(raw, id, sumber, pemilik, konsultan, r, kontak) {
    var s = String(raw || '').trim(); if (!s) return;
    if (s.indexOf('[via ') > -1) { tambahKons(s.split('[via ')[1]); s = s.split('[via ')[0].trim(); }
    var n = normalNamaPT_(s), k = n.toLowerCase(); if (!n) return;
    var ow = teks_(pemilik);
    var milik = global || !ow || ow.toUpperCase() === nm;
    // nama kontak dan alamat hanya untuk pemilik data atau manajemen; Lead melengkapi Customer yang kosong
    var isi = function (x) { x = teks_(x); return x === '-' ? '' : x; }, lengkapi = function (o) {
      if (!milik || !o.m) return;
      kontak.concat(kontakJson_(r.Kontak_Tambahan_Json).map(function (x) { return [x.nama, x.jabatan]; })).forEach(function (x) {
        var nama = isi(x[0]), label = nama + (isi(x[1]) ? ' (' + isi(x[1]) + ')' : ''); if (!nama) return;
        o.cs = o.cs || []; if (!o.cs.some(function (y) { return y.split(' (')[0].toLowerCase() === nama.toLowerCase(); })) o.cs.push(label);
      });
      if (o.cs) o.c = o.cs[0];
      var a = isi(r.Alamat_Penagihan) || isi(r.Alamat_Site); if (a && !o.a) o.a = a;
      if (isi(konsultan) && !o.k) o.k = normalNamaPT_(konsultan);
    };
    if (pt[k]) return lengkapi(pt[k]);
    pt[k] = { n: n, id: milik ? id || '' : '', s: sumber, m: milik ? 1 : 0, o: milik ? ow : '' };   // nama pemilik lain hanya untuk peran manajemen
    lengkapi(pt[k]);
    if (konsultan) tambahKons(konsultan);
  }
  DB.all('Customers').forEach(function (r) { tambah(r.Company_Name, r.ID, 'C', r.Sales_In_Charge, r.Nama_Konsultan, r, [[r.Contact_Person_1, r.Jabatan_1], [r.Contact_Person_2, r.Jabatan_2]]);
    var nk = teks_(r.Nama_Konsultan) && normalNamaPT_(r.Nama_Konsultan).toLowerCase(), cp = teks_(r.CP_Konsultan), ow = teks_(r.Sales_In_Charge);
    if (nk && cp && cp !== '-' && (global || !ow || ow.toUpperCase() === nm)) { var kk = kontakKons[nk] = kontakKons[nk] || []; if (kk.indexOf(cp) < 0) kk.push(cp); }
  });
  DB.all('Leads').forEach(function (r) { tambah(r.Company_Name, r.ID, 'L', r.Sales_Name, '', r, [[r.Contact_Person, r.Jabatan_1], [r.Contact_Person_2, r.Jabatan_2]]); });
  DB.all('Quotations').forEach(function (r) {
    if (!r.Nama_Konsultan) return; tambahKons(r.Nama_Konsultan);
    var p = pt[(uraiPerusahaan_(r.Nama_Perusahaan, r.Nama_Konsultan).company || '').toLowerCase()]; if (p && p.m) p.k = normalNamaPT_(r.Nama_Konsultan);   // k: konsultan terakhir untuk klien ini
  });
  var daftar = Object.keys(pt).map(function (k) { return pt[k]; }).sort(function (a, b) { return a.n < b.n ? -1 : 1; });
  return { pt: daftar, kontakKons: kontakKons, kons: Object.keys(kons).map(function (k) { return kons[k]; }).sort() };
} });
