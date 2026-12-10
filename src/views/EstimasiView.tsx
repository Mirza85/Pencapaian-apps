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
  Sparkles,
  Calculator,
  Gauge,
  Target,
  Wallet,
  TrendingUp,
  Percent,
} from 'lucide-react';
import type { DataBasis, ZymunoDataset } from '../types/zymuno';
import {
  formatCompactIDR,
  formatIDR,
  formatMonthLabel,
  formatNumber,
  formatPct,
  safeDiv,
} from '../utils/formatters';
import { getEntityEstimations } from '../utils/analytics';
import {
  ChartTooltipCard,
  InfoBanner,
  KpiCard,
  SectionHeader,
} from '../components/CommonUI';

interface EstimasiViewProps {
  dataset: ZymunoDataset;
  month: string;
  basis: DataBasis;
}

export const EstimasiView: React.FC<EstimasiViewProps> = ({
  dataset,
  month,
  basis,
}) => {
  const defaultRows = useMemo(
    () => getEntityEstimations(dataset, month, basis),
    [dataset, month, basis]
  );
  const autoElapsed = defaultRows[0]?.elapsedDays ?? 9;

  const [customElapsed, setCustomElapsed] = useState<number | null>(null);
  const effectiveElapsed = customElapsed ?? autoElapsed;

  const rows = useMemo(
    () => getEntityEstimations(dataset, month, basis, effectiveElapsed),
    [dataset, month, basis, effectiveElapsed]
  );

  const totalRow = rows.find((r) => r.entity === 'Total Gabungan')!;
  const entityRows = rows.filter((r) => r.entity !== 'Total Gabungan');

  // Target Simulator state
  const [targetOmzet, setTargetOmzet] = useState<number>(13_500_000_000);
  const [targetCacPct, setTargetCacPct] = useState<number>(32);

  const remainingDays = Math.max(0, totalRow.daysInMonth - effectiveElapsed);
  const mtdOmzet =
    basis === 'bersih' ? totalRow.mtdOmzetBersih : totalRow.mtdOmzetKotor;
  const estFullOmzet =
    basis === 'bersih' ? totalRow.estFullOmzetBersih : totalRow.estFullOmzetKotor;
  const remainingTargetOmzet = Math.max(0, targetOmzet - mtdOmzet);
  const requiredDailyOmzet = safeDiv(remainingTargetOmzet, Math.max(1, remainingDays));
  const currentDailyOmzet =
    basis === 'bersih'
      ? totalRow.avgHarianOmzetBersih
      : totalRow.avgHarianOmzetKotor;
  const targetAchievementPct = safeDiv(estFullOmzet, targetOmzet);
  const simulatedBiayaLimit = targetOmzet * (targetCacPct / 100);

  const chartData = entityRows.map((r) => ({
    entity: r.entity,
    mtdOmzet: basis === 'bersih' ? r.mtdOmzetBersih : r.mtdOmzetKotor,
    estOmzet: basis === 'bersih' ? r.estFullOmzetBersih : r.estFullOmzetKotor,
    mtdBiaya: r.mtdTotalBiaya,
    estBiaya: r.estFullTotalBiaya,
  }));

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`Estimasi Real-Time — ${formatMonthLabel(month)}`}
        description="Proyeksi biaya, omzet, dan CAC tiap entitas berdasarkan laju harian (run-rate) bulan berjalan"
        rightSlot={
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs shadow-xs">
            <span className="font-semibold text-slate-600">Hari Terdata:</span>
            <input
              type="number"
              min={1}
              max={totalRow.daysInMonth}
              value={effectiveElapsed}
              onChange={(e) => {
                const v = Math.max(
                  1,
                  Math.min(totalRow.daysInMonth, Number(e.target.value) || 1)
                );
                setCustomElapsed(v);
              }}
              className="w-14 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-center font-bold text-slate-900 outline-none focus:border-indigo-500 tabular-nums"
            />
            <span className="text-slate-400">/ {totalRow.daysInMonth} hr</span>
            {customElapsed !== null ? (
              <button
                onClick={() => setCustomElapsed(null)}
                className="text-[11px] font-semibold text-indigo-600 hover:underline"
              >
                Reset
              </button>
            ) : null}
          </div>
        }
      />

      <InfoBanner tone="info">
        <strong>Metodologi Estimasi:</strong> Sheet <code>Estimasi</code> menghitung{' '}
        <strong>Rata-rata Harian</strong> = <code>MTD ÷ {effectiveElapsed} hari</code>. Aplikasi
        menampilkan <strong>Proyeksi Akhir Bulan ({totalRow.daysInMonth} Hari)</strong> dan{' '}
        <strong>Proyeksi H+1 ({totalRow.todayDay} Hari, sesuai formula sheet B8*$H$1)</strong>{' '}
        untuk seluruh entitas (Marketplace, Akuisisi, CRM).
      </InfoBanner>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Est. Biaya Akhir Bulan"
          value={formatCompactIDR(totalRow.estFullTotalBiaya)}
          fullValue={formatIDR(totalRow.estFullTotalBiaya)}
          subtitle={`Avg ${formatCompactIDR(totalRow.avgHarianTotalBiaya)}/hr`}
          icon={<Wallet className="h-5 w-5" />}
          accent="rose"
        />
        <KpiCard
          title="Est. Omzet Bersih (EOM)"
          value={formatCompactIDR(totalRow.estFullOmzetBersih)}
          fullValue={formatIDR(totalRow.estFullOmzetBersih)}
          subtitle={`MTD ${formatCompactIDR(totalRow.mtdOmzetBersih)}`}
          icon={<TrendingUp className="h-5 w-5" />}
          accent="emerald"
        />
        <KpiCard
          title="Est. Omzet Kotor (EOM)"
          value={formatCompactIDR(totalRow.estFullOmzetKotor)}
          fullValue={formatIDR(totalRow.estFullOmzetKotor)}
          subtitle={`Avg ${formatCompactIDR(totalRow.avgHarianOmzetKotor)}/hr`}
          icon={<Sparkles className="h-5 w-5" />}
          accent="blue"
        />
        <KpiCard
          title={`Proyeksi CAC (${basis})`}
          value={formatPct(totalRow.cacEst)}
          fullValue={`Proyeksi Closing ${formatNumber(Math.round(totalRow.estFullClosing))} paket`}
          subtitle={`Pace ${formatNumber(Math.round(totalRow.avgHarianClosing))}/hr`}
          icon={<Percent className="h-5 w-5" />}
          accent="amber"
        />
      </div>

      {/* Entity Run-Rate & Projection Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Gauge className="h-4 w-4 text-indigo-600" />
              Tabel Real-Time MTD, Rata-rata Harian & Proyeksi per Entitas
            </h3>
            <p className="text-xs text-slate-500">
              Basis {effectiveElapsed} hari terdata di {formatMonthLabel(month)} (total{' '}
              {totalRow.daysInMonth} hari)
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-2.5 pr-4">Entitas</th>
                <th className="py-2.5 px-2 text-right">MTD Biaya</th>
                <th className="py-2.5 px-2 text-right">MTD Omzet ({basis})</th>
                <th className="py-2.5 px-2 text-right">Avg Biaya/Hr</th>
                <th className="py-2.5 px-2 text-right">Avg Omzet/Hr</th>
                <th className="py-2.5 px-2 text-right">Est. EOM Biaya</th>
                <th className="py-2.5 px-2 text-right">Est. EOM Omzet</th>
                <th className="py-2.5 px-2 text-right">Sheet H+{totalRow.todayDay}</th>
                <th className="py-2.5 px-2 text-right">CAC Est.</th>
                <th className="py-2.5 pl-2 text-right">Kontribusi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const isTotal = r.entity === 'Total Gabungan';
                const mtdO = basis === 'bersih' ? r.mtdOmzetBersih : r.mtdOmzetKotor;
                const avgO =
                  basis === 'bersih' ? r.avgHarianOmzetBersih : r.avgHarianOmzetKotor;
                const estO =
                  basis === 'bersih' ? r.estFullOmzetBersih : r.estFullOmzetKotor;
                return (
                  <tr
                    key={r.entity}
                    className={
                      isTotal
                        ? 'bg-slate-900 font-bold text-white'
                        : 'hover:bg-slate-50'
                    }
                  >
                    <td className="py-3 pr-4">{r.entity}</td>
                    <td
                      className={`py-3 px-2 text-right tabular-nums ${
                        isTotal ? 'text-rose-300' : 'text-rose-700'
                      }`}
                    >
                      {formatCompactIDR(r.mtdTotalBiaya)}
                    </td>
                    <td
                      className={`py-3 px-2 text-right tabular-nums ${
                        isTotal ? 'text-emerald-300' : 'text-emerald-700'
                      }`}
                    >
                      {formatCompactIDR(mtdO)}
                    </td>
                    <td className="py-3 px-2 text-right tabular-nums">
                      {formatCompactIDR(r.avgHarianTotalBiaya)}
                    </td>
                    <td className="py-3 px-2 text-right tabular-nums">
                      {formatCompactIDR(avgO)}
                    </td>
                    <td
                      className={`py-3 px-2 text-right tabular-nums ${
                        isTotal ? 'text-rose-300' : 'text-rose-700 font-semibold'
                      }`}
                    >
                      {formatCompactIDR(r.estFullTotalBiaya)}
                    </td>
                    <td
                      className={`py-3 px-2 text-right tabular-nums ${
                        isTotal ? 'text-emerald-300' : 'text-emerald-700 font-bold'
                      }`}
                    >
                      {formatCompactIDR(estO)}
                    </td>
                    <td className="py-3 px-2 text-right opacity-80 tabular-nums">
                      {formatCompactIDR(r.estSheetH1OmzetBersih)}
                    </td>
                    <td
                      className={`py-3 px-2 text-right tabular-nums ${
                        isTotal ? 'text-amber-300' : 'text-amber-600 font-semibold'
                      }`}
                    >
                      {formatPct(r.cacEst)}
                    </td>
                    <td className="py-3 pl-2 text-right tabular-nums">
                      {(r.kontribusiOmzetBersih * 100).toFixed(1)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Chart + Target Simulator */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="mb-1 text-base font-bold text-slate-900">
            MTD Aktual vs Proyeksi Akhir Bulan per Entitas
          </h3>
          <p className="mb-4 text-xs text-slate-500">
            Perbandingan Omzet ({basis}) & Biaya saat ini vs proyeksi {totalRow.daysInMonth} hari
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="entity" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  tickFormatter={(v) => `${(v / 1e9).toFixed(1)}M`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltipCard labelPrefix="Entitas: " />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="mtdOmzet"
                  name={`MTD Omzet (${basis})`}
                  fill="#38bdf8"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="estOmzet"
                  name="Estimasi EOM Omzet"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="estBiaya"
                  name="Estimasi EOM Biaya"
                  fill="#f43f5e"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Target & What-If Simulator */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <Calculator className="h-4 w-4 text-indigo-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Simulator Target & Pace Harian ({formatMonthLabel(month)})
              </h3>
              <p className="text-xs text-slate-500">
                Ubah target omzet & batas CAC% untuk menghitung kebutuhan omzet per hari sisa
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700">
                Target Omzet Bulanan (Rp)
              </label>
              <input
                type="number"
                step={500_000_000}
                value={targetOmzet}
                onChange={(e) => setTargetOmzet(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500 tabular-nums"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                {formatCompactIDR(targetOmzet)}
              </p>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">
                Batas Maksimal CAC (%)
              </label>
              <input
                type="number"
                step={1}
                min={1}
                max={100}
                value={targetCacPct}
                onChange={(e) => setTargetCacPct(Math.max(1, Number(e.target.value) || 1))}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500 tabular-nums"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Maks. budget biaya {formatCompactIDR(simulatedBiayaLimit)}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                <Target className="h-3.5 w-3.5 text-emerald-600" />
                Proyeksi Pencapaian
              </div>
              <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                {(targetAchievementPct * 100).toFixed(1)}%
              </p>
              <p className="text-[11px] text-slate-500">dari target {formatCompactIDR(targetOmzet)}</p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Kebutuhan Sisa ({remainingDays} hr)
              </p>
              <p className="mt-1 text-lg font-bold text-indigo-700 tabular-nums">
                {remainingDays > 0 ? formatCompactIDR(requiredDailyOmzet) : 'Selesai'}
              </p>
              <p className="text-[11px] text-slate-500">
                Pace skrg {formatCompactIDR(currentDailyOmzet)}/hr
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Status CAC Est.
              </p>
              <p
                className={`mt-1 text-lg font-bold tabular-nums ${
                  totalRow.cacEst * 100 <= targetCacPct
                    ? 'text-emerald-600'
                    : 'text-rose-600'
                }`}
              >
                {totalRow.cacEst * 100 <= targetCacPct ? 'Aman (On Track)' : 'Over Target'}
              </p>
              <p className="text-[11px] text-slate-500">
                Est {formatPct(totalRow.cacEst)} vs {targetCacPct}%
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
