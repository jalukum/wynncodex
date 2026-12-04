import { authToken, isTokenError, markExpired } from './auth';
import { RELAY } from './config';
/** Wynncraft v3 player API.
 * Signed in: every player/character call goes through the wynn-relay Worker with the user's own OAuth token
 * (their privacy settings apply, and nothing personal touches the public proxies).
 * Signed out ("browse a public profile"): local/ngrok uses the Node /api proxy; GitHub Pages falls through a CORS-proxy chain. */
const UPSTREAM = 'https://api.wynncraft.com/v3';
const TTL = 20_000;
const cache = new Map<string, { t: number; status: number; body: string }>();

const localApi = () => {
  const h = location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || /\.ngrok(-free)?\.app$/.test(h) || h.endsWith('.ngrok.io');
};

const proxies: ((url: string) => string)[] = [
  url => `https://proxy.cors.dev/${url}`,
  url => `https://www.corsproxy.net/?u=${encodeURIComponent(url)}`,
  url => `https://api.cors.lol/?url=${encodeURIComponent(url)}`,
];

export async function wynnFetch(apiPath: string, query = ''): Promise<{ status: number; data: any }> {
  const token = authToken();
  const upstream = `${token ? 'auth:' : ''}${UPSTREAM}${apiPath}${query}`;
  const hit = cache.get(upstream);
  if (hit && Date.now() - hit.t < TTL) {
    return { status: hit.status, data: JSON.parse(hit.body) };
  }
  if (token) {
    let r: Response | null = null;
    try { r = await fetch(`${RELAY}/v3${apiPath}${query}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(15000) }); } catch { r = null; }
    if (r) {
      const body = await r.text();
      let data: any = null;
      try { data = body ? JSON.parse(body) : null; } catch { data = { error: body.slice(0, 200) }; }
      if (isTokenError(r.status, data)) markExpired(); // fall through to the public route below
      else { if (r.ok) cache.set(upstream, { t: Date.now(), status: r.status, body }); return { status: r.status, data }; }
    } else throw new Error('Wynncraft sign-in relay unreachable');
  }
  if (localApi()) {
    const r = await fetch(`/api${apiPath}${query ? `${query}&fresh=1` : '?fresh=1'}`);
    const body = await r.text();
    let data: any = null;
    try { data = body ? JSON.parse(body) : null; } catch { data = { error: body.slice(0, 200) }; }
    if (r.ok) cache.set(upstream, { t: Date.now(), status: r.status, body });
    return { status: r.status, data };
  }
  let last: { status: number; error: string } | null = null;
  for (const wrap of proxies) {
    try {
      const r = await fetch(wrap(upstream), { signal: AbortSignal.timeout(15000) });
      const body = await r.text();
      let data: any = null;
      try { data = body ? JSON.parse(body) : null; } catch {
        last = { status: r.status, error: `non-JSON (${r.status})` };
        continue;
      }
      if (r.status === 404) return { status: 404, data };
      if (!r.ok) { last = { status: r.status, error: (data && (data.error || data.Error || data.message)) || `HTTP ${r.status}` }; continue; }
      cache.set(upstream, { t: Date.now(), status: r.status, body });
      return { status: r.status, data };
    } catch (e: any) {
      last = { status: 0, error: e?.message || String(e) };
    }
  }
  throw new Error(`Wynncraft API unavailable (${last?.error || 'all proxies failed'})`);
}

export const wynnPlayer = (user: string) => wynnFetch(`/player/${encodeURIComponent(user.trim())}`, '?fullResult');
export const wynnChar = (user: string, id: string) => wynnFetch(`/player/${encodeURIComponent(user)}/characters/${encodeURIComponent(id)}`);
export const wynnAbilities = (user: string, id: string) => wynnFetch(`/player/${encodeURIComponent(user)}/characters/${encodeURIComponent(id)}/abilities`);
