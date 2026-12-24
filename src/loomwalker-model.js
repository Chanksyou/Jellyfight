// The Loomwalker's body: the jungle's third Elite of its own (its fight is src/loomwalker.js, its numbers content/elites.kdl).
//
// A harvestman ("daddy longlegs") the size of a cat: one small oval body slung between eight hair-thin legs whose knees
// ride high above it. Legs I, III and IV walk; legs II, the longest, are its feelers and tap the ground ahead. Its body
// is granular chitin with plates across its back, a dark eye turret on top with two eyes and a crown of spines, fangs and
// spined palps under its front, and a spinneret behind. It keeps the Weave's threads that lie across its high ground.
//
// Every part is a tube laid along a curve, worked out here each frame into one mesh (the jungle's own lighting; the
// granules, plates and leg rings are bumps in the fragment shader). Its eyes and the spinneret's bead are one instanced
// mesh, and the threads on the ground (and the one it climbs) are one more mesh: three draws, nothing allocated per frame.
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
export const THREADS = 5;                                             // on the ground of its high ground; one more is the line it climbs

// ------------------------------------------------------------------ shaders
// chitin: granular and glossy, a dark saddle down its back, pale underneath, plates across its rear with life in the
// grooves; the legs dark with pale knee and ankle bands and a ringed foot; bumps from a height, bent into the normal
const CHITIN = `${FHEAD}
uniform vec3 uShell, uSaddle, uPale, uJoint;
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n;
  vec2 q = vUv2; float kind = vFx.z;
  float leg = 1.0 - step(1.5, kind), bod = step(1.5, kind) * (1.0 - step(2.5, kind)), head = step(2.5, kind);
  float joint = leg * kind, s = sickHere();
  float g1 = texture2D(uNoise, q * vec2(0.9, 1.2)).g, g2 = texture2D(uNoise, q * vec2(4.1, 5.7)).b, g3 = texture2D(uNoise, q * vec2(0.37, 0.45)).r;
  vec2 gp = q * mix(vec2(18.0, 20.0), vec2(4.0, 46.0), leg);
  vec2 cell = fract(gp) - 0.5 + 0.35 * (texture2D(uNoise, floor(gp) * 0.071).rg - 0.5);
  float aa = clamp(1.6 - length(fwidth(gp)) * 2.2, 0.0, 1.0), gran = smoothstep(0.45, 0.0, length(cell)) * aa;
  float seg = fract(q.y * 9.0 + 0.3), groove = bod * step(q.y, 0.62) * step(0.04, q.y) * smoothstep(0.09, 0.0, min(seg, 1.0 - seg));
  float brk = bod * smoothstep(0.022, 0.0, abs(q.y - 0.6));
  float top = abs(q.x - 0.25), spine = bod * smoothstep(0.025, 0.0, top) * step(q.y, 0.58), shield = bod * smoothstep(0.58, 0.64, q.y);
  float saddle = bod * smoothstep(0.16, 0.08, top - 0.05 * sin(3.14159 * q.y)) * smoothstep(0.03, 0.2, q.y) * (1.0 - 0.65 * step(0.6, q.y));
  float under = bod * smoothstep(0.2, 0.05, abs(q.x - 0.75));
  float ring = leg * step(0.66, q.y) * smoothstep(0.25, 0.45, abs(fract(q.y * 60.0) - 0.5)) * clamp(1.6 - fwidth(q.y * 60.0) * 2.2, 0.0, 1.0);
  float h = gran * mix(0.7, 0.35, leg) - groove * 1.3 - brk * 2.0 - spine * 0.4 - ring * 0.5 + 0.4 * g2;
  vec3 dx = dFdx(-vV), dy = dFdy(-vV); float hx = dFdx(h), hy = dFdy(h);
  vec3 r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1);
  n = normalize(abs(det) * n - sign(det) * (hx * r1 + hy * r2) * 0.0006);
  vec3 shell = mix(uShell * 0.8, uShell * 1.3, g3) * (0.75 + 0.5 * g2);
  shell = mix(shell, uSaddle * (0.8 + 0.4 * g2), saddle);
  shell = mix(shell, uPale * (0.7 + 0.45 * g2), under) * (1.0 + 0.45 * shield);
  vec3 limb = mix(uShell * 0.55, uShell * 0.9, g3) * (0.8 + 0.4 * g2) * (1.0 - 0.3 * smoothstep(0.0, 0.3, q.y) * (1.0 - step(0.33, q.y)));
  vec3 base = mix(mix(shell, uSaddle * (0.7 + 0.5 * g2), head), limb, leg);
  base = mix(base, uJoint * (0.75 + 0.35 * g2), smoothstep(0.5, 0.9, joint) * 0.85);
  base *= (0.9 + 0.18 * gran) * (1.0 - 0.55 * groove) * (1.0 - 0.7 * brk) * (1.0 - 0.25 * ring);
  float hair = leg * smoothstep(0.75, 1.0, texture2D(uNoise, vec2(q.x * 3.0, q.y * 60.0)).g);
  base = mix(base, uSaddle, hair * 0.35);
  vec3 col = mix(base, vec3(dot(base, vec3(0.33))) * vec3(0.55, 0.42, 0.44), s * 0.6) * vL;
  col += base * uMoon * 0.35 * max(0.0, dot(n, uMoonDir));
  float ndv = abs(dot(n, v)), rim = pow(1.0 - ndv, 2.8);
  col += uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 28.0) * (0.4 - 0.25 * leg);
  vec3 film = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + rim * 1.3 + g1 * 0.4));
  col += film * rim * 0.12 * (1.0 - leg * 0.6) * (vL + 0.04);
  float beat = 0.65 + 0.35 * sin(uT * 1.6 - q.y * 5.0);
  col += (1.0 - s) * uPulse * ((groove + brk) * 0.6 * beat + spine * 0.25 + vFx.x + rim * 0.08) * (0.5 + 0.6 * uHope);
  float crack = smoothstep(0.035, 0.0, abs(texture2D(uNoise, q * vec2(0.45, 0.6) + 0.3).g - 0.5)) * smoothstep(0.35, 0.6, g3 + 0.1);
  col += s * uRot * (groove * 0.3 * beat + crack * 0.35 * (1.0 - leg * 0.7) * (0.75 + 0.35 * sin(uT * 4.0 + q.y * 5.0)) + vFx.x * 0.5 + smoothstep(0.5, 0.9, joint) * 0.12);
  col += edgeOf() * (uPulse + 0.25) * 0.8;
${TAIL}`;

