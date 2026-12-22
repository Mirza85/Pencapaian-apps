/**
 * Website Pencapaian - Overview, Marketplace, Iklan, Data Varian, Akuisisi, CRM, Estimasi
 *
 * Membaca empat sheet (isinya IMPORTRANGE) lalu mengirim datanya ke halaman web:
 *   - "Real Time Marketplace"       : omzet kotor, biaya, dan retur (Shopee + Lazada)
 *   - "Real Time Bersih All Kanal"  : omzet bersih Marketplace (kotor dikurangi retur)
 *   - "Akuisisi"                    : 3 varian berdampingan (Essential, For Men, For Femme)
 *   - "CRM"                         : 3 varian berdampingan, tanpa kolom tanggal
 *   - "Database entitas"            : daftar toko, kanal (Shopee/Lazada), dan status (Mall/Non Mall)
 *   - satu sheet per toko (namanya sama dengan di Database entitas): biaya iklan dan omzet iklan
 *     per jenis iklan, serta data varian (biaya, omzet, pesanan) per tanggal
 *
 * Semua sheet berisi blok per bulan yang ditumpuk ke bawah (bulan terbaru di atas).
 * Blok dicari lewat judul/header-nya, bukan lewat nomor baris, jadi menambah bulan baru
 * di atas tidak merusak apa pun. Sel coretan di luar blok diabaikan.
 */

const CONFIG = {
  // Kosongkan kalau script ini dibuat dari menu Extensions > Apps Script di spreadsheet-nya.
  // Isi dengan ID spreadsheet kalau script berdiri sendiri.
  SPREADSHEET_ID: '',
  SHEET_MARKETPLACE: 'Real Time Marketplace',
  SHEET_BERSIH: 'Real Time Bersih All Kanal',
  SHEET_AKUISISI: 'Akuisisi',
  SHEET_CRM: 'CRM',
  // Kolom A sampai C saja yang dibaca (Nama Toko, Kanal, Status). Kolom lain di sheet ini tidak disentuh.
  SHEET_ENTITAS: 'Database entitas',
  // Di sheet Akuisisi kolom "Total Biaya" hanya berisi biaya iklan; "Biaya Non-Iklan / Subsidi
  // Ongkir" ada di kolom terpisah dan tidak ikut dijumlahkan (begitu juga di %CAC Acq + CRM).
  // Ubah ke true kalau subsidi ongkir ingin ikut dihitung sebagai biaya Akuisisi.
  AKUISISI_INCLUDE_NON_IKLAN: false,
  SHEET_TINJAUAN: 'Tinjauan Produk',
  SHEET_SHOPEE_RETURN: 'Shopee API Return',
  SHEET_SHOPEE_ORDERS: 'Shopee API Pesanan',
  SHEET_SHOPEE_ADS: 'Shopee API Iklan',
  SHEET_SHOPEE_LIVE: 'Shopee API Live',
  SHEET_SHOPEE_VIDEO: 'Shopee API Video',
  SHEET_SHOPEE_SKU: 'Shopee API SKU',
  SHEET_USERS: 'Manajemen Akun',
  SHEET_MARKETING_ACTIVITIES: 'Aktivitas Marketing',
  SHEET_MARKETING_ACTIVITY_LOGS: 'Activity Log',
  // Opsional: isi ID folder Google Drive tujuan arsip file upload. Jika kosong, folder dibuat otomatis.
  DRIVE_FOLDER_ID: '',
  DRIVE_FOLDER_NAME: 'Zymuno - Upload Tinjauan Produk',
  // Opsional: isi kunci rahasia jika ingin membatasi panggilan JSON API dari luar.
  API_KEY: '',
  CACHE_KEY: 'pencapaian_v3_evaluasi_v3',
  CACHE_SECONDS: 300
};

// Urutan angka dalam setiap baris harian yang dikirim ke halaman web.
const FIELDS = [
  'gClosing', 'gBotol', 'gOmzet',      // kotor
  'nClosing', 'nBotol', 'nOmzet',      // bersih
  'iklan', 'platform', 'nonIklan',     // rincian biaya (null untuk bulan yang belum dirinci)
  'biaya',                             // total biaya
  'rPaket', 'rBotol', 'rValue'         // retur
];
const CHANNELS = ['total', 'shopee', 'lazada'];

const MONTHS_ID = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
                   'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
const MONTH_ALIASES = { PEBRUARI: 1, NOPEMBER: 10, AGUSTUS: 7 };

const SALES_HEADERS = {
  'closing': 'closing', 'botol': 'botol', 'total omzet': 'omzet',
  'biaya iklan': 'iklan', 'biaya platform': 'platform', 'biaya non iklan': 'nonIklan',
  'total biaya': 'biaya', 'cac': 'cac'
};
const RETUR_HEADERS = {
  'paket retur': 'paket', 'botol retur': 'botol', '% retur': 'pct', 'value retur': 'value'
};

/* ------------------------------------------------------------------ */
/* Web app                                                              */
/* ------------------------------------------------------------------ */

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getExpectedApiKey_() {
  try {
    const prop = PropertiesService.getScriptProperties().getProperty('API_SECRET_KEY');
    if (prop && String(prop).trim()) return String(prop).trim();
  } catch (_err) {
    // ignore if properties inaccessible
  }
  return String(CONFIG.API_KEY || '').trim();
}

function checkApiKey_(provided) {
  const expected = getExpectedApiKey_();
  if (expected && String(provided || '').trim() !== expected) {
    throw new Error('API Key tidak cocok.');
  }
}

function dispatchApiAction_(action, payload) {
  const act = String(action || '').trim();
  const p = payload && typeof payload === 'object' ? payload : {};

  if (act === 'ping') {
    const ss = openSpreadsheet_();
    return {
      ok: true,
      message: 'Pencapaian Zymuno API aktif',
      spreadsheetName: ss.getName(),
      tinjauanCount: getTinjauanProduk_().length,
      evaluasiCount: getEvaluations().length,
      timestamp: new Date().toISOString()
    };
  }
  if (act === 'getEvaluations' || act === 'evaluasi') {
    return { ok: true, items: getEvaluations() };
  }
  if (act === 'getTinjauanProduk' || act === 'tinjauan') {
    return { ok: true, items: getTinjauanProduk_() };
  }
  if (act === 'getAllData' || act === 'all') {
    const force = p.force === true || p.force === '1' || p.force === 'true';
    const data = getAllData(force);
    data.ok = true;
    data.tinjauanProduk = getTinjauanProduk_();
    data.evaluasi = getEvaluations();
    return data;
  }
  if (act === 'saveEvaluation') {
    return { ok: true, item: saveEvaluation(p.evaluation || p) };
  }
  if (act === 'updateEvaluationStatus') {
    return { ok: true, item: updateEvaluationStatus_(p.id, p.status) };
  }
  if (act === 'saveTinjauanProduk') {
    return saveTinjauanProduk_(p);
  }
  if (act === 'getShopeeArchive') {
    return getShopeeArchive_(p);
  }
  if (act === 'saveShopeeArchive') {
    return saveShopeeArchive_(p);
  }
  if (act === 'getAuthUsers') {
    return getAuthUsers_();
  }
  if (act === 'syncAuthUsers') {
    return syncAuthUsers_(p);
  }
  if (act === 'getMarketingActivities') {
    return getMarketingActivities_();
  }
  if (act === 'syncMarketingActivities') {
    return syncMarketingActivities_(p);
  }
  if (act === 'getMarketingActivityLogs') {
    return getMarketingActivityLogs_();
  }
  if (act === 'syncMarketingActivityLogs') {
    return syncMarketingActivityLogs_(p);
  }
  throw new Error('Action tidak dikenal: ' + act);
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  if (params.action || params.mode === 'json') {
    try {
      checkApiKey_(params.apiKey);
      return jsonOut_(dispatchApiAction_(params.action || 'all', params));
    } catch (err) {
      return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
    }
  }
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Pencapaian')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    checkApiKey_(body.apiKey);
    const payload = body.payload && typeof body.payload === 'object' ? body.payload : body;
    return jsonOut_(dispatchApiAction_(body.action || '', payload));
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/**
 * Dipanggil dari halaman web. force = true melewati cache (tombol "Muat ulang").
 * Setiap kanal dibaca terpisah: kalau satu sheet bermasalah, kanal lain tetap tampil dan
 * pesan kesalahannya ada di payload.errors.
 */
function getAllData(force) {
  if (!force) {
    const hit = cacheGet_(CONFIG.CACHE_KEY);
    if (hit) return JSON.parse(hit);
  }
  const payload = loadAll_();
  try {
    cachePut_(CONFIG.CACHE_KEY, JSON.stringify(payload), CONFIG.CACHE_SECONDS);
  } catch (err) {
    // Cache hanya mempercepat; kalau gagal, data tetap dikirim.
  }
  return payload;
}

/** Nama lama (versi 1) dipertahankan supaya index.html lama tetap jalan. */
function getMarketplaceData(force) {
  const all = getAllData(force);
  if (!all.marketplace) throw new Error(all.errors.marketplace || 'Data Marketplace kosong.');
  return all.marketplace;
}

/** Jalankan dari editor Apps Script untuk memeriksa hasil baca sheet (lihat menu Execution log). */
function debugAll() {
  const p = loadAll_();
  Object.keys(p.errors).forEach(function (k) { Logger.log('KESALAHAN %s: %s', k, p.errors[k]); });
  if (p.marketplace) p.marketplace.months.forEach(function (m) {
    const total = m.days.reduce(function (s, row) { return s + row[1][FIELDS.indexOf('gOmzet')]; }, 0);
    Logger.log('MARKETPLACE %s | terisi sampai tgl %s dari %s | rincian biaya: %s | omzet kotor: %s | peringatan: %s',
      m.label, m.lastDay, m.daysInMonth, m.breakdown, total, m.warnings.join(' / ') || '-');
  });
  if (p.akuisisi) p.akuisisi.months.forEach(function (m) {
    Object.keys(m.variants).forEach(function (v) {
      const rows = m.variants[v];
      const sum = function (f) { return rows.reduce(function (s, r) { return s + r[1 + AK_FIELDS.indexOf(f)]; }, 0); };
      Logger.log('AKUISISI %s %s | tgl %s | biaya %s | omzet kotor %s | omzet bersih %s',
        m.label, v, m.lastDay, Math.round(sum('biaya')), Math.round(sum('gOmzet')), Math.round(sum('nOmzet')));
    });
    if (m.warnings.length) Logger.log('AKUISISI %s peringatan: %s', m.label, m.warnings.join(' / '));
  });
  if (p.crm) p.crm.months.forEach(function (m) {
    Object.keys(m.variants).forEach(function (v) {
      const rows = m.variants[v];
      const sum = function (f) { return rows.reduce(function (s, r) { return s + r[1 + CRM_FIELDS.indexOf(f)]; }, 0); };
      Logger.log('CRM %s %s | tgl %s | omzet %s | biaya %s', m.label, v, m.lastDay, Math.round(sum('omzet')), Math.round(sum('biaya')));
    });
    if (m.warnings.length) Logger.log('CRM %s peringatan: %s', m.label, m.warnings.join(' / '));
  });
  if (p.iklan) p.iklan.months.forEach(function (m) {
    let b = 0, o = 0;
    Object.keys(m.stores).forEach(function (id) {
      m.stores[id].forEach(function (r) {
        const T = p.iklan.types.length;
        for (let i = 0; i <= T; i++) b += r[1 + i];            // biaya per jenis + subsidi
        for (let i = 0; i < T; i++) o += r[2 + T + i];
      });
    });
    Logger.log('Iklan %s: biaya %s, omzet iklan (dijumlah per jenis) %s', m.key, Math.round(b), Math.round(o));
  });
  if (p.varian) p.varian.months.forEach(function (m) {
    let o = 0;
    Object.keys(m.stores).forEach(function (id) { m.stores[id].forEach(function (r) { o += r[2] + r[5] + r[8]; }); });
    Logger.log('Varian %s: omzet %s (%s toko)', m.key, Math.round(o), Object.keys(m.stores).length);
  });
}

/* ------------------------------------------------------------------ */
/* Membaca sheet                                                        */
/* ------------------------------------------------------------------ */

/** Jalankan sekali dari editor Apps Script untuk menyetujui izin SpreadsheetApp & DriveApp sekaligus. */
function authorizePermissions() {
  const ss = openSpreadsheet_();
  const folder = getOrCreateDriveFolder_();
  Logger.log('OK: Spreadsheet "%s" | Drive Folder "%s"', ss.getName(), folder.getUrl());
}

function openSpreadsheet_() {
  const ss = CONFIG.SPREADSHEET_ID
    ? SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Spreadsheet tidak ditemukan. Jika script berdiri sendiri (standalone), isi CONFIG.SPREADSHEET_ID.');
  }
  return ss;
}

function loadAll_() {
  const ss = openSpreadsheet_();
  const now = new Date();
  const out = { version: 3, generatedAt: now.toISOString(), marketplace: null, akuisisi: null, crm: null, iklan: null, varian: null, errors: {} };
  const fail = function (key, err) { out.errors[key] = String(err && err.message ? err.message : err); };

  try { out.marketplace = loadMarketplacePayload_(ss); } catch (err) { fail('marketplace', err); }

  let ak = null;
  try {
    ak = parseAkuisisi_(readValues_(findSheet_(ss, CONFIG.SHEET_AKUISISI), ss.getSpreadsheetTimeZone()));
    out.akuisisi = buildAkuisisi_(ak);
  } catch (err) { fail('akuisisi', err); }

  try {
    const crm = parseCrm_(readValues_(findSheet_(ss, CONFIG.SHEET_CRM), ss.getSpreadsheetTimeZone()));
    out.crm = buildCrm_(crm, ak);
  } catch (err) { fail('crm', err); }

  try {
    const st = loadStores_(ss, now);
    out.iklan = st.iklan;
    out.varian = st.varian;
    if (!st.iklan) fail('iklan', st.errorIklan || 'Data iklan kosong.');
    if (!st.varian) fail('varian', st.errorVarian || 'Data varian kosong.');
  } catch (err) { fail('iklan', err); fail('varian', err); }

  try { out.evaluationStores = loadEvaluationStores_(ss); } catch (err) { fail('evaluationStores', err); }

  if (!out.marketplace && !out.akuisisi && !out.crm && !out.iklan && !out.varian) {
    throw new Error(out.errors.marketplace || out.errors.akuisisi || out.errors.crm || out.errors.iklan);
  }
  return out;
}

