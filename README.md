# Jelly Run

Continue is cleared as soon as a run ends, including when the game closes during the ending.

Players can change their leaderboard name without changing their score or place.
Names are unique across the public score and achievement boards, ignoring capitalization and repeated spaces.
For existing duplicates, the earliest saved score keeps the name; later entries get an available numbered name.
Name changes require the same browser identity used to post.

A third-person game where you play a ~9 cm jellyfish of your own design inside a real-scale 3D model of the apartment.

## Quick links

- [Run the game](#run-it)
- [The game](#the-game) and [controls](#controls)
- [Changing the game](#changing-the-game) and [developer tools](#dev-layout-editor)
- [Version history](CHANGELOG.md)

Act II bugs stay outside the hallway cabinet, and wave spawns check body clearance against walls and furniture.

The kitchen counter, stove, cookware, and countertop items stay opaque at every camera angle.

## Run it

The opening screen's How to play button reveals a short gameplay summary: dodge while attacking automatically, collect XP, choose upgrades and treasures, and survive to beat each act's boss.

Combat reuses enemy models after death effects finish, hostile projectile models, and player projectile state.
Enemy identities remain separate so lingering attacks cannot target a reused enemy.

v369 fixes memory growth during Act 2 by sharing ladybug and missile geometry across repeated spawns and launches.

The Encore keeps attacking while music loads or audio is suspended, and restarts its attack schedule safely when the song restarts.

Treasure and level-up picks preserve a held phone joystick, so movement resumes when the cards close without another tap.
Level-up and Treasure picks open with a slot machine spin: a reel for each card lands on what you're offered, and tapping stops the reels early.
After a level-up pick nothing can hurt the jelly for 1 s of play, and a faceted shell round the jelly shows it.
Three of the same rarity on one spin upgrades one of them a rarity (three Epic level-up cards and Legendary Treasures stay as they are), and the Luck panel shows the true odds for each rarity.
Boss rewards and Attack upgrades don't spin.
Held keyboard controls recover after a focus interruption without repeating jump or interact actions.

The main and pause menus include Achievements: 13 challenges awarded only after a full four-boss win, each completed within a single run, with earned achievements saved in this browser.
Perfect Boss and Perfect Pair count Health loss after shields and Dodge, including continuous damage; healing never erases a hit.
Challenge history carries between acts, while older saved runs without that history and dev-assisted runs cannot unlock achievements.
Achievements includes a Share achievements button and a Top 5 players submenu: share earned achievements under your leaderboard name to enter the shared ranking on the game's own site.
Each unique achievement counts once across winning runs, equal totals share a rank, and your own shared total is shown even outside the top five.
The achievement leaderboard shows large portraits of each player's shared jellyfish look, with older entries using their saved score appearance when available.

ES modules won't load over `file://`, so serve the folder:

```
npx http-server -c-1        # or: python -m http.server
```

Open the printed localhost URL.
The VS Code "Live Server" extension also works.

## Working with Claude Code, Antigravity and Codex

Every agent, from any company, starts at `AGENTS.md`: it sends each kind of task to a playbook with the owner's requirements, a scorecard and how it's reviewed.
The owner's taste is in `docs/taste/`, the shared rules are in `CLAUDE.md`, and tools other than Claude Code find the skills through `.agents/skills/`.
Branches start with `claude/` for Claude Code, `ag/` for Antigravity and `codex/` for Codex.
Every change takes the same seven steps, in `CLAUDE.md` under "The workflow"; `node tools/ready.mjs` is the check before each push.
Changes to `main` automatically deploy to Cloudflare.
Use separate worktrees and branches if both agents are editing at the same time.

One-time setup in each fresh clone (Node.js/npm and Git required), from the repo root:

```powershell
git config --local core.hooksPath .githooks
npm ci --prefix tests
npm exec --prefix tests -- playwright install chromium
```

Run `node tests/check.mjs` for the fast check and `node tests/run.mjs` for the full
story suite.
See `CLAUDE.md` for checks required by each kind of change.
The local
pre-push hook runs the fast check on every push and requires a full passing run
on the exact clean commit being pushed to `main`; commit first, run the full suite,
then push.
GitHub merges do not execute local hooks, so complete required checks
before merging a pull request.
The `Game checks` GitHub Actions job runs the same
guards and full story suite on pull requests, main pushes and merge groups.
Its
status is the required merge check.
Failure logs and screenshots are attached to
the workflow run as `game-check-results-0` (guards) through `game-check-results-8`.

CI uses the official Playwright container with browsers and system dependencies
already installed.
Keep its image version and version check in
`.github/workflows/game-checks.yml` aligned with the pinned Playwright dependency
in `tests/package.json`.
The guards and the balance smoke check each run on a runner of their own, beside fifteen
story runners (`--shard=1/15` through `--shard=15/15`).
Booting the game costs far more than a story (about 80 s against about 0.45 s), so under `--shard` each runner lists the stories from the page it plays first, plays every part of an act it is dealt on one page, and act 1 (about 800 stories) is split as many ways as brings the slowest runner down; each runner logs what it plays on its
`Story shard` line, and `--plan` prints every runner's deal without playing.
The reload and mobile touch checks are included exactly once.
A page that crashes (the browser's "Target crashed") is replayed once on a fresh page from the story it was playing, with a warning on the run; a second crash fails it.
The required `Game checks` result passes only when the guards, the balance smoke check and all fifteen
runners pass.
A partial shard never records `tests/.last-green` or skips
because of it.
Local full-suite commands remain unchanged.

Stories use a fixed default seed, reset independently for each story.
Reproduce
another set of rolls with `node tests/run.mjs --seed=42` (combine with a story
filter for a focused replay).
`node tests/run.mjs elites --seeds=10` plays each of those stories on ten seeds, in a shuffled order after the first, and tallies the ones that pass only by luck or by what played before them.
`--changed` narrows a run to the stories this branch adds or edits, and `--minutes=N` stops it starting new plays after N minutes.
Failures print the story seed and save a screenshot
under `.wrangler/story-failures/`.
The fast check also proves the random generator
replays the same sequence.
The luck comparison uses identical draws for both
values; the beetle timing story checks the exact eligibility boundary directly.

## The game

You're an immortal jellyfish growing up over one night in the apartment.
Stage 1 (Polyp) is the living room and its kitchen strip, midnight to 2 am (4:20 of real time before the boss comes).

It's night: the room is lit only by its lamps (warm pools of light, dark corners, a faint haze across the room), and you're a fluorescent jelly in it: a tall clear bell with glowing canals and a bright rim, long glowing tentacles and frilly blue oral arms, with a soft halo and a small light of your own that tints the floor around you.
The bugs, elites and the Vacuum carry a faint glow and a warm rim light so they read against the dark, and their angry eyes shine.
That's act 1; act 2 is the hallway and the bathroom (below).

- **You attack on your own.**
  Your main attack is **bubbles**: the bell blows a steady stream of bubbles, one after another (about 1.8 a second to start), at the nearest enemy in range; each pops hard (6 damage) with a small splash.
  Fire-rate cards make the stream faster.
  Each extra bubble (Bubble Wand, Ephyra Bell) adds one more bubble to every blow, side by side and flying parallel, but costs damage: every bubble does 25% less per extra one, compounding (2 bubbles do 75% each, 3 do 56%, 6 do 24%), so more bubbles cover a wider lane for less punch each.
  Level-up cards improve them (range, attack damage, fire rate; every card's Common/Rare/Epic amounts are `CARD_VALUES` in `src/stats.js`).
  Your **jelly type** decides what that one attack is (see Jelly types below).
  The Tentacle jelly stings up close instead of blowing bubbles; its reach and speed grow through its own Attack upgrades.
  You swim, jump and position.
- **Bugs** come for you and drop **XP** when you clear them (every 5 XP comes as one big, brighter drop, the rest as small ones): **cockroaches** scuttle straight at you (a little slower than you swim, so you can always get away from one); **ants** (from 0:30) carry a pushpin in their jaws: one keeps a little off, braces and coils back (watch the ant: there's no line on the floor; the aim locks halfway through), then throws it spinning at you (2); a new pin appears in its jaws, and a miss sticks in the scenery for a moment; **mosquitoes** hover out of reach and shoot laser bolts: a flickering red beam shows where the bolt will go (brighter as the shot nears), it locks on halfway through, and stepping off the line dodges it.
  From 2:00, **spotted lanternflies** crawl after you, crouch over a red ring marking where they'll land, then leap high (flashing their red hindwings) and slam down on it: step out of the ring.
  There aren't many at once, but each is worth a lot.
  In act 2, **giant house spiders** (from 0:45) stalk after you on eight long, hairy legs (a real spider's gait: two alternating sets of four) but keep their distance, stopping about 55 cm away and backing off if you close in; from there one rears up, front legs raised, and lobs a ball of web that arcs down onto where you were: it stings (2) and webs you, slowing your swimming for 1.5 s.
  Keep moving and it lands behind you.
  Also in act 2, **house flies** (from 0:30) buzz in close beside you, hang there rubbing their front legs and draw back while a short orange line on the floor marks the strike (it locks halfway through), then poke you with their straw of a mouth for 3: step off the line or back out of reach.
  And from 1:00 in act 2, **giant millipedes** (glossy olive-black rings banded orange, rows of rippling orange legs) slither after you like snakes, swinging round in arcs (their bodies never fold through themselves).
  Up close one curls into an armoured ball standing on its edge (hits mostly glance off it: 75% less damage), revs up spinning in place while its lane lights up amber on the floor (the aim locks halfway through), then rolls down it at you for 4.
  Get out of the lane, and hit it once it uncurls.
  While it's curled your bubbles and tentacles mostly leave it alone anyway: they pick anything unarmoured in range first, and only fall back to it when there's nothing else.
  From 1:30 in act 2, **ladybugs** (glossy clear-coated seven-spot ladybirds) fly circles round you with their wings a blur, then land, lift their red elytra high to show a missile on a rail on their back, and lock on: a red reticle closes in round you, beeping faster.
  Then the missile launches (a flash, a smoke burst, an ignition roar) and hunts you for 4 s, trailing smoke, turning only so fast, so outrunning it or breaking hard across its path makes it overshoot.
  If it catches you it explodes (fireball, sparks, a shockwave and a shake) for 3; out of fuel it coughs, sputters and falls trailing black smoke, clinks onto the floor and fizzles away.
  Hit a ladybug while it's grounded and locking on.
  In act 3 (the bedroom), **dragonflies** come from the start: they (blue darners: huge glossy blue eyes, a sky-blue thorax striped black and lime, a long black abdomen spotted blue, four veined wings) and never fly straight at you: each hangs in the air, then zips a short way off in some new direction (sideways, up, down, even back), zigzagging in.
  Within about 80 cm one turns to face you and holds still for half a second while a spinning helicopter rotor grows in front of its head, then flings that one rotor along the way it aimed: a slow Shot, hitting for 3, so swim to one side.
  Hit one and it darts away in a random direction (at most once every 5 s), which breaks off the rotor.
  From 0:45 in act 3, **praying mantises** (green, a long raised neck, a triangular head with big yellow-green eyes, spiny raptorial forelegs folded in prayer, leaf-veined wings over a long abdomen) stalk after you on four legs; each is a big bug (5 cm across, 500 health).
  Up close one rears up with its forelegs raised and opened (that's the only warning: nothing shows on the floor), then lunges and snaps them shut: 3 if you're in front of it, and it reaches a little farther than a house fly's poke, so back well off or step out sideways when you see it rear.
  Kill one and the **horsehair worm** living inside it takes its place (400 health): the carcass twitches while an orange-red circle fills round its rear end, then the worm bursts out of the tip of its abdomen (2 if you're inside the circle).
  The worm can't leave the body (it never moves, turns or gets knocked back); it writhes up in loose coils, and whenever you're within reach it rears up and back while a line on the floor shows where it will strike, then cracks down along it like a whip: 3, unless you step off the line or jump it.
  From 1:30 in act 3 the bedroom has **wasp nests** (grey paper teardrops of overlapping shell layers, 30 cm tall, 700 health): two of six spots get one, stuck to the side of the bed, the foot of the bed, the closet doors, the east wall or the floor mirror (`nests` in `src/stage3.js`; the story `nests/bedroom-spots` checks each hangs against something, clear of everything else, and can be hit from the floor beside it).
  A nest never moves; every 5 s a **wasp** crawls out of its entrance (it stops while six of its own are alive), so destroy it.
  Wasps (yellowjackets, worth no XP) circle you, and now and then one stops and rears with a rising buzz, then nosedives at where you were when it set off: a sting does 6, and the wasp dies doing it.
  Move off its line as it rears and it shoots past, pulls up and circles again.
  From 1:00 in act 3, **stag beetles** come too, a few at a time: tanks about 3x the jelly (27 cm long, 600 health; an iridescent green-black shell that shimmers to pink and violet in the light, ridged wing cases with a paler rim, a crested head with bulging eyes, metallic green lines between its plates, big toothed antler mandibles, beaded feet) that plod after you.
  Within about 60 cm one stops, turns to you and charges an electric ball between its mandibles for 1 s (sparks gather, the ball grows and crackles with arcs to its jaws, a whine rises; its aim locks part way through), then fires it at you: a big, fast white-hot ball in a hot orange glow.
  Wherever it lands (on you, the furniture or the floor) it explodes in a fireball with shock rings, lightning and sparks: 3 and a shove to anything of you within 7 cm, leaving a scorch that fades.
  Step well aside once it locks and it explodes behind you.
  Each piece of high ground has an **elite**, an object there that came alive, each with two attacks it alternates (elites rest 1.4x quicker between attacks and play them 1.15x faster: `RECOVER`, `TEMPO` in `src/elites.js`; act 1 health: Controller 195, Mug 220, Kettle 275), every one showing a Warning before it lands: the **Controller** on the media console (**button barrage**: its Warning is three coloured aim lines tilting from its buttons to each Shot's height, then a Shot flies down each line, 2: the lines alternate floor level, which you jump, and jump height, which pass over you if you stay down, and the one aimed at you flips each barrage; **rumble**: its Warning is a red circle with a see-through dome over it, 22 cm, filling, then the shockwave goes off as a Blast filling the dome: 3 and a hard knockback to anything of the jelly inside it, too tall to jump over, so get out of it), the **Mug** on the desk (**coffee lob**: its Warning is an orange circle where you stand with a see-through half dome over it, filling from the floor up; the coffee lands as a small Blast (4.5 cm) that fills the dome, 2 to anything of the jelly inside it, so jump it or step out, and leaves a scalding puddle; **spill**: it tips toward you with an arrow on the desk, then pours scalding puddles along it: floor hazards with no volume, they only hurt while you're standing in them, so hop over or swim off them) and the **Kettle** on the stove (**steam ball**: for 1 s it shakes, whistles and swells while a glowing ball of steam boils up at its spout, with nothing on the counter yet; then it fires three balls in a row, 0.4 s apart, each at where you are as it leaves, and only then does each one's Warning show, a yellow circle with a see-through half dome over it (6 cm), filling while the ball flies (0.6 s); each bursts there in three gusts of steam, 3 and a shove to anything of the jelly inside the dome, so keep moving and step out of the circle; **boil over**: drops rain onto orange circles, each a Warning with a half dome over it, and each lands as a small Blast (3.5 cm), 2 to anything of the jelly inside its dome, so jump it or step out).
  They turn to face you before winding up and only fight when you come close.
  Beat one for 20 XP, and it leaves a treasure (a golden chest) where it stood; elite bugs leave one where they fall too.
- **HUD:** top left, your level in a big gold ring, a wide Health bar with its number (red when low), a gold XP bar under it and your evolutions and treasures, big enough to read.
  One that goes off on a timer or has a cooldown wears a clock face (`Run.cooldowns`, `Hud.setCooldowns`): greyed with a dark wedge for the wait still to go, sweeping away clockwise, it lights up with a cyan ring when it's ready and flashes when it goes off; a once-a-run one (Snooze Button, Immortal Jelly's rebirth) greys out for good once used.
  Top middle, the boss countdown ("Boss in 4:19"), with the night's clock and the boss's name small under it.
  The minimap sits bottom right (top right on phones).
  While an elite fights you, its name and health show under the clock (gold), and every elite has a big outlined health bar over it, green to red as it's worn down.
  Marked enemies (Sticky Note, acid puddles: they take 50% more damage) show a little skull with red eyes over them; a Boss has it beside its name.
- **Treasures in the room:** five a run, at 0:15, 1:00, 1:45, 2:45 and 3:45, a treasure turns up somewhere else in the room as a small golden chest (glowing softly and twinkling, and on the minimap) and waits 22 s, its ring on the floor draining and blinking as time runs out.
  In Again, Little Light it turns up 1.8 to 5.4 m away.
  Reach it in time for a treasure pick; otherwise it fades away.
  A chest's light tells what its pick holds: a room chest glows Rare blue (its ring too), an elite's chest Epic purple — and the pick keeps the promise, always holding a Rare from a room chest and an Epic from an elite's.
  Touch one and it strains first (shaking, squashing down, creaking, its glow swelling) then the lid pops with a thump and a little jingle as the treasure bursts out in that colour; then it sits open and glowing for a beat before the pick is offered, so the pop can actually be seen (the pick screen used to arrive on the pop's own frame and cover it): a room chest is a quick snap, an elite's builds for most of a second, and the ring's timer waits while it opens.
  A beaten elite leaves one too, near where it fell on the nearest open spot (nothing over it, inside it or crowding it up to the jelly's height, so never inside or under furniture: `Run.openSpotNear`; the story `elites/every-chest-reachable` walks to every elite's chest in both acts), and that one waits for the rest of the act.
  A treasure never sits on a vent's landing point: a spot that close moves over 15-35 cm on the same surface.
  The times and how long each stays are `treasures` in `src/stage1.js`.
  In the new world a scheduled Treasure comes inside something the corruption has taken over: 4 hits break it, bugs come out, and it never fades (`src/blights.js`).
- **A player's first run** introduces the game one thing at a time (`src/first-run.js`), in this order: first just swimming among roaches while the bubbles fire on their own (no pick screen, no minimap); on the first hit, one plain line for a few seconds, "That's your Health, top left.
  Run out and the run ends."; then the first Treasure at its first scheduled time, with the minimap appearing alongside it.
  A first run is always the Normal jelly: Play goes straight to the pick of a world, and the same tips come in either; the type pick screen comes from the second run on.
  A player is new until a run of theirs ends (dried out or the boss beaten) and has no saved best score (the leaderboard's player id can't tell: it's made on the first load).
  Act 2 and the dev modes (1 on 1, fight the boss) are never a first run, and a dev run doesn't count as played.
  The stories `first-run/the-first-minute` and `phone/the-first-minute` play the whole sequence.
- **Two worlds:** after the jelly pick (or at once, on a first run), "Where will you wake?" offers two games (`src/world-pick.js`): Escape the Apartment, and Again, Little Light, four acts through the Living Jungle, the Acidic Bog, the Salt Flats and the Morrow Sands.
  Again, Little Light is the newest: it is tagged New and is the big card selected as the screen opens, and a tap, swipe, wheel or arrow key goes to the smaller one beside it.
  A run there counts as the apartment's does: score, Pearls, Achievements (all but those about the apartment's own Bosses, Elites and rooms), golden awards, jelly types and the Deep End.
  Dev tools, or one of its later acts opened by its own address, save nothing.
- **Jelly types:** every run after a player's first starts on the pick screen: Normal, Fire, Lightning, Ice, Poison, Wind, Glitter or Tentacle (`content/jellies.kdl`, `src/jelly-types.js`).
  Each has its own base stats, one attack, and a look drawn on the jelly.
  A first-time player has Normal only; the others unlock for good by finishing an act or defeating Elites across all runs (`unlock-act=`, `unlock-elites=`).
  After each of the first three bosses you pick one **Attack upgrade** (1 of 3 from your type's pool of 12, `content/upgrades.kdl`) after the Legendary pick; they never come from chests.
  The Treasure book's Jellies page lists the types and each type's upgrades.
  The Elements and their old upgrades are gone as Treasures: what they did lives in the types' attacks and upgrades.
- **Level up** by collecting XP (cockroaches drop 1, ants 2, mosquitoes 5; each level needs 1.35x the XP of the last, starting at 4: 4, 5, 7, 10, 13, 18…): pick 1 of 3 cards, each one stat and one number (range, attack damage, fire rate, Health, move speed, Health regen, dodge %, luck).
  Regen, dodge and luck start at 0; dodge caps at 60%.
  Luck makes rarer cards and treasures come up more often.
  One free reroll per act.
- **The minimap** is round, centred on you and turned so up is where the camera looks (the way forward moves you), slightly see-through.
  It's kept quiet: the room in one tone with faint footprints of the big furniture, you as a cyan arrow (the way the jelly faces), small red dots for bugs, and coloured dots for what's worth going to (gold treasures, orange elites, red boss), with a tiny ▲ / ▼ when one is well above or below you.
  A treasure or elite further away than the map shows waits on its rim, in its direction.
- **Treasures** come from treasures in the room (the golden chests), beaten elites' chests, the starting pick and the Boss reward: pick 1 of 3 to keep all run, each **Common, Rare, Epic or Legendary**.
  The pick screen's cards read name, big icon, the rarity written out, what it does, and — when the take grows a treasure already held — a `Lv 1 → Lv 2` line; the whole card is washed in its rarity's colour, harder the rarer it is, a Legendary with a gold sheen that sweeps across the card.
  Pick one and it pulses while its icon flies up to the treasure toast and the two unpicked cards burn away.
  Where a pick comes from decides what it offers: room chest options use 60% Common / 30% Rare / 8% Epic / 2% Legendary; elite chest options use 40% / 40% / 15% / 5% at 0 Luck, with no minimum-rarity guarantee.
  Luck and eligible pools adjust these odds.
  Boss rewards remain Legendary only. **Levels:** taking a treasure again raises its level (at most 5; the number in the HUD); rule-changers and every Legendary have one level.
  There are 109.
  The newer kinds: **converters** that grow one stat with another (Medicine Ball: Attack damage per 10 max Health; Roller Skate, Paperclip Chain, Piggy Bank, Spare Change, Tea Bag), **conditionals** (Dry Sock in the air, Hot Water Bottle under 30% Health), **on-hurt** ones (Rubber Duck, Hand Mirror), **procs** (Thumbtack, Toy Rocket) and Health crumbs (Meatball, Leftover).
  A tentacle line (Spaghetti Strand +1 Tentacle, Tape Measure reach, Chopsticks speed, Stinging Nettle damage) and Spring Insole (Jump height) raise stats nothing else did; Wind-Up Key brings about 20% more treasures into the room and Can Opener hits Elites and the Boss harder. **Legendary** (14): the six elements, Hand Mirror (reflects a hit every 10 s), Snooze Button (once a run, a lethal hit leaves you at half), Disco Ball (bubbles echo to the next bug for 65% damage), Bubble Bath (a ring of 8 bubbles every 4 s), Hot Water Bottle, Power Bank (every element fires 50% faster), Cat Toy Mouse (a wind-up mouse that hits the nearest bug for 30 every 10 s) and Notebook (4 cards a Level).
  The rest: the six elements and their 30 upgrades, bubble upgrades, stat boosts (regen, dodge, damage, range), Brotato-style trade-offs (a glass cannon, life steal, bait that brings more bugs and more XP) and slow growers (+max Health or damage every N kills), things that attack on their own (a chord every 5 s, remote zaps, orbiting fairy lights, a burning moonbeam, Lego traps that burst, big glowing bowling marbles, slowing cold snaps, auras), and rule-benders (marks that make enemies take more damage, more XP, better or more level-up cards, slower bugs). **Levels:** the treasures with a trick of their own whose numbers can grow have three levels: Bobby Pin, Reed Stick, Sticky Note, Cotton Ball, Rubber Duck, Whale, Baby Bottle, Bath Salt, Guitar Pick, Bath Bomb, Ice Cube, TV Remote, Lego Brick, Marble, Fairy Lights, Magnifying Glass, Glow Stick, Fridge Magnet and Houseplant.
  You can only be offered the level after the one you have; the card says **Lv 2** or **Lv 3** and what it adds.
  A critical hit shows a bright star-flash on the bug, and a slowed bug a turning frost ring under it (`--crit`, `--slowed` in `content/look.css`).
- **The Vacuum** comes when the timer runs out: a robot vacuum that powers on in front of the kitchen.
  It chases and bumps you, and cycles through attacks: a **charge** (its Warning: a strip on the floor filling under a see-through lane as tall as the Vacuum, 8 cm; then it rams down it: 4; step out of the lane, or jump right over it), **suction** that pulls you in (a floor hazard: close in on the floor it hurts, so swim hard away; a jump only buys a moment), **brush sweeps** (no Warning but the brushes whirring up, then twice a see-through low wall, 2 cm, spreads out round it to 27 cm: 3 each; jump it), dumping cockroaches from its bin, launching 4 lanternflies out of its bin in high arcs (rings mark where they land) and raising a purple shield that makes it immune until all 4 are dead (tethers show which flies hold it up; the boss bar turns purple and says SHIELDED; twice a fight at most), and (once hurt) a **spin** that sprays dust clumps all around, Shots alternating floor level (jump them) and jump height (stay down): 2 each.
  At half health it **enrages**: it stops and shudders, rearing up with its light strobing red and sparks flying (ENRAGED!), then does everything twice as fast.
  When any boss goes down, all the XP in the arena (its own and its summons') flies to you.
- Beat it and you grow: pick 1 of 3 Legendary treasures for the rest of the run, the **evolutions** among them (`content/evolutions.kdl`), then an Attack upgrade for your jelly type.
  **Man o' War**: two polyps circle you and shoot with you at half damage, −20% Health. **Immortal Jelly**: once an act a killing blow makes you an untouchable polyp for 5 s, then you bloom back whole; −25% Health and no regen. **Moon Jelly**: a pulse every 2.5 s that stings, knocks back and surges you forward. **Lion's Mane**: +60% Health and bugs touching you get stung; −15% Move speed. **Upside-down Jelly**: stand still a second to root for +80% Fire rate, +1 Health/s and +1 pierce.
  Some types can't take some of these (`not-for=`).
  Evolutions add a sail crest and polyps, a gold halo, a moon ring, a mane, or fronds on the floor (`src/adornments.js`); the player's body, face and colours stay the same.
  Dry out and you shrink back to a polyp and start over.
- **Treasure book:** the main menu's 📖 Treasure book keeps every Treasure and evolution you've picked and every Elite and boss you've beaten, across your runs in this browser (`src/collection.js`, localStorage `jellyrun.found`); unfound ones show as ?, and tapping a found one says what it does.
  A pick card for something you've never picked says **New!**, and the end screen lists the run's first finds.
  Dying also shows how close you came to the boss, your best, and your nearest golden unlock (`nextAward` in `src/cosmetics.js`), with Try again as the big button: it goes back to the title, whose Play picks a jelly and a world again.
- **Score and leaderboard:** every run ends with one score, earned act by act from the one table in `src/score.js`.
  An act pays up to 2,000 for the share of its night you survived, up to 3,000 for the share of its Boss's Health you removed, 5,000 for beating the Boss, 500 for each high-ground Elite beaten (three at most), and up to 1,000 for the share of the bugs that came out during the night that you cleared.
  An act you beat also pays up to 2,000 for Clean play, which shrinks with every point of damage you took (damage a Shield soaked still counts, and 100 points of it leaves none), and up to 1,000 for Boss pace, all of it for beating the Boss within a minute and none at three minutes.
  Kills, Levels and Treasures add nothing, and the most a run can score is 62,000.
  The end screen asks for a name (empty = Guest; the last one you typed is remembered) and posts the score only when you press **📤 Submit score** (finishing act 1 doesn't post; the run's score goes up at its end).
  The Leaderboard (🏆 in the pause menu and on the end screen) opens on Champions: the best run with each jelly type this season, a Season chip, and a note of how many of the eight types you hold.
  The All tab and one tab per jelly type show the top 10 of that board, each row saying whether the run was won or how far it got, and, when a run cleared any acts untouched, how many.
  Every score also names the world it was made in, Escape the Apartment or Again, Little Light: the two share one board, and your best run with a jelly type counts whichever world it was in.
  Your own row always shows, with its real place when it's outside the top 10.
  Once a season has ended, a **Past seasons** button on the board opens each finished season's Champions and the top three of All, read-only (`docs/agents/seasons.md`).
  The end screen offers **📤 Submit score** when the run beats your best run of its own jelly type and makes that type's top 10, so a second type's run isn't judged against your best run with another type.
  From a later act or the new world, Try again reloads into act 1's title.
  The old copy on claude.ai (last published at v361) keeps a simpler board in the artifact's own database instead: one entry per player, top 10 (`src/leaderboard.js`).
  Anywhere with no board (a saved copy) the game keeps your best in the browser.
- **4:20 per stage.**
  Then the boss comes: grab what treasures you can before it does (every act; `duration` in each stage file).
- **Act 2: the hallway and the bathroom.**
  Beat the Vacuum and grow, and the end screen offers **On to act 2 →**: the page reloads straight into the hallway, no main menu (just "Act 2" while it loads; a phone starts on its own, though Android needs a tap to go back to full screen, during the load or on **Tap to dive in** after it; desktop takes one click to lock the mouse), with everything the run had (level, stats, treasures, score so far, which also goes on the leaderboard).
  You're much stronger by now, so act 2 pushes back: bugs have 2x health, the elites 2x, the Clog 1.6x, and every hit you take does 1.5x (`toughness`, `eliteHp`, `bossHp`, `power` in `src/stage2.js`).
  It also sends a little fewer bugs (0.85x the spawn rate and how many at once, `bugs`) and each drops a little more XP (1.2x, `xpMult`).
  Its waves are four bugs, joining in turn: **house flies** from the start, **spiders** from 0:30, **millipedes** from 1:15 and **ladybugs** from 2:00.
  Five vents fling you onto the vanity, the toilet lid, the sideboard, the bench and the recycling bin, and treasures turn up in 14 spots across both rooms (bath mat, rugs, vanity, inside the sink, toilet lid, the hall runner, the sideboard, the bench…).
  The laundry and coat closets stand ajar so you can peek in, but a force field keeps you out (and out of the living room).
  Every invisible wall shows as a glowing hex force field, brightest at floor level and rippling when you swim up to it (`src/forcefield.js`); act 1's wall into the hall and both bosses' arena walls (while the fight is on) have one too.
  The vanity has an elite: **the Soap Dispenser** (the glass pump bottle by the tap, standing in for the real one; the vanity vent lands you beside it).
  Its pink soap drains as you hurt it, so the level is its health.
  It alternates a **soap squirt** (three pump strokes, each lobbing a glob onto a pink circle filling where you stand, with a see-through half sphere over it filling too: it lands as a 4 cm Blast, 2 damage if any of you is inside it, so a well-timed jump clears it; the glob leaves a slick that takes your grip away so you slide) and a **bubble ring** (it foams up while its Warning, a pink ring around it, fills, then lets go a ring of soap bubbles, Shots drifting outward with one gap to slip through, 2 each; they alternate floor level, which you jump, and jump height, which pass over you if you stay down).
  Under half health it's angry: quicker, four squirts, and a second ring right after the first with the gap elsewhere, both under the same rules.
  Beat it for a treasure pick.
  The hallway's ornate bronze wall clock over the cubby bench (the one with the tennis ball) is an elite too: **the Wall Clock**, modelled in detail after the real one (Victory in an arched niche raising a laurel wreath and holding a herald's horn, a dial with gilt Roman numerals and pierced gilt hands in a laurel garland, a bearded mask with acanthus wings, a lattice pedestal and an acanthus drop, the ring it hangs by).
  Its hands keep the real time.
  Land on the bench (the bench vent) and it comes alive: it slides down the wall to fight you there, its mask glaring (that's where to hit it), and goes back up when you leave. **Sweeping hands**: its Warning, a half circle on the bench with a see-through slab 2 cm high over it, fills while the hands whirl, then a golden hand sweeps right across it for 3 if any of you is inside that slab: jump it, or stand in a far front corner of the bench, out of its reach. **Victory's wreath**: she raises the wreath while a line on the bench shows where she'll throw it and a second line runs from her hand to your middle, mid-jump included, showing its height (both lock halfway); then it's thrown as a Shot along that line, out and back, 2 if it catches you, once going out and once coming back: be above, below or beside it.
  Under half health it also **strikes the hour**: its Warning, a small circle with a see-through ring wall round it, fills under it, then three chimes, each a golden ring wall 3 cm high rolling out across the bench, 2 each (jump each one).
  Beat it and it goes back up its wall as a plain clock.
  In act 1 it hangs there as decoration.
  A little out from the hall's far corner beside the front door stands a third: **the Cream Whipper**, a black N2O cylinder (brass valve, chrome regulator with two pressure gauges whose needles swing as it works) hosed to a brushed-steel cream whipper.
  Its **balloon**: it blows a balloon up on the whipper's nozzle (a hiss, the gauges climbing), lets it go, and the balloon (about 18 cm tall, bigger than you) drifts after you, slower than you swim, its knot just over your head, with its Warning showing how far its burst reaches: a violet circle on the floor under it, 20 cm out, following it and filling, ticking and blinking faster (no see-through sphere round the balloon itself: the balloon is the warning); 3 s after it's let go it bursts as a whole-sphere Blast, so jumping doesn't help.
  Caught anywhere in the sphere (beside it, under it or level with it): 2, and all the sound (music and effects) goes deep and muffled for 5 s, then eases back to normal over 3 more.
  Its **piping**: its nozzle follows you while your wake glows violet behind you (a strip on the floor with a low see-through ridge over it), then a stream of cream lays a star-ridged bead exactly along the path you swam, 0.8 s behind you, for 3.5 s.
  The bead is 4 cm tall and stays 4 s before it sags and fades: touch it, or stand still till the stream catches you, and it's 3 and the cream slows you, so keep moving, don't double back, and jump across your own line.
  Under 65% Health it blows more balloons at a time, pipes for 5 s and its bead stays 6 s.
  The tub is dressed after the real one (`src/bathroom.js`, decoration only): white stacked-subway tile, a pink-and-white striped non-slip mat and a domed steel drain stopper, brushed-steel spout, thermostat plate and shower slide rail with its hand shower and hose, the overflow plate and grey hose over the rim, a smiley scrub sponge and two Pantene bottles on the rim, and a black wire caddy on the back wall with its bottles and a loofah.
  The shower curtain is the real one too: see-through cream woven fabric (25% opacity), folded, with a fringe along its bottom hem, hanging from a chrome rod on rings — climb it and slip behind it into the tub.
  When time runs out **the Clog** rises from the bathtub drain and you fight it in the tub: a huge wet matted hairball (hundreds of fine strands in mixed browns with a grey and a blonde one, a pink hair tie, a bobby pin, soap scum, a cotton bud and a bead caught in it, slime dripping off it, glowing eyes and a toothy maw peering through a parting in the hair, four thick hair ropes).
  Between attacks it bounds after you in squashing hops, juking to one side as it crouches; bumping into it is a heavy wet slam (3, thrown back and tangled for a moment, the screen shaking).
  It cycles through attacks, each with a Warning: **pinball** (three leaps at you: each landing spot is a circle with a see-through half sphere over it, 13 cm round, that follows you until just before it lands, then it slams down there as a Blast: 3 and thrown back, so get out of each circle; the third slam also rolls a low ring wave out across the tub, 2.5 cm high: jump it), **comb** (hair curtains slam down across the tub in five lanes side by side, each a strip with a see-through lane 12 cm tall over it, too tall to jump: every other lane, then the ones between, then every other again: 3 and tangled, so step into the lane that just struck), **hair lash** (a rope rears up while its Warning, a line on the tub floor with a see-through lane 3 cm high over it, fills, the aim locking halfway, then whips down along it: 3 and tangled, slowed, unless you jump it), **snare** (three circles fill round you, each a Warning with a see-through half sphere 5 cm high over it, then tufts of hair spring up in them as small Blasts: 2 and slowed if any of you is inside, so a well-timed jump clears it), **roll** (it spins up while its Warning lights up, a lane on the floor with a see-through lane as tall as the hairball over it, 20 cm: a jump doesn't clear it, so get out of it; then it rolls down it: 4), **shed** (it shakes off hair tangles).
  Four yellow **rubber ducks** sit round the middle of the tub floor (hop on them).
  At 75% and again at 25% of its Health comes its **acid phase**: the spout pours toxic violet acid until the tub is half full, toxic bubbles swelling and popping on it; floating in it costs 4 Health a second, and the ducks bob up on it.
  The Clog floats at the head of the tub, where the bar says SHIELDED and it can't be hurt, and lobs a hair chunk at three of the four ducks every 1.5 s, each duck showing a circle and half sphere until its chunk lands (3, and you're thrown off): get on the duck it spares, never the same one twice running.
  After eight rounds the acid drains and the fight goes on.
  The second time the acid swirls into a whirlpool (spiral arms turning down into a dark eye): the ducks circle the middle quickly, carrying you with them, and each chunk is aimed where its duck will be when it lands.
  Below 65% it's angry: faster, shorter pauses, double lashes, and a spinning **gunk spray** in three streams of Shots at once (2 a glob; they alternate floor level, which you jump, and jump height, which pass over you if you stay down).
  Its Warnings are a sickly yellow-green. (`src/clog.js`.)
  Beat it and you grow again, into a young Medusa, and the end screen offers **On to act 3 →** the same way.
  The act lives in `src/stage2.js`; `src/stages.js` lists the acts and carries the run between them (sessionStorage, reloading the page).
- **Act 3: the bedroom.**
  Beat the Clog and the run carries on into the bedroom, 4 am to 6 am (4:20 again).
  Dragonflies, mantises, stag beetles and wasp nests defend its furniture.
  When time runs out, **The Great White One** takes over the bed: an animated plush shark that walks on fin arms and dives through the quilt.
  Its attacks include a lunging jaw snap, leap, bite/fin/tail combo, tail spin, rear bite, four consecutive eruptions, a burrowed bite, slowing maelstrom, and three fish-flinging tornadoes below 85% Health.
  Confirmed melee hits mark Prey and bleed; bites start Feeding Frenzy.
  Every attack has a finite-height warning.
  Piranha pools expire and cap at six.
  Dendi finishes it at zero Health, followed by the evolution, Legendary reward and Act 4.
  See [the model and fight notes](docs/shark-boss.md).
- **Act 4: the Encore.**
  Beat the shark and the run comes back to the living room at dawn, 6 am to 8 am, entering from the hallway door (3:00 this time).
  **Fireflies** (from the start), **monarch butterflies** (from 0:45) and **cicadas** (from 1:30) are its bugs, and three chests turn up in the night.
  A firefly flies a little off the floor, blinks its lamp on every beat, and on a bar lobs a slow blob of glow at where you are: it lands as a glowing pool that drains your Health for 10 s, and pools from several fireflies add up.
  A monarch butterfly loops round you, a few quick wingbeats then a glide, and on a beat lobs a spinning ball of hot rainbow light at where you are.
  While the ball flies it fires a flat ring of 12 bolts on every beat, each ring turned half a gap from the last, so slip through a gap or jump the ring; it lands as a burst inside the circle that fills there.
  A cicada trudges after you, then on a bar digs under the floor: a mound trails you, locks, and bursts up under the circle that fills there, tossing you; it stands dazed afterwards, which is when to hit it.
  Three Elites guard the furniture: **The Singing Bowl** on the lounge chair (rolling ring walls to jump, and a hum that fills the whole cushion but a safe circle by the bowl), **The Mushroom Pillow** on the sofa (drifting spores that burst as columns, and a ring of caps to stand still inside) and **The Headphones** on the kitchen counter (sound waves that shove you, and bursts that light one half of the counter at a time).
  All three keep the song's time, so each hit lands on the beat.
  The sun comes up through the night: its line creeps from the window wall to 3.3 m in over the 3 minutes, and standing on its side of it, on the floor or any furniture, costs 3 Health a second while the jelly dries out (bugs don't mind it; chests never turn up where it will reach before they fade; `sun` in `src/stage4.js`, `src/sunrise.js`).
  When time runs out no boss comes: the stage door opens on the media console, and landing there takes the run through to the concert arena for **The Encore**, carrying its Health, level, Treasures and kills.
  The act is two scenes of one act (`src/stage4.js`: the room's `stageDoor` leads to `ENCORE`, the arena), loaded by the same reload as an act change.
  The Encore's set changes with its Health, not the clock: its floor waves come first, then a laser on every wave, then disco ball visits from 75% Health.
  At 50% its booth shorts out for a moment and the disco ball comes down for good, and the **duet** joins the set.
  Down for good, the disco ball hangs higher, clear of the two DJs' heads.
  At 25% it's the last song, and the waves come two at a time.
  Every 16 bars (every 10 in the last song) one DJ takes a **Solo**: the silver DJ's Record toss, the gold DJ's Pyro, or the duet's Wall of sound.
  A Solo happens on the floor: the DJ vaults out of the booth onto his mark, and while he's out he is the Encore's one target, since the booth can't be hurt until he is back.
  In the duet both DJs come out together, with the one target between them.
  Touching a DJ on the floor pushes you out of his way, and his landing shoves a jelly on his mark, but he never hurts you.
  After a Solo he **bows** on the floor, and the Encore is **Exposed** while he does, so hits do 1.5x: 2 bars, or 4 if no hit reached the jelly during his Solo, then he goes home to the booth.
  The Encore's camera pulls back and aims toward the stage, so a DJ on the floor stays in view, head to feet.
  The Wall of sound replaces the old speaker pulse that used to play in every set.
  The fight's code and numbers are listed in `docs/agents/map/apartment.md` (`src/encore.js`, `content/bosses.kdl`).

**Music:** an adaptive soundtrack synthesized in the browser (`src/music.js`), in the spirit of Risk of Rain 2.
Exploring plays "Puddle Drift", inspired by Daft Punk's Tron: Legacy score: dark string pads, then a pulsing sequenced analog bass that carries the song, a slow arpeggio, deep half-time drums and toms, and a low brass lead as more bugs close in and the night gets later, with no bright highs to distract; the Vacuum fight plays "Domestic Machinery", after deadmau5's "HR 8938 Cephei" but dubbier: pumping supersaw chords, a wobbling reese bass that speeds up as the Vacuum weakens, risers into every phrase, and a supersaw lead once it's below about 60% health; its suction drags the whole mix through a dub filter.
The Vacuum has its own sounds for everything it does: a boot-up chime, an alarm and a roar for the charge and a clanging crash into the wall, a wobbling dub roar for the suction, whirring brushes and swishing sweeps, a clunk and skittering for the roach dump, a whirling siren for the spin, a wail and four pops for the lanternflies, a shimmering shield that pings when hit and shatters, an angry siren as it enrages at half health, and a long power-down when it dies.
The pause menu muffles it; 🎵 turns it off (M mutes everything).

**Getting around:** the jelly swims at a steady speed while its bell pulses in strokes (`src/swim.js`), faster the harder you push.
It has a single jump, 20 cm high (`jumpHeight` in `src/config.js`: enough to jump out of the bathroom sink bowl, 17.5 cm deep); each Pen Spring treasure adds a jump in mid-air (take up to 3 for a quadruple jump).
Floor vents fling you in an arc straight onto the sofa, coffee table, media console, desk, lounge chair and stovetop.
Use the sofa vent to reach its seat.

## Changing the game

Most changes are edits to plain-text files, not code. `CLAUDE.md` is the full map (agents read it automatically):

- **`content/enemies.kdl`**: every bug as a few numbers and a few behaviour words, e.g. `chase 0.3`, or `spit every=2.6 dmg=2 aim=0.7 shot="pin" still=true`.
  Each word is defined once in `src/words.js` with what its numbers mean.
  A typo stops loading with a message naming the file and line.
  Bugs find their way round furniture by a floor map (`src/bug-nav.js`), and the Cockroach and House spider climb furniture sides (`src/bug-climb.js`).
  On the test jungle's hills and the Acidic Bog's banks every walking bug climbs any slope or cliff (`src/bug-crawl.js`), and none walks into a Sourpool.
  Where a bug walks, how it arrives and how it times its attacks are set by `chase`, `climbs`, `hover` and the `arrive`, `attack-gap`, `notice`, `lose-track` and `startle` lines in `content/waves.kdl`.
- **`content/waves.kdl`**: how fast bugs arrive, how many at once (living bugs only: the elites and the boss don't take a place), how much tougher they get, and from when each kind appears.
- **`content/treasures.kdl`**: all the treasures, each a name, icon, text and effect words (and `levels=N` when each level is the same words once more, or `level 2 text="…" { … }` / `level 3 …` blocks that write each out), e.g. `pierce 3`, `crit chance=0.2 mult=2`, or `every 5 { ring 0.13 dmg=1 push=0.035 }`.
  A new treasure that combines existing effects needs no code.
- **`content/look.css`**: colours and render numbers: the night fill, haze, bloom, the jelly's size, colour, glow and light, how much enemies glow, gut colours, the camera, and how often and how sharp the game draws (frame-rate cap, pixel ratio range, how many lamps a phone lights at once).

**Stories** (`src/stories/<area>.js`, shared helpers in `src/stories/kit.js`, loaded in order by `src/stories.js`) are named situations in the real game, like Storybook: `index.html?story=words/spit-pin` opens one live (on a phone too), `index.html?stories` lists them all.
Each story's `play()` also runs headlessly and checks what should happen. `node tests/run.mjs` plays every story plus a phone touch check and fails on any broken behaviour or console error.
Setup: `cd tests && npm install && npx playwright install chromium`.
Baking the light also needs `pip install bpy pillow` (Blender 5.3 as a Python module).

**Balance tools** use repeatable seeds and real combat measurements: Health lost after shields, effective enemy damage after defenses, healing, revivals, and separate deaths/timeouts.
The campaign bot supports ranged, close-range and rooting styles, chooses offered rewards with seeded priorities, and carries earned builds through all four acts.
Use `node tests/balance.mjs --seeds=10,11 --styles=ranged --act-only` for a small single-act check.
Use `node tests/clear.mjs lighterFluid --build=candle --seeds=10,11` to measure an upgrade against its prerequisite, or `node tests/matchup.mjs` for treasures, live Epic cards and evolutions against different enemies.
Both encounter tools support the same styles and first/top treasure levels; stationary remains their default.
Add `--add=id` for a paired build comparison or `--synergy=itemA+itemB` for base/A/B/A+B tests.
Reports are JSON Lines, with progress on stderr; save them and compare revisions with `node tests/compare-balance.mjs before.jsonl after.jsonl`.
[Commands, measurements and limitations](docs/agents/balance-tools.md).

## Dev: layout editor

**Dev tools** sit behind one **🔒 Dev** button on the main screen: the Worker checks the password against its `DEV_PASSWORD` secret (set it with `npx wrangler secret put DEV_PASSWORD`; it isn't in the game's files, and a plain local file server opens them with any password), and it opens one sheet in four groups: Play (👹 Fight boss, 🐞 1 on 1, Act 4 preview), Tune (🧪 Test kit, ⚖️ Tuner), Build (🛠 Layout) and Check (🩺 Diagnostics), opening on the group you used last.
Unlocking them, or opening the test kit or tuner on a run, makes that run and every later one in the tab a dev run, which never reaches the leaderboard or the run log.
They stay open for the tab (sessionStorage).

**👹 Fight boss** lists every act's boss; pick one and a fresh run goes straight to its intro (level 1, no treasures), for testing the fight.
A boss from another act reloads the game into that act first, like a 1 on 1 elite pick.
(There is no generic "other act" jump any more — with more than two acts it stopped meaning anything; the Layout editor and the pickers are how you get to another act.)

**🧪 Test kit** (`src/test-kit.js`) tries any treasure or evolution on the run in front of you: search or filter by rarity, **+** adds a treasure (or its next level, or an evolution), **−** takes one away, and the row up top shows what you have. **New test run** starts a clean one with the waves off and you unable to die (both are toggles); **Spawn 10 roaches** or **a mixed pack** of this act's bugs puts something in front of you to try it on.
The game holds still while it's open; **▶ Play with this** carries on.

**🐞 1 on 1** lists every enemy (each bug, plus every act's elites; picking an elite from another act reloads the game into that act first): pick one and a fresh run starts with just it, no waves, scheduled treasures or boss.
A bug turns up near you and another comes 1.5 s after you clear it; an elite puts you on its high ground and comes back 4 s after you beat it.
Pause to pick another; Restart goes back to a normal run (`Run.startDuel` in `src/run.js`).

**🛠 Layout** (dev tools) lets you move, rotate, raise/lower, hide and delete the furniture and objects.
Tap or click an object to select it (a yellow box shows it), or pick it from the list at the top — hidden and deleted objects stay in the list so they can be brought back (⌂ puts one back, 👁 un-hides or un-deletes).
Drag a selected object to move it.
Desktop: WASD pan, wheel zoom, right-drag turns the view, Q/E rotate 15° (Shift: 90°), R/F raise/lower 1 cm (Shift: 5 cm), H hide, Del delete, Ctrl+Z undo.
Touch: drag empty space to pan, pinch to zoom, and use the bars; the **?** button lists every key and gesture.
The screen is compact: act chips and **?** on top, a slim bar (Add, Undo, Export, Done) below, and a selection bar only while something is selected (rotate, up/down, a prop's size, Stick, Duplicate, hide, delete, put back).
**Add** opens the prop library (`content/props.kdl`): tap a plant and it lands on the surface in the middle of the view, then each tap on a surface drops another until you press Esc, tap the Stamping chip or press Done.
Things you added, and copies, stick to the top of whatever is under the pointer as you drag them; the **Stick** switch does the same for furniture.
**Duplicate** copies the selected object (not the TV or soundbar, which the room draws separately), and a prop resizes from 50% to 200% in 10% steps.
**Export** has the layout code, Load and Reset all.

Edits are saved in the browser (`localStorage` key `jf-layout-v1`, one slice per act) and applied on every load before collisions are built, so moved furniture is solid where it is.
The **Act** buttons in the top bar switch which act you're editing — one per act in the game, so a new act gets one automatically — the game reloads into that act with the editor open, and each act's edits are kept and exported separately, so an edit can never leak into another act's rooms. **Export** shows a JSON code tagged with its act; paste it back to Claude to bake the layout into the stage for everyone.
Claude bakes it with `node tools/bake-layout.mjs`.
Baked edits live per act in `src/layout-baked.js`; they load first and become each object's "home", with your own browser edits on top.
Act 4 is the same living room as act 1 and always has act 1's layout, plants and things on top included: edit the furniture in act 1 and act 4 follows.
Only act 4's Elites' furniture (the Singing Bowl, Mushroom Pillow and Headphones), the two things act 1 has where they stand (the glass-shade lamp in the lounge chair and the mustard pillow on the sofa, hidden in act 4: `clears` in `src/stage4.js`) and its vents are its own; `node tests/check.mjs` and `tools/bake-layout.mjs` refuse anything else baked into act 4.
Hide just stops showing an object; **delete** (🗑) also records it as `deleted` in the export, so the bake drops it for good. **Vents** are edited here too: each shows an orange disc (the grille on the floor) and a cyan ball (where it throws you) joined by the jump's arc.
Drag either and it sticks to whatever surface is under the pointer (point at a cushion or a shelf); R/F nudge it up or down, ⌂ puts it back.
They export with the furniture as `vent:<name>` entries, which get baked into the vent list in `src/stage1.js`.
Other stage markers (treasure spots, elites) don't follow moved furniture yet.
Code: `src/layout.js` (the editing) and `src/layout-ui.js` (its screen).

## Controls

WASD move · mouse look · Space jump (hold to climb fabric; again in the air with Pen Spring) · 1/2/3 pick a card · R reroll · wheel zoom · Esc pause · F3 debug readout (position, wave, enemies, and a second line with what the last frame cost: draw calls and triangles across every render pass, compiled shaders, geometries and textures in GPU memory, pixel ratio and canvas size; a third with the graphics tier, the frame-rate cap and aim, lamps lit, and the governor's last change).
The main screen shows the version in its bottom-right corner ("Version 126": `BUILD` in `src/main.js`, bumped with every update; hover over it, or tap it on a phone, for the last 5 versions in one sentence each), with the frame rate while you were playing (below 20 fps the whole game runs in slow motion).
"Look" in the pause menu opens the jellyfish creator: pick a species (Sea Nettle, Moon Jelly, Lion's Mane, Box Jelly, Crystal Jelly, Fried Egg), then its colours, eyes (dots, big, sleepy, fierce or cyclops: flat on the bell, sized to fit each species), mouth and something on top (16 hats and toppers: antennae, sprout, party hat, bow, crown, horns, top hat, beanie, witch hat, cowboy hat, a spinning halo, flower, propeller cap with a spinning propeller, chef hat, cat ears, unicorn horn).
Every jelly glows and is the same size.
On phones: left thumb moves (full speed anywhere past 70% of the ring, however far you drag; a new thumb always takes the stick), right thumb looks, ⤴ jumps (hold to climb; tap again in the air with Pen Spring).
The whole page blocks browser zoom during two-thumb play, including missed presses beside Jump or the map.
The pause menu also blocks pinch and double-tap zoom, while its buttons and vertical scrolling stay usable; the home menu retains deliberate pinch zoom.
The title is slim: How to play, Play, and three tiles (Treasure book, Trophies, which opens a small chooser for Achievements and the Leaderboard, and Change your look), with a gear in the top corner that opens Settings.
Settings is a sheet (`src/main.js`, built from the UI kit in `src/ui-kit.css`) with Sound, Music, Graphics, Frame rate on phones, Text size (Normal or Large, kept in `jellyrun.textSize`), Install app when the browser offers it, and the Dev unlock.
The pause menu is a character sheet that deals itself in and rings the stat tiles that moved since the last pause: Resume, Settings and Main menu (tap twice to leave the run) beside the time to the Boss, then a card with your jelly's portrait, Level, Health and XP above one tile per stat (with how far each has moved since the run began), and a card with a shelf of the Treasures you carry where tapping one shows what it does (`src/pause-summary.js`).

## Hosting on Cloudflare (public leaderboard)

The game also runs as a Cloudflare Worker named `jelly-fight` (`wrangler.jsonc`).
Its address is <https://jellyrun.org> (a custom domain on that Worker).
The Worker's old address, `jelly-fight.nycjfc.workers.dev`, sends players to jellyrun.org with their saves in the link (`src/rename.js`), since a browser keeps saves per address.
The Worker serves the game's files from Cloudflare's CDN and answers `api/scores` (`worker/index.js`) from a D1 database called `jelly-fight-scores`, so anyone can post a score: signed in or not, any organization.
`src/leaderboard.js` uses that; only the old claude.ai copy (v361) uses the artifact's database.
A score is only accepted when it is the last act of a run its player logged in `run_summaries` and that run looks playable (`checkRun` in `worker/index.js`: acts follow on and finished, believable levels, acts 1-3 lasting 250 s or more, no treasure past 5 copies, a jelly type the game has, not Easy mode, and no more play time than the server's own clock saw between the run's first and last report), so a score typed into the browser's console no longer lands on its own.
The Worker also rebuilds the score from those logged acts (`src/score.js`), so a posted score must match them, and it keeps each player's best run per season and jelly type in its `board` table.
The death and win screens' beta bubble posts what a player types to `api/feedback`, kept in the same database's `feedback` table (only on the game's own site; there is no way to read it over the API).
To read it, open Cloudflare's dashboard, Storage & Databases, D1, `jelly-fight-scores`, Console, and run `SELECT datetime(at / 1000, 'unixepoch') AS sent, text, build, act, won, score, device FROM feedback ORDER BY at DESC LIMIT 100;` (or the same query with `npx wrangler d1 execute jelly-fight-scores --remote --command "…"`).
Actual play on the game's own site records compact balancing data in the private `run_summaries` table: one row per player/run/act, updated at the start, at the ending, and when leaving the tab, with no recurring gameplay uploads.
Failed reports retry from a local queue bounded to 32 acts and seven days; batches and revisions prevent duplicate records and older checkpoints replacing completed results.
The data includes build, act, outcome, time, level, kills, treasures, evolutions, Health lost by source, boss Health remaining, and device; dev modes and story URLs are excluded.
New reports also include Elites beaten, chosen Treasure counts, Treasure pickups with active-play timestamps and stack counts, and the unit and attack responsible for death.
Historical records remain in `runs`; [Run data](docs/agents/run-data.md) explains coverage, capacity, and the D1 queries for balancing.

- **Deploys:** Cloudflare Workers Builds, connected to this GitHub repo (`Chanksyou/Jellyfight`; the Cloudflare GitHub app needs access to it).
  Don't use the dashboard's "Import a repository": it makes a separate copy that never gets updates.
  Every push to `main` redeploys.
  Build command: none.
  Deploy command: `npx wrangler deploy`.
  Wrangler first runs `tools/stamp.mjs` (`build` in `wrangler.jsonc`), which names every code and content file in `index.html`'s import map by a hash of its contents, so a phone can't mix two versions' files.
  The repo's own `index.html` stays plain, so a local server still needs no build.
  Wrangler creates the D1 database on the first deploy (no ID to paste), and the Worker creates its tables on the first request.
- **What's served:** the repo root, minus what `.assetsignore` lists (`tests/`, `tools/`, `worker/`, the config, the docs, and the unused whole-apartment models).
- **The board's rules:** a player is a random id kept in their browser, and the board only ever sends back your own (an id is all it takes to post as that player).
  Scores are capped at 62,000 (the most a run can score, `src/score.js`), names are trimmed to 20 characters with HTML and invisible characters stripped, and each player can post once every 15 s and each address once every 5 s (addresses are stored only as a salted hash; set an `IP_SALT` secret on the Worker to choose your own salt).
  Scores come from the player's browser, so this stops casual cheating, not a determined cheater.
- **Try it locally:** `npx wrangler dev`, then open http://localhost:8787.

## How it fits together

The apartment is a static 3D model, baked to `assets/apartment.glb` (geometry, materials, textures, and doors as separate nodes), plus `assets/apartment.json` (floor plan, acts, door angles, the lights at midnight).
The game doesn't load that whole file: `tools/split.mjs` cuts it into one file per act, and each act loads only its own rooms. `apartment-act1.glb` (~3.6 MB) is the living room and the hallway you can see down from it (seen only: an invisible wall keeps you out of it in act 1), plus every room's walls, floors and doors, so every view is solid; `apartment-act2.glb` (~1.1 MB) the bathroom and hall closets; `apartment-act3.glb` (~0.9 MB) the bedroom.
A stage lists the parts it needs (`parts` in `src/stage1.js`); `GAME.loadRooms(['act2'])` brings in more at the start of a later act (solid, with layout edits, on the minimap, with that act's lamps).
Each part is meshopt-compressed (needs WebAssembly) with a `-q` twin used automatically if WebAssembly is blocked.
The apartment's 33rd-floor windows look out onto Greenpoint through a stitched daytime panorama and a simulated night view in one draw, with moving headlights and windows that follow the room clock (`src/skyline.js`, `--skyline-*` in `content/look.css`).
Nothing from the original apartment app runs in the game.
A few baked pieces that read as flat cutouts at jelly height are replaced at load by detailed models built to their measured boxes (`src/set-dressing.js`): the wall TV (a glossy near-frameless panel on its mount) and its soundbar, and the shower curtain.
On a phone the baked glass (the coffee and side table tops) is softened at load instead (`softenGlass` in `src/apartment.js`): no clearcoat, roughness at least 0.15 — the clearcoat's second specular lobe against every lamp was the frame-rate cliff when the table filled the view.

`src/boot.js` sets up three.js (r186 from jsDelivr), loads the apartment with `src/apartment.js`, then starts `src/main.js`.

The apartment's colors and lights were authored for three.js r128, so the game keeps color management off and `src/legacy-lighting.js` renders the lights with r128's falloff and scaling.

The camera can sit 2 mm from a wall without flicker thanks to a reversed depth buffer (`src/boot.js`).
Where the GPU lacks it, desktop falls back to a logarithmic depth buffer and phones (log depth defeats their GPUs' hidden-surface removal) to a 5 mm near plane.

### Re-baking the apartment

`tools/apartment-source.html` is the full apartment app, kept only as the source for the bake.
After changing it:

```
cd tools
npm install
npx playwright install chromium
npm run export
```

Where jsDelivr is blocked or Playwright's Chromium isn't installed (a cloud session), point the bake at a local three.js 0.170.0 (`npm pack three@0.170.0`, unpacked) and the machine's Chromium: `CHROMIUM=/opt/pw-browsers/chromium_headless_shell-1194/chrome-linux/headless_shell THREE_LOCAL=/path/to/three/package node export.mjs`.

The bathroom's close-up details live in the source too: the vanity's undermount basin (a real bowl under a hole in the counter), the oval toilet seat, the loop-pile bath mat, canvas laundry bags, panelled doors and fabric coats.
A material whose bump map is its own color map keeps its bump through the bake.

The exporter (`tools/exporter.js`) keeps the meshes inside the rooms.
It drops everything else: the neighborhood, the corridor, the sky, Dendi (the game's cat is built at runtime instead — see Characters above), particles and helpers.
Doors are exported closed as `door-<id>` nodes. `tools/compress.mjs` then meshopt-compresses the geometry (about 17 MB down to 5 MB).
After a re-export, or after moving furniture in `src/layout-baked.js`, bake the corner shadows again: `node tools/bake-ao.mjs` (about 10 minutes an act; it uses the tests' setup).
Then bake the light again: `node tools/bake-light.mjs` (Blender's Cycles on the processor, about 30 to 60 minutes an act).
It needs Blender as a Python module and Pillow: `pip install bpy pillow` (Blender 5.3).
`node tools/light-shots.mjs` shoots each act with the bake and with every lamp live, side by side.

| File | What it does |
| --- | --- |
| `src/boot.js` | Renderer, camera, loading screen; loads the apartment, starts the game. |
| `src/apartment.js` | Loads the baked apartment, recreates its lights and reflections, exposes the doors. |
| `content/*.kdl`, `content/look.css` | What things are (bugs, waves) and how they look. See "Changing the game". |
| `src/words.js` | The vocabulary: bug behaviours (`ENEMY_WORDS`), treasure effects (`TREASURE_WORDS`, `TIMED_WORDS`), each word once with its doc, arguments and settings. |
| `src/content.js`, `src/kdl.js`, `src/look.js` | Load and check the content files before the game starts. |
| `src/stories.js`, `src/stories/`, `tests/run.mjs` | Named situations that prove behaviour; the headless runner. |
| `src/main.js` | Wires everything up: pause menu, mode switching (play, creator, layout), and the frame loop, which only works out dt and calls each system's `update` in order. |
| `src/systems.js` | The per-frame systems: clock (dt clamp, hit-stop), gameplay, layout editor, touch controls, idle avatar, input, camera (follow, creator orbit, shake), soft shadows (each shaped like its caster, leaning away from the room's light), HUD, debug readout, render. |
| `src/shadow-shapes.js` | The shadows' shapes: every bug model, Elite, boss and the jelly drawn once from above at load into one 512 px picture (a sharp and a soft copy), read by the shadows' one draw. |
| `src/events.js` | The event bus (synchronous `on`/`emit`) and the event list. Systems don't change each other's data: attacks emit `damage_taken`, `status_applied` and `knockback` with a target id (`'player'` or an enemy's id); enemies.js and run.js own the HP, status and position they apply to, and announce `enemy_hit`, `enemy_frozen`, `enemy_killed`, `elite_defeated` and `boss_health`. |
| `src/feedback.js` | Listens for enemy hits, freezes and kills and plays the numbers, bursts, shake, hit-stop and sounds. |
| `src/music.js` | The soundtrack, synthesized live (no files), Risk of Rain 2 style: "Puddle Drift" while exploring (after Daft Punk's Tron: Legacy score: C minor, 4/4 at 100 BPM, dark and low; a sequenced analog bass in 16ths with a sub under every note carries it, with dark string pads, a slow mid arpeggio, deep half-time drums with toms, and a low swelling brass lead layering in as bugs close in and the night goes on; the mix is rolled off above ~5 kHz so nothing sharp competes with the game's sounds) and "Domestic Machinery" for the Vacuum (after deadmau5's "HR 8938 Cephei" with a dubby twist: F minor, 4/4 at 128 BPM, supersaw chords pumping against the kick, a pluck arp whose filter opens as the fight goes on, a reese bass wobbling faster as the Vacuum weakens, risers and drops, and a supersaw lead for the last stretch; while the Vacuum sucks, the whole mix is dragged through a resonant dub filter). Layers change on the bar; menus muffle it; 🎵 in the pause menu turns it off. `node tools/music.mjs out 90` renders both to WAV. |
| `src/config.js` | Tuning numbers: player size, speed, jump, gravity, camera. Units are meters. |
| `src/character.js` | Character looks (options, defaults, random) and the procedural model + animation (the jellyfish's pulsing bell). |
| `src/swim.js` | One bell stroke: the squeeze, the thrust, and how often strokes come. Shared by movement and animation. |
| `src/tentacles.js` | The jellyfish's 6 live tentacles: each a simulated chain (sprung toward a hanging pose, firm at the root and loose at the tip, slowed by the water, kept at its length), so bell pulses and turns travel down them as waves and the tips trail and swing; they stream when falling and whip out when the Lash strikes. |
| `src/creator.js` | The jellyfish creator panel (species, colours, finish, face, hat). |
| `src/hud.js` | Health, XP, boss countdown and night clock, treasures, minimap with markers, boss bar, hints, toasts. |
| `src/graphics.js` | Post-processing: ambient occlusion (N8AO, a desktop's High only: a phone's High is one scene render with the baked corner shadows and 4x smoothed edges), depth of field, a half-resolution bloom added in by the output pass, vignette. Low / Medium / High in the pause menu (phones default to Medium, desktops to High). The dev tools' AO, Bloom and Lamps switches turn each off to feel what it costs. |
| `src/baked-ao.js`, `tools/bake-ao.mjs` | Corner shadows baked once per act into a small 3D texture of how open the space is (`assets/ao-<act>.*`); Low, Medium and a phone's High read it in the apartment's shaders instead of running N8AO. |
| `src/baked-light.js`, `src/piece-light.js`, `src/bake-lights.js`, `tools/bake-light.mjs` | Light baked once per act in Blender (`assets/light-<act>.*`), lamps and bake-only lights with soft shadows and bounce: a picture for the walls, floors and ceilings read by world position, with light maps for the big pieces of furniture in it, and a grid of light from 6 directions every 10 cm for the rest of the furniture; the jelly's glow stays live on top. |
| `src/static-batch.js` | Furniture that shares a material is drawn as one BatchedMesh; each piece stays its own mesh for collisions, doors, the layout editor and camera fades. |
| `src/pacing.js` | How often and how sharp: a frame-rate cap (phones 60 by default, even on a 120 Hz screen, with 30 in the menu's Frame rate pick for a cooler long run; 20 behind menus) and a governor that drops the pixel ratio straight to what should hold the frame rate when frames run long, and tries a sharper one ever more rarely. A steady 30 fps that fewer pixels don't speed up (iPhone Low Power Mode) is treated as a cap, not slowness, and frames made late by their own script don't lower it. |
| `src/light-slots.js` | Phones light the room with 6 shared lights (`--phone-lights`) instead of all 15+ lamps: the lamps lighting the jelly most fade into them as it swims. The light count never changes, so no shader rebuilds mid-game. |
| `src/gpu-recovery.js` | When the graphics chip resets (iOS backgrounding, out of GPU memory): pauses with a note, rebuilds once the browser gives the GPU back, and only offers a reload if it never does. |
| `src/surfaces.js` | Close-up surfaces: the fine grain multiplied into the rooms' colours (wood pores, woven cloth, paint stipple, stone speckle; Medium and High), and photo textures that replace drawn ones (`SURFACES`, files in `assets/textures` made by `tools/textures.py`). |
| `src/player.js` | Swimming movement, low-gravity jump and mid-air jumps (Pen Spring), vent launches, climbing, wall sliding, stepping up small ledges. |
| `src/camera.js` | Orbit camera that follows the player from a fixed angle and distance (about 60 degrees down, 0.6 m on phones; `--camera-tilt`, `--camera-distance` in look.css; the new world's own, further back and flatter, are `--new-world-camera-*`). It never tilts or snaps on its own. The walls, floors, ceilings, window glass and doors (`structural`, tagged when the apartment is baked: `tools/exporter.js`) never fade: the camera keeps inside them by dollying in along the same view (`--camera-clear-*` in look.css: 4 cm kept for the near plane and combat shake, never closer than 16 cm, an approach band 12 cm out; it looks a third of a second ahead along the turn and the jelly's motion and glides in at up to 6 cm a frame, moves at once only for a wall reached sooner than that, and goes back out after 0.1 s over about 0.25 s). Whatever else would block the view fades out instead, furniture over the jelly (the coffee table, the media console, the counter overhang) and anything between the camera and the jelly (a sofa back), solid again once clear. Five rays to the camera, each looking through up to three things; a piece's instanced parts (the hall sideboard's flutes), which no ray can hit, fade along with it. Every see-through copy's shader is built behind the Play button, and every texture and mesh goes up to the GPU there too, so turning toward a new corner doesn't stall a phone. |
| `src/collision.js` | Raycast collision against the apartment's meshes, with a BVH per mesh and a nearby-object filter. `cast()` walks the BVH itself, reading triangles straight from the typed arrays, so a ray that misses allocates nothing (it runs 100+ times a frame in a fight). That walk depends on the node layout of the three-mesh-bvh in `vendor/` (0.8.3; 0.9.4 changed it), so at boot it casts test rays both ways and stops the game with a clear message if they disagree. |
| `src/batch.js` | Instanced drawing for the small moving things (bug parts, bubbles, puffs, gut chunks, rings, XP drops, tentacles, laser bolts). They stay normal meshes for the game code but are hidden from the camera; once a frame, before rendering, the batcher draws each geometry + material group as one InstancedMesh, with per-instance color and fade for effects. A big fight is ~300 draw calls instead of ~2,100. |
| `src/vfx.js` | The combat visual language (Returnal-style): hostile attacks in hot colours, one per source (`--hostile-*` in look.css), friendly in cool ones; glowing projectiles (white-hot core, halo, trail), floor warnings that fill until the hit (`TeleMaterial`: circle, wedge, strip) and impacts (flash, sparks, shockwave). All the glows are one particle draw call. |
| `src/input.js`, `src/touch.js` | Keyboard and pointer-lock mouse; phone joystick, look drag and buttons. |
| `src/errors.js` | On-screen error panel and the Diagnostics readout (dev tools, or `#debug`). |
| `src/boot.js` | Creates the renderer: a reversed depth buffer where the GPU has `EXT_clip_control` (iPhone Safari 17.4+, desktop Chrome) so the camera keeps a 2 mm near plane cheaply; otherwise log depth on desktop and a 5 mm near plane on phones. |
| `src/legacy-lighting.js` | Renders r128-era lights under r186. |
| `vendor/` | three-mesh-bvh 0.8.3, n8ao 2.0.1 (plus a stub for its unused `postprocessing` import). |

## Characters and swapping in a real model

A look is plain JSON (`{ name, body, finish, color, accent, pattern, eyes, eyeColor, mouth, top, topColor, feet, size }`). `buildCharacter(look, heightMeters)` returns an avatar:

```js
{ root: THREE.Object3D, update(dt, { speed, walkSpeed, grounded, vy, swim, vel }), land(impact), dispose(),
  pulse(), tentacles }   // optional: a jump's bell squeeze; a TentacleRig the Lash strikes with
```

The player only talks to that interface (`player.setAvatar(avatar)`), so a rigged glTF character can replace the procedural one by writing another builder that returns the same shape.
It would drive its animation mixer from `update()` and map the look's colors and hat onto the model.

**Dendi the cat** (`src/cat.js`) is a procedural model in his own right: one skinned mesh (26 bones) built and painted from photos of the real cat — brown mackerel tabby, bold black dorsal stripe, M forehead, green eyes, black bow collar — with procedural poses (idle, curious, walk, trot, sit, loaf, stretch, and a paw smack).
He is never seen during a run: he exists hidden in every act, and when a boss's Health reaches zero the fight freezes, the screen fades to black, and he is standing beside the boss when it fades back (on the bed beside the shark in act 3) — one smack of his paw starts the death animation, and then he is gone again.
While he's there the camera moves to a view of its own, side-on to him and the boss with the jelly in front, from inside the arena with nothing in the way (looking down into the bathtub for the Clog; `--cat-scene-*` in look.css), and eases back afterwards.
The bosses only go *doomed* on their own (`dying` in `src/vacuum.js` / `src/clog.js` / `src/shark.js`); the scene in `src/main.js` calls `die()` at the moment the paw lands.

## Stage and tuning files

| File | What's in it |
| --- | --- |
| `src/stage1.js` | The living room: rooms, start, doors, invisible walls, vents (and where each lands you), treasure spots, boss arena and its walls. Positions are world meters. |
| `src/stage2.js` | Act 2, the hallway and the bathroom, in the same format, plus `toughness` (bug health multiplier) and `evolve` (the metamorphosis line). Waves pick their act with `act=2` in `content/waves.kdl`. |
| `src/stage3.js` | Act 3, the bedroom, in the same format, plus where its wasp nests hang (`nests`) and the shark arena on the bed (`boss`; `hide`: the shelf plant and plushies gone for the act). |
| `src/stages.js` | The acts in order, which one this page plays, and the run carried between them. |
| `src/stats.js` | Base stats, level-up cards and their numbers, XP curve, treasures. |
| `content/evolutions.kdl` | The evolutions (after each act's boss), in treasure words; `src/adornments.js` builds the piece each adds to the jelly. |
| `src/enemies.js` | Enemy types (health, speed, damage, size, XP), their angry eyes, and how they move. |
| `src/run.js` | Wave pacing, treasures in the room (scheduled, and elites' chests) and treasure picks, damage, treasure effects, boss flow, death and victory. |
| `src/elites.js` | The high-ground elites: Controller, Mug and Kettle, their models and attacks. |
| `src/gadgets.js` | Treasures that act on their own: Guitar Pick, TV Remote, Fairy Lights, Magnifying Glass, Glow Stick, Ice Cube, Lego Brick, Marble, Bubble Bath, Cat Toy Mouse (its wind-up mouse model too), and the when-hit effects. |
| `src/bubbles.js` | The main attack: bubble volleys, steering, popping, splash, the bubble treasures and the six elements. |
| `src/bubble-looks.js` | What each element bubble looks like in flight: a fireball with licking flames, ball lightning crackling with arcs, a spinning ice shard with a frost trail, a dripping acid glob, a wind gust of spinning rings and spiral wisps, a glitter bomb shedding sparks. All instanced, glows in one draw call. |
| `src/combat.js` | The Lash (close-range tentacle sting): targeting and picking which tentacle strikes. |
| `src/vacuum.js` | The Vacuum, stage 1's boss, and its attacks. |
| `src/shark.js` / `src/shark-model.js` | The Great White One, Act 3's boss: attacks, bounded hazards and the articulated procedural plush model. |
| `worker/index.js` | The Cloudflare Worker: serves the game and the public leaderboard API (`wrangler.jsonc`, `.assetsignore`). |
| `src/forcefield.js` | The glowing force field drawn over each invisible wall. |
| `src/whipper-model.js` | The Cream Whipper elite's model (N2O cylinder, regulator and gauges, hose, whipper) and its balloons. |
| `src/clock-model.js` | The detailed hall clock (the Wall Clock elite's model, and decor in act 1). |
| `src/croc-model.js` | The plush alligator (act 3's Alligator elite): one shared plush material, merged into a few pieces that move (jaws, eyes, tail). |
| `src/bull-model.js` | The plush bull (act 3's Bull elite): one shared plush material in four pieces (the body, the eyes that close, two horns that swell and glow), and the little bulls it summons, merged into one low-poly geometry. |
| `src/coffer-model.js` | The Latticework Coffer (act 3's mimic box Elite): one shared vertex-coloured wood material in a few pieces that move (the base, the hinged lid, the pleated bellows and the arm they stretch into, legs, tendrils), its unlit glowing eyes, and its tongue and jewels. |
| `src/bowl-model.js` | The Singing Bowl (act 4's lounge-chair Elite): a bronze bowl banded in gold, its golden cushion and dark wooden striker (three vertex-coloured materials), and its song glowing inside it. |
| `src/pillow-model.js` | The Mushroom Pillow (act 4's sofa Elite): a plush toadstool, its fat cream stem and red cap dotted with cream spots (two vertex-coloured materials), and those spots glowing as it gathers spores. |
| `src/headphones-model.js` | The Headphones (act 4's kitchen-counter Elite): black over-ear headphones standing on their two ear cups, swivelled flat to face forward like a pair of speakers, the band arching over them with its grey padding (two vertex-coloured materials), and each cup's speaker glowing as it gets ready to play. |
| `src/encore.js` | The Encore (act 4's concert-arena boss): its set list by its Health (waves, lasers, disco visits, Solos, the last song), its DJs' Solos and bows, and the Exposed bonus. |
| `src/encore-floor.js` | The Encore's floor waves: each DJ's shapes across the floor, and the DJs' gestures as they call them. |
| `src/encore-laser.js` | The Encore's lasers: a flashing band, then a plane that sweeps across the floor on the beat. |
| `src/encore-disco.js` | The Encore's disco ball visits: spots that wheel, stop and strike. |
| `src/encore-contact.js` | The Encore's stage edge, which shocks a jelly that touches it. |
| `src/encore-records.js` | The silver DJ's Record toss: each record lands on a lane locked a beat before, stands a few bars, then shatters. |
| `src/encore-pyro.js` | The gold DJ's Pyro: sets of flame lanes at the stage lip, one lane set a beat. |
| `src/encore-wall.js` | The Wall of sound: the duet's wall, which rolls across the floor and spares only the strip behind a standing record. |
| `src/encore-model.js` | The two DJs of the Encore: each one's torso, arms and head, and the poses they strike. |
| `src/critters.js` | Bug models with moving legs and wings: cockroach, the ant with its pushpin (`buildPushpin` is the thrown pin), mosquito, the spotted lanternfly (high detail: painted wings, flashes its red hindwings when it leaps). The house fly (act 2: a bristly black thorax, glossy red-brown compound eyes, amber-veined wings and spiny legs; it rubs its front legs, then shoots out its proboscis to poke you). The giant millipede (act 2: a body that follows its head's path like a snake, legs rippling in waves, coiling into a spiral wheel to roll). The ladybug (act 2: hinged elytra that lift to show its missile) and the homing missile itself. The dragonfly (act 3: faceted blue eyes, a striped hairy thorax, a ten-segment spotted abdomen, four wings netted with veins and an amber pterostigma, beating out of step). The praying mantis (act 3: a jointed raptorial foreleg rig that folds in prayer, rears open and snaps shut) and the horsehair worm (its carcass rolled on its side, the worm a chain of tube pieces drawn as one instanced batch, bent along a curve that blends between writhing, rearing back and lashing out). The wasp (`buildWasp`: a yellowjacket, kidney-shaped eyes notched yellow, a fuzzy black thorax spotted yellow, a banded abdomen with black dots and a sting, amber-veined wings beating, yellow legs with orange feet) and its paper nest (`buildNest`: a grey teardrop of overlapping shell layers in wavy bands, streaked paper, a lipped entrance at the bottom), both in the wasp's radius units so one scale keeps the nest four times as tall as the wasp is long (`NEST`); the story `models/wasp-and-nest` shows them. |
| `src/jungle-bugs.js` | The jungle's own four bugs, built the same way: tiger beetle, leafcutter ant (its thrown leaf), vampire moth, peacock katydid. |
| `src/mire-bugs.js` | The Acidic Bog's own four bugs: scorpionfly, diving bell spider, mole cricket, phantom crane fly. |
| `src/native-kit.js` | Parts both of those share: wings, feelers, legs on their gait. |
| `src/traversal.js` | Vent launch pads, climbing, and per-stage apartment setup (doors, see-through curtain, walls). Objects are looked up by name, e.g. `Shower curtain`. |
| `src/pickups.js` | XP drops and the treasure's golden chest. |
| `src/xp-shine.js` | The glow, cut-glass faces and glint on XP. |
| `tools/usdcraft-import.py`, `tools/prop-import.mjs`, `tools/props-src/` | Extracts a USDCraft OpenUSD asset (`.usdc`/`.usda`) with its physics and surface metadata (`usdcraft-import.py`) and turns downloaded or extracted models into a prop source (cut to a triangle budget, smooth normals, baked shading, colours or one small texture); `content/props.kdl` names it with `file=` and `node tools/props.mjs` bakes it into `assets/props.glb`. |
| `src/first-run.js` | A player's first run: who's new (saved in the browser) and the first-run rules the run asks about (a first run is Normal; the Health hint on the first hit; the minimap comes with the first Treasure). |
| `src/ui.js`, `src/hud.js`, `src/fx.js` | Menus, HUD and minimap, damage numbers and poofs. |

## Credits

The floor's laminate texture (`assets/textures/floor-laminate.webp`) is ["Laminate Floor 02"](https://polyhaven.com/a/laminate_floor_02) from Poly Haven, CC0; `tools/textures.py` resized it and matched its colour to the drawn floor.
The wood furniture's veneers (`veneer-kitchen`, `veneer-oak`, `veneer-walnut`) are ["Oak Veneer 03"](https://polyhaven.com/a/oak_veneer_03), ["Oak Veneer 01"](https://polyhaven.com/a/oak_veneer_01) and ["Natural Walnut Veneer"](https://polyhaven.com/a/natural_walnut_veneer) from Poly Haven, CC0.
The bathroom's wall tile (`tile-white`) is ["Long White Tiles"](https://polyhaven.com/a/long_white_tiles), its floor tile (`tile-dark`) is ["Granite Tile"](https://polyhaven.com/a/granite_tile), the kitchen's backsplash is ["Rounded Square Tiled Wall"](https://polyhaven.com/a/rounded_square_tiled_wall) and its counter (`counter-stone`) is ["Granite Tile 03"](https://polyhaven.com/a/granite_tile_03), all from Poly Haven, CC0.
The corduroy sofa's texture (`sofa-corduroy`) is drawn in code by `tools/textures.py`, so it needs no credit.
`tools/textures.py` resized each one and matched its colour to the drawn texture it replaces.
The jungle's and the bog's scanned soil, rock and bark (`land-scans`) are ["Gravel 015"](https://ambientcg.com/a/Gravel015), ["Rock 023"](https://ambientcg.com/a/Rock023) and ["Bark 001"](https://ambientcg.com/a/Bark001) from ambientCG, CC0; how the jungle's moss lies and the veins of its leaves (`jungle-scans`) are ["Moss 001"](https://ambientcg.com/a/Moss001) and ["Leaf 001"](https://ambientcg.com/a/Leaf001) from ambientCG, CC0; the salt shore's crust (`shore-scans`) is ["Rock 045"](https://ambientcg.com/a/Rock045), and the coast's sand, black rock and sandstone (`coast-scans`) are ["Ground 026"](https://ambientcg.com/a/Ground026), ["Rock 016"](https://ambientcg.com/a/Rock016) and ["Rock 004"](https://ambientcg.com/a/Rock004), all from ambientCG, CC0.
`tools/land-scans.py` keeps how light and how high each is, not its colour.

The marble-pot snake plant prop (`tools/props-src/marble-snake.glb`) is made from ["Snake Plant 1 Low Poly"](https://sketchfab.com/3d-models/snake-plant-1-low-poly-19ab859398904931bbe42406230e4fe0) by THEAPPXR, licensed under [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/); `tools/prop-import.mjs` cut its triangles, baked its pot texture and shading into vertex colours and shrank its leaf texture.
