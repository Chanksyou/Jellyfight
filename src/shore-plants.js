// The Paleshore's garden: entries of the same kind as jungle-plants.js PLANTS, drawn and grown by it.
//
// Salt kills what is thin-skinned, so what grows here is fat, waxy, bristly or bone dry. It grows where the land gives it shelter: in drifts along the foot of the cliffs, round the pools, down the river's banks and the
// roads' shoulders (`drifts`), tied together by moss, and each place has a garden of its own (`GARDENS`): it is there to show the land, not itself.
//
// Asleep it is dusk to them: their colours are there but quiet, they stand shut and lean, and hardly move. Awake (shore-salt.js `awakeAt`; round the springs from
// the first night) they open, brighten and stir, as one soft wave along the drift. A pulse opens even a sleeping one for a moment, and its light runs up them from the root; they shut
// as a corrupted bug goes by; and a landing near them goes through them as a jolt and shakes their seed loose (`shaken`). `suitShore` is all of that.
//
// None is pink, red or violet-red, and none a hot orange: those are the corruption's and the Warnings'. Warm here is apricot, straw, sand gold and wine brown.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { leaf, mix, pod, ring, turn } from './jungle-plants.js';
import { MIRE_PLANTS } from './mire-plants.js';
import { HALF, PLAY, smooth } from './jungle-land.js';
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
// the crust it broke coming up: `n` plates and crumbs of it round the foot, `d` out and about `big` across, tipped up against what pushed them. The shader gives
// them the ground's own salt, and their broken edges (suitShore)
const crust = (S, r, n, d, big) => { ring(S, n, r, (yaw) => { const l = big * (0.9 + 0.9 * r()), w = l * (0.55 + 0.45 * r()), from = d * (0.7 + 0.5 * r()), up = l * (0.2 + 0.45 * r()), skew = (r() - 0.5) * 0.7; S.petal = [-2, 0, 0]; S.sheet(1, 1, (u, v) => turn(yaw, from + l * u, up * (1 - 1.25 * u), ((v - 0.5) * 2 + skew * u) * w), () => [0, 0, 0]); }, 1.1); S.petal = [0, 0, 0]; };
// a daisy: one sheet, its rim cut in `n` narrow petals, shut upright at rest
const daisy = (S, P, R, n, glow = 0.25) => S.sheet(1, n * 2, (u, v, k) => { const a = v * TAU, p = P(k), odd = Math.round(v * n * 2) % 2, r = R * u * (u === 1 && odd ? 0.5 : 1) * mix(0.3, 1, k); return [p[0] + Math.cos(a) * r, p[1] + R * u * mix(1, 0.16, k), p[2] + Math.sin(a) * r]; }, (u) => [0.7, 0, u ? glow : glow * 2.5], (u, v) => [Math.abs(v * n * 2 % 2 - 1), u], [0, 1, 0]);

