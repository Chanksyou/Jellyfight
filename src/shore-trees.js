// The Paleshore's dead trees, and the Elderbell's deep root crusted over with salt.
//
// The trees died when the river was cut off, ages ago, and nothing here rots, so they are still standing: bone and ash, thick in the trunk and
// flung wide in a few bare arms, their feet cased in salt. There are seven builds (WAYS), and each tree is grown out of its own by itself, so no two are alike;
// salt hangs from the arms of some in icicles, and old river weed in rags from others.
// They stand in loose groups with empty salt between (`placeTrees`): by the dry channels, by the big pools, in the film round the rim of the mirror
// ground, and one on the way in, against the moon.
//
// When the river comes to a tree by its bed the tree lets go at last: it creaks, leans, comes down with all its weight and lies there (`tick`), and small
// things come up along it. They fall one after another, never on the jelly, and hurt no one. A new night stands them up again.
//
// Drawing: one mesh for all the trees and one for their likenesses in still water (shore-mirror.js); a tree's fall is worked out in the vertex shader
// (`stood`) from four numbers. Only the trees in view are in it, and one whose nearest twig is far off has fewer sides (`look`). Their shadows are the same shapes laid on the ground along the moon's light, drawn from above into a picture of their own that
// the salt reads (shore-salt.js `uTrees`), and only while a tree moves: as shapes in the world their arms, crossing one another, would be dark twice over.
//
// The deep root (`buildRoot`) runs from the bog's corner to the hill in low arcs, up out of the salt and down into it again. It is walked over, by jelly and bugs.
import * as THREE from 'three';
import { bus } from './events.js';
import { LOOK } from './look.js';
import { HALF, PLAY, noise, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { livingMesh, mix, ring, stem } from './jungle-plants.js';
import { upload } from './batch.js';
import { CLEAR } from './mire-wood.js';
import { ElderRoot, ROOT, brightIn } from './elder-root.js';
import { SKY } from './shore-horizon.js';
import { LIKENESS, LIKENESS_FRAGMENT, LIKENESS_VERTEX } from './shore-mirror.js';
import { MIRROR } from './shore-salt.js';
import { suitShore } from './shore-plants.js';

const TAU = Math.PI * 2, UP = Math.PI / 2, _v = new THREE.Vector3(), _p = [0, 0, 0, 0];
const MOST = 20;                         // trees the shaders have room for
export const NEAR = 0.9;                 // m: a tree this close to a channel's bed falls once the river has come
export const RING = 0.75;                // m round the middle of a high ground: an Elite's fighting ground, and nothing stands or falls there
export const ROOM = 0.25;                // m either side of a road
const GO = 1.75, LET = 0.03;             // how fast a leaning tree goes over (1/s), and how far off straight it is when it lets go (radians)

// tall, thick: from, to (m): how high it stands, and half how thick its trunk is
const WAYS = {
  parasol: { tall: [0.62, 1.05], thick: [0.045, 0.058] },   // a bare trunk, then every arm at once, flung out flat
  twin: { tall: [0.58, 0.98], thick: [0.042, 0.054] },     // two stems from one foot, leaning away from each other
  reach: { tall: [0.5, 0.8], thick: [0.042, 0.055] },    // the wind had it: bowed over, its arms all on one side
  claw: { tall: [0.46, 0.72], thick: [0.054, 0.07] },        // short and fat, its arms going out and then straight up
  spar: { tall: [0.95, 1.4], thick: [0.034, 0.045] },       // tall, and all but bare
  crown: { tall: [1.2, 1.5], thick: [0.068, 0.084] },      // the old ones: thick as a barrel, forked low, great arms flung out wide on every side
  stub: { tall: [0.38, 0.52], thick: [0.05, 0.066] },       // broken off long ago, one arm left
};

// --- where they stand ----------------------------------------------------------------
// [{ x, y, z, way, tall, thick, a0: the way it leans, water: how high the water lies that it stands by, bed: m to the nearest channel's, falls: the ways it may
// come down (radians), the best first; empty: it never does }]. rooted: what stands there already ([{ x, z, r }])
export function placeTrees({ land, start, moonAt, awakeAt = () => 0, rooted = [], random }) {
  const out = [], R = (a, b) => a + (b - a) * random(), { at, channels, tops, home } = land, ways = [...land.roads, land.deepRoot], beds = channels.map((c) => c.line.filter((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) < PLAY + 0.1));
  const spots = ways.flatMap((l) => l.filter((p, i) => i % 2 === 0)), road = (x, z) => { let d = 9; for (const p of spots) { const a = p[0] - x, b = p[1] - z, q = a * a + b * b; if (q < d) d = q; } return Math.sqrt(d); };
  const bed = (x, z) => { let d = 9; for (const l of beds) for (let i = 0; i < l.length; i += 2) { const p = l[i], a = p.x - x, b = p.z - z, q = Math.sqrt(a * a + b * b) - p.half; if (q < d) d = q; } return d; }, ring_ = (x, z) => Math.min(...tops.map((t) => Math.hypot(t.x - x, t.z - z)));
  // (dealt from a hand that is only filled again once it is empty, so every shore has them all but the great ones, which are few)
  let hand = []; const deal = (not) => { if (!hand.length) hand = ['parasol', 'twin', 'reach', 'claw', 'spar', 'stub', 'parasol', 'twin'].map((k) => [random(), k]).sort((a, b) => a[0] - b[0]).map(([, k]) => k); const i = hand.findIndex((k) => !not.includes(k)); return hand.splice(Math.max(0, i), 1)[0]; };
  // the ways a tree may come down: over open ground, clear of the roads, of where Elites are fought and of the other trees. Best with its head in the river
  const fallsOf = (t) => {
    const list = [];
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * TAU, c = Math.cos(a), s = Math.sin(a); let bad = 0, wet = 9;
      for (let u = 0.1; u <= 1 && bad < 9; u += 0.1) {
        const l = u * t.tall, x = t.x + c * l, z = t.z + s * l;
        if (Math.max(Math.abs(x), Math.abs(z)) > PLAY - 0.12 || road(x, z) < ROOM + 0.05 || ring_(x, z) < RING + 0.1 || Math.hypot(start.x - x, start.z - z) < 0.7 || out.some((p) => p !== t && Math.hypot(p.x - x, p.z - z) < 0.16)) bad = 9;
        bad += Math.max(0, Math.abs(at(x, z) - t.y) - 0.05) * 1.5; if (u > 0.55) wet = Math.min(wet, Math.abs(bed(x, z)));
      }
      if (bad < 9) list.push([bad + 1.5 * Math.min(1, wet), a]);
    }
    return list.sort((a, b) => a[0] - b[0]).map(([, a]) => a);
  };
  const flat = (x, z, r) => { const y = at(x, z); for (let i = 0; i < 6; i++) if (Math.abs(at(x + r * Math.cos(i), z + r * Math.sin(i)) - y) > 0.03) return false; return true; };
  // room for one here: `gap` m from the others
  const free = (x, z, r, gap) => Math.max(Math.abs(x), Math.abs(z)) < PLAY - 0.1 && Math.hypot(x, z) > 1.08 && Math.hypot(start.x - x, start.z - z) > 0.6 && ring_(x, z) > RING + 0.03 + r && out.every((p) => Math.hypot(p.x - x, p.z - z) > gap) && land.water(x, z) < 0.002 && flat(x, z, Math.max(0.12, r * 2)) && road(x, z) > ROOM + 0.03 + r && bed(x, z) > 0.05 + r && !rooted.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + 0.03);
  const put = (x, z, gap, { way, size = 1, stays = false, water } = {}) => {
    const last = out[out.length - 1], given = way, W = WAYS[way ||= deal(last ? [last.way] : [])], back = () => { if (!given) hand.push(way); return null; }, t = { x, y: at(x, z), z, way, tall: Math.max(0.36, R(...W.tall) * size), thick: R(...W.thick) * (0.6 + 0.4 * size), a0: R(0, TAU), bed: bed(x, z), falls: [] };
    if (!free(x, z, t.thick * 1.3, gap)) return back();
    if (t.bed < NEAR && !stays && !(t.falls = fallsOf(t)).length) return back();
    t.water = water ?? t.y; out.push(t); return t;
  };
  const tries = (n, many, f) => { for (let i = 0, k = 0; i < n && k < many; i++) if (f()) k++; };

  // one on the way in, a little off the line from the start to the moon, so it stands against it and its shadow comes to meet the jelly
  const to = Math.atan2(moonAt.z, moonAt.x), side = random() < 0.5 ? 1 : -1;
  for (const [near_, far, off] of [[1.3, 1.85, 0.2], [1.1, 2.3, 0.45]]) if (!out.length) tries(200, 1, () => { const a = to + side * R(0.02, off) * (random() < 0.7 ? 1 : -1), d = R(near_, far); return put(start.x + Math.cos(a) * d, start.z + Math.sin(a) * d, 1, { way: 'parasol', size: 0.85, stays: true }); });
  // two or three of the great ones: the first further on along that line, so its crown lies across the moon's glow
  tries(300, 1, () => { const a = to + R(-0.3, 0.3), d = R(2.2, 4.6); return put(start.x + Math.cos(a) * d, start.z + Math.sin(a) * d, 1.1, { way: 'crown', stays: true }); });
  tries(300, 1 + (random() < 0.5 ? 1 : 0), () => put(R(-1, 1) * (PLAY - 0.35), R(-1, 1) * (PLAY - 0.35), 1.7, { way: 'crown', stays: true }));
  // by the springs, where it never went dry: these live
  tries(1500, 2, () => { const x = R(-1, 1) * (PLAY - 0.3), z = R(-1, 1) * (PLAY - 0.3); return awakeAt(x, z) > 0.7 && put(x, z, 0.9, { stays: true }); });
  // in the film round the mirror's rim: these have stood in water all along
  const glass = tops.find((t) => t.make === 'mirror');
  tries(400, 3 + (random() < 0.5 ? 1 : 0), () => { const a = R(0, TAU), d = R(RING + 0.09, MIRROR - 0.06); return Math.abs(at(glass.x + Math.cos(a) * d, glass.z + Math.sin(a) * d) - glass.y) < 0.02 && put(glass.x + Math.cos(a) * d, glass.z + Math.sin(a) * d, 0.5, { size: R(0.75, 1), stays: true, water: glass.y + 0.003 }); });
  // by two of the biggest pools (some of them have dried right out)
  let by = 0; for (const p of land.sinks.filter((p) => land.level(p.x, p.z) > -1).sort((a, b) => b.r - a.r)) if (by < 2) tries(120, 1, () => { const a = R(0, TAU), d = p.edge(a) + R(0.07, 0.17); return put(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, 0.6, { water: land.level(p.x, p.z) }) && ++by; });
  // along each channel, by twos and threes
  for (const l of beds) for (let g = 0; g < 2; g++) {
    const first = out.length;
    tries(160, 1, () => { const i = Math.floor(R(g ? 0.52 : 0.12, g ? 0.85 : 0.45) * l.length), p = l[i], q = l[Math.min(l.length - 1, i + 3)], s = Math.atan2(q.z - p.z, q.x - p.x) + (random() < 0.5 ? UP : -UP), o = p.half + R(0.12, 0.5); return Math.hypot(p.x, p.z) > 1.3 && put(p.x + Math.cos(s) * o, p.z + Math.sin(s) * o, 0.85); });
    const f = out[first]; if (f && random() < 0.55) tries(40, 1, () => { const a = R(0, TAU), d = R(0.32, 0.55); return put(f.x + Math.cos(a) * d, f.z + Math.sin(a) * d, 0.3, { size: R(0.6, 0.85) }); });
  }
  // and out on the salt, far from any water that will ever come
  tries(300, Math.max(1, 14 - out.length), () => { const x = R(-1, 1) * (PLAY - 0.3), z = R(-1, 1) * (PLAY - 0.3); return bed(x, z) > NEAR + 0.1 && Math.hypot(x - home.sx * PLAY, z - home.sz * PLAY) > 1.3 && put(x, z, 0.9); });
  return out.slice(0, MOST);
}

