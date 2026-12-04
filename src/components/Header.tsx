import { asset } from '../asset';
import { resetKeyboardLock } from '../viewport';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { activeChar, go, setState, useStore } from '../store';
import { useData, useQuestDone } from '../data';
import { cap } from '../util';
import EmeraldConverter from './Emerald';
import Ico, { type IcoName } from './Ico';
import Icon from './Icon';
import Settings from './Settings';
import Sheet from './Modal';
import SyncModal, { classImg, isOwn } from './Sync';
import { useAuth } from '../auth';
export const TABS: { id: string; label: string; short: string; icon: IcoName }[] = [
  { id: 'quests', label: 'Quests', short: 'Quests', icon: 'quest' },
  { id: 'items', label: 'Items & Builds', short: 'Items', icon: 'items' },
  { id: 'dungeons', label: 'Dungeons & Raids', short: 'Dungeons', icon: 'dungeon' },
  { id: 'discoveries', label: 'Discoveries', short: 'Secrets', icon: 'discovery' },
  { id: 'leveling', label: 'Leveling', short: 'Leveling', icon: 'leveling' },
  { id: 'map', label: 'Map', short: 'Map', icon: 'map' },
];

function useTabIndicator(section: string) {
  const ref = useRef<HTMLElement>(null);
  const [box, setBox] = useState({ x: 0, y: 0, w: 0, h: 0, ready: false });
  useLayoutEffect(() => {
    const measure = () => {
      const nav = ref.current;
      const on = nav?.querySelector<HTMLElement>('[data-on="true"]');
      if (!nav || !on) return;
      const nr = nav.getBoundingClientRect();
      const r = on.getBoundingClientRect();
      setBox({ x: r.left - nr.left, y: r.top - nr.top, w: r.width, h: r.height, ready: true });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (ref.current) ro.observe(ref.current);
    addEventListener('resize', measure);
    return () => { ro.disconnect(); removeEventListener('resize', measure); };
  }, [section]);
  const style: CSSProperties = { ['--tx' as string]: `${box.x}px`, ['--ty' as string]: `${box.y}px`, ['--tw' as string]: `${box.w}px`, ['--th' as string]: `${box.h}px` };
  return { ref, style, ready: box.ready };
}

export default function Header({ section, onSearch, compact }: { section: string; onSearch: () => void; compact: boolean }) {
  const theme = useStore(s => s.theme); const char = useStore(activeChar); const sync = useStore(s => s.sync); const auth = useAuth();
  const profRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState(false); const [pop, setPop] = useState<'' | 'em' | 'set'>(''); const [syncOpen, setSyncOpen] = useState(false);
  const [check, setCheck] = useState(0);
  const desk = useTabIndicator(section);
  useEffect(() => { const f = () => setCheck(Date.now()); addEventListener('wc-check', f); return () => removeEventListener('wc-check', f); }, []);
  useEffect(() => { if (!check) return; const t = setTimeout(() => setCheck(0), 1000); return () => clearTimeout(t); }, [check]);
  const { quests } = useData(); const done = useQuestDone(); const n = quests.filter(done).length;
  const img = useRef<HTMLDivElement>(null);
  const openSync = (e?: { preventDefault?: () => void; stopPropagation?: () => void }) => {
    e?.preventDefault?.(); e?.stopPropagation?.();
    resetKeyboardLock();
    setSyncOpen(true);
  };
  useEffect(() => { addEventListener('wc-open-sync', openSync); return () => removeEventListener('wc-open-sync', openSync); }, []);
  useEffect(() => {
    const el = img.current; if (!el) return;
    const move = (e: MouseEvent) => {
      if (matchMedia('(max-width: 1023px), (prefers-reduced-motion: reduce)').matches) return;
      const x = (e.clientX / innerWidth - .5) * 10;
      const y = (e.clientY / innerHeight - .5) * 8;
      el.style.transform = `translate(${x}px, ${y}px) scale(1.05)`;
    };
    addEventListener('mousemove', move);
    return () => removeEventListener('mousemove', move);
  }, []);
  return (
    <>
      <header className="hero hidden lg:block">
        <div ref={img} className="hero-img" style={{ backgroundImage: 'url(' + asset('assets/banner-detlas.jpg') + ')' }} />
        <div className="hero-scrim" />
        <div className="relative max-w-[1440px] mx-auto px-5 lg:px-10 pt-4 pb-4 lg:pt-5 lg:pb-5 flex items-end justify-between gap-6">
          <div className="flex items-center gap-4 lg:gap-6 min-w-0">
            <img className="brand-logo brand-logo-lg" alt="Wynncraft" width={138} height={48}
              src={asset('assets/logo-96.png')}
              srcSet={`${asset('assets/logo-96.png')} 1x, ${asset('assets/logo-192.png')} 2x`} />
            <div className="hidden sm:block min-w-0 border-l border-[var(--goldline)] pl-5">
              <div className="font-pixel text-[1.45rem] lg:text-[1.7rem] text-[#f6e3ae] leading-tight">Adventure Journal</div>
              <div className="text-[12px] text-[#d9d1bb]/85 mt-0.5">Quests, gear, dungeons & secrets of the Wynn realm</div>
            </div>
          </div>
          <div className="hidden md:flex items-center gap-6 text-[#e9dfc4]">
            <Stat v={`${n}/${quests.length}`} l="Quests done" />
            <Stat v={char ? String(char.level) : '—'} l={char ? cap(char.type.toLowerCase()) + ' level' : 'No character'} />
          </div>
        </div>
      </header>
      <nav className="navbar">
        <div className="max-w-[1440px] mx-auto px-4 lg:px-10 flex items-center gap-2 lg:gap-7 h-12 lg:h-14">
          <a href="#/quests" className="brand-mark lg:hidden flex items-center mr-auto min-w-0">
            <img className="brand-logo brand-logo-sm" alt="Wynncraft" width={92} height={32}
              src={asset('assets/logo-32.png')}
              srcSet={`${asset('assets/logo-32.png')} 1x, ${asset('assets/logo-64.png')} 2x, ${asset('assets/logo-96.png')} 3x`} />
          </a>
          <div className="hidden lg:flex items-center gap-7 mr-auto h-full tab-row" ref={desk.ref as RefObject<HTMLDivElement>}>
            <i className="tab-ind tab-ind-line" data-ready={desk.ready || undefined} style={desk.style} aria-hidden />
            {TABS.map(t => <a key={t.id} href={`#/${t.id}`} className="tab h-full" data-on={section === t.id}><Ico n={t.icon} s={24} />{t.label}</a>)}
          </div>
          <button onClick={onSearch} className="btn nav-btn text-[var(--ink2)]" aria-label="Search"><Icon n="search" s={16} /><span className="hidden xl:inline font-medium">Search</span><kbd className="hidden lg:inline">Ctrl K</kbd></button>
          <button ref={profRef} className={`btn nav-btn prof-btn${char ? ' is-on' : ''}`} onClick={openSync} aria-label={char ? (sync?.username || 'Profile') : 'Sync'}>
            {char
              ? <><img src={classImg(char.type)} className="nav-btn-ico pixel" alt="" /><span className="max-w-[64px] min-[400px]:max-w-[90px] truncate">{sync?.username}</span><span className="text-[var(--gold)] font-semibold text-sm leading-none tabular-nums">{char.level}</span><i className="prof-dot" data-state={auth?.expired ? 'expired' : auth && isOwn(sync, auth.profiles) ? 'auth' : 'public'} aria-hidden /></>
              : <Icon n="user" s={16} />}
            {check ? <span key={check} className="prof-check" aria-hidden><Icon n="check" s={11} /></span> : null}
          </button>
          <div className="relative">
            <button className="btn nav-btn" aria-label="More" aria-expanded={menu} onClick={() => { setMenu(m => !m); setPop(''); }}><Icon n="dots" s={17} /></button>
            {menu && (
              <div className="panel p-1.5 w-56 max-w-[calc(100vw-1.5rem)] !absolute right-0 top-11 z-50 pop-in" onClick={e => e.stopPropagation()}>
                <button className="qrow !py-2" onClick={() => { setPop('em'); setMenu(false); }}><Ico n="emerald" s={20} />Emerald converter</button>
                <button className="qrow !py-2" onClick={() => { setState(s => ({ theme: s.theme === 'dark' ? 'parchment' : 'dark' })); setMenu(false); }}><Ico n="theme" s={20} />{theme === 'dark' ? 'Parchment theme' : 'Tavern Dark theme'}</button>
                <button className="qrow !py-2" onClick={() => { go('/map/live'); setMenu(false); }}><Ico n="map" s={20} />Live tracking</button>
                <button className="qrow !py-2" onClick={() => { setPop('set'); setMenu(false); }}><Ico n="settings" s={20} />Backup & settings</button>
              </div>
            )}
          </div>
        </div>
      </nav>
      {menu && <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />}
      {syncOpen && <SyncModal onClose={() => setSyncOpen(false)} />}
      {pop === 'em' && <Sheet label="Emerald converter" width={380} onClose={() => setPop('')}><EmeraldConverter onClose={() => setPop('')} /></Sheet>}
      {pop === 'set' && <Sheet label="Journal storage" width={340} onClose={() => setPop('')}><Settings onClose={() => setPop('')} /></Sheet>}
    </>
  );
}
const Stat = ({ v, l }: { v: string; l: string }) => <div className="text-right"><div className="font-semibold text-[1.5rem] text-[#f3d688] leading-none tabular-nums">{v}</div><div className="text-[11px] uppercase tracking-[.16em] mt-1 opacity-80">{l}</div></div>;
export function BottomTabs({ section }: { section: string }) {
  const tabs = useTabIndicator(section);
  return (
    <nav className="bottom-tabs lg:hidden" ref={tabs.ref as RefObject<HTMLElement>}>
      <i className="tab-ind tab-ind-pill" data-ready={tabs.ready || undefined} style={tabs.style} aria-hidden />
      {TABS.map(t => <a key={t.id} href={`#/${t.id}`} data-on={section === t.id}><Ico n={t.icon} s={26} />{t.short}</a>)}
    </nav>
  );
}
export const goQuest = (title: string) => go(`/quests/${encodeURIComponent(title.replace(/ /g, '_'))}`);
