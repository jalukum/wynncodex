// Downloads real item icons from the Wynncraft item-guide CDN referenced by the v3 item database (icon.value.name)
import fs from 'node:fs';
const db = JSON.parse(fs.readFileSync('/tmp/db.json', 'utf8'));
const names = new Set();
for (const v of db) { const ic = v.icon?.value; if (ic && typeof ic === 'object') names.add(ic.name); }
const list = [...names];
const out = 'public/assets/items/raw'; fs.mkdirSync(out, { recursive: true });
let ok = 0, miss = [], i = 0;
async function worker() {
  while (i < list.length) {
    const n = list[i++]; const f = `${out}/${n}.webp`;
    if (fs.existsSync(f)) { ok++; continue; }
    try {
      const r = await fetch(`https://cdn.wynncraft.com/nextgen/itemguide/3.3/${n}.webp`);
      if (r.ok && /image/.test(r.headers.get('content-type') || '')) { fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); ok++; } else miss.push(n);
    } catch { miss.push(n); }
  }
}
await Promise.all(Array.from({ length: 16 }, worker));
fs.writeFileSync('/tmp/icon-miss.json', JSON.stringify(miss));
console.log('names', list.length, 'ok', ok, 'miss', miss.length, miss.slice(0, 15));
