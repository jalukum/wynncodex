import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { asset } from '../asset';
import { go, useStore, activeChar } from '../store';
import { cap } from '../util';
import Icon from '../components/Icon';
import Sheet from '../components/Modal';
import { classImg } from '../components/Sync';
import { fetchLive, getLive, liveReady, manualToken, setLive, type LiveCfg, type LivePlayer, type LiveResult } from '../live';
import { RELAY } from '../config';
import { useAuth } from '../auth';
import { SignInPanel, SignedInLine } from '../components/Account';

// World <-> image: the main-map render starts at world (x=-2560, z=-6144); 1 px = 1 block at Leaflet zoom 0.
const X0 = -2560, Z0 = -6144, W = 4608, H = 6144;
const CRS = L.extend({}, L.CRS.Simple, { transformation: new L.Transformation(1, -X0, 1, -Z0) });
const ll = (x: number, z: number) => L.latLng(z, x);
const BOUNDS = L.latLngBounds(ll(X0, Z0), ll(X0 + W, Z0 + H));
type MapData = { updated: string; cats: { id: string; label: string; on: boolean }[]; icons: string[]; m: [number, number, number, number, string][]; labels: [string, number, number, string, number][] };
const PREF = 'wynncodex.map';
type Pref = { cats: Record<string, boolean>; labels: boolean; view?: [number, number, number] };
const loadPref = (d: MapData): Pref => {
  let p: Partial<Pref> = {}; try { p = JSON.parse(localStorage.getItem(PREF) || '{}'); } catch {}
  return { cats: Object.fromEntries(d.cats.map(c => [c.id, p.cats?.[c.id] ?? c.on])), labels: p.labels ?? true, view: p.view };
};
const savePref = (p: Pref) => localStorage.setItem(PREF, JSON.stringify(p));
const POLL = () => (window as any).__wcPoll || 15000; // test hook: audit shortens the interval
const KIND_LABEL = { me: 'You', party: 'Party', friend: 'Friend', guild: 'Guild' } as const;
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export default function MapView({ parts }: { parts: string[] }) {
  const [data, setData] = useState<MapData | null>(null);
  useEffect(() => { fetch(asset('data/map.json')).then(r => r.json()).then(setData); }, []);
  if (!data) return <div className="map-view"><div className="map-loading t-meta">Unrolling the map…</div></div>;
  return <MapInner data={data} parts={parts} />;
}

