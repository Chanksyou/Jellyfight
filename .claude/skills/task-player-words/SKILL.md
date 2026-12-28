---
name: task-player-words
description: Playbook for every word a Jelly Run player reads, covering cards, names, tips, loading and story lines, release notes, trailers and share text. Use when writing or changing player-facing text.
---

# Playbook: words the player reads

## Read first
- `docs/agents/descriptions.md`: the formula for every card. Follow it exactly.
- `GLOSSARY.md`: the game's words, and the retired ones.
- `docs/taste/story.md` for names, story lines and the two worlds' voices.
- `docs/taste/refused.md`.

## What the owner requires
Each rule ends with its [source](../../../docs/taste/shared.md#where-each-rule-comes-from): `owner`, `reading` (ours), `note` or `repo`.

1. **Short.** "We don't need to say every single little thing that is different. Keep it under 20 words." (Dec 2). Delete a sentence rather than squeeze it. The only text that may run longer is the one that says who an effect leaves out. `[owner; what may run longer: reading]`
2. **One read.** "I don't even know what it's saying." (Dec 28) means rewrite it, not explain it. Say chance and rules literally. `[owner; say rules literally: reading]`
3. **The same thing is always said the same way,** "so that no one can get confused about description of an item" (Nov 28). Copy the wording of the nearest existing card. `[owner]`
4. **The text says what the code does.** When the owner dictates card text, take the meaning, not the wording: "chenge text to match the game" (Dec 1). If they disagree, say so. `[owner]`
5. **Leave out** exceptions that rarely matter, how it works with other cards, and anything the screen already shows. `[owner, Dec 2 and 7]`
6. **Names fit their neighbours.** A Treasure in the apartment is a household object. Rename nothing that already fits. `[owner, Nov 25 and Dec 24]`
7. **Places have plain names** a player can picture: the Living Jungle, the bog, the salt flats. One mood word at most. `[owner, Dec 28; one mood word: reading]`
8. **Tips are one or two sentences, shown once,** when the thing first appears. The owner's own sample: "Attack automatically when bugs are nearby. Collect XP to grow stronger and survive until the boss arrives." (Oct 30). `[owner; shown once: Dec 15]`
9. **Story lines** come one at a time and leave something unsaid. The approved win lines (`farewell` in `content/bosses.kdl`) are used word for word. `[owner, Dec 26; leave something unsaid: reading]`
10. **Release notes** are one very short sentence about what the player will notice (`Short:` in `changes/`). `[owner, Dec 23]`
11. **Trailers and share text** say the genre and the fantasy to a stranger: "level up, get stronger, collect treasures, become overpowered" (Dec 16). Short lines, no full stops, text that holds still. Not the jelly's height, not feature counts. `[owner]`

## Scorecard
| # | Judged on | Evidence |
|---|---|---|
| 1 | Under 20 words, or only over because of who it leaves out | The count |
| 2 | Someone new understands it in one read | A fresh agent says back what it means from the text alone |
| 3 | True | The line of code or content it describes |
| 4 | The same wording as its nearest neighbour | That neighbour's text beside it |
| 5 | Only the game's own words | `vocabulary/no-retired-words`, `vocabulary/descriptions-follow-the-formula` |
| 6 | It fits on a phone without wrapping badly | A picture |

## Review
A fresh agent reads only the text, says what it means, and is then shown the code. Any difference is a fail.

## Done
The vocabulary stories pass (`node tests/run.mjs vocabulary/`). If the owner asked to see the words first, post the exact words and wait. Otherwise merge on green.
