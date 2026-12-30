/**
 * MESIN HITUNG PENAWARAN & RAB — fungsi murni (tanpa API Google).
 * Berkas ini SAMA PERSIS dengan frontend/js/hitung-rab.js (disalin oleh tools/salin-hitung.sh),
 * sehingga total di layar muncul seketika tanpa menunggu server. Server tetap menghitung ulang saat simpan.
 *
 *   Margin %          = Laba ÷ Penerimaan Bersih × 100
 *   Penerimaan Bersih = DPP × (1 − PPh%)
 *   Potongan item %   = (Harga standar − Harga jual setelah diskon) ÷ Harga standar × 100
 *   Batas bawah item  = HPP ÷ ((1 − PPh%) × (1 − margin minimum − fee%)); batas Manajer Sales dan Direktur memakai MARGIN_TIER2 dan MARGIN_DIREKTUR
 *   Tingkat approval  = maks(tingkat margin, tingkat potongan, tingkat batas bawah): 0 tidak perlu, 1 SPV ke atas, 1.5 Manajer Sales ke atas, 2 Direktur
 *   (1.5, bukan 3 tingkat bulat: data lama menyimpan 2 = Direktur dan tetap harus dibaca begitu)
 *   (tingkat potongan dari harga standar hanya dihitung untuk item yang HPP-nya belum ada)
 *   Batas bawah sales = yang lebih tinggi antara harga rekomendasi dan batas bawah. Penawaran buatan sales (Level_Pembuat 0) di bawahnya perlu approval;
 *   dibandingkan dengan harga SETELAH diskon global, supaya diskon tidak melewati batas.
 *
 * Emisi cerobong: parameter pendukung (Wajib = 'Pendukung' di regulasi) tetap dikerjakan lab tetapi harga dan HPP-nya 0.
 *   Bila Persen Isokinetik dipilih, harganya adalah harga gabungan partikulat + isokinetik + pendukung, jadi partikulat tidak dihitung lagi.
 *
 * q   : penawaran dari editor { Level_Pembuat (diisi server), Status_PPN, Diskon_Persen, Diskon_Nominal, PPh_Persen, sections:[{kode, judul, items:[...]}], biayaInternal, lain }
 * m   : master { parameter, regulasi, regParam, paket, komponen, matriks, tarif, kargo, aturanOps }
 * cfg : { MARGIN_MIN, MARGIN_TIER2, MARGIN_DIREKTUR, MARGIN_TARGET, POTONGAN_SPV_MAKS, PPN_PERSEN, PPH_PERSEN, FEE_DEFAULT_PERSEN, ISO, BATAS_SALES }
 *       (ISO dan BATAS_SALES = server sudah mengenal aturan emisi isokinetik dan batas bawah sales)
 */
