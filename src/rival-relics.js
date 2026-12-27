// The rival relics: in each land of the new world, one small thing from each of the other three. Every ruler has sent something into every other land to take it, and lost it there;
// and the land has done to it what it does to all it is given: the jungle strangles it, the bog takes it apart, the shore keeps it in salt, the coast half buries it.
// What still glows in one is its own ruler's claim, going out.
//
// It is scenery: nothing stops at it, it is as small as the jelly, stands off the roads and gives nothing. A draw each, and only with it in view. `RELICS`: a new one is one entry, built round 0, 0 with
// the ground at y 0, in metres (`sunk`: how far it has gone down into it). `--relic-*` in look.css
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { PLAY, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';

const TAU = Math.PI * 2, { sin, cos, max, min, hypot } = Math, V = (x, y, z) => new THREE.Vector3(x, y, z);
const NEAR = 1.88, FAR = 2.65;                       // m from the middle: outside every Boss's ground (the Stillclaw's bends the shore out to 1.85), and inside the high grounds
const OFF = [0.17, 0.21, 0.26, 0.32];                // m from the middle of a road
export const ROOM = 0.055, CLEAR = 0.095;            // m: how much ground one needs, and how far round it no plant stands

// a ruler's colours: dark, pale, and its claim
const three = (name, d) => LOOK.list(name, d).map((c) => new THREE.Color(c).convertSRGBToLinear());
const palette = () => ({ tangle: three('relic-tanglecrown', ['#2b1d17', '#7a5a41', '#ff3a22']), under: three('relic-underbell', ['#3a2c3c', '#a08a9c', '#a63cff']), still: three('relic-stillclaw', ['#8d8f90', '#e9e6df', '#e8409c']), far: three('relic-farbell', ['#1d2226', '#d8cbb8', '#ffe9c8']) });

// g in one colour, or from `a` low down to `b` high up (or by `along`, 0..1 a corner). glow: light of its own. shine: how wet or polished
function skin(g, a, b = a, { glow = 0, shine = 0.3, along = null } = {}) {
  const P = g.attributes.position, n = P.count, C = new Float32Array(n * 3), L = new Float32Array(n * 2), c = new THREE.Color(); g.computeBoundingBox(); const { min: lo, max: hi } = g.boundingBox;
  for (let i = 0; i < n; i++) { c.lerpColors(a, b, along ? along[i] : (P.getY(i) - lo.y) / (hi.y - lo.y || 1)).toArray(C, i * 3); L[i * 2] = glow; L[i * 2 + 1] = shine; }
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.setAttribute('aTone', new THREE.BufferAttribute(C, 3)); g.setAttribute('aLook', new THREE.BufferAttribute(L, 2));
  return g.index ? g.toNonIndexed() : g;
}
// a limb through `path`, r(u) thick (m) u of the way along it; flat: how much thinner it is one way than the other
function limb(path, r, a, b, { sides = 7, n = 18, flat = 1, ...look } = {}) {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => V(...p))), F = curve.computeFrenetFrames(n, false), at = [], ix = [], along = [], p = V(0, 0, 0);
  for (let i = 0; i <= n; i++) { curve.getPoint(i / n, p); const R = r(i / n); for (let j = 0; j <= sides; j++) { const c = cos(j / sides * TAU) * R, s = sin(j / sides * TAU) * R * flat, N = F.normals[i], B = F.binormals[i]; at.push(p.x + N.x * c + B.x * s, p.y + N.y * c + B.y * s, p.z + N.z * c + B.z * s); along.push(i / n); if (i && j) { const k = i * (sides + 1) + j; ix.push(k, k - sides - 1, k - 1, k - 1, k - sides - 1, k - sides - 2); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); g.computeVertexNormals();
  return skin(g, a, b, { ...look, along });
}
const taper = (r, tip = 0.08) => (u) => r * (1 - (1 - tip) * u);
const put = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));
const ball = (r, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);
// one crystal of salt, flat faced, its foot at 0
function crystal(r, tall, a, b, look) { const g = mergeGeometries([new THREE.CylinderGeometry(r * 0.8, r, tall * 0.75, 5).translate(0, tall * 0.375, 0), new THREE.ConeGeometry(r * 0.8, tall * 0.25, 5).translate(0, tall * 0.875, 0)]).toNonIndexed(); g.computeVertexNormals(); return skin(g, a, b, { shine: 1, ...look }); }

