// The Kept: the pale jellies in the Underbell's lamps, who came before. In the last part of her fight (underbell.js) one, then up to three, drop out of
// her lamps and swim the way the jelly has just come, burning it; and on her breath in, back again.
//
//   remember   where the jelly has been, a point every 1/30 s
//   call, back, stand, shown, rush, away   `n` of them on the last ways it swam; home again; waiting at the edge in the Held breath, the way each will come filling, then all at once; gone
//   tick       moves them; true when one, or what it has burned, touches the jelly (`where`)
//   soul       (when she is beaten) one of them, only a light now, going home along the great root
//   dead       whose they are: the player's own dead (deaths.js `pastSelves`), in their own colours, pale; past them nobody's
//
// Drawing: two draws, all of them in one and their burning ways in the other, and no lamps.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { pastSelves } from './deaths.js';
import { normalizeLook } from './character.js';
import { blastHits, hostile } from './vfx.js';

const { sin, cos, atan2, hypot, max, min, exp, PI } = Math, TAU = PI * 2;
export const MOST = 4;
const POINTS = 48, PAST = 300, STEP = 1 / 30;     // (MOST: how many of them at once.) Points along a way; how many points of the jelly's own way are kept, and s between two
const V = () => new THREE.Vector3(), _a = V(), _b = V();
const smooth = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// the colours of a dead jelly of the player's (deaths.js): its bell's, and its arms' and rim's. As lights are made of (fx.js), or `lit`: as a shader wants them that turns them back at its end
export const coloursOf = (d, lit) => { const L = normalizeLook(d.look), [skin, rim] = [L.color, L.accent].map((c) => new THREE.Color(c)); if (lit) for (const c of [skin, rim]) c.convertSRGBToLinear(); return { skin, rim }; };

// one pale jelly, its middle at 0: a bell, eight threads under it, and two eyes on the side it swims toward (+z). aPart: 0 bell, 1 thread, 2 eye; how far down it
export function jelly() {
  const at = [], nor = [], part = [], ix = [], put = (x, y, z, nx, ny, nz, p, u) => { at.push(x, y, z); nor.push(nx, ny, nz); part.push(p, u); };
  const R = 0.040, n = 20, m = 10; for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) { const u = i / m, th = u * 1.72, a = j / n * TAU, r = sin(th) * R * (1 + 0.10 * u * u), y = cos(th) * R * 1.05 + 0.012; put(cos(a) * r, y, sin(a) * r, sin(th) * cos(a), cos(th), sin(th) * sin(a), 0, u); if (i && j) { const k = i * (n + 1) + j; ix.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1); } }
  for (let t = 0; t < 8; t++) { const a = (t + 0.5) / 8 * TAU, from = at.length / 3, w = 0.0032, long = t % 2 ? 0.052 : 0.066; for (let i = 0; i <= 7; i++) for (const s of [-1, 1]) { const u = i / 7, r = R * 0.74; put(cos(a) * r - sin(a) * s * w * (1 - 0.7 * u), 0.006 - long * u, sin(a) * r + cos(a) * s * w * (1 - 0.7 * u), cos(a), 0.2, sin(a), 1, u); if (i && s > 0) { const k = at.length / 3 - 1; ix.push(k - 3, k - 2, k, k - 3, k, k - 1); } } }
  for (const s of [-1, 1]) { const from = at.length / 3, c = [s * 0.0125, 0.0225, 0.0265], r = 0.0062; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 8; j++) { const th = i / 4 * PI / 2, a = j / 8 * TAU, x = sin(th) * cos(a), y = sin(th) * sin(a), z = cos(th); put(c[0] + x * r, c[1] + y * r * 1.15, c[2] + z * r * 0.6, x, y, z, 2, i / 4); if (i && j) { const k = from + i * 9 + j; ix.push(k - 10, k - 1, k, k - 10, k, k - 9); } } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 2)); g.setIndex(ix); return g;
}