// --- where ------------------------------------------------------------------------------
// Each place has a garden of its own: one kind that leads it (the first), and two or three that go with it, each with its share. Everywhere else has the garden of the place that is nearest, and one goes over into the
// next where they meet (`drifts`). `cushion` lies under all of them
export const GARDENS = {
  bog: { glasswort: 5, starmoss: 2, bulrush: 1 },                  // the bog's end, and the springs that have no place to them
  reef: { lavender: 5, bulrush: 1, iceplant: 0.8 },                // the lagoon
  pools: { thrift: 5, saltgrass: 1.4, amberwort: 0.4 },            // the stacked pools
  bones: { saltgrass: 5, ringcrust: 0.8, squill: 1 },
  crystals: { iceplant: 5, ringcrust: 0.8, saltbloom: 0.4 },       // the crater
  mirror: { saltbloom: 5, ringcrust: 0.8, lavender: 0.8 },         // the Wrackhound's glass
  towers: { ringcrust: 4, holly: 3, saltbloom: 0.4 },              // the Saltwright's
  steps: { amberwort: 5, iceplant: 1, thrift: 0.5 },               // the Shellwarden's
};
// how near to its drift's edge a kind keeps: the taller, the closer up against what stands there
const back = (k, b) => { const from = Math.min(0.7, Math.max(-0.2, (k.tall - 0.03) * 5)); return smooth(from - 0.14, from + 0.14, b); };
const wet = (S) => (S.pool < -0.02 && S.stain < 0.3 && S.her > 1.15 ? S.room : 0), drift = (S, own, wide = 0.5) => smooth(0.02, 0.24, S.patch(own, wide));
const bog = (kind, more) => ({ ...kind, bog: true, ...more });
export const SHORE_PLANTS = {
  // Glasswort: fat little jointed fingers, blunt at their ends, that lever the plates apart where the bog's water still comes. Grey green, and brown at the tips
  glasswort: {
    size: [0.45, 1.0], foot: 0.016, tall: 0.05, far: [2.1, 3.1], shade: 0.018, gap: 0.02, lies: 0.8, tilt: 0.25, sway: [0.45, 0.5, 0, 0.05], ring: [14, 0.3],
    cut: 'fern', fingers: true, pairs: 3, tint: ['#40695c', '#5a6d48'], pale: '#6f6049', glow: '#9ff0c8', skin: ['blade', 'blade'], open: [0.1, 0.6, 0, 1.6], veins: [0.25, 0.1], bend: 0.5, sheen: 1.1,
    shape: (S, r) => { ring(S, 6, r, (yaw, i) => sprig(S, yaw, i ? 0.004 + 0.012 * r() : 0, (i ? 0.026 : 0.04) + 0.018 * r(), i ? 0.35 + 0.3 * r() : 0.06, 0.5, 2, 0.8, 0.12), 0.7); crust(S, r, 2, 0.004, 0.014); },
  },
  // Amberwort: glasswort gone to wood, a bush as high as the jelly's knee and higher, wine brown, and pale as sand at the tips
  amberwort: {
    size: [0.55, 1.25], foot: 0.022, tall: 0.1, far: [2.9, 4.1], shade: 0.06, gap: 0.07, sway: [0.35, 0.7, 0.25, 0], ring: [7, 0.25],
    cut: 'fern', fingers: true, pairs: 6, tint: ['#4e3a38', '#465348'], pale: '#b39a84', glow: '#e2d2b6', skin: ['blade', 'blade'], open: [0.1, 0.5, 0, 1.4], veins: [0.25, 0.2], bend: 0.9, sheen: 0.8,
    shape: (S, r) => { ring(S, 7, r, (yaw, i) => {
      const h = 0.075 + 0.03 * r(), l = 0.35 + 0.35 * r(); sprig(S, yaw, 0.004, h, l, 0.3, 3, 0.7, 0.22);
      for (const s of [-1, 1]) { const u = 0.35 + 0.2 * r(), [x, y, z] = turn(yaw, 0.004 + h * l * u ** 1.6, h * u * (1 - 0.22 * l * u), 0); S.sheet(2, 1, (t, v, k) => { const a = yaw + s * 0.9, g = h * 0.5, w = (v * 2 - 1) * g * 0.52 * (0.7 + 0.4 * t), q = turn(a, g * t * 0.6 * mix(0.6, 1, k), g * t * 0.85, w); return [x + q[0], y + q[1], z + q[2]]; }, (t) => [u + (1 - u) * t, 0.85 - 0.5 * t * t, 0.25 * t * t]); }
    }, 0.5); crust(S, r, 2, 0.006, 0.02); },
  },
  // Sea lavender: a haze of small slate-blue stars held up on wire, round the lagoon
  lavender: {
    size: [0.6, 1.25], foot: 0.024, tall: 0.095, far: [2.6, 3.7], shade: 0.03, gap: 0.05, tilt: 0.25, sway: [0.8, 0.7, 0.2, 0], ring: [8, 0.5],
    cut: 'star', pairs: 5, tint: ['#4e5f88', '#5f7094'], pale: '#4c6556', glow: '#b7d4ff', skin: ['cap', 'blade'], open: [0.1, 0.8, 0, 1.6], veins: [0.2, 0.3], bend: 1.2, sheen: 0.2,
    shape: (S, r) => {
      ring(S, 5, r, (yaw) => {
        const h = 0.066 + 0.03 * r(), out = 0.02 + 0.026 * r(), P = (u, k) => turn(yaw, out * u * u * mix(0.7, 1.1, k) + 0.002, h * Math.sin(u * 1.45) * mix(0.9, 1, k), 0);
        ribbon(S, P, (u) => 0.0011 * (1.2 - 0.6 * u), yaw, 2, (u) => [u, 0, 0]);
        for (let i = 0; i < 6; i++) {
          const u = 0.6 + 0.4 * i / 5, a = yaw + i * 2.4 + r(), g = (0.007 + 0.012 * r()) * (1.25 - 0.6 * (i / 5)), at = (k) => { const p = P(u, k); return [p[0] + Math.cos(a) * g, p[1] + 0.004 + 0.0035 * (i % 3), p[2] + Math.sin(a) * g]; };
          if (i === 1) S.sheet(1, 1, (t, v, k) => { const p = P(u - 0.12, k), q = at(k), w = (v - 0.5) * 0.0012; return [mix(p[0], q[0], t) - Math.sin(a) * w, mix(p[1], q[1], t), mix(p[2], q[2], t) + Math.cos(a) * w]; }, (t) => [u, 0, 0]);
          card(S, at, (k) => mix(0.0027, 0.0041, k) * (0.8 + 0.2 * (i % 3)), [Math.cos(a) * 0.7, 1, Math.sin(a) * 0.7], { mat: () => [u, 1, 0.16] });
        }
      }, 0.8);
      ring(S, 4, r, (yaw) => leaf(S, { yaw: yaw + 0.5, len: 0.028 + 0.01 * r(), wid: 0.0058, rise: [0.5, 0.35], droop: [0.25, 0.3], nu: 3, nv: 1, base: 0.002 }));
      for (let i = 0; i < 2; i++) seed(S, turn(i * 2.6, 0.02, 0.08, 0));
      crust(S, r, 2, 0.005, 0.016);
    },
  },
  // Saltgrass: tussocks gone to straw at the ends, with nodding heads the wind goes over in waves
  saltgrass: {
    size: [0.45, 1.2], foot: 0.014, tall: 0.12, far: [2.9, 4.1], shade: 0.05, gap: 0.059, tilt: 0.25, sway: [0.8, 0.8, 0.15, 0], ring: [6, 0.5],
    cut: 'fern', pairs: 9, tint: ['#6b8259', '#8f8656'], pale: '#c4b07c', glow: '#f4e6b0', skin: ['blade', 'blade'], open: [0.05, 0.5, 0, 0.8], veins: [0.2, 0.1], bend: 1.7, sheen: 0.3,
    shape: (S, r) => {
      ring(S, 8, r, (yaw, i) => { const l = 0.07 + 0.045 * r(), out = l * (0.35 + 0.45 * r()), own = (r() - 0.5) * 0.03; ribbon(S, (u, k) => turn(yaw, 0.003 + out * u ** 1.7 * mix(1.35, 0.9, k), l * (1.25 * Math.sin(u * mix(2.0, 1.55, k)) - 0.28 * u * u * mix(1.6, 0.6, k)), own * u * u), (u) => 0.0019 * (1 - u ** 3), yaw + 0.9, 3, (u) => [u, 1 - 0.6 * u * u, 0], true); }, 0.9);
      ring(S, 3, r, (yaw) => {
        const h = 0.11 + 0.035 * r(), out = 0.03 + 0.025 * r(), P = (u, k) => turn(yaw, 0.002 + out * u * u * mix(1.5, 1, k), h * Math.sin(u * mix(2.05, 1.75, k)), 0);
        ribbon(S, (u, k) => P(u * 0.76, k), () => 0.0009, yaw, 3, (u) => [u * 0.76, 0.45, 0], true);
        S.sheet(2, 1, (u, v, k) => { const p = P(0.72 + 0.28 * u, k), w = (v * 2 - 1) * 0.0085 * (0.5 + 1.2 * u - 1.3 * u * u); return [p[0] - Math.sin(yaw) * w, p[1] - 0.004 * u * u, p[2] + Math.cos(yaw) * w]; }, (u) => [0.76 + 0.24 * u, 0.1, 0.12]);
      }, 0.8);
      for (let i = 0; i < 2; i++) seed(S, turn(i * 3 + 0.5, 0.03, 0.11, 0));
      crust(S, r, 2, 0.004, 0.02);
    },
  },
  // Sea holly: all spikes, blue as steel, its ruffs shut round their cones like fists until it wakes
  holly: {
    size: [0.6, 1.3], foot: 0.03, tall: 0.075, far: [2.6, 3.7], shade: 0.045, gap: 0.06, tilt: 0.2, sway: [0.25, 0.4, 0.1, 0], ring: [15, 0.18],
    cut: 'star', pairs: 11, tint: ['#6f95b8', '#8fb0c9'], pale: '#4f7688', glow: '#a9dcff', skin: ['cap', 'blade'], open: [0.05, 0.6, 0, 1.6], veins: [0.5, 0.4], bend: 0.5, sheen: 1.2,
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
      crust(S, r, 2, 0.006, 0.02);
    },
  },
  // Ice-plant: low glassy rosettes, crowded into mats, beaded with what looks like dew and is salt, a straw heart in the oldest
  iceplant: {
    size: [0.6, 1.35], foot: 0.024, tall: 0.014, far: [2.2, 3.2], shade: 0.024, gap: 0.02, lies: 0.95, tilt: 0.15, sway: [0.1, 0.3, 0, 0.4], ring: [9, 0.12],
    cut: 'star', pairs: 9, tint: ['#3c645a', '#4c624c'], pale: '#636a52', glow: '#bff2e2', skin: ['leaf', 'leaf'], dew: 1, open: [0.1, 0.7, 0, 1.6], veins: [0.1, 0.1], bend: 0.1, sheen: 1.3,
    shape: (S, r) => {
      ring(S, 6, r, (yaw, i) => {
        const R = (i ? 0.012 : 0.0155) + 0.004 * r(), [x, , z] = turn(yaw, i ? 0.016 + 0.009 * r() : 0, 0, 0), y = 0.003 + 0.002 * r(), up = [x * 12, 1, z * 12];
        card(S, () => [x, y, z], () => R, up, { cup: (k) => mix(0.75, 0.3, k), nu: 2, mat: () => [0.3, 1, 0.03] });
        card(S, () => [x, y + 0.0022, z], () => R * 0.62, up, { cup: (k) => mix(1.3, 0.7, k), mat: () => [0.4, i ? 0.8 : 0.35, 0.06] });
      }, 0.8);
      crust(S, r, 2, 0.016, 0.0085);
    },
  },
  // Bulrushes: the tall things of the springs, in stands you go round. Their brown heads hold down that flies when something lands by them
  bulrush: {
    size: [0.55, 1.15], foot: 0.02, shallows: true, tall: 0.24, far: [3.4, 4.4], shade: 0.05, gap: 0.075, tilt: 0.12, sway: [0.35, 0.7, 0.1, 0], ring: [5, 0.4],
    tint: ['#5f9a7c', '#8a9a5a'], pale: '#6b4a33', glow: '#a9efcf', skin: ['blade', 'moss'], open: [0.1, 0.5, 0, 0.7], veins: [0.35, 0.15], bend: 1.6, sheen: 0.6,
    shape: (S, r) => {
      ring(S, 8, r, (yaw) => { const h = 0.15 + 0.09 * r(), out = 0.02 + 0.04 * r(), own = (r() - 0.5) * 0.05; ribbon(S, (u, k) => turn(yaw, 0.004 + out * u * u * mix(1.7, 1, k), h * (u - 0.1 * u ** 4 * mix(2.4, 1, k)), own * u * u), (u) => 0.0034 * (1 - u ** 4), yaw + 1.1 + own * 9, 3, (u) => [u, 1 - 0.25 * u ** 3, 0]); }, 0.8);
      ring(S, 3, r, (yaw) => {
        const h = 0.17 + 0.07 * r(), out = 0.01 + 0.03 * r(), P = (u, k) => turn(yaw, 0.003 + out * u * u * mix(1.5, 1, k), h * u, 0), q = P(0.8, 0.6);
        ribbon(S, P, () => 0.0011, yaw + 0.5, 3, (u) => [u, 1, 0.3 * smooth(0.85, 1, u)]);
        pod(S, q, { r: (u) => 0.0056 * Math.min(1, 2.6 * Math.sin(Math.PI * Math.min(1, 0.03 + 0.95 * u))), tall: () => 0.034, nu: 3, sides: 4, tinted: 0, bend: 0.85 });
        seed(S, [q[0], q[1] + 0.02, q[2]]); seed(S, [q[0] + 0.002, q[1] + 0.03, q[2]]);
      }, 0.9);
      crust(S, r, 2, 0.007, 0.02);
    },
  },
  // Squills: they put up one bare spire each, out of blown salt, and open it star by star from the bottom
  squill: {
    size: [0.6, 1.15], foot: 0.045, tall: 0.21, far: [3.3, 4.4], shade: 0.035, gap: 0.075, tilt: 0.14, sway: [0.4, 0.4, 0, 0], ring: [4.5, 0.4],
    cut: 'star', pairs: 6, tint: ['#e6dcc0', '#cfd8dc'], pale: '#6f8f7c', glow: '#fff0c4', skin: ['cap', 'blade'], open: [0, 0.6, 0, 1.5], veins: [0.25, 0.2], bend: 1.1, sheen: 0.3,
    shape: (S, r) => {
      ring(S, 2, r, (yaw, i) => {
        const h = (i ? 0.14 : 0.19) + 0.03 * r(), out = 0.006 + 0.02 * r(), P = (u, k) => turn(yaw, 0.003 + out * u * u * mix(2, 1, k), h * u, 0), n = i ? 12 : 17;
        ribbon(S, P, (u) => 0.002 * (1.2 - 0.8 * u), yaw + 0.8, 3, (u) => [u, 0, 0]);
        for (let q = 0; q < n; q++) { const u = 0.36 + 0.64 * q / (n - 1), a = q * 2.4 + yaw, late = 0.55 * q / n, big = 0.0098 * (1.15 - 0.75 * q / n), g = 0.0065 * (1.1 - 0.7 * q / n), c = Math.cos(a), s = Math.sin(a);
          card(S, (k) => { const p = P(u, k), o = smooth(late, late + 0.45, k); return [p[0] + c * g * mix(0.5, 1, o), p[1] + 0.002, p[2] + s * g * mix(0.5, 1, o)]; }, (k) => big * mix(0.6, 1, smooth(late, late + 0.45, k)), [c, 0.55, s], { mat: () => [u, 1, 0.14 + 0.1 * u] }); }
      }, 0.9);
      ring(S, 5, r, (yaw) => leaf(S, { yaw, len: 0.075 + 0.02 * r(), wid: 0.0062, rise: [0.8, 0.6], droop: [0.6, 0.62], fold: [0.7, 0.4], nu: 4, nv: 1, base: 0.003, outline: (u) => (0.8 + 0.5 * u) * (1 - u ** 2.6) }));
      for (let i = 0; i < 2; i++) seed(S, [0.008, 0.11 + 0.05 * i, 0.004]);
      crust(S, r, 2, 0.006, 0.022);
    },
  },
  // Thrift: tight green cushions about the stacked pools, each with its handful of ochre heads on wires
  thrift: {
    size: [0.6, 1.35], foot: 0.026, tall: 0.05, far: [2.5, 3.6], shade: 0.012, gap: 0.035, lies: 0.8, tilt: 0.15, sway: [0.6, 0.8, 0, 0], ring: [10, 0.45],
    cut: 'star', pairs: 27, tint: ['#b48a66', '#b8a279'], pale: '#5e7863', glow: '#ffe3b8', skin: ['cap', 'cap'], open: [0.1, 0.8, 0, 1.6], veins: [0.15, 0.15], bend: 1.1, sheen: 0.15,
    shape: (S, r) => {
      card(S, () => [0, 0.0135, 0], () => 0.021, [0, 1, 0], { cup: () => -0.6, nu: 3, mat: () => [0, 0, 0] });
      ring(S, 6, r, (yaw, i) => { const c = Math.cos(yaw), s = Math.sin(yaw), d = i % 2 ? 0.012 : 0.007; card(S, () => [c * d, i % 2 ? 0.0085 : 0.013, s * d], () => 0.0125, [c, i % 2 ? 0.8 : 2, s], { mat: () => [0.1, 0, 0] }); });
      ring(S, 5, r, (yaw) => {
        const h = 0.03 + 0.02 * r(), out = 0.006 + 0.018 * r(), P = (u) => turn(yaw, out * u * (0.5 + 0.5 * u), 0.008 + h * u, 0), top = P(1), R = (k) => mix(0.0034, 0.006, k);
        ribbon(S, P, () => 0.0009, yaw, 1, (u) => [u, 0.1, 0], 'star');
        for (const [x, y, z] of [[Math.cos(yaw), 0.25, Math.sin(yaw)], [-Math.sin(yaw), 0.25, Math.cos(yaw)], [0, 1, 0]]) card(S, () => top, R, [x, y, z], { mat: () => [1, 1, 0.14] });
      }, 0.9);
      seed(S, [0.008, 0.045, 0]);
      crust(S, r, 2, 0.018, 0.013);
    },
  },
  // Fringes: rooted in the salt behind a lip, over it and down the rock, jointed like glasswort, a bead of light at the end of some. (x is how far along itself a
  // thread has come, y how far off the rock: the shader lays it down the ground's own face, `trails`)
  fringe: {
    size: [0.5, 1.3], tall: 0.09, far: [2.8, 4.0], shade: 0, tilt: 0, hang: 0.04, trails: true, sway: [0.6, 0.6, 0, 0], ring: [3.2, 0.6],
    cut: 'fern', fingers: true, pairs: 7, tint: ['#5f9c8c', '#8aa268'], pale: '#cfe3c4', glow: '#a6f2dc', skin: ['blade', 'blade'], open: [0.1, 0.8, 0, 1.2], veins: [0.25, 0.4], bend: 0.35,
    shape: (S, r) => {
      ring(S, 6, r, (_, i) => {
        const from = (i - 2.5) * 0.0105 + (r() - 0.5) * 0.008, len = 0.035 + 0.1 * r() ** 1.4, own = r() * 6, P = (u) => [len * u, 0.0035 + 0.004 * Math.sin(u * 3.1) - 0.0045 * u, from + (0.004 + 0.008 * u) * Math.sin(u * 5 + own)];
        S.sheet(5, 1, (u, v) => { const p = P(u); return [p[0], p[1], p[2] + (v * 2 - 1) * 0.0048 * (1.1 - 0.45 * u)]; }, (u) => [u, 1 - 0.5 * u * u, 0.25 * u * u]);
        if (i % 2) { const p = P(1); S.sheet([0, 0.35, 1], 3, (u, v, k) => { const a = v * TAU, R = Math.sin(Math.PI * (0.06 + 0.9 * u)) * mix(0.0018, 0.0028, k); return [p[0] + 0.0065 * u, p[1] + 0.001 + Math.cos(a) * R, p[2] + Math.sin(a) * R]; }, () => [1, 0, 0.7], () => [0, 0.4]); }
      });
      ring(S, 2, r, (yaw, i) => sprig(S, yaw, 0.004 + 0.008 * r(), 0.014 + 0.01 * r(), 0.6, 0.4, 2, 0.6, 0.2), 0.8);
      crust(S, r, 2, 0.004, 0.014);
    },
  },
  // Cushions: the moss that ties a drift together. One low sheet each, lumpy, its rim down on the ground and gone the ground's own colour, so that many of them run into one
  cushion: {
    size: [0.6, 1.5], foot: 0.026, tall: 0.014, far: [2.5, 3.5], shade: 0.03, lies: 1, tilt: 0, under: true, sway: [0, 0, 0, 0.3], ring: [7, 0.1],
    tint: ['#5d7a5c', '#7c7850'], glow: '#9fe0c0', skin: ['moss', 'moss'], open: [0.3, 0.5, 0, 0.4], veins: [0, 0.1], bend: 0, sheen: 0.1,
    shape: (S, r) => { const o = r() * 6; S.sheet([0, 0.5, 0.82, 1], 9, (u, v, k) => { const a = v * TAU, R = 0.042 * u * (1 + 0.14 * Math.sin(2 * a + o) + 0.1 * Math.sin(3 * a - o)), up = 0.0115 * (1 - u ** 2) * (1 + u * (0.4 * Math.sin(2 * a - o * 2) + 0.3 * Math.sin(3 * a + 1))) * mix(0.85, 1, k); return [Math.cos(a) * R, up, Math.sin(a) * R]; }, (u) => [0.2 * u, 1, 0], (u) => [0, u]); },
  },
  // Pads: rosettes of small round leaves adrift on the pools, a straw-white star open in the middle of some
  pads: {
    size: [0.6, 1.5], tall: 0.02, far: [2.5, 3.6], shade: 0, tilt: 0, lies: 0, wades: true, floats: true, sway: [0.35, 0, 0.5, 0], ring: [2, 0.5],
    cut: 'palm', pairs: 13, tint: ['#5f9a84', '#7f9c62'], pale: '#efe2ba', glow: '#a6f0dc', skin: ['leaf', 'blade'], open: [0.05, 0.8, 0, 1.6], veins: [0.7, 0.5], bend: 0, sheen: 1.5,
    where: (S) => wet(S) * (0.15 + 0.6 * drift(S, 13, 0.3)) * (0.3 + 0.7 * S.spring),
    shape: (S, r) => {
      ring(S, 9, r, (yaw, i) => { const R = (i % 3 ? 0.0095 : 0.0075) * (0.8 + 0.4 * r()), d = i % 3 ? 0.019 + 0.006 * r() : 0.008, [x, , z] = turn(yaw, d, 0, 0); card(S, (k) => [x * mix(0.8, 1, k), 0.0012 + 0.0009 * (i % 3), z * mix(0.8, 1, k)], () => R, [-x * 3, 1, -z * 3], { mat: () => [0, 1, 0.04] }); }, 0.5);
      daisy(S, () => [0, 0.005, 0], 0.0105, 7, 0.4);
    },
  },
  // Eelgrass: ribbons up out of the shallows, lying over on the water and trailing with it
  eelgrass: {
    size: [0.6, 1.3], tall: 0.065, far: [2.5, 3.6], shade: 0, tilt: 0.2, lies: 0, wades: true, sway: [0.7, 0.6, 0.3, 0], ring: [3, 0.6],
    tint: ['#4f8f74', '#7d9a55'], pale: '#cfdc9c', glow: '#8ff0cf', skin: ['blade', 'blade'], open: [0.1, 0.7, 0, 0.8], veins: [0.6, 0.2], bend: 2.2, sheen: 1.4,
    where: (S) => wet(S) * (0.7 * S.near('reef') + 0.35 * drift(S, 14, 0.3)) * smooth(0, -0.05, S.pool),
    shape: (S, r) => ring(S, 5, r, (yaw) => { const l = 0.075 + 0.04 * r(), h = 0.05 + 0.02 * r(), own = r() * 6; ribbon(S, (u, k) => turn(yaw, 0.003 + l * u ** 1.5 * 0.8, h * Math.sin(Math.min(1, u * 1.15) * mix(2.5, 2.0, k)), 0.012 * Math.sin(u * 4 + own) * u), (u) => 0.0034 * (1 - 0.8 * u ** 3), yaw + 0.8, 4, (u) => [u, 1 - 0.7 * u ** 2, 0.08 * u]); }, 0.9),
  },
  // Ringcrust: lichen, in frilled rounds that have run into one another
  ringcrust: {
    size: [0.4, 1.0], foot: 0.012, tall: 0.012, far: [2.1, 3.1], shade: 0, lichen: true, lies: 1, tilt: 0.05, sway: [0, 0, 0, 0.1], ring: [6, 0],
    cut: 'star', pairs: 31, tint: ['#74827a', '#6b8085'], pale: '#9a988b', glow: '#c9ead8', skin: ['cap', 'cap'], dew: 0, open: [0.1, 0.4, 0, 0.8], veins: [0.1, 0.45], bend: 0, sheen: 0.1,
    shape: (S, r) => ring(S, 5, r, (yaw, i) => { const d = i ? 0.014 + 0.009 * r() : 0, R = (i ? 0.009 : 0.017) * (0.75 + 0.6 * r()), [x, , z] = turn(yaw, d, 0, 0), y = 0.0009 + 0.0004 * (i % 3); card(S, () => [x, y, z], () => R * 1.25, [-x * 2, 1, -z * 2], { cup: () => 0.03, mat: () => [0, 1, 0] }); }, 0.9),
  },
  // Saltbloom: frost flowers, grown where brine has dried: rosettes of thin curled blades, brittle as ash. They stand there and glint, and hold a little of any light that goes by
  saltbloom: {
    size: [0.45, 1.6], foot: 0.018, tall: 0.022, far: [2.1, 3.2], shade: 0.014, lies: 0.8, stone: true, sway: [0, 0, 0, 0], ring: [1, 0],
    cut: 'fern', pairs: 7, tint: ['#aab4c6', '#ccd3de'], pale: '#97a3b8', glow: '#a9e6ff', skin: ['cap', 'cap'], open: [0, 0, 0, 0], veins: [0.15, 0.5], bend: 0, sheen: 1.6, dew: 0,
    shape: (S, r) => { for (const [n, len, up, down] of [[7, 0.019, 0.42, 0.3], [5, 0.015, 0.95, 0.5], [3, 0.01, 1.5, 0.5]]) ring(S, n, r, (yaw) => { const l = len * (0.75 + 0.5 * r()), k = up * (0.85 + 0.3 * r()); leaf(S, { yaw, len: l, wid: l * 0.26, rise: [k, k], droop: [down, down], fold: [0, 0], nu: 2, nv: 1, glow: 0.06 }); }, 0.7); crust(S, r, 2, 0.006, 0.012); },
  },
  // --- what the bog has left: its moss, close in
  starmoss: bog(MIRE_PLANTS.starmoss, { tint: ['#6a5638', '#83744a'] }),
};

