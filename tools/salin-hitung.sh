#!/bin/sh
# Salin mesin hitung penawaran (fungsi murni) dari backend ke frontend agar keduanya identik.
cd "$(dirname "$0")/.." && cp backend/22_HitungRab.gs frontend/js/hitung-rab.js && echo "frontend/js/hitung-rab.js diperbarui"
