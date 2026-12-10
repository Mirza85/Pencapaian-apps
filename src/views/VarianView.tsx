import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { Package, Wallet, TrendingUp, Percent, Layers, CalendarRange } from 'lucide-react';
import type { DataBasis, ZymunoDataset } from '../types/zymuno';
import {
  calcDelta,
  formatCompactIDR,
  formatIDR,
  formatMonthLabel,
  formatNumber,
  formatPct,
  getPrevMonth,
  VARIANT_LABELS,
} from '../utils/formatters';
import {
  getVariantAnalytics,
  type VariantEntityScope,
} from '../utils/analytics';
import { ChartTooltipCard, DeltaBadge, KpiCard, SectionHeader } from '../components/CommonUI';

interface VarianViewProps {
  dataset: ZymunoDataset;
  month: string;
  basis: DataBasis;
}

const VARIANT_COLORS: Record<string, { bg: string; hex: string; ring: string }> = {
  essential: {
    bg: 'bg-emerald-500',
    hex: '#10b981',
    ring: 'border-emerald-200 bg-emerald-50/40',
  },
  forMen: {
    bg: 'bg-sky-500',
    hex: '#0ea5e9',
    ring: 'border-sky-200 bg-sky-50/40',
  },
  forFemme: {
    bg: 'bg-rose-500',
    hex: '#f43f5e',
    ring: 'border-rose-200 bg-rose-50/40',
  },
};