// What is solid, as a map from above: where a root would be inside it, and how much room there is under what leans over (m). From the `solids` meshes, square by
// square (as many faces over the ground there as makes an odd number: it is inside), and the `spikes` along what has none
const FINE = 352, STEP = 2 * HALF / FINE;
export function stoneOver({ at }, solids = [], spikes = []) {
  const inside = new Uint8Array(FINE * FINE), room = new Float32Array(FINE * FINE).fill(9), v = [0, 1, 2].map(() => new THREE.Vector3()), i0 = (a) => Math.max(0, Math.ceil((a + HALF) / STEP - 0.5)), i1 = (a) => Math.min(FINE - 1, Math.floor((a + HALF) / STEP - 0.5)), mid = (i) => (i + 0.5) * STEP - HALF;
  for (const m of solids) {
    m.updateMatrixWorld(true); const { position: p, index = m.geometry.index } = m.geometry.attributes;
    for (let t = 0, n = index ? index.count : p.count; t < n; t += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, index ? index.getX(t + k) : t + k).applyMatrix4(m.matrixWorld);
      const [a, b, c] = v, D = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(D) < 1e-12) continue;
      for (let j = i0(Math.min(a.z, b.z, c.z)); j <= i1(Math.max(a.z, b.z, c.z)); j++) for (let i = i0(Math.min(a.x, b.x, c.x)); i <= i1(Math.max(a.x, b.x, c.x)); i++) {
        const x = mid(i), z = mid(j), g = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / D, h = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / D; if (g < 0 || h < 0 || g + h > 1) continue;
        const up = g * a.y + h * b.y + (1 - g - h) * c.y - at(x, z); if (up > 0) { inside[j * FINE + i] ^= 1; room[j * FINE + i] = Math.min(room[j * FINE + i], up); }
      }
    }
  }
  for (const s of spikes) { const up = s.y - s.r - at(s.x, s.z); if (up < 0.4) for (let j = i0(s.z - s.r); j <= i1(s.z + s.r); j++) for (let i = i0(s.x - s.r); i <= i1(s.x + s.r); i++) if (Math.hypot(mid(i) - s.x, mid(j) - s.z) < s.r) { const k = j * FINE + i; room[k] = Math.min(room[k], Math.max(0, up)); if (up < 0.004) inside[k] = 1; } }
  const k = (x, z) => Math.max(0, Math.min(FINE - 1, Math.floor((z + HALF) / STEP))) * FINE + Math.max(0, Math.min(FINE - 1, Math.floor((x + HALF) / STEP)));
  return { inside: (x, z) => inside[k(x, z)] === 1, room: (x, z) => room[k(x, z)] };
}

