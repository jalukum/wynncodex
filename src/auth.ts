// "Sign in with Wynncraft" (OAuth2 authorization code + PKCE S256), token exchange via the wynn-relay Worker.
// The access token lives only in this device's localStorage under its own key; it is never part of the journal backup.
import { useSyncExternalStore } from 'react';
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

/** How sign-in is presented: a small Wynncraft window over the app (desktop/tablet browsers) or a branded full-page
 *  hand-off (phones and installed home-screen apps, where a second window would strand the user in another tab). */
export function signInMode(): 'popup' | 'redirect' {
  try { const o = localStorage.getItem('wynncodex.signin.mode'); if (o === 'popup' || o === 'redirect') return o; } catch {}
  const standalone = (navigator as any).standalone === true || matchMedia('(display-mode: standalone)').matches;
  if (standalone) return 'redirect';
  return Math.min(screen.width, screen.height) >= 600 ? 'popup' : 'redirect';
}

// ---- sign-in flow state (drives the app-styled sheet / hand-off overlay / toast in SignInFlow.tsx) ----
export type Flow = { phase: 'idle' | 'handoff' | 'waiting' | 'finishing' | 'done' | 'error'; via: 'popup' | 'redirect'; name?: string; error?: string };
const hasCallbackQuery = () => { try { const q = new URLSearchParams(location.search); return !!(q.get('code') || q.get('error')); } catch { return false; } };
let flow: Flow = hasCallbackQuery() && !(new URLSearchParams(location.search).get('state') || '').startsWith('p.') ? { phase: 'finishing', via: 'redirect' } : { phase: 'idle', via: 'redirect' };
export const getFlow = () => flow;
export function setFlow(f: Partial<Flow> & { phase: Flow['phase'] }) { flow = { via: flow.via, ...f }; window.dispatchEvent(new Event('wc-flow')); }
export function useFlow() { return useSyncExternalStore(cb => { addEventListener('wc-flow', cb); return () => removeEventListener('wc-flow', cb); }, getFlow); }
// Coming back from Wynncraft with the back button restores the page from bfcache with the hand-off still showing.
addEventListener('pageshow', e => { if ((e as PageTransitionEvent).persisted && (flow.phase === 'handoff' || flow.phase === 'finishing')) setFlow({ phase: 'idle' }); });

const RESULT = 'wynncodex.oauth.result';
const CHANNEL = 'wynncodex-auth';
type Result = { ok: boolean; error?: string; at: number };
let popupWin: Window | null = null, watchTimer = 0, lastResult = 0, startedAt = 0;
const stopWatch = () => { clearInterval(watchTimer); watchTimer = 0; };
function gotResult(r: Result) {
  if (!r || r.at === lastResult || flow.via !== 'popup' || flow.phase !== 'waiting') return;
  lastResult = r.at; stopWatch();
  auth = read(); emit();
  const name = primaryProfile()?.username;
  if (r.ok && auth) setFlow({ phase: 'finishing', via: 'popup', name }); else setFlow({ phase: 'error', via: 'popup', error: r.error || 'Sign-in did not finish' });
  dispatchEvent(new CustomEvent('wc-signin-result', { detail: { ok: r.ok && !!auth, error: r.error } }));
}
try { new BroadcastChannel(CHANNEL).onmessage = e => gotResult(e.data); } catch {}
addEventListener('storage', e => { if (e.key === RESULT && e.newValue) { try { gotResult(JSON.parse(e.newValue)); } catch {} } });
addEventListener('message', e => { if (e.origin === location.origin && e.data?.type === 'wynncodex-auth') gotResult(e.data); });
/** The popup window (landing on redirectUri) tells the app window how it went. The code itself never travels. */
export function announceResult(res: NonNullable<CallbackResult>) {
  const r: Result = { ok: res.ok, error: res.ok ? undefined : res.error, at: Date.now() };
  try { new BroadcastChannel(CHANNEL).postMessage(r); } catch {}
  try { localStorage.setItem(RESULT, JSON.stringify(r)); } catch {}
  try { window.opener?.postMessage({ type: 'wynncodex-auth', ...r }, location.origin); } catch {}
}
export const isPopupLanding = () => { const q = new URLSearchParams(location.search); return (q.has('code') || q.has('error')) && (q.get('state') || '').startsWith('p.'); };
export function cancelSignIn() { stopWatch(); try { popupWin?.close(); } catch {} popupWin = null; setFlow({ phase: 'idle' }); }
export function focusSignInWindow() { try { popupWin?.focus(); } catch {} }

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
function openPopup(): Window | null {
  const w = 480, h = Math.min(760, Math.max(560, screen.availHeight - 80));
  const left = Math.round((window.screenX ?? 0) + Math.max(0, (outerWidth - w) / 2)), top = Math.round((window.screenY ?? 0) + Math.max(0, (outerHeight - h) / 2));
  let win: Window | null = null;
  try { win = window.open('about:blank', 'wynncodex-signin', `popup=yes,width=${w},height=${h},left=${left},top=${top},resizable=yes,scrollbars=yes`); } catch {}
  if (!win) return null;
  // Branded placeholder while the PKCE challenge is computed (the popup must be opened inside the click, before any await).
  try {
    const icon = location.origin + (import.meta.env.BASE_URL || '/') + 'icons/icon-192-v2.png';
    win.document.write(`<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Connecting to Wynncraft…</title><body style="margin:0;height:100vh;display:grid;place-items:center;background:#121816;color:#ece6d6;font:600 15px Inter,system-ui,sans-serif"><div style="text-align:center"><img src="${icon}" width=56 height=56 style="border-radius:4px;display:block;margin:0 auto 14px"><div>Connecting to Wynncraft…</div></div>`);
    win.document.close();
  } catch {}
  return win;
}

