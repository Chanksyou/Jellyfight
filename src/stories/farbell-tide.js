// Stories: how the sea goes out for the Farbell's fight, what is left to fight on, and how all of it comes back (src/farbell-tide.js), on coast number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { G, V, bellFight, fresh, ok, step, story, tp } from './kit.js';
import { ARENA } from '../farbell-tide.js';
import { HALF, PLAY } from '../jungle-land.js';

const { hypot, abs, max, min, sin, cos, atan2, PI } = Math, round = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const tideStory = (name, about, play, more = {}) => story('coast/farbell-' + name, { about, coast: true, setup() {}, play, ...more });
const coast = () => G().APT.jungle, run_ = (secs, fps, each) => { for (let i = 0, n = Math.round(secs * fps); i < n; i++) { G().GAME.step(1 / fps); if (each?.(i / fps) === true) return i / fps; } return secs; };
// a night `s` seconds before its end, the jelly at (x, z)
const eve = (s, x, z) => { fresh({ bubbles: false, lash: false, elites: false }); const { run, GAME, player } = G(), M = coast(); tp(x, M.land.at(x, z) + 0.01, z); GAME.step(1 / 60); run.t = run.duration - s; return { run, M, T: M.tide, P: player.position }; };
// what of the coast the tide moves
const asItIs = () => {
  const M = coast(), { land, uniforms: U, swell } = M, T = M.tide, sum = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s = (s * 31 + Math.round(a[i] * 1e4)) % 1e9; return s; }, pic = U.uLand.value.image.data;
  const ground = M.root.children.filter((m) => m.name === 'jungle ground');
  return { land: sum(land.H), picture: sum(pic), wrong: land.H.reduce((n, y, k) => n + (pic[k * 2] !== THREE.DataUtils.toHalfFloat(y)), 0), drawn: sum(U.uDrawn.value.image.data), ground: sum(ground.flatMap((m) => [...m.geometry.attributes.position.array])), normals: sum(ground.flatMap((m) => [...m.geometry.attributes.normal.array])),
    solids: sum(M.solids.flatMap((m) => [...m.geometry.attributes.position.array])), crawl: sum(M.crawl.over), held: !!M.hazards.held, long: swell.uniforms.uLong.value.toArray().join(), reach: T.u.uReach.value, seen: M.root.children.map((o) => +o.visible).join(''), order: M.sea.ocean.renderOrder, well: [U.uWell.value, U.uWellUp.value].join(), hush: T.hush };
};

for (const [name, fps, at] of [['a-high-ground', 60, (L) => [L.tops[0].x, L.tops[0].z]], ['the-second-high-ground', 30, (L) => [L.tops[1].x, L.tops[1].z]], ['the-third-high-ground', 24, (L) => [L.tops[2].x, L.tops[2].z]], ['the-shelf', 60, (L) => [L.shelf.x, L.shelf.z]], ['the-seas-edge', 30, (L) => [L.sun.x * 3.1, L.sun.z * 3.1]], ['the-flat', 60, () => [0.7, 0.9]]])
  tideStory('comes-from-' + name, `At the night's end the last of the water takes the jelly from ${name.replaceAll('-', ' ').replace('seas', "sea's")} to the flat (at ${fps} frames a second): never through anything, never under the ground or off the coast, no jump, and it is let go again in about 3 s.`, () => {
    const L = coast().land, [x, z] = at(L), { run, M, T, P } = eve(0.001, x, z), from = P.clone(), was = P.clone(), way = [], q = V(0, 0, 0), wide = G().player.cfg.radius; let first = -1, fast = 0, under = 9, off = 0;
    const secs = run_(6, fps, (t) => { if (run.phase === 'intro' && first < 0) first = t; if (first >= 0) fast = max(fast, P.distanceTo(was) * fps); was.copy(P); under = min(under, P.y - M.land.at(P.x, P.z)); off = max(off, abs(P.x), abs(P.z)); if (first >= 0 && P.distanceTo(from) > 0.15) way.push(P.clone()); return run.phase === 'boss' && !!run.boss; });
    const out = { took: secs - first, fast, under, off, moved: P.distanceTo(from), drift: hypot(P.x - from.x, P.z - from.z), r: hypot(P.x, P.z) }, home = hypot(x, z) < ARENA; run_(0.5, fps); out.stands = P.y - T.y; out.phase = run.phase;
    fresh({ bubbles: false, lash: false, elites: false }); let clear = 9; for (const p of way) if (hypot(p.x, p.z) > 2.6) for (const m of M.solids) { if (m.name === 'coast edge') continue; const h = m.geometry.boundsTree?.closestPointToPoint(q.copy(p).setY(p.y + 0.05)); if (h) clear = min(clear, h.distance); } out.clear = clear;      // (against the rocks as they stood before they went under)
    return ok(out.phase === 'boss' && out.took > 2.5 && out.took < 3.5 && fast < 4.8 && under > -0.02 && out.clear > wide && off < PLAY && out.r < ARENA && (!home || out.drift < 0.2) && abs(out.stands) < 0.02, round(out));
  });

