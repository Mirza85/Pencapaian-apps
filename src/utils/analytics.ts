import {
  ALL_MONTHS_2026,
  calcDelta,
  formatMonthLabel,
  getDaysInMonth,
  getPrevMonth,
  safeDiv,
} from './formatters';
import type {
  DataAnomaly,
  DataBasis,
  EvaluasiPeriodSnapshot,
  KanalKey,
  StoreMeta,
  TinjauanProdukRecord,
  VariantKey,
  ZymunoDataset,
} from '../types/zymuno';

export interface EntityMetrics {
  biaya: number;
  biayaIklan: number;
  biayaPlatform: number;
  biayaNonIklan: number;
  omzetBersih: number;
  omzetKotor: number;
  omzetSelected: number;
  returValue: number;
  closing: number;
  botol: number;
  cacBersih: number;
  cacKotor: number;
  cacSelected: number;
  roas: number;
}

export interface OverviewMonthSummary {
  month: string;
  activeDays: number;
  daysInMonth: number;
  isCurrentPartialMonth: boolean;
  total: EntityMetrics;
  marketplace: EntityMetrics;
  akuisisi: EntityMetrics;
  crm: EntityMetrics;
  hasMpRealtime: boolean;
  mpStoreAdFallbackBiaya: number;
  mpStoreAdFallbackOmzet: number;
}

export interface OverviewDailyPoint {
  date: string;
  day: number;
  label: string;
  mpOmzet: number;
  akuisisiOmzet: number;
  crmOmzet: number;
  totalOmzet: number;
  mpBiaya: number;
  akuisisiBiaya: number;
  crmBiaya: number;
  totalBiaya: number;
  cac: number;
}

function makeEmptyEntity(): EntityMetrics {
  return {
    biaya: 0,
    biayaIklan: 0,
    biayaPlatform: 0,
    biayaNonIklan: 0,
    omzetBersih: 0,
    omzetKotor: 0,
    omzetSelected: 0,
    returValue: 0,
    closing: 0,
    botol: 0,
    cacBersih: 0,
    cacKotor: 0,
    cacSelected: 0,
    roas: 0,
  };
}

function finalizeEntity(e: EntityMetrics, basis: DataBasis): EntityMetrics {
  const omzetSelected = basis === 'bersih' ? e.omzetBersih : e.omzetKotor;
  return {
    ...e,
    omzetSelected,
    cacBersih: safeDiv(e.biaya, e.omzetBersih),
    cacKotor: safeDiv(e.biaya, e.omzetKotor),
    cacSelected: safeDiv(e.biaya, omzetSelected),
    roas: safeDiv(omzetSelected, e.biaya),
  };
}

export function getOverviewMonthSummary(
  dataset: ZymunoDataset,
  month: string,
  basis: DataBasis,
  maxDayOfMonth?: number
): OverviewMonthSummary {
  const mp = makeEmptyEntity();
  const ak = makeEmptyEntity();
  const crm = makeEmptyEntity();
  const activeDates = new Set<string>();
  let hasMpRealtime = false;

  const withinDay = (date: string) => {
    if (!maxDayOfMonth) return true;
    const d = Number(date.slice(8, 10));
    return d <= maxDayOfMonth;
  };

  for (const r of dataset.marketplaceDaily) {
    if (r.month !== month || !withinDay(r.date)) continue;
    const b = r.bersih?.total;
    const k = r.kotor?.total;
    const bOmz = b?.omzet ?? 0;
    const kOmz = k?.omzet ?? 0;
    const biaya = b?.biaya ?? k?.biaya ?? 0;
    if (bOmz > 0 || kOmz > 0 || biaya > 0) {
      hasMpRealtime = true;
      activeDates.add(r.date);
    }
    mp.omzetBersih += bOmz;
    mp.omzetKotor += kOmz;
    mp.biaya += biaya;
    mp.biayaIklan += b?.iklan ?? k?.iklan ?? 0;
    mp.biayaPlatform += b?.platform ?? k?.platform ?? 0;
    mp.biayaNonIklan += b?.nonIklan ?? k?.nonIklan ?? 0;
    mp.closing += basis === 'bersih' ? (b?.closing ?? 0) : (k?.closing ?? 0);
    mp.botol += basis === 'bersih' ? (b?.botol ?? 0) : (k?.botol ?? 0);
    mp.returValue += r.kotor?.retur?.total.value ?? Math.max(0, kOmz - bOmz);
  }

  for (const r of dataset.akuisisiDaily) {
    if (r.month !== month || !withinDay(r.date)) continue;
    if (r.totalBiaya > 0 || r.omsetKotor > 0 || r.omsetBersih > 0) {
      activeDates.add(r.date);
    }
    ak.biaya += r.totalBiaya;
    ak.biayaIklan += r.biayaIklan;
    ak.biayaNonIklan += r.biayaNonIklan;
    ak.omzetBersih += r.omsetBersih;
    ak.omzetKotor += r.omsetKotor;
    ak.closing += r.closing;
    ak.botol += r.botol;
    ak.returValue += Math.max(0, r.omsetKotor - r.omsetBersih);
  }

  for (const r of dataset.crmDaily) {
    if (r.month !== month || !withinDay(r.date)) continue;
    if (r.omzet > 0 || r.biayaMarketing > 0) {
      activeDates.add(r.date);
    }
    crm.biaya += r.biayaMarketing;
    crm.biayaIklan += r.biayaMarketing;
    crm.omzetBersih += r.omzet;
    crm.omzetKotor += r.omzet;
    crm.closing += r.closing;
    crm.botol += r.botol;
  }

  // Also check store ad spend fallback for Jan-Jun when MP RTB/RTM isn't available
  let mpStoreAdFallbackBiaya = 0;
  let mpStoreAdFallbackOmzet = 0;
  for (const s of dataset.storeDaily) {
    if (s.month !== month || !withinDay(s.date)) continue;
    mpStoreAdFallbackBiaya += s.biayaIklanTotal;
    mpStoreAdFallbackOmzet += s.omzetIklanTotal;
  }

  const totalRaw = makeEmptyEntity();
  for (const part of [mp, ak, crm]) {
    totalRaw.biaya += part.biaya;
    totalRaw.biayaIklan += part.biayaIklan;
    totalRaw.biayaPlatform += part.biayaPlatform;
    totalRaw.biayaNonIklan += part.biayaNonIklan;
    totalRaw.omzetBersih += part.omzetBersih;
    totalRaw.omzetKotor += part.omzetKotor;
    totalRaw.returValue += part.returValue;
    totalRaw.closing += part.closing;
    totalRaw.botol += part.botol;
  }

  const daysInMonth = getDaysInMonth(month);
  const activeDays = activeDates.size;

  return {
    month,
    activeDays,
    daysInMonth,
    isCurrentPartialMonth:
      month === dataset.metadata.currentMonth && activeDays < daysInMonth,
    total: finalizeEntity(totalRaw, basis),
    marketplace: finalizeEntity(mp, basis),
    akuisisi: finalizeEntity(ak, basis),
    crm: finalizeEntity(crm, basis),
    hasMpRealtime,
    mpStoreAdFallbackBiaya,
    mpStoreAdFallbackOmzet,
  };
}

export function getOverviewDailySeries(
  dataset: ZymunoDataset,
  month: string,
  basis: DataBasis
): OverviewDailyPoint[] {
  const days = getDaysInMonth(month);
  const byDate = new Map<string, OverviewDailyPoint>();

  for (let d = 1; d <= days; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    byDate.set(date, {
      date,
      day: d,
      label: String(d).padStart(2, '0'),
      mpOmzet: 0,
      akuisisiOmzet: 0,
      crmOmzet: 0,
      totalOmzet: 0,
      mpBiaya: 0,
      akuisisiBiaya: 0,
      crmBiaya: 0,
      totalBiaya: 0,
      cac: 0,
    });
  }

  for (const r of dataset.marketplaceDaily) {
    if (r.month !== month) continue;
    const pt = byDate.get(r.date);
    if (!pt) continue;
    const side = basis === 'bersih' ? r.bersih : r.kotor;
    pt.mpOmzet += side?.total.omzet ?? 0;
    pt.mpBiaya += r.bersih?.total.biaya ?? r.kotor?.total.biaya ?? 0;
  }

  for (const r of dataset.akuisisiDaily) {
    if (r.month !== month) continue;
    const pt = byDate.get(r.date);
    if (!pt) continue;
    pt.akuisisiOmzet += basis === 'bersih' ? r.omsetBersih : r.omsetKotor;
    pt.akuisisiBiaya += r.totalBiaya;
  }

  for (const r of dataset.crmDaily) {
    if (r.month !== month) continue;
    const pt = byDate.get(r.date);
    if (!pt) continue;
    pt.crmOmzet += r.omzet;
    pt.crmBiaya += r.biayaMarketing;
  }

  return Array.from(byDate.values()).map((pt) => {
    const totalOmzet = pt.mpOmzet + pt.akuisisiOmzet + pt.crmOmzet;
    const totalBiaya = pt.mpBiaya + pt.akuisisiBiaya + pt.crmBiaya;
    return {
      ...pt,
      totalOmzet,
      totalBiaya,
      cac: safeDiv(totalBiaya, totalOmzet),
    };
  });
}

// Marketplace analytics (supports 'semua' | 'shopee' | 'lazada' | storeId)
export type MpFilterScope = 'semua' | 'shopee' | 'lazada' | string;

