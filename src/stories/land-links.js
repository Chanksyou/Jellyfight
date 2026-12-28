// Stories: what the new world's lands have in common: the Elderbell's root through those after the jungle (src/elder-root.js), and each one's own sign that the night is
// going, in place of the hour (`signs` on its stage; run.js). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, step, story, stub } from './kit.js';
import { bus } from '../events.js';
import { ElderRoot } from '../elder-root.js';
import { BEAT, FAST } from '../jungle-elder.js';
import { LOOK } from '../look.js';
import { HALF, PLAY, makeLand } from '../jungle-land.js';
import { Leaving } from '../jungle-leaving.js';
import { MireLeaving } from '../mire-leaving.js';
import { ShoreLeaving } from '../shore-leaving.js';
import { makeMire } from '../mire-land.js';
import { makeShore } from '../shore-land.js';
import { runs } from '../mire-underbell.js';
import { juice } from '../juice.js';
import { EVOLUTIONS } from '../stats.js';

const r2 = (v) => +v.toFixed(2), land = () => G().APT.jungle;
const rootOf = () => { const M = land(); return M.elder || M.parts.map((p) => p.elder || p).find((p) => p instanceof ElderRoot); };
const LANDS = [['mire', 'the bog'], ['shore', 'the shore'], ['coast', 'the coast']];

for (const [key, name] of LANDS) story(`land-links/the-root-comes-through-${key}`, {
  about: `In ${name} the Elderbell's root is lit a little way from where the player starts. Each Elite beaten sends a pulse down it, and once that has come to where the light ended, a third more of the rest is lit; with all three it is lit to its end. A run picked up part way has it lit already, and a new night takes it back.`,
  [key]: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), M = land(), R = rootOf(), kinds = M.stage.elites, seen = [];
    M.stage.regrow(new Set()); step(2); seen.push(R.lit / R.long);
    const first = R.lit; let waits = 0;
    R.wake(0); waits = step(60 * 5, () => R.lit > first + 0.001) / 60; step(60 * 12); seen.push(R.lit / R.long);
    R.wake(1); step(60 * 12); R.wake(2); step(60 * 12); seen.push(R.lit / R.long);
    M.stage.regrow(new Set(kinds.slice(0, 2).map((e) => e.kind))); const picked = Math.abs(R.lit - R.reach) < 1e-6 && R.lit < R.long && R.lit > first + 0.1, quiet = R.since > 9;
    step(2); run.t = 9; step(2); run.t = 0; step(2); const again = Math.abs(R.lit - first) < 1e-6;
    return ok(seen[0] > 0.1 && seen[0] < seen[1] && seen[1] < 0.95 && Math.abs(seen[2] - 1) < 1e-6 && Math.abs(waits - first / FAST) < 0.1 && picked && quiet && again && R.beat < BEAT, { seen: seen.map(r2), waits: r2(waits), picked, quiet, again });
  },
});

story('land-links/an-elite-beaten-in-the-bog-lights-the-root', {
  about: 'The bog has no waking of its own, so its root listens for its Elites itself: one beaten there lights it.',
  mire: true,
  setup() { fresh(); },
  play() {
    const { run } = G(); step(2); const R = rootOf(), before = R.reach, e = run.elites.alive.find((x) => x.spec?.top >= 0);
    e.hp = 0; e.dead = true; bus.emit('elite_defeated', { elite: e }); step(30);
    return ok(e && R.reach > before && R.freed[e.spec.top], { kind: e?.kind, before: r2(before), reach: r2(R.reach) });
  },
});

for (const [key, name] of LANDS.filter(([k]) => k !== 'shore')) story(`land-links/the-root-lies-on-the-ground-of-${key}`, {
  about: `In ${name} the root is one draw under 14,000 triangles that nothing stops at and that casts no shadow. It comes in over the edge of the land, lies on the ground wherever the jelly can go, and ends near the middle.`,
  [key]: true,
  setup() { fresh({ elites: false }); },
  play() {
    const R = rootOf(), { at } = land().land, P = R.mesh.geometry.attributes.position, out = []; let high = -9, near = 9, far = 0;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), d = Math.max(Math.abs(x), Math.abs(z)); if (d > HALF) out.push(i); if (d < PLAY) high = Math.max(high, P.getY(i) - at(x, z)); near = Math.min(near, Math.hypot(x, z)); far = Math.max(far, d); }
    const tris = R.mesh.geometry.index.count / 3;
    return ok(tris < 14000 && !R.mesh.castShadow && R.mesh.userData.noCollide && high < 0.06 && near < 1.3 && far > HALF - 0.12, { tris, high: r2(high), near: r2(near), far: r2(far), past: out.length });
  },
});

