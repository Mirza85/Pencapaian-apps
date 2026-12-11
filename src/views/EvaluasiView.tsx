import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  GitCompare,
  Plus,
  Download,
  Copy,
  Check,
  Trash2,
  History,
  FileText,
} from 'lucide-react';
import type {
  DataBasis,
  EvaluasiRecord,
  EvaluasiSnapshotJSON,
  ZymunoDataset,
} from '../types/zymuno';
import {
  calcDelta,
  formatCompactIDR,
  formatIDR,
  formatNumber,
  formatPct,
} from '../utils/formatters';
import { computeEvaluasiPeriod } from '../utils/analytics';
import { exportEvaluasiToCsv } from '../utils/xlsxImporter';
import {
  ChartTooltipCard,
  DeltaBadge,
  SectionHeader,
} from '../components/CommonUI';

interface EvaluasiViewProps {
  dataset: ZymunoDataset;
  evaluasiList: EvaluasiRecord[];
  onAddEvaluasi: (rec: EvaluasiRecord) => void;
  onUpdateStatus: (id: string, status: string) => void;
  onDeleteEvaluasi: (id: string) => void;
  activeUser: string;
  appsScriptConnected?: boolean;
}

export const EvaluasiView: React.FC<EvaluasiViewProps> = ({
  dataset,
  evaluasiList,
  onAddEvaluasi,
  onUpdateStatus,
  onDeleteEvaluasi,
  activeUser,
  appsScriptConnected = false,
}) => {
  const [basis, setBasis] = useState<DataBasis>('bersih');
  const [channel, setChannel] = useState<string>('shopee');
  const [startA, setStartA] = useState<string>('2026-12-01');
  const [endA, setEndA] = useState<string>('2026-12-09');
  const [startB, setStartB] = useState<string>('2026-11-01');
  const [endB, setEndB] = useState<string>('2026-11-09');

  // Evaluation note form state
  const [judul, setJudul] = useState<string>('');
  const [tanggalEvaluasi, setTanggalEvaluasi] = useState<string>('2026-12-10');
  const [evaluasi, setEvaluasi] = useState<string>('');
  const [hasil, setHasil] = useState<string>('');
  const [tindakLanjut, setTindakLanjut] = useState<string>('');
  const [pic, setPic] = useState<string>(activeUser);
  const [deadline, setDeadline] = useState<string>('2026-12-17');
  const [status, setStatus] = useState<'Open' | 'Progress' | 'Selesai'>('Open');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const periodA = useMemo(
    () => computeEvaluasiPeriod(dataset, startA, endA, basis, channel),
    [dataset, startA, endA, basis, channel]
  );

  const periodB = useMemo(
    () => computeEvaluasiPeriod(dataset, startB, endB, basis, channel),
    [dataset, startB, endB, basis, channel]
  );

  const applyPreset = (
    pBasis: DataBasis,
    pChan: string,
    sA: string,
    eA: string,
    sB: string,
    eB: string
  ) => {
    setBasis(pBasis);
    setChannel(pChan);
    setStartA(sA);
    setEndA(eA);
    setStartB(sB);
    setEndB(eB);
  };

  const buildSnapshot = (): EvaluasiSnapshotJSON => ({
    schema: 1,
    mode: 'range',
    basis,
    channel,
    computedAt: new Date().toISOString(),
    sourceGeneratedAt: dataset.metadata.generatedAt,
    periods: [periodA, periodB],
  });

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!judul.trim() || !evaluasi.trim()) return;
    const now = new Date().toISOString();
    const id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `eval-${Date.now()}`;
    onAddEvaluasi({
      id,
      createdAt: now,
      updatedAt: now,
      version: '1',
      judul: judul.trim(),
      tanggalEvaluasi,
      evaluasi: evaluasi.trim(),
      hasil: hasil.trim(),
      tindakLanjut: tindakLanjut.trim(),
      oleh: activeUser,
      pic: pic.trim() || activeUser,
      deadline,
      status,
      snapshot: buildSnapshot(),
    });
    setJudul('');
    setEvaluasi('');
    setHasil('');
    setTindakLanjut('');
  };

  const handleLoadSnapshot = (rec: EvaluasiRecord) => {
    if (!rec.snapshot || typeof rec.snapshot === 'string') return;
    const s = rec.snapshot;
    setBasis(s.basis || 'bersih');
    setChannel(s.channel || 'semua');
    if (s.periods?.[0]) {
      setStartA(s.periods[0].start);
      setEndA(s.periods[0].end);
    }
    if (s.periods?.[1]) {
      setStartB(s.periods[1].start);
      setEndB(s.periods[1].end);
    }
  };

  const handleCopySnapshot = (rec: EvaluasiRecord) => {
    const str =
      typeof rec.snapshot === 'string'
        ? rec.snapshot
        : JSON.stringify(rec.snapshot ?? {});
    navigator.clipboard?.writeText(str);
    setCopiedId(rec.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const compareChartData = [
    {
      metric: 'Omzet',
      periodeA: periodA.metrics.omzet,
      periodeB: periodB.metrics.omzet,
    },
    {
      metric: 'Gross (Kotor)',
      periodeA: periodA.metrics.gross,
      periodeB: periodB.metrics.gross,
    },
    {
      metric: 'Total Biaya',
      periodeA: periodA.metrics.biaya,
      periodeB: periodB.metrics.biaya,
    },
    {
      metric: 'Value Retur',
      periodeA: periodA.metrics.retur,
      periodeB: periodB.metrics.retur,
    },
  ];

  const comparisonRows = [
    {
      label: `Omzet (${basis})`,
      valA: formatIDR(periodA.metrics.omzet),
      valB: formatIDR(periodB.metrics.omzet),
      delta: calcDelta(periodA.metrics.omzet, periodB.metrics.omzet).pct,
      invert: false,
    },
    {
      label: 'Omzet Kotor (Gross)',
      valA: formatIDR(periodA.metrics.gross),
      valB: formatIDR(periodB.metrics.gross),
      delta: calcDelta(periodA.metrics.gross, periodB.metrics.gross).pct,
      invert: false,
    },
    {
      label: 'Total Biaya',
      valA: formatIDR(periodA.metrics.biaya),
      valB: formatIDR(periodB.metrics.biaya),
      delta: calcDelta(periodA.metrics.biaya, periodB.metrics.biaya).pct,
      invert: true,
    },
    {
      label: 'CAC (%)',
      valA: formatPct(periodA.metrics.cac),
      valB: formatPct(periodB.metrics.cac),
      delta: calcDelta(periodA.metrics.cac, periodB.metrics.cac).pct,
      invert: true,
    },
    {
      label: 'Rata-rata Omzet / Hari',
      valA: formatCompactIDR(periodA.metrics.avgOmzet),
      valB: formatCompactIDR(periodB.metrics.avgOmzet),
      delta: calcDelta(periodA.metrics.avgOmzet, periodB.metrics.avgOmzet).pct,
      invert: false,
    },
    {
      label: 'Rata-rata Biaya / Hari',
      valA: formatCompactIDR(periodA.metrics.avgBiaya),
      valB: formatCompactIDR(periodB.metrics.avgBiaya),
      delta: calcDelta(periodA.metrics.avgBiaya, periodB.metrics.avgBiaya).pct,
      invert: true,
    },
    {
      label: 'Total Closing / Paket',
      valA: formatNumber(periodA.metrics.paket),
      valB: formatNumber(periodB.metrics.paket),
      delta: calcDelta(periodA.metrics.paket, periodB.metrics.paket).pct,
      invert: false,
    },
    {
      label: 'Value Retur & Rate',
      valA: `${formatCompactIDR(periodA.metrics.retur)} (${formatPct(periodA.metrics.returPct)})`,
      valB: `${formatCompactIDR(periodB.metrics.retur)} (${formatPct(periodB.metrics.returPct)})`,
      delta: calcDelta(periodA.metrics.retur, periodB.metrics.retur).pct,
      invert: true,
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Evaluasi & Komparasi 2 Periode"
        description="Bandingkan performa dua periode dengan filter Basis (Bersih/Kotor), Kanal, & Toko, lalu catat hasil evaluasinya"
        rightSlot={
          <button
            onClick={() => exportEvaluasiToCsv(evaluasiList)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export Log Evaluasi (CSV)
          </button>
        }
      />

      {/* Quick Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Preset Cepat:
        </span>
        <button
          onClick={() =>
            applyPreset(
              'bersih',
              'semua',
              '2026-12-01',
              '2026-12-09',
              '2026-11-01',
              '2026-11-09'
            )
          }
          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Des (1–9) vs Nov (1–9) All
        </button>
        <button
          onClick={() =>
            applyPreset(
              'bersih',
              'shopee',
              '2026-11-01',
              '2026-11-12',
              '2026-10-01',
              '2026-10-12'
            )
          }
          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Double Date Nov 1–12 vs Okt 1–12 (Shopee)
        </button>
        <button
          onClick={() =>
            applyPreset(
              'kotor',
              'akuisisi',
              '2026-11-01',
              '2026-11-30',
              '2026-10-01',
              '2026-10-31'
            )
          }
          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Nov vs Okt (Akuisisi Kotor)
        </button>
      </div>

      {/* Comparator Filter Bar */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:grid-cols-4">
        <div>
          <label className="text-xs font-bold text-slate-700">Basis Data</label>
          <div className="mt-1.5 flex rounded-xl bg-slate-100 p-1">
            {(['bersih', 'kotor'] as DataBasis[]).map((b) => (
              <button
                key={b}
                onClick={() => setBasis(b)}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold capitalize transition ${
                  basis === b ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-700">Kanal / Toko</label>
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500"
          >
            <option value="semua">Semua Entitas (MP + Acq + CRM)</option>
            <option value="marketplace">Marketplace (Semua)</option>
            <option value="shopee">Marketplace — Shopee</option>
            <option value="lazada">Marketplace — Lazada</option>
            {dataset.stores.map((s) => (
              <option key={s.id} value={s.id}>
                Toko — {s.name} ({s.kanal})
              </option>
            ))}
            <option value="akuisisi">Akuisisi</option>
            <option value="crm">CRM</option>
          </select>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-2.5">
          <p className="text-[11px] font-bold text-emerald-800">
            Periode A (Sekarang / Uji)
          </p>
          <div className="mt-1 flex items-center gap-1.5">
            <input
              type="date"
              value={startA}
              onChange={(e) => setStartA(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium"
            />
            <span className="text-xs text-slate-400">–</span>
            <input
              type="date"
              value={endA}
              onChange={(e) => setEndA(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium"
            />
          </div>
        </div>

        <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-2.5">
          <p className="text-[11px] font-bold text-sky-800">
            Periode B (Pembanding)
          </p>
          <div className="mt-1 flex items-center gap-1.5">
            <input
              type="date"
              value={startB}
              onChange={(e) => setStartB(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium"
            />
            <span className="text-xs text-slate-400">–</span>
            <input
              type="date"
              value={endB}
              onChange={(e) => setEndB(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium"
            />
          </div>
        </div>
      </div>

      {/* Comparison Matrix + Chart */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <GitCompare className="h-4 w-4 text-emerald-600" />
              Matriks Komparasi A vs B
            </h3>
            <span className="text-[11px] font-medium text-slate-500">
              A: {periodA.available}/{periodA.days} hr • B: {periodB.available}/{periodB.days} hr
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2 pr-3">Metrik</th>
                  <th className="py-2 px-2 text-right text-emerald-700">Periode A</th>
                  <th className="py-2 px-2 text-right text-sky-700">Periode B</th>
                  <th className="py-2 pl-2 text-right">Perubahan (A vs B)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comparisonRows.map((row) => (
                  <tr key={row.label} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-semibold text-slate-800">
                      {row.label}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold text-slate-900 tabular-nums">
                      {row.valA}
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-600 tabular-nums">
                      {row.valB}
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <DeltaBadge pct={row.delta} invertGood={row.invert} label="" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="mb-1 text-base font-bold text-slate-900">
            Visualisasi Komparasi Periode A vs Periode B
          </h3>
          <p className="mb-4 text-xs text-slate-500">
            Channel: <strong>{channel}</strong> • Basis: <strong>{basis}</strong>
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={compareChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  tickFormatter={(v) => `${(v / 1e9).toFixed(1)}M`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltipCard labelPrefix="Metrik: " />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="periodeA"
                  name={`Periode A (${startA}..${endA})`}
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="periodeB"
                  name={`Periode B (${startB}..${endB})`}
                  fill="#0ea5e9"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Note Form + Log */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <form
          onSubmit={handleSaveNote}
          className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-2"
        >
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-emerald-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Catat Evaluasi Baru
              </h3>
              <p className="text-xs text-slate-500">
                Otomatis menyertakan Snapshot JSON komparasi A vs B di atas
              </p>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">
              Judul Evaluasi *
            </label>
            <input
              required
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="cth: Evaluasi Lonjakan Biaya Shopee Minggu 2"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">
                Tanggal Evaluasi
              </label>
              <input
                type="date"
                value={tanggalEvaluasi}
                onChange={(e) => setTanggalEvaluasi(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Status</label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as 'Open' | 'Progress' | 'Selesai')
                }
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-emerald-500"
              >
                <option value="Open">Open</option>
                <option value="Progress">Progress</option>
                <option value="Selesai">Selesai</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">
              Temuan / Evaluasi *
            </label>
            <textarea
              required
              rows={2}
              value={evaluasi}
              onChange={(e) => setEvaluasi(e.target.value)}
              placeholder="Tuliskan poin evaluasi utama (kenaikan biaya, penurunan CAC, dll)"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">Hasil</label>
            <input
              value={hasil}
              onChange={(e) => setHasil(e.target.value)}
              placeholder="Kesimpulan / dampak terukur"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">
              Tindak Lanjut (Action Plan)
            </label>
            <input
              value={tindakLanjut}
              onChange={(e) => setTindakLanjut(e.target.value)}
              placeholder="Langkah perbaikan & optimasi"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">PIC</label>
              <input
                value={pic}
                onChange={(e) => setPic(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">
                Deadline
              </label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Simpan Catatan Evaluasi + Snapshot
          </button>
        </form>

        {/* Saved Notes List */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-slate-500" />
              <h3 className="text-base font-bold text-slate-900">
                Riwayat Catatan Evaluasi ({evaluasiList.length})
              </h3>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              {appsScriptConnected
                ? 'Sync 2-Arah: Google Sheet Evaluasi + Lokal'
                : 'Tersimpan lokal & siap ekspor ke sheet Evaluasi'}
            </span>
          </div>

          <div className="space-y-3">
            {evaluasiList.map((rec) => {
              const snap =
                rec.snapshot && typeof rec.snapshot !== 'string'
                  ? rec.snapshot
                  : null;
              return (
                <div
                  key={rec.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:bg-white"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-slate-900">
                          {rec.judul}
                        </h4>
                        <select
                          value={rec.status}
                          onChange={(e) => onUpdateStatus(rec.id, e.target.value)}
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold outline-none ${
                            rec.status === 'Selesai'
                              ? 'bg-emerald-100 text-emerald-800'
                              : rec.status === 'Progress'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          <option value="Open">Open</option>
                          <option value="Progress">Progress</option>
                          <option value="Selesai">Selesai</option>
                        </select>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Tgl: {rec.tanggalEvaluasi} • Oleh: <strong>{rec.oleh}</strong> •
                        PIC: <strong>{rec.pic}</strong> • Deadline: {rec.deadline || '-'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {snap ? (
                        <button
                          onClick={() => handleLoadSnapshot(rec)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50"
                          title="Muat filter & periode dari snapshot ini ke komparator"
                        >
                          Muat Komparasi
                        </button>
                      ) : null}
                      <button
                        onClick={() => handleCopySnapshot(rec)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                        title="Salin Snapshot JSON untuk Google Sheets"
                      >
                        {copiedId === rec.id ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        JSON
                      </button>
                      <button
                        onClick={() => onDeleteEvaluasi(rec.id)}
                        className="rounded-lg border border-rose-200 bg-white p-1 text-rose-600 hover:bg-rose-50"
                        title="Hapus catatan"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="mt-2.5 text-xs text-slate-800">
                    <strong>Evaluasi:</strong> {rec.evaluasi}
                  </p>
                  {rec.hasil ? (
                    <p className="mt-1 text-xs text-slate-700">
                      <strong>Hasil:</strong> {rec.hasil}
                    </p>
                  ) : null}
                  {rec.tindakLanjut ? (
                    <p className="mt-1 text-xs text-slate-700">
                      <strong>Tindak Lanjut:</strong> {rec.tindakLanjut}
                    </p>
                  ) : null}

                  {snap ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-2 text-[11px] text-slate-500">
                      <span className="rounded bg-slate-200/70 px-1.5 py-0.5 font-semibold text-slate-700">
                        {snap.channel.toUpperCase()} • {snap.basis}
                      </span>
                      <span>
                        A: {snap.periods?.[0]?.start} s/d {snap.periods?.[0]?.end} (
                        {formatCompactIDR(snap.periods?.[0]?.metrics?.omzet ?? 0)})
                      </span>
                      <span>vs</span>
                      <span>
                        B: {snap.periods?.[1]?.start} s/d {snap.periods?.[1]?.end} (
                        {formatCompactIDR(snap.periods?.[1]?.metrics?.omzet ?? 0)})
                      </span>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
