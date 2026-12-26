// What the salt has made, and what it keeps: the Stillclaw asleep under the hill in the middle of the Paleshore (shore.js), the towers on the driest of
// its high grounds, and the Stopped in their blocks.
//
// The Stillclaw is a crab as old as the shore. It covers things in salt, and believes that this saves them. It has never shed its shell, only added to it,
// and the salt hill is its back: three rings of plates lie over it, worn flat into the ground where a road runs up, two claws lie folded in the brine on
// either side of the way from the bog, and its legs go down into the moat behind. It breathes once in about 12 s: the plates lift a few millimetres, the salt
// in their seams opens on a light a long way down, and the barnacles on it draw their lids in and put out a plume. A landing on its back runs through those
// seams. For each river let go it stirs, once the water has come to it: a claw settles, an eye opens a slit, looks, and shuts. It never wakes.
//   To pose it: `salts.sleeper.parts`, one Object3D a part (bigArm, big, bigThumb, smallArm, small, smallThumb, leg0…, eyeA, eyeALid, eyeAUnder, eyeB…), each
//   at its joint and at rest while it is unturned: x lifts and dips it, y swings it, z rolls it. An arm carries its claw, a claw its thumb, a stalk its eye's
//   lids, and `sleeper.body` all of them. Then `sleeper.pose()`.
//
// The towers have come up round old springs, in twos and threes, some grown together into an arch. In their holes sit small crystals, or one of the Shy, which is
// in just before the jelly gets there and out again a moment after; left alone it draws in now and then, and looks out again.
//
// The Stopped are jellies like the player's, caught mid-swim in blocks of clear salt. There is no jelly in there to draw: the block's shader bends the eye's
// ray at the face it goes in by, and follows it (STOPPED), so what is inside shifts against the surface as the camera moves. Come close to one, and a light
// answers once in the jelly's own colour. Nothing explains them.
//
// Drawing: one shader for all that is made of salt (STONE: the crab, the towers, what grows at the foot of the blocks), one for the blocks, and what stands by
// still water once more in it (shore-mirror.js). Shade is worked out once, here: `light` for a corner, `shade` for the ground.
import * as THREE from 'three';
import { bus } from './events.js';
import { LOOK } from './look.js';
import { CELL, HALF, N, PLAY, noise, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { LIKENESS, LIKENESS_FRAGMENT, LIKENESS_VERTEX, mostly } from './shore-mirror.js';
import { SALT } from './shore-salt.js';
import { SKY } from './shore-horizon.js';

const TAU = Math.PI * 2, SALTED = 0, CRYSTAL = 1, EYE = 2, ALIVE = 3;    // what a corner is made of
const ROAD = 0.25;                                          // m either side of a road's middle that nothing here stands in
const { min, max, abs, cos, sin, hypot, PI } = Math;

// --- shapes: a growing pile of corners. aSkin: how far along it has grown (m: its layers lie across this), how much bare shell shows (0..1), light of its own
// (a seam; below 0: how deep in a hole it is), what it is made of. What is alive is softer: how far along (0..1), 1 for a black bead of an eye, and 0 weed .. 1 flesh. aPart: which part of the crab moves it, how far it lifts with a breath (m), which ring of plates it is on
//
// It has two grades. `ix`: all of it, for whoever is near; `far`: through every other corner, and without what is too small to be seen from there. `to`: the two
// corners each lies between in that one (itself, if it is in it). `runs`: where a new piece begins, or an old one goes on: each piece has its grade for itself (Grades)
class Pile {
  constructor() { this.far = []; this.runs = []; this.small = false; this.to = new Uint16Array(2 << 12); this.n = 0; this.at = new Float32Array(3 << 12); this.skin = new Float32Array(4 << 12); this.part = new Float32Array(3 << 12); this.ix = []; this.now = [0, 0, 0]; this.hull = []; this.hard = false; }
  corner(x, y, z, run = 0, bare = 0, light = 0, made = SALTED) {
    const n = this.n++, k = n * 3, s = n * 4; if (k === this.at.length) for (const a of ['at', 'skin', 'part', 'to']) { const b = new this[a].constructor(this[a].length * 2); b.set(this[a]); this[a] = b; }
    const { at, skin, part, now, to } = this; to[n * 2] = to[n * 2 + 1] = n; at[k] = x; at[k + 1] = y; at[k + 2] = z; skin[s] = run; skin[s + 1] = bare; skin[s + 2] = light; skin[s + 3] = made; part[k] = now[0]; part[k + 1] = now[1]; part[k + 2] = now[2];
    return n;
  }
  mark(piece) { this.runs.push([piece, this.ix.length, this.far.length]); }
  // corners in rows, from `from` on: in the far grade only every other one, of every other row
  thin(from, rows, sides) {
    const { to } = this, at = (j, i) => from + j * sides + i % sides;
    for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) { const u = j & 1 && j < rows - 1 ? 1 : 0, v = i & 1, k = at(j, i) * 2; to[k] = at(j - u, i + v); to[k + 1] = at(j + u, i + (v ? sides - 1 : 0)); }
  }
  // what has been put down since corner `n` and triangle corner `i` is in the far grade as it is; or, if it is `small`, not at all: it goes down into its root
  end(n, i, small) { if (small) this.to.fill(n, n * 2, this.n * 2); else for (; i < this.ix.length; i++) this.far.push(this.ix[i]); }
  // rows of corners joined one to the next, each row a closed loop: point(row, k, round 0..1) puts one down. The last row is drawn together. What is `hard`
  // goes into the `hull` too, through every other corner: enough to bump into, to climb and to throw a shadow
  loft(rows, sides, point, inward = false) {
    const from = this.n, { ix, hull, far } = this, begun = ix.length, solid = hull.length;
    for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) point(j, i, i / sides);
    // (whichever way round it was put down, it faces out: away from the middle of its own row; or `inward`, as a hole does halfway down it)
    const P = this.at, row = (from + (rows >> 1) * sides) * 3; let x = 0, y = 0, z = 0, out = 0; for (let k = row; k < row + sides * 3; k += 3) { x += P[k] / sides; y += P[k + 1] / sides; z += P[k + 2] / sides; }
    for (let i = 0; i < sides; i++) { const p = row + i * 3, q = row + (i + 1) % sides * 3, u = p + sides * 3, a = P[q] - P[p], b = P[q + 1] - P[p + 1], c = P[q + 2] - P[p + 2], d = P[u] - P[p], e = P[u + 1] - P[p + 1], f = P[u + 2] - P[p + 2]; out += (b * f - c * e) * (P[p] - x) + (c * d - a * f) * (P[p + 1] - y) + (a * e - b * d) * (P[p + 2] - z); }
    const over = out < 0 !== inward, quad = (to, a, b, c, d) => { if (over) to.push(b, a, c, d, b, c); else to.push(a, b, c, b, d, c); };
    for (let k = from; k < from + (rows - 1) * sides; k += sides) for (let i = 0; i < sides; i++) { const n = (i + 1) % sides; quad(ix, k + i, k + n, k + sides + i, k + sides + n); }
    if (!this.hard) this.end(from, begun, this.small);
    else for (let j = 0; j < rows - 1; j += 2) { const a = from + j * sides, b = from + min(j + 2, rows - 1) * sides; for (let i = 0; i < sides; i += 2) { const n = min(i + 2, sides) % sides; quad(hull, a + i, a + n, b + i, b + n); } }
    if (this.hard) { this.thin(from, rows, sides); for (let k = solid; k < hull.length; k++) far.push(hull[k]); }
    return from;
  }
  // a crystal: `sides` flat faces and a skew point. From p, along d (a unit), so long and so thick
  crystal(p, d, long, r, random, sides = 5 + (random() * 2 | 0)) {
    // (u and v lie across it)
    const flat = abs(d.y) > 0.9, m = flat ? hypot(d.y, d.z) : hypot(d.x, d.z), ux = flat ? 0 : d.z / m, uy = flat ? -d.z / m : 0, uz = flat ? d.y / m : -d.x / m, vx = d.y * uz - d.z * uy, vy = d.z * ux - d.x * uz, vz = d.x * uy - d.y * ux;
    const from = this.n, begun = this.ix.length, turn = random() * TAU, tip = 0.62 + 0.2 * random(), su = (random() - 0.5) * r, sv = (random() - 0.5) * r;
    const at = (k, up, run) => { const a = turn + (k + 0.25 * sin(k * 5 + turn)) / sides * TAU, q = up ? r : r * 0.92, c = cos(a) * q, e = sin(a) * q, l = up ? long * (tip + 0.1 * sin(k * 3 + turn)) : 0; return this.corner(p.x + d.x * l + ux * c + vx * e, p.y + d.y * l + uy * c + vy * e, p.z + d.z * l + uz * c + vz * e, run, 0, 0, CRYSTAL); };
    for (let k = 0; k < sides; k++) {
      const n = (k + 1) % sides, a = at(k, false, 0), b = at(n, false, 0), c = at(n, true, 0.8), e = at(k, true, 0.8); this.ix.push(a, b, c, a, c, e);
      const f = at(k, true, 0.8), g = at(n, true, 0.8), h = this.corner(p.x + d.x * long + ux * su + vx * sv, p.y + d.y * long + uy * su + vy * sv, p.z + d.z * long + uz * su + vz * sv, 1, 0, 0, CRYSTAL); this.ix.push(f, g, h);
    }
    this.end(from, begun, long < 0.03);
  }
  // a tuft of something soft, `many` strands of it out of one spot: each so long, going `d` and then hanging. `hue`: 0 weed .. 1 flesh
  strands(p, d, long, many, thick, spread, droop, hue, random, rows = 4) {
    for (let i = 0; i < many; i++) {
      const w = (i + random() * 0.6) / many * TAU, l = long * (0.65 + 0.5 * random()), x = d.x + cos(w) * spread, z = d.z + sin(w) * spread;
      this.loft(rows, 3, (j, _, v) => { const u = j / (rows - 1), q = thick * (1 - u * u) + 0.0002; this.corner(p.x + x * l * u + cos(v * TAU) * q, p.y + (d.y * u - droop * u * u) * l, p.z + z * l * u + sin(v * TAU) * q, u, 0, hue, ALIVE); });
    }
  }
  // several of them, out of one spot, leaning off `d`
  cluster(p, d, long, many, random) {
    const e = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < many; i++) { const l = long * (i ? 0.3 + 0.55 * random() : 1), r = l * (0.09 + 0.06 * random()) + 0.003; e.set(random() - 0.5, (random() - 0.5) * 0.6, random() - 0.5).multiplyScalar(i ? 1.1 : 0.35).add(d).normalize(); q.set(random() - 0.5, 0, random() - 0.5).multiplyScalar(i ? long * 0.42 : 0).add(p); this.crystal(q.addScaledVector(e, -0.012), e, l, r, random); }
  }
  geometry() {
    const { n, ix } = this, P = this.at.slice(0, n * 3), N = new Float32Array(n * 3), g = new THREE.BufferGeometry();
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], w = P[c + 2] - P[a + 2], X = y * w - z * v, Y = z * u - x * w, Z = x * v - y * u;
      N[a] += X; N[a + 1] += Y; N[a + 2] += Z; N[b] += X; N[b + 1] += Y; N[b + 2] += Z; N[c] += X; N[c + 1] += Y; N[c + 2] += Z;
    }
    for (let k = 0; k < N.length; k += 3) { const l = Math.sqrt(N[k] * N[k] + N[k + 1] * N[k + 1] + N[k + 2] * N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aSkin', new THREE.BufferAttribute(this.skin.slice(0, n * 4), 4)); g.setIndex(ix);
    return g;
  }
}
// What stands far off is drawn in its far grade, a piece at a time, out of one buffer. Nobody sees one go over into the other: well before, a corner that is not in the
// far grade has drawn in, as the camera went, to where it lies on the line between its two neighbours (aFar, aFarN, aFarSkin, in STONE_VERTEX), or into its root
const REACH = 1.6, SMALL = 1.2, DIM = 2.4;      // m from the camera: beyond this a piece is all in its far grade; one of the Shy is; and a likeness in the brine is gone
class Grades {
  // `spots`: where it stands, if that is not where its corners are: boxes, from the least x, y, z to the most
  constructor(mesh, pile, reach = REACH, spots) {
    const { ix, far, runs, at } = pile, all = new Map(); this.mesh = mesh; this.reach = reach; this.fine = new Uint16Array(ix.length); this.far = new Uint16Array(far.length); let a = 0, b = 0;
    runs.forEach(([key, from, begun], i) => { const next = runs[i + 1]; if (!all.has(key)) all.set(key, []); all.get(key).push([from, next ? next[1] : ix.length, begun, next ? next[2] : far.length]); });
    this.pieces = [...all.values()].map((parts) => {
      const p = { near: true, a, b, spots }; let x0 = 9, y0 = 9, z0 = 9, x1 = -9, y1 = -9, z1 = -9;
      for (const [from, to, begun, end] of parts) {
        for (let k = from; k < to; k++) { const c = this.fine[a++] = ix[k], x = at[c * 3], y = at[c * 3 + 1], z = at[c * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
        for (let k = begun; k < end; k++) this.far[b++] = far[k];
      }
      p.spots ||= [[x0, y0, z0, x1, y1, z1]]; p.to = a; p.end = b; return p;
    });
    mesh.geometry.setIndex(this.index = new THREE.BufferAttribute(new Uint16Array(ix.length), 1).setUsage(THREE.DynamicDrawUsage)); this.lay();
  }
  // where the camera is. (A piece that goes and comes back does not go over each time)
  look(eye) {
    let turned = false;
    for (const p of this.pieces) { let d = 99; for (const s of p.spots) d = min(d, hypot(max(s[0] - eye.x, 0, eye.x - s[3]), max(s[1] - eye.y, 0, eye.y - s[4]), max(s[2] - eye.z, 0, eye.z - s[5]))); const near = d < this.reach + (p.near ? 0.25 : 0.1); if (near !== p.near) { p.near = near; turned = true; } }
    if (turned) this.lay();
  }
  lay() {
    const { index, fine, far } = this, I = index.array; let n = 0;
    for (const p of this.pieces) if (p.near) for (let k = p.a; k < p.to; k++) I[n++] = fine[k]; else for (let k = p.b; k < p.end; k++) I[n++] = far[k];
    index.clearUpdateRanges(); index.addUpdateRange(0, n); index.needsUpdate = true; this.mesh.geometry.setDrawRange(0, n); this.mesh.visible = n > 0;
  }
}
// what each corner has become by the far grade: the middle of the two it lies between. (Lit first)
function withFar(g, { n, to }) {
  const { position: { array: P }, normal: { array: N }, aSkin: { array: K }, aLit: { array: L } } = g.attributes, F = new Float32Array(n * 4), M = new Int8Array(n * 4), S = new Int8Array(n * 4);
  for (let k = 0; k < n; k++) {
    const a = to[k * 2], b = to[k * 2 + 1], o = k * 4; for (let i = 0; i < 3; i++) { F[o + i] = (P[a * 3 + i] + P[b * 3 + i]) / 2; M[o + i] = 63.5 * (N[a * 3 + i] + N[b * 3 + i]); }
    F[o + 3] = (K[a * 4] + K[b * 4]) / 2; M[o + 3] = 63.5 * (L[a * 3 + 1] + L[b * 3 + 1]); S[o] = 31.75 * (K[a * 4 + 1] + K[b * 4 + 1]); S[o + 1] = 63.5 * (K[a * 4 + 2] + K[b * 4 + 2]); S[o + 2] = 63.5 * (L[a * 3] + L[b * 3]);
  }
  g.setAttribute('aFar', new THREE.BufferAttribute(F, 4)); g.setAttribute('aFarN', new THREE.BufferAttribute(M, 4, true)); g.setAttribute('aFarSkin', new THREE.BufferAttribute(S, 4, true)); return g;
}
// the same corners, other triangles
const again = (g, ix) => { const h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(ix); return h; };

// How high all that stands here reaches, and how high the moon's shadow of it does: worked out once, on a square of points, line by line away from the moon.
// `H`: the ground (land.H, whose squares are twice as wide); `solids`: what stands on it; `moon`: the way to it
class Dusk {
  constructor(H, solids, moon) {
    const n = this.n = 2 * N, step = CELL / 2, ground = this.ground = new Float32Array(n * n), top = this.top = new Float32Array(n * n);
    // (a point of this lies on a corner of those squares, or halfway to the next)
    for (let j = 0, k = 0; j < n; j++) { const a = (j >> 1) * N, b = max(0, (j - 1) >> 1) * N; for (let i = 0; i < n; i++, k++) { const c = i >> 1, d = max(0, (i - 1) >> 1); ground[k] = top[k] = (H[a + c] + H[a + d] + H[b + c] + H[b + d]) / 4; } }
    for (const g of solids) {
      const P = g.attributes.position.array, I = g.index?.array, m = I ? I.length : P.length / 3;
      for (let t = 0; t < m; t += 3) {
        const a = (I ? I[t] : t) * 3, b = (I ? I[t + 1] : t + 1) * 3, c = (I ? I[t + 2] : t + 2) * 3, ax = (P[a] + HALF) / step, az = (P[a + 2] + HALF) / step, bx = (P[b] + HALF) / step - ax, bz = (P[b + 2] + HALF) / step - az, cx = (P[c] + HALF) / step - ax, cz = (P[c + 2] + HALF) / step - az, area = bx * cz - cx * bz, y = P[a + 1], u = P[b + 1] - y, v = P[c + 1] - y, own = Math.round(az) * n + Math.round(ax);
        if (y > top[own]) top[own] = y;      // (its corner, for what is too steep to lie under a point)
        if (abs(area) > 1e-6) for (let j = Math.ceil(az + min(0, bz, cz)), to = az + max(0, bz, cz); j <= to; j++) for (let i = Math.ceil(ax + min(0, bx, cx)), end = ax + max(0, bx, cx); i <= end; i++) { const x = i - ax, z = j - az, e = (x * cz - cx * z) / area, f = (bx * z - x * bz) / area; if (e >= 0 && f >= 0 && e + f <= 1) { const k = j * n + i, h = y + u * e + v * f; if (h > top[k]) top[k] = h; } }
      }
    }
    this.moon = moon; this.all = this.cast(top);
    // (six ways round a corner, near and further, turned a little from one corner to the next)
    this.round = [0, 1, 2].map((t) => [0, 1, 2, 3, 4, 5].map((i) => { const w = i * TAU / 6 + t * 0.35, d = i % 2 ? 0.035 : 0.09; return [Math.round(cos(w) * d / step) + Math.round(sin(w) * d / step) * n, d]; }));
  }
  // how high the shadow of what is `T` high reaches
  cast(T) {
    const { n, moon } = this, wide = abs(moon.x) > abs(moon.z), a = wide ? moon.x : moon.z, b = (wide ? moon.z : moon.x) / abs(a), side = Math.sign(a), one = wide ? 1 : n, other = wide ? n : 1, drop = moon.y / abs(a) * CELL / 2, S = new Float32Array(n * n).fill(-9);
    for (let i = 1; i < n; i++) { const on = side > 0 ? n - 1 - i : i, shift = Math.round(b * i) - Math.round(b * (i - 1)); for (let j = max(0, -shift), k = on * one + j * other, back = side * one + shift * other, to = min(n, n - shift); j < to; j++, k += other) S[k] = max(T[k + back], S[k + back]) - drop; }
    return S;
  }
  // aLit, for each corner of a shape: how open to the sky it is, whether the moon reaches it, and how high the `brine` lies that it is to be seen in
  light(g, brine) {
    const { n, top, all } = this, step = CELL / 2, P = g.attributes.position.array, N = g.attributes.normal.array, out = new Float32Array(P.length);
    for (let k = 0; k < P.length; k += 3) {
      const y = P[k + 1] + N[k + 1] * 0.012, q = Math.round((P[k] + N[k] * 0.012 + HALF) / step) + Math.round((P[k + 2] + N[k + 2] * 0.012 + HALF) / step) * n, round = this.round[k / 3 % 3]; let shut = 0;
      for (let i = 0; i < 6; i++) shut += min(1, max(0, (top[q + round[i][0]] - y) / round[i][1]));
      out[k] = 1 - 0.72 * min(1, shut / 5 + 0.7 * max(0, (top[q] - y) / 0.06 - 0.2)); out[k + 1] = 1 - smooth(-0.012, 0.03, all[q] - y); out[k + 2] = brine;
    }
    g.setAttribute('aLit', new THREE.BufferAttribute(out, 3));
    return g;
  }
}

// --- salt that has grown. BODY (how many parts it has): the crab. GLASS: seen in the brine
const STONE_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aSkin; attribute vec3 aLit;
#ifndef GLASS
attribute vec4 aFar, aFarN, aFarSkin;      // where it is, and what is there, in the far grade: x, y, z, how far along; how it faces, the moon; half how bare, its own light, the sky
#endif
varying vec3 vAt, vN, vOn; varying vec4 vSkin; varying vec2 vLit;
#ifdef BODY
attribute vec3 aPart; uniform mat4 uPose[BODY];
#endif
#ifdef SHY
attribute vec2 aOut;      // how far out of its hole it is (0..1), and a number of its own
#endif
#ifdef GLASS
${LIKENESS_VERTEX}
#endif
${SHARED}
void main() {
  vec3 p = position; vN = normal; vSkin = aSkin; vLit = aLit.xy; float soft = step(2.5, aSkin.w);
  #ifndef GLASS
  #ifdef SHY
  float off = smoothstep(${(SMALL - 0.45).toFixed(2)}, ${SMALL.toFixed(2)}, distance(cameraPosition, instanceMatrix[3].xyz));
  #else
  float off = smoothstep(${(REACH - 0.45).toFixed(2)}, ${REACH.toFixed(2)}, distance(cameraPosition, position));
  #endif
  p = mix(p, aFar.xyz, off); vN = mix(vN, aFarN.xyz, off); vSkin.xyz = mix(vSkin.xyz, vec3(aFar.w, aFarSkin.x * 2.0, aFarSkin.y), off); vLit = mix(vLit, vec2(aFarSkin.z, aFarN.w), off);
  #endif
  vOn = p;
  #ifdef SHY
  // (it looks about, slowly, and its gills never keep still)
  float t = uT * 1.1 + aOut.y * 40.0; p *= 0.55 + 0.45 * aOut.x; p.xy += vec2(sin(t * 0.63), 0.6 * sin(t * 0.41)) * 0.16 * max(0.0, p.z) * aOut.x; p.xy *= 1.0 + 0.16 * aSkin.x * sin(uT * 2.3 + aOut.y * 9.0 + position.y * 300.0); p.z += 0.036 * (aOut.x - 1.0);
  p = (instanceMatrix * vec4(p, 1.0)).xyz; vN = mat3(instanceMatrix) * vN;
  #else
  p.xz += vec2(sin(uT * 0.9 + p.x * 31.0 + p.z * 17.0), cos(uT * 0.7 + p.z * 29.0)) * 0.005 * soft * aSkin.x;
  #endif
  #ifdef BODY
  mat4 m = uPose[int(aPart.x + 0.5)]; p = (m * vec4(p, 1.0)).xyz; vN = mat3(m) * vN;
  // its breath: it draws in while cos(uT / 12 s) is above 0, as its sound does. The inner plates begin, and the outer ones follow
  float breath = smoothstep(0.0, 1.0, 0.5 + 0.5 * sin((uT - aPart.z * 0.5) * ${(TAU / 12).toFixed(6)})); p.y += aPart.y * breath; vSkin.z *= mix(breath, 1.0, max(soft, step(aSkin.z, 0.0)));
  #endif
  vAt = p;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #ifdef GLASS
  likeness(p, aLit.z);
  #endif
}`;
// what stands between the camera and the jelly thins out, dot by dot (mire-wood.js does so too)
const CLEAR = /* glsl */`
{ vec3 to = uJ + vec3(0.0, 0.05, 0.0) - cameraPosition, from = vAt - cameraPosition; float t = clamp(dot(from, to) / dot(to, to), 0.0, 1.0);
  float thin = max(smoothstep(0.15, 0.06, distance(from, to * t)) * step(t, 0.93), smoothstep(0.42, 0.25, length(from))); ivec2 c = ivec2(gl_FragCoord.xy) & 1;
  if (thin * 0.9 > (float(c.x ^ c.y) * 2.0 + float(c.y) + 0.5) * 0.25) discard; }`;
const STONE_FRAGMENT = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${SKY}
#ifdef GLASS
${LIKENESS_FRAGMENT}
#else
${SALT}
uniform highp sampler2D uLand;
#endif
uniform vec3 uSaltA, uSaltB, uSaltC, uShellA, uShellB, uDeep, uWeed, uFlesh; uniform float uGlint;
#ifdef TINTED
uniform float uMineral;
#endif
#ifdef BODY
uniform vec4 uKnock;      // a landing on its back: where, how far it has run, how strong
uniform float uMoat;      // how high the brine round it lies
#define LAID 1.0
#define CRUMBS 0.0095
#else
#define LAID 1.2
#define CRUMBS 0.006
#endif
varying vec3 vAt, vN, vOn; varying vec4 vSkin; varying vec2 vLit;
vec4 grain(vec3 p, vec3 w) { return texture2D(uNoise, p.xz) * w.y + texture2D(uNoise, p.xy + 0.37) * w.z + texture2D(uNoise, p.zy + 0.71) * w.x; }
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  #ifdef GLASS
  float seen = mirrored() * smoothstep(${DIM.toFixed(1)}, ${(DIM - 0.6).toFixed(1)}, distance(vAt, cameraPosition)); if (seen < 0.02) discard;
  #else
  ${CLEAR}
  #endif
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vAt, v = normalize(eye), n0 = normalize(vN); float far = length(eye), px = max(length(dFdx(vOn)), length(dFdy(vOn))), up = n0.y;
  vec3 w = pow(abs(n0), vec3(4.0)); w /= w.x + w.y + w.z;
  vec4 a = grain(vOn * 0.9, w), b = grain(vOn * 3.3, w), c = grain(vOn * 11.0, w), d = grain(vOn * 31.0, w);
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float dj = dot(j, j), glow = uJellyLight * 1.25 / (dj + uJellySoft.x), open_ = vLit.x, lit_ = vLit.y, fine = smoothstep(0.004, 0.0012, px);
  #ifndef GLASS
  if (vSkin.w < 0.5 && vAt.y - texture2D(uLand, onMap(vAt.xz)).r < 0.011 * (b.g + c.g) - CRUMBS) discard;      // (it runs out into the ground in crumbs, not in a line)
  #endif
  vec3 n = n0, col, toJ = j / sqrt(dj + 1e-6), shine = vec3(0.0);
  if (vSkin.w > 2.5) {
    // --- something alive: grey, or no more than a breath of colour, until the water comes; and light comes through it
    float woken = awakeAt(vAt.xz), hue = vSkin.z;
    col = mix(mix(uSaltA, uWeed, 0.4) * 1.3, uSaltB * vec3(0.92, 0.98, 1.0), hue); col = mix(col, mix(uWeed * (0.9 + 0.8 * vSkin.x), uFlesh * (0.75 + 0.4 * vSkin.x), hue), 0.34 * hue + 0.6 * woken) * (0.72 + 0.45 * vSkin.x);
    shine += col * (uMoon * lit_ * pow(max(0.0, dot(-v, uMoonDir)), 2.0) * 0.5 + uEmit * (0.02 + 0.1 * woken) * hue * vSkin.x);
    if (vSkin.y > 0.5) { col = vec3(0.012, 0.016, 0.022); shine = uSky * 0.7 * smoothstep(0.86, 0.95, dot(n0, normalize(v + vec3(0.0, 0.7, 0.0)))); }
  } else if (vSkin.w > 1.5) {
    // --- an eye: sea-glass gone pale, a dark slit across it, and wet. It looks at the jelly
    vec3 way = normalize(vec3(toJ.x, toJ.y * 0.4, toJ.z)), side = normalize(cross(vec3(0.0, 1.0, 0.0), way)); vec2 on = vec2(dot(n0, side), dot(n0, cross(way, side))); float r = length(on), ray = atan(on.y, on.x);
    col = mix(uDeep * 1.6, uSaltB * vec3(0.9, 1.15, 1.1), smoothstep(0.75, 0.2, r)) * (0.75 + 0.5 * texture2D(uNoise, vec2(ray * 0.6, r * 0.25)).b);
    col *= 1.0 - 0.96 * smoothstep(1.0, 0.8, length(on * vec2(1.6, 6.0))) * step(0.0, dot(n0, way)); shine += (uSky * 0.35 + uDeep * uEmit * 0.35 * smoothstep(1.0, 0.0, r)) * (1.0 - 0.6 * r) * 0.35;
    shine += uMoon * pow(max(0.0, dot(n0, normalize(v + uMoonDir))), 160.0) * 1.2 + uJellyColor * pow(max(0.0, dot(n0, normalize(v + toJ))), 120.0) * 0.5;
  } else if (vSkin.w > 0.5) {
    // --- a crystal: flat faces, dark and clear at its foot, clouded at its point, and the moon goes a little way through
    n = normalize(n0 + (c.rgb - 0.5) * 0.1); float rim = pow(1.0 - max(0.0, dot(n, v)), 3.0);
    col = mix(uSaltA * vec3(0.55, 0.68, 0.85), uSaltB * 1.02, clamp(vSkin.x * 0.75 + 0.7 * (b.g - 0.35) + 0.3 * (c.b - 0.5), 0.0, 1.0));
    shine += hazeOf(reflect(-v, n)) * rim * 0.9 + uSaltB * uMoon * lit_ * pow(max(0.0, dot(-v, uMoonDir)), 4.0) * 0.35 * vSkin.x + uMoon * lit_ * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 90.0) * 0.6;
  } else {
    // --- salt, laid down in rims one over another; and where it has come off, the shell under it
    float y = vSkin.x * 46.0 + 3.4 * b.r + 1.5 * a.g + 0.5 * c.g, k = fract(y), crisp = smoothstep(0.012, 0.003, px), turned = smoothstep(0.35, 0.65, abs(n0.x) / (abs(n0.x) + abs(n0.z) + 1e-5)), sheer = 1.0 - smoothstep(0.3, 0.75, up);
    float some_ = LAID * (0.15 + 0.85 * smoothstep(0.45, 0.65, a.a + 0.4 * (b.a - 0.5))), rims = some_ * smoothstep(0.0, 0.25, k) * smoothstep(1.0, 0.55, k) * smoothstep(0.02, 0.005, px), hang = mix(texture2D(uNoise, vec2(vOn.x * 2.6, vOn.y * 0.7 + 0.3)), texture2D(uNoise, vec2(vOn.z * 2.6, vOn.y * 0.7 + 0.3)), turned).g;
    float flake = vSkin.y - 0.42 * smoothstep(0.15, 0.9, up) + 1.1 * (b.g - 0.5) + 0.5 * (a.r - 0.5) + 0.35 * (c.g - 0.5), bare = smoothstep(0.42, 0.47 + px * 6.0, flake), lip = bare * smoothstep(0.6, 0.45, flake);
    n.y -= (smoothstep(0.75, 1.0, k) - 0.45 * smoothstep(0.0, 0.5, k)) * 0.4 * some_ * crisp * (1.0 - 0.7 * bare);
    n = normalize(n + (c.rgb - 0.5) * 0.55 * (1.0 - 0.6 * bare) + (d.gbr - 0.5) * 0.75 * fine * (1.0 - 0.55 * bare));
    float tone = 0.36 + 0.75 * (b.g - 0.5) + 0.5 * (a.g - 0.5) + 0.3 * (c.b - 0.5) + 0.2 * rims + 0.16 * max(0.0, up) + 0.3 * sheer * (hang - 0.5);
    col = mix(uSaltA, uSaltB, clamp(tone, 0.0, 1.0));
    col = mix(col, uSaltC * (0.6 + 0.9 * c.g), 0.5 * smoothstep(0.52, 0.72, a.a + 0.3 * (b.b - 0.5)) * smoothstep(0.3, 0.8, up));
    #ifdef TINTED
    col *= mix(vec3(1.0), pow(texture2D(uTint, onMap(vAt.xz + (b.gb - 0.5) * 0.09)).rgb * 2.0, vec3(uMineral)), 0.6 + 0.4 * rims);      // (and what the water has left in it here)
    #endif
    // (its shell: slate, mottled, a line across it for every age it lay still, and the pits where its hairs were)
    vec3 shell = mix(uShellA, uShellB, clamp(0.3 + 1.1 * (b.b - 0.42) + 0.5 * (a.g - 0.5) + 0.35 * rims, 0.0, 1.0)) * (1.0 - 0.45 * smoothstep(0.62, 0.72, d.b) * fine);
    col = mix(col, shell, bare); col *= 1.0 - 0.5 * lip * (1.0 - smoothstep(0.0, 0.006, px));
    shine += bare * (hazeOf(reflect(-v, n)) * (0.1 + 0.6 * pow(1.0 - max(0.0, dot(n, v)), 4.0)) + uMoon * lit_ * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 24.0) * 0.12) * open_;
    #ifdef BODY
    // (round it the brine has left its rings: dark where it is wet, then a pale hem)
    float over = vAt.y - uMoat + 0.012 * (b.r - 0.5) + 0.006 * (c.g - 0.5); col = mix(col, uSaltB * 1.12, 0.6 * smoothstep(0.022, 0.006, abs(over - 0.014)) * (0.5 + c.g)); col *= 1.0 - 0.45 * smoothstep(0.005, -0.004, over);
    #endif
    if (far < 1.3 && uGlint > 0.0) {
      vec2 g = (w.y > 0.5 ? vOn.xz : w.x > w.z ? vOn.zy : vOn.xy) * 480.0, at = floor(g), in_ = fract(g) - 0.5; float own = dice(at); vec3 face = normalize(n + 1.1 * (vec3(own, dice(at + 7.0), dice(at + 19.0)) - 0.5));
      float some = step(0.8, dice(at + 3.0)) * smoothstep(0.34, 0.08, length(in_)) * smoothstep(0.0013, 0.0005, px) * smoothstep(1.3, 0.7, far) * (1.0 - bare) * (0.35 + rims);
      shine += some * uGlint * (uMoon * lit_ * pow(max(0.0, dot(face, normalize(v + uMoonDir))), 70.0) + uJellyColor * min(glow, 0.8) * pow(max(0.0, dot(face, normalize(v + toJ))), 50.0));
    }
  }
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * open_ + uMoon * max(0.0, dot(n, uMoonDir)) * lit_ * (0.35 + 0.65 * open_);
  L += uJellyColor * glow * mix(uJellySoft.y, 1.0, max(0.0, dot(toJ, n))) * (0.4 + 0.6 * open_);
  vec4 ground = texture2D(uGlowMap, onMap(vAt.xz)); L += ground.rgb * 2.2 * uEmit;
  col = col * L + shine;
  if (vSkin.w < 2.5) col *= 1.0 + min(0.0, vSkin.z);
  #ifdef BODY
  // --- its light, down in the seams: with a breath, and after a landing
  float ran = distance(vAt.xz, uKnock.xy) - uKnock.z, knock = uKnock.w * exp(-ran * ran * 90.0);
  if (vSkin.w < 2.5 && vSkin.z > 0.0) col += uDeep * uEmit * (vSkin.z * vSkin.z * (1.1 + b.r) + knock * vSkin.z * 2.2);
  #endif
  col = mix(col, mistLit(ground.rgb * 3.0 * uEmit), mistAt(vAt, max(0.0, vAt.y - 0.09), ground.a));
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef GLASS
  gl_FragColor.a = seen;
  #endif
}`;
const stone = (uniforms, defines = {}) => new THREE.ShaderMaterial({ name: 'grown salt', vertexShader: STONE_VERTEX, fragmentShader: STONE_FRAGMENT, uniforms, defines: { ...defines, ...(uniforms.uTint && !defines.GLASS ? { TINTED: 1 } : {}) }, ...(defines.GLASS ? { transparent: LIKENESS.transparent, depthWrite: LIKENESS.depthWrite, side: THREE.BackSide } : {}) });      // (turned over, it shows its other side)

// --- the Stillclaw
const LIMBS = 24;        // the most parts it may have
class Stillclaw {
  constructor(ctx, toWay, toBed) {
    const { land, uniforms } = ctx, random = rng(ctx.seed + 401), own = noise(rng(ctx.seed + 402)), pile = this.pile = new Pile(), { at } = land, R = (a, b) => a + (b - a) * random();
    this.body = new THREE.Group(); this.parts = {}; this.list = [this.body];
    const P = (a, r) => [cos(a) * r, sin(a) * r], root_ = land.deepRoot.find(([x, z]) => hypot(x, z) > 0.85), front = Math.atan2(root_[1], root_[0]), way = this.way = { x: cos(front), z: sin(front) };
    const ring = []; for (let a = 0; a < TAU; a += 0.1) for (const r of [0.8, 0.9]) ring.push(P(a, r)); const moat = this.moat = max(0, mostly(land, ring));
    // a part, turning at p, facing along (x, z). Everything put down until the next belongs to it, and is a piece of the crab
    const part = (name, p, x, z, of = this.body) => { const joint = new THREE.Group(), frame = new THREE.Group(); frame.position.set(...p); frame.rotation.y = Math.atan2(x, z); frame.add(joint); this.body.add(frame); frame.updateMatrixWorld(true); of.attach(frame); this.parts[name] = joint; this.list.push(joint); pile.now = [this.list.length - 1, 0, 0]; pile.mark(this.list.length - 1); return joint; };
    // (what grows on its back goes with the piece of that which it is on: its crest, or one of twelve sides)
    const onBack = (x, z) => pile.mark(hypot(x, z) < 0.36 ? 'crest' : 'side' + ((Math.atan2(z, x) / TAU + 1) * SIDES % SIDES | 0));

    // --- its back. Three rings of plates over the hill, each reaching out over the next. Where a road runs they lie flat in the ground, worn down to it (under a Warning,
    // which is drawn 4 mm up), and stop no one
    const worn = {}, NA = 144, SIDES = 12, seams = [0, 1, 2].map((t) => { const l = [], many = [7, 11, 16][t]; for (let i = 0; i < many; i++) l.push((i + R(-0.24, 0.24)) / many * TAU); return l; });
    const plate = (t, a) => { const l = seams[t]; let i = l.findIndex((s) => s > a); const hi = i < 0 ? l[0] + TAU : l[i], lo = i <= 0 ? l[l.length - 1] - (i < 0 ? 0 : TAU) : l[i - 1], u = (a - lo) / (hi - lo); return { u, wide: hi - lo, edge: min(a - lo, hi - a), own: sin(lo * 37 + t * 5) }; };
    const rise = at(0, 0) - moat, RING = [[0.02, 0.36, 1.13, 1.06], [0.31, 0.55, 1.05, 0.88], [0.48, 0.71, 0.86, 0.53]].map(([a, b, c, d]) => [a, b, moat + c * rise, moat + d * rise]), turned = (a) => abs(Math.atan2(sin(a - front), cos(a - front)));
    let last = null;
    RING.forEach(([r0, r1, high, low], t) => {
      const from = pile.n, rows = [0, 0.2, 0.42, 0.64, 0.84, 0.93, 1, 1.01, 0.93], lip = 6, covered = [];
      // (how far out it reaches each way: every plate's edge is bowed, and the foremost of its rim run out into teeth)
      const round = Array.from({ length: NA }, (_, i) => { const a = i / NA * TAU, q = plate(t, a), arch = 1 - (2 * q.u - 1) ** 2, tooth = t === 2 ? smooth(1.9, 0.7, turned(a)) : 0; return { c: cos(a), s: sin(a), edge: q.edge, own: q.own, arch, tooth, out: r1 + 0.012 * q.own + (0.045 + 0.012 * q.own) * (arch - 0.5) + tooth * 0.05 * max(0, 1 - abs(q.u - 0.62) * 2.6) ** 1.6 + 0.014 * own(a * 6, t * 9) }; });
      rows.forEach((k, j) => {
        for (let i = 0; i < NA; i++) {
          const { c, s, edge, own: mine, arch, tooth, out } = round[i], r = r0 + (out - r0) * k, past = last ? r - last[i].out : -1, shut = past > -0.01 ? 0.75 * smooth(0.05, 0.004, past) : 0, x = c * r, z = s * r, cover = smooth(ROAD - 0.02, ROAD + 0.17, toWay(x, z) - 0.07 * max(0, own(x * 5 + 7, z * 5)));      // (the salt has drifted up its sides)
          const g = at(x, z), dome = high + (low - high) * k * k + 0.012 * arch * smooth(0.1, 0.8, k) + 0.012 * own(x * 9, z * 9) + tooth * 0.024 * k ** 4;
          const tucked = last ? smooth(-0.005, -0.05, past) : 0, seam = smooth(0.02 / r, 0.004 / r, edge), under = j > lip ? [0.014, 0.034][j - lip - 1] * (t === 2 ? 1.5 : 1) : 0, flat = g + 0.0038 - 0.0004 * t - 0.0018 * smooth(0.6, 0.72, r) - (j > lip ? 0.01 : 0);
          const y = flat + (max(g + 0.004, dome) - seam * 0.012 * smooth(0.4, 0.9, cover) - under - 0.03 * tucked - flat) * cover; covered.push(last && past < -0.05 ? -1 : cover);      // (-1: right in under the plate before it, where no one sees it)
          pile.now[1] = 0.0045 * cover * (0.3 + 0.7 * k); pile.now[2] = t;
          // (salt has gathered along its edge; and it is dark just under the edge of the one before)
          pile.corner(x, y, z, r + 0.02 * own(x * 7, z * 7), j > lip ? 1.1 : 1.04 + 0.1 * mine - 0.75 * smooth(0.76, 0.97, k), (0.12 + 0.88 * cover ** 3) * max(seam * smooth(0.15, 0.4, k), j > lip + 1 ? 0.36 : j > lip ? 0.16 : 0) - shut);
        }
      });
      const cover = (j, i) => covered[j * NA + i % NA], lay = (to, j, i, step) => { const a = from + j * NA + i, b = from + j * NA + (i + step) % NA, c = a + step * NA, d = b + step * NA; to.push(a, b, c, b, d, c); }, { at: A, to: T, skin: K } = pile, still = new Set(), thinned = new Set();
      pile.thin(from, rows.length, NA);
      for (let s = 0, many = t ? SIDES : 1; s < many; s++) {
        const key = t ? 'side' + s : 'crest', flat = worn[key] ||= []; pile.mark(key);
        for (let j = 0; j < rows.length - 1; j += 2) for (let i = s * NA / many; i < (s + 1) * NA / many; i += 2) {
          let most = -1, even = true; for (let k = 0; k < 9; k++) most = max(most, cover(j + (k / 3 | 0), i + k % 3)); if (most < 0) continue;
          // (a square of four. `up` > 0.15: it stands up out of the ground. The under side of a rim that is worn down is in the ground)
          const between = [1, 3, 4, 5, 7].map((k) => from + (j + (k / 3 | 0)) * NA + (i + k % 3) % NA), four = (stands, lies) => { for (let k = 0; k < 4; k++) { const J = j + (k >> 1), I = i + (k & 1), up = max(cover(J, I), cover(J, I + 1), cover(J + 1, I), cover(J + 1, I + 1)); if (up >= 0 && (J <= lip || up > 0.02)) lay(up > 0.15 ? stands : lies, J, I, 1); } };
          if (most > 0.15) { four(pile.ix, flat); lay(pile.hull, j, i, 2); lay(pile.far, j, i, 2); }
          // (what is worn down into a road is the same from near and from far: four squares, or one where the road is so even that it neither goes under nor comes up out of it, over a Warning, and nothing shows on it)
          else {
            for (const k of between) { const a = T[k * 2], b = T[k * 2 + 1], up = (A[a * 3 + 1] + A[b * 3 + 1]) / 2 - A[k * 3 + 1]; if (up > 0.0003 || up < -0.0006 || abs(K[a * 4 + 2] + K[b * 4 + 2] - 2 * K[k * 4 + 2]) > 0.06 || abs(K[a * 4 + 1] + K[b * 4 + 1] - 2 * K[k * 4 + 1]) > 0.2) even = false; }
            if (even) { lay(flat, j, i, 2); for (const k of between) for (let m = 0; m < 3; m++) A[k * 3 + m] = (A[T[k * 2] * 3 + m] + A[T[k * 2 + 1] * 3 + m]) / 2; } else four(null, flat);
          }
          for (const k of between) (even ? thinned : still).add(k);
        }
      }
      for (const k of still) if (!thinned.has(k)) T[k * 2] = T[k * 2 + 1] = k;
      last = round;
    });
    const shell = pile.ix.length; pile.hard = true;

    // --- its claws. How far one may reach is found out: clear of the roads, and of the bed its river comes down
    const clear = (x, z, more = 0) => toWay(x, z) > ROAD + more && (hypot(x, z) < 0.86 || toBed(x, z) > 0.015 + more) && max(abs(x), abs(z)) < 1.3;
    const fit = (s, most) => {
      const ways = [];
      // (best of all it lies across the front, its point to the road, as a sleeper's hands do; else it reaches out)
      for (let t = 0.26; t < 1.3; t += 0.04) for (const r of [1.02, 0.95, 0.88, 0.83]) for (const rw of [0.74, 0.8, 0.86]) for (const part_ of [1, 0.92, 0.84, 0.76, 0.68, 0.6]) {
        const long = part_ * most, [tx, tz] = P(front + s * t, r), c = min(1, max(-1, (r * r + rw * rw - long * long) / (2 * r * rw))), w = front + s * (t + Math.acos(c)), [wx, wz] = P(w, rw), l = hypot(tx - wx, tz - wz);
        if (abs(l - long) > 0.02) continue;
        const ux = (tx - wx) / l, uz = (tz - wz) / l, across = abs(ux * sin(w + s * -0.3) - uz * cos(w + s * -0.3));
        ways.push({ score: 2.4 * long / most - 1.1 * t + 3 * across, s, t, w, long, wx, wz, ux, uz, vx: uz * s, vz: -ux * s, bow: across * long * long / 1.75 });      // (v: across it, toward the hill and the road. It bows the other way, round the hill)
      }
      return ways.sort((a, b) => b.score - a.score).find(({ long: l, wx, wz, ux, uz, vx, vz, bow }) => {
        for (let i = 0; i <= 8; i++) for (const e of [-1, 0, 1]) { const k = i / 8, o = e * l * 0.235 * min(1, 0.45 + i / 5, (8.6 - i) / 4) - bow * k * (1 - k), x = wx + ux * l * k + vx * o, z = wz + uz * l * k + vz * o; if ((i > 2 && hypot(x, z) < 0.7) || !clear(x, z)) return false; }
        return true;
      });
    };
    const sides = [1, -1].map((s) => fit(s, 0.6)).filter(Boolean).sort((a, b) => b.score - a.score); this.claws = sides;
    sides.forEach((c, i) => { if (i) Object.assign(c, fit(c.s, 0.46) || c); let most = -9; for (let k = 0; k < 0.7; k += 0.04) { const w = c.w - c.s * k, room = min(ROAD + 0.095, ...[0.46, 0.58, 0.7].map((r) => toWay(...P(w, r)))) - 0.02 * k; if (room > most) { most = room; c.from = w; } } this.claw(i ? 'small' : 'big', c, part, own); });

    // --- its legs, folded: up from under the shell to the knee and down into the moat
    this.legs = [];
    for (const s of [1, -1]) {
      const from = (sides.find((c) => c.s === s)?.w ?? front + s * 0.9) - front; let last = abs(from) - 0.02;
      for (const [far, turn] of [[0.99, 0.2], [0.85, 0.12]]) for (let a = abs(from) + 0.3; a < PI - 0.1 && this.legs.filter((l) => l.s === s).length < 3; a += 0.03) {
        if (a - last < 0.33 || this.legs.some((l) => l.s === s && abs(l.a - a) < 0.33) || ![[1, far], [0, 0.62], [0.55, 0.8], [0.25, 0.7], [0.8, 0.8 + (far - 0.8) * 0.6]].every(([k, r]) => clear(...P(front + s * (a + turn * k), r), 0.035))) continue;
        last = far > 0.9 ? a : last; this.legs.push({ s, a, far, turn });
      }
    }
    this.legs.forEach((l, i) => this.leg(i, l, front, part, own, P));

    // --- its eyes: two stalks folded down along the front of its shell, shut
    const limbs = this.list.length; this.eyes = [1, -1].map((s, i) => {
      // (out along its front until the road is clear; where another road comes up there, further back or forward)
      let x, z, ox, oz, bx, bz, room = 0; for (const f of [0.45, 0.35, 0.55, 0.25, 0.65, 0.15, 0.75]) for (let o = 0.29; o < 0.7 && room < ROAD + 0.07; o += 0.01) {
        const X = way.x * f - way.z * s * o, Z = way.z * f + way.x * s * o, l = hypot(X, Z), u = X / l * 0.25 + way.x * 0.75, v = Z / l * 0.25 + way.z * 0.75, m = X - u * 0.17 - way.z * s * 0.03, n = Z - v * 0.17 + way.x * s * 0.03, d = min(toWay(X, Z), toWay(m, n) + 0.03);      // (it, and the root of its stalk)
        if (d > room) [room, x, z, ox, oz, bx, bz] = [d, X, Z, u, v, m, n];
      }
      const r = 0.045, y = this.top(x, z) + 0.03, name = 'eye' + 'AB'[i], by = max(y - 0.01, this.top(bx, bz) + 0.004);
      const joint = part(name, [bx, by, bz], x - bx, z - bz);
      pile.loft(9, 10, (j, _, v) => { const u = j / 8, w = v * TAU, t = [bx + (x - bx) * u, by + (y - by) * u + 0.02 * sin(PI * u), bz + (z - bz) * u], q = 0.019 + 0.008 * (1 - u) ** 2 + 0.006 * u + 0.0022 * sin(u * 26), k = hypot(x - bx, z - bz); pile.corner(t[0] - (z - bz) / k * cos(w) * q, t[1] + sin(w) * q, t[2] + (x - bx) / k * cos(w) * q, u * 0.3, 0.95); });
      const ball = (n, m, size, from, to, made, bare) => pile.loft(n, m, (j, _, v) => { const e = from + (to - from) * j / (n - 1), w = v * TAU, k = size * (made === EYE ? 1 : 1 + 0.03 * own(cos(w) * 3 + j * 0.4, sin(w) * 3)); pile.corner(x + cos(w) * cos(e) * k, y + sin(e) * k, z + sin(w) * cos(e) * k, 0.2 + e * 0.02, bare, 0, made); });
      ball(8, 12, r, -PI / 2, PI / 2, EYE, 0);
      // (its lids: two caps that meet a little under its middle. Turned about the eye, they part)
      part(name + 'Lid', [x, y, z], ox, oz, joint); ball(7, 14, r * 1.1, PI / 2, -0.14, SALTED, 0.86); ball(3, 14, r * 1.1, -0.14, -0.2, SALTED, 1);
      part(name + 'Under', [x, y, z], ox, oz, joint); ball(5, 14, r * 1.07, -PI / 2, -0.12, SALTED, 0.9);
      ctx.rooted.push({ x, z, r: 0.07 });
      return { name, x, y, z, joint };
    });

    // --- crystals crown it: along the crests of its plates and on the knuckles of its claws
    const crown = [];
    const up = new THREE.Vector3(), p = new THREE.Vector3(), solid = pile.ix.length; pile.hard = false; pile.now = [0, 0.003, 2]; for (const key in worn) { pile.mark(key); for (const k of worn[key]) { pile.ix.push(k); pile.far.push(k); } }
    for (let i = 0, many = 0; i < 900 && many < 24; i++) {
      const a = R(0, TAU), r = R(0.42, 0.62), [x, z] = P(a, r); if (toWay(x, z) < ROAD + 0.1 || crown.some((c) => hypot(c[0] - x, c[1] - z) < 0.1)) continue;
      const y = this.top(x, z); crown.push([x, z]); up.set(x / r * 0.35, 1, z / r * 0.35).normalize(); onBack(x, z); pile.cluster(p.set(x, y, z), up, R(0.035, 0.07) * (many % 4 ? 1 : 1.8), 3 + (random() * 4 | 0), random); many++;
    }
    // and where brine has run off its edge for an age, the salt hangs from it
    pile.small = true; for (let k = 0, many = 0; k < shell && many < 44; k += 3 * (7 + (random() * 40 | 0))) {
      const c = pile.ix[k], x = pile.at[c * 3], y = pile.at[c * 3 + 1], z = pile.at[c * 3 + 2], r = hypot(x, z); if (r < 0.68 || pile.part[c * 3 + 2] !== 2 || pile.skin[c * 4 + 2] < 0.28 || y < at(x, z) + 0.02) continue;
      const long = R(0.015, 0.06), thick = 0.004 + long * 0.12; many++; onBack(x, z); pile.loft(4, 3, (j, _, v) => { const u = j / 3, q = thick * (1 - u) ** 0.8 + 0.0008; pile.corner(x + cos(v * TAU) * q, y + 0.008 - u * long, z + sin(v * TAU) * q, u * long, 0); });
    }
    for (const k of this.knuckles) { pile.now = [k.part, 0, 0]; pile.mark(k.part); pile.cluster(p.set(k.x, k.y, k.z), up.set(k.nx, 1, k.nz).normalize(), k.long, 4, random); }
    for (let r = 0.1; r < 0.72; r += 0.16) ctx.rooted.push(...Array.from({ length: Math.ceil(r * 14) }, (_, i, { length } = { length: Math.ceil(r * 14) }) => { const [x, z] = P(i / length * TAU, r); return { x, z, r: 0.12 }; }));

    // --- and what lives on it. Barnacles, a few together on whatever lies flat enough: as it breathes in, each draws its lid down and a little plume comes up;
    // and weed in its seams, and hanging in the brine from its edge
    pile.now = [0, 0, 0]; const e = new THREE.Vector3(), g = new THREE.Vector3(), homes = []; let since = 0;
    for (let i = 0; i < 6000 && homes.length < 40; i++) {
      const k = (random() * solid / 3 | 0) * 3, a = pile.ix[k] * 3, b = pile.ix[k + 1] * 3, c = pile.ix[k + 2] * 3, A = pile.at, y = A[a + 1]; if (y < moat + 0.025 || pile.skin[a / 3 * 4 + 3] !== SALTED || pile.skin[a / 3 * 4 + 2] > 0.28 || pile.part[a] >= limbs || y < at(A[a], A[a + 2]) + 0.03) continue;
      e.set(A[b] - A[a], A[b + 1] - y, A[b + 2] - A[a + 2]); g.set(A[c] - A[a], A[c + 1] - y, A[c + 2] - A[a + 2]); e.cross(g).normalize(); if (e.y < 0.62) continue;
      p.set(A[a], y, A[a + 2]); let near = 9; for (const h of homes) near = min(near, h.distanceTo(p)); if (near < 0.016 || (homes.length % 6 && since++ < 300 ? near > 0.055 : near < 0.055)) continue; since = 0;      // (a few together, then a few somewhere else; or sooner, if there is no more room by these)
      const r = R(0.006, 0.0125), h = r * R(0.8, 1.2), x = p.x, z = p.z, who = pile.part[a], lift = pile.part[a + 1], ring_ = pile.part[a + 2]; homes.push(p.clone()); pile.now = [who, lift, ring_]; if (who) pile.mark(who); else onBack(x, z);
      const ring = (rows, light_) => pile.loft(rows.length, 6, (j, m, v) => { const [q, up_] = rows[j], w = v * TAU, s = q * r * (1 + (m % 2 ? 0.1 : -0.08) * (q > 0.6 ? 1 : 0)); pile.corner(x + cos(w) * s + e.x * up_ * h, y + e.y * up_ * h, z + sin(w) * s + e.z * up_ * h, 0.3 + up_ * h, 0, light_, SALTED); });
      ring([[1.35, -0.3], [0.95, 0.5], [0.64, 1], [0.5, 0.3]], 0); pile.now = [who, lift - 0.5 * h, ring_]; ring([[0.52, 0.86], [0.02, 0.98]], 0);
      pile.now = [who, lift + 1.25 * h, ring_]; pile.strands(p.set(x, y - 0.2 * h, z), g.set(0, 1, 0), r * 1.35, 3, r * 0.15, 0.45, 0.05, 1, random, 3);
    }
    pile.small = false; for (let i = 0, many = 0; i < 9000 && many < 20; i++) {
      const c = pile.ix[random() * shell | 0], x = pile.at[c * 3], y = pile.at[c * 3 + 1], z = pile.at[c * 3 + 2], r = hypot(x, z); if (pile.skin[c * 4 + 2] < 0.7 || r < 0.35 || y < at(x, z) + 0.025) continue;
      pile.now = [0, pile.part[c * 3 + 1], pile.part[c * 3 + 2]]; many++; onBack(x, z); pile.strands(p.set(x, y, z), g.set(x / r * 0.55, 0.45, z / r * 0.55), R(0.025, 0.055), 4, 0.0022, 0.35, r > 0.68 ? 1.5 : 0.75, 0, random);
    }

    // --- all of it, once as it is and once more in the brine: of that, only what lies out in it
    const mine = { uPose: { value: Array.from({ length: LIMBS }, () => new THREE.Matrix4()) }, uKnock: { value: new THREE.Vector4(0, 0, 0, 0) }, uMoat: { value: moat } };
    this.uniforms = mine; this.rest = this.list.map((o) => { o.updateWorldMatrix(true, false); return o.matrixWorld.clone().invert(); });
    this.all = { ...uniforms, ...mine }; this.geometry = pile.geometry(); this.geometry.setAttribute('aPart', new THREE.BufferAttribute(pile.part.slice(0, pile.n * 3), 3));
    const ix = this.glassy = [], A = pile.at, out = (from, k, to) => { for (; k < to; k += 3) { const q = from[k] * 3; if (hypot(A[q], A[q + 2]) > 0.55 && A[q + 1] > moat - 0.02 && pile.skin[from[k] * 4 + 3] < EYE) ix.push(from[k], from[k + 1], from[k + 2]); } };
    out(pile.hull, 0, pile.hull.length);
    this.sleep();
  }
  // the top of its shell at (x, z), from the corners put down so far
  top(x, z) { let y = -9; const { at: A, n } = this.pile; for (let k = 0; k < n * 3; k += 3) { const a = A[k] - x, b = A[k + 2] - z; if (A[k + 1] > y && a * a + b * b < 1e-3) y = A[k + 1]; } return y; }

  claw(name, c, part, own) {
    const { pile, moat } = this, { long: L, ux, uz, vx, vz, wx, wz, bow } = c, hw = L * 0.25, hh = L * 0.2, big = name === 'big';
    let row; const lay = (rows, sides, t0, t1, edges, made) => pile.loft(rows, sides, (j, i, v) => {
      const k = j / (rows - 1), t = t0 + (t1 - t0) * k, [o, n, h, y] = i ? row : row = edges(t, k), w = v * TAU, C = cos(w), S = sin(w), lat = (o + n) / 2 + (n - o) / 2 * Math.sign(C) * abs(C) ** 0.9, off = -0.6 * bow * t * (1 - t), x0 = wx + ux * t * L + vx * off, z0 = wz + uz * t * L + vz * off;
      // (lumps, a keel along the top, and warts of salt)
      const lump = 0.09 * own(t * 7 + (big ? 3 : 9), v * 6) + 0.16 * max(0, own(t * 16, v * 14 + 5) - 0.12) + (S > 0 ? 0.12 * max(0, 1 - abs(C) * 3) : 0), H = h * (S > 0 ? 1 : 0.8) * Math.sign(S) * abs(S) ** 0.85 * (1 + lump), X = lat * hw * (1 + 0.5 * lump);
      pile.corner(x0 + vx * X, moat + y * hh + H * hh + 0.1 * X * (big ? 1 : -0.6), z0 + vz * X, t * L + 0.012 * own(t * 9, v * 5), made + 0.25 * abs(C) + 0.6 * smooth(0.62, 0.86, t));      // (the ends of its fingers are worn bare, and dark)
    });
    // the arm it hangs from: out of the shell, a knob, and the wrist
    const ox = cos(c.from), oz = sin(c.from), bx = ox * 0.5 - ux * 0.05, bz = oz * 0.5 - uz * 0.05, by = moat + 0.015, arm = part(name + 'Arm', [bx, by, bz], wx - bx, wz - bz), turn = new THREE.Vector3();
    pile.loft(10, 11, (j, i, v) => {
      const k = j / 9, w = v * TAU, m = 1 - k, x = m * m * bx + 2 * m * k * (bx + ox * 0.17) + k * k * (wx + ux * 0.04), z = m * m * bz + 2 * m * k * (bz + oz * 0.17) + k * k * (wz + uz * 0.04), y = by + 0.03 * sin(PI * k) - 0.03 * k, q = hw * (0.4 + 0.2 * Math.exp(-(((k - 0.62) / 0.17) ** 2)) - 0.1 * k) * (1 + 0.14 * own(k * 9, v * 7));
      turn.set(wx + ux * 0.04 - bx, 0, wz + uz * 0.04 - bz).normalize(); pile.corner(x - turn.z * cos(w) * q, y + sin(w) * q * 0.92, z + turn.x * cos(w) * q, k * 0.3, 0.55);
    });
    const hand = part(name, [wx, moat + 0.02, wz], ux, uz, arm), at = this.list.length - 1;
    // the palm, going on into the finger that does not move: [its outer edge, its inner, half its height, where its middle lies]
    lay(32, 16, -0.02, 1, (t) => {
      const back = 0.42 + 0.58 * smooth(-0.02, 0.2, t), tip = smooth(0.46, 1, t), web = smooth(0.42, 0.5, t), o = -back * (1 - 0.8 * tip ** 1.7), n = (0.5 + 0.5 * smooth(0, 0.2, t)) * (1 - web) + web * (-0.34 + 0.24 * tip ** 2 + 0.06 * abs(sin(t * 40)) * smooth(1, 0.8, t)), end = t > 0.95 ? 0.25 + 0.75 * (1 - t) / 0.05 : 1;
      return [o, max(o + 0.05, n), (0.55 + 0.5 * smooth(0, 0.2, t)) * (1 - 0.5 * smooth(0.36, 0.56, t)) * (1 - 0.6 * smooth(0.6, 1, t)) * end, 0.26 - 0.42 * smooth(0.55, 1, t)];
    }, 0.72);
    // and the one that does
    part(name + 'Thumb', [wx + ux * 0.44 * L + vx * hw * 0.5, moat + 0.02, wz + uz * 0.44 * L + vz * hw * 0.5], ux, uz, hand);
    lay(20, 12, 0.4, 0.98, (t, k) => {
      const end = k > 0.93 ? 0.2 + 0.8 * (1 - k) / 0.07 : 1, o = 0.2 + 0.4 * sin(PI * min(1, k * 1.08)) - 0.12 * k ** 2, n = 0.92 + 0.36 * sin(PI * min(1, k * 1.25)) - 0.72 * k ** 2.2;
      return [o - 0.06 * abs(sin(t * 37)) * k * (1 - k) * 3, max(o + 0.07, n), (0.62 - 0.34 * k) * end * (0.7 + 0.3 * smooth(0, 0.15, k)), 0.34 + 0.16 * sin(PI * k) - 0.5 * k * k];
    }, 0.8);
    (this.knuckles ||= []).push({ part: at, x: wx + ux * L * 0.2 - vx * hw * 0.3, y: moat + hh * 1.05, z: wz + uz * L * 0.2 - vz * hw * 0.3, nx: -ux * 0.4, nz: -uz * 0.4, long: L * 0.13 }, { part: at, x: wx + ux * L * 0.34 + vx * hw * 0.35, y: moat + hh * 1.02, z: wz + uz * L * 0.34 + vz * hw * 0.35, nx: vx * 0.3, nz: vz * 0.3, long: L * 0.08 });
  }

  leg(i, { s, a, far, turn }, front, part, own, P) {
    const { pile, moat } = this, g = far - 0.85, line = new THREE.CatmullRomCurve3([[0, 0.5, 0], [0.1, 0.64, 0.01], [0.38, 0.755 + 0.15 * g, 0.125], [0.43, 0.77 + 0.2 * g, 0.142], [0.48, 0.782 + 0.25 * g, 0.143], [0.63, 0.81 + 0.42 * g, 0.108], [0.67, 0.818 + 0.5 * g, 0.092], [1, far, -0.05]].map(([k, r, y]) => { const [x, z] = P(front + s * (a + turn * k), r); return new THREE.Vector3(x, moat + y, z); }), false, 'chordal'), p = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Vector3(), [hx, hz] = P(front + s * a, 0.6), [kx, kz] = P(front + s * (a + turn), far);
    part('leg' + i, [hx, moat + 0.1, hz], kx - hx, kz - hz);
    pile.loft(22, 9, (j, c, v) => {
      const k = j / 21, w = v * TAU, q = 0.039 * (0.8 + 0.4 * sin(PI * min(1, k * 1.9))) * (1 - 0.35 * smooth(0.46, 0.5, k)) * (1 - 0.8 * smooth(0.66, 1, k)) * (1 + 0.3 * Math.exp(-(((k - 0.5) / 0.03) ** 2)) + 0.28 * Math.exp(-(((k - 0.68) / 0.025) ** 2))) * (1 + 0.12 * own(k * 9 + i * 3, v * 6));      // (a knob at each joint)
      if (!c) { line.getPoint(k, m); line.getTangent(k, t); n.set(-t.z, 0, t.x).normalize(); b.crossVectors(n, t).normalize(); if (b.y < 0) b.negate(); }
      p.copy(m).addScaledVector(n, cos(w) * q * 0.72).addScaledVector(b, sin(w) * q * (sin(w) > 0 ? 1.25 : 1)); pile.corner(p.x, p.y, p.z, k * 0.42, 0.52 + 0.2 * abs(cos(w)));
    });
  }

  // the shape it has now, for its shader
  pose() { this.body.updateMatrixWorld(true); this.list.forEach((o, i) => this.uniforms.uPose.value[i].multiplyMatrices(o.matrixWorld, this.rest[i])); }
  sleep() { this.t = 0; this.stirs = []; this.uniforms.uKnock.value.set(0, 0, 0, 0); this.act(); }
  // it stirs, once more than before
  stir() { this.stirs.push(this.t); }
  act() {
    const { parts } = this, eased = (from, to, t) => smooth(from, to, t), held = (t, up, stay, down) => eased(0, up, t) * (1 - eased(up + stay, up + stay + down, t));
    for (const o of this.list) { o.rotation.set(0, 0, 0); o.position.set(0, 0, 0); }
    this.open = 0;
    this.stirs.forEach((from, i) => {
      const t = this.t - from, big = i % 2 === 0 ? 'big' : 'small', eyes = i === 0 ? ['eyeA'] : i === 1 ? ['eyeB'] : ['eyeA', 'eyeB'];
      // the claw lifts a little, slides in, and lies down heavier than it lay
      const lift = held(t, 1.4, 0.2, 1.1), down = eased(1.6, 2.9, t);
      for (const n of i < 2 ? [big] : ['big', 'small']) if (parts[n]) { parts[n].rotation.x -= 0.09 * lift - 0.035 * down; parts[n].rotation.z += 0.05 * down; parts[n].position.y += 0.012 * lift - 0.006 * down; parts[n].position.z -= 0.012 * down; parts[n + 'Thumb'].rotation.x -= 0.1 * held(t - 0.5, 0.8, 0.1, 0.7); }
      this.legs.forEach((l, k) => { parts['leg' + k].rotation.x -= 0.03 * held(t - 0.25 * k, 0.9, 0.1, 1.2) * (i === 2 ? 1.6 : 0.6); });
      eyes.forEach((e, k) => { const o = held(t - 2.2 - 0.35 * k, 1.5, 2.2 + 0.6 * i, 1.1); this.open = max(this.open, o); parts[e + 'Lid'].rotation.x -= (0.42 + 0.08 * i) * o; parts[e + 'Under'].rotation.x += 0.2 * o; parts[e].position.y += 0.004 * o; });
    });
    this.pose();
  }
  update(dt) {
    const { uKnock } = this.uniforms;
    this.t += dt;
    uKnock.value.z += dt * 0.55; uKnock.value.w *= Math.exp(-dt * 1.5);
    if (this.stirs.length && this.t - this.stirs[this.stirs.length - 1] < 9) this.act();
  }
  knock(p, hard) { this.uniforms.uKnock.value.set(p.x, p.z, 0, min(1.2, 0.5 + hard * 3)); }
}

// --- the towers: salt that has come up round a spring, a lump on a lump, wide at its foot and leaning
// what one is `y` m up it, all the way round: where its middle has got to, how thick it is, and how far it still follows the ground
function ringOf(own, { x, z, h, r, lx, lz, n, hug = 0.05 }, y) {
  const u = min(1, y / h), l = u ** 1.4;
  return { y, x: x + lx * l + r * 0.7 * own(y * 5 + n, 4), z: z + lz * l + r * 0.7 * own(y * 5 + n, 9), q: 1 - 0.5 * u ** 1.3 + 0.3 * own(y * 6 + n * 7, n) + 1.25 * Math.exp(-y / (0.022 + 0.09 * h)), foot: Math.exp(-y / hug) };
}
// where the skin of one is, `w` round that. `k`: how much of its width is left (its top draws it in), `up`: m above that row, `rough`: how lumpy (a top is smoother). Its `holes` ([{ y, w }]) draw it in too
function skinOf(at, own, { y: y0, r, h, n, holes }, R, w, k = 1, up = 0, rough = 1) {
  const { y } = R, c = cos(w), s = sin(w), lump = sin(PI * ((y / (0.055 + 0.055 * h) + 0.8 * own(c * 0.8 + n, s * 0.8 + y * 3) + 9) % 1));
  let q = r * k * max(0.24, R.q + rough * (0.55 * own(c * 1.3 + y * 7 + n * 3, s * 1.3 - y * 4) + 0.16 * own(c * 2.4 + n, s * 2.4 + y * 14) + 0.17 * (lump - 0.6)));
  if (holes) for (const o of holes) if (abs(y - o.y) < 0.08) q -= 0.04 * o.size * Math.exp(-((Math.atan2(sin(w - o.w), cos(w - o.w)) * r / 0.03) ** 2) - ((y - o.y) / 0.03) ** 2);
  const X = R.x + c * q, Z = R.z + s * q;
  return [X, y0 + y + up + (R.foot > 0.003 ? (at(X, Z) - 0.02 - y0) * R.foot : 0), Z, y * 1.3 + 0.03 * own(c + n, s)];
}
// how one ends, a row at a time: how far up (in half its width there), how much of its width is left, how dark, and how far over it leans
const TOPS = {
  round: [[0.3, 0.98], [0.66, 0.87], [0.94, 0.66], [1.1, 0.38], [1.16, 0.02]],
  knob: [[0.22, 0.84], [0.5, 1.12], [0.9, 1.4], [1.3, 1.44], [1.68, 1.22], [1.94, 0.8], [2.04, 0.38], [2.06, 0.02]],
  broken: [[0.5, 0.97], [0.62, 0.86], [0.5, 0.7, -0.3], [0.05, 0.52, -0.65], [-0.2, 0.02, -0.85]],
  lip: [[0.24, 1.12], [0.46, 1.24], [0.6, 1.1], [0.46, 0.78, -0.2], [0.36, 0.02, -0.35]],
  bent: [[0.6, 0.97, 0, 0.12], [1.2, 0.9, 0, 0.42], [1.7, 0.78, 0, 0.86], [2.05, 0.6, 0, 1.32], [2.2, 0.36, 0, 1.66], [2.2, 0.02, 0, 1.86]],
}, KINDS = Object.keys(TOPS);
// `sides` round it, a row every `step` m up to where its top begins
function tower(pile, at, own, t, sides, step) {
  const top = TOPS[t.top], e = min(t.r * 0.5, t.h * 0.3), body = t.h - e * max(...top.map(([up]) => up)), n = Math.ceil(body / step) + 1, C = cos(t.turn), S = sin(t.turn); let R;
  return pile.loft(n + top.length, sides, (j, i, v) => {
    const w = v * TAU, [up, k, dark = 0, lean = 0] = top[j - n] || [0, 1];
    if (!i) { R = ringOf(own, t, j < n ? body * j / (n - 1) : body + max(0, up) * e); R.x += C * e * lean; R.z += S * e * lean; }
    // (a broken one has gone through aslant, and not cleanly)
    pile.corner(...skinOf(at, own, t, R, w, k, j < n || t.top !== 'broken' ? 0 : e * k * (cos(w - t.turn) + 0.9 * own(cos(w) * 2.3 + t.n, sin(w) * 2.3)) + min(0, up) * e, j < n ? 1 : t.top === 'broken' ? 0.8 : 0.5), 0, dark);
  });
}
// Two that have grown into one: up from a foot at `t`, over, and down to the other at `o`. What it is `u` of the way along, and where its skin is, `w` round that
function spanOf(own, t, o, u) {
  const dx = o.x - t.x, dz = o.z - t.z, l = hypot(dx, dz), n = [-dz / l, 0, dx / l], way = (u) => { const c = cos(PI * u), s = sin(PI * u), k = 0.5 - 0.5 * Math.sign(c) * abs(c) ** 0.7 + t.lean * s * s; return [t.x + dx * k, t.y + (o.y - t.y) * u + t.h * s ** 0.75, t.z + dz * k]; };
  const a = way(max(0, u - 0.01)), b = way(min(1, u + 0.01)), m = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), [x, y, z] = [0, 1, 2].map((i) => (b[i] - a[i]) / m), up = t.h * sin(PI * u) ** 0.75;
  return { u, up, base: t.y + (o.y - t.y) * u, mid: way(u), n, b: [y * n[2], z * n[0] - x * n[2], -y * n[0]], q: (t.r + (o.r - t.r) * u) * (0.74 + 0.4 * own(u * 6 + t.n, t.n) + 1.25 * Math.exp(-up / (0.022 + 0.09 * t.h))), foot: Math.exp(-up / 0.05) };
}
function spanSkin(at, own, t, { u, up, base, mid, n, b, q, foot }, w) {
  const c = cos(w), s = sin(w), k = q * (1 + 0.7 * own(c * 1.3 + u * 9 + t.n * 3, s * 1.3 - u * 5) + 0.3 * own(c * 3.1 + t.n, s * 3.1 + u * 21)), X = mid[0] + (n[0] * c + b[0] * s) * k, Z = mid[2] + (n[2] * c + b[2] * s) * k;
  return [X, mid[1] + b[1] * s * k + (foot > 0.003 ? (at(X, Z) - 0.02 - base) * foot : 0), Z, up * 1.3 + 0.03 * own(c + t.n, s)];
}
function arch(pile, at, own, t, o, sides, rows) { let R; return pile.loft(rows, sides, (j, i, v) => { if (!i) R = spanOf(own, t, o, j / (rows - 1)); pile.corner(...spanSkin(at, own, t, R, v * TAU)); }); }
// a foot goes into the ground all the way round: where the ground falls away between two of its corners, both go down after it
function settle({ at: A }, at, from, sides) {
  for (let i = 0; i < sides; i++) {
    const a = (from + i) * 3, b = (from + (i + 1) % sides) * 3; let over = 0; for (let k = 0; k < 1; k += 0.0625) over = max(over, A[a + 1] + (A[b + 1] - A[a + 1]) * k + 0.008 - at(A[a] + (A[b] - A[a]) * k, A[a + 2] + (A[b + 2] - A[a + 2]) * k));
    A[a + 1] -= over; A[b + 1] -= over;
  }
}

// --- the Shy: small pale things that live in the holes of the towers. Each stands a little way out of its own with its gills spread, and looks about; whatever comes
// by, the jelly or a bug, or lands near, and it is gone. When all has been quiet a while it puts its face out, thinks about it, and comes the rest of the way
class Shy {
  constructor(root, material, homes, random) {
    const pile = new Pile(), n = homes.length, p = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(), m = new THREE.Matrix4();
    pile.mark(0); pile.hard = true; const body = [[-0.022, 0.006], [-0.002, 0.0085], [0.01, 0.0108], [0.0185, 0.0104], [0.0245, 0.0068], [0.0268, 0.0004]];
    pile.loft(body.length, 9, (j, _, v) => pile.corner(cos(v * TAU) * body[j][1] * 1.12, sin(v * TAU) * body[j][1], body[j][0], j / 14, 0, 0.8, ALIVE));
    // (three leaves of gill either side, standing up like a crown, and two black beads of eyes)
    for (const s of [1, -1]) {
      for (let i = 0; i < 3; i++) { const a = 0.3 + 0.52 * i; pile.loft(4, 3, (j, _, v) => { const u = j / 3, l = 0.0185 - 0.0025 * abs(i - 1), r = 0.0046 * sin(PI * min(1, u * 0.86 + 0.14)) ** 0.8, q = [cos(v * TAU) * r, sin(v * TAU) * r * 0.35]; pile.corner(s * (0.0075 + cos(a) * l * u - sin(a) * q[0]), 0.002 + sin(a) * l * u + cos(a) * q[0], 0.012 - 0.011 * u * u + q[1], 0.35 + 0.65 * u, 0, 1, ALIVE); }); }
      pile.hard = false; pile.small = true; pile.loft(4, 5, (j, _, v) => { const e = PI * (j / 3 - 0.5), r = 0.0034; pile.corner(s * 0.0062 + cos(v * TAU) * cos(e) * r, 0.003 + sin(e) * r, 0.02 + sin(v * TAU) * cos(e) * r, 0, 1, 1, ALIVE); }); pile.hard = true;
    }
    const g = pile.geometry(); g.setAttribute('aLit', new THREE.Float32BufferAttribute(Array.from({ length: pile.n * 3 }, (_, i) => [0.9, 0.5, 0][i % 3]), 3)); withFar(g, pile);
    this.out = new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 2 }, () => random()), 2); this.out.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aOut', this.out);
    this.mesh = new THREE.InstancedMesh(g, material, n); this.mesh.name = 'the Shy'; this.mesh.userData.noCollide = this.mesh.userData.noCameraFade = true; root.add(this.mesh);
    this.homes = homes; this.wait = new Float32Array(n); this.turn = 0; this.grades = new Grades(this.mesh, pile, SMALL, homes.map(({ p }) => [...p, ...p]));
    homes.forEach((h, i) => { d.set(...h.d); m.lookAt(d, p.set(0, 0, 0), THREE.Object3D.DEFAULT_UP); q.setFromRotationMatrix(m); this.mesh.setMatrixAt(i, m.compose(p.set(...h.p), q, one.setScalar(h.size))); this.out.array[i * 2] = 1; });
  }
  update(dt, p, bugs) {
    const { homes, wait, out } = this, n = homes.length, o = out.array; this.turn = (this.turn + 1) % 6;
    for (let i = 0; i < n; i++) {
      const h = homes[i].p; let near = (p.x - h[0]) ** 2 + (p.y + 0.05 - h[1]) ** 2 + (p.z - h[2]) ** 2 < 0.05;
      if (!near && i % 6 === this.turn) for (const e of bugs) if (!e.dead && (e.pos.x - h[0]) ** 2 + (e.pos.y - h[1]) ** 2 + (e.pos.z - h[2]) ** 2 < 0.04) near = true;
      if (near) wait[i] = 0.9 + 1.8 * o[i * 2 + 1]; else if ((wait[i] -= dt) < -5 - 11 * o[i * 2 + 1]) wait[i] = 0.5;      // (left alone they draw in now and then, and look out again)
      const to = wait[i] > 0 ? 0 : wait[i] > -1.4 ? 0.55 : 1; o[i * 2] += (to - o[i * 2]) * min(1, dt * (to ? 3.5 : 16));
    }
    out.needsUpdate = true;
  }
  scare(p, r) { this.homes.forEach((h, i) => { if (hypot(p.x - h.p[0], p.y - h.p[1], p.z - h.p[2]) < r) this.wait[i] = 1.6 + 3 * this.out.array[i * 2 + 1]; }); }
}

