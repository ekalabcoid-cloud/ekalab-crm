/**
 * CUSTOMERS — konsolidasi 1 PT = 1 kartu, tier loyalitas (VIP / Regular / New), layanan & siklus regulasi,
 * kontak tak terbatas + arsip beralasan, perbarui siklus tanpa menimpa riwayat, sinkron Won → Customer.
 */
var PERAN_CUST = PERAN.SALES_MENU.concat(['ADMIN_INPUT']);

function objLayanan_(r) {
  return { orderId: r.Order_ID, custId: r.Customer_ID, nama: r.Nama_Layanan, tglTerakhir: isoTgl_(r.Tgl_Uji_Terakhir), tglBerikutnya: isoTgl_(r.Tgl_Uji_Berikutnya),
    status: r.Status || 'Aktif', ket: r.Keterangan, perusahaan: r.Nama_Perusahaan, cerobong: r.Unit_Cerobong, siklus: r.Siklus_Regulasi, tipeMasuk: r.Tipe_Masuk,
    konsultan: r.Nama_Konsultan, nomorQl: r.Nomor_QL_Asal };
}

/**
 * Semua nama yang tercatat pada satu QL: induk (Kepada), konsultan, dan end-user per lokasi.
 * Sumber end-user: Sub_Companies_Json; bila kosong (data lama) dari teks "1. PT A (S-01) - Layanan; 2. ...".
 */
function namaDalamQL_(q) {
  var pm = uraiPerusahaan_(q.Nama_Perusahaan, q.Nama_Konsultan), sub = [], eu = [];
  try { sub = JSON.parse(teks_(q.Sub_Companies_Json) || '[]') || []; } catch (e) { sub = []; }
  if (!Array.isArray(sub) || !sub.length) sub = teks_(q.Rincian_Lokasi_Perusahaan).split(/[;\r\n]+/).map(function (x) { return { company: x.split(' - ')[0] }; });
  sub.forEach(function (s) { var p = uraiPerusahaan_(s && s.company, s && s.konsultan); if (p.company) eu.push({ n: p.company, k: p.konsultan || pm.konsultan }); });
  return { induk: pm.company, konsultan: pm.konsultan, endUser: eu };
}
/** Lingkup baris QL: sama dengan ql.list (Kode_Cabang + Sales_Name). Peran tanpa menu QL hanya melihat yang sudah Won. */
function bolehLihatQLCust_(u, lk, q) {
  if (!punyaPeran_(u, PERAN_QL) && !/^(won|jadwal kontrak)$/i.test(teks_(q.Status_QL))) return false;
  if (lk === 'global') return true;
  if (teks_(q.Sales_Name).toUpperCase() === teks_(u.nama).toUpperCase()) return true;
  return lk === 'cabang' && teks_(q.Kode_Cabang || 'PST').toUpperCase() === kodeCabang_(u.cabang);
}
/**
 * Agar setiap perusahaan bisa dicari walau masuk lewat konsultan / pihak ketiga:
 *   - kartu.terkait = [{ n, ql }]  nama lain yang satu QL dengan kartu ini (konsultan <-> end-user)
 *   - hasil         = [{ n, kons, ql, st, sales }]  nama di QL yang tidak punya kartu di daftar user ini
 * kartu: peta nama (huruf kecil) -> objek customer.
 */
function tautkanPihakQL_(u, lk, kartu) {
  var lain = {}, urut = [], sudah = {};
  var kait = function (a, b, ql) {
    var ka = a.toLowerCase(), kb = b.toLowerCase(), c = kartu[ka]; if (!c || ka === kb) return;
    var ada = sudah[ka + '|' + kb]; if (ada) { ada.ql = ql; return; }
    (c.terkait = c.terkait || []).push(sudah[ka + '|' + kb] = { n: b, ql: ql });
  };
  DB.all('Quotations').forEach(function (q) {
    if (!q.QL_ID || teks_(q.Status_QL) === 'Digantikan' || !bolehLihatQLCust_(u, lk, q)) return;
    var x = namaDalamQL_(q), ql = teks_(q.Nomor_QL);
    var tanpaKartu = function (n, kons) {
      var k = n.toLowerCase(); if (kartu[k]) return;
      if (!lain[k]) { lain[k] = { n: n, kons: '' }; urut.push(k); }
      if (kons && kons.toLowerCase() !== k) lain[k].kons = kons;
      lain[k].ql = ql; lain[k].st = teks_(q.Status_QL); lain[k].sales = teks_(q.Sales_Name);   // QL terbaru menang
    };
    if (x.induk) tanpaKartu(x.induk, x.konsultan);
    if (x.konsultan) tanpaKartu(x.konsultan, '');
    if (x.induk && x.konsultan) { kait(x.induk, x.konsultan, ql); kait(x.konsultan, x.induk, ql); }
    x.endUser.forEach(function (e) {
      tanpaKartu(e.n, e.k || x.induk);
      [x.induk, e.k].forEach(function (h) { if (h) { kait(h, e.n, ql); kait(e.n, h, ql); } });
    });
  });
  return urut.map(function (k) { return lain[k]; }).reverse();
}

