// The Veilcrane's body: the jungle's own Elite (its fight is src/veilcrane.js, its numbers content/elites.kdl).
//
// Nothing on it is a rigid part. Everything (torso, neck, head, legs, toes, crest, threads, the veil's plumes) is a
// curve, its `spine`, and the skin and feathers are shapes modelled along a STRAIGHT curve and bent on the graphics
// chip. So each frame costs this file about a thousand points of plain sums and one small picture upload
// (`spines`), however fine the feathers are, and the whole bird is two draws.
//
// `pose` (REST below) is what it is doing at one moment. Whatever trails (crest, threads, veil) reads the pose of a
// moment ago from `past`, which is where the follow-through comes from: move the body, and the rest is late by itself.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { rng } from './jungle-land.js';

const TAU = Math.PI * 2, { sin, cos, exp, sqrt, hypot, PI } = Math;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const bump = (v, at, wide) => exp(-(((v - at) / wide) ** 2));

// One moment of it. Lengths in metres from where it stands, angles in radians.
export const REST = {
  x: 0, y: 0.225, z: 0, yaw: 0, pitch: 0.12, roll: 0,                  // the body: where, how high, which way
  hf: 0.115, hr: 0, hy: 0.42, hp: -0.12, hyaw: 0, tilt: 0, arch: 0,    // the head: ahead, aside, high, nodding, turned, cocked; arch: the neck folds into an S
  crest: 0.25, eye: 1, jaw: 0, ruffle: 0.1, hope: 0,                   // its face and feathers: crest up, eyes open, beak open, feathers on end, glad
  open: 0, lift: -0.35, sweep: 0, droop: 0.55, wheel: 0,               // the veil: fanned, raised, swept back, hanging, raised into a wheel
  openL: 0, liftL: 0, sweepL: 0, droopL: 0,                            // the same, added to its left side only
  airL: 0, airR: 0, tuck: 0,                                           // a foot off the ground, held under the body; tuck: folded up tight
  throat: 0, stir: 1,                                                  // light running up its neck (0 none, 1 at the head); how much the wind plays with it
};
const CH = Object.keys(REST);

// ------------------------------------------------------------------ the shapes, along a straight curve
const N = 21, W = N * 3;                                               // points along a spine; the picture's width
const ROW = { body: 0, neck: 1, head: 2, jaw: 3, legs: 4, toes: 6, crest: 14, threads: 19, veil: 26 }, PLUMES = 10, ROWS = ROW.veil + PLUMES * 2;
const KIND = { skin: 0, feather: 1, hair: 2, eye: 3, bell: 4, plume: 5 };

// a smooth line through [u, value] pairs
function through(...k) {
  return (u) => {
    if (u <= k[0][0]) return k[0][1];
    for (let i = 1; i < k.length; i++) if (u <= k[i][0]) {
      const [a, x] = k[i - 1], [b, y] = k[i], w = b - a, s = (u - a) / w;
      const slope = (q) => q <= 0 || q >= k.length - 1 ? 0 : (k[q + 1][1] - k[q - 1][1]) / (k[q + 1][0] - k[q - 1][0]);
      const m0 = slope(i - 1) * w, m1 = slope(i) * w, s2 = s * s, s3 = s2 * s;
      return (2 * s3 - 3 * s2 + 1) * x + (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * y + (s3 - s2) * m1;
    }
    return k[k.length - 1][1];
  };
}

class Shape {
  constructor() { this.at = []; this.n = []; this.row = []; this.uv = []; this.fx = []; this.ix = []; this.seed = rng(41); }
  // A sheet of nu by nv pieces: f(u, v) -> [aside, up, along], fx(u, v) -> [light of its own, how high up its life runs, tone, how far it lifts when ruffled]
  sheet(row, kind, long, nu, nv, f, fx, uv, id = this.seed()) {
    const from = this.at.length / 3, e = 1e-3, d = (u, v) => f(u, v);
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, p = f(u, v), u0 = d(Math.max(0, u - e), v), u1 = d(Math.min(1, u + e), v), v0 = d(u, v - e), v1 = d(u, v + e);
      const a = [0, 1, 2].map((q) => u1[q] - u0[q]), b = [0, 1, 2].map((q) => v1[q] - v0[q]);
      const n = [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]], l = hypot(...n) || 1;
      this.at.push(p[0], p[1], p[2] - clamp(p[2], 0, long)); this.n.push(n[0] / l, n[1] / l, n[2] / l);
      this.row.push(row, clamp(p[2] / long), kind, id); this.uv.push(...(uv ? uv(u, v) : [v, u])); this.fx.push(...fx(u, v));
      if (i < nu && j < nv) { const k = from + i * (nv + 1) + j; this.ix.push(k, k + 1, k + nv + 1, k + 1, k + nv + 2, k + nv + 1); }
    }
  }
  // a skin round a curve: r(u, angle) -> [half width, half height], from z0 to z1 along it
  skin(row, long, nu, nv, r, fx, [z0, z1] = [0, long], uv) {
    this.sheet(row, KIND.skin, long, nu, nv, (u, v) => { const w = v * TAU, [a, b] = r(u, w); return [cos(w) * a, sin(w) * b, mix(z0, z1, u)]; }, fx, uv || ((u, v) => [1 - Math.abs(v * 2 - 1), mix(z0, z1, u) * 5]));
  }
  // One feather lying on a skin: rooted at z, at the angle w, pointing along `way` (-1 back towards the tail), its tip `out` off the skin
  feather(row, long, r, { z, w, size, wide, out = 0.003, way = -1, tone = 0.5, life = 0.5, glow = 0, seg = 3 }) {
    const id = this.seed(), lay = (u, v) => {
      const c = v * 2 - 1, at = z + way * size * (u - 0.12), s = clamp(at / long), [a0, b0] = r(s, w), half = wide * Math.pow(sin(PI * clamp(0.16 + 0.80 * u)), 0.6) / Math.max(0.004, (a0 + b0) / 2);
      const q = w + c * half, [a, b] = r(s, q), lift = 0.0007 + out * u * u + 0.10 * wide * (1 - c * c), shut = clamp(1 + Math.min(0, at) / 0.05, 0.12);   // past the end of its skin (the tail) they close to a point
      return [cos(q) * (a + lift) * shut, sin(q) * (b + lift) * shut, at];
    };
    const fluff = clamp(1 + Math.min(0, z - size) / 0.05, 0.12);
    this.sheet(row, KIND.feather, long, seg, 2, lay, (u) => [glow, life, tone, u * size * 0.55 * fluff], (u, v) => [v * 2 - 1, u], id);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (name, a, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    f('position', this.at, 3); f('normal', this.n, 3); f('aRow', this.row, 4); f('aUv', this.uv, 2); f('aFx', this.fx, 4); g.setIndex(this.ix);
    return g;
  }
}

