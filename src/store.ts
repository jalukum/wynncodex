import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Sync } from './types';
export type State = {
  theme: 'dark' | 'parchment';
  quests: Record<string, 'done' | 'undone'>; // manual overrides
  stages: Record<string, number[]>;
  notes: Record<string, string>;
  dungeons: Record<string, boolean>;
  discoveries: Record<string, boolean>;
  loadout: Record<string, string>;
  level: number;
  sync?: Sync;
  open: Record<string, boolean>;
  skipLink?: boolean;
};
const KEY = 'wynncodex.v1';
const initial: State = { theme: 'dark', quests: {}, stages: {}, notes: {}, dungeons: {}, discoveries: {}, loadout: {}, level: 0, open: {} };
let state: State = (() => { try { const p = JSON.parse(localStorage.getItem(KEY) || '{}'); return { ...initial, ...p, open: { ...initial.open, ...(p.open || {}) } }; } catch { return initial; } })();
const subs = new Set<() => void>();
export const getState = () => state;
export function setState(fn: (s: State) => Partial<State>) {
  state = { ...state, ...fn(state) };
  localStorage.setItem(KEY, JSON.stringify(state));
  subs.forEach(f => f());
}
export function replaceState(s: Partial<State>) { state = { ...initial, ...s }; localStorage.setItem(KEY, JSON.stringify(state)); subs.forEach(f => f()); }
export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => sel(state));
}
export const activeChar = (s: State) => s.sync?.characters.find(c => c.id === s.sync?.activeId) || s.sync?.characters[0];
export const myLevel = (s: State) => activeChar(s)?.level || s.level || 0;

export function useJSON<T>(url: string, enabled = true): T | null {
  const [d, setD] = useState<T | null>(null);
  useEffect(() => { if (!enabled || d) return; fetch(url).then(r => r.json()).then(setD); }, [url, enabled]);
  return d;
}
export function useHash() {
  const [h, setH] = useState(location.hash.slice(1) || '/quests');
  useEffect(() => { const f = () => setH(location.hash.slice(1) || '/quests'); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h;
}
export const go = (h: string) => { location.hash = h; };
// In-app back stack: sub-pages go "up" via history when we came from the parent, else jump to the parent route.
const cur = () => location.hash.slice(1) || '/quests';
const stack: string[] = [cur()];
export type NavKind = 'tab' | 'forward' | 'back';
let navKind: NavKind = 'tab';
addEventListener('hashchange', () => {
  const prev = stack[stack.length - 1] || cur();
  const h = cur();
  const prevSec = prev.split('/')[1] || 'quests';
  const newSec = h.split('/')[1] || 'quests';
  if (stack.length > 1 && stack[stack.length - 2] === h) {
    stack.pop();
    navKind = prevSec !== newSec ? 'tab' : 'back';
  } else {
    if (stack[stack.length - 1] !== h) stack.push(h);
    navKind = prevSec !== newSec ? 'tab' : 'forward';
  }
});
export const getNavKind = () => navKind;
export function useNavKind(): NavKind {
  useHash();
  return navKind;
}
export function back(parent: string) {
  const prev = stack[stack.length - 2];
  if (prev && prev.split('/')[1] === parent.split('/')[1]) history.back(); else go(parent);
}
/** Route parts after the section, decoded: '/quests/list/todo/Foo%20Bar' -> ['list','todo','Foo Bar'] */
export function useRoute() {
  const h = useHash(); const [, section = 'quests', ...rest] = h.split('/');
  return { section, parts: rest.filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch { return x; } }) };
}
export const enc = (s: string) => encodeURIComponent(s);

export function useOpen(key: string, def = false) {
  const stored = useStore(s => s.open?.[key]);
  const on = stored === undefined ? def : stored;
  const set = (v: boolean | ((b: boolean) => boolean)) => setState(s => {
    const cur = s.open?.[key] === undefined ? def : !!s.open[key];
    const next = typeof v === 'function' ? (v as (b: boolean) => boolean)(cur) : v;
    return { open: { ...(s.open || {}), [key]: next } };
  });
  return [on, () => set(b => !b), set] as const;
}
