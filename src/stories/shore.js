// Stories: the Paleshore itself (src/shore.js, its land, salt, brine and the river's coming), played on shore number 7. Its parts have files of their own (./shore-*.js). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { G, V, cameraOnHills, fresh, ok, record, sim, spawn, step, story, tp, scannedGround, calmScenery, softLights } from './kit.js';
import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { LOOK } from '../look.js';
import { NEST } from '../critters.js';
import { nestMiddle } from '../run.js';
import { CELL, HALF, N, PLAY, rng } from '../jungle-land.js';
import { makeShore } from '../shore-land.js';
import { moonOver, skyUniforms } from '../shore-horizon.js';
import { readExperiments } from '../experiments.js';

const shore = () => G().APT.jungle, r3 = (v) => +v.toFixed(3);
const stand = (x, z, yaw = 0) => { tp(x, shore().land.at(x, z) + 0.01, z, yaw); step(2); };
// how many squares of a land a jelly that can jump 0.1 m can't get to from the middle, or can't get back from (it jumps 0.2: half of it, to be sure)
export const shut = (H, back) => {
  const free = (i, j) => Math.abs((i + 0.5) * CELL - HALF) < PLAY && Math.abs((j + 0.5) * CELL - HALF) < PLAY, seen = new Uint8Array(N * N), todo = [N / 2 * N + N / 2]; seen[todo[0]] = 1;
  while (todo.length) { const k = todo.pop(), i = k % N, j = (k / N) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = (j + b) * N + i + a; if (free(i + a, j + b) && !seen[t] && (back ? H[k] - H[t] : H[t] - H[k]) < 0.1) { seen[t] = 1; todo.push(t); } } }
  let n = 0; for (let k = 0; k < N * N; k++) n += free(k % N, (k / N) | 0) && !seen[k]; return n;
};

story('shore/off-unless-asked', {
  about: 'The Paleshore is there only when the address asks for it, and a run on it is a dev run: Treasure spots to find, its own Boss when the clock runs out, and no kept run left behind.',
  shore: true,
  setup() { fresh(); },
  play() {
    const { run } = G(), read = ['', '?shore=1', '?shore=x', '?mire=1'].map((q) => readExperiments(q).shore);
    step(30); run.t = run.duration + 1; step(120);
    const kept = localStorage.getItem('jellyrun.run');
    return ok(read[0] === null && read[1] === 1 && read[2] === null && read[3] === null && run.dev && run.phase === 'intro' && run.stage.boss.kind === 'stillclaw' && run.stage.spots.length >= 8 && kept === null, { read, dev: run.dev, phase: run.phase, spots: run.stage.spots.length, kept });
  },
});

story('shore/health-is-act-3s', {
  about: 'The Paleshore\'s bugs have the Health they have in the apartment\'s act 3, and its Elites and its Boss the Health their act is meant to have.',
  shore: true,
  setup() { fresh(); },
  play() {
    const { run } = G(), S = run.stage, elites = run.elites.list.map((e) => [e.kind, e.maxHp]);
    return ok(S.night === 3 && S.toughness === 3 && elites.length === 3 && elites.every(([k, hp]) => hp === Math.round(CONTENT.elites[k].hp * 2.25)) && S.bossHp === undefined, { toughness: S.toughness, elites });
  },
});

story('shore/every-shore-can-be-played', {
  about: 'Seven shores from seven seeds: three high grounds in three corners, one stepped, one of dry plates, one flat enough to be a mirror 1.4 m across; every square can be got to and got away from with half a jump; and no two are the same.',
  shore: true,
  setup() { fresh(); },
  play() {
    const maps = Array.from({ length: 7 }, (_, i) => {
      const L = makeShore(300 + i), T = Object.fromEntries(L.tops.map((t) => [t.make, t])), m = T.mirror, lies = [];
      for (let x = -0.7; x <= 0.7; x += 0.07) for (let z = -0.7; z <= 0.7; z += 0.07) if (Math.hypot(x, z) < 0.7) lies.push(Math.abs(L.at(m.x + x, m.z + z) - m.y) < 0.02);
      return { shut: shut(L.H) + shut(L.H, true), corners: new Set(L.tops.map((t) => `${t.x > 0}${t.z > 0}`)).size, makes: Object.keys(T).sort().join(), low: r3(Math.min(...L.tops.map((t) => L.at(t.x, t.z)))), tiers: new Set(L.tops.map((t) => t.tier)).size, high: L.tops.filter((t) => t.tier === 2).length, flat: r3(lies.filter(Boolean).length / lies.length), pools: L.sinks.length, wet: L.W.filter((w) => w > -1).length };
    });
    return ok(maps.every((m) => m.shut === 0 && m.corners === 3 && m.makes === 'mirror,steps,towers' && m.low > 0.3 && m.tiers >= 2 && m.high <= 1 && m.flat > 0.95 && m.pools > 5) && new Set(maps.map((m) => m.wet)).size > 5, { maps });
  },
});

