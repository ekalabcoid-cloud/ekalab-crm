/**
 * PENAWARAN BERBASIS RAB (Fase 4a)
 * Satu penawaran RAB = satu baris Quotations (nomor QL resmi) + rincian di Penawaran / Penawaran_Item / RAB.
 * Semua alur lanjutan (kirim, follow-up, revisi, Deal/Won → Customer & Tracking, Lost) tetap memakai aksi ql.*,
 * sehingga penawaran manual (unggah PDF) dan penawaran RAB tampil di daftar yang sama.
 *
 * Status Lead ikut otomatis: draft dibuat → Lead "Negotiation"; dikirim → Last_FollowUp; Lost → catatan di Lead.
 */

/**
 * Sensor hasil hitung untuk peran tanpa hak HPP. Yang dikirim hanya harga jual dan SATU batas per item (batas bawah sales).
 * Margin, penerimaan bersih, dan batas bawah sebenarnya tidak dikirim karena HPP bisa dihitung balik dari angka itu.
 */
function sensorHitung_(u, c) {
  if (lihatHpp_(u)) return c;
  c.sections.forEach(function (s) { s.items.forEach(function (it) {
    it.Harga_Batas_Bawah = it.Harga_Rekomendasi = it.Harga_Batas_Sales; it.Di_Bawah_Batas = it.Di_Bawah_Sales;
    ['HPP_Satuan', 'HPP_Manual', 'Margin_Item_Persen', 'Harga_Batas_Manajer', 'Harga_Batas_Direktur', 'Harga_Batas_Sales', 'Tier_Item'].forEach(function (k) { delete it[k]; });
    (it.params || []).forEach(function (p) { delete p.hpp; });
  }); });
  var t = c.totals, n = c.approval.bawahBatas.length;
  c.totals = { Subtotal: t.Subtotal, Diskon: t.Diskon, DPP: t.DPP, PPN: t.PPN, Total: t.Total, Tier: t.Tier, Potongan_Maks: t.Potongan_Maks };
  c.approval = { tier: t.Tier, approver: c.approval.approver, alasan: !t.Tier ? [] : [n ? n + ' item di bawah batas bawah sales' : 'Nilai penawaran di bawah batas'],
    bawahBatas: c.approval.bawahBatas.map(function (x) { return { id: x.id, deskripsi: x.deskripsi, harga: x.harga, batas: x.batas }; }) };
  c.rab = { operasional: [] };
  c.warnings = c.warnings.filter(function (w) { return w.indexOf('HPP') < 0; });
  delete c.hppKosong;
  return c;
}

function json_aman_(v, def) { if (v && typeof v === 'object') return v; try { var o = JSON.parse(String(v || '')); return o === null || o === undefined ? def : o; } catch (e) { return def; } }

/** Biaya tambahan RAB yang diisi sales: hanya barisnya sendiri (ditandai Sales), dan tidak pernah negatif supaya margin tidak bisa dinaikkan. */
function biayaSales_(rows) {
  var bulat = function (v) { return Math.max(0, nomor_(v)); };
  return (Array.isArray(rows) ? rows : []).slice(0, 50).map(function (b) {
    b = b || {};
    return { Uraian: teks_(b.Uraian).slice(0, 200), Vol: bulat(b.Vol), Stn: teks_(b.Stn).slice(0, 30), Qty: bulat(b.Qty) || 1, Stn2: teks_(b.Stn2).slice(0, 30), Harga_Satuan: bulat(b.Harga_Satuan), Sales: 1 };
  }).filter(function (b) { return b.Uraian || b.Harga_Satuan; });
}
function barisBiayaSales_(b) { return !!(b && b.Sales); }

/** Pernyataan "tidak ada biaya tambahan": dicatat dengan nama dan tanggal pertama kali dicentang, gugur bila sales mengisi biaya. */
function catatTanpaBiaya_(u, q, lama) {
  var v = q.variabel = q.variabel || {}, dulu = lama ? teks_(json_aman_(lama.Variabel_Json, {}).tanpa_biaya) : '';
  if (!v.tanpa_biaya || (q.biayaInternal || []).some(barisBiayaSales_)) delete v.tanpa_biaya;
  else v.tanpa_biaya = dulu || u.nama + ', ' + tglIndo_();
}
/** Sales harus mengisi biaya tambahan RAB atau menyatakan tidak ada, sebelum mengajukan approval atau mengirim. */
function cekBiayaSales_(u, h) {
  if (!h || lihatHpp_(u) || json_aman_(h.Variabel_Json, {}).tanpa_biaya) return;
  var rows = json_aman_(h.Biaya_Internal_Json, []).filter(barisBiayaSales_), kosong = rows.filter(function (b) { return !(nomor_(b.Vol) * nomor_(b.Harga_Satuan) > 0); });
  if (rows.length && !kosong.length) return;
  throw tolak_(rows.length ? 'Biaya tambahan "' + (kosong[0].Uraian || '-') + '" pada penawaran ' + h.Nomor_QL + ' belum ada jumlah atau harganya. Lengkapi atau hapus barisnya, lalu simpan.'
    : 'Penawaran ' + h.Nomor_QL + ': isi dulu Biaya tambahan RAB, atau centang "Tidak ada biaya tambahan", lalu simpan. Bila bagian itu belum tampil, muat ulang halaman.');
}

/** Nomor HP sales dan periode sampling tercetak di surat: wajib terisi sebelum approval dan kirim (draft boleh kosong dulu). */
function cekIsianSurat_(h) {
  if (!h) return;
  var v = json_aman_(h.Variabel_Json, {}), k = [];
  if (!/(62|0)[\s.)-]*8([\s.-]*\d){7,11}/.test(teks_(v.hp_sales))) k.push('nomor HP (mis. 0812 3456 7890)');
  if (!/[A-Za-z0-9]/.test(teks_(v.periode_sampling))) k.push('periode sampling');
  if (k.length) throw tolak_('Penawaran ' + h.Nomor_QL + ': isi dulu ' + k.join(' dan ') + ' di bagian Ketentuan, lalu simpan.');
}

/** Peran tanpa hak HPP tidak boleh mengatur fee dan biaya internal dari pimpinan: nilainya selalu dari server. Biaya tambahan dari sales sendiri diterima. */
function terapkanBiayaServer_(u, q, lama) {
  if (lihatHpp_(u)) return q;
  q.lain = lama ? json_aman_(lama.Lain_Json, []) : [];
  var biayaLama = lama ? json_aman_(lama.Biaya_Internal_Json, []) : [];                      // tanpa kiriman biaya (tampilan lama): yang tersimpan tetap utuh
  q.biayaInternal = q.biayaInternal === undefined ? biayaLama : biayaLama.filter(function (b) { return !barisBiayaSales_(b); }).concat(biayaSales_(q.biayaInternal));
  (q.sections || []).forEach(function (s) { (s.items || []).forEach(function (it) { delete it.HPP_Manual; }); });
  if (lama) {
    var hppLama = {};
    DB.all('Penawaran_Item').forEach(function (r) { if (r.ID_Draft === lama.ID_Draft) { var pj = json_aman_(r.Parameter_Json, {}); if (pj.hppManual !== undefined && pj.hppManual !== '') hppLama[r.ID_Item] = pj.hppManual; } });
    (q.sections || []).forEach(function (s) { (s.items || []).forEach(function (it) { if (it.ID_Item && hppLama[it.ID_Item] !== undefined) it.HPP_Manual = hppLama[it.ID_Item]; }); });
  }
  return q;
}

