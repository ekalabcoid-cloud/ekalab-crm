/* Uji browser Fase 4a (Penawaran & RAB) dengan latensi buatan. Jalankan server-uji.js dulu. Kredensial dibaca dari /tmp (tidak dicetak). */
'use strict';
const { chromium } = require('playwright'), fs = require('fs');
const URL0 = process.env.URL_UJI || 'http://localhost:8099/', OUT = process.env.OUT || '/tmp/uji-ss';
const lama = JSON.parse(fs.readFileSync(process.env.LAMA_JSON || '/tmp/simdata/lama.json'));
const U = lama.Users, h = U[0];
const akun = p => U.slice(1).find(r => String(r[h.indexOf('Role')]).toUpperCase().trim() === p && r[h.indexOf('Password')]);
fs.mkdirSync(OUT, { recursive: true });
const ambilLog = () => fetch(URL0 + '__log').then(r => r.json());
const hasil = [], galat = [];
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  async function sesi(peran, vp, fn) {
    const c = await browser.newContext({ viewport: vp }), page = await c.newPage();
    page.on('console', m => { if (m.type() === 'error') galat.push(peran + ': ' + m.text()); });
    page.on('pageerror', e => galat.push(peran + ': ' + e));
    await page.route('**/sw.js', r => r.abort());
    const a = akun(peran);
    await page.goto(URL0); await page.waitForSelector('#login-email');
    const langkah = async (nama, aksi, tunggu) => {
      await ambilLog(); const t0 = Date.now(); await aksi();
      await tunggu().catch(async e => { await page.screenshot({ path: OUT + '/GAGAL.png', fullPage: true }); console.log('GAGAL', nama, await page.evaluate(() => location.hash)); throw e; });
      const ms = Date.now() - t0; await page.waitForTimeout(250);
      const log = await ambilLog();
      hasil.push({ peran, langkah: nama, ms, panggilan: log.length, aksi: log.map(x => x.action + (x.ok === false ? '(GAGAL)' : '')).join(' | ').slice(0, 120) });
    };
    await langkah('Login', async () => { await page.fill('#login-email', String(a[h.indexOf('Email')])); await page.fill('#login-pass', String(a[h.indexOf('Password')])); await page.click('#btn-login'); },
      () => page.waitForFunction(() => { const e = document.querySelector('#isi > .isi-hal'); return e && !e.querySelector('.rangka') && e.children.length; }, null, { timeout: 30000 }));
    await page.waitForTimeout(3500); await ambilLog();
    await fn(page, langkah);
    await c.close();
  }
  const ada = (page, sel) => () => page.waitForSelector(sel, { timeout: 30000 });

  await sesi('MANAGER_TEKNIS', { width: 1440, height: 900 }, async (page, langkah) => {
    await langkah('Buka Biaya & Harga', () => page.click('#nav [data-menu="biaya"]'), ada(page, '#isi input[data-ed]'));
    const kol = await page.$$eval('#isi thead th', t => t.map(x => x.textContent).join(','));
    hasil.push({ peran: 'MANAGER_TEKNIS', langkah: 'Kolom yang terlihat', ms: 0, panggilan: 0, aksi: kol });
    let t0 = Date.now();
    await page.selectOption('#isi select[data-f="isi"]', 'KOSONG');
    await page.waitForFunction(() => document.querySelector('#isi select[data-f="isi"]').value === 'KOSONG');
    hasil.push({ peran: 'MANAGER_TEKNIS', langkah: 'Filter "HPP belum diisi" (lokal)', ms: Date.now() - t0, panggilan: (await ambilLog()).length, aksi: (await page.textContent('#isi .kartu.isi .kecil:last-child')).trim() });
    const inp = await page.$$('#isi input[data-ed$="|hpp"]');
    await inp[0].fill('250000'); await inp[1].fill('180000');
    hasil.push({ peran: 'MANAGER_TEKNIS', langkah: 'Isi 2 HPP → bilah simpan', ms: 0, panggilan: 0, aksi: await page.textContent('#isi [data-n-ubah]') });
    await page.screenshot({ path: OUT + '/biaya-teknis.png' });
    await langkah('Simpan (1 panggilan)', () => page.click('#isi [data-aksi="simpan-biaya"]'), () => page.waitForFunction(() => document.querySelector('#isi [data-bilah]').hidden));
    await langkah('Tab Paket jasa (lokal)', () => page.click('#isi [data-pil="tab"] [data-nilai="paket"]'), ada(page, '#isi tr[data-baris^="paket|"]'));
  });
  await sesi('SUPERADMIN', { width: 1440, height: 900 }, async (page, langkah) => {
    await langkah('Buka Biaya & Harga', () => page.click('#nav [data-menu="biaya"]'), ada(page, '#isi input[data-ed]'));
    const kol = await page.$$eval('#isi thead th', t => t.map(x => x.textContent).join(','));
    hasil.push({ peran: 'SUPERADMIN', langkah: 'Kolom yang terlihat', ms: 0, panggilan: 0, aksi: kol });
    await page.fill('#isi [data-cari]', 'Sulfur'); await page.waitForTimeout(500);
    const k = await page.$eval('#isi tr[data-baris]', e => e.getAttribute('data-baris'));
    const t0 = Date.now();
    await page.fill(`#isi input[data-ed="${k}|hpp"]`, '60000');
    const bb = await page.textContent(`#isi [data-bb="${k}"]`), mg = await page.textContent(`#isi [data-mg="${k}"]`);
    hasil.push({ peran: 'SUPERADMIN', langkah: 'Ketik HPP → batas bawah & margin seketika', ms: Date.now() - t0, panggilan: 0, aksi: 'batas ' + bb + ' · margin ' + mg });
    await page.screenshot({ path: OUT + '/biaya-superadmin.png' });
    await langkah('Simpan (1 panggilan)', () => page.click('#isi [data-aksi="simpan-biaya"]'), () => page.waitForFunction(() => document.querySelector('#isi [data-bilah]').hidden));
  });
  await sesi('SUPERADMIN', { width: 390, height: 844 }, async (page, langkah) => {
    await page.click('#menu-btn, [data-aksi="menu"]').catch(() => {});
    await page.goto(URL0 + '#/biaya'); await page.waitForSelector('#isi input[data-ed]');
    const geser = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    hasil.push({ peran: 'SUPERADMIN HP', langkah: 'Biaya di HP 390px: geser horizontal', ms: 0, panggilan: 0, aksi: geser + 'px' });
    await page.screenshot({ path: OUT + '/biaya-hp.png' });
  });
  await browser.close();
  console.table(hasil);
  console.log(galat.length ? 'ERROR JS:\n' + galat.join('\n') : 'Tanpa error JS');
})().catch(e => { console.error(e); process.exit(1); });
