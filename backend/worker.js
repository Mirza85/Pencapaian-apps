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
  AUTH_USERS: 'auth:users',
  AUTH_PENDING: 'auth:pending',
  AUTH_GOOGLE_CFG: 'auth:google_config',
  AUTH_PRESENCE: 'auth:presence',
  SKU_INDEX: 'shopee:sku:index',
  MARKETING_ACTIVITIES: 'marketing:activities',
  MARKETING_ACTIVITY_LOGS: 'marketing:activity_logs',
};

const PRESENCE_TTL_MS = 5 * 60 * 1000;
const PRESENCE_PRUNE_MS = 30 * 60 * 1000;
const PRESENCE_WRITE_INTERVAL_MS = 150 * 1000;
const DEFAULT_ADMIN_EMAIL = 'mirzaaliarsyad85@gmail.com';

const DEFAULT_PARTNER_ID = '1259660';
const DEFAULT_ADMIN_USER = 'duke';
const DEFAULT_ADMIN_PASS = 'admin';
const REVIEWER_USER = 'shopee_reviewer';
const REVIEWER_PASS = 'ShopeeReview#2026';

export { GeminiDesk } from './gemini.js';
export { ShopeeClock } from './sync-clock.js';

function syncClock(env) {
  return env.SHOPEE_CLOCK.getByName(KV_KEYS.ARCHIVE_INDEX);
}

export default {
  async scheduled(event, env) {
    await Promise.all([scheduledShopee(env,event.scheduledTime),
      captureForecast(env,event.scheduledTime).catch(()=>console.warn('Forecast snapshot failed'))]);
  },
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

async function sha256Hex(input) {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(String(input || '')));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashUserPassword(pw) {
  return sha256Hex('zymuno_auth_v1:' + String(pw || ''));
}

function getBuiltinUsers(env) {
  const adminUser = String(env.ADMIN_USER || DEFAULT_ADMIN_USER);
  const adminEmail = String(env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).toLowerCase();
  const revUser = String(env.REVIEWER_USER || REVIEWER_USER);
  return [
    {
      id: 'builtin_admin',
      username: adminUser,
      email: adminEmail,
      displayName: 'Tim Zymuno',
      role: 'admin',
      active: true,
      builtin: true,
    },
    {
      id: 'builtin_reviewer',
      username: revUser,
      email: '',
      displayName: 'Shopee Go-Live Reviewer',
      role: 'reviewer',
      active: true,
      builtin: true,
    },
  ];
}

async function getGoogleClientId(env) {
  const stored = await kvGetJson(env, KV_KEYS.AUTH_GOOGLE_CFG, {});
  return String(stored.clientId || env.GOOGLE_CLIENT_ID || '').trim();
}

async function readPresenceMap(env) {
  const raw = await kvGetJson(env, KV_KEYS.AUTH_PRESENCE, { sessions: {} });
  return raw && typeof raw.sessions === 'object' ? raw.sessions : {};
}

function filterActivePresence(sessions, now = Date.now()) {
  return Object.values(sessions || {})
    .filter((s) => s && now - Number(s.lastSeen || 0) <= PRESENCE_TTL_MS)
    .sort((a, b) => Number(b.lastSeen || 0) - Number(a.lastSeen || 0));
}

async function touchPresence(env, session, page = '', forceWrite = false) {
  if (!session || !session.sid || !env.ZYMUNO_KV) return [];
  const now = Date.now();
  const sessions = await readPresenceMap(env);
  const prev = sessions[session.sid];
  const nextPage = String(page || (prev && prev.page) || 'overview');
  const shouldWrite =
    forceWrite ||
    !prev ||
    prev.page !== nextPage ||
    now - Number(prev.lastSeen || 0) >= PRESENCE_WRITE_INTERVAL_MS;

  if (shouldWrite) {
    const cleaned = {};
    Object.entries(sessions).forEach(([k, v]) => {
      if (v && now - Number(v.lastSeen || 0) <= PRESENCE_PRUNE_MS) {
        cleaned[k] = v;
      }
    });
    cleaned[session.sid] = {
      sid: session.sid,
      username: session.username || session.email || 'user',
      email: session.email || '',
      displayName: session.displayName || session.username || 'User',
      role: session.role || 'member',
      loginMethod: session.loginMethod || 'password',
      page: nextPage,
      loginAt: (prev && prev.loginAt) || new Date(now).toISOString(),
      lastSeen: now,
    };
    await kvPutJson(env, KV_KEYS.AUTH_PRESENCE, { sessions: cleaned });
    return filterActivePresence(cleaned, now);
  }
  return filterActivePresence(sessions, now);
}

async function removePresence(env, sid) {
  if (!sid || !env.ZYMUNO_KV) return;
  const sessions = await readPresenceMap(env);
  if (!sessions[sid]) return;
  delete sessions[sid];
  await kvPutJson(env, KV_KEYS.AUTH_PRESENCE, { sessions });
}

async function getAuthSecret(env) {
  if(env.AUTH_SECRET) return env.AUTH_SECRET;
  const raw=await env.AI_DESK.getByName('vault').secret('session');
  return btoa(String.fromCharCode(...raw));
}

async function signSessionToken(payloadObj, env) {
  const enc = new TextEncoder();
  const bodyB64 = btoa(String.fromCharCode(...enc.encode(JSON.stringify(payloadObj))));
  const sigHex = await hmacSha256Hex(await getAuthSecret(env), bodyB64);
  return bodyB64 + '.' + sigHex;
}

async function verifySessionToken(token, env) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [bodyB64, sigHex] = token.split('.');
  if (!bodyB64 || !sigHex) return null;
  const expected = await hmacSha256Hex(await getAuthSecret(env), bodyB64);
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

  if (cfg.meter) {
    if (cfg.meter.requests>=43) throw Error('quota');
    cfg.meter.requests++;
  }
  const resp = await fetch(url.toString(), {
    signal: cfg.meter ? AbortSignal.timeout(12000) : undefined,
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
    if (Array.isArray(v)) {
      v.forEach((item) => {
        if (item !== undefined && item !== null && item !== '') url.searchParams.append(k, String(item));
      });
    } else if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v));
    }
  });

  if (cfg.meter) {
    if (cfg.meter.requests>=43) throw Error('quota');
    cfg.meter.requests++;
  }
  const resp = await fetch(url.toString(), {
    signal: cfg.meter ? AbortSignal.timeout(12000) : undefined,
    method,
    headers: bodyObj ? { 'Content-Type': 'application/json' } : undefined,
    body: bodyObj ? JSON.stringify(bodyObj) : undefined,
  });
  const text = await resp.text();
  let json;
  try {
    json = JSON.parse(path.endsWith('/get_comment')?text.replace(/("comment_id"\s*:\s*)(\d{16,})(?=\s*[,}])/g,'$1"$2"'):text);
  } catch {
    throw new Error('Shopee API tidak mengembalikan JSON.');
  }
  if (json.error && json.error !== '') {
    if (cfg.meter) {
      cfg.meter.api=path.split('/').pop();
      cfg.meter.code=/^[a-z0-9_.-]{1,60}$/i.test(json.error)?json.error:'api_error';
    }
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
    if (Array.isArray(v)) {
      v.forEach((item) => {
        if (item !== undefined && item !== null && item !== '') url.searchParams.append(k, String(item));
      });
    } else if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v));
    }
  });

  if (cfg.meter) {
    if (cfg.meter.requests>=43) throw Error('quota');
    cfg.meter.requests++;
  }
  const resp = await fetch(url.toString(), {
    signal: cfg.meter ? AbortSignal.timeout(12000) : undefined,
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
    if (cfg.meter) {
      cfg.meter.api=path.split('/').pop();
      cfg.meter.code=/^[a-z0-9_.-]{1,60}$/i.test(json.error)?json.error:'api_error';
    }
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

async function handleGemini(request,env) {
  const s=await requireSession(request,env);
  if(!s) return jsonRes({ok:false,error:'Silakan login ulang.'},401);
  const denied=()=>jsonRes({ok:false,error:'Akses AI tidak diizinkan.'},403);
  if(request.method!=='POST'||!s.uid||s.role==='reviewer')return denied();
  const rows=await kvGetJson(env,KV_KEYS.AUTH_USERS,[]);
  const users=[...getBuiltinUsers(env),...rows].filter(u=>u.active!==false&&u.role!=='reviewer'&&u.id)
    .map(u=>({id:String(u.id),name:u.displayName||u.username||u.email,admin:u.role==='admin',
      login:u.username||u.email}));
  const user=users.find(u=>u.id===s.uid&&u.login===s.username&&u.admin===(s.role==='admin'));
  if(!user)return denied();
  const raw=await request.text();
  if(raw.length>5000)return jsonRes({ok:false,error:'Permintaan terlalu panjang.'},400);
  const b=JSON.parse(raw);
  const desk=env.AI_DESK.getByName('team');
  const shops=(await kvGetJson(env,KV_KEYS.SHOPS,[])).map(x=>({id:String(x.shop_id),name:x.shop_name||String(x.shop_id)}));
  const knowledge='https://docs.google.com/spreadsheets/d/14aOoOdW7Ut8jUmWyglC3Mt9wwm7NpWNz-kE6xsOsB_Y';
  if(b.action==='center'){
    const index=await getArchiveIndex(env);
    const actStore=await readMarketingActivityStore(env);
    const p=await desk.run(user,[],{action:'status'});
    return jsonRes({ok:true,knowledge,shops,admin:user.admin,personal:p.me.connected,workspace:user.admin&&p.workspace,
      updated:{...Object.fromEntries(['orders','ads','returns'].map(k=>[k,index.lastSyncByFn?.[k]||null])),
        activities:actStore.updatedAt||null}});
  }
  if(b.action==='remove'||b.action==='clear'){
    const result=await desk.run(user,[],b);
    return jsonRes(result,result.ok?200:403);
  }
  if(b.action==='brief'){
    const error=error=>jsonRes({ok:false,error},400);

    const valid=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d);
    const today=new Date(Date.now()+25200000).toISOString().slice(0,10);
    if(!valid(b.start)||!valid(b.end)||b.start>b.end||b.end>today||Date.parse(b.end)-Date.parse(b.start)>30*86400000)
      return error('Pilih rentang maksimal 31 hari hingga hari ini.');
    const selected=shops.filter(x=>b.shop==='all'||b.shop===x.id);
    if(!selected.length)return error('Toko tidak tersedia.');
    const months=[...new Set([b.start.slice(0,7),b.end.slice(0,7),new Date(Math.min(Date.parse(b.end),Date.parse(b.start)+86400000*15)).toISOString().slice(0,7)])];
    const daily=[],campaigns=[];
    for(const shop of selected){
      const dates=new Map();
      for(const fn of ['orders','ads','returns']){
        for(const ym of months){
          const bucket=await kvGetJson(env,archiveBucketKey(fn,shop.id,ym),[]);
          for(const r of bucket){
            const date=String(r.date||'').slice(0,10);
            if(!valid(date)||date<b.start||date>b.end||(fn==='returns'&&isExcludedReturnRow(r)))continue;
            const row=dates.get(date)||{date,toko:shop.name};
            const n=k=>Number(r[k])||0;
            if(fn==='orders'){
              row.pesananSendiri=n('seller_orders');
              row.pesananFbs=n('fbs_orders');
              row.omzetSendiri=n('seller_omzet');
              row.omzetFbs=n('fbs_omzet');
              row.omzet=row.omzetSendiri+row.omzetFbs;
              row.pesanan=row.pesananSendiri+row.pesananFbs;
              row.batal=n('cancelled_orders');
              row.aov=row.pesanan?Math.round(row.omzet/row.pesanan):null;
            }else if(fn==='ads'){
              row.biaya=n('expense'); row.gmvIklan=n('broad_gmv');
              row.klik=n('clicks'); row.tayang=n('impression');
              row.roas=row.biaya?+(row.gmvIklan/row.biaya).toFixed(2):null;
            }else{
              row.kasusReturRefund=(row.kasusReturRefund||0)+1;
              row.refund=(row.refund||0)+n('refund_amount');
            }
            dates.set(date,row);
          }
        }
      }
      daily.push(...dates.values());
      const totals=new Map();
      for(const ym of months){
        const ads=await kvGetJson(env,archiveCampaignKey(shop.id,ym),[]);
        for(const ad of ads){
          if(!ad.campaign_id)continue;
          for(const [date,metrics] of Object.entries(ad.days||{})){
            if(!valid(date)||date<b.start||date>b.end||!Array.isArray(metrics))continue;
            const item=totals.get(ad.campaign_id)||{toko:shop.name,kampanye:String(ad.ad_name||ad.category||'Iklan').slice(0,100),biaya:0,gmvLuas:0,klik:0,hari:0};
            item.biaya+=Number(metrics[0])||0;
            item.gmvLuas+=Number(metrics[1])||0;
            item.klik+=Number(metrics[4])||0;
            item.hari++;
            totals.set(ad.campaign_id,item);
          }
        }
      }
      campaigns.push(...[...totals.values()].filter(x=>x.biaya>0).sort((a,b)=>b.biaya-a.biaya).slice(0,5));
    }
    if(!daily.length)return error('Tidak ada arsip untuk periode ini. Coba tanggal lain.');
    const actStore=await readMarketingActivityStore(env);
    const winStart=new Date(Date.parse(b.start)-7*86400000).toISOString().slice(0,10);
    const selectedNames=new Set(selected.map(x=>normalizeShopLabel(x.name)));
    const acts=(actStore.items||[]).filter(a=>{
      const sd=String(a.startDate||''), ed=String(a.endDate||sd);
      if(!sd||ed<winStart||sd>b.end)return false;
      if(b.shop==='all'||!a.store||/semua/i.test(a.store))return true;
      const norm=normalizeShopLabel(a.store);
      return selectedNames.has(norm)||[...selectedNames].some(n=>n.includes(norm)||norm.includes(n));
    }).slice(0,30).map(a=>({
      id:a.id, mulai:a.startDate, selesai:a.endDate, divisi:a.division, marketplace:a.marketplace,
      toko:a.store, varian:a.variant, jenis:a.activityType, sebelum:a.beforeState,
      sesudah:a.afterState, tujuan:a.goal, catatan:a.notes
    }));
    const reportPayload={today,mulai:b.start,sampai:b.end,toko:selected.map(x=>x.name),
      harian:daily.sort((a,b)=>a.date.localeCompare(b.date)),limaKampanyeBiayaTerbesarPerToko:campaigns};
    if(acts.length) reportPayload.aktivitasMarketing=acts;
    return jsonRes({ok:true,report:reportPayload});
  }
  return jsonRes({ok:false,error:'Gunakan AI Center dan Gemini pribadi. Muat ulang halaman.'},410);
}

// Forecasts use the same Data Entry payload as the dashboard, never Shopee orders.
async function captureForecast(env,time) {
  const local=new Date(time+7*3600000);
  if(local.getUTCHours()!==16 || ![5,35].includes(local.getUTCMinutes()) || !env.SHOPEE_SHEET_URL || !env.ZYMUNO_KV) return;
  const day=local.getUTCDate(), month=local.toISOString().slice(0,7);
  if(day===1) return;
  const key='forecast:v1:'+month;
  const history=await kvGetJson(env,key,{});
  if(history[day]) return;
  const url=new URL(env.SHOPEE_SHEET_URL);
  if(url.protocol!=='https:' || url.hostname!=='script.google.com') return;
  const res=await fetch(url.href,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
    signal:AbortSignal.timeout(25000),body:JSON.stringify({action:'getAllData',apiKey:env.SHOPEE_SHEET_KEY||'',payload:{force:false}})});
  const data=await res.json();
  if(!res.ok || !data.ok) throw Error('Data Entry unavailable');
  await import('../frontend/forecast.js');
  const record=globalThis.Forecast.snapshot(data,month,day);
  if(!Object.keys(record).length) return;
  history[day]={time,record};
  await env.ZYMUNO_KV.put(key,JSON.stringify(history));
}

