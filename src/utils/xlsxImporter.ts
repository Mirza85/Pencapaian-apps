import * as XLSX from 'xlsx';
import type {
  AkuisisiDailyRecord,
  CrmDailyRecord,
  DataAnomaly,
  EvaluasiRecord,
  MarketplaceDailyRecord,
  MpDaySide,
  StoreDailyRecord,
  VariantKey,
  ZymunoDataset,
} from '../types/zymuno';
import {
  mergeTinjauanRecords,
  parseTinjauanProdukSheetAoA,
} from './tinjauanImporter';

export const DEFAULT_SPREADSHEET_ID = '1RgK7loAiR0biQZGFBlj0cMomj65Mkkr-GEE1DNBHFpA';

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (match) return match[1];
  return trimmed || DEFAULT_SPREADSHEET_ID;
}

const MONTH_MAP: Record<string, number> = {
  januari: 1,
  februari: 2,
  maret: 3,
  april: 4,
  mei: 5,
  juni: 6,
  juli: 7,
  agustus: 8,
  september: 9,
  oktober: 10,
  november: 11,
  desember: 12,
};

const AD_KEYS = [
  'cpasManual',
  'cpasPlatform',
  'gmvMaxAuto',
  'gmvMaxRoas',
  'keyword',
  'live',
  'otomatis',
  'google',
  'video',
  'banner',
  'affiliate',
  'meta',
  'subsidi',
];

