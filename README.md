# Pencapaian Zymuno — Analytics & Performance Command Center

Dashboard analitik performa penjualan & efisiensi pemasaran **Zymuno** lintas entitas **Marketplace (Shopee & Lazada)**, **Akuisisi**, dan **CRM**.

- **Live Hosting (Cloudflare Workers)**: https://pencapaian-zymuno.mirzaaliarsyad85.workers.dev
- **Database Utama**: Terhubung langsung ke Google Spreadsheet *Data Zymuno Apps V2* (auto-sync saat membuka web + sync manual 1-klik).

## Fitur Utama (7 Menu)

1. **Overview**: Omzet Bersih & Omzet Kotor gabungan seluruh entitas, filter bulan dengan indikator MoM (termasuk mode MTD Apple-to-Apple), kartu komparasi multi-bulan, grafik kontribusi harian per kanal, dan proyeksi real-time untuk bulan berjalan.
2. **Marketplace**: Filter Semua MP, Shopee, Lazada, maupun masing-masing dari 5 toko (`Zymuno.id`, `Zymuno Fit`, `Zymuno Nusantara`, `Zymuno Mall`, `Distributor resmi zymuno`), leaderboard toko Mall vs Non-Mall, matriks efisiensi tipe iklan (`GMV Max ROAS`, `Otomatis`, `Affiliate`, `Keyword`, dll.), radar retur/refund, dan ekspor CSV.
3. **Data Varian**: Breakdown Biaya, Omzet, CAC, ROAS, dan tren bulanan per varian (`Zymuno Essential`, `Zymuno For Men`, `Zymuno For Femme`) dengan filter entitas & toko.
4. **Akuisisi**: Analisis Biaya Iklan PPN 11% + Subsidi Ongkir, Omzet Kotor vs Est. Omzet Real, funnel `Lead CS → Closing → Botol`, `Up Sell`, dan tingkat retur.
5. **CRM**: Analisis `REPORT CRM` (Closing, Botol, Omzet CRM, Biaya Marketing, `%Kontribusi`, dan blended `%CAC Acq + CRM`).
6. **Estimasi**: Laju rata-rata harian (`Rata-rata harian`), proyeksi akhir bulan & H+1 tiap entitas, serta simulator target omzet dan batas CAC%.
7. **Evaluasi**: Komparator dua rentang periode (basis Bersih/Kotor, kanal/toko) lengkap dengan form catatan evaluasi, penyimpanan Snapshot JSON kompatibel spreadsheet, dan ekspor CSV.
8. **Database Spreadsheet Sync**: Unggah langsung file `.xlsx` workbook Zymuno untuk memperbarui seluruh dataset di aplikasi.

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Build produksi:

```bash
npm run build
```
