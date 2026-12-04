import { asset } from '../asset';
import { useMemo, useState } from 'react';
import { useData, useQuestDone } from '../data';
import { back, go, myLevel, setState, useOpen, useStore } from '../store';
import type { Character, MiniQuest, Quest, Stage, Sync } from '../types';
import { slug, unslug, cap } from '../util';
import Compass from '../components/Compass';
import Icon from '../components/Icon';
import Ico from '../components/Ico';
import { EmeraldIcon } from '../components/Emerald';
import { goQuest } from '../components/Header';
import { Collapse, celebrate } from '../components/Disclose';
import { Browse, Detail, ListRow, PageHeader, Tile, Tiles } from '../components/Hub';
import { CharTiles, UsernameForm, applyChar, classImg, fetchPlayer, isOwn, syncOwn } from '../components/Sync';
import { SignInPanel } from '../components/Account';
import { authNotice, primaryProfile, useAuth } from '../auth';
const DIFF: Record<string, string> = { easy: '#55ff55', medium: '#ffff55', hard: '#ff5555' };
const STARTS = [1, 11, 21, 31, 41, 51, 61, 71, 81, 91, 101];
const rangeOf = (a: number) => (a === 101 ? [101, 999] : [a, a + 9]);
const rangeLabel = (a: number) => (a === 101 ? '101+' : `${a}–${a + 9}`);
const keyForLevel = (l: number) => `r${STARTS[Math.min(10, Math.max(0, Math.floor((l - 1) / 10)))]}`;
const openSync = () => window.dispatchEvent(new Event('wc-open-sync'));

