# The Deep End: chosen hardness for a jelly type that has won

Design note (Phase 0), checked against main at v896. Nothing here is built yet.
The owner's brief calls this "Heat and Pact"; this note recommends Jelly Run names (section 1) and uses them from there on.
The owner confirmed the names on Dec 9: **Depth** is Heat, a **Pressure** is a Pact condition, **the Deep End** is the Pact, and a **Trident** is a medal.

## Fixed by the owner (not re-decided here)

- Depth pays more score and more Pearls, and nothing else: no unlocks, no permanent upgrades.
- Medals are bronze, silver and gold, per jelly type, cosmetic only.
- A jelly type has no Deep End until that type has won the whole game (all four Bosses).
- Easy mode cannot be used for any Depth run (owner, Dec 9).
- No Pressure adds more bugs (owner, Dec 9: Full House was removed).
- Depth 0 is the complete game. A new player never meets the system, and a player who has it can ignore it forever.

## What the brief says that is no longer true (v386 to v896)

| The brief | Main today | What it changes |
|---|---|---|
| Eight jelly types behind `TYPE_SWITCH` | Eleven types, live for every returning player (`content/jellies.kdl`: Normal, Fire, Lightning, Ice, Poison, Wind, Glitter, Summoner, Prism, Plunder, Tentacle). No switch: `TYPE_PICK` only holds the pick. Locked types show as "?" cards. | No sequencing against a types release. Per-type tracking can ship now. |
| Score is kills, Levels, Treasures… in `run.js` | Score is deeds per act in `src/score.js` (`actParts`, max 62,000 a run). The Worker recomputes it from the run log (`checkRun`, `runFacts`). | Depth scaling is one shared function in `src/score.js`, used by game and Worker. |
| One leaderboard, top 10 | A board row per player per jelly type per Season (`board` table, tabs Champions / All / each type). | See section 5: Deep runs get their own board. |
| Progress is device-only | Cloud save (`src/cloud-save.js`) and Move progress carry every `jellyrun.*` key and merge objects (numbers keep the higher). | Depth progress travels for free. The UI needs no "this device only" warning. |
| No difficulty modifier exists | Easy mode (`src/easy.js`): a whole-run modifier, carried across acts in `carry.easy`, that scales damage and Pearls and blocks posting. | The Deep End follows the same shape: read at run start, fixed for the run, carried with it. |
| Level-ups, Treasures | Also Attack upgrades, Focus, Luck Treasures, Re-spin/Gamble/Trade, one reroll an act. | More honest knobs for Pressures (rerolls, card choices, Luck). |
| A jelly type's wins are known | They are not. `jellyrun.feats` counts `wins` and `won_<look species>`, never the jelly type. `jellyrun.best` holds one run. | The unlock needs a new record; see section 6 for older wins. |

Two more facts that shape the design:

- A jelly type's block in `jellies.kdl` already holds effect words that apply for the whole run (`compileMods` runs the type's `effects` first). A Pressure is the same thing: a named block of effect words that the run always has.
- `newMods()` already has `damageTaken`, `bugSpeed`, `moreBugs`, `xpMult`, `cardChoices`, `cardRarity` and stat changes, with words that set them. Half the launch set needs no new word.

## 1. Naming (confirmed by the owner, Dec 9)

"Heat" should not be the player's word. The game already has a Fire Jelly, Burn, Hot Hand, act 4's Sun that dries the jelly out, and vents with a heat shimmer, so "Heat 8" on a Fire Jelly card reads as a fire stat. (The `heat` variables in the fire trail shader and the music code are not player text and would not have blocked it on their own.) "Pact" has no meaning in a flat at night.

| Thing | Recommended | Why | Others considered |
|---|---|---|---|
| The system and its screen | **The Deep End** | A jellyfish choosing deeper water; "going off the deep end" is the right tone for a toy you opt into. | House Rules (apartment, but "rule" already means what Legendary Treasures change); After Hours |
| The number | **Depth** | Reads as "how far down", not as a stat. "Depth 8" is short enough for a board row. | Heat (see above); Spice (kitchen, but hot again); Pressure |
| One modifier | **Pressure** | Deeper water, more pressure. "3 Pressures on, Depth 5." | Rule; Current; Dare |
| The medal | **Trident** (Bronze, Silver, Gold) 🔱 | A sea prize that is not already a thing in the game. | Medal (the Epic Treasure "Gold Medal" and the 🏅 Achievements icon make "a gold medal on Fire" ambiguous); Anchor (a Tentacle Attack upgrade); Shell (Snail Shell, Glacier Shell, a shop look); Star (the Favorite star); Ribbon (Ribbon Beam) |

None of Deep End, Depth, Pressure or Trident appears in `GLOSSARY.md` or in any Treasure, Attack upgrade, evolution, jelly or look name (checked by search). Each gets a glossary entry in the first pull request that shows it to a player. 🔱 is older than Emoji 12, so it draws on Windows 10.

## 2. Progressive disclosure

**What per-type unlock changes.** In Hades the Pact arrives once, as a place. Here it arrives up to eleven times, so it cannot be a place on the main menu: a menu entry would either be there before most types can use it, or need a locked state, and the owner's rule is that a type with no clear shows nothing. So the Deep End belongs to the jelly type's card on the pick screen (section 7). A type that has not won shows exactly today's card.