function loadMarketplacePayload_(ss) {
  ss = ss || openSpreadsheet_();
  const mpSheet = findSheet_(ss, CONFIG.SHEET_MARKETPLACE);
  const bsSheet = findSheet_(ss, CONFIG.SHEET_BERSIH);

  const mpBlocks = parseBlocks_(mpSheet.getDataRange().getValues());
  if (!mpBlocks.length) {
    throw new Error('Tidak ada blok bulan di sheet "' + mpSheet.getName() + '". ' +
      'Cek apakah IMPORTRANGE sudah terisi dan akses ke spreadsheet sumber sudah di-Allow.');
  }
  const bsBlocks = bsSheet ? parseBlocks_(bsSheet.getDataRange().getValues()) : [];
  return buildPayload_(mpBlocks, bsBlocks, new Date());
}

function findSheet_(ss, wanted) {
  const target = normalizeName_(wanted);
  const sheets = ss.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    if (normalizeName_(sheets[i].getName()) === target) return sheets[i];
  }
  throw new Error('Sheet "' + wanted + '" tidak ditemukan. Sheet yang ada: ' +
    sheets.map(function (s) { return s.getName(); }).join(', '));
}

function normalizeName_(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeHeader_(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();
}

function monthIndex_(v) {
  const s = String(v == null ? '' : v).trim().toUpperCase();
  if (!s) return -1;
  const i = MONTHS_ID.indexOf(s);
  if (i >= 0) return i;
  return Object.prototype.hasOwnProperty.call(MONTH_ALIASES, s) ? MONTH_ALIASES[s] : -1;
}

function num_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim())) return parseFloat(v);
  return 0;   // kosong, #REF!, #N/A, teks
}

/** Mencari semua blok bulan dalam satu sheet. */
function parseBlocks_(values) {
  const blocks = [];
  for (let r = 0; r < values.length - 2; r++) {
    const row = values[r];
    const mIdx = monthIndex_(row[0]);
    if (mIdx < 0 || String(row[1]).trim().toUpperCase().indexOf('TOTAL') !== 0) continue;
    const head = values[r + 1];
    if (String(head[0]).trim().toUpperCase() !== 'TGL') continue;

    const groups = readGroups_(row, head);
    const days = {};
    for (let i = r + 2; i < values.length; i++) {
      const cell = values[i][0];
      const text = String(cell == null ? '' : cell).trim().toUpperCase();
      if (text === 'TOTAL' || monthIndex_(cell) >= 0) break;
      const d = Number(cell);
      if (cell !== '' && Number.isInteger(d) && d >= 1 && d <= 31) days[d] = readRow_(values[i], groups);
    }
    blocks.push({
      monthIdx: mIdx,
      days: days,
      breakdown: groups.some(function (g) { return g.kind === 'sales' && g.cols.iklan !== undefined; })
    });
  }
  return blocks;
}

/** Baris judul bulan menandai awal tiap kelompok kolom (TOTAL, SHOPEE, LAZADA, retur ...). */
function readGroups_(groupRow, headRow) {
  const starts = [];
  for (let c = 1; c < groupRow.length; c++) {
    const label = String(groupRow[c] == null ? '' : groupRow[c]).trim().toUpperCase();
    if (label) starts.push({ col: c, label: label });
  }
  let lastCol = headRow.length - 1;
  while (lastCol > 0 && String(headRow[lastCol]).trim() === '') lastCol--;

  return starts.map(function (g, i) {
    const end = i + 1 < starts.length ? starts[i + 1].col - 1 : lastCol;
    const kind = g.label.indexOf('RETUR') >= 0 ? 'retur' : 'sales';
    const channel = g.label.indexOf('SHOPEE') >= 0 ? 'shopee' : (g.label.indexOf('LAZADA') >= 0 ? 'lazada' : 'total');
    const map = kind === 'retur' ? RETUR_HEADERS : SALES_HEADERS;
    const cols = {};
    for (let c = g.col; c <= end; c++) {
      const field = map[normalizeHeader_(headRow[c])];
      if (field && cols[field] === undefined) cols[field] = c;
    }
    return { kind: kind, channel: channel, cols: cols };
  });
}

