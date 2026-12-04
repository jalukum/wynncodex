# WynnCodex

A Wynncraft wiki / adventure journal. Vite + React + TypeScript + Tailwind, with official data from [wynncraft.wiki.gg](https://wynncraft.wiki.gg) and the [Wynncraft v3 API](https://api.wynncraft.com).

## Public site

Always-on GitHub Pages: **https://jalukum.github.io/wynncodex/**

Source: https://github.com/jalukum/wynncodex

Player sync on the Pages site cannot call `api.wynncraft.com` directly (the API sends no CORS headers). The app first tries [cors.dev](https://cors.dev) (`https://proxy.cors.dev/…`), then [corsproxy.net](https://www.corsproxy.net/), then [cors.lol](https://api.cors.lol/), and caches successful responses in memory for 20 seconds. **Your in-game name is sent through those third-party proxies.** Don't use sync on the public site if you are not comfortable with that. The local server below proxies the API itself and does not use those services.

## Run it locally

```bash
npm install
npm run build
PORT=8795 node server.mjs
```

Then open http://127.0.0.1:8795/ — or `ngrok http 8795` for a phone preview. The local server serves `dist/` and proxies `GET /api/player/:username` (and `/characters/:uuid`) so the browser never hits a CORS wall.

- `npm run dev` — Vite dev server (API calls still go through `server.mjs` on port 8795)
- `npm run scrape` — refresh `public/data/*.json` and `public/assets/*` from the wiki and API
- `GITHUB_PAGES=1 npm run build` — production build with base `/wynncodex/` (what Pages uses)

Previews on the box (`preview_*.png`) are not committed.

## Map
- Tiles: Wynntils main-map render (MIT, [Wynntils/Static-Storage](https://github.com/Wynntils/Static-Storage)), stitched and cut into a self-hosted WebP pyramid in `public/map/tiles` by `scripts/make-map-tiles.py` (about 9 MB, 583 tiles). 1 px = 1 block; world (x, z) maps to image (x + 2560, z + 6144).
- Markers: `api.wynncraft.com/v3/map/locations/markers` plus place names from map.wynncraft.com, baked into `public/data/map.json` by `npm run scrape:map`.
- Live tracking: `/v3/map/locations/player` has no CORS headers, so it goes through your own Cloudflare Worker relay in `worker/`. See `worker/README.md`. The token is kept only in this device's localStorage (`wynncodex.live`) and isn't part of backups.