function hitungPenawaran_(q, m, cfg) {
  function bil(v) { var n = Number(v); return isNaN(n) ? 0 : n; }
  function bulat(n) { return Math.round(bil(n)); }
  function ribuan(n) { return Math.ceil(bil(n) / 1000) * 1000; }
  function unik(a) { var s = {}; return a.filter(function (x) { if (s[x]) return false; s[x] = 1; return true; }); }
  function salin(o) { return JSON.parse(JSON.stringify(o)); }

  var ix = { par: {}, reg: {}, rp: {}, paket: {}, komp: {} };
  (m.parameter || []).forEach(function (p) { ix.par[String(p.ID_Parameter)] = p; });
  (m.regulasi || []).forEach(function (r) { ix.reg[String(r.ID_Regulasi)] = r; });
  (m.paket || []).forEach(function (p) { ix.paket[String(p.ID_Paket)] = p; });
  (m.komponen || []).forEach(function (k) { ix.komp[String(k.Kode)] = k; });
  (m.regParam || []).forEach(function (r) { (ix.rp[r[0]] = ix.rp[r[0]] || {})[r[1]] = { urut: r[2], waktu: r[3], baku: r[4], wajib: r[5] }; });

  var pph = (q.PPh_Persen !== undefined && q.PPh_Persen !== '' && q.PPh_Persen !== null ? bil(q.PPh_Persen) : bil(cfg.PPH_PERSEN)) / 100;
  var ppnR = bil(cfg.PPN_PERSEN) / 100;
  var mMin = bil(cfg.MARGIN_MIN) / 100, mT2 = bil(cfg.MARGIN_TIER2) / 100, mDir = batasMargin_(2, cfg) / 100, mTarget = bil(cfg.MARGIN_TARGET || 50) / 100;
  var potSpv = cfg.POTONGAN_SPV_MAKS === undefined ? 10 : bil(cfg.POTONGAN_SPV_MAKS);
  var lain = (q.lain || []).filter(function (l) { return l && bil(l.Nilai) !== 0; });
  var feePct = 0;
  if (q.lain && q.lain.length) lain.forEach(function (l) { if (l.Tipe === 'Persen') feePct += bil(l.Nilai) / 100; });
  else feePct = bil(cfg.FEE_DEFAULT_PERSEN) / 100;
  // fee konsultan atau referensi: diisi di form penawaran (juga oleh sales) dan mengurangi margin seperti fee lain
  var vk = q.variabel || {}, feeK = q.Nama_Konsultan && vk.peran_konsultan ? Math.max(0, bil(vk.fee_konsultan)) : 0;
  if (feeK) {
    lain = lain.concat([{ Uraian: 'Fee konsultan ' + q.Nama_Konsultan, Tipe: vk.fee_konsultan_tipe === 'Nominal' ? 'Nominal' : 'Persen', Nilai: feeK }]);
    if (vk.fee_konsultan_tipe !== 'Nominal') feePct += feeK / 100;
  }
  var denomMin = (1 - pph) * (1 - mMin - feePct), denomTarget = (1 - pph) * (1 - mTarget - feePct), denomT2 = (1 - pph) * (1 - mT2 - feePct), denomDir = (1 - pph) * (1 - mDir - feePct);

  var sections = [], warnings = [], hppKosong = [], unverified = [], bawahBatas = [], tierBatas = 0;
  var subtotal = 0, material = 0, operasional = 0, rabMat = [], rabOps = [], dasarStd = [];

  (q.sections || []).forEach(function (sec, si) {
    var so = { kode: sec.kode || String.fromCharCode(65 + si), judul: sec.judul || '', items: [], subtotal: 0 };
    (sec.items || []).forEach(function (it) {
      var o = salin(it);
      o.Qty = bil(o.Qty); o.Frek = bil(o.Frek); o.Harga_Satuan = bulat(o.Harga_Satuan);
      o.Ditanggung = (o.Ditanggung === true || o.Ditanggung === 'Y');
      var hpp = 0, std = 0, params = [], adaHpp = true, ops = null;
      if (o.Tipe === 'Pengujian') {
        var rp = ix.rp[String(o.ID_Regulasi)] || {}, reg = ix.reg[String(o.ID_Regulasi)] || {}, snap = {};
        o.Regulasi_Judul = reg.Judul_Regulasi || o.Regulasi_Judul || '';
        o.Regulasi_Sheet = reg.Nama_Sheet_LHU || o.Regulasi_Sheet || '';
        (o.paramsSnapshot || []).forEach(function (x) { snap[x.id] = x; });
        var iso = null, adaPartikulat = false;
        if (cfg.ISO) (o.params || []).forEach(function (pp) {
          var pm = pp.dipilih === false ? null : ix.par[String(pp.id || pp)], pr = pm ? peranIso_(pm) : '';
          if (pr === 'iso' && (!iso || bil(pm.Harga_Standar) > bil(iso.Harga_Standar))) iso = pm;
          if (pr === 'partikulat') adaPartikulat = true;
        });
        o.Mode_Iso = iso ? 'iso' : adaPartikulat ? 'non' : '';
        (o.params || []).forEach(function (pp) {
          var id = String(pp.id || pp), pm = ix.par[id], sn = snap[id] || {}, r = rp[id] || {};
          var po = pm ? { id: id, nama: pm.Nama_Parameter, satuan: pm.Satuan, metode: pm.Metode_Analisis, akr: pm.Terakreditasi === 'Y', ins: pm.Insitu === 'Y', pel: pm.Pelaksana || '', lab: pm.Lab_Subkon || '',
            hpp: pm.HPP === undefined ? undefined : bil(pm.HPP), harga: bil(pm.Harga_Standar), usulan: pm.Aktif === 'Usulan',
            baku: r.baku !== undefined ? r.baku : (pp.baku || sn.baku || ''), waktu: r.waktu || sn.waktu || '', wajib: r.wajib || 'Opsional', urut: r.urut || 999 } : sn;
          if (!po || !po.id) return;
          if (pp.dipilih === false) { po.dipilih = false; params.push(po); return; }
          po.dipilih = true;
          var termasukHpp = false;
          if (pm && cfg.ISO) {
            var pr = peranIso_(pm);
            po.dukung = r.wajib === 'Pendukung' || !!(iso && pr === 'khusus' && !adaBakuMutu_(po.baku));
            if (po.dukung) { po.harga = 0; if (po.hpp !== undefined) po.hpp = 0; }
            else if (iso && pr === 'partikulat') {                     // harga isokinetik yang lebih kecil dari partikulat berarti belum diisi sebagai harga gabungan: keduanya tetap dihitung
              if (bil(iso.Harga_Standar) >= po.harga) { po.harga = 0; po.termasuk = true; }
              if (po.hpp !== undefined && bil(iso.HPP) >= po.hpp) { po.hpp = 0; termasukHpp = true; }
            }
          }
          if (po.hpp === undefined) adaHpp = false; else hpp += bil(po.hpp);
          std += bil(po.harga);
          if (po.hpp !== undefined && !po.dukung && !termasukHpp && !(bil(po.hpp) > 0)) hppKosong.push(po.nama);
          if (po.usulan) unverified.push(po.nama);
          params.push(po);
        });
        params.sort(function (a, b) { return (a.urut || 999) - (b.urut || 999); });
        o.params = params; delete o.paramsSnapshot;
        if (!params.filter(function (x) { return x.dipilih; }).length) warnings.push('Item "' + (o.Deskripsi || '-') + '" belum memiliki parameter.');
      } else if (o.Tipe === 'Paket') {
        var pk = ix.paket[String(o.ID_Paket)] || {};
        if (o.HPP_Manual !== undefined && o.HPP_Manual !== '' && o.HPP_Manual !== null) hpp = bil(o.HPP_Manual);
        else if (pk.HPP === undefined) adaHpp = false; else hpp = bil(pk.HPP);
        std = bil(pk.Harga_Standar);
        if (adaHpp && !(hpp > 0)) hppKosong.push(o.Deskripsi || pk.Nama_Paket || 'Paket');
      } else {
        var kp = ix.komp[String(o.Kode_Komponen)] || {};
        if (o.HPP_Manual !== undefined && o.HPP_Manual !== '' && o.HPP_Manual !== null) hpp = bil(o.HPP_Manual);
        else if (kp.Tarif_HPP === undefined) adaHpp = false; else hpp = bil(kp.Tarif_HPP);
        std = o.Ops ? 0 : bil(kp.Harga_Jual_Standar);
        if (o.Ops && !(bil(o.HPP_Manual) > 0)) {                       // hitungan operasional: HPP dari tarif provinsi, tidak pernah dari kiriman peramban
          adaHpp = m.lihatHpp !== false; hpp = 0;
          if (adaHpp) { ops = hitungOps_(o.Ops, m); hpp = ops.total; }
        }
        if (m.lihatHpp !== false && !o.Ditanggung && (ops ? ops.kurang.length : !(hpp > 0))) hppKosong.push((o.Deskripsi || kp.Nama || 'Operasional') + (ops ? ' [' + ops.kurang.join(', ') + ']' : ''));
      }
      o.HPP_Satuan = adaHpp ? bulat(hpp) : undefined;
      o.Harga_Standar = bulat(std);
      o.Harga_Rekomendasi = std > 0 ? bulat(std) : (adaHpp && hpp > 0 && denomTarget > 0 ? ribuan(hpp / denomTarget) : 0);
      o.Harga_Batas_Bawah = adaHpp && hpp > 0 && denomMin > 0 ? ribuan(hpp / denomMin) : 0;
      var n = o.Qty * o.Frek;
      o.Harga_Total = o.Ditanggung ? 0 : bulat(n * o.Harga_Satuan);
      o.Margin_Item_Persen = (adaHpp && !o.Ditanggung && o.Harga_Satuan > 0) ? Math.round((1 - feePct - hpp / (o.Harga_Satuan * (1 - pph))) * 10000) / 100 : '';
      o.Harga_Batas_Manajer = adaHpp && hpp > 0 && denomT2 > 0 ? ribuan(hpp / denomT2) : 0;
      o.Harga_Batas_Direktur = adaHpp && hpp > 0 && denomDir > 0 ? ribuan(hpp / denomDir) : 0;
      o.Di_Bawah_Batas = !o.Ditanggung && o.Harga_Batas_Bawah > 0 && o.Harga_Satuan < o.Harga_Batas_Bawah;
      o.Tier_Item = o.Di_Bawah_Batas ? tingkatItem_(o.Harga_Satuan, o.Harga_Batas_Manajer, o.Harga_Batas_Direktur) : 0;
      o.Harga_Batas_Sales = Math.max(o.Harga_Rekomendasi, o.Harga_Batas_Bawah);
      if (!o.Ditanggung && std > 0 && n > 0) dasarStd.push(o);
      so.subtotal += o.Harga_Total;
      if (adaHpp) {
        var line = { Uraian: (o.Deskripsi || '') + (o.Lokasi_Titik ? ' (' + o.Lokasi_Titik + ')' : ''), Vol: o.Qty, Stn: o.Satuan_Qty || '', Qty: o.Frek, Stn2: o.Satuan_Frek || '', Harga_Satuan: o.HPP_Satuan, Jumlah: bulat(n * hpp), Sumber: 'Otomatis' };
        if (o.Tipe === 'Operasional') {
          if (!o.Ditanggung) {
            operasional += line.Jumlah;
            if (ops && ops.lines.length) ops.lines.forEach(function (b) { rabOps.push(barisOps_(b, o)); });
            else rabOps.push(line);
          }
        }
        else { material += line.Jumlah; rabMat.push(line); }
      }
      so.items.push(o);
    });
    subtotal += so.subtotal;
    sections.push(so);
  });

  (q.biayaInternal || []).forEach(function (b) {
    var j = bulat(bil(b.Vol) * (bil(b.Qty) || 1) * bil(b.Harga_Satuan)); if (!j) return;
    operasional += j;
    rabOps.push({ Uraian: b.Uraian, Vol: bil(b.Vol), Stn: b.Stn || '', Qty: bil(b.Qty) || 1, Stn2: b.Stn2 || '', Harga_Satuan: bil(b.Harga_Satuan), Jumlah: j, Sumber: 'Manual' });
  });

  var diskon = bil(q.Diskon_Nominal) > 0 ? bulat(q.Diskon_Nominal) : bulat(subtotal * bil(q.Diskon_Persen) / 100);
  var setelah = subtotal - diskon, dpp, ppn, total, stPpn = String(q.Status_PPN || '').toLowerCase();
  if (stPpn.indexOf('sudah') > -1) { total = setelah; dpp = bulat(total / (1 + ppnR)); ppn = total - dpp; }
  else if (stPpn.indexOf('non') > -1) { dpp = setelah; ppn = 0; total = dpp; }
  else { dpp = setelah; ppn = bulat(dpp * ppnR); total = dpp + ppn; }
  var pphN = bulat(dpp * pph), pb = dpp - pphN;

  // potongan dari harga standar (diskon global ikut dihitung)
  var faktorDiskon = subtotal > 0 ? setelah / subtotal : 1, potMaks = 0, potItem = [];
  dasarStd.forEach(function (o) {
    var efektif = o.Harga_Satuan * faktorDiskon, pot = o.Harga_Standar > 0 ? Math.round((1 - efektif / o.Harga_Standar) * 10000) / 100 : 0;
    o.Potongan_Persen = pot > 0.004 ? pot : 0;
    // bila HPP item diketahui, approval cukup dari margin & batas bawah; potongan hanya menentukan approval untuk item tanpa HPP
    if (o.Potongan_Persen > 0 && !(o.HPP_Satuan > 0)) { potItem.push({ deskripsi: o.Deskripsi || '-', persen: o.Potongan_Persen }); if (o.Potongan_Persen > potMaks) potMaks = o.Potongan_Persen; }
  });

  var batasSales = !!cfg.BATAS_SALES && !(Number(q.Level_Pembuat) >= 1);
  sections.forEach(function (s) { s.items.forEach(function (o) {
    var efektif = batasSales ? o.Harga_Satuan * faktorDiskon : o.Harga_Satuan;
    o.Di_Bawah_Sales = batasSales && !o.Ditanggung && efektif < o.Harga_Batas_Sales - 0.5;
    if (o.Di_Bawah_Sales && !o.Tier_Item) o.Tier_Item = 1;
    if (!o.Tier_Item) return;
    bawahBatas.push({ id: o.ID_Item || '', deskripsi: o.Deskripsi || '-', harga: bulat(efektif), batas: batasSales ? o.Harga_Batas_Sales : o.Harga_Batas_Bawah, tier: o.Tier_Item });
    if (o.Tier_Item > tierBatas) tierBatas = o.Tier_Item;
  }); });

  var lainTotal = 0, rabLain = [];
  lain.forEach(function (l) {
    var j = l.Tipe === 'Persen' ? bulat(pb * bil(l.Nilai) / 100) : bulat(l.Nilai);
    lainTotal += j;
    rabLain.push({ Uraian: l.Uraian, Vol: '', Stn: '', Qty: '', Stn2: '', Harga_Satuan: '', Jumlah: j, Persen: l.Tipe === 'Persen' ? bil(l.Nilai) : '', Sumber: 'Manual' });
  });
  var pengeluaran = material + operasional + lainTotal, laba = pb - pengeluaran;
  var margin = pb > 0 ? Math.round(laba / pb * 10000) / 100 : 0;
  var adaBiaya = (material + operasional) > 0;
  var tierMargin = 0;
  if (pb > 0 && adaBiaya) tierMargin = margin >= mMin * 100 - 1e-9 ? 0 : (margin >= mT2 * 100 - 1e-9 ? 1 : margin >= mDir * 100 - 1e-9 ? 1.5 : 2);
  var tierPotongan = potMaks <= 0 ? 0 : (potMaks <= potSpv + 1e-9 ? 1 : 2);
  var tier0 = Math.max(tierMargin, tierPotongan, tierBatas), tier = tingkatPembuat_(tier0, q.Level_Pembuat), alasan = [];
  if (tierMargin) alasan.push('Margin ' + String(margin).replace('.', ',') + '% di bawah ' + String(batasMargin_(tierMargin, cfg)).replace('.', ',') + '%');
  if (tierBatas) alasan.push(bawahBatas.length + ' item di bawah batas bawah' + (batasSales ? ' sales' : '') + (tierBatas === 2 ? ' (sangat rendah)' : ''));
  if (tierPotongan) alasan.push('Potongan ' + String(potMaks).replace('.', ',') + '% dari harga standar' + (tierPotongan === 2 ? ' (lebih dari ' + potSpv + '%)' : ''));
  if (tier !== tier0) alasan.push('Penawaran buatan SPV atau pimpinan');

  hppKosong = unik(hppKosong); unverified = unik(unverified);
  if (hppKosong.length) warnings.push('HPP belum diisi untuk: ' + hppKosong.slice(0, 10).join(', ') + (hppKosong.length > 10 ? ', dll.' : '') + '. Margin bisa terlihat lebih tinggi dari sebenarnya.');
  if (unverified.length) warnings.push('Parameter belum terverifikasi Manajer Teknis: ' + unverified.join(', ') + '.');

  return {
    sections: sections,
    totals: { Subtotal: subtotal, Diskon: diskon, DPP: dpp, PPN: ppn, Total: total, PPh: pphN, PPh_Persen: pph * 100, Penerimaan_Bersih: pb, Material: material, Operasional: operasional,
      Lain_Lain: lainTotal, Pengeluaran: pengeluaran, Laba: laba, Margin: margin, Ada_Biaya: adaBiaya, Tier: tier, Tier_Margin: tierMargin, Tier_Potongan: tierPotongan, Tier_Batas: tierBatas, Potongan_Maks: potMaks, Fee_Persen: feePct * 100 },
    approval: { tier: tier, approver: namaTingkatApr_(tier), alasan: alasan, potonganItem: potItem, bawahBatas: bawahBatas },
    rab: { material: rabMat, operasional: rabOps, lain: rabLain },
    warnings: warnings, hppKosong: hppKosong, unverified: unverified
  };
}

