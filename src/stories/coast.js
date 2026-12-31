// Stories: the Morrowstrand itself (src/coast.js, its land, swell, sea, sand and sky), played on coast number 7. Its parts have files of their own (./coast-*.js). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, cameraOnHills, fresh, ok, record, sim, spawn, step, story, tp, scannedGround, calmScenery } from './kit.js';
import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { LOOK } from '../look.js';
import { N, PLAY } from '../jungle-land.js';
import { makeCoast } from '../coast-land.js';
import { Swell } from '../coast-swell.js';
import { readExperiments } from '../experiments.js';
import { shut } from './shore.js';

export const coast = () => G().APT.jungle, r3 = (v) => +v.toFixed(3);
export const stand = (x, z, yaw = 0) => { tp(x, coast().land.at(x, z) + 0.01, z, yaw); step(2); };

story('coast/off-unless-asked', {
  about: 'The Morrowstrand is there only when the address asks for it, and a run on it is a dev run: Treasure spots to find, and no kept run left behind.',
  coast: true,
  setup() { fresh(); },
  play() {
    const { run } = G(), read = ['', '?coast=1', '?coast=x', '?shore=1'].map((q) => readExperiments(q).coast);
    step(30); const kept = localStorage.getItem('jellyrun.run');
    return ok(read[0] === null && read[1] === 1 && read[2] === null && read[3] === null && run.dev && run.stage.spots.length >= 8 && kept === null, { read, dev: run.dev, spots: run.stage.spots.length, kept });
  },
});

story('coast/health-is-act-4s', {
  about: 'The Morrowstrand\'s bugs have the Health they have in the apartment\'s act 4, and its Elites and its Boss the Health their act is meant to have.',
  coast: true,
  setup() { fresh(); },
  play() {
    const { run } = G(), S = run.stage, elites = run.elites.list.map((e) => [e.kind, e.maxHp]);
    return ok(S.night === 4 && S.toughness === 1 && elites.length === 3 && elites.every(([k, hp]) => hp === Math.round(CONTENT.elites[k].hp * 4)) && S.bossHp === undefined, { toughness: S.toughness, elites });
  },
});

story('coast/every-coast-can-be-played', {
  about: 'Seven coasts from seven seeds: three Elite grounds in three corners of varied height (at least two tiers, at most one high), one of sand, one of black columns, one of old stone; every square can be got to and got away from with half a jump; a fifth to a third of it is under water; and no two are the same.',
  coast: true,
  setup() { fresh(); },
  play() {
    const maps = Array.from({ length: 7 }, (_, i) => {
      const L = makeCoast(300 + i), wet = L.W.reduce((n, w, k) => n + (w > -5 && w > L.H[k]), 0) / L.W.length;
      return { shut: shut(L.H) + shut(L.H, true), corners: new Set(L.tops.map((t) => `${t.x > 0}${t.z > 0}`)).size, makes: L.tops.map((t) => t.make).sort().join(), low: r3(Math.min(...L.tops.map((t) => L.at(t.x, t.z)))), tiers: new Set(L.tops.map((t) => t.tier)).size, high: L.tops.filter((t) => t.tier === 'high').length, wet: r3(wet) };
    });
    return ok(maps.every((m) => m.shut === 0 && m.corners === 3 && m.makes === 'columns,comb,dune' && m.low > 0.16 && m.tiers >= 2 && m.high <= 1 && m.wet > 0.15 && m.wet < 0.4) && new Set(maps.map((m) => `${m.low} ${m.wet}`)).size === 7, { maps });
  },
});

story('coast/the-rock-pools-hold-their-water', {
  about: 'On eight coasts the reef has at least five rock pools, and each stands inside its own rim: nowhere does its water end over ground that is lower than it.',
  coast: true,
  setup() { fresh(); },
  play() {
    const maps = Array.from({ length: 8 }, (_, i) => {
      const { W, H, reef } = makeCoast(i + 1); let spilt = 0;
      W.forEach((w, k) => { if (w > 0.001) for (const q of [k - 1, k + 1, k - N, k + N]) spilt += W[q] <= 0.001 && H[q] < w; });
      return { pools: reef.filter((o) => o.pool).length, spilt };
    });
    return ok(maps.every((m) => m.pools >= 5 && !m.spilt), { maps });
  },
});

