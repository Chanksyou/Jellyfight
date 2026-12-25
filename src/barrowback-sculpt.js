// The Barrowback's head, jaw, legs and feet, modelled once in a rest pose at load (barrowback-model.js bends them with a
// few bones in the vertex shader, so nothing here is worked out or sent again in play), and the picture of its scales.
//
// Rest pose, in metres. Head and jaw: x aside, y up, z ahead, from the back of the skull and from the jaw's hinge. A leg:
// z down it from the hip (its knee at LEG.upper), y the way its knee points. A foot: z ahead, y up, from its ankle.
import * as THREE from 'three';

const { sin, cos, exp, abs, min, max, floor, PI, pow, sign, hypot } = Math, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const hash = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };
const bell = (v, c, w) => exp(-(((v - c) / w) ** 2));
// a smooth line through [at, value] points
const curve = (K) => (u) => {
  let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++;
  const [a, p] = K[i], [b, q] = K[i + 1], o = K[i - 1] || K[i], n = K[i + 2] || K[i + 1], k = clamp((u - a) / (b - a)), h = b - a;
  const m0 = o === K[i] ? (q - p) / h : (q - o[1]) / (b - o[0]), m1 = n === K[i + 1] ? (q - p) / h : (n[1] - p) / (n[0] - a), k2 = k * k, k3 = k2 * k;
  return (2 * k3 - 3 * k2 + 1) * p + (k3 - 2 * k2 + k) * h * m0 + (3 * k2 - 2 * k3) * q + (k3 - k2) * h * m1;
};

export const LEG = { upper: 0.055, lower: 0.058 };                    // hip to knee, knee to ankle
export const BONES = { head: 0, jaw: 1, leg: (i) => 2 + i * 3, count: 14 };   // a leg's three: upper, lower, foot
const EYE = { x: 0.0335, y: 0.0110, z: 0.0695, r: 0.0076 };     // the right one's middle, in the head's frame
const KIND = { skin: 0, lid: 0.3, belly: -1, horn: 1, mouth: -3, eye: 6 };      // what the shader paints (SKINF): kept apart by whole parts where they would blend through each other