const TORSO = 0.185, NECK = 0.268, SKULL = 0.10, THIGH = 0.118, SHANK = 0.128, LEG = THIGH + SHANK, TOE = 0.043, CREST = 0.092, THREAD = 0.10, VEIL = 0.38;
const girth = through([0, 0.003], [0.1, 0.0095], [0.28, 0.0205], [0.48, 0.0305], [0.66, 0.0365], [0.82, 0.0335], [0.94, 0.021], [1, 0.004]);
// the torso: a deep breast with a keel under it, narrow at the tail, and a shoulder standing out each side
function torso(u, w) {
  const r = girth(u), under = Math.max(0, -sin(w)), shoulder = 0.0085 * bump(u, 0.70, 0.13) * (bump(w, 0.42, 0.42) + bump(w, PI - 0.42, 0.42) + bump(w, TAU + 0.42, 0.42));
  return [r * (0.84 - 0.24 * under * under) + shoulder, r * (sin(w) > 0 ? 0.90 : 1.08 + 0.22 * bump(u, 0.74, 0.2) * under ** 4) + shoulder * 0.7];
}
const thick = through([0, 0.0235], [0.10, 0.0185], [0.3, 0.0128], [0.6, 0.0092], [0.88, 0.0074], [1, 0.0085]);
function neckSkin(u, w) {                                              // sinews down its sides, the bones of the nape just showing
  const r = thick(u), back = Math.max(0, sin(w));
  return [r * (0.90 + 0.05 * cos(w * 4)), r * (1 + 0.05 * back ** 3 * sin(u * 95))];
}
const skullR = through([0, 0.0052], [0.16, 0.0112], [0.36, 0.0136], [0.58, 0.0124], [0.80, 0.0084], [1, 0.0056]);
function skull(u, w) {                                                 // brows over the eyes, and a cheek under them
  const r = skullR(u), brow = 0.0026 * bump(u, 0.52, 0.17) * (bump(w, 0.80, 0.26) + bump(w, PI - 0.80, 0.26)), cheek = 0.0016 * bump(u, 0.40, 0.2) * (bump(w, TAU - 0.55, 0.4) + bump(w, PI + 0.55, 0.4));
  return [r * 0.80 + brow + cheek, r * 0.96 + brow * 0.6];
}

