// The shape of the Nightmantle (src/nightmantle-model.js bends it and paints it): one mesh, made here once, in three cuts of detail in one index (near, from the play camera, from far off).
//
//   body    a foil round each rib from wingtip to wingtip, with what lies under its skin raised on it: spine, brows, shoulders, the rays its wings are strung on; its front opens into a mouth
//   face    needle teeth in both jaws, like bars before the light it swallowed; heavy brows over its eyes; two ribbed horns that hook inward
//   thorns  mother-of-pearl that has grown out of it: down its spine, over its shoulders, along the front of its wings, down its tail to a barbed sting. They bristle, and are gone once it's well
//
// Every point says how it is bent: aHow (what it is of: 0 skin and all that sits on it, 1 tail, 2 head and horns, 3 an eye; which side; how far out, or along; how far from back to front).
// aOn: where on it (dm), 1 its back .. -1 its belly (over 1.5: down its throat; 9: a thorn), how far from tail to nose. aMouth: which way it goes as the mouth opens (or, w 1, as it scowls).
// aGrow: how far a thorn stands out here, and how far in from its wing's torn back edge this is (dm)
import * as THREE from 'three';
import { smooth } from './barrowback-model.js';

const TAU = Math.PI * 2, { sin, cos, exp, abs, min, max, PI, pow, sqrt, atan2, hypot } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, own = (n) => { const q = sin(n * 127.1 + 3.7) * 43758.5453; return q - Math.floor(q); };
export const HALF = 0.35, TAIL = 0.36;

// its outline: at each share of the way out to a tip, where the front and the back edge are, and how thick it is there (dm)
const K = [0, 0.06, 0.12, 0.155, 0.22, 0.35, 0.5, 0.65, 0.8, 0.9, 0.96, 1], LE = [1.40, 1.39, 1.33, 1.12, 1.00, 0.97, 0.78, 0.40, -0.14, -0.60, -0.93, -1.20], TE = [-1.42, -1.36, -1.26, -1.19, -1.02, -0.74, -0.55, -0.52, -0.66, -0.88, -1.05, -1.22], TH = [0.60, 0.60, 0.57, 0.53, 0.45, 0.29, 0.18, 0.11, 0.066, 0.042, 0.026, 0.004];
const ip = (L, s) => { let i = 0; while (i < K.length - 2 && s > K[i + 1]) i++; const slope = (j) => (L[min(j + 1, K.length - 1)] - L[max(j - 1, 0)]) / (K[min(j + 1, K.length - 1)] - K[max(j - 1, 0)]) * (j ? 1 : 0), h = K[i + 1] - K[i], t = clamp((s - K[i]) / h), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * L[i] + (t3 - 2 * t2 + t) * h * slope(i) + (3 * t2 - 2 * t3) * L[i + 1] + (t3 - t2) * h * slope(i + 1); };
export const front = (s) => ip(LE, s) * 0.1, back = (s) => ip(TE, s) * 0.1;      // (m; s: 0 its middle .. 1 a tip)
export const twist = (s, c) => 0.5 + (c - 0.5) * min(1, (front(s) - back(s)) / 0.16);      // (its front and back edges bend apart only where there is wing between them)
const foil = (q) => 2.969 * sqrt(q) - 1.260 * q - 3.516 * q * q + 2.843 * q * q * q - 1.036 * q * q * q * q;