// Collects parts into one mesh: a part is a sheet of n x s points, its normals taken from its own faces
export class Clay {
  constructor() { this.P = []; this.N = []; this.F = []; this.UV = []; this.B = []; this.ix = []; }
  // at(u, w) -> [x, y, z]; fx(u, w, p) -> [glow, how far to the nose, kind]; uv(u, w, p); bone(p) -> [a, b, how much b]. round: its two long edges meet
  // arc: the column its skin's plates are laid out from, both ways round, so they never stretch (uv then only gives the way along)
  sheet(n, s, at, fx, uv, bone, round = true, arc = -1) {
    const k0 = this.P.length / 3, Q = [], N = new Float32Array(n * (s + 1) * 3), id = (i, j) => i * (s + 1) + j;
    for (let i = 0; i < n; i++) for (let j = 0; j <= s; j++) Q.push(at(i / (n - 1), j / s));
    const tri = [];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < s; j++) tri.push([id(i, j), id(i, j + 1), id(i + 1, j)], [id(i, j + 1), id(i + 1, j + 1), id(i + 1, j)]);
    const face = ([a, b, c]) => { const p = Q[a], q = Q[b], r = Q[c], ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
    // which side is out: away from the middle line of the part
    let out = 0; const mid = (i) => { let x = 0, y = 0, z = 0; for (let j = 0; j < s; j++) { const p = Q[id(i, j)]; x += p[0] / s; y += p[1] / s; z += p[2] / s; } return [x, y, z]; }, M = Array.from({ length: n }, (_, i) => mid(i));
    for (const t of tri) { const f = face(t), p = Q[t[0]], m = M[floor(t[0] / (s + 1))]; out += f[0] * (p[0] - m[0]) + f[1] * (p[1] - m[1]) + f[2] * (p[2] - m[2]); for (const k of t) { N[k * 3] += f[0]; N[k * 3 + 1] += f[1]; N[k * 3 + 2] += f[2]; } }
    const flip = out < 0 ? -1 : 1;
    if (round) for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { const a = id(i, 0) * 3 + c, b = id(i, s) * 3 + c; N[a] = N[b] = N[a] + N[b]; }
    for (let i = 0; i < n; i++) for (let j = 0; j <= s; j++) {
      const k = id(i, j), l = (hypot(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]) || 1) * flip, p = Q[k];
      this.P.push(...p); this.N.push(N[k * 3] / l, N[k * 3 + 1] / l, N[k * 3 + 2] / l); this.F.push(...fx(i / (n - 1), j / s, p)); const t = uv(i / (n - 1), j / s, p);
      if (arc >= 0) { let far = 0; const c = floor(arc * s + 0.5); let a = j - c; if (round && a > s / 2) a -= s; if (round && a < -s / 2) a += s; const w = sign(a); for (let q = 0; q !== a; q += w) { const x = Q[id(i, (c + q + s) % s)], y = Q[id(i, (c + q + w + s) % s)]; far += hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); } t[0] = far * SCALE[0]; }
      this.UV.push(...t); this.B.push(...bone(p));
    }
    for (const [a, b, c] of tri) flip > 0 ? this.ix.push(k0 + a, k0 + b, k0 + c) : this.ix.push(k0 + a, k0 + c, k0 + b);
  }
  // a curved spike or flap of skin: from p along d, bending toward g by its tip
  spike(p, d, len, r, bone, fx, g = [0, 0, 0], flat = 1, n = 5, s = 6) {
    const l = hypot(...d), z = d.map((v) => v / l), a = abs(z[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let x = [a[1] * z[2] - a[2] * z[1], a[2] * z[0] - a[0] * z[2], a[0] * z[1] - a[1] * z[0]]; const xl = hypot(...x); x = x.map((v) => v / xl);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    this.sheet(n, s, (u, w) => { const q = r * (pow(1 - u, 0.75) + 0.03), c = cos(w * TAU) * q, e = sin(w * TAU) * q * flat; return [0, 1, 2].map((k) => p[k] + z[k] * len * u + g[k] * len * u * u + x[k] * c + y[k] * e); },
      (u) => (typeof fx === 'function' ? fx(u) : fx), (u, w) => [w * 0.5, u * len / 0.1 + p[2] * 9], () => bone);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (a, s) => new THREE.BufferAttribute(new Float32Array(a), s);
    g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute('aFx', f(this.F, 3)); g.setAttribute('aUv', f(this.UV, 2)); g.setAttribute('aBone', f(this.B, 3)); g.setIndex(this.ix);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.5); return g;
  }
}
const SCALE = [15, 10];                                               // how many of the shader's uv to a metre of skin, round and along

