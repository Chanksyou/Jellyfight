// The Holdfast's skin, modelled once when the coast is built (its bones and shaders: src/holdfast-model.js).
//
// It lies along -z with its spine level at y = 0 and the back of its skull at z = 0; its own metres (it is drawn SIZE times that: src/holdfast-model.js). The trunk, neck and tail are
// one tube round a spine of NODES bones; the head is drawn in from all round onto a lump of rounded shapes, and has a jaw of its own; each leg is a straight tube along +z that two
// bones bend at the knee, and a foot with five long toes. Its eyes lie sunk under heavy brows, and horns stand on those, on its crown, its cheeks and under its chin; teeth in both
// jaws; hard points in rows down its back and in rings round its tail; barnacles. On its back stand SPINES ragged blades, and on its flanks lie STRIPS of old skin that tear off once.
// One draw. Its triangles lie in its index three times over, finest first (`cuts`): about 34,000 up close, 9,000 from where you play, 2,300 from far off.
//
// Each corner says: which two bones have it and how much of the second (aBone); what it is, how open it lies to the sky, how far along the animal it is (0 its nose .. 1 its tail's
// tip) and a number of its own (aFx); where it is on the skin, in metres (aUv); and for a spine, a strip or a toe, where that grows from and how far out along it this is (aRoot).
import * as THREE from 'three';

const { sin, cos, exp, sqrt, abs, min, max, floor, hypot, sign, PI } = Math, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
export const hash = (a, b = 0) => { const s = sin(a * 127.1 + b * 311.7) * 43758.5453; return s - floor(s); };

export const LONG = 0.64, NODES = 15, SEG = LONG / (NODES - 1), CHEST = 2, HIPS = 6;      // how long its spine is, skull to tail; its bones along that, and which of them its forelegs and hind legs hang from
export const HEAD = NODES, JAW = NODES + 1, LEG = (i) => NODES + 2 + i * 3, BONES = NODES + 2 + 12;      // (a leg's three: upper, lower, foot)
export const SPINES = 40, STRIPS = 12;
export const KIND = { skin: 0, crest: 1, eye: 2, mouth: 3, claw: 4, strip: 5, toe: 6, horn: 7, tooth: 8 };
export const FACE = 0.023;                    // how far before the back of its skull the middle of its head is
export const EYE = [0.0201, 0.0056, 0.0120], HINGE = [0, -0.006, -0.016];      // in the head's own space: an eye (the other mirrored), and where its jaw hangs from
export const LEGS = [{ l1: 0.060, l2: 0.060, r: 0.0118 }, { l1: 0.070, l2: 0.070, r: 0.0142 }];      // fore, hind: the two bones' lengths, how thick
export const ANKLE = 0.010;                   // how high over its sole a foot's own middle is

// a table of rows [u, ...values], read as a smooth curve
const table = (T) => (u, k) => {
  let i = 0; while (i < T.length - 2 && u > T[i + 1][0]) i++; const a = T[i], b = T[i + 1], t = clamp((u - a[0]) / (b[0] - a[0])), h = b[0] - a[0], t2 = t * t, t3 = t2 * t;
  const m = (j) => { const p = T[max(0, j - 1)], n = T[min(T.length - 1, j + 1)]; return (n[k] - p[k]) / ((n[0] - p[0]) || 1); };
  return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * m(i) + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * h * m(i + 1);
};
// along its spine: half its width, how far it goes up from there, and down
const BODY = table([[0, 0.004, 0.004, 0.004], [0.012, 0.020, 0.016, 0.018], [0.04, 0.026, 0.022, 0.026], [0.09, 0.029, 0.023, 0.030], [0.15, 0.043, 0.027, 0.036], [0.21, 0.046, 0.028, 0.039], [0.29, 0.046, 0.026, 0.041], [0.35, 0.044, 0.025, 0.040], [0.42, 0.043, 0.027, 0.035], [0.47, 0.034, 0.026, 0.029], [0.52, 0.0245, 0.024, 0.026], [0.60, 0.0185, 0.024, 0.024], [0.70, 0.0130, 0.022, 0.022], [0.80, 0.0090, 0.018, 0.018], [0.90, 0.0056, 0.012, 0.012], [0.97, 0.0030, 0.006, 0.006], [1, 0.0008, 0.001, 0.001]]);
export const back = (u) => BODY(u, 2);

