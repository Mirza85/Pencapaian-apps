import React, { useMemo, useRef, useState } from 'react';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  Upload,
  FileSpreadsheet,
  Eye,
  ShoppingCart,
  Search,
  Heart,
  PackageCheck,
  CalendarRange,
  Download,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  HardDrive,
  Store,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  TinjauanFilterType,
  TinjauanProdukRecord,
  TinjauanUploadLog,
  ZymunoDataset,
} from '../types/zymuno';
import {
  calcDelta,
  formatCompactIDR,
  formatIDR,
  formatMonthLabel,
  formatNumber,
  formatPct,
  getPrevMonth,
} from '../utils/formatters';
import {
  getTinjauanProdukAnalytics,
  type MpFilterScope,
} from '../utils/analytics';
import {
  fileToBase64,
  parseTinjauanProdukUploadFile,
} from '../utils/tinjauanImporter';
import { uploadTinjauanProdukAppsScript } from '../utils/appsScriptClient';
import { exportRowsToCsv } from '../utils/xlsxImporter';
import {
  ChartTooltipCard,
  DeltaBadge,
  InfoBanner,
  KpiCard,
  SectionHeader,
} from '../components/CommonUI';

interface TinjauanProdukViewProps {
  dataset: ZymunoDataset;
  month: string;
  onSelectMonth: (m: string) => void;
  records: TinjauanProdukRecord[];
  uploadLogs: TinjauanUploadLog[];
  appsScriptUrl: string;
  appsScriptApiKey: string;
  onSaveRecords: (
    incoming: TinjauanProdukRecord[],
    logEntry: TinjauanUploadLog
  ) => void;
  onOpenDatabaseModal: () => void;
}