function penawaranDariQL_(qlId) { return qlId ? DB.find('Penawaran', function (r) { return r.QL_ID === qlId; }) : null; }

/** Bentuk objek editor dari baris tersimpan. */
function bacaPenawaran_(h) {
  var bag = {}, urut = [];
  DB.all('Penawaran_Item').filter(function (r) { return r.ID_Draft === h.ID_Draft; }).sort(function (a, b) { return nomor_(a.Urutan) - nomor_(b.Urutan); }).forEach(function (r) {
    var k = teks_(r.Bagian) || 'A';
    if (!bag[k]) { bag[k] = { kode: k, judul: r.Judul_Bagian || '', items: [] }; urut.push(k); }
    var pj = json_aman_(r.Parameter_Json, {}), it = { ID_Item: r.ID_Item, Tipe: r.Tipe, Kode_Matriks: r.Kode_Matriks, ID_Regulasi: r.ID_Regulasi, ID_Paket: r.ID_Paket, Kode_Komponen: r.Kode_Komponen,
      Deskripsi: r.Deskripsi, Lokasi_Titik: r.Lokasi_Titik, Qty: nomor_(r.Qty), Satuan_Qty: r.Satuan_Qty, Frek: nomor_(r.Frek), Satuan_Frek: r.Satuan_Frek, Harga_Satuan: nomor_(r.Harga_Satuan),
      Ditanggung: teks_(r.Ditanggung) === 'Y', Catatan_Item: r.Catatan_Item };
    if (r.Tipe === 'Pengujian') { it.params = (pj.params || []).map(function (p) { return { id: p.id, dipilih: p.dipilih !== false }; }); it.paramsSnapshot = pj.params || []; }
    else { if (pj.hppManual !== undefined && pj.hppManual !== '') it.HPP_Manual = pj.hppManual; if (pj.deskripsiPanjang) it.Deskripsi_Panjang = pj.deskripsiPanjang; if (pj.ops) it.Ops = pj.ops; }
    bag[k].items.push(it);
  });
  return {
    ID_Draft: h.ID_Draft, QL_ID: h.QL_ID, Nomor_QL: h.Nomor_QL, Revisi_Ke: nomor_(h.Revisi_Ke), Tanggal: h.Tanggal, Kategori_CRM: teks_(h.Kategori_CRM) || '01', Tipe_Penawaran: h.Tipe_Penawaran || 'RAB',
    Nama_Pelanggan: h.Nama_Pelanggan, Lead_Cust_ID: h.Lead_Cust_ID, Alamat: h.Alamat, Kepada_Yth: h.Kepada_Yth, Nama_Konsultan: h.Nama_Konsultan, Perihal: h.Perihal, Paragraf_Pembuka: h.Paragraf_Pembuka,
    Lokasi_Pekerjaan: h.Lokasi_Pekerjaan, Mulai: h.Mulai, Selesai: h.Selesai, Nomor_Tender: h.Nomor_Tender, Deadline_Tender: isoTgl_(h.Deadline_Tender), Termin: h.Termin, terminRows: (json_aman_((h.QL_ID && DB.get('Quotations', h.QL_ID) || {}).Termin_Json, null) || {}).rows || null,
    Diskon_Persen: nomor_(h.Diskon_Persen), Diskon_Nominal: nomor_(h.Diskon_Nominal), Status_PPN: h.Status_PPN || 'Belum Termasuk PPN 11%', PPh_Persen: h.PPh_Persen,
    lokasi: json_aman_(h.Lokasi_Perusahaan_Json, []), ketentuan: json_aman_(h.Ketentuan_Json, []), variabel: json_aman_(h.Variabel_Json, {}),
    biayaInternal: json_aman_(h.Biaya_Internal_Json, []), lain: json_aman_(h.Lain_Json, []),
    sections: urut.map(function (k) { return bag[k]; }),
    Sales_Nama: h.Sales_Nama, Level_Pembuat: levelPembuat_(h), Approval_Status: h.Approval_Status || '', Catatan_Status: h.Catatan_Status || ''
  };
}

function bolehPenawaran_(u, h) {
  if (lingkup_(u, ['FINANCE']) !== 'sendiri') {
    if (lingkup_(u, ['FINANCE']) === 'cabang' && teks_(h.Kode_Cabang).toUpperCase() !== kodeCabang_(u.cabang) && teks_(h.Sales_Nama).toUpperCase() !== String(u.nama).toUpperCase()) return false;
    return true;
  }
  return teks_(h.Sales_Nama).toUpperCase() === String(u.nama).toUpperCase() || teks_(h.Sales_Email).toLowerCase() === String(u.email).toLowerCase();
}

aksi('pen.hitung', { roles: PERAN_RAB, fn: function (ctx, p) {
  var q = p.quote || {}, lama = q.ID_Draft ? DB.get('Penawaran', q.ID_Draft) : null;
  terapkanBiayaServer_(ctx.user, q, lama); q.Level_Pembuat = lama ? levelPembuat_(lama) : levelApprover_(ctx.user);
  return sensorHitung_(ctx.user, hitungPenawaran_(q, masterRab_(), cfgRab_()));
} });

aksi('pen.get', { roles: PERAN_RAB, fn: function (ctx, p) {
  var h = p.id ? DB.get('Penawaran', p.id) : penawaranDariQL_(p.qlId);
  if (!h) throw tolak_('Penawaran RAB tidak ditemukan.');
  if (!bolehPenawaran_(ctx.user, h)) throw galat_('FORBIDDEN', 'Anda tidak berwenang membuka penawaran ini.');
  var q = bacaPenawaran_(h), ql = h.QL_ID ? DB.get('Quotations', h.QL_ID) : null;
  if (!lihatHpp_(ctx.user)) { delete q.lain; q.biayaInternal = q.biayaInternal.filter(barisBiayaSales_); q.sections.forEach(function (s) { s.items.forEach(function (it) { delete it.HPP_Manual; }); }); }
  return { quote: q, statusQL: ql ? ql.Status_QL : 'Draft', linkPdf: ql ? ql.Link_PDF : '', calc: sensorHitung_(ctx.user, hitungPenawaran_(bacaPenawaran_(h), masterRab_(), cfgRab_())) };
} });

function cekIsiPenawaran_(q) {
  if (!teks_(q.Nama_Pelanggan)) throw galat_('VALIDATION', 'Nama perusahaan wajib diisi.', { Nama_Pelanggan: 'Wajib diisi.' });
  var n = 0;
  (q.sections || []).forEach(function (s) { (s.items || []).forEach(function (it) {
    n++;
    if (!(nomor_(it.Qty) > 0) || !(nomor_(it.Frek) > 0)) throw tolak_('Qty dan frekuensi pada item "' + (it.Deskripsi || '-') + '" harus lebih dari 0.');
    if (it.Tipe === 'Pengujian' && !it.ID_Regulasi) throw tolak_('Item "' + (it.Deskripsi || '-') + '" belum memilih regulasi.');
    if (it.Tipe === 'Paket' && !it.ID_Paket) throw tolak_('Item "' + (it.Deskripsi || '-') + '" belum memilih paket jasa.');
  }); });
  if (!n) throw tolak_('Minimal 1 item pekerjaan.');
  (q.biayaInternal || []).forEach(function (b) { if (b && b.Sales && nomor_(b.Harga_Satuan) > 0 && !teks_(b.Uraian)) throw tolak_('Isi uraian untuk setiap biaya tambahan RAB.'); });
}

