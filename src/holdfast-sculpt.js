// The Holdfast's skin, modelled once when the coast is built (its bones and shaders: src/holdfast-model.js).
//
// It lies along -z with its spine level at y = 0 and the back of its skull at z = 0; metres. The trunk, neck and tail are one tube round a spine of NODES bones; the head is
// drawn in from all round onto a lump of rounded shapes, and has a jaw of its own; each leg is a straight tube along +z that two bones bend at the knee, and a foot with five long
// toes. On its back stand SPINES flat curved spines, and on its flanks lie STRIPS of old skin that tear off once. About 6,800 triangles, one draw.
//
// Each corner says: which two bones have it and how much of the second (aBone); what it is, how open it lies to the sky, how far along the animal it is (0 its nose .. 1 its tail's
// tip) and a number of its own (aFx); where it is on the skin, in metres (aUv); and for a spine, a strip or a toe, where that grows from and how far out along it this is (aRoot).
import * as THREE from 'three';

const { sin, cos, exp, sqrt, abs, min, max, floor, hypot, sign, PI } = Math, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
export const hash = (a, b = 0) => { const s = sin(a * 127.1 + b * 311.7) * 43758.5453; return s - floor(s); };

export const LONG = 0.64, NODES = 15, SEG = LONG / (NODES - 1), CHEST = 2, HIPS = 6;      // how long its spine is, skull to tail; its bones along that, and which of them its forelegs and hind legs hang from
export const HEAD = NODES, JAW = NODES + 1, LEG = (i) => NODES + 2 + i * 3, BONES = NODES + 2 + 12;      // (a leg's three: upper, lower, foot)
export const SPINES = 40, STRIPS = 14;
export const KIND = { skin: 0, crest: 1, eye: 2, mouth: 3, claw: 4, strip: 5, toe: 6 };
export const FACE = 0.023;                    // how far before the back of its skull the middle of its head is
export const EYE = [0.0225, 0.0058, 0.0125], HINGE = [0, -0.006, -0.016];      // in the head's own space: an eye (the other mirrored), and where its jaw hangs from
export const LEGS = [{ l1: 0.060, l2: 0.060, r: 0.0118 }, { l1: 0.070, l2: 0.070, r: 0.0142 }];      // fore, hind: the two bones' lengths, how thick
export const ANKLE = 0.010;                   // how high over its sole a foot's own middle is

// a table of rows [u, ...values], read as a smooth curve
const table = (T) => (u, k) => {
  let i = 0; while (i < T.length - 2 && u > T[i + 1][0]) i++; const a = T[i], b = T[i + 1], t = clamp((u - a[0]) / (b[0] - a[0])), h = b[0] - a[0], t2 = t * t, t3 = t2 * t;
  const m = (j) => { const p = T[max(0, j - 1)], n = T[min(T.length - 1, j + 1)]; return (n[k] - p[k]) / ((n[0] - p[0]) || 1); };
  return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * m(i) + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * h * m(i + 1);
};
// along its spine: half its width, how far it goes up from there, and down
const BODY = table([[0, 0.004, 0.004, 0.004], [0.012, 0.020, 0.016, 0.020], [0.04, 0.027, 0.021, 0.030], [0.09, 0.028, 0.020, 0.033], [0.15, 0.036, 0.022, 0.035], [0.24, 0.045, 0.025, 0.040], [0.34, 0.047, 0.026, 0.042], [0.42, 0.039, 0.025, 0.036], [0.47, 0.030, 0.024, 0.029], [0.52, 0.0245, 0.024, 0.026], [0.60, 0.0185, 0.024, 0.024], [0.70, 0.0130, 0.022, 0.022], [0.80, 0.0090, 0.018, 0.018], [0.90, 0.0056, 0.012, 0.012], [0.97, 0.0030, 0.006, 0.006], [1, 0.0008, 0.001, 0.001]]);
export const back = (u) => BODY(u, 2);

