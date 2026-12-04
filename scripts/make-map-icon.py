# Map tab icon in the same 19x19 (x4) tilted-tile style as scripts/make-icons.py.
from PIL import Image
base = Image.open('public/assets/dungeon.png').convert('RGBA')
SRC = [(202,101,118),(189,85,103),(177,70,90),(151,53,72)]
CREAM = (252,250,214)
PAL = [(70,192,190),(52,170,170),(38,140,144),(24,98,104)]  # teal
G = [
  "..#####..",
  ".###.###.",
  ".##...##.",
  ".###.###.",
  "..#####..",
  "...###...",
  "....#....",
]
gh, gw = len(G), len(G[0]); ox = 4 + (9 - gw)//2; oy = 4 + (11 - gh)//2
out = Image.new('RGBA', (76,76), (0,0,0,0)); sp = base.load(); op = out.load()
cmap = {SRC[i]: PAL[i] for i in range(4)}
for y in range(76):
    for x in range(76):
        r,g,b,a = sp[x,y]
        if a == 0: continue
        c = (r,g,b); op[x,y] = (*(cmap.get(c, PAL[1]) if c != CREAM else PAL[1]), 255)
for j,row in enumerate(G):
    for i,ch in enumerate(row):
        if ch == '#':
            X, Y = (ox+i)*4, (oy+j)*4
            for dy in range(4):
                for dx in range(4):
                    if op[X+dx,Y+dy][3]: op[X+dx,Y+dy] = (*CREAM,255)
out.save('public/assets/ico-map.png')
names = ['quest','ico-items','dungeon','discovery','ico-leveling','ico-map']
W = Image.new('RGBA',(len(names)*110,110),(13,19,17,255))
for i,n in enumerate(names):
    im = Image.open(f'public/assets/{n}.png').convert('RGBA').resize((104,104),Image.NEAREST); W.paste(im,(i*110+3,3),im)
W.save('/tmp/tabset.png')
