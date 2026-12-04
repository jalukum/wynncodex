# Builds public/map/tiles/{0..4}/{x}/{y}.webp from the Wynntils main-map render (MIT, Wynntils/Static-Storage).
# 1 px = 1 block at level 4. Image origin = world (x=-2560, z=-6144): px = x + 2560, py = z + 6144.
import json, os, math, shutil, subprocess, tempfile, hashlib
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
MANIFEST = 'https://raw.githubusercontent.com/Wynntils/Static-Storage/main/Reference/maps.json'
OUT = 'public/map/tiles'
tmp = tempfile.mkdtemp()
def curl(u, p): subprocess.run(['curl', '-sS', '-m', '120', '-o', p, u], check=True)
curl(MANIFEST, f'{tmp}/maps.json')
parts = [m for m in json.load(open(f'{tmp}/maps.json')) if m['name'].startswith('Main ')]
X0 = min(m['x1'] for m in parts); Z0 = min(m['z1'] for m in parts)
W = max(m['x2'] for m in parts) - X0 + 1; H = max(m['z2'] for m in parts) - Z0 + 1
full = Image.new('RGBA', (W, H), (0, 0, 0, 0))
for m in parts:
    p = f'{tmp}/{os.path.basename(m["path"])}'; curl(m['url'], p)
    assert hashlib.md5(open(p, 'rb').read()).hexdigest() == m['md5'], m['name']
    full.paste(Image.open(p).convert('RGBA'), (m['x1'] - X0, m['z1'] - Z0))
print('origin', X0, Z0, 'size', W, H)
shutil.rmtree(OUT, ignore_errors=True)
T = 256
for lvl in range(5):
    s = 2 ** (lvl - 4); w, h = math.ceil(W * s), math.ceil(H * s)
    im = full if s == 1 else full.resize((w, h), Image.LANCZOS)
    for tx in range(math.ceil(w / T)):
        os.makedirs(f'{OUT}/{lvl}/{tx}', exist_ok=True)
        for ty in range(math.ceil(h / T)):
            im.crop((tx*T, ty*T, tx*T+T, ty*T+T)).save(f'{OUT}/{lvl}/{tx}/{ty}.webp', 'WEBP', quality=80, method=6)
print('done')
