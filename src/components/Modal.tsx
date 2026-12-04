import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
let locks = 0;
function useScrollLock() {
  useEffect(() => {
    if (++locks === 1) document.documentElement.classList.add('modal-open');
    return () => { if (--locks === 0) document.documentElement.classList.remove('modal-open'); };
  }, []);
}
/** Bottom sheet on phones, centered dialog / right drawer / top search / anchored dropdown on larger screens.
 *  Rendered in a portal so no transformed ancestor can break its fixed positioning. */
export default function Sheet({ onClose, children, variant = 'center', width = 480, label, anchor, flush, fit }: {
  onClose: () => void; children: ReactNode; variant?: 'center' | 'top' | 'drawer' | 'anchor'; width?: number; label: string; anchor?: { top: number; right: number } | null; flush?: boolean; fit?: boolean;
}) {
  useScrollLock();
  const ready = useRef(false);
  useEffect(() => { ready.current = false; const t = window.setTimeout(() => { ready.current = true; }, 400); return () => clearTimeout(t); }, []);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && ready.current) onClose(); };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [onClose]);
  const onBackdrop = () => { if (ready.current) onClose(); };
  const style: any = { ['--sheet-w']: `${width}px` };
  if (variant === 'anchor') { style['--ay'] = `${anchor?.top ?? 64}px`; style['--ax'] = `${anchor?.right ?? 16}px`; }
  return createPortal(
    <div className={`overlay sheet-wrap sheet-${variant}`} onClick={onBackdrop}>
      <div className={`sheet ${flush ? 'sheet-flex' : ''} ${fit ? 'sheet-fit' : ''}`} role="dialog" aria-modal="true" aria-label={label} style={style} onClick={e => e.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body,
  );
}
