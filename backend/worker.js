/**
 * Pencapaian Zymuno - Cloudflare Worker Backend
 * Handles:
 *  - /api/auth/*   : Role-isolated login (admin vs shopee_reviewer)
 *  - /api/shopee/* : Shopee Open Platform v2 OAuth, token auto-refresh, KV monthly
 *                    archive, Returns, Ads breakdown, Livestream, & Video APIs
 *  - Everything else: static PWA frontend assets via env.ASSETS
 */

const SHOPEE_HOSTS = {
  sandbox: {
    api: 'https://openplatform.sandbox.test-stable.shopee.sg',
    auth: 'https://openplatform.sandbox.test-stable.shopee.sg',
  },
  live: {
    api: 'https://partner.shopeemobile.com',
    auth: 'https://partner.shopeemobile.com',
  },
};

const KV_KEYS = {
  CONFIG: 'shopee:config',
  SHOPS: 'shopee:shops',
  ARCHIVE_INDEX: 'shopee:archive:index',
};

const DEFAULT_PARTNER_ID = '1259660';
const DEFAULT_ADMIN_USER = 'admin';
const DEFAULT_ADMIN_PASS = 'ZymunoEthos2026!';
const REVIEWER_USER = 'shopee_reviewer';
const REVIEWER_PASS = 'ShopeeReview#2026';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return handleApi(request, url, env, ctx);
    }
    return env.ASSETS.fetch(request);
  },
};

