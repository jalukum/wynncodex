# WynnCodex — Privacy Policy

_Last updated: December 4, 2026_

WynnCodex is an **unofficial, fan-made** Wynncraft companion, **not affiliated with Wynncraft Studios**. It has no accounts, no database, no ads and no analytics.

## What stays in your browser
- Your journal (quest progress, notes, loadouts, settings, and the profile you linked) is saved in your browser's local storage on your device. You can back it up to a file or reset it from the app.
- If you **Sign in with Wynncraft**, the access token Wynncraft issues is stored **only in your browser's local storage**. It is kept separate from the journal and is **never included in backups**.
- **Sign out** removes the token from your browser. Clearing your browser's site data removes everything.

## What is accessed when you sign in
With the scopes you approve (`identify`, `main_access`, `character_list_access`, `character_data_access`, `character_build_access`, `online_status`), WynnCodex reads your own data from the Wynncraft API: the Minecraft profiles linked to your account, your characters, their levels, quests and other stats, skill points and ability trees, and (on the Map tab) your current position and those of party, friends and guild members on your world, as Wynncraft's own privacy settings allow. This data is only shown to you in the app.

## The relay
Browsers can't call the Wynncraft API directly, so requests go through a small relay at `wynn-relay.jaluku-pinch.workers.dev` (a Cloudflare Worker). It:
- forwards your request, with your token, to `api.wynncraft.com`, and sends the answer straight back to you;
- exchanges the one-time sign-in code for a token (PKCE, no client secret);
- answers only the WynnCodex site and only a fixed list of Wynncraft API routes;
- **does not store or log tokens or personal data**, and keeps no database. Cloudflare, which runs the relay, may process standard request metadata (such as IP addresses) as part of running its network.

Without signing in, looking up a public profile by name sends that request through a public CORS proxy, and only public data is shown.

## Revoking access
Revoke WynnCodex at any time in your [Wynncraft account dashboard](https://wynncraft.com/account/dashboard). Revoking invalidates every token WynnCodex holds for you. Tokens also expire after 15 days without use.

## Contact
Questions or requests: open an issue at https://github.com/jalukum/wynncodex/issues.
