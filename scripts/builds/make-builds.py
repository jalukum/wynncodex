# Validates scripts/builds/builds-src.json against public/data/items.json and writes public/data/builds.json.
# Every item name in the output exists in the item database; builds with an unknown item are dropped (and reported).
import json, re, unicodedata, datetime
ROOT = '/workspace/wynncraft-wiki/'
items = json.load(open(ROOT + 'public/data/items.json'))
src = json.load(open(ROOT + 'scripts/builds/builds-src.json'))
fold = lambda s: re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', s).lower())
by = {}
for i in items: by.setdefault(fold(i['n']), []).append(i)
WCLS = {'spear': 'warrior', 'bow': 'archer', 'wand': 'mage', 'dagger': 'assassin', 'relik': 'shaman'}
SLOTS = ['helmet', 'chestplate', 'leggings', 'boots', 'ring1', 'ring2', 'bracelet', 'necklace', 'weapon']
WANT = ['helmet', 'chestplate', 'leggings', 'boots', 'ring', 'ring', 'bracelet', 'necklace', None]
def find(name, slot):
    name = name.split('\x01')[0]  # 'A <-> B' alternatives: keep the first
    base = re.sub(r'\s*\[.*$', '', name).strip()
    base = re.sub(r'^Masterwork\s+', '', base)
    for c in by.get(fold(base), []):
        if slot is None and c['t'] == 'weapon': return c
        if slot and c.get('s') == slot: return c
    return None
out, dropped = [], []
for b in src:
    if b['kind'] == 'full':
        loadout, powders, bad = {}, {}, []
        for k, nm, want in zip(SLOTS, b['names'], WANT):
            it = find(nm, want)
            if not it: bad.append(nm); continue
            loadout[k] = it['n']
            m = re.search(r'\[([a-z0-9]+)\]', nm)
            if m: powders[k] = m.group(1)
        if bad: dropped.append((b['title'], bad)); continue
        w = find(b['names'][-1], None)
        cls = WCLS[w['s']]
        y = int(re.search(r'(\d{4})', b['date']).group(1))
        out.append(dict(id=f"{cls}-{fold(b['title'])}-{b['level']}", cls=cls, kind='leveling' if b['level'] < 105 else 'endgame', title=b['title'],
                        archetype=b['archetype'], level=b['level'], by=b['author'], date=b['date'], dated=y < 2024, source=b['thread'], url=b['url'],
                        builder=b['builder'], note=b['note'], items=loadout, powders=powders))
    else:
        w = find(b['mythic'], None)
        if not w: dropped.append((b['title'], [b['mythic']])); continue
        out.append(dict(id=f"idea-{fold(b['title'])}", cls=WCLS[w['s']], kind='idea', title=b['title'], archetype=b['archetype'], level=w['l'],
                        mythic=w['n'], by=b['by'], source=b['thread'], url=b['url'], builder=b['builder'], variants=b['variants'], uses=b['uses'], notes=b['notes']))
order = {'leveling': 0, 'endgame': 1, 'idea': 2}
out.sort(key=lambda b: (b['cls'], order[b['kind']], b['level'], b['title']))
json.dump({'updated': datetime.date.today().isoformat(), 'builds': out}, open(ROOT + 'public/data/builds.json', 'w'), ensure_ascii=False, separators=(',', ':'))
from collections import Counter
print('builds', len(out), Counter((b['cls'], b['kind']) for b in out)); print('dropped', dropped)
