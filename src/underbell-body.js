// How the Underbell's body lies and moves (underbell-model.js draws it, underbell.js fights with it).
//
//   Skin   her bell as one curve from its middle to its rim, bent by angles: flat with its rim curling up (a dish, on her back), or a tall dome.
//          Every angle follows its goal like a spring, the rim last, so whatever she does runs out through her
//   Arm    one of her eight arms (and of the four roots that hold her down): a chain of points. Each follows its goal like a spring too, the tip last, so an arm trails its bell and whips over
//          at its end. Then it is put right: it keeps its length, lies on the ground and not in it, on its own side of her bell, and clear of the others
//
// The springs are worked out exactly for any step, so she moves alike at 30 and at 60 frames a second.
import * as THREE from 'three';

const { sin, cos, max, min, exp, sqrt, hypot, abs } = Math;
export const ARMS = 8, ROOTS = 4, NODES = 16, RINGS = 25;
export const LIES = 0.13, HANGS = 0.98;                    // how high the middle of her is over the ground on her back, and hanging (m)
export const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// what a spring of `w` rad/s damped `z` does in dt: [how much of the offset stays, how much of the speed is added to it, ...and the same for the speed]
function spring(w, z, dt, out) {
  if (dt <= 0) { out[0] = 1; out[1] = 0; out[2] = 0; out[3] = 1; return out; }
  const d = w * sqrt(1 - z * z), e = exp(-z * w * dt), c = cos(d * dt), s = sin(d * dt) / d;
  out[0] = e * (c + z * w * s); out[1] = e * s; out[2] = -e * w * w * s; out[3] = e * (c - z * w * s); return out;
}
const S4 = new Float64Array(4);

// thickness of her bell, m, `s` of the way from its middle to its rim
export const thick = (s) => 0.013 + 0.075 * (1 - s * s) ** 1.6;

export class Skin {
  constructor() {
    this.a = new Float64Array(RINGS); this.v = new Float64Array(RINGS); this.r = new Float32Array(RINGS); this.y = new Float32Array(RINGS); this.goal = new Float64Array(RINGS);
    this.long = 1.04; this.dome = 0; this.curl = 0.25; this.shut = 0; this.clench = 0; this.wide_ = 1; this.w = 16;   // how tall a dome she is; how far her rim curls; closed like a purse; a beat, squeezing in from the middle; how far she has spread herself
    this.aim(); this.a.set(this.goal); this.lay();
  }
  aim() {
    for (let i = 0; i < RINGS; i++) {
      const s = i / (RINGS - 1);
      const dish = -0.36 * sin(Math.PI * clamp(s / 0.24)) + 0.045 * smooth(0.24, 0.5, s) + (0.55 + 1.0 * this.curl) * smooth(0.76, 1, s);
      const dome = 0.35 * s + 1.42 * s ** 2.3 - 0.24 * smooth(0.9, 1, s) + this.clench * (0.42 * smooth(0.25, 0.8, s) - 0.10);
      const purse = 2.55 * smooth(0.47, 0.98, s);
      this.goal[i] = mix(mix(dish, dome, this.dome), purse, this.shut);
    }
  }
  step(dt) {
    this.aim(); this.long += (mix(mix(1.04, 1.07, this.dome), 1.1, this.shut) * this.wide_ - this.long) * (1 - exp(-6 * dt));
    for (let i = 0; i < RINGS; i++) {
      const s = i / (RINGS - 1), k = spring(this.w * (1 - 0.45 * s), 0.72, dt, S4), off = this.a[i] - this.goal[i], v = this.v[i];
      this.a[i] = this.goal[i] + off * k[0] + v * k[1]; this.v[i] = off * k[2] + v * k[3];
    }
    this.lay();
  }
  lay() {
    let r = 0, y = 0; const d = this.long / (RINGS - 1); this.r[0] = 0; this.y[0] = 0;
    for (let i = 1; i < RINGS; i++) { const a = (this.a[i] + this.a[i - 1]) / 2; r += cos(a) * d; y += sin(a) * d; this.r[i] = max(0.02 * i / RINGS, r); this.y[i] = y; }
  }
  // how high her inner side is, `q` m from her middle (over her middle, toward her arms), and past her rim, as at the rim
  high(q) { const R = this.r, Y = this.y; for (let i = 1; i < RINGS; i++) if (R[i] >= q || R[i] < R[i - 1]) return Y[i - 1] + (Y[i] - Y[i - 1]) * clamp((q - R[i - 1]) / max(1e-5, R[i] - R[i - 1])); return Y[RINGS - 1]; }
  get wide() { let w = 0; for (const r of this.r) w = max(w, r); return w; }
}

