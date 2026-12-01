# Prism Jelly

A precise mid-range sniper. Its Light Beam lands the moment it fires, hits harder at the end of Range, and splits on a Crit.

## Base stats (differences from Normal)

Attack damage 12 · Fire rate 0.75/s · Range 39 cm · Health 20 · Move speed 82% · Crit chance +10% (3x)

## Attack: the Light Beam

`attack="prism"`, `hit=1` (`ELEMENT_BASE.prism` in `src/words.js`, `Bubbles.beam` in `src/bubbles.js`): an instant ray to the nearest bug, no flight.
It does up to 10% more damage the farther the bug is, reaching +10% at the end of Range (`far`).
It stops at the first bug unless Pierce lets it go on, and stops at walls and furniture.
On a Crit it splits into 2 level rays at 28 degrees each way behind the bug, each hitting the first bug within 18 cm for 45% of the hit (`rays`, `rayAngle`, `rayReach`, `rayDmg`); rays never split again.

Look: a thin white-cored tube of light with a cyan edge, fading over 0.16 s as the core narrows and the edge turns violet, and a small star of light at each hit (`src/prism-beam.js`, one instanced draw, `--prism-*` in `content/look.css`).
The jelly wears six small crystals in a ring over its bell that draw in before each shot (`facets`, `src/adornments.js`).
A bug a Light Beam kills shatters into crystal shards in white, cyan and violet thrown on along the beam, with a flash and a soft print of light on the floor; a Crit kill throws 1.5x the shards (`feedback.js` `lit`, borrowing the ice shards' draw; `--prism-death-*`, `--prism-shard-tints`).
Sound: a glassy ting on release, a bright tick on a hit, a rising shimmer on a Crit split, a glassy crack and falling chord on a kill (`sfx.elementLaunch('prism')`, `elementHit('prism')`, `prismCrit`, `prismDeath`).

## Damage budget (spec-core.md: 9 to 12 a second on one bug at level 1)

- Hits: 12 x 1 x 0.75/s = 9
- With 10% Crit chance at 3x: 9 x 1.2 = 10.8 up close, 11.9 at the end of Range
- The Crit rays and the pop's splash are for groups and aren't counted. The one knob is `hit=`.

## Unlock

Defeat 12 Elites across all runs.

## Attack upgrades (pool of 12, `content/upgrades.kdl`)

| Upgrade | What it does | Words |
|---|---|---|
| Backboard | Beams bounce off the wall behind at the nearest bug within 25 cm for 30% more | `element-up "prism" bounce=1` |
| Crystal Web | Every 5 s of moving a crystal for 15 s (up to 3) fires with each beam for 50% | `prism-node every=5 time=15 most=3` |
| Split Spectrum | A Crit splits into 4 rays reaching 50% farther | `element-up "prism" rays=2 rayReach=1.5` |
| Far Focus | +25% Range, aims at the farthest bug (Elites and Boss first), up to +60% at the end of Range | `stat range`, `element-up "prism" farthest=1 far=0.5` |
| Steady Lens | After 1 s still: next beam is a Crit, 2x wide and goes through every bug | `charged-shot "rooted" 1` |
| Shatter Light | A Crit kill sends 4 more rays all round | `element-up "prism" killRays=4` |
| Ribbon Beam | Beams hang 0.6 s, hurting bugs that cross them 0.8x Attack damage a second | `element-up "prism" linger=0.6` |
| Focus Lock | +15% per hit in a row on one bug, up to +120% | `focus-ramp 0.15 most=1.2` |
| Burst Ray | Every 3rd shot is 3 beams 0.1 s apart at 60% each | `element-up "prism" burst=3 burstEvery=3` |
| Dazzle | A Crit Stuns bugs within 8 cm for 0.8 s (0.1 s on Elites and the Boss) | `element-up "prism" dazzle=0.08` |
| Afterimage | Every 4 s of moving a node for 4 s; the next beam also fires from it for 70% | `prism-node every=4 time=4 most=1 once=#true` |
| Whiteout | When hit: shove bugs within 15 cm, next 2 beams Crit; 6 s cooldown | `when-hit { ring push=; next-crits 2 }` |

New words: `prism-node` (a crystal that fires the beam from where it stands) and `next-crits` (a timed effect: the next N Light Beams Crit).

Name note: the Glitter jelly already has an Attack upgrade called Prism; this type is the Prism Jelly and its attack the Light Beam, so the two never share a card.

Stories: `types/prism-*`, `treasures/prism-node`, `treasures/next-crits` (`src/stories/prism.js`).