// How far it is from anywhere to the nearest place that `is` so (m), and where that is: [distance, x, z]
function nearest(is) {
  const n = 220, step = 2 * HALF / n, mid = (i) => (i + 0.5) * step - HALF, seed = new Int32Array(n * n).fill(-1), far = new Float32Array(n * n).fill(9), k_ = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + HALF) / step)));
  for (let k = 0; k < n * n; k++) if (is(mid(k % n), mid((k / n) | 0))) { seed[k] = k; far[k] = 0; }
  const from = (k, i, j) => { if (i < 0 || j < 0 || i >= n || j >= n) return; const s = seed[j * n + i]; if (s < 0) return; const d = Math.hypot((s % n) - (k % n), ((s / n) | 0) - ((k / n) | 0)) * step; if (d < far[k]) { far[k] = d; seed[k] = s; } };
  for (const way of [1, -1]) for (let q = 0; q < n * n; q++) { const k = way > 0 ? q : n * n - 1 - q, i = k % n, j = (k / n) | 0; from(k, i - way, j); from(k, i, j - way); from(k, i - way, j - way); from(k, i + way, j - way); }
  return (x, z) => { const s = seed[k_(z) * n + k_(x)]; if (s < 0) return [9, x, z]; const X = mid(s % n), Z = mid((s / n) | 0); return [Math.max(0, Math.hypot(X - x, Z - z) - step / 2), X, Z]; };
}