export interface MpSummaryResult {
  month: string;
  scope: MpFilterScope;
  isStoreScope: boolean;
  hasRealtimeSummary: boolean;
  activeDays: number;
  daysInMonth: number;
  omzetBersih: number;
  omzetKotor: number;
  omzetSelected: number;
  biayaTotal: number;
  biayaIklan: number;
  biayaPlatform: number;
  biayaNonIklan: number;
  closing: number;
  botol: number;
  cac: number;
  roas: number;
  returPaket: number;
  returBotol: number;
  returValue: number;
  returPct: number;
  adSpendTotal: number;
  adOmzetTotal: number;
  adRoas: number;
  adCac: number;
  dailySeries: {
    date: string;
    day: number;
    label: string;
    omzetBersih: number;
    omzetKotor: number;
    omzetSelected: number;
    biaya: number;
    biayaIklan: number;
    biayaPlatform: number;
    returValue: number;
    closing: number;
    cac: number;
  }[];
  adChannels: {
    key: string;
    biaya: number;
    omzet: number;
    roas: number;
    cac: number;
    shareBiaya: number;
  }[];
  storeLeaderboard: {
    storeId: string;
    storeName: string;
    kanal: KanalKey;
    status: string;
    biayaIklan: number;
    omzetIklan: number;
    roas: number;
    cacIklan: number;
    variantOmzet: number;
    variantBiaya: number;
    variantPesanan: number;
    variantCac: number;
  }[];
}

export function getMarketplaceAnalytics(
  dataset: ZymunoDataset,
  month: string,
  scope: MpFilterScope,
  basis: DataBasis,
  maxDayOfMonth?: number
): MpSummaryResult {
  const days = getDaysInMonth(month);
  const storeMeta = dataset.stores.find((s) => s.id === scope);
  const isStoreScope = Boolean(storeMeta);

  const withinDay = (date: string) => {
    if (!maxDayOfMonth) return true;
    return Number(date.slice(8, 10)) <= maxDayOfMonth;
  };

  // Store-level aggregation (always available Jan-Dec!)
  const storeAggMap = new Map<
    string,
    {
      biayaIklan: number;
      omzetIklan: number;
      variantOmzet: number;
      variantBiaya: number;
      variantPesanan: number;
    }
  >();
  for (const s of dataset.stores) {
    storeAggMap.set(s.id, {
      biayaIklan: 0,
      omzetIklan: 0,
      variantOmzet: 0,
      variantBiaya: 0,
      variantPesanan: 0,
    });
  }

  const adSpendByType: Record<string, number> = {};
  const adOmzetByType: Record<string, number> = {};

  const storeByDate = new Map<
    string,
    { biayaIklan: number; omzetIklan: number; pesanan: number; varOmzet: number }
  >();

  for (const sd of dataset.storeDaily) {
    if (sd.month !== month || !withinDay(sd.date)) continue;

    // Update global store leaderboard regardless of single store filter (or filtered by kanal)
    const sa = storeAggMap.get(sd.storeId);
    if (sa) {
      sa.biayaIklan += sd.biayaIklanTotal;
      sa.omzetIklan += sd.omzetIklanTotal;
      if (sd.variants?.total) {
        sa.variantOmzet += sd.variants.total.omzet;
        sa.variantBiaya += sd.variants.total.biaya;
        sa.variantPesanan += sd.variants.total.pesanan;
      }
    }

    const matchesScope =
      scope === 'semua' ||
      scope === sd.kanal ||
      scope === sd.storeId;
    if (!matchesScope) continue;

    for (const [k, v] of Object.entries(sd.adsBiaya)) {
      adSpendByType[k] = (adSpendByType[k] || 0) + v;
    }
    for (const [k, v] of Object.entries(sd.adsOmzet)) {
      adOmzetByType[k] = (adOmzetByType[k] || 0) + v;
    }

    const prev = storeByDate.get(sd.date) || {
      biayaIklan: 0,
      omzetIklan: 0,
      pesanan: 0,
      varOmzet: 0,
    };
    prev.biayaIklan += sd.biayaIklanTotal;
    prev.omzetIklan += sd.omzetIklanTotal;
    prev.pesanan += sd.variants?.total.pesanan ?? 0;
    prev.varOmzet += sd.variants?.total.omzet ?? 0;
    storeByDate.set(sd.date, prev);
  }

  let omzetBersih = 0;
  let omzetKotor = 0;
  let biayaTotal = 0;
  let biayaIklan = 0;
  let biayaPlatform = 0;
  let biayaNonIklan = 0;
  let closing = 0;
  let botol = 0;
  let returPaket = 0;
  let returBotol = 0;
  let returValue = 0;
  let hasRealtimeSummary = false;
  const activeDates = new Set<string>();

  const dailyMap = new Map<
    number,
    MpSummaryResult['dailySeries'][number]
  >();
  for (let d = 1; d <= days; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    dailyMap.set(d, {
      date,
      day: d,
      label: String(d).padStart(2, '0'),
      omzetBersih: 0,
      omzetKotor: 0,
      omzetSelected: 0,
      biaya: 0,
      biayaIklan: 0,
      biayaPlatform: 0,
      returValue: 0,
      closing: 0,
      cac: 0,
    });
  }

  if (!isStoreScope) {
    const kKey = scope === 'shopee' ? 'shopee' : scope === 'lazada' ? 'lazada' : 'total';
    for (const r of dataset.marketplaceDaily) {
      if (r.month !== month || !withinDay(r.date)) continue;
      const d = Number(r.date.slice(8, 10));
      const row = dailyMap.get(d);
      if (!row) continue;

      const b = r.bersih?.[kKey];
      const k = r.kotor?.[kKey];
      const ret = r.kotor?.retur?.[kKey];
      const bOmz = b?.omzet ?? 0;
      const kOmz = k?.omzet ?? 0;
      const bi = b?.biaya ?? k?.biaya ?? 0;
      const rVal = ret?.value ?? Math.max(0, kOmz - bOmz);

      if (bOmz > 0 || kOmz > 0 || bi > 0) {
        hasRealtimeSummary = true;
        activeDates.add(r.date);
      }

      omzetBersih += bOmz;
      omzetKotor += kOmz;
      biayaTotal += bi;
      biayaIklan += b?.iklan ?? k?.iklan ?? 0;
      biayaPlatform += b?.platform ?? k?.platform ?? 0;
      biayaNonIklan += b?.nonIklan ?? k?.nonIklan ?? 0;
      closing += basis === 'bersih' ? (b?.closing ?? 0) : (k?.closing ?? 0);
      botol += basis === 'bersih' ? (b?.botol ?? 0) : (k?.botol ?? 0);
      returPaket += ret?.paket ?? 0;
      returBotol += ret?.botol ?? 0;
      returValue += rVal;

      row.omzetBersih = bOmz;
      row.omzetKotor = kOmz;
      row.omzetSelected = basis === 'bersih' ? bOmz : kOmz;
      row.biaya = bi;
      row.biayaIklan = b?.iklan ?? k?.iklan ?? 0;
      row.biayaPlatform = b?.platform ?? k?.platform ?? 0;
      row.returValue = rVal;
      row.closing = basis === 'bersih' ? (b?.closing ?? 0) : (k?.closing ?? 0);
      row.cac = safeDiv(bi, row.omzetSelected);
    }
  }

  // Fallback / Store-scope metrics using storeByDate when Jan-Jun OR specific store selected
  if (isStoreScope || !hasRealtimeSummary) {
    for (let d = 1; d <= days; d++) {
      const row = dailyMap.get(d)!;
      const sDay = storeByDate.get(row.date);
      if (!sDay) continue;
      if (sDay.biayaIklan > 0 || sDay.omzetIklan > 0 || sDay.varOmzet > 0) {
        activeDates.add(row.date);
      }
      const omz = sDay.varOmzet > 0 ? sDay.varOmzet : sDay.omzetIklan;
      row.omzetBersih = omz;
      row.omzetKotor = omz;
      row.omzetSelected = omz;
      row.biaya = sDay.biayaIklan;
      row.biayaIklan = sDay.biayaIklan;
      row.closing = sDay.pesanan;
      row.cac = safeDiv(sDay.biayaIklan, omz);

      omzetBersih += omz;
      omzetKotor += omz;
      biayaTotal += sDay.biayaIklan;
      biayaIklan += sDay.biayaIklan;
      closing += sDay.pesanan;
    }
  }

  const adSpendTotal = Object.values(adSpendByType).reduce((a, b) => a + b, 0);
  const adOmzetTotal = Object.values(adOmzetByType).reduce((a, b) => a + b, 0);
  // If RTB/RTM didn't split biayaIklan (Sep/Aug/Jul), populate display adSpendTotal from stores!
  if (biayaIklan === 0 && adSpendTotal > 0) {
    biayaIklan = adSpendTotal;
  }

  const adChannels = Object.keys({ ...adSpendByType, ...adOmzetByType })
    .map((key) => {
      const b = adSpendByType[key] || 0;
      const o = adOmzetByType[key] || 0;
      return {
        key,
        biaya: b,
        omzet: o,
        roas: safeDiv(o, b),
        cac: safeDiv(b, o),
        shareBiaya: safeDiv(b, adSpendTotal),
      };
    })
    .filter((x) => Math.abs(x.biaya) > 0 || x.omzet > 0)
    .sort((a, b) => b.omzet + b.biaya - (a.omzet + a.biaya));

  const storeLeaderboard = dataset.stores.map((s) => {
    const agg = storeAggMap.get(s.id)!;
    return {
      storeId: s.id,
      storeName: s.name,
      kanal: s.kanal,
      status: s.status,
      biayaIklan: agg.biayaIklan,
      omzetIklan: agg.omzetIklan,
      roas: safeDiv(agg.omzetIklan, agg.biayaIklan),
      cacIklan: safeDiv(agg.biayaIklan, agg.omzetIklan),
      variantOmzet: agg.variantOmzet,
      variantBiaya: agg.variantBiaya,
      variantPesanan: agg.variantPesanan,
      variantCac: safeDiv(agg.variantBiaya, agg.variantOmzet),
    };
  });

  const omzetSelected = basis === 'bersih' ? omzetBersih : omzetKotor;

  return {
    month,
    scope,
    isStoreScope,
    hasRealtimeSummary,
    activeDays: activeDates.size,
    daysInMonth: days,
    omzetBersih,
    omzetKotor,
    omzetSelected,
    biayaTotal,
    biayaIklan,
    biayaPlatform,
    biayaNonIklan,
    closing,
    botol,
    cac: safeDiv(biayaTotal, omzetSelected),
    roas: safeDiv(omzetSelected, biayaTotal),
    returPaket,
    returBotol,
    returValue,
    returPct: safeDiv(returValue, omzetKotor),
    adSpendTotal,
    adOmzetTotal,
    adRoas: safeDiv(adOmzetTotal, adSpendTotal),
    adCac: safeDiv(adSpendTotal, adOmzetTotal),
    dailySeries: Array.from(dailyMap.values()),
    adChannels,
    storeLeaderboard,
  };
}

