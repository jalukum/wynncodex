// WynnCodex server: serves dist/ and proxies the Wynncraft v3 player API (no CORS issues)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const PORT = +process.env.PORT || 8795;
const DIST = path.join(path.dirname(new URL(import.meta.url).pathname), 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const cache = new Map();
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const m = url.pathname.match(/^\/api\/player\/([A-Za-z0-9_-]{1,36})(?:\/characters(?:\/([0-9a-fA-F-]{8,36})(\/abilities)?)?)?$/);
  if (m) {
    try {
      const user = m[1], id = m[2];
      const upstream = id
        ? `https://api.wynncraft.com/v3/player/${encodeURIComponent(user)}/characters/${encodeURIComponent(id)}${m[3] ? '/abilities' : ''}`
        : url.pathname.endsWith('/characters')
          ? `https://api.wynncraft.com/v3/player/${encodeURIComponent(user)}/characters`
          : `https://api.wynncraft.com/v3/player/${encodeURIComponent(user)}?fullResult`;
      const cacheKey = upstream + (url.search.includes('fresh') ? ':fresh' : '');
      const hit = !url.search.includes('fresh') && cache.get(cacheKey);
      if (hit && Date.now() - hit.t < 20_000) { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Cache': 'hit' }); return res.end(hit.body); }
      const r = await fetch(upstream, { headers: { 'User-Agent': 'WynnCodex/1.0' } });
      const body = await r.text();
      if (r.ok) cache.set(upstream, { t: Date.now(), body });
      res.writeHead(r.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(body);
    } catch (e) { res.writeHead(502, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'Upstream failed' })); }
  }
  let p = path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[\/\\])+/, '');
  let file = path.join(DIST, p);
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  const ext = path.extname(file); const type = TYPES[ext] || 'application/octet-stream';
  const headers = { 'Content-Type': type, 'Cache-Control': file.includes('/assets/') && /\.(js|css|woff2?)$/.test(ext) ? 'public, max-age=31536000, immutable' : 'no-cache' };
    if (ext === '.html') { headers['Content-Security-Policy'] = "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' https://wynn-relay.jaluku-pinch.workers.dev https://proxy.cors.dev https://www.corsproxy.net https://api.cors.lol; form-action 'self'; base-uri 'self'; object-src 'none'; frame-src 'none'"; headers['Referrer-Policy'] = 'same-origin'; }
  if (/json|javascript|css|html|svg/.test(type) && /gzip/.test(req.headers['accept-encoding'] || '')) {
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip' }); fs.createReadStream(file).pipe(zlib.createGzip()).pipe(res);
  } else { res.writeHead(200, headers); fs.createReadStream(file).pipe(res); }
}).listen(PORT, '0.0.0.0', () => console.log(`WynnCodex on http://127.0.0.1:${PORT}`));