aksi('customer.list', { cache: true, roles: PERAN_CUST.concat(['FINANCE', 'ADMIN_SUPPORT']), fn: function (ctx) {
  var u = ctx.user, lk = lingkup_(u, ['FINANCE']);
  // VIP (aturan bos ekalab, 17 Des 2026): akumulasi DPP Won langsung >= VIP_NOMINAL, ATAU sudah >= VIP_MIN_BULAN
  // jadi customer dengan pengukuran berulang (>= 2 QL Won langsung atau >= 2 layanan uji).
  var cfg = { vipNom: +pengaturan_('VIP_NOMINAL', '100000000'), vipBln: +pengaturan_('VIP_MIN_BULAN', '12'),
    regRep: +pengaturan_('REGULAR_MIN_REPEAT', '2'), regNom: +pengaturan_('REGULAR_NOMINAL', '30000000') };

  var statQ = {};
  DB.all('Quotations').forEach(function (q) {
    if (teks_(q.Status_QL).toLowerCase() !== 'won') return;
    var pq = uraiPerusahaan_(q.Nama_Perusahaan, q.Nama_Konsultan), kat = String(q.Kategori_Layanan || ''), dpp = angka_(q.Nilai_DPP);
    var proyek = /^0?[234]/.test(kat) || /cems|sparing|konsultan/i.test(kat);
    var viaK = !!(pq.konsultan && pq.konsultan.toLowerCase() !== (pq.company || '').toLowerCase());
    // Nilai QL tetap tercatat di kartu end-user (totalWon), tetapi tier VIP/Regular hanya dihitung dari nilai yang
    // dibeli LANGSUNG. QL lewat konsultan menjadi milik konsultan (aturan bos ekalab, 17 Des 2026).
    var tambah = function (k, lewat) { if (!k) return; var s = statQ[k] = statQ[k] || { total: 0, rutin: 0, proyek: 0, n: 0, lTotal: 0, lRutin: 0, lProyek: 0, viaK: 0 };
      var tw = tglObj_(q.Tanggal_Won) || tglObj_(q.Timestamp); if (tw && (!s.awal || tw < s.awal)) s.awal = tw;
      s.total += dpp; s.n++; if (proyek) s.proyek += dpp; else s.rutin += dpp;
      if (lewat) s.viaK += dpp; else { s.lTotal += dpp; s.lN = (s.lN || 0) + 1; if (proyek) s.lProyek += dpp; else s.lRutin += dpp; } };
    tambah(teks_(q.Lead_Cust_ID), viaK); tambah(pq.company, viaK);
    if (viaK) tambah(pq.konsultan, false);
  });

  var layById = {}, layByNama = {};
  DB.all('Layanan_Customer').forEach(function (r) {
    if (!r.Order_ID) return;
    var o = objLayanan_(r);
    (layById[teks_(r.Customer_ID)] = layById[teks_(r.Customer_ID)] || []).push(o);
    var kn = normalNamaPT_(r.Nama_Perusahaan).toLowerCase(); if (kn) (layByNama[kn] = layByNama[kn] || []).push(o);
  });

  var peta = {}, urut = [];
  var isi = ['dateWon', 'industri', 'kota', 'alamatSite', 'alamatTagih', 'cp1', 'jabatan1', 'email1', 'hp1', 'cp2', 'jabatan2', 'email2', 'hp2', 'npwp', 'sales', 'cabang', 'konsultan', 'cpKonsultan', 'hpKonsultan', 'emailKonsultan', 'relasi'];
  DB.all('Customers').forEach(function (r) {
    var id = teks_(r.ID); if (!id) return;
    if (!bolehLihat_(u, lk, r.Sales_In_Charge, r.Cabang)) return;
    var pc = uraiPerusahaan_(r.Company_Name, r.Nama_Konsultan), nama = pc.company || normalNamaPT_(r.Company_Name), k = nama.toLowerCase();
    if (!k) return;
    var kons = r.Nama_Konsultan || pc.konsultan || '', tipe = r.Tipe_Customer || (kons ? 'End-User (via Konsultan)' : 'Direct');
    var kaya = id.indexOf('CUST-AUTO-') !== 0 || !!(r.Contact_Person_1 || r.Phone_1 || r.NPWP);
    var c = { dateWon: r.Date_Won, industri: r.Industry, kota: r.City, alamatSite: r.Alamat_Site, alamatTagih: r.Alamat_Penagihan, cp1: r.Contact_Person_1, jabatan1: r.Jabatan_1,
      email1: r.Email_1, hp1: String(r.Phone_1 || ''), cp2: r.Contact_Person_2, jabatan2: r.Jabatan_2, email2: r.Email_2, hp2: String(r.Phone_2 || ''), npwp: String(r.NPWP || ''),
      sales: r.Sales_In_Charge, cabang: r.Cabang, konsultan: kons, cpKonsultan: r.CP_Konsultan, hpKonsultan: String(r.Phone_Konsultan || ''), emailKonsultan: r.Email_Konsultan,
      relasi: r.Daftar_Klien_atau_Cerobong || (pc.stack ? 'Cerobong/Stack: ' + pc.stack : '') };
    if (!peta[k]) {
      urut.push(k);
      c.id = id; c.semuaId = [id]; c.kaya = kaya; c.company = nama; c.tipe = tipe;
      c.kontakTambahan = kontakJson_(r.Kontak_Tambahan_Json); c.kontakArsip = kontakJson_(r.Riwayat_Kontak_Nonaktif); c.layananMentah = (layById[id] || []).slice();
      peta[k] = c;
    } else {
      var t = peta[k]; t.semuaId.push(id);
      if (kaya && !t.kaya) { t.id = id; t.kaya = true; }
      isi.forEach(function (f) { if (!t[f] && c[f]) t[f] = c[f]; });
      t.kontakTambahan = gabungKontak_(t.kontakTambahan, kontakJson_(r.Kontak_Tambahan_Json));
      t.kontakArsip = gabungKontak_(t.kontakArsip, kontakJson_(r.Riwayat_Kontak_Nonaktif));
      if (/konsultan \/ mitra/i.test(tipe)) t.tipe = 'Konsultan / Mitra';
      (layById[id] || []).forEach(function (x) { t.layananMentah.push(x); });
    }
  });

  var hasil = [], now = new Date();
  urut.forEach(function (k) {
    var b = peta[k], lihatOrd = {}, lihatSig = {}, lay = [];
    b.layananMentah.concat(layByNama[k] || []).forEach(function (s) {
      if (!s || lihatOrd[s.orderId]) return;
      var qn = String(s.nomorQl || '').trim().toLowerCase();
      if (qn) { var sig = qn + '|' + String(s.nama || '').toLowerCase() + '|' + String(s.cerobong || '').toLowerCase(); if (lihatSig[sig]) return; lihatSig[sig] = 1; }
      lihatOrd[s.orderId] = 1; lay.push(s);
    });
    lay.sort(function (a, c) { if (!a.tglBerikutnya) return 1; if (!c.tglBerikutnya) return -1; return a.tglBerikutnya < c.tglBerikutnya ? -1 : 1; });
    var st = statQ[b.company];
    if (!st) for (var i = 0; i < b.semuaId.length; i++) if (statQ[b.semuaId[i]]) { st = statQ[b.semuaId[i]]; break; }
    st = st || { total: 0, rutin: 0, proyek: 0, n: 0, lTotal: 0, lRutin: 0, lProyek: 0, viaK: 0 };
    var nUji = lay.length, bln = 0, tenor = '', dw = tglObj_(b.dateWon);
    if (st.awal && (!dw || st.awal < dw)) dw = st.awal;
    if (dw) {
      bln = Math.max(0, (now.getFullYear() - dw.getFullYear()) * 12 + now.getMonth() - dw.getMonth());
      tenor = bln >= 12 ? Math.floor(bln / 12) + ' Thn' + (bln % 12 ? ' ' + (bln % 12) + ' Bln' : '') : bln > 0 ? bln + ' Bulan' : '< 1 Bulan';
    }
    var tier = 'NEW', alasan = tenor ? 'Klien Baru (' + tenor + ')' : 'Klien Baru';
    var ulang = Math.max(st.lN || 0, nUji);
    if (st.lTotal >= cfg.vipNom) { tier = 'VIP'; alasan = 'Akumulasi >= Rp ' + Math.round(cfg.vipNom / 1e6) + ' Jt'; }
    else if (bln >= cfg.vipBln && ulang >= 2) { tier = 'VIP'; alasan = 'Uji berulang ' + tenor + ' (' + ulang + 'x)'; }
    else if (nUji >= cfg.regRep || st.lTotal >= cfg.regNom || bln >= 6) {
      tier = 'REGULAR'; alasan = nUji >= cfg.regRep ? nUji + 'x Uji Berulang' : st.lTotal >= cfg.regNom ? 'Akumulasi >= Rp ' + Math.round(cfg.regNom / 1e6) + ' Jt' : 'Langganan ' + (tenor || '6+ Bulan');
    }
    if (st.viaK > 0 && tier !== 'VIP') alasan += ' · proyek via konsultan';
    delete b.layananMentah; delete b.kaya;
    b.layanan = lay; b.tier = tier; b.alasanTier = alasan; b.totalWon = st.total; b.rutinWon = st.rutin; b.proyekWon = st.proyek; b.viaKonsultanWon = st.viaK; b.jumlahQLWon = st.n; b.tenor = tenor;
    hasil.push(b);
  });
  var klienKons = {};
  hasil.forEach(function (c) { var kn = String(c.konsultan || '').toLowerCase(); if (kn && kn !== c.company.toLowerCase()) (klienKons[kn] = klienKons[kn] || {})[c.company] = 1; });
  hasil.forEach(function (c) { if (/konsultan/i.test(c.tipe) && klienKons[c.company.toLowerCase()]) c.relasi = Object.keys(klienKons[c.company.toLowerCase()]).join('; '); });
  var lain = tautkanPihakQL_(u, lk, peta);
  hasil.reverse();
  var ring = { total: hasil.length, vip: 0, reg: 0, baru: 0, vipWon: 0, regWon: 0, baruWon: 0, repeat: 0 };
  hasil.forEach(function (c) {
    if (c.tier === 'VIP') { ring.vip++; ring.vipWon += c.totalWon; } else if (c.tier === 'REGULAR') { ring.reg++; ring.regWon += c.totalWon; } else { ring.baru++; ring.baruWon += c.totalWon; }
    if (c.layanan.length >= 2) ring.repeat++;
  });
  ring.retensi = ring.total ? Math.round(ring.repeat / ring.total * 100) : 0;
  return { data: hasil, lain: lain, ringkas: ring, alarmHari: +pengaturan_('ALARM_CUSTOMER_DAYS', '15'), cfg: cfg };
} });

