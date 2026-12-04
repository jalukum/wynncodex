// "Sign in with Wynncraft": the primary way to link a profile everywhere (profile sheet, Quests start, Map).
import { useState, type ReactNode } from 'react';
import { oauthReady, primaryProfile, signIn, signOut, useAuth } from '../auth';
import Icon from './Icon';
import { Collapse } from './Disclose';

export function SignInButton({ label, returnTo, className = '' }: { label?: string; returnTo?: string; className?: string }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const ready = oauthReady();
  const go = async () => { setBusy(true); setErr(''); try { await signIn(returnTo); } catch (e: any) { setErr(e.message); setBusy(false); } };
  return <>
    <button type="button" className={`btn btn-gold signin-btn ${className}`} disabled={busy || !ready} onClick={go}>
      <Icon n="user" s={16} />
      {busy ? 'Opening Wynncraft…' : (label || 'Sign in with Wynncraft')}
    </button>
    {!ready && <p className="t-meta">Wynncraft sign-in isn’t switched on yet.</p>}
    {err && <p className="t-meta !text-[var(--danger)]">{err}</p>}
  </>;
}

/** Signed-out / expired block: sign-in first, then an optional secondary option underneath. */
export function SignInPanel({ blurb, returnTo, secondary, secondaryLabel = 'Browse a public profile instead', secondaryOpen }: {
  blurb?: ReactNode; returnTo?: string; secondary?: ReactNode; secondaryLabel?: string; secondaryOpen?: boolean;
}) {
  const auth = useAuth();
  const expired = !!auth?.expired;
  const [open, setOpen] = useState(!!secondaryOpen || !oauthReady());
  return (
    <div className="signin-panel">
      {expired && <p className="live-msg t-meta" data-state="offline">Your Wynncraft sign-in expired{primaryProfile(auth) ? ` for ${primaryProfile(auth)!.username}` : ''}. Sign in again to keep syncing.</p>}
      <SignInButton label={expired ? 'Sign in again' : undefined} returnTo={returnTo} />
      {blurb && <p className="t-meta">{blurb}</p>}
      {secondary && <>
        <button type="button" className="signin-alt t-meta" aria-expanded={open} onClick={() => setOpen(o => !o)}>
          {secondaryLabel}<Icon n="down" s={14} className={`acc-chev ${open ? 'is-open' : ''}`} />
        </button>
        <Collapse open={open}><div className="signin-alt-body">{secondary}</div></Collapse>
      </>}
    </div>
  );
}

/** "Signed in as X · Sign out" line. */
export function SignedInLine({ onSignOut }: { onSignOut?: () => void }) {
  const auth = useAuth(); const p = primaryProfile(auth);
  if (!auth || auth.expired || !p) return null;
  return (
    <div className="signed-in t-meta">
      <Icon n="check" s={13} className="text-[#4ade80]" />
      <span className="t-ell">Signed in as <b>{p.username}</b></span>
      <button type="button" className="underline ml-auto shrink-0" onClick={() => { signOut(); onSignOut?.(); }}>Sign out</button>
    </div>
  );
}
