---
name: task-treasure-or-attack
description: Playbook for Jelly Run Treasures, Attack upgrades, evolutions, jelly types and the jelly's own attacks, covering ideas, effects, feel and strength. Use when adding or changing anything the player owns or fires.
---

# Playbook: a Treasure, an upgrade, a jelly type or the jelly's attack

## Read first
- `docs/taste/shared.md`, `docs/taste/refused.md`.
- `docs/agents/jelly-attack-design.md` and `docs/agents/attack-feel.md` for anything that hits.
- `docs/agents/descriptions.md` and `.claude/skills/task-player-words/SKILL.md` for its card.
- `docs/agents/balance-model.md`; `node tools/balance-sheet.mjs` prices Treasures (run `npm install` in `tests/` first).
- `CLAUDE.md` rule 1: say it with existing words, or add one small word. Never branch on an id.

## What the owner requires
Each rule ends with its [source](../../../docs/taste/shared.md#where-each-rule-comes-from): `owner`, `reading` (ours), `note` or `repo`.

**The idea**
1. It does something no other one does. Compare it with every entry of its kind in `content/`. `[reading]`
2. A Legendary changes how you play: "unique effects to the game that would make sense" (Nov 17). Treasures you can own only once are Epic unless the owner names a rarity: "Unique treasures are all epic rarity" (Dec 2). `[owner]`
3. It obeys physical sense: "Shockwave treasure should only hit ground enemies" (Dec 27). Bricks fall to the floor; they don't hang in the air. `[owner; bricks: Nov 18]`
4. It can be explained in one short sentence. If it needs a second, simplify the effect, not the sentence. A hidden limit, such as a rest between uses, may stay off the card; tell the owner about it.
   A new status (Asleep, say) also needs its line in `GLOSSARY.md` and `docs/agents/descriptions.md`. `[reading; a new status: repo]`
5. Never offer what does nothing for this player: a stat at its cap, or an effect the jelly type can't use (`not-for=`). `[owner, Oct 30]`

**Strength**
6. No automatic pick. Judge the worst case over a whole run: one drop of up to nine extra Treasures was "way too good" (Nov 17). Cut the worst case, keep the idea. `[owner; keep the idea: reading]`
   Treasures have levels, never copies: "They should all just be treasure levels" (Dec 30). One with a single level is never levelled by anything: "they dont level up for a reason" (Dec 29). `[owner]`
7. A weak one is raised, and made to feel strong. "a lot more sucking action" (Nov 18). `[owner; raise a weak one: reading]`
8. Check it together with the others for broken and dead combinations. Stories live under `combos/`. `[owner, Dec 27]`

**The feel**
9. You can see it work: where it starts, what it reaches, what it did. Tentacles that were "hard to see" (Oct 31) were a fault. `[owner; what to show: repo]`
10. Its look is its own material, and its particles show its reach. No plain shaded ball or flat ring: "make it less busy" (Nov 11). `[owner; showing its reach: reading]`
11. Crits and kills look special. An ordinary hit doesn't. `[owner, Oct 30]`
12. Friendly things are cool in colour and never look like a Warning. `[repo]`
13. Its body in the room and its icon are its own, never a recoloured neighbour. `[icon: owner, Oct 29; body: reading]`
14. What wraps the jelly (the Shield, an aura) must not cover the look the player made: a full dome all the time "washes out those customizations a bit" (Dec 31). At rest it is at most a thin outline; it shows itself when it does something, and "those appearances are very high quality" (Dec 31). Even then the jelly shows through. Check it on jellies with hats, patterns and finishes. `[owner; the outline: agreed by the owner]`
15. A Treasure with levels, offered again, must "show the player that they already have this, but it's leveling up to a stronger effect", for "all treasures that have levels" (Jan 1, 2027). The card does this from the level texts, so write what changes as numbers. `[owner; the numbers: reading]`

**Names**
16. Named like its neighbours: household objects in the apartment, the land's nature in the new world. See [icons in both styles](../../../docs/taste/pictures/icons-two-worlds.jpg): the lower row is the new world's, "let's go with this for now and this kind of styling" (Dec 24). `[owner]`

## Scorecard
| # | Judged on | Evidence |
|---|---|---|
| 1 | Nothing else does this | The two nearest entries, and how it differs |
| 2 | One read is enough | The card text, read by someone who owns nothing else |
| 3 | Not an automatic pick, not a dead pick | Its price on the balance sheet, and the worst case over a run |
| 4 | No broken or dead combination | What it was tried with; `combos/` stories |
| 5 | Its effect can be seen at phone size in a crowd | A clip in a real fight |
| 6 | It sounds and moves like its material | The attack-feel audit, before and after |
| 7 | It works for every jelly type it is offered to | A story per special case |
| 8 | Its card follows the wording rules | `vocabulary/descriptions-follow-the-formula`, `vocabulary/cards-say-who-they-reach` |

## Review
A fresh agent reads only the card and says what the Treasure does, then watches the clip. If the two don't match, it isn't finished.

## Done
A story proves the effect, the clip is attached, harder-or-easier is said in one line. Ideas for several new Treasures go to the owner as a short list first; a described one is built.