function gabungKontak_(a, b) {
  var res = [], lihat = {};
  (a || []).concat(b || []).forEach(function (c) {
    if (!c || (!c.nama && !c.hp && !c.email)) return;
    var s = String(c.nama || '').trim().toLowerCase() + '|' + String(c.hp || '').replace(/\D/g, '') + '|' + String(c.alasan || '').trim().toLowerCase();
    if (lihat[s]) return; lihat[s] = 1; res.push(c);
  });
  return res;
}

function bolehUbahCust_(u, r) { return bolehLihat_(u, lingkup_(u), r.Sales_In_Charge, r.Cabang); }

// ---------- Data perusahaan (alamat, NPWP, kontak): dipakai bersama Lead & Customer ----------
/** Nama isian di form -> nama kolom di tiap tab. */
var PETA_PT = {
  Customers: { industri: 'Industry', kota: 'City', alamatSite: 'Alamat_Site', alamatTagih: 'Alamat_Penagihan', npwp: 'NPWP', cp1: 'Contact_Person_1', jabatan1: 'Jabatan_1', hp1: 'Phone_1', email1: 'Email_1',
    cp2: 'Contact_Person_2', jabatan2: 'Jabatan_2', hp2: 'Phone_2', email2: 'Email_2' },
  Leads: { industri: 'Industry', kota: 'City', alamatSite: 'Alamat_Site', alamatTagih: 'Alamat_Penagihan', npwp: 'NPWP', cp1: 'Contact_Person', jabatan1: 'Jabatan_1', hp1: 'Phone', email1: 'Email',
    cp2: 'Contact_Person_2', jabatan2: 'Jabatan_2', hp2: 'Phone_2', email2: 'Email_2' }
};
var DAFTAR_KONTAK_PT = { kontakTambahan: 'Kontak_Tambahan_Json', kontakArsip: 'Riwayat_Kontak_Nonaktif' };

