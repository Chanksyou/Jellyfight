// The Sourmere's animals. None can be hurt and none can hurt; they live off its water, its lights and its sap (mire.js tells the story).
//
//   Glimmers   the last few that followed the river down: low over clean water, drawn in over the pool the Underbell lies in as she
//              breathes in, dim over sour water, bright on sap
//   Sootwings  velvet moths, wings flat on moss till the jelly passes: they come up and circle its light, their eye-spots lit, and
//              lose interest. A Wisp or a hungry plant's lure draws them too; one that lingers there is eaten, and its sap is given back
//   Skaters    stand on the water's skin in small shoals, still, then one stroke and a long glide; burst apart from the jelly and drift back
//   Inklets    newts, ink-dark with a lit line down each side: they swim just under the surface, haul out to rest, take a Skater now and then
//   Siltbacks  snails with a garden on their backs, grazing the ridges; the shine they leave behind them sparkles when a pulse passes
//   the Lull   one long dark eel with a row of soft lamps, going from pool to pool under the ridges. Everything small holds still for it.
//              It comes to look at a jelly that wades, goes along a little way, and turns off
//
// Only what is near the jelly is worth moving: one left far behind shrinks away and settles again somewhere ahead, growing in.
// Costs: 7 draws (five bodies in one shader, the lights, the marks on the water and the ground), and nothing allocated once made.
import * as THREE from 'three';
import { PLAY, rng, smooth } from './jungle-land.js';
import { livingMesh } from './jungle-plants.js';
import { SHARED } from './jungle-shader.js';
import { BREATH } from './mire-land.js';
import { MIRE } from './mire-water.js';
import { MIRE_PLANTS } from './mire-plants.js';
import { upload } from './batch.js';

const TAU = Math.PI * 2, SPINE = 32;                 // the Lull's joints
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (rate, dt) => 1 - Math.exp(-rate * dt), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// a curve through a table [[at, a, b, ...], ...]
const through = (T, u) => { let i = 0; while (i < T.length - 2 && u > T[i + 1][0]) i++; const [a, b] = [T[i], T[i + 1]], k = clamp((u - a[0]) / (b[0] - a[0]), 0, 1); return a.slice(1).map((v, j) => v + (b[j + 1] - v) * k); };

// --- their shapes ---------------------------------------------------------------------
// Each faces +z. The first number of `mat` says which part of the body it is, for the shader (WORN): 0.2 is always an eye.
const ball = (S, r, at, nu = 4, sides = 6) => S.sheet(nu, sides, (u, v, k) => { const [x, y, z, q = 1] = at(k), a = v * TAU, R = r * q * Math.sin(Math.PI * u); return [x + Math.cos(a) * R, y - Math.cos(Math.PI * u) * r * q, z + Math.sin(a) * R]; }, () => [0.2, 0, 0]);
const eye = (S, x, y, z, r, nu, sides) => { for (const side of [-1, 1]) ball(S, r, () => [side * x, y, z], nu, sides); };
// a leg or a stalk along path(u, open) -> [x, y, z, r]
const limb = (S, part, path, nu, sides) => S.sheet(nu, sides, (u, v, k) => { const [x, y, z, r] = path(u, k), a = v * TAU; return [x + Math.cos(a) * r, y + Math.sin(a * 2) * r * 0.2, z + Math.sin(a) * r]; }, () => [part, 1, 0], (u, v) => [Math.sin(v * TAU), u]);
// a body along z, a round of `sides` at each row: f(u, open) -> [half as wide, half as high, how high its middle is, z]
const trunk = (S, rows, sides, part, f, flat = 0, way = Math.sign(f(1, 1)[3] - f(0, 1)[3])) => S.sheet(rows, sides, (u, v, k) => { const a = v * TAU * way, [w, h, y, z] = f(u, k), s = Math.sin(a); return [Math.cos(a) * w, y + (flat && s < 0 ? s * h * (1 - flat) : s * h), z]; }, () => [part, 1, 0], (u, v) => [Math.sin(v * TAU * way), u]);

function wingOf(S, side, fore) {     // open: spread flat (the shader beats it); at rest: swept back over the body, like a little roof
  const span = fore ? 0.0245 : 0.018, hinge = fore ? 0.0045 : -0.0005;
  S.sheet([0, 0.2, 0.42, 0.62, 0.8, 0.93, 1], 4, (u, v, k) => {
    const lead = fore ? 0.012 * u - 0.0075 * u * u : -0.0015 * u - 0.005 * u * u, chord = (fore ? 0.005 + 0.0095 * u ** 0.6 : 0.006 + 0.0105 * u ** 0.55) * Math.sqrt(1 - 0.96 * u ** 5);
    const a = k ? 0 : fore ? 1.16 : 1.3, o = span * u, b = v * chord * (1 + 0.05 * Math.sin(u * 19) * v) - lead, x = 0.001 + Math.max(k ? 0 : -0.0022, o * Math.cos(a) - b * Math.sin(a)), z = hinge - o * Math.sin(a) - b * Math.cos(a);
    return [side * x, (fore ? 0.0062 : k ? 0.0055 : 0.0046) + (k ? 0.0014 * Math.sin(Math.PI * v) * u : 0.0016 - 0.27 * x + side * 0.0001 + 0.0005 * Math.sin(Math.PI * v)), z];
  }, () => [fore ? 1 : 0.65, 1, 0]);
}
function shape_sootwing(S) {
  for (const side of [-1, 1]) { wingOf(S, side, false); wingOf(S, side, true); }
  const bump = (u, at, wide, h) => h * Math.exp(-(((u - at) / wide) ** 2));
  trunk(S, 10, 8, 0.4, (u) => { const R = Math.max(0.0026 * Math.sin(Math.PI * clamp(0.04 + u / 0.62, 0, 1)) ** 0.7, bump(u, 0.7, 0.15, 0.0036), bump(u, 0.93, 0.07, 0.0022)) * Math.sqrt(1 - Math.abs(2 * u - 1) ** 9); return [R, R * 0.92, 0.0052, -0.0135 + 0.0215 * u]; });
  for (const side of [-1, 1]) S.sheet(6, 2, (u, v) => { const w = 0.00105 * Math.sin(Math.PI * (0.12 + 0.82 * u)); return [side * (0.0011 + 0.0085 * u ** 1.5) + (v - 0.5) * w * 1.6, 0.0066 + 0.0034 * Math.sin(u * 2) - Math.abs(v - 0.5) * w * 0.7, 0.0066 + 0.0068 * u - side * (v - 0.5) * w * side]; }, () => [0.1, 1, 0]);
  eye(S, 0.0016, 0.0053, 0.0066, 0.00085);
}
function shape_skater(S) {
  trunk(S, 8, 6, 1, (u) => { const R = Math.sin(Math.PI * (0.05 + 0.91 * u)) ** 0.7; return [0.00155 * R * (u > 0.62 ? 1.1 : 1), 0.0011 * R, 0.0056 + 0.0006 * u, -0.0072 + 0.0132 * u]; });
  eye(S, 0.0011, 0.0062, 0.0048, 0.00055);
  for (const side of [-1, 1]) {
    // rowing (open): the middle pair sweeps back, the last pair steers
    for (const [root, knee, foot, back] of [[0.0018, [0.0078, 0.0098, 0.002], [0.0152, 0, 0.0018], [0.0112, 0, -0.0102]], [0.0002, [0.0062, 0.0092, -0.0062], [0.0092, 0, -0.0155], [0.0104, 0, -0.0135]], [0.0042, [0.0036, 0.0072, 0.0068], [0.0048, 0, 0.0096], [0.0034, 0, 0.0108]]])
      S.sheet(7, 2, (u, v, k) => { const f = k ? back : foot, q = 1 - u, at = (i, from) => from * q * q + 2 * knee[i] * u * q * (i === 2 && k ? 0.2 : 1) + f[i] * u * u; return [side * (at(0, 0.001) + (v - 0.5) * 0.0002), at(1, 0.0056) + (v === 0.5 ? 0.0004 : 0) * (1 - 0.6 * u), at(2, root) + (v - 0.5) * 0.0006 * (1 - 0.5 * u)]; }, () => [0.5, 1, 0]);
    S.sheet(3, 1, (u, v) => [side * (0.0006 + 0.0022 * u), 0.0064 + 0.0012 * u, 0.0058 + 0.004 * u + (v - 0.5) * 0.0004], () => [0.5, 1, 0]);
  }
}
const NEWT = [[0, 0.0003, 0.0002, 0.0038], [0.02, 0.0024, 0.0012, 0.0038], [0.06, 0.004, 0.0022, 0.0041], [0.12, 0.0048, 0.0029, 0.0045], [0.19, 0.0034, 0.0027, 0.0046], [0.27, 0.0041, 0.0033, 0.0047], [0.37, 0.0046, 0.0036, 0.0047], [0.46, 0.0037, 0.0031, 0.0045], [0.54, 0.0023, 0.0028, 0.0044], [0.66, 0.0013, 0.0033, 0.0047], [0.8, 0.0008, 0.0034, 0.005], [0.92, 0.0005, 0.0022, 0.0052], [1, 0.0001, 0.0002, 0.0053]];
function shape_inklet(S) {
  const z = (s) => 0.031 - 0.078 * s;
  trunk(S, NEWT.map((r) => r[0]), 10, 1, (s) => [...through(NEWT, s), z(s)]);
  S.sheet(12, 1, (u, v) => { const s = 0.17 + 0.83 * u, [, h, y] = through(NEWT, s); return [0, y + h * 0.85 + v * 0.0026 * Math.sin(Math.PI * (0.03 + 0.95 * u)) ** 0.6 * (1 + 0.22 * Math.sin(u * 40)), z(s) - v * 0.001]; }, () => [0.8, 1, 0], (u, v) => [v, u]);
  S.sheet(7, 1, (u, v) => { const s = 0.54 + 0.46 * u, [, h, y] = through(NEWT, s); return [0, y - h * 0.85 - v * 0.0018 * Math.sin(Math.PI * u) ** 0.6, z(s)]; }, () => [0.8, 1, 0], (u, v) => [v, u]);
  eye(S, 0.0034, 0.0064, 0.0245, 0.0012, 5, 8);
  for (const side of [-1, 1]) for (const [from, on] of [[0.24, 0.0045], [0.47, -0.0035]]) {
    const at = z(from), elbow = (k) => k ? [0.0082, 0.0066, at + on] : [0.0052, 0.0046, at - 0.0045], foot = (k) => k ? [0.0118, 0.0007, at + on * 1.5] : [0.0046, 0.0044, at - 0.0115];
    limb(S, 0.5, (u, k) => { const q = 1 - u, e = elbow(k), f = foot(k), p = [0.0028, 0.0046, at].map((a, i) => a * q * q + 2 * e[i] * u * q + f[i] * u * u); return [side * p[0], p[1], p[2], 0.00125 * (1 - 0.45 * u)]; }, 5, 5);
    S.sheet(1, 8, (u, v, k) => { const f = foot(k), a = (v - 0.5) * 2.5 + 1.1, R = u * (Math.round(v * 8) % 2 ? 0.0038 : 0.0013) * (k ? 1 : 0.45); return [side * (f[0] + Math.sin(a) * R), f[1] - 0.0004 * u, f[2] + Math.cos(a) * R * (k ? 1 : -1)]; }, () => [0.5, 1, 0]);
  }
}
function shape_siltback(S, r) {
  // the shell: a tube winding out, twice as wide at every turn, tipped so its spiral is seen from above and its mouth is down in front
  const T = 2.5 * TAU, tip = 0.8, over = (x, y, z, k) => [x * Math.cos(tip) - y * Math.sin(tip) + 0.0015, x * Math.sin(tip) + y * Math.cos(tip) + (k ? 0.0148 : 0.0112), z - 0.0035];
  S.sheet(Array.from({ length: 35 }, (_, i) => (i / 34) ** 0.7), 7, (u, v, k) => { const t = T * u, g = Math.exp(-0.118 * (T - t)), a = t - T - 0.95, R = 0.0098 * g, q = 0.0076 * g * (u > 0.985 ? 1.12 : 1), b = v * TAU, out = R + Math.cos(b) * q; return over((1 - g) * 0.0085 + Math.sin(b) * q * 1.05, Math.sin(a) * out, Math.cos(a) * out, k); }, () => [1, 1, 0], (u, v) => [Math.sin(v * TAU), u]);
  // its garden, rooted on what faces up
  for (let n = 0; n < 44;) {
    const t = T * (0.45 + 0.52 * r()), g = Math.exp(-0.118 * (T - t)), a = t - T - 0.95, b = r() * TAU, at = (q, k) => { const out = 0.0098 * g + Math.cos(b) * q; return over((1 - g) * 0.0085 + Math.sin(b) * q * 1.05, Math.sin(a) * out, Math.cos(a) * out, k); }, l = 0.0012 + 0.0024 * r() ** 2, w = r() * TAU;
    if (at(0.0076 * g, 1)[1] < at(0, 1)[1] + 0.004 * g) continue;
    n++; S.sheet(2, 1, (u, v, k) => { const p = at(0.0074 * g + l * u * 0.6, k), e = (v - 0.5) * 0.0009 * (1 - 0.8 * u), o = l * 0.7 * u * u; return [p[0] + Math.cos(w) * e - Math.sin(w) * o, p[1] + l * u * (1 - 0.6 * u), p[2] + Math.sin(w) * e + Math.cos(w) * o]; }, () => [0.8, 1, 0]);
  }
  const top = (k) => [-0.003, (k ? 0.0148 : 0.0112) + 0.0225, -0.0065];
  limb(S, 0.8, (u, k) => { const p = top(k); return [p[0] * u, p[1] - 0.012 * (1 - u), p[2] + 0.002 * (1 - u), 0.00035]; }, 3, 3);
  for (let i = 0; i < 34; i++) { const a = i * 2.4, up = 1 - 1.75 * (i + 0.5) / 34, w = Math.sqrt(1 - up * up), l = 0.003 + 0.0016 * r(); S.sheet(1, 1, (u, v, k) => { const p = top(k); return [p[0] + Math.cos(a) * w * l * u - Math.sin(a) * (v - 0.5) * 0.0006 * u, p[1] + up * l * u + (v - 0.5) * 0.0004 * u, p[2] + Math.sin(a) * w * l * u + Math.cos(a) * (v - 0.5) * 0.0006 * u]; }, (u) => [0.9, 0, 0.1 + 0.12 * u]); }
  // the foot, and a head that lifts; two eyes on long stalks, two short feelers
  const lift = (u) => 0.0038 * smooth(0.72, 1, u);
  trunk(S, [0, 0.05, 0.15, 0.3, 0.46, 0.6, 0.72, 0.82, 0.91, 0.97, 1], 8, 0.4, (u, k) => { const w = through([[0, 0.0002], [0.15, 0.0034], [0.45, 0.0074], [0.7, 0.0062], [0.85, 0.0047], [0.95, 0.0041], [1, 0.0012]], u)[0], h = through([[0, 0.0003], [0.15, 0.0014], [0.5, 0.0052], [0.8, 0.0042], [0.94, 0.0036], [1, 0.0012]], u)[0]; return k ? [w * (1 + 0.05 * Math.sin(u * 30)), h, 0.0006 + lift(u) * 1.5, -0.03 + 0.056 * u] : [w * 0.9, h * 0.6, 0.0004, -0.012 + 0.02 * u]; }, 0.92);
  for (const side of [-1, 1]) {
    const reach = (u) => [side * (0.0021 + 0.0042 * u), 0.0062 + 0.0125 * Math.sin(u * 1.4), 0.0212 + 0.0068 * u];
    limb(S, 0.4, (u, k) => k ? [...reach(u), 0.00085 - 0.0004 * u] : [side * 0.002, 0.003, 0.006, 0.0004], 6, 6);
    ball(S, 0.00085, (k) => k ? reach(1) : [side * 0.002, 0.003, 0.006, 0.3]);
    S.sheet(2, 1, (u, v, k) => k ? [side * (0.0022 + 0.0022 * u), 0.0052 - 0.0012 * u, 0.0248 + 0.004 * u + (v - 0.5) * 0.0009] : [side * 0.002, 0.002, 0.006], () => [0.4, 1, 0]);
  }
}
const EEL = [[0, 0.0012, 0.0008], [0.006, 0.0068, 0.0042], [0.018, 0.0108, 0.0075], [0.036, 0.0138, 0.0112], [0.06, 0.0154, 0.0138], [0.09, 0.0145, 0.0142], [0.14, 0.0152, 0.0155], [0.24, 0.0168, 0.0172], [0.42, 0.0162, 0.0172], [0.6, 0.0128, 0.0148], [0.76, 0.0082, 0.0118], [0.88, 0.0045, 0.0085], [0.96, 0.0022, 0.0048], [1, 0.0003, 0.0004]];
function shape_lull(S) {             // along +z from its nose to its tail, 1 m; the shader lays that along its spine
  trunk(S, [0, 0.006, 0.013, 0.022, 0.034, 0.048, 0.064, 0.085, ...Array.from({ length: 28 }, (_, i) => 0.11 + 0.89 * i / 27)], 12, 1, (u) => { const [w, h] = through(EEL, u); return [w, h, -0.002 * smooth(0.05, 0, u), u]; });
  S.sheet(30, 1, (u, v) => { const s = 0.15 + 0.85 * u, [, h] = through(EEL, s); return [0, h * 0.94 + v * (0.0085 * Math.sin(Math.PI * (0.02 + 0.93 * u)) ** 0.5), s + v * 0.006]; }, () => [0.8, 1, 0], (u, v) => [v, u]);
  S.sheet(20, 1, (u, v) => { const s = 0.46 + 0.54 * u, [, h] = through(EEL, s); return [0, -h * 0.94 - v * (0.0065 * Math.sin(Math.PI * (0.02 + 0.93 * u)) ** 0.5), s + v * 0.006]; }, () => [0.8, 1, 0], (u, v) => [v, u]);
  for (const side of [-1, 1]) S.sheet(4, 2, (u, v) => [side * (0.0135 + 0.017 * u), -0.003 - 0.006 * u + 0.002 * Math.sin(Math.PI * v), 0.104 + 0.018 * u + (v - 0.5) * 0.017 * Math.sin(Math.PI * (0.22 + 0.72 * u))], () => [0.8, 1, 0], (u, v) => [u, v]);
  eye(S, 0.0098, 0.0062, 0.0235, 0.0031, 6, 9);
}

