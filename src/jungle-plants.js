// The jungle's plants: their shapes, what they answer to, and where they grow. A new plant is one entry in PLANTS.
//
// Each shape is made once from code, in two poses (at rest, and open), as sheets bent through space (`sheet`).
// `open` says what opens it (jungle-shader.js): [at rest, by a pulse's glow, by nectar, shut by fear].
// Drawing: one draw per kind. Plants are sorted into patches of land, and only the plants in view, of the patches in view, are copied into
// the kind's buffer (Meadow.update), so what a phone draws follows the view, not the size of the jungle. A way off they are flat pictures (jungle-pictures.js).
import * as THREE from 'three';
import { HALF, PLAY, rng, smooth } from './jungle-land.js';
import { livingMaterial } from './jungle-shader.js';
import { upload } from './batch.js';
import { BAND, Pictures } from './jungle-pictures.js';

const TAU = Math.PI * 2;

// --- shapes --------------------------------------------------------------------------
export class Shape {
  constructor(fine = false) { this.fine = fine; this.at = []; this.open = []; this.uv = []; this.mat = []; this.index = []; this.joins = []; this.round = []; this.facing = []; this.part = []; this.leaf = 0; this.petal = [0, 0, 0]; }
  // leaf: which leaf of the plant is being made (1 on; 0: no leaf). petal: which petal of that leaf (1 on; 0: none), and where it is joined on (x, z).
  // From these the shader gives every plant leaves and petals of its own: how many, how big, which way (jungle-shader.js)
  // A sheet of nu x nv squares (nu may be a list of rows, 0..1: close together where it bends). f(u, v, open) gives a corner (x, y, z) in each
  // pose; mat(u, v): [bends, takes the plant's colour, light of its own]; facing: which way it is lit from, if not its own
  sheet(nu, nv, f, mat, uv = (u, v) => [v * 2 - 1, u], facing) {
    let rows = nu.length ? nu : Array.from({ length: nu + 1 }, (_, i) => i / nu);
    if (this.fine) { rows = rows.flatMap((u, i) => (i ? [(rows[i - 1] + u) / 2, u] : [u])); }   // (a computer on High: its curves twice as smooth)
    const from = this.at.length / 3, w = nv + 1;
    const same = (a, b) => [this.at, this.open].every((P) => Math.abs(P[a * 3] - P[b * 3]) + Math.abs(P[a * 3 + 1] - P[b * 3 + 1]) + Math.abs(P[a * 3 + 2] - P[b * 3 + 2]) < 1e-7);
    let closed = nv > 2;
    rows.forEach((u, i) => {
      for (let j = 0; j <= nv; j++) {
        const v = j / nv;
        this.at.push(...f(u, v, 0)); this.open.push(...f(u, v, 1)); this.uv.push(...uv(u, v)); this.mat.push(...mat(u, v)); this.part.push(this.petal[1], this.petal[2], this.leaf, this.petal[0]);
        if (facing) this.facing.push([from + i * w + j, facing]);
      }
      // where a row's ends meet (a stem's seam) or it comes to a point, it is lit as one
      const q = from + i * w, point = same(q, q + 1);
      if (same(q, q + nv)) this.joins.push(point ? Array.from({ length: w }, (_, j) => q + j) : [q, q + nv]); else closed = false;
    });
    for (let q = from; q < from + (rows.length - 1) * w; q++) if ((q - from) % w < nv) for (const t of [[q, q + 1, q + w], [q + 1, q + w + 1, q + w]]) if (!same(t[0], t[1]) && !same(t[1], t[2]) && !same(t[0], t[2])) this.index.push(...t);   // (none wasted on a point)
    if (closed) this.round.push([from, this.at.length / 3]);
    return this;
  }
  geometry(plant = true) {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    // lit as it stands open (the pose worth seeing)
    g.setAttribute('position', f(this.open, 3)); g.setIndex(this.index); g.computeVertexNormals();
    const n = g.attributes.normal, _n = new THREE.Vector3();
    for (const J of this.joins) { _n.set(0, 0, 0); for (const i of J) { _n.x += n.getX(i); _n.y += n.getY(i); _n.z += n.getZ(i); } _n.normalize(); for (const i of J) n.setXYZ(i, _n.x, _n.y, _n.z); }
    // a round thing is lit from outside all the way round, or it goes dark on top and its sides light up in stripes: what was wound inside out is turned
    if (plant) for (const [from, to] of this.round) {
      const mid = [0, 1, 2].map((k) => { let t = 0; for (let i = from; i < to; i++) t += this.open[i * 3 + k]; return t / (to - from); });
      let out = 0, up = 0;
      for (let i = from; i < to; i++) { out += n.getX(i) * (this.open[i * 3] - mid[0]) + n.getY(i) * (this.open[i * 3 + 1] - mid[1]) + n.getZ(i) * (this.open[i * 3 + 2] - mid[2]); up += n.getY(i) / (to - from); }
      const turned = Math.abs(up) > 0.8 ? Math.sign(up) : Math.sign(out);
      if (turned < 0) for (let i = 0; i < this.index.length; i += 3) if (this.index[i] >= from && this.index[i] < to) [this.index[i], this.index[i + 1]] = [this.index[i + 1], this.index[i]];
      for (let i = from; i < to; i++) { _n.fromBufferAttribute(n, i).multiplyScalar(turned); if (_n.y < 0.02) { _n.y = 0.02; _n.normalize(); } n.setXYZ(i, _n.x, _n.y, _n.z); }
    }
    for (const [i, d] of this.facing) n.setXYZ(i, ...d);
    g.setIndex(this.index); g.setAttribute('position', f(this.at, 3)); g.setAttribute('aOpen', f(this.open, 3)); g.setAttribute('aUv', f(this.uv, 2)); g.setAttribute('aMat', f(this.mat, 3)); g.setAttribute('aPart', f(this.part, 4));
    return g;
  }
}
export const mix = (a, b, k) => a + (b - a) * k;
export const turn = (a, x, y, z) => [x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a)];
export const blade = (u) => Math.sin(Math.PI * Math.pow(0.05 + 0.95 * u, 0.75));   // a leaf's outline
export const zig = (v, m) => Math.abs(v * m % 2 - 1);       // 0..1..0 round something ribbed

// n + 1 rows along an arch (rise and droop), packed where it bends most, so few triangles make a curve
function bends(n, rise, droop) {
  const M = 60, t = [0], way = (u) => Math.atan2(rise * 1.9 * Math.cos(u * 1.9) - 2 * droop * u, 1.24 * u ** 0.35);
  for (let i = 1; i <= M; i++) t.push(t[i - 1] + Math.abs(way(i / M) - way((i - 1) / M)) + 0.8 / M);
  return Array.from({ length: n + 1 }, (_, k) => { let i = 0; while (i < M && t[i] < t[M] * k / n - 1e-9) i++; return i / M; });
}
// a leaf arching out from the middle: rise, droop and fold are [at rest, open]. Each leans a little to its own side.
// wave: how its edges ripple · teeth: how deep it is notched (once every two rows) · twist: a blade turning over along its length
export function leaf(S, { yaw, len, wid, rise, droop, fold = [0.25, 0.25], nu = 6, nv = 2, stem = 0, outline = blade, base = 0, glow = 0, wave = 0, teeth = 0, twist = 0, aside = 0.08 }) {
  const own = Math.sin(yaw * 7.3), rows = stem ? [0, stem * 0.55, ...Array.from({ length: nu + 1 }, (_, i) => stem + (1 - stem) * i / nu)] : bends(nu, rise[0], droop[0]);
  S.sheet(rows, nv, (u, v, k) => {
    const s = stem ? Math.max(0, u - stem) / (1 - stem) : u, stalk = stem && u <= stem;
    const w = stalk ? 0.0016 : wid * Math.max(0, outline(s)) * (teeth ? 1 + teeth * Math.cos(Math.PI * nu * s) : 1), a = v * 2 - 1, A = Math.abs(a);
    const F = mix(fold[0], fold[1], k), R = mix(rise[0], rise[1], k), D = mix(droop[0], droop[1], k), flat = 1 / Math.hypot(1, F);
    const ripple = wave * w * A * A * Math.sin(s * 9 + own * 5 + (a > 0 ? 1.7 : 0));
    return turn(yaw, base + len * u ** 1.35 * 0.92 * mix(1, 0.96, k), len * (R * Math.sin(u * 1.9) - D * u * u) + (nv > 2 ? A ** 1.5 : A) * w * F * flat + ripple + a * w * twist * own * s, a * w * flat + aside * own * len * u * u);
  }, (u) => [0.12 + 0.88 * u, 1, glow * u], (u, v) => [v * 2 - 1, stem ? Math.max(0, (u - stem) / (1 - stem)) : u]);
}
// a fern's frond: an arching sheet, its leaflets cut out of it by the pixel (`cut: 'fern'`), folded a little along the rib
export function frond(S, { yaw, len, rise, droop, nu = 6, nv = 2 }) {
  const own = Math.sin(yaw * 7.3) * 0.1;
  S.sheet(bends(nu, rise[0], droop[0]), nv, (u, v, k) => {
    const a = v * 2 - 1, A = Math.abs(a), w = len * 0.4 * Math.pow(Math.max(0, Math.sin(Math.PI * (0.1 + 0.9 * u))), 0.8);
    return turn(yaw, len * u * 0.93 + 0.2 * w * A, len * (mix(rise[0], rise[1], k) * Math.sin(u * 1.9) - mix(droop[0], droop[1], k) * u * u) + w * mix(0.3, 0.6, k) * (A - 1.1 * A * A), a * w + own * len * u * u);
  }, (u) => [u, 1, 0]);
}
// a round stem along path(u, open) -> [x, y, z, r]
export function stem(S, path, { nu = 6, sides = 4, tinted = 1, glow = () => 0, uv = (u) => [0.5, u] } = {}) {
  S.sheet(nu, sides, (u, v, k) => {
    const [x, y, z, r] = path(u, k), a = v * TAU;
    return [x + Math.cos(a) * r, y + Math.sin(a * 2) * r * 0.2, z + Math.sin(a) * r];
  }, (u) => [u, tinted, glow(u)], uv);
}
// something round and closed: r(u) its outline from the bottom (0) to the top (1), in each pose
export function pod(S, [x, y, z], { r, tall, nu = 5, sides = 7, tinted = 1, glow = () => 0, bend = 1, hang = 0 }) {
  S.sheet(nu, sides, (u, v, k) => { const a = v * TAU, R = r(u, k); return [x + Math.cos(a) * R, y + (hang ? -1 : 1) * tall(k) * u, z + Math.sin(a) * R]; }, (u) => [bend, tinted, glow(u)], (u, v) => [Math.abs(v * 12 % 2 - 1), u]);
}