function MapInner({ data, parts }: { data: MapData; parts: string[] }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [pref, setPref] = useState<Pref>(() => loadPref(data));
  const prefRef = useRef(pref); prefRef.current = pref;
  const [sheet, setSheet] = useState<'' | 'filters' | 'people' | 'live'>(parts[0] === 'live' ? 'live' : '');
  const [cfg, setCfg] = useState<LiveCfg>(getLive);
  const [live, setLiveRes] = useState<LiveResult | null>(null);
  const [zoom, setZoom] = useState(-2);
  const char = useStore(activeChar); const username = useStore(s => s.sync?.username); const auth = useAuth();
  const players = live?.players || [];
  const me = players.find(p => p.kind === 'me');

  useEffect(() => { if (parts[0] === 'live') setSheet('live'); }, [parts[0]]);
  const closeSheet = () => { setSheet(''); if (location.hash.startsWith('#/map/live')) location.replace('#/map'); };
  useEffect(() => { const f = () => setCfg(c => { const n = getLive(); return n.token === c.token && n.source === c.source ? c : n; }); addEventListener('wc-live', f); addEventListener('wc-auth', f); return () => { removeEventListener('wc-live', f); removeEventListener('wc-auth', f); }; }, []);

  // ---- map setup (once) ----
  useEffect(() => {
    if (!el.current) return;
    const phone = matchMedia('(max-width: 639px)').matches;
    const map = L.map(el.current, {
      crs: CRS, minZoom: -4, maxZoom: 3, zoomSnap: 0.25, zoomDelta: 0.5, wheelPxPerZoomLevel: 90,
      maxBounds: BOUNDS.pad(0.15), maxBoundsViscosity: 0.85, zoomControl: false, attributionControl: true,
      inertia: true, inertiaDeceleration: 2600, bounceAtZoomLimits: false, fadeAnimation: true, zoomAnimation: true,
    });
    map.attributionControl.setPrefix(false).addAttribution('Map render: Wynntils · Markers: Wynncraft');
    L.tileLayer(asset('map/tiles/{z}/{x}/{y}.webp'), {
      tileSize: 256, minZoom: -4, maxZoom: 3, minNativeZoom: -4, maxNativeZoom: 0, zoomOffset: 4,
      bounds: BOUNDS, noWrap: true, keepBuffer: 3, updateWhenIdle: false, className: 'map-tiles',
    }).addTo(map);
    const v = prefRef.current.view;
    if (v) map.setView(ll(v[0], v[1]), v[2], { animate: false });
    else map.setView(ll(120, -1560), phone ? -2 : -1.5, { animate: false });
    const onZoom = () => { setZoom(map.getZoom()); el.current?.classList.toggle('is-close', map.getZoom() > 0.01); };
    map.on('zoomend', onZoom); onZoom();
    map.on('moveend', () => { const c = map.getCenter(); savePref({ ...prefRef.current, view: [Math.round(c.lng), Math.round(c.lat), map.getZoom()] }); });
    mapRef.current = map;
    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false })); ro.observe(el.current);
    return () => { ro.disconnect(); map.remove(); mapRef.current = null; };
  }, []);

  // ---- markers + labels with viewport culling ----
  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    const group = L.layerGroup().addTo(map); const labels = L.layerGroup().addTo(map);
    const cache = new Map<number, L.Marker>(); const lcache = new Map<number, L.Marker>();
    const icons = data.icons.map(f => L.divIcon({ className: 'mk', iconSize: [26, 26], iconAnchor: [13, 13], html: `<img src="${asset('map/icons/' + f)}" width="18" height="18" alt="" draggable="false">` }));
    const draw = () => {
      const z = map.getZoom(); const b = map.getBounds().pad(0.25); const p = prefRef.current;
      const wantM = new Set<number>();
      if (z >= -2.5) data.m.forEach((m, i) => { if (p.cats[data.cats[m[2]].id] && b.contains(ll(m[0], m[1]))) wantM.add(i); });
      for (const [i, mk] of cache) if (!wantM.has(i)) { group.removeLayer(mk); cache.delete(i); }
      for (const i of wantM) if (!cache.has(i)) {
        const m = data.m[i]; const cat = data.cats[m[2]];
        const mk = L.marker(ll(m[0], m[1]), { icon: icons[m[3]], keyboard: false, riseOnHover: true });
        mk.on('click', () => L.popup({ closeButton: false, offset: [0, -8], autoPanPadding: [16, 16], className: 'map-pop' })
          .setLatLng(ll(m[0], m[1])).setContent(`<b>${esc(m[4])}</b><span>${esc(cat.label)} · ${m[0]}, ${m[1]}</span>`).openOn(map));
        group.addLayer(mk); cache.set(i, mk);
      }
      const wantL = new Set<number>();
      if (p.labels) data.labels.forEach((l, i) => {
        const tier = l[4]; const show = tier === 0 ? z <= -1.5 : tier === 1 ? z >= -3.5 : z >= -1;
        if (show && b.contains(ll(l[1], l[2]))) wantL.add(i);
      });
      for (const [i, mk] of lcache) if (!wantL.has(i)) { labels.removeLayer(mk); lcache.delete(i); }
      for (const i of wantL) if (!lcache.has(i)) {
        const l = data.labels[i];
        const mk = L.marker(ll(l[1], l[2]), { interactive: false, keyboard: false, icon: L.divIcon({ className: `map-label t${l[4]}`, iconSize: [0, 0], html: `<span>${esc(l[0])}${l[3] && l[4] === 1 ? `<em>Lv. ${esc(l[3])}</em>` : ''}</span>` }) });
        labels.addLayer(mk); lcache.set(i, mk);
      }
    };
    draw(); map.on('moveend zoomend', draw);
    (map as any)._wcRedraw = draw;
    return () => { map.off('moveend zoomend', draw); group.remove(); labels.remove(); };
  }, [data]);
  useEffect(() => { savePref(pref); (mapRef.current as any)?._wcRedraw?.(); }, [pref]);

  // ---- live polling: only while this tab is mounted and the page is visible ----
  useEffect(() => {
    if (!liveReady(cfg)) { setLiveRes(null); return; }
    let timer = 0; let ctl: AbortController | null = null; let alive = true;
    const tick = async () => {
      clearTimeout(timer);
      if (document.visibilityState !== 'visible') return;
      ctl?.abort(); ctl = new AbortController();
      setLiveRes(r => r ? { ...r, state: r.state === 'ok' ? 'ok' : 'loading' } : { state: 'loading', msg: 'Connecting…', players: [], at: Date.now() });
      try { const r = await fetchLive(cfg, ctl.signal); if (alive) setLiveRes(r); } catch { /* aborted */ }
      if (alive && document.visibilityState === 'visible') timer = window.setTimeout(tick, POLL());
    };
    const vis = () => { if (document.visibilityState === 'visible') tick(); else { clearTimeout(timer); ctl?.abort(); } };
    tick(); document.addEventListener('visibilitychange', vis);
    return () => { alive = false; clearTimeout(timer); ctl?.abort(); document.removeEventListener('visibilitychange', vis); };
  }, [cfg.relay, cfg.token]);

  // ---- player markers with smooth interpolation between polls ----
  const pm = useRef(new Map<string, { mk: L.Marker; from: L.LatLng; to: L.LatLng; t0: number; key: string }>());
  const raf = useRef(0);
  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    const now = performance.now(); const seen = new Set<string>();
    for (const p of players) {
      seen.add(p.uuid);
      const to = ll(p.x, p.z);
      const cls = p.kind === 'me' ? (p.cls || (username && p.name.toLowerCase() === username.toLowerCase() ? char?.type : undefined)) : p.cls;
      const key = `${p.kind}|${p.name}|${cls || ''}`;
      const html = `<i class="pd-dot"></i><span class="pd-name">${cls ? `<img src="${classImg(cls)}" width="14" height="14" alt="">` : ''}${esc(p.name)}${p.kind === 'me' && cls ? `<em>${esc(cap(cls))}</em>` : ''}</span>`;
      const icon = L.divIcon({ className: `pd pd-${p.kind}`, iconSize: [0, 0], html });
      const cur = pm.current.get(p.uuid);
      if (!cur) {
        const mk = L.marker(to, { icon, zIndexOffset: p.kind === 'me' ? 2000 : 1000, keyboard: false, interactive: false }).addTo(map);
        pm.current.set(p.uuid, { mk, from: to, to, t0: now, key });
      } else {
        if (cur.key !== key) { cur.mk.setIcon(icon); cur.key = key; }
        cur.from = cur.mk.getLatLng(); cur.to = to; cur.t0 = now;
      }
    }
    for (const [id, v] of pm.current) if (!seen.has(id)) { v.mk.remove(); pm.current.delete(id); }
    const D = 1400; const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const step = () => {
      const t = performance.now(); let more = false;
      for (const v of pm.current.values()) {
        const k = Math.min(1, (t - v.t0) / D); if (k < 1) more = true;
        const e = ease(k); v.mk.setLatLng(L.latLng(v.from.lat + (v.to.lat - v.from.lat) * e, v.from.lng + (v.to.lng - v.from.lng) * e));
      }
      raf.current = more ? requestAnimationFrame(step) : 0;
    };
    cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [live]);
  useEffect(() => () => { for (const v of pm.current.values()) v.mk.remove(); pm.current.clear(); }, []);

  const centerOn = (p: LivePlayer) => { const m = mapRef.current; if (!m) return; m.flyTo(ll(p.x, p.z), Math.max(m.getZoom(), 0), { duration: .6 }); setSheet(''); };
  const locate = () => { if (me) centerOn(me); else if (!liveReady(cfg)) setSheet('live'); else setLiveRes(r => r ? { ...r } : r); };
  const zoomBy = (d: number) => mapRef.current?.zoomIn(d);
  const status = !liveReady(cfg) ? null : live;
  const counts = useMemo(() => data.cats.map((_, i) => data.m.filter(m => m[2] === i).length), [data]);
  const others = players.filter(p => p.kind !== 'me').length;

  return (
    <div className="map-view" data-zoom={zoom}>
      <div ref={el} className="map-canvas" aria-label="Wynncraft map" />
      <div className="map-ctl map-ctl-r">
        <button className="btn nav-btn map-btn" aria-label="Map filters" onClick={() => setSheet('filters')}><Icon n="filter" s={17} /></button>
        <button className="btn nav-btn map-btn" aria-label="Players" data-on={!!status && status.state === 'ok'} onClick={() => setSheet(liveReady(cfg) ? 'people' : 'live')}><Icon n="users" s={17} />{others > 0 && <b className="map-count">{others}</b>}</button>
        <button className="btn nav-btn map-btn" aria-label="Locate me" data-on={!!me} onClick={locate}><Icon n="locate" s={17} /></button>
        <span className="map-zoom">
          <button className="btn nav-btn map-btn" aria-label="Zoom in" onClick={() => zoomBy(.5)}><Icon n="plus" s={17} /></button>
          <button className="btn nav-btn map-btn" aria-label="Zoom out" onClick={() => mapRef.current?.zoomOut(.5)}><Icon n="minus" s={17} /></button>
        </span>
      </div>
      <button className="map-status" data-state={status?.state || 'off'} onClick={() => setSheet(liveReady(cfg) ? (status?.state === 'ok' ? 'people' : 'live') : 'live')}>
        <i aria-hidden />{status ? status.msg : auth?.expired ? 'Sign-in expired' : 'Sign in for live position'}
      </button>
      {sheet === 'filters' && <FilterSheet data={data} counts={counts} pref={pref} onChange={setPref} onClose={closeSheet} />}
      {sheet === 'people' && <PeopleSheet live={status} players={players} onCenter={centerOn} onSettings={() => setSheet('live')} onClose={closeSheet} />}
      {sheet === 'live' && <LiveSheet cfg={cfg} live={status} onClose={closeSheet} />}
    </div>
  );
}

