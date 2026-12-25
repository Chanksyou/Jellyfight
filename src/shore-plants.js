// The Paleshore's garden: entries of the same kind as jungle-plants.js PLANTS, drawn and grown by it.
//
// Salt kills what is thin-skinned, so what grows here is fat, waxy, bristly or bone dry, and each has its own ground: glasswort down the cracks and round the
// pools, amberwort and bulrushes where a spring runs, sea lavender in drifts over the pan, squills and holly on the dunes, thrift on the terraces, fringes
// off the lips of the stacked pools, pads and eelgrass in the water, rings of crust and frost flowers where nothing else can stand it.
//
// Asleep it is dusk to them: their colours are there but quiet, they stand shut and lean, and hardly move. Awake (shore-salt.js `awakeAt`; round the springs from
// the first night) they open one by one, brighten and stir. A pulse opens even a sleeping one for a moment, and its light runs up them from the root; they shut
// as a corrupted bug goes by; and a landing near them goes through them as a jolt and shakes their seed loose (`shaken`). `suitShore` is all of that.
//
// None is pink, red or violet-red, and none a hot orange: those are the corruption's and the Warnings'. Warm here is apricot, straw, sand gold and wine brown.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { leaf, mix, pod, ring, turn } from './jungle-plants.js';
import { MIRE_PLANTS } from './mire-plants.js';
import { CELL, HALF, N, smooth } from './jungle-land.js';
import { SALT } from './shore-salt.js';

const TAU = Math.PI * 2;

// --- shapes ----------------------------------------------------------------------------
// a ribbon along P(u, open) -> [x, y, z], w(u) wide to each side, turned to `face`: a stem or a blade. (`whole`: where a kind's leaves are cut as a fern's are,
// or their petals to stars, a ribbon whose uv never leaves the middle is left whole)
export const ribbon = (S, P, w, face, nu, mat = (u) => [u, 1, 0], whole) => { const s = Math.sin(face), c = Math.cos(face); return S.sheet(nu, 1, (u, v, k) => { const p = P(u, k), o = (v * 2 - 1) * w(u, k); return [p[0] - s * o, p[1], p[2] + c * o]; }, mat, (u, v) => [whole ? 0 : v * 2 - 1, whole === 'star' ? 0.5 : u]); };
// a card r(k) across, middle P(k), facing `up`, dished toward it by cup(k): cut to a star or a round leaf by the pixel
export const card = (S, P, r, up, { cup = () => 0, nu = 1, mat = () => [1, 1, 0] } = {}) => {
  const l = Math.hypot(up[0], up[2]), n = Math.hypot(l, up[1]), [x, y, z] = up.map((v) => v / n), t = l > 1e-3 ? [-up[2] / l, 0, up[0] / l] : [1, 0, 0], b = [y * t[2] - z * t[1], z * t[0] - x * t[2], x * t[1] - y * t[0]];
  return S.sheet(nu, nu, (u, v, k) => { const p = P(k), R = r(k), i = (v * 2 - 1) * R, j = (u * 2 - 1) * R, e = cup(k) * (i * i + j * j) / R, in_ = 1 / (1 + 0.7 * Math.max(0, cup(k))); return [0, 1, 2].map((q) => p[q] + (t[q] * i + b[q] * j) * in_ + [x, y, z][q] * e); }, mat, (u, v) => [v * 2 - 1, u], [x, Math.max(0.25, y), z]);
};
// a sprig of fat fingers either side of a stalk (`cut: 'fern'`), from P0 up along `lean`, pressed together at rest. tip: how far its colour runs to the pale one
const sprig = (S, yaw, out, h, lean, wide, nu, tip, glow = 0.2, nv = 1) => S.sheet(nu, nv, (u, v, k) => {
  const a = v * 2 - 1, A = Math.abs(a), w = h * wide * (0.7 + 0.5 * u - 0.45 * u * u) * mix(0.55, 1, k);
  return turn(yaw, out + h * lean * mix(0.45, 1, k) * u ** 1.6 + A * w * 0.4, h * u * (1 - 0.22 * lean * u) * mix(0.86, 1, k) + 0.12 * A * w, a * w);
}, (u) => [0.15 + 0.85 * u, 1 - tip * u ** 1.5, glow * u * u]);
// seed in a head at [x, y, z]: nothing to see until a landing shakes it out (`shaken`)
const seed = (S, [x, y, z]) => { S.petal = [-1, x, z]; S.sheet(1, 1, (u, v, k) => [x + k * (v - 0.5) * 1e-3, y + k * (u - 0.5) * 1e-3, z], () => [1, 0, 1]); S.petal = [0, 0, 0]; };
// a daisy: one sheet, its rim cut in `n` narrow petals, shut upright at rest
const daisy = (S, P, R, n, glow = 0.25) => S.sheet(1, n * 2, (u, v, k) => { const a = v * TAU, p = P(k), odd = Math.round(v * n * 2) % 2, r = R * u * (u === 1 && odd ? 0.5 : 1) * mix(0.3, 1, k); return [p[0] + Math.cos(a) * r, p[1] + R * u * mix(1, 0.16, k), p[2] + Math.sin(a) * r]; }, (u) => [0.7, 0, u ? glow : glow * 2.5], (u, v) => [Math.abs(v * n * 2 % 2 - 1), u], [0, 1, 0]);