const V = () => new THREE.Vector3(), _p = V(), _q = V(), _t = V(), _n = V(), _b = V(), _m = new THREE.Matrix4(), _u = new THREE.Quaternion();
const FINE = 28, CURVE = new Float32Array(FINE * 3 + 3);
// how thick an arm is (m) `u` of the way to its tip, and how far its branches reach out from it
export const girth = (u) => 0.0125 + 0.031 * (1 - u) ** 1.5 + 0.012 * (1 - smooth(0, 0.16, u));
export const reachOf = (u) => 0.05 + 0.115 * smooth(0.12, 0.3, u) * (1 - 0.72 * u);

export class Arm {
  constructor(k) {
    this.k = k; this.x = new Float32Array(NODES * 3); this.v = new Float32Array(NODES * 3); this.goal = new Float32Array(NODES * 3); this.quat = new Float32Array(NODES * 4); this.drag = new Float32Array(NODES * 3);
    this.room = new Float32Array(NODES).fill(1); this.seg = 0.05; this.stretch = 1; this.w = 7; this.z = 0.62; this.lag = 0.62;   // how quickly it follows (rad/s), how it settles, and how much later its tip does
    this.fold = 0; this.light = 0; this.hot = 0; this.run = 2; this.pinned = 1; this.thin = 1; this.sunk = 0;
  }
  // its goal: the curve from a (its foot) by way of b and c to d
  curve(a, b, c, d) { this.trace((t, p) => { const q = 1 - t, A = q * q * q, B = 3 * q * q * t, C = 3 * q * t * t, D = t * t * t; p.set(A * a.x + B * b.x + C * c.x + D * d.x, A * a.y + B * b.y + C * c.y + D * d.y, A * a.z + B * b.z + C * c.z + D * d.z); }); }
  // its goal: the line that `at(t, p)` puts p on, t 0..1, its points evenly along it
  trace(at) {
    let len = 0; for (let i = 0; i <= FINE; i++) { const o = i * 3; at(i / FINE, _p); CURVE[o] = _p.x; CURVE[o + 1] = _p.y; CURVE[o + 2] = _p.z; if (i) len += hypot(CURVE[o] - CURVE[o - 3], CURVE[o + 1] - CURVE[o - 2], CURVE[o + 2] - CURVE[o - 1]); }
    const G = this.goal, seg = this.seg = len / (NODES - 1); let i = 1, gone = 0, o = 3, step = hypot(CURVE[3] - CURVE[0], CURVE[4] - CURVE[1], CURVE[5] - CURVE[2]);
    G[0] = CURVE[0]; G[1] = CURVE[1]; G[2] = CURVE[2];
    for (let n = 1; n < NODES; n++) {
      const want = n * seg; while (gone + step < want && i < FINE) { gone += step; i++; o = i * 3; step = hypot(CURVE[o] - CURVE[o - 3], CURVE[o + 1] - CURVE[o - 2], CURVE[o + 2] - CURVE[o - 1]); }
      const g = clamp((want - gone) / max(1e-6, step)); G[n * 3] = mix(CURVE[o - 3], CURVE[o], g); G[n * 3 + 1] = mix(CURVE[o - 2], CURVE[o + 1], g); G[n * 3 + 2] = mix(CURVE[o - 1], CURVE[o + 2], g);
    }
    this.stretch = len / LONG;
  }
  settle() { this.x.set(this.goal); this.v.fill(0); this.drag.fill(0); }
  follow(dt) {
    const X = this.x, Q = this.v, G = this.goal;
    for (let n = 0; n < NODES; n++) {
      const u = n / (NODES - 1), k = spring(max(2, this.w * (1 - this.lag * u) * (n <= this.pinned ? 40 : 1)), this.z, dt, S4);
      for (let c = 0; c < 3; c++) { const o = n * 3 + c, off = X[o] - G[o], v = Q[o]; X[o] = G[o] + off * k[0] + v * k[1]; Q[o] = off * k[2] + v * k[3]; }
    }
    // it keeps its length: each point drawn to within reach of the one before
    const a = this.seg * 0.72, b = this.seg * 1.18;
    for (let o = 3; o < NODES * 3; o += 3) { const x = X[o] - X[o - 3], y = X[o + 1] - X[o - 2], z = X[o + 2] - X[o - 1], d = hypot(x, y, z) || 1e-6, k = clamp(d, a, b) / d; if (k !== 1) { X[o] = X[o - 3] + x * k; X[o + 1] = X[o - 2] + y * k; X[o + 2] = X[o - 1] + z * k; } }
  }
  // which way it faces at each point, carried along from its foot so that it never twists (`side`: across it at its foot); and what drags on its branches
  frame(side, dt) {
    const X = this.x, Q = this.quat; _n.copy(side);
    for (let n = 0; n < NODES; n++) {
      const a = max(0, n - 1) * 3, b = min(NODES - 1, n + 1) * 3; _t.set(X[b] - X[a], X[b + 1] - X[a + 1], X[b + 2] - X[a + 2]).normalize();
      _n.addScaledVector(_t, -_n.dot(_t)); if (_n.lengthSq() < 1e-8) _n.set(_t.y, -_t.x, 0); _n.normalize(); _b.crossVectors(_n, _t);
      _u.setFromRotationMatrix(_m.makeBasis(_n, _t, _b)); const o = n * 4, flip = n && Q[o - 4] * _u.x + Q[o - 3] * _u.y + Q[o - 2] * _u.z + Q[o - 1] * _u.w < 0 ? -1 : 1; Q[o] = _u.x * flip; Q[o + 1] = _u.y * flip; Q[o + 2] = _u.z * flip; Q[o + 3] = _u.w * flip;
    }
    const k = 1 - exp(-9 * dt); for (let o = 0; o < NODES * 3; o++) this.drag[o] += (clamp(this.v[o], -2, 2) - this.drag[o]) * k;
  }
  point(n, out) { const i = min(NODES - 2, Math.floor(n)), g = n - i, X = this.x, o = i * 3; return out.set(mix(X[o], X[o + 3], g), mix(X[o + 1], X[o + 4], g), mix(X[o + 2], X[o + 5], g)); }
}
export const LONG = 0.8;     // m: an arm at rest