story('shore/every-sky-gets-drawn', {
  about: 'The skies of shores 1 to 24 are drawn, each to its end: a tower on the skyline is never heaped out of more lumps than it takes. (Its lumps used to dwindle to nothing before they reached its top, and 4 shores in 10 never opened.)',
  shore: true,
  setup() { fresh(); },
  play() {
    const { land } = shore(), pen = CanvasRenderingContext2D.prototype, { ellipse } = pen, stuck = []; let lumps = 0, most = 0;
    pen.ellipse = function (...a) { if (++lumps > 5000) throw new Error('stuck'); return ellipse.apply(this, a); };
    try { for (let seed = 1; seed <= 24; seed++) { lumps = 0; try { const u = skyUniforms(land, rng(seed + 7), moonOver(land, rng(seed + 12))); for (const k of ['uSkyline', 'uStars']) u[k].value.dispose(); most = Math.max(most, lumps); } catch (e) { if (e.message !== 'stuck') throw e; stuck.push(seed); } } } finally { pen.ellipse = ellipse; }
    return ok(!stuck.length && most > 20, { stuck, most });
  },
});

story('shore/brine-slows-you', {
  about: 'Wading in a pool of brine slows the jelly by a quarter; the trails to the high grounds are dry.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = shore(), L = M.land, find = (is) => { for (let r = 0.9; r < 3.2; r += 0.05) for (let a = 0; a < 6.3; a += 0.05) { const x = Math.cos(a) * r, z = Math.sin(a) * r; if ([0, 0.1, 0.2].every((d) => is(x, z - d) && L.slope(x, z - d) < 0.35)) return [x, z]; } return null; };
    const walk = (at) => { stand(...at); sim(0.25, ['KeyW']); const p = G().player.position.clone(); sim(0.1, ['KeyW']); return p.distanceTo(G().player.position); };
    const dry = walk(find((x, z) => L.shore(x, z) > 0.1)), wet = walk(find((x, z) => M.deep(x, z) > 0.016)), damp = L.roads.flat().filter(([x, z]) => M.deep(x, z) > 0.012).length;
    return ok(wet < dry * 0.85 && wet > dry * 0.6 && damp === 0, { dry: r3(dry), wet: r3(wet), damp });
  },
});

story('shore/a-river-wakes-its-third', {
  about: "When a high ground lets its river go, water comes down that one channel within 16 seconds and wakes the third of the shore round it, the high end first; the other two thirds sleep on. All three awake bring the line of dawn, and a new night puts everything back to sleep.",
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = shore(), { run } = G(), mid = M.land.channels.map((c) => c.line[(c.line.length * 0.6) | 0]), top = M.land.channels.map((c) => c.line[4]), look = (list) => list.map((p) => r3(M.awakeAt(p.x, p.z))), wet = () => mid.map((p) => M.level(p.x, p.z) > -1);
    stand(M.stage.start[0], M.stage.start[2]); step(5); const before = [look(mid), wet()];
    M.wake(1); step(60 * 5); const early = [look(top)[1], look(mid)[1]]; step(60 * 11); const one = [look(mid), wet()];
    M.wake(0); M.wake(2); step(60 * 20); const all = look(mid), dawn = r3(M.uniforms.uDawn.value);
    run.t = 0; run.stage.tick(run, 0); M.ran = 5; run.stage.tick(run, 0); step(2); const again = [look(mid), wet(), r3(M.uniforms.uDawn.value)];
    const none = (v) => v.every((x) => !x);
    return ok(none(before[0]) && none(before[1]) && early[0] > 0.9 && early[1] < 0.2 && one[0][1] > 0.95 && one[1][1] && !one[1][0] && !one[1][2] && one[0][0] < 0.5 && one[0][2] < 0.5 && Math.min(...all) > 0.95 && dawn > 0.9 && none(again[0]) && none(again[1]) && again[2] === 0, { before, early, one, all, dawn, again });
  },
});