function jsonRes(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function redirectRes(location) {
  return new Response(null, {
    status: 302,
    headers: { Location: location },
  });
}

async function hmacSha256Hex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getAuthSecret(env) {
  return String(env.AUTH_SECRET || 'zymuno-cloudflare-session-secret-2026');
}

async function signSessionToken(payloadObj, env) {
  const enc = new TextEncoder();
  const bodyB64 = btoa(String.fromCharCode(...enc.encode(JSON.stringify(payloadObj))));
  const sigHex = await hmacSha256Hex(getAuthSecret(env), bodyB64);
  return bodyB64 + '.' + sigHex;
}

async function verifySessionToken(token, env) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [bodyB64, sigHex] = token.split('.');
  if (!bodyB64 || !sigHex) return null;
  const expected = await hmacSha256Hex(getAuthSecret(env), bodyB64);
  if (expected !== sigHex) return null;
  try {
    const bytes = Uint8Array.from(atob(bodyB64), (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function requireSession(request, env) {
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  return verifySessionToken(token, env);
}

async function kvGetJson(env, key, fallback) {
  if (!env.ZYMUNO_KV) return fallback;
  const raw = await env.ZYMUNO_KV.get(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function kvPutJson(env, key, val) {
  if (!env.ZYMUNO_KV) {
    throw new Error('Binding ZYMUNO_KV belum aktif di Worker.');
  }
  await env.ZYMUNO_KV.put(key, JSON.stringify(val));
}

async function getShopeeConfig(env) {
  const stored = await kvGetJson(env, KV_KEYS.CONFIG, {});
  const envMode = stored.env === 'live' ? 'live' : 'sandbox';
  const partnerId = String(
    env.SHOPEE_PARTNER_ID || stored.partnerId || DEFAULT_PARTNER_ID
  ).trim();
  const partnerKey = String(
    env.SHOPEE_PARTNER_KEY || stored.partnerKey || ''
  ).trim();
  return { envMode, partnerId, partnerKey };
}

function maskSecret(s) {
  if (!s) return '';
  if (s.length <= 6) return '******';
  return '********' + s.slice(-4);
}

async function shopeePublicCall(cfg, path, method, queryExtra = {}, bodyObj = null) {
  if (!cfg.partnerId || !cfg.partnerKey) {
    throw new Error('Partner ID atau Partner Key Shopee belum dikonfigurasi.');
  }
  const host = SHOPEE_HOSTS[cfg.envMode].api;
  const timestamp = Math.floor(Date.now() / 1000);
  const sign = await hmacSha256Hex(
    cfg.partnerKey,
    `${cfg.partnerId}${path}${timestamp}`
  );
  const url = new URL(`${host}${path}`);
  url.searchParams.set('partner_id', cfg.partnerId);
  url.searchParams.set('timestamp', String(timestamp));
  url.searchParams.set('sign', sign);
  Object.entries(queryExtra).forEach(([k, v]) => {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  });

  const resp = await fetch(url.toString(), {
    method,
    headers: bodyObj ? { 'Content-Type': 'application/json' } : undefined,
    body: bodyObj ? JSON.stringify(bodyObj) : undefined,
  });
  const text = await resp.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Shopee API (${resp.status}) tidak mengembalikan JSON: ${text.slice(0, 180)}`);
  }
  if (json.error && json.error !== '') {
    throw new Error(`Shopee [${json.error}]: ${json.message || 'Request gagal'}`);
  }
  return json;
}

async function shopeeShopCall(cfg, shop, path, method, params = {}, bodyObj = null) {
  if (!cfg.partnerId || !cfg.partnerKey) {
    throw new Error('Partner ID atau Partner Key Shopee belum dikonfigurasi.');
  }
  const host = SHOPEE_HOSTS[cfg.envMode].api;
  const timestamp = Math.floor(Date.now() / 1000);
  const sign = await hmacSha256Hex(
    cfg.partnerKey,
    `${cfg.partnerId}${path}${timestamp}${shop.access_token}${shop.shop_id}`
  );
  const url = new URL(`${host}${path}`);
  url.searchParams.set('partner_id', cfg.partnerId);
  url.searchParams.set('timestamp', String(timestamp));
  url.searchParams.set('access_token', shop.access_token);
  url.searchParams.set('shop_id', String(shop.shop_id));
  url.searchParams.set('sign', sign);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v));
    }
  });

  const resp = await fetch(url.toString(), {
    method,
    headers: bodyObj ? { 'Content-Type': 'application/json' } : undefined,
    body: bodyObj ? JSON.stringify(bodyObj) : undefined,
  });
  const text = await resp.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Shopee API (${resp.status}) tidak mengembalikan JSON: ${text.slice(0, 180)}`);
  }
  if (json.error && json.error !== '') {
    const err = new Error(`Shopee [${json.error}]: ${json.message || 'Request gagal'}`);
    err.shopeeCode = json.error;
    throw err;
  }
  return json;
}

async function shopeeUserCall(cfg, shop, userId, path, method, params = {}, bodyObj = null) {
  if (!cfg.partnerId || !cfg.partnerKey) {
    throw new Error('Partner ID atau Partner Key Shopee belum dikonfigurasi.');
  }
  const host = SHOPEE_HOSTS[cfg.envMode].api;
  const timestamp = Math.floor(Date.now() / 1000);
  const uid = String(userId || shop.user_id || '');
  const sign = await hmacSha256Hex(
    cfg.partnerKey,
    `${cfg.partnerId}${path}${timestamp}${shop.access_token}${uid}`
  );
  const url = new URL(`${host}${path}`);
  url.searchParams.set('partner_id', cfg.partnerId);
  url.searchParams.set('timestamp', String(timestamp));
  url.searchParams.set('access_token', shop.access_token);
  url.searchParams.set('user_id', uid);
  url.searchParams.set('sign', sign);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v));
    }
  });

  const resp = await fetch(url.toString(), {
    method,
    headers: bodyObj ? { 'Content-Type': 'application/json' } : undefined,
    body: bodyObj ? JSON.stringify(bodyObj) : undefined,
  });
  const text = await resp.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Shopee API (${resp.status}) tidak mengembalikan JSON: ${text.slice(0, 180)}`);
  }
  if (json.error && json.error !== '') {
    const err = new Error(`Shopee [${json.error}]: ${json.message || 'Request gagal'}`);
    err.shopeeCode = json.error;
    throw err;
  }
  return json;
}

async function ensureValidShopToken(env, cfg, shop, allShops) {
  const nowSec = Math.floor(Date.now() / 1000);
  if (shop.expire_at && shop.expire_at - nowSec > 300) {
    return shop;
  }
  if (!shop.refresh_token) return shop;
  const refreshed = await shopeePublicCall(
    cfg,
    '/api/v2/auth/access_token/get',
    'POST',
    {},
    {
      refresh_token: shop.refresh_token,
      shop_id: Number(shop.shop_id),
      partner_id: Number(cfg.partnerId),
    }
  );
  const updated = {
    ...shop,
    access_token: refreshed.access_token,
    refresh_token: refreshed.refresh_token || shop.refresh_token,
    expire_at: nowSec + Number(refreshed.expire_in || 14400),
    updated_at: new Date().toISOString(),
  };
  const nextShops = allShops.map((s) =>
    String(s.shop_id) === String(shop.shop_id) ? updated : s
  );
  await kvPutJson(env, KV_KEYS.SHOPS, nextShops);
  return updated;
}

async function handleApi(request, url, env) {
  const path = url.pathname;

  /* ---------- Auth Routes ---------- */
  if (path === '/api/auth/login' && request.method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonRes({ ok: false, error: 'Payload tidak valid.' }, 400);
    }
    const username = String(body.username || '').trim();
    const password = String(body.password || '');

    const adminUser = String(env.ADMIN_USER || DEFAULT_ADMIN_USER);
    const adminPass = String(env.ADMIN_PASS || DEFAULT_ADMIN_PASS);
    const revUser = String(env.REVIEWER_USER || REVIEWER_USER);
    const revPass = String(env.REVIEWER_PASS || REVIEWER_PASS);

    let role = null;
    let displayName = '';
    if (username === adminUser && password === adminPass) {
      role = 'admin';
      displayName = 'Tim Zymuno';
    } else if (username === revUser && password === revPass) {
      role = 'reviewer';
      displayName = 'Shopee Go-Live Reviewer';
    } else {
      return jsonRes({ ok: false, error: 'Username atau password salah.' }, 401);
    }

    const session = {
      username,
      displayName,
      role,
      exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    };
    const token = await signSessionToken(session, env);
    return jsonRes({ ok: true, token, user: session });
  }

  if (path === '/api/auth/session' && request.method === 'GET') {
    const sess = await requireSession(request, env);
    if (!sess) return jsonRes({ ok: false, error: 'Sesi tidak valid.' }, 401);
    return jsonRes({ ok: true, user: sess });
  }

  /* ---------- Shopee OAuth Callback (Browser redirect from Shopee) ---------- */
  if (path === '/api/shopee/callback' && request.method === 'GET') {
    const code = url.searchParams.get('code');
    const shopId = url.searchParams.get('shop_id');
    const mainAccountId = url.searchParams.get('main_account_id');
    if (!code) {
      return redirectRes('/#shopee-api?shopee_error=Authorization+dibatalkan+atau+code+kosong');
    }
    try {
      const cfg = await getShopeeConfig(env);
      const tokenBody = {
        code,
        partner_id: Number(cfg.partnerId),
      };
      if (shopId) tokenBody.shop_id = Number(shopId);
      if (mainAccountId) tokenBody.main_account_id = Number(mainAccountId);

      const tok = await shopeePublicCall(
        cfg,
        '/api/v2/auth/token/get',
        'POST',
        {},
        tokenBody
      );

      const targetShopIds = shopId
        ? [String(shopId)]
        : Array.isArray(tok.shop_id_list)
        ? tok.shop_id_list.map(String)
        : [];
      if (!targetShopIds.length) {
        return redirectRes('/#shopee-api?shopee_error=Shop+ID+tidak+ditemukan+pada+token');
      }

      const nowSec = Math.floor(Date.now() / 1000);
      const existing = await kvGetJson(env, KV_KEYS.SHOPS, []);
      const byId = new Map(existing.map((s) => [String(s.shop_id), s]));

      for (const sid of targetShopIds) {
        let shopName = `Shopee #${sid}`;
        let region = 'ID';
        let status = 'NORMAL';
        const tempShop = {
          shop_id: sid,
          access_token: tok.access_token,
        };
        try {
          const info = await shopeeShopCall(
            cfg,
            tempShop,
            '/api/v2/shop/get_shop_info',
            'GET'
          );
          if (info.shop_name) shopName = info.shop_name;
          if (info.region) region = info.region;
          if (info.status) status = info.status;
        } catch {
          // keep fallback name if shop_info fails
        }
        const userIdFromTok = Array.isArray(tok.user_id_list) && tok.user_id_list.length
          ? String(tok.user_id_list[0])
          : (existing.find((s) => String(s.shop_id) === sid) || {}).user_id || '';
        byId.set(sid, {
          shop_id: sid,
          shop_name: shopName,
          region,
          status,
          env: cfg.envMode,
          user_id: userIdFromTok,
          access_token: tok.access_token,
          refresh_token: tok.refresh_token,
          expire_at: nowSec + Number(tok.expire_in || 14400),
          connected_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }

      await kvPutJson(env, KV_KEYS.SHOPS, Array.from(byId.values()));
      return redirectRes(`/#shopee-api?shopee_connected=${encodeURIComponent(targetShopIds.join(','))}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return redirectRes(`/#shopee-api?shopee_error=${encodeURIComponent(msg)}`);
    }
  }

  /* ---------- Protected Shopee API Endpoints ---------- */
  const session = await requireSession(request, env);
  if (!session) {
    return jsonRes({ ok: false, error: 'Silakan login terlebih dahulu.' }, 401);
  }

  if (path === '/api/shopee/config') {
    const cfg = await getShopeeConfig(env);
    if (request.method === 'GET') {
      return jsonRes({
        ok: true,
        envMode: cfg.envMode,
        partnerId: cfg.partnerId,
        hasPartnerKey: Boolean(cfg.partnerKey),
        partnerKeyMasked: maskSecret(cfg.partnerKey),
        callbackUrl: `${url.origin}/api/shopee/callback`,
        redirectDomain: url.origin,
        role: session.role,
      });
    }
    if (request.method === 'POST') {
      if (session.role !== 'admin') {
        return jsonRes({ ok: false, error: 'Mode demo reviewer tidak dapat mengubah konfigurasi produksi.' }, 403);
      }
      const body = await request.json();
      const current = await kvGetJson(env, KV_KEYS.CONFIG, {});
      const next = {
        env: body.envMode === 'live' ? 'live' : 'sandbox',
        partnerId: body.partnerId !== undefined ? String(body.partnerId).trim() : current.partnerId,
        partnerKey:
          body.partnerKey && String(body.partnerKey).trim()
            ? String(body.partnerKey).trim()
            : current.partnerKey,
      };
      await kvPutJson(env, KV_KEYS.CONFIG, next);
      return jsonRes({
        ok: true,
        envMode: next.env,
        partnerId: next.partnerId || DEFAULT_PARTNER_ID,
        hasPartnerKey: Boolean(next.partnerKey || env.SHOPEE_PARTNER_KEY),
        partnerKeyMasked: maskSecret(next.partnerKey || env.SHOPEE_PARTNER_KEY),
      });
    }
  }

  if (path === '/api/shopee/auth-url' && request.method === 'GET') {
    if (session.role !== 'admin') {
      return jsonRes({ ok: false, error: 'Mode demo reviewer memakai data Sandbox bawaan.' }, 403);
    }
    const cfg = await getShopeeConfig(env);
    if (!cfg.partnerId || !cfg.partnerKey) {
      return jsonRes(
        {
          ok: false,
          error: 'Masukkan Test/Live Partner ID dan Partner Key terlebih dahulu pada panel Koneksi Toko & Key.',
        },
        400
      );
    }
    const authPath = '/api/v2/shop/auth_partner';
    const timestamp = Math.floor(Date.now() / 1000);
    const sign = await hmacSha256Hex(
      cfg.partnerKey,
      `${cfg.partnerId}${authPath}${timestamp}`
    );
    const callbackUrl = `${url.origin}/api/shopee/callback`;
    const authUrl = new URL(`${SHOPEE_HOSTS[cfg.envMode].auth}${authPath}`);
    authUrl.searchParams.set('partner_id', cfg.partnerId);
    authUrl.searchParams.set('timestamp', String(timestamp));
    authUrl.searchParams.set('sign', sign);
    authUrl.searchParams.set('redirect', callbackUrl);
    return jsonRes({ ok: true, authUrl: authUrl.toString(), envMode: cfg.envMode });
  }

  if (path === '/api/shopee/shops') {
    if (session.role === 'reviewer') {
      return jsonRes({
        ok: true,
        isDemo: true,
        shops: [
          { shop_id: '9001001', shop_name: 'Zymuno.id (Sandbox Demo)', region: 'ID', env: 'sandbox', status: 'NORMAL', connected_at: '2026-12-16T02:00:00Z' },
          { shop_id: '9001002', shop_name: 'Zymuno Fit (Sandbox Demo)', region: 'ID', env: 'sandbox', status: 'NORMAL', connected_at: '2026-12-16T02:00:00Z' },
        ],
      });
    }
    const shops = await kvGetJson(env, KV_KEYS.SHOPS, []);
    if (request.method === 'GET') {
      const safe = shops.map((s) => ({
        shop_id: s.shop_id,
        shop_name: s.shop_name,
        region: s.region,
        env: s.env,
        status: s.status,
        user_id: s.user_id || '',
        expire_at: s.expire_at,
        connected_at: s.connected_at,
        updated_at: s.updated_at,
      }));
      return jsonRes({ ok: true, shops: safe });
    }
    if (request.method === 'DELETE') {
      const sid = url.searchParams.get('shop_id');
      const next = shops.filter((s) => String(s.shop_id) !== String(sid));
      await kvPutJson(env, KV_KEYS.SHOPS, next);
      return jsonRes({ ok: true, removed: sid });
    }
    if (request.method === 'POST') {
      const body = await request.json();
      const cfg = await getShopeeConfig(env);
      const target = shops.find((s) => String(s.shop_id) === String(body.shop_id));
      if (!target) return jsonRes({ ok: false, error: 'Toko tidak ditemukan.' }, 404);
      if (body.user_id !== undefined) {
        target.user_id = String(body.user_id || '').trim();
        target.updated_at = new Date().toISOString();
        const nextShops = shops.map((s) => (String(s.shop_id) === String(target.shop_id) ? target : s));
        await kvPutJson(env, KV_KEYS.SHOPS, nextShops);
        return jsonRes({ ok: true, shop_id: target.shop_id, user_id: target.user_id });
      }
      const refreshed = await ensureValidShopToken(env, cfg, { ...target, expire_at: 0 }, shops);
      return jsonRes({ ok: true, shop_id: refreshed.shop_id, expire_at: refreshed.expire_at });
    }
  }

  if (path === '/api/shopee/data' && request.method === 'GET') {
    const fn = url.searchParams.get('fn') || 'returns';
    const shopFilter = url.searchParams.get('shop_id') || 'all';
    const monthParam = url.searchParams.get('month') || '';
    const days = Math.min(90, Math.max(1, Number(url.searchParams.get('days') || 30)));
    const wantDemo = url.searchParams.get('demo') === '1' || session.role === 'reviewer';

    if (wantDemo) {
      return jsonRes(buildShopeeDemoPayload(fn, shopFilter, monthParam || 'all', days));
    }

    const shops = await kvGetJson(env, KV_KEYS.SHOPS, []);
    const selected =
      shopFilter === 'all'
        ? shops
        : shops.filter((s) => String(s.shop_id) === String(shopFilter));

    if (!selected.length) {
      const importedArchive = await readArchivePayload(env, fn, [], monthParam, shopFilter);
      if (importedArchive.items.length) {
        return jsonRes({
          ok: true,
          fn,
          connected: false,
          isDemo: false,
          ...importedArchive,
          warnings: ['Belum ada toko Shopee OAuth terhubung; menampilkan data arsip/upload yang tersimpan.'],
        });
      }
      return jsonRes({
        ok: true,
        fn,
        connected: false,
        months: [],
        month: monthParam || 'all',
        lastSync: '',
        items: [],
        campaigns: [],
        warnings: ['Belum ada toko Shopee terhubung. Klik "Hubungkan Toko (OAuth)" pada fungsi "Koneksi Toko & Key" atau nyalakan "Preview Demo".'],
      });
    }

    let archive = await readArchivePayload(env, fn, selected, monthParam, shopFilter);
    const warnings = [];
    let syncedNow = false;

    // Initial auto-sync when archive is empty for returns / ads so first load is immediate
    if (!archive.items.length && (fn === 'returns' || fn === 'ads')) {
      const cfg = await getShopeeConfig(env);
      const syncRes = await syncShopeeFn(env, cfg, fn, selected, shops, days, {});
      if (syncRes.warnings.length) warnings.push(...syncRes.warnings);
      archive = await readArchivePayload(env, fn, selected, monthParam, shopFilter);
      syncedNow = true;
    }

    if (fn === 'livestream' && !archive.items.length) {
      warnings.push('Shopee Open API v2 untuk Seller In-House tidak menyediakan endpoint daftar sesi Live massal per toko. Upload ekspor Excel/CSV Live dari Shopee Seller Centre di bawah agar tersimpan ke Google Sheet, Drive, dan filter per bulan.');
    }
    if (fn === 'video' && !archive.items.length) {
      warnings.push('API Shopee Video memerlukan otorisasi User ID (Creator/Shopee Video). Anda dapat langsung upload ekspor Excel/CSV Shopee Video dari Seller Centre di bawah untuk arsip & analisis bulanan.');
    }

    return jsonRes({
      ok: true,
      fn,
      connected: true,
      isDemo: false,
      syncedNow,
      months: archive.months,
      month: archive.month,
      lastSync: archive.lastSync,
      items: archive.items,
      campaigns: archive.campaigns,
      warnings,
    });
  }

  if (path === '/api/shopee/sync' && request.method === 'POST') {
    if (session.role !== 'admin') {
      return jsonRes({ ok: false, error: 'Mode demo reviewer tidak dapat memicu sync API live.' }, 403);
    }
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const fn = String(body.fn || 'returns').toLowerCase();
    const shopFilter = String(body.shop_id || 'all');
    const monthParam = String(body.month || '');
    const days = Math.min(90, Math.max(1, Number(body.days || 30)));
    const cfg = await getShopeeConfig(env);
    const shops = await kvGetJson(env, KV_KEYS.SHOPS, []);
    const selected =
      shopFilter === 'all'
        ? shops
        : shops.filter((s) => String(s.shop_id) === String(shopFilter));
    if (!selected.length) {
      return jsonRes({ ok: false, error: 'Belum ada toko Shopee terhubung untuk di-sync.' }, 400);
    }

    const syncRes = await syncShopeeFn(env, cfg, fn, selected, shops, days, body);
    const targetMonth = monthParam || (syncRes.touchedMonths[0] || '');
    const archive = await readArchivePayload(env, fn, selected, targetMonth, shopFilter);
    return jsonRes({
      ok: true,
      fn,
      connected: true,
      isDemo: false,
      syncedCount: syncRes.syncedCount,
      months: archive.months,
      month: archive.month,
      lastSync: archive.lastSync,
      items: archive.items,
      campaigns: archive.campaigns,
      touchedItems: syncRes.touchedItems,
      warnings: syncRes.warnings,
    });
  }

  if (path === '/api/shopee/import' && request.method === 'POST') {
    if (session.role !== 'admin') {
      return jsonRes({ ok: false, error: 'Mode demo reviewer tidak dapat mengimpor data produksi.' }, 403);
    }
    let body = {};
    try {
      body = await request.json();
    } catch {
      return jsonRes({ ok: false, error: 'Payload import tidak valid.' }, 400);
    }
    const fn = String(body.fn || '').toLowerCase();
    const records = Array.isArray(body.records) ? body.records : [];
    const campaigns = Array.isArray(body.campaigns) ? body.campaigns : [];
    if (!['returns', 'ads', 'livestream', 'video'].includes(fn)) {
      return jsonRes({ ok: false, error: 'Fungsi import tidak valid.' }, 400);
    }
    if (!records.length) {
      return jsonRes({ ok: false, error: 'Tidak ada baris data untuk disimpan.' }, 400);
    }
    const touchedMonths = await upsertArchiveBatch(env, fn, records, campaigns);
    return jsonRes({
      ok: true,
      fn,
      imported: records.length,
      months: touchedMonths,
    });
  }

  return jsonRes({ ok: false, error: `Endpoint tidak ditemukan: ${path}` }, 404);
}