// Drifts: the growth lies along the edges of the land, as a band that is thick and tall up against them and low and thin further out, and is gone within a hand and a half; it swells, narrows and gives out for a while along its
// way (`wide`), and follows a crack out a little. How deep in one a place is, 0..1 (1 at the edge itself)
export function drifts(land, here, random, stone) {
  const { at } = land, names = Object.keys(SHORE_PLANTS), spots = Object.fromEntries(names.map((n) => [n, []])), e = 0.06;
  // what stands up out of the salt (a cliff, a rock, a trunk, a bone), and the river's bed
  const wall = nearest((x, z) => stone.inside(x, z) || Math.hypot(at(x + e, z) - at(x - e, z), at(x, z + e) - at(x, z - e)) > 1.7 * e), river = nearest((x, z) => here(x, z).bed > 0.5);
  const deep = (S) => {
    const wide = S.patch(31, 1.05) + 0.45 * S.patch(32, 0.42), [d, X, Z] = wall(S.x, S.z), along = 1 - 0.45 * smooth(0.035, 0.01, S.crack); let b = 0;
    const by = (far, likes, reach, most = 1) => { const R = reach * smooth(-0.3, 0.32, wide + likes); if (far < R && R > 0.03) b = Math.max(b, most * (1 - Math.max(0, far * along) / R)); };   // (most: a brink or a road's shoulder has nothing for what is tall to stand against)
    if (stone.inside(X, Z) || at(X, Z) > at(S.x, S.z)) by(d, 0.14, 0.25); else by(d, -0.16, 0.12, 0.4);   // (its foot, or its brink)
    by(S.pool, 0.1, 0.2); by(S.road - 0.2, -0.16, 0.18, 0.5); by(river(S.x, S.z)[0], 0, 0.18, 0.75);
    return S.calm < 1 ? Math.max(b, 0.4 * (1 - S.calm) * smooth(0.12, 0.3, S.patch(20, 0.62))) : b;   // (where an Elite fights there are no edges: what is flat lies there in patches)
  };
  const middles = [...land.places.map((p) => [p.kind, p.x, p.z, p.r]), ...land.tops.map((t) => [t.make, t.x, t.z, 1.2]), ['bog', land.home.sx * 2.8, land.home.sz * 2.8, 0.9], ...land.springs.filter((p) => land.places.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 0.1)).map((p) => ['bog', p.x, p.z, p.r])];
  const garden = (S) => { const x = S.x + 0.5 * S.patch(41, 0.7) + 0.09 * (random() - 0.5), z = S.z + 0.5 * S.patch(42, 0.7) + 0.09 * (random() - 0.5); let best = 9, name; for (const [n, a, c, r] of middles) { const d = Math.hypot(a - x, c - z) - r; if (d < best) { best = d; name = n; } } return GARDENS[name]; };
  const put = (name, x, z, much) => { const k = SHORE_PLANTS[name]; spots[name].push(x, at(x, z), z, mix(k.size[0], k.size[1], Math.max(0, Math.min(1, much))) * (0.93 + 0.14 * random()), random() * TAU, 0, 0, random()); };
  const every = 0.026, most = HALF - 0.06;
  for (let i = -most; i < most; i += every) for (let j = -most; j < most; j += every) {
    const x = i + (random() - 0.5) * every, z = j + (random() - 0.5) * every, S = here(x, z);
    if (S.pool < -0.036) { for (const n of ['pads', 'eelgrass']) if (random() < 0.4 * SHORE_PLANTS[n].where(S)) put(n, x, z, random()); continue; }
    if (S.worn > 0.9) continue;
    // over a brink hang the fringes
    if (S.slope > 0.9) { if (S.slope < 2.2 && random() < 0.3 * smooth(0.05, 0.25, S.patch(33, 0.5))) { const a = at(x - 0.05, z) - at(x + 0.05, z), c = at(x, z - 0.05) - at(x, z + 0.05); put('fringe', x, z, 0.5 + S.patch(34, 0.4)); spots.fringe[spots.fringe.length - 4] = Math.atan2(-c, a); } continue; }
    const b = deep(S); if (b <= 0) continue;
    const much = 0.25 + 0.6 * b + 0.7 * S.patch(35, 0.5), thick = smooth(0.05, 0.8, b), rim = Math.max(Math.abs(x), Math.abs(z)) > PLAY + 0.1; if (rim && random() < 0.7) continue;   // (the bank round it all is only seen against the sky)
    if (random() < 0.22 * (0.06 + 0.94 * thick)) put('cushion', x, z, much);
    // whose turn it is: each kind has its own stretches of the drift
    const G = garden(S), flat = S.calm < 0.6; let all = 0; const turn_ = Object.entries(G).map(([n, share], q) => { const k = SHORE_PLANTS[n]; const w = (flat && k.tall >= 0.03) || (k.shallows ? S.pool > 0.16 || S.her < 1.25 : S.pool < 0.015) ? 0 : share * back(k, b) * (0.15 + smooth(-0.12, 0.3, S.patch(50 + names.indexOf(n), 0.38)) * (q ? 1 : 1.2)); all += w; return [n, w]; });
    let pick = random() * all; for (const [n, w] of turn_) if ((pick -= w) < 0 && w > 0) { const k = SHORE_PLANTS[n], room = Math.max(0.031, 1.7 * (k.foot || 0), 0.65 * (k.gap || 0)); if (random() < Math.min(1, all / 2.5) * 1.5 * (every / room) ** 2 * (0.05 + 0.95 * thick)) put(n, x, z, much); break; }
  }
  return spots;
}