function bodyShape() {
  const S = new Shape(), R = rng(7);
  // the torso's skin: ribs of light and the heart show where no feathers lie, along the breast
  S.skin(ROW.body, TORSO, 30, 22, torso, (u, v) => { const w = v * TAU, low = Math.max(0, -sin(w)); return [0.05, 0.45 + 0.1 * u, sin(w) > 0.1 ? 0.6 : -low * smooth(0.36, 0.55, u) * smooth(1.0, 0.86, u), 0]; });
  // three kinds of feather lie over the back and the flanks like slates: big at the rump, small at the shoulders
  for (let i = 0; i < 13; i++) {
    const u = 0.10 + 0.068 * i, around = 5 + Math.round(8 * girth(u) / 0.0365), span = 2.05 - 0.35 * smooth(0.5, 0.95, u);
    for (let j = 0; j < around; j++) {
      const w = PI / 2 + ((j + (i % 2 ? 0.5 : 0) + 0.15 * (R() - 0.5)) / (around - 0.5) * 2 - 1) * span, size = mix(0.050, 0.022, smooth(0.12, 0.8, u)) * (0.9 + 0.2 * R());
      S.feather(ROW.body, TORSO, torso, { z: u * TORSO, w, size, wide: size * 0.30 * clamp(girth(u) / 0.026, 0.42, 1), out: mix(0.0045, 0.0022, u), tone: clamp(0.62 + 0.36 * sin(w) - 0.08 * R()), life: 0.48 + 0.1 * u, glow: u < 0.3 ? 0.22 : 0.05 });
    }
  }
  // the neck: skin, overlapping scallops up its back and sides, a bare lit throat, and a mane down the nape
  S.skin(ROW.neck, NECK, 44, 14, neckSkin, (u, v) => { const front = Math.max(0, -sin(v * TAU)); return [0.12 * front * front + 0.05, 0.55 + 0.3 * u, 0.25 - 0.55 * front ** 4 * smooth(0.12, 0.35, u) * smooth(1, 0.8, u), 0]; });
  for (let i = 0; i < 27; i++) {
    const u = 0.055 + 0.0345 * i, around = 9 - Math.floor(4 * u);
    for (let j = 0; j < around; j++) {
      const w = PI / 2 + ((j + (i % 2 ? 0.5 : 0)) / (around - 0.5) * 2 - 1) * 2.55, size = mix(0.026, 0.0125, smooth(0, 0.7, u));
      S.feather(ROW.neck, NECK, neckSkin, { z: u * NECK, w, size, wide: size * 0.36, out: mix(0.0045, 0.0014, u), tone: clamp(0.34 + 0.36 * sin(w) + 0.35 * smooth(0.7, 1, u)), life: 0.55 + 0.3 * u, glow: 0.05 });
    }
  }
  for (let i = 0; i < 54; i++) {
    const u = 0.16 + 0.82 * i / 53, w = PI / 2 + (R() - 0.5) * 0.85, [a, b] = neckSkin(u, w), long = (0.016 + 0.024 * sin(PI * clamp((u - 0.1) / 0.95))) * (0.75 + 0.5 * R()), thin = 0.00085;
    S.sheet(ROW.neck, KIND.hair, NECK, 5, 1, (t, v) => { const o = long * (0.62 * t - 0.12 * t * t); return [cos(w) * (a + o) + (v - 0.5) * 2 * thin * (1 - 0.55 * t), sin(w) * (b + o), u * NECK - long * 0.72 * t * t]; }, (t) => [0.25 + 1.3 * smooth(0.65, 1, t), 0.55 + 0.3 * u, 0.4, long * t * 0.6], (t, v) => [v * 2 - 1, t]);
  }
  // the mantle: a ruffled bell round its shoulders, the Elderbell's own, that the neck rises out of
  S.sheet(ROW.neck, KIND.bell, NECK, 9, 54, (u, v) => { const w = v * TAU, back = 0.5 + 0.5 * sin(w), f = u * u, r = 0.0165 + 0.034 * Math.pow(u, 1.25) + f * (0.0052 * cos(9 * w) + 0.0022 * cos(23 * w + 1)); return [cos(w) * r, sin(w) * r * (0.92 + 0.1 * back), 0.040 - 0.050 * Math.pow(u, 1.5) - 0.018 * back * f + f * 0.0035 * sin(9 * w + 0.7)]; }, (u) => [0.12 + 0.5 * smooth(0.82, 1, u), 0.56, 0.3, u * u * 0.012], (u, v) => [v, u]);
  // the head: skull, small feathers swept back over the crown and cheeks, the beak's two halves, eyes
  S.skin(ROW.head, SKULL, 16, 16, skull, () => [0.03, 0.88, 0.50, 0], [0, 0.042]);
  const crown = (s, w) => skull(clamp(s * SKULL / 0.042), w);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) {
    const w = PI / 2 + ((j + (i % 2 ? 0.5 : 0)) / 7.5 * 2 - 1) * 2.7, z = 0.010 + 0.0056 * i;
    if (Math.abs(Math.abs(w - PI / 2) - 1.35) < 0.34 && i > 1 && i < 5) continue;   // its eyes look out here
    S.feather(ROW.head, SKULL, crown, { z, w, size: 0.0135, wide: 0.0044, out: 0.0016, tone: sin(w) > 0 ? 0.92 : 0.25, life: 0.88, glow: 0.04 });
  }
  const beak = (low) => (u, w) => { const r = 0.0060 * Math.pow(1 - u, 0.72) + 0.00035, s = sin(w); return [r * 0.72, r * (low ? (s > 0 ? 0.12 : 0.62) : (s > 0 ? 1.0 + 0.25 * bump(u, 0.06, 0.12) : 0.12))]; };
  S.skin(ROW.head, SKULL, 14, 9, beak(false), (u) => [0.05 * smooth(0.25, 0, u), 0.9, 0.78 + 0.2 * u, 0], [0.032, SKULL]);
  S.skin(ROW.jaw, SKULL, 12, 9, beak(true), (u) => [0.03, 0.88, 0.8, 0], [0.034, SKULL * 0.97]);
  for (const s of [-1, 1]) S.sheet(ROW.head, KIND.eye, SKULL, 8, 12, (u, v) => { const a = u * PI * 0.62, w = v * TAU; return [s * (0.0088 + 0.0036 * cos(a)), 0.0032 + 0.0052 * sin(a) * sin(w), 0.0222 + 0.0066 * sin(a) * cos(w)]; }, () => [1, 0.9, 0, 0], (u, v) => [sin(u * PI * 0.62) * cos(v * TAU), sin(u * PI * 0.62) * sin(v * TAU)]);
  // legs like roots: twisted ridges, a knotted knee and ankle, a light running inside, thighs in feathers
  const limb = (u, w) => { const r = 0.0115 * Math.pow(1 - clamp(u / 0.34), 1.6) + 0.0034 + 0.0030 * bump(u, 0.48, 0.035) + 0.0020 * bump(u, 1, 0.05), twist = 1 + 0.17 * smooth(0.14, 0.3, u) * cos(3 * w + u * 26); return [r * twist, r * twist]; };
  for (let i = 0; i < 2; i++) {
    S.skin(ROW.legs + i, LEG, 40, 10, limb, (u, v) => [0.10 + 0.42 * bump((v * TAU * 3 + u * 26) % TAU, PI, 0.7) * smooth(0.2, 0.5, u) + 0.2 * smooth(0.85, 1, u), 0.45 - 0.42 * u, 0.40 + 0.35 * smooth(0.12, 0.3, u), 0]);
    for (let k = 0; k < 5; k++) for (let j = 0; j < 8; j++) S.feather(ROW.legs + i, LEG, limb, { z: LEG * (0.005 + 0.052 * k), w: (j + (k % 2 ? 0.5 : 0)) / 8 * TAU, size: 0.027 - 0.0022 * k, wide: 0.0062 - 0.0006 * k, out: 0.0042, way: 1, tone: 0.42 + 0.06 * k, life: 0.45 - 0.05 * k, glow: k === 4 ? 0.2 : 0.04 });
  }
  for (let i = 0; i < 8; i++) S.skin(ROW.toes + i, TOE, 9, 6, (u) => { const r = 0.0040 * (1 - 0.55 * u) * (1 + 0.16 * cos(u * 22)) * smooth(1.06, 0.8, u) + 0.0002; return [r, r]; }, (u) => [u > 0.82 ? 0.7 : 0.18, 0.02, 0.72, 0]);
  // the crest: five stems, each with a drop of light in a small vane; and the threads under its breast, beaded
  for (let i = 0; i < 5; i++) {
    S.skin(ROW.crest + i, CREST, 20, 6, (u) => { const r = 0.0012 + 0.0040 * Math.max(0, sin(PI * clamp((u - 0.80) / 0.20))); return [r, r]; }, (u) => [u > 0.80 ? 2.1 : 0.2, 0.92 + 0.08 * u, 0.4, 0]);
    S.sheet(ROW.crest + i, KIND.feather, CREST, 8, 2, (u, v) => { const c = v * 2 - 1; return [c * 0.0062 * Math.pow(sin(PI * clamp(0.05 + 0.92 * u)), 0.8), 0.0012 - 0.002 * c * c, CREST * mix(0.30, 0.93, u)]; }, (u) => [0.35 * u, 0.95, 0.75, 0], (u, v) => [v * 2 - 1, u]);
  }
  for (let i = 0; i < 7; i++) S.skin(ROW.threads + i, THREAD, 26, 5, (u) => { const r = 0.0012 * (1 - 0.5 * u) + 0.0011 * Math.max(0, sin(u * 31 - 1)) ** 4 + 0.0014 * bump(u, 0.95, 0.04); return [r, r]; }, (u) => [0.18 + 0.7 * Math.max(0, sin(u * 31 - 1)) ** 4 + 0.7 * smooth(0.85, 0.95, u), 0.45 - 0.1 * u, 0.2, 0]);
  return S.geometry();
}
// the veil: ten plumes a side, each a fern's frond with an eye of nectar near its tip
function veilShape() {
  const S = new Shape();
  for (let i = 0; i < PLUMES * 2; i++) S.sheet(ROW.veil + i, KIND.plume, VEIL, 20, 6, (u, v) => {
    const c = v * 2 - 1, wide = (0.0032 + 0.0285 * Math.pow(smooth(0.05, 0.8, u), 1.3)) * Math.pow(Math.max(0, 1 - smooth(0.86, 1.02, u) * 0.96), 0.7);
    return [c * wide, -0.24 * wide * c * c, u * VEIL];
  }, (u) => [0, 0.5 + 0.45 * u, (i * 0.173) % 1, 0], (u, v) => [v * 2 - 1, u], (i * 0.377) % 1);
  return S.geometry();
}

