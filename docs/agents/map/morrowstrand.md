# The Morrowstrand (act 4 of the new world)

## The Morrowstrand

Covers: (`?coast=1`, or `?coast=7` for always number 7): sand and the open sea before sunrise, an act 4 to be, in place of act 1's apartment

`src/coast.js` (puts it together, on the jungle's Weave, plants, ripples and river;
`PARTS`: what each part that lives in a file of its own may give back;
`ELITES`: its own Elites, each to its high ground;
`Spot`: what the plants choose their ground by),
`src/coast-land.js` (`makeCoast`: the beach, the creeks, the lagoon, the deep bay, the black reef, three high grounds made for three Elites (`make`: `columns`, `dune`, `comb`), the trails, and what kind of rock or sand lies where),
`src/coast-swell.js` (`Swell`: when each wave gets where, how high it stands there and where it breaks, the same for the shaders and for the jelly's feet;
`uLong`: the long wave),
`src/coast-sea.js` (`Sea`: the water inside the map and the ocean out to the horizon),
`src/coast-sand.js` (the ground: ripples, wet sand, the hem of light a wave leaves, and the rocks' surfaces),
`src/coast-horizon.js` (the sky and the dawn, `uDawn`);
colours are `--coast-…` in `content/look.css`, each standing in for the `--jungle-…` one of the same name (`--coast-corrupt`: the corruption is mother-of-pearl here;
`--coast-quiet`: how much of the haze lies over near scenery so that a fight stands out: whatever fights or warns takes `uHush` 0)

Hidden: the switch is in `src/experiments.js`, the branch in `src/boot.js`.
Act 4's bugs come out here (`night: 4`), no Elites and no Boss yet (`openEnd`), and every run in it is a dev run.
A beaten Elite whose `spec.top` is a high ground's number brings the dawn on by a third (`wake(i)`;
by hand: `&awake=1`, `2` or `3` in the address, or `APT.jungle.wake(0)` in the console).
Stories `coast/…` with `coast: true`, in a page of their own (`?coast=7`, a phone);
they hold its hazards back (`fresh({ weather: true })` lets them come)

## The Morrowstrand's rocks

Covers: the black columns, the old stone and its arch, the teeth in the surf, the old cliff, the few plates of salt left by its foot

`src/coast-rocks.js` (`buildRocks`: five meshes laid over the land, and the unseen ones the jelly stands on;
it also makes `uDrawn`, how high the ground is drawn: lower than it is stood on where a rock covers it, `uBeds`, the sandstone's beds by height, and `uPits`, the wind's holes),
`src/coast-sand.js` (`ROCK`: what the three rocks look like close up, for the meshes and the ground alike;
`rockPicture`: which rock is where)

A story holds the rocks to five draws and 30,000 triangles.
A solid with `userData.structural` keeps the camera in front of it.
Stories in `src/stories/coast-rocks.js`

## The Morrowstrand's plants, and the animals rooted like them

Covers: kelp and eelgrass in the bay, sea pens, fan worms and tube anemones in the lagoon, beadlets, wrack and crust on the black reef, marram, sea oats, holly and goatsfoot on the sand, thrift and samphire on the old stone, glasswort at the foot of the old cliff

`src/coast-plants.js` (`COAST_PLANTS`: a row a kind, with where its groups come up (`where`), where any one of it may stand (`holds`), which way it is combed and what it takes from the swell (`lives`);
`placed` and `settled`: called round `grow` in `src/coast.js`;
`suitCoast`: the swell, the dawn, shutting for the jelly and for bugs, and kelp parting and grass lying down so the jelly is never hidden, put into the jungle's plant shader;
`likesRim`: what grows on the old cliff);
`spotter` in `src/coast.js` says what a spot is like;
colours are `--coast-plant-…` in `content/look.css`;
the most triangles they may take is `ROOM` in `src/coast.js`