// what lies under its skin: how far that lifts it (m) at (x, z) dm, x out from its middle
const hump = (d, w) => exp(-((d / w) ** 2)), BROW = [[0.2, 1.33], [0.42, 1.2], [0.6, 0.98], [0.72, 0.6], [1.02, 0.1]];
const toBrow = (x, z) => { let d = 9; for (let i = 0; i < BROW.length - 1; i++) { const [a, b] = BROW[i], u = BROW[i + 1][0] - a, v = BROW[i + 1][1] - b, k = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v)); d = min(d, hypot(x - a - u * k, z - b - v * k)); } return d; };
export const rays = (x, z) => atan2(z + 2.6, x + 0.4);      // (its wings are strung from its shoulders like a fan)
function relief(x, z, up) {
  const fan = smooth(0.8, 1.5, x) * smooth(3.5, 2.6, x), string = pow(0.5 + 0.5 * sin(rays(x, z) * 34), 2) - 0.35;
  if (up < 0) return 0.0012 * fan * string + 0.004 * hump(x - 0.45, 0.2) * smooth(-0.6, -0.2, z) * smooth(1.0, 0.7, z);
  return 0.0065 * hump(x, 0.13) * smooth(1.3, 0.9, z) * (0.72 + 0.28 * sin(z * 27)) - 0.0035 * hump(x - 0.3, 0.13) * smooth(1.35, 1.1, z) * smooth(-1.2, -0.4, z)
    + 0.0085 * hump(toBrow(x, z), 0.105) * mix(0.55, 1, smooth(0.1, 0.9, z)) + 0.0065 * hump(x - 1.02, 0.3) * hump(z - 0.12, 0.55) - 0.003 * hump(x - 1.42, 0.13) * hump(z - 0.2, 0.6) + 0.0022 * fan * string;
}
// one point of its skin, `s` out (below 0: left), `k` round from the front edge (above 0 over its back): where it is, which way it goes as the mouth opens, how far down its throat
const mouthAt = (as) => smooth(0.138, 0.1, as);
export function skinAt(s, k) {
  const as = abs(s), c = 0.5 * (1 + cos(k)), up = k < 0 ? -1 : 1, b = back(as), F = front(as), m = mouthAt(as), f = exp(-((k / 0.62) ** 2)), deep = exp(-((k / 0.2) ** 2)), ak = abs(k); let z = mix(b, F, c), y = ip(TH, as) * foil(1 - c) * (up > 0 ? 0.062 : 0.05);
  y += relief(as * 3.5, z * 10, up) * smooth(0.02, 0.1, 1 - c) * smooth(0, 0.08, c) * smooth(1, 0.9, as); y -= m * f * smooth(0, 0.16, ak) * (up > 0 ? 0.0035 : 0.002); y += m * 0.0032 * hump(ak - 0.42, 0.13);      // (its lips)
  z += m * (-0.115 * deep + (up < 0 ? 0.011 * hump(ak - 0.42, 0.22) : 0.004 * hump(ak - 0.4, 0.2))) - (up > 0 ? 0.006 * m * hump(as * 3.5, 0.12) * f : 0);      // (its lower jaw stands out before the upper; the upper is notched)
  const o = m * f * smooth(0, 0.16, ak); return { x: s * HALF, y: y * up, z, c: twist(as, c), up: ak < 1e-6 ? 0.2 : sin(k), throat: 5.6 * m * deep, open: [0, up > 0 ? 0.0125 * o * (1 - 0.3 * (as / 0.12) ** 2) : -0.031 * o * (1 - 0.25 * (as / 0.12) ** 2), up > 0 ? 0.003 * o : -0.012 * o], edge: (z - b) * 10 };
}

const half = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const OUT = [...half(24, (t) => 0.172 * t), ...half(40, (t) => 0.172 + 0.828 * (0.72 * t + 0.28 * (1 - (1 - t) ** 2))).slice(1)];                                                           // where the skin has a rib, out along a wing (4n of them)
const TOP = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.36, 0.43, 0.5, 0.58, 0.67, 0.77, 0.88, 1, 1.13, 1.27, 1.42, 1.57, 1.72, 1.87, 2.02, 2.17, 2.32, 2.47, 2.62, 2.78, 2.95, PI], ROUND = [...TOP, ...TOP.slice(1, -1).reverse().map((k) => -k)];      // and its points round one, from the front edge over the back

