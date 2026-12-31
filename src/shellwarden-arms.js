// The Shellwarden's eight arms: what each is doing, worked out as a chain of points the model draws her skin along
// (src/shellwarden-model.js), and the frame of her body they hang from. No joints: an arm is either on the ground, held
// where its suckers are planted, or free, a line of angles (`free`), or some of both (`lift`).
import * as THREE from 'three';

const { sin, cos, hypot, atan2, max, min, PI, abs, exp } = Math, TAU = PI * 2;
export const ARMS = 8, NODES = 20;
export const ROOT = 0.046, LEN = 0.42;                                // how far from her middle an arm begins, and how long it is at rest (m)
export const azimuth = (a) => (a + 0.5) * TAU / ARMS - (a > 3 ? TAU : 0);   // which way arm `a` points from straight ahead: 0..3 on her left (+x), 4..7 back round her right
export const thick = (u) => 0.033 * (1 - u) ** 0.95 + 0.0045;         // how thick it is, `u` along it (0 at her body, 1 the tip)

const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();
// her body's frame in the world: `pose` { x, y, z, yaw, pitch, roll } from `home`, y the middle of the ring her arms begin at, off the ground of her spot
export function bodyFrame(pose, home, to) { return to.compose(_p.set(home.x + pose.x, home.y + pose.y, home.z + pose.z), _q.setFromEuler(_e.set(-pose.pitch, pose.yaw, pose.roll)), _s); }

// ------------------------------------------------------------------ how they move
// Every arm has two layers. Underneath, always, it walks: it lies along a line of points fixed in the world (`Q`, her suckers hold there) while the part
// near her body gives, or it is on its way to the next such line. Over that goes at most one order (`mode`), as much of it as `w`. Both are kept as edges,
// the step from each node to the next, so what is between two shapes turns, as an arm does, and doesn't shrink. An order that changes takes the arm
// from the edges it has just then (`E0`), so nothing ever snaps. All of it is worked out from time and pose, no springs, so it is alike at 24 and 60 fps.
const SEG = LEN / (NODES - 1), N3 = NODES * 3, HOLD = 12, FREE = 14, FOOT = 13 * 3;   // nodes HOLD to FREE are the foot: planted, they don't move at all; past it the tip plays
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, S = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const h3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z), h2 = (x, z) => Math.sqrt(x * x + z * z);   // (Math.hypot is ten times slower)
const wrap = (a) => a - TAU * Math.round(a / TAU);
const FAT = Array.from({ length: NODES }, (_, n) => thick(n / (NODES - 1)) * 0.86), lies = (n, l) => abs(l - SEG) < 1e-4 ? FAT[n] : FAT[n] * clamp(SEG / l, 0.3, 1.5) ** 0.42;   // how high its middle is over the ground it lies on (a stretched arm is thinner: as the model draws it)
// each arm's own way of lying: how far it splays aside, how it bends, which way and how far its tip curls, how fast it plays
const OWN = [
  { splay: 0.12, bend: 0.75, side: 1, curl: 0.85, pace: 1.00 }, { splay: -0.12, bend: 1.05, side: 1, curl: 0.55, pace: 0.83 }, { splay: 0.24, bend: 0.65, side: -1, curl: 1.05, pace: 1.13 }, { splay: -0.10, bend: 1.10, side: 1, curl: 0.75, pace: 0.74 },
  { splay: 0.16, bend: 0.80, side: -1, curl: 1.00, pace: 0.91 }, { splay: 0.10, bend: 0.95, side: -1, curl: 0.60, pace: 1.21 }, { splay: 0.05, bend: 1.15, side: -1, curl: 0.95, pace: 0.79 }, { splay: -0.02, bend: 0.60, side: -1, curl: 0.70, pace: 1.07 },
];
const X = new Float64Array(N3), Y = new Float64Array(N3), O = new Float64Array(N3), T = new Float64Array(N3), F = new Float64Array(NODES), LONG = new Float64Array(NODES), _m = new THREE.Matrix4(), _o = new THREE.Vector3();
const HOLE = 0.17, TALL = 0.3, BASE = 8, DEEP = 0.24, LINE = new Float64Array(66);   // an arm under the ground: how far from her middle it goes in, how high it stands where it comes up, its first node out of the ground there, how deep it runs between (m); and the line it goes in along
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
// edge i of `to`: from edge a to edge b, `w` of the way, turning. Two that point opposite ways turn by way of up (or out, if they are upright themselves)
function turn(to, i, ax, ay, az, bx, by, bz, w, ox, oz) {
  if (w <= 0) { to[i] = ax; to[i + 1] = ay; to[i + 2] = az; return; } if (w >= 1) { to[i] = bx; to[i + 1] = by; to[i + 2] = bz; return; }
  const la = h3(ax, ay, az) || 1e-6, lb = h3(bx, by, bz) || 1e-6, l = mix(la, lb, w), p = (1 - w) / la, q = w / lb, d = (ax * bx + ay * by + az * bz) / la / lb, away = d < 0 ? 2.4 * w * (1 - w) * d * d : 0, tall = abs(ay / la);
  const x = ax * p + bx * q + ox * away * tall, y = ay * p + by * q + away * (1 - tall), z = az * p + bz * q + oz * away * tall, k = l / (h3(x, y, z) || 1e-6);
  to[i] = x * k; to[i + 1] = y * k; to[i + 2] = z * k;
}
const edge = (to, n, heading, rise, l) => { const i = n * 3, c = cos(rise) * l; to[i] = sin(heading) * c; to[i + 1] = sin(rise) * l; to[i + 2] = cos(heading) * c; };
// points to edges, in place
function edges(P) { for (let i = N3 - 1; i > 2; i--) P[i] -= P[i - 3]; P[0] = P[1] = P[2] = 0; return P; }
// nodes from..to of P spaced evenly along the line they make
function even(P, from, to) {
  let all = 0; for (let n = from + 1; n <= to; n++) { const i = n * 3; all += LONG[n] = h3(P[i] - P[i - 3], P[i + 1] - P[i - 2], P[i + 2] - P[i - 1]); }
  for (let i = from * 3; i < to * 3 + 3; i++) Z[i] = P[i];
  let n = from + 1, past = 0; const step = all / (to - from);
  for (let j = from + 1; j < to; j++) { const s = step * (j - from); while (n < to && past + LONG[n] < s) past += LONG[n++]; const k = clamp((s - past) / (LONG[n] || 1)), i = j * 3, q = n * 3; for (let c = 0; c < 3; c++) P[i + c] = mix(Z[q - 3 + c], Z[q + c], k); }
  }
