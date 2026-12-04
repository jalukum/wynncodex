// Mobile map preview with a mocked relay (no real token): writes preview_mobile_map.png
import { chromium, devices } from '/tmp/pw/node_modules/playwright/index.mjs';
const URL = process.env.URL || 'http://127.0.0.1:8795/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-gpu'] });
const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 3 });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
let n = 0;
await page.route('https://wynn-relay.test.workers.dev/**', r => {
  n++; const dx = n * 6;
  r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([{
    name: 'Salted', uuid: 'me-1', server: 'WC12', x: 470 + dx, y: 70, z: -1610, class: 'archer',
    party: [{ name: 'Brightleaf', uuid: 'p-1', x: 520, y: 70, z: -1570 }],
    friends: [{ name: 'Ostrich', uuid: 'f-1', x: 380, y: 70, z: -1680 }],
    guild: [{ name: 'Kestrel', uuid: 'g-1', x: 560, y: 70, z: -1700 }],
  }]) });
});
await page.goto(URL, { waitUntil: 'networkidle' });
await page.evaluate(() => { localStorage.setItem('wynncodex.live', JSON.stringify({ relay: 'https://wynn-relay.test.workers.dev', token: 'mock' })); localStorage.setItem('wynncodex.map', JSON.stringify({ cats: { quest: true, dungeon: true, travel: true, service: true }, labels: true, view: [490, -1620, -0.5] })); });
await page.goto(URL + '#/map', { waitUntil: 'networkidle' });
try { await page.waitForSelector('.pd-me', { state: 'attached', timeout: 8000 }); } catch { console.log('NO pd-me', await page.evaluate(() => ({ st: document.querySelector('.map-status')?.textContent, map: !!document.querySelector('.leaflet-container'), tiles: document.querySelectorAll('.leaflet-tile-loaded').length, hash: location.hash }))); }
await page.waitForTimeout(1800);
await page.screenshot({ path: '/workspace/wynncraft-wiki/preview_mobile_map.png' });
console.log('relay calls', n, 'errors', errs);
await browser.close();
// extra: 360px with filter + people sheets (for review, written to /tmp)
{
  const b2 = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-gpu'] });
  const c2 = await b2.newContext({ ...devices['Pixel 5'], viewport: { width: 360, height: 780 }, screen: { width: 360, height: 780 }, deviceScaleFactor: 2 });
  const p = await c2.newPage();
  await p.route('https://wynn-relay.test.workers.dev/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([{ name: 'Salted', uuid: 'me-1', server: 'WC12', x: 470, y: 70, z: -1610, class: 'archer', party: [{ name: 'Brightleaf', uuid: 'p-1', x: 520, y: 70, z: -1570 }], friends: [{ name: 'Ostrich', uuid: 'f-1', x: 380, y: 70, z: -1680 }], guild: [{ name: 'Kestrel', uuid: 'g-1', x: 560, y: 70, z: -1700 }] }]) }));
  await p.goto(URL, { waitUntil: 'networkidle' });
  await p.evaluate(() => { localStorage.setItem('wynncodex.live', JSON.stringify({ relay: 'https://wynn-relay.test.workers.dev', token: 'mock' })); localStorage.removeItem('wynncodex.map'); });
  await p.goto(URL + '#/map', { waitUntil: 'networkidle' }); await p.waitForSelector('.pd-me', { state: 'attached' }); await p.waitForTimeout(1500);
  await p.screenshot({ path: '/tmp/map360.png' });
  await p.tap('[aria-label="Map filters"]'); await p.waitForTimeout(500); await p.screenshot({ path: '/tmp/map360-filters.png' });
  await p.waitForTimeout(300); await p.tap('.sheet button:has-text("Done")'); await p.waitForTimeout(400);
  await p.tap('[aria-label="Players"]'); await p.waitForTimeout(500); await p.screenshot({ path: '/tmp/map360-people.png' });
  await p.waitForTimeout(300); await p.tap('.sheet button:has-text("Live settings")'); await p.waitForTimeout(500); await p.screenshot({ path: '/tmp/map360-live.png' });
  await b2.close();
}
