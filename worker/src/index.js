// WynnCodex live-map relay (Cloudflare Worker).
// api.wynncraft.com sends no CORS headers, so the browser can't call /v3/map/locations/player directly.
// This relay forwards ONLY that route, passes your Authorization header through untouched, stores nothing,
// and only answers pages served from ALLOWED_ORIGINS.
const UPSTREAM = 'https://api.wynncraft.com';
const ROUTES = new Set(['/v3/map/locations/player']);

function cors(origin, allowed) {
  const ok = allowed.includes(origin);
  return {
    ...(ok ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

export default {
  async fetch(request, env) {
    const allowed = String(env.ALLOWED_ORIGINS || 'https://jalukum.github.io').split(',').map(s => s.trim()).filter(Boolean);
    const origin = request.headers.get('Origin') || '';
    const url = new URL(request.url);
    const h = cors(origin, allowed);
    if (!allowed.includes(origin)) return new Response('Forbidden origin', { status: 403, headers: h });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: h });
    if (!ROUTES.has(url.pathname)) return new Response('Not found', { status: 404, headers: h });
    const auth = request.headers.get('Authorization') || '';
    if (!/^Bearer\s+\S+$/.test(auth)) return new Response(JSON.stringify({ error: 'Missing token' }), { status: 401, headers: { ...h, 'Content-Type': 'application/json' } });

    const up = await fetch(UPSTREAM + url.pathname, {
      headers: { Authorization: auth, Accept: 'application/json', 'User-Agent': 'WynnCodex-relay/1.0' },
      cf: { cacheTtl: 0, cacheEverything: false },
    });
    const body = await up.text();
    return new Response(body, {
      status: up.status,
      headers: { ...h, 'Content-Type': up.headers.get('Content-Type') || 'application/json', 'Cache-Control': 'no-store' },
    });
  },
};
