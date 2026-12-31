# Bugs, and what every enemy shares

## A bug's numbers or behaviour

`content/enemies.kdl`

Behaviour is words from `src/words.js` (`ENEMY_WORDS`)

## When bugs appear, how many, how fast

`content/waves.kdl`

## Bug models / the jelly's model

`src/critters.js` / `src/character.js`

Procedural three.js, no assets.
A bug's glow (`standOut` in `src/enemies.js`, dimmer on faces turned down: `--bug-glow`, `--bug-rim`, `--bug-glow-ground`, and `--bug-glow-scale` over every bug's own glow) and each bug's drawn size (`--bug-size-vary`, picture only, set in `Enemies.spawn`);
stories `bugs/glow-is-dimmer-underneath`, `bugs/sizes-vary-but-hitboxes-do-not`.
Each bug's very slight own shade (`--bug-tint-light`, `--bug-tint-warm`, from `e.phase`, set in `Enemies.spawn`) rides the same instanced draws: a bug material marked `userData.tint` takes per-instance colour in `src/batch.js` (opaque, no new draw;
eyes, wings and see-through parts left out);
story `bugs/each-bug-has-its-own-shade`.
Bugs show only their real modelled eyes (`eyeGroup` / `plainEyes` in `src/critters.js`;
the Hair tangle, Elites and Bosses keep the cartoon `angryEyes`), swelled through a wind-up by `eyes()` in `src/attack-motion.js` (story `motion/real-eyes-swell-through-the-build-up`)

## Bugs' shots and bodies

