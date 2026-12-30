# Where each kind of change lives

Every kind of change in Jelly Run has one home, listed by area in `docs/agents/map/`.
Search that folder for a word from the request (`grep -rn "word" docs/agents/map/`), then read the whole `##` section it lands in: what the topic covers, the files to edit, then the notes.
`CLAUDE.md` holds the rules; this is its map.

| Area | What's in it |
|---|---|
| [apartment](map/apartment.md) | Acts 1 to 4: rooms, vents, props, baked light, ambient life, the apartment's Elites and Bosses, the Encore |
| [new-world](map/new-world.md) | What the new world's four lands share: the run through them, openings and leaving, its Treasure names, cosmetics and story, how its Elites are solid |
| [jungle](map/jungle.md) | The Living Jungle: land, water, plants, animals, bugs, Elites and the Tanglecrown |
| [sourmere](map/sourmere.md) | The Sourmere: the same, and the Underbell |
| [paleshore](map/paleshore.md) | The Paleshore: the same, and the Stillclaw |
| [morrowstrand](map/morrowstrand.md) | The Morrowstrand: the same, and the Farbell |
| [bugs](map/bugs.md) | Bugs' numbers, waves, models, movement and attacks; what every enemy's attack shares |
| [jelly](map/jelly.md) | Player stats, jelly types, Attack upgrades, evolutions, Treasures, little jellies, XP, hits, movement |
| [screens](map/screens.md) | Menus, HUD, minimap, cards, first run, saves, achievements, leaderboard, shop, input |
| [engine](map/engine.md) | Start-up, loading, look values, graphics tiers, phone speed, the camera |
| [sound](map/sound.md) | Sound effects, recorded packs, room tone, music (a land's or a Boss's own sounds are with it) |
| [tools](map/tools.md) | The story runner, CI's shards, dev tools, clips, the trailer, the press kit |

## Keeping it

- When you add a file or a system, add or extend its section in the same pull request. `node tests/check.mjs` fails while a `src/*.js` file is named nowhere in `CLAUDE.md` or `docs/agents/`.
- Put a new section beside the nearest topic, not at the end of the file: two branches that both add at the end conflict.
- One fact per line, so two branches that touch the same topic still merge. `node tools/one-sentence.mjs` wraps the lines for you, and the check fails until they are wrapped.
- Keep a section to one topic, and split it when it outgrows that.
