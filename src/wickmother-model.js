// The Wickmother's body: a great salamander of the Sourmere, about 70 cm nose to tail (her fight is src/wickmother.js,
// her numbers content/elites.kdl).
//
// Marked like a fire salamander: dark wet skin under big pale gold blotches, two rows of them from her tail to her eyes, so
// you know her from the play camera. A broad flat head with a mouth right across it, three feathered gills a side, and on
// her back a clutch of eggs, a cold flame burning in each. Three draws:
//   skin    all of her: one tube from the tip of her tail to her snout, so nothing is joined on (`trunk`), and the lower
//           jaw, tongue, eyes, gills, legs, toes and eggs as tubes and ribbons in the same mesh, worked out each frame
//   breath  the stream of fire out of her mouth (jet.js), only while she breathes it
//   flames  the bog's own Wisps (mire-traps.js Flames) in her colour: one an egg, and whatever her fight sets alight
// Her spine is a `chain`: her shoulders go where `pose` says and every joint after them is drawn along behind, no further
// bent than a back can bend. So she turns by curving, her hips cut the corner and her tail follows by itself; `curl` is
// the curve she settles into. Nothing is allocated per frame. `feet` are where her feet are put (by her fight).
// Her shape is worked out at the size she was drawn at and laid out SIZE times that: her chain, rings and tail are in those
// smaller metres; what goes in and out (pose x and z, feet, hip, world, solid) is in real ones.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { Flames } from './mire-traps.js';
import { Jet } from './jet.js';
import { LOOK } from './look.js';

const TAU = Math.PI * 2, { sin, cos, exp, sqrt, abs, min, max, floor, PI, pow, sign, atan2, hypot } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, wrap = (a) => atan2(sin(a), cos(a));
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), bump = (x, at, wide) => exp(-(((x - at) / wide) ** 2));

// One moment of her. Lengths in metres, angles in radians; x, z: her shoulders, from her spot.
export const REST = {
  x: 0, z: 0, yaw: 0, y: 0.034, cl: 0, hl: 0, arch: 0, roll: 0, curl: 0, squash: 0, shake: 0,   // y: her spine off the ground; chest, hips and the middle of her back lifted; rolled; curled round; squashed; a shudder
  nf: 0, hy: 0.006, hyaw: 0, hp: 0, htilt: 0,                           // the head: thrust out, lifted, turned, nose up, cocked
  jaw: 0.02, tongue: 0, throat: 0, gill: 0.35, eye: 1,                  // mouth open; tongue out to `lick`; throat swollen; gills spread; eyes open
  tl: 0, tc: 0, ts: 0,                                                  // the tail: lifted at its root, curled up over her back (rad, all along it), swung aside
  lit: 1, gulp: 0,                                                      // how high her flames burn; how bright the gas in her throat glows
};
export const EGGS = 9, SIZE = 1.25, SHOULDER = 0.12 * SIZE;             // SHOULDER: her snout ahead of her shoulders
const STEP = 0.0212, HIP = 7, NODES = 22, TAILN = NODES - 1 - HIP;      // her chain: joints this far apart, the hips' joint, how many
// her eggs: along her back (0 shoulders .. 1 hips), aside, how big
const NEST = [[0.02, 0, 0.94], [0.17, -0.5, 1], [0.24, 0.5, 1.05], [0.39, -0.52, 1.1], [0.46, 0.5, 1.02], [0.61, -0.5, 1.04], [0.68, 0.52, 1.1], [0.83, -0.42, 0.95], [0.91, 0.4, 0.9]];
export const STANCE = [[0.082, 0.024], [-0.082, 0.024], [0.078, -0.012], [-0.078, -0.012]].map((p) => p.map((v) => v * SIZE));   // each foot, [aside, ahead] of her shoulders (first two) or hips
const LINKS = [0.047, 0.045];                                           // upper and lower leg

