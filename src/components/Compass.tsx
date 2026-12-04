import type { Coords } from '../types';
import { compass, copy, fmtCoords } from '../util';
import Icon from './Icon';
export default function Compass({ c, label }: { c: Coords; label?: string }) {
  return (
    <button className="compass" title={`Copy ${compass(c)}`} onClick={e => { e.stopPropagation(); copy(compass(c)); }}>
      <Icon n="pin" s={14} /> {label ? <span className="font-body font-semibold">{label}</span> : null}<span>{fmtCoords(c)}</span><Icon n="copy" s={13} className="opacity-70" />
    </button>
  );
}