/** Tambahkan kolom yang belum ada di sheet (sisi kanan), tanpa perlu menjalankan setupAplikasi() lagi. */
function siapkanKolomPT_(t) {
  var kolom = ['Alamat_Site', 'Alamat_Penagihan', 'NPWP', 'Kontak_Tambahan_Json', 'Riwayat_Kontak_Nonaktif', 'Diisi_Di_V4'], npwpBaru = muatTabel_(t).head.indexOf('NPWP') < 0;
  DB.pastikanKolom(t, kolom);
  if (npwpBaru) { var sh = sheet_(t); sh.getRange(1, muatTabel_(t).head.indexOf('NPWP') + 1, sh.getMaxRows(), 1).setNumberFormat('@'); }   // nol di depan NPWP tidak hilang
}
function kunciCust_(r) { return (uraiPerusahaan_(r.Company_Name, r.Nama_Konsultan).company || '').toLowerCase(); }
function kolomV4_(r) { return teks_(r && r.Diisi_Di_V4).split(',').filter(String); }
function tambahKolomV4_(r, kolom) { return kolomV4_(r).concat(kolom).filter(function (k, i, a) { return a.indexOf(k) === i; }).join(','); }
function sidikKontak_(k) { return ['nama', 'jabatan', 'hp', 'email', 'alasan'].map(function (f) { return teks_(k[f]).toLowerCase(); }).join('|'); }

/** Gabung daftar kontak: hanya tambahan & penghapusan user ini yang diterapkan, kontak yang baru ditambah orang lain tetap ada. */
function gabungDaftarKontak_(kini, awal, baru) {
  var s = function (l) { return l.map(sidikKontak_); }, sk = s(kini), sa = s(awal), sb = s(baru);
  if (sk.join('\n') === sa.join('\n')) return baru;
  return kini.filter(function (k, i) { return sa.indexOf(sk[i]) < 0 || sb.indexOf(sk[i]) > -1; })
    .concat(baru.filter(function (k, i) { return sa.indexOf(sb[i]) < 0 && sk.indexOf(sb[i]) < 0; }));
}

/**
 * Perubahan data perusahaan untuk satu baris. p.awal = isi form saat dibuka: isian yang tidak diubah user tidak ikut ditulis,
 * sehingga marketing dan finance tidak saling menimpa. Kolom yang berubah dicatat di Diisi_Di_V4 agar aman dari sinkron CRM lama.
 */
function patchPT_(t, lama, p) {
  var peta = PETA_PT[t], awal = p.awal || null, out = {};
  Object.keys(peta).forEach(function (f) {
    if (p[f] === undefined) return;
    var v = teks_(p[f]);
    if ((awal && awal[f] !== undefined && v === teks_(awal[f])) || v === teks_(lama[peta[f]])) return;
    if (f === 'npwp' && v && [15, 16, 22].indexOf(v.replace(/\D/g, '').length) < 0) {
      var ps = 'NPWP harus 15 atau 16 digit (22 digit bila memakai NITKU).'; throw galat_('VALIDATION', ps, { npwp: ps });
    }
    out[peta[f]] = v;
  });
  Object.keys(DAFTAR_KONTAK_PT).forEach(function (f) {
    if (!Array.isArray(p[f])) return;
    var kol = DAFTAR_KONTAK_PT[f], kini = kontakJson_(lama[kol]), baru = p[f].filter(function (k) { return k && (k.nama || k.hp || k.email); });
    if (awal && Array.isArray(awal[f])) baru = gabungDaftarKontak_(kini, awal[f], baru);
    if (JSON.stringify(baru) !== JSON.stringify(kini)) out[kol] = baru.length ? JSON.stringify(baru) : '';
  });
  var berubah = Object.keys(out);
  if (berubah.length) out.Diisi_Di_V4 = tambahKolomV4_(lama, berubah);
  return out;
}