// ------------------------------------------------------------------ shaders
const VERTEX = `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aFx; attribute vec2 aUv; uniform float uGround; uniform float uEgg[${EGGS}];
varying vec3 vN, vV, vL, vFx; varying vec2 vUv2; varying float vHaze, vEgg;
void main() {
  vec3 at = position, n = normalize(normal);
  vec4 w = texture2D(uWeave, onMap(at.xz)), g = texture2D(uGlowMap, onMap(at.xz));
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) + uMoon * (0.45 + 0.55 * canopy(at.xz)) * max(0.0, (dot(n, uMoonDir) + 0.35) / 1.35);
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - at; float d2 = dot(j, j);
  L += uJellyColor * uJellyLight * 1.5 / (d2 + 0.006) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d2 + 1e-6), n)));
  L += (g.rgb * 1.6 + uPulse * w.r * 1.2) * exp(-max(0.0, at.y - uGround) * 7.0);
  vL = L * 0.62; vN = n; vV = cameraPosition - at; vFx = aFx; vUv2 = aUv;
  vEgg = abs(aFx.z - 2.0) < 0.1 ? uEgg[int(aFx.x + 0.5)] : 0.0;
  vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
// vFx: how much her eggs light it (an egg: which one), how far toward her nose (0 the tail, 1 the snout), what it is:
//   -3 inside her mouth, -1 belly, 0 skin (up to 0.4: a leg, where it joins her), 1 toes, 2 an egg, 3 her tongue, 4 a gill, 5 an eye
const FRAGMENT = `#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uNoise; uniform vec3 uHaze, uMoon, uMoonDir, uPulse, uSky, uRot, uRotEdge, uSkin, uMottle, uBelly, uFreckle, uMaw, uGill, uEye, uFire, uShell;
uniform vec2 uNose; uniform float uT, uSick, uLine, uHope, uFlash, uRage, uRimK, uCracks, uLit, uGulp;
varying vec3 vN, vV, vL, vFx; varying vec2 vUv2; varying float vHaze, vEgg;
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  #include <logdepthbuf_fragment>
  float kind = vFx.z, isEgg = step(abs(kind - 2.0), 0.1), isGill = step(abs(kind - 4.0), 0.1), isEye = step(abs(kind - 5.0), 0.1), isTongue = step(abs(kind - 3.0), 0.1);
  vec2 q = vUv2;
  // a gill is a feather: barbs slanting off its stalk, cut out; far off they close up into a narrower blade
  if (isGill > 0.5) {
    float x = abs(q.x), far = smoothstep(0.35, 0.9, fwidth(q.y * 21.0)), edge = 1.0 - 0.25 * q.y - 0.55 * q.y * q.y * q.y, barb = abs(fract(q.y * 21.0 - x * 2.6) - 0.5);
    if (x > edge * mix(1.0, 0.72, far) || (x > 0.13 && barb > mix(0.3 - 0.12 * x, 0.6, far))) discard;
  }
  // healed from her tail to her nose as uLine climbs
  float s = uSick * smoothstep(uLine - 0.1, uLine + 0.02, vFx.y), healing = uSick * smoothstep(0.08, 0.0, abs(vFx.y - uLine)) * step(0.01, uLine);
  vec3 n = normalize(vN), v = normalize(vV); if (isGill > 0.5 && dot(n, v) < 0.0) n = -n;
  vec3 t1 = texture2D(uNoise, q * vec2(2.0, 0.55)).rgb, t2 = texture2D(uNoise, q * vec2(5.0, 1.7) + 0.37).rgb;
  float skin = (1.0 - isEgg) * (1.0 - isEye) * (1.0 - isGill);
  vec3 t3 = texture2D(uNoise, q * vec2(13.0, 4.6) + 0.71).rgb; float near = 1.0 - smoothstep(0.25, 0.7, fwidth(q.y * 4.6) * 16.0), pebble = smoothstep(0.34, 0.66, t3.g);
  n = normalize(n + skin * ((t2 - 0.5) * 0.65 + (t1 - 0.5) * 0.4 + (t3 - 0.5) * 0.9 * near));       // her skin is loose and creased: it breaks the light up
  vec3 wet = normalize(normalize(vN) + skin * ((t2 - 0.5) * 0.45 + (t1 - 0.5) * 0.3));          // the film of water over it is smoother
  float turned = 1.0 - abs(dot(normalize(vN), v)), join = 1.0 - clamp(kind * 2.5, 0.0, 1.0) * step(kind, 0.45), rim = pow(turned, 4.2) * join, outline = smoothstep(0.5, 0.95, turned) * join * (1.0 - 0.7 * smoothstep(-0.3, -0.9, kind)), side = 1.0 - abs(n.y);
  // dark slate, softly mottled; the grooves between her ribs; a paler belly
  float marble = smoothstep(0.40, 0.62, t1.g * 0.62 + t2.b * 0.38); vec3 base = mix(uSkin, uMottle, marble * 0.55) * (0.8 + 0.4 * mix(0.5, pebble, near));
  float rib = smoothstep(0.16, 0.0, abs(fract(q.y * 6.0 + 0.15 * t1.r) - 0.5)) * side * smoothstep(0.42, 0.48, vFx.y) * smoothstep(0.76, 0.72, vFx.y);
  base *= 1.0 - 0.55 * rib;
  float under = smoothstep(-0.25, -0.9, kind) * smoothstep(-2.4, -1.4, kind); base = mix(base, uBelly * (0.75 + 0.5 * t2.g), under * 0.85);
  // her marks, a fire salamander's: a row of big blotches down either side of her spine, no two alike, running into each other
  // here and there; one behind each eye, over the poison glands; and the tops of her legs
  vec2 mp = vec2((q.x - 0.5) * 2.1, q.y), warp = vec2(t1.r - 0.5, t1.b - 0.5) * 0.32; float gap = 9.0;
  for (int i = 0; i < 6; i++) {
    float sd = i < 3 ? -1.0 : 1.0, id = floor(mp.y / 0.52 + 0.25 * sd) + float(i < 3 ? i : i - 3) - 1.0, h = hash2(vec2(id, sd)), h2 = hash2(vec2(id + 9.1, sd));
    gap = min(gap, length((mp + warp - vec2(sd * (0.33 + 0.1 * h2), (id + 0.5 - 0.25 * sd + 0.4 * (h - 0.5)) * 0.52)) * vec2(1.0, 0.72)) - mix(0.11, 0.21, h2));
  }
  vec2 hd = vec2(abs(mp.x), mp.y - uNose.y) + warp * 0.6; gap = mix(gap, min(length((hd - vec2(0.3, -0.5)) * vec2(1.1, 0.7)) - 0.17, length(hd - vec2(0.2, -0.13)) - 0.075), smoothstep(-0.9, -0.75, mp.y - uNose.y) * step(abs(kind), 0.05));
  float fk = smoothstep(0.02, -0.02, gap) * smoothstep(-0.5, -0.1, kind) * step(kind, 0.45) * smoothstep(0.72, 0.6, abs(mp.x));
  base = mix(base, uFreckle * (0.72 + 0.4 * t2.g) * (0.85 + 0.15 * smoothstep(0.0, -0.08, gap)), fk);
  base = mix(base, uFreckle * 0.8, step(0.5, kind) * step(kind, 1.5));                         // her claws and teeth: old bone
  { vec2 d = vec2((abs(q.x - 0.5) - uNose.x) * 0.2, (q.y - uNose.y) * 0.1); base *= 1.0 - 0.95 * smoothstep(0.0026, 0.0012, length(d * vec2(1.0, 0.7))) * step(abs(kind), 0.05) * step(uNose.y - 0.1, q.y); }   // nostrils
  base = mix(base, uMaw * (0.55 + 0.7 * t2.g), max(isTongue, smoothstep(-1.7, -2.6, kind)));
  if (isTongue > 0.5) base *= 1.7;
  vec3 col = base * vL * 1.7;
  float back = vFx.x * (1.0 - isEgg);
  col += uFire * uLit * back * (0.02 + 0.5 * base) * (0.9 + 0.1 * sin(uT * 9.0));             // her eggs light her back
  // wet: a hard shine that breaks over the creases, and the sky along every edge
  vec3 h = normalize(v + uMoonDir); float shine = pow(max(0.0, dot(wet, h)), 110.0) * 0.6 + pow(max(0.0, dot(wet, h)), 18.0) * 0.07;
  col += (uMoon * shine + uSky * (rim * 0.45 + 0.05 * smoothstep(0.55, 0.95, reflect(-v, n).y))) * skin * step(-1.6, kind) + uFire * uLit * back * pow(max(0.0, n.y * 0.6 + 0.4 * dot(n, v)), 18.0) * 0.3;
  if (isEgg > 0.5) {
    // clear jelly round a flame: lit from its heart, a dark little one curled up in it, its skin catching the light
    float face = max(0.0, dot(n, v)), flick = 0.85 + 0.15 * sin(uT * 11.0 + vFx.x * 2.1) * sin(uT * 7.3 + vFx.x);
    vec2 c = (n.xz + 0.18 * vec2(sin(uT * 0.9 + vFx.x), cos(uT * 0.7 + vFx.x * 1.7))) * vec2(1.0, 1.35); float young = smoothstep(0.17, 0.05, abs(length(c - 0.12) - 0.28)) * step(c.x, 0.32);
    float vein = smoothstep(0.05, 0.0, abs(texture2D(uNoise, q * vec2(0.6, 0.35) + vFx.x * 0.13).g - 0.5));
    col = uShell * vL * (0.12 + 1.2 * rim) + uFire * vEgg * flick * (0.05 + 0.95 * pow(face, 2.2)) * (1.0 - 0.8 * young) * (1.0 - 0.55 * vein) + vec3(1.0, 0.8, 0.5) * pow(face, 6.0) * vEgg * 0.7 * (1.0 - young);
    col += uMoon * pow(max(0.0, dot(n, h)), 60.0) * 0.8;
  }
  if (isGill > 0.5) { col = uGill * (0.4 + 0.75 * q.y) * (vL * 1.3 + 0.10) + uFire * uLit * (0.05 + 0.24 * q.y * q.y) * (1.0 - 0.5 * abs(q.x)); col += uRot * s * 0.3 * smoothstep(0.45, 1.0, abs(q.x) + q.y * 0.4); }
  if (isEye > 0.5) {
    // gold threads round a pupil that lies on its side, narrower while she is sick; q.y 1 at the very front of it
    float a = q.x * 6.2832, d = (1.0 - q.y) * 3.1416, ring = smoothstep(1.25, 1.02, d), thread = texture2D(uNoise, vec2(q.x * 3.0, d * 0.12)).g; vec2 e = vec2(cos(a), sin(a)) * d;
    float pupil = smoothstep(1.0, 0.86, length(e / vec2(0.62, 0.36 - 0.14 * s - 0.08 * uRage))); vec3 eye = mix(uEye, uFire, 0.6 * s) * (0.45 + 1.1 * thread) * (0.55 + 0.6 * smoothstep(1.05, 0.5, d));
    col = mix(uSkin * vL * 2.0, eye * (1.5 + 1.2 * uRage), ring); col = mix(col, vec3(0.008), pupil); col += vec3(1.1) * smoothstep(0.955, 0.985, dot(n, normalize(v + vec3(0.1, 0.75, 0.0))));
  }
  // the gas she has drawn in, alight behind the skin of her throat: it rolls about, hottest in the middle, and the skin
  // stretched over it stays dark at its edges, along its veins and in flecks
  float sac = uGulp * smoothstep(0.80, 0.9, vFx.y) * smoothstep(-0.2, -0.9, kind) * smoothstep(-2.4, -1.4, kind);
  if (sac > 0.01) {
    float face = max(0.0, dot(normalize(vN), v)), roll = texture2D(uNoise, q * vec2(1.1, 0.7) + vec2(uT * 0.13, -uT * 0.31)).g, vein = smoothstep(0.055, 0.0, abs(texture2D(uNoise, q * vec2(1.3, 0.8) + 0.53).g - 0.5)), fleck = smoothstep(0.56, 0.68, t2.b);
    float heat = (0.25 + 0.75 * face) * (0.4 + 1.5 * smoothstep(0.32, 0.68, roll)) * (1.0 - 0.75 * vein) * (1.0 - 0.6 * fleck);
    col = mix(col, uSkin * vL * 0.9, clamp(sac * 1.2, 0.0, 0.85)) + sac * (uFire * vec3(0.85, 0.6, 0.4) * heat + vec3(1.0, 0.62, 0.22) * smoothstep(0.7, 1.4, heat) * 1.1);
  }
  // the bog's mark: violet in a few long cracks, deeper along her outline; it burns hot in a frenzy
  float web = abs(texture2D(uNoise, q * vec2(1.0, 0.3) + 0.21).g - 0.5), crack = smoothstep(0.035, 0.004, web) * smoothstep(0.42, 0.6, t1.r) * skin * step(-1.5, kind), hot = clamp(s * crack * uCracks * (0.7 + 0.8 * uRage) * (0.8 + 0.25 * sin(uT * 3.5 + q.y * 5.0)), 0.0, 1.0);
  col += (mix(uRotEdge * 0.5, uRot, smoothstep(0.05, 0.4, hot)) * hot * 1.3 + uRotEdge * s * outline * uRimK * (1.0 - isEye) * (1.0 - min(1.0, sac))) * (1.0 - isEgg) * (1.0 - isGill * 0.6);
  col += fk * uFire * (0.12 * uRage * (0.6 + 0.4 * sin(uT * 5.0 + q.y * 3.0)) + 0.06 * uHope * (1.0 - s));                              // her marks: embers in a frenzy, a little lit from within once she is well
  col += (1.0 - s) * uPulse * rim * 0.12 * uHope + healing * (uPulse + 0.25) * 0.8;
  col += uFlash * vec3(1.0);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ------------------------------------------------------------------ her shape
