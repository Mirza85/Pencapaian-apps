import React from 'react';
import type { DataBasis } from '../types/zymuno';
import {
  calcDelta,
  formatCompactIDR,
  formatIDR,
  formatNumber,
  formatPct,
  safeDiv,
} from '../utils/formatters';
import type { VariantBreakdownRow } from '../utils/analytics';

export const VARIANT_COLORS: Record<
  string,
  { bg: string; hex: string; ring: string; short: string }
> = {
  essential: {
    bg: 'bg-violet-500',
    hex: '#7c3aed',
    ring: 'border-violet-200 bg-violet-50/40',
    short: 'Essential',
  },
  forMen: {
    bg: 'bg-emerald-600',
    hex: '#16a34a',
    ring: 'border-emerald-200 bg-emerald-50/40',
    short: 'For Men',
  },
  forFemme: {
    bg: 'bg-pink-500',
    hex: '#ec4899',
    ring: 'border-pink-200 bg-pink-50/40',
    short: 'For Femme',
  },
};

export interface VariantTotalsSummary {
  biaya: number;
  omzetSelected: number;
  omzetBersih: number;
  omzetKotor: number;
  cac: number;
  closingOrPesanan: number;
  botol: number;
}

interface VariantEquationCardProps {
  title?: string;
  subtitle?: string;
  rows: VariantBreakdownRow[];
  totals: VariantTotalsSummary;
  previous?: {
    rows: VariantBreakdownRow[];
    totals: VariantTotalsSummary;
  } | null;
  prevDescLabel?: string;
  basis: DataBasis;
  costLabel?: string;
  omzetLabel?: string;
  cacLabel?: string;
  sourceNote?: string;
  showClosingPerVariant?: boolean;
}

