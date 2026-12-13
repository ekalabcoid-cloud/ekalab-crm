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

  await sesi('SALES', { width: 1440, height: 900 }, async (page, langkah) => {
    await langkah('Buka Penawaran & RAB', () => page.click('#nav [data-menu="rab"]'), ada(page, '#isi [data-aksi="baru"]'));
    await page.click('#isi [data-aksi="baru"]'); await page.waitForSelector('[data-cara="rab"]');
    await langkah('Pilih "Dengan RAB" → editor', () => page.click('[data-cara="rab"]'), ada(page, '#isi [data-ringkas] .ed-total'));
    await page.fill('#isi [name=company]', 'PT Uji Browser Rab'); await page.keyboard.press('Escape');
    await page.fill('#isi [name=konsultan]', 'PT Konsultan Browser');
    await page.click('#isi [data-aksi="tempel-lokasi"]'); await page.fill('.modal [name=daftar]', 'PT End User A (S-01)\nPT End User A (S-02)\nPT End User B (Boiler 1)');
    await page.click('.modal .mf .btn.utama');
    await langkah('Tambah item pengujian', () => page.click('#isi [data-aksi="tambah-item"][data-id="0:Pengujian"]'), ada(page, '#isi [data-item="0.0"]'));
    const pilih = await page.evaluate(() => { const M = Pen.E.M, ber = {}; M.parameter.forEach(p => { if (p.Harga_Standar > 0) ber[p.ID_Parameter] = 1; });
      const rl = M.regParam.find(x => ber[x[1]]); const rg = M.regulasi.find(r => r.ID_Regulasi === rl[0]); return [rg.Kode_Matriks, rg.ID_Regulasi]; });
    await page.selectOption('#isi [data-item="0.0"] select[data-k=Kode_Matriks]', pilih[0]);
    const reg = pilih[1];
    await langkah('Pilih regulasi → parameter & harga (lokal)', () => page.selectOption('#isi [data-item="0.0"] select[data-k=ID_Regulasi]', reg), () => page.waitForFunction(() => /Rp [1-9]/.test(document.querySelector('[data-total="0.0"]').textContent)));
    await page.fill('#isi [data-item="0.0"] input[data-k=Qty]', '3');
    const t0 = Date.now(); const totalAwal = await page.textContent('[data-total="0.0"]');
    await page.fill('#isi [data-item="0.0"] input[data-k=Harga_Satuan]', '100000');
    const total = await page.textContent('[data-total="0.0"]');
    hasil.push({ peran: 'SALES', langkah: 'Ubah harga → jumlah & potongan diperbarui', ms: Date.now() - t0, panggilan: 0, aksi: totalAwal + ' → ' + total });
    await page.click('#isi [data-aksi="tambah-item"][data-id="0:Paket"]');
    await page.selectOption('#isi [data-item="0.1"] select[data-k=ID_Paket]', 'PJ-RCA');
    const qtyStack = await page.inputValue('#isi [data-item="0.1"] input[data-k=Qty]');
    hasil.push({ peran: 'SALES', langkah: 'Paket bersatuan Stack → qty = jumlah cerobong', ms: 0, panggilan: 0, aksi: 'qty ' + qtyStack });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: OUT + '/f4-editor.png', fullPage: true });
    await langkah('Simpan draft (1 panggilan)', () => page.click('#isi [data-aksi="simpan"]'), () => page.waitForFunction(() => /QL\.\d\d\./.test(document.querySelector('#isi .ed-atas').textContent), null, { timeout: 30000 }));
    const nomor = await page.$eval('#isi .ed-atas .mono', e => e.textContent);
    hasil.push({ peran: 'SALES', langkah: 'Nomor QL terbit', ms: 0, panggilan: 0, aksi: nomor });
    await page.screenshot({ path: OUT + '/f4-tersimpan.png', fullPage: true });
    await langkah('Kembali ke daftar', () => page.click('#isi [data-aksi="kembali"]'), ada(page, '#isi tr[data-aksi="buka"]'));
    const badge = await page.$$eval('#isi tr', trs => trs.filter(t => /Uji Browser Rab/.test(t.textContent)).map(t => t.textContent.includes('RAB')).join());
    hasil.push({ peran: 'SALES', langkah: 'Daftar: baris baru berpenanda RAB', ms: 0, panggilan: 0, aksi: badge });
    await langkah('Buka RAB lagi (dari cache)', () => page.click('#isi tr:has-text("Uji Browser Rab") [data-aksi="rab"]'), ada(page, '#isi [data-ringkas] .ed-total'));
    await langkah('Pratinjau surat penawaran (lokal)', () => page.click('#isi [data-aksi="pratinjau"]'),
      () => page.waitForFunction(() => { const f = document.querySelector('.modal iframe.pratinjau-dok'); return f && f.contentDocument && /Lampiran Penawaran/.test(f.contentDocument.body.textContent); }));
    const isiDok = await page.evaluate(() => document.querySelector('.modal iframe.pratinjau-dok').contentDocument.body.textContent);
    hasil.push({ peran: 'SALES', langkah: 'Isi pratinjau memuat nomor & pelanggan', ms: 0, panggilan: 0, aksi: String(isiDok.indexOf(nomor) > -1 && /Uji Browser Rab/i.test(isiDok)) });
    await langkah('Ganti ke Lingkup teknis', () => page.click('.modal [data-jenis] [data-nilai="scope"]'),
      () => page.waitForFunction(() => /LINGKUP TEKNIS/.test(document.querySelector('.modal iframe.pratinjau-dok').contentDocument.body.textContent)));
    const tab = await page.$$eval('.modal [data-jenis] button', b => b.map(x => x.textContent).join(','));
    hasil.push({ peran: 'SALES', langkah: 'Tab dokumen untuk sales', ms: 0, panggilan: 0, aksi: tab });
    await page.screenshot({ path: OUT + '/f4-pratinjau.png' });
    await page.click('.modal [data-tutup]');
    await page.click('#isi .ed-atas [data-aksi="kirim"]'); await page.waitForSelector('.modal .mf .btn.utama');
    await page.screenshot({ path: OUT + '/f4-kirim.png' });
    await langkah('Kirim: PDF otomatis + status Terkirim', () => page.click('.modal .mf .btn.utama'), () => page.waitForFunction(() => /Terkirim/.test((document.querySelector('#isi .ed-atas') || {}).textContent || '') || /Terkirim/.test((document.querySelector('#isi .peringatan') || {}).textContent || ''), null, { timeout: 30000 }));
  });
  await sesi('SALES', { width: 390, height: 844 }, async (page, langkah) => {
    await page.goto(URL0 + '#/rab?ed=baru'); await page.waitForSelector('#isi [data-ringkas] .ed-total');
    await page.click('#isi [data-aksi="tambah-item"][data-id="0:Paket"]'); await page.selectOption('#isi [data-item="0.0"] select[data-k=ID_Paket]', 'PJ-RATA');
    const geser = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    hasil.push({ peran: 'SALES HP', langkah: 'Editor di HP 390px: geser horizontal', ms: 0, panggilan: 0, aksi: geser + 'px' });
    await page.screenshot({ path: OUT + '/f4-hp.png', fullPage: true });
  });
  await browser.close();
  console.table(hasil);
  console.log(galat.length ? 'ERROR JS:\n' + galat.join('\n') : 'Tanpa error JS');
})().catch(e => { console.error(e); process.exit(1); });
