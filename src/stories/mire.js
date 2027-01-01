// Stories: the Sourmere itself (src/mire.js, its land, plants, water and the Underbell), played on bog number 7. What bites is in ./mire-hazards.js. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, cameraOnHills, fresh, ok, record, sim, spawn, step, story, tp, calmScenery, softLights } from './kit.js';
import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { CORRUPT_LOOKS } from '../enemies.js';
import { LOOK } from '../look.js';
import { PLAY, cut, lost } from '../jungle-land.js';
import { SWELL, makeMire } from '../mire-land.js';
import { readExperiments } from '../experiments.js';

const mire = () => G().APT.jungle, r3 = (v) => +v.toFixed(3);
const stand = (x, z, yaw = 0) => { tp(x, mire().land.at(x, z) + 0.01, z, yaw); step(2); };

story('mire/off-unless-asked', {
  about: 'The Sourmere is there only when the address asks for it, and a run in it is a dev run: Treasure spots to find, its own three Elites, its own Boss when the clock runs out, and no kept run left behind.',
  mire: true,
  setup() { fresh(); },
  play() {
    const { run } = G(), read = ['', '?mire=1', '?mire=x', '?jungle=1'].map((q) => readExperiments(q).mire);
    step(30); run.t = run.duration + 1; step(120);
    const kept = localStorage.getItem('jellyrun.run');
    return ok(read[0] === null && read[1] === 1 && read[2] === null && read[3] === null && run.dev && run.phase === 'intro' && run.stage.boss.kind === 'underbell' && run.stage.elites.length === 3 && run.stage.spots.length >= 8 && kept === null, { read, dev: run.dev, phase: run.phase, spots: run.stage.spots.length, kept });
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
      return { shut: lost(L.H).length + cut(L.H).length, wet: +(wet / n).toFixed(2), corners: new Set(L.tops.map((t) => `${t.x > 0}${t.z > 0}`)).size, tops: Math.min(...L.tops.map((t) => r3(L.at(t.x, t.z)))), tiers: new Set(L.tops.map((t) => t.tier)).size, high: L.tops.filter((t) => t.tier === 2).length, hags: L.hags.length, tallest: r3(Math.max(...L.hags.map((g) => L.at(g.x, g.z)))) };
    });
    const tall = maps.map((m) => m.tallest);
    return ok(maps.every((m) => m.shut === 0 && m.wet > 0.17 && m.wet < 0.35 && m.corners === 3 && m.tops > 0.16 && m.tiers >= 2 && m.high <= 1 && m.hags > 7) && new Set(maps.map((m) => m.wet + ' ' + m.tops)).size > 5 && Math.min(...tall) > 0.25 && Math.max(...tall) - Math.min(...tall) > 0.1, { maps });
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

story('mire/the-camera-stays-out-of-the-ground', cameraOnHills('mire'));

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
    return ok(first > 0 && again === first && /root\.y = max\(tide/.test(pad) && /cameraPosition\)\);/.test(rush.split('vec4 root')[1].slice(0, 300)) && !/cameraPosition\)\);/.test(moss.split('vec4 root')[1].slice(0, 300)), { first, again });
  },
});

story('mire/act-2s-bugs-come-out-here', {
  about: "A night in the bog sends act 2's four bugs and no others, at the Health they have in the apartment's act 2 (twice what content/enemies.kdl says).",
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
    return ok([...seen.keys()].sort().join() === act2.join() && [...seen].every(([id, hp]) => hp === CONTENT.enemies[id].hp * 2), { seen: Object.fromEntries(seen), toughness: run.stage.toughness });
  },
});