export default function Quests({ parts }: { parts: string[] }) {
  const { quests, miniquests, journal, byTitle } = useData(); const done = useQuestDone();
  const sync = useStore(s => s.sync); const skip = useStore(s => s.skipLink); const level = useStore(myLevel);
  const char = useStore(s => s.sync?.characters.find(c => c.id === s.sync?.activeId) || s.sync?.characters[0]);
  const doneCount = quests.filter(done).length;
  const miniDone = miniquests.filter(done).length;

  if (parts[0] === 'minis') {
    if (!sync && !skip) return <div className="page hub-page"><LinkCard /></div>;
    return <MiniQuestsPage parts={parts.slice(1)} />;
  }

  const inList = parts[0] === 'list';
  const title = inList ? parts[2] && unslug(parts[2]) : parts[0] ? unslug(parts[0]) : undefined;
  const q = title ? byTitle.get(title) : undefined;
  let key = inList ? parts[1] : q ? keyForLevel(q.level) : undefined;

  if (!sync && !skip && !key) return <div className="page hub-page"><LinkCard /></div>;

  if (!key) {
    const atLevel = level > 0 ? quests.filter(x => !done(x) && x.level <= level + 5).length : 0;
    const todo = quests.length - doneCount;
    return (
      <div className="page hub-page">
        <div className="who panel">
          {char ? <img src={classImg(char.type)} className="w-9 h-11 object-contain object-top pixel shrink-0" alt="" /> : <Ico n="quest" s={36} />}
          <div className="min-w-0 flex-1">
            <div className="t-tile t-ell !text-[1rem]">{char ? `${cap(char.type.toLowerCase())} · Lv ${char.level}` : 'Tracking manually'}</div>
            <div className="t-meta t-ell">{sync ? `${sync.username} · ` : ''}{doneCount}/{quests.length} quests done</div>
            <div className="progress"><i style={{ width: `${(doneCount / quests.length) * 100}%` }} /></div>
          </div>
          <button className="btn shrink-0" onClick={openSync}>{sync ? 'Change' : 'Link profile'}</button>
        </div>
        <Tiles cols={2} dcols={3} fill={false}>
          {(() => {
            const ic = <Ico n="quest" s={28} />; const top = (level > 0 ? 3 : 2) + 1; const total = top + STARTS.length;
            const lastSd = total % 3 === 0 ? 1 : 3 - (total % 3) + 1; const lastSm = STARTS.length % 2 === 0 ? 1 : 2;
            return [
              level > 0 && <Tile key="lvl" on icon={ic} title="At your level" meta={`${atLevel} to do · ≤${level + 5}`} onClick={() => go('/quests/list/level')} />,
              <Tile key="todo" icon={ic} title="To do" meta={`${todo} quests`} onClick={() => go('/quests/list/todo')} />,
              <Tile key="done" icon={ic} title="Completed" meta={`${doneCount} quests`} onClick={() => go('/quests/list/done')} />,
              <Tile key="minis" icon={ic} title="Mini-Quests" meta={`${miniDone}/${miniquests.length} done`} progress={miniquests.length ? miniDone / miniquests.length : 0} onClick={() => go('/quests/minis')} />,
              ...STARTS.map((a, i) => { const [lo, hi] = rangeOf(a); const inR = quests.filter(x => x.level >= lo && x.level <= hi); const n = inR.filter(done).length; return (
                <Tile key={a} icon={ic} title={`Levels ${rangeLabel(a)}`} meta={`${n}/${inR.length} done`} progress={inR.length ? n / inR.length : 0} on={level >= lo && level <= hi}
                  last={i === STARTS.length - 1 ? { sm: lastSm, sd: lastSd } : undefined} onClick={() => go(`/quests/list/r${a}`)} />
              ); }),
            ];
          })()}
        </Tiles>
      </div>
    );
  }

  // ---- list page ----
  let listTitle = 'Quests'; let list: Quest[] = [];
  if (key === 'level') { listTitle = 'At your level'; list = quests.filter(x => !done(x) && x.level <= level + 5); }
  else if (key === 'todo') { listTitle = 'To do'; list = quests.filter(x => !done(x)); }
  else if (key === 'done') { listTitle = 'Completed'; list = quests.filter(done); }
  else { const a = +key.slice(1); const [lo, hi] = rangeOf(a); listTitle = `Levels ${rangeLabel(a)}`; list = quests.filter(x => x.level >= lo && x.level <= hi); }
  list = [...list].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  const nDone = list.filter(done).length;
  const parent = `/quests/list/${key}`;
  const toggle = (x: Quest, e: React.MouseEvent) => {
    e.stopPropagation(); const on = done(x); if (!on) celebrate(e.currentTarget);
    setState(s => ({ quests: { ...s.quests, [x.title]: on ? 'undone' : 'done' } }));
  };
  const listPane = (
    <>
      <PageHeader onBack={() => back('/quests')} icon="quest" title={listTitle} sub={key === 'done' ? `${list.length} completed` : `${list.length} quests${key.startsWith('r') ? ` · ${nDone} done` : ''}`} />
      <div className="list-scroll">
        {list.length === 0 && <p className="hint-line">Nothing here yet.</p>}
        {list.map(x => { const d = done(x); return (
          <ListRow key={x.title} lead={x.level} title={x.name} meta={[x.region, x.length].filter(Boolean).join(' · ')} on={q?.title === x.title} done={d} onClick={() => go(`${parent}/${slug(x.title)}`)}
            trail={<button className="check" data-on={d} onClick={e => toggle(x, e)} aria-label={d ? 'Completed' : 'Mark complete'}><Icon n="check" s={14} /></button>} />); })}
      </div>
    </>
  );
  return <div className="page"><Browse list={listPane} hasDetail={!!q} detail={q && <QuestScroll q={q} key={q.title} onBack={() => back(parent)} backLabel={listTitle} />} /></div>;
}