Stories `coast/every-plant-keeps-to-its-ground` (six coasts),
`coast/no-plant-in-a-rock-or-the-way`, `coast/the-feeders-shut-and-open-again`, `coast/no-plant-hides-the-jelly`, `coast/the-plants-are-a-small-share` in `src/stories/coast-plants.js`.
It draws with shapes from `src/shore-plants.js` (`SHORE_PLANTS`' thrift, amberwort and glasswort, `ribbon`, `card`, `fingered`): a change there shows here

## The Morrowstrand's Well, the hole in the middle

Covers: its shaft, the lights and the Loosed in it, the mist off it, and the long breath that comes up it when an Elite lets go

`src/coast-well.js` (`WATER`: one disc whose shader works out the whole shaft;
`MIST_V`, `SPARK_V`;
`BREATH`: how long one is), look.css `--coast-well-*`

There is no hole in the ground: it is flat there, so nothing falls in.
Stories `coast/the-well-*` (`src/stories/coast-well.js`)

## The Morrowstrand's lights far out at sea, one for each time the Farbell was beaten

`src/coast-homes.js` (`places`: where each lies, those seen from the start first;
`HOMES_KEY`, `TEST_KEY`: the two tallies), look.css `--coast-home`, `--coast-home-look`;
the win is told by `got_home` (`src/farbell-home.js`, as the jelly leaps out at sea)

A dev run's win (Dev tools, or the act opened by its own address) counts only in `jellyrun.homes.test`, which no backup carries (`src/move-progress.js` `SKIP`);
of two saves the higher `jellyrun.homes` is kept (`src/cloud-save.js`).
`?coast=7&homes=12` shows twelve and saves nothing.
The usual view looks too steeply down to see them: tilt it to its lowest.
Stories `coast/a-light-at-sea-for-each-win`, `coast/a-win-here-counts-for-no-record` in `src/stories/coast-homes.js`

## The Morrowstrand's natural hazards: the long wave, the slip, sinking sand

`src/coast-hazards.js` (`buildHazards`: the part, and what holds them back);
the long wave: rules, white water and the grip it carries with `src/coast-wave.js` (`WAVE`, `Grip`), its shape and timing `src/coast-swell.js` (`LONG`, `uSurge`), its front on the water `src/coast-sea.js`;
the slip `src/coast-slip.js` (`SLIP`, `faces`: the crests that can go), drawn by `src/coast-sand.js` (`sandMaterial`, `RUN`;
`SLIP` for what only the slip has: its cracks and trickles, `splitAt` and `rillAt` in `src/coast-slip.js`, and its lumpy front);
sinking sand `src/coast-sinks.js` (`SINK`), where it lies `src/coast-land.js` (`sinks`), its look `gives` and `swirlAt` in `src/coast-sand.js`

Numbers in the table at the top of each file;
colours `--coast-wave`, `--coast-hopper`, `--coast-dust`, `--coast-sink`;
looks `--coast-slip-look`, `--coast-sink-look`.
Stories `coast/long-wave-…`, `coast/slip-…`, `coast/sinking-sand-…`, `coast/hazards-…` in `src/stories/coast-hazards.js`, and how the two sands look in `src/stories/coast-sand-looks.js`

## The Morrowstrand's strandline, and the small life in the pools of the black reef

`src/coast-wrack.js` (`buildWrack`, one mesh and the bells: `SHAPES`, how each kind of shell, weed, stick and creature is modelled;
`LAID`, how big each is and how it lies;
`strand`, the three lines of drift: the wet tideline, the wrack, a hand above the last place any water gets to (`waves`, from `swell.longShare`), and the old line;
`stones`;
`pools`;
`greatThings`, the driftwood tree, the ribs and the line of dry bells, which stand in `ctx.rooted`, and the first two in `ctx.solids`;
`drift`, sand heaped against them, which raises `land.H` before the ground is made;
`pick`, what is drawn each frame and how finely);
looks `--coast-wrack-…` in `content/look.css`

Stories `coast/wrack-…`, `coast/the-wrack-costs-little`, `coast/the-great-things-…`, `coast/the-sea-brings-something-of-each-world` in `src/stories/coast-wrack.js`

## The Morrowstrand's life on the sand: ghost crabs, runners, hatchlings

`src/coast-walkers.js` (`buildWalkers`: the part itself, one frame of all of it, their sounds);
one file a creature: `src/coast-crabs.js` (`Crabs`, their holes;
`laid`: how a thing lies on sloping ground),
`src/coast-runners.js` (`Runners`, the flocks),
`src/coast-hatchlings.js` (`Hatchlings`;
`wayDown`: the way to the sea from every square);
`src/coast-walk.js` (what they share: `Ground`, where a small thing may be, and `deep` / `soon`, when a wave will be there;
`springs`;
`Shape`, `many`, the shader pieces;
`Marks`, all that lies on the sand in one draw)

Stories `coast/crabs-…`, `coast/the-flock-…`, `coast/hatchlings-…`, `coast/nothing-pops-on-the-sand`, `coast/a-new-night-puts-the-beach-back`, `coast/the-walkers-cost-little` in `src/stories/coast-walkers.js`

## The Morrowstrand's life in the water

Covers: shoals, rays, the Loosed, and what passes far out

`src/coast-swimmers.js`: `Life` is what they all do, with no drawing in it (`SHOALS`: which water each shoal is in, how many, and whether it goes up the creek;
`rays` and the `beds` they lie in;
`loosed`, all but two of them out at sea;
`back` and `birds`, one at a time),
`Swimmers` draws it in five draws just after the sea, each thing dimmed by the water over it (`seen`) and wavering with the water's top (`bent`);
`buildSwimmers` makes both.
Looks are `--coast-swim-…` in `content/look.css` (the Loosed share `--coast-well-loosed` with the Well's;
`--coast-swim-back-every`: how often the far back comes up).
Sounds go out as `coast_sound` of kind `fish-flick`, `ray-lift` and `far-blow`

Stories `coast/what-swims-stays-under-water`, `a-shoal-parts-round-the-jelly`, `fish-bolt-from-a-bug`, `a-ray-lies-down-elsewhere`, `the-loosed-keep-to-the-sea`, `far-out-one-thing-at-a-time`, `a-new-night-puts-the-swimmers-back` in `src/stories/coast-swimmers.js`

## The Morrowstrand's air, and what goes from under the jelly's feet

Covers: the haar (ribbons of sea mist), the lights that go inland from the Well, the flock, sand hoppers and sparks, sand smoking along the ground in a gust, and the voices (what is heard every few seconds)

`src/coast-air.js` (`Air`: `drift` the mist and the lights, `fly` the flock, `kick` and `leap` the hoppers, `speak` which sound is next, `census` what of it is about, for whoever counts;
four draws), the blown sand `src/coast-sand.js` (`uBlown`), its sounds in `src/coast-sound.js` (`far-plover` to `comb-horn`), look.css `--coast-air-*`

The game's camera looks steeply down at under two metres of ground, so all of it is low and close by;
what is far off or in the sky is never seen in play.
Nothing may pop: what drifts comes and goes at `REACH`, where it is faded out.
All of it goes with the coast's one wind, which always blows in off the sea (`src/coast.js` gives `Wind` its way).
It harms nobody, steps back near a bug, and the flock never crosses a fight.
Stories `coast/the-air-is-never-empty`, `coast/the-air-costs-little`, `coast/the-air-makes-room`, `coast/nothing-in-the-air-pops`

## What the Morrowstrand sounds like

Covers: the surf, the wind in its high grounds, the Well, its places, its small sounds, the sand under the jelly

`src/ambience.js` (`COAST`, `SEA_WIND`, `WELL_SONG`, `ONCE.coast`),
`src/coast.js` (`hears`: what reaches the jelly.
The surf is asked of `src/coast-swell.js`, so a wave is heard when it is seen to land),
`src/coast-sound.js` (`SOUNDS`: one entry for each `bus.emit('coast_sound', { kind, pos, size })`;
played by `sound` in `src/shore-sound.js`)

All of it is synthesised.
What is over is unplugged (`playing` in `src/ambience.js`, from each entry's `long`), so give a sound that lasts over half a second its `long`: story `sound/what-is-over-is-unplugged`.
Stories in `src/stories/coast-sound.js`

## The Morrowstrand's own bugs

Covers: the Sea firefly, Ribbon-winged lacewing and Mantis shrimp that stand in for the Firefly, Monarch butterfly and Cicada

`src/coast-bugs.js` (bodies and motion;
loaded only on the coast, by `bugs()` in `src/coast.js`),
`src/native-kit.js` (shared parts),
`src/light-strings.js` (the sea firefly's string of lights),
`src/sand-devils.js` (the lacewing's sand devil),
`src/snap-bubbles.js` (the shrimp's bubble),
`bug … in="coast"` in `content/worlds/wild.kdl`

The ids stay `firefly`, `butterfly`, `cicada`;
Health, size and XP are `content/enemies.kdl`'s (touch damage too, unless the line has a `dmg=`), attacks are the line's own: `light-string`, `sand-devil`, `burrow heaves= bubble=` (`src/words.js`;
thrown from `src/enemies.js`).
None of the three marks the ground (the owner, Dec 31: "so many warning indicators"): the lights, the devil's lean and the heaving heap are the signs.
How many times the heap heaves is `HEAVE` in `src/coast-bugs.js` and `heaves=` on the bug's line: change both.
Look: `--sea-light-…`, `--devil-…`, `--snap-pale`, `--shrimp-sand`, `--guts-<model>`.
Stories: `src/stories/coast-bugs.js`, `vocabulary/world-bugs`.

## The Holdfast, the Morrowstrand's marine iguana, on the Black Stair

Covers: how it moves, its seven attacks and how many rounds of each, what it keeps of your hits and gives back, its change, its healing, and its days once well

`src/holdfast.js` (`Holdfast`: `pick` chooses by where you are, never the same twice running;
each attack is a `Start` with its keyframes and a function that plays it, and `goesOn` starts its next round (`times=`, `angryTimes=`, `again=`, `link=` in the kdl;
`locks` keeps the walk out of every round as long as the first's);
`prowl` is how it goes round you between them;
`keep` lights a spine for a hit, `hold` pays them back;
`backs` keeps its hips on the rock;
its Brine: `side_` chooses a side it can breathe from with cover in reach of you, `raise` and `fells` the columns, `strip` and `behind` where it is dry;
`findEdges` is where it can climb),
`src/holdfast-model.js` (its bones: hips, tail and feet follow its chest by springs;
`SIZE` is how big it is drawn, all else in there is in its own metres) and `src/holdfast-sculpt.js` (its skin, head, horns, teeth, crest and old skin, in three cuts of triangles that `drawByEye` picks from),
`src/holdfast-stone.js` (columns it breaks and stands up, the snapped ones where it pays (`spike`), all in the cliff's own rock (`ROCK`,
`src/coast-sand.js`);
`Brine`: the plumes out of its nostrils, each let go as its nose passes, so `WHIP` in `src/holdfast.js` times its head and them together, and `over` tells the hit where they have got to: `coast/holdfast-its-brine-leaves-its-nose`),
`src/holdfast-life.js` (healed: the sea, the highest column, the small crabs),
`src/holdfast-sound.js`;
numbers in the `holdfast` block of `content/elites.kdl`, looks `--holdfast-*` and `--hostile-holdfast` in `look.css`, its fight's view `--holdfast-camera-*`

The taller columns its Butt runs into are `rocks.tall`, made by `stoodUp` in `src/coast-rocks.js`.
Bright red goes pink under the usual Warning glow, so its own is `--holdfast-warning-glow`.
Stories `coast/holdfast-*` in `src/stories/holdfast.js`;
run them on other coasts too (`?coast=3`, `12`), its rock differs

## The Nightmantle, the Morrowstrand's manta ray

Covers: how it flies and swims in its dune, its seven attacks, how its head watches you and it stays out of the sand, the slide that buries it, its healing, and what it does once well

`src/nightmantle.js` (the fight: `play` and the `keys` of each move, `FLOW`: the springs its body follows them on, `pick`: which attack, `landing` and `runs`: how its Warnings keep to its ground;
`ahead`: where you will be, which every attack but its stars aims at on the even blows of a string;
`undertow`: the ring it swims round you with a wall of sand behind it, `settling`: that wall falling;
`soft`: its body is not solid while it goes through the sand;
`firm`: when its skin is laid over the sand;
`SIGN`: the shape its constellation makes),
`src/nightmantle-sculpt.js` (its shape: wings, teeth, thorns, horns, brows, eyes, tail, and the three cuts of it drawn by how big it is on screen),
`src/nightmantle-model.js` (the body, bent along where it has been: `uWing`, `uTail`;
`uMove` and `uMore`: its neck, scowl, thorns, torn edge;
its night skin, pearl plates, stars, gills, the light that leaks from it, its shadow),
`src/nightmantle-sand.js` (what the sand does: `uMound` over it, `uCuts` furrows, `uDish`, `uPit` with its mouth in it, `uHeap`, the grains, the light it pours `pour`, the constellation that goes up `sign`, the wall it shuts you in with `wall`, and the streaks off its wingtips `trail`),
`src/nightmantle-life.js` (`ACTS`: an entry for each thing it does once well), the brow it brings down `brow` and `shed` in `src/coast-slip.js`, sounds `mantle-…` in `src/coast-sound.js`, numbers `nightmantle` in `content/elites.kdl`, looks `--nightmantle-…` and `--hostile-nightmantle` in `content/look.css`

Test only (`?coast=1`, its high ground is the great dune).
Its body is one draw;
the two patches of ground are drawn only while they move.
Stories `coast/nightmantle-…` (`src/stories/nightmantle.js`;
`shut` plays one undertow against a jelly that swims by a rule you give it)

## The Broodkeeper, the Morrowstrand's sea dragon father Elite

Covers: his six attacks, the threats between them (`THREATS`), the chains when he is angry, the spines he throws (`fly`), the weed he hides in, his torn leaves, his healing, and the young he lets go

`src/broodkeeper.js` (`Broodkeeper`: what his ground is like (`survey`: his wall, his arch, where he may hang, where the weed stands), moves as keyframes worn softly (`FLOW`),
`pick`, one function a move, `weed`: all of it bows with the wind and he bows late, `shrug`: the wind that blows you off his wall, `cut` and `cutLane`: his Warnings end where the ground does;
`site`: where there is room for his figure of eight),
`src/broodkeeper-eight.js` (that figure: `along`, `inside`, and over it, in one draw, the torn `water` he drags up, the `WEEDS` ribbons streaming after him, and the walls of water that close a loop),
`src/broodkeeper-model.js` (`REST`: every channel he can move by;
his spine is a ribbon with a memory: `LATE` is how late each part does what his head did, `PAST` how much he remembers, `clear` what keeps him off the ground;
his skin hung on a spine in the vertex shader, his leaves and the weed two instanced draws, each tip on a spring;
his shaders: skin, eyes, mouth, leaves),
`src/broodkeeper-skin.js` (the shapes: `SHAPE` how thick he is, `relief` his plates and brow, horns, teeth, spines, fins, eggs, and `growLimb`, a limb of leaves;
each twice over, near and far),
`src/broodkeeper-life.js` (`ACTS`: what he does once he is well;
`hatch`, `fly`), the low holed wall and its arch on top of the Comb: `pipes` in `src/coast-rocks.js`, his sounds `brood-…` in `src/coast-sound.js` (`SONG`: the Comb's notes;
`growl` his throat, `reed` his cry, `bones` and `ratchet` his clicking, `thump` his weight, `wet` his jaws;
`brood-stir` and `brood-rustle` under size 0.5 are him well, with no threat in them), numbers in the `broodkeeper` block of `content/elites.kdl`, `--broodkeeper-*` in `look.css`

Stories `coast/broodkeeper-*` in `src/stories/broodkeeper.js` and `broodkeeper-life.js` (`startBrood` in `kit.js`), his sounds in `coast/broodkeeper-sounds-carry` (`coast-sound.js`).
His Warnings are `--hostile-broodkeeper`;
the pearl on him is `--coast-corrupt`

## The Farbell's arena and arrival

Covers: (the Morrowstrand's Boss, `?coast=1`): the sea going out in the night's last seconds, the ride at the night's end, the level floor that is a mirror, the walls of sea (`wall`), the drowned lying out on the sea floor, how its Boss walks in (`walkIn`), the sea coming home (`back`)

`src/farbell-tide.js` (its last shape and what the floor shows of it: `src/farbell-sea.js`);
the Well stays open in it (`uWell`,
`src/coast-well.js`);
joined to the stage in `src/coast.js` (`tide`);
look values `--farbell-…` in `content/look.css`;
stories `coast/farbell-…` (`src/stories/farbell-tide.js`)

## The Farbell's body

Covers: the first soldier (how it stands, walks, skips, leaps, lashes, is stunned and ends), what the wet sand shows of it, and the 14 past selves;
a pale Farbell is drawn as one of them

`src/farbell-model.js` (`Soldier`: told what to do through `at`, `face`, `air`, `want`, `ribs`, `lash`, `throwing`, `wince`;
`want.rage` 0 to 1: how angry it stands;
`want.big`: how many times its own size it stands (`look big` of `boss "farbell"` in `content/bosses.kdl`, stages 1 and 2);
`likeness`: its size under the floor, and from about 2 up the great one, `Great`, with arms of its own;
in the fight `under` in `src/farbell.js` sets it: a true reflection at first, then the great one, growing as the first bar runs out (`look from`, `stirs`, `size`;
story `coast/farbell-reflection-grows-as-it-is-hurt`);
`Selves`: `list`, where `own` is one's own colours, shown while it has no side and when it is `freed`);
`content/look.css` (`--farbell-ivory`, `--farbell-glass`, `--farbell-pearl`, `--farbell-look`, `--farbell-pale`, `--farbell-selves`, `--farbell-selves-size`, `--farbell-selves-own`, `--farbell-horn`, `--farbell-abyss`, `--farbell-size`, `--farbell-likeness-size`, `--farbell-likeness-look`);
stories `coast/farbell-stands-over-you-in-the-duel` (`src/stories/farbell.js`) and, in `src/stories/farbell-body.js`: `coast/farbell-costs-little`, `-moves-alike-at-any-frame-rate`, `-never-jumps`, `-feet-stay-where-they-are-put`, `-is-hit-where-it-is-drawn`, `-lash-reaches-65-cm`, `-great-one-stays-under-the-floor`, `-past-selves-are-whole-bells`, `-a-pale-one-is-known-only-by-the-floor`

## The Farbell's great arms

Covers: (stages 1 and 2): how they look, bend, break the floor and hit

`src/farbell-arms.js` (`Arms`: `take`, `pool`, `splash`;
one arm's `pose`, `swims`, `breaks`, `sink`, `touches`), what they do `src/farbell-attacks.js` (`strike`: `sweep`, `slap`, `grab`, `hand`, `fling`;
`watches`: what they do between;
`FOLLOWS`, `plan`: which attack follows which in stage 1);
numbers `content/bosses.kdl` (`boss "farbell"`: `pairs`, `arms`, `slap`, `grasp`, `swipe`), look `--farbell-arm-…` in `content/look.css`;
stories `coast/farbell-arms-…`, `-grasp-goes-where-you-go`, `-skip-ends-in-a-slap`, `-lash-after-a-drop-has-its-arms`, `-a-mark-can-be-walked-out-of`, `-one-attack-calls-the-next`

Four draws, only while one is out.
Their skin is the great one's (`Great` in `src/farbell-model.js`): change both

## The Farbell's fight

Covers: (the Morrowstrand's Boss): what it does and when, its four parts and the Health bar of each, the others and whose side each is on, its end

`content/bosses.kdl` (`boss "farbell"`: every number),
`src/farbell.js` (`Farbell`: `left`, `bar`, `health`: `hp` counts all four bars together, `bars` in the kdl shares it out, and `damage` never takes more than what is left of one;
the HUD draws them from `boss_health`'s `bars` and `cells`;
`rest`, `mirror`, `reach`, `stalk`, `square` move it as the jelly moves;
`chances` and `pick` choose in stage 1;
in stages 2 and 3 it fights in set combos: `strings` takes the next one, `next` plays it step by step, `limp` is the opening at its end;
`onBeat` keeps an attack in the song's time, `landing` puts a blow of stage 2 on a beat or half beat;
`sideWith`, `lose`, `stand` keep the others;
`sign`, `struck` are its Warnings and hits),
`src/farbell-attacks.js` (`ATTACKS`: stages 1 and 2, with what only the crowd does, `rush`, `rank` and `among`;
`lays` and `overlay`: a second attack over the one going on;
`ahead`: where the jelly will be;
`spokes`: wedges all round in one draw;
and `Mark`: one of the others as a target),
`src/farbell-two.js` (`TWO`: Two of You, in stages 1 and 2 on a Bad Night only, by a clock of its own;
`Double`: the other one of you, the jelly's own look built once more, turned round `mid`;
a strike with `twin` hurts the jelly whichever of the two stands in it),
`src/farbell-last.js` (`LAST`: stage 3, every blow of it on a beat (`toll`, `march`, `drowned`, `undertow`, `longwave`;
`pressed`: how much more it does as its bar goes down), and the end;
`REST3`: how the bell stands;
`swallow`: it comes down over everything, and part 4 begins;
`ends`: the last scene, and `daybreak`: the sun, look values `--farbell-day-…`),
`src/farbell-sea.js` (`Standing`: the bell of water, its face and its two eyes (`eyeAt`), its mouth, its arms and its lights;
`bell` in `src/farbell-last.js` moves it, `walks` its arms, `fury` is its mood)

It comes from the walked-in body in `src/farbell-model.js` and stands on the floor of `src/farbell-tide.js`.
Its Warning color is `--hostile-farbell`.
Its music is the recording `music-farbell` alone (`track` in `block()` of `src/farbell-tide.js`;
`music` is null, so nothing plays while that loads).
`ctx.selves` (`selves` in `src/run.js`: what each new world Boss's `leaves()` said as it died) says how each past self was left (`whole`, `used`, `broken`) and so which side it starts on.
The crowd is the player's own dead (`pastSelves` in `src/deaths.js`;
`own` in `crowd`), the rest nobody's;
stories `coast/farbell-the-others-are-your-dead`, `-reads-how-the-run-left-them`, with `withDead` in `src/stories/kit.js`.
The combos are plain text, `combos` of `boss "farbell"` (`a+b`: b laid over a), how long it lies open after one `spent`, how close together the laid-over blows come `laid`.
Its combos and their pace are guarded by `coast/farbell-fights-in-combos-on-the-beat`, `-keeps-coming`, and `-crowd-can-be-dodged`, `-bell-can-be-dodged` and `-wild-bell-can-be-dodged` (every attack of them, with +30% Move speed).
Stories `coast/farbell-…` (`src/stories/farbell.js`;
`bellFight`, `startBell` and `beatBell` in `src/stories/kit.js`)

## Inside the Farbell

Covers: (the last part of its fight): its heart in the middle, which takes so many hits and throws the jelly back to the wall at each, what strikes meanwhile and on which beat, the walls that beat, darken and close in

`src/farbell-inside.js` (`INSIDE`: `inside`, one frame of it;
`reached`, `hits`, `throwsBack`;
`rounds` and `ROUNDS`: what comes on which beat, harder as it loses, each an `in_…`;
`Inner`: the skin, the hands and the line on the floor);
every number in `inside`, `pulse`, `pounds`, `drip` and `swim` of `boss "farbell"` (`content/bosses.kdl`);
look values `--farbell-inside-…`

The skin bulges round the lens, so it is never seen from outside.
`src/farbell-last.js` enters it (`swallow`) and leaves it (`let_out`).
Stories `coast/farbell-last-part-is-so-many-hits`, `-closes-in-around-you`, `-inside-keeps-the-beat`, `-inside-can-be-danced`

## What the Farbell sounds like

Covers: the sea leaving, its duel, the others getting up, the bell of water, each Warning

`src/farbell-sound.js` (`FARBELL`, put into `SOUNDS` in `src/coast-sound.js`: one entry for each `farbell-…` name.
`size` is seconds for `farbell-ribs` and `farbell-undertow`, which arms for `farbell-lash`, whose side for `farbell-chooses`)

Its attacks and its voice (`RECORDED` in the same file) are recordings laid over the synthesised sound, which stays under them at about a third;
the rest is synthesised only.
The recordings are the `boss-farbell` pack in `tools/sounds.json`.
How such a sound is layered: [Designing combat sounds](../combat-sound-design.md).
`record` in `src/recorded.js` lays them, here and for the Holdfast, the Broodkeeper and the Nightmantle (packs `elite-holdfast`, `elite-broodkeeper`, `elite-nightmantle`;
stories `coast/elite-…` in `src/stories/recorded.js`).
Stories `coast/farbell-sound…` in `src/stories/farbell-sound.js` hold its levels, lengths and that no two Warnings are alike.
Its last body, the standing water, is `src/farbell-sea.js`

## The way out

Covers: the last few seconds of the game, after the Farbell's end, when the jelly swims out to the open sea

`src/farbell-home.js` (`wayHome`: the one path, through the open bay and between the surf rocks;
`HOME`: `sails`, one frame of it, `others`, who swims along, `sees`, the camera), begun by `ends` in `src/farbell-last.js`;
numbers `home` in `boss "farbell"` (`content/bosses.kdl`: `take` s if you push all the way, `idle` s if nobody does);
look values `--farbell-home-…`

It is a `cut` (`stepBossCut` in `src/main.js`), so play holds still and nothing opens over it.
`outro = true` on a Boss: its ending says itself when it is over (`onBossDead` in `src/run.js`).
Stories `coast/farbell-swim-out…` (`src/stories/farbell.js`)
