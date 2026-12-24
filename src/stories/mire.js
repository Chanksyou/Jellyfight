// Stories: the Sourmere itself (src/mire.js, its land, plants, water and the Underbell), played on bog number 7. What bites is in ./mire-hazards.js. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, record, sim, spawn, step, story, tp } from './kit.js';
import { PLAYER } from '../events.js';
import { LOOK } from '../look.js';
import { cut, lost } from '../jungle-land.js';
import { SWELL, makeMire } from '../mire-land.js';
import { readExperiments } from '../experiments.js';

const mire = () => G().APT.jungle, r3 = (v) => +v.toFixed(3);
const stand = (x, z, yaw = 0) => { tp(x, mire().land.at(x, z) + 0.01, z, yaw); step(2); };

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
  about: 'Eight bogs from eight seeds: about a quarter of each is water, three high grounds stand in three corners, every open square can be reached on foot, over the hags too, and no two are the same.',
  mire: true,
  setup() { fresh(); },
  play() {
    const maps = Array.from({ length: 8 }, (_, i) => {
      const L = makeMire(300 + i); let n = 0, wet = 0;
      for (let x = -3.6; x <= 3.6; x += 0.09) for (let z = -3.6; z <= 3.6; z += 0.09) { const y = L.at(x, z); n++; wet += y < 0; }
      return { shut: lost(L.H).length + cut(L.H).length, wet: +(wet / n).toFixed(2), corners: new Set(L.tops.map((t) => `${t.x > 0}${t.z > 0}`)).size, tops: Math.min(...L.tops.map((t) => r3(L.at(t.x, t.z)))), hags: L.hags.length, tallest: r3(Math.max(...L.hags.map((g) => L.at(g.x, g.z)))) };
    });
    const tall = maps.map((m) => m.tallest);
    return ok(maps.every((m) => m.shut === 0 && m.wet > 0.17 && m.wet < 0.35 && m.corners === 3 && m.tops > 0.25 && m.hags > 7) && new Set(maps.map((m) => m.wet + ' ' + m.tops)).size > 5 && Math.min(...tall) > 0.25 && Math.max(...tall) - Math.min(...tall) > 0.1, { maps });
  },
});

story('mire/the-camera-looks-over-a-hag', {
  about: 'With a hag right behind the jelly and the view tilted as low as it goes, the view tilts steeper and the lens stays above the ground; on open ground it is the player\'s own tilt again.',
  mire: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const { tpc } = G(), L = mire().land, own = tpc.pitch, seen = [];
    try {
      tpc.pitch = tpc.cfg.minPitch;
      for (const g of L.hags.slice().sort((a, b) => b.r - a.r).slice(0, 4)) {
        const x = g.x - Math.cos(g.up) * (g.r + 0.15), z = g.z - Math.sin(g.up) * (g.r + 0.15); stand(x, z, Math.atan2(g.x - x, g.z - z)); step(40);
        const c = tpc.camera.position; seen.push({ over: r3(c.y - L.at(c.x, c.z)), more: r3(tpc.viewPitch - tpc.pitch) });
      }
      const [x, z] = L.roads[0].find(([x, z]) => Math.hypot(x, z) > 0.8); stand(x, z, Math.atan2(-x, -z)); step(40);
      const open = r3(tpc.viewPitch - tpc.pitch);
      return ok(seen.every((s) => s.over > 0.01) && Math.max(...seen.map((s) => s.more)) > 0.15 && open < 0.02, { seen, open });
    } finally { tpc.pitch = own; }
  },
});

