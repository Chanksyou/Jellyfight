# Jelly Run

A jellyfish roguelike in a real-scale apartment at night. Core systems a player must understand use plain game words, the same in the game's text, its code and its content files; the things a player meets (items, bugs, Bosses, species) keep their own names.

## Language

### Core systems

**Health**:
How much damage the jelly can take before the run ends.
_Avoid_: Moisture, HP

**XP**:
What fills the bar toward the next Level; bugs drop it as XP droplets the jelly collects.
_Avoid_: Dew, experience points

**Health regen**:
Health the jelly gets back each second on its own.
_Avoid_: Moisture regen

**Shield**:
A pool on top of Health that takes damage first, shown as its own bar at the end of the Health bar. After 5 s without damage it refills to full in 2 s.

**Focus**:
The third pick of the same level-up card in a run counts double. A Focus card has a rainbow border and a "Focus x2" tag, and each card shows three dots that fill as you take it.

**Level**:
The jelly's rank within a run; each new Level offers a choice of cards that raise its stats.

**Luck**:
The jelly's chance to be offered rarer cards and Treasures. A Spin's Luck panel shows the odds for each rarity, before and after Luck. A few Treasures earn it (Spare Change, Red Envelope, Black Cat) and a few spend it in play (Pressed Clover turns it into Crit chance, Rabbit's Foot and Twin Cherries roll chances set by it).

**Spin**:
The slot machine that plays before a level-up's cards or a Treasure pick: its reels land on the cards you're offered, and tapping stops them early. Boss rewards and Attack upgrades don't spin.
_Avoid_: Roulette, lottery

**Reel**:
One column of a Spin, one for each card offered (four with the Notebook).

**Re-spin**:
A button on a Treasure pick (the Plunder Jelly's, and Loaded Dice's): it rolls new Treasures and plays the Spin again. Not the level-up's Reroll.

**Trade**:
A button on a Treasure pick (Pawn Shop): skip the offer and level up Treasures you already own instead.

**Gamble**:
A button on a Treasure pick (the Plunder Jelly's): a 1 in 2 chance to take 2 of the offered Treasures, else none and +8% Move speed for the act. It never costs Health.

**Attack damage**:
How hard each of the jelly's attacks hits.
_Avoid_: Pop damage, Bubble damage

**Fire rate**:
How many times the jelly attacks each second.
_Avoid_: Blow rate

**Attack size**:
How big each of the jelly's attacks is; bigger ones are easier to land and splash wider.
_Avoid_: Bubble size

**Range**:
How far the jelly's attacks fly before they stop.

**Dodge**:
The chance a hit on the jelly misses, up to 60%, or higher with a Treasure that raises maximum Dodge.

**Attacks**:
How many attacks the jelly fires side by side in each blow (the stat; the thing a run's attack does is its _attack_).
_Avoid_: Bubbles (as a stat)

**Move speed**:
How fast the jelly swims.
_Avoid_: Swim speed

**Jump height**:
How high the jelly jumps.
_Avoid_: Bounce height

**Tentacle damage**:
How hard each tentacle lash hits. ("Sting" was its old stat name; stinging is still fine as a verb.)

**Tentacle speed**:
How many tentacle lashes the jelly makes each second.
_Avoid_: Lash speed

**First run**:
A new player's first run of act 1, in either world, which introduces the game's systems one at a time; it ends for good once one of their runs ends.
_Avoid_: Tutorial, onboarding run

**Pearl**:
What every run that ends earns, banked between runs and spent on shop looks in Change your look. The golden awards can't be bought; they're earned by what you do.
_Avoid_: Tokens, coins

**Score**:
What a run is ranked by: each act pays for its night survived, its Boss's damage and beating it, Elites beaten, Bugs cleared, Clean play and Boss pace (`src/score.js`). Kills, Levels and Treasures add nothing of their own.

**Clean play**:
A score part for a cleared act: all of it with no damage taken, less for every point of damage, none at 100. Damage a Shield takes counts too.

**Boss pace**:
A score part for a cleared act: all of it for beating the Boss within a minute, falling to none at three minutes.

**Season**:
The board's period: each season keeps its own boards, and runs are posted to the current one. The owner decides when a season ends.

**Champion**:
The player whose run is the best with one jelly type in the current season. The Champions tab lists one for each jelly type.

### Things the jelly meets

**Treasure**:
An item the jelly keeps for the rest of the run, chosen from a pick of three. Treasures turn up in the room on a schedule, and every beaten Elite drops one; either way it waits as a small golden chest (a pod, in the new world) the jelly touches to open the same pick of Treasures. In the new world a scheduled one comes inside a Blight.
_Avoid_: Gift, golden gift, lost things, item, chest (the chest is just how a Treasure looks before it's picked)

**Blight**:
What the corruption has grown over a scheduled Treasure in the new world: a stump, a toadstool, a salt crystal or a shell. Four hits break it, however hard each is; its bugs come out and the Treasure stays. It waits until it is broken, and no other comes while it stands. Players read "corrupted stump" (or its land's own), never "Blight".

**Rarity**:
How special a Treasure is: Common, Rare, Epic or Legendary. Legendary Treasures change a rule of the game and are always one of a kind. Three of the same rarity on one Spin upgrades one of them a rarity, except three Epic level-up cards and Legendary Treasures, which stay as they are.

**Treasure level**:
How far a Treasure has grown. Taking it again raises its level, up to its top one (at most 5); one with a single level is never offered twice.
_Avoid_: Duplicates, copies of a Treasure

**Boss reward**:
What beating a Boss gives: one Legendary pick of three from the Legendary Treasures, the evolutions included, then an Attack upgrade.

**Evolution**:
A Legendary Treasure that changes what the jelly is (Cinder Jelly, Moon Jelly, Lion's Mane…): a trick, a cost, and a piece drawn on the jelly. A run can hold several, and their costs add up; picking one plays the metamorphosis.

**Enemy**:
Anything hostile that fights the jelly: a Bug, an Elite or the Boss. Player text says "enemies" only where an effect hits all three; where it leaves some out it says "bugs" and "Not Elites or the Boss".
_Avoid_: Mob, monster

**Bug**:
An ordinary fighter (roach, ant, mosquito, lanternfly, fly, spider, millipede, ladybug, dragonfly, mantis, worm, wasp, stag beetle; in act 4 the firefly, monarch butterfly and cicada; a wasp nest is one too, one that never moves), as opposed to an Elite or the Boss.
_Avoid_: Mob, critter

**Boss**:
The one big enemy that ends each act, arriving when the countdown runs out (the Vacuum, the Clog, the Great White One, the Encore).

**Element**:
The kind of shot a Fire, Lightning, Ice, Poison, Wind or Glitter jelly type fires as its one attack. Not a Treasure any more.

**Jelly type**:
What a run starts as: its base stats and its one attack (bubbles, an Element shot, or tentacle lashes). Normal, Fire, Lightning, Ice, Poison, Wind, Glitter, Summoner, Prism, Plunder or Tentacle (`content/jellies.kdl`). A first-time player has Normal only; each other type unlocks for good by finishing an act or defeating Elites across all runs (`unlock-act=`, `unlock-elites=`).

**Attack upgrade**:
A change to the jelly type's attack, picked 1 of 3 from that type's own pool after each of the first three Bosses (after the Legendary pick). Never in a Treasure chest, and each one of a kind (`content/upgrades.kdl`).

**Type bars**:
The six bars on a jelly type's card on the pick screen: Attack damage, Fire rate, Range, Area, Toughness and Mobility, each worked out from the type's level-1 stats with Normal at the middle of every bar.

**Elite**:
A mini-Boss: a household object that fights back, tougher than a bug and weaker than the Boss. In the new world it is a corrupted animal: you can't swim through it, and touching its body hurts until it is healed.
_Avoid_: Miniboss

### Attacks

**Bleed**:
Health the jelly loses each second for a few seconds after a bite that bleeds (the mosquito's): 1 a second for 2 s. Every bite adds its own Bleed, so they stack.
Bugs can Bleed too: the Tentacle jelly's stings (Stinging Nettle, Venom Sac) add Bleed stacks that each take a share of the sting's damage every second for 3 s.

**Chill**:
What the Ice jelly's shards do to a bug: it moves at 55% speed for 2 s, and a new hit starts the 2 s again. A Chilled bug that dies shatters. Elites and the Boss are Chilled too but slowed only 10%.

**Burn**:
What the Fire jelly type's shots do to a bug: it takes damage a second for 3 s, and a new hit starts the time again. A Burning bug that dies sets bugs within 6 cm Burning. The Burn damage stat (1 is as usual) raises how hard it hurts.

**Frozen**:
A bug held solid for a short time (Permafrost): it can't move or hurt anything. A hit that shatters the ice ends it (Deep Freeze).

**Trapped**:
A bug held still in a bubble (Bubble Trap) for 1.5 s: it can't move until the bubble bursts, or it dies. Elites and the Boss can't be Trapped.

**Stun**:
A bug held still by lightning or a Treasure. On an Elite or Boss it is a mini-stun: 0.1 s, however long the stun, then 0.35 s in which it can't be Stunned again (a Stun that lands meanwhile waits for the end). Elites and the Boss can't be Frozen, Trapped or marked.

**Crit**:
A hit that does 2x damage, rolled with the Crit chance stat (Nail Clipper, Juice Box, Espresso Cup, Pressed Clover...).

**Crit damage**:
What a bonus adds to a Crit's 2x: +50% Crit damage makes it 2.5x, +100% makes it 3x (Laser Pointer). Cards give the bonus only, never the 2x every Crit starts with.

**Mark**:
Sticky Note's status on a bug: a Marked bug takes more damage from everything for a few seconds. Elites and Bosses can't be Marked. Not the same as the Signal.

**Poison**:
The Poison jelly type's status on bugs. Its blob's burst adds a Poison stack to every bug inside: each stack does 20% of Attack damage a second for 5 s, up to 5 stacks, and a new stack starts the time again. A Poisoned bug also deals 20% less damage to the jelly (Elites and the Boss don't). Not the Clog's acid, which stays "acid".

**Gust**:
The Wind jelly type's attack: a fast crescent of wind that goes through bugs, shoves each one back, and hits a bug it slams into furniture a second time. Its upgrades (Gale, Crosswind, Jet Stream…) change how it flies.
_Avoid_: Wind blade

**Signal**:
The Summoner Jelly type's attack: a fast dart of light. The bug it hits is Signalled for 3 s, one bug at a time: little jellies shoot it first and do 25% more damage to it. Elites and the Boss can be Signalled. Not the same as Sticky Note's mark.

**Light Beam**:
The Prism Jelly type's attack: an instant line of light to the nearest bug, up to 10% harder at the end of Range. On a Crit it splits into 2 rays that each hit a bug just behind for 45% of the hit.

**Doubloon**:
The Plunder Jelly type's attack: a fast spinning coin aimed at the nearest bug.

**Wanted**:
A bug the Plunder Jelly marks with a teal compass ring, one at a time. Killing it brings the next Treasure in the room sooner and gives a short burst of Fire rate (Hot Hand). Not the same as Chore List's gold target or Sticky Note's mark.

**Little jelly**:
What Jelly Mould sets down on the floor: it fires your jelly type's attack for a while and ordinary bugs nearer it than you go for it. The Summoner Jelly starts with Jelly Mould, and its Attack upgrades give little jellies Elements (Fire, Ice, Poison) or let you power yourself with them.

**Sun**:
Act 4's daylight, a line that creeps across the living room from the window wall. Standing on its side of the line costs Health every second (the jelly dries out); bugs and Elites aren't hurt.

**Stage door**:
What opens on the media console when act 4's countdown runs out, in place of a Boss arriving. Landing on it takes the run through to the Encore's concert arena.

**Solo**:
A stretch of the Encore's fight, 4 bars long, when one DJ (the silver DJ, the gold DJ, or both in the duet) plays his attack under a spotlight while the lasers rest. He plays it on the floor, out of the booth, and takes half damage until he bows.

**Bow**:
What a DJ does when his Solo ends: 2 bars, or 4 if nothing hit the jelly during it. The Encore is Exposed while he bows. He bows on the floor, then goes home to the booth.

**Exposed**:
The Encore's state while a DJ bows, and in the song's breakdown: the Boss bar turns gold and says so, and hits do regular damage again (ending the solo's half-damage reduction).

**Set**:
One stage of the Encore's fight, set by its Health: Set 1, Set 2 (from 75%), Set 3 (from 50%, after its booth shorts out), then the Last song (from 25%). Each opens on a title card and has its own colours.

**Sound check**:
The start of the Encore's fight, while its force field is up: waves only, and the song muffled until the field shatters.

**Last song**:
The Encore's last stage, from 25% Health: waves two at a time, the crowd clapping along. It opens on the Mashup.

**Mashup**:
The Solo the Last song opens on: both DJs out at once, the silver DJ throwing records from the back of the floor while the gold DJ's flame lanes fire on the beats between. No record lands in the flames' reach, so a lane that just fired is always open to step into.

**Ticket stub**:
A keepsake on the Trophies' Ticket stubs page, one per jelly type: the day, fight time and Depth of that type's fastest win over the Encore. A win that got through every Solo without a hit makes it a **Gold Stub**, for good.

**Showstopper**:
A Solo the jelly gets through without a hit: the crowd cheers, the spotlight swings onto the jelly, and the bow is the long one.

**Easy mode**:
A choice in Settings for a whole run: the jelly deals double damage and takes half, and earns half the Pearls. An Easy run's score is never posted.

**The Deep End**:
A jelly type's chosen hardness, open once that type has won the whole game: Pressures you switch on before a run. Off by default, never in Easy mode or a First run.
_Avoid_: Pact, Heat

**Pressure**:
One run modifier in the Deep End (Hard Backs, Sore Spots, Brush-Off…), with one to three ranks; each rank adds to the run's Depth.
_Avoid_: Condition, Modifier

**Depth**:
How hard a run's Pressures make it, their ranks added up. Each Depth adds 5% to the run's score and Pearls, all the way to the deepest Depth. Depth 0 is the whole game.
_Avoid_: Heat

**Trident**:
Bronze, Silver or Gold, earned for a jelly type by a full win at Depth 6, 12 or 18. It only shows how deep you have won with that type.

**Warning**:
What shows where an Elite's or the Boss's attack will land before it does: a shape on the floor, with the space it will fill above it, both filling up to the moment of the hit.
_Avoid_: Telegraph

**Blast**:
An attack that hits everything inside a sphere centred where it goes off: half a sphere when it lands on a surface, a whole one in mid-air. A low enough one can be jumped over.
_Avoid_: AoE

**Shot**:
Something an Elite or the Boss fires that hits when it touches the jelly, aimed at where the jelly is, in the air or on the ground.
_Avoid_: Projectile

### Growing

**Polyp, Ephyra, Medusa**:
The jelly's growth stages, one per act; growing from one to the next is its metamorphosis.