// --- how one is grown ----------------------------------------------------------------
// Its wood about its foot (y is up), as limbs: [{ line: [{ x, y, z, r }], trail: how it hangs back from the trunk as that falls (0..1) at its root and its tip, size: 0 trunk, 1 arm, 2 fork, 3 twig, 4 root }]
function grow({ way, tall, thick, a0 }, random) {
  const R = (a, b) => a + (b - a) * random(), limbs = [];
  // a limb from `from`, `a` round and `e` up, `long` m. It goes in short stretches, each off a little to one side, as a thorn tree's do, and turns up by `up`
  const limb = (from, a, e, long, r0, r1, { n = 5, crook = 0.3, up = 0.12, trail = [0.4, 1], size = 2, snapped = false } = {}) => {
    const line = [{ x: from.x, y: from.y, z: from.z, r: r0 }]; let { x, y, z } = from, d = [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)];
    for (let i = 1; i <= n; i++) {
      d = [d[0] + R(-crook, crook), d[1] + R(-crook, crook) * 0.7 + up, d[2] + R(-crook, crook)]; const l = Math.hypot(...d), s = long / n * R(0.8, 1.2); d = d.map((v) => v / l);
      x += d[0] * s; y += d[1] * s; z += d[2] * s; line.push({ x, y, z, r: (r0 + (r1 - r0) * (i / n) ** 0.85) * R(0.9, 1.12) });
    }
    const at = (u) => { const f = Math.min(n - 1e-4, u * n), i = Math.floor(f), k = f - i, p = line[i], q = line[i + 1]; return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, z: p.z + (q.z - p.z) * k, r: p.r + (q.r - p.r) * k, a: Math.atan2(q.z - p.z, q.x - p.x), e: Math.atan2(q.y - p.y, Math.hypot(q.x - p.x, q.z - p.z)) }; };
    if (snapped) { const p = line[n], o = R(0, TAU), on = (l, s, r) => line.push({ x: p.x + d[0] * l + Math.cos(o) * s, y: p.y + d[1] * l, z: p.z + d[2] * l + Math.sin(o) * s, r }); on(p.r * 0.9, p.r * 0.35, p.r * 0.5); on(p.r * 2.1, p.r * 0.6, 0.0008); }   // (it ends in a splinter on one side)
    else if (!size) for (const [l, k] of [[0.55, 0.88], [1, 0.4], [1.12, 0.05]]) { const p = line[n]; line.push({ x: p.x + d[0] * p.r * l, y: p.y + d[1] * p.r * l, z: p.z + d[2] * p.r * l, r: p.r * k }); }      // (or in a knuckle, where its arms leave it)
    limbs.push({ line, trail, size }); return { at };
  };
  const twigs = (L, many, long, trail) => { for (let i = 0; i < many; i++) { const p = L.at(R(0.35, 0.97)); limb(p, p.a + R(0.5, 1.3) * (i % 2 ? 1 : -1), p.e + R(-0.5, 0.8), long * R(0.5, 1.2), Math.max(0.0022, p.r * 0.5), 0.0011, { n: 3, crook: 0.4, trail: [trail, 1], size: 3 }); } };
  // an arm: crooked, forked toward its end, with a twig or two
  const arm = (p, a, e, long, r, { up = 0.1, forks = 2, crook = 0.32 } = {}) => {
    const A = limb(p, a, e, long, r, r * 0.52, { n: 5, crook, up, trail: [0.06, 0.45], size: 1, snapped: true });
    for (let k = 0; k < forks; k++) { const q = A.at(k ? R(0.5, 0.75) : 0.98); twigs(limb(q, q.a + R(0.35, 0.9) * (k ? 1 : -1), q.e + R(-0.35, 0.45), long * R(0.4, 0.62), q.r * 0.86, Math.max(0.0016, q.r * 0.22), { n: 4, crook: crook * 1.15, up: up * 0.7, trail: [0.45, 0.85] }), 2, long * 0.24, 0.8); }
    twigs(A, 1, long * 0.3, 0.4);
    return A;
  };
  const foot = { x: 0, y: -0.035, z: 0 }, trunk = (a, e, long, r1, o = {}) => limb(foot, a, e, long, thick, r1, { n: 6, crook: 0.13, up: 0.1, trail: [0, 0.05], size: 0, ...o }), n = 3 + (random() * 2 | 0);
  if (way === 'parasol') { const T = trunk(a0, UP - R(0.1, 0.32), tall * 0.55, thick * 0.74); for (let i = 0; i < n + 1; i++) arm(T.at(i ? R(0.78, 1) : 1), a0 + 1 + i / (n + 1) * TAU + R(-0.35, 0.35), R(0.3, 0.95), tall * R(0.42, 0.72), thick * R(0.38, 0.6), { up: R(-0.06, 0.14) }); }
  if (way === 'crown') { const T = trunk(a0, UP - R(0.05, 0.25), tall * 0.3, thick * 0.84, { n: 5 }), m = 5; for (let i = 0; i < m; i++) arm(T.at(i ? R(0.72, 1) : 1), a0 + i / m * TAU + R(-0.3, 0.3), i % 2 ? R(0.1, 0.35) : R(0.45, 0.8), tall * R(0.62, 0.86), thick * R(0.4, 0.56), { up: R(0.02, 0.16), forks: 3 }); }
  if (way === 'twin') for (const s of [0, 1]) { const T = trunk(a0 + s * Math.PI + R(-0.4, 0.4), R(0.95, 1.25), tall * R(0.62, 0.85), thick * 0.5, { crook: 0.18, up: 0.05 + 0.08 * s, trail: [0, 0.12] }); arm(T.at(0.98), a0 + s * Math.PI, R(0.4, 0.9), tall * R(0.35, 0.5), thick * 0.46); arm(T.at(R(0.45, 0.7)), a0 + s * Math.PI + R(0.9, 1.6) * (s ? 1 : -1), R(0.1, 0.7), tall * R(0.3, 0.5), thick * 0.36); }
  if (way === 'reach') { const T = trunk(a0, R(0.75, 1), tall * 1.05, thick * 0.5, { n: 7, up: -0.05, trail: [0, 0.1] }); for (let i = 0; i < n + 1; i++) arm(T.at(i ? R(0.35, 0.95) : 0.98), a0 + R(-0.9, 0.9), i % 2 ? R(1, 1.45) : R(0.1, 0.6), tall * R(0.35, 0.62), thick * R(0.3, 0.46), { up: i % 2 ? 0.02 : 0.12 }); limb(T.at(0.4), a0 + Math.PI + R(-0.4, 0.4), 0.6, tall * 0.12, thick * 0.4, thick * 0.3, { n: 2, trail: [0.05, 0.1], snapped: true }); }
  if (way === 'claw') { const T = trunk(a0, UP - R(0.05, 0.3), tall * 0.34, thick * 0.86, { n: 5 }); for (let i = 0; i < n + 1; i++) arm(T.at(R(0.7, 1)), a0 + i / (n + 1) * TAU + R(-0.3, 0.3), R(0, 0.45), tall * R(0.6, 0.85), thick * R(0.36, 0.55), { up: R(0.3, 0.46), forks: 1 + (i & 1) }); }
  if (way === 'spar') { const T = trunk(a0, UP - R(0.04, 0.2), tall * 0.95, thick * 0.34, { n: 8, crook: 0.1, up: 0.08, trail: [0, 0.14], snapped: true }); arm(T.at(R(0.5, 0.62)), a0 + R(1, 5), R(0.35, 0.8), tall * R(0.34, 0.46), thick * 0.5); arm(T.at(R(0.72, 0.85)), a0 + R(1, 5), R(0.4, 0.9), tall * R(0.2, 0.3), thick * 0.34, { forks: 1 }); for (let i = 0; i < 2; i++) { const p = T.at(R(0.3, 0.9)); limb(p, p.a + R(0, TAU), R(0.1, 0.8), tall * R(0.04, 0.09), p.r * 0.5, p.r * 0.34, { n: 2, trail: [0.05, 0.1], snapped: true }); } }
  if (way === 'stub') { const T = trunk(a0, UP - R(0.1, 0.35), tall * 0.8, thick * 0.72, { n: 4, crook: 0.16, snapped: true }); arm(T.at(R(0.45, 0.7)), a0 + R(1.5, 4.5), R(0.25, 0.7), tall * R(0.8, 1.2), thick * R(0.46, 0.6), { crook: 0.4 }); if (random() < 0.6) { const p = T.at(0.75); limb(p, a0 + R(4.5, 6.5), R(0.3, 0.9), tall * 0.24, thick * 0.4, thick * 0.26, { n: 2, trail: [0.05, 0.1], snapped: true }); } }
  // as tall as it was to be, however it has grown
  const k = Math.min(1.35, tall / Math.max(...limbs.flatMap((L) => L.line.map((p) => p.y)))); for (const L of limbs) for (const p of L.line) { p.x *= k; p.y = p.y < 0 ? p.y : p.y * k; p.z *= k; }
  // what it stood on, going out into the ground: seen again when it falls
  for (let i = 0, m = 4; i < m; i++) limb({ x: 0, y: 0.018, z: 0 }, a0 + i / m * TAU + R(-0.3, 0.3), -R(0.3, 0.55), thick * R(2.4, 3.4), thick * R(0.5, 0.66), thick * 0.12, { n: 3, crook: 0.2, up: -0.08, trail: [0, 0], size: 4 });
  return limbs;
}

