import type { Item, Range } from './types';
/** Gear maths shared by the gear page and upgrade suggestions. Everything is computed from the baked item database. */
export const SKILLS = ['strength', 'dexterity', 'intelligence', 'defence', 'agility'] as const;
export type Skill = typeof SKILLS[number];
export const SKILL_EL: Record<Skill, string> = { strength: 'earth', dexterity: 'thunder', intelligence: 'water', defence: 'fire', agility: 'air' };
export const EL_SKILL: Record<string, Skill> = { earth: 'strength', thunder: 'dexterity', water: 'intelligence', fire: 'defence', air: 'agility' };
export const SKILL_SHORT: Record<Skill, string> = { strength: 'Str', dexterity: 'Dex', intelligence: 'Int', defence: 'Def', agility: 'Agi' };
export const ELEMENTS = ['earth', 'thunder', 'water', 'fire', 'air'];
const WEAPON_OF: Record<string, string> = { warrior: 'spear', archer: 'bow', mage: 'wand', assassin: 'dagger', shaman: 'relik' };
export const weaponOf = (cls?: string) => (cls ? WEAPON_OF[cls] : undefined);
const v = (x: number | Range | undefined) => (x == null ? 0 : typeof x === 'number' ? x : (x.max ?? x.raw));
const id = (i: Item, k: string) => v(i.ids?.[k]);
const RAW_SKILL: Record<Skill, string> = { strength: 'rawStrength', dexterity: 'rawDexterity', intelligence: 'rawIntelligence', defence: 'rawDefence', agility: 'rawAgility' };
export const isGear = (i: Item) => i.t === 'weapon' || i.t === 'armour' || i.t === 'accessory';
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Which elements a character leans into: skills with a real share of their points (fallback: elements of their gear). */
export function elementsFor(sp?: Record<string, number>, gear: Item[] = []): string[] {
  if (sp) {
    const vals = SKILLS.map(s => [s, sp[s] || 0] as const); const top = Math.max(0, ...vals.map(x => x[1]));
    const picked = vals.filter(([, n]) => n >= 20 && n >= top * 0.35).map(([s]) => SKILL_EL[s]);
    if (picked.length) return picked;
  }
  const n: Record<string, number> = {}; for (const g of gear) for (const e of g.el || []) n[e] = (n[e] || 0) + 1;
  return Object.entries(n).filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([e]) => e);
}

/** Feature vector used for ranking. Units differ, so each is normalised against the candidate pool. */
export function features(i: Item, els: string[]) {
  const hp = v(i.base?.baseHealth) + id(i, 'rawHealth');
  let dmg = id(i, 'spellDamage') + id(i, 'mainAttackDamage') * 0.8 + id(i, 'damage') + id(i, 'elementalDamage') + id(i, 'elementalSpellDamage');
  let elDmg = 0;
  for (const e of els) elDmg += id(i, `${e}Damage`) + id(i, `${e}SpellDamage`) + id(i, `${e}MainAttackDamage`) * 0.8;
  dmg += elDmg;
  const raw = id(i, 'rawSpellDamage') + id(i, 'rawMainAttackDamage') * 0.8 + id(i, 'rawDamage') + id(i, 'rawElementalSpellDamage');
  let sp = 0; for (const s of SKILLS) sp += id(i, RAW_SKILL[s]) * (els.includes(SKILL_EL[s]) ? 1 : 0.35);
  const util = id(i, 'walkSpeed') * 0.6 + id(i, 'manaRegen') * 4 + id(i, 'manaSteal') * 1.5 + id(i, 'healthRegenRaw') * 0.05 + id(i, 'lifeSteal') * 0.02;
  return { hp, dmg, elDmg, raw, sp, util, dps: i.dps || 0 };
}
type F = ReturnType<typeof features>;
const W: Record<keyof F, number> = { dps: 0, hp: 2, dmg: 3, elDmg: 0, raw: 1.5, sp: 1, util: 1 };
const WW: Record<keyof F, number> = { dps: 5, hp: 0.5, dmg: 1.5, elDmg: 0, raw: 1, sp: 0.6, util: 0.6 };

export type Ctx = { level: number; cls?: string; els: string[]; sp?: Record<string, number> };
export type Suggestion = { item: Item; score: number; reasons: string[]; warn?: string };

/** Unmet skill requirements given the synced skill points (null when we don't know them). */
export function unmet(i: Item, sp?: Record<string, number>): string | null {
  if (!sp || !i.req) return null;
  const miss = SKILLS.filter(s => typeof i.req![s] === 'number' && (i.req![s] as number) > (sp[s] || 0));
  return miss.length ? miss.map(s => `${i.req![s]} ${SKILL_SHORT[s]} (you have ${sp[s] || 0})`).join(', ') : null;
}

