// The Sourmere's plants: entries of the same kind as jungle-plants.js PLANTS, drawn and grown by it, and what its corners are like.
//
// A bog's plants live on almost nothing, so they are low, pale and patient, and they answer slowly: ash moss and frostlichen on the
// ridges, starmoss down at the water, cotton that opens where the water runs clean, sedge gone to rust. What is left of the jungle
// (Veilferns, Lanterns, clover) hangs on in the corner its river falls into. None of these bite: those are mire-beds.js.
import { PLANTS, leaf, mix, pod, ring, turn, zig } from './jungle-plants.js';
import { smooth } from './jungle-land.js';

const TAU = Math.PI * 2;
const dry = (S) => (S.y > 0.012 ? 1 : 0), flat = (S, most = 0.7) => (S.slope < most ? 1 : 0), wild = (S) => 1 - 0.85 * S.home;
const clean = (S) => smooth(0.1, 0.35, S.sour);            // 0 at a Sourpool's edge
const shallow = (S) => smooth(-0.055, -0.03, S.y) * (S.y < 0.002 ? 1 : 0) * clean(S);   // standing in clean water it can reach the bottom of

export const JUNGLE_CAST = [0.72, 1.02, 0.98];   // the colour what is left of the jungle lends its patch of ground (mire.js `patch`)
// What the corners are like: the first is the one the way in comes down through, the other three are dealt to the rest, and each has a hazard of its own
export const MIRE_REGIONS = [
  { name: 'drowned', cast: [1.06, 0.97, 0.8], rest: 0.6, likes: { ashmoss: 0.8, starmoss: 0.6, rustsedge: 1.4, rush: 1, floatpad: 0.6, sipthread: 0.4, ghostcap: 1.6, frostlichen: 0.6, strawgrass: 0.7, dewstar: 0.6, cottonstar: 0.6, pitcherling: 0.6 } },
  { name: 'rust', cast: [1.32, 0.98, 0.74], rest: 0.6, likes: { starmoss: 1.3, rustsedge: 1.5, strawgrass: 1.2, dewstar: 0.8, frostlichen: 0.35, ghostcap: 0.5 } },
  { name: 'bone', cast: [1.08, 1.06, 1.0], rest: 0.6, likes: { frostlichen: 1.9, cottonstar: 1.7, ashmoss: 1.3, ghostcap: 1.4, starmoss: 0.5, rustsedge: 0.35, strawgrass: 0.6 } },
  { name: 'honey', cast: [1.2, 1.06, 0.68], rest: 0.6, likes: { pitcherling: 1.8, dewstar: 1.6, strawgrass: 1.3, sipthread: 1.3, rush: 1.3, starmoss: 1 } },
];

// (each `sway` and `ring` is its own: moss gives like a cushion, lichen is brittle and shivers, rushes spring back, pads drift off and come back slowly)

// a puff of cotton, or a head of moss: a sheet cut to a star (`cut: 'star'`), r across, bowed down at its rim by `dome`, tilted by [x, z]
const star = (S, [x, y, z], r, { dome = 0, tilt = [0, 0], nu = 1, tinted = 1, glow = 0, bend = 1, up }) => S.sheet(nu, nu, (u, v, k) => {
  const a = (v * 2 - 1) * r(k), b = (u * 2 - 1) * r(k), d = (a * a + b * b) / (r(k) * r(k) + 1e-9);
  return [x + a, y(k) - dome * r(k) * d + a * tilt[0] + b * tilt[1], z + b];
}, () => [bend, tinted, glow], (u, v) => [v * 2 - 1, u], up);