// The curve through a line's points (THREE's centripetal one, its numbers worked out once for each line, since they are asked for a thousand times over):
// (u, at, way) sets where it is at u, and if asked which way it goes there
function bent(line) {
  const n = line.length - 1, C = new Float64Array(n * 12), P = (i, k) => (i < 0 ? 2 * line[0][k] - line[1][k] : i > n ? 2 * line[n][k] - line[n - 1][k] : line[i][k]), gap = (i) => Math.sqrt(Math.hypot(P(i, 'x') - P(i + 1, 'x'), P(i, 'y') - P(i + 1, 'y'), P(i, 'z') - P(i + 1, 'z')));
  for (let i = 0; i < n; i++) {
    const g = Math.max(1e-4, gap(i)), f = gap(i - 1) || g, h = gap(i + 1) || g;
    ['x', 'y', 'z'].forEach((k, j) => { const p = P(i - 1, k), q = P(i, k), s = P(i + 1, k), w = P(i + 2, k), a = ((q - p) / f - (s - p) / (f + g) + (s - q) / g) * g, b = ((s - q) / g - (w - q) / (g + h) + (w - s) / h) * g; const o = i * 12 + j * 4; C[o] = q; C[o + 1] = a; C[o + 2] = 3 * (s - q) - 2 * a - b; C[o + 3] = 2 * (q - s) + a + b; });
  }
  return (u, at, way) => {
    const v = Math.min(n - 1e-9, u * n), i = Math.floor(v), t = v - i, o = i * 12, c = (j) => C[o + j] + t * (C[o + j + 1] + t * (C[o + j + 2] + t * C[o + j + 3])), d = (j) => C[o + j + 1] + t * (2 * C[o + j + 2] + 3 * t * C[o + j + 3]);
    way?.set(d(0), d(4), d(8)).normalize(); return at.set(c(0), c(4), c(8));
  };
}

