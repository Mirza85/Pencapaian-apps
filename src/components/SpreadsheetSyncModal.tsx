import React, { useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  RotateCcw,
  X,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  Link2,
  HardDrive,
} from 'lucide-react';
import type { ZymunoDataset } from '../types/zymuno';
import {
  DEFAULT_SPREADSHEET_ID,
  extractSpreadsheetId,
  parseZymunoWorkbook,
  syncFromGoogleSpreadsheet,
} from '../utils/xlsxImporter';
import { pingAppsScript } from '../utils/appsScriptClient';

interface SpreadsheetSyncModalProps {
  open: boolean;
  onClose: () => void;
  dataset: ZymunoDataset;
  spreadsheetId: string;
  onChangeSpreadsheetId: (id: string) => void;
  appsScriptUrl: string;
  onChangeAppsScriptUrl: (url: string) => void;
  appsScriptApiKey: string;
  onChangeAppsScriptApiKey: (key: string) => void;
  onSyncAppsScriptData?: () => Promise<void>;
  autoSync: boolean;
  onToggleAutoSync: (val: boolean) => void;
  onUpdateDataset: (next: ZymunoDataset) => void;
  onResetDataset: () => void;
}

export const SpreadsheetSyncModal: React.FC<SpreadsheetSyncModalProps> = ({
  open,
  onClose,
  dataset,
  spreadsheetId,
  onChangeSpreadsheetId,
  appsScriptUrl,
  onChangeAppsScriptUrl,
  appsScriptApiKey,
  onChangeAppsScriptApiKey,
  onSyncAppsScriptData,
  autoSync,
  onToggleAutoSync,
  onUpdateDataset,
  onResetDataset,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [sheetInput, setSheetInput] = useState(
    spreadsheetId || DEFAULT_SPREADSHEET_ID
  );
  const [scriptUrlInput, setScriptUrlInput] = useState(appsScriptUrl || '');
  const [scriptKeyInput, setScriptKeyInput] = useState(appsScriptApiKey || '');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  if (!open) return null;

  const activeSheetId = extractSpreadsheetId(sheetInput);
  const sheetUrl = `https://docs.google.com/spreadsheets/d/${activeSheetId}/edit`;

  const handleTestAppsScript = async () => {
    const trimmed = scriptUrlInput.trim();
    onChangeAppsScriptUrl(trimmed);
    onChangeAppsScriptApiKey(scriptKeyInput.trim());
    if (!trimmed) {
      setMessage({
        type: 'ok',
        text: 'URL Apps Script dikosongkan. Mode baca langsung Spreadsheet publik & simpan lokal aktif.',
      });
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const ping = await pingAppsScript(trimmed, scriptKeyInput.trim());
      if (onSyncAppsScriptData) await onSyncAppsScriptData();
      setMessage({
        type: 'ok',
        text: `Terhubung ke Apps Script (${
          ping.spreadsheetName || 'Spreadsheet'
        }): ${ping.evaluasiCount ?? 0} Evaluasi • ${
          ping.tinjauanCount ?? 0
        } baris Tinjauan Produk.`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: `Gagal koneksi Apps Script: ${
          err instanceof Error ? err.message : 'Pastikan deployment Web App akses Anyone'
        }`,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSync = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const parsed = await syncFromGoogleSpreadsheet(activeSheetId, dataset);
      onChangeSpreadsheetId(activeSheetId);
      onUpdateDataset(parsed);
      setMessage({
        type: 'ok',
        text: `Live sync Google Sheets berhasil (${parsed.marketplaceDaily.length} hari MP, ${parsed.akuisisiDaily.length} Akuisisi, ${parsed.crmDaily.length} CRM, ${parsed.storeDaily.length} Toko).`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal melakukan sinkronisasi ke Google Sheets.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setMessage(null);
    try {
      const parsed = await parseZymunoWorkbook(file, dataset);
      onUpdateDataset(parsed);
      setMessage({
        type: 'ok',
        text: `Berhasil impor "${file.name}": ${parsed.marketplaceDaily.length} hari MP, ${parsed.akuisisiDaily.length} Akuisisi, ${parsed.crmDaily.length} CRM, ${parsed.storeDaily.length} Toko.`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: `Gagal membaca workbook: ${
          err instanceof Error ? err.message : 'Format tidak sesuai'
        }`,
      });
    } finally {
      setLoading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Database Google Sheets — Data Zymuno Apps V2
              </h3>
              <p className="text-xs text-slate-500">
                Terhubung langsung ke Google Spreadsheet sebagai database utama
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Live Google Sheet Card */}
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
              <Link2 className="h-4 w-4 text-emerald-600" />
              Koneksi Google Spreadsheet Live
            </div>
            <a
              href={sheetUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
            >
              Buka Sheet <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <label className="mt-2.5 block text-[11px] font-semibold text-slate-600">
            URL atau Spreadsheet ID
          </label>
          <input
            value={sheetInput}
            onChange={(e) => setSheetInput(e.target.value)}
            placeholder="Paste URL atau Spreadsheet ID..."
            className="mt-1 w-full rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-emerald-500"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={autoSync}
                onChange={(e) => onToggleAutoSync(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-emerald-600"
              />
              Auto-sync saat membuka web
            </label>

            <button
              disabled={loading}
              onClick={handleGoogleSync}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              {loading ? 'Menyinkronkan...' : 'Sync Live Google Sheet'}
            </button>
          </div>
        </div>

        {/* Hybrid Apps Script Backend Card */}
        <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
              <HardDrive className="h-4 w-4 text-indigo-600" />
              Hybrid API Google Apps Script (Drive + Sheet 2-Arah)
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                appsScriptUrl.trim()
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {appsScriptUrl.trim() ? 'Terpasang' : 'Opsional'}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-600">
            Tempel URL <strong>Web App Apps Script</strong> (dari deploy{' '}
            <code>apps-script/Code.gs</code>) agar upload{' '}
            <strong>Tinjauan Produk</strong> otomatis masuk ke{' '}
            <strong>Google Drive</strong> &amp; sheet{' '}
            <code>Tinjauan Produk</code>, serta catatan <strong>Evaluasi</strong>{' '}
            tersimpan 2-arah ke Sheet.
          </p>

          <label className="mt-2.5 block text-[11px] font-semibold text-slate-600">
            URL Web App Apps Script (<code>https://script.google.com/macros/s/.../exec</code>)
          </label>
          <input
            value={scriptUrlInput}
            onChange={(e) => setScriptUrlInput(e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
            className="mt-1 w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500"
          />

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              value={scriptKeyInput}
              onChange={(e) => setScriptKeyInput(e.target.value)}
              placeholder="API Key (opsional, jika diset di Code.gs)"
              className="min-w-[180px] flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500"
            />
            <button
              disabled={loading}
              onClick={handleTestAppsScript}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
            >
              Simpan &amp; Uji Koneksi
            </button>
          </div>
        </div>

        {/* Status Info */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
          <div className="flex justify-between gap-2">
            <span>Sumber aktif:</span>
            <strong className="truncate text-slate-900">
              {dataset.metadata.sourceNote}
            </strong>
          </div>
          <div className="mt-1 flex justify-between">
            <span>Sinkronisasi terakhir:</span>
            <strong className="text-slate-900">
              {dataset.metadata.syncedAt
                ? new Date(dataset.metadata.syncedAt).toLocaleString('id-ID')
                : dataset.metadata.generatedAt}
            </strong>
          </div>
          <div className="mt-1 flex justify-between">
            <span>Cakupan record:</span>
            <span className="tabular-nums">
              {dataset.marketplaceDaily.length} MP •{' '}
              {dataset.akuisisiDaily.length} Acq • {dataset.storeDaily.length}{' '}
              Toko
            </span>
          </div>
        </div>

        {/* Manual Upload Fallback */}
        <div className="mt-4">
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleFile}
            className="hidden"
          />
          <button
            disabled={loading}
            onClick={() => fileRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3.5 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-100 disabled:opacity-50"
          >
            <Upload className="h-4 w-4 text-slate-500" />
            Alternatif: Upload File .xlsx Offline
          </button>
        </div>

        {message ? (
          <div
            className={`mt-4 flex items-start gap-2 rounded-xl border p-3 text-xs ${
              message.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {message.type === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
        ) : null}

        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
          <button
            onClick={() => {
              onChangeSpreadsheetId(DEFAULT_SPREADSHEET_ID);
              setSheetInput(DEFAULT_SPREADSHEET_ID);
              onResetDataset();
              setMessage({
                type: 'ok',
                text: 'Dataset dikembalikan ke snapshot bawaan Data Zymuno Apps V2.',
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Bawaan V2
          </button>
          <button
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
