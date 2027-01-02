# Screens, saves and controls

## UI colours, type, spacing, motion; shared UI pieces; icons; art-glass sprites

`content/look.css` (`--ui-*`, its top block);
`src/ui-kit.css`;
`src/ui-juice.js` (tap ripples, hover/press glass cues, 3D card tilt, Spin-to-card FLIP handoff);
`src/icons.js`;
`assets/ui/*.webp`

Fonts self-hosted in `assets/fonts`;
paired full and HUD sheets in `assets/ui` (illustrated 10×5, attacks 12×10, discoveries 12×12, and the new world's wild 12×10), keyed by family and ID in `src/icons.js`, tested by `ui/illustrated-icons` and `ui/icon-coverage`;
9-slice blown art-glass WebP sprites in `assets/ui` (67 KB total).
`?story=ui/kit` shows every piece;
the stories `ui/text-at-least-12px`, `ui/targets-at-least-44px`, `ui/motion-is-cheap` and `ui/calm-only-fades` guard every screen on a phone;
`node tools/ui-shots.mjs [--only=<screen>]` shoots each screen on phone and desktop

## Screens

`src/main-menu.js` (title screen);
`src/end-screen.js` (act complete, death, score);
`src/share-card.js` (the 1080x1920 Share picture, made only on its tap;
the jelly from `jellyPortrait` with `size`, colours `--share-*`);
`src/dried-out.js` (the jelly behind the death screen, and the new world's still water behind it: `--death-wild-*`, drawn by `UnderwaterBackdrop` in `src/main-menu.js`;
story `wild/a-light-goes-out-over-still-water`);
`src/victory.js` (the ending after the last boss;
`dawn` is the new world's: no other water, the sea of the Farbell's end goes on with `beyond` in `src/farbell-home.js`, and `endRun` lays the quiet `.jf-pulse` words over it: `.dawn` in `src/end-screen.js`, `--victory-dawn-*`, story `the-win-stays-in-the-sea`);
`src/achievements.js` (win-gated challenges);
`src/easy.js` (Easy mode setting);
`src/creator.js` (the character creator panel)

## The home screen and browser tab icon

`assets/icon/icon-{180,192,512}.png`,
`assets/icon/icon-maskable-512.png`;
`manifest.webmanifest`;
the link tags in `index.html`

A render of the title jelly (`buildCharacter` with the default look, drawn on a see-through background) composed over the title's water with bubbles.
The maskable one is the same picture shrunk to 80% so the jelly and bubbles stay inside Android's safe circle;
iPhone uses `icon-180.png`.
Keep the file names when replacing the art, so nothing else changes

## Moving progress between Safari and the home-screen app

Covers: (Settings > Move progress)

`src/move-progress.js` (which `jellyrun.*` keys a code carries: `SKIP`);
the Settings rows in `src/main.js`

iPhone keeps separate storage for each.
A code is `JR1.` + base64 JSON;
taking one (two taps) replaces this browser's keys, keeps the old save in `jf-move-backup` for Undo last code, and reloads.
Story `ui/move-progress-round-trip`

## Cloud save (Settings > Cloud save: the restore code, backing up, Restore)

`src/cloud-save.js` (`backs`: which keys a backup holds;
`mergeSaves`: how two saves join;
`CloudSave`: sync, flush, restore);
the Settings rows and when it backs up in `src/main.js`;
`POST api/cloud` and the `cloud_saves` table in `worker/index.js`

No accounts: a random 16-character code (80 bits) is the key, and the Worker keeps only its SHA-256.
An address can start one new backup a minute (`CLOUD_NEW_MS`);
one refused goes with the page's next backup.
Writes carry the revision last read, so a device that hasn't merged the newest backup gets 409 and merges it first.
Merging never drops progress (lists join, counts keep the higher, the best run wins whole, Pearls keep the most earned less everything bought);
plain choices take one side.
Restore keeps this device's save in `jf-move-backup` for Undo last code.
Safari deletes everything a script stored after 7 days without a visit, so the Worker also sets an HttpOnly cookie `jr_cloud` (400 days, `Path=/api/cloud`) naming the code: `rememberSave` (called from `src/boot.js` before `main.js` loads) asks `{ remembered: true }` when the browser has no code, joins the backup in and the title says so (`.welcome-back`).
The cookie only moves to another code when the old one holds no backup or the player chose the new one (`typed`: Restore, or `jf-cloud-pick` set by a Move progress code or Undo);
otherwise a read with another code is answered with the remembered backup and the client switches back (main.js reloads, never mid-run).
The save is never proof of anything: scores and Achievements stay checked on their own.
Test `tests/cloud-save.test.mjs` (real Worker on SQLite);
stories `ui/cloud-save`, `ui/cloud-save-survives-a-wipe`

## Achievements (the list, what earns each, its print in Colors)

`src/achievements.js` (`ACHIEVEMENTS`: `test(state)` reads the run history `run.challenges`;
`early: true` ones are earned mid-run by `awardEarly`, called from `run.earnEarly` on a Boss down, an Elite kill and a Treasure pick, never in a dev or Easy run;
the rest by `awardAchievements` at a full four-boss win);
the print for each is a `PRINTS` entry in `src/character.js`;
the list screen is `ui.achievements`;
the Worker accepts any id in `ACHIEVEMENTS`, from a player whose run log holds a finished act of a minute or more (`unplayed` until then)

A new Achievement is one entry plus one print (name, its id, a 32-unit path).
Stories `achievements/exact-requirements`, `achievements/early-ones-are-earned-mid-run`, `achievements/section`

## What a new player's first run introduces, and when

`src/first-run.js`

The run asks it at a few points;
stories use `fresh({ firstRun: true })`.
A first run is always the Normal jelly, in the world its player picks (`startRun` in `src/main.js`;
its opening line is `start` in `src/world-words.js`);
later runs open the type pick screen.
Stories `first-run/play-opens-the-two-worlds`, `wild/a-first-run-is-shown-how-to-play`

## A first run's stop cards

Covers: (freeze, dim, one lit thing, one line: swim, XP, Treasure, jump)

`src/first-run.js` (`STOPS` words and when each is due: once per device in `jellyrun.taught`, `STOP_GAP` played seconds apart and after any pick);
`src/teach-card.js` (the card, its dim with holes, the 0.7 s input guard, Skip tips);
`Run.stop` in `src/run.js`;
`--teach-*` in `content/look.css`;
`menuOpen` in `src/main.js`

Stories `first-run/*-stop`, `first-run/skip-tips`, `phone/first-run-stop-fits-and-ignores-a-held-thumb`;
`fresh({ firstRun: true, stops: true })` turns the cards on (off by default so other stories never meet one)

## Help at the door

Covers: a phone held upright for 4 s gets a rotation-lock line on the turn-sideways cover;
an in-app browser (Instagram, Facebook, TikTok…) gets a title-screen notice with Copy link (and Open in Chrome on Android)

`src/in-app.js` (`inAppBrowser`, `chromeLink`: the user agent checks),
`src/main.js`: `upright` + `lockLine` (cover),
`showAppNote` (notice, `.app-note`)

Never blocks play;
the notice stays dismissed for the session.
Stories `phone/rotation-lock-line-comes-after-a-while-upright`, `phone/in-app-browser-notice-does-not-block-play`

## The minimap's marks (chest, Elite, boss, exit, Chore List target, Wanted bug)

`Run.markers` (`src/run.js`) lists them, `Hud.update` and `MARK_SIZE` (`src/hud.js`) draw each in its own shape;
colours `--ui-*`, `--bounty`, `--wanted-color` in `content/look.css`

A bug a Treasure or jelly needs killed gets its own shape (colour is never the only clue);
ordinary bugs get none.
Stories `hud/minimap-marks-what-matters`, `hud/minimap-marks-bugs-a-treasure-needs-killed`

## The minimap's room outlines and the doorways between rooms

The rooms are the act's `rooms` in `assets/apartment.json`'s `plan`;
a doorway joining two of them is `doorways` (`[x0, z0, x1, z1]`, the door's floor across the wall) in the act's stage file (act 2's bathroom door in `src/stage2.js`);
`Hud.update` (`src/hud.js`) fills it and leaves the outline open there, a jamb either side

An act with one room needs none.
Story `act2/minimap-opens-the-bathroom-doorway`

## The score

Covers: (what each act pays: night, Boss damage and beaten, Elites, Bugs cleared, Clean play, Boss pace)

`src/score.js` (`SCORE`, `actParts`, `MAX_SCORE`);
the run's counts in `src/run.js` (`scoreFacts`)

One table, read by the game,
`src/leaderboard.js` and `worker/index.js`;
no score number anywhere else.
Each act's `details.score` in the run log holds its facts.
Stories `score/*` (`src/stories/score.js`)

## The Deep End

Covers: Depth, Pressures (chosen hardness for a jelly type that has won the game), Tridents

Pressures and Trident thresholds in `content/pressures.kdl` (words: `PRESSURE_WORDS` in `src/words.js`, an allow-list);
the save, a choice's Depth and which Pressures show in `src/depth.js`;
the run reads its Pressures once in `Run.start` and carries them (`src/run.js`);
the sheet a player chooses them on is `src/deep-end.js` (opened from the pick screen's Depth chip in `src/pick-screen.js`;
water, Trident colours `--depth-*`, `--trident-*`;
each rank's `short=`/`next=` in the .kdl are its row text)

Design: `docs/heat-pact/design.md`.
Depth 0 must stay today's game and Easy mode never plays deep: stories `depth/*`, `words/bug-health`, `words/elite-health`, `words/boss-health`, `words/fewer-rerolls`, `words/bug-guard`,
`content/pressures-allow-list`, the sheet's `depth/sheet-*`, `phone/depth/sheet-fits`.
Brush-Off's guard (shell, "Blocked") is `guard`/`blocked` in `src/enemies.js`, colours `--guard-*`;
damage over time passes a guard (`feedback.tick` or `feedback.dot`);
a steady sting (`feedback.soft`: auras, orbits, ribbons) strips it like any hit, without the clink.
Where Tridents show outside the sheet: `trident()`/`tridentRise()` in `src/deep-end.js` (tile pip and Spotlight best in `src/pick-screen.js`, Trophies' grid `run.showTridents`/`ui.tridents`, the pause line in `src/pause-summary.js`).
Deep End runs on the one leaderboard: kept in `deep_board`, read with the plain rows through the `open_board` view (best row per player and type, less any in `hidden_scores`), and `checkRun`'s Depth check (Pressure costs `PRESSURES`, tested against the .kdl) in `worker/index.js`;
a row's Depth tag in `lines()` of `src/leaderboard.js`;
stories `board/deep-*`, `depth/roster-tridents`, `depth/trophies-tridents`, `depth/pause-shows-depth`.
Bad Night (Phase 5): a Boss's `bad-night { … }` block in `content/bosses.kdl` (checked by `badNightOf` in `src/content.js`: only raises, never a windup, lock, tell, Warning or tracking time;
its `attack "<name>" key=number …` line is an attack the Boss has on a Bad Night only, which its class does when `skills` holds that name: `NIGHT_ATTACKS` in `src/stories/kit.js` lists them for the audit), the word `bad-night`, applied with `withBadNight` at the boss start in `src/run.js`;
stories `bosses/bad-night-*`, `words/bad-night`

## The leaderboard on the game's own site

Covers: (Champions, All, a tab per jelly type, the Season chip, Submit score)

`src/leaderboard.js` (`Leaderboard`, `mineOf`, `qualifies`),
`src/run.js` (`showBoard`, `showTabs`),
`ui.board` in `src/ui.js`, `--board-*` in `content/look.css`;
the Worker's `board` table and `api/scores` in `worker/index.js`;
the season and the worlds in `src/score.js` (`SEASON`, `WORLD_NAMES`)

Rows are kept per season, player and jelly type, and the Worker checks each posted score against the run's logged acts (`checkRun`).
A name is taken when it looks like another player's: `nameKey` in `worker/index.js` folds lookalike letters and drops invisible ones.
A new jelly type goes in the Worker's `JELLIES` too (`tests/achievement-board.test.mjs` fails until it does).
Both worlds share the board: the better run takes the row, and the row says which world it was made in (`world`, read from the run log's `details.world`;
none is the apartment).
The owner takes a score off the board, or puts it back, in Dev tools > Check > Hide a score (`src/dev-panel.js`, `hideScore` in the Worker;
story `dev/hide-a-score`).
Past seasons (a button on the board, `Run.showPast`) shows each finished season's Champions and top 3 of All, read-only.
Ending a season is bumping `SEASON`, only when the owner asks ([seasons](../seasons.md)).
Stories `board/*` (`src/stories/board.js`) and the `leaderboard-*` screens in `src/stories/ui.js`

## The Treasure book

Covers: (what a player has found across runs) and the death screen's pull

`src/collection.js`, `run.js` (`showBook`, `endRun`),
`src/cosmetics.js` (`nextAward`)

Finds are noted in `run.found`, never in a dev run

## The Credits sheet (Settings > Credits): who made the game and what it stands on

`src/credits.js` (`CREDITS`), the sheet in `src/main.js`;
audio comes from `assets/audio/credits.json`

A new audio source goes in credits.json first;
a file with no confirmed licence stays off the sheet until the owner decides

## Jelly wardrobe, outfits, menu moods and portraits

`src/creator.js`,
`src/wardrobe.js`,
`src/main-menu.js`,
`src/systems.js`

Rebuild the static outfit atlas with `node tools/wardrobe.mjs` after changing options or presets.

## Shop looks and their prices, Pearls a run earns, golden awards and what earns them

`src/cosmetics.js` (`PRICES`, `PEARLS`, `NEEDS`);
the looks themselves in `src/character.js`

A new look is an `OPTIONS` entry plus its model;
hats sit with `seat(r)` so they fit every species

## The pick screen's pictures

Covers: the centre card's live attack, the side cards' element shaders, the card stills

The centre card: `src/attack-preview.js` (its live attack, warm-up and drawing into the card),
`src/pick-stage.js` (lights, reflections, floor, backdrop).
Side cards: `src/pick-aura.js` (the registry),
`src/pick-auras/<kind>.js` (one shader per `aura=` kind;
`kit.js` and `painter.js` shared),
`src/jelly-portrait.js` (the still of the jelly).
An element's own looks: `src/fire-looks.js`,
`src/ice-looks.js`, and the rest in `src/`

Numbers and colours in `content/look.css`: `--pick-*`, `--preview-*`, `--aura-<kind>-*`, `--preview-backdrop-<id>`, `--preview-grade-<id>`, `--type-<id>`, and the `*-showcase-*` values.
`Fx` takes `showcase` only on the centre card (`src/fx.js`): effects may spend more there, never in play, where a look keeps today's budget (no added draws, lights or shader programs).
Look with `node tools/pick-shots.mjs` (`--only=<type>`, `--side`, `--low`, `--calm`, `--wide`).
Stories `types/pick-*` and the per-type `types/*-pick-card-attacks`

## The last 5 versions, one sentence each

Covers: (title screen: hover or tap the version number)

`src/versions.js`, written by the build bot (`tools/number-build.mjs`,
`tools/version-note.mjs`) from each note's `Short:` line (`changes/README.md`);
the list is `.ver-log` in `src/main.js`

Don't edit it in a pull request.
Stories `menu/version-list`, `phone/version-list`;
`tests/version-note.test.mjs`

## Kept run (Continue act N) and reloads

`src/stages.js` (`keepRun`, `keptRun`, `forgetRun`, `keepAct`);
`src/run.js` `progress()` / `resumeAct` (what a reload gets back, once: owed cards, an open Treasure pick as `treasure`, the run's first Attack upgrade pick as `upgrade`, chests);
a beaten Boss stays beaten: `bossFell` settles the win and keeps the run as the Boss goes down (`mid.won`;
the last act's banks the win, best score and Pearls instead: `bankRun`),
`keepPick` keeps each pick after it as it is dealt, `backToWin` goes on from there, and `actComplete` keeps the next act as its screen opens (`movedOn`: this act is never kept over it);
act 1 is kept by `keepProgress` as `keepRun(1, {act1: true, …})` once the run log has started (not dev runs, not the guided first run), and `carry.act1` is dropped on the next start;
`src/main.js` `startRun` asks before a new run replaces it (`.menu-fresh`) and `inPlay` drops it only once the new run is in play;
`.save-warn` on the title when storage can't be written.
Stories: `come-back.js` (`menu/new-run-asks-before-replacing-a-kept-run`, `menu/act-1-reload-…`, `act2/reload-…`, `menu/a-beaten-boss-stays-beaten`, `menu/a-metamorphosis-cut-short-is-taken-once`, `act4/the-win-counts-as-the-encore-starts-to-fall`),
`world-pick.js` (`wild/a-beaten-act-never-replaces-the-next`)

## Input

`src/input.js` (keyboard and mouse;
`drag` is Drag to look, the camera turning while a mouse button is held);
`src/touch.js` (phone and tablet controls, and Android's full screen: `canGoFull`, `goFull`;
browsers drop it at every page load, so on to the next act the loading screen asks for a tap in `src/boot.js` and `diveIn` in `src/main.js` holds an untapped act behind Tap to dive in, story `phone/next-act-starts-full-screen`);
`lockPointer` in `src/main.js` asks for the mouse lock on desktop and, refused or unanswered after 1 s, shows the menu's `.lock-msg` (Try again / Drag to look;
stories `main-menu/resume-refused-…`, `main-menu/mouse-lock-that-never-answers-…`, `main-menu/drag-to-look-survives-a-pick`);
picks keep the lock (each new lock shows the browser's "has control of your cursor" banner) and point with `src/menu-cursor.js`, a drawn cursor moved by the held mouse whose pointer events and clicks go to what it points at (`.ui-aim` is its `:hover`;
stories `main-menu/picks-keep-the-mouse-held-*`);
`falseJump` in `src/input.js` ignores a lone huge mouse move the browser made up, which would turn the camera right round (story `camera/a-false-mouse-jump-turns-nothing`)

## The death beat (what happens between the last hit and the panel)

`Run.die` in `src/run.js` starts `driedOut.begin()` (`src/dried-out.js`) at the hit.
In the apartment `sfx.deathDry` plays and the panel opens at 700 ms.
In the new world `src/last-pulse.js` releases the light, remembers earlier jellies and handles skip and retry.
On a phone held sideways the jelly lies in the strip right of the panel (`--death-jelly-x-short`, `--death-camera-distance-short` in `content/look.css`)

Stories `payoff/death-beat-starts-at-the-hit`, `phone/dried-out-jelly-lies-in-the-strip-the-panel-leaves-free`