// --- where ------------------------------------------------------------------------------
const dry = (S) => (S.pool > 0.015 ? 1 : 0) * (S.slope < 0.8 ? 1 : 0), salt = (S) => smooth(0.45, 0.15, S.stain);
const drift = (S, own, wide = 0.5) => smooth(0.02, 0.24, S.patch(own, wide));                  // 1 in a drift of its own, 0 between
const bank = (S, far = 0.22) => smooth(far, far * 0.35, S.pool);                                // 1 at the water's edge
const verge = (S) => smooth(0.5, 0.32, S.road);                                                // 1 along a road, where the way is told by what grows beside it
const wet = (S) => (S.pool < -0.02 && S.stain < 0.3 && S.her > 1.15 ? S.room : 0);
const bog = (kind, more) => ({ ...kind, bog: true, ...more });
// what grows up on the bank of slabs round it all, against the sky, and how thickly
const RIM = { saltgrass: 0.8, amberwort: 0.7, saltbloom: 0.8, squill: 0.35, lavender: 0.45, ashmoss: 0.3, holly: 0.3 };
export const likesRim = (name) => RIM[name] ?? 0;

export const SHORE_PLANTS = {
  // Glasswort: fat little jointed fingers that come up along the cracks and lever the plates apart. Green, and brown as wine at the tips, with a light in each
  glasswort: {
    many: 3600, size: [0.55, 1.45], tall: 0.05, far: [2.1, 3.1], shade: 0.018, gap: 0.02, rare: true, clump: 0.03, lies: 0.8, tilt: 0.25, sway: [0.45, 0.5, 0, 0.05], ring: [14, 0.3],
    cut: 'fern', fingers: true, pairs: 3, tint: ['#4a917f', '#6b8a5c'], pale: '#8a5a48', glow: '#9ff0c8', skin: ['blade', 'blade'], open: [0.1, 0.6, 0, 1.6], veins: [0.35, 0.3], bend: 0.5, sheen: 1.1,
    where: (S) => dry(S) * salt(S) * (1 - 0.8 * S.soft) * (0.9 * smooth(0.024, 0.007, S.crack) * (0.4 + 0.6 * drift(S, 1, 0.7)) + 0.85 * bank(S) + 0.5 * S.spring * drift(S, 2, 0.35) + 0.3 * verge(S)) * (0.25 + 0.75 * S.calm),
    shape: (S, r) => ring(S, 6, r, (yaw, i) => sprig(S, yaw, i ? 0.004 + 0.012 * r() : 0, (i ? 0.026 : 0.04) + 0.018 * r(), i ? 0.35 + 0.3 * r() : 0.06, 0.46, 2, 1, 0.3), 0.7),
  },
  // Amberwort: glasswort gone to wood, a bush as high as the jelly's knee and higher, wine brown, and pale as sand at the tips
  amberwort: {
    many: 330, size: [0.55, 1.25], tall: 0.1, far: [2.9, 4.1], shade: 0.06, gap: 0.07, clump: 0.3, sway: [0.35, 0.7, 0.25, 0], ring: [7, 0.25],
    cut: 'fern', fingers: true, pairs: 6, tint: ['#4e3a38', '#465348'], pale: '#b39a84', glow: '#e2d2b6', skin: ['blade', 'blade'], open: [0.1, 0.5, 0, 1.4], veins: [0.25, 0.2], bend: 0.9, sheen: 0.8,
    where: (S) => dry(S) * salt(S) * S.calm * (S.soft < 0.6 ? 1 : 0.3) * (0.65 * S.spring * smooth(0.6, 0.15, S.pool) + 0.55 * S.edge + 0.3 * verge(S) * drift(S, 3, 0.8) + 0.12 * bank(S)),
    shape: (S, r) => { ring(S, 7, r, (yaw, i) => {
      const h = 0.075 + 0.03 * r(), l = 0.35 + 0.35 * r(); sprig(S, yaw, 0.004, h, l, 0.3, 3, 0.7, 0.22);
      for (const s of [-1, 1]) { const u = 0.35 + 0.2 * r(), [x, y, z] = turn(yaw, 0.004 + h * l * u ** 1.6, h * u * (1 - 0.22 * l * u), 0); S.sheet(2, 1, (t, v, k) => { const a = yaw + s * 0.9, g = h * 0.5, w = (v * 2 - 1) * g * 0.52 * (0.7 + 0.4 * t), q = turn(a, g * t * 0.6 * mix(0.6, 1, k), g * t * 0.85, w); return [x + q[0], y + q[1], z + q[2]]; }, (t) => [u + (1 - u) * t, 0.85 - 0.5 * t * t, 0.25 * t * t]); }
    }, 0.5); },
  },
  // Sea lavender: a haze of small slate-blue stars held up on wire, in drifts over the open pan
  lavender: {
    many: 800, size: [0.6, 1.25], tall: 0.095, far: [2.6, 3.7], shade: 0.03, gap: 0.05, clump: 0.24, tilt: 0.25, sway: [0.8, 0.7, 0.2, 0], ring: [8, 0.5],
    cut: 'star', pairs: 5, tint: ['#7f93c4', '#a3b7d6'], pale: '#5d7a6c', glow: '#b7d4ff', skin: ['cap', 'blade'], open: [0.1, 0.8, 0, 1.6], veins: [0.2, 0.3], bend: 1.2, sheen: 0.2,
    where: (S) => dry(S) * salt(S) * S.calm * (S.slope < 0.6 ? 1 : 0.2) * (0.5 * drift(S, 4, 0.8) + 0.5 * S.near('crystals') * (1 - S.soft) + 0.5 * S.near('mirror') + 0.35 * verge(S) + 0.25 * S.spring) * (1 - 0.7 * S.near('bones')),
    shape: (S, r) => {
      ring(S, 5, r, (yaw) => {
        const h = 0.066 + 0.03 * r(), out = 0.02 + 0.026 * r(), P = (u, k) => turn(yaw, out * u * u * mix(0.7, 1.1, k) + 0.002, h * Math.sin(u * 1.45) * mix(0.9, 1, k), 0);
        ribbon(S, P, (u) => 0.0011 * (1.2 - 0.6 * u), yaw, 2, (u) => [u, 0, 0]);
        for (let i = 0; i < 6; i++) {
          const u = 0.6 + 0.4 * i / 5, a = yaw + i * 2.4 + r(), g = (0.007 + 0.012 * r()) * (1.25 - 0.6 * (i / 5)), at = (k) => { const p = P(u, k); return [p[0] + Math.cos(a) * g, p[1] + 0.004 + 0.0035 * (i % 3), p[2] + Math.sin(a) * g]; };
          if (i === 1) S.sheet(1, 1, (t, v, k) => { const p = P(u - 0.12, k), q = at(k), w = (v - 0.5) * 0.0012; return [mix(p[0], q[0], t) - Math.sin(a) * w, mix(p[1], q[1], t), mix(p[2], q[2], t) + Math.cos(a) * w]; }, (t) => [u, 0, 0]);
          card(S, at, (k) => mix(0.0032, 0.0058, k) * (0.8 + 0.2 * (i % 3)), [Math.cos(a) * 0.7, 1, Math.sin(a) * 0.7], { mat: () => [u, 1, 0.16] });
        }
      }, 0.8);
      ring(S, 4, r, (yaw) => leaf(S, { yaw: yaw + 0.5, len: 0.028 + 0.01 * r(), wid: 0.0058, rise: [0.5, 0.35], droop: [0.25, 0.3], nu: 3, nv: 1, base: 0.002 }));
      for (let i = 0; i < 2; i++) seed(S, turn(i * 2.6, 0.02, 0.08, 0));
    },
  },
  // Saltgrass: tussocks gone to straw at the ends, with nodding heads the wind goes over in waves
  saltgrass: {
    many: 820, size: [0.45, 1.2], tall: 0.12, far: [2.9, 4.1], shade: 0.05, gap: 0.05, clump: 0.34, tilt: 0.25, sway: [0.8, 0.8, 0.15, 0], ring: [6, 0.5],
    cut: 'fern', pairs: 9, tint: ['#6f8a5c', '#9a8f58'], pale: '#e0c98c', glow: '#f4e6b0', skin: ['blade', 'blade'], open: [0.05, 0.5, 0, 0.8], veins: [0.2, 0.1], bend: 1.7, sheen: 0.3,
    where: (S) => dry(S) * S.calm * smooth(0.95, 0.7, S.stain) * (0.9 * S.near('bones') + 0.45 * drift(S, 5, 1.0) + 0.4 * S.near('mirror') + 0.35 * S.near('towers') + 0.7 * smooth(0.25, 0.5, S.stain) + 0.4 * verge(S) * drift(S, 6, 0.9) + 0.25 * S.edge),
    shape: (S, r) => {
      ring(S, 10, r, (yaw, i) => { const l = 0.07 + 0.045 * r(), out = l * (0.35 + 0.45 * r()), own = (r() - 0.5) * 0.03; ribbon(S, (u, k) => turn(yaw, 0.003 + out * u ** 1.7 * mix(1.35, 0.9, k), l * (1.25 * Math.sin(u * mix(2.0, 1.55, k)) - 0.28 * u * u * mix(1.6, 0.6, k)), own * u * u), (u) => 0.0019 * (1 - u ** 3), yaw + 0.9, 3, (u) => [u, 1 - 0.6 * u * u, 0], true); }, 0.9);
      ring(S, 4, r, (yaw) => {
        const h = 0.11 + 0.035 * r(), out = 0.03 + 0.025 * r(), P = (u, k) => turn(yaw, 0.002 + out * u * u * mix(1.5, 1, k), h * Math.sin(u * mix(2.05, 1.75, k)), 0);
        ribbon(S, (u, k) => P(u * 0.76, k), () => 0.0009, yaw, 3, (u) => [u * 0.76, 0.45, 0], true);
        S.sheet(2, 1, (u, v, k) => { const p = P(0.72 + 0.28 * u, k), w = (v * 2 - 1) * 0.0085 * (0.5 + 1.2 * u - 1.3 * u * u); return [p[0] - Math.sin(yaw) * w, p[1] - 0.004 * u * u, p[2] + Math.cos(yaw) * w]; }, (u) => [0.76 + 0.24 * u, 0.1, 0.12]);
      }, 0.8);
      for (let i = 0; i < 2; i++) seed(S, turn(i * 3 + 0.5, 0.03, 0.11, 0));
    },
  },
  // Sea holly: all spikes, blue as steel, its ruffs shut round their cones like fists until it wakes
  holly: {
    many: 340, size: [0.6, 1.3], tall: 0.075, far: [2.6, 3.7], shade: 0.045, gap: 0.06, clump: 0.3, tilt: 0.2, sway: [0.25, 0.4, 0.1, 0], ring: [15, 0.18],
    cut: 'star', pairs: 11, tint: ['#6f95b8', '#8fb0c9'], pale: '#4f7688', glow: '#a9dcff', skin: ['cap', 'blade'], open: [0.05, 0.6, 0, 1.6], veins: [0.5, 0.4], bend: 0.5, sheen: 1.2,
    where: (S) => dry(S) * salt(S) * S.calm * (0.55 * S.near('bones') + 0.5 * S.near('towers') + 0.5 * S.near('crystals') * (1 - S.soft) + 0.22 * drift(S, 7, 0.6)),
    shape: (S, r) => {
      ring(S, 3, r, (yaw, i) => {
        const h = (i ? 0.036 : 0.056) + 0.014 * r(), out = i ? 0.018 + 0.012 * r() : 0.003, P = (u) => turn(yaw, out * u, h * u, 0), top = P(1), up = [Math.cos(yaw) * out * 14, 1, Math.sin(yaw) * out * 14];
        ribbon(S, P, () => 0.0014, yaw + 0.7, 1, (u) => [u, 0, 0]);
        card(S, () => top, (k) => mix(0.012, 0.0185, k), up, { cup: (k) => mix(1.5, 0.22, k), nu: 2 });
        card(S, () => [top[0], top[1] + 0.002, top[2]], (k) => mix(0.009, 0.0125, k), up, { mat: () => [1, 1, 0.08] });
        pod(S, top, { r: (u) => 0.0042 * Math.sin(Math.PI * (0.2 + 0.72 * u)), tall: () => 0.0105, nu: 2, sides: 4, tinted: 0, glow: (u) => 0.35 * u });
      }, 0.7);
      ring(S, 5, r, (yaw) => leaf(S, { yaw, len: 0.036 + 0.01 * r(), wid: 0.0085, rise: [0.75, 0.42], droop: [0.3, 0.32], fold: [0, 0], nu: 4, nv: 1, base: 0.002, teeth: 0.42 }));
      seed(S, [0.002, 0.06, 0]);
    },
  },
  // Ice-plant: mats of fat fingers, beaded all over with what looks like dew and is salt, straw daisies open among them
  iceplant: {
    many: 1050, size: [0.6, 1.6], tall: 0.022, far: [2.0, 3.1], shade: 0.024, gap: 0.02, clump: 0.2, lies: 0.95, tilt: 0.15, sway: [0.1, 0.3, 0, 0.4], ring: [9, 0.12],
    tint: ['#6fae9c', '#8fae78'], pale: '#e9d3a0', glow: '#bff2e2', skin: ['leaf', 'blade'], dew: 1, open: [0.1, 0.7, 0, 1.6], veins: [0.3, 0.35], bend: 0.15, sheen: 1.8,
    where: (S) => dry(S) * salt(S) * (0.55 * S.near('bones') * drift(S, 8, 0.4) + 0.55 * S.near('steps') * S.calm + 0.7 * S.spring * drift(S, 8, 0.4) + 0.4 * S.near('reef') + 0.22 * drift(S, 8, 0.4) + 0.3 * verge(S) * drift(S, 9, 0.6)),
    shape: (S, r) => {
      for (let q = 0; q < 3; q++) { const [x, , z] = turn(q * 2.2 + r(), q ? 0.017 + 0.007 * r() : 0, 0, 0); ring(S, 4, r, (yaw) => {
        const l = 0.0135 + 0.005 * r(), up = 0.5 + 0.7 * r(), P = (u, k) => { const a = mix(up + 0.55, up, k); return turn(yaw, 0.002 + l * u * Math.cos(a), 0.002 + l * u * Math.sin(a), 0); };
        S.sheet([0, 0.62, 1], 2, (u, v, k) => { const a = v * 2 - 1, p = P(u - (u === 1) * 0.1 * Math.abs(a), k), R = [0.002, 0.0032, 0.0029][Math.ceil(u * 1.5)]; return [x + p[0] - Math.sin(yaw) * a * R, p[1] + (1 - Math.abs(a)) * R * 1.1, z + p[2] + Math.cos(yaw) * a * R]; }, (u) => [u, 1 - 0.45 * u * u, 0.05 * u]);
      }, 0.8); }
      const f = turn(r() * 6, 0.008, 0, 0); daisy(S, () => [f[0], 0.0125, f[2]], 0.0115, 7);
    },
  },
  // Bulrushes: the tall things of the springs, in stands you go round. Their brown heads hold down that flies when something lands by them
  bulrush: {
    many: 250, size: [0.55, 1.15], tall: 0.24, far: [3.4, 4.4], shade: 0.05, gap: 0.075, clump: 0.17, tilt: 0.12, sway: [0.35, 0.7, 0.1, 0], ring: [5, 0.4],
    tint: ['#5f9a7c', '#8a9a5a'], pale: '#6b4a33', glow: '#a9efcf', skin: ['blade', 'moss'], open: [0.1, 0.5, 0, 0.7], veins: [0.35, 0.15], bend: 1.6, sheen: 0.6,
    where: (S) => (S.pool > -0.035 && S.slope < 0.7 ? 1 : 0) * salt(S) * S.calm * (S.her > 1.25 ? 1 : 0) * smooth(0.18, 0.04, S.pool) * (0.25 + 0.75 * S.spring) * (0.25 + drift(S, 10, 0.35)),
    shape: (S, r) => {
      ring(S, 8, r, (yaw) => { const h = 0.15 + 0.09 * r(), out = 0.02 + 0.04 * r(), own = (r() - 0.5) * 0.05; ribbon(S, (u, k) => turn(yaw, 0.004 + out * u * u * mix(1.7, 1, k), h * (u - 0.1 * u ** 4 * mix(2.4, 1, k)), own * u * u), (u) => 0.0034 * (1 - u ** 4), yaw + 1.1 + own * 9, 3, (u) => [u, 1 - 0.25 * u ** 3, 0]); }, 0.8);
      ring(S, 3, r, (yaw) => {
        const h = 0.17 + 0.07 * r(), out = 0.01 + 0.03 * r(), P = (u, k) => turn(yaw, 0.003 + out * u * u * mix(1.5, 1, k), h * u, 0), q = P(0.8, 0.6);
        ribbon(S, P, () => 0.0011, yaw + 0.5, 3, (u) => [u, 1, 0.3 * smooth(0.85, 1, u)]);
        pod(S, q, { r: (u) => 0.0056 * Math.min(1, 2.6 * Math.sin(Math.PI * Math.min(1, 0.03 + 0.95 * u))), tall: () => 0.034, nu: 3, sides: 4, tinted: 0, bend: 0.85 });
        seed(S, [q[0], q[1] + 0.02, q[2]]); seed(S, [q[0] + 0.002, q[1] + 0.03, q[2]]);
      }, 0.9);
    },
  },
  // Squills: they put up one bare spire each, out of blown salt, and open it star by star from the bottom
  squill: {
    many: 260, size: [0.6, 1.15], tall: 0.21, far: [3.3, 4.4], shade: 0.035, gap: 0.075, clump: 0.36, tilt: 0.14, sway: [0.4, 0.4, 0, 0], ring: [4.5, 0.4],
    cut: 'star', pairs: 6, tint: ['#e6dcc0', '#cfd8dc'], pale: '#6f8f7c', glow: '#fff0c4', skin: ['cap', 'blade'], open: [0, 0.6, 0, 1.5], veins: [0.25, 0.2], bend: 1.1, sheen: 0.3,
    where: (S) => dry(S) * salt(S) * S.calm * (0.75 * S.near('bones') + 0.18 * S.near('towers') + 0.12 * drift(S, 11, 0.7) + 0.25 * S.near('reef') * S.edge),
    shape: (S, r) => {
      ring(S, 2, r, (yaw, i) => {
        const h = (i ? 0.14 : 0.19) + 0.03 * r(), out = 0.006 + 0.02 * r(), P = (u, k) => turn(yaw, 0.003 + out * u * u * mix(2, 1, k), h * u, 0), n = i ? 12 : 17;
        ribbon(S, P, (u) => 0.002 * (1.2 - 0.8 * u), yaw + 0.8, 3, (u) => [u, 0, 0]);
        for (let q = 0; q < n; q++) { const u = 0.36 + 0.64 * q / (n - 1), a = q * 2.4 + yaw, late = 0.55 * q / n, big = 0.0098 * (1.15 - 0.75 * q / n), g = 0.0065 * (1.1 - 0.7 * q / n), c = Math.cos(a), s = Math.sin(a);
          card(S, (k) => { const p = P(u, k), o = smooth(late, late + 0.45, k); return [p[0] + c * g * mix(0.5, 1, o), p[1] + 0.002, p[2] + s * g * mix(0.5, 1, o)]; }, (k) => big * mix(0.6, 1, smooth(late, late + 0.45, k)), [c, 0.55, s], { mat: () => [u, 1, 0.14 + 0.1 * u] }); }
      }, 0.9);
      ring(S, 5, r, (yaw) => leaf(S, { yaw, len: 0.075 + 0.02 * r(), wid: 0.0062, rise: [0.8, 0.6], droop: [0.6, 0.62], fold: [0.7, 0.4], nu: 4, nv: 1, base: 0.003, outline: (u) => (0.8 + 0.5 * u) * (1 - u ** 2.6) }));
      for (let i = 0; i < 2; i++) seed(S, [0.008, 0.11 + 0.05 * i, 0.004]);
    },
  },
  // Thrift: tight green cushions on the terraces, each with its handful of apricot heads on wires
  thrift: {
    many: 760, size: [0.6, 1.35], tall: 0.05, far: [2.5, 3.6], shade: 0.012, gap: 0.035, clump: 0.22, lies: 0.8, tilt: 0.15, sway: [0.6, 0.8, 0, 0], ring: [10, 0.45],
    cut: 'star', pairs: 27, tint: ['#e8b68c', '#ead6a4'], pale: '#83ac86', glow: '#ffe3b8', skin: ['cap', 'cap'], open: [0.1, 0.8, 0, 1.6], veins: [0.15, 0.15], bend: 1.1, sheen: 0.15,
    where: (S) => dry(S) * salt(S) * S.calm * (0.85 * S.near('pools') + 0.7 * S.near('steps') + 0.6 * S.steps * (1 - S.near('towers')) + 0.3 * S.near('reef') + 0.16 * drift(S, 12, 0.5)),
    shape: (S, r) => {
      card(S, () => [0, 0.0135, 0], () => 0.021, [0, 1, 0], { cup: () => -0.6, nu: 3, mat: () => [0, 0, 0] });
      ring(S, 6, r, (yaw, i) => { const c = Math.cos(yaw), s = Math.sin(yaw), d = i % 2 ? 0.012 : 0.007; card(S, () => [c * d, i % 2 ? 0.0085 : 0.013, s * d], () => 0.0125, [c, i % 2 ? 0.8 : 2, s], { mat: () => [0.1, 0, 0] }); });
      ring(S, 5, r, (yaw) => {
        const h = 0.03 + 0.02 * r(), out = 0.006 + 0.018 * r(), P = (u) => turn(yaw, out * u * (0.5 + 0.5 * u), 0.008 + h * u, 0), top = P(1), R = (k) => mix(0.0038, 0.0072, k);
        ribbon(S, P, () => 0.0009, yaw, 1, (u) => [u, 0.1, 0], 'star');
        for (const [x, y, z] of [[Math.cos(yaw), 0.25, Math.sin(yaw)], [-Math.sin(yaw), 0.25, Math.cos(yaw)], [0, 1, 0]]) card(S, () => top, R, [x, y, z], { mat: () => [1, 1, 0.14] });
      }, 0.9);
      seed(S, [0.008, 0.045, 0]);
    },
  },
  // Fringes: what hangs from the lips of the stacked pools, a bead of light at the end of every thread
  fringe: {
    many: 340, size: [0.55, 1.15], tall: 0.09, far: [2.8, 4.0], shade: 0, tilt: 0, hang: 0.04, rare: true, clump: 0.03, sway: [0.6, 0.6, 0, 0], ring: [3.2, 0.6],
    tint: ['#5f9c8c', '#8aa268'], pale: '#cfe3c4', glow: '#a6f2dc', skin: ['blade', 'blade'], open: [0.1, 0.8, 0, 1.2], veins: [0.25, 0.4], bend: 0.7,
    where: (S) => smooth(0.9, 1.5, S.slope) * salt(S) * (0.7 * S.steps + S.near('pools') + 0.6 * S.near('reef') + 0.1 * S.near('crystals')) * (S.pool < 0.4 ? 1 : 0.4),
    shape: (S, r) => ring(S, 7, r, (_, i) => {
      const from = (i - 3) * 0.011 + (r() - 0.5) * 0.008, len = 0.03 + 0.075 * r() ** 1.3, out = 0.042 + 0.02 * r(), P = (u, k) => [out * smooth(0, 0.35, u) + mix(0, 0.012, k) * u * u, 0.012 * Math.sin(Math.min(1, u * 2.6) * Math.PI) - len * Math.max(0, u - 0.18), from + 0.004 * Math.sin(u * 5 + i)];
      S.sheet([0, 0.11, 0.22, 0.33, 0.6, 1], 1, (u, v, k) => { const p = P(u, k); return [p[0], p[1], p[2] + (v * 2 - 1) * 0.0021 * (1.25 - 0.8 * u)]; }, (u) => [u, 1, 0.3 * u * u]);
      pod(S, P(1, 0.5), { r: (u, k) => Math.sin(u * Math.PI) * mix(0.0026, 0.0042, k), tall: () => 0.0095, nu: 2, sides: 3, tinted: 0, glow: () => 0.7, hang: 1 });
    }),
  },
  // Pads: rosettes of small round leaves adrift on the pools, a straw-white star open in the middle of some
  pads: {
    many: 420, size: [0.6, 1.5], tall: 0.02, far: [2.5, 3.6], shade: 0, tilt: 0, rare: true, clump: 0.04, lies: 0, wades: true, floats: true, sway: [0.35, 0, 0.5, 0], ring: [2, 0.5],
    cut: 'palm', pairs: 13, tint: ['#5f9a84', '#7f9c62'], pale: '#efe2ba', glow: '#a6f0dc', skin: ['leaf', 'blade'], open: [0.05, 0.8, 0, 1.6], veins: [0.7, 0.5], bend: 0, sheen: 1.5,
    where: (S) => wet(S) * (0.15 + 0.6 * drift(S, 13, 0.3)) * (0.3 + 0.7 * S.spring),
    shape: (S, r) => {
      ring(S, 9, r, (yaw, i) => { const R = (i % 3 ? 0.0095 : 0.0075) * (0.8 + 0.4 * r()), d = i % 3 ? 0.019 + 0.006 * r() : 0.008, [x, , z] = turn(yaw, d, 0, 0); card(S, (k) => [x * mix(0.8, 1, k), 0.0022 + 0.0014 * (i % 3), z * mix(0.8, 1, k)], () => R, [-x * 5, 1, -z * 5], { mat: () => [0, 1, 0.04] }); }, 0.5);
      daisy(S, () => [0, 0.005, 0], 0.0105, 7, 0.4);
    },
  },
  // Eelgrass: ribbons up out of the shallows, lying over on the water and trailing with it
  eelgrass: {
    many: 420, size: [0.6, 1.3], tall: 0.065, far: [2.5, 3.6], shade: 0, rare: true, clump: 0.04, tilt: 0.2, lies: 0, wades: true, sway: [0.7, 0.6, 0.3, 0], ring: [3, 0.6],
    tint: ['#4f8f74', '#7d9a55'], pale: '#cfdc9c', glow: '#8ff0cf', skin: ['blade', 'blade'], open: [0.1, 0.7, 0, 0.8], veins: [0.6, 0.2], bend: 2.2, sheen: 1.4,
    where: (S) => wet(S) * (0.7 * S.near('reef') + 0.35 * drift(S, 14, 0.3)) * smooth(0, -0.05, S.pool),
    shape: (S, r) => ring(S, 5, r, (yaw) => { const l = 0.075 + 0.04 * r(), h = 0.05 + 0.02 * r(), own = r() * 6; ribbon(S, (u, k) => turn(yaw, 0.003 + l * u ** 1.5 * 0.8, h * Math.sin(Math.min(1, u * 1.15) * mix(2.5, 2.0, k)), 0.012 * Math.sin(u * 4 + own) * u), (u) => 0.0034 * (1 - 0.8 * u ** 3), yaw + 0.8, 4, (u) => [u, 1 - 0.7 * u ** 2, 0.08 * u]); }, 0.9),
  },
  // Ringcrust: lichen, in frilled rounds that have run into one another
  ringcrust: {
    many: 1100, size: [0.45, 1.6], tall: 0.012, far: [2.1, 3.1], shade: 0, lies: 1, tilt: 0.05, sway: [0, 0, 0, 0.1], ring: [6, 0], clump: 0.26,
    cut: 'star', pairs: 31, tint: ['#8d9c8c', '#7d959a'], pale: '#b5b2a2', glow: '#c9ead8', skin: ['cap', 'cap'], dew: 0, open: [0.1, 0.4, 0, 0.8], veins: [0.1, 0.45], bend: 0, sheen: 0.1,
    where: (S) => (S.pool > 0.03 && S.slope < 1.3 ? 1 : 0) * salt(S) * (1 - S.soft) * smooth(0.006, 0.014, S.crack) * (0.75 * S.near('towers') + 0.4 * S.near('crystals') + 0.3 * drift(S, 15, 0.5) + 0.25 * S.edge),
    shape: (S, r) => ring(S, 5, r, (yaw, i) => { const d = i ? 0.014 + 0.009 * r() : 0, R = (i ? 0.009 : 0.017) * (0.75 + 0.6 * r()), [x, , z] = turn(yaw, d, 0, 0), y = 0.006 + 0.0008 * (i % 3); for (const q of [0, 1]) card(S, () => [x, y + 0.0009 * q, z], () => R * (q ? 0.55 : 1), [-x * 4, 1, -z * 4], { cup: (k) => mix(0.03, 0.2, k), mat: () => [0, 1 - q, 0] }); }, 0.9),
  },
  // Saltbloom: frost flowers, grown where brine has dried: rosettes of thin curled blades, brittle as ash. They stand there and glint, and hold a little of any light that goes by
  saltbloom: {
    many: 1700, size: [0.45, 1.6], tall: 0.022, far: [2.1, 3.2], shade: 0.014, lies: 0.8, clump: 0.14, stone: true, sway: [0, 0, 0, 0], ring: [1, 0],
    cut: 'fern', pairs: 7, tint: ['#aab4c6', '#ccd3de'], pale: '#97a3b8', glow: '#a9e6ff', skin: ['cap', 'cap'], open: [0, 0, 0, 0], veins: [0.15, 0.5], bend: 0, sheen: 1.6, dew: 0,
    where: (S) => dry(S) * salt(S) * (0.08 + 0.7 * S.near('crystals') + 0.5 * S.near('mirror') * smooth(1.05, 1.2, S.pool + 1) + 0.6 * smooth(0.2, 0.03, S.pool) * (1 - 0.7 * S.spring) + 0.4 * smooth(1.2, 0.9, S.her)),
    shape: (S, r) => { for (const [n, len, up, down] of [[7, 0.019, 0.42, 0.3], [5, 0.015, 0.95, 0.5], [3, 0.01, 1.5, 0.5]]) ring(S, n, r, (yaw) => { const l = len * (0.75 + 0.5 * r()), k = up * (0.85 + 0.3 * r()); leaf(S, { yaw, len: l, wid: l * 0.26, rise: [k, k], droop: [down, down], fold: [0, 0], nu: 2, nv: 1, glow: 0.06 }); }, 0.7); },
  },
  // --- what the bog has left: its moss, close in
  ashmoss: bog(MIRE_PLANTS.ashmoss, { many: 260, size: [0.4, 1.0], pale: '#5d5a44', where: (S) => dry(S) * smooth(0.72, 0.96, S.stain) }),
  starmoss: bog(MIRE_PLANTS.starmoss, { many: 300, tint: ['#6a5638', '#83744a'], rare: true, clump: 0.05, where: (S) => dry(S) * smooth(0.5, 0.85, S.stain) }),
};

