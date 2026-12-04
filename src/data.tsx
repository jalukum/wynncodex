import { asset } from './asset';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Dungeon, DiscoveryRegion, Item, LevelBracket, MiniQuest, Quest } from './types';
import { norm, resolveApiQuest, wikiIndex } from './util';
import { activeChar, State, useStore } from './store';
export type Data = { quests: Quest[]; miniquests: MiniQuest[]; journal: { name: string; title: string }[]; dungeons: Dungeon[]; discoveries: DiscoveryRegion[]; leveling: LevelBracket[]; items: Item[] | null; loadItems: () => void; byTitle: Map<string, Quest> };
const Ctx = createContext<Data | null>(null);
export const useData = () => useContext(Ctx)!;
const j = (u: string) => fetch(u).then(r => r.json());
export function DataProvider({ children }: { children: React.ReactNode }) {
  const [d, setD] = useState<Omit<Data, 'items' | 'loadItems' | 'byTitle' | 'journal'> | null>(null);
  const [items, setItems] = useState<Item[] | null>(null); const [want, setWant] = useState(false);
  useEffect(() => { Promise.all(['quests', 'miniquests', 'dungeons', 'discoveries', 'leveling'].map(n => j(asset(`data/${n}.json`)))).then(([quests, miniquests, dungeons, discoveries, leveling]) => setD({ quests, miniquests, dungeons, discoveries, leveling })); }, []);
  useEffect(() => { if (want && !items) j(asset('data/items.json')).then(setItems); }, [want]);
  const byTitle = useMemo(() => new Map((d?.quests || []).flatMap(q => [[q.title, q], [q.name, q]] as [string, Quest][])), [d]);
  const journal = useMemo(() => [...(d?.quests || []), ...(d?.miniquests || [])], [d]);
  if (!d) return <Loading />;
  return <Ctx.Provider value={{ ...d, journal, items, loadItems: () => setWant(true), byTitle }}>{children}</Ctx.Provider>;
}
function Loading() {
  return <div className="min-h-screen grid place-items-center"><div className="text-center"><img src={asset('assets/logo.png')} className="w-64 mx-auto" alt="Wynncraft" /><p className="font-display text-[var(--gold)] mt-4 tracking-widest text-sm">Opening your journal…</p></div></div>;
}
// completion helpers
export function syncedQuestSet(s: State) { const c = activeChar(s); return new Set((c?.quests || []).map(norm)); }
export function useQuestDone() {
  const overrides = useStore(s => s.quests); const sync = useStore(s => s.sync);
  const data = useContext(Ctx);
  const quests = data?.quests || []; const miniquests = data?.miniquests || [];
  return useMemo(() => {
    const idx = wikiIndex([...quests, ...miniquests]);
    const names = new Set<string>();
    const list = sync?.merge ? (sync.characters || []) : ([sync?.characters.find(c => c.id === sync?.activeId) || sync?.characters[0]].filter(Boolean) as { quests?: string[] }[]);
    for (const ch of list) for (const n of ch.quests || []) {
      const w = resolveApiQuest(n, idx);
      names.add(norm(w || n));
    }
    return (q: { name: string; title: string }) => {
      if (names.has(norm(q.name)) || names.has(norm(q.title))) return true;
      return overrides[q.title] === 'done';
    };
  }, [quests, miniquests, overrides, sync]);
}
export function useDungeonDone() {
  const dn = useStore(s => s.dungeons); const sync = useStore(s => s.sync);
  return useMemo(() => {
    const c = sync?.characters.find(c => c.id === sync.activeId) || sync?.characters[0];
    const clears: Record<string, number> = {}; for (const [k, v] of Object.entries({ ...(c?.dungeons || {}), ...(c?.raids || {}) })) clears[norm(k)] = v;
    return (d: { name: string }) => { const k = norm(d.name); const manual = dn[d.name]; return { done: manual ?? !!clears[k], clears: clears[k] || 0 }; };
  }, [dn, sync]);
}
