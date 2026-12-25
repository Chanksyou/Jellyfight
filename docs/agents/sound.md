# Sound: how recorded sounds get into the game

Every sound in `src/sfx.js` is synthesized first. A recording is a **role** (`kettle-steam`, `lightning-hit`) with a few **takes**, in a **pack**: one MP3 for a group of roles that load together.
The synthesized sound always stays behind it, so a pack that is missing, slow or muted changes nothing but the sound.

## The pieces

| Piece | Where | What it does |
|---|---|---|
| Manifest | `tools/sounds.json` | Each pack: `for` tags, and each role's `cue`, `vol`, `mode`, `cap` and source takes |
| Builder | `node tools/sounds.mjs <sources folder> [--only=<pack>]` | Trims, fades, mono 48 kHz, joins takes with 300 ms of silence, encodes 96 kbps MP3 into `assets/audio/<pack>.mp3`, writes `assets/audio/packs.json` (each take's `start`, `length` and measured `peak`) |
| Re-master | `node tools/remaster.mjs <sources folder> <out folder> --only=<pack>` | Readies takes for phone speakers before the builder: roles with a `remaster` entry (`{}`, or `{"tail": 0.3}` to end it short) get the sub high-passed, the body's harmonics (400 Hz-2 kHz) in its place, a late peak brought forward, and their desktop loudness kept; other roles are copied as they are |
| Player | `src/sfx.js` (`sample`, `wantPacks`, `loadPack`, `cueLog`) | Loads packs, picks takes at random (never the last 2), falls back to synthesis |
| Audition page | `sounds.html` | Every pack, role and take at game volume, next to today's synthesized sound, with each take's share of energy above 400 Hz |
| Credits | `assets/audio/credits.json` | Every audio file's `from` and `licence`; `node tests/check.mjs` fails on a file without one |
| Stories | `src/stories/sound.js` | Fallback on a 404, nothing fetched before sound is on, every role has a synthesized sound, peak timing and voices, the cue log |

## Rules

1. **A role keeps its synthesized sound.** In `sfx.js` a recorded role is always played as `if (sample('<role>', …)) return;` followed by the synthesized sound. `mode: "replace"` makes `sample` return true once the pack is in (the recording plays instead); `"layer"` returns false (it plays on top). `node tests/check.mjs` fails on a role without that line, on a `sample()` role no pack has, and on a role whose `cue` isn't an `sfx` method; the story `sound/every-role-has-a-synthesized-sound` plays each `cue` with no packs and fails if it is silent.
2. **When packs load.** A pack's `for` tags say when: `unlock` (as soon as sound is on: the `core` pack), `act N`, `jelly <type>`, `elite <kind>`, `boss <kind>`. An Elite's or boss's pack is tagged with its act, and a pack that another act also plays takes that act's tag too. An Elite of a hidden test world's own (the jungle's, the Sourmere's, the Paleshore's) is tagged `elite <kind>` instead (`elite-veilcrane`, `elite-barrowback`, `elite-gloamwing`, `elite-wickmother`, `elite-saltwright`, `elite-shellwarden`, `elite-wrackhound`): those stages borrow an act's id, so that tag keeps its pack out of a normal act. The Bosses of those worlds are tagged `boss <kind>` the same way (`boss-tanglecrown`, `boss-stillclaw`), asked for by the run that fights them. The jelly and a hostile never share a pack or a recording: the Lightning Jelly's sounds are `jelly-lightning` (`jelly lightning`), the Encore's heavy thunder is `lightning` (`act 4`), and the jelly's own heavy chain strike (`lightningBig(true)`) plays its chain zap, lower, never the thunder. The run asks at its start (`wantPacks` in `run.js`), and the jelly type pick screen asks for the selected type's pack once the Spotlight has rested on it for 250 ms (`PACK_REST` in `pick-screen.js`), so a run's first shots play recorded; packs no longer wanted are let go. Nothing downloads before the first tap turns sound on, nor while muted. A pack decodes only while the audio context is running (decoding on a suspended one can stall; PR #281). Never ask for a pack mid-fight.
3. **Budgets** (guarded in `tests/check.mjs`): at most 900 KB of packs per act (its `unlock` and `act N` packs plus the biggest jelly type's), 2,880,000 decoded mono frames per act (60 s at 48 kHz), 4 MB in all (raised from 3.5 with the test worlds' own Elites and Boss; a run only loads its own packs). At 96 kbps mono a second costs about 12 KB.
   The packs together are at the 4 MB: a new one needs room made first. The takes of a pack can stand 55 ms apart (`"gap": 0.055`) and not 300, which loses no sound; the jelly types' packs (`jelly-*`) still have 300, and are where the room is left.
4. **Timing by peak.** `tools/sounds.mjs` measures each take's peak; Soundza's `sync_ms` is not reliable and variations move the peak by 80 ms or more. To land a hit on a moment, call `sample(role, { peakAt: audioTime })`: it starts early by the take's peak. After decoding, `sfx.js` re-finds each take's start within 50 ms (Safari may ignore MP3's gapless header), so keep at least 55 ms between takes.
5. **Voices.** 8 recorded voices at once; ordinary sounds get 6, and `urgent: true` (a hostile build-up, a hit on the jelly) may use the last 2. Small bugs keep their `gap()` minimums.
   A sound that comes in swarms (the jelly's blow, pop, hit and kill) passes `soft: true, max: 2` (`EVERYDAY` in `sfx.js`): at most 2 takes of it at once, and it never takes the last 2 ordinary voices, so rarer sounds (a lightning chain) aren't starved.
   A capped `replace` sound that isn't urgent is never skipped: it takes over its own role's oldest voice (else the oldest soft voice, or for an ordinary sound the oldest ordinary one), which fades out over 10 ms as the new one starts, so the newest hit is always heard. Urgent voices are never taken over, and an urgent sound keeps today's rule (the last 2 voices, then silence or, for world and threats, synthesis).
   A take holds its voice only while it is heard: at decode its length is cut to where it falls below -60 dB of its peak.
   The jelly's own hits don't stack the generic thud (`sfx.hit`/`heavyHit`, `feedback.js`) under an Element's own hit sound, and damage ticks (poison, acid, venom, Frostbite, Burn) play no thud. A lightning chain's arcs sound one after another (`ARC_STEP` in `bubbles.js`, passed to `chainZap` as a delay), and its hit, arcs and thunder hold at most 4 recorded voices.
   Ordinary recordings reach `sfxBus` once, through `backing`, the -2 dB bass shelf and a gain of 2 (the level they were voiced at, when `backing` was wired both straight and through the shelf). A role's dice (which take, how much it varies) come from `sfx.js`'s own `rng`, never `Math.random`: a pack arrives at an unpredictable moment, and a story's seeded rolls must not depend on it.
   **Variation.** A role picks its next take at random, never one of the last 2 it played (with 2 takes, never the last). The jelly's attack recordings (`core` and `jelly-*` packs, Fire's flight among them) vary on every play: pitch within ±60 cents and level 0 to -3 dB, divided by that range's mean in energy so their average loudness stays; other packs keep their ±4% speed (world, threats, rewards and palettes none). The first hit is loud and the rest quieter: a repeat of the same role within 150 ms plays 2.5 dB quieter each time, down to -9 dB, until 150 ms pass without it; a chain's later arcs (`again: false`) take its strike's level instead of counting as repeats. `steady: true` turns all of it off.
   **Where it comes from.** Wrap a hit, kill or Element hit in `heardAt(pos, play)`: its take is panned by the source's side of the screen (at most ±0.5, made up by √2 so a panned take is as loud as a centred one), and one past 1.5 m from the camera plays up to 3 dB softer through a one-pole lowpass (12 kHz down to 3 kHz) by 3 m. The camera is set once by `listenFrom` (`main.js`). Near sounds add only the panner, far ones one filter more.
   A cue that several sources share (`pop`) takes a flag so the bug's own use keeps its synthesized sound (`pop(false, true)`; the Alligator's push off is `wind(true)`).
   A kill: each jelly type's pack has a `<type>-kill` role, played where its kills already sound: `kill()` (Normal, Summoner, Plunder, Tentacle: only one jelly pack is ever in), `fireDeath(true)`, `iceShatter(big, true)`, `acidMelt`, `deathZap`, `windBlowAway`, `glitterBurst`, `prismDeath`. The flags keep a Flashpoint burst or an Ice Shards crack off the kill's takes. The fireball's flight is the `fire-flight` role: `fireLaunch` hands back a stop for the take `sample` started (`flightStop`: a point-blank hit keeps 0.1 s of ignition, pause and reset cut it).
6. **The mix language.** Hostile is dry, hard and bright; the jelly is wet, round and cool; they never share a source recording. Every recording needs energy above 400 Hz (phone speakers): hostile above 85% on `sounds.html`.
   A Boss's heavy blow may have less when its sub is meant (the Stillclaw's slam, roar and landing): weight goes under what a phone plays, never in its place, so its part above 400 Hz must alone be as loud as a dry blow's. `src/stories/stillclaw-sounds.js` holds each of them to a number for that. A jelly attack take needs at least 45% (story `sound/jelly-attack-takes-carry-on-a-phone`); a take below it goes through `tools/remaster.mjs` rather than up in `vol`. A role's loudness is its `vol` in the manifest (times `quieter(k, …)` for a whole family, like `LIGHTNING`). Recordings follow `pitch()` (the Cream Whipper's deep sound), and any fade on a playing sound goes through `holdAt` (Firefox has no `cancelAndHoldAtTime`).
7. **Variable-length sounds stay synthesized** (charge-ups that last as long as the attack's wind-up), unless one take can be fitted: `sample(role, { steady: true, secs })` bends its speed 0.85 to 1.2 times to fill `secs` and fades out whatever still runs over (the Veilcrane's coil, spin and float).
   The Underbell's sounds (`under…`) are all synthesized; of the Stillclaw's (`still…`) eight roles are recorded (`boss-stillclaw`: roar, slam, crack, scuttle, creak, drag, hurt, hush), all `layer`, and the sub under them (`boom`, `depth`: a low note driven until a phone plays its overtones) is always made in `sfx.js`. A long one takes its seconds as its argument and is silent by then; `src/stories/underbell-sounds.js` and `src/stories/stillclaw-sounds.js` list each with its arguments and longest time, and measure it offline (loudness, share above 400 Hz, no hit quieter than its tell). A new `still…` method goes in that list, or its story fails.
   A `layer` sound whose take should carry it wraps its synthesized part in `under(before, …)` (`before` is `taken`, noted just before `sample`): 0.35 as loud under a take, in full when none started.
8. **The cue log.** `cueLog(() => frame)` starts a log of every `sfx` call and every recorded take (`{ cue, frame, recorded }`), `cueLog(null)` stops it. A story asserts a cue's frame against the hit's frame with it.

## Auditioning (agents can't hear)

Every new sound goes in front of the owner before it enters the game: an audition board with today's sound and up to 3 candidates, the recommended one picked.
Soundza's `search_sounds` gives an `audition_url` (`soundza.com/listen?ids=a,b,c`) for candidates; after the pick, build the pack and point the owner at `sounds.html` to hear it in place.
Check each take's energy above 400 Hz on `sounds.html` and say which candidates fail it.

## Licences

The repository is public, so only edited takes joined into packs are committed, never the original downloads: keep sources in the project's files (`sound-plan/sources/<pack>/`; the jelly packs' in `attack-sound-audit/sources/jelly-<type>/`, their Dec 23 takes in `attack-sound-audit/sources/new-takes/<role>/`, named `../new-takes/…` in the manifest) and pass that folder to `tools/sounds.mjs`.
Soundza sounds may ship inside the game and be edited, but not be shared on their own; AI-made takes say so (`ai_content`).
For each Soundza take, `credits.json` records its Soundza id, the date it was downloaded and the edits (`from` may be a list of `{ role, soundza, date, edits }`).
A sound with no clear licence is listed as such in `credits.json`, and the owner decides.

