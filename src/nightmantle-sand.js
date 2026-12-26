// What the Nightmantle does to its dune (src/nightmantle.js): the ground itself never changes, so all of it is laid over the sand it is in.
//
//   heaps    sand pushed up: over its back as it swims, along the lips of the furrows its wingtips cut, round its pit, over it when a slide buries it. The sand's own shader (coast-sand.js RUN)
//   hollow   sand sunk away, seen into though the ground is flat (each pixel looks down until it meets the bottom): the furrows, the dish in its own shape before it folds, the pit and its mouth
//   grains   what flies: sand pouring off it, dust, and the dawn that leaks from it. Thrown once, the shader does the rest
// The first two are one patch of ground that goes where it is needed. Each is one draw, and none while nothing moves.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { SKY } from './coast-horizon.js';
import { HEAD, LIGHT, FOOT } from './coast-walk.js';
import { sandMaterial } from './coast-sand.js';
import { front, back } from './nightmantle-model.js';
import { LOOK } from './look.js';

export const MOST = 560, PIT = 0.3;                // grains in the air at once; how wide its pit is (m)
const GRID = 32, G = 1.6;                          // (G: what a jelly falls by, so sand and jelly come down together)
const { sin, cos, random } = Math;

// uPatch: its middle (x, z) and which way it lies (sin, cos). uSize: half its width and length. uMound: where it swims, how high it lifts the sand, which way it goes (yaw).
// uCuts: two furrows: where each begins (x, z), how long it is so far, how fresh. uCutWay: which way they run. uPit: its middle, how open, how far its mouth is shut. uDish: where, how deep, yaw
const FIELD = /* glsl */`
uniform sampler2D uLand; uniform vec4 uPatch, uSize, uMound, uCuts[2], uPit, uDish; uniform vec3 uHeap; uniform vec2 uCutWay, uEdge[13], uDishBy;
vec2 round_(vec2 p, float a) { float s = sin(a), c = cos(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
// how far inside its outline a point is (m; below 0 outside)
float inside(vec2 p) { vec2 q = round_(p - uDish.xy, uDish.w) / uDishBy; float s = abs(q.x) / 0.35, f = min(s, 0.9999) * 12.0; int i = int(f); vec2 e = mix(uEdge[i], uEdge[i + 1], fract(f)); return min(min(e.x - q.y, q.y - e.y), (1.0 - s) * 0.35); }
vec2 alongCut(vec2 p, vec4 c) { vec2 d = p - c.xy; return vec2(dot(d, uCutWay), d.x * uCutWay.y - d.y * uCutWay.x); }
float inCut(vec2 q, float len) { return smoothstep(-0.02, 0.05, q.x) * smoothstep(len + 0.02, len - 0.04, q.x); }
`;
const HEAPS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
varying vec3 vAt, vN; varying vec4 vRun, vHow;
${FIELD}
float heapAt(vec2 p) {
  vec2 q = round_(p - uMound.xy, uMound.w); float rough = texture2D(uNoise, p * 1.7).g; q.y += abs(q.x) * 0.35;
  float h = uMound.z * exp(-q.x * q.x * 17.0 - q.y * q.y * 70.0) * (0.55 + 0.9 * rough);
  for (int i = 0; i < 2; i++) { vec2 c = alongCut(p, uCuts[i]); float d = abs(c.y) - 0.052 - 0.012 * (rough - 0.5); h = max(h, uCuts[i].w * 0.024 * exp(-d * d * 1700.0) * inCut(c, uCuts[i].z) * (0.7 + 0.6 * rough)); }
  float r = length(p - uPit.xy) - ${PIT.toFixed(2)} * uPit.z - 0.012; h = max(h, 0.022 * uPit.z * exp(-r * r * 900.0) * (0.7 + 0.6 * rough));
  if (uDish.z > 0.0) { float d = inside(p) + 0.012; h = max(h, uDish.z * 0.45 * exp(-d * d * 1900.0)); }
  float l = length((p - uHeap.xy) * 3.0) + 1.5 * (texture2D(uNoise, p * 0.55).r - 0.5); return max(h, uHeap.z * exp(-l * l) * (0.4 + 1.2 * rough));
}
void main() {
  vec2 q = position.xz * uSize.xy, p = uPatch.xy + vec2(q.x * uPatch.w + q.y * uPatch.z, q.y * uPatch.w - q.x * uPatch.z); float e = 0.012, h = heapAt(p), y = texture2D(uLand, onMap(p)).r;
  vec2 s = vec2(heapAt(p + vec2(e, 0.0)) - heapAt(p - vec2(e, 0.0)), heapAt(p + vec2(0.0, e)) - heapAt(p - vec2(0.0, e))) / (2.0 * e), g = vec2(texture2D(uLand, onMap(p + vec2(0.03, 0.0))).r - texture2D(uLand, onMap(p - vec2(0.03, 0.0))).r, texture2D(uLand, onMap(p + vec2(0.0, 0.03))).r - texture2D(uLand, onMap(p - vec2(0.0, 0.03))).r) / 0.06;
  float rim = smoothstep(1.0, 0.86, max(abs(position.x), abs(position.z))); h *= rim; vAt = vec3(p.x, y + 0.0015 + h, p.y); vN = normalize(vec3(-g.x - s.x, 1.0, -g.y - s.y));
  vRun = vec4(position.x * 0.6, 1.0 + position.z * 0.6, 0.0, 0.0); vHow = vec4(0.0, 1.0, 0.3, vRun.y - 0.07 + h * 14.0);
  vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    vFragDepth -= 0.008;
  #endif
}`;
// (its shape is given: nothing here runs or wears away by a clock)
const STILL = /* glsl */`varying vec4 vRun, vHow; const vec2 BACK = vec2(1.0, 2.0); float goneAt(float t) { return 0.6; }`;
const HOLLOW = [/* glsl */`
${HEAD}
${FIELD}
void main() {
  vec2 q = position.xz * uSize.xy, p = uPatch.xy + vec2(q.x * uPatch.w + q.y * uPatch.z, q.y * uPatch.w - q.x * uPatch.z); float y = texture2D(uLand, onMap(p)).r;
  vN = vec3(0.0, 1.0, 0.0); vTint = vec3(1.0); stand(vec3(p.x, y + 0.0025, p.y), y - 1.0, 1.0, -9.0);
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    vFragDepth -= 0.008;
  #endif
}`, /* glsl */`
${LIGHT}
${FIELD}
uniform vec3 uSandA, uSandC, uDawnRed, uDawnGold, uMark; uniform float uPitT;
float deepAt(vec2 p) {
  float h = 0.0; for (int i = 0; i < 2; i++) { vec2 c = alongCut(p, uCuts[i]); h = max(h, uCuts[i].w * 0.034 * smoothstep(0.05, 0.004, abs(c.y) + 0.012 * (texture2D(uNoise, p * 2.1).g - 0.5)) * inCut(c, uCuts[i].z)); }
  float r = length(p - uPit.xy) / (${PIT.toFixed(2)} * max(uPit.z, 0.01)); if (r < 1.0) h = max(h, 0.085 * uPit.z * pow(1.0 - r, 0.85) * smoothstep(1.0, 0.9, r));
  if (uDish.z > 0.0) h = max(h, uDish.z * smoothstep(0.0, 0.05, inside(p))); return h;
}
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vAt.xz; float here = deepAt(p); if (here < 0.0004) discard;
  vec3 eye = normalize(cameraPosition - vAt); vec2 go = -eye.xz / max(eye.y, 0.12); float y = 0.0, step_ = 0.09 / 14.0, was = 0.0, d = here;      // down along the look, till it is under the sand
  for (int i = 0; i < 14; i++) { if (y >= d) break; was = d - y; y += step_; d = deepAt(p + go * y); } y -= step_ * clamp((y - d) / max(y - d + was, 1e-4), 0.0, 1.0); p += go * y;
  float e = 0.006, dx = deepAt(p + vec2(e, 0.0)) - deepAt(p - vec2(e, 0.0)), dz = deepAt(p + vec2(0.0, e)) - deepAt(p - vec2(0.0, e)); vec3 n = normalize(vec3(dx, 2.0 * e, dz)); vec4 a = texture2D(uNoise, p * 3.1), b = texture2D(uNoise, p * 17.0);
  vec2 o = p - uPit.xy; float r = length(o), pit = uPit.z > 0.01 ? smoothstep(${PIT.toFixed(2)} * uPit.z, ${PIT.toFixed(2)} * uPit.z - 0.03, r) : 0.0, ang = atan(o.y, o.x), spin_ = ang + 2.2 * log(r + 0.02) + uPitT * 1.2;      // (it runs in round and round)
  vec4 run = texture2D(uNoise, vec2(spin_ * 0.4775, log(r + 0.03) * 0.8 + uPitT * 0.9)), fine = texture2D(uNoise, vec2(spin_ * 1.4324, log(r + 0.03) * 2.6 + uPitT * 1.7));
  float tone = mix(0.55 + 0.5 * (a.g - 0.5) + 0.5 * (b.g - 0.5), 0.5 + 1.1 * (run.g - 0.5) + 0.7 * (fine.b - 0.5), pit), shut = exp(-y * 9.0); n = normalize(n + vec3(b.g - 0.5, 0.0, b.b - 0.5) * 0.35 + vec3(run.r - 0.5, 0.0, run.b - 0.5) * pit * 0.6);
  vec3 col = shown(mix(uSandA * 0.8, uSandC, clamp(tone, 0.0, 1.0)), n, 0.0) * mix(0.75, 1.0, shut) * mix(0.62, 1.0, exp(-y * 14.0));
  if (pit > 0.0) {      // at the bottom of it, its mouth
    float wide = 0.15 * uPit.z, slot = length(o * vec2(1.0, 1.0)) / wide, open_ = 1.0 - uPit.w, lips = smoothstep(1.16, 1.02, slot), in_ = smoothstep(0.98, 0.9, slot / max(open_, 0.03)); float deep = 1.0 - slot, ribs = 1.0 - (0.45 - 0.3 * deep) * smoothstep(0.62, 0.95, abs(fract(ang * 1.9099 + 0.12 * (b.g - 0.5)) - 0.5) * 2.0) - 0.35 * smoothstep(0.5, 0.95, abs(fract(slot * 3.4 + 0.3 * (a.g - 0.5)) - 0.5) * 2.0) * slot;
    col = mix(col, shown(uSandA * 0.16, n, 0.5) + uMark * 0.12, lips); col = mix(col, uDawnRed * 0.05 + mix(uDawnRed, uDawnGold, deep * deep) * (0.1 + 1.9 * deep * deep * deep) * ribs * (0.85 + 0.15 * sin(uT * 9.0)), in_); col += uDawnRed * exp(-max(0.0, slot - 1.0) * 1.7) * 0.22 * open_ * uPit.z * (0.5 + 0.8 * fine.b) * (1.0 - in_);
  }
  gl_FragColor = vec4(col, smoothstep(0.0004, 0.006, here));
