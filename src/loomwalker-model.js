// The Loomwalker's body: the jungle's third Elite of its own (its fight is src/loomwalker.js, its numbers content/elites.kdl).
//
// A harvestman ("daddy longlegs") the size of a cat: one small oval body slung between eight hair-thin legs whose knees
// ride high above it. Legs I, III and IV walk; legs II, the longest, are its feelers and tap the ground ahead. Its body
// is granular chitin in overlapping plates with a dark saddle down its back, two eyes in the sides of a low mound on its
// front shield, fangs and palps tucked under its brow, and a spinneret behind. Each leg comes out of a socket at the
// body's edge: a fat hip, a bead of a joint, then the thin leg. It keeps the Weave's threads that lie across its high ground.
//
// Every part is a tube laid along a curve, worked out here each frame into one mesh (the jungle's own lighting; the
// granules, plates and leg rings are bumps in the fragment shader). Its eyes and the spinneret's bead are one instanced
// mesh, the threads on the ground are one more, and the tall blur of the threads that swing (its Tune) a fourth: nothing allocated per frame.
//
// `pose` (REST) is what its body is doing; `feet` are where its eight leg tips are (its fight puts them, feelers too).
import * as THREE from 'three';
import { lit } from './jungle-shader.js';
import { LOOK } from './look.js';
import { VERTEX, FHEAD, TAIL, smooth } from './lampback-model.js';

const TAU = Math.PI * 2, { sin, cos, sqrt, abs, min, max, floor, PI } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export const REST = {
  x: 0, y: 0.15, z: 0, yaw: 0, pitch: 0, roll: 0,                    // the body: where (m from its spot, y over the ground), which way, nose up, tipped
  abd: 0, puff: 0,                                                    // its rear lifted; swollen with breath
  hyaw: 0, hp: 0, palp: 0, chel: 0, eye: 1, spin: 0,                  // its front turned, nodding; palps folded (0) cocked (1) struck (2); fangs open; eye shine; the spinneret's bead
};
// the legs, front pair first: how far along the body (0 rear, 1 front) its hip segment comes out from under the
// front shield, its two long bones, its foot's length, and where its tip stands [aside, ahead] of the body. Legs II (2, 3) are the feelers
export const LEGS = [
  { hip: 0.80, l1: 0.19, l2: 0.20, toe: 0.085, at: [0.17, 0.27] },
  { hip: 0.73, l1: 0.25, l2: 0.27, toe: 0.12, at: [0.24, 0.34] },
  { hip: 0.66, l1: 0.20, l2: 0.21, toe: 0.09, at: [0.31, -0.03] },
  { hip: 0.59, l1: 0.21, l2: 0.22, toe: 0.095, at: [0.21, -0.27] },
].flatMap((L) => [-1, 1].map((side) => ({ ...L, side, at: [L.at[0] * side, L.at[1]] })));
const BREAK = 0.6;                                                    // where the front shield meets the ringed rear, along the body
export const FEELERS = [2, 3], WALKERS = [0, 1, 4, 5, 6, 7];
const SWING = 0.3;                                                    // the furthest a thread swings to one side (m)
export const THREADS = 5;                                             // on the ground of its high ground