// Variant Analytics
export type VariantEntityScope = 'semua' | 'marketplace' | 'akuisisi' | 'crm';

export interface VariantBreakdownRow {
  variant: VariantKey;
  biaya: number;
  omzetBersih: number;
  omzetKotor: number;
  omzetSelected: number;
  cac: number;
  roas: number;
  closingOrPesanan: number;
  botol: number;
  kontribusiOmzetPct: number;
  kontribusiBiayaPct: number;
}

export function getVariantAnalytics(
  dataset: ZymunoDataset,
  month: string,
  entityScope: VariantEntityScope,
  basis: DataBasis,
  storeFilter: string = 'semua',
  maxDayOfMonth?: number
): {
  activeDays: number;
  daysInMonth: number;
  rows: VariantBreakdownRow[];
  totals: {
    biaya: number;
    omzetSelected: number;
    omzetBersih: number;
    omzetKotor: number;
    cac: number;
    closingOrPesanan: number;
    botol: number;
  };
  monthlyTrend: {
    month: string;
    essentialOmzet: number;
    forMenOmzet: number;
    forFemmeOmzet: number;
    essentialBiaya: number;
    forMenBiaya: number;
    forFemmeBiaya: number;
    essentialCac: number;
    forMenCac: number;
    forFemmeCac: number;
  }[];
} {
  const variants: VariantKey[] = ['essential', 'forMen', 'forFemme'];
  const activeDates = new Set<string>();

  const aggregateForMonth = (m: string, dayCap?: number) => {
    const within = (dt: string) => !dayCap || Number(dt.slice(8, 10)) <= dayCap;
    const acc: Record<
      VariantKey,
      { biaya: number; omzetBersih: number; omzetKotor: number; closing: number; botol: number }
    > = {
      essential: { biaya: 0, omzetBersih: 0, omzetKotor: 0, closing: 0, botol: 0 },
      forMen: { biaya: 0, omzetBersih: 0, omzetKotor: 0, closing: 0, botol: 0 },
      forFemme: { biaya: 0, omzetBersih: 0, omzetKotor: 0, closing: 0, botol: 0 },
    };

    if (entityScope === 'semua' || entityScope === 'marketplace') {
      for (const sd of dataset.storeDaily) {
        if (sd.month !== m || !sd.variants || !within(sd.date)) continue;
        if (
          storeFilter !== 'semua' &&
          storeFilter !== sd.kanal &&
          storeFilter !== sd.storeId
        ) {
          continue;
        }
        if (m === month && (sd.variants.total.omzet > 0 || sd.variants.total.biaya > 0)) {
          activeDates.add(sd.date);
        }
        for (const v of variants) {
          const sv = sd.variants[v];
          if (!sv) continue;
          acc[v].biaya += sv.biaya;
          acc[v].omzetBersih += sv.omzet;
          acc[v].omzetKotor += sv.omzet;
          acc[v].closing += sv.pesanan;
          acc[v].botol += sv.pesanan;
        }
      }
    }

    if (entityScope === 'semua' || entityScope === 'akuisisi') {
      for (const ak of dataset.akuisisiDaily) {
        if (ak.month !== m || !within(ak.date)) continue;
        if (m === month && (ak.totalBiaya > 0 || ak.omsetKotor > 0)) {
          activeDates.add(ak.date);
        }
        acc[ak.variant].biaya += ak.totalBiaya;
        acc[ak.variant].omzetBersih += ak.omsetBersih;
        acc[ak.variant].omzetKotor += ak.omsetKotor;
        acc[ak.variant].closing += ak.closing;
        acc[ak.variant].botol += ak.botol;
      }
    }

    if (entityScope === 'semua' || entityScope === 'crm') {
      for (const cr of dataset.crmDaily) {
        if (cr.month !== m || !within(cr.date)) continue;
        if (m === month && (cr.omzet > 0 || cr.biayaMarketing > 0)) {
          activeDates.add(cr.date);
        }
        acc[cr.variant].biaya += cr.biayaMarketing;
        acc[cr.variant].omzetBersih += cr.omzet;
        acc[cr.variant].omzetKotor += cr.omzet;
        acc[cr.variant].closing += cr.closing;
        acc[cr.variant].botol += cr.botol;
      }
    }

    return acc;
  };

  const cur = aggregateForMonth(month, maxDayOfMonth);
  const sumOmzetSel = variants.reduce(
    (s, v) => s + (basis === 'bersih' ? cur[v].omzetBersih : cur[v].omzetKotor),
    0
  );
  const sumBiaya = variants.reduce((s, v) => s + cur[v].biaya, 0);
  const sumBersih = variants.reduce((s, v) => s + cur[v].omzetBersih, 0);
  const sumKotor = variants.reduce((s, v) => s + cur[v].omzetKotor, 0);
  const sumClosing = variants.reduce((s, v) => s + cur[v].closing, 0);
  const sumBotol = variants.reduce((s, v) => s + cur[v].botol, 0);

  const rows: VariantBreakdownRow[] = variants.map((v) => {
    const item = cur[v];
    const omz = basis === 'bersih' ? item.omzetBersih : item.omzetKotor;
    return {
      variant: v,
      biaya: item.biaya,
      omzetBersih: item.omzetBersih,
      omzetKotor: item.omzetKotor,
      omzetSelected: omz,
      cac: safeDiv(item.biaya, omz),
      roas: safeDiv(omz, item.biaya),
      closingOrPesanan: item.closing,
      botol: item.botol,
      kontribusiOmzetPct: safeDiv(omz, sumOmzetSel),
      kontribusiBiayaPct: safeDiv(item.biaya, sumBiaya),
    };
  });

  const monthlyTrend = ALL_MONTHS_2026.map((m) => {
    const agg = aggregateForMonth(m);
    const eo = basis === 'bersih' ? agg.essential.omzetBersih : agg.essential.omzetKotor;
    const mo = basis === 'bersih' ? agg.forMen.omzetBersih : agg.forMen.omzetKotor;
    const fo = basis === 'bersih' ? agg.forFemme.omzetBersih : agg.forFemme.omzetKotor;
    return {
      month: m,
      essentialOmzet: eo,
      forMenOmzet: mo,
      forFemmeOmzet: fo,
      essentialBiaya: agg.essential.biaya,
      forMenBiaya: agg.forMen.biaya,
      forFemmeBiaya: agg.forFemme.biaya,
      essentialCac: safeDiv(agg.essential.biaya, eo),
      forMenCac: safeDiv(agg.forMen.biaya, mo),
      forFemmeCac: safeDiv(agg.forFemme.biaya, fo),
    };
  });

  return {
    activeDays: activeDates.size,
    daysInMonth: getDaysInMonth(month),
    rows,
    totals: {
      biaya: sumBiaya,
      omzetSelected: sumOmzetSel,
      omzetBersih: sumBersih,
      omzetKotor: sumKotor,
      cac: safeDiv(sumBiaya, sumOmzetSel),
      closingOrPesanan: sumClosing,
      botol: sumBotol,
    },
    monthlyTrend,
  };
}

