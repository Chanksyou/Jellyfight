// The Morrowstrand's strandline: what the sea has put down, and the small life in the pools of the black reef.
//
// The jungle gives, the bog takes, the shore keeps, and the sea lets go. It has set down something of each of them here: seeds that floated out of the jungle, black
// chips of the bog's drowned wood, broken plates of the Paleshore's salt, among its own weed and shells. Three lines of it lie along every beach:
//
//   the tideline   where the common waves stop. Small, wet and dark; the sea still has hold of it: weed lifts and swings in each wash, shells roll and settle
//   the wrack      just above where the last of the water gets to, the long wave's too where that comes (coast-swell.js), so above it is safe: a dark band of dried weed that wanders and breaks, full of what else came in
//   the old line   higher still, from some night long ago: bleached, thin, half under the sand
//
// And, once each on a map: a great tree, roots and all, with the sand drifted up against it; the ribs of something far too big, down at the end of the beach; and a loose
// line of small dry bells, all facing the sea. Those are the first soldiers who were sent here. The wind stirs them, and a light goes through them when one comes by.
//
// In the pools: urchins, stars, limpets, chitons, clams, mussels along the cracks and barnacles over the rims. The urchins turn their spines to whoever is near; it all creeps, a very little.
//
// All of it but the bells is one mesh. Each kind is a few shapes (SHAPES) worked out once; a piece is a copy of one, set down on the ground for good (`Drift.bake`), and each frame's
// drawing is a list of the pieces in view, near ones fine and far ones plain (`pick`), so it costs what is seen.
// Costs: 2 draws, at most 13,000 triangles and the bells' 1,800, and nothing allocated a frame.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { CELL, HALF, N, PLAY, noise, rng, smooth } from './jungle-land.js';
import { SHARED, SOFT_EDGE, lit } from './jungle-shader.js';
import { SKY } from './coast-horizon.js';
import { LONG, PERIOD, SWELL } from './coast-swell.js';
import { CLEAR } from './mire-wood.js';
import { upload } from './batch.js';

const TAU = Math.PI * 2, { abs, cos, sin, min, max, hypot, sqrt, exp, PI } = Math, mix = (a, b, k) => a + (b - a) * k;
const REACH = 0.8, WIDE = 4.5;                   // m: the furthest a corner is from its piece's root, and a root from the middle of the map (both are kept as 16-bit numbers)
const FAR = 3.9, NEAR = 1.15, MOST = 13000;      // m: how far off the last small piece is seen, and up to where they are drawn fine; triangles at the most
const STONE = 0, SHELL = 1, WOOD = 2, WEED = 3, MAT = 4, BONE = 5, SALT = 6, FLESH = 7, BIG = 16;   // what a thing is made of, for the shader (BIG: added for what can stand in the camera's way)
const mid = (i) => (i + 0.5) * CELL - HALF;

// --- shapes ----------------------------------------------------------------------------
const O = new Float64Array(9);                   // what a sheet's corner is asked for: x y z, how much of its second colour, how open to the light, how far along (what the sea lifts), how alive, and where on its skin (2)
const ROW = 13;                                  // numbers a corner: x y z, normal (3), then the last six of O, and its skin
class Shape {
  constructor(skin) { this.skin = skin; this.v = []; this.fine = []; this.plain = []; this.n = 0; }
  // rows by rounds: f(u, v, O). round: it closes on itself. by: how many squares the plain one makes a single one of (or null: it is left out of it), or which rows it keeps
  sheet(nu, nv, f, { round = false, skin = this.skin, by = [2, 2] } = {}) {
    const from = this.n, w = nv + 1, P = this.v, at = (i, j) => (from + i * w + j) * ROW, same = (a, b) => abs(P[a] - P[b]) + abs(P[a + 1] - P[b + 1]) + abs(P[a + 2] - P[b + 2]) < 1e-6;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { O.fill(0); O[4] = 1; O[7] = NaN; f(i / nu, j / nv, O, i, j); if (O[7] !== O[7]) { O[7] = j / nv; O[8] = i / nu; } P.push(O[0], O[1], O[2], 0, 0, 0, O[3], O[4], O[5], O[6], O[7], O[8], skin); }
    this.n += (nu + 1) * w;
    const tri = (list, a, b, c, lean) => {
      if (same(a, b) || same(b, c) || same(a, c)) return; list.push(a / ROW, b / ROW, c / ROW); if (!lean) return;
      const ax = P[b] - P[a], ay = P[b + 1] - P[a + 1], az = P[b + 2] - P[a + 2], bx = P[c] - P[a], by_ = P[c + 1] - P[a + 1], bz = P[c + 2] - P[a + 2], x = ay * bz - az * by_, y = az * bx - ax * bz, z = ax * by_ - ay * bx;
      for (const k of [a, b, c]) { P[k + 3] += x; P[k + 4] += y; P[k + 5] += z; }
    };
    const grid = (list, rows, cols, lean) => { for (let i = 1; i < rows.length; i++) for (let j = 1; j < cols.length; j++) { const a = at(rows[i - 1], cols[j - 1]), b = at(rows[i - 1], cols[j]), c = at(rows[i], cols[j - 1]), d = at(rows[i], cols[j]); tri(list, a, c, b, lean); tri(list, b, c, d, lean); } };
    const every = (n, s) => (Array.isArray(s) ? s : [...Array.from({ length: Math.ceil(n / s) }, (_, i) => i * s), n]);
    grid(this.fine, every(nu, 1), every(nv, 1), true); if (by) grid(this.plain, every(nu, by[0]), every(nv, by[1]), false);
    // (its seam and its ends are shaded as one)
    const share = (ks) => { let x = 0, y = 0, z = 0; for (const k of ks) { x += P[k + 3]; y += P[k + 4]; z += P[k + 5]; } for (const k of ks) { P[k + 3] = x; P[k + 4] = y; P[k + 5] = z; } };
    if (round) for (let i = 0; i <= nu; i++) share([at(i, 0), at(i, nv)]);
    for (const i of [0, nu]) if (nv > 1 && same(at(i, 0), at(i, nv >> 1))) share(Array.from({ length: w }, (_, j) => at(i, j)));
    return this;
  }
  // a round limb along [[x, y, z, r]...]. paint(u, O): what it is like there; flat: how much thinner it is one way; rough(u, v): how far its skin stands off a round one
  limb(path, sides, { paint, flat = 1, rough, by = [2, 2], skin, grain = 1 } = {}) {
    const n = path.length, F = []; let S = null, long = 0;
    path.forEach((p, i) => {
      const a = path[max(0, i - 1)], b = path[min(n - 1, i + 1)], T = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); if (i) long += hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]);
      const s = S || (abs(T.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-T.z, 0, T.x)); S = s.clone().addScaledVector(T, -T.dot(s)).normalize(); F.push([S, new THREE.Vector3().crossVectors(T, S), long]);
    });
    return this.sheet(n - 1, sides, (u, v, o, i) => {
      const [x, y, z, r] = path[i], [A, B, l] = F[i], q = r * (rough ? rough(u, v) : 1), c = cos(v * TAU) * q, s = sin(v * TAU) * q * flat;
      o[0] = x + A.x * c + B.x * s; o[1] = y + A.y * c + B.y * s; o[2] = z + A.z * c + B.z * s; o[7] = v * max(1, Math.round(r * TAU * 12 * grain)); o[8] = l * 12 * grain; paint?.(u, o);
    }, { round: true, by, skin });
  }
  // (floor: moved up or down so that its lowest corner is at 0)
  done(floor = false) { const P = this.v; this.wide = 0; let low = 0; if (floor) { low = Infinity; for (let k = 1; k < P.length; k += ROW) low = min(low, P[k]); } for (let k = 0; k < P.length; k += ROW) { const l = hypot(P[k + 3], P[k + 4], P[k + 5]) || 1; P[k + 3] /= l; P[k + 4] /= l; P[k + 5] /= l; P[k + 1] -= low; this.wide = max(this.wide, hypot(P[k], P[k + 2])); } this.v = Float32Array.from(P); return this; }
}