// ---- the skull: seen from above a broad wedge, its jaw muscles bulging behind the eyes, a bony brow over each eye running
// down to the snout, and the front drawn out into a hooked beak
const SKULL = {
  wide: curve([[0, 0.022], [0.05, 0.038], [0.13, 0.0505], [0.24, 0.056], [0.4, 0.0485], [0.54, 0.0385], [0.68, 0.0285], [0.8, 0.0195], [0.9, 0.0112], [1, 0.0018]]),
  top: curve([[0, 0.018], [0.05, 0.027], [0.14, 0.034], [0.3, 0.0365], [0.5, 0.0335], [0.62, 0.0255], [0.76, 0.0185], [0.87, 0.0135], [0.95, 0.0055], [1, -0.012]]),
  lip: curve([[0, -0.006], [0.08, -0.011], [0.25, -0.011], [0.44, -0.0065], [0.6, -0.0095], [0.72, -0.0145], [0.82, -0.0115], [0.9, -0.0155], [0.96, -0.028], [1, -0.040]]),
  long: 0.118,
};
function skullAt(u, w) {
  const W = SKULL.wide(u), T = SKULL.top(u), B = SKULL.lip(u), over = 0.76;   // round it: over the top from lip to lip, then back across the roof of its mouth
  if (w > over) {
    const k = (w - over) / (1 - over), x = mix(-1, 1, k), hollow = 1 - x * x;
    return [x * W * 0.93, B + 0.0015 + 0.010 * hollow * smooth(1.0, 0.8, u), SKULL.long * u - 0.006 * smooth(0.85, 1, u)];
  }
  const a = (w / over) * PI, c = cos(a), s = sin(a), side = abs(c), h = pow(s, 0.72);
  let x = W * sign(c) * pow(side, 0.72), y = mix(B, T, h), z = SKULL.long * u;
  const up = (T - y) / (T - B);
  // swellings and hollows, pushed out from its middle: cheek muscle, brow, the dip in front of the eye, the crest behind it
  const deg = min(a, PI - a) * 180 / PI;                              // 0 at the lip .. 90 on top
  const cheek = 0.0055 * bell(u, 0.2, 0.13) * bell(deg, 22, 20), brow = 0.0125 * bell(u, 0.53, 0.12) * bell(deg, 47, 11), ridge = 0.0045 * bell(deg, 50, 9) * smooth(0.55, 0.66, u) * smooth(0.95, 0.78, u);
  const socket = -0.0105 * bell(u, 0.58, 0.07) * bell(deg, 27, 13), crest = 0.0035 * bell(deg, 56, 10) * smooth(0.5, 0.36, u) * smooth(0.02, 0.15, u), dent = -0.0032 * bell(deg, 90, 20) * bell(u, 0.52, 0.2);
  const jowl = -0.004 * bell(u, 0.4, 0.06) * bell(deg, 18, 16), lipEdge = 0.0016 * bell(deg, 7, 6) * smooth(0.35, 0.6, u);
  const push = cheek + brow + ridge + socket + crest + dent + jowl + lipEdge, nx = c * (0.45 + 0.55 * side), ny = s, nl = hypot(nx, ny);
  x += push * nx / nl; y += push * ny / nl;
  const nose = 0.0022 * bell(u, 0.905, 0.018) * bell(deg, 62, 13); x -= nose * sign(c) * 0.6; y -= nose;   // nostrils
  z -= 0.017 * smooth(0.84, 1, u) * up * up;                          // the hook curls back under
  return [x, y, z];
}
const skullFx = (u, w, p) => {
  if (w > 0.76) return [0, 0.9, KIND.mouth];
  const a = min(w / 0.76, 1 - w / 0.76) * 180, horn = max(smooth(0.8, 0.86, u + 0.0012 * a), smooth(0.45, 0.6, u) * smooth(17, 11, a));   // the beak: its front and the cutting edge along its lips
  return [0.5 * bell(a, 50, 8) * bell(u, 0.5, 0.2), 0.88 + 0.12 * u, horn];
};

// ---- the lower jaw: deep and heavy at the back, its tip hooked up inside the upper beak; loose pale skin under it
const JAW = {
  wide: curve([[0, 0.030], [0.16, 0.0465], [0.36, 0.041], [0.58, 0.0295], [0.78, 0.0178], [0.92, 0.0082], [1, 0.0014]]),
  edge: curve([[0, 0.004], [0.3, 0.0035], [0.55, 0.0015], [0.75, -0.0015], [0.9, 0.003], [1, 0.0125]]),
  deep: curve([[0, -0.020], [0.18, -0.0235], [0.45, -0.0185], [0.75, -0.0125], [0.92, -0.0075], [1, 0.0065]]),
  long: 0.089,
};
function jawAt(u, w) {
  const W = JAW.wide(u), T = JAW.edge(u), B = JAW.deep(u), under = 0.72;
  if (w > under) { const x = mix(-1, 1, (w - under) / (1 - under)); return [x * W * 0.9, T - 0.0015 - 0.0085 * (1 - x * x) * smooth(1, 0.85, u), JAW.long * u]; }   // its floor, inside the mouth
  const a = (w / under) * PI, c = cos(a), s = sin(a), deg = min(a, PI - a) * 180 / PI;
  const push = 0.004 * bell(u, 0.2, 0.14) * bell(deg, 25, 22) + 0.0016 * bell(deg, 6, 6) * smooth(0.3, 0.5, u) + 0.002 * sin(u * 34) * smooth(45, 80, deg) * smooth(0.7, 0.3, u);   // muscle, lip, folds under its chin
  return [W * sign(c) * pow(abs(c), 0.7) + push * c, mix(T, B, pow(s, 0.75)) - push * s, JAW.long * u + 0.004 * smooth(0.8, 1, u) * (1 - s)];
}