const SIDES = 34, TR = 26, BR = 26, NR = 5, HR = 24, LN = 16, LS = 14, RINGS = TR + BR + NR + HR;                 // points round the trunk; rings along tail, back, neck, head
// a section's outline, from the middle of the belly round: a soft square rather than an ellipse
const CX = [], CY = [], FOLD = [], TOP = [], LOWER = [];
for (let j = 0; j <= SIDES; j++) {
  const w = j / SIDES * TAU - PI / 2, c = cos(w), s = sin(w), p = 2 / 2.35;
  CX.push(sign(c) * pow(abs(c), p)); CY.push(sign(s) * pow(abs(s), p)); FOLD.push(sign(c) * bump(abs(wrap(w - (c > 0 ? -0.18 : PI + 0.18))), 0, 0.24)); TOP.push(bump(wrap(w - PI / 2), 0, 0.2)); LOWER.push(bump(wrap(w + PI / 2), 0, 0.2));
}
// half as wide at `h` along her head (0 its base, 1 the snout): broadest at the corners of her mouth, blunt in front
const TEETH = 8, HEAD = 0.09, headWide = (h) => (h < 0.27 ? mix(0.037, 0.05, smooth(-0.1, 0.27, h)) : 0.05 * pow(max(0, 1 - pow((h - 0.27) / 0.74, 2.5)), 0.52));
const trunkWide = (u) => 0.034 + 0.008 * sin(PI * clamp(u * 0.9 + 0.08)) - 0.004 * u, trunkHigh = (u) => 0.029 + 0.005 * sin(PI * u);
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _p = V(), _s = V(), _u = V(), _n = V(), _last = V(), _hF = V(), _hR = V(), _hU = V(), _base = V(), _hinge = V(), _jF = V(), _jU = V(), _col = new THREE.Color();
let _ra = 0, _rb = 0;
const tube = (n, sides) => ({ n, sides, P: Array.from({ length: n }, V) });
const ring = () => ({ p: V(), R: V(), U: V(), a: 0.01, t: 0.01, b: 0.01 });

export class WickmotherModel {
  // world: the stage she lives in (its uniforms and land); home: the ground she was put on. Add `holder` to the scene
  constructor(world, home) {
    this.home = home.clone(); this.land = world.land; this.t = 0;
    this.pose = { ...REST };
    this.feet = STANCE.map(() => ({ x: 0, z: 0, up: 0 }));
    this.eggs = NEST.map(([, , size], i) => ({ lit: 1, size, at: V(), out: 1, seed: (i * 0.377) % 1 }));   // lit: how high this one's flame burns; out: how much of it is there (1 in its place, 0 gone)
    this.fires = [];                                                    // other flames this frame, { x, y, z, size, on, seed, lx, lz }: her fight adds them, `update` draws and forgets them
    this.sick = 1; this.line = -1; this.hope = 0; this.rage = 0;
    this.gone = 0; this.pace = 0; this.phase = 0; this.vx = this.vz = 0;
    // her spine: x, z of each joint, the way each link points (from the shoulders back), the ground under it
    this.chain = Array.from({ length: NODES }, () => ({ x: 0, z: 0, a: PI, g: 0, y: 0, ox: 0, oz: 0 }));
    this.tailP = Array.from({ length: TAILN + 1 }, () => ({ p: V(), R: V(), U: V() }));
    this.rings = Array.from({ length: RINGS }, ring);
    const c = (n, d) => ({ value: lit(n, d) }), U0 = world.uniforms;
    const U = this.uniforms = { ...U0, uGround: { value: home.y }, uSick: { value: 1 }, uLine: { value: -1 }, uHope: { value: 0 }, uFlash: { value: 0 }, uRage: { value: 0 }, uLit: { value: 1 }, uGulp: { value: 0 }, uEgg: { value: new Float32Array(EGGS) },
      uNose: { value: new THREE.Vector2(0.07, (TAILN * STEP + HIP * STEP + 0.03 + HEAD * 0.92) / 0.1) }, uRimK: { value: LOOK.num('wickmother-rim', 0.8) }, uCracks: { value: LOOK.num('mire-corrupt-cracks', 0.9) },
      uRot: U0.uCorrupt, uRotEdge: U0.uCorruptEdge,                      // the bog's own mark (mire.js)
      uSkin: c('wickmother-skin', '#15181f'), uMottle: c('wickmother-mottle', '#2c3440'), uBelly: c('wickmother-belly', '#5b5560'), uFreckle: c('wickmother-mark', '#f0d791'), uMaw: c('wickmother-maw', '#7a3448'), uGill: c('wickmother-gill', '#a03a50'),
      uEye: c('wickmother-eye', '#d8a840'), uShell: c('wickmother-egg', '#8fa0a0'), uFire: c('wickmother-flame', '#ff7a14') };
    this.fireSick = lit('wickmother-flame', '#ff7a14'); this.tipSick = lit('wickmother-flame-tip', '#ffd98a'); this.fireWell = lit('wickmother-flame-well', '#63cdb9'); this.tipWell = lit('mire-wisp', '#a8f0e0');
    this.glowSick = new THREE.Color(LOOK.color('wickmother-flame', '#ff7a14')); this.glowWell = new THREE.Color(LOOK.color('wickmother-flame-well', '#63cdb9')); this.glow = this.glowSick.clone();
    this.holder = new THREE.Group(); this.holder.name = 'wickmother';
    this.build();
    this.flames = new Flames(this.holder, world.uniforms, 160); this.flames.mesh.name = 'wickmother flames';
    this.jet = new Jet(this.holder, world.uniforms, { name: 'wickmother breath', deep: lit('wickmother-flame-deep', '#a01204'), hot: this.fireSick, tip: this.tipSick });
    this.uCold = this.flames.mesh.material.uniforms.uCold.value; this.uTip = this.flames.mesh.material.uniforms.uTip.value;
    this.chest = V(); this.headAt = V(); this.mouth = V(); this.snout = V(); this.tailTip = V(); this.backAt = V(); this.lick = V();   // where those are in the world (lick: where her tongue goes)
    this.hip = { x: 0, z: 0, yaw: 0 };                                  // her hips, from her spot (her hind feet stand by them)
    this.reset();
  }
  dispose() { this.holder.removeFromParent(); for (const m of this.holder.children) { m.geometry.dispose(); m.material.dispose(); } }
  reset() { this.straighten(); this.pace = 0; this.gone = this.pose.x + this.pose.z; for (const e of this.eggs) { e.lit = 1; e.out = 1; } this.update(0); }
  // straight out behind her shoulders, or as curled as `curl` says: when she is put somewhere, not when she walks there
  straighten() {
    const C = this.chain, o = this.pose; let a = o.yaw + PI; C[0].x = o.x / SIZE; C[0].z = o.z / SIZE; C[0].a = a;
    for (let i = 1; i < NODES; i++) { a += this.bend(i); C[i].a = a; C[i].x = C[i - 1].x + sin(a) * STEP; C[i].z = C[i - 1].z + cos(a) * STEP; }
    this.px = o.x; this.pz = o.z;
  }
  bend(i) { return this.pose.curl * (i <= HIP ? 0.27 : 0.3) * (i === 1 ? 0.5 : 1); }

