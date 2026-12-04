// App-styled chrome around "Sign in with Wynncraft": a sheet while the Wynncraft window is open (desktop/tablet),
// a full-screen "Connecting to Wynncraft…" hand-off on phones / home-screen mode, and a "Signed in as X" toast on return.
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { cancelSignIn, focusSignInWindow, setFlow, signIn, useFlow } from '../auth';
import Sheet from './Modal';
import Icon from './Icon';

const ICON = (import.meta.env.BASE_URL || '/') + 'icons/icon-192-v2.png';

function Mark({ state }: { state: 'work' | 'ok' | 'err' }) {
  return (
    <div className="so-mark" data-state={state} aria-hidden>
      {state === 'ok' ? <Icon n="check" s={28} /> : state === 'err' ? <Icon n="x" s={28} /> : <img src={ICON} width={56} height={56} alt="" />}
    </div>
  );
}

export default function SignInFlow() {
  const f = useFlow();
  useEffect(() => {
    if (f.phase === 'done' && f.via === 'redirect') { const t = window.setTimeout(() => setFlow({ phase: 'idle' }), 2800); return () => clearTimeout(t); }
    if ((f.phase === 'handoff' || f.phase === 'finishing') && f.via === 'redirect') { const t = window.setTimeout(() => setFlow({ phase: 'idle' }), 25000); return () => clearTimeout(t); } // never strand the user
  }, [f.phase, f.via]);
  if (f.phase === 'idle') return null;

  if (f.via === 'redirect') {
    if (f.phase === 'done') return createPortal(
      <div className="so-toast" role="status"><Icon n="check" s={16} className="so-toast-ic" /><span className="t-ell">Signed in as <b>{f.name}</b></span></div>, document.body);
    return createPortal(
      <div className="so-full" role="status" aria-live="polite">
        <div className="so-full-in">
          <Mark state="work" />
          <h2 className="so-title">{f.phase === 'handoff' ? 'Connecting to Wynncraft…' : f.name ? `Signed in as ${f.name}` : 'Finishing sign-in…'}</h2>
          <p className="so-sub">{f.phase === 'handoff' ? 'You’ll log in on Wynncraft’s own page, then come straight back here.' : 'Loading your characters and quests'}</p>
          <div className="so-bar" aria-hidden><i /></div>
        </div>
      </div>, document.body);
  }

  const state = f.phase === 'error' ? 'err' : f.phase === 'done' ? 'ok' : 'work';
  const close = () => cancelSignIn();
  return (
    <Sheet label="Sign in with Wynncraft" width={420} fit onClose={close}>
      <div className="so-sheet" data-state={state}>
        <div className="sync-head">
          <h2 className="t-page !text-[1.0625rem] flex-1 t-ell">Sign in with Wynncraft</h2>
          <button className="btn btn-ghost !p-1.5" onClick={close} aria-label="Close"><Icon n="x" s={16} /></button>
        </div>
        <div className="so-stage" role="status" aria-live="polite">
          <Mark state={state} />
          {f.phase === 'waiting' && <>
            <h3 className="so-title">Finish in the Wynncraft window</h3>
            <p className="so-sub">Log in and tap Authorize. This closes by itself and you stay right here.</p>
            <div className="so-bar" aria-hidden><i /></div>
          </>}
          {f.phase === 'finishing' && <>
            <h3 className="so-title">{f.name ? `Signed in as ${f.name}` : 'Finishing sign-in…'}</h3>
            <p className="so-sub">Loading your characters and quests</p>
            <div className="so-bar" aria-hidden><i /></div>
          </>}
          {f.phase === 'done' && <><h3 className="so-title">Signed in as {f.name}</h3><p className="so-sub">You’re all set.</p></>}
          {f.phase === 'error' && <><h3 className="so-title">Sign-in didn’t finish</h3><p className="so-sub !text-[var(--danger)]">{f.error}</p></>}
        </div>
        {f.phase === 'waiting' && <div className="so-actions">
          <button type="button" className="btn w-full justify-center" onClick={focusSignInWindow}><Icon n="ext" s={15} />Show Wynncraft window</button>
          <button type="button" className="so-link t-meta" onClick={() => { cancelSignIn(); signIn(location.hash || '#/quests', 'redirect').catch(() => {}); }}>Window didn’t open? Continue in this tab</button>
        </div>}
        {f.phase === 'error' && <div className="so-actions">
          <button type="button" className="btn btn-gold w-full justify-center" onClick={() => { cancelSignIn(); signIn(location.hash || '#/quests').catch(() => {}); }}>Try again</button>
        </div>}
        <p className="t-meta so-note">Your Wynncraft password only ever goes to Wynncraft. WynnCodex never sees it.</p>
      </div>
    </Sheet>
  );
}
