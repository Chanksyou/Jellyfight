---
name: jelly-phone-performance
description: Investigate Jelly Fight phone frame pacing, rendering cost, loading stalls, or memory growth using measured evidence. Use for performance investigations, not to claim device performance from a desktop phone viewport.
---

# Jelly Fight phone performance

Read `CLAUDE.md`. Resolve the current phone tier, frame cap, and resolution range
from `content/look.css`, `src/main.js`, and `src/pacing.js`; do not freeze a copy
of those settings in this skill. Target devices are described in the project rules.
Read the relevant portions of `docs/research/threejs-performance-and-graphics.md`
and `docs/research/iphone-and-pixel8.md` for background, treating dated research
and unverified claims as context rather than present measurements.

Start from a reported hitch, scene, or suspected regression. Record the commit,
device, browser/OS, graphics tier, viewport, pixel ratio, scenario/seed, and sample
duration where available. Separate cold loading, first use of an effect, steady
play, and sustained play. Compare matching scenarios and settings; record any
resolution changes from the governor that could disguise a slowdown.

Use the smallest relevant evidence source already available:

- `gfx.frameInfo` in `src/graphics.js` counts draw calls and triangles across
  rendering passes. `APT.renderer.info` supplies program/resource counts; inspect
  the current implementation before interpreting counters as costs or bytes.
- `src/pacing.js` explains frame caps and governor decisions. A steady low frame
  rate alone does not identify a GPU bottleneck or prove thermal throttling.
- `src/light-slots.js`, `src/batch.js`, effect pools, and the affected controller
  are places to trace shader churn, excess draws, allocations, or retained objects.
- For collision or other CPU work, capture a browser profile around a repeatable
  scenario. Discover existing profiling tools before recommending commands; a
  subsystem benchmark does not establish whole-game FPS.
- `node tests/run.mjs phone/` checks phone behavior in browser emulation. It is
  regression evidence, not a measurement on an iPhone or Pixel. The existing test
  harness uses software WebGL; identify that explicitly in any timing report.

## Measuring a phone's page without a phone

- **The bench** (`src/bench.js`, moments in `src/bench-moments.js`): `index.html?bench` for act 1,
  `?bench&act=2` (act 2 has its own page in `src/bench-moments.js`, the heaviest act on real phones at 60),
  `?bench&act=3`, `?bench&act=4`, and `?bench&act=4&scene=2` for the Encore arena. One tap on Start
  (a few minutes per act; the screen shows the time left). Each busiest moment gets a 2 s settle and 8 s of measured frames, then
  again under each switch: bloom off, pixel ratio 1.0, lamps off, AO off, Low. Then the headroom ladder
  runs on the busiest moment: pixel ratio 1.5, 2, 2.5 and 3, then 3 to 5 draws a frame, 3 s each (`LADDER`
  in `src/bench.js`). A step holds when its median frame is within 1.2 times the browser's callback interval
  and its slowest 5% within 1.5 times; the ladder stops at the first step that doesn't, and the results
  card's Headroom line names the last one that held. The bench draws its own
  frames, so the pacer and governor don't see them. Results can be copied, or sent to `perf_reports`
  (no player id, one per address every 30 s). Story pages never send.