story('mire/act-2s-bugs-cope-with-the-ground', {
  about: "Each of act 2's four bugs gets at a jelly up on a hag (the spider from as far as it can throw, the others from every side), never sinks into the ground on the way, and lands its own attack up there: the dart, the bell, the charge and the cage.",
  mire: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false, hurt: true }); mire().hazards.reset(); },
  play() {
    const { run, enemies } = G(), L = mire().land, hag = L.hags.reduce((a, b) => (b.r > a.r ? b : a)), seen = {};
    run.health = run.maxHealth = 1e5;
    for (const [type, attack] of [['housefly', 'housefly'], ['spider', 'spider'], ['millipede', 'millipede'], ['ladybug', 'ladybug']]) {
      enemies.clear(); stand(hag.x, hag.z);
      const log = record('damage_taken'), es = [0.4, 2.5, 4.6].map((a) => { const x = hag.x + Math.cos(a) * 0.8, z = hag.z + Math.sin(a) * 0.8; return spawn(type, V(x, Math.max(0, L.at(x, z)) + 0.01, z), { hp: 1e5 }); });
      let sunk = 0; const near = es.map(() => 9);
      step(60 * 12, () => es.forEach((e, i) => { sunk = Math.max(sunk, enemies.crawl.at(e.pos.x, e.pos.z) - e.pos.y); near[i] = Math.min(near[i], Math.hypot(e.pos.x - hag.x, e.pos.z - hag.z)); }));
      seen[type] = { sunk: r3(sunk), near: near.map(r3), hits: log.filter((d) => d.targetId === PLAYER && d.source === attack).length };
    }
    enemies.clear();
    return ok(Object.entries(seen).every(([type, s]) => s.sunk < 0.012 && (type === 'spider' || Math.max(...s.near) < 0.6) && s.hits > 0), seen);   // (the spider throws from anywhere within its bell's 1 m)
  },
});

story('mire/its-corruption-is-violet', {
  about: 'In the bog the corruption is violet: on the bugs, their shadows and their halo, and in the ground they cross. It stays bluer than a pink Warning, and strong enough not to be taken for the mauve Underbell.',
  mire: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); },
  play() {
    const M = mire(), U = M.uniforms, of = (name) => U.uCorrupt.value.clone().set(LOOK.color(name, '#000000')), web = Math.round(of('hostile-web').getHSL({}).h * 360);
    const is = { ground: U.uCorrupt.value.clone().convertLinearToSRGB(), veins: U.uCorruptEdge.value.clone().convertLinearToSRGB(), halo: M.corrupt, shadow: G().shadows.u.bugTint.value, bug: of('jungle-corrupt'), rim: of('jungle-corrupt-edge') };
    for (const k in is) { const c = is[k].getHSL({}); is[k] = [Math.round(c.h * 360), +c.s.toFixed(2)]; }
    return ok(Object.values(is).every(([h, s]) => h > 250 && h < web - 25 && s > 0.6), { ...is, web });
  },
});

story('mire/corruption-streaks-leave-a-bugs-own-colours', {
  about: 'Whichever way its streaks lie, a corrupted Scorpionfly shows violet on less than a third of it (and on a twenty-fifth or more, over all the ways they lie), and its own yellows and reds are still plain.',
  mire: true, readback: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); },
  play() {
    const { enemies, batcher, gfx, APT, tpc } = G(), gl = APT.renderer.getContext(), L = mire().land, [X, , Z] = mire().stage.start, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, looks = [];
    const shot = () => { batcher.sync(); gfx.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    stand(X, Z); const at = V(X, L.at(X, Z) + 0.35, Z);   // (up in the air, against the dark, with the jelly out of the way below)
    for (let i = 0; i < CORRUPT_LOOKS; i++) {
      const e = spawn('housefly', at, { hp: 1e5, still: true }); step(20); e.root.position.copy(at); e.root.rotation.set(0, 0.3, 0);
      const c = tpc.camera; c.position.set(at.x + 0.12, at.y + 0.14, at.z + 0.12); c.lookAt(at); c.updateMatrixWorld();
      const a = shot(); e.root.visible = false; const b = shot(); e.root.visible = true;
      let body = 0, violet = 0, red = 0; for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 40) { body++; if (a[k + 2] > 110 && a[k + 2] > a[k + 1] * 1.4 && a[k + 2] * 1.2 > a[k]) violet++; else if (a[k] > 90 && a[k] > a[k + 2] * 1.25) red++; }
      looks[e.corrupt] = { body, violet: r3(violet / body), red: r3(red / body) }; enemies.clear(); step(1);
    }
    const some = r3(looks.reduce((n, l) => n + l.violet, 0) / looks.length);   // (over them all: a bug whose streaks lie on its far side shows next to none from here)
    return ok(looks.length === CORRUPT_LOOKS && looks.every((l) => l.body > 300 && l.violet > 0.005 && l.violet < 0.33 && l.red > 0.2) && some > 0.04, { some, looks });
  },
});

