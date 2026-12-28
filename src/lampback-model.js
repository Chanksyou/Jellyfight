// The Lampback's body: the jungle's second Elite of its own (its fight is src/lampback.js, its numbers content/elites.kdl).
//
// A low, heavy gardener (about 40 cm nose to tail tip) armoured in leaves like a pine cone, with the jungle's Lantern
// buds growing between them. Every part is a tube laid along a curve (body, head, legs, claws, tail, feelers, brows,
// lips) or a leaf laid on a tube, worked out here each frame into two meshes; the buds, eyes and Glimmers are two
// instanced meshes. Four draws in all, and nothing allocated per frame.
//
// `pose` (REST below) is what it is doing at one moment; `feet` are where its four feet are put (by its fight).
// Whatever trails (the tail, the feelers, the head a little) reads the pose of a moment ago from `past`: move the
// body, and the rest is late by itself. `tlag` shortens that lag, so a whipped tail cracks instead of floating.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { LOOK } from './look.js';

const TAU = Math.PI * 2, { sin, cos, exp, sqrt, abs, min, max, floor, PI } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// One moment of it. Lengths in metres from its spot, angles in radians.
export const REST = {
  x: 0, y: 0.062, z: 0, yaw: 0, pitch: 0, roll: 0,                    // the body: where, how high its spine runs, which way, nose up, on its side
  curl: 0, hunch: 0, squash: 0, rear: 0, kick: 0,                     // curled into a ball; back arched; squashed flat (- stretched); front feet up; feet flailing
  raise: 0.15, rattle: 0, lean: 0, bud: 1,                            // its leaves: lifted, shaking; its buds: leaning to the jelly, how big
  hyaw: 0, hp: -0.12, htilt: 0, reach: 0, jaw: 0, eye: 1, fe: 0.5,    // the head: turned, nodding, cocked, thrust out; mouth open; eyes open; feelers out
  ty: 0, tl: 0, tc: 0, tlag: 1,                                       // the tail: swung aside, lifted, curled; how late it follows (1: lazily)
};
const CH = Object.keys(REST), HIST = 96;
export const BALL = 0.088;                                            // how high its middle is, curled

// ------------------------------------------------------------------ shaders (the Loomwalker's body borrows VERTEX, FHEAD and TAIL)
export const VERTEX = `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aFx; attribute vec2 aUv; uniform float uGround;
varying vec3 vN, vV, vL; varying vec3 vFx; varying vec2 vUv2; varying float vHaze;
void main() {
  vec3 at = position, n = normalize(normal);
  vec4 w = texture2D(uWeave, onMap(at.xz)), g = texture2D(uGlowMap, onMap(at.xz));
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) + uMoon * (0.45 + 0.55 * canopy(at.xz)) * max(0.0, (dot(n, uMoonDir) + 0.35) / 1.35);
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - at; float d2 = dot(j, j);
  L += uJellyColor * uJellyLight * 1.5 / (d2 + 0.006) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d2 + 1e-6), n)));
  L += (g.rgb * 1.6 + uPulse * w.r * 1.2) * exp(-max(0.0, at.y - uGround) * 7.0);
  vL = L * 0.62; vN = n; vV = cameraPosition - at; vFx = aFx; vUv2 = aUv;
  vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
export const FHEAD = `#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uNoise; uniform vec3 uHaze, uMoon, uMoonDir, uPulse, uNectar, uRot, uHeart, uHide, uBelly, uLeafA, uLeafB, uMoss;
uniform float uT, uSick, uLine, uHope, uFlash;
varying vec3 vN, vV, vL; varying vec3 vFx; varying vec2 vUv2; varying float vHaze;
// how sick here: healed from the feet up as uLine climbs
float sickHere() { return uSick * smoothstep(uLine - 0.12, uLine + 0.02, vFx.y); }
float edgeOf() { return uSick * smoothstep(0.1, 0.0, abs(vFx.y - uLine)) * step(0.01, uLine); }
`;
export const TAIL = `
  col += uFlash * vec3(1.0);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// skin: pebbly hide in little raised scutes, wrinkled like a knuckle, mossy on top; a pale banded belly with its heart glowing through