${FOOT}`];
// aFrom: where, and when. aGo: how fast each way, for how long. aWhat: how big, what (0 a grain, 1 dust, 2 dawn), how high the ground is, a number of its own
const FLY = [/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
attribute vec4 aFrom, aGo, aWhat; uniform float uNow; varying vec2 vC; varying vec3 vW; varying vec4 vD;
void main() {
  float t = uNow - aFrom.w, k = t / aGo.w, on = step(0.0, t) * step(k, 1.0), what = aWhat.y, own = aWhat.w, big, show; vec3 at;
  if (what < 0.5) { at = aFrom.xyz + aGo.xyz * t - vec3(0.0, ${(G / 2).toFixed(2)} * t * t, 0.0); at.y = max(at.y, aWhat.z + 0.001); big = aWhat.x * (0.7 + 0.6 * own); show = smoothstep(1.0, 0.75, k) * 0.95; }
  else if (what < 1.5) { float s = (1.0 - exp(-t * 3.0)) / 3.0; at = aFrom.xyz + aGo.xyz * s; big = aWhat.x * (1.0 + 2.2 * (1.0 - exp(-t * 2.0))); show = 0.5 * smoothstep(0.0, 0.1, k) * smoothstep(1.0, 0.2, k); }
  else { float s = (1.0 - exp(-t * 1.5)) / 1.5; at = aFrom.xyz + aGo.xyz * s + vec3(sin(t * 3.0 + own * 40.0), 2.0 * t, cos(t * 2.3 + own * 60.0)) * 0.014 * t; big = aWhat.x * (0.6 + 0.4 * sin(own * 90.0 + t * 7.0)); show = smoothstep(0.0, 0.1, k) * smoothstep(1.0, 0.35, k); }
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); float a = own * 40.0 + 0.4 * t; mvPosition.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * big * on;
  vC = position.xy; vW = at; vD = vec4(own * 9.0, on * show * smoothstep(0.08, 0.3, -mvPosition.z), hazeAt(-mvPosition.z), what); gl_Position = projectionMatrix * mvPosition * on;
  #include <logdepthbuf_vertex>
}`, /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform vec3 uDust, uSandC, uDawnRed, uDawnGold; varying vec2 vC; varying vec3 vW; varying vec4 vD;
void main() {
  #include <logdepthbuf_fragment>
  float soft = 1.0 - dot(vC, vC); if (soft <= 0.0 || vD.y < 0.004) discard; vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vW, v = normalize(cameraPosition - vW), col; float cover;
  if (vD.w > 1.5) { col = mix(uDawnRed, uDawnGold, soft * soft) * (soft * soft * 0.7 + 1.6 * pow(soft, 12.0)) * vD.y; cover = 0.0; }
  else {
    cover = vD.w < 0.5 ? smoothstep(0.0, 0.6, soft) : soft * soft * smoothstep(0.3, 0.68, texture2D(uNoise, vC * 0.22 + vD.x).r * 0.6 + texture2D(uNoise, vC * 0.6 - vD.x).g * 0.4); cover *= vD.y * (1.0 - 0.7 * smoothstep(0.12, 0.04, length(cross(to, v))) * step(0.0, -dot(to, v)));      // (thinner before the jelly, so it hides no one)
    col = mix((vD.w < 0.5 ? uSandC * 1.25 : uDust) * (uSky * 0.62 + uMoon * 0.3 + uJellyColor * uJellyLight * 0.7 / (dot(to, to) + 0.03)), hazeOf(-v), vD.z) * cover;
  }
  gl_FragColor = vec4(col, cover);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`];

export class NightmantleSand {
  constructor(world, home, model) {
    this.home = home; this.land = world.land; this.t = 0; this.next = 0; this.last = -9; this.busy = false; this.owed = 0;
    const v = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) }), U = this.uniforms = { ...world.uniforms, uPatch: v(0, 0, 0, 1), uSize: v(0.5, 0.5), uMound: v(), uCuts: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uCutWay: { value: new THREE.Vector2(0, 1) }, uPit: v(), uDish: v(), uDishBy: { value: new THREE.Vector2(1, 1) }, uHeap: { value: new THREE.Vector3() }, uEdge: { value: Array.from({ length: 13 }, (_, i) => new THREE.Vector2(front(i / 12), back(i / 12))) }, uPitT: { value: 0 }, uNow: { value: 0 },
      uDust: { value: lit('coast-dust', '#b3a9ae') } };
    for (const n of ['uDawnRed', 'uDawnGold', 'uMark']) U[n] = model.uniforms[n];
    const g = new THREE.BufferGeometry(), P = [], ix = [], W = GRID + 1; for (let i = 0; i <= GRID; i++) for (let j = 0; j <= GRID; j++) { P.push(j / GRID * 2 - 1, 0, i / GRID * 2 - 1); if (i && j) { const k = i * W + j; ix.push(k - W - 1, k - 1, k, k - W - 1, k, k - W); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => +(i % 3 === 1)), 3)); g.setIndex(ix);
    const mesh = (geometry, material, name, order) => { const m = new THREE.Mesh(geometry, material); m.name = name; m.frustumCulled = m.visible = false; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; model.holder.add(m); return m; };
    this.heaps = mesh(g, sandMaterial(U, { name: 'nightmantle heaps', vertexShader: HEAPS, defines: { RUN: 1 }, flow: STILL, transparent: true, depthWrite: false }), 'nightmantle heaps', -3);
    this.hollow = mesh(g, new THREE.ShaderMaterial({ name: 'nightmantle hollow', uniforms: U, vertexShader: HOLLOW[0], fragmentShader: HOLLOW[1], transparent: true, depthWrite: false }), 'nightmantle hollow', -2);
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.instanceCount = MOST;
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(MOST * 12).fill(-99), 12).setUsage(THREE.DynamicDrawUsage); ['aFrom', 'aGo', 'aWhat'].forEach((n, i) => q.setAttribute(n, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4)));
    this.grains = mesh(q, new THREE.ShaderMaterial({ name: 'nightmantle grains', uniforms: U, vertexShader: FLY[0], fragmentShader: FLY[1], transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 'nightmantle grains', 4);
  }
  dispose() { for (const m of [this.heaps, this.hollow, this.grains]) { m.geometry.dispose(); m.material.dispose(); } }
  reset() { const U = this.uniforms; this.data.array.fill(-99); this.data.needsUpdate = true; this.last = -9; this.t = 0; U.uMound.value.z = U.uPit.value.z = U.uDish.value.z = U.uHeap.value.z = 0; for (const c of U.uCuts.value) c.w = 0; this.show(); }
  // where the patch lies (x, z from its spot), which way, and half its width and length
  lay(x, z, yaw, wide, long) { const U = this.uniforms; U.uPatch.value.set(this.home.x + x, this.home.z + z, sin(yaw), cos(yaw)); U.uSize.value.set(wide, long, 0, 0); }
  // one grain (0), puff of dust (1) or mote of dawn (2), from a place in the world
  fly(what, x, y, z, vx, vy, vz, life, size) { const i = this.next * 12, a = this.data.array; this.next = (this.next + 1) % MOST; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = this.t; a[i + 4] = vx; a[i + 5] = vy; a[i + 6] = vz; a[i + 7] = life; a[i + 8] = size; a[i + 9] = what; a[i + 10] = this.land.at(x, z); a[i + 11] = random(); this.last = Math.max(this.last, this.t + life); this.data.needsUpdate = true; }
  // `n` grains out of a round patch of ground, thrown up and outward
  spray(x, z, r, n, up, out, dust = 0) { for (let i = 0; i < n + dust; i++) { const a = random() * 6.283, d = r * Math.sqrt(random()), s = sin(a), c = cos(a), X = this.home.x + x + s * d, Z = this.home.z + z + c * d, y = this.land.at(X, Z), k = 0.4 + 0.6 * random(); if (i < n) this.fly(0, X, y + 0.004, Z, s * out * k, up * k, c * out * k, 0.55 + 0.6 * up * k, 0.0026 + 0.0012 * random()); else this.fly(1, X, y + 0.02, Z, s * out * k, up * 0.25 * k, c * out * k, 1 + 0.6 * random(), 0.055 + 0.045 * random()); } }
  show() { const U = this.uniforms, cut = Math.max(U.uCuts.value[0].w, U.uCuts.value[1].w), low = Math.max(cut, U.uPit.value.z, U.uDish.value.z * 20); this.hollow.visible = low > 0.01; this.heaps.visible = low > 0.01 || U.uMound.value.z > 0.001 || U.uHeap.value.z > 0.001; this.grains.visible = this.t < this.last; }
  update(dt) { this.t += dt; const U = this.uniforms; U.uNow.value = this.t; U.uPitT.value += dt * U.uPit.value.z; for (const c of U.uCuts.value) if (c.w > 0 && !this.cutting) c.w = Math.max(0, c.w - dt * 1.1); this.show(); }
}
