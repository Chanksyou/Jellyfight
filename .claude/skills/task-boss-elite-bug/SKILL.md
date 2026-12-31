---
name: task-boss-elite-bug
description: Playbook for making or changing a Boss, Elite or bug in Jelly Run, covering its model, movement, attacks, Warnings, difficulty and fight. Use for any request about an enemy, even a small one.
---

# Playbook: a Boss, an Elite or a bug

## Read first
- `docs/taste/shared.md`, `docs/taste/refused.md`, `docs/taste/story.md`.
- `docs/agents/attack-feel.md`: the seven phases every attack completes, and its nine-question audit.
- `docs/agents/map/`: search it for the creature and for "Elite" or "Boss".
- `docs/adr/0004-warnings-are-flat.md`.
- `.claude/skills/task-sound-music/SKILL.md`: a Boss ships with its own music, an Elite with its own sounds.
- The closest approved creature's code and stories. Start from the Barrowback (`src/barrowback.js`).

## A new Boss or Elite: concept first
Show the owner a short concept before building, then finish it after the go. It answers (the owner's list, Dec 25):
its attacks and patterns, what the challenge is, how it enters, how the fight starts and changes, how it is defeated, why it fits its land's story, and what makes it unlike every other fight. `[owner, Dec 25]`
A change the owner asks for on an existing enemy needs no concept: build it. `[reading]`

## What the owner requires
Each rule ends with its [source](../../../docs/taste/shared.md#where-each-rule-comes-from): `owner`, `reading` (ours), `note` or `repo`.

**Threat**
1. Fights feel dangerous. "those two moves are not enough for it to be like a boss fight" (Dec 24); "a lot more threatening and scary and immersive" (Dec 25). The usual cure is more moves and strings of them, not more damage per hit and not less time to react. `[owner; the cure: reading]`
2. Each act is fiercer than the last. The last act's must be "very fierce and menacing and hard and intense" (Dec 26). `[owner]`
3. No safe spots. If the player can stand somewhere and win, give the enemy more reach. Never block the player's damage. `[owner, Dec 17 and 25; never block damage: note]`
4. Bugs hunt: they go round things, climb, cut the player off and don't wait their turn. `[owner, Nov 25]`
5. Fights breathe. "we do need to have moments where the fights breathe, and then there's like new moves or attacks [...] that are hard to dodge by themselves, but the breathing part of it will let the players prepare for it" (Dec 28). So a lull comes before a hard move, and the first time a move appears it comes alone. `[owner; so: reading]`
6. About 1 second to react, from the moment an attack's Warning shows to the moment it hits (Dec 28). In a string the first blow gets the full second; the ones after it keep one steady beat the player can learn. Existing attacks under a second are not an example to copy. `[owner; strings: reading]`
   **Bosses since Dec 30 are quicker.** Of the Underbell and the Tanglecrown: attacks "that require more rythm and movement synergy with smaller dodge windows", hers "generally way too slow and telegraphed", and "the attacks should be combo attacks". Of the Farbell's second and third phases: "a lot more intense and aggressive. More combos" (Dec 31). So a Boss's Warning may show 0.55 to 0.85 s for a string's first blow and 0.4 to 0.6 s after it (half a beat, in a rhythm that never changes), still for the last 0.2 to 0.3 s; blows land on the beat or half beat of its song, by turns at the jelly and ahead of it; each attack runs into the next in a set combo, and the last leaves it open to hit. Elites and bugs keep the full second. `[owner, Dec 30 and 31; the numbers, and Elites: reading]`
   **HARD RULE: never balance a fight so that a default jelly can move out of the way.** "We need to incentivize picking up mobility upgrades and treasures"; "Don't worry about slow jellies." (Dec 30). Don't slow, shrink or lengthen an attack for a jelly at plain speed, or for a slow type. Prove each attack can be dodged with +30% Move speed, two or three Move speed cards (`tanglecrown/can-be-dodged`). `[owner; the 30%: reading]`

**A new idea each time**
7. No attack that another enemy already has: "Every bug is unique and offers a different challenge." (Nov 17). The attack comes from what the creature is. A new land's ordinary bugs keep the numbers of the apartment bug they replace, not its attack (Dec 31). `[owner; numbers: reading]`
8. A fight changes as it goes, so it doesn't feel "samey during the entire duration" (Dec 11), and rarely plays the same move twice running once the player has seen it. `[owner; repeats: reading]`

**Body and movement**
9. Every attack has a wind-up, a strike and a recoil, with expression in the body. "a little stiff" is the note the owner gives most often. A creature with legs turns by stepping round, never by rotating on the spot. `[owner, Dec 24 and 25]`
10. Nothing passes through the ground, scenery or its own body. Feet stay planted while it walks. `[owner, Dec 24 and 26; planted feet: reading]`
11. Textured skin, a real face, limbs that grow out of the body. Refused: "a long neck with just a sphere", a leg "like a cylinder that pokes into the sphere" (Dec 24). `[owner]`
12. Bosses look big on a phone. `[owner, Dec 27]`
13. Corruption is glowing streaks over the creature's own colours, in its land's colour: jungle red, bog violet, salt flats magenta. (The last land's is pearl, an agent's choice the owner hasn't spoken on.) See [before and after](../../../docs/taste/pictures/corruption-before-after.jpg): the right side is approved, "This is much better." (Dec 25). Hard to see? Darken its shadow, light its colours, not corruption (Dec 31). `[owner]`

**Warnings and hazards**
14. A Warning is one flat shape on the ground: a thin outline and an almost clear inside. It matches where the body really hits. Ordinary bugs get none: "so many warning indicators on the ground" (Dec 31); the body or the thing in the air is the sign. `[owner, Dec 24, 27, 31]`
15. Floor rings mark only a danger or the real reach of an area hit. `[owner, Nov 11; the exact rule: note]`
16. What stays behind and hurts looks like the dangerous substance it is. "it just looks like a green circle" (Dec 26) is the failure. `[owner]`
17. In a pattern with safe ground, leave that ground unlit and light only the danger. "one of the things glow white - i rather we leave 2 sections not glowing instead" (Dec 28, on the Loomwalker's Tune). `[owner; for other patterns: reading]`
18. How a Warning lights up should be beautiful and come from the creature: "the way it lights up should be more aesthetic" (Dec 28). But calm: a web over most of the ground was "busy and crazy" (Dec 31). Picked: three narrow strips, light running out from each tap (`src/loomwalker-silk.js`). `[owner]`

**The end**
19. At 0 Health it stops attacking, and beating it pays off: "we definitely need to have payoff and release of tension from the boss fights" (Dec 28). It falls in its own way, the fight's noise lets go, and the reward gets its moment. `[owner; how: reading]`
20. A beaten new-world Elite heals and lives in its land, never looping one habit on one spot. `[owner, Dec 24]`
21. The Boss arrives when the act's clock runs out, whatever was killed. `[owner, Dec 24]`

## Scorecard
| # | Judged on | Evidence |
|---|---|---|
| 1 | Dangerous, and it breathes: a player who stands still is hit within seconds, and a lull comes before each hard move | Attacks a minute against the previous act's; a story like `tanglecrown/presses-the-jelly` |
| 2 | Its attacks are not in the game already | The rows it was compared with in `src/stories/attack-audit.js` (`vocabulary/every-attack-is-audited`) |
| 3 | Wind-up, strike and recoil can be seen in every attack | A clip of each attack at play distance |
| 4 | Nothing clips, floats or slides | Clip, and a story like `tanglecrown/never-goes-through-itself` |
| 5 | As detailed as the Barrowback: textured skin, a face that reads at play distance, limbs that grow out of the body | Side by side, close up and whole body, same light |
| 6 | Warnings are flat, faint and honest | `elites/warnings-are-flat`, `readability/warnings-are-an-outline`, and a story that the hit matches the mark |
| 7 | No safe spot | A story that it reaches a jelly that stays far off or up high |
| 8 | Found at a glance on a phone, in a crowd | Phone picture from the play camera |
| 9 | Cheap enough for a phone | `elites/phone-draw-budget` or its own draw story |
| 10 | About 1 s from Warning to hit (a Boss: rule 6, on the beat, in combos). Dodgeable with +30% Move speed, not balanced for a default jelly | A table: each attack, Warning to hit, and from when it stops following the player to the hit, calm and angry |
| 11 | Beating it pays off (a Boss) | A clip from the last hit to the reward |
| 12 | It belongs to its land and has its own sound (a Boss: its own music) | One line on the story it tells; the sound list |

## Review
A fresh agent watches the clips and scores the twelve rows without reading your scores first. Rows 3, 4 and 5 are where past work failed: compare them frame by frame with the Barrowback.
Use `.claude/skills/jelly-combat-review/SKILL.md` for the fight itself.

## Done
Stories pass, the clips (phone and desktop) and the side by side are in the pull request, and harder-or-easier is said in one line. The first look at a new Boss or Elite waits for the owner; a requested change merges on green.
