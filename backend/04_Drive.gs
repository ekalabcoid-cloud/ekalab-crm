/**
 * GOOGLE DRIVE — unggah base64 ke hirarki folder arsip, buang berkas lama ke Trash.
 * Dipanggil dari tahap `pra` aksi (di luar lock).
 */
var BATAS_UNGGAH_MB = 20;

/** Ambil/buat subfolder berdasarkan nama, ID dicache 6 jam agar tidak mencari ulang. */
function bersihNamaFolder_(nama) { return String(nama || 'Tanpa Nama').replace(/[\\\/:*?"<>|]/g, '-').trim().slice(0, 120) || 'Tanpa Nama'; }
function subFolderAda_(induk, nama) { var it = induk.getFoldersByName(nama); while (it.hasNext()) { var f = it.next(); if (!f.isTrashed()) return f; } return null; }
function subFolder_(induk, nama) {
  var asli = String(nama || '').trim();                 // CRM lama memakai nama PT apa adanya, jadi folder itu dicari lebih dulu
  nama = bersihNamaFolder_(nama);
  var c = CacheService.getScriptCache(), k = 'fd_' + hashPendek_(induk.getId() + '|' + nama), id = c.get(k);
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  var f = (asli && asli !== nama && subFolderAda_(induk, asli)) || subFolderAda_(induk, nama) || induk.createFolder(nama);
  c.put(k, f.getId(), 21600);
  return f;
}
/** Nomor revisi "...2026-R1" dulu ikut menjadi nama folder tahun. Folder tahun seharusnya hanya angka. */
var FOLDER_TAHUN_REVISI = /^(20\d{2})-[RT]\d+/i;
function folderQL_(perusahaan, tahun) {
  var root = prop_('FOLDER_QL_ID');
  if (!root) throw galat_('SETUP', 'FOLDER_QL_ID belum diatur di Script Properties.');
  return subFolder_(subFolder_(DriveApp.getFolderById(root), perusahaan), String(tahun || new Date().getFullYear()));
}
/** file: { data: base64, mime, nama } → { url, id } */
function simpanBerkas_(folder, file, namaPaksa) {
  if (!file || !file.data) return null;
  var bytes = Utilities.base64Decode(String(file.data).replace(/^data:[^,]+,/, ''));
  if (bytes.length > BATAS_UNGGAH_MB * 1024 * 1024) throw tolak_('Ukuran berkas melebihi ' + BATAS_UNGGAH_MB + ' MB.');
  var ext = (String(file.nama || '').split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'pdf';
  var nama = (namaPaksa || file.nama || 'berkas') + (namaPaksa ? '.' + ext : '');
  var f = folder.createFile(Utilities.newBlob(bytes, file.mime || 'application/pdf', nama));
  return { url: f.getUrl(), id: f.getId() };
}
function idDariUrl_(url) {
  var s = String(url || ''), m = s.match(/\/d\/([A-Za-z0-9_-]{20,})/) || s.match(/[?&]id=([A-Za-z0-9_-]{20,})/);
  return m ? m[1] : '';
}
function buangBerkasUrl_(url) {
  var id = idDariUrl_(url); if (!id) return;
  try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { console.warn('Gagal membuang berkas: ' + e); }
}
function capWaktu_() { return Utilities.formatDate(new Date(), TZ, 'dd-MM-yyyy_HHmm'); }
