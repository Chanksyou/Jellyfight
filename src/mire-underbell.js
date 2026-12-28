// The Underbell: a jelly as old as the Elderbell, lying on her back on the mud in the middle of the Sourmere (mire.js), asleep and sick.
// Her bell is a wide dish with its rim curling up, and eight branching arms stand out of it like a drowned coral garden.
//
// She breathes. With each breath in, her rim lifts as the water falls (mire-land.js `tide`), and light runs in to her along four roots:
// three lie along the causeways, and the great one goes up over the shelf to the jungle. It climbs her arms to the lamps at their tips,
// and one bright pulse goes back up the great root.
//
// She feels what is near: arms lean to the jelly and light up, her rim flinches where it is touched, a landing beside her runs up her arms,
// and they fold where there are bugs. `heal` (0..1) takes her from ash to mauve, pink and teal. When the night ends she drinks the bog (`drink`), and
// this body makes way for the one she fights with (`away`): mire-hush.js.
//
// Drawing: four draws (her body; her four roots, her glass frills and the light all of it throws on the ground; the
// picture of her in the black water), no lamps. Everything moves in the shaders, from a few numbers set here once a frame.
import * as THREE from 'three';
import { bus } from './events.js';
import { LOOK } from './look.js';
import { HALF, rng, smooth } from './jungle-land.js';
import { SHARED, closeUp, lit } from './jungle-shader.js';
import { WOOD, fused, repeats } from './jungle-wood.js';
import { BREATH } from './mire-land.js';
import { MIRE } from './mire-water.js';
import { HAZE, SKY } from './mire-horizon.js';

const TAU = Math.PI * 2, ARMS = 8, LAPS = 32, WIDE = 0.4;     // LAPS: how many lobes her rim has; WIDE: how far it reaches (m)
export const FROM = 0.3, STEP = 0.055;   // where her roots begin (m from the middle), and m between their points
const FAR = 2.1;   // further off than this she is drawn with half her corners (m)
const IN = 1.15, UP = 1.7;          // how fast light runs in along her roots, and up the great one (m/s)
const HOLD = BREATH / 2, SEND = HOLD + 0.55;                  // s into a breath: when the light has come in, and when it is sent up the great root
const f = (x) => x.toFixed(4), AURA = new THREE.Vector3();

// --- shapes: a growing pile of corners. aWay: how far along (0..1 from her middle out, or m along a root), which part (an arm 0..7, -1 her
// bell, -2 the glass of its rim, 10 the ground's light), the way round it, and how much of a lamp it is (or, on a frill, how near its edge);
// aSoft: how loosely it hangs, and a number of its own
export class Pile {
  constructor() { this.at = []; this.nor = []; this.way = []; this.soft = []; this.ix = []; this.less = []; }
  get n() { return this.at.length / 3; }
  corner(x, y, z, nx, ny, nz, way, soft) { this.at.push(x, y, z); this.nor.push(nx, ny, nz); this.way.push(...way); this.soft.push(...soft); }
  // two triangles between corners a, b (one row) and c, d (the next)
  quad(a, b, c, d) { this.ix.push(a, b, d, a, d, c); }
  // the same rows of corners again with every other one left out, for when she is far off
  halved(from, nu, nv) {
    const every = (n) => Array.from({ length: Math.ceil(n / 2) + 1 }, (_, i) => Math.min(n, i * 2)), I = every(nu), J = every(nv), at = (i, j) => from + I[i] * (nv + 1) + J[j];
    for (let i = 1; i < I.length; i++) for (let j = 1; j < J.length; j++) this.less.push(at(i - 1, j - 1), at(i - 1, j), at(i, j), at(i - 1, j - 1), at(i, j), at(i, j - 1));
  }
  // a sheet of (nu + 1) rows by (nv + 1), its normals worked out; `round`: its two sides are one seam
  sheet(nu, nv, at, round = false) {
    const from = this.n, P = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = at(i / nu, j / nv); P.push(p); }
    const point = (i, j) => P[i * (nv + 1) + j].at, a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const l = round ? (j + nv - 1) % nv : Math.max(0, j - 1), r = round ? (j + 1) % nv : Math.min(nv, j + 1), p = P[i * (nv + 1) + j];
      a.set(...point(Math.min(nu, i + 1), j)).sub(b.set(...point(Math.max(0, i - 1), j))); const u = a.clone();
      a.set(...point(i, r)).sub(b.set(...point(i, l))); u.cross(a); if (u.lengthSq() < 1e-16) u.set(0, 1, 0); u.normalize();
      this.corner(...p.at, u.x, u.y, u.z, p.way, p.soft);
      if (i && j) { const k = from + i * (nv + 1) + j; this.quad(k - nv - 2, k - 1, k - nv - 1, k); }
    }
    this.halved(from, nu, nv);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), put = (name, list, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
    put('position', this.at, 3); put('normal', this.nor, 3);
    put('aWay', this.way, 4); put('aSoft', this.soft, 2);
    g.setIndex(this.ix); g.userData.both = [g.index, new THREE.Uint32BufferAttribute(this.less, 1)];
    return g;
  }
}

// a line of points { p, r, s } with, at each, the way it runs (t) and two ways across it (n, b), carried along so nothing twists
export function rail(points) {
  const n = new THREE.Vector3(), q = new THREE.Vector3();
  return points.map((o, i) => {
    const t = new THREE.Vector3().subVectors(points[Math.min(points.length - 1, i + 1)].p, points[Math.max(0, i - 1)].p).normalize();
    if (!i) n.set(Math.abs(t.y) > 0.8 ? 1 : 0, Math.abs(t.y) > 0.8 ? 0 : 1, 0);
    n.addScaledVector(t, -n.dot(t)).normalize();
    return { ...o, t, n: n.clone(), b: q.crossVectors(t, n).clone() };
  });
}
// a tube along a rail; put(point, how far round 0..1) gives its corner's own numbers
// (swell: how far from round it is there, 1 is round)
export function tube(pile, R, sides, put, swell = () => 1) {
  const from = pile.n, d = new THREE.Vector3();
  R.forEach((o, i) => {
    const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], slope = (b.r - a.r) / Math.max(1e-5, a.p.distanceTo(b.p));   // (a club's round end faces along it)
    for (let j = 0; j <= sides; j++) {
      const v = j / sides, w = v * TAU, k_ = o.r * swell(o, v), lean = (swell(o, v + 0.02) - swell(o, v - 0.02)) / (0.04 * TAU); d.copy(o.n).multiplyScalar(Math.cos(w)).addScaledVector(o.b, Math.sin(w));
      const x = o.p.x + d.x * k_, y = o.p.y + d.y * k_, z = o.p.z + d.z * k_; d.addScaledVector(o.n, Math.sin(w) * lean).addScaledVector(o.b, -Math.cos(w) * lean).addScaledVector(o.t, -slope).normalize();
      pile.corner(x, y, z, d.x, d.y, d.z, ...put(o, v));
      if (i && j) { const k = from + i * (sides + 1) + j; pile.quad(k - sides - 2, k - sides - 1, k - 1, k); }
    }
  });
  pile.halved(from, R.length - 1, sides);
}