const Z = new Float64Array(N3), C1 = new Float64Array(3), C2 = new Float64Array(3);
// an edge tipped up by c, over backwards if need be
function lift(to, x, y, z, c) { if (!(c > 1e-4)) { to[0] = x; to[1] = y; to[2] = z; return; } const l = h3(x, y, z), h = h2(x, z) || 1e-6, r = atan2(y, h) + c, k = cos(r) * l / h; to[0] = x * k; to[1] = sin(r) * l; to[2] = z * k; }

// how much of her body's moving each node of a planted arm goes along with, and how far it bows
const GIVE = Array.from({ length: HOLD }, (_, n) => 1 - S((n - 0.6) / (HOLD - 0.6))), DROP = GIVE.map((_, n) => 1 - S((n - 0.6) / 6)), BOW = GIVE.map((_, n) => sin(PI * n / HOLD));

const late = (k, a) => clamp(k * 1.4 - 0.4 * ((a * 3) % 8) / 7);

export class Arms {
  constructor(model) {
    this.model = model; this.rate = 1; this.steps = [];
    this.arms = OWN.map((own, a) => ({
      a, own, x: sin(azimuth(a)), z: cos(azimuth(a)), Q: new Float64Array(N3), Q0: new Float64Array(N3), E0: new Float64Array(N3), V0: new Float64Array(N3), XE: new Float64Array(N3), E: new Float64Array(N3), E1: new Float64Array(N3), H: new Float64Array(N3), P: new Float64Array(N3), U: new Float64Array(N3),
      turnQ: 0, p: 1, secs: 0.3, frozen: false, air: false, mode: '', w: 0, k: 0, ease: 0, age: 0, landed: 9, want: 0, open: 0, homeO: 0, downO: NaN, downS: 0, homeS: 0, turn0: 0, secs1: 0, hot: 0, heat: 0, lean: null, yaw: 0, reach: 0, curl: 1, out: 0, point: null, r: 0.03, high: 0, droop: 0, fell: false,
      rx: 0, ry: 0, rz: 0, r1x: 0, r1y: 0, r1z: 0, way: 0, slow: 0, cx: 0, cy: 0, cz: 0, ox: 0, oy: 0, oz: 0, feel: 0, seed: 1, vary: 0,
      hx: 0, hz: 0, ux: 0, uz: 0, down: 0, up: 0, face: 0, fall: 0, run: TALL, bow: 0, bx: 0, bz: 0, leave: false,
    }));
    this.reset();
  }

  // all eight lying round her, planted, as she stands now
  reset() {
    const o = this.model.pose; this.t = 0; this.vx = this.vz = this.vy = this.vw = this.lx = this.lz = this.lift = this.dt = this.dx = this.dz = this.dw = this.hurry = 0; this.px = o.x; this.py = o.y; this.pz = o.z; this.pw = o.yaw; this.idle = 2;
    for (const A of this.arms) { A.seed = 7919 * (A.a + 1); A.vary = 0; A.mode = ''; A.w = A.k = A.ease = A.hot = A.heat = A.down = A.up = 0; A.leave = false; A.p = 1; A.frozen = A.air = false; A.landed = 9; A.slow = o.yaw + azimuth(A.a); this.lie(A, A.Q, o.x, o.z, o.yaw, 0, 0); }
    this.update(0);
  }

