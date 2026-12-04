// WynnCodex scraper: wynncraft.wiki.gg MediaWiki API + api.wynncraft.com v3
import fs from 'node:fs/promises';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DATA = path.join(ROOT, 'public/data'), ASSETS = path.join(ROOT, 'public/assets');
const API = 'https://wynncraft.wiki.gg/api.php';
const WIKI = 'https://wynncraft.wiki.gg/wiki/';
const UA = { 'User-Agent': 'WynnCodex-personal/1.0' };
await fs.mkdir(DATA, { recursive: true }); await fs.mkdir(path.join(ASSETS, 'icons'), { recursive: true });

async function api(params) {
  const u = API + '?' + new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let i = 0; i < 4; i++) {
    try { const r = await fetch(u, { headers: UA }); if (r.ok) return await r.json(); } catch {}
    await new Promise(r => setTimeout(r, 1500 * (i + 1)));
  }
  throw new Error('API failed ' + u);
}
const wikiUrl = t => WIKI + encodeURIComponent(t.replace(/ /g, '_')).replace(/%2F/g, '/');
async function categoryMembers(cat) {
  let out = [], cont = {};
  do {
    const d = await api({ action: 'query', list: 'categorymembers', cmtitle: cat, cmlimit: '500', cmnamespace: '0', ...cont });
    out.push(...d.query.categorymembers.map(m => m.title)); cont = d.continue || null;
  } while (cont);
  return out;
}
async function contents(titles) {
  const res = {};
  for (let i = 0; i < titles.length; i += 50) {
    const d = await api({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', titles: titles.slice(i, i + 50).join('|') });
    for (const p of d.query.pages) if (p.revisions) res[p.title] = p.revisions[0].slots.main.content;
  }
  return res;
}
async function pageText(t) { const d = await api({ action: 'parse', page: t, prop: 'wikitext', redirects: '1' }); return d.parse.wikitext; }

// ---------- markup cleaning ----------
function stripTemplates(s, keep) {
  let prev;
  do {
    prev = s;
    s = s.replace(/\{\{([^{}]*)\}\}/g, (m, inner) => {
      const parts = inner.split('|'); const name = parts[0].trim().toLowerCase();
      if (keep) { const k = keep(name, parts, inner); if (k !== undefined) return k; }
      if (name === 'c' || name === 'color') return parts.slice(2).join('|') || '';
      if (name === 'location') { const o = Object.fromEntries(parts.slice(1).map(p => p.split('=')).filter(a => a.length > 1).map(([a, ...b]) => [a.trim(), b.join('=').trim()])); return `[${o.x ?? ''}, ${o.y ?? ''}, ${o.z ?? ''}]`; }
      if (name === 'wynnicon2' || name === 'wynnicon') return parts.slice(2).join(' ');
      if (name === 'l' || name === 'link') return parts[parts.length - 1];
      if (name.startsWith('cbicon') || name === 'spoiler' || name.startsWith('infobox')) return '';
      if (parts.length === 2 && name.length < 12 && !/=/.test(parts[1])) return parts[1];
      return '';
    });
  } while (s !== prev);
  return s;
}
function clean(s) {
  if (!s) return '';
  s = s.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '');
  s = stripTemplates(s).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '');
  s = s.replace(/\[\[(File|Image|Category):[^\[\]]*(\[\[[^\]]*\]\][^\[\]]*)*\]\]/gi, '');
  s = s.replace(/\[\[([^\]|]*)\|\[([^\]]*)\]\]\]/g, '[$2]').replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2').replace(/\[\[([^\]]*)\]\]/g, (m, a) => a.replace(/^:/, '').split('#').pop());
  s = s.replace(/\[https?:\/\/\S+ ([^\]]+)\]/g, '$1');
  s = s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/'{2,}/g, '').replace(/&nbsp;/g, ' ').replace(/__\w+__/g, '');
  return s.replace(/[ \t]+/g, ' ').replace(/ \]/g, ']').trim();
}
const links = s => [...(s || '').matchAll(/\[\[([^\]|#]+)(?:[^\]]*)\]\]/g)].map(m => m[1].trim()).filter(t => !/^(File|Image|Category):/i.test(t));
function parseInfobox(text, name) {
  const i = text.search(new RegExp('\\{\\{\\s*Infobox/' + name, 'i')); if (i < 0) return null;
  let depth = 0, j = i;
  for (; j < text.length; j++) { if (text.startsWith('{{', j)) { depth++; j++; } else if (text.startsWith('}}', j)) { depth--; j++; if (!depth) break; } }
  const body = text.slice(i + 2, j - 1);
  // split on top-level pipes
  const fields = {}; let cur = '', d = 0, b = 0, parts = [];
  for (let k = 0; k < body.length; k++) {
    const c = body[k], n = body[k + 1];
    if (c === '{' && n === '{') { d++; cur += '{{'; k++; continue; }
    if (c === '}' && n === '}') { d--; cur += '}}'; k++; continue; }
    if (c === '[' && n === '[') { b++; cur += '[['; k++; continue; }
    if (c === ']' && n === ']') { b--; cur += ']]'; k++; continue; }
    if (c === '|' && !d && !b) { parts.push(cur); cur = ''; continue; }
    cur += c;
  }
  parts.push(cur);
  for (const p of parts.slice(1)) { const e = p.indexOf('='); if (e > 0) fields[p.slice(0, e).trim().toLowerCase()] = p.slice(e + 1).trim(); }
  return { fields, end: j + 1 };
}
const coordRe = /\[\s*(-?\d+)\s*,\s*(-?\d+)\s*(?:,\s*(-?\d+)\s*)?\]/;
function toCoords(s) { const m = (s || '').match(coordRe); if (!m) return null; return m[3] !== undefined ? { x: +m[1], y: +m[2], z: +m[3] } : { x: +m[1], z: +m[2] }; }
const listItems = s => (s || '').split(/\n|<br\s*\/?>/i).map(l => clean(l.replace(/^[*#:]+/, ''))).filter(Boolean);

// ---------- quests ----------
function parseStages(text) {
  const body = text.replace(/<!--[\s\S]*?-->/g, '').replace(/\{\|[\s\S]*?\n\|\}/g, '').replace(/\{\{MobTable[\s\S]*?\n\|\}/g, '').replace(/<gallery[\s\S]*?<\/gallery>/g, '');
  const heads = [...body.matchAll(/^(={2,4})\s*([^=\n]+?)\s*\1\s*$/gm)];
  const stages = [];
  for (let h = 0; h < heads.length; h++) {
    const title = clean(heads[h][2]);
    if (!/^(stage|part|step)\b/i.test(title)) continue;
    const start = heads[h].index + heads[h][0].length; const end = h + 1 < heads.length ? heads[h + 1].index : body.length;
    const chunk = stripTemplates(body.slice(start, end).replace(/(?<!\{)\{([^{}\n]{1,30})\}(?!\})/g, ''));
    const st = { title, objective: '', coords: null, blocks: [] };
    for (let raw of chunk.split('\n')) {
      raw = raw.trim(); if (!raw || /^\{\||^\|/.test(raw)) continue;
      const dm = raw.match(/^\*+\s*'''\s*(.+?)\s*:?\s*'''\s*:?\s*(.*)$/);
      if (raw.startsWith('»')) {
        const o = clean(raw.slice(1)); if (!st.objective) { st.objective = o; st.coords = toCoords(o); } else st.blocks.push({ t: 'objective', text: o, coords: toCoords(o) });
      } else if (dm) {
        let speaker = clean(dm[1]).replace(/:$/, ''); let line = clean(dm[2]);
        const sc = speaker.indexOf(': '); if (sc > 0 && sc < 40) { line = (speaker.slice(sc + 2) + ' ' + line).trim(); speaker = speaker.slice(0, sc); }
        if (line) st.blocks.push({ t: 'say', speaker, line });
      } else {
        const txt = clean(raw.replace(/^[*#:]+/, ''));
        if (txt && txt.length > 1 && !/^(right|left|center|thumb|\d+px)/i.test(txt)) st.blocks.push({ t: raw.startsWith('*') ? 'note' : 'text', text: txt, coords: toCoords(txt) });
      }
    }
    if (st.objective || st.blocks.length) stages.push(st);
  }
  return stages;
}
console.log('Quests: listing category…');
const qTitles = (await categoryMembers('Category:Quests')).filter(t => !t.includes('/') && !/\(\d+(\.\d+)*\)/.test(t));
const qText = await contents(qTitles);
const quests = []; const keyCount = {};
for (const [title, text] of Object.entries(qText)) {
  const ib = parseInfobox(text, 'Quest'); if (!ib) continue;
  const f = ib.fields; Object.keys(f).forEach(k => keyCount[k] = (keyCount[k] || 0) + 1);
  if (/removed|legacy/i.test(f.type || '') || /\{\{\s*(Removed|Legacy)/i.test(text)) continue;
  const intro = clean((text.slice(ib.end).split(/\n==/)[0] || '').split('\n').filter(l => l.trim() && !l.startsWith('{{') && !l.startsWith('[[File')).join(' '));
  const reqRaw = f.requiredquest || f.requirement || f.requirements || f.quest || f.req || f.prerequisite || f.prerequisites || '';
  const prereqs = links(reqRaw).filter(t => qTitles.includes(t) || qText[t]);
  const level = parseInt(clean(f.level)) || parseInt(clean(f.combatlevel || f.combat || '')) || 0;
  quests.push({
    name: clean(f.name) || title, title, type: clean(f.type) || 'Quest', level,
    length: clean(f.length), difficulty: clean(f.difficulty), region: clean(f.province) || clean(f.region),
    location: clean(f.location), startNpc: clean(f.npc), startCoords: toCoords(f.coordinates || f.coords || '') || null,
    xp: clean(f.experience || f.xp), emeralds: clean(f.emeralds),
    prerequisites: prereqs, next: links(f.nextquest||'').concat(), previous: links(f.previousquest||''), profLevels: Object.fromEntries(['fishing','farming','mining','woodcutting','combat'].filter(p=>f[p+'level']).map(p=>[p,parseInt(clean(f[p+'level']))])), requirementsText: reqRaw ? listItems(reqRaw) : [],
    requiredItems: listItems(f.requireditem || f.items || f.requireditems || f['required items'] || ''),
    rewards: listItems(f.reward || f.rewards || ''),
    summary: intro.slice(0, 600), stages: parseStages(text.slice(ib.end)), wikiUrl: wikiUrl(title),
  });
}
for (const q of quests) if (!q.startCoords) { const s = q.stages.find(s => s.coords); if (s) q.startCoords = s.coords; }
quests.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
console.log('infobox keys', Object.entries(keyCount).sort((a, b) => b[1] - a[1]).map(e => e.join(':')).join(' '));
await fs.writeFile(path.join(DATA, 'quests.json'), JSON.stringify(quests));
console.log('quests', quests.length);

// ---------- tables helper ----------
function tables(text) {
  return [...text.matchAll(/\{\|[\s\S]*?\n\|\}/g)].map(m => {
    const rows = m[0].split(/\n\|-[^\n]*/).slice(1);
    return rows.map(r => {
      const cells = []; let cur = null;
      for (const line of r.split('\n')) {
        if (/^\|\}/.test(line)) break;
        if (/^[|!]/.test(line) && !/^\|\+/.test(line)) { if (cur !== null) cells.push(cur); cur = line.slice(1); }
        else if (cur !== null) cur += '\n' + line;
      }
      if (cur !== null) cells.push(cur);
      return cells.flatMap(c => c.split(/\|\||!!/)).map(c => { const p = c.match(/^\s*(?:style|align|class|rowspan|colspan|width|data-sort-value)[^|\[{]*\|(?!\|)([\s\S]*)$/); return (p ? p[1] : c).trim(); });
    }).filter(r => r.length);
  });
}
const fileOf = s => (s.match(/\[\[File:([^|\]]+)/) || [])[1];
const iconFiles = new Set();

// ---------- dungeons / raids / altars ----------
const dText = await pageText('Dungeons');
const dList = dText.split('==Removed Dungeons==')[0];
const dungeons = [];
for (const t of tables(dList)) for (const r of t) {
  if (r.length < 9 || !/\[\[/.test(r[1])) continue;
  const icon = fileOf(r[0]); if (icon) iconFiles.add(icon);
  const name = clean(r[1]);
  dungeons.push({ kind: /^Corrupted/.test(name) ? 'corrupted' : 'dungeon', name, minLevel: parseInt(clean(r[2])) || 0, recLevel: clean(r[3]),
    coords: { x: parseInt(clean(r[4])), z: parseInt(clean(r[5])) }, quest: clean(r[6]).replace(/^None$/, ''), secondChance: /yes/i.test(clean(r[7])), boss: clean(r[8]).replace(/\s+/g, ' '), icon: icon || null, wikiUrl: wikiUrl(links(r[1])[0] || name) });
}
const rText = await pageText('Raids');
const rSect = rText.split('== List of Raids ==')[1].split('\n== ')[0];
for (const r of tables(rSect)[0] || []) {
  if (r.length < 5) continue;
  const icon = fileOf(r[0]); if (icon) iconFiles.add(icon);
  const name = clean(r[0]);
  dungeons.push({ kind: 'raid', name, minLevel: parseInt(clean(r[1])) || 0, recLevel: '', coords: null, quest: clean(r[2]), cost: clean(r[3]), boss: clean(r[4]), rewards: listItems(r[5] || ''), icon: icon || null, wikiUrl: wikiUrl(links(r[0])[0] || name) });
}
// raid coords from raid pages infobox
const raidPages = await contents(dungeons.filter(d => d.kind === 'raid').map(d => decodeURIComponent(d.wikiUrl.split('/wiki/')[1]).replace(/_/g, ' ')));
for (const d of dungeons.filter(d => d.kind === 'raid')) {
  const t = Object.entries(raidPages).find(([k]) => k === d.name)?.[1] || ''; const ib = parseInfobox(t, 'Raid') || parseInfobox(t, 'Location') || parseInfobox(t, '');
  const f = ib?.fields || {}; const x = parseInt(clean(f.xcoordinate || f.x || '')), z = parseInt(clean(f.zcoordinate || f.z || ''));
  d.lore = clean(f.lore || ''); d.length = clean(f.length || ''); d.difficulty = clean(f.difficulty || ''); if (f.rewards) d.rewards = listItems(f.rewards).filter(r => !/^May include/i.test(r));
  d.coords = !isNaN(x) && !isNaN(z) ? { x, z } : toCoords(clean(f.coordinates || f.coords || f.location || '')) ;
  d.region = clean(f.province || f.region || f.location || '');
}
// boss altars
const altarTitles = (await categoryMembers('Category:Boss Altars')).filter(t => !t.includes('/'));
const altarText = await contents(altarTitles);
for (const [title, text] of Object.entries(altarText)) {
  const ib = parseInfobox(text, '') ; const f = ib?.fields || {};
  const xc = parseInt(clean(f.xcoordinate || '')), zc = parseInt(clean(f.zcoordinate || ''));
  const coord = (!isNaN(xc) && !isNaN(zc)) ? { x: xc, z: zc } : toCoords(clean(text.match(/\{\{Location[^}]*\}\}/)?.[0] || '')) || toCoords(clean(f.coordinates || f.coords || f.location || '')) || (f.x && f.z ? { x: parseInt(clean(f.x)), z: parseInt(clean(f.z)) } : null);
  const lvl = parseInt(clean(f.suggestedlevel || f.level || f.combat || f['level requirement'] || '')) || parseInt((text.match(/level\s*(\d+)/i) || [])[1]) || 0;
  dungeons.push({ kind: 'altar', name: clean(f.name) || title, minLevel: lvl, coords: coord, boss: clean(f.boss || ''), lore: clean(f.lore || ''), tribute: clean(f.tribute || ''), rewards: listItems(f.rewards || '').filter(r => !/^May include/i.test(r)), region: clean(f.province || f.location || ''), summary: clean((text.slice(ib?.end || 0).split(/\n==/)[0] || '').split('\n').filter(l => l.trim() && !l.startsWith('[[File') && !l.startsWith('{{')).join(' ')).slice(0, 300), wikiUrl: wikiUrl(title) });
}
await fs.writeFile(path.join(DATA, 'dungeons.json'), JSON.stringify(dungeons));
console.log('dungeons', Object.entries(dungeons.reduce((a, d) => (a[d.kind] = (a[d.kind] || 0) + 1, a), {})));

// ---------- secret discoveries ----------
const sText = await pageText('Secret Discoveries');
const sList = sText.split('== List of Discoveries ==')[1].split('\n==Notes')[0];
const discoveries = [];
for (const part of sList.split(/\n===\s*/).slice(1)) {
  const region = part.split('===')[0].trim();
  const blurb = clean(part.split('\n')[1] && !part.split('\n')[1].startsWith('{|') ? part.split('\n')[1] : '');
  const items = [];
  for (const t of tables(part)) for (const r of t) {
    if (r.length < 5 || !/\[\[/.test(r[0])) continue;
    const locs = [...r[1].matchAll(/\{\{Location([^}]*)\}\}/g)].map(m => { const o = Object.fromEntries(m[1].split('|').map(p => p.split('=')).filter(a => a.length > 1).map(([a, ...b]) => [a.trim(), clean(b.join('='))])); return { place: o.location || '', x: parseInt(o.x), y: parseInt(o.y) || undefined, z: parseInt(o.z) }; }).filter(c => !isNaN(c.x) && !isNaN(c.z));
    items.push({ name: clean(r[0]), coords: locs, place: locs[0]?.place || clean(r[1]), requirements: clean(r[2]).replace(/^None$/, ''), xp: parseInt(clean(r[3])) || 0, level: parseInt(clean(r[4])) || 0, wikiUrl: wikiUrl(links(r[0])[0] || clean(r[0])) });
  }
  if (items.length) discoveries.push({ region, blurb, discoveries: items });
}
// hints: short intro of each discovery page
const allDisc = discoveries.flatMap(g => g.discoveries);
const dTexts = await contents(allDisc.map(d => decodeURIComponent(d.wikiUrl.split('/wiki/')[1]).replace(/_/g, ' ')));
for (const d of allDisc) {
  const t = dTexts[d.name] || Object.entries(dTexts).find(([k]) => k.toLowerCase() === d.name.toLowerCase())?.[1];
  if (!t) continue;
  const sec = t.match(/==\s*(?:How to (?:get there|find|reach|obtain|access)|Location|Directions|Guide|Walkthrough|Obtaining)[^=]*==\s*\n([\s\S]*?)(?=\n==|$)/i);
  const tt = stripTemplates(t.replace(/<!--[\s\S]*?-->/g, '')); const sec2 = tt.match(/==\s*(?:How to (?:get there|find|reach|obtain|access)|Location|Directions|Guide|Walkthrough|Obtaining)[^=]*==\s*\n([\s\S]*?)(?=\n==|$)/i);
  const src = sec2 ? sec2[1] : tt.split(/\n==/)[0];
  d.hint = clean(src.split('\n').filter(l => l.trim() && !/^\{\||^\||^\[\[File|^\{\{/.test(l.trim())).slice(0, 6).join(' ')).slice(0, 700);
}
await fs.writeFile(path.join(DATA, 'discoveries.json'), JSON.stringify(discoveries));
console.log('discoveries', allDisc.length, 'regions', discoveries.length);

// ---------- leveling ----------
const lText = await pageText('Easy Leveling Guide');
const leveling = [];
for (const part of lText.split(/\n===\s*/).slice(1)) {
  const range = part.split('===')[0].trim(); const m = range.match(/(\d+)\s*-\s*(\d+)/); if (!m) continue;
  const spots = part.split('\n').filter(l => l.startsWith('*')).map(l => {
    const raw = l.replace(/^\*+/, ''); const txt = clean(raw);
    const cs = [...txt.matchAll(/\(?(-?\d{2,5})\s*[, ]\s*(-?\d{2,5})(?:\s*,\s*(-?\d{2,5}))?\)?/g)].map(c => c[3] ? { x: +c[1], y: +c[2], z: +c[3] } : { x: +c[1], z: +c[2] }).filter(c => Math.abs(c.x) > 30 || Math.abs(c.z) > 30);
    return { text: txt.replace(/\s*\((-?\d+[, ]+-?\d+[^)]*)\)\.?/g, '').trim(), places: links(raw), coords: cs };
  }).filter(s => s.text.length > 3);
  leveling.push({ range, min: +m[1], max: +m[2], spots });
}
await fs.writeFile(path.join(DATA, 'leveling.json'), JSON.stringify(leveling));
console.log('leveling brackets', leveling.length, 'spots', leveling.reduce((a, b) => a + b.spots.length, 0));

// ---------- items ----------
console.log('Items: fetching v3 database…');
const ir = await fetch('https://api.wynncraft.com/v3/item/database?fullResult', { headers: UA });
const raw = await ir.json();
const arr = Array.isArray(raw) ? raw : Object.entries(raw).map(([k, v]) => ({ internalName: k, ...v }));
const stripHtml = s => typeof s === 'string' ? s.replace(/<[^>]+>/g, '').trim() : undefined;
const items = arr.map(i => {
  const o = { n: i.displayName || i.internalName, t: i.type, s: i.subType || i.accessoryType || i.weaponType || i.armourType || undefined, r: i.tier || i.rarity || (i.type === 'ingredient' ? 'ingredient' : 'normal'),
    l: i.requirements?.level ?? i.level ?? 0, c: i.requirements?.classRequirement, req: i.requirements, el: i.elements, as: i.attackSpeed, dps: i.averageDps, ps: i.powderSlots,
    base: i.base, ids: i.identifications, lore: stripHtml(i.lore), mt: i.majorIds ? Object.keys(i.majorIds) : undefined, dr: i.dropRestriction, rs: i.restriction !== 'none' ? i.restriction : undefined };
  if (i.type === 'ingredient') { o.prof = i.requirements?.skills; o.l = i.requirements?.level ?? 0; o.r = 'ingredient'; o.tier = i.tier; o.mods = i.ingredientPositionModifiers; }
  for (const k in o) if (o[k] === undefined || o[k] === null) delete o[k];
  return o;
});
await fs.writeFile(path.join(DATA, 'items.json'), JSON.stringify(items));
console.log('items', items.length);

// ---------- assets ----------
async function grab(file, dest) {
  const d = await api({ action: 'query', prop: 'imageinfo', iiprop: 'url', titles: 'File:' + file, ...(dest.includes('banner') ? { iiurlwidth: '1920' } : {}) });
  const ii = d.query.pages[0]?.imageinfo?.[0]; if (!ii) { console.log('missing asset', file); return false; }
  const r = await fetch((dest.includes('banner') && ii.thumburl) || ii.url, { headers: UA }); if (!r.ok) return false;
  await fs.writeFile(path.join(ASSETS, dest), Buffer.from(await r.arrayBuffer())); return true;
}
const core = { 'WynncraftLogo.png': 'logo.png', 'CBQuestIcon.png': 'quest.png', 'CBRaidIcon.png': 'raid.png', 'CBDungeonIcon.png': 'dungeon.png', 'CBDiscoveryIcon.png': 'discovery.png', 'Emerald.png': 'emerald.png', 'LevelUp.png': 'levelup.png',
  'Warrior.png': 'class-warrior.png', 'Mage.png': 'class-mage.png', 'Archer.png': 'class-archer.png', 'Assassin.png': 'class-assassin.png', 'Shaman.png': 'class-shaman.png', 'Detlas.png': 'banner-detlas.jpg', 'Wynnplains.jpg': 'banner-plains.jpg' };
for (const [f, d] of Object.entries(core)) await grab(f, d);
for (const [f, d] of [['EmeraldBlockIcon.png', 'eb.png'], ['LiquidEmeraldIcon.png', 'le.png'], ['Emerald_Block.png', 'eb.png'], ['Liquid_Emerald.png', 'le.png']]) { try { await fs.access(path.join(ASSETS, d)); } catch { await grab(f, d); } }
for (const f of iconFiles) await grab(f, 'icons/' + f.replace(/[^\w.-]/g, '_'));
console.log('assets done', iconFiles.size, 'icons');

// ---------- map markers + labels ----------
await (await import('./scrape-map.mjs')).scrapeMap();
