/* Uji mandiri (tanpa data asli): Superadmin lupa password, dibuat ulang dari editor Apps Script.
 * Pakai: node tools/sim/uji-lupa-sandi.js */
'use strict';
const S = require('./gas-sim'), path = require('path');
const ctx = S.buatKonteks(path.join(__dirname, '../../backend'));
let gagal = 0;
const cek = (nama, ok, info) => { console.log((ok ? '  ✓ ' : '  ✗ ') + nama + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); if (!ok) gagal++; };
S.jalankanFungsi(ctx, 'setupAplikasi');
ctx.__seed = function () {
  ctx.DB.all('Users').forEach(u => ctx.DB.update('Users', u.Email, { Role: 'NONAKTIF' }));
  ctx.DB.insert('Users', [['Lama', 'SUPERADMIN, NONAKTIF'], ['Bos', 'SUPERADMIN'], ['Sari', 'SALES']].map(a => ({ Timestamp: ctx.sekarang_(), Nama: a[0], Email: a[0].toLowerCase() + '@uji.id', Password: 'rahasia123', Role: a[1], Cabang: 'Pusat' })));
  ctx.flush_();
};
S.jalankanFungsi(ctx, '__seed'); S.resetCache();
const masuk = (n, p) => S.post(ctx, 'auth.login', { email: n + '@uji.id', password: p });
const lama = masuk('bos', 'rahasia123').data.token;
for (let i = 0; i < 5; i++) masuk('bos', 'salah');
cek('terkunci setelah 5 kali salah', masuk('bos', 'rahasia123').error.code === 'LOCKED');
ctx.__log.length = 0; S.jalankanFungsi(ctx, 'resetAksesDarurat');
const log = ctx.__log.join('\n'), m = /email = (\S+)\s+password = (\S+)/.exec(log) || [];
cek('memilih Superadmin yang aktif', m[1] === 'bos@uji.id', log);
cek('password baru langsung bisa dipakai dan kunci terbuka', masuk('bos', m[2]).ok);
cek('password lama tidak berlaku', !masuk('bos', 'rahasia123').ok);
cek('sesi lama ditutup', !S.post(ctx, 'auth.boot', {}, lama).ok);
cek('akun lain tidak berubah', masuk('sari', 'rahasia123').ok);
cek('password tidak tersimpan dan tidak masuk log aktivitas', !JSON.stringify(ctx.DB.all('Users')).includes(m[2]) && !JSON.stringify(ctx.DB.all('Activity_Log')).includes(m[2]));
S.jalankanFungsi(ctx, (ctx.__tanpa = function () { ctx.DB.update('Users', 'bos@uji.id', { Role: 'SALES' }); ctx.flush_(); }, '__tanpa')); ctx.__log.length = 0;
S.jalankanFungsi(ctx, 'resetAksesDarurat'); cek('tanpa Superadmin aktif: diberi tahu langkahnya', /kolom Role/.test(ctx.__log.join('')), ctx.__log);
console.log(gagal ? '\n✗ ' + gagal + ' gagal' : '\nSemua lolos'); process.exit(gagal ? 1 : 0);
