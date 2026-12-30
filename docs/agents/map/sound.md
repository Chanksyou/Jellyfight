# Sound and music

## What a landing or a bubble pop sounds like

Covers: (glass, tile, wood, metal, fabric, plastic, plant)

`soundOf(mesh)` in `src/surfaces.js` (`SOUND_KINDS`: by the piece's name, then the material's facts, cached on the material);
the jelly's `groundMesh` in `src/player.js`;
`sfx.land(k, surface)` and `sfx.pop(big, hostile, surface)` call `surfaceTick` (`TICKS`) in `src/sfx.js`;
`run.js` (landing) and `bubbles.js` `ricochet` pass it

Synthesized, short and quiet, under the existing sound, so no pack, role or download changes.
A new kind is one `TICKS` entry and one `SOUND_KINDS` name.
Friendly sounds stay soft and never read as a hit on the jelly.
Stories `sound/each-piece-sounds-like-its-material`, `sound/landing-sound-matches-the-surface`, `sound/pop-sound-matches-the-surface`

## Recorded sounds (sound packs: which roles, when they load, budgets, credits)

`tools/sounds.json`, then `node tools/sounds.mjs <sources folder>`, and `node tools/tighten.mjs <pack>` for a pack with long silences (writes `assets/audio/<pack>.mp3` and `packs.json`);
`src/sfx.js` (`sample`, `wantPacks`);
`assets/audio/credits.json`

Follow [Sound](../sound.md).
Every role keeps its synthesized sound;
`sounds.html` plays every take;
stories in `src/stories/sound.js`

## Re-mastering a recorded take for phone speakers

Covers: (the sub high-passed, the body's harmonics added, a long tail or late peak shortened, loudness kept)

`node tools/remaster.mjs <sources folder> <out folder> --only=<pack>` (each role's `remaster` entry in `tools/sounds.json`: `{}` or `{"tail": 0.3}`), then `node tools/sounds.mjs <out folder> --only=<pack>`;
one file: `node tools/remaster.mjs <in> <out.wav> [--tail=s]` (Fire's flight,
`assets/audio/fireball-flight.mp3`, encoded at 96 kbps)

Follow [Sound](../sound.md).
Desktop loudness (K-weighted loudest 100 ms) stays the original's;
nothing is brightened.
The Dec 22 re-master's sources (takes cut from the shipped packs) are in project files, `attack-sound-audit/sources/<pack>/`, its output in `attack-sound-audit/remastered/<pack>/`.
Story `sound/jelly-attack-takes-carry-on-a-phone`

## Sound experiments behind URL flags

Covers: the jelly's pop synthesized from its bubble's size (`?bubblesynth=1`), one short room reverb under hits and kills (`?room=1`)

The flags `bubblesynth`, `room` in `src/experiments.js`, copied into `soundX` in `src/sfx.js` by `src/main.js` at boot;
the pop `bubblePop` (`BUBBLE_*`;
`sfx.pop`'s 4th argument is the radius, passed by `src/bubbles.js` `pop` and `ricochet`);
the room `ROOMS`, `roomImpulse`, `roomNow`, `inRoom` (wraps `hit`, `heavyHit`, `kill`, `multiKill`;
`tone`, `noise` and `sample` feed it only inside `inRoom`)

Off unless the link asks: without a flag no convolver is made and every pop plays as before.
A bug's pop never changes.
The pop matches the recorded normal-hit pop's loudest 100 ms through a phone speaker;
each room's `trim` puts it 18 dB under the hits (both measured offline).
One mono ConvolverNode for the whole game, its impulse made per act at the run's start (`wantPacks`).
Stories `sound/bubblesynth-flag-*`, `sound/room-flag-*`

## The act music

Covers: (acts 1 to 4 explore over a recorded bed with the game's drums on its beat;
the synthesized songs)

Beds: `TRACKS` in `src/song-track.js` (a stage's `track`), files in `assets/audio` with `credits.json`;
the drums: `kit` in `src/music.js` (layers by intensity, from `run.musicState()`);
the songs: `SONGS` in `src/music.js` (a stage's `music`, played while a bed loads);
hooked up by `updateMusic` in `src/main.js`

A bed file starts on a downbeat and is a whole number of bars.
The new world's first three lands borrow the apartment's beds (`track` from `src/stage1.js` to `src/stage3.js`);
the Morrow Sands have their own, `TRACKS['music-sands']` (`track` in `makeStage` of `src/coast.js`), story `sound/the-sands-explore-over-their-own-bed`;
the Farbell's attacks and the Sands' bugs keep the song's time, so both of its songs stay at 128 BPM.
Each Boss fight (Vacuum, Clog, Great White One) plays its own loop, `TRACKS['boss-…']` named by its stage file's `boss.track` (no drums on it, `kit: null`;
'machinery' plays while it loads;
fetched once the act's bed plays);
the new world's four Bosses the same way, `TRACKS['music-…']` (`boss-tanglecrown.mp3` and `boss-stillclaw.mp3` are sound packs, not music),
`track` in each land's Boss block (`src/jungle.js`,
`src/mire-hush.js`,
`src/stillclaw-rise.js`,
`src/farbell-tide.js`), stories `sound/<kind>-fights-over-its-own-recorded-loop`;
the Boss Warning dip covers the music bus.
The reverb and the echo (`rooms` in `src/music.js`) are plugged in only while something is heard in them, story `sound/the-musics-hall-and-echo-rest`.
Stories `sound/act-drums-land-on-the-bed-beat`, `sound/acts-explore-over-recorded-beds`, `sound/each-boss-fights-over-its-own-recorded-loop` Under the death and win screens `musicState` keeps the act's bed hushed (`hush`, `--end-music-level`) and muffled (`muffle`);
Music Off stays silent.
Story `payoff/end-screens-keep-the-bed-very-quiet-and-muffled`

## Room tone

Covers: (what each act's room sounds like by itself: the fridge hum, the city far below, tile-room air, a humidifier's hiss, a wall clock's tick, a wind chime, a drip, dawn birds)

`src/ambience.js` (`BEDS` looping layers per act, `ONCE` one-shots with a place and a reach, `ambienceLevel`);
`content/look.css` (`--ambience-*`);
the run's `ambienceState()` in `src/run.js`;
hooked up by `updateAmbience` in `src/main.js`

All synthesized, nothing downloads.
It plays through the master (the Sound setting is its volume), steps back under bugs and a Boss, and is silent in the Encore's arena.
Act 4 shares act 1's list;
rain (act 1 only) is one more layer in `BEDS[1]`.
A sound costs a phone work for as long as it is plugged in, heard or not: a layer out of doors is `near` or `asNeeded` (put away and unplugged once out of hearing), a filter that is silent most of the time is `rarely`, and a slow swell is `byHand`, never an oscillator on a gain.
Stories `sound/ambience-*`, `sound/a-lands-bed-is-light-on-a-phone`

## iPhone sound with the silent switch on (Settings > Sound on silent)

`canSoundOnSilent` and `soundOnSilent` in `src/sfx.js` (`navigator.audioSession.type`: `auto` follows the switch, `playback` plays anyway);
the Settings row, its key `jellyrun.silent`, and the once-only note (`tellSilent` at the first Play, `jellyrun.silent-told`;
shown by `noteSilent` from the frame once the opening pick and tips are done) in `src/main.js`

The row shows only on a touch device whose browser has `navigator.audioSession` (iPhone Safari, iOS 17+).
Off is the browser's own default, so nothing changes until a player picks On.
Stories `menu/sound-on-silent`, `phone/sound-on-silent`