// Once they are laid out, each settles: smaller on broken ground; leaning as the ground does under all of its foot; one in six half buried. A fringe goes to the lip it hangs over, and what floats stands at the height
// of its pool, not on the bed under it (brine never rises). None is left inside a rock or under one it has no room for, on a face too steep for it, on a road or in a river's bed, on another's middle (out of moss they may
// come up), on dry ground if it wants water, tall where an Elite fights or between the road and the birds (`hides`), or by itself
export const STEEP = 0.72;
export function settled(spots, land, here, stone, taken, hides = () => false) {
  const { at, level, slope } = land, roots = new Map(), square = (x, z) => Math.floor((x + HALF) / 0.08) * 512 + Math.floor((z + HALF) / 0.08);
  const fits = (k, x, z, S) => S.worn <= 0.9 && S.pool >= (k.shallows ? -0.035 : 0.015) && slope(x, z) <= STEEP && !taken(x, z, (k.gap || 0.01) * 0.5);
  for (const [name, k] of Object.entries(SHORE_PLANTS).sort(([, a], [, b]) => b.tall - a.tall)) {
    const s = Float32Array.from(spots[name]), tooTall = (x, z, size) => k.tall * size > 0.045 && ((k.tall * size > 0.07 && here(x, z).calm < 0.1) || hides(x, at(x, z) + k.tall * size, z)); let n = 0;
    for (let i = 0; i < s.length; i += 8) {
      let x = s[i], z = s[i + 2], size = s[i + 3]; const own = s[i + 7], S = here(x, z), own2 = own * 53.7 % 1;
      if (k.trails) { const p = lipBy(at, x, z, s[i + 4]); if (!p || S.worn > 0.9 || here(...p).worn > 0.9 || taken(...p, 0.005) || stone.inside(...p) || tooTall(...p, size)) continue; [x, z] = p; s[i + 1] = at(x, z) - 0.002; }
      else if (k.wades) { const y = level(x, z); if (S.worn > 0.9 || y < at(x, z) + 0.006 || slope(x, z) > STEEP || stone.inside(x, z) || tooTall(x, z, size)) continue; if (k.floats) s[i + 1] = y - 0.0005; }
      else {
        if (!fits(k, x, z, S)) continue;
        let foot = (k.foot || 0.02) * size, gx = 0, gz = 0, rough = 9;
        for (let t = 0; t < 3; t++) { const f = Math.max(0.012, foot), y = at(x, z); gx = (at(x + f, z) - at(x - f, z)) / (2 * f); gz = (at(x, z + f) - at(x, z - f)) / (2 * f); rough = 0; for (let q = 0; q < 6; q++) { const c = Math.cos(q * TAU / 6) * f, e = Math.sin(q * TAU / 6) * f; rough = Math.max(rough, Math.abs(at(x + c, z + e) - y - gx * c - gz * e), stone.inside(x + c * 0.7, z + e * 0.7) ? 9 : 0); } if (rough < 0.012) break; size *= 0.7; foot *= 0.7; }
        if (rough >= 0.012 || size < k.size[0] * 0.55 || stone.inside(x, z)) continue;
        const over = stone.room(x, z); if (k.tall * size > over) { size = over / k.tall; if (size < k.size[0] * 0.7) continue; }
        if (tooTall(x, z, size)) continue;
        // (none comes up through another's middle)
        foot = Math.min(0.04, (k.foot || 0.02) * size); const c = square(x, z); let hit = false;
        for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) for (const r of roots.get(c + a * 512 + b) || []) if (r[3] === !!k.under && Math.hypot(r[0] - x, r[1] - z) < (k.under ? 0.5 : 0.42) * (r[2] + foot)) { hit = true; break; }
        if (hit) continue; if (!roots.has(c)) roots.set(c, []); roots.get(c).push([x, z, foot, !!k.under]);
        const lies = k.lies ?? (k.gap >= 0.07 ? 0.25 : 0.75), lean = (k.tilt ?? 0.18) * 0.7;
        s[i + 5] = Math.max(-1, Math.min(1, -gx)) * lies + (own * 7.3 % 1 - 0.5) * lean; s[i + 6] = Math.max(-1, Math.min(1, -gz)) * lies + (own * 17.9 % 1 - 0.5) * lean;
        s[i + 1] = at(x, z) - Math.min(0.003, 0.0008 + 0.12 * k.tall * size) - (own2 < 0.17 ? Math.min(0.009, 0.3 * k.tall * size) * (0.4 + 3 * own2) : 0);
      }
      s[i] = x; s[i + 2] = z; s[i + 3] = size; s.copyWithin(n, i, i + 8); n += 8;
    }
    spots[name] = s.subarray(0, n);
  }
  // what has come to stand by itself goes: each has a few of its own drift within a hand's breadth (twice over: the last one may have been leaning on one that went)
  for (let pass = 0; pass < 2; pass++) {
    const near = new Map(), rooted = Object.entries(SHORE_PLANTS).filter(([, k]) => !k.wades && !k.trails).map(([name]) => name);
    for (const name of rooted) for (let i = 0, s = spots[name]; i < s.length; i += 8) { const q = square(s[i], s[i + 2]); if (!near.has(q)) near.set(q, []); near.get(q).push(s[i], s[i + 2]); }
    for (const name of rooted) { const s = spots[name]; let n = 0; for (let i = 0; i < s.length; i += 8) { let kin = -1; for (const a of [-512, 0, 512]) for (const b of [-1, 0, 1]) { const p = near.get(square(s[i], s[i + 2]) + a + b) || []; for (let q = 0; q < p.length; q += 2) if (Math.hypot(p[q] - s[i], p[q + 1] - s[i + 2]) < 0.1) kin++; } if (kin > 3) { s.copyWithin(n, i, i + 8); n += 8; } } spots[name] = s.subarray(0, n); }
  }
  return spots;
}
// the lip a fringe grown near [x, z] (turned by `yaw`) hangs over: uphill from there, the last level ground before it falls away; and a little behind that its root. None: nothing falls away
export const DROP = 0.06;
function lipBy(at, x, z, yaw) {
  const c = Math.cos(yaw), e = -Math.sin(yaw), y = (d) => at(x + c * d, z + e * d);
  for (let d = 0.05; d > -0.14; d -= 0.01) if ((y(d) - y(d + 0.03)) / 0.03 > 0.8 && Math.abs(y(d - 0.043) - y(d - 0.008)) / 0.035 < 0.5 && y(d - 0.008) - y(d + 0.082) > DROP) return [x + c * (d - 0.008), z + e * (d - 0.008)];
  return null;
}