const LEAST = 0.55;   // where too much grows for a phone, the plants begin this much nearer at the most: none may grow up beside the jelly
const WEDGE = 2.1;   // a clover's lobe is cut out of one triangle, this many times as wide at its end as the lobe
export const ring = (S, n, random, f, wobble = 0.5) => { for (let i = 0; i < n; i++) { S.leaf = i + 1; f(i / n * TAU + (random() - 0.5) * wobble, i); } S.leaf = 0; };

// --- the plants ----------------------------------------------------------------------
// many: how many grow · size: [least, most] · where: how much it likes a spot, 0..1 (S: thick, wet, slope, `edge` 1 where a tall plant hides nothing, thread, `trail` 1 on the open ways along the main threads, the distance to the nearest Heartroot and pool)
// ripe(x, z, r): how big it is there, 0..1 of its size (r: by chance alone) · shuns(x, z): true where it may not stand ·
// wades: grows at the water's edge, and in it (S.bar: 1 on the river's gravel, by the water) ·
// whole: never a flat picture, however far off: what stands out, so its leaves would be seen to change places (jungle-pictures.js; nor is what hangs, for it is seen from below) ·
// hang: grows on the lip of a drop, this far back from its face (m), facing out · middles: those of its clumps, if they are known already ([x, z] each)
// tall: its height (m), over which it bows out of the jelly's way · far: how far off they begin to thin out, and how far off the last is gone (m; each shrinks away at a distance of its own) ·
// cut: how its leaves are cut out of their sheets (jungle-shader.js CUTS; a fern's `pairs` of leaflets) · sway: how it answers the jelly beside it: [how far it bows, how much leaf by leaf (the near ones first), how far its leaves swing aside, how far it is pressed down] · ring: how it settles again [how fast it swings, how far] · petals: 1 where a leaf's petals stand in a star round its stalk: the shader deals each leaf two to four · shape(S, random)
// Each corner of a jungle is one of these, dealt anew every time, and they run together in the middle. likes: how well a plant
// does there (`rest`: any plant not named) · cast: what it does to the colour of the moss and the leaves (red, green, blue)
export const REGIONS = {
  ferndeep: { cast: [0.72, 1.0, 1.3], rest: 0.45, likes: { veilfern: 2.4, skyfrond: 1.6, coilhead: 2.4, fingerfan: 2, tripling: 1, moongrass: 0.6 } },
  emberheath: { cast: [1.5, 1.02, 0.66], rest: 0.4, likes: { emberwhorl: 4, sipwell: 3, lantern: 1.6, bandsedge: 2.2, moongrass: 1.7, bankweave: 1 } },
  plumhollow: { cast: [1.36, 0.74, 1.45], rest: 0.4, likes: { umbraleaf: 4.5, hushbell: 1.8, puffcap: 2.2, mosscushion: 1.4, weeproot: 1.3, tripling: 0.6 } },
  reedmere: { cast: [0.98, 1.25, 0.82], rest: 0.45, likes: { beadreed: 3.5, sailleaf: 1.8, dewcup: 2.6, tripling: 1.4, bankweave: 1.2, mosscushion: 1 } },
};
export const PLANTS = {
  // Ferns that lift as a pulse goes by, and pass it on
  veilfern: {
    many: 1300, size: [0.28, 0.6], tall: 0.1, far: [3.0, 4.2], shade: 0.075, gap: 0.05, sway: [0.75, 0.85, 0.25, 0], ring: [4.5, 0.35],
    cut: 'fern', pairs: 13, tint: ['#4d6e58', '#6f8659'], glow: '#7fd0a8', open: [0, 1, 0.2, 0.6], veins: [0.9, 0.15],
    where: (S) => (1 - S.trail) * (0.8 * smooth(0.5, 0.8, S.thick) + 0.6 * S.edge) * (S.slope < 1.1 ? 1 : 0.15),
    shape: (S, r) => ring(S, 6, r, (yaw) => frond(S, { yaw, len: 0.16 + r() * 0.03, rise: [0.8 + r() * 0.3, 1.25], droop: [0.62, 0.5], nu: 5 })),
  },
  // and their giants, in the thickets
  skyfrond: {
    whole: true, many: 220, size: [0.6, 1.05], tall: 0.26, far: [3.6, 4.4], shade: 0.13, gap: 0.14, solid: true, sway: [0.28, 0.8, 0.15, 0], ring: [2.2, 0.22],
    cut: 'fern', pairs: 17, tint: ['#3f6a68', '#4d7f74'], glow: '#68c9bd', open: [0, 0.8, 0, 0.5], veins: [0.9, 0.2], bend: 1.6,
    where: (S) => (1 - S.trail) * S.edge * (S.slope < 1.2 ? 1 : 0),
    shape: (S, r) => ring(S, 6, r, (yaw) => frond(S, { yaw, len: 0.29 + r() * 0.03, rise: [1.0, 1.25], droop: [0.66, 0.55], nu: 8, nv: 4 }), 0.4),
  },
  // Broad plum leaves held folded like hands; a pulse spreads them, and shows the light inside
  umbraleaf: {
    whole: true, many: 560, size: [0.35, 0.75], tall: 0.1, far: [3.0, 4.2], shade: 0.07, gap: 0.07, sway: [0.25, 0.6, 0.9, 0], ring: [3.4, 0.2],
    cut: 'leaf', spots: 0.75, tint: ['#6d5670', '#58506b'], glow: '#c59ad0', open: [0.3, 1, 0.3, 0.8], veins: [1, 0.7], sheen: 0.9,
    where: (S) => (1 - S.trail) * (smooth(0.5, 0.75, S.thick) * smooth(1.6, 0.4, S.heart) + 0.7 * S.edge + 0.05) * (S.slope < 0.9 ? 1 : 0),
    shape: (S, r) => ring(S, 7, r, (yaw) => leaf(S, { yaw, len: 0.115 + r() * 0.035, wid: 0.027, rise: [1.15 + r() * 0.2, 0.7 + r() * 0.2], droop: [0.5, 0.45], fold: [1.5, 0.12], nu: 7, nv: 2, stem: 0.26, wave: 0.22 })),
  },
  // Great teal leaves that tip toward the light
  sailleaf: {
    whole: true, many: 130, size: [0.6, 1], tall: 0.19, far: [3.2, 4.4], shade: 0.11, gap: 0.15, solid: true, sway: [0.14, 0.7, 0.5, 0], ring: [1.8, 0.14],
    cut: 'leaf', dew: 0.35, tint: ['#2f5552', '#54705a'], glow: '#72cabd', open: [0.35, 0.8, 0, 0.7], veins: [0.9, 0.9], sheen: 1,
    where: (S) => (1 - S.trail) * S.edge * (S.slope < 1 ? 1 : 0),
    shape: (S, r) => ring(S, 6, r, (yaw) => leaf(S, { yaw, len: 0.22 + r() * 0.05, wid: 0.052, rise: [1.2, 0.85], droop: [0.6, 0.62], fold: [0.8, 0.15], nu: 12, nv: 4, stem: 0.3, wave: 0.2, teeth: 0.035 }), 0.4),
  },
  // Ember-tipped rosettes on the open slopes
  emberwhorl: {
    many: 420, size: [0.4, 0.8], tall: 0.08, far: [3.0, 4.2], shade: 0.055, gap: 0.08, sway: [0.4, 1, 0.1, 0], ring: [15, 0.22],
    tint: ['#5f7a62', '#80605f'], glow: '#d9958a', skin: ['blade', 'blade'], open: [0.2, 0.9, 0.4, 0.6], veins: [0.5, 0.6], sheen: 0.8,
    where: (S) => (1 - S.trail) * smooth(0.65, 0.3, S.thick) * (S.slope < 1.2 ? 0.7 : 0.1),
    shape: (S, r) => ring(S, 9, r, (yaw, i) => leaf(S, { yaw, len: 0.085 + 0.022 * (i % 3), wid: 0.01, rise: [1.1 + (i % 3) * 0.3, 0.65 + (i % 3) * 0.3], droop: [0.4, 0.5], fold: [1, 0.35], nu: 6, nv: 2, aside: 0.14, outline: (u) => (0.72 + 0.8 * u) * (1 - u ** 1.7) }), 0.2),
  },
  moongrass: {
    whole: true, many: 6400, size: [0.4, 1], tall: 0.045, far: [2.6, 3.6], shade: 0, tilt: 0.4, sway: [1.15, 0.35, 0, 0.05], ring: [10, 0.5],
    tint: ['#5a6b45', '#7c8a5a'], glow: '#a4d68f', skin: ['blade', 'blade'], open: [0, 0.6, 0, 0.8], veins: [0.25, 0], sheen: 0.2,
    where: (S) => (0.35 + 0.65 * smooth(0.4, 0.65, S.thick)) * (1 - 0.6 * S.trail),
    shape: (S, r) => ring(S, 3, r, (yaw) => { const l = r(); leaf(S, { yaw, len: 0.028 + l * 0.036, wid: 0.0022, rise: [1.3 + r() * 1.1, 1.8 + r()], droop: [0.65 + 0.3 * l, 0.4 + 0.3 * l], fold: [0, 0], nu: 3, nv: 1, base: 0.0025, twist: 0.9, aside: 0.3, outline: (u) => (0.6 + 1.1 * u) * (1 - u ** 1.6) }); }, 0.9),
  },
  // Cushions of moss, no higher than a tentacle, with their spore threads standing up out of them
  mosscushion: {
    many: 3400, size: [0.65, 1.8], tall: 0.018, far: [2.6, 3.6], shade: 0.03, lies: 1, tilt: 0.15, clump: 0.2, sway: [0.05, 0, 0, 0.45], ring: [7, 0.1],
    cut: 'tuft', tint: ['#a9b868', '#7aa676'], pale: '#e0b27c', glow: '#a9dc8c', skin: ['moss', 'blade'], open: [0.3, 0.7, 0.4, 0.6], veins: [0, 0.12], bend: 0.15, sheen: 0.1,
    where: (S) => (1 - 0.8 * S.trail) * (S.slope < 0.9 ? 1 : 0.2),
    shape: (S, r) => {
      for (let i = 0; i < 3; i++) {
        const a = i * 2.2 + r(), d = i ? 0.014 + r() * 0.008 : 0, R = i ? 0.007 + r() * 0.007 : 0.015, x = Math.cos(a) * d, z = Math.sin(a) * d, own = a * 3;
        // a mound, not quite round
        const at = (e, A, k, out = 0) => { const w = R * Math.cos(e) * (1 + 0.1 * Math.sin(A * 2 + own) + 0.07 * Math.sin(A * 3 - own) + 0.05 * Math.sin(A * 5 + e * 7)); return [x + Math.cos(A) * (w + out * Math.cos(e)), (R * 0.62 + out) * mix(0.9, 1.1, k) * Math.sin(e), z + Math.sin(A) * (w + out * Math.cos(e))]; };
        S.sheet([0, i ? 0.45 : 0.5, 1], i ? 4 : 7, (u, v, k) => at(u * Math.PI / 2, v * TAU, k), (u) => [u * 0.4, 1, 0], (u, v) => [Math.cos(v * TAU) * Math.cos(u * 1.57) * 0.6, 0.5 + Math.sin(v * TAU) * Math.cos(u * 1.57) * 0.25]);
      }
      ring(S, 3, r, (yaw) => {
        const h = 0.012 + r() * 0.01, f = turn(yaw, 0.004 + r() * 0.007, 0, 0), wide = (u) => u > 0.99 ? 0 : u > 0.7 ? 0.0011 : 0.0004;
        S.sheet([0, 0.84, 1], 1, (u, v, k) => { const w = (v * 2 - 1) * wide(u); return [f[0] * (1 + 0.6 * u * u) - Math.sin(yaw) * w, 0.006 + h * u * mix(0.7, 1.2, k), f[2] * (1 + 0.6 * u * u) + Math.cos(yaw) * w]; }, (u) => [u, 0, u > 0.7 ? 0.8 : 0], (u) => [0.5, u]);
      });
    },
  },
  // Three-lobed clover; each clump tilts to a pulse like a shoal turning
  tripling: {
    many: 8200, size: [0.5, 1.4], tall: 0.03, petals: 1, far: [2.6, 3.7], shade: 0.018, lies: 0.85, tilt: 0.2, sway: [0.45, 0.75, 0.45, 0.15], ring: [8, 0.3],
    cut: 'clover', tint: ['#4b7a6c', '#648a60'], glow: '#7fdcc8', open: [0.2, 1, 0.3, 0.9], veins: [0.5, 0.3], sheen: 0.4,
    where: (S) => (S.slope < 1.2 ? 1 : 0.1),
    shape: (S, r) => ring(S, 5, r, (yaw, i) => {
      const h = 0.013 + r() * 0.015, d = [0.002, 0.021, 0.016, 0.03, 0.023][i] + r() * 0.006, f = turn(yaw, d, 0, 0);
      for (let k = 0; k < 4; k++) { S.petal = [k + 1, f[0], f[2]]; S.sheet(1, 1, (u, v, o) => {
        const a = yaw * 9 + 0.12 * Math.sin(yaw * 9 + k * 2), R = 0.0142 * (1 + 0.12 * Math.sin(yaw * 5 + k * 3)), x = u * R, z = (v - 0.5) * 2 * WEDGE * u * R * 0.48;
        return [f[0] + Math.cos(a) * x - Math.sin(a) * z, h + x * (mix(0.8, -0.02, o) + 0.12 * Math.sin(yaw * 3 + k)), f[2] + Math.sin(a) * x + Math.cos(a) * z];
      }, () => [0.7, 1, 0], (u, v) => [(v * 2 - 1) * WEDGE * u, u]); }
      S.petal = [0, 0, 0];
      S.sheet(1, 1, (u, v) => [f[0] * (0.35 + 0.65 * u) - Math.sin(yaw) * (v - 0.5) * 0.0018 * (1 - u), h * u, f[2] * (0.35 + 0.65 * u) + Math.cos(yaw) * (v - 0.5) * 0.0018 * (1 - u)], (u) => [0.7 * u, 1, 0], () => [0.2, 0.6]);
    }, 0.9),
  },
  // Dewcups: round leaves held up like hands, that gather the pools' breath into a drink for the Lacewings (jungle.js)
  dewcup: {
    many: 1500, size: [0.5, 1.25], tall: 0.045, far: [2.6, 3.7], shade: 0.03, gap: 0.03, clump: 0.22, lies: 0.6, tilt: 0.2, sway: [0.35, 0.8, 0.5, 0.1], ring: [6, 0.35],
    cut: 'palm', pairs: 11, dew: 0.55, tint: ['#5c8474', '#7b9468'], pale: '#8a6a58', glow: '#a6ecd6', open: [0.25, 0.4, 1, 0.6], veins: [0.5, 0.35], sheen: 1,
    where: (S) => (1 - 0.8 * S.trail) * (0.12 + 0.9 * smooth(0.55, 0.1, S.pool) + 0.5 * S.wet) * (S.slope < 0.9 ? 1 : 0.1),
    shape: (S, r) => ring(S, 4, r, (yaw, i) => {
      const h = [0.034, 0.022, 0.028, 0.015][i], d = 0.007 + i * 0.006, R = [0.0165, 0.0145, 0.0125, 0.0105][i], f = turn(yaw, d, 0, 0), own = r() * 6;
      S.petal = [0, 0, 0];
      S.sheet(2, 2, (u, v, k) => {   // a dish, tipped a little outward: it lies flat at rest and cups what falls in it
        const a = (v * 2 - 1) * R, b = (u * 2 - 1) * R, e = (a * a + b * b) / (R * R), p = turn(yaw, b, 0, a);
        return [f[0] + p[0] * mix(1, 0.86, k), h + R * mix(0.1, 0.42, k) * e - b * 0.3 + R * 0.05 * Math.sin(own + a / R * 3), f[2] + p[2] * mix(1, 0.86, k)];
      }, () => [0.8, 1, 0]);
      S.sheet(1, 1, (u, v) => [f[0] * (0.3 + 0.7 * u) - Math.sin(yaw) * (v - 0.5) * 0.0018, h * u, f[2] * (0.3 + 0.7 * u) + Math.cos(yaw) * (v - 0.5) * 0.0018], (u) => [0.8 * u, 0, 0], () => [0.2, 0.6]);
    }, 0.8),
  },
  // Fingerfans: soft hands of leaflets on dark wires, the first to fold when a bug comes by
  fingerfan: {
    many: 2100, size: [0.5, 1.3], tall: 0.05, far: [2.6, 3.7], shade: 0.028, gap: 0.02, lies: 0.7, tilt: 0.25, sway: [0.55, 0.9, 0.6, 0.05], ring: [4.2, 0.45],
    cut: 'palm', pairs: 7, tint: ['#5d7d4c', '#3f6f60'], pale: '#4a3229', glow: '#9fdc9a', open: [0.95, 0.4, 0, 1.4], veins: [0.7, 0.3], sheen: 0.45,
    where: (S) => (1 - 0.75 * S.trail) * (0.25 + 0.75 * smooth(0.4, 0.65, S.thick)) * (S.slope < 1.2 ? 1 : 0.2),
    shape: (S, r) => ring(S, 5, r, (yaw, i) => {
      const h = 0.018 + r() * 0.026, d = 0.01 + 0.016 * (i / 5) + r() * 0.006, R = 0.0135 + r() * 0.005, f = turn(yaw, d, 0, 0);
      S.sheet(2, 1, (u, v, k) => {   // open it lies flat, its tips drooping; frightened it hangs shut like an umbrella
        const a = (v * 2 - 1) * R, b = u * 2 - 1, x = b * R, down = mix(0.95, 0.12, k), p = turn(yaw, x * mix(0.4, 1, k) + 0.003, 0, a * mix(0.45, 1, k));
        return [f[0] + p[0], h - R * down * Math.abs(b) ** 1.3 - R * 0.1 * k * b, f[2] + p[2]];
      }, () => [0.85, 1, 0]);
      S.sheet(1, 1, (u, v) => [f[0] * (0.2 + 0.8 * u) - Math.sin(yaw) * (v - 0.5) * 0.0015, h * u, f[2] * (0.2 + 0.8 * u) + Math.cos(yaw) * (v - 0.5) * 0.0015], (u) => [0.85 * u, 0, 0], () => [0.2, 0.6]);
    }, 0.9),
  },
  // Bandsedge: broad blades with a pale band, that hold the edges of the trails together
  bandsedge: {
    whole: true, many: 900, size: [0.45, 1.1], tall: 0.06, far: [2.7, 3.8], shade: 0.03, gap: 0.03, clump: 0.16, tilt: 0.3, sway: [0.8, 0.7, 0.15, 0], ring: [7.5, 0.4],
    stripe: 0.85, tint: ['#4d6f4e', '#6a7a44'], glow: '#c9e29a', open: [0.15, 0.7, 0, 0.5], veins: [0.45, 0.25], sheen: 0.7,
    where: (S) => (1 - 0.9 * S.worn) * (0.25 + 0.9 * smooth(0.05, 0.3, S.trail) * smooth(0.95, 0.5, S.trail)) * (S.slope < 1.1 ? 1 : 0.3),
    shape: (S, r) => ring(S, 4, r, (yaw, i) => leaf(S, { yaw, len: 0.06 + 0.012 * (i % 3) + r() * 0.014, wid: 0.0042, rise: [1.0 + (i % 3) * 0.35, 1.3 + (i % 3) * 0.3], droop: [0.7, 0.55], fold: [0.5, 0.3], nu: 5, nv: 2, twist: 0.35, aside: 0.22, base: 0.002, outline: (u) => (0.75 + 0.6 * u) * (1 - u ** 2.4) }), 0.5),
  },
  // Hushbells: small bells that hang shut on a bent thread and lift to a pulse. Lacewings with nothing to drink sleep under them (jungle-animals.js)
  hushbell: {
    many: 520, size: [0.55, 1.15], tall: 0.075, far: [2.8, 4.0], shade: 0.02, gap: 0.03, clump: 0.18, tilt: 0.25, sway: [0.6, 0.9, 0.3, 0], ring: [8.5, 0.7],
    tint: ['#8f86b8', '#b48a9c'], pale: '#5d7750', glow: '#cfc4f2', open: [0.1, 1, 0.3, 0.7], veins: [0.6, 0.5], sheen: 0.4, skin: ['leaf', 'blade'],
    where: (S) => (1 - 0.8 * S.trail) * (0.2 + 0.6 * S.thread + 0.5 * smooth(0.5, 0.7, S.thick)) * (S.slope < 1 ? 1 : 0.1),
    shape: (S, r) => ring(S, 3, r, (yaw, i) => {
      const h = 0.052 + 0.014 * r() - i * 0.009, out = 0.012 + 0.01 * r(), P = (u, k) => [out * (0.4 * u + 1.1 * Math.max(0, u - 0.6)), h * Math.sin(Math.min(1, u * 1.25) * 1.57) - (u > 0.8 ? (u - 0.8) * mix(0.03, 0.005, k) : 0), 0];
      S.sheet([0, 0.4, 0.75, 1], 1, (u, v, k) => { const [x, y] = P(u, k); return turn(yaw, x, y, (v - 0.5) * 0.0014); }, (u) => [0.9 * u, 0, 0], (u) => [0.5, u]);
      S.sheet([0, 0.25, 0.7, 1], 5, (u, v, k) => {   // the bell: a closed bud at rest, flared open
        const [x, y] = P(1, k), a = v * TAU, R = 0.0062 * (u < 0.1 ? 0.1 : u < 0.5 ? 0.78 : u < 0.9 ? mix(1, 0.95, k) : mix(0.8, 1.45, k)), lift = mix(0, 0.5, k), d = u * 0.0125, cx = x + d * lift, cy = y - d * (1 - 0.3 * lift);
        return turn(yaw, cx + Math.cos(a) * R, cy + Math.cos(a) * R * lift * 0.6 - (u > 0.9 ? 0.0016 * Math.cos(a * 3) : 0), Math.sin(a) * R);
      }, (u) => [0.9, 1, 0.05 + 0.5 * u * u], (u, v) => [zig(v, 6), u]);
      leaf(S, { yaw: yaw + 1, len: 0.034 + 0.01 * r(), wid: 0.0045, rise: [0.9, 1.1], droop: [0.6, 0.5], nu: 3, nv: 1, base: 0.001 });
    }, 0.9),
  },
  // Creepers that hang down the banks and hold them together
  bankweave: {
    many: 2500, size: [0.4, 0.95], tall: 0.05, far: [2.6, 3.7], shade: 0.03, lies: 1, tilt: 0.5, sway: [0.12, 0.9, 0.35, 0], ring: [5, 0.12],
    cut: 'ivy', tint: ['#4f7058', '#6b8156'], glow: '#8cc98a', open: [0.2, 0.7, 0, 0.3], veins: [0.7, 0.3],
    where: (S) => smooth(0.7, 1.3, S.slope),
    // thin runners with ivy-like leaves down both sides
    shape: (S, r) => ring(S, 3, r, (yaw) => {
      const len = 0.09 + r() * 0.06, own = Math.sin(yaw * 7.3), P = (u, k) => [len * u * 0.9, len * (mix(0.2, 0.32, k) * Math.sin(u * 1.9) - 0.19 * u * u), len * 0.12 * Math.sin(u * 4 + own * 3)];
      S.sheet(2, 1, (u, v, k) => { const [x, y, z] = P(u, k); return turn(yaw, x, y, z + (v * 2 - 1) * 0.0022 * (1.1 - u)); }, (u) => [0.12 + 0.88 * u, 1, 0], () => [0.2, 0.4]);
      for (let i = 0; i < 3; i++) {
        const u = 0.32 + 0.33 * i, from = turn(yaw, ...P(u, 0)), s = i === 2 ? 0 : i % 2 ? 1 : -1, big = 0.028 * (1.1 - 0.45 * u) * (0.85 + 0.3 * r());
        S.petal = [i + 1, from[0], from[2]];
        S.sheet(1, 1, (t, v, k) => { const [x, y, z] = P(u, k), a = s * 1.0 + own * 0.3, e = (v - 0.5) * big, o = t * big; return turn(yaw, x + Math.cos(a) * o - Math.sin(a) * e, y + 0.002 + o * mix(0.05, 0.25, k), z + Math.sin(a) * o + Math.cos(a) * e); },
          () => [0.12 + 0.88 * u, 1, 0]);
      }
      S.petal = [0, 0, 0];
    }, 0.8),
  },
  // Drip threads that hang down a cliff in loose bunches, like a jellyfish's arms, each with a bead of light at its end
  weeproot: {
    many: 230, size: [0.7, 1.3], tall: 0.3, far: [3.2, 4.4], shade: 0, tilt: 0, hang: 0.045, clump: 0.3, sway: [0.7, 0.6, 0, 0], ring: [3.2, 0.6],
    tint: ['#5f7f6c', '#6d6a4c'], pale: '#8c9c86', glow: '#8fdcc0', skin: ['blade', 'blade'], open: [0.1, 0.9, 0.2, 0.4], veins: [0.2, 0.4], bend: 0.8,
    where: (S) => smooth(2, 3, S.slope),
    shape: (S, r) => { for (let i = 0; i < 7; i++) {
      S.leaf = i + 1;
      const from = (r() - 0.5) * 0.05, to = from + (r() - 0.5) * 0.06, len = 0.07 + 0.27 * r() ** 1.5, out = 0.05 + r() * 0.03, w = 0.0011 + r() * 0.001, P = (u, k) => [out * smooth(0, 0.3, u) + mix(0, 0.022, k) * u * u, 0.01 * Math.sin(Math.min(1, u * 3) * Math.PI) - len * Math.max(0, u - 0.14), mix(from, to, u) + 0.006 * Math.sin(u * 5 + i)];
      S.sheet(5, 1, (u, v, k) => { const p = P(u, k); return [p[0], p[1], p[2] + (v * 2 - 1) * w * (1.3 - 0.8 * u)]; }, (u) => [u, i % 3 ? 1 : 0, 0.5 * u * u]);
      pod(S, P(1, 0.5), { r: (u, k) => Math.sin(u * Math.PI) * mix(0.0032, 0.005, k), tall: () => 0.013, nu: 3, sides: 5, tinted: 0, glow: () => 0.9, hang: 1 });
    } },
  },
  // Wound-up shoots that unroll while the Weave glows, and wind up again in the dark
  coilhead: {
    many: 300, size: [0.4, 0.85], tall: 0.13, far: [2.8, 4.0], shade: 0.03, gap: 0.05, sway: [0.35, 0.2, 0.4, 0.3], ring: [9, 0.45],
    tint: ['#8a8f52', '#7a9a58'], glow: '#bfe08a', skin: ['blade', 'blade'], open: [0, 1.2, 0.3, 1], veins: [0.6, 0.4], bend: 0.7,
    where: (S) => (0.15 + 0.85 * S.thread) * (1 - 0.7 * S.trail),
    shape: (S, r) => ring(S, 3, r, (yaw, i) => {
      const L = 1 - 0.2 * i;
      S.sheet([0, 0.12, 0.24, 0.35, 0.45, ...Array.from({ length: 20 }, (_, n) => 0.4775 + 0.0275 * n)], 1, (u, v, k) => {
        // the stalk, then the spiral at rest or a plume leaning over when open
        const w = (v * 2 - 1) * mix(0.0036, 0.0014, u) * (u > 0.45 ? mix(1, 2.6, k) : 1), a = Math.max(0, u - 0.45) / 0.55 * TAU * 1.5, R = 0.02 * (1 - Math.max(0, u - 0.45) / 0.55 * 0.85);
        const rolled = u < 0.45 ? [0.012 * Math.sin(u * 4), u * 0.19] : [0.0117 + 0.02 - R * Math.cos(a), 0.0855 + R * Math.sin(a)];
        const plume = [0.012 * Math.sin(u * 4) + 0.055 * u * u, u * 0.19 - 0.055 * u * u * u];
        return turn(yaw, 0.012 + mix(rolled[0], plume[0], k) * L, mix(rolled[1], plume[1], k) * L, w);
      }, (u) => [u * 0.8, 1, Math.max(0, u - 0.6) * 0.5]);
    }),
  },
  // Beads on wires, in the wet: dull as moss at rest, or they read as stray lights, and first to answer a pulse
  beadreed: {
    many: 800, size: [0.5, 1], tall: 0.09, far: [2.7, 3.9], shade: 0.02, gap: 0.03, clump: 0.3, sway: [0.95, 0.6, 0, 0], ring: [5.5, 0.6],
    tint: ['#4b7470', '#587a63'], pale: '#56796c', glow: '#8fe6d2', skin: ['blade', 'blade'], open: [0, 1, 0, 0], veins: [0.2, 0],
    where: (S) => 0.1 + 0.9 * smooth(0.5, 0.05, S.pool) + 0.4 * S.wet,
    shape: (S, r) => ring(S, 6, r, (yaw) => {
      const h = 0.05 + r() * 0.05, out = 0.012 + r() * 0.03, tip = turn(yaw, out, h, 0);
      S.sheet(2, 1, (u, v, k) => turn(yaw, out * u * u * mix(1, 1.25, k), h * u, (v - 0.5) * 0.0018), (u) => [u * 0.8, 1, 0], (u) => [0.6, u]);
      pod(S, [tip[0], h - 0.002, tip[2]], { r: (u, k) => Math.sin(u * Math.PI) * mix(0.0034, 0.0052, k), tall: (k) => mix(0.006, 0.009, k), nu: 2, sides: 4, tinted: 0, glow: () => 0.3, bend: 0.8 });
    }, 1),
  },
  // Rillrush, on the gravel the river laid down: thin stems with their feet in the water. They hold the bar together, and the
  // Siltlings live behind them (jungle-animals.js)
  rillrush: {
    whole: true, many: 560, size: [0.45, 1.05], tall: 0.08, far: [2.3, 3.4], shade: 0.015, wades: true, clump: 0.11, tilt: 0.12, sway: [0.6, 0.9, 0, 0], ring: [12, 0.3],
    tint: ['#6f8a4c', '#4f7f6a'], pale: '#b98a55', glow: '#9fe8c0', skin: ['blade', 'blade'], open: [0, 0.8, 0, 0.6], veins: [0.35, 0.2], sheen: 0.7,
    where: (S) => 2.4 * S.bar,
    shape: (S, r) => ring(S, 5, r, (yaw, i) => {
      const h = 0.04 + r() * 0.045, out = 0.004 + r() * 0.014, lean = 0.006 + r() * 0.012, face = yaw * 3, P = (u) => turn(yaw, out + lean * u * u, h * u, 0);
      S.sheet(2, 1, (u, v) => { const p = P(u), w = (v - 0.5) * (0.0036 - 0.0016 * u); return [p[0] + Math.cos(face) * w, p[1], p[2] + Math.sin(face) * w]; }, (u) => [u, 1, 0], (u) => [0.4, u]);
      if (i % 3 === 0) { const p = P(1); pod(S, [p[0], p[1] - 0.001, p[2]], { r: (u, k) => Math.sin(Math.PI * (0.12 + 0.86 * u)) * mix(0.0021, 0.0027, k), tall: () => 0.011, nu: 2, sides: 3, tinted: 0, glow: () => 0.12, bend: 1 }); }
    }, 0.8),
  },
  // Puffcaps swell as a pulse arrives, then let go their nectar (jungle.js: each clump listens to the Weave)
  puffcap: {
    whole: true, many: 320, size: [0.45, 1.15], tall: 0.07, far: [3.0, 4.2], shade: 0.05, gap: 0.09, listens: true, light: ['#b46fa4', 0.2], sway: [0.16, 0.3, 0, 0.32], ring: [11, 0.22],
    tint: ['#6d5273', '#7d5a68'], pale: '#a8988f', glow: '#d79fce', skin: ['cap', 'blade'], scan: ['puff', 'stipe'], open: [0, 1.3, 0, 0.5], veins: [0.25, 1], bend: 0.2, sheen: 0.6,
    where: (S) => (0.08 + 0.92 * S.thread) * (1 - 0.93 * S.trail) * (S.slope < 1 ? 1 : 0.2),
    shape: (S, r) => {
      for (let i = 0; i < 5; i++) {
        S.leaf = i + 1;
        const a = i * 2.4 + r(), d = i ? 0.024 + r() * 0.03 : 0, big = i ? 0.35 + r() * 0.45 : 1, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.045 * big, lean = i ? 0.25 : 0, m = i ? 10 : 18, own = a * 4;
        const X = (u) => x * (1 + lean * u), Z = (u) => z * (1 + lean * u);
        // the stem, swollen at its foot
        stem(S, (u, k) => [X(u), h * u * mix(1, 0.86, k), Z(u), big * (0.0072 - 0.0066 * u + 0.0032 * u * u)], { nu: i ? 1 : 3, sides: i ? 4 : 6, tinted: 0, uv: (u, v) => [0.35 + 0.3 * zig(v, 2), u] });
        // the cap, a dome not quite round at rest, a ball when it swells, its rim rolled under; the rim and the gills hold the light
        const edge = (A) => 1 + 0.045 * Math.sin(A * 2 + own) + 0.03 * Math.sin(A * 3 - own), foot = (k) => h * mix(0.86, 0.72, k), sag = (A) => big * 0.0018 * Math.sin(A * 3 + own);
        S.sheet(i ? [0.05, 0.4, 1] : [0, 0.05, 0.28, 0.62, 1], m, (u, v, k) => {
          const A = v * TAU, e = Math.max(0, u - 0.05) / 0.95 * Math.PI / 2, R = 0.038 * big * edge(A) * (u ? mix(Math.pow(Math.cos(e), 0.85), Math.pow(Math.cos(e), 0.5), k) : 0.95);
          return [X(1) + (u === 1 ? 0 : Math.cos(A) * R), foot(k) + sag(A) * (1 - u) + big * (u ? 0.019 * mix(1, 1.6, k) * Math.pow(Math.sin(e), 1.1) - 0.0025 * (1 - Math.sin(e)) : -0.0038), Z(1) + (u === 1 ? 0 : Math.sin(A) * R)];
        }, (u) => [0.5, 1, u < 0.1 ? 0.5 : 0.1 + 0.22 * u], (u, v) => [u < 0.06 ? 1 : 0.35, 1 + v * 5]);   // (its veins run out from the middle)
        if (!i) S.sheet(1, m, (u, v, k) => { const A = v * TAU, R = 0.0361 * big * edge(A) * (1 - u * 0.82); return [X(1) + Math.cos(A) * R, foot(k) + sag(A) * (1 - u) + big * mix(-0.0038, 0.007, Math.sqrt(u)), Z(1) + Math.sin(A) * R]; }, () => [0.5, 0, 0.55], (u, v) => [zig(v, m), u]);
      }
    },
  },
  // Lantern boughs: pods that brighten as they drink nectar, and open to let the Glimmers out (jungle.js)
  lantern: {
    whole: true, many: 120, size: [0.7, 1.1], tall: 0.2, far: [3.4, 4.4], shade: 0.04, gap: 0.2, listens: true, light: ['#c98a4e', 0.36], solid: true, sway: [0.15, 0.7, 0.2, 0], ring: [2.6, 0.25],
    tint: ['#5c5f42', '#4c5a48'], pale: '#7d5b44', glow: '#e8a566', skin: ['blade', 'leaf'], open: [0, 0, 1.5, 0], veins: [0.1, -0.85], bend: 0.35,
    where: (S) => (1 - S.trail) * (0.12 * smooth(0.45, 0.6, S.thick) + S.edge) * (S.slope < 1 ? 1 : 0),
    shape: (S, r) => ring(S, 3, r, (yaw, i) => {
      const L = 1 - 0.2 * i, P = (u) => [0.15 * L * u * 1.25, 0.22 * L * Math.sin(u * 2.2)];
      stem(S, (u) => { const [x, y] = P(u), q = turn(yaw, x, y, 0); return [...q, 0.0026 * (1 - 0.7 * u)]; }, { nu: 6, sides: 3 });
      for (let n = 0; n < 3; n++) {
        const [x, y] = P(0.6 + 0.2 * n), q = turn(yaw, x, y - 0.004, 0), g = 1.25 - 0.2 * n;
        pod(S, q, { r: (u, k) => g * (0.0014 + mix(Math.pow(Math.sin(Math.min(1, u * 1.02) * Math.PI * 0.93), 0.8) * 0.0095, 0.004 + 0.011 * u, k)), tall: (k) => g * mix(0.027, 0.024, k), nu: 5, sides: 9, tinted: 0, glow: (u) => 0.2 + 1.3 * Math.sin(u * Math.PI) ** 1.5, hang: 1, bend: 0.6 });
      }
    }, 0.6),
  },
  // Sipwells: throats that open where nectar lies thick, and shut on the dark
  sipwell: {
    whole: true, many: 260, size: [0.45, 0.85], tall: 0.11, far: [2.9, 4.1], shade: 0.04, gap: 0.09, clump: 0.25, sway: [0.38, 0.1, 0, 0], ring: [6.5, 0.2],
    tint: ['#7b8a5c', '#9a6f62'], pale: '#c9917c', glow: '#f0a688', open: [0.15, 0.3, 1.4, 0.8], veins: [0.9, 0.6], bend: 0.4, sheen: 0.9,
    where: (S) => (1 - 0.9 * S.trail) * (0.2 + S.wet) * (S.slope < 0.8 ? 1 : 0),
    shape: (S, r) => ring(S, 3, r, (yaw, i) => {
      const big = 1 - 0.22 * i, q = turn(yaw, 0.018, 0, 0), own = yaw * 3;
      S.sheet([0, 0.45, 0.86, 1], 7, (u, v, k) => {
        const a = v * TAU, up = Math.max(0, u - 0.75) * 4, lip = up * up * (3 - 2 * up), R = big * (0.004 + 0.0125 * Math.pow(u, 0.7) + 0.0016 * Math.sin(u * 5) + lip * mix(-0.008, 0.012, k)) * (1 + 0.05 * Math.sin(a * 2 + own) + 0.03 * Math.cos(a * 6)), l = u * u * 0.022;
        return [q[0] * (1 + l * 30) + Math.cos(a) * R, big * (0.1 * u + up * 0.012 * (0.5 - 0.5 * Math.cos(a - yaw)) * mix(0.2, 1, k) + lip * 0.0025 * Math.sin(a * 3 + own) - lip * lip * 0.004 * k), q[2] * (1 + l * 30) + Math.sin(a) * R];
      }, (u) => [u * 0.7, 1 - Math.max(0, u - 0.6) * 1.6, u > 0.7 ? (u - 0.7) * 2 : 0], (u, v) => [u === 1 ? 0.9 : zig(v, 8) * 0.8, u]);
    }, 0.8),
  },
};
// grown in play, where a bug fell (jungle.js): six petals out of a bud
export const AFTERBLOOM = {
  tall: 0.05, tint: ['#8d86c9', '#a48fd0'], pale: '#e4dcf4', glow: '#c9bcff', veins: [0.8, 0.6], sheen: 0.6, posed: true,
  shape: (S, r) => {
    stem(S, (u, k) => [0.004 * Math.sin(u * 3), u * 0.03 * mix(0.05, 1, k), 0, 0.0014 * mix(0.2, 1, k)], { nu: 4, sides: 4 });
    ring(S, 7, r, (yaw, i) => S.sheet(4, 2, (u, v, k) => {
      const w = 0.0075 * blade(u) * k, up = mix(1.4, 0.35 + 0.3 * (i % 2), k), q = turn(yaw, 0.026 * u * Math.cos(up) * k, 0.026 * u * Math.sin(up) * k, (v * 2 - 1) * w);
      return [q[0] + 0.0005, q[1] + 0.03 * mix(0.05, 1, k), q[2]];
    }, (u) => [1, 1, 0.25 + 0.3 * u]), 0.2);
    pod(S, [0, 0, 0], { r: (u, k) => Math.sin(u * Math.PI) * 0.004 * k, tall: (k) => mix(0.002, 0.036, k), nu: 4, sides: 6, tinted: 0, glow: (u) => u > 0.8 ? 1.4 : 0 });
  },
};