/* ------------------------------------------------------------------ */
/* KV Monthly Archive Helpers (Opsi B)                                */
/* ------------------------------------------------------------------ */

function archiveBucketKey(fn, shopId, ym) {
  return `shopee:archive:${fn}:${shopId}:${ym}`;
}

function archiveCampaignKey(shopId, ym) {
  return `shopee:archive:campaigns:${shopId}:${ym}`;
}

function recordUniqueId(fn, rec) {
  if (rec.id) return String(rec.id);
  const sid = String(rec.shop_id || '');
  if (fn === 'returns') return `${sid}|${rec.return_sn || rec.order_sn || rec.date || ''}`;
  if (fn === 'ads') return `${sid}|${rec.date || ''}`;
  return `${sid}|${rec.session_id || rec.video_id || rec.date || ''}|${rec.title || ''}`;
}

async function getArchiveIndex(env) {
  return kvGetJson(env, KV_KEYS.ARCHIVE_INDEX, {
    monthsByFn: {},
    shopIdsByFn: {},
    lastSyncByFn: {},
  });
}

async function upsertArchiveBatch(env, fn, records, campaignSummaries = []) {
  const index = await getArchiveIndex(env);
  if (!index.monthsByFn) index.monthsByFn = {};
  if (!index.shopIdsByFn) index.shopIdsByFn = {};
  if (!index.lastSyncByFn) index.lastSyncByFn = {};

  // Group records by shop_id + YYYY-MM (and track shopIds seen)
  const grouped = new Map();
  const touchedMonths = new Set();
  records.forEach((raw) => {
    const dateStr = String(raw.date || new Date().toISOString().slice(0, 10));
    const ym = String(raw.month || dateStr.slice(0, 7));
    if (!/^\d{4}-\d{2}$/.test(ym)) return;
    const shopId = String(raw.shop_id || 'manual');
    const id = recordUniqueId(fn, raw);
    const normalized = { ...raw, id, shop_id: shopId, date: dateStr, month: ym };
    const bucketId = `${shopId}::${ym}`;
    if (!grouped.has(bucketId)) grouped.set(bucketId, { shopId, ym, rows: [] });
    grouped.get(bucketId).rows.push(normalized);
    touchedMonths.add(ym);
  });

  for (const { shopId, ym, rows } of grouped.values()) {
    const key = archiveBucketKey(fn, shopId, ym);
    const existing = await kvGetJson(env, key, []);
    const byId = new Map(existing.map((r) => [recordUniqueId(fn, r), r]));
    rows.forEach((r) => byId.set(r.id, r));
    const merged = Array.from(byId.values()).sort((a, b) =>
      String(b.date || '').localeCompare(String(a.date || ''))
    );
    await kvPutJson(env, key, merged);

    const existingFnMonths = new Set(index.monthsByFn[fn] || []);
    existingFnMonths.add(ym);
    index.monthsByFn[fn] = Array.from(existingFnMonths).sort((a, b) => b.localeCompare(a));

    const existingFnShops = new Set(index.shopIdsByFn[fn] || []);
    existingFnShops.add(shopId);
    index.shopIdsByFn[fn] = Array.from(existingFnShops);
  }

  // Group campaign summaries by shop_id + ym if any
  if (Array.isArray(campaignSummaries) && campaignSummaries.length) {
    const cGrouped = new Map();
    campaignSummaries.forEach((c) => {
      const ym = String(c.month || '');
      const shopId = String(c.shop_id || 'manual');
      if (!/^\d{4}-\d{2}$/.test(ym)) return;
      const bKey = `${shopId}::${ym}`;
      if (!cGrouped.has(bKey)) cGrouped.set(bKey, { shopId, ym, rows: [] });
      cGrouped.get(bKey).rows.push(c);
    });
    for (const { shopId, ym, rows } of cGrouped.values()) {
      const cKey = archiveCampaignKey(shopId, ym);
      const existing = await kvGetJson(env, cKey, []);
      const byCid = new Map(existing.map((x) => [`${x.shop_id}|${x.campaign_id}`, x]));
      rows.forEach((x) => byCid.set(`${x.shop_id}|${x.campaign_id}`, x));
      const merged = Array.from(byCid.values()).sort((a, b) => Number(b.expense || 0) - Number(a.expense || 0));
      await kvPutJson(env, cKey, merged.slice(0, 60));
    }
  }

  index.lastSyncByFn[fn] = new Date().toISOString();
  await kvPutJson(env, KV_KEYS.ARCHIVE_INDEX, index);
  return Array.from(touchedMonths).sort((a, b) => b.localeCompare(a));
}