function cleanNum(v: unknown): number {
  if (v === null || v === undefined || typeof v === 'boolean') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string') {
    const s = v.trim();
    if (!s || ['#DIV/0!', '#VALUE!', '#N/A', '#REF!', '#NAME?', '-'].includes(s)) return 0;
    const n = Number(s.replace(/,/g, ''));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function excelSerialToIso(n: number): string {
  const utc = Date.UTC(1899, 11, 30) + Math.round(n) * 86400000;
  return new Date(utc).toISOString().slice(0, 10);
}

function parseIndoDate(v: unknown): string | null {
  if (typeof v === 'number' && v > 40000 && v < 60000) {
    return excelSerialToIso(v);
  }
  if (typeof v !== 'string') return null;
  const m = v.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (!m) return null;
  const day = Number(m[1]);
  const mon = MONTH_MAP[m[2].toLowerCase()];
  const yr = Number(m[3]);
  if (!mon) return null;
  return `${String(yr).padStart(4, '0')}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function sheetToAoA(wb: XLSX.WorkBook, name: string): unknown[][] {
  const ws = wb.Sheets[name];
  if (!ws) return [];
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }) as unknown[][];
}

function parseRtRows(aoa: unknown[][], isGross: boolean): Record<string, MpDaySide> {
  const result: Record<string, MpDaySide> = {};
  let currentMonth: number | null = null;
  let hasSplitCosts = true;

  for (let r = 0; r < aoa.length; r++) {
    const row = aoa[r] || [];
    const c0 = row[0];
    if (typeof c0 === 'string') {
      const low = c0.trim().toLowerCase();
      if (MONTH_MAP[low]) {
        currentMonth = MONTH_MAP[low];
        const nextRow = aoa[r + 1] || [];
        hasSplitCosts = nextRow[4] === 'Biaya Iklan';
        continue;
      }
      if (['tgl', 'total', 'grand total'].includes(low)) continue;
    }
    if (typeof c0 === 'number' && currentMonth) {
      const day = Math.round(c0);
      const dim = daysInMonth(2026, currentMonth);
      if (day < 1 || day > dim) continue;
      const dt = `2026-${String(currentMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (hasSplitCosts) {
        const blk = (off: number) => ({
          closing: cleanNum(row[off]),
          botol: cleanNum(row[off + 1]),
          omzet: cleanNum(row[off + 2]),
          iklan: cleanNum(row[off + 3]),
          platform: cleanNum(row[off + 4]),
          nonIklan: cleanNum(row[off + 5]),
          biaya: cleanNum(row[off + 6]),
          cac: cleanNum(row[off + 7]),
        });
        const entry: MpDaySide = { total: blk(1), shopee: blk(9), lazada: blk(17) };
        if (isGross) {
          entry.retur = {
            total: { paket: cleanNum(row[25]), botol: cleanNum(row[26]), pct: cleanNum(row[27]), value: cleanNum(row[28]) },
            shopee: { paket: cleanNum(row[29]), botol: cleanNum(row[30]), pct: cleanNum(row[31]), value: cleanNum(row[32]) },
            lazada: { paket: cleanNum(row[33]), botol: cleanNum(row[34]), pct: cleanNum(row[35]), value: cleanNum(row[36]) },
          };
        }
        result[dt] = entry;
      } else {
        const blk5 = (off: number) => ({
          closing: cleanNum(row[off]),
          botol: cleanNum(row[off + 1]),
          omzet: cleanNum(row[off + 2]),
          iklan: 0,
          platform: 0,
          nonIklan: 0,
          biaya: cleanNum(row[off + 3]),
          cac: cleanNum(row[off + 4]),
        });
        const entry: MpDaySide = { total: blk5(1), shopee: blk5(6), lazada: blk5(11) };
        if (isGross) {
          entry.retur = {
            total: { paket: cleanNum(row[16]), botol: cleanNum(row[17]), pct: cleanNum(row[18]), value: cleanNum(row[19]) },
            shopee: { paket: cleanNum(row[20]), botol: cleanNum(row[21]), pct: cleanNum(row[22]), value: cleanNum(row[23]) },
            lazada: { paket: cleanNum(row[24]), botol: cleanNum(row[25]), pct: cleanNum(row[26]), value: cleanNum(row[27]) },
          };
        }
        result[dt] = entry;
      }
    }
  }
  return result;
}

export function parseWorkbookArrayBuffer(
  buf: ArrayBuffer,
  sourceNote: string,
  fallbackDataset: ZymunoDataset,
  spreadsheetId?: string
): ZymunoDataset {
  const wb = XLSX.read(buf, { type: 'array' });

  const rtb = parseRtRows(sheetToAoA(wb, 'Real TIme Bersih All Kanal'), false);
  const rtm = parseRtRows(sheetToAoA(wb, 'Real Time Marketplace'), true);
  const allMpDates = Array.from(new Set([...Object.keys(rtb), ...Object.keys(rtm)])).sort();
  const marketplaceDaily: MarketplaceDailyRecord[] = allMpDates.length
    ? allMpDates.map((dt) => ({
        date: dt,
        month: dt.slice(0, 7),
        bersih: rtb[dt] || null,
        kotor: rtm[dt] || null,
      }))
    : fallbackDataset.marketplaceDaily;

  const akAoA = sheetToAoA(wb, 'Akuisisi');
  const crmAoA = sheetToAoA(wb, 'CRM');
  const akuisisiDaily: AkuisisiDailyRecord[] = [];
  const crmDaily: CrmDailyRecord[] = [];
  const seenAk = new Set<string>();
  let inAkBlock = false;

  const akVariants: [VariantKey, number][] = [['essential', 0], ['forMen', 18], ['forFemme', 36]];
  const crmVariants: [VariantKey, number][] = [['essential', 0], ['forMen', 7], ['forFemme', 14]];

  for (let r = 0; r < akAoA.length && r < 480; r++) {
    const row = akAoA[r] || [];
    const c0 = row[0];
    if (c0 === 'Hari, Tanggal') {
      inAkBlock = true;
      continue;
    }
    if (c0 === 'GRAND TOTAL' || c0 === 'TOTAL') {
      inAkBlock = false;
      continue;
    }
    if (!inAkBlock) continue;
    const dtPrimary = parseIndoDate(c0);
    if (!dtPrimary) continue;

    for (const [vname, off] of akVariants) {
      const dtV = parseIndoDate(row[off]) || dtPrimary;
      const key = `${dtV}|${vname}`;
      if (seenAk.has(key)) continue;
      seenAk.add(key);
      akuisisiDaily.push({
        date: dtV,
        month: dtV.slice(0, 7),
        variant: vname,
        biayaNonIklan: cleanNum(row[off + 1]),
        biayaIklan: cleanNum(row[off + 2]),
        totalBiaya: cleanNum(row[off + 3]),
        biayaPerKontak: cleanNum(row[off + 4]),
        roas: cleanNum(row[off + 5]),
        omsetKotor: cleanNum(row[off + 6]),
        cacPct: cleanNum(row[off + 7]),
        leadCs: cleanNum(row[off + 8]),
        closing: cleanNum(row[off + 9]),
        botol: cleanNum(row[off + 10]),
        closingRate: cleanNum(row[off + 11]),
        upSell: cleanNum(row[off + 12]),
        cacReturPct: cleanNum(row[off + 13]),
        paketRetur: cleanNum(row[off + 14]),
        botolRetur: cleanNum(row[off + 15]),
        returPct: cleanNum(row[off + 16]),
        omsetBersih: cleanNum(row[off + 17]),
      });
    }

    const crow = crmAoA[r] || [];
    for (const [vname, off] of crmVariants) {
      crmDaily.push({
        date: dtPrimary,
        month: dtPrimary.slice(0, 7),
        variant: vname,
        closing: cleanNum(crow[off]),
        botol: cleanNum(crow[off + 1]),
        omzet: cleanNum(crow[off + 2]),
        kontribusiPct: cleanNum(crow[off + 3]),
        omzetAcqCrm: cleanNum(crow[off + 4]),
        cacAcqCrmPct: cleanNum(crow[off + 5]),
        biayaMarketing: cleanNum(crow[off + 6]),
      });
    }
  }

  const storeCfg: { name: string; id: string; kanal: 'shopee' | 'lazada'; status: string }[] = [
    { name: 'Zymuno.id', id: 'zymuno-id', kanal: 'shopee', status: 'Mall' },
    { name: 'Zymuno Fit', id: 'zymuno-fit', kanal: 'shopee', status: 'Non Mall' },
    { name: 'Zymuno Nusantara', id: 'zymuno-nusantara', kanal: 'shopee', status: 'Non Mall' },
    { name: 'Zymuno Mall', id: 'zymuno-mall', kanal: 'lazada', status: 'Mall' },
    { name: 'Distributor Resmi Zymuno', id: 'distributor-resmi', kanal: 'lazada', status: 'Non Mall' },
  ];
  const storeDailyMap = new Map<string, StoreDailyRecord>();
  const anomalies: DataAnomaly[] = [];

  for (const sc of storeCfg) {
    const aoa = sheetToAoA(wb, sc.name);
    const seenAdMonths = new Set<number>();

    // 4A. Left block: Ads Biaya & Ads Omzet (cols 0..28, rows < 420)
    for (let r = 0; r < aoa.length && r < 420; r++) {
      const row = aoa[r] || [];
      const c0 = row[0];
      if (typeof c0 !== 'string') continue;
      const low = c0.trim().toLowerCase();
      if (!low.includes('biaya iklan') && low !== 'november') continue;
      let mNum: number | null = null;
      for (const [mname, num] of Object.entries(MONTH_MAP)) {
        if (low.includes(mname)) {
          mNum = num;
          break;
        }
      }
      if (!mNum || seenAdMonths.has(mNum)) continue;
      seenAdMonths.add(mNum);
      const dim = daysInMonth(2026, mNum);

      // Check date serial mismatch against block month header
      const firstC0 = aoa[r + 2]?.[0];
      if (typeof firstC0 === 'number' && firstC0 > 40000 && firstC0 < 60000) {
        const serialIso = excelSerialToIso(firstC0);
        const serialMonth = Number(serialIso.slice(5, 7));
        if (serialMonth !== mNum) {
          anomalies.push({
            id: `ad-serial-${sc.id}-${mNum}`,
            scope: 'marketplace',
            month: `2026-${String(mNum).padStart(2, '0')}`,
            severity: 'warning',
            source: sc.name,
            message: `${sc.name}: Tanggal serial pada blok iklan "${c0}" tertulis ${serialIso}, dibaca sesuai label bulan 2026-${String(mNum).padStart(2, '0')}.`,
          });
        }
      }

      for (let d = 1; d <= dim; d++) {
        const drow = aoa[r + 1 + d];
        if (!drow) continue;
        const dt = `2026-${String(mNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const adsBiaya: Record<string, number> = {};
        AD_KEYS.forEach((k, idx) => {
          adsBiaya[k] = cleanNum(drow[1 + idx]);
        });
        let biayaTotal = cleanNum(drow[14]);
        if (biayaTotal === 0) {
          biayaTotal = Object.values(adsBiaya).reduce((a, b) => a + b, 0);
        }
        const adsOmzet: Record<string, number> = {};
        AD_KEYS.slice(0, 12).forEach((k, idx) => {
          adsOmzet[k] = cleanNum(drow[17 + idx]);
        });
        const omzetIklanTotal = Object.values(adsOmzet).reduce((a, b) => a + b, 0);
        storeDailyMap.set(`${sc.id}|${dt}`, {
          date: dt,
          month: dt.slice(0, 7),
          storeId: sc.id,
          storeName: sc.name,
          kanal: sc.kanal,
          status: sc.status,
          adsBiaya,
          adsOmzet,
          biayaIklanTotal: biayaTotal,
          omzetIklanTotal,
          variants: null,
        });
      }
    }

    // 4B. Right block: Product Variants (cols 32..52) parsed independently!
    let prevVarM: number | null = null;
    const seenVarMonths = new Set<number>();
    for (let r = 0; r < aoa.length && r < 420; r++) {
      const row = aoa[r] || [];
      const c32 = row[32];
      const c33 = row[33];
      if (typeof c32 !== 'string' || c33 !== 'Zymuno Essential') continue;
      const mNum = MONTH_MAP[c32.trim().toLowerCase()];
      if (!mNum) continue;
      if (prevVarM !== null && prevVarM - mNum > 1) {
        for (let mm = mNum + 1; mm < prevVarM; mm++) {
          anomalies.push({
            id: `var-gap-${sc.id}-${mm}`,
            scope: 'varian',
            month: `2026-${String(mm).padStart(2, '0')}`,
            severity: 'warning',
            source: sc.name,
            message: `${sc.name}: Urutan blok varian melompat dari bulan ${prevVarM} ke bulan ${mNum} — data varian bulan 2026-${String(mm).padStart(2, '0')} tidak tersedia di sheet toko ini.`,
          });
        }
      }
      prevVarM = mNum;
      if (seenVarMonths.has(mNum)) continue;
      seenVarMonths.add(mNum);

      const hdr = aoa[r + 1] || [];
      if (hdr[33] !== 'Biaya' || hdr[34] !== 'Omzet') continue;
      const dim = daysInMonth(2026, mNum);
      for (let d = 1; d <= dim; d++) {
        const drow = aoa[r + 1 + d];
        if (!drow) continue;
        const dt = `2026-${String(mNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const vblk = (off: number) => ({
          biaya: cleanNum(drow[off]),
          omzet: cleanNum(drow[off + 1]),
          pesanan: cleanNum(drow[off + 2]),
          cac: cleanNum(drow[off + 3]),
        });
        const variantsObj = {
          essential: vblk(33),
          forMen: vblk(37),
          forFemme: vblk(41),
          total: vblk(45),
        };
        const mapKey = `${sc.id}|${dt}`;
        const existing = storeDailyMap.get(mapKey);
        if (existing) {
          existing.variants = variantsObj;
        } else {
          const emptyAds: Record<string, number> = {};
          AD_KEYS.forEach((k) => {
            emptyAds[k] = 0;
          });
          storeDailyMap.set(mapKey, {
            date: dt,
            month: dt.slice(0, 7),
            storeId: sc.id,
            storeName: sc.name,
            kanal: sc.kanal,
            status: sc.status,
            adsBiaya: emptyAds,
            adsOmzet: {},
            biayaIklanTotal: 0,
            omzetIklanTotal: 0,
            variants: variantsObj,
          });
        }
      }
    }
  }

  const storeDaily: StoreDailyRecord[] = Array.from(storeDailyMap.values()).sort(
    (a, b) => a.date.localeCompare(b.date) || a.storeId.localeCompare(b.storeId)
  );

  // Parse Estimasi header (live today() date, day of month, elapsed days)
  let currentMonth = fallbackDataset.metadata.currentMonth;
  let todayDayDec = fallbackDataset.metadata.todayDayDec;
  let elapsedDaysDec = fallbackDataset.metadata.elapsedDaysDec;
  const estAoA = sheetToAoA(wb, 'Estimasi');
  if (estAoA[0]) {
    const todayVal = estAoA[0][6];
    if (typeof todayVal === 'number' && todayVal > 40000) {
      const iso = excelSerialToIso(todayVal);
      currentMonth = iso.slice(0, 7);
    }
    if (typeof estAoA[0][7] === 'number' && estAoA[0][7] > 0) {
      todayDayDec = Math.round(estAoA[0][7]);
    }
    if (typeof estAoA[0][8] === 'number' && estAoA[0][8] > 0) {
      elapsedDaysDec = Math.round(estAoA[0][8]);
    }
  }

  // Parse Evaluasi sheet rows
  const evAoA = sheetToAoA(wb, 'Evaluasi');
  const sheetEvaluasi: EvaluasiRecord[] = [];
  for (let r = 1; r < evAoA.length; r++) {
    const row = evAoA[r] || [];
    if (!row[0]) continue;
    let snap = row[13] ?? null;
    if (typeof snap === 'string' && snap.trim().startsWith('{')) {
      try {
        snap = JSON.parse(snap);
      } catch {
        // keep string
      }
    }
    sheetEvaluasi.push({
      id: String(row[0] ?? ''),
      createdAt: String(row[1] ?? ''),
      updatedAt: String(row[2] ?? ''),
      version: String(row[3] ?? '1'),
      judul: String(row[4] ?? ''),
      tanggalEvaluasi: String(row[5] ?? ''),
      evaluasi: String(row[6] ?? ''),
      hasil: String(row[7] ?? ''),
      tindakLanjut: String(row[8] ?? ''),
      oleh: String(row[9] ?? ''),
      pic: String(row[10] ?? ''),
      deadline: String(row[11] ?? ''),
      status: String(row[12] ?? 'Open'),
      snapshot: snap as EvaluasiRecord['snapshot'],
    });
  }

  // Parse Database entitas users
  const dbAoA = sheetToAoA(wb, 'Database entitas');
  const parsedUsers = [...fallbackDataset.users];
  if (dbAoA.length > 2) {
    const found: { name: string; jobdesk: string }[] = [];
    for (let r = 2; r < dbAoA.length; r++) {
      const row = dbAoA[r] || [];
      if (row[4]) {
        found.push({
          name: String(row[4]).trim(),
          jobdesk: String(row[5] ?? '').trim(),
        });
      }
    }
    if (found.length > 0) {
      parsedUsers.splice(0, parsedUsers.length, ...found);
    }
  }

  // Parse optional "Tinjauan Produk" tab if present in spreadsheet
  const tpAoA = sheetToAoA(wb, 'Tinjauan Produk');
  const sheetTinjauan = tpAoA.length
    ? parseTinjauanProdukSheetAoA(tpAoA, fallbackDataset.stores)
    : [];
  const mergedTinjauan = mergeTinjauanRecords(
    fallbackDataset.tinjauanProdukDaily || [],
    sheetTinjauan
  );

  return {
    ...fallbackDataset,
    metadata: {
      ...fallbackDataset.metadata,
      currentMonth,
      todayDayDec,
      elapsedDaysDec,
      sourceNote,
      spreadsheetId: spreadsheetId ?? fallbackDataset.metadata.spreadsheetId,
      syncedAt: new Date().toISOString(),
    },
    users: parsedUsers,
    marketplaceDaily,
    akuisisiDaily: akuisisiDaily.length ? akuisisiDaily : fallbackDataset.akuisisiDaily,
    crmDaily: crmDaily.length ? crmDaily : fallbackDataset.crmDaily,
    storeDaily: storeDaily.length ? storeDaily : fallbackDataset.storeDaily,
    tinjauanProdukDaily: mergedTinjauan,
    evaluasiInitial: sheetEvaluasi.length ? sheetEvaluasi : fallbackDataset.evaluasiInitial,
    anomalies: anomalies.length ? anomalies : fallbackDataset.anomalies,
  };
}

export async function parseZymunoWorkbook(
  file: File,
  fallbackDataset: ZymunoDataset
): Promise<ZymunoDataset> {
  const buf = await file.arrayBuffer();
  return parseWorkbookArrayBuffer(buf, file.name, fallbackDataset);
}

export async function syncFromGoogleSpreadsheet(
  sheetIdOrUrl: string,
  fallbackDataset: ZymunoDataset
): Promise<ZymunoDataset> {
  const sheetId = extractSpreadsheetId(sheetIdOrUrl);
  const exportUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
    sheetId
  )}/export?format=xlsx`;
  const resp = await fetch(exportUrl, { cache: 'no-store' });
  if (!resp.ok) {
    throw new Error(
      `HTTP ${resp.status} saat mengambil Google Sheet (${sheetId}). Pastikan akses sheet minimal "Anyone with the link can view".`
    );
  }
  const buf = await resp.arrayBuffer();
  return parseWorkbookArrayBuffer(
    buf,
    `Data Zymuno Apps V2 (Google Sheets Live)`,
    fallbackDataset,
    sheetId
  );
}

export function exportEvaluasiToCsv(records: EvaluasiRecord[]) {
  const header = [
    'ID',
    'Dibuat',
    'Diperbarui',
    'Versi',
    'Judul',
    'Tanggal Evaluasi',
    'Evaluasi',
    'Hasil',
    'Tindak Lanjut',
    'Oleh',
    'PIC',
    'Deadline',
    'Status',
    'Snapshot JSON',
  ];
  const esc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    header.map(esc).join(','),
    ...records.map((r) =>
      [
        r.id,
        r.createdAt,
        r.updatedAt,
        r.version,
        r.judul,
        r.tanggalEvaluasi,
        r.evaluasi,
        r.hasil,
        r.tindakLanjut,
        r.oleh,
        r.pic,
        r.deadline,
        r.status,
        typeof r.snapshot === 'string' ? r.snapshot : JSON.stringify(r.snapshot ?? {}),
      ]
        .map(esc)
        .join(',')
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `zymuno-evaluasi-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