/**
 * Lengkapi kartu Customer yang sudah ada dari Lead bernama sama. Hanya mengisi yang kosong, tidak pernah menimpa.
 * Berlaku bila Lead sudah Won atau sales-nya sama dengan PIC customer.
 * hanyaV4: hanya isian yang diketik di v4, dan isian yang sengaja dikosongkan / diubah di kartu Customer dihormati.
 */
function lengkapiCustomerDariLead_(leads, hanyaV4) {
  leads = leads.filter(function (l) { return teks_(l.Company_Name) && (!hanyaV4 || teks_(l.Diisi_Di_V4)); });
  if (!leads.length) return;
  var peta = {};
  DB.all('Customers').forEach(function (c) { var k = kunciCust_(c); if (k) (peta[k] = peta[k] || []).push(c); });
  leads.forEach(function (l) {
    var v4 = kolomV4_(l), sales = teks_(l.Sales_Name).toLowerCase();
    var ambil = function (f) { var kol = PETA_PT.Leads[f]; return hanyaV4 && v4.indexOf(kol) < 0 ? '' : teks_(l[kol]); };
    (peta[kunciCust_(l)] || []).forEach(function (c) {
      if (l.Status !== 'Won' && (!sales || teks_(c.Sales_In_Charge).toLowerCase() !== sales)) return;
      var K = PETA_PT.Customers, jaga = kolomV4_(c), patch = {}, tanda = [];
      var isi = function (f, v) {
        if (!v) return;
        if (teks_(c[K[f]]) === v) { if (v4.indexOf(PETA_PT.Leads[f]) > -1) tanda.push(K[f]); }
        else if (!teks_(c[K[f]]) && !(hanyaV4 && jaga.indexOf(K[f]) > -1)) patch[K[f]] = v;
      };
      ['industri', 'kota', 'alamatSite', 'alamatTagih', 'npwp'].forEach(function (f) { isi(f, ambil(f)); });
      // Kontak: satu orang selalu dibawa utuh supaya nomor si A tidak menempel ke nama si B.
      var tambahan = kontakJson_(c.Kontak_Tambahan_Json), n0 = tambahan.length, hp = function (x) { return teks_(x).replace(/\D/g, ''); };
      var sama = function (a, b) { return (teks_(a.nama) && teks_(a.nama).toLowerCase() === teks_(b.nama).toLowerCase()) || (hp(a.hp) && hp(a.hp) === hp(b.hp)); };
      var slotCust = function (n) { return { nama: teks_(c[K['cp' + n]]), hp: teks_(c[K['hp' + n]]), email: teks_(c[K['email' + n]]) }; };
      var taruh = function (k, n) {
        if (n) {
          var s = slotCust(n), kosong = !s.nama && !s.hp && !s.email, dijaga = hanyaV4 && jaga.indexOf(K['cp' + n]) > -1;
          if ((kosong && !dijaga) || sama(s, k)) { isi('cp' + n, k.nama); isi('jabatan' + n, k.jabatan); isi('hp' + n, k.hp); isi('email' + n, k.email); return; }
        }
        if (hanyaV4 && jaga.indexOf('Kontak_Tambahan_Json') > -1) return;
        if ([slotCust(1), slotCust(2)].concat(tambahan, kontakJson_(c.Riwayat_Kontak_Nonaktif)).some(function (x) { return sama(x, k); })) return;
        tambahan.push(k);
      };
      [1, 2].forEach(function (n) {
        var ubah = ['cp', 'jabatan', 'hp', 'email'].some(function (f) { return ambil(f + n); }); if (!ubah) return;
        var L = PETA_PT.Leads, k = { nama: teks_(l[L['cp' + n]]), jabatan: teks_(l[L['jabatan' + n]]), hp: teks_(l[L['hp' + n]]), email: teks_(l[L['email' + n]]) };
        if (k.nama || k.hp || k.email) taruh(k, n);
      });
      kontakJson_(l.Kontak_Tambahan_Json).forEach(function (k) { taruh(k, 0); });
      if (tambahan.length > n0) patch.Kontak_Tambahan_Json = JSON.stringify(tambahan);
      var v4Baru = tambahKolomV4_(c, Object.keys(patch).concat(tanda));
      if (v4Baru !== teks_(c.Diisi_Di_V4)) patch.Diisi_Di_V4 = v4Baru;
      if (!Object.keys(patch).length) return;
      siapkanKolomPT_('Customers');
      DB.update('Customers', c.ID, patch);
    });
  });
}