// ---- a leg: a heavy shoulder, a knobbed elbow, a broad forearm plated down its front, folds of loose skin where it bends
const legAt = (hind) => {
  const L = LEG.upper + LEG.lower, wide = curve(hind ? [[0, 0.026], [0.2, 0.027], [0.42, 0.020], [0.52, 0.019], [0.7, 0.0195], [0.88, 0.0165], [1, 0.018]] : [[0, 0.026], [0.2, 0.026], [0.4, 0.0185], [0.5, 0.018], [0.68, 0.0215], [0.86, 0.018], [1, 0.0195]]);
  const thick = curve([[0, 0.022], [0.2, 0.023], [0.4, 0.017], [0.5, 0.0165], [0.68, 0.0165], [0.86, 0.0125], [1, 0.012]]);
  return (u, w) => {
    const z = -0.012 + (L + 0.016) * u, a = w * TAU, c = cos(a), s = sin(a), q = clamp(z / L), front = smooth(0.1, 0.9, s), back = smooth(0.1, 0.9, -s);
    // plates across the front of the forearm, each lapping the next; the outer edge a row of spurs; folds in the crook
    const row = (q - 0.5) * 13, f = row - floor(row), plate = front * smooth(0.5, 0.58, q) * smooth(1.02, 0.94, q) * (0.0042 * pow(f, 1.4) - 0.001);
    const spur = 0.0045 * bell(abs(c), 1, 0.12) * pow(abs(sin(q * PI * 9)), 3) * smooth(0.52, 0.6, q) * smooth(1, 0.92, q);
    const elbow = 0.0065 * bell(q, 0.49, 0.07) * front, fold = 0.0022 * sin(q * 95) * back * bell(q, 0.48, 0.2), muscle = 0.0035 * bell(q, 0.2, 0.13) * front + 0.003 * bell(q, 0.66, 0.1) * abs(c);
    const r = plate + spur + elbow + fold + muscle;
    return [c * (wide(q) + r), s * (thick(q) + r), z];
  };
};
// ---- a foot: a broad padded paw, webbed, its toes thick and each ending in a long curved claw
function foot(C, bone, toes, hind) {
  const B = [bone, bone, 0], uv = (u, w, p) => [w * 1.1, (p[2] + 0.05) * SCALE[1]];
  C.sheet(9, 14, (u, w) => { const a = w * TAU, z = -0.017 + 0.036 * u, r = pow(sin(PI * clamp(0.1 + 0.8 * u)), 0.5), y = sin(a); return [cos(a) * r * (0.0185 + 0.006 * u), (y > 0 ? y * 0.0125 * (1.15 - 0.55 * u) : y * 0.0055) * r, z]; }, () => [0, 0.42, KIND.skin], uv, () => B);
  for (let q = 0; q < toes; q++) {
    const k = q - (toes - 1) / 2, ang = k * (hind ? 0.36 : 0.34), dx = sin(ang), dz = cos(ang), len = 0.0185 - 0.0022 * abs(k), x0 = k * 0.0066, z0 = 0.009;
    // toe: two knuckles, a scale over each
    C.sheet(10, 9, (u, w) => { const a = w * TAU, e = -0.15 + 1.15 * u, r = 0.0058 * (1 - 0.28 * u) * (1 + 0.16 * bell(u, 0.42, 0.1) + 0.2 * bell(u, 0.8, 0.09)) * pow(sin(PI * clamp(0.12 + 0.8 * u)), 0.3), h = 0.0025 + 0.0035 * sin(PI * clamp(u * 0.95)) - 0.002 * u; return [x0 + dx * len * e + dz * cos(a) * r, h + sin(a) * r * 0.9, z0 + dz * len * e - dx * cos(a) * r]; },
      () => [0, 0.41, KIND.skin], (u, w) => [w * 0.55 + q * 0.3, u * 0.2 + q * 0.13], () => B);
    // claw: out over the end of the toe, arched, down to a point at the ground
    const cl = 0.021 - 0.002 * abs(k), cx = x0 + dx * len * 0.86, cz = z0 + dz * len * 0.86;
    C.sheet(9, 7, (u, w) => { const a = w * TAU, r = 0.0042 * pow(1 - u, 0.7) + 0.0003, h = 0.0045 + 0.0052 * sin(PI * u * 0.72) - 0.0135 * u * u; return [cx + dx * cl * u + dz * cos(a) * r * 0.78, h + sin(a) * r, cz + dz * cl * u - dx * cos(a) * r * 0.78]; },
      (u) => [0, 0.4, KIND.horn], (u, w) => [w * 0.4, u * 0.3], () => B);
  }
  // the web between them
  C.sheet(6, 12, (u, w) => { const a = w * TAU, k = cos(a), ang = k * (toes - 1) / 2 * 0.35, r = 0.006 + 0.0185 * u; return [sin(ang) * r + k * 0.012, 0.0012 + (sin(a) > 0 ? 0.0022 : -0.0012) * abs(sin(a)) + 0.001 * cos(k * PI * (toes - 1)) * u, cos(ang) * r + 0.004]; }, () => [0, 0.42, KIND.belly], uv, () => B);
}

