import { asset } from '../asset';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../data';
import { back, enc, getState, go, setState, useStore } from '../store';
import type { Item, Range } from '../types';
import { cap, idLabel, norm, RARITY, RARITY_ORDER, toast } from '../util';
import Icon from '../components/Icon';
import Sheet from '../components/Modal';
import Ico from '../components/Ico';
import { Browse, Detail, ListRow, PageHeader, Tile, Tiles } from '../components/Hub';
const SLOTS = [
  { k: 'helmet', label: 'Helmet', match: (i: Item) => i.s === 'helmet' }, { k: 'chestplate', label: 'Chestplate', match: (i: Item) => i.s === 'chestplate' },
  { k: 'leggings', label: 'Leggings', match: (i: Item) => i.s === 'leggings' }, { k: 'boots', label: 'Boots', match: (i: Item) => i.s === 'boots' },
  { k: 'ring1', label: 'Ring', match: (i: Item) => i.s === 'ring' }, { k: 'ring2', label: 'Ring', match: (i: Item) => i.s === 'ring' },
  { k: 'bracelet', label: 'Bracelet', match: (i: Item) => i.s === 'bracelet' }, { k: 'necklace', label: 'Necklace', match: (i: Item) => i.s === 'necklace' },
  { k: 'weapon', label: 'Weapon', match: (i: Item) => i.t === 'weapon' },
];
const ELEM: Record<string, string> = { earth: '#00aa00', thunder: '#ffff55', water: '#55ffff', fire: '#ff5555', air: '#ffffff', neutral: '#ffaa00' };
const ELEM_SYM: Record<string, string> = { earth: '✤', thunder: '✦', water: '❉', fire: '✹', air: '❋', neutral: '✣' };
const rk = (r: string) => { const i = RARITY_ORDER.indexOf(r); return i < 0 ? 99 : i; };
const tk = (t: string) => ['weapon', 'armour', 'accessory'].includes(t) ? 0 : t === 'ingredient' ? 2 : 1;
const val = (v: number | Range) => (typeof v === 'number' ? v : v.max ?? v.raw);

type Cat = { k: string; label: string; t: string; s?: string };
const CATS: Cat[] = [
  { k: 'spear', label: 'Spears', t: 'weapon', s: 'spear' }, { k: 'bow', label: 'Bows', t: 'weapon', s: 'bow' }, { k: 'wand', label: 'Wands', t: 'weapon', s: 'wand' },
  { k: 'dagger', label: 'Daggers', t: 'weapon', s: 'dagger' }, { k: 'relik', label: 'Reliks', t: 'weapon', s: 'relik' },
  { k: 'helmet', label: 'Helmets', t: 'armour', s: 'helmet' }, { k: 'chestplate', label: 'Chestplates', t: 'armour', s: 'chestplate' },
  { k: 'leggings', label: 'Leggings', t: 'armour', s: 'leggings' }, { k: 'boots', label: 'Boots', t: 'armour', s: 'boots' },
  { k: 'ring', label: 'Rings', t: 'accessory', s: 'ring' }, { k: 'bracelet', label: 'Bracelets', t: 'accessory', s: 'bracelet' }, { k: 'necklace', label: 'Necklaces', t: 'accessory', s: 'necklace' },
  { k: 'tome', label: 'Tomes', t: 'tome' }, { k: 'charm', label: 'Charms', t: 'charm' }, { k: 'ingredient', label: 'Ingredients', t: 'ingredient' },
  { k: 'material', label: 'Materials', t: 'material' }, { k: 'tool', label: 'Tools', t: 'tool' },
];
const catOf = (i: Item) => CATS.find(c => c.t === i.t && (!c.s || c.s === i.s))?.k || 'all';
const GROUPS: { label: string; keys: string[] }[] = [
  { label: 'Weapons', keys: ['spear', 'bow', 'wand', 'dagger', 'relik'] },
  { label: 'Armour', keys: ['helmet', 'chestplate', 'leggings', 'boots'] },
  { label: 'Accessories', keys: ['ring', 'bracelet', 'necklace'] },
  { label: 'Tomes & Charms', keys: ['tome', 'charm'] },
  { label: 'Ingredients & Materials', keys: ['ingredient', 'material'] },
  { label: 'Tools', keys: ['tool'] },
];
const siblingsOf = (k?: string) => GROUPS.find(g => g.keys.includes(k || ''))?.keys || [];