async function readArchivePayload(env, fn, selectedShops, requestedMonth, shopFilter = 'all') {
  const index = await getArchiveIndex(env);
  const allMonths = Array.isArray((index.monthsByFn || {})[fn]) ? index.monthsByFn[fn] : [];
  const lastSync = (index.lastSyncByFn || {})[fn] || '';
  if (!allMonths.length) {
    return { months: [], month: requestedMonth || 'all', lastSync, items: [], campaigns: [] };
  }

  let effectiveMonth = requestedMonth;
  if (!effectiveMonth) {
    effectiveMonth = allMonths[0];
  } else if (effectiveMonth !== 'all' && !allMonths.includes(effectiveMonth)) {
    effectiveMonth = allMonths[0];
  }

  const targetMonths = effectiveMonth === 'all' ? allMonths : [effectiveMonth];
  const indexedShops = Array.isArray((index.shopIdsByFn || {})[fn]) ? index.shopIdsByFn[fn] : [];
  const shopIds = new Set(selectedShops.map((s) => String(s.shop_id)));
  if (shopFilter && shopFilter !== 'all') {
    shopIds.add(String(shopFilter));
  } else {
    indexedShops.forEach((sid) => shopIds.add(String(sid)));
    if (!shopIds.size) shopIds.add('manual');
  }
  const items = [];
  const campMap = new Map();

  for (const sid of shopIds) {
    for (const ym of targetMonths) {
      const bucket = await kvGetJson(env, archiveBucketKey(fn, sid, ym), []);
      bucket.forEach((r) => items.push(r));
      if (fn === 'ads') {
        const camps = await kvGetJson(env, archiveCampaignKey(sid, ym), []);
        camps.forEach((c) => {
          const ck = `${c.shop_id}|${c.campaign_id}`;
          const prev = campMap.get(ck);
          if (!prev || effectiveMonth === 'all') {
            if (!prev) {
              campMap.set(ck, { ...c });
            } else {
              prev.expense += Number(c.expense || 0);
              prev.broad_gmv += Number(c.broad_gmv || 0);
              prev.direct_gmv += Number(c.direct_gmv || 0);
              prev.impression += Number(c.impression || 0);
              prev.clicks += Number(c.clicks || 0);
              prev.orders += Number(c.orders || 0);
            }
          }
        });
      }
    }
  }

  items.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const campaigns = Array.from(campMap.values()).sort((a, b) => Number(b.expense || 0) - Number(a.expense || 0));
  return {
    months: allMonths,
    month: effectiveMonth,
    lastSync,
    items,
    campaigns,
  };
}

