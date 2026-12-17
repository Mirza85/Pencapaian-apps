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
/**
 * Parses an uploaded Shopee/Seller Centre Tinjauan Produk (.xlsx / .xls / .csv) file
 * into daily records tagged with the selected store metadata.
 */
async function parseTinjauanProdukUploadFile(file, store) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', cellDates: false });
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
    // Find header row (looks for "Tanggal" + "Pengunjung Produk")
    let headerIdx = -1;
    let dateCol = 0;
    for (let r = 0; r < Math.min(25, aoa.length); r++) {
        const row = aoa[r] || [];
        const idx = row.findIndex((c) => {
            const h = normHeader(c);
            return h === 'tanggal' || h === 'date';
        });
        if (idx >= 0 &&
            row.some((c) => normHeader(c).includes('pengunjung produk'))) {
            headerIdx = r;
            dateCol = idx;
            break;
        }
    }
    if (headerIdx < 0) {
        throw new Error(`Header "Tanggal" & "Pengunjung Produk" tidak ditemukan pada sheet "${preferredSheet}". Pastikan file berasal dari ekspor Tinjauan Produk Seller Centre.`);
    }
    const headerRow = aoa[headerIdx] || [];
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
    if (Object.keys(colMap).length < 10 && headerRow.length >= 22) {
        POSITIONAL_KEYS.forEach((k, idx) => {
            if (colMap[k] === undefined)
                colMap[k] = dateCol + 1 + idx;
        });
    }
    const uploadedAt = new Date().toISOString();
    const records = [];
    const monthSet = new Set();
    for (let r = headerIdx + 1; r < aoa.length; r++) {
        const row = aoa[r] || [];
        const iso = parseFlexDateIso(row[dateCol]);
        if (!iso)
            continue;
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
        records,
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
var fbExports=runModule(function(exports,require,module){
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
exports.fetchCodeGsPayloadFromXlsx = fetchCodeGsPayloadFromXlsx;
const XLSX = __importStar(require("xlsx"));
const tinjauanImporter_1 = require("../utils/tinjauanImporter");
const CONFIG = {
    SHEET_MARKETPLACE: 'Real Time Marketplace',
    SHEET_BERSIH: 'Real Time Bersih All Kanal',
    SHEET_AKUISISI: 'Akuisisi',
    SHEET_CRM: 'CRM',
    SHEET_ENTITAS: 'Database entitas',
    AKUISISI_INCLUDE_NON_IKLAN: false,
};
const FIELDS = [
    'gClosing', 'gBotol', 'gOmzet',
    'nClosing', 'nBotol', 'nOmzet',
    'iklan', 'platform', 'nonIklan',
    'biaya',
    'rPaket', 'rBotol', 'rValue',
];
const CHANNELS = ['total', 'shopee', 'lazada'];
const MONTHS_ID = [
    'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
    'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER',
];
const MONTH_ALIASES = { PEBRUARI: 1, NOPEMBER: 10, AGUSTUS: 7 };
const SALES_HEADERS = {
    closing: 'closing',
    botol: 'botol',
    'total omzet': 'omzet',
    'biaya iklan': 'iklan',
    'biaya platform': 'platform',
    'biaya non iklan': 'nonIklan',
    'total biaya': 'biaya',
    cac: 'cac',
};
const RETUR_HEADERS = {
    'paket retur': 'paket',
    'botol retur': 'botol',
    '% retur': 'pct',
    'value retur': 'value',
};
const VARIANTS = [
    { key: 'essential', label: 'Essential' },
    { key: 'men', label: 'For Men' },
    { key: 'femme', label: 'For Femme' },
];
const AK_FIELDS = ['biaya', 'iklan', 'nonIklan', 'gOmzet', 'nOmzet', 'lead', 'closing', 'botol', 'rPaket', 'rBotol'];
const CRM_FIELDS = ['closing', 'botol', 'omzet', 'biaya'];
const STORE_VARIANT_FIELDS = ['biaya', 'omzet', 'pesanan'];
function normalizeName(s) {
    return String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}
function normalizeHeader(s) {
    return String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}
function monthIndex(v) {
    const s = String(v ?? '').trim().toUpperCase();
    if (!s)
        return -1;
    const i = MONTHS_ID.indexOf(s);
    if (i >= 0)
        return i;
    return Object.prototype.hasOwnProperty.call(MONTH_ALIASES, s) ? MONTH_ALIASES[s] : -1;
}
function num(v) {
    if (typeof v === 'number')
        return Number.isFinite(v) ? v : 0;
    if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()))
        return parseFloat(v);
    return 0;
}
function r2(x) {
    return Math.round(x * 100) / 100;
}
function isErrorCell(v) {
    return typeof v === 'string' && /^#(REF|N\/A|VALUE|DIV|NAME|NUM|NULL|ERROR)/i.test(v.trim());
}
function titleCase(s) {
    return s.charAt(0) + s.slice(1).toLowerCase();
}
function ymKey(y, m) {
    return `${y}-${m < 9 ? '0' : ''}${m + 1}`;
}
function ymIndex(y, m) {
    return y * 12 + m;
}
function monthMeta(y, m) {
    return {
        y,
        m,
        key: ymKey(y, m),
        label: `${titleCase(MONTHS_ID[m])} ${y}`,
        year: y,
        month: m + 1,
        daysInMonth: new Date(y, m + 1, 0).getDate(),
    };
}
function findSheetAoA(wb, wanted, formatDates = false) {
    const target = normalizeName(wanted);
    const name = wb.SheetNames.find((n) => normalizeName(n) === target);
    if (!name) {
        throw new Error(`Sheet "${wanted}" tidak ditemukan. Sheet yang ada: ${wb.SheetNames.join(', ')}`);
    }
    const ws = wb.Sheets[name];
    const aoa = XLSX.utils.sheet_to_json(ws, {
        header: 1,
        raw: true,
        defval: null,
    });
    if (!formatDates)
        return aoa;
    return aoa.map((row) => (row || []).map((v) => {
        if (v instanceof Date && !Number.isNaN(v.getTime())) {
            return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
        }
        if (typeof v === 'number' && v > 36500 && v < 70000) {
            const utc = Date.UTC(1899, 11, 30) + Math.round(v) * 86400000;
            return new Date(utc).toISOString().slice(0, 10);
        }
        return v;
    }));
}
/* ---------- Marketplace ---------- */
function readGroups(groupRow, headRow) {
    const starts = [];
    for (let c = 1; c < groupRow.length; c++) {
        const label = String(groupRow[c] ?? '').trim().toUpperCase();
        if (label)
            starts.push({ col: c, label });
    }
    let lastCol = headRow.length - 1;
    while (lastCol > 0 && String(headRow[lastCol] ?? '').trim() === '')
        lastCol--;
    return starts.map((g, i) => {
        const end = i + 1 < starts.length ? starts[i + 1].col - 1 : lastCol;
        const kind = g.label.includes('RETUR') ? 'retur' : 'sales';
        const channel = g.label.includes('SHOPEE')
            ? 'shopee'
            : g.label.includes('LAZADA')
                ? 'lazada'
                : 'total';
        const map = kind === 'retur' ? RETUR_HEADERS : SALES_HEADERS;
        const cols = {};
        for (let c = g.col; c <= end; c++) {
            const field = map[normalizeHeader(headRow[c])];
            if (field && cols[field] === undefined)
                cols[field] = c;
        }
        return { kind, channel, cols };
    });
}
function readRow(row, groups) {
    const out = {
        sales: {},
        retur: {},
    };
    groups.forEach((g) => {
        const o = {};
        Object.keys(g.cols).forEach((f) => {
            o[f] = num(row[g.cols[f]]);
        });
        out[g.kind][g.channel] = o;
    });
    return out;
}
function parseBlocks(values) {
    const blocks = [];
    for (let r = 0; r < values.length - 2; r++) {
        const row = values[r] || [];
        const mIdx = monthIndex(row[0]);
        if (mIdx < 0 || !String(row[1] ?? '').trim().toUpperCase().startsWith('TOTAL'))
            continue;
        const head = values[r + 1] || [];
        if (String(head[0] ?? '').trim().toUpperCase() !== 'TGL')
            continue;
        const groups = readGroups(row, head);
        const days = {};
        for (let i = r + 2; i < values.length; i++) {
            const cell = (values[i] || [])[0];
            const text = String(cell ?? '').trim().toUpperCase();
            if (text === 'TOTAL' || monthIndex(cell) >= 0)
                break;
            const d = Number(cell);
            if (cell !== '' && cell !== null && Number.isInteger(d) && d >= 1 && d <= 31) {
                days[d] = readRow(values[i] || [], groups);
            }
        }
        blocks.push({
            monthIdx: mIdx,
            days,
            breakdown: groups.some((g) => g.kind === 'sales' && g.cols.iklan !== undefined),
        });
    }
    return blocks;
}
function assignYears(blocks, now) {
    let year = now.getFullYear();
    if (blocks.length && blocks[0].monthIdx > now.getMonth())
        year--;
    blocks.forEach((b, i) => {
        if (i > 0 && b.monthIdx > blocks[i - 1].monthIdx)
            year--;
        b.year = year;
        b.key = `${year}-${b.monthIdx < 9 ? '0' : ''}${b.monthIdx + 1}`;
    });
}
function rowArray(m, b, ch, breakdown) {
    const s = m.sales[ch] || {};
    const r = m.retur[ch] || {};
    const n = b && b.sales[ch];
    const bsFilled = Boolean(n && (num(n.omzet) > 0 || num(n.closing) > 0));
    const gOmzet = s.omzet || 0;
    const gClosing = s.closing || 0;
    const gBotol = s.botol || 0;
    const rValue = r.value || 0;
    const rPaket = r.paket || 0;
    const rBotol = r.botol || 0;
    const out = [
        gClosing,
        gBotol,
        gOmzet,
        bsFilled ? (n.closing || 0) : gClosing - rPaket,
        bsFilled ? (n.botol || 0) : gBotol - rBotol,
        bsFilled ? (n.omzet || 0) : gOmzet - rValue,
        breakdown ? (s.iklan || 0) : null,
        breakdown ? (s.platform || 0) : null,
        breakdown ? (s.nonIklan || 0) : null,
        s.biaya || 0,
        rPaket,
        rBotol,
        rValue,
    ];
    return out.map((v) => (v === null ? null : r2(v)));
}
function buildMarketplacePayload(wb, now) {
    const mpBlocks = parseBlocks(findSheetAoA(wb, CONFIG.SHEET_MARKETPLACE, false));
    if (!mpBlocks.length) {
        throw new Error(`Tidak ada blok bulan di sheet "${CONFIG.SHEET_MARKETPLACE}".`);
    }
    let bsBlocks = [];
    try {
        bsBlocks = parseBlocks(findSheetAoA(wb, CONFIG.SHEET_BERSIH, false));
    }
    catch {
        bsBlocks = [];
    }
    assignYears(mpBlocks, now);
    assignYears(bsBlocks, now);
    const bsByKey = {};
    bsBlocks.forEach((b) => {
        if (b.key)
            bsByKey[b.key] = b;
    });
    return {
        fields: FIELDS,
        channels: CHANNELS,
        generatedAt: now.toISOString(),
        months: mpBlocks.map((mp) => {
            const bs = mp.key ? bsByKey[mp.key] : undefined;
            const year = mp.year;
            const daysInMonth = new Date(year, mp.monthIdx + 1, 0).getDate();
            const warnings = [];
            const label = `${titleCase(MONTHS_ID[mp.monthIdx])} ${year}`;
            const dayNumbers = Object.keys(mp.days)
                .map(Number)
                .filter((d) => d <= daysInMonth)
                .sort((a, b) => a - b);
            let lastDay = 0;
            let lastAnyDay = 0;
            dayNumbers.forEach((d) => {
                const t = mp.days[d].sales.total || {};
                const hasSales = num(t.omzet) > 0 || num(t.closing) > 0;
                const hasAny = hasSales ||
                    num(t.biaya) !== 0 ||
                    num(t.iklan) !== 0 ||
                    num(t.platform) !== 0 ||
                    num(t.nonIklan) !== 0 ||
                    CHANNELS.some((ch) => {
                        const ret = mp.days[d].retur[ch] || {};
                        return num(ret.value) !== 0 || num(ret.paket) !== 0 || num(ret.botol) !== 0;
                    });
                if (hasSales)
                    lastDay = d;
                if (hasAny)
                    lastAnyDay = d;
            });
            let sheetNet = 0;
            let calcNet = 0;
            const days = dayNumbers
                .filter((d) => d <= lastAnyDay)
                .map((d) => {
                const row = [d];
                CHANNELS.forEach((ch) => {
                    row.push(rowArray(mp.days[d], bs && bs.days[d], ch, mp.breakdown));
                });
                const t = mp.days[d];
                const bt = bs && bs.days[d] && bs.days[d].sales.total;
                if (bt) {
                    sheetNet += num(bt.omzet);
                    calcNet += ((t.sales.total || {}).omzet || 0) - ((t.retur.total || {}).value || 0);
                }
                return row;
            });
            if (!bs) {
                warnings.push(`Sheet bersih tidak punya blok untuk ${label}. Omzet bersih dihitung dari omzet kotor dikurangi retur.`);
            }
            else if (Math.abs(sheetNet - calcNet) > 1000) {
                warnings.push(`Omzet bersih di sheet bersih berbeda Rp${Math.round(Math.abs(sheetNet - calcNet))} dari omzet kotor dikurangi retur di sheet Marketplace. Yang ditampilkan mengikuti sheet bersih.`);
            }
            return {
                key: mp.key,
                label,
                year,
                month: mp.monthIdx + 1,
                daysInMonth,
                lastDay,
                breakdown: mp.breakdown,
                warnings,
                days,
            };
        }),
    };
}
/* ---------- Akuisisi & CRM ---------- */
function parseDateCell(v) {
    if (v == null || v === '')
        return null;
    if (v instanceof Date) {
        return Number.isNaN(v.getTime()) ? null : { y: v.getFullYear(), m: v.getMonth(), d: v.getDate() };
    }
    const s = String(v).trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m)
        return { y: +m[1], m: +m[2] - 1, d: +m[3] };
    m = s.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
    if (m) {
        const mi = monthIndex(m[2]);
        if (mi >= 0)
            return { y: +m[3], m: mi, d: +m[1] };
    }
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m)
        return { y: +m[3], m: +m[2] - 1, d: +m[1] };
    return null;
}
function findHeaders(values, test) {
    const out = [];
    for (let r = 0; r < values.length; r++) {
        const row = values[r] || [];
        for (let c = 0; c < row.length; c++) {
            if (typeof row[c] === 'string' && test(normalizeHeader(row[c]))) {
                out.push({ r, c });
            }
        }
    }
    out.sort((a, b) => a.r - b.r || a.c - b.c);
    return out;
}
function variantLabels(values) {
    const labels = [];
    const seen = {};
    for (let r = 0; r < values.length; r++) {
        const row = values[r] || [];
        for (let c = 0; c < row.length; c++) {
            const v = row[c];
            if (typeof v !== 'string' || v.length > 40)
                continue;
            const t = v.toUpperCase();
            if (!t.includes('ZYMUNO'))
                continue;
            const key = t.includes('FEMME')
                ? 'femme'
                : t.includes('MEN')
                    ? 'men'
                    : t.includes('ESSENTIAL')
                        ? 'essential'
                        : null;
            if (!key || seen[`${c}|${key}`])
                continue;
            seen[`${c}|${key}`] = true;
            labels.push({ c, key });
        }
    }
    return labels;
}
function groupLayout(values, headers) {
    const starts = [];
    headers.forEach((h) => {
        if (!starts.includes(h.c))
            starts.push(h.c);
    });
    starts.sort((a, b) => a - b);
    let width = 0;
    values.forEach((row) => {
        if (row && row.length > width)
            width = row.length;
    });
    const labels = variantLabels(values);
    const layout = {};
    for (let i = 0; i < starts.length; i++) {
        const c = starts[i];
        let best = null;
        for (const l of labels) {
            if (l.c <= c && (!best || l.c >= best.c))
                best = l;
        }
        layout[c] = {
            start: c,
            end: i + 1 < starts.length ? starts[i + 1] - 1 : width - 1,
            variant: best ? best.key : VARIANTS[Math.min(i, VARIANTS.length - 1)].key,
        };
    }
    return layout;
}
function readCols(row, cols) {
    const o = {};
    Object.keys(cols).forEach((f) => {
        o[f] = num(row[cols[f]]);
    });
    return o;
}
function akField(h) {
    if (/non.?iklan/.test(h))
        return 'nonIklan';
    if (/^biaya iklan/.test(h))
        return 'iklan';
    if (/^total biaya/.test(h))
        return 'biayaSheet';
    if (/^est\.? ?om[sz]et/.test(h))
        return 'nOmzet';
    if (/^om[sz]et$/.test(h))
        return 'gOmzet';
    if (/^total lead/.test(h))
        return 'lead';
    if (/^total closing/.test(h))
        return 'closing';
    if (/^total botol/.test(h))
        return 'botol';
    if (/^paket retur/.test(h))
        return 'rPaket';
    if (/^botol retur/.test(h))
        return 'rBotol';
    return null;
}
function parseAkuisisi(values) {
    const headers = findHeaders(values, (h) => h.startsWith('hari') && h.includes('tanggal'));
    if (!headers.length)
        throw new Error(`Header "Hari, Tanggal" tidak ditemukan di sheet "${CONFIG.SHEET_AKUISISI}".`);
    const layout = groupLayout(values, headers);
    const months = {};
    const order = [];
    const warnings = [];
    headers.forEach((h) => {
        const g = layout[h.c];
        const head = values[h.r] || [];
        const cols = {};
        for (let c = g.start; c <= g.end; c++) {
            const f = akField(normalizeHeader(head[c]));
            if (f && cols[f] === undefined)
                cols[f] = c;
        }
        const rows = {};
        let ym = null;
        let total = null;
        for (let i = h.r + 1; i < values.length && i <= h.r + 40; i++) {
            const row = values[i] || [];
            const label = normalizeHeader(row[g.start]);
            if (label.includes('total')) {
                total = readCols(row, cols);
                break;
            }
            if (label.startsWith('hari'))
                break;
            const dt = parseDateCell(row[g.start]);
            if (!dt)
                continue;
            if (!ym)
                ym = { y: dt.y, m: dt.m };
            if (dt.y !== ym.y || dt.m !== ym.m)
                continue;
            rows[dt.d] = readCols(row, cols);
        }
        if (!ym)
            return;
        const key = ymKey(ym.y, ym.m);
        let mo = months[key];
        if (!mo) {
            mo = months[key] = { key, y: ym.y, m: ym.m, variants: {} };
            order.push(key);
        }
        if (mo.variants[g.variant]) {
            warnings.push(`Ada dua blok ${g.variant} untuk ${key} di sheet Akuisisi; yang dipakai blok paling atas.`);
            return;
        }
        mo.variants[g.variant] = { y: ym.y, m: ym.m, rows, total };
    });
    return { months, order, warnings };
}
function buildAkuisisi(parsed) {
    const list = Object.keys(parsed.months)
        .map((k) => parsed.months[k])
        .sort((a, b) => ymIndex(b.y, b.m) - ymIndex(a.y, a.m));
    const months = list
        .map((mo) => {
        const dim = new Date(mo.y, mo.m + 1, 0).getDate();
        const label = `${titleCase(MONTHS_ID[mo.m])} ${mo.y}`;
        const warnings = [];
        let lastDay = 0;
        let lastAny = 0;
        const present = [];
        VARIANTS.forEach((vr) => {
            const v = mo.variants[vr.key];
            if (!v)
                return;
            let hasData = false;
            for (let d = 1; d <= dim; d++) {
                const r = v.rows[d];
                if (!r)
                    continue;
                const sales = r.gOmzet > 0 || r.closing > 0;
                const any = sales || r.iklan !== 0 || r.nonIklan !== 0 || r.lead !== 0;
                if (sales && d > lastDay)
                    lastDay = d;
                if (any && d > lastAny)
                    lastAny = d;
                if (any)
                    hasData = true;
            }
            if (hasData)
                present.push(vr);
        });
        const variants = {};
        present.forEach((vr) => {
            const v = mo.variants[vr.key];
            const rows = [];
            let sIklan = 0;
            let sG = 0;
            let sN = 0;
            for (let d = 1; d <= dim; d++) {
                const r = v.rows[d];
                if (!r)
                    continue;
                sIklan += r.iklan;
                sG += r.gOmzet;
                sN += r.nOmzet;
            }
            for (let d = 1; d <= lastAny; d++) {
                const r = v.rows[d] || {};
                const iklan = r.iklan || 0;
                const non = r.nonIklan || 0;
                const g = r.gOmzet || 0;
                const n = (r.nOmzet || 0) > 0 ? r.nOmzet : g;
                rows.push([
                    d,
                    iklan + (CONFIG.AKUISISI_INCLUDE_NON_IKLAN ? non : 0),
                    iklan,
                    non,
                    g,
                    n,
                    r.lead || 0,
                    r.closing || 0,
                    r.botol || 0,
                    r.rPaket || 0,
                    r.rBotol || 0,
                ].map(r2));
            }
            variants[vr.key] = rows;
            const t = v.total;
            if (t) {
                [['iklan', sIklan, 'biaya iklan'], ['gOmzet', sG, 'omzet'], ['nOmzet', sN, 'Est. Omset Real']].forEach((c) => {
                    if (Math.abs(c[1] - (t[c[0]] || 0)) > 1000) {
                        warnings.push(`Akuisisi ${vr.label}: jumlah harian ${c[2]} berbeda Rp${Math.round(Math.abs(c[1] - (t[c[0]] || 0)))} dari baris GRAND TOTAL di sheet.`);
                    }
                });
            }
        });
        if (!present.length)
            warnings.push(`Belum ada data Akuisisi untuk ${label}.`);
        return {
            key: mo.key,
            label,
            year: mo.y,
            month: mo.m + 1,
            daysInMonth: dim,
            lastDay,
            lastAnyDay: lastAny,
            warnings,
            variants,
        };
    })
        .filter((m) => Object.keys(m.variants).length > 0);
    return {
        fields: AK_FIELDS,
        variants: VARIANTS,
        includesNonIklan: CONFIG.AKUISISI_INCLUDE_NON_IKLAN,
        warnings: parsed.warnings,
        months,
    };
}
function crmField(h) {
    if (h === 'total closing')
        return 'closing';
    if (h === 'total botol')
        return 'botol';
    if (h === 'omzet')
        return 'omzet';
    if (/^omzet acq/.test(h))
        return 'acq';
    if (/^biaya marketing/.test(h))
        return 'biaya';
    return null;
}
function parseCrm(values) {
    const headers = findHeaders(values, (h) => h === 'total closing');
    if (!headers.length)
        throw new Error(`Header "Total Closing" tidak ditemukan di sheet "${CONFIG.SHEET_CRM}".`);
    const layout = groupLayout(values, headers);
    const clusters = [];
    headers.forEach((h) => {
        const last = clusters[clusters.length - 1];
        const g = layout[h.c];
        const head = values[h.r] || [];
        const cols = {};
        for (let c = g.start; c <= g.end; c++) {
            const f = crmField(normalizeHeader(head[c]));
            if (f && cols[f] === undefined)
                cols[f] = c;
        }
        const rows = {};
        for (let d = 1; d <= 31; d++) {
            const row = values[h.r + d];
            if (!row)
                break;
            rows[d] = readCols(row, cols);
        }
        const totalRow = values[h.r + 32];
        const grp = { variant: g.variant, rows, total: totalRow ? readCols(totalRow, cols) : null };
        if (last && h.r - last.r0 <= 3)
            last.groups.push(grp);
        else
            clusters.push({ r0: h.r, groups: [grp] });
    });
    return { clusters };
}
function buildCrm(parsed, ak) {
    const akMonths = ak ? ak.order.map((k) => ak.months[k]) : [];
    const byKey = {};
    akMonths.forEach((m) => {
        byKey[m.key] = m;
    });
    const crmMatch = (cluster, mo) => {
        let ok = 0;
        let total = 0;
        cluster.groups.forEach((g) => {
            const av = mo.variants[g.variant];
            if (!av)
                return;
            for (let d = 1; d <= 31; d++) {
                const r = g.rows[d];
                if (!r || !(r.acq > 0))
                    continue;
                total++;
                const a = av.rows[d] || {};
                if (Math.abs(r.acq - (r.omzet + (a.nOmzet || 0))) < 2 || Math.abs(r.acq - (r.omzet + (a.gOmzet || 0))) < 2)
                    ok++;
            }
        });
        return { ok, total };
    };
    const n = parsed.clusters.length;
    const asg = new Array(n).fill(null);
    const taken = {};
    const cand = [];
    parsed.clusters.forEach((cl, k) => {
        akMonths.forEach((m) => {
            const sc = crmMatch(cl, m);
            if (sc.total >= 3 && sc.ok / sc.total >= 0.8)
                cand.push({ k, m, r: sc.ok / sc.total, t: sc.total });
        });
    });
    cand.sort((a, b) => b.r - a.r || b.t - a.t || a.k - b.k);
    cand.forEach((c) => {
        if (asg[c.k] || taken[c.m.key])
            return;
        asg[c.k] = { mo: c.m, proven: true };
        taken[c.m.key] = true;
    });
    const warnings = [];
    const list = [];
    for (let k = 0; k < n; k++) {
        if (asg[k]) {
            list.push({ cluster: parsed.clusters[k], mo: asg[k].mo });
            continue;
        }
        let idx = null;
        for (let j = k + 1; j < n && idx === null; j++) {
            if (asg[j] && asg[j].proven)
                idx = ymIndex(asg[j].mo.y, asg[j].mo.m) + (j - k);
        }
        for (let j = k - 1; j >= 0 && idx === null; j--) {
            if (asg[j] && asg[j].proven)
                idx = ymIndex(asg[j].mo.y, asg[j].mo.m) - (k - j);
        }
        if (idx === null && akMonths.length)
            idx = ymIndex(akMonths[0].y, akMonths[0].m) - k;
        if (idx === null)
            continue;
        const y = Math.floor(idx / 12);
        const m = idx % 12;
        const key = ymKey(y, m);
        if (taken[key]) {
            warnings.push(`Blok CRM ke-${k + 1} dari atas diabaikan: bulannya (${key}) sudah dipakai blok lain.`);
            continue;
        }
        taken[key] = true;
        const known = byKey[key] || null;
        list.push({ cluster: parsed.clusters[k], mo: known || { key, y, m } });
    }
    const months = list
        .map((a) => {
        const mo = a.mo;
        const dim = new Date(mo.y, mo.m + 1, 0).getDate();
        const label = `${titleCase(MONTHS_ID[mo.m])} ${mo.y}`;
        const mWarn = [];
        let lastDay = 0;
        let lastAny = 0;
        const present = [];
        a.cluster.groups.forEach((g) => {
            let hasData = false;
            for (let d = 1; d <= dim; d++) {
                const r = g.rows[d];
                if (!r)
                    continue;
                const sales = r.omzet > 0 || r.closing > 0;
                const any = sales || r.biaya !== 0;
                if (sales && d > lastDay)
                    lastDay = d;
                if (any && d > lastAny)
                    lastAny = d;
                if (any)
                    hasData = true;
            }
            if (hasData)
                present.push(g);
        });
        const variants = {};
        present.forEach((g) => {
            if (variants[g.variant])
                return;
            const rows = [];
            let sO = 0;
            let sB = 0;
            for (let d = 1; d <= 31; d++) {
                const r = g.rows[d];
                if (r && d <= dim) {
                    sO += r.omzet;
                    sB += r.biaya;
                }
            }
            for (let d = 1; d <= lastAny; d++) {
                const r = g.rows[d] || {};
                rows.push([d, r.closing || 0, r.botol || 0, r.omzet || 0, r.biaya || 0].map(r2));
            }
            variants[g.variant] = rows;
            const t = g.total;
            if (t) {
                [['omzet', sO, 'omzet'], ['biaya', sB, 'biaya marketing']].forEach((c) => {
                    if (Math.abs(c[1] - (t[c[0]] || 0)) > 1000) {
                        const vl = VARIANTS.find((v) => v.key === g.variant);
                        mWarn.push(`CRM ${vl ? vl.label : g.variant}: jumlah harian ${c[2]} berbeda Rp${Math.round(Math.abs(c[1] - (t[c[0]] || 0)))} dari baris total di sheet.`);
                    }
                });
            }
        });
        return {
            key: mo.key,
            label,
            year: mo.y,
            month: mo.m + 1,
            daysInMonth: dim,
            lastDay,
            lastAnyDay: lastAny,
            warnings: mWarn,
            variants,
        };
    })
        .filter((m) => Object.keys(m.variants).length > 0)
        .sort((x, y) => ymIndex(y.year, y.month - 1) - ymIndex(x.year, x.month - 1));
    return { fields: CRM_FIELDS, variants: VARIANTS, warnings, months };
}
/* ---------- Stores: Iklan & Varian ---------- */
function readEntities(wb) {
    const values = findSheetAoA(wb, CONFIG.SHEET_ENTITAS, false);
    let hr = -1;
    for (let i = 0; i < values.length && hr < 0; i++) {
        if (normalizeHeader((values[i] || [])[0]) === 'nama toko')
            hr = i;
    }
    if (hr < 0)
        throw new Error(`Header "Nama Toko" tidak ditemukan di sheet "${CONFIG.SHEET_ENTITAS}".`);
    const list = [];
    for (let i = hr + 1; i < values.length; i++) {
        const row = values[i] || [];
        const name = String(row[0] ?? '').trim();
        if (!name)
            continue;
        const kanal = normalizeName(row[1]);
        list.push({ name, kanal: kanal || 'lainnya', status: String(row[2] ?? '').trim() });
    }
    return list;
}
function readAdBlock(values, a, heads, kind) {
    const types = [];
    let subsidiCol = null;
    let totalCol = null;
    heads.forEach((x) => {
        let raw = String((values[a.r] || [])[x.c] ?? '').replace(/\s+/g, ' ').trim();
        let h = x.h;
        if (h.startsWith('omzet ')) {
            h = h.slice(6);
            raw = raw.slice(6).trim();
        }
        if (kind === 'cost') {
            if (h === 'biaya iklan total') {
                totalCol = x.c;
                return;
            }
            if (h.startsWith('subsidi')) {
                subsidiCol = x.c;
                return;
            }
        }
        if (!h.startsWith('iklan '))
            return;
        const rest = raw.slice(6).trim();
        if (rest)
            types.push({ key: normalizeName(rest), label: `Iklan ${rest}`, c: x.c });
    });
    const rows = {};
    let ym = null;
    let errCells = 0;
    for (let i = a.r + 1; i < values.length && i <= a.r + 40; i++) {
        const row = values[i] || [];
        const raw = row[a.c];
        const label = normalizeHeader(raw);
        if (label === 'tanggal' || label.startsWith('total'))
            break;
        const dt = parseDateCell(raw);
        if (!dt) {
            if (label)
                break;
            continue;
        }
        if (!ym)
            ym = { y: dt.y, m: dt.m };
        if (dt.y !== ym.y || dt.m !== ym.m)
            continue;
        const o = { types: {}, subsidi: 0, total: null };
        types.forEach((t) => {
            if (isErrorCell(row[t.c]))
                errCells++;
            o.types[t.key] = num(row[t.c]);
        });
        if (subsidiCol != null) {
            if (isErrorCell(row[subsidiCol]))
                errCells++;
            o.subsidi = num(row[subsidiCol]);
        }
        if (totalCol != null) {
            if (isErrorCell(row[totalCol]))
                errCells++;
            o.total = num(row[totalCol]);
        }
        rows[dt.d] = o;
    }
    return { kind, r: a.r, c: a.c, ym, types, rows, errCells };
}
function readVarBlock(values, a, end) {
    const nameRow = a.r > 0 ? values[a.r - 1] || [] : [];
    const head = values[a.r] || [];
    const groups = [];
    for (let c = a.c + 1; c < end; c++) {
        const t = normalizeHeader(nameRow[c]);
        if (!t || t.includes('kontribusi'))
            continue;
        let key = null;
        if (t.includes('femme'))
            key = 'femme';
        else if (/(^|[^a-z])(men|man)([^a-z]|$)/.test(t))
            key = 'men';
        else if (t.includes('essential'))
            key = 'essential';
        else if (t === 'total')
            key = 'total';
        if (key && !groups.some((g) => g.key === key))
            groups.push({ key, c, cols: {} });
    }
    groups.sort((x, y) => x.c - y.c);
    groups.forEach((g, i) => {
        const stop = i + 1 < groups.length ? groups[i + 1].c : end;
        for (let c = g.c; c < stop && c < g.c + 6; c++) {
            const h = normalizeHeader(head[c]);
            if (STORE_VARIANT_FIELDS.includes(h) && g.cols[h] === undefined)
                g.cols[h] = c;
        }
    });
    const lab = String(nameRow[a.c] ?? '');
    let label = null;
    for (const w of lab.split(/\s+/)) {
        const mi = monthIndex(w);
        if (mi >= 0 && !label)
            label = { m: mi, y: null, text: lab.trim() };
    }
    const ymatch = lab.match(/(\d{4})/);
    if (label && ymatch)
        label.y = +ymatch[1];
    const rows = {};
    let ym = null;
    let errCells = 0;
    for (let i = a.r + 1; i < values.length && i <= a.r + 40; i++) {
        const row = values[i] || [];
        const raw = row[a.c];
        const lbl = normalizeHeader(raw);
        if (lbl === 'tanggal' || lbl.startsWith('total'))
            break;
        let d = NaN;
        if (typeof raw === 'number')
            d = raw;
        else if (/^\d{1,2}$/.test(String(raw ?? '').trim()))
            d = parseInt(String(raw), 10);
        else {
            const dt = parseDateCell(raw);
            if (dt) {
                d = dt.d;
                if (!ym)
                    ym = { y: dt.y, m: dt.m };
            }
        }
        if (!(d >= 1 && d <= 31)) {
            if (lbl)
                break;
            continue;
        }
        const o = {};
        groups.forEach((g) => {
            o[g.key] = STORE_VARIANT_FIELDS.map((f) => {
                const col = g.cols[f];
                if (col === undefined)
                    return 0;
                if (isErrorCell(row[col]))
                    errCells++;
                return num(row[col]);
            });
        });
        rows[d] = o;
    }
    return { r: a.r, c: a.c, label, ym, rows, groups: groups.map((g) => g.key), errCells };
}
function loadStores(wb, now) {
    const entities = readEntities(wb);
    const warnings = [];
    const stores = entities.map((e, idx) => {
        let values;
        try {
            values = findSheetAoA(wb, e.name, true);
        }
        catch {
            return { id: normalizeName(e.name) || `toko_${idx + 1}`, name: e.name, kanal: e.kanal, status: e.status, cost: [], omz: [], vars: [], adMonths: [], varMonths: [] };
        }
        const anchors = findHeaders(values, (h) => h === 'tanggal');
        const cost = [];
        const omz = [];
        const vars = [];
        anchors.forEach((a) => {
            let end = (values[a.r] || []).length;
            anchors.forEach((b) => {
                if (b.r === a.r && b.c > a.c && b.c < end)
                    end = b.c;
            });
            const heads = [];
            for (let c = a.c + 1; c < end; c++) {
                heads.push({ c, h: normalizeHeader((values[a.r] || [])[c]) });
            }
            const has = (t) => heads.some((x) => x.h === t);
            const title = a.r > 0 ? normalizeHeader((values[a.r - 1] || [])[a.c]) : '';
            const hasIklan = heads.some((x) => x.h.startsWith('iklan ') || x.h.startsWith('omzet iklan '));
            if (hasIklan) {
                let kind = title.startsWith('omzet') ? 'omz' : title.startsWith('biaya') ? 'cost' : heads.some((x) => x.h.startsWith('omzet iklan ')) ? 'omz' : 'cost';
                (kind === 'omz' ? omz : cost).push(readAdBlock(values, a, heads, kind));
            }
            else if (has('biaya') && has('omzet') && has('pesanan')) {
                vars.push(readVarBlock(values, a, end));
            }
        });
        // Pair ad cost + omz by (ym)
        const adMap = {};
        cost.forEach((b) => {
            if (!b.ym)
                return;
            const key = ymKey(b.ym.y, b.ym.m);
            if (!adMap[key])
                adMap[key] = { y: b.ym.y, m: b.ym.m, key, cost: null, omz: null };
            if (!adMap[key].cost)
                adMap[key].cost = b;
        });
        omz.forEach((b) => {
            if (!b.ym)
                return;
            const key = ymKey(b.ym.y, b.ym.m);
            if (!adMap[key])
                adMap[key] = { y: b.ym.y, m: b.ym.m, key, cost: null, omz: null };
            if (!adMap[key].omz)
                adMap[key].omz = b;
        });
        const adMonths = Object.values(adMap).sort((a, b) => ymIndex(b.y, b.m) - ymIndex(a.y, a.m));
        // Assign var months
        vars.sort((a, b) => a.r - b.r || a.c - b.c);
        const votes = {};
        let anchorIdx = null;
        for (let k = 0; k < vars.length; k++) {
            const b = vars[k];
            const m = b.ym ? b.ym.m : b.label ? b.label.m : null;
            if (m == null)
                continue;
            const off = (m + k) % 12;
            votes[off] = (votes[off] || 0) + 1;
            if (b.ym && anchorIdx === null)
                anchorIdx = ymIndex(b.ym.y, b.ym.m) + k;
        }
        let bestOff = null;
        for (const oStr of Object.keys(votes)) {
            const o = Number(oStr);
            if (bestOff === null || votes[o] > votes[bestOff] || (votes[o] === votes[bestOff] && o < bestOff)) {
                bestOff = o;
            }
        }
        const topM = bestOff !== null ? bestOff : adMonths.length ? adMonths[0].m : now.getMonth();
        let topIdx = anchorIdx ?? 0;
        if (anchorIdx === null) {
            let y = adMonths.length ? adMonths[0].y : now.getFullYear();
            if (adMonths.length && topM > adMonths[0].m)
                y--;
            else if (!adMonths.length && topM > now.getMonth())
                y--;
            topIdx = ymIndex(y, topM);
        }
        const varMonths = [];
        const seenVar = {};
        vars.forEach((b, k) => {
            const idxV = b.ym ? ymIndex(b.ym.y, b.ym.m) : topIdx - k;
            const y = Math.floor(idxV / 12);
            const m = idxV % 12;
            const key = ymKey(y, m);
            if (seenVar[key])
                return;
            seenVar[key] = true;
            varMonths.push({ y, m, key, block: b });
        });
        return {
            id: normalizeName(e.name) || `toko_${idx + 1}`,
            name: e.name,
            kanal: e.kanal,
            status: e.status,
            adMonths,
            varMonths,
        };
    });
    // Build Iklan
    const typeMap = {};
    const types = [];
    const adMonthSet = {};
    stores.forEach((s) => {
        s.adMonths.forEach((am) => {
            adMonthSet[am.key] = { y: am.y, m: am.m };
            [am.cost, am.omz].forEach((b) => {
                if (b) {
                    b.types.forEach((t) => {
                        if (!typeMap[t.key]) {
                            typeMap[t.key] = t.label;
                            types.push({ key: t.key, label: t.label });
                        }
                    });
                }
            });
        });
    });
    const storeMeta = stores.map((s) => ({ id: s.id, name: s.name, kanal: s.kanal, status: s.status }));
    const adMonthList = Object.values(adMonthSet).sort((a, b) => ymIndex(b.y, b.m) - ymIndex(a.y, a.m));
    const T = types.length;
    const iklanMonths = adMonthList
        .map((mo) => {
        const meta = monthMeta(mo.y, mo.m);
        const perStore = {};
        let lastDay = 0;
        let lastAny = 0;
        stores.forEach((s) => {
            const hit = s.adMonths.find((a) => a.key === meta.key);
            if (!hit)
                return;
            const cRows = hit.cost ? hit.cost.rows : {};
            const oRows = hit.omz ? hit.omz.rows : {};
            const daySet = {};
            Object.keys(cRows).forEach((d) => { daySet[+d] = true; });
            Object.keys(oRows).forEach((d) => { daySet[+d] = true; });
            const days = Object.keys(daySet).map(Number).filter((d) => d <= meta.daysInMonth).sort((a, b) => a - b);
            let sLast = 0;
            const rows = [];
            days.forEach((d) => {
                const c = cRows[d];
                const o = oRows[d];
                const row = [d];
                let sumB = 0;
                let sumO = 0;
                types.forEach((t) => {
                    const vb = c ? c.types[t.key] || 0 : 0;
                    row.push(r2(vb));
                    sumB += vb;
                });
                const sub = c ? c.subsidi || 0 : 0;
                row.push(r2(sub));
                types.forEach((t) => {
                    const vo = o ? o.types[t.key] || 0 : 0;
                    row.push(r2(vo));
                    sumO += vo;
                });
                if (sumO > 0 || sumB !== 0 || sub !== 0)
                    sLast = d;
                if (sumO > 0 && d > lastDay)
                    lastDay = d;
                rows.push(row);
            });
            const trimmed = rows.filter((r) => r[0] <= sLast);
            if (sLast > lastAny)
                lastAny = sLast;
            if (trimmed.length)
                perStore[s.id] = trimmed;
        });
        return {
            key: meta.key,
            label: meta.label,
            year: meta.year,
            month: meta.month,
            daysInMonth: meta.daysInMonth,
            lastDay,
            lastAnyDay: Math.max(lastAny, lastDay),
            warnings: [],
            stores: perStore,
        };
    })
        .filter((m) => Object.keys(m.stores).length > 0);
    // Build Varian
    const VK = ['essential', 'men', 'femme'];
    const vrMonthSet = {};
    stores.forEach((s) => {
        s.varMonths.forEach((v) => {
            vrMonthSet[v.key] = { y: v.y, m: v.m };
        });
    });
    const vrMonthList = Object.values(vrMonthSet).sort((a, b) => ymIndex(b.y, b.m) - ymIndex(a.y, a.m));
    const varianMonths = vrMonthList
        .map((mo) => {
        const meta = monthMeta(mo.y, mo.m);
        const perStore = {};
        let lastDay = 0;
        let lastAny = 0;
        stores.forEach((s) => {
            const hit = s.varMonths.find((v) => v.key === meta.key);
            if (!hit)
                return;
            const b = hit.block;
            const days = Object.keys(b.rows).map(Number).filter((d) => d <= meta.daysInMonth).sort((a, c) => a - c);
            let sLast = 0;
            const rows = [];
            days.forEach((d) => {
                const o = b.rows[d];
                const row = [d];
                let sales = 0;
                let costSum = 0;
                VK.forEach((k) => {
                    const v = o[k] || [0, 0, 0];
                    row.push(r2(v[0]), r2(v[1]), r2(v[2]));
                    costSum += v[0];
                    sales += v[1];
                });
                if (sales > 0 || costSum > 0)
                    sLast = d;
                if (sales > 0 && d > lastDay)
                    lastDay = d;
                rows.push(row);
            });
            const trimmed = rows.filter((r) => r[0] <= sLast);
            if (sLast > lastAny)
                lastAny = sLast;
            if (trimmed.length)
                perStore[s.id] = trimmed;
        });
        return {
            key: meta.key,
            label: meta.label,
            year: meta.year,
            month: meta.month,
            daysInMonth: meta.daysInMonth,
            lastDay,
            lastAnyDay: Math.max(lastAny, lastDay),
            warnings: [],
            stores: perStore,
        };
    })
        .filter((m) => Object.keys(m.stores).length > 0);
    return {
        iklan: iklanMonths.length && T ? { types, stores: storeMeta, months: iklanMonths, warnings } : null,
        varian: varianMonths.length ? { variants: VK, fields: STORE_VARIANT_FIELDS, stores: storeMeta, months: varianMonths, warnings } : null,
    };
}
function buildEvaluationStoresFallback(storesMeta) {
    return {
        stores: storesMeta.map((s) => ({ id: s.id, name: s.name, kanal: s.kanal })),
        rows: {},
        warnings: [],
        sheet: 'Evaluasi Per Toko',
    };
}
async function fetchCodeGsPayloadFromXlsx(spreadsheetId, localTinjauan = []) {
    const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/export?format=xlsx`;
    const resp = await fetch(url, { cache: 'no-store' });
    if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} saat mengambil Google Sheet (${spreadsheetId}). Aktifkan URL Web App Apps Script jika sheet bersifat Private.`);
    }
    const buf = await resp.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', cellDates: true });
    const now = new Date();
    const out = {
        version: 3,
        generatedAt: now.toISOString(),
        sourceMode: 'xlsx-fallback',
        marketplace: null,
        akuisisi: null,
        crm: null,
        iklan: null,
        varian: null,
        errors: {},
    };
    const errors = out.errors;
    try {
        out.marketplace = buildMarketplacePayload(wb, now);
    }
    catch (e) {
        errors.marketplace = e instanceof Error ? e.message : String(e);
    }
    let akParsed = null;
    try {
        akParsed = parseAkuisisi(findSheetAoA(wb, CONFIG.SHEET_AKUISISI, true));
        out.akuisisi = buildAkuisisi(akParsed);
    }
    catch (e) {
        errors.akuisisi = e instanceof Error ? e.message : String(e);
    }
    try {
        const crmParsed = parseCrm(findSheetAoA(wb, CONFIG.SHEET_CRM, true));
        out.crm = buildCrm(crmParsed, akParsed);
    }
    catch (e) {
        errors.crm = e instanceof Error ? e.message : String(e);
    }
    let storeMetas = [];
    try {
        const st = loadStores(wb, now);
        out.iklan = st.iklan;
        out.varian = st.varian;
        const rawStores = (st.iklan?.stores || st.varian?.stores || []);
        storeMetas = rawStores.map((s) => ({
            id: s.id,
            name: s.name,
            kanal: s.kanal === 'lazada' ? 'lazada' : 'shopee',
            status: s.status || '',
        }));
    }
    catch (e) {
        errors.iklan = e instanceof Error ? e.message : String(e);
        errors.varian = errors.iklan;
    }
    out.evaluationStores = buildEvaluationStoresFallback(storeMetas);
    // Read optional "Tinjauan Produk" tab if present in spreadsheet
    let sheetTp = [];
    try {
        const tpAoA = findSheetAoA(wb, 'Tinjauan Produk', true);
        sheetTp = (0, tinjauanImporter_1.parseTinjauanProdukSheetAoA)(tpAoA, storeMetas);
    }
    catch {
        sheetTp = [];
    }
    out.tinjauanProduk = (0, tinjauanImporter_1.mergeTinjauanRecords)(sheetTp, localTinjauan);
    // Read optional "Evaluasi" tab if present in spreadsheet
    try {
        const evAoA = findSheetAoA(wb, 'Evaluasi', true);
        const items = [];
        for (let i = 1; i < evAoA.length; i++) {
            const r = evAoA[i] || [];
            if (!r[0])
                continue;
            let snap = null;
            try {
                snap = typeof r[13] === 'string' ? JSON.parse(r[13]) : r[13];
            }
            catch {
                snap = null;
            }
            items.push({
                id: String(r[0]),
                createdAt: String(r[1] || ''),
                updatedAt: String(r[2] || ''),
                version: Number(r[3] || 1),
                title: String(r[4] || ''),
                date: String(r[5] || ''),
                evaluation: String(r[6] || ''),
                result: String(r[7] || ''),
                action: String(r[8] || ''),
                author: String(r[9] || ''),
                pic: String(r[10] || ''),
                deadline: String(r[11] || ''),
                status: String(r[12] || ''),
                snapshot: snap,
            });
        }
        out.evaluasi = items;
    }
    catch {
        // ignore if sheet doesn't exist yet
    }
    return out;
}

});
window.ZymunoParsers={parseTinjauanProdukUploadFile:tpExports.parseTinjauanProdukUploadFile,parseTinjauanProdukSheetAoA:tpExports.parseTinjauanProdukSheetAoA,mergeTinjauanRecords:tpExports.mergeTinjauanRecords,parseShopeeMediaUploadFile:tpExports.parseShopeeMediaUploadFile,fileToBase64:tpExports.fileToBase64,fetchCodeGsPayloadFromXlsx:fbExports.fetchCodeGsPayloadFromXlsx};
})();