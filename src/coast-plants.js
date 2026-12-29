// The Morrowstrand's garden: entries of the same kind as jungle-plants.js PLANTS, drawn and grown by it.
//
// Nothing here is sheltered, so each keeps to the one ground it can bear: kelp and eelgrass in the deep bay, what feeds on the swell (sea pens, fan worms, tube
// anemones: animals, but rooted like plants) in the still lagoon, weed and crust on the black reef, marram and what holds on under it on the blown sand, thrift and samphire in the
// cracks of the old stone, and at the way in the last of the Paleshore's glasswort. Between them is calm sand, and along the open wash nothing.
//
// They keep the sea's time (coast-swell.js), not the wind's alone. What stands in water goes in with each wave and drags back out after it; the feeders take a little of its blue
// light as it comes over them and pass it up their stalks; weed and grass lie the way the water and the wind have combed them. Before the dawn they stand dusky and half shut, and as
// it comes up they open one by one and brighten a little. They shut as a corrupted bug goes by, and the feeders shut for the jelly too. `suitCoast` is all of that.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { leaf, mix, pod, ring, turn } from './jungle-plants.js';
import { CELL, HALF, N, PLAY, smooth } from './jungle-land.js';
import { SHORE_PLANTS, card, fingered, ribbon } from './shore-plants.js';
import { PERIOD, SWELL } from './coast-swell.js';

const TAU = Math.PI * 2, f = (x) => x.toFixed(5);

// --- where ------------------------------------------------------------------------------
const drift = (S, own, wide = 0.5) => smooth(0.02, 0.24, S.patch(own, wide));                             // 1 in a drift of its own, 0 between
const dry = (S) => S.pool > 0.06 && S.y > 0.07 && S.wash < 0.02 && S.slope < 0.85;                         // above every wave but the long one
const blown = (S) => Math.max(S.loose, 0.7 * smooth(0.17, 0.3, S.y)) * smooth(0.6, 0.9, S.sand);          // dunes, and the sand hills
const shoulder = (S) => (0.3 + 0.7 * smooth(-0.12, 0.2, S.lee)) * smooth(0.62, 0.42, S.slope);            // the lee side and the top of a hill, not a face that slides
// what grows up on the old cliff behind the way in, against the sky, and how thickly (1: as many as `where` ever gives)
const RIM = { marram: 0.55, seaoats: 0.8, thrift: 0.35, samphire: 0.25, holly: 0.12 };
export const likesRim = (name) => RIM[name] ?? 0;