// --- her body and her frills
function grow(land, y0, random) {
  const body = new Pile(), glass = new Pile(), tips = [], R = (a, b) => a + (b - a) * random(), UPWARD = new THREE.Vector3(0, 1, 0);
  // how round a lobe of the rim is at angle a: 1 at its middle, 0 in the notch
  const lobe = (a) => { const w = Math.abs(((a / TAU * LAPS) % 1) * 2 - 1); return Math.sqrt(Math.max(0, 1 - w ** 2.4)); };
  const own = [R(0, TAU), R(0, TAU), R(0, TAU)], big = (a) => 1 + 0.035 * Math.sin(2 * a + own[0]) + 0.025 * Math.sin(3 * a + own[1]), droop = (a) => 0.008 * Math.sin(5 * a + own[2]) + 0.006 * Math.sin(3 * a - own[0]);
  // the dish: out of the mud, up its side, over the rim, and down to where her arms stand. [m from the middle, m over the mud, how much of it moves with a breath, how far along]
  const cut = [[0.27, -0.03, 0, 1.5], [0.325, -0.01, 0, 1.38], [0.356, 0.008, 0.2, 1.27], [0.383, 0.028, 0.6, 1.14], [0.402, 0.05, 0.95, 1.04], [0.399, 0.06, 1, 0.99], [0.38, 0.058, 0.92, 0.94], [0.35, 0.048, 0.7, 0.87], [0.31, 0.04, 0.42, 0.77], [0.262, 0.036, 0.2, 0.65], [0.21, 0.04, 0.08, 0.52], [0.16, 0.052, 0, 0.4], [0.118, 0.07, 0, 0.29], [0.08, 0.086, 0, 0.2], [0.04, 0.094, 0, 0.1], [0, 0.096, 0, 0]];
  body.sheet(cut.length - 1, LAPS * 6, (u, v) => {
    const [r, y, w, s] = cut[Math.round(u * (cut.length - 1))], a = v * TAU, L = lobe(a), out = smooth(0.2, 0.36, r), X = Math.cos(a), Z = Math.sin(a), R1 = r * (1 + (big(a) - 1) * out) + (0.016 * L - 0.008) * w * w, low = land.at(X * 0.35, Z * 0.35);
    return { at: [X * R1, (y0 + (low - y0) * out) + y + (droop(a) + 0.01 * L) * w, Z * R1], way: [s, -1, a, 0], soft: [w, 0] };
  }, true);
  body.less = [...body.ix];      // (the dish is all curves: only what stands on it is halved)
  // the glass its lobes go on in, curling up and over
  glass.sheet(4, LAPS * 10, (u, v) => {
    const lap = v * LAPS, a = (Math.floor(lap) + 0.5 - 0.5 * Math.cos(Math.PI * (lap % 1))) / LAPS * TAU, L = lobe(a), out = 0.006 + (0.06 + 0.014 * Math.sin(a * 7 + own[1])) * L, X = Math.cos(a), Z = Math.sin(a), low = land.at(X * 0.35, Z * 0.35), r = 0.398 * big(a) + 0.006 * L + out * u * (1 - 0.12 * u), y = low + 0.056 + 0.01 * L + droop(a) + out * (0.95 * u - 0.85 * u * u) + 0.003 * u * u * Math.sin(a * LAPS * 2 + own[2]);
    return { at: [X * r, y, Z * r], way: [u, -2, a, u], soft: [1 + 0.5 * u, 0] };
  }, true);

  const far = [];     // the corners worth drawing again in the water: not her twigs, nor the inside of her dish
  for (let i = 1; i < 6; i++) for (let j = 3; j <= LAPS * 6; j += 3) { const w = LAPS * 6 + 1, k = i * w + j; far.push(k - w - 3, k - w, k, k - w - 3, k, k - 3); }
  const M = (o) => [[o.s, o.who, o.v ?? 0, o.lamp || 0], [o.flex, o.own]];
  // a stem of n steps from p towards d, turning upward as it goes, with a club at its end. Gives its rail
  const stem = (p, d, long, n, r0, r1, club, turn, base, sides) => {
    const pts = [], at = p.clone(), dir = d.clone().normalize(), sway = R(0, TAU);
    for (let i = 0; i <= n; i++) {
      const u = i / n; pts.push({ p: at.clone(), r: r0 + (r1 - r0) * u ** 0.75, s: base.s + long * u / 0.72, flex: base.flex + (1 - base.flex) * u * base.loose, lamp: 0.3 * u * u });
      dir.addScaledVector(UPWARD, turn / n); dir.x += Math.sin(sway + u * 5) * 0.9 / n * 0.35; dir.z += Math.cos(sway * 1.7 + u * 4) * 0.9 / n * 0.35; dir.normalize(); at.addScaledVector(dir, long / n);
    }
    const last = pts[n], bulb = (o, r, lamp) => pts.push({ p: last.p.clone().addScaledVector(dir, club * o), r: club * r, s: last.s + club * o / 0.72, flex: last.flex, lamp });
    bulb(0.7, 0.62, 0.4); bulb(1.5, 0.96, 0.7); bulb(2.3, 0.94, 0.95); bulb(2.9, 0.58, 1); bulb(3.12, 0.04, 1);
    const rail_ = rail(pts), first = body.less.length; tube(body, rail_, sides, (o, v) => M({ ...o, who: base.who, v: v * TAU, own: base.own }));
    if (sides > 6) for (let i = first; i < body.less.length; i++) far.push(body.less[i]);
    tips.push({ x: last.p.x, y: last.p.y + club * 2, z: last.p.z, who: base.who });
    return rail_.slice(0, n + 1);
  };
  // a ruffle down a stem, on the side `turn` (rad) round it, in so many rows: gathered along the stem, waving at its edge (`waves` rad from end to end)
  const frill = (S, turn, wide, waves, rows, who, own2) => {
    const n = rows, d = new THREE.Vector3(), e = new THREE.Vector3(), p = new THREE.Vector3();
    glass.sheet(n, 2, (u, v) => {
      const k = u * (S.length - 1), i = Math.min(S.length - 2, Math.floor(k)), a = S[i], b = S[i + 1], g = k - i, r = a.r + (b.r - a.r) * g, w = turn + u * 1.6;
      p.lerpVectors(a.p, b.p, g); d.copy(a.n).multiplyScalar(Math.cos(w)).addScaledVector(a.b, Math.sin(w)); e.crossVectors(a.t, d);
      const W = wide * Math.sin(Math.PI * Math.min(1, u * 1.08 + 0.03)) ** 1.15 * (1 + 0.25 * Math.sin(u * waves * 0.61 + own2)), curl = v * v * W * 0.6 * Math.sin(u * waves + 1.4 * Math.sin(u * waves * 0.31 + own2));
      p.addScaledVector(d, r * 0.7 + v * W).addScaledVector(e, curl);
      return { at: [p.x, p.y, p.z], way: [a.s + (b.s - a.s) * g, who, u * 6, v], soft: [Math.min(1, a.flex + 0.35 * v), own2] };
    });
  };
  for (let k = 0; k < ARMS; k++) {
    // every other arm stands tall near the middle; those between reach out low before they rise
    const tall = k % 2 === 0, a0 = k / ARMS * TAU + R(-0.12, 0.12), a = new THREE.Vector3(Math.cos(a0), 0, Math.sin(a0)), side = new THREE.Vector3(-a.z, 0, a.x), base = { who: k, own: R(0, TAU), s: 0, flex: 0, loose: 0 };
    const reach = tall ? R(0.15, 0.2) : R(0.27, 0.33), high = tall ? R(0.44, 0.52) : R(0.28, 0.36), from = tall ? 0.04 : 0.085, bend = R(0.4, 0.9), n = 14, r0 = tall ? 0.034 : 0.031, pts = [], own3 = R(0, TAU);
    let s = 0;
    for (let i = 0; i <= n; i++) {
      const u = i / n, out = from + (reach - from) * Math.sin(u * 1.5) ** 1.1 + 0.016 * Math.sin(u * 6 + own3) * smooth(0, 0.3, u), off = bend * 0.16 * u * u + 0.014 * Math.sin(u * 5.5 + own3 * 2);
      const p = a.clone().multiplyScalar(out).addScaledVector(side, off); p.y = y0 + 0.055 + high * u ** (tall ? 1.05 : 1.45);
      if (i) s += p.distanceTo(pts[i - 1].p);
      pts.push({ p, r: r0 * (1.15 - 0.88 * u ** 0.75) + 0.03 * (1 - smooth(0, 0.26, u)) ** 2, s: s / 0.72, flex: 0 });
    }
    const last = pts[n], dir = last.p.clone().sub(pts[n - 1].p).normalize(), club = 0.0135;
    for (const [o, r, lamp] of [[0.6, 0.74, 0.35], [1.4, 0.98, 0.65], [2.2, 0.95, 0.9], [2.8, 0.6, 1], [3.05, 0.04, 1]]) pts.push({ p: last.p.clone().addScaledVector(dir, club * o), r: club * r, s: last.s + club * o / 0.72, flex: 0, lamp });
    tips.push({ x: last.p.x, y: last.p.y + 0.035, z: last.p.z, who: k });
    const S = rail(pts), first = body.less.length; tube(body, S, 8, (o, v) => M({ ...o, who: k, v: v * TAU, own: base.own })); for (let i = first; i < body.less.length; i++) far.push(body.less[i]);
    const T = S.slice(1, n + 1);
    for (let q = 0; q < 2; q++) frill(T, q * TAU / 2 + own3, 0.038, 34 + q * 6, 48, k, R(0, TAU));
    const limbs = tall ? 7 : 6;
    for (let b = 0; b < limbs; b++) {
      const u = 0.24 + 0.72 * (b + 0.35 * random()) / limbs, o = S[Math.round(u * n)], w = b * 2.4 + own3, across = o.n.clone().multiplyScalar(Math.cos(w)).addScaledVector(o.b, Math.sin(w)).addScaledVector(a, 0.45);
      const long = (0.19 - 0.11 * u) * R(0.8, 1.2), own4 = R(0, TAU), B = stem(o.p, across.normalize().addScaledVector(o.t, 0.4), long, 5, o.r * 0.62, 0.0056, R(0.0095, 0.0125), 1.5, { who: k, own: own4, s: o.s, flex: 0, loose: 0.7 }, 7);
      frill(B, own4, 0.021, 10.5, 16, k, own4);
      for (let c = 0; c < 2 + b % 2; c++) {
        const e = B[2 + c], w2 = own4 + c * 2.5, d = e.n.clone().multiplyScalar(Math.cos(w2)).addScaledVector(e.b, Math.sin(w2)).addScaledVector(e.t, 0.55);
        stem(e.p, d, long * R(0.36, 0.55), 2, 0.0052, 0.0036, R(0.006, 0.0085), 1.3, { who: k, own: own4 + c, s: e.s, flex: e.flex, loose: 0.8 }, 4);
      }
    }
  }
  return { body, glass, tips, far };
}