story('coast/the-wash-is-the-wave-beside-it', {
  about: 'On five coasts the sand at the water\'s edge keeps the time of the water it lies next to: a wave that comes up a creek washes that creek\'s own banks, and its foam runs along the edge in one line, not in steps.',
  coast: true,
  setup() { fresh(); },
  play() {
    const maps = [1, 2, 3, 7, 4711].map((seed) => {
      const L = makeCoast(seed), { T, A } = new Swell(L), sea = (k) => L.W[k] === 0; let edge = 0, off = 0;
      for (let k = N; k < N * N - N; k++) for (const q of [k + 1, k + N]) if (k % N < N - 1 && sea(k) !== sea(q) && (A[k] > L.H[k] || A[q] > L.H[q])) { edge++; off += Math.abs(T[k] - T[q]) > 1.2; }
      return { edge, off };
    });
    return ok(maps.every((m) => m.edge > 400 && m.off < 0.01 * m.edge), { maps });
  },
});

story('coast/the-scenery-sits-back-from-a-fight', {
  about: "All the strand's scenery sinks a little into its haze (look.css --coast-quiet) and nothing that hurts does: behind the same fight, on two grounds, the picture is at least 8% less busy than without it while the bugs look as they did, and neither the long wave nor the slipping sand has it. In the lagoon the blue plants' own light stays well under the bugs'.",
  coast: true, readback: true,
  setup() { fresh({ bubbles: false, lash: false }); },
  play() {
    const { APT, gfx, tpc, player, enemies, batcher } = G(), M = coast(), L = M.land, gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, dial = new Set(), dangers = [], seen = [];
    M.root.traverse((o) => { for (const m of [o.material].flat()) { const has = m?.uniforms?.uHush; if (/^coast (wave|slip|slip dust)$/.test(m?.name)) dangers.push([m.name, has.value]); else if (has?.value) dial.add(has); } });
    const [quiet] = dial, set = quiet?.value ?? 0, shot = () => { batcher.sync(); gfx.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    if (!quiet) return ok(false, { dial: dial.size });
    const far = (a, k, b, q) => Math.abs(a[k] - b[q]) + Math.abs(a[k + 1] - b[q + 1]) + Math.abs(a[k + 2] - b[q + 2]), light = (a, k) => 0.21 * a[k] + 0.72 * a[k + 1] + 0.07 * a[k + 2], middle = (v) => v.sort((a, b) => a - b)[v.length >> 1] ?? 0, plants = M.meadow.kinds.filter((K) => ['seapen', 'fanworm', 'tubestar'].includes(K.name)).map((K) => K.mesh);
    const all = [], show = (list, on) => { for (const o of list) o.visible = on; }, look = (x, z, yaw) => {
      stand(x, z, yaw + Math.PI); player.facing = yaw; tpc.pitch = 0.4; step(20);
      const who = [['roach', -0.45, 0.3], ['ladybug', 0.3, 0.36], ['spider', -0.8, 0.46], ['beetle', 0.6, 0.45]].map(([kind, a, r]) => { const X = x + Math.sin(yaw + a) * r, Z = z + Math.cos(yaw + a) * r; return spawn(kind, V(X, Math.max(L.at(X, Z), M.level(X, Z)) + 0.01, Z), { still: true, hp: 9999 }); }), bugs = who.map((e) => e.root);
      step(20); const on = shot(); show(plants, false); const bare = shot(); show(plants, true); quiet.value = 0; const off = shot(); show(bugs, false); const none = shot(); show(bugs, true); quiet.value = set;
      // (bug: how much a bug's own picture changes, by its middle pixel: along its edge the sand behind shows through, and how much of that there is depends on its pose)
      const busy = [0, 0], bug = [], land = [0, 0], lit = [[], []];
      for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const k = (j * w + i) * 4, r = k + 4, u = k + w * 4, d = far(off, k, none, k); if (d > 60) { bug.push(far(on, k, off, k)); lit[0].push(light(on, k)); } else { if (far(on, k, bare, k) > 24) lit[1].push(light(on, k)); if (d < 6) { busy[0] += far(on, k, on, r) + far(on, k, on, u); busy[1] += far(off, k, off, r) + far(off, k, off, u); land[0] += far(on, k, off, k); land[1]++; } } }
      enemies.clear(); seen.push({ less: r3(1 - busy[0] / busy[1]), bug: r3(middle(bug)), land: r3(land[0] / land[1]), of: bug.length, lit: lit.map((v) => r3(middle(v))), plants: lit[1].length }); all.push(...lit[0]);
    };
    for (const kind of ['flats', 'quills']) { const p = L.places.find((q) => q.kind === kind); look(p.x * 0.72, p.z * 0.72, Math.atan2(p.x, p.z)); }
    { const s = M.spots.fanworm; let best = 0, x = 0, z = 0; for (let i = 0; i < s.length; i += 8) { let n = 0; for (let j = 0; j < s.length; j += 8) n += Math.hypot(s[i] - s[j], s[i + 2] - s[j + 2]) < 0.3; if (n > best) { best = n; x = s[i]; z = s[i + 2]; } } const l = Math.hypot(x, z); look(x - 0.25 * x / l, z - 0.25 * z / l, Math.atan2(x, z)); }      // (over their thickest patch)
    const bugs = r3(middle(all));      // (all twelve: how bright one bug is depends on the streaks it was dealt)
    return ok(dial.size === 1 && dangers.length === 3 && dangers.every(([, has]) => has === 0) && seen.every((s) => s.less > 0.08 && s.of > 30 && s.bug < s.land * 0.7) && seen[2].plants > 100 && seen[2].lit[1] < bugs * 0.8, { set, dangers, seen, bugs });
  },
});