// SHORE_PLANTS, with the places of those that have few (`rare`): every square of the land each likes, as often as it likes it
export function placed(here, random) {
  const kinds = Object.fromEntries(Object.entries(SHORE_PLANTS).map(([n, k]) => [n, k.rare ? { ...k, middles: [] } : k])), rare = Object.entries(kinds).filter(([, k]) => k.rare);
  for (let i = 0; i < N * N; i++) { const x = (i % N + 0.5) * CELL - HALF, z = (((i / N) | 0) + 0.5) * CELL - HALF, S = here(x, z); for (const [n, k] of rare) if (random() < k.where(S) * S.likes(n)) k.middles.push([x, z]); }
  for (const [, k] of rare) if (!k.middles.length) k.many = 0;   // (a shore with nowhere for it)
  return kinds;
}
// Once they are grown: what floats stands at the height of its pool, not on the bed under it (brine never rises). None that wants water is left on dry ground, and no fringe where nothing falls
// away below it. And as a clump can reach further than its kind would go: nothing else on the face of a drop, nothing on a road or in a river's bed, and nothing tall where an Elite fights
export function settled(spots, { at, level, slope }, here) {
  for (const [name, k] of Object.entries(SHORE_PLANTS)) {
    const s = spots[name]; let n = 0;
    for (let i = 0; i < s.length; i += 8) {
      const x = s[i], z = s[i + 2], y = level(x, z), S = here(x, z);
      if (S.worn > 0.9 || (k.tall * s[i + 3] > 0.07 && S.calm < 0.1) || (k.wades && y < at(x, z) + 0.006) || (k.hang ? s[i + 1] - at(x + 0.08 * Math.cos(s[i + 4]), z - 0.08 * Math.sin(s[i + 4])) < 0.065 : slope(x, z) > 0.9)) continue;
      s.copyWithin(n, i, i + 8); if (k.floats) s[n + 1] = y - 0.0005; n += 8;
    }
    spots[name] = s.subarray(0, n);
  }
  return spots;
}