tideStory('sea-goes-first', "In the night's last seconds the sea draws off and the sound goes with it, no hazard starts, and the jelly still does as it likes until the night's end.", () => {
  const { run, M, T } = eve(14, 0.9, 0.9), { input, player } = G(), long = M.swell.uniforms.uLong.value, out = { before: [T.hush, long.y] }; let set = 0, kept = 0; run_(13, 30, () => { set = max(set, run.phase === 'explore' ? long.x : -99); if (run.phase !== 'explore') kept++; });
  out.set = set; out.hush = [T.hush, run.hushed]; out.held = !!M.hazards.held; const x = player.position.clone(); input.keys = new Set(['KeyW']); run_(0.5, 60); input.keys = new Set(); out.walks = player.position.distanceTo(x); out.phase = run.phase;
  return ok(!out.before[0] && out.before[1] !== 1 && out.hush.every(Boolean) && out.held && out.walks > 0.1 && !kept && out.phase === 'explore', round(out));
});

tideStory('floor-is-level', 'All of the arena is one level, stood on and seen: across the Well too, with nothing solid in it, nothing for a bug to climb, and nothing left standing.', () => {
  const B = bellFight(), M = coast(), T = B.tide, { world, player } = G(), out = { rough: 0, picture: 0, drawn: 0, solid: 0, crawl: 0, stands: 0 }, half = THREE.DataUtils.fromHalfFloat, pic = M.uniforms.uLand.value.image.data, D = M.uniforms.uDrawn.value.image.data, N = Math.sqrt(D.length); B.pick = () => 'rest';
  for (let k = 0; k < N * N; k++) { const x = (k % N + 0.5) / N * 2 * HALF - HALF, z = (Math.floor(k / N) + 0.5) / N * 2 * HALF - HALF; if (hypot(x, z) > 2.5) continue; out.rough = max(out.rough, abs(M.land.at(x, z) - T.y)); out.picture = max(out.picture, abs(half(pic[k * 2]) - T.y)); out.drawn = max(out.drawn, abs(D[k] - T.y)); }
  for (const m of M.solids) { if (m.name === 'coast edge') continue; const p = m.geometry.attributes.position; for (let v = 0; v < p.count; v++) if (hypot(p.getX(v), p.getZ(v)) < 2.5 && p.getY(v) > T.y - 1) out.solid++; }
  const C = M.crawl, s = 2 * C.half / (C.n - 1); for (let j = 0; j < C.n; j++) for (let i = 0; i < C.n; i++) if (hypot(i * s - C.half, j * s - C.half) < 2.4 && C.over[j * C.n + i]) out.crawl++;
  for (const [r, n] of [[0, 1], [0.3, 4], [1.0, 6], [1.7, 8]]) for (let i = 0; i < n; i++) { const a = i / n * 2 * PI; tp(sin(a) * r, T.y + 0.05, cos(a) * r); step(25); out.stands = max(out.stands, abs(player.position.y - T.y)); }
  return ok(out.rough < 1e-4 && out.picture < 1e-3 && out.drawn < 1e-4 && !out.solid && !out.crawl && out.stands < 0.012, round(out));
});

tideStory('a-new-night-has-the-sea-back', 'After the arrival, the fight and the sea coming home, a new night has the coast exactly as it was: what is stood on, what is seen, what is solid, its hazards and its sea. And a night left in the middle of the arrival too.', () => {
  const begin = () => { fresh({ bubbles: false, lash: false, elites: false }); G().GAME.step(1 / 60); G().GAME.render(); return asItIs(); }, was = begin(), differ = (a) => Object.keys(was).filter((k) => was[k] !== a[k]), out = {};
  const B = bellFight(); step(10); G().GAME.render(); out.moved = differ(asItIs()); for (let i = 1; i <= 60; i++) { B.tide.back(i / 60); step(1); } out.home = differ(asItIs()); out.after = differ(begin());
  const E = eve(0.001, 2.2, 2.2); run_(1.6, 30); out.mid = [E.run.phase, differ(asItIs()).length]; out.again = differ(begin()); const F = eve(4, 1, 1); run_(1, 30); out.left = differ(begin()); void F;
  return ok(!was.wrong && ['land', 'picture', 'drawn', 'ground', 'solids', 'crawl', 'reach', 'seen'].every((k) => out.moved.includes(k)) && !out.after.length && out.mid[0] === 'intro' && out.mid[1] > 5 && !out.again.length && !out.left.length, out);
});