// far: how far from the jelly one may be before it settles again nearer (m)
const KINDS = {
  sootwing: { many: 14, far: 1.7, tint: ['#83654a', '#937350'], pale: '#cbbfa6', glow: '#ffdfa8', sheen: 0.08, tall: 0.02, skin: ['cap', 'moss'], shape: shape_sootwing },
  skater: { many: 24, far: 1.8, tint: ['#58666a', '#6b706a'], pale: '#20282a', glow: '#8feadb', sheen: 1.4, tall: 0.02, skin: ['cap', 'moss'], shape: shape_skater },
  inklet: { many: 8, far: 1.9, tint: ['#28333c', '#2f3440'], pale: '#0f1416', glow: '#6ff0de', sheen: 1.9, tall: 0.016, skin: ['cap', 'cap'], shape: shape_inklet },
  siltback: { many: 8, far: 1.5, tint: ['#7d6d55', '#8a7a66'], pale: '#dcdccb', glow: '#cfe9cf', sheen: 1.2, tall: 0.03, skin: ['cap', 'moss'], shape: shape_siltback },
  lull: { many: 1, tint: ['#1a252a', '#1a252a'], pale: '#0d1416', glow: '#74e6d6', sheen: 0.7, tall: 0.03, skin: ['cap', 'cap'], shape: shape_lull },
};
const NAMES = Object.keys(KINDS);

