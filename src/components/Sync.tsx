import { wynnPlayer, wynnChar } from '../wynn';
import { asset } from '../asset';
import { useEffect, useRef, useState } from 'react';
import { getState, setState, useStore } from '../store';
import { useData } from '../data';
import type { Character, Sync, SyncReport } from '../types';
import { cap, scoreSync, toast } from '../util';
import Icon from './Icon';
import { Collapse } from './Disclose';
import Sheet from './Modal';
import { Tile, Tiles } from './Hub';

export const classImg = (t: string) => {
  const k = t.toLowerCase();
  const m: Record<string, string> = { knight: 'warrior', darkwizard: 'mage', hunter: 'archer', ninja: 'assassin', skyseer: 'shaman' };
  return asset(`assets/class-${m[k] || k}.png`);
};

const modes = (g: any): string[] => {
  if (!g) return [];
  if (Array.isArray(g)) return g.filter(Boolean).map(String);
  if (typeof g === 'string' && g && g !== 'list0') return [g];
  if (typeof g === 'object') return Object.entries(g).filter(([, v]) => v && v !== 0).map(([k]) => k);
  return [];
};

function asChar(id: string, c: any): Character {
  return {
    id, type: c.type, nickname: c.nickname, level: c.level, totalLevel: c.totalLevel,
    quests: Array.isArray(c.quests) ? c.quests : [],
    dungeons: c.dungeons?.list || {}, raids: c.raids?.list || {},
    discoveries: c.discoveries, gamemode: modes(c.gamemode), contentCompletion: c.contentCompletion,
  };
}

async function fetchChar(username: string, id: string): Promise<any | null> {
  try {
    const { status, data } = await wynnChar(username, id);
    if (status !== 200) return null;
    return data;
  } catch { return null; }
}

export async function fetchPlayer(username: string, wiki: { name: string; title: string }[]): Promise<Sync> {
  const { status, data: d } = await wynnPlayer(username);
  if (status === 404) throw new Error('Player not found');
  if (status !== 200) throw new Error(`Wynncraft API error (${status})`);
  if (d.Error || d.error) throw new Error(d.Error || d.error);
  let characters: Character[] = Object.entries(d.characters || {}).map(([id, c]: [string, any]) => asChar(id, c));
  characters.sort((a, b) => b.level - a.level || a.type.localeCompare(b.type));
  const activeId = characters.find(c => c.id === d.activeCharacter)?.id || characters[0]?.id;
  // Refresh the active character from the dedicated endpoint so quest lists apply immediately
  if (activeId) {
    const c = await fetchChar(d.username, activeId);
    if (c) characters = characters.map(ch => ch.id === activeId ? asChar(ch.id, { ...ch, ...c, quests: c.quests ?? ch.quests, dungeons: c.dungeons ?? { list: ch.dungeons }, raids: c.raids ?? { list: ch.raids } }) : ch);
  }
  const report = buildReport(characters, activeId, false, wiki);
  return { username: d.username, rank: d.supportRank || d.rank, fetchedAt: Date.now(), characters, activeId, merge: false, report };
}

function buildReport(characters: Character[], activeId: string | undefined, merge: boolean, wiki: { name: string; title: string }[]): SyncReport {
  const names = merge ? [...new Set(characters.flatMap(c => c.quests))] : (characters.find(c => c.id === activeId) || characters[0])?.quests || [];
  const s = scoreSync(names, wiki);
  return { api: s.api, matched: s.matched, unmatched: s.unmatched };
}


const GM: Record<string, string> = { hardcore: 'HC', ironman: 'IM', ultimate_ironman: 'UIM', craftsman: 'CRAFT', hunted: 'HUNT', defeated: 'DEF' };
export const gmBadge = (g: string) => GM[g] || g.slice(0, 4).toUpperCase();
const isFine = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

/** Fetch the chosen character again and make it the active one (updates quest state + toast). */
export async function applyChar(c: Character, username: string, wiki: { name: string; title: string }[]) {
  let next = c;
  const fresh = await fetchChar(username, c.id);
  if (fresh) next = asChar(c.id, { ...c, ...fresh, quests: fresh.quests ?? c.quests });
  setState(s => {
    const characters = (s.sync?.characters || []).map(x => x.id === next.id ? next : x);
    const report = buildReport(characters, next.id, !!s.sync?.merge, wiki);
    return { sync: { ...s.sync!, characters, activeId: next.id, report } };
  });
  const report = getState().sync?.report;
  toast(`Synced ${report?.matched ?? next.quests.length} quests from ${cap(next.type.toLowerCase())} Lv ${next.level}`);
  return next;
}

/** Character selection: slim "All characters" toggle + a compact 3/4-col Tile grid (every tile visible; scroll only past 30). */
export function CharTiles({ chars, activeId, busyId, onPick, merge, onMerge }: { chars: Character[]; activeId?: string; busyId?: string | null; onPick: (c: Character) => void; merge?: boolean; onMerge?: () => void }) {
  const list = [...chars].sort((a, b) => b.level - a.level || a.type.localeCompare(b.type));
  const n = list.length;
  return (
    <div className={`char-picker ${n > 30 ? 'is-scroll' : ''} ${n > 18 ? 'is-tight' : ''}`}>
      {onMerge && (
        <button type="button" className="char-merge" data-on={!!merge} onClick={onMerge} aria-pressed={!!merge}>
          <span className="check" data-on={!!merge}><Icon n="check" s={11} /></span>
          All characters
          <span className="t-meta">{n}</span>
        </button>
      )}
      <div className="char-grid" role="listbox" aria-label="Characters">
        <Tiles cols={3} dcols={4} fit={false}>
          {list.map(c => (
            <Tile key={c.id} compact className="char-row" icon={<img src={classImg(c.type)} className="pixel" alt="" />} title={cap(c.type.toLowerCase())}
              meta={`Level ${c.level}`} gm={(c.gamemode || []).slice(0, 2).map(gmBadge)} on={c.id === activeId} busy={busyId === c.id} onClick={() => onPick(c)}
              trailing={c.id === activeId ? <Icon n="check" s={14} className="tile-check" /> : null} />
          ))}
        </Tiles>
      </div>
    </div>
  );
}

