// Stories: the Sourmere itself (src/mire.js, its land, plants, water and the Underbell), played on bog number 7. What bites is in ./mire-hazards.js. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, fresh, ok, sim, step, story, tp } from './kit.js';
import { cut, lost } from '../jungle-land.js';
import { EVERY, FLOOD, makeMire } from '../mire-land.js';
import { readExperiments } from '../experiments.js';

const mire = () => G().APT.jungle, r3 = (v) => +v.toFixed(3);
const stand = (x, z, yaw = 0) => { tp(x, mire().land.at(x, z) + 0.01, z, yaw); step(1); mire().since = 30; step(1); };      // (being moved starts her clock again)

story('mire/off-unless-asked', {
  about: 'The Sourmere is there only when the address asks for it, and a run in it is a dev run: Treasure spots to find, no Elites, no Boss when the clock runs out, and no kept run left behind.',
  mire: true,
  setup() { fresh(); },
  play() {
    const { run } = G(), read = ['', '?mire=1', '?mire=x', '?jungle=1'].map((q) => readExperiments(q).mire);
    step(30); run.t = run.duration + 1; step(120);
    const kept = localStorage.getItem('jellyrun.run');
    return ok(read[0] === null && read[1] === 1 && read[2] === null && read[3] === null && run.dev && run.phase === 'explore' && run.stage.elites.length === 1 && run.stage.spots.length >= 8 && kept === null, { read, dev: run.dev, phase: run.phase, spots: run.stage.spots.length, kept });
  },
});

story('mire/every-bog-can-be-walked', {
  about: 'Eight bogs from eight seeds: water covers a quarter to a third of each and about half at high water, three high grounds stand in three corners, every open square can be reached on foot, and no two are the same.',
  mire: true,
  setup() { fresh(); },
  play() {
    const maps = Array.from({ length: 8 }, (_, i) => {
      const L = makeMire(300 + i); let n = 0, wet = 0, high = 0;
      for (let x = -3.6; x <= 3.6; x += 0.09) for (let z = -3.6; z <= 3.6; z += 0.09) { const y = L.at(x, z); n++; wet += y < 0; high += y < FLOOD; }
      return { shut: lost(L.H).length + cut(L.H).length, wet: +(wet / n).toFixed(2), high: +(high / n).toFixed(2), corners: new Set(L.tops.map((t) => `${t.x > 0}${t.z > 0}`)).size, tops: Math.min(...L.tops.map((t) => r3(L.at(t.x, t.z)))), home: r3(L.at(L.shelf.x ?? 0, L.shelf.z ?? 0)) };
    });
    return ok(maps.every((m) => m.shut === 0 && m.wet > 0.22 && m.wet < 0.38 && m.high > 0.4 && m.high < 0.62 && m.corners === 3 && m.tops > 0.25) && new Set(maps.map((m) => m.wet + ' ' + m.tops)).size > 5, { maps });
  },
});

story('mire/the-water-comes-up-and-goes', {
  about: 'After the Underbell lets a great breath go the water rises over the low ground beside her, then further out, and has gone again before the next. Wading in it slows the jelly by a quarter; the causeways stay dry.',
  mire: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = mire(), L = M.land, over = (x, z, since) => { M.since = since; return M.level(x, z); }, near = [0.9, 0], far = [3.4, 0];
    const rise = [0, 3.5, 8, 12, 25].map((s) => [r3(over(...near, s)), r3(over(...far, s))]);
    let low = null; for (let a = 0; a < 6.3 && !low; a += 0.07) for (let r = 1.2; r < 2.6; r += 0.05) { const x = Math.cos(a) * r, z = Math.sin(a) * r; if (L.at(x, z) > 0.012 && L.at(x, z) < 0.022 && L.sour(x, z) < 0.02 && L.slope(x, z) < 0.12 && !M.hazards.near(x, z, 0.25)) { low = [x, z]; break; } }
    const swim = (since) => { stand(...low); M.since = since; sim(0.35, ['KeyW']); const p = G().player.position.clone(); M.since = since; sim(0.12, ['KeyW']); return p.distanceTo(G().player.position); };
    const dry = swim(30), wet = swim(11), roads = Math.min(...L.roads.flat().map(([x, z]) => L.at(x, z)));
    M.since = 30;
    return ok(Math.abs(rise[0][0]) < 0.01 && rise[1][0] > rise[1][1] + 0.003 && rise[3][0] > FLOOD - 0.01 && rise[3][1] > FLOOD - 0.01 && Math.abs(rise[4][0]) < 0.01 && Math.abs(rise[4][1]) < 0.01 && EVERY > 25 && wet < dry * 0.85 && wet > dry * 0.6 && roads > FLOOD - 0.004, { rise, low, dry: r3(dry), wet: r3(wet), roads: r3(roads) });
  },
});

