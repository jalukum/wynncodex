import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { asset } from '../asset';
import { useData } from '../data';
import { activeChar, back, enc, equipSlot, gearOf, go, setGear, useJSON, useStore } from '../store';
import type { Character, Item } from '../types';
import { cap, RARITY, norm, toast } from '../util';
import { useAuth } from '../auth';
import Icon from '../components/Icon';
import Sheet from '../components/Modal';
import { Browse, Detail, ListRow, PageHeader, Tile, Tiles } from '../components/Hub';
import { classImg, classKey, refreshBuild } from '../components/Sync';
import { ELEM, ELEM_SYM, ItemCard, ItemIcon, SLOTS } from './Items';
import { EL_SKILL, ELEMENTS, elementsFor, isGear, rank, SKILL_EL, SKILL_SHORT, SKILLS, totals, unmet, weaponOf, type Suggestion } from '../build';
import { idLabel } from '../util';

const CLASSES = ['warrior', 'archer', 'mage', 'assassin', 'shaman'];
const openSync = () => dispatchEvent(new Event('wc-open-sync'));
type Seg = [string, string | null, 0 | 1];
type Node = { n: string; c: string; x: number; y: number; p: number; ap: number; a: string | null; rq: string | null; ra: [string, number] | null; lk: string[]; d: Seg[][]; gx: number; gy: number };
type Tree = { cls: string; archetypes: { id: string; n: string; c: string; d: string }[]; nodes: Record<string, Node>; conn: [number, number, string, string[]][]; rows: number };
type Build = { id: string; cls: string; kind: 'leveling' | 'endgame' | 'idea'; title: string; archetype?: string | null; level: number; by: string; date?: string; dated?: boolean; source: string; url: string; builder?: string; note?: string; items?: Record<string, string>; powders?: Record<string, string>; mythic?: string; variants?: string[]; uses?: string; notes?: string[] };

function useChar() {
  const char = useStore(activeChar); const sync = useStore(s => s.sync);
  const cls = char ? classKey(char.type) : undefined;
  return { char, sync, cls };
}
function useGearItems() {
  const { items, loadItems } = useData(); useEffect(loadItems, []);
  const gear = useStore(gearOf);
  const byName = useMemo(() => new Map((items || []).filter(isGear).map(i => [i.n, i])), [items]);
  const eq = SLOTS.map(s => ({ ...s, item: gear[s.k] ? byName.get(gear[s.k]) : undefined }));
  return { items, byName, gear, eq };
}
const charLabel = (c?: Character) => (c ? `${cap(c.type.toLowerCase())} Lv ${c.level}` : 'No character');

export default function CharacterView({ parts }: { parts: string[] }) {
  const sub = parts[0];
  if (sub === 'tree') return <TreePage />;
  if (sub === 'gear') return <GearPage />;
  if (sub === 'up') return <UpgradesPage />;
  if (sub === 'builds') return <BuildsPage cls={parts[1]} id={parts[2]} />;
  return <CharHub />;
}