function readRow_(row, groups) {
  const out = { sales: {}, retur: {} };
  groups.forEach(function (g) {
    const o = {};
    Object.keys(g.cols).forEach(function (f) { o[f] = num_(row[g.cols[f]]); });
    out[g.kind][g.channel] = o;
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* Menyusun data untuk halaman web                                      */
/* ------------------------------------------------------------------ */

/**
 * Blok disusun dari bulan terbaru ke terlama. Tahun tidak tertulis di sheet,
 * jadi diturunkan: blok teratas = bulan berjalan (atau tahun lalu kalau bulannya
 * lebih besar dari bulan sekarang), lalu mundur setiap nomor bulan naik.
 */
function assignYears_(blocks, now) {
  let year = now.getFullYear();
  if (blocks.length && blocks[0].monthIdx > now.getMonth()) year--;
  blocks.forEach(function (b, i) {
    if (i > 0 && b.monthIdx > blocks[i - 1].monthIdx) year--;
    b.year = year;
    b.key = year + '-' + (b.monthIdx < 9 ? '0' : '') + (b.monthIdx + 1);
  });
}

function buildPayload_(mpBlocks, bsBlocks, now) {
  assignYears_(mpBlocks, now);
  assignYears_(bsBlocks, now);
  const bsByKey = {};
  bsBlocks.forEach(function (b) { bsByKey[b.key] = b; });
  return {
    fields: FIELDS,
    channels: CHANNELS,
    generatedAt: now.toISOString(),
    months: mpBlocks.map(function (mp) { return buildMonth_(mp, bsByKey[mp.key]); })
  };
}

function buildMonth_(mp, bs) {
  const daysInMonth = new Date(mp.year, mp.monthIdx + 1, 0).getDate();
  const warnings = [];
  const label = titleCase_(MONTHS_ID[mp.monthIdx]) + ' ' + mp.year;

  // Hari yang belum diisi tercatat 0 di sheet.
  // lastDay    = hari terakhir yang sudah punya penjualan.
  // lastAnyDay = hari terakhir yang punya isi apa pun. Hari berjalan biasanya sudah ada biaya
  //              (sebagian) sebelum penjualannya masuk, dan biaya itu ikut di baris TOTAL sheet,
  //              jadi hari tersebut tetap dikirim supaya angka bulanan sama dengan sheet.
  const dayNumbers = Object.keys(mp.days).map(Number).filter(function (d) { return d <= daysInMonth; })
    .sort(function (a, b) { return a - b; });
  let lastDay = 0, lastAnyDay = 0;
  dayNumbers.forEach(function (d) {
    const t = mp.days[d].sales.total || {};
    const hasSales = num_(t.omzet) > 0 || num_(t.closing) > 0;
    const hasAny = hasSales || num_(t.biaya) !== 0 || num_(t.iklan) !== 0 ||
      num_(t.platform) !== 0 || num_(t.nonIklan) !== 0 || CHANNELS.some(function (ch) {
      const ret = mp.days[d].retur[ch] || {};
      return num_(ret.value) !== 0 || num_(ret.paket) !== 0 || num_(ret.botol) !== 0;
    });
    if (hasSales) lastDay = d;
    if (hasAny) lastAnyDay = d;
  });

  let sheetNet = 0, calcNet = 0;
  const days = dayNumbers.filter(function (d) { return d <= lastAnyDay; }).map(function (d) {
    const row = [d];
    CHANNELS.forEach(function (ch) {
      row.push(rowArray_(mp.days[d], bs && bs.days[d], ch, mp.breakdown));
    });
    const t = mp.days[d];
    const bt = bs && bs.days[d] && bs.days[d].sales.total;
    if (bt) {
      sheetNet += num_(bt.omzet);
      calcNet += ((t.sales.total || {}).omzet || 0) - ((t.retur.total || {}).value || 0);
    }
    return row;
  });

  if (!bs) {
    warnings.push('Sheet bersih tidak punya blok untuk ' + label + '. Omzet bersih dihitung dari omzet kotor dikurangi retur.');
  } else if (Math.abs(sheetNet - calcNet) > 1000) {
    warnings.push('Omzet bersih di sheet bersih berbeda Rp' + Math.round(Math.abs(sheetNet - calcNet)) +
      ' dari omzet kotor dikurangi retur di sheet Marketplace. Yang ditampilkan mengikuti sheet bersih.');
  }

  return {
    key: mp.key,
    label: label,
    year: mp.year,
    month: mp.monthIdx + 1,
    daysInMonth: daysInMonth,
    lastDay: lastDay,
    breakdown: mp.breakdown,
    warnings: warnings,
    days: days
  };
}

function rowArray_(m, b, ch, breakdown) {
  const s = m.sales[ch] || {};
  const r = m.retur[ch] || {};
  const n = b && b.sales[ch];
  const bsFilled = !!n && (num_(n.omzet) > 0 || num_(n.closing) > 0);

  const gOmzet = s.omzet || 0, gClosing = s.closing || 0, gBotol = s.botol || 0;
  const rValue = r.value || 0, rPaket = r.paket || 0, rBotol = r.botol || 0;

  const out = [
    gClosing, gBotol, gOmzet,
    bsFilled ? (n.closing || 0) : gClosing - rPaket,
    bsFilled ? (n.botol || 0) : gBotol - rBotol,
    bsFilled ? (n.omzet || 0) : gOmzet - rValue,
    breakdown ? (s.iklan || 0) : null,
    breakdown ? (s.platform || 0) : null,
    breakdown ? (s.nonIklan || 0) : null,
    s.biaya || 0,
    rPaket, rBotol, rValue
  ];
  return out.map(function (v) { return v === null ? null : Math.round(v * 100) / 100; });
}

function titleCase_(s) {
  return s.charAt(0) + s.slice(1).toLowerCase();
}

/* ------------------------------------------------------------------ */
/* Akuisisi & CRM                                                       */
/* ------------------------------------------------------------------ */

const VARIANTS = [
  { key: 'essential', label: 'Essential' },
  { key: 'men', label: 'For Men' },
  { key: 'femme', label: 'For Femme' }
];
// Urutan angka tiap baris harian: [tanggal, ...AK_FIELDS] dan [tanggal, ...CRM_FIELDS]
const AK_FIELDS = ['biaya', 'iklan', 'nonIklan', 'gOmzet', 'nOmzet', 'lead', 'closing', 'botol', 'rPaket', 'rBotol'];
const CRM_FIELDS = ['closing', 'botol', 'omzet', 'biaya'];

function isDate_(v) { return Object.prototype.toString.call(v) === '[object Date]'; }

/** Sel tanggal bisa berupa teks "Kamis, 22 Oktober 2026", tanggal sungguhan, atau "2026-10-22". */
function parseDateCell_(v) {
  if (v == null || v === '') return null;
  if (isDate_(v)) return isNaN(v.getTime()) ? null : { y: v.getFullYear(), m: v.getMonth(), d: v.getDate() };
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return { y: +m[1], m: +m[2] - 1, d: +m[3] };
  m = s.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (m) {
    const mi = monthIndex_(m[2]);
    if (mi >= 0) return { y: +m[3], m: mi, d: +m[1] };
  }
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return { y: +m[3], m: +m[2] - 1, d: +m[1] };
  return null;
}

/** Membaca seluruh sheet; sel tanggal diubah jadi teks yyyy-MM-dd sesuai zona waktu spreadsheet. */
function readValues_(sheet, tz) {
  return sheet.getDataRange().getValues().map(function (row) {
    return row.map(function (v) { return isDate_(v) ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : v; });
  });
}

function findHeaders_(values, test) {
  const out = [];
  for (let r = 0; r < values.length; r++) {
    const row = values[r];
    for (let c = 0; c < row.length; c++) {
      if (typeof row[c] === 'string' && test(normalizeHeader_(row[c]))) out.push({ r: r, c: c });
    }
  }
  out.sort(function (a, b) { return a.r - b.r || a.c - b.c; });
  return out;
}

/**
 * Label varian ("Zymuno Essential", "Zymuno For Men", "Zymuno For Femme") beserta kolomnya. Dicari di seluruh
 * sheet, bukan hanya baris teratas, supaya tetap terbaca walau baris label bergeser ke bawah saat bulan
 * baru ditambahkan di atas. Tulisan "ZYMUNO" saja (judul blok) tidak dihitung karena tidak menyebut varian.
 */
function variantLabels_(values) {
  const labels = [], seen = {};
  for (let r = 0; r < values.length; r++) {
    const row = values[r];
    for (let c = 0; c < row.length; c++) {
      const v = row[c];
      if (typeof v !== 'string' || v.length > 40) continue;
      const t = v.toUpperCase();
      if (t.indexOf('ZYMUNO') < 0) continue;
      const key = t.indexOf('FEMME') >= 0 ? 'femme' : (t.indexOf('MEN') >= 0 ? 'men' : (t.indexOf('ESSENTIAL') >= 0 ? 'essential' : null));
      if (!key || seen[c + '|' + key]) continue;
      seen[c + '|' + key] = true;
      labels.push({ c: c, key: key });
    }
  }
  return labels;
}

/**
 * Setiap varian punya kelompok kolomnya sendiri (kolom awal = kolom header "Hari, Tanggal" /
 * "Total Closing"). Varian ditentukan dari label terdekat di sebelah kiri-atas kolom itu.
 */
function groupLayout_(values, headers) {
  const starts = [];
  headers.forEach(function (h) { if (starts.indexOf(h.c) < 0) starts.push(h.c); });
  starts.sort(function (a, b) { return a - b; });
  let width = 0;
  values.forEach(function (row) { if (row.length > width) width = row.length; });
  const labels = variantLabels_(values);
  const layout = {};
  starts.forEach(function (c, i) {
    let best = null;
    labels.forEach(function (l) { if (l.c <= c && (!best || l.c >= best.c)) best = l; });
    layout[c] = {
      start: c,
      end: i + 1 < starts.length ? starts[i + 1] - 1 : width - 1,
      variant: best ? best.key : VARIANTS[Math.min(i, VARIANTS.length - 1)].key
    };
  });
  return layout;
}

function readCols_(row, cols) {
  const o = {};
  Object.keys(cols).forEach(function (f) { o[f] = num_(row[cols[f]]); });
  return o;
}

function ymKey_(y, m) { return y + '-' + (m < 9 ? '0' : '') + (m + 1); }
function ymIndex_(y, m) { return y * 12 + m; }

/* ---------- Akuisisi ---------- */

function akField_(h) {
  if (/non.?iklan/.test(h)) return 'nonIklan';
  if (/^biaya iklan/.test(h)) return 'iklan';
  if (/^total biaya/.test(h)) return 'biayaSheet';
  if (/^est\.? ?om[sz]et/.test(h)) return 'nOmzet';
  if (/^om[sz]et$/.test(h)) return 'gOmzet';
  if (/^total lead/.test(h)) return 'lead';
  if (/^total closing/.test(h)) return 'closing';
  if (/^total botol/.test(h)) return 'botol';
  if (/^paket retur/.test(h)) return 'rPaket';
  if (/^botol retur/.test(h)) return 'rBotol';
  return null;
}

function readAkuisisiGroup_(values, hr, g) {
  const head = values[hr];
  const cols = {};
  for (let c = g.start; c <= g.end; c++) {
    const f = akField_(normalizeHeader_(head[c]));
    if (f && cols[f] === undefined) cols[f] = c;
  }
  const rows = {};
  let ym = null, total = null, ignored = 0;
  for (let i = hr + 1; i < values.length && i <= hr + 40; i++) {
    const row = values[i];
    const label = normalizeHeader_(row[g.start]);
    if (label.indexOf('total') >= 0) { total = readCols_(row, cols); break; }
    if (label.indexOf('hari') === 0) break;
    const dt = parseDateCell_(row[g.start]);
    if (!dt) continue;                       // baris tanggal ke-31 di bulan 30 hari dibiarkan kosong
    if (!ym) ym = { y: dt.y, m: dt.m };
    if (dt.y !== ym.y || dt.m !== ym.m) { ignored++; continue; }
    rows[dt.d] = readCols_(row, cols);
  }
  if (!ym) return null;
  return { y: ym.y, m: ym.m, rows: rows, total: total, ignored: ignored };
}

function parseAkuisisi_(values) {
  const headers = findHeaders_(values, function (h) { return h.indexOf('hari') === 0 && h.indexOf('tanggal') > 0; });
  if (!headers.length) {
    throw new Error('Header "Hari, Tanggal" tidak ditemukan di sheet "' + CONFIG.SHEET_AKUISISI + '". ' +
      'Cek apakah IMPORTRANGE sudah terisi dan akses ke spreadsheet sumber sudah di-Allow.');
  }
  const layout = groupLayout_(values, headers);
  const months = {}, order = [], warnings = [];
  headers.forEach(function (h) {
    const g = layout[h.c];
    const grp = readAkuisisiGroup_(values, h.r, g);
    if (!grp) return;
    const key = ymKey_(grp.y, grp.m);
    let mo = months[key];
    if (!mo) { mo = months[key] = { key: key, y: grp.y, m: grp.m, variants: {} }; order.push(key); }
    if (mo.variants[g.variant]) {
      warnings.push('Ada dua blok ' + g.variant + ' untuk ' + key + ' di sheet Akuisisi; yang dipakai blok paling atas.');
      return;
    }
    mo.variants[g.variant] = grp;
  });
  return { months: months, order: order, warnings: warnings };
}

function buildAkuisisi_(parsed) {
  const list = Object.keys(parsed.months).map(function (k) { return parsed.months[k]; })
    .sort(function (a, b) { return ymIndex_(b.y, b.m) - ymIndex_(a.y, a.m); });

  const months = list.map(function (mo) {
    const dim = new Date(mo.y, mo.m + 1, 0).getDate();
    const label = titleCase_(MONTHS_ID[mo.m]) + ' ' + mo.y;
    const warnings = [];
    let lastDay = 0, lastAny = 0;
    const present = [];

    VARIANTS.forEach(function (vr) {
      const v = mo.variants[vr.key];
      if (!v) return;
      let hasData = false;
      for (let d = 1; d <= dim; d++) {
        const r = v.rows[d];
        if (!r) continue;
        const sales = r.gOmzet > 0 || r.closing > 0;
        const any = sales || r.iklan !== 0 || r.nonIklan !== 0 || r.lead !== 0;
        if (sales && d > lastDay) lastDay = d;
        if (any && d > lastAny) lastAny = d;
        if (any) hasData = true;
      }
      if (hasData) present.push(vr);
    });

    const variants = {};
    present.forEach(function (vr) {
      const v = mo.variants[vr.key];
      const rows = [];
      let sIklan = 0, sG = 0, sN = 0;
      for (let d = 1; d <= dim; d++) {
        const r = v.rows[d];
        if (!r) continue;
        sIklan += r.iklan; sG += r.gOmzet; sN += r.nOmzet;
      }
      for (let d = 1; d <= lastAny; d++) {
        const r = v.rows[d] || {};
        const iklan = r.iklan || 0, non = r.nonIklan || 0, g = r.gOmzet || 0;
        // Est. Omset Real kosong padahal ada penjualan = retur belum diketahui, pakai omzet kotor.
        const n = (r.nOmzet || 0) > 0 ? r.nOmzet : g;
        rows.push([d, iklan + (CONFIG.AKUISISI_INCLUDE_NON_IKLAN ? non : 0), iklan, non, g, n,
          r.lead || 0, r.closing || 0, r.botol || 0, r.rPaket || 0, r.rBotol || 0]
          .map(function (x) { return Math.round(x * 100) / 100; }));
      }
      variants[vr.key] = rows;

      const t = v.total;
      if (t) {
        [['iklan', sIklan, 'biaya iklan'], ['gOmzet', sG, 'omzet'], ['nOmzet', sN, 'Est. Omset Real']].forEach(function (c) {
          if (Math.abs(c[1] - t[c[0]]) > 1000) {
            warnings.push('Akuisisi ' + vr.label + ': jumlah harian ' + c[2] + ' berbeda Rp' +
              Math.round(Math.abs(c[1] - t[c[0]])) + ' dari baris GRAND TOTAL di sheet.');
          }
        });
      }
    });
    if (!present.length) warnings.push('Belum ada data Akuisisi untuk ' + label + '.');

    return { key: mo.key, label: label, year: mo.y, month: mo.m + 1, daysInMonth: dim,
      lastDay: lastDay, lastAnyDay: lastAny, warnings: warnings, variants: variants };
  }).filter(function (m) { return Object.keys(m.variants).length > 0; });

  return {
    fields: AK_FIELDS,
    variants: VARIANTS,
    includesNonIklan: !!CONFIG.AKUISISI_INCLUDE_NON_IKLAN,
    warnings: parsed.warnings,
    months: months
  };
}

/* ---------- CRM ---------- */

function crmField_(h) {
  if (h === 'total closing') return 'closing';
  if (h === 'total botol') return 'botol';
  if (h === 'omzet') return 'omzet';
  if (/^omzet acq/.test(h)) return 'acq';
  if (/^biaya marketing/.test(h)) return 'biaya';
  return null;
}

function readCrmGroup_(values, hr, g) {
  const head = values[hr];
  const cols = {};
  for (let c = g.start; c <= g.end; c++) {
    const f = crmField_(normalizeHeader_(head[c]));
    if (f && cols[f] === undefined) cols[f] = c;
  }
  // Sheet CRM tidak punya kolom tanggal: 31 baris di bawah header = tanggal 1..31, lalu baris total.
  const rows = {};
  for (let d = 1; d <= 31; d++) {
    const row = values[hr + d];
    if (!row) break;
    rows[d] = readCols_(row, cols);
  }
  const totalRow = values[hr + 32];
  return { variant: g.variant, rows: rows, total: totalRow ? readCols_(totalRow, cols) : null };
}

function parseCrm_(values) {
  const headers = findHeaders_(values, function (h) { return h === 'total closing'; });
  if (!headers.length) {
    throw new Error('Header "Total Closing" tidak ditemukan di sheet "' + CONFIG.SHEET_CRM + '". ' +
      'Cek apakah IMPORTRANGE sudah terisi dan akses ke spreadsheet sumber sudah di-Allow.');
  }
  const layout = groupLayout_(values, headers);
  const clusters = [];
  headers.forEach(function (h) {
    const last = clusters[clusters.length - 1];
    const grp = readCrmGroup_(values, h.r, layout[h.c]);
    // Header varian dalam satu blok bisa bergeser satu-dua baris, jadi dikelompokkan berdasarkan jarak.
    if (last && h.r - last.r0 <= 3) last.groups.push(grp);
    else clusters.push({ r0: h.r, groups: [grp] });
  });
  return { clusters: clusters };
}

/**
 * Blok CRM tidak bertuliskan bulan. Bulannya diambil dari urutan blok di sheet Akuisisi (strukturnya
 * kembar), lalu diperiksa: "Omzet Acq + CRM" harian harus = omzet CRM + omzet Akuisisi di tanggal
 * yang sama. Kalau tidak cocok, dicari bulan Akuisisi lain yang cocok.
 */
function crmMatch_(cluster, mo) {
  let ok = 0, total = 0;
  cluster.groups.forEach(function (g) {
    const av = mo.variants[g.variant];
    if (!av) return;
    for (let d = 1; d <= 31; d++) {
      const r = g.rows[d];
      if (!r || !(r.acq > 0)) continue;
      total++;
      const a = av.rows[d] || {};
      if (Math.abs(r.acq - (r.omzet + (a.nOmzet || 0))) < 2 || Math.abs(r.acq - (r.omzet + (a.gOmzet || 0))) < 2) ok++;
    }
  });
  return { ok: ok, total: total };
}

function assignCrmMonths_(clusters, ak) {
  const warnings = [];
  const akMonths = ak ? ak.order.map(function (k) { return ak.months[k]; }) : [];
  const byKey = {};
  akMonths.forEach(function (m) { byKey[m.key] = m; });
  const n = clusters.length;
  const asg = [];
  for (let i = 0; i < n; i++) asg.push(null);
  const taken = {};

  // Tahap 1: blok yang angkanya cocok dengan omzet Akuisisi suatu bulan langsung dipasangkan ke bulan itu,
  // berapa pun posisinya. Jadi bulan baru yang sudah ada di CRM tetapi belum di Akuisisi (atau sebaliknya)
  // tidak menggeser bulan lainnya.
  const cand = [];
  clusters.forEach(function (cl, k) {
    akMonths.forEach(function (m) {
      const sc = crmMatch_(cl, m);
      if (sc.total >= 3 && sc.ok / sc.total >= 0.8) cand.push({ k: k, m: m, r: sc.ok / sc.total, t: sc.total });
    });
  });
  cand.sort(function (a, b) { return b.r - a.r || b.t - a.t || a.k - b.k; });
  cand.forEach(function (c) {
    if (asg[c.k] || taken[c.m.key]) return;
    asg[c.k] = { mo: c.m, proven: true };
    taken[c.m.key] = true;
  });

  // Tahap 2: blok tanpa bukti (bulan baru dengan data masih sedikit, atau belum ada di Akuisisi)
  // dihitung dari blok bertanda bukti terdekat; blok CRM berurutan satu per bulan, terbaru di atas.
  const out = [];
  for (let k = 0; k < n; k++) {
    if (asg[k]) { out.push({ cluster: clusters[k], mo: asg[k].mo }); continue; }
    let idx = null, j;
    for (j = k + 1; j < n && idx === null; j++) if (asg[j] && asg[j].proven) idx = ymIndex_(asg[j].mo.y, asg[j].mo.m) + (j - k);
    for (j = k - 1; j >= 0 && idx === null; j--) if (asg[j] && asg[j].proven) idx = ymIndex_(asg[j].mo.y, asg[j].mo.m) - (k - j);
    if (idx === null && akMonths.length) idx = ymIndex_(akMonths[0].y, akMonths[0].m) - k;   // tidak ada bukti sama sekali: ikut urutan
    if (idx === null) continue;
    const y = Math.floor(idx / 12), m = idx % 12, key = ymKey_(y, m);
    if (taken[key]) {
      warnings.push('Blok CRM ke-' + (k + 1) + ' dari atas diabaikan: bulannya (' + key + ') sudah dipakai blok lain. Cek urutan blok di sheet CRM.');
      continue;
    }
    taken[key] = true;
    const known = byKey[key] || null;
    if (!known) {
      warnings.push('Blok CRM ke-' + (k + 1) + ' tidak punya padanan di sheet Akuisisi; diasumsikan bulan ' + key + '.');
    } else if (crmMatch_(clusters[k], known).total >= 3) {
      warnings.push('Blok CRM ke-' + (k + 1) + ' dari atas dicocokkan ke ' + key +
        ' menurut urutan, tetapi "Omzet Acq + CRM" tidak cocok dengan omzet Akuisisi bulan itu. Cek sheet CRM.');
    }
    out.push({ cluster: clusters[k], mo: known || { key: key, y: y, m: m } });
  }
  return { list: out, warnings: warnings };
}

function buildCrm_(parsed, ak) {
  const assigned = assignCrmMonths_(parsed.clusters, ak);
  const warnings = assigned.warnings.slice();

  const months = assigned.list.map(function (a) {
    const mo = a.mo, dim = new Date(mo.y, mo.m + 1, 0).getDate();
    const label = titleCase_(MONTHS_ID[mo.m]) + ' ' + mo.y;
    const mWarn = [];
    let lastDay = 0, lastAny = 0;
    const present = [];

    a.cluster.groups.forEach(function (g) {
      let hasData = false;
      for (let d = 1; d <= dim; d++) {
        const r = g.rows[d];
        if (!r) continue;
        const sales = r.omzet > 0 || r.closing > 0;
        const any = sales || r.biaya !== 0;
        if (sales && d > lastDay) lastDay = d;
        if (any && d > lastAny) lastAny = d;
        if (any) hasData = true;
      }
      if (hasData) present.push(g);
    });

    const variants = {};
    present.forEach(function (g) {
      if (variants[g.variant]) return;
      const rows = [];
      let sC = 0, sO = 0, sB = 0;
      for (let d = 1; d <= 31; d++) { const r = g.rows[d]; if (r && d <= dim) { sC += r.closing; sO += r.omzet; sB += r.biaya; } }
      for (let d = 1; d <= lastAny; d++) {
        const r = g.rows[d] || {};
        rows.push([d, r.closing || 0, r.botol || 0, r.omzet || 0, r.biaya || 0].map(function (x) { return Math.round(x * 100) / 100; }));
      }
      variants[g.variant] = rows;
      const t = g.total;
      if (t) {
        [['omzet', sO, 'omzet'], ['biaya', sB, 'biaya marketing']].forEach(function (c) {
          if (Math.abs(c[1] - t[c[0]]) > 1000) {
            const vl = VARIANTS.filter(function (v) { return v.key === g.variant; })[0];
            mWarn.push('CRM ' + (vl ? vl.label : g.variant) + ': jumlah harian ' + c[2] + ' berbeda Rp' +
              Math.round(Math.abs(c[1] - t[c[0]])) + ' dari baris total di sheet.');
          }
        });
      }
    });

    return { key: mo.key, label: label, year: mo.y, month: mo.m + 1, daysInMonth: dim,
      lastDay: lastDay, lastAnyDay: lastAny, warnings: mWarn, variants: variants };
  }).filter(function (m) { return Object.keys(m.variants).length > 0; })
    .sort(function (x, y) { return ymIndex_(y.year, y.month - 1) - ymIndex_(x.year, x.month - 1); });

  return { fields: CRM_FIELDS, variants: VARIANTS, warnings: warnings, months: months };
}

/* ------------------------------------------------------------------ */
/* Cache (nilai maksimum per kunci 100 KB, jadi dipecah)                */
/* ------------------------------------------------------------------ */

function cachePut_(key, text, seconds) {
  const size = 90000;
  const parts = Math.ceil(text.length / size);
  const obj = {};
  for (let i = 0; i < parts; i++) obj[key + '_' + i] = text.substr(i * size, size);
  obj[key + '_n'] = String(parts);
  CacheService.getScriptCache().putAll(obj, seconds);
}

function cacheGet_(key) {
  const cache = CacheService.getScriptCache();
  const n = parseInt(cache.get(key + '_n'), 10);
  if (!n) return null;
  const keys = [];
  for (let i = 0; i < n; i++) keys.push(key + '_' + i);
  const got = cache.getAll(keys);
  let text = '';
  for (let j = 0; j < n; j++) {
    if (got[keys[j]] == null) return null;
    text += got[keys[j]];
  }
  return text;
}

/* ------------------------------------------------------------------ */
/* Toko: iklan dan varian                                               */
/* ------------------------------------------------------------------ */
/*
 * Setiap toko punya satu sheet dengan tiga bagian berdampingan, blok per bulan ditumpuk ke bawah:
 *   - Biaya iklan per jenis iklan (kolom "Iklan ...", "Subsidi", "Biaya Iklan Total"), baris per tanggal
 *   - Omzet iklan per jenis iklan (kolom "Omzet Iklan ..."). Tidak ada kolom total karena satu pembeli bisa
 *     masuk lebih dari satu iklan; kalau dijumlahkan, omzet iklan bisa lebih besar dari omzet toko.
 *   - Data varian: Biaya, Omzet, Pesanan, CAC untuk Essential, For Man, For Femme, dan Total, baris per nomor hari
 * Ketiganya ditemukan lewat sel header "Tanggal", bukan lewat nomor baris atau kolom.
 */

// Urutan angka tiap baris harian varian: [hari, biaya, omzet, pesanan] untuk Essential, For Men, For Femme
const STORE_VARIANT_FIELDS = ['biaya', 'omzet', 'pesanan'];

function isErrorCell_(v) { return typeof v === 'string' && /^#(REF|N\/A|VALUE|DIV|NAME|NUM|NULL|ERROR)/i.test(v.trim()); }
function r2_(x) { return Math.round(x * 100) / 100; }

/** Daftar toko dari sheet "Database entitas". Hanya kolom A sampai C yang dibaca. */
function readEntities_(ss) {
  const sheet = findSheet_(ss, CONFIG.SHEET_ENTITAS);
  const last = sheet.getLastRow();
  const values = last > 0 ? sheet.getRange(1, 1, last, 3).getValues() : [];
  let hr = -1;
  for (let i = 0; i < values.length && hr < 0; i++) if (normalizeHeader_(values[i][0]) === 'nama toko') hr = i;
  if (hr < 0) throw new Error('Header "Nama Toko" tidak ditemukan di sheet "' + CONFIG.SHEET_ENTITAS + '".');
  const list = [];
  for (let i = hr + 1; i < values.length; i++) {
    const name = String(values[i][0] == null ? '' : values[i][0]).trim();
    if (!name) continue;
    const kanal = normalizeName_(values[i][1]);
    list.push({ name: name, kanal: kanal || 'lainnya', status: String(values[i][2] == null ? '' : values[i][2]).trim() });
  }
  if (!list.length) throw new Error('Tidak ada toko di sheet "' + CONFIG.SHEET_ENTITAS + '".');
  return list;
}

function adTypeKey_(text) { return normalizeName_(text); }

/** Satu blok biaya iklan atau omzet iklan (kind = 'cost' | 'omz'). */
function readAdBlock_(values, a, heads, kind) {
  const types = [];          // [{key, label, c}]
  let subsidiCol = null, totalCol = null;
  heads.forEach(function (x) {
    let raw = String(values[a.r][x.c]).replace(/\s+/g, ' ').trim();
    let h = x.h;
    if (h.indexOf('omzet ') === 0) { h = h.slice(6); raw = raw.slice(6).trim(); }     // "Omzet Iklan Keyword" dan "Iklan Keyword" sama saja
    if (kind === 'cost') {
      if (h === 'biaya iklan total') { totalCol = x.c; return; }
      if (h.indexOf('subsidi') === 0) { subsidiCol = x.c; return; }
    }
    if (h.indexOf('iklan ') !== 0) return;
    const rest = raw.slice(6).trim();
    if (rest) types.push({ key: adTypeKey_(rest), label: 'Iklan ' + rest, c: x.c });
  });
  const rows = {};
  let ym = null, ignored = 0, errCells = 0, sheetTotalRow = null;
  for (let i = a.r + 1; i < values.length && i <= a.r + 40; i++) {
    const row = values[i];
    const raw = row[a.c];
    const label = normalizeHeader_(raw);
    if (label === 'tanggal') break;
    if (label.indexOf('total') === 0) { sheetTotalRow = i; break; }
    const dt = parseDateCell_(raw);
    if (!dt) { if (label) break; continue; }     // baris kosong dilewati; teks lain berarti blok berikutnya
    if (!ym) ym = { y: dt.y, m: dt.m };
    if (dt.y !== ym.y || dt.m !== ym.m) { ignored++; continue; }
    const o = { types: {}, subsidi: 0, total: null };
    types.forEach(function (t) {
      if (isErrorCell_(row[t.c])) errCells++;
      o.types[t.key] = num_(row[t.c]);
    });
    if (subsidiCol != null) { if (isErrorCell_(row[subsidiCol])) errCells++; o.subsidi = num_(row[subsidiCol]); }
    if (totalCol != null) { if (isErrorCell_(row[totalCol])) errCells++; o.total = num_(row[totalCol]); }
    rows[dt.d] = o;
  }
  return { kind: kind, r: a.r, c: a.c, ym: ym, types: types, rows: rows, ignored: ignored, errCells: errCells, hasTotalCol: totalCol != null };
}

/** Blok varian: nama bulan di baris atas "Tanggal", tiap varian punya kolom Biaya/Omzet/Pesanan/CAC. */
function readVarBlock_(values, a, end) {
  const nameRow = a.r > 0 ? values[a.r - 1] : [];
  const head = values[a.r];
  const groups = [];
  for (let c = a.c + 1; c < end; c++) {
    const t = normalizeHeader_(nameRow[c]);
    if (!t || t.indexOf('kontribusi') >= 0) continue;
    let key = null;
    if (t.indexOf('femme') >= 0) key = 'femme';
    else if (/(^|[^a-z])(men|man)([^a-z]|$)/.test(t)) key = 'men';
    else if (t.indexOf('essential') >= 0) key = 'essential';
    else if (t === 'total') key = 'total';
    if (key && !groups.some(function (g) { return g.key === key; })) groups.push({ key: key, c: c });
  }
  groups.sort(function (x, y) { return x.c - y.c; });
  groups.forEach(function (g, i) {
    const stop = i + 1 < groups.length ? groups[i + 1].c : end;
    g.cols = {};
    for (let c = g.c; c < stop && c < g.c + 6; c++) {
      const h = normalizeHeader_(head[c]);
      if (STORE_VARIANT_FIELDS.indexOf(h) >= 0 && g.cols[h] === undefined) g.cols[h] = c;
    }
  });
  // nama bulan di sel kiri atas blok, mis. "Oktober" atau "Agustus 2026"
  const lab = String(nameRow[a.c] == null ? '' : nameRow[a.c]);
  let label = null;
  lab.split(/\s+/).forEach(function (w) {
    const mi = monthIndex_(w);
    if (mi >= 0 && !label) label = { m: mi, y: null, text: lab.trim() };
  });
  const ymatch = lab.match(/(\d{4})/);
  if (label && ymatch) label.y = +ymatch[1];

  const rows = {};
  let ym = null, errCells = 0, totalByDay = {};
  for (let i = a.r + 1; i < values.length && i <= a.r + 40; i++) {
    const row = values[i];
    const raw = row[a.c];
    const lbl = normalizeHeader_(raw);
    if (lbl === 'tanggal') break;
    if (lbl.indexOf('total') === 0) break;
    let d = NaN;
    if (typeof raw === 'number') d = raw;
    else if (/^\d{1,2}$/.test(String(raw).trim())) d = parseInt(raw, 10);
    else { const dt = parseDateCell_(raw); if (dt) { d = dt.d; if (!ym) ym = { y: dt.y, m: dt.m }; } }
    if (!(d >= 1 && d <= 31)) { if (lbl) break; continue; }
    const o = {};
    groups.forEach(function (g) {
      o[g.key] = STORE_VARIANT_FIELDS.map(function (f) {
        const col = g.cols[f];
        if (col === undefined) return 0;
        if (isErrorCell_(row[col])) errCells++;
        return num_(row[col]);
      });
    });
    rows[d] = o;
  }
  return { r: a.r, c: a.c, label: label, ym: ym, rows: rows, groups: groups.map(function (g) { return g.key; }), errCells: errCells };
}

function parseStoreSheet_(values) {
  const anchors = findHeaders_(values, function (h) { return h === 'tanggal'; });
  const out = { cost: [], omz: [], vars: [] };
  anchors.forEach(function (a) {
    let end = values[a.r].length;
    anchors.forEach(function (b) { if (b.r === a.r && b.c > a.c && b.c < end) end = b.c; });
    const heads = [];
    for (let c = a.c + 1; c < end; c++) heads.push({ c: c, h: normalizeHeader_(values[a.r][c]) });
    const has = function (t) { return heads.some(function (x) { return x.h === t; }); };
    const title = a.r > 0 ? normalizeHeader_(values[a.r - 1][a.c]) : '';
    const hasIklan = heads.some(function (x) { return x.h.indexOf('iklan ') === 0 || x.h.indexOf('omzet iklan ') === 0; });
    if (hasIklan) {
      // Judul di atas header menentukan jenisnya. Kalau judul tidak ada, header dipakai sebagai petunjuk.
      let kind = title.indexOf('omzet') === 0 ? 'omz' : (title.indexOf('biaya') === 0 ? 'cost' : null);
      if (!kind) kind = heads.some(function (x) { return x.h.indexOf('omzet iklan ') === 0; }) ? 'omz' : 'cost';
      (kind === 'omz' ? out.omz : out.cost).push(readAdBlock_(values, a, heads, kind));
    } else if (has('biaya') && has('omzet') && has('pesanan')) out.vars.push(readVarBlock_(values, a, end));
  });
  return out;
}

/**
 * Bulan tiap blok varian. Blok varian tidak punya tanggal, hanya nama bulan di sudut kiri atas, dan nama itu
 * bisa salah ketik. Karena blok berurutan satu per bulan (terbaru di atas), bulan blok ke-k = bulan blok teratas
 * dikurangi k. Bulan blok teratas ditentukan lewat suara terbanyak dari semua label; label yang menyimpang
 * dibaca menurut urutannya dan diberi peringatan. Tahun diambil dari bulan iklan terdekat.
 */
function assignVarMonths_(blocks, adMonths, now) {
  const warnings = [];
  if (!blocks.length) return { list: [], warnings: warnings };
  const votes = {};
  let anchorIdx = null;
  blocks.forEach(function (b, k) {
    const m = b.ym ? b.ym.m : (b.label ? b.label.m : null);
    if (m == null) return;
    const off = (m + k) % 12;
    votes[off] = (votes[off] || 0) + 1;
    if (b.ym && anchorIdx === null) anchorIdx = ymIndex_(b.ym.y, b.ym.m) + k;
  });
  let best = null;
  Object.keys(votes).forEach(function (o) {
    if (best === null || votes[o] > votes[best] || (votes[o] === votes[best] && +o < +best)) best = o;
  });
  const ref = adMonths.length ? ymIndex_(adMonths[0].y, adMonths[0].m) : ymIndex_(now.getFullYear(), now.getMonth());
  let idx0;
  if (anchorIdx !== null) idx0 = anchorIdx;
  else if (best === null) idx0 = ref;                    // tidak ada label sama sekali: ikut bulan iklan terbaru
  else {
    const base = Math.floor(ref / 12) * 12 + (+best);
    idx0 = [base - 12, base, base + 12].sort(function (a, b) { return Math.abs(a - ref) - Math.abs(b - ref) || a - b; })[0];
  }
  const list = [], used = {};
  blocks.forEach(function (b, k) {
    let y, m;
    if (b.ym) { y = b.ym.y; m = b.ym.m; }
    else { const idx = idx0 - k; y = Math.floor(idx / 12); m = idx % 12; }
    const key = ymKey_(y, m);
    if (b.label && b.label.m !== m) {
      warnings.push('Label bulan blok varian ke-' + (k + 1) + ' dari atas tertulis "' + b.label.text + '", tetapi urutannya ' +
        titleCase_(MONTHS_ID[m]) + ' ' + y + '. Dibaca sebagai ' + titleCase_(MONTHS_ID[m]) + ' ' + y + '.');
    }
    if (used[key]) { warnings.push('Ada dua blok varian untuk ' + key + '; yang dipakai blok paling atas.'); return; }
    used[key] = true;
    list.push({ block: b, y: y, m: m, key: key });
  });
  return { list: list, warnings: warnings };
}

/** Membaca semua toko, lalu membangun payload iklan dan varian. */
function loadStores_(ss, now) {
  const entities = readEntities_(ss);
  const tz = ss.getSpreadsheetTimeZone();
  const stores = [];
  const warnings = [];
  entities.forEach(function (en) {
    try {
      const sheet = findSheet_(ss, en.name);
      const parsed = parseStoreSheet_(readValues_(sheet, tz));
      const adMonths = [];
      parsed.cost.concat(parsed.omz).forEach(function (b) {
        if (b.ym && !adMonths.some(function (x) { return x.y === b.ym.y && x.m === b.ym.m; })) adMonths.push({ y: b.ym.y, m: b.ym.m });
      });
      adMonths.sort(function (a, b) { return ymIndex_(b.y, b.m) - ymIndex_(a.y, a.m); });
      const vm = assignVarMonths_(parsed.vars, adMonths, now);
      stores.push({
        id: normalizeName_(sheet.getName()), name: sheet.getName(), kanal: en.kanal, status: en.status,
        parsed: parsed, varMonths: vm.list, warnings: vm.warnings.map(function (w) { return sheet.getName() + ': ' + w; })
      });
    } catch (err) {
      warnings.push('Toko "' + en.name + '" dilewati: ' + (err && err.message ? err.message : err));
    }
  });
  if (!stores.length) {
    const msg = warnings.join(' ') || 'Tidak ada sheet toko yang bisa dibaca.';
    return { iklan: null, varian: null, errorIklan: msg, errorVarian: msg };
  }
  return { iklan: buildIklan_(stores, warnings, now), varian: buildVarian_(stores, warnings, now) };
}

/**
 * Batas hari untuk bulan tertentu. Bulan lalu: semua hari. Bulan berjalan: hari ini masih berjalan, jadi
 * penjualannya belum dihitung (hari data = tanggal hari ini - 1); angka di tanggal setelah hari ini
 * (belum lewat) diabaikan. Bulan depan: tidak ada.
 */
function dayLimits_(meta, now) {
  const cur = ymIndex_(now.getFullYear(), now.getMonth()), mi = ymIndex_(meta.year, meta.month - 1);
  if (mi < cur) return { show: meta.daysInMonth, sales: meta.daysInMonth };
  if (mi > cur) return { show: 0, sales: 0 };
  return { show: Math.min(now.getDate(), meta.daysInMonth), sales: Math.min(now.getDate() - 1, meta.daysInMonth) };
}
function futureWarn_(storeName, label, days, what) {
  if (!days.length) return null;
  days.sort(function (a, b) { return a - b; });
  return storeName + ': ' + what + ' tgl ' + days[0] + (days.length > 1 ? '–' + days[days.length - 1] : '') + ' ' + label +
    ' sudah terisi padahal tanggalnya belum lewat. Angka itu diabaikan. Cek rumus di sheet.';
}

function storeMeta_(stores) {
  return stores.map(function (s) { return { id: s.id, name: s.name, kanal: s.kanal, status: s.status }; });
}
function monthMeta_(y, m) {
  return { key: ymKey_(y, m), label: titleCase_(MONTHS_ID[m]) + ' ' + y, year: y, month: m + 1, daysInMonth: new Date(y, m + 1, 0).getDate() };
}

function buildIklan_(stores, globalWarnings, now) {
  // jenis iklan yang pernah punya angka (selain 0), urut kemunculan di sheet
  const typeOrder = [], typeLabel = {}, nonZero = {};
  stores.forEach(function (s) {
    s.parsed.cost.concat(s.parsed.omz).forEach(function (b) {
      b.types.forEach(function (t) {
        if (typeLabel[t.key] === undefined) { typeLabel[t.key] = t.label; typeOrder.push(t.key); }
        Object.keys(b.rows).forEach(function (d) { if (b.rows[d].types[t.key]) nonZero[t.key] = true; });
      });
    });
  });
  const types = typeOrder.filter(function (k) { return nonZero[k]; }).map(function (k) { return { key: k, label: typeLabel[k] }; });
  const T = types.length;

  // bulan yang ada di salah satu toko
  const monthSet = {};
  stores.forEach(function (s) {
    s.parsed.cost.concat(s.parsed.omz).forEach(function (b) { if (b.ym) monthSet[ymKey_(b.ym.y, b.ym.m)] = { y: b.ym.y, m: b.ym.m }; });
  });
  const monthList = Object.keys(monthSet).map(function (k) { return monthSet[k]; })
    .sort(function (a, b) { return ymIndex_(b.y, b.m) - ymIndex_(a.y, a.m); });

  const warnings = globalWarnings.slice();
  const months = monthList.map(function (mo) {
    const meta = monthMeta_(mo.y, mo.m);
    const lim = dayLimits_(meta, now);
    const mWarn = [];
    const perStore = {};
    let lastDay = 0, lastAny = 0;
    stores.forEach(function (s) {
      const pick = function (list) { return list.filter(function (b) { return b.ym && b.ym.y === mo.y && b.ym.m === mo.m; }); };
      const cs = pick(s.parsed.cost), os = pick(s.parsed.omz);
      if (!cs.length && !os.length) return;
      if (cs.length > 1 || os.length > 1) mWarn.push(s.name + ': ada dua blok iklan untuk ' + meta.label + '; yang dipakai blok paling atas.');
      const cb = cs[0] || null, ob = os[0] || null;
      const days = {};
      const errCells = (cb ? cb.errCells : 0) + (ob ? ob.errCells : 0);
      if (errCells) mWarn.push(s.name + ': ' + errCells + ' sel iklan ' + meta.label + ' berisi galat rumus (#REF!, #N/A, dan sejenisnya), dibaca 0. Cek IMPORTRANGE-nya.');
      let totalMismatch = 0;
      const futureDays = [];
      for (let d = 1; d <= meta.daysInMonth; d++) {
        const c = cb ? cb.rows[d] : null, o = ob ? ob.rows[d] : null;
        if (!c && !o) continue;
        const row = [d];
        let any = false, sales = 0, costSum = 0;
        types.forEach(function (t) { const v = c ? (c.types[t.key] || 0) : 0; row.push(r2_(v)); costSum += v; if (v) any = true; });
        const sub = c ? c.subsidi : 0; row.push(r2_(sub)); costSum += sub; if (sub) any = true;
        types.forEach(function (t) { const v = o ? (o.types[t.key] || 0) : 0; row.push(r2_(v)); sales += v; if (v) any = true; });
        if (c && cb.hasTotalCol && c.total != null) {
          // kolom jenis yang seluruhnya nol tidak dikirim, jadi jumlahkan semua jenis di sheet untuk pembanding
          let all = c.subsidi; Object.keys(c.types).forEach(function (k) { all += c.types[k]; });
          if (Math.abs(all - c.total) > 1) totalMismatch++;
        }
        if (d > lim.show) { if (any) futureDays.push(d); continue; }
        days[d] = { row: row, any: any, sales: sales };
      }
      const fw = futureWarn_(s.name, meta.label, futureDays, 'biaya atau omzet iklan');
      if (fw) mWarn.push(fw);
      if (totalMismatch) mWarn.push(s.name + ': kolom "Biaya Iklan Total" ' + meta.label + ' berbeda dari jumlah per jenis di ' + totalMismatch + ' hari. Website memakai jumlah per jenis ditambah subsidi.');
      const rows = [];
      let sLast = 0;
      Object.keys(days).map(Number).sort(function (a, b) { return a - b; }).forEach(function (d) {
        if (days[d].any) sLast = d;
        if (days[d].sales > 0 && d <= lim.sales && d > lastDay) lastDay = d;
      });
      Object.keys(days).map(Number).sort(function (a, b) { return a - b; }).forEach(function (d) { if (d <= sLast) rows.push(days[d].row); });
      if (sLast > lastAny) lastAny = sLast;
      if (rows.length) perStore[s.id] = rows;
    });
    return {
      key: meta.key, label: meta.label, year: meta.year, month: meta.month, daysInMonth: meta.daysInMonth,
      lastDay: lastDay, lastAnyDay: Math.max(lastAny, lastDay), warnings: mWarn, stores: perStore
    };
  }).filter(function (m) { return Object.keys(m.stores).length > 0; });

  if (!months.length || !T) return null;
  return { types: types, stores: storeMeta_(stores), months: months, warnings: warnings };
}

function buildVarian_(stores, globalWarnings, now) {
  const VK = ['essential', 'men', 'femme'];
  const monthSet = {};
  stores.forEach(function (s) { s.varMonths.forEach(function (v) { monthSet[v.key] = { y: v.y, m: v.m }; }); });
  const monthList = Object.keys(monthSet).map(function (k) { return monthSet[k]; })
    .sort(function (a, b) { return ymIndex_(b.y, b.m) - ymIndex_(a.y, a.m); });
  const warnings = globalWarnings.slice();
  const storeWarn = [];
  stores.forEach(function (s) { s.warnings.forEach(function (w) { storeWarn.push(w); }); });

  const months = monthList.map(function (mo) {
    const meta = monthMeta_(mo.y, mo.m);
    const lim = dayLimits_(meta, now);
    const mWarn = [];
    const perStore = {};
    let lastDay = 0, lastAny = 0;
    stores.forEach(function (s) {
      const hit = s.varMonths.filter(function (v) { return v.key === meta.key; })[0];
      if (!hit) return;
      const b = hit.block;
      if (b.errCells) mWarn.push(s.name + ': ' + b.errCells + ' sel varian ' + meta.label + ' berisi galat rumus (#REF!, #N/A, dan sejenisnya), dibaca 0. Cek IMPORTRANGE-nya.');
      const missing = VK.filter(function (k) { return b.groups.indexOf(k) < 0; });
      if (missing.length) mWarn.push(s.name + ': kolom varian ' + missing.join(', ') + ' tidak ditemukan di blok ' + meta.label + '; dibaca 0.');
      const days = Object.keys(b.rows).map(Number).filter(function (d) { return d <= meta.daysInMonth; }).sort(function (a, c) { return a - c; });
      let sLast = 0, totalMismatch = 0;
      const rows = [], futureDays = [];
      days.forEach(function (d) {
        const o = b.rows[d];
        const row = [d];
        let sales = 0, cost = 0, pes = 0;
        VK.forEach(function (k) {
          const v = o[k] || [0, 0, 0];
          row.push(r2_(v[0]), r2_(v[1]), r2_(v[2]));
          cost += v[0]; sales += v[1]; pes += v[2];
        });
        if (d > lim.show) { if (sales || cost || pes) futureDays.push(d); return; }
        if (o.total && b.groups.indexOf('total') >= 0) {
          let so = 0; VK.forEach(function (k) { so += (o[k] || [0, 0, 0])[1]; });
          if (Math.abs(so - o.total[1]) > Math.max(1, Math.abs(so) * 0.001)) totalMismatch++;
        }
        if (sales > 0 || cost > 0) sLast = d;
        if (sales > 0 && d <= lim.sales && d > lastDay) lastDay = d;
        rows.push(row);
      });
      const fw = futureWarn_(s.name, meta.label, futureDays, 'data varian');
      if (fw) mWarn.push(fw);
      if (totalMismatch) mWarn.push(s.name + ': kolom Total omzet varian ' + meta.label + ' berbeda dari jumlah tiga varian di ' + totalMismatch + ' hari.');
      const trimmed = rows.filter(function (r) { return r[0] <= sLast; });
      if (sLast > lastAny) lastAny = sLast;
      if (trimmed.length) perStore[s.id] = trimmed;
    });
    return {
      key: meta.key, label: meta.label, year: meta.year, month: meta.month, daysInMonth: meta.daysInMonth,
      lastDay: lastDay, lastAnyDay: Math.max(lastAny, lastDay), warnings: mWarn, stores: perStore
    };
  }).filter(function (m) { return Object.keys(m.stores).length > 0; });

  if (!months.length) return null;
  return { variants: VK, fields: STORE_VARIANT_FIELDS, stores: storeMeta_(stores), months: months, warnings: warnings.concat(storeWarn) };
}
/* ================= Evaluasi: pencatatan terpisah dari data sumber ================= */
const EV_HEADERS = ['ID', 'Dibuat', 'Diperbarui', 'Versi', 'Judul', 'Tanggal Evaluasi',
  'Evaluasi', 'Hasil', 'Tindak Lanjut', 'Oleh', 'PIC', 'Deadline', 'Status', 'Snapshot JSON'];
function evSheet_() {
  const ss = openSpreadsheet_();
  let sh = ss.getSheetByName('Evaluasi');
  if (!sh) { sh = ss.insertSheet('Evaluasi'); sh.getRange(1, 1, 1, EV_HEADERS.length).setValues([EV_HEADERS]); sh.setFrozenRows(1); }
  const heads = sh.getRange(1, 1, 1, EV_HEADERS.length).getValues()[0];
  if (!EV_HEADERS.every(function (v, i) { return heads[i] === v; }))
    throw new Error('Sheet Evaluasi sudah ada dengan susunan kolom berbeda. Ganti nama sheet lama terlebih dahulu; isinya tidak ditimpa.');
  return sh;
}
function evText_(v, max) {
  const s = String(v == null ? '' : v).trim();
  if (s.length > max) throw new Error('Teks terlalu panjang, maksimal ' + max + ' karakter.');
  return s;
}
function evDate_(v, required) {
  const s = evText_(v, 10);
  if (!s && !required) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) !== s)
    throw new Error('Tanggal tidak valid. Gunakan YYYY-MM-DD.');
  return s;
}
function evDecode_(r) {
  function plain(v) { return typeof v === 'string' ? v.replace(/^'(?=[=+@\-])/, '') : v; }
  const obj = { id: r[0], createdAt: r[1], updatedAt: r[2], version: Number(r[3]),
    title: plain(r[4]), date: r[5], evaluation: plain(r[6]), result: plain(r[7]), action: plain(r[8]),
    author: plain(r[9]), pic: plain(r[10]), deadline: r[11], status: r[12] };
  obj.snapshot = JSON.parse(r[13]);
  return obj;
}
function getEvaluations() {
  // Membaca tidak membuat sheet baru. Sheet dibuat hanya saat penyimpanan pertama.
  const sh = openSpreadsheet_().getSheetByName('Evaluasi');
  if (!sh) return [];
  evSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, EV_HEADERS.length).getDisplayValues()
    .filter(function (r) { return r[0]; }).map(evDecode_)
    .sort(function (a, b) { return String(b.updatedAt).localeCompare(String(a.updatedAt)); });
}
function saveEvaluation(input) {
  if (!input || typeof input !== 'object') throw new Error('Form evaluasi kosong.');
  const item = { id: evText_(input.id, 100), title: evText_(input.title, 200),
    date: evDate_(input.date, true), evaluation: evText_(input.evaluation, 8000),
    result: evText_(input.result, 8000), action: evText_(input.action, 8000),
    author: evText_(input.author, 120), pic: evText_(input.pic, 120),
    deadline: evDate_(input.deadline, false), status: evText_(input.status, 30) };
  if (!item.title || !item.author || !item.evaluation) throw new Error('Judul, evaluasi, dan oleh wajib diisi.');
  if (['Belum dikerjakan', 'Proses', 'Selesai'].indexOf(item.status) < 0) throw new Error('Status tidak valid.');
  const snapshot = input.snapshot;
  if (!snapshot || snapshot.schema !== 1 || ['range', 'double'].indexOf(snapshot.mode) < 0 ||
      !Array.isArray(snapshot.periods) || !snapshot.periods.length || snapshot.periods.length > 12 ||
      ['total','shopee','lazada'].indexOf(snapshot.channel) < 0 || ['bersih','kotor'].indexOf(snapshot.basis) < 0)
    throw new Error('Hasil perbandingan tidak valid. Jalankan compare terlebih dahulu.');
  if (snapshot.store && snapshot.store !== 'all' && !evStoreCatalog_().some(function(s){return s.id===snapshot.store && s.kanal===snapshot.channel;}))
    throw new Error('Toko atau kanal snapshot tidak valid.');
  snapshot.periods.forEach(function (p) {
    evDate_(p.start, true); evDate_(p.end, true);
    if (p.start > p.end || !p.metrics || !['biaya','omzet','retur'].every(function (k) {
      return p.metrics[k] === null || (typeof p.metrics[k] === 'number' && isFinite(p.metrics[k]));
    })) throw new Error('Angka snapshot tidak valid.');
  });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = evSheet_(), now = new Date().toISOString();
    let row = sh.getLastRow() + 1, created = now, version = 1, snapshotJson = JSON.stringify(snapshot);
    if (item.id) {
      const all = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, EV_HEADERS.length).getDisplayValues() : [];
      const ix = all.findIndex(function (r) { return r[0] === item.id; });
      if (ix < 0) throw new Error('Catatan tidak ditemukan. Muat ulang riwayat.');
      if (Number(all[ix][3]) !== Number(input.version)) throw new Error('Catatan sudah diubah pengguna lain. Buka ulang dari riwayat sebelum menyimpan.');
      row = ix + 2; created = all[ix][1]; version = Number(all[ix][3]) + 1;
      if (!Object.prototype.hasOwnProperty.call(input,'result')) item.result=evDecode_(all[ix]).result;
      if (!Object.prototype.hasOwnProperty.call(input,'action')) item.action=evDecode_(all[ix]).action;
      if (!Object.prototype.hasOwnProperty.call(input,'pic')) item.pic=evDecode_(all[ix]).pic;
      snapshotJson = all[ix][13]; // Snapshot awal tetap, pembaruan hanya catatan dan tindak lanjut.
    } else {
      item.id = evText_(input.requestId, 100) || Utilities.getUuid();
      // Retry setelah koneksi putus tidak membuat catatan duplikat.
      if (sh.getLastRow() > 1) {
        const rows = sh.getRange(2, 1, sh.getLastRow() - 1, EV_HEADERS.length).getDisplayValues();
        const existing = rows.find(function (r) { return r[0] === item.id; });
        if (existing) return evDecode_(existing);
      }
    }
    if (snapshotJson.length > 45000) throw new Error('Snapshot terlalu besar untuk satu sel.');
    function safe(s) { return /^[=+@\-]/.test(s) ? "'" + s : s; }
    const values = [item.id, created, now, String(version), safe(item.title), item.date,
      safe(item.evaluation), safe(item.result), safe(item.action), safe(item.author), safe(item.pic),
      item.deadline, item.status, snapshotJson];
    sh.getRange(row, 1, 1, EV_HEADERS.length).setNumberFormat('@').setValues([values]);
    SpreadsheetApp.flush();
    return evDecode_(values);
  } finally { lock.releaseLock(); }
}

/* Evaluasi per toko: data lengkap opsional, tanpa membagi angka kanal ke toko. */
function evStoreCatalog_() {
  return [
    {id:'zymunoid',name:'zymuno.id',kanal:'shopee'},
    {id:'zymunonusantara',name:'zymuno nusantara',kanal:'shopee'},
    {id:'zymunofit',name:'zymuno fit',kanal:'shopee'},
    {id:'zymunomall',name:'zymuno mall',kanal:'lazada'},
    {id:'distributorresmizymuno',name:'distributor resmi zymuno',kanal:'lazada'}
  ];
}
function loadEvaluationStores_(ss) {
  const out = {stores:evStoreCatalog_(), rows:{}, warnings:[], sheet:'Evaluasi Per Toko'};
  const sh = ss.getSheetByName(out.sheet);
  if (!sh || sh.getLastRow() < 2) return out;
  const rows = readValues_(sh, ss.getSpreadsheetTimeZone());
  const headers = rows[0].map(normalizeName_);
  const col = function(name) { return headers.indexOf(normalizeName_(name)); };
  if (col('Tanggal') < 0 || col('Nama Toko') < 0) throw new Error('Sheet Evaluasi Per Toko perlu header Tanggal dan Nama Toko pada baris pertama.');
  const map = {biaya:'Total Biaya',gOmzet:'Omzet Kotor',nOmzet:'Omzet Bersih',iklan:'Biaya Iklan',
    platform:'Biaya Platform',nonIklan:'Biaya Non Iklan',rValue:'Nilai Retur',rPaket:'Paket Retur',rBotol:'Botol Retur'};
  const seen = {};
  for (let i=1;i<rows.length;i++) {
    const r = rows[i], name = normalizeName_(r[col('Nama Toko')]);
    if (!name && !r[col('Tanggal')]) continue;
    if (!out.stores.some(function(s){return s.id===name;})) { out.warnings.push('Baris '+(i+1)+': nama toko tidak dikenal; dilewati.'); continue; }
    const date = parseDateCell_(r[col('Tanggal')]);
    if (!date) { out.warnings.push('Baris '+(i+1)+': tanggal tidak valid; dilewati.'); continue; }
    const key = ymKey_(date.y,date.m)+'-'+String(date.d).padStart(2,'0');
    const dt = new Date(Date.UTC(date.y,date.m,date.d));
    if (dt.toISOString().slice(0,10)!==key) {out.warnings.push('Baris '+(i+1)+': tanggal tidak valid; dilewati.');continue;}
    const unique = name+'|'+key;
    if (seen[unique]) { delete out.rows[name][key]; out.warnings.push(name+' '+key+': baris duplikat, tanggal ini tidak digunakan.'); continue; }
    seen[unique]=true;
    const values={};
    Object.keys(map).forEach(function(f){
      const c=col(map[f]), v=c<0?null:r[c];
      values[f]=typeof v==='number' && isFinite(v) ? v :
        typeof v==='string' && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : null;
      if (isErrorCell_(v)) out.warnings.push(name+' '+key+': '+map[f]+' berisi galat; dibaca tidak tersedia.');
    });
    out.rows[name]=out.rows[name]||{}; out.rows[name][key]=values;
  }
  return out;
}

/* ================= Hybrid JSON API: Update Status Evaluasi ================= */
function updateEvaluationStatus_(id, status) {
  if (!id) throw new Error('ID evaluasi wajib diisi.');
  if (['Belum dikerjakan', 'Proses', 'Selesai'].indexOf(status) < 0) {
    throw new Error('Status evaluasi tidak valid.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = evSheet_();
    if (sh.getLastRow() < 2) throw new Error('Sheet Evaluasi kosong.');
    const all = sh.getRange(2, 1, sh.getLastRow() - 1, EV_HEADERS.length).getDisplayValues();
    const ix = all.findIndex(function (r) { return r[0] === id; });
    if (ix < 0) throw new Error('Catatan evaluasi tidak ditemukan: ' + id);
    const now = new Date().toISOString();
    const row = ix + 2;
    sh.getRange(row, 3).setNumberFormat('@').setValue(now);
    sh.getRange(row, 4).setNumberFormat('@').setValue(String(Number(all[ix][3] || 1) + 1));
    sh.getRange(row, 13).setNumberFormat('@').setValue(status);
    SpreadsheetApp.flush();
    return { id: id, status: status, updatedAt: now };
  } finally {
    lock.releaseLock();
  }
}

/* ================= Tinjauan Produk: Sheet + Google Drive Archive ================= */
const TP_HEADERS = [
  'ID', 'Toko', 'Kanal', 'Bulan', 'Tanggal',
  'Pengunjung Produk (Kunjungan)', 'Halaman Produk Dilihat', 'Produk Dikunjungi',
  'Pengunjung Melihat Tanpa Membeli', 'Tingkat Pengunjung Melihat Tanpa Membeli',
  'Klik Pencarian', 'Suka',
  'Pengunjung Produk (Menambahkan Produk ke Keranjang)', 'Dimasukkan ke Keranjang (Produk)',
  'Tingkat Konversi Produk Dimasukkan ke Keranjang',
  'Total Pembeli (Pesanan Dibuat)', 'Produk (Pesanan Dibuat)', 'Produk Dipesan',
  'Total Penjualan (Pesanan Dibuat) (IDR)', 'Tingkat Konversi (Pesanan yang Dibuat)',
  'Total Pembeli (Pesanan Siap Dikirim)', 'Produk (Pesanan Siap Dikirim)', 'Produk Siap Dikirim',
  'Penjualan (Pesanan Siap Dikirim) (IDR)', 'Tingkat Konversi (Pesanan Siap Dikirim)',
  'Tingkat Konversi (Pesanan Siap Dikirim dibagi Pesanan Dibuat)',
  'Nama File', 'Link Drive', 'Diunggah Pada'
];

function tpSheet_() {
  const ss = openSpreadsheet_();
  const name = CONFIG.SHEET_TINJAUAN || 'Tinjauan Produk';
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, TP_HEADERS.length).setValues([TP_HEADERS]);
    sh.getRange(1, 1, 1, TP_HEADERS.length).setFontWeight('bold').setBackground('#ecfdf5');
    sh.setFrozenRows(1);
  } else if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, TP_HEADERS.length).setValues([TP_HEADERS]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function getOrCreateDriveFolder_() {
  if (CONFIG.DRIVE_FOLDER_ID) {
    return DriveApp.getFolderById(CONFIG.DRIVE_FOLDER_ID);
  }
  const folderName = CONFIG.DRIVE_FOLDER_NAME || 'Zymuno - Upload Tinjauan Produk';
  const it = DriveApp.getFoldersByName(folderName);
  if (it.hasNext()) return it.next();
  return DriveApp.createFolder(folderName);
}

function getOrCreateSubfolder_(parent, subName) {
  const it = parent.getFoldersByName(subName);
  if (it.hasNext()) return it.next();
  return parent.createFolder(subName);
}

function saveFileToDrive_(fileName, mimeType, fileBase64, storeName, monthTag) {
  if (!fileBase64) return { driveFileId: '', driveFileUrl: '', driveFolderUrl: '' };
  const root = getOrCreateDriveFolder_();
  const targetFolder = monthTag ? getOrCreateSubfolder_(root, monthTag) : root;
  const bytes = Utilities.base64Decode(fileBase64);
  const safeStore = String(storeName || 'Toko').replace(/[^a-zA-Z0-9._ -]/g, '_');
  const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyyMMdd-HHmm');
  const finalName = safeStore + '_' + (monthTag || 'all') + '_' + stamp + '_' + (fileName || 'tinjauan-produk.xlsx');
  const blob = Utilities.newBlob(bytes, mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', finalName);
  const file = targetFolder.createFile(blob);
  return {
    driveFileId: file.getId(),
    driveFileUrl: file.getUrl(),
    driveFolderUrl: targetFolder.getUrl()
  };
}

function getTinjauanProduk_() {
  const ss = openSpreadsheet_();
  const name = CONFIG.SHEET_TINJAUAN || 'Tinjauan Produk';
  const sh = ss.getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  const rows = readValues_(sh, ss.getSpreadsheetTimeZone());
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[0] || !r[4]) continue;
    const storeName = String(r[1] || '').trim();
    const storeId = normalizeName_(storeName);
    out.push({
      id: String(r[0]),
      storeId: storeId,
      storeName: storeName,
      kanal: String(r[2] || 'shopee').toLowerCase() === 'lazada' ? 'lazada' : 'shopee',
      month: String(r[3] || String(r[4]).slice(0, 7)),
      date: String(r[4]),
      pengunjungProduk: num_(r[5]),
      halamanDilihat: num_(r[6]),
      produkDikunjungi: num_(r[7]),
      melihatTanpaMembeli: num_(r[8]),
      tingkatTanpaMembeli: num_(r[9]),
      klikPencarian: num_(r[10]),
      suka: num_(r[11]),
      pengunjungKeranjang: num_(r[12]),
      produkKeranjang: num_(r[13]),
      tingkatKeranjang: num_(r[14]),
      pembeliDibuat: num_(r[15]),
      produkDibuat: num_(r[16]),
      skuDipesan: num_(r[17]),
      penjualanDibuat: num_(r[18]),
      konversiDibuat: num_(r[19]),
      pembeliSiapDikirim: num_(r[20]),
      produkSiapDikirim: num_(r[21]),
      skuSiapDikirim: num_(r[22]),
      penjualanSiapDikirim: num_(r[23]),
      konversiSiapDikirim: num_(r[24]),
      rasioSiapVsDibuat: num_(r[25]),
      fileName: String(r[26] || ''),
      driveFileUrl: String(r[27] || ''),
      uploadedAt: String(r[28] || '')
    });
  }
  return out;
}

