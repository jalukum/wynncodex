import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../data';
import { go } from '../store';
import { norm, RARITY } from '../util';
import Icon from './Icon';
import { goQuest } from './Header';
import Sheet from './Modal';
type R = { kind: string; label: string; sub: string; color?: string; act: () => void };
export default function Search({ onClose }: { onClose: () => void }) {
  const { quests, dungeons, discoveries, items, loadItems } = useData(); useEffect(loadItems, []);
  const [q, setQ] = useState(''); const [i, setI] = useState(0); const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const res = useMemo<R[]>(() => {
    const s = norm(q); if (!s) return quests.slice(0, 6).map(x => ({ kind: 'Quest', label: x.name, sub: `Lv. ${x.level} · ${x.region}`, act: () => goQuest(x.title) }));
    const score = (n: string) => { const v = norm(n); return v.startsWith(s) ? 2 : v.includes(s) ? 1 : 0; };
    const out: (R & { sc: number })[] = [];
    for (const x of quests) { const sc = score(x.name) || (norm(x.startNpc).includes(s) ? .5 : 0); if (sc) out.push({ sc: sc + .3, kind: 'Quest', label: x.name, sub: `Lv. ${x.level} · ${x.startNpc}`, act: () => goQuest(x.title) }); }
    for (const d of dungeons) { const sc = score(d.name); if (sc) out.push({ sc: sc + .2, kind: { dungeon: 'Dungeon', corrupted: 'Corrupted', raid: 'Raid', altar: 'Boss Altar' }[d.kind], label: d.name, sub: `Lv. ${d.minLevel}${d.boss ? ' · ' + d.boss : ''}`, act: () => go('/dungeons/' + encodeURIComponent(d.name)) }); }
    for (const g of discoveries) for (const d of g.discoveries) { const sc = score(d.name); if (sc) out.push({ sc: sc + .1, kind: 'Discovery', label: d.name, sub: g.region, act: () => go('/discoveries/' + encodeURIComponent(d.name)) }); }
    if (items) for (const it of items) { const sc = score(it.n); if (sc) out.push({ sc, kind: 'Item', label: it.n, sub: `Lv. ${it.l} ${it.s || it.t}`, color: RARITY[it.r], act: () => go('/items/' + encodeURIComponent(it.n)) }); if (out.length > 400) break; }
    return out.sort((a, b) => b.sc - a.sc).slice(0, 14);
  }, [q, items]);
  useEffect(() => setI(0), [q]);
  const pick = (r?: R) => { if (!r) return; r.act(); onClose(); };
  return (
    <Sheet label="Search" variant="top" width={620} onClose={onClose}>
      <div>
        <div className="flex items-center gap-3 px-4 border-b border-[var(--goldline)]"><span className="text-[var(--gold)]"><Icon n="search" /></span>
          <input ref={ref} type="search" inputMode="search" name="codex-q" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="search" className="flex-1 bg-transparent py-4 outline-none text-[1.02rem] placeholder:text-[var(--ink3)]" placeholder="Search quests, items, dungeons, discoveries…" value={q} onChange={e => setQ(e.target.value)}
            onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(i + 1, res.length - 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(i - 1, 0)); } if (e.key === 'Enter') pick(res[i]); if (e.key === 'Escape') onClose(); }} />
          <button className="btn btn-ghost !p-1.5 shrink-0" onClick={onClose} aria-label="Close"><Icon n="x" s={16} /></button></div>
        <div className="search-results overflow-y-auto p-2">
          {res.length === 0 && <p className="text-center text-sm text-[var(--ink3)] py-8">Nothing found in the codex.</p>}
          {res.map((r, k) => <button key={r.kind + r.label + k} onMouseEnter={() => setI(k)} onClick={() => pick(r)} className="qrow !py-2.5" data-on={k === i}><span className="text-[10px] uppercase tracking-[.14em] font-semibold text-[var(--ink3)] w-20 shrink-0">{r.kind}</span><span className="flex-1 min-w-0"><span className="block font-semibold truncate" style={r.color ? { color: r.color } : {}}>{r.label}</span><span className="block text-xs text-[var(--ink3)] truncate">{r.sub}</span></span><Icon n="chev" s={14} className="text-[var(--ink3)]" /></button>)}
        </div>
      </div>
    </Sheet>
  );
}