// Akuisisi Analytics
export function getAkuisisiAnalytics(
  dataset: ZymunoDataset,
  month: string,
  variantFilter: 'semua' | VariantKey,
  basis: DataBasis,
  maxDayOfMonth?: number
) {
  const days = getDaysInMonth(month);
  const withinDay = (date: string) =>
    !maxDayOfMonth || Number(date.slice(8, 10)) <= maxDayOfMonth;
  const dailyMap = new Map<
    number,
    {
      date: string;
      day: number;
      label: string;
      biayaIklan: number;
      biayaNonIklan: number;
      totalBiaya: number;
      omsetKotor: number;
      omsetBersih: number;
      omzetSelected: number;
      leadCs: number;
      closing: number;
      botol: number;
      paketRetur: number;
      botolRetur: number;
      cac: number;
    }
  >();

  for (let d = 1; d <= days; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    dailyMap.set(d, {
      date,
      day: d,
      label: String(d).padStart(2, '0'),
      biayaIklan: 0,
      biayaNonIklan: 0,
      totalBiaya: 0,
      omsetKotor: 0,
      omsetBersih: 0,
      omzetSelected: 0,
      leadCs: 0,
      closing: 0,
      botol: 0,
      paketRetur: 0,
      botolRetur: 0,
      cac: 0,
    });
  }

  const byVariant: Record<
    VariantKey,
    { biaya: number; omsetKotor: number; omsetBersih: number; leadCs: number; closing: number; botol: number; paketRetur: number }
  > = {
    essential: { biaya: 0, omsetKotor: 0, omsetBersih: 0, leadCs: 0, closing: 0, botol: 0, paketRetur: 0 },
    forMen: { biaya: 0, omsetKotor: 0, omsetBersih: 0, leadCs: 0, closing: 0, botol: 0, paketRetur: 0 },
    forFemme: { biaya: 0, omsetKotor: 0, omsetBersih: 0, leadCs: 0, closing: 0, botol: 0, paketRetur: 0 },
  };

  let biayaIklan = 0;
  let biayaNonIklan = 0;
  let totalBiaya = 0;
  let omsetKotor = 0;
  let omsetBersih = 0;
  let leadCs = 0;
  let closing = 0;
  let botol = 0;
  let paketRetur = 0;
  let botolRetur = 0;
  const activeDates = new Set<string>();

  for (const r of dataset.akuisisiDaily) {
    if (r.month !== month || !withinDay(r.date)) continue;

    // Collect variant totals for all variants regardless of single-variant filter
    byVariant[r.variant].biaya += r.totalBiaya;
    byVariant[r.variant].omsetKotor += r.omsetKotor;
    byVariant[r.variant].omsetBersih += r.omsetBersih;
    byVariant[r.variant].leadCs += r.leadCs;
    byVariant[r.variant].closing += r.closing;
    byVariant[r.variant].botol += r.botol;
    byVariant[r.variant].paketRetur += r.paketRetur;

    if (variantFilter !== 'semua' && r.variant !== variantFilter) continue;

    if (r.totalBiaya > 0 || r.omsetKotor > 0 || r.leadCs > 0) {
      activeDates.add(r.date);
    }

    biayaIklan += r.biayaIklan;
    biayaNonIklan += r.biayaNonIklan;
    totalBiaya += r.totalBiaya;
    omsetKotor += r.omsetKotor;
    omsetBersih += r.omsetBersih;
    leadCs += r.leadCs;
    closing += r.closing;
    botol += r.botol;
    paketRetur += r.paketRetur;
    botolRetur += r.botolRetur;

    const d = Number(r.date.slice(8, 10));
    const row = dailyMap.get(d);
    if (row) {
      row.biayaIklan += r.biayaIklan;
      row.biayaNonIklan += r.biayaNonIklan;
      row.totalBiaya += r.totalBiaya;
      row.omsetKotor += r.omsetKotor;
      row.omsetBersih += r.omsetBersih;
      row.omzetSelected += basis === 'bersih' ? r.omsetBersih : r.omsetKotor;
      row.leadCs += r.leadCs;
      row.closing += r.closing;
      row.botol += r.botol;
      row.paketRetur += r.paketRetur;
      row.botolRetur += r.botolRetur;
    }
  }

  const dailySeries = Array.from(dailyMap.values()).map((d) => ({
    ...d,
    cac: safeDiv(d.totalBiaya, d.omzetSelected),
  }));

  const omzetSelected = basis === 'bersih' ? omsetBersih : omsetKotor;

  return {
    month,
    activeDays: activeDates.size,
    daysInMonth: days,
    biayaIklan,
    biayaNonIklan,
    totalBiaya,
    omsetKotor,
    omsetBersih,
    omzetSelected,
    cac: safeDiv(totalBiaya, omzetSelected),
    cacKotor: safeDiv(totalBiaya, omsetKotor),
    cacBersih: safeDiv(totalBiaya, omsetBersih),
    roas: safeDiv(omzetSelected, totalBiaya),
    biayaPerKontak: safeDiv(totalBiaya, leadCs),
    leadCs,
    closing,
    botol,
    closingRate: safeDiv(closing, leadCs),
    upSell: safeDiv(botol, closing),
    paketRetur,
    botolRetur,
    returPct: safeDiv(paketRetur, closing),
    dailySeries,
    byVariant,
  };
}

// CRM Analytics
export function getCrmAnalytics(
  dataset: ZymunoDataset,
  month: string,
  variantFilter: 'semua' | VariantKey,
  maxDayOfMonth?: number
) {
  const days = getDaysInMonth(month);
  const withinDay = (date: string) =>
    !maxDayOfMonth || Number(date.slice(8, 10)) <= maxDayOfMonth;
  const dailyMap = new Map<
    number,
    {
      date: string;
      day: number;
      label: string;
      closing: number;
      botol: number;
      omzet: number;
      biayaMarketing: number;
      omzetAcqCrm: number;
      cac: number;
    }
  >();

  for (let d = 1; d <= days; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    dailyMap.set(d, {
      date,
      day: d,
      label: String(d).padStart(2, '0'),
      closing: 0,
      botol: 0,
      omzet: 0,
      biayaMarketing: 0,
      omzetAcqCrm: 0,
      cac: 0,
    });
  }

  const byVariant: Record<
    VariantKey,
    { closing: number; botol: number; omzet: number; biayaMarketing: number; omzetAcqCrm: number }
  > = {
    essential: { closing: 0, botol: 0, omzet: 0, biayaMarketing: 0, omzetAcqCrm: 0 },
    forMen: { closing: 0, botol: 0, omzet: 0, biayaMarketing: 0, omzetAcqCrm: 0 },
    forFemme: { closing: 0, botol: 0, omzet: 0, biayaMarketing: 0, omzetAcqCrm: 0 },
  };

  let closing = 0;
  let botol = 0;
  let omzet = 0;
  let biayaMarketing = 0;
  let omzetAcqCrm = 0;
  const activeDates = new Set<string>();

  // Get Akuisisi cost for blended %CAC Acq + CRM
  let acqBiaya = 0;
  let acqOmzetKotor = 0;
  for (const a of dataset.akuisisiDaily) {
    if (a.month !== month || !withinDay(a.date)) continue;
    if (variantFilter !== 'semua' && a.variant !== variantFilter) continue;
    acqBiaya += a.totalBiaya;
    acqOmzetKotor += a.omsetKotor;
  }

  for (const r of dataset.crmDaily) {
    if (r.month !== month || !withinDay(r.date)) continue;
    byVariant[r.variant].closing += r.closing;
    byVariant[r.variant].botol += r.botol;
    byVariant[r.variant].omzet += r.omzet;
    byVariant[r.variant].biayaMarketing += r.biayaMarketing;
    byVariant[r.variant].omzetAcqCrm += r.omzetAcqCrm;

    if (variantFilter !== 'semua' && r.variant !== variantFilter) continue;
    if (r.omzet > 0 || r.biayaMarketing > 0) activeDates.add(r.date);

    closing += r.closing;
    botol += r.botol;
    omzet += r.omzet;
    biayaMarketing += r.biayaMarketing;
    omzetAcqCrm += r.omzetAcqCrm > 0 ? r.omzetAcqCrm : r.omzet;

    const d = Number(r.date.slice(8, 10));
    const row = dailyMap.get(d);
    if (row) {
      row.closing += r.closing;
      row.botol += r.botol;
      row.omzet += r.omzet;
      row.biayaMarketing += r.biayaMarketing;
      row.omzetAcqCrm += r.omzetAcqCrm;
    }
  }

  const combinedAcqCrmOmzet = omzet + acqOmzetKotor;
  const dailySeries = Array.from(dailyMap.values()).map((d) => ({
    ...d,
    cac: safeDiv(d.biayaMarketing, d.omzet),
  }));

  return {
    month,
    activeDays: activeDates.size,
    daysInMonth: days,
    closing,
    botol,
    upSell: safeDiv(botol, closing),
    omzet,
    biayaMarketing,
    cacCrm: safeDiv(biayaMarketing, omzet),
    roasCrm: safeDiv(omzet, biayaMarketing),
    kontribusiTerhadapAcqCrm: safeDiv(omzet, combinedAcqCrmOmzet),
    omzetAcqCrm: combinedAcqCrmOmzet,
    blendedCacAcqCrm: safeDiv(acqBiaya + biayaMarketing, combinedAcqCrmOmzet),
    dailySeries,
    byVariant,
  };
}

// Estimasi Engine
export interface EntityEstimationRow {
  entity: 'Marketplace' | 'Akuisisi' | 'CRM' | 'Total Gabungan';
  elapsedDays: number;
  daysInMonth: number;
  todayDay: number;
  mtdBiayaIklan: number;
  mtdBiayaPlatform: number;
  mtdBiayaNonIklan: number;
  mtdTotalBiaya: number;
  mtdOmzetBersih: number;
  mtdOmzetKotor: number;
  mtdClosing: number;
  avgHarianBiayaIklan: number;
  avgHarianBiayaPlatform: number;
  avgHarianTotalBiaya: number;
  avgHarianOmzetBersih: number;
  avgHarianOmzetKotor: number;
  avgHarianClosing: number;
  estFullBiayaIklan: number;
  estFullBiayaPlatform: number;
  estFullTotalBiaya: number;
  estFullOmzetBersih: number;
  estFullOmzetKotor: number;
  estFullClosing: number;
  estSheetH1BiayaIklan: number;
  estSheetH1OmzetBersih: number;
  cacEst: number;
  kontribusiOmzetBersih: number;
  kontribusiBiaya: number;
}

