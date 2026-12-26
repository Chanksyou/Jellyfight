// The Nightmantle's body: the Morrowstrand's manta ray (its fight is src/nightmantle.js, its numbers content/elites.kdl).
//
// 70 cm from wingtip to wingtip. It has swallowed the dawn: that shows down its throat and through ten gill slits, and leaks out of it with every wound; and it keeps the last
// stars on its back. Two draws:
//   skin    all of it, one mesh that never changes: wings, mouth, lobes, eyes, tail. The vertex shader bends it: each wing along a line worked out here from where the beat was a
//           moment ago (`past`), so the tips trail the roots and the back edge trails the front; the tail lies along where its root has lately been
//   shade   its shadow on the ground, in its own shape, which says where it is and how high; and the light it lets fall
// Nothing is allocated per frame. `pose` (REST) is what it is doing at one moment.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { HEAD, LIGHT, FOOT } from './coast-walk.js';
import { LOOK } from './look.js';
import { frame, smooth } from './barrowback-model.js';

const TAU = Math.PI * 2, { sin, cos, exp, abs, min, max, floor, PI, pow, sqrt } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const V = () => new THREE.Vector3();

// One moment of it. Lengths in metres, angles in radians.
export const REST = {
  x: 0, y: 0.16, z: 0, yaw: 0, pitch: 0, roll: 0,        // the middle of it: where (from its spot; y over the ground there), which way, nose up, on its right side
  flap: 0.1, curl: 0.3, asym: 0,                         // the wings: raised at the tips (PI/2: shut over its back), the tips curled up further, the right one higher than the left
  arch: 0, mouth: 0.12, lobe: 0.3,                       // nose and tail bent up; mouth open; the horns beside it: 0 spread out ahead .. 1 rolled in under it
  dawn: 0.6, right: 1, left: 1, gx: 0, gy: 0,            // how brightly it burns inside; its eyes open; where they look (ahead, up)
  ty: 0, tl: 0.05, lie: 0,                               // the tail: swung aside, lifted; 1 where it lies on the ground, and drapes over it
};
const TRAIL = ['x', 'y', 'z', 'yaw', 'pitch', 'flap', 'asym', 'curl', 'ty', 'tl'], HIST = 96;
export const HALF = 0.35, STEPS = 12, LINKS = 14, TAIL = 0.34, STARS = 7;

// its outline: at each share of the way out to a tip, where the front and the back edge are, and how thick it is there (dm)
const K = [0, 0.06, 0.12, 0.155, 0.22, 0.35, 0.5, 0.65, 0.8, 0.9, 0.96, 1], LE = [1.40, 1.39, 1.33, 1.12, 1.00, 0.97, 0.78, 0.40, -0.14, -0.60, -0.93, -1.20], TE = [-1.42, -1.36, -1.26, -1.19, -1.02, -0.74, -0.55, -0.52, -0.66, -0.88, -1.05, -1.22], TH = [0.60, 0.60, 0.57, 0.52, 0.42, 0.27, 0.175, 0.11, 0.066, 0.042, 0.026, 0.004];
const ip = (L, s) => { let i = 0; while (i < K.length - 2 && s > K[i + 1]) i++; const slope = (j) => (L[min(j + 1, K.length - 1)] - L[max(j - 1, 0)]) / (K[min(j + 1, K.length - 1)] - K[max(j - 1, 0)]) * (j ? 1 : 0), h = K[i + 1] - K[i], t = clamp((s - K[i]) / h), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * L[i] + (t3 - 2 * t2 + t) * h * slope(i) + (3 * t2 - 2 * t3) * L[i + 1] + (t3 - t2) * h * slope(i + 1); };
export const front = (s) => ip(LE, s) * 0.1, back = (s) => ip(TE, s) * 0.1;      // (m; s: 0 its middle .. 1 a tip)
const twist = (s, c) => 0.5 + (c - 0.5) * min(1, (front(s) - back(s)) / 0.16);      // (its front and back edges bend apart only where there is wing between them)
const foil = (q) => 2.969 * sqrt(q) - 1.260 * q - 3.516 * q * q + 2.843 * q * q * q - 1.036 * q * q * q * q;
export const BIG = [[-0.17, 0.02], [0.2, 0.012], [-0.06, 0.045], [0.09, -0.04], [-0.235, -0.03], [0.265, -0.045], [0.015, -0.075]];      // the seven it can shake off: [across, along] (m), lit in this order

