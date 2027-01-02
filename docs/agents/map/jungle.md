# The Living Jungle (act 1 of the new world)

## The test jungle

Covers: (`?jungle=1`, or `?jungle=7` for always number 7): random hills, glowing plants and animals in place of act 1's apartment;
what's in its stage, and its stories (each part has its own `The test jungle's …` row below)

`src/jungle.js` (puts it together;
what sets off what);
the switch in `src/experiments.js`, the branch in `src/boot.js`

Off for players.
Its stage has `test: true` (every run a dev run),
`openEnd: true` (no Boss),
`bed` and `hears` (its own sound: `BEDS.jungle` in `src/ambience.js`),
`elites` (its own Veilcrane, Loomwalker and Lampback on the three high grounds, each with its own row below),
`wading` (in the river: the jelly is slowed by `wade` in `src/config.js`),
`ground` (a hilly floor for `src/bug-nav.js`,
`src/habitats.js` and, through `hills` in `src/vfx.js`, floor Warnings) and `exits`.
Stories: `src/stories/jungle.js` and `src/stories/jungle-climbing.js`, with `jungle: true` (played on jungle 7 on a phone page).
Act 1's apartment and act 4 don't load any of it

## The test jungle's land

Covers: the hills, the three high grounds and the roads to them, the cliffs, the worn trails, the ground close up, the edge of the map, how steep the jelly can climb

`src/jungle-land.js` (the hills, the three high grounds and the roads to them, the river's bed, the cliffs too tall to jump, the check that every spot can be walked to, and where the worn trails run),
`src/jungle-trails.js` (how a trail is worn into the ground and what lies along it),
`src/jungle-floor.js` (the pile of moss and the small things lying on the ground close to the jelly, in a window that travels with it;
`layers`: how many skins the moss is drawn in, one fewer with the scans, because each reads them),
`LIES` in `src/jungle-shader.js` (how the moss lies, in clumps with bare earth between, read from a photo scan of a forest floor by the ground and by that pile alike;
`--jungle-lie*` in `content/look.css`, story `jungle/the-moss-lies-in-clumps`),
`src/jungle-rim.js` (the edge of the map: the giant roots over the wall of rock that `src/jungle-land.js` stands up at `PLAY`, how they come down, fork and are drawn finely only near the jelly, their skin `rootSkin`: `--jungle-rim-sap` is the light in its cracks;
the Sourmere's bank is held by the same roots),
`src/jungle-wood.js` (the one bark every root of the new world wears, `woodAt`: plates, cracks, lichen, moss and where the sap shows),
`src/jungle-afar.js` (the ground and its litter from `AFAR` on, drawn as one simple mesh a plot;
the plants give way to the rest of the picture by `PICTURE` in `src/jungle.js`, and the corners are thinned by `thin` in `src/jungle-plants.js`),
`src/jungle-textures.js` (the ground, rock and bark close up: moss sprigs, crumbs, cracks and fibre, how strong they are: `--jungle-detail-*`;
the moss is drawn at load, the soil, rock and bark are photo scans,
`assets/textures/land-scans.webp`, made by `tools/land-scans.py`;
the Sourmere wears the same;
`?scans=0` shows the drawn ones;
story `jungle/scans-take-the-drawn-ground's-place`;
the Paleshore's salt and the Morrowstrand's sand and rocks wear scans of their own over what their shaders draw: `SCANS`, `GRIT` and `gritOn`, `shore-scans.webp`, `coast-scans.webp`, look.css `--shore-grit`, `--coast-grit`;
stories `shore/` and `coast/its-ground-is-photo-scanned`, `jungle/a-slow-network-does-not-hold-the-scans`)

How steep the jelly can climb is `maxSlope` in `src/config.js` (`footing` in `src/player.js`;
only where `player.hills` is set;
`FOOTING` in `src/jungle-land.js` keeps the ways round and the trails under it).
How bugs climb it is `src/bug-crawl.js` (its own row below)

## The test jungle's water: the river, the pools, the falls and the banks

