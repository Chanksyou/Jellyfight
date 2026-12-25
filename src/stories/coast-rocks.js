// Stories: the Morrowstrand's rocks: the black columns, the old stone and its arch, the teeth in the surf, the face of the old cliff (src/coast-rocks.js), played on coast number 7. Shared helpers are in ./kit.js and ./coast.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { Crawl } from '../bug-crawl.js';
import { lightFrom } from '../coast-horizon.js';
import { makeCoast } from '../coast-land.js';
import { buildRocks } from '../coast-rocks.js';
import { HALF } from '../jungle-land.js';
import { G, V, fresh, ok, sim, step, story } from './kit.js';
import { coast, r3, stand } from './coast.js';

const quiet = () => fresh({ bubbles: false, lash: false, elites: false }), SEEDS = [1, 2, 3, 7, 42];
// the rocks of a coast that is never played on
const rocksOf = (seed) => {
  const land = makeCoast(seed), start = { x: land.home.sx * 2.78, z: land.home.sz * 2.78 }, ways = [...land.roads, land.wayIn], t = performance.now();
  const rocks = buildRocks({ land, ways, start, seed, root: new THREE.Group(), rooted: land.sinks.map((p) => ({ x: p.x, z: p.z, r: p.r * 1.2 })), perches: [], uniforms: { ...coast().uniforms }, from: lightFrom(land) });
  return { land, start, ways, rocks, ms: performance.now() - t, free() { for (const m of [...rocks.seen, ...rocks.solids]) { m.geometry.dispose(); m.material.dispose(); } } };
};

story('coast/the-columns-stand-on-its-steps', {
  about: 'On five coasts every black column in reach stands as high as the step of the land it is on, to within 2 cm (5 cm in the river, which runs over it), and none hangs in the air: the foot of every side that shows is under the ground. On coast 7 the jelly dropped on a dozen of them comes to rest on the top it sees.',
  coast: true,
  setup: quiet,
  play() {
    const maps = SEEDS.map((seed) => {
      const { land, rocks, free } = rocksOf(seed), here = rocks.columns.filter((c) => c.o < 0), off = here.map((c) => c.y - land.at(c.x, c.z)); free();
      return { seed, columns: here.length, high: r3(Math.max(...off)), low: r3(Math.min(...here.map((c, i) => off[i] + (c.wet < 0 ? 0.03 : 0)))), floating: rocks.feet.filter(([x, y, z]) => y > land.at(x, z)).length, feet: rocks.feet.length };
    });
    const { player } = G(), L = coast().land, some = coast().parts[0].columns.filter((c) => c.o < -0.1 && c.wet > 0.05 && L.slope(c.x, c.z) < 0.1), sunk = [];
    for (let i = 0; i < 12; i++) { const c = some[Math.floor(i / 12 * some.length)]; stand(c.x, c.z); step(40); sunk.push(r3(player.position.y - c.y)); }
    return ok(maps.every((m) => m.columns > 100 && m.high < 0.02 && m.low > -0.02 && !m.floating && m.feet > 60) && some.length > 30 && sunk.every((d) => Math.abs(d) < 0.012), { maps, sunk });
  },
});

story('coast/no-rock-stands-on-a-trail', {
  about: "On five coasts nothing solid of the rocks stands up out of the ground within a hand's breadth of a trail, nor by the start; every block that has fallen lies with its foot in the ground.",
  coast: true,
  setup: quiet,
  play() {
    const maps = SEEDS.map((seed) => {
      const { land, start, ways, rocks, free } = rocksOf(seed), over = new Crawl(land.at, rocks.solids, HALF), ring = (x, z, r) => Math.max(over.rise(x, z), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => over.rise(x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r))); free();
      const shut = ways.flat().filter(([x, z]) => ring(x, z, 0.12) > 0.025).map((p) => p.map(r3));
      return { seed, shut: shut.length, first: shut[0], start: r3(Math.max(ring(start.x, start.z, 0.2), ring(start.x, start.z, 0.4))), blocks: rocks.blocks.length, up: rocks.blocks.filter((b) => b.low > land.at(b.x, b.z) - 0.005).length };
    });
    return ok(maps.every((m) => !m.shut && m.start < 0.03 && m.blocks > 3 && !m.up), { maps });
  },
});

story('coast/the-arch-can-be-walked-under', {
  about: "Five coasts each have an arch on the headland of old stone, with no trail through its foot. On coast 7 the jelly walks in at one side and out at the other with rock over its head, twice its own height up at least, and all the way the camera keeps a clear sight of it, no nearer than 25 cm.",
  coast: true,
  setup: quiet,
  play() {
    const arches = SEEDS.map((seed) => { const { ways, rocks, free } = rocksOf(seed); free(); const f = rocks.arch?.foot; return f ? r3(Math.min(...ways.flat().map(([x, z]) => Math.hypot(x - f.x, z - f.z)))) : 0; });
    const { player, world, APT } = G(), A = coast().parts[0].arch, [sx, sz] = [-A.nz, A.nx], roofs = [], lens = [];
    const walk = (way) => {
      stand(A.x + sx * 0.4 * way, A.z + sz * 0.4 * way, Math.atan2(sx * way, sz * way)); const from = player.position.clone();
      for (let i = 0; i < 90 && player.position.distanceTo(from) < 0.8; i++) { sim(1 / 30, ['KeyW']); const p = player.position, up = world.castAll(V(p.x, p.y + 0.05, p.z), V(0, 1, 0), 1); if (up) roofs.push(up.distance + 0.05); lens.push(APT.camera.position.distanceTo(p)); }
      return r3((from.x - player.position.x) * sx * way + (from.z - player.position.z) * sz * way);
    };
    const went = [walk(1), walk(-1)];
    return ok(arches.every((d) => d > 0.35) && went.every((d) => d > 0.6) && roofs.length > 4 && Math.min(...roofs) > 0.2 && Math.min(...lens) > 0.25, { arches, went, roof: roofs.length && r3(Math.min(...roofs)), under: roofs.length, lens: r3(Math.min(...lens)) });
  },
});

story('coast/the-rocks-keep-to-their-share', {
  about: 'On five coasts all the rocks together are five draws and fewer than 30,000 triangles.',
  coast: true,
  setup: quiet,
  play() {
    const maps = SEEDS.map((seed) => { const { rocks, ms, free } = rocksOf(seed); free(); return { seed, draws: rocks.seen.length, tris: rocks.seen.reduce((n, m) => n + m.geometry.index.count / 3, 0), ms: Math.round(ms) }; });
    return ok(maps.every((m) => m.draws === 5 && m.tris < 30000), { maps });
  },
});
