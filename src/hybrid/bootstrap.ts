import type {
  KanalKey,
  StoreMeta,
  TinjauanProdukRecord,
  TinjauanUploadLog,
} from '../types/zymuno';
import { DEFAULT_SPREADSHEET_ID, extractSpreadsheetId } from '../utils/xlsxImporter';
import {
  fileToBase64,
  mergeTinjauanRecords,
  parseTinjauanProdukUploadFile,
} from '../utils/tinjauanImporter';
import {
  pingAppsScript as pingRemote,
  uploadTinjauanProdukAppsScript,
} from '../utils/appsScriptClient';
import { fetchCodeGsPayloadFromXlsx } from './codeGsFallbackParser';

export interface HybridConfig {
  appsScriptUrl: string;
  appsScriptApiKey: string;
  spreadsheetId: string;
  theme: 'auto' | 'light' | 'dark';
}

const KEYS = {
  SCRIPT_URL: 'zymuno_apps_script_url_v1',
  SCRIPT_KEY: 'zymuno_apps_script_key_v1',
  SHEET_ID: 'zymuno_sheet_id_v2',
  THEME: 'zymuno_theme_pref_v1',
  TINJAUAN: 'zymuno_tinjauan_produk_v1',
  TINJAUAN_LOGS: 'zymuno_tinjauan_logs_v1',
  EVAL_LOCAL: 'zymuno_hybrid_evaluasi_v1',
};

function readStorage(k: string, fallback = ''): string {
  try {
    return localStorage.getItem(k) || fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(k: string, v: string): void {
  try {
    localStorage.setItem(k, v);
  } catch {
    // ignore quota error
  }
}

function readJson<T>(k: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function applyTheme(theme: HybridConfig['theme']) {
  const root = document.documentElement;
  if (theme === 'dark') root.setAttribute('data-theme', 'dark');
  else if (theme === 'light') root.setAttribute('data-theme', 'light');
  else root.removeAttribute('data-theme');
}

export function getConfig(): HybridConfig {
  const themeRaw = readStorage(KEYS.THEME, 'auto');
  const theme: HybridConfig['theme'] =
    themeRaw === 'dark' || themeRaw === 'light' ? themeRaw : 'auto';
  return {
    appsScriptUrl: readStorage(KEYS.SCRIPT_URL, ''),
    appsScriptApiKey: readStorage(KEYS.SCRIPT_KEY, ''),
    spreadsheetId: readStorage(KEYS.SHEET_ID, DEFAULT_SPREADSHEET_ID),
    theme,
  };
}

export function setConfig(partial: Partial<HybridConfig>): HybridConfig {
  const cur = getConfig();
  const next: HybridConfig = {
    appsScriptUrl:
      partial.appsScriptUrl !== undefined
        ? partial.appsScriptUrl.trim()
        : cur.appsScriptUrl,
    appsScriptApiKey:
      partial.appsScriptApiKey !== undefined
        ? partial.appsScriptApiKey.trim()
        : cur.appsScriptApiKey,
    spreadsheetId:
      partial.spreadsheetId !== undefined
        ? extractSpreadsheetId(partial.spreadsheetId)
        : cur.spreadsheetId,
    theme: partial.theme !== undefined ? partial.theme : cur.theme,
  };
  writeStorage(KEYS.SCRIPT_URL, next.appsScriptUrl);
  writeStorage(KEYS.SCRIPT_KEY, next.appsScriptApiKey);
  writeStorage(KEYS.SHEET_ID, next.spreadsheetId);
  writeStorage(KEYS.THEME, next.theme);
  applyTheme(next.theme);
  return next;
}

// Apply saved theme immediately on load
applyTheme(getConfig().theme);

async function getAppsScriptJson<T>(
  baseUrl: string,
  params: Record<string, string>,
  apiKey?: string
): Promise<T> {
  const u = new URL(baseUrl);
  Object.entries(params).forEach(([k, v]) => {
    if (v) u.searchParams.set(k, v);
  });
  if (apiKey) u.searchParams.set('apiKey', apiKey);
  const targetUrl = u.toString();

  // Route through same-origin Cloudflare Worker proxy (/api/gas) to eliminate CORS / redirect failures
  const proxyResp = await fetch('/api/gas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetUrl, method: 'GET' }),
  }).catch(() => null);

  if (proxyResp) {
    const ct = proxyResp.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const data = (await proxyResp.json()) as T & { ok?: boolean; error?: string };
      if (!proxyResp.ok || (data && data.ok === false)) {
        throw new Error(data?.error || `Apps Script HTTP ${proxyResp.status}`);
      }
      return data;
    }
  }

  // Fallback for Vite localhost preview where /api/gas is absent
  const resp = await fetch(targetUrl, { redirect: 'follow' });
  if (!resp.ok) throw new Error(`Apps Script HTTP ${resp.status}`);
  const data = (await resp.json()) as T & { ok?: boolean; error?: string };
  if (data && data.ok === false && data.error) throw new Error(data.error);
  return data;
}

async function postAppsScriptJson<T>(
  baseUrl: string,
  payload: Record<string, unknown>,
  apiKey?: string
): Promise<T> {
  const fullPayload = apiKey ? { ...payload, apiKey } : payload;

  const proxyResp = await fetch('/api/gas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetUrl: baseUrl,
      method: 'POST',
      payload: fullPayload,
    }),
  }).catch(() => null);

  if (proxyResp) {
    const ct = proxyResp.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const data = (await proxyResp.json()) as T & { ok?: boolean; error?: string };
      if (!proxyResp.ok || (data && data.ok === false)) {
        throw new Error(data?.error || `Apps Script HTTP ${proxyResp.status}`);
      }
      return data;
    }
  }

  const resp = await fetch(baseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(fullPayload),
    redirect: 'follow',
  });
  if (!resp.ok) throw new Error(`Apps Script HTTP ${resp.status}`);
  const data = (await resp.json()) as T & { ok?: boolean; error?: string };
  if (data && data.ok === false && data.error) throw new Error(data.error);
  return data;
}

