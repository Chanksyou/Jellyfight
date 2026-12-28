// What the Holdfast does to the rock (src/holdfast.js): a column it has landed on breaks in six and stays so a while, its cracks still hot; and where it gives a hit back
// (its Hold), six splinters of black rock stand up out of the ground for a moment and go down again; and where you may hide from its Brine a whole column stands. One draw, none while
// nothing is broken; nothing is allocated in a fight. Brine, below, is what it breathes over them: one draw more, while it does.
//
//   crack(x, y, z, r, secs)   a broken place r m across the middle to a corner, on ground y m high, for secs s
//   spike(x, y, z, r)         splinters round (x, z), as wide as r and as tall as it is wide
//   stand(x, y, z, r, tall)   a column up out of the ground, till fell(what stand gave back): it breaks along its six and goes down
import * as THREE from 'three';
import { SHARED } from './jungle-shader.js';
import { LOOK } from './look.js';
import { hostile } from './vfx.js';

const MOST = 24, { sin, cos, PI, min, sqrt } = Math, TAU = PI * 2;
const VERT = `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aWay, aSet; attribute vec4 aAt, aWhen;      // aWay: which way its piece leans, and a number of its own; aSet: how far out in its piece, how high (0 its top .. -1), 1 at a broken edge. aAt: where, how wide; aWhen: when, for how long, 0 a crack, 1 splinters, 2 and more a column and how tall (over 2), turned
varying vec3 vAt, vN; varying vec4 vHow; varying float vHaze;
void main() {
  float age = uT - aWhen.x, life = aWhen.y, own = aWay.z, r = aAt.w, c = cos(aWhen.w), s = sin(aWhen.w), up, heat; mat2 turn = mat2(c, s, -s, c); vec2 way = turn * aWay.xy, on; vec3 at, n;
  float gone = smoothstep(life, life - 0.5, age);
  if (aWhen.z > 1.5) {      // each of its six its own height; then they lean out, slide and are gone
    float k = smoothstep(0.0, 0.11 + 0.07 * own, age), over = 0.12 * exp(-age * 7.0) * sin(age * 26.0), b = clamp((age - life) / 0.55, 0.0, 1.0), t = aSet.y + 1.0, tall = (aWhen.z - 2.0) * (0.95 + 0.1 * own); on = turn * position.xz * r * (1.04 - 0.07 * t) + way * (0.09 * b + tall * t * b * 0.55);
    at = vec3(aAt.x + on.x, aAt.y - 0.006 + t * tall - tall * 1.05 * (1.0 - k) + over * tall * t - tall * b * b * 1.15, aAt.z + on.y); n = normalize(vec3(turn * normal.xz + way * b * 0.5, normal.y).xzy); heat = max(0.6 * exp(-age * 4.0), 0.05) + step(1e-4, b) * 1.4 * exp(-b * 4.0); up = t; gone = 1.0;
  } else if (aWhen.z > 0.5) {      // up in a blink, each its own height and lean; then slowly down
    float k = smoothstep(0.0, 0.07 + 0.05 * own, age) * smoothstep(life, life * 0.45, age); float tall = min(r, 0.13) * (0.75 + 0.75 * own), t = aSet.y + 1.0; on = turn * position.xz * r * (1.25 - 0.95 * t) * 0.62 + way * r * (0.30 + 0.62 * t * (0.5 + 0.5 * own));
    vec2 nn = turn * normal.xz;
    at = vec3(aAt.x + on.x, aAt.y + t * tall - tall * 1.08 * (1.0 - k) - 0.004, aAt.z + on.y); n = normalize(vec3(way.x + nn.x, 0.35 + 0.7 * normal.y, way.y + nn.y)); heat = exp(-age * 3.2); up = t;
  } else {      // each piece has sunk by its middle and stands up at its rim, and knocks as it does; and settles back
    float k = smoothstep(0.0, 0.05, age) * gone, knock = exp(-age * 9.0) * sin(age * 40.0 + own * 6.0); on = turn * (position.xz * 0.985 + aWay.xy * 0.02) * r; float out_ = dot(position.xz, aWay.xy); at = vec3(aAt.x + on.x, aAt.y + 0.0025 + (0.075 * (0.5 + own) + 0.05 * knock) * (out_ - 0.42) * r * k * step(-0.5, aSet.y) + aSet.y * 0.02, aAt.z + on.y); at.y = mix(aAt.y - 0.004, at.y, k); n = normalize(vec3(-way.x * 0.12 * own, 1.0, -way.y * 0.12 * own)); if (aSet.y < -0.5) n = normalize(vec3(way.x, 0.1, way.y)); heat = exp(-age * 0.7) * k; up = 1.0;
  }
  if (age > life + (aWhen.z > 1.5 ? 0.55 : 0.0) || age < 0.0) at = vec3(aAt.xyz) - vec3(0.0, 1.0, 0.0);
  vAt = at; vN = n; vHow = vec4(aSet.z, heat, own, up * gone); vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
const FRAG = `${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uBlack, uHot; varying vec3 vAt, vN; varying vec4 vHow; varying float vHaze;
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(cameraPosition - vAt); vec4 a = texture2D(uNoise, vAt.xz * 7.0 + vAt.y * 5.0), b = texture2D(uNoise, vec2(vAt.x + vAt.z, vAt.y * 2.0) * 17.0); n = normalize(n + (vec3(a.g, b.g, a.b) - 0.5) * 0.6);
  vec3 col = uBlack * (0.55 + 0.7 * a.g + 0.5 * b.r), j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d = dot(j, j);
  col *= (mix(uUnder, uSky, n.y * 0.5 + 0.5) * 0.7 + uMoon * max(0.0, dot(n, uMoonDir) + 0.1)) * 1.6 + uJellyColor * uJellyLight * 1.3 / (d + 0.014) * max(0.15, dot(n, j / sqrt(d)));
  float edge = smoothstep(0.80, 0.98, vHow.x + 0.18 * (b.g - 0.5)); col *= 1.0 - 0.75 * edge; col += uHot * vHow.y * (edge * 1.6 + 0.8 * (1.0 - smoothstep(0.0, 0.035, abs(a.r - 0.5))) * (1.0 - 0.7 * vHow.w) + 0.7 * exp(-5.0 * vHow.w) * step(0.001, vHow.w) + 0.2 * pow(1.0 - abs(dot(n, v)), 3.0) * vHow.w);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// six pieces that make a six-sided top between them, each a slab with its own way out
let shape = null;
function pieces() {
  const p = [], n = [], way = [], set = [], ix = []; let count = 0;
  for (let k = 0; k < 6; k++) {
    const a = (30 + 60 * k) * PI / 180, b = a + PI / 3, m = a + PI / 6, own = (k * 0.618 + 0.21) % 1, C = [[0, 0], [cos(a), sin(a)], [cos(b), sin(b)]], mid = [cos(m) * 0.58, sin(m) * 0.58], put = (x, z, nx, ny, nz, h, e) => { p.push(x, 0, z); n.push(nx, ny, nz); way.push(cos(m), sin(m), own); set.push(0, h, e); return count++; };
    const o = put(mid[0], mid[1], 0, 1, 0, 0, 0), top = C.map(([x, z]) => put(x, z, 0, 1, 0, 0, 1)); ix.push(o, top[1], top[0], o, top[2], top[1], o, top[0], top[2]);
    for (let q = 0; q < 3; q++) { const [ax, az] = C[q], [bx, bz] = C[(q + 1) % 3], nx = bz - az, nz = ax - bx, l = sqrt(nx * nx + nz * nz), s = [put(ax, az, nx / l, 0, nz / l, 0, 0.8), put(bx, bz, nx / l, 0, nz / l, 0, 0.8), put(ax, az, nx / l, 0, nz / l, -1, 0), put(bx, bz, nx / l, 0, nz / l, -1, 0)]; ix.push(s[0], s[1], s[2], s[2], s[1], s[3]); }
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aWay', new THREE.Float32BufferAttribute(way, 3)); g.setAttribute('aSet', new THREE.Float32BufferAttribute(set, 3)); g.setIndex(ix); return g;
}

export class Stone {
  constructor(world, holder) {
    this.uniforms = world.uniforms; const g = (shape ||= pieces()).clone(); this.at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage); this.when = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAt', this.at); g.setAttribute('aWhen', this.when); g.instanceCount = MOST;
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'holdfast stone', side: THREE.DoubleSide, uniforms: { ...world.uniforms, uHot: { value: hostile('holdfast').clone().convertSRGBToLinear() } }, vertexShader: VERT, fragmentShader: FRAG })); m.name = 'holdfast stone'; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; holder.add(m); this.clear();
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
  clear() { this.next = 0; this.till = -1; this.when.array.fill(-1e3); this.when.needsUpdate = true; this.mesh.visible = false; }
  put(x, y, z, r, secs, kind) { const i = this.next++ % MOST, t = this.uniforms.uT.value; this.at.setXYZW(i, x, y, z, r); this.when.setXYZW(i, t, secs, kind, kind ? (i * 1.7) % TAU : 0); this.at.needsUpdate = this.when.needsUpdate = true; this.till = Math.max(this.till, t + secs); this.mesh.visible = true; return i; }
  crack(x, y, z, r, secs) { this.put(x, y, z, r, secs, 0); }
  stand(x, y, z, r, tall) { return this.put(x, y, z, r, 30, 2 + tall); }
  fell(i) { this.when.array[i * 4 + 1] = min(this.when.array[i * 4 + 1], this.uniforms.uT.value - this.when.array[i * 4]); this.when.needsUpdate = true; }
  // a wide circle is filled with several, none so tall that it hides you
  spike(x, y, z, r) { const n = r > 0.13 ? min(6, 2 + ((r / 0.09) ** 2 / 2 | 0)) : 0, s = n ? r * 0.5 : r; this.put(x, y, z, s, 0.9 + min(0.5, r), 1); for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.4, d = r * 0.62; this.put(x + sin(a) * d, y, z + cos(a) * d, s * (0.8 + 0.3 * ((i * 0.618) % 1)), 0.9 + min(0.5, r), 1); } }
  update() { if (this.mesh.visible && this.uniforms.uT.value > this.till) this.mesh.visible = false; }
}