/** Daftar end-user (konsultan / multi cerobong) → Sub_Companies_Json Quotations. */
function lokasiKeSub_(lokasi, konsultan, kat) {
  var cm = metaSiklus_('', kat);
  return (lokasi || []).filter(function (l) { return l && teks_(l.company); }).map(function (l) {
    return { company: normalNamaPT_(l.company), stack: teks_(l.stack), konsultan: konsultan ? normalNamaPT_(konsultan) : '', layanan: teks_(l.layanan), siklusCode: cm.code, siklusLabel: cm.label };
  });
}

/** Lead terkait ikut bergerak: draft penawaran → Negotiation (kecuali sudah Won/Lost). */
function majukanLead_(leadId, catatan) {
  var l = leadId && DB.get('Leads', leadId); if (!l) return;
  var st = teks_(l.Status), patch = { Last_FollowUp: sekarang_() };
  if (['Won', 'Lost', 'Negotiation'].indexOf(st) < 0) patch.Status = 'Negotiation';
  if (catatan) patch.Notes = catatanBaru_(l.Notes, '[' + tglIndo_() + '] ' + catatan);
  DB.update('Leads', leadId, patch);
}

aksi('pen.simpan', { tulis: true, roles: PERAN_RAB, fn: function (ctx, p) {
  var u = ctx.user, q = p.quote || {}, now = new Date(), ts = sekarang_();
  cekIsiPenawaran_(q);
  var lama = q.ID_Draft ? DB.get('Penawaran', q.ID_Draft) : null;
  if (q.ID_Draft && !lama) throw tolak_('Penawaran tidak ditemukan. Muat ulang halaman.');
  if (lama && !bolehPenawaran_(u, lama)) throw galat_('FORBIDDEN', 'Anda tidak berwenang mengubah penawaran ini.');
  var ql = lama && lama.QL_ID ? DB.get('Quotations', lama.QL_ID) : null;
  if (ql && teks_(ql.Status_QL) !== 'Draft') throw tolak_('Penawaran ' + ql.Nomor_QL + ' sudah berstatus ' + ql.Status_QL + '. Buat revisi untuk mengubah isinya.');
  terapkanBiayaServer_(u, q, lama); catatTanpaBiaya_(u, q, lama); cekRekening_(q, lama); q.Level_Pembuat = lama ? levelPembuat_(lama) : levelApprover_(u);
  var rowsT = Array.isArray(q.terminRows) && q.terminRows.length ? rapikanTermin_(q.terminRows) : null;

  var c = hitungPenawaran_(q, masterRab_(), cfgRab_()), t = c.totals;
  var nama = normalNamaPT_(q.Nama_Pelanggan), kat = kodeKategori_(q.Kategori_CRM), kons = teks_(q.Nama_Konsultan) ? normalNamaPT_(q.Nama_Konsultan) : '';
  var vk = q.variabel || {};
  if (kons && vk.peran_konsultan && vk.fee_konsultan_tipe !== 'Nominal' && nomor_(vk.fee_konsultan) > 50) throw galat_('VALIDATION', 'Fee konsultan maksimal 50%. Untuk rupiah, ganti jenisnya ke Nominal.', { vFee: 'Maksimal 50%.' });
  var sub = lokasiKeSub_(q.lokasi, kons, kat), ringkas = ringkasLokasi_(sub);
  var stPpn = teks_(q.Status_PPN) || 'Belum Termasuk PPN 11%';

  if (rowsT) { var salahT = cekSusunanTermin_(rowsT, t.Total); if (salahT) throw galat_('VALIDATION', 'Termin pembayaran: ' + salahT); }

  // 1) Quotations (nomor QL resmi + Lead otomatis) — dibuat saat simpan pertama
  var qlId = lama ? lama.QL_ID : '', nomor = lama ? lama.Nomor_QL : '', leadId = lama ? lama.Lead_Cust_ID : '', leadBaru = false;
  if (!ql) {
    leadId = teks_(q.Lead_Cust_ID) || cekPemilikPT_(u, nama);
    if (q.Lead_Cust_ID) cekPemilikPT_(u, nama);
    if (!leadId) {
      leadId = idBaru_('LD'); leadBaru = true;
      DB.insert('Leads', [{ ID: leadId, Date: ts, Company_Name: nama, Source: 'Penawaran Langsung (QL)', Needs: 'Penawaran: ' + (KATEGORI[kat] || kat), Status: 'Negotiation', Last_FollowUp: ts,
        Notes: '[' + tglIndo_() + '] Auto-Generated dari Penawaran & RAB' + (ringkas ? ' | Lokasi: ' + ringkas : ''), Sales_Name: u.nama, Cabang: u.cabang }]);
      catat_(u.email, 'Auto-Create Lead: ' + nama + ' (ID: ' + leadId + ') dari Penawaran & RAB');
    }
    nomor = nomorQLBaru_(kat, kodeCabang_(u.cabang), now);
    qlId = idBaru_('QL');
    DB.insert('Quotations', [{ QL_ID: qlId, Timestamp: ts, Nomor_QL: nomor, Lead_Cust_ID: leadId, Nama_Perusahaan: nama, Kategori_Layanan: kat, Kode_Cabang: kodeCabang_(u.cabang), Sales_Name: u.nama,
      Nilai_DPP: t.DPP, Status_PPN: stPpn, Nilai_Total: t.Total, Revisi_Ke: 0, Status_QL: 'Draft', Bulan_Tutup_Buku: bulanBuku_(now), FollowUp_Count: 0, Nama_Konsultan: kons,
      Rincian_Lokasi_Perusahaan: ringkas, Sub_Companies_Json: sub.length ? JSON.stringify(sub) : '' }]);
    if (!leadBaru) majukanLead_(leadId, 'Penawaran ' + nomor + ' dibuat (Penawaran & RAB).');
    catat_(u.email, 'Create Draft QL (RAB): ' + nomor + ' untuk ' + nama);
  } else {
    DB.update('Quotations', qlId, { Nama_Perusahaan: nama, Kategori_Layanan: kat, Nilai_DPP: t.DPP, Status_PPN: stPpn, Nilai_Total: t.Total, Nama_Konsultan: kons,
      Rincian_Lokasi_Perusahaan: ringkas, Sub_Companies_Json: sub.length ? JSON.stringify(sub) : '' });
  }
  if (rowsT) {                                                          // susunan termin ikut terbawa ke Deal dan Finance
    var Tq = bacaTermin_(DB.get('Quotations', qlId), []);
    if (!Tq.v4 || !samaTermin_(Tq.rows, rowsT)) { DB.pastikanKolom('Quotations', ['Termin_Json']); DB.update('Quotations', qlId, { Termin_Json: isiTermin_({ ver: Tq.ver + 1, rows: rowsT, bayar: {}, log: [] }) }); }
  }

  // 2) Penawaran (kepala)
  var id = lama ? lama.ID_Draft : idBaru_('PNW'), status = lama ? teks_(lama.Status) || 'Draft' : 'Draft', catStatus = lama ? teks_(lama.Catatan_Status) : '';
  var apr = lama ? teks_(lama.Approval_Status) : '';
  if (apr === 'Disetujui' && (t.Tier > nomor_(lama.Approval_Tier_Perlu) || (t.Tier_Margin && t.Margin < nomor_(lama.Approval_Margin) - 0.001) || t.Potongan_Maks > nomor_(lama.Potongan_Maks_Persen) + 0.001 ||
      !hargaMasihDisetujui_(lama.ID_Draft, c.approval.bawahBatas))) {
    apr = ''; catStatus = 'Harga berubah setelah disetujui. Ajukan approval ulang.';
  }
  if (apr === 'Menunggu') { apr = ''; catStatus = 'Approval dibatalkan karena penawaran diubah. Ajukan ulang bila perlu.'; batalkanAjuan_(lama.ID_Draft, u.nama); }
  if (apr === 'Ditolak') apr = '';                                     // sudah diperbaiki: boleh diajukan lagi (catatan penolakan tetap terlihat)
  if (!t.Tier && apr !== 'Disetujui') { apr = ''; if (/approval|ditolak/i.test(catStatus)) catStatus = ''; }
  var kepala = {
    ID_Draft: id, Nomor_QL: nomor, Revisi_Ke: lama ? lama.Revisi_Ke : 0, Revisi_Dari_ID: lama ? lama.Revisi_Dari_ID : '', Tanggal: lama ? lama.Tanggal : hariIni_(), Kategori_CRM: kat,
    Kode_Cabang: lama ? lama.Kode_Cabang : kodeCabang_(u.cabang), Sales_Email: lama ? lama.Sales_Email : u.email, Sales_Nama: lama ? lama.Sales_Nama : u.nama,
    Nama_Pelanggan: nama, ID_Customer_CRM: leadId, Alamat: teks_(q.Alamat), Kepada_Yth: teks_(q.Kepada_Yth), Nama_Konsultan: kons, Lokasi_Perusahaan_Json: q.lokasi || [],
    Perihal: teks_(q.Perihal), Paragraf_Pembuka: teks_(q.Paragraf_Pembuka), Ketentuan_Json: q.ketentuan || [], Diskon_Persen: nomor_(q.Diskon_Persen), Diskon_Nominal: nomor_(q.Diskon_Nominal),
    Status_PPN: stPpn, Subtotal: t.Subtotal, DPP: t.DPP, PPN: t.PPN, Total: t.Total, Total_HPP: t.Pengeluaran, Margin_Persen: t.Margin, Status: status,
    Dibuat_Pada: lama ? lama.Dibuat_Pada : ts, Diperbarui_Pada: ts, Biaya_Internal_Json: q.biayaInternal || [], Lain_Json: q.lain || [], PPh_Persen: t.PPh_Persen,
    Lokasi_Pekerjaan: teks_(q.Lokasi_Pekerjaan), Mulai: teks_(q.Mulai), Selesai: teks_(q.Selesai), Approval_Tier_Perlu: t.Tier, Catatan_Status: catStatus, Variabel_Json: q.variabel || {},
    HPP_Kosong: c.hppKosong.length ? 'Y' : '', QL_ID: qlId, Lead_Cust_ID: leadId, Tipe_Penawaran: teks_(q.Tipe_Penawaran) === 'Tender' ? 'Tender' : 'RAB',
    Nomor_Tender: teks_(q.Nomor_Tender), Deadline_Tender: isoTgl_(q.Deadline_Tender), Termin: teks_(q.Termin),
    Potongan_Maks_Persen: t.Potongan_Maks, Approval_Status: apr
  };
  if (lama) DB.update('Penawaran', id, kepala); else DB.insert('Penawaran', [kepala]);

  // 3) Item: perbarui yang ada, tambah yang baru, hapus yang dibuang
  var adaLama = {}, dipakai = {}, urut = 0, baru = [];
  if (lama) DB.all('Penawaran_Item').forEach(function (r) { if (r.ID_Draft === id) adaLama[r.ID_Item] = 1; });
  c.sections.forEach(function (s) { s.items.forEach(function (it) {
    urut++;
    var iid = it.ID_Item && adaLama[it.ID_Item] ? it.ID_Item : 'IT-' + Utilities.getUuid().slice(0, 8).toUpperCase();
    var pj = it.Tipe === 'Pengujian' ? { params: (it.params || []).map(function (p) { return { id: p.id, dipilih: p.dipilih, nama: p.nama, satuan: p.satuan, metode: p.metode, akr: p.akr, baku: p.baku, waktu: p.waktu, urut: p.urut, dukung: p.dukung || undefined }; }),
      regJudul: it.Regulasi_Judul, regSheet: it.Regulasi_Sheet } : { hppManual: it.HPP_Manual, deskripsiPanjang: it.Deskripsi_Panjang || '', ops: it.Tipe === 'Operasional' && it.Ops ? rapiOps_(it.Ops) : undefined };
    var row = { ID_Item: iid, ID_Draft: id, Bagian: s.kode, Judul_Bagian: s.judul, Urutan: urut, Tipe: it.Tipe, Kode_Matriks: it.Kode_Matriks || '', ID_Regulasi: it.ID_Regulasi || '',
      Deskripsi: it.Deskripsi || '', Lokasi_Titik: it.Lokasi_Titik || '', Qty: it.Qty, Satuan_Qty: it.Satuan_Qty || '', Frek: it.Frek, Satuan_Frek: it.Satuan_Frek || '', Harga_Satuan: it.Harga_Satuan,
      Harga_Total: it.Harga_Total, HPP_Satuan: it.HPP_Satuan === undefined ? '' : it.HPP_Satuan, Harga_Batas_Bawah: it.Harga_Batas_Bawah, Harga_Rekomendasi: it.Harga_Rekomendasi,
      Margin_Item_Persen: it.Margin_Item_Persen, Catatan_Item: it.Catatan_Item || '', Parameter_Json: pj, ID_Paket: it.ID_Paket || '', Kode_Komponen: it.Kode_Komponen || '',
      Ditanggung: it.Ditanggung ? 'Y' : '', Status_Approval_Item: '', Harga_Standar: it.Harga_Standar || 0, Potongan_Persen: it.Potongan_Persen || 0 };
    dipakai[iid] = 1;
    if (adaLama[iid]) DB.update('Penawaran_Item', iid, row); else baru.push(row);
  }); });
  if (baru.length) DB.insert('Penawaran_Item', baru);
  Object.keys(adaLama).forEach(function (iid) { if (!dipakai[iid]) DB.hapus('Penawaran_Item', iid); });

  // 4) RAB (ringkasan + rincian)
  var rab = DB.find('RAB', function (r) { return r.ID_Draft === id; }), rRow = { ID_Draft: id, Nilai_Invoice: t.Total, PPN: t.PPN, DPP: t.DPP, PPh_Persen: t.PPh_Persen, PPh_Nominal: t.PPh,
    Penerimaan_Bersih: t.Penerimaan_Bersih, Total_Material: t.Material, Total_Operasional: t.Operasional, Total_Lain_Lain: t.Lain_Lain, Total_Pengeluaran: t.Pengeluaran, Laba: t.Laba,
    Margin_Persen: t.Margin, Lokasi: teks_(q.Lokasi_Pekerjaan), Mulai: teks_(q.Mulai), Selesai: teks_(q.Selesai), Diajukan_Oleh: u.nama, Diperbarui_Pada: ts, Detail_Json: c.rab };
  if (rab) DB.update('RAB', rab.ID_RAB, rRow); else { rRow.ID_RAB = idBaru_('RAB'); rRow.Versi = 1; DB.insert('RAB', [rRow]); }

  catat_(u.email, (lama ? 'Ubah' : 'Buat') + ' Penawaran RAB ' + nomor + ' (DPP Rp ' + t.DPP.toLocaleString('id-ID') + ')');
  return { pesan: (lama ? 'Penawaran ' + nomor + ' disimpan.' : 'Draft ' + nomor + ' dibuat.') + (leadBaru ? ' Lead baru dibuat otomatis.' : ''),
    id: id, qlId: qlId, nomor: nomor, leadBaru: leadBaru, approvalStatus: apr, catatanStatus: catStatus, calc: sensorHitung_(u, c) };
} });

