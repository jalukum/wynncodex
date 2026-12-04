import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { DataProvider } from './data';
import { useRoute, useStore } from './store';
import Header, { BottomTabs } from './components/Header';
import Search from './components/Search';
import { Burst } from './components/Disclose';
import { useViewportLock } from './viewport';
import { getAuth, handleCallback, primaryProfile, refreshIdentity, setAuthNotice, setFlow } from './auth';
import SignInFlow from './components/SignInFlow';
import { syncOwn, isOwn } from './components/Sync';
import { getState, setState } from './store';
import { useData } from './data';
import Quests from './views/Quests';
import Items from './views/Items';
import Dungeons from './views/Dungeons';
import Discoveries from './views/Discoveries';
import Leveling from './views/Leveling';
const MapView = lazy(() => import('./views/Map'));
export default function App() {
  const theme = useStore(s => s.theme);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  return <DataProvider><Shell /></DataProvider>;
}
function renderView(section: string, parts: string[]) {
  if (section === 'quests') return <Quests parts={parts} />;
  if (section === 'items') return <Items parts={parts} />;
  if (section === 'dungeons') return <Dungeons parts={parts} />;
  if (section === 'discoveries') return <Discoveries parts={parts} />;
  if (section === 'leveling') return <Leveling parts={parts} />;
  if (section === 'map') return <Suspense fallback={<div className="map-view" />}><MapView parts={parts} /></Suspense>;
  return <Quests parts={parts} />;
}
function ViewStage() {
  const { section, parts } = useRoute();
  const [curr, setCurr] = useState(section);
  const [leave, setLeave] = useState<string | null>(null);
  const currRef = useRef(section);
  const snap = useRef<Record<string, string[]>>({ [section]: parts });
  snap.current[section] = parts;
  useEffect(() => {
    if (section === currRef.current) return;
    const from = currRef.current;
    currRef.current = section;
    setLeave(from);
    setCurr(section);
    const t = window.setTimeout(() => setLeave(null), 220);
    return () => clearTimeout(t);
  }, [section]);
  return (
    <>
      {leave && leave !== curr && (
        <div className="view-layer is-leave is-tab" aria-hidden>{leave === 'map' ? <div className="map-view map-ghost" /> : renderView(leave, snap.current[leave] || [])}</div>
      )}
      <div className={`view-layer${leave ? ' is-enter is-tab' : ''}`} key={curr}>
        {renderView(curr, parts)}
      </div>
    </>
  );
}
/** Finishes "Sign in with Wynncraft" on return (?code&state), then syncs the user's own profile.
 * On normal loads it re-checks the token (keeps it from idling out, and detects revocation). */
function useSignIn() {
  const { journal } = useData();
  const ran = useRef(false);
  // Popup flow: the Wynncraft window finished; sync the user's own profile while the sheet shows progress.
  useEffect(() => {
    const onResult = async (e: Event) => {
      const { ok } = (e as CustomEvent).detail || {};
      if (!ok) return;
      const p = primaryProfile(getAuth());
      const openSheet = () => dispatchEvent(new Event('wc-open-sync'));
      if (!p) { setFlow({ phase: 'idle' }); setAuthNotice('That Wynncraft account has no linked Minecraft player yet.'); openSheet(); return; }
      try { await syncOwn(p, journal); } catch (err: any) { setAuthNotice(err.message); }
      setFlow({ phase: 'done', via: 'popup', name: p.username });
      setTimeout(() => { setFlow({ phase: 'idle' }); openSheet(); }, 1000);
    };
    addEventListener('wc-signin-result', onResult);
    return () => removeEventListener('wc-signin-result', onResult);
  }, [journal]);
  useEffect(() => {
    if (ran.current || !journal.length) return; ran.current = true;
    const openSheet = () => dispatchEvent(new Event('wc-open-sync'));
    (async () => {
      const res = await handleCallback();
      if (res && !res.ok) { setFlow({ phase: 'idle' }); setAuthNotice(res.error); openSheet(); return; }
      if (res?.ok) {
        const p = primaryProfile(res.auth);
        if (!p) { setFlow({ phase: 'idle' }); setAuthNotice('That Wynncraft account has no linked Minecraft player yet.'); openSheet(); return; }
        setFlow({ phase: 'finishing', via: 'redirect', name: p.username });
        try { await syncOwn(p, journal); } catch (e: any) { setAuthNotice(e.message); }
        setFlow({ phase: 'done', via: 'redirect', name: p.username });
        openSheet(); // let them confirm or switch character
        return;
      }
      setFlow({ phase: 'idle' });
      const a = getAuth();
      if (a && !a.expired) {
        const fresh = await refreshIdentity().catch(() => null);
        const s = getState().sync;
        if (fresh && !fresh.expired && s && !s.own && isOwn(s, fresh.profiles)) setState(st => ({ sync: st.sync && { ...st.sync, own: true } }));
      }
    })();
  }, [journal.length]);
}
function Shell() {
  const { section } = useRoute();
  const [search, setSearch] = useState(false);
  useViewportLock();
  useSignIn();
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(s => !s); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  return (
    <div className="app-shell">
      <Header section={section} onSearch={() => setSearch(true)} compact={false} />
      <main>
        <div className="view-stage">
          <ViewStage />
        </div>
      </main>
      <BottomTabs section={section} />
      {search && <Search onClose={() => setSearch(false)} />}
      <Burst />
      <SignInFlow />
    </div>
  );
}
