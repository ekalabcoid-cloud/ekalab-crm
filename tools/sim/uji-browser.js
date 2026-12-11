/* Uji browser Fase 1 dengan latensi buatan (anggaran gas-scale-turbo2 §5).
 * Jalankan server-uji.js dulu. Kredensial uji dibaca dari data lokal /tmp (tidak dicetak). */
'use strict';
const { chromium } = require('playwright'), fs = require('fs');
const URL0 = process.env.URL_UJI || 'http://localhost:8099/', OUT = process.env.OUT || '/tmp/uji-ss';
const lama = JSON.parse(fs.readFileSync(process.env.LAMA_JSON || '/tmp/simdata/lama.json'));
const U = lama.Users, h = U[0], peran = process.env.PERAN || 'SUPERADMIN';
const akun = U.slice(1).find(r => String(r[h.indexOf('Role')]).toUpperCase() === peran.toUpperCase());
fs.mkdirSync(OUT, { recursive: true });
const ambilLog = () => fetch(URL0 + '__log').then(r => r.json());
const hasil = [];

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  global.__b = browser;
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const galat = [];
  page.on('console', m => { if (m.type() === 'error') galat.push(m.text()); });
  page.on('pageerror', e => galat.push(String(e)));
  await page.route('**/sw.js', r => r.abort());

  async function langkah(nama, fn, tunggu) {
    await ambilLog();
    const t0 = Date.now(); await fn(); await tunggu(); const ms = Date.now() - t0;
    await page.waitForTimeout(300);
    const log = (await ambilLog()).filter(x => !String(x.action).startsWith('?'));
    hasil.push({ langkah: nama, ms, panggilan: log.length, aksi: log.map(x => x.action + (x.ok === false ? '(GAGAL)' : '') + ' baca=' + x.baca + ' ' + x.kb + 'KB').join(' | ') });
  }
  const isiAda = sel => () => page.waitForSelector('#isi > .isi-hal:not(.meredup) ' + sel, { timeout: 30000 });

  await page.goto(URL0); await page.waitForSelector('#login-email');
  await langkah('Login → Home', async () => { await page.fill('#login-email', String(akun[h.indexOf('Email')])); await page.fill('#login-pass', String(akun[h.indexOf('Password')])); await page.click('#btn-login'); },
    () => page.waitForSelector('#isi .hero, #isi .alat', { timeout: 30000 }));
  await page.screenshot({ path: OUT + '/1-home.png', fullPage: false });
  await page.waitForTimeout(3500);   // prefetch saat idle
  await ambilLog();
  for (const [id, sel] of [['aktivitas', 'table'], ['leads', 'table'], ['ql', 'table'], ['customers', 'table']]) {
    await langkah('Buka menu ' + id, () => page.click('#nav [data-menu="' + id + '"]'), isiAda(sel));
    await page.screenshot({ path: OUT + '/2-' + id + '.png' });
  }
  await langkah('Kembali ke Home (sudah pernah dibuka)', () => page.click('#nav [data-menu="home"]'), isiAda('.hero'));
  await langkah('Kembali ke Penawaran', () => page.click('#nav [data-menu="ql"]'), isiAda('table'));

  // tulis: catat aktivitas (1 panggilan tulis + baca halaman sekaligus)
  await page.click('#nav [data-menu="aktivitas"]'); await page.waitForFunction(() => /Aktivitas/.test(document.querySelector('#judul-hal').textContent) && document.querySelector('#isi > .isi-hal [data-aksi="baru"]'));
  await page.waitForTimeout(200);
  await page.click('#isi [data-aksi="baru"]'); await page.waitForSelector('.modal [name=target]');
  console.log('jumlah modal terbuka:', await page.$$eval('.modal', x => x.length));
  await page.fill('.modal [name=target]', 'PT Uji Browser Sejahtera ' + Date.now()); await page.fill('.modal [name=hp]', '081200000' + Math.floor(Math.random() * 999));
  page.on('dialog', d => d.dismiss());
  setTimeout(() => page.screenshot({ path: OUT + '/x-gagal.png' }).catch(() => { }), 8000);
  await langkah('Simpan aktivitas → daftar terbarui', () => page.click('.modal .mf .btn.utama'), () => page.waitForSelector('.modal', { state: 'detached', timeout: 30000 }).then(() => page.waitForSelector('#isi > .isi-hal:not(.meredup) table')));
  await page.waitForTimeout(500);

  // detail modal QL & customer
  await page.click('#nav [data-menu="customers"]'); await page.waitForSelector('#isi tr.klik');
  await page.click('#isi tr.klik >> nth=0'); await page.waitForSelector('.modal'); await page.screenshot({ path: OUT + '/3-detail-customer.png' }); await page.keyboard.press('Escape');
  await page.click('#nav [data-menu="ql"]'); await page.waitForSelector('#isi tr.klik');
  const tombolDeal = await page.$('#isi [data-aksi="deal"]');
  if (tombolDeal) { await tombolDeal.click(); await page.waitForSelector('.modal'); await page.screenshot({ path: OUT + '/3-deal.png' }); await page.keyboard.press('Escape'); }

  await langkah('F5 (muat ulang tab)', () => page.reload(), () => page.waitForSelector('#isi > .isi-hal table', { timeout: 30000 }));
  await page.waitForTimeout(1500); await ambilLog();
  await page.click('#sidebar [data-tema]'); await page.click('#nav [data-menu="home"]'); await page.waitForSelector('#isi .hero'); await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '/4-home-gelap.png' });
  await page.click('#sidebar [data-tema]');
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '/5-hp-home.png' });
  await page.click('#nav [data-menu="leads"]', { force: true }).catch(() => { }); await page.evaluate(() => { location.hash = '#/leads'; }); await page.waitForSelector('#isi table'); await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '/5-hp-leads.png' });

  console.table(hasil);
  console.log('Galat konsol:', galat.length ? galat : 'tidak ada');
  await browser.close();
})().catch(async e => { console.error(e.message.split('\n')[0]); console.table(hasil); try { const p = (await (global.__b || {}).pages?.()) } catch (x) { } process.exit(1); });
