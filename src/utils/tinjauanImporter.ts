import * as XLSX from 'xlsx';
import type { KanalKey, StoreMeta, TinjauanProdukRecord } from '../types/zymuno';

export const TINJAUAN_SHEET_HEADERS = [
  'ID',
  'Toko',
  'Kanal',
  'Bulan',
  'Tanggal',
  'Pengunjung Produk (Kunjungan)',
  'Halaman Produk Dilihat',
  'Produk Dikunjungi',
  'Pengunjung Melihat Tanpa Membeli',
  'Tingkat Pengunjung Melihat Tanpa Membeli',
  'Klik Pencarian',
  'Suka',
  'Pengunjung Produk (Menambahkan Produk ke Keranjang)',
  'Dimasukkan ke Keranjang (Produk)',
  'Tingkat Konversi Produk Dimasukkan ke Keranjang',
  'Total Pembeli (Pesanan Dibuat)',
  'Produk (Pesanan Dibuat)',
  'Produk Dipesan',
  'Total Penjualan (Pesanan Dibuat) (IDR)',
  'Tingkat Konversi (Pesanan yang Dibuat)',
  'Total Pembeli (Pesanan Siap Dikirim)',
  'Produk (Pesanan Siap Dikirim)',
  'Produk Siap Dikirim',
  'Penjualan (Pesanan Siap Dikirim) (IDR)',
  'Tingkat Konversi (Pesanan Siap Dikirim)',
  'Tingkat Konversi (Pesanan Siap Dikirim dibagi Pesanan Dibuat)',
  'Nama File',
  'Link Drive',
  'Diunggah Pada',
] as const;

