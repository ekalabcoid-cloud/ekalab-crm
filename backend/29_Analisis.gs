/**
 * ANALISIS PASAR — nilai penjualan per daerah, jenis industri, layanan, dan jalur (langsung / via konsultan).
 *
 * Quotations tidak punya kolom kota & industri, jadi tiap QL dihubungkan ke perusahaan LOKASI pekerjaan (end-user):
 *   kota     : Customers → Leads → Aktivitas Harian (isian pertama yang bisa dikenali)
 *   industri : Customers → Leads
 * Nilai satu QL hanya dihitung SEKALI. QL multi-perusahaan dibagi rata per baris lokasi, sehingga totalnya selalu sama
 * dengan Executive Summary. Konsultan tampil sebagai dimensi tersendiri dan tidak menambah nilai.
 *
 * Kota dan industri di database berupa isian bebas (sering berisi alamat lengkap). Pengelompokan di bawah hanya dipakai
 * saat membaca; isian asli di Sheets tidak pernah diubah.
 */

// ============================================================ DAERAH
/** Provinsi → kota/kabupaten. Kota dan kabupaten bernama sama digabung karena isian sales jarang membedakannya. */
var WILAYAH_ID = {
  'Aceh': 'Aceh Selatan,Aceh Tenggara,Aceh Timur,Aceh Tengah,Aceh Barat,Aceh Besar,Pidie,Aceh Utara,Simeulue,Aceh Singkil,Bireuen,Aceh Barat Daya,Gayo Lues,Aceh Jaya,Nagan Raya,Aceh Tamiang,Bener Meriah,Pidie Jaya,Banda Aceh,Sabang,Lhokseumawe,Langsa,Subulussalam',
  'Sumatera Utara': 'Tapanuli Tengah,Tapanuli Utara,Tapanuli Selatan,Nias,Langkat,Karo,Deli Serdang,Simalungun,Asahan,Labuhanbatu,Dairi,Toba,Mandailing Natal,Nias Selatan,Pakpak Bharat,Humbang Hasundutan,Samosir,Serdang Bedagai,Batu Bara,Padang Lawas Utara,Padang Lawas,Labuhanbatu Selatan,Labuhanbatu Utara,Nias Utara,Nias Barat,Medan,Pematangsiantar,Sibolga,Tanjungbalai,Binjai,Tebing Tinggi,Padangsidimpuan,Gunungsitoli',
  'Sumatera Barat': 'Pesisir Selatan,Solok,Sijunjung,Tanah Datar,Padang Pariaman,Agam,Lima Puluh Kota,Pasaman,Kepulauan Mentawai,Dharmasraya,Solok Selatan,Pasaman Barat,Padang,Sawahlunto,Padang Panjang,Bukittinggi,Payakumbuh,Pariaman',
  'Riau': 'Kampar,Indragiri Hulu,Bengkalis,Indragiri Hilir,Pelalawan,Rokan Hulu,Rokan Hilir,Siak,Kuantan Singingi,Kepulauan Meranti,Pekanbaru,Dumai',
  'Jambi': 'Kerinci,Merangin,Sarolangun,Batanghari,Muaro Jambi,Tanjung Jabung Barat,Tanjung Jabung Timur,Bungo,Tebo,Jambi,Sungai Penuh',
  'Sumatera Selatan': 'Ogan Komering Ulu,Ogan Komering Ilir,Muara Enim,Lahat,Musi Rawas,Musi Banyuasin,Banyuasin,Ogan Komering Ulu Timur,Ogan Komering Ulu Selatan,Ogan Ilir,Empat Lawang,Penukal Abab Lematang Ilir,Musi Rawas Utara,Palembang,Pagar Alam,Lubuk Linggau,Prabumulih',
  'Bengkulu': 'Bengkulu Selatan,Rejang Lebong,Bengkulu Utara,Kaur,Seluma,Mukomuko,Lebong,Kepahiang,Bengkulu Tengah,Bengkulu',
  'Lampung': 'Lampung Selatan,Lampung Tengah,Lampung Utara,Lampung Barat,Tulang Bawang,Tanggamus,Lampung Timur,Way Kanan,Pesawaran,Pringsewu,Mesuji,Tulang Bawang Barat,Pesisir Barat,Bandar Lampung,Metro',
  'Kepulauan Bangka Belitung': 'Bangka,Belitung,Bangka Selatan,Bangka Tengah,Bangka Barat,Belitung Timur,Pangkalpinang',
  'Kepulauan Riau': 'Bintan,Karimun,Natuna,Lingga,Kepulauan Anambas,Batam,Tanjungpinang',
  'DKI Jakarta': 'Kepulauan Seribu,Jakarta Pusat,Jakarta Utara,Jakarta Barat,Jakarta Selatan,Jakarta Timur',
  'Jawa Barat': 'Bogor,Sukabumi,Cianjur,Bandung,Garut,Tasikmalaya,Ciamis,Kuningan,Cirebon,Majalengka,Sumedang,Indramayu,Subang,Purwakarta,Karawang,Bekasi,Bandung Barat,Pangandaran,Depok,Cimahi,Banjar',
  'Jawa Tengah': 'Cilacap,Banyumas,Purbalingga,Banjarnegara,Kebumen,Purworejo,Wonosobo,Magelang,Boyolali,Klaten,Sukoharjo,Wonogiri,Karanganyar,Sragen,Grobogan,Blora,Rembang,Pati,Kudus,Jepara,Demak,Semarang,Temanggung,Kendal,Batang,Pekalongan,Pemalang,Tegal,Brebes,Surakarta,Salatiga',
  'DI Yogyakarta': 'Kulon Progo,Bantul,Gunungkidul,Sleman,Yogyakarta',
  'Jawa Timur': 'Pacitan,Ponorogo,Trenggalek,Tulungagung,Blitar,Kediri,Malang,Lumajang,Jember,Banyuwangi,Bondowoso,Situbondo,Probolinggo,Pasuruan,Sidoarjo,Mojokerto,Jombang,Nganjuk,Madiun,Magetan,Ngawi,Bojonegoro,Tuban,Lamongan,Gresik,Bangkalan,Sampang,Pamekasan,Sumenep,Surabaya,Batu',
  'Banten': 'Pandeglang,Lebak,Tangerang,Serang,Cilegon,Tangerang Selatan',
  'Bali': 'Jembrana,Tabanan,Badung,Gianyar,Klungkung,Bangli,Karangasem,Buleleng,Denpasar',
  'Nusa Tenggara Barat': 'Lombok Barat,Lombok Tengah,Lombok Timur,Sumbawa,Dompu,Bima,Sumbawa Barat,Lombok Utara,Mataram',
  'Nusa Tenggara Timur': 'Kupang,Timor Tengah Selatan,Timor Tengah Utara,Belu,Alor,Flores Timur,Sikka,Ende,Ngada,Manggarai,Sumba Timur,Sumba Barat,Lembata,Rote Ndao,Manggarai Barat,Nagekeo,Sumba Tengah,Sumba Barat Daya,Manggarai Timur,Sabu Raijua,Malaka',
  'Kalimantan Barat': 'Sambas,Mempawah,Sanggau,Ketapang,Sintang,Kapuas Hulu,Bengkayang,Landak,Sekadau,Melawi,Kayong Utara,Kubu Raya,Pontianak,Singkawang',
  'Kalimantan Tengah': 'Kotawaringin Barat,Kotawaringin Timur,Kapuas,Barito Selatan,Barito Utara,Katingan,Seruyan,Sukamara,Lamandau,Gunung Mas,Pulang Pisau,Murung Raya,Barito Timur,Palangka Raya',
  'Kalimantan Selatan': 'Tanah Laut,Kotabaru,Banjar,Barito Kuala,Tapin,Hulu Sungai Selatan,Hulu Sungai Tengah,Hulu Sungai Utara,Tabalong,Tanah Bumbu,Balangan,Banjarmasin,Banjarbaru',
  'Kalimantan Timur': 'Paser,Kutai Kartanegara,Berau,Kutai Barat,Kutai Timur,Penajam Paser Utara,Mahakam Ulu,Balikpapan,Samarinda,Bontang',
  'Kalimantan Utara': 'Bulungan,Malinau,Nunukan,Tana Tidung,Tarakan',
  'Sulawesi Utara': 'Bolaang Mongondow,Minahasa,Kepulauan Sangihe,Kepulauan Talaud,Minahasa Selatan,Minahasa Utara,Minahasa Tenggara,Bolaang Mongondow Utara,Kepulauan Siau Tagulandang Biaro,Bolaang Mongondow Timur,Bolaang Mongondow Selatan,Manado,Bitung,Tomohon,Kotamobagu',
  'Sulawesi Tengah': 'Banggai,Poso,Donggala,Tolitoli,Buol,Morowali,Banggai Kepulauan,Parigi Moutong,Tojo Una-Una,Sigi,Banggai Laut,Morowali Utara,Palu',
  'Sulawesi Selatan': 'Kepulauan Selayar,Bulukumba,Bantaeng,Jeneponto,Takalar,Gowa,Sinjai,Bone,Maros,Pangkajene Dan Kepulauan,Barru,Soppeng,Wajo,Sidenreng Rappang,Pinrang,Enrekang,Luwu,Tana Toraja,Luwu Utara,Luwu Timur,Toraja Utara,Makassar,Parepare,Palopo',
  'Sulawesi Tenggara': 'Kolaka,Konawe,Muna,Buton,Konawe Selatan,Bombana,Wakatobi,Kolaka Utara,Konawe Utara,Buton Utara,Kolaka Timur,Konawe Kepulauan,Muna Barat,Buton Tengah,Buton Selatan,Kendari,Baubau',
  'Gorontalo': 'Gorontalo,Boalemo,Bone Bolango,Pohuwato,Gorontalo Utara',
  'Sulawesi Barat': 'Pasangkayu,Mamuju,Mamasa,Polewali Mandar,Majene,Mamuju Tengah',
  'Maluku': 'Maluku Tengah,Maluku Tenggara,Kepulauan Tanimbar,Buru,Seram Bagian Timur,Seram Bagian Barat,Kepulauan Aru,Maluku Barat Daya,Buru Selatan,Ambon,Tual',
  'Maluku Utara': 'Halmahera Barat,Halmahera Tengah,Halmahera Utara,Halmahera Selatan,Kepulauan Sula,Halmahera Timur,Pulau Morotai,Pulau Taliabu,Ternate,Tidore Kepulauan',
  'Papua': 'Jayapura,Kepulauan Yapen,Biak Numfor,Sarmi,Keerom,Waropen,Supiori,Mamberamo Raya',
  'Papua Barat': 'Manokwari,Fakfak,Teluk Bintuni,Teluk Wondama,Kaimana,Manokwari Selatan,Pegunungan Arfak',
  'Papua Selatan': 'Merauke,Boven Digoel,Mappi,Asmat',
  'Papua Tengah': 'Nabire,Puncak Jaya,Paniai,Mimika,Puncak,Dogiyai,Intan Jaya,Deiyai',
  'Papua Pegunungan': 'Jayawijaya,Pegunungan Bintang,Yahukimo,Tolikara,Mamberamo Tengah,Yalimo,Lanny Jaya,Nduga',
  'Papua Barat Daya': 'Sorong,Sorong Selatan,Raja Ampat,Tambrauw,Maybrat'
};
/** Ejaan lain nama provinsi (kunci sudah dinormalkan). */
var ALIAS_PROVINSI = { 'jakarta raya': 'DKI Jakarta', 'dki': 'DKI Jakarta', 'daerah khusus ibukota jakarta': 'DKI Jakarta', 'daerah khusus jakarta': 'DKI Jakarta', 'yogyakarta': 'DI Yogyakarta', 'diy': 'DI Yogyakarta',
  'jabar': 'Jawa Barat', 'west java': 'Jawa Barat', 'jateng': 'Jawa Tengah', 'central java': 'Jawa Tengah', 'jatim': 'Jawa Timur', 'east java': 'Jawa Timur', 'sumut': 'Sumatera Utara', 'sumbar': 'Sumatera Barat', 'sumsel': 'Sumatera Selatan',
  'kepri': 'Kepulauan Riau', 'babel': 'Kepulauan Bangka Belitung', 'bangka belitung': 'Kepulauan Bangka Belitung', 'kalbar': 'Kalimantan Barat', 'kalteng': 'Kalimantan Tengah', 'kalsel': 'Kalimantan Selatan', 'kaltim': 'Kalimantan Timur', 'kaltara': 'Kalimantan Utara',
  'sulut': 'Sulawesi Utara', 'sulteng': 'Sulawesi Tengah', 'sulsel': 'Sulawesi Selatan', 'sultra': 'Sulawesi Tenggara', 'sulbar': 'Sulawesi Barat', 'ntb': 'Nusa Tenggara Barat', 'ntt': 'Nusa Tenggara Timur', 'lombok': 'Nusa Tenggara Barat', 'kotawaringin': 'Kalimantan Tengah', 'kotawaingin': 'Kalimantan Tengah' };