// --- the Stopped. Each block is a handful of flat faces (PLANES at most); the shader is told where they lie, and all the rest it works out
const BLOCKS = 4, PLANES = 12, AGAIN = 20;      // (AGAIN: s before one will answer again)
const STOPPED_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aBlock; uniform vec4 uHeart[${BLOCKS}]; uniform float uWorn[${BLOCKS}];
varying vec3 vAt, vN; flat varying int vBlock;
void main() {
  vBlock = int(aBlock + 0.5); vec4 h = uHeart[vBlock];
  // (once its third is awake, water has gone over it: a little is gone from its sides, and more from its top)
  vAt = position; vAt.xz = mix(vAt.xz, h.xz, 0.07 * uWorn[vBlock]); vAt.y -= 0.05 * uWorn[vBlock] * max(0.0, vAt.y - h.w); vN = normal;
  vec4 mvPosition = viewMatrix * vec4(vAt, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const STOPPED = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${SKY}
uniform vec3 uSaltA, uSaltB, uIce;
uniform vec4 uPlane[${BLOCKS * PLANES}];      // each face: which way it looks, how far out it lies
uniform vec4 uHeart[${BLOCKS}];                // the middle of the jelly's bell, and how high the ground is there
uniform mat4 uInto[${BLOCKS}];                 // from the shore to the jelly: its bell is 1 across its half
uniform vec4 uMake[${BLOCKS}], uHang[${BLOCKS}]; uniform vec3 uTint[${BLOCKS}];   // how tall its bell, how long its arms, how square it is, how many threads; how its arms trail (x, z), how big its eyes, its own number
uniform float uWorn[${BLOCKS}], uAnswer[${BLOCKS}], uPer[${BLOCKS}];              // how worn, how bright its answer, and metres to a jelly's own measure
varying vec3 vAt, vN; flat varying int vBlock;
vec4 grain(vec3 p, vec3 w) { return texture2D(uNoise, p.xz) * w.y + texture2D(uNoise, p.xy + 0.37) * w.z + texture2D(uNoise, p.zy + 0.71) * w.x; }
float hash(float a) { return fract(sin(a * 91.17) * 4375.5); }
// how far p is from the jelly: x, and what of it is nearest: y (0 bell, 1 arm, 2 thread)
vec2 jelly(vec3 p, vec4 k, vec4 g) {
  float low = max(0.0, -p.y); p.xz -= g.xy * low * low;
  float square = pow(pow(abs(p.x), 4.0) + pow(abs(p.z), 4.0), 0.25), rad = mix(length(p.xz), square, k.z), ang = atan(p.z, p.x);
  float out_ = (length(vec2(rad * (1.0 + 0.4 * low), p.y / k.x)) - 1.0) * 0.75, in_ = (length(vec2(rad, (p.y + 0.14) / (k.x * 0.9))) - 0.88) * 0.75, bell = max(max(out_, -in_), -p.y - 0.2 - 0.06 * cos(ang * 12.0));
  float a = mod(ang + 0.7854, 1.5708) - 0.7854, len = length(p.xz), s = clamp(low / k.y, 0.0, 1.0); vec2 f = len * vec2(cos(a), sin(a));
  float arm = length(vec2(f.x - 0.2 - 0.12 * sin(p.y * 1.9 + g.w), f.y + 0.05 * sin(p.y * 6.0))) - (0.17 * (1.0 - s) + 0.02) * (1.0 + 0.38 * sin(p.y * 13.0 + a * 5.0)); arm = max(arm * 0.6, max(p.y - 0.45, -p.y - k.y));
  float turn = 6.28318 / k.w, id = floor(ang / turn + 0.5); a = ang - id * turn; f = len * vec2(cos(a), sin(a)); float run = k.y * (0.75 + 0.5 * hash(id + g.w));
  float thread = length(vec2(f.x - 0.84 + 0.1 * low - 0.09 * sin(p.y * 2.6 + id * 2.1), f.y - 0.1 * sin(p.y * 2.1 + id * 4.0) * min(1.0, low))) - 0.03 * (1.0 - 0.5 * low / run); thread = max(thread * 0.7, max(p.y + 0.05, -p.y - run));
  return bell < arm && bell < thread ? vec2(bell, 0.0) : arm < thread ? vec2(arm, 1.0) : vec2(thread, 2.0);
}
void main() {
  ${CLEAR}
  #include <logdepthbuf_fragment>
  int b = vBlock, from = b * ${PLANES}; vec3 eye = cameraPosition - vAt, v = normalize(eye), n0 = normalize(vN); float far = length(eye), px = max(length(dFdx(vAt)), length(dFdy(vAt))), worn = uWorn[b], up = vAt.y - uHeart[b].w;
  vec3 w = pow(abs(n0), vec3(4.0)); w /= w.x + w.y + w.z; vec4 a = grain(vAt * 2.3, w), c = grain(vAt * 9.0, w), d = grain(vAt * 29.0, w);
  // --- how near the next face is: its edges are rounded, and rounder where water has been
  float edge = 1.0; vec3 next = n0;
  for (int i = 0; i < ${PLANES}; i++) { vec4 q = uPlane[from + i]; float k = dot(q.xyz, n0); if (k > 0.995 || dot(q.xyz, q.xyz) < 0.5) continue; float gap = (q.w - dot(q.xyz, vAt)) / sqrt(1.0 - k * k); if (gap < edge) { edge = gap; next = q.xyz; } }
  float round_ = 0.0045 + 0.012 * worn + 0.004 * (c.g - 0.5); vec3 n = normalize(mix(n0 + next, n0, 0.5 + 0.5 * smoothstep(0.0, round_, edge)) + (c.rgb - 0.5) * 0.13 + (a.rgb - 0.5) * 0.16);
  // (its answer is in the player's own colour, but nothing here is ever pink, which is what the corruption is: a pink jelly is answered in bone)
  vec3 reply = mix(uJellyColor, vec3(0.8, 0.76, 0.66) * max(uJellyColor.r, uJellyColor.b), smoothstep(0.02, 0.2, min(uJellyColor.r, uJellyColor.b) - uJellyColor.g));
  // --- into it: the ray bends at the face, and goes on to whichever face is behind
  vec3 r = refract(-v, n, 0.76), back = n0; float t1 = 9.0, t2 = 9.0;
  for (int i = 0; i < ${PLANES}; i++) { vec4 q = uPlane[from + i]; float k = dot(q.xyz, r); if (k < 0.001) continue; float t = max(0.0, q.w - dot(q.xyz, vAt)) / k; if (t < t1) { t2 = t1; t1 = t; back = q.xyz; } else t2 = min(t2, t); }
  vec3 light = mix(uUnder, uSky, 0.75) * uNight + uMoon * 0.55, floor_ = uSaltA * light * 0.55, on = dot(back, r) < 0.65 ? reflect(r, back) : r;      // (a face met too flatly throws it back in)
  vec3 inside = mix(floor_, hazeOf(on) * 1.15 + uIce * 0.02, smoothstep(-0.25, 0.25, on.y)) * (0.75 + 0.5 * hash(dot(back, vec3(3.1, 7.7, 5.3)))); inside += light * 0.1 * smoothstep(0.004 + px, 0.0, t2 - t1);
  // --- the jelly
  vec3 o = (uInto[b] * vec4(vAt, 1.0)).xyz, dir = normalize(mat3(uInto[b]) * r); float per = uPer[b], end = t1 / per, mid = dot(vec3(0.0, -0.7, 0.0) - o, dir), miss = length(o + dir * mid - vec3(0.0, -0.7, 0.0)), t = end, answer = uAnswer[b];
  if (miss < 2.7) {
    float s = max(0.0, mid - sqrt(7.3 - miss * miss)); vec2 k = vec2(1.0); vec4 make = uMake[b], hang = uHang[b];
    for (int i = 0; i < 34; i++) { k = jelly(o + dir * s, make, hang); if (k.x < 0.012 || s > end) break; s += k.x; }
    if (k.x < 0.03 && s < end) {
      vec3 p = o + dir * s; const vec2 e = vec2(0.02, 0.0); vec3 g = normalize(vec3(jelly(p + e.xyy, make, hang).x, jelly(p + e.yxy, make, hang).x, jelly(p + e.yyx, make, hang).x) - k.x + 1e-5); t = s;
      float ang = atan(p.z, p.x), thin = 1.0 - abs(dot(g, dir)), lit_ = 0.35 + 0.5 * g.y + 0.25 * thin; vec3 col = uTint[b];
      if (k.y < 0.5) {
        col *= 0.62 + 0.5 * smoothstep(0.35, 0.95, abs(sin(ang * 8.0))) * smoothstep(1.0, 0.75, p.y / make.x) + 0.7 * smoothstep(0.02, -0.12, p.y);
        // (its eyes, half shut)
        float side = abs(ang) - 0.44, high = p.y - make.x * 0.42; vec2 q = vec2(side * length(p.xz), high) / hang.z; float r2 = dot(q, q); if (r2 < 1.0) col = q.y > -0.04 ? col * 0.8 : mix(vec3(0.012, 0.02, 0.035), vec3(0.3, 0.36, 0.42), smoothstep(0.12, 0.05, length(q - vec2(-0.3, -0.26))));
      } else col *= k.y < 1.5 ? 0.95 + 0.4 * sin(p.y * 13.0) : 0.8;
      inside = col * light * lit_ * 1.5 + reply * answer * (0.1 + 0.5 * thin);
    }
  }
  float heart = max(0.0, dot(vec3(0.0, 0.25, 0.0) - o, dir)), by = length(o + dir * min(heart, t) - vec3(0.0, 0.25, 0.0)); t *= per;
  // --- what else is in there: veils of cloud, a crack or two, and the bubbles it let go
  float veil = 0.0; for (int i = 0; i < 3; i++) { vec3 p = vAt + r * t * (0.2 + 0.3 * float(i)); veil += smoothstep(0.52, 0.8, texture2D(uNoise, p.xy * 3.1 + p.z * 2.3).r * 0.6 + texture2D(uNoise, p.zy * 7.0 + p.x * 3.0).g * 0.4); }
  vec3 ice = uIce * light; inside = mix(inside, ice * 0.6, (1.0 - exp(-t * 3.2)) * 0.8); inside = mix(inside, ice * 1.25, min(0.6, veil * 0.3));
  for (int i = 0; i < 2; i++) {
    float own = float(b * 2 + i); vec3 m = normalize(vec3(hash(own + 1.0) - 0.5, hash(own + 5.0) * 0.5 - 0.1, hash(own + 9.0) - 0.5)); float k = dot(m, r), s = (dot(m, uHeart[b].xyz - vAt) + (hash(own + 3.0) - 0.5) * 0.09) / (abs(k) < 1e-3 ? 1e-3 : k); if (s < 0.0 || s > t) continue;
    vec3 p = vAt + r * s; float over = texture2D(uNoise, p.xy * 2.1 + p.z + own * 0.3).r + 0.25 * (texture2D(uNoise, p.zy * 9.0).g - 0.5) - 0.56; inside += ice * smoothstep(0.0, 0.02, over) * (0.12 + 1.1 * pow(1.0 - abs(k), 4.0)) + light * 0.16 * smoothstep(0.012, 0.0, abs(over));
  }
  for (int i = 0; i < 8; i++) {
    float own = float(b * 8 + i), size = 0.0011 + 0.0028 * pow(hash(own + 2.0), 3.0); vec3 at = uHeart[b].xyz + vec3((hash(own) - 0.5) * 0.09, 0.02 + 0.085 * hash(own + 7.0), (hash(own + 4.0) - 0.5) * 0.09) - vAt; float s = dot(at, r), q = length(at - r * s) / size;
    if (s > 0.0 && s < t && q < 1.0) inside = mix(inside, ice * (0.4 + 2.6 * smoothstep(0.55, 1.0, q)), 0.75) + light * 0.5 * smoothstep(0.45, 0.2, length((at - r * s) / size + vec3(0.0, 0.4, 0.0)));
  }
  inside += reply * uEmit * answer * (exp(-by * by * 1.1) * 0.3 + 0.05 * exp(-by * 0.9));
  // --- the face of it: frost at its foot, along its edges and in patches; and the sky in what is left clear
  float rim = 0.05 + 0.95 * pow(1.0 - max(0.0, dot(n, v)), 5.0), frost = smoothstep(0.5, 0.78, a.g * 0.55 + c.g * 0.45 + 0.42 * smoothstep(0.075, 0.0, up + 0.05 * (a.r - 0.5)) + 0.3 * smoothstep(0.014, 0.0, edge) * (1.0 - 0.6 * worn) - 0.1 * worn + 0.12 * smoothstep(0.7, 1.0, n0.y));
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float dj = dot(j, j), glow = uJellyLight * 1.25 / (dj + uJellySoft.x); vec3 toJ = j / sqrt(dj + 1e-6), nf = normalize(n + (d.rgb - 0.5) * 0.9 * smoothstep(0.004, 0.001, px));
  vec3 col = mix(inside, skyAt(reflect(-v, n)), rim) + uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 180.0) * 0.8 + uJellyColor * min(glow, 1.0) * pow(max(0.0, dot(n, normalize(v + toJ))), 60.0) * 0.35;
  vec3 L = mix(uUnder, uSky, nf.y * 0.5 + 0.5) * uNight + uMoon * max(0.0, dot(nf, uMoonDir)) + uJellyColor * glow * mix(uJellySoft.y, 1.0, max(0.0, dot(toJ, nf)));
  col = mix(col, mix(uSaltA, uSaltB, clamp(0.45 + 0.9 * (c.b - 0.5) + 0.6 * (d.g - 0.5), 0.0, 1.0)) * L, frost * 0.88) + uIce * uJellyColor * glow * 0.12;
  vec4 ground = texture2D(uGlowMap, onMap(vAt.xz)); col = mix(col, mistLit(ground.rgb * 3.0 * uEmit), mistAt(vAt, up, ground.a));
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// a hole in a tower, from outside in: how wide (m), how far out along the way it looks, how dark
const MOUTH = [[0.021, null, 0], [0.033, 0.01, 0], [0.0245, 0.026, 0], [0.019, 0.022, -0.3], [0.0175, 0.008, -0.85], [0.013, -0.005, -0.97], [0.0004, -0.007, -1]];
// the kinds of jelly that got this far (content/jellies.kdl): how tall a bell, how long its arms, how square, how many threads, how big its eyes, and what colour it was
const SOLDIERS = [[1.25, 2.5, 0, 9, 0.24, '#5fd6c0'], [0.62, 1.5, 0, 14, 0.17, '#8fc4ec'], [1.1, 2.0, 0.75, 4, 0.22, '#e2cf96'], [1.45, 2.9, 0.1, 7, 0.21, '#a6d8b4']];

export function buildSalts(ctx) {
  const { land, root, uniforms, ways, moonAt, rooted, start } = ctx, { at } = land, c = (n, d) => ({ value: lit(n, d) }), mats = { ...uniforms, uShellA: c('shore-shell-a', '#17283a'), uShellB: c('shore-shell-b', '#4f7288'), uDeep: c('shore-deep-light', '#3f86b8'), uIce: c('shore-ice', '#7fa6cf'), uWeed: c('shore-weed', '#4d8a63'), uFlesh: c('shore-flesh', '#d9b48c') };
  // how far it is to the nearest road, and to the nearest bed (every fourth point of the lines, then those round the best)
  const near = (line) => {
    const m = line.length, L = new Float32Array(m * 3); line.forEach((p, i) => L.set([p.x, p.z, p.half], i * 3));
    return (x, z) => { let d = 99, best = 0; const seek = (i, to, step) => { for (; i < to; i += step) { const a = L[i * 3] - x, b = L[i * 3 + 1] - z, q = Math.sqrt(a * a + b * b) - L[i * 3 + 2]; if (q < d) { d = q; best = i; } } }; seek(0, m, 4); seek(max(0, best - 3), min(m, best + 4), 1); return d; };
  };
  const way = ways.flat().map(([x, z]) => ({ x, z, half: 0 })), toWay = near(way), toBed = near(land.river), by = (p) => hypot(p.x, p.z) < 2;      // (the crab lies within 1.3 m of the middle)
  const random = rng(ctx.seed + 411), own = noise(rng(ctx.seed + 412)), R = (a, b) => a + (b - a) * random(), P = new THREE.Vector3(), D = new THREE.Vector3();
  // where a thing `r` across may stand: off the roads and the beds, off the ground where the fighting is, on the map, and not on another
  const taken_ = [...land.tops.map((t) => ({ ...t, r: 0.76 })), ...(land.places || []), ...(land.springs || [])];      // (the pools, the reef, the crater and the dunes have things of their own)
  const standing = (x, z, r, most) => max(abs(x), abs(z)) < most && hypot(x, z) > 1.15 + r && hypot(x - start.x, z - start.z) > 0.42 + r && taken_.every((t) => hypot(t.x - x, t.z - z) > t.r + r) && rooted.every((p) => hypot(p.x - x, p.z - z) > p.r + r) && toWay(x, z) > ROAD + r && toBed(x, z) > 0.04 + r, free = (x, z, r) => standing(x, z, r, PLAY - 0.06 - r);
  const sleeper = new Stillclaw({ ...ctx, uniforms: mats }, near(way.filter(by)), near(land.river.filter(by))), forest = new Pile(), strays = new Pile(), inBrine = new Pile(), levels = [], feet = []; let grown = forest; forest.hard = strays.hard = true;
  // one more tower: to be seen, to be bumped into, and if there is water by it, to be seen in that. Into its holes go small crystals, or one of the Shy
  const towers = [], shy = [], first = random() * KINDS.length | 0;
  // (a hole: a mouth of salt round the dark, at p, looking along d. Its back rim is inside the salt, by the line through the `middle`)
  const mouth = (p, d, middle, size, folk) => {
    const l = hypot(d[0], d[2]), U = [-d[2] / l, 0, d[0] / l], V = [-d[1] * U[2], d[0] * U[2] - d[2] * U[0], d[1] * U[0]], out = (k) => [0, 1, 2].map((i) => p[i] + d[i] * k * size), own_ = p[1] * 90, deep = -min(0.036, hypot(p[0] - middle.x, p[2] - middle.z) / size);
    grown.loft(7, 9, (j, _, v) => { const [q, K, dark] = MOUTH[j], k = K ?? deep, w = v * TAU, c = cos(w), e = sin(w), s = size * q * (1 + 0.5 * own(c * 1.4 + own_, e * 1.4)), a = out(k + 0.004 * own(w * 0.9, own_)); grown.corner(a[0] + (U[0] * c + V[0] * e) * s, a[1] + V[1] * e * s, a[2] + (U[2] * c + V[2] * e) * s, 0.2 + k, 0, dark); }, true);
    if (folk && shy.length < 14) shy.push({ p: out(0.016), d, size }); else grown.cluster(P.set(...out(0.004)), D.set(...d), 0.034 * size, 4, random);
  };
  const foot = (t, from, sides) => { settle(grown, at, from, sides); feet.push({ grown, from, sides }); towers.push(t); rooted.push({ x: t.x, z: t.z, r: t.r * 1.6 }); }, perch = (k) => ctx.perches?.push({ x: grown.at[k * 3], y: grown.at[k * 3 + 1], z: grown.at[k * 3 + 2] });
  const build = (t) => {
    grown.mark(grown.n); t.y = at(t.x, t.z); t.top ||= KINDS[(first + towers.length) % KINDS.length]; t.turn = R(0, TAU);
    for (const o of t.holes || []) o.size = min(1, max(0.55, ringOf(own, t, o.y).q * t.r / 0.05));
    const sides = t.h > 0.45 ? 20 : t.h > 0.2 ? 12 : 10; foot(t, tower(grown, at, own, t, sides, t.h > 0.25 ? 0.03 : 0.019), sides); if (t.h > 0.12) perch(grown.n - 1);
    if (t.top === 'lip' && t.h > 0.1) for (let i = 0, k = grown.n - sides * 3, m = (grown.n - 1) * 3; i < sides; i += 1 + (random() * 2 | 0)) { const A = grown.at, q = (k + i) * 3, long = R(0.25, 0.75) * t.r; P.set(A[q], A[q + 1] - 0.003, A[q + 2]); D.set((A[q] - A[m]) / t.r + R(-0.2, 0.2), 1, (A[q + 2] - A[m + 2]) / t.r + R(-0.2, 0.2)).normalize(); grown.crystal(P, D, long, 0.003 + long * 0.13, random); }
    for (const o of t.holes || []) { const Q = ringOf(own, t, o.y); mouth(skinOf(at, own, t, Q, o.w), [cos(o.w) * 0.97, 0.24, sin(o.w) * 0.97], Q, o.size, o.shy); }
    let level = -9; for (let a = 0; a < TAU; a += 0.5) for (const d of [0.12, 0.26]) level = max(level, land.level(t.x + cos(a) * d, t.z + sin(a) * d)); if (level > -1) { const n = inBrine.n; inBrine.mark(n); tower(inBrine, at, own, t, 8, 0.03); for (let k = n; k < inBrine.n; k++) { levels.push(level); inBrine.at[k * 3 + 1] = max(inBrine.at[k * 3 + 1], level); } }      // (what is under the water is not seen in it)
  };

  // --- the towers, in twos and threes round the edge of their high ground, the tallest furthest out; and a few strays
  const T = land.tops.find((t) => t.make === 'towers'), away = Math.atan2(T.sz, T.sx);
  // (holes: on the side of the high ground's middle, or of whoever comes up to it)
  const holes = (x, z, h, many) => Array.from({ length: many }, (_, k) => ({ y: min(0.46, h * 0.7) * (k + R(0.55, 0.95)) / many, w: Math.atan2(T.z - z, T.x - x) + (hypot(T.x - x, T.z - z) > 1.15 && !(max(abs(x), abs(z)) > PLAY) ? PI : 0) + R(-1.1, 1.1), shy: random() < 0.72 }));
  for (let i = 0, groups = 0, archs = 0; i < 3000 && groups < 9; i++) {
    const far = groups < 4, a = away + (far ? R(-1.5, 1.5) : R(1.2, TAU - 1.2)), d = far ? R(0.92, 1.4) : R(0.86, 1.55), x = T.x + cos(a) * d, z = T.z + sin(a) * d, pair = !far && archs < 3, h = groups === 0 ? R(0.84, 0.9) : far ? R(0.5, 0.78) : pair ? R(0.27, 0.42) : R(0.2, 0.36), r = 0.04 + 0.055 * h; if (!standing(x, z, r * 1.6, HALF - 0.4) || towers.some((t) => hypot(t.x - x, t.z - z) < 0.36)) continue;
    // (and one or two smaller that have fallen against it; or one more foot, as thick, and the two of them one arch)
    const others = []; for (let k = 0, many = pair ? 1 : 1 + groups % 2, q = 0; k < many && q < 40; q++) {
      const w = R(0, TAU), H = h * (pair ? 1 : R(0.35, 0.72)), r1 = pair ? r * R(0.8, 1.1) : 0.03 + 0.05 * H, gap = pair ? R(0.24, 0.34) : (r + r1) * R(1.35, 1.75), X = x + cos(w) * gap, Z = z + sin(w) * gap, lean = gap - r * 0.75 - r1 * 0.4; if (land.tops.some((t) => hypot(t.x - X, t.z - Z) < 0.78 + r1) || (pair && abs(at(X, Z) - at(x, z)) > 0.1) || toWay(X, Z) < ROAD + r1 * 1.6 || toBed(X, Z) < 0.04 + r1) continue;
      others.push({ x: X, z: Z, h: H, r: r1, lx: -cos(w) * lean, lz: -sin(w) * lean, n: i + 50 + k, holes: !pair && H > 0.2 ? holes(X, Z, H, 1) : null }); k++;
    }
    if (pair && !others.length) continue;
    groups++;
    const one = { x, z, h, r, lx: R(-0.08, 0.08) * h, lz: R(-0.08, 0.08) * h, n: i, holes: pair ? null : holes(x, z, h, h > 0.3 ? 2 : 1) };
    if (!pair) { build(one); others.forEach(build); continue; }
    const [o] = others, rows = 25, sides = 12; archs++; one.y = at(x, z); o.y = at(o.x, o.z); one.lean = R(-0.12, 0.12);
    grown.mark(grown.n); const from = arch(grown, at, own, one, o, sides, rows); foot(one, from, sides); foot(o, from + (rows - 1) * sides, sides); perch(from + (rows >> 1) * sides + sides / 4);
    for (const u of [R(0.14, 0.24), R(0.72, 0.84)]) { const S = spanOf(own, one, o, u), w = (S.n[0] * (T.x - x) + S.n[2] * (T.z - z) > 0 === hypot(T.x - x, T.z - z) < 1.15 ? 0 : PI) + R(-0.5, 0.5), d = D.set(S.n[0] * cos(w) + S.b[0] * sin(w), 0.24, S.n[2] * cos(w) + S.b[2] * sin(w)).normalize().toArray(); mouth(spanSkin(at, own, one, S, w), d, { x: S.mid[0], z: S.mid[2] }, min(1, max(0.55, S.q / 0.05)), random() < 0.72); }
  }
  grown = strays;
  for (let i = 0, many = 0; i < 1500 && many < 6; i++) {
    const wet = many < 3, x = R(-3.4, 3.4), z = R(-3.4, 3.4), d = land.shore(x, z), h = R(0.07, 0.19), r = 0.022 + 0.09 * h; if ((wet ? d < 0.03 || d > 0.09 : d < 0.12) || land.slope(x, z) > 0.35 || !free(x, z, r * 2) || hypot(T.x - x, T.z - z) < 1.5 || towers.some((t) => hypot(t.x - x, t.z - z) < 0.7)) continue;
    build({ x, z, h, r, lx: R(-0.3, 0.3) * h, lz: R(-0.3, 0.3) * h, n: i }); many++;
  }

  // --- the Stopped: one in sight of the way in, one on a slope, one half sunk at a pool's edge, one far off
  const l = hypot(start.x, start.z), sx = -start.x / l, sz = -start.z / l, pick = (tries, spot, likes) => { let best = null, most = 0; for (let i = 0; i < tries; i++) { const [x, z] = spot(i), k = likes(x, z); if (stopped.some((b) => hypot(b.x - x, b.z - z) < 1.1)) continue; if (k > most && free(x, z, 0.13)) { most = k; best = { x, z }; } } return best; };
  const stopped = [], anywhere = () => [R(-3.4, 3.4), R(-3.4, 3.4)];
  const spots = [
    () => pick(1500, anywhere, (x, z) => { const u = x - start.x, v = z - start.z, d = hypot(u, v); return d > 0.85 && u * sx + v * sz > 0.5 * d && land.shore(x, z) > 0.1 && land.slope(x, z) < 0.3 ? max(0.01, 3 - d) : 0; }),
    () => pick(1500, anywhere, (x, z) => (land.shore(x, z) > 0.1 && at(x, z) > 0.14 && land.slope(x, z) < 0.75 ? smooth(0.2, 0.45, land.slope(x, z)) : 0)),
    () => pick(2500, anywhere, (x, z) => { const d = land.shore(x, z); return d < 0.03 && d > -0.03 ? 1 + min(0.3, land.level(x, z)) - abs(d) * 9 : 0; }),
    () => pick(900, anywhere, (x, z) => (land.shore(x, z) > 0.08 && land.slope(x, z) < 0.3 && at(x, z) < 0.2 ? hypot(x - start.x, z - start.z) : 0)),
  ];
  const plane = [], heart = [], into = [], make = [], hang = [], tint = [], per = [], corners = { at: [], nor: [], block: [] };
  spots.forEach((find, b) => {
    const { x, z } = find() || { x: 0, z: -9 }, y = at(x, z), tall = [0.27, 0.23, 0.32, 0.29][b], wide = tall * 0.4, S = SOLDIERS[(b + ctx.seed) % 4], size = R(0.043, 0.047), faces = [], sides = 6 + (random() * 2 | 0), turn = R(0, TAU);
    const face = (nx, ny, nz, d) => { const k = hypot(nx, ny, nz); faces.push([nx / k, ny / k, nz / k, d / k + (nx * x + ny * y + nz * z) / k]); };
    for (let i = 0; i < sides; i++) { const a = turn + (i + R(-0.28, 0.28)) / sides * TAU; face(cos(a), R(-0.02, 0.2), sin(a), wide * R(0.8, 1)); }
    for (let i = 0; i < 3; i++) { const a = turn + (i + R(-0.3, 0.3)) / 3 * TAU, q = R(0.45, 1.1); face(cos(a) * q, 1, sin(a) * q, tall * R(0.84, 1) + wide * 0.25 * q); }
    face(0, -1, 0, 0.09);
    // (each face: a great square laid in its plane, cut back by all the others)
    const u = new THREE.Vector3(), v = new THREE.Vector3(), glassy = land.level(x, z) > -1 || land.shore(x, z) < 0.12; let level = -9; for (let a = 0; a < TAU; a += 0.4) level = max(level, land.level(x + cos(a) * 0.14, z + sin(a) * 0.14));
    for (const f of faces) {
      D.set(f[0], f[1], f[2]); u.set(abs(D.y) > 0.9 ? 1 : 0, abs(D.y) > 0.9 ? 0 : 1, 0).cross(D).normalize(); v.crossVectors(D, u); const mid = f[3] - D.dot(P.set(x, y, z)); P.addScaledVector(D, mid);
      let poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [P.x + u.x * s + v.x * t, P.y + u.y * s + v.y * t, P.z + u.z * s + v.z * t]);
      for (const g of faces) if (g !== f) { const over = (q) => q[0] * g[0] + q[1] * g[1] + q[2] * g[2] - g[3], cut = []; poly.forEach((q, i) => { const r = poly[(i + 1) % poly.length], a = over(q), e = over(r); if (a <= 0) cut.push(q); if (a * e < 0) { const k = a / (a - e); cut.push([0, 1, 2].map((m) => q[m] + (r[m] - q[m]) * k)); } }); poly = cut; }
      for (let i = 2; i < poly.length; i++) for (const q of [poly[0], poly[i - 1], poly[i]]) { corners.at.push(...q); corners.nor.push(D.x, D.y, D.z); corners.block.push(b); }
      if (glassy && level > -1) { if (f === faces[0]) inBrine.mark(inBrine.n); const k = poly.map((q) => { levels.push(level); return inBrine.corner(q[0], max(q[1], level), q[2], 0.35, 0, 0, CRYSTAL); }); for (let i = 2; i < k.length; i++) inBrine.ix.push(k[0], k[i - 1], k[i]); }
    }
    while (faces.length < PLANES) faces.push([0, 0, 0, 1]);
    for (const f of faces) plane.push(new THREE.Vector4(...f));
    // the jelly in it, in the middle of a stroke, its face half turned to the way the player comes; its arms still trailing
    const face_ = Math.atan2(-(start.z - z), start.x - x) + R(-0.7, 0.7), h = new THREE.Vector4(x, y + tall * 0.56, z, y), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(R(-0.3, 0.3), face_, R(0.05, 0.4), 'XYZ')), a = R(0, TAU);
    heart.push(h); into.push(new THREE.Matrix4().compose(new THREE.Vector3(h.x, h.y, h.z), q, new THREE.Vector3(size, size, size)).invert());
    make.push(new THREE.Vector4(S[0], S[1], S[2], S[3])); hang.push(new THREE.Vector4(cos(a) * 0.13, sin(a) * 0.13, S[4], R(0, 9))); per.push(size);
    tint.push(new THREE.Color(S[5]).convertSRGBToLinear().lerp(mats.uSaltB.value, LOOK.num('shore-stopped-pale', 0.7)));
    stopped.push({ x, y: h.y, z, t: 9, rest: 0, armed: true, r: wide }); rooted.push({ x, z, r: wide + 0.03 });
    // salt has gathered round its foot, and grown there
    build({ x, z, h: 0.03, r: wide * 0.8, lx: 0, lz: 0, n: b * 3 + 1, hug: 9, top: 'round' });
    for (let i = 0; i < 7; i++) { const w = R(0, TAU), d = wide * R(0.98, 1.3), X = x + cos(w) * d, Z = z + sin(w) * d; if (toWay(X, Z) > ROAD) grown.cluster(P.set(X, at(X, Z), Z), D.set(cos(w) * 0.6, 1, sin(w) * 0.6).normalize(), R(0.02, 0.06), 2 + (random() * 3 | 0), random); }
  });

  // --- all that, put together: what is seen, and what is bumped into (and climbed, by a bug)
  const worn = Float32Array.from({ length: BLOCKS }), answer = Float32Array.from({ length: BLOCKS }), ice = new THREE.BufferGeometry();
  ice.setAttribute('position', new THREE.Float32BufferAttribute(corners.at, 3)); ice.setAttribute('normal', new THREE.Float32BufferAttribute(corners.nor, 3)); ice.setAttribute('aBlock', new THREE.Float32BufferAttribute(corners.block, 1));
  const put = (name, g, material, order = 0) => { const m = new THREE.Mesh(g, material); m.name = name; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); if (material.visible) drawn.push(m); return m; }, drawn = [], unseen = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
  const shell = sleeper.geometry, salt = [forest, strays].map((p) => p.geometry());
  const solids = [again(shell, sleeper.pile.hull), ...[forest, strays].map((p, i) => again(salt[i], p.hull)), ice].map((g) => { const m = put('salt', g, unseen); m.userData.noCameraFade = false; m.userData.crawl = true; return m; });
  const dusk = new Dusk(land.H, solids.map((m) => m.geometry), moonAt);
  const under = put('the Stillclaw in the brine', again(dusk.light(shell, sleeper.moat), sleeper.glassy), stone(sleeper.all, { BODY: LIMBS, GLASS: 1 }), LIKENESS.renderOrder), grades = [];
  grades.push(new Grades(put('the Stillclaw', withFar(shell, sleeper.pile), stone(sleeper.all, { BODY: LIMBS })), sleeper.pile));
  const plain = stone(mats); [forest, strays].forEach((p, i) => grades.push(new Grades(put('salt towers', withFar(dusk.light(salt[i], 0), p), plain), p)));
  const folk = new Shy(root, stone(mats, { SHY: 1 }), shy, random); grades.push(folk.grades);
  const g = dusk.light(inBrine.geometry(), 0); levels.forEach((y, i) => g.attributes.aLit.setZ(i, y)); inBrine.far.length = 0; for (const o of inBrine.runs) o[2] = 0;      // (from further off, nothing)
  const mirrored = put('salt towers in the brine', g, stone(mats, { GLASS: 1 }), LIKENESS.renderOrder); mirrored.frustumCulled = false; grades.push(new Grades(mirrored, inBrine, DIM));
  // which grade each is drawn in, seen from `eye`
  const look = (eye) => { for (const g of grades) g.look(eye); under.visible = hypot(eye.x, eye.z) < 1.35 + DIM; };
  put('the Stopped', ice, new THREE.ShaderMaterial({ name: 'the Stopped', vertexShader: STOPPED_VERTEX, fragmentShader: STOPPED, uniforms: { ...mats, uPlane: { value: plane }, uHeart: { value: heart }, uInto: { value: into }, uMake: { value: make }, uHang: { value: hang }, uTint: { value: tint }, uPer: { value: per }, uWorn: { value: worn }, uAnswer: { value: answer } } }));

  // a river let go is felt when its water comes in round the hill
  const coming = [false, false, false], mouths = land.tops.map((_, i) => land.channels.find((o) => o.top === i).line.at(-1)), [ANSWER, KEPT] = LOOK.nums('shore-stopped-light', [0.4, 0.2]);
  bus.on('land', ({ pos, drop }) => { if (drop < 0.04) return; folk.scare(pos, 0.8); if (hypot(pos.x, pos.z) < 0.85) sleeper.knock(pos, drop); });
  drawn.push(folk.mesh);
  return {
    sleeper, towers, stopped, folk, solids, answer, drawn, look,
    feet: feet.map(({ grown, from, sides }) => grown.at.slice(from * 3, (from + sides) * 3)),      // (the rim of each: x, y, z a corner)
    // the moon's shadow of all of it, long over the salt, and the dark at its foot
    shade(q, px, m) {
      const { n, ground, top } = dusk, step = CELL / 2, own = dusk.cast(top.map((y, k) => (y > ground[k] + 0.012 ? y : -9))), d = q.createImageData(n, n), foot = q.createImageData(n, n);
      for (let k = 0; k < n * n; k++) { const stands = top[k] > ground[k] + 0.012; d.data[k * 4 + 3] = foot.data[k * 4 + 3] = 255; if (stands) foot.data[k * 4 + 1] = 120; if (stands || own[k] > ground[k]) d.data[k * 4 + 1] = 205; }
      const lay = (data, blur) => { const e = document.createElement('canvas'); e.width = e.height = n; e.getContext('2d').putImageData(data, 0, 0); q.filter = `blur(${blur}px)`; q.drawImage(e, px(-HALF - step / 2), px(-HALF - step / 2), n * step * m, n * step * m); q.filter = 'none'; };
      lay(d, 3); lay(foot, 5);
    },
    update(dt, view) {
      const p = view.player.position; look(view.camera.position); sleeper.update(dt); folk.update(dt, p, view.bugs);
      for (let i = 0; i < 3; i++) if (coming[i] && ctx.awakeAt(mouths[i].x, mouths[i].z) > 0.6) { coming[i] = false; sleeper.stir(); }
      for (let i = 0; i < stopped.length; i++) {
        const b = stopped[i], near = hypot(p.x - b.x, p.y + 0.05 - b.y, p.z - b.z), awake = ctx.awakeAt(b.x, b.z);
        b.t += dt; b.rest -= dt; if (near > 0.85 && b.rest <= 0) b.armed = true;
        if (b.armed && near < 0.42) { b.armed = false; b.rest = AGAIN; b.t = 0; bus.emit('shore_sound', { what: 'block-hum', pos: P.set(b.x, b.y, b.z).clone(), hard: 0.4 }); }
        worn[i] = awake; answer[i] = ANSWER * smooth(0, 1.2, b.t) * (1 - smooth(1.4, 3.8, b.t)) + KEPT * awake * (0.85 + 0.15 * sin(sleeper.t * 0.9 + i * 2));
      }
    },
    living(add) { folk.homes.forEach(({ p }, i) => { const out = folk.out.array[i * 2]; if (out > 0.5) add('Shy', ...p, out < 0.95); }); },
    wake(i) { coming[i] = true; },
    sleep() { sleeper.sleep(); coming.fill(false); for (const b of stopped) { b.t = 9; b.rest = 0; b.armed = true; } },
  };
}
