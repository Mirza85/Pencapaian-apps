/**
 * Pencapaian Zymuno - Cloudflare Worker Backend
 * Handles:
 *  - /api/auth/*   : Role-isolated login (admin vs shopee_reviewer)
 *  - /api/shopee/* : Shopee Open Platform v2 OAuth, token auto-refresh,
 *                    Returns, Ads, and Livestream APIs backed by ZYMUNO_KV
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
        byId.set(sid, {
          shop_id: sid,
          shop_name: shopName,
          region,
          status,
          env: cfg.envMode,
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
      const refreshed = await ensureValidShopToken(env, cfg, { ...target, expire_at: 0 }, shops);
      return jsonRes({ ok: true, shop_id: refreshed.shop_id, expire_at: refreshed.expire_at });
    }
  }

  if (path === '/api/shopee/data' && request.method === 'GET') {
    const fn = url.searchParams.get('fn') || 'returns';
    const shopFilter = url.searchParams.get('shop_id') || 'all';
    const days = Math.min(90, Math.max(1, Number(url.searchParams.get('days') || 30)));
    const wantDemo = url.searchParams.get('demo') === '1' || session.role === 'reviewer';

    if (wantDemo) {
      return jsonRes(buildShopeeDemoPayload(fn, shopFilter, days));
    }

    const cfg = await getShopeeConfig(env);
    const shops = await kvGetJson(env, KV_KEYS.SHOPS, []);
    const selected =
      shopFilter === 'all'
        ? shops
        : shops.filter((s) => String(s.shop_id) === String(shopFilter));

    if (!selected.length) {
      return jsonRes({
        ok: true,
        fn,
        connected: false,
        items: [],
        warnings: ['Belum ada toko Shopee terhubung. Klik "Hubungkan Toko (OAuth)" pada fungsi "Koneksi Toko & Key" atau nyalakan "Preview Demo".'],
      });
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const fromSec = nowSec - days * 86400;
    const items = [];
    const warnings = [];

    for (const rawShop of selected) {
      let shop = rawShop;
      try {
        shop = await ensureValidShopToken(env, cfg, rawShop, shops);
        if (fn === 'returns') {
          const seenRtn = new Map();
          const chunkSec = 14 * 86400; // Shopee API cap: max 15 days per request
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
                const qty = Array.isArray(rt.item)
                  ? rt.item.reduce((sum, it) => sum + Number(it.amount || 0), 0)
                  : Number(rt.item_count || 1);
                const key = String(rt.return_sn || (rt.order_sn + '_' + rt.create_time));
                seenRtn.set(key, {
                  return_sn: rt.return_sn,
                  order_sn: rt.order_sn,
                  shop_id: shop.shop_id,
                  shop_name: shop.shop_name,
                  create_time: rt.create_time,
                  update_time: rt.update_time,
                  date: new Date((rt.create_time || rt.update_time || nowSec) * 1000).toISOString().slice(0, 10),
                  status: rt.status || 'UNKNOWN',
                  reason: rt.text_reason || rt.reason || '-',
                  refund_amount: Number(rt.refund_amount || 0),
                  qty,
                });
              });
              if (!res.response || !res.response.more || list.length < 100) break;
              pageNo++;
            }
            winEnd = winStart;
          }
          seenRtn.forEach((v) => items.push(v));
        } else if (fn === 'ads') {
          const seenAds = new Map();
          const chunkSec = 27 * 86400; // Shopee Ads cap: max 1 calendar month per request
          let winEnd = nowSec;
          while (winEnd > fromSec) {
            const winStart = Math.max(fromSec, winEnd - chunkSec);
            const startDate = new Date(winStart * 1000).toISOString().slice(0, 10).split('-').reverse().join('-');
            const endDate = new Date(winEnd * 1000).toISOString().slice(0, 10).split('-').reverse().join('-');
            const res = await shopeeShopCall(
              cfg,
              shop,
              '/api/v2/ads/get_all_cpc_ads_daily_performance',
              'GET',
              { start_date: startDate, end_date: endDate }
            );
            const rows = Array.isArray(res.response) ? res.response : [];
            rows.forEach((row) => {
              const rawDt = String(row.date || '');
              const isoDt = /^\d{2}-\d{2}-\d{4}$/.test(rawDt)
                ? rawDt.split('-').reverse().join('-')
                : rawDt;
              seenAds.set(`${shop.shop_id}|${isoDt}`, {
                shop_id: shop.shop_id,
                shop_name: shop.shop_name,
                date: isoDt,
                impression: Number(row.impression || 0),
                clicks: Number(row.clicks || 0),
                expense: Number(row.expense || 0),
                direct_gmv: Number(row.direct_gmv || 0),
                broad_gmv: Number(row.broad_gmv || 0),
                orders: Number(row.broad_order || 0),
              });
            });
            winEnd = winStart - 86400;
          }
          Array.from(seenAds.values())
            .sort((a, b) => String(b.date).localeCompare(String(a.date)))
            .forEach((v) => items.push(v));
        } else if (fn === 'livestream') {
          try {
            const res = await shopeeShopCall(
              cfg,
              shop,
              '/api/v2/livestream/get_session_list',
              'GET',
              { page_no: 1, page_size: 20 }
            );
            const rows = (res.response && (res.response.list || res.response.sessions)) || [];
            rows.forEach((row) => {
              items.push({
                shop_id: shop.shop_id,
                shop_name: shop.shop_name,
                session_id: String(row.session_id || ''),
                title: row.title || 'Shopee Live',
                date: row.start_time ? new Date(row.start_time * 1000).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
                viewers: Number(row.viewer_count || row.views || 0),
                likes: Number(row.like_count || 0),
                orders: Number(row.order_count || 0),
                gmv: Number(row.gmv || 0),
                status: row.status || 'ENDED',
              });
            });
          } catch (liveErr) {
            const msg = liveErr instanceof Error ? liveErr.message : String(liveErr);
            if (liveErr && (liveErr.shopeeCode === 'error_not_found' || msg.includes('error_not_found'))) {
              warnings.push(`${shop.shop_name}: Shopee Open API v2 tidak menyediakan daftar riwayat sesi Live massal per toko (endpoint Live hanya berbasis session_id / Shopee Partner Live). Klik "Preview Demo" untuk melihat simulasi UI Live.`);
            } else {
              throw liveErr;
            }
          }
        }
      } catch (err) {
        warnings.push(`${shop.shop_name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    return jsonRes({
      ok: true,
      fn,
      connected: true,
      isDemo: false,
      days,
      items,
      warnings,
    });
  }

  return jsonRes({ ok: false, error: `Endpoint tidak ditemukan: ${path}` }, 404);
}

function buildShopeeDemoPayload(fn, shopFilter, days) {
  const shops = [
    { id: '9001001', name: 'Zymuno.id (Sandbox Demo)' },
    { id: '9001002', name: 'Zymuno Fit (Sandbox Demo)' },
  ].filter((s) => shopFilter === 'all' || s.id === shopFilter);

  const items = [];
  const today = new Date();
  const count = Math.min(days, 10);

  for (let i = 0; i < count; i++) {
    const dt = new Date(today.getTime() - i * 86400000).toISOString().slice(0, 10);
    const st = shops[i % shops.length];
    if (fn === 'returns') {
      const statuses = ['ACCEPTED', 'JUDGING', 'REQUESTED', 'CLOSED', 'PROCESSING'];
      const reasons = ['Kemasan rusak saat pengiriman', 'Salah pesan varian', 'Item kurang / tidak lengkap', 'Pembeli membatalkan pesanan'];
      items.push({
        return_sn: `RTN2612${String(1040 + i)}`,
        order_sn: `261210${String(8840 + i)}XY`,
        shop_id: st.id,
        shop_name: st.name,
        date: dt,
        status: statuses[i % statuses.length],
        reason: reasons[i % reasons.length],
        refund_amount: 165000 + (i % 3) * 85000,
        qty: 1 + (i % 2),
      });
    } else if (fn === 'ads') {
      const exp = 420000 + (i % 4) * 95000;
      const gmv = exp * (3.4 + (i % 3) * 0.45);
      items.push({
        shop_id: st.id,
        shop_name: st.name,
        date: dt,
        impression: 14500 + i * 750,
        clicks: 610 + i * 28,
        expense: exp,
        direct_gmv: Math.round(gmv * 0.72),
        broad_gmv: Math.round(gmv),
        orders: 11 + (i % 5),
      });
    } else if (fn === 'livestream') {
      items.push({
        shop_id: st.id,
        shop_name: st.name,
        session_id: `LIVE-${261201 + i}`,
        title: `Live Promo Zymuno ${dt.slice(5)}`,
        date: dt,
        viewers: 1850 + i * 210,
        likes: 4300 + i * 320,
        orders: 24 + (i % 6) * 4,
        gmv: 4850000 + (i % 4) * 650000,
        status: 'ENDED',
      });
    }
  }

  return {
    ok: true,
    fn,
    connected: true,
    isDemo: true,
    days,
    items,
    warnings: ['Menampilkan data Sandbox Demo agar dapat diuji tanpa membuka kredensial atau omzet toko produksi.'],
  };
}
