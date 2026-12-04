export type Coords = { x: number; y?: number; z: number };
export type Block = { t: 'say'; speaker: string; line: string } | { t: 'text' | 'note' | 'objective'; text: string; coords?: Coords | null };
export type Stage = { title: string; objective: string; coords: Coords | null; blocks: Block[] };
export type Quest = { name: string; title: string; type: string; level: number; length: string; difficulty: string; region: string; location: string; startNpc: string; startCoords: Coords | null; xp: string; emeralds: string; prerequisites: string[]; next: string[]; previous: string[]; profLevels: Record<string, number>; requirementsText: string[]; requiredItems: string[]; rewards: string[]; summary: string; stages: Stage[]; wikiUrl: string };
export type MiniQuest = { name: string; title: string; kind: 'slay' | 'gather' | 'misc'; profession?: string; level: number; location: string; region: string; startCoords?: Coords | null; items?: string; objective?: string; xp?: string; profXp?: string; rewards?: string[]; emeralds?: string; wikiUrl: string };
export type Dungeon = { kind: 'dungeon' | 'corrupted' | 'raid' | 'altar'; name: string; minLevel: number; recLevel?: string; coords: Coords | null; quest?: string; boss?: string; cost?: string; tribute?: string; rewards?: string[]; lore?: string; summary?: string; icon?: string | null; region?: string; length?: string; difficulty?: string; secondChance?: boolean; wikiUrl: string };
export type Discovery = { name: string; coords: (Coords & { place?: string })[]; place: string; requirements: string; xp: number; level: number; hint?: string; wikiUrl: string };
export type DiscoveryRegion = { region: string; blurb: string; discoveries: Discovery[] };
export type LevelBracket = { range: string; min: number; max: number; spots: { text: string; places: string[]; coords: Coords[] }[] };
export type Range = { min: number; raw: number; max: number };
export type Item = { ic?: string; n: string; t: string; s?: string; r: string; l: number; c?: string; req?: Record<string, any>; el?: string[]; as?: string; dps?: number; ps?: number; base?: Record<string, number | Range>; ids?: Record<string, number | Range>; lore?: string; mt?: string[]; dr?: string; rs?: string; prof?: string[]; tier?: number };
export type Character = { id: string; type: string; nickname?: string | null; level: number; totalLevel?: number; quests: string[]; dungeons: Record<string, number>; raids: Record<string, number>; discoveries?: number; gamemode?: string[]; contentCompletion?: number; skillPoints?: Record<string, number>; abilities?: CharAbilities };
/** Unlocked ability-tree nodes for a character (GET /v3/player/{uuid}/characters/{id}/abilities). `hidden` = privacy setting or scope denied. */
export type CharAbilities = { ids: string[]; links: string[]; at: number; hidden?: boolean };
export type SyncReport = { api: number; matched: number; unmatched: string[] };
export type Sync = { username: string; uuid?: string; own?: boolean; rank?: string; fetchedAt: number; characters: Character[]; activeId?: string; merge?: boolean; report?: SyncReport };

