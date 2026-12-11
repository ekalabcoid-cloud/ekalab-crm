# Ekalab CRM v4

CRM PT Eka Akurasi Envitama: frontend statis (GitHub Pages) + Google Apps Script sebagai REST API JSON, database Google Sheets.

| Folder | Isi |
|---|---|
| `frontend/` | Aplikasi web (HTML/CSS/JS murni, tanpa CDN). Satu-satunya pengaturan: `frontend/js/config.js` → `GAS_API_URL`. |
| `backend/` | Kode Apps Script (`*.gs` + `appsscript.json`). Rahasia hanya di Script Properties. |
| `tools/sim/` | Simulator GAS di Node untuk uji backend & uji browser dengan latensi buatan. |

## Tahapan
1. **Fase 1** (sekarang): login, Home (alarm terpadu), Aktivitas Harian, My Leads, Penawaran (QL), Customers, migrasi data.
2. **Fase 2**: Tracking & Planner (5 tahap Lab).
3. **Fase 3**: Executive, Analytics, Leaderboard, Evaluasi AI, Ownership, Superadmin.
4. **Fase 4**: Penawaran & RAB digabung sebagai modul (satu login).

## Uji lokal
```bash
node tools/sim/uji-backend.js                 # uji backend (butuh ekspor data di /tmp/simdata/lama.json)
LATENSI=1000 node tools/sim/server-uji.js     # app + backend simulasi di http://localhost:8099
node tools/sim/uji-browser.js                 # ukur kecepatan per langkah
```
Data asli, ekspor Excel, dan password tidak pernah disimpan di repo ini (lihat `.gitignore`).
