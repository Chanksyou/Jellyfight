// The Gloamwing's body: the Sourmere's pale moth (its fight is src/gloamwing.js, its numbers content/elites.kdl).
//
// A moon moth about 47 cm from wingtip to wingtip: four pale wings, the back pair drawn out into long tails, an eyespot
// on each; a fat furred body, a plum collar, a round head all eyes, and two feathers for antennae. Three draw calls:
//   wings    each wing a sheet over its own outline, bent along its span by where the beat was a moment ago (`past`), so
//            the tips trail the roots; the tails stream after it. Opaque: a see-through wing costs a phone far more
//   body     everything furred: spine, tufts, head, eyes, feathers, legs; and the stands of reeds it sits on
//   shade    its soft shadow on the ground, which says how high it is
// Nothing is allocated per frame. `pose` (REST) is what it is doing at one moment.
import * as THREE from 'three';
import { lit } from './jungle-shader.js';
import { LOOK } from './look.js';
import { VERTEX, FHEAD, TAIL, frame, smooth } from './barrowback-model.js';

const TAU = Math.PI * 2, { sin, cos, sqrt, abs, min, max, floor, PI, hypot, atan2 } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, wrap = (a) => atan2(sin(a), cos(a));
const V = () => new THREE.Vector3();
const hash = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };
const along = (T, s) => { let i = 1; while (i < T.length - 1 && s > T[i][0]) i++; const a = T[max(0, i - 2)], b = T[i - 1], c = T[i], d = T[min(T.length - 1, i + 1)], u = clamp((s - b[0]) / (c[0] - b[0])); return 0.5 * (2 * b[1] + (c[1] - a[1]) * u + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * u * u + (3 * b[1] - a[1] - 3 * c[1] + d[1]) * u * u * u); };   // a smooth line through [at, value] points

// One moment of it. Lengths in metres from its spot, angles in radians.
export const REST = {
  x: 0, y: 0.13, z: 0, yaw: 0, pitch: 0.15, roll: 0,                   // the middle of its body: where (y: off the ground), which way, nose up, on its side
  flap: 0.15, sweep: 0, asym: 0,                                       // the wings: raised (PI/2: shut over its back, -PI/2: shut under it), swept back along its body, one higher than the other
  curl: 0.2, nod: 0, hyaw: 0, htilt: 0, ant: 0.5,                      // its tail end curled under; the head: nodding, turned, cocked; the feathers: 0 laid back .. 1 up and forward
  legs: 0, grip: 0, shake: 0, squash: 0,                               // 0 tucked up .. 1 standing; feet spread .. together on a reed; a shudder; squashed
};
const CH = Object.keys(REST), HIST = 96;
export const SPAN = 0.235, STANDING = 0.036;                           // half its width; how high its middle rides on its legs

