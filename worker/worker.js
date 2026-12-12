export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/gas') {
      return handleGasProxy(request);
    }
    return env.ASSETS.fetch(request);
  },
};

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function handleGasProxy(request) {
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Gunakan method POST untuk /api/gas.' }, 405);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Body JSON tidak valid.' }, 400);
  }

  const targetUrlRaw = String(body.targetUrl || '').trim();
  if (!targetUrlRaw) {
    return jsonResponse({ ok: false, error: 'URL Web App Apps Script kosong.' }, 400);
  }

  let parsedTarget;
  try {
    parsedTarget = new URL(targetUrlRaw);
  } catch {
    return jsonResponse({ ok: false, error: 'Format URL Web App tidak valid.' }, 400);
  }

  const allowedHost =
    parsedTarget.hostname === 'script.google.com' ||
    parsedTarget.hostname === 'script.googleusercontent.com';
  if (parsedTarget.protocol !== 'https:' || !allowedHost) {
    return jsonResponse(
      { ok: false, error: 'URL harus berasal dari https://script.google.com/macros/...' },
      400
    );
  }

  if (parsedTarget.pathname.endsWith('/dev')) {
    return jsonResponse(
      {
        ok: false,
        error:
          'URL berakhir "/dev" tidak bisa dipanggil dari luar. Gunakan URL deployment "/exec" (Deploy > Manage deployments).',
      },
      400
    );
  }

  const method = body.method === 'POST' ? 'POST' : 'GET';
  try {
    const fetchOpts = {
      method,
      redirect: 'follow',
      headers:
        method === 'POST'
          ? { 'Content-Type': 'text/plain;charset=utf-8' }
          : undefined,
      body: method === 'POST' ? JSON.stringify(body.payload || {}) : undefined,
    };

    const resp = await fetch(parsedTarget.toString(), fetchOpts);
    const finalUrl = resp.url || '';
    const text = await resp.text();

    if (
      finalUrl.includes('accounts.google.com') ||
      text.includes('accounts.google.com/ServiceLogin') ||
      text.includes('Sign in - Google Accounts')
    ) {
      return jsonResponse(
        {
          ok: false,
          code: 'AUTH_REQUIRED',
          error:
            'Apps Script mengarah ke halaman login Google. Pastikan saat Deploy Web App dipilih: Execute as = "Me" dan Who has access = "Anyone" (Siapa saja), lalu uji jalankan fungsi di editor Apps Script agar izin Drive & Spreadsheet sudah disetujui.',
        },
        401
      );
    }

    const trimmed = text.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      return new Response(trimmed, {
        status: resp.ok ? 200 : resp.status,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    }

    // HTML error returned by Apps Script runtime (e.g. missing doGet/doPost or script exception)
    const stripped = trimmed
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 320);

    return jsonResponse(
      {
        ok: false,
        status: resp.status,
        error: `Apps Script mengembalikan HTML (HTTP ${resp.status}) bukan JSON: ${
          stripped || 'Pastikan Code.gs terbaru sudah di-Deploy sebagai New version.'
        }`,
      },
      502
    );
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        error: `Proxy Cloudflare gagal menghubungi Apps Script: ${
          err instanceof Error ? err.message : String(err)
        }`,
      },
      502
    );
  }
}
