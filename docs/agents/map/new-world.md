# What the new world's four lands share

## A new world run ("Again, Little Light") through its four acts

`WORLDS` in `src/stages.js` is their order, each a page of its own address;
`nav.open` there leaves the apartment in a way that Back still finds it but the browser does not keep its page, and its graphics memory, behind the new world (story `world-pick/the-apartment-is-not-kept-behind`);
`src/run.js` `wildRun` says whether a run is a real one (from the jungle on, no Dev tools), and only then is `dev` false there, so what a run may save asks `dev` in either world;
stories `wild/a-real-run-counts` and `coast/a-real-run-counts`.
Achievements about the apartment's own things carry `apartment: true` (`src/achievements.js`).
`wild` is 1 to 4 there and 0 in the apartment, `act` its act number (`stage.id` is 1 in all four),
`nextAct` what follows its Boss, and `actComplete` takes the jelly on with everything it carries.
Kept apart from an apartment run under `jellyrun.wild` with the number of the land it grew (`keepWild`, `keptWild`, `goOn`);
a stage's `regrow(beaten)` wakes what its beaten Elites woke when a run is picked up.

## Its own camera and jelly size

`--new-world-<name>` in `content/look.css` stands in for `--<name>` on the new world's pages (`newWorldLook` in `src/look.js`, called by `src/boot.js` before anything reads a value);
the apartment never sees it.
Used for the view (`--new-world-camera-distance`, `-phone`, `--new-world-camera-tilt`: further back and flatter, for the hills) and the jelly (`--new-world-jelly-scale`: its real size, hits and walls included, the same on a phone and a desktop because they share a leaderboard).
It is drawn at that size and no bigger (`--new-world-jelly-draw` and `--new-world-phone-jelly-draw` are 1), so what you see is what is hit.
The fights' own views (`--<elite>-camera-*`) are not changed by it.
Stories `jungle/`, `mire/`, `shore/` and `coast/the-jelly-is-as-big-as-it-looks`

## The new world's loading card

Covers: ("Tap to wake"): the place's name over a picture of it while an act loads, and the one tap that turns sound on, brings Android's full screen back and starts the act

`src/place-card.js` (`placeCard`: `open`, `ready`, `close`, `fail`;
its pictures are `land`: the photographs `assets/ui/places/<land>-far/mid/near.webp`, taken again with `node tools/place-plates.mjs` after a change to how a land looks, with that land's `LIFE` between them;
only transform and opacity move);
its small line says how the land just left went (`behind`, from `carry.behind`, which `actComplete` in `src/run.js` sets as it goes straight on, no screen between);
opened as `src/boot.js` starts, on a page of the new world with a run to go on with;
`diveIn`, `inPlay` and `lockRefused` in `src/main.js` start and close it;
`.place` in `index.html` keeps the apartment's loading picture away until it is in;
colours `--place-<world>-*` in `content/look.css`.
Loading steps and progress are still `JF_LOAD`.
Stories `phone/a-place-of-the-new-world-waits-for-one-tap`, `phone/a-place-of-the-new-world-is-a-photograph-that-moves`, `menu/a-place-of-the-new-world-waits-for-one-click`;
the apartment's own way in, `phone/next-act-starts-full-screen`

## The living scene behind the new world's level-up and Treasure picks

`src/wild-pick.js` (`WildPick`: `open`, `send`, `burst`, `take`, `give`, `leave`, `close`, `covers`;
`PICK_CSS`, the look of both picks);
where things stand on them is the first block of `CSS` in `src/ui.js`.
`src/spin-screen.js` calls `send` (a light for each reel, timed to its stop) and `burst` (as it lands), and `take` (as the reels leave);
`src/ui.js` calls `open`, `give` (in `handOver`),
`leave` (in `outro`) and `close`.
`content/look.css` (`--wild-pick-*`;
the lands' colours are the loading card's `--place-*`)