// --- what High on a computer grows as well (Meadow.enrich) ----------------------------
// `like`: the kind of PLANTS whose corners of the jungle it grows in. None is big enough to hide a bug, and none has a cut of its own, so no
// shader is built for them (`stands`: it folds against rising ground as the tall ones do, whose shader it shares)
export const RICH = { far: 1.3, room: 560000 };   // how much farther off everything is seen, and the most triangles for it
const again = (name, many) => ({ [`more ${name}`]: { ...PLANTS[name], like: name, many, shade: 0 } });
export const RICH_PLANTS = {
  ...again('tripling', 5000), ...again('moongrass', 9000), ...again('mosscushion', 1800), ...again('bankweave', 1800), ...again('fingerfan', 2000), ...again('bandsedge', 700), ...again('hushbell', 500),
  // Featherlace: a carpet of the smallest ferns, thick where it is shady
  featherlace: {
    many: 5200, size: [0.45, 1.2], tall: 0.035, far: [2.4, 3.4], lies: 0.9, tilt: 0.3, sway: [0.6, 0.9, 0.2, 0.05], ring: [9, 0.4], like: 'veilfern', stands: true,
    cut: 'fern', pairs: 9, tint: ['#5f8a5c', '#4a7a6a'], glow: '#9fe0b4', open: [0.2, 0.9, 0.2, 0.6], veins: [0.6, 0.1],
    where: (S) => (1 - 0.7 * S.trail) * smooth(0.35, 0.65, S.thick) * (S.slope < 1.4 ? 1 : 0.3),
    shape: (S, r) => ring(S, 5, r, (yaw) => frond(S, { yaw, len: 0.032 + r() * 0.014, rise: [0.5 + r() * 0.5, 1], droop: [0.55, 0.45], nu: 3 }), 0.8),
  },
  // Pinstars: five pale petals round a bead of light, in drifts on open moss. They shut when a bug comes by
  pinstar: {
    many: 1500, size: [0.6, 1.25], tall: 0.035, far: [2.4, 3.4], clump: 0.16, lies: 0.8, tilt: 0.25, sway: [0.8, 0.7, 0, 0], ring: [11, 0.5], like: 'emberwhorl', stands: true,
    cut: 'leaf', tint: ['#c9c3d6', '#d6bfb0'], pale: '#7d8f56', glow: '#f3e3b4', open: [0.75, 0.4, 0.2, 1], veins: [0.3, 0.15], sheen: 0.3,
    where: (S) => (1 - 0.6 * S.trail) * smooth(0.7, 0.4, S.thick) * (S.slope < 1 ? 1 : 0.1),
    shape: (S, r) => ring(S, 4, r, (yaw, i) => {
      const h = 0.016 + r() * 0.016, f = turn(yaw, i ? 0.008 + r() * 0.012 : 0, 0, 0);
      S.sheet(2, 1, (u, v) => [f[0] * u - Math.sin(yaw) * (v - 0.5) * 0.0011, h * u, f[2] * u + Math.cos(yaw) * (v - 0.5) * 0.0011], (u) => [0.9 * u, 0, 0], (u) => [0.5, u]);
      for (let k = 0; k < 5; k++) S.sheet([0, 0.4, 0.8, 1], 2, (u, v, o) => {
        const w = 0.0024 * Math.sin(Math.PI * (0.08 + 0.86 * u)) ** 0.7 * (v * 2 - 1), l = 0.0072 * u, up = mix(1.45, 0.25, o), p = turn(yaw + k * TAU / 5, l * Math.cos(up), 0, w * mix(0.5, 1, o));
        return [f[0] + p[0], h + l * Math.sin(up) + Math.abs(w) * 0.35 - 0.0016 * u * u * o, f[2] + p[2]];
      }, (u) => [0.9, 1, 0.12 * (1 - u)]);
      pod(S, [f[0], h, f[2]], { r: (u) => 0.0014 * Math.sin(Math.PI * (0.1 + 0.8 * u)), tall: () => 0.0022, nu: 2, sides: 5, tinted: 0, glow: () => 0.7, bend: 0.9 });
    }, 0.9),
  },
  // Pennyvines: runners that thread the moss together, a round leaf at every joint
  pennyvine: {
    many: 1700, size: [0.6, 1.3], tall: 0.02, far: [2.3, 3.3], lies: 1, tilt: 0.12, sway: [0.15, 0.5, 0.4, 0.3], ring: [6, 0.2], like: 'dewcup',
    cut: 'palm', pairs: 14, dew: 0.35, tint: ['#6f9a5a', '#5b8a6e'], pale: '#8a5f4a', glow: '#b8ecb0', open: [0.4, 0.6, 0.4, 0.5], veins: [0.6, 0.2], sheen: 0.8,
    where: (S) => (1 - 0.6 * S.worn) * (0.35 + 0.65 * S.wet) * (S.slope < 1.5 ? 1 : 0.4),
    shape: (S, r) => ring(S, 3, r, (yaw) => {
      const len = 0.08 + r() * 0.05, own = r() * 6, P = (u) => [len * u, 0.004 + 0.003 * Math.sin(u * 11 + own) * u, 0.014 * Math.sin(u * 5 + own) - 0.014 * Math.sin(own)];
      S.sheet(5, 1, (u, v) => { const p = P(u); return turn(yaw, p[0], p[1], p[2] + (v - 0.5) * 0.0014); }, (u) => [0.3 * u, 0, 0], (u) => [0.5, u]);
      for (let i = 0; i < 5; i++) {
        const u = 0.2 + 0.2 * i, p = P(u), side = i % 2 ? 1 : -1, R = 0.0085 * (1.15 - 0.6 * u) * (0.8 + 0.4 * r()), h = p[1] + 0.005 + 0.006 * r();
        S.sheet(2, 2, (t, v, k) => { const a = (v * 2 - 1) * R, b = (t * 2 - 1) * R, e = (a * a + b * b) / (R * R); return turn(yaw, p[0] + a, h + R * mix(0.08, 0.3, k) * e + side * b * 0.15, p[2] + side * R * 0.7 + b); }, () => [0.5, 1, 0]);
      }
    }, 0.9),
  },
};

