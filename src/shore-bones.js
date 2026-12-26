// The Paleshore's dunes, and whose bones lie in them: something long and gentle that swam here while this was a sea. Its skull looks in toward the middle of the
// map, wide open, so the jelly can walk in at the mouth and its light comes out of the eyes; its ribs stand over open ground, with ways in where some are gone;
// over the loins the wind has heaped the salt up (shore-land.js `lying`), and beyond that the spine comes up again and the tail stands in the air.
//
// Under the ribs a slow light goes along the spine from where the jelly is, bone by bone, until it stands in the skull (`run`). A landing shakes the salt off
// them. When the river has woken this third of the map, weed on them greens, sprouts and small flowers come up all along them, and birds find perches there.
// Sandhoppers sit about on the dunes and spring away from a step, a bug or a moving ridge, all of a band in a fan (`warn`), and dig in; when it is quiet they come up again.
// Two bands of them live out on the open salt wherever the player goes, and move on ahead unseen (`follow`).
// The ridge is a Mole-eel: it goes about under the salt and keeps its distance. When the jelly has stopped, and nothing is there to fight, it puts its eyes up where it is and looks. Come near, it is gone.
//
// Drawing: 6 draws: the bones, what grows on them, the salt that blows, the Sandhoppers, the ridge, the eyes. Nothing from GONE off.
import * as THREE from 'three';
import { bus } from './events.js';
import { LOOK } from './look.js';
import { PLAY, rng, smooth } from './jungle-land.js';
import { past } from './shore-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { livingMesh, ring, stem } from './jungle-plants.js';
import { upload } from './batch.js';
import { CLEAR } from './mire-wood.js';
import { SALT } from './shore-salt.js';
import { SKY } from './shore-horizon.js';
import { suitShore } from './shore-plants.js';
import { GONE } from './shore-crystals.js';

const TAU = Math.PI * 2, { abs, cos, sin, min, max, hypot, sqrt } = Math;
const PACE = 0.34;                       // m/s: how fast the light goes along the spine
const CHEST = [0.42, 1.04];              // m along the spine from the middle of the skull: where the ribs are
const TRAIL = 24;                        // points the ridge is remembered at
const between = (r, a, b) => a + (b - a) * r(), ease = (rate, dt) => 1 - Math.exp(-rate * dt), toward = (a, b, k) => a + Math.atan2(sin(b - a), cos(b - a)) * k;

// --- shaping bone --------------------------------------------------------------------
// how far a point is from an ellipsoid; two of them run together (or, turned about, one cut out of the other) over k; from a rod
// (Math.hypot is ten times as slow as a root, and the skull asks for a million of them)
const away = (x, y, z) => sqrt(x * x + y * y + z * z);
const egg = (x, y, z, a, b, c) => { const X = x / a, Y = y / b, Z = z / c, p = away(X, Y, Z), q = away(X / a, Y / b, Z / c); return p * (p - 1) / (q || 1e-6); };
const melt = (a, b, k) => { const h = max(0, k - abs(a - b)) / k; return min(a, b) - h * h * k * 0.25; }, carve = (a, b, k) => -melt(-a, b, k);
const rod = (x, y, z, ax, ay, az, bx, by, bz, r) => { const u = bx - ax, v = by - ay, w = bz - az, t = max(0, min(1, ((x - ax) * u + (y - ay) * v + (z - az) * w) / (u * u + v * v + w * w))); return away(x - ax - u * t, y - ay - v * t, z - az - w * t) - r; };
// The skull, looking along +z, its middle at 0 and the ground at y = 0: below 0 inside the bone
function skull(x, y, z) {
  const X = abs(x), front = smooth(0.05, 0.27, z);
  let d = melt(egg(x, y - 0.15, z + 0.07, 0.17, 0.15, 0.195), egg(x, y - 0.1, z - 0.13, 0.138, 0.1, 0.19), 0.06);
  d = melt(d, egg(X - 0.098, y - 0.268, z - 0.03, 0.05, 0.024, 0.06), 0.04);                                      // the brows
  d = melt(d, egg(X - 0.118, y - 0.2, z - 0.066, 0.058, 0.066, 0.05), 0.025);                                       // the rims of the eyes
  d = carve(d, egg(X - 0.19, y - 0.205, z + 0.115, 0.052, 0.05, 0.08), 0.03);                                       // the temples
  d = melt(d, min(rod(X, y, z, 0.15, 0.1, 0.1, 0.186, 0.1, -0.03, 0.017), rod(X, y, z, 0.186, 0.1, -0.03, 0.155, 0.12, -0.19, 0.016)), 0.025);   // and the arches of the cheeks past them
  d = melt(d, rod(x, y, z, 0, 0.29, -0.03, 0, 0.255, -0.245, 0.01), 0.035); d = melt(d, egg(X - 0.06, y - 0.13, z + 0.25, 0.05, 0.05, 0.035), 0.03);
  const mouth = max((away(x / 0.103, (y - 0.035) / 0.128, 0) - 1) * 0.103, -0.05 - z), room = melt(egg(x, y - 0.07, z + 0.05, 0.13, 0.165, 0.175), mouth, 0.05);
  d = carve(d, room, 0.012); d = carve(d, rod(X, y, z, 0.142, 0.222, 0.13, 0.05, 0.15, -0.01, 0.042), 0.018);        // hollow, wide open in front, and the eyes go through into it
  d = carve(d, egg(X - 0.019, y - 0.192, z - 0.245, 0.0085, 0.04, 0.024), 0.01); d = carve(d, egg(x, y - 0.17, z + 0.27, 0.035, 0.035, 0.06), 0.02);
  d = carve(d, y - 0.075 * front + 0.05 * (1 - front) - 0.006 * sin(z * 90 + x * 20), 0.01);                      // the lip, higher to the front
  d = carve(d, away(x - 0.1, y - 0.3, z + 0.13) - 0.032 - 0.006 * sin(9 * Math.atan2(z + 0.13, y - 0.3)), 0.006);     // a hole worn through one side of it
  return d + 0.0022 * sin(x * 47 + 1) * sin(y * 53) * sin(z * 41 + 2) + 0.0012 * sin(x * 121 + y * 90) * sin(z * 113);
}
// a skin over a shape: a corner in every cell its surface goes through, in the middle of where it crosses the cell's edges
function skin(f, lo, hi, s) {
  const [nx, ny, nz] = lo.map((a, i) => Math.ceil((hi[i] - a) / s) + 1), V = new Float32Array(nx * ny * nz), own = new Int32Array(nx * ny * nz).fill(-1), at = [], ix = [], id = (i, j, k) => (k * ny + j) * nx + i, C = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, c >> 1 & 1, c >> 2]);
  // (four to a side at once: one look at their middle says whether the surface can be anywhere near)
  for (let k = 0; k < nz; k += 4) for (let j = 0; j < ny; j += 4) for (let i = 0; i < nx; i += 4) {
    const all = f(lo[0] + (i + 1.5) * s, lo[1] + (j + 1.5) * s, lo[2] + (k + 1.5) * s), far = abs(all) > 4.5 * s;
    for (let c = k; c < min(nz, k + 4); c++) for (let b = j; b < min(ny, j + 4); b++) for (let a = i; a < min(nx, i + 4); a++) V[id(a, b, c)] = far ? all : f(lo[0] + a * s, lo[1] + b * s, lo[2] + c * s);
  }
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let n = 0, x = 0, y = 0, z = 0;
    for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) { const p = C[a], q = C[a | b], v = V[id(i + p[0], j + p[1], k + p[2])], w = V[id(i + q[0], j + q[1], k + q[2])]; if ((v < 0) !== (w < 0)) { const t = v / (v - w); x += p[0] + (q[0] - p[0]) * t; y += p[1] + (q[1] - p[1]) * t; z += p[2] + (q[2] - p[2]) * t; n++; } }
    if (n) { own[id(i, j, k)] = at.length / 3; at.push(lo[0] + (i + x / n) * s, lo[1] + (j + y / n) * s, lo[2] + (k + z / n) * s); }
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = V[id(i, j, k)] < 0, quad = (a, b, c, d) => (v ? ix.push(a, b, c, a, c, d) : ix.push(a, c, b, a, d, c));
    if (v !== V[id(i + 1, j, k)] < 0) quad(own[id(i, j - 1, k - 1)], own[id(i, j, k - 1)], own[id(i, j, k)], own[id(i, j - 1, k)]);
    if (v !== V[id(i, j + 1, k)] < 0) quad(own[id(i - 1, j, k - 1)], own[id(i - 1, j, k)], own[id(i, j, k)], own[id(i, j, k - 1)]);
    if (v !== V[id(i, j, k + 1)] < 0) quad(own[id(i - 1, j - 1, k)], own[id(i, j - 1, k)], own[id(i, j, k)], own[id(i - 1, j, k)]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); g.computeVertexNormals();
  return { at, ix, normals: g.attributes.normal.array, look: (...p) => V[id(...p.map((q, i) => max(0, min([nx, ny, nz][i] - 1, Math.round((q - lo[i]) / s)))))] };      // (look: how far off the surface is, about)
}

