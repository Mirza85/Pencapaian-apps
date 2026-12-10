import React, { useMemo, useState } from 'react';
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
  Wallet,
  TrendingUp,
  Percent,
  HeartHandshake,
  Download,
  PieChart as PieIcon,
  CalendarRange,
} from 'lucide-react';
import type { VariantKey, ZymunoDataset } from '../types/zymuno';
import {
  calcDelta,
  formatCompactIDR,
  formatIDR,
  formatMonthLabel,
  formatNumber,
  formatPct,
  getPrevMonth,
  safeDiv,
  VARIANT_LABELS,
} from '../utils/formatters';
import {
  getCrmAnalytics,
  getDataAnomalies,
  getVariantAnalytics,
} from '../utils/analytics';
import { exportRowsToCsv } from '../utils/xlsxImporter';
import {
  ChartTooltipCard,
  KpiCard,
  PeriksaDataBanners,
  SectionHeader,
  UnitInfoStrip,
} from '../components/CommonUI';
import { VariantEquationCard } from '../components/VariantEquationCard';

interface CrmViewProps {
  dataset: ZymunoDataset;
  month: string;
}

export const CrmView: React.FC<CrmViewProps> = ({ dataset, month }) => {
  const [variant, setVariant] = useState<'semua' | VariantKey>('semua');
  const [sameDateMtd, setSameDateMtd] = useState<boolean>(true);

  const current = useMemo(
    () => getCrmAnalytics(dataset, month, variant),
    [dataset, month, variant]
  );

  const isPartialCurrentMonth =
    month === dataset.metadata.currentMonth &&
    current.activeDays > 0 &&
    current.activeDays < current.daysInMonth;

  const prevKey = getPrevMonth(month);
  const previous = useMemo(
    () =>
      prevKey
        ? getCrmAnalytics(
            dataset,
            prevKey,
            variant,
            isPartialCurrentMonth && sameDateMtd ? current.activeDays : undefined
          )
        : null,
    [dataset, prevKey, variant, isPartialCurrentMonth, sameDateMtd, current.activeDays]
  );

  const momLabel = previous
    ? isPartialCurrentMonth && sameDateMtd
      ? `vs ${formatMonthLabel(previous.month, true)} (1–${current.activeDays})`
      : `vs ${formatMonthLabel(previous.month, true)}`
    : undefined;

  const anomalies = useMemo(
    () => getDataAnomalies(dataset, month, 'crm'),
    [dataset, month]
  );

  const variantCurrent = useMemo(
    () => getVariantAnalytics(dataset, month, 'crm', 'bersih', 'semua'),
    [dataset, month]
  );
  const variantPrevious = useMemo(
    () =>
      prevKey
        ? getVariantAnalytics(
            dataset,
            prevKey,
            'crm',
            'bersih',
            'semua',
            isPartialCurrentMonth && sameDateMtd ? current.activeDays : undefined
          )
        : null,
    [dataset, prevKey, isPartialCurrentMonth, sameDateMtd, current.activeDays]
  );
  const prevDescLabel = prevKey
    ? isPartialCurrentMonth && sameDateMtd
      ? `${formatMonthLabel(prevKey).split(' ')[0]} tgl 1–${current.activeDays}`
      : formatMonthLabel(prevKey)
    : '';

  const handleExport = () => {
    exportRowsToCsv(
      `zymuno-crm-${variant}-${month}.csv`,
      ['Tanggal', 'Closing', 'Botol', 'Omzet CRM', 'Biaya Marketing', 'Omzet Acq + CRM', 'CAC CRM %'],
      current.dailySeries.map((d) => [
        d.date,
        d.closing,
        d.botol,
        Math.round(d.omzet),
        Math.round(d.biayaMarketing),
        Math.round(d.omzetAcqCrm),
        (d.cac * 100).toFixed(2) + '%',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`CRM & Repeat Order — ${formatMonthLabel(month)}`}
        description="Analisis pencapaian tim CRM (Total Closing, Botol, Omzet, Kontribusi thd Acq + CRM, dan Biaya Marketing)"
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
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
                  ? `MTD Sama Tanggal (1–${current.activeDays})`
                  : 'Compare Full Bln Lalu'}
              </button>
            ) : null}
            <button
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        }
      />

      {/* Variant Filter */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
        <span className="px-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          Varian CRM:
        </span>
        {(
          [
            ['semua', 'Semua Varian'],
            ['essential', 'Zymuno Essential'],
            ['forMen', 'Zymuno For Men'],
            ['forFemme', 'Zymuno For Femme'],
          ] as ['semua' | VariantKey, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setVariant(id)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              variant === id
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <PeriksaDataBanners items={anomalies} />

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Biaya Marketing CRM"
          value={formatCompactIDR(current.biayaMarketing)}
          fullValue={formatIDR(current.biayaMarketing)}
          deltaPct={
            previous
              ? calcDelta(current.biayaMarketing, previous.biayaMarketing).pct
              : undefined
          }
          deltaLabel={momLabel}
          invertGood={true}
          subtitle={`ROAS CRM ${current.roasCrm.toFixed(1)}x`}
          icon={<Wallet className="h-5 w-5" />}
          accent="rose"
        />
        <KpiCard
          title="Omzet CRM"
          value={formatCompactIDR(current.omzet)}
          fullValue={formatIDR(current.omzet)}
          deltaPct={previous ? calcDelta(current.omzet, previous.omzet).pct : undefined}
          deltaLabel={momLabel}
          subtitle={`Kontribusi ${formatPct(current.kontribusiTerhadapAcqCrm)} thd Acq+CRM`}
          icon={<TrendingUp className="h-5 w-5" />}
          accent="emerald"
        />
        <KpiCard
          title="CAC CRM / Blended Acq+CRM"
          value={formatPct(current.cacCrm)}
          fullValue={`Blended %CAC Acq + CRM: ${formatPct(current.blendedCacAcqCrm)}`}
          deltaPct={previous ? calcDelta(current.cacCrm, previous.cacCrm).pct : undefined}
          deltaLabel={momLabel}
          invertGood={true}
          subtitle={`Blended Acq+CRM: ${formatPct(current.blendedCacAcqCrm)}`}
          icon={<Percent className="h-5 w-5" />}
          accent="amber"
        />
        <KpiCard
          title="Closing & Botol CRM"
          value={`${formatNumber(current.closing)} Closing`}
          fullValue={`${formatNumber(current.botol)} botol • Avg ${current.upSell.toFixed(2)} btl/trx`}
          deltaPct={previous ? calcDelta(current.closing, previous.closing).pct : undefined}
          deltaLabel={momLabel}
          subtitle={`${formatNumber(current.botol)} botol`}
          icon={<HeartHandshake className="h-5 w-5" />}
          accent="indigo"
        />
      </div>

      <UnitInfoStrip
        closing={current.closing}
        botol={current.botol}
        omzetSelected={current.omzet}
        activeDays={current.activeDays}
      />

      {/* Breakdown per Varian CRM */}
      <VariantEquationCard
        title={`Breakdown per Varian CRM — ${formatMonthLabel(month)}`}
        subtitle="Biaya Marketing, Omzet CRM, CAC CRM, Closing, dan Botol per varian dari REPORT CRM"
        rows={variantCurrent.rows}
        totals={variantCurrent.totals}
        previous={variantPrevious}
        prevDescLabel={prevDescLabel}
        basis="bersih"
        costLabel="Biaya marketing"
        omzetLabel="Omzet CRM"
        cacLabel="CAC CRM"
        sourceNote="Berdasarkan kolom REPORT CRM per varian."
      />

      {/* Blended Acq + CRM Card & Variant Split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-950 to-slate-900 p-5 text-white shadow-md">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
            <PieIcon className="h-4 w-4" />
            SINERGI AKUISISI + CRM
          </div>
          <p className="mt-3 text-xs text-slate-300">Total Omzet Acq + CRM</p>
          <p className="mt-0.5 text-2xl font-bold text-white tabular-nums">
            {formatCompactIDR(current.omzetAcqCrm)}
          </p>
          <p className="text-[11px] text-slate-400 tabular-nums">
            {formatIDR(current.omzetAcqCrm)}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-white/10 p-3">
            <div>
              <p className="text-[11px] text-slate-300">% Kontribusi CRM</p>
              <p className="text-lg font-bold text-emerald-300 tabular-nums">
                {formatPct(current.kontribusiTerhadapAcqCrm)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-300">% CAC Acq + CRM</p>
              <p className="text-lg font-bold text-amber-300 tabular-nums">
                {formatPct(current.blendedCacAcqCrm)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <h3 className="mb-3 text-base font-bold text-slate-900">
            Breakdown REPORT CRM per Varian ({formatMonthLabel(month)})
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(['essential', 'forMen', 'forFemme'] as VariantKey[]).map((vk) => {
              const v = current.byVariant[vk];
              const cac = safeDiv(v.biayaMarketing, v.omzet);
              const share = safeDiv(v.omzet, current.omzet);
              return (
                <div
                  key={vk}
                  onClick={() => setVariant(vk)}
                  className={`cursor-pointer rounded-xl border p-4 transition ${
                    variant === vk
                      ? 'border-emerald-500 bg-emerald-50/50'
                      : 'border-slate-200 bg-slate-50/60 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      {VARIANT_LABELS[vk]}
                    </span>
                    <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200 tabular-nums">
                      {(share * 100).toFixed(1)}%
                    </span>
                  </div>
                  <p className="mt-2 text-lg font-bold text-emerald-700 tabular-nums">
                    {formatCompactIDR(v.omzet)}
                  </p>
                  <div className="mt-2 space-y-1 text-[11px] text-slate-600 tabular-nums">
                    <div className="flex justify-between">
                      <span>Biaya Mkt:</span>
                      <span className="font-semibold text-rose-700">
                        {formatCompactIDR(v.biayaMarketing)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>CAC CRM:</span>
                      <span className="font-semibold text-amber-600">
                        {formatPct(cac)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Closing / Botol:</span>
                      <span className="font-semibold text-slate-900">
                        {formatNumber(v.closing)} / {formatNumber(v.botol)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Daily CRM Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4">
          <h3 className="text-base font-bold text-slate-900">
            Grafik Harian CRM ({formatMonthLabel(month)})
          </h3>
          <p className="text-xs text-slate-500">
            Omzet CRM Harian vs Biaya Marketing dan rasio CAC CRM (%)
          </p>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={current.dailySeries}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                yAxisId="left"
                tickFormatter={(v) => `${(v / 1e6).toFixed(0)}Jt`}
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
              <Tooltip content={<ChartTooltipCard />} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar
                yAxisId="left"
                dataKey="omzet"
                name="Omzet CRM"
                fill="#10b981"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                yAxisId="left"
                dataKey="biayaMarketing"
                name="Biaya Marketing"
                fill="#f43f5e"
                radius={[4, 4, 0, 0]}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="cac"
                name="CAC CRM %"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