// --- drawing them --------------------------------------------------------------------
const PATCH = 0.55, PATCHES = Math.ceil(2 * HALF / PATCH);
const MOVED = 0.03;   // how far the camera may go (m), and turn (radians), before what it sees is looked over again
const _ball = new THREE.Sphere(), _view = new THREE.Frustum(), _vp = new THREE.Matrix4();
// whether a ball is in between the view's four sides: 0 not at all, 1 in part, 2 all of it
function sides(x, y, z, r) {
  let all = 2;
  for (let i = 0; i < 4; i++) { const { normal: n, constant } = _view.planes[i], d = n.x * x + n.y * y + n.z * z + constant; if (d < -r) return 0; if (d < r) all = 1; }
  return all;
}

// a kind's mesh: its shape, and room for `most` of it. Each is 8 numbers: where, how big, turned, leaning, its own
export function livingMesh(kind, shared, most, random) {
  const data = new THREE.InstancedInterleavedBuffer(new Float32Array(most * 8), 8);
  data.setUsage(THREE.DynamicDrawUsage);
  const g = livingShape(kind, data, random), mesh = new THREE.Mesh(g, livingMaterial(shared, kind));
  mesh.frustumCulled = false;            // its plants are everywhere; what's out of view never gets into the buffer
  mesh.userData.noCollide = mesh.userData.noCameraFade = true;
  return { mesh, data, triangles: g.index.count / 3 };
}
function livingShape(kind, data, random, fine = false) {
  const S = new Shape(fine);
  kind.shape(S, random);
  const g = new THREE.InstancedBufferGeometry().copy(S.geometry(!kind.posed));
  g.setAttribute('aRoot', new THREE.InterleavedBufferAttribute(data, 4, 0));
  g.setAttribute('aTurn', new THREE.InterleavedBufferAttribute(data, 4, 4));
  g.instanceCount = 0;
  return g;
}

