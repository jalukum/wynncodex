# WynnCodex live-map relay

`api.wynncraft.com` doesn't send CORS headers for `/v3/map/locations/player`, so a page on
GitHub Pages can't call it from the browser. This tiny Cloudflare Worker fixes that, for your
own use only:

- forwards **only** `GET /v3/map/locations/player` (every other path is a 404)
- passes your `Authorization: Bearer …` header straight to Wynncraft and stores nothing
- answers only pages from `https://jalukum.github.io` (`ALLOWED_ORIGINS` in `wrangler.toml`)
- free tier is plenty (one request every 15 s while the map is open)

The token is never put in the Worker. The app keeps it in your phone's `localStorage` and sends
it with each request.

## 1. Get a Wynncraft API token
1. Sign in at https://wynncraft.com and open the **Account Dashboard**.
2. Go to the **API Tokens** (Developer) section and create a token. Give it access to your
   map location if it asks for scopes.
3. Copy the token. Treat it like a password.

## 2. Deploy the Worker (your Cloudflare account)
Easiest, in the browser:
1. https://dash.cloudflare.com → **Workers & Pages** → **Create** → **Create Worker**.
2. Name it `wynn-relay`, click **Deploy**, then **Edit code**.
3. Replace the code with `src/index.js` from this folder and click **Deploy**.
4. **Settings → Variables**: add `ALLOWED_ORIGINS` = `https://jalukum.github.io`.
5. Copy the URL, e.g. `https://wynn-relay.<your-subdomain>.workers.dev`.

Or with the CLI, logged into **your** account:
```sh
cd worker
npx wrangler login
npx wrangler deploy
```

Check it: opening `https://wynn-relay.<sub>.workers.dev/v3/map/locations/player` in a browser
should say `Forbidden origin`. That means it's working and only answers the app.

## 3. Connect the app
WynnCodex → **⋮ → Live tracking** (or the dot at the top left of the Map tab):
- **Relay URL**: your `https://wynn-relay.<sub>.workers.dev`
- **API token**: the token from step 1
- **Save & test**. "Not online" means the token works and you just aren't in-game.

The app's CSP allows `https://*.workers.dev`. If you put the Worker on a custom domain, add that
domain to `connect-src` in `index.html`.