export function getEntityEstimations(
  dataset: ZymunoDataset,
  month: string,
  basis: DataBasis,
  customElapsedDays?: number
): EntityEstimationRow[] {
  const summary = getOverviewMonthSummary(dataset, month, basis);
  const daysInMonth = summary.daysInMonth;
  const elapsed =
    customElapsedDays && customElapsedDays > 0
      ? customElapsedDays
      : Math.max(1, summary.activeDays);
  const todayDay =
    month === dataset.metadata.currentMonth
      ? dataset.metadata.todayDayDec
      : elapsed;

  const totalBersih = summary.total.omzetBersih;
  const totalBiaya = summary.total.biaya;

  const build = (
    name: EntityEstimationRow['entity'],
    e: EntityMetrics
  ): EntityEstimationRow => {
    const avgIklan = safeDiv(e.biayaIklan, elapsed);
    const avgPlat = safeDiv(e.biayaPlatform, elapsed);
    const avgBiaya = safeDiv(e.biaya, elapsed);
    const avgBersih = safeDiv(e.omzetBersih, elapsed);
    const avgKotor = safeDiv(e.omzetKotor, elapsed);
    const avgClosing = safeDiv(e.closing, elapsed);

    const estBiaya = avgBiaya * daysInMonth;
    const estBersih = avgBersih * daysInMonth;
    const estKotor = avgKotor * daysInMonth;

    return {
      entity: name,
      elapsedDays: elapsed,
      daysInMonth,
      todayDay,
      mtdBiayaIklan: e.biayaIklan,
      mtdBiayaPlatform: e.biayaPlatform,
      mtdBiayaNonIklan: e.biayaNonIklan,
      mtdTotalBiaya: e.biaya,
      mtdOmzetBersih: e.omzetBersih,
      mtdOmzetKotor: e.omzetKotor,
      mtdClosing: e.closing,
      avgHarianBiayaIklan: avgIklan,
      avgHarianBiayaPlatform: avgPlat,
      avgHarianTotalBiaya: avgBiaya,
      avgHarianOmzetBersih: avgBersih,
      avgHarianOmzetKotor: avgKotor,
      avgHarianClosing: avgClosing,
      estFullBiayaIklan: avgIklan * daysInMonth,
      estFullBiayaPlatform: avgPlat * daysInMonth,
      estFullTotalBiaya: estBiaya,
      estFullOmzetBersih: estBersih,
      estFullOmzetKotor: estKotor,
      estFullClosing: avgClosing * daysInMonth,
      estSheetH1BiayaIklan: avgIklan * todayDay,
      estSheetH1OmzetBersih: avgBersih * todayDay,
      cacEst: safeDiv(estBiaya, basis === 'bersih' ? estBersih : estKotor),
      kontribusiOmzetBersih: safeDiv(e.omzetBersih, totalBersih),
      kontribusiBiaya: safeDiv(e.biaya, totalBiaya),
    };
  };

  return [
    build('Marketplace', summary.marketplace),
    build('Akuisisi', summary.akuisisi),
    build('CRM', summary.crm),
    build('Total Gabungan', summary.total),
  ];
}

// Evaluasi Period-to-Period Comparator Engine
export function computeEvaluasiPeriod(
  dataset: ZymunoDataset,
  start: string,
  end: string,
  basis: DataBasis,
  channel: string // 'semua' | 'marketplace' | 'shopee' | 'lazada' | 'akuisisi' | 'crm' | storeId
): EvaluasiPeriodSnapshot {
  const sDate = new Date(start + 'T00:00:00');
  const eDate = new Date(end + 'T00:00:00');
  const days =
    Number.isFinite(sDate.getTime()) && Number.isFinite(eDate.getTime())
      ? Math.max(1, Math.round((eDate.getTime() - sDate.getTime()) / 86400000) + 1)
      : 1;

  const isStore = dataset.stores.some((s) => s.id === channel);
  const availableSet = new Set<string>();

  let biaya = 0;
  let iklan = 0;
  let platform = 0;
  let nonIklan = 0;
  let omzet = 0;
  let gross = 0;
  let retur = 0;
  let paket = 0;
  let botol = 0;

  const inRange = (dt: string) => dt >= start && dt <= end;

  if (channel === 'semua' || channel === 'marketplace' || channel === 'shopee' || channel === 'lazada') {
    const kKey = channel === 'shopee' ? 'shopee' : channel === 'lazada' ? 'lazada' : 'total';
    for (const r of dataset.marketplaceDaily) {
      if (!inRange(r.date)) continue;
      const b = r.bersih?.[kKey];
      const k = r.kotor?.[kKey];
      const ret = r.kotor?.retur?.[kKey];
      const bOmz = b?.omzet ?? 0;
      const kOmz = k?.omzet ?? 0;
      const bi = b?.biaya ?? k?.biaya ?? 0;
      if (bOmz > 0 || kOmz > 0 || bi > 0) availableSet.add(r.date);

      biaya += bi;
      iklan += b?.iklan ?? k?.iklan ?? 0;
      platform += b?.platform ?? k?.platform ?? 0;
      nonIklan += b?.nonIklan ?? k?.nonIklan ?? 0;
      omzet += basis === 'bersih' ? bOmz : kOmz;
      gross += kOmz;
      retur += ret?.value ?? Math.max(0, kOmz - bOmz);
      paket += basis === 'bersih' ? (b?.closing ?? 0) : (k?.closing ?? 0);
      botol += basis === 'bersih' ? (b?.botol ?? 0) : (k?.botol ?? 0);
    }
  }

  if (isStore) {
    for (const sd of dataset.storeDaily) {
      if (sd.storeId !== channel || !inRange(sd.date)) continue;
      const varOmz = sd.variants?.total.omzet ?? 0;
      const omz = varOmz > 0 ? varOmz : sd.omzetIklanTotal;
      if (sd.biayaIklanTotal > 0 || omz > 0) availableSet.add(sd.date);
      biaya += sd.biayaIklanTotal;
      iklan += sd.biayaIklanTotal;
      omzet += omz;
      gross += omz;
      paket += sd.variants?.total.pesanan ?? 0;
      botol += sd.variants?.total.pesanan ?? 0;
    }
  }

  if (channel === 'semua' || channel === 'akuisisi') {
    for (const a of dataset.akuisisiDaily) {
      if (!inRange(a.date)) continue;
      if (a.totalBiaya > 0 || a.omsetKotor > 0 || a.omsetBersih > 0) {
        availableSet.add(a.date);
      }
      biaya += a.totalBiaya;
      iklan += a.biayaIklan;
      nonIklan += a.biayaNonIklan;
      omzet += basis === 'bersih' ? a.omsetBersih : a.omsetKotor;
      gross += a.omsetKotor;
      retur += Math.max(0, a.omsetKotor - a.omsetBersih);
      paket += a.closing;
      botol += a.botol;
    }
  }

  if (channel === 'semua' || channel === 'crm') {
    for (const c of dataset.crmDaily) {
      if (!inRange(c.date)) continue;
      if (c.omzet > 0 || c.biayaMarketing > 0) availableSet.add(c.date);
      biaya += c.biayaMarketing;
      iklan += c.biayaMarketing;
      omzet += c.omzet;
      gross += c.omzet;
      paket += c.closing;
      botol += c.botol;
    }
  }

  const available = availableSet.size;
  const warnings: string[] = [];
  if (available < days) {
    warnings.push(`Tersedia ${available} dari ${days} hari pada rentang ini.`);
  }

  return {
    start,
    end,
    days,
    available,
    complete: available >= days,
    provisional: [],
    missing: [],
    warnings,
    metrics: {
      biaya,
      iklan,
      platform,
      nonIklan,
      omzet,
      gross,
      retur,
      returPct: safeDiv(retur, gross),
      cac: safeDiv(biaya, omzet),
      paket,
      botol,
      avgBiaya: safeDiv(biaya, Math.max(1, available)),
      avgOmzet: safeDiv(omzet, Math.max(1, available)),
    },
  };
}

export function getMoMOverview(
  dataset: ZymunoDataset,
  month: string,
  basis: DataBasis,
  appleToAppleMtd = false
) {
  const current = getOverviewMonthSummary(dataset, month, basis);
  const prevMonthKey = getPrevMonth(month);
  if (!prevMonthKey) {
    return { current, previous: null, deltas: null };
  }
  const maxDay =
    appleToAppleMtd && current.isCurrentPartialMonth
      ? current.activeDays
      : undefined;
  const previous = getOverviewMonthSummary(dataset, prevMonthKey, basis, maxDay);

  return {
    current,
    previous,
    deltas: {
      omzetSelected: calcDelta(current.total.omzetSelected, previous.total.omzetSelected),
      omzetBersih: calcDelta(current.total.omzetBersih, previous.total.omzetBersih),
      omzetKotor: calcDelta(current.total.omzetKotor, previous.total.omzetKotor),
      biaya: calcDelta(current.total.biaya, previous.total.biaya),
      cac: calcDelta(current.total.cacSelected, previous.total.cacSelected),
      closing: calcDelta(current.total.closing, previous.total.closing),
    },
  };
}

