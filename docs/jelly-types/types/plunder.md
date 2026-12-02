# Plunder Jelly

A greedy, fragile high-roller. It starts lean, hunts Wanted bugs to pull the next Treasure closer, rigs its Treasure picks (Re-spin, Gamble, Trade, Pair Up) and scales its Doubloons off its hoard.
Glitter owns free Luck; Plunder has none and gets its Treasures through actions instead.

## Base stats (differences from Normal)

Attack damage 5 · Fire rate 1.45/s · Health 18 · Move speed 102% · Luck 0 · +4% Attack damage per Treasure found

## Attack: the Doubloon

`attack="plunder"`, `hit=1` (`ELEMENT_BASE.plunder` in `src/words.js`, flown by `Bubbles.blow` in `src/bubbles.js`): a fast spinning coin aimed at the nearest bug, a plain projectile.
Pierce (Bobby Pin) carries it through more bugs; little jellies (Jelly Mould) fire it too, with none of your Treasures.

## Base kit

- `per "bubble-damage" 4 of="chests" percent=#true`: +4% Attack damage per Treasure found this run (`Run.chestsOpened`, the Store Coupon's extra picks too).
- `wanted every=15 pull=4 rate=25 time=4`: every 15 s, if no bug is Wanted, an ordinary bug gets a teal compass ring. Killing it brings the next scheduled room Treasure 4 s sooner and gives +25% Fire rate for 4 s (Hot Hand). Separate from Chore List's `bounty` (gold target), Sticky Note's Mark and the Summoner's Signal.
- `treasure-respin 1`: every Treasure pick (not the Boss's Legendary pick) has 1 Re-spin: new Treasures, the Spin again.
- `spin-option "gamble" takes=2 speed=8`: a Gamble button: 1 in 2 to take 2 of the offered Treasures, else none and +8% Move speed for the act. It is a chance of yours (`chance.js`), so it never costs Health and Lucky Cat raises it to 3 in 4 (Lucky Cat is offered from the start, since Gamble makes the run `chancy`).

## Damage budget (spec-core.md: 9 to 12 a second on one bug at level 1)

- Hits: 5 x 1 x 1.45/s = 7.25, under the budget on purpose: it pays for Re-spin, Gamble, Wanted and the hoard scaling.
- Hot Hand (+25% Fire rate): 9.1/s.
- 6 Treasures found (+24%): 9.0/s; 10 found (+40%): 10.2/s, 12.7/s with Hot Hand.
- The one knob is `hit=`; the hoard knob is the `per` 4.

## Treasure economy (`src/run.js`)

- `dealTreasures` deals a Treasure pick, again on each Re-spin with `treasure-respin`'s Luck added per Re-spin used; `treasureActions` builds the pick's buttons (`ui.choose` actions).
- Pair Up (`spin-match 2`): any rarity twice on a Treasure Spin (the highest, below Legendary) upgrades 1 of them a rarity (`threeOfAKindTreasures` in `src/stats.js`).
- Trade (`spin-option "trade"`): skips the offer and levels up `count` random owned Treasures that can take another level or copy, levelled ones first, never a Legendary. Disabled with none.
- Gamble won: take `takes` of the cards, one pick at a time; `takes` as many as offered takes them all at once. Lost: `speed`% Move speed and `damage`% Attack damage for the act (`Run.actBonus`, kept on a reload, gone next act).
- `chest-rarity-mult`: a rarity's weight in `rollChest` and in the Spin's Luck panel (`tierOdds` `rarityMult`).
- `stack-cap`: plain stackable Treasures (no levels, stack= above 1, not Legendary) stack that high (`Run.stackCap`).
- `on-stack`: each copy stacked onto one you have raises a stat for the run (`Run.gain`, into `Run.grown`).
- `on-treasure` and `on-treasure-stats`: when you touch a Treasure in the room (`Run.treasureOpened`), not on a Store Coupon pick or a Re-spin.
- `treasure-save`: once per act, after Snooze and Immortal Jelly, a killing hit gives up 1 random non-Legendary Treasure and holds you at half Health. With only Legendaries, no save.
- `per of="epic-treasures"` / `"legendary-treasures"`: copies owned of that rarity; Legendary counts evolutions too (`Run.ownedOf`).

## Unlock

Defeat 15 Elites across all runs.

## Looks

- `adorn="corsair"`: three teal coins in gold rims and a small gold compass star circling over the bell (`make_corsair`, `src/adornments.js`).
- `aura="plunder"`: the pick card's shallow-sea water, a turning compass rose and drifting coin glints (`src/pick-auras/plunder.js`).

## Attack upgrades (pool of 12, `content/upgrades.kdl`)

| Upgrade | What it does | Words |
|---|---|---|
| Loaded Dice | +1 Re-spin, each Re-spin +15 Luck for that Spin | `treasure-respin 1 luck=15` |
| Pair Up | 2 of a rarity on a Treasure Spin upgrades 1 | `spin-match 2` |
| Pawn Shop | Trade button: skip, level up 2 owned Treasures | `spin-option "trade" count=2` |
| Double Down | Gamble wins all 3; a loss also +15% Attack damage for the act | `spin-option "gamble" takes=3 damage=15` |
| All In | +12% Attack damage per Legendary, +6% Fire rate per Epic; Commons 50% less often | `per … of="legendary-treasures"`, `per … of="epic-treasures"`, `chest-rarity-mult "common" 0.5` |
| Cursed Doubloon | 7 in 10 Doubloons do 1.35x, the rest 0.5x | `roll-damage chance=0.7 high=1.35 low=0.5` |
| Broadside | Every 6th shot: 1 more Doubloon per Epic or Legendary owned, up to 6 | `broadside every=6 most=6 spread=28` |
| Overclocked Hoard | On a Wanted kill: timed Treasure cooldowns -3 s | `wanted-up cooldown=3` |
| Smuggler's Cut | Stack to 8; each stack +8% Attack damage for the run | `stack-cap 8`, `on-stack "bubble-damage" 8 percent=#true` |
| Treasure Map | 35% more Treasures; opening one Blasts bugs within 20 cm for 4x and Stuns 1 s | `more-treasures 35`, `on-treasure { ring 0.2 dmg=2.2 stun=1 }` (ring dmg is x power, 1.8 Attack damage) |
| Black Spot | Wanted every 7.5 s, 40% more damage, Elites too; a Wanted Elite kill 1 in 2 for an extra Treasure | `wanted-up every=0.5 vuln=0.4 elites=#true elite-drop=0.5` |
| Dead Man's Hoard | Opening a Treasure: +3 Health and +3 Shield for the act (Shield up to +12); once per act a fatal hit gives up a Treasure to hold at 50% | `on-treasure-stats …`, `treasure-save health=0.5` |

Stories: `treasures/<word>` for each word, `types/plunder-*` (`src/stories/plunder.js`).
