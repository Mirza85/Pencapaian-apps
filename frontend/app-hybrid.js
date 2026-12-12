/**
 * Pencapaian Zymuno - Hybrid Client Bridge (mengikuti pola Keuangan Apps)
 * Komunikasi 1 pintu via POST text/plain;charset=utf-8 ke Apps Script Web App,
 * cache instan localStorage, dan dukungan PWA.
 */
(function () {
  'use strict';

  const DEFAULT_GAS_URL =
    'https://script.google.com/macros/s/AKfycbzlpxqImeQTcqXnHhnkPr4utjkdLOzFWJaK6H4r_bqVeZjs60cos8BU13qSlV1HNsbi/exec';
  const DEFAULT_API_KEY = '';
  const DEFAULT_SPREADSHEET_ID = '1RgK7loAiR0biQZGFBlj0cMomj65Mkkr-GEE1DNBHFpA';

  const STORAGE_KEYS = {
    GAS_URL: 'zymuno_apps_script_url_v1',
    API_KEY: 'zymuno_apps_script_key_v1',
    SHEET_ID: 'zymuno_sheet_id_v2',
    THEME: 'zymuno_theme_pref_v1',
    DATA_CACHE: 'zymuno_data_cache_v1',
    TINJAUAN: 'zymuno_tinjauan_produk_v1',
    TINJAUAN_LOGS: 'zymuno_tinjauan_logs_v1',
    EVAL_LOCAL: 'zymuno_hybrid_evaluasi_v1',
  };

  function readStr(k, def) {
    try {
      const v = localStorage.getItem(k);
      return v === null ? def : v;
    } catch (_e) {
      return def;
    }
  }
  function writeStr(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch (_e) {
      // abaikan jika kuota penuh
    }
  }
  function readJson(k, def) {
    try {
      const raw = localStorage.getItem(k);
      return raw ? JSON.parse(raw) : def;
    } catch (_e) {
      return def;
    }
  }

  function extractSheetId(input) {
    const t = String(input || '').trim();
    const m = t.match(/\/d\/([a-zA-Z0-9-_]+)/);
    return m ? m[1] : t || DEFAULT_SPREADSHEET_ID;
  }

  function applyTheme(theme) {
    const root = document.documentElement;
    if (theme === 'dark') root.setAttribute('data-theme', 'dark');
    else if (theme === 'light') root.setAttribute('data-theme', 'light');
    else root.removeAttribute('data-theme');
  }

  function getConfig() {
    const themeRaw = readStr(STORAGE_KEYS.THEME, 'auto');
    const theme = themeRaw === 'dark' || themeRaw === 'light' ? themeRaw : 'auto';
    const savedGas = readStr(STORAGE_KEYS.GAS_URL, '').trim();
    return {
      appsScriptUrl: savedGas || DEFAULT_GAS_URL,
      appsScriptApiKey: readStr(STORAGE_KEYS.API_KEY, DEFAULT_API_KEY),
      spreadsheetId: readStr(STORAGE_KEYS.SHEET_ID, DEFAULT_SPREADSHEET_ID),
      theme: theme,
    };
  }

  function setConfig(partial) {
    const cur = getConfig();
    const next = {
      appsScriptUrl:
        partial.appsScriptUrl !== undefined
          ? String(partial.appsScriptUrl).trim() || DEFAULT_GAS_URL
          : cur.appsScriptUrl,
      appsScriptApiKey:
        partial.appsScriptApiKey !== undefined
          ? String(partial.appsScriptApiKey).trim()
          : cur.appsScriptApiKey,
      spreadsheetId:
        partial.spreadsheetId !== undefined
          ? extractSheetId(partial.spreadsheetId)
          : cur.spreadsheetId,
      theme: partial.theme !== undefined ? partial.theme : cur.theme,
    };
    writeStr(STORAGE_KEYS.GAS_URL, next.appsScriptUrl);
    writeStr(STORAGE_KEYS.API_KEY, next.appsScriptApiKey);
    writeStr(STORAGE_KEYS.SHEET_ID, next.spreadsheetId);
    writeStr(STORAGE_KEYS.THEME, next.theme);
    applyTheme(next.theme);
    return next;
  }

  applyTheme(getConfig().theme);

  /**
   * 1 pintu komunikasi ke Apps Script (sama seperti apiPost di Keuangan Apps).
   * Menggunakan text/plain;charset=utf-8 agar tidak memicu CORS preflight.
   */
  async function apiPost(action, payload, overrideUrl, overrideKey) {
    const cfg = getConfig();
    const gasUrl = (overrideUrl !== undefined ? overrideUrl : cfg.appsScriptUrl).trim();
    const apiKey = overrideKey !== undefined ? overrideKey : cfg.appsScriptApiKey;

    if (!gasUrl) {
      throw new Error('URL Web App Apps Script belum diisi.');
    }

    let res;
    try {
      res = await fetch(gasUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify({
          action: action,
          apiKey: apiKey || '',
          payload: payload || {},
        }),
      });
    } catch (_netErr) {
      throw new Error(
        'Gagal terhubung ke Apps Script Web App. Pastikan deployment Web App diset "Execute as: Me" dan "Who has access: Anyone" (bukan Only myself / khusus organisasi).'
      );
    }

    if (!res.ok) {
      throw new Error('Server Apps Script merespons HTTP ' + res.status + '.');
    }

    let json;
    try {
      json = await res.json();
    } catch (_parseErr) {
      throw new Error(
        'Respons server bukan JSON valid (mengarah ke halaman login/HTML). Pastikan Code.gs terbaru sudah di-Deploy dengan "Who has access: Anyone".'
      );
    }

    if (json && json.ok === false) {
      throw new Error(json.error || 'Terjadi kesalahan pada backend Apps Script.');
    }

    return json;
  }

  function getCachedData() {
    const cached = readJson(STORAGE_KEYS.DATA_CACHE, null);
    if (!cached) return null;
    const localTp = readJson(STORAGE_KEYS.TINJAUAN, []);
    if (localTp.length && window.ZymunoParsers) {
      cached.tinjauanProduk = window.ZymunoParsers.mergeTinjauanRecords(
        cached.tinjauanProduk || [],
        localTp
      );
    }
    return cached;
  }

  let lastSheetEvaluations = [];

  async function getAllData(force, usePublicFallback) {
    const cfg = getConfig();
    const localTp = readJson(STORAGE_KEYS.TINJAUAN, []);

    if (!usePublicFallback && cfg.appsScriptUrl) {
      const payload = await apiPost('getAllData', { force: !!force });
      const remoteTp = Array.isArray(payload.tinjauanProduk) ? payload.tinjauanProduk : [];
      const mergedTp = window.ZymunoParsers
        ? window.ZymunoParsers.mergeTinjauanRecords(remoteTp, localTp)
        : remoteTp.length
        ? remoteTp
        : localTp;
      writeStr(STORAGE_KEYS.TINJAUAN, JSON.stringify(mergedTp));
      payload.tinjauanProduk = mergedTp;
      payload.sourceMode = 'apps-script';
      writeStr(STORAGE_KEYS.DATA_CACHE, JSON.stringify(payload));
      return payload;
    }

    if (!window.ZymunoParsers || !window.ZymunoParsers.fetchCodeGsPayloadFromXlsx) {
      throw new Error('Parser Sheet fallback belum siap.');
    }
    const payload = await window.ZymunoParsers.fetchCodeGsPayloadFromXlsx(
      cfg.spreadsheetId,
      localTp
    );
    if (Array.isArray(payload.evaluasi)) {
      lastSheetEvaluations = payload.evaluasi;
    }
    payload.sourceMode = 'sheet-fallback';
    writeStr(STORAGE_KEYS.DATA_CACHE, JSON.stringify(payload));
    return payload;
  }

  async function getEvaluations() {
    const cfg = getConfig();
    if (cfg.appsScriptUrl) {
      try {
        const res = await apiPost('getEvaluations', {});
        return res.items || [];
      } catch (_err) {
        // fallback ke lokal jika sedang dalam mode fallback
      }
    }
    const local = readJson(STORAGE_KEYS.EVAL_LOCAL, []);
    const byId = new Map();
    lastSheetEvaluations.forEach((x) => byId.set(String(x.id), x));
    local.forEach((x) => byId.set(String(x.id), x));
    return Array.from(byId.values()).sort((a, b) =>
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );
  }

  async function saveEvaluation(input) {
    const cfg = getConfig();
    if (cfg.appsScriptUrl) {
      try {
        const res = await apiPost('saveEvaluation', input);
        return { item: res.item || res, mode: 'apps-script' };
      } catch (err) {
        // jika Apps Script belum diset Anyone, simpan lokal + beri tahu errornya? Lempar supaya jelas
        throw err;
      }
    }
    const local = readJson(STORAGE_KEYS.EVAL_LOCAL, []);
    const now = new Date().toISOString();
    let item;
    if (input.id) {
      const ix = local.findIndex((x) => x.id === input.id);
      const prev = ix >= 0 ? local[ix] : lastSheetEvaluations.find((x) => x.id === input.id);
      const ver = prev ? Number(prev.version || 1) + 1 : Number(input.version || 1) + 1;
      item = Object.assign({}, prev || {}, input, {
        id: input.id,
        version: ver,
        createdAt: (prev && prev.createdAt) || now,
        updatedAt: now,
      });
      if (ix >= 0) local[ix] = item;
      else local.unshift(item);
    } else {
      item = Object.assign({}, input, {
        id: input.requestId || 'ev-' + Date.now(),
        version: 1,
        createdAt: now,
        updatedAt: now,
      });
      local.unshift(item);
    }
    writeStr(STORAGE_KEYS.EVAL_LOCAL, JSON.stringify(local));
    return { item: item, mode: 'local' };
  }

  async function uploadTinjauanFile(file, storeInput) {
    if (!window.ZymunoParsers) throw new Error('Parser XLSX belum dimuat.');
    const store = {
      id: storeInput.id,
      name: storeInput.name,
      kanal: storeInput.kanal === 'lazada' ? 'lazada' : 'shopee',
      status: storeInput.status || '',
    };
    const parsed = await window.ZymunoParsers.parseTinjauanProdukUploadFile(file, store);
    const cfg = getConfig();

    let driveFileUrl = '';
    let driveFolderUrl = '';
    let inserted = parsed.records.length;
    let updated = 0;
    let sheetSynced = false;
    let syncError = '';

    if (cfg.appsScriptUrl) {
      try {
        const fileBase64 = await window.ZymunoParsers.fileToBase64(file);
        const res = await apiPost('saveTinjauanProduk', {
          storeId: store.id,
          storeName: store.name,
          kanal: store.kanal,
          fileName: file.name,
          mimeType:
            file.type ||
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          fileBase64: fileBase64,
          records: parsed.records,
        });
        driveFileUrl = res.driveFileUrl || '';
        driveFolderUrl = res.driveFolderUrl || '';
        inserted = res.inserted != null ? res.inserted : parsed.records.length;
        updated = res.updated != null ? res.updated : 0;
        sheetSynced = true;
      } catch (e) {
        syncError = e && e.message ? e.message : String(e);
      }
    }

    const finalRecords = parsed.records.map((r) =>
      Object.assign({}, r, { driveFileUrl: driveFileUrl || r.driveFileUrl })
    );
    const existing = readJson(STORAGE_KEYS.TINJAUAN, []);
    const merged = window.ZymunoParsers.mergeTinjauanRecords(existing, finalRecords);
    writeStr(STORAGE_KEYS.TINJAUAN, JSON.stringify(merged));

    const cached = readJson(STORAGE_KEYS.DATA_CACHE, null);
    if (cached) {
      cached.tinjauanProduk = merged;
      writeStr(STORAGE_KEYS.DATA_CACHE, JSON.stringify(cached));
    }

    const logEntry = {
      id: 'tp-' + Date.now(),
      fileName: file.name,
      storeId: store.id,
      storeName: store.name,
      kanal: store.kanal,
      month: parsed.detectedMonths[0] || '',
      rowsCount: finalRecords.length,
      driveFileUrl: driveFileUrl || undefined,
      sheetSynced: sheetSynced,
      uploadedAt: new Date().toISOString(),
    };
    const logs = readJson(STORAGE_KEYS.TINJAUAN_LOGS, []);
    logs.unshift(logEntry);
    writeStr(STORAGE_KEYS.TINJAUAN_LOGS, JSON.stringify(logs.slice(0, 30)));

    return {
      records: merged,
      uploadedCount: finalRecords.length,
      detectedMonths: parsed.detectedMonths,
      driveFileUrl: driveFileUrl,
      driveFolderUrl: driveFolderUrl,
      inserted: inserted,
      updated: updated,
      sheetSynced: sheetSynced,
      syncError: syncError,
      logEntry: logEntry,
      logs: logs.slice(0, 30),
    };
  }

  async function pingAppsScript(url, apiKey) {
    return apiPost('ping', {}, url, apiKey);
  }

  function getTinjauanLocal() {
    return readJson(STORAGE_KEYS.TINJAUAN, []);
  }
  function getTinjauanLogs() {
    return readJson(STORAGE_KEYS.TINJAUAN_LOGS, []);
  }

  // Register Service Worker + PWA install button
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  window.ZymunoHybrid = {
    DEFAULT_GAS_URL: DEFAULT_GAS_URL,
    getConfig: getConfig,
    setConfig: setConfig,
    getCachedData: getCachedData,
    getAllData: getAllData,
    getEvaluations: getEvaluations,
    saveEvaluation: saveEvaluation,
    uploadTinjauanFile: uploadTinjauanFile,
    getTinjauanLocal: getTinjauanLocal,
    getTinjauanLogs: getTinjauanLogs,
    pingAppsScript: pingAppsScript,
  };
})();
