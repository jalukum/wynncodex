// Map performance profile (Playwright Chromium, mobile emulation, CPU throttle). Usage: URL=http://127.0.0.1:8796/ THROTTLE=4 node scripts/map-perf.mjs [label]
import { chromium, devices } from '/tmp/pw/node_modules/playwright/index.mjs';
const URL = process.env.URL || 'http://127.0.0.1:8796/';
const THROTTLE = +(process.env.THROTTLE || 4);
const label = process.argv[2] || 'run';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: process.env.GPU ? ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-zero-copy'] : ['--no-sandbox', '--disable-gpu'] });
const PROFILES = {
  phone: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 } },
  desktop: { viewport: { width: 1440, height: 900 } },
};
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = {};
for (const [pname, opts] of Object.entries(PROFILES)) {
  const ctx = await browser.newContext(opts); const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await page.addInitScript(() => { localStorage.setItem('wynncodex.live', JSON.stringify({ token: 'test' })); window.__wcPoll = 3000; if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.removeItem('wynncodex.map'); } });
  let tick = 0;
  await page.route('**/v3/map/locations/player', route => {
    tick++; const base = { x: 120, z: -1560 };
    const mk = (n, i, dx) => ({ uuid: 'u' + i, name: n, x: base.x + dx + Math.sin(tick / 2 + i) * 40, y: 70, z: base.z + dx / 2 + Math.cos(tick / 2 + i) * 40, class: i % 2 ? 'mage' : 'warrior' });
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([{ ...mk('Me', 0, 0), server: 'WC1', party: [1, 2, 3, 4].map(i => mk('P' + i, i, i * 60)), friends: [5, 6, 7].map(i => mk('F' + i, i, -i * 50)), guild: [8, 9, 10, 11].map(i => mk('G' + i, i, i * 80 - 400)) }]) });
  });
  await page.goto(URL + '#/map'); await page.waitForSelector('.leaflet-tile-loaded', { timeout: 20000 }); await sleep(2500);
  await page.evaluate(() => {
    window.__long = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__long.push(e.duration))).observe({ entryTypes: ['longtask'] }); } catch {}
    window.__fr = null;
    window.__startFrames = () => { const a = []; let last = performance.now(); window.__fr = a; window.__frOn = true; const f = t => { if (!window.__frOn) return; a.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); };
    window.__stopFrames = () => { window.__frOn = false; return window.__fr; };
  });
  await cdp.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const state = () => page.evaluate(() => {
    const imgs = [...document.querySelectorAll('.leaflet-tile-loaded')];
    return { nodes: document.getElementsByTagName('*').length, mapNodes: document.querySelector('.map-canvas').getElementsByTagName('*').length, markers: document.querySelectorAll('.leaflet-marker-icon').length, tiles: imgs.length, imgMB: +(imgs.reduce((s, i) => s + i.naturalWidth * i.naturalHeight * 4, 0) / 1048576).toFixed(1) };
  });
  const box = await page.locator('.map-canvas').boundingBox(); const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i })) });
  const mouse = (type, x, y, extra = {}) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1, ...extra });
  const pan = async (n = 40) => { // swipe left+up then back
    if (pname === 'phone') { await touch('touchStart', [[cx + 100, cy + 150]]); for (let i = 1; i <= n; i++) { await touch('touchMove', [[cx + 100 - i * 6, cy + 150 - i * 7]]); await sleep(16); } await touch('touchEnd', []); await sleep(1200);
      await touch('touchStart', [[cx - 100, cy - 100]]); for (let i = 1; i <= n; i++) { await touch('touchMove', [[cx - 100 + i * 6, cy - 100 + i * 7]]); await sleep(16); } await touch('touchEnd', []); }
    else { await mouse('mousePressed', cx + 300, cy + 200); for (let i = 1; i <= n; i++) { await mouse('mouseMoved', cx + 300 - i * 12, cy + 200 - i * 9); await sleep(16); } await mouse('mouseReleased', cx, cy, { buttons: 0 }); await sleep(1200);
      await mouse('mousePressed', cx - 200, cy - 100); for (let i = 1; i <= n; i++) { await mouse('mouseMoved', cx - 200 + i * 12, cy - 100 + i * 9); await sleep(16); } await mouse('mouseReleased', cx, cy, { buttons: 0 }); }
    await sleep(1500);
  };
  const pinch = async () => {
    if (pname === 'phone') { for (const dir of [1, -1]) { await touch('touchStart', [[cx - 30, cy], [cx + 30, cy]]); for (let i = 1; i <= 30; i++) { const d = 30 + dir * i * 3 * (dir > 0 ? 1 : 0.9); await touch('touchMove', [[cx - Math.max(15, d), cy], [cx + Math.max(15, d), cy]]); await sleep(16); } await touch('touchEnd', []); await sleep(1500); } }
    else { for (const dy of [-120, -120, -120, 120, 120, 120]) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: cx, y: cy, deltaX: 0, deltaY: dy }); await sleep(120); } await sleep(1500); }
  };
  const livePhase = async () => { await sleep(7000); }; // idle w/ polling every 3s + interpolation
  const setView = (x, z, zoom) => page.evaluate(([x, z, zoom]) => { const m = [...document.querySelectorAll('.leaflet-container')].map(c => c).length; return m; }, [x, z, zoom]);
  let layers = 0; cdp.on('LayerTree.layerTreeDidChange', e => { if (e.layers) layers = e.layers.length; }); await cdp.send('LayerTree.enable');
  let events = []; cdp.on('Tracing.dataCollected', e => events.push(...e.value));
  const traceStart = () => { events = []; return cdp.send('Tracing.start', { categories: 'devtools.timeline,cc', transferMode: 'ReportEvents' }); };
  const traceStop = async () => { const done = new Promise(r => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await done; const agg = {}; for (const e of events) if (e.ph === 'X' && e.dur && /^(Paint|UpdateLayoutTree|Layout|RasterTask|ImageDecodeTask|PrePaint|Layerize|Commit|FunctionCall|CompositeLayers|Decode Image)$/.test(e.name)) agg[e.name] = (agg[e.name] || 0) + e.dur / 1000; for (const k in agg) agg[k] = Math.round(agg[k]); return agg; };
  const res = { initial: await state() };
  // test hook for view: write pref then reload
  const scenarios = pname === 'phone' ? [['far(z=-2)', [120, -1560, -2]], ['mid(z=-1)', [200, -1400, -1]], ['close(z=0.5)', [300, -1300, 0.5]]] : [['far(z=-1.5)', [120, -1560, -1.5]], ['mid(z=-0.5)', [200, -1400, -0.5]], ['close(z=0.5)', [300, -1300, 0.5]]];
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  for (const [name, v] of scenarios) {
    await page.evaluate(v => localStorage.setItem('wynncodex.map', JSON.stringify({ view: v, labels: true })), v);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.reload(); await page.waitForSelector('.leaflet-tile-loaded'); await sleep(2500);
    await page.evaluate(() => { window.__long = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__long.push(e.duration))).observe({ entryTypes: ['longtask'] }); } catch {} window.__startFrames = (() => { return () => { const a = []; let last = performance.now(); window.__fr = a; window.__frOn = true; const f = t => { if (!window.__frOn) return; a.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); }; })(); window.__stopFrames = () => { window.__frOn = false; return window.__fr; }; });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    const st = await state(); const r = { state: st };
    for (const [pn, fn] of [['pan', pan], ['zoom', pinch], ['live', livePhase]]) {
      await page.evaluate(() => { window.__long = []; window.__startFrames(); }); const m0 = await metrics(); const t0 = Date.now(); await traceStart();
      await fn(); const tr = await traceStop();
      const fr = await page.evaluate(() => window.__stopFrames()); const long = await page.evaluate(() => window.__long); const m1 = await metrics(); const dt = (Date.now() - t0) / 1000;
      const fr2 = fr.slice(1);
      r[pn] = { frames: fr2.length, fps: +(fr2.length / dt).toFixed(1), avgMs: +(fr2.reduce((a, b) => a + b, 0) / Math.max(1, fr2.length)).toFixed(1), p95: +pct(fr2, .95).toFixed(1), maxMs: +Math.max(0, ...fr2).toFixed(0), over50: fr2.filter(x => x > 50).length, longTasks: long.length, longMs: +long.reduce((a, b) => a + b, 0).toFixed(0),
        scriptMs: +((m1.ScriptDuration - m0.ScriptDuration) * 1000).toFixed(0), layoutMs: +((m1.LayoutDuration - m0.LayoutDuration) * 1000).toFixed(0), styleMs: +((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000).toFixed(0), styleCount: m1.RecalcStyleCount - m0.RecalcStyleCount, taskMs: +((m1.TaskDuration - m0.TaskDuration) * 1000).toFixed(0), trace: tr };
    }
    r.after = await state(); r.layers = layers; r.heapMB = +((await metrics()).JSHeapUsedSize / 1048576).toFixed(1);
    out[`${pname} ${name}`] = r;
  }
  await ctx.close();
}
await browser.close();
console.log(`== ${label} (CPU x${THROTTLE}) ==`);
for (const [k, r] of Object.entries(out)) { console.log(k, 'markers', r.state.markers, 'nodes', r.state.mapNodes, 'tiles', r.state.tiles, 'imgMB', r.state.imgMB, 'heap', r.heapMB, 'layers', r.layers); for (const p of ['pan', 'zoom', 'live']) { const q = r[p]; console.log('   ', p.padEnd(5), `fps ${q.fps} avg ${q.avgMs} p95 ${q.p95} max ${q.maxMs} >50ms:${q.over50} long:${q.longTasks}/${q.longMs}ms script ${q.scriptMs} style ${q.styleMs} layout ${q.layoutMs} task ${q.taskMs} | paint ${q.trace.Paint||0} raster ${q.trace.RasterTask||0} decode ${q.trace.ImageDecodeTask||0} layerize ${q.trace.Layerize||0}`); } }
import('node:fs').then(fs => fs.writeFileSync(`/tmp/mapperf-${label}.json`, JSON.stringify({ label, throttle: THROTTLE, out }, null, 1)));