// Each kind: how many builds of it there are, and how one is made (R(a, b): a number between), about 1 long, its foot at y = 0. What lies flat and long is drawn down onto the ground (`drape` in LAID)
const SHAPES = {
  // half a cockle, its ribs spread from where it hinged: on its face, or on its back like a dish
  cockle: [4, SHELL, (S, R, i) => { const up = i % 2, own = R(0, 9); S.sheet(5, 8, (u, v, o) => { const a = (v - 0.5) * 2.7, l = cos(a) ** 0.75, h = 0.34 * sqrt(max(0, 1 - ((u - 0.4) / 0.6) ** 2)) * max(0, cos(a * 1.15)) ** 0.6, chip = u > 0.99 ? 1 - 0.07 * max(0, sin(a * 5 + own)) : 1; o[0] = sin(a) * l * u * chip; o[2] = cos(a) * l * u * chip - 0.5; o[1] = up ? 0.27 - h : h - 0.02; o[3] = 0.5 + 0.5 * sin(u * 9 + own); o[4] = up ? 0.55 + 0.45 * u : 0.75 + 0.25 * u; o[7] = v * 21; o[8] = u * 4; }, { by: [[0, 2, 5], 2] }); }],
  // a whelk on its side, its mouth dark
  whelk: [4, SHELL, (S, R) => { const fat = R(0.25, 0.32), many = R(5, 6.5), end = R(0.12, 0.3); S.sheet(9, 7, (u, v, o) => { const top = min(1, u / 0.6), r = u < 0.6 ? fat * top ** 0.85 * (0.84 + 0.22 * abs(sin(PI * (top * many - v)))) : fat * (1 - (1 - end) * smooth(0.6, 1, u)), d = abs(((v - 0.36 + 1.5) % 1) - 0.5), open = smooth(0.2, 0.04, d) * smooth(0.5, 0.64, u) * smooth(1.01, 0.88, u), q = r * (1 - 0.5 * open); o[0] = cos(v * TAU) * q; o[1] = fat * 0.72 + sin(v * TAU) * q; o[2] = (u - 0.5) * 1.1; o[3] = 0.5 + 0.5 * sin(top * many * TAU); o[4] = 1 - 0.8 * open; o[7] = u * 13; o[8] = v * 2; }, { round: true, by: [[0, 2, 5, 7, 9], 2] }); }],
  razor: [3, SHELL, (S, R, i) => { const half = (side, open) => S.sheet(3, 4, (u, v, o) => { const a = (v - 0.5) * 2.7, z = u - 0.5, x = 0.085 * sin(a) + 0.12 * z * z, y = 0.075 * cos(a) - 0.012, c = cos(open), s = sin(open); o[0] = side * (0.09 + x) * c - z * s * side; o[2] = z * c + (0.09 + x) * s; o[1] = y; o[3] = 0.5 + 0.5 * sin(u * 14 + v * 2); o[7] = 0.25; o[8] = u * 6 + v * 3; }); half(1, R(0.04, 0.2)); if (i) half(-1, R(0.04, 0.3)); }],
  // a paper nautilus: one thin white coil, flat, with a sharp back
  nautilus: [1, SHELL, (S) => { S.sheet(20, 8, (u, v, o) => { const T = 1.32 * TAU, th = T * u, g = exp(0.2 * (th - T)), a = v * TAU, c = cos(a), R = g * (0.31 + 0.31 * c), y = sin(a) * 0.19 * g * (1 - 0.55 * smooth(0.2, 1, c)), wave = 1 + 0.025 * cos(th * 17) * smooth(-0.4, 0.8, c); o[0] = cos(th) * R * wave; o[2] = sin(th) * R * wave; o[1] = 0.15 + y - 0.1 * sin(th) * R; o[3] = 0.4 + 0.4 * c; o[4] = mix(0.55, 1, smooth(-0.9, 0, c)); o[7] = th * 2.7; o[8] = 0; }, { round: true }); }],
  limpet: [3, SHELL, (S, R) => { const tall = R(0.3, 0.46), own = R(0, 9); S.sheet(3, 9, (u, v, o) => { const a = v * TAU, r = 0.5 * u ** 0.85 * (1 + 0.05 * sin(a * 4 + own)); o[0] = cos(a) * r * 0.84; o[2] = sin(a) * r - 0.1 * (1 - u); o[1] = tall * (1 - u) ** 1.1 - 0.06 * u; o[3] = smooth(0.5, 0, u) * 0.8; o[7] = v * 15; o[8] = u * 4; }, { round: true, by: [[0, 3], 3] }); }],
  // an egg case: a dry horn purse with a curl at each corner
  purse: [2, WEED, (S, R) => { S.sheet(4, 4, (u, v, o) => { o[0] = (v - 0.5) * 0.6; o[2] = u - 0.5; o[1] = 0.15 * sqrt(max(0, sin(PI * u) * sin(PI * v))) - 0.01; o[3] = 0.3 * sin(PI * v); o[7] = v * 2 - 1; o[8] = u * 5; }); for (const a of [-1, 1]) for (const b of [-1, 1]) { const k = R(0.4, 1); S.limb([[a * 0.27, 0.02, b * 0.47, 0.035], [a * 0.27, 0.05, b * 0.7, 0.022], [a * mix(0.27, 0.05, k), 0.03, b * 0.9, 0.008]], 3, { by: [2, 1] }); } }],
  cuttle: [2, BONE, (S, R) => { const w = R(0.17, 0.2); S.sheet(6, 6, (u, v, o) => { const a = v * TAU, r = w * max(0, sin(PI * u ** 0.85)) ** 0.7; o[0] = cos(a) * r; o[1] = 0.05 + sin(a) * r * 0.42; o[2] = u - 0.5; o[3] = 0.5 * u; }, { round: true }); }],
  coral: [3, BONE, (S, R) => { const arm = (x, y, z, a, l, r, deep) => { const X = x + cos(a) * l, Z = z + sin(a) * l, Y = max(r, y + R(-0.05, 0.1)); S.limb([[x, y, z, r], [mix(x, X, 0.55), mix(y, Y, 0.5) + 0.02, mix(z, Z, 0.5), r * 0.85], [X, Y, Z, r * 0.62]], 5, { by: [2, 2], paint: (u, o) => { o[3] = u; } }); if (deep) for (const s of [-1, 1]) if (R(0, 1) < 0.85) arm(mix(x, X, 0.8), mix(y, Y, 0.8), mix(z, Z, 0.8), a + s * R(0.45, 0.95), l * R(0.55, 0.85), r * 0.78, deep - 1); }; arm(-0.4, 0.06, 0, 0, 0.42, 0.085, 2); }],
  // a stick the sea has had for years: round at the ends, no bark
  twig: [5, WOOD, (S, R) => { let z = 0; const path = Array.from({ length: 6 }, (_, i) => [z += R(-0.05, 0.05), 0.022, i / 5 - 0.5, 0.034 * (1 - 0.09 * i) * R(0.85, 1.15) * (i === 0 || i === 5 ? 0.55 : 1)]); S.limb(path, 5, { by: [5, 2], paint: (u, o) => { o[3] = u; } }); if (R(0, 1) < 0.7) { const p = path[2], s = R(0, 1) < 0.5 ? -1 : 1; S.limb([[p[0], 0.024, p[2], 0.022], [p[0] + s * 0.07, 0.045, p[2] + 0.09, 0.016], [p[0] + s * 0.12, 0.03, p[2] + 0.2, 0.007]], 4, { by: null }); } }],
  // a seed out of the jungle: heavy, flat and polished, with a pale scar where it hung
  seed: [3, FLESH, (S, R) => { const t = R(0.5, 0.68), w = R(0.8, 1); S.sheet(5, 8, (u, v, o) => { const p = PI * u, a = v * TAU, notch = 1 - 0.2 * exp(-(((v - 0.5) / 0.09) ** 2)) * sin(p); o[0] = cos(a) * sin(p) * 0.5 * notch; o[2] = sin(a) * sin(p) * 0.5 * w * notch; o[1] = 0.2 + cos(p) * 0.5 * t * 0.8; o[3] = smooth(0.12, 0.03, abs(v - 0.5)) * smooth(0.7, 1, sin(p)); }, { round: true, by: [[0, 2, 5], 2] }); }],
  // a chip of the bog's black wood, split along its grain
  bog: [4, WOOD, (S, R) => { S.limb([[0, 0.05, -0.5, R(0.02, 0.07)], [R(-0.03, 0.03), 0.06, -0.3, 0.13], [R(-0.05, 0.05), 0.07, 0.2, R(0.1, 0.15)], [R(-0.05, 0.05), 0.05, 0.5, R(0.01, 0.06)]], 5, { flat: R(0.4, 0.75), by: [3, 1], rough: (u, v) => 1 + 0.25 * sin(v * 17 + u * 5), paint: (u, o) => { o[3] = 0.3; } }); }],
  // a piece of a salt plate: one flat side, edges that have started to melt
  salt: [4, SALT, (S, R) => { const p1 = R(0, 9), p2 = R(0, 9), long = R(0.55, 0.85), tip = R(-0.14, 0.14), K = 11, J = Array.from({ length: K }, () => R(0.78, 1.12)), edge = (j) => J[j % K] * (1 + 0.16 * sin(j * 2.2 + p1)); S.sheet(5, K, (u, v, o, i, j) => { const a = (j % K) / K * TAU + 0.22 * sin(j * 5 + p2) * (j % K ? 1 : 0), k = [0, 0.55, 0.93, 1.02, 0.94, 0.7][i], q = 0.47 * k * edge(j); o[0] = cos(a) * q; o[2] = sin(a) * q * long; o[1] = [0.1, 0.105, 0.085, 0.05, -0.02, -0.06][i] + 0.018 * sin(a * 2 + p1 + k * 4) * k + tip * o[0]; o[3] = i < 3 ? 0.35 : 1; o[4] = [1, 1, 1, 0.8, 0.55, 0.4][i]; }, { round: true, by: [[0, 2, 5], 2] }); }],
  pebble: [6, STONE, (S, R) => { const t = R(0.34, 0.62), w = R(0.68, 0.95), p1 = R(0, 9), p2 = R(0, 9); S.sheet(4, 7, (u, v, o) => { const p = PI * (0.03 + 0.94 * u), a = v * TAU, r = 0.5 * (1 + 0.1 * sin(a * 2 + p1) * sin(p) + 0.07 * sin(a * 3 + p2 + p)); o[0] = cos(a) * sin(p) * r; o[2] = sin(a) * sin(p) * r * w; o[1] = 0.26 * t + cos(p) * r * t; o[3] = 0.5 + 0.5 * sin(p1 + a + p); o[4] = mix(1, 0.6, u); }, { round: true, by: [[0, 1, 3], 2] }); }],
  // --- weed. A strap of kelp, dried in folds; a tuft that forks, with its bladders; and sea-lace
  strap: [6, WEED, (S, R) => { const W = R(0.05, 0.1), p1 = R(0, 9), way = R(-1.6, 1.6), curl = R(2, 5); let a = -way / 2, x = 0, z = -0.45; const C = Array.from({ length: 13 }, () => { const p = [x, z, a]; a += way / 12 + 0.22 * sin(p1 + x * 9 + z * 7); x += sin(a) / 13; z += cos(a) / 13; return p; }); S.sheet(12, 2, (u, v, o, i) => { const [x_, z_, a_] = C[i], s = v * 2 - 1, w = W * max(0.02, sin(PI * min(1, 0.1 + u * 0.92)) ** 0.55) * (1 + 0.25 * sin(u * 21 + p1 + s)), fold = 0.028 * (0.5 + 0.5 * sin(u * curl * TAU + p1)) * smooth(0, 0.15, u); o[0] = x_ + cos(a_) * w * s; o[2] = z_ - sin(a_) * w * s; o[1] = 0.004 + fold + abs(s) * 0.03 * (0.5 + 0.5 * sin(u * 15 + p1 + s * 2)); o[3] = 0.5 + 0.25 * sin(u * 7 + p1); o[4] = 0.75 + 0.25 * min(1, o[1] * 30); o[5] = u; o[7] = s; o[8] = u * 9; }, { by: [3, 1] }); }],
  tuft: [5, WEED, (S, R) => { const go = (x, z, a, l, w, y, deep, along) => { const X = x + cos(a) * l, Z = z + sin(a) * l, Y = R(0.005, 0.07); S.sheet(2, 1, (u, v, o) => { const s = v * 2 - 1, k = w * (1 - 0.25 * u), b = 0.04 * sin(PI * u); o[0] = mix(x, X, u) - sin(a) * (k * s + b); o[2] = mix(z, Z, u) + cos(a) * (k * s + b); o[1] = mix(y, Y, u) + 0.012 * sin(PI * u) + 0.006 * s; o[3] = along + u * 0.25; o[4] = 0.5 + 0.5 * min(1, o[1] * 18); o[5] = along + 0.25 * u; o[7] = s; o[8] = u * 2; }, { by: [2, 1] }); if (deep < 3 && R(0, 1) < 0.5) S.sheet(2, 4, (u, v, o) => { const p = PI * u, q = 0.045; o[0] = X + cos(v * TAU) * sin(p) * q; o[2] = Z + sin(v * TAU) * sin(p) * q; o[1] = Y + 0.02 + cos(p) * q * 0.8; o[3] = 0.9; o[5] = along + 0.25; }, { round: true, by: null }); if (deep) for (const s of [-1, 1]) go(X, Z, a + s * R(0.25, 0.75), l * R(0.7, 1), w * 0.85, Y, deep - 1, along + 0.25); }; for (let i = 0; i < 2; i++) go(-0.35, 0, R(-0.5, 0.5), R(0.22, 0.28), 0.032, 0.01, 2, 0); }],
  // a few stalks that came loose together, and lie nearly the same way
  stalks: [6, WEED, (S, R) => { for (let i = 0; i < 5; i++) { const x0 = R(-0.07, 0.07), z0 = R(-0.5, -0.3), a = R(-0.4, 0.4), bend = R(-1.1, 1.1), l = R(0.35, 0.85), w = R(0.008, 0.02), hue = R(0, 1), p1 = R(0, 9); S.sheet(6, 1, (u, v, o) => { const s = v * 2 - 1, t = u * l, k = w * (1 - 0.75 * u); o[0] = x0 + sin(a) * t + bend * t * t + 0.045 * sin(u * 7 + p1) * u + cos(a) * k * s; o[2] = z0 + cos(a) * t - sin(a) * k * s; o[1] = 0.02 + 0.035 * abs(sin(u * 4 + p1)) * u; o[3] = hue; o[4] = 0.8; o[5] = 0.2 + 0.8 * u; o[7] = s; o[8] = u * 8; }, { by: [2, 1] }); } }],
  lace: [5, WEED, (S, R) => { let a = R(0, TAU), x = 0, z = 0; const turn = R(-2, 2), p1 = R(0, 9), C = Array.from({ length: 19 }, (_, i) => { const p = [x, z, a]; a += turn / 18 + 0.24 * sin(p1 + i * 0.6); x += cos(a) * 0.13; z += sin(a) * 0.13; return p; }), mx = C.reduce((s, p) => s + p[0], 0) / 19, mz = C.reduce((s, p) => s + p[1], 0) / 19, w = R(0.012, 0.02); S.sheet(18, 1, (u, v, o, i) => { const [x_, z_, a_] = C[i], s = v * 2 - 1; o[0] = x_ - mx - sin(a_) * w * s; o[2] = z_ - mz + cos(a_) * w * s; o[1] = 0.006 + 0.022 * (0.5 + 0.5 * sin(u * 23 + turn * 9)) + 0.004 * s; o[3] = u; o[4] = 0.75; o[5] = 0.3 + 0.7 * u; o[7] = s; o[8] = u * 20; }, { by: [2, 1] }); }],
  // --- the pools
  // a crust of barnacles: little craters, crowded
  barnacles: [4, BONE, (S, R) => { const all = []; for (let t = 0; t < 90 && all.length < 8; t++) { const a = R(0, TAU), d = 0.42 * sqrt(R(0, 1)), r = R(0.08, 0.16), x = cos(a) * d, z = sin(a) * d; if (all.every((p) => hypot(p[0] - x, p[1] - z) > (p[2] + r) * 0.86)) all.push([x, z, r, R(0.7, 1.3)]); } for (const [x, z, r, h] of all) S.sheet(3, 5, (u, v, o, i) => { const k = [1, 0.52, 0.4, 0][i], a = v * TAU + r * 50; o[0] = x + cos(a) * r * k * (1 + 0.1 * (i === 0) * sin(a * 3)); o[2] = z + sin(a) * r * k; o[1] = [-0.05, r * h, r * h * 0.92, r * h * 0.4][i]; o[3] = [0.1, 0.9, 0.3, 0][i]; o[4] = [0.55, 1.05, 0.5, 0.08][i]; }, { round: true, by: [[0, 1, 3], 3] }); }],
  // a bed of mussels, packed on their points
  mussels: [4, FLESH, (S, R) => { const all = []; for (let t = 0; t < 120 && all.length < 6; t++) { const x = R(-0.42, 0.42), z = R(-0.3, 0.3); if (all.every((p) => hypot(p[0] - x, (p[1] - z) * 1.2) > 0.2)) all.push([x, z]); } for (const [x, z] of all) { const yaw = R(-0.7, 0.7) + (R(0, 1) < 0.5 ? PI : 0), up = R(0.3, 0.85), l = R(0.24, 0.36), c = cos(yaw), s = sin(yaw), pale = R(0, 0.5); S.sheet(4, 6, (u, v, o) => { const a = v * TAU, r = l * 0.33 * max(0, sin(PI * min(1, 0.08 + 0.9 * u ** 1.25))) ** 0.7, X = cos(a) * r * 0.75, Y = sin(a) * r, k = u * l - 0.05, q = k * cos(up) - Y * sin(up); o[1] = k * sin(up) + Y * cos(up) + 0.02; o[0] = x + X * c - q * s; o[2] = z + X * s + q * c; o[3] = pale * smooth(0.4, 0, u) + 0.25 * smooth(0.6, 1, u); o[4] = smooth(-0.02, 0.2, o[1]) * 0.75 + 0.25; o[7] = u * 7; }, { round: true, by: [2, 2] }); } }],
  urchin: [3, FLESH, (S, R) => { S.sheet(3, 8, (u, v, o) => { const p = u * 1.75, a = v * TAU; o[0] = cos(a) * sin(p) * 0.27; o[2] = sin(a) * sin(p) * 0.27; o[1] = 0.1 + cos(p) * 0.2; o[4] = 0.35 + 0.35 * cos(p); o[6] = 0.12; }, { round: true, by: [[0, 1, 3], 2] }); for (let i = 0; i < 44; i++) { const h = 1 - 1.02 * (i + 0.5) / 44, a = i * 2.39996, r = sqrt(1 - h * h), l = R(0.2, 0.32) * (0.75 + 0.25 * r), x = cos(a) * r, z = sin(a) * r, k = 0.02; S.sheet(1, 1, (u, v, o) => { const s = (v * 2 - 1) * k * (1 - u); o[0] = x * (0.25 + l * u) - sin(a) * s; o[2] = z * (0.25 + l * u) + cos(a) * s; o[1] = 0.1 + h * (0.18 + l * u) + 0.03 * u; o[3] = 0.25 + 0.75 * u; o[4] = 0.45 + 0.55 * u; o[6] = 0.12 + 0.88 * u; }, { by: i % 2 ? null : [1, 1] }); } }],
  // a star, no two of its arms bent alike
  star: [4, FLESH, (S, R) => { const bend = Array.from({ length: 5 }, () => R(-0.5, 0.5)), long = Array.from({ length: 5 }, () => R(0.85, 1.05)); bend.push(bend[0]); long.push(long[0]); S.sheet(5, 20, (u, v, o) => { const q = v * 5, arm = Math.round(q), off = abs(q - arm) * 2, r = 0.5 * u * mix(long[arm % 5], 0.29, off ** 0.55), a = v * TAU + (1 - off) * bend[arm % 5] * u * u; o[0] = cos(a) * r; o[2] = sin(a) * r; o[1] = 0.1 * (1 - 0.62 * u) * (1 - 0.45 * off * off) * (u > 0.99 ? 0 : 1) - 0.012; o[3] = (1 - off) * 0.7 * (1 - u * 0.4); o[4] = 0.7 + 0.3 * (1 - off); o[6] = 0.12 + 0.6 * u * u; o[7] = o[0] * 26; o[8] = o[2] * 26; }, { round: true, by: [[0, 2, 4, 5], 2] }); }],
  chiton: [2, SHELL, (S, R) => { const w = R(0.24, 0.3); S.sheet(7, 6, (u, v, o) => { const a = (v - 0.5) * PI, r = w * max(0, sin(PI * u)) ** 0.5; o[0] = sin(a) * r; o[1] = cos(a) * r * 0.62 - 0.02; o[2] = u - 0.5; o[3] = smooth(0.35, 0.5, abs(v - 0.5)); o[7] = 0; o[8] = u * 7.5; }, { by: [[0, 2, 5, 7], 2] }); }],
  clam: [2, SHELL, (S, R) => { const fat = R(0.24, 0.32), lean = R(-0.3, 0.3); S.sheet(8, 10, (u, v, o) => { const p = PI * u, a = v * TAU, x = cos(a) * sin(p) * 0.5, z = sin(a) * sin(p) * 0.42, beak = exp(-(((z + 0.26) / 0.16) ** 2) - (x / 0.22) ** 2); o[0] = x + z * lean * 0.3; o[2] = z * (1 - 0.1 * beak); o[1] = 0.16 + cos(p) * fat * (0.75 + 0.5 * beak); o[3] = 0.5 + 0.5 * sin(hypot(x, z + 0.3) * 26); o[4] = 1 - 0.7 * exp(-(((u - 0.5) / 0.05) ** 2)); o[7] = 0.25; o[8] = hypot(x, z + 0.3) * 9; }, { round: true }); }],
};
// how each is set down: how big (m), whether it is drawn down onto the ground, how deep in it (in its own size), which rolls, and its colours in look.css
const LAID = {
  cockle: { size: [0.013, 0.031], sink: 0.05, look: 'shell' }, whelk: { size: [0.016, 0.036], sink: 0.02, roll: 0.24, look: 'shell' }, razor: { size: [0.034, 0.058], sink: 0.01, look: 'shell' }, nautilus: { size: [0.05, 0.062], sink: 0.05, look: 'paper' }, limpet: { size: [0.009, 0.019], sink: 0.05, look: 'shell' },
  purse: { size: [0.022, 0.034], drape: true, sink: 0, look: 'horn' }, cuttle: { size: [0.034, 0.062], sink: 0.02, look: 'chalk' }, coral: { size: [0.022, 0.045], sink: 0.03, look: 'chalk' }, twig: { size: [0.05, 0.16], drape: true, sink: 0.004, look: 'wood' }, seed: { size: [0.013, 0.026], sink: 0.05, roll: 0.2, look: 'seed' }, bog: { size: [0.02, 0.055], sink: 0.02, look: 'bog' }, salt: { size: [0.034, 0.078], sink: 0.035, look: 'salt' }, pebble: { size: [0.007, 0.03], sink: 0.06, look: 'stone' },
  strap: { size: [0.05, 0.135], drape: true, sink: 0, look: 'weed' }, tuft: { size: [0.05, 0.105], drape: true, sink: 0, look: 'weed' }, stalks: { size: [0.05, 0.125], drape: true, sink: 0, look: 'weed' }, lace: { size: [0.055, 0.12], drape: true, sink: 0, look: 'weed' },
  barnacles: { size: [0.028, 0.056], sink: 0.02, look: 'barnacle' }, mussels: { size: [0.046, 0.082], sink: 0.03, look: 'mussel' }, urchin: { size: [0.026, 0.046], sink: 0.02, look: 'urchin' }, star: { size: [0.032, 0.058], sink: 0, look: 'star' }, chiton: { size: [0.014, 0.024], sink: 0, look: 'stone' }, clam: { size: [0.024, 0.04], sink: 0.12, look: 'shell' },
};
const COLOURS = { shell: '#b8ab9e #8f8078 #a3a1a6 #c6bbb0 #77695f', paper: '#a6a7a8 #8f9294', horn: '#3a3029 #54463a', chalk: '#b3ab9f #9a9186', wood: '#8d857b #a1978a #6a6158', seed: '#2f2a22 #38403a #4b3d31', bog: '#1b1815 #2b2520', salt: '#7d8391 #989da8', stone: '#3b3e47 #54504f #6d6660 #8d857b #a59c91', weed: '#5a4733 #5c5140 #6c604b #45422f #4c4f36', pale: '#8f8472 #7b7160 #a09581', barnacle: '#a5a29c #bdb8b0', mussel: '#2a3447 #40536c #768393', urchin: '#333c55 #465266 #5c6a7e', star: '#7390a8 #a3978a #86a0a0 #b3a596', husk: '#8f949a #7c8188', bone: '#a79e8f #8a8173', sand: '#a2988c #8f867c' };