function saveTinjauanProduk_(body) {
  const records = body && body.records;
  if (!Array.isArray(records) || !records.length) {
    throw new Error('Tidak ada baris Tinjauan Produk untuk disimpan.');
  }
  const firstMonth = records[0].month || String(records[0].date || '').slice(0, 7);
  const driveInfo = saveFileToDrive_(
    body.fileName,
    body.mimeType,
    body.fileBase64,
    body.storeName || body.storeId,
    firstMonth
  );

  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const sh = tpSheet_();
    const existingCount = Math.max(0, sh.getLastRow() - 1);
    const existingIds = existingCount > 0
      ? sh.getRange(2, 1, existingCount, 1).getDisplayValues().map(function (r) { return String(r[0]); })
      : [];
    const rowById = {};
    existingIds.forEach(function (id, idx) {
      if (id) rowById[id] = idx + 2;
    });

    const now = new Date().toISOString();
    let inserted = 0, updated = 0;
    const toAppend = [];

    function safeCell(s) {
      const str = String(s == null ? '' : s);
      return /^[=+@\-]/.test(str) ? "'" + str : str;
    }

    records.forEach(function (rec) {
      const id = String(rec.id || (rec.storeId + '|' + rec.date));
      const rowValues = [
        id,
        safeCell(rec.storeName || body.storeName || ''),
        safeCell(rec.kanal || body.kanal || 'shopee'),
        String(rec.month || String(rec.date || '').slice(0, 7)),
        String(rec.date || ''),
        num_(rec.pengunjungProduk),
        num_(rec.halamanDilihat),
        num_(rec.produkDikunjungi),
        num_(rec.melihatTanpaMembeli),
        num_(rec.tingkatTanpaMembeli),
        num_(rec.klikPencarian),
        num_(rec.suka),
        num_(rec.pengunjungKeranjang),
        num_(rec.produkKeranjang),
        num_(rec.tingkatKeranjang),
        num_(rec.pembeliDibuat),
        num_(rec.produkDibuat),
        num_(rec.skuDipesan),
        num_(rec.penjualanDibuat),
        num_(rec.konversiDibuat),
        num_(rec.pembeliSiapDikirim),
        num_(rec.produkSiapDikirim),
        num_(rec.skuSiapDikirim),
        num_(rec.penjualanSiapDikirim),
        num_(rec.konversiSiapDikirim),
        num_(rec.rasioSiapVsDibuat),
        safeCell(rec.fileName || body.fileName || ''),
        driveInfo.driveFileUrl || String(rec.driveFileUrl || ''),
        rec.uploadedAt || now
      ];
      if (rowById[id]) {
        sh.getRange(rowById[id], 1, 1, TP_HEADERS.length).setValues([rowValues]);
        updated++;
      } else {
        toAppend.push(rowValues);
        inserted++;
      }
    });

    if (toAppend.length) {
      const startRow = sh.getLastRow() + 1;
      sh.getRange(startRow, 1, toAppend.length, TP_HEADERS.length).setValues(toAppend);
    }
    SpreadsheetApp.flush();
    return {
      ok: true,
      inserted: inserted,
      updated: updated,
      totalRows: records.length,
      driveFileId: driveInfo.driveFileId,
      driveFileUrl: driveInfo.driveFileUrl,
      driveFolderUrl: driveInfo.driveFolderUrl
    };
  } finally {
    lock.releaseLock();
  }
}