export function getDataAnomalies(
  dataset: ZymunoDataset,
  month: string,
  scope: 'all' | 'marketplace' | 'varian' | 'akuisisi' | 'crm' = 'all'
): DataAnomaly[] {
  const results: DataAnomaly[] = [];
  const seenIds = new Set<string>();
  const prevMonth = getPrevMonth(month);

  const pushUnique = (a: DataAnomaly) => {
    if (seenIds.has(a.id)) return;
    seenIds.add(a.id);
    results.push(a);
  };

  // 1. Parser-level structural anomalies (for active month OR prev comparison month on variant gap)
  for (const a of dataset.anomalies || []) {
    const scopeMatch =
      scope === 'all' ||
      a.scope === scope ||
      (scope === 'marketplace' && (a.scope === 'marketplace' || a.scope === 'varian')) ||
      (scope === 'varian' && a.scope === 'varian');
    if (!scopeMatch) continue;
    if (a.month === month || (a.scope === 'varian' && a.month === prevMonth)) {
      pushUnique(a);
    }
  }

  // 2. Runtime Marketplace & Store checks
  if (scope === 'all' || scope === 'marketplace' || scope === 'varian') {
    const storeMonthTotals = new Map<
      string,
      { name: string; biayaIklan: number; varBiaya: number; varOmzet: number; varPesanan: number; negDays: number }
    >();
    for (const sd of dataset.storeDaily) {
      if (sd.month !== month) continue;
      const cur = storeMonthTotals.get(sd.storeId) || {
        name: sd.storeName,
        biayaIklan: 0,
        varBiaya: 0,
        varOmzet: 0,
        varPesanan: 0,
        negDays: 0,
      };
      cur.biayaIklan += sd.biayaIklanTotal;
      if (sd.biayaIklanTotal < 0 || Object.values(sd.adsBiaya).some((v) => v < 0)) {
        cur.negDays += 1;
      }
      if (sd.variants?.total) {
        cur.varBiaya += sd.variants.total.biaya;
        cur.varOmzet += sd.variants.total.omzet;
        cur.varPesanan += sd.variants.total.pesanan;
      }
      storeMonthTotals.set(sd.storeId, cur);
    }

    for (const [sid, st] of storeMonthTotals.entries()) {
      if (st.negDays > 0) {
        pushUnique({
          id: `neg-cost-${sid}-${month}`,
          scope: 'marketplace',
          month,
          severity: 'info',
          source: st.name,
          message: `${st.name}: Ditemukan ${st.negDays} hari dengan nilai subsidi/biaya negatif pada ${formatMonthLabel(month)} (penyesuaian klaim/rebate iklan).`,
        });
      }
      if (st.varOmzet > 0 && st.varBiaya > st.varOmzet) {
        const cacPct = (safeDiv(st.varBiaya, st.varOmzet) * 100).toFixed(1);
        pushUnique({
          id: `cac-over-100-${sid}-${month}`,
          scope: 'varian',
          month,
          severity: 'warning',
          source: st.name,
          message: `${st.name}: Total biaya varian melebihi omzet pada ${formatMonthLabel(month)} (CAC ${cacPct}%).`,
        });
      }
    }

    // Check days in RTB/RTM where Lazada or Shopee has cost > 0 but closing === 0
    for (const r of dataset.marketplaceDaily) {
      if (r.month !== month) continue;
      const lzB = r.bersih?.lazada;
      const lzK = r.kotor?.lazada;
      if (lzK && lzK.biaya > 0 && lzK.closing === 0 && lzK.omzet === 0) {
        pushUnique({
          id: `mp-lz-zero-${r.date}`,
          scope: 'marketplace',
          month,
          severity: 'info',
          source: 'Real Time Marketplace',
          message: `Lazada ${r.date}: Tercatat biaya Rp ${Math.round(lzK.biaya).toLocaleString('id-ID')} sementara closing & omzet tertulis 0 (kemungkinan data pesanan harian belum masuk saat snapshot).`,
        });
      } else if (lzB && lzB.biaya > 0 && lzB.omzet === 0 && lzB.closing === 0) {
        pushUnique({
          id: `mp-lzb-zero-${r.date}`,
          scope: 'marketplace',
          month,
          severity: 'info',
          source: 'Real Time Bersih',
          message: `Lazada ${r.date}: Tercatat biaya bersih tanpa omzet.`,
        });
      }
    }
  }

  // 3. Runtime Akuisisi checks
  if (scope === 'all' || scope === 'akuisisi' || scope === 'varian') {
    let highReturDays = 0;
    let totalAkBiaya = 0;
    let totalAkOmzetBersih = 0;
    for (const a of dataset.akuisisiDaily) {
      if (a.month !== month) continue;
      totalAkBiaya += a.totalBiaya;
      totalAkOmzetBersih += a.omsetBersih;
      if (a.closing > 0 && safeDiv(a.paketRetur, a.closing) > 0.25) {
        highReturDays += 1;
      }
    }
    if (totalAkOmzetBersih > 0 && totalAkBiaya > totalAkOmzetBersih * 1.5) {
      pushUnique({
        id: `ak-cac-high-${month}`,
        scope: 'akuisisi',
        month,
        severity: 'warning',
        source: 'Akuisisi',
        message: `Akuisisi ${formatMonthLabel(month)}: CAC front-end tercatat ${(safeDiv(totalAkBiaya, totalAkOmzetBersih) * 100).toFixed(1)}% (disarankan pantau bersama kontribusi repeat order CRM).`,
      });
    }
    if (highReturDays > 0) {
      pushUnique({
        id: `ak-retur-high-${month}`,
        scope: 'akuisisi',
        month,
        severity: 'warning',
        source: 'Akuisisi',
        message: `Akuisisi ${formatMonthLabel(month)}: Terdapat ${highReturDays} hari dengan tingkat retur di atas 25%.`,
      });
    }
  }

  return results;
}

/* ============================================================================
 * 7. IKLAN ANALYTICS (dedicated Ad Spend & Ad Omzet across Marketplace stores)
 * ============================================================================ */

export interface IklanSummaryResult {
  month: string;
  scope: MpFilterScope;
  daysInMonth: number;
  activeDays: number;
  lastSalesDay: number;
  lastAnyDay: number;
  totalBiayaIklan: number;
  totalSubsidi: number;
  totalOmzetIklan: number;
  roas: number;
  acosRatio: number; // biaya / omzet
  storeVariantOmzet: number;
  storeVariantBiaya: number;
  storeVariantPesanan: number;
  dailySeries: {
    date: string;
    day: number;
    label: string;
    biayaIklan: number;
    omzetIklan: number;
    subsidi: number;
    roas: number;
    acosRatio: number;
  }[];
  adChannels: {
    key: string;
    biaya: number;
    omzet: number;
    roas: number;
    acosRatio: number;
    shareBiaya: number;
    shareOmzet: number;
  }[];
  storeLeaderboard: {
    storeId: string;
    storeName: string;
    kanal: KanalKey;
    status: string;
    biayaIklan: number;
    omzetIklan: number;
    subsidi: number;
    roas: number;
    acosRatio: number;
    shareBiaya: number;
  }[];
}

export function getIklanAnalytics(
  dataset: ZymunoDataset,
  month: string,
  scope: MpFilterScope,
  maxDayOfMonth?: number
): IklanSummaryResult {
  const days = getDaysInMonth(month);
  const withinDay = (date: string) =>
    !maxDayOfMonth || Number(date.slice(8, 10)) <= maxDayOfMonth;

  const storeAgg = new Map<
    string,
    { biaya: number; omzet: number; subsidi: number }
  >();
  for (const s of dataset.stores) {
    storeAgg.set(s.id, { biaya: 0, omzet: 0, subsidi: 0 });
  }

  const adSpendByType: Record<string, number> = {};
  const adOmzetByType: Record<string, number> = {};
  const byDate = new Map<
    string,
    { biaya: number; omzet: number; subsidi: number }
  >();

  let totalBiayaIklan = 0;
  let totalSubsidi = 0;
  let totalOmzetIklan = 0;
  let storeVariantOmzet = 0;
  let storeVariantBiaya = 0;
  let storeVariantPesanan = 0;
  let lastSalesDay = 0;
  let lastAnyDay = 0;

  for (const sd of dataset.storeDaily) {
    if (sd.month !== month || !withinDay(sd.date)) continue;
    const sa = storeAgg.get(sd.storeId);
    if (sa) {
      sa.biaya += sd.biayaIklanTotal;
      sa.omzet += sd.omzetIklanTotal;
      sa.subsidi += sd.adsBiaya.subsidi || 0;
    }

    const matches =
      scope === 'semua' || scope === sd.kanal || scope === sd.storeId;
    if (!matches) continue;

    const d = Number(sd.date.slice(8, 10));
    if (sd.omzetIklanTotal > 0 && d > lastSalesDay) lastSalesDay = d;
    if (
      (sd.omzetIklanTotal > 0 || sd.biayaIklanTotal !== 0) &&
      d > lastAnyDay
    ) {
      lastAnyDay = d;
    }

    totalBiayaIklan += sd.biayaIklanTotal;
    totalOmzetIklan += sd.omzetIklanTotal;
    totalSubsidi += sd.adsBiaya.subsidi || 0;

    if (sd.variants?.total) {
      storeVariantOmzet += sd.variants.total.omzet;
      storeVariantBiaya += sd.variants.total.biaya;
      storeVariantPesanan += sd.variants.total.pesanan;
    }

    for (const [k, v] of Object.entries(sd.adsBiaya)) {
      if (k === 'subsidi') continue;
      adSpendByType[k] = (adSpendByType[k] || 0) + v;
    }
    for (const [k, v] of Object.entries(sd.adsOmzet)) {
      adOmzetByType[k] = (adOmzetByType[k] || 0) + v;
    }

    const cur = byDate.get(sd.date) || { biaya: 0, omzet: 0, subsidi: 0 };
    cur.biaya += sd.biayaIklanTotal;
    cur.omzet += sd.omzetIklanTotal;
    cur.subsidi += sd.adsBiaya.subsidi || 0;
    byDate.set(sd.date, cur);
  }

  const adKeySet = new Set([
    ...Object.keys(adSpendByType),
    ...Object.keys(adOmzetByType),
  ]);
  const sumPositiveSpend = Array.from(adKeySet).reduce(
    (s, k) => s + Math.max(0, adSpendByType[k] || 0),
    0
  );
  const sumAdOmzet = Array.from(adKeySet).reduce(
    (s, k) => s + (adOmzetByType[k] || 0),
    0
  );

  const adChannels = Array.from(adKeySet)
    .map((key) => {
      const b = adSpendByType[key] || 0;
      const o = adOmzetByType[key] || 0;
      return {
        key,
        biaya: b,
        omzet: o,
        roas: safeDiv(o, b),
        acosRatio: safeDiv(b, o),
        shareBiaya: safeDiv(b, sumPositiveSpend || totalBiayaIklan),
        shareOmzet: safeDiv(o, sumAdOmzet),
      };
    })
    .filter((c) => c.biaya !== 0 || c.omzet !== 0)
    .sort((a, b) => b.biaya - a.biaya);

  const allStoreSpend = Array.from(storeAgg.values()).reduce(
    (s, v) => s + Math.max(0, v.biaya),
    0
  );
  const storeLeaderboard = dataset.stores
    .filter((s) => scope === 'semua' || scope === s.kanal || scope === s.id)
    .map((s) => {
      const agg = storeAgg.get(s.id) || { biaya: 0, omzet: 0, subsidi: 0 };
      return {
        storeId: s.id,
        storeName: s.name,
        kanal: s.kanal,
        status: s.status,
        biayaIklan: agg.biaya,
        omzetIklan: agg.omzet,
        subsidi: agg.subsidi,
        roas: safeDiv(agg.omzet, agg.biaya),
        acosRatio: safeDiv(agg.biaya, agg.omzet),
        shareBiaya: safeDiv(agg.biaya, allStoreSpend),
      };
    })
    .sort((a, b) => b.biayaIklan - a.biayaIklan);

  const dailySeries = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({
      date,
      day: Number(date.slice(8, 10)),
      label: date.slice(8, 10),
      biayaIklan: v.biaya,
      omzetIklan: v.omzet,
      subsidi: v.subsidi,
      roas: safeDiv(v.omzet, v.biaya),
      acosRatio: safeDiv(v.biaya, v.omzet),
    }));

  return {
    month,
    scope,
    daysInMonth: days,
    activeDays: lastSalesDay || lastAnyDay || dailySeries.length,
    lastSalesDay,
    lastAnyDay,
    totalBiayaIklan,
    totalSubsidi,
    totalOmzetIklan,
    roas: safeDiv(totalOmzetIklan, totalBiayaIklan),
    acosRatio: safeDiv(totalBiayaIklan, totalOmzetIklan),
    storeVariantOmzet,
    storeVariantBiaya,
    storeVariantPesanan,
    dailySeries,
    adChannels,
    storeLeaderboard,
  };
}

