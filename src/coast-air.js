// The Morrowstrand: what is in its air, and what goes from under the jelly's feet. The game's camera looks steeply down at a piece of ground hardly two metres
// wide, so all of this happens low and close by, and all of it goes one way: in off the sea with the one wind (jungle-wind.js), inland, to be the jungle's rain.
//
//   the haar     long low ribbons of sea mist that come in over the sand and the water. They lie in what is low, so the high grounds stand up out of them; and they part round the jelly
//   the lights   what is let go of at the Well: small dim bells of light with a few threads under them, going inland over the jelly's head all night, each with its own faint light on the ground under it.
//                One that comes by the jelly brightens and goes round it; by a bug they go dim
//   the flock    some dozens of very small birds that fly as one. It wheels out over the sea, and every half minute or so comes in low across the strand, turns, showing its pale side all at
//                once, and goes out again. It opens round the jelly, and scatters from a landing. It never crosses a fight
//   the hoppers  what lives in the sand: it goes from under the jelly's feet in little leaps, and now and then by itself. On wet sand it is sparks of the sea's own fire that go
//   the voices   every few seconds something is heard, and never the same twice running: a bird a long way off, wet sand ticking as it dries, a gust going by, and each high ground's answer to the wind
//                (coast-sound.js has what each is)
//
// (The sand that smokes along the ground in a gust is drawn by the ground itself, coast-sand.js `uBlown`.) None of it harms or helps, and all of it steps back while a bug is near the jelly; in an Elite's fight, or the Boss's, its voices are still.
// What drifts is kept within REACH of what the camera looks at and is faded out before the edge of that, so nothing is ever seen to come or go. Costs: four draws, and one upload each.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { juice } from './juice.js';
import { rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { SKY } from './coast-horizon.js';
import { FLAT } from './coast-land.js';
import { TAU, clamp, ease, many, mix, wrap } from './coast-walk.js';

const REACH = 2.6, AHEAD = 0.45;                     // m round what the camera looks at in which things drift, and how far ahead of the jelly that is
const STEP = 1 / 30, KEPT = 48;                      // the flock's way: a point of it every STEP s, and how many are remembered
const FLOCK = { span: 0.046, sea: 1.15, over: 0.95, lag: 0.85, first: 5, every: [24, 40], clear: 1.1 };    // m from wing tip to wing tip; m/s out at sea and over the sand; s from its first bird to its last; s to the first crossing, and from one to the next; m a bug must be off for it to come
const HOPPERS = 44;
const thin = { depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

const AIR = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform highp sampler2D uLand; uniform vec4 uMid;      // uMid: the middle of what the camera looks at (x, z), how far round it anything is drawn, and how much of it all there is just now
attribute vec4 aPart; varying vec4 vOn; varying vec3 vAt; varying float vAir;
${SHARED}
float land(vec2 p) { return texture2D(uLand, onMap(p)).r; }
float within(vec2 p) { return smoothstep(uMid.z, uMid.z * 0.68, distance(p, uMid.xy)); }
// it thins out before the lens, and on the line from there to the jelly
float clearOf(vec3 at) {
  vec3 mid = at - uJ - vec3(0.0, 0.05, 0.0), look = cameraPosition - uJ; float along = clamp(dot(mid, look) / dot(look, look), 0.0, 1.0);
  return (1.0 - 0.9 * smoothstep(0.2, 0.08, distance(mid, look * along))) * smoothstep(0.12, 0.34, distance(at, cameraPosition));
}
vec3 X() { return vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); }
vec3 Y() { return vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); }
// (near: how much nearer to the eye it is held than it is, for what lies on bumpy ground, m)
void put(vec3 at, float near) { vAt = at; vec4 mvPosition = viewMatrix * vec4(at, 1.0); vAir = hazeAt(-mvPosition.z); mvPosition.xyz *= 1.0 - min(0.3, near / length(mvPosition.xyz)); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}
`, HEAD = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vOn; varying vec3 vAt; varying float vAir; uniform vec4 uMid;
${SHARED}
${SKY}
vec3 lightHere(float up) { vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; return mix(uUnder, uSky, up) * uNight + uMoon * 0.55 * (1.0 + 0.35 * uDawn) + uJellyColor * uJellyLight * 1.1 / (dot(j, j) + 0.03); }
`, OUT = /* glsl */`
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * solid);
}`;

// --- their shapes: position, and aPart: which part it is, and what else its shader wants
class Cut {
  constructor() { this.at = []; this.part = []; this.ix = []; }
  put(x, y, z, ...part) { this.at.push(x, y, z); this.part.push(part[0] ?? 0, part[1] ?? 0, part[2] ?? 0, part[3] ?? 0); return this.at.length / 3 - 1; }
  tri(...p) { this.ix.push(...p); return this; }
  // n x m squares, x and y -1..1
  net(n, m, ...part) { for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const q = this.put(i / n * 2 - 1, j / m * 2 - 1, 0, ...part); if (i && j) this.tri(q - n - 2, q - n - 1, q, q - n - 2, q, q - 1); } return this; }
  done() { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 4)); g.setIndex(this.ix); return g; }
}
// a bird, one from wing tip to wing tip, its head at +x: aPart 0 its body, 1 a wing, 2 the shade it throws on the ground
function birdCut() {
  const S = new Cut(), b = [[0.36, 0], [0.24, 0.02], [0.08, 0.042], [-0.14, 0.03], [-0.33, 0.034], [-0.33, -0.034], [-0.14, -0.03], [0.08, -0.042], [0.24, -0.02]].map(([x, z]) => S.put(x, 0, z, 0)); for (let i = 1; i < b.length - 1; i++) S.tri(b[0], b[i], b[i + 1]);
  for (const s of [-1, 1]) { const w = [[0.13, 0.02], [-0.05, 0.02], [0.17, 0.15], [0.05, 0.16], [0.13, 0.29], [0.05, 0.3], [-0.07, 0.5]].map(([x, z]) => S.put(x, 0.012, z * s, 1)); for (let i = 0; i < 5; i++) i % 2 ? S.tri(w[i], w[i + 2] ?? w[6], w[i + 1]) : S.tri(w[i], w[i + 1], w[i + 2]); }
  return S.net(1, 1, 2).done();
}

