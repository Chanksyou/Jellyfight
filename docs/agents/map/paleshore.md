# The Paleshore (act 3 of the new world)

## The Paleshore

Covers: (`?shore=1`, or `?shore=7` for always number 7): the moonlit salt the bog runs out into, an act 3 to be, in place of act 1's apartment

`src/shore.js` (puts it together, on the jungle's Weave, plants, ripples and river;
`PARTS`: what each part that lives in a file of its own may give back),
`src/shore-land.js` (the pan and its plates, the hill in the middle, the terraces, three high grounds made for three Elites (`make`: `steps`, `towers`, `mirror`), the dry channels, the brine pools, the bog's black fingers, and `third` and `when`: which high ground wakes a spot, and how soon;
`places`: the stacked pools, the reef, the crystal crater and the dunes, one on each side of the map;
`springs`: five spots that are awake from the first;
`heap`: level ground kept clear by the stepped high ground's pools for the Shellwarden's shells),
`src/shore-salt.js` (the ground: cracks that carry light, plates, faces, the film of water that is a mirror, and the minerals that colour it (`tintPicture`, `--shore-mineral-…`);
`SALT`: `awakeAt` and `glassAt` for every shader),
`src/shore-mirror.js` (how a thing that stands by still water is drawn upside down in it, only where water stands at its height: the green of `hills.map`;
`mostlyBy`: how high the water about a place stands;
story `shore/nothing-is-mirrored-out-of-water`),
`src/shore-water.js` (`Brine`: the pools, their salt rafts, and the colour each wakes in;
`Channel`: the river, only where it has come),
`src/shore-horizon.js` (sky, moon, stars, the line of dawn, what stands far off),
`src/shore-plants.js` (glasswort, saltbloom, dry stubs, and the bog's mosses at the start),
`src/shore-salts.js` (what the salt has made and keeps),
`src/shore-trees.js` (the dead trees and the deep root),
`src/shore-birds.js` (Rosewades),
`src/shore-shells.js` (Shellkin, Sleepers, sea sparks),
`src/shore-thin.js` (thin salt),
`src/shore-reef.js` (the lagoon's corals and fish),
`src/shore-pools.js` (what runs and lives on the stacked pools, and the springs),
`src/shore-crystals.js` (the crater),
`src/shore-bones.js` (the dunes and what lies in them),
`src/shore-air.js` (blown salt, and what crosses the sky);
`--shore-quiet` in `content/look.css` (how far all its scenery sinks into the haze behind a fight, and how much its blown salt thins: `uHush` in `hazeAt`,
`src/jungle-shader.js`;
what fights is built from the Shore's `uniforms`, where it is 0;
a new part takes `ctx.uniforms`, where it is not), colours are `--shore-…` in `content/look.css`, each standing in for the `--jungle-…` one of the same name (`--shore-corrupt`: the corruption is a gritty pinkish magenta here, and nothing else on the shore may be pink)

Scenery stays behind what fights: less busy and less bright than a bug, and nothing harmless as big as one.
Hidden: the switch is in `src/experiments.js`, the branch in `src/boot.js`.
Act 3's bugs come out here at act 3's toughness (`night: 3`), hitting as hard as there (`bugPower`, on every new act's stage;
a Boss's hit is multiplied by nothing on any new act, `bossPower: 1`, so its `dmg` in `content/bosses.kdl` is the Health it takes;
everything else hits by `power`: run.js `hitPower`), with act 3's Wasp nests on the dead trees (`nestSpots` in `src/shore-trees.js`), and every run in it is a dev run.
A beaten Elite whose `spec.top` is a high ground's number lets that ground's river go (`wake(i)`;
by hand: `&awake=1`, `2` or `3` in the address, or `APT.jungle.wake(0)` in the console), and `shore_wakes` goes out on the bus.
Stories `shore/…` with `shore: true`, in a page of their own (`?shore=7`, a phone)

## The Paleshore's river

Covers: the cleft it rises in, its level water, the film down steep rock, its falls and where they land, its nose as it comes

`src/shore-river.js` (`ShoreRiver`: `surface`, `curtains`;
`bodyAt`: its water, clear at the edges, deep in the middle, with the sky in it in streaks that slide with the flow;
`bendAt`: the river and the top of its fall as one body;
`drop`: one strand of a fall, from its own lip to what is under it;
`strandsOf`: a layer of them, whose feet are one edge, or go over into the film below;
`left`, `right`, `splay`: how wide a fall is, by the streams above and below it;
`tipAt`: how far it has come;
`CALM`: how much its small quick things show, less close to the jelly and none far off, so the bugs stand out),
`src/shore-land.js` (`carve`: the bed;
`notch`: the cleft in the rim, `LIP`, `RISES`),
`src/shore-salt.js` (`bank`: the soaked ground beside it),
`src/shore-water.js` (`Channel`: shows it;
`Brine`: the standing pools), look.css `--shore-river-*`

Two draws a channel, about 11,500 triangles at most.
Stories `shore/every-fall-lands-on-what-is-under-it`, `shore/no-river-ends-in-a-cut`, `shore/the-river-is-clear-water`, `shore/no-pool-hangs-over-its-lip` in `src/stories/shore-river.js`

## The Paleshore's stacked pools and living springs

Covers: the basins, what runs over them, what lives on them

`src/shore-pools.js` (`lipsOf`, `runsOf`: where a lip shows;
`carveStone`: lips, curtains, stalactites, columns;
`outletsOf`, `runWater`: sheets, threads, drips, rings, rills;
`feedSprings`: the light, bubbles and mist of all five springs;
`LIFE`, `Life`: limpets, glass fry, skippers;
`ROVERS`, `SHOAL` and `roam`: how many of those live out in the brine instead, wherever the player is;
`pour`: a spill and what it sets off), the basins in `src/shore-land.js` (`basinsOf`, `brimful`), look.css `--shore-pools-*`

stories `shore/the-pools-…`, `shore/the-stacked-pools-…`, `shore/a-basin-…`, `shore/the-fry-…`, `shore/fry-and-skippers-…`, `shore/what-sits-…`, `shore/a-bug-in-a-pool-…`

## The Paleshore's air and sky

Covers: gusts, mist, blown salt, puffs, the salt devil, drifting seeds, glimmers and moths;
and what crosses the sky

`src/shore-air.js` (`Air`: `roll` the gusts, whose front `gustAt` here and in `shore-salt.js` (`uGust`) tells to everything that answers, `light` where mist lies, `makeVeil` the mist and the salt a gust lifts, `blow` the streamers, `stir` what cuts them, `burst` a landing, `raise`/`whirl`/`breakUp` the devil, `sail` seeds, `columnsOf` where glimmers go up, `gather`/`flutter` moths),
`src/shore-horizon.js` (`SKY`: the sky that the dome, the brine and the salt film share;
`skyline` the far layers;
`Heavens`: cloud over the moon, shooting stars, birds, lightning;
`Great`: the shadow of something vast that goes over, `ctx.great`),
`content/look.css` (`--shore-air-*`, `--shore-gust`, `--shore-veil`, `--shore-great`;
`--shore-wild-pace`: how fast the Saltlings, flying Rosewades, Glasswings and moths live, story `shore/small-fliers-go-gently`)

It hurts nothing, and lies under Warnings.
At most 7 draws and 12,000 triangles.
Stories in `src/stories/shore-air.js`

## The Paleshore's bones in the dunes

Covers: the skeleton, the light along its spine, Sandhoppers, the Mole-eel, the flowers and perches once awake

`src/shore-bones.js` (`skull`, `growBones`;
`Bones`: `run`, `shake`, `hopper`, `dig`, `wake`;
`BANDS` and `follow`: all but the first band of Sandhoppers live on the open salt, wherever the player goes),
`src/shore-land.js` (`lying` and the dunes in `shape`),
`content/look.css` (`--shore-bone*`, `--shore-rag*`)

At most 6 draws and 28,000 triangles.
Stories `shore/bones-*`, `shore/hoppers-…` in `src/stories/shore-bones.js`

## The Paleshore's crystal crater

Covers: what grows there, how it rings, its Glasswings and Lapidaries

`src/shore-crystals.js` (`growCrystals` places them;
`HABITS`: what each is like, clear, lined, layered, milky, worn or brown, its tone and its sheen;
`deal`: never the same as those beside it;
`Crater`: `ring`, `pass`, `wave`, `fly`, `stir`, `graze`),
`content/look.css` (`--shore-crystal-*`)

At most 5 draws and 28,000 triangles.
Stories `shore/crystals-*`, `shore/glasswings-…` in `src/stories/shore-crystals.js`

## The Paleshore's reef

Covers: its coral, what shuts when the jelly comes, its fish, clams and starfish, and the dead coral that comes back

`src/shore-reef.js` (`KINDS`: one function for each build of coral or animal;
`plant`: what stands where;
`Reef.pick`: which of three grades of each piece is drawn;
`hit`, `wave`, `feel`: the map of how shut each spot is;
`swim`, `creep`, `drift`: fish, starfish and clams, spawn),
`src/shore-land.js` (`places`: the lagoon, its `knolls` and `saddles`),
`content/look.css` (`--shore-reef-*`)

Never pink or red-violet, and what is warm stays pale.
At most 7 draws and 40,000 triangles.
Stories `shore/reef-*` in `src/stories/shore-reef.js`

## The Paleshore's plants

Covers: what grows where, how it comes out of the salt, asleep and awake

`src/shore-plants.js` (`SHORE_PLANTS`: the kinds, each with how wide it breaks the crust, `foot`;
`GARDENS`: which of them grow at each place, the first one leading;
`drifts`: lays them out in bands along what stands up, the pools, the river and the roads' shoulders, tallest at the edge, with low cushions under them;
`settled`: leans each as the ground does, and takes away what would float, clip (`stoneOver`: what is solid, from above), stand on a road or stand alone;
`crust`: the plates of salt it lifted;
`rootMarks`: what is rooted, drawn into the blue of the ground's `uPaint`;
`suitShore`: lays each leaf on the ground under it, blends its foot into the salt, and asleep and awake, the jolt and the seed of a landing),
`src/shore-salt.js` (`uGrown`: how the ground answers that blue: moss under the thick of a drift, damp earth round the rest),
`src/shore.js` (`Spot`: what a spot is like, for them to choose by;
`ROOM`: triangles for all of them),
`content/look.css` (`--shore-plant-dusk`, `--shore-plant-light`, `--shore-plant-quiet`: what keeps them behind the bugs;
`--shore-root-earth`, `--shore-root-ground`, `--shore-root-foot`)

At most 16 draws.
Nothing pink, red or hot orange: those belong to corruption and Warnings.
Quieter than the bugs, and still near the jelly.
Stories in `src/stories/shore-plants.js`

## The Paleshore's dead trees and the Elderbell's deep root

`src/shore-trees.js` (`WAYS`: the seven builds;
`placeTrees`: where they stand and which ways each may fall;
`grow`: how one is grown;
`STOOD`: the fall, in the vertex shader;
`LIFE`: what comes up on them;
`look`: only the trees in the camera's view are drawn, and beyond `PLAIN` with fewer sides;
`buildRoot`: the root), reflections `src/shore-mirror.js`, shadows read by `src/shore-salt.js` (`uTrees`),
`content/look.css` (`--shore-wood-*`, `--shore-root-*`)

A tree falls only by a channel opened with `wake(i)`, one at a time and never on to the jelly;
one where `awakeAt` is 1 from the start lives and stays up.
Birds land on `ctx.perches`. 8 draws, at most 45,000 triangles.
Stories `shore/dead-trees-*`, `shore/deep-root-walked-over` (`src/stories/shore-trees.js`)

## The Paleshore's salt

Covers: the Stillclaw asleep under the hill, the salt towers and the Shy in their holes, the Stopped in their blocks

`src/shore-salts.js` (`Stillclaw`: its parts, breath, `stir`, `knock`, and `sleeper.parts` with `pose()` for its Boss fight;
`tower`, `arch`;
`Shy`;
`Grades`: what is far off is drawn coarser, and slides into it unseen;
`STOPPED`: the blocks' shader),
`content/look.css` (`--shore-shell-*`, `--shore-deep-light`, `--shore-weed`, `--shore-flesh`, `--shore-ice`, `--shore-stopped-*`)

Scenery that stops the jelly (`solids`), and that a bug climbs (`userData.crawl`).
Where a road runs up the hill the shell lies flat in the ground, so a Warning is drawn over it.
Nothing stands on a road, a bed, the start or the middle of a high ground.
At most 12 draws and 34,000 triangles.
Stories `shore/salt-stands-clear`, `shore/the-stopped-answer-once`, `shore/the-sleeper-stirs`, `shore/the-shy-go-in`, `shore/salt-is-solid`

## The Paleshore's small life

Covers: the Shellkin (hermit crabs), the shrimp clouds and the sea sparks

`src/shore-shells.js` (`SHELLS`: the shapes of the shells and husks;
`crabShape` and `CRAB_VERTEX`: the crab and how it moves;
`Shellkin`: where they may walk (`chart`), where families live (`settle`, by `land.springs` first), what frightens them (`sense`, `fright`), what draws them (`beckon`), the shell chain (`leave`, `begin`, `queue`, `swap`);
`Brood`: the clouds and the strings of sparks),
`content/look.css` (`--shore-kin-…`, `--shore-husk`, `--shore-sleeper…`, `--shore-spark`)

Scenery: it can't be hurt and hurts nothing.
All of it is up from the first second (`ctx.livelyAt`), and more of it where a river has come (`ctx.awakeAt`): one more family about, all of a pool's shrimp and not half, its sparks twice as often.
Families go where the player is (`follow`: set down again only where the picture does not reach, then in on foot) and keep to open salt (`veiled`: what a plant hangs over);
`NEAR`, `WARY`: how close the jelly may come;
`--shore-kin-light`: how well they stand out.
`clouds()` gives the middles of the shrimp clouds, for the birds.
Never pink or magenta (the corruption) nor hot orange (a Warning), and the shrimp never make a ring or a filled patch. 7 draws, at most 25,000 triangles in view.
Stories `shore/shellkin…` (`shore/shellkin-are-where-the-player-is` counts them in the picture over a first minute),
`shore/the-shell-chain…`, `shore/small-life…`, `shore/sleepers…`, `shore/sea-sparks…`

## The small crabs of the Paleshore's open salt

Covers: their colonies, holes and pellet rows, how they feed, wave, quarrel, tidy, march to another ground, run for their holes and fetch home what a fallen bug leaves

`src/shore-scuttle.js` (`MANY`, `settle`: how many colonies and where, along the roads first;
`chart`: where a crab may go;
`crabShape` and `CRAB_VERTEX`: the crab and how it moves;
`LIES_FRAGMENT`: holes, pellets, heaps, crumbs and shade;
`watch`, `sense`, `alarm`: what frightens them, from how far, and how it spreads;
`live`: a crab's jobs;
`FINE`, `COARSE`, `LYING`: the most that is drawn), colours and size `--shore-scuttle-*` in `content/look.css`;
its stories: `src/stories/shore-scuttle.js`

## How big the Paleshore's harmless animals are, and how near the jelly they come

Sizes: the `size:` (`long:` for fish, `S` for Shellkin) where each file deals out its animals (`src/shore-bones.js`,
`src/shore-crystals.js`,
`src/shore-pools.js`,
`src/shore-reef.js`,
`src/shore-shells.js`,
`src/shore-air.js`);
the Rosewades by `--shore-bird-size` in `content/look.css`

They are background: nothing harmless that moves is over 5 cm long (the smallest bugs are 6) but the Rosewades, which stand off instead.
They may flee, hide or look on from a way off;
none runs at the jelly, circles it or crosses a fight.
Story `shore/harmless-life-is-small`

## The Rosewades, the Paleshore's wading birds

Covers: where they live, how they sleep, look up, step away, feed and turn colour, march, go up together from a bug, go round a flock at a time, perch, and fly round together

`src/shore-birds.js` (`BIG`, from `--shore-bird-size`: how big they are, and every distance of theirs goes by it;
`roosts` picks where they live: two or three flocks of four or five, in open shallows that the most of the roads see with no ground, rock or tree between, never in the reef;
`hides` keeps tall plants out of that line (`settled` in `src/shore-plants.js` asks it);
`rangeOf` is where they may walk, `ROAD` off the roads and `GROUND` off the middle of a fighting ground;
`POSE` holds the poses, a new one is one entry;
`settle` is how a night begins: most are up and feeding before any river has come (`NAPS`: one in how many is not), but dull (`--shore-bird-dull`);
`asleep`, `look`, `leave`, `waking`, `feed`, `marching`, `perched` and `fly` are what a bird can be doing;
`flush` sends a whole flock up from a bug;
`plan` is a flight's path, `outing` one flock's round every minute or two;
`birdShape` is the one shape, laid along each bird's joints in the shader);
shrimp from the shells part's `clouds()`, perches from `ctx.perches`;
looks in `content/look.css` (`--shore-bird-*`;
`--shore-bird-light`: how far they stand out from what is behind them)

Stories `shore/birds-*` (`shore/birds-in-sight-of-the-roads` counts them in the picture: seen from the roads, and never much of it)

## The Saltlings, the Paleshore's flock of tiny pale waders

Covers: how they come into the picture, fly as one body, settle and feed, lift off, make way for the jelly and the bugs;
and the Pin, the small hunter that stoops at them

`src/shore-flock.js` (`plan` is what the flock does as one: `enter` from outside the picture, `ways` the places it goes through there, `find` and `comeDown` its landing, `leave`;
it goes by the jelly on one side and never round it;
`place` is where the sheet they fly in has each bird;
`move` is one bird's flying, landing, running and pecking;
`look` and `ROOM` are who they make way for, and by how much;
`stoop` is the Pin;
`survey` is the land as they know it;
`birdShape` the one shape, its wings beaten in the shader);
it goes by where the player looks (`view.eye`, `view.sees`);
looks in `content/look.css` (`--shore-flock`: how many, and how big;
`--shore-flock-*`: their colours and light).
Two draws, at most 5,000 triangles on a phone, half as many birds on Low;
nothing is made while it plays

Stories `shore/flock-*`

## The Paleshore's thin salt

Covers: the clear skins over pockets of brine that break when you land on them

`src/shore-thin.js` (`THIN`: every number, and its switch: what lands on it and what is too heavy breaks it, `lands`, `heavy`), the pockets in `src/shore-land.js` (`thins`);
look.css `--shore-thin`

Stories `shore/thin-salt-*`.
Salt that grew on whoever stood still was tried and taken out (Chan, 2026-12-25): `shore/standing-still-grows-nothing` keeps it out

## What lives under the Paleshore's salt

Covers: the shoals in its standing pools, the strings of small lights in its cracks

`src/shore-under.js` (`poolsOf`: which water has fish, how many and what size, never a living spring's;
`Shoals`: one mind to a shoal, `choose`, `startle`, `leap`;
`crackNet`: the cracks as a net of ways;
`Motes`: a string: `come`, `next` (which way on),
`pourFrom`), how a fish shows through rafts and past the bank from `src/shore-water.js` (`RAFT`, `BED`), how a light fills a crack from `src/shore-salt.js` (`wander`, `CRACK`);
look.css `--shore-under*`

Stories in `src/stories/shore-under.js` (`shore/under-*`).
The lights stay small, warm and separate, and put themselves out before the tide: a cold light in the cracks is its Warning

## The Paleshore's natural hazard, the tide held under the salt

Covers: the swell that runs out from the hill, and the water that bursts up through thin salt

`src/shore-tide.js` (`TIDE`: every number: how often, how fast, the bulge, what it hurts and throws;
`Tide`: the swell and the bursts;
`BITS`: the soft bits of water a geyser is made of, moved in the shader), the bulge and its bubbles in the thin salt's shader in `src/shore-thin.js`, the light in the cracks in `src/shore-salt.js` (`uSwell`), where the patches lie in `src/shore-land.js` (`thins`), sounds `tide-*` in `src/shore-sound.js`, look.css `--shore-tide*`

A hazard and not an attack: cold white, no Warning.
Only between Bosses (`explore`), and never where the river has come.
Stories `shore/tide-*`, `shore/thin-salt-*` (`src/stories/shore-thin.js`)

## The Paleshore's dry lightning

Covers: which tall thing is struck, its sparks, the bolt, the charge in the water

`src/shore-bolt.js` (`BOLT`: every number;
`tall`: what can be struck;
`fair`: where;
`catch`: whom it hurts;
`spark`: what is drawn, ribbons and round glows made anew every few hundredths of a second), sounds `bolt-*` in `src/shore-sound.js`, look.css `--shore-bolt`

A hazard and not an attack: cold blue, no Warning.
It takes the breath of the hill the tide leaves out (`TIDE.every`), so they never come together.
Stories `shore/lightning-*` (`src/stories/shore-bolt.js`)

## What the Paleshore sounds like

Covers: its bed asleep and awake and in each of its places, the bog's last toads, a river let go, its small sounds, the salt under the jelly;
what is alive near and far, its calls, its flocks, crabs, fry and the great one

`src/ambience.js` (`SHORE`, `SALT_WIND`, `SURF`, `LAPS`, `TICKING`, `cricket`, `GLASS`, `DUNES`;
`worked`: a layer of many small things worked out once and played by one voice, `grains` with it;
`swarm`: many wings or feet in one voice;
`away`: far off;
`SCALE`: the one scale all of it is tuned to;
`asNeeded`: a layer is only there while it can be heard;
`ONCE.shore`: crabs, drips, wings, plops and `shore-call`, whose `VOICES` answer each other, more of them with each third that wakes),
`src/shore.js` (`hears`: what reaches the jelly, and how far into each place it is),
`src/shore-sound.js` (`SOUNDS`: one entry for each `bus.emit('shore_sound', { what, pos, hard, note })`, with its `level`, `reach`, `gap`, `takes` and `long`;
`own`: it is of the jelly itself, so a fight does not turn it down;
`moves`: it goes from side to side by itself;
`MANY`: the most of the scenery's at once;
`mood`: `wide`, how far the bed draws in with bugs about, and `hush`, the small things holding still under `great-shadow`;
also the river's crack, steps, going into water and landings)

All of it is synthesised.
Stories in `src/stories/shore-sound.js`

## The Paleshore's own bugs

Covers: the Bee fly, Camel spider and its Salt worm, Bombardier beetle, Potter wasp and its pots, and Shore earwig that stand in for the Dragonfly, Praying mantis, Horsehair worm, Stag beetle, Wasp, Wasp nest and Cockroach

`src/shore-bugs.js` (bodies and motion;
loaded only on the shore, by `bugs()` in `src/shore.js`),
`src/native-kit.js` (shared parts),
`buildWorm` and `buildWasp` in `src/critters.js` (the worm's and wasp's motion, given other parts),
`src/boil-shots.js` (the beetle's hose of boiling shots),
`bug … in="shore"` in `content/worlds/wild.kdl`

The ids stay `dragonfly`, `mantis`, `worm`, `beetle`, `wasp`, `nest`, `roach` (the earwig is only in the Stillclaw's swarm);
Health, size and XP are `content/enemies.kdl`'s (touch damage too, unless the line has a `dmg=`), attacks are the line's own: `stitch`, `shadow` with `swat`, `metronome`, `hose` (`src/words.js`;
the rest of each in `src/enemies.js`).
None of them marks the ground;
only the worm's `burst` does.
Look: `--stitch-…`, `--shadow-dust`, `--tick-…`, `--boil-…`, `--hostile-stitch`, `--hostile-boil`, `--salt-worm-thick`, `--guts-<model>`.
Stories: `src/stories/shore-bugs.js`, `words/stitch`, `words/shadow`, `words/hose`, `words/metronome`, `vocabulary/world-bugs`.

## The Wrackhound, the Paleshore's hyena

Covers: how it moves, its reflection that runs ahead of it, the rows it makes of it (`abreast`), its salt beads, its slip, its pack, its healing, and what it does once well;
and the dead it keeps in salt

`src/wrackhound.js` (`Wrackhound`: moves are keyframes read over `STAND`, `WAKE`, `PACK`, `slipKeys`, `HEAL` and each attack's own `Start`;
its body follows them on springs, `FLOW`, a row a channel: how fast, how loose, how much it leads;
`shove` knocks one of them, for a push-off, a stop or a flinch;
its hips follow its chest, `hip`;
walking, its back moves from where its feet are, in `draw`;
`pick` chooses by where you are, every third runs till it slips;
`lanes` are its runs, each shown, then run by a reflection, then by the body, only where there is water to show it (`wet`);
`lead` runs it in the gap of the row that is going by it, and springs it across to the next one's;
`alone` is what it does with its dead before it sees you;
`src/elites.js` only decides when it may attack, through `e.brain`),
`src/wrackhound-life.js` (healed, it wanders to a new spot between acts, never one of its last two;
a new thing for it to do is one entry in `ACTS`),
`src/wrackhound-model.js` (its body: baked skin and fur,
`assets/wrackhound.bin.gz`, bent by bones in the vertex shader;
its own reflection and up to three loose ones, `ghosts`;
the rows of hounds, `pack`, one draw;
a new channel is one entry in `REST`;
one hard throw of its coat is `whip` (how hard) and `wave` (how far down it that has got), read by `at_` in `solve`, by its mane (`fling`) and by its `shake`;
its ears and tail are loose, `flop`;
its lip lifts off its teeth by `snarl`;
how fine each part is drawn is asked as it is drawn, by how far the eye is: `skinCut`, `coatCut`, look.css `--wrackhound-close`, `--wrackhound-glass-gone`),
`src/wrackhound-dead.js` (`Dead`: past jellies and beetles standing in salt round its ground;
`thaw` lets them go;
every shape has a lighter set of triangles for further off, `few`, given up within `--wrackhound-dead-close`),
`tools/wrackhound/` (how the body is sculpted and baked, in Blender);
numbers in `content/elites.kdl` (`wrackhound`);
looks in `content/look.css` (`--wrackhound-*`, `--hostile-wrackhound`;
its corruption is `src/shore-mark.js`);
sounds `wrack*` in `src/sfx.js` and the pack `elite-wrackhound`

`test=#true` keeps it out of the Treasure book until the shore is a real act.
Its body comes down before the shore is built (`load` in its row of `ELITES`, `loadShore` in `src/shore.js`).
Stories: `src/stories/wrackhound.js` (`shore/wrackhound-*`)

## The Saltwright, the Paleshore's mason

Covers: how it moves, its three attacks, the plates of salt it kicks up, its stuck hammer, its change, its healing, and what it does once well

`src/saltwright.js` (`Saltwright`: moves are keyframes read over `STAND`, `ALONE`, `WAKE`, `SHOW`, `stuckKeys`, `HEAL` and each attack's own `Start`;
what its weight does by itself (tipping, swaying, the wave down its back, a hit rocking it) is the springs in `draw`, and a move takes over from the last at its speed (`cut`);
`pick` chooses by where you are, every third the double strike;
`open` and `runway` keep it on its ground;
`src/elites.js` only decides when it may attack, through `e.brain`),
`src/saltwright-plates.js` (`Plates`: a plate's outline as the salt's shader draws it, its Warning's shape `cover`, what stands on it `hits`, the slab that flies up, `kick`, and the light standing up out of every crack, `seams`;
it copies the bend of the cracks from `src/shore-salt.js`, so change both), the Warning shape `plate` in `src/vfx.js`,
`src/saltwright-life.js` (healed, it wanders to a new spot between acts, never one of its last two;
a new thing for it to do is one entry in `ACTS`),
`src/saltwright-sculpt.js` (its parts modelled once) and `src/saltwright-model.js` (its body: bones worked out each frame, bent in the shader;
a new channel is one entry in `REST`;
`coarse` draws it in fewer triangles the smaller it is on the screen, `COARSER` in the sculpt and `--saltwright-detail`);
numbers in `content/elites.kdl` (`saltwright`);
looks in `content/look.css` (`--saltwright-*`, `--hostile-saltwright`;
its corruption is the shore's own `--shore-corrupt*` through `src/shore-mark.js`);
sounds `salt*` in `src/sfx.js` and the pack `elite-saltwright`

`test=#true` keeps it out of the Treasure book until the shore is a real act.
A circle or lane must be left at a new jelly's own pace once it locks (`shore/saltwright-the-second-hit-sticks`).
Its cracks (`answer`) come far enough apart that any jump over one is down again in time for the next (`shore/saltwright-every-jump-lands-in-time`;
`jumps` and `spare` in kit.js measure it for any attack you hop).
It never jolts between two moves (`shore/saltwright-moves-with-its-whole-body`).
What its back does behind every blow is `heave` in `src/saltwright.js` (its tail up, stamped down `STAMP` s ahead, its rings bunching from tail to shoulders) with `stamp` and `skid`;
a new blow calls all three (`shore/saltwright-its-whole-body-is-behind-a-blow`).
The floor Warning of its `answer` is kept faint (`--saltwright-ground-*`) because the light in the cracks is the attack: it runs out from under its fists (`shore/saltwright-its-cracks-light-from-its-fists`).
Stories: `src/stories/saltwright.js` (`shore/saltwright-*`)

## The Shellwarden, the Paleshore's octopus Elite

Covers: how she moves, her four attacks, her stuck or knotted arms, her frenzy, her healing, her shell heap and the crabs she feeds from it

`src/shellwarden.js` (`Shellwarden`: moves are keyframes, worn softly: `FLOW` is how fast each channel follows its keys and how long it swings after;
`heave` throws her weight that way for a frame, `eyeOn` is where she looks, eyes first, then head, then body;
`pick` chooses by where you are, the second and every third after it one that leaves her open, by turns: `thicket` (arms down in a knot) and the long Reach (arms stuck);
`thicket` brings her arms up round the jelly, `foothold` finds each a place clear of rock, brink, heap and body, `fallLen` how far it can fall there: `shore/shellwarden-thicket-is-read-not-outrun` has a jelly that reads the floor (`reader`);
`rope` sweeps one arm round like a clock's hand, hopped like the Saltwright's cracks: `shore/shellwarden-one-hop-clears-one-pass`),
`src/shellwarden-arms.js` (`Arms`: eight arms with no joints, each a chain of points that walks, rears, slams, grabs, lies stuck, or goes under the ground and comes up elsewhere: `burrow`),
`src/shellwarden-model.js` (her skin drawn along those chains in the vertex shader;
a new channel is one entry in `REST`;
`drawByEye` draws her and her shells in fewer triangles the smaller they are on screen, `--shellwarden-detail-*`),
`src/shellwarden-mesh.js` (made by `tools/shellwarden-sculpt.py`, never by hand),
`src/shellwarden-ripples.js` (`SlapRipples`: the ripples her slaps send out, one draw for all;
how far, how fast and how high are `ripple*=` on `reach`),
`src/shellwarden-shells.js` (`Shells`: the heap and the shells she throws;
`Shellkin`: the three hermit crabs),
`src/shellwarden-life.js` (healed: a new thing for her to do is one entry in `ACTS`);
numbers in `content/elites.kdl` (`shellwarden`);
looks in `content/look.css` (`--shellwarden-*`, `--hostile-shellwarden`;
her corruption is `src/shore-mark.js`);
sounds `shell*` in `src/sfx.js` and the pack `elite-shellwarden`

`test=#true` keeps her out of the Treasure book until the shore is a real act.
She waits on the high ground made as `steps` (`ELITES` in `src/shore.js`), her heap on `land.heap`.
Stories: `src/stories/shellwarden.js` and `src/stories/shellwarden-life.js` (`shore/shellwarden-*`)

## The corruption on the Paleshore's own Elites

Covers: (the Wrackhound, the Saltwright, the Shellwarden): gritty pinkish magenta streaks, one look for all three;
and which high ground each waits on

`src/shore-mark.js` (`MARK`: `shoreMark` for skin, `markAt` for fur),
`ELITES` and `elites()` in `src/shore.js` (a row each),
`--shore-corrupt*` and `--shore-mark-look` in `look.css`.
Warnings on the shore never use that magenta: `--hostile-wrackhound` is crimson, `--hostile-saltwright` orange, `--hostile-shellwarden` purple

Each Elite is a file set of its own, as the Sourmere's are

## The Stillclaw, the Paleshore's Boss

Covers: (`?shore=1`, `?shore=7`): how it stands up at the night's end, its pan, its attacks, the salt it leaves standing, the three jellies it wears, its swarm, and its ending

`src/stillclaw.js` (`Stillclaw`: `next()` picks the attack;
`mark` lays a Warning, `struck` hits the jelly, `carry` keeps the jelly in the pan and out of the salt),
`src/stillclaw-attacks.js` (one method per state),
`src/stillclaw-stare.js` (`STARE`: Dead Still, on a Bad Night only, by a clock of its own;
`wish` in `src/player.js` is how hard the jelly is told to move, which is all it looks at),
`src/stillclaw-salt.js` (`Salt`: the pieces that stand, `most` at once),
`src/stillclaw-crust.js` (`Crust`: the shells of salt on its swarm, and what grows on the jelly in the Offer),
`src/stillclaw-worn.js` (`Worn`: the jellies on its back: the player's own last three, `pastSelves` in `src/deaths.js`, each with its type's attack if the six have it, the rest dealt (`draw`), never two alike;
`leaves` says which you broke;
one function per jelly in `CASTS`;
`aside` decides whether shots hit a jelly or the crab),
`src/stillclaw-worn-looks.js` (`WornLooks`: their bells, in a dead one's own colours by `--stillclaw-worn-own`, the light in them their attack's, what lies on the ground, what flies),
`src/stillclaw-model.js` (its body and the small soft crab inside it, moved by springs, posed by what the fight writes in `want`, `claws` and `legs`),
`src/stillclaw-skin.js` (draws it in one: its shape is baked by `tools/stillclaw/bake.py` into `assets/stillclaw.bin.gz`),
`src/stillclaw-rise.js` (`Rise`, which is `shore.rise`: `block()` is the stage's Boss block, `at(t)` the arrival),
`src/stillclaw-ride.js` (the plates that tip, and the way the jelly slides in),
`src/stillclaw-end.js` (the ending),
`src/stillclaw-pan.js` (`Pan`: the floor, the shore's own ground moved, and its look),
`src/stillclaw-dread.js` (`Dread`: what its blows do to the shore: `quake`, `scar`, `spray`, `kick`, and the night, the salt storm and its heartbeat, `dark`, `gust`, `beat`);
the view that comes round by itself to keep it before the jelly is `toward` in `src/camera.js` (`--stillclaw-camera-turn`);
numbers in `content/bosses.kdl` (`stillclaw`);
looks in `content/look.css` (`--stillclaw-*`, `--hostile-stillclaw`);
sounds are the `still…` methods in `src/sfx.js`

What it puts down, stays: every attack leaves salt, uses it or breaks it.
Stories: `shore/stillclaw-*` in `src/stories/stillclaw.js`, `-body.js`, `-dread.js`, `-rise.js` and `-worn.js`, `sound/stillclaw-*` in `src/stories/stillclaw-sounds.js`, with `stillFight`, `startStill` and `stillHold` in `src/stories/kit.js`