story('shore/act-3s-bugs-cope-with-the-ground', {
  about: "Act 3's bugs come out here, its Wasp nests and their wasps too, and no others; each that comes on its own reaches a jelly up on the stepped high ground from every side, never sinks into the salt on the way, and hits it there.",
  shore: true,
  setup() { fresh({ waves: true, bubbles: false, lash: false, elites: false, hurt: true }); },
  play() {
    const { run, enemies } = G(), L = shore().land, top = L.tops.find((t) => t.make === 'steps'), act3 = ['dragonfly', 'mantis', 'beetle'], out = new Set(), seen = {}; run.health = run.maxHealth = 1e5;
    stand(...L.roads[0][30]); for (let i = 0; i < 20 && !act3.every((t) => out.has(t)); i++) { run.t = 100; enemies.clear(); step(60 * 10, () => { for (const e of enemies.list) if (!e.dead) out.add(e.type); }); }      // (a Stag beetle comes in 4 of 10)
    run.t = 1; run.spawnWaves = () => {};
    for (const type of act3) {
      enemies.clear(); stand(top.x, top.z);
      const log = record('damage_taken'), es = [0.4, 2.5, 4.6].map((a) => { const x = top.x + Math.cos(a) * 0.7, z = top.z + Math.sin(a) * 0.7; return spawn(type, V(x, L.at(x, z) + 0.01, z), { hp: 1e5 }); });
      let sunk = 0; const near = es.map(() => 9);
      step(60 * 12, () => es.forEach((e, i) => { if (!e.T.fly) sunk = Math.max(sunk, enemies.crawl.at(e.pos.x, e.pos.z) - e.pos.y); near[i] = Math.min(near[i], Math.hypot(e.pos.x - top.x, e.pos.z - top.z)); }));
      seen[type] = { sunk: r3(sunk), near: near.map(r3), hits: log.filter((d) => d.targetId === PLAYER).length };
    }
    delete run.spawnWaves; enemies.clear(); G().GAME.render();
    return ok([...out].every((t) => [...act3, 'nest', 'wasp'].includes(t)) && act3.every((t) => out.has(t)) && Object.values(seen).every((s) => s.sunk < 0.012 && Math.max(...s.near) < 0.6 && s.hits > 0), { out: [...out], ...seen });
  },
});

story('shore/its-corruption-is-magenta', {
  about: 'On the shore the corruption is a pinkish magenta: on the bugs, their shadows and their halo, and in the cracks they cross. It is duller than any Warning, and nothing else here comes near its hue.',
  shore: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); },
  play() {
    const M = shore(), U = M.uniforms, of = (name) => U.uCorrupt.value.clone().set(LOOK.color(name, '#000000'));
    const is = { ground: U.uCorrupt.value.clone().convertLinearToSRGB(), veins: U.uCorruptEdge.value.clone().convertLinearToSRGB(), halo: M.corrupt, shadow: G().shadows.u.bugTint.value, bug: of('jungle-corrupt'), rim: of('jungle-corrupt-edge') };
    for (const k in is) { const c = is[k].getHSL({}); is[k] = [Math.round(c.h * 360), +c.s.toFixed(2)]; }
    return ok(Object.values(is).every(([h, s]) => h >= 318 && h <= 338 && s > 0.5 && s < 0.95) && ['gold', 'clay', 'copper', 'violet', 'bone', 'moss', 'deep'].every((n) => { const h = Math.round(of('shore-mineral-' + n).convertLinearToSRGB().getHSL({}).h * 360); return h < 280; }), is);
  },
});