const MIST_V = /* glsl */`${AIR}
attribute vec4 aHead, aHow;      // its middle (x, z), half as long, how much of it there is; half as wide, its number, how far it has come, how high it lies
varying float vRun;
void main() {
  vec2 w = uWind.xy, n = vec2(-w.y, w.x); float t = position.y, x = position.x; vec2 p = aHead.xy + w * t * aHead.z;
  p += n * (0.75 * (texture2D(uNoise, p * 0.13 + aHow.y * 0.31).r - 0.5) + 0.16 * (texture2D(uNoise, p * 0.4 - w * uT * 0.01).a - 0.5));
  p += n * x * aHow.x * (0.55 + 0.45 * cos(t * 1.57)) * (0.7 + 0.8 * texture2D(uNoise, p * 0.3 + aHow.y).g);
  vec2 o = p - uJ.xz; float r = length(o) + 1e-4, beside = exp(-r * r / 0.034); p += o / r * 0.13 * beside;      // (it opens round the jelly)
  float here = land(p), over = max(here, 0.5 * (land(p - w * 0.16) + land(p + w * 0.16))), y = max(over, 0.0) + aHow.w + 0.02 * (texture2D(uNoise, p * 0.5 - w * uT * 0.03).r - 0.5);
  // it lies in what is low: a high ground stands up out of it, and it goes down no cliff
  float low = smoothstep(0.52, 0.3, here), sheer = smoothstep(1.5, 0.6, abs(land(p + w * 0.05) - land(p - w * 0.05)) * 10.0);
  vec3 at = vec3(p.x, y, p.y); vOn = vec4(x, t, aHow.y, aHead.w * uMid.w * low * sheer * within(p) * clearOf(at) * (1.0 - 0.75 * beside) * smoothstep(1.0, 0.55, abs(t))); vRun = aHow.z + t * aHead.z; put(at, 0.02);
}`;
const MIST_F = /* glsl */`${HEAD}
varying float vRun; uniform vec3 uHaar; uniform float uHaarThick;
void main() {
  #include <logdepthbuf_fragment>
  float x = vOn.x, s = vOn.z * 7.0, solid = 1.0, soft = 1.0 - x * x;
  // torn, and drawn out along its way; what is in it goes a little faster than it does
  float broad = texture2D(uNoise, vec2(vRun * 0.17 - uT * 0.006, x * 0.13 + s)).r, some = texture2D(uNoise, vec2(vRun * 0.42 - uT * 0.017, x * 0.2 + s * 1.7)).g, fine = texture2D(uNoise, vec2(vRun * 1.1 - uT * 0.03, x * 0.42 + s * 0.3)).b;
  float a = smoothstep(0.3, 0.78, broad * 0.5 + some * 0.36 + fine * 0.14 + 0.3 * (soft - 0.62)) * soft * vOn.w * uHaarThick * (1.0 - 0.6 * vAir); if (a < 0.004) discard; a = min(a, 0.62);
  vec3 col = uHaar * (lightHere(0.9) * 0.95 + (uRose * 0.25 + uApricot * 0.15) * uDawn) + texture2D(uGlowMap, onMap(vAt.xz)).rgb * uEmit * 0.5;${OUT}`;