// Beside what jungle-plants.js says a plant may have:
// where: how many groups to a square metre, at the most · per: how many to a group · clump: how wide one is (m) · holds: where any one of them may stand at all, wherever its group is
// grows: how much of its size it comes to there ·
// combed: which way they all lie (their +x): 'wind' (the way it blows), 'water' (the way the waves go), 'down' (the slope), and how far off that any one may be
// lives: [how much of the swell's light it takes, how shy it is of the jelly, 1 if it stands in water, 1 if it opens only under water]
// floats: how high the surface is in its shape: it is as tall as the water is deep, wherever it stands, and the rest of it lies along the top · laid: longer than the water is deep, it lies along it
export const COAST_PLANTS = {
  // Kelp: it stands on the floor of the bay as a wood does, held up by its floats, and its blades lie along the top of the water and go in and out with it
  kelp: {
    many: 34, per: 3.2, size: [0.75, 1.2], tall: 0.15, far: [3.5, 4.4], shade: 0, clump: 0.15, tilt: 0, wades: true, stands: false, sway: [0.1, 0.4, 0.2, 0], ring: [1.6, 0.2],
    lives: [0.1, 0, 1, 0], floats: 0.15, combed: ['water', 1],
    cut: 'leaf', tint: ['#434539', '#4c483d'], pale: '#5f5d50', glow: '#27566f', skin: ['leaf', 'blade'], open: [0.35, 0.2, 0, 0.5], veins: [0.25, 0.2], bend: 2.4, sheen: 1, dew: 0,
    where: (S) => S.near('kelp') && S.deep > 0.09 && 40 * S.near('kelp') * drift(S, 1, 0.45),
    holds: (S) => S.deep > 0.075,
    shape: (S, r) => ring(S, 4, r, (_, i) => {
      const yaw = (i - 1.5) * 0.42 + (r() - 0.5) * 0.4, out = 0.012 + 0.03 * r(), long = 0.16 + 0.14 * r(), own = r() * 6, UP = 0.4;
      // up to the surface, over, and away along it
      const P = (u, k) => { const a = Math.min(1, u / UP), b = Math.max(0, (u - UP) / (1 - UP)); return turn(yaw, 0.004 + out * a * a + long * b, 0.15 * (1 - (1 - a) ** 1.7) - 0.0015 + 0.004 * b * b, 0.034 * Math.sin(b * 4.2 + own) * b * mix(0.7, 1.1, k)); };
      const hub = (u, k, a = yaw) => { const p = P(u, k); S.petal = [-4 - ((a / TAU) % 1 + 1) % 1, p[0], p[2]]; return p; };      // (where it is joined on and which way it lies: it parts from the jelly whole, suitCoast)
      ribbon(S, hub, (u) => 0.0017 * (1.15 - 0.6 * u), yaw, 9, (u) => [u, 0, 0]);
      for (let q = 0; q < 11; q++) {
        const u = q < 2 ? 0.16 + 0.13 * q : UP + 0.02 + (1 - UP) * (q - 2) / 8.2, s = q % 2 ? 1 : -1, l = (0.07 + 0.036 * r()) * (1.12 - 0.42 * u), w = 0.0058 + 0.0028 * r(), lift = 0.0012 + 0.0016 * r(), wave = r() * 6, drop = q < 2, last = q === 10;
        const way = (k) => yaw + s * (drop ? 0.8 : mix(0.22, 0.6, k) * (1.2 - 0.7 * u)) + (last ? 0 : 0.2 * Math.sin(wave));
        S.sheet([0, 0.28, 0.62, 1], 2, (t, v, k) => { const [x, y, z] = hub(u, k, way(0.5)), a = way(k), b = v * 2 - 1, g = l * t, e = b * w * Math.sin(Math.PI * Math.min(1, 0.03 + 0.97 * t ** 0.8)) ** 0.8 * (1 + 0.25 * Math.sin(t * 13 + wave + b)) + 0.011 * Math.sin(t * 3.4 + wave) * t; return [x + Math.cos(a) * g - Math.sin(a) * e, y + (drop ? -0.03 * t * t : lift + 0.0026 * Math.sin(t * 7 + wave) * t) + 0.0016 * Math.abs(b) * Math.sin(t * 11 + wave * b), z + Math.sin(a) * g + Math.cos(a) * e]; }, (t) => [Math.min(1, u + 0.3 * t), 1, 0.05 * t]);
        if (!drop && q % 2) { const p = P(u, 0.7), a = way(0.7); pod(S, [p[0] + Math.cos(a) * 0.005, p[1] - 0.002, p[2] + Math.sin(a) * 0.005], { r: (t) => 0.0031 * Math.sin(Math.PI * Math.min(1, 0.02 + 0.96 * t)), tall: () => 0.0058, nu: 2, sides: 4, tinted: 0, bend: u }); }
      }
      S.petal = [0, 0, 0];
    }),
  },
  // Eelgrass: a soft fringe where the bay and the lagoon shoal, its ends lying over on the water and trailing the way it runs
  eelgrass: {
    many: 460, per: 9, size: [0.6, 1.25], tall: 0.06, far: [2.6, 3.7], shade: 0, clump: 0.13, tilt: 0.1, lies: 0, wades: true, stands: false, sway: [0.7, 0.5, 0.2, 0], ring: [2.6, 0.5],
    lives: [0.1, 0, 1, 0], laid: true, combed: ['water', 1.2],
    tint: ['#30524c', '#405a48'], pale: '#5c6c58', glow: '#27566f', skin: ['blade', 'blade'], open: [0.4, 0.3, 0, 0.6], veins: [0.2, 0.05], bend: 2.2, sheen: 0.35, dew: 0,
    where: (S) => S.deep > 0.024 && S.deep < 0.075 && 22 * Math.max(S.near('kelp'), 0.8 * S.near('quills')) * drift(S, 2, 0.4),
    holds: (S) => S.deep > 0.02 && S.deep < 0.09 && S.sand > 0.5,
    shape: (S, r) => ring(S, 7, r, (yaw, i) => { const l = 0.04 + 0.045 * r(), d = i ? 0.004 + 0.011 * r() : 0, own = r() * 6, way = (r() - 0.5) * 0.9, [x, , z] = turn(yaw, d, 0, 0); ribbon(S, (u, k) => { const [a, , b] = turn(way, l * 0.45 * u * u * mix(1.4, 0.9, k), 0, (0.008 * Math.sin(u * 5 + own) - 0.008 * Math.sin(own)) * u); return [x + a, l * u, z + b]; }, (u) => 0.0018 * (1 - 0.8 * u ** 3), way + 0.6 * Math.sin(own), 6, (u) => [u, 1 - 0.7 * u * u, 0.03 * u]); }, 0.9),
  },
  // Sea pens: a quill standing in the sand of the lagoon and a plume on it. The swell's light goes up it from the foot; when something comes it draws down into the sand
  seapen: {
    many: 230, per: 4.4, size: [0.65, 1.3], tall: 0.06, far: [2.7, 3.8], shade: 0, clump: 0.13, tilt: 0.25, lies: 0, wades: true, stands: false, sway: [0.35, 0.5, 0, 0.25], ring: [3, 0.3],
    lives: [1, 1.5, 1, 0], combed: ['water', 1.6],
    cut: 'fern', pairs: 13, tint: ['#76859f', '#8d8896'], pale: '#8c8890', glow: '#3a7bbd', skin: ['blade', 'cap'], open: [0.55, 0.3, 0, 1.8], veins: [0.7, 0.4], bend: 1.3, sheen: 0.5, dew: 0,
    where: (S) => S.near('quills') && S.deep > 0.03 && 36 * S.near('quills') * drift(S, 3, 0.4),
    holds: (S) => S.deep > 0.026,
    shape: (S, r) => ring(S, 3, r, (yaw, i) => {
      const h = (i ? 0.038 : 0.052) + 0.012 * r(), [x, , z] = turn(yaw, i ? 0.014 + 0.012 * r() : 0, 0, 0), face = (r() - 0.5) * 1.6, up = (u, k) => h * mix(0.3, 1, k) * (u - 0.12 * u ** 4 * k), c = Math.cos(face), s = Math.sin(face), bow = 0.25 + 0.25 * r();
      const P = (u, k) => { const o = h * bow * u * u * mix(0.3, 1, k); return [x + c * o, up(u, k), z + s * o]; };
      S.sheet(1, 3, (u, v, k) => { const p = P(u * 0.3, k), a = v * TAU, R = 0.002 * (1.2 - 0.45 * u); return [p[0] + Math.cos(a) * R, p[1], p[2] + Math.sin(a) * R]; }, (u) => [u * 0.3, 0, 0.15], () => [0, 0.5]);
      S.sheet(6, 2, (u, v, k) => { const a = v * 2 - 1, A = Math.abs(a), w = h * 0.24 * Math.sin(Math.PI * (0.12 + 0.86 * u ** 0.8)) ** 0.7 * mix(0.2, 1, k), p = P(0.26 + 0.74 * u, k), e = A * w * mix(1.6, 0.7, k); return [p[0] - s * a * w + c * e, p[1] + A * w * mix(1.1, 0.6, k), p[2] + c * a * w + s * e]; }, (u) => [0.26 + 0.74 * u, 1 - 0.35 * u, 0.12]);
    }, 0.9),
  },
  // Fan worms: tubes of glued sand in clusters, each with a crown of feathers open in the water, and gone back down the tube in a blink
  fanworm: {
    many: 200, per: 4.5, size: [0.6, 1.3], tall: 0.034, far: [2.4, 3.5], shade: 0, clump: 0.08, tilt: 0.2, lies: 0.3, wades: true, sway: [0.08, 0.2, 0, 0], ring: [5, 0.1],
    lives: [0.9, 1.9, 1, 0], combed: ['water', 3],
    cut: 'star', pairs: 15, tint: ['#6f8794', '#93887c'], pale: '#5c5851', glow: '#3a7bbd', skin: ['cap', 'blade'], open: [0.5, 0.3, 0, 2.2], veins: [0.6, 0.5], bend: 0.5, sheen: 0.2, dew: 0,
    where: (S) => S.near('quills') && S.deep > 0.02 && 17 * S.near('quills') * drift(S, 4, 0.33),
    holds: (S) => S.deep > 0.018 && S.near('quills') > 0,
    shape: (S, r) => ring(S, 6, r, (yaw, i) => {
      const h = 0.011 + 0.016 * r(), d = i ? 0.006 + 0.01 * r() : 0, lean = 0.2 + 0.5 * r(), T = (u) => turn(yaw, d + h * lean * u * u, h * u, 0.0015 * Math.sin(u * 5 + i)), top = T(1), R = 0.0095 + 0.004 * r(), up = [Math.cos(yaw) * 0.55, 1, Math.sin(yaw) * 0.55];
      S.sheet(2, 3, (u, v) => { const p = T(u), a = v * TAU, q = 0.0013 + 0.0005 * Math.sin(u * 7 + i) * u; return [p[0] + Math.cos(a) * q, p[1], p[2] + Math.sin(a) * q]; }, (u) => [0.5 * u, 0, 0]);
      for (const q of [1, 0.62]) card(S, (k) => [top[0], top[1] + mix(-0.004, 0.0004, k), top[2]], (k) => R * q * mix(0.12, 1, smooth(0.15, 1, k)), up, { cup: (k) => mix(2.4, 0.7, k) / q, nu: 2, mat: () => [0.8, 1, 0.14] });
    }, 0.8),
  },
  // Tube anemones: long thin arms that hang open on the water, all of them drawn up into the tube at once
  tubestar: {
    many: 80, per: 2.4, size: [0.75, 1.4], tall: 0.036, far: [2.5, 3.6], shade: 0, clump: 0.13, tilt: 0.15, lies: 0, wades: true, sway: [0.15, 0.7, 0.3, 0.1], ring: [2.4, 0.3],
    lives: [0.8, 1.7, 1, 0], combed: ['water', 3],
    cut: 'star', pairs: 13, tint: ['#7f8b9c', '#6f888a'], pale: '#4c4742', glow: '#3a7bbd', skin: ['blade', 'cap'], open: [0.5, 0.3, 0, 2], veins: [0.2, 0.2], bend: 2, sheen: 0.3, dew: 0,
    where: (S) => S.near('quills') && S.deep > 0.032 && 15 * S.near('quills') * (0.25 + drift(S, 5, 0.3)),
    holds: (S) => S.deep > 0.028 && S.near('quills') > 0,
    shape: (S, r) => {
      const h = 0.015;
      pod(S, [0, 0, 0], { r: (u) => 0.0046 * (1.1 - 0.35 * u + 0.12 * Math.sin(u * 9)), tall: () => h, nu: 2, sides: 5, tinted: 0, bend: 0.1 });
      ring(S, 17, r, (yaw, i) => { const L = 0.026 + 0.018 * r(), up = 0.7 + 0.35 * (i % 3), own = (r() - 0.5) * 0.02, sag = 0.75 + 0.5 * r(); ribbon(S, (u, k) => { const a = mix(1.5, up, k), l = L * mix(0.45, 1, k); return turn(yaw, 0.003 + l * u * Math.cos(a) * mix(1, 1.3, u), h - 0.001 + l * (u * Math.sin(a) - sag * u * u * k), own * u * u * k); }, (u) => 0.00095 * (1 - 0.8 * u), yaw + 0.9, 4, (u) => [0.3 + 0.7 * u, 1, 0.06 + 0.4 * u ** 4], true); }, 0.4);
      card(S, () => [0, h, 0], (k) => mix(0.003, 0.0085, k), [0, 1, 0], { cup: (k) => mix(2.2, 1.1, k), nu: 2, mat: () => [0.4, 0, 0.12] });
    },
  },
  // Beadlets: under water a crown of short fat arms, out of it a shut dark drop. The next wave over them opens them again
  beadlet: {
    many: 220, per: 3.4, size: [0.55, 1.35], tall: 0.02, far: [2.2, 3.3], shade: 0.012, clump: 0.07, tilt: 0.1, lies: 1, wades: true, sway: [0, 0, 0, 0.2], ring: [8, 0.1],
    lives: [0.5, 1.4, 1, 1], combed: ['down', 3],
    cut: 'star', pairs: 14, tint: ['#2c4038', '#4a3b2f'], pale: '#3f4b44', glow: '#4a9cf0', skin: ['blade', 'cap'], open: [0.75, 0.2, 0, 1.8], veins: [0.15, 0.5], bend: 0.3, sheen: 1.6, dew: 0,
    where: (S) => S.near('pools') && S.black > 0.6 && S.pool < 0.07 && S.pool > -0.16 && 30 * drift(S, 6, 0.4),
    holds: (S) => S.black > 0.5 && S.pool < 0.09 && S.slope < 1.4 && S.near('pools') > 0,
    shape: (S, r) => ring(S, 3, r, (yaw, i) => {
      const R = (i ? 0.0062 : 0.0085) * (0.85 + 0.3 * r()), [x, , z] = turn(yaw, i ? 0.012 + 0.006 * r() : 0, 0, 0), h = (k) => R * mix(0.95, 1.25, k);
      pod(S, [x, 0, z], { r: (u, k) => R * mix(Math.sqrt(Math.max(0, 1 - u ** 2.6)), u < 1 ? 0.92 - 0.12 * Math.sin(u * 3) : 0.86, k) * (u ? 1 : 1.12), tall: h, nu: 3, sides: 7, bend: 0.2 });
      for (const q of [1, 0.62]) card(S, (k) => [x, h(k) * mix(0.7, 1, k) + 0.0004 / q, z], (k) => R * 1.75 * q * mix(0.2, 1, smooth(0.1, 0.9, k)), [0, 1, 0], { cup: (k) => mix(0.2, 0.42, k) / q, nu: 2, mat: () => [0.5, 0, 0.08] });
    }, 0.9),
  },
  // Wrack: flat forked straps lying over one another down the black rock, combed by every wave that has gone back off it
  wrackweed: {
    many: 560, per: 8, size: [0.6, 1.5], tall: 0.022, far: [2.4, 3.5], shade: 0.03, clump: 0.12, tilt: 0.15, lies: 1, wades: true, sway: [0.15, 0.5, 0.3, 0.2], ring: [2.6, 0.2],
    lives: [0.05, 0, 1, 0], combed: ['down', 0.8],
    tint: ['#34372d', '#433e34'], pale: '#5c5749', glow: '#1f4152', skin: ['blade', 'blade'], open: [0.3, 0.2, 0, 0.4], veins: [0.3, 0.05], bend: 1.6, sheen: 0.45, dew: 0,
    where: (S) => S.near('pools') && S.black > 0.5 && S.y < 0.16 && S.y > -0.05 && 22 * drift(S, 7, 0.34) * smooth(0.17, 0.08, S.y),
    holds: (S) => S.black > 0.4 && S.slope < 1.6 && S.y > -0.06,
    shape: (S, r) => ring(S, 6, r, (_, i) => {
      const yaw = (i - 2.5) * 0.31 + (r() - 0.5) * 0.4, L = 0.032 + 0.022 * r(), base = 0.003 * (i % 3), own = r() * 6, high = 0.0045 + 0.0035 * (i % 3);
      // a strap that bends as it goes, forked, and each fork with a lobe of its own; every end is round
      const strap = (from, a, turned, u0, u1, w, end) => { const l = L * (u1 - u0), on = (u) => { const b = a + turned * u * 0.5; return [from[0] + Math.cos(b) * l * u, from[1] + Math.sin(b) * l * u]; }, Y = (u, k) => high * Math.sin(Math.min(1, u * 1.6) * 1.57) * mix(0.75, 1.25, k) + 0.0026 * Math.sin(u * 8 + own); S.sheet(end ? [0, 0.6, 1] : 2, 1, (u, v, k) => { const U = mix(u0, u1, u), [x, z] = on(u), c = a + turned * u, b = v * 2 - 1, o = b * w * (end ? [0.75, 1.2, 0.35][Math.round(u * 2)] : 0.8 + 0.4 * u); return [base + x - Math.sin(c) * o, Y(U, k) + 0.0014 * b * Math.sin(own + U * 9), z + Math.cos(c) * o]; }, (u) => [mix(u0, u1, u), 1 - (end ? 0.6 * u : 0), 0]); return [...on(1), a + turned]; };
      const bend = (r() - 0.5) * 0.9, one = strap([0, 0], yaw, bend, 0, 0.4, 0.0019); for (const s of [-1, 1]) { const a = one[2] + s * (0.16 + 0.14 * r()), l = 0.8 + 0.2 * r(), t = s * (0.35 + 0.5 * r()); strap(one, a, t, 0.4, l, 0.0025, true); strap([one[0] + Math.cos(a + t * 0.2) * L * 0.2, one[1] + Math.sin(a + t * 0.2) * L * 0.2], a - s * 0.35, -t * 0.7, 0.6, 0.95 * l, 0.002, true); }
    }),
  },
  // Reefcrust: a skin of chalk that grows a hair a year, in rounds run into one another, and small sponges standing in it like chimneys
  reefcrust: {
    many: 420, per: 6, size: [0.5, 1.6], tall: 0.014, far: [2.1, 3.2], shade: 0, clump: 0.12, tilt: 0.05, lies: 1, wades: true, sway: [0, 0, 0, 0], ring: [6, 0],
    lives: [0, 0, 1, 0], combed: ['down', 3],
    cut: 'tuft', tint: ['#465252', '#55524d'], pale: '#48605e', glow: '#7fb8c8', skin: ['moss', 'moss'], open: [0.2, 0.2, 0, 0.4], veins: [0.05, 0.1], bend: 0, sheen: 0.3, dew: 0,
    where: (S) => S.near('pools') && S.black > 0.6 && S.y > -0.05 && 20 * drift(S, 8, 0.4),
    holds: (S) => S.black > 0.55 && S.slope < 1.1 && S.near('pools') > 0,
    shape: (S, r) => {
      ring(S, 5, r, (yaw, i) => { const [x, , z] = turn(yaw, i ? 0.014 + 0.01 * r() : 0, 0, 0), R = (i ? 0.012 : 0.02) * (0.75 + 0.5 * r()); S.sheet([0, 0.6, 1], 5, (u, v) => { const a = v * TAU, q = R * u * (1 + 0.16 * Math.sin(a * 2 + yaw) + 0.1 * Math.sin(a * 3 - yaw)); return [x + Math.cos(a) * q, 0.0045 + 0.0032 * (1 - u * u) + 0.0004 * i, z + Math.sin(a) * q]; }, (u) => [0.5 * (1 - u), 1, 0], (u, v) => [Math.cos(v * TAU) * u, 0.5 + 0.5 * Math.sin(v * TAU) * u]); }, 0.9);
      ring(S, 3, r, (yaw, i) => { const [x, , z] = turn(i * 2.4 + r(), 0.004 + 0.0032 * i, 0, 0), h = 0.0035 + 0.0045 * r(), R = 0.0036 + 0.0016 * r(); S.sheet([0, 0.5, 1], 4, (u, v) => { const t = v * TAU, q = R * (1 - 0.78 * u ** 0.6) * (1 + 0.15 * Math.sin(t * 2 + yaw)); return [x + Math.cos(t) * q + 0.0012 * u, 0.004 + h * u, z + Math.sin(t) * q]; }, (u) => [0.4, 0, u === 1 ? 0.1 : 0]); }, 0.7);
    },
  },
  // Marram: it holds the dunes together. Every blade lies over the way the wind has always blown, and carries what the mist has left on it
  marram: {
    many: 780, per: 15, size: [0.6, 1.25], tall: 0.1, far: [2.8, 3.9], shade: 0.05, gap: 0.02, clump: 0.17, tilt: 0.2, lies: 0.35, sway: [0.8, 0.8, 0.15, 0], ring: [7, 0.4],
    lives: [0, 0, 0, 0], combed: ['wind', 0.8],
    tint: ['#5f6f64', '#727468'], pale: '#a3adb2', glow: '#b4cfe6', skin: ['blade', 'blade'], open: [0.45, 0.3, 0, 0.8], veins: [0.12, 0.03], bend: 1.7, sheen: 0.25, dew: 0,
    where: (S) => dry(S) && 60 * blown(S) * shoulder(S) * drift(S, 9, 0.75) ** 2 * (0.25 + 0.75 * S.calm),
    holds: (S) => dry(S) && S.black < 0.4,
    grows: (S) => 0.55 + 0.5 * smooth(0.02, 0.3, S.patch(9, 0.75)),
    shape: (S, r) => {
      ring(S, 15, r, (yaw, i) => {
        const l = 0.05 + 0.085 * r(), own = r(), foot = 0.004 + 0.022 * r(), side = Math.sin(yaw), fro = Math.cos(yaw), low = 0.12 + 0.45 * own;
        const P = (u, k) => [foot * fro + l * (0.32 * fro * u + (0.4 + 0.45 * own) * u ** 1.8 * mix(1.35, 1, k)), l * (Math.sin(u * mix(1.9, 1.7, k)) - low * u ** 2.2), foot * side + l * (0.45 * side * u + 0.14 * (own - 0.5) * u * u) * mix(0.6, 1, k)];
        ribbon(S, P, (u) => 0.0012 * (1 - u ** 2.6), (r() - 0.5) * 2.6, 4, (u) => [u, 1 - 0.25 * u * u, 0]);
        if (i % 4 === 0) bead(S, P, 0.72 + 0.2 * r());
      }, 0.8);
    },
  },
  // Sea oats gone to seed: the tall thing on the skyline, bowed over with what is left in its heads
  seaoats: {
    many: 130, per: 4.5, size: [0.65, 1.15], tall: 0.2, far: [3.4, 4.4], shade: 0.05, gap: 0.05, clump: 0.15, tilt: 0.14, lies: 0, sway: [0.5, 0.7, 0.1, 0], ring: [4.4, 0.5],
    lives: [0, 0, 0, 0], combed: ['wind', 0.6],
    tint: ['#6f7365', '#7c776b'], pale: '#948a7f', glow: '#c6cfd6', skin: ['blade', 'blade'], open: [0.5, 0.3, 0, 0.5], veins: [0.1, 0.1], bend: 2, sheen: 0.3, dew: 0,
    where: (S) => dry(S) && 18 * blown(S) * shoulder(S) * smooth(0.16, 0.36, S.patch(9, 0.75)) * S.calm,
    holds: (S) => dry(S) && S.black < 0.4 && S.calm > 0.4,
    shape: (S, r) => {
      ring(S, 7, r, (yaw) => { const l = 0.07 + 0.04 * r(), side = Math.sin(yaw), fro = Math.cos(yaw), own = r(); ribbon(S, (u, k) => [l * (0.25 * fro * u + 0.6 * u * u * mix(1.3, 1, k)), l * (1.1 * Math.sin(u * 1.7) - (0.2 + 0.3 * own) * u ** 3), l * 0.4 * side * u], (u) => 0.002 * (1 - u ** 2.4), (r() - 0.5) * 2, 3, (u) => [0.6 * u, 1, 0]); }, 0.8);
      ring(S, 4, r, (yaw, i) => {
        const h = 0.15 + 0.05 * r(), z = Math.sin(yaw), P = (u, k) => [0.004 + h * (0.12 * u + 0.5 * u ** 3.2 * mix(1.25, 1, k)), h * (Math.sin(u * mix(1.85, 1.65, k)) - 0.1 * u ** 5), h * 0.2 * z * u];
        ribbon(S, P, (u) => 0.0014 - 0.0005 * u, 0.6 + i, 5, (u) => [u, 0, 0]);
        for (let q = 0; q < 10; q++) {       // (flat seed heads, each hung on its own thread, all to the lee)
          const u = 0.62 + 0.38 * q / 9, l = 0.018 * (1.15 - 0.5 * Math.abs(q / 9 - 0.4)), a = (q % 2 ? 1 : -1) * (0.3 + 0.5 * r()), w = 0.0024 + 0.0008 * r();
          S.sheet([0, 0.22, 0.62, 1], 1, (t, v, k) => { const p = P(u, k), b = (v * 2 - 1) * w * Math.sin(Math.PI * t), g = l * t; return [p[0] + g * 0.55 - Math.sin(a) * b, p[1] - 0.001 - g * 0.8, p[2] + g * 0.35 * a + Math.cos(a) * b]; }, () => [u, 0, 0]);
        }
      }, 0.9);
    },
  },
  // Goatsfoot: long runners let down the sand toward the sea, a pair of thick folded leaves at every joint. It is what the wind heaps the first of a dune on
  goatsfoot: {
    many: 190, per: 3.5, size: [0.75, 1.35], tall: 0.02, far: [2.4, 3.5], shade: 0.03, clump: 0.17, tilt: 0.05, lies: 1, sway: [0.15, 0.5, 0.3, 0.2], ring: [8, 0.2],
    lives: [0, 0, 0, 0], combed: ['down', 0.9],
    cut: 'clover', tint: ['#46645a', '#587060'], pale: '#75695c', glow: '#9fcfc4', skin: ['leaf', 'blade'], open: [0.3, 0.3, 0, 1.1], veins: [0.5, 0.15], bend: 0.3, sheen: 1.3,
    where: (S) => dry(S) && S.slope < 0.5 && S.y < 0.3 && 14 * S.sand * drift(S, 10, 0.6) * smooth(0.95, 0.4, S.pool) * (S.near('salt') ? 0.4 : 1),
    holds: (S) => dry(S) && S.slope < 0.6 && S.sand > 0.6,
    shape: (S, r) => ring(S, 3, r, (_, i) => {
      const yaw = (i - 1) * 0.75 + (r() - 0.5) * 0.5, L = 0.095 + 0.055 * r(), own = r() * 6, P = (u) => turn(yaw, L * u, 0.0025 + 0.0014 * Math.sin(u * 14 + own), 0.02 * Math.sin(u * 4.5 + own) - 0.02 * Math.sin(own));
      S.sheet(7, 1, (u, v) => { const p = P(u), w = (v * 2 - 1) * 0.0008 * (1.2 - 0.5 * u); return [p[0] - Math.sin(yaw) * w, p[1], p[2] + Math.cos(yaw) * w]; }, (u) => [0.3 * u, 0, 0], () => [0.1, 0.5]);
      for (let q = 0; q < 12; q++) {
        const u = 0.06 + 0.94 * q / 11, s = q % 2 ? 1 : -1, p = P(u), a = yaw + s * (1.15 - 0.6 * (q / 11) ** 3) + (r() - 0.5) * 0.7, R = (0.0135 + 0.005 * r()) * (1.1 - 0.55 * u ** 3), up = 0.3 + 0.5 * r();
        S.sheet(1, 2, (t, v, k) => { const b = v * 2 - 1, F = mix(1.25, 0.3, k), g = 0.003 + R * t, w = b * R * 0.62 / Math.hypot(1, F), e = mix(up + 0.35, up * 0.7, k); return [p[0] + Math.cos(a) * g * Math.cos(e) - Math.sin(a) * w, p[1] + 0.001 + g * Math.sin(e) + Math.abs(w) * F, p[2] + Math.sin(a) * g * Math.cos(e) + Math.cos(a) * w]; }, () => [0.4, 1, 0.03], (t, v) => [v * 2 - 1, t]);
      }
    }),
  },
  // --- what the Paleshore has let go of: the same plants, on the last ground that will have them
  holly: {
    ...SHORE_PLANTS.holly, many: 90, per: 5, clump: 0.12, gap: 0.03, rare: false, size: [0.5, 0.95], dew: 0, lives: [0, 0, 0, 0], combed: ['wind', 6],
    tint: ['#5f7684', '#71878f'], pale: '#5a7272', glow: '#5f7f94', open: [0.25, 0.3, 0, 1.2], sheen: 0.5,
    where: (S) => dry(S) && 7 * blown(S) * S.calm * smooth(0.06, 0.16, S.patch(9, 0.75)) * smooth(0.34, 0.24, S.patch(9, 0.75)),
    holds: (S) => dry(S) && S.black < 0.4 && S.calm > 0.3,
    // (lower than the shore's, and its leaves lobed: a skirt of them on the sand, and a few heads close over it)
    shape: (S, r) => {
      ring(S, 7, r, (yaw, i) => { const d = 0.012 + 0.008 * r(), up = 0.004 + 0.008 * r(), c = Math.cos(yaw), s = Math.sin(yaw); card(S, (k) => [c * d, up + 0.004 * (1 - k), s * d], () => 0.014 + 0.006 * r(), [c * 0.7, 1, s * 0.7], { cup: (k) => mix(0.9, 0.25, k), nu: 2, mat: () => [0.15, 0.2 + 0.3 * (i % 2), 0] }); }, 0.8);
      ring(S, 3, r, (yaw, i) => {
        const h = (i ? 0.026 : 0.038) + 0.014 * r(), out = i ? 0.014 + 0.014 * r() : 0.003, P = (u) => turn(yaw, out * u, h * u, 0), top = P(1), up = [Math.cos(yaw) * out * 16, 1, Math.sin(yaw) * out * 16];
        ribbon(S, P, () => 0.0011, yaw + 0.7, 2, (u) => [u, 0.4, 0], 'star');
        for (const [R, cup] of [[0.0145, 0.2], [0.0095, 0.7]]) card(S, () => top, (k) => R * mix(0.65, 1, k), up, { cup: (k) => cup + mix(1.1, 0, k), nu: 2, mat: () => [1, 1, 0.05] });
        pod(S, top, { r: (u) => 0.0032 * Math.sin(Math.PI * (0.2 + 0.72 * u)), tall: () => 0.0075, nu: 2, sides: 5, tinted: 1, glow: () => 0.05 });
      }, 0.7);
    },
  },
  thrift: {
    ...SHORE_PLANTS.thrift, many: 260, per: 4.5, clump: 0.11, rare: false, size: [0.55, 1.2], dew: 0, lives: [0, 0, 0, 0], combed: ['wind', 6],
    tint: ['#827c88', '#938b87'], pale: '#5f7a64', glow: '#c2cddb', open: [0.3, 0.3, 0, 1.1],
    where: (S) => S.y > 0.09 && S.slope < 0.7 && 20 * (S.stone > 0.5 ? S.near('comb') * (0.55 * S.edge + drift(S, 11, 0.4)) * (0.2 + 0.8 * S.calm) : S.black > 0.5 ? 0.5 * S.near('columns') * drift(S, 11, 0.4) * S.calm : 0),
    holds: (S) => S.y > 0.08 && S.slope < 0.8 && Math.max(S.stone, S.black) > 0.35 && S.wash < 0.02,
  },
  samphire: {
    ...SHORE_PLANTS.amberwort, many: 150, per: 4.5, clump: 0.1, gap: 0.03, rare: false, size: [0.28, 0.55], dew: 0, lives: [0, 0, 0, 0], combed: ['down', 3],
    tint: ['#3f5f5c', '#4f6a55'], pale: '#5f6f55', glow: '#5f8f86', open: [0.3, 0.3, 0, 1],
    where: (S) => S.y > 0.09 && S.slope < 0.9 && S.stone > 0.45 && 12 * S.near('comb') * (S.edge + 0.5 * drift(S, 12, 0.35)) * (0.1 + 0.9 * S.calm),
    holds: (S) => S.y > 0.08 && S.slope < 1 && S.stone > 0.3 && S.wash < 0.02,
  },
  glasswort: {
    ...SHORE_PLANTS.glasswort, many: 620, per: 8, clump: 0.12, rare: false, size: [0.45, 1.2], dew: 0, lives: [0, 0, 0, 0], combed: ['wind', 6],
    tint: ['#426a64', '#4f6a5c'], pale: '#58605a', glow: '#9fdcc8', open: [0.25, 0.3, 0, 1.2],
    where: (S) => S.slope < 0.8 && S.pool > 0.02 && S.y > 0.015 && S.wash < 0.3 && (18 * S.near('salt') * S.foot * smooth(0.0, 0.2, S.patch(13, 0.4)) + 20 * S.near('quills') * smooth(0.2, 0.05, S.pool) * smooth(-0.05, 0.15, S.patch(14, 0.45)) * S.sand),
    holds: (S) => S.slope < 0.9 && S.pool > 0.015 && S.y > 0.012 && S.wash < 0.5,
  },
};
// a bead of dew under a blade P(u, open), at u along it: nothing but its glint (LIFE)
function bead(S, P, u) { S.petal = [-3, 0, 0]; S.sheet([0, 0.5, 1], 1, (t, v, k) => { const p = P(u, k), w = (v * 2 - 1) * 0.001 * (t === 0.5 ? 1 : 0); return [p[0] + w, p[1] + 0.0006 - 0.0022 * t, p[2] + w * 0.6]; }, () => [u, 0, 1], () => [0.5, 0.5]); S.petal = [0, 0, 0]; }

