# Curated builds

`builds-src.json` is the hand-reviewed source list. Each entry credits its author and links the forum post it came from:

- **Build ideas**: from [The Ultimate Build Guide](https://forums.wynncraft.com/threads/the-ultimate-build-guide.320092/) (guide by Helmp, maintained by Sugo). Each entry lists the core mythic, the archetype, the build authors, content tags and the guide's WynnBuilder links.
- **Full loadouts**: from player-posted forum threads (each one links its own post). Short notes paraphrase the post.

`make-builds.py` checks every item name against `public/data/items.json` (the baked `/v3/item/database`) and writes `public/data/builds.json`. A build with an unknown item is dropped and reported, so the app never shows an invented item. `curate.py` was the one-off script that pulled the entries out of the forum pages. It needs the scraped pages in /tmp/builds and doesn't need to run again.

Re-run after an item database refresh: `python3 scripts/builds/make-builds.py`