const LIGHT_V = /* glsl */`${AIR}
attribute vec4 aWhere, aHow;      // where, how big; its number, how bright, how high the ground under it is, how it leans (across the picture)
void main() {
  vec2 q = position.xy; vec3 at = aWhere.xyz; float own = aHow.x, on = aHow.y * within(at.xz) * uMid.w, up = at.y - aHow.z;
  if (aPart.x > 0.5) { float r = 0.05 + 0.32 * up; vec2 p = at.xz + q * r; vOn = vec4(q, 1.0, on * 0.024 / (r + 0.01)); at = vec3(p.x, max(land(p), 0.0) + 0.002, p.y); vOn.w *= smoothstep(0.2, 0.05, abs(at.y - aHow.z)); vAir = own; put(at, 0.03); return; }      // (its light on what is under it: wider and fainter the higher it is)
  float draw = pow(0.5 + 0.5 * sin(uT * (1.3 + 0.7 * own) + own * 40.0), 3.0); q.x *= 1.0 - 0.14 * draw * step(0.0, q.y); q.x += aHow.w * (1.0 - q.y) * 0.35;
  on *= smoothstep(0.1, 0.3, distance(at, cameraPosition)); at += (X() * q.x + Y() * q.y) * aWhere.w; vOn = vec4(position.xy, 0.0, on * (0.75 + 0.45 * draw)); float n = own; put(at, 0.0); vAir = n;
}`;
const LIGHT_F = /* glsl */`${HEAD}
uniform vec3 uGone, uDeepLight; uniform float uGoneLit;
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = vOn.xy; float a = 1.0, solid = 0.0, r = length(q), own = vAir; vec3 col = mix(uDeepLight, uGone, 0.15 + 0.35 * own) * uEmit * uGoneLit;
  if (vOn.z > 0.5) { if (r > 1.0) discard; float grain = texture2D(uNoise, vAt.xz * 6.0).g; a = (1.0 - r) * (1.0 - r) * vOn.w * (0.6 + 0.8 * grain); }
  else {
    // a dome with a pale rim, open below; three threads that trail and wave; and a little air round it that is lit
    vec2 e = vec2(q.x, (q.y - 0.28) * 1.1) / 0.42; float l = length(e), dome = smoothstep(1.0, 0.72, l) * smoothstep(-0.35, 0.02, e.y), body = dome * (0.34 + 0.75 * smoothstep(0.25, 0.95, l) + 0.5 * smoothstep(0.3, 0.0, abs(e.y + 0.05)) * smoothstep(1.0, 0.6, abs(e.x)));
    float down = clamp((0.24 - q.y) / 1.2, 0.0, 1.0), hair = 0.0; for (int i = 0; i < 3; i++) { float k = float(i) - 1.0, x = q.x - k * 0.2 * (1.0 - 0.3 * down) - 0.13 * down * sin(q.y * 4.0 + uT * 1.4 + k * 1.7 + own * 30.0); hair += smoothstep(0.075, 0.0, abs(x)); } hair *= smoothstep(0.0, 0.08, down) * (1.0 - down) * (1.0 - down) * 0.42;
    a = (body + hair + 0.16 * (1.0 - r) * step(r, 1.0) * (1.0 - r)) * vOn.w;
  }
  a *= 1.0 - hazeAt(distance(cameraPosition, vAt)); if (a < 0.004) discard;${OUT.replace('vec4(gl_FragColor.rgb * a,', 'vec4(gl_FragColor.rgb * min(a, 1.4),')}`;

const BIRD_V = /* glsl */`${AIR}
attribute vec4 aWhere, aGo, aHow;      // where, how big; which way, how steeply, how far it leans, its beat; its number, how high the ground under it is
varying vec3 vN;
void main() {
  vec3 p = position, at = aWhere.xyz; vOn = vec4(aPart.x, 0.0, aHow.x, smoothstep(0.1, 0.24, distance(at, cameraPosition))); float s = sin(aGo.x), c = cos(aGo.x); vN = vec3(0.0, 1.0, 0.0);
  if (aPart.x > 1.5) {      // (its shade: thrown a good way down the light, and soft)
    float up = max(0.0, at.y - aHow.y); vec2 q = at.xz - uMoonDir.xz / uMoonDir.y * min(up, 0.12) * 0.4 + p.xy * aWhere.w * (0.42 + 1.2 * up); vOn = vec4(2.0, p.xy, (1.0 - smoothstep(0.25, 0.5, up)) * within(at.xz) * uMid.w); vOn.x = 2.0; at = vec3(q.x, max(land(q), 0.0) + 0.002, q.y); put(at, 0.02); return;
  }
  float w = abs(p.z), flap = sin(aGo.w), open_ = 1.0 - 0.12 * max(0.0, -flap); if (aPart.x > 0.5) { p.y += (w - 0.03) * (0.12 + 0.75 * flap) - w * w * 0.35 * flap; p.x -= 0.1 * w * abs(flap); p.z *= open_; vN = normalize(vec3(0.0, 1.0, -sign(p.z) * (0.12 + 0.6 * flap))); }
  float a = sin(aGo.z), b = cos(aGo.z); p = vec3(p.x, p.y * b + p.z * a, p.z * b - p.y * a); vN = vec3(vN.x, vN.y * b + vN.z * a, vN.z * b - vN.y * a); p.y += p.x * aGo.y;
  p = vec3(p.x * s + p.z * c, p.y, p.x * c - p.z * s); vN = vec3(vN.x * s + vN.z * c, vN.y, vN.x * c - vN.z * s); vOn.y = smoothstep(0.35, 0.95, abs(aGo.z)); put(at + p * aWhere.w, 0.0);
}`;
const BIRD_F = /* glsl */`${HEAD}
uniform vec3 uBack, uBelly; varying vec3 vN;
void main() {
  #include <logdepthbuf_fragment>
  float a = vOn.w, solid = 1.0; vec3 col;
  if (vOn.x > 1.5) { float r = length(vOn.yz); if (r > 1.0) discard; a *= 0.34 * (1.0 - r) * (1.0 - r * r); col = vec3(0.0); }
  else { vec3 v = normalize(cameraPosition - vAt), n = normalize(vN); float under = step(dot(n, v), 0.0); if (under > 0.5) n = -n;
    // dark as the wet sand from above; and as it leans over, its white side shows
    float pale = max(under, vOn.y); col = mix(uBack, uBelly, pale) * (0.85 + 0.3 * vOn.z) * (lightHere(n.y * 0.5 + 0.5) + uMoon * max(0.0, dot(n, uMoonDir)) * 0.7); col = mix(col, hazeOf(-v), vAir); }${OUT}`;

