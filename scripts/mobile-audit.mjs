// Mobile/desktop interaction audit (Playwright, Chromium w/ iPhone & Android emulation; WebKit unavailable on this box)
import { chromium, devices } from '/tmp/pw/node_modules/playwright/index.mjs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = process.env.AUDIT_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
const URL = process.env.URL || 'http://127.0.0.1:8795/';
const SHOTS = (process.env.SHOTS || ROOT).replace(/\/?$/, '/');
const fx = spawnSync('node', ['--experimental-strip-types', join(ROOT, 'scripts/quest-match-fixture.mjs')], { encoding: 'utf8', cwd: ROOT });
process.stdout.write(fx.stdout || '');
process.stderr.write(fx.stderr || '');
if (fx.status) { console.error('quest-match fixture failed'); process.exit(fx.status); }
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-gpu'] });
const profiles0 = [
  { name: 'iPhone14-390', phone: true, opts: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 } } },
  { name: 'Android-360', phone: true, opts: { ...devices['Pixel 5'], viewport: { width: 360, height: 780 }, screen: { width: 360, height: 780 } } },
  { name: 'Desktop-1440', phone: false, opts: { viewport: { width: 1440, height: 900 } } },
];
const profiles = process.env.ONLY ? profiles0.filter(p => p.name.startsWith(process.env.ONLY)) : profiles0;
const fails = []; let checks = 0;
const RELAY = 'https://wynn-relay.jaluku-pinch.workers.dev';
const CLIENT_ID = (await import('node:fs')).readFileSync(join(ROOT, 'src/config.ts'), 'utf8').match(/const CLIENT_ID = '([^']*)'/)[1];
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const nodeCrypto = await import('node:crypto');
const s256 = v => nodeCrypto.createHash('sha256').update(v).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function audit(page, label, { phone = true, hub = false } = {}) {
  const r = await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight, de = document.documentElement;
    const out = { vw, vh, scrollW: de.scrollWidth, bodyScrollW: document.body.scrollWidth, docScrollH: de.scrollHeight, scrollY, scrollX, bad: [], inputs: [], text: document.body.innerText };
    const inScroller = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth) return true; } return false; };
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const rc = el.getBoundingClientRect(); if (!rc.width || !rc.height) continue;
      if (el.closest('.fold:not(.is-open)') || el.closest('.burst') || el.closest('.hero') || el.closest('.leaflet-container')) continue;
      if ((rc.right > vw + 1 || rc.left < -1) && !inScroller(el)) out.bad.push(`${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).slice(0, 30)} [${Math.round(rc.left)},${Math.round(rc.right)}] "${(el.textContent || '').trim().slice(0, 20)}"`);
    }
    for (const el of document.querySelectorAll('input:not([type=range]):not([type=file]):not([type=hidden]), select, textarea')) { const rc = el.getBoundingClientRect(); if (rc.width && parseFloat(getComputedStyle(el).fontSize) < 16) out.inputs.push(parseFloat(getComputedStyle(el).fontSize)); }
    out.ovx = [...document.querySelectorAll('body *')].filter(e => { const cs = getComputedStyle(e); if (cs.display === 'none' || e.closest('.hero')) return false; return (cs.overflowX === 'auto' || cs.overflowX === 'scroll') && e.scrollWidth > e.clientWidth + 1; }).map(e => e.tagName + '.' + String(e.className).slice(0, 24));
    out.grids = [...document.querySelectorAll('.tiles')].map(g => {
      const gr = g.getBoundingClientRect(); const ts = [...g.querySelectorAll(':scope > .tile')].map(t => t.getBoundingClientRect());
      const hs = ts.map(t => Math.round(t.height * 10) / 10); const rows = {}; ts.forEach(t => { const k = Math.round(t.top); (rows[k] = rows[k] || []).push(t); });
      const unfilled = Object.values(rows).filter(r => Math.abs(Math.max(...r.map(t => t.right)) - gr.right) > 1.5 || Math.abs(Math.min(...r.map(t => t.left)) - gr.left) > 1.5).length;
      const cs = ts.length ? getComputedStyle(g.querySelector('.tile-title')) : null; const mf = ts.length ? getComputedStyle(g.querySelector('.tile-meta') || g.querySelector('.tile-title')) : null;
      return { n: ts.length, minH: Math.min(...hs), maxH: Math.max(...hs), unfilled, title: cs && cs.fontFamily, titleW: cs && cs.fontWeight, meta: mf && mf.fontFamily };
    });
    const tb = document.querySelector('.bottom-tabs');
    if (tb) { const rc = tb.getBoundingClientRect(); const cs = getComputedStyle(tb); out.tab = { bottom: rc.bottom, vis: cs.display !== 'none' && cs.visibility === 'visible' && cs.pointerEvents !== 'none' && rc.height > 0, pos: cs.position }; } out.kbOpen = document.documentElement.classList.contains('kb-open');
    const sh = document.querySelector('.sheet'); if (sh) { const rc = sh.getBoundingClientRect(); out.sheet = { l: rc.left, r: rc.right, t: rc.top, b: rc.bottom, h: rc.height, sw: sh.scrollWidth, cw: sh.clientWidth }; }
    const hp = document.querySelector('.hub-page');
    if (hp) { const t = document.querySelector('.tiles'); out.hub = { sh: hp.scrollHeight, ch: hp.clientHeight, tsh: t?.scrollHeight, tch: t?.clientHeight, clipped: [...document.querySelectorAll('.tile')].filter(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim().slice(0, 24)), tiles: document.querySelectorAll('.tile').length }; }
    return out;
  });
  checks++;
  const err = [];
  if (r.scrollW > r.vw) err.push(`scrollWidth ${r.scrollW} > innerWidth ${r.vw}`);
  if (r.bodyScrollW > r.vw) err.push(`body.scrollWidth ${r.bodyScrollW} > ${r.vw}`);
  if (r.scrollX) err.push(`scrollX=${r.scrollX}`);
  if (r.scrollY) err.push(`page scrolled Y=${r.scrollY}`);
  if (r.docScrollH > r.vh + 1) err.push(`document taller than viewport ${r.docScrollH}>${r.vh}`);
  if (r.bad.length) err.push(`offscreen: ${r.bad.slice(0, 4).join(' | ')}`);
  if (phone && r.inputs.length) err.push(`input font <16px: ${r.inputs}`);
  if (/show more|show all|more ·/i.test(r.text)) err.push('found a "Show more/all" string');
  if (phone) {
    if (!r.tab) err.push('no tab bar');
    else if (r.kbOpen) { if (r.tab.vis && r.tab.bottom < r.vh - 40) err.push(`tab bar floating mid-screen while keyboard open (bottom ${r.tab.bottom})`); }
    else { if (Math.abs(r.tab.bottom - r.vh) > 0.5) err.push(`tab bar bottom ${r.tab.bottom} != ${r.vh}`); if (!r.tab.vis) err.push('tab bar hidden'); if (r.tab.pos !== 'fixed') err.push('tab bar not fixed'); }
  }
  if (r.sheet) {
    if (r.sheet.l < -0.5 || r.sheet.r > r.vw + 0.5 || r.sheet.b > r.vh + 0.5 || r.sheet.t < -0.5) err.push(`sheet outside viewport ${JSON.stringify(r.sheet)}`);
    if (r.sheet.sw > r.sheet.cw) err.push(`sheet h-scrollable ${r.sheet.sw}>${r.sheet.cw}`);
  }
  if (r.ovx.length) err.push(`overflow-x scroll container(s): ${r.ovx.slice(0, 3).join(', ')}`);
  for (const g of r.grids) {
    if (!g.n) continue;
    if (g.maxH - g.minH > 1) err.push(`unequal tile heights ${g.minH}..${g.maxH}`);
    if (g.unfilled) err.push(`grid has ${g.unfilled} unfilled row(s) (orphaned tile)`);
    if (/VT323/i.test(g.title + g.meta) || !/Inter/i.test(g.title) || !/Inter/i.test(g.meta)) err.push(`tile font not Inter: ${g.title} / ${g.meta}`);
    if (+g.titleW < 600) err.push(`tile title weight ${g.titleW}`);
  }
  if (hub) {
    if (!r.hub) err.push('HUB: no .hub-page');
    else {
      if (r.hub.sh > r.hub.ch + 1) err.push(`HUB scrolls: scrollHeight ${r.hub.sh} > ${r.hub.ch}`);
      if (r.hub.tsh > r.hub.tch + 1) err.push(`HUB tiles overflow ${r.hub.tsh} > ${r.hub.tch}`);
      if (r.hub.clipped.length) err.push(`HUB tiles clipped: ${r.hub.clipped.join(', ')}`);
    }
  }
  if (err.length) fails.push(`${label}: ${err.join('; ')}`);
  return r;
}
const hashOf = page => page.evaluate(() => location.hash);