// --- what each land has done to it
const vines = (P, random, r, tall, n = 3) => Array.from({ length: n }, (_, q) => { const a0 = q / n * TAU + random(), way = q % 2 ? 1 : -1, turn = 3 + 2 * random();      // (up out of the ground, round it and over)
  return limb([[cos(a0) * r * 3, -0.004, sin(a0) * r * 3], [cos(a0 + 0.3 * way) * r * 1.9, 0.003, sin(a0 + 0.3 * way) * r * 1.9], ...Array.from({ length: 6 }, (_, i) => { const u = i / 5, a = a0 + way * (0.7 + turn * u), R = r * (1.08 - 0.25 * u); return [cos(a) * R, 0.006 + tall * u, sin(a) * R]; })], taper(0.0038, 0.25), P.tangle[0], P.tangle[1], { n: 18, sides: 4, shine: 0.15 }); });
const crust = (P, random, r, n = 11) => Array.from({ length: n }, (_, q) => { const a = q / n * TAU + random() * 0.5, d = r * (0.75 + 0.6 * random()), s = 0.5 + 0.9 * random(); return put(crystal(0.0042 * s, 0.017 * s, P.still[0], P.still[1]), cos(a) * d, -0.003, sin(a) * d, sin(a) * 0.6, a, -cos(a) * 0.6); });
const strands = (P, random, from, n = 6) => Array.from({ length: n }, () => { const [x, y, z] = from(random()), l = min(y - 0.002, 0.012 + 0.022 * random()); return limb([[x, y, z], [x + 0.002, y - l * 0.5, z + 0.001], [x, y - l, z + 0.002]], taper(0.0013, 0.3), P.under[0], P.under[0], { n: 5, sides: 4, shine: 0.8 }); });