/* ------------------------------------------------------------------ */
/* Shopee API Archive (Opsi B: Return, Iklan, Live, Video -> Sheets)  */
/* ------------------------------------------------------------------ */

const SHOPEE_ARCHIVE_SCHEMAS = {
  reviews: {
    sheetConfig:'SHEET_SHOPEE_REVIEWS', defaultName:'Shopee API Penilaian',
    headers:['id','shop_id','shop_name','date','month','b1','b2','b3','b4','b5','unanswered','closing','completed',
      'rated','rated_completed','order_b1','order_b2','order_b3','order_b4','order_b5','issues','coverage','limited','synced_at']
  },
  returns: {
    sheetConfig: 'SHEET_SHOPEE_RETURN',
    defaultName: 'Shopee API Return',
    headers: [
      'id', 'shop_id', 'shop_name', 'month', 'date', 'category', 'record_type',
      'return_sn', 'order_sn', 'status', 'reason', 'text_reason', 'dispute_reason',
      'return_solution', 'item_id', 'item_sku', 'model_sku', 'model_name', 'product_name',
      'qty', 'refund_amount', 'order_amount', 'amount_before_discount', 'product_url', 'synced_at'
    ],
    numericFields: { qty: true, refund_amount: true, order_amount: true, amount_before_discount: true }
  },
  orders: {
    sheetConfig: 'SHEET_SHOPEE_ORDERS',
    defaultName: 'Shopee API Pesanan',
    headers: [
      'id', 'shop_id', 'shop_name', 'month', 'date',
      'total_orders', 'total_qty', 'total_omzet',
      'seller_orders', 'seller_qty', 'seller_omzet',
      'fbs_orders', 'fbs_qty', 'fbs_omzet',
      'cancelled_orders', 'unpaid_orders',
      'sku_json', 'synced_at'
    ],
    numericFields: {
      total_orders: true, total_qty: true, total_omzet: true,
      seller_orders: true, seller_qty: true, seller_omzet: true,
      fbs_orders: true, fbs_qty: true, fbs_omzet: true,
      cancelled_orders: true, unpaid_orders: true
    },
    jsonFields: { sku_json: true }
  },
  sku: {
    sheetConfig: 'SHEET_SHOPEE_SKU',
    defaultName: 'Shopee API SKU',
    headers: [
      'id', 'shop_id', 'shop_name', 'kanal', 'item_id', 'model_id', 'sku_code',
      'product_name', 'variant_name', 'price', 'stock', 'status',
      'product_url', 'image_url', 'synced_at'
    ],
    numericFields: { price: true, stock: true }
  },
  ads: {
    sheetConfig: 'SHEET_SHOPEE_ADS',
    defaultName: 'Shopee API Iklan',
    headers: [
      'id', 'shop_id', 'shop_name', 'month', 'date', 'impression', 'clicks', 'expense',
      'direct_gmv', 'broad_gmv', 'orders',
      'gmv_max_expense', 'gmv_max_gmv',
      'manual_search_expense', 'manual_search_gmv',
      'manual_discovery_expense', 'manual_discovery_gmv',
      'manual_all_expense', 'manual_all_gmv',
      'shop_other_expense', 'shop_other_gmv',
      'campaigns_json', 'synced_at'
    ],
    numericFields: {
      impression: true, clicks: true, expense: true, direct_gmv: true, broad_gmv: true, orders: true,
      gmv_max_expense: true, gmv_max_gmv: true,
      manual_search_expense: true, manual_search_gmv: true,
      manual_discovery_expense: true, manual_discovery_gmv: true,
      manual_all_expense: true, manual_all_gmv: true,
      shop_other_expense: true, shop_other_gmv: true
    },
    jsonFields: { campaigns_json: true }
  },
  livestream: {
    sheetConfig: 'SHEET_SHOPEE_LIVE',
    defaultName: 'Shopee API Live',
    headers: [
      'id', 'shop_id', 'shop_name', 'month', 'date', 'session_id', 'title',
      'duration_min', 'viewers', 'peak_ccu', 'likes', 'comments', 'atc', 'orders',
      'gmv', 'conversion', 'status', 'source', 'fileName', 'driveFileUrl', 'synced_at'
    ],
    numericFields: {
      duration_min: true, viewers: true, peak_ccu: true, likes: true, comments: true,
      atc: true, orders: true, gmv: true, conversion: true
    }
  },
  video: {
    sheetConfig: 'SHEET_SHOPEE_VIDEO',
    defaultName: 'Shopee API Video',
    headers: [
      'id', 'shop_id', 'shop_name', 'month', 'date', 'video_id', 'title',
      'views', 'avg_watch_sec', 'likes', 'comments', 'shares', 'product_clicks',
      'orders', 'gmv', 'source', 'fileName', 'driveFileUrl', 'synced_at'
    ],
    numericFields: {
      views: true, avg_watch_sec: true, likes: true, comments: true, shares: true,
      product_clicks: true, orders: true, gmv: true
    }
  }
};

