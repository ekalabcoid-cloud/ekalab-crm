/* EXCEL — ekspor & impor .xlsx di peramban (SheetJS mini, Apache-2.0, disajikan dari repo sendiri, dimuat hanya saat dipakai). */
var Excel = {
  _janji: null,
  muat: function () {
    if (window.XLSX) return Promise.resolve();
    if (!this._janji) this._janji = new Promise(function (ok, gagal) {
      var s = document.createElement('script'); s.src = 'vendor/xlsx.mini.min.js?v=0.18.5'; s.async = true; s.onload = ok;
      s.onerror = function () { Excel._janji = null; gagal(new Error('Gagal memuat modul Excel. Periksa koneksi.')); };
      document.head.appendChild(s);
    });
    return this._janji;
  },
  /** rows: array objek; nama: nama berkas tanpa ekstensi */
  ekspor: function (rows, nama, sheet) {
    return Excel.muat().then(function () {
      var ws = XLSX.utils.json_to_sheet(rows && rows.length ? rows : [{ Info: 'Tidak ada data' }]), wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, String(sheet || 'Data').replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 30));
      XLSX.writeFile(wb, String(nama || 'data').replace(/[\\\/:*?"<>|]/g, '-') + '.xlsx');
    }).catch(function (e) { UI.galat(e); });
  },
  /** baca sheet pertama → array objek (kolom = baris judul) */
  baca: function (file) {
    return Excel.muat().then(function () { return file.arrayBuffer(); }).then(function (buf) {
      var wb = XLSX.read(buf, { type: 'array' });
      return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
    });
  }
};