aksi('customer.simpan', { tulis: true, roles: PERAN_CUST.concat(['FINANCE']), fn: function (ctx, p) {
  var u = ctx.user, nama = normalNamaPT_(p.company), r = null;
  if (p.id) { r = DB.get('Customers', p.id); if (!r) throw tolak_('Data customer tidak ditemukan.'); }
  // Finance boleh melengkapi data perusahaan customer mana pun, tetapi tidak mengubah nama, tipe, konsultan, atau PIC.
  var penuh = punyaPeran_(u, PERAN_CUST) && (!r || bolehUbahCust_(u, r));
  if (!penuh && !(r && punyaPeran_(u, ['FINANCE']))) throw galat_('FORBIDDEN', 'Akses ditolak.');
  if (penuh && !nama) throw tolak_('Nama perusahaan wajib diisi.');
  siapkanKolomPT_('Customers');
  var awal = p.awal || {}, profil = {};
  if (penuh) {
    [['company', 'Company_Name', nama], ['konsultan', 'Nama_Konsultan'], ['cpKonsultan', 'CP_Konsultan'], ['hpKonsultan', 'Phone_Konsultan'], ['emailKonsultan', 'Email_Konsultan'],
      ['tipe', 'Tipe_Customer', teks_(p.tipe) || (teks_(p.konsultan) ? 'End-User (via Konsultan)' : 'Direct')], ['relasi', 'Daftar_Klien_atau_Cerobong']].forEach(function (x) {
      if (x[0] === 'relasi' && p.relasi === undefined) return;
      if (r && awal[x[0]] !== undefined && teks_(awal[x[0]]) === teks_(p[x[0]])) return;   // tidak diubah user
      profil[x[1]] = x[2] !== undefined ? x[2] : teks_(p[x[0]]);
    });
  }
  if (r) {
    if (penuh && p.sales !== undefined && lingkup_(u) !== 'sendiri') profil.Sales_In_Charge = teks_(p.sales);
    var kunci = kunciCust_(r), kembar = DB.all('Customers').filter(function (o) { return o.ID !== p.id && kunci && kunciCust_(o) === kunci; });
    DB.update('Customers', p.id, Object.assign(profil, patchPT_('Customers', r, p)));
    kembar.forEach(function (o) { var x = patchPT_('Customers', o, p); if (Object.keys(x).length) DB.update('Customers', o.ID, x); });   // baris kembar nama sama = 1 kartu
    catat_(u.email, (penuh ? 'Update Data Customer: ' : 'Lengkapi Data Perusahaan: ') + (nama || r.Company_Name));
    return { pesan: penuh ? 'Profil customer & kontak diperbarui.' : 'Alamat, NPWP, dan kontak perusahaan diperbarui.' };
  }
  var id = idBaru_('CUST');
  DB.insert('Customers', [Object.assign({ ID: id, Date_Won: sekarang_(), Sales_In_Charge: u.nama, Cabang: u.cabang }, profil, patchPT_('Customers', {}, p))]);
  catat_(u.email, 'Add Direct Customer: ' + nama + ' (' + profil.Tipe_Customer + ')');
  return { pesan: 'Customer ditambahkan.', id: id };
} });

aksi('customer.hapus', { tulis: true, roles: PERAN.HAPUS, fn: function (ctx, p) {
  var r = DB.get('Customers', p.id); if (!r) throw tolak_('Data customer tidak ditemukan.');
  DB.hapus('Customers', p.id);
  DB.all('Layanan_Customer').forEach(function (l) { if (teks_(l.Customer_ID) === p.id) DB.hapus('Layanan_Customer', l.Order_ID); });
  catat_(ctx.user.email, 'Delete Customer (Permanen): ' + r.Company_Name + ' (ID: ' + p.id + ')');
  return { pesan: 'Customer ' + r.Company_Name + ' dihapus permanen.' };
} });