class Skin {
  constructor() { this.p = []; this.uv = []; this.fx = []; this.bone = []; this.root = []; this.cuts = [[], [], []]; this.ix = this.cuts[0]; this.n = 0; }
  put([x, y, z], { uv = [0, 0], kind = 0, open = 1, along = 0, own = 0, bone = [0, 0, 0], root = [0, 0, 0, 0] }) { this.p.push(x, y, z); this.uv.push(...uv); this.fx.push(kind, open, along, own); this.bone.push(...bone); this.root.push(...root); return this.n++; }
  // a sheet of corners, f(i / nu, j / nv) => [point, what it is]. thin: every how many of them, across and along, the two lighter cuts take (null: they leave it out)
  grid(nu, nv, f, flip = false, thin = [[1, 1], [1, 1]]) {
    const from = this.n; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) this.put(...f(i / nu, j / nv));
    const P = (k) => this.p.slice(k * 3, k * 3 + 3).map((v) => v.toFixed(6)).join(); [[1, 1], ...thin].forEach((step, cut) => { if (!step) return; const [su, sv] = step, ix = this.cuts[cut];
      for (let j = 0; j < nv; j += sv) for (let i = 0; i < nu; i += su) { const a = from + j * (nu + 1) + i, b = a + su, c = a + sv * (nu + 1), d = c + su; for (const t of [[a, c, b], [b, c, d]]) { const q = flip ? [t[0], t[2], t[1]] : t, [u, v, w] = q.map(P); if (u !== v && v !== w && u !== w) ix.push(...q); } } });
    return from;
  }
  // smooth all round: corners at one spot of one kind share a normal, whichever sheet they are of
  build() {
    const { p, ix } = this, N = new Float32Array(p.length), sums = new Map(), key = (k) => `${this.fx[k * 4]},${this.bone[k * 3]},${p[k * 3].toFixed(5)},${p[k * 3 + 1].toFixed(5)},${p[k * 3 + 2].toFixed(5)}`;
    for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3], x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2]; for (const k of [a, b, c]) { N[k] += y * w - z * v; N[k + 1] += z * u - x * w; N[k + 2] += x * v - y * u; } }
    for (let k = 0; k < this.n; k++) { const s = key(k), q = sums.get(s) || sums.set(s, [0, 0, 0]).get(s); for (let i = 0; i < 3; i++) q[i] += N[k * 3 + i]; }
    for (let k = 0; k < this.n; k++) { const q = sums.get(key(k)), l = hypot(...q) || 1; for (let i = 0; i < 3; i++) N[k * 3 + i] = q[i] / l; }
    const g = new THREE.BufferGeometry(), f = (name, a, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    f('position', p, 3); f('normal', N, 3); f('aUv', this.uv, 2); f('aFx', this.fx, 4); f('aBone', this.bone, 3); f('aRoot', this.root, 4); g.setIndex(this.cuts.flat()); g.userData.cuts = this.cuts.map((c) => c.length);
    return g;
  }
}
// which two of its spine's bones have what is at u
const onSpine = (u) => { const q = clamp(u) * (NODES - 1), a = min(NODES - 2, floor(q)); return [a, a + 1, q - a]; };