// --- one shader for all five: the jungle's living things' own (jungle-shader.js), taught to move, to wear their markings and to sink into black water
const swap = (code, from, to) => { if (!code.includes(from)) throw new Error('mire-animals: the living shader no longer says "' + from + '"'); return code.replace(from, () => to); };
const MOVE = /* glsl */`
attribute vec4 aMore;     // what its kind moves by (below); the last is always how far its nose is up
uniform float uIs; uniform vec4 uSpine[${SPINE}];
centroid varying vec3 vOwn; centroid varying vec2 vWorn; varying float vDown;
void spin(inout vec2 a, float r) { a = mat2(cos(r), sin(r), -sin(r), cos(r)) * a; }
void move(inout vec3 p, inout vec3 n) {
  if (uIs > 3.5) {        // the Lull: laid along its spine
    float s = clamp(p.z, 0.0, 0.99999) * ${(SPINE - 1).toFixed(1)}; int i = int(s); float f = fract(s);
    vec3 a = uSpine[i].xyz, b = uSpine[i + 1].xyz, T = normalize(mix(b - uSpine[max(i - 1, 0)].xyz, uSpine[min(i + 2, ${SPINE - 1})].xyz - a, f)), X = normalize(cross(vec3(0.0, 1.0, 0.0), T)), U = cross(T, X);
    p = mix(a, b, f) + X * p.x + U * p.y - aRoot.xyz; n = X * n.x + U * n.y + T * n.z;
    return;
  }
  if (uIs < 0.5) {        // a Sootwing: aMore.x how far its wings are up
    if (aMat.x > 0.6) { float beat = aMore.x * (aMat.x > 0.8 ? 1.0 : 0.82) * sign(position.x); p.y -= 0.0055 * aRoot.w; spin(p.xy, beat); spin(n.xy, beat); p.y += 0.0055 * aRoot.w; }
  } else if (uIs > 1.5 && uIs < 2.5) {      // an Inklet: a wave runs down it (aMore: how far on, how strong), and it curves into a turn
    float z = p.z / aRoot.w, back = 0.022 - z, q = back * back * step(0.0, back), k = aMore.y * (0.0008 + 2.4 * q), w = aMore.x + z * 92.0;
    p.x += (k * sin(w) + aMore.z * (z * z) * 5.0) * aRoot.w; spin(n.zx, k * 92.0 * cos(w) + aMore.z * z * 10.0);
  }
  if (uIs < 1.5 || uIs > 2.5) { spin(p.xy, aTurn.z); spin(n.xy, aTurn.z); }
  spin(p.zy, aMore.w); spin(n.zy, aMore.w);
}
void main() {`;
const WORN = /* glsl */`
uniform float uIs, uT; uniform vec3 uPulse;
centroid varying vec3 vOwn; centroid varying vec2 vWorn; varying float vDown;
void main() {`;
const MARKINGS = /* glsl */`vec3 tint = vTint; float lamp = 0.0, dew = 1.0, part = vLife.z, own = vLife.w;
  if (part > 0.9 && !gl_FrontFacing && (uIs > 3.5 || abs(uIs - 1.5) < 1.0)) discard;      // (only the outside of what the water half hides, or it would show twice over)
  { vec4 grit = texture2D(uNoise, (vOwn.xz + vOwn.y * vec2(0.7, 0.4)) * 26.0); float u = uv.y, h = uv.x;
  if (uIs > 0.5) { n = normalize(mix(normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), n, uIs > 3.5 ? 0.06 : uIs > 1.5 && uIs < 2.5 ? 0.35 : 0.2)); skin.b = mix(0.5, skin.b, 0.25); }      // (smooth and wet, all but the moths)
  if (abs(part - 0.2) < 0.05) { tint = vec3(0.02, 0.022, 0.025); dew = 2.5; }
  else if (uIs < 0.5) {
    if (part > 0.6) {     // a wing: dusty bands, scales running out along it, a chequered hem, and an eye
      float x = h * 0.5 + 0.5, fore = step(0.8, part), line = u + 0.05 * sin(x * 8.0 + fore * 2.0) + 0.09 * (grit.r - 0.5), band = 0.5 + 0.5 * cos(line * 19.0), hem = smoothstep(0.82, 0.96, max(u, x * 0.98));
      tint *= 0.62 + 0.5 * band + 0.55 * (grit.b - 0.5); tint = mix(tint, tint * vec3(0.55, 0.5, 0.5), smoothstep(0.12, 0.0, abs(line - 0.8)) * 0.8);
      tint *= 1.0 - 0.35 * smoothstep(0.09, 0.0, abs(fract(x * 6.0 + 0.3 * u) - 0.5)) * near;
      tint = mix(tint, vec3(0.5, 0.44, 0.35) * (0.35 + 0.9 * step(0.5, fract((u > x ? x * 5.0 : u * 7.0)))), hem * 0.6);
      vec2 q = vec2(u - mix(0.6, 0.56, fore), (x - mix(0.56, 0.5, fore)) * 0.56); float d = length(q) * (1.0 + 0.12 * (grit.g - 0.5)) / mix(0.2, 0.155, fore), px = 0.05 + fwidth(d);
      vec3 spot = mix(vec3(0.05, 0.04, 0.045), vec3(0.5, 0.41, 0.28), smoothstep(0.42 - px, 0.42 + px, d)); spot = mix(spot, vec3(0.07, 0.055, 0.055), smoothstep(0.66 - px, 0.66 + px, d)); spot = mix(spot, vec3(0.56, 0.48, 0.36), smoothstep(0.86 - px, 0.86 + px, d));
      tint = mix(spot, tint, smoothstep(1.0 - px, 1.0 + px, d));
      lamp = vWorn.x * (smoothstep(0.34, 0.5, d) * smoothstep(0.76, 0.58, d) * 0.62 + 0.1 * smoothstep(0.8, 0.92, d) * smoothstep(1.08, 0.94, d) + 0.07 * exp(-d * d * 0.7));
    } else if (part > 0.3) tint = mix(tint * (0.5 + 0.6 * grit.b + 0.35 * smoothstep(0.3, 0.0, abs(fract(u * 9.0) - 0.5)) * step(u, 0.55)), vec3(0.36, 0.3, 0.22) * (0.5 + 0.8 * grit.b), smoothstep(0.1, 0.04, abs(u - 0.84)) * 0.8);    // furred, with a pale ruff
    else if (abs(h) > 0.2 && fract(u * 15.0 + abs(h) * 0.8) > mix(0.5, 1.1, 1.0 - near)) discard;     // a feathered feeler
  } else if (uIs < 1.5) { if (part > 0.8) { tint = mix(tint * 0.8, vec3(0.55, 0.6, 0.58), smoothstep(0.1, -0.5, h) * 0.8); tint = mix(tint, vec3(0.6, 0.6, 0.5), smoothstep(0.12, 0.05, abs(vOwn.x) * 320.0) * step(0.0, h) * 0.6); } else tint *= 0.5; }
  else if (uIs < 2.5) {
    if (part > 0.9) {     // ink on top, pale under, starred; and the lit line down its side
      tint = mix(vec3(0.34, 0.36, 0.35), tint * (0.35 + 0.6 * grit.g), smoothstep(-0.75, -0.3, h + 0.2 * (grit.r - 0.5)));
      tint += vec3(0.16, 0.3, 0.38) * smoothstep(0.74, 0.86, texture2D(uNoise, vOwn.xz * vec2(44.0, 34.0)).b) * smoothstep(0.0, 0.5, h) * near;
      float wave = 0.5 + 0.5 * sin(u * 8.0 - uT * 2.0 + own * 40.0), spot = length(vec2((fract(u * 21.0) - 0.5) * 3.7, (h - 0.12) * 3.4)), dots = mix(0.5 * smoothstep(0.24, 0.06, abs(h - 0.12)), smoothstep(1.35, 0.5, spot), near);
      lamp = vWorn.x * (dots * (0.55 + 0.9 * wave * wave) + 0.1 * smoothstep(0.7, 0.0, abs(h - 0.12))) * smoothstep(0.1, 0.17, u) * smoothstep(1.0, 0.9, u);
    } else if (part > 0.6) { tint *= 0.8 + 0.5 * h; lamp = 0.16 * h * h * vWorn.x; }
  } else if (uIs < 3.5) {
    if (part > 0.95) {    // the shell: growth rings, a pale band that winds with it, and moss where the rain falls
      float fine = u * 420.0 + 2.0 * grit.r, age = 0.8 + 0.22 * sin(fine) * smoothstep(2.2, 0.6, fwidth(fine)) + 0.16 * sin(u * 44.0 + 2.0 * grit.g);
      tint = mix(tint * 0.75, vec3(0.62, 0.53, 0.38), smoothstep(0.34, 0.12, abs(h - 0.2)) * 0.8) * age * (0.7 + 0.6 * grit.g);
      float green = smoothstep(0.52, 0.68, n.y * 0.5 + 0.5 * grit.r); tint = mix(tint, vec3(0.13, 0.155, 0.075) * (0.5 + 1.4 * grit.b), green * 0.85); dew = 1.0 - 0.85 * green;
    } else if (part > 0.85) dew = 0.0;
    else if (part > 0.6) { tint = vec3(0.15, 0.18, 0.08) * (0.7 + 0.8 * u); dew = 0.2; }
    else { tint = mix(tint * 0.5, vec3(0.5, 0.45, 0.36), smoothstep(0.5, 0.0, h) * 0.45) * (0.65 + 0.7 * grit.b); dew = 2.4; }
  } else {
    if (part > 0.9) {     // the Lull: near black, clouded, paler under; a mouth; and its lamps, each a soft round light in a darker ring
      float cloud = texture2D(uNoise, vec2(u * 5.0, h * 0.22 + 0.4)).r; tint = mix(vec3(0.16, 0.18, 0.17), tint * (0.35 + 1.1 * smoothstep(0.35, 0.65, cloud + 0.2 * (grit.g - 0.5))), smoothstep(-0.8, -0.25, h));
      tint *= 1.0 - 0.8 * smoothstep(0.1, 0.0, abs(h + 0.22 - u * 6.0)) * step(u, 0.04);
      float c = u * 17.0, at = (floor(c) + 0.5) / 17.0, r = length(vec2(fract(c) - 0.5, (h - 0.16) * 0.34)) * 58.8, big = mix(0.75, 1.0, smoothstep(0.9, 0.5, u)), beat = 0.5 + 0.5 * cos(at * 13.0 - uT * 1.5);
      float in_ = smoothstep(0.06, 0.09, u) * smoothstep(0.93, 0.88, u); r /= big; tint *= 1.0 - 0.6 * in_ * smoothstep(10.5, 8.0, r);
      lamp = vWorn.x * in_ * (smoothstep(8.0, 2.0, r) * 1.5 + exp(-r * r * 0.01) * 0.4) * (0.45 + 0.75 * beat * beat);
    } else { tint *= 0.7 + 0.4 * abs(h); lamp = 0.07 * h * vWorn.x; }
  } }`;
function taught(material, name, spine) {
  let v = material.vertexShader, f = material.fragmentShader;
  v = swap(v, 'void main() {', '#define LIVING\n' + MIRE + MOVE);
  v = swap(v, 'if (uPosed > 0.5) { float r = aTurn.z; p.xy = mat2(cos(r), sin(r), -sin(r), cos(r)) * p.xy; }', 'move(p, n);');
  v = swap(v, 'gl_Position = projectionMatrix * mvPosition;', 'gl_Position = projectionMatrix * mvPosition; vOwn = position; vWorn = vec2(uIs > 1.5 && uIs < 2.5 ? aTurn.z : aMore.y, 0.0); vDown = tide(length(at.xz)) - at.y;');
  f = swap(f, 'void main() {', WORN);
  f = swap(f, 'vec3 tint = vTint;', MARKINGS);
  f = swap(f, '* (1.0 - 0.6 * old);', '* (1.0 - 0.6 * old) * dew;');
  f = swap(f, 'col = mix(col, uMist * uMistLit.x + vBelow * 1.4 * uMistLit.y, vAir.y);', 'col += uGlow * uEmit * lamp + uPulse * 0.22 * smoothstep(0.0011, 0.0, abs(vDown)) * near; col = mix(col, uMist * uMistLit.x + vBelow * 1.4 * uMistLit.y, vAir.y);');   // (and a thread of light where the water meets it)
  // drawn over the water, it sinks into it as the ground does (mire-water.js `take`)
  f = swap(f, 'gl_FragColor = vec4(mix(col, uHaze, vAir.x), solid);', 'float slant = max(0.22, abs(eye.y)); gl_FragColor = vec4(mix(col, uHaze, vAir.x), vDown > 0.0 ? exp(-vDown / slant * 26.0) * (0.95 - 0.75 * pow(1.0 - abs(eye.y), 3.6)) : 1.0);');
  material.vertexShader = v; material.fragmentShader = f; material.name = 'mire animal'; material.transparent = true;
  Object.assign(material.uniforms, { uIs: { value: NAMES.indexOf(name) }, uSpine: { value: spine } });
}

