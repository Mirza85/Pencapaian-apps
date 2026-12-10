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
  Store,
  Wallet,
  TrendingUp,
  Percent,
  RotateCcw,
  Award,
  Download,
  AlertTriangle,
  Megaphone,
  CalendarRange,
} from 'lucide-react';
import type { DataBasis, ZymunoDataset } from '../types/zymuno';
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
import { getMarketplaceAnalytics, type MpFilterScope } from '../utils/analytics';
import { exportRowsToCsv } from '../utils/xlsxImporter';
import {
  ChartTooltipCard,
  InfoBanner,
  KpiCard,
  SectionHeader,
} from '../components/CommonUI';

interface MarketplaceViewProps {
  dataset: ZymunoDataset;
  month: string;
  basis: DataBasis;
}

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({
  dataset,
  month,
  basis,
}) => {
  const [scope, setScope] = useState<MpFilterScope>('semua');
  const [sameDateMtd, setSameDateMtd] = useState<boolean>(true);

  const current = useMemo(
    () => getMarketplaceAnalytics(dataset, month, scope, basis),
    [dataset, month, scope, basis]
  );

  const isPartialCurrentMonth =
    month === dataset.metadata.currentMonth &&
    current.activeDays > 0 &&
    current.activeDays < current.daysInMonth;

  const prevMonthKey = getPrevMonth(month);
  const previous = useMemo(
    () =>
      prevMonthKey
        ? getMarketplaceAnalytics(
            dataset,
            prevMonthKey,
            scope,
            basis,
            isPartialCurrentMonth && sameDateMtd ? current.activeDays : undefined
          )
        : null,
    [dataset, prevMonthKey, scope, basis, isPartialCurrentMonth, sameDateMtd, current.activeDays]
  );

  const momLabel = previous
    ? isPartialCurrentMonth && sameDateMtd
      ? `vs ${formatMonthLabel(previous.month, true)} (1–${current.activeDays})`
      : `vs ${formatMonthLabel(previous.month, true)}`
    : undefined;

  // Detect high-retur anomaly days (> 4% retur or top retur days)
  const highReturDays = useMemo(() => {
    return current.dailySeries
      .filter((d) => d.returValue > 0 && d.omzetKotor > 0)
      .map((d) => ({
        ...d,
        returPct: d.returValue / d.omzetKotor,
      }))
      .sort((a, b) => b.returValue - a.returValue)
      .slice(0, 5);
  }, [current]);

  const scopeLabel =
    scope === 'semua'
      ? 'Semua Marketplace (Shopee + Lazada)'
      : scope === 'shopee'
      ? 'Kanal Shopee'
      : scope === 'lazada'
      ? 'Kanal Lazada'
      : dataset.stores.find((s) => s.id === scope)?.name || scope;

  const handleExportCsv = () => {
    exportRowsToCsv(
      `zymuno-marketplace-${scope}-${month}.csv`,
      [
        'Tanggal',
        'Omzet Bersih',
        'Omzet Kotor',
        'Biaya Total',
        'Biaya Iklan',
        'Biaya Platform',
        'Retur Value',
        'Closing',
        'CAC %',
      ],
      current.dailySeries.map((d) => [
        d.date,
        Math.round(d.omzetBersih),
        Math.round(d.omzetKotor),
        Math.round(d.biaya),
        Math.round(d.biayaIklan),
        Math.round(d.biayaPlatform),
        Math.round(d.returValue),
        d.closing,
        (d.cac * 100).toFixed(2) + '%',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`Marketplace — ${scopeLabel}`}
        description={`Analisis performa harian, retur/refund, efektivitas tipe iklan, dan perbandingan toko (${formatMonthLabel(month)})`}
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
            <span className="rounded bg-black/10 px-1 py-0.5 text-[10px]">
              {st.status}
            </span>
          </button>
        ))}
      </div>

      {current.isStoreScope ? (
        <InfoBanner tone="info">
          <strong>Mode Toko Individu ({scopeLabel}):</strong> Menampilkan data{' '}
          <strong>Biaya Iklan</strong>, <strong>Omzet Iklan</strong>, serta{' '}
          <strong>Omzet & Pesanan per Varian Produk</strong> langsung dari sheet toko. Biaya
          platform/retur teragregasi tersedia pada filter <strong>Semua MP</strong>,{' '}
          <strong>Shopee</strong>, dan <strong>Lazada</strong> (Jul–Des 2026).
        </InfoBanner>
      ) : !current.hasRealtimeSummary ? (
        <InfoBanner tone="amber">
          <strong>Fallback Data Iklan Toko ({formatMonthLabel(month)}):</strong> Tab{' '}
          <code>Real Time Marketplace</code> mulai tersedia Juli 2026, sehingga untuk{' '}
          {formatMonthLabel(month)} grafik ini menampilkan konsolidasi{' '}
          <strong>Biaya Iklan & Omzet Produk/Iklan</strong> dari 5 sheet toko.
        </InfoBanner>
      ) : null}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title={current.isStoreScope ? 'Biaya Iklan Toko' : 'Total Biaya Marketplace'}
          value={formatCompactIDR(current.biayaTotal)}
          fullValue={formatIDR(current.biayaTotal)}
          deltaPct={
            previous ? calcDelta(current.biayaTotal, previous.biayaTotal).pct : undefined
          }
          deltaLabel={momLabel}
          invertGood={true}
          subtitle={`Iklan ${formatCompactIDR(current.biayaIklan)}`}
          icon={<Wallet className="h-5 w-5" />}
          accent="rose"
        />
        <KpiCard
          title={
            current.isStoreScope
              ? 'Omzet Toko / Iklan'
              : `Omzet ${basis === 'bersih' ? 'Bersih' : 'Kotor'} MP`
          }
          value={formatCompactIDR(current.omzetSelected)}
          fullValue={formatIDR(current.omzetSelected)}
          deltaPct={
            previous
              ? calcDelta(current.omzetSelected, previous.omzetSelected).pct
              : undefined
          }
          deltaLabel={momLabel}
          subtitle={
            current.isStoreScope
              ? `Omzet Iklan ${formatCompactIDR(current.adOmzetTotal)}`
              : `Kotor ${formatCompactIDR(current.omzetKotor)} • Bersih ${formatCompactIDR(current.omzetBersih)}`
          }
          icon={<TrendingUp className="h-5 w-5" />}
          accent="emerald"
        />
        <KpiCard
          title={current.isStoreScope ? 'CAC Iklan / Toko' : 'CAC Marketplace'}
          value={formatPct(current.cac)}
          fullValue={
            current.isStoreScope
              ? `ROAS ${current.roas.toFixed(2)}x • ${current.closing > 0 ? `${formatNumber(current.closing)} pesanan` : `${current.adChannels.length} format iklan`}`
              : `ROAS ${current.roas.toFixed(2)}x • ${formatNumber(current.closing)} closing`
          }
          deltaPct={previous ? calcDelta(current.cac, previous.cac).pct : undefined}
          deltaLabel={momLabel}
          invertGood={true}
          subtitle={`ROAS ${current.roas.toFixed(2)}x`}
          icon={<Percent className="h-5 w-5" />}
          accent="amber"
        />
        <KpiCard
          title={current.isStoreScope ? 'Performa Iklan Toko' : 'Retur & Refund MP'}
          value={
            current.isStoreScope
              ? `${current.adRoas.toFixed(2)}x Ad ROAS`
              : formatCompactIDR(current.returValue)
          }
          fullValue={
            current.isStoreScope
              ? `Spend Iklan ${formatIDR(current.adSpendTotal)}`
              : `${formatNumber(current.returPaket)} paket / ${formatNumber(current.returBotol)} botol retur`
          }
          deltaPct={
            !current.isStoreScope && previous
              ? calcDelta(current.returValue, previous.returValue).pct
              : undefined
          }
          deltaLabel={momLabel}
          invertGood={true}
          subtitle={
            current.isStoreScope
              ? `ACOS / CAC Iklan ${formatPct(current.adCac)}`
              : `Rate Retur ${formatPct(current.returPct)}`
          }
          icon={<RotateCcw className="h-5 w-5" />}
          accent="indigo"
        />
      </div>

      {/* Daily Trend Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Tren Harian {scopeLabel} ({formatMonthLabel(month)})
            </h3>
            <p className="text-xs text-slate-500">
              Omzet ({basis}), Total Biaya, Retur Harian, dan Rasio CAC%
            </p>
          </div>
          {!current.isStoreScope && current.biayaPlatform > 0 ? (
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                Biaya Platform: <strong>{formatCompactIDR(current.biayaPlatform)}</strong>
              </span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                Non-Iklan: <strong>{formatCompactIDR(current.biayaNonIklan)}</strong>
              </span>
            </div>
          ) : null}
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
                fill="#0ea5e9"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                yAxisId="left"
                dataKey="biaya"
                name="Total Biaya"
                fill="#f43f5e"
                radius={[4, 4, 0, 0]}
              />
              {!current.isStoreScope ? (
                <Bar
                  yAxisId="left"
                  dataKey="returValue"
                  name="Value Retur"
                  fill="#a855f7"
                  radius={[4, 4, 0, 0]}
                />
              ) : null}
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

      {/* Evaluation Extras: Store Leaderboard + Ad Channel Efficiency Matrix + High Retur Monitor */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Store Leaderboard */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Award className="h-4 w-4 text-amber-500" />
                Leaderboard & Efisiensi 5 Toko (Mall vs Non-Mall)
              </h3>
              <p className="text-xs text-slate-500">
                Klik baris toko untuk filter langsung ke toko tersebut
              </p>
            </div>
            <Store className="h-4 w-4 text-slate-400" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 pr-3">Toko</th>
                  <th className="py-2.5 px-2 text-right">Biaya Iklan</th>
                  <th className="py-2.5 px-2 text-right">Omzet Iklan</th>
                  <th className="py-2.5 px-2 text-right">Ad ROAS</th>
                  <th className="py-2.5 pl-2 text-right">Omzet Produk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {current.storeLeaderboard.map((st) => (
                  <tr
                    key={st.storeId}
                    onClick={() => setScope(st.storeId)}
                    className={`cursor-pointer transition hover:bg-sky-50/60 ${
                      scope === st.storeId ? 'bg-sky-50 font-semibold' : ''
                    }`}
                  >
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-slate-800">{st.storeName}</div>
                      <div className="text-[10px] text-slate-500">
                        {st.kanal.toUpperCase()} • {st.status}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right text-rose-700 tabular-nums">
                      {formatCompactIDR(st.biayaIklan)}
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-800 tabular-nums">
                      {formatCompactIDR(st.omzetIklan)}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                          st.roas >= 5
                            ? 'bg-emerald-50 text-emerald-700'
                            : st.roas >= 2
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {st.roas.toFixed(1)}x
                      </span>
                    </td>
                    <td className="py-2.5 pl-2 text-right font-semibold text-emerald-700 tabular-nums">
                      {st.variantOmzet > 0 ? formatCompactIDR(st.variantOmzet) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Ad Format Efficiency Matrix */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Megaphone className="h-4 w-4 text-sky-500" />
                Efisiensi Format Iklan ({scopeLabel})
              </h3>
              <p className="text-xs text-slate-500">
                Spend, Omzet Teratribusi, ROAS, dan Porsi Budget ({formatMonthLabel(month)})
              </p>
            </div>
          </div>

          {current.adChannels.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Tidak ada aktivitas iklan tercatat pada filter ini.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto pr-1">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-white">
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-2 pr-2">Tipe Iklan</th>
                    <th className="py-2 px-2 text-right">Biaya</th>
                    <th className="py-2 px-2 text-right">Omzet Iklan</th>
                    <th className="py-2 px-2 text-right">ROAS</th>
                    <th className="py-2 pl-2 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {current.adChannels.map((ad) => (
                    <tr key={ad.key} className="hover:bg-slate-50">
                      <td className="py-2 pr-2 font-medium text-slate-800">
                        {AD_CHANNEL_LABELS[ad.key] || ad.key}
                      </td>
                      <td className="py-2 px-2 text-right text-rose-700 tabular-nums">
                        {formatCompactIDR(ad.biaya)}
                      </td>
                      <td className="py-2 px-2 text-right text-emerald-700 tabular-nums">
                        {formatCompactIDR(ad.omzet)}
                      </td>
                      <td className="py-2 px-2 text-right font-bold text-slate-800 tabular-nums">
                        {ad.biaya > 0 ? `${ad.roas.toFixed(1)}x` : ad.omzet > 0 ? 'Organik/Aff' : '—'}
                      </td>
                      <td className="py-2 pl-2 text-right text-slate-500 tabular-nums">
                        {(ad.shareBiaya * 100).toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* High-Retur Anomaly Radar */}
      {!current.isStoreScope && highReturDays.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-purple-600" />
                Radar Evaluasi Hari dengan Retur & Refund Tertinggi
              </h3>
              <p className="text-xs text-slate-500">
                Top 5 hari dengan nilai pengembalian terbesar untuk investigasi operasional / kurir
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {highReturDays.map((d) => (
              <div
                key={d.date}
                className="rounded-xl border border-purple-100 bg-purple-50/40 p-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">{d.date}</span>
                  <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-700">
                    {(d.returPct * 100).toFixed(1)}%
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-purple-900 tabular-nums">
                  {formatCompactIDR(d.returValue)}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  Dari Kotor {formatCompactIDR(d.omzetKotor)}
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};
