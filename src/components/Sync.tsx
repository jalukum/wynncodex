import { wynnPlayer, wynnChar, wynnAbilities } from '../wynn';
import { authNotice, primaryProfile, useAuth, type Profile } from '../auth';
import { SignInButton, SignInPanel, SignedInLine } from './Account';
import { asset } from '../asset';
import { useEffect, useRef, useState } from 'react';
import { getState, go, setState, useStore } from '../store';
import { useData } from '../data';
import type { CharAbilities, Character, Sync, SyncReport } from '../types';
import { cap, scoreSync, toast } from '../util';
import Icon from './Icon';
import { Collapse } from './Disclose';
import Sheet from './Modal';
import { Tile, Tiles } from './Hub';

const RESKIN: Record<string, string> = { knight: 'warrior', darkwizard: 'mage', hunter: 'archer', ninja: 'assassin', skyseer: 'shaman' };
/** Base class for a character type (reskins map to their base class). */
export const classKey = (t: string) => { const k = (t || '').toLowerCase(); return RESKIN[k] || k; };
export const classImg = (t: string) => asset(`assets/class-${classKey(t)}.png`);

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
    ...(c.skillPoints && typeof c.skillPoints === 'object' ? { skillPoints: c.skillPoints } : {}),
  };
}

async function fetchChar(username: string, id: string): Promise<any | null> {
  try {
    const { status, data } = await wynnChar(username, id);
    if (status !== 200) return null;
    return data;
  } catch { return null; }
}

/** Unlocked ability-tree nodes (character_build_access). Hidden/denied -> { hidden: true }; network trouble -> undefined (keep what we had). */
export async function fetchAbilities(user: string, id: string): Promise<CharAbilities | undefined> {
  try {
    const { status, data } = await wynnAbilities(user, id);
    if (status === 200 && Array.isArray(data)) {
      const ids: string[] = [], links: string[] = [];
      for (const n of data) { if (n?.type === 'ability' && n.meta?.id) ids.push(String(n.meta.id)); else if (n?.type === 'connector' && n.coordinates) links.push(`${n.coordinates.x},${n.coordinates.y}`); }
      return { ids, links, at: Date.now() };
    }
    if (status === 403 || status === 401 || status === 200) return { ids: [], links: [], at: Date.now(), hidden: true };
  } catch { /* keep previous */ }
  return undefined;
}
const withAbil = (c: Character, a: CharAbilities | undefined, prev?: Character) => ({ ...c, ...(a ? { abilities: a } : prev?.abilities ? { abilities: prev.abilities } : {}) });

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
    const who = d.username;
    const [c, ab] = await Promise.all([fetchChar(who, activeId), fetchAbilities(who, activeId)]);
    const prev = getState().sync; const old = prev && (prev.uuid === d.uuid || prev.username === d.username) ? prev.characters.find(x => x.id === activeId) : undefined;
    characters = characters.map(ch => ch.id === activeId ? withAbil(c ? asChar(ch.id, { ...ch, ...c, quests: c.quests ?? ch.quests, dungeons: c.dungeons ?? { list: ch.dungeons }, raids: c.raids ?? { list: ch.raids } }) : ch, ab, old) : ch);
  }
  const report = buildReport(characters, activeId, false, wiki);
  return { username: d.username, uuid: d.uuid, rank: d.supportRank || d.rank, fetchedAt: Date.now(), characters, activeId, merge: false, report };
}

/** Load the signed-in user's own profile (by UUID, through the relay with their OAuth token) and make it the linked one. */
export async function syncOwn(profile: Profile, wiki: { name: string; title: string }[]): Promise<Sync> {
  const s = { ...(await fetchPlayer(profile.uuid, wiki)), own: true };
  setState(() => ({ sync: s, skipLink: false }));
  const ch = s.characters.find(c => c.id === s.activeId) || s.characters[0];
  toast(`Synced ${s.report?.matched ?? ch?.quests.length ?? 0} quests from ${cap(ch?.type.toLowerCase())} Lv ${ch?.level}`);
  return s;
}
/** Re-read skill points + ability tree for the active character (Character page "Sync" button). */
export async function refreshBuild(): Promise<Character | undefined> {
  const s0 = getState().sync; const c = s0 && (s0.characters.find(x => x.id === s0.activeId) || s0.characters[0]); if (!s0 || !c) return;
  const [fresh, ab] = await Promise.all([fetchChar(s0.username, c.id), fetchAbilities(s0.username, c.id)]);
  let next = fresh ? asChar(c.id, { ...c, ...fresh, quests: fresh.quests ?? c.quests, dungeons: fresh.dungeons ?? { list: c.dungeons }, raids: fresh.raids ?? { list: c.raids } }) : c;
  next = withAbil(next, ab, c);
  setState(s => s.sync && s.sync.username === s0.username ? { sync: { ...s.sync, characters: s.sync.characters.map(x => x.id === next.id ? next : x) } } : {});
  if (!fresh && !ab) throw new Error('Could not reach the Wynncraft API');
  return next;
}
/** Is this synced profile one of the signed-in account's own linked players? */
export const isOwn = (sync: Sync | undefined, profiles: Profile[] = []) =>
  !!sync && profiles.some(p => (sync.uuid && p.uuid.replace(/-/g, '') === sync.uuid.replace(/-/g, '')) || p.username.toLowerCase() === sync.username.toLowerCase());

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
  const [fresh, ab] = await Promise.all([fetchChar(username, c.id), fetchAbilities(username, c.id)]);
  if (fresh) next = asChar(c.id, { ...c, ...fresh, quests: fresh.quests ?? c.quests });
  next = withAbil(next, ab, c);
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