// --- the relics: in which land, from which other
export const RELICS = [
  // the Underbell sent one of her small bells to drink the jungle's light. The roots closed over it before it had opened
  { id: 'little-bell', in: 'jungle', from: 'mire', build(P, random) {
    const bell = new THREE.LatheGeometry([[0.002, 0.002], [0.016, 0.003], [0.026, 0.011], [0.03, 0.022], [0.0285, 0.031], [0.025, 0.029], [0.022, 0.016], [0.004, 0.011]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
    return [skin(bell, P.under[0], P.under[1], { shine: 0.8 }), put(skin(ball(0.0105), P.under[2], P.under[2], { glow: 0.5 }), 0, 0.02, 0),
      ...Array.from({ length: 7 }, (_, i) => { const a = i / 7 * TAU, r = 0.011, l = 0.035 + 0.014 * random(); return limb([[cos(a) * r, 0.017, sin(a) * r], [cos(a) * r * 1.7, l, sin(a) * r * 1.7], [cos(a + 0.5) * r * 2.6, l + 0.004, sin(a + 0.5) * r * 2.6], [cos(a + 0.8) * r * 3.1, l - 0.01, sin(a + 0.8) * r * 3.1]], (u) => 0.0032 * (1 - 0.7 * u) * (1 + 0.35 * sin(u * 26)), P.under[1], P.under[2], { n: 11, sides: 4, shine: 0.7 }); }),
      ...vines(P, random, 0.03, 0.038, 4)];
  } },
  // the Stillclaw's: a pincer that came up through the ground to salt the roots. They prised it open
  { id: 'open-claw', in: 'jungle', from: 'shore', build(P, random) {
    const teeth = (x0, side) => Array.from({ length: 4 }, (_, i) => put(skin(new THREE.ConeGeometry(0.0022, 0.005, 5), P.still[0], P.still[1]), x0 - side * 0.0035 * i * 0.6, 0.05 + i * 0.0075, 0, 0, 0, side * 1.4));
    return [limb([[0.004, -0.01, 0], [0, 0.012, 0], [-0.003, 0.03, 0], [-0.002, 0.04, 0]], (u) => 0.011 + 0.011 * sin(u * 2.4), P.still[0], P.still[1], { sides: 10, flat: 0.62, shine: 0.6 }),
      limb([[-0.012, 0.032, 0], [-0.024, 0.052, 0], [-0.022, 0.074, 0], [-0.008, 0.09, 0]], (u) => 0.0115 * (1 - u) ** 0.7 + 0.0008, P.still[1], P.still[0], { sides: 9, flat: 0.7, shine: 0.6 }),
      limb([[0.01, 0.034, 0], [0.026, 0.045, 0.002], [0.036, 0.062, 0.003], [0.034, 0.078, 0.002]], (u) => 0.0085 * (1 - u) ** 0.7 + 0.0008, P.still[1], P.still[0], { sides: 9, flat: 0.7, shine: 0.6 }),
      ...[-1, 0, 1].map((k) => limb([[-0.009, 0.036, k * 0.003], [-0.001, 0.043 + 0.002 * k, k * 0.006], [0.009, 0.037, k * 0.003]], (u) => 0.0022 + 0.0012 * sin(u * 9 + k), P.still[2], P.still[2], { n: 10, sides: 5, glow: 0.4 })), ...teeth(-0.012, 1), ...vines(P, random, 0.017, 0.052, 3), ...crust(P, random, 0.024, 6),
      limb([[0.03, -0.004, 0.016], [0.014, 0.022, 0.014], [0.004, 0.047, 0.004], [0.006, 0.066, -0.004], [0.002, 0.082, -0.01]], taper(0.004, 0.2), P.tangle[0], P.tangle[1], { sides: 6, shine: 0.15 })];
  } },
  // the Farbell's: a horn of shell, to call the jungle's dead down to the sea. Its mouth was stopped with a root
  { id: 'stopped-horn', in: 'jungle', from: 'coast', build(P, random) {
    const turns = 4.2, path = Array.from({ length: 48 }, (_, i) => { const u = i / 47, a = u * turns * TAU, r = 0.0012 + 0.017 * u ** 1.5; return [-0.062 + 0.078 * u ** 0.75, 0.026 + r * cos(a) - 0.012 * (1 - u), r * sin(a)]; }), end = path.at(-1);
    const shell = P.far[0].clone().lerp(P.far[1], 0.5);
    return [limb(path, (u) => 0.0014 + 0.0175 * u ** 1.4, shell, P.far[1], { n: 88, sides: 7, shine: 1 }),
      limb([end, [end[0] + 0.01, end[1] + 0.001, end[2] + 0.009], [end[0] + 0.021, end[1] + 0.003, end[2] + 0.016]], (u) => 0.0185 + 0.013 * u * u, P.far[1], P.far[1], { n: 8, sides: 16, shine: 1 }),
      put(skin(ball(0.0155), P.far[2], P.far[2], { glow: 0.3 }), end[0] + 0.006, end[1] + 0.001, end[2] + 0.006),
      limb([[0.09, -0.006, 0.055], [0.066, 0.02, 0.05], [end[0] + 0.024, end[1] + 0.006, end[2] + 0.02], [end[0] + 0.004, end[1], end[2] + 0.004]], (u) => 0.005 + 0.0045 * u, P.tangle[0], P.tangle[1], { sides: 7, shine: 0.15 }),
      ...[-0.026, 0.004].map((x, q) => limb(Array.from({ length: 8 }, (_, i) => { const a = -0.7 + i / 7 * 4.5, r = 0.018 + 0.017 * q; return [x + 0.014 * (i / 7 - 0.5), max(-0.005, 0.018 + 0.006 * q + r * sin(a)), r * 1.02 * cos(a)]; }), taper(0.0036, 0.5), P.tangle[0], P.tangle[1], { n: 18, sides: 4, shine: 0.15 }))];
  } },

  // the Tanglecrown's: a coil of root that crossed over to hold the bog as it holds the jungle. All it caught was a dead stump, and it is rotting off that
  { id: 'rotting-coil', in: 'mire', from: 'jungle', build(P, random) {
    const coil = Array.from({ length: 26 }, (_, i) => { const u = i / 25, a = u * 2.9 * TAU, r = 0.021 - 0.005 * u; return [cos(a) * r, 0.003 + 0.05 * u + 0.002 * sin(a * 2), sin(a) * r]; });
    return [limb([[0, -0.01, 0], [0.002, 0.02, 0], [0.004, 0.045, 0.002], [0.002, 0.066, 0.004]], (u) => 0.0155 * (1 - 0.35 * u) * (1 + 0.1 * sin(u * 17)), P.under[0], P.under[0].clone().lerp(P.under[1], 0.35), { sides: 9, shine: 0.6 }),
      ...Array.from({ length: 5 }, (_, i) => { const a = i / 5 * TAU; return put(skin(new THREE.ConeGeometry(0.003, 0.012 + 0.01 * random(), 4), P.under[0], P.under[1]), 0.002 + cos(a) * 0.006, 0.07, 0.004 + sin(a) * 0.006, sin(a) * 0.25, 0, -cos(a) * 0.25); }),      // (where it snapped)
      limb([[0.066, -0.004, 0.02], [0.045, 0.002, 0.018], ...coil, [-0.006, 0.066, 0.02], [0.002, 0.078, 0.026], [0.014, 0.076, 0.03]], (u) => 0.0062 * (1 - 0.55 * u), P.tangle[0], P.tangle[1], { n: 90, sides: 7, shine: 0.4 }),
      ...Array.from({ length: 9 }, (_, i) => { const [x, y, z] = coil[3 + i * 2], l = hypot(x, z); return put(skin(new THREE.ConeGeometry(0.0021, 0.009, 5), P.tangle[1], P.tangle[2], { glow: 0.25 }), x * (1 + 0.008 / l), y, z * (1 + 0.008 / l), z / l * 1.4, 0, -x / l * 1.4); }),
      ...strands(P, random, (k) => { const [x, y, z] = coil[8 + Math.floor(k * 17)]; return [x * 1.2, y - 0.004, z * 1.2]; }, 7)];
  } },
  // the Stillclaw's: salt, set down to spread until the water stood still. The water is eating it from under
  { id: 'eaten-salt', in: 'mire', from: 'shore', build(P, random) {
    const big = [[0, 0, 0.0125, 0.07, 0.1, 0.12], [0.014, 0.006, 0.009, 0.05, -0.1, -0.4], [-0.013, 0.007, 0.008, 0.043, 0.25, 0.45], [0.003, -0.014, 0.0085, 0.036, -0.55, 0.1], [0.001, 0.016, 0.007, 0.03, 0.65, -0.1], [-0.016, -0.009, 0.0055, 0.024, -0.4, 0.7], [0.02, -0.008, 0.005, 0.02, -0.35, -0.8]];
    return [...big.map(([x, z, r, tall, a, b], i) => put(crystal(r, tall, P.under[0].clone().lerp(P.still[0], 0.4), P.still[1]), x, 0.004, z, a, i, b)), put(skin(ball(0.012, 8, 6).scale(1, 0.6, 1), P.still[2], P.still[2], { glow: 0.4 }), 0.004, 0.012, 0.004),
      ...Array.from({ length: 5 }, (_, i) => { const a = i / 5 * TAU + random(), d = 0.038 + 0.014 * random(); return put(crystal(0.0035, 0.012, P.under[0], P.still[1]), cos(a) * d, 0.001, sin(a) * d, 1.35, a, 0.3); }),      // (what has dropped off it)
      ...strands(P, random, (k) => [cos(k * 40) * 0.016, 0.022 + 0.014 * k, sin(k * 40) * 0.016], 6)];
  } },
  // the Farbell's: black columns, the first of a stair up out of the sea. They went down crooked, a hand's breadth in
  { id: 'sunk-stair', in: 'mire', from: 'coast', build(P, random) {
    const stands = [[0, 0, 0.066], [0.0215, 0.0125, 0.046], [0.0215, -0.0125, 0.03], [0, 0.0255, 0.021]], out = [], pale = P.far[1];
    for (const [x, z, tall] of stands) {
      const g = new THREE.CylinderGeometry(0.0128, 0.0132, tall + 0.02, 6, 3).toNonIndexed(); g.computeVertexNormals(); out.push(skin(g, P.far[0], P.far[0].clone().lerp(pale, 0.4), { shine: 0.8 }).translate(x, tall / 2 - 0.01, z));
      for (let i = 0; i < 7; i++) { const a = random() * TAU, y = tall * (0.45 + 0.45 * random()), s = 0.7 + 0.6 * random(); out.push(put(skin(new THREE.CylinderGeometry(0.0011 * s, 0.0027 * s, 0.003 * s, 6), pale, pale, { shine: 0.2 }), x + cos(a) * 0.0122, y, z + sin(a) * 0.0122, sin(a) * 1.5, 0, -cos(a) * 1.5)); }      // (barnacles)
    }
    out.push(put(skin(ball(0.0055, 8, 6).scale(1, 0.4, 1), P.far[2], P.far[2], { glow: 0.35 }), 0, 0.066, 0), ...strands(P, random, (k) => [cos(k * 40) * 0.0135, 0.05 - 0.012 * k, sin(k * 40) * 0.0135], 5));
    const all = mergeGeometries(out); return [put(all, -0.008, 0, 0, 0.2, 0, 0.24)];
  } },

  // the Tanglecrown's: a fang, driven in to find what the salt was hiding. The salt closed round it, and is climbing
  { id: 'salted-fang', in: 'shore', from: 'jungle', build(P, random) {
    const bone = P.tangle[1].clone().lerp(P.still[1], 0.55), path = [[0.022, 0.086, 0], [0.02, 0.066, 0], [0.011, 0.038, 0], [-0.004, 0.012, 0], [-0.014, -0.006, 0]];
    return [limb(path, (u) => 0.0118 * (1 - u) ** 0.75 + 0.0016, bone, bone, { n: 22, sides: 11, shine: 0.9 }),
      limb([[0.02, 0.099, 0.001], [0.0225, 0.09, 0], [0.021, 0.076, 0]], (u) => 0.011 + 0.006 * sin(u * 3), P.tangle[0], P.tangle[1], { n: 8, sides: 11, shine: 0.3 }),      // (what it was torn out of)
      ...Array.from({ length: 4 }, (_, i) => { const a = i / 4 * TAU + 0.4; return limb([[0.021 + cos(a) * 0.009, 0.094, sin(a) * 0.009], [0.021 + cos(a) * 0.017, 0.105, sin(a) * 0.017], [0.021 + cos(a) * 0.03, 0.099 - 0.02 * random(), sin(a) * 0.03]], taper(0.0032, 0.2), P.tangle[0], P.tangle[1], { n: 8, sides: 5, shine: 0.15 }); }),
      limb(path.map(([x, y, z], i) => [x - 0.006, y - 0.004, z + 0.0112 * (1 - i / 4) ** 0.75 + 0.0008 + 0.0004 * i]), (u) => 0.0011 * (1 - 0.6 * u) * (1 + 0.5 * sin(u * 23)), P.tangle[2], P.tangle[2], { n: 22, sides: 4, glow: 0.3 }),
      ...crust(P, random, 0.02, 13), ...[[0.002, 0.026, 0.01], [0.013, 0.03, -0.009], [0.004, 0.034, -0.008], [0.012, 0.042, 0.009]].map(([x, y, z], i) => put(crystal(0.0035, 0.013, P.still[0], P.still[1]), x, y, z, z > 0 ? 1.1 : -1.1, i, 0.3))];
  } },
  // the Underbell's: a Dewhand, reaching for a debt. It was let close, and then it was not let open
  { id: 'white-hand', in: 'shore', from: 'mire', build(P, random) {
    const mid = P.under[0].clone().lerp(P.still[1], 0.5), out = [limb([[0, -0.006, 0], [0.004, 0.018, 0], [0, 0.038, 0], [-0.002, 0.05, 0]], (u) => 0.0075 - 0.0025 * u + 0.004 * u ** 4, P.still[1], mid, { sides: 8, shine: 0.5 })];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU, l = 0.8 + 0.35 * random(), c = cos(a), s = sin(a), way = [[0, 0.049], [0.016 * l, 0.056], [0.027 * l, 0.068], [0.026 * l, 0.083], [0.013 * l, 0.088], [0.007 * l, 0.08]].map(([r, y]) => [c * r, y, s * r]);
      out.push(limb(way, taper(0.0036, 0.45), mid, P.under[1], { n: 16, sides: 6, shine: 0.6 }));
      for (const k of [2, 3, 4]) { const [x, y, z] = way[k]; out.push(put(skin(ball(0.0027, 7, 5), P.under[2], P.under[2], { glow: k === 4 ? 0.5 : 0.25, shine: 1 }), x * 1.13, y + 0.002, z * 1.13)); }
    }
    return [...out, ...crust(P, random, 0.013, 12), ...Array.from({ length: 6 }, (_, i) => { const a = i * 2.1; return put(crystal(0.0024, 0.009, P.still[0], P.still[1]), cos(a) * 0.006 + 0.002, 0.012 + 0.006 * i, sin(a) * 0.006, sin(a) * 1.1, a, -cos(a) * 1.1); })];
  } },
  // the Farbell's: a ray's barb, stood up to say the shore was the sea's. Nothing came in after it
  { id: 'dry-barb', in: 'shore', from: 'coast', build(P, random) {
    const lean = (u) => [0.02 * u * u, 0.112 * u - 0.008, 0.004 * sin(u * 5)], bone = P.far[1], out = [limb(Array.from({ length: 6 }, (_, i) => lean(i / 5)), (u) => 0.0068 * (1 - u) ** 0.75 + 0.0006, bone.clone().lerp(P.far[0], 0.35), bone, { n: 22, sides: 8, flat: 0.6, shine: 0.9 })];
    for (let i = 0; i < 11; i++) for (const side of [-1, 1]) { const u = 0.3 + i * 0.058, [x, y, z] = lean(u); out.push(put(skin(new THREE.ConeGeometry(0.0021, 0.0095 * (1.2 - u), 4), bone, bone, { shine: 0.8 }), x + side * 0.0062 * (1 - u) ** 0.75 + side * 0.001, y - 0.002, z, 0, 0, side * -2.5)); }      // (its teeth point back)
    out.push(limb(Array.from({ length: 6 }, (_, i) => { const [x, y, z] = lean(0.12 + 0.155 * i); return [x, y, z + 0.0045 * (1 - i / 6)]; }), taper(0.0011, 0.4), P.far[2], P.far[2], { n: 16, sides: 4, glow: 0.3 }));
    const kelp = P.far[0].clone().lerp(P.tangle[1], 0.45);      // (a ribbon of kelp, dried stiff round it)
    out.push(limb([[-0.004, 0.066, 0.006], [0.012, 0.068, 0.005], [0.016, 0.07, -0.006], [0.0, 0.067, -0.007], [-0.012, 0.06, 0.002], [-0.02, 0.044, 0.008], [-0.022, 0.028, 0.005], [-0.028, 0.014, 0.01]], (u) => 0.0068 * (0.6 + 0.4 * sin(u * 20)) * (1 - 0.5 * u), kelp, kelp, { n: 34, sides: 6, flat: 0.16, shine: 0.5 }));
    return [...out, ...crust(P, random, 0.013, 13)];
  } },

  // the Tanglecrown's: its seed, sent down to root in the last of the land. It put out three roots, and none of them found anything to hold
  { id: 'dry-seed', sunk: 0.009, in: 'coast', from: 'jungle', build(P, random) {
    const pod = ball(1, 20, 14), Q = pod.attributes.position;      // (stood on end, ribbed, and split down the side toward the road)
    for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i), a = Math.atan2(x, z), r = (1 + 0.08 * cos(a * 9)) * (1 - 0.22 * y) * (z > 0 ? 1 - 0.42 * smooth(0.42, 0.05, Math.abs(a)) * smooth(1, 0.7, Math.abs(y)) : 1); Q.setXYZ(i, x * r * 0.024, y * 0.033, z * r * 0.024); } pod.computeVertexNormals();
    const husk = P.tangle[1].clone().lerp(P.far[1], 0.45);      // (dried pale)
    return [put(skin(pod, P.tangle[1], husk, { shine: 0.35 }), 0, 0.03, 0, 0, 0, 0.16), put(skin(ball(1, 8, 9).scale(0.0045, 0.016, 0.006), P.tangle[2], P.tangle[2], { glow: 0.12, shine: 0 }), 0.001, 0.027, 0.0115, 0, 0, 0.16),
      ...[[0.3, 0.02, 0.034], [2.6, 0.006, 0.007], [4.4, 0.005, 0.009]].map(([a, l, up]) => { const at = (r, y, b = 0) => [-0.005 + cos(a + b) * r, 0.056 + y, sin(a + b) * r]; return limb([at(0, 0), at(l * 0.3, up * 0.6), at(l, up), at(l * 1.6, up * 0.7, 0.3), at(l * 1.5, up * 0.35, 0.7), at(l * 1.1, up * 0.45, 1)], taper(0.0036, 0.2), husk, P.tangle[0], { n: 22, sides: 6, shine: 0.1 }); })];      // (up, over, and curled on nothing)
  } },
  // the Underbell's: a Marsh light on its stalk, to lead what is freed back down to her. The sand has it to the neck
  { id: 'lost-lantern', sunk: 0.012, in: 'coast', from: 'mire', build(P, random) {
    const top = [0.024, 0.06, 0];
    return [limb([[-0.02, -0.006, 0], [-0.018, 0.034, 0], [-0.008, 0.07, 0], [0.012, 0.081, 0], top], taper(0.0056, 0.42), P.under[0], P.under[1], { n: 24, sides: 7, shine: 0.5 }),
      put(skin(ball(0.0105), P.under[2], P.under[2], { glow: 0.55 }), top[0], top[1] - 0.015, 0),
      ...Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TAU, c = cos(a), s = sin(a), short = i === 1 ? 0.45 : 1; return limb([[0, 0], [0.012, -0.007], [0.016, -0.018], [0.007, -0.031]].map(([r, y]) => [top[0] + c * r * short ** 0.3, top[1] + y * short, s * r]), taper(0.0036, 0.4), P.under[0], P.under[1], { n: 9, sides: 5, shine: 0.5 }); }),      // (one rib of its cage is broken)
      ...[-1, 1].map((k) => limb([[-0.018, 0.02, 0], [-0.03, 0.03, k * 0.012], [-0.044, 0.022, k * 0.02]], (u) => 0.007 * sin(0.3 + u * 2.7), P.under[1], P.under[0], { n: 9, sides: 6, flat: 0.2, shine: 0.3 }))];
  } },
  // the Stillclaw's: one of its small ones, sent to salt the sea. The sea sent back the shell
  { id: 'empty-crab', sunk: 0.007, in: 'coast', from: 'shore', build(P, random) {
    const back = new THREE.SphereGeometry(1, 22, 9, 0, TAU, 0, 1.75), Q = back.attributes.position;
    for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i), a = Math.atan2(z, x), edge = smooth(0.7, 1, hypot(x, z)), r = 1 + edge * 0.07 * max(0, sin(a * 11)), front = smooth(0.2, 0.9, z); Q.setXYZ(i, x * r * 0.041, y * 0.024 * (1 + 0.13 * sin(x * 7) * sin(z * 6)), z * r * (0.03 - 0.005 * front)); } back.computeVertexNormals();
    const inside = back.clone().scale(0.9, 0.88, 0.9), dark = P.still[0].clone().multiplyScalar(0.18), leg = (x, z, a, l) => put(limb([[0, 0.004, 0], [l * 0.45, 0.012, 0.003], [l, 0.001, -0.004]], taper(0.0038, 0.25), P.still[1], P.still[0], { n: 10, sides: 5, shine: 0.4 }), x, 0.006, z, 0, a, 0);
    const up = (g) => put(g, 0, 0.027, 0, -1.15, 0, 0.2);      // (stood on its edge in the sand, its hollow to the road)
    return [up(skin(back, P.still[0], P.still[1], { shine: 0.5 })), up(skin(inside, dark, dark, { shine: 0 })), ...[[-0.012, 0.013], [0.001, 0.017], [0.011, 0.011]].map(([x, l], i) => put(crystal(0.003, l, P.still[2], P.still[1], { glow: 0.12 }), x, 0.003, 0.006, 0.5, i, -x * 30)), leg(0.026, 0.026, 0.5, 0.034), leg(-0.05, 0.03, 2, 0.026),
      ...[[-0.022, 0.05], [-0.01, 0.058], [0.004, 0.058], [0.016, 0.052], [-0.034, 0.036]].map(([x, y], i) => put(crystal(0.0034, 0.011 + 0.008 * random(), P.still[0], P.still[1]), x, y - 0.002, -0.004, -0.4, i, -x * 20))];
  } },
];