/* ============================================================================
 * 8. STORE × VARIANT MATRIX (Parity with Apps Script code.gs)
 * ============================================================================ */

export interface StoreVariantCell {
  biaya: number;
  omzet: number;
  pesanan: number;
  cac: number;
  shareInStore: number;
  shareInVariant: number;
}

export interface StoreVariantMatrixRow {
  storeId: string;
  storeName: string;
  kanal: KanalKey;
  status: string;
  totalBiaya: number;
  totalOmzet: number;
  totalPesanan: number;
  totalCac: number;
  byVariant: Record<VariantKey, StoreVariantCell>;
}

export function getStoreVariantMatrix(
  dataset: ZymunoDataset,
  month: string,
  maxDayOfMonth?: number
): StoreVariantMatrixRow[] {
  const withinDay = (date: string) =>
    !maxDayOfMonth || Number(date.slice(8, 10)) <= maxDayOfMonth;

  const map = new Map<
    string,
    Record<VariantKey, { biaya: number; omzet: number; pesanan: number }>
  >();
  for (const s of dataset.stores) {
    map.set(s.id, {
      essential: { biaya: 0, omzet: 0, pesanan: 0 },
      forMen: { biaya: 0, omzet: 0, pesanan: 0 },
      forFemme: { biaya: 0, omzet: 0, pesanan: 0 },
    });
  }

  for (const sd of dataset.storeDaily) {
    if (sd.month !== month || !withinDay(sd.date) || !sd.variants) continue;
    const entry = map.get(sd.storeId);
    if (!entry) continue;
    (['essential', 'forMen', 'forFemme'] as VariantKey[]).forEach((vk) => {
      entry[vk].biaya += sd.variants![vk].biaya;
      entry[vk].omzet += sd.variants![vk].omzet;
      entry[vk].pesanan += sd.variants![vk].pesanan;
    });
  }

  const variantOmzTotal: Record<VariantKey, number> = {
    essential: 0,
    forMen: 0,
    forFemme: 0,
  };
  for (const vMap of map.values()) {
    variantOmzTotal.essential += vMap.essential.omzet;
    variantOmzTotal.forMen += vMap.forMen.omzet;
    variantOmzTotal.forFemme += vMap.forFemme.omzet;
  }

  return dataset.stores
    .map((s) => {
      const entry = map.get(s.id)!;
      const totalBiaya =
        entry.essential.biaya + entry.forMen.biaya + entry.forFemme.biaya;
      const totalOmzet =
        entry.essential.omzet + entry.forMen.omzet + entry.forFemme.omzet;
      const totalPesanan =
        entry.essential.pesanan +
        entry.forMen.pesanan +
        entry.forFemme.pesanan;

      const buildCell = (vk: VariantKey): StoreVariantCell => ({
        biaya: entry[vk].biaya,
        omzet: entry[vk].omzet,
        pesanan: entry[vk].pesanan,
        cac: safeDiv(entry[vk].biaya, entry[vk].omzet),
        shareInStore: safeDiv(entry[vk].omzet, totalOmzet),
        shareInVariant: safeDiv(entry[vk].omzet, variantOmzTotal[vk]),
      });

      return {
        storeId: s.id,
        storeName: s.name,
        kanal: s.kanal,
        status: s.status,
        totalBiaya,
        totalOmzet,
        totalPesanan,
        totalCac: safeDiv(totalBiaya, totalOmzet),
        byVariant: {
          essential: buildCell('essential'),
          forMen: buildCell('forMen'),
          forFemme: buildCell('forFemme'),
        },
      };
    })
    .filter((r) => r.totalOmzet > 0 || r.totalBiaya > 0 || r.totalPesanan > 0)
    .sort((a, b) => b.totalOmzet - a.totalOmzet);
}

/* ============================================================================
 * 9. TINJAUAN PRODUK ANALYTICS (Trafik vs Pesanan + Marketplace Filters)
 * ============================================================================ */

export interface TinjauanSummaryResult {
  month: string;
  scope: MpFilterScope;
  daysInMonth: number;
  activeDays: number;
  rowCount: number;
  // Trafik Totals
  pengunjungProduk: number;
  halamanDilihat: number;
  avgProdukDikunjungi: number;
  melihatTanpaMembeli: number;
  tingkatTanpaMembeli: number;
  klikPencarian: number;
  suka: number;
  pengunjungKeranjang: number;
  produkKeranjang: number;
  tingkatKeranjang: number;
  viewsPerVisitor: number;
  // Pesanan Totals
  pembeliDibuat: number;
  produkDibuat: number;
  avgSkuDipesan: number;
  penjualanDibuat: number;
  konversiDibuat: number;
  aovDibuat: number;
  pembeliSiapDikirim: number;
  produkSiapDikirim: number;
  avgSkuSiapDikirim: number;
  penjualanSiapDikirim: number;
  konversiSiapDikirim: number;
  aovSiapDikirim: number;
  rasioSiapVsDibuat: number;
  // Series & Store Breakdown
  dailySeries: {
    date: string;
    day: number;
    label: string;
    pengunjungProduk: number;
    halamanDilihat: number;
    avgProdukDikunjungi: number;
    melihatTanpaMembeli: number;
    tingkatTanpaMembeli: number;
    klikPencarian: number;
    suka: number;
    pengunjungKeranjang: number;
    produkKeranjang: number;
    tingkatKeranjang: number;
    pembeliDibuat: number;
    produkDibuat: number;
    avgSkuDipesan: number;
    penjualanDibuat: number;
    konversiDibuat: number;
    pembeliSiapDikirim: number;
    produkSiapDikirim: number;
    avgSkuSiapDikirim: number;
    penjualanSiapDikirim: number;
    konversiSiapDikirim: number;
    rasioSiapVsDibuat: number;
  }[];
  storeLeaderboard: {
    storeId: string;
    storeName: string;
    kanal: KanalKey;
    status: string;
    daysCount: number;
    pengunjungProduk: number;
    halamanDilihat: number;
    pengunjungKeranjang: number;
    tingkatKeranjang: number;
    tingkatTanpaMembeli: number;
    klikPencarian: number;
    suka: number;
    pembeliDibuat: number;
    penjualanDibuat: number;
    konversiDibuat: number;
    pembeliSiapDikirim: number;
    penjualanSiapDikirim: number;
    konversiSiapDikirim: number;
    rasioSiapVsDibuat: number;
  }[];
}