/**
 * Peran parameter dalam pengukuran partikulat cerobong:
 *   'iso' = Persen Isokinetik, 'partikulat' = partikulat emisi (mg/Nm3 atau SNI 7117; debu ambien dan udara kerja tidak termasuk),
 *   'khusus' = data yang hanya diukur bila isokinetik (titik lintas, bobot molekul, kadar uap air), '' = lainnya.
 */
function peranIso_(p) {
  var n = String(p.Nama_Parameter || '');
  if (/isokinetik/i.test(n)) return 'iso';
  if (/titik lintas|bobot molekul|uap air/i.test(n)) return 'khusus';
  return /partik(ulat|el)/i.test(n) && (/^\s*mg\s*\/\s*Nm/i.test(String(p.Satuan || '')) || /7117/.test(String(p.Metode_Analisis || ''))) ? 'partikulat' : '';
}
/** Baku mutu kosong atau hanya tanda strip berarti parameter tidak diatur batasnya. */
function adaBakuMutu_(v) { return /[^\s\-\u2013\u2014]/.test(String(v === undefined || v === null ? '' : v)); }
/** Data lapangan yang dalam regulasi emisi hanya pendukung perhitungan, selama tidak punya baku mutu. */
function calonDukung_(p, baku) {
  return !adaBakuMutu_(baku) && (peranIso_(p) === 'khusus' || !peranIso_(p) && /kecepatan|velocity|laju alir|flow ?rate|suhu|tekanan|pressure|cerobong|bahan bakar|kapasitas|oksigen|karbon ?dioksida|karbon ?monoksida|efisiensi pembakaran/i.test(String(p.Nama_Parameter || '')));
}
/** Kalimat cara pengerjaan partikulat untuk surat dan lingkup teknis. */
function teksIso_(it) { return it.Mode_Iso === 'iso' ? 'Partikulat dikerjakan secara isokinetik, sudah termasuk parameter pendukung tanpa biaya tambahan.' : it.Mode_Iso === 'non' ? 'Partikulat dikerjakan tanpa isokinetik.' : ''; }