/** Salin penawaran RAB saat QL direvisi (dipanggil dari ql.revisi). */
function salinPenawaranRevisi_(qlLamaId, qlBaru, u) {
  var h = penawaranDariQL_(qlLamaId); if (!h) return null;
  var id = idBaru_('PNW'), ts = sekarang_(), kepala = {};
  Object.keys(h).forEach(function (k) { if (k.charAt(0) !== '_') kepala[k] = h[k]; });
  kepala.ID_Draft = id; kepala.QL_ID = qlBaru.QL_ID; kepala.Nomor_QL = qlBaru.Nomor_QL; kepala.Revisi_Ke = qlBaru.Revisi_Ke; kepala.Revisi_Dari_ID = h.ID_Draft;
  kepala.Status = 'Draft'; kepala.Approval_Status = ''; kepala.Catatan_Status = ''; kepala.Tanggal = hariIni_(); kepala.Dibuat_Pada = ts; kepala.Diperbarui_Pada = ts; kepala.Link_PDF = ''; kepala.Link_RAB_PDF = '';
  kepala.Sales_Nama = u.nama; kepala.Sales_Email = u.email;
  var vr = json_aman_(h.Variabel_Json, {}), vb = {}; Object.keys(vr).forEach(function (k) { if (k !== 'tanpa_biaya') vb[k] = vr[k]; }); kepala.Variabel_Json = vb;   // isi revisi bisa berbeda: dinyatakan ulang
  DB.insert('Penawaran', [kepala]);
  var items = DB.all('Penawaran_Item').filter(function (r) { return r.ID_Draft === h.ID_Draft; }).map(function (r) {
    var o = {}; Object.keys(r).forEach(function (k) { if (k.charAt(0) !== '_') o[k] = r[k]; });
    o.ID_Item = 'IT-' + Utilities.getUuid().slice(0, 8).toUpperCase(); o.ID_Draft = id; o.Status_Approval_Item = ''; return o;
  });
  if (items.length) DB.insert('Penawaran_Item', items);
  var rab = DB.find('RAB', function (r) { return r.ID_Draft === h.ID_Draft; });
  if (rab) { var r2 = {}; Object.keys(rab).forEach(function (k) { if (k.charAt(0) !== '_') r2[k] = rab[k]; }); r2.ID_RAB = idBaru_('RAB'); r2.ID_Draft = id; r2.Versi = (nomor_(rab.Versi) || 1) + 1; r2.Disetujui_Oleh = ''; DB.insert('RAB', [r2]); }
  return id;
}