  // ---------------------------------------------------------------- orders
  raise(a, k, o) { const A = this.order(a, 'raise', k, o); if (!A) return; A.lean = o?.lean ?? null; A.curl = o?.curl ?? 1; A.out = o?.out ?? 0; }
  slam(a, yaw, reach, k, o) { const A = this.order(a, 'slam', k, o, true); A.yaw = yaw; A.reach = reach; }
  grab(a, point, k, o) { const A = this.order(a, 'grab', k, o); if (!A) return; A.point = point; A.r = o?.r ?? 0.03; A.high = o?.high ?? 0; }
  touch(a, point, k, o) { const A = this.order(a, 'touch', k, o); if (!A) return; A.point = point; A.r = 0.035; A.high = o?.high ?? 0.08; }
  // down through the salt beside her and up somewhere else. g: x, z where it comes up (from `home`), down and up how far it has gone in and come out (0..1), face which way its suckers look and
  // it falls, fall how far over it is (0..1), run how long it lies then, bow how far it bends aside, toward (bx, bz)
  burrow(a, g) {
    const A = this.arms[a], o = this.model.pose; if (A.mode !== 'burrow') { A.hx = o.x + sin(A.way) * HOLE; A.hz = o.z + cos(A.way) * HOLE; }
    this.order(a, 'burrow', 1); A.leave = false; A.ux = g.x; A.uz = g.z; A.down = g.down; A.up = g.up; A.face = g.face; A.fall = g.fall; A.run = g.run; A.bow = g.bow; A.bx = g.bx; A.bz = g.bz;
  }
  // all eight at once, but each a little after the one before it (`late`, in no order round her)
  tuck(k, o) { for (let a = 0; a < ARMS; a++) this.order(a, 'tuck', late(k, a), o); }
  spread(k, droop = 0, o) { for (let a = 0; a < ARMS; a++) { const A = this.order(a, 'spread', late(k, a), o); if (A) A.droop = droop * (0.8 + 0.4 * ((a * 5) % 8) / 7); } }
  stuck(k, o) { for (let a = 0; a < ARMS; a++) this.order(a, 'stuck', k, o); }
  loose(a) { if (a === undefined) { for (let i = 0; i < ARMS; i++) this.loose(i); return; } const A = this.arms[a]; A.hot = 0; if (A.mode === 'burrow' && A.down > 0) { A.leave = true; return; } if (A.mode) { this.hold(A, 0.42); A.mode = ''; A.w = A.k = 0; } }
  heat(a, h) { this.arms[a].hot = clamp(h); }
  on(fn) { this.steps.push(fn); }
  planted(a) { const A = this.arms[a]; return A.mode === 'slam' ? A.landed < 9 && A.w >= 1 : A.mode === 'stuck' ? A.w > 0.95 : A.w < 0.02 && A.p >= 1 && !A.air; }
  foot(a, to) { const P = this.arms[a].P, h = this.model.home; return to.set(h.x + P[FOOT], h.y + P[FOOT + 1], h.z + P[FOOT + 2]); }
  // where what it holds sits, and how that is turned
  tip(a, to) {
    const A = this.arms[a], P = A.P, U = A.U, h = this.model.home, i = 51; to.set(h.x + P[i], h.y + P[i + 1], h.z + P[i + 2]);
    if (A.mode === 'grab') { to.x += A.ox; to.y += A.oy; to.z += A.oz; } else { to.x += U[i] * 0.02; to.y += U[i + 1] * 0.02; to.z += U[i + 2] * 0.02; }
    return to;
  }
  tipQuat(a, to) { const A = this.arms[a], E = A.E, U = A.U, i = 51; _z.set(E[i], E[i + 1], E[i + 2]).normalize(); _y.set(-U[i], -U[i + 1], -U[i + 2]); _x.crossVectors(_y, _z).normalize(); _y.crossVectors(_z, _x); return to.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); }

  order(a, mode, k, o, zero) {
    const A = this.arms[a]; if (A.mode === 'burrow' && mode !== 'burrow' && A.down > 0) { A.leave = true; return A; }   // (it comes up out of the ground first)
    if (A.mode !== mode) {
      if (!(k > 0) && !zero) return null;                             // (none of it, and it wasn't doing it: as it was)
      if (A.mode) this.hold(A, 0.5);
      A.mode = mode; A.w = 0; A.age = 0; A.ease = 0; A.landed = 9; if (mode === 'stuck') this.lie(A, A.H, this.model.pose.x, this.model.pose.z, this.model.pose.yaw, 0, 1);
    }
    A.k = clamp(k); A.secs1 = o?.secs || 0; return A;
  }
  // from here on it eases from what it is just now to walking
  hold(A, secs) { A.E0.set(A.E); for (let i = 3; i < N3; i++) A.V0[i] = this.dt ? (A.E[i] - A.E1[i]) / this.dt : 0; A.frozen = true; A.p = 0; A.secs = secs; A.downO = NaN; }
  random(A) { A.seed = (A.seed * 48271) % 2147483647; return A.seed / 2147483647; }

  // ---------------------------------------------------------------- lying and walking
  // where arm A would lie, with her at x, z: bent and curled in its own way, or (straight) flat out. lead x, z: that much further on
  lie(A, Q, x, z, yaw, lead, straight) {
    const w = A.own, m = this.model, y = m.pose.y; let h = yaw + azimuth(A.a) + (straight ? w.splay * 0.6 : w.splay + A.vary * 0.16), px = x + sin(yaw + azimuth(A.a)) * ROOT, pz = z + cos(yaw + azimuth(A.a)) * ROOT, high = max(0, y - m.ground(px, pz) - lies(0, SEG)), l = SEG * (straight ? 1.12 : 1), was = y;
    for (let n = 0; n < NODES; n++) {
      const i = n * 3;
      if (n) { const drop = (1 - S((n - 0.7) / 6)) * high, dy = abs(drop - (1 - S((n - 1.7) / 6)) * high), s = Math.sqrt(max(l * l * 0.3, l * l - dy * dy)); h += w.side * w.bend * (n < 7 ? -0.20 : 0.26) * (straight ? n < 12 ? 0.35 : 0.6 : 1 + A.vary * 0.4); px += sin(h) * s; pz += cos(h) * s; was = drop; }
      Q[i] = px + this.lx * lead; Q[i + 1] = n ? was : y; Q[i + 2] = pz + this.lz * lead;
    }
    for (let n = 1; n < NODES; n++) F[n] = m.ground(Q[n * 3], Q[n * 3 + 2]) + lies(n, l);
    this.drape(Q, 1); for (let n = 1; n < NODES; n++) Q[n * 3 + 1] += F[n];
    A.turnQ = h; const fx = Q[FOOT] - this.lx * lead - x - sin(yaw + azimuth(A.a)) * ROOT, fz = Q[FOOT + 2] - this.lz * lead - z - cos(yaw + azimuth(A.a)) * ROOT, sw = sin(yaw + azimuth(A.a)), cw = cos(yaw + azimuth(A.a)); A.homeO = fx * sw + fz * cw; A.homeS = fx * cw - fz * sw;   // (where its foot is best, from its root)
  }
  // F, how high each node has to be, evened so that an arm bridges a step rather than breaking over it
  drape(P, from, to = NODES - 1) {
    for (let n = from + 1; n <= to; n++) { const i = n * 3; F[n] = max(F[n], F[n - 1] - 0.55 * h2(P[i] - P[i - 3], P[i + 2] - P[i - 1])); }
    for (let n = to - 1; n >= from; n--) { const i = n * 3; F[n] = max(F[n], F[n + 1] - (0.55 + 0.3 * max(0, 6 - n)) * h2(P[i] - P[i + 3], P[i + 2] - P[i + 5])); }
  }
  // arm A held at Q, her body wherever it is now: the part between gives, buckling up and aside if there is too much of it. To `to`, as edges
  held(A, Q, to, tips) {
    const w = A.own, t = this.t * w.pace, r = this.rate, dx = A.rx - Q[0], dy = A.ry - Q[1], dz = A.rz - Q[2], h = HOLD * 3;
    const ex = Q[h] - A.rx, ez = Q[h + 2] - A.rz, el = h2(ex, ez) || 1, sx = -ez / el * w.side, sz = ex / el * w.side, want = SEG * 0.96 * (HOLD - 1), chord = h3(Q[h] - A.r1x, Q[h + 1] - A.r1y, Q[h + 2] - A.r1z), taut = 0.92 * max(S((chord / SEG / (HOLD - 1) - 0.98) / 0.2), S((h3(Q[h] - Q[3], Q[h + 1] - Q[4], Q[h + 2] - Q[5]) - chord) / 0.09)), pull = tips ? 0 : this.tug(A) * 0.014;
    to[0] = A.rx; to[1] = A.ry; to[2] = A.rz; to[3] = A.r1x; to[4] = A.r1y; to[5] = A.r1z; for (let i = h; i < N3; i++) to[i] = Q[i];
    let big = 0, bare = 0;                                            // (as long as it is with no buckle; then with a likely one; then with the right one)
    for (let go = 0; go < 4; go++) {
      let l = 0;
      for (let n = 2; n <= HOLD; n++) {
        const i = n * 3; if (n < HOLD) { const f = GIVE[n], b = BOW[n], side = b * (big * 0.72 + (tips ? 0.0035 * r * sin(t * 0.8 + n * 0.6 + A.a * 2) : 0)), k = (n - 1) / (HOLD - 1); let x = Q[i] + dx * f, y = Q[i + 1] + dy * DROP[n], z = Q[i + 2] + dz * f;
          if (taut) { x += (mix(A.r1x, Q[h], k) - x) * taut; y += (mix(A.r1y, Q[h + 1], k) - y) * taut; z += (mix(A.r1z, Q[h + 2], k) - z) * taut; }
          to[i] = x + sx * side; to[i + 1] = y + b * (big * 0.7 + pull); to[i + 2] = z + sz * side; }   // (pulled, it goes straight; pushed together, it bows in one arch)
        l += h3(to[i] - to[i - 3], to[i + 1] - to[i - 2], to[i + 2] - to[i - 1]);
      }
      if (!go) { bare = l; const x = want * want - l * l; if (x <= 0) break; big = 0.42 * x / Math.sqrt(x + 0.003); } else if (abs(l - want) < 0.01 * want) break; else if (go < 3) big *= clamp(Math.sqrt((want * want - bare * bare) / max(1e-9, l * l - bare * bare)), 0.5, 2);
    }
    for (let n = 2; n < HOLD; n++) F[n] = this.model.ground(to[n * 3], to[n * 3 + 2]) + lies(n, SEG); F[1] = -9; F[HOLD] = Q[h + 1]; this.drape(to, 2, HOLD); for (let n = 2; n < HOLD; n++) to[n * 3 + 1] = max(to[n * 3 + 1], F[n]);
    even(to, 1, HOLD); if (big > 0.03) even(to, 1, HOLD); edges(to);
    if (tips) { // its tip, curling and uncurling in its own time, the end later than the rest
      let h = A.turnQ;
      for (let n = FREE + 1; n < NODES; n++) { const q = n - FREE, s = t * 0.9 - q * 0.32 + A.a * 1.9, c = (1 - 0.6 * A.open) * w.curl * (0.75 + r * (0.45 * sin(s) + 0.3 * sin(s * 0.43 + 1))); h += w.side * c * (0.16 + 0.085 * q); edge(to, n, h, r * 0.13 * q * max(0, sin(t * 0.6 - q * 0.25 + A.a * 2.7) - 0.3), SEG); }
    }
    return to;
  }
  tug(A) { const s = (this.t * 1.35 + A.a * 0.37) % 1; return s < 0.35 ? sin(s / 0.35 * PI) ** 2 : 0; }
  // hanging in the air under her
  hang(A, to) { for (let n = 1; n < NODES; n++) { const u = n / (NODES - 1); edge(to, n, A.way + (A.slow - A.way) * u + 0.2 * u * sin(this.t * 2.1 - u * 3 + A.a), 0.1 - 1.3 * S(u * 1.5) + this.lift * u + 0.8 * u * u, SEG); } return to; }

  walk(dt) {
    const o = this.model.pose, v = h2(this.vx, this.vz) + abs(this.vw) * 0.24 + min(0.3, this.hurry); let down = 0, all = 0;
    for (const A of this.arms) if (A.w < 0.05) { all++; if (A.p >= 1 && !A.air) down++; }
    const need = all > 6 ? 5 : max(2, Math.ceil(all * 0.6)), secs = clamp(0.075 / (v + 1e-3), 0.14, 0.6), sp = h2(this.vx, this.vz);
    const lead = min(0.065, sp * 0.14); this.lx = this.vx / (sp || 1); this.lz = this.vz / (sp || 1);
    const eager = 1 - 0.72 * clamp((v - 0.08) / 0.2); let free = down - need;
    for (const A of this.arms) {
      const air = A.ry - this.model.ground(A.rx, A.rz) > 0.20; if (air !== A.air) { A.air = air; A.E0.set(A.XE); A.V0.fill(0); A.frozen = true; A.p = 0; A.secs = 0.35; }
      if (A.p < 1) {
        const was = A.p, go = S(was / 0.35); if (!A.frozen) A.secs = min(A.secs, secs * (0.93 + 0.07 * A.vary));
        if (!A.frozen) for (let i = 0; i < N3; i += 3) { const x = A.Q0[i] - o.x, z = A.Q0[i + 2] - o.z; A.Q0[i] += (this.dx + this.dw * z) * go; A.Q0[i + 2] += (this.dz - this.dw * x) * go; }   // (let go, where it lay comes along with her)
        A.p = min(1, A.p + dt / A.secs * (1 - 0.85 * A.w));
        if (!air && was < 0.55) { const s = (1 - A.p) * A.secs; this.lie(A, A.Q, o.x + this.vx * s, o.z + this.vz * s, o.yaw + this.vw * (s + min(0.13, abs(this.vw) * 0.2)), lead * (1 - 0.15 * (sin(A.way) * this.lx + cos(A.way) * this.lz)), 0); }
        if (A.p >= 1 && !air && A.w < 0.05) { free++; for (const f of this.steps) f(A.a, this.model.home.x + A.Q[FOOT], this.model.home.z + A.Q[FOOT + 2], clamp(0.35 + v)); }
      } else if (!air) {
        // how far from where it ought to stand (stood still), or how far it has gone since it came down (moving: so they take turns), and how hard it is pulled
        const i = HOLD * 3, fx = A.Q[FOOT] - A.rx, fz = A.Q[FOOT + 2] - A.rz, sw = sin(A.way), cw = cos(A.way), out = fx * sw + fz * cw, side = fx * cw - fz * sw; if (A.downO !== A.downO) { A.downO = out; A.downS = side; }
        const dev = h2((out - A.homeO) / (out > A.homeO ? 0.06 : 0.09), (side - A.homeS) / 0.12), gone = h2(out - A.downO, side - A.downS) / 0.10, s = mix(dev, gone, clamp(v / 0.1)), pull = h3(A.Q[i] - A.r1x, A.Q[i + 1] - A.r1y, A.Q[i + 2] - A.r1z) / SEG / (HOLD - 1);
        A.want = 0; const near = this.arms[(A.a + 1) % 8].p < 1 || this.arms[(A.a + 7) % 8].p < 1, hidden = A.w > 0.6, want = (s + 1.5 * S((pull - 0.98) / 0.14)) * (near ? 0.9 : 1) * (0.92 + 0.02 * A.a % 0.16);
        if (hidden ? s > 1 : pull > (free > 0 ? 1.2 : 1.28)) { this.step(A, secs); free--; } else A.want = A.w < 0.05 ? want : 0;
      }
    }
    for (; free > 0; free--) { let best = null, most = eager; for (const A of this.arms) if (A.p >= 1 && !A.air && A.want > most) { most = A.want; best = A; } if (!best) break; this.step(best, secs); }
  }
  step(A, secs) { A.Q0.set(A.Q); A.turn0 = A.turnQ; A.frozen = false; A.p = 0; A.vary = this.random(A) * 2 - 1; A.secs = secs * (0.93 + 0.07 * A.vary); A.downO = NaN; A.want = 0; const o = this.model.pose; this.lie(A, A.Q, o.x, o.z, o.yaw, 0, 0); }
  // the lower layer: lying, or on its way from where it lay
  under(A) {
    const E = A.XE; A.open = A.p < 1 ? 1 - S((A.p - 0.62) / 0.38) : 0; if (A.air) this.hang(A, X); else this.held(A, A.Q, X, true);
    if (A.p >= 1) { E.set(X); return; }
    const p = A.p, from = A.frozen ? A.E0 : this.old(A), gone = A.frozen ? 0.035 * (1 - exp(-p * A.secs / 0.035)) : 0, ox = sin(A.way), oz = cos(A.way), up = (A.frozen ? 0.35 : 1) * clamp(A.secs / 0.28, 0, 1.05);
    for (let n = 1; n < NODES; n++) {
      const u = n / (NODES - 1), i = n * 3, s = S((p - 0.08 - 0.22 * u) / 0.66); let vx = A.V0[i] * gone, vy = A.V0[i + 1] * gone, vz = A.V0[i + 2] * gone; const v = h3(vx, vy, vz), cap = v > SEG * 0.8 ? SEG * 0.8 / v : 1, fx = from[i] + vx * cap, fy = from[i + 1] + vy * cap, fz = from[i + 2] + vz * cap, as = gone ? h3(from[i], from[i + 1], from[i + 2]) / (h3(fx, fy, fz) || 1) : 1;
      // peeled off from its tip, curled up, and unrolled again from the root on
      const c = up * S(p / 0.38 - (1 - u) * 0.35) * (1 - S((p - 0.38 - 0.13 * u) / 0.48)) * (0.62 * clamp((n - 4) / 12) + 1.7 * clamp((n - 11) / 8) ** 1.7 + 0.42 * sin(PI * clamp((n - 1) / 12)));
      lift(C1, fx * as, fy * as, fz * as, c); lift(C2, X[i], X[i + 1], X[i + 2], c); turn(E, i, C1[0], C1[1], C1[2], C2[0], C2[1], C2[2], s, ox, oz);
    }
  }
  old(A) { const q = A.turnQ; A.turnQ = A.turn0; A.open = S(A.p / 0.3); this.held(A, A.Q0, Y, true); A.turnQ = q; for (let i = 3; i < N3; i += 3) { const l = h3(Y[i], Y[i + 1], Y[i + 2]), k = l > SEG * 1.2 ? SEG * 1.2 / l : 1; Y[i] *= k; Y[i + 1] *= k; Y[i + 2] *= k; } return Y; }

  // ---------------------------------------------------------------- the shapes of the orders, as edges in O
  reared(A, lean, curl, out, back, l) {
    const t = this.t * A.own.pace, off = lean === null ? 0 : clamp(wrap(lean - A.way), -1.3, 1.3), lag = wrap(A.slow - A.way), w = A.own, late = 0.27 * max(0, -cos(azimuth(A.a))) + 0.05 * w.curl, k = 1.85 - 0.9 * w.curl;   // (those behind her go out past her mantle before they go up)
    for (let n = 1; n < NODES; n++) { const u = n / (NODES - 1), end = clamp((u - 0.48 - 0.16 * w.bend * (1 - 0.5 * back)) / (0.52 - 0.16 * w.bend * (1 - 0.5 * back)));
      edge(O, n, A.way + off * S(u * 2.4) + lag * u + (0.20 * sin(t * 1.3 - u * 2.6 + A.a * 2) + 0.35 * w.side * sin(u * 5)) * u, 0.15 + (1.42 - 0.6 * out) * S((u - late) * 3.0) + 0.16 * sin(PI * clamp((u - 0.3) * 2.2)) * curl + back * S(u * 1.8) + 0.14 * sin(t * 1.9 - u * 3.4 + A.a) * u - curl * (2.3 + 0.8 * k) * end ** 1.4, SEG * l); }
  }
  shape(A) {
    const o = this.model.pose, m = this.model, t = this.t * A.own.pace;
    if (A.mode === 'raise') this.reared(A, A.lean, A.curl, A.out, 0, 1.05);
    else if (A.mode === 'slam') {
      const k = A.ease; this.reared(A, A.yaw, 1 - S(k / 0.42), 0, 0.55 * S(k / 0.45), 1.05 + 0.15 * S(k / 0.45));
      { const sx = sin(A.yaw), sz = cos(A.yaw), l = (A.reach - ROOT - SEG) / (NODES - 2), rx = A.r1x - o.x, rz = A.r1z - o.z, aside = rx * sz - rz * sx, along = rx * sx + rz * sz;
      T[0] = A.rx; T[1] = A.ry; T[2] = A.rz; T[3] = A.r1x; T[4] = A.r1y; T[5] = A.r1z; F[1] = A.r1y; for (let n = 2; n < NODES; n++) { const i = n * 3, d = mix(along, A.reach, (n - 1) / (NODES - 2)), q = aside * (1 - S((n - 1) / 4)); T[i] = o.x + sx * d + sz * q; T[i + 2] = o.z + sz * d - sx * q; F[n] = m.ground(T[i], T[i + 2]) + lies(n, l); }
      this.drape(T, 2); for (let n = 2; n < NODES; n++) T[n * 3 + 1] = F[n] + max(0, A.r1y - F[2]) * clamp(1 - (n - 1) / 4.5) ** 2;
      // once down it lies where it fell, whatever her body does
      if (k < 0.99) A.fell = false; else if (!A.fell) { A.fell = true; A.H.set(T); } else { const dx = A.rx - A.H[0], dy = A.ry - A.H[1], dz = A.rz - A.H[2]; for (let n = 2; n < NODES; n++) { const i = n * 3, g = 1 - S((n - 1) / 8); T[i] = A.H[i] + dx * g; T[i + 1] = A.H[i + 1] + dy * g; T[i + 2] = A.H[i + 2] + dz * g; } }
      if (A.landed < 1) for (let n = 12; n < NODES; n++) T[n * 3 + 1] += 0.012 * abs(sin(A.landed * 21)) * exp(-A.landed * 6) * ((n - 11) / 8) ** 2;   // (its tip bounces)
      }
      const ox = sin(A.yaw), oz = cos(A.yaw); edges(T); for (let n = 1; n < NODES; n++) { const u = n / (NODES - 1), i = n * 3; turn(O, i, O[i], O[i + 1], O[i + 2], T[i], T[i + 1], T[i + 2], S((k - 0.45 - 0.31 * u) / 0.24), ox, oz); }
    } else if (A.mode === 'grab' || A.mode === 'touch') this.reachFor(A);
    else if (A.mode === 'burrow') this.sunk(A);
    else if (A.mode === 'stuck') { this.held(A, A.H, O, false); }
    else if (A.mode === 'tuck') { const hi = A.ry - m.ground(A.rx, A.rz); for (let n = 1; n < NODES; n++) { const u = n / (NODES - 1); edge(O, n, A.way + 0.5 + 5.2 * u ** 1.15 + 0.05 * sin(t * 9 + A.a), n < 5 ? -clamp(hi * 7, 0, 0.75) * sin(PI * n / 6) : 0.05, SEG * 0.93); } }
    else if (A.mode === 'spread') for (let n = 1; n < NODES; n++) { const u = n / (NODES - 1); edge(O, n, A.way + 0.16 * sin(t * 3.1 - u * 3 + A.a * 2) * u + wrap(A.slow - A.way) * u, 0.12 - (0.35 + 1.1 * A.droop) * u * u + this.lift * u * (0.4 + u) + 0.24 * sin(t * 7 - u * 4.5 + A.a * PI / 4) * u, SEG * 1.1); }
    else if (A.mode === 'feel') { const q = 0.5; for (let n = 1; n < NODES; n++) { const u = n / (NODES - 1), e = clamp((u - 0.5) / 0.5); edge(O, n, A.way + 0.45 * u * sin(t * 1.1 - u * 1.8) + A.own.side * e * e * (1.5 + 1.2 * sin(t * 1.7 - e * 1.5)), 0.05 + 0.75 * S(u * 2.5) - 1.0 * S((u - 0.35) * 2.2) + q * e * sin(t * 1.4 - e * 2), SEG); } }
  }
  // through the ground: over in an arch and in beside her (`down`: the arch shrinks and it stretches); then, unseen, along under it; and up out of it, standing or fallen flat
  sunk(A) {
    const m = this.model, d = A.w < 1 ? 0 : A.down, t = this.t * A.own.pace, gh = m.ground(A.hx, A.hz), long = mix(0.40, 0.15, d), pitch = mix(0.40 / (NODES - 2), 0.066, d);
    T[0] = A.rx; T[1] = A.ry; T[2] = A.rz; T[3] = A.r1x; T[4] = A.r1y; T[5] = A.r1z;
    { const c = h3(A.hx - A.r1x, gh - A.r1y, A.hz - A.r1z), k = Math.sqrt(max(0, long * long - c * c) * 0.19) / 0.75, ex = A.r1x - A.rx, ez = A.r1z - A.rz;
      for (let i = 0; i <= 20; i++) { const u = i / 20, v = 1 - u, a = v * v * v, b = 3 * v * v * u, e = 3 * v * u * u, f = u * u * u, j = i * 3; LINE[j] = A.r1x * (a + b) + ex * b + A.hx * (e + f); LINE[j + 1] = A.r1y * (a + b) + k * (b + e) + gh * (e + f); LINE[j + 2] = A.r1z * (a + b) + ez * b + A.hz * (e + f); }
      LINE[63] = A.hx; LINE[64] = gh - 3; LINE[65] = A.hz; }
    for (let n = 2, j = 3, past = 0; n < NODES; n++) { const s = (n - 1) * pitch; let l = 0; for (; j < 66; j += 3) { l = h3(LINE[j] - LINE[j - 3], LINE[j + 1] - LINE[j - 2], LINE[j + 2] - LINE[j - 1]); if (past + l >= s || j === 63) break; past += l; } const k = (s - past) / (l || 1), i = n * 3; for (let c = 0; c < 3; c++) T[i + c] = mix(LINE[j - 3 + c], LINE[j + c], k); }
    if (d >= 1) {
      const g = m.ground(A.ux, A.uz), low = min(g, gh) - DEEP, back = 0.55 * S(A.fall / 0.4), run = mix(TALL, A.run, S((A.fall - 0.4) / 0.5)), h = run / (NODES - 1 - BASE), under = (1 - A.up) * (run + 0.03), sx = sin(A.face), sz = cos(A.face), still = 1 - S(A.fall / 0.3);
      T[15] = A.hx; T[16] = low; T[17] = A.hz; T[18] = A.ux; T[19] = low; T[20] = A.uz; T[21] = A.ux; T[22] = g - 0.05 - under; T[23] = A.uz;
      for (let n = BASE; n < NODES; n++) {
        const i = n * 3, s = (n - BASE) * h - under - 0.01; if (s <= 0) { T[i] = A.ux; T[i + 1] = g + s; T[i + 2] = A.uz; continue; }
        // it stands like a snake, its end hooked over toward you and swaying; draws back; and whips down, the end last
        const q = s / run, l = min(h, s), over = S((A.fall - 0.42 - 0.26 * q) / 0.32), rise = mix(PI / 2 + back * q * 1.3 - still * (0.25 * q + 1.5 * q ** 4 + 0.16 * sin(t * 2.3 - q * 3 + A.a)), 0, over), side = still * 0.5 * q * sin(t * 1.7 - q * 2.6 + A.a * 1.9) + (1 - over) * 0.1 * sin(q * 5), c = cos(rise) * l, w = A.bow * (1 - over) * S(q * 1.6) * l;
        T[i] = (s <= h ? A.ux : T[i - 3]) + sx * c + sz * side * l + A.bx * w; T[i + 2] = (s <= h ? A.uz : T[i - 1]) + sz * c - sx * side * l + A.bz * w; const f = m.ground(T[i], T[i + 2]) + lies(n, h); T[i + 1] = max(mix((s <= h ? g : T[i - 2]) + sin(rise) * l, f, over), over > 0 ? f : -9);
      }
    }
    O.set(edges(T));
  }
  // out to a point, its end laid round (or, touching, over) what is there
  reachFor(A) {
    const p = A.point, h = this.model.home, m = this.model, touch = A.mode === 'touch', turnN = touch ? 13 : 15; let cx = p.x - h.x, cy = p.y - h.y, cz = p.z - h.z, dx = cx - A.rx, dy = cy - A.ry, dz = cz - A.rz; const d0 = h3(dx, dy, dz), far = min(1, 0.70 / (d0 || 1)); cx = A.rx + dx * far; cy = A.ry + dy * far; cz = A.rz + dz * far; dx *= far; dz *= far;
    const flat = h2(dx, dz) || 1e-6, ex = dx / flat, ez = dz / flat, sd = A.own.side, R = A.r + thick(0.85) * 0.86; A.cx = cx; A.cy = cy; A.cz = cz;
    // the ring: angle 0 is beside it (touching: on top of it), going on away from her
    for (let n = turnN; n < NODES; n++) { const i = n * 3, q = (n - turnN) * SEG * (touch ? 1 : clamp(far * d0 / 0.36, 1, 1.7)) / R - (touch ? 0.9 : 0.35), c = cos(q) * R, s = sin(q) * R; if (touch) { T[i] = cx + ex * s; T[i + 1] = cy + c - A.r + 0.002; T[i + 2] = cz + ez * s; } else { T[i] = cx + ez * c * sd + ex * s; T[i + 1] = cy + 0.0022 * (n - 16.5); T[i + 2] = cz - ex * c * sd + ez * s; } }
    const e = turnN * 3, tx = T[e + 3] - T[e], ty = T[e + 4] - T[e + 1], tz = T[e + 5] - T[e + 2], tl = h3(tx, ty, tz), x0 = A.r1x, y0 = A.r1y, z0 = A.r1z, qx = T[e] - x0, qy = T[e + 1] - y0, qz = T[e + 2] - z0, chord = h3(qx, qy, qz), b = min(1.1, chord / 0.2) * 0.2, want = SEG * 0.95 * (turnN - 1), slack = max(0, want * want - chord * chord), big = 0.55 * slack / Math.sqrt(slack + 0.003);
    const ax = (A.r1x - A.rx) / SEG * b, ay = (A.r1y - A.ry) / SEG * b - 0.05, az = (A.r1z - A.rz) / SEG * b, bx = tx / tl * b, by = ty / tl * b, bz = tz / tl * b;
    for (let n = 0; n < turnN; n++) { const i = n * 3; if (n < 2) { T[i] = n ? x0 : A.rx; T[i + 1] = n ? y0 : A.ry; T[i + 2] = n ? z0 : A.rz; continue; }
      const k = (n - 1) / (turnN - 1), k2 = k * k, k3 = k2 * k, a1 = k3 - 2 * k2 + k, a2 = 3 * k2 - 2 * k3, a3 = k3 - k2, bump = sin(PI * k), w = bump * big * sd * 0.7, y = bump * (A.high + big * 0.6);
      T[i] = x0 + qx * a2 + ax * a1 + bx * a3 - ez * w; T[i + 1] = y0 + qy * a2 + ay * a1 + by * a3 + y; T[i + 2] = z0 + qz * a2 + az * a1 + bz * a3 + ex * w; }
    even(T, 1, turnN);
    for (let n = 2; n < NODES; n++) { const i = n * 3; F[n] = m.ground(T[i], T[i + 2]) + lies(n, max(SEG, chord / turnN)); } F[1] = -9; this.drape(T, 2); for (let n = 2; n < NODES; n++) T[n * 3 + 1] = max(T[n * 3 + 1], F[n]);
    const w = S(A.w); A.ox = (cx - T[51]) * w; A.oy = (cy - T[52]) * w; A.oz = (cz - T[53]) * w;
    O.set(edges(T));
  }

  // ----------------------------------------------------------------
  update(dt) {
    const m = this.model, o = m.pose, H = m.home; this.dt = dt; this.t += dt;
    if (dt > 0) { const k = 1 - exp(-dt * 28), q = 1 / dt; this.hurry += (5 * h3((o.x - this.px) * q - this.vx, (o.z - this.pz) * q - this.vz, 0.2 * (wrap(o.yaw - this.pw) * q - this.vw)) - this.hurry) * k;   // (getting faster: how much faster soon)
      this.dx = o.x - this.px; this.dz = o.z - this.pz; this.dw = wrap(o.yaw - this.pw); this.vx += ((o.x - this.px) * q - this.vx) * k; this.vy += ((o.y - this.py) * q - this.vy) * k; this.vz += ((o.z - this.pz) * q - this.vz) * k; this.vw += (wrap(o.yaw - this.pw) * q - this.vw) * k; this.px = o.x; this.py = o.y; this.pz = o.z; this.pw = o.yaw; }
    this.lift = clamp(-this.vy * 0.45, -0.7, 0.9);
    const M = bodyFrame(o, _o, _m).elements;
    for (const A of this.arms) {
      const { x, z } = A, dx = M[0] * x + M[8] * z, dy = M[1] * x + M[9] * z, dz = M[2] * x + M[10] * z;
      A.rx = M[12] + dx * ROOT; A.ry = M[13] + dy * ROOT; A.rz = M[14] + dz * ROOT; A.r1x = A.rx + dx * SEG; A.r1y = A.ry + dy * SEG; A.r1z = A.rz + dz * SEG; A.way = o.yaw + azimuth(A.a); A.slow = A.way + clamp(wrap(A.slow - A.way), -0.9, 0.9) * exp(-dt * 7);
      A.heat += (A.hot - A.heat) * (1 - exp(-dt * 18)); A.age += dt;
      if (A.mode === 'slam') { A.ease = this.toward(A.ease, A.k, dt / (A.secs1 || 0.2)); A.w = clamp(max(A.w + dt / 0.24, A.ease * 1.7)); A.landed = A.ease < 1 ? 9 : A.landed >= 9 ? 0 : min(8, A.landed + dt); }
      else if (A.mode === 'burrow' && A.leave && A.w >= 1) { if (A.down < 1) A.up = 0; if (A.up > 0) A.up = max(0, A.up - dt / 0.16); else if ((A.down = max(0, A.down - dt / 0.22)) <= 0) { A.leave = false; this.loose(A.a); } }
      else if (A.mode) { A.w = this.toward(A.w, A.k, dt / (A.secs1 || 0.22)); if (A.k <= 0 && A.w <= 0) A.mode = ''; }
    }
    if (dt > 0) { this.play(dt); this.walk(dt); }
    for (const A of this.arms) this.draw(A, dt, M, H);
  }
  toward(v, to, step) { return v < to ? min(to, v + step) : max(to, v - step); }
  // standing about, now and then one of them lifts and feels round by itself
  play(dt) {
    const v = h2(this.vx, this.vz) + abs(this.vw) * 0.24; let busy = false;
    for (const A of this.arms) { if (A.mode) busy = true; if (A.mode === 'feel' && (A.age > A.feel || v > 0.06)) { if (A.age <= A.feel) A.feel = 0; A.k = 0; A.secs1 = 0.5; } }
    this.idle -= dt * this.rate; if (this.idle > 0 || busy || v > 0.03) return;
    const A = this.arms[Math.floor(this.random(this.arms[0]) * 8)]; this.idle = 1.5 + 3 * this.random(A); if (A.p < 1) return; A.mode = 'feel'; A.w = 0; A.k = 1; A.secs1 = 0.7; A.age = 0; A.feel = 1.8 + 2 * this.random(A);
  }
  draw(A, dt, M, H) {
    const m = this.model, E = A.E, P = A.P, U = A.U; if (dt > 0) A.E1.set(E); this.under(A);
    if (A.w > 0) { this.shape(A); const lag = A.mode === 'grab' ? 0.35 : A.mode === 'slam' ? 0 : 0.5, ox = sin(A.way), oz = cos(A.way); for (let n = 1; n < NODES; n++) { const i = n * 3; turn(E, i, A.XE[i], A.XE[i + 1], A.XE[i + 2], O[i], O[i + 1], O[i + 2], S(A.w * (1 + lag) - lag * n / (NODES - 1)), ox, oz); } } else E.set(A.XE);
    // laid out from her body: where it meets the ground it goes along it, as long as it was
    const deep = A.mode === 'burrow' && A.w >= 1 && A.down > 0;
    P[0] = A.rx; P[1] = A.ry; P[2] = A.rz; const free = A.w > 0 ? 1 : min(1, (1 - A.p) * 6);
    for (let n = 1; n < NODES; n++) {
      if (deep) { const i = n * 3; P[i] = P[i - 3] + E[i]; P[i + 1] = P[i - 2] + E[i + 1]; P[i + 2] = P[i - 1] + E[i + 2]; F[n] = -9; continue; }   // (it goes through the ground, not over it)
      const i = n * 3, l = h3(E[i], E[i + 1], E[i + 2]), low = lies(n, l); let x = P[i - 3] + E[i], y = P[i - 2] + E[i + 1], z = P[i - 1] + E[i + 2], g = m.ground(x, z) + low;
      if (n > 1 && y < g) { const dy = clamp(g - P[i - 2], -l * 0.48, l * 0.48), b = min(l, g - y) * 0.3, ex = E[i] + sin(A.way) * b, ez = E[i + 2] + cos(A.way) * b, k = Math.sqrt(l * l - dy * dy) / (h2(ex, ez) || 1); if (free > 0) { x += (ex * k - E[i]) * free; z += (ez * k - E[i + 2]) * free; g = m.ground(x, z) + low; } y = g; }
      P[i] = x; P[i + 1] = y; P[i + 2] = z; F[n] = g;
    }
    if (!deep) this.drape(P, 2);
    // which way its suckers face: carried along it from her body, down where it lies, at what it holds
    let ux = -M[4], uy = -M[5], uz = -M[6], lx = A.r1x - A.rx, ly = A.r1y - A.ry, lz = A.r1z - A.rz; { const l = h3(lx, ly, lz); lx /= l; ly /= l; lz /= l; }
    const k0 = A.a * NODES * 4, far = min(3, dt * 26), most = cos(far), turnS = sin(far);
    for (let n = 0; n < NODES; n++) {
      const i = n * 3, k = k0 + n * 4; if (n > 1 && P[i + 1] < F[n]) P[i + 1] = F[n];
      if (n) {
        let x = P[i] - P[i - 3], y = P[i + 1] - P[i - 2], z = P[i + 2] - P[i - 1]; const l = h3(x, y, z) || 1e-6; x /= l; y /= l; z /= l;
        // carried: turned as the line turns
        const d = lx * x + ly * y + lz * z, cx = ly * z - lz * y, cy = lz * x - lx * z, cz = lx * y - ly * x, q = 1 / max(0.05, 1 + d), cu = (cx * ux + cy * uy + cz * uz) * q, vx = ux * d + cy * uz - cz * uy + cx * cu, vy = uy * d + cz * ux - cx * uz + cy * cu, vz = uz * d + cx * uy - cy * ux + cz * cu;
        ux = vx; uy = vy; uz = vz; lx = x; ly = y; lz = z;
        let gx = 0, gy = -1, gz = 0, g = n > 1 ? max(0.6 * S(1.3 - (P[i + 1] - F[n]) / 0.03), 0.35 * (1 - A.w) * clamp((14 - n) / 5)) * clamp((n - 1) / 3) : 0;
        if (A.mode === 'grab' && n > 11) { const c = S(A.w * 2 - 1) * clamp((n - 11) / 3); gx = A.cx - P[i]; gy = A.cy - P[i + 1]; gz = A.cz - P[i + 2]; const r = h3(gx, gy, gz) || 1; gx = gx / r * c; gz = gz / r * c; gy = mix(-1, gy / r, c); g = max(g, c); }
        else if (deep && n >= BASE) { gx = sin(A.face); gz = cos(A.face); g = 1; }
        // turned that way about the line itself, always round by the same side when it is quite the other way up, so it never flips
        const e = gx * x + gy * y + gz * z; gx -= e * x; gy -= e * y; gz -= e * z; g *= min(1, 1.6 * h3(gx, gy, gz));
        if (g > 1e-3) { const wx = y * uz - z * uy, wy = z * ux - x * uz, wz = x * uy - y * ux; const cross = gx * wx + gy * wy + gz * wz, dot = gx * ux + gy * uy + gz * uz; if (dot < 0 || abs(cross) > 0.003 * dot) { let by = atan2(cross, dot); if (by * A.own.side < -2.2) by += TAU * A.own.side; const c1 = cos(by * g), s1 = sin(by * g); ux = ux * c1 + wx * s1; uy = uy * c1 + wy * s1; uz = uz * c1 + wz * s1; } }
        const h = ux * x + uy * y + uz * z; ux -= h * x; uy -= h * y; uz -= h * z; const r = 1 / (h3(ux, uy, uz) || 1); ux *= r; uy *= r; uz *= r;
      }
      // no faster than flesh turns, about the line
      if (n && dt > 0) {
        let x = U[i], y = U[i + 1], z = U[i + 2]; const h = x * lx + y * ly + z * lz; x -= h * lx; y -= h * ly; z -= h * lz; const l = h3(x, y, z);
        if (l > 0.1) { x /= l; y /= l; z /= l; const c = x * ux + y * uy + z * uz; if (c < most) { const wx = ly * z - lz * y, wy = lz * x - lx * z, wz = lx * y - ly * x, s = (c < -0.7 ? A.own.side : wx * ux + wy * uy + wz * uz) > 0 ? turnS : -turnS; ux = x * most + wx * s; uy = y * most + wy * s; uz = z * most + wz * s; } }
      }
      U[i] = ux; U[i + 1] = uy; U[i + 2] = uz;
      m.chain[k] = H.x + P[i]; m.chain[k + 1] = H.y + P[i + 1]; m.chain[k + 2] = H.z + P[i + 2]; m.chain[k + 3] = 1; m.under[k] = U[i]; m.under[k + 1] = U[i + 1]; m.under[k + 2] = U[i + 2]; m.under[k + 3] = clamp(A.heat * 1.5 - 0.5 * n / (NODES - 1));
    }
  }
}