function namaTingkatApr_(tier) { return tier >= 2 ? 'Direktur' : tier > 1 ? 'Manajer Sales' : tier ? 'SPV / Manajer Sales' : ''; }
/** Batas margin (%) yang dilanggar pada satu tingkat. Tanpa MARGIN_DIREKTUR (server lama) jenjang Manajer Sales tidak ada. */
function batasMargin_(tier, cfg) { var t2 = Number(cfg.MARGIN_TIER2) || 0, d = Number(cfg.MARGIN_DIREKTUR) || 0; return tier >= 2 ? (d > 0 ? Math.min(d, t2) : t2) : tier > 1 ? t2 : Number(cfg.MARGIN_MIN) || 0; }
/** Penawaran buatan SPV atau yang lebih tinggi (Level_Pembuat >= 1) tidak cukup disetujui sesama SPV: paling rendah Manajer Sales. */
function tingkatPembuat_(tier, level) { return tier === 1 && Number(level) >= 1 ? 1.5 : tier; }
/** Tingkat approval satu item yang harganya sudah di bawah batas bawah. */
function tingkatItem_(harga, batasManajer, batasDirektur) { return batasDirektur > 0 && harga < batasDirektur ? 2 : batasManajer > 0 && harga < batasManajer ? 1.5 : 1; }