// Where three may stand: one by each road if it can be, a little way off it, on level ground. taken(x, z, r): something is there; dry(x, z): no water ever is
export function placesFor({ at, roads, taken, dry, seed }) {
  const random = rng(seed + 909), near = (x, z, d) => roads.some((r) => r.some(([a, b]) => hypot(a - x, b - z) < d)), out = [];
  const by = (road, apart) => {
    let best = null;
    for (let i = 2; i < road.length - 2; i++) for (const off of OFF) for (const side of [-1, 1]) {
      const [a, b] = road[i], [p, q] = road[i - 2], [u, v] = road[i + 2], l = hypot(u - p, v - q) || 1, x = a - (v - q) / l * off * side, z = b + (u - p) / l * off * side, far = hypot(x, z), y = at(x, z); let uneven = 0.02 * random();
      if (far < NEAR || far > FAR || max(Math.abs(x), Math.abs(z)) > PLAY - 0.25) continue;
      for (let k = 0; k < 8; k++) for (const r of [ROOM, ROOM * 2]) uneven = max(uneven, Math.abs(at(x + cos(k * TAU / 8) * r, z + sin(k * TAU / 8) * r) - y) * (r > ROOM ? 0.5 : 1));
      if ((best && uneven >= best.uneven) || near(x, z, 0.14) || taken(x, z, ROOM) || out.some((o) => hypot(o.x - x, o.z - z) < apart) || !dry(x, z) || !dry(x + ROOM, z) || !dry(x - ROOM, z) || !dry(x, z + ROOM) || !dry(x, z - ROOM)) continue;
      best = { x, z, uneven, off, face: Math.atan2(a - x, b - z) };      // (it faces the road, `off` m away)
    }
    if (best) out.push(best);
  };
  const three = roads.slice(0, 3); for (const apart of [0.8, 0.8, 0.45]) for (const road of three) if (out.length < 3) by(road, apart);      // (a road with no room for one: another has two, closer together if they must)
  return out;
}