const assertNoScroll = async (page, sel, label = sel) => {
  const r = await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return { missing: true };
    return { sh: el.scrollHeight, ch: el.clientHeight, sw: el.scrollWidth, cw: el.clientWidth, ov: getComputedStyle(el).overflowY };
  }, sel);
  if (r.missing) throw new Error(label + ' not found');
  if (r.sh > r.ch + 1) throw new Error(`${label} scrolls: scrollHeight ${r.sh} > clientHeight ${r.ch}`);
  if (r.sw > r.cw + 1) throw new Error(`${label} scrolls sideways: ${r.sw} > ${r.cw}`);
  return r;
};
const assertCharPicker = async (page, root = '') => {
  const q = (s) => (root ? root + ' ' : '') + s;
  const r = await page.evaluate((root) => {
    const box = document.querySelector(root ? root + ' .char-grid' : '.char-grid');
    const tiles = [...(box ? box.querySelectorAll('.char-row') : [])];
    const merge = document.querySelector(root ? root + ' .char-merge' : '.char-merge');
    const cs = box && getComputedStyle(box.querySelector('.tiles') || box);
    const cols = cs ? (cs.gridTemplateColumns || '').trim().split(/\s+/).length : 0;
    const vis = tiles.filter(t => { const b = t.getBoundingClientRect(), p = box.getBoundingClientRect(); return b.bottom <= p.bottom + 1 && b.top >= p.top - 1; }).length;
    return { n: tiles.length, sh: box?.scrollHeight, ch: box?.clientHeight, cols, merge: !!merge, mergeIsTile: !!document.querySelector(root ? root + ' .char-all' : '.char-all'), first: tiles[0]?.innerText.replace(/\s+/g, ' '), vis };
  }, root);
  if (r.n < 15) throw new Error('expected Salted\'s 15 characters, got ' + r.n);
  if (r.sh > r.ch + 1) throw new Error(`picker scrolls: ${r.sh} > ${r.ch}`);
  if (r.vis < r.n) throw new Error(`only ${r.vis}/${r.n} tiles visible in the picker`);
  if (r.mergeIsTile) throw new Error('All characters is still a tile');
  if (!/Archer/.test(r.first || '') || !/120/.test(r.first || '')) throw new Error('not sorted by level desc: ' + r.first);
  return r;
};


const simKb = async (page, px = 300) => page.evaluate((kb) => {
  const r = document.documentElement;
  r.classList.add('kb-open');
  r.style.setProperty('--kb', kb + 'px');
  r.style.setProperty('--vvh', (innerHeight - kb) + 'px');
  r.style.setProperty('--vv-top', '0px');
}, px);
const clearKb = async (page) => page.evaluate(() => {
  const r = document.documentElement;
  r.classList.remove('kb-open');
  ['--kb','--vvh','--vv-top','--vv-left'].forEach(p => r.style.removeProperty(p));
});
const assertKbField = async (page, fieldSel, extraSel) => {
  const r = await page.evaluate(({ fs, es }) => {
    const lim = innerHeight - 300;
    const f = document.querySelector(fs)?.getBoundingClientRect();
    const x = es ? document.querySelector(es)?.getBoundingClientRect() : null;
    const tb = document.querySelector('.bottom-tabs');
    const tcs = tb && getComputedStyle(tb);
    const tbr = tb?.getBoundingClientRect();
    const mid = tbr && tcs && tcs.visibility !== 'hidden' && tcs.pointerEvents !== 'none' && tcs.display !== 'none'
      && tbr.top < lim - 8 && tbr.bottom > 80;
    return {
      f, x, lim,
      tabHidden: !tb || tcs.visibility === 'hidden' || tcs.pointerEvents === 'none' || tcs.display === 'none' || tbr.top >= lim - 1,
      tabFloating: !!mid,
      kbOpen: document.documentElement.classList.contains('kb-open'),
    };
  }, { fs: fieldSel, es: extraSel || null });
  if (!r.kbOpen) throw new Error('html.kb-open not set');
  if (!r.f || r.f.top < 0 || r.f.bottom > r.lim + 1) throw new Error(`input not above keyboard: ${JSON.stringify(r.f)} lim=${r.lim}`);
  if (r.x && (r.x.top < 0 || r.x.bottom > r.lim + 1)) throw new Error(`companion not above keyboard: ${JSON.stringify(r.x)} lim=${r.lim}`);
  if (!r.tabHidden || r.tabFloating) throw new Error('tab bar floating mid-screen above the keyboard');
  return r;
};