/** Isian hitungan operasional yang boleh disimpan: angka tidak negatif, pilihan yang dikenal saja. */
function rapiOps_(x) {
  x = x || {};
  function n(v) { var a = Number(v); return isNaN(a) || a < 0 ? 0 : Math.min(a, 1e11); }
  function pilihan(v, daftar) { return daftar.indexOf(v) > -1 ? v : daftar[0]; }
  var o = { jenis: pilihan(x.jenis, ['lap', 'tiket', 'mob']), kode: String(x.kode || '').slice(0, 20) };
  if (o.jenis === 'tiket') { o.harga = n(x.harga); return o; }
  if (o.jenis === 'mob') { o.cara = pilihan(x.cara, ['kg', 'borong']);
    if (o.cara === 'kg') { o.kg = n(x.kg); o.harga = n(x.harga); o.lewat = pilihan(x.lewat, ['darat', 'udara']); } else o.nilai = n(x.nilai);
    o.kota = String(x.kota || '').slice(0, 20); o.pickup = n(x.pickup); o.packing = n(x.packing); o.nilaiAlat = n(x.nilaiAlat);
    return o;
  }
  o.kegiatan = pilihan(x.kegiatan, ['biasa', 'iso', 'rca']); o.durasi = pilihan(x.durasi, ['24', 'sesaat']); o.kend = pilihan(x.kend, ['mobil', 'motor', 'tidak']);
  ['tek', 'spv', 'man', 'eks', 'hari', 'standby', 'makan', 'malam', 'nKend', 'hariKend', 'km', 'bbm'].forEach(function (k) { o[k] = n(x[k]); });
  o.sekamar = Number(x.sekamar) === 2 ? 2 : 1;
  return o;
}