export function sculpt() {
  const C = new Clay(), H = [BONES.head, BONES.head, 0], J = [BONES.jaw, BONES.jaw, 0];
  C.sheet(46, 44, skullAt, skullFx, (u, w, p) => [0, p[2] * SCALE[1]], () => H, true, 0.38);
  // the jaw's root stretches between skull and jaw, as cheeks do
  C.sheet(30, 34, jawAt, (u, w, p) => { const a = min(w / 0.72, 1 - w / 0.72) * 180; return w > 0.72 ? [0, 0.9, KIND.mouth] : [0, 0.88 + 0.12 * u, max(smooth(0.8, 0.88, u), smooth(0.4, 0.55, u) * smooth(24, 14, a)) - smooth(45, 75, a) * smooth(0.8, 0.6, u)]; }, (u, w, p) => [0, p[2] * SCALE[1] + 0.4], (p) => [BONES.jaw, BONES.head, 0.45 * smooth(0.016, 0, p[2])], true, 0.36);
  for (const s of [-1, 1]) {
    // the eye, its two lids, and the brow's row of horny points over it
    const e = [s * EYE.x, EYE.y, EYE.z], f = [s * 0.80, 0.22, 0.56], fl = hypot(...f), F = f.map((v) => v / fl), R = [F[2], 0, -F[0]].map((v) => v / hypot(F[2], F[0])), U = [F[1] * R[2] - F[2] * R[1], F[2] * R[0] - F[0] * R[2], F[0] * R[1] - F[1] * R[0]];
    const on = (x, y, z) => [0, 1, 2].map((k) => e[k] + R[k] * x + U[k] * y + F[k] * z), ur = U[1] < 0 ? -1 : 1;
    C.sheet(9, 18, (u, w) => { const t = u * 1.5, a = w * TAU; return on(cos(a) * sin(t) * EYE.r, sin(a) * sin(t) * EYE.r, cos(t) * EYE.r); }, () => [0, 0.95, KIND.eye], (u, w) => { const a = w * TAU, t = sin(u * 1.5); return [cos(a) * t * s, sin(a) * t * ur]; }, () => H);
    for (const top of [1, -1]) C.sheet(13, 7, (u, w) => {
      const a = mix(-0.15, PI + 0.15, u), t = w * TAU, r = (top > 0 ? 0.0034 : 0.0020) * pow(sin(PI * clamp(0.06 + 0.88 * u)), 0.6) + 0.0002, d = EYE.r * 0.98, sag = top > 0 ? 0.55 : 0.78;
      const x = cos(a) * d, y = top * ur * sin(a) * d * sag, z = 0.0035 + 0.002 * sin(a); return on(x + cos(a) * cos(t) * r, y + top * ur * sin(a) * cos(t) * r, z + sin(t) * r);
    }, () => [0, 0.95, KIND.lid], (u, w) => [w * 0.3, u * 0.35], () => H);
    // points of skin: a fringe round the eye and down the cheek, and barbels under the jaw
    const wart = (u, deg, len, r, back = 0.5) => { const w = (s > 0 ? deg : 180 - deg) / 180 * 0.76, p = skullAt(u, w), a = skullAt(u, w + 0.02), b = skullAt(u + 0.02, w), t1 = a.map((v, k) => v - p[k]), t2 = b.map((v, k) => v - p[k]); let n = [t1[1] * t2[2] - t1[2] * t2[1], t1[2] * t2[0] - t1[0] * t2[2], t1[0] * t2[1] - t1[1] * t2[0]]; const l = hypot(...n) * (n[0] * s * cos(deg * PI / 180) + n[1] * sin(deg * PI / 180) < 0 ? -1 : 1); n = n.map((v) => v / l); C.spike(p.map((v, k) => v - n[k] * r * 0.4), [n[0], n[1] * 0.9, n[2] - back], len, r, H, [0, 0.9, KIND.skin], [0, -0.1, -0.25]); };
    for (let k = 0; k < 6; k++) wart(0.36 + 0.055 * k, 52 + 5 * sin(k * 1.9), 0.0085 - 0.0008 * abs(k - 2), 0.0032, 0.9);     // over the brow, swept back
    for (let k = 0; k < 7; k++) wart(0.08 + 0.055 * k, 14 + 13 * (k % 3), 0.0085 + 0.004 * hash(k + 3), 0.0030, 0.8);           // the back of the cheek
    for (let k = 0; k < 5; k++) wart(0.05 + 0.02 * (k % 2), 28 + 15 * k, 0.010 + 0.004 * hash(k + 9), 0.0036, 1.4);             // a ruff where the skull ends
    for (let k = 0; k < 7; k++) { const u = 0.1 + 0.1 * k, w = (s > 0 ? 38 + 12 * (k % 2) : 142 - 12 * (k % 2)) / 180 * 0.72, p = jawAt(u, w); C.spike([p[0] * 0.97, p[1] + 0.001, p[2]], [s * 0.55, -1, -0.15], 0.0085 + 0.006 * hash(k + 20), 0.0026, J, [0, 0.9, KIND.skin], [0, -0.1, -0.45]); }
  }
  for (let i = 0; i < 4; i++) {
    const b = BONES.leg(i), at = legAt(i > 1), all = LEG.upper + LEG.lower;
    C.sheet(48, 22, at, (u, w) => [0, 0.4 + 0.08 * u, KIND.belly * smooth(-0.35, -0.8, sin(w * TAU)) * 0.85], (u, w, p) => [0, p[2] * SCALE[1] + i * 0.31], (p) => [b, b + 1, smooth(LEG.upper - 0.013, LEG.upper + 0.013, p[2])], true, 0.25);
    foot(C, b + 2, i < 2 ? 5 : 4, i > 1);
  }
  return C.geometry();
}