// --- the lights, and the marks they leave
const GLIMMERS = 40, HALOS = 14, TRAIL = 220;
const LIGHTS_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
${MIRE}
uniform float uScale; attribute vec4 aAt; attribute vec3 aHow; varying float vOn, vTeal, vFlat;    // where, how bright; how big, teal or not, and whether it is another's reflection
void main() {
  vec3 p = aAt.xyz; float size = aHow.x, lies = tide(length(p.xz)); vOn = aAt.w; vTeal = aHow.y; vFlat = aHow.z;
  if (aHow.z > 0.5) {      // the spot on the water where the eye sees it mirrored
    vec3 m = vec3(p.x, 2.0 * lies - p.y, p.z); float t = clamp((cameraPosition.y - lies) / max(1e-3, cameraPosition.y - m.y), 0.0, 1.0);
    p = mix(cameraPosition, m, t); p.y = lies + 0.0006; size *= t; p.xz += (texture2D(uNoise, p.xz * 1.3 + uT * 0.03).rg - 0.5) * 0.02;
    vOn *= 0.14 + 0.6 * pow(1.0 - normalize(cameraPosition - p).y, 3.0);
  } else vOn *= exp(-max(0.0, lies - p.y) * 34.0);
  vec4 mvPosition = viewMatrix * vec4(p, 1.0); vOn *= 1.0 - hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition; gl_PointSize = vOn > 0.004 ? size * uScale / -mvPosition.z : 0.0;
  #include <logdepthbuf_vertex>
}`;
const LIGHTS_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uNectar, uPulse; uniform float uEmit; varying float vOn, vTeal, vFlat;
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = (gl_PointCoord - 0.5) * 2.0; q.x *= 1.0 + 1.1 * vFlat; float d = length(q), a = max(0.0, exp(-d * d * 5.0) - 0.007);
  vec3 c = mix(mix(uNectar, vec3(1.0, 0.9, 0.6), smoothstep(0.35, 0.0, d)) * (a + (1.0 - vFlat) * smoothstep(0.24, 0.05, d) * 1.6), uPulse * a * 0.5, vTeal);
  gl_FragColor = vec4(c * vOn * uEmit, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// aKind: 0 a Skater's feet on the water · 1 the wake of what swims · 2 a Siltback's trail · 3 the shade under a body
const MARKS_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
${MIRE}
attribute vec4 aAt, aHow; attribute vec2 aSlope;   // where, how big; its kind, turned, how strong (a trail: when it was laid), its pose
varying vec2 vQ; varying vec4 vHow; varying vec3 vLight; varying vec2 vMoonAt; varying float vGlint;
void main() {
  float s = sin(aHow.y), c = cos(aHow.y); vec2 q = position.xz * aAt.w, on = vec2(c * q.x + s * q.y, c * q.y - s * q.x);
  vec3 p = vec3(aAt.x + on.x, aAt.y + dot(on, aSlope), aAt.z + on.y);
  vQ = position.xz; vHow = aHow; vMoonAt = vec2(c * uMoonDir.x - s * uMoonDir.z, s * uMoonDir.x + c * uMoonDir.z); vGlint = aAt.x * 37.0 + aAt.z * 53.0;
  vec4 way = waysAt(aAt.xz), w = texture2D(uWeave, onMap(aAt.xz)); float lives = way.a * (1.0 - sourAt(way.b)) * (1.0 - w.b);
  vLight = vec3(lives, w.r, uT - aHow.z);
  vec4 mvPosition = viewMatrix * vec4(p, 1.0); vLight.xy *= 1.0 - hazeAt(-mvPosition.z); vHow.z = aHow.x > 1.5 && aHow.x < 2.5 ? smoothstep(42.0, 8.0, vLight.z) * step(0.0, vLight.z) : aHow.z;
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const MARKS_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uMoon, uPulse, uSky; uniform float uEmit, uT; uniform sampler2D uNoise;
varying vec2 vQ; varying vec4 vHow; varying vec3 vLight; varying vec2 vMoonAt; varying float vGlint;
void main() {
  #include <logdepthbuf_fragment>
  vec3 c = vec3(0.0); float dark = 0.0;
  if (vHow.x < 0.5) {      // each foot presses a dimple in the water's skin: dark in the middle, a bright lip on the moon's side, a touch of light under it
    vec2 q = vec2(abs(vQ.x), vQ.y) * 0.02;
    for (int i = 0; i < 3; i++) {
      vec2 foot = i == 0 ? mix(vec2(0.0152, 0.0018), vec2(0.0112, -0.0102), vHow.w) : i == 1 ? mix(vec2(0.0092, -0.0155), vec2(0.0104, -0.0135), vHow.w) : vec2(0.0048, 0.0096);
      vec2 d = (q - foot) / (i == 2 ? 0.0021 : 0.0034); d.x *= sign(vQ.x + 1e-5); float l = length(d), lip = smoothstep(0.34, 0.0, abs(l - 0.82)), side = max(0.0, dot(d / (l + 1e-3), normalize(vMoonAt)));
      dark = max(dark, 0.7 * exp(-l * l * 2.4)); c += lip * (uMoon * 0.13 * (0.06 + side * side) + uPulse * uEmit * (0.03 + 0.2 * vLight.x));
    }
    c *= vHow.z; dark *= vHow.z;
  } else if (vHow.x < 1.5) {     // a V that opens behind it, two bright lines and fainter ones inside them
    float back = 0.9 - vQ.y, out_ = abs(vQ.x), at = max(back, 0.0), arm = out_ - 0.26 * at - 0.11 * sqrt(at), on = smoothstep(0.0, 0.16, back) * smoothstep(1.85, 0.3, back) * vHow.z, wide = 0.016 + 0.035 * at;
    float torn = texture2D(uNoise, vec2(vQ.x * 0.35, vQ.y * 0.6) + vGlint).g, crest = exp(-arm * arm / (wide * wide)) + 0.45 * exp(-pow((arm + 0.05 + 0.09 * at) / wide, 2.0));
    float within = smoothstep(0.0, -0.12, arm) * (0.5 + 0.5 * sin(at * 34.0 - out_ * 9.0 + 4.0 * torn)) * exp(-at * 2.4) * smoothstep(0.1, 0.5, at);
    dark = 0.4 * on * exp(-pow((arm + 0.06) / wide, 2.0));
    c = on * (crest * (0.15 + 0.95 * smoothstep(0.35, 0.68, torn)) + 0.3 * within) * (uPulse * uEmit * (0.05 + 0.4 * vLight.x) + uSky * 0.06);
  } else if (vHow.x < 2.5) {     // wet, faintly shining; sparks in it when a pulse goes by
    float side = smoothstep(1.0, 0.35, abs(vQ.x)) * (1.0 - abs(vQ.y)); vec4 g = texture2D(uNoise, vQ * 0.11 + vGlint);
    float spark = smoothstep(0.62, 0.8, g.b) * (0.6 + 0.4 * sin(uT * 3.0 + g.r * 40.0));
    c = side * vHow.z * (uSky * (0.02 + 0.08 * g.g) + uMoon * 0.04 * g.g + uPulse * uEmit * (0.05 + 1.5 * vLight.y) * (0.12 + 2.2 * spark)); dark = side * vHow.z * 0.22;
  } else dark = vHow.z * smoothstep(1.0, 0.15, length(vQ));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.a = dark;
}`;

const WET = 0.007;                  // m: the shallowest a Skater stands on or an Inklet swims in
const GUESTS = 3;                   // the most Sootwings round the jelly at once
const ROOST = 7;                    // how many of them sit up in the dead trees
const _grad = new THREE.Vector2(), _view = new THREE.Frustum(), _vp = new THREE.Matrix4(), _ball = new THREE.Sphere(new THREE.Vector3(), 0.12);

export class MireAnimals {
  constructor(mire) {
    this.mire = mire; this.t = 0; this.frame = 0;
    this.random = rng(mire.seed * 131 + 61);
    this.visits = 0; this.taken = 0; this.strokes = 0; this.caught = 0; this.fed = 0; this.passes = 0; this.flushed = 0;   // (stories count these)
    this.places();
    this.spine = Array.from({ length: SPINE }, () => new THREE.Vector4());
    this.herds = NAMES.map((name) => {
      const kind = KINDS[name], M = livingMesh({ ...kind, posed: true, bend: 0, veins: [0, 0] }, mire.uniforms, kind.many, this.random), more = new THREE.InstancedBufferAttribute(new Float32Array(kind.many * 4), 4).setUsage(THREE.DynamicDrawUsage);
      taught(M.mesh.material, name, this.spine);
      M.mesh.geometry.setAttribute('aMore', more); M.mesh.geometry.instanceCount = kind.many; M.mesh.name = name; M.mesh.renderOrder = -1; mire.root.add(M.mesh);
      const list = Array.from({ length: kind.many }, (_, i) => ({ name, i, x: 0, y: 0, z: 0, yaw: this.random() * TAU, pose: 0, roll: 0, size: 0.88 + this.random() * 0.3, seed: this.random(), show: 0, vx: 0, vz: 0, vy: 0, wait: this.random() * 3, tx: 0, ty: 0, tz: 0, scare: 0, sx: 0, sz: 0, a: 0, b: 0, c: 0, pitch: 0, mode: '', left: 0, calm: 0, down: 0, lit: 0, prey: null, lure: null, turn: 1, air: 0, px: 0, pz: 0, hunger: 8 + this.random() * 25, laid: 0, was: false, gone: false }));
      return { name, list, more, ...M };
    });
    this.byName = Object.fromEntries(this.herds.map((h) => [h.name, h.list]));
    this.shoals = Array.from({ length: KINDS.skater.many / 6 }, () => ({ x: 9, z: 9 }));
    this.eel = { yaw: 0, goal: null, y: 0, up: 0, lit: 0, look: 0, bored: 0, visit: 12, phase: 0, seen: 0, turn: 1, v: 0.2, wake: 0 };
    this.makeLights(); this.makeMarks();
    this.triangles = this.herds.reduce((n, h) => n + h.triangles * h.list.length, 0) + 2 * this.many;
    this.reset(mire.start);
  }

  // where each kind can live, once
  places() {
    const { land, spots } = this.mire, STEP = 0.09, clean = (x, z) => land.sour(x, z) < 0.2;
    this.pools = []; this.deeps = []; this.banks = []; this.perches = [];
    for (let x = -PLAY + 0.15; x < PLAY - 0.1; x += STEP) for (let z = -PLAY + 0.15; z < PLAY - 0.1; z += STEP) {
      const y = land.at(x, z), p = { x, y, z };
      if (y < -0.018 && clean(x, z)) this.pools.push(p);
      if (y > 0.018 && y < 0.2 && land.slope(x, z) < 0.55 && Math.hypot(x, z) > 0.75) this.banks.push(p);
      if (y < -0.034 && clean(x, z) && land.at(x + 0.06, z) < -0.03 && land.at(x - 0.06, z) < -0.03 && land.at(x, z + 0.06) < -0.03 && land.at(x, z - 0.06) < -0.03 && !this.deeps.some((q) => Math.hypot(q.x - x, q.z - z) < 0.3)) this.deeps.push(p);
    }
    // a plant with a `perch` (how far up it, 0..1) is one a Sootwing will sit on (mire-plants.js)
    for (const [name, kind] of Object.entries(MIRE_PLANTS)) if (kind.perch) { const s = spots[name] || []; for (let i = 0; i < s.length; i += 8) if (s[i + 3] > 0.6 && Math.hypot(s[i], s[i + 2]) > 0.8) this.perches.push({ x: s[i], y: s[i + 1] + kind.tall * s[i + 3] * kind.perch, z: s[i + 2] }); }
    // the dead trees, and where a Sootwing can sit in each: on its arms, where the lichen hangs from them
    this.trees = this.mire.snags.map((s) => ({ x: s.x, y: s.y, z: s.z, tall: s.tall, up: 0, sits: [] })); const B = spots.beardlichen;
    for (let i = 0; i < B.length; i += 8) { let near = 0.7, tree = null; for (const s of this.trees) { const d = Math.hypot(B[i] - s.x, B[i + 2] - s.z); if (d < near) { near = d; tree = s; } } if (tree && B[i + 1] - tree.y > 0.1) tree.sits.push({ x: B[i], y: B[i + 1] + 0.012, z: B[i + 2], tree }); }
    for (const s of this.trees) { const low = s.sits.filter((p) => p.y - s.y < 0.5); if (low.length > 1) s.sits = low; }      // (low enough to be seen from over the jelly)
    this.trees = this.trees.filter((s) => s.sits.length > 1);
    if (this.perches.length < 40) for (const p of this.banks) this.perches.push(p);
  }
  // one of a list, at least `near` and at most `far` from (x, z); the nearest it tried if none is
  pick(list, x, z, near, far) {
    let best = list[0], off = 1e9;
    for (let i = 0; i < 24 && list.length; i++) { const p = list[(this.random() * list.length) | 0], d = Math.hypot(p.x - x, p.z - z), o = Math.max(near - d, d - far, 0); if (o < off) { off = o; best = p; if (!o) break; } }
    return best;
  }

