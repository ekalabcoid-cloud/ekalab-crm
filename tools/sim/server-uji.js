/* Server uji lokal: frontend statis + backend GAS di simulator, dengan latensi buatan per panggilan (meniru GAS produksi).
 * Pakai: LAMA_JSON=/tmp/simdata/lama.json LATENSI=1000 node tools/sim/server-uji.js
 * Data asli hanya dibaca dari /tmp, tidak pernah ditulis ke repo. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const S = require('./gas-sim');
const LAMA = process.env.LAMA_JSON || '/tmp/simdata/lama.json', LATENSI = +(process.env.LATENSI || 1000), PORT = +(process.env.PORT || 8099);
const FRONT = path.join(__dirname, '../../frontend');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
S.muatSpreadsheetJson('LAMAxxxxxxxxxxxxxxxxxxxxxxxxx', LAMA);
S.jalankanFungsi(ctx, 'setupAplikasi');
S.propStore().SUMBER_SPREADSHEET_ID = 'LAMAxxxxxxxxxxxxxxxxxxxxxxxxx';
S.jalankanFungsi(ctx, 'migrasiSalin');
const RABJ = process.env.RAB_JSON || '/tmp/simdata/rab.json';
if (fs.existsSync(RABJ)) { S.muatSpreadsheetJson('RABxxxxxxxxxxxxxxxxxxxxxxxxxx', RABJ); S.propStore().RAB_SUMBER_ID = 'RABxxxxxxxxxxxxxxxxxxxxxxxxxx'; S.jalankanFungsi(ctx, 'migrasiRabSalin'); }
S.resetCache();

const log = [];
global.__logUji = log;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') { log.push({ t: Date.now(), action: 'OPTIONS(preflight!)' }); res.writeHead(204, { 'Access-Control-Allow-Origin': '*' }); return res.end(); }
  if (u.pathname === '/exec' && req.method === 'POST') {
    let body = ''; req.on('data', c => body += c); req.on('end', () => {
      const r0 = S.statistik.baca, w0 = S.statistik.tulis, j = JSON.parse(body);
      const out = S.post(ctx, j.action, j.payload, j.token);
      const aksi = j.action === 'batch' ? 'batch[' + j.payload.calls.map(c => c.action).join(',') + ']' : j.action + (j.payload && j.payload._sesudah ? '+sesudah[' + j.payload._sesudah.map(x => x[0]).join(',') + ']' : '');
      log.push({ t: Date.now(), action: aksi, ok: out.ok, baca: S.statistik.baca - r0, tulis: S.statistik.tulis - w0, kb: Math.round(JSON.stringify(out).length / 1024) });
      setTimeout(() => { res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(out)); }, LATENSI);
    });
    return;
  }
  if (u.pathname === '/exec') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*' }); return res.end('{"ok":true}'); }
  if (u.pathname === '/__log') { res.writeHead(200, { 'Content-Type': 'application/json' }); const l = log.splice(0); return res.end(JSON.stringify(l)); }
  if (u.pathname === '/js/config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end("window.CONFIG={GAS_API_URL:'http://127.0.0.1:" + PORT + "/exec'};"); }
  let f = path.join(FRONT, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
  if (!f.startsWith(FRONT) || !fs.existsSync(f)) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log('Server uji siap di http://localhost:' + PORT + ' (latensi ' + LATENSI + ' ms)'));