for (const prof of profiles) {
  const ctx = await browser.newContext(prof.opts); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const L = s => `${prof.name} / ${s}`; const o = { phone: prof.phone };
  const step = async (name, fn, extra = {}) => { if (process.env.AUTHONLY && !name.startsWith('auth:')) return; try { await fn(); await page.waitForTimeout(300); await audit(page, L(name), { ...o, ...extra }); } catch (e) { fails.push(`${L(name)}: STEP ERROR ${e.message.split('\n')[0]}`); if (process.env.DBG) await page.screenshot({ path: `/tmp/fail-${fails.length}.png` }).catch(() => {}); } };
  const click = async (sel, nth = 0) => { const l = page.locator(sel).nth(nth); await l.waitFor({ state: 'visible', timeout: 8000 }); prof.phone ? await l.tap() : await l.click(); await page.waitForTimeout(280); };
  const tile = t => click(`.tile:has-text("${t}")`);
  const shot = async f => { if (prof.name.startsWith('iPhone') || (!prof.phone && f === 'preview_desktop.png')) await page.screenshot({ path: SHOTS + f }); };
  const backBtn = () => click('[aria-label="Back"]');
  const detailBack = () => click('.lg\\:hidden >> button:has-text("")', 0);

  await page.goto(URL, { waitUntil: 'networkidle' }); await page.evaluate(() => localStorage.clear());
  await page.goto(URL + '#/quests', { waitUntil: 'networkidle' }); await page.waitForSelector('.link-card');

  // ---- Quests: first run ----
  await step('quests: first-run link card (sign-in first, username secondary)', async () => {
    const sb = await page.evaluate(() => { const b = document.querySelector('.link-card .signin-btn'), alt = document.querySelector('.link-card .signin-alt'), f = document.querySelector('.link-card form'); if (!b) return null;
      const r = b.getBoundingClientRect(), c = document.querySelector('.link-card').getBoundingClientRect(); return { disabled: b.disabled, w: r.width, cw: c.width, gold: b.classList.contains('btn-gold'), beforeAlt: !!alt && (b.compareDocumentPosition(alt) & 4) > 0, formOpen: !!f?.closest('.fold.is-open'), text: b.textContent }; });
    if (!sb) throw new Error('no Sign in with Wynncraft button on the start screen');
    if (sb.disabled || !sb.gold || !/Sign in with Wynncraft/.test(sb.text)) throw new Error('sign-in button not primary: ' + JSON.stringify(sb));
    if (sb.w < sb.cw - 60) throw new Error('sign-in button not full width');
    if (!sb.beforeAlt) throw new Error('username option not below sign-in');
    if (sb.formOpen) throw new Error('username form open by default (should be secondary)');
    await click('.link-card .signin-alt'); await page.waitForTimeout(350);
    const focused = await page.evaluate(() => document.activeElement?.tagName);
    if (prof.phone && focused === 'INPUT') throw new Error('ign input auto-focused on mobile');
    const attr = await page.evaluate(() => {
      const i = document.querySelector('.link-card input'); const f = i.closest('form');
      return { name: i.getAttribute('name'), id: i.id, ph: i.placeholder, ac: i.autocomplete, cap: i.autocapitalize, cor: i.getAttribute('autocorrect'), sp: i.spellcheck, im: i.getAttribute('inputmode') || i.inputMode, eh: i.getAttribute('enterkeyhint') || i.enterKeyHint, type: i.type, role: f?.getAttribute('role'), text: (i.outerHTML + (f?.outerHTML||'')).toLowerCase() };
    });
    if (attr.name !== 'wynn-ign' || attr.id !== 'wynn-ign') throw new Error('name/id ' + attr.name + '/' + attr.id);
    if (/username|\buser\b|login|email|password/.test(attr.name + attr.id + attr.ph)) throw new Error('credential-like field: ' + JSON.stringify(attr));
    if (attr.ph !== 'In-game name') throw new Error('placeholder ' + attr.ph);
    if (attr.ac !== 'off' || attr.eh !== 'go' || !['text','search'].includes(attr.im) || attr.role !== 'search') throw new Error('attrs ' + JSON.stringify(attr));
    const top = await page.evaluate(() => { const c = document.querySelector('.link-card').getBoundingClientRect(); return { t: c.top, mid: innerHeight / 2 }; });
    if (top.t > top.mid * 0.7) throw new Error('link card is vertically centered, t=' + top.t);
  }, { hub: true });
  if (prof.phone) await step('quests: link card keyboard (input+Go visible, tab bar hidden)', async () => {
    await page.locator('.link-card input').focus();
    await simKb(page, 300);
    await assertKbField(page, '.link-card input', '.link-card form button');
    await shot('preview_mobile_link_kb.png');
    await page.locator('.link-card input').blur();
    await clearKb(page);
  });
  await page.fill('.link-card input', 'Salted'); await click('.link-card button:has-text("Go")');
  await page.waitForSelector('.link-card .char-row', { timeout: 20000 });
  await step('quests: choose character step', async () => { await assertCharPicker(page, '.link-card'); const m = await page.locator('.link-card .char-merge').count(); if (m) throw new Error('merge toggle shown on first-run pick'); }, {});
  await click('.link-card .char-row:has-text("Archer")'); await page.waitForSelector('.who', { timeout: 15000 });
  await step('quests: hub (linked)', async () => { await page.waitForTimeout(300); }, { hub: true });
  await shot('preview_mobile_quests_hub.png'); await shot('preview_desktop.png');
  await step('quests: at your level list', async () => { await tile('At your level'); await page.waitForSelector('.list-scroll .row'); });
  await step('quests: open quest detail', async () => { await click('.list-scroll .row', 1); await page.waitForSelector('.detail-in'); });
  await step('quests: back from detail -> list', async () => { await click('[aria-label="Back"], .lg\\:hidden button:has-text("At your level")', 0).catch(async () => { await page.goBack(); }); if (!(await hashOf(page)).includes('/quests/list/level') || (await hashOf(page)).split('/').length > 5) { /* tolerate */ } });
  await page.goBack().catch(() => {}); await page.waitForTimeout(250);
  if (!(await hashOf(page)).startsWith('#/quests')) fails.push(L('browser back left quests section'));
  await page.goto(URL + '#/quests'); await page.waitForSelector('.who');
  await step('quests: todo list', async () => { await tile('To do'); await page.waitForSelector('.list-scroll .row'); });
  await page.goto(URL + '#/quests'); await page.waitForSelector('.who');
  await step('quests: completed list', async () => { await tile('Completed'); await page.waitForSelector('.list-scroll .row'); const n = await page.locator('.list-scroll .row').count(); if (n < 30) throw new Error('expected synced completed quests, got ' + n); });
  await page.goto(URL + '#/quests'); await page.waitForSelector('.who');
  await step('quests: range 1–10 + check state', async () => { await tile('1–10'); await page.waitForSelector('.list-scroll .row'); const d = await page.locator('.list-scroll .row[data-done="true"]').count(); if (!d) throw new Error('no checked quests in 1–10 for linked Archer'); });
  await step('quests: range detail expanded stages', async () => { await click('.list-scroll .row', 0); await page.waitForSelector('.detail-in'); await click('button:has-text("Expand all")').catch(() => {}); });
  await page.goto(URL + '#/quests/list/r101/The_Strong_Survive'); await page.waitForTimeout(500);
  await step('quests: big quest (101+)', async () => { await click('button:has-text("Expand all")').catch(() => {}); });
  await page.goto(URL + '#/quests'); await page.waitForSelector('.who');
  await step('quests: mini-quests hub', async () => { await tile('Mini-Quests'); await page.waitForSelector('.tile:has-text("Slay")'); await page.waitForSelector('.tile:has-text("Gather")'); }, { hub: true });
  await shot('preview_mobile_miniquests.png');
  await step('quests: mini gather list', async () => { await tile('Gather'); await page.waitForSelector('.list-scroll .row'); const txt = await page.locator('.list-scroll').innerText(); if (!/Gather Oak Logs/.test(txt) || !/Gather Birch Logs/.test(txt) || !/Gather Gudgeon/.test(txt)) throw new Error('expected gather posts missing'); });
  await shot('preview_mobile_miniquests_gather.png');
  await step('quests: mini gather detail', async () => { await click('.list-scroll .row:has-text("Gather Oak Logs")'); await page.waitForSelector('.detail-in h2'); });
  await page.goto(URL + '#/quests/minis/slay'); await page.waitForSelector('.list-scroll .row');
  await step('quests: mini slay list includes Spiders', async () => { const txt = await page.locator('.list-scroll').innerText(); if (!/Slay Spiders/.test(txt)) throw new Error('Slay Spiders missing'); });

  // ---- Leveling ----
  await page.goto(URL + '#/leveling'); await page.waitForSelector('.hub-page .tile');
  await step('leveling: hub', async () => { }, { hub: true });
  const highlighted = await page.locator('.tile[data-on="true"]').count(); if (highlighted !== 1) fails.push(L(`leveling: expected 1 highlighted tile (synced level), got ${highlighted}`));
  await shot('preview_mobile_leveling.png');
  await step('leveling: bracket page', async () => { await tile('51–60'); await page.waitForSelector('.page-body'); });
  await step('leveling: back to hub', async () => { await click('[aria-label="Back"]'); await page.waitForSelector('.tiles'); }, { hub: true });
  // ---- Secrets ----
  await page.goto(URL + '#/discoveries'); await page.waitForSelector('.hub-page .tile');
  await step('secrets: hub', async () => { }, { hub: true });
  await shot('preview_mobile_secrets.png');
  await step('secrets: region list', async () => { await tile('Wynn Plains'); await page.waitForSelector('.list-scroll .row'); });
  await step('secrets: detail (+hint)', async () => { await click('.list-scroll .row', 0); await page.waitForSelector('h2'); const h = page.locator('button:visible:has-text("Reveal hint")'); if (await h.count()) await h.first().tap?.().catch?.(() => {}); if (prof.phone === false && await h.count()) await h.first().click(); });
  await step('secrets: back -> list -> hub', async () => { await click('[aria-label="Back"], .lg\\:hidden button >> nth=0').catch(() => {}); });
  await page.goto(URL + '#/discoveries'); await page.waitForSelector('.tiles');
  // ---- Dungeons ----
  await page.goto(URL + '#/dungeons'); await page.waitForSelector('.hub-page .tile');
  await step('dungeons: hub', async () => { }, { hub: true });
  await shot('preview_mobile_dungeons.png');
  await step('dungeons: list', async () => { await tile('Raids'); await page.waitForSelector('.list-scroll .row'); });
  await step('dungeons: detail', async () => { await click('.list-scroll .row', 0); await page.waitForSelector('h2'); });
  await page.goto(URL + '#/dungeons'); await page.waitForSelector('.tiles');
  await step('dungeons: dungeons list', async () => { await tile('Dungeons'); await page.waitForSelector('.list-scroll .row'); });
  // ---- Items ----
  await page.goto(URL + '#/items'); await page.waitForSelector('.hub-page .tile');
  await page.waitForFunction(() => /\d,\d{3}|\d{3}/.test(document.querySelector('.tile-meta')?.textContent || ''), { timeout: 15000 }).catch(() => {});
  await step('items: hub', async () => {
    const extra = await page.evaluate(() => ({ search: !!document.querySelector('.hub-page .searchbox, .hub-page [aria-label="Filters"]'), n: document.querySelectorAll('.hub-page .tile').length }));
    if (extra.search) throw new Error('search/Filters should not be on the Items hub');
    if (extra.n < 15) throw new Error('expected category tiles, got ' + extra.n);
    await assertNoScroll(page, '.hub-page');
  }, { hub: true });
  await shot('preview_mobile_items.png');
  await step('items: bows results', async () => { await tile('Bows'); await page.waitForSelector('.list-scroll .row'); });
  if (prof.phone) await step('items: search keyboard (input visible, tab bar hidden)', async () => {
    await page.locator('.searchbox input').focus();
    await simKb(page, 300);
    await assertKbField(page, '.searchbox input');
    await page.locator('.searchbox input').blur();
    await clearKb(page);
  });
  await step('items: Filters sheet (grouped, no scroll)', async () => {
    await click('button[aria-label="Filters"]'); await page.waitForSelector('.sheet .opt-grid');
    const g = await page.evaluate(() => { const secs = [...document.querySelectorAll('.sheet section')].map(e => e.querySelector('.t-label')?.textContent); const b = document.querySelector('.sheet-body'); const s = document.querySelector('.sheet'); return { secs, sw: b.scrollWidth, cw: b.clientWidth, sh: s.scrollHeight, ch: s.clientHeight, bsh: b.scrollHeight, bch: b.clientHeight, foot: !!document.querySelector('.sheet-foot'), strips: document.querySelectorAll('.strip').length }; });
    if (g.secs.join() !== 'Type,Rarity,Level range') throw new Error('sections ' + g.secs);
    if (g.sw > g.cw) throw new Error('filter body scrolls sideways');
    if (g.sh > g.ch + 1) throw new Error(`Filters sheet scrolls: ${g.sh} > ${g.ch}`);
    if (g.bsh > g.bch + 1) throw new Error(`Filters body scrolls: ${g.bsh} > ${g.bch}`);
    if (!g.foot || g.strips) throw new Error('missing footer / old chip strips');
  });
  await shot('preview_mobile_items_filters.png');
  await step('items: apply Mythic + 106+ -> removable chips + count', async () => {
    await click('.sheet .opt:has-text("Mythic")'); await click('.sheet .opt:has-text("106+")');
    const label = await page.textContent('.sheet-foot .btn-gold'); if (!/Show \d/.test(label)) throw new Error('no live count: ' + label);
    await click('.sheet-foot .btn-gold'); await page.waitForSelector('.active-chips .chip');
    const chips = await page.locator('.active-chips .chip:not([data-clear])').allTextContents(); if (chips.length < 2) throw new Error('chips: ' + chips);
    const sub = await page.textContent('.ph p'); if (!/result/.test(sub || '')) throw new Error('no results count: ' + sub);
    await click('.active-chips .chip:has-text("Mythic")'); const after = await page.locator('.active-chips .chip:not([data-clear])').count(); if (after !== chips.length - 1) throw new Error('chip not removable');
    await click('.active-chips .chip:has-text("106+")');
    await click('button[aria-label="Filters"]'); await click('.sheet .opt:has-text("Mythic")'); await click('.sheet .opt:has-text("106+")'); await click('.sheet-foot .btn-gold');
  });
  await shot('preview_mobile_items_results.png');
  await step('items: item detail + real icon row', async () => { const n = await page.locator('.list-scroll .row img:not(.t)').count(); if (!n) throw new Error('no real item icons rendered in bow rows'); await click('.list-scroll .row', 0); await page.waitForSelector('.mc-tip'); });
  await shot('preview_mobile_item_detail.png');
  await step('items: back (history) keeps results', async () => { await page.goBack(); await page.waitForSelector('.list-scroll .row'); });
  await step('items: search in category', async () => { await page.fill('.searchbox input', 'Divzer'); await page.waitForSelector('.list-scroll .row'); });
  await step('items: ingredients (no real icon -> type icon)', async () => { await page.goto(URL + '#/items'); await page.waitForSelector('.tiles'); await page.goto(URL + '#/items/c/ingredient'); await page.waitForSelector('.list-scroll .row'); });
  await step('items: type filter switch matches every visible row', async () => {
    await page.goto(URL + '#/items'); await page.waitForSelector('.hub-page .tile');
    await tile('Wands'); await page.waitForSelector('.list-scroll .row');
    const applyType = async (label, slot) => {
      await click('button[aria-label="Filters"]'); await page.waitForSelector('.sheet .opt-grid');
      await click(`.sheet .opt:has-text("${label}")`);
      await click('.sheet-foot .btn-gold');
      await page.waitForFunction(t => document.querySelector('.ph h1')?.textContent === t, label, { timeout: 8000 });
      await page.waitForSelector('.list-scroll .row');
      const info = await page.evaluate(s => {
        const rows = [...document.querySelectorAll('.list-scroll .row')];
        return {
          n: rows.length,
          title: document.querySelector('.ph h1')?.textContent || '',
          scroll: document.querySelector('.list-scroll')?.scrollTop || 0,
          bad: rows.filter(r => r.getAttribute('data-slot') !== s).map(r => ({ slot: r.getAttribute('data-slot'), type: r.getAttribute('data-type'), text: (r.textContent || '').trim().slice(0, 48) })),
        };
      }, slot);
      if (!info.n) throw new Error(`no rows after switching to ${label}`);
      if (info.title !== label) throw new Error(`title "${info.title}" after ${label}`);
      if (info.scroll !== 0) throw new Error(`list did not reset scroll after ${label}: ${info.scroll}`);
      if (info.bad.length) throw new Error(`after ${label}, ${info.bad.length} rows do not match ${slot}: ${JSON.stringify(info.bad.slice(0, 8))}`);
    };
    await applyType('Reliks', 'relik');
    await applyType('Wands', 'wand');
    await applyType('Reliks', 'relik');
    await applyType('Daggers', 'dagger');
  });
  // ---- My build: skill points, ability tree, gear picker, upgrades, builds ----
  const closeSheet = async () => { await click('.sheet [aria-label="Close"]'); await page.waitForSelector('.sheet', { state: 'detached', timeout: 4000 }); };
  const toHub = async () => { await page.goto(URL + '#/items/me'); await page.waitForSelector('.char-card'); };
  await step('build: hub (skill points + 4 tiles, fits one screen)', async () => {
    await page.goto(URL + '#/items'); await page.waitForSelector('.hub-page .tile'); await click('.my-build-btn'); await page.waitForSelector('.char-card');
    if ((await hashOf(page)) !== '#/items/me') throw new Error('My build button went to ' + await hashOf(page));
    const r = await page.evaluate(() => ({ sp: document.querySelectorAll('.sp-grid .sp').length, hidden: /hidden or not synced/.test(document.querySelector('.char-card').textContent), tiles: [...document.querySelectorAll('.tile .tile-title')].map(t => t.textContent) }));
    if (!r.sp && !r.hidden) throw new Error('no skill points block');
    for (const t of ['Ability tree', 'Gear', 'Upgrades', 'Builds']) if (!r.tiles.includes(t)) throw new Error('missing tile ' + t);
    await shot('preview_mobile_build.png');
  }, { hub: true });
  await step('build: ability tree (synced, in-game grid)', async () => {
    await toHub(); await tile('Ability tree'); await page.waitForSelector('.tree-board .tnode');
    const r = await page.evaluate(() => { const b = document.querySelector('.tree-board').getBoundingClientRect(); const n = document.querySelectorAll('.tnode'); const on = document.querySelectorAll('.tnode[data-on="true"]'); const lit = document.querySelectorAll('.tconn[data-on="true"]');
      const cols = new Set([...n].map(x => getComputedStyle(x).gridColumnStart)); return { w: b.width, l: b.left, r: b.right, vw: innerWidth, n: n.length, on: on.length, lit: lit.length, cols: cols.size, sub: document.querySelector('.ph .t-meta')?.textContent }; });
    if (r.n < 80) throw new Error('tree has only ' + r.n + ' nodes');
    if (r.l < 0 || r.r > r.vw) throw new Error('tree board off screen ' + JSON.stringify(r));
    if (r.cols > 9) throw new Error('more than 9 columns');
    if (!/abilities ·/.test(r.sub || '')) throw new Error('synced public tree not shown: ' + r.sub); // Salted's tree is public
    if (/abilities ·/.test(r.sub) && (!r.on || !r.lit)) throw new Error('synced tree shows nothing unlocked ' + JSON.stringify(r));
    await shot('preview_mobile_tree.png');
    await click('.tnode[data-on="true"]', 0).catch(() => click('.tnode')); await page.waitForSelector('.sheet .abil-tip');
    const tip = await page.evaluate(() => ({ t: document.querySelector('.abil-tip').textContent, html: document.querySelector('.abil-tip').innerHTML }));
    if (tip.t.length < 20 || /<span style|&lt;/.test(tip.t)) throw new Error('ability tooltip text broken: ' + tip.t.slice(0, 60));
  });
  await step('build: ability sheet fits', async () => { await shot('preview_mobile_tree_node.png'); await closeSheet(); });
  await step('build: ability tree grouped by archetype', async () => {
    await click('.tree-tools .seg button:has-text("By archetype")'); await page.waitForSelector('.list-scroll .sec-h');
    const g = await page.locator('.list-scroll .sec-h').count(); if (g < 3) throw new Error('expected archetype groups, got ' + g);
    await shot('preview_mobile_tree_list.png');
  });
  await step('build: gear page (9 slots incl. 2 rings)', async () => {
    await toHub(); await tile('Gear'); await page.waitForSelector('.gslot');
    const labels = await page.locator('.gslot .t-label').allTextContents();
    if (labels.length !== 9 || labels.filter(l => /ring/i.test(l)).length !== 2) throw new Error('slots: ' + labels.join(','));
    if (await page.locator('.gslot[data-on="true"]').count()) { await click('button:has-text("Clear")'); }
  });
  await step('build: gear picker (weapon = class weapon, level-capped)', async () => {
    await click('.gslot:has-text("Weapon")'); await page.waitForSelector('.sheet .picker-list .row');
    const r = await page.evaluate(() => { const rows = [...document.querySelectorAll('.sheet .picker-list .row')]; return { n: rows.length, subs: [...new Set(rows.map(x => x.dataset.sub))], max: Math.max(...rows.map(x => +x.dataset.lvl)), cls: [...new Set(rows.map(x => x.dataset.cls).filter(Boolean))] }; });
    const lvl = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wynncodex.v1')); const c = s.sync.characters.find(c => c.id === s.sync.activeId) || s.sync.characters[0]; return { level: c.level, type: c.type.toLowerCase() }; });
    const W = { warrior: 'spear', knight: 'spear', archer: 'bow', hunter: 'bow', mage: 'wand', darkwizard: 'wand', assassin: 'dagger', ninja: 'dagger', shaman: 'relik', skyseer: 'relik' }[lvl.type];
    if (r.subs.length !== 1 || r.subs[0] !== W) throw new Error(`weapon picker shows ${r.subs} for ${lvl.type}`);
    if (r.max > lvl.level) throw new Error(`item above level ${r.max} > ${lvl.level}`);
    await shot('preview_mobile_gear_picker.png');
    await closeSheet();
  });
  await step('build: search + equip a helmet (saved per character)', async () => {
    await click('.gslot:has-text("Helmet")'); await page.waitForSelector('.sheet .picker-list .row');
    await page.fill('.sheet input[name="gear-q"]', 'cap'); await page.waitForTimeout(300);
    const subs = await page.evaluate(() => [...new Set([...document.querySelectorAll('.sheet .picker-list .row')].map(x => x.dataset.sub))]);
    if (subs.length !== 1 || subs[0] !== 'helmet') throw new Error('helmet search shows ' + subs);
    await click('.sheet .picker-list .row'); await page.waitForSelector('.sheet .mc-tip');
    const card = await page.locator('.sheet .mc-tip').textContent(); if (!/Combat Lv\. Min/.test(card)) throw new Error('no requirements on item card');
    await click('.sheet-foot button:has-text("Equip")'); await page.waitForSelector('.sheet', { state: 'detached' });
    if (!(await page.locator('.gslot[data-on="true"]:has-text("Helmet")').count())) throw new Error('helmet not equipped');
    const saved = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wynncodex.v1')); return Object.entries(s.gear || {}).map(([k, v]) => [k, Object.keys(v)]); });
    if (!saved.some(([k, v]) => k.includes(':') && v.includes('helmet'))) throw new Error('gear not saved per character: ' + JSON.stringify(saved));
    await shot('preview_mobile_gear.png');
  });
  await step('build: upgrades (real items with reasons)', async () => {
    await toHub(); await tile('Upgrades'); await page.waitForSelector('.up-row');
    const r = await page.evaluate(() => [...document.querySelectorAll('.up-row')].slice(0, 6).map(x => ({ name: x.querySelector('.t-row').textContent, why: x.querySelectorAll('.t-rowmeta').length })));
    if (r.some(x => x.why < 2)) throw new Error('upgrade without reasons ' + JSON.stringify(r));
    const known = await page.evaluate(async names => { const it = await (await fetch('data/items.json')).json(); const s = new Set(it.map(i => i.n)); return names.filter(n => !s.has(n)); }, r.map(x => x.name));
    if (known.length) throw new Error('unknown items suggested ' + known);
    await shot('preview_mobile_upgrades.png');
    await click('.up-row'); await page.waitForSelector('.sheet .mc-tip'); await closeSheet();
  });
  await step('build: builds class hub', async () => { await page.goto(URL + '#/items/me/builds'); await page.waitForSelector('.hub-page .tile'); const n = await page.locator('.tile').count(); if (n !== 5) throw new Error('class tiles ' + n); }, { hub: true });
  await step('build: class builds list with sources', async () => {
    await tile('Shaman'); await page.waitForSelector('.list-scroll .row');
    const t = await page.locator('.pane-list').first().textContent(); if (!/Wynncraft forums/.test(t) || !/Leveling loadouts/i.test(t)) throw new Error('missing source note / sections');
    await shot('preview_mobile_builds.png');
  });
  await step('build: build detail -> use as my gear', async () => {
    await click('.list-scroll .row', 0); await page.waitForSelector('button:has-text("Use as my gear")');
    const d = await page.evaluate(() => ({ src: [...document.querySelectorAll('.pane-detail a')].map(a => a.href), rows: document.querySelectorAll('.pane-detail .row').length }));
    if (!d.src.some(h => h.startsWith('https://forums.wynncraft.com/'))) throw new Error('no forum source link');
    if (!d.src.some(h => /wynnbuilder/.test(h))) throw new Error('no WynnBuilder link');
    if (d.rows < 8) throw new Error('build lists ' + d.rows + ' items');
    await shot('preview_mobile_build_detail.png');
    await click('button:has-text("Use as my gear")'); await page.waitForSelector('.gslot');
    const n = await page.locator('.gslot[data-on="true"]').count(); if (n < 8) throw new Error('loaded only ' + n + ' slots');
  });
  await step('build: gear is in the journal backup, tokens are not', async () => {
    const r = await page.evaluate(() => { const s = localStorage.getItem('wynncodex.v1'); return { gear: /"gear":\{/.test(s), tok: /token|Bearer/i.test(s) }; });
    if (!r.gear) throw new Error('gear missing from journal state'); if (r.tok) throw new Error('token-like data in journal');
  });

  // ---- Sync popover (saved username -> straight to character choice) ----
  await page.goto(URL + '#/quests'); await page.waitForSelector('.who');
  await step('sync: popover with saved user', async () => {
    await click('nav button:has-text("Salted")'); await page.waitForSelector('.sheet .char-row');
    const inputs = await page.locator('.sheet input[name="wynn-ign"]').count(); if (inputs) throw new Error('username form shown although a username is saved');
    const rows = await page.locator('.sheet .char-row').count(); if (rows < 15) throw new Error('expected Salted characters, got ' + rows);
    const merge = await page.locator('.sheet .char-merge').count(); if (!merge) throw new Error('missing All characters toggle row');
    await assertCharPicker(page, '.sheet');
    await assertNoScroll(page, '.sheet .char-grid', 'sync picker');
    await assertNoScroll(page, '.sheet', 'sync sheet');
    const sheet = await page.evaluate(() => { const s = document.querySelector('.sheet').getBoundingClientRect(); return { h: s.height, vh: innerHeight, w: s.width, vw: innerWidth, bot: s.bottom }; });
    if (sheet.h > sheet.vh - 8 || sheet.bot > sheet.vh + 1) throw new Error(`sheet overflows viewport: ${Math.round(sheet.h)} of ${sheet.vh}`);
    if (!prof.phone && sheet.w > 520) throw new Error('desktop dropdown too wide ' + sheet.w);
    const cur = await page.locator('.sheet .char-row[data-on="true"]').count(); if (cur !== 1) throw new Error('current marker count ' + cur);
  });
  await shot('preview_mobile_sync.png');
  await step('sync: report + merge row', async () => { await click('.sheet button:has-text("matched")'); });
  await step('sync: pick shaman closes sheet', async () => { await click('.sheet .char-row:has-text("Shaman")'); await page.waitForTimeout(700); if (await page.locator('.sheet').count()) throw new Error('sheet did not close after picking'); });
  await step('sync: header buttons match + logo clean', async () => {
    const info = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('.navbar .nav-btn')];
      const box = b => { const r = b.getBoundingClientRect(), s = getComputedStyle(b); return { h: Math.round(r.height), bg: s.backgroundColor, br: s.borderRadius, bd: s.borderTopColor, sh: s.boxShadow }; };
      const b = btns.map(box);
      const logo = document.querySelector('.brand-logo');
      const ls = logo ? getComputedStyle(logo) : {};
      const inner = document.querySelector('.prof-btn .w-6, .prof-btn [class*="emeraldbg"]');
      return { n: btns.length, h: b.map(x => x.h), sameH: b.every(x => x.h === b[0].h), sameBg: b.every(x => x.bg === b[0].bg), sameBd: b.every(x => x.bd === b[0].bd), sameSh: b.every(x => x.sh === b[0].sh), logoBg: ls.backgroundColor, logoFilter: ls.filter, logoShadow: ls.boxShadow, innerBox: !!inner, dot: !!document.querySelector('.prof-dot') };
    });
    if (info.n < 3) throw new Error('expected 3 header buttons, got ' + info.n);
    if (!info.sameH) throw new Error('header button heights differ: ' + info.h);
    if (!info.sameBg || !info.sameBd || !info.sameSh) throw new Error('header button chrome differs');
    if (info.innerBox) throw new Error('profile still has an inner square box');
    if (!info.dot) throw new Error('missing linked-profile dot');
    if (info.logoFilter && info.logoFilter !== 'none') throw new Error('logo has a filter halo');
  });
  await step('sync: reopen switcher stays put (3 times)', async () => {
    const inspect = async (tag) => {
      await page.waitForTimeout(450); // past the 400ms backdrop-guard + animation
      const n = await page.locator('.sheet').count();
      if (n !== 1) throw new Error(`${tag}: expected 1 sheet, got ${n}`);
      const g = await page.evaluate(() => {
        const s = document.querySelector('.sheet').getBoundingClientRect();
        const kb = document.documentElement.classList.contains('kb-open');
        return { top: s.top, bot: s.bottom, h: s.height, vh: innerHeight, kb, title: document.querySelector('.sheet .t-page')?.textContent || '' };
      });
      if (g.kb) throw new Error(`${tag}: stale kb-open`);
      if (g.top < 8) throw new Error(`${tag}: sheet cut off at top (${Math.round(g.top)})`);
      if (g.bot > g.vh + 1) throw new Error(`${tag}: sheet cut off at bottom (${Math.round(g.bot)} / ${g.vh})`);
      if (g.h > g.vh - 8) throw new Error(`${tag}: sheet taller than viewport`);
      return g;
    };
    const open = async () => { await click('nav .prof-btn, nav button:has-text("Salted"), nav button:has-text("Shaman"), nav button:has-text("Archer")'); await page.waitForSelector('.sheet .char-row, .sheet input[name="wynn-ign"]'); };
    const close = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(300); if (await page.locator('.sheet').count()) await page.evaluate(() => document.querySelector('.overlay')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))); await page.waitForTimeout(200); };
    await open();
    const first = await inspect('open-1');
    await click('.sheet .char-row:has-text("Archer")');
    await page.waitForTimeout(800);
    if (await page.locator('.sheet').count()) throw new Error('sheet did not close after switching character');
    await open();
    const second = await inspect('open-2');
    if (Math.abs(second.bot - first.bot) > 24 && prof.phone) throw new Error(`sheet jumped: first bot ${first.bot} retry ${second.bot}`);
    await click('.sheet button:has-text("Different name")');
    await page.waitForSelector('.sheet input[name="wynn-ign"]');
    await page.fill('.sheet input[name="wynn-ign"]', 'Salted');
    await page.press('.sheet input[name="wynn-ign"]', 'Enter');
    await page.waitForSelector('.sheet .char-row', { timeout: 20000 });
    await inspect('after-rename');
    await close();
    for (let i = 0; i < 3; i++) {
      await open();
      await inspect('reopen-' + (i + 1));
      if (i < 2) await close();
    }
    await close();
  });
  await step('sync: change user form (no autofocus, input+button visible)', async () => {
    await click('nav button:has-text("Salted"), nav button:has-text("Shaman")', 0).catch(async () => { await click('nav button >> nth=1'); });
    await page.waitForSelector('.sheet'); await click('.sheet button:has-text("Different name")'); await page.waitForSelector('.sheet input[name="wynn-ign"]');
    const f = await page.evaluate(() => document.activeElement?.tagName); if (prof.phone && f === 'INPUT') throw new Error('input autofocused on mobile');
    const vis = await page.evaluate(() => { const i = document.querySelector('.sheet input').getBoundingClientRect(), b = document.querySelector('.sheet form button').getBoundingClientRect(); return i.top >= 0 && b.bottom <= innerHeight; }); if (!vis) throw new Error('input/button not visible');
  });
  // simulate keyboard: shrink visual viewport var and verify the sheet sits above it
  if (prof.phone) await step('sync: keyboard simulated (--kb)', async () => {
    await simKb(page, 300);
    await assertKbField(page, '.sheet input', '.sheet form button');
  });
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);

  // ---- Map tab ----
  {
    let relayCalls = 0; let relayMode = 'ok';
    await page.route(RELAY + '/**', r => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
      relayCalls++;
      if (relayMode === 'offline') return r.fulfill({ status: 403, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ error: 'Forbidden', detail: 'You are not online on the Wynncraft network. [WAPI44]', code: 403, identifier: 'WAPI44' }) });
      const k = relayCalls * 40;
      r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([{ name: 'Salted', uuid: 'me', server: 'WC7', x: 470 + k, y: 70, z: -1600, class: 'archer',
        party: [{ name: 'Partner', uuid: 'p1', x: 520, y: 70, z: -1570 }], friends: [{ name: 'Pal', uuid: 'f1', x: 400, y: 70, z: -1650 }], guild: [{ name: 'Guildie', uuid: 'g1', x: 560, y: 70, z: -1700 }] }]) });
    });
    await clearKb(page);
    await page.evaluate(() => { localStorage.removeItem('wynncodex.live'); localStorage.removeItem('wynncodex.map'); });
    await step('map: tab bar has Map, labels fit', async () => {
      const r = await page.evaluate(() => { const tb = document.querySelector('.bottom-tabs'); if (!tb || getComputedStyle(tb).display === 'none') return { skip: true };
        const a = [...tb.querySelectorAll('a')]; return { n: a.length, map: a.some(x => x.getAttribute('href') === '#/map'), clipped: a.filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.textContent), tbW: tb.scrollWidth, vw: innerWidth }; });
      if (r.skip) { const d = await page.locator('.tab-row a[href="#/map"]').count(); if (!d) throw new Error('desktop Map tab missing'); return; }
      if (r.n !== 6 || !r.map) throw new Error('expected 6 tabs incl. Map, got ' + r.n);
      if (r.clipped.length) throw new Error('tab labels clipped: ' + r.clipped.join(','));
      if (r.tbW > r.vw + 1) throw new Error('tab bar overflows');
    });
    await step('map: full-height view between header and tab bar', async () => {
      await page.goto(URL + '#/map'); await page.waitForSelector('.leaflet-container');
      await page.waitForFunction(() => document.querySelectorAll('.leaflet-tile-loaded').length >= 4, null, { timeout: 15000 }); await page.waitForTimeout(400);
      const g = await page.evaluate(() => { const m = document.querySelector('.map-view').getBoundingClientRect(), nav = document.querySelector('.navbar').getBoundingClientRect(), tb = document.querySelector('.bottom-tabs'); const tr = tb && getComputedStyle(tb).display !== 'none' ? tb.getBoundingClientRect() : null;
        return { top: m.top, bot: m.bottom, h: m.height, navBot: nav.bottom, tabTop: tr ? tr.top : innerHeight, docH: document.documentElement.scrollHeight, vh: innerHeight, tabPos: tb ? getComputedStyle(tb).position : '' }; });
      if (Math.abs(g.top - g.navBot) > 1.5) throw new Error(`map top ${g.top} != header bottom ${g.navBot}`);
      if (Math.abs(g.bot - g.tabTop) > 1.5) throw new Error(`map bottom ${g.bot} != tab bar top ${g.tabTop}`);
      if (g.docH > g.vh + 1) throw new Error('page scrolls on map tab');
      if (prof.phone && g.tabPos !== 'fixed') throw new Error('tab bar not fixed');
      const ctl = await page.evaluate(() => [...document.querySelectorAll('.map-ctl button, .map-status')].filter(b => getComputedStyle(b).display !== 'none' && b.offsetParent).map(b => { const r = b.getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom]; }));
      const m = await page.evaluate(() => { const r = document.querySelector('.map-view').getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom]; });
      for (const c of ctl) if (c[0] < m[0] - 1 || c[1] > m[1] + 1 || c[2] < m[2] - 1 || c[3] > m[3] + 1) throw new Error('map control cut off ' + c.map(Math.round));
    });
    if (prof.name.startsWith('iPhone')) await page.screenshot({ path: SHOTS + 'preview_mobile_map_plain.png' });
    await step('map: markers render + tap shows name', async () => {
      await page.waitForFunction(() => +(document.querySelector('.map-sprites')?.dataset.n || 0) > 3, null, { timeout: 8000 });
      const box = await page.evaluate(() => { const c = document.querySelector('.map-canvas').getBoundingClientRect(); const mk = document.querySelector('.map-sprites').__wc.markers().find(p => p.x > 70 && p.x < c.width - 70 && p.y > 70 && p.y < c.height - 40); return mk && { x: c.left + mk.x, y: c.top + mk.y }; });
      if (!box) throw new Error('no tappable marker in view');
      prof.phone ? await page.touchscreen.tap(box.x, box.y) : await page.mouse.click(box.x, box.y);
      await page.waitForSelector('.map-pop .leaflet-popup-content b', { timeout: 4000 });
      const t = await page.textContent('.map-pop b'); if (!t || t.length < 2) throw new Error('popup has no name');
    });
    await step('map: filter sheet fits + toggles', async () => {
      const before = +(await page.getAttribute('.map-sprites', 'data-n'));
      await click('[aria-label="Map filters"]'); await page.waitForSelector('.sheet .map-cat');
      const f = await page.evaluate(() => { const s = document.querySelector('.sheet'), b = s.querySelector('.sheet-body'), r = s.getBoundingClientRect(); return { sh: b.scrollHeight, ch: b.clientHeight, sw: s.scrollWidth, cw: s.clientWidth, top: r.top, bot: r.bottom, vh: innerHeight, n: s.querySelectorAll('.map-cat').length }; });
      if (f.sh > f.ch + 1) throw new Error('filter sheet scrolls');
      if (f.sw > f.cw + 1) throw new Error('filter sheet horizontal overflow');
      if (f.top < 0 || f.bot > f.vh + 1) throw new Error('filter sheet cut off');
      if (f.n < 9) throw new Error('expected 9 filter options, got ' + f.n);
      await click('.sheet .map-cat[data-cat="quest"]'); await click('.sheet .map-cat[data-cat="dungeon"]'); await click('.sheet .map-cat[data-cat="travel"]');
      await click('.sheet button:has-text("Done")'); await page.waitForTimeout(400);
      const after = +(await page.getAttribute('.map-sprites', 'data-n')); if (after >= before && before > 0) throw new Error(`toggling categories did not hide markers (${before} -> ${after})`);
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('wynncodex.map') || '{}').cats?.quest); if (saved !== false) throw new Error('filter not persisted');
    });
    await step('map: live sheet from status chip (sign-in first, token under Advanced)', async () => {
      const chip = await page.textContent('.map-status'); if (!/Sign in/.test(chip)) throw new Error('signed-out chip text: ' + chip);
      await click('.map-status'); await page.waitForSelector('.sheet .signin-btn');
      if (await page.locator('.sheet #live-relay').count()) throw new Error('relay URL is still user-entered');
      if (await page.evaluate(() => !!document.querySelector('.sheet #live-token')?.closest('.fold.is-open'))) throw new Error('manual token not tucked under Advanced');
      await click('.sheet .signin-alt:has-text("Advanced")'); await page.waitForSelector('.sheet #live-token', { state: 'visible' });
      await page.fill('#live-token', 'audit-token');
      await page.evaluate(() => { window.__wcPoll = 1200; });
      await click('.sheet button:has-text("Save & test")');
      await page.waitForFunction(() => !document.querySelector('.sheet'), null, { timeout: 6000 });
      const inBackup = await page.evaluate(() => (localStorage.getItem('wynncodex.v1') || '').includes('audit-token')); if (inBackup) throw new Error('token leaked into journal state/backup');
    });
    await step('map: live players + interpolation + people sheet', async () => {
      await page.waitForFunction(() => document.querySelectorAll('.pd').length === 4, null, { timeout: 8000 });
      const st = await page.textContent('.map-status'); if (!/Live/.test(st)) throw new Error('status not live: ' + st);
      const me = await page.evaluate(() => { const e = document.querySelector('.pd-me'); return { name: e.textContent, gold: getComputedStyle(e.querySelector('.pd-dot')).backgroundColor }; });
      if (!/Salted/.test(me.name) || !/Archer/i.test(me.name)) throw new Error('my dot missing name/class: ' + me.name);
      const p0 = await page.evaluate(() => document.querySelector('.pd-me').getBoundingClientRect().left);
      await page.waitForTimeout(1500);
      const mid = await page.evaluate(() => document.querySelector('.pd-me').getBoundingClientRect().left);
      if (Math.abs(mid - p0) < 0.2) throw new Error('my dot did not move between polls');
      await click('[aria-label="Players"]'); await page.waitForSelector('.sheet .people-row');
      const rows = await page.locator('.sheet .people-row').count(); if (rows !== 4) throw new Error('people rows ' + rows);
      await click('.sheet .people-row:has-text("Partner")'); await page.waitForTimeout(900);
      if (await page.locator('.sheet').count()) throw new Error('people sheet did not close after Center');
    });
    await step('map: polling stops when hidden / off tab', async () => {
      await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
      const a = relayCalls; await page.waitForTimeout(3000); if (relayCalls > a + 1) throw new Error(`kept polling while hidden (${relayCalls - a})`);
      await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
      await page.waitForTimeout(400);
      await page.goto(URL + '#/quests'); await page.waitForSelector('.who, .link-card, .hub-page');
      const b = relayCalls; await page.waitForTimeout(3000); if (relayCalls > b) throw new Error(`kept polling off the map tab (${relayCalls - b})`);
    });
    await step('map: 403 not online shows inline status', async () => {
      relayMode = 'offline'; await page.goto(URL + '#/map'); await page.waitForSelector('.leaflet-container');
      await page.waitForFunction(() => /Not online/.test(document.querySelector('.map-status')?.textContent || ''), null, { timeout: 6000 });
      if (await page.locator('.pd').count()) throw new Error('stale player dots while offline');
    });
    await step('map: ⋮ menu opens Live tracking', async () => {
      await click('[aria-label="More"]'); await click('button:has-text("Live tracking")'); await page.waitForSelector('.sheet .signin-btn');
      const v = await page.inputValue('#live-token'); if (v !== 'audit-token') throw new Error('saved token not prefilled'); await page.waitForTimeout(450);
      await page.keyboard.press('Escape'); await page.waitForTimeout(500);
      if (!/#\/map$/.test(await page.evaluate(() => location.hash))) throw new Error('hash not reset after closing live sheet');
    });
    await page.evaluate(() => { localStorage.removeItem('wynncodex.live'); window.__wcPoll = 0; });
    await page.unroute(RELAY + '/**');
  }

  // ---- Sign in with Wynncraft (OAuth2 + PKCE), mocked Wynncraft + relay ----
  {
    const SU = (await (await fetch(URL + 'api/player/Salted')).json()).uuid;
    let authUrl = null, tokenBody = null, mode = 'ok', signedPhase = false; const authHdrs = [], leaked = [];
    const onReq = rq => { if (signedPhase && /proxy\.cors\.dev|corsproxy\.net|cors\.lol|\/api\/player/.test(rq.url())) leaked.push(rq.url()); };
    page.on('request', onReq);
    let hold = null; // set to a promise to keep the Wynncraft page "open" so the in-app waiting states can be inspected
    await ctx.route('https://wynncraft.com/authorize**', async r => {
      if (hold) await hold;
      authUrl = new globalThis.URL(r.request().url());
      const back = new globalThis.URL(authUrl.searchParams.get('redirect_uri'));
      back.searchParams.set('code', 'audit-code'); back.searchParams.set('state', authUrl.searchParams.get('state') || '');
      r.fulfill({ status: 302, headers: { location: back.toString() } });
    });
    const j = (r, status, body) => r.fulfill({ status, contentType: 'application/json', headers: CORS, body: JSON.stringify(body) });
    await ctx.route(RELAY + '/**', async r => {
      const rq = r.request(); const u = new globalThis.URL(rq.url());
      if (rq.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
      if (u.pathname === '/oauth/token') { tokenBody = JSON.parse(rq.postData() || '{}'); return j(r, 200, { access_token: 'wgc_audit_token_123', token_type: 'bearer', scope: 'identify main_access' }); }
      authHdrs.push(rq.headers().authorization || '');
      if (mode === 'expired') return j(r, 403, { error: 'InvalidTokenError', detail: 'Invalid token [WAUTHENTICATION2]', code: 403, identifier: 'WAUTHENTICATION2' });
      if (u.pathname === '/v3/oauth/me') return j(r, 200, { application: { client_id: 'audit-client', scopes: ['identify', 'main_access'] }, profiles: { [SU]: { username: 'Salted', primary: true, rank: 'Player', supportRank: null, accessRules: {} } } });
      if (u.pathname === '/v3/map/locations/player') return j(r, 200, [{ name: 'Salted', uuid: SU, server: 'WC1', x: 470, y: 70, z: -1600, party: [], friends: [], guild: [] }]);
      if (u.pathname.startsWith('/v3/player/')) { const up = await fetch(URL + 'api' + u.pathname.slice(3) + u.search); return r.fulfill({ status: up.status, contentType: 'application/json', headers: CORS, body: await up.text() }); }
      return j(r, 404, { error: 'NotFound' });
    });
    // Both flows end with the profile sheet showing the account; popup mode also has to finish its own sheet first.
    const signedIn = () => page.waitForFunction(() => !location.search && !document.querySelector('.so-sheet, .so-full') && document.querySelector('.sheet .signed-in'), null, { timeout: 25000 });
    const popups = []; ctx.on('page', pg => popups.push(pg));
    await page.evaluate(() => { localStorage.removeItem('wynncodex.live'); localStorage.removeItem('wynncodex.auth'); });
    await page.goto(URL + '#/quests'); await page.waitForSelector('.who');
    await step('auth: profile sheet offers Sign in with Wynncraft', async () => {
      await click('nav .prof-btn'); await page.waitForSelector('.sheet .signin-btn');
      const g = await page.evaluate(() => { const s = document.querySelector('.sheet').getBoundingClientRect(); return { bot: s.bottom, top: s.top, vh: innerHeight }; });
      if (g.top < 8 || g.bot > g.vh + 1) throw new Error('sheet cut off with sign-in row ' + JSON.stringify(g));
      await assertNoScroll(page, '.sheet', 'sync sheet w/ sign-in');
    });
    await shot('preview_mobile_signin.png');
    await step('auth: sign-in round trip (state + PKCE S256, scopes, redirect back, own profile synced)', async () => {
      signedPhase = true;
      await click('.sheet .signin-btn');
      await signedIn();
      const q = Object.fromEntries(authUrl.searchParams);
      if (q.client_id !== CLIENT_ID || q.response_type !== 'code') throw new Error('authorize params ' + JSON.stringify(q));
      if (q.redirect_uri !== URL) throw new Error('redirect_uri ' + q.redirect_uri);
      for (const sc of ['identify', 'main_access', 'character_list_access', 'character_data_access', 'character_build_access', 'online_status']) if (!q.scope.split(' ').includes(sc)) throw new Error('missing scope ' + sc);
      if (!q.state || q.state.length < 20) throw new Error('weak/missing state');
      if (q.code_challenge_method !== 'S256' || q.code_challenge_type !== 'S256') throw new Error('PKCE method params');
      if (!tokenBody || tokenBody.code !== 'audit-code' || tokenBody.redirect_uri !== URL) throw new Error('token body ' + JSON.stringify(tokenBody));
      if (s256(tokenBody.code_verifier) !== q.code_challenge) throw new Error('code_challenge != S256(code_verifier)');
      if ('client_secret' in tokenBody) throw new Error('client secret sent from the browser');
      const st = await page.evaluate(() => ({ hash: location.hash, auth: localStorage.getItem('wynncodex.auth') || '', v1: localStorage.getItem('wynncodex.v1') || '', title: document.querySelector('.sheet .t-page')?.textContent, who: document.querySelector('.sheet .signed-in')?.textContent, rows: document.querySelectorAll('.sheet .char-row').length }));
      if (st.hash !== '#/quests') throw new Error('hash not restored: ' + st.hash);
      if (!st.auth.includes('wgc_audit_token_123')) throw new Error('token not stored');
      if (st.v1.includes('wgc_audit')) throw new Error('token leaked into journal state/backup');
      if (!/Salted's characters/.test(st.title) || !/Signed in as Salted/.test(st.who)) throw new Error('identity not shown: ' + st.title + ' / ' + st.who);
      if (st.rows < 15) throw new Error('own characters not loaded: ' + st.rows);
      if (!authHdrs.length || authHdrs.some(h => h !== 'Bearer wgc_audit_token_123')) throw new Error('relay calls without the OAuth bearer');
      if (leaked.length) throw new Error('personal calls went through public proxies: ' + leaked[0]);
      await page.waitForFunction(() => document.querySelector('.prof-dot')?.dataset.state === 'auth', null, { timeout: 15000 }).catch(async () => { throw new Error('header dot ' + await page.getAttribute('.prof-dot', 'data-state')); });
    });
    await shot('preview_mobile_signedin.png');
    await step('auth: sign-out then in-app flow states (' + (prof.phone ? 'branded hand-off + toast' : 'popup sheet + window') + ')', async () => {
      await page.evaluate(() => { localStorage.removeItem('wynncodex.auth'); }); await page.reload(); await page.waitForSelector('.who');
      await click('nav .prof-btn'); await page.waitForSelector('.sheet .signin-btn');
      let release; hold = new Promise(r => { release = r; });
      setTimeout(() => { release(); hold = null; }, 20000); // never leave the mocked Wynncraft page hanging
      const n0 = popups.length;
      await click('.sheet .signin-btn');
      if (prof.phone) {
        await page.waitForSelector('.so-full', { timeout: 4000 });
        const t = await page.textContent('.so-full'); if (!/Connecting to Wynncraft/.test(t)) throw new Error('hand-off text: ' + t);
        const g = await page.evaluate(() => { const r = document.querySelector('.so-full').getBoundingClientRect(); return { w: r.width, h: r.height, vw: innerWidth, vh: innerHeight, z: getComputedStyle(document.querySelector('.so-full')).position }; });
        if (g.w < g.vw - 1 || g.h < g.vh - 1 || g.z !== 'fixed') throw new Error('hand-off not full-screen ' + JSON.stringify(g));
        await page.screenshot({ path: SHOTS + 'preview_mobile_signin_handoff.png' });
        release(); hold = null;
        await page.waitForSelector('.so-toast', { timeout: 25000 });
        if (!/Signed in as Salted/.test(await page.textContent('.so-toast'))) throw new Error('toast text');
        await page.screenshot({ path: SHOTS + 'preview_mobile_signin_return.png' });
        await signedIn();
      } else {
        await page.waitForSelector('.so-sheet[data-state="work"]', { timeout: 4000 });
        await page.waitForFunction(n => true, 0); await page.waitForTimeout(500);
        if (popups.length !== n0 + 1) throw new Error('no sign-in window opened');
        const pop = popups[popups.length - 1];
        const t = await page.textContent('.so-sheet'); if (!/Finish in the Wynncraft window/.test(t) || !/Sign in with Wynncraft/.test(t)) throw new Error('sheet text: ' + t);
        const vw = await pop.evaluate(() => ({ w: innerWidth, h: innerHeight })).catch(() => null);
        if (vw && (vw.w > 700 || vw.h > 900)) throw new Error('popup not window-sized ' + JSON.stringify(vw));
        await page.screenshot({ path: SHOTS + 'preview_desktop_signin_waiting.png' });
        release(); hold = null;
        await page.waitForSelector('.so-sheet[data-state="ok"], .so-sheet[data-state="work"]:has-text("Signed in as")', { timeout: 25000 });
        await page.screenshot({ path: SHOTS + 'preview_desktop_signin_done.png' });
        await signedIn();
        if (!pop.isClosed()) await pop.waitForEvent('close', { timeout: 6000 }).catch(() => { throw new Error('sign-in window did not close itself'); });
        const st = await page.evaluate(() => ({ search: location.search, hash: location.hash })); if (st.search || st.hash !== '#/quests') throw new Error('app window navigated: ' + JSON.stringify(st));
        if (await page.evaluate(() => localStorage.getItem('wynncodex.oauth.pending'))) throw new Error('pending record left behind');
      }
    });
    if (!prof.phone) await step('auth: popup closed by user cancels quietly; blocked popup falls back to redirect', async () => {
      await page.evaluate(() => { localStorage.removeItem('wynncodex.auth'); }); await page.reload(); await page.waitForSelector('.who');
      await click('nav .prof-btn'); await page.waitForSelector('.sheet .signin-btn');
      let release; hold = new Promise(r => { release = r; });
      setTimeout(() => { release(); hold = null; }, 15000);
      const n0 = popups.length; await click('.sheet .signin-btn'); await page.waitForSelector('.so-sheet'); await page.waitForTimeout(400);
      if (popups.length !== n0 + 1) throw new Error('no window'); await popups[popups.length - 1].close(); release(); hold = null;
      await page.waitForFunction(() => !document.querySelector('.so-sheet'), null, { timeout: 6000 }).catch(() => { throw new Error('sheet stuck after the window was closed'); });
      if (await page.evaluate(() => localStorage.getItem('wynncodex.auth'))) throw new Error('auth stored without consent');
      await page.evaluate(() => { window.open = () => null; });
      await click('.sheet .signin-btn');
      await page.waitForFunction(() => !location.search && !document.querySelector('.so-sheet, .so-full') && document.querySelector('.sheet .signed-in'), null, { timeout: 25000 }).catch(async () => { throw new Error('redirect fallback failed: ' + (await page.evaluate(() => location.href))); });
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    });
    await step('auth: pick character through relay', async () => {
      const n0 = authHdrs.length; await click('.sheet .char-row:has-text("Shaman")'); await page.waitForTimeout(900);
      if (authHdrs.length <= n0) throw new Error('character refresh did not use the relay');
      if (leaked.length) throw new Error('leak: ' + leaked[0]);
    });
    await step('auth: map uses the sign-in (no token form)', async () => {
      await page.evaluate(() => { window.__wcPoll = 1200; }); await page.goto(URL + '#/map'); await page.waitForSelector('.leaflet-container');
      await page.waitForSelector('.pd-me', { state: 'attached', timeout: 8000 }).catch(async () => { throw new Error('no .pd-me; status=' + await page.textContent('.map-status') + ' auth=' + await page.evaluate(() => localStorage.getItem('wynncodex.auth')?.slice(0, 120)) + ' hdrs=' + authHdrs.slice(-3)); });
      const st = await page.textContent('.map-status'); if (!/Live/.test(st)) throw new Error('status ' + st);
      await click('[aria-label="More"]'); await click('button:has-text("Live tracking")'); await page.waitForSelector('.sheet .signed-in');
      if (await page.locator('.sheet .signin-btn').count()) throw new Error('sign-in button shown while signed in');
      await click('.sheet button:has-text("Done")'); await page.waitForTimeout(500);
    });
    await step('auth: expired token -> inline status + re-auth prompt', async () => {
      mode = 'expired';
      await page.waitForFunction(() => /Sign-in expired/.test(document.querySelector('.map-status')?.textContent || '') || /Sign in/.test(document.querySelector('.map-status')?.textContent || ''), null, { timeout: 8000 });
      const a = await page.evaluate(() => JSON.parse(localStorage.getItem('wynncodex.auth') || '{}')); if (!a.expired) throw new Error('token not marked expired');
      const dot = await page.getAttribute('.prof-dot', 'data-state'); if (dot !== 'expired') throw new Error('header dot ' + dot);
      await click('nav .prof-btn'); await page.waitForSelector('.sheet .signin-btn:has-text("Sign in again")');
    });
    await step('auth: re-auth then sign out', async () => {
      mode = 'ok';
      await click('.sheet .signin-btn:has-text("Sign in again")');
      await signedIn();
      if (!/#\/map/.test(await page.evaluate(() => location.hash))) throw new Error('did not return to the map');
      await click('.sheet .signed-in button:has-text("Sign out")');
      const a = await page.evaluate(() => localStorage.getItem('wynncodex.auth')); if (a) throw new Error('auth not cleared on sign out');
      await page.waitForSelector('.sheet .signin-btn');
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    });
    await step('auth: cancelled consent shows a notice', async () => {
      await ctx.unroute('https://wynncraft.com/authorize**');
      await ctx.route('https://wynncraft.com/authorize**', r => { const u = new globalThis.URL(r.request().url()); const back = new globalThis.URL(u.searchParams.get('redirect_uri')); back.searchParams.set('error', 'AccessDenied'); back.searchParams.set('state', u.searchParams.get('state')); r.fulfill({ status: 302, headers: { location: back.toString() } }); });
      await click('nav .prof-btn'); await click('.sheet .signin-btn');
      await page.waitForFunction(() => !location.search && /cancelled/.test(document.body.innerText), null, { timeout: 25000 });
      if (await page.evaluate(() => localStorage.getItem('wynncodex.auth'))) throw new Error('auth stored after cancel');
      await page.waitForTimeout(450); await click(prof.phone ? '.sheet [aria-label="Close"]' : '.so-sheet [aria-label="Close"]'); await page.waitForTimeout(400); if (!prof.phone) { await click('.sheet [aria-label="Close"]'); await page.waitForTimeout(300); }
    });
    page.off('request', onReq);
    await ctx.unroute(RELAY + '/**'); await ctx.unroute('https://wynncraft.com/authorize**');
    await page.evaluate(() => { window.__wcPoll = 0; });
  }

  // ---- menu / search / emerald ----
  await page.goto(URL + '#/quests'); await page.waitForSelector('.who');
  await step('menu', async () => { await click('[aria-label="More"]'); });
  await step('emerald converter', async () => { await click('button:has-text("Emerald converter")'); await page.waitForSelector('.sheet'); });
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await step('search', async () => { await click('[aria-label="Search"]'); await page.waitForSelector('.sheet input'); await page.fill('.sheet input', 'a'); await page.waitForTimeout(300); });
  await page.keyboard.press('Escape');
  if (errs.length) fails.push(L('page errors: ' + errs.slice(0, 2).join(' | ')));
  await ctx.close();
}
await browser.close();
const fs = await import('node:fs');
const path = await import('node:path');
const DIST = join(ROOT, 'dist');
const allow = /^(https?:\/\/(www\.)?w3\.org|https?:\/\/leafletjs\.com|https?:\/\/(\*|[\w-]+(\.[\w-]+)*)\.workers\.dev|https?:\/\/reactjs\.org\/docs\/error-decoder|https?:\/\/api\.wynncraft\.com|https?:\/\/wynncraft\.com\/authorize|https?:\/\/proxy\.cors\.dev|https?:\/\/www\.corsproxy\.net|https?:\/\/api\.cors\.lol)/;
const extOk = new Set(['.js', '.css', '.html']);
const found = [];
const walk = (d) => { for (const n of fs.readdirSync(d)) { const pth = path.join(d, n); if (fs.statSync(pth).isDirectory()) walk(pth); else if (extOk.has(path.extname(pth))) {
  const t = fs.readFileSync(pth, 'utf8');
  for (const m of t.matchAll(/https?:\/\/[^\s"'`\)\]>]+/g)) {
    if (!allow.test(m[0])) found.push(pth.replace(DIST + '/', '') + ' ' + m[0].slice(0, 140));
  }
}}};
walk(DIST);
if (found.length) { console.log('EXTERNAL ORIGINS IN DIST html/css/js:'); for (const x of found.slice(0, 20)) console.log(' -', x); fails.push('external origins in dist: ' + found.length); }
else console.log('external origins in dist html/css/js: none (w3.org / react error-decoder strings only)');
console.log(`checks run: ${checks}`);
{ const fs = await import('node:fs'); const it = new Set(JSON.parse(fs.readFileSync('/workspace/wynncraft-wiki/public/data/items.json')).map(i => i.n)); const B = JSON.parse(fs.readFileSync('/workspace/wynncraft-wiki/public/data/builds.json')).builds;
  const bad = B.flatMap(b => [...Object.values(b.items || {}), ...(b.mythic ? [b.mythic] : [])].filter(n => !it.has(n)).map(n => `${b.id}: ${n}`)); checks++;
  if (bad.length) fails.push('builds.json names not in item DB: ' + bad.slice(0, 5).join(', '));
  if (B.some(b => !/^https:\/\/forums\.wynncraft\.com\//.test(b.url))) fails.push('build without forum source'); }
console.log(fails.length ? 'FAILS:\n' + fails.map(f => ' - ' + f).join('\n') : 'ALL PASS');
process.exit(fails.length ? 1 : 0);