const SKIN = `${FHEAD}
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n;
  float s = sickHere(), rim = pow(1.0 - abs(dot(n, v)), 2.4);
  float g1 = texture2D(uNoise, vUv2 * vec2(0.9, 1.3)).g, g2 = texture2D(uNoise, vUv2 * vec2(3.1, 4.3)).b, g3 = texture2D(uNoise, vUv2 * vec2(0.35, 0.5)).r;
  float wr = 0.5 + 0.5 * sin(vUv2.y * 140.0 + 10.0 * g1);
  float belly = smoothstep(0.35, 0.95, clamp(-vFx.z, 0.0, 1.0));
  vec2 pc = vUv2 * vec2(9.0, 26.0); vec2 cell = fract(pc) - 0.5; float peb = smoothstep(0.50, 0.25, length(cell + 0.18 * (texture2D(uNoise, floor(pc) * 0.071).rg - 0.5)));
  vec3 hide = mix(uHide, uHide * vec3(1.6, 1.1, 1.5), g3) * (0.75 + 0.5 * g2) * (0.80 + 0.25 * wr) * (0.62 + 0.45 * peb);
  hide = mix(hide, uMoss * (0.6 + 0.8 * g2), smoothstep(0.55, 0.8, g1) * max(0.0, n.y) * 0.7);
  float band = smoothstep(0.0, 0.25, abs(fract(vUv2.y * 14.0) - 0.5));
  vec3 soft = mix(uBelly * 0.8, uBelly * 1.1, g2) * (0.72 + 0.3 * band);
  vec3 base = mix(hide, soft, belly);
  base = mix(base, vec3(0.05, 0.06, 0.07), clamp(vFx.z, 0.0, 1.0));
  vec3 burnt = vec3(dot(base, vec3(0.33))) * vec3(0.55, 0.42, 0.44);
  vec3 col = mix(base, burnt, s * 0.8) * vL;
  col += uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 30.0) * 0.25;
  float beat = 0.7 + 0.3 * sin(uT * 1.3);
  col += (1.0 - s) * (uPulse * (rim * 0.12 + vFx.x * 1.1) * (0.6 + 0.6 * uHope) + uHeart * belly * belly * 0.55 * beat);
  float crack = smoothstep(0.03, 0.0, abs(texture2D(uNoise, vUv2 * vec2(0.4, 0.55) + 0.3).g - 0.5)) * smoothstep(0.35, 0.6, g3 + 0.12);
  col += s * uRot * (crack * 0.45 * (0.75 + 0.35 * sin(uT * 4.0 + vUv2.y * 5.0)) + rim * 0.06 + vFx.x * 0.2 + belly * 0.06 * beat);
  col += edgeOf() * (uPulse + 0.25) * 0.8;
${TAIL}`;
// leaves: serrated, a midrib and veins, fine striations, worn darker tips, lichen, light coming through the free edge
const LEAF = `${FHEAD}
void main() {
  #include <logdepthbuf_fragment>
  float x = vUv2.x, y = vUv2.y, ax = abs(x);
  if (ax > 0.90 + 0.10 * abs(sin(y * 26.0 + vFx.z * 9.0)) - 0.25 * smoothstep(0.8, 1.0, y) || y > 0.99) discard;
  vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.0) n = -n;
  float s = sickHere(), rim = pow(1.0 - abs(dot(n, v)), 2.0);
  float g = texture2D(uNoise, vec2(x * 0.3 + vFx.z * 3.0, y * 0.6 + vFx.z)).g, g2 = texture2D(uNoise, vec2(x * 1.3 + vFx.z * 7.0, y * 1.9)).b;
  float rib = smoothstep(0.07, 0.0, ax), vein = smoothstep(0.08, 0.0, abs(fract(y * 6.0 - ax * 2.6 + 0.2) - 0.5) - 0.42) * smoothstep(0.05, 0.2, ax);
  float lip = smoothstep(0.55, 0.88, y);
  vec3 base = mix(uLeafA, uLeafB, smoothstep(0.1, 0.8, y) * (0.6 + 0.5 * g)) * (0.7 + 0.6 * g2);
  base = mix(base, uMoss * (0.6 + 0.8 * g2), smoothstep(0.55, 0.75, g) * (1.0 - lip) * 0.8);
  base *= 1.0 - 0.25 * vein;
  base *= 0.88 + 0.16 * (0.5 + 0.5 * sin(x * 60.0 + g * 6.0)) * (1.0 - rib);
  base = mix(base, base * 0.55, smoothstep(0.7, 1.0, y) * 0.6);
  float lich = smoothstep(0.62, 0.70, texture2D(uNoise, vec2(x * 1.7 + vFx.z * 11.0, y * 2.3 + vFx.z * 5.0)).r);
  base = mix(base, vec3(0.42, 0.48, 0.30) * (0.7 + 0.5 * g2), lich * (1.0 - lip) * 0.55);
  base += vec3(0.06, 0.07, 0.05) * (smoothstep(0.80, 0.97, ax) + smoothstep(0.93, 0.99, y));
  base *= 0.75 + 0.35 * (1.0 - ax * ax) * (0.6 + 0.4 * rib);
  vec3 col = mix(base, vec3(dot(base, vec3(0.33))) * vec3(0.60, 0.42, 0.45), s * 0.85) * vL * 1.1;
  col += uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 18.0) * 0.18 * (1.0 - lip);
  float on = 0.5 + 0.7 * uHope;
  col += (1.0 - s) * on * uPulse * (lip * lip * 0.28 + rib * 0.12 + vein * 0.18 * lip + rim * 0.1) + (1.0 - s) * uNectar * vFx.x * lip * 0.8;
  float crack = smoothstep(0.05, 0.0, abs(texture2D(uNoise, vec2(x * 0.25 + vFx.z * 3.0, y * 0.8)).g - 0.5));
  col += s * uRot * (lip * lip * lip * 0.16 + rib * 0.06 + crack * 0.12 + vein * 0.02);
  col += edgeOf() * (uPulse + 0.4) * 1.2;
${TAIL}`;

// ------------------------------------------------------------------ the parts
const NB = 26, BS = 18, NH = 16, NT = 30, NF = 16;                    // body rings and sides; head, tail and feeler points
const ROWS = 9, PER = 5, HOOD = 3, TROWS = 7, AL = 7, AC = 8, PLANTS = 12;
const BACK = ROWS * PER, TAILS = TROWS * 3, LEAVES = BACK + HOOD + TAILS + 1 + 8 + 4 + PLANTS * 2, LV = (AL + 1) * (AC + 1);
const BUDS = 8, MOTES = 14;
const HIPS = [[0.80, 1], [0.80, -1], [0.22, 1], [0.22, -1]];         // where each leg leaves the body (along it, which side), front pair first
export const STANCE = [[0.058, 0.068], [-0.058, 0.068], [0.058, -0.058], [-0.058, -0.058]];   // where each foot stands, [aside, ahead] of its middle
const belly = (w) => max(0, -sin(w * TAU));

const _F = { F: V(), R: V(), U: V(), f: V(), r: V(), at: V() }, _Q = { F: V(), R: V(), U: V(), f: V(), r: V(), at: V() };
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _p = V(), _s = V(), _u = V(), _n = V(), _last = V(), _hF = V(), _hR = V(), _hU = V(), _base = V(), _J = V(), _m = new THREE.Matrix4(), _col = new THREE.Color(), _col2 = new THREE.Color();
let _ra = 0, _rb = 0;
// the body's frame for a pose: F ahead along it, R its left, U its back, and f, r the same kept level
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

