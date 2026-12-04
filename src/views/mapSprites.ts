// One canvas for every map marker icon and place label (instead of ~100-300 DOM nodes, each its own GPU layer).
// The canvas sits in a Leaflet pane, covers the viewport plus padding, moves/scales with the map for free,
// and is only redrawn when a pan/zoom ends (or the view nears the canvas edge). Hit-testing is done by hand.
import L from 'leaflet';
import { asset } from '../asset';

export type SpriteData = {
  cats: { id: string; label: string }[]; icons: string[];
  m: [number, number, number, number, string][]; labels: [string, number, number, string, number][];
};
type Pref = { cats: Record<string, boolean>; labels: boolean };
type Hit = { x: number; y: number; i: number };

const PAD = 0.15;              // canvas extends this fraction of the viewport past each edge
const MAX_PX = 6e6;            // canvas pixel budget (keeps iOS memory small)
const FONT = (w: number, s: number) => `${w} ${s}px Inter, system-ui, sans-serif`;
const ICON_BOX = 26, ICON = 18;

export function createSprites(map: L.Map, data: SpriteData, getPref: () => Pref, onPick: (i: number) => void) {
  const pane = map.createPane('wc-sprites'); pane.style.zIndex = '590'; pane.style.pointerEvents = 'none';
  const canvas = L.DomUtil.create('canvas', 'map-sprites leaflet-zoom-animated', pane) as HTMLCanvasElement;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d')!;
  let dpr = 1, bounds = L.bounds([0, 0], [1, 1]), center = map.getCenter(), zoom = map.getZoom();
  let hits: Hit[] = [];
  let order: number[] | null = null; // marker indices, north (top) to south so southern icons overlap northern ones, like stacked DOM markers
  const iconImgs = data.icons.map(f => { const im = new Image(); im.decoding = 'async'; im.onload = () => { iconSprites.delete(f); schedule(); }; im.src = asset('map/icons/' + f); return im; });
  const iconSprites = new Map<string, HTMLCanvasElement>();
  const labelSprites = new Map<number, { c: HTMLCanvasElement; w: number; h: number }>();

  const iconSprite = (idx: number) => {
    const key = data.icons[idx]; let s = iconSprites.get(key);
    if (!s) {
      const im = iconImgs[idx]; s = document.createElement('canvas'); s.width = s.height = Math.ceil(ICON_BOX * dpr);
      const c = s.getContext('2d')!; c.imageSmoothingEnabled = false;
      if (im.complete && im.naturalWidth) {
        c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowOffsetY = dpr; c.shadowBlur = 2 * dpr;
        const o = (ICON_BOX - ICON) / 2 * dpr; c.drawImage(im, o, o, ICON * dpr, ICON * dpr);
      }
      iconSprites.set(key, s);
    }
    return s;
  };

  // text-shadow: 0 0 2px #000, 0 1px 2px #000, 0 0 6px rgba(0,0,0,.7)
  const SHADOWS: [number, number, string][] = [[6, 0, 'rgba(0,0,0,.7)'], [2, 1, '#000'], [2, 0, '#000']];
  const labelSprite = (i: number) => {
    let s = labelSprites.get(i); if (s) return s;
    const [name, , , lvl, tier] = data.labels[i];
    const lines: { t: string; font: string; color: string; sp: number; lh: number }[] = [];
    if (tier === 0) lines.push({ t: name.toUpperCase(), font: FONT(700, 13), color: '#f3d688', sp: 0.14 * 13, lh: 14.3 });
    else if (tier === 1) { lines.push({ t: name, font: FONT(700, 13), color: '#fff', sp: 0, lh: 14.3 }); if (lvl) lines.push({ t: `Lv. ${lvl}`, font: FONT(600, 10), color: '#e6dcc0', sp: 0, lh: 11 }); }
    else lines.push({ t: name, font: FONT(600, 11), color: '#e9e4d6', sp: 0, lh: 12.1 });
    const m = document.createElement('canvas').getContext('2d')!;
    const widths = lines.map(l => { m.font = l.font; return l.sp ? [...l.t].reduce((a, ch) => a + m.measureText(ch).width + l.sp, 0) : m.measureText(l.t).width; });
    const w = Math.ceil(Math.max(...widths)), h = lines.reduce((a, l) => a + l.lh, 0), pad = 10;
    const c = document.createElement('canvas'); c.width = Math.ceil((w + pad * 2) * dpr); c.height = Math.ceil((h + pad * 2) * dpr);
    const g = c.getContext('2d')!; g.scale(dpr, dpr); g.textBaseline = 'middle';
    let y = pad;
    lines.forEach((l, k) => {
      g.font = l.font; const cy = y + l.lh / 2; let x = pad + (w - widths[k]) / 2;
      const put = () => { if (l.sp) { for (const ch of l.t) { g.fillText(ch, x, cy); x += g.measureText(ch).width + l.sp; } x = pad + (w - widths[k]) / 2; } else g.fillText(l.t, x, cy); };
      for (const [blur, oy, col] of SHADOWS) { g.shadowColor = col; g.shadowBlur = blur * dpr; g.shadowOffsetY = oy * dpr; g.fillStyle = col; put(); }
      g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0; g.fillStyle = l.color; put();
      y += l.lh;
    });
    s = { c, w: w + pad * 2, h: h + pad * 2 }; labelSprites.set(i, s); return s;
  };

  const setTransform = (offset: L.Point, scale: number) => { canvas.style.transform = `translate3d(${offset.x}px,${offset.y}px,0) scale(${scale})`; };
  const sync = () => {
    const size = map.getSize(); const min = map.containerPointToLayerPoint(size.multiplyBy(-PAD)).round();
    bounds = L.bounds(min, min.add(size.multiplyBy(1 + PAD * 2)).round()); center = map.getCenter(); zoom = map.getZoom();
  };
  const redraw = () => {
    raf = 0; sync();
    const bsz = bounds.getSize();
    const nd = Math.max(1, Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(MAX_PX / (bsz.x * bsz.y))));
    if (nd !== dpr) { dpr = nd; iconSprites.clear(); labelSprites.clear(); }
    const pw = Math.round(bsz.x * dpr), ph = Math.round(bsz.y * dpr);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; canvas.style.width = bsz.x + 'px'; canvas.style.height = bsz.y + 'px'; }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, pw, ph);
    L.DomUtil.setPosition(canvas, bounds.min!);
    // world rect covered by the canvas (CRS.Simple: no rotation, so two corners suffice)
    const a = map.layerPointToLatLng(bounds.min!), b = map.layerPointToLatLng(bounds.max!);
    const x0 = Math.min(a.lng, b.lng) - 40, x1 = Math.max(a.lng, b.lng) + 40, z0 = Math.min(a.lat, b.lat) - 40, z1 = Math.max(a.lat, b.lat) + 40;
    const pref = getPref(); const z = map.getZoom();
    const org = bounds.min!; hits = [];
    const toPx = (x: number, zz: number) => map.latLngToLayerPoint([zz, x]);
    if (pref.labels) {
      for (let i = 0; i < data.labels.length; i++) {
        const l = data.labels[i]; const tier = l[4];
        if (!(tier === 0 ? z <= -1.5 : tier === 1 ? z >= -3.5 : z >= -1)) continue;
        if (l[1] < x0 || l[1] > x1 || l[2] < z0 || l[2] > z1) continue;
        const p = toPx(l[1], l[2]); const s = labelSprite(i);
        ctx.drawImage(s.c, Math.round((p.x - org.x - s.w / 2) * dpr), Math.round((p.y - org.y - s.h / 2) * dpr));
      }
    }
    if (z >= -2.5) {
      if (!order) order = data.m.map((_, i) => i).sort((p, q) => data.m[p][1] - data.m[q][1]); // low z (north) first
      for (const i of order) {
        const m = data.m[i]; if (m[0] < x0 || m[0] > x1 || m[1] < z0 || m[1] > z1 || !pref.cats[data.cats[m[2]].id]) continue;
        const p = toPx(m[0], m[1]); const px = p.x - org.x, py = p.y - org.y;
        const sp = iconSprite(m[3]); ctx.drawImage(sp, Math.round((px - ICON_BOX / 2) * dpr), Math.round((py - ICON_BOX / 2) * dpr));
        hits.push({ x: p.x, y: p.y, i });
      }
    }
    canvas.dataset.n = String(hits.length);
  };
  let raf = 0;
  const schedule = () => { if (!raf) raf = requestAnimationFrame(redraw); };

  // follow zoom gestures/animations with a CSS scale (like Leaflet's own canvas renderer), then redraw crisp on zoomend
  const follow = (c: L.LatLng, z: number) => {
    const scale = map.getZoomScale(z, zoom); const half = map.getSize().multiplyBy(0.5 + PAD);
    setTransform(half.multiplyBy(-scale).add(map.project(center, z)).subtract((map as any)._getNewPixelOrigin(c, z)), scale);
  };
  const onZoom = () => follow(map.getCenter(), map.getZoom());
  const onZoomAnim = (e: any) => follow(e.center, e.zoom);
  // while dragging: redraw only if the viewport is about to run past the drawn area
  const onMove = () => {
    if (raf) return;
    if (map.getZoom() !== zoom) return; // zoom gesture in progress
    const size = map.getSize(); const vmin = map.containerPointToLayerPoint([0, 0]);
    const m = 24; if (vmin.x - m < bounds.min!.x || vmin.y - m < bounds.min!.y || vmin.x + size.x + m > bounds.max!.x || vmin.y + size.y + m > bounds.max!.y) schedule();
  };
  const hitAt = (lp: L.Point) => { let best: Hit | null = null, bd = 1e9; for (const h of hits) { const dx = Math.abs(h.x - lp.x), dy = Math.abs(h.y - lp.y); if (dx <= 14 && dy <= 14 && dx + dy < bd) { bd = dx + dy; best = h; } } return best; };
  const onClick = (e: L.LeafletMouseEvent) => { const h = hitAt(e.layerPoint); if (h) onPick(h.i); };
  let hover = false, mt = 0;
  const onMouseMove = (e: L.LeafletMouseEvent) => {
    if (mt) return; mt = window.setTimeout(() => { mt = 0; }, 60);
    const h = !!hitAt(e.layerPoint); if (h !== hover) { hover = h; map.getContainer().style.cursor = h ? 'pointer' : ''; }
  };
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  map.on('moveend zoomend viewreset resize', schedule).on('move', onMove).on('zoom', onZoom).on('zoomanim', onZoomAnim).on('click', onClick);
  if (fine) map.on('mousemove', onMouseMove);
  document.fonts?.load(FONT(700, 13)); // labels are rasterised once the fonts are ready
  Promise.all([FONT(700, 13), FONT(600, 13), FONT(600, 11), FONT(600, 10)].map(f => document.fonts?.load(f))).then(() => { labelSprites.clear(); schedule(); }).catch(() => {});
  redraw();
  // test/debug hook: container-point centres of the markers currently drawn
  (canvas as any).__wc = { markers: () => { const o = map.containerPointToLayerPoint([0, 0]); return hits.map(h => ({ x: h.x - o.x, y: h.y - o.y, i: h.i })); } };
  return {
    redraw: schedule,
    destroy() {
      cancelAnimationFrame(raf); clearTimeout(mt); map.off('moveend zoomend viewreset resize', schedule).off('move', onMove).off('zoom', onZoom).off('zoomanim', onZoomAnim).off('click', onClick).off('mousemove', onMouseMove);
      map.getContainer().style.cursor = ''; canvas.remove(); pane.remove();
    },
  };
}