// ------------------------------------------------------------------ the parts
const NB = 24, BS = 16, LN = 32, LS = 6, NTP = 44, TS = 4;           // body rings and sides; leg points and sides; thread points and sides
const KNEE = 10, ANKLE = 20;                                          // a leg's points: hip..knee, knee..ankle, ankle..tip
const _F = { F: V(), R: V(), U: V(), f: V(), r: V(), at: V() };
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _p = V(), _s = V(), _u = V(), _n = V(), _last = V(), _hF = V(), _hR = V(), _hU = V(), _ax = V(), _r0 = V(), _r1 = V(), _base = V(), _m = new THREE.Matrix4(), _col = new THREE.Color(), _col2 = new THREE.Color();
let _ra = 0, _rb = 0;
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
const bump = (u, c, w) => Math.exp(-(((u - c) / w) ** 2));

export class LoomwalkerModel {
  // jungle: its uniforms and land; home: the ground it was put on. Add `holder` to the scene
  constructor(jungle, home) {
    this.home = home.clone(); this.land = jungle.land; this.t = 0;
    this.pose = { ...REST };
    this.feet = LEGS.map((L) => ({ x: L.at[0], z: L.at[1], up: 0, curl: 0 }));   // each tip, from its spot: (x, z), how high, how curled under
    this.jelly = V(); this.sick = 1; this.line = -1; this.hope = 0;
    this.g0 = 0; this.gx = 0; this.gz = 0;
    const c = (n, d) => ({ value: lit(n, d) });
    this.uniforms = { ...jungle.uniforms, uGround: { value: home.y }, uSick: { value: 1 }, uLine: { value: -1 }, uHope: { value: 0 }, uFlash: { value: 0 },
      uRot: c('loomwalker-sick', '#ff2a10'), uShell: c('loomwalker-shell', '#4a3a30'), uSaddle: c('loomwalker-saddle', '#1a1416'), uPale: c('loomwalker-pale', '#8c8070'), uJoint: c('loomwalker-joint', '#b9ad92') };
    this.holder = new THREE.Group(); this.holder.name = 'loomwalker';
    // the tubes, all in one mesh. fx(u along, w round) -> [light of its own, how high up its life runs, kind: a leg's joint 0..1, 2 body, 3 head]
    this.tubes = []; let count = 0; const ix = [], fxs = [];
    const add = (t, fx) => { t.from = count; this.tubes.push(t); fxs.push(fx); for (let i = 0; i < t.n - 1; i++) for (let j = 0; j < t.sides; j++) { const k = count + i * (t.sides + 1) + j; ix.push(k, k + 1, k + t.sides + 1, k + 1, k + t.sides + 2, k + t.sides + 1); } count += t.n * (t.sides + 1); return t; };
    this.body = add(tube(NB, BS, true), () => [0, 0.8, 2]);
    this.turret = add(tube(8, 10), () => [0, 0.9, 3]);
    this.crown = Array.from({ length: 6 }, () => add(tube(4, 4), () => [0, 0.9, 3]));
    this.tubercles = Array.from({ length: 6 }, () => add(tube(4, 5), () => [0, 0.85, 3]));
    this.coxae = LEGS.map(() => add(tube(5, 6), (u) => [0, 0.7, 0.7 + 0.2 * bump(u, 1, 0.2)]));
    this.chels = [0, 1].map(() => add(tube(7, 6), () => [0, 0.9, 3]));
    this.palps = [0, 1].map(() => add(tube(14, 6), (u) => [0, 0.9, max(bump(u, 0.45, 0.06), bump(u, 0.75, 0.05)) * 0.9]));
    this.palpSpines = Array.from({ length: 8 }, () => add(tube(3, 4), () => [0, 0.9, 0.9]));
    this.spinneret = add(tube(6, 6), (u) => [0.4 * u * u, 0.8, 3]);
    this.legs = LEGS.map(() => add(tube(LN, LS, true), (u) => [0, 0.6 - 0.55 * u, max(bump(u, 0, 0.04), bump(u, KNEE / (LN - 1), 0.035), bump(u, ANKLE / (LN - 1), 0.03))]));
    this.skin = this.mesh(count, ix, 'loomwalker body');
    { const fx = this.skin.geometry.attributes.aFx, uv = this.skin.geometry.attributes.aUv;
      this.tubes.forEach((t, q) => { const leg = this.legs.includes(t), cox = this.coxae.includes(t); for (let i = 0; i < t.n; i++) for (let j = 0; j <= t.sides; j++) { const k = t.from + i * (t.sides + 1) + j, w = j / t.sides, u = i / (t.n - 1); fx.setXYZ(k, ...fxs[q](u, w)); uv.setXY(k, t === this.body ? w : (1 - abs(w * 2 - 1)) + q * 0.37, t === this.body || leg ? u : cox ? u * 0.5 : u * 0.8 + q * 0.21); } }); }
    // its eyes (a dark lens in a faint ring, and a glint) and the spinneret's bead
    this.lights = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), new THREE.MeshBasicMaterial({ color: 0xffffff }), 7);
    { const m = this.lights; m.name = 'loomwalker lights'; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.setColorAt(0, _col.set(0)); this.holder.add(m); }
    const C = (n, d) => new THREE.Color(LOOK.color(n, d));
    this.colors = { eye: C('loomwalker-eye', '#8ff8e6'), eyeSick: C('loomwalker-eye-sick', '#c0200f'), well: C('loomwalker-thread', '#8ff8e6'), sickThread: C('loomwalker-thread-sick', '#a8241c'), hot: new THREE.Color(LOOK.color('hostile-loomwalker', '#ff4d6d')) };
    // the threads: THREADS on its ground and one it climbs, each a thin tube coloured per point
    this.threads = Array.from({ length: THREADS + 1 }, () => ({ on: false, ax: 0, az: 0, bx: 0, bz: 0, well: 0, hot: 0, hook: -1, hookS: 0.5, lift: 0, ring: 0, ringT: 0, top: V(), bead: false }));
    { const g = new THREE.BufferGeometry(), n = (THREADS + 1) * NTP * (TS + 1), tix = [];
      for (let p = 0; p <= THREADS; p++) for (let i = 0; i < NTP - 1; i++) for (let j = 0; j < TS; j++) { const k = (p * NTP + i) * (TS + 1) + j; tix.push(k, k + 1, k + TS + 1, k + 1, k + TS + 2, k + TS + 1); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(tix);
      g.boundingSphere = new THREE.Sphere(V(), 2);
      const m = this.lines = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true })); m.name = 'loomwalker threads'; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; this.holder.add(m); }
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
  reset() { for (const th of this.threads) Object.assign(th, { hot: 0, hook: -1, lift: 0, ring: 0, well: 0 }); this.threads[THREADS].on = false; this.update(0); }

  // Five threads across its high ground, each passing close by its spot at its own angle, from edge to edge (where the ground falls away)
  layThreads() {
    const at = (x, z) => this.land.at(this.home.x + x, this.home.z + z) - this.home.y;
    for (let i = 0; i < THREADS; i++) {
      const a = i * PI / THREADS + 0.3, off = (i % 2 ? 1 : -1) * (0.04 + 0.05 * (i % 3)), dx = sin(a), dz = cos(a), ox = cos(a) * off, oz = -sin(a) * off;
      const end = (s) => { let d = 0.2; while (d < 1.1 && abs(at(ox + dx * d * s, oz + dz * d * s)) < 0.05) d += 0.02; return d - 0.04; };
      const a0 = end(-1), b0 = end(1);
      Object.assign(this.threads[i], { on: true, ax: ox - dx * a0, az: oz - dz * a0, bx: ox + dx * b0, bz: oz + dz * b0 });
    }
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
  // a point on a kept tube: s along it, w round it (0.25 the top), h off its skin; and which way is out there
  on(t, s, w, h, to, out) {
    const n = t.n - 1, x = clamp(s) * n, i = min(n - 1, floor(x)), k = x - i, a = t.fr[i], b = t.fr[i + 1], ang = w * TAU;
    _a.copy(a.side).lerp(b.side, k); _b.copy(a.up).lerp(b.up, k);
    to.copy(a.p).lerp(b.p, k).addScaledVector(_a, cos(ang) * (mix(a.a, b.a, k) + h)).addScaledVector(_b, sin(ang) * (mix(a.b, b.b, k) + h));
    if (out) out.copy(_a).multiplyScalar(cos(ang)).addScaledVector(_b, sin(ang)).normalize();
    return to;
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
    const A = frame(o, _F), breath = 1 + 0.03 * sin(t * 2.3) + 0.08 * o.puff;
    // the body: a round ringed rear, able to lift, then a waist and the flatter front shield with a blunt brow
    { const P = this.body.P;
      for (let i = 0; i < NB; i++) { const u = i / (NB - 1), z = mix(-0.092, 0.062, u), y = 0.006 * sin(PI * u) + o.abd * 0.04 * (1 - u) ** 2; P[i].copy(A.at).addScaledVector(A.U, y).addScaledVector(A.F, z); }
      this.lay(this.body, A.R, (u) => { const f = smooth(BREAK - 0.04, BREAK + 0.04, u), w = (0.056 * Math.pow(sin(PI * clamp(0.025 + 0.95 * u)), mix(0.55, 0.36, f)) * (1.1 - 0.25 * u) * (1 - 0.1 * bump(u, BREAK, 0.025) + 0.04 * bump(u, BREAK + 0.04, 0.02)) + 0.002) * breath; _ra = w; _rb = w * (0.72 - 0.08 * u - 0.12 * f); });
    }
    const BF = this.body;
    // its front: the eye turret, fangs and palps turn and nod a little with it
    _hF.copy(A.F).applyAxisAngle(A.U, o.hyaw); _hR.copy(A.R).applyAxisAngle(A.U, o.hyaw);
    _hF.multiplyScalar(cos(o.hp)).addScaledVector(A.U, sin(o.hp)).normalize(); _hU.crossVectors(_hF, _hR).normalize();
    this.on(BF, 0.955, 0.75, -0.002, _base);                                                                 // under the brow, on its middle
    // the eye turret: grown up out of the front shield, leaning a little forward, two eyes looking ahead and out, a crown of little spines
    { const b = this.on(BF, 0.84, 0.25, -0.006, _c), P = this.turret.P, ax = _ax.copy(A.U).addScaledVector(A.F, 0.22);
      const rad = (u) => (0.0086 + 0.009 * (1 - smooth(0, 0.45, u)) ** 2) * (u > 0.72 ? sqrt(max(0, 1 - ((u - 0.72) / 0.28) ** 2)) : 1) + 0.0008;
      for (let k = 0; k < 8; k++) P[k].copy(b).addScaledVector(ax, 0.028 * k / 7);
      this.lay(this.turret, A.R, (u) => { const w = rad(u); _ra = w; _rb = w * 0.9; });
      for (let q = 0; q < 6; q++) { const s = q % 2 ? 1 : -1, f = floor(q / 2) / 2 - 0.5; _p.copy(b).addScaledVector(ax, 0.025).addScaledVector(A.F, 0.006 * f).addScaledVector(A.R, s * 0.0032); _d.copy(A.U).addScaledVector(A.R, s * 0.5).addScaledVector(A.F, 0.3).normalize(); this.spike(this.crown[q], _p, _d, 0.006, 0.0013, A.R); }
      this.world(_e.copy(b).addScaledVector(ax, 0.018), this.headAt);
      this.eyes = this.eyes || [V(), V()]; this.eyeDir = this.eyeDir || [V(), V()];
      for (let q = 0; q < 2; q++) { const d = this.eyeDir[q].copy(A.R).multiplyScalar(q ? 0.8 : -0.8).addScaledVector(A.F, 0.6).normalize(); this.eyes[q].copy(b).addScaledVector(ax, 0.028 * 0.6).addScaledVector(d, rad(0.6) * 0.72); }
    }
    // a neat row of little spines along the rear's first plate, just behind the front shield
    for (let q = 0; q < 6; q++) { const s = q % 2 ? 1 : -1, k = floor(q / 2), p = this.on(BF, BREAK - 0.012, 0.25 - s * (0.035 + 0.05 * k), -0.0015, _p, _d); _d.addScaledVector(A.F, -0.35).normalize(); this.spike(this.tubercles[q], p, _d, 0.0072 - 0.0012 * k, 0.0015, A.R); }
    // fangs: two small pincers under the front, opening when it bites
    for (let q = 0; q < 2; q++) {
      const s = q ? 1 : -1, P = this.chels[q].P, op = o.chel;
      for (let k = 0; k < 7; k++) { const u = k / 6; this.hp(0.004 + 0.022 * u - 0.006 * u * u, -0.004 - 0.016 * u + 0.008 * u * u * u * (1 - op), s * (0.006 + 0.006 * op * u - 0.004 * u * u * (1 - op)), P[k]); }
      this.lay(this.chels[q], _hR, (u) => { const w = 0.0048 * (1 - 0.8 * u) + 0.0007 + 0.0012 * bump(u, 0.45, 0.1); _ra = w; _rb = w; });
    }
    // palps: folded up under the front, cocked out to the sides, or struck down ahead
    { const pk = o.palp;
      for (let q = 0; q < 2; q++) {
        const s = q ? 1 : -1, P = this.palps[q].P;
        const pick = (fold, cock, strike, to) => { const a = pk <= 1 ? fold : cock, b = pk <= 1 ? cock : strike, k = pk <= 1 ? pk : clamp(pk - 1); return to.set(mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)); };
        const m1 = pick([0.004, -0.022, 0.024], [0.014, 0.010, 0.018], [0.010, -0.018, 0.050], _a), m2 = pick([0.000, 0.014, 0.018], [0.008, 0.026, 0.030], [-0.004, -0.024, 0.052], _b);
        const root = this.hp(0.008, -0.006, s * 0.012, _c);
        this.hp(m1.z, m1.y, s * (0.012 + m1.x), _d); this.hp(m1.z + m2.z, m1.y + m2.y, s * (0.012 + m1.x + m2.x), _e);
        for (let k = 0; k < 14; k++) { const u = k / 13; if (u < 0.5) P[k].copy(root).lerp(_d, u * 2); else P[k].copy(_d).lerp(_e, u * 2 - 1); }
        this.lay(this.palps[q], _hR, (u) => { const w = 0.0034 * (1 - 0.35 * u) + 0.001 + 0.0012 * bump(u, 0.5, 0.06) + 0.0015 * bump(u, 0.82, 0.12); _ra = w; _rb = w; });
        for (let k = 0; k < 4; k++) { const f = this.palps[q].P[9 + k], g = this.palps[q].P[8 + k]; _n.subVectors(f, g).normalize(); _u.copy(_hU).negate().addScaledVector(_n, 0.7).addScaledVector(_hR, s * 0.4).normalize(); this.spike(this.palpSpines[q * 4 + k], f, _u, 0.006, 0.0009, _hR); }
      }
      this.world(this.hp(0.03, -0.012, 0, _p), this.mouth);
    }
    // the spinneret: a short nozzle under its rear
    { const r = this.on(BF, 0.04, 0.75, -0.006, _c), P = this.spinneret.P; for (let k = 0; k < 6; k++) P[k].copy(r).addScaledVector(A.F, -0.008 * k / 5).addScaledVector(A.U, -0.004 * k / 5); this.lay(this.spinneret, A.R, (u) => { const w = 0.0042 * (1 - 0.5 * u) + 0.0008; _ra = _rb = w; }); this.world(P[5], this.rear); }
    // the legs: from under the body, each knee thrown high above it, a long ringed foot curving down to its tip
    for (let i = 0; i < 8; i++) {
      const Lg = LEGS[i], Fo = this.feet[i], P = this.legs[i].P;
      // its hip segment: from under the middle of the shield out past its lower edge, where the leg proper begins
      { const C = this.coxae[i].P, r0 = this.on(BF, mix(Lg.hip, 0.7, 0.4), 0.75 + Lg.side * 0.05, -0.004, _r0), r1 = this.on(BF, Lg.hip, Lg.side > 0 ? 0.97 : 0.53, 0.003, _r1);
        for (let k = 0; k < 5; k++) { const u = k / 4; C[k].copy(r0).lerp(r1, u).addScaledVector(A.U, -0.004 * sin(PI * u)); }
        this.lay(this.coxae[i], A.F, (u) => { _ra = _rb = 0.0062 * (1 - 0.25 * u) + 0.0012 * bump(u, 1, 0.2); }); }
      const hip = _c.copy(this.coxae[i].P[4]);
      const tip = _e.set(Fo.x, Fo.up + this.ground(Fo.x, Fo.z) - this.plane(Fo.x, Fo.z) + 0.002, Fo.z);
      _n.subVectors(tip, hip); _n.y = 0; if (_n.lengthSq() < 1e-8) _n.copy(A.R).multiplyScalar(Lg.side); _n.normalize();       // out, level
      const lift = clamp(Fo.up / 0.04), curl = clamp(Fo.curl + lift * 0.6);
      const ank = _s.copy(tip).addScaledVector(UP, Lg.toe * (0.62 + 0.25 * lift)).addScaledVector(_n, -Lg.toe * (0.55 - 0.25 * curl));
      _d.subVectors(ank, hip); const D = min(_d.length(), (Lg.l1 + Lg.l2) * 0.995); _d.normalize();
      const a = (Lg.l1 * Lg.l1 - Lg.l2 * Lg.l2 + D * D) / (2 * D), h = sqrt(max(0, Lg.l1 * Lg.l1 - a * a));
      _u.copy(UP).addScaledVector(_n, 0.3); _u.addScaledVector(_d, -_u.dot(_d)).normalize();                                   // the knee bends up and a little out
      const knee = _b.copy(hip).addScaledVector(_d, a).addScaledVector(_u, h); ank.copy(hip).addScaledVector(_d, D);
      // femur: bowed up; tibia: bowed out; foot: a long curve that hooks under at its tip when curled
      for (let k = 0; k <= KNEE; k++) { const u = k / KNEE; P[k].copy(hip).lerp(knee, u).addScaledVector(_u, 0.012 * sin(PI * u)); }
      for (let k = 1; k <= ANKLE - KNEE; k++) { const u = k / (ANKLE - KNEE); P[KNEE + k].copy(knee).lerp(ank, u).addScaledVector(_n, 0.010 * sin(PI * u)).addScaledVector(_u, -0.004 * sin(PI * u)); }
      const n3 = LN - 1 - ANKLE;
      _a.copy(ank).lerp(tip, 0.5).addScaledVector(_n, Lg.toe * 0.28 * (1 - curl)).addScaledVector(UP, Lg.toe * 0.08);
      for (let k = 1; k <= n3; k++) { const u = k / n3, w0 = (1 - u) ** 2, w1 = 2 * u * (1 - u), w2 = u * u, p = P[ANKLE + k]; p.set(0, 0, 0).addScaledVector(ank, w0).addScaledVector(_a, w1).addScaledVector(tip, w2); p.addScaledVector(_n, -curl * 0.022 * smooth(0.6, 1, u) ** 1.5).addScaledVector(UP, curl * 0.012 * smooth(0.7, 1, u) * (1 - u) * 3); }
      const fine = i === 2 || i === 3 ? 0.8 : 1;
      this.lay(this.legs[i], A.R, (u) => { const w = fine * ((u < 0.33 ? 0.0042 - 0.002 * u : u < 0.64 ? 0.0033 - 0.0035 * (u - 0.33) : 0.0021 - 0.0018 * (u - 0.64) / 0.36) + 0.0026 * bump(u, 0, 0.035) + 0.0014 * bump(u, KNEE / (LN - 1), 0.025) + 0.0008 * bump(u, ANKLE / (LN - 1), 0.02)) + 0.0004; _ra = _rb = w; });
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

  // The threads: lying on the ground, or hooked and drawn up into a tent, or let go and ringing as a wall; the last is
  // the line it climbs, from its spinneret straight up. `well` is how far along it (from a) it is healed, `hot` its colour.
  threadsOn(dt, t) {
    const pos = this.lines.geometry.attributes.position.array, col = this.lines.geometry.attributes.color.array, C = this.colors;
    for (let p = 0; p <= THREADS; p++) {
      const th = this.threads[p], climb = p === THREADS;
      th.ringT += dt; th.ring *= Math.exp(-2.2 * dt);
      const sl = Math.hypot(th.bx - th.ax, th.bz - th.az) || 1, sx = climb ? 1 : (th.bz - th.az) / sl, sz = climb ? 0 : -(th.bx - th.ax) / sl;   // across it, level
      for (let i = 0; i < NTP; i++) {
        const u = i / (NTP - 1);
        if (!th.on) { _p.set(0, -50, 0); }
        else if (climb) { _p.copy(this.rear).lerp(th.top, u); }
        else {
          const x = mix(th.ax, th.bx, u), z = mix(th.az, th.bz, u);
          let y = this.home.y + this.ground(x, z) + 0.003;
          // hooked: drawn up to its hook in a tent; ringing: a standing wave between its ends
          if (th.lift > 0) { const hs = th.hookS, k = u < hs ? u / hs : (1 - u) / (1 - hs); y += th.lift * smooth(0, 1, k); }
          if (th.ring > 0.001) y += th.ring * sin(PI * u) * (0.75 + 0.25 * sin(PI * u * 3)) * abs(cos(th.ringT * 38 + u * 2));
          _p.set(this.home.x + x, y, this.home.z + z);
        }
        const r = (climb ? 0.0008 : 0.0011) * (1 + 0.8 * th.hot);
        const lw = th.well > u ? 1 : smooth(u - 0.04, u, th.well), shim = 0.55 + 0.45 * sin(t * 2.2 - u * 9 + p * 1.3);
        _col.copy(C.sickThread).lerp(C.well, lw).multiplyScalar((lw > 0.5 ? 1.1 : 0.7) * shim * (1 - th.hot)).add(_col2.copy(C.hot).multiplyScalar(2.2 * th.hot));
        for (let j = 0; j <= TS; j++) {
          const a = j / TS * TAU, k = ((p * NTP + i) * (TS + 1) + j) * 3;
          pos[k] = _p.x + sx * cos(a) * r; pos[k + 1] = _p.y + (climb ? 0 : sin(a) * r); pos[k + 2] = _p.z + sz * cos(a) * r + (climb ? sin(a) * r : 0);
          col[k] = _col.r; col[k + 1] = _col.g; col[k + 2] = _col.b;
        }
      }
    }
    this.lines.geometry.attributes.position.needsUpdate = this.lines.geometry.attributes.color.needsUpdate = true;
  }
}