class Skin {
  constructor() { this.p = []; this.uv = []; this.fx = []; this.bone = []; this.root = []; this.ix = []; this.n = 0; }
  put([x, y, z], { uv = [0, 0], kind = 0, open = 1, along = 0, own = 0, bone = [0, 0, 0], root = [0, 0, 0, 0] }) { this.p.push(x, y, z); this.uv.push(...uv); this.fx.push(kind, open, along, own); this.bone.push(...bone); this.root.push(...root); return this.n++; }
  // a sheet of corners, f(i / nu, j / nv) => [point, what it is]
  grid(nu, nv, f, flip = false) {
    const from = this.n; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) this.put(...f(i / nu, j / nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = from + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; for (const t of [[a, c, b], [b, c, d]]) { const q = flip ? [t[0], t[2], t[1]] : t, P = (k) => this.p.slice(k * 3, k * 3 + 3).map((v) => v.toFixed(6)).join(); const [u, v, w] = q.map(P); if (u !== v && v !== w && u !== w) this.ix.push(...q); } }
    return from;
  }
  // smooth all round: corners at one spot of one kind share a normal, whichever sheet they are of
  build() {
    const { p, ix } = this, N = new Float32Array(p.length), sums = new Map(), key = (k) => `${this.fx[k * 4]},${this.bone[k * 3]},${p[k * 3].toFixed(5)},${p[k * 3 + 1].toFixed(5)},${p[k * 3 + 2].toFixed(5)}`;
    for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3], x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2]; for (const k of [a, b, c]) { N[k] += y * w - z * v; N[k + 1] += z * u - x * w; N[k + 2] += x * v - y * u; } }
    for (let k = 0; k < this.n; k++) { const s = key(k), q = sums.get(s) || sums.set(s, [0, 0, 0]).get(s); for (let i = 0; i < 3; i++) q[i] += N[k * 3 + i]; }
    for (let k = 0; k < this.n; k++) { const q = sums.get(key(k)), l = hypot(...q) || 1; for (let i = 0; i < 3; i++) N[k * 3 + i] = q[i] / l; }
    const g = new THREE.BufferGeometry(), f = (name, a, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    f('position', p, 3); f('normal', N, 3); f('aUv', this.uv, 2); f('aFx', this.fx, 4); f('aBone', this.bone, 3); f('aRoot', this.root, 4); g.setIndex(ix);
    return g;
  }
}
// which two of its spine's bones have what is at u
const onSpine = (u) => { const q = clamp(u) * (NODES - 1), a = min(NODES - 2, floor(q)); return [a, a + 1, q - a]; };

