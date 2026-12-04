import { useRef, useState } from 'react';
import { getState, replaceState } from '../store';
import { flashCheck } from '../util';
import Icon from './Icon';
export default function Settings({ onClose }: { onClose: () => void }) {
  const f = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');
  const backup = () => {
    const b = new Blob([JSON.stringify({ app: 'WynnCodex', version: 1, savedAt: new Date().toISOString(), state: getState() }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(b);
    a.download = `wynncodex-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    flashCheck();
  };
  const restore = async (file: File) => {
    try { const j = JSON.parse(await file.text()); replaceState(j.state || j); flashCheck(); onClose(); }
    catch { setErr('That file is not a WynnCodex backup'); }
  };
  return (
    <div className="p-5">
      <h3 className="font-display text-lg text-[var(--gold)] mb-1">Journal Storage</h3>
      <p className="text-xs text-[var(--ink2)] mb-4">Everything is saved in this browser. Back it up to move between devices.</p>
      <div className="grid gap-2">
        <button className="btn btn-gold justify-center" onClick={backup}><Icon n="download" s={16} />Backup to JSON</button>
        <button className="btn justify-center" onClick={() => f.current?.click()}><Icon n="upload" s={16} />Restore from JSON</button>
        <input ref={f} type="file" accept="application/json" hidden onChange={e => e.target.files?.[0] && restore(e.target.files[0])} />
        {err && <p className="text-xs text-[var(--danger)]">{err}</p>}
        <button className="btn btn-ghost justify-center !text-[var(--danger)] text-xs" onClick={() => { if (confirm('Erase all progress, notes and loadouts?')) { replaceState({}); onClose(); } }}>Reset journal</button>
      </div>
    </div>
  );
}