// Corners, gathered: a sheet of (rows + 1) x (nv + 1) closed round. P(i, j) -> [x, y, z], skin(i, j) and limb(i): four numbers each
class Skin {
  constructor(most = 128) { this.n = this.m = 0; this.at = new Float32Array(3 * most); this.nor = new Float32Array(3 * most); this.skin = new Float32Array(4 * most); this.limb = new Float32Array(4 * most); this.ix = new Uint32Array(6 * most); }
  room(name, many) { const a = this[name]; if (a.length < many) { this[name] = new a.constructor(Math.max(many, a.length * 2)); this[name].set(a); } }
  sheet(rows, nv, P, skin, limb) {
    const from = this.n, w = nv + 1, all = (rows + 1) * nv, p = new Float64Array(all * 3), end = from + (rows + 1) * w; for (let i = 0; i <= rows; i++) for (let j = 0; j < nv; j++) { const q = P(i, j), o = (i * nv + j) * 3; p[o] = q[0]; p[o + 1] = q[1]; p[o + 2] = q[2]; }
    this.room('at', end * 3); this.room('nor', end * 3); this.room('skin', end * 4); this.room('limb', end * 4); this.room('ix', this.m + rows * nv * 6);
    const { at, nor, ix, skin: S, limb: M } = this;
    for (let i = 0; i <= rows; i++) {
      const L = limb(i), up = Math.min(rows, i + 1) * nv, low = Math.max(0, i - 1) * nv;
      for (let j = 0; j <= nv; j++) {
        const k = this.n++, o = (i * nv + j % nv) * 3, a = (i * nv + (j + 1) % nv) * 3, b = (i * nv + (j + nv - 1) % nv) * 3, c = (up + j % nv) * 3, d = (low + j % nv) * 3, vx = p[a] - p[b], vy = p[a + 1] - p[b + 1], vz = p[a + 2] - p[b + 2], ux = p[c] - p[d], uy = p[c + 1] - p[d + 1], uz = p[c + 2] - p[d + 2], nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        at[k * 3] = p[o]; at[k * 3 + 1] = p[o + 1]; at[k * 3 + 2] = p[o + 2]; nor[k * 3] = nx / l; nor[k * 3 + 1] = ny / l; nor[k * 3 + 2] = nz / l; const s = skin(i, j); for (let q = 0; q < 4; q++) { S[k * 4 + q] = s[q]; M[k * 4 + q] = L[q]; }
        if (i && j) { let m = this.m; ix[m++] = k - w - 1; ix[m++] = k - w; ix[m++] = k - 1; ix[m++] = k - w; ix[m++] = k; ix[m++] = k - 1; this.m = m; }
      }
    }
  }
  // a tube along a line of { x, y, z, r }, `lobes` from round: it is many fibres, twisting as they go
  tube(line, nu, nv, { own, lobes, limb }) {
    const curve = line.bent ||= bent(line), C = [], N = [], B = [], r = [], s = [0], last = line.length - 1, r0 = line[0].r, T = new THREE.Vector3();
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, f = u * last, k = Math.min(last - 1, Math.floor(f)); C.push(curve(u, new THREE.Vector3(), T)); r.push(line[k].r + (line[k + 1].r - line[k].r) * (f - k)); if (i) s.push(s[i - 1] + C[i].distanceTo(C[i - 1]));
      const n = i ? N[i - 1].clone() : new THREE.Vector3(Math.abs(T.x) > 0.7 ? 0 : 1, 0, Math.abs(T.x) > 0.7 ? 1 : 0); n.addScaledVector(T, -n.dot(T)).normalize(); N.push(n); B.push(new THREE.Vector3().crossVectors(T, n));
    }
    this.sheet(nu, nv, (i, j) => {
      const A = j / nv * TAU, R = r[i] * (1 + lobes * (Math.sin(3 * A + s[i] * 9 + own) + 0.55 * Math.sin(2 * A - s[i] * 13 + own * 3))), c = Math.cos(A) * R, d = Math.sin(A) * R; _p[0] = C[i].x + N[i].x * c + B[i].x * d; _p[1] = C[i].y + N[i].y * c + B[i].y * d; _p[2] = C[i].z + N[i].z * c + B[i].z * d; return _p;
    }, (i, j) => { _p[0] = own + s[i]; _p[1] = j / nv; _p[2] = r[i]; _p[3] = r0; return _p; }, (i) => limb(i / nu));
  }
  // another's corners after its own; where they begin
  join(o) {
    const { n, m } = this; for (const [k, w] of [['at', 3], ['nor', 3], ['skin', 4], ['limb', 4]]) { this.room(k, (n + o.n) * w); this[k].set(o[k].subarray(0, o.n * w), n * w); }
    this.room('ix', m + o.m); for (let i = 0; i < o.m; i++) this.ix[m + i] = o.ix[i] + n; this.n += o.n; this.m += o.m; return m;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(a.slice(0, this.n * n), n);
    g.setAttribute('position', f(this.at, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('aSkin', f(this.skin, 4)); g.setAttribute('aLimb', f(this.limb, 4)); g.setIndex(new THREE.BufferAttribute(this.ix.slice(0, this.m), 1));
    return g;
  }
}

// --- shaders -------------------------------------------------------------------------
const HEAD = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', TAIL = '\n#include <logdepthbuf_vertex>\n', PIXEL = '#include <common>\n#include <logdepthbuf_pars_fragment>\n', OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
// Where a tree's corner is now, however far over the tree has gone (`stood`; `gone`, for its wood alone)
const STOOD = /* glsl */`
attribute vec4 aSkin;     // along its grain (m), round it (0..1), half how thick it is here, and how thick it was where the limb began
attribute vec4 aLimb;     // how far it hangs back from the trunk (0 the trunk itself, 1 its tips), which way it gives, which tree, and what it is: 1 the salt round its foot, 0.5 salt that hangs from an arm, 0.25 old weed that does, else wood
uniform vec4 uFoot[${MOST}], uFell[${MOST}];   // where each stands, and how far from its middle it turns over · which way it falls (x, z), how far over it is, and how far on its arms have swung (radians)
uniform sampler2D uLand;
vec3 gone(vec3 p, inout vec3 n) {
  int i = int(aLimb.z + 0.5); vec4 foot = uFoot[i], fell = uFell[i]; vec2 d = fell.xy;
  if (aLimb.w > 0.75) { p.y -= max(0.0, p.y - foot.y) * 0.85 * smoothstep(0.05, 0.4, fell.z) * smoothstep(-0.4, 0.5, dot(normalize(p.xz - foot.xz), d)); return p; }   // (the salt stays where it was, broken down on the side the tree went over)
  p.xz += uWind.xy * aLimb.x * wind(foot.xz) * (0.0016 + 0.0022 * sin(uT * 2.1 + aLimb.y * 9.0 + foot.x * 7.0)) * step(fell.z, 0.01);
  float a = fell.z + fell.w * aLimb.x; if (a == 0.0) return p;
  float s = sin(a), c = cos(a), l = dot(p.xz - foot.xz, d) - foot.w, h = p.y - foot.y, m = dot(n.xz, d);
  p = vec3(p.x + d.x * (l * c + h * s - l), foot.y + h * c - l * s, p.z + d.y * (l * c + h * s - l)); n = vec3(n.x + d.x * (m * c + n.y * s - m), n.y * c - m * s, n.z + d.y * (m * c + n.y * s - m));
  // an arm that comes down on the ground gives, and lies along it to one side
  vec3 mid = p - n * aSkin.z; float under = (texture2D(uLand, onMap(mid.xz)).r + aSkin.z * 0.8 - mid.y) * smoothstep(0.3, 0.8, fell.z) * smoothstep(0.04, 0.16, aLimb.x);
  if (under > 0.0) { p.y += under; p.xz += vec2(-d.y, d.x) * aLimb.y * under; }
  return p;
}
vec3 stood(vec3 p, inout vec3 n) {
  float hang = aLimb.w > 0.1 && aLimb.w < 0.75 ? aSkin.x : 0.0; vec3 n0 = n; p.y += hang; p = gone(p, n); if (hang == 0.0) return p;
  n = n0; p.y = max(p.y - hang, texture2D(uLand, onMap(p.xz)).r + 0.002); p.xz += uWind.xy * wind(p.xz) * hang * (0.1 + 0.06 * sin(uT * 3.1 + p.x * 21.0)) * step(aLimb.w, 0.3); return p;      // (what hangs hangs straight down, however its arm lies)
}
`;
// dry wood close up. g: round it and along it (m). Fibres run along it, and long splits where it has dried out
const GRAIN = /* glsl */`
float fibreAt(vec2 g) { vec4 a = texture2D(uNoise, g * vec2(8.3, 0.42)); return a.b * 0.6 + a.g * 0.4; }
float splitAt(vec2 g) { vec4 a = texture2D(uNoise, g * vec2(3.9, 0.31) + 0.37); return smoothstep(0.042, 0.004, abs(a.g - 0.5)) * smoothstep(0.36, 0.56, a.r); }
float heightAt(vec2 g) { return fibreAt(g) * 0.0011 - splitAt(g) * 0.0019; }
// the surface's own way, tilted by that: at, g and how they change from this pixel to the next
vec3 rough(vec3 n, vec3 at, vec2 g, float h, float much) {
  vec3 dx = dFdx(at), dy = dFdy(at), px = cross(dy, n), py = cross(n, dx); vec2 gx = dFdx(g), gy = dFdy(g); vec3 T = px * gx.x + py * gy.x, B = px * gx.y + py * gy.y;
  const float e = 0.0014; float hx = heightAt(g + vec2(e, 0.0)) - h, hy = heightAt(g + vec2(0.0, e * 6.0)) - h;
  return normalize(n - (T * hx / e + B * hy / (e * 6.0)) * inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)) * much);
}
// what falls on it: the sky, the moon (less what stands in its way), the jelly
vec3 lightOn(vec3 at, vec3 n, float dark) {
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - at; float dj = dot(j, j);
  return mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.35 * dark) + uMoon * max(0.0, dot(n, uMoonDir)) * (1.0 - 0.9 * dark) + uJellyColor * uJellyLight * 1.4 / (dj + uJellySoft.x) * mix(uJellySoft.y, 1.0, max(0.0, dot(j / sqrt(dj + 1e-6), n)));
}
`;
const TREE_VERTEX = /* glsl */`${HEAD}${SHARED}${STOOD}
uniform float uWater[${MOST}], uFed[${MOST}];
centroid varying vec3 vAt, vN; centroid varying vec4 vSkin, vTree;      // vTree: how high up it this grew (m), salt, the tree's own number, and how much lives on it
#ifdef GLASS
${LIKENESS_VERTEX}
#endif
void main() {
  int i = int(aLimb.z + 0.5); vec3 n = normal, p = stood(position, n); vSkin = aSkin; vTree = vec4(position.y - uFoot[i].y, aLimb.w > 0.4 ? 1.0 : aLimb.w > 0.1 ? -1.0 : 0.0, fract(uFoot[i].x * 7.31 + uFoot[i].z * 3.7), uFed[i]);
  p += n * max(0.0, distance(p, cameraPosition) * 0.0008 - aSkin.z) * step(aLimb.w, 0.5);        // (never finer than the screen can hold, or its twigs would flicker)
  vAt = p; vN = n; vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;${TAIL}
  #ifdef GLASS
  p.xz += 0.006 * smoothstep(0.0, 0.3, p.y - uWater[i]) * vec2(sin(p.y * 31.0 + uT * 1.1), cos(p.y * 27.0 - uT * 0.9)); likeness(p, uWater[i]);
  #endif
}`;
const TREE_FRAGMENT = /* glsl */`${PIXEL}${SHARED}${SKY}${GRAIN}
#ifndef GLASS
uniform sampler2D uSalt;
#endif
centroid varying vec3 vAt, vN; centroid varying vec4 vSkin, vTree;
uniform sampler2D uPaint; uniform vec3 uWoodA, uWoodB, uSaltA, uSaltB, uMossy, uWeed;
#ifdef GLASS
${LIKENESS_FRAGMENT}
#endif
void main() {
  #include <logdepthbuf_fragment>
  #ifdef GLASS
    float seen = mirrored(); if (seen < 0.02) discard; vec3 eye = cameraPosition - vGlass;
  #else
    ${CLEAR}
    vec3 eye = cameraPosition - vAt;
  #endif
  float far = length(eye), high = vTree.x, own = vTree.z; vec3 n = normalize(vN), v = eye / far; vec4 w = texture2D(uWeave, onMap(vAt.xz));
  vec2 g = vec2((1.0 - abs(1.0 - 2.0 * fract(vSkin.y + vSkin.x * 0.55))) * 3.1416 * vSkin.w, vSkin.x);      // (there and back round it, so its grain has no seam; and winding as it goes)
  float h = heightAt(g), fibre = fibreAt(g), split = splitAt(g) * smoothstep(0.004, 0.014, vSkin.z) * (1.0 - 0.7 * smoothstep(0.9, 2.2, far)); vec4 a = texture2D(uNoise, g * vec2(1.3, 0.8) + own), c = texture2D(uNoise, vAt.xz * 9.0 + vAt.y * vec2(7.0, 5.0));
  float salt = max(vTree.y, smoothstep(0.42, 0.7, 0.62 - high / (0.1 + 0.16 * own) + 1.1 * (a.g - 0.5) + 0.7 * (c.g - 0.5) + 0.25 * split));       // it has crept up the trunk, furthest in the splits
  #ifndef GLASS
    n = rough(n, vAt, g, h, 1.0 - smoothstep(0.9, 2.2, far)); n = normalize(n + salt * (c.gab - 0.5) * 0.8); float seam = smoothstep(0.004, 0.0006, texture2D(uSalt, onMap(vAt.xz + (c.rg - 0.5) * 0.012)).g * 0.024) * vTree.y;
  #else
    float seam = 0.0;
  #endif
  vec3 col = mix(uWoodA, uWoodB, clamp(0.4 + 0.3 * own + 1.5 * (fibre - 0.5) + 0.9 * (a.r - 0.5), 0.0, 1.0)); col *= 1.0 - 0.7 * split; col *= 0.7 + 0.3 * smoothstep(0.0, 0.25, high + 0.1 * (a.b - 0.5));
  col = mix(col, mix(uSaltA, uSaltB, clamp(0.35 + 1.1 * (a.g - 0.5) + 1.3 * (c.b - 0.5) + 3.0 * max(0.0, high) * vTree.y, 0.0, 1.0)) * (1.0 - 0.6 * seam), salt * mix(0.85, 1.0, vTree.y));
  float fed = min(1.0, vTree.w) * (1.0 - abs(vTree.y)) * smoothstep(0.5, 0.74, 0.34 * n.y + 0.75 * a.g + 0.5 * (c.r - 0.5) - 0.3 * smoothstep(0.6, 0.0, vTree.w) + 0.3 * max(0.0, vTree.w - 1.0)); col = mix(col, uMossy * (0.35 + 1.5 * c.b), 0.85 * fed);      // (moss, on the top of one that lies or lives)
  if (vTree.y < -0.5) col = uWeed * (0.35 + 1.1 * c.b);
  float dark = texture2D(uPaint, onMap(vAt.xz)).g * exp(-max(0.0, high) * 6.0), low = exp(-max(0.0, high) * 30.0);
  col *= lightOn(vAt, n, dark) * (1.0 - 0.35 * low * (1.0 - vTree.w));
  float rim = 1.0 - max(0.0, dot(n, v)); col += uMoon * uWoodB * rim * rim * rim * smoothstep(0.1, 0.95, dot(-v, uMoonDir) + 0.4) * (0.35 + 0.65 * max(0.0, dot(n, uMoonDir))) * 0.8;       // the moon behind it, along its edge
  col += uPulse * uEmit * w.r * (0.7 * split + 0.05) * exp(-max(0.0, high) * 8.0) + uCorrupt * uBlight * w.b * w.b * (0.5 * split + 0.05) * exp(-max(0.0, high) * 14.0);      // a pulse in the salt runs a little way up its splits
  col = mix(col, mistLit(vec3(0.0)), mistAt(vAt, max(0.0, high), texture2D(uGlowMap, onMap(vAt.xz)).a));
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);${OUT}
  #ifdef GLASS
    gl_FragColor.a = seen;
  #endif
}`;
// From above, on to a picture of the ground: each corner goes along the moon's light until it is in the ground. Paler the further it has come, as a moon's shadow is
const SHADE_VERTEX = /* glsl */`${SHARED}${STOOD}
varying float vFar;
void main() {
  vec3 n = normal, p = stood(position, n); vec2 way = uMoonDir.xz / uMoonDir.y; float d = 0.0; p += n * 0.0015;
  for (int i = 0; i < 14; i++) d += 0.6 * (p.y - d - texture2D(uLand, onMap(p.xz - way * d)).r);
  vFar = max(0.0, d); gl_Position = vec4(onMap(p.xz - way * d) * 2.0 - 1.0, 0.0, 1.0);
}`;

// --- the small things that come up along one that lies ---------------------------------
const ALONG = 12, DRAWN = 40;            // of each kind: to a tree, and drawn at once (the ones in front of the camera, out to 2.5 m)
const LIFE = {
  // (copper green, straw gold, apricot, bone: pink and magenta are the corruption's here)
  // a glasswort's young: three little jointed candles
  sprout: {
    tall: 0.045, sway: [0.35, 0.4, 0, 0], ring: [14, 0.25], tint: ['#4f9a72', '#c9964a'], pale: '#8d98a8', glow: '#9ff0c8', skin: ['blade', 'blade'], open: [0.2, 0.35, 0.3, 0.3], veins: [0.25, 0.3], bend: 0.4, sheen: 0.9,
    shape: (S, r) => ring(S, 3, r, (yaw, i) => {
      const h = 0.022 + 0.02 * r(), out = 0.004 + 0.012 * r(), fat = [0.55, 1.15, 0.6, 1, 0.12];
      S.sheet(4, 3, (u, v, k) => { const a = v * TAU, R = 0.0034 * fat[Math.round(u * 4)], l = out * (0.4 + u * u * mix(0.6, 1.6, k)); return [Math.cos(yaw) * l + Math.cos(a) * R, h * u * mix(0.6, 1, k), Math.sin(yaw) * l + Math.sin(a) * R]; }, (u) => [u, 1, 0.12 * u], (u, v) => [Math.abs(v * 3 % 2 - 1), u * (i + 2) * 0.3]);
    }, 0.8),
  },
  // caps no bigger than a bug's eye, in threes
  logcap: {
    tall: 0.022, sway: [0.15, 0.3, 0, 0.1], ring: [11, 0.2], tint: ['#d2a06c', '#8fb3a6'], pale: '#cfc8bb', glow: '#a9ece0', skin: ['cap', 'blade'], open: [0.5, 0.4, 0.3, 0.3], veins: [0.2, 0.8], bend: 0.2, sheen: 0.7,
    shape: (S, r) => ring(S, 3, r, (yaw, i) => {
      const h = (i ? 0.009 : 0.016) + 0.006 * r(), x = Math.cos(yaw) * (i ? 0.011 : 0.002), z = Math.sin(yaw) * (i ? 0.011 : 0.002), R = 0.0066 - 0.0016 * i;
      stem(S, (u) => [x * (0.5 + 0.5 * u), h * u, z * (0.5 + 0.5 * u), 0.0014], { nu: 1, sides: 3, tinted: 0 });
      S.sheet([0, 0.5, 1], 7, (u, v, k) => { const a = v * TAU, e = u * UP, q = R * mix(0.7, 1, k) * Math.cos(e) ** 0.8; return [x + (u === 1 ? 0 : Math.cos(a) * q), h - 0.001 + 0.0052 * Math.sin(e), z + (u === 1 ? 0 : Math.sin(a) * q)]; }, (u) => [0.5, 1, 0.1 + 0.3 * (1 - u)], (u, v) => [0.35, 1 + v * 3]);
    }, 0.6),
  },
};

// --- salt dust: one draw, its flight worked out in the shader --------------------------
const GRAINS = 320;
class Dust {
  constructor(root, uniforms) {
    const g = new THREE.BufferGeometry(), a = (n) => new THREE.BufferAttribute(new Float32Array(GRAINS * n), n).setUsage(THREE.DynamicDrawUsage); this.next = 0;
    g.setAttribute('position', a(3)); g.setAttribute('aGo', this.go = a(4)); g.setAttribute('aBorn', this.born = a(1)); this.from = g.attributes.position; this.born.array.fill(-99);
    this.scale = { value: 400 };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      name: 'salt dust', transparent: true, depthWrite: false, uniforms: { ...uniforms, uScale: this.scale },
      vertexShader: `${HEAD}${SHARED}attribute vec4 aGo; attribute float aBorn; uniform float uScale; uniform sampler2D uLand; varying float vOn, vSoft;
        void main() {
        float t = uT - aBorn, size = aGo.w, puff = step(0.02, size), life = mix(1.1, 3.4, puff), u = t / life; vec3 p = position + aGo.xyz * (1.0 - exp(-2.6 * t)) / 2.6;
        p.y += puff * 0.012 * t - (1.0 - puff) * 1.1 * t * t; p.xz += uWind.xy * uWind.z * 0.035 * t * t * puff; float low = texture2D(uLand, onMap(p.xz)).r; p.y = max(p.y, low + 0.002);
        vSoft = puff; vOn = t < 0.0 || u > 1.0 ? 0.0 : mix(0.75 * (1.0 - u * u), 0.4 * smoothstep(0.0, 0.05, u) * (1.0 - u) * (1.0 - u), puff);
        vec4 mvPosition = viewMatrix * vec4(p, 1.0); vOn *= (1.0 - hazeAt(-mvPosition.z)) * smoothstep(0.15, 0.4, -mvPosition.z); gl_Position = projectionMatrix * mvPosition; gl_PointSize = vOn > 0.003 ? max(1.5, size * (1.0 + 2.2 * puff * sqrt(u)) * uScale * projectionMatrix[1][1] * 0.5 / -mvPosition.z) : 0.0;${TAIL}}`,
      fragmentShader: `${PIXEL}uniform vec3 uSaltB, uSky, uMoon; uniform float uNight; varying float vOn, vSoft;
        void main() {
        #include <logdepthbuf_fragment>
        float r = length(gl_PointCoord - 0.5) * 2.0, a = vOn * mix(smoothstep(1.0, 0.5, r), pow(max(0.0, 1.0 - r), 1.5), vSoft); if (a < 0.004) discard;
        gl_FragColor = vec4(uSaltB * 1.15 * (uSky * uNight + uMoon * 0.45), a);${OUT}}`,
    }));
    m.name = 'salt dust'; m.frustumCulled = false; m.renderOrder = 2; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); this.t = uniforms.uT; this.mesh = m;
  }
  // a grain of `size` m (over 0.02 a puff, which hangs and spreads) from here, off at this speed (m/s)
  add(x, y, z, vx, vy, vz, size) { const i = this.next; this.next = (i + 1) % GRAINS; this.from.setXYZ(i, x, y, z); this.go.setXYZW(i, vx, vy, vz, size); this.born.setX(i, this.t.value); this.from.needsUpdate = this.go.needsUpdate = this.born.needsUpdate = true; }
}