// Everything that lies there, as one mesh, what is solid of it first. aBone: how far along the spine (m), how open to the sky it is, a number of its own, and:
// 0 and below: how long after its place on the spine the light reaches it (s); above: it is weed, and this far down it
function growBones(land, place, random) {
  const P = [], N = [], B = [], ix = [], R = (a, b) => between(random, a, b), { at } = land, L = place.line, far = [0]; for (let i = 1; i < L.length; i++) far.push(far[i - 1] + hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]));
  const long = far[far.length - 1], line = (s) => { s = max(0, min(long - 1e-4, s)); let i = 0; while (far[i + 1] < s) i++; const f = (s - far[i]) / (far[i + 1] - far[i]), a = L[max(0, i - 1)], b = L[i], c = L[i + 1], d = L[min(L.length - 1, i + 2)], q = 1 - f; let u = (c[0] - a[0]) * q + (d[0] - b[0]) * f, w = (c[1] - a[1]) * q + (d[1] - b[1]) * f; const l = hypot(u, w); u /= l; w /= l; return { x: b[0] * q + c[0] * f, z: b[1] * q + c[1] * f, u, w }; };   // u, w: which way it goes on, to the tail
  const ground = (s) => { let y = 0; for (let i = -2; i <= 2; i++) { const p = line(s + i * 0.04); y += (at(p.x, p.z) + at(p.x - p.w * 0.07, p.z + p.u * 0.07) + at(p.x + p.w * 0.07, p.z - p.u * 0.07)) / 15; } return y; };
  const HIGH = [[0.2, 0.15], [0.27, 0.165], [0.36, 0.235], [0.48, 0.335], [0.62, 0.395], [0.8, 0.385], [0.95, 0.3], [1.06, 0.16], [1.16, 0.015], [1.25, -0.04], [1.36, 0.03], [1.48, 0.055], [1.65, 0.035]], high = (s) => { let i = 0; while (i < HIGH.length - 2 && HIGH[i + 1][0] < s) i++; const [a, b] = [HIGH[i], HIGH[i + 1]], f = max(0, min(1, (s - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * f * f * (3 - 2 * f); };
  const spine = (s) => { const p = line(s); p.y = ground(s) + high(s); return p; }, foot = line(0), y0 = at(foot.x, foot.z) - 0.012;
  // a round bone along points [x, y, z, how thick]; wide: the way it is broad, and how much thinner it is the other way; meta(t, i): its aBone
  const bone = (pts, sides, wide, thin, meta) => {
    const from = P.length / 3, n = pts.length, T = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Vector3();
    pts.forEach(([x, y, z, r], i) => {
      const a = pts[max(0, i - 1)], b = pts[min(n - 1, i + 1)], m = meta(i / (n - 1), i); T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); W.set(...wide).addScaledVector(T, -T.dot(Q.set(...wide))).normalize(); Q.crossVectors(T, W);
      const slope = ((a[3] - b[3]) / (hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1)) * 0.8;
      for (let j = 0; j < sides; j++) { const c = cos(j / sides * TAU), s = sin(j / sides * TAU), nx = W.x * c * thin + Q.x * s + T.x * slope, ny = W.y * c * thin + Q.y * s + T.y * slope, nz = W.z * c * thin + Q.z * s + T.z * slope, l = hypot(nx, ny, nz); P.push(x + (W.x * c + Q.x * s * thin) * r, y + (W.y * c + Q.y * s * thin) * r, z + (W.z * c + Q.z * s * thin) * r); N.push(nx / l, ny / l, nz / l); B.push(...m); }
    });
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = from + i * sides + j, b = from + i * sides + (j + 1) % sides; ix.push(a, b, a + sides, b, b + sides, a + sides); }
  };
  const seats = [], drips = [], shadows = [], roots = [], feet = [];

  // the skull
  { const { at: V, ix: I, normals, look } = skin(skull, [-0.24, -0.04, -0.3], [0.24, 0.32, 0.34], 0.017), u = -foot.u, w = -foot.w, to = (x, y, z) => [foot.x + u * z + w * x, y0 + 0.012 + y - z * 0.025, foot.z + w * z - u * x];      // (it lies with its nose a little down)
    for (let i = 0; i < V.length; i += 3) {
      const [x, y, z] = V.slice(i, i + 3), a = normals[i], b = normals[i + 1], c = normals[i + 2];
      const open = max(0, min(1, 0.5 * look(x + a * 0.03, y + b * 0.03, z + c * 0.03) / 0.03 + 0.5 * look(x + a * 0.09, y + b * 0.09, z + c * 0.09) / 0.09)) * (away(x / 0.135, (y - 0.06) / 0.175, (z + 0.05) / 0.2) < 1.02 ? 0.35 : 1);
      P.push(...to(x, y, z)); N.push(u * c + w * a, b, w * c - u * a); B.push(0, open, 0.37, open < 0.4 ? 0 : -0.5);
    }
    ix.push(...I);
    for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {      // what teeth it had: a few worn pegs along its lip, and four small ones in front
      const front = i > 4, t = front ? 0.275 : 0.065 + 0.038 * i, out = 0.138 * sqrt(1 - ((t - 0.13) / 0.19) ** 2), x = side * (front ? 0.022 + 0.036 * (i - 5) : (0.101 + out) / 2), lip = front ? 0.035 + 0.128 * sqrt(1 - (x / 0.103) ** 2) : 0.075 * smooth(0.05, 0.27, t) - 0.05 * (1 - smooth(0.05, 0.27, t)), l = (front ? 0.02 : 0.05) * R(0.75, 1.1), r = front ? 0.0085 : 0.0115, own = random();
      if (side * i !== 3) bone([[0.03, 0.8], [0, 1], [-l * 0.7, 0.75], [-l, 0.35]].map(([y, w], k) => [...to(x, lip + y, t + 0.003 * k), r * w]), 6, [u, 0, w], 0.8, () => [0, 0.9, own, -0.5]);
    }
    const top = (x, z) => { let y = 0.33; while (y > 0 && skull(x, y, z) > 0) y -= 0.004; return to(x, y, z); };
    for (const [x, z] of [[0.1, 0.06], [0, -0.12], [-0.02, 0.24]]) seats.push(top(x, z)); for (const [x, z] of [[-0.11, 0.02], [0.03, 0.05], [-0.06, -0.1], [0.05, -0.18], [-0.05, 0.17], [0.12, -0.02], [0.02, 0.26]]) roots.push(top(x, z)); for (let i = 0; i < 9; i++) drips.push(top(R(-0.13, 0.13), R(-0.2, 0.28)));
    shadows.push([[foot.x - u * 0.2, y0 + 0.2, foot.z - w * 0.2, 0.15], [foot.x + u * 0.26, y0 + 0.14, foot.z + w * 0.26, 0.12]]);
  }
  // the ribs, a pair to each bone of the chest: some have gone, and one has broken short, so there are ways in from both sides
  const joints = []; { let s = 0.285; while (s < 1.62) { const chest = s > CHEST[0] - 0.01 && s < CHEST[1]; joints.push(s); s += chest ? 0.094 : s < CHEST[0] ? 0.05 : s < 1.3 ? 0.07 : 0.05; } }
  const ribs = joints.filter((s) => s > CHEST[0] - 0.01 && s < CHEST[1] + 0.07);
  ribs.forEach((s, i) => { for (const side of [-1, 1]) {
    if (i === (side > 0 ? 2 : 4)) continue;
    const p = spine(s), f = i / (ribs.length - 1), big = sin(Math.PI * (0.2 + 0.68 * f)) ** 0.8, wide = 0.262 * big * R(0.94, 1.06), back = R(0.02, 0.05) + 0.05 * f, own = random(), stop = i === (side > 0 ? 5 : 1) ? 0.47 : 1, turn = 0.74 * Math.PI, X = p.w * side, Z = -p.u * side;
    const fx = p.x + X * wide * 0.74 + p.u * back, fz = p.z + Z * wide * 0.74 + p.w * back, low = at(fx, fz) - 0.05, pts = [], n = 13;
    for (let k = 0; k <= n; k++) { const t = k / n * stop, a = t * turn, h = (cos(a) - cos(turn)) / (1 - cos(turn)), o = sin(a) * wide + 0.02 * (1 - t); pts.push([p.x + X * o + p.u * back * t * t + p.u * 0.012 * sin(t * 5 + own * 9), low + (p.y - 0.004 - low) * h + 0.03 * sin(Math.PI * min(1, t * 2.2)) * (t < 0.45 ? 1 : 0), p.z + Z * o + p.w * back * t * t, (0.0165 + 0.004 * sin(a)) * (0.72 + 0.28 * big) * (t < 0.06 ? 0.75 : 1) * (1 - 0.3 * t * t) * (stop < 1 && k === n ? 0.35 : 1)]); }
    bone(pts, 7, [p.u, 0, p.w], 0.62, (t) => [s, 1, own, -(0.12 + 0.9 * t * stop)]);
    const o = pts[3]; seats.push([o[0], o[1] + 0.011, o[2]]); if (random() < 0.8) roots.push([pts[2][0], pts[2][1] + 0.008, pts[2][2]]); for (const k of [2, 4, 6]) drips.push([pts[k][0], pts[k][1] - 0.012, pts[k][2]]); if (stop === 1) feet.push([fx, fz]) && roots.push([fx + X * 0.03, at(fx + X * 0.03, fz + Z * 0.03), fz + Z * 0.03], [fx + p.u * 0.03, at(fx + p.u * 0.03, fz + p.w * 0.03), fz + p.w * 0.03]);
    shadows.push(pts.filter((_, k) => k % 2 === 0));
  } });
  // the spine: each a drum with a fin along its back and a wing to either side
  joints.forEach((s, i) => {
    const p = spine(s), q = spine(s + 0.02), own = random(), big = s < CHEST[0] ? 0.62 + 0.38 * smooth(0.27, CHEST[0], s) : 1 - 0.68 * smooth(CHEST[1] - 0.05, 1.62, s), r = 0.033 * big, l = (joints[i + 1] ?? s + 0.05) - s, rise = (q.y - p.y) / 0.02, len = hypot(1, rise), T = [p.u / len, rise / len, p.w / len], U = [-p.u * rise / len, 1 / len, -p.w * rise / len], roll = R(-0.1, 0.1), S = [p.w + U[0] * roll, U[1] * roll, -p.u + U[2] * roll], meta = (delay) => () => [s, 0.85, own, -delay];
    const on = (t, u, w, thick) => [p.x + T[0] * t + U[0] * u + S[0] * w, p.y + T[1] * t + U[1] * u + S[1] * w, p.z + T[2] * t + U[2] * u + S[2] * w, thick], h = l * 0.43;
    bone([on(-h - 0.004, 0, 0, r * 0.5), on(-h, 0, 0, r), on(-h * 0.5, 0, 0, r * 0.8), on(h * 0.5, 0, 0, r * 0.8), on(h, 0, 0, r), on(h + 0.004, 0, 0, r * 0.5)], 8, U, 1, meta(0));
    const fin = r * (s < CHEST[0] ? 1.5 : s < CHEST[1] ? 2.9 : 2.3) * R(0.85, 1.12); bone([on(0, r * 0.4, 0, r * 0.95), on(h * 0.35, r * 0.5 + fin * 0.4, 0, r * 0.62), on(h * 0.9, r * 0.5 + fin * 0.85, 0, r * 0.5), on(h * 1.15, r * 0.5 + fin, 0, r * 0.4), on(h * 1.3, r * 0.5 + fin * 1.09, 0, r * 0.12)], 6, T, 0.26, meta(0.1));
    for (const side of [-1, 1]) bone([on(0, r * 0.25, side * r * 0.5, r * 0.5), on(h * 0.2, r * 0.2, side * r * 1.5, r * 0.36), on(h * 0.5, 0, side * r * 2.35, r * 0.24), on(h * 0.55, -r * 0.03, side * r * 2.5, r * 0.08)], 5, T, 0.5, meta(0.1));
    if (i % 2) roots.push([p.x + T[0] * h * 0.6 + U[0] * r * 0.8, p.y + r * 0.85, p.z + T[2] * h * 0.6 + U[2] * r * 0.8]); if (s > 1.3) roots.push([p.x + p.w * 0.05, at(p.x + p.w * 0.05, p.z - p.u * 0.05), p.z - p.u * 0.05]);
    if (i % 3 === 0 && s > CHEST[0]) seats.push([p.x + U[0] * (r + fin) + T[0] * h * 0.85, p.y + r * 0.6 + fin, p.z + U[2] * (r + fin) + T[2] * h * 0.85]); if (i % 2) drips.push([p.x, p.y, p.z]);
  });
  shadows.push(...feet.map(([x, z]) => [[x - 0.012, at(x, z), z, 0.038], [x + 0.012, at(x, z), z, 0.038]])); shadows.push(joints.filter((s) => s < 1.15).map((s) => { const p = spine(s); return [p.x, p.y + 0.02, p.z, 0.034]; }));
  const solid = ix.length;
  // the wind has heaped a little salt up against every foot
  for (const [x, z] of feet) { const own = random(), y = at(x, z), a = R(0, TAU), e = 0.008; bone([[-0.02, 0.085], [0.001, 0.055], [0.008, 0.033], [0.012, 0.013]].map(([h, r], i) => [x + cos(a) * e * i, y + h, z + sin(a) * e * i, r]), 9, [cos(a), 0, sin(a)], 0.8, () => [9, 0.9, own, 0]); }
  // the tail: long thin bones out of one root, standing on edge, the middle ones the shortest
  { const s = 1.6, p = spine(s), y = p.y, n = 11; for (let i = 0; i < n; i++) {
    const f = i / (n - 1), a = 0.2 + 2.25 * f, l = (0.2 + 0.15 * abs(2 * f - 1) ** 1.4) * R(0.92, 1.06) * (i === 7 ? 0.55 : 1), own = random(), aside = R(-0.02, 0.02) + 0.03 * sin(f * 5), c = cos(a) * 0.95, h = sin(a), pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6, b = l * t, bend = 0.05 * t * t * (f - 0.4) * 2; pts.push([p.x + p.u * (0.02 + c * b - bend * h) + p.w * aside * t * t, y - 0.012 + h * b + 0.02 * t * sin(f * 9), p.z + p.w * (0.02 + c * b - bend * h) - p.u * aside * t * t, (0.0095 - 0.0062 * t) * (k === 6 ? 0.4 : 1) * (k % 2 ? 1.12 : 0.95)]); }
    bone(pts, 5, [p.u, 0, p.w], 0.75, (t) => [s, 1, own, -(0.2 + t * 0.9)]); if (i % 3 === 1) seats.push([pts[6][0], pts[6][1] + 0.004, pts[6][2]]); shadows.push(pts); if (i % 2) roots.push([pts[2][0], pts[2][1], pts[2][2]]);
  } for (let i = 0; i < 6; i++) { const a = R(0, TAU), o = R(0.04, 0.12), x = p.x + cos(a) * o, z = p.z + sin(a) * o; roots.push([x, at(x, z), z]); } }
  // one flipper, flung out over the salt on the side that is seen from the middle, half sunk in it
  { const p = line(0.56), side = -p.w * cos(place.a) + p.u * sin(place.a) < 0 ? 1 : -1, a0 = Math.atan2(-p.u * side, p.w * side) + 0.25 * side, up = (x, z, r) => at(x, z) + r * 0.8;
    const lay = (x, z, a, l, r, own) => { const pts = [[0, 0.5], [0.05, 1.15], [0.3, 0.72], [0.7, 0.7], [0.95, 1.05], [1, 0.45]].map(([t, w]) => { const X = x + cos(a) * l * t, Z = z + sin(a) * l * t; return [X, up(X, Z, r), Z, r * w]; }); bone(pts, 6, [-sin(a), 0, cos(a)], 0.7, () => [0.56, 0.9, own, -1.2 - own]); return [x + cos(a) * l, z + sin(a) * l]; };
    let x = p.x + cos(a0) * 0.235, z = p.z + sin(a0) * 0.235; [x, z] = lay(x, z, a0, 0.12, 0.026, 0.3); for (const k of [-1, 1]) lay(x - sin(a0) * k * 0.013, z + cos(a0) * k * 0.013, a0 + 0.1 * k, 0.085, 0.016, 0.5 + 0.2 * k); x += cos(a0) * 0.092; z += sin(a0) * 0.092;
    for (let f = 0; f < 5; f++) { let a = a0 + (f - 2) * 0.17, X = x - sin(a0) * (f - 2) * 0.017, Z = z + cos(a0) * (f - 2) * 0.017; for (let k = 0, n = [3, 5, 5, 4, 3][f]; k < n; k++) { const l = 0.04 * (1 - 0.13 * k) * R(0.9, 1.1); if (k !== 3 || f !== 2) [X, Z] = lay(X, Z, a, l, 0.011 * (1 - 0.12 * k), random()); else { X += cos(a) * l; Z += sin(a) * l; } X += cos(a) * 0.005; Z += sin(a) * 0.005; a += 0.05 * side + R(-0.06, 0.06); if (k === 2 && f % 2) roots.push([X, at(X, Z), Z]); } }
    // and two ribs that came down, lying about
    for (const [s, o, turn] of [[0.72, 0.36, 0.5], [0.95, -0.34, -0.7]]) { const q = line(s), X = q.x + q.w * side * o, Z = q.z - q.u * side * o, a = Math.atan2(q.w, q.u) + turn, own = random(); bone(Array.from({ length: 10 }, (_, i) => { const t = i / 9, b = (t - 0.5) * 0.3, c = 0.07 * (1 - (2 * t - 1) ** 2), xx = X + cos(a) * b - sin(a) * c, zz = Z + sin(a) * b + cos(a) * c; return [xx, at(xx, zz) + 0.004 - 0.02 * t, zz, 0.013 * (i === 0 || i === 9 ? 0.4 : 1)]; }), 6, [-sin(a), 0, cos(a)], 0.65, () => [s, 0.9, own, -2]); }
    // half of its jaw, by the head
    const J = [foot.x + foot.w * 0.27 * -side, foot.z - foot.u * 0.27 * -side], a = Math.atan2(-foot.w, -foot.u) - 0.16 * side; bone(Array.from({ length: 11 }, (_, i) => { const t = i / 10, b = (t - 0.35) * 0.42, c = -0.07 * side * t * t * -1, xx = J[0] + cos(a) * b - sin(a) * c, zz = J[1] + sin(a) * b + cos(a) * c; return [xx, at(xx, zz) + 0.012 + 0.03 * (1 - t) ** 3 - 0.012 * t, zz, (0.021 - 0.006 * t) * (i === 0 || i === 10 ? 0.4 : 1)]; }), 7, [0, 1, 0], 0.62, () => [0.05, 0.9, 0.6, -1]);
  }
  // rags of weed, dry, where the tide left them: down from the ribs, over the brow
  const rag = ([x, y, z], u, w, l, broad) => { const from = P.length / 3, own = random(), n = 6, low = at(x, z) + 0.012; l = min(l, y - low); if (l < 0.03) return; for (let k = 0; k <= n; k++) { const t = k / n, b = broad * (0.7 + 0.5 * sin(t * 6 + own * 9)) * (1 - 0.75 * t ** 3) / 2, e = 0.012 * sin(t * 7 + own * 20), h = y - l * t; for (const s of [-1, 1]) { P.push(x + u * b * s - w * e, h + s * b * 0.3, z + w * b * s + u * e); N.push(-w, 0.15, u); B.push(0, s * 0.5 + 0.5, own, 0.02 + t); } if (k) { const a = from + k * 2; ix.push(a - 2, a - 1, a, a - 1, a + 1, a); } } };
  for (let i = 0; i < 26; i++) { const s = ribs[(random() * ribs.length) | 0], c = drips[9 + ((random() * (drips.length - 9)) | 0)], p = line(s); if (c[1] - at(c[0], c[2]) > 0.09) for (let k = 0; k < 2; k++) rag([c[0] + R(-0.006, 0.006), c[1] + 0.02, c[2] + R(-0.006, 0.006)], p.u, p.w, R(0.05, 0.19), R(0.009, 0.02)); }

  const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(P, 3)); g.setAttribute('normal', f(N, 3)); g.setAttribute('aBone', f(B, 4)); g.setIndex(ix); g.computeBoundingSphere();
  const hard = new THREE.BufferGeometry(); hard.setAttribute('position', g.attributes.position); hard.setIndex(ix.slice(0, solid));
  const under = joints.filter((s) => s > 0.24 && s < CHEST[1] + 0.05).map((s) => ({ s, ...line(s) }));
  return { geometry: g, hard, seats: seats.filter(([x, , z]) => max(abs(x), abs(z)) < PLAY).map(([x, y, z]) => ({ x, y, z })), drips, shadows, roots, under, line, foot, y0 };
}