// Keep every arm off the ground, inside her bell and off the others. `B`: { at, q (her place and how she is turned), skin, floor(x, z), open (nothing of her bell to stay inside) }
export function part(arms, B, dt) {
  const inv = _u.copy(B.q).invert(), { r: R, y: Y } = B.skin, rimY = Y[RINGS - 1], rimR = B.skin.wide;
  for (const A of arms) {
    const X = A.x, Q = A.v;
    for (let n = 2; n < NODES; n++) {
      const o = n * 3, g = girth(n / (NODES - 1)) * A.thin;
      // on its own side of her bell
      _p.set(X[o], X[o + 1], X[o + 2]).sub(B.at).applyQuaternion(inv); const q = hypot(_p.x, _p.z); let y = _p.y, k = 1;
      if (B.skin.dome > 0.02 && y < rimY) { const most = max(0.05, rimR - g - 0.03); if (q > most && q < rimR + 0.3) k = most / q; }
      const low = q * k < rimR ? B.skin.high(q * k) + g : -9; if (y < low && y > low - 0.4) y = low;
      if (k !== 1 || y !== _p.y) { _p.set(_p.x * k, y, _p.z * k).applyQuaternion(B.q).add(B.at); X[o] = _p.x; X[o + 1] = _p.y; X[o + 2] = _p.z; }
      // on the ground
      const f = B.floor(X[o], X[o + 2]) + g - A.sunk * smooth(0.8, 1, n / (NODES - 1)); if (X[o + 1] < f) { X[o + 1] = f; if (Q[o + 1] < 0) Q[o + 1] *= -0.15; }
    }
  }
  // off each other, and how much room each has round it for its branches
  for (let a = 0; a < ARMS; a++) {
    const A = arms[a]; A.gap ||= new Float32Array(NODES); A.gap.fill(9);
  }
  for (let a = 0; a < ARMS; a++) for (let b = a + 1; b < ARMS; b++) {
    const A = arms[a], C = arms[b], X = A.x, Z = C.x;
    for (let i = 3; i < NODES; i++) {
      const o = i * 3, x = X[o], y = X[o + 1], z = X[o + 2];
      for (let j = 3; j < NODES; j++) {
        const p = j * 3, dx = Z[p] - x, dy = Z[p + 1] - y, dz = Z[p + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 0.16) continue;
        const d = sqrt(d2) || 1e-5; if (d < A.gap[i]) A.gap[i] = d; if (d < C.gap[j]) C.gap[j] = d;
        const need = (girth(i / (NODES - 1)) * A.thin + girth(j / (NODES - 1)) * C.thin) * 1.12 + 0.006; if (d >= need) continue;
        const k = (need - d) / d * 0.5; X[o] -= dx * k; X[o + 1] -= dy * k; X[o + 2] -= dz * k; Z[p] += dx * k; Z[p + 1] += dy * k; Z[p + 2] += dz * k;
      }
    }
  }
  const e = 1 - exp(-10 * dt);
  for (const A of arms) for (let n = 0; n < NODES; n++) { const want = clamp(A.gap[n] * 0.5 / reachOf(n / (NODES - 1)), 0.3, 1); A.room[n] += (want - A.room[n]) * (want < A.room[n] ? 1 : e); }
}