`src/jungle-river.js` (the river's water: depth, colour, foam),
`src/jungle-current.js` (`currentOf`: which way it runs at every spot and where its foam goes, worked out with the map: fast in the narrows and outside a bend, eddies where the banks open, round stones, `OPENS`, `LASTS`;
the bog's stream and the coast's creek have it too;
story `jungle/the-river-flows-round-its-edges`),
`src/jungle-water.js` (the waves anything makes in water, the water shader the river and the pools share, and the pools: their hollows, light and floating leaves),
`src/jungle-falls.js` (where it goes over an edge: one layered sheet from lip to pool over any ledge, its foam and mist),
`src/jungle-bank.js` (the river's banks: turf undercut on the outside of a bend, gravel on the inside, their roots and stones, and the Siltlings' chimneys;
which bank is which is `cut` in `src/jungle-land.js` `carve`)

Wading slows the jelly by `wade` in `src/config.js`

## The test jungle's plants, trees and the Weave

`src/jungle-plants.js` (`PLANTS`: a new plant is one entry;
`REGIONS`: what grows best in each corner, and the colour it lends),
`src/jungle-pictures.js` (`Pictures`: from `--jungle-picture-from` on the jungle's plants are flat pictures, drawn at load by the plants' own shaders and all one draw, on a phone and on Medium;
a new plant gets its picture by itself;
story `jungle/far-plants-are-pictures`),
`src/jungle-company.js` (`COMPANY`: which plants stand together: each kind's layer, how wide its colonies are and what ground, water, rock or taller plant it keeps to;
how much grows stays `many` and `where` in `PLANTS`;
story `jungle/plants-keep-company`),
`src/jungle-grove.js` (the far forest past the edge: giant trunks, their limbs, brackets and lianas;
and the canopy over the land, a mesh of its own drawn only when a view looks up: great boughs, leafy sprays, and the roof behind them with the night sky in its gaps (`ROOF`, `nightAt`);
`forest` draws the picture its ferns and farthest trees are cut from, `leaves` the canopy's;
stories `jungle/the-far-grove-stands-past-the-edge`, `jungle/leaves-close-over-the-land`),
`src/jungle-weave.js` (the Weave: the map of glow, nectar, fear and footprints everything reads and writes);
the skins of plants and animals close up are `SKINS` in `src/jungle-shader.js` (one picture, a layer each), and a kind's `scan: [coloured parts, pale parts]` puts it in photo-scanned ones where the land's scans are loaded, in the colours of its `scanTint` if it has one (the Puffcap, and the Mossback in `src/jungle-animals.js`;
made by `scannedSkins` in `src/jungle-textures.js` from the ground's own scans, so nothing more is downloaded;
story `jungle/a-scanned-skin-costs-no-shape`)

## The test jungle's light, wind and rain: moonbeams, the shower, gusts, colours

`src/jungle-beams.js` (one or two broad, faint shafts of moonlight from above the view to the brightest moonlit patches near the jelly, with dust in them;
one draw, Medium and High only: `--jungle-beam*`),
`src/jungle-rain.js` (a shower that crosses on the wind every few minutes: `rainAt(p)` and `wetAt(p)` in the shaders, the drops and their rings in one draw, and what it wakes in `showered` in `src/jungle.js`;
`--jungle-rain*`;
stories hold it off,
`src/stories/kit.js`),
`src/jungle-wind.js` (the one wind: its gusts slide downwind over the noise picture;
plants, spores and mist read `wind(p)` in their shaders, Glimmers, Skeins and the canopy's rustle read `at(x, z)`;
`--jungle-wind*`),
`src/jungle-shader.js`;
`content/look.css` (`--jungle-*`, `--haze-jungle`)

## The test jungle's Elderbell and how a run opens

`src/jungle-elder.js` (the Elderbell, the glowing jellyfish in the middle, and its three roots),
`src/jungle-birth.js` (how a run opens: the Elderbell lets the jelly go, a ball of light (`Ball`, `--birth-ball*`) that fades into it on the way down;
it is never the lobe of its heart the last run fell from, which hangs dark until the page is reloaded: `fallFrom` in `src/deaths.js`, `--jungle-elder-spent`, story `wild/the-one-you-fell-from-hangs-dark`;
drawn in place of the run by `stepOpening` in `src/main.js`)

## The test jungle's animals and the bugs' corruption

`src/jungle-animals.js` (`KINDS`: a new animal;
one that steps has `walks: true` and says in `a.walk` where each foot is, drawn by `aWalk` in `src/jungle-shader.js`;
story `jungle/small-walkers-plant-their-feet`),
`src/enemies.js` (`CORRUPT_LOOK`: the six ways the streaks of a bug's corruption lie, dealt out in turn by `spawn`),
`src/systems.js` (the dark shadow under each bug, with only a breath of the corruption's colour: `--jungle-corrupt-shadow`, and `--new-world-bug-shadow*`;
stories `<land>/bugs-stand-on-dark-shadows`),
`src/shadow-casts.js` (that shadow's shape in all four lands: the bug's own outline thrown along the land's light, drawn at load from 32 sides, `--shadow-cast*`;
stories `<land>/bugs-cast-their-own-outline`)

The bugs' corruption is `corruption` in `src/vfx.js` (glowing streaks over their own colors: `standOut` in `src/enemies.js`), the Weave's `fear` (the ground and plants round them: `src/jungle-shader.js`) and `--jungle-corrupt*`

To make a bug easier to find, light it more in its own colours (`--jungle-bug-own`, and `--mire-`, `--shore-`, `--coast-bug-own`: `uOwn` in `standOut`), not with more corruption: the owner asked for that (Dec 31).

## The jungle's own bugs

Covers: the Tiger beetle, Leafcutter ant, Vampire moth and Peacock katydid that stand in for the Cockroach, Ant, Mosquito and Spotted lanternfly

`src/jungle-bugs.js` (bodies and motion;
loaded only in the jungle, by `bugs()` in `src/jungle.js`;
`src/native-kit.js` = the parts it shares with the Sourmere's),
`bug … in="jungle"` in `content/worlds/wild.kdl` (name, body, death tip)

The ids stay `roach`, `ants`, `mosquito`, `lanternfly`, so every number, attack and Warning is `content/enemies.kdl`'s.
A body can bring what it throws (`userData.throws`) and its own cues (`sounds`).
Look: `--leaf-colors`, `--leaf-edge`, `--leaf-burn` (the leaf is painted by `paintLeaf`),
`--moth-size`, `--guts-<model>`.
Stories: `jungle/its-own-bugs`, `jungle/a-leafcutter-throws-a-leaf`, `vocabulary/world-bugs`.

## The Tanglecrown, the test jungle's Boss

Covers: its arrival (roots grab the jelly at the night's end, fade to black), its Hollow, its nine attacks and its combos, the shed, the roach swarms and its death up the taproot

`src/jungle-last.js` (`LastMinute`: the jungle's last minute, all of it worked out from the seconds left; `still`, what has stopped singing, read by `hears` and `ambience.js`; the roots that draw in, `Grab.creep` in `src/jungle-hollow.js`; `Passing`, the long thing in the undergrowth, which no one can touch;
`jungle/its-last-minute-says-what-is-coming` guards it; numbers `--jungle-last-*`),
`src/tanglecrown.js` (`Tanglecrown`: states `rise`, `stalk`, its attacks, `shed`, `passing`;
`choose()` picks the next attack at random, never the same twice, only what its body has room for (`can`);
that attack opens one of the `combos` in `content/bosses.kdl`, and each of a combo runs straight on into the next (`flow`, `linking`), so only the last leaves it open;
`tanglecrown/fights-in-combos-on-the-beat` and `tanglecrown/can-be-dodged` guard them;
`pose()` lays the body along the path its front has taken;
its raised neck and tail are bent from where they leave the ground, never placed, so they keep their length and can't fold (`raise`, `reach`);
`poise` says how the neck is held, `look_` leans the fight camera for each attack;
`solid()` keeps the jelly out of its body and the husk),
`src/tanglecrown-arrival.js` (`ARRIVAL.comes`: how it meets the jelly, a `cut` with the Hollow dark (`Hollow.dark`, the whole picture's exposure), its name said by run.js `announce` only as the cut ends;
`FLOWERING`: the flowers that open along it once healed, and the camera's look up after it;
`tanglecrown/comes-out-of-the-dark` and `tanglecrown/flowers-open-along-it` guard it),
`src/tanglecrown-attacks.js` (one method per attack: `strike`, `coil`, `noose`, `fell`, `sweep`, `charge`, `slam`, `spit`, `burrow`;
`windup` and `onTheBeat` land every blow on a beat or half beat of the fight's song (`halfBeat` in `src/on-beat.js`), and `ahead` sends every other one to where the jelly will be;
each Warning is laid with `lay`/`sign` where the body will go, and a hit lands only as the snout or tail gets there, `bite`/`touches`;
`tanglecrown/hits-where-it-marks` guards it),
`src/tanglecrown-body.js` (how it lies: `Trail`, the path, whose tight bends ease open;
`over`, which lifts it over itself where it crosses;
`hug`, which keeps it out of the taproot;
`tanglecrown/never-goes-through-itself` guards all of it),
`src/tanglecrown-model.js` (its scaled body, skull, hinged fangs, crown that flares and shed skin;
the spine goes to the GPU as one small texture each frame, and each scale, tine and tooth is hung on it in the shader),
`src/tanglecrown-lights.js` (`Lights`: the seven soldiers' lights in its flanks, the first of them the player's own dead from `pastSelves` in `src/deaths.js`;
in each `opening` its side cracks over one, touched it swims with the jelly and takes its next hit through the jungle stage's `soften`, called by `hit` in `src/run.js`;
`leaves()` says which were used, and `letGo` in `passing` sends the rest home;
each is placed through one row of that small texture, so they add no draw;
numbers in `lights` in `content/bosses.kdl`, looks `--tanglecrown-light-*`, sounds `sfx.tangleLight`),
`src/jungle-hollow.js` (`Hollow`: the root chamber built off the map above the jungle, so the floor map gives it its own level;
its trunks thin out in dots where they'd hide the fight;
`Dust`: the soil thrown up;
`Grab`: the roots that drag the jelly under);
the stage's `boss` block in `src/jungle.js` (`bossBlock`: `pull`, `pullSecs`, `fade`, `enter`) is read by `startBossIntro`/`updateBossIntro` in `src/run.js`;
numbers in `content/bosses.kdl` (`tanglecrown`);
looks in `content/look.css` (`--tanglecrown-*`, `--hollow-*`, `--hostile-tanglecrown`);
sounds `tangle*` and `rootsGrab` in `src/sfx.js` and the pack `boss-tanglecrown`

On a Bad Night (the Deep End) it has a tenth attack, the Stranglehold: `src/tanglecrown-strangle.js`, mixed into its class, numbers in `attack "strangle"` of its `bad-night` block.
It comes by the clock (`first`, `every`), not by `choose`: it winds up the taproot (`climb` in `src/tanglecrown.js`), and each squeeze brings the cage in (`close` and `edge` in `src/jungle-hollow.js`, the shader's `uShut`;
`wallsPush` keeps the jelly inside).
Anything that asks how far the walls are reads `hollow.edge`, not `RAD`.
Stories `bosses/bad-night-tanglecrown`, `tanglecrown/a-stranglehold-*`, `tanglecrown/strangles-the-hollow-in`

A Boss with an `outro` (ms) keeps its fight camera and holds the run's end back that long (`onBossDead` in `src/run.js`);
a fight view's `blur` is how much of High's focus blur stays.
Never name a Boss method `dying`: `main.js` starts the cat scene when `run.boss.dying` is truthy.
`test=#true` keeps it out of the Treasure book until the jungle is a real act.
Stories: `src/stories/tanglecrown.js`

## The Veilcrane, the test jungle's own Elite

Covers: how it moves, its four attacks, its bow, its healing, and what it does once well

`src/veilcrane.js` (`Veilcrane`: moves are keyframes, `HOPE`, `BREAK`, `HEAL` and each attack's own `Start`;
`src/elites.js` only decides when it may attack and which is next, through `e.brain`;
the rings its Waltz steps send out are `src/shellwarden-ripples.js`, coloured `--veilcrane-ring`),
`src/veilcrane-life.js` (healed, it strolls to a new spot between acts, never one of its last two;
a new thing for it to do is one entry in `ACTS`, its two dances are `DANCE` and `PRANCE`, on the Elderbell's beat;
where it may walk is `src/elite-roam.js`, shared with the Lampback and the Loomwalker),
`src/veilcrane-model.js` (its body: every curve of it, spine, neck, legs, threads and plumes, is worked out each frame into one small texture and the feathers follow in the shader;
a new channel is one entry in `REST`);
numbers in `content/elites.kdl` (`veilcrane`, in real seconds);
looks in `content/look.css` (`--veilcrane-*`, `--hostile-veilcrane`);
sounds `crane*` in `src/sfx.js` and the pack `elite-veilcrane`

Its fight view (`--veilcrane-camera-*`) reaches the camera as `elites.view` (`src/run.js` hands it to `tpc.fight`): any tall Elite can have one.
The Turn's Warning is the `annulus` shape and volume in `src/vfx.js`.
`test=#true` keeps it out of the Treasure book until the jungle is a real act.
Stories: `src/stories/veilcrane.js`

## The Lampback, the test jungle's second Elite of its own

Covers: how it walks, picks and makes its four attacks, its panic, its opening, its healing and what it does once well

`src/lampback.js` (`Lampback`: moves are keyframes, `STARTLE`, `PANIC`, `tipKeys`, `HEAL` and each attack's own `Start`;
`pick` chooses the attack by where the jelly is;
`walk` steps its feet: `waddle` upright, one foot at a time, `bound` its gallop once it panics, `trot` on all fours;
`pace` is where it goes between attacks;
`draw` rides the body on the feet and adds `TALL` for the moves in `UPRIGHT`, so a move's keys are the same on two legs or four;
`MOOD` is its brows and ears in each move;
`stomp`, `tail` and `roll` plan their blows on the song's beat as they start (`src/on-beat.js`);
`row` is the row of buds that creeps after you, drawn as planted boughs marked `sick`),
`src/lampback-life.js` (healed, it potters to a new spot between acts, never one of its last two: digging and planting a bough, sniffing, sunning its leaves, a nap, a shake, chasing its tail, greeting you;
a new thing for it to do is one entry in `ACTS`),
`src/lampback-model.js` (its body: tubes laid along curves and leaves laid on them, worked out each frame on the main thread into two meshes, plus two instanced meshes for buds, eyes, Glimmers and planted boughs;
its Lantern buds hang from `STEMS` and its beard from its chin, each on its own spring, `swing`;
a new channel is one entry in `REST`);
numbers in `content/elites.kdl` (`lampback`, in real seconds);
looks in `content/look.css` (`--lampback-*`, `--hostile-lampback`);
sounds `lamp*` in `src/sfx.js` and the pack `elite-lampback`

`src/elites.js` asks `brain.pick()` for its next attack (any brain may), and `brain.below` sets how far under its chest it is hit.
Its dance and its tail warn with the `half` shape and volume, its roll and the tail's second blow with a strip and `lane`.
Its fight view (`--lampback-camera-*`) flattens and looks ahead while it's awake, so its face stays under the health bar when it stands up.
`test=#true` keeps it out of the Treasure book.
Stories: `src/stories/lampback.js`

## The Loomwalker, the test jungle's third Elite of its own

Covers: how it walks (a harvestman), picks and makes its four attacks, its frenzy, its opening, its healing and its life after

`src/loomwalker.js` (`Loomwalker`: moves are keyframes, `STARTLE`, `FRENZY`, `stuckKeys`, `HEAL` and each attack's own `Start`;
`pick` chooses by where the jelly is and whether it's on a thread, `walk` steps its six walking legs in two sets of three that take turns, each set rippling from back leg to front, `feel` sends its feelers from place to place, `hold` lets an attack take a leg, `tune` is the one that leaves two threads silent, and `draw` hangs the body on springs over them and has it dip, rock and surge with each step),
`src/loomwalker-life.js` (healed, it strolls in fits and starts to a new spot between acts, never one of its last two;
a new thing for it to do is one entry in `ACTS`, with `tick` for what its legs do and `pose` for fast channels),
`src/loomwalker-model.js` (its body's outline is `SHAPE`, what stands out of it, the eyes' mound and the hips' sockets, is `swell`;
legs, hips and jaws are tubes laid along curves, all one mesh, its plates, speckles and saddle in the `CHITIN` shader, one instanced mesh for its eyes and bead, one mesh for the five threads on its ground, one for those that swing (`blurOn`), and `strip`: the ground along a thread, the Warning's shape and the hit's, `tune width=` wide, lit by `src/loomwalker-silk.js` (`SilkMaterial`, `--loomwalker-silk*`);
a new channel is one entry in `REST`, a leg is one entry in `LEGS`);
numbers in `content/elites.kdl` (`loomwalker`, in real seconds);
looks in `content/look.css` (`--loomwalker-*`, `--hostile-loomwalker`);
sounds `loom*` in `src/sfx.js` and the pack `elite-loomwalker`

Its Snap is a pounce: `snap` folds it down, `fly=` before the hit it leaves the ground (`leap`), and every foot lands with it, up to `leap=` nearer you.
Its fight view is `--loomwalker-camera-*` (`-phone` too), handed over like the Veilcrane's.
How much lighter its legs are than its shell, how bright their edges, and how strongly the sickness glows in their joints, are `--loomwalker-leg-light`, `-leg-edge` and `-leg-sick`.

Its shader borrows the Lampback's `VERTEX`, `FHEAD` and `TAIL` (`src/lampback-model.js`).
Its threads are its own, not the Weave's.
`test=#true` keeps it out of the Treasure book.
Stories: `src/stories/loomwalker.js`
