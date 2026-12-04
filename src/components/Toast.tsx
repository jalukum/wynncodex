import { useEffect, useState } from 'react';
import Icon from './Icon';
export default function Toast() {
  const [m, setM] = useState<{ t: string; k: number } | null>(null);
  useEffect(() => { let to: any; const f = (e: any) => { setM({ t: e.detail, k: Date.now() }); clearTimeout(to); to = setTimeout(() => setM(null), 3400); }; addEventListener('wc-toast', f); return () => removeEventListener('wc-toast', f); }, []);
  if (!m) return null;
  return <div key={m.k} className="fixed left-1/2 -translate-x-1/2 bottom-[calc(var(--tabbar-h)+12px)] lg:bottom-8 z-[80] fade-in panel px-4 py-2.5 flex items-center gap-2 text-sm font-semibold"><span className="text-[var(--emerald)]"><Icon n="check" /></span><span className="mono text-[.8rem]">{m.t}</span></div>;
}