story('land-links/the-root-gets-weaker-the-further-it-goes', {
  about: 'The Elderbell\'s root is brightest in the bog, weaker on the shore and weakest on the coast.',
  setup() { fresh(); },
  play() { const b = LANDS.map(([k]) => LOOK.num(`elder-root-${k}`, 0)); return ok(b[0] > b[1] && b[1] > b[2] && b[2] > 0, { b }); },
});

const SIGNS = { jungle: ['Moon high', 'Moon down'], mire: ['Mist thick', 'Mist gone up'], shore: ['Stars bright', 'First light'], coast: ['High tide', 'The sea gone out'] };
for (const [key, [first, last]] of Object.entries(SIGNS)) story(`land-links/the-night-goes-in-${key}`, {
  about: `The screen has no hour here but this land's own sign of the night going, from "${first}" on, six in all and each a word or four. The last is for once the Boss is up.`,
  [key]: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { run, hud } = G(), read = (c) => hud.el.querySelector(c).textContent, seen = [];
    for (let i = 0; i <= 50; i++) { run.t = run.duration * Math.min(0.999, i / 50); run.refreshHud(); const s = read('.stage').split(' · ')[0]; if (s !== seen.at(-1)) seen.push(s); }
    const { signs } = run.stage, timer = read('.clock');
    return ok(seen.length === 5 && seen.join() === signs.slice(0, 5).join() && seen[0] === first && signs[5] === last && signs.every((s) => s.length <= 20 && !/\d/.test(s)) && /^Boss in 0:0/.test(timer), { seen, timer });
  },
});

// a Boss beaten this moment, and nothing else of the fight
const leave = (way) => { const { run, player } = G(), P = player.position; let dark = 0, over = 0; run.phase = 'boss'; run.boss = { pos: P, position: P, hp: 0, maxHp: 1, center: () => P.clone(), update() {}, dispose() {}, over() { over++; run.phase = 'won'; } }; run.boss.cut = way.begin(player, () => dark++); return { get dark() { return dark; }, get over() { return over; } }; };

story('land-links/the-jelly-leaves-the-jungle-by-its-river', {
  about: 'The way out of the jungle: the jelly rides the river down, never jumping and never up, goes over the fall and ends at its foot. The camera is never under the ground. The screen is told to go dark once, before the end, and the run goes on once. It takes under 6 s; a press hurries it.',
  jungle: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { player, run, APT } = G(), J = land(), way = J.stage.leaving, P = player.position, was = V(0, 0, 0), play = (hurry) => {
      const T = leave(way), y0 = P.y; let far = 0, up = 0, low = 9, secs = 0; was.copy(P); if (hurry) way.hurried = true;
      while (!T.over && secs < 20) { step(1); secs += 1 / 60; far = Math.max(far, P.distanceTo(was)); up = Math.max(up, P.y - was.y); was.copy(P); const c = APT.camera.position; low = Math.min(low, c.y - J.ground(c.x, c.z)); }
      step(10); return { secs, far, up, low, fell: y0 - P.y, dark: T.dark, over: T.over, cut: run.boss.cut };
    }, a = play(false), b = play(true);
    return ok(way.fall && a.secs > 3 && a.secs < 6 && b.secs < a.secs / 1.5 && [a, b].every((q) => q.dark === 1 && q.over === 1 && !q.cut && q.fell > 0.3 && q.low > 0.03) && a.far < 0.06 && a.up < 0.01 && Math.abs(P.y - way.fall.foot) < 0.05, { a: { ...a, cut: !!a.cut }, b: { ...b, cut: !!b.cut } });
  },
});