  reset(P) {
    for (const s of this.shoals) this.gather(s, P.x, P.z, 0.35);
    for (const h of this.herds) for (const a of h.list) if (h.name !== 'lull') { this.settle(a, P.x, P.z, 0.3); a.show = 1; }
    for (const g of this.glimmers) this.roost(g, P.x, P.z);
    const E = this.eel, at = this.pick(this.deeps, P.x, P.z, 1.3, 2.6) || { x: 0, z: 0 };
    Object.assign(E, { goal: null, up: 0, look: 0, bored: 0, visit: 12, seen: 0 });
    this.spine.forEach((p, i) => p.set(at.x + i * 0.002, this.floorAt(at.x, at.z) - 0.06, at.z, 0));
    this.markAt.array.fill(0, this.trailFrom * 8); for (let i = 0; i < TRAIL; i++) this.markAt.array[(this.trailFrom + i) * 8 + 6] = 1e6;
    this.markAt.needsUpdate = true;
  }
  // the dead tree nearest (x, z) that nothing has just put them up from, within `far`
  tree(x, z, far) { let got = null; for (const s of this.trees) { const d = Math.hypot(s.x - x, s.z - z); if (d < far && s.up <= 0) { far = d; got = s; } } return got; }
  // something has disturbed a dead tree: everything that sat in it goes up at once, round it and round it, and off to another
  flush(s) {
    if (s.up > 0) return; s.up = 9;
    for (const a of this.byName.sootwing) if (a.tree === s && a.mode === 'rest') { a.mode = 'flush'; a.left = 1.6 + 1.4 * a.seed; a.turn = a.seed < 0.5 ? -1 : 1; a.c = Math.atan2(a.z - s.z, a.x - s.x); a.vy = 0.3; this.flushed++; }
  }
  gather(s, x, z, near) { const p = this.pick(this.pools, x, z, near, KINDS.skater.far * 0.85); if (p) { s.x = p.x; s.z = p.z; } }
  // a new place for it, `near` (m) or more from (x, z). It grows in there (`show`)
  settle(a, x, z, near = KINDS[a.name].far * 0.64) {
    const W = a.name === 'skater' ? this.shoals[(a.i / 6) | 0] : null;
    let p = W || this.pick(a.name === 'inklet' ? this.pools : a.name === 'siltback' ? this.banks : this.perches, x, z, near, KINDS[a.name].far * 0.93) || { x, y: 0, z };
    a.x = p.x; a.z = p.z;
    if (W) for (let i = 0; i < 8; i++) { const b = this.random() * TAU, d = 0.04 + 0.16 * this.random(); if (this.wet(p.x + Math.cos(b) * d, p.z + Math.sin(b) * d) > WET) { a.x = p.x + Math.cos(b) * d; a.z = p.z + Math.sin(b) * d; break; } }
    a.px = p.x; a.pz = p.z; a.tx = a.x; a.tz = a.z; a.ty = a.y = p.y; a.vx = a.vz = a.vy = a.air = a.scare = a.calm = a.down = a.left = 0; a.prey = a.lure = a.tree = null; a.mode = a.name === 'sootwing' ? 'rest' : 'swim'; a.show = 0; a.wait = 1 + this.random() * 5;
    if (a.name === 'siltback') a.pose = 1;
    const s = a.name === 'sootwing' && a.i < ROOST && this.tree(x, z, KINDS.sootwing.far * 0.93); if (s) { p = s.sits[(this.random() * s.sits.length) | 0]; a.tree = s; a.x = a.tx = p.x; a.y = a.ty = p.y; a.z = a.tz = p.z; }
  }

  floorAt(x, z) { return this.mire.land.at(x, z); }
  // how deep clean water stands here; 0 where it is sour, or past the edge
  wet(x, z) { return Math.abs(x) > PLAY - 0.05 || Math.abs(z) > PLAY - 0.05 || this.mire.sour(x, z) > 0.25 ? 0 : this.mire.deep(x, z); }
  // which way the ground falls (unit), into _grad
  downhill(x, z) { const L = this.mire.land, d = 0.05; return _grad.set(L.at(x - d, z) - L.at(x + d, z), L.at(x, z - d) - L.at(x, z + d)).normalize(); }
  // is the Lull going by here?
  hush(x, z) { if (this.eel.up < 0.5) return false; for (let i = 0; i < SPINE; i += 6) { const p = this.spine[i]; if ((p.x - x) ** 2 + (p.z - z) ** 2 < 0.075) return true; } return false; }
  // what frightens it: a bug, or the fear one leaves in the Weave. Each looks round ten times a second
  look(a, dt, bugs) {
    a.scare = Math.max(0, a.scare - dt);
    if ((this.frame + a.i) % 6) return;
    const W = this.mire.weave;
    if (W.read(W.fear, a.x, a.z) > 0.25) { if (a.scare <= 0) { const b = this.random() * TAU; a.sx = a.x + Math.cos(b) * 0.1; a.sz = a.z + Math.sin(b) * 0.1; } a.scare = 1.4; }
    let near = 0.1;
    for (const e of bugs) if (!e.dead && !e.proxy) { const d = (e.pos.x - a.x) ** 2 + (e.pos.z - a.z) ** 2; if (d < near) { near = d; a.scare = 1.6; a.sx = e.pos.x; a.sz = e.pos.z; } }
  }
  face(a, yaw, rate, dt) { const d = wrap(yaw - a.yaw); a.yaw += d * ease(rate, dt); return d; }

  // --- one step each ---
  sootwing(a, dt, J, ctx) {
    const M = this.mire, dx = a.x - J.x, dz = a.z - J.z, near = Math.hypot(dx, dz);
    a.calm = Math.max(0, a.calm - dt);
    if (a.mode === 'rest') {
      a.wait -= dt; a.vx = a.vz = a.vy = 0; a.x = a.tx; a.y = a.ty; a.z = a.tz;
      a.pose += (0 - a.pose) * ease(5, dt); a.a *= Math.exp(-6 * dt); a.roll *= Math.exp(-8 * dt); a.pitch *= Math.exp(-8 * dt);
      a.lit += ((near < 0.45 ? 0.45 : 0.1) - a.lit) * ease(1.5, dt);
      const s = a.tree; if (s && (a.scare > 0 || (Math.hypot(s.x - J.x, s.z - J.z) < 0.6 && ctx.speed > 0.05) || M.sigh.at(a.x, a.z) > 0.55)) { this.flush(s); if (a.mode !== 'rest') return; }
      if (a.scare > 0) this.perch(a, a.x + (a.x - a.sx) * 4, a.z + (a.z - a.sz) * 4, 0.5);
      else if (a.calm <= 0 && this.guests < GUESTS && (near < 0.34 || (near < 1 && this.random() < dt * 0.07))) { a.mode = 'guest'; a.left = 7 + this.random() * 8; a.turn = this.random() < 0.5 ? -1 : 1; a.c = Math.atan2(dz, dx); this.guests++; this.visits++; }
      else if (near < 0.13) this.perch(a, a.x + dx * 3, a.z + dz * 3, 0.45);
      else if (a.wait <= 0) { const lure = this.random() < 0.55 && this.lureBy(a); if (lure) { a.mode = 'lure'; a.lure = lure; a.left = 0; a.wait = 16; } else this.perch(a, a.x, a.z, 0.7); }
      return;
    }
    let tx = a.tx, ty = a.ty, tz = a.tz, most = 0.3;
    if (a.mode === 'guest') {
      a.left -= dt; a.c += a.turn * dt * (1.7 + 0.6 * Math.sin(this.t * 0.9 + a.seed * 30));
      const r = 0.125 + 0.035 * Math.sin(this.t * 1.3 + a.seed * 20);
      tx = J.x + Math.cos(a.c) * r; tz = J.z + Math.sin(a.c) * r; ty = J.y + 0.085 + 0.035 * Math.sin(this.t * 1.9 + a.seed * 50); most = 0.42;
      if (a.left <= 0 || a.scare > 0 || near > 1.2) { a.calm = 14 + this.random() * 10; this.perch(a, a.x + dx * 2, a.z + dz * 2, 0.6); }
    } else if (a.mode === 'flush') {
      const s = a.tree, r = 0.16 + 0.16 * a.seed + 0.04 * Math.sin(this.t * 2 + a.seed * 30); a.left -= dt; a.c += a.turn * dt * (2.6 + a.seed);
      tx = s.x + Math.cos(a.c) * r; tz = s.z + Math.sin(a.c) * r; ty = Math.max(s.y, 0) + 0.2 + 0.24 * a.seed; most = 0.62;
      if (a.left <= 0) this.perch(a, a.x, a.z, 0.9);
    } else if (a.mode === 'lure') {
      const L = a.lure, over = L.bites ? 0.02 : 0.04, r = L.bites ? Math.max(0.012, 0.07 - a.left * 0.02) : 0.05; a.c += a.turn * dt * 2.6; a.wait -= dt;
      tx = L.at.x + Math.cos(a.c) * r; tz = L.at.z + Math.sin(a.c) * r; ty = (L.at.y ?? this.floorAt(L.at.x, L.at.z)) + (L.bites ? (L.at.size || 1) * 0.05 : 0) + over;
      if (Math.hypot(a.x - L.at.x, a.z - L.at.z) < 0.12) a.left += dt;
      if (L.bites && a.left > 3) { this.eaten(a, L.at, J); return; }
      if (a.wait <= 0 || a.scare > 0) this.perch(a, a.x, a.z, 0.7);
    } else if (Math.hypot(tx - a.x, tz - a.z) < 0.02 && Math.abs(a.y - ty) < 0.012) { a.mode = 'rest'; a.wait = 9 + this.random() * 22; return; }
    const flit = this.t * 5 + a.seed * 60, px = tx - a.x, pz = tz - a.z, d = Math.hypot(px, pz) + 1e-5, land = a.mode === 'fly' ? smooth(0.02, 0.2, d) : 1, go = Math.min(most, d * 4), k = ease(4.5, dt);
    a.vx += (px / d * go + Math.sin(flit) * 0.075 * land - a.vx) * k; a.vz += (pz / d * go + Math.cos(flit * 0.81) * 0.075 * land - a.vz) * k;
    const ground = Math.max(this.floorAt(a.x, a.z), M.level(a.x, a.z)), up = a.mode === 'fly' ? ty + Math.min(0.12, d * 0.5) : ty;
    a.vy += (clamp((Math.max(up, a.mode === 'fly' && d < 0.05 ? -9 : ground + 0.03) - a.y) * 4, -0.25, 0.3) + Math.sin(flit * 1.3) * 0.03 * land - a.vy) * k;
    a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
    // wings: a few strong beats, then a moment's glide
    const glide = smooth(0.55, 0.8, Math.sin(this.t * 2.1 + a.seed * 70)) * land; a.b += dt * (46 + 10 * a.seed); a.a += ((0.3 + 0.95 * Math.sin(a.b)) * (1 - glide) + 0.32 * glide - a.a) * ease(40, dt); a.y -= Math.cos(a.b) * 0.05 * dt * (1 - glide);
    a.pose += (1 - a.pose) * ease(10, dt); a.roll += (clamp(-this.face(a, Math.atan2(a.vx, a.vz), 6, dt) * 0.8, -0.7, 0.7) - a.roll) * k; a.pitch += (0.25 + a.vy - a.pitch) * k;
    a.lit += ((a.mode === 'fly' ? 0.25 : a.mode === 'flush' ? 1.7 : 1) - a.lit) * ease(a.mode === 'flush' ? 5 : 1.6, dt);
  }
  // off to rest somewhere about `far` from (x, z), away from the jelly
  perch(a, x, z, far) { const s = a.i < ROOST && this.tree(x, z, 1.3), p = s ? s.sits[(this.random() * s.sits.length) | 0] : this.pick(this.perches, x, z, 0.12, far); a.tree = s || null; if (p) { a.mode = 'fly'; a.tx = p.x; a.ty = p.y; a.tz = p.z; a.lure = null; } }
  // a light within its sight: a Wisp, or a plant that shines so it will come
  lureBy(a) {
    const M = this.mire; let best = 1.1, got = null, bites = false;
    for (const w of M.hazards.wisps || []) { const p = w.pos || w, d = Math.hypot(p.x - a.x, p.z - a.z); if (d < best && !w.out) { best = d; got = p; bites = false; } }
    for (const list of [M.beds.gulpers, M.beds.dewhands]) for (const p of list || []) { const d = Math.hypot(p.x - a.x, p.z - a.z); if (d < best) { best = d; got = p; bites = true; } }
    return got && { at: got, bites };
  }
  eaten(a, p, J) {
    const M = this.mire, W = M.weave;
    this.taken++; M.hazards.feed?.(p.x, p.z); W.spot(W.nectar, p.x, p.z, 0.2, 0.8);
    for (let i = 0; i < 12; i++) M.spark(p.x, a.y, p.z, 0.02, i % 3 ? 0 : 2);
    this.settle(a, J.x, J.z);
  }