export default function SyncModal({ onClose }: { onClose: () => void }) {
  const { journal } = useData();
  const sync = useStore(s => s.sync);
  const auth = useAuth();
  const signed = !!auth && !auth.expired && auth.profiles.length > 0;
  const me = primaryProfile(auth);
  const own = signed && isOwn(sync, auth!.profiles);
  const [name, setName] = useState(sync && !own ? sync.username : '');
  const [edit, setEdit] = useState(!sync);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const [err, setErr] = useState(() => authNotice(true));
  const [reportOpen, setReportOpen] = useState(false);
  const chars = sync?.characters || [];
  const showList = !!sync && !edit;

  const wrap = async (f: () => Promise<unknown>) => { setBusy(true); setErr(''); try { await f(); setEdit(false); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  const run = (u = name) => u.trim() ? wrap(async () => {
    const s = await fetchPlayer(u, journal);
    setState(() => ({ sync: { ...s, own: signed && isOwn(s, auth!.profiles) }, skipLink: false }));
    const ch = s.characters.find(c => c.id === s.activeId) || s.characters[0];
    toast(`Synced ${s.report?.matched ?? ch?.quests.length ?? 0} quests from ${cap(ch?.type.toLowerCase())} Lv ${ch?.level}`);
  }) : undefined;
  const mine = (p: Profile | undefined = me) => p ? wrap(() => syncOwn(p, journal)) : undefined;
  const refresh = () => own && sync?.uuid ? mine(auth!.profiles.find(p => isOwn({ ...sync, characters: [] }, [p])) || me) : run(sync!.username);
  const pick = async (c: Character) => { setPicking(c.id); await applyChar(c, sync?.uuid || sync?.username || name, journal); setPicking(null); onClose(); };

  const toggleMerge = () => setState(s => {
    if (!s.sync) return {};
    const merge = !s.sync.merge;
    const report = buildReport(s.sync.characters, s.sync.activeId, merge, journal);
    toast(merge ? `Synced ${report.matched} quests across ${s.sync.characters.length} characters` : 'Using the selected character only');
    return { sync: { ...s.sync, merge, report } };
  });
  const report = sync?.report;
  const browse = <>
    <UsernameForm name={name} setName={setName} busy={busy} onSubmit={() => run()} autoFocus={signed} />
    <p className="t-meta">Shows only what that player made public.</p>
  </>;
  const title = showList ? `${sync!.username}'s characters` : signed ? 'Browse a public profile' : 'Link your profile';

  return (
    <Sheet label="Character sync" width={480} onClose={onClose}>
      <div className="sync-pop">
        <div className="sync-head">
          <h2 className="t-page !text-[1.0625rem] flex-1 t-ell">{title}</h2>
          {showList && <button className="btn btn-ghost !p-1.5" aria-label="Refresh" disabled={busy} onClick={refresh}><Icon n="refresh" s={16} className={busy ? 'animate-spin' : ''} /></button>}
          <button className="btn btn-ghost !p-1.5" onClick={onClose} aria-label="Close"><Icon n="x" s={16} /></button>
        </div>
        {!showList && (signed
          ? <>{browse}{me && <button type="button" className="btn w-full justify-center" disabled={busy} onClick={() => mine()}><Icon n="user" s={15} />Back to my profile ({me.username})</button>}</>
          : <SignInPanel returnTo={location.hash || '#/quests'} blurb="Syncs your own characters, quests and live map position. Wynncraft asks what to share; the sign-in stays on this device." secondary={browse} secondaryOpen={!!sync} />)}
        {err && <p className="t-meta !text-[var(--danger)]">{err}</p>}
        {busy && !showList && <p className="t-meta">Loading characters…</p>}
        {showList && <>
          {signed && auth!.profiles.length > 1 && own && (
            <div className="opt-grid prof-pick" style={{ ['--oc' as any]: Math.min(3, auth!.profiles.length) }}>
              {auth!.profiles.map(p => <button key={p.uuid} type="button" className="opt" data-on={isOwn({ ...sync!, characters: [] }, [p])} disabled={busy} onClick={() => mine(p)}><span className="t-ell">{p.username}</span></button>)}
            </div>
          )}
          <CharTiles chars={chars} activeId={sync!.activeId} busyId={picking} onPick={pick} merge={!!sync!.merge} onMerge={toggleMerge} />
          <button type="button" className="btn w-full justify-center" onClick={() => { onClose(); go('/items/me'); }}><Icon n="sword" s={15} />Skills, ability tree & gear</button>
          <div className="sync-foot">
            <button type="button" className="ml-auto t-meta underline" onClick={() => setReportOpen(o => !o)} aria-expanded={reportOpen}>{report ? `${report.matched}/${report.api} matched` : 'Report'}</button>
            <button type="button" className="t-meta underline" onClick={() => { setEdit(true); setName(''); setErr(''); }}>{signed ? 'Other player' : 'Different name'}</button>
          </div>
          <Collapse open={reportOpen}>
            <div className="pt-3 t-meta !text-[var(--ink2)]">
              {report && <p>{report.matched} of {report.api} API quests matched the journal{sync!.merge ? ' (all characters)' : ''}.</p>}
              {report && report.unmatched.length > 0 && <p className="mt-1 text-[var(--ink3)]">Not in journal: {report.unmatched.join(', ')}</p>}
              <button type="button" className="mt-1 underline text-[var(--ink3)]" onClick={() => { setState(() => ({ sync: undefined })); onClose(); }}>Disconnect</button>
            </div>
          </Collapse>
          {signed && !own && <button type="button" className="btn w-full justify-center" disabled={busy} onClick={() => mine()}><Icon n="user" s={15} />Back to my profile ({me!.username})</button>}
          {signed ? <SignedInLine /> : <SignInPanel returnTo={location.hash || '#/quests'} />}
        </>}
      </div>
    </Sheet>
  );
}