function FilterSheet({ data, counts, pref, onChange, onClose }: { data: MapData; counts: number[]; pref: Pref; onChange: (p: Pref) => void; onClose: () => void }) {
  const all = data.cats.every(c => pref.cats[c.id]);
  return (
    <Sheet label="Map filters" width={440} onClose={onClose} flush>
      <div className="sheet-head"><h2 className="t-page !text-[1.125rem] flex-1">Map markers</h2><button className="btn btn-ghost !p-1.5" onClick={onClose} aria-label="Close"><Icon n="x" s={16} /></button></div>
      <div className="sheet-body">
        <div className="opt-grid map-cats" style={{ ['--oc' as any]: 2 }}>
          {data.cats.map((c, i) => {
            const ic = data.icons[data.m.find(m => m[2] === i)?.[3] ?? 0];
            return <button key={c.id} className="opt map-cat" data-cat={c.id} data-on={!!pref.cats[c.id]} onClick={() => onChange({ ...pref, cats: { ...pref.cats, [c.id]: !pref.cats[c.id] } })}>
              <img src={asset('map/icons/' + ic)} width={18} height={18} alt="" /><span>{c.label}</span><small>{counts[i]}</small>
            </button>;
          })}
          <button className="opt map-cat" data-cat="labels" data-on={pref.labels} onClick={() => onChange({ ...pref, labels: !pref.labels })}><Icon n="pin" s={16} /><span>Place names</span><small>{data.labels.length}</small></button>
        </div>
      </div>
      <div className="sheet-foot">
        <button className="btn" onClick={() => onChange({ ...pref, cats: Object.fromEntries(data.cats.map(c => [c.id, !all])) })}>{all ? 'Hide all' : 'Show all'}</button>
        <button className="btn btn-gold" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}

function PeopleSheet({ live, players, onCenter, onSettings, onClose }: { live: LiveResult | null; players: LivePlayer[]; onCenter: (p: LivePlayer) => void; onSettings: () => void; onClose: () => void }) {
  const order = { me: 0, party: 1, friend: 2, guild: 3 } as const;
  const list = [...players].sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name));
  return (
    <Sheet label="Players on your world" width={420} onClose={onClose} flush>
      <div className="sheet-head"><h2 className="t-page !text-[1.125rem] flex-1">{live?.server ? `On ${live.server}` : 'Players'}</h2><button className="btn btn-ghost !p-1.5" onClick={onClose} aria-label="Close"><Icon n="x" s={16} /></button></div>
      <div className="sheet-body people-list">
        {list.length === 0 && <p className="t-meta live-msg" data-state={live?.state || 'off'}>{live?.state === 'offline' ? 'You’re not online on Wynncraft right now. Positions show up once you join a world.' : live?.msg || 'No players yet.'}</p>}
        {list.map(p => (
          <button key={p.uuid} className="row people-row" onClick={() => onCenter(p)}>
            <i className={`pd-swatch pd-${p.kind}`} aria-hidden />
            <span className="people-name t-ell">{p.name}</span>
            <span className="t-meta">{KIND_LABEL[p.kind]}</span>
            <span className="row-trail t-meta tabular-nums">{Math.round(p.x)}, {Math.round(p.z)}<Icon n="locate" s={15} /></span>
          </button>
        ))}
      </div>
      <div className="sheet-foot">
        <button className="btn" onClick={onSettings}>Live settings</button>
        <button className="btn btn-gold" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}

