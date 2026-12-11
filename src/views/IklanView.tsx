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
  Megaphone,
  CalendarRange,
  Download,
  TrendingUp,
  Store,
} from 'lucide-react';
import type { ZymunoDataset } from '../types/zymuno';
import {
  AD_CHANNEL_LABELS,
  calcDelta,
  formatCompactIDR,
  formatIDR,
  formatMonthLabel,
  formatNumber,
  formatPct,
  getPrevMonth,
} from '../utils/formatters';
import {
  getDataAnomalies,
  getIklanAnalytics,
  type MpFilterScope,
} from '../utils/analytics';
import { exportRowsToCsv } from '../utils/xlsxImporter';
import {
  ChartTooltipCard,
  DeltaBadge,
  KpiCard,
  PeriksaDataBanners,
  SectionHeader,
} from '../components/CommonUI';

interface IklanViewProps {
  dataset: ZymunoDataset;
  month: string;
}

const AD_BAR_COLORS = [
  '#0ea5e9',
  '#f59e0b',
  '#10b981',
  '#8b5cf6',
  '#ec4899',
  '#64748b',
];

export const IklanView: React.FC<IklanViewProps> = ({ dataset, month }) => {
  const [scope, setScope] = useState<MpFilterScope>('semua');
  const [sameDateMtd, setSameDateMtd] = useState<boolean>(true);

  const current = useMemo(
    () => getIklanAnalytics(dataset, month, scope),
    [dataset, month, scope]
  );

  const isPartialCurrentMonth =
    month === dataset.metadata.currentMonth &&
    current.activeDays > 0 &&
    current.activeDays < current.daysInMonth;

  const prevMonthKey = getPrevMonth(month);
  const capDays =
    isPartialCurrentMonth && sameDateMtd ? current.activeDays : undefined;

  const previous = useMemo(
    () =>
      prevMonthKey
        ? getIklanAnalytics(dataset, prevMonthKey, scope, capDays)
        : null,
    [dataset, prevMonthKey, scope, capDays]
  );

  const anomalies = useMemo(
    () => getDataAnomalies(dataset, month, 'marketplace'),
    [dataset, month]
  );

  const prevDescLabel = prevMonthKey
    ? isPartialCurrentMonth && sameDateMtd
      ? `${formatMonthLabel(prevMonthKey).split(' ')[0]} tgl 1–${current.activeDays}`
      : formatMonthLabel(prevMonthKey)
    : '';

  const biayaDelta = previous
    ? calcDelta(current.totalBiayaIklan, previous.totalBiayaIklan).pct
    : null;
  const omzetDelta = previous
    ? calcDelta(current.totalOmzetIklan, previous.totalOmzetIklan).pct
    : null;
  const roasDelta = previous ? calcDelta(current.roas, previous.roas).pct : null;
  const acosDiff = previous
    ? (current.acosRatio - previous.acosRatio) * 100
    : null;

  const handleExportCsv = () => {
    exportRowsToCsv(
      `zymuno-iklan-${scope}-${month}.csv`,
      ['Tanggal', 'Biaya Iklan', 'Subsidi', 'Omzet Iklan', 'ROAS', 'ACOS %'],
      current.dailySeries.map((d) => [
        d.date,
        Math.round(d.biayaIklan),
        Math.round(d.subsidi),
        Math.round(d.omzetIklan),
        d.roas.toFixed(2),
        (d.acosRatio * 100).toFixed(2) + '%',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`Performa Iklan Toko — ${formatMonthLabel(month)}`}
        description="Analitik Biaya Iklan, Omzet Iklan per format (CPAS, GMV Max, Keyword, Live, Affiliate) & efisiensi ROAS tiap toko"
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
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        }
      />

      {/* Kanal & Store Filter Pills */}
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
          </button>
        ))}
      </div>

      <PeriksaDataBanners items={anomalies} />

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Biaya Iklan"
          value={formatCompactIDR(current.totalBiayaIklan)}
          subtitle={`Subsidi/Voucher: ${formatCompactIDR(current.totalSubsidi)}`}
          deltaPct={biayaDelta}
          deltaLabel={prevDescLabel ? `vs ${prevDescLabel}` : 'vs bln lalu'}
          invertGood
          accent="rose"
          icon={<Megaphone className="h-5 w-5" />}
        />
        <KpiCard
          title="Total Omzet Iklan"
          value={formatCompactIDR(current.totalOmzetIklan)}
          subtitle={`Omzet produk toko: ${formatCompactIDR(current.storeVariantOmzet)}`}
          deltaPct={omzetDelta}
          deltaLabel={prevDescLabel ? `vs ${prevDescLabel}` : 'vs bln lalu'}
          accent="emerald"
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <KpiCard
          title="ROAS Iklan"
          value={`${current.roas.toFixed(2)}x`}
          subtitle={`${current.activeDays} hari aktif (tgl 1–${current.activeDays})`}
          deltaPct={roasDelta}
          deltaLabel={prevDescLabel ? `vs ${prevDescLabel}` : 'vs bln lalu'}
          accent="blue"
          icon={<Store className="h-5 w-5" />}
        />
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            ACOS / Rasio Iklan
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl">
            {formatPct(current.acosRatio)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Biaya iklan ÷ Omzet iklan (termasuk subsidi)
          </p>
          <div className="mt-3 flex items-center justify-between text-xs">
            {acosDiff !== null ? (
              <DeltaBadge
                pct={previous ? calcDelta(current.acosRatio, previous.acosRatio).pct : null}
                invertGood
                label={prevDescLabel ? `vs ${prevDescLabel}` : 'vs bln lalu'}
              />
            ) : (
              <span className="text-slate-400">Baseline awal</span>
            )}
            <span className="font-semibold text-slate-700 tabular-nums">
              {formatNumber(current.storeVariantPesanan)} pesanan
            </span>
          </div>
        </div>
      </div>

      {/* Daily Ad Trend Chart + Format Attribution */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Tren Harian Biaya Iklan vs Omzet Iklan
              </h3>
              <p className="text-xs text-slate-500">
                Pergerakan harian sepanjang {formatMonthLabel(month)}
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              ROAS Rata-rata {current.roas.toFixed(2)}x
            </span>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={current.dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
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
                  tickFormatter={(v) => `${v.toFixed(1)}x`}
                  tick={{ fontSize: 11, fill: '#0284c7' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltipCard labelPrefix="Tgl " />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  yAxisId="left"
                  dataKey="omzetIklan"
                  name="Omzet Iklan"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  yAxisId="left"
                  dataKey="biayaIklan"
                  name="Biaya Iklan"
                  fill="#f43f5e"
                  radius={[4, 4, 0, 0]}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="roas"
                  name="ROAS (x)"
                  stroke="#0284c7"
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Format Attribution Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-base font-bold text-slate-900">
            Atribusi Per Jenis Iklan
          </h3>
          <p className="mb-4 text-xs text-slate-500">
            Porsi belanja & ROAS masing-masing format iklan
          </p>

          <div className="space-y-3">
            {current.adChannels.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                Belum ada rincian jenis iklan pada periode/filter ini.
              </p>
            ) : (
              current.adChannels.map((ad, idx) => (
                <div
                  key={ad.key}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor: AD_BAR_COLORS[idx % AD_BAR_COLORS.length],
                        }}
                      />
                      {AD_CHANNEL_LABELS[ad.key] || ad.key}
                    </span>
                    <span className="text-sky-700 tabular-nums">
                      ROAS {ad.roas.toFixed(2)}x
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                    <span>Biaya: {formatCompactIDR(ad.biaya)}</span>
                    <span>Omzet: {formatCompactIDR(ad.omzet)}</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, Math.max(2, ad.shareBiaya * 100))}%`,
                        backgroundColor: AD_BAR_COLORS[idx % AD_BAR_COLORS.length],
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Store Leaderboard */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Performa Iklan Per Toko ({formatMonthLabel(month)})
            </h3>
            <p className="text-xs text-slate-500">
              Perbandingan efisiensi iklan antar toko Shopee & Lazada
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-2.5 pr-4">Toko</th>
                <th className="py-2.5 px-3">Kanal</th>
                <th className="py-2.5 px-3 text-right">Biaya Iklan</th>
                <th className="py-2.5 px-3 text-right">Subsidi</th>
                <th className="py-2.5 px-3 text-right">Omzet Iklan</th>
                <th className="py-2.5 px-3 text-right">ROAS</th>
                <th className="py-2.5 px-3 text-right">ACOS %</th>
                <th className="py-2.5 pl-3 text-right">Share Biaya</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {current.storeLeaderboard.map((st) => (
                <tr key={st.storeId} className="hover:bg-slate-50">
                  <td className="py-3 pr-4 font-bold text-slate-900">
                    {st.storeName}
                    <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {st.status}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        st.kanal === 'shopee'
                          ? 'bg-orange-100 text-orange-700'
                          : 'bg-indigo-100 text-indigo-700'
                      }`}
                    >
                      {st.kanal}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-rose-700 tabular-nums">
                    {formatIDR(st.biayaIklan)}
                  </td>
                  <td className="py-3 px-3 text-right text-slate-600 tabular-nums">
                    {formatIDR(st.subsidi)}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-emerald-700 tabular-nums">
                    {formatIDR(st.omzetIklan)}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-sky-700 tabular-nums">
                    {st.roas.toFixed(2)}x
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-amber-600 tabular-nums">
                    {formatPct(st.acosRatio)}
                  </td>
                  <td className="py-3 pl-3 text-right font-semibold text-slate-700 tabular-nums">
                    {(st.shareBiaya * 100).toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