// ------------------------------------------------------------------ shaders
// chitin, from the real animal: a mottled shell in overlapping plates, a dark saddle with a pale scalloped edge, a row
// of black-tipped tubercles on each plate, granules on the front shield; legs ridged and flecked, with pale joints and a
// ringed foot. The relief is a height in metres (`rise`), read three times a pixel and bent into the normal; what is
// smaller than a pixel fades out. `vFx.x` over 0 is light of its own, under 0 the shade where parts meet
const CHITIN = `${FHEAD}
uniform vec3 uShell, uSaddle, uPale, uJoint;
float noise(vec2 q) { return texture2D(uNoise, q).b; }
vec2 scatter(vec2 c) { return fract(sin(vec2(dot(c, vec2(12.99, 78.23)), dot(c, vec2(39.35, 11.14)))) * 4375.85); }
// little domes scattered over the body, cells (x, y) mm across, r mm round: how high here
float domes(vec2 q, vec2 n, vec2 mm, float r) {
  vec2 g = q * n; g.x += 0.5 * mod(floor(g.y), 2.0); vec2 c = floor(g), j = scatter(c), d = (fract(g) - 0.5 + 0.45 * (j - 0.5)) * mm; r *= 0.55 + 0.6 * j.y;
  return smoothstep(r, r * 0.15, length(d)) * step(0.3, fract(j.x * 7.3)) * (0.5 + 0.7 * j.x);
}
float row(vec2 q) { float s = fract(q.y * 9.0 + 0.3), c = q.x * 36.0; vec2 j = scatter(vec2(floor(c), floor(q.y * 9.0 + 0.3)));
  return smoothstep(1.7, 0.2, length(vec2((fract(c) - 0.5) * 7.0, (s - 0.45 + 0.25 * (j.x - 0.5)) * 17.0))) * (0.5 + 0.7 * j.y) * step(q.y, 0.58) * step(abs(q.x - 0.25), 0.2); }
float rise(vec2 q, float leg, float bod, float fine) {
  if (leg > 0.5) return 0.00035 * abs(fract(q.x * 3.0) - 0.5) + 0.0005 * noise(q * vec2(1.0, 14.0)) + fine * 0.0004 * noise(q * vec2(2.0, 43.0))
    - 0.0005 * step(0.66, q.y) * smoothstep(0.3, 0.5, abs(fract(q.y * 60.0) - 0.5)) * fine;
  float pits = 0.0011 * noise(q * vec2(5.0, 3.0)) + fine * 0.0007 * noise(q * vec2(13.0, 7.0));
  if (bod < 0.5) return pits;
  float s = fract(q.y * 9.0 + 0.3), rear = step(q.y, 0.6), wrap = smoothstep(0.24, 0.17, abs(q.x - 0.25));
  return pits + rear * wrap * 0.0014 * smoothstep(0.0, 0.14, s) * (1.0 - 0.6 * s) + fine * 0.0014 * row(q) + (1.0 - rear) * fine * 0.0008 * domes(q, vec2(46.0, 30.0), vec2(5.4, 5.1), 1.7);
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n;
  vec2 q = vUv2; float kind = vFx.z;
  float leg = 1.0 - step(1.5, kind), bod = step(1.5, kind) * (1.0 - step(2.5, kind)), head = step(2.5, kind);
  float joint = leg * kind, s = sickHere(), shade = 1.0 + min(0.0, vFx.x), own = max(0.0, vFx.x);
  vec3 dx = dFdx(-vV), dy = dFdy(-vV); vec2 qx = dFdx(q), qy = dFdy(q);
  float fine = smoothstep(0.0032, 0.0012, max(length(dx), length(dy)));
  float h = rise(q, leg, bod, fine), hx = rise(q + qx, leg, bod, fine) - h, hy = rise(q + qy, leg, bod, fine) - h;
  vec3 r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1);
  n = normalize(abs(det) * n - sign(det) * (hx * r1 + hy * r2));
  float g1 = texture2D(uNoise, q * vec2(1.0, 1.2)).g, g2 = noise(q * vec2(4.0, 5.7)), g3 = texture2D(uNoise, q * vec2(1.0, 0.45) + 0.4).r;
  float seg = fract(q.y * 9.0 + 0.3), rear = bod * step(q.y, 0.6), groove = rear * step(0.04, q.y) * smoothstep(0.13, 0.02, min(seg, 1.0 - seg));
  float brk = bod * smoothstep(0.02, 0.0, abs(q.y - 0.6)), top = abs(q.x - 0.25);
  // the saddle: down the middle, pinched at the waist, scalloped plate by plate, edged pale
  float wide = 0.075 + 0.035 * sin(q.y * 9.5 - 0.6) + 0.016 * sin(6.2831 * (q.y * 9.0 + 0.05)) * rear + 0.03 * (g1 - 0.5), in_ = wide - top;
  float saddle = bod * smoothstep(-0.006, 0.01, in_) * smoothstep(0.03, 0.14, q.y) * smoothstep(1.0, 0.9, q.y), edge = bod * smoothstep(0.016, 0.003, abs(in_ + 0.012)) * smoothstep(0.05, 0.16, q.y) * smoothstep(0.97, 0.8, q.y);
  float under = bod * smoothstep(0.2, 0.08, 0.5 - abs(q.x - 0.25)), fleck = smoothstep(0.56, 0.7, noise(q * vec2(9.0, 6.0)));
  vec3 shell = mix(uShell * 0.75, uShell * 1.45, smoothstep(0.3, 0.7, g2 * 0.6 + g3 * 0.4));
  shell = mix(shell, uPale * 0.85, fleck * 0.35 * bod);
  shell = mix(shell, uSaddle * (0.7 + 0.9 * g2) + uShell * 0.18 * fleck, saddle * 0.92);
  shell = mix(shell, uPale * (0.75 + 0.4 * g2), max(edge * 0.6, under));
  float knobs = bod * fine * (row(q) + 0.7 * (1.0 - rear) * domes(q, vec2(46.0, 30.0), vec2(5.4, 5.1), 1.7));
  shell = mix(shell, uPale, clamp(knobs * 0.9, 0.0, 0.5) * (1.0 - smoothstep(0.65, 0.95, knobs)));
  // legs: dark at the bands, worn brown between, flecked pale along their ridges
  float band = smoothstep(0.35, 0.65, texture2D(uNoise, vec2(0.13, q.y * 1.7)).g), ring = leg * step(0.66, q.y) * smoothstep(0.25, 0.45, abs(fract(q.y * 60.0) - 0.5)) * fine;
  vec3 limb = mix(uShell * 0.5, uShell * 1.35, band * 0.6 + 0.4 * g2) * (0.7 + 0.6 * noise(q * vec2(1.0, 21.0)));
  limb = mix(limb, uJoint * (0.45 + 0.4 * g2), 0.55 * smoothstep(0.62, 0.72, texture2D(uNoise, vec2(0.41, q.y * 2.6)).r + 0.1 * g2));
  limb = mix(limb, uPale * 0.8, smoothstep(0.6, 0.74, noise(q * vec2(2.0, 33.0))) * 0.45);
  vec3 base = mix(mix(shell, uSaddle * (0.8 + 0.7 * g2), head), limb, leg);
  base = mix(base, uJoint * (0.6 + 0.5 * g2), smoothstep(0.35, 0.9, joint) * 0.8);
  base *= (1.0 - 0.6 * groove) * (1.0 - 0.6 * brk) * (1.0 - 0.3 * ring) * shade;
  vec3 col = mix(base, vec3(dot(base, vec3(0.33))) * vec3(0.72, 0.5, 0.5), s * 0.6) * vL * (0.35 + 0.65 * smoothstep(-0.6, 0.9, dot(n, normalize(vN)) * 0.6 + n.y * 0.4)) * 1.25;
  col += base * uMoon * (0.5 * max(0.0, dot(n, uMoonDir)) + 0.12 * max(0.0, n.y));
  float ndv = abs(dot(n, v)), rim = pow(1.0 - ndv, 2.8), sp = max(0.0, dot(n, normalize(v + uMoonDir)));
  col += uMoon * (pow(sp, 60.0) * 0.45 + pow(sp, 12.0) * 0.08) * (0.4 + 0.9 * g2) * (1.0 - 0.45 * leg) * shade;
  col += rim * 0.1 * (vL + 0.03) * shade;
  float beat = 0.65 + 0.35 * sin(uT * 1.6 - q.y * 5.0), lit = smoothstep(0.38, 0.62, texture2D(uNoise, q * vec2(3.0, 0.9)).r) * smoothstep(0.23, 0.12, top);
  col += (1.0 - s) * uPulse * ((groove + brk) * lit * 0.55 * beat + own + rim * 0.06) * (0.5 + 0.6 * uHope);
  float crack = smoothstep(0.028, 0.0, abs(texture2D(uNoise, q * vec2(1.0, 0.6) + 0.3).g - 0.5)) * smoothstep(0.4, 0.62, g3 + 0.08);
  col += s * uRot * (groove * lit * 0.3 * beat + crack * 0.35 * (1.0 - leg * 0.6) * (0.75 + 0.35 * sin(uT * 4.0 + q.y * 5.0)) + own * 0.5 + smoothstep(0.5, 0.9, joint) * 0.05);
  col += edgeOf() * (uPulse + 0.25) * 0.8;
${TAIL}`;

