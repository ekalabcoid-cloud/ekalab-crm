/* Service worker: aset statis cache-dulu + segarkan di latar. API GAS TIDAK PERNAH di-cache. */
var VERSI = 'ekl-4.0.0-f5t';
var ASET = ['./', 'index.html',
  'css/app.css?v=4.0.0-f5t',
  'js/config.js?v=4.0.0-f5t',
  'js/inti.js?v=4.0.0-f5t',
  'js/termin.js?v=4.0.0-f5t',
  'js/termin-form.js?v=4.0.0-f5t',
  'js/hal-home.js?v=4.0.0-f5t',
  'js/hal-aktivitas.js?v=4.0.0-f5t',
  'js/data-perusahaan.js?v=4.0.0-f5t',
  'js/hal-leads.js?v=4.0.0-f5t',
  'js/hal-ql.js?v=4.0.0-f5t',
  'js/hitung-rab.js?v=4.0.0-f5t',
  'js/dok-penawaran.js?v=4.0.0-f5t',
  'js/pdf-surat.js?v=4.0.0-f5t',
  'js/ops-form.js?v=4.0.0-f5t',
  'js/pertek.js?v=4.0.0-f5t',
  'js/hal-penawaran.js?v=4.0.0-f5t',
  'js/hal-biaya.js?v=4.0.0-f5t',
  'js/excel.js?v=4.0.0-f5t',
  'js/hal-master.js?v=4.0.0-f5t',
  'js/hal-customers.js?v=4.0.0-f5t',
  'js/hal-tracking.js?v=4.0.0-f5t',
  'js/grafik.js?v=4.0.0-f5t',
  'js/hal-laporan.js?v=4.0.0-f5t',
  'js/hal-analisis.js?v=4.0.0-f5t',
  'js/hal-capaian.js?v=4.0.0-f5t',
  'js/hal-parameter.js?v=4.0.0-f5t',
  'js/hal-margin.js?v=4.0.0-f5t',
  'js/hal-evaluasi.js?v=4.0.0-f5t',
  'js/hal-admin.js?v=4.0.0-f5t',
  'js/tanya-ai.js?v=4.0.0-f5t',
  'js/kompres-pdf.js?v=4.0.0-f5t',
  'img/logo-eae.svg', 'img/logo-eae.png',
  'fonts/inter-latin-400-normal.woff2',
  'fonts/inter-latin-500-normal.woff2',
  'fonts/inter-latin-600-normal.woff2',
  'fonts/inter-latin-700-normal.woff2'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(VERSI).then(function (c) { return c.addAll(ASET); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== VERSI; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;          // GAS (script.google.com) & semua POST lewat jaringan
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(function (r) { var k = r.clone(); caches.open(VERSI).then(function (c) { c.put('index.html', k); }); return r; }).catch(function () { return caches.match('index.html'); }));
    return;
  }
  e.respondWith(caches.match(e.request).then(function (hit) {
    var jar = fetch(e.request).then(function (r) { if (r.ok) { var k = r.clone(); caches.open(VERSI).then(function (c) { c.put(e.request, k); }); } return r; }).catch(function () { return hit; });
    return hit || jar;
  }));
});