  skater(a, dt, J, ctx) {
    const M = this.mire, shoal = this.shoals[(a.i / 6) | 0], deep = this.wet(a.x, a.z), jx = a.x - J.x, jz = a.z - J.z, near = Math.hypot(jx, jz);
    a.pose *= Math.exp(-6 * dt); a.wait -= dt; a.calm = Math.max(0, a.calm - dt);
    if (a.air > 0) {      // a leap, over what has run dry
      a.air -= dt; a.vy -= 2.4 * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt; a.pose = 0.6;
      if (a.air <= 0) { a.x = a.tx; a.z = a.tz; a.y = M.level(a.x, a.z); a.vx *= 0.3; a.vz *= 0.3; M.ripples.push(a.x, a.z, 0.02, 0.5); }
      return;
    }
    if (deep < WET * 0.5) { this.leap(a); return; }
    const blow = M.sigh.at(a.x, a.z); if (blow > 0) { const l = Math.hypot(a.x, a.z) + 1e-4; a.vx += a.x / l * blow * 0.4 * dt; a.vz += a.z / l * blow * 0.4 * dt; }     // her deep breath slides them along
    const drag = Math.exp(-2.6 * dt), x = a.x + a.vx * dt, z = a.z + a.vz * dt, still = this.hush(a.x, a.z);
    if (this.wet(x, z) > WET || this.wet(x, z) > deep) { a.x = x; a.z = z; a.vx *= drag; a.vz *= drag; } else { a.vx *= -0.35; a.vz *= -0.35; a.wait = Math.min(a.wait, 0.12); }
    a.y = M.level(a.x, a.z) + 0.0003; a.a = Math.min(1, Math.hypot(a.vx, a.vz) / 0.3);
    const flee = near < 0.24 && Math.abs(J.y - a.y) < 0.15 && (ctx.speed > 0.05 || near < 0.12) && !still;
    if (flee || a.scare > 0) {
      if (a.wait > 0.3) a.wait = this.random() * 0.12;
      if (a.wait <= 0) { const from = a.scare > 0 ? Math.atan2(a.z - a.sz, a.x - a.sx) : Math.atan2(jz, jx); this.stroke(a, from + (this.random() - 0.5) * 1.3, 0.5); a.wait = 0.2 + this.random() * 0.16; a.calm = 2.2 + this.random() * 1.5; }
    } else if (deep < WET * 1.6 && M.land.at(a.x, a.z) > -0.012) { if (a.wait <= 0) { const g = this.downhill(a.x, a.z); this.stroke(a, Math.atan2(g.y, g.x), 0.24); a.wait = 0.35; } }     // the water is drawing off: back down with it
    else if (a.wait <= 0) {
      if (still) a.wait = 0.4;
      else if (a.calm <= 0) {
        const hx = shoal.x - a.x, hz = shoal.z - a.z, d = Math.hypot(hx, hz);
        this.stroke(a, d > 0.17 ? Math.atan2(hz, hx) + (this.random() - 0.5) * 0.7 : this.random() * TAU, d > 0.3 ? 0.36 : 0.16 + this.random() * 0.16);
        a.wait = d > 0.3 ? 0.5 + this.random() * 0.5 : 1.4 + this.random() * 4.5;
      }
    }
    const v = Math.hypot(a.vx, a.vz); if (v > 0.03) this.face(a, Math.atan2(a.vx, a.vz), 16, dt);
  }
  // one pull of the middle legs, along the way nearest `b` that stays on the water
  stroke(a, b, power) {
    for (let i = 0; i < 8; i++) {
      const q = b + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.62, x = Math.cos(q), z = Math.sin(q), far = power / 2.6;
      if (this.wet(a.x + x * far, a.z + z * far) < WET * 1.3 || this.wet(a.x + x * far * 0.5, a.z + z * far * 0.5) < WET * 1.3) continue;
      a.vx = x * power; a.vz = z * power; a.pose = 1; this.strokes++; this.mire.ripples.push(a.x, a.z, 0.013, 0.25 + power * 0.9);
      return;
    }
  }
  leap(a) {
    for (let r = 0.06; r < 0.7; r += 0.05) for (let i = 0; i < 10; i++) {
      const b = i / 10 * TAU + a.seed * 6, x = a.x + Math.cos(b) * r, z = a.z + Math.sin(b) * r;
      if (this.wet(x, z) < WET * 2) continue;
      const time = 0.18 + r * 0.5; a.tx = x; a.tz = z; a.vx = (x - a.x) / time; a.vz = (z - a.z) / time; a.vy = 1.2 * time; a.air = time; a.yaw = Math.atan2(a.vx, a.vz);
      return;
    }
    a.show = Math.min(a.show, 0.5); a.gone = true;     // (none in reach: it settles again elsewhere)
  }