function safeArchiveCell_(s) {
  const str = String(s == null ? '' : s);
  return /^[=+@\-]/.test(str) ? "'" + str : str;
}

function getShopeeSchema_(fn) {
  const schema = SHOPEE_ARCHIVE_SCHEMAS[String(fn || '').toLowerCase()];
  if (!schema) throw new Error('Fungsi arsip Shopee tidak dikenal: ' + fn);
  return schema;
}

function ensureShopeeArchiveSheet_(schema) {
  const ss = openSpreadsheet_();
  const name = CONFIG[schema.sheetConfig] || schema.defaultName;
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  const width = schema.headers.length;
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, width).setValues([schema.headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else {
    const existingWidth = sh.getLastColumn();
    if (existingWidth < width) {
      sh.getRange(1, 1, 1, width).setValues([schema.headers]).setFontWeight('bold');
    }
  }
  return sh;
}

function getShopeeArchive_(body) {
  const fn = body && body.fn ? String(body.fn).toLowerCase() : '';
  const monthFilter = body && body.month ? String(body.month) : '';
  const shopFilter = body && body.shop_id ? String(body.shop_id) : '';
  const targets = fn ? [fn] : Object.keys(SHOPEE_ARCHIVE_SCHEMAS);
  const ss = openSpreadsheet_();
  const out = {};

  targets.forEach(function (key) {
    const schema = SHOPEE_ARCHIVE_SCHEMAS[key];
    if (!schema) return;
    const name = CONFIG[schema.sheetConfig] || schema.defaultName;
    const sh = ss.getSheetByName(name);
    if (!sh || sh.getLastRow() < 2) {
      out[key] = [];
      return;
    }
    const rows = readValues_(sh, ss.getSpreadsheetTimeZone());
    const headers = rows[0].map(function (h) { return String(h || '').trim(); });
    const items = [];
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row[0]) continue;
      const obj = {};
      headers.forEach(function (h, idx) {
        if (!h) return;
        const val = row[idx];
        if (schema.numericFields && schema.numericFields[h]) {
          obj[h] = num_(val);
        } else if (schema.jsonFields && schema.jsonFields[h]) {
          try { obj[h] = typeof val === 'string' && val ? JSON.parse(val) : (val || []); } catch (e) { obj[h] = []; }
        } else {
          obj[h] = String(val == null ? '' : val);
        }
      });
      if (!obj.month && obj.date) obj.month = String(obj.date).slice(0, 7);
      if (key !== 'sku' && monthFilter && monthFilter !== 'all' && obj.month !== monthFilter) continue;
      if (shopFilter && shopFilter !== 'all' && String(obj.shop_id) !== shopFilter) continue;
      if (key === 'ads' && Array.isArray(obj.campaigns_json)) {
        obj.campaigns = obj.campaigns_json;
      }
      items.push(obj);
    }
    out[key] = items;
  });

  return fn ? { ok: true, fn: fn, items: out[fn] || [] } : { ok: true, archives: out };
}