// what it breathes: walls of brine, one behind the other, that run out from its nose over everything and higher than a jelly jumps, with a hole behind each column that still stands.
// position: x -1..1 across it, y 0..1 up, z which of them. uFrom: its nose, how strong; uFan: which way, half how wide (rad), how far (m), how far it has got; uDry: the columns, 1 if there is one
const WALLS = 6, DRY = 4, SPRAY = [`${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uLand; uniform vec4 uFrom, uFan; uniform float uTall; varying vec3 vQ, vAt;
void main() {
  float go = fract(position.z + uT * 2.1), d = 0.05 + go * uFan.z * uFan.w, a = uFan.x + position.x * uFan.y * (1.0 + 0.05 * sin(uT * 30.0 + position.z * 40.0)), rough = 0.86 + 0.14 * sin(position.x * 9.0 + position.z * 31.0 + uT * 11.0); vec2 on = uFrom.xz + vec2(sin(a), cos(a)) * d;
  float ground = texture2D(uLand, onMap(on)).r, base = mix(uFrom.y - 0.02, max(ground, uFrom.y - 0.25), smoothstep(0.0, 0.22, d)); vAt = vec3(on.x, base + position.y * mix(0.05, uTall * rough, smoothstep(0.0, 0.5, d)), on.y); vQ = vec3(position.xy, go);
  vec4 mv = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`, `${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec4 uFrom, uFan, uDry[${DRY}]; uniform vec2 uShade; uniform vec3 uHot, uSalt; varying vec3 vQ, vAt;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vAt.xz - uFrom.xz), a = vQ.x * uFan.y; vec4 n = texture2D(uNoise, vec2(a * 1.3 + vQ.y * 0.15, r * 0.7 - uT * 2.6 + vQ.y * 0.35)), f = texture2D(uNoise, vec2(a * 4.1, vQ.y * 0.9 - uT * 1.7 + r * 2.0));
  float dry = 1.0; for (int i = 0; i < ${DRY}; i++) { vec2 c = uDry[i].xy - uFrom.xz, w = normalize(c), q = vAt.xz - uDry[i].xy; float on = dot(q, w), by = abs(q.x * w.y - q.y * w.x); dry *= 1.0 - uDry[i].z * smoothstep(0.0, 0.05, on) * smoothstep(uShade.y + 0.14, uShade.y, on) * smoothstep(uShade.x * 1.15, uShade.x * 0.8, by); }
  float body = smoothstep(0.42, 0.85, n.g * 0.7 + f.b * 0.45 + 0.3 * (1.0 - vQ.y)), al = body * smoothstep(1.0, 0.45, vQ.y) * smoothstep(1.0, 0.86, abs(vQ.x)) * smoothstep(0.0, 0.1, vQ.z) * smoothstep(1.0, 0.75, vQ.z) * dry * uFrom.w * 0.5;
  vec3 to = uJ + vec3(0.0, 0.05, 0.0) - cameraPosition, by = vAt - cameraPosition; float k = clamp(dot(by, to) / dot(to, to), 0.0, 1.15); al *= mix(0.12, 1.0, smoothstep(0.05, 0.24, distance(by, to * k))) * smoothstep(0.15, 0.55, length(by));      // (you are never lost behind it)
  vec3 col = mix(uHot * 1.1, uSalt, smoothstep(0.35, 0.8, f.g + 0.25 * (1.0 - vQ.y))) * (0.55 + 0.6 * n.b); gl_FragColor = vec4(col * al, al * 0.75);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`];
