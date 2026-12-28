---
name: task-bug-fix
description: Playbook for fixing something broken in Jelly Run (wrong behaviour, clipping, jitter, crashes, stuck screens, or a player's report). Use whenever the request says something is wrong.
---

# Playbook: a bug fix

## Read first
- `.claude/skills/diagnosing-bugs/SKILL.md`: reproduce, find the cause, then fix.
- The playbook for the thing that broke, for what "right" looks like.
- `docs/taste/shared.md`: "Working with the owner".

## What the owner requires
Each rule ends with its [source](../../../docs/taste/shared.md#where-each-rule-comes-from): `owner`, `reading` (ours), `note` or `repo`.
1. **Find out why.** "investigate and fix for the entire game" (Dec 10). A note names what the player felt, not the cause. Fix the cause. `[owner]`
2. **Fix it everywhere.** Search every act, Elite, Boss and screen for the same fault, in the same pull request, and list where you looked. This is the owner's clearest repeated annoyance. `[owner, Dec 24 and 28]`
3. **"Still" means the last fix failed.** Read that fix first. Don't turn the same number a little further. `[reading]`
4. **Reproduce it the way it was seen:** the same act, device, browser and moment. If you can't, say so and say what you'd need. `[reading]`
5. **Don't take away what was approved** to make the fault go: no removed detail, no flattened animation, no weaker enemy. `[owner, Dec 25; the examples: reading]`
6. **Bad luck and bad menus aren't difficulty.** Being hit out of a menu or trapped in scenery is a bug; a hard Boss isn't. `[reading]`
7. Never skip, weaken or re-baseline a story to get green. `[repo]`

## Scorecard
| # | Judged on | Evidence |
|---|---|---|
| 1 | The cause is known, not guessed | One sentence: what happened and why |
| 2 | It was reproduced first | A story that fails before the fix and passes after |
| 3 | The same fault is gone elsewhere | The list of places checked, and what was found |
| 4 | It is gone for the player | A before and after clip or picture, for anything visible |
| 5 | Nothing approved was lost | The neighbouring stories, and a look at the result |

## Review
A fresh agent reads the report, then the cause, and asks whether that cause explains everything reported. Then it looks for one more place with the same fault.

## Done
The story and its neighbours pass. Merge on green. Say what you didn't try, a real phone included.
