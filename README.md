# Pencapaian Zymuno

Progressive Web App (PWA) dashboard pencapaian **Zymuno** (Overview, Marketplace, Iklan, **Tinjauan Produk**, Data Varian, Akuisisi, CRM, Estimasi, dan Evaluasi) dengan backend **Google Apps Script + Google Sheets + Google Drive** (`backend/Code.gs`) dan frontend statis di **Cloudflare** (`frontend/`).

## Struktur Proyek

```text
pencapaian-zymuno/
├── backend/
│   └── Code.gs              # REST API Google Apps Script (doGet & doPost, JSON API, DriveApp, Tinjauan Produk, Evaluasi)
├── frontend/
│   ├── index.html           # UI utama persis referensi index.html + menu Tinjauan Produk & Tema Terang/Gelap
│   ├── app-hybrid.js        # Konfigurasi API (DEFAULT_GAS_URL), cache instan localStorage, & upload file
│   ├── xlsx-parsers.js      # Parser Excel/CSV Tinjauan Produk & fallback Sheet Publik
│   ├── vendor/
│   │   └── xlsx.full.min.js # SheetJS lokal untuk parse .xlsx/.csv langsung di browser
│   ├── manifest.json        # Konfigurasi PWA (install ke Home Screen / Desktop)
│   ├── sw.js                # Service Worker untuk caching & muat instan
│   └── icons/
│       └── icon.svg
└── README.md
```

---

## 1. Langkah Deploy Backend (`backend/Code.gs`)

1. Buka Google Spreadsheet **Data Zymuno Apps V2** → menu **Extensions** → **Apps Script**.
2. Hapus isi `Code.gs` lama, lalu salin-tempel seluruh isi [`backend/Code.gs`](backend/Code.gs).
3. Di editor Apps Script, pilih fungsi **`authorizePermissions`** di dropdown atas lalu klik **Run** → *Review permissions* → *Allow* (untuk menyetujui akses `SpreadsheetApp` & `DriveApp`).
4. *(Opsional)* Atur `API_SECRET_KEY` di **Project Settings → Script Properties**, atau atur `DRIVE_FOLDER_ID` di objek `CONFIG`.
5. Klik **Deploy** → **Manage deployments** (atau **New deployment**):
   * Select type: **Web app**
   * Version: **New version**
   * Execute as: **Me**
   * Who has access: **Anyone** *(wajib agar request dari web Cloudflare tidak di-redirect ke halaman login Google)*
6. Salin URL Web App (`/exec`). Jika URL Web App berubah, perbarui `DEFAULT_GAS_URL` di `frontend/app-hybrid.js` atau melalui menu **API** di pojok kiri bawah dashboard.

---

## 2. Hosting Frontend (`frontend/`) di Cloudflare

1. Folder `frontend/` berisi aplikasi statis murni tanpa proses build (`npm run build` tidak diperlukan).
2. Jika menggunakan **Cloudflare Pages**, hubungkan repositori GitHub dengan:
   * **Build command:** *(kosongkan)*
   * **Build output directory:** `frontend`
3. Atau deploy langsung aset statis `frontend/` ke **Cloudflare Workers Static Assets** (`pencapaian-zymuno.mirzaaliarsyad85.workers.dev`).
