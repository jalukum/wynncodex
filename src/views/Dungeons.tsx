import { asset } from '../asset';
import { useData, useDungeonDone } from '../data';
import { back, enc, go, myLevel, setState, useStore } from '../store';
import type { Dungeon } from '../types';
import Compass from '../components/Compass';
import Icon from '../components/Icon';
import Ico, { type IcoName } from '../components/Ico';
import { goQuest } from '../components/Header';
import { Browse, Detail, ListRow, PageHeader, Tile, Tiles } from '../components/Hub';
import { celebrate } from '../components/Disclose';
const KINDS: { k: Dungeon['kind']; title: string; blurb: string; icon: IcoName }[] = [
  { k: 'dungeon', title: 'Dungeons', blurb: 'Key runs for up to 4 players', icon: 'dungeon' },
  { k: 'corrupted', title: 'Corrupted', blurb: 'Tougher bosses, repaired keys', icon: 'dungeon' },
  { k: 'raid', title: 'Raids', blurb: 'Four-player raids', icon: 'raid' },
  { k: 'altar', title: 'Boss Altars', blurb: 'Summon a boss with a tribute', icon: 'raid' },
];
export default function Dungeons({ parts }: { parts: string[] }) {
  const { dungeons, byTitle } = useData(); const done = useDungeonDone(); const lvl = useStore(myLevel);
  let kind = parts[0] === 'k' ? parts[1] : undefined; let name = parts[0] === 'k' ? parts[2] : parts[0];
  const found = name ? dungeons.find(d => d.name === name) : undefined;
  if (!kind && found) kind = found.kind;
  const sec = KINDS.find(k => k.k === kind);
  if (!sec) {
    return (
      <div className="page hub-page">
        <PageHeader icon="dungeon" title="Dungeons & Raids" sub="Pick a category" />
        <Tiles cols={1} dcols={2}>
          {KINDS.map(k => { const all = dungeons.filter(d => d.kind === k.k); const n = all.filter(d => done(d).done).length; return (
            <Tile key={k.k} icon={<Ico n={k.icon} s={28} />} title={k.title} meta={`${n}/${all.length} cleared · ${k.blurb}`} progress={n / Math.max(1, all.length)} onClick={() => go(`/dungeons/k/${k.k}`)} />
          ); })}
        </Tiles>
      </div>
    );
  }
  const list = dungeons.filter(d => d.kind === sec.k).sort((a, b) => a.minLevel - b.minLevel);
  const d = found && found.kind === sec.k ? found : undefined;
  const parent = `/dungeons/k/${sec.k}`;
  const listPane = (
    <>
      <PageHeader onBack={() => back('/dungeons')} icon={sec.icon} title={sec.title} sub={`${list.filter(x => done(x).done).length}/${list.length} cleared`} />
      <div className="list-scroll">
        {list.map(x => { const st = done(x); const locked = lvl > 0 && x.minLevel > lvl; return (
          <ListRow key={x.name} on={d?.name === x.name} done={st.done} title={x.name} onClick={() => go(`${parent}/${enc(x.name)}`)}
            lead={x.icon ? <img src={asset(`assets/icons/${x.icon.replace(/[^\w.-]/g, '_')}`)} className="t" alt="" style={x.kind === 'corrupted' ? { filter: 'hue-rotate(250deg) saturate(1.4) brightness(.8)' } : {}} /> : <Ico n={sec.icon} s={26} />}
            meta={`Lv. ${x.minLevel}${x.recLevel ? ` · rec ${x.recLevel}` : ''}${st.clears > 0 ? ` · ${st.clears}× cleared` : ''}${locked ? ' · Too high' : ''}`}
            trail={<button className="check" data-on={st.done} aria-label="Toggle cleared" onClick={e => { e.stopPropagation(); if (!st.done) celebrate(e.currentTarget); setState(s => ({ dungeons: { ...s.dungeons, [x.name]: !st.done } })); }}><Icon n="check" s={14} /></button>} />); })}
      </div>
    </>
  );
  const q = d?.quest && d.quest !== 'None' ? byTitle.get(d.quest) : undefined;
  const detail = d && (
    <>
      <Detail onBack={() => back(parent)} label={sec.title}>
        <div className="flex items-start gap-3">
          <span className="item-ico !w-14 !h-14">{d.icon ? <img src={asset(`assets/icons/${d.icon.replace(/[^\w.-]/g, '_')}`)} style={{ width: 44, height: 44 }} alt="" /> : <Ico n={sec.icon} s={40} />}</span>
          <div className="min-w-0"><h2 className="dh-title">{d.name}</h2><div className="flex flex-wrap gap-1.5 mt-2"><span className="chip" style={{ color: 'var(--gold)' }}>Lv. {d.minLevel}{d.recLevel ? ` · rec ${d.recLevel}` : ''}</span>{d.difficulty && <span className="chip">{d.difficulty}</span>}{d.length && <span className="chip">{d.length}</span>}</div></div>
        </div>
        {(d.summary || d.lore) && <p className="text-sm text-[var(--ink2)] leading-relaxed">{(d.summary || d.lore)!.slice(0, 320)}</p>}
        <div className="grid gap-2 text-sm">
          {d.boss && <Row k="Boss" v={d.boss} />}
          {(d.tribute || d.cost) && <Row k={d.tribute ? 'Tribute' : 'Cost'} v={(d.tribute || d.cost)!} />}
          {d.quest && d.quest !== 'None' && <div className="flex gap-3"><span className="w-16 shrink-0 text-[var(--ink3)]">Quest</span>{q ? <button className="text-left text-[var(--gold)] hover:underline" onClick={() => goQuest(q.title)}>{q.name}</button> : <span className="text-[var(--ink2)]">{d.quest}</span>}</div>}
          {d.rewards && d.rewards.length > 0 && <Row k="Loot" v={d.rewards.join(', ')} />}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {d.coords ? <Compass c={d.coords} label="Entrance" /> : <span className="text-xs text-[var(--ink3)]">No coordinates listed</span>}
          <button className={`btn ${done(d).done ? '' : 'btn-gold'}`} onClick={e => { if (!done(d).done) celebrate(e.currentTarget); setState(s => ({ dungeons: { ...s.dungeons, [d.name]: !done(d).done } })); }}><Icon n="check" s={16} />{done(d).done ? 'Cleared' : 'Mark cleared'}</button>
          <a className="btn btn-ghost text-[var(--ink2)]" href={d.wikiUrl} target="_blank" rel="noreferrer"><Icon n="ext" s={15} />Wiki</a>
        </div>
      </Detail>
    </>
  );
  return <div className="page"><Browse list={listPane} detail={detail} hasDetail={!!d} /></div>;
}
const Row = ({ k, v }: { k: string; v: string }) => <div className="flex gap-3"><span className="w-16 shrink-0 text-[var(--ink3)]">{k}</span><span className="text-[var(--ink2)] min-w-0">{v}</span></div>;
