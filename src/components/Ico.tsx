import { asset } from '../asset';
/** One pixel-art tile icon set, used identically on desktop tabs, mobile tabs, headers and menus. */
export const ICONS = {
  quest: asset('assets/quest.png'),
  items: asset('assets/ico-items.png'),
  dungeon: asset('assets/dungeon.png'),
  discovery: asset('assets/discovery.png'),
  raid: asset('assets/raid.png'),
  leveling: asset('assets/ico-leveling.png'),
  map: asset('assets/ico-map.png'),
  emerald: asset('assets/ico-emerald.png'),
  theme: asset('assets/ico-theme.png'),
  settings: asset('assets/ico-settings.png'),
} as const;
export type IcoName = keyof typeof ICONS;
export default function Ico({ n, s = 24, className = '' }: { n: IcoName; s?: number; className?: string }) {
  return <img src={ICONS[n]} width={s} height={s} className={`ico ${className}`} alt="" draggable={false} />;
}
