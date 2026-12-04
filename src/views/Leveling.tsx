import { useMemo } from 'react';
import { useData, useDungeonDone, useQuestDone } from '../data';
import { back, enc, go, myLevel, useStore } from '../store';
import Compass from '../components/Compass';
import Icon from '../components/Icon';
import Ico from '../components/Ico';
import { ListRow, PageHeader, Tile, Tiles } from '../components/Hub';
import { goQuest } from '../components/Header';
import type { LevelBracket } from '../types';

const inBr = (l: number, b: LevelBracket, last: boolean) => l >= b.min && (l <= b.max || (last && l > b.max));
const hint = (b: LevelBracket) => { const pl = b.spots.flatMap(s => s.places).find(Boolean); return pl || `${b.spots.length} grind spots`; };
export default function Leveling({ parts }: { parts: string[] }) {
  const { leveling, quests, dungeons } = useData(); const lvl = useStore(myLevel); const qd = useQuestDone(); const dd = useDungeonDone();
  const cur = useMemo(() => leveling.find(b => String(b.min) === parts[0]), [leveling, parts[0]]);
  if (!cur) {
    return (
      <div className="page hub-page">
        <PageHeader icon="leveling" title="Leveling Guide" sub={lvl ? `You are level ${lvl} — your bracket is highlighted` : 'Pick a level range'} />
        <Tiles cols={2} dcols={3}>
          {leveling.map(b => { const me = lvl > 0 && inBr(lvl, b, b === leveling[leveling.length - 1]); return (
            <Tile key={b.min} icon={<Ico n="leveling" s={28} />} title={`Levels ${b.min}–${b.max}`} meta={hint(b)} on={me} badge={me ? 'You' : undefined} onClick={() => go(`/leveling/${b.min}`)} />
          ); })}
        </Tiles>
      </div>
    );
  }
  const i = leveling.indexOf(cur); const prev = leveling[i - 1], next = leveling[i + 1];
  const qs = quests.filter(q => q.level >= cur.min && q.level <= cur.max).sort((a, b) => a.level - b.level);
  const ds = dungeons.filter(d => d.kind !== 'altar' && d.minLevel >= cur.min && d.minLevel <= cur.max);
  return (
    <div className="page hub-page">
      <PageHeader onBack={() => back('/leveling')} title={`Levels ${cur.min}–${cur.max}`} sub={`${cur.spots.length} grind spots · ${hint(cur)}`}
        right={<div className="flex gap-1 shrink-0">
          <button className="btn !p-2" disabled={!prev} onClick={() => prev && go(`/leveling/${prev.min}`)} aria-label="Previous range"><Icon n="back" s={16} /></button>
          <button className="btn !p-2" disabled={!next} onClick={() => next && go(`/leveling/${next.min}`)} aria-label="Next range"><Icon n="chev" s={16} /></button>
        </div>} />
      <div className="page-body grid gap-4 lg:grid-cols-[1.3fr_1fr] content-start pb-2">
        <section>
          <h2 className="sec-h"><Ico n="leveling" s={18} />Grind spots</h2>
          <div className="panel divide-y divide-[var(--goldfaint)]">
            {cur.spots.map((s, k) => <div key={k} className="p-3 text-sm leading-relaxed"><span className="text-[var(--gold)] mr-1.5">»</span>{s.text}{s.coords.length > 0 && <div className="flex flex-wrap gap-1.5 mt-2">{s.coords.map((c, j) => <Compass key={j} c={c} />)}</div>}</div>)}
          </div>
        </section>
        <div className="grid gap-4 content-start">
          <section>
            <h2 className="sec-h"><Ico n="quest" s={18} />Quests <span className="t-meta !normal-case !tracking-normal">{qs.filter(q => qd(q)).length}/{qs.length} done</span></h2>
            <div className="panel">
              {qs.length === 0 && <p className="p-3 text-sm text-[var(--ink3)]">No quests in this range.</p>}
              {qs.map(q => { const d = qd(q); return (
                <ListRow key={q.title} lead={q.level} title={q.name} meta={[q.region, q.length].filter(Boolean).join(' · ')} done={d} onClick={() => goQuest(q.title)}
                  trail={<span className="check" data-on={d}><Icon n="check" s={14} /></span>} />); })}
            </div>
          </section>
          {ds.length > 0 && <section>
            <h2 className="sec-h"><Ico n="dungeon" s={18} />Dungeons & raids</h2>
            <div className="panel">
              {ds.map(d => <ListRow key={d.name} lead={d.minLevel} title={d.name} meta={d.kind === 'raid' ? 'Raid' : d.kind === 'corrupted' ? 'Corrupted dungeon' : 'Dungeon'} done={dd(d).done} onClick={() => go(`/dungeons/k/${d.kind}/${enc(d.name)}`)}
                trail={<span className="check" data-on={dd(d).done}><Icon n="check" s={14} /></span>} />)}
            </div>
          </section>}
        </div>
      </div>
    </div>
  );
}
