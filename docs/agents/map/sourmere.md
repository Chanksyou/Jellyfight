# The Sourmere (act 2 of the new world)

## The Sourmere

Covers: (`?mire=1`, or `?mire=7` for always number 7): the bog the jungle's river runs down into, an act 2 to be, in place of act 1's apartment;
what's in its stage, and its stories (each part has its own `The Sourmere's …` row below)

`src/mire.js` (puts it together, on the jungle's Weave, plants, land and floor);
its sound is `BEDS.mire` in `src/ambience.js`

Hidden: act 2's bugs come out here at act 2's toughness (`night: 2` on the stage, run.js `nightOf`), one Elite of its own so far (the Barrowback: `elites()` in `src/mire.js` puts it on the steepest high ground), the Underbell for a Boss (its own row below), and every run in it is a dev run.
A stage may set `tick(run, dt)` (run.js),
`shun(x, z)` (bug-nav.js: ground bugs keep off) and `hills(x, z)` (camera.js: the view tilts over ground that rises behind the jelly;
the jungle doesn't use it yet).
Stories `mire/…`, in a page of their own (`?mire=7`, a phone)

## The Sourmere's land and water

Covers: the ridges, peat islands, causeways, river, Sourpools, tide, snags

`src/mire-land.js` (rings of ridges round the middle, `hags`: the steep islands of peat that give every map its own height, the causeways, the river, the Sourpools, the bank round the edge, and `tide`: how the water follows the Underbell's breath),
`src/mire-water.js` (the black water, the sour water, the foam where the river lands, the wet ground),
`src/mire-wood.js` (the snags: four builds in `WAYS`, dealt so every bog has them all, where Sootwings roost, `ROOST` in `src/mire-animals.js`;
their picture in the water);
the roots that hold the bank are `src/jungle-rim.js`'s, asked for in `src/mire.js` (`--mire-rim-*`;
story `mire/roots-hold-the-bank`)

## The Sourmere's sky, plants, Underbell, animals and colours

`src/mire-horizon.js` (the sky, the moon and what stands far off;
`HAZE` is the one colour that the sky, the water and the ground all fade into, so no line shows where they meet),
`src/mire-plants.js` (its plants and its four corners;
what is left of the jungle grows only in `patch`, mire.js, by its stream and fall),
`src/mire-underbell.js` (the giant upside-down jellyfish in the middle, and her roots),
`src/mire-animals.js`;
colours are `--mire-…` in `content/look.css`, each standing in for the `--jungle-…` one of the same name

`--mire-moss-pile-light` and `--mire-mist-wade` keep the moss and the mist round the jelly from showing as a circle;
`--mire-corrupt`, `--mire-corrupt-edge` and `--mire-corrupt-stain`: the corruption is violet here, red in the jungle

## The Sourmere's air: the Underbell's deep breath and the vapour off sour water

`src/mire-air.js` (`Sigh`: the Underbell's deep breath, a front that rolls out over the bog;
the shaders ask `sighAt` in `src/jungle-wind.js`, everything else `mire.sigh.at(x, z)`;
`Vapour`: what curls up off sour water, thinned before the jelly and before every bug);
`content/look.css` (`--mire-sigh`, `--mire-vapour…` and `--mire-ash…`: the deep breath, the vapour and the ash)

## The Sourmere's hazards

Covers: sour water, Clasps, Swells, Dewhands, Gulpers, Wisps, Marsh lights, and where they grow

`src/mire-hazards.js` (sour water, Clasps, Swells, Dewhands, Gulpers, Wisps, and the Marsh lights that lead you off, `MARSH`;
`takes`: a fallen bug's light running to the nearest plant that eats: their rules, numbers at the top),
`src/mire-beds.js` (where what bites grows),
`src/mire-traps.js` (its shapes and shaders)

A hazard hurts bugs too, never fills like a Warning and is never red;
nothing dangerous grows on a causeway or by the start

## The Sourmere's own bugs

Covers: the Scorpionfly, Diving bell spider, Mole cricket and Phantom crane fly that stand in for the House fly, House spider, Giant millipede and Ladybug

`src/mire-bugs.js` (bodies and motion;
loaded only in the bog, by `bugs()` in `src/mire.js`),
`src/native-kit.js` (parts shared with the jungle's),
`src/gas-bells.js` (the spider's thrown bell, its Warning and burst),
`bug … in="mire"` in `content/worlds/wild.kdl` (name, body, death tip, and their own words in `{ }`)

The ids stay `housefly`, `spider`, `millipede`, `ladybug`;
Health, size and XP are `content/enemies.kdl`'s (touch damage too, unless the line has a `dmg=`), attacks are the line's own: `poke dart=`, `bell`, `ball-charge mud=`, `cage` (`src/words.js`;
drawn in `src/enemies.js`).
Look: `--bell-…`, `--cage-warning-opacity`, `--hostile-bell`, `--hostile-cage`, `--mud-clods`, `--phantom-fade`, `--guts-<model>`.
Stories: `src/stories/mire-bugs.js`, `words/bell`, `words/cage`, `vocabulary/world-bugs`.

## The Barrowback, the Sourmere's own Elite

Covers: how it moves, its four attacks, its lure's opening, its frenzy, its healing, and what it does once well

`src/barrowback.js` (`Barrowback`: moves are keyframes read over `STAND`, `ALONE`, `WAKE`, `RIP`, `HEAL` and each attack's own `Start`;
it picks its own attack by where you stand, `pick`, every third the lure;
`src/elites.js` only decides when it may attack, through `e.brain`;
`PRINT` and `printLook` are the shape its shell leaves in the mud, on `src/ground-look.js`),
`src/barrowback-life.js` (healed, it plods to a new spot between acts, never one of its last two;
a new thing for it to do is one entry in `ACTS`),
`src/barrowback-sculpt.js` (its head, jaw, legs and feet modelled once, and its scales' picture),
`src/barrowback-model.js` (its body: the shell a rigid grid with keels and serrated back, the bog grown on it that tears off piece by piece, `MANTLEF`, and neck, head, jaws, lure, legs and tail as tubes worked out each frame;
a new channel is one entry in `REST`);
numbers in `content/elites.kdl` (`barrowback`);
looks in `content/look.css` (`--barrowback-*`, `--hostile-barrowback`;
its corruption is the bog's own `--mire-corrupt*`);
sounds `barrow*` in `src/sfx.js` and the pack `elite-barrowback`

`test=#true` keeps it out of the Treasure book until the bog is a real act.
Behind its snap and each spit goes its whole weight: `shove` skids its hind feet back and throws its front ones forward to catch the shell.
The swelling its spit comes up as is the pose channel `gob` (0 at its tail, 0.6 under its neck, 1 in its mouth), drawn by `uGob` on the shell and by the neck's width.
Its fight view is `--barrowback-camera-*` (`-phone` too).
Between attacks it rocks, weaves its head and rakes the mud (`paw`)