async function forecastApi(request,url,env,session) {
  const month=url.searchParams.get('month'), basis=url.searchParams.get('basis');
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)||!['bersih','kotor'].includes(basis)) return jsonRes({ok:false,error:'Periode tidak valid.'},400);
  if(session.role==='reviewer') return jsonRes({ok:false,error:'Mode demo.'},403);
  const key='forecast:targets:'+month+':'+basis;
  if(request.method==='GET'){
    const [targets,history]=await Promise.all([kvGetJson(env,key,{}),kvGetJson(env,'forecast:v1:'+month,{})]);
    return jsonRes({ok:true,targets,history});
  }
  if(request.method!=='POST'||session.role!=='admin') return jsonRes({ok:false,error:'Khusus admin.'},403);
  const targets=await request.json().catch(()=>null);
  if(!targets||Object.keys(targets).length!==3||!['mp','ak','crm'].every(id=>Number.isSafeInteger(targets[id])&&targets[id]>=0&&targets[id]<=1e14))
    return jsonRes({ok:false,error:'Isi tiga target dalam rupiah bulat.'},400);
  await env.ZYMUNO_KV.put(key,JSON.stringify(targets));
  return jsonRes({ok:true,targets});
}

async function handleApi(request, url, env) {
  const path = url.pathname;
  if(path==='/api/shopee/gemini'){
    try {return await handleGemini(request,env);}
    catch {return jsonRes({ok:false,error:'Layanan AI tidak tersedia. Periksa koneksi lalu coba lagi.'},503);}
  }

  /* ---------- Auth Routes ---------- */
  if (path === '/api/auth/google-config' && request.method === 'GET') {
    const clientId = await getGoogleClientId(env);
    return jsonRes({ ok: true, clientId, enabled: Boolean(clientId) });
  }

  if (path === '/api/auth/google' && request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch { return jsonRes({ ok: false, error: 'Payload tidak valid.' }, 400); }
    const credential = String(body.credential || '').trim();
    if (!credential) return jsonRes({ ok: false, error: 'Token Google kosong.' }, 400);

    const clientId = await getGoogleClientId(env);
    const verifyResp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (!verifyResp.ok) {
      return jsonRes({ ok: false, error: 'Verifikasi token Google gagal atau kedaluwarsa.' }, 401);
    }
    const gInfo = await verifyResp.json();
    const email = String(gInfo.email || '').trim().toLowerCase();
    const emailVerified = gInfo.email_verified === true || gInfo.email_verified === 'true';
    if (!email || !emailVerified) {
      return jsonRes({ ok: false, error: 'Email Google belum terverifikasi.' }, 401);
    }
    if (clientId && gInfo.aud && String(gInfo.aud) !== clientId) {
      return jsonRes({ ok: false, error: 'Google Client ID tidak cocok dengan konfigurasi aplikasi.' }, 401);
    }

    const kvUsers = await kvGetJson(env, KV_KEYS.AUTH_USERS, []);
    const allBuiltins = getBuiltinUsers(env).filter((u) => u.role === 'admin');
    const matched = kvUsers.find((u) => u && u.email && String(u.email).toLowerCase() === email)
      || allBuiltins.find((u) => u.email && String(u.email).toLowerCase() === email);

    if (!matched) {
      const pending = await kvGetJson(env, KV_KEYS.AUTH_PENDING, []);
      const filtered = pending.filter((p) => String(p.email || '').toLowerCase() !== email);
      filtered.unshift({
        email,
        displayName: String(gInfo.name || email.split('@')[0]),
        requestedAt: new Date().toISOString(),
      });
      await kvPutJson(env, KV_KEYS.AUTH_PENDING, filtered.slice(0, 40));
      return jsonRes({
        ok: false,
        code: 'GOOGLE_PENDING_APPROVAL',
        error: `Akun Google (${email}) belum terdaftar di daftar akses. Permintaan akses telah dikirim ke Admin untuk disetujui.`,
      }, 403);
    }
    if (matched.active === false) {
      return jsonRes({ ok: false, error: `Akun (${email}) sedang dinonaktifkan oleh Admin.` }, 403);
    }

    const sid = crypto.randomUUID();
    const session = {
      sid,
      uid: String(matched.id),
      username: matched.username || email,
      email,
      displayName: matched.displayName || gInfo.name || email,
      role: matched.role === 'admin' ? 'admin' : 'member',
      loginMethod: 'google',
      exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    };
    const token = await signSessionToken(session, env);
    await touchPresence(env, session, 'overview', true);
    return jsonRes({ ok: true, token, user: session });
  }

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
    let email = '';
    let uid;
    let canonicalUser = username;

    if ((username === adminUser || username.toLowerCase() === String(env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).toLowerCase()) && password === adminPass) {
      role = 'admin';
      canonicalUser = adminUser;
      email = String(env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).toLowerCase();
      displayName = 'Tim Zymuno';
    } else if (username === revUser && password === revPass) {
      role = 'reviewer';
      canonicalUser = revUser;
      displayName = 'Shopee Go-Live Reviewer';
    } else {
      const kvUsers = await kvGetJson(env, KV_KEYS.AUTH_USERS, []);
      const uLower = username.toLowerCase();
      const found = kvUsers.find((u) =>
        u && u.active !== false && (
          String(u.username || '').toLowerCase() === uLower ||
          (u.email && String(u.email).toLowerCase() === uLower)
        )
      );
      if (found && found.passwordHash) {
        const pwHash = await hashUserPassword(password);
        if (pwHash === found.passwordHash) {
          role = found.role === 'admin' ? 'admin' : 'member';
          uid = String(found.id);
          canonicalUser = found.username || found.email || username;
          email = found.email || '';
          displayName = found.displayName || canonicalUser;
        }
      }
      if (!role) {
        return jsonRes({ ok: false, error: 'Username/email atau password salah.' }, 401);
      }
    }

    const sid = crypto.randomUUID();
    const session = {
      sid,
      uid: uid || (role === 'admin' ? 'builtin_admin' : 'builtin_reviewer'),
      username: canonicalUser,
      email,
      displayName,
      role,
      loginMethod: 'password',
      exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    };
    const token = await signSessionToken(session, env);
    await touchPresence(env, session, 'overview', true);
    return jsonRes({ ok: true, token, user: session });
  }

  if (path === '/api/auth/session' && request.method === 'GET') {
    const sess = await requireSession(request, env);
    if (!sess) return jsonRes({ ok: false, error: 'Sesi tidak valid.' }, 401);
    const builtins = getBuiltinUsers(env);
    const isBuiltin = builtins.some((b) => String(b.username || '').toLowerCase() === String(sess.username || '').toLowerCase());
    if (!isBuiltin) {
      const kvUsers = await kvGetJson(env, KV_KEYS.AUTH_USERS, []);
      const uLower = String(sess.username || '').toLowerCase();
      const eLower = String(sess.email || '').toLowerCase();
      const found = kvUsers.find((u) =>
        u && (
          (uLower && String(u.username || '').toLowerCase() === uLower) ||
          (eLower && u.email && String(u.email).toLowerCase() === eLower)
        )
      );
      if (!found || found.active === false) {
        return jsonRes({ ok: false, error: 'Akun Anda tidak aktif atau telah dihapus oleh Admin.' }, 401);
      }
      sess.role = found.role === 'admin' ? 'admin' : 'member';
      sess.displayName = found.displayName || sess.displayName;
      sess.email = found.email || sess.email || '';
    }
    return jsonRes({ ok: true, user: sess });
  }

  if (path === '/api/auth/heartbeat' && request.method === 'POST') {
    const sess = await requireSession(request, env);
    if (!sess) return jsonRes({ ok: false, error: 'Sesi tidak valid.' }, 401);
    let body = {};
    try { body = await request.json(); } catch {}
    const active = await touchPresence(env, sess, body.page || '', Boolean(body.force));
    if (sess.role === 'admin') {
      return jsonRes({ ok: true, onlineCount: active.length });
    }
    return jsonRes({ ok: true });
  }

  if (path === '/api/auth/logout' && request.method === 'POST') {
    const sess = await requireSession(request, env);
    if (sess && sess.sid) {
      await removePresence(env, sess.sid);
    }
    return jsonRes({ ok: true });
  }

  if (path === '/api/auth/presence' && request.method === 'GET') {
    const sess = await requireSession(request, env);
    if (!sess || sess.role !== 'admin') {
      return jsonRes({ ok: false, error: 'Hanya Admin yang dapat melihat daftar pengguna online.' }, 403);
    }
    const sessions = await readPresenceMap(env);
    const active = filterActivePresence(sessions);
    return jsonRes({
      ok: true,
      onlineCount: active.length,
      users: active,
      serverTime: new Date().toISOString(),
    });
  }

  if (path === '/api/auth/users') {
    const sess = await requireSession(request, env);
    if (!sess || sess.role !== 'admin') {
      return jsonRes({ ok: false, error: 'Hanya Admin yang dapat mengelola akses pengguna.' }, 403);
    }
    if (request.method === 'GET') {
      const kvUsers = await kvGetJson(env, KV_KEYS.AUTH_USERS, []);
      const pending = await kvGetJson(env, KV_KEYS.AUTH_PENDING, []);
      const googleClientId = await getGoogleClientId(env);
      const builtins = getBuiltinUsers(env);
      const list = [
        ...builtins,
        ...kvUsers.map((u) => ({
          id: u.id,
          username: u.username,
          email: u.email || '',
          displayName: u.displayName || u.username,
          role: u.role === 'admin' ? 'admin' : 'member',
          hasPassword: Boolean(u.passwordHash),
          active: u.active !== false,
          builtin: false,
          createdAt: u.createdAt || '',
        })),
      ];
      const includeHash = url.searchParams.get('include_hash') === '1';
      return jsonRes(Object.assign({ ok: true, users: list, pending, googleClientId }, includeHash ? { kvUsers } : {}));
    }
    if (request.method === 'POST') {
      const body = await request.json();
      if (body.action === 'google_config') {
        const clientId = String(body.clientId || '').trim();
        await kvPutJson(env, KV_KEYS.AUTH_GOOGLE_CFG, { clientId, updatedAt: new Date().toISOString() });
        return jsonRes({ ok: true, googleClientId: clientId });
      }
      if (body.action === 'dismiss_pending') {
        const email = String(body.email || '').trim().toLowerCase();
        const pending = await kvGetJson(env, KV_KEYS.AUTH_PENDING, []);
        await kvPutJson(env, KV_KEYS.AUTH_PENDING, pending.filter((p) => String(p.email || '').toLowerCase() !== email));
        return jsonRes({ ok: true });
      }
      if (body.action === 'import_users') {
        const incoming = Array.isArray(body.users) ? body.users : [];
        const kvUsers = await kvGetJson(env, KV_KEYS.AUTH_USERS, []);
        const adminU = String(env.ADMIN_USER || DEFAULT_ADMIN_USER).toLowerCase();
        const revU = String(env.REVIEWER_USER || REVIEWER_USER).toLowerCase();
        const replaceAll = body.replace === true;
        const base = replaceAll ? [] : kvUsers.slice();
        let importedCount = 0;

        for (const item of incoming) {
          if (!item) continue;
          const uname = String(item.username || '').trim();
          const email = String(item.email || '').trim().toLowerCase();
          if (!uname && !email) continue;
          if (uname.toLowerCase() === adminU || uname.toLowerCase() === revU) continue;
          const dName = String(item.displayName || uname || (email ? email.split('@')[0] : '')).trim();
          const role = String(item.role || '').toLowerCase() === 'admin' ? 'admin' : 'member';
          const active = item.active !== false;
          const rawHash = String(item.passwordHash || item.password_hash || '').trim();
          const rawPw = String(item.password || '');
          const idx = base.findIndex((u) =>
            (item.id && u.id === item.id) ||
            (email && u.email && String(u.email).toLowerCase() === email) ||
            (uname && u.username && String(u.username).toLowerCase() === uname.toLowerCase())
          );
          const prev = idx >= 0 ? base[idx] : null;
          let pwHash = prev ? (prev.passwordHash || '') : '';
          if (rawPw) pwHash = await hashUserPassword(rawPw);
          else if (/^[a-f0-9]{64}$/i.test(rawHash)) pwHash = rawHash.toLowerCase();
          else if (rawHash) pwHash = await hashUserPassword(rawHash);

          const rec = {
            id: String(item.id || (prev && prev.id) || ('usr_' + crypto.randomUUID().slice(0, 8))),
            username: uname || email,
            email,
            displayName: dName,
            role,
            passwordHash: pwHash,
            active,
            createdAt: String(item.createdAt || (prev && prev.createdAt) || new Date().toISOString()),
            updatedAt: String(item.updatedAt || new Date().toISOString()),
          };
          if (idx >= 0) base[idx] = rec; else base.push(rec);
          importedCount++;
        }
        await kvPutJson(env, KV_KEYS.AUTH_USERS, base);
        return jsonRes({ ok: true, imported: importedCount, kvUsers: base });
      }

      const username = String(body.username || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const displayName = String(body.displayName || username || (email ? email.split('@')[0] : '')).trim();
      const role = body.role === 'admin' ? 'admin' : 'member';
      const active = body.active !== false;
      const rawPw = String(body.password || '');
      if (!username && !email) {
        return jsonRes({ ok: false, error: 'Isi minimal Username atau Email Google.' }, 400);
      }
      if (username && (username.toLowerCase() === String(env.ADMIN_USER || DEFAULT_ADMIN_USER).toLowerCase() || username.toLowerCase() === String(env.REVIEWER_USER || REVIEWER_USER).toLowerCase())) {
        return jsonRes({ ok: false, error: 'Username bawaan sistem tidak dapat ditimpa.' }, 400);
      }

      const kvUsers = await kvGetJson(env, KV_KEYS.AUTH_USERS, []);
      let idx = -1;
      if (body.id) {
        idx = kvUsers.findIndex((u) => u && u.id === body.id);
        if (idx >= 0) {
          const dup = kvUsers.find((u, i) =>
            i !== idx && u && (
              (email && u.email && String(u.email).toLowerCase() === email) ||
              (username && u.username && String(u.username).toLowerCase() === username.toLowerCase())
            )
          );
          if (dup) {
            return jsonRes({ ok: false, error: 'Username atau Email sudah dipakai akun lain.' }, 400);
          }
        }
      }
      if (idx < 0) {
        idx = kvUsers.findIndex((u) =>
          (email && u.email && String(u.email).toLowerCase() === email) ||
          (username && u.username && String(u.username).toLowerCase() === username.toLowerCase())
        );
      }
      const prev = idx >= 0 ? kvUsers[idx] : null;
      const passwordHash = rawPw ? await hashUserPassword(rawPw) : (prev ? prev.passwordHash : '');
      const rec = {
        id: (prev && prev.id) || ('usr_' + crypto.randomUUID().slice(0, 8)),
        username: username || email,
        email,
        displayName,
        role,
        passwordHash,
        active,
        createdAt: (prev && prev.createdAt) || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      if (idx >= 0) kvUsers[idx] = rec; else kvUsers.push(rec);
      await kvPutJson(env, KV_KEYS.AUTH_USERS, kvUsers);

      if (email) {
        const pending = await kvGetJson(env, KV_KEYS.AUTH_PENDING, []);
        const nextPending = pending.filter((p) => String(p.email || '').toLowerCase() !== email);
        if (nextPending.length !== pending.length) {
          await kvPutJson(env, KV_KEYS.AUTH_PENDING, nextPending);
        }
      }
      return jsonRes({ ok: true, user: { id: rec.id, username: rec.username, email: rec.email, displayName: rec.displayName, role: rec.role, active: rec.active }, kvUsers });
    }
    if (request.method === 'DELETE') {
      const uid = url.searchParams.get('id') || '';
      const uname = String(url.searchParams.get('username') || '').trim().toLowerCase();
      if (
        (!uid && !uname) ||
        String(uid).startsWith('builtin_') ||
        uname === String(env.ADMIN_USER || DEFAULT_ADMIN_USER).toLowerCase() ||
        uname === String(env.REVIEWER_USER || REVIEWER_USER).toLowerCase()
      ) {
        return jsonRes({ ok: false, error: 'Akun bawaan tidak bisa dihapus.' }, 400);
      }
      const kvUsers = await kvGetJson(env, KV_KEYS.AUTH_USERS, []);
      const nextUsers = kvUsers.filter((u) => (uid ? u.id !== uid : true) && (uname ? String(u.username || '').toLowerCase() !== uname : true));
      await kvPutJson(env, KV_KEYS.AUTH_USERS, nextUsers);
      return jsonRes({ ok: true, removed: uid || uname, kvUsers: nextUsers });
    }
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

  if(path==='/api/changelog'){
    if(!session.uid) return jsonRes({ok:false,error:'Silakan masuk kembali.'},401);
    if(!env.ZYMUNO_KV) return jsonRes({ok:false,error:'Status baca belum tersedia.'},503);
    const key='changelog:read:'+session.uid;
    const previous=await kvGetJson(env,key,null);
    if(request.method==='GET') return jsonRes({ok:true,read:previous});
    if(request.method!=='POST') return jsonRes({ok:false},405);
    const body=await request.json().catch(()=>null);
    const version=body?.version;
    if(typeof version!=='string'||!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version))
      return jsonRes({ok:false,error:'Versi tidak valid.'},400);
    // A stale tab must not move the read marker backwards.
    const rank=v=>v.split('.').reduce((a,n)=>a*100000+Number(n),0);
    if(previous && rank(previous)>=rank(version)) return jsonRes({ok:true,read:previous});
    await kvPutJson(env,key,version);
    return jsonRes({ok:true,read:version});
  }

  if(path==='/api/forecast') return forecastApi(request,url,env,session);
  if(path==='/api/shopee/coverage'&&request.method==='GET'){
    if(session.role==='reviewer')return jsonRes({ok:false,error:'Akses terbatas.'},403);
    const fn=url.searchParams.get('fn');
    if(!['orders','ads','returns','reviews','livestream','video'].includes(fn))return jsonRes({ok:false,error:'Sumber tidak valid.'},400);
    return jsonRes(await archiveCoverage(env,fn));
  }
  if(path==='/api/shopee/reviews'&&request.method==='GET'){
    if(session.role==='reviewer')return jsonRes({ok:false,error:'Akses terbatas.'},403);
    if(url.searchParams.get('alerts')==='1'){
      const shops=await kvGetJson(env,KV_KEYS.SHOPS,[]);
      const counts=await Promise.all(shops.filter(s=>s.env==='live').map(async s=>{
        const summary=await kvGetJson(env,reviewKey(s.shop_id)+':summary',null);
        return summary?.alerts||0;
      }));
      return jsonRes({ok:true,count:counts.reduce((n,x)=>n+x,0)});
    }
    return jsonRes({ok:true,shops:await readRatings(env,url.searchParams.get('shop_id')||'all')});
  }
  if (path === '/api/shopee/auto-sync') {
    if (session.role !== 'admin') return jsonRes({ok:false,error:'Khusus admin.'},403);
    if (!env.SHOPEE_CLOCK) return jsonRes({ok:false,error:'Koordinator belum terpasang.'},503);
    const clock=syncClock(env);
    if (request.method==='GET') {
      const cfg=await getShopeeConfig(env);
      const shops=await kvGetJson(env,KV_KEYS.SHOPS,[]);
      return jsonRes({ok:true,...await clock.status(),live:cfg.envMode==='live' && !!cfg.partnerKey,
        shops:shops.filter(s=>s.env==='live').length, sheets:Boolean(env.SHOPEE_SHEET_URL)});
    }
    if (request.method==='POST') {
      const input=await request.json().catch(()=>null);
      if (!input || typeof input!=='object') return jsonRes({ok:false,error:'Pengaturan tidak valid.'},400);
      return jsonRes({ok:true,...await clock.configure(input)});
    }
  }

  if (path === '/api/shopee/config') {
    const cfg = await getShopeeConfig(env);
    if (request.method === 'GET') {
      return jsonRes({
        ok: true,
        envMode: cfg.envMode,
        partnerId: session.role === 'admin' ? cfg.partnerId : '',
        hasPartnerKey: Boolean(cfg.partnerKey),
        partnerKeyMasked: session.role === 'admin' ? maskSecret(cfg.partnerKey) : '',
        callbackUrl: session.role === 'admin' ? `${url.origin}/api/shopee/callback` : '',
        redirectDomain: session.role === 'admin' ? url.origin : '',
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
      if (session.role !== 'admin') {
        return jsonRes({ ok: false, error: 'Hanya Admin yang dapat memutuskan koneksi toko.' }, 403);
      }
      const sid = url.searchParams.get('shop_id');
      const next = shops.filter((s) => String(s.shop_id) !== String(sid));
      await kvPutJson(env, KV_KEYS.SHOPS, next);
      return jsonRes({ ok: true, removed: sid });
    }
    if (request.method === 'POST') {
      if (session.role !== 'admin') {
        return jsonRes({ ok: false, error: 'Hanya Admin yang dapat memperbarui token atau User ID toko.' }, 403);
      }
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

  if ((path === '/api/shopee/data' || path === '/api/shopee/archive') && request.method === 'GET') {
    const archiveOnly = path === '/api/shopee/archive';
    const fn = url.searchParams.get('fn') || 'returns';
    const shopFilter = url.searchParams.get('shop_id') || 'all';
    const monthParam = url.searchParams.get('month') || '';
    const days = Math.min(90, Math.max(1, Number(url.searchParams.get('days') || 30)));
    const wantDemo = url.searchParams.get('demo') === '1' || session.role === 'reviewer';

    if (archiveOnly && !['orders','ads','returns','livestream','video'].includes(fn)) {
      return jsonRes({ ok:false, error:'Jenis arsip tidak dikenal.' }, 400);
    }
    if (wantDemo) {
      return jsonRes(buildShopeeDemoPayload(fn, shopFilter, monthParam || 'all', days));
    }

    const shops = await kvGetJson(env, KV_KEYS.SHOPS, []);
    const selected =
      shopFilter === 'all'
        ? shops
        : shops.filter((s) => String(s.shop_id) === String(shopFilter));

    if (!selected.length) {
      const importedArchive = await readArchivePayload(env, fn, [], monthParam, shopFilter, archiveOnly);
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

    let archive = await readArchivePayload(env, fn, selected, monthParam, shopFilter, archiveOnly);
    const warnings = [];
    let syncedNow = false;

    // Only the separate SKU browser retains its initial sync. Reports never contact Shopee on GET.
    if (!archive.items.length && session.role === 'admin' && !archiveOnly && fn === 'sku') {
      const cfg = await getShopeeConfig(env);
      const syncRes = await syncShopeeFn(env, cfg, fn, selected, shops, days, {});
      if (syncRes.warnings.length) warnings.push(...syncRes.warnings);
      archive = await readArchivePayload(env, fn, selected, monthParam, shopFilter);
      syncedNow = true;
    } else if (!archive.items.length && session.role === 'member') {
      warnings.push('Arsip data belum disinkronkan oleh Admin.');
    }

    if (fn === 'orders' && !archive.items.length) {
      warnings.push('Arsip pesanan belum disinkronkan. Klik "Sync Shopee" untuk menarik pesanan penjual vs Gudang Shopee (FBS) secara bertahap.');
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
    if (env.SHOPEE_CLOCK && ['orders','returns','ads'].includes(fn) && !await syncClock(env).manual()) {
      return jsonRes({ok:false,error:'Auto sync sedang berjalan. Ulangi setelah pekerjaan selesai.'},409);
    }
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

    if (fn === 'orders') {
      const targetShop = selected[0];
      const chunkRes = await syncShopeeOrdersChunk(env, cfg, targetShop, shops, body);
      return jsonRes(chunkRes);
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
      touchedCampaigns: syncRes.touchedCampaigns,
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
    if (!['returns', 'ads', 'livestream', 'video', 'sku', 'orders'].includes(fn)) {
      return jsonRes({ ok: false, error: 'Fungsi import tidak valid.' }, 400);
    }
    if (!records.length) {
      return jsonRes({ ok: false, error: 'Tidak ada baris data untuk disimpan.' }, 400);
    }
    if (env.SHOPEE_CLOCK && ['orders','returns','ads'].includes(fn) && !await syncClock(env).manual()) {
      return jsonRes({ok:false,error:'Auto sync sedang berjalan. Ulangi setelah pekerjaan selesai.'},409);
    }
    const touchedMonths = await upsertArchiveBatch(env, fn, records, campaigns);
    return jsonRes({
      ok: true,
      fn,
      imported: records.length,
      months: touchedMonths,
    });
  }

  /* ---------- Marketing Activity Timeline Routes ---------- */
  if (path === '/api/marketing/activities') {
    if (request.method === 'GET') {
      if (session.role === 'reviewer') {
        const demo = buildDemoMarketingActivities();
        return jsonRes({ ok: true, isDemo: true, items: demo, logs: buildDemoActivityLogs(), updatedAt: '2026-12-20T09:00:00Z' });
      }
      const [store, logStore] = await Promise.all([readMarketingActivityStore(env), readMarketingActivityLogs(env)]);
      return jsonRes({ ok: true, isDemo: false, items: store.items, logs: logStore.logs, updatedAt: store.updatedAt || '' });
    }
    if (session.role !== 'admin') {
      return jsonRes({ ok: false, error: 'Hanya Admin yang dapat menambah, mengubah, atau menghapus aktivitas marketing.' }, 403);
    }
    if (request.method === 'POST') {
      let body = {};
      try { body = await request.json(); } catch { return jsonRes({ ok: false, error: 'Payload aktivitas tidak valid.' }, 400); }
      const store = await readMarketingActivityStore(env);
      if (body.action === 'sync_sheet') {
        const logs = await appendMarketingActivityLog(env, session, 'SYNC_SHEET', {
          id: '-',
          activityType: 'Sinkronisasi Manual ke Sheet',
          startDate: new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10),
          endDate: new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10),
          division: 'Semua Divisi',
          store: 'Semua Toko',
        }, 'Sinkron ulang ' + store.items.length + ' aktivitas ke Google Sheet');
        const sheetSync = await mirrorMarketingActivitiesToSheet(env, store.items, logs);
        return jsonRes({ ok: true, items: store.items, logs, updatedAt: store.updatedAt, sheetSync });
      }
      const existing = body.id ? store.items.find((x) => String(x.id) === String(body.id)) : null;
      const item = normalizeMarketingActivity(body, session, existing);
      if (item.error) return jsonRes({ ok: false, error: item.error }, 400);
      const nextItems = store.items.filter((x) => String(x.id) !== String(item.id));
      nextItems.push(item);
      nextItems.sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')) || String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
      const nextStore = { items: nextItems.slice(0, 1000), updatedAt: new Date().toISOString() };
      await kvPutJson(env, KV_KEYS.MARKETING_ACTIVITIES, nextStore);
      const actionType = existing ? 'UPDATE' : 'CREATE';
      const detail = existing
        ? `Diubah (${existing.activityType} -> ${item.activityType}; ${item.beforeState || '-'} -> ${item.afterState || '-'})`
        : `Ditambahkan (${item.beforeState || '-'} -> ${item.afterState || '-'})`;
      const logs = await appendMarketingActivityLog(env, session, actionType, item, detail);
      const sheetSync = await mirrorMarketingActivitiesToSheet(env, nextStore.items, logs);
      return jsonRes({ ok: true, item, items: nextStore.items, logs, updatedAt: nextStore.updatedAt, sheetSync });
    }
    if (request.method === 'DELETE') {
      const id = String(url.searchParams.get('id') || '').trim();
      if (!id) return jsonRes({ ok: false, error: 'ID aktivitas wajib diisi.' }, 400);
      const store = await readMarketingActivityStore(env);
      const target = store.items.find((x) => String(x.id) === id);
      if (!target) {
        return jsonRes({ ok: false, error: 'Aktivitas tidak ditemukan.' }, 404);
      }
      const nextItems = store.items.filter((x) => String(x.id) !== id);
      const nextStore = { items: nextItems, updatedAt: new Date().toISOString() };
      await kvPutJson(env, KV_KEYS.MARKETING_ACTIVITIES, nextStore);
      const logs = await appendMarketingActivityLog(env, session, 'DELETE', target, `Dihapus (${target.activityType} ${target.startDate})`);
      const sheetSync = await mirrorMarketingActivitiesToSheet(env, nextStore.items, logs);
      return jsonRes({ ok: true, removed: id, items: nextStore.items, logs, updatedAt: nextStore.updatedAt, sheetSync });
    }
  }

  return jsonRes({ ok: false, error: `Endpoint tidak ditemukan: ${path}` }, 404);
}

function normalizeShopLabel(s) {
  return String(s || '')
    .replace(/[\u200e\u200f\u200b-\u200d\ufeff]/g, '')
    .replace(/official store/gi, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

async function readMarketingActivityStore(env) {
  const raw = await kvGetJson(env, KV_KEYS.MARKETING_ACTIVITIES, null);
  let items = raw && Array.isArray(raw.items) ? raw.items : [];
  let updatedAt = String((raw && raw.updatedAt) || '');
  if ((!raw || (!items.length && !updatedAt)) && env.SHOPEE_SHEET_URL) {
    try {
      const url = new URL(env.SHOPEE_SHEET_URL);
      if (url.protocol === 'https:' && url.hostname === 'script.google.com') {
        const resp = await fetch(url.href, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          signal: AbortSignal.timeout(12000),
          body: JSON.stringify({ action: 'getMarketingActivities', apiKey: env.SHOPEE_SHEET_KEY || '', payload: {} }),
        });
        const body = resp.ok ? await resp.json().catch(() => null) : null;
        if (body && body.ok && Array.isArray(body.items) && body.items.length) {
          items = body.items;
          updatedAt = new Date().toISOString();
          await kvPutJson(env, KV_KEYS.MARKETING_ACTIVITIES, { items, updatedAt });
        }
      }
    } catch {}
  }
  items.sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')) || String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
  return { items, updatedAt };
}

function normalizeMarketingActivity(raw, session, existing) {
  const clean = (v, max = 300) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  const startDate = clean(raw.startDate, 10);
  const endDate = clean(raw.endDate || startDate, 10);
  const validIso = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
  if (!validIso(startDate)) return { error: 'Tanggal mulai harus valid (YYYY-MM-DD).' };
  if (!validIso(endDate) || endDate < startDate) return { error: 'Tanggal selesai harus sama atau setelah tanggal mulai.' };
  const activityType = clean(raw.activityType, 120);
  if (!activityType) return { error: 'Jenis aktivitas wajib dipilih atau diisi.' };
  const division = clean(raw.division || 'Semua Divisi', 60);
  const marketplace = clean(raw.marketplace || 'Semua', 60);
  const store = clean(raw.store || 'Semua Toko', 100);
  const variant = clean(raw.variant || 'Semua Varian', 80);
  const beforeState = clean(raw.beforeState, 240);
  const afterState = clean(raw.afterState, 240);
  const goal = clean(raw.goal, 240);
  const notes = clean(raw.notes, 600);
  const nowIso = new Date().toISOString();
  const id = existing && existing.id
    ? String(existing.id)
    : (clean(raw.id, 60) || ('ACT-' + startDate.replace(/-/g, '') + '-' + crypto.randomUUID().slice(0, 6).toUpperCase()));
  const createdBy = (existing && existing.createdBy)
    ? String(existing.createdBy)
    : clean((session && (session.displayName || session.username || session.email)) || 'Admin', 80);
  return {
    id,
    startDate,
    endDate,
    division,
    marketplace,
    store,
    variant,
    activityType,
    beforeState,
    afterState,
    goal,
    notes,
    createdBy,
    timestamp: nowIso,
  };
}

async function readMarketingActivityLogs(env) {
  const raw = await kvGetJson(env, KV_KEYS.MARKETING_ACTIVITY_LOGS, { logs: [] });
  const logs = Array.isArray(raw && raw.logs) ? raw.logs : [];
  return { logs };
}

async function appendMarketingActivityLog(env, session, action, item, detail) {
  const store = await readMarketingActivityLogs(env);
  const nowIso = new Date().toISOString();
  const entry = {
    id: 'LOG-' + nowIso.slice(0, 10).replace(/-/g, '') + '-' + crypto.randomUUID().slice(0, 6).toUpperCase(),
    timestamp: nowIso,
    action: String(action || 'CREATE').toUpperCase(),
    activityId: String((item && item.id) || ''),
    activityType: String((item && item.activityType) || ''),
    startDate: String((item && item.startDate) || ''),
    endDate: String((item && (item.endDate || item.startDate)) || ''),
    division: String((item && item.division) || 'Semua Divisi'),
    store: String((item && item.store) || 'Semua Toko'),
    actor: String((session && (session.displayName || session.username || session.email)) || 'Admin').slice(0, 80),
    detail: String(detail || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 320),
  };
  const next = [entry, ...store.logs].slice(0, 1500);
  await kvPutJson(env, KV_KEYS.MARKETING_ACTIVITY_LOGS, { logs: next });
  return next;
}

async function mirrorMarketingActivitiesToSheet(env, items, logs = null) {
  if (!env.SHOPEE_SHEET_URL) return { ok: false, skipped: true };
  try {
    const url = new URL(env.SHOPEE_SHEET_URL);
    if (url.protocol !== 'https:' || url.hostname !== 'script.google.com' || !/^\/macros\/s\/[^/]+\/exec$/.test(url.pathname)) {
      return { ok: false, error: 'URL Apps Script tidak valid.' };
    }
    const resp = await fetch(url.href, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        action: 'syncMarketingActivities',
        apiKey: env.SHOPEE_SHEET_KEY || '',
        payload: {
          activities: Array.isArray(items) ? items : [],
          logs: Array.isArray(logs) ? logs : undefined,
        },
      }),
    });
    if (!resp.ok) return { ok: false, error: 'HTTP ' + resp.status };
    const body = await resp.json().catch(() => null);
    if (!body || !body.ok) return { ok: false, error: (body && body.error) || 'Gagal menulis sheet Aktivitas.' };
    return {
      ok: true,
      synced: Number(body.synced || 0),
      logsSynced: Number(body.logsSynced || 0),
      sheetName: body.sheetName || 'Aktivitas Marketing',
      logSheetName: body.logSheetName || 'Activity Log',
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

function buildDemoActivityLogs() {
  return [
    {
      id: 'LOG-DEMO-01',
      timestamp: '2026-12-14T08:15:00Z',
      action: 'CREATE',
      activityId: 'ACT-DEMO-01',
      activityType: 'Nonaktifkan Promo XTRA',
      startDate: '2026-12-14',
      endDate: '2026-12-20',
      division: 'Marketplace',
      store: 'Zymuno.id',
      actor: 'Tim Zymuno',
      detail: 'Simulasi log input aktivitas untuk Reviewer Sandbox.',
    },
  ];
}

function buildDemoMarketingActivities() {
  return [
    {
      id: 'ACT-DEMO-01',
      startDate: '2026-12-14',
      endDate: '2026-12-20',
      division: 'Marketplace',
      marketplace: 'Shopee',
      store: 'Zymuno.id',
      variant: 'Semua Varian',
      activityType: 'Nonaktifkan Promo XTRA',
      beforeState: 'Promo XTRA aktif (potongan voucher toko + cashback ekstra)',
      afterState: 'Promo XTRA dinonaktifkan untuk evaluasi margin & biaya platform',
      goal: 'Mengukur dampak net margin vs volume trafik/closing marketplace',
      notes: 'Simulasi data Sandbox demo untuk uji timeline aktivitas.',
      createdBy: 'Tim Zymuno',
      timestamp: '2026-12-14T08:15:00Z',
    },
    {
      id: 'ACT-DEMO-02',
      startDate: '2026-12-12',
      endDate: '2026-12-12',
      division: 'Semua Divisi',
      marketplace: 'Semua',
      store: 'Semua Toko',
      variant: 'Semua Varian',
      activityType: 'Campaign tanggal kembar',
      beforeState: 'Budget normal harian Meta & Marketplace',
      afterState: 'Campaign 12.12 aktif dengan voucher jam puncak',
      goal: 'Mendorong volume closing pada puncak trafik 12.12',
      notes: 'Simulasi data Sandbox demo.',
      createdBy: 'Tim Zymuno',
      timestamp: '2026-12-12T01:00:00Z',
    },
  ];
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

function skuBucketKey(shopId) {
  return `shopee:sku:${shopId}`;
}

function recordUniqueId(fn, rec) {
  if (rec.id) return String(rec.id);
  const sid = String(rec.shop_id || '');
  if (fn === 'returns') return `${sid}|${rec.return_sn || rec.order_sn || rec.date || ''}`;
  if (fn === 'ads' || fn === 'orders') return `${sid}|${rec.date || ''}`;
  if (fn === 'sku') return `${sid}|${rec.item_id || ''}|${rec.model_id || '0'}`;
  return `${sid}|${rec.session_id || rec.video_id || rec.date || ''}|${rec.title || ''}`;
}

async function saveSkuCatalog(env, records) {
  const index = await kvGetJson(env, KV_KEYS.SKU_INDEX, { shopIds: [], lastSync: '' });
  const grouped = new Map();
  records.forEach((r) => {
    const sid = String(r.shop_id || 'manual');
    if (!grouped.has(sid)) grouped.set(sid, []);
    grouped.get(sid).push({ ...r, id: recordUniqueId('sku', r), shop_id: sid });
  });
  const shopSet = new Set(index.shopIds || []);
  for (const [sid, rows] of grouped.entries()) {
    const key = skuBucketKey(sid);
    const existing = await kvGetJson(env, key, []);
    const byId = new Map(existing.map((x) => [recordUniqueId('sku', x), x]));
    rows.forEach((x) => byId.set(recordUniqueId('sku', x), x));
    const merged = Array.from(byId.values()).sort((a, b) =>
      String(a.product_name || '').localeCompare(String(b.product_name || '')) ||
      String(a.variant_name || '').localeCompare(String(b.variant_name || ''))
    );
    await kvPutJson(env, key, merged);
    shopSet.add(sid);
  }
  index.shopIds = Array.from(shopSet);
  index.lastSync = new Date().toISOString();
  await kvPutJson(env, KV_KEYS.SKU_INDEX, index);
  return [];
}

// Archive coverage is distinct from scheduler success. Only count dates with evidence.
function archiveDates(fn,rows){
  const days=new Set();
  for(const r of rows){
    if(fn==='returns'&&isExcludedReturnRow(r))continue;
    if(fn==='reviews'&&!r.stars?.some(n=>n>0))continue;
    const day=String(r.date||'').slice(0,10);
    if(/^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day)days.add(day);
  }
  return [...days];
}

async function archiveCoverage(env,fn,now=Date.now()){
  const end=wibDateFromSec(now/1000),start=wibDateFromSec(now/1000-364*86400);
  const shops=(await kvGetJson(env,KV_KEYS.SHOPS,[])).filter(s=>s.env==='live');
  const index=await getArchiveIndex(env);
  const names=new Map(shops.map(s=>[String(s.shop_id),s.shop_name||String(s.shop_id)]));
  if(['video','livestream'].includes(fn)){
    for(const id of index.shopIdsByFn?.[fn]||[])if(!names.has(String(id)))names.set(String(id),'Unggahan '+id);
  }
  const months=(index.monthsByFn?.[fn]||[]).filter(m=>m>=start.slice(0,7)&&m<=end.slice(0,7));
  const items=[];
  for(const [id,name] of names){
    const dates=new Set();
    const add=ds=>ds.forEach(d=>{if(d>=start&&d<=end)dates.add(d);});
    if(fn==='reviews'){
      const summary=await kvGetJson(env,reviewKey(id)+':summary',null);
      add(archiveDates(fn,summary?.rows||[]));
    }else{
      for(const ym of months){
        const key=archiveBucketKey(fn,id,ym);
        // Legacy buckets predate the lightweight date index.
        add(index.coverage?.[key]??archiveDates(fn,await kvGetJson(env,key,[])));
      }
    }
    const sorted=[...dates].sort();
    items.push({id,name,count:dates.size,first:sorted[0]||null,last:sorted.at(-1)||null});
  }
  return {ok:true,fn,start,end,items};
}

async function getArchiveIndex(env) {
  return kvGetJson(env, KV_KEYS.ARCHIVE_INDEX, {
    monthsByFn: {},
    shopIdsByFn: {},
    lastSyncByFn: {},
  });
}

function isExcludedReturnRow(r) {
  if (!r) return true;
  if (r.record_type === 'PENGIRIMAN_GAGAL') {
    const tr = String(r.text_reason || '').trim();
    if (/^(unpaid order|unpaid|seller did not ship|other|)$/i.test(tr)) return true;
  }
  if (r.record_type !== 'PENGIRIMAN_GAGAL' && String(r.status || '').toUpperCase() === 'CANCELLED') {
    return true;
  }
  return false;
}

async function upsertArchiveBatch(env, fn, records, campaignSummaries = []) {
  if (fn === 'sku') {
    return saveSkuCatalog(env, records);
  }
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
    const filteredExisting = fn === 'returns' ? existing.filter((r) => !isExcludedReturnRow(r)) : existing;
    const byId = new Map(filteredExisting.map((r) => [recordUniqueId(fn, r), r]));
    rows.forEach((r) => byId.set(r.id, r));
    const merged = Array.from(byId.values()).sort((a, b) =>
      String(b.date || '').localeCompare(String(a.date || ''))
    );
    await kvPutJson(env, key, merged);
    (index.coverage ||= {})[key]=archiveDates(fn,merged);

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
      rows.forEach((x) => {
        const key = x.shop_id+'|'+x.campaign_id;
        const old=byCid.get(key);
        byCid.set(key,old?.days && !x.days ? {...x,days:old.days} : x);
      });
      const merged = Array.from(byCid.values()).sort((a, b) => Number(b.expense || 0) - Number(a.expense || 0));
      await kvPutJson(env, cKey, merged.slice(0, 60));
    }
  }

  index.lastSyncByFn[fn] = new Date().toISOString();
  await kvPutJson(env, KV_KEYS.ARCHIVE_INDEX, index);
  return Array.from(touchedMonths).sort((a, b) => b.localeCompare(a));
}

async function readArchivePayload(env, fn, selectedShops, requestedMonth, shopFilter = 'all', archiveOnly = false) {
  const index = await getArchiveIndex(env);
  if (fn === 'sku') {
    const skuIndex = await kvGetJson(env, KV_KEYS.SKU_INDEX, { shopIds: [], lastSync: '' });
    const shopIds = new Set(
      shopFilter && shopFilter !== 'all'
        ? [String(shopFilter)]
        : [...selectedShops.map((s) => String(s.shop_id)), ...(skuIndex.shopIds || []).map(String)]
    );
    const items = [];
    for (const sid of shopIds) {
      const bucket = await kvGetJson(env, skuBucketKey(sid), []);
      bucket.forEach((r) => items.push(r));
    }
    // Cross-reference return & refund counts per item_id from up to 2 recent return months
    const retMonths = Array.isArray((index.monthsByFn || {}).returns) ? index.monthsByFn.returns.slice(0, 2) : [];
    const retStats = new Map();
    if (items.length && retMonths.length) {
      for (const sid of shopIds) {
        for (const ym of retMonths) {
          const rBucket = await kvGetJson(env, archiveBucketKey('returns', sid, ym), []);
          rBucket.forEach((rt) => {
            if (isExcludedReturnRow(rt)) return;
            const iid = String(rt.item_id || '');
            if (!iid) return;
            const stU = String(rt.status || '').toUpperCase();
            const isRef =
              rt.category === 'refund' ||
              (!rt.category && (/^(ACCEPTED|REFUND_PAID|COMPLETED)$/.test(stU) || (stU === 'CLOSED' && Number(rt.refund_amount || 0) > 0)));
            const prev = retStats.get(iid) || { returnCount: 0, refundCount: 0 };
            if (isRef) prev.refundCount += 1;
            else prev.returnCount += 1;
            retStats.set(iid, prev);
          });
        }
      }
      items.forEach((it) => {
        const st = retStats.get(String(it.item_id || ''));
        it.return_count = st ? st.returnCount : 0;
        it.refund_count = st ? st.refundCount : 0;
      });
    }
    return {
      months: [],
      month: 'all',
      lastSync: skuIndex.lastSync || '',
      items,
      campaigns: [],
    };
  }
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
      if (fn === 'returns') {
        bucket.forEach((r) => {
          if (isExcludedReturnRow(r)) return;
          const stU = String(r.status || 'UNKNOWN').toUpperCase();
          const refA = Number(r.refund_amount || 0);
          const isRef = /^(ACCEPTED|REFUND_PAID|COMPLETED)$/.test(stU) || (stU === 'CLOSED' && refA > 0);
          items.push({
            ...r,
            category: r.category || (isRef ? 'refund' : 'return'),
            record_type: r.record_type || (r.reason === 'PENGIRIMAN_GAGAL' ? 'PENGIRIMAN_GAGAL' : 'RETURN_REFUND'),
            order_amount: Number(r.order_amount || r.amount_before_discount || r.refund_amount || 0),
            product_url: r.product_url || (r.item_id && r.shop_id ? `https://shopee.co.id/product/${r.shop_id}/${r.item_id}/` : ''),
          });
        });
      } else {
        bucket.forEach((r) => items.push(r));
      }
      if (fn === 'ads') {
        const camps = await kvGetJson(env, archiveCampaignKey(sid, ym), []);
        camps.forEach((c) => {
          const ck = [c.shop_id, c.campaign_id, archiveOnly ? ym : ""].join("|");
          const prev = campMap.get(ck);
          if (!prev || effectiveMonth === 'all') {
            if (!prev) {
              const { days, ...summary } = c;
              campMap.set(ck, { ...summary, month: ym });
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

function wibDateFromSec(sec) {
  return new Date((Number(sec || 0) + 7 * 3600) * 1000).toISOString().slice(0, 10);
}

function normalizeDdMmYyyyToIso(rawDt) {
  const s = String(rawDt || '').trim();
  if (/^\d{2}-\d{2}-\d{4}$/.test(s)) return s.split('-').reverse().join('-');
  return s;
}

async function syncShopeeOrdersChunk(env, cfg, rawShop, allShops, body = {}) {
  const nowSec = Math.floor(Date.now() / 1000);
  const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || ''))
    ? String(body.date)
    : wibDateFromSec(nowSec);
  const dayStartSec = Math.floor(Date.parse(dateStr + 'T00:00:00+07:00') / 1000);
  const dayEndSec = Math.min(nowSec, dayStartSec + 86399, cfg.meter?.cutoff || nowSec);
  const warnings = [];
  if (!Number.isFinite(dayStartSec) || dayStartSec > nowSec || dayEndSec < dayStartSec) {
    return {
      ok: true,
      fn: 'orders',
      chunked: true,
      shop_id: String(rawShop.shop_id),
      shop_name: rawShop.shop_name || ('Shop #' + rawShop.shop_id),
      date: dateStr,
      month: dateStr.slice(0, 7),
      nextCursor: '',
      hasMore: false,
      stats: {
        total_orders: 0, total_qty: 0, total_omzet: 0,
        seller_orders: 0, seller_qty: 0, seller_omzet: 0,
        fbs_orders: 0, fbs_qty: 0, fbs_omzet: 0,
        cancelled_orders: 0, unpaid_orders: 0,
        sku_rows: [],
      },
      warnings,
    };
  }

  const subreqBudget = { used: 0, limit: 43 };
  const canCall = () => subreqBudget.used < subreqBudget.limit;
  const countedShopCall = async (shop, path, method, params = {}, bodyObj = null) => {
    subreqBudget.used++;
    return shopeeShopCall(cfg, shop, path, method, params, bodyObj);
  };

  const needRefresh = !rawShop.expire_at || rawShop.expire_at - nowSec <= 300;
  if (needRefresh) subreqBudget.used++;
  const shop = await ensureValidShopToken(env, cfg, rawShop, allShops);

  let cursor = String(body.cursor || '');
  let hasMore = false;
  let listPages = 0;
  let unpaidOrders = 0;
  let cancelledOrders = 0;
  const validSns = [];
  const seenSns = new Set(cfg.meter?.seen || []);
  const listed = new Map();

  // Keep enough subrequest budget reserved so every valid order_sn fetched in this slice gets get_order_detail
  while (listPages < 10 && validSns.length < 650 && subreqBudget.used < 18) {
    listPages++;
    const params = {
      time_range_field: 'create_time',
      time_from: dayStartSec,
      time_to: dayEndSec,
      page_size: 100,
      response_optional_fields: 'order_status',
    };
    if (cursor) params.cursor = cursor;
    const oRes = await countedShopCall(shop, '/api/v2/order/get_order_list', 'GET', params);
    const resp = oRes.response || {};
    const list = Array.isArray(resp.order_list) ? resp.order_list : [];
    for (const o of list) {
      const osn = String((o && o.order_sn) || '');
      if (!osn || seenSns.has(osn)) continue;
      seenSns.add(osn);
      const st = String((o && o.order_status) || '').toUpperCase();
      if (st === 'UNPAID') {
        unpaidOrders++;
      } else if (st === 'CANCELLED' || st === 'IN_CANCEL') {
        cancelledOrders++;
      } else {
        validSns.push(osn);
        listed.set(osn,st);
      }
    }
    if (cfg.meter && (!Array.isArray(resp.order_list) || (resp.more && (!resp.next_cursor || resp.next_cursor===cursor || !list.length)))) throw Error('order-list');
    const nextCur = String(resp.next_cursor || '');
    hasMore = Boolean(resp.more && nextCur);
    cursor = nextCur;
    if (!hasMore || !list.length) {
      hasMore = false;
      cursor = '';
      break;
    }
  }

  let sellerOrders = 0, sellerQty = 0, sellerOmzet = 0;
  let fbsOrders = 0, fbsQty = 0, fbsOmzet = 0;
  const skuMap = new Map();

  // Reuse minimal item facts only when the latest list still has the same status.
  const cache=cfg.meter?.cache;
  const missing=cache?validSns.filter(sn=>!listed.get(sn)||cache.get(sn)?.order_status!==listed.get(sn)):validSns;
  const hits=cache?validSns.filter(sn=>listed.get(sn)&&cache.get(sn)?.order_status===listed.get(sn)).map(sn=>cache.get(sn)):[];
  if (cfg.meter) cfg.meter.seen=Array.from(seenSns);
  const batches=[];
  if (hits.length) batches.push(null);
  for (let i=0;i<missing.length;i+=50) batches.push(missing.slice(i,i+50));
  for (const chunk of batches) {
    if (!canCall()) {
      warnings.push(`${shop.shop_name} (${dateStr}): Sebagian detail pesanan terpotong kuota subrequest.`);
      break;
    }
    const dRes = !chunk ? {response:{order_list:hits}} : await countedShopCall(shop, '/api/v2/order/get_order_detail', 'GET', {
      order_sn_list: chunk.join(','),
      response_optional_fields: 'fulfillment_flag,item_list,total_amount,package_list',
    });
    const orders = (dRes.response && dRes.response.order_list) || [];
    if (cfg.meter && chunk && (orders.length!==chunk.length || !chunk.every(sn=>orders.some(x=>x.order_sn===sn)))) throw Error('partial-order');
    for (const ord of orders) {
      const st = String(ord.order_status || '').toUpperCase();
      if (st === 'UNPAID') {
        unpaidOrders++;
        continue;
      }
      if (st === 'CANCELLED' || st === 'IN_CANCEL') {
        cancelledOrders++;
        continue;
      }
      const ff = String(ord.fulfillment_flag || '').toLowerCase();
      const pkgs = Array.isArray(ord.package_list) ? ord.package_list : [];
      const pkgsFbs = pkgs.some((p) => p && /fulfilled_by_shopee|sbs|fbs/i.test(String(p.fulfillment_type || p.fulfillment_flag || '')));
      const isFbs = ff === 'fulfilled_by_shopee' || (!ff && pkgsFbs);

      const itemList = Array.isArray(ord.item_list) ? ord.item_list : [];
      if (cfg.meter && !itemList.length) throw Error('partial-order');
      if (cache && chunk) {
        const compactItems=itemList.map(({item_id,model_sku,item_sku,item_name,model_quantity_purchased,
          model_discounted_price,model_original_price})=>({item_id,model_sku,item_sku,item_name,model_quantity_purchased,
          model_discounted_price,model_original_price}));
        cache.set(ord.order_sn,{order_status:st,total_amount:ord.total_amount,
          fulfillment_flag:isFbs?'fulfilled_by_shopee':'seller',item_list:compactItems});
        cfg.meter.changed=true;
      }
      const ordQty = itemList.reduce((s, it) => s + Number(it.model_quantity_purchased || 1), 0) || 1;
      const itemLines = itemList.map((it) => {
        const q = Number(it.model_quantity_purchased || 1);
        const rawAmt = Number(it.model_discounted_price || it.model_original_price || 0) * q;
        return {
          item_id: String(it.item_id || ''),
          sku: String(it.model_sku || it.item_sku || it.item_id || ''),
          product_name: String(it.item_name || '').trim() || '-',
          qty: q,
          rawAmt,
        };
      });
      const itemSum = itemLines.reduce((s, x) => s + x.rawAmt, 0);
      const ordAmt = Number(ord.total_amount || 0) || itemSum;

      if (isFbs) {
        fbsOrders++;
        fbsQty += ordQty;
        fbsOmzet += ordAmt;
      } else {
        sellerOrders++;
        sellerQty += ordQty;
        sellerOmzet += ordAmt;
      }

      const ordSkuSeen = new Set();
      for (const ln of itemLines) {
        const skKey = `${ln.item_id}|${ln.sku || ln.product_name}`;
        let prev = skuMap.get(skKey);
        if (!prev) {
          prev = {
            item_id: ln.item_id,
            sku: ln.sku,
            product_name: ln.product_name,
            seller_orders: 0, seller_qty: 0, seller_omzet: 0,
            fbs_orders: 0, fbs_qty: 0, fbs_omzet: 0,
          };
          skuMap.set(skKey, prev);
        }
        const lineAmt = itemSum > 0 ? Math.round((ln.rawAmt / itemSum) * ordAmt) : Math.round(ordAmt / Math.max(1, itemLines.length));
        const isFirstForOrd = !ordSkuSeen.has(skKey);
        ordSkuSeen.add(skKey);
        if (isFbs) {
          if (isFirstForOrd) prev.fbs_orders += 1;
          prev.fbs_qty += ln.qty;
          prev.fbs_omzet += lineAmt;
        } else {
          if (isFirstForOrd) prev.seller_orders += 1;
          prev.seller_qty += ln.qty;
          prev.seller_omzet += lineAmt;
        }
      }
    }
  }

  return {
    ok: true,
    fn: 'orders',
    chunked: true,
    shop_id: String(shop.shop_id),
    shop_name: shop.shop_name || ('Shop #' + shop.shop_id),
    date: dateStr,
    month: dateStr.slice(0, 7),
    nextCursor: hasMore ? cursor : '',
    hasMore,
    stats: {
      total_orders: sellerOrders + fbsOrders,
      total_qty: sellerQty + fbsQty,
      total_omzet: sellerOmzet + fbsOmzet,
      seller_orders: sellerOrders,
      seller_qty: sellerQty,
      seller_omzet: sellerOmzet,
      fbs_orders: fbsOrders,
      fbs_qty: fbsQty,
      fbs_omzet: fbsOmzet,
      cancelled_orders: cancelledOrders,
      unpaid_orders: unpaidOrders,
      sku_rows: Array.from(skuMap.values()),
    },
    warnings,
  };
}

async function syncShopeeFn(env, cfg, fn, selected, allShops, days, body = {}) {
  const nowSec = Math.floor(Date.now() / 1000);
  const fromSec = cfg.meter?.since || nowSec - days * 86400;
  const nowIso = new Date().toISOString();
  const records = [];
  const campaignSummaries = [];
  const warnings = [];
  const subreqBudget = { used: 0, limit: 43 };
  const canCall = () => subreqBudget.used < subreqBudget.limit;
  const countedShopCall = async (shop, path, method, params = {}, bodyObj = null) => {
    subreqBudget.used++;
    return shopeeShopCall(cfg, shop, path, method, params, bodyObj);
  };

  for (const rawShop of selected) {
    let shop = rawShop;
    try {
      const needRefresh = !rawShop.expire_at || rawShop.expire_at - nowSec <= 300;
      if (needRefresh) subreqBudget.used++;
      shop = await ensureValidShopToken(env, cfg, rawShop, allShops);
      if (fn === 'returns') {
        const seenRtn = new Map();
        const resume = cfg.meter?.delivery;
        const returnOrderSns = new Set(resume?.exclude || []);
        const chunkSec = 14 * 86400;
        let winEnd = resume ? fromSec : nowSec;
        while (winEnd > fromSec && canCall()) {
          const winStart = Math.max(fromSec, winEnd - chunkSec);
          let pageNo = 0;
          while (pageNo < 8 && canCall()) {
            const res = await countedShopCall(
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
              const firstItem = itemsArr[0] || {};
              const qty = itemsArr.length
                ? itemsArr.reduce((sum, it) => sum + Number(it.amount || 0), 0)
                : Number(rt.item_count || 1);
              const productName = itemsArr
                .map((it) => String(it.name || '').trim())
                .filter(Boolean)
                .slice(0, 3)
                .join(' + ') || '-';
              const itemId = firstItem.item_id ? String(firstItem.item_id) : '';
              const itemSku = String(firstItem.item_sku || '');
              const modelSku = String(firstItem.model_sku || '');
              const modelName = String(firstItem.model_name || '');
              const productUrl = itemId ? `https://shopee.co.id/product/${shop.shop_id}/${itemId}/` : '';
              const itemsSum = itemsArr.reduce((s, it) => s + Number(it.item_price || 0) * Number(it.amount || 1), 0);
              const refundAmt = Number(rt.refund_amount || 0);
              const orderAmt = refundAmt || itemsSum || Number(rt.amount_before_discount || 0);
              const stUpper = String(rt.status || 'UNKNOWN').toUpperCase();
              if (stUpper === 'CANCELLED') return;
              const isRefund =
                /^(ACCEPTED|REFUND_PAID|COMPLETED)$/.test(stUpper) ||
                (stUpper === 'CLOSED' && refundAmt > 0);
              const category = isRefund ? 'refund' : 'return';
              const dt = wibDateFromSec(rt.create_time || rt.update_time || nowSec);
              const orderSn = String(rt.order_sn || '');
              if (orderSn) returnOrderSns.add(orderSn);
              const key = `${shop.shop_id}|${rt.return_sn || (orderSn + '_' + rt.create_time)}`;
              seenRtn.set(key, {
                id: key,
                category,
                record_type: 'RETURN_REFUND',
                return_sn: String(rt.return_sn || ''),
                order_sn: orderSn,
                shop_id: String(shop.shop_id),
                shop_name: shop.shop_name,
                create_time: Number(rt.create_time || 0),
                update_time: Number(rt.update_time || 0),
                date: dt,
                month: dt.slice(0, 7),
                status: stUpper,
                reason: String(rt.reason || 'UNKNOWN'),
                text_reason: String(rt.text_reason || rt.reason || '-'),
                dispute_reason: Array.isArray(rt.dispute_reason)
                  ? rt.dispute_reason.join(', ')
                  : String(rt.dispute_reason || ''),
                return_solution: String(rt.return_solution ?? ''),
                item_id: itemId,
                item_sku: itemSku,
                model_sku: modelSku,
                model_name: modelName,
                product_name: productName,
                product_url: productUrl,
                qty,
                refund_amount: refundAmt,
                order_amount: orderAmt,
                amount_before_discount: Number(rt.amount_before_discount || 0),
                synced_at: nowIso,
              });
            });
            if (cfg.meter && res.response?.more && (pageNo>=7 || !list.length)) throw Error('partial');
            if (!res.response || !res.response.more || (!cfg.meter && list.length < 100)) break;
            pageNo++;
          }
          winEnd = winStart;
        }

        // 1) Prioritas pertama: lengkapi detail return_list yang masih 0 nominal / belum punya item_id
        const returnRowsByOsn = new Map();
        const returnDetailSns = [];
        const detailSeen = new Set();
        seenRtn.forEach((row) => {
          if (!row.order_sn) return;
          if (!returnRowsByOsn.has(row.order_sn)) returnRowsByOsn.set(row.order_sn, []);
          returnRowsByOsn.get(row.order_sn).push(row);
          if ((!row.order_amount || !row.item_id || !row.product_name || row.product_name === '-') && !detailSeen.has(row.order_sn)) {
            detailSeen.add(row.order_sn);
            returnDetailSns.push(row.order_sn);
          }
        });

        // 2) Prioritas kedua: tarik pesanan berstatus TO_RETURN (Pengiriman Gagal aktif kembali ke seller)
        const orderScanEnd = resume?.end || nowSec;
        const orderScanStart = resume?.start || Math.max(fromSec, nowSec - Math.min(days, 30) * 86400);
        const failedOrderSns = [];
        const scanOrderStatus = async (statusCode, maxPages) => {
          let wEnd = orderScanEnd;
          while (wEnd > orderScanStart && canCall()) {
            const wStart = Math.max(orderScanStart, wEnd - chunkSec);
            let cursor = resume?.cursor || '';
            let pageLoop = 0;
            while (pageLoop < maxPages && canCall()) {
              const oRes = await countedShopCall(shop, '/api/v2/order/get_order_list', 'GET', {
                time_range_field: 'update_time',
                time_from: wStart,
                time_to: wEnd,
                page_size: 100,
                ...(cursor ? {cursor} : {}),
                ...(statusCode ? {order_status: statusCode} : {response_optional_fields: "order_status"}),
              });
              const resp = oRes.response || {};
              const oList = Array.isArray(resp.order_list) ? resp.order_list : [];
              oList.forEach((o) => {
                if (!statusCode && !["TO_RETURN","CANCELLED"].includes(o.order_status)) return;
                const osn = String(o.order_sn || '');
                if (osn && !returnOrderSns.has(osn) && !detailSeen.has(osn)) {
                  detailSeen.add(osn);
                  failedOrderSns.push(osn);
                }
              });
              if (cfg.meter && resp.more) {
                if (!resp.next_cursor || resp.next_cursor===cursor || !oList.length) throw Error('partial');
                if (pageLoop>=maxPages-1) {
                  const batches=(resume?.batches || 0)+1;
                  if (batches>=12) throw Error('partial');
                  cfg.meter.nextDelivery={day:cfg.meter.day,delivery:{
                    start:wStart,end:wEnd,cursor:String(resp.next_cursor),exclude:[...returnOrderSns],batches
                  }};
                  return;
                }
              }
              if (!resp.more || !resp.next_cursor || (!cfg.meter && oList.length < 100)) break;
              cursor = String(resp.next_cursor);
              pageLoop++;
            }
            wEnd = wStart;
          }
        };

        if (cfg.meter) {
          // One update window covers both statuses, including those rejected as API filters.
          try {
            await scanOrderStatus(null, 15);
          } catch {
            cfg.meter.deliveryIncomplete = true;
          }
        } else {
          try {
            await scanOrderStatus('TO_RETURN', 6);
          } catch (toRetErr) {
            warnings.push(`${shop.shop_name} (scan TO_RETURN): ${toRetErr instanceof Error ? toRetErr.message : String(toRetErr)}`);
          }
          try {
            await scanOrderStatus('CANCELLED', 4);
          } catch (ordErr) {
            warnings.push(`${shop.shop_name} (scan Pengiriman Gagal): ${ordErr instanceof Error ? ordErr.message : String(ordErr)}`);
          }
        }
        const failedSet = new Set(failedOrderSns);
        const detailOrderSns = [...returnDetailSns, ...failedOrderSns];
        let skippedDetail = false;
        for (let i = 0; i < detailOrderSns.length; i += 50) {
          if (!canCall()) { skippedDetail = true; break; }
          try {
            const chunk = detailOrderSns.slice(i, i + 50);
            const dRes = await countedShopCall(shop, '/api/v2/order/get_order_detail', 'GET', {
              order_sn_list: chunk.join(','),
              response_optional_fields: 'item_list,total_amount,cancel_by,cancel_reason,buyer_cancel_reason,pay_time,package_list',
            });
            const orders = (dRes.response && dRes.response.order_list) || [];
            orders.forEach((ord) => {
              const osn = String(ord.order_sn || '');
              if (!osn) return;
              const itemList = Array.isArray(ord.item_list) ? ord.item_list : [];
              const firstIt = itemList[0] || {};
              const qty = itemList.reduce((s, it) => s + Number(it.model_quantity_purchased || 1), 0) || 1;
              const itemSum = itemList.reduce((s, it) => s + Number(it.model_discounted_price || it.model_original_price || 0) * Number(it.model_quantity_purchased || 1), 0);
              const ordAmt = Number(ord.total_amount || 0) || itemSum;
              const itemId = firstIt.item_id ? String(firstIt.item_id) : '';
              const productName = itemList.map((it) => String(it.item_name || '').trim()).filter(Boolean).slice(0, 3).join(' + ') || '-';
              const pUrl = itemId ? `https://shopee.co.id/product/${shop.shop_id}/${itemId}/` : '';

              // 1) Enrich return_list rows that had 0 amount or missing item_id
              if (returnRowsByOsn.has(osn)) {
                returnRowsByOsn.get(osn).forEach((row) => {
                  if (!row.order_amount && ordAmt > 0) row.order_amount = ordAmt;
                  if (!row.item_id && itemId) row.item_id = itemId;
                  if (!row.item_sku && firstIt.item_sku) row.item_sku = String(firstIt.item_sku);
                  if (!row.model_sku && firstIt.model_sku) row.model_sku = String(firstIt.model_sku);
                  if (!row.model_name && firstIt.model_name) row.model_name = String(firstIt.model_name);
                  if ((!row.product_name || row.product_name === '-') && productName !== '-') row.product_name = productName;
                  if (!row.product_url && pUrl) row.product_url = pUrl;
                  if (!row.qty && qty) row.qty = qty;
                });
              }

              // 2) Record TO_RETURN or shipped-then-failed-delivery CANCELLED orders
              if (!failedSet.has(osn) || returnOrderSns.has(osn)) return;
              const st = String(ord.order_status || 'CANCELLED').toUpperCase();
              const cReason = String(ord.cancel_reason || ord.buyer_cancel_reason || '');
              const cBy = String(ord.cancel_by || '').toLowerCase();
              const pkgs = Array.isArray(ord.package_list) ? ord.package_list : [];
              const hasFailLogistics = pkgs.some((p) => p && /DELIVERY_FAILED|LOGISTICS_LOST|TO_RETURN|RETURN|FAILED_DELIVERY/i.test(String(p.logistics_status || '')));
              const isExplicitUnshipped = /unpaid|did not ship|seller_cancel|buyer|out of stock|inactive|duplicate|^other$/i.test(cReason);
              const isDeliveryFailReason = /failed delivery|fail|undeliver|unsuccess|lost in transit|damag|reject|refus|gagal|kirim|hilang|tolak|returned/i.test(cReason);
              if (st !== 'TO_RETURN' && (isExplicitUnshipped || (!isDeliveryFailReason && !hasFailLogistics))) {
                return; // Abaikan unpaid, batal sebelum kirim, atau alasan non-gagal kirim
              }
              const dt = wibDateFromSec(ord.update_time || ord.create_time || nowSec);
              const key = `${shop.shop_id}|FAIL_${osn}`;
              seenRtn.set(key, {
                id: key,
                category: 'return',
                record_type: 'PENGIRIMAN_GAGAL',
                return_sn: 'FAIL-' + osn.slice(-8),
                order_sn: osn,
                shop_id: String(shop.shop_id),
                shop_name: shop.shop_name,
                create_time: Number(ord.create_time || 0),
                update_time: Number(ord.update_time || 0),
                date: dt,
                month: dt.slice(0, 7),
                status: st,
                reason: 'PENGIRIMAN_GAGAL',
                text_reason: cReason || (st === 'TO_RETURN' ? 'Pengiriman gagal / sedang proses retur (TO_RETURN)' : 'Pengiriman gagal / barang dikembalikan atau hilang ekspedisi'),
                dispute_reason: cBy ? ('Cancel by: ' + cBy) : '',
                return_solution: 'FAILED_DELIVERY',
                item_id: itemId,
                item_sku: String(firstIt.item_sku || ''),
                model_sku: String(firstIt.model_sku || ''),
                model_name: String(firstIt.model_name || ''),
                product_name: productName,
                product_url: pUrl,
                qty,
                refund_amount: 0,
                order_amount: ordAmt,
                amount_before_discount: ordAmt,
                synced_at: nowIso,
              });
            });
          } catch (detErr) {
            warnings.push(`${shop.shop_name} (detail pesanan): ${detErr instanceof Error ? detErr.message : String(detErr)}`);
          }
        }

        if (skippedDetail || !canCall()) {
          warnings.push(`${shop.shop_name}: Sebagian halaman pesanan batal dilewati agar sesuai kuota subrequest Cloudflare (pilih rentang 15 hari untuk detail penuh).`);
        }
        seenRtn.forEach((v) => records.push(v));
      } else if (fn === 'sku') {
        const itemIds = [];
        for (const stCode of ['NORMAL', 'UNLIST']) {
          let offset = 0;
          let loops = 0;
          while (loops < 3 && canCall()) {
            const listRes = await countedShopCall(shop, '/api/v2/product/get_item_list', 'GET', {
              offset,
              page_size: 100,
              item_status: stCode,
            });
            const resp = listRes.response || {};
            const arr = Array.isArray(resp.item) ? resp.item : [];
            arr.forEach((it) => {
              if (it && it.item_id) itemIds.push(it.item_id);
            });
            if (!resp.has_next_page || arr.length < 100) break;
            offset = Number(resp.next_offset || offset + 100);
            loops++;
          }
        }
        const uniqueItemIds = Array.from(new Set(itemIds));
        const baseItems = [];
        for (let i = 0; i < uniqueItemIds.length && canCall(); i += 50) {
          const chunk = uniqueItemIds.slice(i, i + 50);
          const baseRes = await countedShopCall(shop, '/api/v2/product/get_item_base_info', 'GET', {
            item_id_list: chunk.join(','),
            need_tax_info: false,
            need_complaint_policy: false,
          });
          const list = (baseRes.response && baseRes.response.item_list) || [];
          list.forEach((it) => baseItems.push(it));
        }

        for (const it of baseItems) {
          const iid = String(it.item_id || '');
          const productUrl = iid ? `https://shopee.co.id/product/${shop.shop_id}/${iid}/` : '';
          const imageUrl = (it.image && Array.isArray(it.image.image_url_list) && it.image.image_url_list[0]) || '';
          const basePriceInfo = (Array.isArray(it.price_info) && it.price_info[0]) || {};
          const basePrice = Number(basePriceInfo.current_price || basePriceInfo.original_price || 0);
          const stockSummary = it.stock_info_v2 && it.stock_info_v2.summary_info ? Number(it.stock_info_v2.summary_info.total_available_stock || 0) : 0;

          let addedVariants = false;
          if (it.has_model && canCall()) {
            try {
              const modRes = await countedShopCall(shop, '/api/v2/product/get_model_list', 'GET', { item_id: iid });
              const mResp = modRes.response || {};
              const tierVars = Array.isArray(mResp.tier_variation) ? mResp.tier_variation : [];
              const models = Array.isArray(mResp.model) ? mResp.model : [];
              models.forEach((m) => {
                const tierNames = Array.isArray(m.tier_index)
                  ? m.tier_index.map((optIdx, tIdx) => {
                      const opts = (tierVars[tIdx] && tierVars[tIdx].option_list) || [];
                      return (opts[optIdx] && opts[optIdx].option) || '';
                    }).filter(Boolean)
                  : [];
                const mPriceInfo = (Array.isArray(m.price_info) && m.price_info[0]) || {};
                const mPrice = Number(mPriceInfo.current_price || mPriceInfo.original_price || basePrice);
                const mStock = m.stock_info_v2 && m.stock_info_v2.summary_info
                  ? Number(m.stock_info_v2.summary_info.total_available_stock || 0)
                  : 0;
                const mid = String(m.model_id || '0');
                records.push({
                  id: `${shop.shop_id}|${iid}|${mid}`,
                  shop_id: String(shop.shop_id),
                  shop_name: shop.shop_name,
                  kanal: 'Shopee',
                  item_id: iid,
                  model_id: mid,
                  sku_code: String(m.model_sku || it.item_sku || ('ITEM-' + iid)),
                  item_sku: String(it.item_sku || ''),
                  product_name: String(it.item_name || ''),
                  variant_name: String(m.model_name || tierNames.join(' / ') || '-'),
                  price: mPrice,
                  stock: mStock,
                  status: String(it.item_status || 'NORMAL'),
                  has_model: true,
                  product_url: productUrl,
                  image_url: imageUrl,
                  synced_at: nowIso,
                });
                addedVariants = true;
              });
            } catch {
              // Fallback to item-level SKU below
            }
          }
          if (!addedVariants) {
            records.push({
              id: `${shop.shop_id}|${iid}|0`,
              shop_id: String(shop.shop_id),
              shop_name: shop.shop_name,
              kanal: 'Shopee',
              item_id: iid,
              model_id: '0',
              sku_code: String(it.item_sku || ('ITEM-' + iid)),
              item_sku: String(it.item_sku || ''),
              product_name: String(it.item_name || ''),
              variant_name: it.has_model ? '(Multi-varian)' : '-',
              price: basePrice,
              stock: stockSummary,
              status: String(it.item_status || 'NORMAL'),
              has_model: Boolean(it.has_model),
              product_url: productUrl,
              image_url: imageUrl,
              synced_at: nowIso,
            });
          }
        }
        if (!canCall()) {
          warnings.push(`${shop.shop_name}: Sebagian detail varian SKU dilewati agar sesuai batas subrequest (pilih 1 toko jika katalog sangat besar).`);
        }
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

        if (cfg.meter) {
          const target = cfg.meter.day.split('-').reverse().join('-');
          windows.splice(0,windows.length,{startDate:target,endDate:target});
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
          const maxCampaignPages = cfg.meter ? 10 : 3;
          for (let pageIdx = 0; pageIdx < maxCampaignPages; pageIdx++) {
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
            if (cfg.meter && listRes.response?.has_next_page && pageIdx===maxCampaignPages-1) throw Error('partial');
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
          const campaignWindows = cfg.meter ? campaignDates(cfg.meter) : windows;
          const targetIds = activeIds.length ? activeIds : Array.from(campMeta.keys());
          for (let i = 0; i < targetIds.length; i += 100) {
            const idChunk = targetIds.slice(i, i + 100).join(',');
            for (const w of campaignWindows) {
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

                  if (exp > 0 || bgmv > 0 || clk > 0 || ord > 0) {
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
                    if (cfg.meter) {
                      prev.days ||= {};
                      prev.days[isoDt]=[exp,bgmv,dgmv,imp,clk,ord];
                    }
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
  if (!cfg.meter && records.length) {
    touchedMonths = await upsertArchiveBatch(env, fn, records, campaignSummaries);
  }
  return {
    syncedCount: records.length,
    touchedMonths,
    touchedItems: records,
    touchedCampaigns: campaignSummaries,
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
        const statuses = ['ACCEPTED', 'SELLER_DISPUTE', 'REQUESTED', 'TO_RETURN', 'PROCESSING'];
        const reasons = [
          { code: 'PENGIRIMAN_GAGAL', text: 'Pengiriman gagal / paket kembali ke gudang' },
          { code: 'DAMAGED_PARCEL', text: 'Kemasan bocor / rusak saat ekspedisi' },
          { code: 'WRONG_ITEM', text: 'Salah kirim varian produk' },
          { code: 'CHANGE_MIND', text: 'Pembeli berubah pikiran / salah order' },
        ];
        const stCode = statuses[i % statuses.length];
        const isFailed = stCode === 'TO_RETURN';
        const rsn = isFailed ? reasons[0] : reasons[1 + ((i + mIdx) % (reasons.length - 1))];
        const isRefund = stCode === 'ACCEPTED';
        const demoItemId = i % 2 === 0 ? '49354603277' : '49354603299';
        const orderAmt = 185000 + (i % 3) * 90000;
        allItems.push({
          id: `${st.id}|${isFailed ? 'FAIL' : 'RTN'}${ym.replace('-', '')}${1040 + i}`,
          category: isRefund ? 'refund' : 'return',
          record_type: isFailed ? 'PENGIRIMAN_GAGAL' : 'RETURN_REFUND',
          return_sn: `${isFailed ? 'FAIL' : 'RTN'}${ym.replace('-', '')}${String(1040 + i)}`,
          order_sn: `${ym.replace('-', '').slice(2)}${dd}${String(8840 + i)}XY`,
          shop_id: st.id,
          shop_name: st.name,
          month: ym,
          date: dt,
          status: stCode,
          reason: rsn.code,
          text_reason: rsn.text,
          dispute_reason: stCode === 'SELLER_DISPUTE' ? 'Bukti packing video lengkap' : '',
          return_solution: isFailed ? 'FAILED_DELIVERY' : 'RETURN_REFUND',
          item_id: demoItemId,
          item_sku: i % 2 === 0 ? 'ZYM-ESS-200' : 'ZYM-FEM-200',
          model_sku: i % 2 === 0 ? 'ZYM-ESS-1BTL' : 'ZYM-FEM-1BTL',
          model_name: '1 Botol 200ml',
          product_name: i % 2 === 0 ? 'Zymuno Madu Herbal 200ml' : 'Zymuno For Femme 200ml',
          product_url: `https://shopee.co.id/product/${st.id}/${demoItemId}/`,
          qty: 1 + (i % 2),
          refund_amount: isRefund ? orderAmt : 0,
          order_amount: orderAmt,
          amount_before_discount: orderAmt,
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
      } else if (fn === 'orders') {
        const sOrd = 320 + (i % 5) * 45 + (i % 2) * 30;
        const fOrd = 210 + (i % 4) * 38;
        const sQty = Math.round(sOrd * 1.45);
        const fQty = Math.round(fOrd * 1.38);
        const sOmz = sOrd * 178000;
        const fOmz = fOrd * 174000;
        allItems.push({
          id: `${st.id}|${dt}`,
          shop_id: st.id,
          shop_name: st.name,
          month: ym,
          date: dt,
          total_orders: sOrd + fOrd,
          total_qty: sQty + fQty,
          total_omzet: sOmz + fOmz,
          seller_orders: sOrd,
          seller_qty: sQty,
          seller_omzet: sOmz,
          fbs_orders: fOrd,
          fbs_qty: fQty,
          fbs_omzet: fOmz,
          cancelled_orders: 18 + (i % 6),
          unpaid_orders: 24 + (i % 7),
          sku_json: [
            { item_id: '49354603277', sku: 'ZYM-ESS-1BTL', product_name: 'Zymuno Madu Herbal 200ml', seller_orders: Math.round(sOrd * 0.62), seller_qty: Math.round(sQty * 0.62), seller_omzet: Math.round(sOmz * 0.62), fbs_orders: Math.round(fOrd * 0.68), fbs_qty: Math.round(fQty * 0.68), fbs_omzet: Math.round(fOmz * 0.68) },
            { item_id: '49354603299', sku: 'ZYM-FEM-1BTL', product_name: 'Zymuno For Femme 200ml', seller_orders: Math.round(sOrd * 0.24), seller_qty: Math.round(sQty * 0.24), seller_omzet: Math.round(sOmz * 0.24), fbs_orders: Math.round(fOrd * 0.22), fbs_qty: Math.round(fQty * 0.22), fbs_omzet: Math.round(fOmz * 0.22) },
            { item_id: '49354603311', sku: 'ZYM-MEN-1BTL', product_name: 'Zymuno For Men 200ml', seller_orders: Math.round(sOrd * 0.14), seller_qty: Math.round(sQty * 0.14), seller_omzet: Math.round(sOmz * 0.14), fbs_orders: Math.round(fOrd * 0.10), fbs_qty: Math.round(fQty * 0.10), fbs_omzet: Math.round(fOmz * 0.10) },
          ],
          synced_at: '2026-12-17T10:30:00Z',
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

  if (fn === 'sku') {
    const skuDemo = [];
    shops.forEach((st, sIdx) => {
      [
        { iid: '49354603277', mid: '101', sku: 'ZYM-ESS-1BTL', prod: 'Zymuno Madu Herbal 200ml Original', var: '1 Botol 200ml', price: 145000, stock: 840 - sIdx * 120, ret: 14, ref: 6 },
        { iid: '49354603277', mid: '102', sku: 'ZYM-ESS-2BTL', prod: 'Zymuno Madu Herbal 200ml Original', var: 'Paket 2 Botol', price: 275000, stock: 410 - sIdx * 60, ret: 14, ref: 6 },
        { iid: '49354603299', mid: '201', sku: 'ZYM-FEM-1BTL', prod: 'Zymuno For Femme 200ml Herbal Kewanitaan', var: '1 Botol 200ml', price: 155000, stock: 520 - sIdx * 80, ret: 7, ref: 4 },
        { iid: '49354603311', mid: '301', sku: 'ZYM-MEN-1BTL', prod: 'Zymuno For Men 200ml Stamina Pria', var: '1 Botol 200ml', price: 160000, stock: 315 - sIdx * 40, ret: 3, ref: 2 },
      ].forEach((row) => {
        skuDemo.push({
          id: `${st.id}|${row.iid}|${row.mid}`,
          shop_id: st.id,
          shop_name: st.name,
          kanal: 'Shopee',
          item_id: row.iid,
          model_id: row.mid,
          sku_code: row.sku,
          item_sku: row.sku.slice(0, 7),
          product_name: row.prod,
          variant_name: row.var,
          price: row.price,
          stock: row.stock,
          status: 'NORMAL',
          has_model: true,
          return_count: row.ret,
          refund_count: row.ref,
          product_url: `https://shopee.co.id/product/${st.id}/${row.iid}/`,
          synced_at: '2026-12-17T10:30:00Z',
        });
      });
    });
    return {
      ok: true,
      fn: 'sku',
      connected: true,
      isDemo: true,
      months: [],
      month: 'all',
      lastSync: '2026-12-17T10:30:00Z',
      items: skuDemo,
      campaigns: [],
      warnings: ['Menampilkan katalog SKU Sandbox Demo untuk uji fitur Database SKU.'],
    };
  }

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

// Scheduled reporting. No SKU, live or video endpoints participate in this path.
function campaignDates(meter) {
  const end=Date.parse(meter.day);
  const start=meter.seed ? Date.parse(meter.day.slice(0,8)+'01') : end;
  const windows=[];
  for (let t=start;t<=end;t+=28*86400000) {
    windows.push({startDate:ddMmYyyyFromSec(t/1000),endDate:ddMmYyyyFromSec(Math.min(t+27*86400000,end)/1000)});
  }
  return windows;
}

function mergeCampaignDays(existing,updates,day,seed) {
  const previous=new Map(existing.map(c=>[String(c.campaign_id),c]));
  const next=new Map(updates.map(c=>[String(c.campaign_id),c]));
  const rows=[];
  for (const id of new Set([...previous.keys(),...next.keys()])) {
    const old=previous.get(id), incoming=next.get(id);
    if (!incoming && !old?.days) continue; // retained by archive upsert
    const days={...old?.days};
    if (!seed) delete days[day];
    Object.assign(days,incoming?.days || {});
    const row={...(incoming||old),days};
    ['expense','broad_gmv','direct_gmv','impression','clicks','orders'].forEach((k,i)=>{
      row[k]=Object.values(days).reduce((sum,values)=>sum+Number(values[i]||0),0);
    });
    rows.push(row);
  }
  return rows.sort((a,b)=>b.expense-a.expense).slice(0,60);
}

function combineOrderPages(prior,page) {
  const stats={...prior};
  const bySku=new Map();
  for (const row of [...(prior?.sku_rows||[]),...page.sku_rows]) {
    const key=JSON.stringify([row.item_id,row.sku||row.product_name]);
    const part=bySku.get(key);
    if (!part) bySku.set(key,{...row});
    else for (const field of ['seller_orders','seller_qty','seller_omzet','fbs_orders','fbs_qty','fbs_omzet'])
      part[field]+=row[field];
  }
  for (const [k,v] of Object.entries(page)) if (typeof v==='number') stats[k]=(stats[k]||0)+v;
  stats.sku_rows=Array.from(bySku.values());
  return stats;
}

async function readAutoOrders(env,cfg,shop,shops,job) {
  const pending=job.pending;
  cfg.meter.cutoff=pending?.cutoff || Math.floor(Date.now()/1000);
  const cacheKey='shopee:auto:items:'+job.id+':'+job.day;
  cfg.meter.seen=pending?.seen;
  if (!job.night) cfg.meter.cache=new Map(await kvGetJson(env,cacheKey,[]));
  const chunk=await syncShopeeOrdersChunk(env,cfg,shop,shops,{date:job.day,cursor:pending?.cursor});
  if (chunk.warnings.length) throw Error('partial');
  if (cfg.meter.changed) {
    const text=JSON.stringify([...cfg.meter.cache]);
    if (text.length<5000000) await env.ZYMUNO_KV.put(cacheKey,text,{expirationTtl:172800});
  }
  const stats=combineOrderPages(pending?.stats,chunk.stats);
  if (chunk.hasMore) return {pending:{stats,seen:cfg.meter.seen,day:job.day,cutoff:cfg.meter.cutoff,cursor:chunk.nextCursor}};
  const {sku_rows,...totals}=stats;
  return {touchedItems:[{id:job.id+'|'+job.day,shop_id:job.id,shop_name:job.name,month:job.day.slice(0,7),
    date:job.day,...totals,sku_json:sku_rows.sort((a,b)=>b.seller_orders+b.fbs_orders-a.seller_orders-a.fbs_orders),
    synced_at:new Date().toISOString()}]};
}

async function mirrorScheduled(env,fn,rows,campaigns) {
  const url=new URL(env.SHOPEE_SHEET_URL);
  if (url.protocol!=='https:' || url.hostname!=='script.google.com' || !/^\/macros\/s\/[^/]+\/exec$/.test(url.pathname))
    throw Error('sheet-url');
  const records=rows.map((r,i)=>i===0 && campaigns.length ?
    {...r,campaigns_json:campaigns.map(({days,...summary})=>summary)}:r);
  const response=await fetch(url.href,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
    signal:AbortSignal.timeout(45000),body:JSON.stringify({action:'saveShopeeArchive',
      apiKey:env.SHOPEE_SHEET_KEY||'',payload:{fn,records}})});
  if (!response.ok) throw Error('sheet-http');
  const body=await response.json();
  if (!body.ok || Number(body.inserted)+Number(body.updated)!==records.length) throw Error('sheet-write');
}

async function retryMirror(env,job) {
  const rows=[];
  for (const [ym,ids] of Object.entries(job.sheet.ids)) {
    const stored=await kvGetJson(env,archiveBucketKey(job.fn,job.id,ym),[]);
    const selected=stored.filter(row=>ids.includes(row.id));
    if (selected.length!==ids.length) throw Error('pending-kv');
    rows.push(...selected);
  }
  const campaigns=job.fn==='ads'?await kvGetJson(env,archiveCampaignKey(job.id,job.day.slice(0,7)),[]):[];
  await mirrorScheduled(env,job.fn,rows,campaigns);
  return {note:'Sheets diperbarui dari KV',pending:job.sheet.pending};
}

// Ratings stay separate from the official revenue archive. Only daily counts leave KV.
const reviewKey=id=>'shopee:ratings:v1:'+id;
function classifyReview(r){
  const t=String(r.comment||'').toLowerCase();
  const issue=[['Kemasan',/bocor|pecah|penyok|segel rusak|kemasan rusak/],
    ['Pengiriman',/terlambat|lama sampai|telat|belum sampai/],
    ['Pesanan',/tidak sesuai|salah kirim|kurang satu|barang kurang/],
    ['Layanan',/tidak dibalas|admin lambat|tidak ramah/]].find(([,re])=>re.test(t));
  return issue?.[0]||'';
}
async function reviewContext(env,id,months){
  const products=new Map(),returns=new Set();
  let hasReturns=false;
  for(const month of months){
    const archive=await kvGetJson(env,archiveBucketKey('orders',id,month),[]);
    for(const row of archive){
      if(!Array.isArray(row.sku_json))continue;
      for(const item of row.sku_json){
        if(!item.item_id)continue;
        const name=String(item.product_name||'').toLowerCase();
        const variant=['essential','for men','for femme'].filter(x=>name.includes(x));
        const label=variant.length===1?variant[0]:'lainnya';
        const key=String(item.item_id);
        products.set(key,products.has(key)&&products.get(key)!==label?'lainnya':label);
      }
    }
    const refunds=await kvGetJson(env,archiveBucketKey('returns',id,month),[]);
    for(const row of refunds)if(row.order_sn&&row.record_type==='RETURN_REFUND'){
      returns.add(String(row.order_sn));hasReturns=true;
    }
  }
  return {products,returns,hasReturns};
}
function ratingSummary(reviews,orders,start,end,context){
  const byDay={},byOrder=new Map();
  const day=d=>byDay[d]||={date:d,stars:[0,0,0,0,0],issues:{},unanswered:0,open:0,alerts:0,flagged:0};
  for(const r of reviews){
    if(r.date<start||r.date>end) continue;
    const row=day(r.date);
    row.stars[r.star-1]++;
    if(context){
      const label=context.products.get(r.item)||'lainnya';
      row.variants ||= {};
      (row.variants[label] ||= [0,0,0,0,0])[r.star-1]++;
      if(context.hasReturns){
        row.withReturn ||= 0;
        if(r.sn&&context.returns.has(r.sn))row.withReturn++;
      }
    }
    if(!r.replied)row.open++;
    if(!r.replied||r.star<=2)row.alerts++;
    if(!r.replied&&r.star<=3) row.unanswered++;
    if(r.issue){
      row.issues[r.issue]=(row.issues[r.issue]||0)+1;
      if(r.star>=4) row.flagged++;
    }
    if(!r.sn)continue;
    // One order can have several product ratings. Lowest star wins for risk triage.
    const prev=byOrder.get(r.sn);
    byOrder.set(r.sn,{star:Math.min(prev?.star||5,r.star),date:prev&&prev.date<r.date?prev.date:r.date});
  }
  for(const [d,snapshot] of Object.entries(orders)){
    if(d<start||d>end)continue;
    const row=day(d);
    Object.assign(row,{closing:0,completed:0,rated:0,ratedDone:0,bands:[0,0,0,0,0],checked:snapshot.at});
    for(const [sn,done] of snapshot.items){
      row.closing++;
      if(done)row.completed++;
      const review=byOrder.get(sn);
      if(!review||review.date<d)continue;
      row.bands[review.star-1]++;
      row.rated++;
      if(done)row.ratedDone++;
    }
  }
  return Object.values(byDay).sort((a,b)=>b.date.localeCompare(a.date));
}
async function readRatings(env,filter='all'){
  const shops=(await kvGetJson(env,KV_KEYS.SHOPS,[])).filter(s=>s.env==='live'&&(filter==='all'||String(s.shop_id)===filter));
  return Promise.all(shops.map(async s=>{
    const id=String(s.shop_id);
    const summary=await kvGetJson(env,reviewKey(id)+':summary',null);
    // Use the same daily totals as Data Pesanan. Rating cohorts refresh independently.
    const rows=summary?.rows||[];
    const daily=new Map();
    for(const month of new Set(rows.map(r=>r.date.slice(0,7)))){
      const archive=await kvGetJson(env,archiveBucketKey('orders',id,month),[]);
      for(const order of archive){
        const valid=n=>n!=null&&String(n).trim()!==''&&Number.isSafeInteger(+n)&&+n>=0;
        const count=valid(order.seller_orders)&&valid(order.fbs_orders)
          ? Number(order.seller_orders)+Number(order.fbs_orders)
          : valid(order.total_orders)?Number(order.total_orders):null;
        daily.set(order.date,count);
      }
    }
    return {shop_id:id,shop_name:s.shop_name||id,...summary,
      rows:rows.map(row=>({...row,apiClosing:daily.get(row.date)??null}))};
  }));
}
async function syncRatings(env,cfg,raw,shops,job){
  const shop=job.reviewOnly?raw:await ensureValidShopToken(env,cfg,raw,shops);
  const key=reviewKey(job.id),now=Math.floor(Date.now()/1000);
  const date=n=>wibDateFromSec(now-n*86400),start=date(89);
  const state=JSON.parse(await env.ZYMUNO_KV.get(key)||'{"reviews":[],"orders":{}}');
  const horizon=job.reviewDays===365?365:90;
  const floor=date(horizon-1);
  const months=new Set(Array.from({length:90},(_,i)=>date(i).slice(0,7)));
  const context=await reviewContext(env,job.id,months);
  // Keep only compact counters per comment beyond the 90-day order matching window.
  const older=state.older||={};
  for(const d of Object.keys(older))if(d<date(364))delete older[d];
  const map=new Map();
  function remember(r){
    if(r.date>=start)map.set(r.id,r);
    else if(r.date>=date(364))(older[r.date]||={})['c'+r.id]=r.star+(r.replied?10:0);
  }
  state.reviews.forEach(remember);
  let skipped=0;
  async function page(params){
    const {response:p}=await shopeeShopCall(cfg,shop,'/api/v2/product/get_comment','GET',{page_size:100,...params});
    const list=p?.item_comment_list??p?.comment_list;
    if(!Array.isArray(list))throw Error('review-format');
    let oldest='',added=0;
    for(const item of list){
      const star=Number(item.rating_star),t=Number(item.create_time);
      if(!item.comment_id||!Number.isInteger(star)||star<1||star>5||!(t>0&&t<=now+300)){skipped++;continue;}
      const d=wibDateFromSec(t);
      if(!oldest||d<oldest)oldest=d;
      if(d<floor)continue;
      const id=String(item.comment_id);
      if(!map.has(id)&&older[d]?.['c'+id]==null)added++;
      remember({id,item:String(item.item_id||params.item_id||''),date:d,sn:String(item.order_sn||''),star,issue:classifyReview(item),
        replied:!!(item.comment_reply?.reply||item.reply?.reply)});
    }
    const more=!!p.more&&(!oldest||oldest>=floor);
    const next=more&&p.next_cursor&&p.next_cursor!==params.cursor?String(p.next_cursor):'';
    return {next,oldest,added,count:list.length,stalled:more&&!next};
  }
  let limited=state.limited||false;
  // Resume the product cursor without redownloading the shop feed on each batch.
  if(!job.historyOnly||!state.last||state.last<now-10800||state.horizon!==horizon){
    let cursor='',oldest='';
    for(let i=0;i<10;i++){
      const p=await page({cursor});
      if(p.oldest&&(!oldest||p.oldest<oldest))oldest=p.oldest;
      limited=p.stalled||!!p.next||(i===9&&p.count===100&&oldest>=floor);
      if(!p.next)break;
      cursor=p.next;
    }
    const since=limited?(oldest||date(0)):floor;
    const overlap=state.since&&state.last>=Date.parse(since+'T00:00:00+07:00')/1000+86400;
    state.since=limited&&overlap&&state.since<since?state.since:since;
    state.last=now;
    state.limited=limited;
    state.horizon=horizon;
    state.skipped=skipped;
  }
  const coveredSince=state.since<floor?floor:state.since;
  let scan=state.scan;
  if(!scan||scan.days!==horizon||scan.run!==(job.reviewRun||0)){
    scan=state.scan={days:horizon,run:job.reviewRun||0,queue:[],done:[],blocked:[],pages:0};
  }
  if(limited){
    const known=new Set([...scan.queue.map(x=>x.id),...scan.done,...scan.blocked]);
    const ids=new Set([...map.values()].map(r=>r.item).concat([...context.products.keys()]));
    for(const id of ids)if(/^[1-9]\d*$/.test(id)&&!known.has(id))scan.queue.push({id});
  }
  for(let i=0;i<10&&scan.queue.length;i++){
    const task=scan.queue[0];
    try{
      const p=await page({item_id:task.id,cursor:task.cursor||''});
      scan.pages++;
      task.pages=(task.pages||0)+1;
      task.tries=0;
      if(p.next&&task.pages<500&&!p.stalled){
        task.cursor=p.next;
        continue;
      }
      const capped=p.stalled||!!p.next||task.pages===10&&p.count===100&&p.oldest>=floor;
      (capped?scan.blocked:scan.done).push(task.id);
      scan.queue.shift();
    }catch{
      task.tries=(task.tries||0)+1;
      if(task.tries>=3){scan.blocked.push(task.id);scan.queue.shift();}
      break;
    }
  }
  state.reviews=[...map.values()];
  const progress={days:horizon,pages:scan.pages,done:scan.done.length,blocked:scan.blocked.length,
    total:scan.done.length+scan.blocked.length+scan.queue.length,remaining:scan.queue.length};
  const orders=state.orders;
  for(const d of Object.keys(orders))if(d<start)delete orders[d];
  const ages=[0,7,14,21,30,...Array.from({length:89},(_,i)=>i+1)];
  const observed=new Set(state.reviews.map(r=>r.date));
  const dates=[...new Set(ages)].filter(n=>date(n)>=coveredSince||observed.has(date(n)));
  dates.sort((a,b)=>Number(!!orders[date(a)])-Number(!!orders[date(b)]));
  let incomplete=false;
  for(const n of dates){
    if(cfg.meter.requests>=24)break;
    if(job.historyOnly&&orders[date(n)])continue;
    const d=date(n),prior=orders[d];
    if(prior&&n>0&&prior.at>=now-(n<=14?23: n<=30?71: 335)*3600&&wibDateFromSec(prior.at)>d)continue;
    const from=Date.parse(d+'T00:00:00+07:00')/1000;
    const items=new Map();
    let next='';
    try{
      do{
        const {response:p}=await shopeeShopCall(cfg,shop,'/api/v2/order/get_order_list','GET',{
          time_range_field:'create_time',time_from:from,time_to:Math.min(now,from+86399),
          page_size:100,cursor:next,response_optional_fields:'order_status'});
        if(!Array.isArray(p?.order_list)||p.more&&(!p.next_cursor||next===p.next_cursor))throw Error('partial');
        for(const o of p.order_list){
          if(!o.order_sn||!o.order_status)throw Error('partial');
          if(!['UNPAID','CANCELLED','IN_CANCEL'].includes(o.order_status))
            items.set(String(o.order_sn),Number(o.order_status==='COMPLETED'));
        }
        next=p.more?p.next_cursor:'';
        if(next&&cfg.meter.requests>=32)throw Error('partial');
      }while(next);
      orders[d]={at:now,items:[...items]};
    }catch{incomplete=true;break;}
  }
  const rows=ratingSummary(state.reviews,orders,start,date(0),context);
  for(const [d,entries] of Object.entries(older)){
    if(d<floor)continue;
    const old=Object.values(entries).map(v=>({date:d,star:v%10,replied:v>=10}));
    if(old.length)rows.push(ratingSummary(old,{},d,d)[0]);
  }
  rows.sort((a,b)=>b.date.localeCompare(a.date));
  const alertRows=rows.filter(r=>r.date>=start);
  const alerts=alertRows.reduce((n,r)=>n+r.alerts,0);
  const result={rows,alerts,progress,at:state.last,scannedAt:now,limited:limited&&coveredSince>floor,since:coveredSince,
    skipped:Math.max(skipped,state.skipped||0),incomplete,unlinked:state.reviews.filter(r=>!r.sn).length};
  const records=rows.map(r=>({id:job.id+'|'+r.date,shop_id:job.id,shop_name:job.name,date:r.date,
    closing:r.closing,completed:r.completed,rated:r.rated,rated_completed:r.ratedDone,
    unanswered:r.unanswered,issues:JSON.stringify(r.issues),coverage:coveredSince,limited:limited||skipped||incomplete||result.unlinked?'partial':'',
    ...Object.fromEntries(r.stars.flatMap((v,i)=>[['b'+(i+1),v],['order_b'+(i+1),r.bands?.[i]]]))}));
  const dirty=records.filter(r=>state.sent?.[r.date]!==JSON.stringify(r));
  const changed=dirty.slice(0,40);

  result.sheet=!changed.length;
  if(changed.length&&env.SHOPEE_SHEET_URL){
    try{
      await mirrorScheduled(env,'reviews',changed,[]);
      result.sheet=true;
    }catch{result.sheet=false;}
  }

  if(result.sheet&&changed.length){
    state.sent=Object.fromEntries(records.map(r=>[r.date,state.sent?.[r.date]]));
    for(const r of changed)state.sent[r.date]=JSON.stringify(r);
  }
  const moreSheets=result.sheet&&dirty.length>changed.length;
  if(moreSheets)result.sheet=false;
  await env.ZYMUNO_KV.put(key,JSON.stringify(state));
  await env.ZYMUNO_KV.put(key+':summary',JSON.stringify(result));
  return {continueReviews:!!(progress.remaining||moreSheets),rows:changed.length,note:progress.remaining?'Histori ulasan · '+progress.done+'/'+progress.total+' produk':!result.sheet?'Penilaian di KV · SPS tertunda':incomplete?'Closing belum lengkap':'Penilaian tersimpan'};
}

async function runScheduledJob(env,cfg,job,shops) {
  if (job.sheet) return retryMirror(env,job);
  const shop=shops.find(x=>String(x.shop_id)===job.id);
  const {id,day,fn}=job;
  if(shop&&fn==='reviews')return syncRatings(env,cfg,shop,shops,job);
  if (!shop || !['orders','ads','returns'].includes(fn)) throw Error('invalid-job');
  const month=day.slice(0,7);
  const existing=fn==='ads'?await kvGetJson(env,archiveCampaignKey(id,month),[]):[];
  const now=Math.floor(Date.now()/1000);
  cfg.meter.day=day;
  cfg.meter.delivery=job.pending?.delivery;
  cfg.meter.seed=fn==='ads' && !existing.some(c=>c.days);
  // Late events overlap the previous return window by 10 minutes.
  cfg.meter.since=fn==='ads'?Date.parse((cfg.meter.seed?day.slice(0,8)+'01':day)+'T00:00:00+07:00')/1000 :
    job.night ? now-2*86400 : Math.max(now-7*86400,job.ok?Math.floor(job.ok/1000)-600:now-86400);
  const result=fn==='orders'?await readAutoOrders(env,cfg,shop,shops,job) :
    await syncShopeeFn(env,cfg,fn,[shop],shops,7);
  if (result.pending) return result;
  if (result.warnings?.length) {
    cfg.meter.stage=fn==='ads' && result.touchedItems.length ? 'campaigns' : fn;
    throw Error('partial');
  }
  const records=result.touchedItems.filter(x=>fn!=='ads'||x.date===day);
  if (fn==='ads' && !records.length) throw Error('ads-empty');
  const campaigns=fn==='ads'?mergeCampaignDays(existing,result.touchedCampaigns,day,cfg.meter.seed):[];
  const buckets=new Map(), changes=[],ids={};
  const comparable=r=>JSON.stringify(r,(key,value)=>key==='synced_at'?undefined:value);
  for (const r of records) {
    const ym=r.month;
    if (!buckets.has(ym)) {
      const old=await kvGetJson(env,archiveBucketKey(fn,id,ym),[]);
      buckets.set(ym,new Map(old.map(x=>[x.id,x])));
    }
    const before=buckets.get(ym).get(r.id);
    if (fn==='orders' && before && (before.total_orders||0)>0 &&
        !r.total_orders && !r.unpaid_orders && !r.cancelled_orders) throw Error('partial');
    if (comparable(before)===comparable(r) && (fn!=='ads'||comparable(campaigns)===comparable(existing))) continue;
    changes.push(r);
    (ids[ym] ||= []).push(r.id);
  }
  const pending=cfg.meter.nextDelivery;
  if (!changes.length) return {note:'Tidak ada perubahan',pending};
  await upsertArchiveBatch(env,fn,changes,campaigns);
  try {
    await mirrorScheduled(env,fn,changes,campaigns);
    return {rows:changes.length,note:'KV + Sheets',pending};
  } catch {
    return {rows:changes.length,error:'KV tersimpan · ulang Sheets',sheet:{day,ids,pending}};
  }
}

async function scheduledShopee(env,time) {
  const clock=syncClock(env);
  const cfg=await getShopeeConfig(env);
  if (cfg.envMode!=='live'||!cfg.partnerKey||!env.SHOPEE_SHEET_URL) return;
  const shops=await kvGetJson(env,KV_KEYS.SHOPS,[]);
  const active=shops.filter(s=>s.env==='live' && s.shop_id && s.access_token);
  const claim=await clock.claim(active.map(s=>({id:String(s.shop_id),name:s.shop_name||String(s.shop_id),reviewSafe:s.expire_at>time/1000+900})),time);
  if (!claim) return;
  const {job,token}=claim;
  cfg.meter={requests:0};
  let result;
  try {
    result=await runScheduledJob(env,cfg,job,shops);
    if (cfg.meter.deliveryIncomplete && result.note) result.note+=" · cek gagal kirim tertunda";
  } catch (e) {
    // Never persist upstream messages, shop credentials or customer details in logs.
    const reason=job.sheet?'Ulang Sheets dari KV':e.message==='ads-empty'?'Iklan belum tersedia':
      e.shopeeCode?'Shopee menolak permintaan':e.message==='partial'?'Data belum lengkap':'Sinkronisasi tertunda';
    result={error:job.fn==='reviews'&&cfg.meter.code?'Penilaian · '+cfg.meter.api+' · '+cfg.meter.code:job.fn==='reviews'&&e.message==='review-format'?'Format ulasan belum dikenali':reason};
  }
  await clock.finish(token,job.key,{...result,requests:cfg.meter.requests});
  const status=await clock.status();
  const recent=status.history.slice(0,12).map(x=>x.fn+' '+x.calls+' '+x.status);
  console.log({event:'shopee-clock',recent,kind:job.fn,calls:cfg.meter.requests,rows:result.rows||0,
    night:job.night,stage:cfg.meter.stage,api:cfg.meter.api,code:cfg.meter.code,
    status:result.error||result.note||(result.pending?'paging':'ok')});
}