// COAST_PLANTS with where the groups of each stand (`middles`): every square of the land is asked once. A kind that comes out with hardly any has the few squares it would like best, too
const FEW = 6;
export function placed(here, random) {
  const kinds = Object.fromEntries(Object.entries(COAST_PLANTS).map(([n, k]) => [n, { ...k, middles: [], best: [] }])), all = Object.entries(kinds), least = CELL * CELL;
  for (let i = 0; i < N * N; i++) {
    const x = (i % N + 0.5) * CELL - HALF, z = (((i / N) | 0) + 0.5) * CELL - HALF, S = here(x, z), rim = Math.max(Math.abs(x), Math.abs(z)) > PLAY + 0.05;
    for (const [n, k] of all) { const many = rim && !k.wades ? S.likes(n) && 9 * S.likes(n) * (0.25 + drift(S, 15, 0.6)) : k.where(S); if (!many || (!rim && S.entry < 0.85)) continue;
      if (random() < many * least) k.middles.push([x + (random() - 0.5) * CELL, z + (random() - 0.5) * CELL]);
      if (!rim) { const v = many * (0.3 + random()), b = k.best; if (b.length < FEW || v > b[FEW - 1][2]) { b.push([x, z, v]); b.sort((p, q) => q[2] - p[2]); b.length = Math.min(FEW, b.length); } }
    }
  }
  for (const [, k] of all) if (k.middles.filter(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) < PLAY).length < FEW) k.middles.push(...k.best);
  for (const [, k] of all) k.many = Math.min(k.many, Math.round(k.middles.length * k.per));
  return kinds;
}

