# Bakes the five class ability trees (GET /v3/ability/tree/{cls} + /v3/ability/map/{cls}, shared 1h cache upstream)
# into public/data/abilities/{cls}.json so the app never calls these routes at runtime.
import json, re, html, urllib.request, os, time
OUT = '/workspace/wynncraft-wiki/public/data/abilities'; os.makedirs(OUT, exist_ok=True)
def get(u):
    r = urllib.request.Request(u, headers={'User-Agent': 'WynnCodex-scraper/1.0 (+https://github.com/jalukum/wynncodex)', 'Accept': 'application/json'})
    return json.load(urllib.request.urlopen(r, timeout=30))
PUA = re.compile('[\ue000-\uf8ff]')
def segs(s):
    """'<span style=color:#..>' markup -> [[text, color|None, bold]] (no HTML reaches the app)."""
    out, stack = [], [(None, False)]
    for tok in re.split(r'(<[^>]+>)', s):
        if not tok: continue
        if tok.startswith('</'):
            if len(stack) > 1: stack.pop()
        elif tok.startswith('<'):
            if tok.startswith('<br') : continue
            col = re.search(r'color:\s*(#[0-9a-fA-F]{3,6})', tok); bold = 'bolder' in tok or 'bold' in tok
            c, b = stack[-1]; stack.append((col.group(1).lower() if col else c, b or bold))
        else:
            t = PUA.sub('', html.unescape(tok))
            if t: c, b = stack[-1]; out.append([t, c, 1 if b else 0]) if not (out and out[-1][1] == c and out[-1][2] == (1 if b else 0)) else out[-1].__setitem__(0, out[-1][0] + t)
    return out
plain = lambda s: ''.join(x[0] for x in segs(s)).strip()
for cls in ['archer', 'warrior', 'mage', 'assassin', 'shaman']:
    tree = get(f'https://api.wynncraft.com/v3/ability/tree/{cls}'); time.sleep(1)
    amap = get(f'https://api.wynncraft.com/v3/ability/map/{cls}'); time.sleep(1)
    arch = []; byname = {}
    for k, a in sorted(tree['archetypes'].items(), key=lambda kv: kv[1]['slot']):
        col = re.search(r'color:(#[0-9a-fA-F]{6})', a['name'])
        arch.append({'id': k, 'n': plain(a['name']), 'c': col.group(1).lower() if col else '#e8e8e8', 'd': plain(a.get('shortDescription') or a['description'])})
        byname[plain(a['name']).lower()] = k
    nodes = {}
    for page, defs in tree['pages'].items():
        for nid, a in defs.items():
            desc = [segs(x) for x in a['description']]
            ar = None
            for line in desc:
                m = re.match(r'(.+?) Archetype$', ''.join(t for t, _, _ in line).strip())
                if m and m.group(1).lower() in byname: ar = byname[m.group(1).lower()]
            col = re.search(r'color:(#[0-9a-fA-F]{6})', a['name'])
            req = a.get('requirements') or {}
            nodes[nid] = {'n': plain(a['name']), 'c': col.group(1).lower() if col else '#e8e8e8', 'x': a['coordinates']['x'], 'y': a['coordinates']['y'], 'p': a['page'],
                          'ap': req.get('ABILITY_POINTS', 0), 'a': ar, 'rq': (req.get('NODE') or [None])[0] if isinstance(req.get('NODE'), list) else req.get('NODE'),
                          'ra': [req['ARCHETYPE']['name'], req['ARCHETYPE']['amount']] if isinstance(req.get('ARCHETYPE'), dict) else None,
                          'lk': a.get('locks') or [], 'd': [l for l in desc]}
    # map coordinates are global (y spans all pages); use them for layout. Connectors keep their direction icon.
    conn = []
    for page, lst in amap.items():
        for n in lst:
            x, y = n['coordinates']['x'], n['coordinates']['y']
            if n['type'] == 'ability' and n['meta'].get('id') in nodes: nodes[n['meta']['id']].update(gx=x, gy=y)
            elif n['type'] == 'connector': conn.append([x, y, n['meta']['icon'].replace('connector_', ''), n['family']])
    json.dump({'cls': cls, 'archetypes': arch, 'nodes': nodes, 'conn': conn, 'rows': max(c[1] for c in conn + [[0, n.get('gy', 0)] for n in nodes.values()])},
              open(f'{OUT}/{cls}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(cls, len(nodes), len(conn), os.path.getsize(f'{OUT}/{cls}.json'))