  inklet(a, dt, J, ctx) {
    const M = this.mire, W = M.weave, ground = this.floorAt(a.x, a.z), deep = this.wet(a.x, a.z), jx = a.x - J.x, jz = a.z - J.z, near = Math.hypot(jx, jz), swims = deep > WET, still = this.hush(a.x, a.z);
    if (swims) { a.px = a.x; a.pz = a.z; }
    a.wait -= dt; a.hunger -= dt; a.calm = Math.max(0, a.calm - dt); a.left = Math.max(0, a.left - dt);
    const upset = a.scare > 0 || (near < (a.mode === 'swim' ? 0.17 : 0.3) && (ctx.speed > 0.04 || near < 0.12));
    if (upset && a.calm <= 0) {      // back into the water and down
      const from = a.scare > 0 ? Math.atan2(a.z - a.sz, a.x - a.sx) : Math.atan2(jz, jx);
      a.mode = 'swim'; a.prey = null; a.left = 1.4 + this.random(); a.calm = 0.5; a.wait = 2;
      if (swims) this.course(a, a.x + Math.cos(from) * 0.4, a.z + Math.sin(from) * 0.4, 0.3); else { a.tx = a.px; a.tz = a.pz; }
    }
    if (a.mode === 'rest') { if (a.wait <= 0) { a.mode = 'swim'; a.tx = a.px; a.tz = a.pz; a.wait = 4; } }
    else if (a.prey) {
      const p = a.prey; a.tx = p.x; a.tz = p.z;
      const d = Math.hypot(p.x - a.x, p.z - a.z); if (d < 0.1) a.left = Math.max(a.left, 0.1);
      if (d < 0.034) { this.caught++; a.prey = null; a.hunger = 60 + this.random() * 80; a.wait = 0; M.ripples.push(p.x, p.z, 0.03, 1.1); for (let i = 0; i < 5; i++) M.spark(p.x, p.y + 0.003, p.z, 0.012, 3); W.spot(W.nectar, p.x, p.z, 0.08, 0.2); this.settle(p, J.x, J.z); }
      else if (a.wait <= 0 || p.air > 0 || !swims) { a.prey = null; a.hunger = 9; }
    } else if (a.wait <= 0 || Math.hypot(a.tx - a.x, a.tz - a.z) < 0.025) {
      if (a.mode === 'haul') { a.mode = 'rest'; a.wait = 9 + this.random() * 14; }
      else if (swims && a.hunger <= 0 && !still && this.stalk(a)) a.wait = 5;
      else if (swims && near > 0.4 && this.random() < 0.3 && this.haul(a)) { a.mode = 'haul'; a.wait = 14; }
      else { this.course(a, a.x, a.z, 0.45); a.wait = 3 + this.random() * 4; }
    }
    // go: a turn of the body, then along it
    const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz), off = a.mode === 'rest' ? 0 : wrap(Math.atan2(dx, dz) - a.yaw), rush = a.left > 0 ? 1 : 0;
    const want = a.mode === 'rest' || d < 0.012 || (still && !rush) ? 0 : (swims ? (rush ? 0.3 : a.prey ? 0.06 : 0.085) : rush ? 0.2 : 0.034) * (0.35 + 0.65 * Math.max(0, Math.cos(off)));
    a.vx += (want - a.vx) * ease(want > a.vx ? 5 : 2.2, dt); const swing = clamp(off * 3, -2.6 - 3 * rush, 2.6 + 3 * rush) * (a.vx > 0.004 ? 1 : 0.0); a.yaw += swing * dt; a.c += (clamp(-swing * 0.32, -1, 1) - a.c) * ease(5, dt);
    const x = a.x + Math.sin(a.yaw) * a.vx * dt, z = a.z + Math.cos(a.yaw) * a.vx * dt, there = this.wet(x, z);
    if (there > WET || there > deep || a.mode === 'haul' || !swims) { a.x = x; a.z = z; } else { a.vx *= 0.8; a.yaw += (a.seed > 0.5 ? 2.5 : -2.5) * dt; if (a.wait > 0.5) a.wait = 0.5; }
    // under the water just so far that its back is wet, or walking
    a.down += (((rush || a.prey) && deep > 0.02 ? 1 : 0) - a.down) * ease(3.5, dt);
    const lies = M.level(a.x, a.z) - 0.0083 * a.size - Math.min(0.018, Math.max(0, deep - 0.012)) * a.down, y = Math.max(ground, lies), fx = Math.sin(a.yaw) * 0.022, fz = Math.cos(a.yaw) * 0.022, tip = Math.max(this.floorAt(a.x + fx, a.z + fz), lies) - Math.max(this.floorAt(a.x - fx, a.z - fz), lies);
    a.vy = a.y; a.y += (y - a.y) * ease(14, dt); a.pitch += (Math.atan2(tip, 0.044) + (a.mode === 'rest' ? 0.12 + 0.02 * Math.sin(this.t * 2.2 + a.seed * 9) : 0) - a.pitch) * ease(8, dt);
    a.pose += ((deep > 0.009 && a.mode !== 'rest' ? 0 : 1) - a.pose) * ease(6, dt);
    a.a += dt * (2 + a.vx * (swims ? 95 : 240)); a.b += (clamp(0.12 + a.vx * (swims ? 7 : 11), 0, 1.5) * (a.mode === 'rest' ? 0 : 1) - a.b) * ease(6, dt);
    a.lit += ((a.scare > 0 ? 0 : swims ? 1 - 0.55 * a.down : 0.5) - a.lit) * ease(3, dt);
    if (swims && !a.was && a.vx > 0.06) { M.ripples.push(a.x, a.z, 0.026, 0.9); for (let i = 0; i < 3; i++) M.spark(a.x, a.y + 0.008, a.z, 0.014, 3); }
    a.was = swims; if (swims && a.down < 0.5) M.ripples.push(a.x + fx, a.z + fz, 0.013, a.vx * 9 * dt * (1.2 + Math.sin(a.a)));
  }
  // somewhere it can swim to from here, near (x, z)
  course(a, x, z, far) {
    let best = -1;
    for (let i = 0; i < 14; i++) {
      const b = this.random() * TAU, r = far * (0.25 + 0.75 * this.random()), tx = x + Math.cos(b) * r, tz = z + Math.sin(b) * r;
      let least = 1; for (let k = 1; k <= 4; k++) least = Math.min(least, this.wet(a.x + (tx - a.x) * k / 4, a.z + (tz - a.z) * k / 4));
      const s = (least > WET * 1.5 ? 1 : least > WET ? 0.3 : 0) + this.random() * 0.4;
      if (least > WET && s > best) { best = s; a.tx = tx; a.tz = tz; }
    }
    if (best < 0) { a.tx = a.px; a.tz = a.pz; }
  }
  haul(a) {
    for (let i = 0; i < 14; i++) {
      const b = this.random() * TAU, r = 0.06 + 0.22 * this.random(), x = a.x + Math.cos(b) * r, z = a.z + Math.sin(b) * r, y = this.floorAt(x, z);
      if (y < 0.012 || y > 0.045 || this.mire.land.slope(x, z) > 0.7 || Math.abs(x) > PLAY - 0.1 || Math.abs(z) > PLAY - 0.1 || this.mire.land.sour(x, z) > 0.2) continue;
      a.tx = x; a.tz = z; return true;
    }
    return false;
  }
  stalk(a) { for (const p of this.byName.skater) if (p.air <= 0 && p.show > 0.9 && Math.hypot(p.x - a.x, p.z - a.z) < 0.3 && this.wet((p.x + a.x) / 2, (p.z + a.z) / 2) > WET * 1.5) { a.prey = p; return true; } a.hunger = 5; return false; }

  siltback(a, dt, J) {
    const M = this.mire, W = M.weave, L = M.land, d = Math.hypot(a.x - J.x, a.z - J.z), drowned = M.deep(a.x, a.z) > -0.014;
    if ((d < 0.085 && Math.abs(J.y - a.y) < 0.1) || a.scare > 0) a.left = 2.6; else if (this.hush(a.x, a.z)) a.left = Math.max(a.left, 0.4);
    a.left = Math.max(0, a.left - dt); a.wait -= dt;
    const out = a.left > 0 ? 0 : 1; a.pose += (out - a.pose) * ease(out ? 1.6 : 13, dt);
    if (a.wait <= 0 || (drowned && a.wait > 2.5)) {      // where the moss is fresh, and up out of the water
      a.wait = drowned ? 2 : 6 + this.random() * 8;
      let best = -9;
      for (let i = 0; i < 7; i++) {
        const b = this.random() * TAU, r = 0.06 + this.random() * 0.24, x = a.x + Math.cos(b) * r, z = a.z + Math.sin(b) * r, y = L.at(x, z), s = this.random() * 0.4 + W.read(W.nectar, x, z) + (drowned ? y * 30 : -Math.abs(wrap(Math.atan2(x - a.x, z - a.z) - a.yaw)) * 0.12);
        if (s > best && y > 0.014 && Math.abs(x) < PLAY - 0.05 && Math.abs(z) < PLAY - 0.05 && Math.hypot(x, z) > 0.75 && L.slope(x, z) < 0.6) { best = s; a.tx = x; a.tz = z; }
      }
    }
    const dx = a.tx - a.x, dz = a.tz - a.z, l = Math.hypot(dx, dz), v = (drowned ? 0.024 : 0.0095) * smooth(0.6, 1, a.pose) * (l > 0.012 ? 1 : 0);
    if (v > 0) { a.yaw += clamp(wrap(Math.atan2(dx, dz) - a.yaw), -0.6, 0.6) * dt; a.x += Math.sin(a.yaw) * v * dt; a.z += Math.cos(a.yaw) * v * dt; a.laid += v * dt; if (a.laid > 0.009) { a.laid = 0; this.lay(a); } }
    a.y = L.at(a.x, a.z);
    const e = 0.02, gx = (L.at(a.x + e, a.z) - L.at(a.x - e, a.z)) / (2 * e), gz = (L.at(a.x, a.z + e) - L.at(a.x, a.z - e)) / (2 * e), s = Math.sin(a.yaw), c = Math.cos(a.yaw), k = ease(6, dt);
    a.pitch += (Math.atan(gx * s + gz * c) - a.pitch) * k; a.roll += (Math.atan(gx * c - gz * s) + 0.03 * Math.sin(this.t * 1.4 + a.seed * 9) * a.pose - a.roll) * k;
  }

  // --- the Lull ---
  lull(dt, P, ctx) {
    const E = this.eel, S = this.spine, M = this.mire, head = S[0], dx = P.x - head.x, dz = P.z - head.z, d = Math.hypot(dx, dz), wades = this.wet(P.x, P.z) > 0.012 && P.y < M.level(P.x, P.z) + 0.02;
    E.bored = Math.max(0, E.bored - dt); E.visit -= dt; E.seen = Math.max(0, E.seen - dt);
    if (E.look > 0) { if ((E.look -= dt) <= 0 || d > 1.4) { E.look = 0; E.bored = 30 + this.random() * 20; E.goal = this.pick(this.deeps, P.x, P.z, 1.2, 3); E.visit = 45 + this.random() * 30; } }
    else if (wades && E.bored <= 0 && d < 0.75 && E.up > 0.4) { E.look = 8 + this.random() * 5; E.turn = Math.sin(Math.atan2(dx, dz) - E.yaw) > 0 ? -1 : 1; }
    if (!E.goal || Math.hypot(E.goal.x - head.x, E.goal.z - head.z) < 0.16) {
      if (E.visit <= 0 || (wades && E.bored <= 0 && d < 2.4)) { E.goal = this.pick(this.deeps, P.x, P.z, 0.1, wades ? 0.45 : 0.75); if (d < 0.9) E.visit = 40 + this.random() * 30; }
      else {      // on, more or less ahead
        let best = -9; for (let i = 0; i < 10; i++) { const p = this.deeps[(this.random() * this.deeps.length) | 0]; if (!p) break; const l = Math.hypot(p.x - head.x, p.z - head.z), s = Math.cos(Math.atan2(p.x - head.x, p.z - head.z) - E.yaw) - Math.abs(l - 0.8) - 0.5 * Math.max(0, Math.hypot(p.x - P.x, p.z - P.z) - 2); if (l > 0.3 && s > best) { best = s; E.goal = p; } }
      }
    }
    if (!E.goal) return;
    // it takes its time where it can be seen, and hurries under the ridges
    let want = Math.atan2(E.goal.x - head.x, E.goal.z - head.z);
    if (E.look > 0) want = Math.atan2(dx, dz) + E.turn * clamp(1.75 - (d - 0.2) * 4.5, 0.1, 2.3);        // round it, looking
    else if (d < 0.2 && E.up > 0.5) want = Math.atan2(-dx, -dz) + E.turn * 0.9;
    const deep = this.wet(head.x, head.z), shows = smooth(0.02, 0.032, deep);
    E.up += (shows - E.up) * ease(3, dt); E.lit += ((M.weave.read(M.weave.fear, head.x, head.z) > 0.25 ? 0.15 : E.look > 0 ? 1.25 : 0.9) - E.lit) * ease(1.2, dt);
    E.v += ((shows > 0.5 ? (E.look > 0 ? 0.17 + Math.min(0.12, ctx.speed * 0.3) : 0.19) : 0.34) - E.v) * ease(1.2, dt);
    E.yaw += clamp(wrap(want - E.yaw) * 2.4, -1.5, 1.5) * dt; E.phase += dt * (1.2 + E.v * 17);
    const weave_ = 0.05 * Math.sin(E.phase); head.x += Math.sin(E.yaw + weave_ * 4) * E.v * dt; head.z += Math.cos(E.yaw + weave_ * 4) * E.v * dt;
    if (d < 0.9 && E.up > 0.7 && E.seen <= 0) this.passes++;
    if (d < 0.9 && E.up > 0.7) E.seen = 15;
    const L = 1 / (SPINE - 1), k = ease(4, dt), down = ease(16, dt);
    for (let i = 0; i < SPINE; i++) {
      const p = S[i];
      if (i) { const q = S[i - 1], ax = p.x - q.x, az = p.z - q.z, ay = (p.y - q.y) * 0.5, l = Math.sqrt(ax * ax + az * az + ay * ay) || 1, m = L / l; p.x = q.x + ax * m; p.z = q.z + az * m; }
      // up under the surface where there is depth for it, down in the mud where there isn't
      const at = this.wet(p.x, p.z), up = smooth(0.018, 0.03, at), lies = M.level(p.x, p.z) - (E.look > 0 && i < 9 ? 0.0195 : 0.022) - 0.003 * Math.sin(E.phase * 0.23 + i * 0.16);
      const y = lies * up + (this.floorAt(p.x, p.z) - 0.055) * (1 - up); p.y += (y - p.y) * (y < p.y && at < 0.02 ? down : k); if (at < 0.004) p.y = Math.min(p.y, this.floorAt(p.x, p.z) - 0.02); p.w = up;
      p.y = Math.min(p.y, Math.max(this.floorAt(p.x, p.z), M.level(p.x, p.z)) - 0.0145);   // (hurrying in under a steep bank, its nose never breaks the surface)
    }
    E.shown = 0; for (const p of S) E.shown = Math.max(E.shown, p.w);
    if (E.up > 0.6) M.ripples.push(head.x, head.z, 0.035, E.v * 14 * dt * (1 + 0.5 * Math.sin(E.phase)));
  }

  update(dt, ctx) {
    const P = ctx.P;
    ctx.camera.updateMatrixWorld(); _view.setFromProjectionMatrix(_vp.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse), ctx.camera.coordinateSystem, ctx.camera.reversedDepth);
    this.t += dt; this.frame++;
    this.guests = 0; for (const a of this.byName.sootwing) if (a.mode === 'guest') this.guests++;
    for (const s of this.shoals) if (Math.hypot(s.x - P.x, s.z - P.z) > KINDS.skater.far) this.gather(s, P.x, P.z, 1.1);
    // a light low over the water draws the Skaters near it in under it, and along with it
    for (const s of this.shoals) for (const w of this.mire.hazards.wisps) if (!w.out && w.k > 0.5 && Math.hypot(w.x - s.x, w.z - s.z) < 0.7 && this.wet(w.x, w.z) > WET * 2) { s.x += (w.x - s.x) * ease(1.5, dt); s.z += (w.z - s.z) * ease(1.5, dt); break; }
    for (const s of this.trees) s.up = Math.max(0, s.up - dt);
    this.lull(dt, P, ctx); const away = this.mire.hush.on;
    for (const h of this.herds) {
      const step = this[h.name], far = KINDS[h.name].far, arr = h.data.array, more = h.more.array; let n = h.name === 'lull' && this.eel.shown > 0.05 ? 1 : 0;
      if (h.name === 'lull') { const p = this.spine[0]; arr[0] = p.x; arr[1] = p.y; arr[2] = p.z; arr[3] = 1; arr[4] = arr[5] = arr[6] = 0; arr[7] = 0.4; more[1] = this.eel.lit; }
      else for (let i = 0; i < h.list.length; i++) {
        const a = h.list[i], left = away || a.gone || (a.x - P.x) ** 2 + (a.z - P.z) ** 2 > far * far;
        a.show = clamp(a.show + (left ? -2.5 : 1.4) * dt, 0, 1);
        if (away && a.show <= 0) continue;      // (gone to ground till she lets the bog go)
        if (left && a.show <= 0) { a.gone = false; this.settle(a, P.x, P.z); }
        this.look(a, dt, ctx.bugs); step.call(this, a, dt, P, ctx);
        _ball.center.set(a.x, a.y, a.z);
        if (a.show <= 0 || !_view.intersectsSphere(_ball)) continue;      // (out of sight: not drawn)
        const o = n * 8, q = n++ * 4;
        arr[o] = a.x; arr[o + 1] = a.y; arr[o + 2] = a.z; arr[o + 3] = a.size * smooth(0, 1, a.show); arr[o + 4] = a.yaw; arr[o + 5] = a.pose; arr[o + 6] = h.name === 'inklet' ? a.lit : a.roll; arr[o + 7] = a.seed;
        more[q] = a.a; more[q + 1] = h.name === 'inklet' ? a.b : a.lit; more[q + 2] = a.c; more[q + 3] = a.pitch;
      }
      h.mesh.geometry.instanceCount = n; upload(h.data, n * 8); upload(h.more, n * 4);
    }
    this.lights(dt, P); this.mark(P);
  }

  // --- Glimmers, and the glow of what swims ---
  makeLights() {
    const n = GLIMMERS * 2 + KINDS.inklet.many * 2 + HALOS, g = new THREE.BufferGeometry(), how = new Float32Array(n * 3), m = this.mire;
    this.lightAt = new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i++) how.set(i < GLIMMERS ? [0.021, 0, 0] : i < GLIMMERS * 2 ? [0.026, 0, 1] : i < n - HALOS ? [0.055, 1, 0] : [0.1, 1, 0], i * 3);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aAt', this.lightAt); g.setAttribute('aHow', new THREE.BufferAttribute(how, 3));
    const p = new THREE.Points(g, new THREE.ShaderMaterial({ name: 'mire lights', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms: { ...m.uniforms, uScale: m.scale }, vertexShader: LIGHTS_VERTEX, fragmentShader: LIGHTS_FRAGMENT }));
    p.name = 'mire lights'; p.frustumCulled = false; p.renderOrder = -1.2;      // (before the bodies: what swims is dark against its own glow)
    m.root.add(p);
    this.glimmers = Array.from({ length: GLIMMERS }, () => ({ x: 0, y: 0, z: 0, hx: 0, hy: 0, hz: 0, phase: this.random() * TAU, rate: 1.5 + this.random() * 0.5, seed: this.random(), on: 0, fed: 0 }));
  }
  roost(g, x, z) {
    const p = this.pick(this.pools, x, z, 0.25, 2.2) || { x, z }, b = this.random() * TAU, d = 0.16 * this.random();
    g.hx = g.x = p.x + Math.cos(b) * d; g.hz = g.z = p.z + Math.sin(b) * d; g.hy = 0.025 + 0.085 * this.random() ** 1.6; g.y = this.mire.level(g.x, g.z) + g.hy; g.on = 0;
  }
  lights(dt, P) {
    const M = this.mire, W = M.weave, G = this.glimmers, arr = this.lightAt.array, n = G.length, to = M.hush.lean, out = 1 - M.hush.k;      // (late in the night they are drawn to her; and into her)
    // she breathes in as the water falls (mire-land.js `tide`)
    const gather = 0.5 - 0.5 * Math.cos((M.t / BREATH - 0.25) * TAU);
    for (let i = 0; i < n; i++) {
      const g = G[i]; let pull = 0;
      if ((g.hx - P.x) ** 2 + (g.hz - P.z) ** 2 > 5.8) this.roost(g, P.x, P.z);
      for (let q = 1; q <= 2; q++) { const o = G[(i + q * 7 + (this.t * 10 | 0)) % n]; if ((o.x - g.x) ** 2 + (o.z - g.z) ** 2 < 0.35) pull += Math.sin(o.phase - g.phase); }
      g.phase = (g.phase + (g.rate + pull * 1.3) * dt) % TAU;
      const w = this.t * (0.35 + 0.6 * g.seed) + g.seed * 90, far = Math.hypot(g.hx, g.hz), hers = Math.max(gather * smooth(1.9, 1.2, far), Math.min(1, to * 0.7)), b = Math.atan2(g.hz, g.hx) + 0.35 * Math.sin(w * 0.5), r = 0.74 + 0.1 * g.seed;
      const blow = M.sigh.at(g.x, g.z); let tx = g.hx + Math.sin(w) * 0.07 + (Math.cos(b) * r - g.hx) * hers, tz = g.hz + Math.cos(w * 0.9) * 0.07 + (Math.sin(b) * r - g.hz) * hers, ty = Math.max(M.level(g.x, g.z), this.floorAt(g.x, g.z)) + (g.hy + Math.sin(w * 1.7) * 0.014) * (1 - 0.55 * hers);
      if (blow > 0) { tx += g.hx / (far + 1e-4) * 0.22 * blow; tz += g.hz / (far + 1e-4) * 0.22 * blow; ty += 0.05 * blow; }
      const dx = g.x - P.x, dy = g.y - P.y - 0.04, dz = g.z - P.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-4; if (d < 0.17) { const k = (0.17 - d) / d; tx += dx * k; ty += Math.max(0, dy) * k; tz += dz * k; }
      const k = ease(1.5 + 1.5 * Math.max(0, to - 1), dt); g.x += (tx - g.x) * k; g.y += (ty - g.y) * k; g.z += (tz - g.z) * k;
      const sap = W.read(W.nectar, g.x, g.z), was = g.fed; g.fed += (Math.min(1, sap * 2) - g.fed) * ease(0.8, dt); if (was < 0.5 && g.fed >= 0.5) this.fed++;
      const blink = Math.max(0, Math.cos(g.phase)), on = (0.12 + 0.88 * blink ** 3 + 0.5 * g.fed + 0.2 * hers + 0.5 * blow) * (1 - 0.85 * M.sour(g.x, g.z)) * (1 - 0.9 * Math.min(1, 2 * W.read(W.fear, g.x, g.z)));
      g.on += (on * out - g.on) * ease(12, dt);
      for (let o = i * 4; o < n * 8; o += n * 4) { arr[o] = g.x; arr[o + 1] = g.y; arr[o + 2] = g.z; arr[o + 3] = g.on; }
    }
    let o = n * 8;
    for (const a of this.byName.inklet) for (let s = 0.012; s > -0.03; s -= 0.032) { arr[o++] = a.x + Math.sin(a.yaw) * s; arr[o++] = a.y + 0.004; arr[o++] = a.z + Math.cos(a.yaw) * s; arr[o++] = 0.34 * a.lit * a.show * (a.was ? 1 : 0.25); }
    for (let i = 0; i < HALOS; i++) { const p = this.spine[2 + i * 2], beat = 0.5 + 0.5 * Math.cos((2 + i * 2) / 31 * 13 - M.t * 1.5); arr[o++] = p.x; arr[o++] = p.y + 0.008; arr[o++] = p.z; arr[o++] = this.eel.lit * p.w * p.w * (0.2 + 0.34 * beat * beat) * (1 - 0.055 * i); }
    this.lightAt.needsUpdate = true;
  }

  // --- marks: dimples, wakes, shade, and the Siltbacks' trails, which stay where they were laid (the shader fades them) ---
  makeMarks() {
    const K = KINDS, moving = K.skater.many * 2 + K.inklet.many * 2 + K.sootwing.many + K.siltback.many + 1, n = moving + TRAIL, g = new THREE.InstancedBufferGeometry(), m = this.mire;
    this.trailFrom = moving; this.trailNext = 0;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1], 3)); g.setIndex([0, 2, 1, 1, 2, 3]); g.instanceCount = n;
    this.markAt = new THREE.InstancedInterleavedBuffer(new Float32Array(n * 8), 8).setUsage(THREE.DynamicDrawUsage); this.slopeAt = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aAt', new THREE.InterleavedBufferAttribute(this.markAt, 4, 0)); g.setAttribute('aHow', new THREE.InterleavedBufferAttribute(this.markAt, 4, 4)); g.setAttribute('aSlope', this.slopeAt);
    const mesh = this.marks = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'mire marks', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: m.uniforms, vertexShader: MARKS_VERTEX, fragmentShader: MARKS_FRAGMENT }));
    mesh.name = 'mire marks'; this.many = n; mesh.frustumCulled = false; mesh.renderOrder = -1.5; mesh.userData.noCollide = mesh.userData.noCameraFade = true; m.root.add(mesh);
  }
  put(i, x, y, z, size, kind, yaw, strong, pose = 0, lies = false) {      // lies: along the ground, not level
    const a = this.markAt.array, o = i * 8, s = this.slopeAt.array, L = this.mire.land, e = 0.012;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = size; a[o + 4] = kind; a[o + 5] = yaw; a[o + 6] = strong; a[o + 7] = pose;
    s[i * 2] = lies ? (L.at(x + e, z) - L.at(x - e, z)) / (2 * e) : 0; s[i * 2 + 1] = lies ? (L.at(x, z + e) - L.at(x, z - e)) / (2 * e) : 0;
  }
  shade(i, a, y, size, strong) { this.put(i, a.x, y, a.z, size, 3, a.yaw, strong, 0, y < this.floorAt(a.x, a.z) + 0.003); }
  lay(a) {
    const L = this.mire.land, x = a.x - Math.sin(a.yaw) * 0.022, z = a.z - Math.cos(a.yaw) * 0.022, i = this.trailFrom + (this.trailNext = (this.trailNext + 1) % TRAIL);
    this.put(i, x, L.at(x, z) + 0.0022, z, 0.009, 2, a.yaw, this.mire.t, 0, true);
    this.markAt.addUpdateRange(i * 8, 8); this.slopeAt.addUpdateRange(i * 2, 2);
  }
  mark() {
    const M = this.mire, B = this.byName, E = this.eel; let i = 0;
    for (const a of B.skater) {
      const down = a.air > 0 ? 0 : a.show;
      this.put(i++, a.x, a.y + 0.0004, a.z, 0.02 * a.size, 0, a.yaw, down, a.pose);
      this.put(i++, a.x - Math.sin(a.yaw) * 0.03, a.y + 0.0003, a.z - Math.cos(a.yaw) * 0.03, 0.042, 1, a.yaw, down * a.a * 0.8);
    }
    for (const a of B.inklet) {
      const y = M.level(a.x, a.z), g = this.floorAt(a.x, a.z), over = smooth(0.004, 0.012, y - g), v = Math.min(1, a.vx / 0.1);
      this.put(i++, a.x - Math.sin(a.yaw) * 0.018, y + 0.0004, a.z - Math.cos(a.yaw) * 0.018, 0.062, 1, a.yaw, over * v * (1 - a.down) * a.show);
      this.shade(i++, a, Math.max(g, y) + 0.0012, 0.026, 0.6 * (1 - over) * a.show);
    }
    for (const a of B.sootwing) { const g = Math.max(this.floorAt(a.x, a.z), M.level(a.x, a.z)), up = a.y - g; this.shade(i++, a, g + 0.0015, 0.018 + up * 0.12, 0.5 * a.show * smooth(0.18, 0, up)); }
    for (const a of B.siltback) this.shade(i++, a, a.y + 0.0015, 0.03, 0.7 * a.show);
    const h = this.spine[0], q = this.spine[4], y = M.level(h.x, h.z), way = Math.atan2(h.x - q.x, h.z - q.z); this.put(i++, h.x - Math.sin(way) * 0.125, y + 0.0006, h.z - Math.cos(way) * 0.125, 0.15, 1, way, smooth(0.5, 1, E.up) * Math.min(1, E.v / 0.16));
    upload(this.markAt, i * 8); upload(this.slopeAt, i * 2);
  }
}
