import React from 'react';
import {
  TrendingDown,
  TrendingUp,
  Minus,
  Info,
} from 'lucide-react';
import { formatCompactIDR, formatIDR, formatPct } from '../utils/formatters';

interface DeltaBadgeProps {
  pct: number | null;
  invertGood?: boolean; // true for Cost & CAC (lower is better)
  label?: string;
}

export const DeltaBadge: React.FC<DeltaBadgeProps> = ({
  pct,
  invertGood = false,
  label = 'vs bln lalu',
}) => {
  if (pct === null || !Number.isFinite(pct)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
        <Minus className="h-3 w-3" /> N/A
      </span>
    );
  }
  const isUp = pct > 0.0005;
  const isDown = pct < -0.0005;
  const isGood = invertGood ? isDown : isUp;
  const isBad = invertGood ? isUp : isDown;

  const colorClass = isGood
    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80'
    : isBad
    ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80'
    : 'bg-slate-100 text-slate-600';

  const Icon = isUp ? TrendingUp : isDown ? TrendingDown : Minus;

  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${colorClass}`}>
      <Icon className="h-3 w-3 shrink-0" />
      {pct > 0 ? '+' : ''}
      {(pct * 100).toFixed(1)}%
      {label ? <span className="font-normal opacity-75">{label}</span> : null}
    </span>
  );
};

interface KpiCardProps {
  title: string;
  value: string;
  fullValue?: string;
  subtitle?: string;
  deltaPct?: number | null;
  deltaLabel?: string;
  invertGood?: boolean;
  icon: React.ReactNode;
  accent?: 'emerald' | 'blue' | 'amber' | 'rose' | 'indigo' | 'slate';
  badge?: string;
}

const ACCENT_MAP = {
  emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
  blue: 'bg-blue-50 text-blue-600 border-blue-100',
  amber: 'bg-amber-50 text-amber-600 border-amber-100',
  rose: 'bg-rose-50 text-rose-600 border-rose-100',
  indigo: 'bg-indigo-50 text-indigo-600 border-indigo-100',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
};

export const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  fullValue,
  subtitle,
  deltaPct,
  deltaLabel,
  invertGood = false,
  icon,
  accent = 'emerald',
  badge,
}) => {
  return (
    <div className="group relative rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:border-slate-300 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {title}
            </p>
            {badge ? (
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                {badge}
              </span>
            ) : null}
          </div>
          <p
            className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums"
            title={fullValue}
          >
            {value}
          </p>
          {fullValue && fullValue !== value ? (
            <p className="mt-0.5 text-xs font-medium text-slate-400 tabular-nums">
              {fullValue}
            </p>
          ) : null}
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${ACCENT_MAP[accent]}`}>
          {icon}
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        {deltaPct !== undefined ? (
          <DeltaBadge pct={deltaPct} invertGood={invertGood} label={deltaLabel} />
        ) : (
          <span />
        )}
        {subtitle ? (
          <span className="text-xs text-slate-500 tabular-nums">{subtitle}</span>
        ) : null}
      </div>
    </div>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  description: string;
  rightSlot?: React.ReactNode;
}> = ({ title, description, rightSlot }) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div>
      <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
        {title}
      </h1>
      <p className="mt-0.5 text-sm text-slate-500">{description}</p>
    </div>
    {rightSlot ? <div className="flex flex-wrap items-center gap-2">{rightSlot}</div> : null}
  </div>
);