function normHeader(v: unknown): string {
  return String(v ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses Indonesian / international numeric strings such as:
 * - "298.155.500" -> 298155500
 * - "3857" -> 3857
 * - "25,15%" -> 0.2515 (when expectPct=true) or 25.15
 */
export function parseFlexNumber(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v !== 'string') return 0;
  let s = v.trim();
  if (!s || ['#DIV/0!', '#VALUE!', '#N/A', '#REF!', '#NAME?', '-', '—'].includes(s)) {
    return 0;
  }
  s = s.replace(/rp/gi, '').replace(/%/g, '').replace(/\s+/g, '');
  // Indonesian format with thousand dots and optional decimal comma (e.g. 298.155.500 or 25,15)
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d+,\d+$/.test(s)) {
    s = s.replace(',', '.');
  } else {
    s = s.replace(/,/g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

export function parseFlexPctRatio(v: unknown): number {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return 0;
    return v > 1.5 ? v / 100 : v;
  }
  if (typeof v === 'string') {
    const hasPct = v.includes('%');
    const n = parseFlexNumber(v);
    if (hasPct || n > 1.5) return n / 100;
    return n;
  }
  return 0;
}

export function parseFlexDateIso(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof v === 'number' && v > 35000 && v < 70000) {
    const utc = Date.UTC(1899, 11, 30) + Math.round(v) * 86400000;
    return new Date(utc).toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  // YYYY-MM-DD
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }
  // DD-MM-YYYY or DD/MM/YYYY (Shopee Tinjauan Produk export: 01-01-2026)
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    // Assume DD-MM-YYYY unless middle part > 12
    const day = b > 12 ? b : a;
    const mon = b > 12 ? a : b;
    if (mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
      return `${m[3]}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return null;
}

const COLUMN_MATCHERS: [keyof TinjauanProdukRecord, RegExp][] = [
  ['pengunjungProduk', /^pengunjung produk \(kunjungan\)/],
  ['halamanDilihat', /^halaman produk dilihat/],
  ['produkDikunjungi', /^produk dikunjungi$/],
  ['melihatTanpaMembeli', /^pengunjung melihat tanpa membeli/],
  ['tingkatTanpaMembeli', /^tingkat pengunjung melihat tanpa membeli/],
  ['klikPencarian', /^klik pencarian/],
  ['suka', /^suka$/],
  ['pengunjungKeranjang', /^pengunjung produk \(menambahkan/],
  ['produkKeranjang', /^dimasukkan ke keranjang/],
  ['tingkatKeranjang', /^tingkat konversi produk dimasukkan ke keranjang/],
  ['pembeliDibuat', /^total pembeli \(pesanan dibuat\)/],
  ['produkDibuat', /^produk \(pesanan dibuat\)/],
  ['skuDipesan', /^produk dipesan$/],
  ['penjualanDibuat', /^total penjualan \(pesanan dibuat\)/],
  ['konversiDibuat', /^tingkat konversi \(pesanan yang dibuat\)/],
  ['pembeliSiapDikirim', /^total pembeli \(pesanan siap dikirim\)/],
  ['produkSiapDikirim', /^produk \(pesanan siap dikirim\)/],
  ['skuSiapDikirim', /^produk siap dikirim$/],
  ['penjualanSiapDikirim', /^penjualan \(pesanan siap dikirim\)/],
  ['konversiSiapDikirim', /^tingkat konversi \(pesanan siap dikirim\)$/],
  ['rasioSiapVsDibuat', /^tingkat konversi \(pesanan siap dikirim dibagi pesanan dibuat\)/],
];

const POSITIONAL_KEYS: (keyof TinjauanProdukRecord)[] = [
  'pengunjungProduk',
  'halamanDilihat',
  'produkDikunjungi',
  'melihatTanpaMembeli',
  'tingkatTanpaMembeli',
  'klikPencarian',
  'suka',
  'pengunjungKeranjang',
  'produkKeranjang',
  'tingkatKeranjang',
  'pembeliDibuat',
  'produkDibuat',
  'skuDipesan',
  'penjualanDibuat',
  'konversiDibuat',
  'pembeliSiapDikirim',
  'produkSiapDikirim',
  'skuSiapDikirim',
  'penjualanSiapDikirim',
  'konversiSiapDikirim',
  'rasioSiapVsDibuat',
];

const PCT_FIELDS = new Set<keyof TinjauanProdukRecord>([
  'tingkatTanpaMembeli',
  'tingkatKeranjang',
  'konversiDibuat',
  'konversiSiapDikirim',
  'rasioSiapVsDibuat',
]);

export async function fileToBase64(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Parses an uploaded Shopee/Seller Centre Tinjauan Produk (.xlsx / .xls / .csv) file
 * into daily records tagged with the selected store metadata.
 */
export async function parseTinjauanProdukUploadFile(
  file: File,
  store: StoreMeta
): Promise<{
  records: TinjauanProdukRecord[];
  sheetName: string;
  detectedMonths: string[];
}> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: false });
  const preferredSheet =
    wb.SheetNames.find((n) => normHeader(n) === 'overview') || wb.SheetNames[0];
  if (!preferredSheet) {
    throw new Error('Workbook kosong / tidak memiliki sheet.');
  }

  const ws = wb.Sheets[preferredSheet];
  const aoa = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    raw: true,
    defval: null,
  }) as unknown[][];

  // Find header row (looks for "Tanggal" + "Pengunjung Produk")
  let headerIdx = -1;
  let dateCol = 0;
  for (let r = 0; r < Math.min(25, aoa.length); r++) {
    const row = aoa[r] || [];
    const idx = row.findIndex((c) => {
      const h = normHeader(c);
      return h === 'tanggal' || h === 'date';
    });
    if (
      idx >= 0 &&
      row.some((c) => normHeader(c).includes('pengunjung produk'))
    ) {
      headerIdx = r;
      dateCol = idx;
      break;
    }
  }

  if (headerIdx < 0) {
    throw new Error(
      `Header "Tanggal" & "Pengunjung Produk" tidak ditemukan pada sheet "${preferredSheet}". Pastikan file berasal dari ekspor Tinjauan Produk Seller Centre.`
    );
  }

  const headerRow = aoa[headerIdx] || [];
  const colMap: Partial<Record<keyof TinjauanProdukRecord, number>> = {};

  for (let c = 0; c < headerRow.length; c++) {
    const h = normHeader(headerRow[c]);
    if (!h) continue;
    for (const [key, rx] of COLUMN_MATCHERS) {
      if (rx.test(h) && colMap[key] === undefined) {
        colMap[key] = c;
        break;
      }
    }
  }

  // Fallback to positional columns B..V if header naming varies slightly
  if (Object.keys(colMap).length < 10 && headerRow.length >= 22) {
    POSITIONAL_KEYS.forEach((k, idx) => {
      if (colMap[k] === undefined) colMap[k] = dateCol + 1 + idx;
    });
  }

  const uploadedAt = new Date().toISOString();
  const records: TinjauanProdukRecord[] = [];
  const monthSet = new Set<string>();

  for (let r = headerIdx + 1; r < aoa.length; r++) {
    const row = aoa[r] || [];
    const iso = parseFlexDateIso(row[dateCol]);
    if (!iso) continue;
    const month = iso.slice(0, 7);
    monthSet.add(month);

    const rec: TinjauanProdukRecord = {
      id: `${store.id}|${iso}`,
      date: iso,
      month,
      storeId: store.id,
      storeName: store.name,
      kanal: store.kanal,
      pengunjungProduk: 0,
      halamanDilihat: 0,
      produkDikunjungi: 0,
      melihatTanpaMembeli: 0,
      tingkatTanpaMembeli: 0,
      klikPencarian: 0,
      suka: 0,
      pengunjungKeranjang: 0,
      produkKeranjang: 0,
      tingkatKeranjang: 0,
      pembeliDibuat: 0,
      produkDibuat: 0,
      skuDipesan: 0,
      penjualanDibuat: 0,
      konversiDibuat: 0,
      pembeliSiapDikirim: 0,
      produkSiapDikirim: 0,
      skuSiapDikirim: 0,
      penjualanSiapDikirim: 0,
      konversiSiapDikirim: 0,
      rasioSiapVsDibuat: 0,
      fileName: file.name,
      uploadedAt,
    };

    for (const key of POSITIONAL_KEYS) {
      const col = colMap[key];
      if (col === undefined) continue;
      const val = row[col];
      (rec as unknown as Record<string, number>)[key] = PCT_FIELDS.has(key)
        ? parseFlexPctRatio(val)
        : parseFlexNumber(val);
    }

    records.push(rec);
  }

  if (!records.length) {
    throw new Error(
      `Tidak ada baris tanggal yang valid di sheet "${preferredSheet}".`
    );
  }

  records.sort((a, b) => a.date.localeCompare(b.date));
  return {
    records,
    sheetName: preferredSheet,
    detectedMonths: Array.from(monthSet).sort(),
  };
}

/**
 * Parses consolidated "Tinjauan Produk" tab from the main Google Spreadsheet workbook.
 */
export function parseTinjauanProdukSheetAoA(
  aoa: unknown[][],
  stores: StoreMeta[]
): TinjauanProdukRecord[] {
  if (aoa.length < 2) return [];
  const head = (aoa[0] || []).map(normHeader);
  const idxOf = (name: string) => head.indexOf(normHeader(name));
  const cToko = idxOf('Toko');
  const cKanal = idxOf('Kanal');
  const cTgl = idxOf('Tanggal');
  if (cToko < 0 || cTgl < 0) return [];

  const colMap: Partial<Record<keyof TinjauanProdukRecord, number>> = {};
  for (let c = 0; c < head.length; c++) {
    const h = head[c];
    for (const [key, rx] of COLUMN_MATCHERS) {
      if (rx.test(h) && colMap[key] === undefined) {
        colMap[key] = c;
        break;
      }
    }
  }

  const cFile = idxOf('Nama File');
  const cDrive = idxOf('Link Drive');
  const cUp = idxOf('Diunggah Pada');

  const byId = new Map<string, TinjauanProdukRecord>();
  for (let r = 1; r < aoa.length; r++) {
    const row = aoa[r] || [];
    const rawStore = String(row[cToko] ?? '').trim();
    const iso = parseFlexDateIso(row[cTgl]);
    if (!rawStore || !iso) continue;

    const normStore = rawStore.toLowerCase().replace(/[^a-z0-9]/g, '');
    const matchedStore = stores.find(
      (s) =>
        s.id.toLowerCase() === normStore ||
        s.name.toLowerCase().replace(/[^a-z0-9]/g, '') === normStore
    );
    const storeId = matchedStore?.id || normStore || rawStore;
    const storeName = matchedStore?.name || rawStore;
    const rawKanal = String(cKanal >= 0 ? row[cKanal] ?? '' : '')
      .trim()
      .toLowerCase();
    const kanal: KanalKey =
      rawKanal === 'lazada'
        ? 'lazada'
        : rawKanal === 'shopee'
        ? 'shopee'
        : matchedStore?.kanal || 'shopee';

    const rec: TinjauanProdukRecord = {
      id: `${storeId}|${iso}`,
      date: iso,
      month: iso.slice(0, 7),
      storeId,
      storeName,
      kanal,
      pengunjungProduk: 0,
      halamanDilihat: 0,
      produkDikunjungi: 0,
      melihatTanpaMembeli: 0,
      tingkatTanpaMembeli: 0,
      klikPencarian: 0,
      suka: 0,
      pengunjungKeranjang: 0,
      produkKeranjang: 0,
      tingkatKeranjang: 0,
      pembeliDibuat: 0,
      produkDibuat: 0,
      skuDipesan: 0,
      penjualanDibuat: 0,
      konversiDibuat: 0,
      pembeliSiapDikirim: 0,
      produkSiapDikirim: 0,
      skuSiapDikirim: 0,
      penjualanSiapDikirim: 0,
      konversiSiapDikirim: 0,
      rasioSiapVsDibuat: 0,
      fileName: cFile >= 0 ? String(row[cFile] ?? '').trim() || undefined : undefined,
      driveFileUrl:
        cDrive >= 0 ? String(row[cDrive] ?? '').trim() || undefined : undefined,
      uploadedAt: cUp >= 0 ? String(row[cUp] ?? '').trim() || undefined : undefined,
    };

    for (const key of POSITIONAL_KEYS) {
      const col = colMap[key];
      if (col === undefined) continue;
      const val = row[col];
      (rec as unknown as Record<string, number>)[key] = PCT_FIELDS.has(key)
        ? parseFlexPctRatio(val)
        : parseFlexNumber(val);
    }

    byId.set(rec.id, rec);
  }

  return Array.from(byId.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function mergeTinjauanRecords(
  existing: TinjauanProdukRecord[],
  incoming: TinjauanProdukRecord[]
): TinjauanProdukRecord[] {
  const map = new Map<string, TinjauanProdukRecord>();
  for (const r of existing) map.set(r.id, r);
  for (const r of incoming) map.set(r.id, r);
  return Array.from(map.values()).sort(
    (a, b) => a.date.localeCompare(b.date) || a.storeName.localeCompare(b.storeName)
  );
}
