# Roadmap Ekalab CRM v4 (disepakati 12 Des 2026)

Catatan ini menjadi acuan setiap sesi kerja berikutnya. Baca sebelum mengerjakan Fase 4 dan seterusnya.

## Fase 4 — Penawaran & RAB (menggantikan menu QL)
- Satu alur: RAB → Penawaran (nomor QL otomatis) → kirim/follow-up → Won → otomatis masuk Tracking.
- Menu "Penawaran (QL)" dihapus. Daftar QL lama dipindah menjadi tab "Daftar Penawaran" di menu Penawaran & RAB, dan data lama tetap ada.
- **Katalog layanan**: kategori → item uji → parameter → harga dasar. Dipakai RAB supaya harga konsisten. Hanya admin yang mengelolanya.
- **Status Lead ikut otomatis** (keluhan user: saat membuat penawaran sering lupa memperbarui Lead):
  - QL dibuat → Lead menjadi "Negotiation" (atau "Proposal")
  - QL dikirim → Last_FollowUp diperbarui
  - Won → Lead menjadi Won + Customer dibuat/diperbarui
  - Lost → catatan di Lead
  - Sales tidak perlu mengubah status Lead secara manual.
- Rancangan lengkap: Claude Doc "Rancangan Fase 4: Penawaran & RAB" (https://claude.ai/artifact/TeDvYGwe8VKZBNW5paRnrY).
- Penawaran manual (unggah PDF tanpa RAB) TETAP ada. ADMIN_INPUT boleh membuat penawaran manual dan input pekerjaan lampau, tanpa melihat HPP.
- Konsultan + banyak cerobong (contoh PO PT SAI):
  - Kepada = konsultan; daftar end-user + kode cerobong; qty stack otomatis
  - item operasional bisa "Ditanggung Pelanggan"
  - termin dan back-to-back
  - tanpa akhiran nomor QL: nomor otomatis sudah cukup karena perusahaan tercatat di data penawaran (keputusan 13 Des)
  - saat Deal, tiap end-user tercatat sebagai Customer via konsultan
- [Diubah 14 Des, f4g] Bila HPP item ada, approval HANYA dari margin < 40% (dan batas bawah); aturan potongan dari harga standar hanya untuk item tanpa HPP.
- [Diubah 17 Des] Tier VIP/Regular customer: nilai QL yang lewat konsultan dihitung untuk KONSULTAN saja. Kartu end-user tetap menampilkan total nilainya, tetapi tier end-user hanya dari pembelian langsung + jumlah uji + lama langganan (alasan diberi "· proyek via konsultan").
- [Diubah 17 Des] Syarat VIP: akumulasi DPP Won LANGSUNG >= Rp 100 Jt (VIP_NOMINAL), ATAU sudah >= 12 bulan jadi customer (VIP_MIN_BULAN, sejak Won pertama) dengan uji berulang (>= 2 QL Won langsung atau >= 2 layanan). Tier dihitung di app baru saja, CRM lama tidak perlu diubah. Jalur lama (7x uji & 35 Jt, proyek 300 Jt) dihapus.
- Approval dipicu oleh dua hal: margin < 40% (bila HPP ada) ATAU harga di bawah harga standar (potongan ≤ 10% dari harga standar → SPV/Manajer Sales; > 10% → Direktur; angka bisa diubah di Pengaturan). Potongan setelah terkirim = revisi + approval.
- MANAGER_TEKNIS: mengisi HPP + data teknis master (metode, pelaksana, lab subkon); TIDAK melihat/mengisi harga jual, harga standar, nilai penawaran, margin.
- Tender: jenis penawaran "Tender" (nomor, batas waktu → agenda, hasil) + ekspor Excel. Tidak ada generator format panitia.
- Sumber: repo ekalab-rab, PRD Penawaran RAB v2.0, DB xlsx RAB (uploads di thread).
- Progres: 4a selesai (v4.0.0-f4b, 13 Des): editor RAB, menu digabung, pratinjau dokumen di peramban (surat, lingkup teknis, RAB internal), kirim = PDF otomatis + DPP dari RAB. 4b (rencana awal): pengajuan & keputusan approval (blokir kirim bila belum disetujui), Isi HPP untuk MANAGER_TEKNIS, kelola master, agenda tender + ekspor Excel, laporan margin.
- Progres 4b (14 Des): f4d batas bawah tegas + approval (blokir kirim), f4e layar Biaya & Harga per peran, f4f Master Data lengkap (grid, impor/ekspor Excel, kenaikan massal, parameter regulasi, verifikasi usulan), Laporan Margin RAB, usulkan/tambah parameter dari editor. Sisa 4b: agenda tender + ekspor Excel, realisasi, kolom Siklus. Catatan: jangan jalankan ulang migrasiRabSalin setelah master diedit di v4 (baris yang dihapus/diurutkan ulang bisa kembali).

## Fase 5 — Data perusahaan terintegrasi
- Satu master perusahaan dengan ID tetap. Status: Prospek → Customer. Leads, Customers, QL, Layanan, dan Job ditautkan lewat ID, bukan nama.
- Superadmin punya alat untuk menggabungkan data ganda.
- Halaman 360 per perusahaan dalam satu linimasa: kontak PIC, konsultan, follow-up, penawaran, layanan aktif, job, status bayar.
- Master konsultan: kontak, daftar klien yang dibawa, omzet.
- [22 Des, f4o] Langkah awal tanpa mengubah arsitektur (master ber-ID belum dikerjakan):
  - Lead dan Customer sama-sama menyimpan alamat lokasi, alamat penagihan, NPWP, dan kontak tak terbatas dengan jabatan. Data Lead mengisi yang kosong di kartu Customer bernama sama saat Won.
  - FINANCE mendapat menu Customers, hanya untuk melengkapi data perusahaan (bukan nama, tipe, konsultan, PIC, layanan).
  - Form mengirim isi awalnya (`awal`); server hanya menulis isian yang diubah, jadi marketing dan finance tidak saling menimpa.
  - Kolom `Diisi_Di_V4` mencatat isian perusahaan yang diubah di v4. Sinkron CRM lama melewati kolom itu; kolom lain tetap mengikuti CRM lama.

## Fase 6 — Layanan berkala & agenda
- Kontrak berkala: siklus dan tanggal jatuh tempo berikutnya dihitung otomatis dari katalog layanan.
- Pengingat perpanjangan H-60 otomatis membuat tugas atau draf penawaran untuk sales pemilik customer.
- Agenda harian di Home:
  - follow-up yang lewat jadwal
  - penawaran tanpa balasan lebih dari 7 hari
  - layanan yang hampir jatuh tempo

## Keputusan yang sudah diambil
- [27 Des, f5a] Rekening kantor bisa dipilih per penawaran. Daftarnya di Superadmin (`REKENING_TEXT` = utama, `REKENING_LAIN_TEXT` = lainnya, dipisah baris kosong). Pilihan disimpan di `Variabel_Json.rekening`; server menolak rekening di luar daftar.
- [27 Des, f5b] Biaya operasional per provinsi. Dua tab Master Data baru: Tarif Operasional (`M_Tarif_Daerah`) dan Aturan Operasional (`M_Aturan_Ops`), dibuat otomatis saat pertama disimpan. Tombol "Hitung biaya operasional" di editor mengisi item tim lapangan, tiket pesawat, dan mob-demob. Isiannya disimpan di `Parameter_Json.ops`, HPP selalu dihitung server (`hitungOps_`). Sales hanya menerima nama provinsi. Angka tarif tidak disimpan di repo.
- [27 Des, f5c] Mob-demob memakai tarif kargo per kota tujuan (tab Master Data Tarif Kargo, `M_Tarif_Kargo`): darat/laut atau udara, berat minimal ekspedisi, lama kirim. Tambahan opsional: pickup, packing, asuransi (`ASURANSI` di Aturan Operasional).
- [27 Des, f4z] Lab subkon: banyak kontak dan banyak rekening per lab (kolom baru `M_Lab_Subkon.Kontak_Json` dan `Rekening_Json`, dibuat otomatis saat simpan pertama). Kolom Lab Subkon di parameter menjadi dropdown dari tab itu; ganti nama lab ikut mengganti parameternya. Yang bisa mengubah: Superadmin, Admin, Direktur, Manajer Teknis.
- [27 Des, f4y] Termin yang langsung ditandai Lunas tidak lagi diberi tanggal tagih otomatis (Finance mengisi tanggal invoice). Nama file per termin menyebut terminnya: `[05_INVOICE] Rev.1 DP - nama.pdf`.
- [27 Des, backend saja] Folder tahun: `cekFolderTahun()` dan `siapkanFolderTahun()` (06_Migrasi.gs) menyiapkan folder tahun buku berjalan untuk PT aktif di kedua arsip.
  - Folder QL mengikuti tahun di nomor QL, folder pekerjaan mengikuti tahun Won. QL 24-31 Desember 2026 bernomor `.XII.2026`, jadi berkasnya tetap di folder 2026 walau masuk buku 2027.
  - CRM lama memakai tahun saat unggah, sehingga mulai Januari berkas pekerjaan 2026 bisa pecah ke folder 2027. Perbaikannya satu baris di `getOrCreateJobTrackingFolder` (langkah 9 panduan).
- [27 Des, f4x] Executive Summary, Evaluasi Sales & AI, dan Laporan Margin RAB hanya untuk Kepala Cabang dan Manajer ke atas; SPV tidak lagi. Finance tetap melihat Executive dan Margin, Admin Support tetap melihat Executive.
- [27 Des, f4w] Di Tracking, peran SALES murni hanya melihat pekerjaannya sendiri (`salesSaja_`). SPV, Kepala Cabang, Manajer, dan tim operasional tetap melihat semua. Logo EAE di login dan sidebar (`frontend/img`).
- [27 Des, f4v] Tiap termin punya tanggal bayar (`tb`) dan bukti pembayaran (`ub`, riwayat `rb`), diunggah Finance saat status Lunas. Daftar Tracking menampilkan status tagihan tiap termin untuk peran yang boleh melihat harga.
- [27 Des, f4u] Tiap termin punya info ekspedisi (`ek`) dan bukti ekspedisi (`ru`, riwayat `rr`) sendiri di `Termin_Json.bayar`, dengan izin 1x terpisah dari invoice (`JOB_RESI#T1`). Kolom `Link_Bukti_Ekspedisi` dan `Info_Ekspedisi` lama tetap dipakai untuk LHU / dokumen lain.
- [27 Des, f4t, backend saja] Folder tahun arsip QL hanya angka. Nomor revisi (`...2026-R1`) dan jadwal kontrak (`-T2`) sebelumnya membuat folder `2026-R1`. `rapikanFolderTahun()` memindahkan isinya ke `2026`. CRM lama punya kode yang sama (uploadQLFile dan unggah dokumen Won), perlu diganti juga selama masih dipakai.
- [23 Des, f4s] Ganti tahun buku:
  - Tutup buku Desember 2026 = 23 Desember (`YEAR_END_CUTOFF_JSON`). Mulai 24 Desember masuk buku Januari 2027. Diatur di CRM lama selama masa uji, karena Pengaturan disalin dari sana.
  - Nomor mengikuti tanggal kalender: QL 24–31 Desember tetap `.XII.2026`, QL Januari mulai `0001.I.2027`. Nomor WO mulai lagi dari 001 tiap Januari.
  - Bulan buku di layar dan tahun buku bawaan laporan memakai tanggal tutup buku yang sama dengan backend.
- [23 Des, f4r] Revisi berkas, folder Drive, dan ukuran PDF:
  - Berkas pekerjaan yang diganti tidak dibuang. Versi lama tersimpan di Drive (nama berkas diberi `Rev.1`, `Rev.2`) dan tercatat di kolom baru `Job_Tracking.Riwayat_Berkas_Json`; untuk invoice, di baris terminnya. Isinya: revisi ke berapa, waktu, oleh siapa, alasan.
  - Setiap revisi, termasuk LHUS dan draft LHU, tetap perlu izin SPV/Manajer (1x per penggantian) dan alasan. Versi sebelumnya tetap bisa dibuka siapa pun yang boleh melihat berkas itu.
  - Folder Drive v4 bisa disatukan dengan CRM lama lewat `cekFolderLama()` lalu `gabungFolderLama()` (06_Migrasi.gs). Susunannya sama: {PT}/{Tahun}/{pekerjaan}. Pekerjaan yang melewati tahun baru tetap memakai folder yang sudah ada.
  - PDF dikecilkan di browser sebelum diunggah dengan qpdf (lossless). PDF bertanda tangan digital atau berpassword tidak disentuh. Batas 20 MB dihitung setelah dikecilkan.
- [23 Des, f4q] Termin luwes dari penawaran sampai invoice, arsitektur tetap:
  - Satu daftar termin per QL di kolom baru `Quotations.Termin_Json` (rencana, penagihan, riwayat). Kolom lama (skema, status bayar, nomor/file invoice, jatuh tempo) tetap diisi sebagai ringkasan. QL tanpa kolom ini dibaca dari data lama.
  - Baris: persen, rupiah, atau sisanya; waktu tagih; tempo. 8 pilihan lama menjadi isi cepat. Marketing dan Finance mengubah daftar yang sama; setelah Won wajib beralasan; baris yang sudah ditagih/lunas terkunci; nominalnya dibekukan saat ditagih.
  - Antrean Finance: DP sejak Won, termin "sebelum LHU" sejak sampel diregistrasi, sisanya setelah LHU final. Reporting diperingatkan (tidak diblokir) bila termin sebelum LHU belum lunas.
  - Sinkron CRM lama tidak menimpa skema QL yang terminnya sudah disimpan di v4, dan tidak menimpa penagihan pekerjaan yang sudah diisi Finance di v4.
  - Sampling boleh mengunggah BA dari tahap 1. Lab/Analis tidak menerima BA, FPPS, QL tanpa nominal, folder. Peran tanpa akses harga tidak menerima nominal, PO, SPK, invoice.
- [22 Des, f4n] Pencarian Customers mencakup semua nama di penawaran (induk, konsultan, end-user) dan layanan. Nama yang belum punya kartu tampil di tabel terpisah, tidak menambah hitungan customer/tier. Lingkupnya sama dengan daftar penawaran per peran; FINANCE & ADMIN_SUPPORT hanya melihat nama dari QL Won.
- [17 Des, f4i] Port v3.8.0 CRM lama: Tahap 5 Finance untuk QL multi-perusahaan/multi-cerobong cukup diisi 1x. Centang "terapkan ke semua pekerjaan dalam QL" menyalin status bayar, nomor invoice, termin, jatuh tempo, catatan & file invoice ke semua job ber-QL sama; Tahap 1–4 tetap per site. Default dicentang bila PT/cerobong berbeda; batch kontrak berkala (PT & cerobong sama) default tidak dicentang.
- Nama pemilik data milik sales lain hanya terlihat oleh manajemen (SUPERADMIN, ADMIN, DIREKTUR, MANAGER_SALES, ADMIN_SUPPORT). Sales melihat "sales lain".
- Selama masa uji, tim tetap input di CRM lama. Sinkron delta berjalan satu arah (lama → baru) sampai cutover.
- Saat cutover:
  - FOLDER_QL_ID dan FOLDER_OPS_ID diarahkan ke folder produksi (jalankan `gabungFolderLama()`)
  - kunci AI diisi ulang lewat Superadmin
- [22 Des, f4m] Menu Capaian Sales: omzet PO Won (DPP) per bulan buku. Sales melihat dirinya, SPV/Kepala Cabang melihat cabangnya, Manajer Sales ke atas melihat semua. Target opsional, diisi Manajer Sales ke atas, disimpan di Pengaturan (`TARGET_SALES_<tahun>`); tanpa target, batang membandingkan omzet antar sales.
- [27 Des, f5d] Surat penawaran ditulis langsung sebagai PDF (`31_PdfSurat.gs`, sama di server dan browser) mengikuti format Word 2026: kop surat di setiap halaman, tabel harga setelah pembuka, ketentuan, tanda tangan. Kop dan tanda tangan diunggah Superadmin (`KOP_FILE_ID`, `TTD_FILE_ID`, folder Drive privat); tanda tangan hanya tercetak setelah penawaran dikirim dan harganya tidak menunggu approval. Nomor urut QL kembali ke 0001 hanya saat ganti tahun. `REKENING_TEXT` berisi beberapa bank dipecah menjadi pilihan.
- [28 Des, f5e] Form penawaran mengisi nama kontak dan alamat dari Lead/Customer (hanya data milik sendiri atau peran manajemen; isian manual tidak ditimpa). Setelah Kirim, PDF bertanda tangan bisa langsung dibuka.
- [28 Des, f5f] Form penawaran: semua kontak perusahaan bisa dipilih (boleh beberapa), daftar konsultan tampil saat isian diklik, dan konsultan terakhir klien ditawarkan. Peran konsultan `PERANTARA` (Variabel_Json) tidak tercetak di surat; fee-nya diisi sales dan mengurangi margin sebagai baris RAB.
- [28 Des, f5g] Konsultan pembeli: surat penawaran ditujukan ke konsultan (nama, kontak, alamat), dan perusahaan klien disebut sebagai tempat pekerjaan di kalimat pembuka. Baris "u.p. konsultan" dihapus.
- [28 Des, f5h] Fee juga bisa diisi untuk konsultan pembeli (manual, mulai dari 0, mengurangi margin, tidak tercetak di surat). Penawaran lama tanpa peran tidak berubah.
- [29 Des, f5i] Jenjang approval harga: margin >= 40% tanpa approval, 35 sampai < 40% SPV, 31 sampai < 35% Manajer Sales, < 31% Direktur (MARGIN_MIN, MARGIN_TIER2, MARGIN_DIREKTUR). Harga item di bawah batas bawah memakai jenjang yang sama. Tingkat Manajer Sales disimpan sebagai 1.5 agar data lama (2 = Direktur) tetap benar. Potongan item tanpa HPP tidak berubah. Penawaran buatan SPV atau pimpinan paling rendah disetujui Manajer Sales, bukan sesama SPV.
- [29 Des, f5j] Pekerjaan banyak lokasi: (1) termin setelah LHU baru "Siap ditagih" bila LHU final semua lokasi yang ditagih bersama sudah terbit; pekerjaan dengan penagihan terpisah dan batch tetap memakai LHU-nya sendiri. (2) Menambah lokasi setelah Deal mencocokkan nama & cerobong, bukan nomor baris, jadi boleh disisipkan di mana pun; pesan simpan menyebut lokasi yang tidak lagi cocok dengan Tracking. (3) Singkatan yang diketik huruf besar dipertahankan (GCNS, ITSS). Nama yang sudah tersimpan tidak diubah.
- [2 Jan, f5s] Pertek per customer: disimpan sebagai regulasi yang punya `Perusahaan` (`M_Regulasi`, kolom tambahan `KOLOM_PERTEK`), diisi dari form penawaran (`frontend/js/pertek.js`, `pen.pertekSimpan`), diperiksa Manajer Teknis di Master Data (`master.pertekPutus`). Hanya muncul di penawaran perusahaan itu; sales lain tidak menerimanya. Belum diperiksa tidak menahan pengiriman.
- [2 Jan, f5s] Laporan Parameter & Komoditas (`lap.parameter`, `frontend/js/hal-parameter.js`): komoditas = matriks. Satuannya titik uji. PO yang tidak dibuat lewat RAB tidak punya rincian parameter; cakupannya ditulis di layar. Manajer Teknis melihat tanpa nilai rupiah.
- [2 Jan, f5r] Nomor HP sales dan periode sampling wajib terisi sebelum mengajukan approval atau mengirim penawaran, untuk semua peran (`cekIsianSurat_`); draft boleh kosong. `resetAksesDarurat()` diperbaiki: dulu membuat password yang tidak pernah dibaca saat login, sekarang membuat password baru untuk akun Superadmin.
- [1 Jan, f5q] Hasil audit sebelum launching:
  - Tanya AI: panel samping di 7 menu laporan (`ai.tanya`, `frontend/js/tanya-ai.js`). Server menghitung ulang laporan sesuai hak penanya dan hanya mengirim angka ringkasan; nama customer tidak pernah ikut, nama sales disamarkan. Kolom yang boleh keluar ditulis satu per satu di `RINGKAS_AI`. Evaluasi AI lama (`eval.ai`) masih mengirim nama.
  - Superadmin, tab Kapasitas: Drive akun pemasang dan isi database Sheets (`admin.kapasitas`).
  - Home memberi tahu harga khusus dan alih data yang menunggu keputusan. Handover ikut memindahkan Jadwal Kontrak dan rincian RAB. SPV/Kepala Cabang tidak bisa memutuskan pengajuannya sendiri atau mengubah penawaran cabang lain.
- [1 Jan, f5p] Sebelum mengajukan approval atau mengirim, sales wajib mengisi biaya tambahan RAB atau mencentang "Tidak ada biaya tambahan" (`Variabel_Json.tanpa_biaya` = nama dan tanggal). Revisi harus dinyatakan ulang. Tampilan di-merge lebih dulu, baru backend diganti.
- [1 Jan, f5o] Sales bisa mengisi biaya tambahan RAB (sewa genset, BBM genset, dan lain-lain) yang tidak tercetak di penawaran. Sales hanya melihat barisnya sendiri; baris dari pimpinan tetap tersembunyi. Biaya ini ikut menentukan approval.
- [30 Des, f5n] RAB internal: frekuensi item operasional masuk ke kolom kali/hari, bukan ke jumlah orang (1 Orang × 12 Kali). Total tidak berubah. PPh di RAB menjadi pilihan: dengan atau tanpa PPh.
- [30 Des, f5m] Regulasi di item penawaran dicari dengan mengetik (nama, judul, wilayah). Master Data punya tombol hapus regulasi; yang sudah dipakai di penawaran hanya bisa dinonaktifkan. Regulasi impor yang dihapus bisa kembali bila `migrasiRabSalin()` dijalankan lagi.
- [30 Des, f5l] "Tandai pendukung emisi" bisa dicentang per regulasi dan per parameter.
- [29 Des, f5k] Emisi cerobong: `M_Regulasi_Parameter.Wajib` punya nilai ketiga `Pendukung` (harga dan HPP 0, tidak ditulis di surat, tetap ada di lingkup teknis). Tombol "Tandai pendukung emisi" di Master Data, tab Regulasi, menandai semua yang tidak punya baku mutu; emisi kendaraan tidak ikut. Harga partikulat diisi satu kali untuk semua regulasi: tanpa isokinetik, dan isokinetik (harga gabungan). Di item, sales memilih Isokinetik atau Tanpa isokinetik tanpa alasan dan tanpa approval khusus (keputusan user: standar tidaknya cerobong baru diketahui di lokasi). Sales tidak lagi menerima margin; harga rekomendasi menjadi batas bawah sales, dibandingkan setelah diskon, di bawahnya minimal SPV. Bila nanti Tracking membawa daftar parameter, tanda pendukung (`dukung` di Parameter_Json) ikut dibawa.
- [2 Jan, f5t] Parameter & baku mutu di Tracking (`tracking.lingkup`, `Lingkup` di `hal-tracking.js`): tampil di semua tahap, tanpa harga. Baku mutu pertek dibaca dari master (pembetulan setelah penawaran ikut terbaca, nilai lama ditulis); regulasi umum memakai nilai saat penawaran dibuat. Pertek perusahaan lain dalam satu QL tidak ikut. Lab/Analis tidak menerima nama customer, nomor, atau dokumennya. Isi pertek sudah disetujui regulator, jadi tugas Manajer Teknis hanya mencocokkan salinan dengan dokumen.
- [2 Jan, f5t] `pages.yml`: nama artefak per percobaan, karena Re-run dengan nama sama selalu gagal ("Multiple artifacts named github-pages").
