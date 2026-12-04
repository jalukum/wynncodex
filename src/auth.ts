// "Sign in with Wynncraft" (OAuth2 authorization code + PKCE S256), token exchange via the wynn-relay Worker.
// The access token lives only in this device's localStorage under its own key; it is never part of the journal backup.
import { AUTHORIZE_URL, RELAY, WYNN_CLIENT_ID, WYNN_SCOPES } from './config';

const KEY = 'wynncodex.auth';
const PENDING = 'wynncodex.oauth.pending';
export type Profile = { uuid: string; username: string; primary: boolean; rank?: string; supportRank?: string | null; accessRules?: Record<string, string> };
export type Auth = { token: string; scope: string; at: number; profiles: Profile[]; expired?: boolean };

const read = (): Auth | null => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && typeof v.token === 'string' && v.token ? v : null; } catch { return null; } };
let auth: Auth | null = read();
const emit = () => window.dispatchEvent(new Event('wc-auth'));
function save(a: Auth | null) { auth = a; if (a) localStorage.setItem(KEY, JSON.stringify(a)); else localStorage.removeItem(KEY); emit(); }
addEventListener('storage', e => { if (e.key === KEY) { auth = read(); emit(); } });

export const getAuth = () => auth;
let notice = '';
/** One-shot message from the last sign-in attempt (shown in the profile sheet). */
export const authNotice = (take = false) => { const n = notice; if (take) notice = ''; return n; };
export const setAuthNotice = (n: string) => { notice = n; };
/** A usable token (signed in and not known to be invalid). */
export const authToken = () => (auth && !auth.expired ? auth.token : '');
export const primaryProfile = (a = auth) => a?.profiles.find(p => p.primary) || a?.profiles[0];
export const oauthReady = () => !!WYNN_CLIENT_ID;
export function signOut() { save(null); }
/** Called when the API rejects the token (revoked, client secret rotated, or 15 days inactive). */
export function markExpired() { if (auth && !auth.expired) save({ ...auth, expired: true }); }
export const isTokenError = (status: number, body: any) => (status === 401 || status === 403) && /WAUTHENTICATION|InvalidToken|MissingToken/i.test(String(body?.identifier || '') + ' ' + String(body?.error || ''));

export function redirectUri() {
  return location.origin + (import.meta.env.BASE_URL || '/');
}
const b64url = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)));

/** Leaves the app for Wynncraft's consent page; comes back to redirectUri() with ?code&state. */
export async function signIn(returnTo = location.hash || '#/quests') {
  if (!oauthReady()) throw new Error('Sign-in is not configured yet');
  const state = rand(24), verifier = rand(48); // 64-char verifier
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  sessionStorage.setItem(PENDING, JSON.stringify({ state, verifier, returnTo, at: Date.now() }));
  const u = new URL(AUTHORIZE_URL);
  u.searchParams.set('client_id', WYNN_CLIENT_ID);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('redirect_uri', redirectUri());
  u.searchParams.set('scope', WYNN_SCOPES.join(' '));
  u.searchParams.set('state', state);
  u.searchParams.set('code_challenge', challenge);
  // The docs name it code_challenge_method; wynncraft.com/authorize itself reads code_challenge_type. Send both.
  u.searchParams.set('code_challenge_method', 'S256');
  u.searchParams.set('code_challenge_type', 'S256');
  location.assign(u.toString());
}

async function relayJson(path: string, init?: RequestInit) {
  const r = await fetch(RELAY + path, { cache: 'no-store', ...init });
  let body: any = null; try { body = await r.json(); } catch {}
  return { status: r.status, body };
}
/** GET /v3/oauth/me -> linked profiles. Updates the stored auth; marks it expired on a token error. */
export async function refreshIdentity(): Promise<Auth | null> {
  const a = auth; if (!a?.token) return null;
  const { status, body } = await relayJson('/v3/oauth/me', { headers: { Authorization: `Bearer ${a.token}` } });
  if (isTokenError(status, body)) { markExpired(); return getAuth(); }
  if (status !== 200 || !body?.profiles) throw new Error(`Wynncraft sign-in check failed (${status})`);
  const profiles: Profile[] = Object.entries(body.profiles as Record<string, any>).map(([uuid, p]) => ({ uuid, username: String(p.username), primary: !!p.primary, rank: p.rank, supportRank: p.supportRank, accessRules: p.accessRules }));
  profiles.sort((x, y) => Number(y.primary) - Number(x.primary));
  const scope = Array.isArray(body.application?.scopes) ? body.application.scopes.join(' ') : a.scope;
  save({ ...a, profiles, scope, expired: false });
  return getAuth();
}

export type CallbackResult = { ok: true; auth: Auth; returnTo: string } | { ok: false; error: string; returnTo: string } | null;
/** Run once at startup: finishes a sign-in if the URL carries ?code&state (or ?error). Strips the query either way. */
export async function handleCallback(): Promise<CallbackResult> {
  const q = new URLSearchParams(location.search);
  const code = q.get('code'), err = q.get('error'), state = q.get('state');
  if (!code && !err) return null;
  let pending: any = null; try { pending = JSON.parse(sessionStorage.getItem(PENDING) || 'null'); } catch {}
  sessionStorage.removeItem(PENDING);
  const returnTo = typeof pending?.returnTo === 'string' && pending.returnTo.startsWith('#/') ? pending.returnTo : '#/quests';
  history.replaceState(null, '', location.pathname + returnTo);
  dispatchEvent(new HashChangeEvent('hashchange'));
  if (err) return { ok: false, error: err === 'AccessDenied' ? 'Sign-in was cancelled' : (q.get('error_description') || err), returnTo };
  if (!pending || !state || state !== pending.state) return { ok: false, error: 'Sign-in expired, please try again', returnTo };
  try {
    const { status, body } = await relayJson('/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, code_verifier: pending.verifier, redirect_uri: redirectUri() }) });
    if (status !== 200 || !body?.access_token) return { ok: false, error: body?.detail || `Sign-in failed (${status})`, returnTo };
    save({ token: String(body.access_token), scope: String(body.scope || ''), at: Date.now(), profiles: [] });
    const a = await refreshIdentity();
    if (!a || a.expired) return { ok: false, error: 'Wynncraft rejected the new sign-in', returnTo };
    return { ok: true, auth: a, returnTo };
  } catch {
    return { ok: false, error: 'Could not reach the sign-in relay', returnTo };
  }
}

import { useSyncExternalStore } from 'react';
export function useAuth() {
  return useSyncExternalStore(cb => { addEventListener('wc-auth', cb); return () => removeEventListener('wc-auth', cb); }, getAuth);
}