export function getTinjauanProdukAnalytics(
  records: TinjauanProdukRecord[],
  stores: StoreMeta[],
  month: string,
  scope: MpFilterScope,
  maxDayOfMonth?: number
): TinjauanSummaryResult {
  const days = getDaysInMonth(month);
  const withinDay = (date: string) =>
    !maxDayOfMonth || Number(date.slice(8, 10)) <= maxDayOfMonth;

  const byDate = new Map<
    string,
    {
      pengunjungProduk: number;
      halamanDilihat: number;
      produkDikunjungiSum: number;
      melihatTanpaMembeli: number;
      klikPencarian: number;
      suka: number;
      pengunjungKeranjang: number;
      produkKeranjang: number;
      pembeliDibuat: number;
      produkDibuat: number;
      skuDipesanSum: number;
      penjualanDibuat: number;
      pembeliSiapDikirim: number;
      produkSiapDikirim: number;
      skuSiapDikirimSum: number;
      penjualanSiapDikirim: number;
      count: number;
    }
  >();

  const storeAgg = new Map<
    string,
    {
      storeName: string;
      kanal: KanalKey;
      status: string;
      dates: Set<string>;
      pengunjungProduk: number;
      halamanDilihat: number;
      melihatTanpaMembeli: number;
      klikPencarian: number;
      suka: number;
      pengunjungKeranjang: number;
      pembeliDibuat: number;
      penjualanDibuat: number;
      pembeliSiapDikirim: number;
      penjualanSiapDikirim: number;
    }
  >();

  let rowCount = 0;

  for (const r of records) {
    if (r.month !== month || !withinDay(r.date)) continue;

    // Store leaderboard collects all stores (or filtered by kanal if desired)
    const meta = stores.find((s) => s.id === r.storeId);
    const existingStore = storeAgg.get(r.storeId) || {
      storeName: meta?.name || r.storeName,
      kanal: meta?.kanal || r.kanal,
      status: meta?.status || '-',
      dates: new Set<string>(),
      pengunjungProduk: 0,
      halamanDilihat: 0,
      melihatTanpaMembeli: 0,
      klikPencarian: 0,
      suka: 0,
      pengunjungKeranjang: 0,
      pembeliDibuat: 0,
      penjualanDibuat: 0,
      pembeliSiapDikirim: 0,
      penjualanSiapDikirim: 0,
    };
    existingStore.dates.add(r.date);
    existingStore.pengunjungProduk += r.pengunjungProduk;
    existingStore.halamanDilihat += r.halamanDilihat;
    existingStore.melihatTanpaMembeli += r.melihatTanpaMembeli;
    existingStore.klikPencarian += r.klikPencarian;
    existingStore.suka += r.suka;
    existingStore.pengunjungKeranjang += r.pengunjungKeranjang;
    existingStore.pembeliDibuat += r.pembeliDibuat;
    existingStore.penjualanDibuat += r.penjualanDibuat;
    existingStore.pembeliSiapDikirim += r.pembeliSiapDikirim;
    existingStore.penjualanSiapDikirim += r.penjualanSiapDikirim;
    storeAgg.set(r.storeId, existingStore);

    const matchesScope =
      scope === 'semua' || scope === r.kanal || scope === r.storeId;
    if (!matchesScope) continue;

    rowCount++;
    const cur = byDate.get(r.date) || {
      pengunjungProduk: 0,
      halamanDilihat: 0,
      produkDikunjungiSum: 0,
      melihatTanpaMembeli: 0,
      klikPencarian: 0,
      suka: 0,
      pengunjungKeranjang: 0,
      produkKeranjang: 0,
      pembeliDibuat: 0,
      produkDibuat: 0,
      skuDipesanSum: 0,
      penjualanDibuat: 0,
      pembeliSiapDikirim: 0,
      produkSiapDikirim: 0,
      skuSiapDikirimSum: 0,
      penjualanSiapDikirim: 0,
      count: 0,
    };
    cur.pengunjungProduk += r.pengunjungProduk;
    cur.halamanDilihat += r.halamanDilihat;
    cur.produkDikunjungiSum += r.produkDikunjungi;
    cur.melihatTanpaMembeli += r.melihatTanpaMembeli;
    cur.klikPencarian += r.klikPencarian;
    cur.suka += r.suka;
    cur.pengunjungKeranjang += r.pengunjungKeranjang;
    cur.produkKeranjang += r.produkKeranjang;
    cur.pembeliDibuat += r.pembeliDibuat;
    cur.produkDibuat += r.produkDibuat;
    cur.skuDipesanSum += r.skuDipesan;
    cur.penjualanDibuat += r.penjualanDibuat;
    cur.pembeliSiapDikirim += r.pembeliSiapDikirim;
    cur.produkSiapDikirim += r.produkSiapDikirim;
    cur.skuSiapDikirimSum += r.skuSiapDikirim;
    cur.penjualanSiapDikirim += r.penjualanSiapDikirim;
    cur.count += 1;
    byDate.set(r.date, cur);
  }

  let pengunjungProduk = 0;
  let halamanDilihat = 0;
  let produkDikunjungiAcc = 0;
  let melihatTanpaMembeli = 0;
  let klikPencarian = 0;
  let suka = 0;
  let pengunjungKeranjang = 0;
  let produkKeranjang = 0;
  let pembeliDibuat = 0;
  let produkDibuat = 0;
  let skuDipesanAcc = 0;
  let penjualanDibuat = 0;
  let pembeliSiapDikirim = 0;
  let produkSiapDikirim = 0;
  let skuSiapDikirimAcc = 0;
  let penjualanSiapDikirim = 0;

  const dailySeries = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, d]) => {
      pengunjungProduk += d.pengunjungProduk;
      halamanDilihat += d.halamanDilihat;
      produkDikunjungiAcc += d.produkDikunjungiSum;
      melihatTanpaMembeli += d.melihatTanpaMembeli;
      klikPencarian += d.klikPencarian;
      suka += d.suka;
      pengunjungKeranjang += d.pengunjungKeranjang;
      produkKeranjang += d.produkKeranjang;
      pembeliDibuat += d.pembeliDibuat;
      produkDibuat += d.produkDibuat;
      skuDipesanAcc += d.skuDipesanSum;
      penjualanDibuat += d.penjualanDibuat;
      pembeliSiapDikirim += d.pembeliSiapDikirim;
      produkSiapDikirim += d.produkSiapDikirim;
      skuSiapDikirimAcc += d.skuSiapDikirimSum;
      penjualanSiapDikirim += d.penjualanSiapDikirim;

      return {
        date,
        day: Number(date.slice(8, 10)),
        label: date.slice(8, 10),
        pengunjungProduk: d.pengunjungProduk,
        halamanDilihat: d.halamanDilihat,
        avgProdukDikunjungi: safeDiv(d.produkDikunjungiSum, d.count),
        melihatTanpaMembeli: d.melihatTanpaMembeli,
        tingkatTanpaMembeli: safeDiv(d.melihatTanpaMembeli, d.pengunjungProduk),
        klikPencarian: d.klikPencarian,
        suka: d.suka,
        pengunjungKeranjang: d.pengunjungKeranjang,
        produkKeranjang: d.produkKeranjang,
        tingkatKeranjang: safeDiv(d.pengunjungKeranjang, d.pengunjungProduk),
        pembeliDibuat: d.pembeliDibuat,
        produkDibuat: d.produkDibuat,
        avgSkuDipesan: safeDiv(d.skuDipesanSum, d.count),
        penjualanDibuat: d.penjualanDibuat,
        konversiDibuat: safeDiv(d.pembeliDibuat, d.pengunjungProduk),
        pembeliSiapDikirim: d.pembeliSiapDikirim,
        produkSiapDikirim: d.produkSiapDikirim,
        avgSkuSiapDikirim: safeDiv(d.skuSiapDikirimSum, d.count),
        penjualanSiapDikirim: d.penjualanSiapDikirim,
        konversiSiapDikirim: safeDiv(d.pembeliSiapDikirim, d.pengunjungProduk),
        rasioSiapVsDibuat: safeDiv(d.pembeliSiapDikirim, d.pembeliDibuat),
      };
    });

  const activeDays = dailySeries.length
    ? dailySeries[dailySeries.length - 1].day
    : 0;

  const storeLeaderboard = Array.from(storeAgg.entries())
    .map(([storeId, s]) => ({
      storeId,
      storeName: s.storeName,
      kanal: s.kanal,
      status: s.status,
      daysCount: s.dates.size,
      pengunjungProduk: s.pengunjungProduk,
      halamanDilihat: s.halamanDilihat,
      pengunjungKeranjang: s.pengunjungKeranjang,
      tingkatKeranjang: safeDiv(s.pengunjungKeranjang, s.pengunjungProduk),
      tingkatTanpaMembeli: safeDiv(s.melihatTanpaMembeli, s.pengunjungProduk),
      klikPencarian: s.klikPencarian,
      suka: s.suka,
      pembeliDibuat: s.pembeliDibuat,
      penjualanDibuat: s.penjualanDibuat,
      konversiDibuat: safeDiv(s.pembeliDibuat, s.pengunjungProduk),
      pembeliSiapDikirim: s.pembeliSiapDikirim,
      penjualanSiapDikirim: s.penjualanSiapDikirim,
      konversiSiapDikirim: safeDiv(s.pembeliSiapDikirim, s.pengunjungProduk),
      rasioSiapVsDibuat: safeDiv(s.pembeliSiapDikirim, s.pembeliDibuat),
    }))
    .sort((a, b) => b.penjualanSiapDikirim - a.penjualanSiapDikirim || b.pengunjungProduk - a.pengunjungProduk);

  return {
    month,
    scope,
    daysInMonth: days,
    activeDays,
    rowCount,
    pengunjungProduk,
    halamanDilihat,
    avgProdukDikunjungi: safeDiv(produkDikunjungiAcc, rowCount),
    melihatTanpaMembeli,
    tingkatTanpaMembeli: safeDiv(melihatTanpaMembeli, pengunjungProduk),
    klikPencarian,
    suka,
    pengunjungKeranjang,
    produkKeranjang,
    tingkatKeranjang: safeDiv(pengunjungKeranjang, pengunjungProduk),
    viewsPerVisitor: safeDiv(halamanDilihat, pengunjungProduk),
    pembeliDibuat,
    produkDibuat,
    avgSkuDipesan: safeDiv(skuDipesanAcc, rowCount),
    penjualanDibuat,
    konversiDibuat: safeDiv(pembeliDibuat, pengunjungProduk),
    aovDibuat: safeDiv(penjualanDibuat, pembeliDibuat),
    pembeliSiapDikirim,
    produkSiapDikirim,
    avgSkuSiapDikirim: safeDiv(skuSiapDikirimAcc, rowCount),
    penjualanSiapDikirim,
    konversiSiapDikirim: safeDiv(pembeliSiapDikirim, pengunjungProduk),
    aovSiapDikirim: safeDiv(penjualanSiapDikirim, pembeliSiapDikirim),
    rasioSiapVsDibuat: safeDiv(pembeliSiapDikirim, pembeliDibuat),
    dailySeries,
    storeLeaderboard,
  };
}