story('mire/the-underbell-knows-you-are-there', {
  about: 'The Underbell\'s arms lean to a jelly that comes close and wake, more on its side than behind her; her rim gives when it is brushed, and nothing can stand inside her.',
  mire: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = mire(), B = M.bell, { player } = G(), awake = () => B.arms.map((A) => A.wake);
    stand(2.6, 0.2); step(60); const alone = Math.max(...awake());
    const [x, z] = M.land.roads[0].find(([x, z]) => Math.hypot(x, z) > 0.62 && Math.hypot(x, z) < 0.75) || [0.7, 0], d = Math.hypot(x, z);
    stand(x, z, Math.atan2(x, z)); step(70);
    const mine = B.arms.reduce((a, b) => (a.x * x + a.z * z > b.x * x + b.z * z ? a : b)), other = B.arms.reduce((a, b) => (a.x * x + a.z * z < b.x * x + b.z * z ? a : b));
    const leans = (mine.lx * x + mine.lz * z) / d, before = B.uniforms.uFelt.value.y;
    let least = 9; for (let i = 0; i < 12; i++) { sim(0.1, ['KeyW']); least = Math.min(least, Math.hypot(player.position.x, player.position.z) + Math.max(0, player.position.y - M.land.at(player.position.x, player.position.z) - 0.05) * 9); }
    const felt = B.uniforms.uFelt.value.y;
    return ok(alone < 0.05 && mine.wake > 0.3 && leans > 0.01 && other.wake < mine.wake && felt < before && least > 0.2, { alone: r3(alone), mine: r3(mine.wake), other: r3(other.wake), leans: r3(leans), before: r3(before), felt: r3(felt), least: r3(least) });
  },
});

story('mire/its-plants-answer-light', {
  about: 'Cottonstars let their fluff go when light reaches them and then hold it back for a while; pads ride up with the water; and no tall plant is left standing right against the camera.',
  mire: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = mire(), C = M.spots.cottonstar, at = [C[0], C[2]], thrown = []; stand(at[0] + 0.3, at[1]); step(30);
    const spark = M.spark; M.spark = function (x, y, z, r, kind) { if (kind === 2 && Math.hypot(x - at[0], z - at[1]) < 0.02) thrown.push(M.t); return spark.apply(this, arguments); };
    let first, again;
    try { M.t += 20; M.weave.pulse(...at, 1); step(40); first = thrown.length; M.weave.pulse(...at, 1); step(40); again = thrown.length; } finally { M.spark = spark; }
    const kinds = M.meadow.kinds, pad = kinds.find((K) => K.name === 'floatpad').mesh.material.vertexShader, rush = kinds.find((K) => K.name === 'rush').mesh.material.vertexShader, moss = kinds.find((K) => K.name === 'starmoss').mesh.material.vertexShader;
    return ok(first > 0 && again === first && /root\.y = tide/.test(pad) && /cameraPosition\)\);/.test(rush.split('vec4 root')[1].slice(0, 200)) && !/vec4 root/.test(moss), { first, again });
  },
});

story('mire/a-phone-can-draw-it', {
  about: 'From four places, one of them a high ground with the whole bog in view, the picture stays under 160 draws and 400,000 triangles (320,000 on the way there), and nothing is built while it plays, not even as the first Swell, the first arm of a Dewhand and the first Wisp come into view.',
  mire: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, gfx, GAME } = G(), M = mire(), L = M.land, seen = [];
    stand(2.4, 2.4); step(30); gfx.render();
    const built = APT.renderer.info.programs.length;
    for (const [x, z] of [[M.stage.start[0], M.stage.start[2]], L.roads[1][30], L.roads[2][45], [L.tops[0].x * 0.85, L.tops[0].z * 0.85]]) {
      stand(x, z, Math.atan2(x, z)); step(20); gfx.render();
      seen.push([gfx.frameInfo.calls, gfx.frameInfo.triangles, M.meadow.drawn]);
    }
    const H = M.hazards, s = H.swells[0], d = H.dews[0]; let shown = 0; const drawn = (m) => { shown += m.geometry.instanceCount > 0; };
    stand(s.x + 0.3, s.z, Math.PI / 2); H.light(s.x, 0.05, s.z, null); step(20); gfx.render(); drawn(H.skins.mesh); drawn(H.flames.mesh);
    stand(d.x + 0.06, d.z, Math.PI / 2); step(90, () => H.threads.mesh.geometry.instanceCount > 0); gfx.render(); drawn(H.threads.mesh); drawn(H.drops);
    const more = APT.renderer.info.programs.length - built; GAME.render();
    return ok(seen.every(([d, t, n], i) => d <= 160 && t < (i < 3 ? 320000 : 400000) && n > 300) && shown === 4 && more === 0, { seen, shown, more });
  },
});