// --- her roots: a line for each { x, z (every STEP m from FROM out), long }, and what is drawn along it
export function runs(land) {
  const { home, side } = land;
  return [...land.roads, land.deepRoot].map((road, who) => {
    const [ax, az] = road[0], l = Math.hypot(ax, az), way = [[ax / l * FROM, az / l * FROM], ...road.filter(([x, z]) => Math.hypot(x, z) > FROM + 0.06)];
    // on from where the causeway ends: up onto the high ground; the great one past where the jelly starts, over the bank, and gone
    const t = land.tops[who], last = way[way.length - 1];
    if (t) for (let i = 1; i <= 8; i++) way.push([last[0] + (t.x * 0.95 - last[0]) * i / 8, last[1] + (t.z * 0.95 - last[1]) * i / 8]);
    else for (let i = 1; i <= 40; i++) { const u = i / 40, m = 2.35 + (HALF - 0.12 - 2.35) * u, off = -side * 0.15 * Math.sin(Math.PI * Math.min(1, u * 2.4)) ** 2; way.push([home.sx * m - home.sz * off, home.sz * m + home.sx * off]); }
    for (let g = 0; g < 14; g++) for (let i = 1; i < way.length - 1; i++) way[i] = [(way[i - 1][0] + 2 * way[i][0] + way[i + 1][0]) / 4, (way[i - 1][1] + 2 * way[i][1] + way[i + 1][1]) / 4];
    const x = [], z = []; let left = 0;
    for (let i = 1; i < way.length; i++) { const [px, pz] = way[i - 1], [qx, qz] = way[i], d = Math.hypot(qx - px, qz - pz); for (; left < d; left += STEP) { x.push(px + (qx - px) * left / d); z.push(pz + (qz - pz) * left / d); } left -= d; }
    return { x, z, long: (x.length - 1) * STEP };
  });
}
function braid(land, lines, random) {
  const bark = new Pile(), light = new Pile();
  lines.forEach((L, who) => {
    const great = who === 3, n = L.x.length, across = (i) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = L.x[b] - L.x[a], dz = L.z[b] - L.z[a], d = Math.hypot(dx, dz) || 1; return [-dz / d, dx / d]; };
    for (let q = 0; q < (great ? 5 : 3); q++) {
      const end = q ? 0.5 + 0.5 * random() : 1, count = Math.max(8, Math.floor(n * (great && q < 3 ? 1 : end))), phase = random() * TAU, turns = (0.9 + 0.5 * random()) * (q % 2 ? 1 : -1), thick = q ? (great ? 0.017 : 0.0115) * (0.7 + 0.5 * random()) : great ? 0.052 : 0.026, far = great ? 0.055 : 0.03, pts = [], ys = [];
      for (let i = 0; i < count; i++) {
        const u = i / (n - 1), s = i * STEP, [ox, oz] = across(i), spin = phase + s * TAU * turns / 1.1, off = q ? far * (0.75 + 0.35 * Math.sin(phase * 5 + s * 2)) * Math.sin(spin) : 0.012 * Math.sin(phase + s * 3.1), x = L.x[i] + ox * off, z = L.z[i] + oz * off;
        const r = thick * (1.08 - (great ? 0.3 : 0.55) * u) * (1 + 0.09 * Math.sin(s * 9 + phase) + 0.05 * Math.sin(s * 23 + phase * 2)) * (1 - 0.8 * smooth(count - 7, count - 1, i));
        // seated: the thick one half sunk, its back showing; the others winding over it, and under, and up again
        const sit = q ? r * (0.15 + 0.75 * Math.sin(spin * 1.5 + phase)) + (great ? 0.008 : 0.003) * Math.cos(spin) ** 2 : -r * (great ? 0.36 : 0.2) + r * 0.22 * Math.sin(s * 2.7 + phase);
        ys.push(land.at(x, z)); pts.push({ p: new THREE.Vector3(x, sit - (1 - smooth(0, 3, i)) * 0.02 - r * 1.6 * smooth(count - 6, count - 1, i), z), r, s });
      }
      // (the ground's own creases smoothed out of it, but never under the ground's edge where it climbs)
      const was = ys.slice(); for (let g = 0; g < 3; g++) for (let i = 1; i < ys.length - 1; i++) ys[i] = (ys[i - 1] + 2 * ys[i] + ys[i + 1]) / 4;
      pts.forEach((o, i) => { o.p.y += Math.max(ys[i], was[i] - o.r * 0.15); });
      const sides = q ? 6 : great ? 11 : 8;
      tube(bark, rail(pts), sides, (o, v) => [[o.s, who, v, phase], [o.r, repeats(thick)]], (o, v) => fused(v * TAU, o.s, phase, 0.8));
    }
    // the light they throw: a soft strip lying on the ground
    const W = great ? 0.25 : 0.19, from = light.n;
    for (let i = 0; i < n; i++) { const [ox, oz] = across(i); for (let j = 0; j <= 4; j++) { const v = j / 2 - 1, x = L.x[i] + ox * v * W, z = L.z[i] + oz * v * W; light.corner(x, land.at(x, z) + 0.004, z, 0, 1, 0, [i * STEP, 10 + who, v, L.long], [0, 0]); if (i && j) { const k = from + i * 5 + j; light.quad(k - 6, k - 5, k - 1, k); } } }
  });
  // and hers, round about her on the mud
  light.sheet(6, 48, (u, v) => { const a = v * TAU, r = 0.33 + 0.55 * u, x = Math.cos(a) * r, z = Math.sin(a) * r; return { at: [x, land.at(x, z) + 0.004, z], way: [u, 20, a, 0], soft: [0, 0] }; }, true);
  return { bark, light };
}

