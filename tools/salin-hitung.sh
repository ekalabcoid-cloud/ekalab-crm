#!/bin/sh
# Salin fungsi murni (mesin hitung, perakit dokumen penawaran, aturan termin) dari backend ke frontend agar keduanya identik.
cd "$(dirname "$0")/.." && cp backend/22_HitungRab.gs frontend/js/hitung-rab.js && cp backend/24_DokPenawaran.gs frontend/js/dok-penawaran.js && cp backend/30_Termin.gs frontend/js/termin.js && echo "frontend/js/hitung-rab.js, dok-penawaran.js, dan termin.js diperbarui"
