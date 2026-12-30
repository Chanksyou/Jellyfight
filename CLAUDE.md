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

## Working with Claude Code, Antigravity and Codex

These are the shared project instructions for every agent, from any company; `AGENTS.md` is the
front door that directs them here. Keep project rules in this file so the agents follow
the same workflow; the owner's taste lives in the playbooks and `docs/taste/`. Shared skills live in `.claude/skills/`; each one an agent other
than Claude should find also gets a short entry in `.agents/skills/` pointing at it.

1. Check `git status` and the current branch before editing. Preserve unfinished
   work. For a new task, fetch origin and create a descriptive feature branch from
   the latest `origin/main` on a clean checkout. For a handoff, continue the named
   branch instead of starting over. **The branch prefix says who wrote it:**
   `claude/` for Claude Code, `ag/` for Antigravity, `codex/` for Codex; any other tool uses its own name.
2. Use one agent to implement and another to review code changes (Cross-review
   below says which pull requests need it). If both edit concurrently,
   use separate worktrees and branches. Never switch branches or edit the same
   working folder while another agent is working there.
3. Preview gameplay changes locally, run the checks in rule 2, and make focused
   commits. Hand off the branch name, commit, change summary, checks and results,
   and any unfinished work; chat history is not shared between tools. The pull
   request template (`.github/pull_request_template.md`) holds that hand-off.
4. Push the feature branch and open a pull request. **The owner's standing approval:**
   merge a pull request the owner asked for once the required `Game checks` pass (and
   the Review gate too, once it is required); no further yes is needed, except for what
   [waits for the owner](docs/taste/shared.md#what-merges-and-what-waits). A local push
   to `main` still needs the owner's word. Merging into `main` deploys the game to Cloudflare.
5. For a release containing code changes, run the full story suite on the final
   integration before deployment. A local push to `main` requires a clean,
   committed checkout and a full passing run on that exact commit, including any
   merge commit. GitHub merges do not run local hooks: record the required checks
   in the pull request and complete them before merging. Then update local `main`.
   The required GitHub `Game checks` result requires guards, the balance smoke check and all ten story
   shards to pass on the PR integration. Wait for it to pass; do not bypass it.
   Shards never record a local full-suite pass. Stories reset to a fixed
   seed per name; use `node tests/run.mjs --seed=N` to replay other rolls and keep
   failure screenshots/logs from the Actions artifact. The default seed's clean
   full run is what records `tests/.last-green` for the local push hook.

**Claude threads and subagents run on Opus 5.6** (`claude-opus-5-6`); only the effort changes: low for
number-only tunes, medium for standard work, high for bug fixes, Elites and Bosses.

**Red main comes first.** Before starting work, list open GitHub issues labelled `main-red`
(`.github/workflows/main-red.yml` opens one when Game checks or Number the build fails on main,
and closes it when that workflow next passes). While one is open, fix it first and merge nothing
else. If it is a flake, say so on the issue and re-run the failed jobs.

**When Game checks fail on your pull request**, read the failing job's log and replay the
failing story (`node tests/run.mjs <name>`, with `--seed=N` if the log names one) before
pushing again. After a second failure that isn't a runner flake, raise effort to high;
if that fails too, take the log and what you tried to the owner. Wait for checks through
the pull request's events rather than a timer: a green run takes about 12 minutes.

**Keep the queue moving.** The account (GitHub Pro) runs 40 check jobs at once and every Game checks run is 13,
so three runs fill it and the rest wait. Each push to a pull request cancels its run and
queues a fresh one, so run the stories you touched locally and push once a round is done, not
after every fix. When the `conflict` label or the Conflict watch comment arrives
(`.github/workflows/conflict-watch.yml`), merge `origin/main` and push at once: GitHub runs
no checks on a conflicted pull request. Every pull request gets a Cloudflare comment with a
**Preview** link to the game built from that branch; put it in your reply so the owner can
play the change before it merges.

Enable the existing pre-push hook in each fresh clone with
`git config --local core.hooksPath .githooks`. See README for test dependencies.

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
   behaviour you change. While you work, run just the stories for what you're touching. Before
   you push `main`:
   - **A code change** (anything in `src/`, `index.html`, `vendor/`, `tests/`): run them all. Every
     push to `main` goes live, and a change in one place (loading, the frame loop) breaks stories
     far from it.
   - **Only `content/` or docs**: run the stories for what you changed plus the guards
     (`node tests/run.mjs content/` and `node tests/run.mjs vocabulary/`); a `look.css` number or
     a README edit needs nothing.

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
   rewraps it, and `node tests/check.mjs` fails until it's wrapped. Run the stories (rule 2), commit to a feature branch, push the branch,
   and open a pull request. Follow the release approval and final verification
   steps above before merging into `main`. Republish the artifact only as part of
   an explicitly requested release (`docs/agents/publishing.md`).

## Next (the same pattern, not done yet)

- **Elites and the Vacuum as stacked words** (a telegraph shape + an effect per attack).

## Agent skills

### Cross-review

The other agent reviews any pull request that changes code (`src/`, `worker/`, `tests/`,
`tools/`, `.github/`, `index.html`, `vendor/`, new `content/*.kdl` entries) before it
merges; docs, notes, `look.css` numbers and number-only content tunes merge on green Game
checks alone. The "Review gate" check labels the pull request `review:claude` or
`review:antigravity` from its branch prefix and passes once it carries `reviewed`. The
reviewer follows [cross-review](.claude/skills/cross-review/SKILL.md), scores the result against its
playbook's scorecard, and never pushes to
the author's branch. A Claude author whose pull request has no review 2 hours after its
label asks the coordinator for a fresh thread that didn't write the code to stand in.
The gate's tiers are `tools/review-gate.mjs` (tested by `tests/review-gate.test.mjs`). It is
advisory (a warning) until the owner sets the repository variable `REVIEW_GATE_REQUIRED` to
`true` and adds "Review gate" to main's required checks; agents never change either.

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
