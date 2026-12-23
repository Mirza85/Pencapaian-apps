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
    SKU_CACHE: 'zymuno_shopee_sku_cache_v1',
  };
  const SKU_CACHE_TTL_MS = 60 * 60 * 1000;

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
    const variant = ['essential','men','femme'].includes(theme);
    if (variant) root.dataset.variant = theme;
    else delete root.dataset.variant;
    if (theme === 'dark' || theme === 'men') root.setAttribute('data-theme', 'dark');
    else if (theme === 'light' || variant) root.setAttribute('data-theme', 'light');
    else root.removeAttribute('data-theme');
  }

  function getConfig() {
    const themeRaw = readStr(STORAGE_KEYS.THEME, 'auto');
    const theme = ['dark','light','essential','men','femme'].includes(themeRaw) ? themeRaw : 'auto';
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

  async function uploadTinjauanFile(file, storeInput, dailyDate) {
    if (isReviewerRole()) throw new Error('Upload tidak tersedia dalam mode demo.');
    if (!window.ZymunoParsers) throw new Error('Parser XLSX belum dimuat.');
    const store = {
      id: storeInput.id,
      name: storeInput.name,
      kanal: storeInput.kanal === 'lazada' ? 'lazada' : 'shopee',
      status: storeInput.status || '',
    };
    const parsed = await window.ZymunoParsers.parseTinjauanProdukUploadFile(file, store, dailyDate);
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
    const cached = readJson(STORAGE_KEYS.DATA_CACHE, null);
    const current = window.ZymunoApp?.DATA?.tinjauanProduk || cached?.tinjauanProduk || [];
    const merge = window.ZymunoParsers.mergeTinjauanRecords;
    const local = merge(readJson(STORAGE_KEYS.TINJAUAN, []), finalRecords);
    writeStr(STORAGE_KEYS.TINJAUAN, JSON.stringify(local));
    const merged = merge(current, local);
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
      uploadedDate: finalRecords.length === 1 ? finalRecords[0].date : null,
      hourly: parsed.hourly,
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

  // Auth & Shopee API Gateway (Cloudflare Worker /api/*)
  const AUTH_KEY = 'zymuno_auth_session_v1';
  const REVIEWER_EVAL_KEY = 'zymuno_reviewer_eval_v1';

  function getSession() {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.token || !parsed.user) return null;
      if (parsed.user.exp && Date.now() > parsed.user.exp) {
        localStorage.removeItem(AUTH_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function setSession(session) {
    try {
      if (session) localStorage.setItem(AUTH_KEY, JSON.stringify(session));
      else {
        localStorage.removeItem(AUTH_KEY);
        localStorage.removeItem(STORAGE_KEYS.SKU_CACHE);
      }
    } catch {}
  }

  function isReviewerRole() {
    const s = getSession();
    return Boolean(s && s.user && s.user.role === 'reviewer');
  }

  function isAdminRole() {
    const s = getSession();
    return Boolean(s && s.user && s.user.role === 'admin');
  }

  async function apiJson(path, opts) {
    const sess = getSession();
    const headers = Object.assign(
      { 'Content-Type': 'application/json' },
      (opts && opts.headers) || {}
    );
    if (sess && sess.token) {
      headers.Authorization = 'Bearer ' + sess.token;
    }
    const res = await fetch(path, Object.assign({}, opts || {}, { headers }));
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (res.status === 401 && sess) {
      setSession(null);
      window.dispatchEvent(new CustomEvent('zymuno:unauthorized'));
    }
    if (!res.ok || (data && data.ok === false)) {
      throw new Error((data && data.error) || 'HTTP ' + res.status);
    }
    return data || {};
  }

  async function login(username, password) {
    const res = await apiJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: String(username || '').trim(), password: String(password || '') }),
    });
    const session = { token: res.token, user: res.user };
    setSession(session);
    return session;
  }

  async function verifySession() {
    const sess = getSession();
    if (!sess) return null;
    try {
      const res = await apiJson('/api/auth/session', { method: 'GET' });
      const updated = { token: sess.token, user: res.user };
      setSession(updated);
      return updated;
    } catch {
      setSession(null);
      return null;
    }
  }

  async function getGoogleAuthConfig() {
    return apiJson('/api/auth/google-config', { method: 'GET' });
  }

  async function loginWithGoogle(credential) {
    const res = await apiJson('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    });
    const session = { token: res.token, user: res.user };
    setSession(session);
    return session;
  }

  function sendHeartbeat(page, force) {
    const sess = getSession();
    if (!sess) return Promise.resolve({ ok: false });
    return apiJson('/api/auth/heartbeat', {
      method: 'POST',
      body: JSON.stringify({ page: page || 'overview', force: Boolean(force) }),
    });
  }

  function getOnlinePresence() {
    return apiJson('/api/auth/presence', { method: 'GET' });
  }

  async function syncAuthUsersToSheet(users) {
    if (!isAdminRole() || !getConfig().appsScriptUrl) {
      return { ok: false, skipped: true };
    }
    return apiPost('syncAuthUsers', { users: Array.isArray(users) ? users : [] });
  }

  async function restoreAuthUsersFromSheet(replace) {
    if (!isAdminRole() || !getConfig().appsScriptUrl) {
      throw new Error('URL Apps Script belum dikonfigurasi.');
    }
    const shRes = await apiPost('getAuthUsers', {});
    const sheetUsers = (shRes && Array.isArray(shRes.users)) ? shRes.users : [];
    const impRes = await apiJson('/api/auth/users', {
      method: 'POST',
      body: JSON.stringify({ action: 'import_users', users: sheetUsers, replace: Boolean(replace) }),
    });
    return Object.assign({}, impRes, { sheetCount: sheetUsers.length });
  }

  async function getAuthUsers() {
    let res = await apiJson('/api/auth/users?include_hash=1', { method: 'GET' });
    const kvUsers = Array.isArray(res.kvUsers) ? res.kvUsers : [];
    if (!kvUsers.length && isAdminRole() && getConfig().appsScriptUrl) {
      try {
        const shRes = await apiPost('getAuthUsers', {});
        const sheetUsers = (shRes && Array.isArray(shRes.users)) ? shRes.users : [];
        if (sheetUsers.length) {
          await apiJson('/api/auth/users', {
            method: 'POST',
            body: JSON.stringify({ action: 'import_users', users: sheetUsers }),
          });
          res = await apiJson('/api/auth/users?include_hash=1', { method: 'GET' });
          res.restoredFromSheet = true;
        }
      } catch {}
    }
    return res;
  }

  async function saveAuthUser(payload) {
    const res = await apiJson('/api/auth/users', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
    let sheetSync = null;
    if (Array.isArray(res.kvUsers) && isAdminRole() && getConfig().appsScriptUrl) {
      try {
        sheetSync = await syncAuthUsersToSheet(res.kvUsers);
      } catch (e) {
        sheetSync = { ok: false, error: e && e.message ? e.message : String(e) };
      }
    }
    return Object.assign({}, res, { sheetSync });
  }

  async function deleteAuthUser(id) {
    const res = await apiJson('/api/auth/users?id=' + encodeURIComponent(id), { method: 'DELETE' });
    let sheetSync = null;
    if (Array.isArray(res.kvUsers) && isAdminRole() && getConfig().appsScriptUrl) {
      try {
        sheetSync = await syncAuthUsersToSheet(res.kvUsers);
      } catch (e) {
        sheetSync = { ok: false, error: e && e.message ? e.message : String(e) };
      }
    }
    return Object.assign({}, res, { sheetSync });
  }

  function saveGoogleAuthConfig(clientId) {
    return apiJson('/api/auth/users', {
      method: 'POST',
      body: JSON.stringify({ action: 'google_config', clientId: String(clientId || '').trim() }),
    });
  }

  function logout() {
    const sess = getSession();
    if (sess && sess.token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + sess.token },
        keepalive: true,
      }).catch(() => {});
    }
    clearSkuCache();
    setSession(null);
  }

  function buildReviewerDemoData() {
    const buildMonthDays = (year, monthIdx, dim, lastDay, mult) => {
      const days = [];
      for (let d = 1; d <= lastDay; d++) {
        const w = (d % 7 === 0 || d % 7 === 6) ? 1.15 : 0.96;
        const shOmz = Math.round((4200000 + d * 85000) * mult * w);
        const lzOmz = Math.round((1350000 + d * 24000) * mult * w);
        const totOmz = shOmz + lzOmz;
        const shCls = Math.round(shOmz / 195000);
        const lzCls = Math.round(lzOmz / 195000);
        const shBot = Math.round(shCls * 1.45);
        const lzBot = Math.round(lzCls * 1.38);
        const shRet = Math.round(shOmz * 0.025);
        const lzRet = Math.round(lzOmz * 0.032);
        const totRet = shRet + lzRet;
        const shIklan = Math.round(shOmz * 0.11);
        const lzIklan = Math.round(lzOmz * 0.09);
        const shPlat = Math.round(shOmz * 0.075);
        const lzPlat = Math.round(lzOmz * 0.068);
        const shNon = Math.round(shOmz * 0.018);
        const lzNon = Math.round(lzOmz * 0.015);
        const shB = shIklan + shPlat + shNon;
        const lzB = lzIklan + lzPlat + lzNon;
        const makeCh = (cls, bot, go, rv, ik, pl, ni, b) => [
          cls, bot, go,
          Math.max(0, cls - Math.round(cls * 0.02)),
          Math.max(0, bot - Math.round(bot * 0.02)),
          go - rv,
          ik, pl, ni, b,
          Math.round(cls * 0.02), Math.round(bot * 0.02), rv,
        ];
        days.push([
          d,
          makeCh(shCls + lzCls, shBot + lzBot, totOmz, totRet, shIklan + lzIklan, shPlat + lzPlat, shNon + lzNon, shB + lzB),
          makeCh(shCls, shBot, shOmz, shRet, shIklan, shPlat, shNon, shB),
          makeCh(lzCls, lzBot, lzOmz, lzRet, lzIklan, lzPlat, lzNon, lzB),
        ]);
      }
      return days;
    };

    const mkAkRows = (lastDay, factor) => {
      const rows = [];
      for (let d = 1; d <= lastDay; d++) {
        const iklan = Math.round((850000 + d * 18000) * factor);
        const non = Math.round(iklan * 0.14);
        const gOmz = Math.round(iklan * 3.1);
        const nOmz = Math.round(gOmz * 0.96);
        const lead = Math.round(iklan / 11500);
        const cls = Math.max(1, Math.round(lead * 0.42));
        const bot = Math.round(cls * 1.45);
        rows.push([d, iklan, iklan, non, gOmz, nOmz, lead, cls, bot, 0, 0]);
      }
      return rows;
    };

    const mkCrmRows = (lastDay, factor) => {
      const rows = [];
      for (let d = 1; d <= lastDay; d++) {
        const cls = Math.max(1, Math.round((8 + (d % 5)) * factor));
        const bot = Math.round(cls * 1.6);
        const omz = bot * 145000;
        const biaya = Math.round(omz * 0.075);
        rows.push([d, cls, bot, omz, biaya]);
      }
      return rows;
    };

    const stores = [
      { id: 'sandbox_s1', name: 'Sandbox Demo Store ID', kanal: 'shopee', status: 'Mall' },
      { id: 'sandbox_s2', name: 'Sandbox Demo Outlet', kanal: 'shopee', status: 'Non Mall' },
    ];

    const mkIklanStore = (lastDay, mult) => {
      const rows = [];
      for (let d = 1; d <= lastDay; d++) {
        const bKw = Math.round((240000 + d * 6000) * mult);
        const bLv = Math.round((155000 + d * 4200) * mult);
        const sub = -Math.round((bKw + bLv) * 0.08);
        const oKw = Math.round(bKw * 6.4);
        const oLv = Math.round(bLv * 5.8);
        rows.push([d, bKw, bLv, sub, oKw, oLv]);
      }
      return rows;
    };

    const mkVarStore = (lastDay, mult) => {
      const rows = [];
      for (let d = 1; d <= lastDay; d++) {
        const bE = Math.round(180000 * mult), oE = Math.round(920000 * mult), pE = Math.max(1, Math.round(5 * mult));
        const bM = Math.round(95000 * mult), oM = Math.round(510000 * mult), pM = Math.max(1, Math.round(3 * mult));
        const bF = Math.round(125000 * mult), oF = Math.round(690000 * mult), pF = Math.max(1, Math.round(4 * mult));
        rows.push([d, bE, oE, pE, bM, oM, pM, bF, oF, pF]);
      }
      return rows;
    };

    const mkDemoTp = (year, month, lastDay) => {
      const recs = [];
      const ym = year + '-' + (month < 10 ? '0' : '') + month;
      for (let d = 1; d <= lastDay; d++) {
        const dt = ym + '-' + (d < 10 ? '0' : '') + d;
        const wave = (d % 7 === 0 || d % 7 === 6) ? 1.16 : 0.96;
        stores.forEach((st, idx) => {
          const factor = idx === 0 ? 1.0 : 0.58;
          const visitors = Math.round((2400 + d * 65) * factor * wave);
          const views = Math.round(visitors * 2.15);
          const atc = Math.round(visitors * 0.14);
          const buyers = Math.max(1, Math.round(visitors * 0.032));
          const rev = buyers * 188000;
          recs.push({
            id: st.id + '|' + dt,
            date: dt,
            month: ym,
            storeId: st.id,
            storeName: st.name,
            kanal: st.kanal,
            pengunjungProduk: visitors,
            halamanDilihat: views,
            produkDikunjungi: Math.round(visitors * 1.35),
            melihatTanpaMembeli: Math.round(visitors * 0.86),
            tingkatTanpaMembeli: 0.86,
            klikPencarian: Math.round(visitors * 0.28),
            suka: Math.round(visitors * 0.05),
            pengunjungKeranjang: atc,
            produkKeranjang: Math.round(atc * 1.3),
            tingkatKeranjang: 0.14,
            pembeliDibuat: buyers,
            produkDibuat: Math.round(buyers * 1.4),
            skuDipesan: Math.round(buyers * 1.2),
            penjualanDibuat: rev,
            konversiDibuat: 0.032,
            pembeliSiapDikirim: Math.max(1, Math.round(buyers * 0.92)),
            produkSiapDikirim: Math.round(buyers * 1.3),
            skuSiapDikirim: Math.round(buyers * 1.15),
            penjualanSiapDikirim: Math.round(rev * 0.92),
            konversiSiapDikirim: 0.029,
            rasioSiapVsDibuat: 0.92,
          });
        });
      }
      return recs;
    };

    return {
      version: 3,
      sourceMode: 'sandbox-demo',
      generatedAt: new Date().toISOString(),
      errors: {},
      marketplace: {
        fields: ['gClosing', 'gBotol', 'gOmzet', 'nClosing', 'nBotol', 'nOmzet', 'iklan', 'platform', 'nonIklan', 'biaya', 'rPaket', 'rBotol', 'rValue'],
        channels: ['total', 'shopee', 'lazada'],
        generatedAt: new Date().toISOString(),
        months: [
          { key: '2026-12', label: 'Desember 2026 (Sandbox Demo)', year: 2026, month: 12, daysInMonth: 31, lastDay: 15, breakdown: true, warnings: ['Mode Reviewer Shopee Go-Live: Data yang tampil adalah data simulasi Sandbox (bukan data live internal).'], days: buildMonthDays(2026, 11, 31, 15, 1.0) },
          { key: '2026-11', label: 'November 2026 (Sandbox Demo)', year: 2026, month: 11, daysInMonth: 30, lastDay: 30, breakdown: true, warnings: [], days: buildMonthDays(2026, 10, 30, 30, 0.92) },
        ],
      },
      akuisisi: {
        fields: ['biaya', 'iklan', 'nonIklan', 'gOmzet', 'nOmzet', 'lead', 'closing', 'botol', 'rPaket', 'rBotol'],
        variants: [{ key: 'essential', label: 'Essential' }, { key: 'men', label: 'For Men' }, { key: 'femme', label: 'For Femme' }],
        includesNonIklan: false,
        warnings: [],
        months: [
          { key: '2026-12', label: 'Desember 2026', year: 2026, month: 12, daysInMonth: 31, lastDay: 15, lastAnyDay: 15, warnings: [], variants: { essential: mkAkRows(15, 1.0), men: mkAkRows(15, 0.55), femme: mkAkRows(15, 0.72) } },
          { key: '2026-11', label: 'November 2026', year: 2026, month: 11, daysInMonth: 30, lastDay: 30, lastAnyDay: 30, warnings: [], variants: { essential: mkAkRows(30, 0.94), men: mkAkRows(30, 0.52), femme: mkAkRows(30, 0.68) } },
        ],
      },
      crm: {
        fields: ['closing', 'botol', 'omzet', 'biaya'],
        variants: [{ key: 'essential', label: 'Essential' }, { key: 'men', label: 'For Men' }, { key: 'femme', label: 'For Femme' }],
        warnings: [],
        months: [
          { key: '2026-12', label: 'Desember 2026', year: 2026, month: 12, daysInMonth: 31, lastDay: 15, lastAnyDay: 15, warnings: [], variants: { essential: mkCrmRows(15, 1.0), men: mkCrmRows(15, 0.5), femme: mkCrmRows(15, 0.7) } },
          { key: '2026-11', label: 'November 2026', year: 2026, month: 11, daysInMonth: 30, lastDay: 30, lastAnyDay: 30, warnings: [], variants: { essential: mkCrmRows(30, 0.9), men: mkCrmRows(30, 0.48), femme: mkCrmRows(30, 0.66) } },
        ],
      },
      iklan: {
        stores: stores,
        types: [{ key: 'keyword', label: 'Iklan Keyword' }, { key: 'live', label: 'Iklan Live' }],
        months: [
          { key: '2026-12', label: 'Desember 2026', year: 2026, month: 12, daysInMonth: 31, lastDay: 15, lastAnyDay: 15, warnings: [], stores: { sandbox_s1: mkIklanStore(15, 1.0), sandbox_s2: mkIklanStore(15, 0.6) } },
          { key: '2026-11', label: 'November 2026', year: 2026, month: 11, daysInMonth: 30, lastDay: 30, lastAnyDay: 30, warnings: [], stores: { sandbox_s1: mkIklanStore(30, 0.9), sandbox_s2: mkIklanStore(30, 0.55) } },
        ],
      },
      varian: {
        stores: stores,
        fields: ['biaya', 'omzet', 'pesanan'],
        variants: ['essential', 'men', 'femme'],
        months: [
          { key: '2026-12', label: 'Desember 2026', year: 2026, month: 12, daysInMonth: 31, lastDay: 15, lastAnyDay: 15, warnings: [], stores: { sandbox_s1: mkVarStore(15, 1.0), sandbox_s2: mkVarStore(15, 0.65) } },
          { key: '2026-11', label: 'November 2026', year: 2026, month: 11, daysInMonth: 30, lastDay: 30, lastAnyDay: 30, warnings: [], stores: { sandbox_s1: mkVarStore(30, 0.92), sandbox_s2: mkVarStore(30, 0.6) } },
        ],
      },
      tinjauanProduk: mkDemoTp(2026, 11, 30).concat(mkDemoTp(2026, 12, 15)),
      evaluasi: [],
    };
  }

  const _origGetCachedData = getCachedData;
  const _origGetAllData = getAllData;
  const _origGetEvaluations = getEvaluations;
  const _origSaveEvaluation = saveEvaluation;
  const _origUploadTinjauanFile = uploadTinjauanFile;

  function safeGetCachedData() {
    if (!getSession() || isReviewerRole()) return null;
    return _origGetCachedData();
  }

  async function safeGetAllData(force, usePublicFallback) {
    if (isReviewerRole()) {
      return buildReviewerDemoData();
    }
    return _origGetAllData(force, usePublicFallback);
  }

  async function safeGetEvaluations() {
    if (isReviewerRole()) {
      try { return JSON.parse(localStorage.getItem(REVIEWER_EVAL_KEY) || '[]'); } catch { return []; }
    }
    return _origGetEvaluations();
  }

  async function safeSaveEvaluation(ev) {
    if (isReviewerRole()) {
      const list = await safeGetEvaluations();
      const item = Object.assign({ id: 'demo_' + Date.now() }, ev);
      list.unshift(item);
      localStorage.setItem(REVIEWER_EVAL_KEY, JSON.stringify(list));
      return { ok: true, id: item.id, mode: 'reviewer-sandbox' };
    }
    return _origSaveEvaluation(ev);
  }

  async function safeUploadTinjauanFile(file, store, dailyDate) {
    return _origUploadTinjauanFile(file, store, dailyDate);
  }

  function skuCacheScopeKey(opts) {
    const sess = getSession();
    const role = (sess && sess.user && sess.user.role) || 'anon';
    const demo = opts && opts.demo ? 'demo' : 'auto';
    const shopId = (opts && opts.shop_id) || 'all';
    return role + '|' + demo + '|' + shopId;
  }
  function clearSkuCache() {
    try {
      localStorage.removeItem(STORAGE_KEYS.SKU_CACHE);
    } catch {}
  }
  function getCachedSkuData(opts) {
    const store = readJson(STORAGE_KEYS.SKU_CACHE, null);
    if (!store || typeof store !== 'object') return null;
    const now = Date.now();
    const key = skuCacheScopeKey(opts);
    const entry = store[key];
    if (entry && entry.data && now - Number(entry.cachedAt || 0) < SKU_CACHE_TTL_MS) {
      return entry;
    }
    const shopId = (opts && opts.shop_id) || 'all';
    if (shopId !== 'all') {
      const allEntry = store[skuCacheScopeKey(Object.assign({}, opts, { shop_id: 'all' }))];
      if (allEntry && allEntry.data && now - Number(allEntry.cachedAt || 0) < SKU_CACHE_TTL_MS) {
        const allItems = Array.isArray(allEntry.data.items) ? allEntry.data.items : [];
        return {
          cachedAt: allEntry.cachedAt,
          shops: allEntry.shops || [],
          data: Object.assign({}, allEntry.data, {
            items: allItems.filter((it) => String(it.shop_id) === String(shopId)),
          }),
        };
      }
    }
    return null;
  }
  function setCachedSkuData(opts, data, shops) {
    if (!data) return;
    const store = readJson(STORAGE_KEYS.SKU_CACHE, {}) || {};
    const now = Date.now();
    Object.keys(store).forEach((k) => {
      if (!store[k] || now - Number(store[k].cachedAt || 0) >= SKU_CACHE_TTL_MS) {
        delete store[k];
      }
    });
    const keys = Object.keys(store);
    if (keys.length >= 8) delete store[keys[0]];
    store[skuCacheScopeKey(opts)] = {
      cachedAt: now,
      shops: Array.isArray(shops) ? shops : [],
      data: data,
    };
    writeStr(STORAGE_KEYS.SKU_CACHE, JSON.stringify(store));
  }

  function getShopeeConfig() { return apiJson('/api/shopee/config', { method: 'GET' }); }
  function saveShopeeConfig(payload) { clearSkuCache(); return apiJson('/api/shopee/config', { method: 'POST', body: JSON.stringify(payload) }); }
  function getShopeeAuthUrl() { return apiJson('/api/shopee/auth-url', { method: 'GET' }); }
  function getShopeeShops() { return apiJson('/api/shopee/shops', { method: 'GET' }); }
  function disconnectShopeeShop(shopId) { clearSkuCache(); return apiJson('/api/shopee/shops?shop_id=' + encodeURIComponent(shopId), { method: 'DELETE' }); }
  function refreshShopeeShop(shopId) { clearSkuCache(); return apiJson('/api/shopee/shops', { method: 'POST', body: JSON.stringify({ shop_id: shopId }) }); }
  // Read-only reporting. Never invoke sync or import while opening a dashboard.
  async function readMarketingArchive(fn, demo) {
    const res = await apiJson('/api/shopee/archive?fn=' + encodeURIComponent(fn) +
      '&shop_id=all&month=all&demo=' + (demo ? '1' : '0'), { method: 'GET' });
    if (!Array.isArray(res.items) || Boolean(res.isDemo) !== Boolean(demo)) {
      throw new Error('Respons arsip tidak sesuai mode.');
    }
    res.source = demo ? 'Demo' : 'KV';
    if (!demo && !res.items.length && isAdminRole() && getConfig().appsScriptUrl) {
      const sheet = await getShopeeArchiveFromSheet({ fn, month:'all', shop_id:'all' });
      if (sheet.items && sheet.items.length) {
        res.items = sheet.items;
        res.source = 'Sheets';
        res.lastSync = '';
        if (fn === 'ads') {
          const unique = new Map();
          for (const row of res.items) {
            const campaigns = row.campaigns_json || row.campaigns;
            if (!Array.isArray(campaigns)) continue;
            for (const c of campaigns) {
              if (c.shop_id && c.month && c.campaign_id) unique.set([c.shop_id,c.month,c.campaign_id].join('|'),c);
            }
          }
          res.campaigns = Array.from(unique.values());
        }
      }
    }
    return res;
  }
  function fetchShopeeData(opts) {
    const fn = (opts && opts.fn) || 'returns';
    const shopId = (opts && opts.shop_id) || 'all';
    const month = (opts && opts.month) || '';
    const days = (opts && opts.days) || 30;
    const demo = opts && opts.demo ? '1' : '0';
    return apiJson(
      '/api/shopee/data?fn=' + encodeURIComponent(fn) +
      '&shop_id=' + encodeURIComponent(shopId) +
      (month ? '&month=' + encodeURIComponent(month) : '') +
      '&days=' + encodeURIComponent(days) +
      '&demo=' + demo,
      { method: 'GET' }
    ).then(async (res) => {
      // Auto-sync initial batch to Google Sheet (Opsi B) non-blockingly for admin
      if (!res.isDemo && isAdminRole()) {
        if (res.syncedNow && Array.isArray(res.items) && res.items.length) {
          saveShopeeArchiveToSheet(fn, res.items, res.campaigns).catch(() => {});
        } else if ((!res.items || !res.items.length) && getConfig().appsScriptUrl) {
          // Attempt Sheet hydration into KV if Sheet already holds older archive rows
          try {
            const shRes = await getShopeeArchiveFromSheet({ fn, month, shop_id: shopId });
            const shItems = (shRes && shRes.items) || [];
            if (shItems.length) {
              await importShopeeRecords(fn, shItems).catch(() => {});
              res.items = shItems;
              res.hydratedFromSheet = true;
            }
          } catch {}
        }
      }
      return res;
    });
  }
  function saveShopeeUserId(shopId, userId) {
    return apiJson('/api/shopee/shops', {
      method: 'POST',
      body: JSON.stringify({ shop_id: shopId, user_id: userId }),
    });
  }
  function importShopeeRecords(fn, records, campaigns) {
    return apiJson('/api/shopee/import', {
      method: 'POST',
      body: JSON.stringify({ fn, records: records || [], campaigns: campaigns || [] }),
    });
  }
  async function getShopeeArchiveFromSheet(opts) {
    if (!isAdminRole() || !getConfig().appsScriptUrl) return { ok: false, items: [] };
    return apiPost('getShopeeArchive', {
      fn: (opts && opts.fn) || '',
      month: (opts && opts.month) || '',
      shop_id: (opts && opts.shop_id) || 'all',
    });
  }
  async function saveShopeeArchiveToSheet(fn, records, campaigns, fileMeta) {
    if (!isAdminRole() || !getConfig().appsScriptUrl || !Array.isArray(records) || !records.length) {
      return { ok: false, skipped: true };
    }
    const payloadRecords = records.map((r, idx) => {
      if (fn === 'ads' && idx === 0 && Array.isArray(campaigns) && campaigns.length) {
        return Object.assign({}, r, { campaigns_json: campaigns });
      }
      return r;
    });
    return apiPost('saveShopeeArchive', Object.assign({
      fn,
      records: payloadRecords,
    }, fileMeta || {}));
  }
  async function syncShopeeData(opts) {
    const fn = (opts && opts.fn) || 'returns';
    const res = await apiJson('/api/shopee/sync', {
      method: 'POST',
      body: JSON.stringify({
        fn,
        shop_id: (opts && opts.shop_id) || 'all',
        month: (opts && opts.month) || '',
        days: Number((opts && opts.days) || 30),
        session_ids: (opts && opts.session_ids) || [],
        user_id: (opts && opts.user_id) || '',
      }),
    });
    let sheetResult = null;
    if (isAdminRole() && Array.isArray(res.touchedItems) && res.touchedItems.length && getConfig().appsScriptUrl) {
      try {
        sheetResult = await saveShopeeArchiveToSheet(fn, res.touchedItems, res.touchedCampaigns || res.campaigns);
      } catch (e) {
        sheetResult = { ok: false, error: e && e.message ? e.message : String(e) };
      }
    }
    if (fn === 'sku') clearSkuCache();
    return Object.assign({}, res, { sheetResult });
  }
  function wibDateOffsetStr(daysAgo) {
    return new Date(Date.now() + 7 * 3600000 - daysAgo * 86400000).toISOString().slice(0, 10);
  }
  async function syncShopeeOrdersIncremental(opts) {
    const shops = Array.isArray(opts && opts.shops) ? opts.shops : [];
    const days = Math.min(90, Math.max(1, Number((opts && opts.days) || 30)));
    const forceAll = Boolean(opts && opts.forceAll);
    const onProgress = typeof (opts && opts.onProgress) === 'function' ? opts.onProgress : function () {};
    if (!shops.length) throw new Error('Belum ada toko Shopee terhubung untuk di-sync.');

    // Ambil daftar arsip lintas bulan agar tanggal lama (>2 hari lalu) yang sudah ada bisa di-skip otomatis
    onProgress({ phase: 'check', text: 'Memeriksa arsip pesanan harian di Cloudflare KV...' });
    const existingRes = await apiJson('/api/shopee/data?fn=orders&shop_id=all&month=all&demo=0', { method: 'GET' }).catch(() => ({ items: [] }));
    const existingList = (existingRes && existingRes.items) || [];
    const archivedSet = new Set(
      existingList.map((it) => `${it.shop_id}|${it.date}`)
    );
    const liveMap = new Map(existingList.map((it) => [it.id || `${it.shop_id}|${it.date}`, it]));

    const allDates = [];
    for (let d = 0; d < days; d++) allDates.push(wibDateOffsetStr(d));

    let syncedDays = 0;
    let skippedDays = 0;
    let totalOrdersProcessed = 0;
    let insSum = 0;
    let updSum = 0;
    let sheetOk = false;
    let sheetErr = '';
    const allWarnings = [];
    const hasSheet = Boolean(isAdminRole() && getConfig().appsScriptUrl);

    for (let sIdx = 0; sIdx < shops.length; sIdx++) {
      const shop = shops[sIdx];
      const sid = String(shop.shop_id);
      const sName = shop.shop_name || ('Shop #' + sid);
      const targetDates = allDates.filter((dt, dayIdx) => {
        if (forceAll || dayIdx <= 2) return true;
        if (archivedSet.has(`${sid}|${dt}`)) {
          skippedDays++;
          return false;
        }
        return true;
      });
      if (!targetDates.length) continue;

      const shopRecords = [];
      let pendingKvBatch = [];
      for (let dIdx = 0; dIdx < targetDates.length; dIdx++) {
        const dt = targetDates[dIdx];
        let cursor = '';
        let hasMore = true;
        let chunkNo = 0;
        const acc = {
          id: `${sid}|${dt}`,
          shop_id: sid,
          shop_name: sName,
          month: dt.slice(0, 7),
          date: dt,
          total_orders: 0, total_qty: 0, total_omzet: 0,
          seller_orders: 0, seller_qty: 0, seller_omzet: 0,
          fbs_orders: 0, fbs_qty: 0, fbs_omzet: 0,
          cancelled_orders: 0, unpaid_orders: 0,
          sku_json: [],
          synced_at: new Date().toISOString(),
        };
        const skuMap = new Map();

        while (hasMore) {
          chunkNo++;
          onProgress({
            phase: 'fetch',
            shopIndex: sIdx + 1,
            shopTotal: shops.length,
            shopName: sName,
            date: dt,
            dateIndex: dIdx + 1,
            dateTotal: targetDates.length,
            chunkNo,
            ordersSoFar: totalOrdersProcessed + acc.total_orders,
            text: `Toko ${sIdx + 1}/${shops.length}: ${sName} • Tgl ${dt} (${dIdx + 1}/${targetDates.length})${chunkNo > 1 ? ' batch #' + chunkNo : ''} • ${totalOrdersProcessed + acc.total_orders} pesanan...`,
          });
          const res = await apiJson('/api/shopee/sync', {
            method: 'POST',
            body: JSON.stringify({ fn: 'orders', shop_id: sid, date: dt, cursor }),
          });
          if (Array.isArray(res.warnings) && res.warnings.length) {
            res.warnings.forEach((w) => { if (allWarnings.indexOf(w) < 0) allWarnings.push(w); });
          }
          const st = res.stats || {};
          acc.total_orders += Number(st.total_orders || 0);
          acc.total_qty += Number(st.total_qty || 0);
          acc.total_omzet += Number(st.total_omzet || 0);
          acc.seller_orders += Number(st.seller_orders || 0);
          acc.seller_qty += Number(st.seller_qty || 0);
          acc.seller_omzet += Number(st.seller_omzet || 0);
          acc.fbs_orders += Number(st.fbs_orders || 0);
          acc.fbs_qty += Number(st.fbs_qty || 0);
          acc.fbs_omzet += Number(st.fbs_omzet || 0);
          acc.cancelled_orders += Number(st.cancelled_orders || 0);
          acc.unpaid_orders += Number(st.unpaid_orders || 0);
          (st.sku_rows || []).forEach((sr) => {
            const skKey = `${sr.item_id || ''}|${sr.sku || sr.product_name || ''}`;
            const prev = skuMap.get(skKey) || {
              item_id: sr.item_id || '',
              sku: sr.sku || '',
              product_name: sr.product_name || '-',
              seller_orders: 0, seller_qty: 0, seller_omzet: 0,
              fbs_orders: 0, fbs_qty: 0, fbs_omzet: 0,
            };
            prev.seller_orders += Number(sr.seller_orders || 0);
            prev.seller_qty += Number(sr.seller_qty || 0);
            prev.seller_omzet += Number(sr.seller_omzet || 0);
            prev.fbs_orders += Number(sr.fbs_orders || 0);
            prev.fbs_qty += Number(sr.fbs_qty || 0);
            prev.fbs_omzet += Number(sr.fbs_omzet || 0);
            skuMap.set(skKey, prev);
          });
          hasMore = Boolean(res.hasMore && res.nextCursor);
          cursor = res.nextCursor || '';
        }

        acc.sku_json = Array.from(skuMap.values())
          .sort((a, b) => (b.seller_orders + b.fbs_orders) - (a.seller_orders + a.fbs_orders))
          .slice(0, 40);
        acc.synced_at = new Date().toISOString();
        shopRecords.push(acc);
        pendingKvBatch.push(acc);
        liveMap.set(acc.id, acc);
        syncedDays++;
        totalOrdersProcessed += acc.total_orders;

        if (pendingKvBatch.length >= 3 || dIdx === targetDates.length - 1) {
          await importShopeeRecords('orders', pendingKvBatch, []);
          pendingKvBatch = [];
          const liveItems = Array.from(liveMap.values()).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
          onProgress({
            phase: 'checkpoint',
            liveItems,
            text: `Toko ${sIdx + 1}/${shops.length}: ${sName} • ${dIdx + 1}/${targetDates.length} hari tersimpan ke KV (${totalOrdersProcessed} pesanan valid)...`,
          });
        }
      }

      if (shopRecords.length && hasSheet) {
        onProgress({ phase: 'save', text: `Menyimpan ${shopRecords.length} hari ${sName} ke Google Sheet...` });
        try {
          const shRes = await saveShopeeArchiveToSheet('orders', shopRecords, []);
          if (shRes && shRes.ok) {
            sheetOk = true;
            insSum += Number(shRes.inserted || 0);
            updSum += Number(shRes.updated || 0);
          }
        } catch (e) {
          if (!sheetErr) sheetErr = e && e.message ? e.message : String(e);
        }
      }
    }

    return {
      ok: true,
      syncedDays,
      skippedDays,
      totalOrdersProcessed,
      sheetResult: hasSheet ? (sheetOk ? { ok: true, inserted: insSum, updated: updSum } : (sheetErr ? { ok: false, error: sheetErr } : null)) : null,
      warnings: allWarnings,
    };
  }
  async function uploadShopeeMediaFile(file, store, kind) {
    if (!window.ZymunoParsers || !window.ZymunoParsers.parseShopeeMediaUploadFile) {
      throw new Error('Parser Live/Video XLSX belum dimuat.');
    }
    if (isReviewerRole()) {
      throw new Error('Mode demo reviewer hanya menggunakan data simulasi Sandbox.');
    }
    const parsed = await window.ZymunoParsers.parseShopeeMediaUploadFile(file, store, kind);
    await importShopeeRecords(kind, parsed.records, []);
    let sheetResult = null;
    if (getConfig().appsScriptUrl) {
      try {
        const fileBase64 = await window.ZymunoParsers.fileToBase64(file);
        sheetResult = await saveShopeeArchiveToSheet(kind, parsed.records, [], {
          fileName: file.name,
          mimeType: file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          fileBase64,
          storeName: (store && (store.shop_name || store.name)) || 'Shopee',
          shop_id: (store && (store.shop_id || store.id)) || 'manual',
        });
      } catch (e) {
        sheetResult = { ok: false, error: e && e.message ? e.message : String(e) };
      }
    }
    return {
      uploadedCount: parsed.records.length,
      months: parsed.months,
      fileName: parsed.fileName,
      sheetResult,
    };
  }
  async function getMarketingActivities() {
    const res = await apiJson('/api/marketing/activities', { method: 'GET' });
    if (res && res.ok && !res.isDemo && window.ZymunoApp && window.ZymunoApp.DATA) {
      window.ZymunoApp.DATA.aktivitas = res.items || [];
    }
    return res;
  }
  async function mirrorActivitiesViaAppsScript(items, logs) {
    if (!isAdminRole() || !getConfig().appsScriptUrl) return null;
    try {
      const shRes = await apiPost('syncMarketingActivities', { activities: items || [], logs: Array.isArray(logs) ? logs : undefined });
      return shRes && shRes.ok ? shRes : { ok: false, error: (shRes && shRes.error) || 'Gagal tulis sheet.' };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  }
  async function saveMarketingActivity(activity) {
    const res = await apiJson('/api/marketing/activities', {
      method: 'POST',
      body: JSON.stringify(activity || {}),
    });
    if ((!res.sheetSync || !res.sheetSync.ok) && isAdminRole() && getConfig().appsScriptUrl) {
      const fallback = await mirrorActivitiesViaAppsScript(res.items || [], res.logs);
      if (fallback) res.sheetSync = fallback;
    }
    return res;
  }
  async function deleteMarketingActivity(id) {
    const res = await apiJson('/api/marketing/activities?id=' + encodeURIComponent(id), {
      method: 'DELETE',
    });
    if ((!res.sheetSync || !res.sheetSync.ok) && isAdminRole() && getConfig().appsScriptUrl) {
      const fallback = await mirrorActivitiesViaAppsScript(res.items || [], res.logs);
      if (fallback) res.sheetSync = fallback;
    }
    return res;
  }
  async function syncMarketingActivitiesToSheet() {
    const res = await apiJson('/api/marketing/activities', {
      method: 'POST',
      body: JSON.stringify({ action: 'sync_sheet' }),
    });
    if ((!res.sheetSync || !res.sheetSync.ok) && isAdminRole() && getConfig().appsScriptUrl) {
      const fallback = await mirrorActivitiesViaAppsScript(res.items || [], res.logs);
      if (fallback) res.sheetSync = fallback;
    }
    return res;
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
    getCachedData: safeGetCachedData,
    getAllData: safeGetAllData,
    getEvaluations: safeGetEvaluations,
    saveEvaluation: safeSaveEvaluation,
    uploadTinjauanFile: safeUploadTinjauanFile,
    getTinjauanLocal: getTinjauanLocal,
    getTinjauanLogs: getTinjauanLogs,
    pingAppsScript: pingAppsScript,
    // Auth & Shopee API Gateway
    getSession: getSession,
    isReviewerRole: isReviewerRole,
    isAdminRole: isAdminRole,
    login: login,
    getGoogleAuthConfig: getGoogleAuthConfig,
    loginWithGoogle: loginWithGoogle,
    sendHeartbeat: sendHeartbeat,
    getOnlinePresence: getOnlinePresence,
    getAuthUsers: getAuthUsers,
    saveAuthUser: saveAuthUser,
    deleteAuthUser: deleteAuthUser,
    syncAuthUsersToSheet: syncAuthUsersToSheet,
    restoreAuthUsersFromSheet: restoreAuthUsersFromSheet,
    saveGoogleAuthConfig: saveGoogleAuthConfig,
    verifySession: verifySession,
    logout: logout,
    getShopeeConfig: getShopeeConfig,
    saveShopeeConfig: saveShopeeConfig,
    getShopeeAuthUrl: getShopeeAuthUrl,
    getShopeeShops: getShopeeShops,
    disconnectShopeeShop: disconnectShopeeShop,
    refreshShopeeShop: refreshShopeeShop,
    saveShopeeUserId: saveShopeeUserId,
    gemini: payload => apiJson('/api/shopee/gemini',{method:'POST',body:JSON.stringify(payload)}),
    shopeeCoverage: fn => apiJson('/api/shopee/coverage?fn='+encodeURIComponent(fn),{method:'GET'}),
    reviewAlerts: () => apiJson('/api/shopee/reviews?alerts=1',{method:'GET'}),
    shopeeReviews: () => apiJson('/api/shopee/reviews',{method:'GET'}),
    autoShopee: (payload) => apiJson('/api/shopee/auto-sync', payload
      ? {method:'POST',body:JSON.stringify(payload)} : {method:'GET'}),
    readMarketingArchive: readMarketingArchive,
    fetchShopeeData: fetchShopeeData,
    syncShopeeData: syncShopeeData,
    syncShopeeOrdersIncremental: syncShopeeOrdersIncremental,
    getCachedSkuData: getCachedSkuData,
    setCachedSkuData: setCachedSkuData,
    clearSkuCache: clearSkuCache,
    uploadShopeeMediaFile: uploadShopeeMediaFile,
    getShopeeArchiveFromSheet: getShopeeArchiveFromSheet,
    saveShopeeArchiveToSheet: saveShopeeArchiveToSheet,
    changelog: version => apiJson('/api/changelog',version ? {method:'POST',body:JSON.stringify({version})} : {method:'GET'}),
    forecast: (month,basis,targets) => apiJson('/api/forecast?month='+encodeURIComponent(month)+'&basis='+encodeURIComponent(basis),
      targets ? {method:'POST',body:JSON.stringify(targets)} : {method:'GET'}),
    getMarketingActivities: getMarketingActivities,
    saveMarketingActivity: saveMarketingActivity,
    deleteMarketingActivity: deleteMarketingActivity,
    syncMarketingActivitiesToSheet: syncMarketingActivitiesToSheet,
  };
})();
