import React, { useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  RotateCcw,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { ZymunoDataset } from '../types/zymuno';
import { parseZymunoWorkbook } from '../utils/xlsxImporter';

interface SpreadsheetSyncModalProps {
  open: boolean;
  onClose: () => void;
  dataset: ZymunoDataset;
  onUpdateDataset: (next: ZymunoDataset) => void;
  onResetDataset: () => void;
}

export const SpreadsheetSyncModal: React.FC<SpreadsheetSyncModalProps> = ({
  open,
  onClose,
  dataset,
  onUpdateDataset,
  onResetDataset,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  if (!open) return null;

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
        text: `Berhasil sinkronisasi "${file.name}": ${parsed.marketplaceDaily.length} hari MP, ${parsed.akuisisiDaily.length} baris Akuisisi, ${parsed.crmDaily.length} baris CRM, ${parsed.storeDaily.length} baris Toko.`,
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
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Database Spreadsheet Sync
              </h3>
              <p className="text-xs text-slate-500">
                Update seluruh data dashboard langsung dari file Excel / Google Sheets export (.xlsx)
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

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
          <div className="flex justify-between">
            <span>Sumber aktif:</span>
            <strong className="text-slate-900">{dataset.metadata.sourceNote}</strong>
          </div>
          <div className="mt-1 flex justify-between">
            <span>Update data hingga:</span>
            <strong className="text-slate-900">
              {dataset.metadata.syncedAt
                ? new Date(dataset.metadata.syncedAt).toLocaleString('id-ID')
                : dataset.metadata.generatedAt}
            </strong>
          </div>
          <div className="mt-1 flex justify-between">
            <span>Cakupan record:</span>
            <span className="tabular-nums">
              {dataset.marketplaceDaily.length} MP • {dataset.akuisisiDaily.length} Acq •{' '}
              {dataset.storeDaily.length} Toko
            </span>
          </div>
        </div>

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
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 px-4 py-6 text-xs font-bold text-emerald-800 transition hover:border-emerald-400 hover:bg-emerald-50 disabled:opacity-50"
          >
            <Upload className="h-5 w-5 text-emerald-600" />
            {loading
              ? 'Memproses workbook spreadsheet...'
              : 'Pilih / Upload File .xlsx (Format Data_Zymuno_Apps)'}
          </button>
          <p className="mt-2 text-[11px] text-slate-500">
            Mendukung langsung sheet: <code>Real TIme Bersih All Kanal</code>,{' '}
            <code>Real Time Marketplace</code>, <code>Akuisisi</code>, <code>CRM</code>, serta 5 tab
            toko (<code>Zymuno.id</code>, <code>Zymuno Fit</code>, <code>Zymuno Nusantara</code>,{' '}
            <code>Zymuno Mall</code>, <code>Distributor Resmi Zymuno</code>).
          </p>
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
              onResetDataset();
              setMessage({
                type: 'ok',
                text: 'Dataset dikembalikan ke snapshot bawaan workbook.',
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset ke Data Bawaan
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