// ------------------------------------------------------------------ shaders
// a wing. aFx: how far in from its outer edge (m), how far to its nose (the healing climbs it), where across its veins (+2: a back wing); aUv: where on the wing (m)
const WINGF = `${FHEAD}
uniform vec3 uWing, uMargin, uGold, uStain; uniform float uGlare, uFray, uSelf;
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vUv2; float edge = vFx.x, hind = step(1.5, vFx.z), v = vFx.z - 2.0 * hind;
  float g1 = texture2D(uNoise, p * 5.0).g, g2 = texture2D(uNoise, p * vec2(17.0, 23.0)).b, g3 = texture2D(uNoise, p * 11.0 + 0.4).r;
  if (edge < uFray * (0.05 * smoothstep(0.5, 0.72, g3) + 0.012 * smoothstep(0.4, 0.6, g2))) discard;   // torn along its edge
  vec3 n = normalize(vN), e = normalize(vV); if (dot(n, e) < 0.0) n = -n;
  float s = sickHere(), rows = mix(8.0, 6.0, hind), q = v * rows, dq = fwidth(q);
  float vein = 1.0 - smoothstep(0.02 + dq * 0.4, 0.07 + dq * 1.5, abs(fract(q) - 0.5));
  float cell = abs(fract(q) - 0.5) * 2.0, far = length(p);                                  // (cell: 0 on a vein, 1 between two)
  vec3 wing = mix(uBelly, uWing, smoothstep(0.02, 0.11, far)) * (0.7 + 0.2 * g1 + 0.16 * g2) * (0.8 + 0.2 * cell);   // scales: cream at the root going to mint, dusted, hollowed along its veins
  float ripple = far + 0.006 * cos(q * 6.2832) + 0.012 * (g3 - 0.5);                         // two soft lines across it, and a wash of its margin's colour toward the edge
  wing = mix(wing, uMargin * (0.9 + 0.6 * g2), smoothstep(0.0065, 0.002, abs(ripple - 0.066)) * 0.62 + smoothstep(0.005, 0.0015, abs(ripple - 0.124)) * 0.5);
  wing = mix(wing, wing * uMargin * 2.2, 0.55 * smoothstep(0.05, 0.012, edge) + 0.3 * smoothstep(0.45, 0.75, g3) * smoothstep(0.03, 0.08, far));   // clouded with darker scales
  wing *= 0.86 + 0.3 * smoothstep(0.35, 0.75, texture2D(uNoise, p * vec2(41.0, 57.0)).g);   // and dusted: single scales catch the light
  wing = mix(wing, uBelly * 1.05, 0.75 * exp(-dot(p, p) * 260.0));                          // furred at the root
  wing = mix(wing, wing * vec3(0.46, 0.5, 0.42), vein * 0.7);
  float scallop = edge + 0.0035 * cos(q * 6.2832);
  float band = smoothstep(0.0125, 0.0095, scallop + 0.004 * (g1 - 0.5)), line = smoothstep(0.0025, 0.0012, abs(scallop - 0.021));
  wing = mix(wing, uMargin * (0.75 + 0.5 * g2), max(band, line * 0.7));
  wing = mix(wing, uGold, smoothstep(0.0035, 0.002, edge) * 0.7);                            // a pale fringe
  wing = mix(wing, uMargin * (0.8 + 0.5 * g2), smoothstep(0.1, 0.06, v) * (1.0 - hind));     // its front edge
  // the eyespot
  vec2 c = p - mix(vec2(0.142, 0.036), vec2(0.088, -0.062), hind); float r = length(c * vec2(1.0, 0.9)) / mix(0.0165, 0.026, hind);
  float ring = smoothstep(1.04, 0.98, r), gold = smoothstep(0.86, 0.8, r), iris = smoothstep(0.64, 0.58, r), pupil = smoothstep(0.32, 0.26, length(c * vec2(1.7, 0.8)) / mix(0.0165, 0.026, hind));
  vec3 well = uPulse * (0.55 + 0.4 * r), ill = uRot * (0.55 + 0.25 * sin(uT * 3.0));
  vec3 spot = mix(uMargin * 0.45, mix(uGold, mix(mix(well, ill * 0.5, s), vec3(0.012, 0.008, 0.016), pupil), iris), gold);
  wing = mix(wing, spot, ring);
  vec3 col = wing * mix(vec3(1.0), uStain * 1.6 + 0.42, s * 0.3 * (1.0 - ring)) * (vL * 1.25 + uSelf);
  col += uMoon * pow(max(0.0, dot(n, normalize(e + uMoonDir))), 14.0) * 0.12 * (0.6 + 0.6 * g2) * (1.0 - pupil * ring);
  // the bog's mark: up its veins from the edge, and the eyespots glaring
  float near = smoothstep(0.075 + 0.05 * uRage, 0.0, edge), hot = s * (vein * near * (0.55 + 0.45 * g3) + smoothstep(0.009, 0.001, edge) * 0.95) * (0.8 + 0.2 * sin(uT * 3.1 + p.x * 40.0)) * (0.75 + 0.6 * uRage) * (1.0 - ring);
  col += mark(clamp(hot, 0.0, 1.0), 0.0);
  col += s * ring * gold * (1.0 - pupil) * uRot * (0.35 * iris + uGlare * (0.5 + 1.9 * iris));
  col += (1.0 - s) * uPulse * (vein * 0.12 * near + ring * iris * (1.0 - pupil) * 0.3) * (0.3 + 0.7 * uHope);
  col += edgeOf() * (uPulse + 0.25) * 0.8;
${TAIL}`;
// its body. aFx: root to tip of a tuft, how far to its nose, what (0 fur, 1 legs, 2 feathers, 3 eyes, 4 reed, 5 its head); aUv: a number of its own, where along its body (m)
const BODYF = `${FHEAD}
uniform vec3 uMargin, uGold, uStain, uReed, uReedHead; uniform float uGlare, uSelf;
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), e = normalize(vV); if (dot(n, e) < 0.0) n = -n;
  float kind = vFx.z, reed = step(3.5, kind), s = sickHere() * (1.0 - reed), rim = pow(1.0 - abs(dot(n, e)), 2.4), tip = vFx.x;
  float g1 = texture2D(uNoise, vec2(vUv2.x * 3.1, vUv2.y * 9.0)).g, g2 = texture2D(uNoise, vUv2 * vec2(7.0, 31.0)).b;
  vec3 fur = uBelly * mix(0.42, 1.15, tip) * (0.75 + 0.45 * vUv2.x) * mix(vec3(0.95, 0.8, 0.62), vec3(1.0), tip);
  float bands = smoothstep(-0.026, -0.034, vUv2.y) * smoothstep(0.55, 0.9, sin(vUv2.y * 420.0)), collar = smoothstep(0.008, 0.002, abs(vUv2.y - 0.031));
  fur = mix(fur, uMargin * mix(0.7, 1.5, tip), max(bands * 0.55, collar * 0.85));
  vec3 base = kind < 0.5 ? mix(fur, uStain * mix(0.5, 1.6, tip), s * 0.2 * (1.0 - 0.6 * tip)) : kind < 1.5 ? uMargin * (0.55 + 0.6 * g1) : kind < 2.5 ? uGold * mix(0.55, 1.1, tip) : kind < 3.5 ? vec3(0.02, 0.014, 0.024) : kind < 4.5 ? uReed * mix(0.45, 1.2, tip) * (0.8 + 0.4 * vUv2.x) : uReedHead * (0.65 + 0.7 * g2);
  vec3 col = base * (vL * mix(1.5, 1.0, reed) + uSelf * (1.0 - reed));
  float eye = step(2.5, kind) * step(kind, 3.5), glint = pow(max(0.0, dot(n, normalize(e + uMoonDir + vec3(0.0, 0.5, 0.0)))), 60.0);
  // a moth's eye: black glass cut in facets, a light deep in it that faces whoever looks, the moon on top
  vec2 fc = vUv2 * vec2(34.0, 22.0); fc.x += 0.5 * mod(floor(fc.y), 2.0); float facet = smoothstep(0.5, 0.2, length(fract(fc) - 0.5)), deep = smoothstep(0.62, 0.98, abs(dot(n, e)));
  col += eye * (glint * 1.6 + 0.35 * rim * uMoon) + eye * (0.45 + 0.75 * facet) * (s * uRot * (0.1 + 1.15 * deep) * (0.8 + 1.2 * uGlare) + (1.0 - s) * uPulse * (0.04 + 0.5 * deep) * uHope);
  col += (1.0 - eye) * (1.0 - reed) * (uMoon * rim * 0.22 + mark(0.0, s * rim * uRimK));
  col += edgeOf() * (1.0 - reed) * (uPulse + 0.25) * 0.8;
  col += uFlash * -reed;
${TAIL}`;

// ------------------------------------------------------------------ the parts
export const FORE = { nu: 18, nv: 8, x: (s) => 0.006 + (SPAN - 0.006) * s,      // [how far along it, where] of its front and back edges
  lead: [[0, 0.02], [0.15, 0.036], [0.35, 0.06], [0.55, 0.077], [0.75, 0.084], [0.9, 0.077], [1, 0.06]], trail: [[0, -0.03], [0.15, -0.036], [0.35, -0.034], [0.55, -0.02], [0.75, 0.002], [0.9, 0.026], [1, 0.05]] };
export const HIND = { nu: 24, nv: 6, z: [[0, 0.012], [0.15, -0.03], [0.3, -0.072], [0.45, -0.112], [0.6, -0.152], [0.75, -0.2], [0.9, -0.248], [1, -0.276]],   // from its front to the end of its tail: its inner and outer edges
  inner: [[0, 0.006], [0.15, 0.007], [0.3, 0.012], [0.45, 0.034], [0.6, 0.07], [0.75, 0.084], [0.9, 0.094], [1, 0.105]], outer: [[0, 0.05], [0.15, 0.13], [0.3, 0.155], [0.45, 0.142], [0.6, 0.104], [0.75, 0.099], [0.9, 0.121], [1, 0.115]] };