story('coast/the-trails-stay-dry', {
  about: 'On eight coasts no common wave, however far up the sand it runs, reaches a trail, the start or a high ground, no creek crosses one deep enough to slow the jelly, and none has sinking sand on it.',
  coast: true,
  setup() { fresh(); },
  play() {
    const maps = Array.from({ length: 8 }, (_, i) => {
      const L = makeCoast(i + 1), S = new Swell(L), road = [...L.roads, L.wayIn].flat().filter(([x, z]) => Math.hypot(x, z) > 0.85), seen = { wave: 0, creek: 0, sink: 0 };
      for (let t = 0; t < 22; t += 0.4) { S.set(t); for (const [x, z] of road) seen.wave += S.level(x, z) - L.at(x, z) > 0.012; }
      for (const [x, z] of road) { seen.creek += L.water(x, z) > 0.02; seen.sink += L.sinks.some((s) => Math.hypot(s.x - x, s.z - z) < s.r); }
      return seen;
    });
    return ok(maps.every((m) => !m.wave && !m.creek && !m.sink), { maps });
  },
});

story('coast/the-trails-have-no-step', {
  about: 'On twelve coasts each trail is an even walk from the flat round the Well up to its high ground: nowhere a step the jelly would have to hop.',
  coast: true,
  setup() { fresh(); },
  play() {
    const worst = Array.from({ length: 12 }, (_, i) => {
      const L = makeCoast(i + 1); let steep = 0;
      for (const road of [...L.roads, L.wayIn]) for (let k = 1; k < road.length; k++) { const [a, b] = road[k - 1], [x, z] = road[k], l = Math.hypot(x - a, z - b); steep = Math.max(steep, Math.abs(L.at(x, z) - L.at(a, b)) / l); }
      return r3(steep);
    });
    return ok(worst.every((v) => v < 0.8), { worst });
  },
});

story('coast/water-slows-you', {
  about: 'Wading in the lagoon slows the jelly by a quarter, and dry sand does not.',
  coast: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = coast(), L = M.land, find = (is) => { for (let r = 0.9; r < 3.2; r += 0.05) for (let a = 0; a < 6.3; a += 0.05) { const x = Math.cos(a) * r, z = Math.sin(a) * r; if ([0, 0.1, 0.2].every((d) => is(x, z - d) && L.slope(x, z - d) < 0.35)) return [x, z]; } return null; };
    const walk = (at) => { stand(...at); sim(0.25, ['KeyW']); const p = G().player.position.clone(); sim(0.1, ['KeyW']); return p.distanceTo(G().player.position); };
    const dry = walk(find((x, z) => L.at(x, z) > 0.1)), wet = walk(find((x, z) => L.water(x, z) > 0.03));
    return ok(wet < dry * 0.85 && wet > dry * 0.6, { dry: r3(dry), wet: r3(wet) });
  },
});