export class Meadow {
  // spots: per kind, the 8 numbers of each plant · more(): what a computer on High grows on top of them, { kinds, spots }
  // flat: names of the kinds that are pictures a way off (jungle-pictures.js), once `pictured` is asked for them
  constructor(root, shared, spots, random, kinds = PLANTS, more = null, flat = null) {
    Object.assign(this, { root, shared, more, kinds: [], key: '', reach: 1, rich: false });
    this.low = new Float32Array(PATCHES * PATCHES).fill(Infinity); this.high = new Float32Array(PATCHES * PATCHES).fill(-Infinity);
    for (const [name, kind] of Object.entries(kinds)) this.add(name, kind, spots[name], Math.floor(random() * 1e9));
    this.reckon();
    const far = this.kinds.filter((K) => flat?.includes(K.name));
    this.pictures = far.length ? new Pictures(root, shared, far, far.reduce((n, K) => n + K.sorted.length / 8, 0)) : null;
  }

  // Before each update, where kinds are pictures a way off: whether they are now (High on a computer keeps every plant's shape, and Low has no pictures of its own drawn),
  // and how tall the screen is (pixels)
  pictured(on, renderer, camera, tall) {
    on &&= !this.rich;
    if (on && !this.pictures.ready) { this.pictures.draw(renderer); this.key = ''; }
    const sharp = Math.round(tall * camera.projectionMatrix.elements[5] / 40) * 40;
    if (on === this.flat && sharp === this.sharp) return;
    this.flat = on; this.sharp = sharp; this.key = ''; this.pictures.reckon(sharp);
  }