let lastSheetEvaluations: Record<string, unknown>[] = [];

export async function getAllData(force = false, bypassAppsScript = false) {
  const cfg = getConfig();
  const localTp = readJson<TinjauanProdukRecord[]>(KEYS.TINJAUAN, []);

  if (cfg.appsScriptUrl && !bypassAppsScript) {
    const payload = await getAppsScriptJson<Record<string, unknown>>(
      cfg.appsScriptUrl,
      { mode: 'json', action: 'all', force: force ? '1' : '0' },
      cfg.appsScriptApiKey
    );
    const remoteTp = Array.isArray(payload.tinjauanProduk)
      ? (payload.tinjauanProduk as TinjauanProdukRecord[])
      : [];
    const mergedTp = mergeTinjauanRecords(remoteTp, localTp);
    writeStorage(KEYS.TINJAUAN, JSON.stringify(mergedTp));
    payload.tinjauanProduk = mergedTp;
    payload.sourceMode = 'apps-script';
    return payload;
  }

  const payload = await fetchCodeGsPayloadFromXlsx(cfg.spreadsheetId, localTp);
  if (Array.isArray(payload.evaluasi)) {
    lastSheetEvaluations = payload.evaluasi as Record<string, unknown>[];
  }
  return payload;
}

export async function getEvaluations() {
  const cfg = getConfig();
  if (cfg.appsScriptUrl) {
    const res = await getAppsScriptJson<{ ok: boolean; items: unknown[] }>(
      cfg.appsScriptUrl,
      { mode: 'json', action: 'evaluasi' },
      cfg.appsScriptApiKey
    );
    return res.items || [];
  }
  const local = readJson<Record<string, unknown>[]>(KEYS.EVAL_LOCAL, []);
  const byId = new Map<string, Record<string, unknown>>();
  lastSheetEvaluations.forEach((x) => byId.set(String(x.id), x));
  local.forEach((x) => byId.set(String(x.id), x));
  return Array.from(byId.values()).sort((a, b) =>
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
  );
}

