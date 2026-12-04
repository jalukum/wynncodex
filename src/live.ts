// Live map tracking: polls GET /v3/map/locations/player through the user's own relay (api.wynncraft.com sends no CORS headers).
// The token lives only in this device's localStorage under its own key; it is never part of the journal backup.
const KEY = 'wynncodex.live';
export type LiveCfg = { relay: string; token: string };
export type LiveKind = 'me' | 'party' | 'friend' | 'guild';
export type LivePlayer = { uuid: string; name: string; server?: string | null; x: number; y: number; z: number; kind: LiveKind; cls?: string };
export type LiveState = 'off' | 'loading' | 'ok' | 'offline' | 'badtoken' | 'error';
export type LiveResult = { state: LiveState; msg: string; players: LivePlayer[]; server?: string; at: number };

export function getLive(): LiveCfg {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return { relay: String(v.relay || ''), token: String(v.token || '') }; } catch { return { relay: '', token: '' }; }
}
export function setLive(c: LiveCfg | null) {
  if (!c || (!c.relay && !c.token)) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, JSON.stringify({ relay: c.relay.trim(), token: c.token.trim() }));
  window.dispatchEvent(new Event('wc-live'));
}
export const liveReady = (c: LiveCfg) => !!c.token && validRelay(c.relay);
export function validRelay(u: string) {
  try { const x = new URL(u.trim()); return x.protocol === 'https:' || (x.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(x.hostname)); } catch { return false; }
}
export const liveUrl = (relay: string) => relay.trim().replace(/\/+$/, '') + '/v3/map/locations/player';

const num = (v: unknown) => { const n = typeof v === 'number' ? v : parseFloat(String(v)); return Number.isFinite(n) ? n : NaN; };
const clsOf = (p: any): string | undefined => {
  const c = p?.class ?? p?.characterClass ?? p?.type ?? (typeof p?.character === 'object' ? p.character?.type : undefined);
  return typeof c === 'string' && c && !/^[0-9a-f-]{32,36}$/i.test(c) ? c : undefined;
};
function toPlayer(p: any, kind: LiveKind, server?: string | null): LivePlayer | null {
  if (!p) return null;
  const x = num(p.x), y = num(p.y), z = num(p.z);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  return { uuid: String(p.uuid || p.name), name: String(p.nickname || p.name || 'Player'), server: p.server ?? server ?? null, x, y: Number.isFinite(y) ? y : 0, z, kind, cls: clsOf(p) };
}
/** Normalises the API shape (an array of results, each with party / friends / guild arrays). */
export function parseLive(body: any): { players: LivePlayer[]; server?: string; online: boolean } {
  const results: any[] = Array.isArray(body) ? body : body ? [body] : [];
  const seen = new Map<string, LivePlayer>();
  let server: string | undefined; let online = false;
  const add = (p: LivePlayer | null) => { if (p && !seen.has(p.uuid)) seen.set(p.uuid, p); };
  for (const r of results) {
    if (!r || r.error) continue;
    if (r.server) { online = true; server = String(r.server); }
    add(toPlayer(r, 'me', r.server));
    for (const p of r.party || []) add(toPlayer(p, 'party', r.server));
    for (const p of r.friends || []) add(toPlayer(p, 'friend', r.server));
    for (const p of r.guild || []) add(toPlayer(p, 'guild', r.server));
  }
  return { players: [...seen.values()], server, online: online || seen.size > 0 };
}
export async function fetchLive(cfg: LiveCfg, signal?: AbortSignal): Promise<LiveResult> {
  const at = Date.now();
  if (!liveReady(cfg)) return { state: 'off', msg: 'Not set up', players: [], at };
  let r: Response;
  try {
    r = await fetch(liveUrl(cfg.relay), { headers: { Authorization: `Bearer ${cfg.token}` }, cache: 'no-store', signal });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e;
    return { state: 'error', msg: 'Relay unreachable', players: [], at };
  }
  let body: any = null; try { body = await r.json(); } catch {}
  if (r.status === 403 || r.status === 401) {
    const id = String(body?.identifier || body?.error || '');
    if (/WAPI44/.test(id) || /not online/i.test(String(body?.detail || ''))) return { state: 'offline', msg: 'Not online', players: [], at };
    return { state: 'badtoken', msg: 'Token rejected', players: [], at };
  }
  if (r.status === 429) return { state: 'error', msg: 'Rate limited, retrying', players: [], at };
  if (!r.ok) return { state: 'error', msg: `Relay error ${r.status}`, players: [], at };
  const { players, server, online } = parseLive(body);
  if (!online) return { state: 'offline', msg: 'Not online', players: [], at };
  return { state: 'ok', msg: server ? `Live · ${server}` : 'Live', players, server, at };
}
