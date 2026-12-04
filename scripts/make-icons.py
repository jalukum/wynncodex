# Generates icon tiles that match the existing 19x19 (x4) tilted-tile pixel icons (quest/dungeon/discovery/raid).
from PIL import Image
base = Image.open('public/assets/dungeon.png').convert('RGBA')
SRC = [(202,101,118),(189,85,103),(177,70,90),(151,53,72)]  # light -> dark
CREAM = (252,250,214)
PAL = {
  'items':    [(232,176,72),(219,158,52),(193,128,34),(143,92,22)],
  'leveling': [(160,110,214),(144,92,200),(122,72,176),(90,48,134)],
  'emerald':  [(70,200,130),(52,181,112),(38,152,92),(24,110,66)],
  'theme':    [(122,138,160),(104,120,144),(84,98,122),(58,68,88)],
  'settings': [(150,156,150),(132,138,132),(108,114,108),(78,84,80)],
}
G = {
 'items': [
  ".......##",
  "......###",
  ".....###.",
  ".#..###..",
  "..#####..",
  "...###...",
  "..####...",
  ".##.##...",
  "##...#...",
  "#........",
 ],
 'leveling': [
  "....#....",
  "...###...",
  "..#####..",
  ".#######.",
  "...###...",
  "...###...",
  "...###...",
  ".........",
  ".#######.",
 ],
 'emerald': [
  "..#####..",
  ".#######.",
  "#########",
  ".#######.",
  "..#####..",
  "...###...",
  "....#....",
 ],
 'theme': [
  "..####...",
  ".###.....",
  "###......",
  "###......",
  "###......",
  ".###.....",
  "..####...",
 ],
 'settings': [
  "....#....",
  ".##.#.##.",
  ".#######.",
  "..##.##..",
  "###...###",
  "..##.##..",
  ".#######.",
  ".##.#.##.",
  "....#....",
 ],
}
for name, pal in PAL.items():
    g = G[name]
    gh, gw = len(g), len(g[0])
    ox = 4 + (9 - gw)//2; oy = 4 + (11 - gh)//2
    out = Image.new('RGBA', (76,76), (0,0,0,0))
    sp = base.load(); op = out.load()
    # recolor: tile shades -> palette, remove old glyph (cream -> mid shade)
    cmap = {SRC[i]: pal[i] for i in range(4)}
    for y in range(76):
        for x in range(76):
            r,g_,b,a = sp[x,y]
            if a == 0: continue
            c = (r,g_,b)
            op[x,y] = (*(cmap.get(c, pal[1]) if c != CREAM else pal[1]), 255)
    for j,row in enumerate(g):
        for i,ch in enumerate(row):
            if ch == '#':
                X, Y = (ox+i)*4, (oy+j)*4
                for dy in range(4):
                    for dx in range(4):
                        if op[X+dx,Y+dy][3]: op[X+dx,Y+dy] = (*CREAM,255)
    out.save(f'public/assets/ico-{name}.png')
names=['quest','ico-items','dungeon','discovery','raid','ico-leveling','ico-emerald','ico-theme','ico-settings']
W = Image.new('RGBA',(len(names)*160,160),(28,38,34,255))
for i,n in enumerate(names):
    im = Image.open(f'public/assets/{n}.png').convert('RGBA').resize((152,152),Image.NEAREST); W.paste(im,(i*160+4,4),im)
W.save('/tmp/iconset.png')

# ---------- item type tiles ----------
def pal4(c):
    r,g,b=c
    return [(min(255,int(r*1.12)),min(255,int(g*1.12)),min(255,int(b*1.12))),c,(int(r*.86),int(g*.86),int(b*.86)),(int(r*.62),int(g*.62),int(b*.62))]
WEAP=(222,122,52); ARM=(112,142,184); ACC=(58,172,168); TOME=(150,100,210); CHARM=(214,96,150); ING=(60,184,96); MAT=(156,112,70); TOOL=(140,146,150)
T = {
 'spear':(WEAP,["....####.","......###",".....#.##","....#....","...#.....","..#......",".#.......","#........"]),
 'bow':(WEAP,[".##......","#..##....","#....#...","#.....#..","#.....#..","#....#...","#..##....",".##......"]),
 'wand':(WEAP,["......#..",".....###.","......#..",".....#...","....#....","...#.....","..#......",".#......."]),
 'dagger':(WEAP,["......##.",".....###.","....###..",".#.###...","..###....",".##.#....","##.......","#........"]),
 'relik':(WEAP,["..####...",".#....#..","#......#.","#..##..#.","#..##..#.","#......#.",".#....#..","..####..."]),
 'helmet':(ARM,["..#####..",".#######.","#########","##.###.##","##.###.##","##.....##","#.......#"]),
 'chestplate':(ARM,["##.###.##","#########","#########",".#######.",".#######.",".#######.",".#######.","..#####.."]),
 'leggings':(ARM,["#########","#########","###...###","###...###","###...###","###...###","###...###","###...###"]),
 'boots':(ARM,["..###....","..###....","..###....","..####...","..#####..","..######.",".#######.",".#######."]),
 'ring':(ACC,["...###...","..#####..",".........","..#####..",".##...##.",".#.....#.",".#.....#.",".##...##.","..#####.."]),
 'bracelet':(ACC,[".#######.","#.......#","#.......#","#.......#","#.......#",".#######."]),
 'necklace':(ACC,["#.......#","#.......#",".#.....#.",".#.....#.","..#...#..","...#.#...","....#....","...###..."]),
 'tome':(TOME,[".#######.","##.....##","#.#####.#","#.......#","#.#####.#","#.......#","#.#####.#",".#######."]),
 'charm':(CHARM,["....#....","...###...","..#####..","#########","..#####..","...###...","....#...."]),
 'ingredient':(ING,["......###",".....####","...######","..#####.#",".#####..#",".####....","#..#....."]),
 'material':(MAT,["..#####..",".#######.","#########","##.###.##","#########",".#######.","..#####.."]),
 'tool':(TOOL,[".#######.","#..###..#","...###...","...###...","...###...","...###...","...###..."]),
}
names2=[]
for name,(col,g) in T.items():
    pal=pal4(col); gh,gw=len(g),len(g[0]); ox=4+(9-gw)//2; oy=4+(11-gh)//2
    out=Image.new('RGBA',(76,76),(0,0,0,0)); sp=base.load(); op=out.load()
    cmap={SRC[i]:pal[i] for i in range(4)}
    for y in range(76):
        for x in range(76):
            r,g_,b,a=sp[x,y]
            if a==0: continue
            c=(r,g_,b); op[x,y]=(*(cmap.get(c,pal[1]) if c!=CREAM else pal[1]),255)
    for j,row in enumerate(g):
        for i,ch in enumerate(row):
            if ch=='#':
                X,Y=(ox+i)*4,(oy+j)*4
                for dy in range(4):
                    for dx in range(4):
                        if op[X+dx,Y+dy][3]: op[X+dx,Y+dy]=(*CREAM,255)
    out.save(f'public/assets/ico-t-{name}.png'); names2.append(f'ico-t-{name}')
W=Image.new('RGBA',(len(names2)*100,100),(28,38,34,255))
for i,n in enumerate(names2):
    im=Image.open(f'public/assets/{n}.png').convert('RGBA').resize((96,96),Image.NEAREST); W.paste(im,(i*100+2,2),im)
W.save('/tmp/typeset.png')