/** Hapus rincian RAB saat QL dihapus permanen. */
function hapusPenawaranQL_(qlId) {
  var h = penawaranDariQL_(qlId); if (!h) return;
  DB.all('Penawaran_Item').forEach(function (r) { if (r.ID_Draft === h.ID_Draft) DB.hapus('Penawaran_Item', r.ID_Item); });
  DB.all('RAB').forEach(function (r) { if (r.ID_Draft === h.ID_Draft) DB.hapus('RAB', r.ID_RAB); });
  DB.hapus('Penawaran', h.ID_Draft);
}

/** Peta QL_ID → ID_Draft untuk daftar penawaran (penanda "RAB"). Aman bila tab belum dibuat. */
function petaRabQL_() {
  var m = {};
  try { DB.all('Penawaran').forEach(function (r) { if (r.QL_ID) m[r.QL_ID] = { id: r.ID_Draft, apr: teks_(r.Approval_Status), tier: nomor_(r.Approval_Tier_Perlu), tipe: r.Tipe_Penawaran, termin: teks_(r.Termin) }; }); } catch (e) { }
  return m;
}

/* ---------------------------------------------------------------------------
 * DOKUMEN PDF (penawaran / lingkup teknis / RAB) — HTML dari 24_DokPenawaran.gs
 * ------------------------------------------------------------------------- */
var DOK_KOLOM = { penawaran: 'Link_PDF', scope: 'Link_QL_Tanpa_Nominal', rab: 'Link_RAB_PDF' };

/** Logo kop sebagai data URL (dicache 6 jam). Kosong bila LOGO_FILE_ID belum diisi atau gagal dibaca. */
function logoDataUrl_() {
  var id = idDariUrl_(pengaturan_('LOGO_FILE_ID', '')) || teks_(pengaturan_('LOGO_FILE_ID', ''));
  if (!id) return '';
  var c = CacheService.getScriptCache(), k = 'logo_' + hashPendek_(id), ada = c.get(k);
  if (ada !== null && ada !== undefined) return ada;
  var url = '';
  try { var b = DriveApp.getFileById(id).getBlob(); if (b.getBytes().length < 70000) url = 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes()); } catch (e) { }
  try { c.put(k, url, 21600); } catch (e) { }
  return url;
}

