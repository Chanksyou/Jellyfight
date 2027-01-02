# The jelly, its attacks and its Treasures

## Player stats and level-up cards

`src/stats.js` (`BASE_STATS`, `CARD_VALUES`)

The moment nothing can hurt the jelly after a level-up pick is `levelSafe` in `src/config.js` (`levelSafeT` in `src/run.js`;
its shell is the Hand Mirror's, `mirrorState` in `src/gadgets.js`;
stories `level-safe/*`).
A jelly type's starting stats are `stats` in its `content/jellies.kdl` entry, on top of `BASE_STATS`

## Jelly types (what a run starts as: stats, one attack, look, unlock)

`content/jellies.kdl`,
`src/jelly-types.js`,
`src/pick-screen.js`

A type is `attack=`, `hit=`, stat lines, an `adorn` look and `unlock-act=` / `unlock-elites=`;
a locked type shows only as "?" with its goal (`typeShown` in `src/jelly-types.js` is the one mask: pick screen, book and leaderboard ask it;
`--mystery-tint` in look.css);
a new type is revealed at the end of the run (`ui.award` with `jelly`) and marked New on the pick screen until picked once (`seenJellies` in `src/jelly-types.js`, saved as `jellyrun.seenJellies`);
add a story under `src/stories/` and an entry in `src/stories/attack-audit.js`

## Little jellies

Covers: (Jelly Mould) and the Summoner Jelly: its Signal, its start-treasure and its upgrades' words