The land is one opaque picture,
`assets/ui/pick/<land>-land.webp`, with the loading card's life over it (`landScene` in `src/place-card.js`).
`tools/pick-land.py` stacks it from the loading card's three layers, the mist, the stars and the shade: run it again after `tools/place-plates.mjs`.
Don't put full-screen see-through layers back: a phone blends each one again on every frame (story `spin/wild-scene-is-light`).
The game itself isn't drawn from the frame after a pick opens until one is taken (`covers`;
`GAME.frame` in `src/main.js`): its last frame stands under the fade.
The scene stands behind the modal, so it lives on from the reels to the cards and through a reroll.
Each land's growth in `assets/ui/pick/` (`<land>-strand` over the pods, `-root` down the rows, `-spray` in the corners, `-calyx` round each icon) is drawn by `tools/pick-art.py` (Blender's `bpy`;
`--only=mire-spray`, `--draft`).
The first column holds the one who gives (`HERO`).
On a level-up it is the Underbell seen from under her rim: `under-bell.webp` and `under-arms.webp`, photographs of the real model (`tools/pick-underbell.mjs`;
take them again when her look changes).
On a Treasure pick it is the pod: `pod-*.webp`, six parts cut out of the painting `pod.webp` (`tools/pick-pod.py`, which prints where each sits: `PARTS`).
The player's own jelly is never drawn there: it can look like anything.
The reels and the choices share their places (`--pick-*`, `--row`, `--icon` in `src/ui.js`), so change a size for both at once.
`take` keeps where the title and each choice stood, and `give` glides the new ones from there.
While the scene covers the screen (`covers`),
`src/main.js` doesn't draw the game and times the reels at full rate.
Growth stays off the titles, the cards' words and the odds.
Only `transform` and `opacity` move.
Reduce effects fades, and throws no light.
Stories `spin/wild-scene`, `spin/wild-choices-in-place`, `spin/wild-reveals`, `phone/pick-cards-fill-the-screen`

## The pick of a world after the jelly pick, or on a new player's first Play

Covers: ("Where will you wake?")