/** Starts "Sign in with Wynncraft". Popup mode keeps the app where it is; redirect mode leaves for Wynncraft's consent
 *  page and comes back to redirectUri() with ?code&state. Either way the user's screen is restored (returnTo). */
export async function signIn(returnTo = location.hash || '#/quests', force?: 'popup' | 'redirect') {
  if (!oauthReady()) throw new Error('Sign-in is not configured yet');
  const mode = force || signInMode();
  const popup = mode === 'popup' ? openPopup() : null;
  if (popup) { popupWin = popup; startedAt = Date.now(); setFlow({ phase: 'waiting', via: 'popup' }); }
  const viaPopup = !!popup;
  try {
    const state = (viaPopup ? 'p.' : '') + rand(24), verifier = rand(48); // 64-char verifier
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    // The popup finishes the exchange in its own tab, so the pending record must be readable there (localStorage).
    (viaPopup ? localStorage : sessionStorage).setItem(PENDING, JSON.stringify({ state, verifier, returnTo, at: Date.now() }));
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
    if (popup) {
      popup.location.replace(u.toString());
      stopWatch();
      watchTimer = window.setInterval(async () => {
        if (flow.phase !== 'waiting' || flow.via !== 'popup') return stopWatch();
        if (popup.closed) { stopWatch(); await sleep(1500); if (flow.phase === 'waiting' && flow.via === 'popup') setFlow({ phase: 'idle' }); }
        else if (Date.now() - startedAt > 15 * 60_000) cancelSignIn();
      }, 400);
    } else {
      setFlow({ phase: 'handoff', via: 'redirect' });
      await sleep(550); // let the branded "Connecting to Wynncraft…" screen land before leaving
      location.assign(u.toString());
    }
  } catch (e) { if (popup) { try { popup.close(); } catch {} } setFlow({ phase: 'idle' }); throw e; }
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
  let pending: any = null;
  for (const store of [sessionStorage, localStorage]) { try { const v = JSON.parse(store.getItem(PENDING) || 'null'); if (v && (!pending || v.state === state)) pending = v; } catch {} }
  sessionStorage.removeItem(PENDING); localStorage.removeItem(PENDING);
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

export function useAuth() {
  return useSyncExternalStore(cb => { addEventListener('wc-auth', cb); return () => removeEventListener('wc-auth', cb); }, getAuth);
}
