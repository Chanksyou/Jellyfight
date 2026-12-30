# Start here: every agent, every task

Jelly Run is a jellyfish roguelike for phones and desktops (three.js, plain ES modules, no build step).
This file is the front door for any coding agent, from any company.
The owner's prompts are short: the missing detail is in the playbooks below, not in your habits.

## Before you change anything

1. Read [CLAUDE.md](CLAUDE.md). Despite its name it is every agent's rulebook: architecture, tests, branches, pull requests.
2. Find your task in the table and read its playbook whole. If a request spans two rows, read both. If none fits, take the nearest and say so. Open a playbook's longer documents only for the part you are changing.
3. Read [the owner's taste](docs/taste/shared.md) (it holds for every task) and [what the owner has refused](docs/taste/refused.md).
4. Follow [the workflow](CLAUDE.md#the-workflow): pick the lane, pass each step's gate, and run `node tools/ready.mjs` before every push.
5. In your first note or the pull request, name the lane, the playbook you followed and your reading of the request in one line.

| The request is about… | Playbook | It also sends you to |
|---|---|---|
| A Boss, an Elite or a bug: new, reworked, its attacks, Warnings, movement or model | [task-boss-elite-bug](.claude/skills/task-boss-elite-bug/SKILL.md) | attack feel, story, sound |
| A land, a room, plants, props, light, mist, weather, hazards, the camera, how anything in the world looks | [task-world-visuals](.claude/skills/task-world-visuals/SKILL.md) | story, phone performance |
| A Treasure, an Attack upgrade, an evolution, a jelly type or the jelly's own attack | [task-treasure-or-attack](.claude/skills/task-treasure-or-attack/SKILL.md) | attack design, card wording, balance model |
| A menu, the HUD, a card's layout, a loading screen, first-run teaching, touch controls | [task-ui-screen](.claude/skills/task-ui-screen/SKILL.md) | motion design, wording |
| Any words a player reads: cards, names, tips, story lines, release notes, trailers | [task-player-words](.claude/skills/task-player-words/SKILL.md) | descriptions, glossary, story |
| A sound effect, music or a voice | [task-sound-music](.claude/skills/task-sound-music/SKILL.md) | sound pipeline |
| Numbers only: lines like `file · thing · key: a → b`, "faster", "30% quieter", a pasted room layout | [task-number-tune](.claude/skills/task-number-tune/SKILL.md) | balance rules |
| Something broken, stuck, jittering, clipping or missing | [task-bug-fix](.claude/skills/task-bug-fix/SKILL.md) | the playbook of the thing that broke |
| Slow, hot or stuttering on a phone | [jelly-phone-performance](.claude/skills/jelly-phone-performance/SKILL.md) | |
| Reviewing someone's pull request | [cross-review](.claude/skills/cross-review/SKILL.md) | the author's playbook |
| "List", "tell me", "explain", "evaluate", "what do you think" | Answer only. Change nothing. | |

A whole new act uses several: the world first, then its bugs, Elites and Boss, then sound and words.

## The bar, in eight lines

1. It matches the best thing of its kind already in the game, side by side. Nothing looks low poly, plain or like a basic shape.
2. It moves with weight: wind-up, strike, recoil. Nothing floats, slides, clips or pops in.
3. Enemies, dangers and pickups are the easiest things on screen to find. Scenery stays behind them.
4. No two attacks, bugs, Treasures or neighbouring props are copies of each other.
5. Words are few and plain. Screens are clean, centred and readable on a phone.
6. It stays smooth on a phone.
7. A fault is fixed everywhere it occurs, not only where the owner pointed.
8. You looked at it in real play before showing it: a clip for anything that moves, a picture for anything that doesn't.

## Judged and reviewed

Every playbook ends in a **scorecard**. Fill it in the pull request ([the template](.github/pull_request_template.md) has a place for it), with the evidence for each row.
From 100 changed lines of code up, a fresh agent that didn't write the change then scores it again from the evidence ([cross-review](.claude/skills/cross-review/SKILL.md)).
Never score a row you couldn't check as a pass: write "not checked" and why. A row the change doesn't touch is "doesn't apply".

## When the owner corrects you

Feedback that would change how the next agent works goes into the right playbook, or `docs/taste/`, in the same pull request as the fix: see [Adding feedback](docs/taste/shared.md#adding-feedback).
Do not keep it only in your own memory: the next agent may come from another company.
Keep each rule in one file only.
