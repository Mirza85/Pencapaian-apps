export const MONTH_NAMES_ID: Record<string, string> = {
  '01': 'Januari',
  '02': 'Februari',
  '03': 'Maret',
  '04': 'April',
  '05': 'Mei',
  '06': 'Juni',
  '07': 'Juli',
  '08': 'Agustus',
  '09': 'September',
  '10': 'Oktober',
  '11': 'November',
  '12': 'Desember',
};

export const MONTH_SHORT_ID: Record<string, string> = {
  '01': 'Jan',
  '02': 'Feb',
  '03': 'Mar',
  '04': 'Apr',
  '05': 'Mei',
  '06': 'Jun',
  '07': 'Jul',
  '08': 'Agu',
  '09': 'Sep',
  '10': 'Okt',
  '11': 'Nov',
  '12': 'Des',
};

export const ALL_MONTHS_2026 = [
  '2026-01',
  '2026-02',
  '2026-03',
  '2026-04',
  '2026-05',
  '2026-06',
  '2026-07',
  '2026-08',
  '2026-09',
  '2026-10',
  '2026-11',
  '2026-12',
];

export function formatMonthLabel(monthKey: string, short = false): string {
  const [y, m] = monthKey.split('-');
  if (!m) return monthKey;
  const map = short ? MONTH_SHORT_ID : MONTH_NAMES_ID;
  return `${map[m] || m} ${y}`;
}

export function getPrevMonth(monthKey: string): string | null {
  const idx = ALL_MONTHS_2026.indexOf(monthKey);
  if (idx > 0) return ALL_MONTHS_2026[idx - 1];
  return null;
}

export function getDaysInMonth(monthKey: string): number {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr) || 2026;
  const m = Number(mStr) || 12;
  return new Date(y, m, 0).getDate();
}

export function formatIDR(value: number, showDecimal = false): string {
  if (!Number.isFinite(value)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: showDecimal ? 0 : 0,
    maximumFractionDigits: showDecimal ? 2 : 0,
  }).format(Math.round(value));
}

export function formatCompactIDR(value: number): string {
  if (!Number.isFinite(value)) return 'Rp 0';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toLocaleString('id-ID', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toLocaleString('id-ID', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })} Jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${(abs / 1_000).toLocaleString('id-ID', {
      maximumFractionDigits: 0,
    })} Rb`;
  }
  return formatIDR(value);
}

export function formatNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '0';
  return value.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPct(ratio: number, decimals = 2): string {
  if (!Number.isFinite(ratio)) return '0%';
  return `${(ratio * 100).toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function calcDelta(current: number, previous: number): {
  diff: number;
  pct: number | null;
} {
  const diff = current - previous;
  if (!Number.isFinite(previous) || previous === 0) {
    return { diff, pct: null };
  }
  return { diff, pct: diff / Math.abs(previous) };
}

export function safeDiv(num: number, den: number): number {
  if (!den || !Number.isFinite(num) || !Number.isFinite(den)) return 0;
  return num / den;
}

export const AD_CHANNEL_LABELS: Record<string, string> = {
  gmvMaxRoas: 'GMV Max ROAS',
  gmvMaxAuto: 'GMV Max Auto',
  otomatis: 'Iklan Otomatis',
  keyword: 'Iklan Keyword',
  affiliate: 'Iklan Affiliate',
  cpasPlatform: 'CPAS Platform',
  cpasManual: 'CPAS Manual',
  meta: 'Iklan Meta',
  live: 'Iklan Live',
  video: 'Iklan Video',
  banner: 'Iklan Banner',
  google: 'Iklan Google',
  subsidi: 'Subsidi',
};

export const VARIANT_LABELS: Record<string, string> = {
  essential: 'Zymuno Essential',
  forMen: 'Zymuno For Men',
  forFemme: 'Zymuno For Femme',
};