export function sculpt() {
  const S = new Skin();
  // a hard point: from `at` along `way`, `long` and `r` thick at its foot, bent by `bend` toward `to`. `pale`: how much salt is on it
  const point = (at, way, long, r, { sides = 5, rows = 3, bend = 0, to = [0, 0, -1], kind = KIND.horn, pale = 0.5, open = 1, along, bone, thin = [[1, rows], null], own = hash(this_++, 3) }) => {
    const l = hypot(...way) || 1, d = way.map((v) => v / l); let u = abs(d[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]; let a = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]]; const m = hypot(...a); a = a.map((v) => v / m); u = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]];
    S.grid(sides, rows, (i, v) => { const A = i * TAU, k = r * (1 - v) ** 0.8 * (1 + 0.10 * sin(v * 26) * (1 - v)), q = v * long, e = bend * v * v * long, x = cos(A) * k, y = sin(A) * k; return [[0, 1, 2].map((n) => at[n] + d[n] * q + to[n] * e + a[n] * x + u[n] * y), { uv: [i, v], kind, open, along, own: floor(pale * 9) + own * 0.99, bone, root: [0, 0, 0, v] }]; }, false, thin);
  };
  let this_ = 0;

  // --- neck, trunk and tail: keeled above, loose below, folds round its neck and behind its forelegs, ribs; muscle over its shoulders and hips
  const section = (u, a) => {
    const w = BODY(u, 1), up = BODY(u, 2), down = BODY(u, 3), c = cos(a), s = sin(a), keel = s > 0 ? s ** 10 * 0.005 * smooth(1, 0.85, u) : 0, sag = s < 0 ? 0.004 * smooth(0.10, 0.30, u) * smooth(0.46, 0.38, u) : 0, rib = 0.0024 * sin(u * 150 + s * 2.5) * smooth(0.19, 0.24, u) * smooth(0.42, 0.36, u) * c * c;
    const fold = 0.0020 * sin(u * 270 + 1.6 * s + 0.8 * sin(a * 3)) * smooth(0.03, 0.06, u) * smooth(0.155, 0.12, u) * (0.75 - 0.5 * s), slack = -0.0026 * exp(-(((u - 0.215 - 0.02 * s) / 0.009) ** 2)) * (1 - s * s), meat = 0.0050 * exp(-(((u - 0.155 + 0.02 * s) / 0.032) ** 2) - ((s - 0.35) / 0.5) ** 2) + 0.0055 * exp(-(((u - 0.445 + 0.015 * s) / 0.035) ** 2) - ((s - 0.35) / 0.5) ** 2), all = rib + fold + slack + meat;
    return [sign(c) * abs(c) ** 0.86 * (w + all), s > 0 ? s ** 0.9 * (up + fold + meat * 0.4) + keel : -((-s) ** 0.94) * (down + sag + fold)];
  };
  S.grid(32, 128, (i, j) => { const u = j ** 0.92, a = i * TAU - PI / 2, [x, y] = section(u, a), round = BODY(u, 1) + BODY(u, 2); return [[x, y, -u * LONG], { uv: [(i - 0.5) * TAU * round * 0.62, u * LONG], open: (0.42 + 0.58 * smooth(-0.9, 0.5, sin(a))) * (1 - 0.35 * smooth(0.3, 1, -sin(u * 270)) * smooth(0.03, 0.06, u) * smooth(0.155, 0.12, u)), along: 0.12 + 0.88 * u, bone: onSpine(u) }]; }, false, [[2, 2], [4, 4]]);
  // hard points in three rows down each side of its back; and in rings round its tail, longest at its sides
  const scute = (u, a, long, r, pale, back = 0.9) => { const [x, y] = section(u, a), [x2, y2] = section(u, a + 0.05), nx = y2 - y, ny = x - x2, l = hypot(nx, ny) || 1; point([x * 0.97, y * 0.97, -u * LONG], [nx / l, ny / l, -back], long, r, { sides: 4, rows: 2, pale, along: 0.12 + 0.88 * u, bone: onSpine(u), open: 0.9, thin: [[1, 2], null] }); };
  for (const side of [1, -1]) [[1.12, 0.0062, 0.0044], [0.74, 0.0074, 0.0050], [0.34, 0.0058, 0.0044]].forEach(([a, long, r], row) => { for (let i = 0; i < 19; i++) { const u = 0.085 + 0.0215 * (i + 0.5 * (row & 1)), k = (0.75 + 0.6 * hash(i + row * 40, side)) * (0.7 + 0.5 * exp(-(((u - 0.16) / 0.06) ** 2)) + 0.4 * exp(-(((u - 0.45) / 0.05) ** 2))), A = a + 0.10 * (hash(i, row + 9) - 0.5); scute(u, side > 0 ? A : PI - A, long * k, r * k, 0.25 + 0.5 * hash(i, row)); } });
  for (let i = 0; i < 17; i++) { const u = 0.525 + 0.0262 * i; for (let k = 0; k < 7; k++) { const a = -0.25 + k * (PI + 0.5) / 6; if (k === 3) continue; const big = 0.55 + 0.75 * cos(a) ** 2, l = (0.0135 - 0.0105 * i / 17) * big * (0.85 + 0.3 * hash(i, k)); scute(u, a, l, l * 0.42, 0.35, 0.95); } }

  // --- its head: rounded shapes run together, looked at along rays from a line through its middle. x across, y up, z ahead, in tenths of a metre as they are written
  const ball = (x, y, z, cx, cy, cz, rx, ry, rz) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz; return (sqrt(a * a + b * b + c * c) - 1) * min(rx, ry, rz); }, join = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return mix(b, a, h) - k * h * (1 - h); }, cut = (a, b, k) => -join(-a, b, k);
  const rod = (x, y, z, A, B, r0, r1) => { const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], t = clamp(((x - A[0]) * dx + (y - A[1]) * dy + (z - A[2]) * dz) / (dx * dx + dy * dy + dz * dz)); return hypot(x - A[0] - dx * t, y - A[1] - dy * t, z - A[2] - dz * t) - mix(r0, r1, t); };
  const knobs = Array.from({ length: 70 }, (_, i) => { const r = Math.floor(i / 7), z = -0.30 + r * 0.075 + 0.03 * (hash(i, 1) - 0.5), x = ((i % 7) - 3 + (r & 1) * 0.5) * 0.058; return [x, z, 0.022 + 0.012 * hash(i, 2)]; }).filter(([x]) => abs(x) < 0.17);
  const upper = (x, y, z) => {
    const q = x; x = abs(x); let d = ball(x, y, z, 0, 0.02, -0.08, 0.262, 0.215, 0.38); d = join(d, ball(x, y, z, 0, 0.012, 0.19, 0.192, 0.158, 0.27), 0.10); d = join(d, ball(x, y, z, 0, 0.012, 0.325, 0.172, 0.142, 0.135), 0.06);
    d = join(d, rod(x, y, z, [0.17, -0.015, 0.24], [0.262, -0.035, -0.15], 0.030, 0.075), 0.05); d = join(d, ball(x, y, z, 0.215, -0.09, -0.20, 0.105, 0.14, 0.14), 0.07);      // cheekbone, jowl
    d = cut(d, ball(x, y, z, 0.268, 0.056, 0.122, 0.106, 0.066, 0.096), 0.030);                                                                                               // the hollow its eye lies in,
    d = join(d, rod(x, y, z, [0.060, 0.120, 0.300], [0.236, 0.156, -0.05], 0.036, 0.064), 0.028); d = join(d, rod(x, y, z, [0.232, 0.168, -0.07], [0.16, 0.14, -0.33], 0.060, 0.050), 0.05);      // and the brow over that, low in front: it frowns
    d = join(d, rod(x, y, z, [0, 0.165, 0.18], [0, 0.215, -0.30], 0.026, 0.046), 0.05); d = join(d, ball(x, y, z, 0.082, 0.080, 0.392, 0.050, 0.046, 0.048), 0.03); d = cut(d, ball(x, y, z, 0.108, 0.096, 0.420, 0.024, 0.020, 0.032), 0.012);      // a keel; its nostrils
    d = join(d, min(rod(x, y, z, [0.085, -0.066, 0.435], [0.178, -0.066, 0.25], 0.018, 0.020), rod(x, y, z, [0.178, -0.066, 0.25], [0.262, -0.074, -0.08], 0.020, 0.024)), 0.016);      // its lip
    if (y > 0) for (const [kx, kz, r] of knobs) { const dx = q - kx, dz = z - kz; if (dx * dx + dz * dz > 0.006) continue; const top = 0.205 - 0.20 * max(0, kz - 0.10) - kx * kx * 1.7; d = join(d, hypot(dx, (y - top) * 0.8, dz) - r, 0.012); }
    return max(d, -(y + 0.085 + 0.02 * smooth(0.3, 0.5, z)));
  };
  const lower = (x, y, z) => { x = abs(x); let d = ball(x, y, z, 0, -0.095, 0.08, 0.180, 0.105, 0.34); d = join(d, ball(x, y, z, 0, -0.105, 0.300, 0.150, 0.082, 0.135), 0.05); d = join(d, ball(x, y, z, 0.17, -0.13, -0.12, 0.115, 0.13, 0.17), 0.07); d = join(d, ball(x, y, z, 0, -0.19, -0.14, 0.13, 0.19, 0.27), 0.08); d = join(d, min(rod(x, y, z, [0.07, -0.106, 0.410], [0.165, -0.108, 0.25], 0.018, 0.021), rod(x, y, z, [0.165, -0.108, 0.25], [0.245, -0.108, -0.06], 0.021, 0.026)), 0.018); d = join(d, ball(x, y, z, 0.05, -0.175, 0.32, 0.055, 0.035, 0.06), 0.03); return max(d + 0.004 * sin(z * 75 + x * 20) * smooth(-0.12, -0.2, y), y + 0.088); };
  const drawnIn = (F, cy, z, a) => { let r = 0.5; const c = cos(a), s = sin(a); for (let k = 0; k < 40; k++) { const d = F(c * r, cy + s * r, z); if (d < 0.0008 || r < 0.003) break; r -= d * 0.8; } return max(0.001, r); };
  const lump = (F, cy, z0, z1, nu, nv, bone, about) => { const last = []; return S.grid(nu, nv, (i, j) => {      // (last: how far along its skin each line of it has come)
    const a = i * TAU - PI / 2, z = z0 + (z1 - z0) * (0.5 - 0.5 * cos(PI * mix(0.04, 1, j))), r = j === 1 ? 0.0005 : drawnIn(F, cy, z, a), x = cos(a) * r, y = cy + sin(a) * r, was = last[round(i * nu)] || [r, z, 0]; last[round(i * nu)] = [r, z, was[2] + hypot(r - was[0], z - was[1])];
    return [[x * 0.1, y * 0.1, z * 0.1], { uv: [(a + PI / 2) * 0.021 * min(1, r / 0.16), last[round(i * nu)][2] * 0.1], bone, ...about(x, y, z) }];
  }, true, [[2, 2], [4, 4]]); };
  const at = [HEAD, HEAD, 0], jaw = [JAW, JAW, 0], sunk = (x, y, z) => 1 - 0.6 * smooth(0.11, 0.06, hypot(abs(x) - 0.2, y - 0.056, z - 0.122));
  lump(upper, 0.02, -0.40, 0.465, 56, 52, at, (x, y, z) => ({ kind: y < -0.08 && z > -0.1 ? KIND.mouth : KIND.skin, open: (0.45 + 0.55 * smooth(-0.1, 0.12, y)) * sunk(x, y, z), along: 0.10 * (0.46 - z), own: smooth(0.13, 0.21, y) * smooth(-0.34, -0.1, z) }));
  lump(lower, -0.13, -0.40, 0.43, 40, 32, jaw, (x, y, z) => ({ kind: y > -0.094 && z > -0.1 ? KIND.mouth : KIND.skin, open: 0.3 + 0.3 * smooth(-0.3, -0.1, y), along: 0.10 * (0.46 - z) }));
  // its eyes: each a dome turned out and a little ahead, in a ring of thick skin. aUv: how far across it and up it this is, -1..1
  for (const side of [1, -1]) {
    const t = side * (PI / 2 - 0.46), ex = side * EYE[0], X = (u, out) => [ex + u * cos(t) + out * sin(t), EYE[2] - u * sin(t) + out * cos(t)];
    S.grid(12, 8, (i, j) => { const x = i * 2 - 1, y = j * 2 - 1, k = max(abs(x), abs(y)) / (hypot(x, y) || 1), u = x * k, v = y * k, out = sqrt(max(0, 1 - u * u - v * v)), [px, pz] = X(u * 0.0070, out * 0.0054 - 0.0022); return [[px, EYE[1] + v * 0.0062, pz], { uv: [u, v], kind: KIND.eye, along: 0.04, own: side, bone: at }]; }, false, [[2, 2], [4, 4]]);
    S.grid(16, 6, (i, j) => { const a = i * TAU, b = j * TAU, R = 0.0073 + 0.0019 * cos(b), [px, pz] = X(cos(a) * R, 0.0004 + 0.0017 * sin(b)); return [[px, EYE[1] + sin(a) * R * 0.86, pz], { uv: [a * 0.0073, b * 0.002], open: 0.5 + 0.3 * sin(a), along: 0.045, bone: at }]; }, side < 0, [[2, 2], null]);
  }
  // horns: [z, how far round from straight up, how long, how thick at its foot], each side; swept back, the longest at the back of its brows
  const horn = (F, cy, z, a, long, r, bone, { back = 0.9, pale = 0.8, bend = 0.45, rows = 4 } = {}) => { const A = PI / 2 - a, R = drawnIn(F, cy, z, A) * 0.93; point([cos(A) * R * 0.1, (cy + sin(A) * R) * 0.1, z * 0.1], [cos(A), sin(A), -back], long * 0.1, r * 0.1, { sides: 6, rows, bend, to: [0, 0.35, -1], pale, along: 0.10 * (0.46 - z), bone, thin: [[1, 2], [2, rows]] }); };
  for (const side of [1, -1]) {
    for (const [z, a, long, r] of [[0.245, 0.60, 0.060, 0.026], [0.165, 0.74, 0.085, 0.030], [0.075, 0.84, 0.125, 0.036], [-0.030, 0.90, 0.190, 0.044], [-0.140, 0.86, 0.270, 0.052], [-0.250, 0.78, 0.220, 0.046], [-0.335, 0.70, 0.150, 0.036]]) horn(upper, 0.02, z, a * side, long, r, at);
    for (const [z, a, long, r] of [[0.20, 0.25, 0.045, 0.022], [0.10, 0.30, 0.060, 0.025], [0.00, 0.36, 0.080, 0.028], [-0.10, 0.36, 0.115, 0.031], [-0.20, 0.34, 0.150, 0.034], [-0.29, 0.30, 0.130, 0.031]]) horn(upper, 0.02, z, a * side, long, r, at, { pale: 0.95 });
    for (const [z, a, long, r] of [[0.02, 1.80, 0.055, 0.024], [-0.08, 1.84, 0.085, 0.030], [-0.17, 1.90, 0.115, 0.034], [-0.25, 1.72, 0.125, 0.034], [-0.30, 2.06, 0.095, 0.030], [-0.33, 1.46, 0.110, 0.030]]) horn(upper, 0.02, z, a * side, long, r, at, { back: 1.3, pale: 0.35 });
    for (const [z, a, long, r] of [[0.395, 0.52, 0.030, 0.016], [0.335, 0.36, 0.036, 0.018]]) horn(upper, 0.02, z, a * side, long, r, at, { rows: 2 });
  }
  for (let i = 0; i < 9; i++) horn(lower, -0.13, 0.26 - i * 0.07, PI + 0.10 * (i % 2 ? 1 : -1), 0.045 + 0.085 * sin(PI * (i + 1.5) / 11), 0.024, jaw, { back: 0.7, pale: 0.3, bend: 0.3, rows: 3 });
  // teeth: a row along each lip, a long one here and there; those above stand over the lower lip, so they show with its mouth shut
  const wide = (F, y, z) => { let r = 0.5; for (let k = 0; k < 40; k++) { const d = F(r, y, z); if (d < 0.001 || r < 0.004) break; r -= d * 0.8; } return r; };
  for (const side of [1, -1]) for (let i = 0; i < 11; i++) {
    const z = 0.415 - i * 0.040, x = wide(upper, -0.074, z) * 0.95, x2 = wide(lower, -0.100, z - 0.018) * 0.90, long = [0.030, 0.062, 0.038, 0.034, 0.070, 0.040, 0.036, 0.052, 0.034, 0.030, 0.024][i];
    if (x > 0.02) point([side * x * 0.1, -0.0068, z * 0.1], [side * 0.22, -1, 0.05], long * 0.1, 0.00115 + long * 0.010, { sides: 4, rows: 2, bend: 0.25, kind: KIND.tooth, along: 0.03, bone: at, thin: [[1, 2], null] });
    if (x2 > 0.02) point([side * x2 * 0.1, -0.0102, z * 0.1 - 0.0018], [side * 0.10, 1, 0.05], long * 0.075, 0.0011 + long * 0.008, { sides: 4, rows: 2, bend: 0.2, kind: KIND.tooth, along: 0.03, bone: jaw, thin: [[1, 2], null] });
  }
  // its tongue, thick and short
  S.grid(8, 6, (i, v) => { const a = i * TAU, w = 0.0085 * sqrt(max(0, 1 - (v * 1.02 - 0.02) ** 4)) + 0.0002; return [[cos(a) * w, -0.0086 + sin(a) * 0.0022 * (1 - 0.5 * v) + 0.002 * sin(v * 3), -0.008 + v * 0.040], { uv: [i, v], kind: KIND.mouth, open: 0.6, along: 0.03, own: 1, bone: jaw }]; }, true, [[2, 2], null]);

  // --- its legs, and its feet
  for (let i = 0; i < 4; i++) {
    const { l1, l2, r } = LEGS[i < 2 ? 0 : 1], all = l1 + l2, b = LEG(i), side = i % 2 ? -1 : 1, fat = i < 2 ? 1 : 1.12, along = i < 2 ? 0.26 : 0.5, G = (k, c, w) => exp(-(((k - c) / w) ** 2));
    const thick = (k, a) => r * (0.98 + 0.62 * G(k, 0.14, 0.18) + 0.30 * G(k, 0.33, 0.10) * (0.5 + 0.5 * sin(a)) + 0.24 * G(k, 0.52, 0.045) * (0.6 - 0.4 * sin(a)) + 0.34 * G(k, 0.67, 0.10) * (0.55 + 0.45 * cos(a + 0.7)) - 0.44 * smooth(0.66, 0.95, k) + 0.05 * sin(k * 70) * G(k, 0.50, 0.08));
    S.grid(12, 24, (u, v) => { const z = mix(-0.016, all + 0.002, v), a = u * TAU, k = z / all, R = v === 0 ? 0.001 : thick(k, a); return [[cos(a) * R, sin(a) * R * 1.1, z], { uv: [a * r, z], open: 0.55 + 0.35 * smooth(0, 0.7, k), along, bone: [b, b + 1, smooth(l1 - 0.013, l1 + 0.013, z)] }]; }, true, [[2, 2], [4, 4]]);
    for (let k = 0; k < 9; k++) { const z = all * (0.10 + 0.088 * k), a = 1.1 + 0.9 * (hash(k, i) - 0.5) + (k % 2 ? 0.55 : -0.35), R = thick(z / all, a) * 0.94, l = 0.0062 * (0.7 + 0.6 * hash(k, i + 5)) * (k === 5 ? 1.7 : 1); point([cos(a) * R, sin(a) * R * 1.1, z], [cos(a), sin(a), -0.5], l, l * 0.5, { sides: 4, rows: 2, pale: 0.4, along, bone: [b, b + 1, smooth(l1 - 0.013, l1 + 0.013, z)], thin: [[1, 2], null] }); }
    const foot = [b + 2, b + 2, 0], long = i < 2 ? [0.024, 0.034, 0.039, 0.034, 0.022] : [0.022, 0.034, 0.046, 0.050, 0.029];
    S.grid(12, 6, (u, v) => { const a = u * TAU, t = v * PI, x = sin(t) * cos(a) * 0.0135 * fat, y = -cos(t) * 0.0085, z = sin(t) * sin(a) * 0.0155 * fat; return [[x, y - 0.0015 + 0.0010 * sin(a * 5) * sin(t), z + 0.003], { uv: [x, z], open: 0.6 + 0.3 * v, along, bone: foot }]; }, false, [[2, 2], [3, 2]]);
    for (let k = 0; k < 5; k++) {
      const turn = (k - 2) * 0.42 * side, len = long[k], dx = sin(turn), dz = cos(turn), way = (t) => [dx * (0.004 + len * t), -0.0035 + 0.0075 * sin(PI * min(1, t * 1.15)) - 0.0022 * t, dz * (0.006 + len * t)];
      S.grid(6, 8, (u, v) => { const a = u * TAU, [x, y, z] = way(v), R = v === 1 ? 0.0026 : 0.0052 * (1.0 - 0.36 * v + 0.24 * G(v, 0.40, 0.09) + 0.22 * G(v, 0.76, 0.08)) * fat; return [[x + cos(a) * R * dz, y + sin(a) * R, z - cos(a) * R * dx], { uv: [a * 0.005, v * len], kind: KIND.toe, open: 0.7, along, own: i, bone: foot, root: [0, 0, 0, v] }]; }, true, [[2, 2], [2, 4]]);
      S.grid(6, 5, (u, v) => { const a = u * TAU, [x, y, z] = way(1), R = 0.0036 * (1 - v) ** 0.75 + 0.0001, f = v * 0.0175; return [[x + cos(a) * R * dz * 0.8 + dx * f, y + sin(a) * R * 1.35 + 0.0055 * v - 0.0145 * v * v, z - cos(a) * R * dx * 0.8 + dz * f], { uv: [u, v], kind: KIND.claw, open: 0.8, along, own: i, bone: foot, root: [0, 0, 0, 1 + v * 0.3] }]; }, true, [[2, 5], [2, 5]]);
    }
  }

  // --- barnacles, where it has lain longest: in clumps over its shoulders, its hips and one side of its tail
  [[0.150, 0.95, 5], [0.205, 2.35, 4], [0.440, 2.15, 5], [0.395, 0.80, 3], [0.600, 0.70, 3]].forEach(([u0, a0, n], c) => { for (let i = 0; i < n; i++) {
    const u = u0 + 0.022 * (hash(i, c + 20) - 0.5) * 2, a = a0 + 0.42 * (hash(i, c + 30) - 0.5) * 2, [x, y] = section(u, a), [x2, y2] = section(u, a + 0.05), l = hypot(x2 - x, y2 - y) || 1, d = [(y2 - y) / l, (x - x2) / l], r = 0.0042 + 0.0032 * hash(i, c + 40), P = [[1, -0.1], [0.86, 0.45], [0.55, 0.85], [0.40, 0.80], [0.30, 0.25]];
    S.grid(8, 4, (q, v) => { const A = q * TAU, [k, h] = P[round(v * 4)], R = r * k * (1 + 0.10 * sin(A * 4)), X = cos(A) * R, Z = sin(A) * R; return [[x + d[0] * h * r * 1.1 - d[1] * X, y + d[1] * h * r * 1.1 + d[0] * X, -u * LONG + Z], { uv: [q * 3, v], kind: KIND.horn, open: v > 0.8 ? 0.2 : 0.95, along: 0.12 + 0.88 * u, own: 7 + 0.9 * hash(i, c), bone: onSpine(u), root: [0, 0, 0, v > 0.7 ? 2 : 0.75] }]; }, false, [[2, 2], null]);
  } });

  // --- its crest, from its skull to near the tip of its tail: number 0 stands on its neck. Tall there and over its shoulders, each a ragged blade swept back by its own amount, and
  // some are broken off
  for (let i = 0; i < SPINES; i++) {
    const q = i / (SPINES - 1), u = 0.014 + 0.88 * q ** 1.05, snapped = [6, 13, 21, 30].includes(i) ? 0.62 : 1, tall = 0.1 * (0.74 * exp(-(((u - 0.06) / 0.12) ** 2)) + 0.52 * exp(-(((u - 0.24) / 0.2) ** 2)) + 0.20 * smooth(1, 0.5, u) + 0.06) * (0.80 + 0.36 * hash(i, 5)) * snapped, y0 = BODY(u, 2) * 0.95 + 0.002, z0 = -u * LONG, wide = 0.0050 + 0.074 * tall, sweep = 0.34 + 0.28 * hash(i, 6), lean = 0.14 * (hash(i, 7) - 0.5), end = snapped < 1 ? 0.42 : 0;
    S.grid(6, 8, (a, v) => { const A = a * TAU, k = mix(end, 1, (1 - v) ** 0.66) * (v === 1 && end ? 0.2 : 1), notch = 1 + 0.20 * sin(v * 19 + i * 2.1) * v * max(0, -sin(A)); return [[cos(A) * 0.0025 * k + lean * v * v * tall, y0 + v * tall - 0.002 + (end ? 0.006 * sin(A * 2 + i) * v ** 6 : 0), z0 + sin(A) * wide * k * notch - sweep * v * v * tall], { uv: [a, v], kind: KIND.crest, open: 1, along: 0.12 + 0.88 * u, own: i, bone: onSpine(u), root: [0, y0, z0, v] }]; }, false, [[2, 2], [2, 4]]);
  }

  // --- old skin, dead and dull, in long strips down its flanks: each holds on by its front end (aRoot) and lifts off from the back
  for (let i = 0; i < STRIPS; i++) {
    const side = i % 2 ? -1 : 1, u0 = 0.11 + 0.36 * hash(i, 11) + 0.02 * i / STRIPS, len = 0.10 + 0.08 * hash(i, 12), a0 = 0.12 + 1.15 * hash(i, 13), half = 0.16 + 0.10 * hash(i, 14);
    S.grid(2, 6, (p, v) => { const u = u0 + len * v, a = a0 + (p - 0.5) * 2 * half * (0.45 + 0.75 * sin(PI * mix(0.12, 0.86, v))) * (0.75 + 0.5 * hash(i * 7 + round(v * 6), p * 2)), [x, y] = section(u, a), k = 1 + 0.0016 / max(0.01, hypot(x, y)) + 0.05 * v ** 3, [rx, ry] = section(u0, a0); return [[side * x * k, y * k, -u * LONG], { uv: [p, v], kind: KIND.strip, open: 0.9, along: 0.12 + 0.88 * u, own: i, bone: onSpine(u), root: [side * rx, ry, -u0 * LONG, v] }]; }, side < 0, [[1, 1], [2, 2]]);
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