// --- how they live ------------------------------------------------------------------------
// the last two landings: where, when, how hard (0..1)
const uShaken = { value: [new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0)] }; let last = 0;
export function shaken(at, drop, t) { if (drop > 0.04) uShaken.value[last ^= 1].set(at.x, at.z, t, Math.min(1, drop * 5)); }

const LIFE = /* glsl */`
uniform vec4 uShaken[2], uDusk;   // uDusk: what sleep does to a colour (rgb), and how much of it
uniform vec3 uWaken;              // how bright they stand asleep and awake, and how strong their own light is awake
// what a landing does here, a moment after it: the further off, the later and the less, and no two plants quite together
float jolted(vec4 q, float seed) { float d = distance(aRoot.xz, q.xy), age = uT - q.z - d * 0.8 - 0.12 * seed; return age < 0.0 ? 0.0 : q.w * smoothstep(0.85, 0.15, d) * exp(-4.5 * age) * sin(age * (16.0 + 8.0 * seed)); }
`;
// Glasswort's own cut: fat jointed fingers swept up either side of a jointed stalk, round at their ends, no two as long
const FERN = '#if CUT == 1 ', FINGERS = /* glsl */`#if CUT == 8
    float side = step(0.0, uv.x), many = uPairs * (0.85 + 0.3 * own), s = u * many - x * 0.9 + 0.45 * side, f = fract(s) - 0.5, fat = 0.3 + 0.08 * other, bead = 0.8 + 0.2 * cos(x * 21.0), span = fwidth(u) * many + fwidth(x) * 0.9;
    float long_ = (0.66 + 0.34 * fract(sin(floor(s) * 12.9898 + vLife.w * 40.0 + side * 5.0) * 43.7)) * (1.05 - 0.25 * u);
    float d = max((1.0 - length(vec2(max(0.0, x - long_ + 0.24) / 0.24, f / (fat * bead)))) * fat, (1.0 - length(vec2(x / (0.2 * (0.88 + 0.12 * cos(u * many * 12.5664))), max(0.0, u - 0.88) / 0.12))) * 0.4), a = mix(clamp(d / max(span, 1e-4) + 0.5, 0.0, 1.0), 1.0, smoothstep(0.9, 1.9, span));   // (too far off to tell them apart: a whole sheet)
    uv = vec2(f * 1.6, x);
    return a;
  #elif CUT == 1 `;
