# Designing combat sounds

How an attack's sound is put together: which layers, in what order, how loud next to each other, and when the music gives way.
Read it before making or changing the sound of a Boss's, an Elite's, a bug's or the jelly's attack.
How a recording gets into the game (packs, budgets, voices, licences) is in [Sound](sound.md); what the owner wants to hear is in the [sound playbook](../../.claude/skills/task-sound-music/SKILL.md).

The numbers marked *ours* are starting points worked out for this game, not published ones: no studio publishes its mix in dB.
The worked examples: for sounds played by position, the Farbell (`RECORDED` in `src/farbell-sound.js`, laid by `record` in `src/recorded.js`, its pack `boss-farbell` in `tools/sounds.json`);
for `src/sfx.js`'s own, the Bull (`bullRush`, its pack `elite-bull`).

## Why a sound feels flat

Go down this list before touching a volume. The owner's words for all of these are "flat", "no life", "not real".

1. **No material.** It is all filtered noise and sine sweeps, so the ear can't tell what hit what. Fix: a real recording for the crack and the body.
2. **A soft start.** The loudest moment comes 50 ms or more after the hit. Fix: line up the peaks; a blow peaks within 15 ms of its hit frame, or 100 ms if a break or a bell opens up behind its crack.
3. **The whoosh is late.** It swells after the blow has landed. Fix: all of the whoosh before the hit, cut off by it.
4. **Nothing after.** It stops when the hit is over. Fix: what falls, drips or rolls away, as a pool of its own.
5. **One file.** The same take every time, or only its pitch changes, which the ear hears through. Fix: separate pools for the hit and what follows, and vary brightness and timing too.
6. **Everything is as loud as everything else.** Fix: the ladder below.
7. **Its weight is all under 120 Hz.** A phone plays almost nothing under 400 Hz. Fix: put the weight at 120-500 Hz and keep the low end only as an extra.
8. **Judged alone.** It is good by itself and gone in the fight. Fix: judge it with the fight's music and the jelly's shots under it.

## The layers of a heavy blow

| Layer | When, from the hit | Lives at | Next to the body | What it is |
|---|---|---|---|---|
| Wind-up | up to 1 s before | 200 Hz-2 kHz | -6 dB | the body tightening: skin, rubber, breath, one note that climbs |
| Whoosh | 150-300 ms before, over at 0 | 300 Hz-6 kHz | -4 dB | air, rising all the way in |
| Crack | 0, for 5-30 ms | 1.3-6 kHz | level | what the skin of it is made of: a wet smack, ice, bone |
| Body | 0, for 80-250 ms | 120-500 Hz | 0 dB | what it weighs: cloth on stone, a dropped carcass |
| Low end | 0, for 200-500 ms | 40-120 Hz | -4 dB | one falling sine; the only part best made by synthesis |
| Splatter | 30-80 ms after | 250 Hz-8 kHz | -5 to -9 dB | the second, looser surface arriving late |
| What falls | 50-150 ms after, for 0.8-1.3 s | 400 Hz-6 kHz | -8 to -12 dB | water coming down, grit, drops; its own pool |

(Levels are *ours*.)
The crack and the body come from different recordings, their starts lined up to the millisecond.
The late layers are late on purpose: everything on one frame is one click.
A creature doesn't speak on top of its own blow: its breath or growl comes before the whoosh or 400 ms after the hit.

## A creature's voice

- Two or three real animals, slowed to 0.6-0.9, at different speeds, each filling a different part of the range.
- One of them wet or close (a throat, lips, a gulp), so that it has a mouth.
- For a sea thing, a whale over it, and a short dark echo of 100 ms or so in place of a hall.
- Many short calls joined up beat one long one: a breath before a string of attacks, a grunt, a growl left under the floor.
- What is heard often is noise; what is heard once or twice a fight may have a tune.

## Variation

- Hits and what falls after them are two pools: 4 hits and 4 tails make 16 blows, for the size of 8.
- Every play also moves its speed by up to 6%, its brightness by -3 to +2 dB over 1.8 kHz, and the tail's start by up to 60 ms.
- Never the last two takes again (`takeFrom` and `sample` in `src/sfx.js` see to that).
- What must last as long as it is told (a grasp, a charge) uses `fill`: the take's speed bends to fit, it swells, and it stops dead at the moment itself.

## Who is heard

From the top. When two sound together, the lower one gives way (*ours*, dB against the fight's music at 0).

| Sound | Average | |
|---|---|---|
| The jelly is hurt | -1 | nothing covers it |
| A Boss's or Elite's heavy blow | -1, peaks +4 | the music and the jelly's shots step back |
| Its Warning | -3 | mostly 400 Hz-4 kHz, one shape per attack |
| The jelly's hits | -5 | fire is quieter than hit, hit than crit, crit than kill |
| The jelly's launch | -8 | heard thousands of times: soft, short, never the brightest thing |
| Bugs' attacks | -7 for the nearest two, -13 for the rest | |
| What falls after a blow | -12 | |
| The room | -16 | |

More than about five things at once is noise.

## When the music comes through

- The music is the floor of the mix, always there; effects are bursts over it. Between attacks it should be the loudest thing.
- It steps back only for the heaviest handful in a fight (`makeRoom` in `src/sfx.js`; `room` on a Farbell sound), quickly down (about 10-20 ms) and slowly back (about 200-400 ms).
- Rare is what makes it work. If every blow dips the music, the music just sounds broken.
- A moment of near silence before the very biggest blow makes it bigger than any volume: the Toll's Warning thins out to nothing for its last tenth of a second.
- Changing how far the music dips is the owner's call. Ask, with a clip.

## The jelly's attacks

Same layers, other materials: wet, soft and round where enemies are dry and hard, and nothing recorded for both.
- Small wet hits get their life from bubbles: 2-5 short rising sines, 30-120 ms after the hit. A bubble's note is about 3 divided by its radius in metres, in Hz.
- They play all night, so they tire: keep the launch plain and put the pleasure in the hit and the kill.
- An Element is told by its material in the first 30 ms: a crack of real ice, a fire's whoof.

## Prove it

Nobody can hear a story, so measure, then give the owner clips.
1. Draw today's sound and the new one offline, at the game's own levels, and compare: peak, the loudest 50 ms, share of energy above 400 Hz, where the peak comes, what is left at 400-700 ms.
2. A better sound is not a louder one: the loudest 50 ms stays within about 1 dB of today's for a blow, or say so.
   Compare it with the fight's music too (its average is about -28 dB at the game's levels): on Dec 30 most Elite attacks were 10 to 25 dB under it, and the owner chose to bring them up by 0.6 of that gap, 10 dB at most, leaving the heaviest as they were.
3. Clips: the attacks one by one, before then after; and a stretch of the fight with its music, before and after. The clip with music is the one that counts.
4. Both ways: with the pack in, and without it (`bareAndRecorded` in `src/stories/kit.js`).

## Where this comes from

Studios on their own work: God of War Ragnarök, Saros, Returnal, Mortal Kombat 1 and Hellblade II (interviews on asoundeffect.com), Star Wars Jedi: Survivor and Baldur's Gate 3 (blog.audiokinetic.com), Halo Infinite (halowaypoint.com, March 2021), Horizon Zero Dawn (blog.playstation.com, November 2018).
