# Balancing from player runs

The public Cloudflare site saves compact act summaries in D1 `jelly-fight-scores`.
There is no public read API for these records, and leaderboard submission is independent.
Dev modes and story URLs do not collect new reports.

## Collection and delivery

- The first actual gameplay update records `started`; visiting the menu does not count.
- Completing an act records `next-act`, even before Continue is pressed. Death and victory record `died` and `won`.
- Hiding or leaving the page records `in-progress`, or the final outcome if already completed. Identical snapshots are skipped.
- There are no recurring gameplay uploads and no movement or per-hit logs.
- One row in `run_summaries` represents `(player_id, run_id, act)`. The same run ID follows the campaign across page reloads.
- Revisions reject older snapshots; final outcomes cannot be replaced with unfinished checkpoints, and a run that `died`, `won` or `ended` keeps that outcome. `at` is the first receipt and `updated_at` the latest accepted receipt, both server timestamps.
- Failed requests retry with exponential backoff and jitter (up to about five minutes), including after reload. Up to eight reports share a request and one pair of existing rate-limit records. Reports use `fetch` with `keepalive`, below 48 KB per request.
- The local queue retains up to 32 pending acts for seven days. When browser storage is blocked it works in memory only. Abrupt phone/browser termination can still lose progress since the last checkpoint. The game does not wait for uploads.
- Historical `runs` rows are preserved; nothing writes that table any more (the Worker refuses the old one-act format). Do not combine those rows with new summaries without accounting for their different coverage and potential historical duplicates.

## Reading useful reports

Open Cloudflare → Storage & Databases → D1 → `jelly-fight-scores` → Console.
Use the actual build of interest in place of `vNNN` below. The `(build, act, device, at)` index supports comparisons within a release.

```sql
SELECT act, device, COUNT(*) AS attempts,
       COUNT(DISTINCT player_id) AS players,
       SUM(outcome IN ('next-act', 'won')) AS completed,
       SUM(outcome = 'died') AS deaths,
       SUM(finalized = 0) AS unfinished,
       ROUND(AVG(CASE WHEN finalized = 1 THEN time END), 1) AS finished_seconds
FROM run_summaries
WHERE build = 'vNNN'
GROUP BY act, device;
```

An unfinished record is not a death: the player may be paused, disconnected, or continuing later.
Keep it visible when judging completion; do not describe completion among reported endings as the win rate of all players.

```sql
SELECT r.act, j.key AS source,
       ROUND(SUM(j.value), 1) AS health_lost,
       COUNT(*) AS affected_attempts
FROM run_summaries r, json_each(r.health_lost) j
WHERE r.build = 'vNNN'
GROUP BY r.act, j.key
ORDER BY health_lost DESC;
```

Compare releases separately and split phone/desktop results; show both attempts and unique players.
Treasure ownership correlates with skill and time survived, so it does not by itself measure an item's strength.
Damage values are the existing post-shield damage amounts, which can include overkill on lethal hits.
Browser-supplied data is advisory, not cheat-proof.

## Elite defeats, Treasure choices, and deaths

The nullable `details` JSON column is added automatically without changing old rows.
Older reports have no detail; null means unknown, not zero.
These measurements are per act: `elitesBeaten` counts high-ground Elites, `elites` lists `[kind, seconds]`, `treasuresObtained` counts chosen items (including starting/boss Elements and their upgrades), and `pickups` lists `[treasure_id, seconds, stack_after_pick]` in choice order.
The existing `treasures` column is the full inventory, including items carried from previous acts; it is not the number of pickups in this act.
Times are active gameplay seconds from the beginning of the act, rounded to tenths, excluding pauses and choices.
Join the act rows by player/run ID to follow a campaign; do not sum pickup times as wall-clock timestamps.
The first 128 choices and 32 Elite defeats per act are retained; counters keep counting beyond these bounds.
`killedBy` contains `{unit, source}` only for a fatal hit after shields, death-save, and rebirth; a win or unfinished attempt has null.
The stable unit kind identifies the attacker (e.g. `mug`, `ladybug`, `vacuum`, `hair` for the Clog), while source identifies the existing damage label (e.g. `coffee`, `missile`, `boss`).
Projectiles retain their firing unit after it disappears; bleeding retains its applying unit, or unknown when combined bleeds have different units.