export async function saveEvaluation(input: Record<string, unknown>) {
  const cfg = getConfig();
  if (cfg.appsScriptUrl) {
    const res = await postAppsScriptJson<{ ok: boolean; item: unknown }>(
      cfg.appsScriptUrl,
      { action: 'saveEvaluation', evaluation: input },
      cfg.appsScriptApiKey
    );
    return { item: res.item, mode: 'apps-script' as const };
  }
  const local = readJson<Record<string, unknown>[]>(KEYS.EVAL_LOCAL, []);
  const now = new Date().toISOString();
  let item: Record<string, unknown>;
  if (input.id) {
    const ix = local.findIndex((x) => x.id === input.id);
    const prev = ix >= 0 ? local[ix] : lastSheetEvaluations.find((x) => x.id === input.id);
    const ver = prev ? Number(prev.version || 1) + 1 : Number(input.version || 1) + 1;
    item = {
      ...(prev || {}),
      ...input,
      id: input.id,
      version: ver,
      createdAt: (prev && prev.createdAt) || now,
      updatedAt: now,
    };
    if (ix >= 0) local[ix] = item;
    else local.unshift(item);
  } else {
    item = {
      ...input,
      id: input.requestId || `ev-${Date.now()}`,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    local.unshift(item);
  }
  writeStorage(KEYS.EVAL_LOCAL, JSON.stringify(local));
  return { item, mode: 'local' as const };
}

export async function uploadTinjauanFile(
  file: File,
  storeInput: { id: string; name: string; kanal: string; status?: string }
) {
  const store: StoreMeta = {
    id: storeInput.id,
    name: storeInput.name,
    kanal: (storeInput.kanal === 'lazada' ? 'lazada' : 'shopee') as KanalKey,
    status: storeInput.status || '',
  };
  const parsed = await parseTinjauanProdukUploadFile(file, store);
  const cfg = getConfig();

  let driveFileUrl = '';
  let driveFolderUrl = '';
  let inserted = parsed.records.length;
  let updated = 0;
  let sheetSynced = false;
  let syncError = '';

  if (cfg.appsScriptUrl) {
    try {
      const fileBase64 = await fileToBase64(file);
      const res = await uploadTinjauanProdukAppsScript(
        cfg.appsScriptUrl,
        {
          storeId: store.id,
          storeName: store.name,
          kanal: store.kanal,
          fileName: file.name,
          mimeType:
            file.type ||
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          fileBase64,
          records: parsed.records,
        },
        cfg.appsScriptApiKey
      );
      driveFileUrl = res.driveFileUrl || '';
      driveFolderUrl = res.driveFolderUrl || '';
      inserted = res.inserted ?? parsed.records.length;
      updated = res.updated ?? 0;
      sheetSynced = true;
    } catch (e) {
      syncError = e instanceof Error ? e.message : String(e);
    }
  }

  const finalRecords = parsed.records.map((r) => ({
    ...r,
    driveFileUrl: driveFileUrl || r.driveFileUrl,
  }));
  const existing = readJson<TinjauanProdukRecord[]>(KEYS.TINJAUAN, []);
  const merged = mergeTinjauanRecords(existing, finalRecords);
  writeStorage(KEYS.TINJAUAN, JSON.stringify(merged));

  const logEntry: TinjauanUploadLog = {
    id: `tp-${Date.now()}`,
    fileName: file.name,
    storeId: store.id,
    storeName: store.name,
    kanal: store.kanal,
    month: parsed.detectedMonths[0] || '',
    rowsCount: finalRecords.length,
    driveFileUrl: driveFileUrl || undefined,
    sheetSynced,
    uploadedAt: new Date().toISOString(),
  };
  const logs = readJson<TinjauanUploadLog[]>(KEYS.TINJAUAN_LOGS, []);
  logs.unshift(logEntry);
  writeStorage(KEYS.TINJAUAN_LOGS, JSON.stringify(logs.slice(0, 30)));

  return {
    records: merged,
    uploadedCount: finalRecords.length,
    detectedMonths: parsed.detectedMonths,
    driveFileUrl,
    driveFolderUrl,
    inserted,
    updated,
    sheetSynced,
    syncError,
    logEntry,
    logs: logs.slice(0, 30),
  };
}

export function getTinjauanLocal() {
  return readJson<TinjauanProdukRecord[]>(KEYS.TINJAUAN, []);
}

export function getTinjauanLogs() {
  return readJson<TinjauanUploadLog[]>(KEYS.TINJAUAN_LOGS, []);
}

export async function pingAppsScript(url: string, apiKey?: string) {
  return pingRemote(url, apiKey);
}

const HybridApi = {
  getConfig,
  setConfig,
  getAllData,
  getEvaluations,
  saveEvaluation,
  uploadTinjauanFile,
  getTinjauanLocal,
  getTinjauanLogs,
  pingAppsScript,
};

declare global {
  interface Window {
    ZymunoHybrid?: typeof HybridApi;
  }
}

window.ZymunoHybrid = HybridApi;
export default HybridApi;