const BIT_V = /* glsl */`${AIR}
attribute vec4 aWhere, aHow;      // where, how big; a spark (1) or not, its number, how high the ground under it is, how much of it there is
void main() {
  vec2 q = position.xy; vec3 at = aWhere.xyz; float up = at.y - aHow.z; vOn = vec4(q, aPart.x + 2.0 * aHow.x, aHow.w);
  if (aPart.x > 0.5) { vec2 p = at.xz + q * aWhere.w * (0.8 + 14.0 * up); vOn.w *= (aHow.x > 0.5 ? 0.5 : 0.55) / (1.0 + 26.0 * up); at = vec3(p.x, max(land(p), 0.0) + 0.0015, p.y); put(at, 0.012); return; }
  float turn = aHow.y * 6.28 + up * 60.0, s = sin(turn), c = cos(turn); if (aHow.x < 0.5) q = mat2(c, s, -s, c) * (q * vec2(1.0, 0.55)); put(at + (X() * q.x + Y() * q.y) * aWhere.w, 0.006);
}`;
const BIT_F = /* glsl */`${HEAD}
uniform vec3 uHopper, uFireLow;
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = vOn.xy; float r = length(q), kind = vOn.z, a = vOn.w, solid = 1.0; if (r > 1.0) discard; vec3 col;
  if (kind > 2.5) { col = uFireLow * uEmit * 0.4; a *= (1.0 - r) * (1.0 - r); solid = 0.0; }              // a spark's light on the wet
  else if (kind > 1.5) { col = uFireLow * uEmit * 0.75; a *= (1.0 - r) * (1.0 - r) + 0.8 * smoothstep(0.35, 0.0, r); solid = 0.0; }
  else if (kind > 0.5) { col = vec3(0.0); a *= (1.0 - r); }                                                // a hopper's shade
  else { col = uHopper * (0.75 + 0.5 * smoothstep(-0.6, 0.6, q.y)) * lightHere(0.9) * (1.0 - 0.35 * smoothstep(0.2, 0.0, abs(fract(q.x * 2.2) - 0.5))); a *= smoothstep(1.0, 0.75, r); }
  a *= 1.0 - vAir;${OUT}`;

export class Air {
  constructor(ctx) {
    const { root, land, swell, weave, uniforms, wind, seed } = ctx; Object.assign(this, { land, swell, weave, wind, seed, name: 'air' });
    const [ribbons, thick] = LOOK.nums('coast-air-mist-look', [12, 0.6]), [lights, bright] = LOOK.nums('coast-air-light-look', [30, 0.5]), birds = LOOK.num('coast-air-flock', 40), c = (n, d) => ({ value: lit('coast-air-' + n, d) });
    this.mid = new THREE.Vector4(0, 0, REACH, 1); this.x = this.z = 0;       // what the camera looks at
    const own = this.own = { ...uniforms, uMid: { value: this.mid }, uHaar: c('mist', '#8a9ab8'), uHaarThick: { value: thick }, uGone: c('light', '#b9d8e2'), uGoneLit: { value: bright }, uBack: c('bird', '#4a4750'), uBelly: c('bird-under', '#b9bcc4'), uHopper: { value: lit('coast-hopper', '#8f8a80') } };
    this.haar = Array.from({ length: ribbons }, () => ({})); this.lights = Array.from({ length: lights }, () => ({})); this.birds = Array.from({ length: birds }, () => ({})); this.bits = Array.from({ length: HOPPERS }, () => ({ life: 0 })); this.bit = 0;
    this.of = {
      mist: many(root, 'coast haar', new Cut().net(3, 18).done(), ['aHead', 'aHow'], ribbons, own, MIST_V, MIST_F, 3.2, thin), lights: many(root, 'coast lights', new Cut().net(1, 1, 1).net(1, 1, 0).done(), ['aWhere', 'aHow'], lights, own, LIGHT_V, LIGHT_F, 4.2, thin),
      flock: many(root, 'coast flock', birdCut(), ['aWhere', 'aGo', 'aHow'], birds, own, BIRD_V, BIRD_F, 3.5, thin), bits: many(root, 'coast hoppers', new Cut().net(1, 1, 1).net(1, 1, 0).done(), ['aWhere', 'aHow'], HOPPERS, own, BIT_V, BIT_F, 2, thin),
    };
    // where the flock wheels: out past the breakers, on each of the three sides that are sea
    this.sites = [[-4.7, -1.7], [-4.7, 1.7], [-1.9, 4.7], [0.9, 4.8], [-1.9, -4.7], [0.6, -4.8]].map(([u, v]) => land.put(u, v)); this.was = new Float32Array(KEPT * 5);
    this.sleep();
    bus.on('land', ({ pos, drop }) => { this.kick(pos.x, pos.y, pos.z, 3 + Math.round(18 * Math.min(0.5, drop))); if (Math.hypot(pos.x - this.lead.x, pos.z - this.lead.z) < 1.2) this.lead.fright = 1; });
  }