story('mire/wading-slows-you', {
  about: 'Wading in the bog\'s clean water slows the jelly by a quarter; the causeways stay dry through her whole breath.',
  mire: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = mire(), L = M.land, find = (is) => { for (let r = 1.2; r < 3; r += 0.05) for (let a = 0; a < 6.3; a += 0.07) { const x = Math.cos(a) * r, z = Math.sin(a) * r; if ([0, 0.1, 0.2, 0.3].every((d) => is(x, z - d) && L.slope(x, z - d) < 0.2 && L.sour(x, z - d) < 0.02 && !M.hazards.near(x, z - d, 0.05))) return [x, z]; } return null; };
    const walk = (at) => { stand(...at); sim(0.35, ['KeyW']); const p = G().player.position.clone(); sim(0.12, ['KeyW']); return p.distanceTo(G().player.position); };
    const dry = walk(find((x, z) => L.at(x, z) > 0.03)), wet = walk(find((x, z) => L.at(x, z) < -0.022)), roads = Math.min(...L.roads.flat().map(([x, z]) => L.at(x, z)));
    return ok(wet < dry * 0.85 && wet > dry * 0.6 && roads > SWELL * 4, { dry: r3(dry), wet: r3(wet), roads: r3(roads) });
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

story('mire/act-2s-bugs-come-out-here', {
  about: "A night in the bog sends act 2's four bugs and no others, at the Health of a run's first act.",
  mire: true,
  setup() { fresh({ waves: true, bubbles: false, lash: false, elites: false }); mire().hazards.reset(); },
  play() {
    const { run, enemies } = G(), seen = new Map(), act2 = ['housefly', 'ladybug', 'millipede', 'spider'];
    stand(...mire().land.roads[0][30]);
    for (const at of [0, 40, 80, 130]) {
      run.t = at + 1; enemies.clear();
      const look = () => { for (const e of enemies.list) if (!e.dead && !e.seenOut) { e.seenOut = true; seen.set(e.type, Math.round(e.maxHp)); } };
      step(60 * 12, look); for (let i = 0; at === 130 && seen.size < act2.length && i < 12; i++) { enemies.clear(); step(60 * 12, look); }   // (which one comes next is a roll, and none come while the bog is full)
    }
    enemies.clear();
    return ok([...seen.keys()].sort().join() === act2.join() && run.stage.toughness < 1, { seen: Object.fromEntries(seen), toughness: run.stage.toughness });
  },
});

story('mire/act-2s-bugs-cope-with-the-ground', {
  about: "Each of act 2's four bugs reaches a jelly up on a hag from every side, never sinks into the ground on the way, and lands its own attack up there: the poke, the web, the roll and the missile.",
  mire: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false, hurt: true }); mire().hazards.reset(); },
  play() {
    const { run, enemies } = G(), L = mire().land, hag = L.hags.reduce((a, b) => (b.r > a.r ? b : a)), seen = {};
    run.health = run.maxHealth = 1e5;
    for (const [type, attack] of [['housefly', 'housefly'], ['spider', 'web'], ['millipede', 'millipede'], ['ladybug', 'missile']]) {
      enemies.clear(); stand(hag.x, hag.z);
      const log = record('damage_taken'), es = [0.4, 2.5, 4.6].map((a) => { const x = hag.x + Math.cos(a) * 0.8, z = hag.z + Math.sin(a) * 0.8; return spawn(type, V(x, Math.max(0, L.at(x, z)) + 0.01, z), { hp: 1e5 }); });
      let sunk = 0; const near = es.map(() => 9);
      step(60 * 12, () => es.forEach((e, i) => { sunk = Math.max(sunk, enemies.crawl.at(e.pos.x, e.pos.z) - e.pos.y); near[i] = Math.min(near[i], Math.hypot(e.pos.x - hag.x, e.pos.z - hag.z)); }));
      seen[type] = { sunk: r3(sunk), near: near.map(r3), hits: log.filter((d) => d.targetId === PLAYER && d.source === attack).length };
    }
    enemies.clear();
    return ok(Object.values(seen).every((s) => s.sunk < 0.012 && Math.max(...s.near) < 0.6 && s.hits > 0), seen);
  },
});

story('mire/its-corruption-is-sour', {
  about: 'In the bog the corruption is a poison green that burns out orange: on the bugs, their shadows and their halo, and in the ground they cross. The green is greener than the Sourpools, and the orange redder than the plants that eat.',
  mire: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); },
  play() {
    const M = mire(), U = M.uniforms, hue = (c) => Math.round(c.getHSL({}).h * 360), of = (name) => U.uCorrupt.value.clone().set(LOOK.color(name, '#000000'));
    const is = { ground: hue(U.uCorrupt.value.clone().convertLinearToSRGB()), veins: hue(U.uCorruptEdge.value.clone().convertLinearToSRGB()), halo: hue(M.corrupt), shadow: hue(G().shadows.u.bugTint.value), bug: hue(of('jungle-corrupt')), rim: hue(of('jungle-corrupt-edge')) }, sour = hue(of('mire-sour')), honey = hue(of('mire-honey'));
    return ok([is.ground, is.halo, is.shadow, is.bug].every((h) => h > sour + 15 && h < 130) && [is.veins, is.rim].every((h) => h < honey - 12 && h > 8), { ...is, sour, honey });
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