function LinkCard() {
  const { journal } = useData();
  const auth = useAuth(); const me = auth && !auth.expired ? primaryProfile(auth) : undefined;
  const [name, setName] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(() => authNotice()); const [found, setFound] = useState<Sync | null>(null); const [pick, setPick] = useState<string | null>(null);
  const run = async () => { setBusy(true); setErr(''); try { const s = await fetchPlayer(name, journal); setFound({ ...s, own: !!auth && !auth.expired && isOwn(s, auth.profiles) }); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  const loadMine = async () => { if (!me) return; setBusy(true); setErr(''); try { await syncOwn(me, journal); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  const choose = async (c: Character) => {
    if (!found) return; setPick(c.id);
    setState(() => ({ sync: { ...found, activeId: c.id }, skipLink: false }));
    await applyChar(c, found.uuid || found.username, journal);
  };
  const browse = <>
    <UsernameForm name={name} setName={setName} busy={busy} onSubmit={run} />
    <p className="t-meta">Shows only what that player made public.</p>
  </>;
  return (
    <div className="link-card panel kb-pin">
      <div className="flex items-center gap-3"><Ico n="quest" s={32} /><div className="min-w-0"><h1 className="t-page">Link your Wynncraft profile</h1><p className="t-meta">We'll check off the quests your character has already completed.</p></div></div>
      {found ? <>
        <div className="t-label">{found.username} — choose your character</div>
        <CharTiles chars={found.characters} activeId={pick || undefined} busyId={pick} onPick={choose} />
        <button className="t-meta underline text-left" onClick={() => setFound(null)}>Back</button>
      </> : me ? <>
        <button className="btn btn-gold w-full justify-center" disabled={busy} onClick={loadMine}><Icon n="user" s={16} />{busy ? 'Loading characters…' : `Load ${me.username}'s characters`}</button>
      </> : <SignInPanel returnTo="#/quests" blurb="Syncs your own characters and quests, including stats you keep private. Wynncraft asks what to share." secondary={browse} />}
      {err && <p className="t-meta !text-[var(--danger)]">{err}</p>}
      <button className="btn btn-ghost w-full justify-center text-[var(--ink2)]" onClick={() => setState(() => ({ skipLink: true }))}>Skip and track manually</button>
    </div>
  );
}

function QuestScroll({ q, onBack, backLabel }: { q: Quest; onBack: () => void; backLabel: string }) {
  const { byTitle } = useData(); const done = useQuestDone(); const isDone = done(q);
  const stagesDone = useStore(s => s.stages[q.title]) || [];
  const note = useStore(s => s.notes[q.title]) || '';
  const [details, toggleDetails] = useOpen('quest.details.' + q.title, false);
  const [allStages, setAllStages] = useState(false);
  const firstOpen = q.stages.findIndex((_, i) => !stagesDone.includes(i));
  const toggleStage = (i: number) => setState(s => {
    const cur = new Set(s.stages[q.title] || []); cur.has(i) ? cur.delete(i) : cur.add(i);
    const arr = [...cur]; const all = arr.length === q.stages.length;
    return { stages: { ...s.stages, [q.title]: arr }, ...(all ? { quests: { ...s.quests, [q.title]: 'done' as const } } : {}) };
  });
  const pct = q.stages.length ? stagesDone.length / q.stages.length : 0;
  const mark = (e: React.MouseEvent) => {
    if (!isDone) celebrate(e.currentTarget);
    setState(s => ({ quests: { ...s.quests, [q.title]: isDone ? 'undone' : 'done' } }));
  };
  return (
    <article className="flex-1 flex flex-col min-h-0 detail-in">
      <Detail flush onBack={onBack} label={backLabel} right={<span className="t-row !text-[var(--gold)] pr-2">Lv. {q.level}</span>}>
        <div className="relative px-5 lg:px-8 pt-5 lg:pt-7 pb-5">
          <div className="flex items-center gap-2 t-label"><img src={asset('assets/quest.png')} className="pixel w-4" alt="" />{q.type === 'Quest' ? 'Quest' : q.type}{q.region ? ` · ${q.region}` : ''}</div>
          <h2 className="dh-title mt-1.5">{q.name}</h2>
          {q.summary && <p className="text-[var(--ink2)] mt-2 max-w-3xl leading-relaxed text-sm">{q.summary.split(/(?<=\.)\s/)[0]}</p>}
          <div className="flex flex-wrap items-center gap-2 mt-4">
            <span className="chip"><b className="text-[var(--gold)]">Lv. {q.level}</b></span>
            <button className={`btn ${isDone ? '' : 'btn-gold'}`} onClick={mark}><Icon n="check" s={16} />{isDone ? 'Completed' : 'Complete'}</button>
            {q.startCoords && <Compass c={q.startCoords} label="Start" />}
            <a className="btn btn-ghost text-[var(--ink2)]" href={q.wikiUrl} target="_blank" rel="noreferrer"><Icon n="ext" s={15} />Wiki</a>
          </div>
        </div>
        <button type="button" className="acc-head !px-5 lg:!px-8 !py-2.5 border-t border-[var(--goldfaint)]" onClick={toggleDetails} aria-expanded={details}>
          <span className="text-sm font-semibold flex-1 text-left">Details · requirements & rewards</span>
          <Icon n="down" s={14} className={`acc-chev ${details ? 'is-open' : ''}`} />
        </button>
        <Collapse open={details}>
          <div className="px-5 lg:px-8 pb-4 grid sm:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="t-label mb-1">Start</div>
              <div className="font-semibold">{q.startNpc || 'Unknown NPC'}</div>
              <div className="text-[var(--ink3)]">{q.location}{q.length ? ` · ${q.length}` : ''}{q.difficulty ? ` · ${q.difficulty}` : ''}</div>
            </div>
            <div>
              <div className="t-label mb-1">Requirements</div>
              {q.prerequisites.length === 0 && q.requiredItems.length === 0 ? <div className="text-[var(--ink3)]">No quest requirements</div> : (
                <div className="flex flex-wrap gap-1.5">
                  {q.prerequisites.map(p => { const pq = byTitle.get(p); const d = pq && done(pq); return <button key={p} onClick={() => pq && goQuest(pq.title)} className="chip hover:!text-[var(--gold)]" style={d ? { color: 'var(--emerald)' } : {}}>{d ? <Icon n="check" s={12} /> : null}{pq?.name || p}{pq ? ` · ${pq.level}` : ''}</button>; })}
                  {q.requiredItems.map(i => <span key={i} className="chip">{i}</span>)}
                </div>
              )}
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-x-5 gap-y-2">
              <span className="t-label">Rewards</span>
              {q.xp && <span className="flex items-center gap-1.5 font-semibold"><span className="text-[var(--xp)] font-display">XP</span>{Number(q.xp.replace(/\D/g, '')).toLocaleString() || q.xp}</span>}
              {q.emeralds && <span className="flex items-center gap-1.5 font-semibold"><EmeraldIcon s={16} />{q.emeralds}</span>}
              {q.rewards.map(r => <span key={r} className="text-sm text-[var(--ink2)]">{r}</span>)}
            </div>
          </div>
        </Collapse>
        <div className="px-4 lg:px-8 py-5">
          <div className="flex items-center justify-between mb-3 gap-3">
            <h3 className="dh-sec">Walkthrough</h3>
            <div className="flex items-center gap-3 text-sm text-[var(--ink2)]">
              <span>{stagesDone.length}/{q.stages.length}</span>
              <div className="w-20 progress"><i style={{ width: `${pct * 100}%` }} /></div>
              {q.stages.length > 1 && <button className="text-xs text-[var(--gold)]" onClick={() => setAllStages(v => !v)}>{allStages ? 'Collapse all' : 'Expand all'}</button>}
            </div>
          </div>
          {q.stages.length === 0 && <p className="text-[var(--ink3)] text-sm">No walkthrough on the wiki yet. <a className="underline" href={q.wikiUrl} target="_blank">Open wiki page</a></p>}
          <ol className="grid gap-2">{q.stages.map((s, i) => <StageCard key={i} s={s} i={i} on={stagesDone.includes(i)} toggle={() => { if (!stagesDone.includes(i)) celebrate(); toggleStage(i); }} last={i === q.stages.length - 1} open={allStages || i === firstOpen} />)}</ol>
        </div>
        <div className="px-5 lg:px-8 pb-8">
          <h3 className="dh-sec mb-2">My Notes</h3>
          <textarea className="input min-h-[72px] leading-relaxed" placeholder="Jot down anything…" value={note} onChange={e => setState(s => ({ notes: { ...s.notes, [q.title]: e.target.value } }))} />
        </div>
      </Detail>
    </article>
  );
}
function StageCard({ s, i, on, toggle, last, open: startOpen }: { s: Stage; i: number; on: boolean; toggle: () => void; last: boolean; open: boolean }) {
  const [open, setOpen] = useState(startOpen);
  let shown = 0;
  return (
    <li className="relative pl-12">
      {!last && <span className="stage-line" />}
      <button onClick={toggle} className="stage-num" data-on={on} aria-label={`Toggle ${s.title}`}>{on ? <Icon n="check" s={14} /> : i + 1}</button>
      <div className={`panel-flat ${on ? 'opacity-60' : ''}`}>
        <button type="button" className="acc-head !px-3 !py-2.5" onClick={() => setOpen(o => !o)} aria-expanded={open}>
          <span className="min-w-0 flex-1 text-left">
            <span className="block t-label">{s.title}</span>
            {s.objective && <span className="block font-semibold text-sm leading-snug mt-0.5"><span className="text-[var(--gold)] mr-1">»</span><Rich t={s.objective.replace(/\s*(?:at|near|in|around)?\s*\[\s*-?\d+\s*,[^\]]+\]/g, '').replace(/\s+([.,!?])/g, '$1').replace(/\.\.$/, '.')} /></span>}
          </span>
          <Icon n="down" s={14} className={`acc-chev ${open ? 'is-open' : ''}`} />
        </button>
        <Collapse open={open}>
          <div className="px-4 pb-4">
            {s.coords && <div className="mb-2"><Compass c={s.coords} /></div>}
            {s.blocks.length > 0 && (
              <div className="grid gap-2">
                {s.blocks.map((b, k) => {
                  if (b.t === 'say') { shown++; return <div key={k} className="say"><div className="speaker">{b.speaker}</div><div className="text-[.93rem] leading-relaxed text-[var(--ink)]">“<Rich t={b.line} />”</div></div>; }
                                    return <div key={k} className={`text-sm leading-relaxed flex flex-wrap items-center gap-2 ${b.t === 'objective' ? 'font-semibold' : 'text-[var(--ink2)] italic'}`}>{b.t === 'objective' && <span className="text-[var(--gold)] not-italic">»</span>}<span><Rich t={b.text.replace(/^\*\s+/, '')} /></span>{b.coords && <Compass c={b.coords} />}</div>;
                })}
              </div>
            )}
          </div>
        </Collapse>
      </div>
    </li>
  );
}
function Rich({ t }: { t: string }) {
  const parts = t.split(/(\[(?!\s*-?\d+\s*,)[^\]]+\])/g);
  return <>{parts.map((p, i) => i % 2 ? <span key={i} className="itemref">{p}</span> : p)}</>;
}

function MiniQuestsPage({ parts }: { parts: string[] }) {
  const { miniquests } = useData(); const done = useQuestDone();
  const groups = { slay: miniquests.filter(m => m.kind !== 'gather'), gather: miniquests.filter(m => m.kind === 'gather') };
  const kind = parts[0] === 'gather' || parts[0] === 'slay' ? parts[0] : undefined;
  const title = parts[1] ? unslug(parts[1]) : undefined;
  const q = title ? miniquests.find(m => m.name === title || m.title === title) : undefined;
  if (!kind) {
    const nDone = miniquests.filter(done).length;
    return (
      <div className="page hub-page">
        <PageHeader onBack={() => back('/quests')} icon="quest" title="Mini-Quests" sub={`${nDone}/${miniquests.length} done · gather and slay posts`} />
        <Tiles cols={2} dcols={2}>
          {(['slay', 'gather'] as const).map(k => { const list = groups[k]; const n = list.filter(done).length; return (
            <Tile key={k} icon={<Ico n="quest" s={28} />} title={k === 'slay' ? 'Slay' : 'Gather'} meta={`${n}/${list.length} done`} progress={list.length ? n / list.length : 0} onClick={() => go(`/quests/minis/${k}`)} />
          ); })}
        </Tiles>
      </div>
    );
  }
  const list = [...groups[kind]].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  const parent = `/quests/minis/${kind}`; const nDone = list.filter(done).length;
  const listTitle = kind === 'slay' ? 'Slay' : 'Gather';
  const toggle = (x: MiniQuest, e: React.MouseEvent) => {
    e.stopPropagation(); const on = done(x); if (!on) celebrate(e.currentTarget);
    setState(s => ({ quests: { ...s.quests, [x.title]: on ? 'undone' : 'done' } }));
  };
  const listPane = (
    <>
      <PageHeader onBack={() => back('/quests/minis')} icon="quest" title={listTitle} sub={`${nDone}/${list.length} done`} />
      <div className="list-scroll">
        {list.map(x => { const d = done(x); const prof = x.kind === 'gather' ? cap(x.profession || 'Gather') : 'Slay'; return (
          <ListRow key={x.title} lead={x.level} title={x.name} meta={[prof, x.location, x.region].filter(Boolean).join(' · ')} on={q?.title === x.title} done={d} onClick={() => go(`${parent}/${slug(x.title)}`)}
            trail={<button className="check" data-on={d} onClick={e => toggle(x, e)} aria-label={d ? 'Completed' : 'Mark complete'}><Icon n="check" s={14} /></button>} />); })}
      </div>
    </>
  );
  return <div className="page"><Browse list={listPane} hasDetail={!!q} detail={q && <MiniDetail q={q} onBack={() => back(parent)} backLabel={listTitle} />} /></div>;
}
function MiniDetail({ q, onBack, backLabel }: { q: MiniQuest; onBack: () => void; backLabel: string }) {
  const done = useQuestDone(); const isDone = done(q);
  const kindLabel = q.kind === 'gather' ? `Gather · ${cap(q.profession || '')}` : q.kind === 'misc' ? 'Mini-Quest' : 'Slay';
  const mark = (e: React.MouseEvent) => { if (!isDone) celebrate(e.currentTarget); setState(s => ({ quests: { ...s.quests, [q.title]: isDone ? 'undone' : 'done' } })); };
  return (
    <article className="flex-1 flex flex-col min-h-0 detail-in">
      <Detail onBack={onBack} label={backLabel} right={<span className="t-row !text-[var(--gold)] pr-2">Lv. {q.level}</span>}>
        <div>
          <div className="flex items-center gap-2 t-label"><Ico n="quest" s={16} />{kindLabel}{q.region ? ` · ${q.region}` : ''}</div>
          <h2 className="dh-title mt-2">{q.name}</h2>
          {q.objective && <p className="text-[var(--ink2)] mt-2 max-w-3xl leading-relaxed text-sm">{q.objective}</p>}
          <div className="flex flex-wrap items-center gap-2 mt-4">
            <span className="chip"><b className="text-[var(--gold)]">{q.kind === 'gather' ? `${cap(q.profession || '')} Lv. ${q.level}` : `Lv. ${q.level}`}</b></span>
            {q.xp && <span className="chip" style={{ color: 'var(--xp)' }}>{Number(q.xp).toLocaleString()} XP</span>}
            {q.profXp && <span className="chip">{Number(q.profXp).toLocaleString()} {cap(q.profession || '')} XP</span>}
            {q.emeralds && <span className="flex items-center gap-1.5 font-semibold"><EmeraldIcon s={16} />{q.emeralds}</span>}
            <button className={`btn ${isDone ? '' : 'btn-gold'}`} onClick={mark}><Icon n="check" s={16} />{isDone ? 'Completed' : 'Complete'}</button>
            {q.startCoords && <Compass c={q.startCoords} label="Start" />}
            <a className="btn btn-ghost text-[var(--ink2)]" href={q.wikiUrl} target="_blank" rel="noreferrer"><Icon n="ext" s={15} />Wiki</a>
          </div>
        </div>
        <div>
          <div className="t-label mb-1">Start</div>
          <div className="font-semibold">{q.location}</div>
        </div>
        {q.rewards && q.rewards.length > 0 && <div><div className="t-label mb-1">Rewards</div><div className="text-sm text-[var(--ink2)]">{q.rewards.join(' · ')}</div></div>}
      </Detail>
    </article>
  );
}