  // a new night, from its beginning
  sleep() {
    const r = this.random = rng(this.seed * 97 + 11); this.t = 0; this.calm = 1; this.near = this.fight = false; this.slow = 0; this.idle = 0.4; this.moved = 0; this.say = 1.6; this.last = ''; this.rested = {};
    for (const h of this.haar) this.lay(h, true); for (const l of this.lights) this.loose(l, true); for (const b of this.bits) b.life = 0;
    const [x, z] = this.sites[0], L = this.lead = { x, y: 0.4, z, yaw: r() * TAU, turn: 0, bank: 0, vy: 0, v: FLOCK.sea, site: 0, side: 1, flip: 3, mode: 'sea', way: [], wait: FLOCK.first, fright: 0, burst: 0,      // (fright: how scared they are just now; burst: how far apart that has thrown them)
      left: 0, n: 0, heard: false };
    this.birds.forEach((b, i) => { const a = r() * TAU, d = Math.sqrt(r()); Object.assign(b, { lag: FLOCK.lag * (i / this.birds.length) ** 0.8, out: 0.2 * d * Math.cos(a), up: 0.07 * d * Math.sin(a), own: r(), beat: r() * TAU, x, y: 0.4, z, ground: 0, px: 0, pz: 0 }); });
    for (let i = 0; i < KEPT; i++) this.fly(STEP); L.wait = FLOCK.first;
  }
  reset(P) { this.x = P.x; this.z = P.z; for (const h of this.haar) this.lay(h, true); for (const l of this.lights) this.loose(l, true); this.jx = P.x; this.jz = P.z; }

  // a place for one of them: across the middle from where it left (x, z), just outside what is drawn, `wide` to either side
  across(x, z, far, wide) { const dx = this.x - x, dz = this.z - z, d = Math.hypot(dx, dz) || 1, side = (this.random() * 2 - 1) * wide, back = Math.sqrt(far * far - side * side); return [this.x + (dx * back - dz * side) / d, this.z + (dz * back + dx * side) / d]; }
  // a ribbon of mist: anywhere near by (to begin with), or over there
  lay(h, anywhere) {
    const r = this.random, { wind } = this, long = 0.95 + 0.75 * r(), side = (r() * 2 - 1) * 2.3, back = (r() * 2 - 1) * (REACH + long), [x, z] = anywhere ? [this.x + wind.x * back - wind.z * side, this.z + wind.z * back + wind.x * side] : this.across(h.x, h.z, (REACH + long) * 0.99, 2.3);
    Object.assign(h, { x, z, long, wide: 0.15 + 0.2 * r(), own: r(), run: r() * 9, high: 0.02 + 0.05 * r(), pace: 0.1 + 0.07 * r() });
  }
  // one of the lights: near the Well more of them come up out of it
  loose(l, anywhere) {
    const r = this.random, { wind } = this, a = r() * TAU, d = REACH * Math.sqrt(r()), well = !anywhere && Math.hypot(this.x, this.z) < 1.5 && r() < 0.5; let x = this.x + Math.cos(a) * d, z = this.z + Math.sin(a) * d;
    if (well) { x = Math.cos(a) * 0.25; z = Math.sin(a) * 0.25; } else if (!anywhere) [x, z] = this.across(l.x, l.z, REACH * 0.99, 1.9);
    Object.assign(l, { x, z, over: well ? 0.01 : 0.07 + 0.24 * r() * r() + 0.04 * r(), rise: well ? 0.12 + 0.25 * r() : 0, vx: wind.x * 0.05, vz: wind.z * 0.05, own: r(), size: 0.011 + 0.0065 * r(), on: well ? 0 : 1, lift: 0, y: Math.max(0, this.land.at(x, z)) }); l.ground = l.y; l.y += l.over;
  }

  update(dt, { player, bugs, camera, low }) {
    const P = player.position, e = camera.matrixWorld.elements, fx = -e[8], fz = -e[10], fl = Math.hypot(fx, fz) || 1; this.x = P.x + fx / fl * AHEAD; this.z = P.z + fz / fl * AHEAD; this.mid.x = this.x; this.mid.y = this.z;
    if (this.jx === undefined || Math.hypot(P.x - this.jx, P.z - this.jz) > 1) this.reset(P);      // (it has been put somewhere else)
    if (dt > 0) {
      dt = Math.min(dt, 0.05); this.t += dt;
      if ((this.slow -= dt) <= 0) { this.slow = 0.15; this.fight = bugs.some((b) => !b.dead && (b.boss || b.proxy?.awake)); this.near = this.fight || bugs.some((b) => !b.dead && !b.proxy && Math.hypot(b.pos.x - P.x, b.pos.z - P.z) < FLOCK.clear); }      // (fight: an Elite's, awake, or the Boss's, wherever it stands)
      this.calm += ((this.near ? 0.55 : 1) - this.calm) * ease(1.2, dt); this.mid.w = this.calm;
      this.drift(dt, P); this.fly(dt, P); this.leap(dt, P, player); this.speak(dt, P);
    }
    this.show(low, e);
  }