story('mire/the-jungle-ends-at-its-fall', {
  about: "What is left of the jungle is a patch round its stream and the foot of its fall: three seconds' walk from the start none of its plants grow within a step of the way, the bog's own do, and they already stand on the first metre. The bog plays the act 2 hallway's music.",
  mire: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = mire(), { land, spots } = M, [X, , Z] = M.stage.start, from = ['veilfern', 'tripling', 'lantern'], own = Object.keys(spots).filter((k) => !from.includes(k)), walk = land.deepRoot.map(([x, z]) => [x, z, Math.hypot(x - X, z - Z)]);
    const by = (names, near, far) => { const way = walk.filter(([, , d]) => d > near && d < far); let n = 0; for (const k of names) for (let i = 0; i < spots[k].length; i += 8) n += way.some(([x, z]) => Math.hypot(spots[k][i] - x, spots[k][i + 2] - z) < 0.5); return n; };
    const jungle = { all: from.reduce((n, k) => n + spots[k].length / 8, 0), after: by(from, 1.2, 3) }, bog = { first: by(own, 0, 1), after: by(own, 1.2, 3) }, { music, track } = G().run.musicState();
    return ok(jungle.all > 20 && jungle.after === 0 && bog.first > 40 && bog.after > 200 && track === 'act2' && music !== 'drift', { jungle, bog, track });
  },
});

story('mire/no-two-dead-trees-alike', {
  about: 'The dead trees come in four builds, all in every bog, from stumps to spires many times as tall, thick and thin, upright and leaning; each stands on the ground, stops the jelly, and keeps off the causeways.',
  mire: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = mire(), S = M.snags, ways = {}, range = (f) => { const v = S.map(f); return r3(Math.max(...v) / Math.max(0.01, Math.min(...v))); };
    for (const s of S) ways[s.way] = (ways[s.way] || 0) + 1;
    const most = { tall: range((s) => s.tall), thick: range((s) => s.thick), lean: range((s) => s.lean) }, near = r3(Math.min(...S.map((s) => M.here(s.x, s.z).way - s.thick)));
    // into one from in front, over level ground
    const s = S.find((t) => t.way !== 'bowed' && [0, 0.1, 0.2, 0.3].every((d) => M.land.slope(t.x, t.z + d) < 0.4 && !M.hazards.near(t.x, t.z + d, 0.05))), P = G().player.position; let closest = 9;
    stand(s.x, s.z + 0.3); for (let i = 0; i < 12; i++) { sim(0.1, ['KeyW']); closest = Math.min(closest, Math.hypot(P.x - s.x, P.z - s.z)); }
    return ok(Object.keys(ways).length === 4 && S.length > 18 && most.tall > 4 && most.thick > 2.5 && most.lean > 5 && near > 0.2 && closest > s.thick * 0.75 && closest < 0.25, { ways, most, near, stopped: [r3(closest), r3(s.thick)] });
  },
});

story('mire/no-ring-round-the-jelly', {
  about: "The moss drawn close by the jelly is as light as the ground it runs out into, so no disc shows round the jelly, and the mist it wades in is thinned rather than wiped away.",
  mire: true, readback: true,
  setup() { fresh({ bubbles: false, elites: false, lash: false }); },
  play() {
    const { APT, GAME, player } = G(), M = mire(), L = M.land, U = M.uniforms, gl = APT.renderer.getContext(), C = APT.camera, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, light = U.uJellyLight.value, seen = [];
    const flat = []; for (let i = 0; i < 4000 && flat.length < 3; i++) { const a = i * 2.399, d = 1.1 + 2.2 * (i * 0.618 % 1), x = Math.cos(a) * d, z = Math.sin(a) * d; if (L.at(x, z) > 0.06 && [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([X, Z]) => L.slope(x + X, z + Z) < 0.45) && flat.every((p) => Math.hypot(p[0] - x, p[1] - z) > 1)) flat.push([x, z]); }
    const mean = () => { GAME.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); let sum = 0, n = 0; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const r = Math.hypot(i - w / 2, j - h / 2) / h; if (r > 0.08 && r < 0.25) { const o = (j * w + i) * 4; for (let c = 0; c < 3; c++) sum += (px[o + c] / 255) ** 2.2; n++; } } return sum / n; };
    const group = player.group ?? player.root, kinds = M.meadow.kinds.map((K) => K.mesh), was = kinds.map((m) => m.visible);
    try {
      for (const [x, z] of flat) {
        stand(x, z); step(5); U.uJellyLight.value = 0; if (group) group.visible = false; kinds.forEach((m) => { m.visible = false; }); M.floor.things.visible = false;
        C.position.set(x, L.at(x, z) + 1.7, z + 0.01); C.lookAt(x, L.at(x, z), z); C.updateMatrixWorld(); M.floor.mid.set(x, z);
        const moss = mean(); M.floor.moss.visible = false; const bare = mean(); M.floor.moss.visible = true; seen.push(+(moss / bare).toFixed(2));
      }
    } finally { U.uJellyLight.value = light; if (group) group.visible = true; kinds.forEach((m, i) => { m.visible = was[i]; }); M.floor.moss.visible = M.floor.things.visible = true; }
    return ok(seen.length === 3 && seen.every((v) => v > 0.85 && v < 1.15) && U.uWade.value.y > 0.6, { seen, left: U.uWade.value.y });
  },
});