story('shore/the-salt-is-never-white', {
  about: "The salt stays a night-time grey-blue, asleep and awake: seen from the play camera the ground is never brighter than a third of white, and the jelly stands out at least three times as bright.",
  shore: true, readback: true,
  setup() { fresh({ bubbles: false, elites: false, lash: false }); },
  play() {
    const { APT, GAME } = G(), M = shore(), L = M.land, gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, seen = [];
    const look = () => {
      GAME.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const at = G().player.position.clone().setY(G().player.position.y + 0.07).project(APT.camera), X = (at.x + 1) / 2 * w, Y = (at.y + 1) / 2 * h, light = (o) => 0.2126 * (px[o] / 255) ** 2.2 + 0.7152 * (px[o + 1] / 255) ** 2.2 + 0.0722 * (px[o + 2] / 255) ** 2.2;
      let ground = 0, n = 0; const bright = []; for (let j = 0; j < h * 0.55; j++) for (let i = 0; i < w; i++) { const d = Math.hypot(i - X, j - Y) / h, l = light((j * w + i) * 4); if (d > 0.2) { ground += l; n++; } else if (d < 0.05) bright.push(l); }
      bright.sort((a, b) => b - a); return [r3(ground / n), r3(bright[(bright.length * 0.3) | 0])];
    };
    const spots = [L.roads[0][30], L.roads[1][40], [L.tops[1].x, L.tops[1].z]];
    for (const p of spots) { stand(...p); step(20); seen.push(look()); }
    M.wake(0, 1); M.wake(1, 1); M.wake(2, 1); for (const p of spots) { stand(...p); step(20); seen.push(look()); } M.sleep(); GAME.render();
    return ok(seen.every(([g, j]) => g > 0.005 && g < 0.33 && j > g * 3), { seen });
  },
});