tideStory('sea-comes-home', 'At the end the walls go down and the sea comes in again while the jelly stands where it is: beyond the arena the land is as it was, and under the jelly nothing moves.', () => {
  const B = bellFight(), M = coast(), T = B.tide, P = G().player.position, y = P.y; let sank = 0, up = 0; for (let i = 1; i <= 90; i++) { T.back(i / 90); up = max(...T.u.uTall.value.toArray()); G().GAME.step(1 / 30); sank = max(sank, abs(P.y - y)); }
  let off = 0; for (let k = 0; k < T.was.length; k++) if (T.r[k] > ARENA + 0.65) off = max(off, abs(M.land.H[k] - T.was[k])); return ok(sank < 0.02 && up < 1e-6 && off < 1e-6 && M.sea.mesh.visible, round({ sank, up, off, sea: M.sea.mesh.visible }));
});

tideStory('walks-in', 'It gets up from among the lights out toward the dawn and has walked in after 4 s, to half a metre beyond the Well, over open floor all the way and without a jump; and its likeness is there first, and far too big.', () => {
  const B = bellFight(), T = B.tide, S = T.soldier, P = G().player.position; let last = null, fast = 0, shut = 0, big = 0, bigAt = 0, came = false; const start = V(0, 0, 0);
  for (let i = 0; i <= 240; i++) { const t = i / 60; came = T.walkIn(t); if (!i) start.copy(S.at); if (last) fast = max(fast, S.at.distanceTo(last) * 60); last = S.at.clone(); if (!T.open(S.at.x, S.at.z) && hypot(S.at.x, S.at.z) > 2.5) shut++; if (S.likeness.show * S.likeness.size > big + 1e-3) { big = S.likeness.show * S.likeness.size; bigAt = t; } }
  const out = { from: hypot(start.x, start.z), end: hypot(S.at.x, S.at.z), fast, shut, big, bigAt, came, gap: S.at.distanceTo(P), toDawn: start.x * T.toDawn.x + start.z * T.toDawn.z };
  return ok(out.from > 2 && out.toDawn > 1.5 && out.end > 0.6 && out.end < 1.75 && fast < 2.5 && !shut && big > 5 && bigAt < 3 && came, round(out));
});

tideStory('costs-on-a-phone', 'The arena, seen all round with its walls standing, running in and lying over the flat, stays under 160 draws and 330,000 triangles, and nothing is built for it once the game has loaded.', () => {
  const { APT, gfx, GAME, tpc } = G(), built = () => APT.renderer.info.programs.length; fresh({ bubbles: false, lash: false, elites: false }); GAME.render(); const was = built(), B = bellFight(), T = B.tide, seen = []; B.pick = () => 'rest'; const upd = T.update; let near = 0;
  T.update = function (dt) { upd.call(T, dt); for (const i of [0, 1, 2, 3]) if (i !== T.landSide) T.wall(i, near, 1, 0); }; for (const k of [0, 0.6, 1]) { near = k; for (let i = 0; i < 6; i++) { tpc.yaw = i / 6 * 2 * PI; step(4); GAME.render(); seen.push([gfx.frameInfo.calls, gfx.frameInfo.triangles]); } } delete T.update;
  const calls = max(...seen.map((s) => s[0])), tris = max(...seen.map((s) => s[1])), now = built(); return ok(calls < 160 && tris < 330000 && now === was, { calls, tris, was, now });
});

tideStory('every-shader-builds', 'Every shader of the arrival and the arena builds: one that does not is only not drawn, and nothing else says so.', () => {
  const { APT, GAME } = G(), gl = APT.renderer.getContext(), { T } = eve(0.001, 2.4, 2.0); run_(1.2, 30); GAME.render(); run_(3.5, 30); GAME.render(); T.wall(T.landSide ^ 1, 0.7, 1, 0); GAME.render();
  const all = APT.renderer.info.programs, mine = all.filter((p) => p.name.startsWith('the Farbell')).map((p) => p.name), bad = all.filter((p) => !gl.getProgramParameter(p.program, gl.LINK_STATUS)).map((p) => p.name + ' ' + (gl.getShaderInfoLog(p.fragmentShader) || gl.getShaderInfoLog(p.vertexShader) || '').slice(0, 200)); return ok(!bad.length && new Set(mine).size >= 5, { bad, mine });
}, { readback: true });
