# The apartment (acts 1 to 4), its Elites and its Bosses

## Vents, treasure times and spots, elite spots, boss arena

`src/stage1.js` (act 1),
`src/stage2.js` (act 2),
`src/stage3.js` (act 3),
`src/stage4.js` (act 4: `STAGE4` the room with its `ELITES4` and vents, whose `stageDoor` opens at time-up into its second scene, the `ENCORE` arena;
its `sun` and `bass` have their own rows below, the sun's look is in `src/sunrise.js`);
acts listed in `src/stages.js`, with how much longer a Treasure waits in the new world (`WILD_STAY`) and how near and how far off it may turn up (`WILD_REACH`)

Plain data.
Vents can also be dragged in the layout editor;
bake exported `vent:<name>` positions into the vent list here

## Which rooms each act loads

`tools/split.mjs` (`ACTS`), then `node tools/split.mjs`;
a stage's `parts`

The game never loads the whole apartment;
act 2/3 load with `GAME.loadRooms`

## The room

`src/traversal.js` (vents and climbable fabric);
`src/bathroom.js` (act 2's tub and tile);
`src/plant-parts.js` (plant geometry shared by the plant stand-ins: a Ficus leaf and the whole rubber plant, a cut Monstera leaf and the whole Monstera on its moss pole, a glazed or terracotta pot with saucer and soil, heart-shaped pothos leaves on vines, round Pilea leaves;
leaves are one glossy double-sided mesh, stems and pots another);
`src/set-dressing.js` (detailed stand-ins for flat baked pieces, built at load in the baked piece's box, the baked one hidden: no re-export or re-bake;
the room's shader patch reaches them in `src/main.js`;
act 1's pet corner, book stack, board books, stroller and cubby bench, the coffee table (a Marcio: glass top, walnut side frames, V trough;
it carries the book stack onto its glass, `userData.carry`), the play gym's hanging animals, the game console, media shelf and lighter cup, the toilet paper roll (a bathroom Shell piece, found by `deep`), its desk corner after Chan's own desk (a Steelcase Leap task chair, the Alienware-style PC tower, the headphones on their stand, the monitor's V-leg stand and the keyboard corner with its mat, mouse and Snowball mic), act 2's bathroom wall art (both prints painted on one canvas, original stand-ins for Chan's real ones) and towel bar, the pet fountain's running water (its own shader on the ambient clock), the plants: the rubber plant, the marble-pot snake plants' pots (their baked leaves stay), the pothos on the toilet tank (library props, listed with `{ prop: true }` so every instance the layout placed is dressed and the stand-in takes the prop's place, turn and scale;
a prop is in the light bake by name, so never change `assets/props.glb` for one: draw a stand-in), the Pilea, act 2's banana planter with its pothos and act 3's pothos above the bed on a ledge (it hides the loose baked leaf instances round it);
three pairs of shoes by the front door, against the east wall between the sideboard and the door (`buildEntryShoes`, built on the baked hall sideboard, which stays shown), the kitchen's Vitamix 5200 blender (the silver spice carousel beside it is hidden by an empty `gone` builder), act 2's bottle sterilizer, act 3's humidifier (its two jars go) and changing dresser, vanity chair and diaper pail corner, and Chan's bedroom pass (a Thuma-style walnut bed frame with inlaid corner joints and a level mattress: it shears the baked head flat in place, so the light map still matches;
the vanity's balls gone and its bins frosted;
the hook rail with S hooks;
a digital thermostat) among them;
a frame or other hard piece keeps roughness under 0.5, or `ambient.js` treats it as soft, subdivides and dents it;
the world checks only colliders near the jelly, so a story casting at a stand-in moves the jelly there first;
a piece stays under 3,000 triangles in 2 draws (a small one 1,200);
the plant stand-ins are the exception, one merged draw under 7,000 triangles each (real leaf shapes are what Chan asked for;
story `dressing/living-room-plants-are-drawn-as-real-plants` holds the cap), with the pot's vertices at sway weight 0;
`boxesOf(mesh)` reads a baked mesh's boxes (books) so a builder can rebuild each where it lay;
a builder may show again what it keeps of the baked piece (the cubby bench keeps its vase and ball, which the light bake finds by name;
the monitor keeps its screen and webcam);
`baked.userData.standIn` is the stand-in, which an Elite that stands in for the piece hides (`elites.js`, act 4's Headphones);
stories `dressing/*` in `src/stories/stand-ins.js`);
`src/clock-model.js` (hallway clock);
`src/whipper-model.js` (the cream whipper);
`src/powered.js` (little lights on plugged-in things, smoke and mist);
`src/floor-light.js` (glow spilling onto the floor);
`src/floor-marks.js` (harmless floor marks, `fx.splat`);
`src/forcefield.js` (invisible walls' shimmer)

## How vents look (the grille, the rising air, dust, tell-tale ribbons)

`src/vent-air.js` (`VentAir`;
`Traversal` hands it the act's vents and calls `build` when one is moved);
`content/look.css` (`--vent-*`)

Four draws for all of an act's vents, all motion in the vertex shaders, nothing uploaded per frame.
Low draws no dust;
Reduce effects stills the ribbons.
Never a filled shape or additive column.
A ride (`vent_ride` on the bus, sent by `run.js`) gusts that vent (`ride`, `--vent-gust-*`);
vents off in a Boss fight (`traversal.bossMode`) stop the air (`--vent-off-time`).
Sounds `ventGust` and `ventHum` in `src/sfx.js` (`traversal.near`).
The air takes the room's baked light where it rises (the light grid, `GRID_GLSL` from `src/baked-light.js`;
`--vent-light*`), and an act's own `--vent-wisp-act<n>`, `--vent-air-act<n>`, `--vent-mote-act<n>`, `--vent-ribbon-glow-act<n>` override the rest.
A piece's own `position` is where it stands at rest (what the Overdraw view draws);
the shader's inputs live in `wp`.
Heat shimmer is an experiment (`?shimmer=1`): `src/heat-shimmer.js` draws the wisps wider into a small bend map that the output pass in `src/graphics.js` reads;
Medium and High only, `--vent-shimmer*`.
Stories `vents/*` (`src/stories/vents.js`),
`sound/vent-gust-and-hum`

## How a vent ride moves

Covers: (one smooth arc from the grille to `land`: peaks early, eases sideways in and out)

`src/player.js`: `launch` (apex, time),
`updateFlight`;
`src/config.js` `player.ventRide`, `ventArcMargin`, `ventArcPeak`, `ventArcLift`

Scripted, so it always lands.
The climb must be over a nearby edge before the sideways travel starts, so raise `ventArcLift` or `ventArcMargin` before changing the shape.
Stories `*/vent-ride-is-one-smooth-arc` (act 4's leaves out clearance: its sofa, desk and chair rims were already grazed),
`act3/vent-ride-to-*-passes-through-nothing`, `traversal/vent-ride-is-forty-percent-slower`

## Act 3's floor mirror

Covers: (the live reflection, its static tinted glass, when it goes live, its cost per tier)

`src/mirror.js` (`FloorMirror`: its own reflection camera and picture, drawn from `gfx.render` in `src/graphics.js` before the room;
made in `src/main.js` from the glass `src/set-dressing.js` `buildFloorMirror` names `Floor mirror glass`;
its live glass attached only on Medium and High (`attach`, from `prepareGraphics`, so Low builds no shader for it), its picture buffer warmed in `uploadAll`);
`keep` in `src/batch.js` and `src/static-batch.js` (with `reveal`: furniture behind the camera drawn for the picture alone);
`--mirror-*` in `content/look.css`

Own oblique clip, not three's `Reflector` (it draws nothing under reversed depth);
the picture is cut at `--mirror-reach`, or it draws the whole apartment.
Medium, and High on a phone (`--mirror-*-phone-high`), redraw every second frame and hold while crowded (Chan's call for Medium, Dec 10).
Phone bench moment act 3 `by the mirror`.
Stories `act3/floor-mirror-*`, `phone/floor-mirror-costs-less-on-high` (`src/stories/floor-mirror.js`)

## Close-up surface texture

Covers: the fine grain in every room's colours, and photo textures that replace drawn ones (the floor, the sofa, wood, tile, counter, and the lounge chair's woven smiley throw, whose fringe is `buildThrowFringe` in `src/set-dressing.js`: it keeps the baked chair whole, story `dressing/lounge-throw-is-woven-with-fringe`)

`src/surfaces.js` (`SURFACES`: a match, a file in `assets/textures`, a repeat and a grain;
`detailOf` picks each material's grain);
the files from `tools/textures.py` (CC0, colour matched to the drawn texture, credited in README);
the grain's strengths and size in `content/look.css` (`--detail-*`)

Assigned at load, never inside `assets/apartment-*.glb`, so no re-bake.
Colour maps only (no bump or normal maps: the lamps' light is baked, so they would show only in live light).
The grain rides the rooms' one shader patch in `src/baked-ao.js` (one texture read, Medium and High;
Low's plain materials leave it out).
Stories `engine/floor-is-a-photo-texture`, `engine/fine-grain-on-medium-not-low`

## The sofa pillows' fabric

Covers: (mustard and teal velvet, the Mushroom pillow's minky cap and corduroy body;
acts 1 and 4)

`src/surfaces.js` (`SURFACES` entries with `uv`: `fabricOn` gives a colour-only piece texture coordinates, `mendSeam` closes a cylinder's seam);
pictures drawn in `tools/textures.py` (`mustard_velvet`, `teal_velvet`, `minky_cap`, `mushroom_stem`)

No glb change and no re-bake (baked light stores light only).
The picture is scaled to the piece's old colour so its brightness holds.
Story `dressing/sofa-pillows-are-fabric[-in-act-4]`

## Act 4's sun

Covers: (where its line starts and stops, how much it drains) and how it looks

`src/stage4.js` (`sun`),
`src/sunrise.js`,
`content/look.css` (`--sun-*`, `--hostile-sun`)

Any stage with a `sun` block gets it;
stories `night4/the-sun-*`

## Baked light on walls, floors, ceilings and furniture

Covers: (Blender): each act's bake-only lights (moon, city glow, act 4's daylight), how bright the bake shows, the bake itself

The light list: `src/bake-lights.js` (the act's lamps are baked from the apartment as played, in watts: `lampWatts` in `tools/bake-light-page.js`);
`content/look.css` (`--baked-light`, `--dawn-daylight*`);
bake with `node tools/bake-light.mjs [act]` (`tools/bake-light.py`, needs `pip install bpy pillow`);
shown by `src/baked-light.js` through the room's shader patch in `src/baked-ao.js`

The shell reads a picture by world position;
the big pieces of furniture read their own light maps in the same picture (`src/piece-light.js`: which pieces and the texel size in `PIECE`;
cut into charts at bake time, rebuilt with a `lightUv` attribute at load, no new draws;
a soft piece is charted from its shape before `src/ambient.js` subdivides it for dents, its `FIRM`, as the game maps it before that);
the rest of the furniture reads a light grid (every 10 cm, 6 directions, `--baked-light-furniture`).
The bake replaces only lamp diffuse;
lamp shine, the fill, the jelly's glow and act 4's sun line stay live.
The dev panel's Baked light switch compares.
`node tools/light-shots.mjs` (`--shell`) shoots baked against live.
Stories `engine/baked-light-*`;
`engine/baked-light-is-current` fails until you re-bake after moving furniture or changing a lamp or the list (`bake-layout.mjs` re-bakes touched acts).
Where one wall's end lies flush on another's side the bake leaves the hidden face out (`flushFaces` in `src/piece-light.js`), or Cycles bakes that strip black (`engine/baked-light-has-no-black-corners`).
The hallways' thin wall panels (not structural, `wallPanel` in `src/piece-light.js`) are charted too, or they fall back to the 10 cm grid and blotch (`engine/hallway-walls-have-their-own-light`).
A baked surface skips the lamps' maths by its own roughness, never the fine grain's (`engine/fine-grain-never-flips-the-lamps`)

## Light in the air and on what moves

Covers: the soft glow round each lamp's bulb, the dust drifting in act 3's moonlight and act 4's sun, and the baked light's tint on the jelly and the bugs

Halos and dust: `src/air-light.js` (`AirLight`, one draw each), a stage's `motes` box (`src/stage3.js`,
`src/stage4.js`);
the tint: `tintShader` / `tintWithBake` in `src/baked-light.js` (bugs through `standOut` in `src/enemies.js`, the jelly in `src/player.js` `setAvatar`);
numbers in `content/look.css` (`--lamp-halo*`, `--motes*`, `--baked-tint`)

Dust shows only where the baked light grid says the beam passes (the grid's direction `face`);
Low draws no dust, Reduce effects holds it still.
Stories `engine/lamps-glow-in-the-air`, `engine/bugs-and-jelly-take-the-baked-light`, `act3/dust-drifts-in-the-moonlight`

## Ground mist

Covers: a low uneven fog on the floors of acts 1 to 4, coloured by the baked light, and a little of it on the jelly and the bugs;
how the jelly parts it and its trail curls and fills back in, and how vents and big hits thin it

`src/mist.js` (`MIST`, `readMist`, `setMist`, `updateMist`, `MIST_GLSL`: closed-form height fog, patches by sines on x,z, no texture);
called from the room's shader patch in `src/baked-ao.js` and from `tintShader` in `src/baked-light.js`;
numbers in `content/look.css` (`--mist*`, each with an `-act<n>` mood;
act 4 follows its dawn through `--dawn-mist*`, `skyNow` in `src/main.js`;
`--mist-actors` is the jelly's and bugs' share)

Shader only: no draw, light, pass or program added, one uniform (the clock) changes per frame.
Low's plain materials read a flat colour, no grid.
Warnings, attacks and fx are their own shaders and take none (rule 3).
The Encore's arena has none.
Reduce effects holds the patches still;
`?mist=0` (`src/experiments.js`) leaves it out.
The parting (`updateMist`: the trail is six spots from the ambient wake, gust 0;
the three nearest vents and the last three big hits are `mistHoles`) and the curls (`mistWake` in `MIST_GLSL`: a vortex pair per spot and flow round the jelly, bending the patches' lookup) are a fixed loop over uniforms, `--mist-part*`, `--mist-curl*`, `--mist-wisp`, `--mist-vent*`, `--mist-hole*`;
Low parts it without the curls, Reduce effects turns the curls off.
Thick mist over small bugs can make the game harder: see rule 5.
Stories `mist/*` (`src/stories/mist.js`);
shots `node tools/mist-shots.mjs`, a clip of the jelly swimming through it `node tools/mist-clip.mjs`

## Ambient life

Covers: what moves in the room by itself (plants swaying, glassware shivering, cloth, the sheer curtains, ornaments swinging, door leaves shivering, light bottles rocking;
floor light, status lights, smoke)

`src/ambient.js` (`SWAY`, `RATTLE` and `CLOTH` piece names (curtains, shades, the bathroom towel, dish cloth, drawstring bag),
`SHEER` (act 3's sheer curtains: looser folds, drift and a lagging hem, sprung per panel, each a touch heavier or lighter;
`cutRows` cuts each panel into rows at load so it bends down its height, and `roomAround` packs into each vertex how far it may move toward the window and into the room, so no part passes through the window, its frame or the vanity desk;
their woven linen look is `src/linen.js` (`dressLinen`, from `apartment.js` at load: a painted weave picture with slubs and see-through gaps plus its normal map, `--linen-*`)), and the joints `HANG` (ornaments swinging from their top),
`HINGE` (the five door leaves, shivering on their node's hinge after a big hit;
act 2's ajar closet doors drift in the wake) and `ROCK` (light bottles tipping on their base's edge), each turned whole about a pivot sprung on the CPU (`Ambient.update`, `ambientPivot`/`ambientTurn`);
`Ambient`: one clock and four gusts, gust 0 the jelly's wake, the rest big hits from fx.impact's `impact` event);
a gust stirring the wind chime or a door is the bus's `stir` event: the chime's notes (`CHIME`'s `stir` in `src/ambience.js`) and `sfx.doorRattle`;
the vertex code rides the room's one shader patch in `src/baked-ao.js`;
numbers in `content/look.css` (`--ambient-*`, `--ambient-sheer-*`, `--ambient-hang-*`, `--ambient-hinge-*`, `--ambient-rock-*`);
`node tools/joint-shots.mjs` shoots each kind at rest and at full swing

Shader only: no draw, light or program added, nothing uploaded but uniforms.
A joint is drawn only: no collider, matrix or bug map moves (never `apt.doors[id].set`).
Nothing shaped like an Elite moves (the Soap dispenser is one).
`mark()` runs before the furniture batches and pads every mesh sharing a marked material with zeros, so the batches stay as they were.
Act 4 gets act 1's pieces by name.
Reduce effects holds it still;
`?ambient=0` (`src/experiments.js`) leaves it out.
The Mug and Kettle are Elites: nothing shaped like them moves.
Dendi asleep on the cat scratcher (acts 1 and 4) is a stage's `cat` (`src/stage1.js`), posed by `addDendi` in `src/cat.js` (`asleep`, the `sleep` pose) only while in view, `--dendi-sleep-fps`;
he still gets up for the boss finish and goes back after.
Rain on the windows (act 1 only: a stage's `rain`) is `src/rain.js`, painted on the window panes' own material (no draw), the city's haze through `src/skyline.js` (`haze`), its sound `RAIN` and `THUNDER` in `src/ambience.js`;
numbers `--rain-*`.
Stories `ambient/*` (`src/stories/ambient.js`) Soft things (`SOFT`: sofa, lounge chair, bed, and `PILLOW` for loose pillows including `Mustard_pillow`, `Mushroom_pillow` and plush) give where the jelly lands and rests: `Ambient.soft` subdivides wide triangles on soft meshes at load time (`subdivideSoft`, splitting each long edge on both of its triangles so a dent never opens a crack: `ambient/soft-dents-never-tear-the-fabric`) so flat tops have interior vertices while keeping colliders intact, `run.js` emits `land {pos, drop, mesh}`, `main.js` passes `player.groundMesh` to `Ambient.update`, `Ambient.dent` kicks a damped plush spring (`ambientDent`, `ambientDentShape`, `ambientDentShade`), and the shader sinks marked vertices (`ambient.x = 2 + room`, `ambient.y = 1` on `PILLOW` for deeper/wider squish, position-only so hard-normal seams never tear) never deeper than the room below each one (`roomBelow` measures it at load with one ray down per 2 cm spot, in the act's own rooms only, so a throw over a sheet or a pillow leaning into a mattress never shows what's under it), puffs the surrounding fabric outward, tilts `vAoNormal` (`ambientDentNormal`), and adds soft crease shading (`--ambient-dent-*`);
drawn only, no collider moves.

## Furniture placement

the dev layout editor (pause menu) → export → `node tools/bake-layout.mjs <code file or ->` (merges into `src/layout-baked.js`, re-bakes shadows for touched acts;
`--check` previews)

`bake-layout.mjs` re-bakes the shadows and the light itself (`src/baked-ao.js`,
`src/baked-light.js`);
after re-exporting the apartment, run `node tools/bake-ao.mjs` (the story `engine/baked-ao-is-current` fails until you do;
`engine/baked-ao-is-smooth` fails if the bake's noise would blotch flat walls).
Act 4 is act 1's room: it takes act 1's whole layout (`BAKED_LAYOUT[4] = { ...act 1, ...act 4's own }`), so bake furniture, plant and prop changes into act 1 only;
act 4's own entries are just its Elites' furniture, what stands in their spot (`ELITES4` `clears`, hidden) and vents (`tests/check.mjs` fails on any other)

## Props the layout editor can add

Covers: (plants: Aloe, Monstera, Pothos, Rubber plant, Snake plant, Spider plant, and two imported snake plants)

`content/props.kdl`;
`src/props.js` (`loadProps(ids)`);
builders in `tools/props-export.js`, a USDCraft `.usdc` converted by `python3 tools/usdcraft-import.py <in.usdc> <raw.glb>` (needs `usd-core`), or a downloaded model turned into `tools/props-src/<name>.glb` by `node tools/prop-import.mjs <download> <out> [--tris=2500] [--leaf-texture=512]` and named with `file=` (credit its license in README's Credits);
then `node tools/props.mjs` (also run by `tools/export.mjs`) writes `assets/props.glb`

One group per prop, at most 2 materials;
`extras.usdcraft` metadata on nodes auto-wires `src/ambient.js` (`soft`, `cloth`, `sway`, arbitrary-axis `hinge`) and `src/surfaces.js` (`soundOf`);
the file downloads only when something asks for a prop;
story `props/every-prop-loads`

## Real scale: is each apartment piece the size of the real thing

`node tools/scale-audit.mjs [--all] [--out=FILE]` (a table of real ranges, `REAL`, measured in every act);
the last report is `docs/agents/scale-audit-report.md`

Report only: it changes nothing.
A fix is a re-export and a re-bake, the owner's call.
Add a piece to `REAL` to start checking it

## Elites (Controller, Mug, Kettle)

`src/elites.js`;
per-Elite `step=` (walks up to you) and `sight=#false` (starts attacks without seeing you, so props on its ground hide nothing) in `content/elites.kdl`;
stories `src/stories/elite-reach.js`

Not words yet

## Elites' models

`src/bowl-model.js` (Singing Bowl),
`src/pillow-model.js` (Mushroom Pillow),
`src/headphones-model.js` (Headphones),
`src/bull-model.js` (plush bull),
`src/croc-model.js` (plush alligator),
`src/coffer-model.js` (Latticework Coffer);
their behaviour is in `src/elites.js`

## What the apartment's Elites spill

`src/spills.js` (the Mug's `coffee`, the Soap Dispenser's `soap`, the Cream Whipper's piped `cream` and its `shellGeometry`), laid by `puddle`, `slick` and `bead` in `src/elites.js`;
`--coffee-*`, `--soap-*`, `--cream-*`;
stories `elites/coffee-scalds-as-far-and-as-long-as-it-shows`, `act2/soap-and-cream-show-where-they-catch-you`

## The low waves you jump

Covers: (the Mug's Stir, the Alligator's tail slam, the Singing Bowl's ring, the Clog's last pinball slam)

`src/roll-wave.js` (one mesh and shader, spray included;
`KINDS` says what each is made of);
rolled and hit-tested by `ring()` and the rings in `src/elites.js`, `waves()` in `src/clog.js`;
colours `--wave-*` in `content/look.css`

Drawn where it hits: outer edge at its radius, `band` thick, never over its height.
Warmed by `Elites.warm`.
Stories `elites/waves-stand-up-where-they-hit`, `act3/croc-tail-rings-roll-out-and-are-jumped`, `act2/clog-pinball`, `night4/bowl-ring*`

## The boss (Vacuum)

`src/vacuum.js`

Not words yet

## A Boss's name card and entrance sound (Vacuum, Clog, Great White One)

`line` in the boss entry of `src/stage1.js` to `src/stage3.js`;
`updateBossIntro` in `src/run.js` sends `title_card` (`card()` in `src/hud.js`) as the fade clears and plays `sfx.bossEntrance` (each act's `boss-entrance` take in its threats pack);
`--boss-card-ms` in `content/look.css`

Adds no wait: the first attack's timing is unchanged.
A boss with its own cards (the Encore) has no `line`.
Story `boss/entrance-name-card-and-sound`

## Bosses other than the Vacuum and Encore

`src/clog.js`,
`src/clog-hair.js`,
`src/clog-acid.js` (act 2's Clog, its comb's hair curtains `--clog-hair-*`, and its interactive bathtub acid fluid sim/shaders);
`src/shark.js`,
`src/shark-model.js`,
`src/shark-water.js` (act 3's shark, its model and water;
its pools are `chum` in `src/shark.js`, on the shared ground look, `--shark-pool-*`;
numbers in `content/bosses.kdl`);
`src/boss-set.js` (a stage's `boss.set` rearranging the room);
`src/boss-banner.js` (the boss finish overlay)

## The Encore

Covers: (act 4's arena fight): its set list by stage, solos and bows, each attack's numbers and code

Numbers in `content/bosses.kdl` (`encore`: `stages`, `set`, `solo`, `records`, `pyro`, `wall`);
the set list and solos in `src/encore.js` (`SetList`, `SOLO_ATTACKS`);
the floor waves `src/encore-floor.js`, lasers `src/encore-laser.js`, disco ball `src/encore-disco.js`, stage-edge shock `src/encore-contact.js`, Record toss `src/encore-records.js`, Pyro `src/encore-pyro.js`, Wall of sound `src/encore-wall.js`;
the DJs `src/encore-model.js` (poses in `content/look.css`, `--encore-dance-*`);
colours and looks in `content/look.css` (`--encore-*`, `--hostile-encore-*`);
stories in `src/stories/encore.js`

Stages read the Encore's Health, never the clock.
Solos and bows read `bosses.kdl`;
a new attack is a `SOLO_ATTACKS` entry plus its numbers.
Every Encore attack needs an `encore/*` audit entry in `src/stories/attack-audit.js`.
The DJs' floor solos: each DJ's mark is `ENCORE.marks` in `src/stage4.js` (a solo with no mark plays from the booth;
the duet has one per DJ);
the `floor` line in `content/bosses.kdl` sets `crouch, air, body, r, chest, keep, shove, knock, hop, duet` (the crouch and air beats, the body's radius, the hit sphere, the keep-out, the shove, the knock-home and rewind-hop seconds, and the duet's radius).
The rig in `src/encore-model.js` has legs (`outerLeg`, `innerLeg`, hidden in the booth),
`travel()` and `face()` for the trip out and back, and the moves `vault`, `land`, `slam`, `conduct`, `push` (poses in `content/look.css` `--encore-dance-*`;
also `--encore-vault-height`, `--encore-turn-rate`, `--encore-floor-flinch`, `--encore-landing-dust`).
`floorMarks`, `floorStep` and `floorFollow` in `src/encore.js` run a solo on the floor: a DJ out is the Encore's one target, and the booth can't be hit meanwhile.
Sounds: `vaultWhoosh`, `landThud`, `crowdRise`, `floorSlam`, `wallShove` in `src/sfx.js`.
The fight view (a camera pulled back and aimed toward the stage, so a DJ on the floor shows head to feet) is `--encore-camera-*` in `content/look.css`, read in `src/encore.js` and handed to the camera by `run.js`.
The disco ball's height in set 3 is `--encore-disco-stay-hang` in `content/look.css`, read by `src/encore-disco.js`.
Stage moments (`stageMoment`, `stageLook`, `CARDS` in `src/encore.js`): each stage's title card (`title_card` on the bus, `card()` in `src/hud.js`) and its look, `--encore-stage-<stage>` in `content/look.css` (the idle floor via `EncoreFloor.setBase`, the panels, the arena lights via `setTint` in `src/act4-arena.js`);
the crowd (`crowdFor`, `waveDone`, claps;
`crowdCheer`, `crowdClap` in `src/sfx.js`);
the song muffled behind the force field (`muffle`, read by `run.js` musicState, `SongTrack.muffle` in `src/song-track.js`);
the recording jumping on a bar line (`SongTrack.seek`, `seeks` in `TRACKS.encore`, `seekSong` in `src/encore.js`: its breakdown over the reboot, bar 44 at the last song (Chan's pick by ear);
the beat count never moves), stories `encore/a-seek-jumps-*`, `encore/the-reboot-plays-over-*`;
a clean solo's Showstopper (`soloStep`, `floorFollow`).
The floor waves' written phrases are `phrases` in `content/bosses.kdl` (`encore`;
parsed by `phrasesOf` in `src/content.js`, played by `SetList.phraseBar`), stories `encore/waves-play-as-written-phrases-per-stage`, `encore/a-phrase-or-line-written-wrong-is-refused`.
What it remembers between fights is `src/encore-memory.js` (`jellyrun.encore`: wins, each jelly type's last and best fight time and Ticket stub, last fight's callouts;
merged by `src/cloud-save.js`;
the Ticket stubs page is `showStubs` in `src/run.js`, `stubs()` in `src/ui.js`, its Trophies button in `src/main.js`, story `encore/ticket-stubs-keep-each-types-fastest-win`), its marquee callouts `lines` in `content/bosses.kdl` (3 to 6 words, the DJs never speak), shown on the opening card and the first bow's, stories `encore/its-callouts-remember-*`, `encore/the-fight-opens-on-its-callout-*`.
The finish (`finish` in `src/encore.js`, over its fall and after: the roar, confetti from `Sparks.emit`'s colours (`--encore-confetti`, `--encore-confetti-burst`;
the pool `SPARKS` holds it and the fall's explosions together), the spotlight onto the jelly, `sfx.crowdChant` (`--encore-chants`)), dawn in the last song (`--encore-dawn`), and the win screen's fight line (`fightLine`, shown by `endRun` in `src/run.js`), stories `encore/the-finish-*`, `encore/dawn-creeps-*`, `encore/the-win-screen-has-*`.
Each of sets 1 to 3 opens on its set-piece (`OPENERS` in `src/encore.js`, booked by `SetList`) and its Health holds just above the next `stages` gate till that set-piece bows (`holdFor`, `releaseHold`: damage past the gate is banked, shown as the gold run on the Boss bar, `banked` on `boss_health` and `setBoss` in `src/hud.js`);
a bow after a clean solo takes `solo bonus` x;
act 4's Boss pace is full at `paceFull[3]` s (`src/score.js`), the last song opens on the Mashup (`SOLO_ATTACKS.mashup`, its marks `ENCORE.marks.mashup` in `src/stage4.js`, records kept past the flames by `past` in `src/encore-records.js`), story `encore/the-mashup-never-seals-off-the-safe-flame-lanes`;
stories `encore/each-stage-opens-on-its-set-piece-*`, `encore/a-set-piece-booked-before-*`, `encore/a-clean-bow-takes-*`, `score/act-4-boss-pace-*`.
Stories `encore/each-stage-opens-*`, `encore/the-crowd-changes-sides-*`, `encore/its-song-is-muffled-*`, `encore/a-clean-solo-is-a-showstopper`

## Act 4's room and arena

`src/concert-dressing.js` (a stage's `dressing` block);
`src/act4-arena.js` (the concert arena's scenery);
`src/act4-preview.js` (walkable preview of the act 4 room)