/* ---------------- Hub ---------------- */
function SkillBars({ sp }: { sp?: Record<string, number> }) {
  if (!sp) return <p className="t-meta">Skill points are hidden or not synced yet.</p>;
  return (
    <div className="sp-grid" aria-label="Skill points">
      {SKILLS.map(s => { const n = sp[s] || 0; const el = SKILL_EL[s]; return (
        <div key={s} className="sp" style={{ ['--el' as any]: ELEM[el] }} title={cap(s)}>
          <span className="sp-top"><b style={{ color: ELEM[el] }}>{ELEM_SYM[el]}</b><em>{n}</em></span>
          <span className="sp-bar"><i style={{ width: `${Math.min(100, (n / 150) * 100)}%` }} /></span>
          <span className="sp-lab">{SKILL_SHORT[s]}</span>
        </div>
      ); })}
    </div>
  );
}
function CharHub() {
  const { char, sync, cls } = useChar(); const auth = useAuth();
  const { eq } = useGearItems();
  const builds = useJSON<{ builds: Build[] }>(asset('data/builds.json'));
  const [busy, setBusy] = useState(false);
  const ab = char?.abilities;
  const sync1 = async () => { setBusy(true); try { await refreshBuild(); toast('Skill points and ability tree synced'); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  // Old journals: fetch the tree once if this character never had it.
  useEffect(() => { if (char && !char.abilities && sync) refreshBuild().catch(() => {}); }, [char?.id]);
  const nEq = eq.filter(e => e.item).length;
  const nB = builds?.builds.filter(b => !cls || b.cls === cls).length;
  return (
    <div className="page hub-page">
      <PageHeader onBack={() => back('/items')} title="My build" sub={sync ? `${sync.username} · ${charLabel(char)}` : 'Gear and builds work without a profile'}
        right={sync ? <button className="btn" onClick={sync1} disabled={busy} aria-label="Sync skill points and ability tree"><Icon n="refresh" s={15} className={busy ? 'animate-spin' : ''} />Sync</button> : undefined} />
      <div className="who panel char-card">
        {char ? <img src={classImg(char.type)} className="w-9 h-11 object-contain object-top pixel shrink-0" alt="" /> : <Icon n="user" s={28} />}
        <div className="min-w-0 flex-1 grid gap-1.5">
          {char ? <SkillBars sp={char.skillPoints} /> : <>
            <div className="t-tile">No character linked</div>
            <p className="t-meta">{auth && !auth.expired ? 'Pick your character to sync skill points and ability tree.' : 'Sign in with Wynncraft to sync skill points and your ability tree.'}</p>
          </>}
        </div>
        {!char && <button className="btn btn-gold shrink-0" onClick={openSync}>{auth && !auth.expired ? 'Pick' : 'Sign in'}</button>}
      </div>
      <Tiles cols={2} dcols={2}>
        <Tile icon={<img src={asset('assets/ico-leveling.png')} alt="" />} title="Ability tree" meta={!char ? 'Browse class trees' : !ab ? 'Not synced yet' : ab.hidden ? 'Hidden by privacy settings' : `${ab.ids.length} abilities unlocked`} onClick={() => go('/items/me/tree')} />
        <Tile icon={<img src={asset('assets/ico-t-chestplate.png')} alt="" />} title="Gear" meta={`${nEq}/9 equipped`} progress={nEq / 9} onClick={() => go('/items/me/gear')} />
        <Tile icon={<img src={asset('assets/ico-t-ring.png')} alt="" />} title="Upgrades" meta={char ? 'Next-best item per slot' : 'Link a character first'} onClick={() => go('/items/me/up')} />
        <Tile icon={<img src={asset(`assets/ico-t-${weaponOf(cls) || 'bow'}.png`)} alt="" />} title="Builds" meta={nB != null ? `${nB} curated${cls ? ` for ${cap(cls)}` : ''}` : 'Loading…'} onClick={() => go(`/items/me/builds${cls ? `/${cls}` : ''}`)} />
      </Tiles>
    </div>
  );
}

/* ---------------- Ability tree ---------------- */
const treeCache = new Map<string, Tree>();
function useTreeJSON(cls: string) {
  const [t, setT] = useState<Tree | null>(treeCache.get(cls) || null);
  useEffect(() => { const hit = treeCache.get(cls); if (hit) { setT(hit); return; } let live = true; fetch(asset(`data/abilities/${cls}.json`)).then(r => r.json()).then((d: Tree) => { treeCache.set(cls, d); if (live) setT(d); }); return () => { live = false; }; }, [cls]);
  return t;
}
const DIRS: Record<string, [number, number]> = { up: [50, 0], down: [50, 100], left: [0, 50], right: [100, 50] };
function Segs({ segs }: { segs: Seg[] }) {
  return <>{segs.map(([t, c, b], k) => <span key={k} style={{ color: c || undefined, fontWeight: b ? 700 : undefined }}>{t}</span>)}</>;
}
function TreePage() {
  const { char, cls: myCls } = useChar();
  const [pick, setPick] = useState<string | undefined>();
  const cls = pick || myCls || 'warrior';
  const tree = useTreeJSON(cls);
  const t = tree?.cls === cls ? tree : null;
  const [view, setView] = useState<'tree' | 'list'>('tree');
  const [open, setOpen] = useState<string | null>(null);
  const mine = cls === myCls ? char?.abilities : undefined;
  const on = useMemo(() => new Set(mine?.ids || []), [mine]);
  const lit = useMemo(() => new Set(mine?.links || []), [mine]);
  const ap = t ? [...on].reduce((n, k) => n + (t.nodes[k]?.ap || 0), 0) : 0;
  const archCount = (a: string) => (t ? [...on].filter(k => t.nodes[k]?.a === a).length : 0);
  const sub = !t ? 'Loading…' : mine?.hidden ? 'Hidden by this player’s privacy settings' : mine ? `${on.size} abilities · ${ap} AP spent` : cls === myCls ? 'Not synced yet' : `${cap(cls)} tree (not your character)`;
  const node = open && t ? t.nodes[open] : null;
  const list = t ? Object.entries(t.nodes).sort((a, b) => a[1].gy - b[1].gy || a[1].gx - b[1].gx) : [];
  const groups = t ? [...t.archetypes.map(a => ({ k: a.id, n: a.n, c: a.c })), { k: '', n: 'Core & shared', c: 'var(--ink2)' }] : [];
  return (
    <div className="page">
      <div className="pane pane-list tree-page">
        <PageHeader onBack={() => back('/items/me')} title={`${cap(cls)} ability tree`} sub={sub} />
        <div className="tree-tools">
          <div className="seg" role="tablist">{(['tree', 'list'] as const).map(v => <button key={v} data-on={view === v} onClick={() => setView(v)}>{v === 'tree' ? 'Tree' : 'By archetype'}</button>)}</div>
          {(!myCls || pick) && <div className="seg">{CLASSES.map(c => <button key={c} data-on={cls === c} onClick={() => setPick(c === myCls ? undefined : c)} aria-label={cap(c)}><img src={asset(`assets/class-${c}.png`)} className="pixel h-4 w-4 object-contain object-top" alt="" /></button>)}</div>}
          {myCls && !pick && <button className="btn btn-ghost text-xs ml-auto" onClick={() => setPick(myCls === 'warrior' ? 'archer' : 'warrior')}>Other classes</button>}
        </div>
        {t && <div className="arch-row">{t.archetypes.map(a => <span key={a.id} className="arch-chip" style={{ ['--ac' as any]: a.c }}><i />{a.n}{mine && !mine.hidden ? <b>{archCount(a.id)}</b> : null}</span>)}</div>}
        <div className="list-scroll">
          {!t && <p className="hint-line">Loading tree…</p>}
          {t && view === 'tree' && (
            <div className="tree-board" style={{ ['--rows' as any]: t.rows }} aria-label="Ability tree">
              {t.conn.map(([x, y, icon]) => { const dirs = icon.split('_').filter(d => DIRS[d]); const l = lit.has(`${x},${y}`); return (
                <svg key={`c${x},${y}`} className="tconn" data-on={l} style={{ gridColumn: x, gridRow: y }} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                  {dirs.map(d => <line key={d} x1="50" y1="50" x2={DIRS[d][0]} y2={DIRS[d][1]} />)}
                </svg>
              ); })}
              {Object.entries(t.nodes).map(([k, n]) => { const u = on.has(k); const col = n.a ? t.archetypes.find(a => a.id === n.a)?.c || n.c : n.c; return (
                <button key={k} className="tnode" data-on={u} data-big={n.ap >= 2 || /spell|archetype|path/i.test(k) ? 'true' : undefined} style={{ gridColumn: n.gx, gridRow: n.gy, ['--nc' as any]: col }} onClick={() => setOpen(k)} title={n.n} aria-label={`${n.n}${u ? ' (unlocked)' : ''}`}>
                  <span>{n.n.replace(/[^A-Za-z0-9 ]/g, '').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('')}</span>
                </button>
              ); })}
            </div>
          )}
          {t && view === 'list' && groups.map(g => { const rows = list.filter(([, n]) => (n.a || '') === g.k); const got = rows.filter(([k]) => on.has(k)).length; return rows.length ? (
            <section key={g.k} className="mb-3">
              <h3 className="sec-h" style={{ color: g.c }}><i className="arch-dot" style={{ background: g.c }} />{g.n}<span className="t-meta ml-auto normal-case tracking-normal">{mine && !mine.hidden ? `${got}/${rows.length} unlocked` : `${rows.length} abilities`}</span></h3>
              {[...rows].sort((a, b) => +on.has(b[0]) - +on.has(a[0])).map(([k, n]) => (
                <ListRow key={k} lead={n.ap} title={n.n} titleColor={on.has(k) ? undefined : 'var(--ink3)'} meta={`${n.ap} AP · page ${n.p}${on.has(k) ? ' · unlocked' : ''}`} done={!!mine && !on.has(k)}
                  trail={on.has(k) ? <Icon n="check" s={14} className="tile-check" /> : <Icon n="chev" s={14} />} onClick={() => setOpen(k)} />
              ))}
            </section>
          ) : null; })}
        </div>
      </div>
      {node && t && (
        <Sheet label={node.n} width={440} onClose={() => setOpen(null)} flush>
          <div className="sheet-head"><h2 className="t-page !text-[1.0625rem] flex-1 t-ell">{node.n}</h2><button className="btn btn-ghost !p-1.5" onClick={() => setOpen(null)} aria-label="Close"><Icon n="x" s={16} /></button></div>
          <div className="sheet-body">
            <div className="mc-tip abil-tip">
              <div className="font-bold mb-1" style={{ color: node.c }}>{node.n}</div>
              {node.d.map((line, k) => line.length ? <div key={k}><Segs segs={line} /></div> : <div key={k} className="h-2" />)}
            </div>
            <div className="t-meta grid gap-1">
              <div><b className={on.has(open!) ? 'text-[var(--emerald)]' : ''}>{mine?.hidden ? 'Unlock state hidden' : !mine ? 'Not synced' : on.has(open!) ? 'Unlocked' : 'Not unlocked'}</b> · {node.ap} AP · page {node.p}</div>
              {node.rq && t.nodes[node.rq] && <div>Requires {t.nodes[node.rq].n}</div>}
              {node.ra && <div>Requires {node.ra[1]} {node.ra[0]} archetype points</div>}
              {node.lk.length > 0 && <div>Locks: {node.lk.map(l => t.nodes[l]?.n || l).join(', ')}</div>}
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/* ---------------- Gear ---------------- */
const reqLine = (i: Item) => { const r = SKILLS.filter(s => typeof i.req?.[s] === 'number').map(s => `${i.req![s]} ${SKILL_SHORT[s]}`); return [`Lv ${i.l}`, ...r].join(' · '); };
function ItemSheet({ item, slotLabel, equipped, onEquip, onUnequip, onClose, warn, extra }: { item: Item; slotLabel?: string; equipped?: boolean; onEquip?: () => void; onUnequip?: () => void; onClose: () => void; warn?: string | null; extra?: ReactNode }) {
  return (
    <Sheet label={item.n} width={460} onClose={onClose} flush>
      <div className="sheet-head"><h2 className="t-page !text-[1.0625rem] flex-1 t-ell">{slotLabel || cap(item.s || item.t)}</h2><button className="btn btn-ghost !p-1.5" onClick={onClose} aria-label="Close"><Icon n="x" s={16} /></button></div>
      <div className="sheet-body">{extra}{warn && <p className="t-meta !text-[var(--danger)]">Needs {warn}</p>}<ItemCard i={item} /></div>
      <div className="sheet-foot">
        {equipped ? <button className="btn" onClick={onUnequip}>Unequip</button> : <button className="btn" onClick={onClose}>Back</button>}
        {!equipped && onEquip && <button className="btn btn-gold" onClick={onEquip}><Icon n="sword" s={16} />Equip{slotLabel ? ` · ${slotLabel}` : ''}</button>}
      </div>
    </Sheet>
  );
}
function GearPicker({ slot, onClose }: { slot: typeof SLOTS[number]; onClose: () => void }) {
  const { items, byName, gear } = useGearItems(); const { char, cls } = useChar();
  const [q, setQ] = useState(''); const [lv, setLv] = useState<'mine' | 'all'>(char ? 'mine' : 'all'); const [prev, setPrev] = useState<Item | null>(null);
  const level = char?.level || 0;
  const cur = gear[slot.k] ? byName.get(gear[slot.k]) : undefined;
  const list = useMemo(() => {
    if (!items) return [];
    const s = norm(q); const wt = weaponOf(cls);
    return items.filter(i => isGear(i) && slot.match(i) && (slot.k !== 'weapon' || !wt || i.s === wt) && (!i.c || !cls || i.c === cls) && (lv === 'all' || !level || i.l <= level) && (!s || norm(i.n).includes(s)))
      .sort((a, b) => (s ? +!norm(a.n).startsWith(s) - +!norm(b.n).startsWith(s) : 0) || b.l - a.l || a.n.localeCompare(b.n));
  }, [items, q, lv, cls, level, slot.k]);
  const equip = (i: Item) => { equipSlot(slot.k, i.n); toast(`Equipped ${i.n} → ${slot.label}`); onClose(); };
  if (prev) return <ItemSheet item={prev} slotLabel={slot.label} equipped={cur?.n === prev.n} warn={unmet(prev, char?.skillPoints)} onEquip={() => equip(prev)} onUnequip={() => { equipSlot(slot.k, ''); onClose(); }} onClose={() => setPrev(null)} />;
  return (
    <Sheet label={`Choose ${slot.label}`} width={520} onClose={onClose} flush>
      <div className="sheet-head"><h2 className="t-page !text-[1.0625rem] flex-1 t-ell">Choose {slot.k === 'weapon' && cls ? weaponOf(cls) : slot.label.toLowerCase()}</h2><button className="btn btn-ghost !p-1.5" onClick={onClose} aria-label="Close"><Icon n="x" s={16} /></button></div>
      <div className="picker-top">
        <div className="searchbox"><Icon n="search" s={18} /><input className="input" type="search" placeholder={`Search ${slot.label.toLowerCase()}s`} value={q} onChange={e => setQ(e.target.value)} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} name="gear-q" /></div>
        <div className="flex items-center gap-2">
          {char && <div className="seg">{(['mine', 'all'] as const).map(v => <button key={v} data-on={lv === v} onClick={() => setLv(v)}>{v === 'mine' ? `Up to Lv ${level}` : 'Any level'}</button>)}</div>}
          <span className="t-meta ml-auto">{items ? `${list.length.toLocaleString()} items${cls ? ` · ${cap(cls)}` : ''}` : 'Loading…'}</span>
        </div>
        {cur && <div className="t-meta flex items-center gap-2">Equipped: <b style={{ color: RARITY[cur.r] }} className="t-ell">{cur.n}</b><button className="underline ml-auto" onClick={() => { equipSlot(slot.k, ''); onClose(); }}>Unequip</button></div>}
      </div>
      <div className="sheet-body picker-list">
        {list.slice(0, 200).map(i => (
          <ListRow key={`${i.n}|${i.s}|${i.l}`} data={{ 'data-sub': i.s || '', 'data-lvl': String(i.l), 'data-cls': i.c || '' }} lead={<ItemIcon i={i} bare />} title={i.n} titleColor={RARITY[i.r]} on={cur?.n === i.n} onClick={() => setPrev(i)}
            meta={`${reqLine(i)}${unmet(i, char?.skillPoints) ? ' · reqs not met' : ''}`} trail={<Icon n="chev" s={14} />} />
        ))}
        {list.length > 200 && <p className="hint-line">Top 200 of {list.length.toLocaleString()} — type to narrow.</p>}
        {items && !list.length && <p className="hint-line">Nothing matches.</p>}
      </div>
    </Sheet>
  );
}
function GearPage() {
  const { eq, items } = useGearItems(); const { char } = useChar();
  const [pick, setPick] = useState<string | null>(null);
  const slot = SLOTS.find(s => s.k === pick);
  const { req, list } = useMemo(() => totals(eq.map(e => e.item).filter(Boolean) as Item[]), [eq.map(e => e.item?.n).join()]);
  const sp = char?.skillPoints;
  return (
    <div className="page">
      <div className="pane pane-list gear-page">
        <PageHeader onBack={() => back('/items/me')} title="Gear" sub={`${char ? charLabel(char) : 'Manual set'} · saved in your journal`}
          right={eq.some(e => e.item) ? <button className="btn btn-ghost text-xs" onClick={() => { setGear({}); toast('Gear cleared'); }}>Clear</button> : undefined} />
        <div className="gear-grid">
          {eq.map(s => (
            <button key={s.k} className="gslot" data-on={!!s.item} style={s.item ? { ['--rc' as any]: RARITY[s.item.r] } : undefined} onClick={() => setPick(s.k)}>
              {s.item ? <ItemIcon i={s.item} /> : <span className="item-ico"><img className="t" src={asset(`assets/ico-t-${s.k.startsWith('ring') ? 'ring' : s.k === 'weapon' ? 'bow' : s.k}.png`)} alt="" /></span>}
              <span className="gslot-text"><span className="t-label">{s.label}</span>{s.item ? <><span className="gslot-name" style={{ color: RARITY[s.item.r] }}>{s.item.n}</span><span className="t-meta">Lv {s.item.l}</span></> : <span className="t-meta">{items ? '+ Choose' : 'Loading…'}</span>}</span>
            </button>
          ))}
        </div>
        <div className="list-scroll">
          <div className="panel p-4 grid gap-3">
            <div className="flex items-center justify-between"><h3 className="dh-sec">Totals</h3><span className="chip">Requires Lv {req.level || 0}</span></div>
            <div className="opt-grid" style={{ ['--oc' as any]: 5 }}>{SKILLS.map(k => { const n = req[k] || 0; const bad = !!sp && n > (sp[k] || 0); return <span key={k} className="opt !h-auto py-1 flex-col !gap-0" data-bad={bad}><span className="t-label">{SKILL_SHORT[k]}</span><b className={bad ? 'text-[var(--danger)]' : ''}>{n}</b></span>; })}</div>
            {sp && <p className="t-meta">Skill requirements in red are above your synced skill points.</p>}
            {list.length === 0 ? <p className="t-meta">Tap a slot to equip items. Your gear is saved per character in this journal (and in backups).</p> :
              <div className="grid text-sm">{list.map(([k, v]) => { const { label, pct } = idLabel(k); const bad = /Cost/.test(label) ? v > 0 : v < 0; return <div key={k} className="flex justify-between border-b border-[var(--goldfaint)] py-1"><span className="text-[var(--ink2)]">{label}</span><span className="mono font-semibold" style={{ color: bad ? 'var(--danger)' : 'var(--emerald)' }}>{v > 0 ? '+' : ''}{v.toLocaleString()}{pct ? '%' : ''}</span></div>; })}</div>}
            <p className="t-meta">Identifications use their maximum roll. Wynncraft’s API doesn’t share equipped gear, so this is set by hand.</p>
          </div>
        </div>
      </div>
      {slot && <GearPicker slot={slot} onClose={() => setPick(null)} />}
    </div>
  );
}

/* ---------------- Upgrades ---------------- */
function UpgradesPage() {
  const { items, eq } = useGearItems(); const { char, cls } = useChar();
  const [mode, setMode] = useState<'now' | 'next'>('now');
  const auto = useMemo(() => elementsFor(char?.skillPoints, eq.map(e => e.item).filter(Boolean) as Item[]), [char?.id, char?.skillPoints, eq.map(e => e.item?.n).join()]);
  const [els, setEls] = useState<string[] | null>(null);
  const E = els ?? auto;
  const [prev, setPrev] = useState<{ s: Suggestion; slot: typeof SLOTS[number] } | null>(null);
  const level = char?.level || 0;
  const rows = useMemo(() => {
    if (!items || !level) return [];
    const [lo, hi] = mode === 'now' ? [Math.max(1, level - 15), level] : [level + 1, level + 10];
    const wt = weaponOf(cls); const taken = new Set(eq.map(e => e.item?.n).filter(Boolean));
    const done = new Set<string>();
    return eq.filter(s => s.k !== 'ring2').map(s => {
      const pool = items.filter(i => isGear(i) && s.match(i) && i.l >= lo && i.l <= hi && i.r !== 'normal' && (s.k !== 'weapon' || !wt || i.s === wt) && (!i.c || !cls || i.c === cls) && !(taken.has(i.n) && i.s !== 'ring'));
      const cur = s.k === 'ring1' ? [eq[4].item, eq[5].item].filter(Boolean).sort((a, b) => a!.l - b!.l)[0] : s.item;
      const sug = rank(pool, { level, cls, els: E, sp: char?.skillPoints }, cur, s.k === 'weapon').filter(x => !done.has(x.item.n));
      sug.forEach(x => done.add(x.item.n));
      return { slot: s.k === 'ring1' ? { ...s, label: 'Rings' } : s, cur, sug };
    });
  }, [items, level, cls, mode, E.join(), eq.map(e => e.item?.n).join()]);
  return (
    <div className="page">
      <div className="pane pane-list up-page">
        <PageHeader onBack={() => back('/items/me')} title="Upgrades" sub={char ? `${charLabel(char)} · suggested from item stats` : 'Link a character first'} />
        {!char ? <div className="panel p-4 grid gap-3"><p className="t-meta">Suggestions use your character’s level, class and skill points. Sign in or browse a profile to link one.</p><button className="btn btn-gold" onClick={openSync}>Link profile</button></div> : <>
          <div className="tree-tools">
            <div className="seg">{(['now', 'next'] as const).map(v => <button key={v} data-on={mode === v} onClick={() => setMode(v)}>{v === 'now' ? `Usable now (≤ ${level})` : `Next 10 levels`}</button>)}</div>
          </div>
          <div className="el-row" aria-label="Elements">
            {ELEMENTS.map(e => <button key={e} className="opt" data-on={E.includes(e)} onClick={() => setEls(E.includes(e) ? E.filter(x => x !== e) : [...E, e])} style={{ color: E.includes(e) ? ELEM[e] : undefined }} aria-pressed={E.includes(e)}>{ELEM_SYM[e]} {SKILL_SHORT[EL_SKILL[e]]}</button>)}
          </div>
          <div className="list-scroll">
            <p className="t-meta mb-2">{els ? 'Custom elements.' : E.length ? 'Elements picked from your skill points.' : 'No clear element yet — ranking by general stats.'} Ranked by health, damage, skill points and sustain against what you have equipped; skill requirements you can’t meet count against an item.</p>
            {rows.map(({ slot, cur, sug }) => (
              <section key={slot.k} className="up-sec">
                <h3 className="sec-h">{slot.label}<span className="t-meta ml-auto normal-case tracking-normal t-ell">{cur ? <>Now: <span style={{ color: RARITY[cur.r] }}>{cur.n}</span></> : 'Empty'}</span></h3>
                {sug.length === 0 && <p className="t-meta py-2">{cur ? 'Nothing clearly better in this range.' : 'No items in this range.'}</p>}
                {sug.map(x => (
                  <button key={x.item.n} className="up-row" onClick={() => setPrev({ s: x, slot })}>
                    <ItemIcon i={x.item} />
                    <span className="min-w-0 flex-1 grid gap-0.5">
                      <span className="t-row t-ell" style={{ color: RARITY[x.item.r] }}>{x.item.n}</span>
                      {x.reasons.map((r, k) => <span key={k} className="t-rowmeta">{k < x.reasons.length - 1 ? '▸ ' : ''}{r}</span>)}
                      {x.warn && <span className="t-rowmeta !text-[var(--danger)]">Needs {x.warn}</span>}
                    </span>
                    <Icon n="chev" s={14} />
                  </button>
                ))}
              </section>
            ))}
          </div>
        </>}
      </div>
      {prev && <ItemSheet item={prev.s.item} slotLabel={prev.slot.k === 'ring1' ? 'Ring' : prev.slot.label} warn={prev.s.warn}
        extra={<ul className="t-meta grid gap-0.5">{prev.s.reasons.map(r => <li key={r}>▸ {r}</li>)}</ul>}
        onEquip={() => { const k = prev.slot.k === 'ring1' ? (!eq[4].item ? 'ring1' : !eq[5].item ? 'ring2' : (eq[4].item!.l <= eq[5].item!.l ? 'ring1' : 'ring2')) : prev.slot.k; equipSlot(k, prev.s.item.n); toast(`Equipped ${prev.s.item.n}`); setPrev(null); }} onClose={() => setPrev(null)} />}
    </div>
  );
}

/* ---------------- Builds ---------------- */
const KIND: Record<string, string> = { leveling: 'Leveling loadouts', endgame: 'Endgame loadouts', idea: 'Build ideas · Ultimate Build Guide' };
function BuildsPage({ cls, id }: { cls?: string; id?: string }) {
  const data = useJSON<{ updated: string; builds: Build[] }>(asset('data/builds.json'));
  const { cls: myCls } = useChar();
  const { byName } = useGearItems();
  const [prev, setPrev] = useState<Item | null>(null);
  if (!cls || !CLASSES.includes(cls)) {
    return (
      <div className="page hub-page">
        <PageHeader onBack={() => back('/items/me')} title="Builds" sub="Curated from the Wynncraft forums" />
        <Tiles cols={2} dcols={3}>
          {CLASSES.map(c => <Tile key={c} on={c === myCls} icon={<img src={asset(`assets/class-${c}.png`)} className="pixel" alt="" />} title={cap(c)} meta={data ? `${data.builds.filter(b => b.cls === c).length} builds` : '…'} onClick={() => go(`/items/me/builds/${c}`)} />)}
        </Tiles>
      </div>
    );
  }
  const list = (data?.builds || []).filter(b => b.cls === cls);
  const b = id ? list.find(x => x.id === id) : undefined;
  const parent = `/items/me/builds/${cls}`;
  const listPane = (
    <>
      <PageHeader onBack={() => back('/items/me/builds')} title={`${cap(cls)} builds`} sub={data ? `${list.length} builds · checked ${data.updated}` : 'Loading…'} />
      <div className="list-scroll">
        <p className="t-meta mb-2 px-1">Player-made builds from the Wynncraft forums, credited to their authors. Every item name was checked against the item database; balance changes since a post can make it weaker.</p>
        {(['leveling', 'endgame', 'idea'] as const).map(k => { const rows = list.filter(x => x.kind === k); return rows.length ? (
          <section key={k} className="mb-3">
            <h3 className="sec-h">{KIND[k]}</h3>
            {rows.map(x => <ListRow key={x.id} lead={x.level} title={x.title} on={b?.id === x.id} meta={[x.archetype, x.kind === 'idea' ? x.uses : `by ${x.by}`, x.date].filter(Boolean).join(' · ')} trail={<Icon n="chev" s={14} />} onClick={() => go(`${parent}/${enc(x.id)}`)} />)}
          </section>
        ) : null; })}
      </div>
    </>
  );
  const use = (x: Build) => { const g: Record<string, string> = {}; for (const [k, n] of Object.entries(x.items || {})) if (byName.has(n)) g[k] = n; setGear(g); toast(`Loaded ${x.title} into your gear`); go('/items/me/gear'); };
  const detail = b && (
    <Detail onBack={() => back(parent)} label={`${cap(cls)} builds`}>
      <div className="grid gap-3 max-w-[560px] w-full mx-auto">
        <div>
          <div className="t-label">{b.kind === 'idea' ? 'Build idea' : `${cap(b.kind)} · Lv ${b.level}`}{b.archetype ? ` · ${b.archetype}` : ''}</div>
          <h2 className="dh-title mt-1">{b.title}</h2>
          <p className="t-meta mt-1">{b.kind === 'idea' ? `Build by ${b.by}` : `Posted by ${b.by}${b.date ? ` · ${b.date}` : ''}`} · <a className="underline" href={b.url} target="_blank" rel="noreferrer">{b.source}</a></p>
        </div>
        {b.dated && <p className="t-meta !text-[var(--gold)]">Older post (before 2024). Items have been rebalanced since — treat it as a starting point.</p>}
        {b.note && <p className="text-sm text-[var(--ink2)]">{b.note}</p>}
        {b.uses && <div className="flex flex-wrap gap-1.5">{b.uses.split(',').map(u => u.trim()).filter(Boolean).map(u => <span key={u} className="chip">{u}</span>)}</div>}
        {b.notes?.length ? <ul className="text-sm text-[var(--ink2)] grid gap-1">{b.notes.map(n => <li key={n}>▸ {n}</li>)}</ul> : null}
        {b.items && <div className="panel p-1">{SLOTS.map(s => { const n = b.items![s.k]; const it = n ? byName.get(n) : undefined; return n ? (
          <ListRow key={s.k} lead={it ? <ItemIcon i={it} bare /> : undefined} title={n} titleColor={it ? RARITY[it.r] : undefined} meta={`${s.label}${it ? ` · Lv ${it.l}` : ''}${b.powders?.[s.k] ? ` · powders ${b.powders[s.k]}` : ''}`} onClick={() => it && setPrev(it)} trail={<Icon n="chev" s={14} />} />
        ) : null; })}</div>}
        {b.mythic && (() => { const it = byName.get(b.mythic!); return <div className="panel p-1"><ListRow lead={it ? <ItemIcon i={it} bare /> : undefined} title={b.mythic!} titleColor={it ? RARITY[it.r] : undefined} meta={`Core mythic${it ? ` · Lv ${it.l}` : ''}`} onClick={() => it && setPrev(it)} trail={<Icon n="chev" s={14} />} /></div>; })()}
        <div className="flex flex-wrap gap-2">
          {b.items && <button className="btn btn-gold" onClick={() => use(b)}><Icon n="sword" s={16} />Use as my gear</button>}
          {b.builder && <a className="btn" href={b.builder} target="_blank" rel="noreferrer">Open in WynnBuilder</a>}
          {b.variants?.slice(1).map((v, k) => <a key={v} className="btn btn-ghost" href={v} target="_blank" rel="noreferrer">Variant {k + 2}</a>)}
        </div>
        <p className="t-meta">{b.kind === 'idea' ? 'Exact gear, tree and powders are in the WynnBuilder link from the guide.' : 'Ability tree and powders for this build are in the WynnBuilder link.'}</p>
      </div>
    </Detail>
  );
  return <div className="page"><Browse list={listPane} detail={detail} hasDetail={!!b} />{prev && <ItemSheet item={prev} onClose={() => setPrev(null)} />}</div>;
}