story('shore/the-scenery-sits-back-from-a-fight', {
  about: "All the shore's scenery sinks a little into its haze (look.css --shore-quiet) and nothing that fights does: behind the same fight, on two grounds, the picture is at least 8% less busy than without it, while the bugs look as they did, and no Elite has it, nor what else here can hurt the jelly: the tide, the thin salt it breaks, the lightning.",
  shore: true, readback: true,
  setup() { fresh({ bubbles: false, lash: false }); },
  play() {
    const { APT, gfx, tpc, player, enemies, batcher, run } = G(), M = shore(), L = M.land, gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, dial = new Set(), seen = [];
    M.root.traverse((o) => { for (const m of [o.material].flat()) if (m?.uniforms?.uHush?.value) dial.add(m.uniforms.uHush); });
    const [quiet] = dial, set = quiet?.value ?? 0, shot = () => { batcher.sync(); gfx.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    if (!quiet) return ok(false, { dial: dial.size });
    for (let i = 0; i < 3; i++) M.wake(i, 1);
    const far = (a, b, k) => Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]);
    const look = (x, z, yaw) => {
      stand(x, z, yaw + Math.PI); player.facing = yaw; tpc.pitch = 0.4; step(20);
      const who = [['roach', -0.45, 0.3], ['ladybug', 0.3, 0.36], ['spider', -0.8, 0.46], ['beetle', 0.6, 0.45]].map(([kind, a, r]) => { const X = x + Math.sin(yaw + a) * r, Z = z + Math.cos(yaw + a) * r; return spawn(kind, V(X, L.at(X, Z) + 0.01, Z), { still: true, hp: 9999 }); });
      step(20); const on = shot(); quiet.value = 0; const off = shot(); for (const e of who) e.root.visible = false; const none = shot(); for (const e of who) e.root.visible = true; quiet.value = set;
      const busy = [0, 0], bug = [0, 0], land = [0, 0];
      for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const k = (j * w + i) * 4, d = far(off, none, k); if (d > 60) { bug[0] += far(on, off, k); bug[1]++; } else if (d < 6) { busy[0] += diff(on, k, k + 4) + diff(on, k, k + w * 4); busy[1] += diff(off, k, k + 4) + diff(off, k, k + w * 4); land[0] += far(on, off, k); land[1]++; } }
      enemies.clear(); seen.push({ less: r3(1 - busy[0] / busy[1]), bug: r3(bug[0] / bug[1]), land: r3(land[0] / land[1]), of: bug[1] });
    };
    const diff = (a, k, q) => Math.abs(a[k] - a[q]) + Math.abs(a[k + 1] - a[q + 1]) + Math.abs(a[k + 2] - a[q + 2]);
    // the Elites draw with the shore's own shaders, so each has the dial, and has it at nothing
    const elites = run.elites.alive.map((e) => [e.kind, e.brain.model.uniforms.uHush?.value]);   // (the plates the Saltwright breaks out of the ground are ground, and look it)
    const dangers = []; M.root.traverse((o) => { if (/^shore (tide|thin salt|bolt)$/.test(o.material?.name)) dangers.push([o.material.name, o.material.uniforms.uHush.value]); });
    for (const kind of ['crystals', 'reef']) { const p = L.places.find((q) => q.kind === kind); look(p.x * 0.72, p.z * 0.72, Math.atan2(p.x, p.z)); }
    return ok(dial.size === 1 && elites.length === 3 && dangers.length === 3 && [...elites, ...dangers].every(([, has]) => has === 0) && seen.every((s) => s.less > 0.08 && s.of > 30 && s.bug < s.land / 2), { set, seen, elites, dangers });
  },
});
story('shore/its-ground-is-photo-scanned', scannedGround('shore', 'shore salt', 1));
story('shore/a-phone-can-draw-it', {
  about: 'From four places, one of them a high ground with the whole shore in view, looking in and looking out, asleep and awake, the shore and what its Elites keep on the ground stay under 160 draws and 400,000 triangles, and nothing is built while it plays, not even as the rivers come down.',
  shore: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, gfx, GAME, tpc } = G(), M = shore(), L = M.land, seen = [], built = () => APT.renderer.info.programs.length;
    stand(2.4, 2.4); step(30); GAME.render(); const first = built();
    const round = () => { for (const [x, z] of [[M.stage.start[0], M.stage.start[2]], L.roads[1][30], L.roads[2][45], [L.tops[0].x * 0.85, L.tops[0].z * 0.85]]) for (const turn of [0, Math.PI]) { stand(x, z, Math.atan2(x, z) + turn); tpc.pitch = 0.45; step(20); GAME.render(); seen.push([gfx.frameInfo.calls, gfx.frameInfo.triangles, M.meadow.drawn]); } };
    round(); for (let i = 0; i < 3; i++) M.wake(i, 0.9); step(60 * 3); round();
    const more = built() - first; M.sleep(); GAME.render();
    return ok(seen.every(([d, t, n]) => d <= 160 && t < 400000 && n > 100) && more === 0, { seen, more });
  },
});
story('shore/a-phone-can-draw-it-with-its-elites', {
  about: 'With the rivers down and all three Elites on their grounds, from ten places and from close by each Elite, looking six ways, the whole picture stays under 160 draws and 520,000 triangles.',
  shore: true,
  setup() { fresh({ bubbles: false, lash: false }); },
  play() {
    const { gfx, tpc, run, GAME } = G(), M = shore(), L = M.land, seen = [], kinds = run.stage.elites.map((e) => e.kind), spots = [[M.stage.start[0], M.stage.start[2]], L.roads[1][30], L.roads[2][45], ...L.tops.map((t) => [t.x * 0.85, t.z * 0.85]), ...L.places.map((p) => [p.x * 0.8, p.z * 0.8])];
    for (let i = 0; i < 3; i++) M.wake(i, 1); step(60);
    const look = (x, z, yaw, at) => { stand(x, z, yaw); tpc.pitch = 0.3; step(3); GAME.render(); seen.push({ draws: gfx.frameInfo.calls, tris: gfx.frameInfo.triangles, at }); };
    for (const [x, z] of spots) for (let k = 0; k < 6; k++) look(x, z, k / 6 * Math.PI * 2, [r3(x), r3(z), k]);
    for (const e of run.elites.alive) for (const d of [0.5, 0.9]) for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + 0.3, x = e.brain.x + Math.sin(a) * d, z = e.brain.z + Math.cos(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) < PLAY) look(x, z, a + Math.PI, [e.kind, d, k]); }
    M.sleep(); const most = seen.reduce((a, b) => b.tris > a.tris ? b : a), draws = Math.max(...seen.map((s) => s.draws));
    return ok(kinds.length === 3 && seen.length > 80 && draws <= 160 && most.tris < 520000, { kinds, draws, most, over400: seen.filter((s) => s.tris > 400000).length, of: seen.length });
  },
});
story('shore/the-camera-stays-out-of-the-ground', cameraOnHills('shore'));
story('shore/harmless-life-is-small', {
  about: 'Nothing harmless can be taken for an enemy: every small creature of the shore is 5 cm long at most, shorter than the smallest bugs. Only two kinds are bigger, and both stand off: the Rosewades, 25 cm high at most, half a metre and more from every road and well off the high grounds; and the Stopped in their blocks, that never move and are on no road.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = shore(), L = M.land, P = G().player.position, part = (k) => M.parts.find((q) => q[k]), box = new THREE.Box3(), size = new THREE.Vector3(), cm = (v) => +(v * 100).toFixed(1), out = {};
    // the longest side of its shape, whichever way it is posed, by the biggest of them
    const C = part('crater').crater, B = part('bones').bones, Q = M.parts.find((q) => q.basins && q.life).life, R = M.parts.find((q) => q.name === 'reef'), A = M.parts.find((q) => q.moths), S = M.parts.find((q) => q.folk), K = part('kin').kin.kin;
    const long = (name, mesh, sizes) => { const g = mesh.geometry; out[name] = cm(Math.max(...sizes) * Math.max(...['position', 'aOpen'].filter((n) => g.attributes[n]).map((n) => { box.setFromBufferAttribute(g.attributes[n]).getSize(size); return Math.max(size.x, size.y, size.z); }))); };
    const by = (list) => list.map((m) => m.size); long('Glasswing', C.wings.mesh, by(C.flock)); long('Lapidary', C.slow.mesh, by(C.herd)); long('Sandhopper', B.hoppers.mesh, by(B.troop)); long('Mole-eel', B.eyes.mesh, [B.eel.size]); for (const [k, list] of [['rimling', Q.rimlings], ['glassfry', Q.fry], ['saltskip', Q.skips]]) long(k, Q.M[k].mesh, by(list));
    long('reef fish', R.fishMesh, R.fish.map((f) => f.long)); long('moth', A.mothMesh, A.moths.map((m) => 0.0125 + 0.004 * m.seed)); long('Shy', S.folk.mesh, by(S.folk.homes)); out.Shellkin = cm(1.06 * Math.max(...K.map((c) => c.S)));      // (1.06: from claw to shell, its legs out)
    const bugs = {}; for (const t of ['roach', 'ants', 'mosquito']) { const e = spawn(t, V(P.x + 0.4, P.y + 0.1, P.z), { still: true }); step(20); box.setFromObject(e.mesh || e.model || e.group || e.root).getSize(size); bugs[t] = cm(Math.max(size.x, size.y, size.z)); G().enemies.clear(); }
    const far = (p, list) => Math.min(...list.flatMap((l) => l.map((q) => Math.hypot(q[0] - p.x, q[1] - p.z)))), F = part('flocks').birds, roads = [...L.roads, L.deepRoot], birds = { many: F.length, high: cm(0.485 * Math.max(...by(F))), road: r3(Math.min(...F.map((a) => far(a.home, roads)))), top: r3(Math.min(...F.map((a) => far(a.home, [L.tops.map((t) => [t.x, t.z])])))) }, blocks = r3(Math.min(...S.stopped.map((b) => far(b, roads) - b.r)));
    const most = Math.max(...Object.values(out)), least = Math.min(...Object.values(bugs)); return ok(Object.keys(out).length === 11 && Object.values(out).every((v) => v > 0.5) && most <= 5 && most < least && birds.many >= 6 && birds.high <= 25 && birds.road > 0.45 && birds.top > 1.1 && blocks > 0.1, { out, bugs, birds, blocks });
  },
});
story('shore/what-stands-there-does-not-pull-the-camera-in', {
  about: 'With a dead tree, coral or a crystal between the jelly and the camera, the camera stays as far off as it was: what is in the way thins out instead.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = shore(), L = M.land, { tpc } = G(), part = (k) => M.parts.find((q) => q[k]), far = {}, was = tpc.pitch;
    // from all round each, with it right behind the jelly: on how many sides the camera is as far off as it was (the ground is in the way on some)
    const behind = (kind, list) => { let n = 0, all = 0; for (const p of list) for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, d = p.r + 0.14, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) > 3.3) continue; tp(x, L.at(x, z) + 0.01, z, Math.atan2(p.x - x, p.z - z)); tpc.pitch = 0.3; step(40); all++; n += tpc.camera.position.distanceTo(tpc.focus) > 0.95 * tpc.distance; } far[kind] = r3(n / all); };
    const tallest = (list) => list.sort((a, b) => b.tall - a.tall).slice(0, 3);
    behind('tree', tallest(part('trees').trees.map((t) => ({ x: t.x, z: t.z, r: t.thick, tall: t.tall }))));
    behind('coral', tallest(M.parts.find((q) => q.name === 'reef').items.filter((i) => i.r < 0.2).map((i) => ({ x: i.x, z: i.z, r: i.r, tall: i.tall }))));
    behind('crystal', tallest(part('crater').crater.list.filter((k) => k.great).map((k) => ({ x: k.x, z: k.z, r: k.rx, tall: k.d[1] * k.long }))));
    tpc.pitch = was;
    return ok(Object.values(far).every((v) => v > 0.8), { far });
  },
});