const VERTEX = /* glsl */`
${SHARED}
${SALT}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aBone;              // growBones
uniform vec4 uRun;                 // the light along the spine: where on it it began, when, how bright
varying vec3 vAt, vN; varying vec4 vBone; varying vec2 vRun;
void main() {
  vec3 p = position; float weed = max(0.0, aBone.w);
  if (weed > 0.0) { float gust = wind(p.xz), t = uT * (1.3 + aBone.z) + aBone.z * 40.0; p.xz += weed * weed * (uWind.xy * (0.004 * uWind.z + 0.03 * gust) + (0.004 + 0.007 * gust) * vec2(sin(t), cos(t * 0.83))); vec2 off = p.xz - uJ.xz; float near = smoothstep(0.13, 0.04, length(off)) * smoothstep(0.25, 0.1, abs(p.y - uJ.y - 0.06)); p.xz += off / (length(off) + 0.01) * near * 0.05 * weed; }
  float along = uRun.x - aBone.x, since = uT - uRun.y - abs(along) / ${PACE.toFixed(2)} - max(0.0, -aBone.w);
  vRun = vec2(uRun.z * (along < -0.06 ? 0.4 : 1.0) * smoothstep(0.0, 0.3, since) * exp(-max(0.0, since) * (aBone.x < 0.01 ? 0.3 : 0.95)), awakeAt(p.xz)); vAt = p; vN = normal; vBone = aBone;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const NEAR = (GONE - 0.5).toFixed(2), FADE = /* glsl */`if (far > ${NEAR}) { ivec2 c = ivec2(gl_FragCoord.xy) & 1; if ((far - ${NEAR}) * 2.0 > (float(c.x ^ c.y) * 2.0 + float(c.y) + 0.5) * 0.25) discard; }`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform sampler2D uLand;
uniform vec3 uSaltA, uSaltB, uBone, uBoneOld, uStain, uWeedDry, uWeedWet; uniform float uBoneLight;
varying vec3 vAt, vN; varying vec4 vBone; varying vec2 vRun;
void main() {
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vAt; float far = length(eye); vec3 v = eye / far, n = normalize(vN); ${CLEAR} ${FADE}
  bool weed = vBone.w > 0.0; if (weed && !gl_FrontFacing) n = -n;
  vec4 a = texture2D(uNoise, vAt.xz * 0.9 + vAt.y * vec2(0.7, 1.1)), b = texture2D(uNoise, vAt.xz * vec2(5.0, 4.0) + vAt.y * vec2(3.1, 6.3)), run = texture2D(uNoise, vec2((vAt.x + vAt.z) * 2.6 + vBone.z * 3.0, vAt.y * 0.7));
  float ground = vAt.y - texture2D(uLand, onMap(vAt.xz)).r, open = weed ? 1.0 : clamp(vBone.y, 0.0, 1.0), crack = 0.0; vec3 col;
  if (weed) col = mix(uWeedDry, uWeedWet, vRun.y) * (0.55 + 0.9 * b.g) * (0.75 + 0.5 * vBone.z);
  else {
    n = normalize(n + (b.rgb - 0.5) * 0.5 * smoothstep(1.4, 0.4, far));
    // old bone: pale where the wind has had it, browner in its hollows and low down; minerals have run down it; and it is pitted and cracked with age
    col = mix(uBoneOld, uBone, clamp(0.15 + 0.9 * a.g * open + 0.35 * smoothstep(0.0, 0.25, ground), 0.0, 1.0)) * (0.72 + 0.56 * b.g);
    col = mix(col, uStain * (0.6 + 0.8 * b.r), 0.6 * smoothstep(0.52, 0.72, run.r) * (0.4 + 0.6 * a.b) * (1.0 - 0.6 * max(0.0, n.y)));
    col *= 1.0 - 0.45 * smoothstep(0.62, 0.74, b.b) * smoothstep(1.6, 0.6, far); crack = abs(texture2D(uNoise, vec2(vAt.x + vAt.z, vAt.y * 0.4) * 1.9 + vBone.z).g - 0.5); crack = smoothstep(0.02, 0.004, crack) * smoothstep(0.35, 0.6, a.r); col *= 1.0 - 0.5 * crack * smoothstep(1.5, 0.5, far);
    // and salt lies on it: a drift against its foot, a dusting along its back
    float salt = max(max(smoothstep(0.035, 0.0, ground + 0.02 * (b.g - 0.5)), step(8.0, vBone.x)), smoothstep(0.55, 0.95, n.y + 0.5 * (a.r - 0.5)) * 0.55 * open); col = mix(col, mix(uSaltA, uSaltB, (vBone.x > 8.0 ? 0.1 : 0.5) + 0.5 * b.g), salt);
  }
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float dj = dot(j, j), glow = uJellyLight * 1.25 / (dj + uJellySoft.x), jn = dot(n, j / sqrt(dj + 1e-6)), shut = mix(0.22, 1.0, open);
  vec3 light = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * shut + uMoon * (max(0.0, dot(n, uMoonDir)) + (weed ? 0.5 * max(0.0, -dot(n, uMoonDir)) : 0.0)) * shut + uJellyColor * glow * mix(uJellySoft.y, 1.0, max(0.0, jn));
  col *= light * mix(0.5, 1.0, smoothstep(-0.005, 0.03, ground));
  float turned = 1.0 - max(0.0, dot(n, v)); col += (uMoonGlow * 0.06 * pow(max(0.0, dot(-v, uMoonDir)), 3.0) + hazeOf(-v) * 0.2) * turned * turned * turned * open;      // (against the moon its edges light up)
  // the light that goes along it: out of its cracks and hollows; in the skull it stays a while, and there it is within (so broad a bone, lit all over, would lose its face)
  if (!weed) { float hollow = 1.0 - open, pits = smoothstep(0.45, 0.7, b.b); col += uJellyColor * vRun.x * uBoneLight * (vBone.x < 0.01 ? 0.02 + 0.1 * turned * turned + 0.85 * hollow * hollow + 0.7 * crack + 0.06 * pits : 0.22 + 0.5 * turned * turned + 0.9 * hollow + 0.35 * pits + 0.4 * crack); }
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// --- the salt that blows ---------------------------------------------------------------
// Each a soft streak. One kind lifts off a dune's crest and comes down in its lee, over and over; the other hangs on a bone and falls when it is shaken
const BLOWN = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aHome;              // where it starts, a number of its own (over 1: it falls off a bone)
uniform sampler2D uLand; uniform float uShaken;
varying vec4 vUv_; varying vec3 vAt;
void main() {
  float own = fract(aHome.w), t; vec3 p = aHome.xyz, wide, tall; vec2 way = normalize(uWind.xy + 1e-4); vec3 eye = normalize(cameraPosition - p);
  if (aHome.w < 1.0) {
    t = fract(uT * (0.2 + 0.12 * own) + own * 17.0); float gust = 0.35 + 0.65 * wind(p.xz), x = 0.34 * t * (0.8 + 0.6 * own); p.xz += way * x + vec2(-way.y, way.x) * 0.05 * (own - 0.5) * t; float y = texture2D(uLand, onMap(p.xz)).r;
    p.y = max(y + 0.006, aHome.y + 0.03 * t - 0.45 * x * x * 2.0); wide = vec3(way.x, -0.35 * t, way.y) * 0.11 * (0.6 + 0.8 * own); tall = vec3(0.0, 0.016 + 0.03 * t, 0.0); vUv_.w = smoothstep(0.0, 0.18, t) * smoothstep(1.0, 0.45, t) * gust * 0.5;
  } else {
    t = max(0.0, uT - uShaken - own * 0.5 - distance(p.xz, uJ.xz) * 0.25); float y = texture2D(uLand, onMap(p.xz)).r, fall = min(1.4 * t * t, max(0.0, p.y - y)); p.y -= fall; p.xz += way * 0.05 * t; float down = step(p.y, y + 0.002);
    wide = normalize(cross(eye, vec3(0.0, 1.0, 0.0))) * (0.011 + 0.02 * own + 0.03 * down * min(1.0, t)); tall = vec3(0.0, 0.03 + 0.07 * min(1.0, t * 2.0) * (1.0 - down), 0.0); vUv_.w = smoothstep(0.0, 0.08, t) * smoothstep(1.7, 0.6, t) * 0.75;
  }
  vUv_.xy = position.xy; vUv_.z = own; vAt = p + wide * position.x + tall * position.y; vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = vUv_.w < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const DUST = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform vec3 uSaltB;
varying vec4 vUv_; varying vec3 vAt;
void main() {
  #include <logdepthbuf_fragment>
  vec4 g = texture2D(uNoise, vUv_.xy * vec2(0.3, 0.24) + vUv_.z * 7.0 - vec2(uT * 0.12, 0.0)); float a = vUv_.w * smoothstep(1.0, 0.1, length(vUv_.xy)) * smoothstep(0.32, 0.72, g.r * 0.6 + g.b * 0.5); if (a < 0.01) discard;
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt, eye = cameraPosition - vAt; float far = length(eye);
  gl_FragColor = vec4(mix(uSaltB * 1.25 * (mix(uUnder, uSky, 0.75) * uNight + uMoon * 0.45 + uJellyColor * uJellyLight / (dot(j, j) + uJellySoft.x)), hazeOf(-eye), hazeAt(far)), a * smoothstep(0.12, 0.3, far) * smoothstep(${GONE.toFixed(2)}, ${NEAR}, far));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// --- the ridge of what digs ------------------------------------------------------------
const RIDGE = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uLand; uniform vec3 uTrail[${TRAIL}];     // where it has been, the head first, and how high the salt still stands there
varying vec3 vAt, vN; varying float vEdge;
void main() {
  int i = int(position.x + 0.5); vec3 c = uTrail[i], a = uTrail[max(0, i - 1)], b = uTrail[min(${TRAIL - 1}, i + 1)]; vec2 way = normalize(a.xy - b.xy + 1e-5), side = vec2(-way.y, way.x);
  float v = position.y, w = 0.036 * (0.5 + 0.5 * c.z), up = 1.0 - v * v; vec2 p = c.xy + side * v * w; float rough = texture2D(uNoise, p * 2.3).g; p += side * (rough - 0.5) * 0.02;
  vAt = vec3(p.x, texture2D(uLand, onMap(p)).r + c.z * (0.024 * up * up * (0.7 + 0.6 * rough) - 0.003 * exp(-pow(abs(v) - 0.9, 2.0) * 30.0)) + 0.0012, p.y); vN = normalize(vec3(side.x * v * up * 2.6 * c.z, 1.0, side.y * v * up * 2.6 * c.z)); vEdge = up * c.z;
  vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const TURNED = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform vec3 uSaltA, uSaltB;
varying vec3 vAt, vN; varying float vEdge;
void main() {
  #include <logdepthbuf_fragment>
  vec4 b = texture2D(uNoise, vAt.xz * 7.0), g = texture2D(uNoise, vAt.xz * 19.0); vec3 n = normalize(vN + vec3(b.r - 0.5, 0.0, b.b - 0.5) * 1.1), eye = cameraPosition - vAt, j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float dj = dot(j, j), far = length(eye);
  vec3 col = mix(uSaltA, uSaltB, 0.35 + 0.7 * b.g) * (0.7 + 0.6 * g.g) * (mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight + uMoon * max(0.0, dot(n, uMoonDir)) + uJellyColor * uJellyLight * 1.25 / (dj + uJellySoft.x) * mix(uJellySoft.y, 1.0, max(0.0, dot(n, j / sqrt(dj + 1e-6)))));
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), smoothstep(0.03, 0.4, vEdge + 0.25 * (g.g - 0.5)) * smoothstep(${GONE.toFixed(2)}, ${NEAR}, far));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// --- who lives there -------------------------------------------------------------------
// A Sandhopper: a round soft thing with a pointed nose, two great hind legs folded under it, and a tail with a tuft. Two poses: crouched, and flung out straight
function sandhopper(S) {
  S.sheet(6, 8, (u, v, k) => { const a = v * TAU, w = (k ? 0.0062 : 0.0078) * Math.sin(Math.PI * min(1, 0.03 + 0.95 * u ** 0.85)) ** 0.62 * (u > 0.75 ? 1 - 1.6 * (u - 0.75) : 1); return [cos(a) * w, (k ? 0.009 : 0.0076) + sin(a) * w * 0.94, (u - 0.46) * (k ? 0.025 : 0.02)]; }, () => [0.1, 1, 0]);
  for (const side of [-1, 1]) {
    S.sheet(4, 3, (u, v, k) => { const a = v * TAU, r = 0.0021 * (1 - 0.6 * u) * (u > 0.98 ? 0.3 : 1), x = side * (0.0055 + 0.0022 * sin(u * 3)); return k ? [x + cos(a) * r, 0.007 - 0.004 * u + sin(a) * r, -0.004 - 0.021 * u] : [x + cos(a) * r, 0.0016 + 0.0062 * max(0, 1 - 2 * u) + sin(a) * r, -0.004 - 0.006 * sin(u * 3.1) + 0.011 * u]; }, () => [0.1, 1, 0]);
    S.sheet(2, 2, (u, v, k) => { const w = (v - 0.5) * 0.0056 * sin(Math.PI * (0.15 + 0.8 * u)); return [side * (0.0032 + 0.0035 * u) + w * 0.8, 0.0128 + (k ? 0.003 : 0.0085) * u, 0.0045 - (k ? 0.0085 : 0.0025) * u + w * 0.5 * side]; }, () => [0.1, 1, 0]);
    S.sheet(3, 5, (u, v) => { const a = v * TAU, h = u * Math.PI, r = 0.0015 * sin(h); return [side * (0.0044 + 0.0006) + cos(a) * r, 0.0101 - 0.0015 * cos(h), 0.0068 + sin(a) * r]; }, () => [0.1, 0, 0]);
  }
  S.sheet([0, 0.35, 0.68, 0.84, 1], 3, (u, v, k) => { const a = v * TAU, r = u < 0.7 ? 0.0007 : 0.0024 * sin((u - 0.66) / 0.34 * 3) + 0.0003; return [cos(a) * r + (k ? 0 : 0.004 * sin(u * 3)), (k ? 0.009 - 0.002 * u : 0.0045 + 0.007 * u * u) + sin(a) * r, -0.009 - 0.024 * u * (k ? 1 : 0.75)]; }, (u) => [0.1, u > 0.68 ? 1 : 0, 0]);
}
// The Mole-eel, as much of it as is ever seen: a brow, and two eyes on stalks. Two poses: under the salt, and up
function moleEel(S) {
  const up = (k) => (k ? 0 : -0.05);
  S.sheet(6, 10, (u, v, k) => { const a = v * TAU, r = 0.021 * cos(u * 1.5) ** 0.7; return [cos(a) * r, up(k) + 0.012 * sin(u * 1.57) - 0.002, sin(a) * r * 1.25]; }, () => [0.1, 1, 0]);
  for (const side of [-1, 1]) {
    S.sheet(5, 7, (u, v, k) => { const a = v * TAU, r = 0.0052 - 0.0018 * u; return [side * (0.0085 + 0.005 * u) + cos(a) * r, up(k) + 0.004 + 0.027 * u, sin(a) * r + 0.004 * u]; }, () => [0.1, 1, 0]);
    S.sheet(6, 10, (u, v, k) => { const a = v * TAU, h = u * Math.PI, r = 0.0086 * sin(h); return [side * 0.0145 + cos(a) * r, up(k) + 0.037 - 0.0086 * cos(h), 0.0045 + sin(a) * r]; }, () => [0.1, 1, 0]);
    S.sheet(4, 9, (u, v, k) => { const a = v * TAU, r = 0.0068 * u, y = sin(a) * r, x = cos(a) * r; return [side * 0.0145 + x, up(k) + 0.0385 + y, 0.0048 + sqrt(max(0, 0.0091 ** 2 - r * r))]; }, (u) => [0.1, 0, u < 0.55 ? 0 : 0.8]);
  }
}
// What comes up on the bones: three round leaves, and out of them one small flower or two, wide open
function saltling(S, r) {
  ring(S, 3, r, (yaw) => { const l = 0.017 + 0.008 * r(); S.sheet([0, 0.4, 0.75, 1], 2, (u, v, k) => { const w = (v - 0.5) * l * 0.85 * sin(Math.PI * (0.1 + 0.86 * u)), o = l * u * (k ? 0.92 : 0.6); return [cos(yaw) * o - sin(yaw) * w, l * (k ? 0.5 * u - 0.35 * u * u : 0.8 * u) + abs(v - 0.5) * l * 0.3 * sin(u * 3), sin(yaw) * o + cos(yaw) * w]; }, (u) => [0.3 + 0.7 * u, 0, 0]); });
  for (const [x, z, h, big] of [[0.002, 0.001, 0.036, 1], [-0.008, 0.007, 0.025, 0.75]]) {
    stem(S, (u, k) => [x * (1 + u), h * u * (k ? 1 : 0.6), z * (1 + u) + 0.004 * u * u, 0.0011], { nu: 3, sides: 3, tinted: 0 });
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + r() * 0.3, l = 0.0115 * big; S.sheet([0, 0.6, 1], 2, (u, v, k) => { const w = (v - 0.5) * l * 1.05 * sin(Math.PI * (0.12 + 0.8 * u)) ** 0.8, lift = k ? 0.35 * u - 0.32 * u * u : 0.98 * u, o = l * u * (k ? 0.95 : 0.22) + 0.0012; return [2 * x + cos(a) * o - sin(a) * w, h * (k ? 1 : 0.6) + l * lift + abs(v - 0.5) * 0.002, 2 * z + 0.004 + sin(a) * o + cos(a) * w]; }, (u) => [0.8, 1, 0.12 + 0.35 * (1 - u)]); }
  }
}
const HOPPER = { tint: ['#d8c39c', '#b3bdae'], pale: '#5a4a3a', glow: '#e9dcb4', sheen: 0.6, tall: 0.02, skin: ['moss', 'moss'], veins: [0, 0], posed: true, shape: sandhopper };
const EEL = { tint: ['#7d8a86', '#7d8a86'], pale: '#0d1210', glow: '#e3c77a', sheen: 2.2, tall: 0.04, skin: ['cap', 'cap'], veins: [0, 0], posed: true, shape: moleEel };
const SALTLING = { tint: ['#e6a878', '#dcc684'], pale: '#6f8f6c', glow: '#ffe2b4', sheen: 0.7, tall: 0.036, skin: ['leaf', 'blade'], open: [0.05, 0.4, 0.2, 0.3], veins: [0.35, 0.3], bend: 0.6, sway: [0.5, 0.5, 0, 0.1], ring: [9, 0.35], shape: saltling };
const HOPPERS = 16, BEDS = 40;
const BANDS = [6, 5, 5], LOOSE = 0.4;       // the troop is in bands. The first stays by the bones; the others are wherever the player goes, on open salt (`room`), and dig in only where it is this loose (land.soft)

export class Bones {
  constructor(ctx, place) {
    const { root, land, uniforms, seed } = ctx, random = this.random = rng(seed + 173), made = growBones(land, place, random); Object.assign(this, made, { land, place, perches: ctx.perches, awakeAt: ctx.awakeAt, awake: -1, lit: 0, bugs: 0, slow: 0, last: new THREE.Vector3(), threats: [] });
    const c = (n, d) => ({ value: lit(n, d) }), add = (name, g, m) => { const o = new THREE.Mesh(g, m); o.name = name; o.userData.noCollide = o.userData.noCameraFade = true; root.add(o); return o; };
    this.u = { ...uniforms, uRun: { value: new THREE.Vector4(0, -1e3, 0, 0) }, uShaken: { value: -1e3 }, uTrail: { value: Array.from({ length: TRAIL }, () => new THREE.Vector3()) }, uBoneLight: { value: LOOK.num('shore-bone-light', 1.1) }, uBone: c('shore-bone', '#d8cfb8'), uBoneOld: c('shore-bone-old', '#7d7360'), uStain: c('shore-bone-stain', '#4f7a72'), uWeedDry: c('shore-rag', '#7a6a4c'), uWeedWet: c('shore-rag-awake', '#5f8a5a') };
    const material = (name, vertexShader, fragmentShader, more) => new THREE.ShaderMaterial({ name, vertexShader, fragmentShader, uniforms: this.u, ...more }), ball = new THREE.Sphere(new THREE.Vector3(place.x, 0.2, place.z), 1.6);
    this.bones = add('bones', made.geometry, material('bones', VERTEX, FRAGMENT, { side: THREE.DoubleSide }));
    // the salt in the wind: off the crests, and off the bones
    const crests = []; for (let t = 0; t < 1500 && crests.length < 34; t++) { const a = random() * TAU, d = sqrt(random()) * 1.15, x = place.x + cos(a) * d, z = place.z + sin(a) * d, y = land.at(x, z), up = y - (land.at(x + 0.1, z) + land.at(x - 0.1, z) + land.at(x, z + 0.1) + land.at(x, z - 0.1)) / 4; if (up > 0.022 && land.soft(x, z) > 0.6 && crests.every((q) => hypot(q[0] - x, q[2] - z) > 0.09)) crests.push([x, y + 0.004, z]); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.boundingSphere = ball;
    g.setAttribute('aHome', new THREE.InstancedBufferAttribute(new Float32Array([...crests.flatMap((p) => [0, 1].map(() => [...p, random() * 0.98])), ...made.drips.flatMap((p) => [0, 1].map(() => [p[0] + between(random, -0.012, 0.012), p[1], p[2] + between(random, -0.012, 0.012), 1 + random() * 0.98]))].flat()), 4)); g.instanceCount = crests.length * 2 + made.drips.length * 2;
    this.dust = add('salt in the wind', g, material('blown salt', BLOWN, DUST, { transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    // the ridge
    const at = [], ix = []; for (let i = 0; i < TRAIL; i++) for (let j = 0; j < 9; j++) { at.push(i, j / 4 - 1, 0); if (i && j) { const k = i * 9 + j; ix.push(k - 10, k - 1, k - 9, k - 1, k, k - 9); } } const strip = new THREE.BufferGeometry(); strip.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); strip.setIndex(ix); strip.boundingSphere = ball;
    this.ridge = add('ridge', strip, material('ridge', RIDGE, TURNED, { transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.ridge.renderOrder = -1;
    // the living
    this.hoppers = livingMesh(HOPPER, uniforms, HOPPERS, random); this.eyes = livingMesh(EEL, uniforms, 1, random); this.sprouts = livingMesh(SALTLING, uniforms, made.roots.length, random); suitShore(this.sprouts.mesh.material, SALTLING);
    for (const [k, n] of [['hoppers', 'Sandhoppers'], ['eyes', 'Mole-eel'], ['sprouts', 'saltlings on the bones']]) { this[k].mesh.name = n; root.add(this[k].mesh); }
    this.sprouts.mesh.material.uniforms.uFar.value.set(2.6, 3.8); const share = min(1, BEDS / made.roots.length); this.beds = made.roots.filter((_, i) => i * share % 1 < share).map(([x, y, z]) => ({ x, y, z, size: between(random, 0.7, 1.35), yaw: random() * TAU, own: random() }));
    this.solids = [add('bones, as solid as they are', made.hard, new THREE.MeshBasicMaterial({ visible: false }))]; this.solids[0].userData.noCameraFade = false;      // (the camera goes through it: what is in the way thins out, CLEAR)
    this.settle();
  }
  settle() {
    const { random: r, place } = this; this.troop = []; this.u.uShaken.value = this.u.uRun.value.y = -1e3; this.lit = 0;
    for (let t = 0; t < 900 && this.troop.length < HOPPERS; t++) { const n = this.troop.length, band = n < BANDS[0] ? 0 : n < BANDS[0] + BANDS[1] ? 1 : 2, first = band && this.troop.find((h) => h.band === band), a = r() * TAU, d = first ? 0.05 + 0.12 * r() : sqrt(r()) * 1.05, x = (first || place).x + cos(a) * d, z = (first || place).z + sin(a) * d; if (this.fit(x, z) && this.troop.every((h) => hypot(h.x - x, h.z - z) > (first ? 0.045 : 0.07))) this.troop.push({ x, z, y: this.land.at(x, z), band, alarm: 0, from: { x, z }, yaw: r() * TAU, k: 0, state: 'sit', t: r() * 5, hops: 0, sunk: 0, roll: 0, nose: 0, own: (this.troop.length + 0.5) / HOPPERS, size: between(r, 0.7, 1.05) }); }
    const e = this.eel = { size: 0.95, x: place.x, z: place.z, yaw: r() * TAU, up: 0, still: 0, speed: 0, shy: 0, goal: null, t: 0, round: 0, side: 1 }; for (let t = 0; t < 200; t++) { const a = r() * TAU, d = between(r, 0.5, 0.95), x = place.x + cos(a) * d, z = place.z + sin(a) * d; if (this.fit(x, z)) { e.x = x; e.z = z; break; } }
    for (const q of this.u.uTrail.value) q.set(e.x, e.z, 0); this.gone = 0;
  }
  // where a small thing may dig: loose salt, dry, and not under the skull
  fit(x, z, least = 0.55) { return this.land.soft(x, z) > least && this.land.water(x, z) <= 0 && hypot(x - this.foot.x, z - this.foot.z) > 0.24 && max(abs(x), abs(z)) < PLAY - 0.08; }
  near(x, z, m = 0.2) { return hypot(x - this.place.x, z - this.place.z) < this.place.r + m; }
  // how far along the spine the jelly is, if it is under the ribs
  under_(P) { let s = -1, d = 0.21; for (const p of this.under) { const q = hypot(p.x - P.x, p.z - P.z); if (q < d) { d = q; s = p.s; } } return P.y < this.y0 + 0.24 ? s : -1; }

  // the light, from where on the spine
  run(s) { this.u.uRun.value.set(s, this.u.uT.value, 1, 0); this.lit = this.t; bus.emit('shore_sound', { what: 'bone-light', pos: { ...this.line(s), y: this.y0 + 0.35 }, hard: 0.5, along: s / PACE }); }
  shake(hard) { if (this.t - this.u.uShaken.value < 1.6) return; this.u.uShaken.value = this.t; bus.emit('shore_sound', { what: 'salt-fall', pos: this.foot, hard }); }

  // may one of those bands be there? (by the Shellkin's map: off the roads and the fighting grounds, and out from under the plants. `over`: a road will do, on the run)
  room(x, z, over = false) { const k = this.kin, m = k ? k.may(x, z) : 0; return (m === 2 && k.open(x, z)) || (over && m === 1) || this.fit(x, z, LOOSE); }
  // Out ahead of the player, unseen: a band left behind sits down again on open salt just out of the picture, on the side the jelly is going to
  follow(dt, { eye: E, sees, low }, P) {
    if (!E || (this.think = (this.think || 0) - dt) > 0) return; this.think = 0.5; const r = this.random; if (this.past) { this.wayX = P.x - this.past.x; this.wayZ = P.z - this.past.z; } this.past = { x: P.x, z: P.z };
    for (let b = 1; b < BANDS.length - (low ? 1 : 0); b++) {
      const band = this.troop.filter((h) => h.band === b); if (!band.length || band.some((h) => hypot(h.x - E.x, h.z - E.z) < E.r + 0.7 || h.state === 'hop' || sees(h.x, h.y, h.z, 0.3))) continue;
      const l = hypot(this.wayX, this.wayZ) || 1, X = E.x + this.wayX / l * 0.6, Z = E.z + this.wayZ / l * 0.6; let best = -9, x = 0, z = 0;
      for (let i = 0; i < 24; i++) { const a = r() * TAU, d = E.r * 0.5 + (E.r * 0.5 + 0.5) * r(), px = E.x + cos(a) * d, pz = E.z + sin(a) * d; if (!this.room(px, pz) || sees(px, this.land.at(px, pz), pz, 0.35) || this.troop.some((h) => h.band !== b && hypot(h.x - px, h.z - pz) < 0.4)) continue; const s = -hypot(px - X, pz - Z) + 0.2 * r(); if (s > best) { best = s; x = px; z = pz; } }
      if (best === -9) continue; this.moved = (this.moved || 0) + 1;
      band.forEach((h, i) => { let px = x, pz = z; for (let t = 0; t < 12; t++) { const a = r() * TAU, d = 0.05 + 0.1 * r(), ax = x + cos(a) * d, az = z + sin(a) * d; if (this.room(ax, az) && !sees(ax, this.land.at(ax, az), az, 0.15) && band.every((q, j) => j >= i || hypot(q.x - ax, q.z - az) > 0.045)) { px = ax; pz = az; break; } } Object.assign(h, { x: px, z: pz, y: this.land.at(px, pz), state: 'sit', t: 3 * r(), hops: 0, sunk: 0, roll: 0, k: 0, alarm: 0, turn: undefined }); this.lies(h); });
      return;
    }
  }
  // the rest of its band go too, one after another, as each sees the one before go
  warn(h, from) { for (const o of this.troop) if (o !== h && o.band === h.band && o.alarm <= 0 && (o.state === 'sit' || o.state === 'land')) { const d = hypot(o.x - h.x, o.z - h.z); if (d < 0.3) { o.alarm = 0.04 + 0.5 * d + 0.08 * o.own; o.by = from; } } }
  hop(h, from, fright = true) {
    // away from it, but every one its own way: together, a fan
    const r = this.random, away = Math.atan2(h.x - from.x, h.z - from.z) + (fright ? 1.3 * ((h.own * HOPPERS * 0.618) % 1 - 0.5) : 0); let x, z, a; for (let t = 0; t < 8; t++) { a = away + (r() - 0.5) * (0.6 + t * (fright ? 0.35 : 0.6)); const d = between(r, 0.15, 0.36) * (1 - 0.06 * t); x = h.x + sin(a) * d; z = h.z + cos(a) * d; if (h.band ? this.room(x, z, fright) : this.fit(x, z)) break; if (t === 7) { if (this.fit(h.x, h.z, h.band ? LOOSE : -1)) h.state = 'dig'; h.t = 0; return; } }
    const { at } = this.land, y1 = at(x, z); let high = between(r, 0.08, 0.17); for (const f of [0.2, 0.35, 0.5, 0.65, 0.8]) high = max(high, (at(h.x + (x - h.x) * f, h.z + (z - h.z) * f) + 0.015 - h.y - (y1 - h.y) * f) / (4 * f * (1 - f)));      // (over the ridge that lies in its way)
    Object.assign(h, { state: 'hop', t: 0, x0: h.x, y0: h.y, z0: h.z, x1: x, y1, z1: z, a, long: between(r, 0.34, 0.5), high, hops: h.hops + 1, fright, spin: (r() - 0.5) * 1.6 });
  }
  // how far it is from the middle of its band; `from`: the spot right behind it as it looks there, so a hop away from that is a hop back to them
  apart(h) { let x = 0, z = 0, n = 0; for (const o of this.troop) if (o.band === h.band) { x += o.x; z += o.z; n++; } x /= n; z /= n; h.from.x = 2 * h.x - x; h.from.z = 2 * h.z - z; return hypot(h.x - x, h.z - z); }
  hopper(h, dt, P, bug) {
    const e = this.eel, d = hypot(h.x - P.x, h.z - P.z), near = d < 0.24 && abs(h.y - P.y) < 0.3 ? P : bug(h) || (e.speed > 0.05 && hypot(h.x - e.x, h.z - e.z) < 0.17 ? e : null); h.t += dt;
    if (h.state === 'hop') { const f = min(1, h.t / h.long), q = 4 * f * (1 - f); h.x = h.x0 + (h.x1 - h.x0) * f; h.z = h.z0 + (h.z1 - h.z0) * f; h.y = h.y0 + (h.y1 - h.y0) * f + h.high * q; h.yaw = toward(h.yaw, h.a, ease(20, dt)); h.k = min(1, q * 3); h.nose = 0.9 * (1 - 2 * f); h.roll = h.spin * q; if (f === 1) { h.state = h.fright && (h.hops > 2 || this.random() < 0.3) && (!h.band || this.fit(h.x, h.z, LOOSE)) ? 'dig' : 'land'; h.t = -0.12 * this.random(); h.roll = h.k = 0; h.y = h.y1; this.lies(h); } return; }
    if (h.state === 'dig') { h.sunk = min(1, h.sunk + dt * 2.2); h.roll = 0.35 * sin(h.t * 45) * (1 - h.sunk); if (h.sunk === 1) { h.state = 'under'; h.t = -between(this.random, 2.5, 7); h.roll = 0; } return; }
    if (h.state === 'under') { if (h.t > 0 && d > 0.42) { h.state = 'rise'; h.hops = 0; } return; }
    if (h.state === 'rise') { h.sunk = max(0, h.sunk - dt * 1.1); h.roll = 0.2 * sin(h.t * 30) * h.sunk; if (near) h.state = 'dig'; else if (!h.sunk) { h.state = 'sit'; h.roll = 0; h.t = 0; } return; }
    if (h.alarm > 0 && (h.alarm -= dt) <= 0) return this.hop(h, h.by);      // (from where that is by now)
    if (near && h.t > 0.05) { this.warn(h, near); return this.hop(h, near); }
    if (h.state === 'land') { if (h.t > 0.25) h.state = 'sit'; return; }
    // left alone it turns about, and now and then hops a little for nothing
    // (and those of a band back to one another, a hop or two at a time)
    h.hops = 0; const lone = h.band ? this.apart(h) : 0; if (h.t > (lone > 0.16 ? 0.5 + 1.2 * h.own : 2 + 4 * h.own)) { h.t = 0; if (lone > 0.16) this.hop(h, h.from, false); else if (this.random() < 0.6) this.hop(h, { x: h.x + this.random() - 0.5, z: h.z + this.random() - 0.5 }, false); else h.turn = h.yaw + (this.random() - 0.5) * 2.4; } if (h.turn !== undefined) { h.yaw = toward(h.yaw, h.turn, ease(6, dt)); this.lies(h); } h.k = 0.06 + 0.06 * sin(this.t * 2.4 + h.own * 40);
  }
  lies(h) { const { at } = this.land, s = sin(h.yaw) * 0.012, c = cos(h.yaw) * 0.012; h.nose = Math.atan2(at(h.x + s, h.z + c) - at(h.x - s, h.z - c), 0.024); }
  // it goes its own way, well off the jelly, and looks when that has stopped; when the jelly comes at it, it dives and goes elsewhere
  dig(dt, P) {
    const e = this.eel, dx = P.x - e.x, dz = P.z - e.z, d = hypot(dx, dz), here = this.near(P.x, P.z, -0.05); e.shy -= dt; e.t -= dt; e.round -= dt;
    if (d < 0.3 && e.up > 0.1) e.shy = 2.2; if (d < 0.45 && here && e.goal && hypot(e.goal.x - P.x, e.goal.z - P.z) < 0.6) e.goal = null;
    if (!e.goal || e.t < 0 || hypot(e.goal.x - e.x, e.goal.z - e.z) < 0.08) { e.t = 5; for (let t = 0; t < 20; t++) { const a = this.random() * TAU, q = between(this.random, 0.3, 1), x = this.place.x + cos(a) * q, z = this.place.z + sin(a) * q; if (this.fit(x, z) && hypot(x - P.x, z - P.z) > 0.6) { e.goal = { x, z }; break; } } } const { x: gx, z: gz } = e.goal || e;
    const off = hypot(gx - e.x, gz - e.z), calm = e.shy < 0 && d > 0.45 && (here ? this.slow > 0.5 && !this.threats.length : e.t > 3.2); e.still = calm ? e.still + dt : 0; const look = e.still > 0.5;
    e.up += ((look ? 1 : 0) - e.up) * ease(look ? 5 : 13, dt); const want = look || e.up > 0.25 ? 0 : min(e.shy > 0 ? 0.42 : 0.3, off * 2.2);
    e.speed += (want - e.speed) * ease(5, dt); if (look) e.yaw = toward(e.yaw, Math.atan2(dx, dz), ease(3, dt)); else if (off > 0.02) { const way = past(e, e, Math.atan2(gx - e.x, gz - e.z), this.may ||= (x, z, L = this.last, E = this.eel) => this.fit(x, z) && hypot(x - L.x, z - L.z) > min(0.4, hypot(E.x - L.x, E.z - L.z))), going = e.round > 0; e.yaw = toward(e.yaw, way + (going ? 0 : 0.5 * sin(this.t * 3.1)), ease(going ? 12 : 5, dt)); }
    let x = e.x + sin(e.yaw) * e.speed * dt, z = e.z + cos(e.yaw) * e.speed * dt; if (!this.fit(x, z) && this.fit(e.x, e.z)) { e.speed *= 0.8; x = e.x; z = e.z; e.goal = null; } this.gone += hypot(x - e.x, z - e.z); e.x = x; e.z = z;
    const T = this.u.uTrail.value; if (this.gone > 0.016) { this.gone = 0; for (let i = TRAIL - 1; i > 1; i--) T[i].copy(T[i - 1]); T[1].set(e.x, e.z, 1); }
    T[0].set(e.x + sin(e.yaw) * 0.012, e.z + cos(e.yaw) * 0.012, 0.5); for (let i = 1; i < TRAIL; i++) T[i].z = min(T[i].z * (1 - ease(0.75, dt)), 1 - (i / TRAIL) ** 3);
  }

  update(dt, view) {
    const { player, bugs, camera } = view; this.t = this.u.uT.value; const P = player.position, far = hypot(camera.position.x - this.place.x, camera.position.z - this.place.z) - this.place.r, show = far < GONE, close = far < 2.2;
    this.bones.visible = show; this.dust.visible = far < 2.8; this.ridge.visible = close; for (const k of ['hoppers', 'eyes']) this[k].mesh.geometry.instanceCount = 0; this.sprouts.mesh.visible = show;
    if (dt <= 0) return; this.kin ||= view.shore?.parts.find((p) => p.kin)?.kin;
    // how far the river's coming has got here: what grows on them, and where birds may land
    if ((this.bugs -= dt) < 0) { this.bugs = 0.2; const w = this.awakeAt(this.place.x, this.place.z); if (abs(w - this.awake) > 0.004) this.wake(w); this.threats = bugs.filter((b) => !b.dead && !b.proxy && (this.near(b.pos.x, b.pos.z) || this.troop.some((h) => h.band && hypot(b.pos.x - h.x, b.pos.z - h.z) < 0.5))); }
    this.follow(dt, view, P); this.hoppersOn(dt, P, close, view.sees, view.low); if (!close) return;
    const dx = P.x - this.last.x, dz = P.z - this.last.z, step = hypot(dx, dz); this.last.copy(P); this.slow = step / dt > 0.04 ? 0 : this.slow + dt;
    const s = this.under_(P); if (s > CHEST[0] - 0.05 && this.t - this.lit > 6.5) this.run(s); else if (s < 0 && hypot(P.x - this.foot.x, P.z - this.foot.z) < 0.16 && P.y < this.y0 + 0.2 && this.t - this.lit > 6.5) this.run(0.02);
    this.dig(dt, P);
    if (this.eel.up > 0.02) { const { mesh, data } = this.eyes, e = this.eel; data.array.set([e.x, this.land.at(e.x, e.z) + 0.002, e.z, e.size, e.yaw, min(1, e.up * 1.04) - 0.05 * max(0, sin(this.t * 1.7)) ** 30, 0, 0.4]); mesh.geometry.instanceCount = 1; upload(data, 8); }
  }
  // the troop: every band but the first wherever it is, the first only while the bones are near
  hoppersOn(dt, P, close, sees, low) {
    const on = (h) => (h.band ? !low || h.band < 2 : close);      // (Low graphics: a band fewer)
    for (const h of this.troop) if (on(h)) this.hopper(h, dt, P, this.bugBy ||= (q) => this.threats.find((b) => hypot(b.pos.x - q.x, b.pos.z - q.z) < 0.12 + b.r)?.pos);
    { const { mesh, data } = this.hoppers, A = data.array; let o = 0; for (const h of this.troop) { if (h.sunk > 0.98 || !on(h) || (sees && !sees(h.x, h.y, h.z, 0.4))) continue; A[o++] = h.x; A[o++] = h.y - (0.001 + 0.024 * h.sunk) * h.size; A[o++] = h.z; A[o++] = h.size; A[o++] = h.yaw; A[o++] = h.k; A[o++] = h.roll + Math.round(h.nose * 50) * TAU; A[o++] = h.own; } mesh.geometry.instanceCount = o / 8; upload(data, o); }
  }
  // a: how awake it is here, 0..1
  wake(a) {
    if ((a > 0.55) !== (this.awake > 0.55)) for (const p of this.seats) { const i = this.perches.indexOf(p); if (a > 0.55 && i < 0) this.perches.push(p); else if (a <= 0.55 && i >= 0) this.perches.splice(i, 1); }
    this.awake = a; const { mesh, data } = this.sprouts, A = data.array; let o = 0;
    for (const b of this.beds) { const k = smooth(b.own * 0.6 + 0.15, b.own * 0.6 + 0.4, a); if (k < 0.02) continue; A[o++] = b.x; A[o++] = b.y - 0.004; A[o++] = b.z; A[o++] = b.size * k; A[o++] = b.yaw; A[o++] = 0.25 * sin(b.own * 50); A[o++] = 0.25 * cos(b.own * 70); A[o++] = b.own; }
    mesh.geometry.instanceCount = o / 8; if (o) upload(data, o);
  }
  reset() { this.settle(); }
  living(add) { for (const h of this.troop) if (h.sunk < 0.6) add('Sandhopper', h.x, h.y, h.z, h.state !== 'sit'); add('Mole-eel', this.eel.x, this.land.at(this.eel.x, this.eel.z), this.eel.z, this.eel.speed > 0.05); }

  shade(q, px, m) {
    const M = this.u.uMoonDir.value, l = hypot(M.x, M.z), up = M.y / l; q.lineCap = q.lineJoin = 'round';
    for (const pts of this.shadows) { q.strokeStyle = 'rgba(0,130,0,0.6)'; q.lineWidth = m * 2 * max(0.012, pts[1][3]); q.beginPath(); pts.forEach(([x, y, z], i) => { const h = max(0, y - this.land.at(x, z)) / up, X = px(x - M.x / l * h), Z = px(z - M.z / l * h); if (i) q.lineTo(X, Z); else q.moveTo(X, Z); }); q.stroke(); }
    const { x, z } = this.foot, r = 0.24 * m, g = q.createRadialGradient(px(x), px(z), 0, px(x), px(z), r); g.addColorStop(0.5, 'rgba(0,150,0,0.9)'); g.addColorStop(1, 'rgba(0,150,0,0)'); q.fillStyle = g; q.fillRect(px(x) - r, px(z) - r, 2 * r, 2 * r);
  }
}

export function buildBones(ctx) {
  const place = ctx.land.places.find((p) => p.kind === 'bones'), B = new Bones(ctx, place);
  ctx.rooted.push({ x: B.foot.x, z: B.foot.z, r: 0.22 }); for (const p of B.under) ctx.rooted.push({ x: p.x, z: p.z, r: 0.1 });
  bus.on('land', ({ pos, drop }) => { if (B.near(pos.x, pos.z, 0) && drop > 0.05) B.shake(min(1, 0.4 + drop * 3)); });
  bus.on('impact', ({ pos }) => { if (B.near(pos.x, pos.z, 0)) B.shake(0.4); });
  return { solids: B.solids, living: (add) => B.living(add), shade: (...a) => B.shade(...a), update: (dt, view) => B.update(dt, view), reset: () => B.reset(), bones: B };
}