story('mire/roots-hold-the-bank', {
  about: "Round the whole bog drowned roots hold the bank: they come up out of the ground, wander and fork, and let thinner ones down that stand in the water without reaching far in over it. Near the jelly they are drawn finely, further off with under half of the triangles, and none is ever stretched across the map.",
  mire: true,
  setup() { fresh(); },
  play() {
    const M = mire(), { meshes } = M.rim, seen = meshes.map((m) => {
      const P = m.geometry.attributes.position, open = m.geometry.attributes.aDeep; let inward = 0, longest = 0, sound = true;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); sound &&= Number.isFinite(x + z + P.getY(i) + open.getX(i)); inward = Math.max(inward, PLAY - Math.max(Math.abs(x), Math.abs(z))); }
      for (const s of m.userData.spans) for (const list of [s.fine, s.far]) for (let i = 0; i < list.length; i++) { const a = list[i], b = list[i % 3 === 2 ? i - 2 : i + 1]; longest = Math.max(longest, Math.hypot(P.getX(a) - P.getX(b), P.getY(a) - P.getY(b), P.getZ(a) - P.getZ(b))); }
      return { inward: r3(inward), longest: r3(longest), sound, corners: P.count };
    });
    const drawn = () => meshes.reduce((n, m) => n + m.geometry.drawRange.count / 3, 0); M.rim.near({ x: 0, z: 0 }, 0.9); const far = drawn(); M.rim.near({ x: PLAY - 0.2, z: 0.5 }, 0.9); const near = drawn(), whole = meshes.reduce((n, m) => n + m.userData.spans.reduce((k, s) => k + s.fine.length / 3, 0), 0);
    return ok(meshes.length === 4 && seen.every((s) => s.sound && s.inward > 0.1 && s.inward < 0.42 && s.longest < 0.5 && s.corners < 65536) && far < whole / 2 && near > far + 1000, { seen, far, near, whole });
  },
});

story('mire/a-phone-can-draw-it', {
  about: 'From four places, one of them a high ground with the whole bog in view, the picture stays under 160 draws and 400,000 triangles (320,000 on the way there), and nothing is built while it plays, not even as the first Swell, the first arm of a Dewhand and the first Wisp come into view.',
  mire: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, gfx, GAME } = G(), M = mire(), L = M.land, seen = [];
    stand(2.4, 2.4); step(30); GAME.render();
    const built = APT.renderer.info.programs.length;
    for (const [x, z] of [[M.stage.start[0], M.stage.start[2]], L.roads[1][30], L.roads[2][45], [L.tops[0].x * 0.85, L.tops[0].z * 0.85]]) {
      stand(x, z, Math.atan2(x, z)); step(20); GAME.render();
      seen.push([gfx.frameInfo.calls, gfx.frameInfo.triangles, M.meadow.drawn]);
    }
    const H = M.hazards, s = H.swells[0], d = H.dews.reduce((a, b) => (L.slope(a.x, a.z) < L.slope(b.x, b.z) ? a : b)), counts = []; const drawn = (m) => { counts.push(m.geometry.instanceCount); };
    stand(s.x + 0.3, s.z, Math.PI / 2); H.light(s.x, 0.05, s.z, null); step(20); GAME.render(); drawn(H.skins.mesh); drawn(H.flames.mesh);
    stand(d.x + 0.08 * d.size, d.z, Math.PI / 2); step(90, () => H.threads.mesh.geometry.instanceCount > 0); GAME.render(); drawn(H.threads.mesh); drawn(H.drops);
    const shown = counts.filter((n) => n > 0).length, more = APT.renderer.info.programs.length - built; GAME.render();
    return ok(seen.every(([d, t, n], i) => d <= 160 && t < (i < 3 ? 320000 : 400000) && n > 300) && shown === 4 && more === 0, { seen, shown, counts, more });
  },
});

story('mire/soft-lights-draw-no-square', softLights('mire', 'mire wisps'));
story('mire/its-colours-sit-back-from-a-fight', calmScenery('mire', [[-0.29, -2.58, 4.6], [2.15, 1.47, 0.6]]));
