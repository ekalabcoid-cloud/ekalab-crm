/* Uji browser Master Data + Laporan Margin RAB dengan latensi buatan. Jalankan server-uji.js dulu. Kredensial dibaca dari /tmp (tidak dicetak). */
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
    await langkah('Buka Master Data', () => page.click('#nav [data-menu="master"]'), ada(page, '#isi .grid-master tr[data-baris]'));
    const kol = await page.$$eval('#isi .grid-master thead th', t => t.map(x => x.textContent).join(','));
    hasil.push({ peran: 'MANAGER_TEKNIS', langkah: 'Kolom Parameter', ms: 0, panggilan: 0, aksi: kol });
    let t0 = Date.now();
    await page.selectOption('#isi select[data-f="isi"]', 'HPP');
    await page.waitForFunction(() => document.querySelector('#isi select[data-f="isi"]').value === 'HPP');
    hasil.push({ peran: 'MANAGER_TEKNIS', langkah: 'Filter HPP kosong (lokal)', ms: Date.now() - t0, panggilan: (await ambilLog()).length, aksi: await page.textContent('#isi .alat .redup.kecil') });
    await page.selectOption('#isi select[data-f="isi"]', 'ALL'); await page.waitForTimeout(300);
    const sel = await page.$$('#isi .grid-master tr[data-baris] input.sel-grid[data-c="HPP"]');
    t0 = Date.now(); await sel[0].fill(String(100000 + Date.now() % 9000)); await sel[1].fill(String(200000 + Date.now() % 7000));
    hasil.push({ peran: 'MANAGER_TEKNIS', langkah: 'Ubah 2 HPP → bilah simpan', ms: Date.now() - t0, panggilan: (await ambilLog()).length, aksi: await page.textContent('#isi [data-n-ubah]') });
    await page.screenshot({ path: OUT + '/master-teknis.png' });
    await langkah('Simpan (1 panggilan)', () => page.click('#isi [data-aksi="simpan-master"]'), () => page.waitForFunction(() => document.querySelector('#isi [data-bilah]').hidden));
    await langkah('Tab Regulasi', () => page.click('#isi [data-pil="tab"] [data-nilai="M_Regulasi"]'), ada(page, '#isi [data-aksi="reg-param"]'));
    await langkah('Buka parameter regulasi', () => page.click('#isi [data-aksi="reg-param"]'), ada(page, '.modal [data-rpe] tbody tr td input'));
    const n0 = await page.$$eval('.modal [data-rpe] tbody tr', t => t.length);
    await page.click('.modal [data-naik="1"]');
    await page.fill('.modal [data-tambah]', 'oksida'); await page.waitForSelector('.saran-item', { timeout: 15000 }); await page.click('.saran-item');
    const n1 = await page.$$eval('.modal [data-rpe] tbody tr', t => t.length);
    hasil.push({ peran: 'MANAGER_TEKNIS', langkah: 'Editor regulasi: naikkan + tambah', ms: 0, panggilan: 0, aksi: n0 + ' → ' + n1 + ' parameter' });
    await page.screenshot({ path: OUT + '/master-regparam.png' });
    await langkah('Simpan parameter regulasi', () => page.click('.modal .mf [data-id="simpan"]'), () => page.waitForFunction(() => !document.querySelector('.modal')));
    await langkah('Tab Ketentuan (lihat saja)', () => page.click('#isi [data-pil="tab"] [data-nilai="M_Ketentuan"]'), ada(page, '#isi [data-pil="tab"] [data-nilai="M_Ketentuan"].aktif'));
    hasil.push({ peran: 'MANAGER_TEKNIS', langkah: 'Ketentuan bisa diubah?', ms: 0, panggilan: 0, aksi: String(await page.$$eval('#isi .grid-master .sel-grid', x => x.length)) + ' sel bisa diubah' });
  });
  if (process.env.SATU) { await browser.close(); console.table(hasil); console.log(galat.join('\n')); return; }
  await sesi('SUPERADMIN', { width: 1440, height: 900 }, async (page, langkah) => {
    await langkah('Buka Master Data', () => page.click('#nav [data-menu="master"]'), ada(page, '#isi .grid-master tr[data-baris]'));
    const kol = await page.$$eval('#isi .grid-master thead th', t => t.map(x => x.textContent).join(','));
    hasil.push({ peran: 'SUPERADMIN', langkah: 'Kolom Parameter', ms: 0, panggilan: 0, aksi: kol });
    await page.click('#isi [data-aksi="tambah-baris"]'); await page.waitForSelector('#isi tr.baris-baru');
    await page.fill('#isi tr.baris-baru [data-c="Nama_Parameter"]', 'Uji Parameter Browser'); await page.fill('#isi tr.baris-baru [data-c="HPP"]', '45000');
    await langkah('Tambah baris + simpan', () => page.click('#isi [data-aksi="simpan-master"]'), () => page.waitForFunction(() => document.querySelector('#isi [data-bilah]').hidden));
    await page.fill('#isi [data-cari]', 'Uji Parameter Browser'); await page.waitForTimeout(500);
    hasil.push({ peran: 'SUPERADMIN', langkah: 'Baris baru tampil', ms: 0, panggilan: 0, aksi: String(await page.$$eval('#isi .grid-master tr[data-baris]', t => t.length)) + ' baris' });
    const dl = page.waitForEvent('download', { timeout: 20000 });
    await page.click('#isi [data-aksi="ekspor"]'); const d = await dl; const p = OUT + '/master-ekspor.xlsx'; await d.saveAs(p);
    hasil.push({ peran: 'SUPERADMIN', langkah: 'Ekspor Excel', ms: 0, panggilan: 0, aksi: d.suggestedFilename() + ' ' + fs.statSync(p).size + ' byte' });
    await page.fill('#isi [data-cari]', ''); await page.waitForTimeout(400);
    await langkah('Laporan Margin RAB', () => page.click('#nav [data-menu="margin"]'), ada(page, '#isi .stat'));
    hasil.push({ peran: 'SUPERADMIN', langkah: 'KPI laporan', ms: 0, panggilan: 0, aksi: (await page.$$eval('#isi .stat .nilai', t => t.map(x => x.textContent).join(' | '))) });
    await page.waitForTimeout(600); await page.screenshot({ path: OUT + '/margin.png', fullPage: true });
    await langkah('Kembali ke Master (cache)', () => page.click('#nav [data-menu="master"]'), ada(page, '#isi .grid-master'));
  });
  await sesi('SALES', { width: 1440, height: 900 }, async (page, langkah) => {
    await page.click('#nav [data-menu="rab"]'); await page.waitForSelector('#isi [data-aksi="baru"]');
    await page.click('#isi [data-aksi="baru"]'); await page.waitForSelector('[data-cara="rab"]');
    await page.click('[data-cara="rab"]'); await page.waitForSelector('#isi [data-ringkas] .ed-total');
    await page.click('#isi [data-aksi="tambah-item"][data-id="0:Pengujian"]'); await page.waitForSelector('#isi [data-item="0.0"]');
    const pilih = await page.evaluate(() => { const M = Pen.E.M, rl = M.regParam[0], rg = M.regulasi.find(r => r.ID_Regulasi === rl[0]); return [rg.Kode_Matriks, rg.ID_Regulasi]; });
    await page.selectOption('#isi [data-item="0.0"] select[data-k=Kode_Matriks]', pilih[0]);
    await page.selectOption('#isi [data-item="0.0"] select[data-k=ID_Regulasi]', pilih[1], { force: true }); await page.waitForTimeout(300);
    await page.$eval('#isi [data-item="0.0"] details.ed-param', d => { d.open = true; });
    const n0 = await page.textContent('#isi [data-item="0.0"] details.ed-param summary');
    await page.click('#isi [data-aksi="param-lain"]'); await page.fill('.modal [data-cari-param]', 'logam'); await page.waitForSelector('.saran-item'); await page.click('.saran-item');
    await page.waitForTimeout(300);
    const n1 = await page.textContent('#isi [data-item="0.0"] details.ed-param summary');
    hasil.push({ peran: 'SALES', langkah: 'Tambah parameter lain (lokal)', ms: 0, panggilan: (await ambilLog()).length, aksi: n0 + ' → ' + n1 });
    await page.click('#isi [data-aksi="param-usul"]');
    await page.fill('.modal [name=nama]', 'Parameter Usulan Browser'); await page.fill('.modal [name=satuan]', 'mg/L'); await page.fill('.modal [name=harga]', '150000');
    await langkah('Usulkan parameter baru', () => page.click('.modal .mf .btn.utama'), () => page.waitForFunction(() => !document.querySelector('.modal')));
    const n2 = await page.textContent('#isi [data-item="0.0"] details.ed-param summary');
    const lenc = await page.$$eval('#isi [data-item="0.0"] .lencana', t => t.map(x => x.textContent).filter(x => /usulan|tambahan/.test(x)).join(', '));
    hasil.push({ peran: 'SALES', langkah: 'Parameter usulan masuk item', ms: 0, panggilan: 0, aksi: n2 + ' · ' + lenc });
    await page.screenshot({ path: OUT + '/editor-usulan.png', fullPage: false });
  });
  await sesi('SUPERADMIN', { width: 390, height: 844 }, async (page, langkah) => {
    for (const r of ['master', 'margin']) {
      await page.goto(URL0 + '#/' + r); await page.waitForSelector(r === 'master' ? '#isi .grid-master' : '#isi .stat'); await page.waitForTimeout(500);
      const geser = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      hasil.push({ peran: 'SUPERADMIN HP', langkah: r + ' di HP 390px: geser horizontal', ms: 0, panggilan: 0, aksi: geser + 'px' });
      await page.screenshot({ path: OUT + '/' + r + '-hp.png' });
    }
  });
  await browser.close();
  console.table(hasil);
  console.log(galat.length ? 'ERROR JS:\n' + galat.join('\n') : 'Tanpa error JS');
})().catch(e => { console.error(e); process.exit(1); });