export const TinjauanProdukView: React.FC<TinjauanProdukViewProps> = ({
  dataset,
  month,
  onSelectMonth,
  records,
  uploadLogs,
  appsScriptUrl,
  appsScriptApiKey,
  onSaveRecords,
  onOpenDatabaseModal,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [scope, setScope] = useState<MpFilterScope>('semua');
  const [filterType, setFilterType] = useState<TinjauanFilterType>('trafik');
  const [sameDateMtd, setSameDateMtd] = useState<boolean>(true);
  const [uploadStoreId, setUploadStoreId] = useState<string>(
    dataset.stores[0]?.id || 'zymunoid'
  );
  const [uploadPanelOpen, setUploadPanelOpen] = useState<boolean>(
    records.length === 0
  );
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadStatus, setUploadStatus] = useState<{
    type: 'ok' | 'warn' | 'err';
    text: string;
    driveUrl?: string;
    detectedMonths?: string[];
  } | null>(null);

  const current = useMemo(
    () => getTinjauanProdukAnalytics(records, dataset.stores, month, scope),
    [records, dataset.stores, month, scope]
  );

  const availableMonths = useMemo(() => {
    const s = new Set(records.map((r) => r.month));
    return Array.from(s).sort().reverse();
  }, [records]);

  const isPartialCurrentMonth =
    current.activeDays > 0 && current.activeDays < current.daysInMonth;

  const prevMonthKey = getPrevMonth(month);
  const capDays =
    isPartialCurrentMonth && sameDateMtd ? current.activeDays : undefined;

  const previous = useMemo(
    () =>
      prevMonthKey
        ? getTinjauanProdukAnalytics(
            records,
            dataset.stores,
            prevMonthKey,
            scope,
            capDays
          )
        : null,
    [records, dataset.stores, prevMonthKey, scope, capDays]
  );

  const hasPrev = Boolean(previous && previous.rowCount > 0);
  const prevDescLabel = prevMonthKey
    ? isPartialCurrentMonth && sameDateMtd
      ? `${formatMonthLabel(prevMonthKey).split(' ')[0]} tgl 1–${current.activeDays}`
      : formatMonthLabel(prevMonthKey)
    : '';

  const selectedUploadStore =
    dataset.stores.find((s) => s.id === uploadStoreId) || dataset.stores[0];

  const handleFileUpload = async (file: File) => {
    if (!selectedUploadStore) return;
    setUploading(true);
    setUploadStatus(null);
    try {
      const parsed = await parseTinjauanProdukUploadFile(
        file,
        selectedUploadStore
      );
      let driveFileUrl = '';
      let sheetSynced = false;
      let syncNote = '';

      if (appsScriptUrl.trim()) {
        try {
          const base64 = await fileToBase64(file);
          const res = await uploadTinjauanProdukAppsScript(
            appsScriptUrl,
            {
              storeId: selectedUploadStore.id,
              storeName: selectedUploadStore.name,
              kanal: selectedUploadStore.kanal,
              fileName: file.name,
              mimeType:
                file.type ||
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              fileBase64: base64,
              records: parsed.records,
            },
            appsScriptApiKey
          );
          driveFileUrl = res.driveFileUrl || '';
          sheetSynced = true;
          syncNote = `Tersimpan ke Google Drive & sheet "Tinjauan Produk" (${
            res.inserted ?? parsed.records.length
          } baris baru, ${res.updated ?? 0} diperbarui).`;
        } catch (apiErr) {
          syncNote = `Data terbaca di web, tetapi gagal kirim ke Apps Script (${
            apiErr instanceof Error ? apiErr.message : 'Error'
          }).`;
        }
      } else {
        syncNote =
          'Data langsung terbaca di web & disimpan lokal. Hubungkan URL Web App Apps Script di menu Database agar file otomatis tersimpan ke Google Drive & sheet "Tinjauan Produk".';
      }

      const finalRecords = parsed.records.map((r) => ({
        ...r,
        driveFileUrl: driveFileUrl || r.driveFileUrl,
      }));

      const logEntry: TinjauanUploadLog = {
        id: `tp-${Date.now()}`,
        fileName: file.name,
        storeId: selectedUploadStore.id,
        storeName: selectedUploadStore.name,
        kanal: selectedUploadStore.kanal,
        month: parsed.detectedMonths[0] || month,
        rowsCount: finalRecords.length,
        driveFileUrl: driveFileUrl || undefined,
        sheetSynced,
        uploadedAt: new Date().toISOString(),
      };

      onSaveRecords(finalRecords, logEntry);

      // Auto-switch to the uploaded month if current month has no rows
      if (
        parsed.detectedMonths.length &&
        !parsed.detectedMonths.includes(month) &&
        current.rowCount === 0
      ) {
        onSelectMonth(parsed.detectedMonths[0]);
      }

      setUploadStatus({
        type: sheetSynced ? 'ok' : appsScriptUrl.trim() ? 'warn' : 'ok',
        text: `Berhasil membaca ${finalRecords.length} hari untuk toko "${
          selectedUploadStore.name
        }" (${parsed.detectedMonths
          .map((m) => formatMonthLabel(m, true))
          .join(', ')}). ${syncNote}`,
        driveUrl: driveFileUrl || undefined,
        detectedMonths: parsed.detectedMonths,
      });
    } catch (err) {
      setUploadStatus({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal membaca file Tinjauan Produk.',
      });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleExportCsv = () => {
    if (filterType === 'trafik') {
      exportRowsToCsv(
        `zymuno-tinjauan-trafik-${scope}-${month}.csv`,
        [
          'Tanggal',
          'Pengunjung Produk',
          'Halaman Dilihat',
          'Produk Dikunjungi (Avg)',
          'Tanpa Membeli',
          'Bounce Rate %',
          'Klik Pencarian',
          'Suka',
          'Pengunjung Keranjang',
          'Produk Keranjang',
          'CR Keranjang %',
        ],
        current.dailySeries.map((d) => [
          d.date,
          d.pengunjungProduk,
          d.halamanDilihat,
          d.avgProdukDikunjungi.toFixed(1),
          d.melihatTanpaMembeli,
          (d.tingkatTanpaMembeli * 100).toFixed(2) + '%',
          d.klikPencarian,
          d.suka,
          d.pengunjungKeranjang,
          d.produkKeranjang,
          (d.tingkatKeranjang * 100).toFixed(2) + '%',
        ])
      );
    } else {
      exportRowsToCsv(
        `zymuno-tinjauan-pesanan-${scope}-${month}.csv`,
        [
          'Tanggal',
          'Pembeli Dibuat',
          'Produk Dibuat',
          'Produk Dipesan',
          'Penjualan Dibuat (IDR)',
          'Konversi Dibuat %',
          'Pembeli Siap Dikirim',
          'Produk Siap Dikirim',
          'Produk Siap Kirim',
          'Penjualan Siap Dikirim (IDR)',
          'Konversi Siap Dikirim %',
          'Siap Dikirim / Dibuat %',
        ],
        current.dailySeries.map((d) => [
          d.date,
          d.pembeliDibuat,
          d.produkDibuat,
          d.avgSkuDipesan.toFixed(1),
          Math.round(d.penjualanDibuat),
          (d.konversiDibuat * 100).toFixed(2) + '%',
          d.pembeliSiapDikirim,
          d.produkSiapDikirim,
          d.avgSkuSiapDikirim.toFixed(1),
          Math.round(d.penjualanSiapDikirim),
          (d.konversiSiapDikirim * 100).toFixed(2) + '%',
          (d.rasioSiapVsDibuat * 100).toFixed(2) + '%',
        ])
      );
    }
  };

  const scopeLabel =
    scope === 'semua'
      ? 'Semua Marketplace'
      : scope === 'shopee'
      ? 'Kanal Shopee'
      : scope === 'lazada'
      ? 'Kanal Lazada'
      : dataset.stores.find((s) => s.id === scope)?.name || scope;

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`Tinjauan Produk — ${scopeLabel}`}
        description={`Analisis indikator ${
          filterType === 'trafik' ? 'Trafik & Minat Produk' : 'Pesanan & Konversi'
        } per toko (${formatMonthLabel(month)})`}
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            {/* Filter Tipe Indikator: Trafik vs Pesanan (bergaya sama seperti Bersih/Kotor) */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
              <button
                onClick={() => setFilterType('trafik')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  filterType === 'trafik'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Trafik
              </button>
              <button
                onClick={() => setFilterType('pesanan')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  filterType === 'pesanan'
                    ? 'bg-white text-sky-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PackageCheck className="h-3.5 w-3.5" />
                Pesanan
              </button>
            </div>

            {isPartialCurrentMonth ? (
              <button
                onClick={() => setSameDateMtd((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  sameDateMtd
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 shadow-xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <CalendarRange className="h-3.5 w-3.5" />
                {sameDateMtd
                  ? `MTD (1–${current.activeDays})`
                  : 'Full Bln Lalu'}
              </button>
            ) : null}

            <button
              onClick={() => setUploadPanelOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload File
              {uploadPanelOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              onClick={handleExportCsv}
              disabled={current.rowCount === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        }
      />

      {/* Upload File Panel (Toko Selector + Drive + Sheet Tinjauan Produk) */}
      {uploadPanelOpen ? (
        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Upload File Tinjauan Produk Bulanan (Shopee / Lazada)
                </h3>
                <p className="text-xs text-slate-500">
                  Pilih toko sumber data, lalu upload file ekspor{' '}
                  <code>.xlsx</code> / <code>.csv</code>. Baris otomatis masuk ke
                  sheet <strong>Tinjauan Produk</strong> &amp; file diarsipkan ke{' '}
                  <strong>Google Drive</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {appsScriptUrl.trim() ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  <HardDrive className="h-3 w-3" />
                  Drive &amp; Sheet Aktif
                </span>
              ) : (
                <button
                  onClick={onOpenDatabaseModal}
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
                >
                  <HardDrive className="h-3 w-3" />
                  Hubungkan Drive &amp; Sheet (Apps Script)
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Step 1: Pilih Toko */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Store className="h-3.5 w-3.5 text-emerald-600" />
                1. Data ini untuk Toko apa?
              </label>
              <select
                value={uploadStoreId}
                onChange={(e) => setUploadStoreId(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-emerald-500"
              >
                {dataset.stores.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} — {st.kanal.toUpperCase()} ({st.status})
                  </option>
                ))}
              </select>
              {selectedUploadStore ? (
                <p className="mt-2 text-[11px] text-slate-500">
                  Kanal:{' '}
                  <strong className="uppercase text-slate-700">
                    {selectedUploadStore.kanal}
                  </strong>{' '}
                  • Status: <strong>{selectedUploadStore.status}</strong>
                </p>
              ) : null}
            </div>

            {/* Step 2: Upload File */}
            <div className="lg:col-span-2">
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileUpload(f);
                }}
                className="hidden"
              />
              <div
                onClick={() => !uploading && fileRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f && !uploading) handleFileUpload(f);
                }}
                className={`flex h-full min-h-[104px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-4 text-center transition ${
                  uploading
                    ? 'border-emerald-300 bg-emerald-50/60'
                    : 'border-slate-300 bg-slate-50/70 hover:border-emerald-400 hover:bg-emerald-50/40'
                }`}
              >
                <Upload
                  className={`h-6 w-6 ${
                    uploading ? 'animate-bounce text-emerald-600' : 'text-slate-400'
                  }`}
                />
                <p className="mt-1.5 text-xs font-bold text-slate-800">
                  {uploading
                    ? `Memproses & mengarsipkan file untuk ${selectedUploadStore?.name}...`
                    : `2. Klik atau seret file .xlsx / .csv Tinjauan Produk ke sini`}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Format Shopee Seller Centre (sheet <code>overview</code>: 22 kolom
                  Tanggal s/d Tingkat Konversi)
                </p>
              </div>
            </div>
          </div>

          {uploadStatus ? (
            <div
              className={`mt-4 flex flex-wrap items-start justify-between gap-2 rounded-xl border p-3 text-xs ${
                uploadStatus.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : uploadStatus.type === 'warn'
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              <div className="flex items-start gap-2">
                {uploadStatus.type === 'err' ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span>{uploadStatus.text}</span>
              </div>
              <div className="flex items-center gap-2">
                {uploadStatus.detectedMonths?.map((m) =>
                  m !== month ? (
                    <button
                      key={m}
                      onClick={() => onSelectMonth(m)}
                      className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-300 hover:bg-emerald-100"
                    >
                      Lihat {formatMonthLabel(m, true)}
                    </button>
                  ) : null
                )}
                {uploadStatus.driveUrl ? (
                  <a
                    href={uploadStatus.driveUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-sky-700 ring-1 ring-sky-200 hover:bg-sky-50"
                  >
                    Buka di Google Drive <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Filter Kanal & Toko (Identik dengan Menu Marketplace) */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
        <span className="px-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          Filter Kanal / Toko:
        </span>
        {[
          { id: 'semua', label: 'Semua MP' },
          { id: 'shopee', label: 'Shopee (Semua)' },
          { id: 'lazada', label: 'Lazada (Semua)' },
        ].map((btn) => (
          <button
            key={btn.id}
            onClick={() => setScope(btn.id)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              scope === btn.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {btn.label}
          </button>
        ))}

        <div className="mx-1 h-5 w-px bg-slate-200" />

        {dataset.stores.map((st) => (
          <button
            key={st.id}
            onClick={() => setScope(st.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              scope === st.id
                ? 'bg-sky-600 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                st.kanal === 'shopee' ? 'bg-orange-500' : 'bg-indigo-500'
              }`}
            />
            {st.name}
            <span className="rounded bg-black/10 px-1 py-0.5 text-[10px]">
              {st.status}
            </span>
          </button>
        ))}
      </div>

      {/* Empty state if selected month has no Tinjauan Produk rows */}
      {current.rowCount === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <Eye className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-bold text-slate-900">
            Belum ada data Tinjauan Produk untuk {formatMonthLabel(month)}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            Upload file ekspor Tinjauan Produk di panel atas dan pilih tokonya, atau
            pilih bulan lain yang sudah terisi.
          </p>
          {availableMonths.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs text-slate-500">Bulan tersedia:</span>
              {availableMonths.map((m) => (
                <button
                  key={m}
                  onClick={() => onSelectMonth(m)}
                  className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
                >
                  {formatMonthLabel(m)}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : filterType === 'trafik' ? (
        /* ============================ FILTER: TRAFIK ============================ */
        <>
          <InfoBanner tone="info">
            <strong>Filter Indikator: Trafik</strong> — Menampilkan hanya metrik
            kunjungan produk, halaman dilihat, klik pencarian, suka, minat keranjang,
            dan tingkat pengunjung tanpa membeli ({current.activeDays} hari data).
          </InfoBanner>

          {/* Trafik KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              title="Pengunjung Produk"
              value={formatNumber(current.pengunjungProduk)}
              subtitle={`Rata-rata ${formatNumber(
                current.avgProdukDikunjungi,
                0
              )} produk dikunjungi/hari`}
              deltaPct={
                hasPrev && previous
                  ? calcDelta(current.pengunjungProduk, previous.pengunjungProduk).pct
                  : null
              }
              deltaLabel={prevDescLabel ? `vs ${prevDescLabel}` : 'vs bln lalu'}
              accent="blue"
              icon={<Eye className="h-5 w-5" />}
            />
            <KpiCard
              title="Halaman Produk Dilihat"
              value={formatNumber(current.halamanDilihat)}
              subtitle={`${current.viewsPerVisitor.toFixed(2)} halaman / pengunjung`}
              deltaPct={
                hasPrev && previous
                  ? calcDelta(current.halamanDilihat, previous.halamanDilihat).pct
                  : null
              }
              deltaLabel={prevDescLabel ? `vs ${prevDescLabel}` : 'vs bln lalu'}
              accent="emerald"
              icon={<Search className="h-5 w-5" />}
            />
            <KpiCard
              title="Masuk Keranjang (ATC)"
              value={formatNumber(current.pengunjungKeranjang)}
              subtitle={`${formatNumber(
                current.produkKeranjang
              )} produk • CR Keranjang ${formatPct(current.tingkatKeranjang)}`}
              deltaPct={
                hasPrev && previous
                  ? calcDelta(
                      current.pengunjungKeranjang,
                      previous.pengunjungKeranjang
                    ).pct
                  : null
              }
              deltaLabel={prevDescLabel ? `vs ${prevDescLabel}` : 'vs bln lalu'}
              accent="indigo"
              icon={<ShoppingCart className="h-5 w-5" />}
            />
            <KpiCard
              title="Tanpa Membeli (Bounce)"
              value={formatPct(current.tingkatTanpaMembeli)}
              subtitle={`${formatNumber(
                current.melihatTanpaMembeli
              )} pengunjung melihat tanpa membeli`}
              deltaPct={
                hasPrev && previous
                  ? calcDelta(
                      current.tingkatTanpaMembeli,
                      previous.tingkatTanpaMembeli
                    ).pct
                  : null
              }
              deltaLabel={prevDescLabel ? `vs ${prevDescLabel}` : 'vs bln lalu'}
              invertGood
              accent="amber"
              icon={<Heart className="h-5 w-5" />}
            />
          </div>

          {/* Secondary Trafik Strip: Klik Pencarian, Suka, Produk Keranjang, Produk Dikunjungi */}
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs sm:grid-cols-4">
            <div>
              <p className="text-[11px] font-medium text-slate-500">Klik Pencarian</p>
              <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                {formatNumber(current.klikPencarian)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Suka (Likes)</p>
              <p className="mt-0.5 text-base font-bold text-rose-600 tabular-nums">
                {formatNumber(current.suka)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                Produk Dimasukkan Keranjang
              </p>
              <p className="mt-0.5 text-base font-bold text-indigo-700 tabular-nums">
                {formatNumber(current.produkKeranjang)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                Konversi Ke Keranjang
              </p>
              <p className="mt-0.5 text-base font-bold text-emerald-700 tabular-nums">
                {formatPct(current.tingkatKeranjang)}
              </p>
            </div>
          </div>

          {/* Trafik Daily Chart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Tren Trafik Produk Harian — {formatMonthLabel(month)}
                </h3>
                <p className="text-xs text-slate-500">
                  Pengunjung Produk, Halaman Dilihat, Masuk Keranjang, dan Tingkat
                  Tanpa Membeli (%)
                </p>
              </div>
              {hasPrev && previous ? (
                <DeltaBadge
                  pct={calcDelta(current.pengunjungProduk, previous.pengunjungProduk).pct}
                  label={`Pengunjung vs ${prevDescLabel}`}
                />
              ) : null}
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={current.dailySeries}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#e2e8f0"
                    vertical={false}
                  />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    yAxisId="left"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tickFormatter={(v) => `${(v * 100).toFixed(0)}%`}
                    tick={{ fontSize: 11, fill: '#f59e0b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={
                      <ChartTooltipCard
                        labelPrefix="Tgl "
                        isCountKeys={[
                          'pengunjungProduk',
                          'halamanDilihat',
                          'pengunjungKeranjang',
                        ]}
                        isPctKeys={['tingkatKeranjang', 'tingkatTanpaMembeli']}
                      />
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    yAxisId="left"
                    dataKey="halamanDilihat"
                    name="Halaman Dilihat"
                    fill="#bae6fd"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="pengunjungProduk"
                    name="Pengunjung Produk"
                    fill="#0284c7"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="pengunjungKeranjang"
                    name="Masuk Keranjang"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="tingkatKeranjang"
                    name="CR Keranjang"
                    stroke="#7c3aed"
                    strokeWidth={2}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Store Trafik Comparison */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="mb-3 text-base font-bold text-slate-900">
              Perbandingan Trafik Antar Toko — {formatMonthLabel(month)}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Toko</th>
                    <th className="py-2.5 px-3 text-right">Hari</th>
                    <th className="py-2.5 px-3 text-right">Pengunjung</th>
                    <th className="py-2.5 px-3 text-right">Dilihat</th>
                    <th className="py-2.5 px-3 text-right">Klik Pencarian</th>
                    <th className="py-2.5 px-3 text-right">Suka</th>
                    <th className="py-2.5 px-3 text-right">Masuk Keranjang</th>
                    <th className="py-2.5 px-3 text-right">CR Keranjang</th>
                    <th className="py-2.5 pl-3 text-right">Tanpa Membeli</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {current.storeLeaderboard.map((st) => (
                    <tr key={st.storeId} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-bold text-slate-900">
                        {st.storeName}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-slate-500">
                        {st.daysCount}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-sky-700 tabular-nums">
                        {formatNumber(st.pengunjungProduk)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatNumber(st.halamanDilihat)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatNumber(st.klikPencarian)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatNumber(st.suka)}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-emerald-700 tabular-nums">
                        {formatNumber(st.pengunjungKeranjang)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-indigo-700 tabular-nums">
                        {formatPct(st.tingkatKeranjang)}
                      </td>
                      <td className="py-3 pl-3 text-right font-semibold text-amber-700 tabular-nums">
                        {formatPct(st.tingkatTanpaMembeli)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Trafik Daily Detail Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="mb-3 text-base font-bold text-slate-900">
              Tabel Rincian Harian — Indikator Trafik
            </h3>
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <tr className="border-b border-slate-200">
                    <th className="py-2.5 px-3">Tanggal</th>
                    <th className="py-2.5 px-3 text-right">Pengunjung</th>
                    <th className="py-2.5 px-3 text-right">Dilihat</th>
                    <th className="py-2.5 px-3 text-right">Produk Dikunjungi</th>
                    <th className="py-2.5 px-3 text-right">Tanpa Membeli</th>
                    <th className="py-2.5 px-3 text-right">Bounce %</th>
                    <th className="py-2.5 px-3 text-right">Klik Cari</th>
                    <th className="py-2.5 px-3 text-right">Suka</th>
                    <th className="py-2.5 px-3 text-right">Pembeli ATC</th>
                    <th className="py-2.5 px-3 text-right">Produk ATC</th>
                    <th className="py-2.5 px-3 text-right">CR ATC %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {current.dailySeries.map((d) => (
                    <tr key={d.date} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-semibold text-slate-800 tabular-nums">
                        {d.date}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-sky-700 tabular-nums">
                        {formatNumber(d.pengunjungProduk)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNumber(d.halamanDilihat)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNumber(d.avgProdukDikunjungi, 0)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNumber(d.melihatTanpaMembeli)}
                      </td>
                      <td className="py-2 px-3 text-right text-amber-700 tabular-nums">
                        {formatPct(d.tingkatTanpaMembeli)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNumber(d.klikPencarian)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNumber(d.suka)}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-emerald-700 tabular-nums">
                        {formatNumber(d.pengunjungKeranjang)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNumber(d.produkKeranjang)}
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-indigo-700 tabular-nums">
                        {formatPct(d.tingkatKeranjang)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* ============================ FILTER: PESANAN ============================ */
        <>
          <InfoBanner tone="emerald">
            <strong>Filter Indikator: Pesanan</strong> — Menampilkan hanya metrik
            pesanan dibuat, pesanan siap dikirim, penjualan (IDR), jumlah pembeli,
            serta tingkat konversi ({current.activeDays} hari data).
          </InfoBanner>

          {/* Pesanan KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              title="Penjualan (Pesanan Dibuat)"
              value={formatCompactIDR(current.penjualanDibuat)}
              subtitle={`${formatNumber(
                current.pembeliDibuat
              )} pembeli • ${formatNumber(current.produkDibuat)} produk`}
              deltaPct={
                hasPrev && previous
                  ? calcDelta(current.penjualanDibuat, previous.penjualanDibuat).pct
                  : null
              }
              deltaLabel={prevDescLabel ? `vs ${prevDescLabel}` : 'vs bln lalu'}
              accent="blue"
              icon={<ShoppingCart className="h-5 w-5" />}
            />
            <KpiCard
              title="Penjualan (Siap Dikirim)"
              value={formatCompactIDR(current.penjualanSiapDikirim)}
              subtitle={`${formatNumber(
                current.pembeliSiapDikirim
              )} pembeli • ${formatNumber(current.produkSiapDikirim)} produk`}
              deltaPct={
                hasPrev && previous
                  ? calcDelta(
                      current.penjualanSiapDikirim,
                      previous.penjualanSiapDikirim
                    ).pct
                  : null
              }
              deltaLabel={prevDescLabel ? `vs ${prevDescLabel}` : 'vs bln lalu'}
              accent="emerald"
              icon={<PackageCheck className="h-5 w-5" />}
            />
            <KpiCard
              title="Konversi Pesanan"
              value={formatPct(current.konversiSiapDikirim)}
              subtitle={`Dibuat ${formatPct(
                current.konversiDibuat
              )} • Siap Kirim ${formatPct(current.konversiSiapDikirim)}`}
              deltaPct={
                hasPrev && previous
                  ? calcDelta(
                      current.konversiSiapDikirim,
                      previous.konversiSiapDikirim
                    ).pct
                  : null
              }
              deltaLabel={prevDescLabel ? `vs ${prevDescLabel}` : 'vs bln lalu'}
              accent="indigo"
              icon={<PackageCheck className="h-5 w-5" />}
            />
            <KpiCard
              title="Siap Dikirim ÷ Dibuat"
              value={formatPct(current.rasioSiapVsDibuat)}
              subtitle={`AOV Siap Kirim: ${formatIDR(current.aovSiapDikirim)}`}
              deltaPct={
                hasPrev && previous
                  ? calcDelta(current.rasioSiapVsDibuat, previous.rasioSiapVsDibuat)
                      .pct
                  : null
              }
              deltaLabel={prevDescLabel ? `vs ${prevDescLabel}` : 'vs bln lalu'}
              accent="amber"
              icon={<Store className="h-5 w-5" />}
            />
          </div>

          {/* Secondary Pesanan Strip */}
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs sm:grid-cols-4">
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                Total Pembeli (Dibuat)
              </p>
              <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                {formatNumber(current.pembeliDibuat)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                Total Pembeli (Siap Dikirim)
              </p>
              <p className="mt-0.5 text-base font-bold text-emerald-700 tabular-nums">
                {formatNumber(current.pembeliSiapDikirim)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                AOV Pesanan Dibuat
              </p>
              <p className="mt-0.5 text-base font-bold text-sky-700 tabular-nums">
                {formatIDR(current.aovDibuat)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                Rata-rata SKU Dipesan / Hari
              </p>
              <p className="mt-0.5 text-base font-bold text-slate-800 tabular-nums">
                {formatNumber(current.avgSkuDipesan, 0)} produk
              </p>
            </div>
          </div>

          {/* Pesanan Daily Chart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Tren Penjualan &amp; Konversi Pesanan Harian —{' '}
                  {formatMonthLabel(month)}
                </h3>
                <p className="text-xs text-slate-500">
                  Penjualan Dibuat vs Siap Dikirim (IDR) dan Tingkat Konversi (%)
                </p>
              </div>
              {hasPrev && previous ? (
                <DeltaBadge
                  pct={
                    calcDelta(
                      current.penjualanSiapDikirim,
                      previous.penjualanSiapDikirim
                    ).pct
                  }
                  label={`Penjualan vs ${prevDescLabel}`}
                />
              ) : null}
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={current.dailySeries}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#e2e8f0"
                    vertical={false}
                  />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    yAxisId="left"
                    tickFormatter={(v) => `${(v / 1e6).toFixed(0)}jt`}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tickFormatter={(v) => `${(v * 100).toFixed(0)}%`}
                    tick={{ fontSize: 11, fill: '#6366f1' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={
                      <ChartTooltipCard
                        labelPrefix="Tgl "
                        isPctKeys={['konversiSiapDikirim', 'konversiDibuat']}
                      />
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    yAxisId="left"
                    dataKey="penjualanDibuat"
                    name="Penjualan Dibuat"
                    fill="#93c5fd"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="penjualanSiapDikirim"
                    name="Penjualan Siap Dikirim"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="konversiSiapDikirim"
                    name="CR Siap Dikirim"
                    stroke="#6366f1"
                    strokeWidth={2}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Store Pesanan Comparison */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="mb-3 text-base font-bold text-slate-900">
              Perbandingan Pesanan Antar Toko — {formatMonthLabel(month)}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Toko</th>
                    <th className="py-2.5 px-3 text-right">Pembeli Dibuat</th>
                    <th className="py-2.5 px-3 text-right">Penjualan Dibuat</th>
                    <th className="py-2.5 px-3 text-right">CR Dibuat</th>
                    <th className="py-2.5 px-3 text-right">Pembeli Siap Kirim</th>
                    <th className="py-2.5 px-3 text-right">Penjualan Siap Kirim</th>
                    <th className="py-2.5 px-3 text-right">CR Siap Kirim</th>
                    <th className="py-2.5 pl-3 text-right">Siap ÷ Dibuat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {current.storeLeaderboard.map((st) => (
                    <tr key={st.storeId} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-bold text-slate-900">
                        {st.storeName}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatNumber(st.pembeliDibuat)}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-sky-700 tabular-nums">
                        {formatIDR(st.penjualanDibuat)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatPct(st.konversiDibuat)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatNumber(st.pembeliSiapDikirim)}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-emerald-700 tabular-nums">
                        {formatIDR(st.penjualanSiapDikirim)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-indigo-700 tabular-nums">
                        {formatPct(st.konversiSiapDikirim)}
                      </td>
                      <td className="py-3 pl-3 text-right font-bold text-slate-800 tabular-nums">
                        {formatPct(st.rasioSiapVsDibuat)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pesanan Daily Detail Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="mb-3 text-base font-bold text-slate-900">
              Tabel Rincian Harian — Indikator Pesanan
            </h3>
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <tr className="border-b border-slate-200">
                    <th className="py-2.5 px-3">Tanggal</th>
                    <th className="py-2.5 px-3 text-right">Pembeli Dibuat</th>
                    <th className="py-2.5 px-3 text-right">Produk Dibuat</th>
                    <th className="py-2.5 px-3 text-right">Penjualan Dibuat</th>
                    <th className="py-2.5 px-3 text-right">CR Dibuat</th>
                    <th className="py-2.5 px-3 text-right">Pembeli Siap</th>
                    <th className="py-2.5 px-3 text-right">Produk Siap</th>
                    <th className="py-2.5 px-3 text-right">Penjualan Siap</th>
                    <th className="py-2.5 px-3 text-right">CR Siap</th>
                    <th className="py-2.5 px-3 text-right">Siap ÷ Dibuat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {current.dailySeries.map((d) => (
                    <tr key={d.date} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-semibold text-slate-800 tabular-nums">
                        {d.date}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNumber(d.pembeliDibuat)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNumber(d.produkDibuat)}
                      </td>
                      <td className="py-2 px-3 text-right text-sky-700 tabular-nums">
                        {formatIDR(d.penjualanDibuat)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatPct(d.konversiDibuat)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNumber(d.pembeliSiapDikirim)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNumber(d.produkSiapDikirim)}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-emerald-700 tabular-nums">
                        {formatIDR(d.penjualanSiapDikirim)}
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-indigo-700 tabular-nums">
                        {formatPct(d.konversiSiapDikirim)}
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-slate-800 tabular-nums">
                        {formatPct(d.rasioSiapVsDibuat)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Upload History Log */}
      {uploadLogs.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="mb-3 text-sm font-bold text-slate-900">
            Riwayat Upload Tinjauan Produk ({uploadLogs.length})
          </h3>
          <div className="space-y-2">
            {uploadLogs.slice(0, 10).map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900">{log.storeName}</span>
                  <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                    {log.kanal}
                  </span>
                  <span className="text-slate-600">{log.fileName}</span>
                  <span className="text-slate-400">
                    • {log.rowsCount} hari ({formatMonthLabel(log.month, true)})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      log.sheetSynced
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {log.sheetSynced ? 'Drive + Sheet' : 'Lokal Web'}
                  </span>
                  {log.driveFileUrl ? (
                    <a
                      href={log.driveFileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline"
                    >
                      Drive <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};
