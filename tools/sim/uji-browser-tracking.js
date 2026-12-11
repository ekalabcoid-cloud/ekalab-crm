/* Uji browser Fase 2 (Tracking & Planner) dengan latensi buatan. Jalankan server-uji.js dulu. Kredensial dibaca dari /tmp (tidak dicetak). */
'use strict';
const { chromium } = require('playwright'), fs = require('fs');
const URL0 = process.env.URL_UJI || 'http://localhost:8099/', OUT = process.env.OUT || '/tmp/uji-ss';
const lama = JSON.parse(fs.readFileSync(process.env.LAMA_JSON || '/tmp/simdata/lama.json'));
const U = lama.Users, h = U[0];
const akun = p => U.slice(1).find(r => String(r[h.indexOf('Role')]).toUpperCase() === p);
fs.mkdirSync(OUT, { recursive: true });
const ambilLog = () => fetch(URL0 + '__log').then(r => r.json());
const hasil = [], galat = [];

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  async function sesi(peran, fn) {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await c.newPage();
    page.on('console', m => { if (m.type() === 'error') galat.push(peran + ': ' + m.text()); });
    page.on('pageerror', e => galat.push(peran + ': ' + e));
    await page.route('**/sw.js', r => r.abort());
    const a = akun(peran);
    await page.goto(URL0); await page.waitForSelector('#login-email');
    const langkah = async (nama, aksi, tunggu) => {
      await ambilLog(); const t0 = Date.now(); await aksi(); await tunggu(); const ms = Date.now() - t0; await page.waitForTimeout(300);
      const log = (await ambilLog()).filter(x => !String(x.action).startsWith('?'));
      hasil.push({ peran, langkah: nama, ms, panggilan: log.length, aksi: log.map(x => x.action + (x.ok === false ? '(GAGAL)' : '') + ' ' + x.kb + 'KB').join(' | ').slice(0, 150) });
    };
    await langkah('Login', async () => { await page.fill('#login-email', String(a[h.indexOf('Email')])); await page.fill('#login-pass', String(a[h.indexOf('Password')])); await page.click('#btn-login'); },
      () => page.waitForFunction(() => { const e = document.querySelector('#isi > .isi-hal'); return e && !e.querySelector('.rangka') && e.children.length; }, null, { timeout: 30000 }));
    await fn(page, langkah);
    await c.close();
  }
  const isi = (page, sel) => () => page.waitForSelector('#isi > .isi-hal:not(.meredup) ' + sel, { timeout: 30000 });

  await sesi('SUPERADMIN', async (page, langkah) => {
    await page.waitForTimeout(3500); await ambilLog();
    await langkah('Buka Tracking', () => page.click('#nav [data-menu="tracking"]'), isi(page, '.tahap5'));
    await page.screenshot({ path: OUT + '/t1-tracking.png' });
    await langkah('Filter tahap 1 (tanpa jaringan)', () => page.click('#isi [data-aksi="tahap"][data-id="SAMPLING"]'), isi(page, '.tahap-k.aktif'));
    await langkah('Tampilan Planner', () => page.click('#isi [data-pil="tampil"] [data-nilai="PLANNER"]'), isi(page, '.kal'));
    await page.screenshot({ path: OUT + '/t2-planner.png' });
    await page.click('#isi [data-pil="tampil"] [data-nilai="TABEL"]'); await page.waitForSelector('#isi table');
    await page.click('#isi [data-aksi="tahap"][data-id="SAMPLING"]'); await page.waitForSelector('#isi tr.klik');
    await page.click('#isi [data-aksi="cta"] >> nth=0'); await page.waitForSelector('.modal-job');
    await page.screenshot({ path: OUT + '/t3-modal-sampling.png' });
    await page.fill('.modal-job [data-panel="SAMPLING"] [name=tglRencana]', '2026-12-21');
    await page.fill('.modal-job [data-panel="SAMPLING"] [name=petugas]', 'Tim Uji Browser');
    await page.selectOption('.modal-job [data-panel="SAMPLING"] [name=stSampling]', 'Terjadwal');
    await langkah('Simpan tahap Sampling → tabel terbarui', () => page.click('.modal .mf [data-id="simpan"]'), () => page.waitForSelector('.modal', { state: 'detached', timeout: 30000 }).then(isi(page, 'table')));
    await page.click('#isi [data-aksi="tahap"][data-id="SAMPLING"]').catch(() => { });
    await page.click('#isi tr.klik >> nth=0'); await page.waitForSelector('.modal-job');
    await page.click('.modal-job [data-tab="REGISTRASI"]'); await page.waitForTimeout(200);
    await page.screenshot({ path: OUT + '/t4-modal-registrasi.png' });
    await page.click('.modal-job [data-tab="FINANCE"]'); await page.waitForTimeout(200);
    await page.screenshot({ path: OUT + '/t5-modal-finance.png' });
    await page.keyboard.press('Escape');
    await langkah('Ke Penawaran', () => page.click('#nav [data-menu="ql"]'), isi(page, 'table'));
    await langkah('Kembali ke Tracking', () => page.click('#nav [data-menu="tracking"]'), isi(page, '.tahap5'));
    await page.click('#isi [data-aksi="backdate"]'); await page.waitForSelector('.modal'); await page.screenshot({ path: OUT + '/t6-backdate.png' }); await page.keyboard.press('Escape');
    await langkah('F5 di Tracking', () => page.reload(), () => page.waitForSelector('#isi > .isi-hal .tahap5', { timeout: 30000 }));
    await page.click('#sidebar [data-tema]'); await page.waitForTimeout(300); await page.screenshot({ path: OUT + '/t7-gelap.png' }); await page.click('#sidebar [data-tema]');
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
    await page.screenshot({ path: OUT + '/t8-hp-tabel.png' });
    await page.click('#isi [data-pil="tampil"] [data-nilai="PLANNER"]'); await page.waitForSelector('#isi .kal'); await page.waitForTimeout(200);
    await page.screenshot({ path: OUT + '/t9-hp-planner.png' });
    const geser = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    hasil.push({ peran: 'SUPERADMIN', langkah: 'Geser horizontal HP', ms: geser, panggilan: 0, aksi: geser > 0 ? 'ADA GESER' : 'ok' });
  });
  await sesi('ANALIS', async (page) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: OUT + '/t10-analis-blind.png' });
    await page.click('#isi [data-aksi="tahap"][data-id="LAB"]'); await page.waitForTimeout(300);
    const r = await page.$('#isi tr.klik'); if (r) { await r.click(); await page.waitForSelector('.modal-job'); await page.screenshot({ path: OUT + '/t11-analis-modal.png' }); }
  });
  console.table(hasil);
  console.log('Galat konsol:', galat.length ? galat : 'tidak ada');
  await browser.close();
})().catch(e => { console.error(e.message.split('\n')[0]); console.table(hasil); console.log(galat); process.exit(1); });
