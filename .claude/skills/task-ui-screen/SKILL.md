---
name: task-ui-screen
description: Playbook for Jelly Run screens and controls, covering menus, HUD, card layout, loading screens, first-run teaching, touch controls and interface motion. Use for any request about what is on the screen around the game.
---

# Playbook: a screen or a control

## Read first
- `docs/taste/shared.md`, `docs/taste/refused.md`.
- `.claude/skills/motion-design/SKILL.md`, with the `--ui-*` timings in `content/look.css`.
- `.claude/skills/task-player-words/SKILL.md` for every word on it.
- `docs/agents/map/`: search it for the screen. The shared pieces are in `src/ui-kit.css`.
- `docs/research/iphone-and-pixel8.md` for phone browsers.

## What the owner requires
Each rule ends with its [source](../../../docs/taste/shared.md#where-each-rule-comes-from): `owner`, `reading` (ours), `note` or `repo`.

**Look**
1. A screen looks designed, not tabulated. "the columns and numbers reads like a excel sheet" (Dec 9). Use a portrait, grouped tiles, icons, bars and space. `[owner]`
2. Cards are "as center aligned as possible so it looks neat and easy to read" (Dec 7). `[owner]`
3. One clear main button. No two controls for the same job. `[owner, Oct 26; one main button: reading]`
4. Menus show the real jelly and its real attack, moving. Never a still or blurry render: "right now they're all kind of stiff and frozen." (Dec 15). `[owner]`
5. Loading, world and end screens are rich, layered, moving scenes of their own place. The player's jelly stays off loading screens and world cards.
   Never show a stand-in for it either: "Having a default jelly there makes no sense in the level up screen since the players jelly might look completely different." (Dec 30). Use a creature of the world.
   A win or a big reward is a moment before it is a report: the scene and one line first, the numbers after, and never the same numbers on two screens running. `[owner, Dec 26 and 28; the second part: reading]`

**Less**
6. Say a thing once, where it happens. Remove any label, badge or line that repeats what the moment already shows. `[owner, Dec 7]`
7. Nothing new on the HUD during play unless the player needs it to act now, or it replaces something. `[owner, Dec 22; when it's allowed: reading]`
8. A state change is a small visual cue, not text. `[owner, Oct 31]`

**Phone first**
9. Landscape. The thing being chosen fills the screen; the HUD stays small. Text and buttons are clear of the notch, the edges and the thumbs. `[owner, Oct 26 to Dec 15]`
10. It works with nothing, one item and thirty: "What happens when they get like 30 treasures?" (Dec 9). Nothing covers anything else. A pause screen shipped with its description over the Treasures. `[owner]`
11. The browser never gets in the way: full screen holds between acts, leaving pauses the game, and loading always shows progress. `[owner, Oct 29 to Dec 22]`

**Teaching**
12. Show few choices first. What isn't earned is a black "?" card with only its requirement, then a reveal. `[owner, Dec 7; the "?" card: note]`
13. Teach once, by pausing when the thing first appears, lighting it, and saying one or two sentences. Not another passing tip. `[owner, Nov 11 and Dec 15]`

**Motion**
14. Smooth, slight and quick. Nothing jitters, flickers or snaps, and "there's no clipping between the picks" (Dec 30): what turns into something else starts exactly where it was. `[owner, Dec 15 to 30; how: reading]`
15. A random reward is a short show: the slot spin lets you "see which rarities you might have missed" (Nov 20). A fixed reward has none. `[owner; fixed rewards: reading]`

## Examples
- [The pause screen](../../../docs/taste/pictures/ui-pause-phone.jpg) and [the slot spin](../../../docs/taste/pictures/ui-spin-phone.jpg). The owner approved the mock-ups they were built from.

## A new or redesigned screen: picture first
Show one mock-up on a phone, with your recommendation, then build after the go. "Give me a screenshot first of what it might look like" (Nov 20). Small fixes are just built. `[owner; small fixes: reading]`

## Scorecard
| # | Judged on | Evidence |
|---|---|---|
| 1 | You know what to do on it within two seconds | A phone picture shown to someone without context |
| 2 | Nothing is covered or cut off with 0, 1 and 30 items | Six pictures: phone and desktop. `node tools/ui-shots.mjs` |
| 3 | Text and targets are big enough | `ui/text-at-least-12px`, `ui/targets-at-least-44px` |
| 4 | Every label earns its place | The list of what you removed |
| 5 | It looks like the approved screens | Beside the pause screen |
| 6 | Motion is smooth and falls back to fades | A clip; `ui/motion-is-cheap`, `ui/calm-only-fades` |
| 7 | It works by touch, mouse and keyboard | What you tried |
| 8 | A win, reward or reveal is exciting, with a clear peak | A clip beside today's |

## Review
A fresh agent opens the pictures at phone size and tries to break the layout: long names, large text, thirty items, a notch.

## Done
Stories pass, the pictures are in the pull request. Merge on green, unless the owner asked to see it first.
