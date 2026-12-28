// Stories: the rival relics, one small thing from each of the other lands in each land of the new world (src/rival-relics.js). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, fresh, ok, step, story, tp } from './kit.js';
import { CLEAR, RELICS, placesFor } from '../rival-relics.js';
import { makeLand } from '../jungle-land.js';
import { makeMire } from '../mire-land.js';
import { makeShore } from '../shore-land.js';
import { makeCoast } from '../coast-land.js';

const LANDS = ['jungle', 'mire', 'shore', 'coast'], r3 = (v) => +v.toFixed(3);

for (const key of LANDS) story(`rival-relics/one-of-each-rival-in-${key}`, {
  about: `In this land (${key}) lies one relic from each of the other three and no more: a draw each and under 7,000 triangles together, each on the ground and no taller than 12 cm, off the roads, with no plant standing in it and no Treasure coming up on it. The jelly swims straight through where one stands.`,
  [key]: true,
  setup() { fresh({ elites: false }); },
  play() {
    const M = G().APT.jungle, { list, meshes } = M.relics, { at, roads } = M.land, bad = [], tall = list.map(() => 0), low = list.map(() => 9);
    let tris = 0; meshes.forEach((m, k) => { const P = m.geometry.attributes.position; tris += P.count / 3; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), up = P.getY(i) - at(x, z); tall[k] = Math.max(tall[k], up); low[k] = Math.min(low[k], up); if (Math.hypot(list[k].x - x, list[k].z - z) > 0.16) { bad.push([list[k].id, 'astray']); break; } } });
    for (const p of list) {
      if (roads.some((r) => r.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 0.13))) bad.push([p.id, 'on a road']);
      for (const [name, s] of Object.entries(M.spots)) for (let i = 0; i < s.length; i += 8) if (Math.hypot(s[i] - p.x, s[i + 2] - p.z) < CLEAR * 0.99 && !(key === 'jungle' && ['lantern', 'hushbell'].includes(name))) { bad.push([p.id, name]); break; }
    }
    for (const s of M.stage.spots) if (list.some((p) => Math.hypot(p.x - s.at[0], p.z - s.at[2]) < 0.17)) bad.push('under a Treasure');
    const { player } = G(), [p] = list, a = p.face; tp(p.x + Math.sin(a) * 0.12, at(p.x + Math.sin(a) * 0.12, p.z + Math.cos(a) * 0.12) + 0.01, p.z + Math.cos(a) * 0.12, a); step(20);
    let near = 9; for (let i = 0; i < 90; i++) { player.velocity.x = -Math.sin(a) * 0.3; player.velocity.z = -Math.cos(a) * 0.3; step(1); near = Math.min(near, Math.hypot(player.position.x - p.x, player.position.z - p.z)); }
    const from = list.map((q) => q.from).sort().join();
    return ok(from === LANDS.filter((l) => l !== key).sort().join() && !bad.length && meshes.length === 3 && tris < 7000 && meshes.every((m) => m.userData.noCollide) && tall.every((t) => t > 0.04 && t < 0.12) && low.every((l) => l < 0) && near < 0.03, { from, bad: bad.slice(0, 5), tris, tall: tall.map(r3), low: low.map(r3), near: r3(near) });
  },
});

story('rival-relics/none-hangs-over-the-farbells-floor', {
  about: 'When the sea has taken the coast\'s hills down flat for the Farbell, its relics are gone with them; a new night has them back.',
  coast: true,
  setup() { fresh({ elites: false }); step(2); },
  play() {
    const { run, GAME, APT } = G(), { relics } = APT.jungle, seen = () => { GAME.render(); return relics.meshes.filter((m) => m.visible).length; }, before = seen();
    tp(1, APT.jungle.land.at(1, 1) + 0.01, 1); step(1); run.t = run.duration - 0.5; step(60 * 12); const there = seen();
    fresh({ elites: false }); step(2); return ok(before === 3 && there === 0 && seen() === 3, { before, there, after: seen() });
  },
});

story('rival-relics/every-land-has-room-for-three', {
  about: 'Each land has one relic from each of the others, twelve in all, and six other lands of each kind have a level spot by each of their three roads.',
  jungle: true,
  setup() { fresh({ elites: false }); },
  play() {
    const pairs = new Set(RELICS.map((r) => `${r.from}>${r.in}`)), short = [];
    for (const [key, make] of [['jungle', makeLand], ['mire', makeMire], ['shore', makeShore], ['coast', makeCoast]]) for (let s = 20; s < 26; s++) { const L = make(s), n = placesFor({ at: L.at, roads: L.roads, taken: () => false, dry: (x, z) => L.water(x, z) < 0.001, seed: s }); if (n.length !== 3 || n.some((p) => p.uneven > 0.05)) short.push([key, s, n.map((p) => r3(p.uneven))]); }
    return ok(RELICS.length === 12 && pairs.size === 12 && RELICS.every((r) => r.in !== r.from) && !short.length, { pairs: pairs.size, short });
  },
});