const NB = 26, SB = 14, NOSE = 0.036, END = -0.108;                     // its trunk: rings, points round, and where along it the neck and the tail's end are
const thick = (s) => along([[-0.108, 0.004], [-0.098, 0.011], [-0.075, 0.0175], [-0.045, 0.0205], [-0.022, 0.0195], [0, 0.0245], [0.018, 0.023], [0.03, 0.0165], [0.036, 0.012]], s);
const BARBS = 30, NS = 10, STEPS = 10, REACH = 0.027;                   // the feathers' barbs a side and points along; how finely a wing bends along its span
const HIPS = [0.02, 0.002, -0.016], FEET = [[0.04, 0.052], [0.058, 0.0], [0.044, -0.05]];   // its legs, front to back: where along it they leave it, and where they stand [aside, ahead]
const REEDS = 9, HAIRS = 40;                                            // reeds in a sheaf; tufts on a leg
const _F = { F: V(), R: V(), U: V(), f: V(), r: V(), at: V() };
const _p = V(), _n = V(), _d = V(), _s = V(), _u = V(), _last = V(), _a = V(), _b = V(), _c = V(), _e = V(), _hF = V(), _hR = V(), _hU = V(), _neck = V();
let _r = 0;

export class GloamwingModel {
  // world: the stage it lives in (its uniforms and land); home: its spot; stands: where its reeds grow, [x, z] from there (the first at its spot)
  constructor(world, home, stands = [[0, 0]]) {
    this.home = home.clone(); this.land = world.land; this.t = 0; this.stands = stands;
    this.pose = { ...REST }; this.past = Array.from({ length: HIST }, () => ({ t: -1, ...REST })); this.head = 0; this.q = { ...REST };
    this.jelly = V(); this.sick = 1; this.line = -1; this.hope = 0; this.rage = 0; this.glare = 0; this.g0 = null; this.gx = this.gz = 0; this.sway = [0, 0];
    const c = (n, d) => ({ value: lit(n, d) }), U0 = world.uniforms;
    this.uniforms = { ...U0, uGround: { value: home.y }, uSick: { value: 1 }, uLine: { value: -1 }, uHope: { value: 0 }, uFlash: { value: 0 }, uRage: { value: 0 }, uGlare: { value: 0 }, uFray: { value: 0 }, uMossLeft: { value: 1 }, uWet: { value: 0 },
      uRimK: { value: LOOK.num('gloamwing-rim', 0.8) }, uSelf: { value: LOOK.num('gloamwing-self', 0.1) }, uRot: U0.uCorrupt, uRotEdge: U0.uCorruptEdge, uStain: c('mire-corrupt-stain', '#3a2a5c'),
      uWing: c('gloamwing-wing', '#dfeccf'), uBelly: c('gloamwing-fur', '#f6eedd'), uMargin: c('gloamwing-margin', '#6b3350'), uGold: c('gloamwing-gold', '#e6c884'), uReed: c('gloamwing-reed', '#8a9150'), uReedHead: c('gloamwing-reed-head', '#6a4428') };
    this.holder = new THREE.Group(); this.holder.name = 'gloamwing';
    this.chest = V(); this.eyes = V(); this.tips = [V(), V()]; this.tails = [V(), V()];   // where those are in the world (its fight aims and drops dust with them)
    this.buildWings(); this.buildBody(); this.buildShade();
    this.reset();
  }
  mesh(n, ix, material, name) {
    const g = new THREE.BufferGeometry(), f = (s) => new THREE.BufferAttribute(new Float32Array(n * s), s);
    g.setAttribute('position', f(3)); g.setAttribute('normal', f(3)); g.setAttribute('aFx', f(3)); g.setAttribute('aUv', f(2)); g.setIndex(ix);
    g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    g.boundingSphere = new THREE.Sphere(this.home.clone(), 2);
    const m = new THREE.Mesh(g, material); m.name = name; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;   // its points are the world's
    this.holder.add(m); return m;
  }
  shader(frag) { return new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: frag, side: THREE.DoubleSide }); }
  dispose() { this.holder.removeFromParent(); for (const m of this.holder.children) { m.geometry.dispose(); m.material.dispose(); } }
  reset() { this.g0 = null; for (const p of this.past) { Object.assign(p, this.pose); p.t = this.t - 1; } this.update(0); }

  // ---- the wings: right front, left front, right back, left back
  buildWings() {
    const fx = [], uv = [], ix = [], L = []; this.sheets = [];
    for (const W of [FORE, HIND]) for (const side of [1, -1]) {
      const from = L.length / 2, hind = W === HIND, rim = [], P = [];
      for (let i = 0; i <= W.nu; i++) for (let j = 0; j <= W.nv; j++) {
        const s = i / W.nu, v = j / W.nv;
        P.push(hind ? [mix(along(W.outer, s), along(W.inner, s), v), along(W.z, s) - 0.012 * sin(PI * v) * smooth(0.5, 0, s)] : [W.x(s) - 0.02 * v * v * smooth(0.6, 1, s), mix(along(W.lead, s), along(W.trail, s), v)]);
        if (hind ? j === 0 || (j === W.nv && s > 0.36) || i === W.nu : i === W.nu || (j === W.nv && s > 0.3)) rim.push(P[P.length - 1]);
      }
      P.forEach(([x, z], k) => {
        let d = 9; for (const q of rim) d = min(d, hypot(q[0] - x, q[1] - z));
        const v = (k % (W.nv + 1)) / W.nv, s = floor(k / (W.nv + 1)) / W.nu;
        L.push(x, z); fx.push(hind && s < 0.1 ? 0.05 : d, clamp((z + 0.29) / 0.4), hind ? 2 + 0.98 * v : v); uv.push(x, z);
      });
      for (let i = 0; i < W.nu; i++) for (let j = 0; j < W.nv; j++) { const k = from + i * (W.nv + 1) + j; ix.push(k, k + 1, k + W.nv + 1, k + 1, k + W.nv + 2, k + W.nv + 1); }
      this.sheets.push({ from, n: P.length, side, hind });
    }
    this.wingL = new Float32Array(L);
    this.wings = this.mesh(L.length / 2, ix, this.shader(WINGF), 'gloamwing wings');
    this.wings.geometry.attributes.aFx.array.set(fx); this.wings.geometry.attributes.aUv.array.set(uv);
    this.spanX = new Float32Array(STEPS + 1); this.spanY = new Float32Array(STEPS + 1); this.spanA = new Float32Array(STEPS + 1);
  }

  // ---- the body: points that ride its spine or its head (`ride`: 0, 1), then tubes laid out each frame, then its reeds, which stand still
  buildBody() {
    const P = [], N = [], F = [], UV = [], ix = [], ride = [];
    const vert = (x, y, z, n, f, u, r) => { P.push(x, y, z); const l = hypot(...n) || 1; N.push(n[0] / l, n[1] / l, n[2] / l); F.push(...f); UV.push(...u); ride.push(r); return P.length / 3 - 1; };
    const heal = (z) => clamp((z + 0.29) / 0.4);
    // the trunk
    for (let i = 0; i <= NB; i++) for (let j = 0; j <= SB; j++) { const s = mix(END, NOSE, i / NB), a = j / SB * TAU, r = thick(s) * (1 + 0.04 * sin(s * 420) * smooth(-0.02, -0.035, s)); vert(cos(a) * r, sin(a) * r * 0.95, s, [cos(a), sin(a), 0], [0.25, heal(s), 0], [0.5, s], 0); }
    for (let i = 0; i < NB; i++) for (let j = 0; j < SB; j++) { const k = i * (SB + 1) + j; ix.push(k, k + 1, k + SB + 1, k + 1, k + SB + 2, k + SB + 1); }
    // a tuft: a blade from (x, y, z) going `to`, lit as the skin it grows from, so the coat shades as one soft shape
    const tuft = (x, y, z, n, to, wide, r, seed, at = 0.05) => {
      const sx = n[1] * to[2] - n[2] * to[1], sy = n[2] * to[0] - n[0] * to[2], sz = n[0] * to[1] - n[1] * to[0], l = (hypot(sx, sy, sz) || 1) / wide, q = hash(seed), h = heal(z), s = r ? at : z;
      const a = vert(x - sx / l, y - sy / l, z - sz / l, n, [0.1, h, 0], [q, s], r); vert(x + sx / l, y + sy / l, z + sz / l, n, [0.1, h, 0], [q, s], r); vert(x + to[0], y + to[1], z + to[2], n, [1, h, 0], [q, s], r); ix.push(a, a + 1, a + 2);
    };
    for (let k = 0; k < 1900; k++) {
      const a = hash(k * 1.7) * TAU, s = k < 1080 ? mix(-0.028, 0.034, hash(k * 3.3)) : mix(END + 0.004, -0.022, hash(k * 3.3)), r = thick(s) * 0.93, ca = cos(a), sa = sin(a), chest = smooth(-0.03, -0.01, s), ruff = smooth(0.012, 0.03, s);
      const len = mix(0.0085, 0.015, chest) * (0.7 + 0.6 * hash(k + 0.5)) * (1 + 0.35 * ruff), out = mix(0.4, 0.75, chest) + 0.25 * ruff, back = mix(-0.92, -0.65, chest) + 1.0 * ruff;
      tuft(ca * r, sa * r * 0.95, s, [ca, sa, -0.15], [ca * out * len + 0.002 * (hash(k * 5) - 0.5), sa * out * len, back * len], 0.0014 + 0.001 * hash(k + 9), 0, k);
    }
    for (let k = 0; k < 60; k++) { const a = hash(k * 2.9 + 5) * TAU, w = hash(k * 1.3), ca = cos(a), sa = sin(a); tuft(ca * 0.006, sa * 0.006, END + 0.008, [ca, sa, -0.4], [ca * 0.01 * w, sa * 0.008 * w, -0.012 - 0.012 * hash(k)], 0.002, 0, k + 0.3); }   // the brush at its tail's end
    // the head, in its own frame (its middle ahead of the neck): a round furred skull, great round eyes, two furred palps under them
    const ball = (cx, cy, cz, rx, ry, rz, kind, m, w) => { const k0 = P.length / 3; for (let i = 0; i <= m; i++) for (let j = 0; j <= w; j++) { const t = i / m * PI, a = j / w * TAU, n = [sin(t) * cos(a), cos(t), sin(t) * sin(a)]; vert(cx + n[0] * rx, cy + n[1] * ry, cz + n[2] * rz, [n[0] / rx, n[1] / ry, n[2] / rz], [kind ? 0.3 : 0.7, 0.98, kind], kind ? [j / w, i / m] : [0.6, 0.05], 1); } for (let i = 0; i < m; i++) for (let j = 0; j < w; j++) { const k = k0 + i * (w + 1) + j; ix.push(k, k + 1, k + w + 1, k + 1, k + w + 2, k + w + 1); } };
    ball(0, 0, 0.011, 0.0125, 0.012, 0.012, 0, 10, 16);
    for (const s of [1, -1]) { ball(s * 0.0108, 0.0012, 0.0155, 0.0076, 0.0088, 0.0076, 3, 14, 20); ball(s * 0.0042, -0.0085, 0.021, 0.003, 0.003, 0.0075, 0, 5, 7); }
    for (let k = 0; k < 380; k++) {
      const t = Math.acos(1 - 2 * hash(k * 1.9 + 2)), a = hash(k * 4.1) * TAU, n = [sin(t) * cos(a), cos(t), sin(t) * sin(a)]; if (abs(n[0]) > 0.45 && n[2] > -0.1 && n[1] < 0.75) continue;   // (not over its eyes)
      const len = 0.007 + 0.005 * hash(k + 0.2) + (n[1] > 0.5 ? 0.003 : 0), face = smooth(0.25, 0.7, n[2]);   // (its face is combed down over its mouth, the rest stands out)
      tuft(n[0] * 0.0115, n[1] * 0.011, 0.011 + n[2] * 0.0115, n, [n[0] * len * 0.8, mix(n[1] * len * 0.8 + 0.001, -len * 0.75, face), mix(n[2] * len * 0.6 - 0.002, len * 0.4, face)], mix(0.0013, 0.0009, face), 1, k + 0.7);
    }
    for (let k = 0; k < 70; k++) { const s = k % 2 ? 1 : -1, a = hash(k * 2.3 + 1) * TAU, n = [cos(a), sin(a), 0.5], l = 0.005 + 0.003 * hash(k), z = 0.016 + 0.01 * hash(k * 3.7); tuft(s * 0.0042 + n[0] * 0.0026, -0.0085 + n[1] * 0.0026, z, n, [n[0] * l * 0.45, n[1] * l * 0.45 - 0.0012, l * 0.85], 0.0008, 1, k + 0.9); }
    // its brow: plum fur from between its eyes up and out over them, low in the middle: it scowls. And the same dark fur rings each eye
    for (let k = 0; k < 120; k++) {
      const s = k % 2 ? 1 : -1, u = hash(k * 1.37), q = hash(k * 2.71), l = 0.006 + 0.005 * u + 0.002 * hash(k), n = [s * (0.2 + 0.4 * u), 0.8, 0.5];
      tuft(s * mix(0.002, 0.0155, u), mix(0.0058, 0.0104, u) + 0.0016 * q, mix(0.0225, 0.0135, u) - 0.003 * q, n, [s * l * mix(0.55, 0.8, u), l * mix(0.1, 0.62, u), l * mix(0.55, 0.1, u)], 0.0011, 1, k + 0.4, 0.031);
    }
    for (let k = 0; k < 64; k++) { const s = k % 2 ? 1 : -1, a = k / 64 * TAU, n = [s * cos(a) * 0.5, sin(a), 0.4]; if (sin(a) > 0.5) continue; tuft(s * (0.0102 + 0.0052 * cos(a)), 0.0012 + 0.0076 * sin(a), 0.0165 + 0.002 * hash(k), n, [s * cos(a) * 0.003, sin(a) * 0.0035, 0.0012], 0.0011, 1, k + 0.2, 0.031); }
    // shoulders: a pad of long fur over the root of each front wing, so the wing grows out of its coat
    for (let k = 0; k < 260; k++) {
      const s = k % 2 ? 1 : -1, z = mix(-0.022, 0.028, hash(k * 1.9)), up = hash(k * 3.1), a = mix(0.05, 1.05, up), r = thick(z) * 0.95, l = 0.015 + 0.009 * hash(k * 5.3), ca = cos(a) * s, sa = sin(a);
      tuft(ca * r, sa * r * 0.95, z, [ca, sa + 0.5, -0.1], [s * l * 0.72, l * mix(0.1, 0.4, up), -l * 0.62], 0.0017, 0, k + 0.6);
    }
    this.bodyL = new Float32Array(P); this.bodyN = new Float32Array(N); this.ride = ride;
    // laid out each frame: the feathers' shafts and barbs, the legs
    let count = P.length / 3; const fxs = [], tube = (n, sides, f) => { const t = { n, sides, from: count, P: Array.from({ length: n }, V) }; for (let i = 0; i < n; i++) for (let j = 0; j <= sides; j++) { F.push(...f(i / (n - 1))); UV.push(j / sides, 0.04); if (i < n - 1 && j < sides) { const k = count + i * (sides + 1) + j; ix.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1); } } count += n * (sides + 1); return t; };
    this.feathers = [1, -1].map((side) => ({ side, shaft: tube(NS, 4, () => [0.2, 1, 2]) }));
    for (const f of this.feathers) { f.from = count; for (let k = 0; k < BARBS * 2; k++) { F.push(0.25, 1, 2, 0.25, 1, 2, 1, 1, 2); UV.push(0.5, 0.05, 0.5, 0.05, 0.5, 0.05); ix.push(count, count + 1, count + 2); count += 3; } }
    this.legs = HIPS.flatMap((s, i) => [1, -1].map((side) => ({ i, side, s, T: tube(13, 7, (u) => [u < 0.45 ? 0.45 : 0.1, heal(s), u < 0.4 ? 0 : 1]) })));
    for (const l of this.legs) { l.fur = count; for (let k = 0; k < HAIRS; k++) { const q = hash(k * 1.9), dark = k / HAIRS > 0.62 ? 0.031 : 0.05; for (let j = 0; j < 3; j++) { F.push(j === 2 ? 1 : 0.15, heal(l.s), 0); UV.push(q, dark); } ix.push(count, count + 1, count + 2); count += 3; } }   // (cream on the thigh, plum from the knee down)
    this.moving = count;
    // the reeds: a sheaf at each of its stands, a stout one in the middle with the head it sits on
    const still = []; this.perches = [];
    const reed = (x, z, lean, dir, tall, r, head, seed) => {
      const y0 = this.home.y + this.ground(x, z) - 0.01, X = this.home.x + x, Z = this.home.z + z, k0 = count, n = head ? 9 : 6, at = (u) => [X + sin(dir) * lean * u * u, y0 + tall * u, Z + cos(dir) * lean * u * u];
      for (let i = 0; i < n; i++) for (let j = 0; j <= 5; j++) {
        const u = head ? [0, 0.3, 0.6, 0.78, 0.79, 0.86, 0.95, 0.97, 1][i] : i / 5, a = j / 5 * TAU, hot = head && i >= 4 && i <= 6, w = hot ? r * 2.6 : r * (1 - (head ? 0.4 : 0.9) * u), [px, py, pz] = at(u);
        still.push([px + cos(a) * w, py, pz + sin(a) * w, cos(a), 0.2, sin(a)]); F.push(u, 0, hot ? 5 : 4); UV.push(hash(seed), u);
        if (i < n - 1 && j < 5) { const k = k0 + i * 6 + j; ix.push(k, k + 1, k + 6, k + 1, k + 7, k + 6); }
      }
      count += n * 6; return at(head ? 0.955 : 1);
    };
    this.stands.forEach(([x, z], m) => {
      const [px, py, pz] = reed(x, z, 0.012, m * 2.1, 0.2 + 0.03 * hash(m + 3), 0.0032, true, m);
      this.perches.push({ x: px - this.home.x, z: pz - this.home.z, y: py - this.home.y - this.ground(px - this.home.x, pz - this.home.z), dir: m * 2.1 });
      for (let k = 1; k < REEDS; k++) { const a = k * 2.4 + m, d = 0.018 + 0.035 * hash(k + m * 9), tall = 0.1 + 0.14 * hash(k * 3 + m), x1 = x + sin(a) * d, z1 = z + cos(a) * d; reed(x1, z1, 0.04 + 0.05 * hash(k * 7 + m), a, tall, 0.0022, k % 4 === 0, k + m * 11); }
    });
    this.body = this.mesh(count, ix, this.shader(BODYF), 'gloamwing body');
    const A = this.body.geometry.attributes; A.aFx.array.set(F); A.aUv.array.set(UV);
    still.forEach(([x, y, z, a, b, c], i) => { A.position.setXYZ(this.moving + i, x, y, z); const l = hypot(a, b, c); A.normal.setXYZ(this.moving + i, a / l, b / l, c / l); });
  }
  buildShade() {
    const ix = [], S = 20; for (let j = 0; j < S; j++) { ix.push(0, 1 + (j + 1) % S, 1 + j); for (let i = 0; i < 2; i++) { const a = 1 + i * S + j, b = 1 + i * S + (j + 1) % S; ix.push(a, b, a + S, b, b + S, a + S); } }
    this.shade = this.mesh(1 + S * 3, ix, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uDark: { value: 0.5 } }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute vec3 aFx; varying float vA; void main() { vA = aFx.x; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}',
      fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform float uDark; varying float vA; void main() {\n#include <logdepthbuf_fragment>\n gl_FragColor = vec4(0.0, 0.0, 0.0, vA * uDark); }' }), 'gloamwing shade');
    const A = this.shade.geometry.attributes.aFx; A.setXYZ(0, 1, 0, 0); for (let i = 0; i < 3; i++) for (let j = 0; j < S; j++) A.setXYZ(1 + i * S + j, [0.85, 0.4, 0][i], 0, 0);
    this.shade.renderOrder = 1;
  }

  // what it was doing `lag` seconds ago
  ago(lag) {
    const want = this.t - lag, to = this.q; let i = this.head, a = this.past[i], b = a;
    for (let n = 1; n < HIST && a.t > want; n++) { b = a; i = (i + HIST - 1) % HIST; a = this.past[i]; if (a.t > b.t) { a = b; break; } }
    const k = b.t > a.t ? clamp((want - a.t) / (b.t - a.t)) : 0;
    for (let q = 0; q < CH.length; q++) { const c = CH[q]; to[c] = a[c] + (b[c] - a[c]) * k; }
    return to;
  }
  ground(x, z) { return this.land.at(this.home.x + x, this.home.z + z) - this.home.y; }   // the ground's height at (x, z) from its spot
  lift(x, z) { return this.g0 + this.gx * (x - this.pose.x) + this.gz * (z - this.pose.z); }   // what its height is measured from there: the ground under it, tilted as the ground is once it's down on it
  write(arr, k, p) { arr[k] = this.home.x + p.x; arr[k + 1] = this.home.y + p.y + this.lift(p.x, p.z); arr[k + 2] = this.home.z + p.z; }
  world(p, to) { return to.set(this.home.x + p.x, this.home.y + p.y + this.lift(p.x, p.z), this.home.z + p.z); }
  // its spine at `s` m along it: straight through the chest, curling under and trailing its turns behind
  spine(s, A, to) {
    to.copy(A.at); if (s >= -0.02) return to.addScaledVector(A.F, s);
    const l = -0.02 - s, c = this.pose.curl * l / 0.09, w = this.trail * l / 0.09; return to.addScaledVector(A.F, -0.02 - l * cos(c * 0.5) * cos(w * 0.5)).addScaledVector(A.U, -l * sin(c * 0.5)).addScaledVector(A.R, l * sin(w * 0.5));
  }
  lay(t, side, r) {
    const { position: { array: pos }, normal: { array: nrm } } = this.body.geometry.attributes, n = t.n, S = t.sides; _last.copy(side);
    for (let i = 0; i < n; i++) {
      _d.subVectors(t.P[min(n - 1, i + 1)], t.P[max(0, i - 1)]); if (_d.lengthSq() < 1e-14) _d.set(0, 1, 0); _d.normalize();
      _s.copy(_last).addScaledVector(_d, -_last.dot(_d)); if (_s.lengthSq() < 1e-10) _s.set(1, 0, 0).addScaledVector(_d, -_d.x); _s.normalize(); _last.copy(_s); _u.crossVectors(_d, _s); r(i / (n - 1));
      for (let j = 0; j <= S; j++) { const w = j / S * TAU, k = (t.from + i * (S + 1) + j) * 3; _n.copy(_s).multiplyScalar(cos(w)).addScaledVector(_u, sin(w)); this.write(pos, k, _p.copy(t.P[i]).addScaledVector(_n, _r)); nrm[k] = _n.x; nrm[k + 1] = _n.y; nrm[k + 2] = _n.z; }
    }
  }

  // what of it is solid (elite-solid.js): its furred body. Its wings give way
  solid(S) {
    S.at(this.eyes.x, this.eyes.y, this.eyes.z, 0.017); for (const s of [0.01, -0.03, -0.07]) { this.world(this.spine(s, _F, _p), _n); S.at(_n.x, _n.y, _n.z, 0.02); }
  }

  // Draw `this.pose`, dt later than the last one. Everything below only reads it.
  update(dt) {
    this.t += dt;
    const o = this.pose, t = this.t, U = this.uniforms, Ld = this.land;
    if (dt > 0 || this.past[this.head].t < t) { if (t - this.past[this.head].t > 0.008) this.head = (this.head + 1) % HIST; const p = this.past[this.head]; p.t = t; for (let q = 0; q < CH.length; q++) p[CH[q]] = o[CH[q]]; }
    U.uSick.value = this.sick; U.uLine.value = this.line; U.uHope.value = this.hope; U.uRage.value = this.rage; U.uGlare.value = this.glare; U.uFray.value = this.fray || 0;
    // the ground under it, smoothed: it doesn't bounce over every tussock, but it never goes under one
    const X = this.home.x + o.x, Z = this.home.z + o.z, down = smooth(0.12, 0.05, o.y) * (1 - o.grip), under = Ld.at(X, Z) - this.home.y, here = max(under, mix(-0.06, under, down));   // (in the air it flies on level past the brink of its high ground)
    this.g0 = this.g0 === null ? here : max(here - max(0, o.y - 0.03), mix(this.g0 + (here - this.g0) * (1 - Math.exp(-7 * dt)), here, down));
    this.gx = down * (Ld.at(X + 0.08, Z) - Ld.at(X - 0.08, Z)) / 0.16; this.gz = down * (Ld.at(X, Z + 0.08) - Ld.at(X, Z - 0.08)) / 0.16;
    const shake = o.shake * 0.05 * sin(t * 53), roll = o.roll, pitch = o.pitch; o.roll += shake; o.pitch += shake * 0.4; const A = frame(o, _F); o.roll = roll; o.pitch = pitch;
    this.trail = clamp(wrap(this.ago(0.14).yaw - o.yaw), -0.9, 0.9);
    this.drawWings(o, A, t); this.drawBody(o, A, t); this.drawShade(o, A);
    this.world(_p.copy(A.at), this.chest); this.world(_p.copy(_neck).addScaledVector(_hF, 0.016), this.eyes);
    for (const m of [this.wings, this.body, this.shade]) { const a = m.geometry.attributes; for (const q of [a.position, a.normal]) { if (m === this.body && dt > 0) { q.clearUpdateRanges(); q.addUpdateRange(0, this.moving * 3); } q.needsUpdate = true; } }   // (its reeds go up once)
  }
  drawWings(o, A, t) {
    const { position: { array: pos }, normal: { array: nrm } } = this.wings.geometry.attributes, X = this.spanX, Y = this.spanY, An = this.spanA, L = this.wingL;
    const rate = clamp((o.flap - this.ago(0.03).flap) / 0.03 * 0.016, -0.42, 0.42), drop = clamp(this.ago(0.16).y - o.y, -0.12, 0.12), squash = 1 - 0.3 * o.squash;
    for (const { from, n, side, hind } of this.sheets) {
      const lag = hind ? 0.075 : 0.055, base = hind ? 0.02 : 0, sweep = o.sweep * (hind ? 0.32 : 1), cs = cos(sweep), sn = sin(sweep), z0 = hind ? -0.006 : 0.008, out = _a.copy(A.R).multiplyScalar(side);
      X[0] = Y[0] = 0;
      for (let i = 0; i <= STEPS; i++) { const u = i / STEPS, q = this.ago(base + lag * u); An[i] = clamp(q.flap + side * q.asym, -1.5, 1.5) - 0.28 * u * u * cos(q.flap); if (i) { X[i] = X[i - 1] + REACH * cos(An[i - 1]); Y[i] = Y[i - 1] + REACH * sin(An[i - 1]); } }
      for (let v = 0; v < n; v++) {
        const lx = L[(from + v) * 2], lz = L[(from + v) * 2 + 1], x = lx * cs + lz * sn, z = lz * cs - lx * sn, f = clamp(x / REACH, 0, STEPS - 1e-4), i = floor(f), u = f - i, an = mix(An[i], An[i + 1], u), ca = cos(an), sa = sin(an);
        let px = mix(X[i], X[i + 1], u) + min(0, x), py = mix(Y[i], Y[i + 1], u); const w = hind ? smooth(-0.09, -0.27, lz) : 0;
        const bow = z * rate + (hind ? -0.0025 : 0.0015) + 0.004 * sin(lx * 60) * (x / SPAN) + w * (0.014 * sin(t * 4.6 + side + lz * 22) + drop * 0.55);   // the back edge trails the stroke; its tails stream after it
        px -= sa * bow; py += ca * bow; const sideways = w * this.trail * 0.09;
        _p.copy(A.at).addScaledVector(out, 0.008 + px).addScaledVector(A.R, sideways).addScaledVector(A.U, (0.011 + py) * squash).addScaledVector(A.F, z0 + z);
        const low = this.ground(_p.x, _p.z) - this.lift(_p.x, _p.z) + 0.016 + (hind ? 0 : 0.003); if (_p.y < low) _p.y = low;   // it lies along the ground, never in it
        const k = (from + v) * 3; this.write(pos, k, _p);
        _n.set(0, 0, 0).addScaledVector(out, -sa).addScaledVector(A.U, ca).addScaledVector(A.F, -rate * 0.8); const l = _n.length() || 1; nrm[k] = _n.x / l; nrm[k + 1] = _n.y / l; nrm[k + 2] = _n.z / l;
      }
      const tip = (from + (hind ? HIND.nu * (HIND.nv + 1) : FORE.nu * (FORE.nv + 1) - 0)) * 3; (hind ? this.tails : this.tips)[side > 0 ? 0 : 1].set(pos[tip], pos[tip + 1], pos[tip + 2]);
    }
  }
  drawBody(o, A, t) {
    const { position: { array: pos }, normal: { array: nrm } } = this.body.geometry.attributes, L = this.bodyL, N = this.bodyN, sq = 1 - o.squash * 0.3, breath = 1 + 0.02 * sin(t * 3.1);
    // the head's frame: off the neck, nodding, turned and cocked
    this.spine(NOSE - 0.002, A, _neck); _neck.addScaledVector(A.U, 0.002);
    _hF.copy(A.F).applyAxisAngle(A.U, o.hyaw); _hR.copy(A.R).applyAxisAngle(A.U, o.hyaw); _hU.copy(A.U).multiplyScalar(cos(o.nod)).addScaledVector(_hF, -sin(o.nod)); _hF.multiplyScalar(cos(o.nod)).addScaledVector(A.U, sin(o.nod)); _hR.multiplyScalar(cos(o.htilt)).addScaledVector(_hU, sin(o.htilt)); _hU.crossVectors(_hF, _hR);
    for (let i = 0, k = 0; k < L.length; i++, k += 3) {
      const x = L[k], y = L[k + 1], z = L[k + 2];
      if (this.ride[i]) { _p.copy(_neck).addScaledVector(_hR, x).addScaledVector(_hU, y).addScaledVector(_hF, z); _n.set(0, 0, 0).addScaledVector(_hR, N[k]).addScaledVector(_hU, N[k + 1]).addScaledVector(_hF, N[k + 2]); }
      else { this.spine(z, A, _p).addScaledVector(A.R, x * breath * (1 + 0.15 * o.squash)).addScaledVector(A.U, y * breath * sq); _n.set(0, 0, 0).addScaledVector(A.R, N[k]).addScaledVector(A.U, N[k + 1]).addScaledVector(A.F, N[k + 2]); }
      this.write(pos, k, _p); nrm[k] = _n.x; nrm[k + 1] = _n.y; nrm[k + 2] = _n.z;
    }
    // the feathers: up and out from its brow, bending back as it moves; barbs either side, longest in the middle
    const late = this.ago(0.09), blown = clamp((late.y - o.y) * 3, -0.5, 0.5), was = late.ant;
    for (const f of this.feathers) {
      const s = f.side, up = mix(-0.15, 0.95, was) + 0.05 * sin(t * 2.3 + s), fan = 0.62 + 0.1 * sin(t * 1.7 + s * 2);
      const dir = _a.copy(_hF).multiplyScalar(cos(up) * cos(fan) * mix(-0.4, 1, was)).addScaledVector(_hU, sin(up) + 0.25).addScaledVector(_hR, s * sin(fan)).normalize(), bend = _b.copy(_hR).multiplyScalar(s * 0.7).addScaledVector(_hF, -0.35 - blown).addScaledVector(_hU, blown);
      const P = f.shaft.P; P[0].copy(_neck).addScaledVector(_hR, s * 0.006).addScaledVector(_hU, 0.0095).addScaledVector(_hF, 0.012);
      for (let i = 1; i < NS; i++) { const u = i / (NS - 1); _c.copy(dir).addScaledVector(bend, u * 0.9).normalize(); P[i].copy(P[i - 1]).addScaledVector(_c, 0.0078); }
      this.lay(f.shaft, _hR, (u) => { _r = 0.0011 * (1 - 0.7 * u) + 0.0003; });
      _e.crossVectors(dir, bend).normalize();                                                  // the feather's flat, and its two sides lie either way of the shaft in it
      for (let k = 0; k < BARBS; k++) for (let m = 0; m < 2; m++) {
        const u = (k + 0.5) / BARBS, q = u * (NS - 1), i = min(NS - 2, floor(q)), w = m ? 1 : -1, len = 0.019 * sin(PI * clamp(0.1 + 0.86 * u)) ** 0.8, v = (f.from + (k * 2 + m) * 3) * 3;
        _c.copy(P[i]).lerp(P[i + 1], q - i); _d.subVectors(P[i + 1], P[i]).normalize(); _s.crossVectors(_d, _e).multiplyScalar(w).addScaledVector(_d, 0.75).addScaledVector(_e, 0.25).normalize();
        this.write(pos, v, _p.copy(_c).addScaledVector(_d, -0.0008)); this.write(pos, v + 3, _p.copy(_c).addScaledVector(_d, 0.0008)); this.write(pos, v + 6, _p.copy(_c).addScaledVector(_s, len));
        for (let j = 0; j < 9; j += 3) { nrm[v + j] = _e.x; nrm[v + j + 1] = _e.y; nrm[v + j + 2] = _e.z; }
      }
    }
    // the legs: tucked under its chest, reaching down, or standing; on a reed its feet come together round it
    for (const { i, side, s, T, fur } of this.legs) {
      const hip = this.spine(s, A, _c).addScaledVector(A.R, side * 0.011).addScaledVector(A.U, -0.014 * sq), [fx, fz] = FEET[i], k = clamp(o.legs), gr = clamp(o.grip);
      const tuck = _e.copy(hip).addScaledVector(A.R, side * 0.01).addScaledVector(A.F, -0.022 + 0.006 * (1 - i)).addScaledVector(A.U, -0.012 - 0.002 * sin(t * 3 + i));
      const cy = cos(o.yaw), sy = sin(o.yaw), ax = mix(fx, 0.007, gr) * side, az = mix(fz, 0.012 * (1 - i), gr); _s.set(o.x + cy * ax + sy * az, 0, o.z - sy * ax + cy * az); _s.y = gr > 0.5 ? o.y - 0.03 - 0.004 * i : this.ground(_s.x, _s.z) - this.lift(_s.x, _s.z) + 0.002;
      const foot = _b.copy(tuck).lerp(_s, k), l1 = 0.036, l2 = 0.04; _d.subVectors(foot, hip); const D = clamp(_d.length(), 0.005, (l1 + l2) * 0.99); _d.normalize(); const a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = sqrt(max(0, l1 * l1 - a * a));
      _n.copy(A.R).multiplyScalar(side).addScaledVector(A.U, mix(-0.2, 0.9, k)).addScaledVector(A.F, 0.3 * (1 - i)); _n.addScaledVector(_d, -_n.dot(_d)).normalize();
      const knee = _a.copy(hip).addScaledVector(_d, a).addScaledVector(_n, h); _e.copy(hip).addScaledVector(_d, D);
      for (let q = 0; q < 13; q++) { const u = q / 12; if (u < 0.45) T.P[q].copy(hip).lerp(knee, u / 0.45); else T.P[q].copy(knee).lerp(_e, (u - 0.45) / 0.55); if (u > 0.85) T.P[q].addScaledVector(A.F, (u - 0.85) * 0.05 * k); }   // (its foot bends along the ground)
      this.lay(T, A.R, (u) => { _r = u < 0.45 ? 0.0028 + 0.0028 * sin(PI * clamp(u / 0.5 + 0.12)) : u < 0.56 ? 0.0027 : u < 0.82 ? 0.0021 - 0.0016 * (u - 0.56) : 0.0013 - 0.004 * (u - 0.82); });
      // the fur on it, lying back down the leg, thickest on the thigh
      for (let h = 0; h < HAIRS; h++) {
        const u = (h + 0.5) / HAIRS * 0.8, q = min(11, floor(u * 12)), w = h * 2.4, len = mix(0.0095, 0.0045, u / 0.8), v = (fur + h * 3) * 3;
        _d.subVectors(T.P[q + 1], T.P[q]).normalize(); _s.copy(A.F).addScaledVector(_d, -A.F.dot(_d)).normalize(); _u.crossVectors(_d, _s); _n.copy(_s).multiplyScalar(cos(w)).addScaledVector(_u, sin(w));
        _c.copy(T.P[q]).lerp(T.P[q + 1], u * 12 - q).addScaledVector(_n, u < 0.45 ? 0.0035 : 0.0014); _s.crossVectors(_d, _n).multiplyScalar(0.0011);
        this.write(pos, v, _p.copy(_c).add(_s)); this.write(pos, v + 3, _p.copy(_c).sub(_s)); this.write(pos, v + 6, _p.copy(_c).addScaledVector(_n, len * 0.55).addScaledVector(_d, len));
        for (let j = 0; j < 9; j += 3) { nrm[v + j] = _n.x; nrm[v + j + 1] = _n.y; nrm[v + j + 2] = _n.z; }
      }
    }
  }
  drawShade(o, A) {
    const { position } = this.shade.geometry.attributes, S = 20, wide = 0.05 + 0.13 * abs(cos(o.flap)) * (1 - 0.45 * o.sweep), long = 0.1, soft = 1 + 1.4 * max(0, o.y - 0.05), cy = cos(o.yaw), sy = sin(o.yaw);
    const put = (k, a, b) => { const x = o.x + cy * a + sy * b, z = o.z - sy * a + cy * b; position.setXYZ(k, this.home.x + x, this.home.y + this.ground(x, z) + 0.004, this.home.z + z); };
    put(0, 0, -0.02); for (let i = 0; i < 3; i++) for (let j = 0; j < S; j++) { const a = j / S * TAU, r = [0.4, 0.75, 1.15][i] * soft; put(1 + i * S + j, cos(a) * wide * r, -0.02 + sin(a) * long * r); }
    this.shade.material.uniforms.uDark.value = 0.62 / (1 + 3.5 * max(0, o.y - 0.04));
  }
}
