// WynnCodex relay (Cloudflare Worker) — "Sign in with Wynncraft" + the signed-in user's own API calls.
//
// Why it exists: api.wynncraft.com sends no CORS headers, and the OAuth2 code exchange needs the
// app's client secret, which must never ship to the browser.
//
// What it does:
//   POST /oauth/token  { code, code_verifier, redirect_uri }  -> exchanges the code (public app: CLIENT_ID + PKCE, no secret)
//   GET  allow-listed /v3/... routes                            -> forwarded with the caller's own Bearer token
// What it never does: log, cache or store tokens or response bodies. Only pages served from ALLOWED_ORIGINS
// get CORS access, and only redirect URIs in REDIRECT_URIS can be used for the code exchange.
const UPSTREAM = 'https://api.wynncraft.com';
const NAME = '[A-Za-z0-9_-]{1,36}';   // Minecraft username (3-16 chars, [A-Za-z0-9_]) or a dashed/undashed UUID
const ROUTES = [
  /^\/v3\/oauth\/me$/,
  /^\/v3\/map\/locations\/player$/,
  /^\/v3\/player\/whoami$/,
  new RegExp(`^/v3/player/${NAME}$`),
  new RegExp(`^/v3/player/${NAME}/characters$`),
  new RegExp(`^/v3/player/${NAME}/characters/${NAME}$`),
  new RegExp(`^/v3/player/${NAME}/characters/${NAME}/abilities$`),
];
const QUERY = new Set(['fullResult']); // the only query params forwarded upstream
const PASS = ['Content-Type', 'Retry-After', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset', 'X-Ratelimit-Limit', 'X-Ratelimit-Remaining', 'X-Ratelimit-Reset'];

const list = v => String(v || '').split(',').map(s => s.trim()).filter(Boolean);
function cors(origin, ok) {
  return {
    ...(ok ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Expose-Headers': 'Retry-After, RateLimit-Remaining, RateLimit-Reset',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}
const json = (status, body, h) => new Response(JSON.stringify(body), { status, headers: { ...h, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const configured = v => !!v && !/^placeholder/i.test(v);

async function relay(up, h) {
  const out = { ...h, 'Cache-Control': 'no-store' };
  for (const k of PASS) { const v = up.headers.get(k); if (v) out[k] = v; }
  if (!out['Content-Type']) out['Content-Type'] = 'application/json';
  return new Response(up.body, { status: up.status, headers: out });
}

async function exchange(request, env, h) {
  if (!configured(env.CLIENT_ID)) return json(503, { error: 'NotConfigured', detail: 'The relay has no Wynncraft OAuth client yet.' }, h);
  let b;
  try { b = await request.json(); } catch { return json(400, { error: 'BadRequest', detail: 'Expected a JSON body.' }, h); }
  const code = String(b?.code || ''), verifier = String(b?.code_verifier || ''), redirect = String(b?.redirect_uri || '');
  if (!code || code.length > 512) return json(400, { error: 'BadRequest', detail: 'Missing code.' }, h);
  if (verifier && !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return json(400, { error: 'BadRequest', detail: 'Invalid code_verifier.' }, h);
  const redirects = list(env.REDIRECT_URIS);
  if (!redirects.includes(redirect)) return json(400, { error: 'BadRequest', detail: 'redirect_uri is not allowed.' }, h);
  const form = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirect, client_id: env.CLIENT_ID });
  // WynnCodex is registered as a PUBLIC app: PKCE only, no secret. A secret is sent only if one is ever configured (private app).
  if (configured(env.CLIENT_SECRET)) form.set('client_secret', env.CLIENT_SECRET);
  else if (!verifier) return json(400, { error: 'BadRequest', detail: 'code_verifier is required (PKCE).' }, h);
  if (verifier) form.set('code_verifier', verifier);
  const up = await fetch(UPSTREAM + '/v3/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': 'WynnCodex-relay/2.0' },
    body: form,
    cf: { cacheTtl: 0, cacheEverything: false },
  });
  return relay(up, h);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const ok = list(env.ALLOWED_ORIGINS || 'https://jalukum.github.io').includes(origin);
    const h = cors(origin, ok);
    if (!ok) return new Response('Forbidden origin', { status: 403, headers: h });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const url = new URL(request.url);

    if (url.pathname === '/oauth/token') {
      if (request.method !== 'POST') return json(405, { error: 'MethodNotAllowed' }, h);
      return exchange(request, env, h);
    }
    if (request.method !== 'GET') return json(405, { error: 'MethodNotAllowed' }, h);
    if (!ROUTES.some(r => r.test(url.pathname))) return json(404, { error: 'NotFound', detail: 'Route not allowed by this relay.' }, h);
    const auth = request.headers.get('Authorization') || '';
    if (!/^Bearer [A-Za-z0-9._~+/=-]{8,512}$/.test(auth)) return json(401, { error: 'MissingToken', detail: 'Sign in with Wynncraft first.' }, h);

    const qs = [...url.searchParams].filter(([k]) => QUERY.has(k))
      .map(([k, v]) => v ? `${k}=${encodeURIComponent(v)}` : k).join('&');
    const up = await fetch(UPSTREAM + url.pathname + (qs ? '?' + qs : ''), {
      headers: { Authorization: auth, Accept: 'application/json', 'User-Agent': 'WynnCodex-relay/2.0' },
      cf: { cacheTtl: 0, cacheEverything: false },
    });
    return relay(up, h);
  },
};