export function sculpt() {
  const S = new Skin();
  // --- neck, trunk and tail: keeled above, loose below, a fold under its throat; more rings where it bends most
  const section = (u, a) => {
    const w = BODY(u, 1), up = BODY(u, 2), down = BODY(u, 3), c = cos(a), s = sin(a), keel = s > 0 ? s ** 10 * 0.005 * smooth(1, 0.85, u) : 0, sag = s < 0 ? 0.004 * smooth(0.10, 0.30, u) * smooth(0.46, 0.38, u) : 0, rib = 0.0016 * sin(u * 150 + s * 2.5) * smooth(0.16, 0.22, u) * smooth(0.42, 0.36, u) * c * c;
    return [sign(c) * abs(c) ** 0.86 * (w + rib), s > 0 ? s ** 0.9 * up + keel : -((-s) ** 0.94) * (down + sag)];
  };
  S.grid(14, 56, (i, j) => { const u = j ** 0.92, a = i * TAU - PI / 2, [x, y] = section(u, a), round = BODY(u, 1) + BODY(u, 2); return [[x, y, -u * LONG], { uv: [(i - 0.5) * TAU * round * 0.62, u * LONG], open: 0.42 + 0.58 * smooth(-0.9, 0.5, sin(a)), along: 0.12 + 0.88 * u, bone: onSpine(u) }]; });

  // --- its head: rounded shapes run together, looked at along rays from a line through its middle. x across, y up, z ahead, in tenths of a metre as they are written
  const ball = (x, y, z, cx, cy, cz, rx, ry, rz) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz; return (sqrt(a * a + b * b + c * c) - 1) * min(rx, ry, rz); }, join = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return mix(b, a, h) - k * h * (1 - h); };
  const knobs = Array.from({ length: 46 }, (_, i) => { const r = Math.floor(i / 5), z = -0.14 + r * 0.076 + 0.03 * (hash(i, 1) - 0.5), x = ((i % 5) - 2 + (r & 1) * 0.5) * 0.082; return [x, z, 0.034 + 0.014 * hash(i, 2)]; }).filter(([x]) => abs(x) < 0.19);
  const upper = (x, y, z) => {
    const q = x; x = abs(x); let d = ball(x, y, z, 0, 0.02, -0.08, 0.285, 0.245, 0.38); d = join(d, ball(x, y, z, 0, 0.012, 0.19, 0.212, 0.178, 0.27), 0.10); d = join(d, ball(x, y, z, 0, 0.004, 0.315, 0.180, 0.150, 0.150), 0.07); d = join(d, ball(x, y, z, 0.165, 0.115, 0.085, 0.085, 0.060, 0.135), 0.05); d = join(d, ball(x, y, z, 0.17, -0.06, 0.20, 0.055, 0.04, 0.26), 0.05); d = join(d, ball(x, y, z, 0.20, -0.09, -0.17, 0.10, 0.13, 0.13), 0.08);
    if (y > 0) for (const [kx, kz, r] of knobs) { const dx = q - kx, dz = z - kz; if (dx * dx + dz * dz > 0.012) continue; const top = 0.215 - 0.22 * max(0, kz - 0.12) - kx * kx * 1.7; d = join(d, hypot(dx, (y - top) * 0.8, dz) - r, 0.018); }
    return max(d, -(y + 0.085 + 0.02 * smooth(0.3, 0.5, z)));
  };
  const lower = (x, y, z) => { x = abs(x); let d = ball(x, y, z, 0, -0.095, 0.08, 0.195, 0.100, 0.34); d = join(d, ball(x, y, z, 0, -0.09, 0.285, 0.155, 0.074, 0.145), 0.06); d = join(d, ball(x, y, z, 0.17, -0.12, -0.12, 0.10, 0.12, 0.16), 0.08); d = join(d, ball(x, y, z, 0, -0.17, -0.12, 0.20, 0.17, 0.28), 0.08); return max(d, y + 0.088); };
  const drawnIn = (F, cy, z, a) => { let r = 0.5; const c = cos(a), s = sin(a); for (let k = 0; k < 40; k++) { const d = F(c * r, cy + s * r, z); if (d < 0.0008 || r < 0.003) break; r -= d * 0.8; } return max(0.001, r); };
  const lump = (F, cy, z0, z1, nu, nv, bone, about) => { const last = []; return S.grid(nu, nv, (i, j) => {      // (last: how far along its skin each line of it has come)
    const a = i * TAU - PI / 2, z = z0 + (z1 - z0) * (0.5 - 0.5 * cos(PI * mix(0.04, 1, j))), r = j === 1 ? 0.0005 : drawnIn(F, cy, z, a), x = cos(a) * r, y = cy + sin(a) * r, was = last[i * nu] || [r, z, 0]; last[i * nu] = [r, z, was[2] + hypot(r - was[0], z - was[1])];
    return [[x * 0.1, y * 0.1, z * 0.1], { uv: [(a + PI / 2) * 0.021 * min(1, r / 0.16), last[i * nu][2] * 0.1], bone, ...about(x, y, z) }];
  }, true); };
  const at = [HEAD, HEAD, 0], jaw = [JAW, JAW, 0];
  lump(upper, 0.02, -0.40, 0.465, 24, 24, at, (x, y, z) => ({ kind: y < -0.08 && z > -0.1 ? KIND.mouth : KIND.skin, open: 0.45 + 0.55 * smooth(-0.1, 0.12, y), along: 0.10 * (0.46 - z), own: smooth(0.10, 0.19, y) * smooth(-0.24, -0.02, z) }));
  lump(lower, -0.13, -0.40, 0.43, 16, 14, jaw, (x, y, z) => ({ kind: y > -0.094 && z > -0.1 ? KIND.mouth : KIND.skin, open: 0.3 + 0.3 * smooth(-0.3, -0.1, y), along: 0.10 * (0.46 - z) }));
  // its eyes: each a dome turned out and a little ahead. aUv: how far across it and up it this is, -1..1
  for (const side of [1, -1]) S.grid(8, 6, (i, j) => { const x = i * 2 - 1, y = j * 2 - 1, k = max(abs(x), abs(y)) / (hypot(x, y) || 1), u = x * k, v = y * k, out = sqrt(max(0, 1 - u * u - v * v)), t = side * (PI / 2 - 0.42), X = u * 0.0076, Z = out * 0.0066; return [[side * EYE[0] - side * 0.0022 + X * cos(t) + Z * sin(t), EYE[1] + v * 0.0070, EYE[2] - X * sin(t) + Z * cos(t)], { uv: [u, v], kind: KIND.eye, along: 0.04, own: side, bone: at }]; });

  // --- its legs, and its feet
  for (let i = 0; i < 4; i++) {
    const { l1, l2, r } = LEGS[i < 2 ? 0 : 1], all = l1 + l2, b = LEG(i), side = i % 2 ? -1 : 1, fat = i < 2 ? 1 : 1.12, along = i < 2 ? 0.26 : 0.5;
    S.grid(8, 11, (u, v) => { const z = mix(-0.016, all + 0.002, v), a = u * TAU, k = z / all, R = v === 0 ? 0.001 : r * (1.0 + 0.55 * exp(-(((k - 0.14) / 0.2) ** 2)) + 0.18 * exp(-(((k - 0.56) / 0.12) ** 2)) - 0.42 * smooth(0.62, 0.95, k)); return [[cos(a) * R, sin(a) * R * 1.1, z], { uv: [a * r, z], open: 0.55 + 0.35 * smooth(0, 0.7, k), along, bone: [b, b + 1, smooth(l1 - 0.013, l1 + 0.013, z)] }]; }, true);
    const foot = [b + 2, b + 2, 0], long = i < 2 ? [0.024, 0.034, 0.039, 0.034, 0.022] : [0.022, 0.034, 0.046, 0.050, 0.029];
    S.grid(8, 4, (u, v) => { const a = u * TAU, t = v * PI, x = sin(t) * cos(a) * 0.0135 * fat, y = -cos(t) * 0.0085, z = sin(t) * sin(a) * 0.0155 * fat; return [[x, y - 0.0015, z + 0.003], { uv: [x, z], open: 0.6 + 0.3 * v, along, bone: foot }]; });
    for (let k = 0; k < 5; k++) {
      const turn = (k - 2) * 0.42 * side, len = long[k], dx = sin(turn), dz = cos(turn), way = (t) => [dx * (0.004 + len * t), -0.0035 + 0.0075 * sin(PI * min(1, t * 1.15)) - 0.0022 * t, dz * (0.006 + len * t)];
      S.grid(5, 4, (u, v) => { const a = u * TAU, [x, y, z] = way(v), R = v === 1 ? 0.0024 : 0.0052 * (1.05 - 0.34 * v) * fat; return [[x + cos(a) * R * dz, y + sin(a) * R, z - cos(a) * R * dx], { uv: [a * 0.005, v * len], kind: KIND.toe, open: 0.7, along, own: i, bone: foot, root: [0, 0, 0, v] }]; }, true);
      S.grid(4, 2, (u, v) => { const a = u * TAU, [x, y, z] = way(1), R = 0.0030 * (1 - v) + 0.0001, f = v * 0.0125; return [[x + cos(a) * R * dz + dx * f, y + sin(a) * R * 1.3 + 0.002 * v - 0.0085 * v * v, z - cos(a) * R * dx + dz * f], { uv: [u, v], kind: KIND.claw, open: 0.8, along, own: i, bone: foot, root: [0, 0, 0, 1 + v * 0.3] }]; }, true);
    }
  }

  // --- its crest, from its skull to near the tip of its tail: number 0 stands on its neck. Tall there and over its shoulders, each swept back by its own amount
  for (let i = 0; i < SPINES; i++) {
    const q = i / (SPINES - 1), u = 0.014 + 0.88 * q ** 1.05, tall = 0.1 * (0.56 * exp(-(((u - 0.05) / 0.13) ** 2)) + 0.40 * exp(-(((u - 0.26) / 0.2) ** 2)) + 0.15 * smooth(1, 0.5, u) + 0.055) * (0.88 + 0.24 * hash(i, 5)), y0 = BODY(u, 2) * 0.95 + 0.002, z0 = -u * LONG, wide = 0.0042 + 0.055 * tall, sweep = 0.30 + 0.25 * hash(i, 6), lean = 0.12 * (hash(i, 7) - 0.5);
    S.grid(4, 4, (a, v) => { const A = a * TAU, k = (1 - v) ** 0.62; return [[cos(A) * 0.0019 * k + lean * v * v * tall, y0 + v * tall - 0.002, z0 + sin(A) * wide * k - sweep * v * v * tall], { uv: [a, v], kind: KIND.crest, open: 1, along: 0.12 + 0.88 * u, own: i, bone: onSpine(u), root: [0, y0, z0, v] }]; });
  }

  // --- old skin, dead and dull, in long strips down its flanks: each holds on by its front end (aRoot) and lifts off from the back
  for (let i = 0; i < STRIPS; i++) {
    const side = i % 2 ? -1 : 1, u0 = 0.11 + 0.36 * hash(i, 11) + 0.02 * i / STRIPS, len = 0.10 + 0.08 * hash(i, 12), a0 = 0.12 + 1.15 * hash(i, 13), half = 0.16 + 0.10 * hash(i, 14);
    S.grid(2, 6, (p, v) => { const u = u0 + len * v, a = a0 + (p - 0.5) * 2 * half * (0.45 + 0.75 * sin(PI * mix(0.12, 0.86, v))) * (0.75 + 0.5 * hash(i * 7 + round(v * 6), p * 2)), [x, y] = section(u, a), k = 1 + 0.0016 / max(0.01, hypot(x, y)) + 0.05 * v ** 3, [rx, ry] = section(u0, a0); return [[side * x * k, y * k, -u * LONG], { uv: [p, v], kind: KIND.strip, open: 0.9, along: 0.12 + 0.88 * u, own: i, bone: onSpine(u), root: [side * rx, ry, -u0 * LONG, v] }]; }, side < 0);
  }
  return S.build();
}
const round = Math.round;