Read one release's recent attempts:

```sql
SELECT player_id, run_id, act, outcome, treasures,
       json_extract(details, '$.elitesBeaten') AS elites_beaten,
       json_extract(details, '$.treasuresObtained') AS treasures_obtained,
       json_extract(details, '$.killedBy.unit') AS died_to_unit,
       json_extract(details, '$.killedBy.source') AS fatal_attack
FROM run_summaries
WHERE build = 'vNNN'
ORDER BY at DESC
LIMIT 100;
```

For a selected player/run, list the complete available choice timeline (replace both IDs):

```sql
SELECT r.act,
       json_extract(p.value, '$[0]') AS treasure,
       json_extract(p.value, '$[1]') AS seconds_into_act,
       json_extract(p.value, '$[2]') AS stack_after_pick
FROM run_summaries r, json_each(r.details, '$.pickups') p
WHERE r.player_id = 'PLAYER_ID' AND r.run_id = 'RUN_ID'
ORDER BY r.act, CAST(p.key AS INTEGER);
```

Use `json_each(r.details, '$.elites')` with the first two fields of the same query for the Elite defeat timeline.
These reads use the existing build or player/run indexes; no extra index or upload per pickup is needed.

## Frame numbers and Settings from real play

`details.perf` and `details.settings` ride with each act summary from builds after this change; older rows have neither (null means unknown).
`src/field-perf.js` counts the frames the pixel-ratio governor judges (played, not paused, not behind a menu; intervals over 250 ms are hitches and not counted), less the first interval after a menu or pause and an act's 30 cold first frames, in a fixed 64-bucket histogram of 2 ms steps, so the numbers are accurate to 2 ms.
No `perf` is sent for an act with fewer than 30 counted frames, and dev runs send nothing.
`perf` holds `ms` (median frame interval), `p95`, `slow` (share of frames over 1.5 times the cap's interval, 0 to 1), `n` (frames counted), `minRatio` (lowest pixel ratio the governor reached), `tier` (the graphics tier drawn), `cap` (frames a second the pacer allows, 0 for none), `dpr`, `w` and `h` (CSS pixels), `loadMs` (navigation start to Play enabled) and `lost` (graphics resets, `gpu-recovery.js`).
`settings` holds the Settings picks as they were at the last save: `graphics` (the pick, which is `perf.tier` unless a rebuild is under way), `fps` (the phone's 30 or 60 pick, 0 on a desktop), `text`, `easy`, `music` and `sound` (true is on), `calm` (Reduce effects) and `calmOs` (the device asked for it).
From the build after this change `perf` also holds (each key is left out when there are fewer than 30 samples, and older rows have none):
`work` and `workP95` (ms from the start of `GAME.frame` to the end of `GAME.render` for a drawn frame, 1 ms buckets: our script time), `raf` (the median ms between browser callbacks before the pacer: 16.7 is a 60 Hz browser, 33.3 a 30 Hz one, as in iOS Low Power Mode) and `held` (the share of callbacks the pacer held back), `longest` (the longest counted interval, ms) and `gaps` (intervals over 250 ms thrown away: hitches, or a page coming back).
`skips` and `skipMs` (from the build after v1356; Chrome only, any other browser sends none): how often the sound fell behind and dropped out since the page opened, which is this act, and for how many ms in all: the device was too busy or too hot to make the sound in time.
From the build after v1114 it also holds where the drops come from:
`over50` and `over100` (frames over 50 and 100 ms; freezes over 250 ms count here, though not in `n`), and `worst`, the 5 longest frames, longest first, as `[ms, act second, script ms, cause]`.
The script ms is ours inside that interval, so a long frame with a low one was the GPU or the browser.
The cause is the latest of these within the last 6 frames, a likely one and not proof (kills and jumps are frequent, so compare against how often they happen): `resize` (the governor changed the sharpness), `vent` (a ride began), `elite` (one woke or fell), `boss` (its intro, arrival or fall), `chest` (it popped, or its pick closed), `fade` (the cat scene's black), `kill`, `jump`, `menu` (just back from one), else `start` (the count's first 3 seconds) or `none`; the list is `CAUSES` in `src/field-perf.js`, and most marks come from the bus event `moment`.
`slowFirst` and `slowLast` are `slow` for the first and last two minutes of the count (the last to within 10 s), only when it ran 4 minutes or more: `slowLast` well above `slowFirst` suggests a phone that got hot, though late waves are also busier.
Builds up to v1114 counted the interval that came back from a menu, so their `longest` and `slow` read a little high: don't compare `longest` across that line.
Read them together: `ms` slow with `work` small means the browser's pacing or the GPU, not our script; `raf` near 33 at a 60 pick means the browser is throttled.
`load` holds `steps` (ms from navigation start at which each loading step began, in the order of `JF_LOAD.steps`: the page's first text, then the rooms, the apartment, the graphics, the last), `hiddenMs` (time the page was hidden while loading), `first` (1 when this BUILD had not loaded in this browser before, 0 when it had, absent when storage is blocked), and `net`, `cache` and `bytes` (game files that came over the network against from cache, and the bytes transferred, from Resource Timing).
A new pick in the Settings sheet is one more field in `run.fieldNumbers` in `src/main.js` and in `settings()` in `worker/index.js`.
The Worker keeps only these fields, numbers clamped and words from fixed lists.
Frame times are what the browser reports, so a 60 Hz screen at a 30 cap shows 33 ms by design: read `ms` against `cap`.
The count starts over when a run starts and when the graphics tier or frame cap is changed, so a row covers one setting.
`perf_reports` has no ceiling beyond the per-address limit: prune it by hand in the D1 console if it ever grows.
Browser-supplied and advisory, like the rest.

Median frame time by build, act and device, phones only:

```sql
SELECT build, act, device, COUNT(*) AS acts,
       ROUND(AVG(json_extract(details, '$.perf.ms')), 1) AS median_ms,
       ROUND(AVG(json_extract(details, '$.perf.slow')), 3) AS slow_share
FROM run_summaries
WHERE json_extract(details, '$.perf.n') >= 300 AND finalized = 1
GROUP BY build, act, device
ORDER BY build DESC, act;
```

Split by `$.perf.tier` and `$.perf.cap` to compare graphics tiers.

What the longest frames on phones followed, and whether our script filled them (`script_ms` near `ms`) or the GPU or browser did:

```sql
SELECT r.act, w.value ->> 3 AS cause, COUNT(*) AS frames,
       ROUND(AVG(w.value ->> 0)) AS ms, ROUND(AVG(w.value ->> 2)) AS script_ms
FROM run_summaries r, json_each(r.details, '$.perf.worst') w
WHERE r.build = 'vNNN' AND r.device = 'phone' AND (w.value ->> 0) > 50
GROUP BY r.act, cause ORDER BY r.act, frames DESC;
```

The phone bench's Send (`index.html?bench`) writes `perf_reports` (`at`, `build`, `device`, `ua` trimmed to 200 characters, `json` under 8 KB), with no player id, one per address every 30 seconds.
Read it in the D1 console: `SELECT at, build, device, json_extract(json, '$.moments[0].ms') FROM perf_reports ORDER BY at DESC`.

## The score and the board

Each act's `details` gains `score`: `bugsOut` (bugs that came out during the night, counted at spawn), `bugsCleared`, `damageTaken` (Health the act's hits would have taken before a Shield, until the Boss falls), `bossSeconds` (null without a boss fight), and the shares `nightShare` and `bossShare` (0 to 1).
`details.season` is the season the act was played in.
`details.easy` is true for a run played in Easy mode, whose score is refused (`details.settings.easy` is only the Settings pick).
`details.world` is the world it was played in when that isn't the apartment (`light`: Again, Little Light; `src/score.js` `WORLD_NAMES`). Its acts are numbered 1 to 4 too, so split by it before comparing acts: `COALESCE(json_extract(details, '$.world'), 'apartment')`.
The Elites and the outcome come from `elitesBeaten` and the row's outcome, so these fields and `src/score.js` are all a score needs; the Worker refuses a posted score that doesn't rebuild to the same number (`unverified`).
It also refuses a run whose acts add up to more play time than passed between its first `at` and its last `updated_at` (`CLOCK_SLACK` in `worker/index.js`), so a run played offline and sent all at once can't be posted.
Changing what a field means needs a new name, since older rows keep their old meaning.

The `board` table in D1 holds one row per season, player and jelly type: the player's best run of that type, with `name`, `body` (the player's description), `look`, `score`, `level`, `kills`, `time`, `won`, `acts` (the act reached), `clean` (acts cleared without damage), `world` (null is the apartment), `build`, `at` (time received) and `ip` (the salted hash).
The board no longer reads the `scores` table and nothing writes it: it remains only as history and for the one-time name migration (`migrateNames` in `worker/index.js`); nothing copies its rows into `board`.

To take one player's entry off the board, preview it, then delete it, in the D1 console (`jelly-fight-scores`), using the current `SEASON` from `src/score.js` in place of `1`:

```sql
SELECT season, id, name, jelly, score, at FROM board
WHERE name = 'PLAYER NAME' COLLATE NOCASE AND jelly = 'JELLY_ID';

DELETE FROM board
WHERE season = 1 AND name = 'PLAYER NAME' COLLATE NOCASE AND jelly = 'JELLY_ID';
```

This removes the board row only: the player's `run_summaries` stay, and their browser still holds its best, so their next submission of that type can put it back.

## Capacity and history

Check D1 Metrics → Row Metrics for actual reads/writes and storage; indexes and rate limiting add writes beyond the summary rows.
Run reports on demand or on a modest schedule rather than scanning the full history for every page view.
No queue service, recurring server job, automatic deletion, or aggregate cache is added until measured usage warrants it.
Before raw history needs pruning, export it and preserve daily aggregates grouped by build, act, device, and outcome; do not silently discard balancing data.

## Balance facts: offers, level-up picks, damage dealt, stats at the Boss door

Per-act fields in `details`, all small and clamped by the Worker (`offers`, `cards`, `dealt`, `bossDoor`, and the healing fields below).
Older reports have none; null means unknown.

- `offers`: `[kind, seconds, [offered ids], picked id]` per pick, in order, up to 48. `kind` is `chest` (a room chest or Elite Treasure), `legendary` (the Boss reward, evolutions included) or `upgrade` (an Attack upgrade).
- `stops`: only on a new player's first run: `[id, seconds the card was up, 1 if Skip tips closed it]` per first-run stop card shown (`move`, `xp`, `treasure`, `jump`, `map`), up to 8. Tells whether the cards are read or skipped.
- `cards`: `[seconds, [stat-rarity shown], stat-rarity picked]` per level-up, up to 48. A reroll shows new cards; only the set the player chose from is kept.
- `dealt`: damage the jelly's sources dealt this act, by `source` (`bubble`, `tentacle`, `fire`, `lightning`, each gadget's label…). It is the Health a hit really took off (after marks, Brittle and the like), never the overkill past a bug's last Health, so shares of it add up. Boss and Elite hits count. Runs logged before build 966 counted the amount as sent, overkill included.
- `healed`: Health the jelly really got back this act, by source: `regen` (cards and regen Treasures), `heal-on-crit`, `heal-on-hit`, `heal-on-kill`, `land-heal`, `crumb`, `leave-on-kill`, `effect` (other Treasure effects), and `max-health` (a higher Health bar that fills in). Rounded to 1 decimal.
- `overheal`: the Health a heal would have given but the bar was full, by the same sources. A Treasure with a big `overheal` and a small `healed` is wasted.
- `prevented`: damage that never landed, by source: `dodge`, `hit-less` (Thimble), `shield` (absorbed), `reflect` (Hand Mirror's reflected hit). Grace after a hit is not counted.
- `shieldRefilled`: Shield the recharge put back, one number.
- `bossDoor`: the jelly's `level` and every base stat (as the Treasures and cards made them, rounded to 2 places) as the Boss fight begins. Absent if the act ended before the Boss.

Pick rate when offered, by build (a Treasure's id appears in `offers` each time it was shown):

```sql
SELECT o.value ->> 1 AS kind, i.value AS item,
       COUNT(*) AS offered,
       SUM(i.value = (o.value ->> 3)) AS taken,
       ROUND(100.0 * SUM(i.value = (o.value ->> 3)) / COUNT(*), 1) AS pick_pct
FROM run_summaries r, json_each(r.details, '$.offers') o, json_each(o.value, '$[2]') i
WHERE r.build = 'vNNN' AND r.finalized = 1
GROUP BY kind, item
ORDER BY pick_pct DESC;
```

Level-up card pick rate (same shape, on `$.cards` with `$[1]` shown and `$[2]` picked), and each source's share of damage:

```sql
SELECT r.act, j.key AS source, ROUND(SUM(j.value), 0) AS dealt
FROM run_summaries r, json_each(r.details, '$.dealt') j
WHERE r.build = 'vNNN' AND r.finalized = 1
GROUP BY r.act, j.key ORDER BY r.act, dealt DESC;
```

Stats at the Boss door, by act and how it ended:

```sql
SELECT act, outcome, COUNT(*) AS n,
       ROUND(AVG(json_extract(details, '$.bossDoor.level')), 1) AS level,
       ROUND(AVG(json_extract(details, '$.bossDoor.fireRate')), 2) AS fire_rate,
       ROUND(AVG(json_extract(details, '$.bossDoor.bubbleDamage')), 2) AS attack_damage,
       ROUND(AVG(json_extract(details, '$.bossDoor.health')), 1) AS health
FROM run_summaries
WHERE build = 'vNNN' AND json_extract(details, '$.bossDoor') IS NOT NULL
GROUP BY act, outcome;
```

## The doorway: visits, first-minute thumbs and the load split

Nothing before Play was recorded until the `visits` table. `src/visit.js` (started from `src/boot.js`, so it runs while `main.js` is still loading) posts one small row per page load to `POST api/visits` when the page opens, at each step, and when the page is hidden or leaving (`keepalive`, because a hidden phone page may never run a timer again). It never waits and never throws. Story pages, the bench, the act 4 preview and dev tabs post nothing.
The row is keyed by a random per-page-load id and only moves forward: `step` (0 opened, 1 loading finished and Play works, 2 Play pressed, 3 first move in an act's first minute) only grows, each `t_*` time (ms since the page began opening) and `build`, `first`, `from_tag`, `app` and `load` keep the first value told, `last_step`/`last_f` hold the loading step the page had reached (furthest wins), `upright_ms` (time held upright under the sideways cover) only grows. `lang` is the browser's primary language tag (`navigator.language`, e.g. `en-US`; letters, digits and hyphens, at most 12 characters; first told is kept; empty on older clients and rows). `ua` is the browser's user agent trimmed to 200 characters, as `perf_reports` does; `app` is for the in-app browser's name and is empty until a check sets it. `build` is the page's own, from the deploy's stamp (`tools/stamp.mjs`), so it is on the first post; before that it was the server's, asked while loading, and rows that ended before the answer have none.
While loading, the page also posts at each step before the step's work begins and once at 1.5 s, so a page that freezes or is killed leaves the last step it reached. `last_step` = `code never started` means the modules couldn't run (`JF_EARLY` in `index.html`): the `errors` row with the same visit id says why. `left before the code started` is someone who closed or left the page while the code was still downloading: not an error.
A row with one post (`updated_at = at`) and no `last_step` died or lost its network within about 1.5 s of opening.
`details.thumbs` rides every act 1 summary, including the `in-progress` row a leaving player sends: `first` (act seconds to the first move input, null if none), `move` (seconds with move input), `turned` (1 if the camera ever turned), `jumps` (presses), all for the first 60 s only (`src/thumbs.js`). Numbers only: no positions, no per-touch log.
`details.perf.load` and the visit's `load` gain `split` (ms in `import` of `main.js` up to the warm-up, `spawn` before the graphics, `prep` for `prepareGraphics`, `upload` for `uploadAll`, `composer` for the composer's passes, `map` waiting on the bug floor map), `programs` (shaders built), `parallel` (1 if `KHR_parallel_shader_compile` is offered), `gpu` (the name the browser gives; Safari says only "Apple GPU"), and `map` (`stored` or `marked`) with `mapMs`, and `soon` (1 when only what the title shows was built before Play, the `?soon=1` experiment; 0 when the whole warm-up was. From Dec 18 the start split, `splitSoon` in `src/experiments.js`, puts each browser that didn't choose on one side by a coin kept in `jellyrun.soon-split`, so `soon` 1 against 0 on rows with a cold shader cache (`split.prep` plus `split.upload` over about 5 s) is the measurement; the Worker dropped `soon` and `soft` until the build after v1114, so rows before that carry neither), and `soft` (1 when the processor draws instead of a graphics card). A part with a missing mark is left out.

Where do visits stop (phones, one build):

```sql
SELECT step, COUNT(*) AS visits, ROUND(AVG(t_ready) / 1000, 1) AS ready_s, ROUND(AVG(upright_ms) / 1000, 1) AS upright_s
FROM visits WHERE build = 'vNNN' AND device = 'phone'
GROUP BY step ORDER BY step;
```

Which loading step visits that never got to Play were in:

```sql
SELECT last_step, COUNT(*) AS visits FROM visits
WHERE build = 'vNNN' AND device = 'phone' AND step = 0 AND at < strftime('%s','now') * 1000 - 600000
GROUP BY last_step ORDER BY visits DESC;
```

Did a new player's thumbs move in the first minute (act 1):

```sql
SELECT COUNT(*) AS acts, SUM(json_extract(details, '$.thumbs.first') IS NOT NULL) AS moved,
       SUM(json_extract(details, '$.thumbs.turned') = 1) AS turned, ROUND(AVG(json_extract(details, '$.thumbs.move')), 1) AS move_s
FROM run_summaries WHERE act = 1 AND device = 'phone' AND build = 'vNNN' AND json_extract(details, '$.thumbs') IS NOT NULL;
```

`visits` has no ceiling beyond the per-address limit (one post every 300 ms): prune old rows by hand in the D1 console if it grows.

## Errors

`src/errors.js` sends the first three different errors of a page load to `POST api/errors` (table `errors`: `at`, `visit` the visit id of `visits`, `build`, `device`, `ua`, `act`, `phase` loading, menu or run, `ms` since the page opened, `place` where it was caught, `message` up to 200 characters, `stack` up to three lines). A repeat is not sent again. `place` `before start` is `index.html`'s own watch: a module that couldn't load or link, before `errors.js` could run. `page died while loading` is a page that vanished without a goodbye before the game was ready, told by the next load in the same tab. Noise is dropped: a bare "Script error." with no stack and the browser's ResizeObserver notices. Story pages, the bench, the act 4 preview and dev tabs send nothing; per address, one post every 250 ms.
Players see no code: the red panel shows only in dev mode (dev tools unlocked, `#debug`, or the pause menu's debug readout). When the game cannot go on (loading failed, or the same frame error 120 frames running) `fatal` shows a calm card with Reload and Show details.
A row with `place = 'page died'` means the tab's previous page never said goodbye (no `pagehide`) while a run was kept: a phone reloading a page it dropped from memory. Best effort; `visit` is the earlier page's visit id.

```sql
SELECT build, device, place, message, COUNT(*) AS n, COUNT(DISTINCT visit) AS visits
FROM errors WHERE at > strftime('%s','now') * 1000 - 7 * 86400000
GROUP BY build, device, place, message ORDER BY n DESC LIMIT 30;
```
