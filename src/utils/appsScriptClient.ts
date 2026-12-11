import type {
  EvaluasiRecord,
  KanalKey,
  TinjauanProdukRecord,
} from '../types/zymuno';

export interface AppsScriptPingResult {
  ok: boolean;
  spreadsheetName?: string;
  driveFolderUrl?: string;
  tinjauanCount?: number;
  evaluasiCount?: number;
  error?: string;
}

export interface UploadTinjauanResponse {
  ok: boolean;
  driveFileUrl?: string;
  driveFileId?: string;
  driveFolderUrl?: string;
  inserted?: number;
  updated?: number;
  totalRows?: number;
  error?: string;
}

function buildGetUrl(baseUrl: string, params: Record<string, string>): string {
  const url = new URL(baseUrl.trim());
  for (const [k, v] of Object.entries(params)) {
    if (v) url.searchParams.set(k, v);
  }
  return url.toString();
}

async function postAppsScript<T>(
  baseUrl: string,
  payload: Record<string, unknown>,
  apiKey?: string
): Promise<T> {
  const body = JSON.stringify(apiKey ? { ...payload, apiKey } : payload);
  // Use text/plain to avoid CORS preflight OPTIONS on Google Apps Script Web Apps
  const resp = await fetch(baseUrl.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body,
    redirect: 'follow',
  });
  if (!resp.ok) {
    throw new Error(`Apps Script HTTP ${resp.status}`);
  }
  const json = (await resp.json()) as T & { ok?: boolean; error?: string };
  if (json && json.ok === false && json.error) {
    throw new Error(json.error);
  }
  return json;
}

async function getAppsScript<T>(
  baseUrl: string,
  action: string,
  apiKey?: string
): Promise<T> {
  const url = buildGetUrl(baseUrl, {
    mode: 'json',
    action,
    ...(apiKey ? { apiKey } : {}),
  });
  const resp = await fetch(url, { cache: 'no-store', redirect: 'follow' });
  if (!resp.ok) {
    throw new Error(`Apps Script HTTP ${resp.status}`);
  }
  const json = (await resp.json()) as T & { ok?: boolean; error?: string };
  if (json && json.ok === false && json.error) {
    throw new Error(json.error);
  }
  return json;
}

export async function pingAppsScript(
  webAppUrl: string,
  apiKey?: string
): Promise<AppsScriptPingResult> {
  return getAppsScript<AppsScriptPingResult>(webAppUrl, 'ping', apiKey);
}

export async function fetchEvaluationsAppsScript(
  webAppUrl: string,
  apiKey?: string
): Promise<EvaluasiRecord[]> {
  const res = await getAppsScript<{ ok: boolean; items?: unknown[] }>(
    webAppUrl,
    'evaluasi',
    apiKey
  );
  const raw = res.items || [];
  return raw.map((item) => {
    const r = item as Record<string, unknown>;
    return {
      id: String(r.id || ''),
      createdAt: String(r.createdAt || ''),
      updatedAt: String(r.updatedAt || ''),
      version: String(r.version ?? '1'),
      judul: String(r.title || r.judul || ''),
      tanggalEvaluasi: String(r.date || r.tanggalEvaluasi || ''),
      evaluasi: String(r.evaluation || r.evaluasi || ''),
      hasil: String(r.result || r.hasil || ''),
      tindakLanjut: String(r.action || r.tindakLanjut || ''),
      oleh: String(r.author || r.oleh || ''),
      pic: String(r.pic || ''),
      deadline: String(r.deadline || ''),
      status: String(r.status || 'Open'),
      snapshot: (r.snapshot as EvaluasiRecord['snapshot']) ?? null,
    };
  });
}

export async function saveEvaluationAppsScript(
  webAppUrl: string,
  rec: EvaluasiRecord,
  apiKey?: string
): Promise<{ ok: boolean; item?: unknown }> {
  const statusMap: Record<string, string> = {
    Open: 'Belum dikerjakan',
    Progress: 'Proses',
    Selesai: 'Selesai',
  };
  const snapObj =
    typeof rec.snapshot === 'string'
      ? JSON.parse(rec.snapshot)
      : rec.snapshot
      ? {
          ...rec.snapshot,
          channel:
            rec.snapshot.channel === 'semua'
              ? 'total'
              : rec.snapshot.channel,
        }
      : null;

  return postAppsScript(
    webAppUrl,
    {
      action: 'saveEvaluation',
      evaluation: {
        requestId: rec.id,
        title: rec.judul,
        date: rec.tanggalEvaluasi,
        evaluation: rec.evaluasi,
        result: rec.hasil,
        action: rec.tindakLanjut,
        author: rec.oleh,
        pic: rec.pic,
        deadline: rec.deadline,
        status: statusMap[rec.status] || rec.status,
        snapshot: snapObj,
      },
    },
    apiKey
  );
}

export async function updateEvaluationStatusAppsScript(
  webAppUrl: string,
  id: string,
  status: string,
  apiKey?: string
): Promise<{ ok: boolean }> {
  const statusMap: Record<string, string> = {
    Open: 'Belum dikerjakan',
    Progress: 'Proses',
    Selesai: 'Selesai',
  };
  return postAppsScript(
    webAppUrl,
    {
      action: 'updateEvaluationStatus',
      id,
      status: statusMap[status] || status,
    },
    apiKey
  );
}

export async function fetchTinjauanProdukAppsScript(
  webAppUrl: string,
  apiKey?: string
): Promise<TinjauanProdukRecord[]> {
  const res = await getAppsScript<{
    ok: boolean;
    items?: TinjauanProdukRecord[];
  }>(webAppUrl, 'tinjauan', apiKey);
  return res.items || [];
}

export async function uploadTinjauanProdukAppsScript(
  webAppUrl: string,
  payload: {
    storeId: string;
    storeName: string;
    kanal: KanalKey;
    fileName: string;
    mimeType: string;
    fileBase64: string;
    records: TinjauanProdukRecord[];
  },
  apiKey?: string
): Promise<UploadTinjauanResponse> {
  return postAppsScript<UploadTinjauanResponse>(
    webAppUrl,
    {
      action: 'saveTinjauanProduk',
      ...payload,
    },
    apiKey
  );
}
