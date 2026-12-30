# Jelly Run: how to change this game

@AGENTS.md

A jellyfish roguelike in a real-scale 3D apartment. Three.js, plain ES modules, no build step.
Players are on phones (iPhone 13+ in Safari, Pixel 8+ in Chrome) as much as desktops.

The game is meant to be changed by short requests to agents that have never seen it. That
works because every kind of change has **one home**, things are described in **plain-text
content** with a small **vocabulary**, and **stories** prove behaviour. Keep it that way.

**Start at [AGENTS.md](AGENTS.md):** it sends each kind of task to its playbook (what the owner
requires, what the result is judged on, how it's reviewed). This file holds the rules every task shares.

Descriptions (Treasures, Attack upgrades, evolutions, jelly types, cards, tips) follow [Writing descriptions](docs/agents/descriptions.md): trigger, effect, cost, in the GLOSSARY's words.

Words: `GLOSSARY.md` is the game's vocabulary (Health, XP, Treasure, Element, Elite…), the same in player text, code and content. The story `vocabulary/no-retired-words` fails if player text uses a word it lists under _Avoid_.

## Ponytail methods

Use [Ponytail](https://github.com/dietrichgebert/ponytail) in **full** mode by
default for coding, debugging, refactoring, dependency choices, and reviews.
Before that work, read and apply `.claude/skills/ponytail/SKILL.md`; for reviews,
also read `.claude/skills/ponytail-review/SKILL.md`. These checked-in skills serve
both Codex and Claude Code; no separate plugin installation is required to follow them.
Read the affected flow and callers, reuse existing code and platform features,
and make the smallest complete change. Preserve validation, error handling,
security, accessibility, and the project's required checks. End work reports with
what was skipped or not checked and any material risk. Follow a different mode
when the owner requests it.

## The workflow

Every change by every agent (Claude Code, Codex, Antigravity) takes these seven steps in order.
**Each step ends in a gate: don't start the next step until it is true.** These are the shared project instructions;
`AGENTS.md` is the front door, the owner's taste lives in the playbooks and `docs/taste/`. Shared skills live in
`.claude/skills/`; each one an agent other than Claude should find also gets a short entry in `.agents/skills/` pointing at it.

**First pick the lane**, the lowest row that fits. Claude threads and subagents always run on Opus 5.6 (`claude-opus-5-6`); only the effort changes.

| Lane | What | Effort | Before you build | Before it merges |
|---|---|---|---|---|
| **Tune** | Numbers in `content/`, `look.css`, a baked layout, docs (a number in `src/` is a Change) | low (docs agents read: medium) | Nothing | Green Game checks |
| **Change** | Anything else that isn't below | medium; high on a Boss or Elite | Nothing | Scorecard, green Game checks, and from 100 lines of code a [cross-review](#cross-review) |
| **Fix** | Something is broken | high | A story that fails because of it | The same |
| **New** | A new act, Boss, Elite or system, or a redesigned screen | high for a Boss or Elite, else medium | A short concept and the owner's go | The same, and the owner's first look at a Boss, Elite or act |

1. **Start.** Look at `git status`, the open `main-red` issues and the open pull requests. Keep unfinished work; for a handoff,
   continue the named branch. Otherwise branch from the latest `origin/main`; **the prefix says who wrote it:** `claude/`, `ag/` (Antigravity),
   `codex/`, any other tool its own name. Never work in a folder or on a branch another agent is using: take a separate worktree.
   *Gate: main isn't red (else [fix it first](#when-something-goes-wrong)), and no open pull request already does this work (else continue that one).*
2. **Read** the playbook AGENTS.md names, the two taste files, then only the map sections a search for the request's words finds.
   Open longer guides at the part you are changing. *Gate: you can write the request, your reading of it and its lane in one line.*
3. **Build** in one thread; split work between parallel agents, each in its own worktree, only when the pieces are big and touch different files. Make the smallest complete change, with its story and, for a game change, its `changes/` note. *Gate: the story passes, and fails without the change.
   A Tune needs only what its playbook lists; docs, tools and `look.css` numbers need no story.*
4. **Look** at it in real play, if players could see or hear it, and fill in the playbook's scorecard. Fix every fail now, all in one round. *Gate: no row fails; what you couldn't check says so.*
5. **Check:** commit, then `node tools/ready.mjs`. It finds conflicts, a missing note, open pull requests on the same files, and
   plays the guards and the stories nearest your change, in a few minutes. *Gate: it prints `Ready`.*
6. **Push once** and open the pull request with the template filled in, the `Ready` line included. Give the owner the link and the Preview link, so they can play it before it merges.
   Start the cross-review now if it needs one, so it runs beside the checks. Wait for events; don't poll. Read all the feedback, fix it in one round, run step 5 again, push once. *Gate: `Game checks` pass, and the lane's review.*
7. **Land it.** Whoever opened a pull request merges it: green and left open is unfinished work. If you must stop, write in the pull request what is
   left and who has it. *Gate: merged, and the owner told in a few lines: what changed in play and what wasn't checked.*

**The owner's standing approval:** merge a pull request the owner asked for once the required `Game checks` pass (and
the Review gate too, once it is required); no further yes is needed, except for what
[waits for the owner](docs/taste/shared.md#what-merges-and-what-waits). Merging into `main` deploys the game to Cloudflare.
A local push to `main` still needs the owner's word, a clean checkout and a full passing run on that exact commit.

### When something goes wrong

- **Red main comes first.** `.github/workflows/main-red.yml` opens a `main-red` issue when Game checks or Number the build fails on main,
  and closes it when that workflow next passes. While one is open, fix it and merge nothing else. If it is a flake, say so on the issue and re-run the failed jobs.
- **Game checks fail on your pull request:** read the failing lines of that job's log, replay the story (`node tests/run.mjs <name>`, with `--seed=N` if the
  log names one) and fix the cause. After a second failure that isn't a runner flake, raise effort to high; after a third, stop and take the log and what you tried to the owner.
- **The `conflict` label or the Conflict watch comment** (`.github/workflows/conflict-watch.yml`): merge `origin/main` and push at once, without step 5 unless you had to resolve code by hand. GitHub runs no checks on a conflicted pull request.
- **Don't push while checks run** unless you know they will fail: each push cancels the run and starts its 16 jobs again. The account runs 40 at once, so a third run has to wait for some of its jobs.

### What the checks are

Game checks need the guards, the balance smoke check and all thirteen story shards to pass on the pull request merged with main; a green run takes about 15 minutes. Don't bypass them.
GitHub merges don't run local hooks. Shards never record a local full-suite pass; the default seed's clean full run records `tests/.last-green` for the
pre-push hook. Stories reset to a fixed seed per name; `--seed=N` replays other rolls, and failure screenshots and logs are in the run's artifact.
Every pull request gets a Cloudflare comment with a **Preview** link to the game built from that branch.
Enable the pre-push hook in each fresh clone with `git config --local core.hooksPath .githooks`. See README for test dependencies.

## Where each kind of change lives

For any change to an attack, projectile, hit effect, or combat feedback (the jelly's,
an Elite's, or the Vacuum's), read and follow [Attack Feel](docs/agents/attack-feel.md):
the seven-phase chain every attack completes, its laws, and the nine-question audit to
report before calling the work done (the reasoning is in
[The Feel of Impact](docs/agents/attack-effects-foundation.md)). For the jelly's own
attacks, also follow [Designing the jelly's attacks](docs/agents/jelly-attack-design.md),
which applies the chain to identity, upgrades, readability, mobile performance, and
verification across all player attack families.

**The map is [Where each kind of change lives](docs/agents/where-things-live.md).** Search its
area files in `docs/agents/map/` for what you're changing (vents, Treasures, the Encore, shadows, mist, sounds…) before editing:
each section names the files, the `look.css` names, the tools to re-run and the stories that guard it.
A new file or system gets its section there in the same pull request, one fact per line (`node tools/one-sentence.mjs` wraps it; `node tests/check.mjs` fails
while a `src/*.js` file is named nowhere in `CLAUDE.md` or `docs/agents/`).

The everyday homes: a bug's numbers or behaviour `content/enemies.kdl` (words in `src/words.js`);
waves `content/waves.kdl`; Treasures `content/treasures.kdl`; Attack upgrades `content/upgrades.kdl`;
evolutions `content/evolutions.kdl`; jelly types `content/jellies.kdl`; look values `content/look.css`;
player stats and level-up cards `src/stats.js`; Elites `src/elites.js`; the Vacuum `src/vacuum.js`;
stages `src/stage1.js` to `src/stage4.js`.

## Rules

1. **New behaviour = a new word, not a special case.** If a bug or a treasure needs to do
   something no word can say, add a small word to `src/words.js` (one job, a one-line `doc`,
   named args/props), use it in the `.kdl`, and add a story that proves it (`words/<name>` for
   bug words, `treasures/<name>` for treasure words). Never branch on an id in code
   (`if (e.type === 'roach')`, `owned.has('candle')`). If existing words can say it, use them:
   a new treasure is often just a new combination, e.g. `every 3 { ring 0.1 freeze=1 }`.
2. **Prove it with a story.** `src/stories/<area>.js` hold named situations in the real game (shared
   helpers in `src/stories/kit.js`; `src/stories.js` loads the areas in order); each
   `play()` steps the game and asserts what should happen. Add or update a story for every
   behaviour you change. While you work, run just the stories for what you're touching;
   `node tools/ready.mjs` picks the nearest ones before a push, and Game checks play them all,
   because a change in one place (loading, the frame loop) breaks stories far from it.

   ```
   cd tests && npm install && npx playwright install chromium   # once
   node tests/run.mjs            # everything
   node tests/run.mjs elites     # just stories whose name contains "elites"
   node tests/run.mjs --changed --seeds=10   # the stories you added or edited, on ten seeds in shuffled orders
   # a story with `act: 2` (act2/... in src/stories/act2.js) plays in a second page opened on act 2;
   # one with `phone: true` (phone/...) in a page that looks like a phone
   ```

   A story that reads pixels back (`readPixels`, `changedPixels`) takes `readback: true` so `tests/run.mjs` plays it first: drawing is queued for the software GPU, and a read waits for every frame drawn before it (minutes, late in a page). The room's draw calls are skipped in every other story, at a quarter of the picture's pixel ratio (`--small=`; three.js still builds shaders and counts draws; `SKIP_DRAWS` in `tests/run.mjs`), because that queued drawing was most of a slow shard; one that reads the picture without the flag fails and says so. A story over 4 minutes (`--story-timeout=SECONDS`) is stopped, fails, and the rest play on a fresh page.

   A story must pass on every roll and after any other story, or it turns main red later for someone else's change. `--seeds` finds the ones that don't,
   and CI runs `--changed --seeds=10` on every pull request. Measure something steadier (more samples, a set moment of the land's clock) rather than widening a limit;
   if you do move a limit, break the behaviour on purpose and see the story fail.

   `node tests/check.mjs` is the fast check (modules parse, guard stories pass); the pre-push hook
   (`.githooks/pre-push`) runs it on every push and refuses a push to `main` whose commit hasn't
   passed a full run. The session start hook sets up three.js and the hooks in cloud sessions.
3. **Attacks speak one visual language** (`src/vfx.js`, think Returnal): hostile is hot and
   saturated, one `--hostile-*` colour per source; friendly is cool (`--friendly`); they never
   share a colour. Elite and Boss attacks take up 3D space (`docs/adr/0001-warnings-show-volume.md`):
   each is a **Blast** (hits anything of the jelly inside a sphere round where it goes off, half a
   sphere on a surface, a whole one in mid-air: `blastHits(centre, r, player.position, cfg)`), a
   **Shot** (aimed in 3D at the jelly, in the air or on the ground: `fx.orb(colour)` + `fx.orbTick`
   each frame + `fx.free`), or a lane or cone with a real height. A **Warning** is a floor shape (a
   `TeleMaterial`: circle / wedge / strip) in the source's colour, a thin outline with a nearly clear inside, filling to the moment of the hit.
   Warnings are drawn flat (`docs/adr/0004-warnings-are-flat.md`): still make the volume of the space
   the attack will fill (`fx.volume(colour, kind, pos, r)`, a `VolumeMaterial`; a new kind is one
   entry in vfx.js's `VOLUME`), set its `progress` with the floor shape's and remove them together,
   but it is hidden (`--warning-volume-show: 0`). A hit landing is `fx.impact`. Don't add plain grey or brown attacks.
4. **Look values go in `content/look.css`**, not literals in code. Read them with
   `LOOK.num(name, fallback)` / `LOOK.color(...)` / `LOOK.list(...)`.
5. **Don't quietly re-balance.** If a change could make the game harder or easier, say so in one line and offer, at most
   once per plan, to run the balance bot (**ask the owner first, never run it unasked**; it takes about 15 minutes) before and after (`node tests/balance.mjs 5 --styles=ranged --act-only`: an autopilot plays whole nights
   and reports how long it lasted, its level and kills, and which sources took its Health),
   say what moved with matching seeds and settings (see [Balance tools](docs/agents/balance-tools.md); `tests/balance-baseline.txt` is historical),
   and name the one value to change. Don't tweak content
   numbers to make a test pass.
6. **Look at it.** `index.html?story=<name>` opens a story live (phone or desktop);
   `index.html?stories` lists them. Screenshots of real play beat reasoning about shaders.
   Look before the owner does, beside the best approved work of its kind, and show a clip of real play for anything that moves.
7. **Phones first.** Phones start on graphics `medium` (bloom and baked corner shadows; the player can pick Low, with no bloom, or High, the same with smoother edges), only the chosen tier's shaders are built at startup (`prepareGraphics` in `src/main.js`; switching tier rebuilds behind the menu),
   and the frame governor trades sharpness for smoothness (`src/pacing.js`). Never add or remove a light during play (a new light count rebuilds
   every shader and stalls a phone); a new lamp is a `userData.lamp` point light that `src/light-slots.js` shares. Keep draw
   calls low: small moving things are instanced through `src/batch.js` (`batcher.track(mesh)`);
   hot loops reuse vectors instead of allocating (`world.cast` allocates nothing on a miss).
8. **Systems talk through the event bus** (`src/events.js`): `damage_taken`, `status_applied`,
   `knockback`, `enemy_killed`… Don't write another system's data directly.
9. **Ship through a reviewed pull request:** for game changes, add a note
   `changes/<branch>.md` with a `Short:` line (one sentence for players) and the changelog entry, without a version number
   (`changes/README.md`). Never edit `BUILD` in `src/main.js` or the changelog's `vN …` lines:
   after the merge, the "Number the build" workflow gives each note the next BUILD,
   moves it into `CHANGELOG.md` and `src/versions.js` and commits that to main, so parallel pull requests never
   collide on a number. Documentation-only changes need no note. `README.md` keeps one sentence per line
   (renders the same; edits to different sentences then never conflict): `node tools/one-sentence.mjs`
   rewraps it, and `node tests/check.mjs` fails until it's wrapped. Then take [the workflow](#the-workflow)'s last three steps.
   Republish the artifact only as part of an explicitly requested release (`docs/agents/publishing.md`).

## Next (the same pattern, not done yet)

- **Elites and the Vacuum as stacked words** (a telegraph shape + an effect per attack).

## Agent skills

### Cross-review

A fresh agent that didn't write the change reviews every pull request with 100 or more changed lines (added and
removed) in code: `src/`, `worker/`, `tests/`, `tools/`, `.github/`, `index.html`, `vendor/`, new `content/*.kdl` entries.
Everything else merges on green Game checks alone. The author starts it as soon as the pull request is open, so it runs beside the checks:
in Claude Code a new subagent, never a fork, on Opus 5.6 at the lane's effort, given the pull request and
[cross-review](.claude/skills/cross-review/SKILL.md) but not your conclusions. A tool that can't start one asks the owner for a Claude review.
The reviewer scores the result against the playbook's scorecard and never pushes to the author's branch.
The "Review gate" check labels the pull request `review:claude` and passes once it carries `reviewed`.
Its tiers are `tools/review-gate.mjs` (tested by `tests/review-gate.test.mjs`). It blocks the merge once the owner has set
the repository variable `REVIEW_GATE_REQUIRED` to `true` and added "Review gate" to main's required checks; agents never change either.

### Game toolkit

For combat design/feel reviews, phone performance investigations, and playtest
analysis, use the focused [game toolkit](docs/agents/game-toolkit.md). Shared
workflows live in `.claude/skills/jelly-*/SKILL.md`; `.agents/skills/` provides
discovery entries for Antigravity and Codex. Load only the workflow relevant to the request.

### Motion design

For any UI animation, transition or micro-interaction, follow `.claude/skills/motion-design/SKILL.md`
(LottieFiles, MIT; Codex entry in `.agents/skills/motion-design`). Use the `--ui-fast/mid/slow` and
`--ui-ease-*` tokens in `content/look.css`, animate only `transform` and `opacity` on phones, and keep
Reduce effects (`body.calm`, OS reduced motion) to fades.

### Issue tracker

GitHub Issues on `Chanksyou/Jellyfight` (cloud sessions have only `gh api`, not `gh issue` or `gh pr`). See `docs/agents/issue-tracker.md`.

### Triage labels

The five defaults: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root, created when first needed. See `docs/agents/domain.md`.
