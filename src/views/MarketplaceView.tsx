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
  Award,
  Download,
  AlertTriangle,
  Megaphone,
  CalendarRange,
  PieChart as PieIcon,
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
  safeDiv,
} from '../utils/formatters';
import {
  getDataAnomalies,
  getMarketplaceAnalytics,
  type MpFilterScope,
} from '../utils/analytics';
import { exportRowsToCsv } from '../utils/xlsxImporter';
import {
  ChartTooltipCard,
  InfoBanner,
  PeriksaDataBanners,
  SectionHeader,
  UnitInfoStrip,
} from '../components/CommonUI';

interface MarketplaceViewProps {
  dataset: ZymunoDataset;
  month: string;
  basis: DataBasis;
}

const AD_BAR_COLORS = ['#0ea5e9', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899', '#64748b'];

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({
  dataset,
  month,
  basis,
}) => {
  const [scope, setScope] = useState<MpFilterScope>('semua');
  const [sameDateMtd, setSameDateMtd] = useState<boolean>(true);
  const [targetCacPct, setTargetCacPct] = useState<number>(25);

  const current = useMemo(
    () => getMarketplaceAnalytics(dataset, month, scope, basis),
    [dataset, month, scope, basis]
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
        ? getMarketplaceAnalytics(dataset, prevMonthKey, scope, basis, capDays)
        : null,
    [dataset, prevMonthKey, scope, basis, capDays]
  );

  // Also get Shopee & Lazada comparison for Attribution card
  const shopeeStats = useMemo(
    () => getMarketplaceAnalytics(dataset, month, 'shopee', basis),
    [dataset, month, basis]
  );
  const lazadaStats = useMemo(
    () => getMarketplaceAnalytics(dataset, month, 'lazada', basis),
    [dataset, month, basis]
  );

  const anomalies = useMemo(
    () => getDataAnomalies(dataset, month, 'marketplace'),
    [dataset, month]
  );

  // Detect high-retur anomaly days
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

  const prevDescLabel = prevMonthKey
    ? isPartialCurrentMonth && sameDateMtd
      ? `${formatMonthLabel(prevMonthKey).split(' ')[0]} tgl 1–${current.activeDays}`
      : formatMonthLabel(prevMonthKey)
    : '';

  const biayaDelta = previous
    ? calcDelta(current.biayaTotal, previous.biayaTotal).pct
    : null;
  const omzetDelta = previous
    ? calcDelta(current.omzetSelected, previous.omzetSelected).pct
    : null;
  const cacDiffPoints = previous ? (current.cac - previous.cac) * 100 : null;

  // Cost attribution items (Platform / Iklan / Non-Iklan vs Ad Format Attribution on store scope)
  const hasComponentSplit =
    !current.isStoreScope &&
    (current.biayaPlatform > 0 || current.biayaNonIklan > 0);

  const costAttrRows = hasComponentSplit
    ? [
        {
          label: 'Biaya platform',
          value: current.biayaPlatform,
          pctBiaya: safeDiv(current.biayaPlatform, current.biayaTotal),
          pctOmzet: safeDiv(current.biayaPlatform, current.omzetSelected),
          color: '#10b981',
        },
        {
          label: 'Biaya iklan',
          value: current.biayaIklan,
          pctBiaya: safeDiv(current.biayaIklan, current.biayaTotal),
          pctOmzet: safeDiv(current.biayaIklan, current.omzetSelected),
          color: '#f59e0b',
        },
        {
          label: 'Biaya non iklan',
          value: current.biayaNonIklan,
          pctBiaya: safeDiv(current.biayaNonIklan, current.biayaTotal),
          pctOmzet: safeDiv(current.biayaNonIklan, current.omzetSelected),
          color: '#ec4899',
        },
      ]
    : current.adChannels.slice(0, 4).map((ad, idx) => ({
        label: AD_CHANNEL_LABELS[ad.key] || ad.key,
        value: ad.biaya,
        pctBiaya: safeDiv(ad.biaya, current.biayaTotal),
        pctOmzet: safeDiv(ad.biaya, current.omzetSelected),
        color: AD_BAR_COLORS[idx % AD_BAR_COLORS.length],
      }));

  // CAC threshold logic (green < target + 0.5, yellow [target+0.5, target+1), red >= target+1)
  const cacPct = current.cac * 100;
  const greenMax = targetCacPct + 0.5;
  const redMin = targetCacPct + 1.0;
  const cacColorClass =
    cacPct < greenMax
      ? 'text-emerald-600'
      : cacPct < redMin
      ? 'text-amber-600'
      : 'text-rose-600';
  const diffFromTarget = cacPct - targetCacPct;
  const costPer100 = Math.round(cacPct);

  // Store total attribution denominator
  const sumStoreVarOmzet = current.storeLeaderboard.reduce(
    (s, st) => s + st.variantOmzet,
    0
  );
  const sumStoreAdSpend = current.storeLeaderboard.reduce(
    (s, st) => s + st.biayaIklan,
    0
  );
  const sumStoreAdOmzet = current.storeLeaderboard.reduce(
    (s, st) => s + st.omzetIklan,
    0
  );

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
        description={`Atribusi biaya, omzet bersih/kotor, retur, info closing & botol, serta efektivitas toko (${formatMonthLabel(month)})`}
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
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs">
              <span className="text-slate-500">Target CAC:</span>
              <input
                type="number"
                min={1}
                max={100}
                step={0.5}
                value={targetCacPct}
                onChange={(e) =>
                  setTargetCacPct(Math.max(1, Number(e.target.value) || 25))
                }
                className="w-12 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-center font-bold text-slate-900 outline-none focus:border-emerald-500 tabular-nums"
              />
              <span className="font-semibold text-slate-500">%</span>
            </div>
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

      {/* Anomaly Detection Alerts */}
      <PeriksaDataBanners items={anomalies} />

      {current.isStoreScope ? (
        <InfoBanner tone="info">
          <strong>Mode Toko Individu ({scopeLabel}):</strong> Menampilkan atribusi{' '}
          <strong>Format Iklan</strong> (Biaya & Omzet Iklan) serta{' '}
          <strong>Omzet & Pesanan Varian</strong> langsung dari sheet toko. Atribusi biaya
          platform/retur teragregasi tersedia pada filter <strong>Semua MP</strong>,{' '}
          <strong>Shopee</strong>, dan <strong>Lazada</strong> (Jul–Des 2026).
        </InfoBanner>
      ) : !current.hasRealtimeSummary ? (
        <InfoBanner tone="amber">
          <strong>Fallback Data Toko ({formatMonthLabel(month)}):</strong> Tab{' '}
          <code>Real Time Marketplace</code> mulai tersedia Juli 2026, sehingga untuk{' '}
          {formatMonthLabel(month)} halaman ini menampilkan konsolidasi{' '}
          <strong>Biaya Iklan & Omzet Produk</strong> dari 5 sheet toko.
        </InfoBanner>
      ) : null}

      {/* 3-Column Hero Card: Total Biaya ÷ Omzet = CAC with Attributions */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="grid grid-cols-1 divide-y divide-slate-100 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          {/* Column 1: Total Biaya + Atribusi Biaya */}
          <div className="p-6">
            <p className="text-xs font-semibold text-slate-500">
              {current.isStoreScope ? 'Biaya Iklan Toko' : 'Total biaya'}
            </p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
              {formatCompactIDR(current.biayaTotal)}
            </p>
            <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
              {formatIDR(current.biayaTotal)}
            </p>

            {previous && biayaDelta !== null ? (
              <p
                className={`mt-2.5 text-xs font-semibold tabular-nums ${
                  biayaDelta <= 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {biayaDelta <= 0 ? '▼ Turun' : '▲ Naik'}{' '}
                {Math.abs(biayaDelta * 100).toFixed(1)}% dari {prevDescLabel} (
                {formatCompactIDR(previous.biayaTotal)})
              </p>
            ) : null}

            <div className="mt-4 border-t border-slate-100 pt-3.5">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                {costAttrRows.map((c) => (
                  <div
                    key={c.label}
                    style={{
                      width: `${Math.max(0, c.pctBiaya * 100)}%`,
                      backgroundColor: c.color,
                    }}
                  />
                ))}
              </div>
              <div className="mt-3 space-y-2">
                {costAttrRows.map((c) => (
                  <div
                    key={c.label}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-2 text-slate-600">
                      <span
                        className="h-2.5 w-2.5 rounded-xs"
                        style={{ backgroundColor: c.color }}
                      />
                      {c.label}
                    </span>
                    <div className="flex items-center gap-2.5 tabular-nums">
                      <span className="font-bold text-slate-900">
                        {formatCompactIDR(c.value)}
                      </span>
                      <span className="w-16 text-right text-slate-400">
                        {(c.pctOmzet * 100).toFixed(1)}% omzet
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Column 2: Omzet Bersih/Kotor + Retur Attribution */}
          <div className="relative p-6">
            <span className="hidden lg:flex absolute -left-3.5 top-10 h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-500 shadow-2xs">
              ÷
            </span>
            <p className="text-xs font-semibold text-slate-500">
              {current.isStoreScope
                ? 'Omzet Toko / Produk'
                : `Omzet ${basis === 'bersih' ? 'bersih' : 'kotor'}`}
            </p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
              {formatCompactIDR(current.omzetSelected)}
            </p>
            <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
              {formatIDR(current.omzetSelected)}
            </p>

            {previous && omzetDelta !== null ? (
              <p
                className={`mt-2.5 text-xs font-semibold tabular-nums ${
                  omzetDelta >= 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {omzetDelta >= 0 ? '▲ Naik' : '▼ Turun'}{' '}
                {Math.abs(omzetDelta * 100).toFixed(1)}% dari {prevDescLabel} (
                {formatCompactIDR(previous.omzetSelected)})
              </p>
            ) : null}

            <div className="mt-4 border-t border-slate-100 pt-3.5">
              {!current.isStoreScope && current.hasRealtimeSummary ? (
                <>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-slate-600">
                        <span className="h-2.5 w-2.5 rounded-xs border border-slate-300 bg-white" />
                        Omzet kotor
                      </span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {formatCompactIDR(current.omzetKotor)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-slate-600">
                        <span className="h-2.5 w-2.5 rounded-xs bg-orange-500" />
                        Retur
                      </span>
                      <div className="flex items-center gap-2.5 tabular-nums">
                        <span className="font-semibold text-slate-900">
                          −{formatCompactIDR(current.returValue)}
                        </span>
                        <span className="w-10 text-right text-slate-400">
                          {(current.returPct * 100).toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="flex items-center gap-2 font-bold text-slate-900">
                        <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" />
                        Omzet bersih
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatCompactIDR(current.omzetBersih)}
                      </span>
                    </div>
                  </div>
                  <p className="mt-3 text-[11px] text-slate-400">
                    Persen retur dihitung dari omzet kotor ({formatNumber(current.returPaket)} paket / {formatNumber(current.returBotol)} botol retur).
                  </p>
                </>
              ) : (
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Omzet Teratribusi Iklan</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatCompactIDR(current.adOmzetTotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Ad ROAS</span>
                    <span className="font-bold text-emerald-700 tabular-nums">
                      {current.adRoas.toFixed(2)}x
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">ACOS / CAC Iklan</span>
                    <span className="font-bold text-amber-600 tabular-nums">
                      {formatPct(current.adCac)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Column 3: CAC + Threshold Status */}
          <div className="relative p-6">
            <span className="hidden lg:flex absolute -left-3.5 top-10 h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-500 shadow-2xs">
              =
            </span>
            <p className="text-xs font-semibold text-slate-500">CAC</p>
            <p
              className={`mt-1 text-3xl font-extrabold tracking-tight tabular-nums ${cacColorClass}`}
            >
              {formatPct(current.cac, 1)}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              Total biaya ÷ omzet {current.isStoreScope ? 'toko' : basis}
            </p>

            {previous && cacDiffPoints !== null ? (
              <p
                className={`mt-2.5 text-xs font-semibold tabular-nums ${
                  cacDiffPoints <= 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {cacDiffPoints <= 0 ? '▼ Turun' : '▲ Naik'}{' '}
                {Math.abs(cacDiffPoints).toFixed(1)} poin dari {prevDescLabel} (
                {formatPct(previous.cac, 1)})
              </p>
            ) : null}

            <div className="mt-4 border-t border-slate-100 pt-3.5 text-xs">
              <p className="text-slate-600">
                Dari tiap Rp100 omzet {basis},{' '}
                <strong className="text-slate-900">Rp{costPer100}</strong> jadi biaya.
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span
                  className={`font-bold ${
                    diffFromTarget > 0 ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {diffFromTarget > 0 ? '▲ Di atas target' : '▼ Di bawah target'}
                </span>
                <span className="text-slate-500 tabular-nums">
                  Target {targetCacPct}%,{' '}
                  {diffFromTarget > 0 ? 'lebih tinggi' : 'lebih hemat'}{' '}
                  {Math.abs(diffFromTarget).toFixed(1)} poin.
                </span>
              </div>

              <p className="mt-2.5 text-[11px] text-slate-500 tabular-nums">
                <strong className="text-emerald-700">Hijau</strong> di bawah{' '}
                {greenMax.toFixed(1)}% &nbsp;·&nbsp;{' '}
                <strong className="text-amber-600">Kuning</strong>{' '}
                {greenMax.toFixed(1)}–{(redMin - 0.1).toFixed(1)}% &nbsp;·&nbsp;{' '}
                <strong className="text-rose-600">Merah</strong> {redMin.toFixed(1)}% ke atas
              </p>
            </div>
          </div>
        </div>

        {/* Integrated Bottom Strip: Closing | Botol | Omzet per Closing | Rata-rata Omzet per Hari */}
        <div className="border-t border-slate-100">
          <UnitInfoStrip
            closing={current.closing}
            botol={current.botol > 0 ? current.botol : current.closing}
            omzetSelected={current.omzetSelected}
            activeDays={current.activeDays}
          />
        </div>
      </div>

      {/* Dedicated Attribution Panel: Channel, Store & Ad Format Attribution */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Kanal & 5 Toko Attribution */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <PieIcon className="h-4 w-4 text-sky-600" />
                Atribusi Kanal & Masing-Masing Toko
              </h3>
              <p className="text-xs text-slate-500">
                Kontribusi Omzet, Biaya, Closing, dan Botol per kanal & 5 toko ({formatMonthLabel(month)})
              </p>
            </div>
          </div>

          {/* Shopee vs Lazada attribution summary */}
          {!current.isStoreScope && (shopeeStats.omzetSelected > 0 || lazadaStats.omzetSelected > 0) ? (
            <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70">
              {[
                { label: 'Shopee', stat: shopeeStats, dot: 'bg-orange-500' },
                { label: 'Lazada', stat: lazadaStats, dot: 'bg-indigo-500' },
              ].map((ch) => {
                const denomOmz = shopeeStats.omzetSelected + lazadaStats.omzetSelected;
                const omzShare = safeDiv(ch.stat.omzetSelected, denomOmz);
                const biayaShare = safeDiv(
                  ch.stat.biayaTotal,
                  shopeeStats.biayaTotal + lazadaStats.biayaTotal
                );
                return (
                  <div key={ch.label} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-bold text-slate-900">
                        <span className={`h-2.5 w-2.5 rounded-full ${ch.dot}`} />
                        {ch.label}
                      </span>
                      <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200 tabular-nums">
                        {(omzShare * 100).toFixed(1)}% omzet
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-600 tabular-nums">
                      <span>Omzet {formatCompactIDR(ch.stat.omzetSelected)}</span>
                      <span>Biaya {(biayaShare * 100).toFixed(1)}%</span>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                      <span>
                        {formatNumber(ch.stat.closing)} cls / {formatNumber(ch.stat.botol)} btl
                      </span>
                      <span className="font-semibold text-amber-600">
                        CAC {formatPct(ch.stat.cac, 1)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {/* Per-store attribution bars */}
          <div className="space-y-2.5">
            {current.storeLeaderboard.map((st) => {
              const omzRef =
                sumStoreVarOmzet > 0 ? st.variantOmzet : st.omzetIklan;
              const omzDenom =
                sumStoreVarOmzet > 0 ? sumStoreVarOmzet : sumStoreAdOmzet;
              const omzAttrPct = safeDiv(omzRef, omzDenom);
              const adSpendAttrPct = safeDiv(st.biayaIklan, sumStoreAdSpend);
              return (
                <div
                  key={st.storeId}
                  onClick={() => setScope(st.storeId)}
                  className={`cursor-pointer rounded-xl border p-3 transition ${
                    scope === st.storeId
                      ? 'border-sky-400 bg-sky-50/50'
                      : 'border-slate-100 bg-slate-50/60 hover:bg-slate-100/70'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">
                      {st.storeName}{' '}
                      <span className="font-normal text-slate-400">
                        ({st.kanal.toUpperCase()} • {st.status})
                      </span>
                    </span>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="font-bold text-emerald-700">
                        {(omzAttrPct * 100).toFixed(1)}% omzet
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-rose-700">
                        {(adSpendAttrPct * 100).toFixed(1)}% iklan
                      </span>
                    </div>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-sky-500"
                      style={{ width: `${Math.min(100, omzAttrPct * 100)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>
                      Omzet: <strong>{formatCompactIDR(omzRef)}</strong> • Pesanan:{' '}
                      <strong>{formatNumber(st.variantPesanan)}</strong>
                    </span>
                    <span>
                      Biaya Iklan: <strong>{formatCompactIDR(st.biayaIklan)}</strong> (ROAS{' '}
                      {st.roas.toFixed(1)}x)
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Format Iklan Attribution Visual */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Megaphone className="h-4 w-4 text-amber-500" />
                Atribusi Per Format Iklan ({scopeLabel})
              </h3>
              <p className="text-xs text-slate-500">
                Porsi kontribusi Omzet Iklan vs porsi Spend Iklan tiap tipe kampanye
              </p>
            </div>
          </div>

          {current.adChannels.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400">
              Tidak ada aktivitas iklan tercatat pada filter ini.
            </p>
          ) : (
            <div className="space-y-3">
              {current.adChannels.slice(0, 8).map((ad, idx) => {
                const omzShare = safeDiv(ad.omzet, current.adOmzetTotal);
                const barColor = AD_BAR_COLORS[idx % AD_BAR_COLORS.length];
                return (
                  <div key={ad.key} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 font-semibold text-slate-800">
                        <span
                          className="h-2.5 w-2.5 rounded-xs"
                          style={{ backgroundColor: barColor }}
                        />
                        {AD_CHANNEL_LABELS[ad.key] || ad.key}
                      </span>
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="font-bold text-emerald-700">
                          {formatCompactIDR(ad.omzet)} ({(omzShare * 100).toFixed(1)}%)
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                          {ad.biaya > 0 ? `${ad.roas.toFixed(1)}x` : 'Organik/Aff'}
                        </span>
                      </div>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, omzShare * 100)}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                      <span>Spend: {formatCompactIDR(ad.biaya)}</span>
                      <span>Share biaya iklan: {(ad.shareBiaya * 100).toFixed(1)}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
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

      {/* Store Leaderboard Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Award className="h-4 w-4 text-amber-500" />
              Leaderboard 5 Toko (Mall vs Non-Mall)
            </h3>
            <p className="text-xs text-slate-500">
              Klik baris toko untuk melihat atribusi spesifik toko tersebut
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
                <th className="py-2.5 px-2 text-right">Biaya Varian</th>
                <th className="py-2.5 px-2 text-right">Omzet Produk</th>
                <th className="py-2.5 pl-2 text-right">Pesanan</th>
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
                  <td className="py-2.5 px-2 text-right text-rose-700 tabular-nums">
                    {st.variantBiaya > 0 ? formatCompactIDR(st.variantBiaya) : '—'}
                  </td>
                  <td className="py-2.5 px-2 text-right font-semibold text-emerald-700 tabular-nums">
                    {st.variantOmzet > 0 ? formatCompactIDR(st.variantOmzet) : '—'}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-semibold text-slate-800 tabular-nums">
                    {st.variantPesanan > 0 ? formatNumber(st.variantPesanan) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
