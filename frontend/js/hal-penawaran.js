/* PENAWARAN & RAB (Fase 4a) — daftar penawaran (QL lama + RAB) dan editor penawaran berbasis RAB.
 * Total, potongan, dan approval dihitung SEKETIKA di peramban (hitung-rab.js = mesin yang sama dengan server).
 * Untuk sales, batas bawah sales per item dan tingkat approval diminta ke server di latar (tanpa menahan ketikan). Margin tidak dikirim ke sales. */
aksiBaca('rab.master pen.get pen.hitung dok.kop pen.surat');

var TIPE_ITEM = { Pengujian: 'Pengujian', Paket: 'Paket jasa', Operasional: 'Operasional' };
var SATUAN_UMUM = ['Titik', 'Sampel', 'Stack', 'Unit', 'Paket', 'Lokasi', 'Orang', 'Hari', 'Kali', 'Mobil', 'Alat', 'Lot', 'Ls'];

function masterRab() {
  // katalog jarang berubah: setelah menyimpan penawaran tidak perlu diambil ulang (cukup segarkan di latar bila > 1 menit, agar harga baru dari orang lain ikut masuk)
  var e = Data.c[Data.kunci('rab.master', {})];
  if (e && e.d) { if (Date.now() - e.t > 60000) Data._jaringan('rab.master', {}, Data.kunci('rab.master', {}), true); return Promise.resolve(e.d); }
  return Q('rab.master', {}, { ttl: 600000 });
}
function angkaDesimal(v) { var n = parseFloat(String(v === undefined || v === null ? '' : v).replace(',', '.')); return isNaN(n) ? 0 : n; }
function persen(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('id-ID') + '%'; }