// ------------------------------------------------------------------ shaders
// aHow: what it is of (0 skin, 1 tail, 2 a horn, 3 an eye), which side, how far out (or along), how far from back to front. aOn: where on it (dm), 1 its back .. -1 its belly (over 1.5: down its throat), how far from tail to nose
const BEND = /* glsl */`
uniform mat4 uBody; uniform vec3 uWing[${(STEPS + 1) * 4}], uTail[${LINKS}]; uniform vec4 uPose;      // uPose: mouth, horns, arch, lying
uniform sampler2D uLand;
float landAt(vec2 p) { return texture2D(uLand, onMap(p)).r; }
vec3 wingAt(float side, float s, float c) { float f = clamp(s, 0.0, 0.9999) * ${STEPS.toFixed(1)}; int i = int(f), o = side > 0.0 ? 0 : ${(STEPS + 1) * 2}; float k = fract(f); return mix(mix(uWing[o + i + ${STEPS + 1}], uWing[o + i + ${STEPS + 2}], k), mix(uWing[o + i], uWing[o + i + 1], k), c); }
`;
const VERTEX = /* glsl */`
${HEAD}
attribute vec3 aMouth; attribute vec4 aHow, aOn;
varying vec4 vOnIt; varying vec2 vKind;
${BEND}
void main() {
  float kind = aHow.x, side = aHow.y, s = aHow.z, c = aHow.w; vec3 p = position + aMouth * uPose.x, n = normal, at;
  if (kind > 0.5 && kind < 1.5) {
    float f = min(s, 0.9999) * ${(LINKS - 1).toFixed(1)}; int i = int(f); vec3 along = normalize(uTail[i + 1] - uTail[i]), X = normalize(cross(vec3(0.0, 1.0, 0.0), along) + 1e-5), Y = cross(along, X);
    at = mix(uTail[i], uTail[i + 1], fract(f)) + X * p.x + Y * p.y; n = X * n.x + Y * n.y;
  } else {
    if (kind < 0.5) {
      vec3 w = wingAt(side, s, c), a = wingAt(side, s, 1.0), b = wingAt(side, s, 0.0); float cs = cos(w.z), sn = sin(w.z), nx = n.x * side;
      p = vec3(side * (w.x - sn * p.y), w.y + cs * p.y, p.z); n = vec3(side * (nx * cs - n.y * sn), nx * sn + n.y * cs, n.z); n.z -= (a.y - b.y) * 8.0 * n.y * s * smoothstep(1.0, 0.7, s);
    } else if (kind < 2.5) { float u = s * s, in_ = uPose.y; p.x -= side * 0.062 * in_ * u; p.y -= 0.03 * in_ * u; p.z -= 0.05 * max(0.0, in_ - 0.4) * u; n.xz = mat2(cos(in_ * u), side * sin(in_ * u), -side * sin(in_ * u), cos(in_ * u)) * n.xz; }
    p.y += uPose.z * p.z * abs(p.z) * (p.z > 0.0 ? 1.0 : -1.0); n.z -= 2.0 * uPose.z * abs(p.z) * (p.z > 0.0 ? 1.0 : -1.0) * n.y;
    at = (uBody * vec4(p, 1.0)).xyz; n = mat3(uBody) * n;
  }
  float ground = landAt(at.xz); if (uPose.w > 0.0 && kind < 1.5) at.y = mix(at.y, max(at.y, ground + 0.003 + max(0.0, position.y) * 0.9), uPose.w);      // (it lies over the bumps, never in them)
  vN = normalize(n); vTint = vec3(1.0); vOnIt = aOn; vKind = vec2(kind, side); stand(at, ground, 0.1, -9.0);
}`;
const FRAGMENT = /* glsl */`
${LIGHT}
uniform vec3 uTop, uTopLit, uBelly, uDark, uPlain, uPlainBelly, uPearl, uDawnRed, uDawnGold, uMark, uStar, uBig[${STARS}]; uniform vec4 uIs, uGlows, uEyes;      // uIs: sick, the line it heals along, leaking, white when hit. uGlows: its gills, its throat, its stars, its rim
varying vec4 vOnIt; varying vec2 vKind;
vec2 dots(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float sky_(vec2 q, float size, float most) { vec2 c = floor(q), h = dots(c), o = fract(q) - 0.5 - (h - 0.5) * 0.6; float on = step(1.0 - most, dots(c + 31.0).x); return on * smoothstep(size, 0.0, length(o)) * (0.45 + 0.55 * h.y) * (0.75 + 0.25 * sin(uT * (1.0 + 3.0 * h.x) + h.y * 40.0)); }
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), eye = normalize(cameraPosition - vAt); if (!gl_FrontFacing) n = -n;
  float kind = vKind.x, sick = uIs.x * smoothstep(uIs.y - 0.08, uIs.y + 0.02, vOnIt.w), edge = uIs.x * step(0.0, uIs.y) * smoothstep(0.07, 0.0, abs(vOnIt.w - uIs.y)), rim = pow(1.0 - abs(dot(n, eye)), 4.5);
  if (kind > 2.5) {      // an eye: black glass, a pale ring that turns to look, and a lid
    vec3 e = vOnIt.xyz; float open_ = vKind.y > 0.0 ? uEyes.x : uEyes.y; vec2 q = vec2(e.z, e.y) - uEyes.zw * 0.45; float r = length(q * vec2(0.8, 1.15)), ring = smoothstep(0.62, 0.52, r) * smoothstep(0.3, 0.38, r) * step(0.0, e.x), lid = smoothstep(-0.05, 0.05, abs(e.y) - open_ * 1.02);
    vec3 col = vec3(0.012, 0.014, 0.022) + mix(ring * uPlainBelly * 0.16, mix(uDawnRed, uDawnGold, exp(-r * r * 22.0)) * exp(-r * r * 9.0) * 1.5, sick) * step(0.0, e.x) + 0.7 * pow(max(0.0, dot(n, normalize(eye + vec3(0.2, 0.8, 0.1)))), 60.0);
    col = mix(col, mix(uPlain, uTopLit, sick) * lightOn(n, 1.0, 0.0) * 1.2, lid); gl_FragColor = vec4(mix(col + uIs.w, hazeOf(-eye), hazeAt(length(cameraPosition - vAt))), 1.0);
  } else {
    vec2 q = vOnIt.xy; float up = vOnIt.z, cave = smoothstep(1.4, 2.4, up) * smoothstep(0.0, 0.3, uGlows.y + 0.3), back_ = smoothstep(-0.25, 0.25, up) * (1.0 - cave), out_ = abs(q.x) / 3.5, ax = abs(q.x);
    vec4 a = texture2D(uNoise, q * 0.11 + 0.2), b = texture2D(uNoise, q * 0.43), c = texture2D(uNoise, q * 1.9); float ang = atan(q.y + 2.6, ax + 0.4), fibre = texture2D(uNoise, vec2(ang * 2.6, ax * 0.05 + sign(q.x) * 0.3)).g;      // (its wings are strung from its shoulders like a fan)
    // sick: night over it, and mother-of-pearl growing in its skin. Well: slate, and a white belly with a few spots of its own
    float blot = smoothstep(0.6, 0.68, b.r * 0.6 + a.g * 0.4 + 0.08 * (c.g - 0.5)); vec3 night = mix(uTop, uTopLit, clamp(0.35 + 0.9 * (a.r - 0.5) + 0.7 * (fibre - 0.5), 0.0, 1.0)), under = uBelly * (0.75 + 0.5 * b.g) * mix(1.0, 0.45, smoothstep(0.35, 0.95, out_)) * (1.0 - 0.7 * blot);
    vec3 slate = uPlain * (0.75 + 0.35 * a.r + 0.35 * fibre), white = uPlainBelly * (0.85 + 0.25 * b.g); white = mix(white, uPlain * 0.6, max(smoothstep(0.6, 1.0, out_), 0.85 * blot * smoothstep(0.55, 0.25, out_)));
    float hook = smoothstep(0.25, 0.6, ax + 0.7 * (b.g - 0.5)) * smoothstep(1.8, 0.8, ax) * smoothstep(0.1, 0.45, q.y - 0.12 * ax + 0.6 * (b.r - 0.5)) * smoothstep(1.05, 0.65, q.y + 0.1 * ax);      // (the pale marks a manta has on its shoulders)
    float vein = smoothstep(0.045, 0.0, abs(texture2D(uNoise, vec2(ang * 0.9 + sign(q.x) * 0.21, ax * 0.09)).r - 0.5)) * smoothstep(0.1, 0.3, out_) * smoothstep(1.0, 0.7, out_) * smoothstep(0.35, 0.6, b.a), pearl = clamp(hook * smoothstep(0.3, 0.55, c.g + 0.1) + vein * 0.8, 0.0, 1.0) * sick * (1.0 - cave);
    slate = mix(slate, uPlainBelly * 0.62, hook * 0.75); vec3 col = mix(mix(white, slate, back_), mix(under, night, back_), sick);
    float skin = 0.5 + 0.5 * sin(b.r * 20.0 + c.r * 5.0 + dot(eye.xz, vec2(3.0, 2.0))); vec3 nacre = uPearl * mix(vec3(1.05, 0.8, 0.98), vec3(0.75, 1.0, 1.05), skin); col = mix(col, nacre * 0.6, pearl);
    // down its throat
    vec3 gum = mix(uDark, uDark * 0.3, smoothstep(1.8, 5.0, up)); col = mix(col, gum, cave);
    n = normalize(n + vec3(c.g - 0.5, 0.0, c.b - 0.5) * 0.16 + vec3(fibre - 0.5) * 0.12 * smoothstep(0.1, 0.4, out_));
    vec3 lit_ = shown(col, n, 0.55 + 0.5 * pearl);
    // the dawn in it: ten slits, its throat, and the red of it through its skin; where it is hurt it cracks open and lets more out
    float gx = ax - (0.42 + 0.1 * sin(q.y * 2.2)), slit = 0.0; for (int k = 0; k < 5; k++) { float d = q.y - (0.62 - 0.21 * float(k)) - 0.55 * gx * gx - 0.1 * gx, w = 0.034 * (1.0 - smoothstep(0.1, 0.22, abs(gx))); slit = max(slit, smoothstep(w, w * 0.3, abs(d)) * smoothstep(0.23, 0.17, abs(gx))); }
    float belly = 1.0 - back_, heart = exp(-dot(q - vec2(0.0, 0.45), q - vec2(0.0, 0.45)) * 1.1), burn = uGlows.x; vec3 warm = mix(uDawnRed, uDawnGold, clamp(0.25 + 0.6 * uIs.z + 0.5 * (c.r - 0.5), 0.0, 1.0));
    lit_ *= 1.0 - 0.8 * slit * belly * max(sick, 0.5); vec3 glow = warm * slit * belly * burn * 1.7 + uDawnRed * heart * belly * burn * 0.16 + uDawnRed * exp(-ax * 2.2) * smoothstep(1.5, 0.6, q.y) * smoothstep(-0.6, 0.6, q.y) * back_ * burn * 0.05;
    float ribs = 0.25 + 0.75 * smoothstep(0.25, 0.8, abs(fract(q.x * 9.0) - 0.5) * 2.0); glow += cave * mix(uDawnRed, uDawnGold, 0.55 * smoothstep(3.0, 5.6, up)) * pow(smoothstep(1.7, 5.4, up), 1.5) * ribs * uGlows.y * 1.7;
    float torn = smoothstep(0.0, 0.3, uIs.z * 1.3 - 0.45 * out_ - 1.1 * texture2D(uNoise, q * 0.07 + 0.6).r + 0.12) * step(kind, 0.5) * (1.0 - cave), split = abs(texture2D(uNoise, q * 0.1 + 0.37 + 0.02 * b.rg).g - 0.5), crack = smoothstep(0.03, 0.0, split) * torn; glow += (mix(uDawnRed, uDawnGold, crack * crack) * crack * 1.2 + uDawnRed * smoothstep(0.13, 0.0, split) * torn * 0.14) * sick * (0.75 + 0.25 * sin(uT * 2.2 + q.x * 3.0));
    // the night it saved, on its back
    float keep = smoothstep(1.0, 0.85, out_) * smoothstep(0.2, 0.8, up) * step(up, 1.4) * sick * uGlows.z; glow += uStar * keep * (sky_(q * 3.1, 0.12, 0.16) * 1.6 + sky_(q * 6.7 + 9.0, 0.16, 0.24) * 0.8 + sky_(q * 13.0 + 3.0, 0.22, 0.3) * 0.35) * (1.0 - 0.7 * pearl);
    if (keep > 0.0) for (int k = 0; k < ${STARS}; k++) { vec2 d = q - uBig[k].xy; float r2 = dot(d, d); glow += uBig[k].z * keep * (uStar * exp(-r2 * 900.0) * 3.0 + uMark * exp(-r2 * 60.0) * 1.1); }
    col = lit_ + glow + mix(uSky * 0.35, uMark, 0.62 * sick) * rim * uGlows.w * mix(0.45, 1.0, sick) + edge * mix(uDawnGold, uPearl, 0.4) * 0.9;
    gl_FragColor = vec4(col + uIs.w, 1.0);
  }
${FOOT}`;
// its shadow: its own outline laid on the ground under it, softer the higher it is, with the light out of its throat in the middle
const SHADE = [/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
attribute vec4 aHow; varying vec3 vShade; uniform float uSoft;
${BEND}
void main() {
  vec3 w = wingAt(aHow.x, min(aHow.y, 1.0), aHow.z), at = (uBody * vec4(aHow.x * w.x * (1.0 + 0.6 * uSoft * aHow.w), w.y, position.z * (1.0 + uSoft * aHow.w), 1.0)).xyz; float ground = landAt(at.xz), high = at.y - ground;
  vShade = vec3(1.0 - aHow.w, smoothstep(-0.03, 0.02, high) / (1.0 + 2.2 * max(0.0, high - 0.05)), exp(-(w.x * w.x + position.z * position.z) * 130.0) * (1.0 - aHow.w)); vec4 mvPosition = viewMatrix * vec4(at.x, ground + 0.0045, at.z, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`, /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec4 uIs, uGlows; uniform vec3 uDawnRed; uniform float uDeep; varying vec3 vShade;
void main() {
  #include <logdepthbuf_fragment>
  float a = smoothstep(0.0, 1.0, vShade.x) * vShade.y * uDeep; vec3 warm = uDawnRed * vShade.z * vShade.y * min(0.16, 0.02 * uGlows.x + 0.05 * uGlows.y + 0.1 * uIs.z * uIs.x);
  gl_FragColor = vec4(warm, a);
}`];

const SIDES = [0, 0.03, 0.06, 0.09, 0.115, 0.135, 0.165, 0.205, 0.255, 0.31, 0.37, 0.44, 0.51, 0.58, 0.65, 0.72, 0.785, 0.845, 0.895, 0.935, 0.965, 0.985, 1];      // where the skin has a rib, out along a wing
const ROUND = [0, 0.08, 0.17, 0.28, 0.42, 0.6, 0.85, 1.15, 1.5, 1.9, 2.3, 2.7, PI, -2.7, -2.3, -1.9, -1.5, -1.15, -0.85, -0.6, -0.42, -0.28, -0.17, -0.08];                  // and its points round one, from the front edge over the back
const _A = { F: V(), R: V(), U: V(), f: V(), r: V(), at: V() }, _p = V(), _q = V();

export class NightmantleModel {
  // world: the stage it lives in (its uniforms and land); home: its spot
  constructor(world, home) {
    this.home = home.clone(); this.land = world.land; this.t = 0; this.pose = { ...REST }; this.head = 0; this.q = {}; this.past = Array.from({ length: HIST }, () => ({ t: -1 }));
    this.sick = 1; this.line = -1; this.leak = 0; this.stars = new Float32Array(STARS); this.floor = home.y;                 // (floor: how high the ground is that it is over: its fight says)
    const c = (n, d) => ({ value: lit(n, d) }), v4 = () => ({ value: new THREE.Vector4() }), arr = (n) => ({ value: Array.from({ length: n }, V) });
    this.uniforms = { ...world.uniforms, uBody: { value: new THREE.Matrix4() }, uWing: arr((STEPS + 1) * 4), uTail: arr(LINKS), uPose: v4(), uIs: v4(), uGlows: v4(), uEyes: v4(), uBig: { value: BIG.map(([x, z]) => new THREE.Vector3(x * 10, z * 10, 0)) }, uSoft: { value: 0.3 }, uDeep: { value: LOOK.num('nightmantle-shade', 0.6) },
      uTop: c('nightmantle-back', '#141629'), uTopLit: c('nightmantle-back-lit', '#2c2a52'), uBelly: c('nightmantle-belly', '#5b5578'), uDark: c('nightmantle-gum', '#3a1c22'), uPlain: c('nightmantle-well', '#5c6674'), uPlainBelly: c('nightmantle-belly-well', '#e2e2dc'), uPearl: c('coast-corrupt', '#f0e2cc'),
      uDawnRed: c('nightmantle-dawn', '#ff6a45'), uDawnGold: c('nightmantle-dawn-hot', '#ffc27a'), uStar: c('nightmantle-star', '#dfe8ff'), uMark: c('nightmantle-edge', '#a24bff') };
    this.holder = new THREE.Group(); this.holder.name = 'nightmantle';
    this.chest = V(); this.mouth = V(); this.root = V(); this.tips = [V(), V()]; this.eyes = [V(), V()];      // where those are in the world (its fight aims with them): the right one, and the left
    this.X = new Float32Array(STEPS + 1); this.buildSkin(); this.buildShade(); this.reset();
  }
  mesh(g, material, name, order) {
    g.boundingSphere = new THREE.Sphere(this.home.clone(), 0.62); const m = new THREE.Mesh(g, material); m.name = name; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;      // (its points are the world's)
    this.holder.add(m); return m;
  }
  dispose() { this.holder.removeFromParent(); for (const m of this.holder.children) { m.geometry.dispose(); m.material.dispose(); } }
  reset() { this.t = 0; for (const p of this.past) { for (const q of TRAIL) p[q] = this.pose[q]; p.t = -1; } this.update(0); }

  buildSkin() {
    const P = [], M = [], H = [], O = [], ix = [], nose = (z) => clamp((z + 0.5) / 0.72), put = (x, y, z, how, on, m = [0, 0, 0]) => { P.push(x, y, z); H.push(...how); O.push(...on, nose(z)); M.push(...m); return P.length / 3 - 1; };
    const weave = (k0, nu, nv, wrap, flip) => { for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const j1 = wrap ? (j + 1) % nv : j + 1, w = wrap ? nv : nv + 1, a = k0 + i * w + j, b = k0 + i * w + j1, c = a + w, d = b + w; ix.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); } };
    // body and wings in one: from the left tip to the right one, a foil round each rib; the middle ones' front points go back into a mouth
    const ribs = [...SIDES.slice(1).reverse().map((s) => -s), ...SIDES];
    for (const s of ribs) for (const k of ROUND) {
      const as = abs(s), c = 0.5 * (1 + cos(k)), up = k < 0 ? -1 : 1, z = mix(back(as), front(as), c), y = ip(TH, as) * foil(1 - c) * (up > 0 ? 0.062 : 0.05) * up, m = smooth(0.135, 0.1, as), f = exp(-((k / 0.62) ** 2)), deep = exp(-((k / 0.2) ** 2));
      put(s * HALF, y, z, [0, s < 0 ? -1 : 1, as, twist(as, c)], [s * 3.5, z * 10, abs(k) < 1e-6 ? 0.2 : sin(k) + 5.6 * m * deep], [0, (up > 0 ? 0.0095 : -0.017) * m * f * (1 - 0.35 * (as / 0.12) ** 2) * smooth(0, 0.16, abs(k)), m * (-0.115 * deep - (up < 0 ? 0.017 * f : 0))]);
    }
    weave(0, ribs.length - 1, ROUND.length, true, false);
    // the horns beside its mouth: flat fins it can unroll
    for (const d of [-1, 1]) {
      const C = new THREE.CatmullRomCurve3([[0.036, -0.001, 0.08], [0.047, -0.0005, 0.114], [0.053, -0.003, 0.146], [0.05, -0.009, 0.174], [0.04, -0.017, 0.198], [0.027, -0.024, 0.21]].map(([x, y, z]) => new THREE.Vector3(d * x, y, z))), k0 = P.length / 3, NU = 10, NV = 10;
      for (let i = 0; i <= NU; i++) { const u = i / NU, at = C.getPoint(u), T = C.getTangent(u), S = _p.set(0, 1, 0).cross(T).normalize().clone(), U = T.clone().cross(S); for (let j = 0; j < NV; j++) { const a = j / NV * TAU, w = 0.021 * sqrt(max(0, 1 - pow(u, 3.2))) * mix(1.15, 0.8, u), t = 0.006 * mix(1.7, 0.6, u) * sqrt(max(0, 1 - u ** 4)), tw = 0.35 * u * d, x = cos(a) * t, y = sin(a) * w, X = x * cos(tw) - y * sin(tw), Y = x * sin(tw) + y * cos(tw); put(at.x + S.x * X + U.x * Y, at.y + S.y * X + U.y * Y, at.z + S.z * X + U.z * Y, [2, d, u, 1], [d * (0.9 + Y * 10), 1.2 + u, 0.3 + 0.4 * cos(a) * d]); } }
      weave(k0, NU, NV, true, false);
    }
    // its eyes, out at the corners of its head, each in its own lids' bulge
    for (const d of [-1, 1]) for (const [r, sx, sz, kind, dx, m, w] of [[0.0135, 0.85, 1.25, 2, -0.0045, 6, 9], [0.0085, 1, 1, 3, 0.0032, 8, 12]]) {
      const k0 = P.length / 3; for (let i = 0; i <= m; i++) for (let j = 0; j < w; j++) { const t = i / m * PI, a = j / w * TAU, e = [cos(t), sin(t) * sin(a), sin(t) * cos(a)]; put(d * (0.0575 + dx + e[0] * r * sx), 0.0045 + e[1] * r * 0.85, 0.108 + e[2] * r * sz + (kind > 2 ? 0.004 : -0.002), [kind, d, 0, 1], kind > 2 ? e : [d * 6, 0.9, 0.7]); }
      weave(k0, m, w, true, d < 0);
    }
    // its tail, and the small fin at the root of it
    { const k0 = P.length / 3, NU = 18, NV = 7; for (let i = 0; i <= NU; i++) for (let j = 0; j < NV; j++) { const u = i / NU, a = j / NV * TAU, r = 0.0088 * pow(1 - u, 0.8) + 0.0009; put(cos(a) * r, sin(a) * r, -0.12 - u * 0.3, [1, 1, u, 0], [0.3 * cos(a), -1.2 - 3 * u, sin(a) + 0.35]); } weave(k0, NU, NV, true, false); }
    { const k0 = P.length / 3; for (let i = 0; i <= 3; i++) for (let j = 0; j < 8; j++) { const h = i / 3, a = j / 8 * TAU; put(cos(a) * 0.003 * (1 - h), 0.008 + h * 0.026, -0.112 + sin(a) * 0.017 * pow(1 - h, 0.7) - h * 0.02, [2, 1, 0, 0], [0.1, -1.1, 0.8]); } weave(k0, 3, 8, true, true); }
    const g = new THREE.BufferGeometry(); for (const [name, a, n] of [['position', P, 3], ['aMouth', M, 3], ['aHow', H, 4], ['aOn', O, 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n)); g.setIndex(ix); g.computeVertexNormals();
    this.skin = this.mesh(g, new THREE.ShaderMaterial({ name: 'nightmantle', uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide }), 'nightmantle skin', 0);
  }
  buildShade() {
    const P = [], H = [], ix = [], S = [0, 0.1, 0.22, 0.36, 0.52, 0.68, 0.84, 1, 1], C = [[1, 1], [1, 0], [0.5, 0], [0, 0], [0, 1]]; let k = 0;      // (each rib: an outer edge, the front, the middle, the back, an outer edge)
    for (const d of [-1, 1]) { S.forEach((s, i) => { for (const [c, soft] of C) { P.push(0, 0, mix(back(s), front(s), c)); H.push(d, s, twist(s, c), max(soft, i === S.length - 1 ? 1 : 0)); } }); for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < C.length - 1; j++) { const a = k + i * C.length + j, b = a + C.length; ix.push(a, a + 1, b, a + 1, b + 1, b); } k += S.length * C.length; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aHow', new THREE.Float32BufferAttribute(H, 4)); g.setIndex(ix);
    this.shade = this.mesh(g, new THREE.ShaderMaterial({ name: 'nightmantle shade', uniforms: this.uniforms, vertexShader: SHADE[0], fragmentShader: SHADE[1], side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 'nightmantle shade', 1);
  }

  // what it was doing `back_` s ago (into this.q)
  ago(back_) {
    const at = this.t - back_, q = this.q; let i = this.head, n = 0; while (n < HIST - 1 && this.past[i].t > at) { i = (i + HIST - 1) % HIST; n++; }
    const a = this.past[i], b = this.past[(i + 1) % HIST], k = n && b.t > a.t ? clamp((at - a.t) / (b.t - a.t)) : 0, to = n ? b : a; for (const c of TRAIL) q[c] = a[c] + (to[c] - a[c]) * k; return q;
  }
  // a point of its body, in its own frame, in the world
  world(x, y, z, to) { return to.copy(_A.at).addScaledVector(_A.R, x).addScaledVector(_A.U, y).addScaledVector(_A.F, z); }
  // where star `i` is
  star(i, to) { const [x, z] = BIG[i], s = abs(x) / HALF * STEPS, j = min(STEPS - 1, floor(s)), W = this.uniforms.uWing.value, o = x > 0 ? 0 : (STEPS + 1) * 2; _q.copy(W[o + j]).lerp(W[o + j + 1], s - j); return this.world(Math.sign(x) * _q.x, _q.y + 0.012, z, to); }

  update(dt) {
    const o = this.pose, U = this.uniforms; if (dt > 0) { this.t += dt; this.head = (this.head + 1) % HIST; const p = this.past[this.head]; p.t = this.t; for (const q of TRAIL) p[q] = o[q]; }
    frame(o, _A); _A.at.x += this.home.x; _A.at.y += this.floor; _A.at.z += this.home.z; U.uBody.value.makeBasis(_A.R, _A.U, _A.F).setPosition(_A.at);
    // the wings: how each stands at every step out to its tip, by where the beat was when it passed there; the back edge a little later than the front
    const W = U.uWing.value, ds = HALF / STEPS;
    for (let e = 0; e < 4; e++) {
      const side = e < 2 ? 1 : -1, late = e % 2 ? 0.075 : 0; let x = 0, y = 0;
      for (let i = 0; i <= STEPS; i++) { const s = i / STEPS, q = this.ago(late + 0.17 * s), a = clamp((q.flap + side * q.asym) * smooth(0.04, 0.42, s) + q.curl * s * s, -1.75, 1.75); if (i) { x += cos(a) * ds; y += sin(a) * ds; } W[e * (STEPS + 1) + i].set(x, y, a); }
      if (!(e % 2)) { this.world(side * x, y, back(1), this.tips[e / 2]); }
    }
    this.chest.copy(_A.at); this.world(0, -0.012, 0.11, this.mouth); this.world(0.066, 0.005, 0.112, this.eyes[0]); this.world(-0.066, 0.005, 0.112, this.eyes[1]);
    // the tail: each link goes the way its root went a moment ago
    const T = U.uTail.value, step = TAIL * (this.stretch || 1) / (LINKS - 1); this.world(0, 0.002 - o.arch * 0.0146, -0.121, this.root); T[0].copy(this.root);
    for (let i = 1; i < LINKS; i++) { const u = i / (LINKS - 1), q = this.ago(0.34 * u), a = q.yaw + PI + q.ty * u * 1.35, l = -q.pitch * (1 - 0.5 * u) + q.tl * u - 0.12 * u; T[i].copy(T[i - 1]); T[i].x += sin(a) * cos(l) * step; T[i].z += cos(a) * cos(l) * step; T[i].y += sin(l) * step; if (o.lie > 0) T[i].y = mix(T[i].y, max(T[i].y, this.land.at(T[i].x, T[i].z) + 0.006), o.lie); }
    U.uPose.value.set(o.mouth, o.lobe, o.arch, o.lie); U.uIs.value.set(this.sick, this.line, this.leak, this.flash || 0); U.uEyes.value.set(clamp(o.right), clamp(o.left), o.gx, o.gy);
    U.uGlows.value.set(o.dawn, o.dawn * smooth(0.05, 0.6, o.mouth), 1, this.rim ??= LOOK.num('nightmantle-rim', 0.7)); this.stars.forEach((k, i) => { U.uBig.value[i].z = k; }); U.uSoft.value = 0.18 + 1.1 * clamp(o.y - 0.05, 0, 0.8);
    for (const m of [this.skin, this.shade]) m.geometry.boundingSphere.center.copy(_A.at);
  }
}