  drift(dt, P) {
    const { wind, land, weave } = this;
    for (const h of this.haar) {
      const go = h.pace * (0.7 + 1.1 * wind.at(h.x, h.z)); h.x += wind.x * go * dt; h.z += wind.z * go * dt; h.run += go * dt;
      if (Math.hypot(h.x - this.x, h.z - this.z) > REACH + h.long) this.lay(h);
    }
    for (const l of this.lights) {
      const g = wind.at(l.x, l.z), own = l.own * 40, dx = l.x - P.x, dz = l.z - P.z, d = Math.hypot(dx, dz) + 1e-4, by = smooth(0.34, 0.1, d) * smooth(0.5, 0.3, l.y - P.y), sick = weave.read(weave.fear, l.x, l.z);
      const s = 0.03 * Math.sin(this.t * 0.5 + own), wx = wind.x * (0.045 + 0.09 * g) - wind.z * s - dz / d * 0.14 * by * (l.own < 0.5 ? 1 : -1) + dx / d * 0.09 * by, wz = wind.z * (0.045 + 0.09 * g) + wind.x * s + dx / d * 0.14 * by * (l.own < 0.5 ? 1 : -1) + dz / d * 0.09 * by, k = ease(1.6, dt);
      l.vx += (wx - l.vx) * k; l.vz += (wz - l.vz) * k; l.x += l.vx * dt; l.z += l.vz * dt; if (l.rise > 0) { const up = Math.min(l.rise, 0.05 * dt); l.rise -= up; l.over += up; }
      l.ground += (Math.max(0, land.at(l.x, l.z)) - l.ground) * ease(2, dt); l.y = l.ground + l.over + 0.014 * Math.sin(this.t * (0.9 + 0.5 * l.own) + own); l.lift = by; l.on += (Math.max(0.2, 1 - 1.4 * sick) - l.on) * ease(1.2, dt);
      if (Math.hypot(l.x - this.x, l.z - this.z) > REACH) this.loose(l);      // (gone off down the wind, or left behind by the jelly)
    }
  }

  // --- the flock: one that leads, a point of its way every STEP s, and all the others where that was a moment ago, each in its own place beside it
  fly(dt, P) {
    const L = this.lead, r = this.random, { land } = this; L.wait -= dt; L.left += dt;
    while (L.left >= STEP) {
      L.left -= STEP; let want, high;
      if (L.mode === 'sea') {
        const [X, Z] = this.sites[L.site], dx = X - L.x, dz = Z - L.z, d = Math.hypot(dx, dz); if ((L.flip -= STEP) < 0) { L.flip = 2.4 + 3.6 * r(); if (r() < 0.5) L.side *= -1; }
        want = Math.atan2(dx, dz) + L.side * 1.5 * smooth(1.7, 0.7, d); high = 0.34 + 0.2 * Math.sin(this.t * 0.6);
        // in it comes, unless there is fighting: past the jelly to one side, and round there, out again to where another of its places is
        if (L.wait <= 0 && P && !this.near) {
          const by = this.sites.map(([x, z], i) => [Math.hypot(x - P.x, z - P.z), i]).sort((a, b) => a[0] - b[0]); let x = L.x - P.x, z = L.z - P.z; const l = Math.hypot(x, z) || 1, s = r() < 0.5 ? 1 : -1; x /= l; z /= l;
          const px = this.x + (-z * s) * 0.34, pz = this.z + (x * s) * 0.34; L.site = by[0][1] === L.site ? by[1][1] : by[0][1]; const [tx, tz] = this.sites[L.site]; L.mode = 'over'; L.heard = false; L.way = [[px + x * 0.5, pz + z * 0.5], [px - x * 0.15, pz - z * 0.15], [tx, tz]];
        }
      } else {
        const [X, Z] = L.way[0], dx = X - L.x, dz = Z - L.z, d = Math.hypot(dx, dz); want = Math.atan2(dx, dz); high = L.way.length > 1 && d < 1.3 ? 0.085 : 0.16; if (d < (L.way.length > 1 ? 0.24 : 1.2)) { L.way.shift(); if (!L.way.length) { L.mode = 'sea'; L.wait = mix(...FLOCK.every, r()); } }
        if (this.near && L.way.length > 1) L.way.splice(0, L.way.length - 1);      // (a bug has come: it turns off)
      }
      const quick = L.mode === 'sea' ? 1.9 : 3.1, turn = clamp(wrap(want - L.yaw) * 3, -quick, quick); L.turn += (turn - L.turn) * ease(6, STEP); L.yaw += L.turn * STEP; L.bank += (clamp(-L.turn * 0.5, -1.3, 1.3) - L.bank) * ease(8, STEP); L.v += ((L.mode === 'sea' ? FLOCK.sea : FLOCK.over) - L.v) * ease(1.5, STEP); L.fright = Math.max(0, L.fright - 0.6 * STEP); L.burst += (L.fright - L.burst) * ease(5, STEP);
      const s = Math.sin(L.yaw), c = Math.cos(L.yaw); L.x += s * L.v * STEP; L.z += c * L.v * STEP; let over = 0; for (let k = 0; k < 4; k++) over = Math.max(over, land.at(clamp(L.x + s * k * 0.13, -4.3, 4.3), clamp(L.z + c * k * 0.13, -4.3, 4.3)));
      L.vy += ((over + high - L.y) * 22 - L.vy * 8.5) * STEP; L.y += L.vy * STEP; const o = (L.n++ % KEPT) * 5; this.was.set([L.x, L.y, L.z, L.yaw, L.bank], o);
    }
    if (!P) return;
    if (!L.heard && Math.hypot(L.x - P.x, L.z - P.z) < 1) { L.heard = true; bus.emit('coast_sound', { kind: 'flock-over', pos: { x: L.x, y: L.y, z: L.z }, size: 0.6 }); }
    for (const b of this.birds) {
      const q = Math.max(0, L.n - 2 + (L.left - b.lag) / STEP), i = Math.floor(q), k = q - i, o = (i % KEPT) * 5, p = (Math.min(i + 1, L.n - 1) % KEPT) * 5, W = (n) => this.was[o + n] + (this.was[p + n] - this.was[o + n]) * k, yaw = this.was[o + 3] + wrap(this.was[p + 3] - this.was[o + 3]) * k, burst = L.burst, wide = (1 - 0.35 * Math.abs(W(4))) * (1 + 1.1 * burst), wob = this.t * (1.7 + b.own) + b.own * 40, out = b.out * wide + 0.02 * Math.sin(wob);
      let x = W(0) + Math.cos(yaw) * out, z = W(2) - Math.sin(yaw) * out; let y = W(1) + b.up * wide + 0.12 * burst + 0.012 * Math.sin(wob * 1.3) - out * Math.sin(W(4)) * 0.4;
      // (each leaves the jelly room)
      const dx = x + b.px - P.x, dz = z + b.pz - P.z, d = Math.hypot(dx, dz) + 1e-4, push = Math.max(0, 0.17 - d), e = ease(5, dt); b.px += ((push > 0 ? b.px + dx / d * push * 1.5 : 0) - b.px) * e; b.pz += ((push > 0 ? b.pz + dz / d * push * 1.5 : 0) - b.pz) * e; x += b.px; z += b.pz; b.ground += (Math.max(0, this.land.at(clamp(x, -4.3, 4.3), clamp(z, -4.3, 4.3))) - b.ground) * ease(12, dt); y = Math.max(y, b.ground + 0.05 + 0.02 * b.own);
      b.climb = clamp((y - b.y) / dt * 0.6, -0.5, 0.5); b.x = x; b.y = y; b.z = z; b.yaw = yaw; b.bank = W(4) + 0.18 * Math.sin(wob * 1.1); b.beat += dt * TAU * (5.5 + 2 * b.own + 4 * burst) * (0.35 + 0.65 * smooth(-0.4, 0.3, Math.sin(wob * 0.8)));      // (a few quick beats, and a glide)
    }
  }