/** Kawasan / kecamatan / singkatan yang sering ditulis sales → kota/kabupaten baku. */
var ALIAS_KOTA = { 'cikarang': 'Bekasi', 'cibitung': 'Bekasi', 'tambun': 'Bekasi', 'mm2100': 'Bekasi', 'jababeka': 'Bekasi', 'deltamas': 'Bekasi', 'cibinong': 'Bogor', 'cileungsi': 'Bogor', 'gunung putri': 'Bogor', 'citeureup': 'Bogor', 'sentul': 'Bogor',
  'cikampek': 'Karawang', 'karawaci': 'Tangerang', 'balaraja': 'Tangerang', 'cikupa': 'Tangerang', 'cikokol': 'Tangerang', 'jatiuwung': 'Tangerang', 'pagedangan': 'Tangerang', 'bsd': 'Tangerang Selatan', 'bintaro': 'Tangerang Selatan', 'serpong': 'Tangerang Selatan',
  'tangsel': 'Tangerang Selatan', 'cikande': 'Serang', 'bojonegara': 'Serang', 'merak': 'Cilegon', 'ciwandan': 'Cilegon', 'rancaekek': 'Bandung', 'majalaya': 'Bandung', 'dayeuhkolot': 'Bandung', 'ungaran': 'Semarang',
  'jakpus': 'Jakarta Pusat', 'jakut': 'Jakarta Utara', 'jakbar': 'Jakarta Barat', 'jaksel': 'Jakarta Selatan', 'jaktim': 'Jakarta Timur', 'central jakarta': 'Jakarta Pusat', 'north jakarta': 'Jakarta Utara', 'west jakarta': 'Jakarta Barat',
  'south jakarta': 'Jakarta Selatan', 'east jakarta': 'Jakarta Timur', 'cilandak': 'Jakarta Selatan', 'ciladak': 'Jakarta Selatan', 'pancoran': 'Jakarta Selatan', 'cakung': 'Jakarta Timur', 'pulogadung': 'Jakarta Timur', 'ciracas': 'Jakarta Timur',
  'solo': 'Surakarta', 'jogja': 'Yogyakarta', 'purwokerto': 'Banyumas', 'tanjung enim': 'Muara Enim', 'tanjungenim': 'Muara Enim', 'perawang': 'Siak', 'sorowako': 'Luwu Timur', 'karang anyar': 'Karanganyar', 'cokokol': 'Tangerang', 'bks': 'Bekasi', 'rawalumbu': 'Bekasi' };