export function sculpt() {
  const P = [], N = [], M = [], H = [], O = [], G = [], cuts = [[], [], []], nose = (z) => clamp((z + 0.5) / 0.72);
  const put = (x, y, z, how, on, m = [0, 0, 0, 0], g = [0, 0, 0, 9], n = null) => { P.push(x, y, z); H.push(...how); O.push(...on, nose(z)); M.push(m[0], m[1], m[2], m[3] || 0); G.push(...g); N.push(...(n || [0, 0, 0])); return P.length / 3 - 1; };
  // a sheet of nu x nv squares from point k0, coarser by `steps` in each cut (0: not there at all)
  const weave = (k0, nu, nv, wrap, flip, steps = [1, 2, 4]) => steps.forEach((q, cut) => { if (!q) return; const w = wrap ? nv : nv + 1, ix = cuts[cut]; for (let i = 0; i < nu; i += q) for (let j = 0; j < nv; j += q) { const j1 = wrap ? (j + q) % nv : min(nv, j + q), i1 = min(nu, i + q), a = k0 + i * w + j, b = k0 + i * w + j1, c = k0 + i1 * w + j, d = k0 + i1 * w + j1; ix.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); } });
  // a thorn: from a root, its way, how long, how thick, and how it hooks; `bind(x, y, z)` says how that place is bent
  const F = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), at = new THREE.Vector3(), nn = new THREE.Vector3();
  const thorn = (root, way, long, thick, hook, how, mouth = [0, 0, 0, 0], steps = [1, 1, 0], flat = 1) => {
    F.set(...way).normalize(); X.set(0, 1, 0.01).cross(F); if (X.lengthSq() < 0.01) X.set(1, 0, 0); X.normalize(); Y.crossVectors(F, X); const k0 = P.length / 3, NU = 4, NV = 6, id = P.length % 97 / 97;
    for (let i = 0; i <= NU; i++) { const u = i / NU, r = thick * pow(1 - u, 0.8) + 1e-5, lift = u * long; for (let j = 0; j < NV; j++) { const a = j / NV * TAU; at.copy(F).multiplyScalar(lift - 0.0025).addScaledVector(X, cos(a) * r * flat).addScaledVector(Y, sin(a) * r).add(nn.set(...hook).multiplyScalar(u * u * long)); const g = [at.x, at.y, at.z, 9]; nn.copy(X).multiplyScalar(cos(a) / flat).addScaledVector(Y, sin(a)).addScaledVector(F, thick / long).normalize(); put(...root, how, [u, id, 9], mouth, g, [nn.x, nn.y, nn.z]); } }
    weave(k0, NU, NV, true, false, steps.map((q) => (q ? (q === 2 ? 2 : 1) : 0)));
  };
  const onSkin = (s, k, way, long, thick, hook, steps, lip) => { const p = skinAt(s, k); thorn([p.x, p.y, p.z], way, long, thick, hook, [0, s < 0 ? -1 : 1, abs(s), p.c], lip ? p.open : undefined, steps); };

  // ---- body and wings in one: from the left tip to the right one
  const ribs = [...OUT.slice(1).reverse().map((s) => -s), ...OUT];
  for (const s of ribs) for (const k of ROUND) { const p = skinAt(s, k), as = abs(s); put(p.x, p.y, p.z, [0, s < 0 ? -1 : 1, as, p.c], [s * 3.5, p.z * 10, p.up + p.throat], p.open, [0, 0, 0, max(0, p.edge)]); }
  weave(0, ribs.length - 1, ROUND.length, true, false); const skin = P.length / 3;

  // ---- its teeth: long ones and short, the lower row standing outside the upper
  for (const [up, n, k, reach] of [[1, 15, 0.31, 0.112], [-1, 14, -0.35, 0.106]]) for (let i = 0; i < n; i++) { const s = mix(-reach, reach, (i + 0.5) / n), big = 0.55 + 0.45 * own(i * 3 + up) + (abs(abs(s) - 0.055) < 0.012 ? 0.35 : 0); onSkin(s, k, [s * 1.4, -up, up > 0 ? 0.32 : 0.42], (up > 0 ? 0.0125 : 0.0145) * big, 0.0017, [0, 0, up > 0 ? -0.28 : -0.4], [1, 1, 0], true); }
  // ---- its thorns
  for (let i = 0; i < 15; i++) { const t = i / 14, z = mix(1.12, -1.18, t), k = Math.acos(clamp(2 * (z * 0.1 - back(0)) / (front(0) - back(0)) - 1, -1, 1)); onSkin(0.0001, k, [0, 1, -0.75], 0.011 + 0.012 * sin(PI * min(1, t * 1.25)) + (i & 1 ? 0 : 0.004), 0.0034, [0, 0.05, -0.45], [1, 1, i % 3 ? 0 : 1]); }      // down its spine
  for (const d of [-1, 1]) {
    for (let i = 0; i < 9; i++) { const s = 0.19 + 0.062 * i + 0.012 * own(i), big = 1 - 0.075 * i; onSkin(d * s, 0.34, [d * 0.75, 0.22, 0.75], (0.011 + 0.009 * own(i * 7 + 1)) * big, 0.003 * big, [d * 0.35, 0.05, -0.55], [1, 1, 0]); }                                             // along the front of its wings
    for (const [x, z, long] of [[0.9, 0.55, 0.018], [1.1, 0.28, 0.023], [1.0, -0.05, 0.016], [1.3, 0.02, 0.014], [0.78, -0.4, 0.012], [0.62, 0.78, 0.013]]) { const s = x / 3.5, k = Math.acos(clamp(2 * (z * 0.1 - back(s)) / (front(s) - back(s)) - 1, -1, 1)); onSkin(d * s, k, [d * 0.4, 1, -0.55], long, 0.0036, [d * 0.1, 0, -0.45], [1, 1, long > 0.02 ? 1 : 0]); }      // over its shoulders
  }

  // ---- its horns: ribbed, flat, rolled a little inward, each ending in a hook; and its brows, eyes and the lids round them
  for (const d of [-1, 1]) {
    const C = new THREE.CatmullRomCurve3([[0.036, 0.001, 0.078], [0.049, 0.004, 0.116], [0.056, 0.001, 0.152], [0.055, -0.011, 0.184], [0.047, -0.026, 0.206], [0.036, -0.038, 0.214]].map(([x, y, z]) => new THREE.Vector3(d * x, y, z))), k0 = P.length / 3, NU = 32, NV = 12, S = new THREE.Vector3(), U = new THREE.Vector3();
    const wide = (u) => 0.0175 * pow(max(0, 1 - pow(u, 2.2)), 0.6) * mix(1.1, 0.75, u), fat = (u) => 0.0085 * mix(1.25, 0.5, u) * sqrt(max(0, 1 - u ** 4));
    const place = (u, a) => { const p = C.getPoint(u), T = C.getTangent(u); S.set(0, 1, 0).cross(T).normalize(); U.crossVectors(T, S); const rib = 1 + 0.07 * pow(abs(sin(u * 34)), 3) * smooth(1, 0.7, u), w = wide(u) * rib, t = fat(u) * rib, tw = 0.45 * u * d, cup = -0.35 * d * wide(u) * sin(a) ** 2, x = cos(a) * t + cup, y = sin(a) * w; return [p, x * cos(tw) - y * sin(tw), x * sin(tw) + y * cos(tw), y]; };
    for (let i = 0; i <= NU; i++) for (let j = 0; j < NV; j++) { const u = i / NU, a = j / NV * TAU, [p, x, y, q] = place(u, a); put(p.x + S.x * x + U.x * y, p.y + S.y * x + U.y * y, p.z + S.z * x + U.z * y, [2, d, u, 1], [d * (0.9 + q * 10), 1.2 + 3 * u, 0.3 + 0.4 * cos(a) * d]); }
    weave(k0, NU, NV, true, false);
    { const p = C.getPoint(0.97), T = C.getTangent(0.97); thorn([p.x, p.y, p.z], [T.x, T.y, T.z], 0.016, 0.0042, [-d * 0.35, -0.15, -0.4], [2, d, 0.97, 1], undefined, [1, 1, 1]); }
    for (let i = 0; i < 6; i++) { const u = 0.3 + 0.115 * i, [p, x, y] = place(u, -PI / 2); thorn([p.x + S.x * x + U.x * y, p.y + S.y * x + U.y * y, p.z + S.z * x + U.z * y], [d * 0.3 - U.x, -U.y, -U.z + 0.35], 0.0105 - 0.0008 * i, 0.0024, [0, 0, -0.35], [2, d, u, 1], undefined, [1, 0, 0]); }
    // an eye in its lids, sunk under its brow
    for (const [r, sx, sy, sz, kind, dx, nu, nv] of [[0.0162, 0.8, 0.95, 1.35, 2, -0.0068, 12, 16], [0.0108, 1, 1, 1.05, 3, 0.0012, 12, 16]]) {
      const e0 = P.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j < nv; j++) { const t = i / nu * PI, a = j / nv * TAU, e = [cos(t), sin(t) * sin(a), sin(t) * cos(a)]; put(d * (0.0585 + dx + e[0] * r * sx), 0.0095 + e[1] * r * sy, 0.1075 + e[2] * r * sz, [kind, d, 0, 1], kind > 2 ? e : [d * 0.62, 1.0 + e[2] * 0.1, 0.5]); }
      weave(e0, nu, nv, true, d < 0, kind > 2 ? [1, 2, 2] : [1, 2, 4]);
    }
    { const b0 = P.length / 3, nu = 12, nv = 12; for (let i = 0; i <= nu; i++) for (let j = 0; j < nv; j++) { const t = i / nu * PI, a = j / nv * TAU, along = -cos(t), w = sin(t), r = 1 + 0.12 * sin(along * 9 + 1), x = sin(a) * w * 0.0105 * r, y = cos(a) * w * 0.0072 * r + 0.0045 * (1 - along * along), z = along * 0.03; put(d * (0.0595 + x - 0.006 * smooth(0, 1, along) + 0.0015 * y), 0.0235 + y - 0.24 * z, 0.1035 + z, [2, d, 0, 1], [d * (0.6 + x * 10), 1.05 + z * 10, 0.9], [-d * 0.0012, -0.0085, 0.002, 1]); } weave(b0, nu, nv, true, d < 0);
      for (const [z, long] of [[-0.02, 0.016], [-0.006, 0.012], [0.008, 0.009]]) thorn([d * 0.062, 0.031 - 0.24 * z, 0.1035 + z], [d * 0.55, 1, -0.7], long, 0.003, [0, 0, -0.4], [2, d, 0, 1], [-d * 0.0012, -0.0085, 0.002, 1], [1, 1, 0]); }
    // the two small fins beside the root of its tail
    { const f0 = P.length / 3, nu = 8, nv = 8; for (let i = 0; i <= nu; i++) for (let j = 0; j < nv; j++) { const u = i / nu, a = j / nv * TAU, w = 0.0125 * sqrt(max(0, 1 - (1.7 * u - 0.7) ** 2 * (u > 0.41 ? 1 : 0.6))) + 1e-4; put(d * (0.013 + 0.024 * u + cos(a) * w), sin(a) * 0.0028 * (1 - u) - 0.004 * u, -0.112 - 0.064 * u + 0.006 * cos(a) * u, [2, d, 0, 1], [d * (0.3 + u * 0.4), -1.1 - 0.6 * u, sin(a)]); } weave(f0, nu, nv, true, d < 0, [1, 2, 0]); }
  }

  // ---- its tail: edged like a whip, thorns down it, and a barbed sting on top
  { const k0 = P.length / 3, NU = 40, NV = 8; for (let i = 0; i <= NU; i++) for (let j = 0; j < NV; j++) { const u = i / NU, a = j / NV * TAU, r = (0.0108 * pow(1 - u, 0.85) + 0.0009) * (1 + 0.1 * pow(abs(sin(u * 60)), 4) * (1 - u)) * (j % 2 ? 0.86 : 1.08); put(cos(a) * r, sin(a) * r, -0.12 - u * 0.3, [1, 1, u, 0], [0.3 * cos(a), -1.2 - 3 * u, sin(a) + 0.35]); } weave(k0, NU, NV, true, false); }
  for (let i = 0; i < 11; i++) { const u = 0.05 + 0.075 * i, r = 0.0108 * pow(1 - u, 0.85); thorn([0, r * 0.9, -0.12 - u * 0.3], [0, 1, 0], 0.015 * (1 - 0.6 * u), 0.0027 * (1 - 0.5 * u), [0, 0, 0], [1, 1, u, 0], undefined, [1, 1, 0]); }
  { const k0 = P.length / 3, NU = 14, ribs_ = [0, 0.5, 1, 0.5]; for (let i = 0; i <= NU; i++) for (let j = 0; j < 4; j++) { const t = i / NU, u = 0.3 + 0.36 * t, barb = 1 + 0.9 * (1 - (t * 7 % 1)) * (i < NU ? 1 : 0), w = 0.0034 * pow(1 - t, 0.6) * barb, a = j / 4 * TAU; put(0, 0, -0.12 - u * 0.3, [1, 1, u, 0], [t, 0.4, 9], undefined, [cos(a) * w, 0.0065 * (1 - u) + 0.017 * sin(min(1, t * 1.6) * PI / 2) * (0.6 + 0.4 * t) + sin(a) * w * 0.4, 0, 9], [cos(a), sin(a) + 0.3 * ribs_[j], 0]); } weave(k0, NU, 4, true, false, [1, 1, 2]); }

  const g = new THREE.BufferGeometry(); for (const [name, a, n] of [['position', P, 3], ['aMouth', M, 4], ['aHow', H, 4], ['aOn', O, 4], ['aGrow', G, 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  g.setIndex(cuts[0]); g.computeVertexNormals(); const nor = g.attributes.normal.array; for (let i = 0; i < N.length; i += 3) if (N[i] || N[i + 1] || N[i + 2]) { nor[i] = N[i]; nor[i + 1] = N[i + 1]; nor[i + 2] = N[i + 2]; }      // (a thorn has no size at rest: its normals are given)
  g.setIndex(cuts.flat()); g.userData.cuts = cuts.map((c) => c.length); g.userData.skin = skin; return g;
}