export class Kept {
  constructor(scene, mire, boss) {
    this.scene = scene; this.boss = boss; this.land = mire.land.at; this.past = new Float32Array(PAST * 4); this.n = 0; this.owed = 0; this.where = V(); this.t = 0;
    this.color = new THREE.Color(hostile('underbell')); const pale = new THREE.Color(LOOK.color('underbell-kept', '#c9d6f2'));
    this.list = Array.from({ length: MOST }, (_, i) => ({ i, on: false, at: V(), yaw: 0, show: 0, hot: 0, way: new Float32Array(POINTS * 3), u: 0, state: '', t: 0, own: i * 2.1 }));
    const own = LOOK.num('underbell-kept-own', 0.9), each = (g, name, colour) => g.setAttribute(name, new THREE.InstancedBufferAttribute(Float32Array.from(this.list.flatMap((k) => (k.mine ? pale.clone().lerp(k.lit[colour], own) : pale).toArray())), 3));
    const dead = pastSelves('underbell', 'mire', MOST); this.dead = dead.map((d) => coloursOf(d)); dead.forEach((d, i) => Object.assign(this.list[i], { mine: this.dead[i], lit: coloursOf(d, true) })); boss.model.lamps(this.dead);
    const g = jelly(); g.instanceCount = MOST; each(g, 'iSkin', 'skin'); each(g, 'iRim', 'rim'); this.iAt = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); this.iHow = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); g.setAttribute('iAt', this.iAt); g.setAttribute('iHow', this.iHow);
    this.body = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'the Kept', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uT: { value: 0 }, uHot: { value: this.color }, uGlow: { value: LOOK.num('underbell-kept-glow', 0.9) } },
      vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute vec2 aPart; attribute vec3 iSkin, iRim; attribute vec4 iAt, iHow; uniform float uT; varying vec3 vN, vEye, vPale; varying vec4 vHow; varying vec2 vPart;
        void main() { float beat = sin(uT * 7.0 + iHow.z * 3.0), k = aPart.x < 1.5 ? 1.0 + 0.10 * beat * aPart.y : 1.0; vec3 p = position; p.xz *= mix(k, 0.92 + 0.08 * beat, step(0.5, aPart.x) * step(aPart.x, 1.5)); if (aPart.x > 0.5 && aPart.x < 1.5) { p.x += 0.010 * aPart.y * sin(uT * 5.0 + aPart.y * 3.0 + iHow.z * 5.0); p.z -= 0.034 * aPart.y * aPart.y * iHow.w; }
          float c = cos(iAt.w), s = sin(iAt.w); mat3 r = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); vec3 at = r * p + iAt.xyz; vN = r * normal; vPart = aPart; vHow = iHow; vPale = mix(iSkin, iRim, aPart.x < 0.5 ? smoothstep(0.7, 1.0, aPart.y) : 1.0); vEye = cameraPosition - at; vec4 mvPosition = viewMatrix * vec4(at, 1.0); gl_Position = iHow.x > 0.01 ? projectionMatrix * mvPosition : vec4(2.0, 2.0, 2.0, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform vec3 uHot; uniform float uGlow; varying vec3 vN, vEye, vPale; varying vec4 vHow; varying vec2 vPart;
        void main() {
          #include <logdepthbuf_fragment>
          vec3 e = normalize(vEye); float rim = 1.0 - abs(dot(normalize(vN), e)), a, show = vHow.x; vec3 tint = mix(vPale, uHot, 0.35 * vHow.y), c;
          if (vPart.x < 0.5) { a = 0.20 + 0.65 * rim * rim + 0.25 * smoothstep(0.8, 1.0, vPart.y); c = tint * (0.16 + 0.95 * rim * rim + 0.35 * smoothstep(0.82, 1.0, vPart.y)); } else if (vPart.x < 1.5) { a = 0.55 * (1.0 - vPart.y); c = tint * 0.55 * (1.0 - vPart.y); } else { a = 0.92; c = mix(vec3(0.02, 0.015, 0.05), uHot * 1.3, vHow.y * smoothstep(0.9, 0.2, vPart.y)); }
          gl_FragColor = vec4(c * uGlow * show, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.a = a * show;
        }` }));
    // their burning ways: a ribbon each, on the ground. aOn: how far along, which side, which of them
    const pos = new Float32Array(MOST * POINTS * 2 * 3), on = [], ix = []; for (let k = 0; k < MOST; k++) for (let i = 0; i < POINTS; i++) for (const s of [-1, 1]) { on.push(i / (POINTS - 1), s, k); if (i && s > 0) { const o = on.length / 3 - 1; ix.push(o - 3, o - 2, o, o - 3, o, o - 1); } }
    const w = new THREE.BufferGeometry(); w.setAttribute('position', this.wayAt = new THREE.BufferAttribute(pos, 3)); w.setAttribute('aOn', new THREE.Float32BufferAttribute(on, 3)); w.setIndex(ix);
    this.uWay = this.list.map(() => new THREE.Vector4(0, 0, 0, 0));   // shown (0..1 filling), burnt from, burnt to, how hot
    this.ways = new THREE.Mesh(w, new THREE.ShaderMaterial({
      name: 'the ways the Kept burn', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uT: this.body.material.uniforms.uT, uHot: { value: this.color }, uWay: { value: this.uWay }, uGlow: { value: LOOK.num('warning-floor-glow', 1.45) } },
      vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute vec3 aOn; varying vec3 vOn; void main() { vOn = aOn; vec4 mvPosition = viewMatrix * vec4(position, 1.0); mvPosition.xyz *= 0.995; gl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform vec4 uWay[${MOST}]; uniform vec3 uHot; uniform float uT, uGlow; varying vec3 vOn;
        void main() {
          #include <logdepthbuf_fragment>
          vec4 w = uWay[int(vOn.z + 0.5)]; float x = abs(vOn.y), u = vOn.x, ends = smoothstep(0.0, 0.02, u) * smoothstep(1.0, 0.98, u), edge = smoothstep(0.72, 0.88, x) * smoothstep(1.0, 0.94, x), fill = step(u, w.x) * smoothstep(1.0, 0.8, x), seen = step(0.001, w.x);
          float burn = smoothstep(w.y - 0.04, w.y + 0.02, u) * smoothstep(w.z + 0.01, w.z - 0.01, u) * w.w, lick = 0.6 + 0.4 * sin(u * 90.0 - uT * 16.0 + x * 5.0) * sin(u * 37.0 + uT * 9.0);
          float a = max(seen * ends * (0.85 * edge + 0.28 * fill), burn * smoothstep(1.0, 0.55, x) * (0.55 + 0.35 * lick)); if (a < 0.004) discard;
          gl_FragColor = vec4(uHot * uGlow * a + vec3(1.0, 0.85, 0.7) * burn * smoothstep(0.55, 0.0, x) * lick * 0.7, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.a = min(0.8, a);
        }` }));
    for (const [m, o, name] of [[this.body, 4, 'the Kept'], [this.ways, 3, 'the ways the Kept burn']]) { m.name = name; m.renderOrder = o; m.frustumCulled = false; m.visible = false; m.userData.noCollide = m.userData.noCameraFade = true; scene.add(m); }
    this.stream = [];
  }
  get busy() { return this.list.some((k) => k.on && k.state !== 'gone'); }

  remember(dt, P, yaw = 0) { this.owed += dt; while (this.owed >= STEP) { this.owed -= STEP; const o = (this.n++ % PAST) * 4; this.past[o] = P.x; this.past[o + 1] = P.y; this.past[o + 2] = P.z; this.past[o + 3] = yaw; } }
  // the way it swam in the `long` s that ended `ago` s back, as POINTS points evenly along it. Barely moved: a straight line right through where it is
  recall(k, long, ago) {
    const p = this.past, n = Math.floor(long / STEP), last = this.n - 1 - Math.floor(ago / STEP), line = [], put = (i) => { const o = (((last - i) % PAST) + PAST) % PAST * 4; return [p[o], p[o + 2]]; };
    if (last - n > 0 && this.n - (last - n) < PAST) { let [x, z] = put(n); line.push(x, z); for (let i = n - 1; i >= 0; i--) { const [a, b] = put(i); if (hypot(a - x, b - z) > 0.012) { line.push(a, b); x = a; z = b; } } }
    let L = 0; for (let i = 2; i < line.length; i += 2) L += hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]);
    if (L < 0.28) { const o = ((this.n - 1) % PAST) * 4, x = p[o], z = p[o + 2], a = atan2(z, x) + (k.i - 1) * 0.9; line.length = 0; line.push(x - cos(a) * 0.36, z - sin(a) * 0.36, x + cos(a) * 0.36, z + sin(a) * 0.36); L = 0.72; }
    const W = k.way; let i = 2, gone = 0; for (let j = 0; j < POINTS; j++) { const want = j / (POINTS - 1) * L; let s = hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]); while (gone + s < want && i < line.length - 2) { gone += s; i += 2; s = hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]); } const g = min(1, (want - gone) / (s || 1)); W[j * 3] = line[i - 2] + (line[i] - line[i - 2]) * g; W[j * 3 + 2] = line[i - 1] + (line[i + 1] - line[i - 1]) * g; }
    this.lay(k); k.long = L;
  }
  lay(k, wide = this.wide || 0.045) {
    const W = k.way, A = this.wayAt.array; for (let j = 0; j < POINTS; j++) { const a = max(0, j - 1) * 3, b = min(POINTS - 1, j + 1) * 3; let x = W[b + 2] - W[a + 2], z = -(W[b] - W[a]); const l = hypot(x, z) || 1; x /= l; z /= l; W[j * 3 + 1] = this.land(W[j * 3], W[j * 3 + 2]); for (const s of [0, 1]) { const o = (k.i * POINTS * 2 + j * 2 + s) * 3, q = (s * 2 - 1) * wide, X = W[j * 3] + x * q, Z = W[j * 3 + 2] + z * q; A[o] = X; A[o + 1] = this.land(X, Z) + 0.005; A[o + 2] = Z; } }
    this.wayAt.needsUpdate = true;
  }
  on_(k, u, out) { const f = max(0, min(1, u)) * (POINTS - 1), i = min(POINTS - 2, Math.floor(f)), g = f - i, W = k.way, o = i * 3; k.go = atan2(W[o + 3] - W[o], W[o + 5] - W[o + 2]); return out.set(W[o] + (W[o + 3] - W[o]) * g, W[o + 1] + (W[o + 4] - W[o + 1]) * g + 0.046, W[o + 2] + (W[o + 5] - W[o + 2]) * g); }

  call(n, S) {
    this.wide = S.wide; const M = this.boss.model; for (let i = 0; i < n; i++) { const k = this.list[i]; this.recall(k, S.past, i * S.past * 0.8); const A = M.arms[(i * 3 + (this.dead.length ? 0 : this.n)) % M.arms.length]; A.point(15, k.from ||= V()); Object.assign(k, { on: true, state: 'fall', t: -i * S.apart, u: 0, a: 0, b: 0, burn: 0, show: 0, hot: 0, fill: 0 }); k.at.copy(k.from); this.on_(k, 0, _a); k.yaw = k.go; }
    this.body.visible = this.ways.visible = true;
  }
  back() { for (const k of this.list) if (k.on && (k.state === 'swim' || k.state === 'wait')) k.home = true; }
  // `n` of them at the edge, looking in, each with the way it will come laid out before it (`shown` 0..1 fills it)
  stand(n, wide) { this.away(); this.wide = wide; for (let i = 0; i < n; i++) { const k = this.list[i], a = (i + 0.5) / n * TAU + 0.4, r = 0.84; Object.assign(k, { on: true, state: 'stand', t: 0, u: 0, a: 0, b: 0, burn: 0, show: 0, hot: 0, fill: 0 }); k.at.set(cos(a) * r, this.land(cos(a) * r, sin(a) * r) + 0.05, sin(a) * r); k.yaw = atan2(-k.at.x, -k.at.z); const W = k.way, x = k.at.x, z = k.at.z; for (let j = 0; j < POINTS; j++) { const u = j / (POINTS - 1), q = 1 - 0.82 * u, w = 0.35 * sin(PI * u); W[j * 3] = x * q - z * w * 0.5; W[j * 3 + 2] = z * q + x * w * 0.5; } this.lay(k); } this.body.visible = this.ways.visible = true; }
  shown(f) { for (const k of this.list) if (k.on && k.state === 'stand') k.fill = f; }
  rush() { for (const k of this.list) if (k.on && k.state === 'stand') { k.state = 'swim'; k.once = true; k.t = 0; k.fill = 1; } }
  away() { for (const k of this.list) { k.on = false; k.show = 0; this.uWay[k.i].set(0, 0, 0, 0); } this.write(); this.body.visible = this.ways.visible = false; }

  tick(dt, P, S, body) {
    let hit = false; this.t += dt; const swim = S.swim || S.time * 0.7;
    for (const k of this.list) {
      if (!k.on) continue; k.t += dt; const W = this.uWay[k.i]; if (k.t < 0) continue;
      if (k.state === 'fall') {                              // out of a lamp, down to where that way began, the whole of it filling on the ground
        const u = min(1, k.t / S.warn); k.show = smooth(0, 0.3, u); k.hot = u * u; k.fill = u; this.on_(k, 0, _a); k.at.lerpVectors(k.from, _a, smooth(0, 1, u)); k.at.y += 0.12 * sin(PI * u) * (1 - u); k.yaw = k.go; if (u >= 1) { k.state = 'swim'; k.t = 0; k.home = false; k.once = false; }
      } else if (k.state === 'swim' || k.state === 'home') {
        const u = min(1, k.t / swim), at = k.state === 'home' ? 1 - u : u; this.on_(k, at, k.at); k.yaw = k.state === 'home' ? k.go + PI : k.go; k.hot = 1; k.show = 1; k.fill = 1; k.burn = 1; k.u = at;
        if (k.state === 'home') { k.a = at; k.b = min(1, at + S.trail); } else { k.b = at; k.a = max(0, at - S.trail); }
        if (blastHits(k.at, 0.028, P, body) || this.burnt(k, P)) { hit = true; this.where.copy(k.at); }
        if (u >= 1) { k.t = 0; k.state = k.state === 'home' || k.once ? 'gone' : 'wait'; }
      } else if (k.state === 'wait') { k.hot = 0.5 + 0.5 * sin(k.t * 14); k.a = min(1, k.a + dt * 0.8); k.burn = max(0, k.burn - dt * 1.5); if (k.home && k.t > 0.35) { k.home = false; k.state = 'home'; k.t = 0; } }
      else if (k.state === 'stand') { k.show = min(0.9, k.show + dt); k.hot = 0; k.at.y += 0.004 * sin(this.t * 2 + k.own) * dt; }
      else if (k.state === 'gone') { k.show = max(0, k.show - dt * 2.5); k.burn = max(0, k.burn - dt * 2.5); k.fill = max(0, k.fill - dt * 4); k.at.y += dt * 0.12; if (k.show <= 0) k.on = false; }
      W.set(k.on ? k.fill : 0, k.a, k.b, k.on ? k.burn : 0);
    }
    this.write(); return hit;
  }
  // whether the jelly is on what one of them has just burned
  burnt(k, P) { const W = k.way, r = this.wide + 0.012; for (let j = Math.ceil(k.a * (POINTS - 1)); j <= k.b * (POINTS - 1); j++) { const o = j * 3; if ((P.x - W[o]) ** 2 + (P.z - W[o + 2]) ** 2 < r * r && P.y < W[o + 1] + 0.05) return true; } return false; }
  write() { const A = this.iAt.array, H = this.iHow.array; for (const k of this.list) { const o = k.i * 4; A[o] = k.at.x; A[o + 1] = k.at.y; A[o + 2] = k.at.z; A[o + 3] = k.yaw; H[o] = k.on ? k.show : 0; H[o + 1] = k.hot; H[o + 2] = k.own; H[o + 3] = k.state === 'swim' || k.state === 'home' ? 1 : 0.15; } this.iAt.needsUpdate = this.iHow.needsUpdate = true; this.body.material.uniforms.uT.value = this.t; }

  // --- she is beaten: their lights go up out of her lamps and home along the great root; the last of all comes down by the jelly, and looks at it
  soul(n) { const B = this.boss, A = B.model.arms[(this.dead[n - 1] ? n - 1 : n) * 3 % 8], s = { p: V(), t: 0, own: n * 1.7 % 1, c: this.dead[n - 1]?.skin }; A.point(13 + n % 3, s.p); this.stream.push(s); }
  drift(dt, P, on) {
    const F = this.boss.fx, L = this.boss.model.roots[3].line, c = this.lightColor ||= new THREE.Color(LOOK.color('underbell-kept', '#c9d6f2')), n = L.x.length - 1; this.t += dt;
    for (let i = this.stream.length - 1; i >= 0; i--) {
      const s = this.stream[i]; s.t += dt; const u = max(0, s.t - 0.9) * 1.05, j = min(n, 4 + u / 0.055), q = Math.floor(j), g = j - q, x = L.x[q] + (L.x[min(n, q + 1)] - L.x[q]) * g, z = L.z[q] + (L.z[min(n, q + 1)] - L.z[q]) * g, k = 1 - exp(-2.4 * dt);
      _a.set(x + 0.10 * sin(s.t * 2 + s.own * 9), this.land(x, z) + 0.26 + 0.10 * s.own + 0.03 * sin(s.t * 3 + s.own * 20), z + 0.10 * cos(s.t * 1.7 + s.own * 7)); if (s.t < 0.9) _a.copy(s.p).setY(s.p.y + 0.4); s.p.lerp(_a, k); F.glow.hold(s.p, s.c || c, 0.055, 0.9 * smooth(0, 0.3, s.t) * smooth(n, n - 12, j)); if (Math.random() < dt * 9) F.glow.emit(s.p, s.c || c, 0.014, 0.003, 0.9, 0.7, _b.set(0, -0.03, 0)); if (j >= n) this.stream.splice(i, 1);
    }
    if (on > 4.6) { const k = this.list[0]; if (!k.last) { k.last = true; Object.assign(k, { on: true, state: 'stand', show: 0, hot: 0, burn: 0, fill: 0, t: 0 }); k.at.set(P.x * 0.55, P.y + 0.42, P.z * 0.55); this.body.visible = true; } const a = atan2(P.z, P.x) + 0.42, r = hypot(P.x, P.z) - 0.02; _a.set(cos(a) * r, P.y + 0.055 + 0.006 * sin(this.t * 2.2), sin(a) * r); k.at.lerp(_a, 1 - exp(-1.5 * dt)); k.yaw = atan2(P.x - k.at.x, P.z - k.at.z); k.show = min(0.95, k.show + dt * 0.8) * (on > 8.2 ? smooth(9.4, 8.2, on) : 1); this.uWay[0].set(0, 0, 0, 0); F.glow.hold(k.at, k.mine?.skin || c, 0.16, 0.16 * k.show); this.write(); }
  }
  warm() { this.body.visible = this.ways.visible = true; }
  dispose() { for (const m of [this.body, this.ways]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }
}
