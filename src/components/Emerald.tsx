import { asset } from '../asset';
import { useState } from 'react';
import Icon from './Icon';
const UNITS = [{ k: 'stx', label: 'STX', name: 'Stack of LE', v: 262144, hue: 'hue-rotate(40deg) saturate(1.6)' }, { k: 'le', label: 'LE', name: 'Liquid Emerald', v: 4096, hue: 'hue-rotate(-25deg) saturate(1.5) brightness(1.15)' }, { k: 'eb', label: 'EB', name: 'Emerald Block', v: 64, hue: 'brightness(.85) saturate(1.3)' }, { k: 'e', label: 'E', name: 'Emerald', v: 1, hue: 'none' }] as const;
export function EmeraldIcon({ unit = 'e', s = 18 }: { unit?: string; s?: number }) {
  const u = UNITS.find(u => u.k === unit)!;
  return <img src={asset('assets/emerald.png')} width={s} height={s} className="pixel inline-block" style={{ filter: u.hue }} alt="" />;
}
export const fmtEm = (total: number) => { let r = total; const parts: string[] = []; for (const u of UNITS) { const n = Math.floor(r / u.v); r -= n * u.v; if (n) parts.push(`${n}${u.label === 'E' ? 'E' : ' ' + u.label}`); } return parts.join(' ') || '0E'; };
export default function EmeraldConverter({ onClose }: { onClose: () => void }) {
  const [vals, setVals] = useState<Record<string, string>>({ stx: '', le: '', eb: '', e: '' });
  const total = UNITS.reduce((a, u) => a + (parseFloat(vals[u.k]) || 0) * u.v, 0);
  let rem = Math.round(total);
  const breakdown = UNITS.map(u => { const n = Math.floor(rem / u.v); rem -= n * u.v; return { ...u, n }; });
  return (
    <div className="p-5">
      <div className="flex items-center justify-between mb-4"><div className="flex items-center gap-2"><img src={asset('assets/ico-emerald.png')} width={26} height={26} className="ico" alt="" /><h3 className="font-display text-lg text-[var(--gold)]">Emerald Converter</h3></div><button className="btn-ghost btn !p-1.5" onClick={onClose}><Icon n="x" /></button></div>
      <div className="grid grid-cols-2 gap-3">
        {UNITS.map(u => (
          <label key={u.k} className="block"><span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink2)] mb-1"><EmeraldIcon unit={u.k} s={14} />{u.name}</span>
            <div className="relative"><input inputMode="decimal" className="input mono pr-12" placeholder="0" value={vals[u.k]} onChange={e => setVals({ ...vals, [u.k]: e.target.value.replace(/[^\d.]/g, '') })} /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--ink3)]">{u.label}</span></div></label>
        ))}
      </div>
      <div className="divider my-4" />
      <div className="text-xs uppercase tracking-widest text-[var(--ink3)] font-semibold mb-2">Simplified</div>
      <div className="flex flex-wrap gap-2">{breakdown.map(b => <span key={b.k} className="chip !text-sm" style={{ opacity: b.n ? 1 : .45 }}><EmeraldIcon unit={b.k} s={14} />{b.n} {b.label}</span>)}</div>
      <div className="mt-3 text-sm text-[var(--ink2)]">Total: <span className="mono text-[var(--emerald)] font-semibold">{Math.round(total).toLocaleString()} E</span></div>
      <p className="mt-2 text-[11px] text-[var(--ink3)]">64 E = 1 EB · 64 EB = 1 LE · 64 LE = 1 STX</p>
    </div>
  );
}
