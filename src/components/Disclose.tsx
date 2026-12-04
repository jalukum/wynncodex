import { useEffect, useState, type ReactNode } from 'react';
import { useOpen } from '../store';
import Icon from './Icon';

export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className={`fold${open ? ' is-open' : ''}`} aria-hidden={!open}>
      <div className="fold-inner">{children}</div>
    </div>
  );
}

export function Section({ id, title, count, hint, icon, defaultOpen = false, children, right }: {
  id: string; title: string; count?: string; hint?: string; icon?: ReactNode; defaultOpen?: boolean; children: ReactNode; right?: ReactNode;
}) {
  const [open, toggle] = useOpen(id, defaultOpen);
  return (
    <section className="acc" id={id}>
      <button type="button" className="acc-head" onClick={toggle} aria-expanded={open}>
        {icon}
        <span className="min-w-0 flex-1 text-left">
          <span className="font-display text-[1.05rem] text-[var(--gold)] leading-tight block truncate">{title}</span>
          {hint && !open && <span className="block text-[11px] text-[var(--ink3)] truncate">{hint}</span>}
        </span>
        {count != null && <span className="chip shrink-0">{count}</span>}
        {right}
        <Icon n="down" s={16} className={`acc-chev shrink-0 ${open ? 'is-open' : ''}`} />
      </button>
      <Collapse open={open}>{children}</Collapse>
    </section>
  );
}

export function celebrate(el?: EventTarget | null) {
  const r = el && 'getBoundingClientRect' in el ? (el as HTMLElement).getBoundingClientRect() : null;
  const x = r ? r.left + r.width / 2 : innerWidth / 2;
  const y = r ? r.top + r.height / 2 : innerHeight / 3;
  window.dispatchEvent(new CustomEvent('wc-celebrate', { detail: { x, y } }));
}

export function Burst() {
  const [bits, setBits] = useState<{ id: number; x: number; y: number }[]>([]);
  useEffect(() => {
    const f = (e: Event) => {
      const d = (e as CustomEvent).detail;
      const id = Date.now();
      setBits(b => [...b, { id, x: d.x, y: d.y }]);
      setTimeout(() => setBits(b => b.filter(p => p.id !== id)), 500);
    };
    addEventListener('wc-celebrate', f);
    return () => removeEventListener('wc-celebrate', f);
  }, []);
  return (
    <>
      {bits.map(b => (
        <div key={b.id} className="burst" style={{ left: b.x, top: b.y }}>
          {Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--a': `${i * 36}deg`, '--c': i % 2 ? 'var(--gold)' : 'var(--emerald)' } as React.CSSProperties} />)}
        </div>
      ))}
    </>
  );
}

