# Tests, dev tools, clips and the trailer

## Stories that pass by luck or by what played before them

`tests/run.mjs` (`--seeds`, `--minutes`);
which stories a branch touched: `tests/changed-stories.mjs` (`--changed`);
the pull request step in `.github/workflows/game-checks.yml`

`node tests/changed-stories.test.mjs`;
`node tests/run.mjs <name> --seeds=10`.
What `fresh()` in `src/stories/kit.js` puts back is what a story can't leave behind

## The check before a push

`tools/ready.mjs` (`near` picks the stories: the edited story files, then those named after a changed source file, up to `BUDGET` seconds);
the lanes and gates it belongs to are in `CLAUDE.md`, "The workflow"

`node tests/ready.test.mjs`;
`node tools/ready.mjs --plan` lists the stories without playing them.
The whole output is in `.wrangler/ready.log`

## How CI splits the stories into its thirteen shards

`tests/run.mjs` (`deal`: by measured seconds, a page's opening included);
each story's CI time in `tests/story-times.json`

`node tests/run.mjs --shard=1/13 --plan` prints each shard's estimate.
Refresh the times from several recent runs' story logs (it takes each median) with `node tools/story-times.mjs <log files>` when shards drift apart;
a story not in the file counts 0.45 s

## Dev tools

`src/dev-panel.js` (the dev panel: Play, Tune, Build, Check;
New world and the new Bosses in Fight boss come from `WORLDS` in `src/stages.js`: a world's new Boss gets its `boss` name there);
`src/balance-editor.js` (the Tuner);
`src/test-kit.js` (the Test kit);
`src/layout.js` and `src/layout-ui.js` (the layout editor)

## Social clips (vertical 9:16 Reels of real play, with the game's sound)

Scenes: `tools/clips/scenes.js` (`clip(name, { act, scene, secs, camera, setup, ready, keys, check, orbit, still, loop })`;
outside the game: not stories, not in Game checks, not served by the site;
only the film tool loads `tools/clips/all.js`, so nothing but filming notices when a renamed `src/stories/kit.js` helper breaks a scene);
film: `node tools/clips.mjs [name] [--draft] [--wide] [--no-music] [--seed=N]` → `.wrangler/clips/<commit>/<scene>_s<seed>.mp4`, `-strip.jpg`, `.check.txt`

Frame by frame (each frame 1/30 s of play, so no stutter) with the sound rendered offline in step (`sfx.preview` on an OfflineAudioContext that pauses every 1/60 s;
the page clock follows the game).
Real systems only, no numbers changed;
the camera stays in the mouse and wheel range (`CONFIG.camera`), the HUD is hidden unless the scene says `hud: true`.
`--wide` films 16:9 (1920x1080, files end `_wide`;
`camera` can be a function of `wide`);
`--no-music` (or a scene's `music: false`) leaves out the music bed and also writes a `.wav` of the sound (the trailer's effects).
About 12 minutes a 12 s clip at 1080x1920;
one Chromium at a time.
A scene that stops happening fails its `.check.txt` when filmed (`tools/clips.mjs`), not Game checks

## The trailer's gameplay scenes

Covers: (16:9, effects only, cut to bars of 128 BPM, 1.875 s)

`tools/clips/scenes.js`: `trailer(name, cfg)` (= `clip` with `loop: false, music: false`),
`BAR`, `behind(pitch, distance)`, `swim(waypoints, dt)`: cold-open, living-room-swim, first-fight, vent-treasure, slot-spin, stacked-wave, `type-<jelly>` (more in `tools/clips/night.js`: Elites, Bosses, the bed and vent shots;
`tools/clips/all.js` loads both files);
film: `node tools/clips.mjs <scene> --wide --no-music [--draft]`

Not a story (Game checks never play the trailer's scenes).
The jelly is steered by a pilot that moves like a player (`swim`, `steer`);
a scene may `tp()` the jelly inside `ready()` (the film opens there, so the cut shows nothing).
The tool steps the page's animations (the reward spin's reels) on the game's clock and keeps the game from resuming the offline sound render.
Cold open: the hop lands 1.875 s in

## The trailer

Covers: (41 s 16:9, 22.5 s 9:16, 5.6 s loop, and `tall`: the whole 41 s cut in 9:16;
one cut list)

Cut list in bars: `tools/trailer-cut.json` (per shot `bar`, `bars`, `scene`, `seed`, `in`, `text`, `clock`, `hud`, `flash`, `flashIn`, `punch`, `speed` for slow motion;
a text card's `x`);
build: `node tools/trailer.mjs [main|vertical|loop|tall] [--draft] [--music=FILE] [--clips=DIR]` → `/mnt/project-files/trailer/cut/*.mp4`, `-thumbnail.jpg`, `.check.txt`, `description-credit.txt`;
font `tools/trailer-font.ttf` (Fredoka SemiBold, OFL);
guard `tests/trailer.test.mjs`

Films come from `tools/clips.mjs --wide --no-music` (portrait for the vertical cut), one per scene.
Shots sit on the bar grid (128 BPM: a bar is 56.25 frames, so cuts are rounded;
the main cut's 22 bars are 1238 frames);
text cards are at most 5 words;
music over the effects (about 12 dB under), -14 LUFS.
Fails on length, loudness, size over 15 MB (vertical) or frame rate.
Never the Encore song

## Shorts (captioned 9:16 clips for YouTube Shorts, Reels and TikTok, cut from the trailer's films)

The list: `tools/shorts.json` (per short `id`, `scene`, `in`, `secs`, `title`, `text` captions `{t, from, to}`, `tags`);
build: `node tools/shorts.mjs [id] [--draft] [--clips=DIR]` → `/mnt/project-files/trailer/shorts/<id>.mp4` and `posts.md`;
guard `tests/shorts.test.mjs`

Films come from `node tools/clips.mjs <scene> --no-music` (portrait), the same ones the trailer's vertical cut uses.
Captions at most 6 words, the first inside 1 s;
game sound only at -14 LUFS, so no music and never the Encore song (Encore scenes are refused).
Posts nothing: `posts.md` holds each short's title, text and `?from=short-<id>` link for the owner to upload

## The press kit

Covers: (jellyrun.org/press: facts, descriptions, features, screenshots, links)

`press/index.html` (plain HTML and CSS, no script);
screenshots are `assets/screens/*.jpg`

Served as a game file, so keep it to facts that are true today (counts: 11 jelly types in `content/jellies.kdl`, 121 Treasures in `content/treasures.kdl`).
Links carry `?from=press` (`src/source.js`).
Never mention or link the Encore song.
No contact email is published: the GitHub repo is the contact