  add(name, kind, all, seed, extra = false) {
    const n = all.length / 8, count = new Int32Array(PATCHES * PATCHES + 1), own = new Uint32Array(n), { low, high } = this;
    const patch = (i) => Math.floor((all[i * 8 + 2] + HALF) / PATCH) * PATCHES + Math.floor((all[i * 8] + HALF) / PATCH);
    for (let i = 0; i < n; i++) { const p = patch(i); own[i] = i; count[p + 1]++; low[p] = Math.min(low[p], all[i * 8 + 1]); high[p] = Math.max(high[p], all[i * 8 + 1]); }
    for (let p = 0; p < PATCHES * PATCHES; p++) count[p + 1] += count[p];
    own.sort((a, b) => patch(a) - patch(b) || all[a * 8 + 7] - all[b * 8 + 7]);   // in a patch, those seen from farthest off come first
    const sorted = new Float32Array(all.length);
    own.forEach((i, to) => sorted.set(all.subarray(i * 8, i * 8 + 8), to * 8));
    const M = livingMesh(kind, this.shared, n, rng(seed));
    M.mesh.name = name;
    this.root.add(M.mesh);
    // how far from its root any of it can be, for its size (what floats stands as tall as the water is deep: Infinity)
    let wide = 0; for (const { array: a } of [M.mesh.geometry.attributes.position, M.mesh.geometry.attributes.aOpen]) for (let i = 0; i < a.length; i += 3) wide = Math.max(wide, Math.hypot(a[i], a[i + 1], a[i + 2]));
    this.kinds.push({ ...M, name, kind, wide: kind.floats ? Infinity : wide * 1.5, sorted, seed, extra, from: count, far: M.mesh.material.uniforms.uFar.value, shapes: [M.mesh.geometry] });
  }
  // a ball round each patch's roots
  reckon() { this.middle = this.low.map((l, p) => (l + this.high[p]) / 2); this.round = this.low.map((l, p) => Math.hypot(PATCH * 0.71, (this.high[p] - l) / 2)); }

