import type { Coords } from './types';
export const RARITY: Record<string, string> = { mythic: '#d946ef', fabled: '#ff5555', legendary: '#55ffff', rare: '#ff55ff', unique: '#ffff55', set: '#55ff55', crafted: '#00aaaa', normal: '#e8e8e8', ingredient: '#c9b8ff' };
export const RARITY_ORDER = ['mythic', 'fabled', 'legendary', 'rare', 'unique', 'set', 'normal'];
export const norm = (s: string) => foldName(s);
/** Normalize a quest title for matching (quotes, "(Quest)", punctuation). */
export function foldName(s: string) {
  const raw = s;
  s = s.normalize('NFKC').replace(/[\u2018\u2019\u02BC]/g, "'").replace(/[\u201C\u201D]/g, '"');
  s = s.replace(/\(mini-?quest\)/ig, '').replace(/\(quest\)/ig, '').replace(/\(\d+(?:\.\d+)*\)/g, '');
  s = s.replace(/^\s*mini-?quests?\b\s*[-–—:]?\s*/i, '');
  const f = s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  // Punctuation-only titles such as the quest "???" must still be matchable; empty search stays empty.
  if (f) return f;
  return raw.trim() ? '???' : '';
}
/** Official API titles that differ from the current wiki journal name. */
export const QUEST_ALIASES: Record<string, string> = {
  // Pre-2.2 API titles still returned for players who finished the old versions.
  gravedigger: 'brothersreturn',
  poisoningthepest: 'dearlydeparted',
  // Suffix / series titles are handled by the " - " split; keep a few explicit ones.
  realmoflightithewormholes: 'thewormholes',
  realmoflightiitaproot: 'taproot',
  realmoflightiiiaheadlesshistory: 'aheadlesshistory',
  realmoflightivfindingthelight: 'findingthelight',
  realmoflightvtherealmoflight: 'therealmoflight',
};
export function wikiIndex(entries: { name: string; title: string }[]) {
  const m = new Map<string, string>();
  const add = (k: string, name: string) => { if (k && !m.has(k)) m.set(k, name); };
  for (const q of entries) {
    for (const raw of [q.name, q.title]) {
      const k = foldName(raw);
      add(k, q.name); add(k.replace(/^the/, ''), q.name);
    }
  }
  return m;
}
export function resolveApiQuest(apiName: string, index: Map<string, string>): string | null {
  const folded = foldName(apiName);
  const tryKey = (k: string) => (k && index.has(k) ? index.get(k)! : null);
  if (tryKey(folded)) return tryKey(folded);
  if (folded.startsWith('miniquest')) { const w = tryKey(folded.slice(9)); if (w) return w; }
  const alias = QUEST_ALIASES[folded];
  if (alias && tryKey(alias)) return tryKey(alias);
  const parts = apiName.split(/\s+[-–—]\s+/);
  if (parts.length > 1) {
    const after = foldName(parts[parts.length - 1]);
    if (index.has(after)) return index.get(after)!;
    const noThe = after.replace(/^the/, '');
    if (index.has(noThe)) return index.get(noThe)!;
  }
  return null;
}
export function scoreSync(apiNames: string[], wiki: { name: string; title: string }[]) {
  const index = wikiIndex(wiki);
  const matched: { api: string; wiki: string }[] = [];
  const unmatched: string[] = [];
  const wikiNames = new Set<string>();
  for (const a of apiNames) {
    const w = resolveApiQuest(a, index);
    if (w) { matched.push({ api: a, wiki: w }); wikiNames.add(w); }
    else unmatched.push(a);
  }
  return { api: apiNames.length, matched: matched.length, unmatched, wikiNames };
}

export const slug = (s: string) => encodeURIComponent(s.replace(/ /g, '_'));
export const unslug = (s: string) => decodeURIComponent(s).replace(/_/g, ' ');
export const compass = (c: Coords) => `/compass ${c.x} ${c.z}`;
export const fmtCoords = (c: Coords) => (c.y !== undefined ? `${c.x}, ${c.y}, ${c.z}` : `${c.x}, ${c.z}`);
export const cap = (s?: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
export function idLabel(k: string) {
  const raw = k.startsWith('raw');
  let s = (raw ? k.slice(3) : k).replace(/^base/, '');
  s = s.replace(/(\d)(st|nd|rd|th)/, ' $1$2').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/Defence/, 'Defence');
  return { label: cap(s.trim()).replace(/ Spell Cost/, ' Spell Cost'), pct: !raw && !/^(poison|healthRegenRaw|lifeSteal|manaSteal|manaRegen|attackTick|sprint)$/.test(k) && !k.startsWith('base') };
}
export const flashCheck = () => window.dispatchEvent(new Event('wc-check'));
export const toast = (_msg?: string) => flashCheck();
export async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
  toast(`Copied ${text}`);
}
