# Stillclaw vertical reel

A 10-bar, 110 BPM (21.8 s) edit of actual Salt Flats gameplay. The six captures are staged using existing boss states in disposable test browsers, not new gameplay mechanics. Capture uses the existing game's camera, audio, animation and collision systems. No ending spoilers.

## Render locally

From the repository root, with the existing test dependencies, Chromium and ffmpeg installed:

```sh
npm ci --prefix tests
npx --prefix tests playwright install chromium
node tools/clips.mjs stillclaw --no-music --out=.wrangler/stillclaw/clips
node tools/trailer.mjs stillclaw --cut=tools/stillclaw-cut.json
```

For a smaller proof render, add `--draft` to both filming and editing commands. Use a fresh clips directory when switching between draft and full size. The existing film tool writes a contact strip and check report for every scene. The editor writes the MP4, thumbnail and its technical checks.

## Shot map

| Time | Shot | Intent |
|---|---|---|
| 0–2.2 | Hook / Set Down | Immediate impact, scale, warning and dodge |
| 2.2–5.5 | Rise | Hill becomes monster |
| 5.5–9.8 | Sidle | Player uses the arena against the boss |
| 9.8–12.5 | Wear | Past lives awaken |
| 12.5–15.8 | Lightning + Growl | The environment becomes a weapon |
| 15.8–19.6 | Drop In | Aerial slam and expanding shockwave |
| 19.6–21.8 | Continued gameplay | Title and playable link; no black end card |

The brand follows the current game's existing press trailer (Jelly Run). Campaign destination uses the existing short-link convention: https://jellyrun.org/?from=short-stillclaw . Confirm the new world is accessible on the public build before posting, and confirm the music and sound licenses cover promotion. The repo describes the new-world boss music as free to use.

## Instagram copy

Tiny jelly. Giant problem. 🦀

The Stillclaw remembers your deaths — and turns your fallen jellies against you.

Could you survive the Salt Flats?

Play Jelly Run free in your browser. Link in bio.

#JellyRun #IndieGame #Roguelike #BossFight #IndieGameDev

## Review before publishing

Inspect the actual footage at phone size. Check that the jelly stays visible, the trip and hop read clearly, hits feel synced, captions don't cover the action, and the last-to-first cut feels natural. Read the per-scene reports: the capture checks that the named mechanic occurred and reports hits, attempted hops and counters where applicable; they are not a proof that every dodge was flawless. The edit is a staged montage, not one uninterrupted playthrough. No automatic Instagram posting.