story('land-links/leaving-waits-for-the-menu-and-shows-no-play', {
  about: 'With the pause menu open the way out stands still, and a press there does not hurry it. Hurried, the screen still has over half a second to go dark in before play could show. An evolution picked in the dark is seen: the dark lifts for it and comes back.',
  jungle: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), way = land().stage.leaving, T = leave(way); step(30); const t = way.t; const cover = document.getElementById('g-over'); cover.hidden = false; step(20); const held = way.t === t && !way.moves; cover.hidden = true;
    way.hurried = true; step(600, () => T.dark); let n = 0; while (!T.over && n++ < 200) step(1);
    const F = run.fade.style; let seen = ''; run.phase = 'metamorph'; F.opacity = 1; stub(run.evolutionReveal, 'begin', (e, b, then) => { seen = F.opacity; then(); }); run.evolve(EVOLUTIONS[0], () => {}); const back = F.opacity; F.opacity = 0;
    return ok(held && n >= 30 && seen === '0' && back === '1', { held, n, seen, back });
  },
});

story('land-links/the-jelly-leaves-any-jungle', {
  about: 'Ten other jungles: each has a river to leave by, and nearly all of them a fall to go over.',
  jungle: true,
  setup() { fresh({ elites: false }); },
  play() {
    let falls = 0; const bad = [];
    for (let s = 20; s < 30; s++) { const L = makeLand(s), way = new Leaving({ land: L }), a = way.along(way.lip - 1.7, {}).y, b = way.along(way.lip, {}).y; falls += !!way.fall; if (!(way.lip > 1.8) || !(a >= b)) bad.push([s, way.lip]); }
    return ok(!bad.length && falls >= 7, { falls, bad });
  },
});

// a way out played through: how long it took, the furthest the jelly went in one step, how low the camera came over the ground, and what `each` step adds
const wayOut = (way, hurry, each = () => {}) => {
  const { player, run, APT } = G(), L = land().land, P = player.position, T = leave(way), was = V(P.x, P.y, P.z); let far = 0, low = 9, secs = 0; if (hurry) way.hurried = true;
  while (!T.over && secs < 20) { step(1); secs += 1 / 60; far = Math.max(far, P.distanceTo(was)); was.copy(P); const c = APT.camera.position; low = Math.min(low, c.y - L.at(c.x, c.z)); if (!T.over) each(P); }
  step(10); return { secs: r2(secs), far: r2(far), low: r2(low), dark: T.dark, over: T.over, cut: !!run.boss.cut };
};
const wentWell = (a, b) => a.secs > 3 && a.secs < 6.5 && b.secs < a.secs / 1.5 && [a, b].every((q) => q.dark === 1 && q.over === 1 && !q.cut && q.low > 0.03) && a.far < 0.06;

story('land-links/the-jelly-leaves-the-bog-by-the-root', {
  about: 'The way out of the bog: light goes out along the root that lies away from the jungle, before the jelly all the way, and the jelly goes with it, over the bank and out of the bog, never under the ground. It takes under 6.5 s; a press hurries it; the light is out after it.',
  mire: true,
  setup() { fresh({ elites: false }); },
  play() {
    const M = land(), way = M.stage.leaving, out = M.bell.uniforms.uOut.value; let under = 9, light = 9, high = 0;
    const a = wayOut(way, false, (P) => { under = Math.min(under, P.y - M.land.at(P.x, P.z)); light = Math.min(light, out.y - way.gone(way.t)); high = Math.max(high, P.y); }), P = G().player.position, gone = Math.max(Math.abs(P.x), Math.abs(P.z)), away = P.x * M.land.home.sx < 0 && P.z * M.land.home.sz < 0, b = wayOut(way, true);
    return ok(wentWell(a, b) && under > 0 && light > 0.2 && gone > PLAY + 0.1 && away && out.x < -1, { a, b, under, light, high, gone });
  },
});

story('land-links/the-jelly-leaves-the-shore-after-the-crab', {
  about: 'The way out of the shore: the small crab goes before the jelly and never back toward it, the tide comes in to meet them, and both end in it. It takes under 6.5 s; a press hurries it; no shader is built for it, and the tide and the crab are gone after it.',
  shore: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, GAME, player } = G(), S = land(), way = S.stage.leaving, crab = S.rise.crab, P = player.position; GAME.render(); const programs = new Set(APT.renderer.info.programs); let near = 9, wet = 0, first = null;
    const a = wayOut(way, false, () => { first ??= way.wet(P); if (way.t < way.ride) near = Math.min(near, Math.hypot(crab.small.at.x - P.x, crab.small.at.z - P.z)); wet = way.level(P.x, P.z) - P.y; if (Math.abs(way.t - 3) < 0.01) GAME.render(); }), b = wayOut(way, true);
    const built = APT.renderer.info.programs.filter((p) => !programs.has(p)).length;
    return ok(wentWell(a, b) && !first && near > 0.25 && wet > 0.03 && !way.sheet.visible && !crab.small.holder.visible && !built, { a, b, first, near: r2(near), wet: r2(wet), built });
  },
});