Stories: `src/stories/barrowback.js` (`mire/barrowback-*`)

## The Gloamwing, the Sourmere's moth

Covers: how it flies, its circle, its dive, its shade (the star it flies while its dust burns), its daze, its torn wings, its healing, and what it does once well

`src/gloamwing.js` (`Gloamwing`: moves are keyframes read over `FLY`, `PERCHED`, `WAKE`, `TORN`, `HEAL` and each attack's own `Start`;
it picks its own attack, `pick`: a dive always follows a circle;
`star`, `leg` and `where` are the path of its shade, `ash` and `flare` the burning dust;
`src/elites.js` only decides when it may attack, through `e.brain`),
`src/gloamwing-life.js` (healed, it flies to a new spot between acts, never one of its last two;
a new thing for it to do is one entry in `ACTS`),
`src/gloamwing-model.js` (its body: wings, fur and legs in three draws, worked out each frame;
a new channel is one entry in `REST`);
`src/gloamwing-shade.js` (`ShadeFx`, one draw while it flies its star: the smouldering dust and its own moth-shaped shadow, cut from the model's `FORE` and `HIND`);
numbers in `content/elites.kdl` (`gloamwing`);
where it lives in `src/mire.js` (`elites`);
looks in `content/look.css` (`--gloamwing-*`, `--hostile-gloamwing`;
its corruption is the bog's own `--mire-corrupt*`);
sounds `gloam*` in `src/sfx.js` and the pack `elite-gloamwing`

`test=#true` keeps it out of the Treasure book until the bog is a real act.
Its Bubble reach matters: it must hang and circle within a 30 cm Range (`mire/gloamwing-real-bubbles-reach-it`).
Stories: `src/stories/gloamwing.js` (`mire/gloamwing-*`)

## The Wickmother, the Sourmere's second Elite

Covers: how she moves, her four attacks, the line of gas she lays and lights, being spent, her frenzy, her healing, and what she does once well

`src/wickmother.js` (`Wickmother`: moves are keyframes read over `STAND`, `ASLEEP`, `WAKE`, `FRENZY`, `spentKeys`, `HEAL` and each attack's own `Start`;
`pick` chooses by where you are, every third the vigil;
`go` walks her the way she faces, `lay`, `shape` and `burns` are the line, its drawn ribbon and what it hits;
her squares are `TUNE`, `layBoard`, `over` and `blaze`, and their Warning is bright only round the jelly (`LIT`, and `lightRound` on a `TeleMaterial`);
`src/elites.js` only decides when she may attack, through `e.brain`),
`src/wickmother-life.js` (healed, she wanders to a new spot between acts, never one of her last two;
a new thing for her to do is one entry in `ACTS`),
`src/wickmother-model.js` (her body: one tube from tail to snout on a spine whose joints are drawn after each other, `drag`, and jaw, tongue, eyes, gills, legs, toes and eggs in the same mesh;
it is laid out in smaller metres of her own and drawn `SIZE` times that, so only what goes in and out of it is in real ones;
her pale marks are painted in its shader, `--wickmother-mark`;
her flames are the bog's own `Flames`;
a new channel is one entry in `REST`),
`src/jet.js` (`Jet`: a stream of fire out of a mouth, one draw that turns to the camera, its far end lagging as the mouth swings;
her breath is one, and `aim` in `src/wickmother.js` says which way it goes, for the picture and the hit alike);
numbers in `content/elites.kdl` (`wickmother`);
looks in `content/look.css` (`--wickmother-*`, `--hostile-wickmother`;
her corruption is the bog's own `--mire-corrupt*`);
sounds `wick*` in `src/sfx.js` and the pack `elite-wickmother`

`test=#true` keeps her out of the Treasure book until the bog is a real act.
Her fight is played out in place, on the last of the bog's high grounds (`elites()` in `src/mire.js`).
Stories: `src/stories/wickmother.js` (`mire/wickmother-*`)

## The Underbell, the Sourmere's Boss

Covers: lying on her back with the jelly on her bell (Fall, Drum, Toll, Sting, Close), tearing loose and turning over at 65%, hanging over the bog (Turn, Drop, Reach), coming down over the jelly at 30% (the Kept, Pulse), the Held breath at 10%, and her healing

`src/underbell.js` (`Underbell`: `next()` plays the part's `combos` from `content/bosses.kdl`, in the order written and then at random, one attack straight after another till `limp`, where she lies open;
`mire/underbell-fights-in-combos-on-the-beat` and `mire/underbell-can-be-dodged` guard them;
`kick` is the jolt each blow sends through her, `tilt` how she sways and leans while she hangs;
`air` and `gust` are her breath, `carry` the water it moves the jelly with, still on a living root;
`mark` lays a Warning over the real ground and `refloor` bends Close's with her rim;
`lookOver` lifts the fight camera over a bank behind the jelly;
`solid_` is what the jelly stands on while she lies there),
`src/underbell-attacks.js` (one method per state: `fall`, `drum`, `toll`, `sting`, `close`, `tear`, `hang`, `spokes` (Turn),
`drop`, `reach`, `settle`, `keep`, `pulse`, `hold`, `home`;
blows land on a beat or half beat of the fight's song (`beat`, from `halfBeat` in `src/on-beat.js`), and `aim` sends every other one to where the jelly will be;
`hand[k]` tells arm k what to do and `place` turns that into a curve),
`src/underbell-body.js` (how she lies and moves: `Skin`, her bell as one bent curve on springs;
`Arm`, a chain that keeps its length, stays out of the ground and off its neighbours),
`src/underbell-model.js` (draws her in five draws: bell, skirt, arms, their glass, roots;
a hole opens in her round the jelly),
`src/underbell-kept.js` (the Kept: the pale jellies that swim the way you have just come;
they are the player's own dead, `pastSelves` in `src/deaths.js`, in their own colours (`coloursOf`, `--underbell-kept-own`), each from the arm whose lamp has its colour (`lamps` in the model), and past those nobody's;
story `mire/underbell-keeps-your-dead`);
the stage's `boss` block is `Hush.block()` in `src/mire-hush.js`;
numbers in `content/bosses.kdl` (`underbell`);
looks in `content/look.css` (`--underbell-*`, `--hostile-underbell`)

On a Bad Night (the Deep End) she has one attack more, Taken Back: `src/underbell-back.js`, mixed into her class, numbers in `attack "takeback"` of her `bad-night` block.
Every attack that can come back tells it each blow as it lands (`threw(kind, at)`), so a new attack of hers needs that line too.
From the second part on, a stab that seeks the jelly (`seek`) comes down between the waves, so remembering her blows is not enough there.
It ends every second combo (`gives`), and `scar` is the light where each blow fell.
Stories `bosses/bad-night-underbell`, `mire/underbell-taken-back-*`, `mire/underbell-takes-a-combo-back`

Everything she lets out she takes back: an attack goes out on her breath out and comes home on her breath in.
Her springs are solved exactly for any step, so she moves alike at 20, 30 and 60 frames a second (`mire/underbell-whole-fight-at-any-frame-rate`).
Trees and tall plants between the eye and her thin out (`aside` in `src/mire-water.js`), so anything tall and new in the bog needs it too.
Stories: `mire/underbell-*` in `src/stories/underbell.js`, with `underFight`, `startUnder` and `underHold` in `src/stories/kit.js`

## The Underbell's arrival

Covers: (the hush): her breaths quicken in the night's last minute;
at the night's end all goes silent and falls asleep, the bog drains into her, and the current carries the jelly along her nearest root on to her, about 3 s, with no fade and no cut

`src/mire-hush.js` (`Hush`, which is `mire.hush`: `block()` is the stage's Boss block;
`at(t)` sets everything but the jelly from the time alone, `ride()` is the jelly's;
`FOOT`: where it is set down, `HERS`: how much of the ground is hers), and `src/mire-land.js` and `src/mire-water.js` (`uFall`: how far the water has sunk, one number read by `tide` in JS and in the shaders;
`uHer`: inside it plants, leaves and roots are gone and the mud is bare);
it wakes her fight body, `mire.her`;
looks are `--mire-hush-…` in `content/look.css`

`mire.refill(k)`, 0..1, brings the water back clear, and `reset` undoes it all.
Any Boss block may use the same words (run.js `startBossIntro`, `updateBossIntro`): `silent` (sound and music stop),
`sleeps(x, z)` (bugs and Elites lie down, after that many s, and are not killed;
`lull` in `src/enemies.js` and `src/elites.js`, `doze` in an Elite's own file),
`carried()` (no fade, no teleport, no cut) and `view` (the camera it eases into).
Stories `mire/hush-…`, `mire/underbell-arrives` (`src/stories/mire-hush.js`)

## The Underbell's sounds

Covers: (the Sourmere's Boss): her breath, her arms, the Toll, the seeds, the lamps, the held breath, and her healing

The `under…` methods in `src/sfx.js` (after the Tanglecrown's), made from `glass`, `bubbles`, `moan` (her voice) and `LAMPS` (the eight lamps' chord), all beside `swell`;
the fight,
`src/underbell.js`, plays them

Nineteen of them (her arms, breath, moans, the Toll, the seeds, her rim, the drop) have recordings over them once the pack `boss-underbell` is in: wet cloth, rubber, mud and one bell under water, with what is worked out in `src/sfx.js` a third as loud under them.
Her lamps, the lost jellies, the held breath, the healing and the Elderbell's heartbeat stay worked out: they ring, and what hits does not.
Her blows may be 0.29 s apart, so `under-fall` and `under-stab` takes stay under 0.4 s.
On Dec 30 the owner chose to turn her quieter attacks up: each came up by 0.6 of what it was under -27 dB (10 dB at most), and the Toll, its answer, the drop and the close stayed as they were.
`sound/underbell-sounds-are-recorded` measures every take against what it lies over: that lift within 2 dB, a phone's share (above 400 Hz) no more than 2 dB lower, and each blow loudest on its moment.
Her breaths and moans are `yields`, not `urgent`: her fight has up to six takes sounding at once, and at six the jelly's own hit takes a voice from one of these or is silent (`sound/underbell-sounds-leave-room-for-the-jellys-hits`).
`underSpokes` stays worked out: no attack of hers plays it since her patterns changed.
Everything sits round D, the Elderbell's note: minor while she is sick, major once she heals (`underBloom`).
An attack or its tell keeps 85% of its energy above 400 Hz, the rest 45%;
one given `secs` is silent by then, and `underIn`, `underHold` and `underTollBack` (1.6 s) stop dead.
A new one goes into `ALL` in its stories: `sound/underbell-*` (`src/stories/underbell-sounds.js`)
