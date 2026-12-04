import { useEffect } from 'react';

const isField = (el: EventTarget | null) => {
  const n = el as HTMLElement | null;
  if (!n) return false;
  if (n.tagName === 'TEXTAREA' || n.tagName === 'SELECT' || n.isContentEditable) return true;
  if (n.tagName !== 'INPUT') return false;
  const t = (n as HTMLInputElement).type;
  return !['button', 'submit', 'checkbox', 'radio', 'file', 'hidden', 'reset', 'range', 'color'].includes(t);
};
const isCoarse = () => !matchMedia('(hover: hover) and (pointer: fine)').matches;

/** Keeps the shell on the large viewport and exposes visualViewport metrics as CSS variables.
 *  On a focused text field (phones), toggles html.kb-open so the tab bar hides and pinned surfaces stay in view. */
export function useViewportLock() {
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const apply = () => {
      const height = vv?.height ?? innerHeight;
      const top = vv?.offsetTop ?? 0;
      const left = vv?.offsetLeft ?? 0;
      let kb = Math.max(0, Math.round(innerHeight - height - top));
      const focused = isField(document.activeElement);
      if (focused && isCoarse() && kb < 40) {
        const large = root.getBoundingClientRect().height || innerHeight;
        kb = Math.max(kb, Math.round(large - height - top));
      }
      root.style.setProperty('--kb', `${kb}px`);
      root.style.setProperty('--vvh', `${Math.round(height)}px`);
      root.style.setProperty('--vv-top', `${Math.round(top)}px`);
      root.style.setProperty('--vv-left', `${Math.round(left)}px`);
      const open = focused && (isCoarse() || kb > 80);
      root.classList.toggle('kb-open', !!open);
      if (open && (scrollY || scrollX)) scrollTo(0, 0);
    };
    const onOut = () => setTimeout(apply, 50);
    apply();
    vv?.addEventListener('resize', apply);
    vv?.addEventListener('scroll', apply);
    addEventListener('resize', apply);
    addEventListener('focusin', apply);
    addEventListener('focusout', onOut);
    return () => {
      vv?.removeEventListener('resize', apply);
      vv?.removeEventListener('scroll', apply);
      removeEventListener('resize', apply);
      removeEventListener('focusin', apply);
      removeEventListener('focusout', onOut);
      root.classList.remove('kb-open');
      ['--kb', '--vvh', '--vv-top', '--vv-left'].forEach(p => root.style.removeProperty(p));
    };
  }, []);
}

/** Clear stale keyboard lock so a freshly opened sheet is not shoved to the top or padded by --kb. */
export function resetKeyboardLock() {
  const root = document.documentElement;
  const ae = document.activeElement as HTMLElement | null;
  if (ae && ae !== document.body && ae.blur) ae.blur();
  root.classList.remove('kb-open');
  root.style.setProperty('--kb', '0px');
  root.style.setProperty('--vvh', `${Math.round(window.visualViewport?.height ?? window.innerHeight)}px`);
  root.style.setProperty('--vv-top', '0px');
}