// how far (degrees) the camera's turn from one frame to the next ever differs from the turn before it
const jerk = (way, hz) => {
  const { GAME, APT } = G(), f = V(0, 0, 0), T = leave(way); let was = null, turn = null, most = 0, n = 0;
  while (!T.over && n++ < hz * 10) { GAME.step(1 / hz); if (T.over) break; APT.camera.getWorldDirection(f); const yaw = Math.atan2(f.x, f.z), go = was === null ? null : Math.atan2(Math.sin(yaw - was), Math.cos(yaw - was)); if (turn !== null) most = Math.max(most, Math.abs(go - turn)); was = yaw; turn = go; }
  return r2(most * 180 / Math.PI);
};
for (const [key, name] of [['jungle', 'the jungle'], ['mire', 'the bog'], ['shore', 'the shore']]) story(`land-links/the-camera-turns-smoothly-out-of-${key}`, {
  about: `On the way out of ${name} the camera's turn never changes by more than a quarter of a degree from one frame to the next, on a 60 Hz screen or a 144 Hz one: it follows the bends without jerks.`,
  [key]: true,
  setup() { fresh({ elites: false }); },
  play() { const way = land().stage.leaving, at60 = jerk(way, 60), at144 = jerk(way, 144); return ok(at60 < 0.25 && at144 < 0.25, { at60, at144 }); },
});

story('land-links/the-jelly-leaves-any-bog-and-any-shore', {
  about: 'Eight other bogs and eight other shores: the way out of each is there, without a jump in it, and never under the ground. The tide never hangs in the air: nowhere more than 13 cm over the salt under it.',
  mire: true,
  setup() { fresh({ elites: false }); },
  play() {
    const bad = []; for (let s = 20; s < 28; s++) for (const [what, way] of [['bog', () => { const L = makeMire(s); return new MireLeaving({ land: L, bell: { lines: runs(L) } }); }], ['shore', () => new ShoreLeaving({ land: makeShore(s) })]]) {
      const w = way(), L = w.world.land; let jump = 0, under = 9; w.line.forEach((p, i) => { if (i) jump = Math.max(jump, Math.abs(p.y - w.line[i - 1].y)); under = Math.min(under, p.y - L.at(p.x, p.z)); });
      let hangs = 0; if (what === 'shore') { w.ride = w.secs[0]; const A = w.shape.attributes.position, I = w.shape.index.array; for (const t of [0, 3, 5.4]) { w.flows(t); for (let i = 0; i < I.length; i += 3) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { x += A.getX(I[i + k]) / 3; y += A.getY(I[i + k]) / 3; z += A.getZ(I[i + k]) / 3; } hangs = Math.max(hangs, y - L.at(x, z)); } } }
      if (!(hangs < 0.13 && jump < 0.05 && under > 0 && w.lip > (what === 'bog' ? w.long : 1) && w.line.at(-1).s - w.lip > 0.6 * (what === 'bog' ? 2 : 1))) bad.push([what, s, r2(jump), r2(under), r2(w.lip), w.clear, r2(hangs)]);
    }
    return ok(!bad.length, { bad });
  },
});

story('land-links/the-jelly-leaves-with-effects-reduced', {
  about: 'With effects reduced the camera stands still at the lip while the jelly goes over.',
  jungle: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), was = juice.calm; juice.calm = true;
    const T = leave(land().stage.leaving); step(1); const eye = APT.camera.position.clone(); let moved = 0, n = 1; while (!T.over && n++ < 400) { step(1); if (!T.over) moved = Math.max(moved, APT.camera.position.distanceTo(eye)); }
    juice.calm = was; return ok(moved < 0.005 && T.over === 1 && n < 60 * 4, { moved: r2(moved), n });
  },
});
