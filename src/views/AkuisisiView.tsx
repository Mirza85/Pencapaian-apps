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
  Users,
  Download,
  PhoneCall,
  CheckCircle2,
  RotateCcw,
  CalendarRange,
} from 'lucide-react';
import type { DataBasis, VariantKey, ZymunoDataset } from '../types/zymuno';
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
  getAkuisisiAnalytics,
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

interface AkuisisiViewProps {
  dataset: ZymunoDataset;
  month: string;
  basis: DataBasis;
}

export const AkuisisiView: React.FC<AkuisisiViewProps> = ({
  dataset,
  month,
  basis,
}) => {
  const [variant, setVariant] = useState<'semua' | VariantKey>('semua');
  const [sameDateMtd, setSameDateMtd] = useState<boolean>(true);

  const current = useMemo(
    () => getAkuisisiAnalytics(dataset, month, variant, basis),
    [dataset, month, variant, basis]
  );

  const isPartialCurrentMonth =
    month === dataset.metadata.currentMonth &&
    current.activeDays > 0 &&
    current.activeDays < current.daysInMonth;

  const prevKey = getPrevMonth(month);
  const previous = useMemo(
    () =>
      prevKey
        ? getAkuisisiAnalytics(
            dataset,
            prevKey,
            variant,
            basis,
            isPartialCurrentMonth && sameDateMtd ? current.activeDays : undefined
          )
        : null,
    [dataset, prevKey, variant, basis, isPartialCurrentMonth, sameDateMtd, current.activeDays]
  );

  const momLabel = previous
    ? isPartialCurrentMonth && sameDateMtd
      ? `vs ${formatMonthLabel(previous.month, true)} (1–${current.activeDays})`
      : `vs ${formatMonthLabel(previous.month, true)}`
    : undefined;

  const anomalies = useMemo(
    () => getDataAnomalies(dataset, month, 'akuisisi'),
    [dataset, month]
  );

  const variantCurrent = useMemo(
    () => getVariantAnalytics(dataset, month, 'akuisisi', basis, 'semua'),
    [dataset, month, basis]
  );
  const variantPrevious = useMemo(
    () =>
      prevKey
        ? getVariantAnalytics(
            dataset,
            prevKey,
            'akuisisi',
            basis,
            'semua',
            isPartialCurrentMonth && sameDateMtd ? current.activeDays : undefined
          )
        : null,
    [dataset, prevKey, basis, isPartialCurrentMonth, sameDateMtd, current.activeDays]
  );
  const prevDescLabel = prevKey
    ? isPartialCurrentMonth && sameDateMtd
      ? `${formatMonthLabel(prevKey).split(' ')[0]} tgl 1–${current.activeDays}`
      : formatMonthLabel(prevKey)
    : '';

  const handleExport = () => {
    exportRowsToCsv(
      `zymuno-akuisisi-${variant}-${month}.csv`,
      [
        'Tanggal',
        'Biaya Iklan PPN11%',
        'Subsidi Ongkir',
        'Total Biaya',
        'Omset Kotor',
        'Est. Omset Real (Bersih)',
        'Lead CS',
        'Closing',
        'Botol',
        'Paket Retur',
        'CAC %',
      ],
      current.dailySeries.map((d) => [
        d.date,
        Math.round(d.biayaIklan),
        Math.round(d.biayaNonIklan),
        Math.round(d.totalBiaya),
        Math.round(d.omsetKotor),
        Math.round(d.omsetBersih),
        d.leadCs,
        d.closing,
        d.botol,
        d.paketRetur,
        (d.cac * 100).toFixed(2) + '%',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`Akuisisi — ${formatMonthLabel(month)}`}
        description="Analisis iklan akuisisi (PPN 11% & Subsidi Ongkir), funnel Lead CS hingga Closing, Up Sell botol, dan retur"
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
          Varian Akuisisi:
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
                ? 'bg-violet-600 text-white shadow-xs'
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
          title="Total Biaya Akuisisi"
          value={formatCompactIDR(current.totalBiaya)}
          fullValue={formatIDR(current.totalBiaya)}
          deltaPct={
            previous ? calcDelta(current.totalBiaya, previous.totalBiaya).pct : undefined
          }
          deltaLabel={momLabel}
          invertGood={true}
          subtitle={`Subsidi ${formatCompactIDR(current.biayaNonIklan)}`}
          icon={<Wallet className="h-5 w-5" />}
          accent="rose"
        />
        <KpiCard
          title={`Omzet Akuisisi (${basis === 'bersih' ? 'Est. Real' : 'Kotor'})`}
          value={formatCompactIDR(current.omzetSelected)}
          fullValue={formatIDR(current.omzetSelected)}
          deltaPct={
            previous
              ? calcDelta(current.omzetSelected, previous.omzetSelected).pct
              : undefined
          }
          deltaLabel={momLabel}
          subtitle={`Kotor ${formatCompactIDR(current.omsetKotor)} • Bersih ${formatCompactIDR(current.omsetBersih)}`}
          icon={<TrendingUp className="h-5 w-5" />}
          accent="emerald"
        />
        <KpiCard
          title={`CAC Akuisisi (${basis})`}
          value={formatPct(current.cac)}
          fullValue={`CAC Kotor ${formatPct(current.cacKotor)} • CAC Bersih ${formatPct(current.cacBersih)}`}
          deltaPct={previous ? calcDelta(current.cac, previous.cac).pct : undefined}
          deltaLabel={momLabel}
          invertGood={true}
          subtitle={`ROAS ${current.roas.toFixed(2)}x`}
          icon={<Percent className="h-5 w-5" />}
          accent="amber"
        />
        <KpiCard
          title="Lead CS & Closing Rate"
          value={`${formatNumber(current.closing)} Closing`}
          fullValue={`${formatNumber(current.leadCs)} Lead CS • ${formatNumber(current.botol)} Botol`}
          deltaPct={
            previous ? calcDelta(current.closing, previous.closing).pct : undefined
          }
          deltaLabel={momLabel}
          subtitle={`CR ${formatPct(current.closingRate)} • UpSell ${current.upSell.toFixed(2)} btl`}
          icon={<Users className="h-5 w-5" />}
          accent="indigo"
        />
      </div>

      <UnitInfoStrip
        closing={current.closing}
        botol={current.botol}
        omzetSelected={current.omzetSelected}
        activeDays={current.activeDays}
      />

      {/* Breakdown per Varian Akuisisi */}
      <VariantEquationCard
        title={`Breakdown per Varian Akuisisi — ${formatMonthLabel(month)}`}
        subtitle="Biaya Iklan, Omzet, CAC, Closing, dan Botol per varian pada kanal Akuisisi"
        rows={variantCurrent.rows}
        totals={variantCurrent.totals}
        previous={variantPrevious}
        prevDescLabel={prevDescLabel}
        basis={basis}
        sourceNote={`Berdasarkan sheet Akuisisi (omzet ${basis === 'bersih' ? 'Est. Omset Real' : 'kotor'}).`}
      />

      {/* Funnel Strip + Variant Split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <h3 className="mb-3 text-base font-bold text-slate-900">
            Funnel & Efisiensi CS Akuisisi
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <PhoneCall className="h-3.5 w-3.5 text-violet-600" />
                Total Lead CS
              </div>
              <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
                {formatNumber(current.leadCs)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                CPL {formatIDR(current.biayaPerKontak)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Closing Rate
              </div>
              <p className="mt-1.5 text-xl font-bold text-emerald-700 tabular-nums">
                {formatPct(current.closingRate)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                {formatNumber(current.closing)} paket terjual
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <div className="text-xs font-semibold text-slate-500">Up Sell & Botol</div>
              <p className="mt-1.5 text-xl font-bold text-sky-700 tabular-nums">
                {current.upSell.toFixed(2)} btl/trx
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                Total {formatNumber(current.botol)} botol
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <RotateCcw className="h-3.5 w-3.5 text-rose-600" />
                Retur Paket
              </div>
              <p className="mt-1.5 text-xl font-bold text-rose-700 tabular-nums">
                {formatPct(current.returPct)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                {formatNumber(current.paketRetur)} pkt / {formatNumber(current.botolRetur)} btl
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="mb-3 text-base font-bold text-slate-900">
            Rincian per Varian Akuisisi
          </h3>
          <div className="space-y-2.5">
            {(['essential', 'forMen', 'forFemme'] as VariantKey[]).map((vk) => {
              const v = current.byVariant[vk];
              const omz = basis === 'bersih' ? v.omsetBersih : v.omsetKotor;
              const cac = safeDiv(v.biaya, omz);
              return (
                <div
                  key={vk}
                  onClick={() => setVariant(vk)}
                  className={`cursor-pointer rounded-xl border p-3 transition ${
                    variant === vk
                      ? 'border-violet-400 bg-violet-50/50'
                      : 'border-slate-100 bg-slate-50/70 hover:bg-slate-100/70'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                    <span>{VARIANT_LABELS[vk]}</span>
                    <span className="text-amber-600 tabular-nums">CAC {formatPct(cac)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                    <span>Omzet {formatCompactIDR(omz)}</span>
                    <span>Biaya {formatCompactIDR(v.biaya)}</span>
                    <span>{formatNumber(v.closing)} cls</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Daily Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4">
          <h3 className="text-base font-bold text-slate-900">
            Grafik Harian Akuisisi ({formatMonthLabel(month)})
          </h3>
          <p className="text-xs text-slate-500">
            Biaya Iklan vs Omzet ({basis === 'bersih' ? 'Est. Real' : 'Kotor'}) dan tren CAC%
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
                dataKey="omzetSelected"
                name={`Omzet (${basis})`}
                fill="#8b5cf6"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                yAxisId="left"
                dataKey="totalBiaya"
                name="Total Biaya"
                fill="#f43f5e"
                radius={[4, 4, 0, 0]}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="cac"
                name="CAC %"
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