function saveShopeeArchive_(body) {
  const fn = String((body && body.fn) || '').toLowerCase();
  const schema = getShopeeSchema_(fn);
  const records = body && body.records;
  if (!Array.isArray(records) || !records.length) {
    return { ok: true, fn: fn, inserted: 0, updated: 0, totalRows: 0 };
  }

  let driveInfo = { driveFileId: '', driveFileUrl: '', driveFolderUrl: '' };
  if (body.fileBase64) {
    const firstMonth = String(records[0].month || String(records[0].date || '').slice(0, 7) || 'all');
    driveInfo = saveFileToDrive_(
      body.fileName || ('shopee-' + fn + '.xlsx'),
      body.mimeType,
      body.fileBase64,
      (body.storeName || records[0].shop_name || 'Shopee') + '-' + fn,
      firstMonth
    );
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const sh = ensureShopeeArchiveSheet_(schema);
    const width = schema.headers.length;
    const existingCount = Math.max(0, sh.getLastRow() - 1);
    const existingIds = existingCount > 0
      ? sh.getRange(2, 1, existingCount, 1).getDisplayValues().map(function (r) { return String(r[0]); })
      : [];
    const rowById = {};
    existingIds.forEach(function (id, idx) {
      if (id) rowById[id] = idx + 2;
    });

    const nowIso = new Date().toISOString();
    let inserted = 0, updated = 0;
    const toAppend = [];

    records.forEach(function (rec) {
      const dateStr = String(rec.date || '');
      const monthStr = String(rec.month || dateStr.slice(0, 7));
      const shopIdStr = String(rec.shop_id || body.shop_id || '');
      const fallbackId = fn === 'returns'
        ? (shopIdStr + '|' + String(rec.return_sn || rec.order_sn || dateStr))
        : ((fn === 'ads' || fn === 'orders')
          ? (shopIdStr + '|' + dateStr)
          : (fn === 'sku'
            ? (shopIdStr + '|' + String(rec.item_id || '') + '|' + String(rec.model_id || '0'))
            : (shopIdStr + '|' + String(rec.session_id || rec.video_id || dateStr + '|' + (rec.title || '')))));
      const id = String(rec.id || fallbackId);

      const rowValues = schema.headers.map(function (h) {
        if (h === 'id') return id;
        if (h === 'shop_id') return shopIdStr;
        if (h === 'month') return monthStr;
        if (h === 'date') return dateStr;
        if (h === 'synced_at') return String(rec.synced_at || nowIso);
        if (h === 'fileName') return safeArchiveCell_(rec.fileName || body.fileName || '');
        if (h === 'driveFileUrl') return String(driveInfo.driveFileUrl || rec.driveFileUrl || '');
        if (h === 'campaigns_json' || h === 'sku_json') {
          const list = rec[h] || (h === 'campaigns_json' ? rec.campaigns : rec.sku_rows) || [];
          return typeof list === 'string' ? list : JSON.stringify(list);
        }
        if (schema.numericFields && schema.numericFields[h]) return num_(rec[h]);
        return safeArchiveCell_(rec[h]);
      });

      if (rowById[id]) {
        sh.getRange(rowById[id], 1, 1, width).setValues([rowValues]);
        updated++;
      } else {
        toAppend.push(rowValues);
        inserted++;
      }
    });

    if (toAppend.length) {
      const startRow = sh.getLastRow() + 1;
      sh.getRange(startRow, 1, toAppend.length, width).setValues(toAppend);
    }
    SpreadsheetApp.flush();
    return {
      ok: true,
      fn: fn,
      inserted: inserted,
      updated: updated,
      totalRows: records.length,
      driveFileId: driveInfo.driveFileId,
      driveFileUrl: driveInfo.driveFileUrl,
      driveFolderUrl: driveInfo.driveFolderUrl
    };
  } finally {
    lock.releaseLock();
  }
}