// Build a land's three. spots: its plants, eight numbers each (jungle-plants.js `grow`), of which none is left standing in one (but the kinds in `keep`). sky: the land's own shader pieces, with `hazeOf` in them.
// Gives back where each is, `settle` (once a frame, for a land whose ground can go), `apart` (the Treasure spots that aren't on one), and `shade`, which draws their shade on the ground's picture (green, added)
export function layRelics({ here, root, uniforms, spots, keep = [], at, roads, taken, dry, seed, sky }) {
  const P = { ...palette(), foot: lit('relic-foot-jungle', '#3d4a35') }, random = rng(seed + 1212), places = placesFor({ at, roads, taken, dry, seed });
  const mine = RELICS.filter((r) => r.in === here).map((r) => [random(), r]).sort((a, b) => a[0] - b[0]).map(([, r]) => r), list = places.map((p, i) => ({ id: mine[i].id, from: mine[i].from, ...p, y: at(p.x, p.z) }));
  const hides = (p, x, z) => { const a = sin(p.face), b = cos(p.face), k = max(0, min(p.off, (x - p.x) * a + (z - p.z) * b)); return hypot(p.x + a * k - x, p.z + b * k - z) < CLEAR; };      // (round it, and between it and the road)
  for (const [name, s] of Object.entries(spots)) { if (keep.includes(name)) continue; const left = []; for (let i = 0; i < s.length; i += 8) if (!list.some((p) => hides(p, s[i], s[i + 2]))) for (let k = 0; k < 8; k++) left.push(s[i + k]); if (left.length < s.length) spots[name] = Float32Array.from(left); }
  const shapes = list.map((p, i) => {
    const g = mergeGeometries(mine[i].build(P, random)).translate(0, -(mine[i].sunk || 0), 0), { position: Q, normal: M } = g.attributes, c = cos(p.face), s = sin(p.face), foot = new Float32Array(Q.count); g.deleteAttribute('uv');
    for (let k = 0; k < Q.count; k++) {      // turned to the road, and what is low lies on the ground as it goes
      const x = Q.getX(k), y = Q.getY(k), z = Q.getZ(k), X = p.x + x * c + z * s, Z = p.z - x * s + z * c, a = M.getX(k), b = M.getZ(k);
      foot[k] = y; Q.setXYZ(k, X, y + at(X, Z) + (p.y - at(X, Z)) * smooth(0.004, 0.035, y), Z); M.setXYZ(k, a * c + b * s, M.getY(k), -a * s + b * c);
    }
    g.setAttribute('aFoot', new THREE.BufferAttribute(foot, 1)); return g;
  });
  const material = new THREE.ShaderMaterial({
    name: 'the rival relics', side: THREE.DoubleSide, uniforms: Object.assign({}, uniforms, { uFoot: { value: P.foot }, uRelic: { value: new THREE.Vector2(...LOOK.nums('relic-look', [1, 1])) } }),
    vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute vec3 aTone; attribute vec2 aLook; attribute float aFoot; varying vec3 vAt, vN, vTone, vLook;
      void main() { vAt = position; vN = normal; vTone = aTone; vLook = vec3(aLook, aFoot); vec4 mvPosition = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n}`,
    fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\n${SHARED}${sky}varying vec3 vAt, vN, vTone, vLook; uniform vec3 uFoot; uniform vec2 uRelic;   // uRelic: how bright its skin is, and its claim
      void main() {
      #include <logdepthbuf_fragment>
      vec3 eye = cameraPosition - vAt, j = uJ + vec3(0.0, 0.07, 0.0) - vAt, n = normalize(vN); float far = length(eye), d2 = dot(j, j); vec3 v = eye / far; if (dot(n, v) < 0.0) n = -n;
      vec3 grain = texture2D(uNoise, vAt.xz * 9.0 + vAt.y * vec2(7.0, 5.0)).rgb, fine = texture2D(uNoise, vAt.zy * 31.0 + vAt.x * 13.0).rgb; n = normalize(n + (vec3(grain.g, fine.g, fine.b) - 0.5) * 1.1);
      float low = smoothstep(0.022, 0.0, vLook.z + 0.02 * (grain.r - 0.5)), claim = vLook.x * (1.0 - low);
      vec3 skin = mix(vTone * (0.25 + 1.5 * smoothstep(0.25, 0.75, grain.g * 0.6 + fine.r * 0.4)) * (0.6 + 0.8 * fine.b), uFoot * (0.7 + 0.6 * grain.g), low * 0.75);
      vec3 col = skin * uRelic.x * (mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (0.45 + 0.55 * smoothstep(0.0, 0.03, vLook.z)) + uMoon * canopy(vAt.xz) * max(0.0, dot(n, uMoonDir)) + uJellyColor * uJellyLight * 1.2 / (d2 + uJellySoft.x) * max(0.0, dot(j * inversesqrt(d2 + 1e-6), n)));
      col += uMoon * canopy(vAt.xz) * vLook.y * (1.0 - low) * 0.35 * pow(max(0.0, dot(n, normalize(uMoonDir + v))), 28.0);
      col += vTone * uEmit * uRelic.y * claim * (0.3 + 0.7 * grain.r) * (0.75 + 0.25 * sin(uT * 0.7 + vAt.x * 3.0));      // (the claim, going out)
      col = mix(col, mistLit(vec3(0.0)), mistAt(vAt, max(0.0, vLook.z), texture2D(uGlowMap, onMap(vAt.xz)).a) * 0.8);
      gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const meshes = shapes.map((g, i) => { const m = new THREE.Mesh(g, material); m.name = `rival relic: ${list[i].id}`; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); return m; });
  // (the Farbell's sea takes the coast's hills down flat: what stood on them is gone while they are)
  const settle = () => { for (let i = 0; i < meshes.length; i++) meshes[i].visible = Math.abs(at(list[i].x, list[i].z) - list[i].y) < 0.01; };
  const near = (x, z, r) => list.some((p) => hypot(p.x - x, p.z - z) < r);
  return { list, meshes, settle, near, apart: (treasures) => treasures.filter(({ at: [x, , z] }) => !near(x, z, 0.17)), shade(q, px, m) { for (const p of list) { const x = px(p.x), y = px(p.z), r = 0.075 * m, g = q.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, '#009000'); g.addColorStop(1, '#000'); q.fillStyle = g; q.fillRect(x - r, y - r, r * 2, r * 2); } } };
}