/** Rekening kantor: satu blok teks per rekening, dipisah baris kosong. */
function uraiRekening_(s) { return String(s || '').replace(/\r/g, '').split(/\n[ \t]*\n/).map(function (x) { return x.trim(); }).filter(String); }
/** Nomor-nomor di dalam teks rekening: penanda rekening yang sama walau spasi atau tanda bacanya berbeda. */
function kunciRekening_(s) { return String(s || '').replace(/\D/g, ''); }
/** Pilihan rekening di penawaran, rekening utama lebih dulu. REKENING_TEXT yang memuat beberapa rekening ikut dipecah. */
function pilihanRekening_() {
  var utama = uraiRekening_(pengaturan_('REKENING_TEXT', '')), ada = {};
  if (utama.some(function (r) { return kunciRekening_(r).length < 5; })) utama = [utama.join('\n')];   // baris kosong di tengah satu rekening
  var daftar = utama.concat(uraiRekening_(pengaturan_('REKENING_LAIN_TEXT', ''))).filter(function (r) { var k = kunciRekening_(r) || r; if (!r || ada[k]) return false; return ada[k] = true; });
  return daftar.length ? daftar : [''];
}
/** Rekening di penawaran hanya boleh dari daftar Superadmin. Kosong = rekening utama, 'SEMUA' = semua rekening. Pilihan lama yang sudah tersimpan tetap berlaku. */
function cekRekening_(q, lama) {
  var v = q.variabel || {}, r = String(v.rekening || '').replace(/\r/g, '').trim(), daftar = pilihanRekening_(), k = kunciRekening_(r);
  if (r === 'SEMUA') { v.rekening = r; return; }
  var i = daftar.indexOf(r); if (i < 0 && k.length >= 5) daftar.forEach(function (d, n) { if (i < 0 && kunciRekening_(d) === k) i = n; });
  if (!r || i === 0) { delete v.rekening; return; }
  if (i > 0) { v.rekening = daftar[i]; return; }
  if (r !== teks_((json_aman_(lama && lama.Variabel_Json, {}) || {}).rekening)) throw galat_('VALIDATION', 'Daftar rekening kantor sudah berubah. Muat ulang halaman, lalu pilih lagi rekeningnya.', { vRekening: 'Pilih ulang.' });
  v.rekening = r;
}

/* Kop surat dan tanda tangan: JPEG di folder Drive privat, diunggah Superadmin (Pengaturan sistem). */
var DOK_GAMBAR = { KOP: { kunci: 'KOP_FILE_ID', nama: 'Kop surat', maks: 400 }, TTD: { kunci: 'TTD_FILE_ID', nama: 'Tanda tangan', maks: 150 } };
function gambarDok_(jenis) {
  var id = teks_(pengaturan_(DOK_GAMBAR[jenis].kunci, '')); if (!id) return null;
  try { return DriveApp.getFileById(id).getBlob().getBytes(); } catch (e) { throw tolak_(DOK_GAMBAR[jenis].nama + ' tidak bisa dibaca dari Google Drive. Minta Superadmin mengunggahnya lagi di Pengaturan sistem.'); }
}
function byteKeBiner_(b) {
  if (!b) return '';
  for (var i = 0, o = []; i < b.length; i += 4096) o.push(String.fromCharCode.apply(null, b.slice(i, i + 4096).map(function (x) { return x & 255; })));
  return o.join('');
}
function binerKeByte_(s) { var o = new Array(s.length); for (var i = 0; i < s.length; i++) { var k = s.charCodeAt(i) & 255; o[i] = k > 127 ? k - 256 : k; } return o; }

/** Bertanda tangan hanya bila penawaran sudah (atau sedang) dikirim dan harganya tidak menunggu approval. */
function bolehTtd_(h, sedangDikirim) {
  if (nomor_(h.Approval_Tier_Perlu) && teks_(h.Approval_Status) !== 'Disetujui') return false;
  if (sedangDikirim) return true;
  var ql = h.QL_ID && DB.get('Quotations', h.QL_ID);
  return !!ql && ['', 'Draft', 'Digantikan'].indexOf(teks_(ql.Status_QL)) < 0;
}

/** Kop surat untuk pratinjau draft di browser. Tanda tangan tidak pernah dikirim sebagai gambar terpisah ke pengguna. */
aksi('dok.kop', { roles: PERAN_RAB, fn: function () { var b = gambarDok_('KOP'); return { data: b ? Utilities.base64Encode(b) : '' }; } });
/** Surat penawaran resmi (dengan tanda tangan bila sudah dikirim) untuk dilihat atau diunduh; tidak menulis apa pun. */
aksi('pen.surat', { roles: PERAN_RAB, fn: function (ctx, p) {
  var h = DB.get('Penawaran', p.id); if (!h) throw tolak_('Penawaran tidak ditemukan.');
  if (!bolehPenawaran_(ctx.user, h)) throw galat_('FORBIDDEN', 'Anda tidak berwenang atas penawaran ini.');
  var d = pdfPenawaran_(ctx.user, h, 'penawaran');
  return { data: Utilities.base64Encode(d.blob.getBytes()), nama: d.nama, ttd: d.ttd };
} });
aksi('admin.dokGambar', { roles: ['SUPERADMIN'], fn: function () {
  var o = {}; Object.keys(DOK_GAMBAR).forEach(function (j) { var b = null, galat = ''; try { b = gambarDok_(j); } catch (e) { galat = e.message; } o[j] = { data: b ? Utilities.base64Encode(b) : '', galat: galat }; });
  return o;
} });
aksi('admin.dokGambarSimpan', { tulis: true, roles: ['SUPERADMIN'],
  pra: function (ctx, p) {
    var g = DOK_GAMBAR[p.jenis]; if (!g) throw tolak_('Jenis gambar tidak dikenal.');
    if (p.hapus) return {};
    var b = Utilities.base64Decode(String(p.data || ''));
    if (!pdfJpeg_(byteKeBiner_(b))) throw tolak_('Gambar tidak bisa dipakai. Pilih berkas JPG atau PNG.');
    if (b.length > g.maks * 1024) throw tolak_('Gambar terlalu besar (maksimal ' + g.maks + ' KB).');
    var id = prop_('FOLDER_KOP_TTD_ID'), f = null;
    if (id) { try { f = DriveApp.getFolderById(id); if (f.isTrashed()) f = null; } catch (e) { f = null; } }
    if (!f) { f = DriveApp.createFolder('Ekalab CRM v4 - Kop & Tanda Tangan (jangan dibagikan)'); setProp_('FOLDER_KOP_TTD_ID', f.getId()); flushProp_(); }
    var fl = f.createFile(Utilities.newBlob(b, 'image/jpeg', g.nama + ' ' + capWaktu_() + '.jpg'));
    return { id: fl.getId(), urlBaru: [fl.getUrl()] };
  },
  fn: function (ctx, p) {
    var g = DOK_GAMBAR[p.jenis], lama = DB.get('Pengaturan', g.kunci), id = p.hapus ? '' : p._pra.id, idLama = lama && teks_(lama.Setting_Value);
    if (lama) DB.update('Pengaturan', g.kunci, { Setting_Value: id }); else DB.insert('Pengaturan', [{ Setting_Key: g.kunci, Setting_Value: id, Keterangan: g.nama + ' PDF penawaran (diunggah lewat aplikasi)' }]);
    if (idLama) ctx.setelah.push(function () { try { DriveApp.getFileById(idLama).setTrashed(true); } catch (e) { } });
    catat_(ctx.user.email, 'Superadmin ' + (p.hapus ? 'hapus ' : 'ganti ') + g.nama.toLowerCase() + ' penawaran');
    return { pesan: g.nama + (p.hapus ? ' dihapus.' : ' disimpan.') };
  } });

