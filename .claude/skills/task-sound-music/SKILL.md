---
name: task-sound-music
description: Playbook for Jelly Run sound effects, music and voices, covering what they should sound like, how they are chosen and when the owner must hear them. Use for any request about audio.
---

# Playbook: sound and music

## Read first
- `docs/agents/combat-sound-design.md`: for any attack: its layers, their timing and levels, and when the music gives way.
- `docs/agents/sound.md`: how recordings get into the game, budgets and licences.
- `docs/agents/map/`: search it for "music", "track" and the sound's source. Music is `TRACKS` in `src/song-track.js`.
- `docs/taste/shared.md`, `docs/taste/refused.md`.

## You can't hear it
Say so. Report what you measured (length, loudness, peak, share above 400 Hz) and what still needs the owner's ear. Never write that a sound "feels" good.

## What the owner requires
Each rule ends with its [source](../../../docs/taste/shared.md#where-each-rule-comes-from): `owner`, `reading` (ours), `note` or `repo`.

**Effects**
1. Real recordings with weight: "more realistic and just "better"" (Dec 22). Synthesized sound is the fallback, not the goal. `[owner]`
2. Never harsh or piercing, above all when many play at once: "too high pitched and annoying to hear it right now especially when there are so many" (Oct 28). Judge it with a full crowd. `[owner]`
3. Effects sit under the music. The owner has asked for them to come down three times (Oct 30, Dec 18, Dec 22). Asked about lifting danger sounds over the mix, they said "let's keep effects from not being too loud" (Dec 28): keep them all down. Add impact with body and timing, not volume.
   One exception: on Dec 30 the owner picked "Turn the quiet ones up" for the Elites' attacks that were lost under the music. Nine Elites' came up by 0.6 of the gap, 10 dB at most, and the heaviest barely moved; that evening they picked the same for the Underbell: don't turn those back down, and don't lift anything else without asking. `[owner; danger sounds and how to add impact: reading]`
4. A rare moment, such as a Treasure, gets a sound that stands out, and it may grow more urgent. `[owner, Dec 15]`
5. An Elite's or Boss's sounds come from its own body and material. The jelly is wet, soft and round; enemies are dry and hard. They never share a recording. `[reading; wet and dry: repo]`
6. Any pop, crackle, warble or skip is a bug. Test the loudest moment with a full crowd. `[owner, Nov 19]`

**Music**
7. "a little bit more energetic without being too clashing with with all the stuff that's going on in the game", with an "exploratory ambience, slightly ethereal vibe" (Nov 30). The act beds in the game now are the reference. `[owner]`
8. Each act has its own track, clearly from one family. `[owner, Oct 29 and Nov 19]`
9. Every Boss has its own fight music from the day it ships. `[owner, Dec 27]`
10. The Encore plays only its own recording. Attacks tied to music land on the beat and change only by whole beats. `[note; on the beat: owner, Oct 29]`
11. Other work never changes the music as a side effect. `[reading]`

**Voices**
12. Each new-world act opens with the approved singer: wordless, ancient, a little more ominous act by act. `[owner, Dec 26]`

## Choosing
Offer two or three clearly different takes next to today's sound, numbered, with one recommended, so the answer can be one word. `[reading]`
**Waits for the owner's ear:** a new or replaced voice, song, or sound heard all the time (the jelly's basic attack, XP, menus). `[owner, Dec 26; the list: reading]`
**May merge on green with clips sent the same day**: the effects of a new Elite, Boss, Treasure or upgrade, and any change of level. `[reading]`

## Scorecard
| # | Judged on | Evidence |
|---|---|---|
| 1 | The owner heard what must be heard first | The owner's pick, quoted |
| 2 | Not piercing in a crowd | A render with ten sources; its energy at 2 to 6 kHz against today's |
| 3 | Under the music | `sound/effects-sit-a-fifth-quieter-than-the-music`, and measured loudness |
| 4 | It carries on a phone speaker | Share above 400 Hz on `sounds.html`. The owner's ear outranks this number |
| 5 | No pops or skips | A render of the loudest moment |
| 6 | Licence recorded, raw files not committed | `assets/audio/credits.json` |
| 7 | It lands on its moment | The cue log against the hit's frame |

## Review
A fresh agent repeats the measurements and checks that nothing in the pull request claims to have been heard.

## Done
`node tests/check.mjs` and the `sound/` stories pass, and the clips are linked for the owner.