/** Tambah / edit layanan, atau perbarui siklus (baris lama → 'Terbarui (Historis)'). */
aksi('layanan.simpan', { tulis: true, roles: PERAN_CUST, fn: function (ctx, p) {
  var c = p.custId ? DB.get('Customers', p.custId) : null, ts = sekarang_();
  var namaPT = teks_(p.perusahaan) || (c ? uraiPerusahaan_(c.Company_Name, c.Nama_Konsultan).company : ''), kons = teks_(p.konsultan) || (c ? teks_(c.Nama_Konsultan) : '');
  var cer = teks_(p.cerobong), siklus = teks_(p.siklus) || '6 Bulan (Semesteran Monling)', tipe = kons ? 'Via Konsultan' : (p.tipeMasuk || 'Direct'), qa = teks_(p.nomorQl);
  var status = (p.tglBerikutnya && tglObj_(p.tglBerikutnya) < tglObj_(hariIni_())) ? 'Expired' : 'Aktif';
  if (p.orderId && !p.perbarui) {
    if (!DB.get('Layanan_Customer', p.orderId)) throw tolak_('Order ID tidak ditemukan.');
    DB.update('Layanan_Customer', p.orderId, { Nama_Layanan: teks_(p.nama), Tgl_Uji_Terakhir: isoTgl_(p.tglTerakhir), Tgl_Uji_Berikutnya: isoTgl_(p.tglBerikutnya), Status: status,
      Keterangan: teks_(p.ket), Nama_Perusahaan: namaPT, Unit_Cerobong: cer, Siklus_Regulasi: siklus, Tipe_Masuk: tipe, Nama_Konsultan: kons, Nomor_QL_Asal: qa });
    return { pesan: 'Layanan & siklus diperbarui.' };
  }
  if (p.perbarui && p.dariOrderId && DB.get('Layanan_Customer', p.dariOrderId)) DB.update('Layanan_Customer', p.dariOrderId, { Status: 'Terbarui (Historis)' });
  var dasar = { Customer_ID: p.custId, Timestamp: ts, Nama_Perusahaan: namaPT, Unit_Cerobong: cer, Tipe_Masuk: tipe, Nama_Konsultan: kons, Nomor_QL_Asal: qa };
  if (String(p.siklusKode || '').toUpperCase() === 'CEMS_INTEGRASI_DAN_AUDIT') {
    var t0 = isoTgl_(p.tglTerakhir) || hariIni_(), nm = teks_(p.nama) || 'Integrasi CEMS', id = idBaru_('ORD');
    DB.insert('Layanan_Customer', [
      Object.assign({ Order_ID: id + '-1', Nama_Layanan: 'Audit Tahunan CEMS - ' + nm + (cer ? ' (' + cer + ')' : ''), Tgl_Uji_Terakhir: t0, Tgl_Uji_Berikutnya: isoTgl_(p.tglBerikutnya) || tambahBulan_(t0, 12),
        Status: 'Aktif', Keterangan: (teks_(p.ket) || 'Audit Tahunan (RCA/RA/RATA/CGA)') + (qa ? ' • Ref: ' + qa : ''), Siklus_Regulasi: '1 Tahun (Audit Tahunan CEMS)' }, dasar),
      Object.assign({ Order_ID: id + '-2', Nama_Layanan: 'Re-integrasi CEMS' + (cer ? ' (' + cer + ')' : ''), Tgl_Uji_Terakhir: t0, Tgl_Uji_Berikutnya: tambahBulan_(t0, 36),
        Status: 'Aktif', Keterangan: (teks_(p.ket) || 'Re-integrasi 3 Tahunan per Cerobong') + (qa ? ' • Ref: ' + qa : ''), Siklus_Regulasi: '3 Tahun (Re-integrasi CEMS)' }, dasar)]);
  } else {
    DB.insert('Layanan_Customer', [Object.assign({ Order_ID: idBaru_('ORD'), Nama_Layanan: teks_(p.nama), Tgl_Uji_Terakhir: isoTgl_(p.tglTerakhir), Tgl_Uji_Berikutnya: isoTgl_(p.tglBerikutnya),
      Status: status, Keterangan: teks_(p.ket), Siklus_Regulasi: siklus }, dasar)]);
  }
  catat_(ctx.user.email, (p.perbarui ? 'Perbarui Siklus Layanan: ' : 'Tambah Layanan: ') + namaPT + ' - ' + teks_(p.nama));
  return { pesan: p.perbarui ? 'Siklus uji baru dicatat. Riwayat sebelumnya tetap tersimpan sebagai historis.' : 'Layanan ditambahkan.' };
} });

aksi('layanan.hapus', { tulis: true, roles: PERAN_CUST, fn: function (ctx, p) {
  if (!DB.get('Layanan_Customer', p.orderId)) throw tolak_('Data layanan tidak ditemukan.');
  DB.hapus('Layanan_Customer', p.orderId);
  catat_(ctx.user.email, 'Hapus Layanan: ' + p.orderId);
  return { pesan: 'Layanan dihapus.' };
} });

/**
 * Port per-QL dari syncConsultantAndSubCustomers_: QL Won → Customer konsultan (Mitra) + end-user, dan baris
 * Layanan_Customer per lokasi/cerobong (dedup per Nomor_QL_Asal). Tidak menghapus baris apa pun.
 */