  // --- what goes from under its feet: `n` of them, from about (x, z). On wet sand sparks, on dry hoppers, and on rock nothing
  kick(x, y, z, n, away = null) {
    const { land, swell } = this, h = land.at(x, z), r = this.random; if (Math.abs(y - h) > 0.05 || Math.max(land.rockAt[0](x, z), land.rockAt[1](x, z), land.rockAt[2](x, z)) > 0.4) return 0; const deep = swell.level(x, z) - h, wet = h < 0.03 || (h < 0.09 && land.shore(x, z) < 1.2 && deep > -0.02); if (land.water(x, z) > 0.02) return 0;
    for (let i = 0; i < n; i++) {
      const a = away === null ? r() * TAU : away + (r() - 0.5) * 2.4, d = 0.02 + 0.045 * r(), fast = 0.1 + 0.22 * r(), b = this.bits[this.bit = (this.bit + 1) % HOPPERS];
      Object.assign(b, { spark: wet ? 1 : 0, x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, vx: Math.cos(a) * fast, vz: Math.sin(a) * fast, vy: wet ? 0.18 + 0.25 * r() : 0.42 + 0.35 * r(), t: 0, life: wet ? 0.45 + 0.6 * r() : 1.2 + 1.3 * r(), size: wet ? 0.0042 + 0.0028 * r() : 0.0052 + 0.002 * r(), own: r(), wait: 0 }); b.y = Math.max(0, land.at(b.x, b.z));
    }
    return n;
  }
  leap(dt, P, player) {
    const r = this.random, step = Math.hypot(P.x - this.jx, P.z - this.jz), a = Math.atan2(P.z - this.jz, P.x - this.jx); this.jx = P.x; this.jz = P.z;
    if (step < 0.3 && (this.moved += step) > 0.075) { this.moved = 0; if (this.kick(P.x, P.y, P.z, 1 + (r() < 0.6 ? 1 : 0) + (r() < 0.25 ? 2 : 0), a)) { if ((this.patter = (this.patter || 0) + 1) > 4) { this.patter = 0; bus.emit('coast_sound', { kind: 'hoppers-go', pos: { x: P.x, y: P.y, z: P.z }, size: 0.5 }); } } }
    if ((this.idle -= dt) <= 0) { this.idle = (0.5 + 0.7 * r()) * (this.near ? 3 : 1); const q = r() * TAU, d = 0.12 + 0.55 * Math.sqrt(r()), x = this.x + Math.cos(q) * d, z = this.z + Math.sin(q) * d; this.kick(x, this.land.at(x, z), z, r() < 0.3 ? 2 : 1); }
    for (const b of this.bits) {
      if (!(b.life > 0)) continue; b.t += dt; if (b.t >= b.life) { b.life = 0; continue; }
      if ((b.wait -= dt) > 0) continue; b.vy -= 4.2 * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; const h = Math.max(0, this.land.at(b.x, b.z));
      if (b.y < h) { b.y = h; if (b.spark) { b.vx *= 0.3; b.vz *= 0.3; b.vy = 0; } else { b.wait = 0.08 + 0.5 * r() ** 2; const q = Math.atan2(b.vz, b.vx) + (r() - 0.5) * 1.6, v = 0.08 + 0.2 * r(); b.vx = Math.cos(q) * v; b.vz = Math.sin(q) * v; b.vy = 0.36 + 0.3 * r(); } }
    }
  }