export class LampbackModel {
  // jungle: its uniforms and land; home: the ground it was put on. Add `holder` to the scene
  constructor(jungle, home) {
    this.home = home.clone(); this.land = jungle.land; this.t = 0;
    this.pose = { ...REST }; this.past = Array.from({ length: HIST }, () => ({ t: -1, ...REST })); this.head = 0; this.o2 = { ...REST }; this.q = { ...REST };
    this.feet = STANCE.map(() => ({ x: 0, z: 0, up: 0 }));           // where each is put, and how far off the ground, by its owner
    this.open = -1; this.openK = 0;                                  // a bud that has opened, and how far
    this.motes = Array.from({ length: MOTES }, () => ({ on: false, x: 0, y: 0, z: 0 }));   // Glimmers set loose: in the world
    this.plants = Array.from({ length: PLANTS }, () => ({ on: false, sick: false, x: 0, z: 0, yaw: 0, k: 0 }));   // boughs it has planted, and the sick buds of its row: in the world
    this.jelly = V(); this.sick = 1; this.line = -1; this.hope = 0; this.fear = 0;
    this.g0 = 0; this.gx = 0; this.gz = 0;                           // the ground under it as a tilted plane, about its middle
    const c = (n, d) => ({ value: lit(n, d) });
    const U = this.uniforms = { ...jungle.uniforms, uGround: { value: home.y }, uSick: { value: 1 }, uLine: { value: -1 }, uHope: { value: 0 }, uFlash: { value: 0 },
      uRot: c('lampback-sick', '#ff2a10'), uHeart: c('lampback-heart', '#e6a9d8'), uHide: c('lampback-hide', '#2c4245'), uBelly: c('lampback-belly', '#6e5a64'),
      uLeafA: c('lampback-leaf', '#123438'), uLeafB: c('lampback-leaf-tip', '#422c54'), uMoss: c('lampback-moss', '#2b4d27') };
    this.holder = new THREE.Group(); this.holder.name = 'lampback';
    // the tubes, all in one mesh. fx(u along, w round, 0.25 the top) -> [light of its own, how high up its life runs, + dark / - belly]
    this.tubes = []; let count = 0; const ix = [], fxs = [];
    const add = (t, fx) => { t.from = count; this.tubes.push(t); fxs.push(fx); for (let i = 0; i < t.n - 1; i++) for (let j = 0; j < t.sides; j++) { const k = count + i * (t.sides + 1) + j; ix.push(k, k + 1, k + t.sides + 1, k + 1, k + t.sides + 2, k + t.sides + 1); } count += t.n * (t.sides + 1); return t; };
    this.body = add(tube(NB, BS, true), (u, w) => [0.03, 0.30 + 0.35 * (sin(w * TAU) * 0.5 + 0.5), -belly(w) * sin(PI * clamp(u * 1.1 - 0.05))]);
    this.skull = add(tube(NH, 14), (u, w) => [u > 0.92 ? 0.15 : 0.02, 0.7, -0.6 * belly(w) * (1 - u) + (u > 0.93 ? 0.7 : 0)]);
    this.legs = HIPS.map(() => add(tube(12, 8), (u) => [0, 0.25 - 0.22 * u, u > 0.85 ? 0.5 : 0]));
    this.claws = Array.from({ length: 16 }, () => add(tube(6, 5), (u) => [0, 0.02, 0.4 + 0.6 * u]));
    this.tail = add(tube(NT, 10, true), (u, w) => [0.06 * u, 0.45 - 0.1 * u, -0.5 * belly(w)]);
    this.feelers = [0, 1].map(() => add(tube(NF, 4), (u) => [0.15 + 1.4 * smooth(0.7, 1, u), 0.8, 0]));
    this.brows = [0, 1].map(() => add(tube(8, 6), () => [0, 0.75, 0.3]));
    this.lips = [0, 1].map(() => add(tube(10, 4), () => [0, 0.7, 1]));
    this.nostrils = [0, 1].map(() => add(tube(4, 6), () => [0, 0.7, 1]));
    this.chin = add(tube(8, 8), (u, w) => [0, 0.65, -0.5 * belly(w)]);
    this.skin = this.mesh(count, ix, SKIN, 'lampback body');
    { const fx = this.skin.geometry.attributes.aFx, uv = this.skin.geometry.attributes.aUv;
      this.tubes.forEach((t, q) => { for (let i = 0; i < t.n; i++) for (let j = 0; j <= t.sides; j++) { const k = t.from + i * (t.sides + 1) + j, w = j / t.sides; fx.setXYZ(k, ...fxs[q](i / (t.n - 1), w)); uv.setXY(k, (1 - abs(w * 2 - 1)) * (t === this.body ? 2.2 : 1) + q * 0.37, i / (t.n - 1) * (t === this.body || t === this.tail ? 1.6 : 0.8) + q * 0.21); } }); }
    // the leaves: nine rows on the back, a crest of three over the head, three a row down the tail, the leaf at its tip,
    // two on each leg, four round its face, and two on each bough it plants
    const lix = [];
    for (let p = 0; p < LEAVES; p++) for (let i = 0; i < AL; i++) for (let j = 0; j < AC; j++) { const k = p * LV + i * (AC + 1) + j; lix.push(k, k + 1, k + AC + 1, k + 1, k + AC + 2, k + AC + 1); }
    this.leaves = this.mesh(LEAVES * LV, lix, LEAF, 'lampback leaves');
    { const fx = this.leaves.geometry.attributes.aFx, uv = this.leaves.geometry.attributes.aUv; for (let p = 0, k = 0; p < LEAVES; p++) for (let i = 0; i <= AL; i++) for (let j = 0; j <= AC; j++, k++) { fx.setXYZ(k, p < BACK ? 0.5 : 0.2, 0.75 + 0.2 * i / AL, (p * 0.173) % 1); uv.setXY(k, j / AC * 2 - 1, i / AL); } }
    // lights: the buds' cores, its eyes, the Glimmers and the buds on the boughs (solid), and the buds' skins (seen through)
    const ball = new THREE.SphereGeometry(1, 12, 9);
    this.lights = new THREE.InstancedMesh(ball, new THREE.MeshBasicMaterial({ color: 0xffffff }), BUDS + 6 + MOTES + PLANTS);
    this.shells = new THREE.InstancedMesh(ball, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: LOOK.num('lampback-bud-skin', 0.38), depthWrite: false }), BUDS);
    for (const m of [this.lights, this.shells]) { m.name = 'lampback ' + (m === this.lights ? 'lights' : 'buds'); m.boundingSphere = new THREE.Sphere(V(), 0.8); m.userData.noCollide = m.userData.noCameraFade = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.setColorAt(0, _col.set(0)); this.holder.add(m); }
    const C = (n, d) => new THREE.Color(LOOK.color(n, d));
    this.colors = { bud: C('lampback-bud', '#ffb867'), sick: C('lampback-bud-sick', '#ff5626'), open: C('lampback-bud-open', '#fff0c8'), mote: C('lampback-glimmer', '#c8fff6'), eye: C('lampback-eye', '#d98a2e'), eyeSick: C('lampback-eye-sick', '#c0200f') };
    this.headAt = V(); this.chest = V(); this.backAt = V(); this.tip = V(); this.snout = V();   // where those are in the world (its fight aims with them)
    this.reset();
  }
  mesh(n, ix, frag, name) {
    const g = new THREE.BufferGeometry(), f = (s) => new THREE.BufferAttribute(new Float32Array(n * s), s);
    g.setAttribute('position', f(3)); g.setAttribute('normal', f(3)); g.setAttribute('aFx', f(3)); g.setAttribute('aUv', f(2)); g.setIndex(ix);
    g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    g.boundingSphere = new THREE.Sphere(V(), 0.5);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: frag, side: THREE.DoubleSide }));
    m.name = name; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;   // its points are the world's
    this.holder.add(m); return m;
  }
  dispose() { this.holder.removeFromParent(); for (const m of this.holder.children) { m.geometry.dispose(); m.material.dispose(); } }
  // forget what it was doing: nothing trails from the last pose
  reset() { for (const p of this.past) { Object.assign(p, this.pose); p.t = this.t - 1; } for (const m of this.motes) m.on = false; this.open = -1; this.openK = 0; this.update(0); }
  clearPlants() { for (const p of this.plants) p.on = p.sick = false; }
  // what it was doing `lag` seconds ago
  ago(lag, to) {
    const want = this.t - lag; let i = this.head, a = this.past[i], b = a;
    for (let n = 1; n < HIST && a.t > want; n++) { b = a; i = (i + HIST - 1) % HIST; a = this.past[i]; if (a.t > b.t) { a = b; break; } }
    const k = b.t > a.t ? clamp((want - a.t) / (b.t - a.t)) : 0;
    for (let q = 0; q < CH.length; q++) { const c = CH[q]; to[c] = a[c] + (b[c] - a[c]) * k; }
    return to;
  }
  // the ground's height at (x, z) from its spot
  ground(x, z) { return this.land.at(this.home.x + x, this.home.z + z) - this.home.y; }
  plane(x, z) { return this.g0 + this.gx * (x - this.pose.x) + this.gz * (z - this.pose.z); }
  // a point of its own (above the plane of the ground under it) into the world
  world(p, to) { return to.set(this.home.x + p.x, this.home.y + p.y + this.plane(p.x, p.z), this.home.z + p.z); }
  write(arr, k, p) { arr[k] = this.home.x + p.x; arr[k + 1] = this.home.y + p.y + this.plane(p.x, p.z); arr[k + 2] = this.home.z + p.z; }

  // a tube along t.P, r(u) setting _ra, _rb (half width, half height); its side carried along from side0 without twisting
  lay(t, side0, r) {
    const pos = this.skin.geometry.attributes.position.array, nrm = this.skin.geometry.attributes.normal.array, n = t.n, S = t.sides;
    _last.copy(side0);
    for (let i = 0; i < n; i++) {
      _d.subVectors(t.P[min(n - 1, i + 1)], t.P[max(0, i - 1)]).normalize();
      _s.copy(_last).addScaledVector(_d, -_last.dot(_d)).normalize(); _last.copy(_s); _u.crossVectors(_d, _s);
      r(i / (n - 1)); const a = _ra, b = _rb, P = t.P[i];
      if (t.fr) { const f = t.fr[i]; f.p.copy(P); f.side.copy(_s); f.up.copy(_u); f.dir.copy(_d); f.a = a; f.b = b; }
      for (let j = 0; j <= S; j++) {
        const w = j / S * TAU, cw = cos(w), sw = sin(w), k = (t.from + i * (S + 1) + j) * 3;
        _p.copy(P).addScaledVector(_s, cw * a).addScaledVector(_u, sw * b); this.write(pos, k, _p);
        _n.copy(_s).multiplyScalar(cw * b).addScaledVector(_u, sw * a).normalize(); nrm[k] = _n.x; nrm[k + 1] = _n.y; nrm[k + 2] = _n.z;
      }
    }
  }
  // a point on a kept tube: s along it, w round it (0.25 the top), h off its skin; and which way is out there
  on(t, s, w, h, to, out) {
    const n = t.n - 1, x = clamp(s) * n, i = min(n - 1, floor(x)), k = x - i, a = t.fr[i], b = t.fr[i + 1], ang = w * TAU;
    _a.copy(a.side).lerp(b.side, k); _b.copy(a.up).lerp(b.up, k);
    to.copy(a.p).lerp(b.p, k).addScaledVector(_a, cos(ang) * (mix(a.a, b.a, k) + h)).addScaledVector(_b, sin(ang) * (mix(a.b, b.b, k) + h));
    if (out) out.copy(_a).multiplyScalar(cos(ang)).addScaledVector(_b, sin(ang)).normalize();
    return to;
  }
  // the head's frame: a point f ahead, u up, r aside of its base
  // what of it is solid (elite-solid.js): its body (or the ball it curls into), head and tail, all but the tail's thin end
  solid(S) {
    const at = (t, i, r) => { this.world(t.P[i], _p); S.at(_p.x, _p.y, _p.z, r); };
    at(this.tail, 18, 0.013); at(this.tail, 10, 0.022); at(this.tail, 2, 0.032); S.cut();
    at(this.body, 1, 0.036); at(this.body, 7, 0.05); at(this.body, 13, 0.053); at(this.body, 19, 0.048); at(this.body, 25, 0.03); at(this.skull, 8, 0.024); at(this.skull, 15, 0.013);
  }
  hp(f, u, r, to) { return to.copy(_base).addScaledVector(_hF, f).addScaledVector(_hU, u).addScaledVector(_hR, r); }

  // Draw `this.pose` and `this.feet`, dt later than the last one. Everything below only reads them.
  update(dt) {
    this.t += dt;
    const o = this.pose, t = this.t, U = this.uniforms;
    if (dt > 0 || this.past[this.head].t < t) { if (t - this.past[this.head].t > 0.008) this.head = (this.head + 1) % HIST; const p = this.past[this.head]; p.t = t; for (let q = 0; q < CH.length; q++) p[CH[q]] = o[CH[q]]; }
    U.uSick.value = this.sick; U.uLine.value = this.line; U.uHope.value = this.hope;
    // the ground under it, as a plane
    const X = this.home.x + o.x, Z = this.home.z + o.z, L = this.land;
    this.g0 = L.at(X, Z) - this.home.y; this.gx = (L.at(X + 0.06, Z) - L.at(X - 0.06, Z)) / 0.12; this.gz = (L.at(X, Z + 0.06) - L.at(X, Z - 0.06)) / 0.12;
    const A = frame(o, _F), breath = 1 + 0.025 * sin(t * (2 + 3.5 * this.fear)), sq = o.squash;
    // the body: wide, low, heavy through the middle; arched, or curled into a ball round its buds
    { const P = this.body.P, cu = smooth(0, 1, o.curl), long = 1 - 0.35 * sq;
      for (let i = 0; i < NB; i++) {
        const u = i / (NB - 1), th = PI - (u - 0.5) * PI * 1.62, Rs = 0.036;
        const ay = 0.022 * sin(PI * u) - 0.004 + 0.012 * o.hunch * sin(PI * u), az = (-0.12 + 0.24 * u) * long;
        const y = mix(ay, -cos(th) * Rs, cu), z = mix(az, sin(th) * Rs, cu);
        P[i].copy(A.at).addScaledVector(A.U, y).addScaledVector(A.F, z);
      }
      this.lay(this.body, A.R, (u) => { const w = (0.040 * Math.pow(sin(PI * clamp(0.06 + 0.9 * u)), 0.55) * (1.08 - 0.16 * u) + 0.006) * breath; _ra = w * 1.18 * (1 + 0.45 * sq); _rb = w * 0.92 * (1 - 0.4 * sq); });
    }
    const BF = this.body;
    // the head: low and tapering to a soft snout, turning ahead of the body
    const o2 = this.ago(0.06, this.o2), sh = BF.fr[NB - 1];
    _hF.copy(A.F).applyAxisAngle(A.U, o2.hyaw); _hR.copy(A.R).applyAxisAngle(A.U, o2.hyaw);
    _hF.multiplyScalar(cos(o2.hp)).addScaledVector(A.U, sin(o2.hp)).normalize(); _hU.crossVectors(_hF, _hR).normalize().negate();
    _hR.multiplyScalar(cos(o2.htilt)).addScaledVector(_hU, sin(o2.htilt)); _hU.crossVectors(_hR, _hF).normalize();
    _base.copy(sh.p).addScaledVector(sh.dir, -0.006 + 0.012 * o.reach).addScaledVector(A.U, -0.004);
    const jaw = o.jaw;
    for (let i = 0; i < NH; i++) { const u = i / (NH - 1); this.hp(0.085 * u * (1 + 0.15 * o.reach), 0.004 * sin(u * 2.4) - 0.016 * u * u * u - 0.004 * jaw * u, 0, this.skull.P[i]); }
    this.lay(this.skull, _hR, (u) => { const w = mix(0.027, 0.0098, smooth(0.28, 0.72, u)) * Math.pow(sin(PI * clamp(0.10 + 0.9 * u * 0.52 + 0.48 * smooth(0.965, 1, u))), 0.3) + 0.0035 * exp(-(((u - 0.30) / 0.09) ** 2)) + 0.0012 * exp(-(((u - 0.93) / 0.04) ** 2)); _ra = w * 1.12; _rb = w * mix(0.92, 0.62, smooth(0.3, 0.8, u)); });
    this.world(this.hp(0.06, 0, 0, _p), this.headAt); this.world(this.hp(0.09, -0.004, 0, _p), this.snout);
    // the face: brow ridges, a lip line, nostrils, a heavy chin
    for (let q = 0; q < 2; q++) {
      const s = q ? 1 : -1;
      for (let k = 0; k < 8; k++) { const u = k / 7; this.hp(0.016 + 0.030 * u, 0.0165 + 0.0035 * sin(PI * u) - 0.003 * u, s * (0.0205 - 0.004 * u), this.brows[q].P[k]); }
      this.lay(this.brows[q], _hR, (u) => { const w = 0.0034 * sin(PI * clamp(0.1 + 0.85 * u)) + 0.0008; _ra = w; _rb = w * 0.8; });
      for (let k = 0; k < 10; k++) { const u = k / 9; this.hp(0.036 + 0.048 * u, -0.006 - 0.006 * u * u - 0.004 * jaw * u, s * (0.0175 - 0.0115 * u), this.lips[q].P[k]); }
      this.lay(this.lips[q], _hR, () => { _ra = _rb = 0.0012; });
      for (let k = 0; k < 4; k++) this.hp(0.082 + 0.004 * k / 3, 0.0005 - 0.0004 * k, s * 0.0032, this.nostrils[q].P[k]);
      this.lay(this.nostrils[q], _hR, (u) => { _ra = 0.0016 * (1 - 0.3 * u); _rb = 0.0011; });
      // feelers: two long threads from the snout, tasting the air, trailing what the head did
      const F = this.feelers[q].P, long = 0.075 * mix(0.45, 1.05, o.fe);
      this.hp(0.070, 0.006, s * 0.006, F[0]);
      for (let k = 1; k < NF; k++) {
        const u = k / (NF - 1), w = this.ago(0.05 + 0.3 * u, this.q);
        _e.copy(_hF).multiplyScalar(0.9).addScaledVector(_hU, 0.45 + 0.5 * (1 - w.fe) * u - 0.15 * u * w.fe + 0.25 * sin(t * 2.4 - u * 4 + q)).addScaledVector(_hR, s * (0.45 + 0.2 * sin(t * 3.1 + u * 3 + q * 2))).normalize();
        F[k].copy(F[k - 1]).addScaledVector(_e, long / (NF - 1));
      }
      this.lay(this.feelers[q], _hR, (u) => { _ra = _rb = 0.0011 * (1 - 0.5 * u) + 0.0016 * smooth(0.9, 0.98, u); });
    }
    for (let k = 0; k < 8; k++) { const u = k / 7; this.hp(0.012 + 0.06 * u, -0.012 - 0.006 * jaw - 0.002 * sin(PI * u), 0, this.chin.P[k]); }
    this.lay(this.chin, _hR, (u) => { const w = 0.012 * sin(PI * clamp(0.15 + 0.85 * u)) ** 0.6 * (1 - 0.5 * u) + 0.002; _ra = w * 1.1; _rb = w * 0.6; });
    // legs: short and thick, elbows out; each foot stays where it was put, folds up when it curls, flails when it can't get up
    const cu = clamp(o.curl * 1.3);
    for (let i = 0; i < 4; i++) {
      const [s0, side] = HIPS[i], hip = this.on(BF, s0, side > 0 ? 0.06 : 0.44, -0.012, _a).addScaledVector(A.U, -0.012), H = _c.copy(hip), Fo = this.feet[i];
      const foot = _e.set(Fo.x, Fo.up + this.ground(Fo.x, Fo.z) - this.plane(Fo.x, Fo.z) + 0.003, Fo.z);
      if (i < 2 && o.rear) { _p.copy(H).addScaledVector(A.U, -0.045).addScaledVector(A.F, 0.03).addScaledVector(A.R, side * 0.02); foot.lerp(_p, clamp(o.rear)); }
      if (cu > 0) foot.lerp(this.on(BF, s0, side > 0 ? 0.62 : 0.88, 0.004, _p), cu);
      if (o.kick) { const kk = 0.5 + 0.5 * sin(t * 13 + i * 1.9); _p.copy(H).addScaledVector(A.U, -0.05 - 0.015 * kk).addScaledVector(A.R, side * 0.02 * kk).addScaledVector(A.F, 0.015 * sin(t * 9 + i)); foot.lerp(_p, clamp(o.kick)); }
      const l1 = 0.046, l2 = 0.050; _d.subVectors(foot, H); const D = min(_d.length(), (l1 + l2) * 0.995); _d.normalize();
      const a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), hgt = sqrt(max(0, l1 * l1 - a * a));
      _n.copy(A.R).multiplyScalar(side * 0.8).addScaledVector(A.U, 0.6); _n.addScaledVector(_d, -_n.dot(_d)).normalize();   // the elbow bends out and up
      const knee = _s.copy(H).addScaledVector(_d, a).addScaledVector(_n, hgt), end = _b.copy(H).addScaledVector(_d, D), P = this.legs[i].P;
      for (let k = 0; k < 12; k++) { const q = k / 11; if (q < 0.5) P[k].copy(H).lerp(knee, q * 2); else P[k].copy(knee).lerp(end, q * 2 - 1); }
      const lg = this.legLeaf ||= HIPS.map(() => ({ hip: V(), knee: V(), end: V(), out: V(), across: V() })), g = lg[i];   // (its two leaves, below)
      g.hip.copy(H); g.knee.copy(knee); g.end.copy(end); g.out.copy(_n); g.across.subVectors(knee, H).cross(_n).normalize();
      this.lay(this.legs[i], A.R, (q) => { _ra = _rb = 0.016 * Math.pow(1 - clamp(q / 0.55), 1.1) + 0.0085 - 0.002 * q + 0.0022 * exp(-(((q - 0.5) / 0.07) ** 2)) + 0.003 * smooth(0.82, 1, q); });
      // four long curved digging claws, splayed when it plants, curled when its foot is up
      const lift = clamp(Fo.up / 0.02 + cu + o.kick), Y = o.yaw + side * 0.15 + (i < 2 ? 0 : side * 0.2);
      for (let q = 0; q < 4; q++) {
        const ang = Y + (q - 1.5) * 0.38, ox = sin(ang), oz = cos(ang), long = q === 1 || q === 2 ? 0.020 : 0.015, C = this.claws[i * 4 + q].P;
        for (let k = 0; k < 6; k++) { const e = k / 5; C[k].copy(end); C[k].x += ox * long * e; C[k].z += oz * long * e; C[k].addScaledVector(A.U, 0.002 * sin(PI * e * 0.8) - 0.006 * e * e - 0.006 * e * lift); }
        this.lay(this.claws[i * 4 + q], A.R, (e) => { const w = 0.0040 * Math.pow(1 - e, 0.8) + 0.0004; _ra = w; _rb = w * 0.75; });
      }
    }
    // the tail: heavy and long, each piece following where the body was a moment ago
    { const P = this.tail.P, B0 = BF.fr[0], tl = 0.17, lag = o.tlag;
      P[0].copy(B0.p).addScaledVector(B0.dir, 0.004);
      for (let k = 1; k < NT; k++) {
        const u = k / (NT - 1), q = this.ago((0.04 + 0.30 * u) * lag, this.q), Q = frame(q, _Q);
        const sw = q.ty * (0.4 + 0.9 * u), lf = q.tl * u - 0.30 + 0.30 * smooth(0, 0.3, u) * (1 - q.curl), cr = q.tc * u * 2.2 + q.curl * 3.6 * u;
        _e.copy(Q.F).negate().applyAxisAngle(Q.U, sw); _e.multiplyScalar(cos(lf)).addScaledVector(Q.U, sin(lf));
        _n.crossVectors(_e, Q.U).normalize(); _e.applyAxisAngle(_n, -cr).addScaledVector(Q.R, 0.10 * u * sin(t * 1.7 - u * 3)).normalize();
        P[k].copy(P[k - 1]).addScaledVector(_e, tl / (NT - 1));
        if (q.curl < 0.5) { const floor0 = this.ground(P[k].x, P[k].z) - this.plane(P[k].x, P[k].z) + 0.008; if (P[k].y < floor0) P[k].y = floor0; }
      }
      this.lay(this.tail, _a.copy(A.R).negate(), (u) => { const w = 0.030 * Math.pow(1 - u, 1.25) + 0.0028; _ra = w * 1.1; _rb = w * 0.85; });
      this.world(P[NT - 1], this.tip);
    }
    this.leavesOn(o, A, t);
    this.lightsOn(o, A, t);
    this.world(this.on(BF, 0.55, 0.25, 0, _p), this.chest); this.world(this.on(BF, 0.5, 0.25, 0.03, _p), this.backAt);
    for (const m of [this.skin, this.leaves]) { const g = m.geometry; g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; this.world(A.at, g.boundingSphere.center); }
    // its lights are culled with it too: round it, out to its planted boughs, or out to the jelly while its Glimmers are loose
    const loose = this.motes.some((m) => m.on) ? 3 : 0.8; for (const m of [this.lights, this.shells]) { this.world(A.at, m.boundingSphere.center); m.boundingSphere.radius = loose; }
  }

  // ---- the leaves
  sheet(get) {   // one leaf: get(a along it 0..1, c across it -1..1, to) puts a point of its own
    const pos = this.leaves.geometry.attributes.position.array, from = this.leafAt;
    for (let i = 0; i <= AL; i++) for (let j = 0; j <= AC; j++) { get(i / AL, j / AC * 2 - 1, _p); this.write(pos, (from + i * (AC + 1) + j) * 3, _p); }
    // its normals, from its neighbours
    const nrm = this.leaves.geometry.attributes.normal.array;
    for (let i = 0; i <= AL; i++) for (let j = 0; j <= AC; j++) {
      const k = (q, r) => (from + q * (AC + 1) + r) * 3, a0 = k(max(0, i - 1), j), a1 = k(min(AL, i + 1), j), b0 = k(i, max(0, j - 1)), b1 = k(i, min(AC, j + 1));
      _a.set(pos[a1] - pos[a0], pos[a1 + 1] - pos[a0 + 1], pos[a1 + 2] - pos[a0 + 2]); _b.set(pos[b1] - pos[b0], pos[b1 + 1] - pos[b0 + 1], pos[b1 + 2] - pos[b0 + 2]);
      _n.crossVectors(_b, _a); const o = k(i, j);
      if (_n.lengthSq() < 1e-16) { const q = k(max(0, i - 1), j); _n.set(nrm[q], nrm[q + 1], nrm[q + 2]); } else _n.normalize();   // (its tip closes to a point: the row before says which way it faces)
      nrm[o] = _n.x; nrm[o + 1] = _n.y; nrm[o + 2] = _n.z;
    }
    this.leafAt += LV;
  }
  leavesOn(o, A, t) {
    this.leafAt = 0; const BF = this.body, raise = o.raise, rattle = o.rattle * 0.5 * (1 + sin(t * 38)), hw = 0.054;
    // the back: nine rows staggered like a pine cone; each lifts from its root when it bristles
    for (let r = 0; r < ROWS; r++) for (let q = 0; q < PER; q++) {
      const f = r / (ROWS - 1), s0 = 0.16 + 0.80 * f, s1 = s0 - 0.19, w0 = 0.25 + ((q - (PER - 1) / 2) + (r % 2 ? 0.25 : 0)) * 0.084 * (0.8 + 0.25 * sin(PI * f)), rz = raise * (0.6 + 0.4 * sin(PI * f)) + rattle * ((r + q) % 2 ? 1 : -0.6), half0 = hw * (0.85 + 0.3 * sin(PI * f));
      this.sheet((a, c, to) => { const half = half0 * Math.pow(sin(PI * clamp(0.16 + 0.84 * a)), 0.55); this.on(BF, mix(s0, s1, a), w0 + c * half, 0.002 + 0.006 * a + 0.002 * (1 - c * c) + 0.0006 * r, to, _u); return to.addScaledVector(_u, rz * 0.028 * a * a + 0.0028 * (1 - abs(c)) * sin(PI * min(1, a * 1.1))); });
    }
    // the crest over its head
    for (let q = 0; q < HOOD; q++) { const c0 = (q - 1) * 0.55; this.sheet((a, c, to) => { const r = 0.042 * a - 0.01 * abs(c0) * a, w = c0 + c * 0.42 * Math.pow(sin(PI * clamp(0.16 + 0.84 * a)), 0.55); return this.hp(0.034 - r, 0.020 * cos(w * 1.2) + 0.004 + 0.010 * a + 0.016 * raise * a * a, sin(w * 1.2) * 0.026, to); }); }
    // small ones down the tail, three a row, then its leaf
    const T = this.tail, onT = (s, w, h, to) => this.on(T, s, w, h, to);
    for (let p = 0; p < TAILS; p++) { const r = floor(p / 3), s0 = 0.20 + r * 0.125, side = (p % 3) - 1; this.sheet((a, c, to) => onT(s0 - 0.18 * a, 0.25 + side * 0.105 + (r % 2 ? 0.05 : 0) + c * 0.075 * Math.pow(sin(PI * clamp(0.16 + 0.84 * a)), 0.55), 0.002 + 0.005 * a + raise * 0.012 * a * a, to)); }
    { const e = T.fr[NT - 1]; this.sheet((a, c, to) => to.copy(e.p).addScaledVector(e.dir, -0.010 + 0.075 * a).addScaledVector(e.side, c * 0.034 * sin(PI * clamp(0.1 + 0.9 * a)) ** 0.7).addScaledVector(e.up, 0.004 * c * c + 0.006 * sin(PI * a))); }
    for (const g of this.legLeaf) for (const k of [0.05, 0.42]) this.sheet((a, c, to) => { const w = 0.009 * Math.pow(sin(PI * clamp(0.16 + 0.84 * a)), 0.55); _e.copy(g.knee); if (k > 0.1) _e.lerp(g.end, 0.35); return to.copy(g.hip).lerp(_e, k + 0.62 * a).addScaledVector(g.out, 0.010 + 0.004 * a - 0.003 * c * c).addScaledVector(g.across, c * w); });
    // round its face, like a hood of small leaves
    for (let q = 0; q < 4; q++) {
      const s = q % 2 ? 1 : -1, low = q > 1, w0 = low ? 0.007 : 0.009;
      this.sheet((a, c, to) => { this.hp(mix(0.010, -0.022, a), mix(low ? -0.002 : 0.008, low ? -0.010 : 0.016, a), s * mix(0.021, low ? 0.034 : 0.031, a), to); const w = w0 * Math.pow(sin(PI * clamp(0.16 + 0.84 * a)), 0.55); return to.addScaledVector(_hU, c * w).addScaledVector(_hR, s * (0.004 * a + raise * 0.008 * a * a - 0.002 * c * c)); });
    }
    // the boughs it has planted: two leaves cupping a bud (in the world, so they are put back into its own frame)
    for (const pl of this.plants) for (const side of [-1, 1]) {
      if (!pl.on) { this.sheet((a, c, to) => to.set(0, -1, 0)); continue; }
      const k = pl.k, x0 = pl.x - this.home.x, z0 = pl.z - this.home.z, y0 = this.ground(x0, z0) - this.plane(x0, z0), ya = pl.yaw + side * 1.2, dx = sin(ya), dz = cos(ya);
      this.sheet((a, c, to) => { const l = 0.05 * k, w = 0.014 * k * Math.pow(sin(PI * clamp(0.16 + 0.84 * a)), 0.55); return to.set(x0 + dx * l * a * 0.8 + dz * c * w, y0 + 0.004 + l * (0.55 * a - 0.35 * a * a) + 0.004 * c * c, z0 + dz * l * a * 0.8 - dx * c * w); });
    }
  }

  // ---- buds, eyes, Glimmers
  put(mesh, i, p, sx, sy, sz, color) { _m.makeScale(sx, sy, sz).setPosition(p); mesh.setMatrixAt(i, _m); mesh.setColorAt(i, color); }
  lightsOn(o, A, t) {
    const C = this.colors, BF = this.body, sick = this.sick * (this.line < 0 ? 1 : smooth(0.95, 0.7, this.line)), L = this.lights, S = this.shells;
    // the buds: in the gaps between the back leaves; they lean toward the jelly, and are pulled in when it bristles
    _J.copy(this.jelly).sub(this.home);
    for (let i = 0; i < BUDS; i++) {
      const f = (i + 0.5) / BUDS, opened = this.open === i ? clamp(this.openK) : 0;
      this.on(BF, 0.10 + 0.80 * f, 0.25 + (i % 2 ? 0.07 : -0.07), 0.017 - 0.012 * clamp(o.raise - 0.3) * (1 - opened), _p);
      if (o.lean) { _d.copy(_J); _d.y -= this.plane(_J.x, _J.z); _d.sub(_p); _d.y = 0.3 * _d.length(); _p.addScaledVector(_d.normalize(), 0.014 * o.lean); }
      const r = (0.0085 + 0.002 * sin(t * 2 + i) * (1 - sick)) * mix(0.7, 1.15, 1 - sick) * o.bud * (1 + 1.3 * opened), glow = (0.55 + 0.45 * sin(t * 1.5 + i * 0.8)) * (0.5 + 0.8 * o.lean) * (1 - opened * 0.7);
      _col.copy(C.bud).lerp(C.sick, sick).multiplyScalar(mix(0.35, 1.4, glow) * (sick > 0.5 ? 0.8 : 2.0));
      this.world(_p, _e);
      this.put(S, i, _e, r, r * 1.15, r, _col);
      _col2.copy(opened > 0.05 ? C.open : _col).multiplyScalar(0.9 + opened * 4);
      this.put(L, i, _e, r * 0.5, r * 0.62, r * 0.5, _col2);
    }
    // its eyes: a wet dark bead in an amber ring, a glint, and lids
    const e = max(0.05, o.eye);
    _col.copy(C.eye).lerp(C.eyeSick, sick).multiplyScalar(0.45 + 0.3 * this.hope + 0.3 * this.fear);
    for (let q = 0; q < 2; q++) {
      const s = q ? 1 : -1; this.world(this.hp(0.030, 0.0105, s * 0.0215, _p), _e);
      _a.copy(_hR).multiplyScalar(s); _b.crossVectors(_a, _hU);
      const at = (i, o, u, x, y, z, c) => { _s.copy(_e).addScaledVector(_a, o).addScaledVector(_hU, u).addScaledVector(_hF, u * 0.6); _m.elements[0] = _a.x * x; _m.elements[1] = _a.y * x; _m.elements[2] = _a.z * x; _m.elements[4] = _hU.x * y; _m.elements[5] = _hU.y * y; _m.elements[6] = _hU.z * y; _m.elements[8] = _b.x * z; _m.elements[9] = _b.y * z; _m.elements[10] = _b.z * z; _m.setPosition(_s); L.setMatrixAt(i, _m); L.setColorAt(i, c); };
      at(BUDS + q * 3, 0, 0, 0.0036, 0.0068 * e, 0.0072, _col);                                  // the amber ring
      at(BUDS + q * 3 + 1, 0.0012, 0, 0.0034, 0.0050 * e, 0.0052, _col2.setRGB(0.015, 0.025, 0.035));   // the dark bead in it
      at(BUDS + q * 3 + 2, 0.0040, 0.0022, e > 0.3 ? 0.0012 : 0, 0.0012, 0.0012, _col2.setRGB(1.6, 1.6, 1.6));   // its glint
    }
    // Glimmers on their way, and the buds of planted boughs
    for (let i = 0; i < MOTES; i++) { const m = this.motes[i]; _e.set(m.x, m.y, m.z); const r = m.on ? 0.0032 : 0; this.put(L, BUDS + 6 + i, _e, r, r, r, _col.copy(C.mote).multiplyScalar(2.2)); }
    for (let i = 0; i < PLANTS; i++) { const p = this.plants[i], r = p.on ? 0.009 * p.k : 0; _e.set(p.x, this.land.at(p.x, p.z) + 0.03 * p.k, p.z); this.put(L, BUDS + 6 + MOTES + i, _e, r, r * 1.2, r, _col.copy(p.sick ? C.sick : C.bud).multiplyScalar(1.8 + 0.4 * sin(t * 2 + i))); }
    for (const m of [L, S]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
}
