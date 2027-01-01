// What the Holdfast does to the rock (src/holdfast.js): a column it has landed on breaks in six and stays so a while, its cracks still hot; and where it gives a hit back
// (its Hold), a clump of the cliff's own columns, snapped off aslant, stands up out of the ground for a moment and goes down again; and where you may hide from its Brine a whole column stands. One draw, none while
// nothing is broken; nothing is allocated in a fight. Brine, below, is what it breathes over them: one draw more, while it does.
//
//   crack(x, y, z, r, secs)   a broken place r m across the middle to a corner, on ground y m high, for secs s
//   spike(x, y, z, r)         broken columns round (x, z), out to r and no taller than that
//   stand(x, y, z, r, tall)   a column up out of the ground, till fell(what stand gave back): it breaks along its six and goes down
import * as THREE from 'three';
import { SHARED } from './jungle-shader.js';
import { LOOK } from './look.js';
import { ROCK } from './coast-sand.js';
import { hostile } from './vfx.js';

const MOST = 96, { sin, cos, PI, min, max, atan2, sqrt } = Math, TAU = PI * 2;
const VERT = `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aWay, aSet; attribute vec4 aAt, aWhen;      // aWay: which way its piece leans, and a number of its own; aSet: -1 and 1 at its outer corners, how high (0 its top .. -1), 1 at a broken edge. aAt: where, how wide; aWhen: when, for how long, 0 a crack, 1 to 1.5 a snapped column and how far it leans (over 1), 2 and more a whole one and how tall (over 2), turned (a snapped one leans that way)
varying vec3 vAt, vN, vOn; varying vec4 vHow; varying vec2 vEdge; varying float vHaze;
void main() {
  float age = uT - aWhen.x, life = aWhen.y, own = aWay.z, r = aAt.w, c = cos(aWhen.w), s = sin(aWhen.w), up, heat; mat2 turn = mat2(c, s, -s, c); vec2 way = turn * aWay.xy, on; vec3 at, n;
  float gone = smoothstep(life, life - 0.5, age);
  if (aWhen.z > 1.5) {      // each of its six its own height; then they lean out, slide and are gone
    float k = smoothstep(0.0, 0.11 + 0.07 * own, age), over = 0.12 * exp(-age * 7.0) * sin(age * 26.0), b = clamp((age - life) / 0.55, 0.0, 1.0), t = aSet.y + 1.0, tall = (aWhen.z - 2.0) * (0.95 + 0.1 * own); on = turn * position.xz * r * (1.04 - 0.07 * t) + way * (0.09 * b + tall * t * b * 0.55);
    at = vec3(aAt.x + on.x, aAt.y - 0.006 + t * tall - tall * 1.05 * (1.0 - k) + over * tall * t - tall * b * b * 1.15, aAt.z + on.y); n = normalize(vec3(turn * normal.xz + way * b * 0.5, normal.y).xzy); heat = max(0.6 * exp(-age * 4.0), 0.05) + step(1e-4, b) * 1.4 * exp(-b * 4.0); up = t; gone = 1.0;
  } else if (aWhen.z > 0.5) {      // up in a blink, each when it will; then slowly down. Its top is broken off aslant, and stepped where its six parted
    float one = fract(sin(aWhen.w * 91.7) * 437.5), k = smoothstep(0.03 * one, 0.08 + 0.06 * one, age) * smoothstep(life, life * 0.5, age), t = aSet.y + 1.0, tall = r * (1.9 + 0.7 * one), cut = one * 40.0; vec2 slant = vec2(cos(cut), sin(cut));
    float high = tall * (1.0 + 0.42 * dot(position.xz, slant) + 0.16 * (own - 0.5)); on = turn * (position.xz * r * (1.0 - 0.06 * t) + vec2((aWhen.z - 1.0) * t * tall, 0.0));
    at = vec3(aAt.x + on.x, aAt.y - 0.006 + t * high - tall * 1.5 * (1.0 - k), aAt.z + on.y); vec3 m = normal.y > 0.5 ? normalize(vec3(-0.42 * 2.5 * slant.x * 0.6, 1.0, -0.42 * 2.5 * slant.y * 0.6)) : normal; n = normalize(vec3(turn * m.xz, m.y).xzy); heat = exp(-age * 2.6); up = t;
  } else {      // each piece has sunk by its middle and stands up at its rim, and knocks as it does; and settles back
    float k = smoothstep(0.0, 0.05, age) * gone, knock = exp(-age * 9.0) * sin(age * 40.0 + own * 6.0); on = turn * (position.xz * 0.985 + aWay.xy * 0.02) * r; float out_ = dot(position.xz, aWay.xy); at = vec3(aAt.x + on.x, aAt.y + 0.0025 + (0.075 * (0.5 + own) + 0.05 * knock) * (out_ - 0.42) * r * k * step(-0.5, aSet.y) + aSet.y * 0.02, aAt.z + on.y); at.y = mix(aAt.y - 0.004, at.y, k); n = normalize(vec3(-way.x * 0.12 * own, 1.0, -way.y * 0.12 * own)); if (aSet.y < -0.5) n = normalize(vec3(way.x, 0.1, way.y)); heat = exp(-age * 0.7) * k; up = 1.0;
  }
  if (age > life + (aWhen.z > 1.5 ? 0.55 : 0.0) || age < 0.0) at = vec3(aAt.xyz) - vec3(0.0, 1.0, 0.0);
  vAt = at; vN = n; vOn = vec3(position.x * r, aSet.y * (aWhen.z > 1.5 ? aWhen.z - 2.0 : r * 3.0), position.z * r) + aAt.xyz; vEdge = vec2(aSet.x, step(0.5, aWhen.z)); vHow = vec4(aWhen.z > 0.5 ? dot(position.xz, aWay.xy) / 0.866 * (aSet.y + 1.0) : aSet.z, heat, own, up * gone); vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
// (the cliff's own rock, lit as it is: coast-rocks.js; and what of its heat is still in it)
const FRAG = `${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${ROCK}
uniform vec3 uHot; varying vec3 vAt, vN, vOn; varying vec4 vHow; varying vec2 vEdge; varying float vHaze;
void main() {
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vAt, n0 = normalize(vN), n = n0; float far = length(eye), px = max(length(dFdx(vOn)), length(dFdy(vOn))); vec3 v = eye / far; gritFrom(vOn, far);
  vec4 a = texture2D(uNoise, vAt.xz * 7.0 + vAt.y * 5.0), b = texture2D(uNoise, vec2(vAt.x + vAt.z, vAt.y * 2.0) * 17.0); float edge = smoothstep(0.80, 0.98, vHow.x + 0.18 * (b.g - 0.5));
  vec3 col = basaltAt(vOn, n, facesOf(n0), fract(vHow.z * 7.3), vEdge.y, max(edge, smoothstep(0.86, 1.0, abs(vEdge.x)) * 0.8) * vEdge.y, px); col *= 1.0 - 0.75 * edge * (1.0 - vEdge.y);
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d = dot(j, j); col *= mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight + uMoon * max(0.0, dot(n, uMoonDir) * 0.92 + 0.04) + uJellyColor * uJellyLight * 1.25 / (d + uJellySoft.x) * mix(uJellySoft.y, 1.0, max(0.0, dot(n, j / sqrt(d + 1e-6))));
  float seam = 1.0 - smoothstep(0.0, 0.035, abs(a.r - 0.5)), foot = exp(-6.0 * vHow.w) * step(0.001, vHow.w); col += uHot * vHow.y * mix(edge * 1.6 + 0.8 * seam, 0.45 * edge * edge + 1.1 * foot + 0.5 * seam * foot, vEdge.y);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// six pieces that make a six-sided top between them, each a slab with its own way out
let shape = null;
function pieces() {
  const p = [], n = [], way = [], set = [], ix = []; let count = 0;
  for (let k = 0; k < 6; k++) {
    const a = (30 + 60 * k) * PI / 180, b = a + PI / 3, m = a + PI / 6, own = (k * 0.618 + 0.21) % 1, C = [[0, 0], [cos(a), sin(a)], [cos(b), sin(b)]], mid = [cos(m) * 0.58, sin(m) * 0.58], put = (x, z, nx, ny, nz, h, e, side = 0) => { p.push(x, 0, z); n.push(nx, ny, nz); way.push(cos(m), sin(m), own); set.push(side, h, e); return count++; };
    const o = put(mid[0], mid[1], 0, 1, 0, 0, 0), top = C.map(([x, z]) => put(x, z, 0, 1, 0, 0, 1)); ix.push(o, top[1], top[0], o, top[2], top[1], o, top[0], top[2]);
    for (let q = 0; q < 3; q++) { const [ax, az] = C[q], [bx, bz] = C[(q + 1) % 3], nx = bz - az, nz = ax - bx, l = sqrt(nx * nx + nz * nz), o1 = q === 1 ? 1 : 0, s = [put(ax, az, nx / l, 0, nz / l, 0, 0.9, -o1), put(bx, bz, nx / l, 0, nz / l, 0, 0.9, o1), put(ax, az, nx / l, 0, nz / l, -1, 0, -o1), put(bx, bz, nx / l, 0, nz / l, -1, 0, o1)]; ix.push(s[0], s[1], s[2], s[2], s[1], s[3]); }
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
  put(x, y, z, r, secs, kind, turn = kind ? (this.next * 1.7) % TAU : 0) { const i = this.next++ % MOST, t = this.uniforms.uT.value; this.at.setXYZW(i, x, y, z, r); this.when.setXYZW(i, t, secs, kind, turn); this.at.needsUpdate = this.when.needsUpdate = true; this.till = Math.max(this.till, t + secs); this.mesh.visible = true; return i; }
  crack(x, y, z, r, secs) { this.put(x, y, z, r, secs, 0); }
  stand(x, y, z, r, tall) { return this.put(x, y, z, r, 30, 2 + tall); }
  fell(i) { this.when.array[i * 4 + 1] = min(this.when.array[i * 4 + 1], this.uniforms.uT.value - this.when.array[i * 4]); this.when.needsUpdate = true; }
  // one in the middle and rings of them round it, leaning out, the outer ones lower: none so tall that it hides you
  spike(x, y, z, r) {
    const secs = 0.9 + min(0.5, r), w = min(0.048, max(0.026, r * 0.27)); this.put(x, y, z, w * 0.95, secs, 1.04);
    for (const [out, n, k] of r > 0.17 ? [[0.40, 6, 0.85], [0.80, 11, 0.94]] : [[0.62, 5, 0.85]]) for (let i = 0; i < n; i++) { const a = (i + 0.35 * sin(i * 2.4 + x * 9)) / n * TAU + out * 3, d = r * out - w * 0.4; this.put(x + sin(a) * d, y, z + cos(a) * d, w * k * (0.85 + 0.3 * ((i * 0.618) % 1)), secs, 1.12 + 0.3 * out, atan2(cos(a), sin(a))); }
  }
  update() { if (this.mesh.visible && this.uniforms.uT.value > this.till) this.mesh.visible = false; }
}

// what it breathes: brine out of its nostrils as its head whips round. One plume after another leaves them, each the way its nose points just then, turned to the camera so it has
// body from anywhere; it spreads as it flies, higher than a jelly jumps, hangs a moment as mist, and leaves a hole behind each column that still stands.
// position: x 0..1 along a plume, y -1..1 across it, z which way it goes (-1..1 of the fan). uFrom: its nose, how strong; uFan: which way, half how wide (rad), how far (m), which way round it goes (1: from -1 to 1);
// uWhen: s since its head set off, s its head takes, and how long after it set off it has breathed out: till then every plume stands, and then they go, from its nose on; uDry: the columns, 1 if there is one
const PLUMES = 20, ROWS = 11, DRY = 4, FLIES = 0.09, SPRAY = [`${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uLand; uniform vec4 uFrom, uFan; uniform vec3 uWhen; uniform float uTall; attribute float aOwn; varying vec4 vQ; varying vec3 vAt;
vec3 along(float s, float a, vec3 nose) {
  float d = 0.012 + s * uFan.z; vec2 on = nose.xz + vec2(sin(a), cos(a)) * d; float floor_ = clamp(texture2D(uLand, onMap(on)).r, uFrom.y - 0.35, uFrom.y - 0.08);      // (it runs into a higher rock, not up it)
 
  return vec3(on.x, mix(nose.y, floor_ + uTall * (0.16 + 0.62 * aOwn), smoothstep(0.0, 0.55, s)) + 0.10 * sin(s * 3.14) * aOwn, on.y);
}
void main() {
  float x = position.z * uFan.w * 0.5 + 0.5, left = uWhen.y * (0.5 - sin(asin(clamp(1.0 - 2.0 * x, -1.0, 1.0)) / 3.0)), age = uWhen.x - left, a = uFan.x + position.z * uFan.y;      // (when its nose went by there: a smoothstep, backwards)
  vec3 nose = uFrom.xyz + vec3(cos(a), 0.0, -sin(a)) * 0.011 * (aOwn > 0.5 ? 1.0 : -1.0), at = along(position.x, a, nose), mid = along(0.5, a, nose), side = cross(normalize(along(1.0, a, nose) - nose), normalize(cameraPosition - mid)), right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); side = normalize(side + right * (dot(side, right) < 0.0 ? -1.0 : 1.0) * smoothstep(0.6, 0.0, length(side)));      // (one way for a whole plume, or it folds over where it passes the camera; one that comes straight at you is as wide as the rest)
  // (no wider than a line where there is none of it yet, or any more: nothing to draw)
  float hang = max(0.0, age - ${FLIES}); at += side * position.y * (mix(0.012, 0.19, pow(position.x, 0.75)) + 0.06 * hang) * step(0.0, age) * step(position.x - 0.15, age / ${FLIES} * 1.3) * step(uWhen.x - uWhen.z, 0.3 * position.x + 0.2); at.y -= 0.12 * hang * hang; vAt = at; vQ = vec4(position.xy, age, aOwn);
  vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`, `${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec4 uFrom, uFan, uDry[${DRY}]; uniform vec2 uShade; uniform vec3 uWhen, uHot, uSalt; varying vec4 vQ; varying vec3 vAt;
void main() {
  #include <logdepthbuf_fragment>
  float s = vQ.x, x = vQ.y, age = vQ.z, own = vQ.w, run = s * uFan.z; if (age < 0.0) discard;
  vec4 n = texture2D(uNoise, vec2(x * 0.16 + own * 3.7, run * 0.55 - age * 3.2)), f = texture2D(uNoise, vec2(x * 0.5 - own * 5.1, run * 1.9 - age * 6.0)); float curl = n.g - 0.5 + 0.6 * (f.b - 0.5);
  float front = min(1.15, age / ${FLIES}), back = (uWhen.x - uWhen.z) / 0.28, there = smoothstep(front, front - 0.14, s + curl * 0.22) * smoothstep(back - 0.05, back + 0.45, s + curl * 0.3) * smoothstep(1.0, 0.82, s + curl * 0.2) * smoothstep(1.0, 0.85, s);
  float mist = smoothstep(1.0, 0.1, abs(x) + curl * 1.1 * s) * (0.15 + 0.16 * n.b) * mix(1.7, 0.8, s) * smoothstep(1.0, 0.7, abs(x)), drops = smoothstep(0.60, 0.74, f.g * 0.75 + n.b * 0.35 - 0.10 * abs(x)) * smoothstep(1.0, 0.8, abs(x));      // (a mist, and drops and threads in it)
  float dry = 1.0; for (int i = 0; i < ${DRY}; i++) { vec2 c = uDry[i].xy - uFrom.xz, w = normalize(c), q = vAt.xz - uDry[i].xy; float on = dot(q, w), by = abs(q.x * w.y - q.y * w.x); dry *= 1.0 - uDry[i].z * smoothstep(0.0, 0.05, on) * smoothstep(uShade.y + 0.14, uShade.y, on) * smoothstep(uShade.x * 1.15, uShade.x * 0.8, by); }
  float thin = smoothstep(0.08, 0.26, age); float al = (mist * mix(1.0, 0.42, thin) + drops * 0.55) * there * dry * uFrom.w;
  vec3 to = uJ + vec3(0.0, 0.05, 0.0) - cameraPosition, by = vAt - cameraPosition; float k = clamp(dot(by, to) / dot(to, to), 0.0, 1.15); al *= mix(0.2, 1.0, smoothstep(0.04, 0.2, distance(by, to * k))) * smoothstep(0.25, 0.8, length(by));      // (you are never lost behind it)
  float lip = smoothstep(front - 0.30, front - 0.02, s + curl * 0.22); vec3 col = mix(uSalt * (0.5 + 0.7 * f.g), uHot * 1.5, clamp(0.75 * lip + 0.34 * thin * smoothstep(0.35, 0.6, n.r) + 0.45 * smoothstep(0.25, 0.0, s) + 0.3 * smoothstep(0.5, 1.0, abs(x)), 0.0, 1.0)); al = clamp(al, 0.0, 0.8); gl_FragColor = vec4(col * al, al * 0.7);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`];
export class Brine {
  constructor(world, holder) {
    const p = [], own = [], ix = []; for (let k = 0; k < PLUMES; k++) for (let i = 0; i <= ROWS; i++) for (const x of [-1, 1]) { p.push(i / ROWS, x, k / (PLUMES - 1) * 2 - 1); own.push((k * 0.618 + 0.3) % 1); if (i && x > 0) { const q = p.length / 3 - 4; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 1)); g.setIndex(ix);
    const linear = (c) => ({ value: c.clone().convertSRGBToLinear() }), U = this.uniforms = { ...world.uniforms, uFrom: { value: new THREE.Vector4() }, uFan: { value: new THREE.Vector4() }, uWhen: { value: new THREE.Vector3() }, uTall: { value: 0.6 }, uShade: { value: new THREE.Vector2() }, uDry: { value: Array.from({ length: DRY }, () => new THREE.Vector4(0, 9, 0, 0)) }, uHot: linear(hostile('holdfast')), uSalt: { value: new THREE.Color(LOOK.color('holdfast-salt', '#e6e2da')) } };
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'holdfast brine', uniforms: U, vertexShader: SPRAY[0], fragmentShader: SPRAY[1], side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.name = 'holdfast brine'; m.frustumCulled = m.visible = false; m.renderOrder = 5; m.userData.noCollide = m.userData.noCameraFade = true; holder.add(m);
  }
  // from its nose `n` along A.yaw, `t` s after its head set off to `side` (1, -1), which takes `sweep` s, breathed out at `stops`; `k` strong; `cover`: the columns ({ x, z } from `home`)
  blow(n, A, S, t, sweep, stops, side, k, cover, home) { const U = this.uniforms; this.mesh.visible = t > 0 && k > 0.01; U.uFrom.value.set(n.x, n.y, n.z, k); U.uFan.value.set(A.yaw, S.half, S.reach, side); U.uWhen.value.set(t, sweep, stops); U.uTall.value = S.height * 1.1; U.uShade.value.set(S.wide / 2, S.shade); for (let i = 0; i < DRY; i++) { const c = cover[i]; if (c) U.uDry.value[i].set(home.x + c.x, home.z + c.z, 1, 0); else U.uDry.value[i].z = 0; } }
  // has it got to (x, z) yet? (as the shader has it: when its nose went by there, and how far out it has flown since)
  over(x, z) { const { uFrom, uFan, uWhen } = this.uniforms, N = uFrom.value, F = uFan.value, W = uWhen.value, dx = x - N.x, dz = z - N.z, a = atan2(dx, dz) - F.x, u = max(0, min(1, atan2(sin(a), cos(a)) / F.y * F.w * 0.5 + 0.5)), left = W.y * (0.5 - sin(Math.asin(1 - 2 * u) / 3)); return W.x >= left + FLIES * min(1, Math.hypot(dx, dz) / F.z); }
  stop() { this.mesh.visible = false; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