export const VariantEquationCard: React.FC<VariantEquationCardProps> = ({
  title,
  subtitle,
  rows,
  totals,
  previous,
  prevDescLabel = '',
  basis,
  costLabel = 'Biaya',
  omzetLabel,
  cacLabel = 'CAC',
  sourceNote,
  showClosingPerVariant = true,
}) => {
  const resolvedOmzetLabel =
    omzetLabel ?? (basis === 'bersih' ? 'Omzet bersih' : 'Omzet kotor');

  const biayaDelta = previous
    ? calcDelta(totals.biaya, previous.totals.biaya).pct
    : null;
  const omzetDelta = previous
    ? calcDelta(totals.omzetSelected, previous.totals.omzetSelected).pct
    : null;
  const cacDiffPoints = previous
    ? (totals.cac - previous.totals.cac) * 100
    : null;

  const totalBiaya = totals.biaya;
  const totalOmzet = totals.omzetSelected;
  const costPer100 = totals.cac * 100;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
      {title ? (
        <div className="border-b border-slate-100 px-6 py-4">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 divide-y divide-slate-100 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
        {/* Column 1: Biaya + Biaya per Varian */}
        <div className="p-6">
          <p className="text-xs font-semibold text-slate-500">{costLabel}</p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
            {formatCompactIDR(totalBiaya)}
          </p>
          <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
            {formatIDR(totalBiaya)}
          </p>

          {previous && biayaDelta !== null ? (
            <p
              className={`mt-2.5 text-xs font-semibold tabular-nums ${
                biayaDelta <= 0 ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              {biayaDelta <= 0 ? '▼ Turun' : '▲ Naik'}{' '}
              {Math.abs(biayaDelta * 100).toFixed(1)}% dari {prevDescLabel} (
              {formatCompactIDR(previous.totals.biaya)})
            </p>
          ) : null}

          <div className="mt-4 border-t border-slate-100 pt-3.5">
            <p className="text-xs font-medium text-slate-500">
              {costLabel} per varian
            </p>
            <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              {rows.map((r) => (
                <div
                  key={r.variant}
                  style={{
                    width: `${Math.max(0, safeDiv(r.biaya, totalBiaya) * 100)}%`,
                    backgroundColor: VARIANT_COLORS[r.variant].hex,
                  }}
                />
              ))}
            </div>
            <div className="mt-3 space-y-2">
              {rows.map((r) => {
                const col = VARIANT_COLORS[r.variant];
                return (
                  <div
                    key={r.variant}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-2 text-slate-600">
                      <span
                        className="h-2.5 w-2.5 rounded-xs"
                        style={{ backgroundColor: col.hex }}
                      />
                      {col.short}
                    </span>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="font-bold text-slate-900">
                        {formatCompactIDR(r.biaya)}
                      </span>
                      <span className="w-11 text-right text-slate-400">
                        {(r.kontribusiBiayaPct * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Column 2: Omzet + Omzet per Varian */}
        <div className="relative p-6">
          <span className="hidden lg:flex absolute -left-3.5 top-10 h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-500 shadow-2xs">
            ÷
          </span>
          <p className="text-xs font-semibold text-slate-500">
            {resolvedOmzetLabel}
          </p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
            {formatCompactIDR(totalOmzet)}
          </p>
          <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
            {formatIDR(totalOmzet)}
          </p>

          {previous && omzetDelta !== null ? (
            <p
              className={`mt-2.5 text-xs font-semibold tabular-nums ${
                omzetDelta >= 0 ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              {omzetDelta >= 0 ? '▲ Naik' : '▼ Turun'}{' '}
              {Math.abs(omzetDelta * 100).toFixed(1)}% dari {prevDescLabel} (
              {formatCompactIDR(previous.totals.omzetSelected)})
            </p>
          ) : null}

          <div className="mt-4 border-t border-slate-100 pt-3.5">
            <p className="text-xs font-medium text-slate-500">Omzet per varian</p>
            <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              {rows.map((r) => (
                <div
                  key={r.variant}
                  style={{
                    width: `${Math.max(0, r.kontribusiOmzetPct * 100)}%`,
                    backgroundColor: VARIANT_COLORS[r.variant].hex,
                  }}
                />
              ))}
            </div>
            <div className="mt-3 space-y-2">
              {rows.map((r) => {
                const col = VARIANT_COLORS[r.variant];
                return (
                  <div
                    key={r.variant}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-2 text-slate-600">
                      <span
                        className="h-2.5 w-2.5 rounded-xs"
                        style={{ backgroundColor: col.hex }}
                      />
                      {col.short}
                    </span>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="font-bold text-slate-900">
                        {formatCompactIDR(r.omzetSelected)}
                      </span>
                      <span className="w-11 text-right text-slate-400">
                        {(r.kontribusiOmzetPct * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            {sourceNote ? (
              <p className="mt-3 text-[11px] leading-snug text-slate-400">
                {sourceNote}
              </p>
            ) : null}
          </div>
        </div>

        {/* Column 3: CAC + CAC per Varian (+ optional Closing/Botol per varian) */}
        <div className="relative p-6">
          <span className="hidden lg:flex absolute -left-3.5 top-10 h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-500 shadow-2xs">
            =
          </span>
          <p className="text-xs font-semibold text-slate-500">{cacLabel}</p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
            {formatPct(totals.cac, 1)}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            {costLabel} ÷ {resolvedOmzetLabel.toLowerCase()}
          </p>

          {previous && cacDiffPoints !== null ? (
            <p
              className={`mt-2.5 text-xs font-semibold tabular-nums ${
                cacDiffPoints <= 0 ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              {cacDiffPoints <= 0 ? '▼ Turun' : '▲ Naik'}{' '}
              {Math.abs(cacDiffPoints).toFixed(1)} poin dari {prevDescLabel} (
              {formatPct(previous.totals.cac, 1)})
            </p>
          ) : null}

          <div className="mt-4 border-t border-slate-100 pt-3.5">
            <p className="text-xs text-slate-500">
              Dari tiap Rp100 {resolvedOmzetLabel.toLowerCase()},{' '}
              <strong className="text-slate-800">
                Rp{costPer100.toLocaleString('id-ID', { maximumFractionDigits: 1 })}
              </strong>{' '}
              jadi biaya.
            </p>

            <p className="mt-3 text-xs font-bold text-slate-800">
              {cacLabel} per varian
            </p>
            <div className="mt-2 space-y-2">
              {rows.map((r) => {
                const col = VARIANT_COLORS[r.variant];
                return (
                  <div
                    key={r.variant}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-2 text-slate-600">
                      <span
                        className="h-2.5 w-2.5 rounded-xs"
                        style={{ backgroundColor: col.hex }}
                      />
                      {col.short}
                    </span>
                    <div className="flex items-center gap-3 tabular-nums">
                      {showClosingPerVariant ? (
                        <span className="text-[11px] text-slate-400">
                          {formatNumber(r.closingOrPesanan)} cls ·{' '}
                          {formatNumber(r.botol)} btl
                        </span>
                      ) : null}
                      <span className="font-bold text-slate-900">
                        {formatPct(r.cac, 1)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