story('coast/the-dawn-comes-by-thirds', {
  about: 'Each high ground let go of brings the dawn on by a third, slowly, and a new night takes it all back.',
  coast: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = coast(), { run } = G(), light = () => r3(M.uniforms.uDawn.value), seen = [];
    stand(M.stage.start[0], M.stage.start[2]); step(5); seen.push(light());
    for (const i of [1, 0, 2]) { M.wake(i); step(30); seen.push(light()); step(60 * 10); seen.push(light()); }
    run.t = 0; run.stage.tick(run, 0); M.ran = 5; run.stage.tick(run, 0); step(2); seen.push(light());
    return ok(seen[0] === 0 && seen[1] < 0.03 && seen[2] === 0.333 && seen[3] < 0.37 && seen[4] === 0.667 && seen[6] === 1 && seen[7] === 0, { seen });
  },
});

story('coast/act-4s-bugs-cope-with-the-ground', {
  about: "Act 4's bugs come out here and no others; each of them reaches a jelly up on the black columns from every side, and hits it there.",
  coast: true,
  setup() { fresh({ waves: true, bubbles: false, lash: false, elites: false, hurt: true }); },
  play() {
    const { run, enemies } = G(), L = coast().land, top = L.tops.find((t) => t.make === 'columns'), act4 = ['firefly', 'butterfly', 'cicada'], out = new Set(), seen = {}; run.health = run.maxHealth = 1e5;
    stand(...L.roads[0][30]); for (let i = 0; i < 20 && out.size < 3; i++) { run.t = 100; enemies.clear(); step(60 * 10, () => { for (const e of enemies.list) if (!e.dead) out.add(e.type); }); }
    run.t = 1; run.spawnWaves = () => {};
    for (const type of act4) {
      enemies.clear(); stand(top.x, top.z);
      const log = record('damage_taken'), es = [0.4, 2.5, 4.6].map((a) => { const x = top.x + Math.cos(a) * 0.7, z = top.z + Math.sin(a) * 0.7; return spawn(type, V(x, L.at(x, z) + 0.01, z), { hp: 1e5 }); });
      let sunk = 0; const near = es.map(() => 9);
      step(60 * 12, () => es.forEach((e, i) => { if (!e.T.fly) sunk = Math.max(sunk, enemies.crawl.at(e.pos.x, e.pos.z) - e.pos.y); near[i] = Math.min(near[i], Math.hypot(e.pos.x - top.x, e.pos.z - top.z)); }));
      seen[type] = { sunk: r3(sunk), near: near.map(r3), hits: log.filter((d) => d.targetId === PLAYER).length };
    }
    delete run.spawnWaves; enemies.clear(); G().GAME.render();
    return ok([...out].every((t) => act4.includes(t)) && out.size === 3 && Object.values(seen).every((s) => s.sunk < 0.012 && Math.max(...s.near) < 0.8 && s.hits > 0), { out: [...out], ...seen });
  },
});

story('coast/its-corruption-is-pearl', {
  about: "On the coast the corruption is mother-of-pearl, a pale ivory: on the bugs, their shadows and their halo. It has too little colour to be taken for one of this act's yellow, amber or green Warnings.",
  coast: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); },
  play() {
    const M = coast(), U = M.uniforms, of = (name) => U.uCorrupt.value.clone().set(LOOK.color(name, '#000000'));
    const is = { ground: U.uCorrupt.value.clone().convertLinearToSRGB(), halo: M.corrupt, shadow: G().shadows.u.bugTint.value, bug: of('jungle-corrupt'), rim: of('jungle-corrupt-edge') };
    for (const k in is) { const c = is[k].clone(), top = Math.max(c.r, c.g, c.b); is[k] = [+top.toFixed(2), +((top - Math.min(c.r, c.g, c.b)) / top).toFixed(2)]; }
    return ok(Object.values(is).every(([, s]) => s < 0.4), is);   // (saturation: a Warning's is over 0.9)
  },
});