  // --- the voices. Each: how often it is likely here, where it comes from. The next is never more than 6 s off
  speak(dt, P) {
    if ((this.say -= dt) > 0 || this.fight) return; const r = this.random, { land, wind } = this; this.say = 3 + 3 * r(); const h = land.at(P.x, P.z), g = wind.at(P.x, P.z), far = (d) => { const [x, z] = this.sites[(r() * this.sites.length) | 0], l = Math.hypot(x - P.x, z - P.z); return { x: P.x + (x - P.x) / l * d, y: 0.5, z: P.z + (z - P.z) / l * d }; }, by = (d) => { const a = r() * TAU; return { x: P.x + Math.cos(a) * d, y: h, z: P.z + Math.sin(a) * d }; }, deck = [];
    const put = (kind, much, pos, rest = 0) => { if (much > 0 && kind !== this.last && this.t > (this.rested[kind] ?? -99) + rest) deck.push([kind, much, pos]); };
    put('far-plover', 0.9 * this.calm, far(5), 9); put('far-terns', 0.6 * this.calm, far(6), 14); put('wet-ticks', h < 0.05 || Math.hypot(P.x, P.z) < FLAT ? 1.4 : 0.35, by(0.4)); put('gust-by', 0.35 + 1.6 * g, { x: P.x - wind.x * 0.6, y: h, z: P.z - wind.z * 0.6 }, 5);
    for (const t of land.tops) { const d = Math.hypot(t.x - P.x, t.z - P.z); put({ columns: 'columns-breathe', dune: 'crest-smokes', comb: 'comb-horn' }[t.make], 0.5 + 1.2 * smooth(3.2, 1, d) + 0.6 * wind.at(t.x, t.z), { x: t.x, y: t.y, z: t.z }, 17); }
    let k = r() * deck.reduce((n, q) => n + q[1], 0); const one = deck.find((q) => (k -= q[1]) <= 0) ?? deck[0]; if (!one) return; this.last = one[0]; this.rested[one[0]] = this.t; bus.emit('coast_sound', { kind: one[0], pos: one[2], size: 0.35 + 0.5 * Math.max(g, r()) });
  }

  // what of it is about, for whoever counts: ('air' or 'ground', what, where, how big)
  census(add) {
    for (const h of this.haar) if (this.land.at(h.x, h.z) < 0.4) add('air', 'mist', h.x, Math.max(0, this.land.at(h.x, h.z)) + 0.04, h.z, h.wide);
    for (const l of this.lights) if (l.on > 0.5) add('air', 'light', l.x, l.y, l.z, l.size * 1.6);
    for (const b of this.birds) add('air', 'flock', b.x, b.y, b.z, FLOCK.span);
    for (const b of this.bits) if (b.life > 0) add('ground', b.spark ? 'spark' : 'hopper', b.x, b.y, b.z, b.size * 2);
  }

  show(low, e) {
    const { of } = this, flash = juice.calm ? 0.5 : 1; let n = 0, E = of.mist.rows;
    const most = low ? this.haar.length >> 1 : this.haar.length; for (let i = 0; i < most; i++) { const h = this.haar[i], o = n++ * 8; E[o] = h.x; E[o + 1] = h.z; E[o + 2] = h.long; E[o + 3] = 1; E[o + 4] = h.wide; E[o + 5] = h.own; E[o + 6] = h.run; E[o + 7] = h.high; } of.mist.send(n);
    n = 0; E = of.lights.rows; for (const l of this.lights) { const o = n++ * 8; E[o] = l.x; E[o + 1] = l.y; E[o + 2] = l.z; E[o + 3] = l.size; E[o + 4] = l.own; E[o + 5] = l.on * (1 + 0.7 * l.lift * flash); E[o + 6] = l.ground; E[o + 7] = clamp(-(l.vx * e[0] + l.vz * e[2]) * 6, -1, 1); } of.lights.send(n);
    n = 0; E = of.flock.rows; for (const b of this.birds) { const o = n++ * 12; E[o] = b.x; E[o + 1] = b.y; E[o + 2] = b.z; E[o + 3] = FLOCK.span * (0.88 + 0.12 * b.own); E[o + 4] = b.yaw; E[o + 5] = b.climb; E[o + 6] = b.bank; E[o + 7] = b.beat % TAU; E[o + 8] = b.own; E[o + 9] = Math.max(0, this.land.at(clamp(b.x, -4.3, 4.3), clamp(b.z, -4.3, 4.3))); } of.flock.send(n);
    n = 0; E = of.bits.rows; for (const b of this.bits) if (b.life > 0) { const o = n++ * 8, u = b.t / b.life; E[o] = b.x; E[o + 1] = b.y + 0.002; E[o + 2] = b.z; E[o + 3] = b.size; E[o + 4] = b.spark; E[o + 5] = b.own; E[o + 6] = Math.max(0, this.land.at(b.x, b.z)); E[o + 7] = smooth(0, 0.05, u) * smooth(1, b.spark ? 0.3 : 0.85, u) * (b.spark ? flash : 1); } of.bits.send(n);
  }
}
export const buildAir = (ctx) => new Air(ctx);
