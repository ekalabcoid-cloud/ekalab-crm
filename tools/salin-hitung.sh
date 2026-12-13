#!/bin/sh
# Salin fungsi murni (mesin hitung + perakit dokumen penawaran) dari backend ke frontend agar keduanya identik.
cd "$(dirname "$0")/.." && cp backend/22_HitungRab.gs frontend/js/hitung-rab.js && cp backend/24_DokPenawaran.gs frontend/js/dok-penawaran.js && echo "frontend/js/hitung-rab.js dan dok-penawaran.js diperbarui"