// --- the lines ---------------------------------------------------------------------------
// where a map of the ground (F, a number a square) goes through 0: lines of points, each line going one way
function contour(F) {
  const links = new Map(), join = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { const l = links.get(p); if (l) l.push(q); else links.set(p, [q]); } }, cut = (a, b) => F[a] > 0 !== F[b] > 0;
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {      // (an edge's number: its square's, doubled, and one more if it goes down the map)
    const k = j * N + i, s = F[k] > 0; if (s === F[k + 1] > 0 && s === F[k + N] > 0 && s === F[k + N + 1] > 0) continue; const e = []; if (cut(k, k + 1)) e.push(k * 2); if (cut(k, k + N)) e.push(k * 2 + 1); if (cut(k + 1, k + N + 1)) e.push((k + 1) * 2 + 1); if (cut(k + N, k + N + 1)) e.push((k + N) * 2); if (e.length > 1) join(e[0], e[1]); if (e.length > 3) join(e[2], e[3]);
  }
  const seen = new Set(), at = (e) => { const a = e >> 1, b = a + (e & 1 ? N : 1), t = F[a] / (F[a] - F[b]), x = mid(a % N), z = mid((a / N) | 0); return e & 1 ? [x, z + t * CELL] : [x + t * CELL, z]; }, out = [];
  const follow = (e) => { const line = []; while (e !== undefined && !seen.has(e)) { seen.add(e); line.push(at(e)); e = links.get(e).find((q) => !seen.has(q)); } if (line.length > 3) out.push(line); };
  for (const [e, l] of links) if (l.length === 1) follow(e); for (const e of links.keys()) follow(e);
  for (const l of out) for (let go = 0; go < 2; go++) for (let i = 1; i < l.length - 1; i++) for (const c of [0, 1]) l[i][c] = (l[i - 1][c] + 2 * l[i][c] + l[i + 1][c]) / 4;
  return out;
}