/**
 * Satu baris rincian operasional untuk seluruh item. Qty item mengalikan volume (orang, kamar, unit); frekuensi mengalikan kolom kedua,
 * sehingga 1 orang yang berangkat 12 kali tertulis 1 Orang x 12 Kali, bukan 12 Orang.
 */
function barisOps_(b, it) {
  var qty = angkaOps_(it.Qty), frek = angkaOps_(it.Frek), satF = it.Satuan_Frek || 'Kali', ulang = frek !== 1;
  var tunggal = ulang && b.Qty === 1 && (b.Stn2 === '' || b.Stn2 === 'Hari');
  return { Uraian: b.Uraian + (ulang && b.Qty !== 1 ? ' (' + b.Qty + ' ' + b.Stn2 + ' × ' + frek + ' ' + satF + ')' : ''), Vol: b.Vol * qty, Stn: b.Stn, Qty: b.Qty * frek, Stn2: tunggal ? satF : b.Stn2,
    Harga_Satuan: b.Harga_Satuan, Jumlah: Math.round(b.Jumlah * qty * frek), Sumber: 'Otomatis' };
}
function angkaOps_(v) { var x = Number(v); return isNaN(x) ? 0 : x; }

/**
 * Biaya operasional dari tarif per provinsi (M_Tarif_Daerah) dan aturannya (M_Aturan_Ops).
 *   lap   : perdiem, uang makan, penginapan, kendaraan, BBM/tol untuk satu tim
 *   tiket : tiket pesawat pulang pergi per orang. Harga perkiraan, atau Tiket_PP di tabel, ditambah cadangan
 *   mob   : kirim peralatan pulang pergi. Berat (paling sedikit berat minimal ekspedisi) x ongkos per kg x 2 arah, atau nilai borongan PP,
 *           ditambah cadangan, lalu pickup, packing, dan asuransi bila diisi. Ongkos: isian penawaran, kota di M_Tarif_Kargo, lalu Kargo_Per_Kg provinsi
 * Hasil: { lines, total, kurang } — kurang = tarif yang dibutuhkan tetapi belum diisi, sehingga HPP belum lengkap.
 */
