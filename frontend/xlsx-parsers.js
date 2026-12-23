(function(){
function runModule(fn){var exports={},module={exports:exports};var req=function(id){if(id==='xlsx')return window.XLSX;if(id.indexOf('tinjauanImporter')>=0)return tpExports;return {};};fn(exports,req,module);return module.exports;}
var tpExports=runModule(function(exports,require,module){
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.TINJAUAN_SHEET_HEADERS = void 0;
exports.parseFlexNumber = parseFlexNumber;
exports.parseFlexPctRatio = parseFlexPctRatio;
exports.parseFlexDateIso = parseFlexDateIso;
exports.fileToBase64 = fileToBase64;
exports.parseTinjauanProdukUploadFile = parseTinjauanProdukUploadFile;
exports.parseTinjauanProdukSheetAoA = parseTinjauanProdukSheetAoA;
exports.mergeTinjauanRecords = mergeTinjauanRecords;
const XLSX = __importStar(require("xlsx"));
exports.TINJAUAN_SHEET_HEADERS = [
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
];
function normHeader(v) {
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
function parseFlexNumber(v) {
    if (typeof v === 'number')
        return Number.isFinite(v) ? v : 0;
    if (typeof v !== 'string')
        return 0;
    let s = v.trim();
    if (!s || ['#DIV/0!', '#VALUE!', '#N/A', '#REF!', '#NAME?', '-', '—'].includes(s)) {
        return 0;
    }
    s = s.replace(/rp/gi, '').replace(/%/g, '').replace(/\s+/g, '');
    // Indonesian format with thousand dots and optional decimal comma (e.g. 298.155.500 or 25,15)
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
        s = s.replace(/\./g, '').replace(',', '.');
    }
    else if (/^-?\d+,\d+$/.test(s)) {
        s = s.replace(',', '.');
    }
    else {
        s = s.replace(/,/g, '');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
}
function parseFlexPctRatio(v) {
    if (typeof v === 'number') {
        if (!Number.isFinite(v))
            return 0;
        return v > 1.5 ? v / 100 : v;
    }
    if (typeof v === 'string') {
        const hasPct = v.includes('%');
        const n = parseFlexNumber(v);
        if (hasPct || n > 1.5)
            return n / 100;
        return n;
    }
    return 0;
}
function parseFlexDateIso(v) {
    if (v === null || v === undefined || v === '')
        return null;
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
const COLUMN_MATCHERS = [
    ['pengunjungProduk', /^pengunjung produk(?: \(kunjungan\))?$/],
    ['halamanDilihat', /^halaman (?:produk )?dilihat/],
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
const POSITIONAL_KEYS = [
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
const PCT_FIELDS = new Set([
    'tingkatTanpaMembeli',
    'tingkatKeranjang',
    'konversiDibuat',
    'konversiSiapDikirim',
    'rasioSiapVsDibuat',
]);
async function fileToBase64(file) {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
}
function overviewDate(value) {
    const raw = String(value ?? '').trim().replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3').replace(/\//g, '-');
    const iso = parseFlexDateIso(typeof value === 'number' && value < 70000 ? Math.floor(value) : raw);
    if (!iso) return null;
    const d = new Date(iso + 'T00:00:00Z');
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

function overviewRows(aoa, headerIdx, dateCol, visitorCol, fileName, manual) {
    const header = aoa[headerIdx].map(normHeader);
    const timeCol = header.findIndex(h => /^(jam|waktu|hour|time)(\b|$)/.test(h));
    const labelCol = timeCol >= 0 ? timeCol : dateCol;
    const rows = aoa.slice(headerIdx + 1).filter(row => /\d/.test(String(row[visitorCol] ?? '')));
    const total = rows.filter(row => row.some(c => /^(total|total keseluruhan|semua|keseluruhan|ringkasan|summary|grand total)$/i.test(String(c).trim())));
    const detail = rows.filter(row => !total.includes(row));
    const dated = detail.map(row => ({row, iso: overviewDate(row[dateCol])})).filter(x => x.iso);
    const days = new Set(dated.map(x => x.iso));
    const hourly = detail.length > 0 && detail.every(row => {
        const v = row[labelCol];
        return (typeof v === 'number' && ((v >= 0 && v < 1) || (timeCol >= 0 && v >= 0 && v < 24) || (v > 35000 && v < 70000)))
            || /\b(?:[01]?\d|2[0-3]):[0-5]\d/.test(String(v)) || (timeCol >= 0 && /^\d{1,2}$/.test(String(v)));
    });
    if (dated.length && dated.length === detail.length && days.size === dated.length && timeCol < 0 && !(days.size === 1 && hourly && total.length)) {
        if (manual && (days.size !== 1 || !days.has(manual))) throw new Error('Tanggal pilihan berbeda dari data file. Kosongkan tanggal untuk laporan custom.');
        return { entries: dated, hourly: false };
    }
    // Some overview sheets label the day total with its date above the hourly rows.
    if (dated.length === 1 && timeCol < 0 && detail.length > 1 && !total.length &&
        detail.every(row => row === dated[0].row || /^\d{1,2}:\d{2}/.test(String(row[dateCol])))) {
        if (manual && manual !== dated[0].iso) throw new Error('Tanggal pilihan berbeda dari data file.');
        return { entries: dated, hourly: false };
    }
    const meta = [fileName, ...aoa.slice(0, headerIdx).flat()].join(' ');
    const dates = meta.match(/(?<!\d)(?:20\d{2}[-/]?\d{2}[-/]?\d{2}|\d{2}[-/]\d{2}[-/]20\d{2})(?!\d)/g) || [];
    for (const token of dates) {
        const date = overviewDate(token);
        if (!date) throw new Error('Tanggal laporan tidak valid.');
        days.add(date);
    }
    if (manual) days.add(overviewDate(manual));
    if (days.size > 1) throw new Error('Ditemukan beberapa tanggal. Gunakan laporan harian atau custom dengan satu baris per tanggal.');
    const iso = [...days][0];
    if (!iso) throw new Error('Tanggal tidak terbaca. Pilih tanggal harian lalu unggah kembali file satu hari.');
    if (total.length === 1) return { entries: [{row: total[0], iso}], hourly: false };
    if (!total.length && hourly && detail.length <= 24 && new Set(detail.map(row => row[labelCol])).size === detail.length)
        return { entries: detail.map(row => ({row, iso})), hourly: true };
    if (!total.length && detail.length === 1 && (labelCol < 0 || !String(detail[0][labelCol] ?? '').trim() || dated.length))
        return { entries: [{row: detail[0], iso}], hourly: false };
    throw new Error('Tidak ada ringkasan harian atau rincian jam yang valid. Periksa sheet overview.');
}

function sumOverviewHours(records) {
    const result = {...records[0]};
    for (const key of POSITIONAL_KEYS) {
        if (!PCT_FIELDS.has(key)) result[key] = records.reduce((sum, r) => sum + r[key], 0);
    }
    const ratio = (value, base = result.pengunjungProduk) => base ? value / base : 0;
    result.tingkatTanpaMembeli = ratio(result.melihatTanpaMembeli);
    result.tingkatKeranjang = ratio(result.pengunjungKeranjang);
    result.konversiDibuat = ratio(result.pembeliDibuat);
    result.konversiSiapDikirim = ratio(result.pembeliSiapDikirim);
    result.rasioSiapVsDibuat = ratio(result.pembeliSiapDikirim, result.pembeliDibuat);
    return result;
}

/**
 * Parses an uploaded Shopee/Seller Centre Tinjauan Produk (.xlsx / .xls / .csv) file
 * into daily records tagged with the selected store metadata.
 */
async function parseTinjauanProdukUploadFile(file, store, dailyDate) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', cellDates: false, raw: true });
    const preferredSheet = wb.SheetNames.find((n) => normHeader(n) === 'overview') || wb.SheetNames[0];
    if (!preferredSheet) {
        throw new Error('Workbook kosong / tidak memiliki sheet.');
    }
    const ws = wb.Sheets[preferredSheet];
    const aoa = XLSX.utils.sheet_to_json(ws, {
        header: 1,
        raw: true,
        defval: null,
    });
    const headerIdx = aoa.slice(0, 25).findIndex(row =>
        row.some(c => COLUMN_MATCHERS[0][1].test(normHeader(c))));
    if (headerIdx < 0) throw new Error('Kolom Pengunjung Produk tidak ditemukan. Gunakan ekspor Tinjauan Produk Seller Centre.');
    const headerRow = aoa[headerIdx] || [];
    if (headerRow.some(c => /^(id produk|nama produk|product id|sku)$/i.test(normHeader(c))))
        throw new Error('Gunakan laporan overview toko, bukan rincian per produk.');
    const dateCol = headerRow.findIndex(c => /^(tanggal|date|periode)(\b|$)/.test(normHeader(c)));
    const colMap = {};
    for (let c = 0; c < headerRow.length; c++) {
        const h = normHeader(headerRow[c]);
        if (!h)
            continue;
        for (const [key, rx] of COLUMN_MATCHERS) {
            if (rx.test(h) && colMap[key] === undefined) {
                colMap[key] = c;
                break;
            }
        }
    }
    // Fallback to positional columns B..V if header naming varies slightly
    if (colMap.halamanDilihat === undefined && headerRow.length < 22) throw new Error('Kolom Halaman Produk Dilihat tidak ditemukan.');
    if (dateCol >= 0 && Object.keys(colMap).length < 10 && headerRow.length >= 22) {
        POSITIONAL_KEYS.forEach((k, idx) => {
            if (colMap[k] === undefined)
                colMap[k] = dateCol + 1 + idx;
        });
    }
    const uploadedAt = new Date().toISOString();
    const records = [];
    const monthSet = new Set();
    const { entries, hourly } = overviewRows(aoa, headerIdx, dateCol, colMap.pengunjungProduk, file.name, dailyDate);
    for (const { row, iso } of entries) {
        const month = iso.slice(0, 7);
        monthSet.add(month);
        const rec = {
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
            if (col === undefined)
                continue;
            const val = row[col];
            rec[key] = PCT_FIELDS.has(key)
                ? parseFlexPctRatio(val)
                : parseFlexNumber(val);
        }
        records.push(rec);
    }
    if (!records.length) {
        throw new Error(`Tidak ada baris tanggal yang valid di sheet "${preferredSheet}".`);
    }
    records.sort((a, b) => a.date.localeCompare(b.date));
    return {
        records: hourly ? [sumOverviewHours(records)] : records,
        hourly,
        sheetName: preferredSheet,
        detectedMonths: Array.from(monthSet).sort(),
    };
}
/**
 * Parses consolidated "Tinjauan Produk" tab from the main Google Spreadsheet workbook.
 */
function parseTinjauanProdukSheetAoA(aoa, stores) {
    if (aoa.length < 2)
        return [];
    const head = (aoa[0] || []).map(normHeader);
    const idxOf = (name) => head.indexOf(normHeader(name));
    const cToko = idxOf('Toko');
    const cKanal = idxOf('Kanal');
    const cTgl = idxOf('Tanggal');
    if (cToko < 0 || cTgl < 0)
        return [];
    const colMap = {};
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
    const byId = new Map();
    for (let r = 1; r < aoa.length; r++) {
        const row = aoa[r] || [];
        const rawStore = String(row[cToko] ?? '').trim();
        const iso = parseFlexDateIso(row[cTgl]);
        if (!rawStore || !iso)
            continue;
        const normStore = rawStore.toLowerCase().replace(/[^a-z0-9]/g, '');
        const matchedStore = stores.find((s) => s.id.toLowerCase() === normStore ||
            s.name.toLowerCase().replace(/[^a-z0-9]/g, '') === normStore);
        const storeId = matchedStore?.id || normStore || rawStore;
        const storeName = matchedStore?.name || rawStore;
        const rawKanal = String(cKanal >= 0 ? row[cKanal] ?? '' : '')
            .trim()
            .toLowerCase();
        const kanal = rawKanal === 'lazada'
            ? 'lazada'
            : rawKanal === 'shopee'
                ? 'shopee'
                : matchedStore?.kanal || 'shopee';
        const rec = {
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
            driveFileUrl: cDrive >= 0 ? String(row[cDrive] ?? '').trim() || undefined : undefined,
            uploadedAt: cUp >= 0 ? String(row[cUp] ?? '').trim() || undefined : undefined,
        };
        for (const key of POSITIONAL_KEYS) {
            const col = colMap[key];
            if (col === undefined)
                continue;
            const val = row[col];
            rec[key] = PCT_FIELDS.has(key)
                ? parseFlexPctRatio(val)
                : parseFlexNumber(val);
        }
        byId.set(rec.id, rec);
    }
    return Array.from(byId.values()).sort((a, b) => a.date.localeCompare(b.date));
}
function mergeTinjauanRecords(existing, incoming) {
    const map = new Map();
    for (const r of existing)
        map.set(r.id, r);
    for (const r of incoming)
        map.set(r.id, r);
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date) || a.storeName.localeCompare(b.storeName));
}
function parseDurationMinutes(v) {
    if (typeof v === 'number')
        return Number.isFinite(v) ? Math.round(v * 10) / 10 : 0;
    const s = String(v ?? '').trim();
    if (!s)
        return 0;
    const hms = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (hms) {
        const h = Number(hms[1]), m = Number(hms[2]), sec = Number(hms[3] || 0);
        return Math.round((h * 60 + m + sec / 60) * 10) / 10;
    }
    return Math.round(parseFlexNumber(s) * 10) / 10;
}
async function parseShopeeMediaUploadFile(file, store, kind) {
    const fn = kind === 'video' ? 'video' : 'livestream';
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', cellDates: false });
    const sheetName = wb.SheetNames[0];
    if (!sheetName) {
        throw new Error('Workbook kosong / tidak memiliki sheet.');
    }
    const ws = wb.Sheets[sheetName];
    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
    const LIVE_MATCHERS = [
        ['date', /^(tanggal|date|waktu mulai|start time|periode|hari)$/i],
        ['date', /(tanggal|start time|waktu mulai)/i],
        ['session_id', /(session.?id|id sesi|live id)/i],
        ['title', /(judul|title|nama sesi|livestream name|session name)/i],
        ['duration_min', /(durasi|duration)/i],
        ['peak_ccu', /(puncak|peak|ccu|bersamaan|concurrent)/i],
        ['viewers', /(penonton|viewer|total views|views)/i],
        ['likes', /(suka|like)/i],
        ['comments', /(komentar|comment)/i],
        ['atc', /(keranjang|add to cart|atc)/i],
        ['orders', /(pesanan|total order|orders|checkout)/i],
        ['gmv', /(penjualan|omzet|gmv|sales|pendapatan)/i],
        ['conversion', /(konversi|conversion|cvr)/i],
    ];
    const VIDEO_MATCHERS = [
        ['date', /^(tanggal|date|waktu posting|post time|periode|hari)$/i],
        ['date', /(tanggal|post time|waktu posting|publish)/i],
        ['video_id', /(video.?id|id video)/i],
        ['title', /(judul|title|caption|nama video|video name|deskripsi)/i],
        ['avg_watch_sec', /(rata.?rata.*tonton|avg.*watch|durasi tonton|watch time)/i],
        ['views', /(ditonton|tayangan|penayangan|views)/i],
        ['likes', /(suka|like)/i],
        ['comments', /(komentar|comment)/i],
        ['shares', /(bagikan|share)/i],
        ['product_clicks', /(klik produk|product click|keranjang|atc)/i],
        ['orders', /(pesanan|total order|orders|checkout)/i],
        ['gmv', /(penjualan|omzet|gmv|sales|pendapatan)/i],
    ];
    const matchers = fn === 'video' ? VIDEO_MATCHERS : LIVE_MATCHERS;
    let headerIdx = -1;
    let bestScore = 0;
    let colMap = {};
    for (let r = 0; r < Math.min(25, aoa.length); r++) {
        const row = aoa[r] || [];
        const candidate = {};
        let score = 0;
        for (let c = 0; c < row.length; c++) {
            const h = normHeader(row[c]);
            if (!h)
                continue;
            for (const [k, rx] of matchers) {
                if (rx.test(h) && candidate[k] === undefined) {
                    candidate[k] = c;
                    score++;
                    break;
                }
            }
        }
        if (score >= 3 && score > bestScore && (candidate.date !== undefined || candidate.gmv !== undefined || candidate.viewers !== undefined || candidate.views !== undefined)) {
            bestScore = score;
            headerIdx = r;
            colMap = candidate;
        }
    }
    if (headerIdx < 0) {
        throw new Error(`Header kolom ${fn === 'video' ? 'Shopee Video' : 'Shopee Live'} tidak dikenali di sheet "${sheetName}". Pastikan file adalah ekspor Excel/CSV dari Shopee Seller Centre.`);
    }
    const shopId = String(store?.shop_id || store?.id || 'manual');
    const shopName = String(store?.shop_name || store?.name || 'Zymuno Store');
    const syncedAt = new Date().toISOString();
    const byId = new Map();
    const monthSet = new Set();
    for (let r = headerIdx + 1; r < aoa.length; r++) {
        const row = aoa[r] || [];
        if (!row.some((cell) => cell !== null && String(cell).trim() !== ''))
            continue;
        let iso = colMap.date !== undefined ? parseFlexDateIso(row[colMap.date]) : null;
        if (!iso) {
            for (let c = 0; c < Math.min(5, row.length); c++) {
                iso = parseFlexDateIso(row[c]);
                if (iso)
                    break;
            }
        }
        if (!iso)
            continue;
        const month = iso.slice(0, 7);
        monthSet.add(month);
        if (fn === 'livestream') {
            const rawSid = colMap.session_id !== undefined ? String(row[colMap.session_id] ?? '').trim() : '';
            const rawTitle = colMap.title !== undefined ? String(row[colMap.title] ?? '').trim() : '';
            const sessionId = rawSid || `XLSX-${iso}-${r}`;
            const title = rawTitle || `Live ${shopName} ${iso}`;
            const viewers = colMap.viewers !== undefined ? parseFlexNumber(row[colMap.viewers]) : 0;
            const orders = colMap.orders !== undefined ? parseFlexNumber(row[colMap.orders]) : 0;
            const gmv = colMap.gmv !== undefined ? parseFlexNumber(row[colMap.gmv]) : 0;
            const rawConv = colMap.conversion !== undefined ? parseFlexPctRatio(row[colMap.conversion]) : 0;
            const conversion = rawConv > 0 ? rawConv : (viewers > 0 ? orders / viewers : 0);
            const id = `${shopId}|${sessionId}`;
            byId.set(id, {
                id,
                shop_id: shopId,
                shop_name: shopName,
                month,
                date: iso,
                session_id: sessionId,
                title,
                duration_min: colMap.duration_min !== undefined ? parseDurationMinutes(row[colMap.duration_min]) : 0,
                viewers,
                peak_ccu: colMap.peak_ccu !== undefined ? parseFlexNumber(row[colMap.peak_ccu]) : 0,
                likes: colMap.likes !== undefined ? parseFlexNumber(row[colMap.likes]) : 0,
                comments: colMap.comments !== undefined ? parseFlexNumber(row[colMap.comments]) : 0,
                atc: colMap.atc !== undefined ? parseFlexNumber(row[colMap.atc]) : 0,
                orders,
                gmv,
                conversion: Math.round(conversion * 10000) / 10000,
                status: 'ENDED',
                source: 'upload_seller_centre',
                fileName: file.name,
                synced_at: syncedAt,
            });
        }
        else {
            const rawVid = colMap.video_id !== undefined ? String(row[colMap.video_id] ?? '').trim() : '';
            const rawTitle = colMap.title !== undefined ? String(row[colMap.title] ?? '').trim() : '';
            const videoId = rawVid || `VID-${iso}-${r}`;
            const title = rawTitle || `Shopee Video ${iso}`;
            const id = `${shopId}|${videoId}`;
            byId.set(id, {
                id,
                shop_id: shopId,
                shop_name: shopName,
                month,
                date: iso,
                video_id: videoId,
                title,
                views: colMap.views !== undefined ? parseFlexNumber(row[colMap.views]) : 0,
                avg_watch_sec: colMap.avg_watch_sec !== undefined ? parseFlexNumber(row[colMap.avg_watch_sec]) : 0,
                likes: colMap.likes !== undefined ? parseFlexNumber(row[colMap.likes]) : 0,
                comments: colMap.comments !== undefined ? parseFlexNumber(row[colMap.comments]) : 0,
                shares: colMap.shares !== undefined ? parseFlexNumber(row[colMap.shares]) : 0,
                product_clicks: colMap.product_clicks !== undefined ? parseFlexNumber(row[colMap.product_clicks]) : 0,
                orders: colMap.orders !== undefined ? parseFlexNumber(row[colMap.orders]) : 0,
                gmv: colMap.gmv !== undefined ? parseFlexNumber(row[colMap.gmv]) : 0,
                source: 'upload_seller_centre',
                fileName: file.name,
                synced_at: syncedAt,
            });
        }
    }
    const records = Array.from(byId.values()).sort((a, b) => b.date.localeCompare(a.date));
    if (!records.length) {
        throw new Error(`Tidak ada baris tanggal valid yang berhasil dibaca dari "${file.name}".`);
    }
    return { records, months: Array.from(monthSet).sort(), fileName: file.name, sheetName };
}
exports.parseShopeeMediaUploadFile = parseShopeeMediaUploadFile;

});
window.ZymunoParsers = Object.assign(window.ZymunoParsers || {}, {
  parseTinjauanProdukUploadFile: tpExports.parseTinjauanProdukUploadFile,
  parseTinjauanProdukSheetAoA: tpExports.parseTinjauanProdukSheetAoA,
  mergeTinjauanRecords: tpExports.mergeTinjauanRecords,
  parseShopeeMediaUploadFile: tpExports.parseShopeeMediaUploadFile,
  fileToBase64: tpExports.fileToBase64
});
})();
