import React, { useMemo, useState } from 'react';
import {
  Bar,
  Line,
  ComposedChart,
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
  ShoppingBag,
  Sparkles,
  CalendarRange,
  ArrowUpRight,
  ArrowDownRight,
  Layers,
} from 'lucide-react';
import type { DataBasis, ZymunoDataset } from '../types/zymuno';
import {
  ALL_MONTHS_2026,
  formatCompactIDR,
  formatIDR,
  formatMonthLabel,
  formatNumber,
  formatPct,
  calcDelta,
  safeDiv,
} from '../utils/formatters';
import {
  getDataAnomalies,
  getEntityEstimations,
  getMoMOverview,
  getOverviewDailySeries,
  getOverviewMonthSummary,
  getVariantAnalytics,
} from '../utils/analytics';
import {
  ChartTooltipCard,
  DeltaBadge,
  InfoBanner,
  KpiCard,
  PeriksaDataBanners,
  SectionHeader,
  UnitInfoStrip,
} from '../components/CommonUI';
import { VariantEquationCard } from '../components/VariantEquationCard';

interface OverviewViewProps {
  dataset: ZymunoDataset;
  month: string;
  basis: DataBasis;
  onNavigateEstimasi: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  dataset,
  month,
  basis,
  onNavigateEstimasi,
}) => {
  const [dailyMetric, setDailyMetric] = useState<'omzet' | 'biaya'>('omzet');
  const [appleToApple, setAppleToApple] = useState<boolean>(true);
  const [compareRange, setCompareRange] = useState<6 | 12>(6);

  const mom = useMemo(
    () => getMoMOverview(dataset, month, basis, appleToApple),
    [dataset, month, basis, appleToApple]
  );

  const { current, previous, deltas } = mom;
  const dailySeries = useMemo(
    () => getOverviewDailySeries(dataset, month, basis),
    [dataset, month, basis]
  );

  const estimations = useMemo(
    () => getEntityEstimations(dataset, month, basis),
    [dataset, month, basis]
  );
  const totalEst = estimations.find((e) => e.entity === 'Total Gabungan');
  const anomalies = useMemo(
    () => getDataAnomalies(dataset, month, 'all'),
    [dataset, month]
  );

  const variantCurrent = useMemo(
    () => getVariantAnalytics(dataset, month, 'semua', basis, 'semua'),
    [dataset, month, basis]
  );
  const variantPrevious = useMemo(
    () =>
      previous
        ? getVariantAnalytics(
            dataset,
            previous.month,
            'semua',
            basis,
            'semua',
            current.isCurrentPartialMonth && appleToApple
              ? current.activeDays
              : undefined
          )
        : null,
    [dataset, previous, basis, current.isCurrentPartialMonth, appleToApple, current.activeDays]
  );

  const prevDescLabel = previous
    ? current.isCurrentPartialMonth && appleToApple
      ? `${formatMonthLabel(previous.month).split(' ')[0]} tgl 1–${current.activeDays}`
      : formatMonthLabel(previous.month)
    : '';

  const multiMonthCards = useMemo(() => {
    const idx = ALL_MONTHS_2026.indexOf(month);
    const startIdx = Math.max(0, idx - compareRange + 1);
    const slice = ALL_MONTHS_2026.slice(startIdx, idx + 1);
    return slice.map((m) => {
      const s = getOverviewMonthSummary(dataset, m, basis);
      const prevIdx = ALL_MONTHS_2026.indexOf(m) - 1;
      const prevSummary =
        prevIdx >= 0
          ? getOverviewMonthSummary(
              dataset,
              ALL_MONTHS_2026[prevIdx],
              basis,
              s.isCurrentPartialMonth ? s.activeDays : undefined
            )
          : null;
      const omzDelta = prevSummary
        ? calcDelta(s.total.omzetSelected, prevSummary.total.omzetSelected).pct
        : null;
      const cacDelta = prevSummary
        ? calcDelta(s.total.cacSelected, prevSummary.total.cacSelected).pct
        : null;
      return {
        month: m,
        label: formatMonthLabel(m, true),
        summary: s,
        omzetBersih: s.total.omzetBersih,
        omzetKotor: s.total.omzetKotor,
        omzetSelected: s.total.omzetSelected,
        biaya: s.total.biaya,
        cac: s.total.cacSelected,
        omzDelta,
        cacDelta,
      };
    });
  }, [dataset, month, basis, compareRange]);

  const maxCompareOmzet = Math.max(
    1,
    ...multiMonthCards.map((c) => c.omzetSelected)
  );

  const channelBreakdown = [
    {
      name: 'Marketplace',
      color: '#0ea5e9',
      badge: 'bg-sky-500',
      metrics: current.marketplace,
      note: current.hasMpRealtime
        ? 'Real-Time MP (Shopee + Lazada)'
        : 'Real-Time MP tersedia mulai Jul 2026',
    },
    {
      name: 'Akuisisi',
      color: '#8b5cf6',
      badge: 'bg-violet-500',
      metrics: current.akuisisi,
      note: 'Essential, For Men, For Femme',
    },
    {
      name: 'CRM',
      color: '#10b981',
      badge: 'bg-emerald-500',
      metrics: current.crm,
      note: 'Repeat Order & Database',
    },
  ];

  const momLabelText = previous
    ? current.isCurrentPartialMonth && appleToApple
      ? `vs ${formatMonthLabel(previous.month, true)} (1–${current.activeDays})`
      : `vs ${formatMonthLabel(previous.month, true)}`
    : 'bln pertama';

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`Overview Performa — ${formatMonthLabel(month)}`}
        description="Konsolidasi Omzet Bersih & Kotor, Biaya, serta CAC seluruh entitas (Marketplace, Akuisisi, CRM)"
        rightSlot={
          current.isCurrentPartialMonth ? (
            <button
              onClick={() => setAppleToApple((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                appleToApple
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 shadow-xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
              title="Bandingkan tanggal 1–9 Desember vs 1–9 November agar apple-to-apple"
            >
              <CalendarRange className="h-3.5 w-3.5" />
              {appleToApple
                ? `Compare MTD Apple-to-Apple (Tgl 1–${current.activeDays})`
                : 'Compare Full Bulan Sebelumnya'}
            </button>
          ) : null
        }
      />

      {!current.hasMpRealtime ? (
        <InfoBanner tone="amber">
          <strong>Catatan Periode ({formatMonthLabel(month)}):</strong> Data ringkasan harian{' '}
          <code>Real Time Marketplace</code> pada workbook mulai tercatat pada{' '}
          <strong>Juli 2026</strong>. Untuk bulan ini, angka Marketplace di Overview bernilai Rp 0
          (namun data Iklan & Varian 5 Toko tetap tersedia lengkap di menu{' '}
          <strong>Marketplace</strong> dan <strong>Data Varian</strong>), sedangkan Akuisisi & CRM
          tercatat penuh.
        </InfoBanner>
      ) : null}

      <PeriksaDataBanners items={anomalies} maxVisible={2} />

      {/* Top Row KPIs: Biaya, Omzet Bersih, Omzet Kotor, CAC */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Biaya (All Entitas)"
          value={formatCompactIDR(current.total.biaya)}
          fullValue={formatIDR(current.total.biaya)}
          deltaPct={deltas?.biaya.pct}
          deltaLabel={momLabelText}
          invertGood={true}
          subtitle={`${formatNumber(current.total.closing)} closing`}
          icon={<Wallet className="h-5 w-5" />}
          accent="rose"
        />
        <KpiCard
          title="Omzet Bersih Total"
          value={formatCompactIDR(current.total.omzetBersih)}
          fullValue={formatIDR(current.total.omzetBersih)}
          deltaPct={deltas?.omzetBersih.pct}
          deltaLabel={momLabelText}
          badge={basis === 'bersih' ? 'Aktif' : undefined}
          subtitle={`ROAS ${safeDiv(current.total.omzetBersih, current.total.biaya).toFixed(2)}x`}
          icon={<TrendingUp className="h-5 w-5" />}
          accent="emerald"
        />
        <KpiCard
          title="Omzet Kotor Total"
          value={formatCompactIDR(current.total.omzetKotor)}
          fullValue={formatIDR(current.total.omzetKotor)}
          deltaPct={deltas?.omzetKotor.pct}
          deltaLabel={momLabelText}
          badge={basis === 'kotor' ? 'Aktif' : undefined}
          subtitle={`Selisih retur ${formatCompactIDR(current.total.returValue)}`}
          icon={<ShoppingBag className="h-5 w-5" />}
          accent="blue"
        />
        <KpiCard
          title={`CAC Gabungan (${basis === 'bersih' ? 'Bersih' : 'Kotor'})`}
          value={formatPct(current.total.cacSelected)}
          fullValue={`Biaya / Omzet ${basis} • ${formatNumber(current.total.botol)} botol`}
          deltaPct={deltas?.cac.pct}
          deltaLabel={momLabelText}
          invertGood={true}
          subtitle={`CAC Bersih ${formatPct(current.total.cacBersih)}`}
          icon={<Percent className="h-5 w-5" />}
          accent="amber"
        />
      </div>

      {/* Info Closing, Botol, Omzet per Closing & Rata-rata Harian */}
      <UnitInfoStrip
        closing={current.total.closing}
        botol={current.total.botol}
        omzetSelected={current.total.omzetSelected}
        activeDays={current.activeDays}
      />

      {/* Breakdown per Varian Seluruh Entitas */}
      <VariantEquationCard
        title={`Breakdown per Varian (Seluruh Entitas) — ${formatMonthLabel(month)}`}
        subtitle="Rincian Biaya, Omzet, CAC, Closing, dan Botol untuk Essential, For Men, & For Femme lintas MP, Akuisisi, & CRM"
        rows={variantCurrent.rows}
        totals={variantCurrent.totals}
        previous={variantPrevious}
        prevDescLabel={prevDescLabel}
        basis={basis}
        sourceNote="Konsolidasi data varian dari 5 Toko Marketplace + Akuisisi + CRM."
      />

      {/* Estimasi Card saat filter bulan berjalan */}
      {current.isCurrentPartialMonth && totalEst ? (
        <div className="relative overflow-hidden rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-5 text-white shadow-lg">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-2.5 py-1 text-[11px] font-semibold text-indigo-200 ring-1 ring-indigo-400/30">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                ESTIMASI REAL-TIME BULAN BERJALAN ({totalEst.elapsedDays} dari{' '}
                {totalEst.daysInMonth} hari terdata)
              </div>
              <h2 className="text-lg font-bold tracking-tight">
                Proyeksi Akhir {formatMonthLabel(month)} (Full {totalEst.daysInMonth} Hari)
              </h2>
              <p className="text-xs text-slate-300">
                Dihitung dari rata-rata harian MTD (1–{totalEst.elapsedDays}{' '}
                {formatMonthLabel(month)}) di seluruh entitas Marketplace, Akuisisi, dan CRM.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-4">
              <div className="rounded-xl bg-white/10 px-3.5 py-2.5 backdrop-blur-xs">
                <p className="text-[11px] text-slate-300">Est. Biaya Total</p>
                <p className="mt-0.5 text-base font-bold text-rose-300 tabular-nums">
                  {formatCompactIDR(totalEst.estFullTotalBiaya)}
                </p>
                <p className="text-[10px] text-slate-400 tabular-nums">
                  {formatCompactIDR(totalEst.avgHarianTotalBiaya)}/hr
                </p>
              </div>
              <div className="rounded-xl bg-white/10 px-3.5 py-2.5 backdrop-blur-xs">
                <p className="text-[11px] text-slate-300">Est. Omzet Bersih</p>
                <p className="mt-0.5 text-base font-bold text-emerald-300 tabular-nums">
                  {formatCompactIDR(totalEst.estFullOmzetBersih)}
                </p>
                <p className="text-[10px] text-slate-400 tabular-nums">
                  {formatCompactIDR(totalEst.avgHarianOmzetBersih)}/hr
                </p>
              </div>
              <div className="rounded-xl bg-white/10 px-3.5 py-2.5 backdrop-blur-xs">
                <p className="text-[11px] text-slate-300">Est. Omzet Kotor</p>
                <p className="mt-0.5 text-base font-bold text-sky-300 tabular-nums">
                  {formatCompactIDR(totalEst.estFullOmzetKotor)}
                </p>
                <p className="text-[10px] text-slate-400 tabular-nums">
                  {formatCompactIDR(totalEst.avgHarianOmzetKotor)}/hr
                </p>
              </div>
              <div className="rounded-xl bg-white/10 px-3.5 py-2.5 backdrop-blur-xs">
                <p className="text-[11px] text-slate-300">Est. CAC ({basis})</p>
                <p className="mt-0.5 text-base font-bold text-amber-300 tabular-nums">
                  {formatPct(totalEst.cacEst)}
                </p>
                <button
                  onClick={onNavigateEstimasi}
                  className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-semibold text-indigo-300 hover:text-white"
                >
                  Detail & Simulator <ArrowUpRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Daily Chart + Channel Contribution */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-2">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Grafik Harian per Kanal ({formatMonthLabel(month)})
              </h3>
              <p className="text-xs text-slate-500">
                Kontribusi harian{' '}
                {dailyMetric === 'omzet'
                  ? `Omzet (${basis === 'bersih' ? 'Bersih' : 'Kotor'})`
                  : 'Biaya'}{' '}
                dari Marketplace, Akuisisi, dan CRM
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                onClick={() => setDailyMetric('omzet')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  dailyMetric === 'omzet'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Omzet Harian
              </button>
              <button
                onClick={() => setDailyMetric('biaya')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  dailyMetric === 'biaya'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Biaya Harian
              </button>
            </div>
          </div>

          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={dailySeries}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  yAxisId="left"
                  tickFormatter={(v) =>
                    v >= 1_000_000_000
                      ? `${(v / 1e9).toFixed(1)}M`
                      : `${(v / 1e6).toFixed(0)}Jt`
                  }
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
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                {dailyMetric === 'omzet' ? (
                  <>
                    <Bar
                      yAxisId="left"
                      dataKey="mpOmzet"
                      name="Marketplace"
                      stackId="a"
                      fill="#0ea5e9"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="akuisisiOmzet"
                      name="Akuisisi"
                      stackId="a"
                      fill="#8b5cf6"
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="crmOmzet"
                      name="CRM"
                      stackId="a"
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                    />
                  </>
                ) : (
                  <>
                    <Bar
                      yAxisId="left"
                      dataKey="mpBiaya"
                      name="Biaya Marketplace"
                      stackId="b"
                      fill="#0284c7"
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="akuisisiBiaya"
                      name="Biaya Akuisisi"
                      stackId="b"
                      fill="#7c3aed"
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="crmBiaya"
                      name="Biaya CRM"
                      stackId="b"
                      fill="#059669"
                      radius={[4, 4, 0, 0]}
                    />
                  </>
                )}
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

        {/* Channel Contribution Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Kontribusi per Entitas</h3>
              <p className="text-xs text-slate-500">
                Porsi Omzet ({basis}), Biaya, & CAC masing-masing kanal
              </p>
            </div>
            <Layers className="h-4 w-4 text-slate-400" />
          </div>

          <div className="space-y-4">
            {channelBreakdown.map((ch) => {
              const omzShare = safeDiv(
                ch.metrics.omzetSelected,
                current.total.omzetSelected
              );
              const biayaShare = safeDiv(ch.metrics.biaya, current.total.biaya);
              return (
                <div
                  key={ch.name}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`h-3 w-3 rounded-full ${ch.badge}`} />
                      <div>
                        <p className="text-sm font-bold text-slate-800">{ch.name}</p>
                        <p className="text-[11px] text-slate-500">{ch.note}</p>
                      </div>
                    </div>
                    <span className="rounded-lg bg-white px-2 py-1 text-xs font-bold text-slate-800 ring-1 ring-slate-200 tabular-nums">
                      CAC {formatPct(ch.metrics.cacSelected)}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <p className="text-slate-500">
                        Omzet ({basis}) • {(omzShare * 100).toFixed(1)}%
                      </p>
                      <p className="font-bold text-slate-900 tabular-nums">
                        {formatCompactIDR(ch.metrics.omzetSelected)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">
                        Biaya • {(biayaShare * 100).toFixed(1)}%
                      </p>
                      <p className="font-bold text-rose-700 tabular-nums">
                        {formatCompactIDR(ch.metrics.biaya)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, omzShare * 100)}%`,
                        backgroundColor: ch.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Multi-Month Comparison Cards & Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Perbandingan Bulan-Bulan Sebelumnya (Month-over-Month)
            </h3>
            <p className="text-xs text-slate-500">
              Komparasi Omzet ({basis === 'bersih' ? 'Bersih' : 'Kotor'}), Biaya, dan CAC{' '}
              {compareRange} bulan terakhir hingga {formatMonthLabel(month)}
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              onClick={() => setCompareRange(6)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                compareRange === 6 ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              6 Bulan Terakhir
            </button>
            <button
              onClick={() => setCompareRange(12)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                compareRange === 12 ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Semua (Jan–Des)
            </button>
          </div>
        </div>

        {/* Attractive Month Cards Grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {multiMonthCards.map((c) => {
            const isSelected = c.month === month;
            const barWidth = Math.max(8, (c.omzetSelected / maxCompareOmzet) * 100);
            return (
              <div
                key={c.month}
                className={`relative rounded-xl border p-3.5 transition-all ${
                  isSelected
                    ? 'border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/20'
                    : 'border-slate-200 bg-slate-50/40 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">{c.label}</span>
                  {c.summary.isCurrentPartialMonth ? (
                    <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                      MTD {c.summary.activeDays}hr
                    </span>
                  ) : isSelected ? (
                    <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      Dipilih
                    </span>
                  ) : null}
                </div>

                <p className="mt-2 text-base font-bold text-slate-900 tabular-nums">
                  {formatCompactIDR(c.omzetSelected)}
                </p>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Biaya {formatCompactIDR(c.biaya)}</span>
                  <span className="font-semibold text-slate-700 tabular-nums">
                    CAC {formatPct(c.cac, 1)}
                  </span>
                </div>

                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full ${
                      isSelected ? 'bg-emerald-500' : 'bg-slate-400'
                    }`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>

                <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/70 pt-2">
                  <DeltaBadge pct={c.omzDelta} label="" />
                  {c.cacDelta !== null ? (
                    <span
                      className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${
                        c.cacDelta <= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {c.cacDelta > 0 ? (
                        <ArrowUpRight className="h-3 w-3" />
                      ) : (
                        <ArrowDownRight className="h-3 w-3" />
                      )}
                      CAC {c.cacDelta > 0 ? '+' : ''}
                      {(c.cacDelta * 100).toFixed(1)}%
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        {/* Multi-Month Trend Chart */}
        <div className="mt-6 h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={multiMonthCards}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                yAxisId="left"
                tickFormatter={(v) => `${(v / 1e9).toFixed(1)}M`}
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
              <Tooltip content={<ChartTooltipCard labelPrefix="Bulan " />} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar
                yAxisId="left"
                dataKey="omzetBersih"
                name="Omzet Bersih"
                fill="#10b981"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                yAxisId="left"
                dataKey="omzetKotor"
                name="Omzet Kotor"
                fill="#38bdf8"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                yAxisId="left"
                dataKey="biaya"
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
                strokeWidth={2.5}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