story('coast/every-shader-is-whole', {
  about: 'Every shader the coast draws with has compiled and linked: one that has not is simply not drawn, and nothing says so.',
  coast: true, readback: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const { APT, GAME } = G(), M = coast(), gl = APT.renderer.getContext(); stand(M.stage.start[0], M.stage.start[2]); GAME.render(); for (const p of [M.land.places[0], ...M.land.tops]) { stand(p.x, p.z); GAME.render(); }
    const bad = APT.renderer.info.programs.filter((p) => !gl.getProgramParameter(p.program, gl.LINK_STATUS)).map((p) => p.name + ' ' + (gl.getShaderInfoLog(p.fragmentShader) || gl.getShaderInfoLog(p.vertexShader) || '').slice(0, 200));
    return ok(!bad.length && APT.renderer.info.programs.length > 10, { of: APT.renderer.info.programs.length, bad });
  },
});

story('coast/the-sand-is-never-white', {
  about: "The sand stays dusky, before the dawn and at the end of it: seen from the play camera the picture away from the jelly is never brighter on average than a third of white, and the jelly stands out at least three times as bright.",
  coast: true, readback: true,
  setup() { fresh({ bubbles: false, elites: false, lash: false }); },
  play() {
    const { APT, GAME } = G(), M = coast(), L = M.land, gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, seen = [];
    const look = () => {
      GAME.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const at = G().player.position.clone().setY(G().player.position.y + 0.07).project(APT.camera), X = (at.x + 1) / 2 * w, Y = (at.y + 1) / 2 * h, light = (o) => 0.2126 * (px[o] / 255) ** 2.2 + 0.7152 * (px[o + 1] / 255) ** 2.2 + 0.0722 * (px[o + 2] / 255) ** 2.2;
      let ground = 0, n = 0; const bright = []; for (let j = 0; j < h * 0.55; j++) for (let i = 0; i < w; i++) { const d = Math.hypot(i - X, j - Y) / h, l = light((j * w + i) * 4); if (d > 0.2) { ground += l; n++; } else if (d < 0.05) bright.push(l); }
      bright.sort((a, b) => b - a); return [r3(ground / n), r3(bright[(bright.length * 0.3) | 0])];
    };
    const dune = L.tops.find((t) => t.make === 'dune'), spots = [L.roads[0][30], L.roads[1][40], [dune.x, dune.z]];
    for (const p of spots) { stand(...p); step(20); seen.push(look()); }
    for (const i of [0, 1, 2]) M.wake(i, 1); for (const p of spots) { stand(...p); step(20); seen.push(look()); } M.sleep(); GAME.render();
    return ok(seen.every(([g, j]) => g > 0.005 && g < 0.33 && j > g * 3), { seen });
  },
});

story('coast/its-ground-is-photo-scanned', scannedGround('coast', 'coast sand', 3));
story('coast/a-phone-can-draw-it', {
  about: 'From five places, one of them a high ground with the whole coast in view, looking in and looking out, before the dawn and after it, the coast stays under 160 draws and 330,000 triangles, and nothing is built while it plays.',
  coast: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, gfx, GAME, tpc } = G(), M = coast(), L = M.land, seen = [], built = () => APT.renderer.info.programs.length;
    const spots = [[M.stage.start[0], M.stage.start[2]], ...['quills', 'flats', 'kelp'].map((k) => L.places.find((p) => p.kind === k)).map((p) => [p.x * 0.8, p.z * 0.8]), [L.tops[0].x, L.tops[0].z]];
    const round = () => { for (const [x, z] of spots) for (const out of [0, Math.PI]) { stand(x, z, Math.atan2(x, z) + out); step(10); GAME.render(); seen.push([gfx.frameInfo.calls, gfx.frameInfo.triangles]); } };
    round(); const was = built(); for (const i of [0, 1, 2]) { M.wake(i); step(60 * 10); } round(); const now = built(); M.sleep(); tpc.yaw = 0;
    const calls = Math.max(...seen.map((s) => s[0])), tris = Math.max(...seen.map((s) => s[1]));
    return ok(calls < 160 && tris < 330000 && was === now, { calls, tris, was, now });
  },
});

story('coast/camera-on-hills', cameraOnHills('coast'));

story('coast/its-colours-sit-back-from-a-fight', calmScenery('coast', [[-2.35, 1.11, 2.7], [2.15, 1.47, 0.6]]));
