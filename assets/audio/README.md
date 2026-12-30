# Sound packs

Recorded takes by role, joined into one MP3 per pack (`<pack>.mp3`) and listed in `packs.json`, both built by
`node tools/sounds.mjs <sources folder>` from `tools/sounds.json`; `src/sfx.js` (`sample`) plays them, falling back
to synthesized sounds until a pack loads, and `sounds.html` plays every take. Every audio file here has its source and
licence in `credits.json` (`node tests/check.mjs` fails otherwise). Rules: `docs/agents/sound.md`. The original
sources stay out of git (this repository is public): they are in the project's files, `sound-plan/sources/`.

## lightning.mp3

The owner's supplied clips from Hove Audio's **Lightning Magic** sound
effects pack (free version, https://hoveaudio.itch.io/lightning-magic-sound-effects-pack-free-version),
sold as royalty-free (not CC0). Confirm the pack's licence covers shipping them in the game.
Each clip was trimmed to start on its strike, faded out and peak-normalized to -1 dBFS.

| Takes | From (MAGElem_…_HoveAud_LightningMagic) | Role |
|---|---|---|
| big-1..3 | LightningStrikeFull_28, LightningStrikeWoutRum_21, _28 | the Encore's heavy strike (`lightning-big`, act 4) |

The Lightning Jelly's launch, chain and kill are Soundza takes in `jelly-lightning.mp3` (Dec 23), so the jelly and the Encore share no recording.
Supplied but unused: the other Lightning Magic clips.

# The Encore's song

`encore-around-the-world.mp3` is the owner's supplied
`DAFT_PUNK_-_AROUND_THE_WORLD_WESTEND_EDIT_FREE_DOWNLOAD_KLICKAUD.mp3`: Westend's edit of Daft Punk's
"Around the World", released by Westend as a free download on SoundCloud. The recording is Daft
Punk's; the free download is not a licence for it. The owner chose to include it for their own
play, knowing this repository is public. `src/song-track.js` (`TRACKS.encore`) holds its measured beat
grid (128 BPM, first beat 0.052 s, 159 bars, breakdown bars 75 to 79; it starts and loops back 64 beats in); the act 4 preview falls back
to the synthesized `SONGS.encore` (`src/music.js`) if it can't load.

## core.mp3

The jelly's everyday sounds, from the Soundza library (https://soundza.com), loaded as soon as sound is on.
The bubble's blow, pop (small and big) and hit, a crit, a bug dying (small and large), jump, land, hurt, and the jelly's Shield coming up, taking a hit and breaking.
Chan picked each from an audition board; the Vacuum's Shield keeps its synthesized sound.
Three takes (one each for the bubble's hit, its small pop and a small bug dying) are AI-made variations of the library sound beside them, from Soundza's `vary_sound`.
Every take's Soundza id is in `credits.json`.

## elite-veilcrane.mp3

The Veilcrane's takes, cut from 26 real Soundza recordings (none AI-made): geese, a heron and a hen for its voice, pigeon wings and cloth for its veil, wet soil, roots, leather and a blade for its feet, neck and beak.
Each take joins and slows several recordings, so the cutting is a script: `python3 make-takes.py` beside the originals (`sound-plan/sources/elite-veilcrane/` in the project's files) writes the takes that `tools/sounds.mjs` joins.
Its healing (`craneHeal`) and the old footprints' pop (`craneSour`) are synthesized only.

## boss-tanglecrown.mp3

The Tanglecrown's takes, cut from 25 real Soundza recordings (none AI-made): steam, a snake and a cat for its hiss, creaking doors and floors, cracking wood and twigs, a whip, a rattlesnake and a shaker for its tail, mud, paper, a centipede and wine glasses.
Nine of the recordings are the Veilcrane's.
Each take joins and slows several recordings, so the cutting is a script: `python3 -I make-takes.py` beside the originals (`sound-plan/sources/boss-tanglecrown/` in the project's files) writes the takes that `tools/sounds.mjs` joins.
It cuts each take's low end until at least 85% of its energy is above 400 Hz (hostile).

## boss-stillclaw.mp3

The Stillclaw's takes, cut from 16 real Soundza recordings (none AI-made): a lion, a crab, a crocodile, an alligator and a hissing reptile for its voice, stone, tiles and boulders for its claws, ice, bones and rock for salt and shell breaking, shells and a dog's claws for its feet, a submarine's hull for its joints.
Each take joins and slows several recordings, so the cutting is a script: `python3 -I make-takes.py` beside the originals (`jungle/stillclaw-boss/sound-sources/` in the project's files) writes the takes that `tools/sounds.mjs` joins.
The deep end under the blows is not in the pack: `src/sfx.js` makes it (`boom`, `depth`).

# The act beds

`act1-deep-house.mp3`, `act2-liquid-breaks.mp3`, `act3-liquid-breaks.mp3` and `act4-liquid-breaks.mp3` are the beds acts 1 to 4 explore over (`TRACKS` in `src/song-track.js`), with the game's own kick and hats on their beat (`kit` in `src/music.js`).
They are seamless loops from Soundza's music generator (AI-generated, free to use), picked by ear by the owner on Nov 30 2026.
Each was turned round to start on a downbeat (so its `offset` is 0), levelled to -16 LUFS and encoded at 160 kbps; the WAV masters stay in the project's files (`act-soundtracks/`).
The beat grids were measured from the audio, so if the drums sound off the beat, nudge the file's start, not the code.

# The new world's Boss music

`music-tanglecrown.mp3`, `music-underbell.mp3`, `music-stillclaw.mp3` and `music-farbell.mp3` play under the four Boss fights of Again, Little Light (`TRACKS` in `src/song-track.js`).
`music-sands.mp3` is the bed the Morrow Sands (its act 4) explore over, with the same kick and hats.
They were made with Soundza's music generator (AI-generated, free to use) and cut to loops of whole bars by measured tempo; the owner picked `music-farbell.mp3` and `music-sands.mp3` by ear, the others not yet.
Each file holds 0.2 s of the loop's end before it and 0.2 s of its start after it (`offset: 0.2`), so the loop has no gap in any browser.
The WAV masters and the script that cuts them (`cut.py`) stay in the project's files (`boss-music/new-world/`; those two in `boss-music/act4-audition/`).