// What they do to the ground, drawn on its map (shore.js `paint`; canvas `q`, `px(x)` metres to pixels, `m` pixels to a metre): green the dark under each, blue the crust it has broken and
// wetted. Four patches of no even shape (and four that throw no shade, for the moss), turned any way, so where many stand they run into one
let MARKS;
export function rootMarks(q, s, kind, px, m) {
  MARKS ||= [1, 2, 3, 4, 5, 6, 7, 8].map((own) => { const c = document.createElement('canvas'), n = c.width = c.height = 32, g = c.getContext('2d'), d = g.createImageData(n, n); for (let i = 0; i < n * n; i++) { const x = (i % n + 0.5) / n * 2 - 1, y = (((i / n) | 0) + 0.5) / n * 2 - 1, a = Math.atan2(y, x), v = Math.max(0, 1 - Math.hypot(x, y) / (0.68 + 0.16 * Math.sin(2 * a + own * 2.1) + 0.1 * Math.sin(3 * a - own * 4) + 0.06 * Math.sin(5 * a + own))); d.data.set([0, (own > 4 ? 16 : 128) * v, 235 * v, 255], i * 4); } g.putImageData(d, 0, 0); return c; });
  for (let i = 0; i < s.length; i += 8) { const r = (Math.max(kind.shade, (kind.under ? 4.4 : 2.1) * (kind.foot || 0)) * s[i + 3] + 0.01) * m, a = s[i + 4], c = Math.cos(a) * r, e = Math.sin(a) * r; q.setTransform(c, e, -e, c, px(s[i]), px(s[i + 2])); q.drawImage(MARKS[(s[i + 7] * 97 | 0) % 4 + (kind.under ? 4 : 0)], -1, -1, 2, 2); }
  q.setTransform(1, 0, 0, 1, 0, 0);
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
    float side = step(0.0, uv.x), many = uPairs * (0.85 + 0.3 * own), s = u * many - x * 0.9 + 0.45 * side, f = fract(s) - 0.5, fat = 0.4 + 0.06 * other, bead = 0.92 + 0.08 * cos(x * 21.0), span = fwidth(u) * many + fwidth(x) * 0.9;
    float long_ = (0.66 + 0.34 * fract(sin(floor(s) * 12.9898 + vLife.w * 40.0 + side * 5.0) * 43.7)) * (1.05 - 0.25 * u); long_ = min(long_, (many * 0.97 - floor(s) - 0.5 - fat + 0.45 * side) / 0.9);   // (none runs out over the end of its sheet, to be cut off square)
    float d = max((1.0 - length(vec2(max(0.0, x - long_ + 0.24) / 0.24, f / (fat * bead)))) * fat, (1.0 - length(vec2(x / (0.36 * (0.94 + 0.06 * cos(u * many * 12.5664))), max(0.0, u - 0.88) / 0.12))) * 0.4), a = mix(clamp(d / max(span, 1e-4) + 0.5, 0.0, 1.0), 1.0, smoothstep(0.9, 1.9, span));   // (too far off to tell them apart: a whole sheet)
    uv = vec2(f * 1.6, x);
    return a;
  #elif CUT == 1 `;
// How it comes out of the salt. `salts`: the ground's own colour where it stands, as shore-salt.js mixes it, without the finest grain (that is each pixel's); vFoot.a: how high over the ground a corner is, in
// lengths of the crust that has crept up it (1: the end of that), and -1 on what it broke coming up (`crust`)
const FOOT_VERTEX = /* glsl */`
centroid varying vec4 vFoot;
uniform vec3 uSaltA, uSaltB, uSaltC, uPeat, uMossy, uEarth; uniform float uMineral; uniform vec4 uFoot, uQuiet;   // uFoot: how high the salt creeps up a stem (m), and up a dead one; how dark the ground is that it roots in; how many are dead
vec3 salts(vec2 p) {
  vec4 a = texture2D(uNoise, p * 0.43 + 0.3), b = texture2D(uNoise, p * 1.9), kind = texture2D(uKind, onMap(p));
  vec3 col = mix(uSaltA, uSaltB, clamp(0.34 + 0.75 * (b.g - 0.5) + 0.5 * (a.g - 0.5) + 0.25 * kind.r, 0.0, 1.0)); col = mix(col, uSaltC, 0.5 * smoothstep(0.52, 0.72, a.a + 0.3 * (b.b - 0.5)) * (1.0 - 0.7 * kind.r));
  col *= mix(vec3(1.0), pow(texture2D(uTint, onMap(p + (b.gb - 0.5) * 0.09)).rgb * 2.0, vec3(uMineral)), 0.8);
  return mix(mix(col, uEarth * (0.5 + b.r), uFoot.z), uPeat * 1.3, smoothstep(0.34, 0.6, kind.b));
}
// and the moss that lies under a drift, as shore-salt.js mixes it there
vec3 mossy(vec2 p) { vec4 b = texture2D(uNoise, p * 1.9), c = texture2D(uNoise, p * 8.3); return mix(vec3(1.0), pow(texture2D(uTint, onMap(p)).rgb * 2.0, vec3(uMineral)), 0.4) * mix(uEarth, uMossy, smoothstep(0.4, 0.62, 0.6 * b.a + 0.4 * c.r)); }
`;
const FOOT_FRAGMENT = /* glsl */`
centroid varying vec4 vFoot; uniform vec4 uQuiet;   // uQuiet: how much of its colour each takes from the ground it stands on, how light one may be before it is held back, and how hard; how much lighter than its body a tip may be
`;
// (the coast's fingers are cut the same way)
export function fingered(material) { if (!material.fragmentShader.includes(FERN)) throw new Error('shore-plants: the jungle\'s ferns are cut another way'); material.fragmentShader = material.fragmentShader.replace(FERN, () => FINGERS); material.defines.CUT = 8; }
// what the shore asks of a plant besides the jungle's shader
export function suitShore(material, kind) {
  const cut = (a, b) => { if (!material.vertexShader.includes(a)) throw new Error(`shore-plants: the jungle's plants have no ${a}`); material.vertexShader = material.vertexShader.replace(a, () => b); };
  if (kind.fingers) fingered(material);
  material.uniforms.uFoot = { value: new THREE.Vector4(...LOOK.nums('shore-root-foot', [0.007, 0.03, 0.5, 0.12])) }; material.uniforms.uQuiet = { value: new THREE.Vector4(...LOOK.nums('shore-plant-quiet', [0.45, 0.2, 2.4, 1.33])) };
  cut('void main() {', `${SALT}${FOOT_VERTEX}void main() {`);
  const paint = (a, b) => { if (!material.fragmentShader.includes(a)) throw new Error(`shore-plants: the jungle's plants have no ${a}`); material.fragmentShader = material.fragmentShader.replace(a, () => b); };
  if (kind.trails) cut('vec3 at = aRoot.xyz + p;', `vec3 at = aRoot.xyz + p;
  {   // it lies along the ground's own fall: x is how far down it has come, y how far it stands off the face
    vec2 fwd = vec2(cos(aTurn.x), -sin(aTurn.x)), go = aRoot.xz + vec2(-fwd.y, fwd.x) * dot(p.xz, vec2(-fwd.y, fwd.x)); float run = dot(p.xz, fwd) / 6.0, high_ = texture2D(uLand, onMap(go)).r, fall = 0.0, by = run < 0.0 ? -0.008 : max(0.008, run);
    for (int i = 0; i < 6; i++) { fall = (high_ - texture2D(uLand, onMap(go + fwd * by)).r) / by; float on = run / sqrt(1.0 + fall * fall); go += fwd * on; high_ -= fall * on; }
    vec2 off = vec2(fall, 1.0) / sqrt(1.0 + fall * fall); at = vec3(go.x + fwd.x * off.x * p.y, high_ + off.y * p.y, go.y + fwd.y * off.x * p.y); n = normalize(vec3(fwd.x * off.x, off.y, fwd.y * off.x) + 0.5 * n);
  }`);
  // each corner of what is low stands as far over the ground under it as it would over the plant's middle: the ground is no plane. (What has sunk in stays in)
  cut('at.y += clamp(texture2D(uLand, onMap(at.xz)).r + min(0.003, up * 0.3) - at.y, 0.0, clamp(up * 3.0, 0.0, 0.03));', kind.floats || kind.trails ? '' : `if (aPart.w < -1.5) at = aRoot.xyz + p;
    float under = texture2D(uLand, onMap(at.xz)).r, over0 = texture2D(uLand, onMap(aRoot.xz)).r, off = under - over0 + dot(aTurn.yz, at.xz - aRoot.xz), sunk = max(0.0, over0 - aRoot.y - 0.003);
    #ifdef STANDS
      off = min(off, aPart.w < -1.5 ? 0.06 : 0.0);
    #endif
    at.y += clamp(off, -0.08, 0.06) * smoothstep(0.05, 0.015, abs(up));
    at.y += clamp(under + clamp(up * 0.3, 0.0008, 0.003) - at.y, 0.0, aPart.w < -1.5 ? 0.0 : max(clamp((up - sunk) * 3.0, 0.0, 0.03), 0.06 * smoothstep(0.2, 0.5, aMat.x)));`);
  // a gust's front goes over them (shore-salt.js `gustAt`): each bows as it comes by, the tall ones far down, and springs back with a sway or two. All of a drift do it in turn, as one wave
  if (kind.bend) cut('// and whatever it is, it lies down', `if (uGust.w > 0.0) {
      float past = gustPast(aRoot.xz) - 0.1 * mood, bows = 0.62 * smoothstep(-0.08, 0.2, past) * smoothstep(0.62, 0.2, past) + 0.3 * smoothstep(0.42, 0.62, past) * exp(-3.0 * max(0.0, past - 0.5)) * sin((past - 0.6) * (10.0 + 4.0 * mood));
      p.xz += uGust.xy * abs(up) * (uGust.w * ${Math.min(1.25, 0.5 + 0.45 * kind.bend).toFixed(2)} * (0.85 + 0.3 * each)) * bows; p.y *= 1.0 - 0.45 * uGust.w * bows * bows;
    }
    // and whatever it is, it lies down`);
  cut('  n = normalize(n);\n', `  n = normalize(n);
  float dead = smoothstep(uFoot.w, uFoot.w * 0.8, dice(aTurn.w, 5.0)), creep = ${kind.lichen || kind.stone ? 'mix(uFoot.x, uFoot.y, dead)' : kind.under ? `${(kind.tall * 0.75).toFixed(4)} * aRoot.w` : `min(mix(uFoot.x, uFoot.y, dead), ${kind.tall.toFixed(3)} * aRoot.w * mix(0.22, 0.5, dead))`} * (0.6 + 0.8 * dice(aTurn.w, 9.0));   // (never most of a low plant, or its leaf tips lie about loose)
  vFoot = vec4(mix(${kind.under ? 'mossy(at.xz)' : 'salts(aRoot.xz)'}, uSaltB * 1.1, aPart.w < -1.5 ? 0.1 : 0.3 * dead), aPart.w < -1.5 ? -1.0 : ${kind.floats ? '9.0' : kind.trails ? 'position.x / 0.012' : `max(0.0, at.y - texture2D(uLand, onMap(at.xz)).r) / creep`});
`);
  if (kind.under) cut('vWet = uPosed', 'vTint = mix(vTint * dot(vFoot.rgb, vec3(0.4)) / 0.16, vFoot.rgb * 1.5, 0.6); vWet = uPosed');
  // (its shade goes along the drift, not plant by plant; and no part of it is much lighter than its body)
  cut('fract(seed * 3.7)), aMat.y) * (0.78 + 0.44 * fract(seed * 7.3));', 'clamp(0.5 + 2.2 * (shade_.g - 0.5) + 0.3 * (fract(seed * 3.7) - 0.5), 0.0, 1.0)), aMat.y) * (0.84 + 0.36 * shade_.b + 0.1 * (fract(seed * 7.3) - 0.5));');
  cut('  vTint = mix(uPale,', '  vec4 shade_ = texture2D(uNoise, aRoot.xz * 0.6 + 0.17);\n  vTint = mix(uPale,');
  cut('vWet = uPosed', 'float light_ = dot(vTint, vec3(0.3, 0.55, 0.15)), most_ = min(light_, uQuiet.w * dot(mix(uTintA, uTintB, 0.5), vec3(0.3, 0.55, 0.15))); vTint *= most_ / max(0.01, light_) / (1.0 + uQuiet.z * max(0.0, most_ - uQuiet.y)); vWet = uPosed');
  cut('vWet = uPosed', `if (aPart.w < -1.5) vLit.xy = vec2(0.75, 0.75 * canopy(at.xz)); vTint = mix(vTint, dot(vTint, vec3(0.4, 0.45, 0.15)) * vec3(0.76, 0.62, 0.46), 0.85 * dead); vWet = uPosed`);
  paint('void main() {', `${FOOT_FRAGMENT}void main() {`);
  paint('if (solid < 0.4) discard;', `float salted = 0.0; vec3 crust = vFoot.rgb;
  if (vFoot.a < 1.6) {
    vec2 at = (cameraPosition - vV).xz * 8.3; vec4 grain = textureLod(uNoise, at, max(0.0, log2(max(length(px), length(py)) * 8.3 * 128.0)));
    salted = vFoot.a < -0.5 ? 1.0 : smoothstep(1.0, 0.25, vFoot.a + 1.3 * (grain.g - 0.5)); crust *= (0.55 + 0.9 * grain.g) * (0.86 + 0.28 * grain.b);
    if (vFoot.a < -0.5) { vec4 bits = textureLod(uNoise, at * 2.7, max(0.0, log2(max(length(px), length(py)) * 22.4 * 128.0))); vec2 q = vec2(vUv2.x, vUv2.y * 2.4 - 1.0); solid = step(length(q) + (0.8 * (bits.r - 0.5) + 1.2 * (bits.g - 0.5) + 0.6 * (bits.b - 0.5)) * (1.0 - smoothstep(0.4, 0.9, max(abs(q.x), abs(q.y)))), 0.8); crust *= (0.75 + 0.8 * bits.b) * smoothstep(-0.2, 0.4, vUv2.y); }
  }
${kind.lichen ? `  { vec2 q = vec2(vUv2.x, vUv2.y * 2.0 - 1.0), at = (cameraPosition - vV).xz; float fuzz = max(0.0, log2(max(length(px), length(py)) * 14.0 * 128.0)), l = length(q); vec4 lobes = textureLod(uNoise, at * 14.0 + vLife.w, fuzz);
    float rim = 0.78 + 0.55 * (lobes.g - 0.5) + 0.3 * (lobes.r - 0.5) - l, gone = 0.2 + 0.25 * vLife.w - 0.9 * lobes.a - l * 0.6;   // (its edge runs out in lobes, and the oldest of it, in the middle, has flaked away)
    solid = step(max(-rim, gone), 0.0); salted = max(salted, clamp(0.25 + 1.2 * (lobes.b - 0.5) + 0.35 * smoothstep(0.35, 0.05, rim), 0.0, 1.0)); }
` : ''}${kind.under ? '  solid = step(vUv2.y + 0.9 * (textureLod(uNoise, (cameraPosition - vV).xz * 14.0, max(0.0, log2(max(length(px), length(py)) * 14.0 * 128.0))).g - 0.5), 0.86);   // (its skirt runs out in sprigs)\n' : ''}  if (solid < 0.4) discard;`);
  paint('vec3 col = tint * mix(1.0, 0.25 + 1.5 * skin.b, 0.5 + 0.5 * near) * (0.75 + 0.5 * mark.g);', `{ float light = dot(tint, vec3(0.3, 0.55, 0.15)), soil = dot(vFoot.rgb, vec3(0.3, 0.55, 0.15)); tint = mix(tint, vFoot.rgb * light / max(0.03, soil), uQuiet.x); }
  vec3 col = mix(tint * mix(1.0, 0.25 + 1.5 * skin.b, 0.5 + 0.5 * near) * (0.75 + 0.5 * mark.g), crust, salted); n = normalize(mix(n, vec3(0.0, 1.0, 0.0), 0.6 * salted));`);
  paint('float gloss = uSheen * uWax', 'float gloss = (1.0 - salted) * uSheen * uWax');
  paint('col += uGlow * uEmit * (', 'col += (1.0 - salted) * uGlow * uEmit * (');
  if (kind.stone) return;
  if (kind.bog) { cut('vWet = uPosed', 'vTint = mix(vTint, vec3(dot(vTint, vec3(0.3, 0.5, 0.2))) * vec3(0.72, 0.76, 0.84), smoothstep(0.95, 0.6, texture2D(uKind, onMap(aRoot.xz)).b)); vWet = uPosed'); return; }   // (it goes grey, and then white)
  Object.assign(material.uniforms, { uShaken, uDusk: { value: new THREE.Vector4(...LOOK.nums('shore-plant-dusk', [0.84, 0.98, 1.24, 0.42])) }, uWaken: { value: new THREE.Vector3(...LOOK.nums('shore-plant-light', [0.8, 1.15, 0.6])) } });
  // (they open as one soft wave that goes along the drift as the river comes by. A tall one right against the camera isn't there)
  cut('void main() {', `${LIFE}void main() { float late = 0.3 * texture2D(uNoise, aRoot.xz * 0.5).g + 0.05 * aTurn.w, woke = smoothstep(late, late + 0.35, awakeAt(aRoot.xz)) * (1.0 - 0.9 * smoothstep(uFoot.w, uFoot.w * 0.8, dice(aTurn.w, 5.0))), jolt = jolted(uShaken[0], aTurn.w) + jolted(uShaken[1], aTurn.w);`);
  cut('mix(0.13, 1.0, clamp(high', 'mix(0.42, 1.0, clamp(high');   // (out on the salt no other leaves stand over their feet)
  cut('float size = aRoot.w;', 'float size = aRoot.w * mix(0.86, 1.0, woke) * mix(1.0, smoothstep(0.16, 0.42, distance(aRoot.xyz + vec3(0.0, uTall * aRoot.w * 0.6, 0.0), cameraPosition)), step(0.06, uTall));');
  cut('clamp(uOpen.x + ', 'clamp(uOpen.x + 0.9 * woke + ');
  cut('float b = aMat.x * aMat.x * uBend', 'float b = (0.4 + 0.4 * woke) * mix(0.35, 1.0, smoothstep(0.2, 1.4, distance(aRoot.xz, uJ.xz))) * aMat.x * aMat.x * uBend');   // (the wind hardly stirs them near the jelly, where a bug has to be seen coming)
  cut('// and whatever it is, it lies down', `p.xz += (away * 0.3 + 0.25 * vec2(sin(seed * 50.0), cos(seed * 50.0))) * abs(up) * jolt; p.y *= 1.0 - 0.18 * jolt;
    p.xz += vec2(sin(seed * 71.0), cos(seed * 71.0)) * up * up / (uTall * aRoot.w + 0.01) * 0.45 * (1.0 - woke);   // (asleep it hangs over to one side)
    // and whatever it is, it lies down`);
  // seed: out of its head as the jolt goes by, up a little way, then off down the wind as it sinks
  cut('  n = normalize(n);\n', `  if (aPart.w < -0.5 && aPart.w > -1.5) {
    float most = 0.0; vec3 to = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      vec4 q = uShaken[min(i, 1)]; float d = distance(aRoot.xz, q.xy), own_ = dice(seed, aPart.x * 97.0 + aPart.y * 31.0 + float(i)), age = uT - q.z - d * 0.8 - 0.3 * own_, there = q.w * smoothstep(0.8, 0.4, d) * smoothstep(0.0, 0.15, age) * smoothstep(1.6 + 1.4 * own_, 0.9, age);
      if (i == 2) { float some = dice(seed, 33.0); age = gustPast(aRoot.xz) / 0.7 - 0.5 * own_ - 0.15; there = uGust.w * step(some, 0.3) * 0.9 * smoothstep(0.0, 0.15, age) * smoothstep(1.3 + own_, 0.8, age); }      // (a gust takes some of a few heads' with it)
      if (there > most) { most = there; float a = own_ * 40.0 + age * 1.6; to = vec3(uWind.x, 0.0, uWind.y) * 0.045 * age * (0.6 + own_) + vec3(cos(a), 0.0, sin(a)) * 0.014 * min(1.0, age) + vec3(0.0, 0.14 * age * exp(-1.1 * age) * (0.5 + own_), 0.0); }
    }
    vec3 eye = normalize(cameraPosition - at), side = normalize(vec3(eye.z, 0.0, -eye.x)); vec2 c = vec2(aUv.x, aUv.y * 2.0 - 1.0); turnBy(seed * 20.0 + uT * 1.5, c);
    at += to + (side * c.x + cross(eye, side) * c.y * 0.6) * 0.0042 * most;
  }
  n = normalize(n);\n`);
  cut('vWet = uPosed', `vTint = mix(mix(vTint, dot(vTint, vec3(0.3, 0.5, 0.2)) * uDusk.rgb, uDusk.a) * ${kind.under ? '1.0' : 'uWaken.x'}, vTint * uWaken.y, woke); vWet = uPosed`);   // (moss lies as light as the ground it is on: darker, it looks like a hole)
  // its own light: low asleep, a slow breath of it awake, and a pulse runs up it from the root
  cut('(0.35 + 0.9 * w.r + 0.7 * w.g)', '(0.12 + woke * uWaken.z * (0.75 + 0.25 * sin(uT * 0.9 + seed * 40.0 + aRoot.x * 3.0)) + 2.4 * smoothstep(aMat.x * 0.3, aMat.x * 0.3 + 0.35, w.r))');
}