## Rewards, survival and progression

The rewards pack holds the shared UI, shield and damage recordings. The menu uses palette-1. Each act replaces the previous palette with its own XP, healing, combo and progression recordings. Only one palette may own these roles. The eleven XP takes are ordered notes, with the last five repeating on long chains. Reels share one cancellable ticking voice.

All takes use normal speed. The compact packs have 55 ms separators, beyond the 50 ms onset search. For the new masters, trimQuiet retains 2 ms before the first sample above 1.5% of peak, with a 10 ms fade after the last one. Source paths are relative to the combined Phases 3–5 V2 folder alongside the previous source folders.

## Threats, movement and room detail

The world pack includes movement, menu and small enemy recordings. Each threats pack holds one act’s three elite signatures, five boss cues and a short room detail. These take the same act tags as the existing elite packs. Load the Organic 6–8 V2 source folder alongside the previous sources. World and threats use 64 kbps mono. They play at normal speed.

For the native24 flag, only use masters band-limited at 12 kHz. The 24 kHz decoder keeps the buffer at source rate, with playbackRate 1. The audio memory guard counts decoded frames, preserving the 11.52 MB Float32 ceiling. The download ceilings are unchanged. Test a full act with lightning before release.

Warnings duck combat and XP more than music. Movement and room details yield to other sounds at the voice cap. An offscreen missile lock pans only the first cue. The rest of the countdown follows the attack.

## Experiments behind URL flags

`?bubblesynth=1` plays the jelly's pop synthesized from its bubble's radius instead of its recorded take (a bug's pop is untouched); `?room=1` sends the jelly's hits and kills, recorded or synthesized, to one shared short room reverb, 18 dB under them.
Both are `soundX` in `src/sfx.js`, off by default; a story switches one on for its own copy of `sfx.js`. See the row in [Where each kind of change lives](where-things-live.md).