const typeIcon = (i: Item) => asset(`assets/ico-t-${catOf(i)}.png`);
const LEVELS: [string, number, number][] = [['Any', 0, 999], ['1–30', 1, 30], ['31–60', 31, 60], ['61–90', 61, 90], ['91–105', 91, 105], ['106+', 106, 999]];
const RARS = ['mythic', 'fabled', 'legendary', 'rare', 'unique', 'set', 'normal'];
export function ItemIcon({ i, bare }: { i: Item; bare?: boolean }) {
  const inner = <>{i.ic ? <img src={asset(`assets/items/${i.ic}.png`)} alt="" loading="lazy" onError={e => { const im = e.currentTarget; im.onerror = null; im.src = typeIcon(i); im.className = 't'; }} /> : <img className="t" src={typeIcon(i)} alt="" loading="lazy" />}</>;
  return bare ? inner : <span className="item-ico">{inner}</span>;
}
const MAXROWS = 300;
type Filt = { cat: string; rar: string; lvI: number };
const countFor = (items: Item[] | null, f: Filt, q: string) => {
  if (!items) return 0; const d = CATS.find(c => c.k === f.cat); const [lo, hi] = [LEVELS[f.lvI][1], LEVELS[f.lvI][2]]; const s = norm(q);
  return items.filter(i => (!d || (i.t === d.t && (!d.s || i.s === d.s))) && (!f.rar || i.r === f.rar) && i.l >= lo && i.l <= hi && (!s || norm(i.n).includes(s))).length;
};
/** Filters sheet scoped to the current category: sibling sub-types, rarity, level. Sizes to content (no scroll). */
function FilterSheet({ items, q, initial, onApply, onClose }: { items: Item[] | null; q: string; initial: Filt; onApply: (f: Filt) => void; onClose: () => void }) {
  const [f, setF] = useState<Filt>(initial);
  const subs = siblingsOf(initial.cat).map(k => CATS.find(c => c.k === k)!).filter(Boolean);
  const base = useMemo(() => { const d = CATS.find(c => c.k === f.cat); return (items || []).filter(i => !d || (i.t === d.t && (!d.s || i.s === d.s))); }, [items, f.cat]);
  const rarOpts = RARS.filter(r => base.some(i => i.r === r));
  const n = useMemo(() => countFor(items, f, q), [items, f, q]);
  const changed = f.cat !== initial.cat || !!f.rar || !!f.lvI;
  return (
    <Sheet label="Filters" width={480} onClose={onClose} flush fit>
      <div className="sheet-head"><h2 className="t-page !text-[1.125rem] flex-1">Filters</h2><button className="btn btn-ghost !p-1.5" onClick={onClose} aria-label="Close"><Icon n="x" s={16} /></button></div>
      <div className="sheet-body">
        {subs.length > 1 && <section><div className="t-label mb-2">Type</div>
          <div className="opt-grid" style={{ ['--oc' as any]: Math.min(3, subs.length) }}>
            {subs.map(c => <button key={c.k} className="opt" data-on={f.cat === c.k} onClick={() => setF(v => ({ ...v, cat: c.k, rar: '' }))}>{c.label}</button>)}
          </div>
        </section>}
        <section><div className="t-label mb-2">Rarity</div>
          <div className="opt-grid" style={{ ['--oc' as any]: 4 }}>
            <button className="opt" data-on={!f.rar} onClick={() => setF(v => ({ ...v, rar: '' }))}>Any</button>
            {rarOpts.map(r => <button key={r} className="opt" data-on={f.rar === r} style={{ color: RARITY[r] }} onClick={() => setF(v => ({ ...v, rar: v.rar === r ? '' : r }))}>{cap(r)}</button>)}
          </div>
        </section>
        <section><div className="t-label mb-2">Level range</div>
          <div className="opt-grid" style={{ ['--oc' as any]: 3 }}>
            {LEVELS.map(([l], k) => <button key={l} className="opt" data-on={f.lvI === k} onClick={() => setF(v => ({ ...v, lvI: k }))}>{l}</button>)}
          </div>
        </section>
      </div>
      <div className="sheet-foot">
        <button className="btn" disabled={!changed} onClick={() => setF({ cat: initial.cat, rar: '', lvI: 0 })}>Clear</button>
        <button className="btn btn-gold" onClick={() => onApply(f)}>Show {n.toLocaleString()} result{n === 1 ? '' : 's'}</button>
      </div>
    </Sheet>
  );
}
export default function Items({ parts }: { parts: string[] }) {
  const { items, loadItems } = useData(); useEffect(loadItems, []);
  const [q, setQ] = useState(''); const [rar, setRar] = useState(''); const [lvI, setLvI] = useState(0); const [gear, setGear] = useState(false); const [filt, setFilt] = useState(false);
  const itemName = parts[0] === 'c' ? parts[2] : parts[0];
  const item = useMemo(() => itemName && items ? items.find(i => i.n === itemName) : undefined, [itemName, items]);
  let cat = parts[0] === 'c' ? parts[1] : item ? catOf(item) : undefined;
  const equipped = Object.values(useStore(s => s.loadout)).filter(Boolean).length;
  const catDef = CATS.find(c => c.k === cat);
  const list = useMemo(() => {
    if (!items) return [];
    const def = CATS.find(c => c.k === cat);
    const [lo, hi] = [LEVELS[lvI][1], LEVELS[lvI][2]];
    const s = norm(q);
    return items.filter(i => {
      if (cat && cat !== 'all') {
        if (!def) return false;
        if (i.t !== def.t) return false;
        if (def.s && i.s !== def.s) return false;
      }
      if (rar && i.r !== rar) return false;
      if (i.l < lo || i.l > hi) return false;
      if (s && !norm(i.n).includes(s)) return false;
      return true;
    }).sort((a, b) => (s ? +!norm(a.n).startsWith(s) - +!norm(b.n).startsWith(s) : 0) || rk(a.r) - rk(b.r) || b.l - a.l);
  }, [items, cat, q, rar, lvI]);
  const listKey = `${cat || ''}|${q}|${rar}|${lvI}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!cat) { setQ(''); setRar(''); setLvI(0); } }, [cat]);
  useEffect(() => { listRef.current && (listRef.current.scrollTop = 0); }, [listKey]);
  const clear = () => { setQ(''); setRar(''); setLvI(0); };
  const nFilters = (rar ? 1 : 0) + (lvI ? 1 : 0);
  const apply = (f: Filt) => { setRar(f.rar); setLvI(f.lvI); setFilt(false); go(`/items/c/${f.cat}`); };
  const searchRow = (value: string, onChange: (v: string) => void, placeholder: string, ref?: React.Ref<HTMLInputElement>) => (
    <div className="searchrow kb-pin">
      <div className="searchbox"><Icon n="search" s={18} /><input ref={ref} className="input" type="search" inputMode="search" placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} enterKeyHint="search" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} name="codex-q" /></div>
      <button className="btn filter-btn" onClick={() => setFilt(true)} aria-label="Filters"><Icon n="filter" s={18} />Filters{nFilters > 0 && <span className="filter-count">{nFilters}</span>}</button>
    </div>
  );
  const sheet = filt && <FilterSheet items={items} q={q} initial={{ cat: cat || 'all', rar, lvI }} onApply={apply} onClose={() => setFilt(false)} />;

  if (!cat) {
    return (
      <div className="page hub-page">
        <PageHeader icon="items" title="Items & Builds" sub={items ? `${items.length.toLocaleString()} items` : 'Loading item database…'}
          right={<button className="btn btn-gold" onClick={() => setGear(true)}><Icon n="sword" s={16} />Loadout{equipped ? <span className="ml-1 px-1.5 bg-black/20 text-xs">{equipped}/9</span> : null}</button>} />
        <Tiles cols={3} dcols={4} fit={false}>
          {CATS.map(c => <Tile compact stack key={c.k} icon={<img src={asset(`assets/ico-t-${c.k}.png`)} className="ico" alt="" />} title={c.label} meta={items ? `${items.filter(i => i.t === c.t && (!c.s || i.s === c.s)).length.toLocaleString()}` : '…'} onClick={() => { clear(); go(`/items/c/${c.k}`); }} />)}
        </Tiles>
        {gear && <Loadout onClose={() => setGear(false)} />}
      </div>
    );
  }
  const title = catDef?.label || 'All items';
  const parent = `/items/c/${cat}`;
  const chips: { k: string; label: string; off: () => void }[] = [];
  if (rar) chips.push({ k: 'rar', label: cap(rar), off: () => setRar('') });
  if (lvI) chips.push({ k: 'lvl', label: `Lv ${LEVELS[lvI][0]}`, off: () => setLvI(0) });
  const listPane = (
    <>
      <PageHeader onBack={() => { clear(); go('/items'); }} icon="items" title={title} sub={items ? `${list.length.toLocaleString()} result${list.length === 1 ? '' : 's'}${q || rar || lvI ? ' (filtered)' : ''}` : 'Loading…'} />
      {searchRow(q, setQ, `Search ${title.toLowerCase()}`, inputRef)}
      {chips.length > 0 && <div className="active-chips" aria-label="Active filters">
        {chips.map(c => <button key={c.k} className="chip" onClick={c.off} aria-label={`Remove ${c.label}`}>{c.label}<Icon n="x" s={12} /></button>)}
        {chips.length > 1 && <button className="chip" data-clear onClick={clear}>Clear all</button>}
      </div>}
      <div className="list-scroll" key={listKey} ref={listRef}>
        {items && list.length === 0 && <p className="hint-line">No items match. <button className="underline text-[var(--gold)]" onClick={clear}>Clear filters</button></p>}
        {list.slice(0, MAXROWS).map(i => (
          <ListRow key={`${i.n}|${i.t}|${i.s || ''}|${i.l}|${i.r}`} data={{ 'data-type': i.t, 'data-slot': i.s || i.t }} lead={<ItemIcon i={i} bare />} title={i.n} titleColor={RARITY[i.r]} on={item?.n === i.n} onClick={() => go(`/items/c/${cat}/${enc(i.n)}`)}
            meta={`Lv ${i.l} · ${cap((i.s || i.t).replace(/_/g, ' '))}${i.c ? ` · ${cap(i.c)}` : ''}${i.t === 'ingredient' ? '' : ` · ${cap(i.r)}`}`}
            trail={<Icon n="chev" s={14} />} />
        ))}
        {list.length > MAXROWS && <p className="hint-line">Top {MAXROWS} of {list.length.toLocaleString()} — narrow with Filters.</p>}
      </div>
    </>
  );
  const slots = item ? SLOTS.filter(s => s.match(item)) : [];
  const equip = () => { if (!item) return; const lo = getState().loadout; const free = slots.find(s => !lo[s.k]) || slots[0]; setState(s => ({ loadout: { ...s.loadout, [free.k]: item.n } })); toast(`Equipped ${item.n} → ${free.label}`); setGear(true); };
  const detail = item && (
    <Detail onBack={() => back(parent)} label={title}>
      <div className="max-w-[460px] w-full mx-auto"><ItemCard i={item} />
        <div className="flex flex-wrap gap-2 mt-4">{slots.length > 0 && <button className="btn btn-gold" onClick={equip}><Icon n="sword" s={16} />Equip to loadout</button>}</div>
      </div>
    </Detail>
  );
  return <div className="page"><Browse list={listPane} detail={detail} hasDetail={!!item} />{gear && <Loadout onClose={() => setGear(false)} />}{sheet}</div>;
}
export function ItemCard({ i, onClick, compact }: { i: Item; onClick?: () => void; compact?: boolean }) {
  const color = RARITY[i.r] || '#fff';
  const ids = Object.entries(i.ids || {}); const base = Object.entries(i.base || {});
  const shownIds = compact ? ids.slice(0, 5) : ids;
  return (
    <div className={`mc-tip ${onClick ? 'cursor-pointer' : ''}`} onClick={onClick} style={{ boxShadow: `inset 0 0 0 2px ${color}, 4px 4px 0 #000` }}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><div className="font-bold text-[1.02rem] leading-tight truncate" style={{ color }}>{i.n}</div>
          <div className="text-xs muted mt-0.5">{cap((i.s || i.t).replace(/_/g, ' '))}{i.as ? ` · ${cap(i.as.replace(/_/g, ' '))} attack` : ''}{i.t === 'ingredient' ? <span style={{ color: '#ffaa00' }}> {'✫'.repeat(+String(i.tier).replace(/\D/g, '') || 0)}<span className="gray">{'✫'.repeat(3 - (+String(i.tier).replace(/\D/g, '') || 0))}</span></span> : ''}</div></div>
        <span className="mono text-[11px] px-1.5 py-0.5 bg-white/5 text-[#ccc] shrink-0">Lv {i.l}</span>
      </div>
      {base.length > 0 && <div className="mt-3 grid gap-0.5 text-[13px]">{base.map(([k, v]) => { const el = Object.keys(ELEM).find(e => k.toLowerCase().includes(e)); const isDef = /defence/i.test(k); return <div key={k}><span style={{ color: el ? ELEM[el] : '#ff5555' }}>{el ? ELEM_SYM[el] : '❤'} {idLabel(k).label.replace(/ Damage| Defence/, isDef ? ' Defence' : ' Damage').replace(/^Health$/, 'Health')}</span><span className="muted">: {typeof v === 'number' ? (v > 0 && isDef ? '+' : '') + v.toLocaleString() : `${v.min}–${v.max}`}</span></div>; })}{i.dps ? <div className="gray text-xs mt-0.5">Average DPS: {i.dps}</div> : null}</div>}
      {i.req && !compact && <div className="mt-3 text-[12.5px] grid gap-0.5">{i.c && <div className="muted"><span className="ok">✔</span> Class Req: {cap(i.c)}</div>}{Object.entries(i.req).filter(([k]) => !['classRequirement', 'level', 'skills'].includes(k)).map(([k, v]) => <div key={k} className="muted"><span className="ok">✔</span> {cap(k)} Min: {String(v)}</div>)}<div className="muted"><span className="ok">✔</span> Combat Lv. Min: {i.l}</div></div>}
      {compact && i.c && <div className="mt-2 text-xs muted">{cap(i.c)} only</div>}
      {shownIds.length > 0 && <div className="mt-3 grid gap-0.5 text-[13px]">{shownIds.map(([k, v]) => { const n = val(v); const { label, pct } = idLabel(k); const bad = /Cost/.test(label) ? n > 0 : n < 0; return <div key={k} className="flex justify-between gap-3"><span className={bad ? 'neg' : 'pos'}>{n > 0 ? '+' : ''}{n}{pct ? '%' : ''}</span><span className="muted text-right truncate">{label}</span></div>; })}{compact && ids.length > 5 && <div className="gray text-xs">+{ids.length - 5} more…</div>}</div>}
      {i.mt && <div className="mt-2 text-[12.5px]" style={{ color: '#55ffff' }}>{i.mt.map(m => <div key={m}>+{m}</div>)}</div>}
      {i.ps ? <div className="mt-3 text-xs muted">[{'◯ '.repeat(i.ps).trim()}] Powder Slots</div> : null}
      <div className="mt-3 text-xs font-bold tracking-wide" style={{ color }}>{i.t === 'ingredient' ? 'Crafting Ingredient' : `${cap(i.r)} Item`}{i.rs ? <span className="text-[#ff5555] font-normal"> · {cap(i.rs)}</span> : null}</div>
      {!compact && i.lore && <div className="mt-2 text-xs italic gray leading-relaxed">{i.lore}</div>}
      {i.prof && <div className="mt-1 text-xs muted">Used in: {i.prof.map(cap).join(', ')}</div>}
    </div>
  );
}
const useStoreSnapshot = () => getState().loadout;
function Loadout({ onClose }: { onClose: () => void }) {
  const { items } = useData(); const loadout = useStore(s => s.loadout);
  const byName = useMemo(() => new Map((items || []).map(i => [i.n, i])), [items]);
  const [pick, setPick] = useState<string | null>(null); const [pq, setPq] = useState('');
  const eq = SLOTS.map(s => ({ ...s, item: loadout[s.k] ? byName.get(loadout[s.k]) : undefined }));
  const totals = useMemo(() => {
    const t: Record<string, number> = {};
    for (const { item } of eq) if (item) { for (const [k, v] of Object.entries(item.base || {})) if (!/Damage/.test(k)) t[k] = (t[k] || 0) + val(v); for (const [k, v] of Object.entries(item.ids || {})) t[k] = (t[k] || 0) + val(v); }
    return Object.entries(t).filter(([, v]) => v).sort((a, b) => (a[0].startsWith('base') ? -1 : 0) - (b[0].startsWith('base') ? -1 : 0) || Math.abs(b[1]) - Math.abs(a[1]));
  }, [loadout, byName]);
  const req = useMemo(() => { const r: Record<string, number> = { level: 0 }; for (const { item } of eq) if (item?.req) for (const [k, v] of Object.entries(item.req)) if (typeof v === 'number') r[k] = Math.max(r[k] || 0, v); return r; }, [loadout, byName]);
  const slot = SLOTS.find(s => s.k === pick);
  const options = useMemo(() => slot && items ? items.filter(i => slot.match(i) && (!pq || norm(i.n).includes(norm(pq)))).sort((a, b) => b.l - a.l).slice(0, 80) : [], [slot, items, pq]);
  return (
    <Sheet label="Gear loadout" variant="drawer" width={520} onClose={onClose}>
      <aside>
        <div className="sticky top-0 z-10 navbar px-5 h-16 flex items-center justify-between"><h2 className="t-page !text-[1.125rem]">Gear Loadout</h2><div className="flex gap-2"><button className="btn btn-ghost text-xs" onClick={() => setState(() => ({ loadout: {} }))}>Clear</button><button className="btn !p-2" onClick={onClose}><Icon n="x" /></button></div></div>
        <div className="p-5 grid gap-5">
          <div className="grid grid-cols-3 gap-2.5">
            {eq.map(s => <button key={s.k} onClick={() => { setPick(s.k); setPq(''); }} className="panel-flat p-3 text-left min-h-[82px] hover:bg-[var(--surface3)]" style={s.item ? { outline: `2px solid ${RARITY[s.item.r]}` } : pick === s.k ? { outline: '2px solid var(--gold)' } : {}}>
              <div className="text-[10px] uppercase tracking-[.16em] font-semibold text-[var(--ink3)]">{s.label}</div>
              {s.item ? <><div className="font-semibold text-sm mt-1 leading-tight" style={{ color: RARITY[s.item.r] }}>{s.item.n}</div><div className="text-[11px] text-[var(--ink3)] mt-0.5">Lv {s.item.l}</div></> : <div className="text-sm text-[var(--ink3)] mt-1">+ Empty</div>}
            </button>)}
          </div>
          {slot && (
            <div className="panel p-4 fade-in">
              <div className="flex items-center justify-between mb-3"><div className="font-display text-[var(--gold)]">Choose {slot.label}</div>{loadout[slot.k] && <button className="text-xs text-[var(--danger)]" onClick={() => setState(s => ({ loadout: { ...s.loadout, [slot.k]: '' } }))}>Unequip</button>}</div>
              <input className="input mb-2" autoFocus placeholder={`Search ${slot.label.toLowerCase()}s`} value={pq} onChange={e => setPq(e.target.value)} />
              <div className="max-h-64 overflow-y-auto grid">{options.map(i => <button key={`${i.n}|${i.t}|${i.s || ''}|${i.l}|${i.r}`} className="qrow !py-2" onClick={() => { setState(s => ({ loadout: { ...s.loadout, [slot.k]: i.n } })); setPick(null); }}><span className="mono text-xs text-[var(--ink3)] w-8">{i.l}</span><span className="font-semibold text-sm flex-1 truncate" style={{ color: RARITY[i.r] }}>{i.n}</span><span className="text-xs text-[var(--ink3)]">{cap(i.s)}</span></button>)}</div>
            </div>
          )}
          <div className="panel p-5">
            <div className="flex items-center justify-between mb-3"><h3 className="dh-sec">Build Totals</h3><span className="chip">Requires Lv. {req.level || 0}</span></div>
            <div className="flex flex-wrap gap-2 mb-4">{['strength', 'dexterity', 'intelligence', 'defence', 'agility'].map(k => <span key={k} className="chip">{cap(k).slice(0, 3)} <b className="text-[var(--ink)]">{req[k] || 0}</b></span>)}</div>
            {totals.length === 0 ? <p className="text-sm text-[var(--ink3)]">Equip items to see your combined stats.</p> :
              <div className="grid gap-1 text-sm">{totals.map(([k, v]) => { const { label, pct } = idLabel(k); const bad = /Cost/.test(label) ? v > 0 : v < 0; return <div key={k} className="flex justify-between border-b border-[var(--goldfaint)] py-1"><span className="text-[var(--ink2)]">{label}</span><span className="mono font-semibold" style={{ color: bad ? 'var(--danger)' : 'var(--emerald)' }}>{v > 0 ? '+' : ''}{v.toLocaleString()}{pct ? '%' : ''}</span></div>; })}</div>}
            <p className="text-[11px] text-[var(--ink3)] mt-3">Identifications use their maximum roll.</p>
          </div>
        </div>
      </aside>
    </Sheet>
  );
}
