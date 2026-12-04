import { useData } from '../data';
import { back, enc, go, myLevel, setState, useStore } from '../store';
import type { Discovery } from '../types';
import { useState } from 'react';
import Compass from '../components/Compass';
import Icon from '../components/Icon';
import Ico from '../components/Ico';
import { Browse, Detail, ListRow, PageHeader, Tile, Tiles } from '../components/Hub';
import { celebrate } from '../components/Disclose';
export default function Discoveries({ parts }: { parts: string[] }) {
  const { discoveries } = useData(); const found = useStore(s => s.discoveries); const lvl = useStore(myLevel);
  const name = parts[0] === 'r' ? parts[2] : parts[0];
  let region = parts[0] === 'r' ? parts[1] : undefined;
  if (!region && name) region = discoveries.find(g => g.discoveries.some(d => d.name === name))?.region;
  const reg = discoveries.find(g => g.region === region);
  const total = discoveries.reduce((a, g) => a + g.discoveries.length, 0); const nf = discoveries.reduce((a, g) => a + g.discoveries.filter(d => found[d.name]).length, 0);
  if (!reg) {
    return (
      <div className="page hub-page">
        <PageHeader icon="discovery" title="Secret Discoveries" sub={`${nf} of ${total} found · pick a region`} />
        <Tiles cols={2} dcols={3}>
          {discoveries.map(g => { const n = g.discoveries.filter(d => found[d.name]).length; return (
            <Tile key={g.region} icon={<Ico n="discovery" s={28} />} title={g.region} meta={`${n}/${g.discoveries.length} found`} progress={n / g.discoveries.length} onClick={() => go(`/discoveries/r/${enc(g.region)}`)} />
          ); })}
        </Tiles>
      </div>
    );
  }
  const list = [...reg.discoveries].sort((a, b) => a.level - b.level);
  const d = name ? list.find(x => x.name === name) : undefined;
  const parent = `/discoveries/r/${enc(reg.region)}`;
  const n = list.filter(x => found[x.name]).length;
  const listPane = (
    <>
      <PageHeader onBack={() => back('/discoveries')} icon="discovery" title={reg.region} sub={`${n}/${list.length} found`} />
      <div className="list-scroll">
        {list.map(x => (
          <ListRow key={x.name} lead={x.level} title={x.name} meta={`${x.place}${x.xp ? ` · ${x.xp.toLocaleString()} XP` : ''}`} on={d?.name === x.name} done={!!found[x.name]} onClick={() => go(`${parent}/${enc(x.name)}`)}
            trail={<button className="check" data-on={!!found[x.name]} aria-label="Toggle found" onClick={e => { e.stopPropagation(); if (!found[x.name]) celebrate(e.currentTarget); setState(s => ({ discoveries: { ...s.discoveries, [x.name]: !found[x.name] } })); }}><Icon n="check" s={14} /></button>} />
        ))}
      </div>
    </>
  );
  return <div className="page"><Browse list={listPane} hasDetail={!!d} detail={d && <DiscoveryDetail d={d} on={!!found[d.name]} onBack={() => back(parent)} label={reg.region} />} /></div>;
}
function DiscoveryDetail({ d, on, onBack, label }: { d: Discovery; on: boolean; onBack: () => void; label: string }) {
  const [hint, setHint] = useState(false);
  return (
    <>
      <Detail onBack={onBack} label={label}>
        <div>
          <div className="flex items-center gap-2 t-label"><Ico n="discovery" s={16} />Secret discovery · {d.place}</div>
          <h2 className="dh-title mt-2">{d.name}</h2>
          <div className="flex flex-wrap gap-1.5 mt-3"><span className="chip" style={{ color: 'var(--gold)' }}>Lv. {d.level}</span><span className="chip" style={{ color: 'var(--xp)' }}>{d.xp.toLocaleString()} XP</span></div>
        </div>
        <div>
          <div className="t-label mb-1">Requirements</div>
          <div className="text-sm text-[var(--ink2)]">{d.requirements || 'None'}</div>
        </div>
        <div>
          <div className="t-label mb-1.5">Location</div>
          <div className="flex flex-wrap gap-2">{d.coords.map((c, i) => <Compass key={i} c={c} />)}</div>
        </div>
        {d.hint && <div>
          {hint ? <p className="text-sm text-[var(--ink2)] leading-relaxed fade-in">{d.hint}</p> : <button className="btn" onClick={() => setHint(true)}><Icon n="eye" s={16} />Reveal hint</button>}
        </div>}
        <div className="flex flex-wrap gap-2">
          <button className={`btn ${on ? '' : 'btn-gold'}`} onClick={e => { if (!on) celebrate(e.currentTarget); setState(s => ({ discoveries: { ...s.discoveries, [d.name]: !on } })); }}><Icon n="check" s={16} />{on ? 'Found' : 'Mark found'}</button>
          <a className="btn btn-ghost text-[var(--ink2)]" href={d.wikiUrl} target="_blank" rel="noreferrer"><Icon n="ext" s={15} />Wiki</a>
        </div>
      </Detail>
    </>
  );
}