// ------------------------------------------------------------------ how it is drawn
const VERTEX = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform highp sampler2D uSpine; uniform float uGround, uRuffle, uStir, uBreath, uThroat;
attribute vec4 aRow, aFx; attribute vec2 aUv;
centroid varying vec3 vN, vV, vL; centroid varying vec4 vFx; centroid varying vec2 vUv2; varying float vHaze;
flat varying vec2 vKind;
vec4 at(int i, int k) { return texelFetch(uSpine, ivec2(i * 3 + k, int(aRow.x)), 0); }
void main() {
  // where its curve is here, smoothly between the two nearest points
  float s = aRow.y * ${(N - 1).toFixed(1)}; int i = int(min(floor(s), ${(N - 2).toFixed(1)})); float k = s - float(i), k2 = k * k, k3 = k2 * k;
  vec4 p0 = at(i, 0), p1 = at(i + 1, 0), a0 = at(i, 1), a1 = at(i + 1, 1), d0 = at(i, 2), d1 = at(i + 1, 2);
  float gap = distance(p0.xyz, p1.xyz);
  vec3 p = (2.0 * k3 - 3.0 * k2 + 1.0) * p0.xyz + (k3 - 2.0 * k2 + k) * gap * d0.xyz + (3.0 * k2 - 2.0 * k3) * p1.xyz + (k3 - k2) * gap * d1.xyz;
  vec3 dir = normalize(mix(d0.xyz, d1.xyz, k)), side = mix(a0.xyz, a1.xyz, k); side = normalize(side - dir * dot(side, dir));
  vec3 up = cross(dir, side), o = position;
  float fat = mix(p0.w, p1.w, k), kind = aRow.z;
  if (aRow.x < 0.5) fat *= 1.0 + uBreath * 0.045;
  o.xy *= fat;
  // feathers on end: each tip leaves the skin, a little unevenly, and shivers
  float shiver = sin(uT * 9.0 + aRow.w * 40.0) * 0.12 + sin(uT * 1.7 + aRow.w * 25.0 + aRow.y * 5.0) * 0.10;
  o.xy += normalize(o.xy + 1e-5) * aFx.w * (uRuffle * (0.8 + 0.5 * aRow.w) + shiver * uStir * (0.5 + uRuffle));
  if (kind > 1.5 && kind < 2.5) { float t = aUv.y * aUv.y; o.x += t * 0.0045 * uStir * sin(uT * 2.1 - aRow.y * 7.0 + aRow.w * 3.0); o.z += t * 0.003 * uStir * sin(uT * 1.7 + aRow.w * 9.0); }
  if (kind > 3.5 && kind < 4.5) { float t = aUv.y * aUv.y; o.xy *= 1.0 + t * (0.13 * uBreath + 0.05 * sin(uT * 2.0 - aUv.x * 12.566)); }
  vec3 here = p + side * o.x + up * o.y + dir * o.z;
  vec3 n = normalize(side * normal.x + up * normal.y + dir * normal.z);
  vec4 w = texture2D(uWeave, onMap(here.xz)), g = texture2D(uGlowMap, onMap(here.xz));
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) + uMoon * (0.45 + 0.55 * canopy(here.xz)) * max(0.0, (dot(n, uMoonDir) + 0.35) / 1.35);
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - here; float d2 = dot(j, j);
  L += uJellyColor * uJellyLight * 1.5 / (d2 + 0.006) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d2 + 1e-6), n)));
  L += (g.rgb * 1.6 + uPulse * w.r * 1.2) * exp(-max(0.0, here.y - uGround) * 7.0);
  vL = L * 0.62; vN = n; vV = cameraPosition - here; vUv2 = aUv; vFx = aFx; vKind = vec2(kind, aRow.w);
  vFx.w = mix(a0.w, a1.w, k);                          // light sent along this curve
  if (aRow.x > 0.5 && aRow.x < 1.5) vFx.w += uThroat * exp(-pow((aRow.y - uThroat) * 7.0, 2.0)) * 1.6;
  vec4 mvPosition = viewMatrix * vec4(here, 1.0); gl_Position = projectionMatrix * mvPosition; vHaze = hazeAt(-mvPosition.z);
  #include <logdepthbuf_vertex>
}`;
const COMMON = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uNoise; uniform vec3 uHaze, uMoon, uMoonDir, uPulse, uNectar, uRot, uHeart, uDown, uBack, uDark, uPlumeA, uPlumeB, uPlumeC; uniform float uT, uSick, uLine, uHope, uFlash, uEye;
centroid varying vec3 vN, vV, vL; centroid varying vec4 vFx; centroid varying vec2 vUv2; varying float vHaze;
flat varying vec2 vKind;
float sickHere() { return uSick * smoothstep(uLine - 0.12, uLine + 0.02, vFx.y); }   // healed from the feet up as uLine climbs
float edgeOf() { return uSick * smoothstep(0.1, 0.0, abs(vFx.y - uLine)) * step(0.01, uLine); }
// it stands between you and the jelly sometimes: close to the eye it thins out instead of filling the screen
void thin() { float d = length(vV); if (d < 0.34) { vec2 q = mod(floor(gl_FragCoord.xy), 4.0); float h = fract(dot(q, vec2(0.25, 0.5625)) + 0.5 * mod(q.x + q.y, 2.0)); if (h >= smoothstep(0.12, 0.34, d)) discard; } }
`;
const TAIL = /* glsl */`
  col += uFlash * vec3(0.8, 0.85, 0.85);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const BODY = /* glsl */`${COMMON}