/** Username form + character list, shared by the sync popover and the Quests first-run card. */
export function UsernameForm({ name, setName, busy, onSubmit, autoFocus }: { name: string; setName: (s: string) => void; busy: boolean; onSubmit: () => void; autoFocus?: boolean }) {
  return (
    <form role="search" action="" className="flex gap-2" autoComplete="off" onSubmit={e => { e.preventDefault(); onSubmit(); }}>
      <input className="input" type="search" name="wynn-ign" id="wynn-ign" placeholder="In-game name" value={name} onChange={e => setName(e.target.value)}
        autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="text" enterKeyHint="go"
        autoFocus={autoFocus && isFine()} data-lpignore="true" data-1p-ignore="true" data-form-type="other" />
      <button type="submit" className="btn btn-gold shrink-0" disabled={busy || !name.trim()}>{busy ? 'Loading…' : 'Go'}</button>
    </form>
  );
}

export default function SyncModal({ onClose, anchor }: { onClose: () => void; anchor?: { top: number; right: number } | null }) {
  const { quests } = useData();
  const sync = useStore(s => s.sync);
  const [name, setName] = useState(sync?.username || '');
  const [edit, setEdit] = useState(!sync);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const chars = sync?.characters || [];
  const showList = !!sync && !edit;

  const run = async (u = name) => {
    if (!u.trim()) return;
    setBusy(true); setErr('');
    try {
      const s = await fetchPlayer(u, quests);
      setState(() => ({ sync: s, skipLink: false }));
      setEdit(false);
      const ch = s.characters.find(c => c.id === s.activeId) || s.characters[0];
      toast(`Synced ${s.report?.matched ?? ch?.quests.length ?? 0} quests from ${cap(ch?.type.toLowerCase())} Lv ${ch?.level}`);
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  };
  const pick = async (c: Character) => { setPicking(c.id); await applyChar(c, sync?.username || name, quests); setPicking(null); onClose(); };

  const toggleMerge = () => setState(s => {
    if (!s.sync) return {};
    const merge = !s.sync.merge;
    const report = buildReport(s.sync.characters, s.sync.activeId, merge, quests);
    toast(merge ? `Synced ${report.matched} quests across ${s.sync.characters.length} characters` : 'Using the selected character only');
    return { sync: { ...s.sync, merge, report } };
  });
  const report = sync?.report;

  return (
    <Sheet label="Character sync" variant="anchor" width={480} anchor={anchor} onClose={onClose} fit>
      <div className="sync-pop">
        <div className="sync-head">
          <h2 className="t-page !text-[1.0625rem] flex-1 t-ell">{showList ? `${sync!.username}'s characters` : 'Link your profile'}</h2>
          {showList && <button className="btn btn-ghost !p-1.5" aria-label="Refresh" disabled={busy} onClick={() => run(sync!.username)}><Icon n="refresh" s={16} className={busy ? 'animate-spin' : ''} /></button>}
          <button className="btn btn-ghost !p-1.5" onClick={onClose} aria-label="Close"><Icon n="x" s={16} /></button>
        </div>
        {!showList && <>
          <UsernameForm name={name} setName={setName} busy={busy} onSubmit={() => run()} autoFocus />
          <p className="t-meta">Enter your Minecraft username, then pick a character.</p>
        </>}
        {err && <p className="t-meta !text-[var(--danger)]">{err}</p>}
        {busy && !showList && <p className="t-meta">Loading characters…</p>}
        {showList && <>
          <CharTiles chars={chars} activeId={sync!.activeId} busyId={picking} onPick={pick} merge={!!sync!.merge} onMerge={toggleMerge} />
          <div className="sync-foot">
            <button type="button" className="ml-auto t-meta underline" onClick={() => setReportOpen(o => !o)} aria-expanded={reportOpen}>{report ? `${report.matched}/${report.api} matched` : 'Report'}</button>
            <button type="button" className="t-meta underline" onClick={() => { setEdit(true); setName(''); }}>Different name</button>
          </div>
          <Collapse open={reportOpen}>
            <div className="pt-3 t-meta !text-[var(--ink2)]">
              {report && <p>{report.matched} of {report.api} API quests matched the journal{sync!.merge ? ' (all characters)' : ''}.</p>}
              {report && report.unmatched.length > 0 && <p className="mt-1 text-[var(--ink3)]">Not in journal: {report.unmatched.join(', ')}</p>}
              <button type="button" className="mt-1 underline text-[var(--ink3)]" onClick={() => { setState(() => ({ sync: undefined })); onClose(); }}>Disconnect</button>
            </div>
          </Collapse>
        </>}
      </div>
    </Sheet>
  );
}