// Once they are grown: none stands where its kind could not (a group reaches further than its middle), on a trail, in something else, or tall where an Elite fights; and they all lie the way they are combed
export function settled(spots, { land, swell, here, taken }) {
  const { at, wind } = land, e = 0.06, slope = { wind: () => [wind.x, wind.z], down: (x, z) => [at(x - e, z) - at(x + e, z), at(x, z - e) - at(x, z + e)], water: (x, z) => [swell.T_(x + e, z) - swell.T_(x - e, z), swell.T_(x, z + e) - swell.T_(x, z - e)] };
  for (const [name, k] of Object.entries(COAST_PLANTS)) {
    const s = spots[name], [way, off] = k.combed; let n = 0;
    for (let i = 0; i < s.length; i += 8) {
      const x = s[i], z = s[i + 2], S = here(x, z), rim = Math.max(Math.abs(x), Math.abs(z)) > PLAY + 0.05 && !k.wades;
      if (S.worn > 0.5 || (!rim && S.entry < 0.7) || taken(x, z, 0.01) || (rim ? land.wall(x, z) < 0.5 || S.slope > 1.1 : !k.holds(S)) || (k.tall * s[i + 3] > 0.07 && S.calm < 0.1)) continue;
      if (k.grows && !rim) s[i + 3] *= k.grows(S);
      const [a, b] = slope[way](x, z); s[i + 4] = Math.atan2(-b, a || 1e-6) + (s[i + 7] * 7.77 % 1 - 0.5) * 2 * off;
      s.copyWithin(n, i, i + 8); n += 8;
    }
    spots[name] = s.subarray(0, n);
  }
  // and none by itself: with fewer than two others within a hand of it, it goes (but for the kelp, each of which is a wood)
  const A = 0.16, near = new Map(), key = (x, z) => Math.floor(x / A) * 1000 + Math.floor(z / A);
  for (const s of Object.values(spots)) for (let i = 0; i < s.length; i += 8) { const k = key(s[i], s[i + 2]); if (!near.has(k)) near.set(k, []); near.get(k).push(s[i], s[i + 2]); }
  const others = (x, z) => { let n = -1; for (const a of [-A, 0, A]) for (const b of [-A, 0, A]) { const l = near.get(key(x + a, z + b)); if (l) for (let i = 0; i < l.length; i += 2) if (Math.hypot(l[i] - x, l[i + 1] - z) < A) n++; } return n; };
  for (const [name, s] of Object.entries(spots)) { if (COAST_PLANTS[name].floats) continue; let n = 0; for (let i = 0; i < s.length; i += 8) if (others(s[i], s[i + 2]) > 1) { s.copyWithin(n, i, i + 8); n += 8; } spots[name] = s.subarray(0, n); }
  return spots;
}