/** Pengaturan kop & teks dokumen. Tidak memuat rahasia; boleh dikirim ke klien untuk pratinjau. */
function dokSt_(denganLogo) {
  var st = {}, mat = {};
  ['NAMA_PERUSAHAAN', 'KOP_ALAMAT', 'KOTA_SURAT', 'PENANDATANGAN_DEFAULT', 'REKENING_TEXT', 'KONTAK_MARKETING', 'PPN_PERSEN', 'LAMA_ANALISA_HARI'].forEach(function (k) { st[k] = pengaturan_(k, ''); });
  DB.all('M_Matriks').forEach(function (r) { mat[teks_(r.Kode_Matriks)] = r.Nama_Matriks; });
  st.matriks = mat; st.REKENING_PILIHAN = pilihanRekening_(); st.SURAT = 1; st.FEE_KONSULTAN = 2; st.KOP = !!teks_(pengaturan_('KOP_FILE_ID', ''));
  var lid = idDariUrl_(pengaturan_('LOGO_FILE_ID', '')) || teks_(pengaturan_('LOGO_FILE_ID', ''));
  st.LOGO = denganLogo ? logoDataUrl_() : (lid ? 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(lid) + '&sz=w200' : '');
  return st;
}

/** Rakit PDF satu jenis dokumen dari penawaran tersimpan. */
function pdfPenawaran_(u, h, jenis, sedangDikirim) {
  if (jenis === 'rab' && !lihatHpp_(u)) throw galat_('FORBIDDEN', 'RAB lengkap hanya untuk SPV ke atas.');
  var q = bacaPenawaran_(h), c = hitungPenawaran_(bacaPenawaran_(h), masterRab_(), cfgRab_()), st = dokSt_(jenis !== 'penawaran');
  if (jenis === 'rab') { var m = /Disetujui oleh (.+)$/.exec(teks_(h.Catatan_Status)); st.approver = m ? m[1] : ''; }
  var nama = dokNamaBerkas_(jenis, q);
  if (jenis === 'penawaran') {
    var boleh = bolehTtd_(h, sedangDikirim), ttd = boleh ? byteKeBiner_(gambarDok_('TTD')) : '';
    var isi = pdfSurat_(q, c, st, { kop: byteKeBiner_(gambarDok_('KOP')), ttd: ttd, catatanTtd: boleh ? '' : CATATAN_TTD });
    return { blob: Utilities.newBlob(binerKeByte_(isi), 'application/pdf', nama), nama: nama, ttd: !!ttd };
  }
  return { blob: Utilities.newBlob(dokPenawaran_(jenis, q, c, st), 'text/html', 'dok.html').getAs('application/pdf').setName(nama), nama: nama };
}
function tahunQL_(nomor) { var t = parseInt(String(nomor || '').split('.')[5], 10); return isNaN(t) ? new Date().getFullYear() : t; }

/** Arsipkan PDF ke Drive (folder QL perusahaan/tahun) dan catat tautannya. */
aksi('pen.pdf', { tulis: true, roles: PERAN_RAB,
  pra: function (ctx, p) {
    var h = DB.get('Penawaran', p.id); if (!h) throw tolak_('Penawaran tidak ditemukan.');
    if (!bolehPenawaran_(ctx.user, h)) throw galat_('FORBIDDEN', 'Anda tidak berwenang atas penawaran ini.');
    var jenis = DOK_KOLOM[p.jenis] ? p.jenis : 'penawaran', d = pdfPenawaran_(ctx.user, h, jenis);
    var f = folderQL_(h.Nama_Pelanggan, tahunQL_(h.Nomor_QL)).createFile(d.blob);
    return { url: f.getUrl(), folder: '', jenis: jenis, nama: d.nama, urlBaru: [f.getUrl()] };
  },
  fn: function (ctx, p) {
    var h = DB.get('Penawaran', p.id), pr = p._pra, kol = DOK_KOLOM[pr.jenis], patch = {}, semula = h[kol];
    if (h[kol]) { var lama = h[kol]; ctx.setelah.push(function () { buangBerkasUrl_(lama); }); }
    patch[kol] = pr.url;
    DB.update('Penawaran', h.ID_Draft, patch);
    var ql = pr.jenis === 'penawaran' && semula && h.QL_ID && DB.get('Quotations', h.QL_ID);
    if (ql && ql.Link_PDF === semula) DB.update('Quotations', h.QL_ID, { Link_PDF: pr.url });    // daftar penawaran memakai berkas yang sama
    catat_(ctx.user.email, 'Arsip PDF ' + pr.jenis + ' ' + (h.Nomor_QL || h.ID_Draft));
    return { pesan: 'PDF diarsipkan ke Google Drive.', url: pr.url, nama: pr.nama };
  } });


/* ================================================================ APPROVAL HARGA (Fase 4b)
 * Penawaran dengan tingkat approval > 0 (margin rendah, harga sales di bawah batas bawah sales, potongan dari harga standar, atau harga item di bawah batas bawah)
 * harus diajukan dan disetujui sebelum bisa dikirim ke klien.
 *   Tingkat 1 → SPV / Kepala Cabang / Manajer Sales / Direktur.   Tingkat 1.5 → Manajer Sales / Direktur.   Tingkat 2 → Direktur (atau Superadmin).
 * Penawaran buatan SPV atau pimpinan paling rendah disetujui Manajer Sales, bukan sesama SPV (tingkatPembuat_).
 * Setelah disetujui, harga item yang di bawah batas dikunci: menurunkan harga lagi membatalkan approval.
 */
var PERAN_APR1 = ['SUPERADMIN', 'DIREKTUR', 'MANAGER_SALES', 'KEPALA_CABANG', 'SPV_SALES', 'SPV'];
var PERAN_APR_MANAJER = ['SUPERADMIN', 'DIREKTUR', 'MANAGER_SALES'], PERAN_APR2 = ['SUPERADMIN', 'DIREKTUR'];
function levelApprover_(u) { return punyaPeran_(u, PERAN_APR2) ? 2 : punyaPeran_(u, PERAN_APR_MANAJER) ? 1.5 : punyaPeran_(u, PERAN_APR1) ? 1 : 0; }
/** Tingkat approver milik pembuat penawaran (0 = sales biasa), dari peran akunnya sekarang. */
function levelPembuat_(h) {
  var em = teks_(h.Sales_Email).toLowerCase(), nm = teks_(h.Sales_Nama).toUpperCase(), semua = DB.all('Users');
  var r = (em && semua.filter(function (x) { return teks_(x.Email).toLowerCase() === em; })[0]) || (nm && semua.filter(function (x) { return teks_(x.Nama).toUpperCase() === nm; })[0]);
  return r ? levelApprover_({ roles: parsePeran_(r.Role) }) : 0;
}

/** Banyaknya penawaran yang menunggu keputusan harga dari user ini. Aturannya sama dengan pen.putuskan. */
function jumlahApprovalSaya_(u) {
  var lv = levelApprover_(u), nm = teks_(u.nama).toUpperCase(); if (!lv) return 0;
  return DB.all('Penawaran').filter(function (h) {
    if (teks_(h.Approval_Status) !== 'Menunggu') return false;
    var q = h.QL_ID ? DB.get('Quotations', h.QL_ID) : null; if (q && teks_(q.Status_QL) !== 'Draft') return false;
    if (lv < 2 && (teks_(h.Sales_Nama).toUpperCase() === nm || !bolehPenawaran_(u, h))) return false;
    return lv >= tingkatPembuat_(nomor_(h.Approval_Tier_Perlu) || 1, levelPembuat_(h));
  }).length;
}