/** Nama kota yang juga kata umum / nama jalan: hanya diakui bila ditulis "Kota/Kab.", berdiri sendiri, atau provinsinya disebut. */
var KOTA_RAWAN = { 'batu': 1, 'batang': 1, 'metro': 1, 'puncak': 1, 'banjar': 1, 'karo': 1, 'muna': 1, 'ende': 1, 'bone': 1, 'toba': 1, 'buru': 1, 'agam': 1, 'solok': 1, 'bangka': 1 };

var _WIL = null, _DAERAH = {};
function normWil_(s) {
  return (' ' + String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ').replace(/ tanggerang /g, ' tangerang ').replace(/ sumatra /g, ' sumatera ').replace(/ labuhan batu /g, ' labuhanbatu ').replace(/ toba samosir /g, ' toba ').replace(/ jkt /g, ' jakarta ').replace(/ kabupaten | kab /g, ' kab ').replace(/ kotamadya | kota adm(inistrasi)? /g, ' kota ').trim();
}
function wilayah_() {
  if (_WIL) return _WIL;
  var kota = [], prov = [], provKota = {};
  Object.keys(WILAYAH_ID).forEach(function (p) {
    prov.push({ k: normWil_(p), nama: p });
    WILAYAH_ID[p].split(',').forEach(function (n) { kota.push({ k: normWil_(n), nama: n, prov: p }); provKota[n] = provKota[n] || p; });
  });
  Object.keys(ALIAS_PROVINSI).forEach(function (a) { prov.push({ k: a, nama: ALIAS_PROVINSI[a] }); });
  var alias = Object.keys(ALIAS_KOTA).map(function (a) { return { k: a, nama: ALIAS_KOTA[a], prov: provKota[ALIAS_KOTA[a]] }; });
  var panjang = function (a, b) { return b.k.length - a.k.length; };
  return _WIL = { kota: kota.sort(panjang), prov: prov.sort(panjang), alias: alias.sort(panjang) };
}
/** Beda paling banyak satu huruf (salah ketik ringan). */
function mirip1_(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  var i = 0, j = a.length - 1, l = b.length - 1;
  while (i < a.length && i < b.length && a.charAt(i) === b.charAt(i)) i++;
  while (j >= i && l >= i && a.charAt(j) === b.charAt(l)) { j--; l--; }
  return j - i < 1 && l - i < 1;
}
/**
 * Isian kota bebas (nama kota, kawasan, atau alamat lengkap) → { prov, kota } baku.
 * Urutan: "Kab./Kota X" → nama kota yang ditulis paling akhir → kawasan yang dikenal → provinsi saja → salah ketik satu huruf.
 * Kota '' berarti hanya provinsinya yang diketahui. null berarti kosong / tidak dikenali.
 */
function daerahBaku_(raw) {
  var n = normWil_(raw); if (!n) return null;
  if (!(n in _DAERAH)) _DAERAH[n] = cariDaerah_(n);
  return _DAERAH[n];
}
function cariDaerah_(n) {
  var w = wilayah_(), t = ' ' + n + ' ', prov = '', posP = -1;
  w.prov.forEach(function (p) {
    if (p.k === 'yogyakarta') return;                                       // nama kota sekaligus provinsi: ditangani sebagai kota
    var i = t.lastIndexOf(' ' + p.k + ' '); if (i > posP) { posP = i; prov = p.nama; }
  });
  var cari = function (daftar, awalan) {
    var pos = -1, ada = null;
    daftar.forEach(function (x) {
      awalan.forEach(function (a) {
        var i = t.lastIndexOf(' ' + a + x.k + ' '); if (i < 0) return;
        i += a.length;
        if (ada && i <= pos) return;                                          // paling akhir menang; di posisi sama nama terpanjang menang
        pos = i; ada = x;
      });
    });
    return ada;
  };
  var pilih = function (daftar, awalan) {
    var dlm = prov ? cari(daftar.filter(function (x) { return x.prov === prov; }), awalan) : null;
    return dlm || cari(daftar, awalan);
  };
  // nama yang sama dengan provinsinya (Jambi, Bengkulu, Gorontalo) baru dianggap kota bila ditulis "Kota/Kab."
  var tegas = pilih(w.kota, ['kab ', 'kota ']);
  if (tegas) return { prov: tegas.prov, kota: tegas.nama };
  var polos = w.kota.filter(function (x) { return x.nama !== x.prov && (!KOTA_RAWAN[x.k] || x.k === n || x.prov === prov); });
  var ket = pilih(polos, ['']) || pilih(w.alias, ['']);
  if (ket) return { prov: ket.prov, kota: ket.nama };
  if (prov) return { prov: prov, kota: '' };
  if (/ jakarta /.test(t)) return { prov: 'DKI Jakarta', kota: '' };
  var kata = n.replace(/^(kab|kota) /, '');
  if (kata.length >= 6 && kata.length <= 24) {
    if (mirip1_(kata.split(' ')[0], 'jakarta')) { var jk = daerahBaku_('jakarta ' + kata.split(' ').slice(1).join(' ')); if (jk) return jk; }
    for (var i = 0; i < polos.length; i++) if (mirip1_(kata, polos[i].k)) return { prov: polos[i].prov, kota: polos[i].nama };
  }
  return null;
}

// ============================================================ INDUSTRI
/** Isian industri bebas → kelompok baku. Diperiksa berurutan; yang pertama cocok dipakai. */
var KELOMPOK_INDUSTRI = [
  ['Dapur MBG (SPPG)', /sppg|makan bergizi|\bmbg\b/],
  ['Konsultan & Laboratorium', /konsultan|laborat|arsitek|teknologi lingkungan/],
  ['Properti & Pusat Belanja', /kawasan industri/],
  ['Perkebunan & Kelapa Sawit', /sawit|kebun|\bcpo\b|\bpks\b/],
  ['Rumah Sakit & Kesehatan', /rumah sakit|\brs(ud|ia)?\b|klinik|kesehatan|apotek|labkesda|farmasi|puskesmas/],
  ['Kimia & Kosmetik', /kimia|chemical(?! textile)|kosm[ae]tik|sabun|perfume|parfum|pupuk|sodium|styrene|mtbe|\bcat\b/],
  ['Tekstil & Garmen', /te[kx]s?til|garmen|resleting|\bkain\b|sepatu/],
  ['Pengelolaan Limbah & Air', /limbah|air bersih|air minum|sumber daya air|\bipal\b|\bwtp\b|\bstp\b/],
  ['Makanan & Minuman', /makanan|minuman|food|f ?& ?b\b|\bsusu\b|\bgula\b|tepung|\bayam\b|bakso|catering/],
  ['Energi & Pembangkit', /pembangkit|tenaga listrik|\bplt|minyak bumi|migas|\bgas\b|\bspb[ue]\b|energi|surya/],
  ['Semen & Bahan Bangunan', /semen|beton|ceramic|keramik|kapur|\bkaca\b/],
  ['Pertambangan & Mineral', /[tn]ambang|galian|andesit|nikel|mineral|batu ?bara|smelter/],
  ['Kertas, Kemasan & Percetakan', /kertas|papp?er|pulp|kemasan|packaging|percetakan|karton|plastik/],
  ['Logam, Otomotif & Elektronik', /baja|steel|logam|otomotif|kendaraan|elektronik|kapal|mesin|material handling|\bban\b/],
  ['Konstruksi & Infrastruktur', /kontrak|konstruksi|kontruksi|infrastruktur|geoteknik|engineering|rekayasa/],
  ['Hotel, Restoran & Wisata', /hotel|restaura|restoran|wisata|rekreasi|rekmasi|olahraga|\bcafe\b/],
  ['Properti & Pusat Belanja', /apart|perumahan|propert|rumah susun|perbelanjaan|\bmall\b|pengembangan|gedung|perkantoran/],
  ['Perdagangan & Logistik', /dagang|perdangan|logistik|gudang|retail|ritel|pelabuhan|distribusi|pengadaan|pemasok|export|import|[ck]argo|transportasi/],
  ['Pendidikan & Pemerintahan', /pendidikan|universitas|sekolah|pelatihan|pemerintah|dinas|kementerian/],
  ['Manufaktur Lainnya', /manufa|pabrik|produksi|produsen|furnitur|maklon|industri|pakan/]
];
function industriBaku_(raw) {
  var s = teks_(raw).toLowerCase(); if (!s || s === '-') return '';
  for (var i = 0; i < KELOMPOK_INDUSTRI.length; i++) if (KELOMPOK_INDUSTRI[i][1].test(s)) return KELOMPOK_INDUSTRI[i][0];
  return 'Lainnya';
}

// ============================================================ PERUSAHAAN → DAERAH & INDUSTRI
function kunciLokasi_(nama, kons) { return (uraiPerusahaan_(nama, kons).company || '').toLowerCase(); }
/** Peta nama PT → { asliKota, d:{prov,kota}, asliInd, ind }. Sumber yang lebih dipercaya diproses lebih dulu. */
function profilPasar_(pakai) {
  var peta = {};
  var isi = function (nama, kons, kota, industri) {
    var k = kunciLokasi_(nama, kons); if (!k || !pakai[k]) return;
    var o = peta[k] = peta[k] || { asliKota: '', d: null, asliInd: '', ind: '' };
    if (teks_(kota) && !(o.d && o.d.kota)) {
      var d = daerahBaku_(kota);
      if (!o.asliKota || (d && (!o.d || (d.kota && d.prov === o.d.prov)))) { o.asliKota = teks_(kota); o.d = d; }   // provinsi saja boleh diperjelas, tidak boleh pindah provinsi
    }
    if (!o.ind) { var g = industriBaku_(industri); if (g) { o.asliInd = teks_(industri); o.ind = g; } }
  };
  DB.all('Customers').forEach(function (c) { if (c.ID) isi(c.Company_Name, c.Nama_Konsultan, c.City, c.Industry); });
  DB.all('Leads').forEach(function (l) { if (l.ID) isi(l.Company_Name, '', l.City, l.Industry); });
  DB.all('Daily_Activities').forEach(function (a) { if (a.Nama_Target) isi(a.Nama_Target, '', a.Kota, ''); });
  return peta;
}
/** Bagi nilai QL ke perusahaan lokasi, rata per baris lokasi. Jumlah bagian selalu tepat sama dengan nilai QL. */
function bagiLokasi_(q, nilai) {
  var pm = uraiPerusahaan_(q.Nama_Perusahaan, q.Nama_Konsultan), sub = [], n = 0, urut = [], bobot = {}, nama = {};
  try { sub = JSON.parse(teks_(q.Sub_Companies_Json) || '[]') || []; } catch (e) { sub = []; }
  if (!Array.isArray(sub)) sub = [];
  sub.forEach(function (s) {
    var c = s && uraiPerusahaan_(s.company, '').company; if (!c) return;
    var k = c.toLowerCase(); if (!bobot[k]) { urut.push(k); bobot[k] = 0; nama[k] = c; }
    bobot[k]++; n++;
  });
  if (!n) return [{ pt: pm.company || '-', nilai: nilai }];
  var sisa = nilai, w = 0;
  return urut.map(function (k, i) {
    w += bobot[k];
    var v = i === urut.length - 1 ? sisa : Math.round(nilai * bobot[k] / n);
    sisa -= v; return { pt: nama[k], nilai: v };
  });
}

/** Baris siap olah di peramban: satu baris = satu QL di satu perusahaan lokasi. Penyaringan & pengelompokan tanpa jaringan. */
aksi('analisis.pasar', { cache: true, roles: PERAN_LAP, fn: function (ctx, p) {
  var u = ctx.user, ck = cakupanLap_(u, p), per = periodeLap_(p), baris = [], pakai = {};
  DB.all('Quotations').forEach(function (q) {
    if (!q.QL_ID) return;
    var stt = teks_(q.Status_QL), kc = teks_(q.Kode_Cabang).toUpperCase() || 'PST';
    if (['Won', 'Terkirim', 'Lost'].indexOf(stt) < 0 || (!ck.global && kc !== ck.kode)) return;
    var tgl = stt === 'Won' ? tglWonQL_(q) : tglObj_(q.Timestamp);
    if (!(per.tipe === 'CUSTOM' ? per.cocokTgl(tgl) : per.cocokBB(bbQL_(q)))) return;
    var kons = uraiPerusahaan_(q.Nama_Perusahaan, q.Nama_Konsultan).konsultan;
    bagiLokasi_(q, omzet_(q)).forEach(function (b) {
      var k = b.pt.toLowerCase(), langsung = !kons || kons.toLowerCase() === k;
      pakai[k] = b.pt;
      baris.push([q.QL_ID, teks_(q.Nomor_QL), stt, isoTgl_(tgl), k, b.nilai, kodeKategori_(q.Kategori_Layanan), langsung ? '' : kons, teks_(q.Sales_Name), teks_(q.Alasan_Lost)]);
    });
  });
  var pt = {}, profil = profilPasar_(pakai);
  Object.keys(pakai).forEach(function (k) {
    var o = profil[k] || {}, d = o.d || {};
    pt[k] = { n: pakai[k], prov: d.prov || '', kota: d.kota || '', kotaAsli: o.asliKota || '', ind: o.ind || '', indAsli: o.asliInd || '' };
  });
  return { label: per.label, periode: per.tipe, bb: per.bb || '', cabang: ck.global ? 'ALL' : ck.kode, bolehCabang: punyaPeran_(u, PERAN_LAP_GLOBAL), kategori: KATEGORI, pt: pt, baris: baris };
} });
