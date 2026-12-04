# wynn-relay

Cloudflare Worker behind WynnCodex's "Sign in with Wynncraft". Deployed at https://wynn-relay.jaluku-pinch.workers.dev
(a separate Worker; it shares nothing with other Workers on the account).

- `POST /oauth/token` `{ code, code_verifier, redirect_uri }` → forwards to `POST https://api.wynncraft.com/v3/oauth/token`
  with `CLIENT_ID` + PKCE. WynnCodex is a **public** OAuth app, so no client secret is sent (a `CLIENT_SECRET` secret is only
  used if one is ever configured for a private app).
- `GET` allow-listed routes, forwarded with the caller's own `Authorization: Bearer` token:
  `/v3/oauth/me`, `/v3/map/locations/player`, `/v3/player/whoami`, `/v3/player/{name|uuid}` (`?fullResult`),
  `/v3/player/{id}/characters`, `/v3/player/{id}/characters/{uuid}`, `/v3/player/{id}/characters/{uuid}/abilities`.
- CORS only for `ALLOWED_ORIGINS`; the code exchange only for `REDIRECT_URIS` (see `wrangler.toml`).
- Nothing is logged or stored (no KV/D1, observability off, `Cache-Control: no-store`).

```sh
cd worker
npx wrangler deploy
npx wrangler secret put CLIENT_ID   # Wynncraft OAuth Application ID
```