// --- shaders
// what all of her shares: her breath, and how each part moves
const HER = /* glsl */`
uniform vec4 uArm[${ARMS}];     // each arm: which way it leans and how far (m at its tip), how far it has folded, how awake it is
uniform vec3 uBreath;      // s into this breath (it draws in for the first half), how far up her rim is 0..1, how well she is
uniform vec4 uFelt;        // a touch on her rim: the way round it, s since, how hard; and s since something landed by her
uniform vec3 uMid; uniform float uThud;
uniform vec2 uOut;         // the way out of the bog (mire-leaving.js): which root's light goes outward, and how far it has got (m)
float turnTo(float a) { return abs(mod(a - uFelt.x + ${f(Math.PI)}, ${f(TAU)}) - ${f(Math.PI)}); }
vec3 moved(vec3 p, float who, vec2 soft) {
  if (who < -0.5) {        // her bell: the rim lifts and draws in, a little later on one side than the other, and shrinks from a touch
    float a = atan(p.z, p.x), w = soft.x, edge = max(0.0, w - 1.0), flinch = uFelt.z * smoothstep(0.0, 0.09, uFelt.y) * exp(-uFelt.y * 2.4) * exp(-pow(turnTo(a), 2.0) * 5.0);
    float up = uBreath.y + 0.12 * sin(a * 2.0 + uT * 0.6) * uBreath.y, stir = sin(a * 5.0 + uT * 1.1) + 0.7 * sin(a * 9.0 - uT * 1.7);
    p.y += w * (0.018 * up + 0.028 * flinch) + 0.0016 * w * stir + edge * (0.034 * up + 0.05 * flinch);
    p.xz *= 1.0 - w * (0.035 * up + 0.07 * flinch) - edge * (0.08 * up + 0.16 * flinch - 0.03);
    return p;
  }
  vec4 A = uArm[int(who + 0.5)]; float h = max(0.0, p.y - uMid.y - 0.06), k = h * 2.0, own = soft.y;
  // an arm: opens and rises as she fills, sways as if there were water over her, leans, and folds in on itself
  p.xz *= 1.0 + k * 0.05 * uBreath.y; p.y += h * 0.03 * uBreath.y;
  p.xz += k * k * (A.xy + 0.012 * vec2(sin(uT * 0.7 + who * 1.9), cos(uT * 0.6 + who * 2.7)));
  p += soft.x * 0.007 * vec3(sin(uT * 1.1 + own), 0.5 * sin(uT * 0.9 + own * 1.7), cos(uT * 1.0 + own * 1.3)) * (1.0 + 1.5 * length(A.xy) * 6.0);
  p.xz *= 1.0 - A.z * 0.42 * smoothstep(0.0, 0.5, k); p.y -= h * A.z * 0.3;
  return p;
}`;
// keeping out of the jelly's sight, and drawing with the noise (underbell-model.js too)
export const SIGHT = /* glsl */`
// 0 where it would stand between the camera and the jelly, or right in front of the camera
float clearOf(vec3 at) {
  vec3 j = uJ + vec3(0.0, 0.05, 0.0), e = cameraPosition - j; float l = length(e), k = clamp(dot(at - j, e) / (l * l), 0.0, 1.0);
  return max(smoothstep(0.05, 0.17, distance(at, j + e * k)), smoothstep(0.09, 0.03, k * l)) * smoothstep(0.08, 0.3, distance(at, cameraPosition));   // (what is beside or behind the jelly stays)
}
// the noise at p, where one pixel spans "wide" of it; and a net of fine lines drawn from it, "band" how thick. Too small to draw, they even out into the light they
// would give together: left alone, on her twigs and far down her roots, they break into dots that crawl
vec4 grain(vec2 p, float wide) { return textureLod(uNoise, p, max(0.0, log2(wide * 128.0))); }
float net(vec2 p, float band, float wide) { return mix(smoothstep(band, 0.0, abs(grain(p, wide).r - 0.5)), band * 2.2, smoothstep(band * 0.15, band * 0.42, wide)); }
float speck(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;
// where the light in her is
const LIGHT = /* glsl */`
// light on its way: a bright front with a tail behind it, d metres (or lengths) past it
float front(float d, float tail) { return smoothstep(-0.05, 0.03, d) * exp(-max(0.0, d) * tail); }
// up an arm, s of the way: with every breath once the light is in, and whenever something lands beside her
float rising(float s) { return front((uBreath.x - ${f(HOLD + 0.1)}) * 0.85 - s, 2.6) * 0.75 * smoothstep(${f(BREATH)}, ${f(BREATH - 0.6)}, uBreath.x) + front(uFelt.w * 1.5 - s, 3.4) * uThud * exp(-uFelt.w * 0.9); }
// along a root, s metres from her: in to her with each breath; and up the great one after it
float running(float s, float who) {
  float t = uBreath.x, great = step(2.5, who);
  return front(s - (${f(HOLD)} - t) * ${f(IN)}, 2.6) * 0.55 * smoothstep(0.0, 0.5, t) + great * 1.5 * front((t - ${f(SEND)}) * ${f(UP)} - s, 1.7) * smoothstep(${f(BREATH)}, ${f(BREATH - 0.5)}, t) + step(abs(who - uOut.x), 0.5) * 1.4 * front(uOut.y - s, 0.8);
}
${SIGHT}`;
const HEAD = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', TAIL = '\n#include <logdepthbuf_vertex>\n}';
const PIXEL = '#include <common>\n#include <logdepthbuf_pars_fragment>\n', OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
// (centroid: an arm's twigs are thin, and read a little outside themselves they would flash)
const PARTS = `centroid varying vec3 vAt, vN; centroid varying vec4 vWay; centroid varying vec3 vOwn;
uniform vec3 uAshA, uAshB, uMauve, uPink, uLamp;`, ROUND = PARTS.replaceAll('centroid ', '');      // (her roots are thick enough without)
const FLESH = /* glsl */`
// her colours, with no light on them yet: ash over a little mauve, or well, mauve over pink. deep: how far inside
vec3 flesh(float tone, float deep, float tip) {
  vec3 c = mix(uAshA, uAshB, clamp(tone, 0.0, 1.0)); float well = uBreath.z;
  c = mix(c, uMauve * (0.35 + 0.9 * tone + 0.9 * well), clamp(deep * (0.75 + 0.25 * well) + 0.9 * well * well, 0.0, 1.0));
  return mix(c, mix(uAshB, uPink, 0.2 + 0.8 * well) * (0.55 + 0.6 * tone), tip * (0.3 + 0.55 * well));
}`;

export class Underbell {
  constructor(mire) {
    this.mire = mire;
    const { root, land, uniforms: shared, solids } = mire, random = rng(mire.seed + 41), y0 = this.y = land.at(0, 0);
    this.heal = 0.25; this.aura = LOOK.num('mire-bell-aura', 0.1); this.dribble = 0; this.quiet = 0; this.mark = [-9, -9, -9, -9]; this.sent = -9;
    const { body, glass, tips, far } = grow(land, y0, random); this.tips = tips;
    this.lines = runs(land);
    const { bark, light } = braid(land, this.lines, random), c = (n, d) => ({ value: lit(n, d) });
    // which way each arm stands, and how it is moving: { x, z (its middle), how far it leans and how fast, how afraid it is, how far folded, how awake }
    this.arms = Array.from({ length: ARMS }, (_, k) => { const a = k / ARMS * TAU, r = k % 2 ? 0.26 : 0.13; return { x: Math.cos(a) * r, z: Math.sin(a) * r, lx: 0, lz: 0, vx: 0, vz: 0, fear: 0, fold: 0, wake: 0 }; });
    const U = this.uniforms = {
      ...shared, uArm: { value: this.arms.map(() => new THREE.Vector4()) }, uBreath: { value: new THREE.Vector3(0, 0, this.heal) }, uFelt: { value: new THREE.Vector4(0, 99, 0, 99) }, uThud: { value: 0 }, uOut: { value: new THREE.Vector2(-9, 0) }, uMid: { value: new THREE.Vector3(0, y0, 0) },
      uAshA: c('mire-bell-ash-a', '#4b4652'), uAshB: c('mire-bell-ash-b', '#c4bfc6'), uMauve: c('mire-bell-mauve', '#8d5583'), uPink: c('mire-bell-pink', '#f0a9c6'), uLamp: c('mire-bell-lamp', '#7fe0d0'),
      uWoodA: c('mire-bark-a', '#2b2621'), uWoodB: c('mire-bark-b', '#9a907e'), uMossA: c('mire-moss-a', '#37382c'), uMossB: c('mire-moss-b', '#96937a'), uCrust: c('jungle-rim-lichen', '#7c897c'), uDetail: { value: closeUp() },
    };
    this.shapes = [];
    const put = (g, m, name, order = 0) => { const M = new THREE.Mesh(g, m.isMaterial ? m : new THREE.ShaderMaterial({ name, uniforms: U, ...m })); M.name = name; M.renderOrder = order; M.userData.noCollide = M.userData.noCameraFade = true; root.add(M); if (g.userData.both) this.shapes.push(g); return M; };
    const ball = new THREE.Sphere(new THREE.Vector3(0, y0 + 0.25, 0), 0.68);

    // --- her body: solid, so there is no seeing into her
    const flesh = body.geometry(); flesh.boundingSphere = ball;
    this.body = put(flesh, {
      vertexShader: `${HEAD}attribute vec4 aWay; attribute vec2 aSoft; ${PARTS} centroid varying vec2 vAir; centroid varying float vGlim;
        ${SHARED}${HER}
        void main() {
        vGlim = fract(aSoft.y * 7.31); vAt = moved(position, aWay.y, aSoft); vN = normal; vWay = aWay; vOwn = vec3(position.y - uMid.y, length(position.xz), aWay.y < -0.5 ? 0.0 : uArm[int(aWay.y + 0.5)].w * (1.0 - uArm[int(aWay.y + 0.5)].z));
        vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); vAir = vec2(hazeAt(-mvPosition.z), mistAt(vAt, max(0.0, vOwn.x), 0.6)); gl_Position = projectionMatrix * mvPosition;${TAIL}`,
      fragmentShader: `${PIXEL}${PARTS} centroid varying vec2 vAir; centroid varying float vGlim;
        ${SHARED}${SKY}${MIRE}${HER}${LIGHT}${FLESH}
        void main() {
        #include <logdepthbuf_fragment>
        float s = vWay.x, who = vWay.y;
        if (who > -0.5 && clearOf(vAt) < 0.04 + 0.92 * speck(gl_FragCoord.xy)) discard;      // (her arms only: the dish is too low to hide the jelly)
        float round_ = vWay.z * ${f(1 / TAU)}, lamp = vWay.w, bell = step(who, -0.5), h = vOwn.x, well = uBreath.z;
        vec3 n = normalize(vN), eye = cameraPosition - vAt; float far = length(eye); eye /= far;
        vec2 q = bell > 0.5 ? vec2(round_ * 9.0, s * 0.55) : vec2(round_, s * 2.4 + who * 0.37);
        float wide = fwidth(round_); vec4 broad = grain(q, wide * mix(1.0, 9.0, bell)), fine = grain(q * vec2(4.0, 3.0) + 0.3, wide * mix(4.0, 36.0, bell));
        n = normalize(n + (vec3(fine.r, broad.b, fine.a) - 0.5) * 0.4);
        // the ways the light takes in her: a canal to each lobe that branches near the rim, or veins winding up an arm
        float vein, deep, tip, lap = 0.0;
        if (bell > 0.5) {
          lap = abs(fract(round_ * ${f(LAPS)}) - 0.5);
          float web = net(vec2(round_ * 8.0, s * 0.9), 0.045, wide * 8.0);
          vein = smoothstep(0.1, 0.02, lap + 0.05 * (fine.g - 0.5)) * smoothstep(0.3, 0.45, s) * smoothstep(1.06, 0.98, s) + 0.7 * web * smoothstep(0.55, 0.85, s) * smoothstep(1.25, 1.0, s) + 0.5 * web * smoothstep(0.5, 0.2, s);
          deep = smoothstep(0.95, 0.3, s) + 0.9 * smoothstep(1.03, 1.2, s); tip = smoothstep(0.85, 1.0, s) * smoothstep(1.25, 1.02, s);
        } else { vein = net(vec2(round_ + s * 0.4, s * 1.5 + who * 0.29), 0.075, wide); deep = smoothstep(0.75, 0.0, s); tip = smoothstep(0.35, 1.0, s) * (0.4 + 0.6 * lamp); }
        // (the ash has settled on what faces up; under it she is still herself)
        float dust = smoothstep(-0.35, 0.75, n.y + 0.9 * (broad.g - 0.5));
        vec3 col = flesh(0.05 + broad.g * 0.5 + 0.4 * (fine.g - 0.5) + 0.38 * dust * (1.0 - 0.6 * well) - 0.18 * vein, deep + 0.6 * (1.0 - dust), tip);
        col *= 1.0 - 0.6 * lamp;
        // dark low down between the arms; the sky, the moon and the jelly on the rest, and a little of the moon coming through her
        float open = bell > 0.5 ? mix(0.3, 1.0, smoothstep(0.2, 0.75, s)) : clamp(0.4 + 1.3 * h + 0.8 * max(0.0, vOwn.y - 0.1), 0.0, 1.0), m = dot(n, uMoonDir), rim = 1.0 - max(0.0, dot(n, eye));
        vec3 moon = uMoon * canopy(vAt.xz) * open, j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d2 = dot(j, j), jn = dot(n, j) * inversesqrt(d2 + 1e-6); vec3 jelly = uJellyColor * uJellyLight * 1.2 / (d2 + 0.006);
        vec3 light = mix(uUnder, uSky, n.y * 0.5 + 0.5) * open + moon * max(0.0, (m + 0.3) / 1.3) + jelly * (0.25 + 0.75 * max(0.0, jn));
        float behind = pow(max(0.0, dot(-eye, uMoonDir)), 3.0);
        col = col * light + mix(uMauve, uPink, 0.5 * well) * moon * smoothstep(-0.7, 0.0, m) * smoothstep(0.55, 0.0, m) * 0.3;
        rim *= rim; col += (uSky * 0.35 + uMoonGlow * behind * 0.5) * open * rim * (0.3 + 0.7 * tip) * mix(1.0, 0.45, bell);
        float wet = pow(max(0.0, dot(n, normalize(uMoonDir + eye))), 40.0), wetJ = pow(max(0.0, dot(n, normalize(j * inversesqrt(d2 + 1e-6) + eye))), 32.0);
        col += moon * wet * 0.5 + jelly * wetJ * 0.35;
        // the light in her
        float live = 0.5 + 0.9 * well, wake = vOwn.z, up = rising(s), core = 0.3 + 0.7 * smoothstep(0.35, 1.0, dot(normalize(vN), eye));
        float on, heart = lamp * lamp * core * core * (0.1 + 1.5 * vGlim * vGlim);      // (some of her lamps are nearly out)
        if (bell > 0.5) {
          float a = turnTo(vWay.z), touch = uFelt.z * exp(-pow((a - uFelt.y * 2.6) * 3.2, 2.0)) * exp(-uFelt.y * 0.9), in_ = front((s - 1.0) * 0.45 + (uBreath.x - ${f(HOLD - 0.15)}), 2.5) * smoothstep(${f(BREATH)}, ${f(BREATH - 1.0)}, uBreath.x);
          float spot = smoothstep(0.1, 0.03, length(vec2((0.5 - lap) * 1.0, (s - 0.985) * 1.4)));      // a small eye in each notch of the rim
          on = vein * (0.1 + 0.8 * in_ * 0.6 + 1.6 * touch) + tip * (0.05 + 0.5 * touch) + spot * (0.55 + 0.35 * uBreath.y + 1.5 * touch) + 0.12 * in_ * deep;
        } else on = vein * (0.07 + 0.16 * wake + 0.9 * up) * (0.4 + 0.6 * tip) + heart * (1.0 + 1.6 * wake + 2.4 * up) + lamp * 0.06 + 0.1 * up;
        vec3 shine = mix(mix(uLamp, mix(uLamp, uPink, 0.5), deep * well), vec3(1.0), 0.35 * heart * heart / (0.4 + heart * heart)) * uEmit * live;
        col += shine * on;
        gl_FragColor = vec4(mix(mix(col, uMist, vAir.y * 0.7), hazeOf(-eye), vAir.x) + shine * heart * vAir.x * 0.6, 1.0);   // (her lamps show through the haze)${OUT}}`,
    }, 'the Underbell');

    // --- her roots: her own flesh where they leave her, drowned wood further off, moss creeping over them (never halved: the jelly walks beside them)
    bark.less = bark.ix;
    put(bark.geometry(), {
      vertexShader: `${HEAD}attribute vec4 aWay; attribute vec2 aSoft; ${ROUND} uniform float uHer;
        void main() { vAt = position; if (uHer > 0.0) vAt.y -= 0.2 * smoothstep(${f(1.44)} * uHer + 0.12, ${f(1.44)} * uHer - 0.06, length(position.xz)); vN = normal; vWay = aWay; vOwn = vec3(aSoft, 0.0); vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mvPosition;${TAIL}`,
      fragmentShader: `${PIXEL}${ROUND} uniform vec3 uWoodA, uWoodB, uMossA, uMossB, uCrust;
        ${SHARED}${WOOD}${MIRE}${HAZE}${HER}${LIGHT}${FLESH}
        void main() {
        #include <logdepthbuf_fragment>
        float s = vWay.x, who = vWay.y, v = vWay.z, great = step(2.5, who), own = vWay.w, run = running(s, who), old = smoothstep(0.35, 2.0, s);
        vec3 eye = cameraPosition - vAt, n = normalize(vN); float far = length(eye); eye /= far;
        // the bark every root wears (jungle-wood.js); near her it is still her own flesh, with the same grain
        float wide = fwidth(v); vec4 a = grain(vec2(v + s * 0.4, s * 0.8 + own), wide); Wood W = woodAt(vAt, n, vec4(s * 0.5, v, vOwn.y, own), vOwn.x, 1.0, far, uWoodA, uWoodB, uMossA, uMossB, uCrust);
        float tone = a.g * 0.55 + 0.9 * (W.high - 0.45), up = n.y, moss = W.moss * smoothstep(0.5, 1.6, s); n = W.n;
        vec3 col = mix(flesh(tone + 0.15 * smoothstep(0.0, 0.9, up), 0.7, 0.0) * 0.72, W.col, old * 0.85) * (0.7 + 0.7 * W.high);
        // wet where the water has been
        float over = vAt.y - brim(length(vAt.xz)), damp = smoothstep(0.05, 0.0, over); col *= 1.0 - 0.45 * damp;
        float open = smoothstep(-0.7, 0.5, up) * 0.85 + 0.15, m = dot(n, uMoonDir), rim = 1.0 - max(0.0, dot(n, eye));
        vec4 w = texture2D(uWeave, onMap(vAt.xz)), ground = texture2D(uGlowMap, onMap(vAt.xz));
        vec3 moon = uMoon * canopy(vAt.xz) * open, j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d2 = dot(j, j), jn = dot(n, j) * inversesqrt(d2 + 1e-6); vec3 jelly = uJellyColor * uJellyLight * 1.2 / (d2 + 0.004);
        col *= mix(uUnder, uSky, up * 0.5 + 0.5) * open + moon * max(0.0, (m + 0.15) / 1.15) + jelly * max(0.0, jn) + ground.rgb * 1.6 * uEmit;
        col += (moon * pow(max(0.0, dot(n, normalize(uMoonDir + eye))), 28.0) * 0.35 + jelly * pow(max(0.0, dot(n, normalize(j * inversesqrt(d2 + 1e-6) + eye))), 24.0) * 0.25) * (0.35 + 0.65 * max(damp, 1.0 - old)) * (1.0 - moss);
        col += uSky * rim * rim * rim * 0.25 * open * (1.0 - moss) * (1.0 - smoothstep(0.02, 0.1, wide));
        // the light in it: veins under the skin, down in the cracks, and the whole of it glowing as a pulse goes by
        float line = net(vec2(v + s * 0.5, s * 0.5 + own), 0.04, wide), thin = smoothstep(0.02, 0.1, wide), edge = mix(rim * rim, 0.25, thin);
        float on = (line * 0.9 * (0.3 + 0.7 * smoothstep(0.7, 0.3, W.high)) + 1.1 * W.sap) * (0.11 + 0.05 * great + 1.15 * run + 0.55 * w.r) + (0.02 + 0.34 * run) * (edge + 0.22) * (0.6 + 0.8 * a.r);
        col += uLamp * uEmit * (0.5 + 0.6 * uBreath.z) * on * (1.0 - 0.75 * moss) * (1.0 - 0.8 * w.b);
        col = mix(col, uMist, mistAt(vAt, 0.0, ground.a));
        gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);${OUT}}`,
    }, 'the Underbell\'s roots').frustumCulled = false;

    // --- her glass, and the light on the ground (drawn with it: added to what is there, where the glass also dims it)
    const both = new Pile(); for (const p of [light, glass]) { const n = both.n; for (const k of ['at', 'nor', 'way', 'soft']) for (const v of p[k]) both[k].push(v); for (const i of p.ix) both.ix.push(i + n); for (const i of p === light ? p.ix : p.less) both.less.push(i + n); }
    this.lamplight = light.ix.length;
    this.glass = put(both.geometry(), {
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `${HEAD}attribute vec4 aWay; attribute vec2 aSoft; ${PARTS} centroid varying float vAir;
        ${SHARED}${HER}
        void main() {
        vAt = aWay.y > 9.0 ? position : moved(position, aWay.y, aSoft); vN = normal; vWay = aWay; vOwn = vec3(position.y - uMid.y, length(position.xz), aWay.y < -0.5 || aWay.y > 9.0 ? 0.0 : uArm[int(aWay.y + 0.5)].w * (1.0 - uArm[int(aWay.y + 0.5)].z));
        vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); vAir = hazeAt(-mvPosition.z);
        if (aWay.y > 9.0) mvPosition.xyz *= 0.985;      // (the light on the ground a hair nearer, so no dip in the ground covers it)
        gl_Position = projectionMatrix * mvPosition;${TAIL}`,
      fragmentShader: `${PIXEL}${PARTS} centroid varying float vAir;
        ${SHARED}${SKY}${MIRE}${HER}${LIGHT}${FLESH}
        void main() {
        #include <logdepthbuf_fragment>
        float s = vWay.x, who = vWay.y, well = uBreath.z; vec3 c; float a = 0.0;
        if (who > 9.0) {
          float g = texture2D(uNoise, vAt.xz * 1.9).g, soft, on;
          if (who > 19.0) { soft = smoothstep(1.0, 0.0, s) * smoothstep(0.0, 0.12, s); soft *= soft; on = 0.07 + 0.04 * uBreath.y + 0.14 * front((uBreath.x - ${f(HOLD)}) * 0.7, 1.4); }
          else { float great = step(12.5, who); soft = max(0.0, exp(-vWay.z * vWay.z * 4.5) - 0.012) * smoothstep(0.1, 0.35, s) * smoothstep(0.02, 0.7, vWay.w - s - 0.4 * vWay.z * vWay.z - 0.5 * (g - 0.4)); on = 0.05 + 0.02 * great + 0.3 * running(s, who - 10.0); }
          if (uHer > 0.0) soft *= smoothstep(${f(1.44)} * uHer - 0.1, ${f(1.44)} * uHer + 0.1, length(vAt.xz));
          c = uLamp * on * soft * (0.45 + 1.1 * g) * uEmit * (0.45 + 0.6 * well) * (1.0 - 0.7 * vAir);
        } else {
          float see = who < 0.0 ? 1.0 : clearOf(vAt); if (see < 0.02) discard;
          float edge = vWay.w, bell = step(who, -0.5), round_ = vWay.z * ${f(1 / TAU)};
          vec3 eye = cameraPosition - vAt; float far = length(eye); eye /= far; vec3 n = normalize(vN); if (dot(n, eye) < 0.0) n = -n;
          vec2 on_ = bell > 0.5 ? vec2(round_ * 9.0, s * 0.5) : vec2(vWay.z * 0.6, edge * 0.35 + who * 0.21); float wide = max(fwidth(on_.x), fwidth(on_.y)); vec4 q = grain(on_, wide);
          float rim = 1.0 - max(0.0, dot(n, eye)), hem = smoothstep(0.72, 1.0, edge), open = bell > 0.5 ? 0.9 : clamp(0.25 + 1.5 * vOwn.x + 0.9 * max(0.0, vOwn.y - 0.1), 0.0, 1.0), m = abs(dot(n, uMoonDir)), behind = pow(max(0.0, dot(-eye, uMoonDir)), 3.0);
          float lap = bell > 0.5 ? abs(fract(round_ * ${f(LAPS)}) - 0.5) : 1.0, ray = bell > 0.5 ? smoothstep(0.09, 0.0, lap) + 0.6 * smoothstep(0.05, 0.0, abs(lap - 0.2 - 0.12 * edge)) : net(on_, 0.08, wide) * 0.8;
          vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d2 = dot(j, j); vec3 jelly = uJellyColor * uJellyLight * 1.1 / (d2 + 0.008), moon = uMoon * canopy(vAt.xz) * open;
          // thin: it takes a little of what is behind it away, and gives back the sky at its edges and the moon through it
          a = (0.16 + 0.3 * rim * rim + 0.22 * hem + 0.12 * ray) * see;
          vec3 light = uSky * (0.5 + 0.5 * open) + moon * (0.45 + 0.6 * m) + jelly;
          c = flesh(0.55 + 0.6 * (q.g - 0.4), 1.0 - edge, edge) * light * a;
          c += ((uSky * 0.28 + uMoonGlow * behind * 0.4) * open * (rim * rim * rim * 0.8 + hem * 0.35) + moon * pow(max(0.0, dot(n, normalize(uMoonDir + eye))), 50.0) * 0.45) * see;
          float up = rising(s), on;
          if (bell > 0.5) { float w = turnTo(vWay.z), touch = uFelt.z * exp(-pow((w - uFelt.y * 2.6) * 3.2, 2.0)) * exp(-uFelt.y * 0.9); on = (0.05 + 0.05 * uBreath.y + 1.3 * touch) * (0.35 * hem + 0.5 * ray); }
          else on = (0.05 + 0.2 * vOwn.z + 0.8 * up) * (0.3 * hem + 0.4 * ray);
          c += mix(uLamp, uPink, 0.45 * well) * uEmit * (0.5 + 0.7 * well) * on * see;
          c *= 1.0 - vAir; a *= 1.0 - 0.6 * vAir; c += hazeOf(-eye) * a * vAir;
        }
        gl_FragColor = vec4(c, 1.0);${OUT}gl_FragColor.a = a; }`,
    }, 'the Underbell\'s glass', 2); this.glass.frustumCulled = false;

    // --- how she looks in the water: her body again, upside down. Each corner is put on screen where its reflection goes, but at the depth
    // of the water's surface there, so the mud, the plants and whatever stands in the water cover it as they cover the water. (That depth is a hair
    // further off for what is further off, so her near arms still cover her far ones)
    const twin = new THREE.BufferGeometry(); for (const k of ['position', 'aWay', 'aSoft', 'normal']) twin.setAttribute(k, flesh.attributes[k]); twin.setIndex(far); twin.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1.1);
    this.twin = put(twin, {
      transparent: true, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `${HEAD}attribute vec4 aWay; attribute vec2 aSoft; ${PARTS} varying vec3 vOn; varying float vAir;
        ${SHARED}${MIRE}${HER}
        // where the way from the eye to q meets the water
        vec3 meets(vec3 q, float level) { return cameraPosition + (q - cameraPosition) * clamp((cameraPosition.y - level) / max(1e-4, cameraPosition.y - q.y), 0.0, 1.0); }
        void main() {
        float level = tide(0.8); vec3 p = moved(position, aWay.y, aSoft); vWay = aWay; vOwn = vec3(p.y - level, length(position.xz), aWay.y < -0.5 ? 0.0 : uArm[int(aWay.y + 0.5)].w * (1.0 - uArm[int(aWay.y + 0.5)].z)); vN = vec3(normal.x, -normal.y, normal.z);
        p.y = 2.0 * level - p.y;
        vec3 on = meets(p, level); float sway = max(0.0, level - p.y); p.x += sway * (0.035 * sin(on.z * 34.0 + uT * 1.3) + 0.02 * sin(on.z * 71.0 - uT * 2.1 + on.x * 20.0)); p.z += sway * 0.03 * sin(on.x * 31.0 - uT * 1.1);
        on = meets(p, level); vOn = on; vAt = p;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
        vec3 deeper = on + (on - cameraPosition) * 0.012 * clamp(distance(p, on) * 0.8, 0.0, 1.0); vec4 flat_ = projectionMatrix * viewMatrix * vec4(deeper, 1.0);
        ${'#include <logdepthbuf_vertex>'}
        gl_Position.z = flat_.z / flat_.w * gl_Position.w;
        }`,
      fragmentShader: `${PIXEL}${PARTS} varying vec3 vOn; varying float vAir;
        ${SHARED}${SKY}${MIRE}${HER}${LIGHT}${FLESH}
        void main() {
        #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
          gl_FragDepth = log2(1.0 + dot(vOn - cameraPosition, -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])) * (1.0 + 0.012 * clamp(distance(vAt, vOn) * 0.8, 0.0, 1.0))) * logDepthBufFC * 0.5;
        #endif
        if (vOwn.x < 0.0) discard;
        float s = vWay.x, who = vWay.y, bell = step(who, -0.5), tip = bell > 0.5 ? smoothstep(0.8, 1.0, s) : smoothstep(0.25, 1.0, s);
        vec3 eye = normalize(cameraPosition - vOn), n = normalize(vN);
        // broken up by the water, more the taller it stands
        float slip = texture2D(uNoise, vOn.xz * vec2(2.1, 5.0) + uT * vec2(0.03, 0.05)).g, whole = 1.0 - smoothstep(0.5, 0.64, slip + 0.12 * min(1.0, vOwn.x * 2.0));
        float show = clamp(0.4 + 0.95 * pow(1.0 - abs(eye.y), 2.0), 0.0, 0.95) * mix(0.5, 1.0, whole) * (1.0 - vAir);
        show *= 1.0 - 0.7 * clamp(mistAt(vOn, 0.0, texture2D(uGlowMap, onMap(vOn.xz)).a), 0.0, 1.0);
        vec3 col = flesh(0.4, smoothstep(0.5, 0.0, s), tip) * (mix(uUnder, uSky, 0.5 - n.y * 0.5) + uMoon * canopy(vOn.xz) * 0.8 * max(0.0, dot(vec3(n.x, -n.y, n.z), uMoonDir))) * clamp(0.25 + 1.4 * vOwn.x, 0.0, 1.0) * 0.55;
        col += uLamp * uEmit * (0.5 + 0.7 * uBreath.z) * (vWay.w * vWay.w * (0.7 + 0.9 * vOwn.z + 1.6 * rising(s)) + (bell > 0.5 ? 0.03 : 0.25 * rising(s)));
        gl_FragColor = vec4(col, 1.0);${OUT}gl_FragColor *= show; }`,
    }, 'the Underbell in the water', -1);

    // --- what the jelly and the bugs come up against: her dish, its rim as high as she ever lifts it (a jump clears it, no bug climbs it), and the
    // thick of her arms. The camera looks past it
    const wall = new THREE.LatheGeometry([[0, -0.1], [0.385, -0.1], [0.405, 0.02], [0.402, 0.085], [0.385, 0.085], [0.345, 0.05], [0.3, 0.038], [0.2, 0.038], [0.12, 0.065], [0.095, 0.13], [0.1, 0.28], [0.03, 0.52], [0, 0.53]].map(([x, y]) => new THREE.Vector2(x, y)), 40);
    const solid = new THREE.Mesh(wall, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
    this.solid = solid; solid.name = 'the Underbell\'s shape'; solid.position.y = y0; solid.userData.noCollide = true; root.add(solid); solids.push(solid);

    bus.on('land', ({ pos, drop }) => { const d = Math.hypot(pos.x, pos.z); if (d > 1 || pos.y > y0 + 0.4) return; U.uFelt.value.w = 0; U.uThud.value = Math.min(1.3, 0.45 + drop * 3) * smooth(1, 0.5, d); if (d < WIDE + 0.12) this.touch(Math.atan2(pos.z, pos.x), 1); });
  }

  // she is not lying here any more (or is again): her roots, and the light on the ground along them, stay
  away(on) { this.gone = on; this.body.visible = this.twin.visible = this.solid.visible = !on; this.glass.geometry.setDrawRange(0, on ? this.lamplight : Infinity); }

  // something has touched her rim, that way round it
  touch(a, hard) { this.uniforms.uFelt.value.x = a; this.uniforms.uFelt.value.y = 0; this.uniforms.uFelt.value.z = hard; this.quiet = 1.1; }

  update(dt, { P, speed, bugs, glow, camera }) {
    const { weave: W, t } = this.mire, U = this.uniforms, B = U.uBreath.value, F = U.uFelt.value;
    // far off, half the corners show the same shape
    const off = camera.position.distanceTo(U.uMid.value) > FAR ? 1 : 0; for (const g of this.shapes) g.index = g.userData.both[off];
    // her breath: `now` s into it, drawing in while the water by her falls (tide: sin(t / BREATH * TAU))
    const D = this.drink, now = D ? HOLD - D.s / IN : (((t / BREATH - 0.25) % 1) + 1) % 1 * BREATH, was = B.x;   // (drinking: the light comes in with the stream, D.s m from her)
    B.set(now, D ? 1 + 0.8 * D.k : (0.5 - 0.5 * Math.sin(t / BREATH * TAU)) * (1 + 0.8 * this.mire.sigh.deep), B.z + (this.heal - B.z) * Math.min(1, dt * 0.8));
    // the light on its way along her roots wakes what grows by them
    for (let i = 0; i < 4; i++) {
      const L = this.lines[i], k = Math.round((HOLD - now) * IN / STEP);
      if (k > 3 && k < L.x.length && Math.abs(k - this.mark[i]) > 3) { this.mark[i] = k; W.pulse(L.x[k], L.z[k], 0.3); }
    }
    const up = Math.round((now - SEND) * UP / STEP), G = this.lines[3];
    if (up > 3 && up < G.x.length && Math.abs(up - this.sent) > 3) { this.sent = up; W.pulse(G.x[up], G.z[up], 0.6); }
    if (this.gone) return;
    // sparks off her lamps as the light reaches them
    const loose = now > HOLD + 0.8 && now < HOLD + 1.9 ? 6 : 0;
    this.dribble += loose * dt;
    while (this.dribble > 1) { this.dribble--; const q = this.tips[Math.floor(Math.random() * this.tips.length)], A = U.uArm.value[q.who]; this.mire.spark(q.x + A.x, q.y, q.z + A.y, 0.006, 3); }
    if (was > now) W.pulse(0.5 * Math.cos(t), 0.5 * Math.sin(t), 0.7);

    // her rim, where the jelly comes up against it
    F.y += dt; F.w += dt; this.quiet -= dt;
    const d = Math.hypot(P.x, P.z);
    if (this.quiet <= 0 && d < WIDE + 0.055 && P.y < this.y + 0.16) { if (speed > 0.03 || F.y > 3) this.touch(Math.atan2(P.z, P.x), Math.min(1, 0.6 + speed)); }
    for (const A of this.arms) A.fear = 0;
    for (const e of bugs) if (!e.dead && !e.proxy && Math.abs(e.pos.x) < 1 && Math.abs(e.pos.z) < 1) for (const A of this.arms) A.fear = Math.max(A.fear, smooth(0.62, 0.3, Math.hypot(e.pos.x - A.x, e.pos.z - A.z)));
    for (let k = 0; k < ARMS; k++) this.reach(this.arms[k], U.uArm.value[k], dt, P);
    // the air about her takes a little of her light, so she can be seen from the far side of the bog
    const fill = 0.5 + 0.5 * B.y + 0.8 * Math.exp(-Math.max(0, now - HOLD - 0.6) * 1.2) * (now > HOLD + 0.6 ? 1 : 0);
    glow.hold(AURA.set(0, this.y + 0.3, 0), U.uLamp.value, 1.7, this.aura * fill * (0.3 + 0.7 * smooth(1, 3, camera.position.length())));
  }

  // an arm leans to the jelly and wakes, or away if it is right in among them; and folds where bugs are
  reach(A, out, dt, P) {
    const x = P.x - A.x, z = P.z - A.z, d = Math.hypot(x, z) || 1, near = smooth(0.95, 0.35, d), lean = 0.13 * near * (1 - 2 * smooth(0.14, 0.05, d)), stiff = 14, drag = 4.2;
    A.vx += ((x / d * lean - A.lx) * stiff - A.vx * drag) * dt; A.vz += ((z / d * lean - A.lz) * stiff - A.vz * drag) * dt; A.lx += A.vx * dt; A.lz += A.vz * dt;
    A.fold += (A.fear - A.fold) * Math.min(1, dt * (A.fear > A.fold ? 3.2 : 0.5)); A.wake += (near - A.wake) * Math.min(1, dt * (near > A.wake ? 2.6 : 0.8));
    out.set(A.lx, A.lz, A.fold, A.wake);
  }

  reset() {
    for (const A of this.arms) A.lx = A.lz = A.vx = A.vz = A.fold = A.wake = 0;
    this.uniforms.uFelt.value.set(0, 99, 0, 99); this.uniforms.uThud.value = 0; this.dribble = 0; this.drink = null; this.away(false);
  }
}