function sinkronWonKeCustomer_(q) {
  if (!q || teks_(q.Status_QL).toLowerCase() !== 'won') return;
  var nomor = teks_(q.Nomor_QL), kat = kodeKategori_(q.Kategori_Layanan), cab = teks_(q.Kode_Cabang || 'PST');
  var cabang = cab === 'SMG' ? 'Semarang' : cab === 'MKS' ? 'Makassar' : cab === 'DPK' ? 'Depok' : 'Pusat', sales = teks_(q.Sales_Name) || 'Admin';
  var tglWon = teks_(q.Tanggal_Won || q.Timestamp) || sekarang_(), tUji = isoTgl_(tglWon) || hariIni_(), ts = sekarang_();
  var pm = uraiPerusahaan_(q.Nama_Perusahaan, q.Nama_Konsultan), kons = pm.konsultan;
  var custByNama = {};
  DB.all('Customers').forEach(function (c) {
    var k = (uraiPerusahaan_(c.Company_Name, c.Nama_Konsultan).company || '').toLowerCase(); if (!k) return;
    if (!custByNama[k] || (/konsultan/i.test(c.Tipe_Customer) && !/konsultan/i.test(custByNama[k].Tipe_Customer))) custByNama[k] = c;
  });
  var kunciLay = {};
  DB.all('Layanan_Customer').forEach(function (l) {
    kunciLay[teks_(l.Customer_ID) + '|' + teks_(l.Nama_Layanan).toLowerCase() + '|' + teks_(l.Unit_Cerobong).toLowerCase() + '|' + teks_(l.Nomor_QL_Asal).toLowerCase()] = 1;
    kunciLay[teks_(l.Customer_ID) + '|' + teks_(l.Nama_Layanan).toLowerCase() + '||'] = 1;
  });
  var pastikan = function (nama, konsNama, tipePaksa, industri) {
    var pp = uraiPerusahaan_(nama, konsNama), bersih = pp.company || normalNamaPT_(nama); if (!bersih) return null;
    var k = bersih.toLowerCase(), ada = custByNama[k];
    if (ada) {
      if (tipePaksa === 'Konsultan / Mitra' && ada.Tipe_Customer !== 'Konsultan / Mitra') DB.update('Customers', ada.ID, { Tipe_Customer: 'Konsultan / Mitra' });
      else if (konsNama && !ada.Nama_Konsultan) DB.update('Customers', ada.ID, { Nama_Konsultan: konsNama });
      return ada;
    }
    var baru = { ID: 'CUST-AUTO-' + Utilities.getUuid().slice(0, 8).toUpperCase(), Date_Won: tglWon, Company_Name: bersih, Industry: industri || '', Sales_In_Charge: sales,
      Cabang: cabang, Nama_Konsultan: konsNama || '', Tipe_Customer: tipePaksa || (konsNama ? 'End-User (via Konsultan)' : 'Direct') };
    DB.insert('Customers', [baru]); custByNama[k] = baru; return baru;
  };
  var sub = []; try { sub = JSON.parse(teks_(q.Sub_Companies_Json) || '[]') || []; } catch (e) { sub = []; }
  if (!sub.length && pm.company) { var dm = metaSiklus_('', kat); sub = [{ company: pm.company, stack: pm.stack || '', konsultan: kons || '', layanan: KATEGORI[kat] || 'Layanan ' + kat, siklusCode: dm.code, siklusLabel: dm.label }]; }
  var klienKons = {}, cerobongEU = {};
  if (kons) pastikan(kons, '', 'Konsultan / Mitra', 'Konsultan / Mitra B2B');
  sub.forEach(function (s, si) {
    var ps = uraiPerusahaan_(s.company || '', s.konsultan || kons), eu = ps.company, stk = teks_(s.stack || ps.stack), sk = ps.konsultan || kons || '';
    if (!eu) return;
    var viaK = sk && eu.toLowerCase() !== sk.toLowerCase();
    if (viaK) (klienKons[sk.toLowerCase()] = klienKons[sk.toLowerCase()] || {})[stk ? eu + ' (' + stk + ')' : eu] = 1;
    var c = pastikan(eu, viaK ? sk : '', viaK ? 'End-User (via Konsultan)' : 'Direct', ''); if (!c) return;
    if (stk) (cerobongEU[eu.toLowerCase()] = cerobongEU[eu.toLowerCase()] || {})[stk] = 1;
    var cm = metaSiklus_(s.siklusCode || '', kat), judul = teks_(s.layanan || KATEGORI[kat] || 'Pengujian Lab'), entri = [];
    if (cm.isDualCems) {
      entri.push({ n: stk ? 'Audit Tahunan CEMS - ' + judul + ' (' + stk + ')' : 'Audit Tahunan CEMS - ' + judul, s: '1 Tahun (Audit Tahunan CEMS)', b: tambahBulan_(tUji, 12), k: 'Audit Tahunan (RCA/RA/RATA/CGA) • Ref: ' + nomor });
      entri.push({ n: stk ? 'Re-integrasi CEMS (' + stk + ')' : 'Re-integrasi CEMS', s: '3 Tahun (Re-integrasi CEMS)', b: tambahBulan_(tUji, 36), k: 'Siklus Re-integrasi 3 Tahunan per Cerobong • Ref: ' + nomor });
    } else entri.push({ n: stk ? judul + ' (' + stk + ')' : judul, s: cm.label, b: tambahBulan_(tUji, cm.months), k: 'Ref: ' + nomor });
    entri.forEach(function (e, ei) {
      var k1 = c.ID + '|' + e.n.toLowerCase() + '|' + stk.toLowerCase() + '|' + nomor.toLowerCase(), k2 = c.ID + '|' + e.n.toLowerCase() + '||';
      if (kunciLay[k1] || kunciLay[k2]) return;
      DB.insert('Layanan_Customer', [{ Order_ID: 'ORD-' + String(q.QL_ID).replace('QL-', '') + '-' + (si + 1) + '-' + (ei + 1), Customer_ID: c.ID, Nama_Layanan: e.n, Tgl_Uji_Terakhir: tUji,
        Tgl_Uji_Berikutnya: e.b, Status: 'Aktif', Keterangan: e.k + (sk && viaK ? ' • via ' + sk : ''), Timestamp: ts, Nama_Perusahaan: eu, Unit_Cerobong: stk, Siklus_Regulasi: e.s,
        Tipe_Masuk: viaK ? 'Via Konsultan' : 'Direct', Nama_Konsultan: viaK ? sk : '', Nomor_QL_Asal: nomor }]);
      kunciLay[k1] = 1;
    });
  });
  Object.keys(klienKons).forEach(function (k) { var c = custByNama[k]; if (c) { var ada = teks_(c.Daftar_Klien_atau_Cerobong), baru = Object.keys(klienKons[k]).filter(function (x) { return ada.indexOf(x) < 0; }); if (baru.length) DB.update('Customers', c.ID, { Daftar_Klien_atau_Cerobong: (ada ? ada + '; ' : '') + baru.join('; ') }); } });
  Object.keys(cerobongEU).forEach(function (k) { var c = custByNama[k]; if (c && !/konsultan/i.test(c.Tipe_Customer)) { var ada = teks_(c.Daftar_Klien_atau_Cerobong), baru = Object.keys(cerobongEU[k]).filter(function (x) { return ada.indexOf(x) < 0; }); if (baru.length) DB.update('Customers', c.ID, { Daftar_Klien_atau_Cerobong: ada ? ada + ', ' + baru.join(', ') : 'Cerobong/Stack: ' + baru.join(', ') }); } });
}
