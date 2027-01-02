---
name: task-world-visuals
description: Playbook for how Jelly Run's world looks, covering lands, rooms, plants, props, light, mist, weather, hazards, camera and ambient life. Use for any request about the look of a place or object.
---

# Playbook: how the world looks

## Read first
- `docs/taste/shared.md`, `docs/taste/refused.md`; for the new world also `docs/taste/story.md`.
- `docs/agents/map/`: search it for the land, plant, prop or light.
- `CLAUDE.md` rules 4 and 7: look values live in `content/look.css`, and phones come first.
- `.claude/skills/jelly-phone-performance/SKILL.md` if you add geometry, transparency or anything that moves.
- An act 1 layout, plant or prop change is made in act 4 in the same pull request.

## What the owner requires
Each rule ends with its [source](../../../docs/taste/shared.md#where-each-rule-comes-from): `owner`, `reading` (ours), `note` or `repo`.

**What the eye finds first**
1. Enemies, then dangers, then pickups, then the world. "the map looks beautiful, but there's a lot going on in the map that's alive and moving" (Dec 24). Subdue the scenery; don't delete it. `[owner; the order: reading]`
2. Wildlife is small and calm enough that nobody takes it for an enemy. `[owner, Dec 25]`
3. A small thing that matters is big and bright enough to spot at play distance. XP has a white core, outlined in its act's corruption colour. `[owner, Dec 28]`
- A land's colours stay muted and its light soft, so the jelly comes first: "its a bit too saturated so the background is getting way too much attention from the main character" (Dec 30). Soften only the scenery (picked over softening everything, Dec 30): jelly, enemies and Warnings stay crisp. `[owner]`

**A living place**
4. Every land is "a cohesive ecosystem that tells a story about how things work harmoniously with each other" (Dec 24). Empty is a failure: "There's no movement. There's nothing in the air." (Dec 26). `[owner]`
5. Those two fit together as: plenty of small life, slow, at the edges and in the air; calm where fights happen. `[reading]`
6. Lush but low and layered, with trails and open ground to see enemies across. "The hills are good now." (Dec 24): leave the jungle's hills. `[owner, Dec 23 and 24]`

**Plants**
7. They grow in company that belongs together, following edges and terrain, not "some random mishmash of plants everywhere" (Dec 28). In the jungle change the grouping, not the amount: "the density is good". `[owner]`
8. They grow out of the ground, never through a slope or into each other, even when they sway. `[owner, Dec 24]`
9. No plant is one leaf copied on a stick. Each kind sways its own way. `[owner, Dec 10 and 24]`

**Nature has no hard lines**
10. No straight cuts, perfect circles, flat horizons or sharp borders where two materials meet. "I don't like how it just ends in that straight line." (Dec 24). `[owner]`
11. Nothing pops in, pops out or grows in front of the player. `[owner, Dec 24]`
12. Ambient motion and light are slow, soft and few: "a little bit of those elements here and there" (Dec 24). `[owner]`

**Objects**
13. A named real object looks like that object: its joints, material and proportions. Work from its photos. `[owner, Dec 10]`
- The corruption's own growths too: "a little bit too cartoony" (Jan 2, 2027, on smooth, flat-coloured ones with bright streaks all over). Muted real colours, a photo-scanned skin, and the glow only in a few thin veins. `[owner; the cure: reading]`
14. Nothing floats, tears, shows a gap, or lets the player see outside the world. `[owner, Dec 25]`

**Hazards**
15. They look like the dangerous substance they are: "a lot more realistic, identifiable, and dangerous" (Dec 26). Uneven edge, own material, visible harm. The drawn edge still matches where it hurts. `[owner; the edge matches the hit: repo]`
16. A colour must not fight what the player has to read: green acid was refused because it "clashes with the yellow of the color of the ducks" (Oct 28). `[owner]`

## Examples
- Approved: [far trees](../../../docs/taste/pictures/jungle-far-trees-before-after.jpg), the "after" side: "Yeah, looks good." (Dec 26). Neon-lined columns became a misty forest.
- Approved: [corruption at phone play distance](../../../docs/taste/pictures/corruption-phone-before-after.jpg), right side. Use it to judge how well enemies stand out.

## Scorecard
| # | Judged on | Evidence |
|---|---|---|
| 1 | Every enemy is found in one glance | Phone picture from the play camera with enemies in it; `coast/the-scenery-sits-back-from-a-fight` shows how to test it |
| 2 | As detailed as its best neighbour | Close-up beside that neighbour |
| 3 | No circle, straight edge or identical pair of neighbours | Pictures at the map's edge, tilted up, and where materials meet |
| 4 | Everything stands on the ground, still and swaying | A clip; stories like `shore/plants-stand-on-the-ground` |
| 5 | Nothing pops | A clip walking through it; `jungle/nothing-pops-up` |
| 6 | The place feels alive but calm | The same clip |
| 7 | It looks like the real thing | The reference you used, named |
| 8 | Phone budget held | The land's `a-phone-can-draw-it` story, or draws and triangles before and after |
| 9 | The same fault was fixed in every land | The list of lands and rooms you checked |

## Review
A fresh agent opens the before and after pictures and the clip, and scores the rows. It looks at the whole picture, not only the part you changed.

## Done
Stories pass; before and after, phone and desktop, are in the pull request with a clip if anything moves. Merge on green.