export const VarianView: React.FC<VarianViewProps> = ({
  dataset,
  month,
  basis,
}) => {
  const [entityScope, setEntityScope] = useState<VariantEntityScope>('semua');
  const [storeFilter, setStoreFilter] = useState<string>('semua');
  const [sameDateMtd, setSameDateMtd] = useState<boolean>(true);

  const analytics = useMemo(
    () => getVariantAnalytics(dataset, month, entityScope, basis, storeFilter),
    [dataset, month, entityScope, basis, storeFilter]
  );

  const isPartialCurrentMonth =
    month === dataset.metadata.currentMonth &&
    analytics.activeDays > 0 &&
    analytics.activeDays < analytics.daysInMonth;

  const prevMonthKey = getPrevMonth(month);
  const previous = useMemo(
    () =>
      prevMonthKey
        ? getVariantAnalytics(
            dataset,
            prevMonthKey,
            entityScope,
            basis,
            storeFilter,
            isPartialCurrentMonth && sameDateMtd ? analytics.activeDays : undefined
          )
        : null,
    [dataset, prevMonthKey, entityScope, basis, storeFilter, isPartialCurrentMonth, sameDateMtd, analytics.activeDays]
  );

  const momLabel = previous
    ? isPartialCurrentMonth && sameDateMtd
      ? `vs ${formatMonthLabel(prevMonthKey!, true)} (1–${analytics.activeDays})`
      : `vs ${formatMonthLabel(prevMonthKey!, true)}`
    : undefined;

  const trendChartData = useMemo(
    () =>
      analytics.monthlyTrend.map((t) => ({
        ...t,
        label: formatMonthLabel(t.month, true),
      })),
    [analytics.monthlyTrend]
  );

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`Data Varian Produk — ${formatMonthLabel(month)}`}
        description="Perbandingan Biaya, Omzet, CAC, dan Kontribusi untuk Zymuno Essential, For Men, dan For Femme"
        rightSlot={
          isPartialCurrentMonth ? (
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
                ? `MTD Sama Tanggal (1–${analytics.activeDays})`
                : 'Compare Full Bln Lalu'}
            </button>
          ) : null
        }
      />

      {/* Entity & Store Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-1 text-xs font-bold uppercase tracking-wider text-slate-400">
            Entitas:
          </span>
          {(
            [
              ['semua', 'Semua Entitas'],
              ['marketplace', 'Marketplace (5 Toko)'],
              ['akuisisi', 'Akuisisi'],
              ['crm', 'CRM'],
            ] as [VariantEntityScope, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setEntityScope(id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                entityScope === id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {(entityScope === 'semua' || entityScope === 'marketplace') && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Toko MP:</span>
            <select
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500"
            >
              <option value="semua">Semua Toko</option>
              <option value="shopee">Shopee (Semua)</option>
              <option value="lazada">Lazada (Semua)</option>
              {dataset.stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.kanal})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Aggregate Totals KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Biaya Varian"
          value={formatCompactIDR(analytics.totals.biaya)}
          fullValue={formatIDR(analytics.totals.biaya)}
          deltaPct={
            previous
              ? calcDelta(analytics.totals.biaya, previous.totals.biaya).pct
              : undefined
          }
          deltaLabel={momLabel}
          invertGood={true}
          subtitle={`Scope: ${entityScope}`}
          icon={<Wallet className="h-5 w-5" />}
          accent="rose"
        />
        <KpiCard
          title={`Total Omzet Varian (${basis})`}
          value={formatCompactIDR(analytics.totals.omzetSelected)}
          fullValue={formatIDR(analytics.totals.omzetSelected)}
          deltaPct={
            previous
              ? calcDelta(
                  analytics.totals.omzetSelected,
                  previous.totals.omzetSelected
                ).pct
              : undefined
          }
          deltaLabel={momLabel}
          subtitle={`Kotor ${formatCompactIDR(analytics.totals.omzetKotor)}`}
          icon={<TrendingUp className="h-5 w-5" />}
          accent="emerald"
        />
        <KpiCard
          title="CAC Rata-rata Varian"
          value={formatPct(analytics.totals.cac)}
          fullValue={`Biaya / Omzet ${basis}`}
          deltaPct={
            previous ? calcDelta(analytics.totals.cac, previous.totals.cac).pct : undefined
          }
          deltaLabel={momLabel}
          invertGood={true}
          subtitle="Blended seluruh varian"
          icon={<Percent className="h-5 w-5" />}
          accent="amber"
        />
        <KpiCard
          title="Total Pesanan / Closing"
          value={formatNumber(analytics.totals.closingOrPesanan)}
          fullValue={`${formatNumber(analytics.totals.botol)} botol / unit`}
          deltaPct={
            previous
              ? calcDelta(
                  analytics.totals.closingOrPesanan,
                  previous.totals.closingOrPesanan
                ).pct
              : undefined
          }
          deltaLabel={momLabel}
          subtitle={`${formatNumber(analytics.totals.botol)} botol tercatat`}
          icon={<Package className="h-5 w-5" />}
          accent="blue"
        />
      </div>

      {/* 3 Variant Showcase Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {analytics.rows.map((row) => {
          const style = VARIANT_COLORS[row.variant];
          const prevVar = previous?.rows.find((p) => p.variant === row.variant);
          const varOmzDelta = prevVar
            ? calcDelta(row.omzetSelected, prevVar.omzetSelected).pct
            : undefined;
          return (
            <div
              key={row.variant}
              className={`rounded-2xl border p-5 shadow-xs transition hover:shadow-md ${style.ring}`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className={`h-3.5 w-3.5 rounded-full ${style.bg}`} />
                  <h3 className="text-base font-bold text-slate-900">
                    {VARIANT_LABELS[row.variant]}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  {varOmzDelta !== undefined ? (
                    <DeltaBadge pct={varOmzDelta} label="" />
                  ) : null}
                  <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-slate-800 shadow-2xs ring-1 ring-slate-200 tabular-nums">
                    Share {(row.kontribusiOmzetPct * 100).toFixed(1)}%
                  </span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-white p-3.5 ring-1 ring-slate-200/70">
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Biaya</p>
                  <p className="mt-0.5 text-sm font-bold text-rose-700 tabular-nums">
                    {formatCompactIDR(row.biaya)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-500">
                    Omzet ({basis})
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-emerald-700 tabular-nums">
                    {formatCompactIDR(row.omzetSelected)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-500">CAC</p>
                  <p className="mt-0.5 text-sm font-bold text-amber-600 tabular-nums">
                    {formatPct(row.cac)}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Closing/Pesanan: <strong className="text-slate-900">{formatNumber(row.closingOrPesanan)}</strong>
                </span>
                <span>
                  ROAS: <strong className="text-slate-900">{row.roas.toFixed(2)}x</strong>
                </span>
              </div>

              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/80 ring-1 ring-slate-200/60">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.min(100, row.kontribusiOmzetPct * 100)}%`,
                    backgroundColor: style.hex,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Variant Charts: Bar comparison + 12-Month Trend */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="mb-1 text-base font-bold text-slate-900">
            Tren Omzet per Varian (Jan–Des 2026)
          </h3>
          <p className="mb-4 text-xs text-slate-500">
            Pertumbuhan omzet masing-masing varian sepanjang 2026
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  tickFormatter={(v) => `${(v / 1e9).toFixed(1)}M`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltipCard labelPrefix="Bulan " />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="essentialOmzet"
                  name="Zymuno Essential"
                  stackId="v"
                  fill="#10b981"
                />
                <Bar
                  dataKey="forMenOmzet"
                  name="Zymuno For Men"
                  stackId="v"
                  fill="#0ea5e9"
                />
                <Bar
                  dataKey="forFemmeOmzet"
                  name="Zymuno For Femme"
                  stackId="v"
                  fill="#f43f5e"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="mb-1 flex items-center gap-2 text-base font-bold text-slate-900">
            <Layers className="h-4 w-4 text-amber-500" />
            Tren Efisiensi CAC per Varian (Jan–Des 2026)
          </h3>
          <p className="mb-4 text-xs text-slate-500">
            Rasio Biaya / Omzet (%) bulanan per varian (lebih rendah lebih efisien)
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  tickFormatter={(v) => `${(v * 100).toFixed(0)}%`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltipCard labelPrefix="Bulan " />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="essentialCac"
                  name="CAC Essential"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="forMenCac"
                  name="CAC For Men"
                  stroke="#0ea5e9"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="forFemmeCac"
                  name="CAC For Femme"
                  stroke="#f43f5e"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Detailed Variant Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="mb-3 text-base font-bold text-slate-900">
          Ringkasan Tabel Varian — {formatMonthLabel(month)}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-2.5 pr-4">Varian</th>
                <th className="py-2.5 px-3 text-right">Biaya</th>
                <th className="py-2.5 px-3 text-right">Omzet Bersih</th>
                <th className="py-2.5 px-3 text-right">Omzet Kotor</th>
                <th className="py-2.5 px-3 text-right">CAC ({basis})</th>
                <th className="py-2.5 px-3 text-right">ROAS</th>
                <th className="py-2.5 px-3 text-right">Closing/Order</th>
                <th className="py-2.5 pl-3 text-right">Kontribusi Omzet</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics.rows.map((r) => (
                <tr key={r.variant} className="hover:bg-slate-50">
                  <td className="py-3 pr-4 font-bold text-slate-900">
                    {VARIANT_LABELS[r.variant]}
                  </td>
                  <td className="py-3 px-3 text-right text-rose-700 tabular-nums">
                    {formatIDR(r.biaya)}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-emerald-700 tabular-nums">
                    {formatIDR(r.omzetBersih)}
                  </td>
                  <td className="py-3 px-3 text-right text-slate-700 tabular-nums">
                    {formatIDR(r.omzetKotor)}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-amber-600 tabular-nums">
                    {formatPct(r.cac)}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-slate-800 tabular-nums">
                    {r.roas.toFixed(2)}x
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    {formatNumber(r.closingOrPesanan)}
                  </td>
                  <td className="py-3 pl-3 text-right font-bold text-slate-800 tabular-nums">
                    {(r.kontribusiOmzetPct * 100).toFixed(1)}%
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
