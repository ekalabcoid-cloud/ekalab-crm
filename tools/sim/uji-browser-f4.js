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
    await langkah('Pilih regulasi → parameter & harga (lokal)', () => page.selectOption('#isi [data-item="0.0"] select[data-k=ID_Regulasi]', reg, { force: true }), () => page.waitForFunction(() => /Rp [1-9]/.test(document.querySelector('[data-total="0.0"]').textContent)));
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
      () => page.waitForFunction(() => { const f = document.querySelector('.modal iframe.pratinjau-dok'); return f && f.contentDocument && f.contentDocument.body && /Lampiran Penawaran/.test(f.contentDocument.body.textContent); }));
    const isiDok = await page.evaluate(() => document.querySelector('.modal iframe.pratinjau-dok').contentDocument.body.textContent);
    hasil.push({ peran: 'SALES', langkah: 'Isi pratinjau memuat nomor & pelanggan', ms: 0, panggilan: 0, aksi: String(isiDok.indexOf(nomor) > -1 && /Uji Browser Rab/i.test(isiDok)) });
    await langkah('Ganti ke Lingkup teknis', () => page.click('.modal [data-jenis] [data-nilai="scope"]'),
      () => page.waitForFunction(() => { const f = document.querySelector('.modal iframe.pratinjau-dok'); return f && f.contentDocument && f.contentDocument.body && /LINGKUP TEKNIS/.test(f.contentDocument.body.textContent); }));
    const tab = await page.$$eval('.modal [data-jenis] button', b => b.map(x => x.textContent).join(','));
    hasil.push({ peran: 'SALES', langkah: 'Tab dokumen untuk sales', ms: 0, panggilan: 0, aksi: tab });
    await page.screenshot({ path: OUT + '/f4-pratinjau.png' });
    await page.click('.modal [data-tutup]');
    // ---- batas bawah (Fase 4b)
    await page.waitForSelector('#isi [data-info="0.0"] .batas-harga', { timeout: 15000 });
    const infoBatas = await page.textContent('#isi [data-info="0.0"] .batas-harga');
    hasil.push({ peran: 'SALES', langkah: 'Batas bawah & rekomendasi tampil', ms: 0, panggilan: 0, aksi: infoBatas.replace(/\s+/g, ' ').slice(0, 110) });
    await ambilLog();
    let t1 = Date.now();
    await page.fill('#isi [data-item="0.0"] input[data-k=Harga_Satuan]', '1000');
    const merah = await page.$eval('#isi [data-item="0.0"] input[data-k=Harga_Satuan]', e => e.classList.contains('bawah-batas'));
    const panel = await page.textContent('#isi [data-ringkas]');
    hasil.push({ peran: 'SALES', langkah: 'Ketik harga di bawah batas → merah + perlu approval', ms: Date.now() - t1, panggilan: 0, aksi: 'merah=' + merah + ' ' + (panel.match(/Perlu approval [^0-9]*/) || [''])[0].slice(0, 60) });
    await page.screenshot({ path: OUT + '/f4d-merah.png', fullPage: true });
    await page.click('#isi [data-info="0.0"] [data-aksi="pakai-harga"][data-id$="|rek"]');
    const setelahPakai = await page.$eval('#isi [data-item="0.0"] input[data-k=Harga_Satuan]', e => e.value + ' merah=' + e.classList.contains('bawah-batas'));
    hasil.push({ peran: 'SALES', langkah: 'Tombol "pakai" rekomendasi', ms: 0, panggilan: 0, aksi: setelahPakai });
    await page.fill('#isi [data-item="0.0"] input[data-k=Harga_Satuan]', '1000');
    await page.click('#isi .ed-atas [data-aksi="kirim"]'); await page.waitForTimeout(300);
    const logKirim = await ambilLog();
    hasil.push({ peran: 'SALES', langkah: 'Kirim sebelum approval → ditahan', ms: 0, panggilan: logKirim.filter(x => x.action === 'ql.kirim').length, aksi: (await page.textContent('.toast, #toast, .toasts').catch(() => '')).slice(0, 80) });
    await langkah('Simpan harga khusus', () => page.click('#isi [data-aksi="simpan"]'), ada(page, '#isi [data-aksi="ajukan-apr"]'));
    await page.click('#isi [data-aksi="ajukan-apr"]'); await page.waitForSelector('.modal [name=alasan]');
    await page.fill('.modal [name=alasan]', 'Klien repeat order, pesaing lebih murah');
    await langkah('Ajukan approval (1 panggilan)', () => page.click('.modal .mf .btn.utama'), () => page.waitForFunction(() => /Menunggu keputusan/.test(document.querySelector('#isi [data-ringkas]').textContent)));
    await page.screenshot({ path: OUT + '/f4d-menunggu.png', fullPage: true });
  });
  await sesi('DIREKTUR', { width: 1440, height: 900 }, async (page, langkah) => {
    await langkah('Buka Penawaran & RAB', () => page.click('#nav [data-menu="rab"]'), ada(page, '#isi [data-aksi="baru"]'));
    const kartu = await page.textContent('#isi .peringatan').catch(() => '');
    hasil.push({ peran: 'DIREKTUR', langkah: 'Kartu "menunggu approval Anda"', ms: 0, panggilan: 0, aksi: kartu.replace(/\s+/g, ' ').slice(0, 100) });
    await langkah('Buka penawaran dari kartu', () => page.click('#isi .peringatan a[href*="rab?ed="]'), ada(page, '#isi [data-aksi="setujui-apr"]'));
    await page.screenshot({ path: OUT + '/f4d-direktur.png', fullPage: true });
    await page.click('#isi [data-aksi="setujui-apr"]'); await page.waitForSelector('.modal [name=catatan]');
    await page.fill('.modal [name=catatan]', 'Khusus proyek ini');
    await langkah('Setujui (1 panggilan)', () => page.click('.modal .mf .btn.hijau'), () => page.waitForFunction(() => /Disetujui/.test(document.querySelector('#isi [data-ringkas]').textContent)));
  });
  await sesi('SALES', { width: 1440, height: 900 }, async (page, langkah) => {
    await langkah('Buka Penawaran & RAB', () => page.click('#nav [data-menu="rab"]'), ada(page, '#isi tr[data-aksi="buka"]'));
    const lenc = await page.$$eval('#isi tr', trs => trs.filter(t => /Uji Browser Rab/.test(t.textContent)).map(t => /disetujui/.test(t.textContent)).join());
    hasil.push({ peran: 'SALES', langkah: 'Daftar: lencana disetujui', ms: 0, panggilan: 0, aksi: lenc });
    await page.click('#isi tr:has-text("Uji Browser Rab") [data-aksi="kirim"]'); await page.waitForSelector('.modal .mf .btn.utama');
    await page.screenshot({ path: OUT + '/f4-kirim.png' });
    await langkah('Kirim: PDF otomatis + status Terkirim', () => page.click('.modal .mf .btn.utama'), () => page.waitForFunction(() => [...document.querySelectorAll('#isi tr')].some(t => /Uji Browser Rab/.test(t.textContent) && /Terkirim/.test(t.textContent)), null, { timeout: 30000 }));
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