void main() {
  #include <logdepthbuf_fragment>
  thin();
  vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n;
  float kind = vKind.x, id = vKind.y, s = sickHere(), rim = pow(1.0 - abs(dot(n, v)), 2.4), beat = 0.75 + 0.25 * sin(uT * 1.05);
  vec3 col, own = vec3(0.0); float crack = 0.0;
  if (kind > 2.5 && kind < 3.5) {                        // an eye: a dark bead, a lit ring, a glint, and the lid closing from above
    float r = length(vUv2 * vec2(1.0, 1.15)), lid = smoothstep(-0.12, 0.12, vUv2.y - (uEye * 2.3 - 1.25));
    vec3 glow = mix(uPulse * 1.5 + 0.45, uRot * 2.0 + vec3(0.25, 0.10, 0.0), s);
    col = mix(vec3(0.012, 0.016, 0.022), glow, smoothstep(0.44, 0.54, r) * smoothstep(0.92, 0.80, r));
    col += smoothstep(0.17, 0.06, distance(vUv2, vec2(0.18, 0.26))) * vec3(0.9);
    col = mix(col, mix(uBack, uDark, 0.5) * vL * 1.1, max(lid, smoothstep(0.84, 0.94, r)));
  } else if (kind > 3.5) {                               // the mantle: a jellyfish's bell, veins of light running to a lit hem
    float vein = smoothstep(0.86, 1.0, cos(vUv2.x * 6.2832 * 18.0)) * smoothstep(0.1, 0.5, vUv2.y), hem = smoothstep(0.86, 0.98, vUv2.y), cloud = texture2D(uNoise, vUv2 * vec2(2.0, 0.6)).r;
    vec3 base = mix(uHeart * 0.55, uPlumeC, 0.35 + 0.5 * cloud) * (0.45 + 0.65 * vUv2.y);
    col = mix(base, vec3(dot(base, vec3(0.33))) * vec3(0.62, 0.40, 0.42), s) * vL;
    own = mix((uPulse * (vein * 0.55 + hem * 0.9) + uHeart * (0.10 + rim * 0.45)) * (0.7 + 0.5 * uHope), uRot * (vein * 0.28 + hem * 0.55 + rim * 0.12), s);
  } else {
    float tone = vFx.z; vec3 base;
    vec3 ramp = mix(uDown, uBack, smoothstep(0.30, 0.72, tone)); ramp = mix(ramp, uDark, smoothstep(0.72, 1.0, tone));
    if (kind > 0.5 && kind < 1.5) {                      // a feather: rib, slanting barbs, dark where the one above covers it, a pale lip
      float x = abs(vUv2.x), y = vUv2.y, rib = smoothstep(0.16, 0.03, x) * smoothstep(1.0, 0.6, y), barb = 0.5 + 0.5 * sin((y * 1.0 - x * 0.55) * 46.0 + id * 9.0), lip = smoothstep(0.62, 0.98, max(x, y * 1.02 + x * 0.12));
      base = ramp * (0.72 + 0.34 * id) * (0.80 + 0.32 * barb) * mix(0.34, 1.0, smoothstep(0.02, 0.62, y));
      base = mix(base, ramp * 1.55 + 0.05, lip * 0.55 + rib * 0.30);
      own = uPulse * (lip * 0.09 + rib * 0.10) * (0.5 + 0.8 * uHope);
      crack = smoothstep(0.10, 0.0, abs(texture2D(uNoise, vUv2 * vec2(0.10, 0.14) + id * 7.0).g - 0.5)) * step(0.68, fract(id * 13.0));
    } else {
      float grain = texture2D(uNoise, vUv2 * vec2(0.6, 0.9)).g;
      base = ramp * (0.70 + 0.55 * grain);
      crack = smoothstep(0.036, 0.0, abs(texture2D(uNoise, vUv2 * vec2(0.30, 0.42) + 0.3).g - 0.5));
      // the breast: seen into, ribs over a beating heart
      float bare = max(0.0, -tone), ribs = smoothstep(0.55, 1.0, sin(vUv2.y * 62.0 - vUv2.x * 5.0));
      own = (uHeart * bare * (0.55 + 0.75 * beat * beat) + uPulse * bare * ribs * 0.65) * (1.0 - 0.75 * s) + uRot * s * bare * (0.20 + 0.45 * ribs) * (0.6 + 0.4 * sin(uT * 2.3));
      if (kind > 1.5) base *= 1.2;
    }
    vec3 burnt = vec3(dot(base, vec3(0.33))) * vec3(0.52, 0.42, 0.44);
    col = mix(base, burnt, s * 0.92) * vL;
    float shine = pow(max(0.0, dot(n, normalize(v + uMoonDir))), 26.0); col += uMoon * shine * 0.30;
    own += (1.0 - s) * uPulse * (rim * 0.36 + vFx.x * 1.15) * (0.7 + 0.5 * uHope);
    own += s * uRot * (crack * 1.15 * (0.75 + 0.35 * sin(uT * 5.0 + id * 6.0)) + rim * 0.15 + vFx.x * 0.42);
  }
  col += own + mix(uPulse, uRot, s) * vFx.w * 0.8 + edgeOf() * (uPulse + 0.25) * 0.8;
${TAIL}`;
const PLUME = /* glsl */`${COMMON}
void main() {
  #include <logdepthbuf_fragment>
  thin();
  float x = abs(vUv2.x), y = vUv2.y, seed = vFx.z;
  // a fern's outline: barbs with gaps between them, closing toward the rib
  float k = y * 17.0 - x * 2.2, f = fract(k), gap = smoothstep(0.42, 1.0, x) * 0.5;
  if (f < gap || (y > 0.04 && x > 0.985)) discard;
  vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.0) n = -n;
  float s = sickHere(), rim = pow(1.0 - abs(dot(n, v)), 2.0), grain = texture2D(uNoise, vec2(vUv2.x * 0.2 + seed, y * 0.7)).g;
  float rib = smoothstep(0.10, 0.02, x), vein = smoothstep(0.14, 0.0, abs(f - 0.5 - gap * 0.5)) * (1.0 - x * 0.5), fine = 0.5 + 0.5 * sin((y * 1.0 - x * 0.13) * 210.0);
  vec3 base = mix(mix(uPlumeA, uPlumeB, smoothstep(0.25, 0.72, y)), uPlumeC, smoothstep(0.80, 0.99, y) * 0.8) * (0.60 + 0.6 * grain + 0.18 * fine);
  vec3 col = mix(base, vec3(dot(base, vec3(0.33))) * vec3(0.62, 0.42, 0.46), s) * vL * 1.15;
  // light through it from behind, as through a leaf
  col += base * uMoon * max(0.0, -dot(n, uMoonDir)) * 0.22 * (1.0 - s * 0.6);
  // the eye near its tip: nectar held in a cup of light
  float d = length(vec2(vUv2.x * 0.95, (y - 0.80 - 0.10 * (1.0 - x)) * 3.4)), cup = smoothstep(0.36, 0.22, d), ring = smoothstep(0.10, 0.0, abs(d - 0.42)), ring2 = smoothstep(0.06, 0.0, abs(d - 0.60));
  col += (1.0 - s) * (0.55 + 0.6 * uHope) * (uPulse * (rib * 0.42 + vein * 0.16 * smoothstep(0.1, 0.7, y) + ring * 0.75 + ring2 * 0.25 + rim * 0.06) + uNectar * cup * 1.25);
  float crack = smoothstep(0.06, 0.0, abs(texture2D(uNoise, vec2(vUv2.x * 0.16 + seed * 3.0, y * 0.9)).g - 0.5));
  col += s * uRot * (rib * 0.40 + crack * 0.22 + ring * 0.35 + cup * 0.85 + vein * 0.03);
  col += mix(uPulse, uRot, s) * vFx.w * (0.35 + rib + ring) * 0.8 + edgeOf() * (uPulse + 0.4) * 1.3;
${TAIL}`;

// ------------------------------------------------------------------ posing it
const HIST = 96, _F = { F: V(), R: V(), U: V(), f: V(), r: V(), at: V() }, _G = { F: V(), R: V(), U: V(), f: V(), r: V(), at: V() };
const _d = V(), _s = V(), _p = V(), _q = V(), _h = V(), _b = V(), _c1 = V(), _c2 = V(), _hF = V(), _hR = V(), _hU = V(), _last = V(), _wing = V(), _hip = V(), _knee = V(), _end = V();
// which way a pose faces: F ahead, R aside, U up through its back; f and r the same, level
function frame(o, A) {
  A.f.set(sin(o.yaw), 0, cos(o.yaw)); A.r.set(cos(o.yaw), 0, -sin(o.yaw));
  A.F.copy(A.f).multiplyScalar(cos(o.pitch)).addScaledVector(UP, sin(o.pitch));
  _q.copy(UP).multiplyScalar(cos(o.pitch)).addScaledVector(A.f, -sin(o.pitch));
  A.R.copy(A.r).multiplyScalar(cos(o.roll)).addScaledVector(_q, sin(o.roll));
  A.U.crossVectors(A.F, A.R); A.at.set(o.x, o.y, o.z);
  return A;
}
const off = (A, f, u, r, to) => to.copy(A.at).addScaledVector(A.F, f).addScaledVector(A.U, u).addScaledVector(A.R, r);

export class VeilcraneModel {
  // jungle: its uniforms and land; home: the ground it was put on; size: 1 stands 46 cm tall. Add `holder` to the scene
  constructor(jungle, home, size = 1) {
    this.home = home.clone(); this.size = size; this.land = jungle.land; this.t = 0; this.breath = 0;
    this.pose = { ...REST }; this.past = Array.from({ length: HIST }, () => ({ t: -1, ...REST })); this.head = 0; this.late = Array.from({ length: N }, () => ({ ...REST })); this.o2 = { ...REST };
    this.frames = this.late.map(() => ({ F: V(), R: V(), U: V(), f: V(), r: V(), at: V() }));
    this.feet = [0, 1].map(() => ({ x: 0, y: 0, z: 0, yaw: 0, up: 0 }));   // where each is planted, and how far off the ground it is, by its owner
    this.data = new Float32Array(W * ROWS * 4);
    this.spines = new THREE.DataTexture(this.data, W, ROWS, THREE.RGBAFormat, THREE.FloatType);
    const c = (n, d) => ({ value: lit(n, d) });
    const U = this.uniforms = { ...jungle.uniforms, uSpine: { value: this.spines }, uGround: { value: home.y }, uRuffle: { value: 0 }, uStir: { value: 1 }, uBreath: { value: 0 }, uThroat: { value: 0 }, uEye: { value: 1 },
      uSick: { value: 1 }, uLine: { value: -1 }, uHope: { value: 0 }, uFlash: { value: 0 }, uRot: c('veilcrane-sick', '#ff2a10'), uHeart: c('veilcrane-heart', '#e6a9d8'),
      uDown: c('veilcrane-down', '#cfd8d0'), uBack: c('veilcrane-back', '#3f7d86'), uDark: c('veilcrane-dark', '#2a3a52'), uPlumeA: c('veilcrane-plume-root', '#4b8a92'), uPlumeB: c('veilcrane-plume', '#b589c2'), uPlumeC: c('veilcrane-plume-tip', '#cfe8e4') };
    this.holder = new THREE.Group(); this.holder.name = 'veilcrane';
    const mesh = (geo, frag, name) => {
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERTEX, fragmentShader: frag, side: THREE.DoubleSide }));
      m.name = name; m.userData.noCollide = m.userData.noCameraFade = true;
      geo.boundingSphere = new THREE.Sphere(V(), 0.62 * size); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;   // its points are the world's: the matrix only says where to look for it (update)
      this.holder.add(m); return m;
    };
    this.body = mesh(bodyShape(), BODY, 'veilcrane body'); this.veil = mesh(veilShape(), PLUME, 'veilcrane veil');
    this.beak = V(); this.eyes = V(); this.chest = V();                // where those are in the world (its fight aims with them)
    this.reset();
  }
  // forget what it was doing: nothing trails from the last pose
  reset() { for (const p of this.past) { Object.assign(p, this.pose); p.t = this.t - 1; } this.update(0); }
  // what it was doing `lag` seconds ago
  ago(lag, to) {
    const want = this.t - lag; let i = this.head, a = this.past[i], b = a;
    for (let n = 1; n < HIST && a.t > want; n++) { b = a; i = (i + HIST - 1) % HIST; a = this.past[i]; if (a.t > b.t) { a = b; break; } }
    const k = b.t > a.t ? clamp((want - a.t) / (b.t - a.t)) : 0;
    for (let q = 0; q < CH.length; q++) { const c = CH[q]; to[c] = a[c] + (b[c] - a[c]) * k; }
    return to;
  }
  ground(x, z) { return (this.land.at(this.home.x + x * this.size, this.home.z + z * this.size) - this.home.y) / this.size; }
  // point i of a curve: its place, its side, its way, how fat, how lit
  put(row, i, p, side, dir, fat = 1, light = 0) {
    const d = this.data, k = (row * W + i * 3) * 4, S = this.size, H = this.home;
    d[k] = H.x + p.x * S; d[k + 1] = H.y + p.y * S; d[k + 2] = H.z + p.z * S; d[k + 3] = fat * S;
    d[k + 4] = side.x; d[k + 5] = side.y; d[k + 6] = side.z; d[k + 7] = light;
    d[k + 8] = dir.x; d[k + 9] = dir.y; d[k + 10] = dir.z; d[k + 11] = 0;
  }
  // a curve whose points `at(i, to)` gives; its side carried along it from side0 without twisting
  lay(row, at, side0, fat, light) {
    _last.copy(side0);
    for (let i = 0; i < N; i++) {
      at(Math.min(N - 1, i + 1), _d); at(Math.max(0, i - 1), _s); _d.sub(_s).normalize();
      _last.addScaledVector(_d, -_last.dot(_d)).normalize(); at(i, _p);
      this.put(row, i, _p, _last, _d, fat ? fat(i / (N - 1)) : 1, light ? light(i / (N - 1)) : 0);
    }
  }
  world(p, to) { return to.copy(p).multiplyScalar(this.size).add(this.home); }

  // what of it is solid (elite-solid.js): its trunk, its neck and head, its legs, and what is between its legs, so there is no way under it there. Its plumes and threads give way
  solid(S) {
    const d = this.data, at = (row, i, r) => { const k = (row * W + i * 3) * 4; S.at(d[k], d[k + 1], d[k + 2], r * this.size); };
    at(ROW.body, 2, 0.026); at(ROW.body, 8, 0.042); at(ROW.body, 14, 0.042); at(ROW.body, 19, 0.028); S.cut();
    for (let i = 0; i < N; i += 4) at(ROW.neck, i, 0.015); S.cut(); at(ROW.head, 0, 0.018); at(ROW.head, 10, 0.014);
    for (const row of [ROW.legs, ROW.legs + 1]) { S.cut(); for (let i = 0; i < N; i += 5) at(row, i, 0.009); }
    { const a = (ROW.legs * W + (N - 1) * 3) * 4, b = a + W * 4; if (Math.hypot(d[a] - d[b], d[a + 2] - d[b + 2]) < 0.1) { S.cut(); at(ROW.body, 9, 0.04); S.at((d[a] + d[b]) / 2, (d[a + 1] + d[b + 1]) / 2 + 0.02, (d[a + 2] + d[b + 2]) / 2, 0.03 * this.size); } }   // (nothing between its feet when it stands astride you: its Waltz steps)
  }

  // Draw `this.pose` (and `this.feet`), dt later than the last one. Everything below only reads them.
  update(dt) {
    this.t += dt;
    const o = this.pose, t = this.t, U = this.uniforms;
    if (dt > 0 || this.past[this.head].t < t) { if (t - this.past[this.head].t > 0.008) this.head = (this.head + 1) % HIST; const p = this.past[this.head]; p.t = t; for (let q = 0; q < CH.length; q++) p[CH[q]] = o[CH[q]]; }
    U.uRuffle.value = o.ruffle; U.uStir.value = o.stir; U.uBreath.value = this.breath = sin(t * (2.1 + 1.6 * o.ruffle)); U.uThroat.value = o.throat; U.uEye.value = o.eye; U.uHope.value = o.hope;
    const A = frame(o, _F);
    // the torso: a seed lying a little nose-up, curling at the tail when it bows
    this.lay(ROW.body, (i, to) => { const u = i / (N - 1); return off(A, -0.098 + TORSO * u, 0.010 * sin(u * PI) + 0.018 * u * u - 0.004 - 0.02 * clamp(-o.pitch) * (1 - u) ** 2, 0, to); }, A.R);
    this.neck(o, A); this.crest(t); this.threads(t, A); this.legs(o, A); this.plumes(t);
    this.spines.needsUpdate = true;
    this.world(off(A, 0.02, 0, 0, _p), this.chest);
    // (culling: a ball round it, moved with it)
    for (const m of this.holder.children) m.matrixWorld.makeTranslation(this.home.x + o.x * this.size, this.home.y + (0.25 + o.y - REST.y) * this.size, this.home.z + o.z * this.size);
  }

  // One length always, so drawn in it folds to an S, and reaching out it runs straight
  neck(o, A) {
    const q = this.ago(0.05, this.o2), Q = frame(q, _G), B = off(A, 0.066, 0.022, 0, _b);
    _h.set(q.x, 0, q.z).addScaledVector(Q.f, q.hf).addScaledVector(Q.r, q.hr); _h.y = q.hy + (q.y - REST.y) * 0.85;
    const yaw = q.yaw + q.hyaw; this.headFrame(yaw, q.hp, q.tilt);
    _d.subVectors(_h, B); const far = _d.length(), LONG = NECK; if (far > LONG * 0.985) _h.copy(B).addScaledVector(_d, LONG * 0.985 / far);
    _c1.copy(A.F).multiplyScalar(mix(0.95, 0.25, q.arch)).addScaledVector(UP, mix(0.25, 1, q.arch)).normalize();
    _c2.copy(_hF).multiplyScalar(mix(-0.95, -0.75, q.arch)).addScaledVector(UP, mix(-0.12, 0.75, q.arch)).normalize();
    const bend = (k, u, to) => { const v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u; return to.set(0, 0, 0).addScaledVector(B, a + b).addScaledVector(_c1, b * k).addScaledVector(_h, c + d).addScaledVector(_c2, c * k); };
    let lo = 0.01, hi = 0.4;
    for (let n = 0; n < 11; n++) { const k = (lo + hi) / 2; let long = 0; bend(k, 0, _p); for (let i = 1; i <= 10; i++) { bend(k, i / 10, _s); long += _s.distanceTo(_p); _p.copy(_s); } if (long < LONG) lo = k; else hi = k; }
    this.lay(ROW.neck, (i, to) => bend(lo, i / (N - 1), to), A.R, (u) => 1 + 0.10 * o.ruffle * (1 - u));
    // the head, and its beak opening under it
    const at = (f, u, to) => to.copy(_h).addScaledVector(_hF, f).addScaledVector(_hU, u);
    for (let i = 0; i < N; i++) { const u = i / (N - 1); this.put(ROW.head, i, at(-0.016 + SKULL * u, 0.003 * sin(u * 3) - 0.008 * smooth(0.45, 1, u) ** 2, _p), _hR, _hF); }
    const a = 0.10 + 0.55 * clamp(q.jaw); _d.copy(_hF).multiplyScalar(cos(a)).addScaledVector(_hU, -sin(a));
    for (let i = 0; i < N; i++) { const f = -0.016 + SKULL * i / (N - 1) - 0.018; at(0.018, 0.002, _p).addScaledVector(_d, f); if (q.jaw < 0.02) at(-0.016 + SKULL * i / (N - 1), 0.003 * sin(i / (N - 1) * 3) - 0.008 * smooth(0.45, 1, i / (N - 1)) ** 2, _p); this.put(ROW.jaw, i, _p, _hR, q.jaw < 0.02 ? _hF : _d); }
    this.world(at(SKULL - 0.017, -0.006, _p), this.beak); this.world(_h, this.eyes);
  }
  headFrame(yaw, nod, tilt) {
    _hF.set(sin(yaw) * cos(nod), sin(nod), cos(yaw) * cos(nod)); _s.set(cos(yaw), 0, -sin(yaw)); _q.crossVectors(_hF, _s);
    _hR.copy(_s).multiplyScalar(cos(tilt)).addScaledVector(_q, sin(tilt)); _hU.crossVectors(_hF, _hR);
  }
  // five stems that trail whatever the head does
  crest(t) {
    for (let k = 1; k < N; k++) this.ago(0.05 + 0.24 * k / (N - 1), this.late[k]);
    for (let i = 0; i < 5; i++) {
      const s = (i - 2) / 2, seg = (CREST - 0.018 * Math.abs(s)) / (N - 1), q0 = this.late[1];
      this.headFrame(this.o2.yaw + this.o2.hyaw, this.o2.hp, this.o2.tilt);
      _p.copy(_h).addScaledVector(_hF, -0.004 - 0.002 * Math.abs(s)).addScaledVector(_hU, 0.0095).addScaledVector(_hR, s * 0.004); _last.copy(_hR);
      for (let k = 0; k < N; k++) {
        const u = k / (N - 1), q = k ? this.late[k] : q0, a = mix(-0.35, 1.75, q.crest) - 0.9 * u * (1.1 - q.crest) + 0.10 * q.stir * sin(t * 2.4 - u * 2.5 + i);
        this.headFrame(q.yaw + q.hyaw, q.hp, 0);
        _d.copy(_hF).multiplyScalar(-cos(a)).addScaledVector(_hU, sin(a)).addScaledVector(_hR, s * (0.18 + 0.5 * q.crest)).normalize();
        if (k) _p.addScaledVector(_d, seg);
        _last.addScaledVector(_d, -_last.dot(_d)).normalize(); this.put(ROW.crest + i, k, _p, _last, _d);
      }
    }
  }
  // fine threads under the breast, kin of the Elderbell's: they hang, and swing after it
  threads(t, A) {
    for (let k = 0; k < N; k++) frame(this.ago(0.08 + 0.42 * k / (N - 1), this.late[k]), this.frames[k]);
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * TAU, seg = THREAD * (0.75 + 0.32 * ((i * 0.618) % 1)) / (N - 1);
      off(A, 0.026 + 0.03 * cos(a), -0.026, 0.016 * sin(a), _p); _last.copy(A.R);
      for (let k = 0; k < N; k++) {
        const u = k / (N - 1), Q = this.frames[k];
        _d.copy(Q.at).addScaledVector(Q.F, 0.026 + 0.045 * cos(a)).addScaledVector(Q.R, 0.03 * sin(a)).sub(A.at); _d.y = 0; _d.multiplyScalar(5);
        const l = _d.length(); if (l > 2.2) _d.multiplyScalar(2.2 / l);
        _d.addScaledVector(A.f, 0.12 * sin(t * 1.8 - u * 3 + i)).addScaledVector(A.r, 0.12 * cos(t * 1.5 - u * 3 + i * 2)); _d.y = -1; _d.normalize();
        if (k) _p.addScaledVector(_d, seg);
        _last.addScaledVector(_d, -_last.dot(_d)).normalize(); this.put(ROW.threads + i, k, _p, _last, _d);
      }
    }
  }
  // hip, a knee that bends backward, and the foot where it was planted
  legs(o, A) {
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, foot = this.feet[i], air = i ? o.airR : o.airL;
      off(A, -0.006, -0.014, s * 0.019, _hip);
      // held: hanging back under it, or (tuck) folded up against the breast
      _q.copy(_hip).addScaledVector(A.f, mix(-0.075, 0.020, o.tuck)).addScaledVector(UP, mix(-0.205, -0.088, o.tuck)).addScaledVector(A.r, s * 0.004 - s * 0.022 * o.tuck);
      _end.set(foot.x, foot.y + 0.004, foot.z).lerp(_q, air);
      _d.subVectors(_end, _hip); const far = Math.min(_d.length(), LEG * 0.995); _d.normalize();
      const a = (THIGH * THIGH - SHANK * SHANK + far * far) / (2 * far), out = sqrt(Math.max(0, THIGH * THIGH - a * a));
      _s.copy(A.f).multiplyScalar(-1).addScaledVector(A.r, s * 0.18); _s.addScaledVector(_d, -_s.dot(_d)).normalize();
      _knee.copy(_hip).addScaledVector(_d, a).addScaledVector(_s, out); _end.copy(_hip).addScaledVector(_d, far);
      this.lay(ROW.legs + i, (k, to) => { const q = k / (N - 1) * LEG; return q < THIGH ? to.copy(_hip).lerp(_knee, q / THIGH) : to.copy(_knee).lerp(_end, (q - THIGH) / SHANK); }, A.R);
      const up = Math.max(air, clamp(foot.up / 0.05)), yaw = air > 0.5 ? o.yaw : foot.yaw;
      for (let n = 0; n < 4; n++) {
        const a = yaw + (n === 3 ? PI : (n - 1) * mix(0.55, 0.22, up)), l = n === 3 ? 0.022 : TOE;
        _wing.set(cos(a), 0, -sin(a));
        this.lay(ROW.toes + i * 4 + n, (k, to) => { const e = k / (N - 1); to.copy(_end); to.x += sin(a) * l * e * mix(1, 0.45, up); to.z += cos(a) * l * e * mix(1, 0.45, up); to.y += 0.0045 * sin(e * 3) - 0.0035 * e * (1 - up) - 0.038 * e * up; return to; }, _wing);
      }
    }
  }
  // ten plumes a side, each piece following where the one before it was a moment ago
  plumes(t) {
    for (let k = 0; k < N; k++) frame(this.ago(0.03 + 0.30 * k / (N - 1), this.late[k]), this.frames[k]);
    for (let n = 0; n < PLUMES * 2; n++) {
      const s = n < PLUMES ? -1 : 1, i = n % PLUMES, f = i / (PLUMES - 1), seg = (0.33 + 0.07 * sin(f * PI) - 0.03 * f) / (N - 1), low = 0.006 + 0.0022 * ((i * 3 + (s > 0 ? 1 : 0)) % 8), th = mix(1.45, 0.02, f), L = s < 0 ? 1 : 0;
      off(this.frames[0], -0.080 + 0.082 * f, 0.010 + 0.011 * f, s * (0.010 + 0.014 * f), _p);
      for (let k = 0; k < N; k++) {
        const u = k / (N - 1), q = this.late[k], Q = this.frames[k], open = q.open + L * q.openL, lift = q.lift + L * q.liftL, droop = q.droop + L * q.droopL;
        const az = PI - s * (0.05 + q.sweep + L * q.sweepL + open * (0.10 + 1.75 * f)), el = lift - 0.25 * open * f;
        // spread flat like a wing (az), or raised like a wheel (th)
        _d.copy(Q.F).multiplyScalar(cos(az) * cos(el)).addScaledVector(Q.R, sin(az) * cos(el)).addScaledVector(Q.U, sin(el)).multiplyScalar(1 - q.wheel);
        _d.addScaledVector(Q.R, q.wheel * s * cos(th)).addScaledVector(Q.U, q.wheel * sin(th)).addScaledVector(Q.F, -0.28 * q.wheel);
        _d.y -= droop * u * u * 1.6 - 0.10 * sin(u * 3.1);
        _d.addScaledVector(Q.R, 0.07 * q.stir * u * sin(t * 1.6 - u * 2.6 + i * 0.7 + s)); _d.y += 0.06 * q.stir * u * sin(t * 1.9 - u * 3 + i * 0.9);
        _d.normalize();
        if (k) _p.addScaledVector(_d, seg);
        if (_p.y < 0.09) { const g = this.ground(_p.x, _p.z) + low; if (_p.y < g) _p.y = g; }   // it lies on the ground, each on the one under it
        _s.crossVectors(_d, _q.copy(UP).lerp(Q.F, clamp(q.wheel * 1.6 - 0.3))); if (_s.lengthSq() < 0.02) _s.copy(Q.R); _s.normalize();
        this.put(ROW.veil + n, k, _p, _s, _d);
      }
    }
  }
}