`src/world-pick.js` (every word in `WORDS`, the two cards, keys and taps;
`IDS` is their order and `NEWEST` the one selected, big, as it opens),
`src/world-pick-shader.js` (how each card moves: the pictures' light, creatures and depth), look.css `--worlds-*`;
`src/main.js` `startRun` opens it and asks before a kept run of the picked world is replaced.
The cards are photographs of the real game with their depth,
`assets/ui/worlds/*.webp`: take them again with `node tools/world-plates.mjs` after a change to how the living room or the jungle's start looks.

## How each act of the new world opens

Covers: (the hover in over the land, the jelly's way in: over the fall, down the root, on a wave;
its walk in with Reduce effects)

`src/act-opening.js` (`Flight`: the ways the camera may take and the check that one is clear of ground, rock and branches;
`WalkIn`: the swamp's, the shore's and the coast's opening;
how the jelly comes in meanwhile is `src/act-arrival.js`: `FallIn`, `RootIn`, whose root `src/shore-trees.js` draws, and `WaveIn`, whose sheet of water it draws;
the jungle's is `src/jungle-birth.js`), drawn in place of the run by `stepOpening` in `src/main.js`.
A mesh whose thin branches have no collider gets `userData.branches = true` so the flight keeps clear of them.
Times and room: `--opening-*` and `--arrive-*` in `content/look.css`.
Stories: `*/opens-with-a-flight-and-comes-in-as-it-left`, `*/reduce-effects-opens-without-the-flight` (`src/stories/act-opening.js`),
`jungle/the-elderbell-lets-the-jelly-go`

## The voice over how each act of the new world opens

`src/opening-voice.js` (`OpeningVoice`: keeps the opening's own seconds, waits under the pause menu, fades when it's hurried), driven by `stepOpening` in `src/main.js`;
the act's music ducks while it `leads` (`updateMusic`).
One recording per act,
`assets/audio/opening-<the stage's bed>.mp3` (its own file, not in a sound pack).
Level and fade: `--opening-voice-*` in `content/look.css`.
Story: `sound/the-openings-voice`

## The ball of gold light that goes from the Elderbell to a coming Treasure, in all four lands of the new world

`src/treasure-seed.js` (`TreasureSeed`: `find` the way, `time` how long it takes, `send` lays its trail, `update` moves it on its beat, presses the leaves and dims the teal lights);
where it comes from: each land's `this.sower` (`src/jungle.js`: the Elderbell's own roots;
`src/mire.js`,
`src/shore.js`,
`src/coast.js`: in over the edge along her one root, `ElderRoot`'s `line`, the last 7 m of the way at most, `LIGHT_WAY`);
when it goes: `sow` in `src/run.js`, for a stage with a `sower`;
the pod's slower growing in `src/pickups.js` (`sown`);
`sfx.seedRun`;
look.css `--seed-*`;
clips `seed-to-treasure` and `seed-to-treasure-mire`, `-shore`, `-coast` in `tools/clips/scenes.js`

It is counted back from when the Treasure is due, so its pod is on time.
Stories `jungle/`, `mire/`, `shore/` and `coast/a-light-leads-to-each-treasure`

## The corrupted stump, toadstool, salt crystal or shell that holds each scheduled Treasure (a Blight), in all four lands of the new world

How it stands, takes its 4 hits, breaks and throws out its bugs: `src/blights.js` (`Blight`, one for the run: `show`, `damage`, `release`, `shrivel`);
which bugs come out of the first, second and so on, its name, and its times: `blights` in `content/waves.kdl` (read by `compileWaves` in `src/content.js`);
its size is `SCALE` in `src/blight-looks.js`, and its heartbeat `--blight-pulse`, `-pulse-glow` and `-heart-rate` in `content/look.css` (Reduce effects keeps a faint glow and no swelling);
where one may stand (ground level out to its foot, or the nearest place that is): `footing` and `levelSpot` in `src/run.js`, `LEVEL`;
how the corruption creeps in over the Treasure's light before it stands, and the light that says which way: `src/blight-creep.js` (`Creep`),
`born` below 0 in `src/blights.js`, `--blight-creep-*`, story `jungle/the-corruption-closes-over-the-light`;
how it thins away while it is between the camera and the jelly: `hides` in `src/blights.js`, `--blight-veil`;
its four shapes, how they are cut in pieces, and the shader that throws the pieces and opens the cracks: `src/blight-looks.js` (`SHAPES`, `cut`, `blightLook`);
its skin close up is the land's own ground (photo scans, `closeUp` in `src/jungle-shader.js` and `grit` in `src/jungle-textures.js`): each part says which picture it wears, how big, how strong, how much moss or algae grows on it and how rough it is (`part`, `SKIN`, `WEAR`),
with shade baked into its corners (`shade`);
the corruption in it is a few veins that climb from its foot and glow in the cracks (`SEEP`, `--blight-vein`, `--blight-seep`): real colours first, never a glow all over;
when it comes: `scheduleTreasures`, `blightDue` and `blightFreed` in `src/run.js`;
its mark on the minimap (thorns round a gold dot): `blight` in `src/hud.js`;
a first run's two stops about it: `blight` and `blightMap` in `src/first-run.js`;
`sfx.blightRise`, `blightCrack`, `blightBreak`;
look.css `--blight-*`

To attacks it is a target like an Elite (`enemies.addProxy`), so anything that looks for Elites by `proxy` finds it too: Wanted leaves it out by its `conf`.
A Burn, Poison, Bleed or trail never counts as a hit, and hits closer together than `gap` are one.
Its Treasure is `freed`: it waits for good like an Elite's, but its pick has a scheduled Treasure's odds.
The apartment's Treasures are still timed.
Stories `jungle/`, `mire/`, `shore/` and `coast/the-corruption-holds-each-treasure`, `…/the-corruption-stands-on-the-ground`, `jungle/every-jelly-breaks-the-corruption`, `jungle/the-corruption-comes-back-with-the-run` (`src/stories/blights.js`)

## What gathers underfoot and the broken rock along the banks, in all four lands

Covers: patches of fallen leaves and snapped reeds

`src/ground-drift.js` (`weatherGround`, called last in each land's `paint()`);
`stamp` draws one piece, and the patches go into the alpha of the land's paint, which `underfoot` in `src/jungle-shader.js` colours for each ground's shader: nothing else may use that alpha;
only the Jungle and the Bog have painted pieces and `underfoot`, for on open sand and salt they read as stains (the paint is about 9 mm a dot);
`ledge` builds one broken rock, all of them one mesh and one draw per land, with nothing to bump into;
`bare` keeps them off the Morrowstrand's rocks, which are drawn apart from the ground;
look.css `--jungle-flake`, `--mire-flake` (the pieces),
`--jungle-ledge`, `--mire-ledge`, `--shore-ledge`, `--coast-ledge` (the rock).
The Paleshore has under 3,000 triangles to spare in `shore/a-phone-can-draw-it`.
Stories `jungle/`, `mire/`, `shore/` and `coast/drifts-and-ledges`

## The scenery's quiet, soft colours behind a fight, in all four lands

`CALM`, `calmOf` and `standsOut` in `src/jungle-shader.js`: every scenery shader leans to its land's one tone and draws its lights and darks together, as the last step before three's tone mapping.
look.css `--<land>-calm` (how far to the tone),
`--<land>-tone`, `--<land>-soft` (how far lights and darks draw together), with `<land>` one of `jungle`, `mire`, `shore`, `coast`;
0 is as painted.
A new shader for scenery has `SHARED` or `CALM` in its fragment and the land's uniforms.
Anything that fights, warns, hurts or is to be picked up spreads `...standsOut()` over those uniforms, and keeps its full colour.
A ground with a danger in it (sour water, corruption, sinking sand) raises `keeps` there.
Stories `jungle/`, `mire/`, `shore/` and `coast/its-colours-sit-back-from-a-fight` (`calmScenery` in `src/stories/kit.js`)

## How plants part along the jelly's path, spring back, and bow to a gust, in all four lands

`src/jungle-shader.js` (`LIVING_VERTEX`: `brushed` is the path from `uWake` to `uJ`, `bow` the lean and the tips' swing);
how far each kind goes is `sway` and `ring` in its `PLANTS` entry.
A story that moves `uJ` by hand sets `uWake` too, or it plays with the last story's wake.
Stories `jungle/plants-part-along-the-wake`, `jungle/plants-bow-to-gusts`, `jungle/each-kind-sways-its-own-way`

## What links the new world's lands

Covers: the Elderbell's root through the ones after the jungle, and each land's own sign of the night going in place of the hour

the root: `src/elder-root.js` (in the bark of `src/jungle-wood.js`;
`ElderRoot`: what is lit;
`lay`: its mesh in `src/mire.js` and `src/coast.js`;
on the shore the deep root of `src/shore-trees.js` is lit by its `ROOT`), look.css `--elder-root-*`;
the signs: `signs` on each land's stage (`makeStage` in `src/jungle.js`, `mire.js`, `shore.js`, `coast.js`), shown by `refreshHud` in `src/run.js`, look.css `--jungle-moon-wanes`, `--mire-mist-lifts`, `--shore-stars-pale`;
stories `land-links/*`

## The rival relics

Covers: the one small thing from each of the other lands that lies in each land of the new world, lost there by a ruler that tried to take it

`src/rival-relics.js` (`RELICS`: a new one is one entry;
`placesFor`: where the three stand, one by each road;
`layRelics`: called once the plants are up in `src/jungle.js`, `mire.js`, `shore.js` and `coast.js`), look.css `--relic-*` (a ruler's colours by its name;
`--relic-foot-*`: what creeps up them, by land)

Scenery: a draw each and only in view (the jungle has little room left: 330,000 triangles on a phone), nothing stops at one, none is taller than 12 cm, and they give nothing.
Its glow stays dim and still, so none is taken for a bug.
Stories `rival-relics/*`

## How the jelly leaves a land of the new world after its Boss

Covers: the scene between the Boss's end and the picks

`src/leaving.js` (`WayOut`, what all three share: `begin` gives a `cut` with a `step`, played by `stepBossCut` in `src/main.js`), and one for each land, given to its stage as `leaving`: `src/jungle-leaving.js` (down the river and over the fall),
`src/mire-leaving.js` (out along the root: `uOut` in `src/mire-underbell.js`),
`src/shore-leaving.js` (after the small crab into the tide: `uTide` in `src/shore-water.js`);
started by `leavesLand` in `src/run.js`;
look.css `--leaving-dark`, `--jungle-leaving-*`, `--mire-leaving-*`, `--shore-leaving-*`;
stories `land-links/the-jelly-leaves-*`, `land-links/the-camera-turns-smoothly-out-of-*`, `tanglecrown/beaten-climbs-the-taproot`

## The screen cleared for a scene in the new world

While a Boss comes for the jelly, goes, or the jelly dies or wins, the Health, map, bars and thumb controls fade out: `inScene` in `src/run.js` and the `in-scene` class `GAME.step` sets in `src/main.js` (an act's opening and a Boss's own `cut` set it too), styled in `src/hud.js` and `src/touch.js`;
the one quiet line low over a scene, such as a Boss's `falls`: `tells` in `src/hud.js`, `--boss-falls-ms` in `content/look.css`
A beaten Elite's line waits for its color the same way (`eliteTreasure` in `src/run.js`, `--elite-freed-*`;
story `wild/an-elite-heals-with-nothing-over-it`).

Story `wild/a-boss-comes-and-goes-with-nothing-over-it` (`src/stories/deaths.js`)

## What the new world remembers of the player's deaths, and the Elderbell's line on its death screen

`src/deaths.js` (`remember`, from `Run.die`;
`pastSelves`: which of the dead a Boss holds;
`LINES`: what she says at a set number of deaths;
`KILLERS`, `BUGS`: what she says about what put you out;
`joinDeaths`: two backups joined)

Kept in `jellyrun.deaths`, never by a dev run.
A Boss's `leaves()` says how each past self was left ('whole', 'used', 'broken');
`run.selves` carries it to the Farbell.
Stories: `src/stories/deaths.js`

## The pieces of the new world's story

Covers: the page (Trophies > Pieces, and the new world's end screens), each piece's deed, words and picture

`src/pieces.js` (`PIECES`: every Elite's own on the outer ring, the rest inside it;
`settlePieces`, `showPieces`, and `piecesFound`, the end screen's button for a run's new ones, styled by `.jf-new-pieces` in `src/end-screen.js`),
`assets/ui/pieces/<id>.svg`, look.css `--piece-*`

Story text lives here, on the death screen, on a Boss's name card and in what is said as an Elite or a Boss falls (`freed` in `src/world-words.js`;
`line`, `lineLost`, `lineWon`, `falls` on a stage's boss entry).
Stories: `wild/pieces-are-earned-by-deeds`, `wild/every-elite-has-a-piece`, `wild/end-screen-shows-new-pieces`

## What a run says at its turns

Covers: (death, win, gifts, on to the next land) in each world's own words

`src/world-words.js` (`wordsOf`;
`run.say`)

Story: `vocabulary/each-world-says-it-its-own-way`

## A world's own names for Treasures and Attack upgrades

Covers: (the new world's, shown in the test worlds and `?world=wild`)

`content/worlds/wild.kdl` (`treasure "id" name= icon=` with `swap "old" "new"` for its pick text;
`keep` for names that already fit;
`upgrade "id"` the same for an Attack upgrade, with no `name=` when only its words change;
`jelly "id"` for a jelly type's about);
`compileWorld` and `applyWorld` in `src/content.js` lay it over the compiled content (other texts that name a renamed Treasure follow by themselves);
`worldOf` in `src/experiments.js` picks the world,
`src/boot.js` passes it to `loadContent`;
its pictures are `assets/ui/wild/<id>.svg` (one hand-drawn SVG per Treasure and renamed Attack upgrade;
edit one, then `node tools/wild-icons.mjs` packs `assets/ui/wild-full.webp` and `wild-hud.webp` in the order of `sheet('wild', …)` in `src/icons.js`), and `worldArt` there shows them in place of the apartment's;
`Run.ownerName` (`src/run.js`) and `SOURCE_TREASURES` (`src/end-screen.js`) name Treasures in toasts and the damage list

Ids, numbers and effects never change, so saves, the Treasure Book and the run log are the same in every world.
Launching it is making `worldOf` answer `wild` by default.
The tone for new names is at the top of the sheet.
Stories `vocabulary/world-names`, `vocabulary/world-names-switch` (`src/stories/words.js`)

## How a Treasure sounds in the new world

`WILD_CUES` in `src/sfx.js` (the apartment's sound → the new body's, a `wild…` method beside `catMeow`);
recorded takes: the `wild-treasures` pack in `tools/sounds.json`

Callers use the apartment's name;
a run in the new world asks for `world wild` (`run.js`).
The apartment's sounds stay as they are.
Stories `jungle/treasures-sound-like-their-new-bodies`, `sound/new-world-treasure-sounds` (`src/stories/wild-bodies.js`).
Rules in [sound.md](../sound.md)

## The new world's cosmetics

Covers: (hats, patterns, finishes, eyes, arms, tentacles and a bell from "Again, Little Light") and what opens each

Rules and prices: `src/cosmetics.js` (`LIGHT`: `need`, an award by a deed alone;
`opens` + `cost`, a deed that puts it up for sale).
Hats and patterns: `src/wild-jungle.js`,
`src/wild-bog.js`,
`src/wild-shore.js`,
`src/wild-coast.js`, one file an act, listed by `src/wild.js` and grown with the kit in `src/wild-looks.js` (`tube`, `blade`, `sculpt`, `paint`).
Eyes, arms and tentacles: `src/wild-limbs.js`.
Finishes: `src/wild-finishes.js`, drawn in the shell's own shader through `wearSkin` in `src/bell-flex.js`.
How far they stream back as the jelly swims: `--wild-drift`, `--wild-drift-max`

A piece may never be had by Pearls alone, and its deed counts only in a real run of the new world.
A hat is one draw (two with a see-through part) and at most 6,000 triangles.
See any look in seconds with `node tools/look-shots.mjs out.png top:fernring`.
They show in the wardrobe once `LIGHT_OPEN` in `src/stages.js` is true.
Stories `light-looks/*`

## Bugs on open hills

Covers: (the test jungle): climbing any slope, cliff or stone, and lying flat to it

`src/bug-crawl.js` (`Crawl`, built in `src/jungle.js` and set as `enemies.crawl` in `src/main.js`;
the apartment has none);
`move`, `moveGround` and `center` in `src/enemies.js`;
the `crawl` flag of `sweepSphere` in `src/collision.js`;
`e.tread` in `src/bug-gait.js`;
`hill` in the Giant millipede (`src/critters.js`);
the bug's shadow in `src/systems.js`

A walking bug holds on to the surface and spends its speed along it, so no slope stops it and the jelly has no safe cliff.
Meshes with `userData.crawl` (the ground, stones, Heartroots) are left out of its sweep;
walls still stop it.
The one value to tune is `GRIP`: a shove longer than that throws it off a face.
A bug that shoots (`stop=` on `chase`) climbs till it has the jelly in sight and won't back off an edge.
Fliers are carried up over the ground;
a dive still ends at it.
A new body that bends over the ground itself sets `anim.hugs`.
Stories `src/stories/jungle-climbing.js`

## What makes the new world's twelve Elites something the jelly bumps into, sleeping, fighting or healed

Covers: (the apartment's aren't)

`src/elite-solid.js` (`Solid`: `touch` slides the jelly along what is solid, eases it out at `EASE` of what an Elite moved onto it, faster the longer it is in (`HURRY`), slides it off the top, and lets it through after `STUCK` s shut in;
it only ever moves the jelly, by its own `moveHorizontal`), filled by each model's own `solid(S)` (chains of points along its body: a new Elite with a `brain` needs one), called by `bump` in `src/elites.js` from `src/run.js` once a frame;
`bump` also takes `touch=` Health (`content/elites.kdl`) from a jelly touching a corrupted one, once every `touchGap` s (`hit` in `src/run.js`);
`covers` there keeps a beaten one's Treasure out of its body (`openSpotNear` in `src/run.js`, which also keeps it from behind a rock), and `openSpot` out of the rock (story `*/no-treasure-lands-inside-a-rock`)

Stories: `*/touching-an-elite-hurts`, `jungle/an-elites-touch-and-its-attack-are-one-blow`, `*/a-beaten-elites-treasure-can-be-reached`, `*/elites-are-solid`, `*/elites-cant-be-stood-on`, `*/healed-elites-are-solid`, `jungle/a-charging-elite-goes-through`, `jungle/an-elite-never-shuts-the-jelly-in`, `jungle/the-jellys-dash-goes-through-elites` (`src/stories/elite-solid.js`)

## An Elite asleep out of sight

`unseen(e)` in `src/elites.js`: asleep, over 3 m off and outside the camera's view, its body is left as last drawn;
every brain's `draw` asks it before its model's `update` (a new Elite with a `brain` needs the same line).
Story `*/sleeping-elites-rest-out-of-sight` (`src/stories/elite-rest.js`).

## What a blow throws up in the bog and on the shore

Covers: the Barrowback's mud, the Wrackhound's and the Saltwright's salt, the Gloamwing's dust

`src/spray.js` (`Spray`: `burst` throws pieces round a hit that land exactly as far as it reaches, `throw` one piece;
kinds CLOD, CHIP, PUFF, FLAKE;
made by `src/mire.js` and `src/shore.js` as `jungle.spray`);
its colours are each Elite's own in `look.css` (`--barrowback-mud`, `--wrackhound-splash`, `--saltwright-chips`, `--gloamwing-dust`),
`--barrowback-heave-mud` (how much),
`--spray-puff` (how thick dust is).
Stories `mire/barrowback-heave-throws-mud-to-its-edge`, `shore/wrackhound-every-bead-bursts`, `shore/saltwright-second-hit-throws-more`, `mire/gloamwing-dust-is-thick-while-it-hurts` (helper `flung` in kit.js)
