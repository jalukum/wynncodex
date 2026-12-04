// Live map tracking: polls GET /v3/map/locations/player through the wynn-relay Worker (api.wynncraft.com sends no CORS headers).
// Normally uses the "Sign in with Wynncraft" OAuth token; a personal API token (Advanced) is the fallback.
// Tokens live only in this device's localStorage under their own keys; they are never part of the journal backup.
import { getAuth, isTokenError, markExpired } from './auth';
import { RELAY } from './config';
const KEY = 'wynncodex.live';
export type LiveCfg = { relay: string; token: string; source: 'oauth' | 'manual' | '' };
export type LiveKind = 'me' | 'party' | 'friend' | 'guild';
export type LivePlayer = { uuid: string; name: string; server?: string | null; x: number; y: number; z: number; kind: LiveKind; cls?: string };
export type LiveState = 'off' | 'loading' | 'ok' | 'offline' | 'badtoken' | 'error';
export type LiveResult = { state: LiveState; msg: string; players: LivePlayer[]; server?: string; at: number };

export const manualToken = (): string => { try { return String(JSON.parse(localStorage.getItem(KEY) || '{}').token || ''); } catch { return ''; } };
export function getLive(): LiveCfg {
  const a = getAuth();
  if (a?.token && !a.expired) return { relay: RELAY, token: a.token, source: 'oauth' };
  const t = manualToken();
  return t ? { relay: RELAY, token: t, source: 'manual' } : { relay: RELAY, token: '', source: '' };
}
/** Advanced: store (or clear) a personal API token used when not signed in. */
export function setLive(token: string | null) {
  if (!token?.trim()) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, JSON.stringify({ token: token.trim() }));
  window.dispatchEvent(new Event('wc-live'));
}
export const liveReady = (c: LiveCfg) => !!c.token;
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
    if (isTokenError(r.status, body)) {
      if (cfg.source === 'oauth') { markExpired(); return { state: 'badtoken', msg: 'Sign-in expired', players: [], at }; }
      return { state: 'badtoken', msg: 'Token rejected', players: [], at };
    }
    return { state: 'offline', msg: 'Not online', players: [], at }; // 403: no eligible online player
  }
  if (r.status === 429) return { state: 'error', msg: 'Rate limited, retrying', players: [], at };
  if (!r.ok) return { state: 'error', msg: `Relay error ${r.status}`, players: [], at };
  const { players, server, online } = parseLive(body);
  if (!online) return { state: 'offline', msg: 'Not online', players: [], at };
  return { state: 'ok', msg: server ? `Live · ${server}` : 'Live', players, server, at };
}
