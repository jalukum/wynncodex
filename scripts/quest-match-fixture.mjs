// Fixture: the six API names from Jaluku's Mage Lv43 sync report must all resolve.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveApiQuest, scoreSync, wikiIndex } from '../src/util.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = n => JSON.parse(readFileSync(join(ROOT, 'public/data', n), 'utf8'));
const journal = [...load('quests.json'), ...load('miniquests.json')];
const index = wikiIndex(journal);

// Exact unmatched list from the signed-in report (player jakaluma, Mage Lv43).
const FIXTURE = [
  'Grave Digger',
  'Mini-Quest - Slay Spiders',
  'Poisoning the Pest',
  'Mini-Quest - Gather Oak Logs',
  'Mini-Quest - Gather Gudgeon',
  'Mini-Quest - Gather Birch Logs',
];
const EXPECT = {
  'Grave Digger': 'Brothers Return',
  'Mini-Quest - Slay Spiders': 'Slay Spiders',
  'Poisoning the Pest': 'Dearly Departed',
  'Mini-Quest - Gather Oak Logs': 'Gather Oak Logs',
  'Mini-Quest - Gather Gudgeon': 'Gather Gudgeon',
  'Mini-Quest - Gather Birch Logs': 'Gather Birch Logs',
};

const score = scoreSync(FIXTURE, journal);
const errors = [];
if (score.unmatched.length) errors.push('unmatched: ' + score.unmatched.join(', '));
if (score.matched !== FIXTURE.length || score.api !== FIXTURE.length) errors.push(`expected ${FIXTURE.length}/${FIXTURE.length}, got ${score.matched}/${score.api}`);
for (const [api, wiki] of Object.entries(EXPECT)) {
  const got = resolveApiQuest(api, index);
  if (got !== wiki) errors.push(`${api} -> ${got} (expected ${wiki})`);
}

// Robustness: prefix, punctuation, case. Unknown names stay listed.
const variants = scoreSync([
  'mini-quest — slay spiders',
  'GRAVE DIGGER',
  'Poisoning the Pest!',
  'Mini-Quest - Gather Oak Logs.',
  'Mini-Quest: Gather Gudgeon',
  'Totally Fake Quest',
], journal);
const expectUnmatched = ['Totally Fake Quest'];
if (variants.matched !== 5) errors.push('variant matches expected 5, got ' + variants.matched + ' unmatched=' + variants.unmatched.join(', '));
if (variants.unmatched.join('\0') !== expectUnmatched.join('\0')) errors.push('unknown should stay listed, got ' + variants.unmatched.join(', '));

if (errors.length) {
  console.error('quest-match fixture FAILED');
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log('quest-match fixture: 6/6 of the unmatched list resolve; variants and leftover name ok');