// ------------------------------------------------------------------ the parts
const bump = (u, c, w) => Math.exp(-(((u - c) / w) ** 2));
const NB = 44, BS = 32, LN = 36, LS = 6, NTP = 44, TS = 4, BL = 5;   // body rings and sides; leg points and sides; thread points and sides, and points up its blur
const KNEE = 14, ANKLE = 24, HAIRS = 26;                              // a leg's points: hip..knee, knee..ankle, ankle..tip; the short spines along it
// the body's outline, looking down on it and from its side: [along it (0 rear, 1 front), half width, half height]
const SHAPE = [[0, 0, 0], [0.05, 0.022, 0.017], [0.18, 0.042, 0.031], [0.38, 0.051, 0.0385], [0.54, 0.0485, 0.035], [0.6, 0.046, 0.032], [0.72, 0.045, 0.0285], [0.84, 0.037, 0.0235], [0.94, 0.023, 0.0145], [1, 0, 0]];
function outline(u, c) {                                              // a smooth line through SHAPE's column c
  let i = 0; while (i < SHAPE.length - 2 && u > SHAPE[i + 1][0]) i++;
  const at = (k) => SHAPE[clamp(k, 0, SHAPE.length - 1)], a = at(i), b = at(i + 1), h = b[0] - a[0], k = clamp((u - a[0]) / h);
  const slope = (q) => { const l = at(q - 1), r = at(q + 1); return (r[c] - l[c]) / (r[0] - l[0]); };
  return a[c] * (1 + 2 * k) * (1 - k) ** 2 + slope(i) * h * k * (1 - k) ** 2 + b[c] * k * k * (3 - 2 * k) + slope(i + 1) * h * k * k * (k - 1);
}
const hipAt = (L) => (L.side > 0 ? -0.045 : 0.545);                   // how far round the body a hip comes out: its lower edge
const EYES = 0.8;                                                     // where along the body its eyes' mound rises out of the shield
const bend = (d) => d - Math.round(d);
// what stands out of that outline at (u along, w round): the eyes' mound, a socket round each hip, the waist, the plates' edges
function swell(u, w) {
  let h = 0.0125 * Math.exp(-((((u - EYES) / 0.062) ** 2 + (bend(w - 0.25) / 0.045) ** 2) ** 1.4)) - 0.0016 * bump(u, BREAK, 0.014);
  for (const L of LEGS) h += 0.0042 * Math.exp(-(((u - L.hip) / 0.034) ** 2 + (bend(w - hipAt(L)) / 0.05) ** 2));
  if (u < BREAK) { const s = u * 9 + 0.3; h += 0.0009 * (1 - (s - floor(s))) * smooth(0.24, 0.15, abs(bend(w - 0.25))) * smooth(0, 0.1, u); }
  return h;
}
// the body at rest, a point h off its skin at (u, w): [aside, up, ahead]. w 0.25 is the top; its rings lie closer at its ends
// and its sides closer over its back, where its shape is finest
function skinAt(u, w, h, to) { const a = w * TAU, d = swell(u, w) + h; return to.set(cos(a) * (outline(u, 1) + d), sin(a) * (outline(u, 2) + d) + 0.006 * sin(PI * u), mix(-0.092, 0.062, u)); }
const ringAt = (i) => { const v = i / (NB - 1); return v - 0.11 * sin(TAU * v); }, sideAt = (j) => { const v = j / BS - 0.5; return 0.25 + v - 0.095 * sin(TAU * v); };
const BODY = (() => {                                                 // every point of it and the way out there, worked out once
  const at = [], out = [], a = V(), b = V(), c = V(), e = 2e-3;
  for (let i = 0; i < NB; i++) for (let j = 0; j <= BS; j++) {
    const u = ringAt(i), w = sideAt(j), k = clamp(u, 0.012, 0.988); at.push(skinAt(u, w, 0, V()));
    skinAt(k - e, w, 0, a); skinAt(k + e, w, 0, b); b.sub(a); skinAt(k, w - e, 0, a); skinAt(k, w + e, 0, c); c.sub(a); out.push(V().crossVectors(c, b).normalize());
  }
  return { at, out };
})();
const _F = { F: V(), R: V(), U: V(), f: V(), r: V(), at: V() };
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _p = V(), _s = V(), _u = V(), _n = V(), _last = V(), _hF = V(), _hR = V(), _hU = V(), _ax = V(), _r0 = V(), _r1 = V(), _base = V(), _m = new THREE.Matrix4(), _col = new THREE.Color(), _col2 = new THREE.Color();
let _ra = 0, _rb = 0, _k = 0;
function frame(o, A) {
  const cy = cos(o.yaw), sy = sin(o.yaw), cp = cos(o.pitch), sp = sin(o.pitch), cr = cos(o.roll), sr = sin(o.roll);
  A.f.set(sy, 0, cy); A.r.set(cy, 0, -sy);
  A.F.copy(A.f).multiplyScalar(cp).addScaledVector(UP, sp);
  _u.copy(UP).multiplyScalar(cp).addScaledVector(A.f, -sp);
  A.R.copy(A.r).multiplyScalar(cr).addScaledVector(_u, sr);
  A.U.crossVectors(A.F, A.R); A.at.set(o.x, o.y, o.z);
  return A;
}
const tube = (n, sides, keep) => ({ n, sides, P: Array.from({ length: n }, V), fr: keep ? Array.from({ length: n }, () => ({ p: V(), side: V(), up: V(), dir: V(), a: 0, b: 0 })) : null });