export class Brine {
  constructor(world, holder) {
    const p = [], ix = [], X = 28, Y = 5; for (let k = 0; k < WALLS; k++) for (let i = 0; i <= X; i++) for (let j = 0; j <= Y; j++) { p.push(i / X * 2 - 1, j / Y, k / WALLS); if (i && j) { const q = k * (X + 1) * (Y + 1) + i * (Y + 1) + j; ix.push(q - Y - 2, q - 1, q, q - Y - 2, q, q - Y - 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const linear = (c) => ({ value: c.clone().convertSRGBToLinear() }), U = this.uniforms = { ...world.uniforms, uFrom: { value: new THREE.Vector4() }, uFan: { value: new THREE.Vector4() }, uTall: { value: 0.6 }, uShade: { value: new THREE.Vector2() }, uDry: { value: Array.from({ length: DRY }, () => new THREE.Vector4(0, 9, 0, 0)) }, uHot: linear(hostile('holdfast')), uSalt: { value: new THREE.Color(LOOK.color('holdfast-salt', '#e6e2da')) } };
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'holdfast brine', uniforms: U, vertexShader: SPRAY[0], fragmentShader: SPRAY[1], side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.name = 'holdfast brine'; m.frustumCulled = m.visible = false; m.renderOrder = 5; m.userData.noCollide = m.userData.noCameraFade = true; holder.add(m);
  }
  // from its nose `n` along A.yaw, `far` 0..1 of the way out, `k` strong; `cover`: the columns ({ x, z } from `home`)
  blow(n, A, S, far, k, cover, home) { const U = this.uniforms; this.mesh.visible = far > 0 && k > 0.01; U.uFrom.value.set(n.x, n.y, n.z, k); U.uFan.value.set(A.yaw, S.half, S.reach, far); U.uTall.value = S.height * 1.1; U.uShade.value.set(S.wide / 2, S.shade); for (let i = 0; i < DRY; i++) { const c = cover[i]; if (c) U.uDry.value[i].set(home.x + c.x, home.z + c.z, 1, 0); else U.uDry.value[i].z = 0; } }
  stop() { this.mesh.visible = false; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