export const InfoBanner: React.FC<{
  children: React.ReactNode;
  tone?: 'info' | 'amber' | 'emerald';
}> = ({ children, tone = 'info' }) => {
  const styles =
    tone === 'amber'
      ? 'border-amber-200 bg-amber-50/70 text-amber-900'
      : tone === 'emerald'
      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
      : 'border-blue-200 bg-blue-50/70 text-blue-900';
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs leading-relaxed ${styles}`}>
      <Info className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
};

export const ChartTooltipCard: React.FC<{
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
  }>;
  label?: string;
  labelPrefix?: string;
  isPctKeys?: string[];
  isCountKeys?: string[];
  isRatioKeys?: string[];
}> = ({
  active,
  payload,
  label,
  labelPrefix = 'Tanggal ',
  isPctKeys = ['cac', 'essentialCac', 'forMenCac', 'forFemmeCac'],
  isCountKeys = ['closing', 'botol', 'leadCs'],
  isRatioKeys = ['roas'],
}) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur-xs">
      <p className="mb-2 border-b border-slate-100 pb-1.5 text-xs font-bold text-slate-800">
        {labelPrefix}
        {label}
      </p>
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const val = Number(entry.value ?? 0);
          const dk = String(entry.dataKey ?? '');
          const formatted = isPctKeys.includes(dk)
            ? formatPct(val)
            : isRatioKeys.includes(dk)
            ? `${val.toFixed(2)}x`
            : isCountKeys.includes(dk)
            ? val.toLocaleString('id-ID')
            : val >= 1000 || val <= -1000
            ? `${formatCompactIDR(val)} (${formatIDR(val)})`
            : formatIDR(val);
          return (
            <div key={idx} className="flex items-center justify-between gap-4 text-xs">
              <span className="flex items-center gap-1.5 text-slate-600">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: entry.color || '#0ea5e9' }}
                />
                {entry.name}
              </span>
              <span className="font-semibold text-slate-900 tabular-nums">{formatted}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export interface PeriksaItem {
  id: string;
  message: string;
  severity?: 'warning' | 'info' | 'critical' | string;
}

export const PeriksaDataBanners: React.FC<{
  items: PeriksaItem[];
  maxVisible?: number;
}> = ({ items, maxVisible = 3 }) => {
  const [expanded, setExpanded] = React.useState(false);
  if (!items || items.length === 0) return null;
  const visible = expanded ? items : items.slice(0, maxVisible);

  return (
    <div className="space-y-2">
      {visible.map((item) => (
        <div
          key={item.id}
          className="flex items-start gap-3 rounded-xl border border-slate-200 border-l-4 border-l-amber-400 bg-white px-4 py-2.5 text-xs shadow-2xs"
        >
          <span className="shrink-0 font-bold text-slate-900">Periksa data</span>
          <span className="text-slate-600 leading-relaxed">{item.message}</span>
        </div>
      ))}
      {items.length > maxVisible ? (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="text-xs font-semibold text-amber-700 hover:underline"
        >
          {expanded
            ? 'Sembunyikan catatan lainnya'
            : `Lihat ${items.length - maxVisible} catatan kejanggalan data lainnya`}
        </button>
      ) : null}
    </div>
  );
};

export const UnitInfoStrip: React.FC<{
  closing: number;
  botol: number;
  omzetSelected: number;
  activeDays: number;
  closingLabel?: string;
}> = ({
  closing,
  botol,
  omzetSelected,
  activeDays,
  closingLabel = 'Closing',
}) => {
  const omzetPerClosing = closing > 0 ? omzetSelected / closing : 0;
  const avgOmzetPerDay = activeDays > 0 ? omzetSelected / activeDays : 0;
  const botolPerClosing = closing > 0 ? botol / closing : 0;

  return (
    <div className="grid grid-cols-2 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-xs sm:grid-cols-4 sm:divide-x sm:divide-y-0">
      <div className="px-5 py-3.5">
        <p className="text-xs font-medium text-slate-500">{closingLabel}</p>
        <p className="mt-1 text-xl font-bold tracking-tight text-slate-900 tabular-nums">
          {Math.round(closing).toLocaleString('id-ID')}
        </p>
      </div>
      <div className="px-5 py-3.5">
        <p className="text-xs font-medium text-slate-500">Botol</p>
        <div className="mt-1 flex items-baseline gap-2">
          <p className="text-xl font-bold tracking-tight text-slate-900 tabular-nums">
            {Math.round(botol).toLocaleString('id-ID')}
          </p>
          {botolPerClosing > 0 ? (
            <span className="text-[11px] font-medium text-slate-400 tabular-nums">
              ({botolPerClosing.toFixed(2)} btl/cls)
            </span>
          ) : null}
        </div>
      </div>
      <div className="px-5 py-3.5">
        <p className="text-xs font-medium text-slate-500">Omzet per closing</p>
        <p className="mt-1 text-xl font-bold tracking-tight text-slate-900 tabular-nums">
          {formatCompactIDR(omzetPerClosing)}
        </p>
      </div>
      <div className="px-5 py-3.5">
        <p className="text-xs font-medium text-slate-500">
          Rata-rata omzet per hari
        </p>
        <p className="mt-1 text-xl font-bold tracking-tight text-slate-900 tabular-nums">
          {formatCompactIDR(avgOmzetPerDay)}
        </p>
      </div>
    </div>
  );
};

