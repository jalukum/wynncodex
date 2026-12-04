// Map data: official markers (api.wynncraft.com v3, cached 1h upstream, no CORS) + place labels from map.wynncraft.com.
// Writes public/data/map.json. Image tiles come from scripts/make-map-tiles.py (Wynntils main map render, MIT).
import fs from 'node:fs/promises';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'public/data/map.json');
const UA = { 'User-Agent': 'WynnCodex-personal/1.0' };

// category -> marker icon files (icons self-hosted in public/map/icons)
export const CATS = [
  { id: 'quest', label: 'Quests', icons: ['Content_Quest.png', 'Content_Miniquest.png'], on: true },
  { id: 'dungeon', label: 'Dungeons', icons: ['Content_Dungeon.png', 'Content_CorruptedDungeon.png', 'Content_Raid.png', 'Content_BossAltar.png'], on: true },
  { id: 'cave', label: 'Caves', icons: ['Content_Cave.png', 'Content_GrindSpot.png', 'Content_UltimateDiscovery.png'], on: false },
  { id: 'travel', label: 'Travel', icons: ['Special_FastTravel.png', 'Special_SeaskipperFastTravel.png', 'Special_HousingAirBalloon.png', 'Merchant_Horse.png'], on: true },
  { id: 'service', label: 'Services', icons: ['NPC_Blacksmith.png', 'NPC_ItemIdentifier.png', 'NPC_TradeMarket.png', 'NPC_TradingMarket.png', 'NPC_GuildMaster.png', 'Merchant_KeyForge.png'], on: false },
  { id: 'merchant', label: 'Merchants', icons: ['Merchant_Emerald.png', 'Merchant_Potion.png', 'Merchant_Scroll.png', 'Merchant_Armour.png', 'Merchant_Weapon.png', 'Merchant_Accessory.png', 'Merchant_Tool.png', 'Merchant_Other.png'], on: false },
  { id: 'prof', label: 'Professions', icons: ['Profession_Weaponsmithing.png', 'Profession_Armouring.png', 'Profession_Tailoring.png', 'Profession_Jeweling.png', 'Profession_Woodworking.png', 'Profession_Alchemism.png', 'Profession_Scribing.png', 'Profession_Cooking.png'], on: false },
  { id: 'special', label: 'Special', icons: ['Special_Rune.png', 'Special_LightRealm.png', 'Special_RootsOfCorruption.png', 'tnt.png', 'painting.png'], on: false },
];
const ICON_ALIAS = { 'NPC_TradingMarket.png': 'NPC_TradeMarket.png', 'tnt.png': 'Special_Rune.png', 'painting.png': 'Special_Rune.png' };

async function get(u, type = 'json') {
  for (let i = 0; i < 4; i++) {
    try { const r = await fetch(u, { headers: UA }); if (r.ok) return type === 'json' ? r.json() : r.text(); } catch {}
    await new Promise(r => setTimeout(r, 1500 * (i + 1)));
  }
  throw new Error('fetch failed ' + u);
}
const titleCase = s => s.replace(/(^\w)|(\s+\w)/g, c => c.toUpperCase());

export async function scrapeMap() {
  const raw = await get('https://api.wynncraft.com/v3/map/locations/markers');
  const catOf = {}; CATS.forEach((c, i) => c.icons.forEach(ic => { catOf[ic] = i; }));
  const icons = [];
  const iconIdx = ic => { const f = ICON_ALIAS[ic] || ic; let i = icons.indexOf(f); if (i < 0) { icons.push(f); i = icons.length - 1; } return i; };
  const m = [];
  for (const r of raw) {
    const c = catOf[r.icon]; if (c == null) continue;
    m.push([+r.x, +r.z, c, iconIdx(r.icon), titleCase(String(r.name).trim())]);
  }
  // labels: parse the official map's labels.js (name, x, z, level, size)
  const js = await get('https://map.wynncraft.com/js/labels.js', 'text');
  const re = /fromWorldToLatLng\((-?\d+),\s*-?\d+,\s*(-?\d+),\s*d\)\),\s*\(c = new L\.DivIcon\(\{[^}]*?html:\s*e\(\s*(['"])(.*?)\3\s*,\s*['"](\d+)['"]/gs;
  const labels = [];
  for (const x of js.matchAll(re)) {
    const html = x[4].replace(/\\'/g, "'");
    const lv = (html.match(/\[Lv\.?\s*([^\]]+)\]/) || [])[1];
    const name = html.replace(/<[^>]+>.*$/s, '').replace(/<[^>]+>/g, '').trim();
    const size = +x[5];
    labels.push([name, +x[1], +x[2], lv ? lv.trim() : '', size >= 25 ? 0 : size >= 16 ? 1 : 2]); // 0 province, 1 town, 2 area
  }
  const out = { updated: new Date().toISOString(), bounds: { x1: -2560, z1: -6144, x2: 2047, z2: -1 }, cats: CATS.map(({ id, label, on }) => ({ id, label, on })), icons, m, labels };
  await fs.writeFile(OUT, JSON.stringify(out));
  console.log(`map.json: ${m.length} markers, ${labels.length} labels, ${icons.length} icons`);
  return out;
}
if (import.meta.url === `file://${process.argv[1]}`) await scrapeMap();