  // ---- the mesh: the trunk's rings, then every tube, then the gills' ribbons
  build() {
    const ix = [], fx = [], uv = [], grid = (from, rows, cols) => { for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) { const k = from + i * cols + j; ix.push(k, k + 1, k + cols, k + 1, k + cols + 1, k + cols); } };
    this.tubes = []; let count = RINGS * (SIDES + 1);
    // the trunk: how far along her each ring lies (m from the tail's tip)
    const tail = TAILN * STEP, back = HIP * STEP; this.along = [];
    for (let i = 0; i < RINGS; i++) {
      const r = i < TR ? [0, 1 - pow(1 - i / TR, 1.15)] : i < TR + BR ? [1, 1 - (i - TR) / BR] : i < TR + BR + NR ? [2, (i - TR - BR) / NR] : [3, pow((i - TR - BR - NR) / (HR - 1), 0.8)];
      this.along.push(r);
      const m = r[0] === 0 ? tail * r[1] : r[0] === 1 ? tail + back * (1 - r[1]) : r[0] === 2 ? tail + back + 0.03 * r[1] : tail + back + 0.03 + HEAD * r[1], nose = m / (tail + back + 0.03 + HEAD);
      for (let j = 0; j <= SIDES; j++) {
        const top = max(0, CY[j]), nest = r[0] === 1 ? smooth(1.25, 0.8, r[1]) : r[0] === 0 ? smooth(0.75, 1, r[1]) * 0.8 : r[0] === 2 ? 0.8 : smooth(0.45, 0, r[1]) * 0.7;
        const maw = r[0] === 3 && r[1] > 0.14 && CY[j] < -0.86;
        fx.push(nest * pow(top, 1.5), nose, maw ? -3 : r[0] !== 3 && CY[j] < -0.4 ? -1 : 0); uv.push(0.5 + (j / SIDES - 0.5) * (r[0] === 3 ? max(0.15, headWide(r[1]) / headWide(0)) : 1), m / 0.1);   // (narrowing with her snout, or the skin would streak there)
      }
    }
    grid(0, RINGS, SIDES + 1);
    const add = (n, sides, of) => { const t = tube(n, sides); t.from = count; this.tubes.push(t); for (let i = 0; i < n; i++) for (let j = 0; j <= sides; j++) { const [a, b, c, u, w] = of(i / (n - 1), j / sides); fx.push(a, b, c); uv.push(u ?? j / sides, w ?? i / (n - 1) * 0.8); } grid(count, n, sides + 1); count += n * (sides + 1); return t; };
    this.jaw = add(19, 20, (u, w) => [0.15 * (1 - u), 0.86 + 0.13 * u, sin(w * TAU) > 0.7 && u > 0.35 ? -3 : -1]);
    this.tongueT = add(12, 8, () => [0, 0.95, 3]);
    this.eyes = [0, 1].map(() => add(9, 16, (u, w) => [0, 0.95, 5, w, u]));
    this.lids = [0, 1, 2, 3].map((i) => add(11, 6, (u, w) => [0.1, 0.95, 0, 0.42 + 0.1 * w, u * 0.3 + i * 0.2]));   // (her upper lids, then the lower)
    this.teeth = Array.from({ length: TEETH * 4 }, () => add(4, 5, () => [0, 0.95, 1]));
    this.legs = [0, 1, 2, 3].map((i) => add(LN, LS, (u, w) => [0.12 * (1 - u), i < 2 ? 0.72 : 0.42, 0.15 + 0.25 * smooth(0.5, 0.1, u), 0.3 + 0.36 * w, u * 0.9]));
    this.toes = Array.from({ length: 18 }, (_, i) => add(9, 7, (u, w) => [0, i < 8 ? 0.72 : 0.42, u > 0.72 ? 1 : 0.1, 0.4 + 0.2 * w, u * 0.25]));
    this.eggT = NEST.map((_, i) => add(10, 14, (u, w) => [i, 0.5, 2, w, u]));
    this.cups = NEST.map(() => add(8, 14, (u, w) => [0.9 * u, 0.5, 0, 0.4 + 0.2 * w, u * 0.4]));
    this.stalks = Array.from({ length: 6 }, () => add(6, 5, () => [0.1, 0.9, 0]));
    this.gillFrom = count;                                              // six feathers, 9 rows of 3: the stalk in the middle, a barb's end each side
    for (let g = 0; g < 6; g++) { for (let i = 0; i < 9; i++) for (const x of [-1, 0, 1]) { fx.push(0, 0.9, 4); uv.push(x, i / 8); } grid(count, 9, 3); count += 27; }
    const g = new THREE.BufferGeometry(), f = (s) => new THREE.BufferAttribute(new Float32Array(count * s), s).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', f(3)); g.setAttribute('normal', f(3)); g.setAttribute('aFx', new THREE.Float32BufferAttribute(fx, 3)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    g.boundingSphere = new THREE.Sphere(V(), 0.5 * SIZE);
    const m = this.skin = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide }));
    m.name = 'wickmother skin'; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;   // her points are the world's
    this.holder.add(m); this.pos = g.attributes.position.array; this.nrm = g.attributes.normal.array;
  }

  // the ground's height at (x, z) from her spot, from her spot's
  ground(x, z) { return this.land.at(this.home.x + x, this.home.z + z) - this.home.y; }
  under(x, z) { return this.ground(x * SIZE, z * SIZE) / SIZE; }      // (the same, in her own smaller metres)
  world(p, to) { return to.copy(p).multiplyScalar(SIZE).add(this.home); }
  put3(k, p, n) { k *= 3; const P = this.pos, N = this.nrm; P[k] = p.x * SIZE + this.home.x; P[k + 1] = p.y * SIZE + this.home.y; P[k + 2] = p.z * SIZE + this.home.z; if (n) { N[k] = n.x; N[k + 1] = n.y; N[k + 2] = n.z; } }

  lay(t, side0, r) {
    const n = t.n, S = t.sides; _last.copy(side0);
    for (let i = 0; i < n; i++) {
      _d.subVectors(t.P[min(n - 1, i + 1)], t.P[max(0, i - 1)]); if (_d.lengthSq() < 1e-14) _d.set(0, 1, 0); _d.normalize();
      _s.copy(_last).addScaledVector(_d, -_last.dot(_d)); if (_s.lengthSq() < 1e-10) _s.set(1, 0, 0).addScaledVector(_d, -_d.x); _s.normalize(); _last.copy(_s); _u.crossVectors(_d, _s);
      r(i / (n - 1)); const a = _ra, b = _rb, P = t.P[i];
      for (let j = 0; j <= S; j++) {
        const w = j / S * TAU, cw = cos(w), sw = sin(w);
        _p.copy(P).addScaledVector(_s, cw * a).addScaledVector(_u, sw * b); _n.copy(_s).multiplyScalar(cw * b).addScaledVector(_u, sw * a).normalize(); this.put3(t.from + i * (S + 1) + j, _p, _n);
      }
    }
  }
  // a ball of a tube (an egg, an eye): `ax` the way it faces, `s` across it, sizes along and across; its uv.y is 1 in front
  ball(t, at, ax, s, along, wide, high) {
    _u.crossVectors(ax, s).normalize();
    for (let i = 0; i < t.n; i++) {
      const q = i / (t.n - 1) * PI, c = -cos(q), r = sin(q);
      for (let j = 0; j <= t.sides; j++) {
        const w = j / t.sides * TAU, x = cos(w) * r, y = sin(w) * r;
        _p.copy(at).addScaledVector(ax, c * along).addScaledVector(s, x * wide).addScaledVector(_u, y * high);
        _n.set(0, 0, 0).addScaledVector(ax, c / along).addScaledVector(s, x / wide).addScaledVector(_u, y / high).normalize(); this.put3(t.from + i * (t.sides + 1) + j, _p, _n);
      }
    }
  }
  // the head's frame: f ahead, u up, r aside of its base; and the lower jaw's, from its hinge
  hp(f, u, r, to) { return to.copy(_base).addScaledVector(_hF, f).addScaledVector(_hU, u).addScaledVector(_hR, r); }
  jp(f, u, r, to) { return to.copy(_hinge).addScaledVector(_jF, f).addScaledVector(_jU, u).addScaledVector(_hR, r); }

  // her spine: each joint is drawn after the one before it, bent no further than it goes, easing into `curl`
  drag(dt) {
    const C = this.chain, o = this.pose, dx = o.x - this.px, dz = o.z - this.pz, went = hypot(dx, dz); this.px = o.x; this.pz = o.z;
    if (went > 0.25) { this.straighten(); return; }                     // (put somewhere else)
    if (dt > 0) { const k = 1 - exp(-9 * dt); this.pace += (went / dt - this.pace) * k; this.vx += (dx / dt - this.vx) * k; this.vz += (dz / dt - this.vz) * k; }
    C[0].x = o.x / SIZE; C[0].z = o.z / SIZE; C[0].a = o.yaw + PI; let a = C[0].a; const ease = 1 - exp(-dt * (this.pace > 0.05 ? 1.3 : 3.6 + 2 * abs(o.curl)));
    for (let i = 1; i < NODES; i++) {
      const c = C[i], b = C[i - 1], most = i === 1 ? 0.2 : i <= HIP ? 0.33 : 0.42; let q = wrap(atan2(c.x - b.x, c.z - b.z) - a);
      q = clamp(q + (this.bend(i) - q) * ease, -most, most); a += q; c.a = a; c.x = b.x + sin(a) * STEP; c.z = b.z + cos(a) * STEP;
    }
  }

  // what of it is solid (elite-solid.js): all of her, snout to tail, but the tail's thin end
  solid(S) {
    const h = this.home; for (let i = TR >> 2; i < RINGS - 1; i += 4) { const { p, a, t } = this.rings[i]; S.at(h.x + p.x * SIZE, h.y + (p.y - max(0, a - t) * 0.5) * SIZE, h.z + p.z * SIZE, a * SIZE); }
    S.at(this.snout.x, this.snout.y, this.snout.z, 0.012 * SIZE);
  }

  // Draw `this.pose`, `this.feet`, `this.eggs` and `this.fires`, dt later than the last one
  update(dt) {
    this.t += dt; this.drag(dt);
    const o = this.pose, t = this.t, U = this.uniforms, C = this.chain, R = this.rings, well = clamp(1 - this.sick * (this.line < 0 ? 1 : 0)) * (this.hope > 0.5 ? 1 : 0);
    U.uSick.value = this.sick; U.uLine.value = this.line; U.uHope.value = this.hope; U.uRage.value = this.rage; U.uGulp.value = o.gulp; U.uGround.value = this.home.y;
    U.uFire.value.copy(this.fireSick).lerp(this.fireWell, well); this.uCold.copy(U.uFire.value); this.uTip.copy(this.tipSick).lerp(this.tipWell, well); this.glow.copy(this.glowSick).lerp(this.glowWell, well);
    const shake = o.shake * sin(t * 46), breath = 1 + 0.018 * sin(t * 2.1) + 0.05 * max(0, o.squash), sway = min(1, this.pace * 12) * (1 - 0.45 * smooth(0.6, 1.3, this.pace)), flat = 1 - o.squash * 0.35;
    // ---- where each joint is, over the ground under it. A salamander walks by bending: her back bows out on the side
    // whose front foot is reaching, which carries that shoulder and the other hip forward, and the wave runs on down her tail
    for (let i = 0; i < NODES; i++) {
      const c = C[i], u = i / HIP, tail = max(0, (i - HIP) / TAILN), sx = cos(c.a), sz = -sin(c.a);
      const w = i <= HIP ? sway * 0.02 * cos(this.phase) * sin(PI * u) + shake * 0.004 * cos(i * 1.7) : sway * -(0.02 * min(1, tail * 4) + 0.02 * tail) * cos(this.phase - 0.5 - tail * 3.2) + (0.012 * sin(t * 0.8 - tail * 2.4) * tail + shake * 0.006) * (1 - sway * 0.5);
      c.ox = c.x + sx * w; c.oz = c.z + sz * w; c.g = this.under(c.ox, c.oz);
    }
    for (let i = 0; i < NODES; i++) { const g = (C[max(0, i - 1)].g + C[i].g * 2 + C[min(NODES - 1, i + 1)].g) / 4, u = i / HIP; C[i].y = max(g, C[i].g - 0.004) + (i <= HIP ? o.y + o.cl * (1 - u) + o.hl * u + o.arch * sin(PI * u) : 0); }
    // ---- her tail: link by link from the hips, following the chain on the ground, lifted and curled up over her back
    const T = this.tailP; let pit = 0;
    T[0].p.set(C[HIP].ox, C[HIP].y, C[HIP].oz);
    for (let i = 0; i <= TAILN; i++) {
      const c = C[HIP + i], d = C[min(NODES - 1, HIP + i + 1)], u = i / TAILN, q = T[i], b = i < TAILN ? atan2(d.ox - c.ox, d.oz - c.oz) : this.tailA;
      const a = b + o.ts * u; this.tailA = b;
      pit = o.tl * smooth(-0.1, 0.25, u) + o.tc * pow(u, 1.25) - 0.35 * smooth(0, 0.12, u) * (1 - clamp(abs(o.tl) * 2));
      _d.set(sin(a) * cos(pit), sin(pit), cos(a) * cos(pit)); q.R.set(-cos(a), 0, sin(a)); q.U.crossVectors(_a.copy(_d).negate(), q.R).normalize();
      if (i < TAILN) { const n = T[i + 1].p.copy(q.p).addScaledVector(_d, STEP), low = this.under(n.x, n.z) + mix(0.024, 0.005, (i + 1) / TAILN); if (n.y < low) n.y = low; }
    }
    this.world(T[TAILN].p, this.tailTip);
    this.hip.x = C[HIP].ox * SIZE; this.hip.z = C[HIP].oz * SIZE; this.hip.yaw = C[HIP].a + PI;
    // ---- the head's frame
    const roll = o.roll + shake * 0.05, y0 = o.yaw + shake * 0.03, neckA = y0 + o.hyaw * 0.4, headA = y0 + o.hyaw, rise = (C[0].y - C[2].y) / (2 * STEP) * 0.5, hp = o.hp + rise * 0.5;
    _base.set(C[0].ox + sin(neckA) * (0.03 + o.nf), C[0].y + o.hy + 0.02 * sin(hp) + 0.002, C[0].oz + cos(neckA) * (0.03 + o.nf));
    { const low = this.under(_base.x + sin(headA) * 0.05, _base.z + cos(headA) * 0.05) + 0.021 + max(0, -sin(hp)) * 0.05; if (_base.y < low) _base.y = low; }   // (her chin stays out of the ground)
    _hF.set(sin(headA) * cos(hp), sin(hp), cos(headA) * cos(hp)); _hR.set(cos(headA), 0, -sin(headA)); _hU.crossVectors(_hF, _hR);
    { const q = o.htilt + roll, c = cos(q), s = sin(q); _a.copy(_hR).multiplyScalar(c).addScaledVector(_hU, s); _hU.crossVectors(_hF, _a).normalize(); _hR.copy(_a); }
    // ---- the rings: where, which way up, how wide, how high above and below
    for (let i = 0; i < RINGS; i++) {
      const [part, u] = this.along[i], r = R[i];
      if (part === 0) {                                                 // her tail: round at the root, then a tall blade with a fin above and below
        const x = (1 - u) * TAILN, k = min(TAILN - 1, floor(x)), f = x - k, A = T[k], B = T[k + 1], v = 1 - u;
        r.p.lerpVectors(A.p, B.p, f); r.R.lerpVectors(A.R, B.R, f).normalize(); r.U.lerpVectors(A.U, B.U, f).normalize();
        r.a = (mix(0.031, 0.0035, pow(v, 0.62)) + 0.009 * bump(v, -0.02, 0.09)) * (v > 0.97 ? 0.6 : 1); r.t = (mix(0.026, 0.004, pow(v, 1.7)) + 0.007 * sin(PI * clamp(v * 1.05))) * flat; r.b = mix(0.024, 0.0035, pow(v, 1.4)) + 0.003 * sin(PI * v);
        if (i === 0) { r.a = r.t = r.b = 0.0006; }
      } else if (part === 1) {                                          // her back
        const x = u * HIP, k = min(HIP - 1, floor(x)), f = x - k, f2 = f * f * (3 - 2 * f), A = C[k], B = C[k + 1], P0 = C[max(0, k - 1)], P3 = C[k + 2];
        const cr = (a, b, c, d) => 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
        r.p.set(cr(P0.ox, A.ox, B.ox, P3.ox), cr(P0.y, A.y, B.y, k + 2 > HIP ? 2 * B.y - A.y : P3.y), cr(P0.oz, A.oz, B.oz, P3.oz));
        const a = A.a + wrap(B.a - A.a) * f2; r.R.set(-cos(a), 0, sin(a)); r.U.copy(UP);
        const q = roll * (1 - 0.6 * u), c = cos(q), s = sin(q); _a.copy(r.R).multiplyScalar(c).addScaledVector(r.U, s); r.U.multiplyScalar(c).addScaledVector(r.R, -s); r.R.copy(_a);
        r.a = (trunkWide(u) + 0.007 * bump(u, 0.02, 0.15) + 0.008 * bump(u, 0.98, 0.15)) * (2 - flat) * breath; r.t = trunkHigh(u) * flat * breath; r.b = 0.027 * flat;
      }
    }
    const S0 = R[TR + BR - 1], shoulder = _c.set(C[0].ox, C[0].y, C[0].oz);
    for (let i = TR + BR; i < RINGS; i++) {
      const [part, u] = this.along[i], r = R[i];
      if (part === 2) {                                                 // her neck: a short curve from her shoulders into the head
        const k = smooth(0, 1, u); _a.set(shoulder.x + sin(y0) * 0.014, shoulder.y + 0.001, shoulder.z + cos(y0) * 0.014); _b.copy(_base).addScaledVector(_hF, -0.012);
        const c0 = (1 - u) ** 3, c1 = 3 * u * (1 - u) ** 2, c2 = 3 * u * u * (1 - u), c3 = u ** 3;
        r.p.copy(shoulder).multiplyScalar(c0).addScaledVector(_a, c1).addScaledVector(_b, c2).addScaledVector(_base, c3);
        r.R.copy(S0.R).lerp(_hR, k).normalize(); r.U.copy(S0.U).lerp(_hU, k).normalize(); r.a = mix(0.038, headWide(0), k) + 0.006 * bump(u, 0, 0.45); r.t = mix(trunkHigh(0) * flat, 0.0245, k); r.b = mix(0.027, 0.0215, k) + 0.004 * o.throat * k;
      } else {                                                          // her head: flat on top, the roof of her mouth under it from the jaw's hinge on
        this.hp(HEAD * u, -0.002 * u + 0.004 * smooth(0.45, 1, u), 0, r.p); r.R.copy(_hR); r.U.copy(_hU); r.a = headWide(u); const end = pow(max(0, 1 - pow(u, 5)), 0.5);
        r.t = (mix(0.0245, 0.0135, smooth(0.15, 0.95, u)) + 0.0035 * bump(u, 0.3, 0.16)) * max(0.06, end); r.b = mix(0.0215, 0.0045, smooth(0.02, 0.17, u)) * max(0.1, end);
      }
    }
    // the rings' points, then their normals from the points round them
    const P = this.pos, N = this.nrm, W = SIDES + 1, h = this.home;
    for (let i = 0, k = 0; i < RINGS; i++) {
      const r = R[i], [part, u] = this.along[i], fold = part === 1 ? 0.0085 * (1 + 0.3 * sin(u * 30)) * smooth(0, 0.12, u) : part === 0 ? 0.006 * smooth(0.55, 1, u) : part === 3 ? 0.002 * smooth(0.5, 0.1, u) : 0.004;
      const fin = part === 0 ? 0.0125 * sin(PI * clamp((1 - u) * 1.02)) * (1 + 0.12 * sin(u * 30)) : 0, crown = part === 3 ? u : -1;
      for (let j = 0; j < W; j++, k += 3) {
        let x = r.a * CX[j] + fold * FOLD[j], y = (CY[j] > 0 ? r.t : r.b) * CY[j] + fin * TOP[j] - fin * 0.6 * LOWER[j];
        if (crown >= 0 && CY[j] > 0) y += 0.0078 * bump(crown, 0.5, 0.15) * bump(abs(CX[j]), 0.62, 0.2) + 0.0026 * smooth(0.58, 0.7, crown) * smooth(1, 0.88, crown) * bump(abs(CX[j]), 0.5, 0.2) - 0.0045 * bump(crown, 0.46, 0.32) * bump(CX[j], 0, 0.34);   // her brows, a ridge from each to its nostril, and a dip between
        if (crown >= 0) x += sign(CX[j]) * (0.0042 * bump(crown, 0.17, 0.16) * bump(CY[j], 0.05, 0.6) - 0.0036 * bump(crown, 0.76, 0.13) * bump(CY[j], 0.35, 0.5));   // the muscle of her jaw, and the hollow before her eye
        P[k] = h.x + (r.p.x + r.R.x * x + r.U.x * y) * SIZE; P[k + 1] = h.y + (r.p.y + r.R.y * x + r.U.y * y) * SIZE; P[k + 2] = h.z + (r.p.z + r.R.z * x + r.U.z * y) * SIZE;
      }
    }
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < W; j++) {
      const i0 = max(0, i - 1) * W, i1 = min(RINGS - 1, i + 1) * W, l = (i * W + (j ? j - 1 : SIDES - 1)) * 3, m = (i * W + (j < SIDES ? j + 1 : 1)) * 3, a = (i0 + j) * 3, b = (i1 + j) * 3, k = (i * W + j) * 3, c = R[i].p;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[m] - P[l], vy = P[m + 1] - P[l + 1], vz = P[m + 2] - P[l + 2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const q = (x * (P[k] - h.x - c.x * SIZE) + y * (P[k + 1] - h.y - c.y * SIZE) + z * (P[k + 2] - h.z - c.z * SIZE) < 0 ? -1 : 1) / (sqrt(x * x + y * y + z * z) || 1);
      N[k] = x * q; N[k + 1] = y * q; N[k + 2] = z * q;
    }
    this.face(o, t, shake);
    this.limbs(o);
    this.nest(o, t);
    this.world(shoulder, this.chest); this.world(R[TR + (BR >> 1)].p, this.backAt).addScaledVector(UP, 0.05);
    this.world(this.hp(0.05, 0.005, 0, _p), this.headAt); this.world(this.hp(HEAD, -0.002, 0, _p), this.snout);
    const g = this.skin.geometry; g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; this.world(_p.set(C[4].x, C[4].y, C[4].z), g.boundingSphere.center);
    this.flames.send();
  }

  // ---- lower jaw, tongue, eyes, gills
  face(o, t, shake) {
    const jaw = o.jaw * 0.85, pump = 0.16 * max(0, sin(t * 7.3)) * (1 - o.jaw) * (0.6 + 0.4 * sin(t * 0.7)), th = o.throat + pump;   // (her throat flutters: it's how she breathes)
    this.hp(0.014, -0.007, 0, _hinge); _jF.copy(_hF).multiplyScalar(cos(jaw)).addScaledVector(_hU, -sin(jaw)); _jU.crossVectors(_jF, _hR).normalize(); if (_jU.dot(_hU) < 0) _jU.negate();
    const J = this.jaw;
    for (let i = 0; i < 19; i++) { const u = i / 18, f = mix(-0.028, 0.0735, u); if (f < 0) this.hp(0.014 + f, -0.0115 - 0.001 * u, 0, J.P[i]); else this.jp(f, -0.0055 + 0.0058 * smooth(0.45, 1, u), 0, J.P[i]); }
    this.lay(J, _hR, (u) => { const f = mix(-0.028, 0.0735, u), hd = headWide(clamp((0.014 + f) / HEAD)); _ra = f < 0 ? mix(0.02, 0.0405, u / 0.28) : hd * 0.955 * (u > 0.985 ? 0.3 : 1); _rb = (f < 0 ? 0.0095 : mix(0.0095, 0.0035, smooth(0.3, 1, u))) * (u > 0.985 ? 0.3 : 1); });
    // a swollen throat: push down the underside of the jaw
    if (th > 0.01) { const S = J.sides + 1; for (let i = 0; i < 19; i++) { const u = i / 18, d = 0.022 * th * sin(PI * clamp(u * 1.15 + 0.02)); for (let j = 0; j < S; j++) { const s = sin(j / J.sides * TAU), q = _jU.y > 0 ? (this.jawDown ??= this.findDown()) : 1, k = (J.from + i * S + j) * 3, m = max(0, s * q) * d * SIZE; this.pos[k] -= _hU.x * m; this.pos[k + 1] -= _hU.y * m; this.pos[k + 2] -= _hU.z * m; } } }
    this.world(_p.copy(this.hp(0.074, -0.006, 0, _e)).lerp(this.jp(0.06, 0, 0, _b), 0.5), this.mouth);
    // her tongue: lying in her mouth, or shot out to `lick`, sticky end first
    { const T = this.tongueT.P, k = clamp(o.tongue), from = this.jp(0.012, 0.0015, 0, _a); _e.copy(this.lick).sub(this.home).divideScalar(SIZE); this.jp(0.05, 0.001, 0, _c);
      for (let i = 0; i < 12; i++) { const u = i / 11; T[i].lerpVectors(from, _c, u); if (k > 0) { _b.lerpVectors(from, _e, u).addScaledVector(_hU, 0.03 * sin(PI * u) * (1 - 0.4 * k)); T[i].lerp(_b, k); } }
      this.lay(this.tongueT, _hR, (u) => { const w = k > 0.02 ? 0.0042 + 0.0035 * smooth(0.82, 0.95, u) : 0.012 * sin(PI * clamp(0.15 + 0.8 * u)); _ra = w * (u > 0.99 ? 0.3 : 1); _rb = (k > 0.02 ? w : 0.0022) * (u > 0.99 ? 0.3 : 1); }); }
    // her eyes stand out on the corners of her head, a lid over each
    for (let q = 0; q < 2; q++) {
      const s = q ? 1 : -1, open = clamp(o.eye, 0.04, 1.3); this.hp(0.051, 0.0158, s * 0.0312, _e);
      _a.copy(_hR).multiplyScalar(s * 0.74).addScaledVector(_hU, 0.5).addScaledVector(_hF, 0.45).normalize(); _b.crossVectors(UP, _a); if (_b.lengthSq() < 1e-6) _b.copy(_hF); _b.normalize();
      const r = 0.0094; this.ball(this.eyes[q], _e, _a, _b, r, r, r); _c.crossVectors(_a, _b);
      const fore = sign(_b.dot(_hF)) || 1;
      for (let up = 0; up < 2; up++) {
        const L = this.lids[q + (up ? 0 : 2)];
        for (let i = 0; i < 11; i++) {
          const b = (i / 10 * 2 - 1) * 1.5, slant = sin(b) * fore, edge = up ? mix(-0.12, 0.88, min(1.1, open)) - (0.24 + 0.1 * this.sick) * slant * min(1, open) : mix(-0.16, -0.62, min(1, open)) - 0.08 * slant;
          for (let j = 0; j <= 6; j++) {
            const f = j / 6, ph = mix(up ? 2.5 : -2.1, edge, min(1, j / 5)), k = j === 6 ? 0.98 : 1.1 + 0.09 * sin(PI * f) + (up ? 0.07 : 0.03) * bump(f, 0.72, 0.16);
            _n.copy(_b).multiplyScalar(sin(b)).addScaledVector(_a, cos(b) * cos(ph)).addScaledVector(_c, cos(b) * sin(ph)); this.put3(L.from + i * 7 + j, _p.copy(_e).addScaledVector(_n, r * k), _n);
          }
        }
      }
    }
    // her teeth: small hooks round both jaws, longer near the front; longer yet while she is sick
    for (let i = 0; i < TEETH * 4; i++) {
      const low = i >= TEETH * 2, s = i % 2 ? 1 : -1, m = (i >> 1) % TEETH, h = mix(0.4, 0.965, pow((m + (low ? 0.5 : 0)) / (TEETH - 0.5), 0.8)), long = (0.0034 + 0.0022 * bump(m, TEETH - 2, 1.1) + 0.0006 * (m % 2)) * (0.6 + 0.5 * this.sick) * (low ? 0.75 : 1), T = this.teeth[i].P, w = headWide(h) * (low ? 0.86 : 0.93);
      for (let j = 0; j < 4; j++) { const u = j / 3; if (low) this.jp(HEAD * h - 0.014 - 0.0012 * u * u, 0.0022 + long * u, s * w, T[j]); else this.hp(HEAD * h - 0.0016 * u * u, -0.0022 + 0.004 * smooth(0.45, 1, h) - long * u, s * (w + 0.0006 * sin(PI * u)), T[j]); }
      this.lay(this.teeth[i], _hF, (u) => { _ra = _rb = 0.00125 * (1 - u) + 0.0001; });
    }
    // her gills: three a side behind the head, folded back along her neck or spread wide, always stirring
    for (let g = 0; g < 6; g++) {
      const s = g < 3 ? -1 : 1, m = g % 3, sp = clamp(o.gill, 0, 1.4), long = (0.06 - 0.006 * abs(m - 1)) * (0.92 + 0.14 * sp), S = this.stalks[g].P;
      const out = mix(0.5, 1.0, sp) + shake * 0.1, up = mix(0.12, 0.35, sp) + (1 - m) * mix(0.22, 0.5, sp), back = mix(1.0, 0.35, sp) + 0.06 * sin(t * 1.5 + g * 1.9);
      _a.copy(_hR).multiplyScalar(s * out).addScaledVector(_hU, up).addScaledVector(_hF, -back).normalize();
      _b.copy(_hF).multiplyScalar(-1).addScaledVector(_hU, 0.55).normalize();                    // the way it bows, toward its tip
      this.hp(0.002 - 0.008 * m, 0.011 - 0.0075 * m, s * 0.031, _e);
      const stir = 0.09 * sin(t * 2.3 + g * 1.3) + 0.16 * min(1, this.pace) * sin(t * 9 + g);
      for (let i = 0; i < 6; i++) { const u = i / 5; S[i].copy(_e).addScaledVector(_a, long * u).addScaledVector(_b, long * u * u * (0.34 + stir)); }
      this.lay(this.stalks[g], _hF, (u) => { _ra = _rb = 0.0046 * (1 - 0.8 * u) + 0.0004; });
      // the feather: its barbs lie in the plane of the stalk and the way it bows, turned a little to be seen from above and behind
      const from = this.gillFrom + g * 27;
      for (let i = 0; i < 9; i++) {
        const u = i / 8, x = u * 5, k = min(4, floor(x)); _p.lerpVectors(S[k], S[k + 1], x - k); _d.subVectors(S[k + 1], S[k]).normalize();
        _s.crossVectors(_d, _hR).addScaledVector(_hU, 0.25).addScaledVector(_d, -0.25 * _hU.dot(_d)).normalize(); _n.crossVectors(_d, _s).normalize();
        const w = 0.0165 * (0.55 + 0.45 * sin(PI * clamp(0.1 + 0.8 * u)));
        for (let j = 0; j < 3; j++) { _c.copy(_p).addScaledVector(_s, (j - 1) * w).addScaledVector(_n, abs(j - 1) * -0.004).addScaledVector(_d, abs(j - 1) * 0.004); this.put3(from + i * 3 + j, _c, _n); }
      }
    }
  }
  // which half of the jaw's outline is its underside (+1 where sin > 0): `lay` decides by the way it is laid
  findDown() { _u.crossVectors(_jF, _hR); return _u.dot(_hU) < 0 ? 1 : -1; }

  // ---- her legs: out to the side and bent at the elbow; each foot stays where it was put, as far as the leg goes
  limbs(o) {
    const C = this.chain;
    for (let i = 0; i < 4; i++) {
      const F = this.feet[i], front = i < 2, sd = i % 2 ? -1 : 1, c = C[front ? 0 : HIP], a = front ? o.yaw : c.a + PI, Rx = cos(a), Rz = -sin(a), Fx = sin(a), Fz = cos(a), [l1, l2] = LINKS;
      const H = _c.set(c.ox + Rx * sd * 0.02 - Fx * (front ? 0.008 : 0), c.y - 0.006, c.oz + Rz * sd * 0.02 - Fz * (front ? 0.008 : 0)), fx = F.x / SIZE, fz = F.z / SIZE, foot = _e.set(fx, F.up / SIZE + this.under(fx, fz) + 0.0055, fz);
      _d.subVectors(foot, H); const D = min(_d.length(), (l1 + l2) * 0.99); _d.normalize();
      const k = (l1 * l1 - l2 * l2 + D * D) / (2 * D), up = sqrt(max(0, l1 * l1 - k * k));
      _n.set(Rx * sd * 0.5 - Fx * (front ? 0.55 : -0.45), 0.8, Rz * sd * 0.5 - Fz * (front ? 0.55 : -0.45)); _n.addScaledVector(_d, -_n.dot(_d)).normalize();
      const knee = _a.copy(H).addScaledVector(_d, k).addScaledVector(_n, up), end = _b.copy(H).addScaledVector(_d, D), P = this.legs[i].P;
      { const low = this.under(end.x, end.z) + 0.0055; if (end.y < low) end.y = low; }
      for (let q = 0; q < LN; q++) { const u = q / (LN - 1), v = 1 - u, m = 0.9; P[q].copy(H).multiplyScalar(v * v).addScaledVector(knee, 2 * u * v * m).addScaledVector(end, u * u).addScaledVector(H, u * v * (1 - m)).addScaledVector(end, u * v * (1 - m)); }
      _s.set(Fx, 0, Fz); this.lay(this.legs[i], _p.copy(_s), (u) => { const w = 0.0165 * pow(1 - clamp(u / 0.75), 1.1) + 0.0076 + 0.0034 * bump(u, 0.47, 0.1) + 0.0034 * bump(u, 0.66, 0.12); _ra = w + 0.0062 * smooth(0.84, 0.97, u) + 0.007 * smooth(0.3, 0, u); _rb = u > 0.86 ? mix(w, 0.005, smooth(0.86, 1, u)) : w - 0.004 * smooth(0.3, 0, u); });
      // where it grows out of her its skin faces the way her flank does, so the light runs over the join
      for (let q = 0; q < LN / 2; q++) { const k = smooth(0.45, 0.05, q / (LN - 1)); for (let j = 0; j <= LS; j++) { const v = (this.legs[i].from + q * (LS + 1) + j) * 3, N = this.nrm; _p.set(N[v], N[v + 1], N[v + 2]).lerp(_n.set(Rx * sd * 0.75, 0.66, Rz * sd * 0.75), k).normalize(); N[v] = _p.x; N[v + 1] = _p.y; N[v + 2] = _p.z; } }
      // her toes: four in front, five behind, spread, two knuckles in each and a hooked claw
      const nt = front ? 4 : 5, lift = clamp(F.up / 0.02), Y = a + sd * (front ? 0.35 : 0.85);
      for (let q = 0; q < nt; q++) {
        const tq = this.toes[(front ? i * 4 : 8 + (i - 2) * 5) + q].P, z = q - (nt - 1) / 2, b = Y + z * 0.42, len = 0.0285 - 0.003 * abs(z), ox = sin(b), oz = cos(b);
        for (let m = 0; m < 9; m++) { const u = m / 8; tq[m].set(end.x + ox * len * u, 0, end.z + oz * len * u); tq[m].y = max(this.under(tq[m].x, tq[m].z) + mix(0.003, 0.0008, smooth(0.72, 1, u)), end.y - 0.001 + (0.0055 * bump(u, 0.42, 0.3) + 0.0035 * bump(u, 0.8, 0.12)) * (1 - lift) - 0.011 * u * lift); }
        this.lay(this.toes[(front ? i * 4 : 8 + (i - 2) * 5) + q], UP, (u) => { _ra = _rb = u > 0.72 ? 0.0023 * pow(1 - (u - 0.72) / 0.29, 0.8) + 0.0001 : 0.0033 - 0.0008 * u + 0.001 * bump(u, 0.3, 0.09) + 0.0008 * bump(u, 0.6, 0.08); });
      }
    }
  }

  // ---- the eggs, sunk in her back, and a flame over each
  nest(o, t) {
    const R = this.rings, E = this.uniforms.uEgg.value; let sum = 0;
    for (let i = 0; i < EGGS; i++) {
      const e = this.eggs[i], [u, s, size] = NEST[i], x = (1 - u) * BR, k = min(BR - 1, floor(x)), f = x - k, A = R[TR + k], B = R[TR + k + 1], on = clamp(e.lit * o.lit * e.out, 0, 2.2), r = 0.0112 * size * (0.35 + 0.65 * e.out) * (1 + 0.05 * sin(t * 2.6 + i));
      _p.lerpVectors(A.p, B.p, f); _b.lerpVectors(A.R, B.R, f).normalize(); _a.lerpVectors(A.U, B.U, f).normalize(); const a = mix(A.a, B.a, f), up = mix(A.t, B.t, f);
      _e.copy(_p).addScaledVector(_b, s * a * 0.9).addScaledVector(_a, up * sqrt(1 - s * s * 0.72) - 0.003); this.ball(this.eggT[i], _e, _a, _b, r * 1.05, r, r); this.ball(this.cups[i], _d.copy(_e).addScaledVector(_a, -0.0015 * size), _a, _b, 0.0078 * size, 0.0168 * size, 0.0168 * size);
      E[i] = on; sum += on;
      this.world(_e, e.at);
      if (on > 0.03) this.flames.put(e.at.x, e.at.y + r + 0.007, e.at.z, 0.0118 * size * (0.4 + 0.6 * on), min(1.2, 0.2 + 0.6 * on), e.seed, -this.vx * 0.9, -this.vz * 0.9, e.at.y - 1);
    }
    this.uniforms.uLit.value = min(1.6, sum / EGGS);
    for (const q of this.fires) this.flames.put(q.x, q.y, q.z, q.size, q.on, q.seed, q.lx || 0, q.lz || 0, q.low ?? q.y); this.fires.length = 0;
  }
}