export const MIRE_PLANTS = {
  // Cushions of ash moss on the ridges: dry and pale until clean light goes by
  ashmoss: {
    ...PLANTS.mosscushion, many: 2700, size: [0.5, 1.6], far: [2.6, 3.6], perch: 0.85,
    tint: ['#a8a088', '#b59d74'], pale: '#a5874f', glow: '#6fa892', open: [0.3, 0.7, 0.4, 0.6],
    where: (S) => dry(S) * (S.slope < 0.9 ? 1 : 0.2) * wild(S),
  },
  // Starmoss: the bog's own floor, small wet stars crowded down to the waterline, gold where it is dry and wine-brown where it drinks
  starmoss: {
    many: 5600, size: [0.65, 1.6], tall: 0.02, far: [2.6, 3.6], shade: 0.02, lies: 1, tilt: 0.2, sway: [0.08, 0.2, 0, 0.5], ring: [6, 0.12],
    cut: 'star', pairs: 9, tint: ['#8e5c36', '#b8954c'], glow: '#8fe6cf', skin: ['moss', 'blade'], open: [0.35, 0.8, 0.5, 0.8], veins: [0.5, 0.35], bend: 0.3, sheen: 0.7,
    where: (S) => (S.y > 0.004 ? 1 : 0) * (0.25 + 0.75 * smooth(0.3, 0.05, S.pool)) * wild(S) * smooth(0.03, 0.1, S.sour),
    shape: (S, r) => ring(S, 5, r, (yaw, i) => {
      const d = [0.003, 0.016, 0.014, 0.024, 0.021][i], [x, , z] = turn(yaw, d + r() * 0.005, 0, 0), h = 0.007 + r() * 0.008, big = 0.0085 + r() * 0.0045, lean = [Math.cos(yaw) * -0.25, Math.sin(yaw) * -0.25];
      star(S, [x, () => h, z], (k) => big * mix(0.72, 1.05, k), { dome: i < 2 ? 0.75 : 0, nu: i < 2 ? 2 : 1, tilt: lean, bend: 0.4, up: [lean[0] * -0.6, 1, lean[1] * -0.6] });
      if (i < 3) star(S, [x, (k) => h + 0.0022 + 0.0015 * k, z], (k) => big * mix(0.3, 0.6, k), { dome: 0.4, tilt: lean, glow: 0.12, bend: 0.4, up: [0, 1, 0] });
    }, 0.9),
  },
  // Frostlichen: brittle grey balls of it, curled up on themselves; they uncurl a little as a pulse goes by
  frostlichen: {
    many: 1150, size: [0.55, 1.5], tall: 0.034, far: [2.6, 3.8], shade: 0.03, lies: 0.8, clump: 0.24, sway: [0.1, 0.2, 0, 0.05], ring: [18, 0.12],
    cut: 'fern', pairs: 8, tint: ['#c9c8b6', '#a9b1a4'], glow: '#c4efe2', open: [0, 0.8, 0.3, 0.3], veins: [0.35, 0.35], bend: 0.12, sheen: 0.2,
    where: (S) => dry(S) * flat(S, 0.8) * smooth(0.03, 0.06, S.y) * wild(S),
    shape: (S, r) => ring(S, 9, r, (yaw, i) => {
      const inner = i % 3 === 2, R = (inner ? 0.012 : 0.0185) * (0.85 + 0.3 * r()), own = r() * 0.5;
      S.sheet(3, 2, (u, v, k) => {
        const a = (0.25 + u * mix(2.35, 1.55, k)) + own * 0.3, w = (v * 2 - 1) * R * 0.5 * Math.sin(Math.PI * (0.18 + 0.76 * u)), side = Math.abs(v * 2 - 1);
        return turn(yaw, R * Math.sin(a) * (1 - 0.18 * side), R * (0.92 - Math.cos(a)) * (1 - 0.1 * side), w);
      }, (u) => [u, 1, 0]);
    }, 0.6),
  },
  // Cottonstars: shut tight in foul air, and full and white where the water runs clean. When light reaches one it lets a little go (mire.js)
  cottonstar: {
    many: 620, size: [0.6, 1.2], tall: 0.085, far: [2.9, 4.2], shade: 0.02, gap: 0.04, clump: 0.3, perch: 0.95, sway: [0.8, 0.7, 0, 0], ring: [5, 0.7],
    cut: 'star', pairs: 31, tint: ['#6f7650', '#8a7c52'], pale: '#f2eee0', glow: '#bdf0e2', skin: ['blade', 'cap'], open: [0.45, 0.7, 1.2, 0.9], veins: [0.15, 0.1], bend: 1.5, sheen: 0.1,
    where: (S) => (S.y > 0.006 ? 1 : 0) * flat(S, 0.8) * smooth(0.12, 0.45, S.sour) * smooth(0.45, 0.1, S.pool) * wild(S),
    shape: (S, r) => ring(S, 4, r, (yaw) => {
      const h = 0.05 + r() * 0.035, out = 0.012 + r() * 0.02, P = (u) => turn(yaw, out * u * u * 1.2, h * Math.sin(u * 1.5), 0), tip = P(1), s = Math.sin(yaw), c = Math.cos(yaw);
      S.sheet(3, 1, (u, v) => { const p = P(u), w = (v - 0.5) * 0.0017; return [p[0] - s * w, p[1], p[2] + c * w]; }, (u) => [u, 1, 0]);
      const R = (k) => mix(0.0035, 0.0125, k), up = [0, 1, 0];
      // three puffs through one another, so it is round from every side
      for (let i = 0; i < 2; i++) { const a = yaw + i * TAU / 4 + 0.4; S.sheet(1, 1, (u, v, k) => { const q = (v * 2 - 1) * R(k); return [tip[0] + Math.cos(a) * q, tip[1] + (u * 2 - 1) * R(k) * 1.1, tip[2] + Math.sin(a) * q]; }, () => [1, 0, 0.16], (u, v) => [v * 2 - 1, u], up); }
      star(S, [tip[0], () => tip[1], tip[2]], R, { dome: 0.25, tinted: 0, glow: 0.16, up });
    }, 1),
  },
  // Sedge, gone to rust: tussocks that stand along the ridges' shoulders like old brooms
  rustsedge: {
    many: 430, size: [0.45, 1], tall: 0.13, far: [3.1, 4.3], shade: 0.07, gap: 0.09, perch: 0.7, sway: [0.45, 1, 0.3, 0], ring: [8, 0.35],
    tint: ['#84502a', '#b0803f'], glow: '#a8dcae', skin: ['blade', 'blade'], open: [0.1, 0.8, 0.2, 0.5], veins: [0.3, 0.1], bend: 1.3, sheen: 0.35,
    where: (S) => dry(S) * flat(S) * (0.1 * smooth(0.5, 0.75, S.thick) + 0.9 * S.edge + 0.22 * smooth(0.18, 0.06, S.pool)) * wild(S),
    shape: (S, r) => {
      S.sheet([0, 0.5, 1], 6, (u, v) => { const a = v * TAU, R = 0.016 * Math.cos(u * 1.45) * (1 + 0.12 * Math.sin(a * 3)); return [Math.cos(a) * R, 0.02 * Math.sin(u * 1.45), Math.sin(a) * R]; }, () => [0, 1, 0]);
      ring(S, 17, r, (yaw, i) => { const l = r(), up = i % 3; leaf(S, { yaw, len: 0.085 + l * 0.05, wid: 0.0019, rise: [1.35 + up * 0.42, 1.2 + up * 0.35], droop: [0.95 + 0.5 * l + up * 0.1, 0.75 + 0.6 * l], fold: [0.4, 0.4], nu: 5, nv: 1, base: 0.007, twist: 0.8, aside: 0.28, outline: (u) => (0.75 + 0.7 * u) * (1 - u ** 2.2) }); }, 0.5);
    },
  },
  strawgrass: {
    ...PLANTS.moongrass, many: 5200, size: [0.4, 1], far: [2.6, 3.6], tint: ['#8d7c4c', '#6e7450'], glow: '#b6dc9c', sway: [1, 0.5, 0, 0.05], ring: [7, 0.6],
    where: (S) => dry(S) * (0.15 + 0.85 * smooth(0.42, 0.66, S.thick)) * (0.4 + 0.6 * wild(S)),
  },
  // Rushes, up to their knees in the shallows, with their brown heads
  rush: {
    many: 330, size: [0.55, 1.1], tall: 0.16, far: [3.1, 4.3], shade: 0, gap: 0.05, clump: 0.2, perch: 0.95, sway: [0.3, 0.6, 0, 0], ring: [12, 0.3],
    tint: ['#6c6d40', '#91794a'], pale: '#6a452a', glow: '#9fe2c0', skin: ['blade', 'moss'], open: [0, 0.8, 0, 0.4], veins: [0.3, 0.1], bend: 1.1, sheen: 0.4,
    where: (S) => shallow(S) * (S.her > 1 ? 1 : 0),
    shape: (S, r) => ring(S, 7, r, (yaw, i) => {
      const h = (i % 3 ? 0.11 : 0.15) + r() * 0.035, out = 0.008 + r() * 0.018, own = r() * 0.02, s = Math.sin(yaw), c = Math.cos(yaw), P = (u, k) => turn(yaw, 0.006 + out * u * u * mix(1, 1.5, k), h * u, own * u * u), wide = i % 3 ? 0.0026 : 0.0014;
      S.sheet(4, 1, (u, v, k) => { const p = P(u, k), w = (v * 2 - 1) * wide * (i % 3 ? 1 - u ** 3 : 1); return [p[0] - s * w, p[1], p[2] + c * w]; }, (u) => [u, 1, 0]);
      if (i % 3 === 0) { const q = P(0.8, 0.3); pod(S, q, { r: (u) => 0.0042 * Math.min(1, Math.sin(Math.min(1, u * 1.04) * Math.PI) * 2.6), tall: () => 0.026, nu: 3, sides: 5, tinted: 0, bend: 0.85 }); }
    }, 0.8),
  },
  // Pads that ride up and down with the water (`floats`: mire.js), an old leaf or two among the new
  floatpad: {
    many: 310, size: [0.6, 1.5], tall: 0.02, far: [2.8, 4], shade: 0, gap: 0.05, clump: 0.34, tilt: 0, lies: 0, floats: true, sway: [0.35, 0, 0.5, 0], ring: [2, 0.5],
    tint: ['#5c7048', '#8a6a48'], pale: '#8c5a5e', glow: '#8fe6d2', open: [0, 1, 0.3, 0], veins: [0.9, 0.55], bend: 0, sheen: 1.4,
    where: (S) => (S.y < -0.018 ? 1 : 0) * clean(S) * smooth(-0.02, -0.08, S.pool) * (S.her > 0.95 ? 1 : 0.3),
    shape: (S, r) => ring(S, 3, r, (yaw, i) => {
      const R = [0.026, 0.02, 0.016][i] * (0.85 + 0.3 * r()), [x, , z] = turn(yaw, 0.021 + 0.008 * i, 0, 0), cut = r() * TAU;
      S.sheet([0, 0.86, 1], 11, (u, v, k) => { const a = cut + 0.14 + v * (TAU - 0.28), w = R * u * (1 + 0.03 * Math.sin(a * 5 + yaw)), rim = Math.max(0, u - 0.8) * 5; return [x + Math.cos(a) * w, 0.0015 + 0.0012 * i + rim * rim * R * mix(0.05, 0.2, k) + 0.0008 * Math.sin(a * 3), z + Math.sin(a) * w]; }, () => [0, 1, 0], (u, v) => [zig(v, 11), u]);
    }, 0.8),
  },
  // and the bog's one real flower: it sits shut on the black water and opens for a pulse
  waterstar: {
    many: 70, size: [0.75, 1.3], tall: 0.03, far: [3, 4.3], shade: 0, gap: 0.09, tilt: 0, lies: 0, floats: true, light: ['#c7a6d8', 0.16], sway: [0.15, 0.3, 0.6, 0.1], ring: [3, 0.3],
    tint: ['#cdb9d6', '#e2d3dc'], pale: '#e9d9a8', glow: '#e3b8ee', open: [0.25, 1, 0.4, 0.8], veins: [0.6, 0.5], bend: 0, sheen: 0.6,
    where: (S) => (S.y < -0.02 ? 1 : 0) * clean(S) * smooth(-0.05, -0.12, S.pool),
    shape: (S, r) => {
      ring(S, 7, r, (yaw) => leaf(S, { yaw, len: 0.026, wid: 0.0062, rise: [1.0, 0.24], droop: [0.25, 0.1], fold: [0.7, 0.35], nu: 5, nv: 2, base: 0.001 }), 0.15);
      ring(S, 5, r, (yaw) => leaf(S, { yaw: yaw + 0.4, len: 0.019, wid: 0.0052, rise: [1.3, 0.62], droop: [0.2, 0.15], fold: [0.8, 0.45], nu: 3, nv: 2, glow: 0.2 }), 0.15);
      pod(S, [0, 0.002, 0], { r: (u) => 0.0036 * Math.sin(u * Math.PI), tall: () => 0.008, nu: 3, sides: 5, tinted: 0, glow: () => 0.9, bend: 0 });
    },
  },
  // Dewstars: sundews no bigger than a coin, flat on the wet peat; too small to hold anything but a gnat
  dewstar: {
    many: 640, size: [0.6, 1.35], tall: 0.022, far: [2.6, 3.6], shade: 0.014, lies: 1, tilt: 0.15, clump: 0.2, sway: [0.15, 0.9, 0.5, 0.2], ring: [2, 0.1],
    cut: 'star', pairs: 13, tint: ['#93563a', '#a8743e'], pale: '#f0a866', glow: '#ffcf8c', skin: ['blade', 'cap'], open: [1, -0.8, 0, 0.6], veins: [0.5, 0.6], bend: 0.2, sheen: 1,
    where: (S) => (S.y > 0.006 ? 1 : 0) * smooth(0.2, 0.03, S.pool) * smooth(0.1, 0.25, S.sour) * flat(S, 0.9) * wild(S),
    shape: (S, r) => ring(S, 8, r, (yaw, i) => {
      const l = (i % 2 ? 0.017 : 0.0125) * (0.9 + 0.25 * r()), h = i % 2 ? 0.004 : 0.008, R = 0.0052, P = (k) => turn(yaw, l * mix(0.45, 1, k), h + mix(0.007, 0, k), 0), s = Math.sin(yaw), c = Math.cos(yaw);
      S.sheet(1, 1, (u, v, k) => { const p = P(k), w = (v - 0.5) * 0.002; return [p[0] * u - s * w, 0.002 + (p[1] - 0.002) * u, p[2] * u + c * w]; }, (u) => [u * 0.5, 1, 0]);
      S.sheet(1, 1, (u, v, k) => { const p = P(k), a = (u * 2 - 1) * R, b = (v * 2 - 1) * R, up = mix(1.2, 0.25, k); return [p[0] + c * a * (1 - 0.3 * up) - s * b, p[1] + 0.001 + a * up, p[2] + s * a * (1 - 0.3 * up) + c * b]; }, () => [0.5, 0, 0.3], (u, v) => [v * 2 - 1, u], [0, 1, 0]);
    }, 0.4),
  },
  // Sipthreads: a pale hood on a thread, standing straight up out of black water; what feeds it is down there
  sipthread: {
    many: 420, size: [0.6, 1.15], tall: 0.07, far: [2.7, 3.9], shade: 0, gap: 0.03, clump: 0.26, sway: [0.9, 0.8, 0, 0], ring: [14, 0.6],
    tint: ['#b8a6cc', '#cfc0b2'], pale: '#5e6048', glow: '#cdb6f0', open: [0.2, 1, 0.4, 0.5], veins: [0.7, 0.6], bend: 1, sheen: 0.4,
    where: (S) => shallow(S) * (S.her > 0.9 ? 1 : 0),
    shape: (S, r) => ring(S, 3, r, (yaw) => {
      const h = 0.05 + r() * 0.035, [x, , z] = turn(yaw, 0.01 + r() * 0.012, 0, 0), s = Math.sin(yaw), c = Math.cos(yaw);
      S.sheet(2, 1, (u, v) => { const w = (v - 0.5) * 0.0014; return [x * (0.6 + 0.4 * u) - s * w, h * u, z * (0.6 + 0.4 * u) + c * w]; }, (u) => [u, 0, 0]);
      for (const [y, big] of [[h, 1], [h * 0.8, 0.7]]) for (let k0 = 0; k0 < 2; k0++) S.sheet(2, 2, (u, v, k) => { const a = v * 2 - 1, l = 0.0085 * big * u, w = 0.0058 * big * Math.sin(Math.PI * (0.12 + 0.8 * u)); return turn(yaw + (y < h ? 2.4 : 0), l * 0.9, 0, a * w).map((q, i) => q + [x, y + (k0 ? -1 : 1) * l * mix(0.25, 0.85, k) - Math.abs(a) * w * 0.4, z][i]); }, (u) => [1, 1, 0.25 * u]);
    }, 1),
  },
  // Small pitchers, the Gulpers' cousins: they hold a mouthful each
  pitcherling: {
    ...PLANTS.sipwell, many: 210, size: [0.4, 0.8], far: [2.9, 4.1], tint: ['#8a8c4c', '#a2663e'], pale: '#e0a064', glow: '#ffc27a', open: [0.35, 0.4, 1.2, 0.8], sway: [0.2, 0.3, 0, 0.05], ring: [4.5, 0.4],
    where: (S) => dry(S) * flat(S) * smooth(0.5, 0.1, S.pool) * wild(S),
  },
  // Ghostcaps, on what has died
  ghostcap: {
    ...PLANTS.puffcap, many: 170, size: [0.35, 0.85], far: [2.9, 4.1], light: ['#7fb8a8', 0.14], tint: ['#a39c8e', '#8d8474'], pale: '#cfc6b4', glow: '#a9ece0', open: [0.1, 1.1, 0, 0.5], sway: [0.2, 0.2, 0, 0.25], ring: [9, 0.3],
    where: (S) => dry(S) * flat(S, 0.9) * (0.1 + 0.9 * S.thread) * wild(S),
  },
  // Beardlichen, hanging off the snags (mire-snags.js says where)
  beardlichen: {
    many: 0, size: [0.7, 1.3], tall: 0.045, far: [3.4, 4.4], shade: 0, sway: [0.7, 0.6, 0, 0], ring: [2.4, 0.7],
    tint: ['#a7ab96', '#8b9484'], pale: '#a7ab96', glow: '#b6ecdf', skin: ['blade', 'blade'], open: [0.2, 0.7, 0, 0.2], veins: [0.25, 0.1], bend: 1, sheen: 0,
    where: () => 0,
    shape: (S, r) => ring(S, 7, r, (yaw, i) => {
      const len = 0.05 + 0.13 * r() ** 1.4, at = (i - 3) * 0.006 + (r() - 0.5) * 0.004, own = r() * 6, w = 0.0011 + 0.0012 * r();
      S.sheet(5, 1, (u, v, k) => [at + 0.006 * Math.sin(u * 5 + own) * u + (v * 2 - 1) * w * (1.2 - 0.9 * u), -len * u, 0.007 * Math.sin(u * 4 + own * 2) * u * mix(1, 2, k)], (u) => [u, 1, 0.15 * u * u]);
    }),
  },
  // --- what is left of the jungle, where its river comes down
  veilfern: { ...PLANTS.veilfern, many: 200, where: (S) => dry(S) * S.home * (0.25 + 0.75 * smooth(0.45, 0.7, S.thick) + S.edge) },
  tripling: { ...PLANTS.tripling, many: 1900, where: (S) => dry(S) * S.home },
  lantern: { ...PLANTS.lantern, many: 16, open: [0.4, 0.8, 1.2, 0],   // (the last of them, still lit)
    where: (S) => dry(S) * flat(S, 0.9) * S.home * (0.1 + S.edge) },
};