function LiveSheet({ cfg, live, onClose }: { cfg: LiveCfg; live: LiveResult | null; onClose: () => void }) {
  const auth = useAuth(); const signed = !!auth && !auth.expired;
  const [token, setToken] = useState(manualToken);
  const [busy, setBusy] = useState(false); const [res, setRes] = useState<LiveResult | null>(null);
  const save = async () => {
    if (!token.trim()) return;
    setBusy(true); const c: LiveCfg = { relay: RELAY, token: token.trim(), source: 'manual' };
    const r = await fetchLive(c).catch(() => null); setRes(r); setBusy(false);
    if (r && (r.state === 'ok' || r.state === 'offline')) { setLive(c.token); if (r.state === 'ok') onClose(); }
  };
  const msg = (r: LiveResult | null) => !r ? null : r.state === 'offline' ? 'Connected. You’re not online right now; your dot appears once you join a world.' : r.msg;
  const advanced = (
    <form className="live-form" onSubmit={e => { e.preventDefault(); save(); }}>
      <label className="t-label" htmlFor="live-token">Personal API token</label>
      <input id="live-token" className="input" type="password" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="From the Wynncraft Account Dashboard" value={token} onChange={e => setToken(e.target.value)} />
      {res && <p className="live-msg t-meta" data-state={res.state}>{msg(res)}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn flex-1 justify-center" disabled={!manualToken() && !token} onClick={() => { setLive(null); setToken(''); setRes(null); }}>Clear</button>
        <button type="submit" className="btn flex-1 justify-center" disabled={busy || !token.trim()}>{busy ? 'Testing…' : 'Save & test'}</button>
      </div>
    </form>
  );
  return (
    <Sheet label="Live tracking" width={460} onClose={onClose} flush>
      <div className="sheet-head"><h2 className="t-page !text-[1.125rem] flex-1">Live tracking</h2><button className="btn btn-ghost !p-1.5" onClick={onClose} aria-label="Close"><Icon n="x" s={16} /></button></div>
      <div className="sheet-body live-form">
        <p className="t-meta">Shows you, your party, friends and guild on your world, refreshed every 15s while the map is open.</p>
        {signed ? <>
          {live && <p className="live-msg t-meta" data-state={live.state}>{msg(live)}</p>}
          <SignedInLine />
        </> : <>
          {cfg.source === 'manual' && live && <p className="live-msg t-meta" data-state={live.state}>Using your personal token · {msg(live)}</p>}
          <SignInPanel returnTo="#/map" blurb="Wynncraft asks what to share. Your sign-in stays on this device and is never in backups." secondary={advanced} secondaryLabel="Advanced: use a personal API token" />
        </>}
      </div>
      <div className="sheet-foot">
        <button className="btn btn-gold" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}
export const openLiveSettings = () => go('/map/live');
