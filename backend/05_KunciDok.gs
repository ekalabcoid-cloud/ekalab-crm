/**
 * KUNCI DOKUMEN (🔒) & IZIN GANTI 1x PAKAI (🔓)
 * Slot berisi URL = terkunci. Ganti hanya bila ada entri APPROVED atau oleh peran approver.
 * Antrean disimpan di Pengaturan.DOC_UNLOCK_REQUESTS_JSON (kompatibel dengan CRM v3.7).
 */
var PERAN_APPROVER_DOK = ['SUPERADMIN', 'ADMIN', 'DIREKTUR', 'MANAGER_SALES', 'MANAGER_TEKNIS', 'KEPALA_CABANG', 'SPV_SALES', 'SPV'];
function approverDok_(u) { return punyaPeran_(u, PERAN_APPROVER_DOK); }

function setPengaturan_(k, v, ket) {
  if (DB.get('Pengaturan', k)) DB.update('Pengaturan', k, { Setting_Value: v });
  else DB.insert('Pengaturan', [{ Setting_Key: k, Setting_Value: v, Keterangan: ket || '' }]);
  if (_SET) _SET[k] = v;
}
function petaKunci_() { try { var o = JSON.parse(pengaturan_('DOC_UNLOCK_REQUESTS_JSON', '{}')); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function simpanPetaKunci_(m) { setPengaturan_('DOC_UNLOCK_REQUESTS_JSON', JSON.stringify(m)); }

/** Lempar galat bila slot terkunci dan user tidak berhak. Kembalikan kunci izin yang harus dikonsumsi. */
function cekSlot_(peta, kunci, urlAda, user, label) {
  if (!teks_(urlAda)) return null;
  var e = peta[kunci];
  if ((e && e.status === 'APPROVED') || approverDok_(user)) return kunci;
  throw galat_('LOCKED', '🔒 ' + (label || 'Dokumen') + ' sudah terkunci. Klik "Minta Izin Ganti File" ke SPV/Manajer terlebih dahulu.');
}

function badgeKunci_(user) {
  var peta = petaKunci_(), pending = 0, approvedSaya = 0, ql = 0, tracking = 0;
  Object.keys(peta).forEach(function (k) {
    var e = peta[k];
    if (e.status === 'PENDING') { pending++; if (e.targetType === 'QL') ql++; else tracking++; }
    if (e.status === 'APPROVED' && String(e.requesterEmail || '').toLowerCase() === user.email) approvedSaya++;
  });
  return approverDok_(user) ? { ql: ql, tracking: tracking, pending: pending, approved: approvedSaya } : { ql: 0, tracking: 0, pending: 0, approved: approvedSaya };
}

aksi('dok.kunciList', { cache: true, fn: function (ctx) {
  var peta = petaKunci_(), u = ctx.user, out = [];
  Object.keys(peta).forEach(function (k) {
    var e = peta[k];
    if (approverDok_(u) ? true : String(e.requesterEmail || '').toLowerCase() === u.email) out.push(e);
  });
  return out;
} });

aksi('dok.mintaIzin', { tulis: true, fn: function (ctx, p) {
  if (!p.targetType || !p.targetId || !p.docSlot) throw tolak_('Parameter permintaan buka kunci tidak lengkap.');
  var peta = petaKunci_(), tt = String(p.targetType).toUpperCase(), slot = String(p.docSlot).toUpperCase();
  var k = tt + ':' + teks_(p.targetId) + ':' + slot, u = ctx.user;
  peta[k] = { reqKey: k, targetType: tt, targetId: teks_(p.targetId), nomor: teks_(p.nomor || p.targetId), company: teks_(p.company || '-'),
    docSlot: slot, docLabel: teks_(p.docLabel || slot), reason: teks_(p.reason || 'Salah upload / revisi dokumen'), currentUrl: teks_(p.currentUrl),
    requestedBy: u.nama, requesterName: u.nama, requesterEmail: u.email, requesterRole: u.role, branch: u.cabang, status: 'PENDING', requestedAt: sekarang_() };
  simpanPetaKunci_(peta);
  catat_(u.email, 'Request Buka Kunci Dokumen [' + peta[k].docLabel + '] pada ' + peta[k].nomor + ' (' + peta[k].reason + ')');
  return { pesan: 'Permintaan izin ganti "' + peta[k].docLabel + '" terkirim ke SPV/Manajer.' };
} });

aksi('dok.putuskan', { tulis: true, roles: PERAN_APPROVER_DOK, fn: function (ctx, p) {
  var peta = petaKunci_(), k = teks_(p.reqKey), e = peta[k];
  if (!e) throw tolak_('Permintaan sudah diproses atau tidak ditemukan.');
  if (String(p.keputusan || 'APPROVED').toUpperCase() === 'APPROVED') {
    e.status = 'APPROVED'; e.approvedBy = ctx.user.nama; e.approvedAt = sekarang_(); peta[k] = e;
    catat_(ctx.user.email, 'Setujui Buka Kunci Dokumen (1x) [' + e.docLabel + '] ' + e.nomor);
    simpanPetaKunci_(peta);
    return { pesan: 'Kunci "' + e.docLabel + '" (' + e.nomor + ') dibuka untuk 1x unggah ulang.' };
  }
  delete peta[k]; simpanPetaKunci_(peta);
  catat_(ctx.user.email, 'Tolak Buka Kunci Dokumen [' + e.docLabel + '] ' + e.nomor);
  return { pesan: 'Permintaan ditolak; dokumen tetap terkunci.' };
} });