export function shortfall(i: Item, sp?: Record<string, number>) {
  if (!sp || !i.req) return 0; let n = 0;
  for (const s of SKILLS) { const r = i.req[s]; if (typeof r === 'number' && r > (sp[s] || 0)) n += r - (sp[s] || 0); }
  return n;
}
/** Rank `pool` for a slot. Score = weighted, pool-normalised stats + element fit − requirement penalties. Reasons compare to `current`. */
export function rank(pool: Item[], ctx: Ctx, current?: Item, weapon = false, n = 3): Suggestion[] {
  if (!pool.length) return [];
  const fs = pool.map(i => features(i, ctx.els));
  const keys = Object.keys(W) as (keyof F)[];
  const scale = {} as Record<keyof F, number>;
  for (const k of keys) { const s = fs.map(f => f[k]).filter(x => x > 0).sort((a, b) => a - b); scale[k] = s.length ? s[Math.floor(s.length * 0.9)] || s[s.length - 1] : 1; }
  const w = weapon ? WW : W;
  const score = (i: Item, f: F) => {
    let t = 0; for (const k of keys) t += w[k] * Math.max(-1, Math.min(1.6, f[k] / (scale[k] || 1)));
    const el = i.el || [];
    if (ctx.els.length && el.length) { const fit = el.filter(e => ctx.els.includes(e)).length; t += fit ? 0.6 * fit / el.length : -0.8; }
    t -= Math.min(4, shortfall(i, ctx.sp) * 0.1); // each missing skill point counts against the item
    t += 0.4 * Math.min(1, i.l / Math.max(1, ctx.level)); // newer gear has a bigger stat budget
    return t;
  };
  const cur = current ? features(current, ctx.els) : null;
  const curScore = current ? score(current, cur!) : -Infinity;
  return pool.map((i, k) => ({ i, f: fs[k], s: score(i, fs[k]) }))
    .filter(x => x.i.n !== current?.n && x.s > curScore)
    .sort((a, b) => b.s - a.s).slice(0, n)
    .map(({ i, f, s }) => ({ item: i, score: s, reasons: why(i, f, cur, ctx, weapon), warn: unmet(i, ctx.sp) || undefined }));
}
function why(i: Item, f: F, cur: F | null, ctx: Ctx, weapon: boolean): string[] {
  const d = (k: keyof F) => f[k] - (cur ? cur[k] : 0);
  const out: [number, string][] = [];
  const els = ctx.els.map(cap).join('/');
  if (weapon && d('dps') > 0) out.push([d('dps') / 40, `${cur ? '+' : ''}${Math.round(d('dps')).toLocaleString()} average DPS${cur ? ' vs current' : ''}`]);
  if (d('hp') > 0) out.push([d('hp') / 300, `${cur ? '+' : ''}${Math.round(d('hp')).toLocaleString()} health${cur ? ' vs current' : ''}`]);
  if (d('elDmg') > 0 && ctx.els.length) out.push([d('elDmg') / 8, `+${Math.round(d('elDmg'))}% ${els} damage — fits your skill points`]);
  else if (d('dmg') > 0) out.push([d('dmg') / 10, `+${Math.round(d('dmg'))}% damage${cur ? ' vs current' : ''}`]);
  if (d('raw') > 0) out.push([d('raw') / 60, `+${Math.round(d('raw'))} raw spell/attack damage`]);
  if (d('sp') > 0) out.push([d('sp') / 6, `+${Math.round(d('sp'))} skill points${ctx.els.length ? ` (mostly ${els})` : ''}`]);
  if (d('util') > 0) out.push([d('util') / 12, 'Better walk speed or mana sustain']);
  const fit = (i.el || []).filter(e => ctx.els.includes(e));
  if (fit.length && !out.some(o => o[1].includes('fits'))) out.push([0.5, `${fit.map(cap).join('/')} item — matches your elements`]);
  const r = out.sort((a, b) => b[0] - a[0]).slice(0, 2).map(x => x[1]);
  r.push(i.l > ctx.level ? `Lv ${i.l} — ${i.l - ctx.level} above you` : `Lv ${i.l}${ctx.level ? ` (you are ${ctx.level})` : ''}`);
  return r;
}

/** Summed requirements and identifications (max rolls) of an equipped set. */
export function totals(items: Item[]) {
  const req: Record<string, number> = { level: 0 }; const t: Record<string, number> = {};
  for (const it of items) {
    if (it.req) for (const [k, x] of Object.entries(it.req)) if (typeof x === 'number') req[k] = Math.max(req[k] || 0, x);
    req.level = Math.max(req.level, it.l);
    for (const [k, x] of Object.entries(it.base || {})) if (!/Damage/.test(k)) t[k] = (t[k] || 0) + v(x);
    for (const [k, x] of Object.entries(it.ids || {})) t[k] = (t[k] || 0) + v(x);
  }
  const list = Object.entries(t).filter(([, x]) => x).sort((a, b) => (a[0].startsWith('base') ? -1 : 0) - (b[0].startsWith('base') ? -1 : 0) || Math.abs(b[1]) - Math.abs(a[1]));
  return { req, list };
}
