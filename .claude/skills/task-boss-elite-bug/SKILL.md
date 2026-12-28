---
name: task-boss-elite-bug
description: Playbook for making or changing a Boss, Elite or bug in Jelly Run, covering its model, movement, attacks, Warnings, difficulty and fight. Use for any request about an enemy, even a small one.
---

# Playbook: a Boss, an Elite or a bug

## Read first
- `docs/taste/shared.md`, `docs/taste/refused.md`, `docs/taste/story.md`.
- `docs/agents/attack-feel.md`: the seven phases every attack completes, and its nine-question audit.
- `docs/agents/where-things-live.md`: search it for the creature and for "Elite" or "Boss".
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
1. Fights feel dangerous. "those two moves are not enough for it to be like a boss fight" (Dec 24); "a lot more threatening and scary and immersive" (Dec 25). The usual cure is more moves, faster and chained, with shorter rests, not more damage per hit. `[owner; the cure: reading]`
2. Each act is fiercer than the last. The last act's must be "very fierce and menacing and hard and intense" (Dec 26). `[owner]`
3. No safe spots. If the player can stand somewhere and win, give the enemy more reach. Never block the player's damage. `[owner, Dec 17 and 25; never block damage: note]`
4. Bugs hunt: they go round things, climb, cut the player off and don't wait their turn. `[owner, Nov 25]`

**A new idea each time**
5. No attack that another enemy already has: "Every bug is unique and offers a different challenge." (Nov 17). The attack comes from what the creature is. Exception: a new land's ordinary bugs keep the attack and numbers of the apartment bug they replace, in a new body. `[owner; the exception: Dec 26]`
6. A fight changes as it goes, so it doesn't feel "samey during the entire duration" (Dec 11), and never plays the same move twice running. `[owner; no repeat twice running: reading]`

**Body and movement**
7. Every attack has a wind-up, a strike and a recoil, with expression in the body. "a little stiff" is the note the owner gives most often. A creature with legs turns by stepping round, never by rotating on the spot. `[owner, Dec 24 and 25]`
8. Nothing passes through the ground, scenery or its own body. Feet stay planted while it walks. `[owner, Dec 24 and 26; planted feet: reading]`
9. Textured skin, a real face, limbs that grow out of the body. Refused: "a long neck with just a sphere", a leg "like a cylinder that pokes into the sphere" (Dec 24). `[owner]`
10. Bosses look big on a phone. `[owner, Dec 27]`
11. Corruption is glowing streaks over the creature's own colours, in its land's colour: jungle red, bog violet, salt flats magenta. (The last land's is pearl, an agent's choice the owner hasn't spoken on.) See [before and after](../../../docs/taste/pictures/corruption-before-after.jpg): the right side is approved, "This is much better." (Dec 25). `[owner]`

**Warnings and hazards**
12. A Warning is one flat shape on the ground: a thin outline and an almost clear inside. It matches where the body really hits. `[owner, Dec 24 and 27]`
13. Floor rings mark only a danger or the real reach of an area hit. `[owner, Nov 11; the exact rule: note]`
14. What stays behind and hurts looks like the dangerous substance it is. "it just looks like a green circle" (Dec 26) is the failure. `[owner]`

**The end**
15. At 0 Health it stops attacking, falls, and the end is quick and plain. `[owner, Dec 28]`
16. A beaten new-world Elite heals and lives in its land, never looping one habit on one spot. `[owner, Dec 24]`
17. The Boss arrives when the act's clock runs out, whatever was killed. `[owner, Dec 24]`

## Scorecard
| # | Judged on | Evidence |
|---|---|---|
| 1 | Dangerous: a player who stands still is hit within seconds, and there are no long gaps | Attacks a minute against the previous act's; a story like `tanglecrown/presses-the-jelly` |
| 2 | Its attacks are not in the game already | The rows it was compared with in `src/stories/attack-audit.js` (`vocabulary/every-attack-is-audited`) |
| 3 | Wind-up, strike and recoil can be seen in every attack | A clip of each attack at play distance |
| 4 | Nothing clips, floats or slides | Clip, and a story like `tanglecrown/never-goes-through-itself` |
| 5 | As detailed as the Barrowback: textured skin, a face that reads at play distance, limbs that grow out of the body | Side by side, close up and whole body, same light |
| 6 | Warnings are flat, faint and honest | `elites/warnings-are-flat`, `readability/warnings-are-an-outline`, and a story that the hit matches the mark |
| 7 | No safe spot | A story that it reaches a jelly that stays far off or up high |
| 8 | Found at a glance on a phone, in a crowd | Phone picture from the play camera |
| 9 | Cheap enough for a phone | `elites/phone-draw-budget` or its own draw story |
| 10 | It belongs to its land and has its own sound (a Boss: its own music) | One line on the story it tells; the sound list |

## Review
A fresh agent watches the clips and scores the ten rows without reading your scores first. Rows 3, 4 and 5 are where past work failed: compare them frame by frame with the Barrowback.
Use `.claude/skills/jelly-combat-review/SKILL.md` for the fight itself.

## Done
Stories pass, the clips (phone and desktop) and the side by side are in the pull request, and harder-or-easier is said in one line. The first look at a new Boss or Elite waits for the owner; a requested change merges on green.