- **Experiment switches** (`src/experiments.js`, read once at boot, never saved): `?lights=3|4|6`
  (lamp slots), `?rt=packed` (R11G11B10 buffers, `graphics.js`), `?msaa=0|2|4` (`main.js`),
  `?lite=1` (Low's plain materials on any tier), `?shine=all|none` (whether matte baked surfaces keep
  the lamps' shine maths; unset, `--baked-shine-roughness` in `content/look.css` decides). They are load-time choices, so each needs its own
  link. The bench carries them across its act links and prints them in its results.
- **The headless tool**: `node tools/perf-phone.mjs`. Useful flags: `--tiers=medium,low`,
  `--only=act1,act3,night4,arena`, `--profile` (top 30 functions and time by file),
  `--overdraw` (layers per pixel and the heaviest see-through stacks), `--json=out.json`,
  `--frames=N`, `--throttle=N` (CPU slowdown, 4 by default). A full run takes several minutes per page and tier.
  Each moment also prints a census (draws by owner, summing to the frame's draws; nodes the scene walk visits against draws;
  buffer uploads by owner), and each page ends with its load stages (see the tool's top comment).
- **Real play**: each act summary carries `details.perf` and `details.settings` (`src/field-perf.js`).
  Read them with the queries in `docs/agents/run-data.md` (D1 `jelly-fight-scores`, table `run_summaries`,
  `details.perf`). From the build that added them, `perf` also holds `work`, `workP95` (our script time),
  `raf` (browser callback interval: 33 at a 60 pick means a throttled browser), `held`, `longest`, `gaps`
  and `load` (step times, `hiddenMs`, `first`, network against cache). Phone bench reports (`perf_reports`) so far
  show GPU time "not offered" on every phone.

Everything the headless tool reports is headless Chromium with SwiftShader at 4x CPU slowdown.
Draw calls, triangles, programs, lights and uploads are real counts. Times only rank costs. Never
report a phone's frame rate, heat or GPU time from them. The bench records whether GPU time was
offered on each run (`gpuTime` in its environment: "offered" or "not offered"); check that field before reporting GPU numbers.

Budgets and rules that the code now relies on:

- `FramePacer` (`src/pacing.js`) keeps a `next` slot: a callback up to a fifth of a frame early counts, the slot then moves on by one frame (kept between 0.8 and 1 frame after now), and a slot more than a frame behind re-anchors, so a late callback never makes the next on-time one skip.
- N8AO (`vendor/n8ao.module.js`) loads lazily (`loadN8AO` in `src/graphics.js`): a phone in a baked act never fetches it, on High either (`Graphics.highAO`); a desktop's High, or an act with no bake, draws the plain scene until it lands.
- Draw calls: `night4/within-the-phone-budget-at-its-busiest` allows act 1's busiest moment plus 15
  (`ACT1_BUSIEST` in `src/stories/act4-perf.js`, a number measured once; re-measure it when act 1
  changes a lot).
- No light added or removed in play, and no shader built in play (rule 7).
- Still furniture is frozen (`src/static-batch.js`). A piece that moves after load must call
  `markMoved(o)`; the story runner fails any story that leaves a frozen piece's matrix stale.
- Furniture batches cull only when the camera moves `--batch-cull-move` or turns `--batch-cull-turn`
  (`content/look.css`). A still camera uploads nothing, so a change that needs the batches to check
  the view every frame has to trigger a cull some other way.
- Low (`src/lite-materials.js`) draws apartment pieces with plain Lambert copies and no spotlights.
  Bugs and the jelly keep their materials, which are made at spawn.
- While the frame draws (`RenderSystem.draw` in `src/systems.js`), what only a batch draws is out of the
  renderer's scene walk: leaves on the hidden layer under the furniture leave their parents' children
  (`StaticBatches.park`), and tracked roots whose every part is instanced are hidden (`Batcher.park`).
  Both are put back right after. After load, only `static-batch.js` changes an apartment mesh's layers (a change elsewhere would leave it out of the walk).
- A hidden node that is shown has its `matrixWorld` read before the render: call `updateMatrixWorld`
  first (`batch.js` `updateShown`).
- `LOOK.list` returns strings. Convert them before passing them to a number API.
- Room materials (the patch in `src/baked-ao.js`) read the numbers they share from one uniform block (`RoomShared`,
  three's `UniformsGroup`), uploaded once a render instead of on every draw. A float or vector uniform the patch's GLSL
  declares and a module's uniforms hold (`BAKED_AO`, `BAKED_LIGHT`, `AMBIENT`, `MIST`, the grain size) goes into it by
  itself; a shader wrapped on top of the patch must not declare those names again (`src/rain.js`). Story
  `engine/room-numbers-upload-once-a-frame`.
- The bugs' and the jelly's tint (`tintShader` in `src/baked-light.js`) does the same with its own block (`TintShared`, made by
  `uniformBlock` in `src/baked-ao.js` like `RoomShared`). `tintShader(sh, m)` takes the compiling material (`this` in an
  `onBeforeCompile`, never an arrow's captured material) and gives it the block, so a copy compiling through the same patch gets
  it too. three writes a member's place in its block on the uniform object, so a second block holding the same `{ value }`
  objects as `RoomShared` moves the room's numbers: the tint's block holds its own (`uniformBlock(..., own = true)`).
  No material takes both blocks: three 0.186 remembers one block binding per program. Story
  `engine/tint-numbers-upload-once-a-frame`.
- A material drawn both instanced (`src/batch.js`) and plain has three re-check its shader (`getParameters`) at every
  switch, each frame. The bugs' eye materials were this (shared with the Elites' faces): each `EYE` material now has an
  `instancedTwin`, which `Batcher.group` draws in its place, and `standOut` patches both together. A twin made with `clone()`
  must not move the game's random numbers (a material's uuid is rolled from `Math.random`; round 3's copy shifted the seeded
  rolls and so the picture): make it with `Math.random` held still, as in `src/enemies.js`.

- A screen of moving HTML costs what the browser has to blend, and nothing headless reports it as slow: `requestAnimationFrame`
  keeps its pace and the game's own frame times leave it out. Every element with a running `transform` or `opacity` animation
  is a picture of its own, blended at the screen's full sharpness and rate (up to 120 Hz), whatever the game's pixel ratio.
  Count them (DevTools protocol, `LayerTree.enable`: sum width x height over the screen's) and keep one full-screen moving
  picture, opaque. The new world's picks drew 15 screens a frame this way and dropped frames on a phone. Story `spin/wild-scene-is-light`.

For a measured comparison, report frame intervals (including slow frames),
sample count, rendering counts, or a profiler trace appropriate to the question.
Keep before/after device, seed, scene, tier, warm-up, and duration comparable.
Missing physical-device data means device performance is **not assessed**. Source
inspection can still produce a clearly labeled hypothesis and a measurement plan;
do not invent FPS, GPU time, memory savings, or a universal draw-call budget.

Return the reproduction setup, measured observations with evidence locations,
ranked bottlenecks or hypotheses, and the smallest next experiment. State how it
would confirm or reject the suspected cause. If a fix is authorized, preserve
the project's light, pooling, allocation, graphics recovery, and verification
rules; remeasure before claiming a speedup. End with unmeasured devices and risks.