function hitungOps_(x, m) {
  var o = rapiOps_(x), a = m.aturanOps || {}, d = (m.tarif || []).filter(function (t) { return t.Kode === o.kode; })[0] || {}, lines = [], kurang = [], daerah = d.Provinsi ? ' ' + d.Provinsi : '';
  function kali(uraian, vol, stn, qty, stn2, harga, namaTarif) {
    if (!(vol > 0) || !(qty > 0)) return;
    if (!(harga > 0)) { if (kurang.indexOf(namaTarif) < 0) kurang.push(namaTarif); return; }
    lines.push({ Uraian: uraian, Vol: vol, Stn: stn, Qty: qty, Stn2: stn2, Harga_Satuan: harga, Jumlah: Math.round(vol * qty * harga) });
  }
  var cad = 1 + (a.CADANGAN || 0) / 100, ket = a.CADANGAN ? ' (perkiraan + cadangan ' + String(a.CADANGAN).replace('.', ',') + '%)' : ' (perkiraan)';
  if (o.jenis === 'tiket') kali('Tiket pesawat PP' + daerah + ket, 1, 'Orang', 1, 'PP', Math.round((o.harga || d.Tiket_PP || 0) * cad), 'harga tiket');
  else if (o.jenis === 'mob') {
    if (o.cara === 'borong') kali('Mob-demob peralatan PP' + daerah + ket, 1, 'Paket', 1, 'PP', Math.round(o.nilai * cad), 'biaya mob-demob');
    else if (o.kg > 0) {
      var kota = (m.kargo || []).filter(function (t) { return t.Kode === o.kota && t.Prov === o.kode; })[0] || {}, udara = o.lewat === 'udara', min = (udara ? kota.Udara_Min : kota.Darat_Min) || 0;
      kali('Kirim peralatan ' + (udara ? 'udara' : 'darat/laut') + (kota.Tujuan ? ' ' + kota.Tujuan + ',' : '') + daerah + (o.kg < min ? ', berat minimal' : '') + ket, Math.max(o.kg, min), 'Kg', 2, 'Arah',
        Math.round((o.harga || (udara ? kota.Udara : kota.Darat || d.Kargo_Per_Kg) || 0) * cad), 'ongkos kirim per kg');
    } else kurang.push('berat peralatan');
    kali('Pickup dan antar peralatan (perkiraan)', o.pickup > 0 ? 1 : 0, 'Ls', 1, '', o.pickup, '');
    kali('Packing peralatan (perkiraan)', o.packing > 0 ? 1 : 0, 'Ls', 1, '', o.packing, '');
    kali('Asuransi pengiriman ' + String(a.ASURANSI || 0).replace('.', ',') + '% dari nilai alat', o.nilaiAlat > 0 ? 1 : 0, 'Paket', 2, 'Arah', Math.round(o.nilaiAlat * (a.ASURANSI || 0) / 100), 'persentase asuransi');
  } else {
    var tim = [['Teknisi', o.tek, 'Teknisi'], ['SPV', o.spv, 'SPV'], ['Manajer', o.man, 'Manajer'], ['Eksternal', o.eks, 'Eksternal']];
    var dur = o.durasi === '24' ? '24' : 'Sesaat', maks = a.MAKAN_MAKS || 3, makan = Math.min(o.makan, maks);
    [['Internal', o.tek + o.spv + o.man], ['Eksternal', o.eks]].forEach(function (g) {
      var p = d['Perdiem_' + g[0] + '_' + dur] || 0, nama = 'Perdiem ' + g[0].toLowerCase() + (o.durasi === '24' ? ' 24 jam' : ' sesaat');
      if (o.kegiatan === 'rca') { p = a.PERDIEM_RCA || 0; nama = 'Perdiem RCA/CGA ' + g[0].toLowerCase(); }
      if (o.kegiatan === 'iso' && g[1] > 0 && o.hari > 0) { if (a.TAMBAH_ISO > 0) { if (p > 0) p += a.TAMBAH_ISO; } else kurang.push('tambahan perdiem isokinetik'); nama += ' isokinetik'; }
      kali(nama + daerah, g[1], 'Orang', o.hari, 'Hari', p, 'perdiem');
    });
    tim.forEach(function (t) { kali('Uang makan ' + t[0], t[1], 'Orang', makan * o.hari + maks * o.standby, 'Kali', d['Makan_' + t[2]] || 0, 'uang makan'); });
    tim.forEach(function (t) {
      var bagi = o.sekamar === 2 && (t[0] === 'Teknisi' || t[0] === 'Eksternal'), kamar = bagi ? Math.ceil(t[1] / 2) : t[1];
      kali('Penginapan ' + t[0], kamar, 'Kamar', o.malam, 'Malam', d['Inap_' + t[2]] || 0, 'penginapan');
    });
    if (o.kend === 'mobil') kali('Sewa mobil', o.nKend, 'Mobil', o.hariKend, 'Hari', d.Sewa_Mobil || 0, 'sewa mobil');
    if (o.kend === 'motor') {
      var perHari = a.MOTOR_KM > 0 ? Math.max(o.km * a.MOTOR_KM, a.MOTOR_MIN || 0) : 0; if (a.MOTOR_MAKS > 0) perHari = Math.min(perHari, a.MOTOR_MAKS);
      kali('Motor (' + o.km + ' km PP per hari)', o.nKend, 'Motor', o.hariKend, 'Hari', Math.round(perHari), 'tarif motor');
    }
    kali('BBM, tol, parkir (perkiraan)', o.bbm > 0 ? 1 : 0, 'Ls', 1, '', o.bbm, '');
    if (!lines.length && !kurang.length) kurang.push('isian tim dan hari');
  }
  return { lines: lines, total: lines.reduce(function (s, l) { return s + l.Jumlah; }, 0), kurang: kurang };
}