export class LoomwalkerModel {
  // jungle: its uniforms and land; home: the ground it was put on. Add `holder` to the scene
  constructor(jungle, home) {
    this.home = home.clone(); this.land = jungle.land; this.t = 0;
    this.pose = { ...REST };
    this.feet = LEGS.map((L) => ({ x: L.at[0], z: L.at[1], up: 0, curl: 0 }));   // each tip, from its spot: (x, z), how high, how curled under
    this.lag = { at: V(), v: V(), by: V() };
    this.jelly = V(); this.sick = 1; this.line = -1; this.hope = 0;
    this.g0 = 0; this.gx = 0; this.gz = 0;
    const c = (n, d) => ({ value: lit(n, d) });
    this.uniforms = { ...jungle.uniforms, uGround: { value: home.y }, uSick: { value: 1 }, uLine: { value: -1 }, uHope: { value: 0 }, uFlash: { value: 0 },
      uRot: c('loomwalker-sick', '#ff2a10'), uShell: c('loomwalker-shell', '#4a3a30'), uSaddle: c('loomwalker-saddle', '#1a1416'), uPale: c('loomwalker-pale', '#8c8070'), uJoint: c('loomwalker-joint', '#b9ad92') };
    this.holder = new THREE.Group(); this.holder.name = 'loomwalker';
    // the tubes, all in one mesh. fx(u along, w round) -> [light of its own, how high up its life runs, kind: a leg's joint 0..1, 2 body, 3 head]
    this.tubes = []; let count = 0; const ix = [], fxs = [];
    const add = (t, fx) => { t.from = count; this.tubes.push(t); fxs.push(fx); for (let i = 0; i < t.n - 1; i++) for (let j = 0; j < t.sides; j++) { const k = count + i * (t.sides + 1) + j; ix.push(k, k + 1, k + t.sides + 1, k + 1, k + t.sides + 2, k + t.sides + 1); } count += t.n * (t.sides + 1); return t; };
    this.body = add(tube(NB, BS), (u, w) => { let shade = 0; for (const L of LEGS) shade = max(shade, Math.exp(-(((u - L.hip) / 0.04) ** 2 + (bend(w - hipAt(L)) / 0.05) ** 2))); return [-0.6 * shade, 0.8, 2]; });
    this.crown = Array.from({ length: 6 }, () => add(tube(3, 4), () => [0, 0.9, 3]));
    this.coxae = LEGS.map(() => add(tube(9, 8), (u) => [-0.55 * (1 - u) - 0.45 * bump(u, 1, 0.1), 0.7, 0.45 * u]));
    this.chels = [0, 1].map(() => add(tube(7, 6), () => [0, 0.9, 3]));
    this.palps = [0, 1].map(() => add(tube(14, 6), (u) => [0, 0.9, max(bump(u, 0.45, 0.06), bump(u, 0.75, 0.05)) * 0.9]));
    this.palpSpines = Array.from({ length: 8 }, () => add(tube(3, 4), () => [0, 0.9, 0.9]));
    this.spinneret = add(tube(6, 6), (u) => [0.4 * u * u, 0.8, 3]);
    this.legs = LEGS.map(() => add(tube(LN, LS, true), (u) => [-0.4 * bump(u, 3 / (LN - 1), 0.03), 0.6 - 0.55 * u, max(0.75 * bump(u, 1 / (LN - 1), 0.035), bump(u, KNEE / (LN - 1), 0.035), bump(u, ANKLE / (LN - 1), 0.03))]));
    this.hairs = count; for (let i = 0; i < 8 * HAIRS; i++) { ix.push(count, count + 1, count + 2); count += 3; }
    this.skin = this.mesh(count, ix, 'loomwalker body');
    { const fx = this.skin.geometry.attributes.aFx, uv = this.skin.geometry.attributes.aUv;
      this.tubes.forEach((t, q) => { const leg = this.legs.includes(t), cox = this.coxae.includes(t); for (let i = 0; i < t.n; i++) for (let j = 0; j <= t.sides; j++) { const k = t.from + i * (t.sides + 1) + j, w = t === this.body ? sideAt(j) : j / t.sides, u = t === this.body ? ringAt(i) : i / (t.n - 1); fx.setXYZ(k, ...fxs[q](u, w)); uv.setXY(k, t === this.body ? w : (1 - abs(w * 2 - 1)) + q * 0.37, t === this.body || leg ? u : cox ? u * 0.5 : u * 0.8 + q * 0.21); } });
      for (let k = this.hairs; k < count; k++) { fx.setXYZ(k, -0.3, 0.4, 0.2); uv.setXY(k, 0.3, 0.1); } }
    // its eyes (a dark lens in a faint ring, and a glint) and the spinneret's bead
    this.lights = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), new THREE.MeshBasicMaterial({ color: 0xffffff }), 7);
    { const m = this.lights; m.name = 'loomwalker lights'; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.setColorAt(0, _col.set(0)); this.holder.add(m); }
    const C = (n, d) => new THREE.Color(LOOK.color(n, d));
    this.colors = { eye: C('loomwalker-eye', '#8ff8e6'), eyeSick: C('loomwalker-eye-sick', '#c0200f'), well: C('loomwalker-thread', '#8ff8e6'), sickThread: C('loomwalker-thread-sick', '#a8241c'), hot: new THREE.Color(LOOK.color('hostile-loomwalker', '#ff4d6d')) };
    // the threads, each a thin tube coloured per point
    this.threads = Array.from({ length: THREADS }, () => ({ on: false, ax: 0, az: 0, bx: 0, bz: 0, well: 0, hot: 0, hook: -1, hookS: 0.5, lift: 0, ring: 0, ringT: 0, blur: 0, high: 0, wide: [new Float32Array(NTP), new Float32Array(NTP)], beside: [new Int8Array(NTP), new Int8Array(NTP)] }));
    { const g = new THREE.BufferGeometry(), n = THREADS * NTP * (TS + 1), tix = [];
      for (let p = 0; p < THREADS; p++) for (let i = 0; i < NTP - 1; i++) for (let j = 0; j < TS; j++) { const k = (p * NTP + i) * (TS + 1) + j; tix.push(k, k + 1, k + TS + 1, k + 1, k + TS + 2, k + TS + 1); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(tix);
      g.boundingSphere = new THREE.Sphere(V(), 2);
      const m = this.lines = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true })); m.name = 'loomwalker threads'; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; this.holder.add(m); }
    // where they swing to: two sheets for each, BL points up, side by side over the ground it sweeps
    { const g = new THREE.BufferGeometry(), n = THREADS * 2 * NTP * BL, ix = []; for (let p = 0; p < THREADS * 2; p++) for (let i = 0; i < NTP - 1; i++) for (let j = 0; j < BL - 1; j++) { const k = (p * NTP + i) * BL + j; ix.push(k, k + 1, k + BL, k + 1, k + BL + 1, k + BL); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix);
      g.setAttribute('aLine', new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, k) => { const i = k >> 1; return k % 2 ? i % BL / (BL - 1) : floor(i / BL) % NTP / (NTP - 1) * 1.8 + floor(i / BL / NTP) * 2.3; }), 2));
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
      // each sheet is a string caught many times over in one swing: fine lines, one over another, bowed from end to end, with next to nothing between them
      mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aLine; varying vec2 vLine;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLine = aLine;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLine;').replace('#include <color_fragment>', `#include <color_fragment>
          float up = max(0.0, vLine.y), q = sqrt(up) * 9.0 + 0.3 * sin(vLine.x * 4.0) * up, px = max(1e-5, fwidth(q)), line = (1.0 - smoothstep(0.3, 1.5, abs(fract(q) - 0.5) / px)) * (1.0 - smoothstep(0.2, 0.5, px));
          diffuseColor.rgb *= line * (0.55 + 0.45 * sin(vLine.x * 21.0 + q * 3.0)) + 0.02;`);
      };
      const m = this.blurs = new THREE.Mesh(g, mat); m.name = 'loomwalker blurs'; m.frustumCulled = false; m.renderOrder = 5; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.visible = false; this.holder.add(m); }
    this.layThreads();
    this.chest = V(); this.headAt = V(); this.mouth = V(); this.rear = V(); this.tips = LEGS.map(V);   // where those are in the world (its fight aims with them)
    this.reset();
  }
  mesh(n, ix, name) {
    const g = new THREE.BufferGeometry(), f = (s) => new THREE.BufferAttribute(new Float32Array(n * s), s);
    g.setAttribute('position', f(3)); g.setAttribute('normal', f(3)); g.setAttribute('aFx', f(3)); g.setAttribute('aUv', f(2)); g.setIndex(ix);
    g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    g.boundingSphere = new THREE.Sphere(V(), 0.6);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: CHITIN, side: THREE.DoubleSide }));
    m.name = name; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;
    this.holder.add(m); return m;
  }
  dispose() { this.holder.removeFromParent(); for (const m of this.holder.children) { m.geometry.dispose(); m.material.dispose(); } }
  reset() { for (const th of this.threads) Object.assign(th, { hot: 0, hook: -1, lift: 0, ring: 0, well: 0, blur: 0 }); this.update(0); }

  // Five threads across its high ground, each passing close by its spot at its own angle, from edge to edge (where the ground falls away)
  layThreads() {
    const at = (x, z) => this.land.at(this.home.x + x, this.home.z + z) - this.home.y;
    for (let i = 0; i < THREADS; i++) {
      const a = i * PI / THREADS + 0.3, off = (i % 2 ? 1 : -1) * (0.04 + 0.05 * (i % 3)), dx = sin(a), dz = cos(a), ox = cos(a) * off, oz = -sin(a) * off;
      const end = (s) => { let d = 0.2; while (d < 1.1 && abs(at(ox + dx * d * s, oz + dz * d * s)) < 0.05) d += 0.02; return d - 0.04; };
      const a0 = end(-1), b0 = end(1);
      Object.assign(this.threads[i], { on: true, ax: ox - dx * a0, az: oz - dz * a0, bx: ox + dx * b0, bz: oz + dz * b0, dx, dz, long: a0 + b0 });
    }
    // the ground nearer to each than to any other: how far that reaches from it, to each side, all along it (`off` measures the same), and which thread's is across that edge (-1: no thread's)
    for (const T of this.threads) for (const side of [0, 1]) for (let q = 0; q < NTP; q++) {
      const s = side ? -1 : 1, l = q / (NTP - 1) * T.long, x = T.ax + T.dx * l, z = T.az + T.dz * l; let w = SWING, by = -1;
      this.threads.forEach((O, i) => { if (O === T) return; const c = (x - O.ax) * O.dz - (z - O.az) * O.dx, g = s * (T.dz * O.dz + T.dx * O.dx) * Math.sign(c); const d = abs(c) / (1 - g); if (d < w) { w = d; by = i; } });
      T.wide[side][q] = w; T.beside[side][q] = by;
    }
    // the same with its corners rounded off, for the strings it is drawn as when it swings
    for (const T of this.threads) T.sway = T.wide.map((W) => { let a = Array.from(W); for (let k = 0; k < 12; k++) a = a.map((v, q) => (a[max(0, q - 1)] + 2 * v + a[min(NTP - 1, q + 1)]) / 4); return a; });
  }
  // how far (x, z) from its spot is from the line thread i lies on, and how far along it (m)
  off(i, x, z) { const T = this.threads[i]; return abs((x - T.ax) * T.dz - (z - T.az) * T.dx); }
  along(i, x, z) { const T = this.threads[i]; return (x - T.ax) * T.dx + (z - T.az) * T.dz; }
  // that ground as a Warning's shape (loomwalker-silk.js): filling from the thread out
  plot(i) {
    const T = this.threads[i], pos = [], uv = [], silk = [], ix = [], K = [-1, -0.5, 0, 0.5, 1], n = K.length;
    for (let q = 0; q < NTP; q++) for (const k of K) { const l = q / (NTP - 1) * T.long, w = T.wide[k < 0 ? 1 : 0][q], a = abs(k); pos.push(T.ax + T.dx * l + T.dz * w * k, 0, T.az + T.dz * l - T.dx * w * k); uv.push(a, Math.min((1 - a) * w, l, T.long - l)); silk.push(1, (1 - a) * w, Math.min(l, T.long - l)); }
    for (let q = 0; q < NTP - 1; q++) for (let k = 0; k < n - 1; k++) { const a = q * n + k; ix.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, q) => +(q % 3 === 1)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aSilk', new THREE.Float32BufferAttribute(silk, 3)); g.setIndex(ix); return g;
  }
  // which parts of plot i's edge have safe ground across them, with the threads in `quiet` left out of the Tune
  edge(i, plot, quiet) {
    const T = this.threads[i], at = plot.attributes.aSilk, safe = (side, q) => +(T.beside[side][q] < 0 || quiet.includes(T.beside[side][q]));
    for (let q = 0; q < NTP; q++) for (let k = 0; k < 5; k++) at.setX(q * 5 + k, k === 2 ? 0 : safe(k < 2 ? 1 : 0, q));
    at.needsUpdate = true;
  }
  // the ground's height at (x, z) from its spot, as the body's points measure it (over the plane under it)
  ground(x, z) { return this.land.at(this.home.x + x, this.home.z + z) - this.home.y; }
  plane(x, z) { return this.g0 + this.gx * (x - this.pose.x) + this.gz * (z - this.pose.z); }
  world(p, to) { return to.set(this.home.x + p.x, this.home.y + p.y + this.plane(p.x, p.z), this.home.z + p.z); }
  write(arr, k, p) { arr[k] = this.home.x + p.x; arr[k + 1] = this.home.y + p.y + this.plane(p.x, p.z); arr[k + 2] = this.home.z + p.z; }

  // a tube along t.P, r(u) setting _ra, _rb (half width, half height); its side carried along from side0 without twisting
  lay(t, side0, r) {
    const pos = this.skin.geometry.attributes.position.array, nrm = this.skin.geometry.attributes.normal.array, n = t.n, S = t.sides;
    _last.copy(side0);
    for (let i = 0; i < n; i++) {
      _d.subVectors(t.P[min(n - 1, i + 1)], t.P[max(0, i - 1)]).normalize();
      _s.copy(_last).addScaledVector(_d, -_last.dot(_d)); if (_s.lengthSq() < 1e-10) _s.set(_d.z, 0, -_d.x); _s.normalize(); _last.copy(_s); _u.crossVectors(_d, _s);
      r(i / (n - 1)); const a = _ra, b = _rb, P = t.P[i];
      if (t.fr) { const f = t.fr[i]; f.p.copy(P); f.side.copy(_s); f.up.copy(_u); f.dir.copy(_d); f.a = a; f.b = b; }
      for (let j = 0; j <= S; j++) {
        const w = j / S * TAU, cw = cos(w), sw = sin(w), k = (t.from + i * (S + 1) + j) * 3;
        _p.copy(P).addScaledVector(_s, cw * a).addScaledVector(_u, sw * b); this.write(pos, k, _p);
        _n.copy(_s).multiplyScalar(cw * b).addScaledVector(_u, sw * a); if (_n.lengthSq() < 1e-14) _n.copy(_u); _n.normalize(); nrm[k] = _n.x; nrm[k + 1] = _n.y; nrm[k + 2] = _n.z;
      }
    }
  }
  // a point of the body: u along it, w round it (0.25 the top), h off its skin; and which way is out there
  on(u, w, h, to, out) {
    const A = _F, o = this.pose; skinAt(u, w, h, _a); if (out) { skinAt(u, w, h + 0.01, _b).sub(_a).normalize(); out.set(0, 0, 0).addScaledVector(A.R, _b.x).addScaledVector(A.U, _b.y).addScaledVector(A.F, _b.z); }
    return to.copy(A.at).addScaledVector(A.R, _a.x * this.breath).addScaledVector(A.U, _a.y * this.breath + o.abd * 0.04 * (1 - u) ** 2).addScaledVector(A.F, _a.z);
  }
  // the short spines along leg i, in two rows down its thigh and shin, each leaning toward the foot
  bristle(i) {
    const fr = this.legs[i].fr, pos = this.skin.geometry.attributes.position.array, nrm = this.skin.geometry.attributes.normal.array;
    for (let h = 0; h < HAIRS; h++) {
      const x = 4 + (ANKLE - 2) * h / HAIRS, a = fr[floor(x)], b = fr[floor(x) + 1], f = x - floor(x), side = (h * 2.4) % 1 < 0.5 ? 1 : -1, k = (this.hairs + (i * HAIRS + h) * 3) * 3;
      _n.copy(a.side).multiplyScalar(side * 0.8).addScaledVector(a.up, h % 3 ? 0.6 : -0.6);
      _p.copy(a.p).lerp(b.p, f).addScaledVector(_n, mix(a.a, b.a, f) * 0.7); const l = 0.0042 + 0.0022 * ((h * 0.618) % 1);
      this.write(pos, k, _s.copy(_p).addScaledVector(a.dir, -0.0008)); this.write(pos, k + 3, _s.copy(_p).addScaledVector(a.dir, 0.0008)); this.write(pos, k + 6, _s.copy(_p).addScaledVector(_n, l).addScaledVector(a.dir, l * 0.7));
      for (let q = 0; q < 9; q += 3) { nrm[k + q] = _n.x; nrm[k + q + 1] = _n.y; nrm[k + q + 2] = _n.z; }
    }
  }
  // what of it is solid (elite-solid.js): its body, and each leg from its knee to its tip. There is room to swim under it
  solid(S) {
    const at = (p, r) => { this.world(p, _p); S.at(_p.x, _p.y, _p.z, r); };
    at(this.on(0.1, 0.25, -0.03, _d), 0.032); at(_F.at, 0.036); S.at(this.headAt.x, this.headAt.y - 0.012, this.headAt.z, 0.02);
    for (const { P } of this.legs) { S.cut(); at(P[KNEE], 0.005); at(P[ANKLE], 0.005); at(P[LN - 1], 0.005); }
  }
  // the front's frame: a point f ahead, u up, r aside of the front of its body
  hp(f, u, r, to) { return to.copy(_base).addScaledVector(_hF, f).addScaledVector(_hU, u).addScaledVector(_hR, r); }
  // a little straight spike from p along d, l long, w thick at its root
  spike(t, p, d, l, w, side) { for (let k = 0; k < t.n; k++) t.P[k].copy(p).addScaledVector(d, l * k / (t.n - 1)); this.lay(t, side, (u) => { _ra = _rb = w * (1 - u) + 0.0002; }); }

  // Draw `this.pose`, `this.feet` and the threads, dt later than the last one. Everything below only reads them.
  update(dt) {
    this.t += dt;
    const o = this.pose, t = this.t, U = this.uniforms;
    U.uSick.value = this.sick; U.uLine.value = this.line; U.uHope.value = this.hope;
    const X = this.home.x + o.x, Z = this.home.z + o.z, L = this.land;
    this.g0 = L.at(X, Z) - this.home.y; this.gx = (L.at(X + 0.1, Z) - L.at(X - 0.1, Z)) / 0.2; this.gz = (L.at(X, Z + 0.1) - L.at(X, Z - 0.1)) / 0.2;
    const A = frame(o, _F), lag = this.lag, h = min(dt, 0.04), breath = this.breath = 1 + 0.03 * sin(t * 2.3) + 0.08 * o.puff;
    // its long legs give: the knees trail a little behind the body and swing past it, as on a spring
    if (!dt) { lag.at.copy(A.at); lag.v.set(0, 0, 0); }
    lag.v.addScaledVector(_p.subVectors(A.at, lag.at), 420 * h).multiplyScalar(Math.exp(-13 * h)); lag.at.addScaledVector(lag.v, h);
    lag.by.subVectors(lag.at, A.at).clampLength(0, 0.03);
    // the body: its shape at rest, breathing, its rear able to lift
    { const pos = this.skin.geometry.attributes.position.array, nrm = this.skin.geometry.attributes.normal.array;
      for (let i = 0, k = this.body.from * 3; i < BODY.at.length; i++, k += 3) {
        const p = BODY.at[i], n = BODY.out[i], back = clamp((0.062 - p.z) / 0.154);
        this.write(pos, k, _p.copy(A.at).addScaledVector(A.R, p.x * breath).addScaledVector(A.U, p.y * breath + o.abd * 0.04 * back * back).addScaledVector(A.F, p.z));
        nrm[k] = A.R.x * n.x + A.U.x * n.y + A.F.x * n.z; nrm[k + 1] = A.R.y * n.x + A.U.y * n.y + A.F.y * n.z; nrm[k + 2] = A.R.z * n.x + A.U.z * n.y + A.F.z * n.z;
      }
    }
    // its front: the fangs and palps turn and nod a little
    _hF.copy(A.F).applyAxisAngle(A.U, o.hyaw); _hR.copy(A.R).applyAxisAngle(A.U, o.hyaw);
    _hF.multiplyScalar(cos(o.hp)).addScaledVector(A.U, sin(o.hp)).normalize(); _hU.crossVectors(_hF, _hR).normalize();
    this.on(0.93, 0.75, -0.004, _base);                                                                      // under the brow, on its middle
    // two eyes set in the sides of their mound, looking out and a little ahead, and a double row of tiny spines over its top
    for (let q = 0; q < 6; q++) { const s = q % 2 ? 1 : -1; this.on(EYES + 0.03 * (floor(q / 2) - 1), 0.25 - s * 0.012, -0.0004, _p, _d); this.spike(this.crown[q], _p, _d.addScaledVector(A.R, s * 0.25).normalize(), 0.0032, 0.0009, A.R); }
    this.world(this.on(EYES, 0.25, -0.003, _e), this.headAt);
    this.eyes = this.eyes || [V(), V()]; this.eyeDir = this.eyeDir || [V(), V()];
    for (let q = 0; q < 2; q++) { this.on(EYES + 0.022, 0.25 + (q ? -0.034 : 0.034), -0.0024, this.eyes[q]); this.eyeDir[q].copy(A.R).multiplyScalar(q ? 0.72 : -0.72).addScaledVector(A.F, 0.5).addScaledVector(A.U, 0.48).normalize(); }
    // fangs: two small pincers under the front, opening when it bites
    for (let q = 0; q < 2; q++) {
      const s = q ? 1 : -1, P = this.chels[q].P, op = o.chel;
      for (let k = 0; k < 7; k++) { const u = k / 6; this.hp(-0.006 + 0.026 * u - 0.010 * u * u, 0.002 - 0.004 * u - 0.016 * u * u, s * (0.0058 + 0.007 * op * u - 0.0035 * u * u * (1 - op)), P[k]); }
      this.lay(this.chels[q], _hR, (u) => { const w = 0.0056 * sqrt(max(0, 1 - u ** 2.2)) * (1 - 0.35 * u) + 0.0006; _ra = w * 0.9; _rb = w; });
    }
    // palps: folded up under the front, cocked out to the sides, or struck down ahead
    { const pk = o.palp;
      for (let q = 0; q < 2; q++) {
        const s = q ? 1 : -1, P = this.palps[q].P;
        const pick = (fold, cock, strike, to) => { const a = pk <= 1 ? fold : cock, b = pk <= 1 ? cock : strike, k = pk <= 1 ? pk : clamp(pk - 1); return to.set(mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)); };
        const m1 = pick([0.010, 0.003, 0.013], [0.014, 0.010, 0.018], [0.010, -0.018, 0.050], _a), m2 = pick([-0.007, -0.024, 0.006], [0.008, 0.026, 0.030], [-0.004, -0.024, 0.052], _b);
        const root = this.hp(-0.008, 0.001, s * 0.012, _c);
        this.hp(m1.z, m1.y, s * (0.012 + m1.x), _d); this.hp(m1.z + m2.z, m1.y + m2.y, s * (0.012 + m1.x + m2.x), _e);
        for (let k = 0; k < 14; k++) { const u = k / 13; const g = 3 * u * (1 - u), r = 1 - g; P[k].copy(root).multiplyScalar(r * (1 - u)).addScaledVector(_d, g).addScaledVector(_e, r * u); }   // (one curve, bent at its elbow)
        this.lay(this.palps[q], _hR, (u) => { const w = 0.0024 * (1 - 0.45 * u) + 0.0008 + 0.0007 * bump(u, 0.5, 0.07) + 0.0008 * bump(u, 0.88, 0.1); _ra = w; _rb = w; });
        for (let k = 0; k < 4; k++) { const f = this.palps[q].P[9 + k], g = this.palps[q].P[8 + k]; _n.subVectors(f, g).normalize(); _u.copy(_hU).negate().addScaledVector(_n, 0.7).addScaledVector(_hR, s * 0.4).normalize(); this.spike(this.palpSpines[q * 4 + k], f, _u, 0.0032, 0.0006, _hR); }
      }
      this.world(this.hp(0.03, -0.012, 0, _p), this.mouth);
    }
    // the spinneret: a short nozzle under its rear
    { const r = this.on(0.05, 0.75, -0.004, _c), P = this.spinneret.P; for (let k = 0; k < 6; k++) P[k].copy(r).addScaledVector(A.F, -0.008 * k / 5).addScaledVector(A.U, -0.004 * k / 5); this.lay(this.spinneret, A.R, (u) => { const w = 0.0042 * (1 - 0.5 * u) + 0.0008; _ra = _rb = w; }); this.world(P[5], this.rear); }
    // the legs: from under the body, each knee thrown high above it, a long ringed foot curving down to its tip
    for (let i = 0; i < 8; i++) {
      const Lg = LEGS[i], Fo = this.feet[i], P = this.legs[i].P;
      // its hip segment: from under the middle of the shield out past its lower edge, where the leg proper begins
      { const C = this.coxae[i].P, r0 = this.on(mix(Lg.hip, 0.7, 0.35), Lg.side > 0 ? -0.17 : 0.67, -0.007, _r0), r1 = this.on(Lg.hip, hipAt(Lg), 0.007, _r1);
        for (let k = 0; k < 9; k++) { const u = k / 8; C[k].copy(r0).lerp(r1, u).addScaledVector(A.U, -0.004 * sin(PI * u)); }
        this.lay(this.coxae[i], A.F, (u) => { _ra = 0.0098 * (1 - 0.42 * u ** 1.5) * sqrt(max(0, 1 - (max(0, u - 0.8) / 0.2) ** 2 * 0.85)); _rb = _ra * 0.85; }); }
      const hip = _c.copy(this.coxae[i].P[8]);
      const tip = _e.set(Fo.x, Fo.up + this.ground(Fo.x, Fo.z) - this.plane(Fo.x, Fo.z) + 0.002, Fo.z);
      _n.subVectors(tip, hip); _n.y = 0; if (_n.lengthSq() < 1e-8) _n.copy(A.R).multiplyScalar(Lg.side); _n.normalize();       // out, level
      const lift = clamp(Fo.up / 0.04), curl = clamp(Fo.curl + lift * 0.6);
      const ank = _s.copy(tip).addScaledVector(UP, Lg.toe * (0.62 + 0.25 * lift)).addScaledVector(_n, -Lg.toe * (0.55 - 0.25 * curl));
      _d.subVectors(ank, hip); const D = min(_d.length(), (Lg.l1 + Lg.l2) * 0.995); _d.normalize();
      const a = (Lg.l1 * Lg.l1 - Lg.l2 * Lg.l2 + D * D) / (2 * D), h = sqrt(max(0, Lg.l1 * Lg.l1 - a * a));
      _u.copy(UP).addScaledVector(_n, 0.3); _u.addScaledVector(_d, -_u.dot(_d)).normalize();                                   // the knee bends up and a little out
      const knee = _b.copy(hip).addScaledVector(_d, a).addScaledVector(_u, h).addScaledVector(lag.by, 0.45 + 0.12 * (i % 3)); ank.copy(hip).addScaledVector(_d, D);
      // femur: bowed up; tibia: bowed out; foot: a long curve that hooks under at its tip when curled
      for (let k = 0; k <= KNEE; k++) { const u = (k / KNEE) ** 1.5; P[k].copy(hip).lerp(knee, u).addScaledVector(_u, 0.012 * sin(PI * u)); }
      for (let k = 1; k <= ANKLE - KNEE; k++) { const u = k / (ANKLE - KNEE); P[KNEE + k].copy(knee).lerp(ank, u).addScaledVector(_n, 0.010 * sin(PI * u)).addScaledVector(_u, -0.004 * sin(PI * u)); }
      const n3 = LN - 1 - ANKLE;
      _a.copy(ank).lerp(tip, 0.5).addScaledVector(_n, Lg.toe * 0.28 * (1 - curl)).addScaledVector(UP, Lg.toe * 0.08);
      for (let k = 1; k <= n3; k++) { const u = k / n3, w0 = (1 - u) ** 2, w1 = 2 * u * (1 - u), w2 = u * u, p = P[ANKLE + k]; p.set(0, 0, 0).addScaledVector(ank, w0).addScaledVector(_a, w1).addScaledVector(tip, w2); p.addScaledVector(_n, -curl * 0.022 * smooth(0.6, 1, u) ** 1.5).addScaledVector(UP, curl * 0.012 * smooth(0.7, 1, u) * (1 - u) * 3); }
      const fine = i === 2 || i === 3 ? 0.8 : 1;
      // a bead of a joint in the hip's end, a narrow neck, then a thigh that swells and thins to the knee; a shin that does
      // the same, and a foot like a whip
      _k = 0;
      this.lay(this.legs[i], A.R, () => {
        const k = _k++; let w;
        if (k <= KNEE) { const u = (k / KNEE) ** 1.5; w = 0.0024 + 0.0033 * bump(u, 0.025, 0.028) + 0.0026 * smooth(0.05, 0.2, u) * (1 - 0.75 * u) + 0.0011 * bump(u, 1, 0.05); }
        else if (k <= ANKLE) { const u = (k - KNEE) / (ANKLE - KNEE); w = 0.0022 + 0.0011 * sin(PI * min(1, u * 1.6 + 0.12)) * (1 - 0.4 * u) + 0.0009 * bump(u, 1, 0.08) - 0.0005 * u; }
        else { const u = (k - ANKLE) / (LN - 1 - ANKLE); w = 0.0017 * (1 - 0.7 * u) + 0.0003; }
        _ra = _rb = fine * w * 0.88;
      });
      this.bristle(i);
      this.world(tip, this.tips[i]);
    }
    this.lightsOn(o, A, t);
    this.threadsOn(dt, t);
    this.world(_p.copy(A.at), this.chest);
    const g = this.skin.geometry; g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; this.world(A.at, g.boundingSphere.center);
  }

  put(i, p, sx, sy, sz, color) { _m.makeScale(sx, sy, sz).setPosition(p); this.lights.setMatrixAt(i, _m); this.lights.setColorAt(i, color); }
  lightsOn(o, A, t) {
    const C = this.colors, sick = this.sick * (this.line < 0 ? 1 : smooth(0.95, 0.7, this.line)), e = max(0.05, o.eye);
    _col.copy(C.eye).lerp(C.eyeSick, sick).multiplyScalar(0.4 + 0.5 * e);
    for (let q = 0; q < 2; q++) {
      this.world(this.eyes[q], _e);
      this.put(q * 3, _e, 0.0042, 0.0042, 0.0042, _col);                                                            // the faint ring
      _p.copy(this.eyes[q]).addScaledVector(this.eyeDir[q], 0.0012); this.world(_p, _e); this.put(q * 3 + 1, _e, 0.0036, 0.0036, 0.0036, _col2.setRGB(0.01, 0.012, 0.02));   // the lens
      _p.addScaledVector(this.eyeDir[q], 0.0022).addScaledVector(A.U, 0.0016); this.world(_p, _e); this.put(q * 3 + 2, _e, 0.0009, 0.0009, 0.0009, _col2.setRGB(1.5, 1.5, 1.5));   // its glint
    }
    const r = 0.0035 * (1 + 0.8 * o.spin) * (0.6 + 0.4 * (0.5 + 0.5 * sin(t * 3)));
    _col.copy(C.well).lerp(C.sickThread, sick).multiplyScalar(1.2 + 2.5 * o.spin);
    this.put(6, this.rear, r, r, r, _col);
    this.lights.instanceMatrix.needsUpdate = true; this.lights.instanceColor.needsUpdate = true;
  }

  // The threads: lying on the ground, or hooked and drawn up into a tent, or let go and ringing as a wall. `well` is how far
  // along it (from a) it is healed, `hot` its colour. `blur`: it swings right over its ground, `high` m tall
  threadsOn(dt, t) {
    const pos = this.lines.geometry.attributes.position.array, col = this.lines.geometry.attributes.color.array, C = this.colors;
    for (let p = 0; p < THREADS; p++) {
      const th = this.threads[p];
      th.ringT += dt; th.ring *= Math.exp(-2.2 * dt);
      const sx = th.dz, sz = -th.dx;                                  // across it, level
      for (let i = 0; i < NTP; i++) {
        const u = i / (NTP - 1);
        if (!th.on) { _p.set(0, -50, 0); }
        else {
          const x = mix(th.ax, th.bx, u), z = mix(th.az, th.bz, u);
          let y = this.home.y + this.ground(x, z) + 0.003;
          // hooked: drawn up to its hook in a tent; ringing: a standing wave between its ends
          if (th.lift > 0) { const hs = th.hookS, k = u < hs ? u / hs : (1 - u) / (1 - hs); y += th.lift * smooth(0, 1, k); }
          if (th.ring > 0.001) y += th.ring * sin(PI * u) * (0.75 + 0.25 * sin(PI * u * 3)) * abs(cos(th.ringT * 38 + u * 2));
          _p.set(this.home.x + x, y, this.home.z + z);
        }
        const r = 0.0011 * (1 + 0.8 * th.hot);
        const lw = th.well > u ? 1 : smooth(u - 0.04, u, th.well), shim = 0.55 + 0.45 * sin(t * 2.2 - u * 9 + p * 1.3);
        _col.copy(C.sickThread).lerp(C.well, lw).multiplyScalar((lw > 0.5 ? 1.1 : 0.7) * shim * (1 - th.hot)).add(_col2.copy(C.hot).multiplyScalar(2.2 * th.hot));
        for (let j = 0; j <= TS; j++) {
          const a = j / TS * TAU, k = ((p * NTP + i) * (TS + 1) + j) * 3;
          pos[k] = _p.x + sx * cos(a) * r; pos[k + 1] = _p.y + sin(a) * r; pos[k + 2] = _p.z + sz * cos(a) * r;
          col[k] = _col.r; col[k + 1] = _col.g; col[k + 2] = _col.b;
        }
      }
    }
    this.lines.geometry.attributes.position.needsUpdate = this.lines.geometry.attributes.color.needsUpdate = true;
    this.blurOn(dt, t);
  }
  // the threads that swing: each seen where it turns back, on both sides of its ground, as a tall sheet of fine lines
  blurOn(dt, t) {
    const g = this.blurs.geometry, pos = g.attributes.position.array, col = g.attributes.color.array, hot = this.colors.hot; let n = 0;
    this.threads.forEach((T, p) => {
      T.blur = max(0, T.blur - dt * 1.8); if (!(T.blur > 0.001)) return;
      for (const side of [0, 1]) {
        for (let q = 0; q < NTP; q++) {
          const u = q / (NTP - 1), l = u * T.long, w = T.sway[side][q] * (side ? -1 : 1) * (0.55 + 0.42 * cos(T.ringT * 46 + side * 1.6)), x = T.ax + T.dx * l + T.dz * w, z = T.az + T.dz * l - T.dx * w, y = this.home.y + this.ground(x, z), ends = min(1, 6 * u, 6 * (1 - u)), bow = max(0, sin(PI * u)) ** 0.4;
          for (let j = 0; j < BL; j++) {
            const v = j / (BL - 1), k = ((p * 2 + side) * NTP + q) * BL + j, f = T.blur * ends * (1 - v) ** 0.8 * 1.1;
            pos[k * 3] = this.home.x + x; pos[k * 3 + 1] = y + v * T.high * bow; pos[k * 3 + 2] = this.home.z + z; col[k * 3] = hot.r * f; col[k * 3 + 1] = hot.g * f; col[k * 3 + 2] = hot.b * f;
          }
        }
      }
      n++;
    });
    // (a thread that isn't swinging is black: nothing of it shows)
    if (n) { this.threads.forEach((T, p) => { if (T.blur <= 0.001) col.fill(0, p * 2 * NTP * BL * 3, (p + 1) * 2 * NTP * BL * 3); }); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; }
    this.blurs.visible = n > 0;
  }
}