`src/critter-kit.js` (shared insect geometry for `src/critters.js`;
`sculpt` reshapes a painted sphere part without moving its paint, story `bugs/finer-shapes-keep-their-paint`);
`src/bug-gait.js` (leg motion, level-of-detail gated);
`src/energy-ball.js` (the stag beetle's charge shot);
`src/glow-pools.js` (the firefly's lob and the burning pool it leaves);
`src/prism-balls.js` (the butterfly's prism shot)

## How a bug's attack moves (build-up, swing, recoil)

`content/enemies.kdl` (`attack-motion`, one style per basic bug);
`src/attack-motion.js` (the attack clock and curves;
its top note says how to convert a bug);
`content/look.css` (`--bug-attack-*`)

Poses are functions of `e.atk`, never of `e.pos`;
the hit timing is fixed by `attacks/animation-never-moves-a-hit`, so a motion change never moves a hit.
No flash or colour change on an attacking bug.
Stories `motion/*` (`src/stories/bug-attack-motion.js`)

## Bug movement round furniture

Covers: the floor map, steering, and the lead of the Mantis's chase and the Dragonfly's whirlwind

`src/bug-nav.js` (`BugNav`: a 5 cm floor grid per level, flooded from the jelly;
`nav.steer` picks the way round furniture and other bugs;
knobs `SPREAD`, `AVOID`, `OPEN` there);
`STEER_EASE` and the `chase` / `whirlwind` words in `src/words.js` (`lead`);
each bug's numbers in `content/enemies.kdl`

The `chase` word reads the map, never a bug's id.
A bug alone in the open, or within 15 cm of its target, walks the exact old straight line (the attack-hit fixture depends on it).
Bugs on squares the map can't reach, and boss arena walls (not on the map), walk the straight line.
With the jelly up on furniture the flood starts on the open floor (the largest joined set of squares, `BugNav.label`), never in a sealed pocket under it such as the gap under the kitchen cabinets.
A furniture move calls `markMoved`;
once the piece stands still the map marks round it again, `MARK_WORK` squares a frame (`BugNav.remark`), so a piece that moves every frame costs one marking and never a frozen frame.
The dev panel's Bug map switch draws it.
The finished floor map and climb map are kept in IndexedDB (`src/nav-store.js`, one entry per act) and read back on the next visit;
the key is the whole text of the files the map is made with (`SOURCES` in nav-store.js: `bug-nav.js`, `bug-climb.js`, `collision.js`, the vendored three-mesh-bvh), three.js's version (the import map), the levels and every collider's triangles, transform and shown state, so changing any of them re-marks, and a deploy that changes none of them keeps the stored map (not the BUILD).
Marking code in a new file goes in `SOURCES`;
a new marking input that isn't code goes in `mapKey`.
Stories, the bench, a dev tab and the layout editor never use it.
Stories `nav/stored-map-equals-a-fresh-map`, `nav/map-key-follows-the-code-not-the-build`, `night4/a-pillow-growing-back-never-freezes-the-game`, `nav/flood-runs-off-the-frame-clock`, `nav/*`, `bugs/go-round-furniture`, `bugs/keep-apart-before-touching`, `bugs/mantis-cuts-off-a-fleeing-jelly`, `bugs/dragonfly-leads-a-moving-jelly`

## How a bug moves on its own: rhythms, facing, ants in a file, fliers circling

`content/enemies.kdl` (`chase` settings `bursts`, `go`, `rush`, `stalk`, `sway`, `side`, `hug`, `turn`, `file`, `fan`;
`hover` settings `swap`, `jerk`);
`src/words.js` (`chase`, `hover`);
`content/look.css` (`--bug-face-reach`, `--bug-face-min-speed`, `--bug-rhythm-from`)

Rhythm steps sit on top of `nav.steer`, so nothing re-rounds the map.
A bug's average speed over 10 s must equal its `speed`, and a Cockroach's burst never outruns the jelly's 0.42 m/s.
The House fly takes none of these;
`bugs/house-fly-moves-as-before` fails if its path changes.
Stories `bugs/rhythm-keeps-the-average-speed`, `bugs/cockroach-never-outruns-the-jelly`, `bugs/face-the-way-they-walk`, `bugs/ants-walk-in-a-file`, `bugs/fliers-circle-both-ways`

## Bugs that climb furniture (the Cockroach and the House spider)

`src/bug-climb.js` (`Climb`: the top of each floor's furniture, the climb links up to it, and its own flood, run only while the jelly is on a top);
the `climbs` word in `src/words.js`;
`climbs <speed>` on the Cockroach and House spider in `content/enemies.kdl`

The one value to tune is each `climbs` speed.
A climber can be hit and still hurts to touch, but can't start an attack until it is on top.
A knock off a side makes it fall;
ground-lock makes it let go.
Bugs that can't climb gather beneath, on the same flood as before.
Stories `nav/climb-links-join-floor-and-furniture`, `bugs/cockroach-climbs-after-the-jelly`, `bugs/spider-climbs-after-the-jelly`, `bugs/ground-locked-bugs-do-not-climb`, `bugs/other-bugs-gather-beneath`

## Species entrances

`src/habitats.js` stores invisible entry points on the floor map.
`content/waves.kdl` sets near, far, cover, habitat and trail for each bug.

Prefer an unseen reachable seam, cover or edge, or a clear elevated flight.
Keep wall, silk and digs-out starts.
The old band remains a fallback.
`src/critters.js` uses the notice interval for poses.
`src/sfx.js` pans the rustle.
Check `spawn/` stories and camera turns.

## Where wave bugs appear: out of view, from cover or a vent

`src/run.js` (`arriveFrom`, which spawns a bug);
`src/bug-nav.js` (`BugNav.spot`, `byCover`);
`arrive near= far= cover= vents= first-run=` in `content/waves.kdl`

A spawn is out of the camera's view and on a square the flood reaches, never a closed pocket.
It comes from cover under furniture or a vent within `cover` metres' walk, else from open floor between `near` and `far` metres;
fliers come in above the view.
The first run's first bugs, a room with no map, and boss spawns keep the old in-view rule.
A bug with the `digs-out` word (the Cicada) comes up out of open floor instead, in view or not: a mound rises and it climbs out (`src/words.js` `arrive`, called by `spawnWaves`;
its look in `buildCicada`, `--dig-out-climb`), under the floor till it is out.
Stories `spawn/bugs-arrive-from-cover-out-of-view`, `spawn/arrival-time-is-unchanged`, `spawn/falls-back-in-an-open-room`, `words/digs-out`, `words/digs-out-keeps-its-burrow-cooldown`, `bugs/cicada-digs-out`, `night4/cicada-arrives-digging-out`

## Bug timing: the attack gap, noticing, losing track and startling

`content/waves.kdl` (`attack-gap`, `notice`, `lose-track`, `startle`);
`src/words.js` (`go(c)` starts every attack, `c.wait` holds it);
`src/enemies.js` (`gapAt`, `seenWant`)

`attack-gap 0.3` holds a bug's attack start 0.3 s behind another's, and a bug the camera sees wins a tie.
Elites, Bosses and on-beat bugs (all of act 4) aren't held.
`notice` holds a new bug still for 0.3 to 0.5 s before it moves (not in a first run);
`lose-track` makes floor bugs mill about when you go up;
`startle` makes bugs near one that dies step aside (not held bugs, fliers or Elites).
Hit timing is untouched (`attacks/animation-never-moves-a-hit`).
Stories `bugs/attacks-do-not-start-together`, `bugs/attack-as-often-as-before`, `bugs/seen-bugs-attack-first`, `bugs/notice-before-chasing`, `bugs/mill-about-when-the-jelly-leaves-the-floor`, `bugs/startle-when-a-neighbour-dies`

## What an attack leaves on the ground

`src/ground-look.js` (`groundMaterial`: the shared shader for venom, coffee, blood or salt lying on the floor or the open hills;
each kind writes only its own `look`, never a Warning's shape;
`ground` lays and lifts its patches in one draw);
its colours in `look.css` by its owner;
the Veilcrane's footprint `print` in `src/veilcrane.js` (`--veilcrane-print-*`);
an Elite of the new world lays one in the warm-up through its brain's `warm(at)`;
stories `veilcrane/its-prints-are-footprints`, `floor-marks/what-lies-on-the-ground-keeps-to-its-shape`

## An Elite's attack that keeps the act's song's time

Covers: (a pattern to learn: blows on whole or half beats)

`src/on-beat.js` (`onBeat(elites)`: `Q`, s in a beat, and `first(least)`, s to the first beat at least that far off;
the attack plans its times from them once, as it starts;
`caughtUp` hurries it back onto the beat after a hit-stop, in `src/elites.js`);
how many beats each part takes is in that Elite's own block of `content/elites.kdl`

## The edge cue for a Shot from off the screen (the crescent at the screen edge)

`src/shot-cue.js` (`ShotCue`, made by `Fx` as `fx.cue`;
`fx.shot` hands it every Shot;
`main.js` gives it the jelly and walls (`watch`) and updates it after the camera);
`content/look.css` (`--shot-cue*`)

Only Shots made by `fx.shot` (aimed ones;
lobs keep their floor Warning), only while the Shot's real straight flight still reaches the jelly before its life ends with no wall between, never on the screen.
At most `--shot-cue-max`, pooled DOM arcs, transform and opacity only;
Reduce effects keeps its size, only opacity moves.
Never touches damage.
`--shot-cue: 0` turns it off.
Stories `shot-cue/*` (`src/stories/shot-cue.js`)