story('shore/wasps-nest-in-the-dead-trees', {
  about: 'As in the bedroom, two Wasp nests are there from 1:30, at act 3\'s Health, on two different dead trees that never fall: against the wood, clear of everything else, off the Stillclaw\'s hill, and in a clear line from the ground beside them. Wasps come out of them.',
  shore: true,
  setup() { fresh({ waves: true, bubbles: false, lash: false, elites: false }); },
  play() {
    const { run, enemies, world } = G(), { land, parts } = shore(), { trees } = parts.find((p) => p.trees), r = CONTENT.enemies.nest.r, W = NEST.width * r, H = NEST.height * r, bad = [], all = run.nestSpots(run.stage.nests);
    const cast = (from, dir, far) => { world._focusAge = Infinity; world.focus(from, 0); return world.cast(from, dir.clone().normalize(), far); };
    for (const s of all) {
      const M = nestMiddle(s, r), out = V(s.out[0], 0, s.out[1]), side = V(-s.out[1], 0, s.out[0]), tree = trees.find((t) => Math.hypot(t.x - s.at[0], t.z - s.at[2]) < t.tall && t.bones.some((b) => Math.hypot(t.x + b.x - s.at[0], t.y + b.y - s.at[1], t.z + b.z - s.at[2]) < b.r + 0.002));
      const clear = [out, side, side.clone().negate()].every((d) => !cast(M, d, W * 0.9)), under = M.y - H / 2 - land.at(M.x, M.z), by = M.clone().addScaledVector(out, W + 0.15); by.y = land.at(by.x, by.z) + 0.045;
      const seen = !cast(by, M.clone().sub(by), by.distanceTo(M) - W);
      if (!tree || tree.falls.length || !clear || under < 0.03 || !seen || Math.hypot(M.x, M.z) < 1.15) bad.push({ at: s.at.map(r3), tree: tree?.way, clear, under: r3(under), seen });
    }
    const nests = () => enemies.list.filter((e) => e.type === 'nest' && !e.dead); run.t = 89.5; step(6); const before = nests().length; step(40); const hung = nests(), spots = new Set(hung.map((e) => e.spot)).size;
    step(60 * 5); const wasps = enemies.list.filter((e) => e.type === 'wasp' && !e.dead).length;
    return ok(all.length >= 2 && !bad.length && before === 0 && hung.length === 2 && spots === 2 && hung.every((e) => e.maxHp === CONTENT.enemies.nest.hp * 3) && wasps >= 2, { spots: all.length, bad, before, hung: hung.map((e) => e.maxHp), wasps });
  },
});

story('shore/soft-lights-draw-no-square', softLights('shore', 'shore bolt'));
story('shore/its-colours-sit-back-from-a-fight', calmScenery('shore', [[2.15, 1.47, 0.6], [-2.35, 1.11, 2.7]]));
