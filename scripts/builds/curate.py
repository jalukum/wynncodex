# One-off curation: turns the forum extracts (/tmp/builds) into scripts/builds/builds-src.json (committed, hand-reviewed).
import json, re, html, urllib.parse
d = json.load(open('/tmp/builds/cands.json')); ubg = json.load(open('/tmp/builds/ubg.json'))
FORUM = 'https://forums.wynncraft.com/'
def link_of(x):
    for h in x['head'] + ([x['post']] if isinstance(x.get('post'), str) else (x.get('post') or [])):
        m = re.search(r'proxy\.php\?link=([^&\s]+)', h or '')
        if m: return urllib.parse.unquote(m.group(1))
def post_of(x):
    p = x.get('post'); p = ' '.join(p) if isinstance(p, list) else (p or '')
    m = re.search(r'posts/(\d+)/permalink', p)
    return FORUM + f'posts/{m.group(1)}/' if m else FORUM + f"threads/{x['file']}/"
PICK = [  # (file prefix, author, level, title, archetype, note)
 ('ahhhhh-help', 'weeb', 48, 'Pulsar leveling build', 'Paladin-leaning melee', 'Answer to a level-48 warrior asking for a leveling setup; budget, easy-to-find gear.'),
 ('lvl-100-warrior', 'Monkey_Suit', 100, 'Cosmic rainbow (Bedruthan)', 'Generalist', 'Cosmic Foundations set from the trade market, Summa rings from the Corkus geyser altar; generic rainbow build that can pivot archetypes.'),
 ('advice-for-endgame', 'Andkorn', 105, 'Budget Convergence', 'Battle Monk (Generalist)', 'Described as a cheap, low-skill Convergence build: high passive health regen and EHP, medium damage.'),
 ('archer-level-60', 'weeb', 60, 'Morph Infinity', None, 'Part of a level 60 / 70 / 85 archer progression.'),
 ('archer-level-60', 'weeb', 70, 'Morph Maelstrom', None, 'Part of a level 60 / 70 / 85 archer progression.'),
 ('archer-level-60', 'weeb', 85, 'Torrential Tide', None, 'Part of a level 60 / 70 / 85 archer progression.'),
 ('chi_kones', 'Cheo', 112, 'Stratiformis Hybrid Bolt', 'Boltslinger', 'Hybrid melee build balancing walk speed, health and damage (from a post-Fruma archer tier list).'),
 ('chi_kones', 'Cheo', 114, 'Labyrinth Trapper', 'Trapper', 'Very tanky with strong regeneration; best against enemies that do not move much.'),
 ('chi_kones', 'Cheo', 119, 'Freedom Spell Sharp', 'Sharpshooter', 'Classic rainbow spell build; the author ran it through 500+ raids.'),
 ('build-for-lv-60-and-70', 'BrightDanny', 70, 'Morph Thousand Waves', None, 'Budget, mostly buyable leveling setup.'),
 ('build-for-lv-60-and-70', 'BrightDanny', 88, 'Morph Overdrive', None, 'Same progression at level 88; the author stresses high spell-damage rolls on Overdrive.'),
 ('build-for-lv-60-and-70', 'BrightDanny', 100, 'Morph Overdrive (Lv 100)', None, 'Described as strong at level 100 for a low investment.'),
 ('lf-lvl-105-shaman', 'BlueTheSniper', 100, 'Cosmic Overdrive', None, 'Reply to a player looking for a level-105 shaman build.'),
 ('help-a-returning', 'weeb', 117, 'Olympic', 'Summoner', 'Shared for a returning player.'),
 ('comprehensive-guide', 'compend', 111, 'Nirvana lootrun', None, 'From a lootrunning guide for new and returning players.'),
 ('level-106', 'Monkey_Suit', 116, 'Budget Oblivion', 'Shadestepper', 'Budget build with good walk speed and decent EHP; Tenuto can be swapped for Durum\'s Serenity.'),
 ('playing-wynncraft-with-one-hand', 'RenZenthio', 120, 'Tanky Halcyon', 'Lightbender', 'A tanky variation of the Ultimate Build Guide Halcyon build (~23k EHP per the author).'),
]
out = []
for f, a, lv, title, arch, note in PICK:
    cand = [x for x in d if x['file'].startswith(f) and x['author'] == a and x.get('lvl') == lv]
    if title == 'Stratiformis Hybrid Bolt' or title in ('Labyrinth Trapper', 'Freedom Spell Sharp'):
        cand = [x for x in cand if title in ' '.join(x['head'])]
    if not cand: print('MISSING', f, a, lv, title); continue
    x = cand[0]
    out.append(dict(kind='full', title=title, archetype=arch, level=lv, author=a, date=x['date'].split(' at ')[0], thread=html.unescape(x['title']).split(' | ')[0],
                    url=post_of(x), builder=link_of(x), names=x['names'], note=note))
for u in ubg:
    if not u['links']: continue
    my, _, arch = u['title'].partition(' - ')
    if not arch: my, arch = u['mythic'], u['title'].replace(u['mythic'], '').strip()
    out.append(dict(kind='idea', cls=u['cls'], title=u['title'], mythic=u['mythic'], archetype=arch, by='; '.join(u['by'])[:120],
                    builder=u['links'][0][0], variants=[l for l, _ in u['links']][:3], uses=u['uses'].rstrip(','), notes=u['notes'][:2],
                    thread='The Ultimate Build Guide (by Helmp, maintained by Sugo)', url=FORUM + 'threads/the-ultimate-build-guide.320092/'))
json.dump(out, open('/workspace/wynncraft-wiki/scripts/builds/builds-src.json', 'w'), indent=1, ensure_ascii=False)
print(len(out), sum(o['kind'] == 'full' for o in out))
