export type VariantKey = 'essential' | 'forMen' | 'forFemme';
export type KanalKey = 'shopee' | 'lazada';
export type DataBasis = 'bersih' | 'kotor';
export type PageKey =
  | 'overview'
  | 'marketplace'
  | 'varian'
  | 'akuisisi'
  | 'crm'
  | 'estimasi'
  | 'evaluasi';

export interface StoreMeta {
  id: string;
  name: string;
  kanal: KanalKey;
  status: string; // 'Mall' | 'Non Mall'
}

export interface UserMeta {
  name: string;
  jobdesk: string;
}

export interface MpChannelMetrics {
  closing: number;
  botol: number;
  omzet: number;
  iklan: number;
  platform: number;
  nonIklan: number;
  biaya: number;
  cac: number;
}

export interface MpReturMetrics {
  paket: number;
  botol: number;
  pct: number;
  value: number;
}

export interface MpDaySide {
  total: MpChannelMetrics;
  shopee: MpChannelMetrics;
  lazada: MpChannelMetrics;
  retur?: {
    total: MpReturMetrics;
    shopee: MpReturMetrics;
    lazada: MpReturMetrics;
  };
}

export interface MarketplaceDailyRecord {
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  bersih: MpDaySide | null;
  kotor: MpDaySide | null;
}

export interface AkuisisiDailyRecord {
  date: string;
  month: string;
  variant: VariantKey;
  biayaNonIklan: number;
  biayaIklan: number;
  totalBiaya: number;
  biayaPerKontak: number;
  roas: number;
  omsetKotor: number;
  cacPct: number;
  leadCs: number;
  closing: number;
  botol: number;
  closingRate: number;
  upSell: number;
  cacReturPct: number;
  paketRetur: number;
  botolRetur: number;
  returPct: number;
  omsetBersih: number;
}

export interface CrmDailyRecord {
  date: string;
  month: string;
  variant: VariantKey;
  closing: number;
  botol: number;
  omzet: number;
  kontribusiPct: number;
  omzetAcqCrm: number;
  cacAcqCrmPct: number;
  biayaMarketing: number;
}

export interface StoreVariantMetric {
  biaya: number;
  omzet: number;
  pesanan: number;
  cac: number;
}

export interface StoreDailyRecord {
  date: string;
  month: string;
  storeId: string;
  storeName: string;
  kanal: KanalKey;
  status: string;
  adsBiaya: Record<string, number>;
  adsOmzet: Record<string, number>;
  biayaIklanTotal: number;
  omzetIklanTotal: number;
  variants: {
    essential: StoreVariantMetric;
    forMen: StoreVariantMetric;
    forFemme: StoreVariantMetric;
    total: StoreVariantMetric;
  } | null;
}

export interface EvaluasiPeriodSnapshot {
  start: string;
  end: string;
  days: number;
  available: number;
  complete: boolean;
  provisional: string[];
  missing: string[];
  warnings: string[];
  metrics: {
    biaya: number;
    iklan: number;
    platform: number;
    nonIklan: number;
    omzet: number;
    gross: number;
    retur: number;
    returPct: number;
    cac: number;
    paket: number;
    botol: number;
    avgBiaya: number;
    avgOmzet: number;
  };
}

export interface EvaluasiSnapshotJSON {
  schema: number;
  mode: string;
  basis: DataBasis;
  channel: string;
  computedAt: string;
  sourceGeneratedAt?: string;
  periods: [EvaluasiPeriodSnapshot, EvaluasiPeriodSnapshot];
}

export interface EvaluasiRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  version: string;
  judul: string;
  tanggalEvaluasi: string;
  evaluasi: string;
  hasil: string;
  tindakLanjut: string;
  oleh: string;
  pic: string;
  deadline: string;
  status: 'Open' | 'Progress' | 'Selesai' | string;
  snapshot: EvaluasiSnapshotJSON | string | null;
}

export interface DataAnomaly {
  id: string;
  scope: 'overview' | 'marketplace' | 'varian' | 'akuisisi' | 'crm' | string;
  month: string;
  severity: 'warning' | 'info' | 'critical';
  source: string;
  message: string;
}

export interface ZymunoDataset {
  metadata: {
    generatedAt: string;
    currentMonth: string;
    elapsedDaysDec: number;
    todayDayDec: number;
    daysInDec: number;
    sourceNote: string;
    spreadsheetId?: string;
    syncedAt?: string;
  };
  stores: StoreMeta[];
  users: UserMeta[];
  marketplaceDaily: MarketplaceDailyRecord[];
  akuisisiDaily: AkuisisiDailyRecord[];
  crmDaily: CrmDailyRecord[];
  storeDaily: StoreDailyRecord[];
  evaluasiInitial: EvaluasiRecord[];
  anomalies?: DataAnomaly[];
}
