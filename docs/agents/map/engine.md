# Start-up, light, camera and speed

## Start-up and the page

`src/boot.js` (sets up three.js, loads the apartment, starts the game;
the picture's size and the camera's shape come from the canvas as laid out, never the window's size, which Chrome reports stale going fullscreen: `resize`, and `camera.setViewOffset` keeps the canvas's shape, stories `phone/picture-keeps-its-shape-*`);
`src/apartment.js` (loads `assets/apartment-act<N>.glb` and `apartment.json`);
`src/config.js` (world scale in metres and shared constants);
`src/content.js` and `src/kdl.js` (read `content/*.kdl`);
`src/gl-context.js` (makes the renderer, explains a missing WebGL;
`softwareRenderer` spots a browser drawing on the processor with acceleration off, which starts on Low at `--soft-pixel-ratio`, shows the title `.soft-note` and flags `load.soft` in the run log, story `phone/software-graphics-notice-does-not-block-play`);
`src/errors.js` (shows errors on screen, for phones);
`src/fresh.js` (is this page the server's current version, by `stamp.json`;
an old one reloads once before the game starts, story `engine/old-code-reloads-into-the-new-version`;
a loading failure fetches every game file past the cache and reloads once per tab per server version, `reloadAfterFailure`, and the loading card's Reload does the same fetch, story `engine/loading-failure-reloads-fresh-once`);
`tools/stamp.mjs` (run by `wrangler.jsonc` on every deploy and preview, never locally: `index.html`'s import map names each code and content file by a hash of its contents, so a browser can't mix two versions;
code that fetches a `src/`, `vendor/` or `content/` file must ask for its address with `fileUrl` in `src/look.js`;
`tests/stamp.test.mjs` fails on a plain name);
`JF_EARLY` in `index.html` (reports a page whose modules never start, reloads once, then asks for a tap);
`src/rename.js` (moves old `jellyfight.*` saves to the new name);
`src/legacy-lighting.js` (keeps the r128-tuned light units)

## Colours, glow, night lighting, haze, bloom, camera, jelly size

Covers: each act's mood;
the soft shadows under the jelly and bugs

`content/look.css`

Read by `src/look.js` at startup.
A phone's High is Medium's single scene render with `--phone-high-msaa` edge samples and the baked corner shadows, no N8AO (`Graphics.highAO`).
On a desktop's High, N8AO reads an additive material's alpha as "this hides the corner shadow", so a soft light sets `premultipliedAlpha: true` and writes its strength as its alpha (alpha 1 draws its whole square): `soft-lights-draw-no-square` in the jungle, mire and shore stories.
High's focus blur (desktops) is `HalfResDofPass` in `src/graphics.js`: the background softens, what's nearer the camera than the jelly takes only `--dof-near` of its blur.
An act's own mood is `--<name>-act<n>` over `--<name>` for `night-fill`, `night-sky`, `haze`, `haze-color` and the colour grade `grade-gain`, `grade-lift`, `grade-sat`, and the jungle's film look `grade-split`, `grade-shadow`, `grade-highlight` (a split tone that leaves strong colours their hue),
`grade-grain` (moving grain) and `dof-far`, `dof-far-ramp`, `dof-far-blur` (High's blur only that far past the jelly;
0: the apartment's from the jelly back) (`src/main.js`;
the grade is `GRADE` in `src/graphics.js`'s output pass, Medium and High;
stories `jungle/grade-is-its-own`, `acts/the-jungle-grade-stays-in-the-jungle`).
Shadows: `--jelly-shadow*`, `--bug-shadow*`, `--elite-shadow*`, `--shadow-*` (`ShadowSystem` in `src/systems.js`, everyone's in one instanced draw;
each shape is its model seen from above, drawn at load into `src/shadow-shapes.js`'s picture;
in the new world a bug throws its own outline along the land's light instead: `src/shadow-casts.js`, `--shadow-cast*`;
an Elite there throws its real outline, live: `src/elite-casts.js`, `--shadow-elite*` (its opaque shader parts, drawn again from the light's side; `userData.noShadow` on a mesh leaves it out);
a bending body lists `shadowLinks` next to its builder;
the shader reads the baked light grid (`GRID_GLSL`) and act 4's sun line to lean, stretch and darken each one, the far half only, so the darkest part stays under the creature;
stories `engine/*shadow*`, `night4/shadows-*` in `src/stories/shadow-light.js`) A land's contrast (`--grade-darks-<land>`, `--grade-mids-<land>`) is written into three's tone mapping by `gradeContrast` in `src/graphics.js`, so Low, which has no output pass, draws it too;
the rest of the grade is Medium's and High's.

## Frame-rate cap, pixel ratio range, lamps lit at once on phones

`content/look.css` (`--phone-fps`, `--*-pixel-ratio`, `--phone-lights`)

Logic in `src/pacing.js` and `src/light-slots.js`;
graphics-reset recovery in `src/gpu-recovery.js`

## Phone performance measurements

Covers: the bench (its acts 1 to 4 and the Encore pages, the headroom ladder), its moments, the experiment switches, the headless `perf-phone` tool, and what real phones send (`perf` keys in `docs/agents/run-data.md`)

`src/bench.js` (`LADDER`),
`src/bench-moments.js` (a moment is one entry in `MOMENTS`;
act 2's page is `PAGES.act2`),
`src/experiments.js` (`?lights`, `?rt=packed`, `?msaa`, `?lite=1`, `?shimmer=1`, `?drop=1`, `?shine=all|none`),
`tools/perf-phone.mjs`,
`src/field-perf.js` (a new cause for a long frame: a word in `CAUSES` and a `moment` on the bus),
`src/overdraw.js`

Headless numbers are counts and rankings, never a phone's frame rate.
Read [Jelly phone performance](../../../.claude/skills/jelly-phone-performance/SKILL.md) first.
Stories `bench/*`, `night4/within-the-phone-budget-at-its-busiest`

## How sharp the picture is drawn while playing

Covers: the governor's pixel ratio, and how a phone changes it without making new buffers

`src/pacing.js` (`FrameGovernor`, `DRAWN.part`),
`src/graphics.js` (`setRatio`, `cornerOf`), look.css `--phone-pixel-ratio`, `--min-pixel-ratio`

Change it with `gfx.setRatio(ratio, top)` and read it with `gfx.drawnRatio`: the canvas's own ratio can be higher.
A pass that reads a play buffer reads its corner (`part`, `last`);
point sprites sized in pixels multiply by `DRAWN.part`.
While frames run long, `askGpu` in `src/main.js` asks the graphics chip (a WebGL fence) whether it had the frame drawn early: if so the browser holds the pace (Chrome's Energy Saver, iPhone Low Power Mode) and the sharpness stays.
A chip that can't say gets the old test: fewer pixels for about 2 s, undone if frames got no faster.
Stories `engine/a-long-frame-asks-the-graphics-chip`, `engine/a-phone-changes-sharpness-without-new-buffers`, `engine/governor-*`

## The loading warm-up

Covers: shaders built, textures and meshes uploaded, and the whole room drawn once so nothing in play is drawn for the first time (a vent ride, a turn of the camera)

`src/main.js`: `warmUp` (at load),
`prepareGraphics` (the shaders, into a 4 by 4 stand-in),
`uploadAll` (every texture up, then the whole room, culling off and every furniture batch shown via `statics.showAll()` in `src/static-batch.js`, drawn into a 4 by 4 corner of the buffer play really draws into: `gfx.sceneTarget()` in `src/graphics.js`, the screen on Low),
`retier` and `gfx.onRewarm` (a graphics tier switch),
`loadRooms` (a later act's rooms).
The experiment `?soon=1` (`src/experiments.js`): the loading screen builds only what the title shows (`prepareGraphics(…, true)`), and `src/warm-later.js` (`WarmLater`, `GAME.later`) builds and draws the rest of the shelf while the game stands still;
`GAME.frame` holds a run's first moving frame under "Getting ready…" until it is done.
The start split (`splitSoon` in `src/experiments.js`, Dec 18) turns it on for half of the browsers that didn't choose, to measure it on real phones;
test pages and other program-driven browsers (`navigator.webdriver`) never split

A GPU readies each kind of surface per kind of buffer (its format and smoothing), so the room is drawn into play's own buffer, not a stand-in.
Stories `*/vent-rides-draw-nothing-new` and `vents/rides-draw-nothing-new` (a ride draws no kind of furniture surface the warm-up didn't),
`warm/*` (`warm/soon-builds-the-rest-while-the-game-stands-still` for `?soon=1`, `warm/start-split-keeps-each-browser-on-one-side` for the split),
`phone/loading-bar-creeps-and-never-goes-back` (the loading screen: bar, first-visit line, controls picture).
Probe: `/mnt/project-files/vent-ride/`

## Furniture batch culling, the frozen apartment, the minimap's redraw rate

`content/look.css` (`--batch-cull-move`, `--batch-cull-turn`, `--map-fps`, `--map-max-dpr`);
`src/static-batch.js` (`freeze`, `markMoved`, `cull`);
`src/hud.js` (`mapDue`)

A piece that moves after load calls `markMoved`.
Stories `engine/batches-cull-off-the-frame-clock`, `engine/still-furniture-skips-matrix-updates`, `hud/minimap-redraws-on-its-own-clock`

## Low graphics' plain materials and the fill light that replaces the spotlights

`src/lite-materials.js`;
`content/look.css` (`--lite-fill`)

Apartment pieces only.
Bugs and the jelly keep their materials, which are made at spawn.
Story `engine/low-draws-plain-materials`

## How the camera keeps inside the walls

Covers: (how close it stays, how fast it comes back), which pieces seal the rooms

`content/look.css` (`--camera-clear-*`),
`src/camera.js` (`clearTo`: what is in the way now;
`lookAhead`: what the turn and the jelly's motion are about to put there, so it glides in at up to `--camera-clear-speed`;
only a wall reached sooner than that moves it at once: on a hard flick the lens may pass through a kitchen counter for about 0.1 s rather than jump;
`clearBacks`: with the jelly's back to a door or in a corner the lens comes out behind the leaf or the next wall, so a piece of the shell isn't drawn while its back is between the lens and the jelly, `StaticBatches.conceal`;
on open hills (`stage.hills`: the jungle and the Sourmere) `overHills` instead tilts the view steeper, over the land, its Heartroots and its stones, and never lets the lens under them);
`userData.structural` is set when the apartment is baked (`tools/apartment-source.html`,
`tools/exporter.js`) and never fades

Re-bake with `node tools/export.mjs` (restore `assets/apartment.json` if only a flickering lamp's intensity changed), then `node tools/bake-ao.mjs`.
Stories `camera/stays-inside-the-shell`, `camera/shell-never-fades`, `camera/glides-in-before-a-wall` (and act 2's and 3's),
`camera/sees-past-a-door-it-is-behind` (and act 2's),
`camera/sees-the-jelly-in-a-corner` (and act 2's and 3's),
`jungle/the-camera-stays-out-of-the-ground` and `mire/the-camera-stays-out-of-the-ground`.
A gap the jelly fits into but the camera can't follow (under the kitchen cabinets, under the bed) is closed with a low block in the stage's `walls` (`src/stage1.js`, act 4 shares it;
`src/stage3.js`): under 20 cm tall or over 10 cm thick, it draws no force field, and the bake doesn't read it.
Stories `camera/kitchen-toe-kick-is-closed`, `night4/kitchen-toe-kick-is-closed`, `act3/nothing-under-the-bed*` (`keptOut` in `src/stories/kit.js`)