// --- setting it down -----------------------------------------------------------------------
class Drift {
  constructor(ctx) {
    const R = this.random = rng(ctx.seed * 173 + 71), { land, swell } = ctx; Object.assign(this, { name: 'wrack', ctx, land, laid: [], big: [], solids: [], casts: [] });
    this.R = (a, b) => a + (b - a) * R(); this.pick1 = (l) => l[(R() * l.length) | 0];
    this.reach = this.waves(swell); this.safe = (x, z) => max(swell.tall(x, z) + 0.012, this.reach(x, z) + 0.007);      // (above this no wave comes, m)
    this.colours = Object.fromEntries(Object.entries(COLOURS).map(([k, d]) => [k, LOOK.list('coast-wrack-' + k, d.split(' ')).map((c) => new THREE.Color(c).convertSRGBToLinear())]));
    this.much = LOOK.nums('coast-wrack-much', [1, 1, 1, 1, 1]);       // the tideline, the wrack, the old line, the stones, the pools
    this.shapes = Object.fromEntries(Object.entries(SHAPES).map(([k, [many, skin, make]]) => [k, Array.from({ length: many }, (_, i) => { const S = new Shape(skin); make(S, this.R, i); return S.done(true); })]));
    this.greatThings(); this.strand(); this.stones(); this.pools(); this.husk();
    this.laid.sort((a, b) => !!a.raw - !!b.raw); this.bake(); this.bells();      // (small pieces first: it bakes about a tenth quicker)
  }
  // how high the long wave comes on the beach near (x, z), m: next to nothing where it never gets to, up the creeks. (Its own map stops at the edge of its reach; this carries that on up the beach)
  waves(swell) {
    const n = 90, w = 2 * HALF / n, q = 3; let S = new Float32Array(n * n); for (let k = 0; k < S.length; k++) S[k] = swell.longShare((k % n + 0.5) * w - HALF, (((k / n) | 0) + 0.5) * w - HALF);
    const pass = (step, f) => { const was = S; S = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = 0; for (let d = -q; d <= q; d++) { const c = max(0, min(n - 1, (step ? j : i) + d)); v = f(v, was[step ? c * n + i : j * n + c]); } S[j * n + i] = v; } };
    for (const s of [0, 1]) pass(s, max); for (const s of [0, 1]) pass(s, (a, b) => a + b / (2 * q + 1)); const done = S;
    return (x, z) => { const X = max(0, min(n - 1.001, (x + HALF) / w - 0.5)), Z = max(0, min(n - 1.001, (z + HALF) / w - 0.5)), i = X | 0, j = Z | 0, k = j * n + i; return LONG.high * mix(mix(done[k], done[k + 1], X - i), mix(done[k + n], done[k + n + 1], X - i), Z - j); };
  }
  // how the ground lies under something r wide: which way is up from it, and how far it falls away from flat there (m)
  seat(x, z, r) {
    const { at } = this.land, y = at(x, z), nx = (at(x - r, z) - at(x + r, z)) / (2 * r), nz = (at(x, z - r) - at(x, z + r)) / (2 * r); let gap = 0;
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, X = cos(a) * r, Z = sin(a) * r; gap = max(gap, y - nx * X - nz * Z - at(x + X, z + Z)); }
    const l = hypot(nx, 1, nz); return { nx: nx / l, ny: 1 / l, nz: nz / l, gap };
  }
  // one piece of `kind` at (x, z). Gives back null where the ground is too rough for it
  put(kind, x, z, more = {}) {
    const L = LAID[kind], { R } = this, { size = mix(...L.size, R(0, 1) ** 1.8), look = L.look, rough = 0.35, ...rest } = more, S = this.pick1(this.shapes[kind]), r = S.wide * size, list = this.colours[look], seat = L.drape ? null : this.seat(x, z, max(0.004, r * 0.8)); if (seat && seat.gap > r * rough) return null;
    const p = { kind, S, x, z, y: this.land.at(x, z), r, size, seat, turn: R(0, TAU), sink: L.sink, drape: L.drape, roll: (L.roll || 0) * size, a: this.pick1(list), b: this.pick1(list), bright: R(0.8, 1.15), own: R(0, 1), wet: 0, ...rest }; this.laid.push(p); return p;
  }
  // something made where it lies, its corners measured from (x, y, z)
  raw(kind, S, x, y, z, look, more) { const list = this.colours[look]; S.done(); this.laid.push({ kind, S, x, y, z, r: S.wide, size: 1, turn: 0, sink: 0, a: list[0], b: list[list.length - 1], bright: 1, own: this.R(0, 1), wet: 0, roll: 0, raw: true, ...more }); }

  strand() {
    const { land, ctx: { swell, taken, here, seed, start }, R, much } = this, { at } = land, wander = noise(rng(seed * 31 + 9)), thick = noise(rng(seed * 31 + 10)), lines = this.lines = {}, T = { x: 0, z: 0 };
    // (`up`: how high each lies over 0 or over the common waves' reach, and how far it strays from there, m of height)
    const ROWS = {
      tide: { up: (tall) => tall + 0.004, stray: 0.003, wide: [0.012, 0.035], each: 17 * much[0], many: { strap: 3, tuft: 3, lace: 5, cockle: 3, whelk: 3, limpet: 2, razor: 1, pebble: 6, seed: 0.6, coral: 0.8, bog: 1 } },
      wrack: { up: (tall, reach) => max(tall + 0.012, reach + 0.007), stray: 0.006, wide: [0.035, 0.085], each: 34 * much[1], many: { strap: 5, tuft: 7, lace: 5, twig: 7, cockle: 5, whelk: 3, razor: 2, limpet: 2, purse: 1.4, cuttle: 0.8, coral: 1.5, seed: 1.9, bog: 4, pebble: 2 } },
      old: { up: (tall, reach) => max(tall + 0.036, reach + 0.046), stray: 0.017, wide: [0.015, 0.045], each: 11 * much[2], many: { twig: 5, lace: 3, strap: 3, tuft: 1.5, cockle: 3, whelk: 1.5, razor: 1, cuttle: 0.5, coral: 0.7, seed: 0.5, bog: 1 } },
    };
    const tall = Float32Array.from(land.H, (h, k) => (h < 0 || h > 0.2 ? 0 : swell.tall(mid(k % N), mid((k / N) | 0))));
    const reach = Float32Array.from(tall, (t, k) => (t ? this.reach(mid(k % N), mid((k / N) | 0)) : 0));
    for (const [name, row] of Object.entries(ROWS)) {
      const F = new Float32Array(N * N); for (let k = 0; k < F.length; k++) { const h = land.H[k]; F[k] = h - 0.2; if (h < 0 || h > 0.2) continue; F[k] = h - row.up(tall[k], reach[k]); if (abs(F[k]) > row.stray * 4.2) continue; const x = mid(k % N), z = mid((k / N) | 0); F[k] -= row.stray * (1 + wander(x / 0.34 + (name === 'old' ? 60 : 0), z / 0.34) * 1.5 + 0.6 * wander(x / 0.13 + 5, z / 0.13)); }
      // (on sand, in play, off the wet flat in the middle, and nowhere too steep for a thing to stay)
      const good = (x, z) => max(abs(x), abs(z)) < PLAY + 0.12 && land.shore(x, z) < 1.45 && max(land.rockAt[0](x, z), land.rockAt[1](x, z), land.rockAt[2](x, z)) < 0.35 && land.slope(x, z) < 0.66 && !land.sinks.some((p) => hypot(p.x - x, p.z - z) < p.r * 1.25) && !this.big.some((b) => b.spots.some((p) => hypot(p.x - x, p.z - z) < p.r * 0.8)) && hypot(x, z) > 0.8;
      const kept = lines[name] = []; for (const line of contour(F)) { let run = []; for (const p of [...line, null]) { if (p && good(...p)) run.push(p); else { if (run.length > (name === 'tide' ? 4 : 7)) kept.push(run); run = []; } } }
      const kinds = Object.entries(row.many);
      for (const line of kept) {
        const far = [0]; for (let i = 1; i < line.length; i++) far.push(far[i - 1] + hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); const long = far[far.length - 1]; let i = 0;
        const on = (s) => { while (i > 0 && far[i] > s) i--; while (i < line.length - 2 && far[i + 1] < s) i++; const f = (s - far[i]) / (far[i + 1] - far[i] || 1), a = line[max(0, i - 1)], b = line[i], c = line[i + 1], d = line[min(line.length - 1, i + 2)]; T.x = mix(b[0], c[0], f); T.z = mix(b[1], c[1], f); const u = mix(c[0] - a[0], d[0] - b[0], f), w = mix(c[1] - a[1], d[1] - b[1], f), l = hypot(u, w) || 1; T.u = u / l; T.w = w / l; if (at(T.x - T.w * 0.04, T.z + T.u * 0.04) < at(T.x + T.w * 0.04, T.z - T.u * 0.04)) { T.u = -T.u; T.w = -T.w; } return T; };      // (which way it goes on: uphill is always to its right, (-w, u))
        // how much lies here, 0..1: it comes in heaps, with gaps of bare sand between; where a trail crosses it there is next to nothing, and little round the start; and the open beach has the most
        const load = (x, z, s) => smooth(-0.36, 0.0, thick(x / 0.21 + (name === 'old' ? 90 : 20), z / 0.21) - (name === 'old' ? 0.46 : 0.28) * smooth(1.7, 0.8, hypot(start.x - x, start.z - z))) * smooth(-0.3, 0.3, thick(x / 0.52 + (name === 'old' ? 40 : 0), z / 0.52) + (name === 'old' ? -0.2 : 0.06) + 1.2 * min(0.02, swell.tall(x, z)) / 0.02 * 0.12) * smooth(0, name === 'tide' ? 0.06 : 0.26, min(s, long - s)) * smooth(0.08, 0.24, here(x, z).road);
        // the weed itself, matted: a low band, thick in its middle, that comes apart at its edges
        if (name !== 'tide') for (let s0 = 0, S = 0.3; s0 < long - 0.03; s0 += S) {
          const o = { ...on(min(long, s0 + S / 2)) }, y0 = at(o.x, o.z), l = min(S, long - s0), nu = max(2, Math.ceil(l / 0.035)), M = new Shape(MAT), old = name === 'old'; let most = 0;
          // (it lies in lumps, each edge of it goes its own way, and it does not go up a bank)
          M.sheet(nu, 6, (u, v, q) => {
            const s = s0 + u * l, { x, z, u: a, w } = on(s), across = v * 2 - 1, side = across < 0 ? 40 : 0, m = load(x, z, s) * (old ? 0.7 : 1) * max(0.25, min(1.15, 0.72 + 1.1 * thick(x / 0.13 + 9, z / 0.13))), W = mix(...row.wide, m) * 1.35 * (1 + 0.75 * wander(x / 0.12 + 20 + side, z / 0.12)), y1 = at(x, z); let e = across * W + 0.03 * wander(x / 0.2 + 70, z / 0.2);
            for (let g = 0; g < 12 && abs(at(x - w * e, z + a * e) - y1) > 0.02; g++) e *= 0.88; const X = x - w * e, Z = z + a * e, hump = 1 - across * across, heap = max(0, 0.5 + 1.2 * wander(X / 0.055, Z / 0.055)); most = max(most, m);
            q[0] = X - o.x; q[2] = Z - o.z; q[1] = at(X, Z) - y0 - 0.0015 + hump * (0.003 + (old ? 0.004 : 0.013) * m * heap); q[4] = mix(0.7, 1, min(1, hump * (0.4 + heap))); q[6] = m * hump ** 0.6; q[3] = 0.5 + 0.9 * wander(x / 0.16 + 3, z / 0.16 + across); q[7] = s / 0.17; q[8] = e / 0.17 + (old ? 0.4 : 0);      // (uphill)
          }, { by: [2, 2] });
          if (most > 0.12) this.raw('mat', M, o.x, y0, o.z, name === 'old' ? 'pale' : 'weed', { keep: true, line: name });
        }
        if (name !== 'tide') for (let s = -0.08; s < long + 0.08; s += R(0.025, 0.09)) {
          const { x: X, z: Z, u, w } = on(s), m = load(X, Z, min(long - 0.05, max(0.05, s))), side = R(0, 1) < 0.5 ? -1 : 1, off = side * mix(...row.wide, m) * R(0.35, 1.15), x = X - w * off, z = Z + u * off, kind = R(0, 1) < 0.62 ? 'stalks' : R(0, 1) < 0.6 ? 'lace' : 'strap';
          if ((s > 0 && s < long && m < 0.04) || taken(x, z, 0.02) || !good(x, z) || here(x, z).road < 0.16) continue; this.put(kind, x, z, { line: name, look: name === 'old' ? 'pale' : 'weed', turn: Math.atan2(u, w) + (R(0, 1) < 0.5 ? PI : 0) + R(-0.75, 0.75), still: true });
        }
        // and what lies in it. Like comes in with like, so what there is most of changes as you go along it
        for (let s = R(0, 0.03); s < long; s += R(0.3, 1.7) / row.each) {
          const { x: X, z: Z, u, w } = on(s), m = load(X, Z, s); if (R(0, 1) > 0.08 + 0.92 * m) continue;
          let sum = 0; const pull = kinds.map(([k, n], q) => (sum += n * (0.25 + 1.5 * max(0, 0.5 + 1.3 * wander(X / 0.4 + q * 7.7, Z / 0.4 - q * 3.1))))), roll = R(0, sum), kind = kinds[pull.findIndex((p) => p >= roll)][0], stray = R(0, 1) < 0.16 ? 2.6 : 1, off = (R(-1, 1) + R(-1, 1)) * 0.5 * mix(...row.wide, m) * 1.15 * stray, x = X - w * off, z = Z + u * off;
          if (taken(x, z, 0.02) || !good(x, z) || (here(x, z).road < 0.13 && R(0, 1) < 0.8)) continue;
          const lift = name === 'wrack' && !LAID[kind].drape ? -0.004 * m * max(0, 1 - abs(off) / 0.06) : 0;      // (it lies on the weed there, or half in it)
          this.put(kind, x, z, { line: name, up: -lift, turn: LAID[kind].drape && kind !== 'tuft' ? Math.atan2(u, w) + R(-0.8, 0.8) : R(0, TAU), look: name === 'old' && LAID[kind].look === 'weed' ? 'pale' : LAID[kind].look, sink: LAID[kind].sink + (name === 'old' && !LAID[kind].drape ? R(0.04, 0.12) : 0), size: name === 'tide' ? mix(...LAID[kind].size, R(0, 1) ** 2.4 * 0.75) : undefined, bright: R(0.8, 1.15) * (name === 'old' ? 1.12 : 1), roll: name === 'tide' ? undefined : 0, still: name !== 'tide' });
        }
      }
    }
    // what there are only a few of: broken plates of the Paleshore's salt, and the paper nautilus, whole
    const wrack = lines.wrack.flat().filter(([x, z]) => !taken(x, z, 0.06) && here(x, z).road > 0.22 && land.slope(x, z) < 0.4), shelf = land.shelf, few = (n, kind, from, more) => { for (let t = 0, k = 0; t < 60 && k < n && from.length; t++) { const [x, z] = this.pick1(from), X = x + R(-0.03, 0.03), Z = z + R(-0.03, 0.03); if (!this.laid.some((p) => p.kind === kind && hypot(p.x - X, p.z - Z) < 0.5) && this.put(kind, X, Z, more)) k++; } };
    few(4, 'salt', wrack.slice().sort((a, b) => hypot(a[0] - shelf.x, a[1] - shelf.z) - hypot(b[0] - shelf.x, b[1] - shelf.z)).slice(0, (wrack.length * 0.6) | 0), { line: 'wrack', rough: 0.6 }); few(3, 'nautilus', wrack, { line: 'wrack' }); few(5, 'seed', wrack, { line: 'wrack', size: R(0.022, 0.028) }); few(6, 'bog', wrack, { line: 'wrack' });
  }

  // small loose stones: they gather along the foot of the rocks, in the bends of the creeks and in hollows, the big ones in the middle
  stones() {
    const { land, ctx: { taken, here }, R } = this, { at } = land, rock = (x, z) => max(land.rockAt[0](x, z), land.rockAt[1](x, z)), beds = []; let left = 26 * this.much[3];
    for (let t = 0; t < 2600 && left > 0; t++) {
      const x = R(-1, 1) * PLAY, z = R(-1, 1) * PLAY, y = at(x, z); if (y > 0.3 || y < -0.09 || rock(x, z) > 0.3 || land.slope(x, z) > 0.4 || hypot(x, z) < 1 || here(x, z).road < 0.3 || taken(x, z, 0.12) || beds.some((b) => hypot(b.x - x, b.z - z) < 0.42)) continue;
      const foot = max(rock(x + 0.12, z), rock(x - 0.12, z), rock(x, z + 0.12), rock(x, z - 0.12)) > 0.45, gut = land.gutAt(x, z), bend = abs(gut) < 0.05, low = (at(x + 0.15, z) + at(x - 0.15, z) + at(x, z + 0.15) + at(x, z - 0.15)) / 4 - y > 0.012; if (!foot && !(bend && R(0, 1) < 0.35) && !low) continue;
      beds.push({ x, z }); left--; const n = R(7, 22) | 0, wide = R(0.05, 0.13), long = R(0, TAU), dark = R(0, 1);
      for (let i = 0; i < n; i++) { const d = sqrt(R(0, 1)) * wide, a = R(0, TAU), X = x + cos(a) * d * 1.5 * abs(cos(a - long)) + cos(a) * d * 0.5, Z = z + sin(a) * d; if (taken(X, Z, 0.01) || here(X, Z).road < 0.2) continue; const l = this.colours.stone; this.put('pebble', X, Z, { size: mix(0.007, 0.034, (1 - d / wide) ** 1.2 * R(0.35, 1)), a: l[min(4, (R(0, 1) * 2.4 + dark * 2.6) | 0)], bed: true }); }
    }
  }

  // the reef: crowded round the edges of its pools and along its cracks, bare between
  pools() {
    const { land, ctx: { taken }, R } = this, { at, reef } = land, k = this.much[4], place = land.places.find((p) => p.kind === 'pools'), wet = { wet: 1, keep: false }, on = (kind, x, z, more) => (max(abs(x), abs(z)) < PLAY + 0.2 && !taken(x, z, 0.02) && land.rockAt[0](x, z) > 0.5 ? this.put(kind, x, z, { rough: 0.5, reef: true, ...more }) : null);
    for (const { pool } of reef) {
      if (!pool) continue; const { x, z, r, y } = pool, edge = (a) => { let q = 0.5; while (q < 1.6 && at(x + cos(a) * r * q, z + sin(a) * r * q) < y) q += 0.04; return q; }, side = R(0, TAU), to = (a, q) => [x + cos(a) * r * q, z + sin(a) * r * q];
      for (let i = 0, n = 11 * k; i < n; i++) { const a = side + (R(-1, 1) + R(-1, 1)) * 1.3; on('barnacles', ...to(a, edge(a) + R(0.02, 0.36))); }
      for (let i = 0, n = 5 * k, a0 = side + R(1.5, 4.5); i < n; i++) { const a = a0 + i * 0.32 + R(-0.1, 0.1); on('mussels', ...to(a, edge(a) + R(-0.12, 0.1)), { turn: PI / 2 - a + R(-0.4, 0.4), wet: 0.7 }); }
      for (let i = 0, n = 7 * k; i < n; i++) { const a = R(0, TAU); on('limpet', ...to(a, edge(a) + R(-0.1, 0.4)), { look: 'barnacle', bright: R(0.55, 0.9) }); }
      for (let i = 0, n = 2 * k; i < n; i++) { const a = R(0, TAU); on('chiton', ...to(a, edge(a) + R(-0.25, 0.12)), wet); }
      const den = R(0, TAU); for (let i = 0, n = R(4, 9) * k; i < n; i++) { const a = den + R(-1.1, 1.1); on('urchin', ...to(a, edge(a) * R(0.45, 0.92)), wet); }
      for (let i = 0, n = R(1, 3.6) * k; i < n; i++) { const a = R(0, TAU); on('star', ...to(a, edge(a) * R(0.35, 1.05)), wet); }
      if (R(0, 1) < 0.6) { const a = R(0, TAU); on('clam', ...to(a, R(0.2, 0.6)), wet); }
      for (let i = 0; i < 9; i++) { const a = R(0, TAU); on(R(0, 1) < 0.75 ? 'pebble' : 'cockle', ...to(a, R(0, 0.5)), { ...wet, size: R(0.007, 0.018) }); }
    }
    // along the cracks and the seaward flanks between the blocks
    for (let t = 0, beds = 48 * k; t < 2600 && beds > 0; t++) {
      const a = R(0, TAU), d = sqrt(R(0, 1)) * place.r * 1.05, x = place.x + cos(a) * d, z = place.z + sin(a) * d, y = at(x, z); if (y < -0.03 || y > 0.15 || land.level(x, z) > 0.01) continue;
      const e = 0.07, bank = (at(x + e, z) + at(x - e, z) + at(x, z + e) + at(x, z - e)) / 4 - y, s = land.slope(x, z); if (bank < 0.008 && s < 0.55) continue;
      const kind = y < 0.085 ? (R(0, 1) < 0.62 ? 'mussels' : 'barnacles') : R(0, 1) < 0.8 ? 'barnacles' : 'limpet', down = Math.atan2(at(x, z + 0.03) - at(x, z - 0.03), at(x + 0.03, z) - at(x - 0.03, z)); beds--;
      for (let i = 0, n = R(1, 3.6); i < n; i++) on(kind, x - sin(down) * (i * 0.05 + R(-0.01, 0.01)), z + cos(down) * (i * 0.05 + R(-0.01, 0.01)), { turn: -down + PI / 2 + R(-0.3, 0.3), wet: 0.4 });
    }
  }

  // --- the few great things ----------------------------------------------------------------
  // the best of many places for something: `points` along it, each [x, z, r], all of them on open sand
  find(tries, from, along, { low = 0.02, high = 0.24, road = 0.34, apart = 0.4, score = () => 0 }) {
    const { land, ctx: { taken, here, start }, R } = this; let best = null, top = -1e9;
    for (let t = 0; t < (best ? tries : tries * 4); t++) {      // (where there is hardly room for it, it looks for longer)
      const p = from(), y0 = land.at(p.x, p.z); if (y0 < low - 0.04 || y0 > high + 0.04) continue; const pts = along(p); if (!pts.every(([x, z, r]) => { const y = land.at(x, z), S = here(x, z); return max(abs(x), abs(z)) < PLAY - 0.08 && y > low && y < high && hypot(x, z) > 1.02 + r && S.road > road + r && !taken(x, z, r) && land.slope(x, z) < 0.5 && S.calm > 0.9 && max(S.black, S.stone, S.salt) < 0.25 && hypot(start.x - x, start.z - z) > 0.8 && !land.sinks.some((q) => hypot(q.x - x, q.z - z) < q.r * 1.2 + r + 0.16) && !this.big.some((b) => b.spots.some((q) => hypot(q.x - x, q.z - z) < q.r + r + apart)); })) continue;
      const s = score(p, pts) + R(0, 0.25); if (s > top) { top = s; best = { ...p, pts }; }
    }
    return best;
  }
  // sand drifted up here, a hand high at the most: the land itself is raised, before the ground, the shade and the sea are made of it; and so is what the ground is drawn from (coast-rocks.js)
  drift(x, z, tall, wide) {
    const { H } = this.land, { uLand: { value: map }, uDrawn: { value: drawn } } = this.ctx.uniforms, q = Math.ceil(wide * 2.2 / CELL), ci = Math.round((x + HALF) / CELL - 0.5), cj = Math.round((z + HALF) / CELL - 0.5);
    for (let j = cj - q; j <= cj + q; j++) for (let i = ci - q; i <= ci + q; i++) { if (i < 1 || j < 1 || i > N - 2 || j > N - 2) continue; const k = j * N + i; if (H[k] < 0.004) continue; const up = tall * exp(-(((mid(i) - x) ** 2 + (mid(j) - z) ** 2) / (wide * wide))); H[k] += up; drawn.image.data[k] += up; map.image.data[k * 2] = THREE.DataUtils.toHalfFloat(H[k]); }
    map.needsUpdate = drawn.needsUpdate = true;
  }
  greatThings() {
    const { land, ctx, R } = this, { at } = land, sea = (x, z) => land.shore(x, z), flats = land.places.find((p) => p.kind === 'flats'), any = () => ({ x: R(-1, 1) * (PLAY - 0.15), z: R(-1, 1) * (PLAY - 0.15), a: R(0, TAU) });
    const keep = (kind, spots, pts) => { this.big.push({ kind, spots }); ctx.rooted.push(...spots.map((p) => ({ x: p.x, z: p.z, r: p.r, tall: 0 }))); this.casts.push(...pts); };
    // (turned about: a sheet's triangles face inward, and what faces inward lets the jelly in and not out)
    const solid = (S, x, y, z, name) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: S.n * 3 }, (_, i) => S.v[((i / 3) | 0) * ROW + i % 3] + [x, y, z][i % 3]), 3)); g.setIndex(S.fine.slice().reverse()); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ visible: false })); m.name = name; m.userData.noCollide = true; m.userData.noCameraFade = false; m.userData.crawl = true; ctx.root.add(m); this.solids.push(m); };
    // the tree: it came a long way, root and all. It lies along the wrack with its root to the sea's side
    const L = 0.56, tree = this.find(5000, any, ({ x, z, a }) => [-1, -0.55, 0, 0.55, 1].map((k) => [x + cos(a) * L * k, z + sin(a) * L * k, k === -1 ? 0.2 : 0.09]), { low: 0.03, high: 0.26, road: 0.17, score: ({ x, z }) => -0.6 * abs(at(x, z) - this.safe(x, z)) / 0.05 - 0.35 * hypot(x - flats.x, z - flats.z) });
    if (tree) {
      const { x, z, a } = tree, u = cos(a), w = sin(a);
      for (const [k, s, h, r] of [[-0.75, 0.05, 0.03, 0.12], [-0.25, 0.07, 0.034, 0.13], [0.3, 0.06, 0.036, 0.13], [0.8, 0.05, 0.03, 0.11], [0.95, 0, 0.03, 0.1], [-0.4, -0.09, 0.018, 0.1], [0.45, -0.09, 0.02, 0.11]]) this.drift(x + u * L * k - w * s, z + w * L * k + u * s, h, r);
      const y = at(x, z), S = new Shape(WOOD + BIG), bow = R(-0.05, 0.05), bark = noise(rng(ctx.seed + 501)), spine = Array.from({ length: 13 }, (_, i) => { const t = i / 12, l = (t * 2 - 1) * L, b = bow * sin(PI * t) + 0.012 * sin(t * 9), r = mix(0.068, 0.034, t ** 0.8) * (i === 12 ? 0.6 : 1) * (1 + 0.32 * smooth(0.14, 0, t)), X = u * l - w * b, Z = w * l + u * b; return [X, at(x + X, z + Z) - y + r * mix(0.42, -0.75, smooth(0.55, 1, t)) + 0.012 * sin(t * 5) * (1 - t), Z, r]; }), long = (p, i) => spine[max(0, min(12, i))];
      const worn = (q, v) => 1 + 0.32 * bark(v * 6, q * 3.1) * 1 + 0.16 * bark(v * 14 + 9, q * 5); S.limb([[0.036, 0], [0.034, 0.45], [0.02, 0.84]].map(([d, k]) => { const [X, Y, Z, q] = spine[0]; return [X - u * d, Y, Z - w * d, q * k]; }).concat(spine), 12, { grain: 1.6, by: [2, 2], rough: (q, v) => worn(q, v % 1) * (q > 0.99 ? 0.75 + 0.5 * abs(sin(v * 17)) : 1), paint: (q, o) => { o[3] = q; } });
      const end = spine[12]; S.sheet(1, 12, (q, v, o) => { const t = v * TAU; o[0] = end[0] - u * 0.05 * (1 - q) - w * cos(t) * end[3] * 0.72 * q; o[2] = end[2] - w * 0.05 * (1 - q) + u * cos(t) * end[3] * 0.72 * q; o[1] = end[1] + sin(t) * end[3] * 0.72 * q; o[4] = 0.15 + 0.4 * q; }, { round: true });      // (its broken end is hollow)
      const [bx, by, bz] = spine[0], n = 13, casts = [spine.map(([p, q, s, r]) => [x + p, y + q, z + s, r])];
      // (each root goes its own bent way, forks once or twice, and is broken off short of where it was going)
      const root = (px, py, pz, out, up, back, l, r, fork) => {
        const kink = [R(-1, 1), R(-1, 1), R(-1, 1), R(-1, 1)], many = fork ? 7 : 5, path = Array.from({ length: many }, (_, k) => { const q = k / (many - 1), c = l * (0.2 * kink[0] * sin(q * 5 + kink[1] * 3) + 0.11 * kink[2] * sin(q * 11 + kink[3] * 3)) * q ** 0.5, d = l * q, e = -back * l * q ** 1.6; return [px + u * e - w * (out * d - up * c), py + up * d + out * c - 0.22 * l * q * q, pz + w * e + u * (out * d - up * c), r * (1 - 0.62 * q ** 0.7) * (1 + 0.12 * sin(k * 2.7 + kink[0] * 9)) * (k === many - 1 ? 0.55 : 1)]; });
        S.limb(path, fork ? 6 : 4, { by: fork ? [[0, 2, 4, 6], 2] : null, grain: 1.6, paint: (q, o) => { o[3] = 0.15 + 0.35 * q; o[4] = fork ? 0.5 + 0.5 * q : 0.9; } }); if (up > -0.1 && fork) casts.push(path.map(([p, q, s, e]) => [x + p, y + q, z + s, e]));
        if (fork) for (const k of [3, 5]) if (R(0, 1) < 0.75) { const t = Math.atan2(up, out) + (R(0, 1) < 0.5 ? -1 : 1) * R(0.5, 1.1), [X, Y, Z, q] = path[k]; root(X, Y, Z, cos(t), sin(t), back + R(-0.4, 0.5), l * R(0.3, 0.5), q * 0.62, 0); }
      };
      for (let i = 0; i < n; i++) { const t = i / n * TAU + R(-0.22, 0.22), up = sin(t); if (up < -0.55) continue; root(bx - w * cos(t) * 0.03, by + up * 0.03, bz + u * cos(t) * 0.03, cos(t), up, R(-0.1, 0.8), R(0.09, 0.2), R(0.014, 0.027), 1); }
      for (const [k, side] of [[4, 1], [7, -1], [9, 1]]) { const [px, py, pz, r] = spine[k], l = R(0.04, 0.1), t = R(0.5, 1.1); S.limb([0, 0.35, 0.75, 1].map((q) => [px - w * side * cos(t) * l * q + u * l * 0.5 * q * q, py + r * 0.6 + sin(t) * l * q, pz + u * side * cos(t) * l * q + w * l * 0.5 * q * q, r * mix(0.5, 0.3, q) * (q === 1 ? 0.6 : 1)]), 6, { by: [[0, 3], 2], grain: 1.6 }); }
      this.raw('tree', S, x, y, z, 'wood', { keep: true, near: 2.4 });
      const hard = new Shape(0); hard.limb(spine.filter((_, i) => i % 3 === 0), 7); hard.sheet(3, 8, (q, v, o) => { const p = PI * q, t = v * TAU; o[0] = bx + u * cos(p) * 0.055 - w * cos(t) * sin(p) * 0.13; o[2] = bz + w * cos(p) * 0.055 + u * cos(t) * sin(p) * 0.13; o[1] = by + sin(t) * sin(p) * 0.13; }, { round: true }); solid(hard.done(), x, y, z, 'driftwood');
      keep('tree', tree.pts.map(([X, Z, r]) => ({ x: X, z: Z, r: r * 0.95 })), casts); ctx.perches.push(...[3, 6, 9].map((i) => ({ x: x + spine[i][0], y: y + spine[i][1] + spine[i][3], z: z + spine[i][2] })));
    }
    // the ribs, far down the beach, half in the wash: one side of a chest that lies on its other
    const M = 7, G = 0.155, chest = this.find(1500, any, ({ x, z, a }) => Array.from({ length: M }, (_, i) => [x + cos(a) * (i - (M - 1) / 2) * G, z + sin(a) * (i - (M - 1) / 2) * G, 0.07]), { low: -0.03, high: 0.12, road: 0.45, score: ({ x, z }) => 0.9 * smooth(1.9, 3.1, hypot(x, z)) - 0.8 * abs(sea(x, z) - 0.12) - 0.5 * smooth(1.3, 0.7, land.gutAt(x, z)) + (tree ? 0.3 * min(3, hypot(x - tree.x, z - tree.z)) : 0) });
    if (chest) {
      const { x, z, a } = chest, u = cos(a), w = sin(a), up = at(x - w * 0.1, z + u * 0.1) > at(x + w * 0.1, z - u * 0.1) ? 1 : -1, y = at(x, z), S = new Shape(BONE + BIG), hard = new Shape(0), casts = [];
      for (const [q] of chest.pts.entries()) this.drift(chest.pts[q][0], chest.pts[q][1], 0.012, 0.07);
      for (let i = 0; i < M; i++) {
        const f = i / (M - 1), big = sin(PI * (0.24 + 0.56 * f)) ** 0.7, tall = 0.36 * big * R(0.92, 1.06), broken = i === 1 || i === 5 ? R(0.35, 0.6) : 1, lean = R(-0.02, 0.02), o0 = (i - (M - 1) / 2) * G, back = 0.05 * (f - 0.5), path = [];
        // (it comes up out of the sand on the land's side and bows over toward the sea)
        for (let k = 0; k <= 10; k++) { const t = k / 10 * broken, b = -0.35 + 2.35 * t, side = up * (0.13 - 0.2 * (1 - cos(b)) * 1.1) * big, X = u * (o0 + back * t + lean * t) - w * side, Z = w * (o0 + back * t + lean * t) + u * side; path.push([X, at(x + u * o0, z + w * o0) - y - 0.03 + tall * sin(max(0, b * 0.72 + 0.25)) - (b < 0 ? 0.04 : 0), Z, (0.024 - 0.0125 * t) * (0.75 + 0.25 * big) * (k === 10 ? 0.45 : 1)]); }
        S.limb(path, 7, { flat: 0.62, grain: 0.8, by: [2, 2], paint: (q, o) => { o[3] = q; } }); hard.limb(path.filter((_, k) => k % 2 === 0), 4); casts.push(path.map(([p, q, s, r]) => [x + p, y + q, z + s, r]));
      }
      for (let i = 0; i < 4; i++) { const o0 = (i * 1.5 - 1.9) * G + R(-0.03, 0.03), e = up * R(0.2, 0.25), X = u * o0 - w * e, Z = w * o0 + u * e, r = R(0.026, 0.034), t = a + R(-0.5, 0.5), yy = at(x + X, z + Z) - y + r * 0.35; if (land.shore(x + X, z + Z) < 0.02) continue; S.limb([[-1, 0.5], [-0.96, 1], [-0.4, 0.78], [0.4, 0.78], [0.96, 1], [1, 0.5]].map(([q, k]) => [X + cos(t) * q * r * 0.9, yy + 0.004 * q, Z + sin(t) * q * r * 0.9, r * k]), 8, { by: [[0, 1, 4, 5], 2], grain: 0.8 }); S.limb([[X, yy + r * 0.6, Z, r * 0.4], [X + cos(t) * r * 0.5, yy + r * 1.5, Z + sin(t) * r * 0.5, r * 0.3], [X + cos(t) * r * 0.9, yy + r * 2.1, Z + sin(t) * r * 0.9, r * 0.1]], 5, { flat: 0.4, by: [2, 2] }); }
      this.raw('ribs', S, x, y, z, 'bone', { keep: true, near: 2.4 }); solid(hard.done(), x, y, z, 'ribs in the sand'); this.solids[this.solids.length - 1].userData.crawl = false;
      keep('ribs', chest.pts.map(([X, Z]) => ({ x: X, z: Z, r: 0.09 })), casts);
    }
    // the bells: on a quiet stretch of the wrack, a hand or two apart, side by side
    let row = null; for (let Q = 7; Q > 3 && !row; Q--) row = this.find(900, any, ({ x, z }) => { const gx = at(x + 0.12, z) - at(x - 0.12, z), gz = at(x, z + 0.12) - at(x, z - 0.12), l = hypot(gx, gz) || 1, pts = []; let px = x, pz = z; for (let i = 0; i < Q; i++) { pts.push([px, pz, 0.05]); px += -gz / l * 0.17; pz += gx / l * 0.17; const off = at(px, pz) - at(x, z); px -= gx / l * off * 2; pz -= gz / l * off * 2; } return pts; }, { low: 0.045, high: 0.24, road: 0.17, apart: 0.2, score: ({ x, z }) => -0.9 * max(0, sea(x, z) - 0.7) - 0.25 * hypot(x - flats.x, z - flats.z) - 2 * abs(at(x, z) - this.safe(x, z) - 0.01) - 40 * max(0, this.safe(x, z) - at(x, z)) });
    if (row) { this.row = row.pts.map(([x, z]) => ({ x: x + R(-0.04, 0.04), z: z + R(-0.04, 0.04) })); keep('bells', this.row.map((p) => ({ ...p, r: 0.05 })), []); }
  }
  // the sand that has blown into each, and what is left of its arms, trailing up the beach behind it
  husk() {
    const { land: { at, sun }, R } = this; for (const { x, z } of this.row || []) { const S = new Shape(STONE), r = R(0.02, 0.027), y = at(x, z); S.sheet(3, 9, (u, v, o) => { const X = cos(v * TAU) * r * u, Z = sin(v * TAU) * r * u; o[0] = X; o[2] = Z; o[1] = at(x + X, z + Z) - y + 0.011 * (1 - u * u) - 0.001; o[3] = 0.4; }, { round: true }); this.raw('sand', S, x, y, z, 'sand', {}); for (let i = 0; i < 3; i++) { const l = R(0.045, 0.075), side = R(-0.02, 0.02); this.put('lace', x - sun.x * (0.02 + l * 0.35) - sun.z * side, z - sun.z * (0.02 + l * 0.35) + sun.x * side, { size: l, look: 'husk', still: true }); } }
  }
  // The bells: as big as the jelly's own and ribbed like it, dried as thin as paper, slumped and torn along the rim, each with sand in it. They all look one way: out to where the light is coming from
  bells() {
    this.row ||= []; const { land, ctx: { root, uniforms }, R } = this, { sun } = land, rows = 7, cols = 18, at = [], out = [], skin = [], foot = [], ix = [], P = new THREE.Vector3(), M = new THREE.Matrix4(), S = new Shape(0);
    for (const b of this.row) {
      const face = Math.atan2(sun.x, sun.z) + R(-0.3, 0.3), size = 0.034 * R(0.82, 1.08), dents = Array.from({ length: 3 }, (_, i) => [R(0, TAU), R(0.18, 0.62) * (i ? 0.7 : 1), R(0.25, 0.7), R(0.25, 0.75)]), flat = R(0.62, 0.95), own = R(0, 1), y = land.at(b.x, b.z); Object.assign(b, { face, y });
      M.makeRotationFromEuler(new THREE.Euler(R(0.12, 0.5), face, R(-0.25, 0.25), 'YXZ'));
      S.sheet(rows, cols, (u, v, o) => { const p = u * 1.9, a = v * TAU, fall = dents.reduce((k, [d, deep, wide, at]) => k * (1 - deep * exp(-(Math.atan2(sin(a - d), cos(a - d)) ** 2) / wide - (((u - at) / 0.3) ** 2))), 1), r = sin(p) * (1.06 + 0.09 * sin(a * 2 + own * 9) + 0.05 * u * u * sin(a * 5 + own * 20)) * mix(1, fall, 0.55); P.set(sin(a) * r, 0.42 + (cos(p) * 1.05 - 0.1) * fall * flat + 0.05 * u * u * sin(a * 4 + own * 30), cos(a) * r).applyMatrix4(M).multiplyScalar(size); o[0] = b.x + P.x; o[1] = y + P.y; o[2] = b.z + P.z; o[7] = v; o[8] = u; }, { round: true, by: null });
      while (foot.length < S.n * 4) foot.push(b.x, y, b.z, own);
    }
    S.done(); const V = S.v; for (let k = 0; k < V.length; k += ROW) { at.push(V[k], V[k + 1], V[k + 2]); out.push(V[k + 3], V[k + 4], V[k + 5]); skin.push(V[k + 10], V[k + 11]); } ix.push(...S.fine); if (!ix.length) return;
    const g = new THREE.BufferGeometry(), put = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); put('position', at, 3); put('normal', out, 3); put('aSkin', skin, 2); put('aFoot', foot, 4); g.setIndex(ix); g.computeBoundingSphere();
    const m = this.husks = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'coast bells', uniforms: Object.assign(uniforms, { uBell: { value: lit('coast-wrack-bell', '#a6acb3') }, uBellLook: { value: new THREE.Vector2(...LOOK.nums('coast-wrack-bell-look', [0.72, 1])) } }), vertexShader: BELL_VERTEX, fragmentShader: BELL_FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })); m.name = 'coast bells'; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
  }

  // --- drawing it --------------------------------------------------------------------------
  bake() {
    const { laid, land, ctx: { root, uniforms } } = this, corners = laid.reduce((n, p) => n + p.S.n, 0), at = new Int16Array(corners * 4), roots = new Int16Array(corners * 4), out = new Int8Array(corners * 4), tint = new Uint8ClampedArray(corners * 4), kind = new Uint8ClampedArray(corners * 4), uv = new Int16Array(corners * 2);
    this.all = new Uint32Array(laid.reduce((n, p) => n + p.S.fine.length + p.S.plain.length, 0)); this.corners = corners; let n = 0, m = 0; const s16 = 32767 / REACH, r16 = 32767 / WIDE;
    const g8 = (x) => (x > 0 ? (x < 1 ? sqrt(x) : 1) : 0) * 255, s = 32000;
    for (const p of laid) {      // (plain numbers and no calls but one: there are 150,000 corners)
      const { S: { v: V, fine, plain, n: many }, size, seat, x: px, y: py, z: pz } = p, g = p.bright, c = cos(p.turn), w = sin(p.turn), drape = !!p.drape, raw = !!p.raw, down = raw ? 0 : (seat ? seat.gap : 0) + p.sink * size - (p.up || 0), nx = seat ? seat.nx : 0, ny = seat ? seat.ny : 1, nz = seat ? seat.nz : 0, k1 = 1 / (1 + ny);
      const r0 = g8(p.a.r * g), g0 = g8(p.a.g * g), b0 = g8(p.a.b * g), r1 = g8(p.b.r * g) - r0, g1 = g8(p.b.g * g) - g0, b1 = g8(p.b.b * g) - b0, rx = px * r16, ry = py * r16, rz = pz * r16, own = p.own * 32767, keep = p.keep ? 32 : 0, roll = p.roll / 0.02 * 255, wet = p.wet * 255, held = p.still ? 0 : 127; p.from = m; p.first = n;
      for (let i = 0, o = 0, k = n * 4, e = n * 2; i < many; i++, o += ROW, k += 4, e += 2) {
        const x0 = V[o], z0 = V[o + 2], X0 = V[o + 3], Z0 = V[o + 5]; let x = (x0 * c + z0 * w) * size, z = (z0 * c - x0 * w) * size, y = V[o + 1] * size, X = X0 * c + Z0 * w, Z = Z0 * c - X0 * w, Y = V[o + 4];
        if (drape) y += land.at(px + x, pz + z) - py - down;
        else if (!raw) {      // (stood on the way the ground leans: turned from straight up to there)
          const d = nx * x + nz * z, q = nx * X + nz * Z, a = y - d * k1 - down, b = Y - q * k1; y = ny * y - d - ny * down; x += nx * a; z += nz * a; X += nx * b; Z += nz * b; Y = ny * Y - q;
        }
        at[k] = x * s16; at[k + 1] = y * s16; at[k + 2] = z * s16; roots[k] = rx; roots[k + 1] = ry; roots[k + 2] = rz; roots[k + 3] = own;
        out[k] = X * 127; out[k + 1] = Y * 127; out[k + 2] = Z * 127; out[k + 3] = V[o + 8] * held;
        let t = V[o + 6]; t = t < 0 ? 0 : t > 1 ? 1 : t; tint[k] = r0 + r1 * t; tint[k + 1] = g0 + g1 * t; tint[k + 2] = b0 + b1 * t; tint[k + 3] = V[o + 7] * 255;
        kind[k] = V[o + 12] + keep; kind[k + 1] = roll; kind[k + 2] = V[o + 9] * 255; kind[k + 3] = wet; const U = V[o + 10] * 1000, W = V[o + 11] * 1000; uv[e] = U > s ? s : U < -s ? -s : U; uv[e + 1] = W > s ? s : W < -s ? -s : W;
      }
      const all = this.all; for (let i = 0; i < fine.length; i++) all[m++] = fine[i] + n; p.fine = fine.length; for (let i = 0; i < plain.length; i++) all[m++] = plain[i] + n; p.plain = plain.length; n += many;
    }
    const g = new THREE.InstancedBufferGeometry(), put = (name, a, size, norm = true) => g.setAttribute(name, new THREE.BufferAttribute(a, size, norm)); put('position', at, 4); put('aRoot', roots, 4); put('aOut', out, 4); put('aTint', tint, 4); put('aKind', kind, 4, false); put('aUv', uv, 2, false);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(MOST * 3), 1).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'coast wrack', uniforms: Object.assign(uniforms, { uTangle: { value: tangle() }, uWrackLook: { value: new THREE.Vector4(...LOOK.nums('coast-wrack-look', [0.85, 1, 0.7, 1])) } }), vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, ...SOFT_EDGE }));
    this.mesh.name = 'coast wrack'; this.mesh.frustumCulled = false; this.mesh.userData.noCollide = this.mesh.userData.noCameraFade = true; root.add(this.mesh);
    this.now = new Int8Array(laid.length); this.seen = new Int8Array(laid.length).fill(-2);
  }
  // how high over the ground the lowest and the highest of a piece are (for the stories)
  heights(p) { const { position, aRoot } = this.mesh.geometry.attributes, { at } = this.land; let foot = 9, top = -9; for (let k = p.first * 4; k < (p.first + p.S.n) * 4; k += 4) { const h = (i) => aRoot.array[k + i] / 32767 * WIDE + position.array[k + i] / 32767 * REACH, over = h(1) - at(h(0), h(2)); foot = min(foot, over); top = max(top, over); } return { foot, top }; }
  // what of it the camera sees, and how finely
  pick(camera, low) {
    camera.updateMatrixWorld(); _view.setFromProjectionMatrix(_vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const eye = camera.matrixWorld.elements, { laid, now, seen, mesh: { geometry: g } } = this, n = laid.length; let near = low ? 0.6 : 1;
    for (let t = 0; t < 9; t++, near *= 0.84) {
      let sum = 0;
      for (let i = 0; i < n; i++) {
        const p = laid[i]; if (!t) { const d = hypot(p.x - eye[12], p.y - eye[13], p.z - eye[14]); _ball.center.set(p.x, p.y + 0.02, p.z); _ball.radius = p.r + 0.05; p.off = (p.keep || d < FAR) && _view.intersectsSphere(_ball) ? d : -1; }
        now[i] = p.off < 0 ? -1 : p.off < (p.near || NEAR) * near ? 1 : 0; if (now[i] >= 0) sum += now[i] ? p.fine : p.plain;
      }
      if (sum <= MOST * 3) break;
    }
    let same = true; for (let i = 0; i < n; i++) if (now[i] !== seen[i]) { same = false; seen[i] = now[i]; } if (same) return;
    const a = g.index, to = a.array, { all } = this; let m = 0; for (let i = 0; i < n; i++) { if (now[i] < 0) continue; const p = laid[i], from = p.from + (now[i] ? 0 : p.fine), count = now[i] ? p.fine : p.plain; if (m + count > to.length) break; for (let k = 0; k < count; k++) to[m + k] = all[from + k]; m += count; }
    g.setDrawRange(0, m); g.instanceCount = m ? 1 : 0; if (m) upload(a, m);
  }
  // the dark at the foot of it, and what the low light throws behind the great things
  shade(q, px, m) {
    const dot = document.createElement('canvas'), d = dot.getContext('2d'); dot.width = dot.height = 32; const g = d.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#009000'); g.addColorStop(0.5, '#004c00'); g.addColorStop(1, '#000'); d.fillStyle = g; d.fillRect(0, 0, 32, 32);
    for (const p of this.laid) { if (p.raw && p.kind !== 'mat') continue; const r = max(1.6, (p.kind === 'mat' ? 0.09 : p.r * 1.15) * m); q.globalAlpha = p.kind === 'mat' ? (p.line === 'old' ? 0.18 : 0.42) : p.line === 'old' ? 0.45 : 0.75; if (p.kind === 'mat') { const w = p.S.wide * m * 1.1; q.drawImage(dot, px(p.x) - w, px(p.z) - w, w * 2, w * 2); } else q.drawImage(dot, px(p.x) - r, px(p.z) - r, r * 2, r * 2); }
    q.globalAlpha = 1; q.lineCap = 'round'; const { from } = this.ctx, X = -from.x / from.y, Z = -from.z / from.y;
    for (const path of this.casts) for (let i = 1; i < path.length; i++) { const on = ([x, y, z]) => { const h = max(0, y - this.land.at(x, z)); return [px(x + X * h), px(z + Z * h), h]; }, [ax, az, h] = on(path[i - 1]), [bx, bz] = on(path[i]); q.strokeStyle = `rgb(0,${Math.round(150 * exp(-h * 2.2))},0)`; q.lineWidth = max(1.4, path[i][3] * 2 * m); q.beginPath(); q.moveTo(ax, az); q.lineTo(bx, bz); q.stroke(); }
  }
  update(dt, { camera, low }) { this.pick(camera, low); }
}
const _view = new THREE.Frustum(), _vp = new THREE.Matrix4(), _ball = new THREE.Sphere();

