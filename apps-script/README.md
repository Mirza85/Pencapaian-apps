# Hybrid Apps Script Backend (`Code.gs`)

File [`Code.gs`](./Code.gs) menghubungkan dashboard React (Cloudflare) secara 2-arah dengan **Google Spreadsheet Data Zymuno Apps V2** dan **Google Drive**.

## Cara Pasang & Deploy

1. Buka Google Spreadsheet **Data Zymuno Apps V2** → menu **Extensions > Apps Script**.
2. Hapus isi `Code.gs` lama dan tempel seluruh isi [`apps-script/Code.gs`](./Code.gs).
3. *(Opsional)* Di bagian `CONFIG`:
   - `DRIVE_FOLDER_ID`: isi ID folder Google Drive tujuan jika ingin menyimpan ke folder tertentu (jika dikosongkan, script otomatis membuat folder `Zymuno - Upload Tinjauan Produk` beserta subfolder per bulan `YYYY-MM`).
   - `API_KEY`: isi token rahasia jika ingin membatasi akses endpoint JSON API.
4. Klik **Deploy > New deployment**:
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone** (atau sesuai akun internal, selama browser bisa memanggil endpoint)
5. Salin **Web app URL** (`https://script.google.com/macros/s/.../exec`), lalu buka Dashboard → klik **Database** di kanan atas → tempel URL tersebut pada bagian **Hybrid API Google Apps Script** dan klik **Simpan & Uji Koneksi**.

## Fitur Hybrid yang Aktif

- Upload file **Tinjauan Produk** (`.xlsx`/`.csv`) di web → file mentah otomatis terarsip di **Google Drive** & baris datanya otomatis ditulis/diperbarui di tab sheet baru bernama **`Tinjauan Produk`** (deduplikasi per `Toko + Tanggal`).
- Catatan & status **Evaluasi** di web langsung tersimpan 2-arah ke tab sheet **`Evaluasi`**.
- Endpoint `doGet(?mode=json&action=all|evaluasi|tinjauan|ping)` juga siap membaca sheet yang tetap diset Private.
