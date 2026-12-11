/* Uji browser Fase 3 (Laporan, Evaluasi, Admin) dengan latensi buatan. Jalankan server-uji.js dulu. Kredensial dibaca dari /tmp (tidak dicetak). */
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
      await ambilLog(); await page.evaluate(() => { const e = document.querySelector('#isi > .isi-hal'); if (e) e.setAttribute('data-lama', '1'); }); const t0 = Date.now(); await aksi(); await tunggu().catch(async e => { await page.screenshot({ path: OUT + '/GAGAL.png' }); console.log('GAGAL', nama, await page.evaluate(() => [location.hash, document.querySelector('#isi').innerHTML.slice(0, 400)])); throw e; }); const ms = Date.now() - t0; await page.waitForTimeout(300);
      const log = (await ambilLog()).filter(x => !String(x.action).startsWith('?'));
      hasil.push({ peran, langkah: nama, ms, panggilan: log.length, aksi: log.map(x => x.action + (x.ok === false ? '(GAGAL)' : '') + ' ' + x.kb + 'KB').join(' | ').slice(0, 150) });
    };
    await langkah('Login', async () => { await page.fill('#login-email', String(a[h.indexOf('Email')])); await page.fill('#login-pass', String(a[h.indexOf('Password')])); await page.click('#btn-login'); },
      () => page.waitForFunction(() => { const e = document.querySelector('#isi > .isi-hal'); return e && !e.querySelector('.rangka') && e.children.length; }, null, { timeout: 30000 }));
    await fn(page, langkah);
    await c.close();
  }
  const isi = (page, sel) => () => page.waitForSelector('#isi > .isi-hal:not(.meredup):not([data-lama]) ' + sel, { timeout: 30000 });


  const sales = akun('SALES'), namaSales = String(sales[h.indexOf('Nama')]);
  await sesi('SUPERADMIN', async (page, langkah) => {
    await page.waitForTimeout(3500); await ambilLog();
    await langkah('Buka Executive', () => page.click('#nav [data-menu="executive"]'), isi(page, '.grafik svg'));
    await page.screenshot({ path: OUT + '/f1-exec.png', fullPage: true });
    await langkah('Executive: Tahun buku', () => page.click('#isi [data-pil="periode"] [data-nilai="TAHUN"]'), isi(page, '[data-f="tahun"]'));
    await langkah('Generate SCQA', () => page.click('#isi [data-aksi="scqa"]'), () => page.waitForFunction(() => { const t = document.querySelector('#isi textarea[data-scqa="situation"]'); return t && t.value.length > 20; }, null, { timeout: 30000 }));
    const kena = await page.$('#isi .grafik .kena'); const bx = await kena.boundingBox(); await page.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await page.waitForTimeout(150);
    await page.screenshot({ path: OUT + '/f2-exec-tahun-scqa.png', fullPage: true });
    await page.click('#isi [data-tabel-g] >> nth=1'); await page.waitForTimeout(100); await page.screenshot({ path: OUT + '/f2b-tabel.png' }); await page.click('#isi [data-tabel-g] >> nth=1');
    await page.emulateMedia({ media: 'print' }); await page.waitForTimeout(200); await page.screenshot({ path: OUT + '/f3-exec-cetak.png', fullPage: true }); await page.emulateMedia({ media: 'screen' });
    await langkah('Buka Analytics', () => page.click('#nav [data-menu="analytics"]'), isi(page, '.grafik svg'));
    await page.screenshot({ path: OUT + '/f4-analytics.png', fullPage: true });
    await langkah('Analytics: tab saluran (lokal)', () => page.click('#isi [data-pil="sumber"] button >> nth=1'), () => page.waitForFunction(() => { const b = document.querySelectorAll('#isi [data-pil="sumber"] button'); return b[1] && b[1].classList.contains('aktif') && document.querySelector('#isi table'); }, null, { timeout: 30000 }));
    await langkah('Buka Leaderboard', () => page.click('#nav [data-menu="leaderboard"]'), isi(page, '.podium, .kosong'));
    await page.screenshot({ path: OUT + '/f5-leaderboard.png', fullPage: true });
    await langkah('Buka Evaluasi', () => page.click('#nav [data-menu="evaluasi"]'), isi(page, '.daftar-lipat'));
    await page.selectOption('#isi [data-f="sales"]', namaSales); await page.waitForSelector('#isi > .isi-hal:not(.meredup) .daftar-lipat');
    await page.screenshot({ path: OUT + '/f6-evaluasi.png', fullPage: true });
    await page.click('#isi [data-aksi="ai"]'); await page.waitForSelector('.modal [data-daftar-rencana]', { timeout: 30000 });
    await page.fill('.modal [name=skor]', '72'); await page.fill('.modal [name=ringkasan]', 'Aktivitas stabil\nPerlu percepat closing');
    await page.fill('.modal [data-rencana] [data-r="tindakan"]', 'Follow up 5 QL macet minggu ini'); await page.fill('.modal [data-rencana] [data-r="tenggat"]', '2026-12-18');
    await page.screenshot({ path: OUT + '/f7-eval-form.png' });
    await langkah('Simpan evaluasi', () => page.click('.modal .mf .btn.utama'), () => page.waitForSelector('.modal', { state: 'detached', timeout: 30000 }).then(isi(page, '.riwayat-eval')));
    await langkah('Buka Ownership', () => page.click('#nav [data-menu="ownership"]'), isi(page, 'table'));
    await langkah('Buka Superadmin', () => page.click('#nav [data-menu="superadmin"]'), isi(page, 'table'));
    await page.screenshot({ path: OUT + '/f8-admin-akun.png' });
    for (const t of ['HANDOVER', 'PENGATURAN', 'AI', 'LOG']) { await page.click('#isi [data-pil="tab"] [data-nilai="' + t + '"]'); await page.waitForTimeout(250); await page.screenshot({ path: OUT + '/f9-admin-' + t.toLowerCase() + '.png' }); }
    await page.click('#isi [data-pil="tab"] [data-nilai="AKUN"]'); await page.click('#isi [data-aksi="tambah"]'); await page.waitForSelector('.modal'); await page.waitForTimeout(150);
    await page.fill('.modal [name=nama]', 'Uji Browser'); await page.fill('.modal [name=email]', 'uji.browser@contoh.id'); await page.check('.modal input[value="SALES"]');
    await langkah('Tambah akun', () => page.click('.modal .mf .btn.utama'), () => page.waitForSelector('.sandi-awal', { timeout: 30000 }));
    await page.screenshot({ path: OUT + '/f10-sandi-awal.png' }); await page.click('.modal .mf .btn.utama');
    await langkah('Kembali ke Executive', () => page.click('#nav [data-menu="executive"]'), isi(page, '.grafik svg'));
    await page.click('#sidebar [data-tema]'); await page.waitForTimeout(300); await page.screenshot({ path: OUT + '/f11-exec-gelap.png', fullPage: true }); await page.click('#sidebar [data-tema]');
    await langkah('F5 di Executive', () => page.reload(), () => page.waitForSelector('#isi > .isi-hal .grafik svg', { timeout: 30000 }));
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400);
    await page.screenshot({ path: OUT + '/f12-hp-exec.png', fullPage: true });
    for (const m of ['analytics', 'leaderboard', 'evaluasi', 'superadmin']) {
      await page.evaluate(id => { location.hash = '#/' + id; }, m); await page.waitForTimeout(600);
      const g = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      hasil.push({ peran: 'SUPERADMIN', langkah: 'Geser HP ' + m, ms: g, panggilan: 0, aksi: g > 0 ? 'ADA GESER' : 'ok' });
    }
    await page.screenshot({ path: OUT + '/f13-hp-admin.png' });
  });
  await sesi('SALES', async (page, langkah) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: OUT + '/f14-sales-home.png' });
    const w = await page.$('#isi [data-aksi="rencana"]');
    hasil.push({ peran: 'SALES', langkah: 'Widget action plan di Home', ms: 0, panggilan: 0, aksi: w ? 'tampil' : 'TIDAK TAMPIL' });
    if (w) { await w.click(); await page.waitForSelector('.modal'); await page.waitForTimeout(150); await page.selectOption('.modal [name=status]', 'Sedang Berjalan'); await page.fill('.modal [name=catatan]', '2 QL sudah di-follow up');
      await langkah('Update status action plan', () => page.click('.modal .mf .btn.utama'), () => page.waitForSelector('.modal', { state: 'detached', timeout: 30000 })); }
    await langkah('Buka Leaderboard (sales)', () => page.click('#nav [data-menu="leaderboard"]'), isi(page, '.podium, .kosong'));
    await page.screenshot({ path: OUT + '/f15-sales-leaderboard.png' });
    await langkah('Buka Ownership (sales)', () => page.click('#nav [data-menu="ownership"]'), isi(page, '.alat'));
    await page.click('#isi [data-aksi="ajukan"]'); await page.waitForSelector('.modal'); await page.waitForTimeout(150); await page.fill('.modal [name=company]', 'PT Uji Alih Data');
    await langkah('Ajukan ownership', () => page.click('.modal .mf .btn.utama'), () => page.waitForSelector('.modal', { state: 'detached', timeout: 30000 }));
    const menu = await page.$$eval('#nav .menu', a => a.map(x => x.getAttribute('data-menu')).join(','));
    hasil.push({ peran: 'SALES', langkah: 'Menu sales', ms: 0, panggilan: 0, aksi: menu });
  });
  console.table(hasil);
  console.log('Galat konsol:', galat.length ? galat : 'tidak ada');
  await browser.close();
})().catch(e => { console.error(e.message.split('\n')[0]); console.table(hasil); console.log(galat); process.exit(1); });
