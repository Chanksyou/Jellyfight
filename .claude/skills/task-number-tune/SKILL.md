---
name: task-number-tune
description: Playbook for number-only changes in Jelly Run, covering tune lines such as file, thing, key, a to b; percent changes; pasted room layouts. Use when the request changes values and nothing else.
---

# Playbook: a number tune

## Read first
- `CLAUDE.md` rules 2, 4 and 5.
- `docs/agents/where-things-live.md` if you don't know which file holds the number.

## What the owner requires
Each rule ends with its [source](../../../docs/taste/shared.md#where-each-rule-comes-from): `owner`, `reading` (ours), `note` or `repo`.
1. **Apply it exactly.** A line reads `content/enemies.kdl · Ant · spit height: -0.4 → 0`: file, thing, key, old, new. Apply every line, don't round, don't argue the balance. `[owner's format, Oct 26; the rest: reading]`
2. **If the current value isn't the old one, say so,** then apply the new one. The same list is sometimes sent twice: check before applying a percentage again. `[note]`
3. **A percentage is of the value now:** "30% quieter" is today's value times 0.7. `[reading]`
4. **"A bit", "a little faster"** has no number: pick one, say it as old → new, and name the value to turn if it's too much. Make it large enough to notice; timid changes come back as "still". `[reading]`
5. **Beat timings stay whole beats.** `[note]`
6. **Pasted JSON with `"act"` and `"edits"`** is a room layout: `tools/bake-layout.mjs`. Act 1 edits go to act 4 too; act 4 vent edits stay in act 4. `[owner, Nov 18; the format: note]`
7. **Change nothing else.** No tidying, no neighbouring numbers, no number changed to make a test pass. If a story fails because it hard-codes the old value, say which. `[repo; no tidying: reading]`
8. Say in one line if it makes the game harder or easier. Don't run the balance bot. `[repo; the owner has declined the bot, Nov 25]`

## Scorecard
| # | Judged on | Evidence |
|---|---|---|
| 1 | Every line applied, nothing else touched | The diff, and a list of old → new |
| 2 | Stated old values were true | Any that weren't, named |
| 3 | Content still loads and the thing still works | `node tests/run.mjs content/` and the thing's own stories |
| 4 | Any text that states the number changed with it | The card's text |

## Review
None beyond the checks: the diff is the review. If the number lives in `src/`, it counts as a code change: full stories and a cross-review (`CLAUDE.md`).

## Done
Add the `changes/` note (`changes/README.md`). Merge on green. Reply with the list of old → new.