function ajuanTerakhir_(idDraft, status) {
  var a = null;
  DB.all('Approval').forEach(function (r) { if (r.ID_Draft === idDraft && (!status || teks_(r.Status) === status) && (!a || String(r.Tanggal_Ajukan) >= String(a.Tanggal_Ajukan))) a = r; });
  return a;
}
function batalkanAjuan_(idDraft, oleh) {
  try { DB.all('Approval').forEach(function (r) { if (r.ID_Draft === idDraft && teks_(r.Status) === 'Menunggu') DB.update('Approval', r.ID_Approval, { Status: 'Dibatalkan', Catatan_Approver: 'Penawaran diubah oleh ' + oleh, Tanggal_Putus: sekarang_() }); }); } catch (e) { }
}
/** Item di bawah batas masih sama atau lebih tinggi dari harga yang disetujui? Item baru di bawah batas = belum disetujui. */
function hargaMasihDisetujui_(idDraft, bawah) {
  if (!bawah || !bawah.length) return true;
  var a = ajuanTerakhir_(idDraft, 'Disetujui');
  if (!a) return !ajuanTerakhir_(idDraft, '');                         // data migrasi (disetujui di aplikasi lama, tanpa riwayat) tetap dihormati
  var ok = {}; json_aman_(a.Keputusan_Item_Json, []).forEach(function (x) { if (x && x.id) ok[x.id] = nomor_(x.harga); });
  return bawah.every(function (b) { return b.id && ok[b.id] !== undefined && b.harga >= ok[b.id]; });
}

aksi('pen.ajukan', { tulis: true, roles: PERAN_RAB, fn: function (ctx, p) {
  var u = ctx.user, h = DB.get('Penawaran', teks_(p.id));
  if (!h) throw tolak_('Penawaran tidak ditemukan.');
  if (!bolehPenawaran_(u, h)) throw galat_('FORBIDDEN', 'Anda tidak berwenang mengajukan penawaran ini.');
  var ql = h.QL_ID ? DB.get('Quotations', h.QL_ID) : null;
  if (ql && teks_(ql.Status_QL) !== 'Draft') throw tolak_('Penawaran ' + h.Nomor_QL + ' sudah berstatus ' + ql.Status_QL + '.');
  var st = teks_(h.Approval_Status);
  if (st === 'Menunggu') throw tolak_('Penawaran ini sudah diajukan dan sedang menunggu keputusan.');
  if (st === 'Disetujui') throw tolak_('Penawaran ini sudah disetujui.');
  var c = hitungPenawaran_(bacaPenawaran_(h), masterRab_(), cfgRab_()), t = c.totals;
  if (!t.Tier) throw tolak_('Harga penawaran ini sudah memenuhi batas. Tidak perlu approval.');
  cekBiayaSales_(u, h); cekIsianSurat_(h);
  var alasan = teks_(p.alasan);
  if (!alasan) throw galat_('VALIDATION', 'Tulis alasan harga khusus ini.', { alasan: 'Wajib diisi.' });
  var ts = sekarang_(), siapa = namaTingkatApr_(t.Tier);
  DB.insert('Approval', [{ ID_Approval: idBaru_('APR'), ID_Draft: h.ID_Draft, ID_Item: '', Tingkat: t.Tier, Margin_Diminta: t.Margin, Harga_Diminta: t.DPP, Harga_Batas_Bawah: '',
    Kategori_Alasan: teks_(p.kategori), Alasan_Detail: alasan, Lampiran_URL: '', Pemohon: u.nama, Tanggal_Ajukan: ts, Status: 'Menunggu', Approver: '', Catatan_Approver: '', Tanggal_Putus: '',
    Kode_Cabang: h.Kode_Cabang, Keputusan_Item_Json: c.approval.bawahBatas, Jenis: 'Penawaran', Potongan_Persen: t.Potongan_Maks }]);
  var cat = 'Diajukan ' + u.nama + ' (' + tglIndo_() + ') ke ' + siapa + ': ' + alasan;
  DB.update('Penawaran', h.ID_Draft, { Approval_Status: 'Menunggu', Approval_Tier_Perlu: t.Tier, Catatan_Status: cat });
  catat_(u.email, 'Ajukan approval ' + h.Nomor_QL + ' ke ' + siapa + ' (' + c.approval.alasan.join('; ') + ')');
  return { pesan: 'Approval diajukan ke ' + siapa + '.', approvalStatus: 'Menunggu', catatanStatus: cat };
} });

aksi('pen.putuskan', { tulis: true, roles: PERAN_APR1, fn: function (ctx, p) {
  var u = ctx.user, h = DB.get('Penawaran', teks_(p.id));
  if (!h) throw tolak_('Penawaran tidak ditemukan.');
  if (teks_(h.Approval_Status) !== 'Menunggu') throw tolak_('Penawaran ini tidak sedang menunggu approval.');
  var a = ajuanTerakhir_(h.ID_Draft, 'Menunggu'), tier = tingkatPembuat_(nomor_(a ? a.Tingkat : h.Approval_Tier_Perlu) || 1, levelPembuat_(h)), lv = levelApprover_(u);
  if (lv < tier) throw galat_('FORBIDDEN', 'Penawaran ini perlu keputusan ' + namaTingkatApr_(tier) + '.');
  if (lv < 2 && !bolehPenawaran_(u, h)) throw galat_('FORBIDDEN', 'Penawaran ini di luar cabang Anda.');
  if (lv < 2 && teks_(h.Sales_Nama).toUpperCase() === String(u.nama).toUpperCase()) throw galat_('FORBIDDEN', 'Penawaran milik sendiri harus disetujui atasan.');
  var setuju = p.setuju === true || p.setuju === 'Y', catatan = teks_(p.catatan);
  if (!setuju && !catatan) throw galat_('VALIDATION', 'Tulis alasan penolakan agar sales bisa memperbaiki.', { catatan: 'Wajib diisi.' });
  var c = hitungPenawaran_(bacaPenawaran_(h), masterRab_(), cfgRab_()), t = c.totals, ts = sekarang_();
  if (a) DB.update('Approval', a.ID_Approval, { Status: setuju ? 'Disetujui' : 'Ditolak', Approver: u.nama, Catatan_Approver: catatan, Tanggal_Putus: ts, Keputusan_Item_Json: c.approval.bawahBatas });
  var cat = (setuju ? 'Disetujui ' : 'Ditolak ') + u.nama + ' (' + tglIndo_() + ')' + (catatan ? ': ' + catatan : '');
  var patch = { Approval_Status: setuju ? 'Disetujui' : 'Ditolak', Catatan_Status: cat };
  if (setuju) { patch.Approval_Margin = t.Margin; patch.Approval_Tier_Perlu = t.Tier; patch.Potongan_Maks_Persen = t.Potongan_Maks; }
  DB.update('Penawaran', h.ID_Draft, patch);
  catat_(u.email, (setuju ? 'Setujui' : 'Tolak') + ' approval ' + h.Nomor_QL + (catatan ? ' — ' + catatan : ''));
  return { pesan: setuju ? 'Penawaran ' + h.Nomor_QL + ' disetujui. Sales sudah bisa mengirimnya.' : 'Penawaran ' + h.Nomor_QL + ' ditolak.', approvalStatus: patch.Approval_Status, catatanStatus: cat };
} });