**The first meeting.** On the win screen of a type's first full win, one row: "The Deep End is open for Fire Jelly." No popup, no arrow, no badge on the menu. The next time that type is in the Spotlight, a "Depth 0" chip sits under Play. That is the whole introduction. Leaving it at 0 forever costs nothing.

**Which Pressures show: all of them, at once (the owner's call, Dec 9).** This note first proposed Hades' shape, Pressures appearing as best Depth rises; the owner chose to show every Pressure from the moment a type's Deep End opens. With ten rows the sheet is short enough to read in one go, and there is no reveal state to store, explain or carry across jelly types. A Pressure added in a later phase simply appears in the list. Everything about the Deep End is therefore per jelly type: whether it is open, the chosen Pressures, best Depth and Tridents (a story proves none of these leak, section 8).

**The cap.** Depth has no separate cap: the most you can set is every Pressure at its top rank (36 after the Dec 11 retune; 28 before it, about 34 after Phase 4, about 44 with the Boss ranks). The payout grows with every Depth up to that top (Chan, Dec 24: stopping at Depth 20 was not intended), so the Worker's highest believable score is MAX_SCORE times the bonus at the deepest Depth, and a new Pressure rank raises it (a test keeps `DEPTH_PAID_TO` equal to the sum of every rank). Past Gold there is nothing new to earn except the Depth number on the Deep board.

## 3. Pressures (the launch set)

All Pressures live in a new `content/pressures.kdl`, in the Treasure `level` shape, each rank a whole word list:

```
pressure "hardBacks" name="Hard Backs" icon="🐞" text="Bugs have more Health." {
    rank depth=1 text="Bugs have 20% more Health."  { bug-health 1.2 }
    rank depth=1 text="Bugs have 40% more Health."  { bug-health 1.4 }
    rank depth=1 text="Bugs have 60% more Health."  { bug-health 1.6 }
}
```

`compilePressures` (in `src/content.js`) accepts only words on an allow-list, so a Pressure cannot reach a windup, a Warning, a lock time, the attack gap or the notice time even by mistake. `compileMods` takes the run's chosen ranks as a fifth source, applied after the jelly type's own words. With nothing chosen it runs no extra code.

**Never touched by any Pressure:** `windup`, `lock`, Warning shapes and fill, `attack-gap`, `notice`, i-frames (0.4 s), Dodge cap, accessibility settings, anything in a First run (a new player has no pick screen, so no way to set one).

| Family | Pressure | Ranks (Depth each) | What the player reads | The knob | Word |
|---|---|---|---|---|---|
| Enemy | Hard Backs | 4 (1, 1, 1, 1) | Bugs have 25 / 50 / 75 / 100% more Health. | the `hpScale` passed to `enemies.spawn` beside `stage.toughness` | new `bug-health times` |
| Enemy | Sore Spots | 4 (1, 1, 1, 1) | Hits take 25 / 50 / 75 / 100% more Health. | `mods.damageTaken` | existing `damage-taken` |
| Enemy | Brush-Off | 2 (2, 2) | Every bug shrugs off the first 1 / 2 hits. Not Elites or the Boss. | a count of blocked hits on each bug as it comes out (`enemies.spawn`) | new `bug-guard count` |
| Enemy | Quick Legs | 2 (2, 2) | Bugs move 15 / 30% faster. Not Elites or the Boss. | `mods.bugSpeed` | existing `bug-speed` |
| Economy | Lean Pickings | 2 (2, 2) | Bugs drop 15 / 30% less XP. | `mods.xpMult` | existing `xp-mult` |
| Player | Thin Skin | 3 (1, 1, 1) | 20 / 30 / 40% less max Health. | `mods.stats.pct.health` | existing `stat health -15 percent=#true` |
| Player | No Take-Backs | 1 (1) | No level-up rerolls. | the act's `rerolls` | new `fewer-rerolls count` (`extra-rerolls` refuses a negative) |
| Structure | Short Hand | 1 (2) | Level-ups offer 1 fewer card. | `mods.cardChoices` (never under 2) | existing `card-choices -1` |
| Structure | Tough Furniture | 2 (1, 1) | Elites have 25 / 50% more Health. | `elites.hpScale` beside `stage.eliteHp` | new `elite-health times` |
| Boss (numbers only) | Big Finish | 2 (1, 1) | Bosses have 25 / 50% more Health. | the Boss's Health beside `stage.bossHp` | new `boss-health times` |

Launch total: 10 Pressures (Big Ones removed Dec 11), 22 ranks of the plain ones, Depth 36 with every rank (Bad Night 1, 1, 1, 1). Retuned Dec 11 on the owner's list; the Pressure cost-and-number table below is the current one. Four new words with a `words/` story each: three single multipliers, and `bug-guard`.

**Brush-Off (added by the owner, Dec 9; Hades' Damage Control).** Each bug comes out with 1 or 2 guards. A direct hit on a guarded bug does no damage and removes one guard; the hit still counts as a hit for everything else (a Burn, Chill, Poison stack or Signal it carries is applied, a pierce goes on). Damage over time neither removes a guard nor is blocked by one, so Fire and Poison are not locked out. What it must have before it ships:

- **A tell.** A guarded bug shows it (a thin pale shell, one ring per guard), and a blocked hit reads as blocked: the shell cracks off with its own small sound and a "Blocked" in place of a damage number. A hit that seems to do nothing with no tell would break the readability rule, so this Pressure is feedback work as well as a number and takes the nine-question audit in `docs/agents/attack-feel.md`.
- **Phones.** The shell is instanced through `src/batch.js` with the bug, never a mesh or a light per bug.
- **Who it skews against.** Slow, heavy hitters pay most (Prism 0.75 attacks a second, Ice 1.2), fast or multi-hit types least (Lightning's arcs, Tentacle's three lashes, Glitter's splash each remove a guard). That is the same skew Hades accepts, and why each rank costs 2 (the owner's price, Dec 9).
- **Never:** Elites, Bosses, a boss fight's summons counted as bugs is fine, a Nest is not guarded (it never moves and is already a tank).
- Stories: `words/bug-guard` (a guarded roach takes no damage from the first hit and full damage from the next; a Burn tick neither removes the guard nor is blocked), and it joins `depth/each-pressure-moves-only-its-knob`.

**Costs follow Hades' pricing (revised Dec 9 after the owner asked for a comparison).** Hades prices by how much a condition changes play, not by its size: plain number buffs are 1 Heat a rank (Hard Labor, +20% enemy damage, 5 ranks; Calisthenics Program, +15% enemy Health, 2 ranks; Jury Summons, +20% more enemies, 3 ranks), speed is its dearest number (Forced Overtime, +20% move and attack speed, 3 a rank), fewer choices costs 2 then 3 (Approval Process), and a condition whose ranks compound climbs (Extreme Measures 1, 2, 3, 4). So here: Health, damage and XP stay 1 a rank; Quick Legs is 2 a rank (half of Forced Overtime's speed, movement only, never attack timing); Short Hand is 2; Thin Skin and Bad Night are now 1 a rank (owner, Dec 11); Lean Pickings is 2 a rank; No Take-Backs is 1. Hades' last statue (32) is half its 64; the owner set Gold higher here, at 18 of the launch 28. The owner set Brush-Off at 2 a rank (and, Dec 11, No Take-Backs at 1). Jury Summons (more enemies) has no Pressure here: the owner removed Full House, and `more-bugs` would also have raised the most bugs alive at once past 20, which phones pay for.

**How each Hades family maps, and where it does not:**

- **Enemy buffs** map to Health, damage, speed and blocked hits (four Pressures); more bugs is left out on the owner's word. A side effect to accept and say: Sore Spots lowers Clean play, which the Depth bonus more than pays back.
- **Player nerfs** map to max Health and rerolls. Healing is left alone at launch: a "less healing" Pressure would need every heal source (regen, heal-on-kill, land-heal, crumbs, Shield refill) to pass one gate, and they do not today.
- **Economic.** Pearls are the only currency, and the owner's rule is that Depth pays more of them, so a Pressure that cuts Pearls or raises look prices would fight the reward. There is no honest Pearl mapping. The in-run economy is XP, so Lean Pickings is the economic Pressure.
- **Run structure** maps to card choices and Elite Health. Not at launch: fewer scheduled Treasures (it would make the "Everything Must Go" Achievement impossible) and Elite frequency (Elites are three fixed household objects an act, not a rate).
- **Boss changes** (Hades' Extreme Measures) are Phase 5, last, one Boss at a time (section 8). Big Finish is only a Health number and is safe at launch.
- **Time pressure has no honest mapping today.** The run's clock is a countdown *to* the Boss; surviving it is the goal, so there is nothing to race. Shortening the night would be the nearest thing (less time to level), but act lengths are wired into the Worker's checks (`MIN_ACT_TIME`, `nightShare`), the Treasure schedule, the "Early Retirement" Achievement, act 4's Sun and the beat-locked songs. It is left out, and listed as an open decision rather than invented.

**Phase 3 (built Dec 9, PR #805):** the Worker trusts a run's Depth and Pressures as the client reports them, like the rest of the run log; `checkRun` only checks they agree across acts, cost what they say, and that the score is base × bonus. A later gate could refuse Depth above 0 unless the board already holds a won act-4 run for that jelly type. **Phase 4 (built Dec 9):** Big Ones (`tough-bugs`, since removed on Dec 11 with its word) and Rotten Luck (`stat luck -20 / -40` after the Dec 11 retune, 1 Depth a rank). With twelve Pressures a phone's two columns hold six rows: the rows scroll under the fixed header and footer. **Phase 4 candidates as first written:** Rotten Luck (`stat luck -15 / -30`; `luckWeights` already floors at zero), Big Ones (a share of bugs come out as the tough variant `enemies.spawn(…, elite)` already builds, which nothing in the waves rolls today: a new `tough-bugs chance` word).

**Easy mode and dev runs.** Easy mode cannot be used for any Depth run (the owner's rule). While Easy mode is on, the chip and the sheet are hidden and the run starts at Depth 0 whatever that type's saved Pressures are; the saved choice is kept for when Easy is turned off. The run also checks it as it starts: a run never has both `easy` and Pressures, so no route (a resumed run, an edited save, the death screen's Easy offer) can combine them. An Easy win does not open the Deep End: the reward is score, and an Easy score is never posted. A dev run can set Pressures from the dev panel for testing and records nothing.

## 4. Tridents: thresholds and display

| Trident | Earned by a full win, with that jelly type, at |
|---|---|
| Bronze | Depth 6 or more |
| Silver | Depth 12 or more |
| Gold | Depth 18 or more |

- Per jelly type only, not per Boss. Eleven types times three is already 33 things to earn; per Boss would be 132, and the bar (like Achievements) is the whole game, not one fight.
- Awarded next to `awardAchievements` on the same gate: a full win from act 1, all four Bosses, not a dev run, and not Easy. A win at Depth 17 earns Bronze and Silver together.
- The thresholds are the owner's (Dec 9) and live in content (`tridents bronze=8 silver=16 gold=24` in `pressures.kdl`). Gold needs 24 of the list's 36 (owner, Dec 11: 8 / 16 / 24, up from 6 / 12 / 18). Every Pressure is available from the start, so any mix that adds up to the threshold earns it. Earned Tridents are never taken back if thresholds move.

**Where they show, so Gold on Fire reads as mastery of the Fire Jelly:**

- On that type's roster tile on the pick screen: a small 🔱 pip in bronze, silver or gold. Nothing on a tile without one.
- In that type's Spotlight, beside its name, with "Best: Depth 13".
- On Deep board rows (section 5), beside the jelly type.
- In Trophies: a "Tridents" button beside Achievements, only once any type's Deep End is open. A grid of the jelly types (locked ones still "?"), each with its best Trident and best Depth.
- Not on the Achievement board. That board ranks a count of Achievements; mixing a second kind of award into it would turn Tridents into progress on something else.

They use a parallel store, not `jellyrun.achievements`: that object is `{ id: date }` posted whole to the Worker, which rejects ids it does not know.

## 5. Score and Pearls

**One number to learn:** each Depth adds 5%, all the way to the deepest Depth (36).

```
bonus(depth) = 1 + 0.05 × min(depth, 36)        Depth 6: ×1.3   Depth 12: ×1.6   Depth 20: ×2   Depth 36: ×2.8
```

- **Score.** The act scores exactly as today (`actParts`); the run's total is multiplied once at the end. `depthBonus` lives in `src/score.js` so the game and the Worker share it. The most a Deep run can score is 124,000.
- **Pearls.** Pearls from bugs, Elites and Bosses and the win are multiplied by the same bonus, through the fraction-carrying path Easy mode already uses in `run.earn`. The 5 Pearls for a run ending are not multiplied, so dying at once on a deep setting is not a way to farm.
- **First-clear bonus (the bounty).** The first time a jelly type wins at a new best Depth, it pays 10 Pearls for each Depth level newly cleared, up to Depth 20 (best 3, then a win at 6, pays 30). This is the Hades bounty with its payout swapped for Pearls: it rewards climbing a step at a time, per type, and is the same idea as today's first-Boss Pearls. At most 200 a type.
- **Why these carry the motivation without progression:** the Trident is the long goal per type (three steps), the first-clear Pearls pay each step between, and the Deep board is where a number can be shown off.

**On the end-of-run summary** (only when Depth is above 0):

```
Score                         81,600
  Earlier acts                38,200
  The Encore beaten            5,000
  …
  Depth 12                     ×1.6
🔱 Silver Trident · Fire Jelly          (when newly earned)
Pearls   +118 · 30 for first clear of Depth 10 to 12
```

**On the board: Deep runs never sit beside Depth 0 runs.** The board today is untouched and takes only Depth 0 runs. Deep runs post to a second board of the same shape (Champions / All / each type) with a Depth column, opened by a "Deep End" switch on the board screen that only shows on a save with a Deep End open. A new player sees one board with no switch.

- Why not one mixed board with a chip: with a multiplier, every top row would be a Deep run, and the Depth 0 game would stop having a board of its own. That is the system thrusting itself on players.
- The personal best (`jellyrun.best`, which golden awards like "a best of 10,000" read) keeps the score *before* the bonus, so Depth makes no award easier.

**The Worker (`worker/index.js`).** The run log's `details` gain `depth` and `pressures` (`{ id: rank }`), only when Depth is above 0, so a Depth 0 upload is the same bytes as today. `checkRun` gains: the same Pressures in every act of the run (as it checks one jelly type); Depth equals the ranks' costs from a small table the Worker holds (tested against `pressures.kdl`, like its `WAVES` copy); the posted score equals `round(base × depthBonus(depth))`; score ceilings use `MAX_SCORE × 2`. A new `deep_board` table leaves `board` and its queries alone. As with everything else, the Worker cannot see whether the client really applied the Pressures.

## 6. Persistence

Two keys, both `jellyrun.*`, so Move progress and cloud save already carry them:

```
jellyrun.depth      { "v": 1, "types": { "fire": { "open": "2026-12-10T…", "best": 8, "paid": 8,
                                                    "tridents": { "bronze": "2026-…", "silver": "2026-…" } } } }
jellyrun.depthSet   { "fire": { "hardBacks": 2, "fullHouse": 1 } }
```

- `open`: when this type first won the game. No entry means no Deep End, nothing drawn.
- `best`: the highest Depth won. `paid`: the highest Depth whose first-clear Pearls were paid.
- `jellyrun.depthSet` is each type's current choice. It is a plain choice, so it joins `WHOLE` in `cloud-save.js` (one side whole, never mixed); `jellyrun.depth` merges like the Treasure book (numbers keep the higher, either side's Tridents are kept).
- Reading follows `earnedAchievements`: a missing, broken or wrong-shaped value reads as `{}`. Unknown Pressure ids and ranks above a Pressure's top are dropped on read. An old save therefore plays at Depth 0 and never errors.
- A run reads its Pressures once as it starts and carries them (`carry`, and the saved run for a reload), as `easy` is carried. Changing the sheet mid-run changes the next run.
- jellyrun.org and workers.dev keep separate storage, as for everything else; the restore code is the bridge. No new text is needed.

**Wins from before this ships.** No record says which jelly type won, except `jellyrun.best` (one run, with `jelly` and `won`). Default: on first read, if `best` is a win, open that type's Deep End; every other type opens on its next win. Open decision 3 offers asking the board for this Season's won rows instead.

## 7. Screens (sketches; phone 844 × 390 first)

**Pick screen, a type that has won** (the Spotlight's bottom; everything else as today):

```
  Fire Jelly 🔥  🔱(silver)                    Best: Depth 13
  [ six type bars … ]
  Fire shots Burn bugs…
  ┌────────────────────────┐  ┌──────────────┐
  │         Play           │  │ 🌊 Depth 5 ▸ │      ← chip: only when this type's Deep End is open
  └────────────────────────┘  └──────────────┘
```

At Depth 0 the chip reads "Depth 0" in the dim ink and Play is unchanged. Above 0, Play reads "Play · Depth 5". A type that has not won, and every locked "?" type, has no chip, no pip and no extra space.

**The Deep End sheet** (a `ui-sheet`, as Settings; the list scrolls inside it):

```
  The Deep End · Fire Jelly                                  ✕
  Depth 5      Score and Pearls ×1.25      🔱 6   🔱 12   🔱 18
  ───────────────────────────────────────────────────────────
  🐞 Hard Backs       Bugs have 40% more Health.      −  ●●○  +     2
  💢 Sore Spots       Hits take 20% more Health.      −  ●○○  +     1
  📉 Lean Pickings    Bugs drop 30% less XP.          −  ●●   +     2
  [ Clear all ]                                         [ Done ]
```

- Each row shows the text of its current rank and what the next step would cost. The three Trident marks fill as the total passes them; the earned ones are solid.
- 44 px touch targets for − and +. On a phone the row wraps name over text.
- Reduce effects (`body.calm`, OS reduced motion): no motion at all; ranks and totals change at once. Otherwise only the total ticks, with the `--ui-fast` token on `transform` and `opacity`.
- Nothing here starts a run. Done returns to the pick screen.

**In a run.** No HUD element, no toast, no popup. The pause screen lists "Depth 5" and the Pressures on one line, so a player can check what they chose.

**Never shown:** in a First run (no pick screen exists), on the main menu, on a type that has not won, while Easy mode is on, or as a hint on any death screen.

## 7b. Look and feel (the owner's bar, Dec 9: on theme, beautiful, immersive)

The Deep End is the one place in the menus where the jelly leaves the flat's shallow water. Every visual choice says one thing: **you are sinking, by your own choice, and it is quiet and lovely down here.** It must look like it belongs to the pick screen it opens from (the same sea-glass cards, the same `--ui-*` tokens and type), only deeper. Nothing in it is red, hot or alarming: hot colours belong to hostile attacks (rule 3), and this is the player's own toy.

**The water gets deeper as Depth rises.** The sheet's backdrop is the pick screen's own water gradient (`--menu-water-shallow` to `--menu-water-deep` to `--ui-deep`), driven by one CSS variable from 0 (Depth 0) to 1 (the deepest Depth):

- At Depth 0 it is the pick screen's teal, with the soft caustic light (`--ui-glass-caustic`) across the top.
- As Depth rises the teal drains toward indigo and near-black, the caustics fade out, and by Silver a few slow motes of marine snow drift down. Past Gold the only light is the rows' own glow.
- It is a gradient and two fading layers, set when a rank changes, never animated per frame. New colours go in `content/look.css` (`--depth-shallow`, `--depth-mid`, `--depth-abyss`), not in code.

**The sounding line.** Down the sheet's left edge runs a thin depth gauge: tick marks, the three Tridents hung on it at 6, 12 and 18, and a tiny silhouette of *your* jelly (the cached portrait the board already draws) that sinks to the current Depth. This replaces the plain "🔱 6 🔱 12 🔱 18" row in the section 7 sketch. It is the screen's one piece of motion: the jelly eases down or up with `--ui-mid` and `--ui-ease-float` when the total changes, and a Trident it passes lights softly. On a phone the line lies along the top edge instead, so the list keeps its width.

**Pressure rows** are the same sea-glass cards as the roster tiles (`--ui-glass`, `--ui-glass-rim`). Ranks are bubbles, not dots: an empty ring is a rank not taken, a filled, lit bubble one that is. Taking a rank presses its bubble in (scale 0.94 to 1, `--ui-fast`, `--ui-ease-arrive`); giving one back lets it float up and fade. A row with any rank on carries a faint inner glow in the depth colour, so the list reads at a glance without reading numbers.

**The Trident is drawn, not an emoji.** 🔱 cannot be tinted, so bronze, silver and gold would look identical. It is one new 24 x 24 entry in `src/icons.js`, in the set's line style, filled with three metals from `look.css` (`--trident-bronze`, `--trident-silver`, `--trident-gold`; gold is `--ui-gold`, the game's existing reward colour). Unearned Tridents on the sounding line are an outline; earned ones are solid with a slow light sweep across the tines when first shown. Everywhere a Trident appears (roster tile pip, Spotlight, Trophies, the Deep board) it is this same drawing at the same metal, so Gold on Fire Jelly looks the same in all four places.

**The chip** beside Play is a small porthole pill: the wave icon, "Depth 5", and a fill that takes the same depth colour as the sheet would at that Depth. At Depth 0 it is the dimmest thing on the card.

**Earning a Trident** is the one moment allowed to be big, because it happens on the win screen the player is already celebrating on: the Trident rises from below the summary through a column of bubbles, settles beside the jelly type's name with the light sweep, and a single low, warm chime plays (a new sound in the golden-award family, per `docs/agents/sound.md`). About 1.2 s, `transform` and `opacity` only, skippable by the same tap that skips the score count-up.

**Sound in the sheet.** Opening it dips the menu bed under a gentle low-pass, as if ducking underwater, and lifts it on close. Each rank taken is a soft bloop that is pitched a little lower the deeper the total. No stingers, no warnings.

**The Deep board** shares the sheet's deepest backdrop, so it is plainly a different place from the Depth 0 board and nobody mistakes one for the other.

**In the run, the flat looks exactly as it always does.** No tint, fog, vignette or HUD mark for Depth: the apartment is the game's look, a new light or pass would cost phones (rule 7), and Depth 0 must be identical. The one thing a Pressure adds to the world is Brush-Off's guard, and it has to look like part of the bug, not UI stuck on it: a thin, pearly hardened shell over the bug's own body (its colour lightened, one glint line per guard, `--guard-shell` in `look.css`), which cracks into a few shards that fall and fade when a hit is blocked. It is neither the friendly cool colour nor a hostile hot one, because it is neither the jelly's nor an attack. Instanced with the bug through `src/batch.js`.

**Names and words** stay in the flat-at-night voice the Treasures use (Hard Backs, Sore Spots, Quick Legs, Lean Pickings, Thin Skin, No Take-Backs, Short Hand, Tough Furniture, Big Finish, Brush-Off), and every text line follows `docs/agents/descriptions.md`.

**Reduce effects and phones.** With `body.calm` or OS reduced motion: no marine snow, no sinking, no sweep, no bubble column; the backdrop still deepens (a colour, not motion), changes are instant, and the Trident fades in. Graphics Low gets the gradient without the caustic and snow layers. All motion follows `.claude/skills/motion-design/SKILL.md`.

**How the build proves it.** Phase 2's pull requests each carry phone (844 x 390) and desktop screenshots of the sheet at Depth 0, 12 and 28, the pick screen with and without a chip, the three Tridents side by side, and the win-screen moment; Phase 1's Brush-Off carries a close-up of a guarded bug and of a block. They go to the owner in the report. A story (`depth/sheet-deepens`) checks the backdrop variable follows the total, and `phone/deep-end-sheet-fits` that nothing scrolls the page.

## 7c. Usability: what shipped games do, and the rules this screen follows

The owner asked (Dec 9) for a UI that is professional and easy to use, backed by research. This section is the screen's contract; where it differs from the sketch in section 7, this wins.

**What the reference screens do**

| Game | The pattern | What we take |
|---|---|---|
| Hades, Pact of Punishment | A list of conditions with rank pips; one Heat gauge at the bottom that also carries a marker for the next reward; add a rank, remove a rank and reset all are equally easy and free. | One total that is always in view, with the next goal marked on it. Removing is as cheap as adding. |
| Hades II, Oath of the Unseen | Two sides: the reward targets (Testaments) on the left, the Vows on the right, a Fear gauge below. A target lights only when the gauge reaches it. | Goals and toggles on one screen, so the player never leaves to find out what they are aiming at. That is the sounding line with its Tridents. |
| Slay the Spire, Ascension | One stepper on the character card, remembered per character. | The entry lives on the jelly type's card and remembers that type's last setting. |
| Risk of Rain 2, Artifacts | A grid of icon toggles whose meaning is in hover text. | The warning: there is no hover on a phone. Every Pressure shows its words, always. |
| Writing on difficulty options (Game Developer) | Say exactly what changes, in numbers; never frame the lower setting as lesser. | Each row states its effect; Depth 0 is drawn as a plain, complete state, not as "off" or "easy". |
| Apple's guidance for games | Touch targets at least 44 x 44 pt, text never under 11 pt, respect safe areas, adapt to aspect ratios, never rely on colour alone. | The numbers below. |

**The rules**

1. **One glance tells you where you stand.** A fixed header holds three things and nothing else: the Depth total, what it pays ("Score and Pearls x1.6"), and the distance to the next Trident in words ("2 more for Silver"). It never scrolls away.
2. **No scrolling on a phone.** Ten Pressures sit in two columns of five rows. At 844 x 390: header 56 px, five rows of 54 px, footer 48 px. Desktop uses the same two columns at a comfortable width (at most 960 px), not a stretched list.
3. **Every row has the same anatomy, in the same order:** icon, name, the effect of the current rank in numbers, rank bubbles with a numeral beside them ("2/3"), then − and +. The + button carries the cost of the next step ("+2"), so the price is read before the tap, never after.
4. **Show the next step before it is taken.** Under the current effect, in the dim ink: "Next: 60%". At the top rank the + is disabled and the line reads "Top rank".
5. **Big targets, forgiving taps.** − and + are 44 x 44 px with 8 px between them. Tapping anywhere else on the row also adds one rank (it never wraps back to zero, so a stray tap cannot wipe a row).
6. **Everything is instant and reversible; nothing asks "are you sure".** A change saves as it is made. "Clear all" acts at once and shows "Cleared. Undo" for a few seconds in place of a confirm box.
7. **No surprises at Play.** Back on the pick screen the chip and the Play button both carry the number ("Play · Depth 12"), and a single line under the chip lists the active Pressures' icons. A player can never start a hard run without having just read that it is one.
8. **Words stay readable at every Depth.** The backdrop darkens (section 7b) but rows keep their own sea-glass fill, so text contrast is the same at Depth 0 and Depth 28: at least 4.5 to 1 for body text. Effect text is never smaller than the UI kit's label size.
9. **Never colour alone.** A rank is a filled bubble and a numeral. A Trident is outline or solid and is named in text where it matters ("Silver Trident"). The depth colour is atmosphere, never the only carrier of a fact.
10. **Works without touch.** Arrow keys move between rows, left and right change the rank, Escape closes; the focused row has a visible ring. The sheet is a dialog to assistive tech, and each row's stepper announces its value as words ("Hard Backs, rank 2 of 3, bugs have 40% more Health").
11. **One line of teaching, once.** The first time any Deep End sheet opens on a save: "Turn on Pressures to make this jelly's runs harder. Deeper runs pay more score and Pearls." It goes when the first rank is taken and never returns. No tutorial, no arrows.
12. **A steady order.** Rows are grouped so the list is learnable: what changes the bugs (Hard Backs, Sore Spots, Quick Legs, Brush-Off, Lean Pickings), then what changes you and the big enemies (Thin Skin, No Take-Backs, Short Hand, Tough Furniture, Big Finish). A Pressure never moves once placed.

**The sheet, redrawn to these rules** (phone, 844 x 390):

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ The Deep End · Fire Jelly     Depth 12   Score and Pearls ×1.6   4 more for Silver  ✕ │
├──┬──────────────────────────────────────┬───────────────────────────────────┤
│ ╿│ 🐞 Hard Backs    40% more bug Health  │ 🫧 Thin Skin     Off              │
│ ╿│    Next: 60%          ●●○ 2/3  − [+1] │    Next: 15% less Health ○○ − [+1]│
│🔱│ 💢 Sore Spots    Hits take 20% more   │ 🎲 No Take-Backs No rerolls       │
│ ◉│ …                                     │ …                                 │
│🔱│                (5 rows)               │             (5 rows)              │
│ ╿│                                       │                                   │
├──┴──────────────────────────────────────┴───────────────────────────────────┤
│ [ Clear all ]                                                      [ Done ] │
└─────────────────────────────────────────────────────────────────────────────┘
   ↑ the sounding line: Tridents at 8, 16, 24 and your jelly (◉) at the current Depth
```

(Icons here are placeholders; the build uses emoji no newer than Emoji 12, as everywhere else.)

**The mockup the owner approved (Dec 9, "go with this for now").** The sheet at Depth 0, 12 and 28, phone and desktop, is in the project files as `deep-end/mockup-*.png`, with its source `deep-end/mockup.html`. The build matches it. Two things it settles: on a phone the effect line is short and shows the next rank after an arrow ("Bug Health +40% → +60%"; desktop writes "· next +60%"), and the jelly marker sits to the right of the sounding line so it never covers a Trident. Its emoji icons and jelly marker are placeholders.

**Stories that hold it to this:** `phone/deep-end-sheet-fits` (no page or list scroll at 844 x 390 and at a Pixel 8's 915 x 412; every − and + at least 44 x 44 px), `depth/sheet-keyboard` (arrows and Escape work, focus is visible), `depth/clear-all-undo`, `depth/play-shows-depth` (the Play label and chip carry the number whenever it is above 0).

Sources: [Oath of the Unseen, Hades Wiki](https://hades.fandom.com/wiki/Oath_of_the_Unseen); [Hades Pact of Punishment guide, RPG Site](https://www.rpgsite.net/feature/10287-hades-pact-of-punishment-heat-modifiers-and-how-to-maximize-your-rewards); [Rebranding difficulty modes, Game Developer](https://www.gamedeveloper.com/design/rebranding-difficulty-modes); [Designing for games, Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/designing-for-games). The Slay the Spire and Risk of Rain 2 rows are from knowledge of those games, not a fetched source.

## 8. Phases

Each phase's stories pass before the next starts. Nothing is player-visible until Phase 2.

| Phase | Pull requests | What | Stories that gate it | Needs the owner? |
|---|---|---|---|---|
| 0 | 1 (docs) | This note | none | no (names confirmed) |
| 1 Spine | 2 | **1a** `content/pressures.kdl`, `compilePressures` and its allow-list, the three new words, `src/depth.js` (store, totals, Tridents), the run carrying its Pressures, a dev panel setter. **1b** opening a type on a full win, Tridents, first-clear Pearls, the bonus on score and Pearls, the summary rows. | `words/bug-health`, `words/bug-guard`, `words/elite-health`, `words/boss-health`, `words/fewer-rerolls`; `depth/each-pressure-moves-only-its-knob` (every Pressure at every rank: the mods differ from the empty mods in that one field); `depth/totals-add-up`; `depth/zero-is-todays-game` (no store, an empty store and a broken store give the same mods, score facts and run log payload as a run built without the feature); `depth/carried-through-acts`; `depth/full-win-only` (no Trident, no opening and no first-clear Pearls on a death, a dev run, an Easy run or a run not begun at act 1); `depth/one-type-never-leaks`; `depth/never-with-easy` (with Easy mode on and Pressures saved, the run starts with no Pressures and Depth 0, and its mods equal a plain Easy run's); `depth/old-save-plays-at-zero`; `content/pressures-allow-list` | no |
| 2 Screens | 2 | **2a** the chip and the Deep End sheet. **2b** Trident pips, Spotlight line, Trophies grid, the win-screen row, glossary entries. Phone and desktop screenshots. | `depth/locked-type-shows-nothing` (an unwon type's pick screen markup equals today's); `depth/invisible-in-first-run`; `depth/hidden-in-easy`; `phone/deep-end-sheet-fits`; `vocabulary/no-retired-words` | no |
| 3 Board | 1 | Worker: `depth` and `pressures` in the run log, `checkRun`, `deep_board`, the board switch. Until it ships, a Deep run's summary says its score is not on the board. | `tests/` Worker tests for `checkRun` (a wrong Depth, changed Pressures between acts, a score that is not base × bonus are all refused; a Depth 0 run checks exactly as today); `board/deep-switch-hidden-without-a-win` | no |
| 4 More Pressures | 1 | Rotten Luck (Big Ones was built, then removed Dec 11), and threshold or cost tunes from real runs. | a `words/` story for each new word; the Phase 1 guards cover the rest | no |
| 5 Bad Night | 4, one a Boss | A Pressure whose four ranks each change one Boss's fight, in act order, through an override block in `bosses.kdl` that may only raise counts and numbers. Each ships with its own story and the nine-question audit in `docs/agents/attack-feel.md`. | `bosses/bad-night-<boss>` each; `bosses/bad-night-keeps-every-warning` (every windup, lock and Warning time equals the plain fight's) | no (owner said yes to the full plan, Dec 9; built last) |

Total: 11 pull requests, all approved (owner, Dec 9: "execute the full plan"). Phase 5 is built last.

**Phase 5a, the Vacuum (built Dec 9):** a `bad-night` block in `content/bosses.kdl` (`flies count=6 max=2`) and a Bad Night Pressure whose rank 1 (1 Depth) is the Vacuum: 6 lanternflies spread evenly round it, each with its tether, and its shield can go up twice. The flies' windup, their landing rings and the dome are the plain fight's. Each later Boss adds the next rank. **Phase 5b, the Clog:** rank 2 (2 Depth) adds `pinball count=4` and `comb waves=4`: a fourth leap and a fourth wave of hair, with every crouch, lock and windup as in the plain fight. Bad Night keys are an allow-list (`NIGHT_KEYS` count, max, waves: how many), after review; `NIGHT_SOONER` (`every`, in whole beats) may come down. **Phase 5c, the Great White One:** rank 3 (3 Depth) adds `dive count=5` and `pools max=8`; its illusion fights with the same numbers. **Phase 5d, the Encore (owner's pick Dec 10, of three):** rank 4 (4 Depth) adds `records every=1 max=16`: a Record every beat of the silver DJ's solo, each with its full 3-beat Warning (the Records pool now holds 16, Warnings 5, so none is thrown without one; the plain fight keeps at most 6 out at once, `records max=6`). Bad Night's ranks total 10 Depth. **Phase 5 sketches (not designed; each is its own small design first).** The Vacuum: 6 flies in place of 4 and two up at once. The Clog: a fourth comb wave and a fourth pinball leap. The Great White One and the Encore are left open until their turn; the Encore's changes must stay on whole beats.

**An attack of its own (owner, Jan 1 2027).** The raised counts were "very, very minuscule" to play, so each of the new world's Bosses also gains one attack it has on no other night: unique to it, memorable and very hard to dodge (still dodgeable at +30% Move speed). It is an `attack "<name>"` line in the Boss's `bad-night` block; the counts stay beside it, every Warning of the plain fight stays as it was, and the apartment's Bosses keep counts only. The Deep End and the changelog stay vague about it: what it is, is for players to find out. Act 1, the Tanglecrown: the Stranglehold (`src/tanglecrown-strangle.js`). Act 2, the Underbell: Taken Back (`src/underbell-back.js`). Act 3, the Stillclaw: Dead Still (`src/stillclaw-stare.js`). Act 4, the Farbell: Two of You (`src/farbell-two.js`).

**Balance.** Depth 0 is unchanged, so nothing is re-balanced. The one useful bot run would be whole nights at Depth 6, 12 and 18 to check the Trident thresholds, once Phase 1 lets the bot set Pressures. It is offered once, here, and not run unless the owner asks.

## Open decisions

Defaults are what gets built unless the owner says otherwise.

1. **The names: decided.** The Deep End, Depth, Pressure, Trident (owner, Dec 9).
2. **An Easy win does not open the Deep End** (default; it follows from the owner's rule that Easy mode and Depth never mix). Achievements do not check Easy today.
3. **Wins from before this ships:** default is the one run in `jellyrun.best`. Alternative: also ask the board for this Season's won rows for the player, once.
4. **Trident thresholds: decided.** 8 / 16 / 24 (owner, Dec 11; was 6 / 12 / 18).
5. **The bonus:** 5% a Depth up to the deepest Depth, and 10 Pearls per newly cleared Depth.
6. **A separate Deep board** (default) rather than one mixed board with a Depth chip on rows.
7. **Reveal steps: decided.** There are none; all Pressures are available right away (owner, Dec 9).
8. **Phase 5, Boss changes: decided.** Built, after Phases 1 to 4 (owner, Dec 9).
9. **Time pressure:** not built. A shorter night is possible later but touches the Worker's time checks, the Treasure schedule, act 4's Sun and the songs.