`src/turrets.js` (the little jellies: Element, tint, `turret-on` blocks, shooting the Signalled bug first, taking bugs' hits, touches and Shots through `enemies.takeShot`);
`src/bubbles.js` (`signal`, `signalTick`, `relay`, `turretShot`);
words `turret-element`, `turret-up`, `turret-on`, `turret-relay`, `per of="little-jellies"` in `src/words.js`;
`start-treasure=` in `content/jellies.kdl`;
looks `--signal-*`, `--turret-*` in `content/look.css`

Still one instanced draw for all little jellies (an Element tints its bell through a per-instance colour).
Spec [summoner.md](../../jelly-types/types/summoner.md).
Stories `src/stories/summoner.js`,
`src/stories/turrets.js`

## The Prism Jelly's Light Beam

Covers: its rays on a Crit, how it looks, its crystals (Crystal Web, Afterimage)

`Bubbles.beam`, `refract`, `tickNodes`, `fromNodes`, `tickRibbons` in `src/bubbles.js`;
the look in `src/prism-beam.js` (`PrismBeams`: every beam, ray and star one instanced additive draw, the crystals);
numbers `ELEMENT_BASE.prism` in `src/words.js` (raised by `element-up "prism"`), words `prism-node` and `next-crits`;
looks `--prism-*` in `content/look.css`

Instant: nothing flies, the hit lands the frame it fires.
A Crit's rays never Crit or split again.
Spec [prism.md](../../jelly-types/types/prism.md).
Stories `types/prism-*`, `treasures/prism-node`, `treasures/next-crits` (`src/stories/prism.js`)

## The Plunder Jelly's Doubloon, Wanted bugs and its Treasure picks

Covers: (Re-spin, Trade, Gamble, Pair Up, Dead Man's Hoard)

The coin: `ELEMENT_BASE.plunder` in `src/words.js`, `Bubbles.elementVolley` (Broadside) and `strike` (roll-damage) in `src/bubbles.js`, its look `'plunder'` in `src/bubble-looks.js`, sounds `sfx.elementLaunch`/`elementHit` `'plunder'`, `plunderRoll`, `broadside`, `wantedMark`, `wantedClear`, `respin`, `gambleWin`/`gambleBust`, `treasureSave` in `src/sfx.js`.
Wanted: `Gadgets.tickWanted`/`wantedPaid` (`src/gadgets.js`), the 40% more damage in `Enemies.applyDamage`, the reward `Run.wantedKill`/`trimCooldowns` (`src/run.js`).
Picks: `Run.dealTreasures`/`treasureActions`/`trade`/`gamble`, `ui.choose` actions.
The jelly: `jelly "plunder"` in `content/jellies.kdl`, 12 Attack upgrades in `content/upgrades.kdl`;
its coin crown `make_corsair` in `src/adornments.js` (`--corsair-*`), its pick card `src/pick-auras/plunder.js` (`--aura-plunder-ramp`).
Looks `--plunder-*`, `--wanted-*` in `content/look.css`

Gamble never costs Health.
Spec [plunder.md](../../jelly-types/types/plunder.md).
Stories `treasures/<word>`, `types/plunder-*`, `phone/plunder-*` (`src/stories/plunder.js`)

## Attack upgrades (the pick after each of the first three bosses)

`content/upgrades.kdl`

12 per type, each `jelly="<id>"`, Treasure words;
one of a kind, never in a chest.
Needs a story

## Evolutions (Legendary treasures that change what the jelly is)

`content/evolutions.kdl`

They are offered in the Legendary pick after each boss;
`not-for=` keeps one off a type it doesn't fit.
Treasure words;
each changes how you play, has a cost, and an `adorn` piece (`src/adornments.js`) drawn on top of the player's own jelly, never changing it

## The reward spin (the reels before level-up cards and Treasure picks)

`src/spin.js` (rolls and reel strips, no DOM),
`src/spin-screen.js` (the machine),
`content/look.css` (`--spin-*`),
`src/sfx.js` (`spinLever`, `spinTick`, `spinStop`), stories `spin/*` (`src/stories/spin.js`);
the three-of-a-kind rule is in `src/stats.js`

Reels are real rolls from the same eligible pool, on their own seeded generator;
they never change the offer, which is rolled first.
Only level-up and Treasure picks spin, never boss rewards or Attack upgrades.
Odds don't change except the three-of-a-kind upgrade

## A Treasure offered again at its next level (the level-up card)

`run.atNext` in `src/run.js` (`at`: the level on offer, `was`: what the level you have does);
`gains`, `gems`, `rise`, `flyIcon` and the `.jf-up` rules in `src/ui.js`;
the HUD slot's gold `.up` in `src/hud.js`;
`sfx.treasureLevel`;
`--treasure-up-*` in `content/look.css`

It works from each Treasure's own level texts, so a new Treasure with levels gets it with nothing added.
`gains` matches the two texts word by word and lights each number that changed, the old one struck out before it.
A cost that grows is never gold: a number with a minus is found by itself, any other needs `cost=` in `content/treasures.kdl`.
The top level (`.jf-top`) has the most light.
Reduce effects keeps the gems, the gold numbers and still light.
Story `treasures/level-up-card-shows-what-gets-better` checks every level of every Treasure.

## How the plain bubble looks and moves

Covers: (its soap film, drawn size, launch wobble, the pop)

`src/bubble-film.js` (the film shader);
`src/bubbles.js` (`mesh`, `swell`, `shape`, `startShell`, `tickShells`, `dropletRing`);
`content/look.css` (`--bubble-*`)

Looks only: `--bubble-draw` (2) and `--bubble-draw-big` (1.4) scale the drawn mesh, never `b.r`, which stays the hit size, splash, wall check and row gap.
In the four new lands `--new-world-bubble-*` stands in for them: a fuller, cooler film with a glow round it, drawn 1.3x bigger as the jelly is there, because a clear film vanished against leaves and sand.
Plain, golden and trap bubbles are one material and one instanced draw (per-instance tint, opacity and `userData.extra`, the pop's tear, through `src/batch.js`).
Reduce effects holds the film still, drops the spring and makes the pop a fade.
Shots `node tools/bubble-shots.mjs` (`--sheet` for sizes), frame strips `node tools/bubble-strips.mjs`.
Stories `attack/bubble-*`, `motion/bubble-*` (`src/stories/bubble-look.js`,
`src/stories/bubble-motion.js`), and `jungle/`, `mire/`, `shore/` and `coast/the-bubble-shows` (`bubble-look.js` too)

## How a Treasure's effect looks (its floor glow, its body, a soft hit)

Floor pools: `src/treasure-glow.js` (`glowPool(kind, colour)`: one shader, kinds glow / lamp / wet / spot / fizz);
bodies: `src/treasure-props.js` (`gadgets.props.prop(name, build)`, built at load and shown by the warm-up);
the Duck, Cactus, Guitar Pick and Bath Salt's bodies and flights: `src/treasure-bursts.js` (`gadgets.bursts`);
the Luck Treasures (Red Envelope's flight, Pressed Clover's leaf): `src/luck-looks.js` (`gadgets.luck`);
the Snooze clock, the Cradle's steel ball and Bloody Fangs' heartbeat: `src/treasure-legends.js` (`gadgets.legends`;
the screen's colour drain is `juice.grey`, read by `graphics.js`'s output pass, the HUD veil on Low);
the kit's rings, rods and flecks: `src/gadget-looks.js`;
the new world's own bodies for Treasures that are household objects in the apartment (a Burst Pod for the Lego Brick…): `src/wild-bodies.js`, swapped in where each apartment body is built (`wildBody()`, `gadgets.wild`);
colours `--treasure-<id>` and `--wild-body-<name>` in `content/look.css`

Looks only, never a number in `.kdl`.
A steady sting passes `feedback: { soft: true }` (no white flash, a glow in its colour;
damage and status-damage unchanged), never `tick`.
Reduce effects keeps where and how far, drops motion;
Low drops sparks and motes.
Stories `treasure-glow/*`;
bench moment `treasure storm`

## Treasures

`content/treasures.kdl`

Effect words from `src/words.js` (`TREASURE_WORDS`, `TIMED_WORDS` for `every N { … }`).
Systems read the run's combined effects (`run.mods`), never treasure ids.
A new word also goes in `REACH` (does it reach Elites and the Boss?), which the card's text must match (story `vocabulary/cards-say-who-they-reach`).
Taking a Treasure again raises its level.
`levels=N` (up to 5): each level is the same words once more, and every number that grows is written `{level 1|level 2}` in the text.
`level 2 text="…" { … }` blocks write each level out instead.
Without either it has one level, as every Legendary does.
`retired=#true` takes one out of the game (never offered, dropped from saves, gone from the Treasure Book).
Give it a `rarity=`: for damage, run `node tests/clear.mjs <id>` using paired controls and several scenarios ([Balance tools](../balance-tools.md);
quick encounter checks need no permission).
The old clear-strength thresholds (Legendary 3.5x+, Epic 2x+, Rare 1.4x+) are rough guides, not automatic rarity assignments;
historical `tests/clear-baseline.txt` numbers use the old measurement schema;
for anything else, by how unique the effect is.
Chest rarity weights live in `src/stats.js` (`CHEST_WEIGHTS`): room Common/Rare/Epic/Legendary 60/30/8/2;
Elite 40/40/15/5 per option at 0 Luck, with no forced minimum rarity.
Boss rewards are Legendary only (evolutions included), then an Attack upgrade.
When one is offered is its `needs-*`, `not-with=` and other gates (the header of the file;
`Run.takeable` and `hasStat` in `src/run.js` read them for every chest, Boss reward, Trade and reload);
a new word with a cooldown joins `cooldownWaits` in `src/content.js` (Pocket Watch's gate).
A "You can't be hurt" window calls `Run.cantBeHurt`, which holds damage over time too (a hit's own 0.4 s doesn't);
`Run.hitter` finds whom a Hand Mirror answers, Elites and Bosses too;
stories in `src/stories/cant-be-hurt.js`.
Before adding one, check no existing treasure already does nearly the same thing, and say which multiplier line a damage bonus joins ([Balance model](../balance-model.md))

## Treasures' effects

`src/gadgets.js` (timed and self-acting effects, `every N { … }`);
`src/house-gadgets.js` (gadgets with a body, such as the Fly Swatter);
`src/treasure-companions.js` (Fairy Lights and the other Treasures that stay with you);
`src/buff-looks.js` (signs for number-only Treasures);
`src/tether.js` (Tether Current);
`src/wake.js` (Bioluminescent Wake);
`src/fire-trail.js` (the fire trail's path)

## What the jelly's own Treasures and attacks leave on the ground

Covers: (the Ice Cube's puddle, a Night-Light's glow, a Bath Bomb's reach, the Damp Sponge's pool, acid)

`drape` in `src/ground-look.js` lays a pool's points on whatever is under it, once, as it lands (a hill, a root, a rug), and ends it at an edge;
`poolAt` is its height at a spot, so a pool works where it shows.
A new pool: `glowPool(kind, colour, true)` (`src/treasure-glow.js`) + `drape` where it lands, or `follow` each frame for one that goes along with you or a bug;
`onPool` asks whether feet stand on it.
Splashes (`src/fx.js` `splat`) and frost flowers (`src/ice-looks.js`) tilt to the slope;
stories `jungle/pools-lie-on-the-slope`, `treasures/puddle-stops-at-the-edge`, `treasures/glows-stay-on-the-floor`

## The mark the jelly leaves where it lands

Covers: (a landing's splash, wet ground, drops)

`src/landing-mark.js` (the new world: `water` is the sheet's shader, lit by the land's moon, sky and the jelly's own light;
`land` lays one on the ground and `throw` sends the drops;
into water it leaves only the land's ripples);
`src/main.js` makes it as `fx.landing`;
`--landing-*` in `look.css`;
the apartment's is `fx.splat` and `fitMark` (`src/floor-marks.js`), called from `onLand` in `src/run.js`;
stories `floor-marks/a-landing-wets-the-ground`, `floor-marks/landing-splash-stays-on-the-surface`

## Element looks

`src/bubble-looks.js` (an Element bubble in flight);
`src/acid-looks.js`,
`src/glitter-looks.js`,
`src/wind-looks.js` (each Element's pooled effects)

## Soft clouds an attack throws into the air

Covers: (the Kettle's steam, the Mushroom Pillow's spore dust)

`src/billows.js` (`Billows`: `puff` makes one wisp, its shader does the rest;
one draw), thrown by `steam`, `steamCloud`, `spores` and `sporeColumn` in `src/elites.js`;
`--steam-*`, `--spores-*`, `--billow-over-jelly` in `look.css`;
the Fairy ring's caps: `toadstoolGeometry` in `src/pillow-model.js`;
stories `elites/kettle-steam-fills-what-it-scalds`, `night4/pillow-spores-are-dust-thrown-up-and-sinking`

## How area hits and big moments look in the new world

Covers: (a Treasure's or Attack upgrade's ring, Overload's bolt, Fire Breath, Inferno, Cyclone, Ball Lightning, the Geyser Pod, the Hunting Beetle)

`src/wild-effects.js` (`fx.wild`, null in the apartment, where the flat ring stays);
`fx.ring(…, kind)` with a kind from `WAVES` is a wave laid on the hills there, and `fx.wet` a burst bubble's mark;
over a root or ledge the wave tilts and rises as the plain ring does (`seat` in `src/fx.js`);
a ring with no kind is an enemy's or an indicator, and stays plain;
`slam`, `geyser`, `breath`, `skyBolt`… are the whole look of one effect each, made of `SPRITES`;
two draws in all, so a new look is a new kind in a shader, never a new mesh;
`--wild-fx-*` in `look.css`;
looks only: reach and damage stay with the caller;
stories `jungle/area-hits-are-waves-on-the-ground`, `jungle/big-effects-stay-two-draws`, `jungle/treasures-use-their-own-look`, `jungle/waves-clear-a-root`

## Game feel and combat

`src/juice.js` (screen shake, hit-stop, kill combo;
numbers in `--feel-*`);
`src/feedback.js` (hit numbers, bursts, sounds);
`src/combat.js` (Lash, the close sting;
`inReach(…, aimed)` and `bubbles.js` `inRange(…, aimed)` pick only bugs in the open, via `Enemies.sees` in `src/enemies.js`: one ray, cached 0.25 s;
stories `combat/auto-attack-skips-bugs-behind-a-wall`, `combat/line-of-sight-is-cached`);
`src/shield.js` (the Shield over Health);
`src/shield-shell.js` (how its shell looks: a thin outline at rest, so nothing covers the jelly's own look;
its hex panels light where a hit lands, fly apart when it breaks and lock in from the floor up as it refills;
`--shield*` in `look.css`;
stories `shield/only-an-outline-until-something-happens`, `shield/breaks-into-panels-and-builds-back`, `shield/shell-panels-are-even`, `shield/shell-lights-where-the-hit-came-from`);
`src/death-remains.js` (bugs' death animations: every body and part falls on to the floor or furniture top under it, looked up again as it moves with `World.groundBelow` in `src/collision.js` through `fx.ground`, bounces off walls, furniture sides and undersides with `World.hitBetween` through `fx.hitBetween`, and fades only once it lies there;
past the caps only resting ones make room;
stories `deaths/*`, `deaths/act<N>-bugs-all-land`);
`src/model-pool.js` (reuses models once their death effects end);
`src/mirage.js` (the harmless jelly copy bugs aim at)

## How hard a hit, kill or attack lands (screen shake, hit-stop)

`content/look.css` (`--feel-*`)

One ladder by significance;
code calls `juice.feel(step)`, never its own numbers

## An attack's feel audit score

`src/stories/attack-audit.js`

Every attack is listed;
`vocabulary/every-attack-is-audited` guards it

## What the jelly's hit says about what it hit

Covers: (an Elite or Boss thunk, a hard shell's tick, a crit's weight, a plain ring's sound)

`sfx.eliteHit` (`elite_hit` on the bus, sent by `Enemies.applyDamage` in `src/enemies.js` when a proxy really loses Health;
heard in `src/feedback.js`),
`sfx.shellTick` (`enemy_hit`'s `shell`, from the `hard-shell` word in `src/words.js`, used in `content/enemies.kdl`),
`sfx.crit` + `sfx.critBody` (`CRIT_SHING`),
`sfx.ringPulse('cold' / 'gust' / 'plain')` from the plain ring in `Gadgets.fire` (`src/gadgets.js`, picked by the ring's chill/freeze, push)

All synthesized (no role, no download), short and quiet, mostly above 300 Hz.
The Elite thunk is rate-limited (100 ms) and skips crits, ticks, damage over time, soft stings and fire/wind hits;
the ring plays once per ring, not per bug.
A crit's stack stays no louder than its shing alone was.
Stories `sound/an-elite-thunks-*`, `words/hard-shell`, `sound/a-crit-lands-heavier-and-no-louder`, `sound/a-plain-ring-plays-one-sound-by-its-element`

## How the jelly moves

Covers: (bell flex, swim stroke and lean, tentacle and oral-arm physics)

The bell's bend: `src/bell-flex.js` (the bell's shader patch;
`patchFace`, the face's own: its materials bend each point by the `faceBend`/`faceUp` attributes the wrap writes, so the face uploads nothing a frame;
and the `bellFlex` CPU mirror, which hats and tentacle roots follow);
the stroke, second surge, idle hold and the `spring`: `src/swim.js`;
its weight (lean, bank, the rim's `sway`, stretching and bunching up, turning late): `BODY` in `src/character.js`, held in the room while the jelly turns, drawn only (the speed, steering and hit area are `src/player.js`);
a long fall lifting and ruffling the rim: `fell` in `src/character.js` times it, `FALL` in `src/bell-flex.js` draws it (`--jelly-motion-fall-*`), and the waves are drawn only, so the tentacle roots and riders follow the lift without them;
the tentacles: `src/tentacles.js`;
the oral arms: `src/arms.js`;
the chain step they share: `src/chain.js`;
the pieces are joined in `src/character.js`.
Knobs: `--jelly-motion-*` in `content/look.css`

Motion never changes the look: `avatar.restPose()` is every clock, spring and input at zero, and `look/rest-pose-unchanged` (`src/stories/rest-pose.json`) fails if any look's rest pose moves.
`engine/jelly-motion-budget` caps the tentacle work per frame (`TentacleRig.work`);
add no draw calls, lights or shader programs for motion (rule 7), and keep a box jelly's update near 1 ms at 4x CPU throttle.
Reels to compare before and after: `node tools/motion-reel.mjs` (about 10 min a size).
Stories `motion/*` (`src/stories/motion.js`, `tentacle-motion.js`)

## Movement and collision

`src/player.js`,
`src/collision.js`

## How XP looks

Covers: its colour (the corruption's round a white core in the new world, gold in the apartment), cut-glass faces, glow and glint

`src/xp-shine.js` (`cutGlass`, `XpShine`: one draw for every drop's glow and glint);
`XpDrops` in `src/pickups.js` picks the colour;
`--xp-*` in `content/look.css`

Stories `pickups/xp-*`, `<land>/xp-is-the-corruptions-colour`

## Pickups and the run's menus

`src/pickups.js` (XP and Treasure chests);
`src/treasure-bag.js` (what each carried Treasure does, for the shelf);
`src/pause-summary.js` (the pause menu's character sheet: portrait, stat tiles, Treasure shelf;
its look is the `.pz-*` block in `src/main.js`);
`src/evolution-reveal.js` (an evolution's portrait);
`src/run-log.js` (act summaries sent to the server);
`src/errors.js` (errors to `POST api/errors`, the calm `fatal` card;
test `tests/errors.test.mjs`, stories `engine/error-posts-…`, `engine/loading-failure-…`);
`src/visit.js` + `src/thumbs.js` + `POST api/visits` (the doorway: a visit row per page load, the first minute's thumbs;
see `docs/agents/run-data.md`, test `tests/visits.test.mjs`, stories `engine/visit-moves-forward`, `engine/first-minute-thumbs`);
`src/source.js` (the `?from=<tag>` a link carries, kept in `localStorage` and sent as `details.from`, so the run log says which post brought a player)

## The balance sheets

Covers: (each number priced on paper: units, the reference jelly, flags and one knob each)

`tools/balance-sheet.mjs` (`RUN_LOG` holds the only measured numbers);
the model in [Balance model](../balance-model.md)

Changes no gameplay: `node tools/balance-sheet.mjs` writes `.wrangler/balance-sheets.html`.
`tests/balance-sheet.test.mjs` (in `node tests/check.mjs`) checks it still reproduces `content/jellies.kdl`'s worked numbers and cites real lines