  // High on a computer: more plants and more kinds of them, the curves of all but the ground cover twice as fine, seen from farther off. Made the first time it is
  // asked for (when the game is made ready, or behind the menu), out of shaders every tier has; a phone never makes any of it
  enrich(on) {
    if (!this.more || on === this.rich) return;
    this.rich = on; this.key = '';
    if (on && !this.kinds.some((K) => K.extra)) {
      const { kinds, spots } = this.more();
      Object.entries(kinds).forEach(([name, kind], i) => this.add(name, kind, spots[name], 900 + i, true));
      this.reckon();
    }
    for (const K of this.kinds) {
      const g = K.shapes[on && !K.extra && K.kind.tall >= 0.06 ? 1 : 0] ||= livingShape(K.kind, K.data, rng(K.seed), true);
      K.mesh.geometry = g; K.triangles = g.index.count / 3; if (K.extra && !on) K.mesh.visible = false;
    }
  }

  // Which patches the camera sees; when that has changed, their plants go into the buffers. `share`: how much of the small
  // ground cover is grown (Low draws less of it) · room: the most triangles they may take; where it is thickest they reach less far
  update(camera, dt, share, room) {
    const over = this.triangles / room, jump = this.jumped = this.at && this.at.distanceTo(camera.position) > 0.5;
    (this.at ||= new THREE.Vector3()).copy(camera.position);
    if (over) this.reach = Math.max(LEAST, Math.min(1, this.reach * (1 + Math.max(-0.25 * dt, Math.min(0.12 * dt, 0.95 - over)))));
    if (jump) this.reach = 1;
    this.fill(camera, share);
    // (somewhere new, or far too much: at once)
    for (let i = 0; i < 6 && (jump ? this.triangles > room * 0.97 : this.triangles > room * 1.06) && this.reach > LEAST; i++) { this.reach = Math.max(LEAST, this.reach * 0.96); this.fill(camera, share); }
  }

