// The Wynncraft sign-in window lands here (redirectUri with ?code&state, state starting "p."). It finishes the exchange,
// tells the app window how it went, and closes itself. No React, no data load: it is up in a blink.
import { announceResult, handleCallback, primaryProfile } from './auth';
const ICON = (import.meta.env.BASE_URL || '/') + 'icons/icon-192-v2.png';
const CHECK = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const CROSS = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';

export async function runSignInLanding(root: HTMLElement) {
  document.title = 'Signing in…';
  const view = (state: 'work' | 'ok' | 'err', title: string, sub: string, extra = '') => {
    root.innerHTML = `<div class="so-land" data-state="${state}"><div class="so-land-card">
      <div class="so-land-mark">${state === 'ok' ? CHECK : state === 'err' ? CROSS : `<img src="${ICON}" width="56" height="56" alt="">`}</div>
      <h1 class="so-land-title"></h1><p class="so-land-sub"></p>${state === 'work' ? '<div class="so-bar" aria-hidden><i></i></div>' : ''}${extra}</div></div>`;
    root.querySelector('.so-land-title')!.textContent = title; root.querySelector('.so-land-sub')!.textContent = sub;
  };
  view('work', 'Finishing sign-in…', 'Checking with Wynncraft');
  const res = await handleCallback();
  if (!res) return;
  announceResult(res);
  const back = () => { try { window.close(); } catch {} };
  if (res.ok) {
    view('ok', `Signed in as ${primaryProfile(res.auth)?.username || 'Wynncraft'}`, 'Returning to WynnCodex…');
    setTimeout(back, 650);
    setTimeout(() => { if (!window.closed) { view('ok', 'You’re signed in', 'You can close this window and head back to WynnCodex.', '<button type="button" class="btn btn-gold so-land-btn" id="so-close">Close window</button>'); document.getElementById('so-close')?.addEventListener('click', () => { back(); location.replace(location.pathname + res.returnTo); }); } }, 1500);
  } else {
    view('err', 'Sign-in didn’t finish', res.error, '<button type="button" class="btn so-land-btn" id="so-close">Close window</button>');
    document.getElementById('so-close')?.addEventListener('click', () => { back(); location.replace(location.pathname + res.returnTo); });
    setTimeout(back, 2600);
  }
}