const PLAIN = 1.6;                      // m from the camera to the nearest a tree reaches: beyond this it has fewer sides
const _seen = new THREE.Frustum(), _view = new THREE.Matrix4(), _ball = new THREE.Sphere();
const _w = new THREE.Vector3(), _black = new THREE.Color(0), _was = new THREE.Color();

// how high the brine stands in the pool by its foot, if there is one: that is what it is seen in
function poolBy(land, { x, y, z }) { for (let r = 0.05; r < 0.4; r += 0.05) for (let a = 0; a < 6.28; a += 0.39) { const l = land.level(x + Math.cos(a) * r, z + Math.sin(a) * r); if (l > -1 && l < y + 0.01) return l; } return y; }

export function buildTrees(ctx) { return new Trees(ctx); }

class Trees {
  constructor(ctx) {
    const { root, land, weave, uniforms, start, seed, moonAt, rooted, awakeAt } = ctx, random = this.random = rng(seed + 211); Object.assign(this, { land, weave, awakeAt, rooted });
    const deep = buildRoot(ctx); this.elder = deep.elder;
    this.trees = placeTrees({ land, start, moonAt, awakeAt, rooted, random: rng(seed + 210) }); this.open = [false, false, false]; this.perches = ctx.perches ||= []; for (const t of this.trees) rooted.push({ x: t.x, z: t.z, r: t.thick * 2.4 });
    const four = () => new Float32Array(MOST * 4), foot = four(), water = new Float32Array(MOST); this.fell = four(); this.fed = new Float32Array(MOST);
    const fine = new Skin(18000), plain = new Skin(12000), rough = new Skin(7000), glass = new Skin(7000), hidden = new THREE.MeshBasicMaterial({ visible: false });
    this.trees.forEach((t, i) => {
      const own = random() * 40, near = land.channels.map((c) => Math.min(...c.line.map((p) => Math.hypot(p.x - t.x, p.z - t.z)))); t.i = i; t.by = near.indexOf(Math.min(...near)); if (t.lives = awakeAt(t.x, t.z) > 0.6) t.falls = []; t.turn = t.thick * 1.25; foot.set([t.x, t.y, t.z, t.turn], i * 4); water[i] = t.water === t.y ? poolBy(land, t) : t.water; const limbs = grow(t, random), hung = t.way === 'crown' || t.water !== t.y ? 0.5 : t.bed < 0.5 || random() < 0.2 ? 0.25 : 0; t.bones = []; t.perches = []; t.reach = 0; const begun = [fine.m, plain.m, glass.m];
      const mirrored = t.bed < 1.3 || t.water !== t.y || Math.abs(land.shore(t.x, t.z)) < 0.3 || Math.hypot(t.x - uniforms.uMirror.value.x, t.z - uniforms.uMirror.value.y) < MIRROR + 0.1;
      limbs.forEach(({ line, trail, size }, k) => {
        const flare = size === 0 ? line.map((p) => ({ ...p, r: p.r * (1 + 0.42 * Math.exp(-Math.max(0, p.y) / 0.04)) })) : line, placed = flare.map((p) => ({ x: t.x + p.x, y: t.y + p.y, z: t.z + p.z, r: p.r })), side = random() < 0.5 ? -1 : 1, bend = side * (0.45 + 0.5 * random()), limb = (u) => [mix(trail[0], trail[1], u), bend, i, 0], o = { own: own + k * 3.7, lobes: [0.12, 0.09, 0.06, 0, 0][size], limb };
        fine.tube(placed, [10, 6, 4, 2, 2][size], [8, 5, 4, 3, 3][size], o); plain.tube(placed, [6, 4, 3, 1, 1][size], [6, 4, 3, 3, 3][size], o);
        for (const q of line) t.reach = Math.max(t.reach, Math.hypot(q.x, q.y, q.z) + 0.2);      // (0.2: what hangs from it, and how far its arms swing)
        if (size < 3) for (const s of mirrored ? [rough, glass] : [rough]) s.tube(placed, [6, 4, 3][size], [5, 4, 3][size], o);
        const on = (u) => { const f = u * (line.length - 1.001), q = Math.floor(f), p = placed.bent(u, _v); return { x: p.x, y: p.y, z: p.z, r: mix(placed[q].r, placed[q + 1].r, f - q) }; };     // (where its middle is, and how thick: as `tube` draws it)
        // what hangs from an arm: salt, dripped off it drop by drop, or weed the last flood left there
        if (hung && (size === 1 || size === 2) && line[0].y > 0.1) for (let n = Math.floor((hung > 0.4 ? [0, 5, 2][size] : 2) * random()); n > 0; n--) {
          const f = 0.1 + 0.85 * random(); for (let m = hung > 0.4 ? 1 + 2 * random() : 2 + 2 * random(); m > 0; m--) {
            const u = Math.min(1, f + (m - 1.5) * 0.02), { x, y, z, r } = on(u), l = hung > 0.4 ? 0.02 + 0.055 * random() ** 2 : 0.05 + 0.12 * random(), c = (random() - 0.5) * 0.03, R = hung > 0.4 ? 0.0035 + 0.05 * l : 0.0032;
            const down = [[0, 1], [0.55, 0.55], [1, 0.08]].map(([d, k]) => ({ x: x + c * d * d, y: y - r * 0.55 - l * d, z: z + c * d, r: R * k })), how = { own: 0, lobes: 0, limb: () => [mix(trail[0], trail[1], u), bend, i, hung] }; fine.tube(down, hung > 0.4 ? 1 : 2, 3, how); plain.tube(down, 1, 3, how);
          }
        }
        // a flat, steady place on a thick arm: something could land there
        if (size === 1) for (let q = 1; q < line.length - 1; q++) { const p = line[q], a = line[q - 1], b = line[q + 1]; if (p.r > 0.011 && Math.abs(b.y - a.y) < 0.55 * Math.hypot(b.x - a.x, b.z - a.z)) t.perches.push({ x: t.x + p.x, y: t.y + p.y + p.r * 0.94, z: t.z + p.z }); }
        // (its middle line, for how it comes to lie, and what then grows on it)
        if (size < 3) for (let u = 0; u < 1; u += 0.12) { const p = on(u); if (p.y > t.y - 0.02) t.bones.push({ x: p.x - t.x, y: p.y - t.y, z: p.z - t.z, r: p.r, trail: mix(trail[0], trail[1], u), bend }); }
      });
      for (const b of t.bones) ctx.spikes.push({ x: t.x + b.x, y: t.y + b.y, z: t.z + b.z, r: b.r });
      while (t.perches.length > 3) t.perches.splice(Math.floor(random() * t.perches.length), 1);
      // the salt its foot is cased in: a lumpy collar, higher on one side
      const h = 0.03 + 0.035 * random(), prof = [[2.5, 0.03, -0.02], [2, 0.018, 0.22], [1.6, 0.01, 0.55], [1.36, 0.005, 0.88], [1.16, 0.002, 1], [0.8, 0, 0.7]], lump = (A, k) => 1 + 0.17 * Math.sin(2 * A + own + k) + 0.1 * Math.sin(3 * A - own * 2 + k * 2) + 0.05 * Math.sin(5 * A + own * 5 + k * 3);
      for (const [skin, n] of [[fine, 16], [plain, 9]]) skin.sheet(5, n, (k, j) => { const A = -j / n * TAU, [m, more, up] = prof[k], r = (t.thick * m + more) * (k < 3 ? lump(A, k * 0.5) : 1 + 0.4 * (lump(A, 1) - 1)), x = t.x + Math.cos(A) * r, z = t.z + Math.sin(A) * r; return [x, (k < 5 ? land.at(x, z) : t.y) + (k ? h * up * (0.75 + 0.4 * Math.sin(A + own)) * lump(A, 0.3) : -0.006), z]; }, (k, j) => [own + k * 0.02, j / n, 0.02, 0.03], () => [0, 0, i, 1]);
      t.fine = [begun[0], fine.m]; t.plain = [begun[1], plain.m]; t.glass = [begun[2], glass.m]; t.as = 'plain'; t.reach += 2 * Math.abs(water[i] - t.y);      // (its likeness hangs as far under the water as it stands over it)
      // what stops the jelly and the bugs: its trunk
      const line = limbs[0].line.filter((p, k, L) => k < 2 || (p.y < 0.55 && k < L.length)), post = new Skin(); post.tube(line.map((p) => ({ ...p, r: p.r * 1.06 })), line.length * 2, 8, { own: 0, lobes: 0, limb: () => [0, 0, 0, 0] });
      const m = t.post = new THREE.Mesh(post.geometry(), hidden); m.name = 'a dead tree'; m.position.set(t.x, t.y, t.z); m.userData.noCollide = true; m.userData.noCameraFade = false; root.add(m);      // (the camera goes through it: what is in the way thins out, CLEAR)
      t.long = line[line.length - 1].y;
    });
    // the ones that will fall, in the order the river comes to them
    this.fallers = this.trees.filter((t) => t.falls.length).sort((a, b) => land.whenAt(a.x, a.z) - land.whenAt(b.x, b.z));
    this.solids = [...this.trees.map((t) => t.post), ...deep.over]; this.over = deep.over; this.deep = deep;

    const own = Object.assign(uniforms, { uFoot: { value: foot }, uFell: { value: this.fell }, uFed: { value: this.fed }, uWater: { value: water }, uWoodA: { value: lit('shore-wood-a', '#4d4a4a') }, uWoodB: { value: lit('shore-wood-b', '#d8d2c6') }, uWeed: { value: lit('shore-wood-weed', '#7d7a66') } });
    const put = (g, m, name) => { const M = new THREE.Mesh(g, m); M.name = name; M.frustumCulled = false; M.userData.noCollide = M.userData.noCameraFade = true; root.add(M); return M; };
    const after = fine.join(plain); for (const t of this.trees) t.plain = t.plain.map((k) => k + after);
    this.mesh = put(fine.geometry(), new THREE.ShaderMaterial({ name: 'dead trees', vertexShader: TREE_VERTEX, fragmentShader: TREE_FRAGMENT, uniforms: own }), 'dead trees'); this.mesh.userData.branches = true;
    const { renderOrder, ...laid } = LIKENESS;
    this.glass = put(glass.geometry(), new THREE.ShaderMaterial({ name: 'dead trees in the water', defines: { GLASS: 1 }, vertexShader: TREE_VERTEX, fragmentShader: TREE_FRAGMENT, uniforms: own, side: THREE.BackSide, ...laid }), 'dead trees in the water'); this.glass.renderOrder = renderOrder;
    // (what is drawn is laid out of all there is: at most every tree fine)
    this.all = [this.mesh, this.glass].map((m, k) => { const g = m.geometry, all = g.index.array; g.setIndex(new THREE.BufferAttribute(new Uint16Array(k ? all.length : after), 1).setUsage(THREE.DynamicDrawUsage)); return all; }); this.redraw();
    // their shadows, in a scene of their own
    this.shades = new THREE.WebGLRenderTarget(1024, 1024, { format: THREE.RedFormat, depthBuffer: false, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); uniforms.uTrees.value = this.shades.texture;
    const s = new THREE.Mesh(rough.geometry(), new THREE.ShaderMaterial({ name: 'dead trees\' shadows', vertexShader: SHADE_VERTEX, fragmentShader: 'varying float vFar; void main() { gl_FragColor = vec4(1.0 - 0.4 * smoothstep(0.0, 1.2, vFar)); }', uniforms: own, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    s.frustumCulled = false; this.dark = new THREE.Scene(); this.dark.add(s); this.eye = new THREE.OrthographicCamera(); this.stale = true;

    this.life = Object.entries(LIFE).map(([name, kind], k) => { const M = livingMesh(kind, uniforms, DRAWN, rng(seed + 213 + k)); M.mesh.name = name; suitShore(M.mesh.material, kind); M.mesh.material.uniforms.uFar.value.set(1.8, 2.5); root.add(M.mesh); return { ...M, spots: [] }; });
    this.dust = new Dust(root, uniforms);
    this.t = 0; this.wait = 0; this.breeze = 5; this.bare = null; this.sleep();   // (`bare`: what the bugs crawl over with every tree standing)
    bus.on('land', ({ pos, drop }) => { if (drop > 0.08) this.shake(pos, Math.min(1, drop * 4)); });
    bus.on('impact', ({ pos }) => { if (!this.landing) this.shake(pos, 0.5); });
  }

  // which trees the camera sees, and how finely; one goes over a little later than it came, so that it does not go to and fro
  look(camera) {
    camera.updateMatrixWorld(); _seen.setFromProjectionMatrix(_view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth); let turned = false;
    for (const t of this.trees) { _ball.center.set(t.x, t.y, t.z); _ball.radius = t.reach; const as = !_seen.intersectsSphere(_ball) ? '' : _ball.distanceToPoint(camera.position) < PLAIN + (t.as === 'fine' ? 0.15 : 0) ? 'fine' : 'plain'; if (as !== t.as) { t.as = as; turned = true; } }
    if (turned) this.redraw();
  }
  redraw() {
    [this.mesh, this.glass].forEach((m, k) => {
      const { index } = m.geometry; let n = 0; for (const t of this.trees) if (t.as) { const [a, b] = k ? t.glass : t[t.as]; index.array.set(this.all[k].subarray(a, b), n); n += b - a; }
      index.clearUpdateRanges(); index.addUpdateRange(0, n); index.needsUpdate = true; m.geometry.setDrawRange(0, n); m.visible = n > 0;
    });
  }

  // the dark at their feet, and either side of the root
  shade(q, px, m) {
    for (const t of this.trees) { const r = t.thick * 4.2, g = q.createRadialGradient(px(t.x), px(t.z), r * 0.2 * m, px(t.x), px(t.z), r * m); g.addColorStop(0, '#009000'); g.addColorStop(1, '#000'); q.fillStyle = g; q.fillRect(px(t.x) - r * m, px(t.z) - r * m, 2 * r * m, 2 * r * m); }
    this.deep.shade(q, px, m);
  }

  // where a point of a tree (about its foot, as it grew) is once the tree has gone `a` radians over: `stood`, here
  gone(t, p, a, out) { const l = p.x * t.dx + p.z * t.dz - t.turn, s = Math.sin(a), c = Math.cos(a), k = l * c + p.y * s - l; return out.set(t.x + p.x + t.dx * k, t.y + p.y * c - l * s, t.z + p.z + t.dz * k); }
  // how far over it comes to rest: until its trunk is on the ground, or it is held up on its arms
  rest(t) {
    for (let a = 0.7; a < 1.9; a += 0.02) for (const b of t.bones) { const under = this.land.at(this.gone(t, b, a, _v).x, _v.z) + b.r * 0.8 - _v.y; if (b.trail < 0.06 ? b.y > 0.12 && under > 0 : under > 0.12 + 0.12 * t.tall) return a; }
    return 1.9;
  }
  // m from a point to a tree lying (or about to lie) that way, over this much of its length
  off(t, dx, dz, x, z, much = 1) { const u = Math.max(0, Math.min(t.tall * much, (x - t.x) * dx + (z - t.z) * dz)); return Math.hypot(t.x + dx * u - x, t.z + dz * u - z); }

  tick(run, dt) {
    if (!(dt > 0)) return; this.t += dt; this.wait -= dt; const P = run.player.position;
    // the river has come to one, and nothing else is falling: it lets go, away from the jelly
    if (this.wait <= 0) for (const t of this.fallers) {
      if (t.state || t.lives || !this.open[t.by] || this.awakeAt(t.x, t.z) < 0.6) continue;
      const a = t.falls.find((w) => this.off(t, Math.cos(w), Math.sin(w), P.x, P.z) > 0.42); if (a === undefined) continue;
      t.dx = Math.cos(a); t.dz = Math.sin(a); t.rest = this.rest(t); t.state = 'creaks'; t.since = 0; for (const p of t.perches) { const k = this.perches.indexOf(p); if (k >= 0) this.perches.splice(k, 1); } t.over = t.speed = 0; this.wait = Infinity; this.say('tree-creak', t, 0.7); break;
    }
    for (const t of this.trees) {
      const o = t.i * 4, F = this.fell; if (!t.state && !t.swing && !t.swung) continue;
      let push = 0; t.since += dt;
      if (t.state === 'creaks') { push = 1.6 * Math.sin(t.since * 21) * Math.min(1, t.since); if (Math.random() < dt * 14) this.shed(t, 1, 0.3); if (t.since > 0.9) { t.state = 'falls'; t.since = 0; t.post.visible = false; this.say('tree-creak', t, 1); } }
      if (t.state === 'falls') {
        const pull = GO * GO * Math.sin(t.over + LET); t.speed += pull * dt; t.over += t.speed * dt; push = -0.55 * pull;
        if (t.over >= t.rest) { t.over = t.rest; t.swung += 0.75 * t.speed; if (t.speed > 0.7) { this.lands(t); t.speed *= -0.17; } else { t.speed = 0; t.state = 'lies'; t.since = 0; this.wait = 1.5 + 3 * this.random(); this.feeds(t); } }
        this.stale = true;
      }
      // its arms, on their own springs
      t.swung += (push - 130 * t.swing - 4.5 * t.swung) * dt; t.swing += t.swung * dt; if (Math.abs(t.swing) + Math.abs(t.swung) < 0.0006) t.swing = t.swung = 0; else if (t.state) this.stale = true;
      F[o] = t.dx; F[o + 1] = t.dz; F[o + 2] = t.over; F[o + 3] = Math.max(-0.35, Math.min(0.35, t.swing));
      if (t.state === 'lies') { this.fed[t.i] = smooth(4, 40, t.since); if (!t.down && this.off(t, t.dx, t.dz, P.x, P.z, 0.7) > 0.14) this.lay(t); }
    }
    // they creak a hair when the wind takes them, the nearest one to the jelly
    if ((this.breeze -= dt) <= 0) { this.breeze = 6 + 9 * this.random(); const t = this.trees.reduce((a, b) => (Math.hypot(b.x - P.x, b.z - P.z) < Math.hypot(a.x - P.x, a.z - P.z) ? b : a)); if (!t.state && Math.hypot(t.x - P.x, t.z - P.z) < 2.2) this.say('tree-creak', t, 0.2); }
  }
  say(what, t, hard) { bus.emit('shore_sound', { what, pos: _w.set(t.x, t.y + 0.3 * t.tall, t.z).clone(), hard }); }

  wake(i, at_) { this.open[i] = true; this.elder.wake(i, at_); }      // (its river is on its way)

  // something heavy came down by it: its arms quiver, and salt sifts off them
  shake(pos, hard) { for (const t of this.trees) { const d = Math.hypot(t.x - pos.x, t.z - pos.z); if (d > 0.9 || t.state === 'falls') continue; const k = hard * smooth(0.9, 0.2, d); if (!t.state) { t.dx = (t.x - pos.x) / (d || 1); t.dz = (t.z - pos.z) / (d || 1); } t.swung += 1.1 * k; this.shed(t, Math.round(34 * k), 1); } }
  shed(t, many, wide) { for (let i = 0; i < many; i++) { const b = t.bones[Math.floor(this.random() * t.bones.length)], r = () => (this.random() - 0.5) * 0.12 * wide; if (b.y < 0.12) continue; this.gone(t, b, t.over, _v); this.dust.add(_v.x, _v.y - b.r, _v.z, r(), -0.02, r(), i % 4 ? 0.004 + 0.005 * this.random() : 0.04 + 0.03 * this.random()); } }

  // it comes down: dust along its length, a pulse in the cracks under it, and rings on any water there
  lands(t) {
    const R = this.random; this.landing = true; this.say('tree-fall', t, Math.min(1, 0.45 + 0.45 * t.tall));
    for (let i = 0; i < 90; i++) { const b = t.bones[Math.floor(R() * t.bones.length)], s = R() < 0.5 ? -1 : 1, v = 0.12 + 0.3 * R(); this.gone(t, b, t.over, _v); this.dust.add(_v.x, this.land.at(_v.x, _v.z) + 0.01, _v.z, -t.dz * s * v + t.dx * 0.1, 0.05 + 0.25 * R(), t.dx * s * v + t.dz * 0.1, i % 2 ? 0.004 + 0.005 * R() : 0.06 + 0.07 * R()); }
    for (const u of [0.15, 0.55, 0.95]) { const x = t.x + t.dx * t.tall * u, z = t.z + t.dz * t.tall * u; this.weave.pulse(x, z, 1.3); this.weave.spot(this.weave.press, x, z, 0.16, 0.8); this.ripples?.push(x, z, 0.05, 1.2); }
    bus.emit('impact', { pos: new THREE.Vector3(t.x + t.dx * t.tall * 0.6, t.y, t.z + t.dz * t.tall * 0.6), size: 0.12 }); this.landing = false;
  }
  // what will come up along it, and when: on its trunk and its thick arms, and beside them (on one that lives: up its arms and round its foot, and there already)
  feeds(t) {
    const R = this.random, low = t.bones.filter(t.lives ? (b) => b.trail > 0.05 && b.r > 0.007 : (b) => b.r > 0.011 && b.y > 0.03 && this.gone(t, b, t.over, _v).y - this.land.at(_v.x, _v.z) < 0.16);
    this.life.forEach((L, k) => { let b; for (let i = 0; i < ALONG && low.length; i++) {
      if (i % 3 === 0) b = low[Math.floor(R() * low.length)]; const on = i % 7 < (k ? 5 : 3), s = R() < 0.5 ? -1 : 1; this.gone(t, b, t.over, _v); if (t.lives && !on) { const a = R() * TAU, d = t.thick * (2.4 + 2.4 * R()); _v.set(t.x + Math.cos(a) * d, 0, t.z + Math.sin(a) * d); } const o = t.lives ? 0 : on ? s * 0.5 * b.r * R() : s * (b.r + 0.012 + 0.05 * R()), l = t.lives ? 0 : (R() - 0.5) * 0.07, x = _v.x - t.dz * o + t.dx * l, z = _v.z + t.dx * o + t.dz * l;
      L.spots.push({ x, y: on ? Math.max(_v.y + b.r * 0.82, this.land.at(x, z)) : this.land.at(x, z), z, size: 0.8 + 0.9 * R(), yaw: R() * TAU, lx: (R() - 0.5) * 0.4, lz: (R() - 0.5) * 0.4, own: R(), born: t.lives ? -9 : this.t + 3 + 26 * R() });
    } });
  }
  // and it is there to be walked round, jumped on and crawled over
  lay(t) {
    const m = t.post, C = this.shore?.crawl; if (!C) return; t.down = true;
    m.quaternion.setFromAxisAngle(_v.set(t.dz, 0, -t.dx), t.over); m.position.copy(this.gone(t, { x: 0, y: 0, z: 0 }, t.over, _w)); m.userData.crawl = true; m.visible = true;
    this.bare ||= C.over.slice(); C.lay(m);
  }

  update(dt, { shore, renderer, camera, low }) {
    this.elder.update(dt);
    if (!this.shore) renderer.domElement.addEventListener('webglcontextrestored', () => { this.stale = true; });     // (a picture drawn here is lost with the graphics: gpu-recovery.js)
    this.shore = shore; this.ripples = shore.ripples; this.dust.scale.value = renderer.getDrawingBufferSize(shore.size).y;
    if (this.stale && this.drawn !== renderer.info.render.frame) {      // (once for every frame that is seen: stories step through whole falls without one)
      this.stale = false; const was = renderer.getRenderTarget(), a = renderer.getClearAlpha(), auto = renderer.autoClear; renderer.getClearColor(_was);
      renderer.setRenderTarget(this.shades); renderer.setClearColor(_black, 0); renderer.autoClear = true; renderer.render(this.dark, this.eye); renderer.setRenderTarget(was); renderer.setClearColor(_was, a); renderer.autoClear = auto; this.drawn = renderer.info.render.frame;
    }
    this.look(camera); const C = camera.matrixWorld.elements;
    for (const L of this.life) {
      let n = 0; const A = L.data.array;
      for (const s of L.spots) {
        if (n === DRAWN) break; if (s.born > this.t || low && s.own > 0.5) continue; const dx = s.x - C[12], dy = s.y - C[13], dz = s.z - C[14]; if (dx * C[8] + dy * C[9] + dz * C[10] > 0 || dx * dx + dz * dz > 6.3) continue;
        const u = Math.min(1, (this.t - s.born) / 4), o = 8 * n++; A[o] = s.x; A[o + 1] = s.y; A[o + 2] = s.z; A[o + 3] = s.size * (1 - (1 - u) ** 3); A[o + 4] = s.yaw; A[o + 5] = s.lx; A[o + 6] = s.lz; A[o + 7] = s.own;
      }
      if (n || L.mesh.geometry.instanceCount) { L.mesh.geometry.instanceCount = n; upload(L.data, n * 8); }
    }
  }

  // where a Wasp nest can hang (stage3.js `nests` says how a spot is written): against a trunk or a low arm with its top half a metre up, clear of all other wood and of the ground, on a
  // tree that will never fall. The best place on each, the clearest trees first. (`wide`, `tall`: how far out from its middle a nest reaches, and its height, m)
  nestSpots(wide, tall, most = 6) {
    const half = tall / 2, wood = this.trees.flatMap((t) => t.bones.map((b) => ({ x: t.x + b.x, y: t.y + b.y, z: t.z + b.z, r: b.r }))), out = [];
    for (const t of this.trees) if (!t.falls.length) {
      let best = null;
      for (const b of t.bones) if (b.r > 0.012 && b.y > 0.4 && b.y < 0.58) for (let i = 0, near = wood.filter((p) => Math.abs(p.x - t.x - b.x) < 0.45 && Math.abs(p.z - t.z - b.z) < 0.45); i < 16; i++) {
        const c = Math.cos(i / 16 * TAU), s = Math.sin(i / 16 * TAU), x = t.x + b.x + c * b.r, y = t.y + b.y, z = t.z + b.z + s * b.r, X = x + c * wide, Y = y - half, Z = z + s * wide;
        if (Math.max(Math.abs(X), Math.abs(Z)) > PLAY - 0.35 || Math.hypot(X, Z) < 1.2) continue;      // (not over the Stillclaw's hill)
        let low = 9, high = -9; for (let k = 0; k < 8; k++) { const h = this.land.at(X + wide * Math.cos(k), Z + wide * Math.sin(k)); low = Math.min(low, h); high = Math.max(high, h); }
        if (Y - half - high < 0.05 || y - low > 0.6 || this.rooted.some((p) => p.x !== t.x && Math.hypot(p.x - X, p.z - Z) < p.r + wide)) continue;
        let room = 9; for (const p of near) room = Math.min(room, Math.hypot(Math.max(0, Math.hypot(p.x - X, p.z - Z) - p.r) / wide, (p.y - Y) / half));      // (1: only touches it)
        if (room > 0.8 && room > (best?.room ?? 0)) best = { room, on: 'a dead tree', at: [x, y, z], out: [c, s] };
      }
      if (best) out.push(best);
    }
    out.sort((a, b) => b.room - a.room); return out.filter((p, i) => !out.slice(0, i).some((q) => Math.hypot(q.at[0] - p.at[0], q.at[2] - p.at[2]) < 0.8)).slice(0, most);
  }

  // a new night: they all stand
  sleep() {
    this.elder.sleep();
    for (const t of this.trees) { Object.assign(t, { state: '', since: 0, over: 0, speed: 0, swing: 0, swung: 0, down: false, dx: 1, dz: 0 }); t.post.position.set(t.x, t.y, t.z); t.post.quaternion.identity(); t.post.visible = true; t.post.userData.crawl = false; for (const p of t.perches) if (!this.perches.includes(p)) this.perches.push(p); }
    if (this.bare) this.shore.crawl.over.set(this.bare);
    this.fell.fill(0); this.fed.fill(0); for (const L of this.life) L.spots.length = 0; this.open.fill(false); for (const t of this.trees) if (t.lives) { this.fed[t.i] = 1.6; this.feeds(t); } this.wait = 1; this.stale = true;
  }
}

// --- the deep root ----------------------------------------------------------------------
// One old root from the bog's corner to the hill, in two strands wound about each other: where one goes down into the salt the other has come up, so the eye
// is never left without it. Rootlets feel out from them into the cracks. `over`: a low smooth bank as high as they are, no one sees it, that jelly and bugs walk on
function buildRoot({ root, land, uniforms, stain, seed, rooted }) {
  const random = rng(seed + 220), R = (a, b) => a + (b - a) * random(), n = noise(rng(seed + 221)), { at, home } = land, line = [];
  // from the bog in: its way, a little off the road's own line, and how far along it is
  const way = land.deepRoot.filter(([x, z]) => Math.hypot(x, z) > 0.52).reverse(); way.unshift([way[0][0] + home.sx * 0.05, way[0][1] + home.sz * 0.05]);
  let s = 0; way.forEach(([x, z], i) => { const [a, b] = way[Math.max(0, i - 1)], [c, d] = way[Math.min(way.length - 1, i + 1)], l = Math.hypot(c - a, d - b) || 1; if (i) s += Math.hypot(x - a, z - b); const o = 0.06 * Math.sin(s * 2.7 + seed) + 0.1 * n(s / 0.5, 3.3); line.push({ x: x - (d - b) / l * o, z: z + (c - a) / l * o, dx: (c - a) / l, dz: (d - b) / l, s }); });
  const long = s, ends = (v) => smooth(0, 0.42, v) * smooth(long, long - 0.2, v), wave = (v) => 0.5 + 0.5 * Math.sin(TAU * (v / 0.86 + 0.14 * Math.sin(v * 2.1 + seed)));
  // each strand: how far to one side it lies, how high its back stands over the salt (under it where it dives), and half how thick it is
  const strands = [
    { off: (v) => 0.018 * Math.sin(v * 5.3 + seed), back: (v) => -0.022 + 0.057 * wave(v) ** 0.75 * ends(v), thick: (v) => (0.05 - 0.008 * v / long + 0.014 * n(v / 0.13, 5.5)) * (0.78 + 0.22 * wave(v)), sides: 12 },
    { off: (v) => 0.062 * Math.sin(v * 3.9 + seed * 2), back: (v) => -0.02 + 0.046 * (1 - wave(v)) ** 0.75 * ends(v), thick: (v) => (0.036 - 0.006 * v / long + 0.012 * n(v / 0.11, 9.5)) * (0.75 + 0.25 * (1 - wave(v))), sides: 9 },
  ];
  const S = new Skin(), put = (path, nu, nv, lobes) => S.tube(path, nu, nv, { own: random() * 40, lobes, limb: (u) => { const q = path[Math.round(u * (path.length - 1))]; return [stain(q.x, q.z), q.s / long, q.s, 0]; } });
  for (const T of strands) { put(line.map((p) => { const o = T.off(p.s), x = p.x - p.dz * o, z = p.z + p.dx * o, r = T.thick(p.s); return { x, z, y: at(x, z) + T.back(p.s) - r, r, s: p.s }; }), Math.round(long / 0.034), T.sides, 0.1); }
  for (let i = 0; i < 14; i++) {
    const p = line[Math.floor((i + 0.2 + 0.6 * random()) / 14 * line.length)], hand = i % 2 ? 1 : -1, far = R(0.14, 0.32), r = R(0.009, 0.014), a0 = Math.atan2(p.dz, p.dx) + hand * R(0.35, 0.8), bend = hand * R(-0.2, 0.9), T = strands[+(wave(p.s) < 0.5)]; let x = p.x - p.dz * T.off(p.s), z = p.z + p.dx * T.off(p.s);
    put(Array.from({ length: 9 }, (_, k) => { const u = k / 8, w = r * (1 - 0.86 * u); if (k) { const a = a0 + bend * u + 0.5 * Math.sin(i + k * 1.3); x += Math.cos(a) * far / 8; z += Math.sin(a) * far / 8; } return { x, z, y: at(x, z) + w * (0.35 - 1.5 * u * u), r: w, s: p.s }; }), 9, 5, 0);
  }
  // the last of the great roots the jelly left the bog by: over the edge behind where it comes in, down in one long arc, over the foot of the wall and into the salt where play ends (3.6 m): so nothing that plays can come to it (act-arrival.js)
  const DOWN = [[4.53, -0.12], [4.36, 0.1], [4.18, 0.16], [4.0, 0.15], [3.85, 0.17], [3.74, 0.12], [3.665, 0.07], [3.64, 0.0], [3.625, -0.1]], thick = LOOK.num('arrive-root-thick', 0.085), side = 0.05;
  const down = DOWN.map(([l, up], i) => { const o = side * Math.sin(i * 1.1 + seed), x = home.sx * l - home.sz * o, z = home.sz * l + home.sx * o; return { x, z, y: at(Math.max(-HALF, Math.min(HALF, x)), Math.max(-HALF, Math.min(HALF, z))) + up, r: thick * (1.12 - 0.06 * i), s: long * 0.45 }; });
  for (let g = 0; g < 2; g++) for (let i = 1; i < down.length - 1; i++) down[i].y = (down[i - 1].y + 2 * down[i].y + down[i + 1].y) / 4;
  put(down, 26, 10, 0.1); put(down.map((p, i) => { const a = i * 1.15 + seed, r = p.r * 0.45; return { ...p, x: p.x + Math.cos(a) * p.r * 0.8, y: p.y + Math.sin(a) * p.r * 0.75, z: p.z - Math.cos(a) * p.r * 0.8 * home.sx * home.sz, r }; }), 20, 6, 0.08);
  const elder = new ElderRoot(uniforms, long, brightIn('shore', 0.6)); elder.line = line.map((p) => [p.x, p.z]);      // (the Elderbell's light in it, as in the other lands: elder-root.js)
  const g = S.geometry(), m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'the deep root', uniforms: Object.assign(uniforms, { uElderLight: { value: lit('elder-root', '#8fe6d6') }, uRootA: { value: lit('shore-root-a', '#2a211c') }, uRootB: { value: lit('shore-root-b', '#8b8177') } }),
    vertexShader: `${HEAD}${SHARED}attribute vec4 aSkin, aLimb; varying vec3 vAt, vN; varying vec4 vSkin, vLimb; void main() { vAt = position; vN = normal; vSkin = aSkin; vLimb = aLimb; vec4 mvPosition = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;${TAIL}}`,
    fragmentShader: `${PIXEL}${SHARED}${SKY}${GRAIN}${ROOT}varying vec3 vAt, vN; varying vec4 vSkin, vLimb; uniform sampler2D uPaint, uTrees, uLand; uniform vec3 uElderLight, uRootA, uRootB, uSaltA, uSaltB, uMossy, uRoot;
      void main() {
      #include <logdepthbuf_fragment>
      vec3 eye = cameraPosition - vAt, n = normalize(vN); float far = length(eye), s = vLimb.z, hill = vLimb.y, bog = vLimb.x, up = vAt.y - texture2D(uLand, onMap(vAt.xz)).r; vec4 w = texture2D(uWeave, onMap(vAt.xz)), b = texture2D(uNoise, vAt.xz * 2.3), c = texture2D(uNoise, vAt.xz * 9.0 + vAt.y * 5.0);
      vec2 g = vec2((1.0 - abs(1.0 - 2.0 * fract(vSkin.y + vSkin.x * 0.5))) * 3.1416 * vSkin.w, vSkin.x) * 0.8; float h = heightAt(g), fibre = fibreAt(g), split = splitAt(g) * smoothstep(0.004, 0.014, vSkin.z), flat_ = n.y;
      n = rough(n, vAt, g, h, 1.5 * (1.0 - smoothstep(1.2, 2.8, far)));
      vec3 col = mix(uRootA, uRootB, clamp(0.12 + 0.75 * hill + 1.3 * (fibre - 0.5) + 0.7 * (b.g - 0.5), 0.0, 1.0)) * (1.0 - 0.75 * split);
      col = mix(col, uMossy * (0.2 + 1.5 * c.b * c.b + 0.5 * (fibre - 0.4)) * (1.0 - 0.5 * split), smoothstep(0.5, 0.78, bog * 0.7 + 0.35 * flat_ * b.r + 0.6 * (c.g - 0.5)) * 0.9);
      // the salt: heaped along where it goes in, caked on its back, more of it the further from the bog
      float cake = smoothstep(0.5, 0.64, 0.3 + (0.12 + 0.5 * hill) * smoothstep(-0.2, 0.7, flat_) + 0.75 * (b.g - 0.5) + 0.6 * (c.g - 0.5) - 0.35 * split - 0.9 * bog), hem = smoothstep(0.016, 0.002, up + 0.012 * (c.g - 0.5)) * (1.0 - 0.9 * smoothstep(0.3, 0.6, bog)), salt = max(cake * 0.92, hem);
      n = normalize(n + salt * vec3(c.g - 0.5, 0.25, c.a - 0.5) * 1.1); col = mix(col, uSaltB * (0.55 + 0.75 * c.b), salt);
      vec4 paint = texture2D(uPaint, onMap(vAt.xz)); float dark = max(paint.g * 0.5, texture2D(uTrees, onMap(vAt.xz), 1.6).r); col *= lightOn(vAt, n, dark) * (0.55 + 0.45 * smoothstep(-0.002, 0.014, up));
      // what is left alive in it: a little light down in its splits, that a pulse in the cracks wakes, and that goes by itself toward the hill now and then
      float run = fract(uT * 0.09) * 5.4 - 0.6 - s, goes = smoothstep(-0.06, 0.03, run) * exp(-max(0.0, run) * 3.0), calm = 1.0 - 0.85 * smoothstep(0.05, 0.4, w.b);
      float sap = split * split * (1.0 - 0.8 * salt) * smoothstep(0.42, 0.66, texture2D(uNoise, vec2(s * 0.9, 0.71)).g + 0.2 * goes + 0.3 * w.r); col += uRoot * uEmit * calm * (sap + 0.03 * (1.0 - salt)) * smoothstep(0.004, 0.02, vSkin.z) * (0.3 + 0.12 * sin(uT * 0.7 - s * 2.6) + 0.5 * goes + 1.4 * w.r);
      col += uElderLight * uEmit * calm * elderAt(s) * (1.8 * split + 0.3 * smoothstep(0.35, 0.7, fibre)) * (1.0 - 0.7 * salt) * smoothstep(0.004, 0.02, vSkin.z);
      col = mix(col, col * vec3(0.62, 0.52, 0.5), min(0.8, w.b)) + uCorrupt * uBlight * w.b * w.b * split * 0.6;
      col = mix(col, mistLit(vec3(0.0)), mistAt(vAt, max(0.0, up), texture2D(uGlowMap, onMap(vAt.xz)).a)); gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);${OUT}}`,
  }));
  m.name = 'the deep root'; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
  // the bank that is walked on: as high as whichever strand is higher there, and running out flat either side
  const bank = new THREE.BufferGeometry(), P = [], ix = [], M = 11, high = (p, o) => { let h = -0.012; for (const T of strands) { const e = (o - T.off(p.s)) / (T.thick(p.s) + 0.03); if (Math.abs(e) < 1) h = Math.max(h, (T.back(p.s) + 0.012) * (1 - e * e) - 0.012); } return h; };
  line.forEach((p, i) => { for (let j = 0; j < M; j++) { const o = (j / (M - 1) - 0.5) * 0.34, x = p.x - p.dz * o, z = p.z + p.dx * o; P.push(x, at(x, z) + (j % (M - 1) ? high(p, o) : -0.012), z); if (i && j) { const k = i * M + j; ix.push(k - M - 1, k - M, k - 1, k - M, k, k - 1); } } });
  bank.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); bank.setIndex(ix); bank.computeVertexNormals();
  const walk = new THREE.Mesh(bank, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })); walk.name = 'the deep root\'s back'; walk.userData.noCollide = walk.userData.noCameraFade = walk.userData.crawl = true; root.add(walk);
  for (let i = 0; i < line.length; i += 3) rooted.push({ x: line[i].x, z: line[i].z, r: 0.07, tall: 0.05 });
  return {
    elder, over: [walk], line, down: down.map(({ x, y, z, r }) => ({ x, y: y + r * 0.9, z })), mesh: m, triangles: g.index.count / 3,
    shade(q, px, k) { q.save(); q.lineCap = 'round'; q.filter = 'blur(4px)'; q.strokeStyle = '#005000'; q.lineWidth = 0.15 * k; q.beginPath(); for (const p of line) q.lineTo(px(p.x), px(p.z)); q.stroke(); q.restore(); },
  };
}