// ---- its scales: rounded plates of all sizes packed together, 10 across a picture that repeats. r, g: which way the
// surface leans; b: how high it stands (0 in the grooves); a: a number for each plate
let picture = null;
export function scales() {
  if (picture) return picture;
  const n = 256, c = 10, high = new Float32Array(n * n), id = new Float32Array(n * n), d = new Uint8Array(n * n * 4);
  const px = [], py = []; for (let k = 0; k < c * c; k++) { px.push(hash(k * 1.7 + 5) * 0.72 + 0.14); py.push(hash(k * 2.3 + 11) * 0.72 + 0.14); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n * c, v = y / n * c, i = floor(u), j = floor(v); let a = 9, b = 9, who = 0;
    for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) { const k = ((j + q + c) % c) * c + (i + r + c) % c, e = hypot(i + r + px[k] - u, j + q + py[k] - v); if (e < a) { b = a; a = e; who = k; } else if (e < b) b = e; }
    high[y * n + x] = smooth(0.02, 0.38, b - a) * (0.72 + 0.28 * smooth(0.7, 0, a)); id[y * n + x] = hash(who * 3.1);
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const h = (i, j) => high[((j + n) % n) * n + (i + n) % n], k = (y * n + x) * 4;
    d[k] = clamp(0.5 + (h(x + 1, y) - h(x - 1, y)) * 1.6) * 255; d[k + 1] = clamp(0.5 + (h(x, y + 1) - h(x, y - 1)) * 1.6) * 255; d[k + 2] = high[y * n + x] * 255; d[k + 3] = id[y * n + x] * 255;
  }
  picture = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); picture.wrapS = picture.wrapT = THREE.RepeatWrapping; picture.magFilter = THREE.LinearFilter; picture.minFilter = THREE.LinearMipmapLinearFilter; picture.generateMipmaps = true; picture.anisotropy = 4; picture.needsUpdate = true;
  return picture;
}