// its scales, as a picture that repeats: how a pebble's side leans (rg), how high it is (b: dark in the cracks between), and which pebble (a)
export function scales() {
  const n = 256, K = 15, P = Float32Array.from({ length: K * K * 3 }, (_, i) => hash(i, 31)), D = new Float32Array(n * n), own = new Float32Array(n * n), d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n * K, y = j / n * K, X = floor(x), Y = floor(y); let a = 9, b = 9, id = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const o = ((Y + q + K) % K * K + (X + p + K) % K) * 3, h = hypot(X + p + 0.18 + 0.64 * P[o] - x, Y + q + 0.18 + 0.64 * P[o + 1] - y); if (h < a) { b = a; a = h; id = P[o + 2]; } else if (h < b) b = h; }
    D[j * n + i] = smooth(0.02, 0.42, b - a) * (1 - 0.35 * a * a); own[j * n + i] = id;
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, g = (p, q) => clamp(0.5 + 2.2 * (D[p] - D[q])) * 255; d[k * 4] = g(j * n + (i + n - 1) % n, j * n + (i + 1) % n); d[k * 4 + 1] = g((j + n - 1) % n * n + i, (j + 1) % n * n + i); d[k * 4 + 2] = 255 * D[k]; d[k * 4 + 3] = 255 * own[k]; }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