/* ------------------------------------------------------------------ */
/* Manajemen Akun Pengguna (Sinkronisasi Worker KV <-> Spreadsheet)    */
/* ------------------------------------------------------------------ */

const AUTH_USER_HEADERS = [
  'id', 'username', 'email', 'displayName', 'role', 'active',
  'password_hash', 'createdAt', 'updatedAt'
];

function authUsersSheet_() {
  const ss = openSpreadsheet_();
  const name = CONFIG.SHEET_USERS || 'Manajemen Akun';
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  const width = AUTH_USER_HEADERS.length;
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, width).setValues([AUTH_USER_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < width) {
    sh.getRange(1, 1, 1, width).setValues([AUTH_USER_HEADERS]).setFontWeight('bold');
  }
  return sh;
}

function getAuthUsers_() {
  const ss = openSpreadsheet_();
  const name = CONFIG.SHEET_USERS || 'Manajemen Akun';
  const sh = ss.getSheetByName(name);
  if (!sh || sh.getLastRow() <= 1) {
    return { ok: true, users: [] };
  }
  const width = Math.max(sh.getLastColumn(), AUTH_USER_HEADERS.length);
  const headers = sh.getRange(1, 1, 1, width).getDisplayValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, width).getDisplayValues();
  const users = [];
  for (let i = 0; i < vals.length; i++) {
    const row = vals[i];
    const obj = {};
    headers.forEach(function (h, idx) {
      if (!h) return;
      const raw = row[idx];
      obj[h] = typeof raw === 'string' ? raw.replace(/^'(?=[=+@\-])/, '').trim() : raw;
    });
    const uname = String(obj.username || '').trim();
    const email = String(obj.email || '').trim().toLowerCase();
    if (!uname && !email) continue;
    const actRaw = String(obj.active == null ? 'true' : obj.active).trim().toLowerCase();
    const isActive = actRaw !== 'false' && actRaw !== '0' && actRaw !== 'nonaktif' && actRaw !== 'no';
    users.push({
      id: String(obj.id || '').trim(),
      username: uname || email,
      email: email,
      displayName: String(obj.displayName || uname || email).trim(),
      role: String(obj.role || '').trim().toLowerCase() === 'admin' ? 'admin' : 'member',
      active: isActive,
      passwordHash: String(obj.password_hash || obj.passwordHash || '').trim(),
      createdAt: String(obj.createdAt || '').trim(),
      updatedAt: String(obj.updatedAt || '').trim()
    });
  }
  return { ok: true, users: users };
}

function syncAuthUsers_(body) {
  const incoming = body && Array.isArray(body.users) ? body.users : [];
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const sh = authUsersSheet_();
    const width = AUTH_USER_HEADERS.length;
    const lastRow = sh.getLastRow();
    if (lastRow > 1) {
      sh.getRange(2, 1, lastRow - 1, width).clearContent();
    }
    const nowIso = new Date().toISOString();
    const rows = incoming
      .filter(function (u) { return u && (u.username || u.email); })
      .map(function (u) {
        return [
          safeArchiveCell_(u.id || ''),
          safeArchiveCell_(u.username || u.email || ''),
          safeArchiveCell_(String(u.email || '').toLowerCase()),
          safeArchiveCell_(u.displayName || u.username || ''),
          u.role === 'admin' ? 'admin' : 'member',
          u.active === false ? 'FALSE' : 'TRUE',
          safeArchiveCell_(u.passwordHash || u.password_hash || ''),
          safeArchiveCell_(u.createdAt || nowIso),
          safeArchiveCell_(u.updatedAt || nowIso)
        ];
      });
    if (rows.length) {
      sh.getRange(2, 1, rows.length, width).setValues(rows);
    }
    SpreadsheetApp.flush();
    return { ok: true, synced: rows.length, sheetName: sh.getName() };
  } finally {
    lock.releaseLock();
  }
}

/* ------------------------------------------------------------------ */
/* Marketing Activity Timeline (Worker KV -> Google Sheets)           */
/* ------------------------------------------------------------------ */

const MARKETING_ACTIVITY_HEADERS = [
  'id', 'startDate', 'endDate', 'division', 'marketplace', 'store',
  'variant', 'activityType', 'beforeState', 'afterState',
  'goal', 'notes', 'createdBy', 'timestamp'
];

function marketingActivitySheet_() {
  const ss = openSpreadsheet_();
  const name = CONFIG.SHEET_MARKETING_ACTIVITIES || 'Aktivitas Marketing';
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  const width = MARKETING_ACTIVITY_HEADERS.length;
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, width).setValues([MARKETING_ACTIVITY_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < width) {
    sh.getRange(1, 1, 1, width).setValues([MARKETING_ACTIVITY_HEADERS]).setFontWeight('bold');
  }
  return sh;
}

function getMarketingActivities_() {
  const ss = openSpreadsheet_();
  const name = CONFIG.SHEET_MARKETING_ACTIVITIES || 'Aktivitas Marketing';
  const sh = ss.getSheetByName(name);
  if (!sh || sh.getLastRow() <= 1) {
    return { ok: true, items: [] };
  }
  const rows = readValues_(sh, ss.getSpreadsheetTimeZone());
  const headers = rows[0].map(function (h) { return String(h || '').trim(); });
  const items = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row[0] && !row[1]) continue;
    const obj = {};
    headers.forEach(function (h, idx) {
      if (!h) return;
      const raw = row[idx];
      obj[h] = typeof raw === 'string' ? raw.replace(/^'(?=[=+@\-])/, '').trim() : String(raw == null ? '' : raw);
    });
    if (!obj.startDate) continue;
    items.push(obj);
  }
  return { ok: true, items: items };
}

const MARKETING_ACTIVITY_LOG_HEADERS = [
  'id', 'timestamp', 'action', 'activityId', 'activityType',
  'startDate', 'endDate', 'division', 'store', 'actor', 'detail'
];

function activityLogSheet_() {
  const ss = openSpreadsheet_();
  const name = CONFIG.SHEET_MARKETING_ACTIVITY_LOGS || 'Activity Log';
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  const width = MARKETING_ACTIVITY_LOG_HEADERS.length;
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, width).setValues([MARKETING_ACTIVITY_LOG_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < width) {
    sh.getRange(1, 1, 1, width).setValues([MARKETING_ACTIVITY_LOG_HEADERS]).setFontWeight('bold');
  }
  return sh;
}

function writeMarketingActivityLogsSheet_(logs) {
  const sh = activityLogSheet_();
  const width = MARKETING_ACTIVITY_LOG_HEADERS.length;
  const lastRow = sh.getLastRow();
  if (lastRow > 1) {
    sh.getRange(2, 1, lastRow - 1, width).clearContent();
  }
  const rows = (Array.isArray(logs) ? logs : [])
    .filter(function (l) { return l && (l.id || l.action); })
    .map(function (l) {
      return [
        safeArchiveCell_(l.id || ''),
        safeArchiveCell_(l.timestamp || ''),
        safeArchiveCell_(l.action || ''),
        safeArchiveCell_(l.activityId || ''),
        safeArchiveCell_(l.activityType || ''),
        safeArchiveCell_(l.startDate || ''),
        safeArchiveCell_(l.endDate || ''),
        safeArchiveCell_(l.division || ''),
        safeArchiveCell_(l.store || ''),
        safeArchiveCell_(l.actor || ''),
        safeArchiveCell_(l.detail || '')
      ];
    });
  if (rows.length) {
    sh.getRange(2, 1, rows.length, width).setValues(rows);
  }
  return { synced: rows.length, sheetName: sh.getName() };
}

function getMarketingActivityLogs_() {
  const ss = openSpreadsheet_();
  const name = CONFIG.SHEET_MARKETING_ACTIVITY_LOGS || 'Activity Log';
  const sh = ss.getSheetByName(name);
  if (!sh || sh.getLastRow() <= 1) {
    return { ok: true, logs: [] };
  }
  const rows = readValues_(sh, ss.getSpreadsheetTimeZone());
  const headers = rows[0].map(function (h) { return String(h || '').trim(); });
  const logs = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row[0] && !row[1]) continue;
    const obj = {};
    headers.forEach(function (h, idx) {
      if (!h) return;
      const raw = row[idx];
      obj[h] = typeof raw === 'string' ? raw.replace(/^'(?=[=+@\-])/, '').trim() : String(raw == null ? '' : raw);
    });
    logs.push(obj);
  }
  return { ok: true, logs: logs };
}

function syncMarketingActivityLogs_(body) {
  const incoming = body && Array.isArray(body.logs) ? body.logs : [];
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const res = writeMarketingActivityLogsSheet_(incoming);
    SpreadsheetApp.flush();
    return { ok: true, synced: res.synced, sheetName: res.sheetName };
  } finally {
    lock.releaseLock();
  }
}

function syncMarketingActivities_(body) {
  const incoming = body && Array.isArray(body.activities) ? body.activities : [];
  const incomingLogs = body && Array.isArray(body.logs) ? body.logs : null;
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const sh = marketingActivitySheet_();
    const width = MARKETING_ACTIVITY_HEADERS.length;
    const lastRow = sh.getLastRow();
    if (lastRow > 1) {
      sh.getRange(2, 1, lastRow - 1, width).clearContent();
    }
    const nowIso = new Date().toISOString();
    const rows = incoming
      .filter(function (a) { return a && a.startDate && a.activityType; })
      .map(function (a) {
        return [
          safeArchiveCell_(a.id || ''),
          safeArchiveCell_(a.startDate || ''),
          safeArchiveCell_(a.endDate || a.startDate || ''),
          safeArchiveCell_(a.division || 'Semua Divisi'),
          safeArchiveCell_(a.marketplace || 'Semua'),
          safeArchiveCell_(a.store || 'Semua Toko'),
          safeArchiveCell_(a.variant || 'Semua Varian'),
          safeArchiveCell_(a.activityType || ''),
          safeArchiveCell_(a.beforeState || ''),
          safeArchiveCell_(a.afterState || ''),
          safeArchiveCell_(a.goal || ''),
          safeArchiveCell_(a.notes || ''),
          safeArchiveCell_(a.createdBy || ''),
          safeArchiveCell_(a.timestamp || nowIso)
        ];
      });
    if (rows.length) {
      sh.getRange(2, 1, rows.length, width).setValues(rows);
    }
    let logRes = { synced: 0, sheetName: CONFIG.SHEET_MARKETING_ACTIVITY_LOGS || 'Activity Log' };
    if (incomingLogs) {
      logRes = writeMarketingActivityLogsSheet_(incomingLogs);
    }
    SpreadsheetApp.flush();
    return {
      ok: true,
      synced: rows.length,
      sheetName: sh.getName(),
      logsSynced: logRes.synced,
      logSheetName: logRes.sheetName
    };
  } finally {
    lock.releaseLock();
  }
}