export function fingered(material) { if (!material.fragmentShader.includes(FERN)) throw new Error('shore-plants: the jungle\'s ferns are cut another way'); material.fragmentShader = material.fragmentShader.replace(FERN, () => FINGERS); material.defines.CUT = 8; }
// what the shore asks of a plant besides the jungle's shader
export function suitShore(material, kind) {
  const cut = (a, b) => { if (!material.vertexShader.includes(a)) throw new Error(`shore-plants: the jungle's plants have no ${a}`); material.vertexShader = material.vertexShader.replace(a, () => b); };
  if (kind.fingers) fingered(material);
  if (kind.stone) return;
  if (kind.bog) { cut('void main() {', `${SALT}void main() {`); cut('vWet = uPosed', 'vTint = mix(vTint, vec3(dot(vTint, vec3(0.3, 0.5, 0.2))) * vec3(0.72, 0.76, 0.84), smoothstep(0.95, 0.6, texture2D(uKind, onMap(aRoot.xz)).b)); vWet = uPosed'); return; }   // (it goes grey, and then white)
  Object.assign(material.uniforms, { uShaken, uDusk: { value: new THREE.Vector4(...LOOK.nums('shore-plant-dusk', [0.84, 0.98, 1.24, 0.42])) }, uWaken: { value: new THREE.Vector3(...LOOK.nums('shore-plant-light', [0.8, 1.15, 0.6])) } });
  // (each in its own time: they open one after another as the river's coming goes over them. A tall one right against the camera isn't there)
  cut('void main() {', `${SALT}${LIFE}void main() { float woke = smoothstep(0.45 * aTurn.w, 0.45 * aTurn.w + 0.55, awakeAt(aRoot.xz)), jolt = jolted(uShaken[0], aTurn.w) + jolted(uShaken[1], aTurn.w);`);
  cut('mix(0.13, 1.0, clamp(high', 'mix(0.42, 1.0, clamp(high');   // (out on the salt no other leaves stand over their feet)
  cut('float size = aRoot.w;', 'float size = aRoot.w * mix(1.0, smoothstep(0.16, 0.42, distance(aRoot.xyz + vec3(0.0, uTall * aRoot.w * 0.6, 0.0), cameraPosition)), step(0.06, uTall));');
  cut('clamp(uOpen.x + ', 'clamp(uOpen.x + 0.9 * woke + ');
  cut('float b = aMat.x * aMat.x * uBend', 'float b = (0.45 + 0.65 * woke) * aMat.x * aMat.x * uBend');
  cut('// and whatever it is, it lies down', `p.xz += (away * 0.3 + 0.25 * vec2(sin(seed * 50.0), cos(seed * 50.0))) * abs(up) * jolt; p.y *= 1.0 - 0.18 * jolt;
    p.xz += vec2(sin(seed * 71.0), cos(seed * 71.0)) * up * up / (uTall * aRoot.w + 0.01) * 0.45 * (1.0 - woke);   // (asleep it hangs over to one side)
    // and whatever it is, it lies down`);
  // seed: out of its head as the jolt goes by, up a little way, then off down the wind as it sinks
  cut('  n = normalize(n);\n', `  if (aPart.w < -0.5) {
    float most = 0.0; vec3 to = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      vec4 q = uShaken[i]; float d = distance(aRoot.xz, q.xy), own_ = dice(seed, aPart.x * 97.0 + aPart.y * 31.0 + float(i)), age = uT - q.z - d * 0.8 - 0.3 * own_, there = q.w * smoothstep(0.8, 0.4, d) * smoothstep(0.0, 0.15, age) * smoothstep(1.6 + 1.4 * own_, 0.9, age);
      if (there > most) { most = there; float a = own_ * 40.0 + age * 1.6; to = vec3(uWind.x, 0.0, uWind.y) * 0.045 * age * (0.6 + own_) + vec3(cos(a), 0.0, sin(a)) * 0.014 * min(1.0, age) + vec3(0.0, 0.14 * age * exp(-1.1 * age) * (0.5 + own_), 0.0); }
    }
    vec3 eye = normalize(cameraPosition - at), side = normalize(vec3(eye.z, 0.0, -eye.x)); vec2 c = vec2(aUv.x, aUv.y * 2.0 - 1.0); turnBy(seed * 20.0 + uT * 1.5, c);
    at += to + (side * c.x + cross(eye, side) * c.y * 0.6) * 0.0042 * most;
  }
  n = normalize(n);\n`);
  cut('vWet = uPosed', 'vTint = mix(mix(vTint, dot(vTint, vec3(0.3, 0.5, 0.2)) * uDusk.rgb, uDusk.a) * uWaken.x, vTint * uWaken.y, woke); vWet = uPosed');
  // its own light: low asleep, a slow breath of it awake, and a pulse runs up it from the root
  cut('(0.35 + 0.9 * w.r + 0.7 * w.g)', '(0.12 + woke * uWaken.z * (0.75 + 0.25 * sin(uT * 0.9 + seed * 40.0 + aRoot.x * 3.0)) + 2.4 * smoothstep(aMat.x * 0.3, aMat.x * 0.3 + 0.35, w.r))');
}