// --- how they live ------------------------------------------------------------------------
const LIFE = /* glsl */`
uniform vec4 uDusk, uLives;        // uDusk: what the dark before the dawn does to a colour (rgb), and how much of it; uLives: COAST_PLANTS' lives
uniform vec3 uWaken;               // how bright they stand before the dawn, and after it, and how much further open
uniform vec2 uWindWay; uniform float uDawn, uRest;
// there are no leaves overhead here: the low light reaches whatever no hill stands before
float lowLight(vec2 p) { return 1.15 * (1.0 - 0.8 * smoothstep(0.1, 0.9, texture2D(uPaint, onMap(p)).g)); }
`;
// what the coast asks of a plant besides the jungle's shader. name: its colours' in look.css (coast-plant-<name>: its two tints, what of it is pale, its light)
export function suitCoast(material, kind, name) {
  const cut = (a, b) => { if (!material.vertexShader.includes(a)) throw new Error(`coast-plants: the jungle's plants have no ${a}`); material.vertexShader = material.vertexShader.replace(a, () => b); };
  if (kind.fingers) fingered(material);
  const U = material.uniforms, [a, b, pale, glow] = LOOK.list(`coast-plant-${name}`, [...kind.tint, kind.pale, kind.glow]).map((c) => new THREE.Color(c).convertSRGBToLinear());
  U.uTintA.value = a; U.uTintB.value = b; U.uPale.value = pale; U.uGlow.value = glow;
  Object.assign(U, { uDusk: { value: new THREE.Vector4(...LOOK.nums('coast-plant-dusk', [0.86, 0.98, 1.2, 0.5])) }, uWaken: { value: new THREE.Vector3(...LOOK.nums('coast-plant-light', [0.85, 1.12, 0.45])) }, uLives: { value: new THREE.Vector4(...kind.lives) }, uRest: { value: kind.floats || 1 } });
  if (kind.lives[2]) material.defines.WADES = 1; if (kind.floats) material.defines.FLOATS = 1; if (kind.laid) material.defines.LAID = 1;
  // the sea's clock where it stands: how long ago (of 1) the last wave came by, and how strong that was. The water goes in with it, and drags further back out than it came
  cut('void main() {', `${SWELL}${LIFE}void main() {
    vec4 tide = swellAt(aRoot.xz); float beat = (uSea - tide.r) / ${f(PERIOD)}, since = fract(beat), strong = ownWave(floor(beat)), grown = 1.0;
    float woke = smoothstep(0.5 * aTurn.w, 0.5 * aTurn.w + 0.5, uDawn), run = (since * 1.9 - 0.08 - aMat.x * 0.55) / 0.13, climb = strong * exp(-run * run), under = 1.0;
    float shy = uLives.y * smoothstep(0.32, 0.14, distance(aRoot.xz, uJ.xz)) * smoothstep(0.35, 0.15, abs(aRoot.y - uJ.y));
    #ifdef WADES
      vec2 to = vec2(swellAt(aRoot.xz + vec2(0.06, 0.0)).r, swellAt(aRoot.xz + vec2(0.0, 0.06)).r) - tide.r; to /= length(to) + 1e-4;
      float surge = strong * (smoothstep(0.0, 0.16, since) - 1.5 * smoothstep(0.16, 0.7, since) + 0.5 * smoothstep(0.7, 1.0, since));
      if (uLives.w > 0.5) { under = smoothstep(0.0, 0.012, max(texture2D(uLand, onMap(aRoot.xz)).g, seaAt(tide)) - aRoot.y); climb *= under; }
    #endif`);
  cut('clamp(uOpen.x + uOpen.y * w.r + uOpen.z * w.g - uOpen.w * w.b, 0.0, 1.0)', 'clamp((uOpen.x + uWaken.z * woke + 0.2 * uLives.x * climb + uOpen.y * w.r) * under - uOpen.w * w.b - shy, 0.0, 1.0)');
  cut('p *= leaf > 1.5 && dice(seed + 0.11, leaf) < 0.2 ? 0.0 : 0.72 + 0.5 * bigger;', 'grown = leaf > 1.5 && dice(seed + 0.11, leaf) < 0.2 ? 0.0 : 0.72 + 0.5 * bigger; p *= grown;');
  cut('mix(0.13, 1.0, clamp(high', 'mix(0.42, 1.0, clamp(high');            // (out here no other leaves stand over their feet)
  cut('canopy(at.xz)', 'lowLight(at.xz)');
  cut('1.0 - 0.78 * inShade', '1.0');   // (lowLight already shades Coast plants by uPaint.g)
  cut('float size = aRoot.w;', 'float size = aRoot.w * mix(1.0, smoothstep(0.16, 0.42, distance(aRoot.xyz + vec3(0.0, uTall * aRoot.w * 0.6, 0.0), cameraPosition)), step(0.06, uTall)) * smoothstep(0.22, 0.5, distance(aRoot.xyz, cameraPosition));');   // (one right against the camera isn't there)
  // the wind here has always come the one way; and under water there is none, but the swell
  cut('gust = wind(aRoot.xz)', 'gust = wind(aRoot.xz) * (1.0 - uLives.z)'); cut('b * (uWind.xy *', 'b * (uWindWay * (1.0 - uLives.z) *');
  // (the jelly is seen lower down here than in the jungle, and past thinner things: what is right before it lies down too, and flatter)
  cut('smoothstep(0.05, 0.22, along)', 'smoothstep(0.015, 0.08, along)'); cut('p.y *= 1.0 - 0.8 * hides;', 'p.y *= 1.0 - 0.94 * hides;');
  cut('// it answers the jelly beside it', `#ifdef WADES
      p.xz += b * to * surge * 0.02;
    #endif
    // it answers the jelly beside it`);
  cut('vec3 at = aRoot.xyz + p;', `vec3 at = aRoot.xyz + p;
    if (aPart.w < -0.5 && aPart.w > -2.5) at = aRoot.xyz;      // (the shore's plants hold seed, and break the salt coming up: here is neither)
    #if !defined(FLOATS) && !defined(LAID)
      // what is low lies on the ground under it, not on the plane of the ground at its root
      { float off = texture2D(uLand, onMap(at.xz)).r - texture2D(uLand, onMap(aRoot.xz)).r + dot(aTurn.yz, at.xz - aRoot.xz);
      #ifdef STANDS
        off = min(off, 0.0) * smoothstep(0.35, 0.1, aMat.x);      // (only the foot of what stands: a tip that hangs low is not drawn out to reach the sand)
      #endif
      at.y += clamp(off, -0.08, 0.06) * smoothstep(0.05, 0.015, abs(up)); }
    #endif
    #ifdef FLOATS
      // it stands as tall as the water is deep, and the rest lies along the top of it, up and down with every wave
      float top = seaAt(swellAt(at.xz)), rises = up / max(1e-5, uRest * size * grown); at.y = aRoot.y + (top - aRoot.y) * min(1.0, rises) + size * uRest * max(0.0, rises - 1.0);
      // The jelly is never under it: it parts round it, along the line from it to the eye, and where it has just been, closing behind it. A blade goes whole, with where it
      // is joined on (hub: drawn aside point by point it would stretch), and swings round to lie away from the jelly; no two fronds go quite as far, so the opening has no edge
      float on_ = (dice(seed + 0.67, leaf) - 0.5) * 0.7, a_ = -6.2831853 * (aPart.w + 4.0); vec2 hub = aPart.xy * grown, lies_ = vec2(cos(a_), sin(a_)); turnBy(on_, hub); turnBy(on_, lies_); lies_ = mat2(c, -s, s, c) * lies_; hub *= size * (1.0 + 0.22 * sin(vec2(seed * 41.0, seed * 67.0 + 1.0))); hub = aRoot.xz + mat2(c, -s, s, c) * hub;
      vec3 see = cameraPosition - uJ; vec2 line_ = see.xz * clamp((top - uJ.y) / max(see.y, 0.05), 0.0, 0.6), tail = uWake - uJ.xz; tail *= min(1.0, 0.35 / (length(tail) + 1e-4));
      vec2 off_ = hub - uJ.xz, then = off_ - tail * clamp(dot(off_, tail) / (dot(tail, tail) + 1e-5), 0.0, 1.0); off_ -= line_ * clamp(dot(off_, line_) / (dot(line_, line_) + 1e-5), 0.0, 1.0);
      if (dot(then, then) < dot(off_, off_)) off_ = then;
      float d_ = length(off_), clear = mix(0.13, 0.21, dice(seed + 0.53, leaf)) * smoothstep(0.5, 0.2, uJ.y - top), stands_ = smoothstep(0.02, 0.05, at.y - aRoot.y); off_ /= d_ + 1e-4;
      float round_ = atan(off_.y * lies_.x - off_.x * lies_.y, dot(lies_, off_) + 1e-5); round_ *= 0.8 * smoothstep(clear * 2.2, clear * 0.8, d_) * smoothstep(3.14, 2.6, abs(round_));      // (one that points straight at it stays: it would not know which way to go round)
      at.xz = hub + mat2(cos(round_), sin(round_), -sin(round_), cos(round_)) * (at.xz - hub) + off_ * stands_ * (pow(d_ * d_ * d_ + clear * clear * clear, 0.3333) - d_);
      at.y = mix(at.y, aRoot.y + 0.006, stands_ * smoothstep(0.12, 0.03, d_));      // (what lay right over it goes down to the floor: a stem pushed to both sides of it would run straight across it)
    #endif
    #ifdef LAID
      float over = max(0.0, at.y - seaAt(swellAt(at.xz)) - 0.0012); at.y -= over; at.xz += to * (0.75 + 0.25 * surge) * over * 0.92;
    #endif`);
  cut('vWet = uPosed > 0.5 ? 0.0 : wetAt(aRoot.xz);', 'vTint = mix(mix(vTint, dot(vTint, vec3(0.3, 0.5, 0.2)) * uDusk.rgb, uDusk.a) * uWaken.x, mix(vTint, vec3(dot(vTint, vec3(0.3, 0.5, 0.2))), 0.2) * uWaken.y, woke); vWet = 0.5 * uLives.z;');
  // its own light: hardly any before the dawn; what the swell brings goes up it from the foot; and dew is a glint now and then, from the side it catches the light, until it is brushed off
  cut('vec4(uPosed > 0.5 ? 0.15 : w.r * (1.0 - w.b)', 'vec4(uPosed > 0.5 ? 0.15 : min(1.0, w.r + uLives.x * climb) * (1.0 - w.b)');
  cut('(0.35 + 0.9 * w.r + 0.7 * w.g)', '(0.12 + 0.3 * woke + 0.9 * w.r + uLives.x * (0.25 + 3.0 * climb)) * (abs(aPart.w + 3.0) > 0.5 ? 1.0 : 2.2 * (0.5 + 0.5 * woke) * smoothstep(0.55, 0.0, w.a) * pow(max(0.0, 0.5 + 0.5 * sin(seed * 90.0 + own * 50.0 + uT * 0.5 + dot(normalize(vV.xz), vec2(9.0, 7.0)))), 14.0))');
}