function classifyAdCategory(info) {
  const ci = (info && info.common_info) || info || {};
  const adType = String(ci.ad_type || info.ad_type || '').toLowerCase();
  const bidding = String(ci.bidding_method || info.bidding_method || '').toLowerCase();
  const placement = String(ci.campaign_placement || info.campaign_placement || '').toLowerCase();
  if (adType === 'auto' || bidding === 'auto') return 'gmv_max';
  if (placement === 'search') return 'manual_search';
  if (placement === 'discovery' || placement === 'targeting') return 'manual_discovery';
  return 'manual_all';
}

function ddMmYyyyFromSec(sec) {
  return new Date(sec * 1000).toISOString().slice(0, 10).split('-').reverse().join('-');
}

function normalizeDdMmYyyyToIso(rawDt) {
  const s = String(rawDt || '').trim();
  if (/^\d{2}-\d{2}-\d{4}$/.test(s)) return s.split('-').reverse().join('-');
  return s;
}

async function syncShopeeFn(env, cfg, fn, selected, allShops, days, body = {}) {
  const nowSec = Math.floor(Date.now() / 1000);
  const fromSec = nowSec - days * 86400;
  const nowIso = new Date().toISOString();
  const records = [];
  const campaignSummaries = [];
  const warnings = [];

  for (const rawShop of selected) {
    let shop = rawShop;
    try {
      shop = await ensureValidShopToken(env, cfg, rawShop, allShops);
      if (fn === 'returns') {
        const seenRtn = new Map();
        const chunkSec = 14 * 86400;
        let winEnd = nowSec;
        while (winEnd > fromSec) {
          const winStart = Math.max(fromSec, winEnd - chunkSec);
          let pageNo = 0;
          while (pageNo < 10) {
            const res = await shopeeShopCall(
              cfg,
              shop,
              '/api/v2/returns/get_return_list',
              'GET',
              {
                page_no: pageNo,
                page_size: 100,
                update_time_from: winStart,
                update_time_to: winEnd,
              }
            );
            const list = (res.response && res.response.return) || [];
            list.forEach((rt) => {
              const itemsArr = Array.isArray(rt.item) ? rt.item : [];
              const qty = itemsArr.length
                ? itemsArr.reduce((sum, it) => sum + Number(it.amount || 0), 0)
                : Number(rt.item_count || 1);
              const productName = itemsArr
                .map((it) => String(it.name || '').trim())
                .filter(Boolean)
                .slice(0, 3)
                .join(' + ') || '-';
              const dt = new Date((rt.create_time || rt.update_time || nowSec) * 1000).toISOString().slice(0, 10);
              const key = `${shop.shop_id}|${rt.return_sn || (rt.order_sn + '_' + rt.create_time)}`;
              seenRtn.set(key, {
                id: key,
                return_sn: String(rt.return_sn || ''),
                order_sn: String(rt.order_sn || ''),
                shop_id: String(shop.shop_id),
                shop_name: shop.shop_name,
                create_time: Number(rt.create_time || 0),
                update_time: Number(rt.update_time || 0),
                date: dt,
                month: dt.slice(0, 7),
                status: String(rt.status || 'UNKNOWN'),
                reason: String(rt.reason || 'UNKNOWN'),
                text_reason: String(rt.text_reason || rt.reason || '-'),
                dispute_reason: Array.isArray(rt.dispute_reason)
                  ? rt.dispute_reason.join(', ')
                  : String(rt.dispute_reason || ''),
                return_solution: String(rt.return_solution ?? ''),
                product_name: productName,
                qty,
                refund_amount: Number(rt.refund_amount || 0),
                amount_before_discount: Number(rt.amount_before_discount || 0),
                synced_at: nowIso,
              });
            });
            if (!res.response || !res.response.more || list.length < 100) break;
            pageNo++;
          }
          winEnd = winStart;
        }
        seenRtn.forEach((v) => records.push(v));
      } else if (fn === 'ads') {
        const seenAds = new Map();
        const chunkSec = 27 * 86400;
        const windows = [];
        let winEnd = nowSec;
        while (winEnd > fromSec) {
          const winStart = Math.max(fromSec, winEnd - chunkSec);
          windows.push({ startDate: ddMmYyyyFromSec(winStart), endDate: ddMmYyyyFromSec(winEnd) });
          winEnd = winStart - 86400;
        }

        // 1. All CPC daily totals
        for (const w of windows) {
          const res = await shopeeShopCall(
            cfg,
            shop,
            '/api/v2/ads/get_all_cpc_ads_daily_performance',
            'GET',
            { start_date: w.startDate, end_date: w.endDate }
          );
          const rows = Array.isArray(res.response) ? res.response : [];
          rows.forEach((row) => {
            const isoDt = normalizeDdMmYyyyToIso(row.date);
            if (!isoDt) return;
            seenAds.set(`${shop.shop_id}|${isoDt}`, {
              id: `${shop.shop_id}|${isoDt}`,
              shop_id: String(shop.shop_id),
              shop_name: shop.shop_name,
              date: isoDt,
              month: isoDt.slice(0, 7),
              impression: Number(row.impression || 0),
              clicks: Number(row.clicks || 0),
              expense: Number(row.expense || 0),
              direct_gmv: Number(row.direct_gmv || 0),
              broad_gmv: Number(row.broad_gmv || 0),
              orders: Number(row.broad_order || 0),
              gmv_max_expense: 0,
              gmv_max_gmv: 0,
              manual_search_expense: 0,
              manual_search_gmv: 0,
              manual_discovery_expense: 0,
              manual_discovery_gmv: 0,
              manual_all_expense: 0,
              manual_all_gmv: 0,
              shop_other_expense: 0,
              shop_other_gmv: 0,
              synced_at: nowIso,
            });
          });
        }

        // 2. Product-level campaigns -> classify into GMV Max / Manual Search / Discovery / All
        try {
          const allCampaignIds = [];
          for (let pageIdx = 0; pageIdx < 3; pageIdx++) {
            const listRes = await shopeeShopCall(
              cfg,
              shop,
              '/api/v2/ads/get_product_level_campaign_id_list',
              'GET',
              { ad_type: 'all', limit: 100, offset: pageIdx * 100 }
            );
            const batch = (listRes.response && listRes.response.campaign_list) || [];
            batch.forEach((c) => {
              if (c && c.campaign_id) allCampaignIds.push(String(c.campaign_id));
            });
            if (!listRes.response || !listRes.response.has_next_page || batch.length < 100) break;
          }

          const campMeta = new Map();
          const activeIds = [];
          for (let i = 0; i < allCampaignIds.length; i += 100) {
            const slice = allCampaignIds.slice(i, i + 100);
            const infoRes = await shopeeShopCall(
              cfg,
              shop,
              '/api/v2/ads/get_product_level_campaign_setting_info',
              'GET',
              { campaign_id_list: slice.join(','), info_type_list: '1,2,3,4' }
            );
            const infoList = (infoRes.response && infoRes.response.campaign_list) || [];
            infoList.forEach((info) => {
              const cid = String(info.campaign_id || '');
              const ci = info.common_info || info;
              const dur = ci.campaign_duration || {};
              const endTs = Number(dur.end_time || 0);
              const category = classifyAdCategory(info);
              campMeta.set(cid, {
                campaign_id: cid,
                ad_name: String(ci.ad_name || info.ad_name || `Campaign #${cid}`),
                ad_type: String(ci.ad_type || info.ad_type || ''),
                bidding_method: String(ci.bidding_method || ''),
                campaign_placement: String(ci.campaign_placement || info.campaign_placement || ''),
                campaign_status: String(ci.campaign_status || ''),
                category,
              });
              // Skip campaigns that ended before requested sync window
              if (!endTs || endTs >= fromSec) {
                activeIds.push(cid);
              }
            });
          }

          const campByMonth = new Map();
          const targetIds = activeIds.length ? activeIds : Array.from(campMeta.keys());
          for (let i = 0; i < targetIds.length; i += 100) {
            const idChunk = targetIds.slice(i, i + 100).join(',');
            for (const w of windows) {
              const perfRes = await shopeeShopCall(
                cfg,
                shop,
                '/api/v2/ads/get_product_campaign_daily_performance',
                'GET',
                { campaign_id_list: idChunk, start_date: w.startDate, end_date: w.endDate }
              );
              const cList = (perfRes.response && perfRes.response.campaign_list) || [];
              cList.forEach((cItem) => {
                const cid = String(cItem.campaign_id || '');
                const meta = campMeta.get(cid) || {
                  campaign_id: cid,
                  ad_name: String(cItem.ad_name || `Campaign #${cid}`),
                  ad_type: String(cItem.ad_type || ''),
                  bidding_method: '',
                  campaign_placement: String(cItem.campaign_placement || ''),
                  category: classifyAdCategory(cItem),
                };
                const metricsList = Array.isArray(cItem.metrics_list) ? cItem.metrics_list : [];
                metricsList.forEach((mRow) => {
                  const isoDt = normalizeDdMmYyyyToIso(mRow.date);
                  if (!isoDt) return;
                  const ym = isoDt.slice(0, 7);
                  const rowKey = `${shop.shop_id}|${isoDt}`;
                  const dayObj = seenAds.get(rowKey);
                  const exp = Number(mRow.expense || 0);
                  const bgmv = Number(mRow.broad_gmv || 0);
                  const dgmv = Number(mRow.direct_gmv || 0);
                  const imp = Number(mRow.impression || 0);
                  const clk = Number(mRow.clicks || 0);
                  const ord = Number(mRow.broad_order || mRow.direct_order || 0);

                  if (dayObj) {
                    dayObj[`${meta.category}_expense`] = Number(dayObj[`${meta.category}_expense`] || 0) + exp;
                    dayObj[`${meta.category}_gmv`] = Number(dayObj[`${meta.category}_gmv`] || 0) + bgmv;
                  }

                  if (exp > 0 || bgmv > 0 || clk > 0) {
                    const cmKey = `${shop.shop_id}|${ym}|${cid}`;
                    const prev = campByMonth.get(cmKey) || {
                      shop_id: String(shop.shop_id),
                      shop_name: shop.shop_name,
                      month: ym,
                      campaign_id: cid,
                      ad_name: meta.ad_name,
                      ad_type: meta.ad_type,
                      bidding_method: meta.bidding_method,
                      campaign_placement: meta.campaign_placement,
                      category: meta.category,
                      expense: 0,
                      broad_gmv: 0,
                      direct_gmv: 0,
                      impression: 0,
                      clicks: 0,
                      orders: 0,
                    };
                    prev.expense += exp;
                    prev.broad_gmv += bgmv;
                    prev.direct_gmv += dgmv;
                    prev.impression += imp;
                    prev.clicks += clk;
                    prev.orders += ord;
                    campByMonth.set(cmKey, prev);
                  }
                });
              });
            }
          }
          campByMonth.forEach((v) => campaignSummaries.push(v));
        } catch (campErr) {
          warnings.push(`${shop.shop_name} (rincian kampanye): ${campErr instanceof Error ? campErr.message : String(campErr)}`);
        }

        // Compute Shop Ads / Residual CPC difference cleanly per day
        seenAds.forEach((dayObj) => {
          const prodExp =
            Number(dayObj.gmv_max_expense || 0) +
            Number(dayObj.manual_search_expense || 0) +
            Number(dayObj.manual_discovery_expense || 0) +
            Number(dayObj.manual_all_expense || 0);
          const prodGmv =
            Number(dayObj.gmv_max_gmv || 0) +
            Number(dayObj.manual_search_gmv || 0) +
            Number(dayObj.manual_discovery_gmv || 0) +
            Number(dayObj.manual_all_gmv || 0);
          dayObj.shop_other_expense = Math.max(0, Math.round((dayObj.expense - prodExp) * 100) / 100);
          dayObj.shop_other_gmv = Math.max(0, Math.round((dayObj.broad_gmv - prodGmv) * 100) / 100);
          records.push(dayObj);
        });
      } else if (fn === 'livestream') {
        const sIds = Array.isArray(body.session_ids)
          ? body.session_ids.map(String).filter(Boolean)
          : String(body.session_ids || '').split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
        const uid = String(body.user_id || shop.user_id || '').trim();
        if (!sIds.length || !uid) {
          warnings.push(`${shop.shop_name}: Sync API Live membutuhkan User ID & Session ID sesi Live, atau gunakan fitur Upload Excel/CSV Shopee Live dari Seller Centre.`);
        } else {
          for (const sid of sIds.slice(0, 15)) {
            const detail = await shopeeUserCall(cfg, shop, uid, '/api/v2/livestream/get_session_detail', 'GET', { session_id: sid });
            const metric = await shopeeUserCall(cfg, shop, uid, '/api/v2/livestream/get_session_metric', 'GET', { session_id: sid });
            const dResp = detail.response || {};
            const mResp = metric.response || {};
            const startTs = Number(dResp.start_time || dResp.create_time || nowSec);
            const dt = new Date(startTs * 1000).toISOString().slice(0, 10);
            const viewers = Number(mResp.views || mResp.viewer_count || 0);
            const orders = Number(mResp.orders || mResp.order_count || 0);
            records.push({
              id: `${shop.shop_id}|${sid}`,
              shop_id: String(shop.shop_id),
              shop_name: shop.shop_name,
              month: dt.slice(0, 7),
              date: dt,
              session_id: sid,
              title: String(dResp.title || `Shopee Live #${sid}`),
              duration_min: Math.round(Number(mResp.duration || 0) / 60),
              viewers,
              peak_ccu: Number(mResp.peak_ccu || 0),
              likes: Number(mResp.likes || mResp.like_count || 0),
              comments: Number(mResp.comments || 0),
              atc: Number(mResp.atc || mResp.add_to_cart_count || 0),
              orders,
              gmv: Number(mResp.gmv || mResp.placed_gmv || 0),
              conversion: viewers > 0 ? Math.round((orders / viewers) * 10000) / 10000 : 0,
              status: String(dResp.status || 'ENDED'),
              source: 'shopee_api',
              synced_at: nowIso,
            });
          }
        }
      } else if (fn === 'video') {
        const uid = String(body.user_id || shop.user_id || '').trim();
        if (!uid) {
          warnings.push(`${shop.shop_name}: Endpoint Shopee Video (v2.video.get_video_list) memerlukan Shopee User ID terotorisasi. Gunakan Upload Excel/CSV Shopee Video dari Seller Centre agar data langsung tersimpan ke KV & Google Sheet.`);
        } else {
          const vRes = await shopeeUserCall(cfg, shop, uid, '/api/v2/video/get_video_list', 'GET', { page_no: 1, page_size: 50 });
          const vList = (vRes.response && (vRes.response.list || vRes.response.video_list)) || [];
          vList.forEach((v) => {
            const ts = Number(v.create_time || v.post_time || nowSec);
            const dt = new Date(ts * 1000).toISOString().slice(0, 10);
            const vid = String(v.video_id || v.item_id || `${dt}-${Math.random().toString(36).slice(2, 6)}`);
            records.push({
              id: `${shop.shop_id}|${vid}`,
              shop_id: String(shop.shop_id),
              shop_name: shop.shop_name,
              month: dt.slice(0, 7),
              date: dt,
              video_id: vid,
              title: String(v.title || v.caption || `Video ${dt}`),
              views: Number(v.views || v.play_count || 0),
              avg_watch_sec: Number(v.avg_watch_time || 0),
              likes: Number(v.likes || v.like_count || 0),
              comments: Number(v.comments || v.comment_count || 0),
              shares: Number(v.shares || v.share_count || 0),
              product_clicks: Number(v.product_clicks || 0),
              orders: Number(v.orders || 0),
              gmv: Number(v.gmv || 0),
              source: 'shopee_api',
              synced_at: nowIso,
            });
          });
        }
      }
    } catch (err) {
      warnings.push(`${shop.shop_name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  let touchedMonths = [];
  if (records.length) {
    touchedMonths = await upsertArchiveBatch(env, fn, records, campaignSummaries);
  }
  return {
    syncedCount: records.length,
    touchedMonths,
    touchedItems: records,
    warnings,
  };
}

function buildShopeeDemoPayload(fn, shopFilter, monthFilter, days) {
  const shops = [
    { id: '9001001', name: 'Zymuno.id (Sandbox Demo)' },
    { id: '9001002', name: 'Zymuno Fit (Sandbox Demo)' },
  ].filter((s) => shopFilter === 'all' || s.id === shopFilter);

  const demoMonths = ['2026-12', '2026-11'];
  const allItems = [];
  const campList = [];
  const effectiveMonth = demoMonths.includes(monthFilter) || monthFilter === 'all' ? (monthFilter || '2026-12') : '2026-12';

  demoMonths.forEach((ym, mIdx) => {
    const dayMax = ym === '2026-12' ? 16 : 30;
    const sampleCount = Math.min(dayMax, mIdx === 0 ? 10 : 8);
    for (let i = 0; i < sampleCount; i++) {
      const dd = String(dayMax - i).padStart(2, '0');
      const dt = `${ym}-${dd}`;
      const st = shops[i % shops.length];
      if (fn === 'returns') {
        const statuses = ['ACCEPTED', 'SELLER_DISPUTE', 'REQUESTED', 'CLOSED', 'PROCESSING'];
        const reasons = [
          { code: 'DAMAGED_PARCEL', text: 'Kemasan bocor / rusak saat ekspedisi' },
          { code: 'WRONG_ITEM', text: 'Salah kirim varian produk' },
          { code: 'NOT_RECEIVED', text: 'Paket belum diterima pembeli' },
          { code: 'CHANGE_MIND', text: 'Pembeli berubah pikiran / salah order' },
        ];
        const rsn = reasons[(i + mIdx) % reasons.length];
        allItems.push({
          id: `${st.id}|RTN${ym.replace('-', '')}${1040 + i}`,
          return_sn: `RTN${ym.replace('-', '')}${String(1040 + i)}`,
          order_sn: `${ym.replace('-', '').slice(2)}${dd}${String(8840 + i)}XY`,
          shop_id: st.id,
          shop_name: st.name,
          month: ym,
          date: dt,
          status: statuses[i % statuses.length],
          reason: rsn.code,
          text_reason: rsn.text,
          dispute_reason: statuses[i % statuses.length] === 'SELLER_DISPUTE' ? 'Bukti packing video lengkap' : '',
          return_solution: 'RETURN_REFUND',
          product_name: i % 2 === 0 ? 'Zymuno Madu Herbal 200ml' : 'Zymuno For Femme 200ml',
          qty: 1 + (i % 2),
          refund_amount: 165000 + (i % 3) * 85000,
          amount_before_discount: 195000 + (i % 3) * 90000,
        });
      } else if (fn === 'ads') {
        const gmvMaxExp = 240000 + (i % 4) * 55000;
        const mSearchExp = 115000 + (i % 3) * 35000;
        const mDiscExp = 52000 + (i % 2) * 18000;
        const shopOtherExp = 48000 + (i % 3) * 12000;
        const totalExp = gmvMaxExp + mSearchExp + mDiscExp + shopOtherExp;
        const gmvMaxGmv = Math.round(gmvMaxExp * 3.85);
        const mSearchGmv = Math.round(mSearchExp * 3.4);
        const mDiscGmv = Math.round(mDiscExp * 2.6);
        const shopOtherGmv = Math.round(shopOtherExp * 3.1);
        const totalGmv = gmvMaxGmv + mSearchGmv + mDiscGmv + shopOtherGmv;
        allItems.push({
          id: `${st.id}|${dt}`,
          shop_id: st.id,
          shop_name: st.name,
          month: ym,
          date: dt,
          impression: 18500 + i * 750,
          clicks: 790 + i * 28,
          expense: totalExp,
          direct_gmv: Math.round(totalGmv * 0.72),
          broad_gmv: totalGmv,
          orders: 14 + (i % 6),
          gmv_max_expense: gmvMaxExp,
          gmv_max_gmv: gmvMaxGmv,
          manual_search_expense: mSearchExp,
          manual_search_gmv: mSearchGmv,
          manual_discovery_expense: mDiscExp,
          manual_discovery_gmv: mDiscGmv,
          manual_all_expense: 0,
          manual_all_gmv: 0,
          shop_other_expense: shopOtherExp,
          shop_other_gmv: shopOtherGmv,
        });
      } else if (fn === 'livestream') {
        const viewers = 1850 + i * 240;
        const orders = 24 + (i % 6) * 5;
        allItems.push({
          id: `${st.id}|LIVE-${ym.replace('-', '')}-${i}`,
          shop_id: st.id,
          shop_name: st.name,
          month: ym,
          date: dt,
          session_id: `LIVE-${ym.replace('-', '')}${i + 1}`,
          title: `Live Promo Zymuno ${dt.slice(5)}`,
          duration_min: 90 + (i % 3) * 30,
          viewers,
          peak_ccu: 95 + (i % 4) * 28,
          likes: 4300 + i * 320,
          comments: 310 + i * 25,
          atc: 140 + i * 14,
          orders,
          gmv: 4850000 + (i % 4) * 750000,
          conversion: Math.round((orders / viewers) * 10000) / 10000,
          status: 'ENDED',
          source: 'sandbox_demo',
        });
      } else if (fn === 'video') {
        allItems.push({
          id: `${st.id}|VID-${ym.replace('-', '')}-${i}`,
          shop_id: st.id,
          shop_name: st.name,
          month: ym,
          date: dt,
          video_id: `VID-${ym.replace('-', '')}${i + 1}`,
          title: `Review Testimoni Zymuno #${i + 1}`,
          views: 12400 + i * 1950,
          avg_watch_sec: 18 + (i % 5) * 4,
          likes: 640 + i * 85,
          comments: 42 + i * 6,
          shares: 38 + i * 5,
          product_clicks: 390 + i * 44,
          orders: 16 + (i % 5) * 4,
          gmv: 2950000 + (i % 4) * 420000,
          source: 'sandbox_demo',
        });
      }
    }

    if (fn === 'ads') {
      shops.forEach((st, idx) => {
        campList.push(
          { shop_id: st.id, shop_name: st.name, month: ym, campaign_id: `CMP-${idx}1`, ad_name: 'Zymuno Essential GMV Max Auto', category: 'gmv_max', expense: 2250000, broad_gmv: 8950000, direct_gmv: 6400000, impression: 98000, clicks: 4120, orders: 62 },
          { shop_id: st.id, shop_name: st.name, month: ym, campaign_id: `CMP-${idx}2`, ad_name: 'Keyword Herbal Pencarian Manual', category: 'manual_search', expense: 980000, broad_gmv: 3420000, direct_gmv: 2510000, impression: 44000, clicks: 1890, orders: 24 },
          { shop_id: st.id, shop_name: st.name, month: ym, campaign_id: `CMP-${idx}3`, ad_name: 'Produk Serupa Rekomendasi Discovery', category: 'manual_discovery', expense: 410000, broad_gmv: 1090000, direct_gmv: 780000, impression: 26500, clicks: 940, orders: 8 }
        );
      });
    }
  });

  const filteredItems = effectiveMonth === 'all' ? allItems : allItems.filter((it) => it.month === effectiveMonth);
  const filteredCamps = effectiveMonth === 'all' ? campList : campList.filter((c) => c.month === effectiveMonth);

  return {
    ok: true,
    fn,
    connected: true,
    isDemo: true,
    months: demoMonths,
    month: effectiveMonth,
    lastSync: '2026-12-17T10:30:00Z',
    days,
    items: filteredItems,
    campaigns: filteredCamps,
    warnings: ['Menampilkan data Sandbox Demo agar dapat diuji tanpa membuka kredensial atau omzet toko produksi.'],
  };
}
