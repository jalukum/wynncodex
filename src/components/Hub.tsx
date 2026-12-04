import { Children, cloneElement, isValidElement, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { useNavKind } from '../store';
import Icon from './Icon';
import Ico, { type IcoName } from './Ico';

/** PageHeader: back button (sub-pages) or section icon (hubs) in the same 40px slot, Cinzel title, one meta line, optional right slot. */
export function PageHeader({ icon, title, sub, onBack, right }: { icon?: IcoName; title: string; sub?: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <div className="ph">
      <div className="ph-lead">
        {onBack ? <button className="btn ph-back" onClick={onBack} aria-label="Back"><Icon n="back" s={20} /></button> : icon ? <Ico n={icon} s={32} /> : null}
      </div>
      <div className="ph-text">
        <h1 className="t-page t-ell">{title}</h1>
        {sub && <p className="t-meta t-ell">{sub}</p>}
      </div>
      {right && <div className="ph-right">{right}</div>}
    </div>
  );
}
export const PageHead = PageHeader;

export type TileProps = {
  title: string; meta?: ReactNode; icon?: ReactNode; progress?: number; on?: boolean; busy?: boolean; badge?: string; gm?: string[];
  span?: number; className?: string; trailing?: ReactNode; onClick: () => void; last?: { sm: number; sd: number }; compact?: boolean; stack?: boolean;
};
/** Tile: same size, padding and structure everywhere. */
export function Tile({ title, meta, icon, progress, on, busy, badge, gm, span, className = '', trailing, onClick, last, compact, stack }: TileProps) {
  const style: CSSProperties = {};
  if (last) { (style as any)['--sm'] = last.sm; (style as any)['--sd'] = last.sd; }
  if (span) style.gridColumn = `span ${span}`;
  return (
    <button type="button" className={`tile ${compact ? 'tile-compact' : ''} ${stack ? 'tile-stack' : ''} ${last ? 'tile-last' : ''} ${className}`} style={style} data-on={!!on} data-busy={!!busy} onClick={onClick}>
      {icon != null && <span className="tile-ico">{icon}</span>}
      <span className="tile-text">
        <span className="tile-title t-tile"><span>{title}</span>{badge && <em className="tile-badge">{badge}</em>}</span>
        {(meta != null || gm?.length) ? <span className="tile-meta t-meta">{meta != null && <span>{meta}</span>}{gm?.map(g => <em key={g} className="tile-badge gm">{g}</em>)}</span> : null}
      </span>
      {trailing}
      {progress != null && <span className="tile-bar" aria-hidden><i style={{ width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` }} /></span>}
    </button>
  );
}
/** TileGrid: equal-height tiles. `fit` shrinks rows to fill the available space (hubs never scroll);
 *  `flow` uses fixed rows (inside sheets). The last tile spans the remainder so the grid is always full. */
export function Tiles({ children, cols = 2, dcols = 3, fill = true, fit = true, className = '' }: { children: ReactNode; cols?: number; dcols?: number; fill?: boolean; fit?: boolean; className?: string }) {
  let kids = Children.toArray(children).filter(isValidElement) as ReactElement<any>[];
  if (fill && kids.length) {
    const rem = (n: number) => (kids.length % n === 0 ? 1 : n - (kids.length % n) + 1);
    kids = kids.map((k, i) => (i === kids.length - 1 && k.type === Tile ? cloneElement(k, { last: { sm: rem(cols), sd: rem(dcols) } }) : k));
  }
  return <div className={`tiles ${fit ? 'tiles-fit' : 'tiles-flow'} ${className}`} style={{ ['--c' as any]: cols, ['--dc' as any]: dcols }}>{kids}</div>;
}

/** ListRow: fixed height, icon slot, title, meta, trailing element on the right. */
export function ListRow({ lead, title, meta, trail, on, done, titleColor, onClick, data }: { lead?: ReactNode; title: string; meta?: string; trail?: ReactNode; on?: boolean; done?: boolean; titleColor?: string; onClick: () => void; data?: Record<string, string> }) {
  return (
    <div className="row" role="button" tabIndex={0} data-on={!!on} data-done={!!done} {...data} onClick={onClick} onKeyDown={e => { if (e.key === 'Enter') onClick(); }}>
      {lead != null && <span className="row-lead">{lead}</span>}
      <span className="row-text"><span className="t-row t-ell" style={titleColor ? { color: titleColor } : undefined}>{title}</span>{meta && <span className="t-rowmeta t-ell">{meta}</span>}</span>
      {trail != null && <span className="row-trail">{trail}</span>}
    </div>
  );
}

/** List + detail layout: one pane at a time on phones, side by side on desktop. */
export function Browse({ list, detail, hasDetail, single }: { list: ReactNode; detail?: ReactNode; hasDetail: boolean; single?: boolean }) {
  const kind = useNavKind();
  const sub = kind === 'back' ? 'sub-back' : 'sub-fwd';
  return (
    <div className={`browse ${single ? 'browse-single' : ''}`}>
      <section className={`pane pane-list ${!hasDetail ? sub : ''}`} data-hide-m={hasDetail}>{list}</section>
      {!single && <section className={`pane pane-detail ${hasDetail ? sub : ''}`} data-hide-m={!hasDetail}>{detail ?? <EmptyDetail />}</section>}
    </div>
  );
}
export function EmptyDetail({ text = 'Select an entry to see its details.' }: { text?: string }) {
  return <div className="detail-body" style={{ placeItems: 'center' }}><p className="t-meta text-center">{text}</p></div>;
}
export function DetailBar({ onBack, label, right }: { onBack: () => void; label: string; right?: ReactNode }) {
  return (
    <div className="detail-bar lg:hidden">
      <button className="btn ph-back" onClick={onBack} aria-label="Back"><Icon n="back" s={20} /></button>
      <span className="t-row t-ell flex-1">{label}</span>
      {right}
    </div>
  );
}
/** Detail layout: back bar (phones) + scrolling body. `flush` leaves padding to the content. */
export function Detail({ onBack, label, right, flush, children }: { onBack: () => void; label: string; right?: ReactNode; flush?: boolean; children: ReactNode }) {
  return (
    <>
      <DetailBar onBack={onBack} label={label} right={right} />
      <div className={`detail-body ${flush ? 'flush' : ''}`}>{children}</div>
    </>
  );
}
export const DetailKicker = ({ icon, children }: { icon?: IcoName; children: ReactNode }) => <div className="t-label flex items-center gap-2">{icon && <Ico n={icon} s={16} />}{children}</div>;