// matted weed from above, in a small picture that tiles: straps and threads of it one over another, most of them along it. rg: how it tilts, b: its tone, a: where there is any
function tangle() {
  const n = 256, c = document.createElement('canvas'), q = c.getContext('2d', { willReadFrequently: true }), R = rng(613), B = (a, b) => a + (b - a) * R(); c.width = c.height = n; q.lineCap = 'round';
  const many = 190; for (let i = 0; i < many; i++) {
    const thin = R() < 0.55, w = thin ? B(1, 2.4) : B(3, 8), l = B(30, thin ? 190 : 120), a = (R() + R() + R() - 1.5) * (R() < 0.2 ? 2.6 : 0.9), x = B(0, n), y = B(0, n), bow = B(-0.35, 0.35) * l, t = B(50, 170) + (i / many) * 40, X = cos(a) * l / 2, Y = sin(a) * l / 2, mx = -sin(a) * bow, my = cos(a) * bow;
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const cx = x + k * n, cy = y + j * n, r = l * 0.7; if (cx + r < 0 || cx - r > n || cy + r < 0 || cy - r > n) continue;
      const go = (dx, dy, wide, style) => { q.strokeStyle = style; q.lineWidth = wide; q.beginPath(); q.moveTo(cx - X + dx, cy - Y + dy); q.quadraticCurveTo(cx + mx + dx, cy + my + dy, cx + X + dx, cy + Y + dy); q.stroke(); };
      go(0.8, 1.6, w + 1.6, 'rgba(12,12,12,0.55)'); go(0, 0, w, `rgb(${t},${t},${t})`); go(-w * 0.12, -w * 0.2, w * 0.42, `rgba(255,255,255,${thin ? 0.22 : 0.16})`); if (!thin) go(0, w * 0.3, 0.8, 'rgba(0,0,0,0.35)');
    }
  }
  const d = q.getImageData(0, 0, n, n).data, o = new Uint8Array(n * n * 4), h = (x, y) => { const k = ((y & 255) * n + (x & 255)) * 4; return d[k] * d[k + 3] / 255; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4; o[k] = 128 + max(-127, min(127, (h(x + 1, y) - h(x - 1, y)) * 1.1)); o[k + 1] = 128 + max(-127, min(127, (h(x, y + 1) - h(x, y - 1)) * 1.1)); o[k + 2] = d[k]; o[k + 3] = d[k + 3]; }
  const t = new THREE.DataTexture(o, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

const f = (x) => x.toFixed(4);
const VERTEX = /* glsl */`
${SHARED}
${SWELL}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aRoot, aOut, aTint, aKind; attribute vec2 aUv;      // Drift.bake
uniform sampler2D uPaint, uLand;
varying vec3 vAt, vN, vIn; varying vec4 vTint, vKind, vOn; varying vec2 vSkin; varying vec2 vAir;
float landAt(vec2 p) { return texture2D(uLand, onMap(p)).r; }
void main() {
  vec3 root = aRoot.xyz * ${f(WIDE)}, p = position * ${f(REACH)}, n = aOut.xyz; float own = aRoot.w, kind = aKind.x, keep = step(32.0, kind); kind -= keep * 32.0; float big = step(16.0, kind); kind -= big * 16.0;
  float along = aOut.w, roll = aKind.y / 255.0 * 0.02, alive = kind == 4.0 ? 0.0 : aKind.z / 255.0, size = 1.0; vec4 tide = swellAt(root.xz), w = texture2D(uWeave, onMap(root.xz)); vIn = p;
  if (keep < 0.5) { float gone = mix(${f(FAR * 0.8)}, ${f(FAR)}, own); p *= smoothstep(gone, gone * 0.8, distance(root, cameraPosition)); }      // (far off it is still sinking into the sand, so none ever just appears)
  float ago = root.y < 0.16 && tide.a < 1.5 ? sinceAt(tide, root.y) : 99.0, wet = max(aKind.w / 255.0, exp(-max(0.0, ago) * 0.11));
  // what lies in the wash goes with it: weed lifts and swings, up the sand and back; a round thing rolls, and comes to rest where it was
  if (along + roll > 0.0 && root.y < 0.09 && aKind.w < 1.0) {
    float over = clamp(seaAt(tide) - root.y, 0.0, 0.03);
    if (over > 0.0) {
      vec2 go = vec2(swellAt(root.xz + vec2(0.05, 0.0)).r, swellAt(root.xz + vec2(0.0, 0.05)).r) - tide.r; go /= length(go) + 1e-4;
      float turn = cos(clamp(fract((uSea - tide.r) / ${f(PERIOD)}) / 0.8, 0.0, 1.0) * 3.1416 + 0.5 * (own - 0.5));
      p.y += over * 0.4 * along; p.xz += over * along * (go * (1.6 + own) * turn + vec2(-go.y, go.x) * 0.5 * sin(uSea * 2.6 + own * 40.0 + along * 3.0));
      if (roll > 0.0) { float far = over * (1.1 + 0.9 * own), a = far / roll, s = sin(a), c = cos(a); vec3 q = p - vec3(0.0, roll, 0.0); float fwd = dot(q.xz, go), y = q.y; q.y = y * c - fwd * s; q.xz += go * (fwd * c + y * s - fwd); float nf = dot(n.xz, go), ny = n.y; n.y = ny * c - nf * s; n.xz += go * (nf * c + ny * s - nf); p = q + vec3(go.x * far, roll + landAt(root.xz + go * far) - landAt(root.xz), go.y * far); }
    }
  }
  // what is alive creeps, a very little, and turns its spines to whoever is near. Where a corrupted bug has trodden it holds still
  if (alive > 0.0) {
    vec2 to = uJ.xz - root.xz; float tip = max(0.0, alive - 0.12), by = smoothstep(0.34, 0.08, length(to)), t = uT * 0.6 + own * 40.0; vec2 creep = 0.006 * vec2(sin(uT * 0.043 + own * 40.0), cos(uT * 0.031 + own * 77.0));
    p.xz += tip * (1.0 - w.b) * (0.0016 * vec2(sin(t + p.z * 300.0), cos(t * 0.8 + p.x * 300.0)) + 0.006 * by * to / (length(to) + 0.02)); p.y -= 0.004 * tip * by * 0.4;
    p += vec3(creep.x, landAt(root.xz + creep) - landAt(root.xz), creep.y);
  }
  vec3 at = root + p; float up = at.y - landAt(at.xz); vec4 ground = texture2D(uGlowMap, onMap(at.xz));
  vAt = at; vN = n; vTint = vec4(aTint.rgb * aTint.rgb, aTint.a); vKind = vec4(kind, big, own, aKind.z / 255.0); vSkin = aUv * 0.001; vOn = vec4(wet, texture2D(uPaint, onMap(at.xz)).g, smoothstep(-0.002, 0.012, up), min(1.0, w.b));
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  vAir = vec2(mistAt(at, max(0.0, up), ground.a), ground.r + ground.g + ground.b);
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform sampler2D uTangle; uniform vec4 uWrackLook;      // how bright it is, how deep its skins are cut, how much the wet of it shines, how thick the weed is
varying vec3 vAt, vN, vIn; varying vec4 vTint, vKind, vOn; varying vec2 vSkin; varying vec2 vAir;
void main() {
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vAt; float far = length(eye); vec3 v = eye / far, n = normalize(vN); int kind = int(vKind.x + 0.5); if (vKind.y > 0.5) ${CLEAR}
  if (!gl_FrontFacing) n = -n;
  // which way its skin runs, for the relief on it
  vec3 dx = dFdx(vAt), dy = dFdy(vAt); vec2 ux = dFdx(vSkin), uy = dFdy(vSkin); vec3 S = dx * uy.y - dy * ux.y, T = dy * ux.x - dx * uy.x; S /= length(S) + 1e-9; T /= length(T) + 1e-9;
  float px = max(length(dx), length(dy)), near = smoothstep(0.004, 0.001, px), own = vKind.z, wet = vOn.x, alpha = 1.0, gloss = 0.1, thin = 0.0; vec2 span = abs(ux) + abs(uy), bump = vec2(0.0);
  vec4 a = texture2D(uNoise, vIn.xz * 4.0 + vIn.y * vec2(2.3, 3.7) + own * 7.0), b = texture2D(uNoise, vIn.xz * 21.0 + vIn.y * vec2(17.0, 23.0) + own * 3.0); vec3 col = vTint.rgb;
  if (kind == ${STONE}) { col *= 0.7 + 0.6 * a.g; col = mix(col, col * 1.6 + 0.02, 0.6 * smoothstep(0.03, 0.0, abs(a.a - 0.5)) * step(0.6, own)); col *= 0.8 + 0.4 * b.b; gloss = 0.12; }
  else if (kind == ${SHELL}) {
    float rib = cos(vSkin.x * 6.2832), ring = cos(vSkin.y * 6.2832 + a.g * 3.0), fs = smoothstep(0.5, 0.2, span.x), ft = smoothstep(0.5, 0.2, span.y), band = texture2D(uNoise, vec2(own * 9.0, vSkin.y * 0.21)).g;
    col *= (0.72 + 0.56 * band) * (1.0 + 0.16 * rib * fs + 0.1 * ring * ft); col = mix(col, vec3(dot(col, vec3(0.36))) * 1.06, 0.5 * smoothstep(0.45, 0.62, a.r)); bump = vec2(sin(vSkin.x * 6.2832) * 0.55 * fs, sin(vSkin.y * 6.2832 + a.g * 3.0) * 0.28 * ft); gloss = 0.3; thin = 0.15;
  } else if (kind == ${WOOD}) {
    vec4 g = texture2D(uNoise, vec2(vSkin.x * 0.55, vSkin.y * 0.045) + own), g2 = texture2D(uNoise, vec2(vSkin.x * 0.17, vSkin.y * 0.018) + own * 3.0); float crack = smoothstep(0.36, 0.27, g.g * 0.6 + g2.g * 0.4) * near;
    col *= (0.55 + 0.6 * g.g + 0.35 * g2.r) * (0.85 + 0.3 * a.g) * (1.0 - 0.72 * crack); bump = vec2((g.b - 0.5) * 1.5 + (g2.b - 0.5), 0.0) * near;
  } else if (kind == ${WEED}) {
    float vein = smoothstep(0.22, 0.02, abs(vSkin.x)); col *= 0.62 + 0.75 * a.g; col = mix(col, col * 1.5, 0.35 * vein); bump = vec2((b.g - 0.5) * 0.8, (a.b - 0.5) * 0.5) * near; gloss = 0.35; thin = 0.45;
  } else if (kind == ${MAT}) {
    vec4 t = texture2D(uTangle, vSkin); float much = vKind.w * uWrackLook.w, deep = clamp(much * 1.35 + 1.2 * (a.g - 0.5) + 0.9 * (b.g - 0.5), 0.0, 1.0);
    // (the fewer there are, the more only the uppermost are left, with sand between them)
    alpha = smoothstep(-0.03, 0.09, t.b * t.a - 0.7 + 0.66 * deep) * smoothstep(0.02, 0.12, much); if (alpha < 0.12) discard;
    col *= (0.42 + 1.35 * t.b) * mix(0.75, 1.1, a.r) * mix(vec3(1.16, 0.95, 0.76), vec3(0.88, 1.03, 0.74), smoothstep(0.35, 0.65, fract(t.b * 5.0 + own))); wet = max(wet, 0.85 * smoothstep(0.1, -0.35, vSkin.y)); col *= mix(1.25, 1.0, wet);      // (brown and olive; wet along the side the sea was on, dry above)
    bump = (t.rg - 0.502) * 2.6 * near; gloss = 0.15;
  } else if (kind == ${BONE}) {
    float pits = smoothstep(0.62, 0.78, b.b) * near, run = texture2D(uNoise, vec2(vSkin.x * 0.31, vSkin.y * 0.06) + own).g; col *= (0.62 + 0.7 * a.g) * (0.8 + 0.4 * run) * (1.0 - 0.5 * pits); col = mix(col, col * vec3(0.62, 0.66, 0.6), smoothstep(0.55, 0.72, run)); bump = (b.gb - 0.5) * 0.9 * near;
  } else if (kind == ${SALT}) { col *= 0.72 + 0.5 * a.g; bump = (b.rg - 0.5) * 0.7 * near; gloss = 0.4; thin = 0.3; }
  else { float knob = smoothstep(0.34, 0.14, length(fract(vSkin) - 0.5)) * smoothstep(0.5, 0.2, max(span.x, span.y)); col *= (0.72 + 0.56 * a.g) * (1.0 + 0.5 * knob * step(2.0, abs(vSkin.x) + abs(vSkin.y))); bump = (b.gb - 0.5) * 0.6 * near; gloss = 0.45; }
  n = normalize(n + (S * bump.x + T * bump.y) * uWrackLook.y); col *= uWrackLook.x * mix(1.0, kind == ${SHELL} ? 0.72 : 0.5, wet); gloss = mix(gloss * 0.35, max(gloss, 0.55), wet);
  // the light on it: the ground's own (coast-sand.js), and less down where it meets the ground
  float dark = vOn.y, shut = vTint.a * mix(0.42, 1.0, vOn.z), m = dot(n, uMoonDir); vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float dj = dot(j, j), glow = uJellyLight * 1.25 / (dj + uJellySoft.x), jn = dot(n, j / sqrt(dj + 1e-6));
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.38 * dark) * shut + uMoon * (max(0.0, m * 0.9 + 0.06) + thin * max(0.0, -m)) * (1.0 - 0.88 * dark) * mix(0.35, 1.0, shut) * (1.0 + 0.35 * uDawn) + uJellyColor * glow * mix(uJellySoft.y, 1.0, max(0.0, jn) + thin * max(0.0, -jn)) * shut;
  col *= L; col = mix(col, col * 0.6, 0.8 * vOn.w);
  // and what the wet of it holds of the sky
  vec3 r = reflect(-v, n); float glance = 0.04 + 0.96 * pow(1.0 - max(0.0, dot(n, v)), 5.0); col += (mix(hazeOf(r), uAirHigh, smoothstep(0.0, 0.55, r.y)) * glance + uMoon * pow(max(0.0, dot(r, uMoonDir)), 40.0) * 0.5 * (1.0 - dark) + uJellyColor * min(glow, 0.7) * pow(max(0.0, dot(r, normalize(j))), 30.0) * 0.35) * gloss * uWrackLook.z * shut;
  col = mix(col, mistLit(vec3(vAir.y) * uEmit), vAir.x);
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const BELL_VERTEX = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aSkin; attribute vec4 aFoot;      // round it and down it (0..1); where it stands, and a number of its own
uniform sampler2D uPaint, uLand;
varying vec3 vAt, vN; varying vec4 vSkin; varying vec3 vOn;
void main() {
  // (dry and light: its rim shivers in a gust, and it gives way like a leaf if the jelly goes through it)
  vec3 p = position - aFoot.xyz; float gust = wind(aFoot.xz), t = uT * 7.0 + aFoot.w * 40.0, by = smoothstep(0.085, 0.03, distance(uJ.xz, aFoot.xz)) * smoothstep(0.12, 0.05, abs(uJ.y - aFoot.y));
  p += normal * aSkin.y * aSkin.y * gust * 0.0013 * sin(t + aSkin.x * 31.0); p.xz += uWind.xy * gust * 0.0015 * max(0.0, p.y) * 25.0; p.y *= 1.0 - 0.62 * by; p.xz *= 1.0 + 0.16 * by;
  vec3 at = aFoot.xyz + p; vAt = at; vN = normal; vSkin = vec4(aSkin, aFoot.w, texture2D(uPaint, onMap(at.xz)).g); float up = at.y - texture2D(uLand, onMap(at.xz)).r; vOn = vec3(up, mistAt(at, max(0.0, up), texture2D(uGlowMap, onMap(at.xz)).a), texture2D(uWeave, onMap(at.xz)).b);
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const BELL_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform vec3 uBell, uSandB; uniform vec2 uBellLook;     // uBellLook: how thick it is, how much light goes through it
varying vec3 vAt, vN; varying vec4 vSkin; varying vec3 vOn;
void main() {
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vAt; float far = length(eye); vec3 v = eye / far, n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec4 a = texture2D(uNoise, vSkin.xy * vec2(2.0, 1.0) + vSkin.z * 5.0), b = texture2D(uNoise, vSkin.xy * vec2(7.0, 3.0) + vSkin.z * 9.0); float u = vSkin.y; n = normalize(n + (b.rgb - 0.5) * 0.9 + (a.gbr - 0.5) * 0.6);      // (creased, as skin dries)
  if (u > 0.8 + 0.34 * a.g + 0.14 * (b.b - 0.5) || (u > 0.25 && a.a * 0.7 + b.g * 0.3 > 0.735)) discard;      // (torn along its rim, and worn through here and there)
  float edge = 1.0 - abs(dot(n, v)), rib = smoothstep(0.55, 1.0, cos(vSkin.x * 75.398)) * smoothstep(0.05, 0.3, u), side = (fract(vSkin.x + 0.5) - 0.5) * 6.2832;
  // where its eyes were: two thin places
  float hollow = min(length(vec2(side - 0.5, (u - 0.5) * 2.3) / vec2(0.27, 0.36)), length(vec2(side + 0.5, (u - 0.5) * 2.3) / vec2(0.27, 0.36))), gone = smoothstep(1.0, 0.8, hollow), brow = smoothstep(0.3, 0.0, abs(hollow - 1.05));
  float thick = uBellLook.x * (0.36 + 0.5 * edge * edge + 0.42 * rib + 0.35 * (a.g - 0.4) + 0.28 * smoothstep(0.75, 1.0, u) + 0.12 * brow) * (1.0 - 0.45 * gone); vec3 col = uBell * (0.62 + 0.45 * a.r + 0.5 * rib) * (1.0 - 0.2 * gone);
  float sand = smoothstep(0.012, 0.001, vOn.x + 0.008 * (b.g - 0.5)); col = mix(col, uSandB * 0.9, sand); thick = mix(thick, 0.85, sand);
  float dark = vSkin.w, m = dot(n, uMoonDir), through = uBellLook.y; vec3 j = uJ + vec3(0.0, 0.05, 0.0) - vAt; float dj = dot(j, j), jn = dot(n, j / sqrt(dj + 1e-6));
  col *= mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.38 * dark) + uMoon * (max(0.0, m) + through * max(0.0, -m)) * (1.0 - 0.88 * dark) * (1.0 + 0.35 * uDawn) + uJellyColor * uJellyLight * 0.8 / (dj + uJellySoft.x) * (0.2 + max(0.0, jn) + through * max(0.0, -jn)); col *= 1.0 - 0.4 * vOn.z;
  col = mix(col, mistLit(vec3(0.0)), vOn.y); gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), clamp(thick, 0.0, 0.95));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function buildWrack(ctx) { const d = new Drift(ctx); return { drift: d, solids: d.solids, shade: (...a) => d.shade(...a), update: (dt, view) => d.update(dt, view) }; }