  fill(camera, share) {
    camera.updateMatrixWorld();
    _view.setFromProjectionMatrix(_vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const seen = this.seen ||= [], C = camera.position, reach = this.reach * (this.rich ? RICH.far : 1);
    seen.length = 0;
    let key = share + Math.round(reach * 50);
    for (let p = 0; p < PATCHES * PATCHES; p++) {
      if (!(this.round[p] < 9)) continue;   // (nothing grows there)
      _ball.center.set((p % PATCHES + 0.5) * PATCH - HALF, this.middle[p], (((p / PATCHES) | 0) + 0.5) * PATCH - HALF);
      const d = _ball.center.distanceTo(C) - this.round[p];   // its nearest root, at the least
      _ball.radius = this.round[p] + 0.3;
      if (d > 4.4 * (this.rich ? RICH.far : 1) || !_view.intersectsSphere(_ball)) continue;
      _ball.radius = this.round[p] + 0.1;
      const lean = _view.intersectsSphere(_ball) ? 0 : 0.1;
      seen.push(p, d, lean, sides(_ball.center.x, _ball.center.y, _ball.center.z, this.round[p] + 0.3) === 2);   // lean: only what stands taller than this could lean into view · the last: all of it is in view
      key = (key * 31 + p * 7 + Math.floor(d * (d < 1.2 ? 25 : 10)) + lean * 10) % 2147483647;
    }
    const from = this.eye ||= { at: new THREE.Vector3(1e9), way: new THREE.Quaternion() };
    if (key === this.key && from.at.distanceTo(C) < MOVED && from.way.angleTo(camera.quaternion) < MOVED) return;
    this.key = key; from.at.copy(C); from.way.copy(camera.quaternion);
    const pics = this.flat ? this.pictures : null, flat = pics?.data.array;
    let m = 0;
    this.drawn = 0; this.triangles = 0;
    for (const K of this.kinds) {
      if (K.extra && !this.rich) continue;
      const s = K.sorted, low = K.kind.tall < 0.06, cover = low ? share : 1, less = low ? Math.max(0.66, reach) : reach, start = K.kind.far[0] * less, end = K.kind.far[1] * less;   // (the lowest begin nearest as it is: they stand full grown a metre round the jelly)
      K.far.set(start, end);
      let n = 0;
      const own = pics && K.picture;
      for (let i = 0; i < seen.length; i += 4) {
        const last = Math.min(cover, (end - seen[i + 1] + 0.1) / (end - start));   // (0.1: until this is worked out again)
        if (last <= 0 || K.kind.tall < seen[i + 2]) continue;
        const a = K.from[seen[i]]; let b = K.from[seen[i] + 1];
        if (last < 1) { let to = b; b = a; while (b < to) { const mid = (b + to) >> 1; if (s[mid * 8 + 7] < last) b = mid + 1; else to = mid; } }
        if (b <= a) continue;
        const whole = seen[i + 3] || K.wide === Infinity;
        if (last >= 1 && whole && !own) { K.data.array.set(s.subarray(a * 8, b * 8), n * 8); n += b - a; continue; }
        // (one by one: those beside the view, and where they thin out those that are gone, cost nothing)
        const to = K.data.array;
        for (let q = a * 8; q < b * 8; q += 8) {
          const x = s[q] - C.x, y = s[q + 1] - C.y, z = s[q + 2] - C.z, d = Math.sqrt(x * x + y * y + z * z);
          if (last < 1 && d >= end + (start - end) * s[q + 7] + 0.12) continue;
          if (!whole && !sides(s[q], s[q + 1], s[q + 2], K.wide * s[q + 3] + 0.05 + MOVED * (1 + d))) continue;
          const line = own ? pics.from(K, s[q + 7]) : Infinity;
          if (d > line - 2 * MOVED) { for (let j = 0; j < 8; j++) flat[m * 8 + j] = s[q + j]; flat[m * 8 + 4] = K.picture.i; m++; if (d > line + BAND) continue; }
          for (let j = 0; j < 8; j++) to[n * 8 + j] = s[q + j]; n++;
        }
      }
      if (own) pics.table[K.picture.i * 3 + 1].setY(start).setZ(end);
      K.mesh.geometry.instanceCount = n; K.mesh.visible = n > 0;
      if (n) upload(K.data, n * 8);
      this.drawn += n; this.triangles += n * K.triangles;
    }
    if (this.pictures) { const { mesh, data } = this.pictures; mesh.geometry.instanceCount = this.pictures.n = m; mesh.visible = m > 0; if (m) upload(data, m * 8); this.drawn += m; this.triangles += 2 * m; }
  }
}

// --- where they grow -----------------------------------------------------------------
// here(x, z): what a spot is like; taken(x, z, r): a stone, a pool or a Heartroot is in the way
// crowd: how near a big plant, a stone or a Heartroot a spot is, 0..1 { near(x, z), add(x, z, r) }. The big ones go in first, and the small
// gather round them, so there is bare moss between
export function grow(random, here, at, taken, crowd, kinds = PLANTS) {
  const spots = {}, tallOnes = [], big = (k) => k.gap >= 0.07;
  for (const [name, k] of Object.entries(kinds).sort(([, a], [, b]) => big(b) - big(a))) {
    const likes = (S, x, z) => k.where(S) * S.likes(k.like ?? name) * (big(k) || k.hang ? 1 : 0.8 + crowd.near(x, z));
    const out = [], clumps = k.middles ?? (k.clump && Array.from({ length: Math.ceil(k.many / 9) }, () => {
      for (let t = 0; t < 40; t++) { const x = (random() * 2 - 1) * (HALF - 0.1), z = (random() * 2 - 1) * (HALF - 0.1); if (random() < likes(here(x, z), x, z)) return [x, z]; }
      return [0, 9];
    }));
    for (let t = 0; t < k.many * 7 && out.length < k.many * 8; t++) {
      let x = (random() * 2 - 1) * (HALF - 0.05), z = (random() * 2 - 1) * (HALF - 0.05);
      if (clumps) { const c = clumps[(random() * clumps.length) | 0], a = random() * TAU, d = Math.sqrt(random()) * k.clump; x = c[0] + Math.cos(a) * d; z = c[1] + Math.sin(a) * d; }
      if (Math.abs(x) > HALF - 0.05 || Math.abs(z) > HALF - 0.05) continue;
      const S = here(x, z), rim = Math.max(Math.abs(x), Math.abs(z)) > PLAY + 0.05;   // (the rim is all thicket)
      if (random() > (clumps ? 1 : rim && !k.hang ? Math.max(0.35 * S.likes(k.like ?? name), likes(S, x, z)) : likes(S, x, z)) * (1 - S.worn)) continue;
      const size = random(), scale = mix(k.size[0], k.size[1], k.ripe ? k.ripe(x, z, size) : size);
      if (big(k) && !rim) {   // room for its leaves: it stands out from a wall, not in it
        const out = k.tall * scale * 1.1, y = at(x, z) + 0.4 * out; let a = 0, b = 0;
        for (let q = 0; q < 8; q++) { const c = Math.cos(q * TAU / 8), s = Math.sin(q * TAU / 8), over = Math.min(0.1, Math.max(0, at(x + c * out, z + s * out) - y)); a -= c * over; b -= s * over; }
        const l = Math.hypot(a, b); if (l > 0.005) { x += a / l * out * 0.7; z += b / l * out * 0.7; }
        if (Math.abs(at(x + 0.03, z) - at(x - 0.03, z)) + Math.abs(at(x, z + 0.03) - at(x, z - 0.03)) > 0.07) continue;
      }
      if (k.shuns?.(x, z)) continue;
      if (!k.wades && taken(x, z, (k.gap || 0.01) * 0.5)) continue;
      if (k.gap > 0.1) {   // the big ones keep their distance from each other, and from where the jelly starts
        if (Math.hypot(x, z) < 0.4 || tallOnes.some((q) => (q[0] - x) ** 2 + (q[1] - z) ** 2 < (k.gap + q[2]) ** 2 * 0.3)) continue;
        tallOnes.push([x, z, k.gap]);
      }
      if (big(k)) crowd.add(x, z, 0.12 + k.gap * 1.6, name);
      const lean = k.tilt ?? 0.18, lies = big(k) || k.hang ? 0 : k.lies ?? 0.75;   // (how far it leans with the slope: what covers the ground, nearly all the way)
      const sx = Math.max(-4, Math.min(4, (at(x - 0.03, z) - at(x + 0.03, z)) / 0.06)) * lies, sz = Math.max(-4, Math.min(4, (at(x, z - 0.03) - at(x, z + 0.03)) / 0.06)) * lies;
      let yaw = random() * TAU;
      if (k.hang) { const a = at(x - 0.05, z) - at(x + 0.05, z), b = at(x, z - 0.05) - at(x, z + 0.05), l = Math.hypot(a, b); x -= a / l * k.hang; z -= b / l * k.hang; yaw = Math.atan2(-b, a); }
      out.push(x, at(x, z) - 0.004, z, scale, yaw, (random() - 0.5) * lean + sx, (random() - 0.5) * lean + sz, random());
    }
    spots[name] = new Float32Array(out);
  }
  return spots;
}

// Where the most grows (the thicket in a corner, behind a high ground), every kind gives up some of its plants, so that a fight there costs a phone no
// more than one elsewhere. most: triangles a patch may hold, with the patches round it; corner: and in the map's corners, from where all of it is in view; worked out here, so nothing is seen to go
export function thin(spots, most = 6000, corner = 5500) {
  const load = new Float32Array(PATCHES * PATCHES), keep = load.slice(), patch = (s, i) => Math.floor((s[i + 2] + HALF) / PATCH) * PATCHES + Math.floor((s[i] + HALF) / PATCH);
  for (const [name, s] of Object.entries(spots)) {
    const S = new Shape(); PLANTS[name].shape(S, rng(1)); const triangles = S.index.length / 3;
    for (let i = 0; i < s.length; i += 8) load[patch(s, i)] += triangles;
  }
  for (let p = 0; p < load.length; p++) {
    let sum = 0, n = 0;
    for (let z = Math.max(0, ((p / PATCHES) | 0) - 2); z < Math.min(PATCHES, ((p / PATCHES) | 0) + 3); z++) for (let x = Math.max(0, p % PATCHES - 2); x < Math.min(PATCHES, p % PATCHES + 3); x++, n++) sum += load[z * PATCHES + x];
    const far = (q) => Math.abs((q + 0.5) * PATCH - HALF) > 1.6;
    keep[p] = Math.min(1, (far(p % PATCHES) && far((p / PATCHES) | 0) ? corner : most) * n / sum);
  }
  for (const [name, s] of Object.entries(spots)) { let i = 0; spots[name] = s.filter((_, q) => { if (q % 8 === 0) i++; return i * 0.618034 % 1 < keep[patch(s, q - q % 8)]; }); }
  return spots;
}