/* ------------------------------------------------------------ editor */
var Pen = {
  E: null,                                    // { id, q, M, calc, srv, dirty, statusQL }
  kunci: function (ed) { return 'rab_ed_' + ed; },
  akar: function () { return (Router.ctx && Router.ctx.el) || document; },

  baru: function (M, awal) {
    awal = awal || {};
    var kat = awal.Kategori_CRM || '01';
    return { ID_Draft: '', Level_Pembuat: (M.cfg || {}).MARGIN_DIREKTUR ? Pen.levelApr() : 0, Tipe_Penawaran: awal.Tipe_Penawaran || 'RAB', Kategori_CRM: kat, Nama_Pelanggan: awal.company || '', Lead_Cust_ID: awal.leadId || '', Nama_Konsultan: awal.konsultan || '',
      Kepada_Yth: '', Alamat: '', Perihal: Pen.perihalAwal(kat), Lokasi_Pekerjaan: '', Nomor_Tender: '', Deadline_Tender: '', Termin: SKEMA_BAYAR[0],
      Status_PPN: STATUS_PPN[0][0], Diskon_Persen: 0, Diskon_Nominal: 0, lokasi: [], variabel: { masa_berlaku: (Sesi.boot.pengaturan && Sesi.boot.pengaturan.qlBerlaku) || 30, periode_sampling: '', lama_analisa: 14, hp_sales: Pen.hpSaya(), peran_konsultan: 'PERANTARA' },
      ketentuan: Pen.ketentuanAwal(M, kat), biayaInternal: [], lain: [], sections: [{ kode: 'A', judul: 'Lingkup Pekerjaan', items: [] }] };
  },
  perihalAwal: function (kat) { return kat === '01' ? 'Penawaran Pengambilan dan Analisa Laboratorium' : 'Penawaran Harga'; },
  /* Nomor HP di penawaran diingat per perangkat, jadi cukup diisi sekali. */
  hpSaya: function (isi) { try { if (isi !== undefined) localStorage.setItem('ek_hp_penawaran', isi); return localStorage.getItem('ek_hp_penawaran') || ''; } catch (e) { return ''; } },
  ketentuanAwal: function (M, kat) { return (M.ketentuan || []).filter(function (k) { return k.Default && (k.Kategori_CRM === 'ALL' || k.Kategori_CRM === kat); }).map(function (k) { return k.Teks; }); },

  /* salinan bersih untuk mesin hitung / server */
  bersih: function () {
    var el = Router.ctx && Router.ctx.el, nm = el && $('[name=company]', el), ks = el && $('[name=konsultan]', el);
    if (nm && !nm.disabled) Pen.E.q.Nama_Pelanggan = nm.value.trim();       // nilai dari daftar saran diisi tanpa event input
    if (ks && !ks.disabled) Pen.E.q.Nama_Konsultan = ks.value.trim();
    var q = JSON.parse(JSON.stringify(Pen.E.q));
    q.sections.forEach(function (s) { s.items.forEach(function (it) { delete it._manual; delete it._buka; delete it._hargaOto; }); });
    if (!Pen.E.M.lihatHpp) { delete q.lain; if (!Pen.E.M.biayaSales) delete q.biayaInternal; }
    return q;
  },
  hitung: function () { var E = Pen.E; E.calc = hitungPenawaran_(Pen.bersih(), E.M, E.M.cfg); if (!E.M.lihatHpp) Pen.terapkanBatas(E.calc); return E.calc; },
  levelApr: function () { return (Sesi.boot && Sesi.boot.hak && Sesi.boot.hak.approvalHarga) || 0; },
  /* Batas bawah butuh HPP yang tidak dikirim ke sales. Server mengirim angka batasnya (tanpa HPP), disimpan per "isi item"
   * sehingga mengetik harga tetap seketika: warna merah & tingkat approval dihitung di peramban tanpa menunggu server. */
  sigItem: function (it) {
    var p = (it.params || []).filter(function (x) { return x.dipilih !== false; }).map(function (x) { return x.id || x; }).sort().join(',');
    return [it.Tipe, it.ID_Regulasi || '', it.ID_Paket || '', it.Kode_Komponen || '', p, it.Ditanggung ? 1 : 0].concat(it.Ops ? [JSON.stringify(rapiOps_(it.Ops))] : []).join('|');
  },
  serapBatas: function (q, c) {
    var E = Pen.E; if (!E || !c || !c.sections) return;
    E.batas = E.batas || {};
    (q.sections || []).forEach(function (s, si) { (s.items || []).forEach(function (it, ii) {
      var o = c.sections[si] && c.sections[si].items[ii]; if (!o) return;
      E.batas[Pen.sigItem(it)] = { bb: o.Harga_Batas_Bawah || 0, bm: o.Harga_Batas_Manajer || 0, bd: o.Harga_Batas_Direktur || 0, rek: o.Harga_Rekomendasi || 0 };
    }); });
  },
  terapkanBatas: function (c) {
    var E = Pen.E, B = E.batas || {}, t = c.totals, daftar = [], tb = 0;
    if (Pen.batasSales()) {                                                 // server f5k: satu batas per item, dibandingkan dengan harga setelah diskon
      var f = t.Subtotal > 0 ? (t.Subtotal - t.Diskon) / t.Subtotal : 1, sales = !(E.q.Level_Pembuat >= 1);
      c.sections.forEach(function (s, si) { s.items.forEach(function (o, ii) {
        var src = E.q.sections[si] && E.q.sections[si].items[ii], b = src && B[Pen.sigItem(src)];
        o._batasTunggu = !b; o.Harga_Batas_Bawah = b ? b.bb : 0; if (b) o.Harga_Rekomendasi = b.bb;
        o.Di_Bawah_Batas = sales && !!b && !o.Ditanggung && o.Harga_Satuan * f < b.bb - 0.5;
        if (o.Di_Bawah_Batas) daftar.push({ deskripsi: o.Deskripsi || '-', harga: Math.round(o.Harga_Satuan * f), batas: b.bb });
      }); });
      c.approval.bawahBatas = daftar; t.Tier = daftar.length ? 1 : 0;
      return;
    }
    c.sections.forEach(function (s, si) { s.items.forEach(function (o, ii) {
      var src = E.q.sections[si] && E.q.sections[si].items[ii], b = src && B[Pen.sigItem(src)];
      if (!b) { o._batasTunggu = true; return; }
      o.Harga_Batas_Bawah = b.bb; o.Harga_Batas_Manajer = b.bm; o.Harga_Batas_Direktur = b.bd; if (b.rek) o.Harga_Rekomendasi = b.rek;
      o.Di_Bawah_Batas = !o.Ditanggung && b.bb > 0 && o.Harga_Satuan < b.bb;
      o.Tier_Item = o.Di_Bawah_Batas ? tingkatItem_(o.Harga_Satuan, b.bm, b.bd) : 0;
      if (o.Tier_Item) { daftar.push({ deskripsi: o.Deskripsi || '-', harga: o.Harga_Satuan, batas: b.bb, tier: o.Tier_Item }); if (o.Tier_Item > tb) tb = o.Tier_Item; }
    }); });
    // potongan hanya berlaku untuk item yang diketahui tanpa HPP (batas bawah 0); item ber-HPP cukup dijaga batas bawah & margin
    var pot = 0, cfg = E.M.cfg || {}, potSpv = cfg.POTONGAN_SPV_MAKS === undefined ? 10 : Number(cfg.POTONGAN_SPV_MAKS);
    c.sections.forEach(function (s, si) { s.items.forEach(function (o, ii) {
      var src = E.q.sections[si] && E.q.sections[si].items[ii], b = src && B[Pen.sigItem(src)];
      if (b && !(b.bb > 0) && o.Potongan_Persen > pot) pot = o.Potongan_Persen;
    }); });
    t.Potongan_Maks = pot; t.Tier_Potongan = pot <= 0 ? 0 : (pot <= potSpv + 1e-9 ? 1 : 2);
    t.Tier_Batas = tb; t.Tier = tingkatPembuat_(Math.max(t.Tier_Margin || 0, t.Tier_Potongan, tb), E.q.Level_Pembuat); c.approval.bawahBatas = daftar;
  },
  /* tingkat approval yang berlaku sekarang (sales: margin dari server, batas & potongan dari peramban) */
  tier: function () {
    var E = Pen.E, t = E.calc.totals, srv = E.srv && E.srv.totals;
    if (Pen.batasSales()) return srv ? srv.Tier : t.Tier;
    var tierM = E.M.lihatHpp ? t.Tier_Margin : (srv ? srv.Tier_Margin : 0);
    return tingkatPembuat_(Math.max(t.Tier_Potongan || 0, tierM || 0, t.Tier_Batas || 0), E.q.Level_Pembuat);
  },

  /* layar sales dengan satu batas harga (server f5k ke atas) */
  batasSales: function () { var M = Pen.E.M; return !M.lihatHpp && !!(M.cfg || {}).BATAS_SALES; },
  /* Emisi cerobong yang punya partikulat: '' bila tidak berlaku, 'iso' atau 'non' */
  modeIso: function (it) {
    var M = Pen.E.M; if (it.Tipe !== 'Pengujian' || !it.ID_Regulasi || !(M.cfg || {}).ISO) return '';
    if (!Pen.paramReg(it.ID_Regulasi).some(function (x) { return peranIso_(x.p) === 'partikulat'; })) return '';
    var peta = {}; M.parameter.forEach(function (p) { peta[p.ID_Parameter] = p; });
    return (it.params || []).some(function (x) { return x.dipilih !== false && peta[x.id] && peranIso_(peta[x.id]) === 'iso'; }) ? 'iso' : 'non';
  },
  /* Isokinetik: pilih %I dan data khususnya. Regulasi yang belum mencantumkannya mengambil dari master (yang paling banyak dipakai). */
  pilihIso: function (it, iso) {
    var M = Pen.E.M, peta = {}, diReg = {}, pakai = {};
    M.parameter.forEach(function (p) { peta[p.ID_Parameter] = p; });
    M.regParam.forEach(function (x) { pakai[x[1]] = (pakai[x[1]] || 0) + 1; if (x[0] === it.ID_Regulasi) diReg[x[1]] = 1; });
    it.params = (it.params || []).filter(function (x) { var pr = peta[x.id] && peranIso_(peta[x.id]); return diReg[x.id] || iso || (pr !== 'iso' && pr !== 'khusus'); });
    it.params.forEach(function (x) {
      var pr = peta[x.id] ? peranIso_(peta[x.id]) : '';
      if (pr === 'iso' || pr === 'khusus') x.dipilih = iso; else if (pr === 'partikulat' && iso) x.dipilih = true;
    });
    if (iso) [/isokinetik/i, /titik lintas/i, /bobot molekul/i, /uap air/i].forEach(function (re) {
      if (it.params.some(function (x) { return peta[x.id] && re.test(peta[x.id].Nama_Parameter); })) return;
      var p = M.parameter.filter(function (p) { return pakai[p.ID_Parameter] && p.Aktif !== 'Usulan' && re.test(p.Nama_Parameter); }).sort(function (a, b) { return pakai[b.ID_Parameter] - pakai[a.ID_Parameter]; })[0];
      if (p) it.params.push({ id: p.ID_Parameter, dipilih: true });
    });
  },
  htmlIso: function (it, k) {
    var mode = Pen.modeIso(it); if (!mode) return '';
    return '<div class="baris" style="margin:10px 0 2px;gap:10px"><b class="kecil">Partikulat dikerjakan</b><div class="pil">' + [['non', 'Tanpa isokinetik'], ['iso', 'Isokinetik']].map(function (x) {
      return '<button type="button" data-aksi="mode-iso" data-id="' + k + '|' + x[0] + '" aria-pressed="' + (mode === x[0]) + '" class="' + (mode === x[0] ? 'aktif' : '') + '"' + (Pen.terkunci() ? ' disabled' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>' +
      (mode === 'iso' ? '<span class="kecil redup">Satu harga, sudah termasuk partikulat dan parameter pendukung.</span>' : '') + '</div>';
  },
  /* harga di daftar parameter: pendukung Rp 0, partikulat ikut harga isokinetik */
  hargaParam: function (it, x, mode) {
    var p = x.p, iso = mode === 'iso', pr = peranIso_(p), tarif = function (id) { return (Pen.E.M.parameter.filter(function (q) { return q.ID_Parameter === id; })[0] || {}); };
    if ((Pen.E.M.cfg || {}).ISO && (x.rel[5] === 'Pendukung' || (iso && pr === 'khusus' && !adaBakuMutu_(x.rel[4])))) return { h: 'Rp 0', l: ' <span class="lencana hijau">pendukung</span>' };
    if (iso && pr === 'partikulat' && (it.params || []).some(function (q) { var t = q.dipilih !== false && tarif(q.id); return t && peranIso_(t) === 'iso' && (t.Harga_Standar || 0) >= (p.Harga_Standar || 0); })) return { h: 'termasuk', l: ' <span class="lencana biru">isokinetik</span>' };
    return { h: p.Harga_Standar ? rp(p.Harga_Standar) : '-', l: x.rel[5] === 'Y' ? ' <span class="lencana kuning">wajib</span>' : '' };
  },

  /* harga standar bawaan per item (dari master) */
  hargaStd: function (it) {
    var M = Pen.E.M;
    if (it.Tipe === 'Pengujian') {
      return hitungPenawaran_({ sections: [{ items: [it] }] }, M, M.cfg || {}).sections[0].items[0].Harga_Standar;   // aturan pendukung dan isokinetik sama dengan mesin hitung
    }
    if (it.Tipe === 'Paket') { var pk = M.paket.filter(function (x) { return x.ID_Paket === it.ID_Paket; })[0]; return pk ? pk.Harga_Standar : 0; }
    var k = M.komponen.filter(function (x) { return x.Kode === it.Kode_Komponen; })[0]; return k ? k.Harga_Jual_Standar : 0;
  },
  /* parameter di luar regulasi (ditambah manual / usulan sales) */
  htmlParamLain: function (it, k, daftar, dipilih) {
    var M = Pen.E.M, peta = {}, diReg = {}; M.parameter.forEach(function (p) { peta[p.ID_Parameter] = p; }); daftar.forEach(function (x) { diReg[x.p.ID_Parameter] = 1; });
    var mode = Pen.modeIso(it);
    return (it.params || []).filter(function (p) { return !diReg[p.id]; }).map(function (x) {
      var p = peta[x.id] || { ID_Parameter: x.id, Nama_Parameter: x.nama || x.id, Satuan: x.satuan || '' };
      var hp = Pen.hargaParam(it, { p: p, rel: [] }, mode);
      return '<label class="param"><input type="checkbox" data-param="' + k + '" value="' + esc(p.ID_Parameter) + '"' + (dipilih[p.ID_Parameter] ? ' checked' : '') + '><span><b>' + esc(p.Nama_Parameter) + '</b> <span class="lencana biru">tambahan</span>' + hp.l +
        (p.Aktif === 'Usulan' ? ' <span class="lencana kuning">usulan, belum diverifikasi</span>' : '') + '<small>' + esc([p.Satuan, p.Metode_Analisis].filter(Boolean).join(' · ')) + '</small></span><span class="kecil mono">' + hp.h + '</span></label>';
    }).join('');
  },
  tambahParam: function (k, p) {
    var it = Pen.item(k); if (!it) return;
    it.params = it.params || [];
    var ada = it.params.filter(function (x) { return x.id === p.ID_Parameter; })[0];
    if (ada) ada.dipilih = true; else it.params.push({ id: p.ID_Parameter, dipilih: true });
    it._manual = false; Pen.setDefaultItem(it); it._buka = true; Pen.ubah({ items: true });
  },
  /* regulasi di item berganti: daftar parameter diisi ulang dari regulasinya */
  pakaiReg: function (it) {
    var daftar = Pen.paramReg(it.ID_Regulasi), adaWajib = daftar.some(function (x) { return x.rel[5] === 'Y'; });
    it.params = daftar.map(function (x) { return { id: x.p.ID_Parameter, dipilih: !adaWajib || x.rel[5] === 'Y' || x.rel[5] === 'Pendukung' }; });
    if (Pen.modeIso(it)) Pen.pilihIso(it, true);                         // emisi cerobong: bawaan isokinetik, bisa diganti di item
    it._buka = true;
    var rg = Pen.E.M.regulasi.filter(function (r) { return r.ID_Regulasi === it.ID_Regulasi; })[0]; if (rg && !it.Kode_Matriks) it.Kode_Matriks = rg.Kode_Matriks;
    Pen.setDefaultItem(it); Pen.ubah({ items: true });
  },
  paramReg: function (reg) {
    var M = Pen.E.M, peta = {}; M.parameter.forEach(function (p) { peta[p.ID_Parameter] = p; });
    return M.regParam.filter(function (x) { return x[0] === reg; }).sort(function (a, b) { return a[2] - b[2]; }).map(function (x) { return { rel: x, p: peta[x[1]] }; }).filter(function (x) { return x.p; });
  },

  /* ---------- tampilan ---------- */
  render: function (ctx) {
    var ed = ctx.q.ed, tunggu = [masterRab()];
    if (ed !== 'baru') tunggu.push(Q('pen.get', { id: ed }, { ttl: 600000 }));
    return Promise.all(tunggu).then(function (h) {
      if (ctx.basi()) return;
      var M = h[0], simpan = HST[Pen.kunci(ed)];
      if (simpan && simpan.dirty) Pen.E = simpan;                                      // suntingan yang belum disimpan tidak hilang saat halaman digambar ulang
      else {
        var awal = ed === 'baru' ? (HST.rab_awal || {}) : null;
        Pen.E = HST[Pen.kunci(ed)] = { id: ed === 'baru' ? '' : ed, M: M, q: ed === 'baru' ? Pen.baru(M, awal) : h[1].quote, statusQL: ed === 'baru' ? 'Draft' : h[1].statusQL, srv: ed === 'baru' ? null : h[1].calc, dirty: false };
        delete HST.rab_awal;
      }
      var gantiM = Pen.E.M !== M; Pen.E.M = M;
      if (gantiM && !Pen.E.id && Pen.E.dirty && Pen.hargaIkutMaster()) UI.toast('Harga katalog berubah. Harga item di penawaran ini sudah disesuaikan.', 'ok');
      if (!M.lihatHpp && Pen.E.srv && !Pen.E.dirty) Pen.serapBatas(Pen.E.q, Pen.E.srv);
      Data.prefetch([['ql.saran', {}]]);
      Pen.hitung();
      ctx.el.innerHTML = Pen.html();
      Pen.pasang(ctx);
      Pen.segarkanRingkas();
      if (!M.lihatHpp && Pen.E.q.sections.some(function (s) { return s.items.length; }) && !Pen.E.srv) Pen.mintaMargin();
    });
  },
  /* Penawaran yang belum pernah disimpan: harga yang tidak diketik sendiri mengikuti katalog terbaru. */
  hargaIkutMaster: function () {
    var n = 0;
    Pen.E.q.sections.forEach(function (s) { s.items.forEach(function (it) {
      if (it._manual || it.Ops) return;
      var h = Pen.hargaStd(it); if (h > 0 && h !== it.Harga_Satuan) { it.Harga_Satuan = h; n++; }
    }); });
    if (n) Pen.E.srv = null;
    return n;
  },
  terkunci: function () { return Pen.E.statusQL && Pen.E.statusQL !== 'Draft'; },

  html: function () {
    var E = Pen.E, q = E.q, M = E.M, kunci = Pen.terkunci();
    var kepala = '<div class="ed-atas"><button class="btn" data-aksi="kembali">' + ikon('kiri') + ' Daftar</button><div class="isi-penuh"><div class="tebal" style="font-size:17px">' +
      (q.Nomor_QL ? '<span class="mono">' + esc(q.Nomor_QL) + '</span>' : 'Penawaran baru') + '</div><div class="kecil redup" data-ed-status>' + Pen.teksStatus() + '</div></div>' +
      '<button class="btn" data-aksi="pratinjau">' + ikon('file') + ' Pratinjau</button>' +
      (kunci ? '' : '<button class="btn utama" data-aksi="simpan">' + ikon('cek') + ' Simpan draft</button>') +
      (q.QL_ID && E.statusQL === 'Draft' ? '<button class="btn hijau" data-aksi="kirim">' + ikon('unggah') + ' Kirim</button>' : '') + '</div>';
    if (M.kosong) kepala += '<div class="kartu isi peringatan" style="margin-bottom:14px">Katalog layanan belum ada. Minta Superadmin menjalankan <b>migrasiRabSalin()</b> di Apps Script.</div>';
    if (kunci) kepala += '<div class="kartu isi peringatan" style="margin-bottom:14px">Penawaran ini sudah berstatus <b>' + esc(E.statusQL) + '</b>. Isinya hanya bisa dilihat. Untuk mengubah harga atau item, buat revisi dari daftar penawaran.</div>';
    var tipe = '<div class="pil" data-pil-ed="Tipe_Penawaran">' + [['RAB', 'Penawaran biasa'], ['Tender', 'Tender']].map(function (x) { return '<button type="button" data-nilai="' + x[0] + '" class="' + (q.Tipe_Penawaran === x[0] ? 'aktif' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>';
    var pelanggan = '<div class="kartu isi"><div class="baris antara" style="margin-bottom:12px"><h3 class="ed-judul">1. Pelanggan</h3>' + tipe + '</div><div class="form">' +
      UI.bidang('Nama perusahaan', UI.input('company', q.Nama_Pelanggan, { ph: 'Ketik nama perusahaan, mis. PT Artolite', attr: ' data-f="Nama_Pelanggan"' }) + '<div class="status-pt" data-status-pt></div>', { wajib: true, penuh: true }) +
      UI.bidang('Kategori layanan', UI.pilih('kategori', KATEGORI_QL, q.Kategori_CRM, undefined, ' data-f="Kategori_CRM"')) +
      UI.bidang('Konsultan / referensi (opsional)', UI.input('konsultan', q.Nama_Konsultan, { ph: 'Klik untuk melihat daftar, atau ketik nama baru', attr: ' data-f="Nama_Konsultan"' }) + '<div class="bantu" data-kons-biasa></div>', { bantu: 'Kosongkan bila klien datang langsung.' }) +
      '<div class="penuh" data-kons>' + Pen.htmlKonsultan() + '</div>' +
      UI.bidang('Kepada Yth.', UI.input('kepada', q.Kepada_Yth, { ph: 'Mis. Bapak Budi (Manajer HSE)', attr: ' data-f="Kepada_Yth"' }) + '<div class="pil" data-kontak style="margin-top:6px"></div>') +
      UI.bidang('Perihal', UI.input('perihal', q.Perihal, { attr: ' data-f="Perihal"' })) +
      UI.bidang('Alamat', UI.input('alamat', q.Alamat, { attr: ' data-f="Alamat"' }), { penuh: true }) +
      UI.bidang('Lokasi pekerjaan', UI.input('lokasiKerja', q.Lokasi_Pekerjaan, { ph: 'Mis. Morowali, Sulawesi Tengah', attr: ' data-f="Lokasi_Pekerjaan"' })) +
      UI.bidang('Kalimat pembuka surat', '<textarea class="in" name="pembuka" rows="3" data-f="Paragraf_Pembuka" placeholder="' + esc(pembukaSurat_(q)) + '">' + esc(q.Paragraf_Pembuka || '') + '</textarea>', { penuh: true, bantu: 'Kosongkan untuk memakai kalimat bawaan yang tampak samar.' }) +
      '<div class="penuh ed-tender"' + (q.Tipe_Penawaran === 'Tender' ? '' : ' hidden') + '><div class="form">' +
        UI.bidang('Nomor tender / paket', UI.input('noTender', q.Nomor_Tender, { attr: ' data-f="Nomor_Tender"' })) +
        UI.bidang('Batas waktu pemasukan', UI.input('deadline', q.Deadline_Tender, { tipe: 'date', attr: ' data-f="Deadline_Tender"' })) + '</div></div>' +
      '</div></div>';
    var lokasi = '<div class="kartu isi"><div class="baris antara"><h3 class="ed-judul">2. End-user / cerobong <span class="redup kecil">(opsional, untuk pekerjaan via konsultan atau banyak cerobong)</span></h3>' +
      (kunci ? '' : '<button class="btn kecil" data-aksi="tempel-lokasi">Tempel daftar</button>') + '</div><div data-lokasi>' + Pen.htmlLokasi() + '</div></div>';
    var items = '<div class="kartu isi"><div class="baris antara" style="margin-bottom:6px"><h3 class="ed-judul">3. Item pekerjaan</h3>' +
      (kunci ? '' : '<button class="btn kecil" data-aksi="tambah-bagian">' + ikon('plus') + ' Bagian</button>') + '</div><div data-items>' + Pen.htmlItems() + '</div></div>';
    var harga = '<div class="kartu isi"><h3 class="ed-judul">4. Harga, pajak & pembayaran</h3><div class="form">' +
      UI.bidang('Status PPN', UI.pilih('ppn', STATUS_PPN, q.Status_PPN, undefined, ' data-f="Status_PPN"')) +
      UI.bidang('Diskon (%)', UI.input('diskonP', q.Diskon_Persen || '', { tipe: 'number', attr: ' step="0.01" min="0" max="100" data-f="Diskon_Persen"' }), { bantu: 'Diskon ikut dihitung sebagai potongan dari harga standar.' }) +
      UI.bidang('atau diskon nominal (Rp)', '<input class="in" name="diskonN" inputmode="numeric" data-rupiah data-f="Diskon_Nominal" value="' + (q.Diskon_Nominal ? Math.round(q.Diskon_Nominal).toLocaleString('id-ID') : '') + '" placeholder="0">') +
      (M.lihatHpp ? UI.bidang('PPh di RAB', UI.pilih('pph', pilihanPph_(M.cfg.PPH_PERSEN, q.PPh_Persen), nilaiPph_(M.cfg.PPH_PERSEN, q.PPh_Persen), undefined, ' data-f="PPh_Persen"'), { bantu: 'Hanya memengaruhi RAB dan margin. Tidak tercetak di surat penawaran.' }) : '') +
      '<fieldset class="penuh"><legend>Termin pembayaran</legend><div class="penuh" data-termin></div>' + UI.bidang('Tulisan di dokumen', UI.input('termin', q.Termin, { attr: ' data-f="Termin"' }), { penuh: true, bantu: 'Terisi otomatis dari daftar di atas. Boleh diedit bila kalimat di dokumen perlu berbeda.' }) + '</fieldset>' +
      Pen.htmlRekening() + '</div></div>';
    var ket = '<div class="kartu isi"><div class="baris antara"><h3 class="ed-judul">5. Ketentuan</h3>' + (kunci ? '' : '<div class="baris"><button class="btn kecil" data-aksi="ket-katalog">Muat dari katalog</button><button class="btn kecil" data-aksi="ket-tambah">' + ikon('plus') + ' Ketentuan</button></div>') + '</div>' +
      '<div class="form" style="margin:10px 0">' +
      UI.bidang('Masa berlaku (hari)', UI.input('vMasa', q.variabel.masa_berlaku, { tipe: 'number', attr: ' data-v="masa_berlaku"' })) +
      UI.bidang('Periode sampling', UI.input('vPeriode', q.variabel.periode_sampling, { ph: 'Mis. Semester I 2027', attr: ' data-v="periode_sampling"' }), { wajib: true }) +
      UI.bidang('Lama analisa (hari kerja)', UI.input('vLama', q.variabel.lama_analisa, { tipe: 'number', attr: ' data-v="lama_analisa"' })) +
      UI.bidang('Nomor HP Anda di penawaran', UI.input('vHp', q.variabel.hp_sales || '', { ph: 'Mis. 0812 3456 7890', attr: ' data-v="hp_sales"' }), { wajib: true, bantu: 'Tercetak di surat sebagai {hp_sales}. Diingat di perangkat ini untuk penawaran berikutnya.' }) +
      '<div class="bantu penuh">Tulisan seperti {masa_berlaku}, {periode_sampling}, {lama_analisa}, {termin}, {rekening} otomatis diganti saat dokumen dibuat.</div></div>' +
      '<div data-ket>' + Pen.htmlKetentuan() + '</div></div>';
    var internal = !M.lihatHpp && M.biayaSales ? '<div class="kartu isi"><h3 class="ed-judul">6. Biaya tambahan RAB <span class="lencana">tidak tercetak di penawaran</span></h3><div data-internal>' + Pen.htmlInternal() + '</div></div>' : M.lihatHpp ? '<div class="kartu isi"><h3 class="ed-judul">6. Biaya internal RAB <span class="lencana">tidak tercetak di penawaran</span></h3><div data-internal>' + Pen.htmlInternal() + '</div></div>' : '';
    return kepala + '<div class="ed-kisi"><div class="ed-kolom' + (kunci ? ' ed-baca' : '') + '">' + pelanggan + lokasi + items + harga + ket + internal + '</div><aside class="ed-ringkas kartu isi" data-ringkas></aside></div>';
  },
  /* Rekening kantor yang tercetak di ketentuan. Daftarnya diatur Superadmin; pilihan pertama adalah rekening utama. */
  htmlRekening: function () {
    var E = Pen.E, daftar = (E.M.dok || {}).REKENING_PILIHAN, kini = E.q.variabel.rekening || ''; if (!daftar) return '';
    var label = function (r) { var b = r.split('\n'), no = b.slice(1).join(' ').match(/\d[\d .-]{4,}\d/); return b[0] + (no ? ' · ' + no[0] : ''); };
    var pil = daftar.map(function (r, i) { return i ? [r, label(r)] : ['', (r ? label(r) : 'Belum diisi') + ' (utama)']; });
    if (daftar.length > 1) pil.push(['SEMUA', 'Cetak semua rekening']);
    if (kini && kini !== 'SEMUA' && daftar.indexOf(kini) < 0) pil.push([kini, label(kini) + ' (tidak ada lagi di daftar)']);
    return UI.bidang('Rekening pembayaran', UI.pilih('vRekening', pil, kini, undefined, ' data-v="rekening"'), { penuh: true, bantu: 'Tercetak di ketentuan yang memuat {rekening}.' + (daftar.length < 2 ? ' Pilihan lain ditambahkan di Superadmin, tab Pengaturan sistem.' : '') });
  },
  teksStatus: function () {
    var E = Pen.E, s = [];
    s.push(E.q.Tipe_Penawaran === 'Tender' ? 'Tender' : 'Penawaran');
    s.push(E.statusQL || 'Draft');
    if (E.q.Approval_Status) s.push('<span style="color:var(--' + (E.q.Approval_Status === 'Disetujui' ? 'hijau' : E.q.Approval_Status === 'Ditolak' ? 'merah' : 'kuning') + ')">approval ' + esc(E.q.Approval_Status.toLowerCase()) + '</span>');
    if (E.q.Sales_Nama) s.push(esc(E.q.Sales_Nama));
    return s.join(' · ') + (E.dirty ? ' · <span style="color:var(--kuning)">ada perubahan belum disimpan</span>' : (E.q.ID_Draft ? ' · tersimpan' : ''));
  },
  htmlLokasi: function () {
    var L = Pen.E.q.lokasi, kunci = Pen.terkunci();
    if (!L.length) return '<div class="kecil redup" style="margin-top:6px">Belum ada. Tambahkan bila penawaran mencakup beberapa perusahaan atau cerobong (mis. pekerjaan dari konsultan). Saat Deal, tiap end-user otomatis tercatat sebagai Customer via konsultan.</div>' +
      (kunci ? '' : '<button class="btn kecil" style="margin-top:8px" data-aksi="tambah-lokasi">' + ikon('plus') + ' End-user</button>');
    return '<table class="tb ed-tb"><thead><tr><th style="width:36px">#</th><th>Perusahaan end-user</th><th>Kode / nama cerobong</th><th></th></tr></thead><tbody>' + L.map(function (l, i) {
      return '<tr><td class="redup">' + (i + 1) + '</td><td><input class="in" data-lok="' + i + '" data-k="company" value="' + esc(l.company) + '" placeholder="PT ..."></td>' +
        '<td><input class="in" data-lok="' + i + '" data-k="stack" value="' + esc(l.stack) + '" placeholder="Mis. Boiler 1 / S-03"></td>' +
        '<td>' + (kunci ? '' : '<button class="btn kecil merah" data-aksi="hapus-lokasi" data-id="' + i + '">' + ikon('hapus') + '</button>') + '</td></tr>';
    }).join('') + '</tbody></table><div class="baris" style="margin-top:8px">' + (kunci ? '' : '<button class="btn kecil" data-aksi="tambah-lokasi">' + ikon('plus') + ' End-user</button>') +
      '<span class="kecil redup">' + L.length + ' lokasi/cerobong. Item bersatuan Stack otomatis memakai jumlah ini.</span></div>';
  },
  htmlItems: function () {
    var q = Pen.E.q, kunci = Pen.terkunci();
    return q.sections.map(function (s, si) {
      return '<div class="ed-bagian"><div class="baris" style="margin:12px 0 8px"><span class="lencana biru">' + esc(s.kode) + '</span><input class="in isi-penuh" data-bag="' + si + '" value="' + esc(s.judul) + '" placeholder="Judul bagian">' +
        (q.sections.length > 1 && !kunci ? '<button class="btn kecil merah" data-aksi="hapus-bagian" data-id="' + si + '">' + ikon('hapus') + '</button>' : '') + '</div>' +
        s.items.map(function (it, ii) { return Pen.htmlItem(it, si, ii); }).join('') +
        (s.items.length ? '' : '<div class="kecil redup" style="padding:6px 2px">Belum ada item di bagian ini.</div>') +
        (kunci ? '' : '<div class="baris" style="margin-top:8px">' + Object.keys(TIPE_ITEM).map(function (t) { return '<button class="btn kecil lembut" data-aksi="tambah-item" data-id="' + si + ':' + t + '">' + ikon('plus') + ' ' + TIPE_ITEM[t] + '</button>'; }).join('') +
          (OpsForm.tersedia() ? '<button class="btn kecil lembut" data-aksi="ops-tambah" data-id="' + si + '">' + ikon('calc') + ' Hitung biaya operasional</button>' : '') + '</div>') +
        '</div>';
    }).join('');
  },
  namaReg: function (it) {
    var r = Pen.E.M.regulasi.filter(function (x) { return x.ID_Regulasi === it.ID_Regulasi; })[0];
    return r ? r.Nama_Sheet_LHU || r.Judul_Regulasi : it.ID_Regulasi ? 'Regulasi ini sudah tidak aktif' : '';
  },
  /* Regulasi dicari dengan mengetik nama, judul, atau wilayahnya. Pilihan diteruskan ke select tersembunyi supaya alurnya sama. */
  pasangCariReg: function () {
    $$('input[data-cari-reg]', Pen.akar()).forEach(function (inp) {
      if (inp._siap || inp.disabled) return; inp._siap = true;
      var k = inp.getAttribute('data-cari-reg'), awal = inp.value;
      inp.addEventListener('focus', function () { inp.value = ''; });                    // nama yang terpilih tetap terbaca sebagai petunjuk
      inp.addEventListener('blur', function () { inp.value = awal; });
      UI.saran(inp, { semua: true, kosong: 'Tidak ada regulasi yang cocok. Periksa juga pilihan matriksnya.',
        daftar: function () {
          var it = Pen.item(k), mat = {}; Pen.E.M.matriks.forEach(function (m) { mat[m.Kode_Matriks] = m.Nama_Matriks; });
          return Promise.resolve(Pen.E.M.regulasi.filter(function (r) { return (!it.Kode_Matriks || r.Kode_Matriks === it.Kode_Matriks) && Pertek.cocok(r); }).map(function (r) {
            var n = r.Nama_Sheet_LHU || r.Judul_Regulasi, m = it.Kode_Matriks ? '' : mat[r.Kode_Matriks] || r.Kode_Matriks;
            return { n: n, id: r.ID_Regulasi, sub: esc(m || (r.Judul_Regulasi !== n ? r.Judul_Regulasi : '')), cari: [r.Judul_Regulasi, r.Wilayah, m].join(' ') };
          }));
        },
        pilih: function (h) { awal = h.n; var sel = $('select[data-it="' + k + '"][data-k=ID_Regulasi]', Pen.akar()); sel.value = h.id; sel.dispatchEvent(new Event('change', { bubbles: true })); } });
    });
  },
  htmlItem: function (it, si, ii) {
    var M = Pen.E.M, k = si + '.' + ii, pilihUtama = '';
    if (it.Tipe === 'Pengujian') {
      var regs = M.regulasi.filter(function (r) { return !it.Kode_Matriks || r.Kode_Matriks === it.Kode_Matriks; });
      pilihUtama = '<select class="in" data-it="' + k + '" data-k="Kode_Matriks">' + UI.pilihan(M.matriks.map(function (m) { return [m.Kode_Matriks, m.Nama_Matriks]; }), it.Kode_Matriks, '-- Matriks --') + '</select>' +
'<span class="cari-reg"><input class="in" data-cari-reg="' + k + '" value="' + esc(Pen.namaReg(it)) + '" placeholder="' + esc(Pen.namaReg(it) || 'Ketik untuk mencari regulasi…') + '" aria-label="Regulasi / baku mutu"></span>' +
        '<select data-it="' + k + '" data-k="ID_Regulasi" hidden>' + UI.pilihan(regs.map(function (r) { return [r.ID_Regulasi, r.Nama_Sheet_LHU || r.Judul_Regulasi]; }), it.ID_Regulasi, '-- Regulasi / baku mutu --') + '</select>';
    } else if (it.Tipe === 'Paket') {
      pilihUtama = '<select class="in" data-it="' + k + '" data-k="ID_Paket">' + UI.pilihan(M.paket.map(function (p) { return [p.ID_Paket, p.Nama_Paket]; }), it.ID_Paket, '-- Paket jasa --') + '</select>';
    } else if (it.Ops && OpsForm.tersedia()) {
      pilihUtama = '<span class="isi-penuh kecil redup">' + esc(OpsForm.ringkas(it.Ops)) + '</span>' + (Pen.terkunci() ? '' : '<button class="btn kecil" data-aksi="ops-ubah" data-id="' + k + '">' + ikon('edit') + ' Ubah hitungan</button>') +
        '<label class="cek kecil"><input type="checkbox" data-it="' + k + '" data-k="Ditanggung"' + (it.Ditanggung ? ' checked' : '') + '> Ditanggung pelanggan</label>';
    } else {
      pilihUtama = '<select class="in" data-it="' + k + '" data-k="Kode_Komponen">' + UI.pilihan(M.komponen.filter(function (x) { return x.Kelompok !== 'Lain-lain'; }).map(function (x) { return [x.Kode, x.Nama]; }), it.Kode_Komponen, '-- Komponen --') + '</select>' +
        '<label class="cek kecil"><input type="checkbox" data-it="' + k + '" data-k="Ditanggung"' + (it.Ditanggung ? ' checked' : '') + '> Ditanggung pelanggan</label>';
    }
    var sat = function (nama, v) { return '<input class="in" data-it="' + k + '" data-k="' + nama + '" value="' + esc(v || '') + '" list="daftar-satuan" placeholder="Satuan">'; };
    var params = '';
    if (it.Tipe === 'Pengujian' && it.ID_Regulasi) {
      var daftar = Pen.paramReg(it.ID_Regulasi), dipilih = {}; (it.params || []).forEach(function (p) { if (p.dipilih !== false) dipilih[p.id] = 1; });
      var adaDiReg = {}; daftar.forEach(function (x) { adaDiReg[x.p.ID_Parameter] = 1; });
      var n = (it.params || []).filter(function (p) { return p.dipilih !== false; }).length, nLain = (it.params || []).filter(function (p) { return !adaDiReg[p.id]; }).length;
      var mode = Pen.modeIso(it);
      params = Pen.htmlIso(it, k) + '<details class="ed-param"' + (it._buka ? ' open' : '') + ' data-buka="' + k + '"><summary>Parameter: <b>' + n + '</b> dari ' + (daftar.length + nLain) + ' dipilih</summary>' +
        '<div class="baris" style="margin:8px 0"><button class="btn kecil" data-aksi="param-semua" data-id="' + k + '">Pilih semua</button><button class="btn kecil" data-aksi="param-wajib" data-id="' + k + '">Wajib saja</button></div><div class="param-daftar">' +
        daftar.map(function (x) {
          var p = x.p, hp = Pen.hargaParam(it, x, mode); return '<label class="param"><input type="checkbox" data-param="' + k + '" value="' + esc(p.ID_Parameter) + '"' + (dipilih[p.ID_Parameter] ? ' checked' : '') + '><span><b>' + esc(p.Nama_Parameter) + '</b>' +
            hp.l + '<small>' + esc([p.Satuan, x.rel[4] ? 'BM ' + x.rel[4] : '', p.Metode_Analisis].filter(Boolean).join(' · ')) + '</small></span><span class="kecil mono">' + hp.h + '</span></label>';
        }).join('') + Pen.htmlParamLain(it, k, daftar, dipilih) + '</div>' +
        '<div class="baris" style="margin:8px 0 2px"><button class="btn kecil" data-aksi="param-lain" data-id="' + k + '">' + ikon('plus') + ' Tambah parameter lain</button>' +
        '<button class="btn kecil" data-aksi="param-usul" data-id="' + k + '">' + ikon('spark') + ' Usulkan parameter baru</button></div></details>';
    }
    return '<div class="item-rab" data-item="' + k + '"><div class="item-kepala"><span class="lencana">' + TIPE_ITEM[it.Tipe] + '</span>' + pilihUtama +
      '<button class="btn kecil merah" data-aksi="hapus-item" data-id="' + k + '" title="Hapus item">' + ikon('hapus') + '</button></div>' + (it.Tipe === 'Pengujian' ? Pertek.html(it, k) : '') +
      '<div class="item-isi"><div class="item-desk"><input class="in" data-it="' + k + '" data-k="Deskripsi" value="' + esc(it.Deskripsi) + '" placeholder="Uraian pekerjaan"><input class="in" data-it="' + k + '" data-k="Lokasi_Titik" value="' + esc(it.Lokasi_Titik) + '" placeholder="Lokasi / titik (opsional)"></div>' +
      '<div class="item-angka"><div><label>Qty</label><input class="in" type="number" step="any" min="0" data-it="' + k + '" data-k="Qty" value="' + esc(it.Qty) + '"></div><div><label>Satuan</label>' + sat('Satuan_Qty', it.Satuan_Qty) + '</div>' +
      '<div><label>Frek</label><input class="in" type="number" step="any" min="0" data-it="' + k + '" data-k="Frek" value="' + esc(it.Frek) + '"></div><div><label>Satuan</label>' + sat('Satuan_Frek', it.Satuan_Frek) + '</div>' +
      '<div class="harga"><label>Harga satuan</label><input class="in" inputmode="numeric" data-rupiah data-it="' + k + '" data-k="Harga_Satuan" value="' + (it.Harga_Satuan ? Math.round(it.Harga_Satuan).toLocaleString('id-ID') : '') + '" placeholder="0"></div>' +
      '<div class="harga"><label>Jumlah</label><div class="in statis tebal" data-total="' + k + '">-</div></div></div>' +
      '<div class="item-info kecil" data-info="' + k + '"></div></div>' + params + '</div>';
  },
  htmlKetentuan: function () {
    var K = Pen.E.q.ketentuan, kunci = Pen.terkunci();
    if (!K.length) return '<div class="kecil redup">Belum ada ketentuan.</div>';
    return K.map(function (t, i) { return '<div class="baris ed-ket"><span class="redup tebal">' + (i + 1) + '.</span><textarea class="in isi-penuh" rows="' + Math.min(4, Math.max(1, Math.ceil(String(t).length / 90))) + '" data-ket="' + i + '">' + esc(t) + '</textarea>' +
      (kunci ? '' : '<button class="btn kecil merah" data-aksi="ket-hapus" data-id="' + i + '">' + ikon('hapus') + '</button>') + '</div>'; }).join('');
  },
  teksTotalBiaya: function () { var b = Pen.E.q.biayaInternal; return b.length ? 'Total ' + rp(b.reduce(function (s, x) { return s + jumlahBiaya_(x); }, 0)) : ''; },
  /* Sales mengisi biaya tambahan atau menyatakan tidak ada; pimpinan melihat siapa yang menyatakan */
  htmlTanpaBiaya: function () {
    var q = Pen.E.q, v = q.variabel.tanpa_biaya;
    if (Pen.E.M.lihatHpp) return v ? '<div class="kecil redup" style="margin:-6px 0 14px">Dinyatakan tidak ada biaya tambahan oleh ' + esc(v === true ? 'Anda' : v) + '.</div>' : '';
    return q.biayaInternal.length ? '' : '<label class="baris" style="gap:8px;cursor:pointer"><input type="checkbox" data-tanpa-biaya' + (v ? ' checked' : '') + (Pen.terkunci() ? ' disabled' : '') + '> <span>Tidak ada biaya tambahan untuk pekerjaan ini</span></label>' +
      '<div class="bantu">Wajib dicentang bila tabel di atas kosong. Nama Anda dan tanggalnya dicatat.</div>';
  },
  /* '' bila boleh lanjut; server memeriksa hal yang sama */
  kurangBiaya: function () {
    var q = Pen.E.q, M = Pen.E.M, b = q.biayaInternal || []; if (M.lihatHpp || !M.biayaSales) return '';
    if (!b.length) return q.variabel.tanpa_biaya ? '' : 'Isi dulu biaya tambahan RAB, atau centang "Tidak ada biaya tambahan".';
    return b.every(function (x) { return jumlahBiaya_(x) > 0; }) ? '' : 'Ada biaya tambahan yang belum lengkap. Isi jumlah dan harganya, atau hapus barisnya.';
  },
  /* '' bila nomor HP dan periode sampling terisi; aturannya sama dengan cekIsianSurat_ di server */
  kurangSurat: function () {
    var v = Pen.E.q.variabel, s = {};
    if (!/(62|0)[\s.)-]*8([\s.-]*\d){7,11}/.test(String(v.hp_sales || ''))) s.vHp = 'Isi nomor HP yang benar, mis. 0812 3456 7890.';
    if (!/[A-Za-z0-9]/.test(String(v.periode_sampling || ''))) s.vPeriode = 'Isi periode sampling, mis. Semester I 2027.';
    return s;
  },
  tahanIsian: function () {
    if (Pen.tahanBiaya()) return true;
    var s = Pen.kurangSurat(), k = Object.keys(s); UI.tandaiSalah(Pen.akar(), s); if (!k.length) return false;
    UI.toast(k.length > 1 ? 'Nomor HP dan periode sampling wajib diisi.' : s[k[0]], 'galat');
    var a = $('[name=' + (s.vPeriode ? 'vPeriode' : 'vHp') + ']', Pen.akar()); if (a) { a.scrollIntoView({ block: 'center', behavior: 'smooth' }); a.focus({ preventScroll: true }); }
    return true;
  },
  tahanBiaya: function () {
    var k = Pen.kurangBiaya(); if (!k) return false;
    UI.toast(k, 'galat'); var a = $('[data-internal]', Pen.akar()); if (a) a.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return true;
  },
  htmlInternal: function () {
    var q = Pen.E.q, M = Pen.E.M, kunci = Pen.terkunci(), fee = M.komponen.filter(function (k) { return k.Kelompok === 'Lain-lain'; });
    q.biayaInternal = q.biayaInternal || [];
    var bi = (M.lihatHpp ? '<label class="kecil redup tebal">Biaya operasional tambahan (manual)</label>' : '<div class="bantu" style="margin-bottom:8px">Biaya yang ditanggung kantor dan tidak ditagih ke pelanggan, misalnya sewa genset atau bensin genset. Masuk ke RAB dan mengurangi margin.</div>') +
      '<div class="wadah-tabel"><table class="tb ed-tb tb-biaya"><thead><tr><th>Uraian</th><th>Vol</th><th>Stn</th><th>Qty</th><th>Stn</th><th>Harga satuan</th><th></th></tr></thead><tbody>' +
      q.biayaInternal.map(function (b, i) {
        var f = function (kk, tipe) { return '<td><input class="in" data-bi="' + i + '" data-k="' + kk + '" ' + (tipe === 'rp' ? 'inputmode="numeric" data-rupiah value="' + (b[kk] ? Math.round(b[kk]).toLocaleString('id-ID') : '') + '"' : (tipe === 'n' ? 'type="number" step="any" min="0" ' : kk === 'Uraian' ? 'list="daftar-biaya" placeholder="Mis. Sewa genset" ' : '') + 'value="' + esc(b[kk] === undefined ? '' : b[kk]) + '"') + '></td>'; };
        return '<tr>' + f('Uraian').replace('</td>', (b.Sales && M.lihatHpp ? '<div class="kecil redup">diisi sales</div>' : '') + '</td>') + f('Vol', 'n') + f('Stn') + f('Qty', 'n') + f('Stn2') + f('Harga_Satuan', 'rp').replace('</td>', '<div class="kecil redup" data-bi-jml="' + i + '">= ' + rp(jumlahBiaya_(b)) + '</div></td>') + '<td>' + (kunci ? '' : '<button class="btn kecil merah" data-aksi="bi-hapus" data-id="' + i + '">' + ikon('hapus') + '</button>') + '</td></tr>';
      }).join('') + (q.biayaInternal.length ? '' : '<tr><td colspan="7" class="redup">Belum ada biaya tambahan.</td></tr>') + '</tbody></table></div>' +
      '<datalist id="daftar-biaya">' + BIAYA_UMUM.map(function (x) { return '<option value="' + x + '">'; }).join('') + '</datalist>' +
      '<div class="baris antara" style="margin:6px 0 14px">' + (kunci ? '<span></span>' : '<button class="btn kecil" data-aksi="bi-tambah">' + ikon('plus') + ' Baris biaya</button>') + '<b data-bi-total>' + Pen.teksTotalBiaya() + '</b></div>';
    bi += Pen.htmlTanpaBiaya();
    if (!M.lihatHpp) return bi;
    var ln = '<label class="kecil redup tebal">Fee & biaya lain-lain</label><table class="tb ed-tb"><thead><tr><th>Uraian</th><th>Tipe</th><th>Nilai</th><th></th></tr></thead><tbody>' +
      q.lain.map(function (l, i) {
        return '<tr><td><input class="in" data-ln="' + i + '" data-k="Uraian" value="' + esc(l.Uraian) + '" list="daftar-fee"></td><td><select class="in" data-ln="' + i + '" data-k="Tipe">' + UI.pilihan([['Persen', '% dari penerimaan bersih'], ['Nominal', 'Nominal (Rp)']], l.Tipe) + '</select></td>' +
          '<td><input class="in" type="number" step="any" data-ln="' + i + '" data-k="Nilai" value="' + esc(l.Nilai) + '"></td><td>' + (kunci ? '' : '<button class="btn kecil merah" data-aksi="ln-hapus" data-id="' + i + '">' + ikon('hapus') + '</button>') + '</td></tr>';
      }).join('') + '</tbody></table><datalist id="daftar-fee">' + fee.map(function (k) { return '<option value="' + esc(k.Nama) + '">'; }).join('') + '</datalist>' +
      (kunci ? '' : '<button class="btn kecil" style="margin-top:6px" data-aksi="ln-tambah">' + ikon('plus') + ' Fee</button>');
    return bi + ln;
  },

  /* ---------- ringkasan & angka per item (diperbarui tanpa menggambar ulang form) ---------- */
  segarkanRingkas: function () {
    var E = Pen.E, c = E.calc, t = c.totals, M = E.M, satuBatas = Pen.batasSales(), el = $('[data-ringkas]', Pen.akar());
    if (!el) return;
    c.sections.forEach(function (s, si) { s.items.forEach(function (it, ii) {
      var k = si + '.' + ii, tot = $('[data-total="' + k + '"]', Pen.akar()), inf = $('[data-info="' + k + '"]', Pen.akar());
      if (tot) tot.textContent = it.Ditanggung ? 'Ditanggung pelanggan' : rp(it.Harga_Total);
      if (inf) {
        var b = [];
        if (it.Harga_Standar && !satuBatas) b.push('Harga standar ' + rp(it.Harga_Standar));
        if (it.Potongan_Persen > 0 && !satuBatas) b.push('<span class="lencana ' + (it.Potongan_Persen > M.cfg.POTONGAN_SPV_MAKS ? 'merah' : 'kuning') + '">potongan ' + persen(it.Potongan_Persen) + '</span>');
        if (M.lihatHpp && it.HPP_Satuan !== undefined) b.push('HPP ' + rp(it.HPP_Satuan) + (it.Margin_Item_Persen !== '' ? ' · margin ' + persen(it.Margin_Item_Persen) : ''));
        inf.innerHTML = (b.length ? '<div>' + b.join(' · ') + '</div>' : '') + Pen.htmlBatas(it, k);
      }
      var hIn = $('[data-it="' + k + '"][data-k=Harga_Satuan]', Pen.akar());
      if (hIn) { var bawah = !!(it.Di_Bawah_Batas || it.Di_Bawah_Sales); hIn.classList.toggle('bawah-batas', bawah); hIn.title = bawah ? 'Di bawah batas bawah ' + rp(it.Di_Bawah_Sales && !satuBatas ? it.Harga_Batas_Sales : it.Harga_Batas_Bawah) : ''; }
    }); });
    var srv = E.srv && E.srv.totals, margin = M.lihatHpp ? t.Margin : (srv ? srv.Margin : null), tierM = M.lihatHpp ? t.Tier_Margin : (srv ? srv.Tier_Margin : 0);
    var tier = Pen.tier(), baris = function (l, v, kelas) { return '<div class="baris antara ' + (kelas || '') + '"><span>' + l + '</span><span>' + v + '</span></div>'; };
    var h = '<h3 class="ed-judul">Ringkasan</h3>' + baris('Subtotal', rp(t.Subtotal)) + (t.Diskon ? baris('Diskon', '− ' + rp(t.Diskon)) : '') + baris('DPP', rp(t.DPP), 'tebal') +
      baris('PPN', rp(t.PPN)) + '<div class="ed-total">' + baris('Total', rp(t.Total)) + '</div>';
    if (satuBatas) { /* sales tidak melihat margin */ }
    else if (margin !== null) {
      var adaBiaya = M.lihatHpp ? t.Ada_Biaya : srv.Ada_Biaya;
      h += '<div class="ed-sekat"></div>' + baris('Margin', !t.DPP ? '<span class="redup">-</span>' : adaBiaya ? '<b style="color:' + (margin >= M.cfg.MARGIN_MIN ? 'var(--hijau)' : margin >= batasMargin_(2, M.cfg) ? 'var(--kuning)' : 'var(--merah)') + '">' + persen(margin) + '</b>' : '<span class="redup">HPP belum ada</span>');
      if (M.lihatHpp) h += baris('Penerimaan bersih', rp(t.Penerimaan_Bersih), 'kecil redup') + baris('Biaya (HPP + operasional + fee)', rp(t.Pengeluaran), 'kecil redup') + baris('Laba', rp(t.Laba), 'kecil');
    } else if (!M.lihatHpp && E.q.sections.some(function (s) { return s.items.length; })) h += '<div class="ed-sekat"></div>' + baris('Margin', '<span class="redup">menghitung…</span>');
    h += '<div class="ed-sekat"></div>';
    if (satuBatas && !tier && !E.srv && c.sections.some(function (s) { return s.items.some(function (o) { return o._batasTunggu && !o.Ditanggung; }); })) h += '<div class="kecil redup">Memeriksa batas harga…</div>';
    else if (!tier) h += '<div class="ed-apr ok">' + ikon('cek') + ' Harga memenuhi batas. Tidak perlu approval</div>';
    else {
      var alasan = [];
      if (satuBatas) alasan.push(c.approval.bawahBatas.length ? c.approval.bawahBatas.length + ' item di bawah batas bawah sales' : (E.q.biayaInternal || []).some(jumlahBiaya_) ? 'Biaya tambahan RAB membuat nilai penawaran di bawah batas' : 'Nilai penawaran di bawah batas');
      else if (M.lihatHpp && t.Tier_Batas && c.approval.alasan.some(function (a) { return /batas bawah sales/.test(a); })) alasan.push(c.approval.bawahBatas.length + ' item di bawah batas bawah sales');
      else if (t.Tier_Batas) alasan.push(c.approval.bawahBatas.length + ' item di bawah batas bawah');
      if (t.Tier_Potongan && !satuBatas) alasan.push('Potongan ' + persen(t.Potongan_Maks) + ' dari harga standar');
      if (tierM) alasan.push('Margin di bawah ' + String(batasMargin_(tierM, M.cfg)).replace('.', ',') + '%');
      if (tier === 1.5 && Math.max(t.Tier_Batas || 0, t.Tier_Potongan || 0, tierM || 0) === 1) alasan.push('Penawaran buatan SPV atau pimpinan');
      h += '<div class="ed-apr ' + (tier === 2 ? 'merah' : 'kuning') + '"><b>Perlu approval' + (satuBatas && !E.srv ? '' : ' ' + namaTingkatApr_(tier)) + '</b><div class="kecil">' + alasan.join(' · ') + '</div></div>' + Pen.htmlApproval(tier);
    }
    var peringatan = (M.lihatHpp ? c.warnings : c.warnings.filter(function (w) { return w.indexOf('HPP') < 0; }));
    if (peringatan.length) h += '<div class="ed-sekat"></div>' + peringatan.map(function (w) { return '<div class="kecil" style="color:var(--kuning);margin-bottom:4px">⚠ ' + esc(w) + '</div>'; }).join('');
    var nItem = E.q.sections.reduce(function (s, x) { return s + x.items.length; }, 0);
    h += '<div class="kecil redup" style="margin-top:10px">' + nItem + ' item · ' + E.q.lokasi.length + ' end-user</div>';
    el.innerHTML = h;
    if (E.termin) E.termin.segar();
    var stEl = $('[data-ed-status]', Pen.akar()); if (stEl) stEl.innerHTML = Pen.teksStatus();
  },
  mintaMargin: debounce(function () {
    var E = Pen.E; if (!E || E.M.lihatHpp) return;
    var kirim = Pen.bersih(), cap = hashData(kirim);
    API.panggil('pen.hitung', { quote: kirim }, { diam: true }).then(function (r) {
      if (Pen.E !== E) return;
      Pen.serapBatas(kirim, r);                                             // batas per item tetap berguna walau harga sudah diketik ulang
      if (hashData(Pen.bersih()) === cap) E.srv = r;
      Pen.hitung(); if (OpsForm.isiHarga()) return Pen.ubah(); Pen.segarkanRingkas();
    }).catch(function () { });
  }, 900),
  ubah: function (opsi) {
    var E = Pen.E; E.dirty = true; if (!E.M.lihatHpp) E.srv = null;
    Pen.hitung(); if (OpsForm.isiHarga()) Pen.hitung();
    Pen.segarkanRingkas(); if (!E.M.lihatHpp) Pen.mintaMargin();
    if (opsi && opsi.items) { var a = $('[data-items]', Pen.akar()); if (a) { a.innerHTML = Pen.htmlItems(); Pen.pasangCariReg(); Pen.segarkanRingkas(); } }
  },
  item: function (k) { var p = String(k).split('.'); return Pen.E.q.sections[+p[0]].items[+p[1]]; },
  jumlahStack: function () { return Math.max(1, Pen.E.q.lokasi.filter(function (l) { return l.company; }).length); },
  setDefaultItem: function (it) {
    var M = Pen.E.M;
    if (it.Tipe === 'Pengujian') {
      var mt = M.matriks.filter(function (m) { return m.Kode_Matriks === it.Kode_Matriks; })[0], rg = M.regulasi.filter(function (r) { return r.ID_Regulasi === it.ID_Regulasi; })[0];
      if (!it._manualDesk) it.Deskripsi = [mt ? mt.Nama_Matriks : '', rg ? (rg.Nama_Sheet_LHU || '') : ''].filter(Boolean).join(' — ');
      if (mt && !it.Satuan_Qty) it.Satuan_Qty = mt.Satuan_Default || 'Titik';
    } else if (it.Tipe === 'Paket') {
      var pk = M.paket.filter(function (p) { return p.ID_Paket === it.ID_Paket; })[0];
      if (pk) { if (!it._manualDesk) it.Deskripsi = pk.Nama_Paket; it.Satuan_Qty = pk.Satuan || it.Satuan_Qty; if (/stack/i.test(pk.Satuan || '') && Pen.E.q.lokasi.length) it.Qty = Pen.jumlahStack(); }
    } else {
      var km = M.komponen.filter(function (x) { return x.Kode === it.Kode_Komponen; })[0];
      if (km) { if (!it._manualDesk) it.Deskripsi = km.Nama; it.Satuan_Qty = km.Satuan_1 || it.Satuan_Qty; it.Satuan_Frek = km.Satuan_2 || it.Satuan_Frek; }
    }
    if (!it._manual) it.Harga_Satuan = Pen.hargaStd(it);
  },

  /* ---------- perilaku ---------- */
  pasang: function (ctx) {
    var E = Pen.E, q = E.q, el = ctx.el;
    if (!$('#daftar-satuan')) document.body.insertAdjacentHTML('beforeend', '<datalist id="daftar-satuan">' + SATUAN_UMUM.map(function (s) { return '<option value="' + s + '">'; }).join('') + '</datalist>');
    if (Pen.terkunci()) { $$('.ed-kolom input, .ed-kolom select, .ed-kolom textarea', el).forEach(function (x) { x.disabled = true; }); }
    else pasangSaranQL(el, {}, Pen.isiKontak);
    Pen.pasangCariReg();
    var uT = uraiTermin_(q.Termin);
    E.termin = TerminForm($('[data-termin]', el), { rows: q.terminRows || uT.rows, baca: Pen.terkunci(), kira: !q.terminRows && !uT.pasti, teksLama: q.Termin, total: function () { return E.calc.totals.Total; },
      ubah: function (rows) { q.terminRows = JSON.parse(JSON.stringify(rows)); q.Termin = teksTermin_(rows); $('[name=termin]', el).value = q.Termin; Pen.ubah(); } });
    // kalimat diketik langsung dengan persentase yang jelas: daftar terminnya ikut menyesuaikan
    ctx.on('change', '[name=termin]', function (inp) { var h = uraiTermin_(inp.value); if (h.pasti && inp.value.trim() && !samaTermin_(h.rows, E.termin.rows())) { q.terminRows = h.rows; E.termin.isi(h.rows); } });
    var nama = $('[name=company]', el), kons = $('[name=konsultan]', el);
    // kolom kepala
    ctx.on('input', '[data-f]', function (inp) {
      var k = inp.getAttribute('data-f'), v = inp.hasAttribute('data-rupiah') ? angka(inp.value) : inp.type === 'number' ? angkaDesimal(inp.value) : inp.value;
      if (inp.hasAttribute('data-rupiah')) inp.value = v ? v.toLocaleString('id-ID') : '';
      q[k] = v;
      if (k === 'Diskon_Persen' && v) { q.Diskon_Nominal = 0; var dn = $('[data-f=Diskon_Nominal]', el); if (dn) dn.value = ''; }
      if (k === 'Diskon_Nominal' && v) { q.Diskon_Persen = 0; var dp = $('[data-f=Diskon_Persen]', el); if (dp) dp.value = ''; }
      if (k === 'Nama_Pelanggan' || k === 'Lokasi_Pekerjaan') Pen.contohPembuka();
      if (k === 'Kepada_Yth') Pen.gambarKontak();
      Pen.ubah();
    });
    ctx.on('change', 'select[data-f]', function (s) {
      q[s.getAttribute('data-f')] = s.value; Pen.contohPembuka();
      if (s.getAttribute('data-f') === 'Kategori_CRM' && (!q.Perihal || q.Perihal === Pen.perihalAwal('01') || q.Perihal === Pen.perihalAwal(''))) { q.Perihal = Pen.perihalAwal(s.value); $('[data-f=Perihal]', el).value = q.Perihal; }
      if (s.getAttribute('data-f') === 'Kategori_CRM' && !q.ketentuan.length) { q.ketentuan = Pen.ketentuanAwal(E.M, s.value); $('[data-ket]', el).innerHTML = Pen.htmlKetentuan(); }
      Pen.ubah();
    });
    if (nama) nama.addEventListener('change', function () { q.Nama_Pelanggan = nama.value.trim(); Pen.ubah(); });
    if (kons) kons.addEventListener('change', function () { q.Nama_Konsultan = kons.value.trim(); Pen.gambarKonsultan(); Pen.tujuanBerubah(); });
    ctx.on('click', '[data-pakai-kons]', function (b) { kons.value = b.getAttribute('data-pakai-kons'); kons.dispatchEvent(new Event('change', { bubbles: true })); });
    ctx.on('click', '[data-kontak] button', function (b) { Pen.pilihKontak(+b.getAttribute('data-i')); });
    ctx.on('change', '[name=vPeranKons], [name=vFeeTipe]', function (s) { q.variabel[s.name === 'vFeeTipe' ? 'fee_konsultan_tipe' : 'peran_konsultan'] = s.value; if (s.name === 'vFeeTipe') q.variabel.fee_konsultan = 0; else if (s.value === 'PEMBELI' && !((Pen.E.M.dok || {}).FEE_KONSULTAN > 1)) q.variabel.fee_konsultan = 0; Pen.gambarKonsultan(); if (s.name === 'vPeranKons') Pen.tujuanBerubah(); else Pen.ubah(); });
    ctx.on('input', '[name=vFee]', function (i) { var rupiah = q.variabel.fee_konsultan_tipe === 'Nominal', v = rupiah ? angka(i.value) : angkaDesimal(i.value); if (rupiah) i.value = v ? v.toLocaleString('id-ID') : ''; q.variabel.fee_konsultan = v; if (!q.variabel.peran_konsultan) q.variabel.peran_konsultan = 'PEMBELI'; Pen.ubah(); });
    ctx.on('click', '[data-pil-ed] button', function (b) {
      q.Tipe_Penawaran = b.getAttribute('data-nilai');
      $$('[data-pil-ed] button', el).forEach(function (x) { x.classList.toggle('aktif', x === b); });
      $('.ed-tender', el).hidden = q.Tipe_Penawaran !== 'Tender'; Pen.ubah();
    });
    ctx.on('input', '[data-v]', function (inp) { if (inp.name === 'vHp') Pen.hpSaya(inp.value.trim()); q.variabel[inp.getAttribute('data-v')] = inp.type === 'number' ? angkaDesimal(inp.value) : inp.value; Pen.ubah(); });
    // lokasi / end-user
    ctx.on('input', '[data-lok]', function (inp) { q.lokasi[+inp.getAttribute('data-lok')][inp.getAttribute('data-k')] = inp.value; Pen.ubah(); });
    var gambarLokasi = function () { $('[data-lokasi]', el).innerHTML = Pen.htmlLokasi(); Pen.ubah(); };
    ctx.aksi('tambah-lokasi', function () { q.lokasi.push({ company: q.lokasi.length ? q.lokasi[q.lokasi.length - 1].company : '', stack: '' }); gambarLokasi(); var x = $$('[data-lok][data-k=stack]', el).pop(); if (x) x.focus(); });
    ctx.aksi('hapus-lokasi', function (i) { q.lokasi.splice(+i, 1); gambarLokasi(); });
    ctx.aksi('tempel-lokasi', function () {
      UI.modal({ judul: 'Tempel daftar end-user / cerobong', isi: '<p class="redup" style="margin-top:0">Satu baris per cerobong. Format: <b>Nama perusahaan (kode cerobong)</b>. Bisa disalin dari Excel atau PO.</p>' +
        UI.area('daftar', '', { ph: 'PT Indonesia Morowali (S-01)\nPT Indonesia Morowali (S-02)\nPT Huadi Nickel (Boiler 3)', baris: 8 }),
        tombol: [{ label: 'Batal' }, { label: 'Tambahkan', kelas: 'utama', aksi: function (m) {
          String($('[name=daftar]', m.el).value).split(/\r?\n/).forEach(function (ln) {
            ln = ln.replace(/\t+/g, ' ').trim(); if (!ln) return;
            var mm = ln.match(/^(.*?)\s*\(([^()]+)\)\s*$/); q.lokasi.push(mm ? { company: mm[1].trim(), stack: mm[2].trim() } : { company: ln, stack: '' });
          });
          m.tutup(); gambarLokasi();
        } }] });
    });
    // bagian & item
    ctx.on('input', '[data-bag]', function (inp) { q.sections[+inp.getAttribute('data-bag')].judul = inp.value; E.dirty = true; Pen.segarkanRingkas(); });
    ctx.aksi('tambah-bagian', function () { q.sections.push({ kode: String.fromCharCode(65 + q.sections.length), judul: '', items: [] }); Pen.ubah({ items: true }); });
    ctx.aksi('hapus-bagian', function (si) {
      var s = q.sections[+si];
      var jalan = function () { q.sections.splice(+si, 1); q.sections.forEach(function (x, i) { x.kode = String.fromCharCode(65 + i); }); Pen.ubah({ items: true }); };
      if (s.items.length) UI.konfirmasi('Hapus bagian ' + s.kode + ' beserta ' + s.items.length + ' item?', { bahaya: true, label: 'Hapus' }).then(function (y) { if (y) jalan(); }); else jalan();
    });
    ctx.aksi('tambah-item', function (id) {
      var p = id.split(':'), s = q.sections[+p[0]], it = { Tipe: p[1], Qty: 1, Frek: 1, Satuan_Qty: p[1] === 'Paket' ? 'Paket' : '', Satuan_Frek: 'Kali', Harga_Satuan: 0, params: [], Deskripsi: '', Lokasi_Titik: '', _buka: true };
      if (p[1] === 'Pengujian' && E.M.matriks.length === 1) it.Kode_Matriks = E.M.matriks[0].Kode_Matriks;
      s.items.push(it); Pen.ubah({ items: true });
      var baru = $('[data-item="' + p[0] + '.' + (s.items.length - 1) + '"] select', el); if (baru) baru.focus();
    });
    ctx.aksi('ops-tambah', function (si) { OpsForm.buka(+si); });
    ctx.aksi('ops-ubah', function (k) { OpsForm.buka(+k.split('.')[0], k); });
    ctx.aksi('hapus-item', function (k) { var p = k.split('.'); q.sections[+p[0]].items.splice(+p[1], 1); Pen.ubah({ items: true }); });
    ctx.on('change', 'select[data-it], input[type=checkbox][data-it]', function (inp) {
      var it = Pen.item(inp.getAttribute('data-it')), k = inp.getAttribute('data-k');
      if (inp.type === 'checkbox') { it[k] = inp.checked; Pen.ubah(); return; }
      it[k] = inp.value;
      if (k === 'Kode_Matriks') { it.ID_Regulasi = ''; it.params = []; }
      if (k === 'ID_Regulasi') return Pen.pakaiReg(it);
      Pen.setDefaultItem(it); Pen.ubah({ items: true });
    });
    ctx.on('input', 'input[data-it]:not([type=checkbox])', function (inp) {
      var it = Pen.item(inp.getAttribute('data-it')), k = inp.getAttribute('data-k');
      if (k === 'Harga_Satuan') { var n = angka(inp.value); inp.value = n ? n.toLocaleString('id-ID') : ''; it.Harga_Satuan = n; it._manual = true; }
      else if (k === 'Qty' || k === 'Frek') it[k] = angkaDesimal(inp.value);
      else { it[k] = inp.value; if (k === 'Deskripsi') it._manualDesk = true; }
      Pen.ubah();
    });
    ctx.on('change', 'input[data-param]', function (cb) {
      var it = Pen.item(cb.getAttribute('data-param')), id = cb.value;
      (it.params || []).forEach(function (p) { if (p.id === id) p.dipilih = cb.checked; });
      Pen.setDefaultItem(it); Pen.ubah();
      var hs = $('[data-it="' + cb.getAttribute('data-param') + '"][data-k=Harga_Satuan]', el); if (hs && !it._manual) hs.value = it.Harga_Satuan ? it.Harga_Satuan.toLocaleString('id-ID') : '';
      var sm = cb.closest('details').querySelector('summary b'); if (sm) sm.textContent = it.params.filter(function (p) { return p.dipilih !== false; }).length;
      var pm = E.M.parameter.filter(function (p) { return p.ID_Parameter === id; })[0]; if (pm && peranIso_(pm) && Pen.modeIso(it)) { it._buka = true; Pen.ubah({ items: true }); }
    });
    el.addEventListener('toggle', function (e) { var d = e.target; if (d.matches && d.matches('details[data-buka]')) { var it = Pen.item(d.getAttribute('data-buka')); if (it) it._buka = d.open; } }, true);
    var pilihParam = function (k, wajibSaja) {
      var it = Pen.item(k), daftar = Pen.paramReg(it.ID_Regulasi), wajib = {}; daftar.forEach(function (x) { if (x.rel[5] === 'Y' || x.rel[5] === 'Pendukung') wajib[x.p.ID_Parameter] = 1; });
      var mode = Pen.modeIso(it);
      var diReg = {}; daftar.forEach(function (x) { diReg[x.p.ID_Parameter] = 1; });
      it.params = daftar.map(function (x) { return { id: x.p.ID_Parameter, dipilih: !wajibSaja || !!wajib[x.p.ID_Parameter] }; })
        .concat((it.params || []).filter(function (p) { return !diReg[p.id]; }));
      if (mode) Pen.pilihIso(it, mode === 'iso');
      it._manual = false; Pen.setDefaultItem(it); it._buka = true; Pen.ubah({ items: true });
    };
    Pertek.pasang(ctx);
    ctx.aksi('mode-iso', function (id) { var p = id.split('|'), it = Pen.item(p[0]); Pen.pilihIso(it, p[1] === 'iso'); it._manual = false; Pen.setDefaultItem(it); Pen.ubah({ items: true }); });
    ctx.aksi('param-semua', function (k) { pilihParam(k, false); });
    ctx.aksi('param-wajib', function (k) { pilihParam(k, true); });
    ctx.aksi('param-lain', function (k) {
      var m = UI.modal({ judul: 'Tambah parameter lain', isi: '<div class="form"><div class="penuh"><label>Cari parameter di master</label><input class="in" data-cari-param placeholder="Ketik nama parameter…"></div>' +
        '<div class="penuh bantu kecil redup">Untuk parameter di luar regulasi item ini. Bila tidak ada di master, pakai "Usulkan parameter baru".</div></div>', tombol: [{ label: 'Tutup' }] });
      UI.saran($('[data-cari-param]', m.el), {
        daftar: function () { return Promise.resolve(Pen.E.M.parameter.map(function (p) { return { n: p.Nama_Parameter, sub: [p.Satuan, p.Metode_Analisis, p.Aktif === 'Usulan' ? 'usulan' : ''].filter(Boolean).join(' · '), p: p }; })); },
        pilih: function (h) { m.tutup(); Pen.tambahParam(k, h.p); UI.toast('"' + h.p.Nama_Parameter + '" ditambahkan.', 'ok'); }
      });
    });
    ctx.aksi('param-usul', function (k) {
      var it = Pen.item(k), reg = (Pen.E.M.regulasi || []).filter(function (r) { return r.ID_Regulasi === it.ID_Regulasi; })[0] || {};
      UI.modal({ judul: 'Usulkan parameter baru', sub: 'diverifikasi Manajer Teknis', isi: '<div class="form">' +
        UI.bidang('Nama parameter', UI.input('nama', ''), { wajib: true }) + UI.bidang('Satuan', UI.input('satuan', '', { ph: 'mis. mg/L' })) +
        UI.bidang('Metode (bila tahu)', UI.input('metode', '')) + UI.bidang('Perkiraan harga jual per sampel', UI.input('harga', '', { attr: ' inputmode="numeric" data-rupiah' })) +
        UI.bidang('Regulasi terkait', UI.input('regulasi', reg.Nama_Sheet_LHU || reg.Judul_Regulasi || ''), { penuh: true }) +
        UI.bidang('Alasan / kebutuhan pelanggan', UI.area('alasan', '', { baris: 2 }), { penuh: true }) + '</div>' +
        '<p class="kecil redup" style="margin:10px 0 0">Parameter langsung bisa dipakai di penawaran ini dengan tanda "usulan". HPP diisi Manajer Teknis saat verifikasi.</p>',
        tombol: [{ label: 'Batal' }, { label: 'Kirim usulan', kelas: 'utama', aksi: function (m, b) {
          if (!UI.wajib(m.el, ['nama'])) return;
          var f = UI.dataForm(m.el); f.harga = angka(f.harga);
          UI.proses(b, function () { return T('pen.usulParam', f); }).then(function (r) {
            var M = Pen.E.M, p = M.parameter.filter(function (x) { return x.ID_Parameter === r.id; })[0];
            if (!p) { p = { ID_Parameter: r.id, Nama_Parameter: f.nama, Satuan: f.satuan, Metode_Analisis: f.metode, Harga_Standar: f.harga || 0, Aktif: 'Usulan' }; M.parameter.push(p); }
            m.tutup(); Pen.tambahParam(k, p); UI.toast(r.pesan, 'ok');
          }, function (e) { UI.galat(e); });
        } }] });
    });
    // ketentuan
    ctx.on('input', 'textarea[data-ket]', function (ta) { q.ketentuan[+ta.getAttribute('data-ket')] = ta.value; E.dirty = true; Pen.segarkanRingkas(); });
    ctx.aksi('ket-hapus', function (i) { q.ketentuan.splice(+i, 1); $('[data-ket]', el).innerHTML = Pen.htmlKetentuan(); Pen.ubah(); });
    ctx.aksi('ket-tambah', function () { q.ketentuan.push(''); $('[data-ket]', el).innerHTML = Pen.htmlKetentuan(); var t = $$('textarea[data-ket]', el).pop(); if (t) t.focus(); Pen.ubah(); });
    ctx.aksi('ket-katalog', function () {
      UI.konfirmasi('Ganti daftar ketentuan dengan ketentuan bawaan kategori ' + q.Kategori_CRM + ' dari katalog?', { label: 'Ganti' }).then(function (y) {
        if (!y) return; q.ketentuan = Pen.ketentuanAwal(E.M, q.Kategori_CRM); $('[data-ket]', el).innerHTML = Pen.htmlKetentuan(); Pen.ubah();
      });
    });
    // biaya internal (hanya peran ber-HPP)
    var gambarInternal = function () { var a = $('[data-internal]', el); if (a) a.innerHTML = Pen.htmlInternal(); Pen.ubah(); };
    ctx.on('input', '[data-bi]', function (inp) { var b = q.biayaInternal[+inp.getAttribute('data-bi')], k = inp.getAttribute('data-k');
      if (inp.hasAttribute('data-rupiah')) { var n = angka(inp.value); inp.value = n ? n.toLocaleString('id-ID') : ''; b[k] = n; } else b[k] = inp.type === 'number' ? angkaDesimal(inp.value) : inp.value;
      $('[data-bi-jml="' + inp.getAttribute('data-bi') + '"]', el).textContent = '= ' + rp(jumlahBiaya_(b)); $('[data-bi-total]', el).textContent = Pen.teksTotalBiaya(); Pen.ubah(); });
    ctx.on('input', '[data-ln]', function (inp) { var l = q.lain[+inp.getAttribute('data-ln')]; l[inp.getAttribute('data-k')] = inp.getAttribute('data-k') === 'Nilai' ? angkaDesimal(inp.value) : inp.value; Pen.ubah(); });
    ctx.on('change', 'select[data-ln]', function (s) { q.lain[+s.getAttribute('data-ln')].Tipe = s.value; Pen.ubah(); });
    ctx.on('change', '[data-tanpa-biaya]', function (c) { if (c.checked) q.variabel.tanpa_biaya = true; else delete q.variabel.tanpa_biaya; Pen.ubah(); });
    ctx.aksi('bi-tambah', function () { if (!E.M.lihatHpp) delete q.variabel.tanpa_biaya; q.biayaInternal.push({ Uraian: '', Vol: 1, Stn: '', Qty: 1, Stn2: '', Harga_Satuan: 0, Sales: E.M.lihatHpp ? undefined : 1 }); gambarInternal(); });
    ctx.aksi('bi-hapus', function (i) { q.biayaInternal.splice(+i, 1); gambarInternal(); });
    ctx.aksi('ln-tambah', function () { q.lain.push({ Uraian: '', Tipe: 'Persen', Nilai: 0 }); gambarInternal(); });
    ctx.aksi('ln-hapus', function (i) { q.lain.splice(+i, 1); gambarInternal(); });
    // tombol atas
    ctx.aksi('kembali', function () {
      if (!E.dirty) { Router.ke('rab'); return; }
      UI.konfirmasi('Ada perubahan yang belum disimpan. Tinggalkan halaman ini?', { label: 'Tinggalkan', batal: 'Tetap di sini' }).then(function (y) { if (y) { E.dirty = false; Router.ke('rab'); } });
    });
    ctx.aksi('simpan', function (_, b) { Pen.simpan(b); });
    ctx.aksi('pratinjau', function () { Pen.pratinjau('penawaran'); });
    ctx.aksi('pakai-harga', function (id) {
      var p = id.split('|'), k = p[0], si = +k.split('.')[0], ii = +k.split('.')[1], o = E.calc.sections[si].items[ii], it = Pen.item(k);
      var v = p[1] === 'rek' ? o.Harga_Rekomendasi : p[1] === 'bs' ? o.Harga_Batas_Sales : o.Harga_Batas_Bawah; if (!v) return;
      it.Harga_Satuan = v; it._manual = true;
      var hIn = $('[data-it="' + k + '"][data-k=Harga_Satuan]', el); if (hIn) hIn.value = v.toLocaleString('id-ID');
      Pen.ubah();
    });
    ctx.aksi('ajukan-apr', function (_, b) { Pen.ajukan(b); });
    ctx.aksi('setujui-apr', function () { Pen.putuskan(true); });
    ctx.aksi('tolak-apr', function () { Pen.putuskan(false); });
    ctx.aksi('kirim', function () {
      if (Pen.tier() && q.Approval_Status !== 'Disetujui') {
        UI.toast(q.Approval_Status === 'Menunggu' ? 'Penawaran masih menunggu keputusan approval.' : 'Harga perlu approval dulu. Klik "Ajukan approval" di panel Ringkasan.', 'galat');
        var pa = $('[data-panel-apr]', el); if (pa) pa.scrollIntoView({ block: 'center', behavior: 'smooth' });
        return;
      }
      if (Pen.tahanIsian()) return;
      var go = function () { QLAksi.kirim({ id: q.QL_ID, nomor: q.Nomor_QL, company: q.Nama_Pelanggan, dpp: E.calc.totals.DPP, total: E.calc.totals.Total, statusPpn: q.Status_PPN, rabId: E.id, aprTier: E.calc.totals.Tier, aprStatus: q.Approval_Status }); };
      if (E.dirty) Pen.simpan(null).then(function (ok) { if (ok) go(); }); else go();
    });
  },
  /* ---------- pratinjau dokumen: dirakit di peramban (0 panggilan), sama dengan PDF yang diarsipkan server ---------- */
  docQ: function () {
    var E = Pen.E, q = JSON.parse(JSON.stringify(E.q));
    q.Tanggal = q.Tanggal || new Date().toISOString().slice(0, 10);
    q.Sales_Nama = q.Sales_Nama || (Sesi.me && Sesi.me.nama) || '';
    return q;
  },
  /* Konsultan perantara menitipkan penawaran dan menerima fee; konsultan pembeli tercantum di surat. */
  htmlKonsultan: function () {
    var q = Pen.E.q, v = q.variabel, dok = Pen.E.M.dok || {}; if (!q.Nama_Konsultan || !dok.FEE_KONSULTAN) return '';
    var perantara = v.peran_konsultan === 'PERANTARA', sebutan = perantara ? 'referensi' : 'konsultan', rupiah = v.fee_konsultan_tipe === 'Nominal', nilai = v.fee_konsultan ? (rupiah ? Math.round(v.fee_konsultan).toLocaleString('id-ID') : v.fee_konsultan) : '';
    return '<fieldset><legend>Konsultan atau referensi?</legend>' +
      UI.bidang('Peran', UI.pilih('vPeranKons', [['PERANTARA', 'Referensi (dapat fee)'], ['PEMBELI', 'Konsultan pembeli']], perantara ? 'PERANTARA' : 'PEMBELI'), { penuh: true, bantu: perantara ? 'Klien yang membeli, jadi surat ditujukan ke klien. Nama pemberi referensi dan fee tidak tercetak di penawaran.' : 'Konsultan yang membeli, jadi surat ditujukan ke konsultan, dan nama perusahaan di atas disebut sebagai tempat pekerjaan. Isi Kepada Yth. dan Alamat dengan data konsultan.' }) +
      (perantara || dok.FEE_KONSULTAN > 1 ? UI.bidang('Fee ' + sebutan, '<div class="baris" style="flex-wrap:nowrap">' + UI.pilih('vFeeTipe', [['Persen', '%'], ['Nominal', 'Rp']], rupiah ? 'Nominal' : 'Persen', undefined, ' style="width:84px" aria-label="Jenis fee"') +
        '<input class="in isi-penuh" name="vFee" inputmode="decimal" aria-label="Nilai fee ' + sebutan + '" value="' + esc(nilai) + '" placeholder="0"></div>', { bantu: (perantara ? '' : 'Isi hanya bila konsultan mendapat fee. Tidak tercetak di surat. ') + (rupiah ? 'Nilai rupiah.' : 'Persen dari penerimaan bersih (setelah PPh).') + ' Mengurangi margin dan ikut menentukan approval.' }) : '') + '</fieldset>';
  },
  /* Tidak menggambar ulang bila isinya sama, agar klik yang bersamaan dengan pindah isian tidak hilang. */
  isiBila: function (w, html) { if (w._isi !== html) { w._isi = html; w.innerHTML = html; } },
  gambarKonsultan: function () {
    var w = $('[data-kons]', Pen.akar()); if (w) w.innerHTML = Pen.htmlKonsultan();
    Pen.gambarBiasa();
  },
  gambarBiasa: function () {
    var w = $('[data-kons-biasa]', Pen.akar()), k = Pen.E._konsBiasa; if (!w) return;
    Pen.isiBila(w, k && !Pen.E.q.Nama_Konsultan && !Pen.terkunci() ? 'Sebelumnya lewat <b>' + esc(k) + '</b> <button type="button" class="btn mini" data-pakai-kons="' + esc(k) + '">Pakai</button>' : '');
  },
  sapaan: function (c) { return !c || /^(bapak|ibu|pak|bu|bpk|mr|mrs|ms)\b/i.test(c) ? c || '' : 'Bapak/Ibu ' + c; },
  /* Kontak yang sedang tertulis di "Kepada Yth."; null bila isinya diketik sendiri. */
  kontakTerpilih: function () {
    var v = Pen.E.q.Kepada_Yth || '', d = Pen.E._kontak || [], n = d.length, i, j;
    if (!v) return [];
    for (i = 1; i < 1 << Math.min(n, 10); i++) { var p = []; for (j = 0; j < n; j++) if (i & (1 << j)) p.push(j); if (Pen.gabungKontak(p) === v) return p; }
    return null;
  },
  gabungKontak: function (p) { var t = p.map(function (i) { return Pen.E._kontak[i]; }); return t.length < 2 ? t[0] || '' : t.slice(0, -1).join(', ') + ' dan ' + t[t.length - 1]; },
  pilihKontak: function (i) {
    var p = Pen.kontakTerpilih() || [], k = p.indexOf(i); if (k > -1) p.splice(k, 1); else p.push(i);
    p.sort(function (a, b) { return a - b; }); Pen.E.q.Kepada_Yth = Pen.gabungKontak(p);
    $('[data-f=Kepada_Yth]', Pen.akar()).value = Pen.E.q.Kepada_Yth; Pen.gambarKontak(); Pen.ubah();
  },
  gambarKontak: function () {
    var w = $('[data-kontak]', Pen.akar()), d = Pen.E._kontak || [], p = Pen.kontakTerpilih() || []; if (!w) return;
    Pen.isiBila(w, d.length < 2 ? '' : d.map(function (t, i) { return '<button type="button" data-i="' + i + '" class="' + (p.indexOf(i) > -1 ? 'aktif' : '') + '" aria-pressed="' + (p.indexOf(i) > -1) + '">' + esc(t.replace(/^Bapak\/Ibu /, '')) + '</button>'; }).join(''));
  },
  /* Nama kontak dan alamat dari data Lead/Customer. Isian yang sudah diketik sendiri tidak ditimpa.
     dibuka = true saat draft tersimpan dibuka: hanya pilihannya yang ditampilkan, isian tidak diubah. */
  isiKontak: function (h, dibuka) {
    var E = Pen.E; E._klien = h; E._konsBiasa = h.k || '';
    if (!dibuka) E.q.Nama_Pelanggan = h.n;
    Pen.isiTujuan(dibuka); Pen.gambarBiasa();
    if (!dibuka) { Pen.contohPembuka(); Pen.ubah(); }
  },
  /* Surat ditujukan ke klien, atau ke konsultan bila konsultan yang membeli. */
  tujuan: function () {
    var q = Pen.E.q, d = (Data.c[Data.kunci('ql.saran', {})] || {}).d || { pt: [] }; if (!konsultanTercetak_(q)) return Pen.E._klien || { n: q.Nama_Pelanggan };
    var k = q.Nama_Konsultan.toLowerCase(), h = d.pt.filter(function (x) { return x.n.toLowerCase() === k; })[0] || {}, cs = (h.cs || []).slice();
    ((d.kontakKons || {})[k] || []).forEach(function (c) { if (!cs.some(function (x) { return x.split(' (')[0].toLowerCase() === c.split(' (')[0].toLowerCase(); })) cs.push(c); });
    return { n: q.Nama_Konsultan, cs: cs, a: h.a };
  },
  tujuanBerubah: function () { Pen.isiTujuan(); Pen.contohPembuka(); Pen.ubah(); },
  isiTujuan: function (dibuka) {
    var E = Pen.E, h = Pen.tujuan(), el = Pen.akar(), oto = E._oto || (E._oto = {}), pilihan = Pen.kontakTerpilih(), alamat = String(h.a || '').replace(/\s*\n\s*/g, ', ');
    var bebas = !E.q.Kepada_Yth || (pilihan && pilihan.length) || E.q.Kepada_Yth === oto.Kepada_Yth;
    E._kontak = (h.cs || (h.c ? [h.c] : [])).slice(0, 10).map(Pen.sapaan);
    if (dibuka) { if (alamat && E.q.Alamat === alamat) oto.Alamat = alamat; }
    else [['Kepada_Yth', E._kontak[0] || ''], ['Alamat', alamat]].forEach(function (x) {
      if (x[0] === 'Kepada_Yth' ? !bebas || (h.n === oto.n && E.q.Kepada_Yth) : E.q.Alamat && E.q.Alamat !== oto.Alamat) return;
      E.q[x[0]] = oto[x[0]] = x[1]; var i = $('[data-f=' + x[0] + ']', el); if (i) i.value = x[1];
    });
    oto.n = h.n; Pen.gambarKontak();
  },
  contohPembuka: function () { var t = $('[data-f=Paragraf_Pembuka]', Pen.akar()); if (t) t.placeholder = pembukaSurat_(Pen.E.q); },
  /* Isi PDF surat (string biner). Penawaran terkirim diambil dari server karena memuat tanda tangan; draft disusun di sini. */
  isiSurat: function (c, st) {
    var E = Pen.E;
    if (st.SURAT && E.id && Pen.terkunci()) return T('pen.surat', { id: E.id }).then(function (r) { return atob(r.data); });
    var kop = Pen._kop || (Pen._kop = st.KOP ? T('dok.kop', {}).then(function (r) { return r.data ? atob(r.data) : ''; }) : Promise.resolve(''));
    return kop.catch(function (e) { Pen._kop = null; throw e; }).then(function (k) { return pdfSurat_(Pen.docQ(), c, st, { kop: k, catatanTtd: CATATAN_TTD }); });
  },
  pratinjau: function (jenis) {
    var E = Pen.E, M = E.M, c = Pen.hitung(), st = Object.assign({}, M.dok || {}), daftar = [['penawaran', 'Surat penawaran'], ['scope', 'Lingkup teknis (tanpa harga)']], nama = dokNamaBerkas_('penawaran', Pen.docQ());
    if (M.lihatHpp) daftar.push(['rab', 'RAB internal']);
    var bisaArsip = E.id && !E.dirty, jenisNow = jenis || 'penawaran', url = '', tunggu = null;
    var unduh = function () { if (!url) return; var tautan = document.createElement('a'); tautan.href = url; tautan.download = nama; tautan.click(); };
    var m = UI.modal({ judul: 'Pratinjau dokumen', sub: E.q.Nomor_QL || 'Draft', lebar: true, tanpaFokus: true,
      isi: '<div class="baris antara" style="margin-bottom:10px;gap:8px;flex-wrap:wrap"><div class="pil" data-jenis>' + daftar.map(function (x) { return '<button type="button" data-nilai="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
        '<span class="kecil redup">' + (st.SURAT && !st.KOP ? 'Kop surat belum diunggah Superadmin. ' : '') + (Pen.terkunci() ? '' : 'Tanda tangan tercetak setelah penawaran dikirim. ') + (bisaArsip ? '' : 'Simpan draft dulu untuk mengarsipkan PDF.') + '</span></div><div data-lihat></div>',
      tombol: [{ label: 'Tutup' }, { label: ikon('file') + ' Unduh / cetak PDF', id: 'cetak', aksi: function () { if (jenisNow === 'penawaran') return unduh(); var w = $('iframe', m.el).contentWindow; w.focus(); w.print(); } }]
        .concat(bisaArsip ? [{ label: ikon('unggah') + ' Arsipkan ke Drive', kelas: 'utama', id: 'arsip', aksi: function (m2, b) {
          UI.proses(b, function () { return T('pen.pdf', { id: E.id, jenis: jenisNow }); }).then(function (r) { UI.toast(r.pesan, 'ok'); if (r.url) window.open(r.url, '_blank', 'noopener'); }).catch(function (e) { UI.galat(e); });
        } }] : []) });
    var lihat = $('[data-lihat]', m.el);
    function bingkai() { lihat.innerHTML = '<iframe class="pratinjau-dok" title="Pratinjau dokumen"></iframe>'; return $('iframe', lihat); }
    function surat() {
      lihat.innerHTML = '<div class="kosong">Menyusun surat penawaran…</div>';
      tunggu = tunggu || Pen.isiSurat(c, st).then(function (isi) { var b = new Uint8Array(isi.length); for (var i = 0; i < isi.length; i++) b[i] = isi.charCodeAt(i); url = URL.createObjectURL(new Blob([b], { type: 'application/pdf' })); });
      tunggu.then(function () {
        if (jenisNow !== 'penawaran' || !lihat.isConnected) return;
        if (navigator.pdfViewerEnabled !== false) { bingkai().src = url; return; }
        lihat.innerHTML = '<div class="kosong"><p>Surat penawaran siap. Perangkat ini tidak bisa menampilkan PDF langsung di halaman.</p><button type="button" class="btn utama" data-buka>' + ikon('file') + ' Buka PDF</button></div>';
        $('[data-buka]', lihat).addEventListener('click', unduh);
      }).catch(function (e) { tunggu = null; if (lihat.isConnected) lihat.innerHTML = '<div class="kosong">Surat belum bisa ditampilkan.</div>'; UI.galat(e); });
    }
    function tampil(j) {
      jenisNow = j;
      $$('[data-jenis] button', m.el).forEach(function (b) { b.classList.toggle('aktif', b.getAttribute('data-nilai') === j); });
      if (j === 'penawaran') surat(); else bingkai().srcdoc = dokPenawaran_(j, Pen.docQ(), c, st);
    }
    $('[data-jenis]', m.el).addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) tampil(b.getAttribute('data-nilai')); });
    tampil(jenisNow);
  },

  htmlBatas: function (it, k) {
    var kunci = Pen.terkunci(), pakai = function (jenis, v) { return kunci || it.Harga_Satuan === v ? '' : ' <button type="button" class="btn mini" data-aksi="pakai-harga" data-id="' + k + '|' + jenis + '">pakai</button>'; };
    if (it.Ditanggung) return '';
    if (it._batasTunggu && !Pen.E.M.lihatHpp) return (it.Tipe !== 'Pengujian' || it.ID_Regulasi) ? '<div class="batas-harga redup">Menghitung batas harga…</div>' : '';
    if (!it.Harga_Batas_Bawah && !it.Harga_Rekomendasi) return '';
    var satu = Pen.batasSales(), punyaSales = !satu && (Pen.E.M.cfg || {}).BATAS_SALES && !(Pen.E.q.Level_Pembuat >= 1), bawahSales = satu ? it.Di_Bawah_Batas : it.Di_Bawah_Sales;
    if (satu || punyaSales) return '<div class="batas-harga' + (bawahSales ? ' bawah' : '') + '">' + (punyaSales && it.Harga_Batas_Bawah ? '<span>Batas bawah <b>' + rp(it.Harga_Batas_Bawah) + '</b>' + pakai('bb', it.Harga_Batas_Bawah) + '</span>' : '') +
      '<span>Batas bawah sales <b>' + rp(satu ? it.Harga_Batas_Bawah : it.Harga_Batas_Sales) + '</b>' + (satu ? pakai('bb', it.Harga_Batas_Bawah) : pakai('bs', it.Harga_Batas_Sales)) + '</span>' +
      (bawahSales ? '<span class="tebal">⚠ Di bawah batas bawah sales' + (Pen.E.calc.totals.Diskon ? ' setelah diskon' : '') + ': perlu approval' + (it.Tier_Item ? ' ' + namaTingkatApr_(it.Tier_Item) : '') + '</span>' : '') + '</div>';
    var h = '<div class="batas-harga' + (it.Di_Bawah_Batas ? ' bawah' : '') + '">';
    if (it.Harga_Batas_Bawah) h += '<span>Batas bawah <b>' + rp(it.Harga_Batas_Bawah) + '</b>' + pakai('bb', it.Harga_Batas_Bawah) + '</span>';
    if (it.Harga_Rekomendasi) h += '<span>Rekomendasi <b>' + rp(it.Harga_Rekomendasi) + '</b>' + pakai('rek', it.Harga_Rekomendasi) + '</span>';
    if (it.Di_Bawah_Batas) h += '<span class="tebal">⚠ Di bawah batas bawah: perlu approval ' + namaTingkatApr_(tingkatPembuat_(it.Tier_Item, Pen.E.q.Level_Pembuat)) + '</span>';
    return h + '</div>';
  },
  htmlApproval: function (tier) {
    var E = Pen.E, q = E.q, st = q.Approval_Status || '', cat = q.Catatan_Status || '', lv = Pen.levelApr(), kunci = Pen.terkunci();
    var milik = String(q.Sales_Nama || '').toUpperCase() === String(Sesi.me && Sesi.me.nama || '').toUpperCase();
    var h = '<div data-panel-apr style="margin-top:8px">';
    if (st === 'Disetujui') h += '<div class="ed-apr ok">' + ikon('cek') + ' <b>Disetujui</b><div class="kecil">' + esc(cat) + '</div></div>' + (E.dirty ? '<div class="kecil" style="color:var(--kuning);margin-top:6px">Menurunkan harga lagi akan membatalkan approval.</div>' : '');
    else if (st === 'Menunggu') {
      h += '<div class="kartu isi" style="padding:10px"><b>Menunggu keputusan</b><div class="kecil redup">' + esc(cat) + '</div></div>';
      if (lv >= tier && (lv >= 2 || !milik) && !E.dirty && !kunci) h += '<div class="baris" style="margin-top:8px"><button class="btn hijau isi-penuh" data-aksi="setujui-apr">' + ikon('cek') + ' Setujui</button><button class="btn merah" data-aksi="tolak-apr">Tolak</button></div>';
    } else if (!kunci) {
      if (st === 'Ditolak' || /^Ditolak/.test(cat)) h += '<div class="kecil" style="color:var(--merah);margin-bottom:6px">' + esc(cat) + '</div>';
      h += E.id && !E.dirty ? '<button class="btn utama isi-penuh" data-aksi="ajukan-apr">' + ikon('unggah') + ' Ajukan approval</button>'
        : '<div class="kecil redup">Simpan draft dulu, lalu klik <b>Ajukan approval</b>. Penawaran tidak bisa dikirim sebelum disetujui.</div>';
    }
    return h + '</div>';
  },
  setelahApr: function (r) {
    var E = Pen.E; E.q.Approval_Status = r.approvalStatus; E.q.Catatan_Status = r.catatanStatus || '';
    Data.c[Data.kunci('pen.get', { id: E.id })] = { d: { quote: JSON.parse(JSON.stringify(E.q)), statusQL: E.statusQL, calc: E.srv }, t: Date.now(), h: 0 };
    UI.toast(r.pesan, 'ok'); Pen.segarkanRingkas();
  },
  ajukan: function () {
    if (Pen.tahanIsian()) return;
    var E = Pen.E, t = Pen.tier(), daftar = (E.calc.approval.bawahBatas || []);
    UI.modal({ judul: 'Ajukan approval harga', sub: E.q.Nomor_QL, isi: '<p class="redup" style="margin-top:0">Diajukan ke <b>' + namaTingkatApr_(t) + '</b>. Penawaran bisa dikirim setelah disetujui.</p>' +
      (daftar.length ? '<div class="kartu isi" style="margin-bottom:12px"><div class="kecil tebal" style="margin-bottom:4px">Item di bawah batas bawah' + (Pen.batasSales() ? ' sales' : '') + '</div>' + daftar.map(function (x) { return '<div class="baris antara kecil"><span>' + esc(x.deskripsi) + '</span><span>' + rp(x.harga) + ' <span class="redup">(batas ' + rp(x.batas) + ')</span></span></div>'; }).join('') + '</div>' : '') +
      '<div class="form">' + UI.bidang('Alasan utama', UI.pilih('kategori', ['Pelanggan lama / repeat order', 'Volume pekerjaan besar', 'Menyesuaikan harga pesaing', 'Tender', 'Lainnya'].map(function (x) { return [x, x]; }), '')) +
      UI.bidang('Penjelasan', UI.area('alasan', '', { ph: 'Mis. klien repeat order 3 tahun, pesaing menawar Rp ... per titik' }), { wajib: true, penuh: true }) + '</div>',
      tombol: [{ label: 'Batal' }, { label: 'Ajukan', kelas: 'utama', aksi: function (m, b) {
        if (!UI.wajib(m.el, ['alasan'])) return;
        var d = UI.dataForm(m.el);
        UI.proses(b, function () { return T('pen.ajukan', { id: E.id, alasan: d.alasan, kategori: d.kategori }, { sesudah: [['ql.list', {}]] }); })
          .then(function (r) { m.tutup(); Pen.setelahApr(r); }, function (e) { if (e.fields) UI.tandaiSalah(m.el, e.fields); UI.galat(e); });
      } }] });
  },
  putuskan: function (setuju) {
    var E = Pen.E;
    UI.modal({ judul: setuju ? 'Setujui harga khusus' : 'Tolak pengajuan', sub: E.q.Nomor_QL + ' · ' + (E.q.Nama_Pelanggan || ''),
      isi: '<div class="kecil redup" style="margin-bottom:10px">' + esc(E.q.Catatan_Status || '') + '</div><div class="form">' +
        UI.bidang(setuju ? 'Catatan (opsional)' : 'Alasan penolakan', UI.area('catatan', '', { ph: setuju ? 'Mis. khusus proyek ini saja' : 'Mis. naikkan harga titik B ke batas bawah' }), { wajib: !setuju, penuh: true }) + '</div>',
      tombol: [{ label: 'Batal' }, { label: setuju ? 'Setujui' : 'Tolak', kelas: setuju ? 'hijau' : 'merah', aksi: function (m, b) {
        if (!setuju && !UI.wajib(m.el, ['catatan'])) return;
        UI.proses(b, function () { return T('pen.putuskan', { id: E.id, setuju: setuju, catatan: UI.dataForm(m.el).catatan }, { sesudah: [['ql.list', {}]] }); })
          .then(function (r) { m.tutup(); Pen.setelahApr(r); }, function (e) { UI.galat(e); });
      } }] });
  },

  simpan: function (btn) {
    var E = Pen.E, q = E.q, el = Router.ctx && Router.ctx.el;
    if (!String(q.Nama_Pelanggan || '').trim()) { if (el) UI.tandaiSalah(el, { company: 'Nama perusahaan wajib diisi.' }); UI.toast('Nama perusahaan wajib diisi.', 'galat'); return Promise.resolve(false); }
    var salahT = q.terminRows ? cekSusunanTermin_(q.terminRows, E.calc.totals.Total) : ''; if (salahT) { UI.toast('Termin pembayaran: ' + salahT, 'peringatan'); var wT = el && $('[data-termin]', el); if (wT) wT.scrollIntoView({ block: 'center' }); return Promise.resolve(false); }
    if (!q.terminRows && uraiTermin_(q.Termin).pasti) q.terminRows = uraiTermin_(q.Termin).rows;
    var kirim = Pen.bersih();
    return UI.proses(btn, function () { return T('pen.simpan', { quote: kirim }, { sesudah: [['ql.list', {}], ['dok.kunciList', {}]] }); }).then(function (r) {
      var baru = !q.ID_Draft;
      q.ID_Draft = r.id; q.QL_ID = r.qlId; q.Nomor_QL = r.nomor; q.Approval_Status = r.approvalStatus;
      E.id = r.id; E.dirty = false; E.srv = r.calc; E.statusQL = 'Draft'; q.Catatan_Status = r.catatanStatus || '';
      if (!E.M.lihatHpp) { Pen.serapBatas(kirim, r.calc); Pen.hitung(); }
      if (baru) { HST[Pen.kunci(r.id)] = E; delete HST[Pen.kunci('baru')]; history.replaceState(null, '', '#/rab?ed=' + encodeURIComponent(r.id)); Router.ctx.q = { ed: r.id }; }
      Data.c[Data.kunci('pen.get', { id: r.id })] = { d: { quote: JSON.parse(JSON.stringify(q)), statusQL: 'Draft', calc: r.calc }, t: Date.now(), h: 0 };
      UI.toast(r.pesan + (r.catatanStatus ? ' ' + r.catatanStatus : ''), 'ok');
      if (baru) Router.ctx.muatUlang(); else Pen.segarkanRingkas();
      return true;
    }, function (e) {
      if (e.code === 'KONFLIK') { OwnAksi.tawarkan(e); return false; }
      if (e.fields && el) UI.tandaiSalah(el, { company: e.fields.Nama_Pelanggan });
      UI.galat(e); return false;
    });
  }
};

window.addEventListener('beforeunload', function (e) { if (Pen.E && Pen.E.dirty && Router.aktif === 'rab' && Router.urai().q.ed) { e.preventDefault(); e.returnValue = ''; } });

/* Pilihan cara membuat penawaran (dipanggil dari daftar). */
function buatPenawaran(awal) {
  awal = awal || {};
  var m = UI.modal({ judul: 'Buat Penawaran', isi: '<div class="pilih-cara">' +
    '<button class="kartu cara" data-cara="rab">' + ikon('calc') + '<b>Dengan RAB</b><span>Pilih layanan dari katalog. Harga, potongan, margin, dan nomor QL dihitung otomatis.</span></button>' +
    '<button class="kartu cara" data-cara="manual">' + ikon('file') + '<b>Manual (unggah PDF)</b><span>Untuk penawaran yang dibuat di luar aplikasi atau input data lama. Nilai DPP diisi sendiri.</span></button></div>' });
  m.el.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cara]'); if (!b) return;
    m.tutup();
    if (b.getAttribute('data-cara') === 'manual') QLAksi.buat(awal);
    else { delete HST[Pen.kunci('baru')]; HST.rab_awal = awal; Router.ke('rab', { ed: 'baru' }); }
  });
}

Router.daftar('rab', {
  muat: function (q) {
    q = q || {};
    if (q.ed) return [['rab.master', {}]].concat(q.ed !== 'baru' ? [['pen.get', { id: q.ed }]] : []);
    return Halaman.ql.muat(q);
  },
  render: function (ctx) {
    if (ctx.q.ed) return Pen.render(ctx);
    Data.prefetch([['rab.master', {}]]);
    return Halaman.ql.render(ctx);
  }
});

/* Pilihan PPh di RAB: tarif dari Pengaturan atau tanpa PPh. Tarif lain yang pernah tersimpan di penawaran tetap ada di daftar. */
function nilaiPph_(tarif, v) { return String(v === undefined || v === null || v === '' ? Number(tarif) || 0 : Number(v)); }
function pilihanPph_(tarif, v) {
  var d = [Number(tarif) || 2, Number(nilaiPph_(tarif, v))].filter(function (x, i, a) { return x > 0 && a.indexOf(x) === i; });
  return d.map(function (x) { return [String(x), 'Dengan PPh ' + String(x).replace('.', ',') + '%']; }).concat([['0', 'Tanpa PPh (non PPh)']]);
}

/* Biaya tambahan RAB: rumusnya sama dengan hitungPenawaran_ */
var BIAYA_UMUM = ['Sewa genset', 'BBM genset', 'Sewa perahu', 'Tenaga bantu lokal', 'Izin masuk lokasi', 'Alat keselamatan (APD)', 'Rapid test atau MCU', 'Pengiriman sampel'];
function jumlahBiaya_(b) { return Math.round((Number(b.Vol) || 0) * (Number(b.Qty) || 1) * (Number(b.Harga_Satuan) || 0)); }
