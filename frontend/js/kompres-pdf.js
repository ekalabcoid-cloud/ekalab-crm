/* PEKERJA KOMPRES PDF (Web Worker): merapikan struktur PDF dengan qpdf tanpa menyentuh gambar, teks, atau font (lossless).
 * Masuk: ArrayBuffer. Keluar: { ok: ArrayBuffer } bila berhasil, { ok: null } bila berkas dibiarkan apa adanya. */
importScripts('../vendor/qpdf.js?v=12.2.0');
onmessage = function (e) {
  var asli = new Uint8Array(e.data), teks = new TextDecoder('latin1').decode(asli);
  // Bertanda tangan digital atau berpassword: tidak disentuh, karena menulis ulang akan merusak tanda tangannya.
  if (teks.indexOf('%PDF-') < 0 || teks.indexOf('/ByteRange') > -1 || teks.indexOf('/Encrypt') > -1) return postMessage({ ok: null });
  var arsip = /pdfaid:part/.test(teks);                 // PDF/A: susunan objeknya dipertahankan agar tetap memenuhi standar arsip
  Module({ noInitialRun: true, locateFile: function () { return '../vendor/qpdf.wasm?v=12.2.0'; }, print: function () { }, printErr: function () { } }).then(function (m) {
    m.FS.writeFile('/a.pdf', asli);
    var kode = m.callMain(['--object-streams=' + (arsip ? 'preserve' : 'generate'), '--recompress-flate', '--compression-level=9', '/a.pdf', '/b.pdf']);
    var hasil = kode === 0 ? m.FS.readFile('/b.pdf') : null;       // kode selain 0 = PDF bermasalah: pakai berkas aslinya
    postMessage({ ok: hasil && hasil.length ? hasil.buffer : null });
  }).catch(function () { postMessage({ ok: null }); });
};
