// The Paleshore's ground life: colonies of small pale crabs that live in holes out on the open salt, beside the roads. None of it can be hurt, and none can hurt.
//
//   a day's work  a crab eats its way out from its hole along a line, scraping with one claw and then the other, and leaves a pellet of cleaned salt on either side at every step; then it runs
//                 back and starts on the next line round. It tidies its hole and carries what it digs out to a heap, stands about, goes in for a while
//   together      a pale claw goes up, and the wave runs through the colony. Two quarrel over a hole, claw to claw. Now and then a band of them sets off in a loose column for the next ground
//   alarm         who comes near is looked at, and then the nearest run for their holes, each to its own. The alarm goes out through the colony ahead of whoever it is (`alarms`); those far
//                 enough off only stand up and look. A hard landing sends all of them down at once. After a while eyes come up over the edge, then crabs, the boldest first
//   the fallen    what a bug that falls near by leaves (`crumbs`) is fetched home a piece at a time
//
// Down a hole is the only way any of them goes: none is ever faded out. One caught far from home digs itself in where it stands (`pits`).
// The colonies live by the clock only near where the player looks (LIVE); the others wait as they are. Costs: 3 draws (the crabs near by, those further off in a coarser shape, and what lies on
// the ground: holes, pellets, crumbs, shade), at most 7,000 triangles, and nothing allocated a frame.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { CELL, HALF, N, PLAY, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { SKY } from './shore-horizon.js';
import { upload } from './batch.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (rate, dt) => 1 - Math.exp(-rate * dt), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hypot = Math.hypot;
const mid = (i) => (i + 0.5) * CELL - HALF, square = (x, z) => clamp(Math.floor((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.floor((x + HALF) / CELL), 0, N - 1);

const MANY = 38;                     // the most colonies
const LIVE = 1.7, FAR = 2.1;         // m from where the player looks: colonies within this go about their lives; and from the eye: none is drawn beyond this (it is a speck there)
const MINDED = 64;                   // how many at once can frighten them: the jelly, and every bug near it
const LINES = 7, PELLET = 0.0068;    // the lines a crab feeds along, all round its hole; m from one pellet to the next
const FINE = 11, COARSE = 36, LYING = 120;   // the most crabs drawn finely, and coarsely, and the most that lies on the ground
const EACH = 24, LIE = 12;           // numbers a crab, and a thing that lies there
const SIZE = LOOK.num('shore-scuttle-size', 0.038);      // m: how wide the biggest stand, across the legs
const BEAT = 0.62;                   // s: one lift of a waving claw

// --- the crab ---------------------------------------------------------------------------
// Laid out here and put together in the shader (CRAB_VERTEX), in its own size: 1 across its legs. aPart: which part (0 shell, 1 leg, 2 arm, 3 hand, 4 finger, 5 the stalk of an eye,
// 6 the eye, 7 what it carries), its side, which of its four legs, how far along
function crabShape(fine) {
  const at = [], out = [], part = [], ix = [], row = [];
  const grid = (rows, across, f) => {
    const from = at.length / 3; for (const u of rows) for (let j = 0; j <= across; j++) { const [p, n, q] = f(u, j / across); at.push(...p); out.push(...n); part.push(...q); }
    const same = (a, b) => hypot(at[a * 3] - at[b * 3], at[a * 3 + 1] - at[b * 3 + 1], at[a * 3 + 2] - at[b * 3 + 2]) < 1e-5 && part[a * 4 + 3] === part[b * 4 + 3];
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < across; j++) { const a = from + i * (across + 1) + j, b = a + across + 1; if (!same(b, b + 1)) ix.push(a, b, b + 1); if (!same(a, a + 1)) ix.push(a, b + 1, a + 1); }
  };
  // a round thing along z, from behind (u 0) to before: `f(u)` gives how wide, how high, where along
  const lump = (rows, round, f, who) => grid(rows, round, (u, v) => {
    const a = v * TAU, p = (u_, a_) => { const [w, h, z] = f(clamp(u_, 0, 1)); return new THREE.Vector3(Math.cos(a_) * w, Math.sin(a_) * h * (Math.sin(a_) < 0 ? 0.6 : 1), z); }, c = p(u, a), n = p(u + 0.02, a).sub(p(u - 0.02, a)).cross(p(clamp(u, 0.04, 0.96), a + 0.05).sub(p(clamp(u, 0.04, 0.96), a - 0.05)));
    if (n.dot(c.clone().sub(new THREE.Vector3(0, 0, f(0.5)[2]))) < 0) n.negate(); n.normalize(); return [c.toArray(), n.toArray(), [...who, u]];
  });
  // a limb: a ridge with a slope to either side, `thick(u)` across; it is bent in the shader
  const limb = (rows, thick, ...who) => grid(rows, fine ? 2 : 1, (u, v) => { const x = v * 2 - 1; return [[x * thick(u), fine ? (1 - Math.abs(x)) * thick(u) : 0, 0], [x, 0, 0], [...who, u]]; });
  // the shell: broad and square before, rounded behind, its back domed
  lump(fine ? [0, 0.1, 0.45, 0.86, 1] : [0, 0.2, 0.8, 1], fine ? 8 : 6, (u) => { const s = Math.sin(Math.PI * clamp(u, 0, 1)); return [0.295 * s ** 0.42 * (0.8 + 0.28 * u), 0.135 * s ** 0.5, -0.2 + 0.4 * u]; }, [0, 0, 0]);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) limb([0, 0.45, 1], (u) => (u > 0.9 ? 0 : 0.042 - 0.016 * u), 1, side, k);
    if (fine) limb([0, 0.5, 1], () => 0.034, 2, side, 0);
    lump(fine ? [0, 0.3, 0.72, 1] : [0, 0.5, 1], fine ? 5 : 4, (u) => { const s = Math.sin(Math.PI * clamp(u, 0, 1)); return [0.05 * s ** 0.6 * (1.2 - 0.5 * u), 0.075 * s ** 0.6 * (1.15 - 0.6 * u), 0.22 * u]; }, [3, side, 0]);
    if (fine) limb([0, 0.5, 1], (u) => (u > 0.9 ? 0 : 0.028), 4, side, 0);
    if (fine) limb([0, 1], () => 0.014, 5, side, 0);
    if (fine) lump([0, 0.5, 1], 4, (u) => { const s = Math.sin(Math.PI * clamp(u, 0, 1)); return [0.03 * s, 0.04 * s, 0.056 * (u - 0.5)]; }, [6, side, 0]);
  }
  lump([0, 0.5, 1], 4, (u) => { const s = Math.sin(Math.PI * clamp(u, 0, 1)); return [0.085 * s, 0.075 * s, 0.17 * (u - 0.5)]; }, [7, 0, 0]);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 4)); g.setIndex(ix);
  return g;
}
const DOWN = 0.62;                   // how much of a step a foot is on the ground: it goes back there just as fast as the crab goes on, so it never slides

const LIT = /* glsl */`
uniform sampler2D uPaint;
// the light on a small thing on the salt that faces n; dark: how far it lies in the moon's shadow, open_: how much of the sky it has over it
vec3 lightOn(vec3 at, vec3 n, float dark, float open_) {
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.35 * dark) * open_ + uMoon * max(0.0, dot(n, uMoonDir) * 0.85 + 0.15) * (1.0 - 0.9 * dark) * mix(0.5, 1.0, open_), j = uJ + vec3(0.0, 0.07, 0.0) - at; float d = dot(j, j);
  return L + uJellyColor * uJellyLight / (d + uJellySoft.x) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d + 1e-6), n)));
}`;
const CRAB_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
uniform sampler2D uPaint; uniform vec3 uTones[3], uClaw, uSalt_, uCrumb;
attribute vec4 aPart, aAt, aRot;    // aAt: where it is, how big · aRot: how it is turned
attribute vec4 aGo;                 // how many steps it has gone, how hard it is walking, and which way, as it sees it (x, z)
attribute vec4 aDo;                 // how far through a lift of its waving claw (0: down), feeding, how far drawn together, how far out its eyes are
attribute vec4 aOwn;                // a number of its own, its colour (0..3), what it carries (0..1 salt, 1..2 a crumb), its big claw's side (0: it has none)
attribute vec4 aMore;               // how hard it pushes, how long its step is, which way it looks, how low it crouches
centroid varying vec3 vAt, vN, vTint, vSkin; centroid varying vec4 vOn; flat varying float vPart;      // vOn: how much sky it has, how dark it lies, the mist, the light in the cracks under it
vec3 turned(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 at_, no_;
void limb(vec3 a, vec3 b, vec3 c, float u, float bend, vec3 up) {
  vec3 T = normalize(u < bend - 0.01 ? b - a : u > bend + 0.01 ? c - b : c - a), X = normalize(cross(up, T)), Y = cross(T, X);
  at_ = (u < bend ? mix(a, b, u / bend) : mix(b, c, (u - bend) / (1.0 - bend))) + X * position.x + Y * position.y; no_ = normalize(X * normal.x * 0.9 + Y * 0.7);
}
void main() {
  float part = aPart.x, side = aPart.y, u = aPart.w, own = aOwn.x, beat = aGo.x * 6.2832, tuck = aDo.z, w = aDo.x, big = side * aOwn.w > 0.0 ? 1.0 : 0.0; vPart = part;
  float raised = sin(3.1416 * w), lift = 0.165 + 0.012 * sin(beat * 2.0) * aGo.y + 0.045 * raised - 0.06 * aMore.w - 0.05 * tuck + 0.02 * aMore.x; vec3 tone = uTones[int(min(aOwn.y, 2.99))], tint = tone;
  if (part < 0.5) { at_ = position + vec3(0.0, lift, 0.0); no_ = normal; tint *= 0.82 + 0.3 * u; }
  else if (part < 1.5) {
    // eight legs, two sets of four in turn
    float k = aPart.z, f = fract(aGo.x + 0.5 * mod(k + (side > 0.0 ? 1.0 : 0.0), 2.0) + 0.05 * k), back = f < ${DOWN} ? 0.5 - f / ${DOWN} : smoothstep(0.0, 1.0, (f - ${DOWN}) / ${(1 - DOWN).toFixed(2)}) - 0.5, up = f < ${DOWN} ? 0.0 : sin(3.1416 * (f - ${DOWN}) / ${(1 - DOWN).toFixed(2)});
    vec3 hip = vec3(side * 0.19, lift - 0.015, 0.1 - 0.075 * k), foot = vec3(side * (k < 0.5 ? 0.38 : k < 1.5 ? 0.49 : k < 2.5 ? 0.5 : 0.41), 0.0, 0.25 - 0.155 * k) * vec3(1.0 + 0.1 * aMore.w, 1.0, 1.0 + 0.08 * sin(own * 40.0 + k * 2.0));
    foot.xz += aGo.zw * aMore.y * back * aGo.y; foot.y += (0.06 + 0.07 * aMore.y) * up * aGo.y;
    vec3 knee = mix(hip, foot, 0.5) + vec3(0.0, 0.135 + 0.35 * foot.y - 0.05 * aMore.w, 0.0);
    foot = mix(foot, vec3(side * 0.17, -0.02, hip.z * 1.3), tuck); knee = mix(knee, vec3(side * 0.25, lift + 0.05, hip.z * 1.15), tuck);
    limb(hip, knee, foot, u, 0.45, vec3(0.0, 1.0, 0.03)); tint = tone * mix(0.95, 0.62, smoothstep(0.3, 1.0, u));
  } else if (part < 4.5) {
    // the claws: held folded before it; feeding, one goes down to the salt while the other goes to its mouth; waving, the big one goes out to the side and up
    float size = mix(aOwn.w == 0.0 ? 1.0 : 0.7, 1.95, big), meal = aDo.y * (1.0 - 0.6 * big), dig = 0.5 + 0.5 * sin(uT * 8.5 + side * 1.5708 + own * 40.0), wave = aOwn.w == 0.0 ? step(0.0, side) : big, high = raised * wave, wide = wave * smoothstep(0.0, 0.3, w) * smoothstep(0.95, 0.5, w), holds = smoothstep(0.0, 0.4, aOwn.z);
    vec3 shoulder = vec3(side * 0.12, lift - 0.02, 0.11), wrist = vec3(side * (0.2 + 0.02 * big), 0.115 + 0.012 * sin(beat + side) * aGo.y, 0.2), way = vec3(-side * 0.75, -0.12, 0.62), flat_ = vec3(0.0, 1.0, 0.15);
    wrist = mix(wrist, vec3(side * 0.09, mix(0.13, 0.055, dig), mix(0.17, 0.25, dig)), meal); way = mix(way, vec3(-side * 0.35, mix(0.25, -0.75, dig), 0.6), meal);
    wrist = mix(wrist, vec3(side * 0.13, 0.15, 0.24), aMore.x); way = mix(way, vec3(-side * 0.12, 0.22 + 0.25 * sin(uT * 13.0 + own * 20.0 + side), 1.0), aMore.x);
    wrist = mix(wrist, vec3(side * 0.1, 0.1, 0.2), holds); way = mix(way, vec3(-side * 0.1, 0.05, 1.0), holds);
    wrist = mix(wrist, vec3(side * 0.36, 0.2, 0.2), wide); way = mix(way, vec3(side * 0.95, 0.25, 0.35), wide); wrist = mix(wrist, vec3(side * 0.3, 0.36, 0.16), high); way = mix(way, vec3(side * 0.35, 1.0, 0.25), high * high);
    wrist = mix(wrist, vec3(side * 0.1, lift - 0.05, 0.17), tuck); way = mix(way, vec3(-side * 0.7, -0.5, 0.3), tuck);
    vec3 Z = normalize(way), X = normalize(cross(flat_, Z)), Y = cross(Z, X);
    if (part < 2.5) { limb(shoulder, mix(shoulder, wrist, 0.55) + vec3(side * 0.05, 0.02, 0.0) * (1.0 - tuck), wrist, u, 0.5, vec3(0.0, 1.0, 0.03)); tint = tone * 0.85; }
    else if (part < 3.5) { vec3 p = position * size; at_ = wrist + X * p.x + Y * p.y + Z * p.z; no_ = X * normal.x + Y * normal.y + Z * normal.z; tint = mix(tone, uClaw, 0.5 + 0.5 * big); }
    else { float open_ = 0.25 + 0.4 * max(high, aMore.x) + 0.3 * meal * dig; vec3 root = wrist + (Z * 0.07 + Y * 0.03) * size, tip = root + (Z * 0.15 + Y * 0.15 * open_ - X * side * 0.02) * size; limb(root, mix(root, tip, 0.5) + Y * 0.025 * size, tip, u, 0.5, Y); tint = mix(tone, uClaw, 0.6 + 0.4 * big); }
  } else if (part < 6.5) {
    vec3 root = vec3(side * 0.055, lift + 0.04, 0.125), tip = root + vec3(side * 0.025 + 0.05 * sin(aMore.z), 0.03 + 0.125 * aDo.w, 0.02 + 0.03 * cos(aMore.z));
    if (part < 5.5) { limb(root, tip, tip, u, 0.98, vec3(0.0, 0.03, 1.0)); tint = tone * 1.05; } else { at_ = tip + position; no_ = normal; tint = vec3(0.014, 0.016, 0.024); }
  } else {
    float is = aOwn.z > 1.0 ? aOwn.z - 1.0 : aOwn.z; vec3 p = position * is * (aOwn.z > 1.0 ? vec3(1.1, 0.7, 1.3) : vec3(1.0)); at_ = p + vec3(0.0, 0.12 + 0.3 * (lift - 0.165), 0.36); no_ = normal; tint = aOwn.z > 1.0 ? uCrumb : uSalt_;
  }
  vSkin = vec3(position.xz * 1.6 + own * 7.0, u); vTint = tint * (0.86 + 0.28 * fract(own * 7.3)); vN = turned(aRot, normalize(no_));
  vec3 at = aAt.xyz + turned(aRot, at_ * aAt.w); vec2 m = onMap(aAt.xz); float up = at.y - aAt.y; vAt = at;
  vOn = vec4(smoothstep(-0.12, 0.2, at_.y - 0.4 * tuck), texture2D(uPaint, m).g, mistAt(at, max(0.0, up), texture2D(uGlowMap, m).a), texture2D(uWeave, m).r * exp(-max(0.0, up) * 60.0));
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const CRAB_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
${LIT}
uniform float uLift; centroid varying vec3 vAt, vN, vTint, vSkin; centroid varying vec4 vOn; flat varying float vPart;
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), eye = cameraPosition - vAt, col = vTint; float far = length(eye), gloss = 0.14; eye /= far; if (dot(n, eye) < 0.0) n = normalize(n - eye * dot(n, eye) * 1.2); vec4 g = texture2D(uNoise, vSkin.xy);
  if (vPart < 0.5) { col *= 0.68 + 0.62 * g.g; col *= 1.0 - 0.35 * smoothstep(0.55, 0.72, g.r) - 0.3 * smoothstep(0.2, 0.0, vSkin.z); } else if (vPart > 5.5 && vPart < 6.5) gloss = 1.5; else col *= 0.8 + 0.4 * g.g;
  vec3 L = lightOn(vAt, n, vOn.y, vOn.x) * uLift + uPulse * uEmit * vOn.w * max(0.0, 0.6 - n.y) * 0.8;
  col = col * L + uMoon * pow(max(0.0, dot(n, normalize(eye + uMoonDir))), 28.0) * gloss * (1.0 - vOn.y);
  col = mix(col, mistLit(vec3(0.0)), vOn.z); gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// What lies on the ground, each a small sheet that takes the ground's shape. aAt: where (x, z), how wide, what (0 a hole and the pellets round it, up to 0.4 the more bog mud it is dug in; 1 a crab's shade, 2 crumbs)
//   a hole   aHow: how wide, how far on its owner is with its lines (0..LINES), a number of its own, its heap (0..1) · aWay: which way its first line goes, how long they are, how they bend, how much of it shows
//   shade    aHow: how strong                       crumbs   aHow: how many are left, of how many, a number of its own
const LIES_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
uniform sampler2D uPaint, uLand; attribute vec4 aAt, aHow, aWay; varying vec2 vQ; varying vec3 vAt; flat varying vec4 vA, vB; flat varying vec3 vC;
void main() {
  vec2 away = -normalize(uMoonDir.xz), q = position.xz; if (aAt.w > 0.5 && aAt.w < 1.5) { q = vec2(q.x * 1.3 + 0.6, q.y * 0.85); vQ = q; q = away * q.x + vec2(-away.y, away.x) * q.y; q *= aAt.z; } else { q *= aAt.z; vQ = q; }
  vec3 p = vec3(aAt.x + q.x, 0.0, aAt.y + q.y); p.y = texture2D(uLand, onMap(p.xz)).r + 0.0008; vAt = p; vA = vec4(aAt.w, aHow.xyz); vB = vec4(aHow.w, aWay.xyz); vC = vec3(texture2D(uPaint, onMap(aAt.xy)).g, aWay.w, aAt.z);
  vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
  vFragDepth -= 0.011;      // (it lies on the salt, however that is bent)
  #endif
}`;
const LIES_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
${LIT}
uniform vec3 uSalt_, uCrumb;
varying vec2 vQ; varying vec3 vAt; flat varying vec4 vA, vB; flat varying vec3 vC;
vec4 sum = vec4(0.0); float dark = 0.0;      // (what is laid down so far, the last on top)
float dice(float a, float b) { return fract(sin(a * 91.7 + b * 37.3) * 4375.5); }
void lay(vec3 col, float a) { sum = vec4(col * a, a) + sum * (1.0 - a); }
// a lump of size r (m), e from its middle: its shade on the side away from the moon, and itself, round
void lump(vec2 e, float r, float px, vec3 col, float on) {
  vec2 away = -normalize(uMoonDir.xz), s = e - away * r * 0.95; s -= away * dot(s, away) * 0.45; lay(vec3(0.0), on * 0.55 * (1.0 - dark) * smoothstep(r * 1.15 + px, r * 0.5, length(s)));
  float d = length(e), a = on * smoothstep(r + 0.6 * px, r - 0.6 * px, d); if (a < 0.004) return;
  vec2 k = e / max(r, d); vec3 n = normalize(vec3(k.x, sqrt(max(0.05, 1.0 - dot(k, k))), k.y)); lay(col * lightOn(vAt, n, dark, 0.95), a);
}
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vQ), px = max(length(fwidth(vQ)) * 0.7, 1e-5), kind = vA.x, show = vC.y; dark = vC.x; vec3 eye = cameraPosition - vAt; float far = length(eye); eye /= far;
  if (kind > 0.5 && kind < 1.5) {
    float under = exp(-dot(vQ, vQ) * 11.0), wide = 0.36 + 0.05 * vQ.x, thrown = smoothstep(-0.1, 0.2, vQ.x) * smoothstep(1.25, 0.35, vQ.x) * smoothstep(wide, wide * 0.3, abs(vQ.y));
    gl_FragColor = vec4(0.0, 0.0, 0.0, max(under * 0.62, thrown * 0.6 * (1.0 - dark)) * vA.y * show * (1.0 - hazeAt(far))); return;
  }
  if (kind > 1.5) {
    for (float i = 0.0; i < 6.0; i++) { if (i >= vA.y) break; float a = i * 2.4 + vA.w * 40.0, l = vC.z * 0.75 * sqrt((i + 0.6) / 6.0); vec2 e = vQ - vec2(sin(a), cos(a)) * l; float t = a * 3.0; e = vec2(e.x * cos(t) - e.y * sin(t), e.x * sin(t) + e.y * cos(t)) * vec2(1.0, 1.5); lump(e, 0.0036 * (0.75 + 0.5 * dice(i, vA.w)), px, uCrumb, 1.0); }
  } else {
    vec3 salt = uSalt_ * mix(vec3(1.0), vec3(0.2, 0.185, 0.17), min(1.0, kind * 2.5)); float R = vA.y, fed = vA.z, own = vA.w, a = atan(vQ.x, vQ.y), len = vB.z;
    if (R > 0.0004) {
      float edge = R * (1.0 + 0.09 * sin(a * 3.0 + own * 40.0) + 0.06 * sin(a * 5.0 + own * 90.0)), d = r - edge; vec4 g = texture2D(uNoise, vQ * 9.0 + own);
      // what was dug out lies round it as a low crumbly bank, lit on the side by the moon and dark on the other; the salt is damp there
      lay(vec3(0.0), 0.3 * smoothstep(R * 2.0, 0.0, d) * (0.6 + 0.6 * g.g));
      float bank = smoothstep(R * 1.3, R * 0.1, d) * (0.35 + 1.1 * g.b); vec2 out_ = vQ / max(r, 1e-5); float turn = dot(out_, normalize(uMoonDir.xz)) * mix(-0.9, 1.0, smoothstep(0.0, R * 0.6, d)) + (g.g - 0.5) * 2.0;
      lay(salt * lightOn(vAt, normalize(vec3(out_.x * 0.5, 1.0, out_.y * 0.5) + vec3(uMoonDir.x, 0.0, uMoonDir.z) * turn * 0.5), dark, 1.0), 0.45 * bank * smoothstep(-0.2, 0.9, turn)); lay(vec3(0.0), 0.35 * bank * smoothstep(0.2, -0.9, turn));
      // down in it: how far down the eye meets its wall
      float in_ = smoothstep(max(px, R * 0.12), -max(px, R * 0.06), d); if (in_ > 0.0) { vec2 h = eye.xz / max(0.25, eye.y); float q = dot(h, h) + 1e-4, b = dot(vQ, h), t = (b + sqrt(max(0.0, b * b + q * max(0.0, edge * edge - r * r)))) / q; lay(salt * 0.7 * lightOn(vAt, vec3(0.0, 1.0, 0.0), 0.6, 0.6) * exp(-t / (R * 0.5)), in_); }
    }
    // the lines it has fed along, out from the hole, and the pellets in a row down either side of each
    if (len > 0.0 && r > R * 1.5 && r < len) {
      float step_ = 6.28318 / ${LINES.toFixed(1)}, b = (a - vB.y - vB.w * r / len) / step_, i = floor(b + 0.5), line = mod(i, ${LINES.toFixed(1)}), w = (b - i - 0.5 * (fract(own * 5.3 + line * 0.414) - 0.5)) * step_ * r, age = mod(fed - line, ${LINES.toFixed(1)}), from = R * 1.7; len *= 0.62 + 0.38 * fract(own * 13.7 + line * 0.618); float n = floor((r - from) / ${PELLET}), side = w < 0.0 ? -1.0 : 1.0;
      float o = dice(n + line * 13.0, own + side), o2 = dice(n * 1.7 + line * 7.0, own - side), at = from + (n + 0.5 + 0.3 * (o - 0.5)) * ${PELLET}, reach = age < 1.0 ? mix(from, len, age) : len, on = step(0.0, n) * step(at, reach - 0.004) * smoothstep(${(LINES - 1).toFixed(1)}, ${(LINES - 2).toFixed(1)}, age);
      if (on > 0.0) lump(vec2(w - side * (0.0044 + 0.002 * (o2 - 0.5)), r - at), 0.0017 + 0.0012 * o * o2 + 0.0003 * o, px, salt * (0.66 + 0.26 * o2), on);
      float furrow = age < 1.0 ? smoothstep(reach, reach - 0.006, r) : smoothstep(len, len - 0.012, r) * smoothstep(${(LINES - 1).toFixed(1)}, ${(LINES - 2).toFixed(1)}, age); lay(vec3(0.0), 0.2 * furrow * smoothstep(0.0035, 0.0, abs(w)) * step(0.0, n));      // (and the salt is scraped between them)
    }
    // its heap of what it has carried out
    if (vB.x > 0.02) { float h = vB.y + 0.45 + vB.w * 0.3; vec2 m = vec2(sin(h), cos(h)) * (R * 2.6 + 0.004), q = vQ - m; if (dot(q, q) < 0.0004) for (float i = 0.0; i < 8.0; i++) { if (i >= vB.x * 8.0) break; float t = i * 2.4 + own * 30.0; lump(q - vec2(sin(t), cos(t)) * 0.0042 * sqrt(i), 0.0032 + 0.0012 * dice(i, own), px, salt * (0.75 + 0.25 * dice(own, i)), min(1.0, vB.x * 8.0 - i)); } }
  }
  vec2 m = onMap(vAt.xz); vec3 col = sum.a > 0.0 ? sum.rgb / sum.a : vec3(0.0); col = mix(col, mistLit(vec3(0.0)), mistAt(vAt, 0.0, texture2D(uGlowMap, m).a)); col = mix(col, hazeOf(-eye), hazeAt(far)); gl_FragColor = vec4(col, sum.a * show);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const _q = new THREE.Quaternion(), _turn = new THREE.Quaternion(), _roll = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
const _p = { x: 0, z: 0 };
// how far down it is, at d from the middle of a hole, `sink` as far in as it means to be; what of a crab of size S shows
const within = (d, S) => smooth(0.52 * S, 0.1 * S, d);

export class Scuttle {
  constructor(ctx) {
    this.ctx = ctx; this.land = ctx.land; this.frame = 0; this.jelly = new THREE.Vector3(9, 9, 9); this.vx = this.vz = this.speed = 0;
    this.threats = new Float32Array(MINDED * 4); this.many = 0;                                                                             // what frightens: x, y, z, how far off
    this.alarms = Array.from({ length: 6 }, () => ({ x: 0, z: 0, t: 9, id: 0, reach: 0, hard: false })); this.waves = Array.from({ length: 3 }, () => ({ x: 0, z: 0, t: 9, id: 0 }));
    this.map = this.chart(); this.colonies = this.settle(rng(ctx.seed * 61 + 23)); this.live_ = [];
    for (const C of this.colonies) { ctx.rooted.push({ x: C.x, z: C.z, r: C.r * 0.72, tall: 0 }); }                                        // (nothing takes root among them)
    this.make(); this.deal();
    bus.on('land', ({ pos, drop }) => { if (drop > 0.12) this.fright(pos, clamp(0.15 + 1.1 * drop, 0.3, 1.2), true); });
    bus.on('impact', ({ pos }) => this.fright(pos, 0.3, true));
    bus.on('enemy_killed', (k) => { if (!k.silent && k.pos) this.fallen(k.pos, k.r || 0.03); });
    bus.on('shore_sound', ({ what, pos }) => { if (what === 'great-shadow' && pos) this.fright(pos, 0.9, false); });
  }

  // --- where they may be: 0 nowhere, 1 to cross, 2 to dig
  chart() {
    const { land, rooted, here, start } = this.ctx, map = new Uint8Array(N * N);
    const spot = (x, z, r, v) => { const q = Math.ceil(r / CELL), i0 = Math.floor((x + HALF) / CELL), j0 = Math.floor((z + HALF) / CELL); for (let j = Math.max(0, j0 - q); j <= Math.min(N - 1, j0 + q); j++) for (let i = Math.max(0, i0 - q); i <= Math.min(N - 1, i0 + q); i++) if (hypot(mid(i) - x, mid(j) - z) < r) map[j * N + i] = Math.min(map[j * N + i], v); };
    for (let k = 0; k < N * N; k++) {
      const x = mid(k % N), z = mid((k / N) | 0), d = land.shore(x, z), g = land.slope(x, z); if (Math.max(Math.abs(x), Math.abs(z)) > PLAY - 0.12 || d < 0.03 || g > 0.55) continue;
      const S = here(x, z); map[k] = d > 0.05 && g < 0.24 && S.road > 0.16 && S.her > 1.1 && S.calm > 0.6 && hypot(x - start.x, z - start.z) > 0.32 ? 2 : 1;
    }
    for (const p of land.river) spot(p.x, p.z, p.half + 0.04, 0);
    for (const p of rooted) spot(p.x, p.z, p.r + 0.02, 0);
    return map;
  }
  may(x, z) { return this.map[square(x, z)]; }
  clear(x, z, X, Z) { const n = Math.ceil(hypot(X - x, Z - z) / 0.03); for (let i = 1; i <= n; i++) if (!this.may(x + (X - x) * i / n, z + (Z - z) * i / n)) return false; return true; }

  // where the colonies are: first along the roads, so that wherever one walks there is one beside it, the first of them by the way in; then wherever else there is room
  settle(random) {
    const { ways, start } = this.ctx, { map } = this, room = new Uint8Array(N * N), near = [], out = [], q = 5;
    for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) if (hypot(i, j) < 5.4) near.push(j * N + i);
    for (let k = 0; k < N * N; k++) if (map[k] === 2) { let n = 0; for (const d of near) if (map[k + d] === 2) n++; room[k] = n; }
    const spots = []; for (let k = 0; k < N * N; k++) if (room[k]) spots.push(k);
    const pick = (score, least) => { let best = null, top = -9; for (const k of spots) { if (room[k] < least) continue; const x = mid(k % N), z = mid((k / N) | 0); let apart = 2; for (const c of out) apart = Math.min(apart, hypot(c.x - x, c.z - z)); const s = score(x, z, apart, room[k]); if (s > top) { top = s; best = { x, z }; } } return best; };
    const put = (p) => { const C = p && this.colony(p, random); if (C) out.push(C); else if (p) { const k = square(p.x, p.z); for (const d of near) if (hypot((d + N * 99 + 88) % N - 88, Math.round(d / N)) < 2.5) room[k + d] = 0; } return !!C; };      // (where none could be dug, the next try is somewhere else)
    const along = ways.flatMap((line) => { let far = 9; return line.filter(([x, z], i) => { if (i) far += hypot(x - line[i - 1][0], z - line[i - 1][1]); if (far < 0.3) return false; far = 0; return hypot(x, z) > 0.9; }); }).sort((a, b) => hypot(a[0] - start.x, a[1] - start.z) - hypot(b[0] - start.x, b[1] - start.z));
    for (const [px, pz] of along) {
      if (out.length >= MANY || out.some((c) => hypot(c.x - px, c.z - pz) < 0.58)) continue;
      put(pick((x, z, apart, n) => { const d = hypot(x - px, z - pz); return d > 0.62 || apart < 0.6 ? -9 : Math.min(n, 60) / 60 - 0.8 * Math.abs(d - 0.36) + 0.4 * Math.min(apart, 0.9); }, 12));
    }
    for (let t = 0; t < 2 * MANY && out.length < MANY; t++) put(pick((x, z, apart, n) => (apart < 0.66 ? -9 : Math.min(n, 70) / 70 + Math.min(apart, 1.1) + 0.2 * random()), 12));
    for (const A of out) this.routes(A, out);
    return out;
  }
  // where a band could go to from here (`ways`): each a line [x, z, x, z...] round whatever stands between, and how long it is
  routes(A, all) {
    const from = square(A.x, A.z), was = this.was ||= new Int32Array(N * N), next = [from]; was.fill(-1); was[from] = from; A.ways = [];
    for (const k of next) { const x = mid(k % N), z = mid((k / N) | 0); if (hypot(x - A.x, z - A.z) > 1.5) continue; for (const d of [1, -1, N, -N, N + 1, N - 1, 1 - N, -N - 1]) { const q = k + d; if (was[q] !== -1 || !this.map[q] || (Math.abs(d) > 1 && Math.abs(d) !== N && !(this.map[k + Math.sign(d) * N] && this.map[k + d - Math.sign(d) * N]))) continue; was[q] = k; next.push(q); } }
    for (const B of all) {
      const d = hypot(B.x - A.x, B.z - A.z); let k = square(B.x, B.z); if (A === B || d > 1.45 || was[k] < 0) continue; const line = [B.x, B.z]; let x = B.x, z = B.z, last = k;
      while (k !== from) { const q = was[k], X = mid(q % N), Z = mid((q / N) | 0); if (!this.clear(x, z, X, Z)) { x = mid(last % N); z = mid((last / N) | 0); line.unshift(x, z); if (!this.clear(x, z, X, Z)) break; } last = q; k = q; }
      line.unshift(A.x, A.z); let l = 0; for (let i = 2; i < line.length; i += 2) l += hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]); if (k === from && l < 1.9) A.ways.push({ to: B, line, long: l });
    }
  }
  // one of them: its holes, each with room to feed round it. A few stand empty
  colony(p, random) {
    const { land, here, stain } = this.ctx, holes = [], C = { x: 0, z: 0, r: 0, holes, ways: [], tone: random(), live: false, near: 9, out: 0, wave: 3 + 6 * random(), run: 0 };
    for (let t = 0; t < 1800 && holes.length < 27; t++) {
      const a = random() * TAU, d = 0.36 * Math.sqrt(random()) * (0.86 + 0.14 * Math.sin(3 * a + p.x * 9)), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, gap = 0.074 + 0.03 * random();
      if (this.may(x, z) !== 2 || here(x, z).crack < 0.014 || land.slope(x, z) > 0.28 || holes.some((h) => hypot(h.x - x, h.z - z) < gap) || !this.flat(x, z)) continue;
      holes.push({ x, z, y: land.at(x, z), r: 0.008, own: random(), turn: random() * TAU, bend: (random() - 0.5) * 0.9, len: 0, fed: random() * LINES, heap: random() * 0.7, open: 1, owner: null, C, pit: false, mud: smooth(0.26, 0.55, stain(x, z)) });
    }
    if (holes.length < 7) return null;
    for (const h of holes) { let len = 0.066; for (const o of holes) if (o !== h) len = Math.min(len, 0.6 * hypot(o.x - h.x, o.z - h.z)); for (let i = 0; i < 12; i++) for (const l of [0.03, 0.05, 0.066]) if (!this.may(h.x + Math.cos(i * TAU / 12) * l, h.z + Math.sin(i * TAU / 12) * l)) len = Math.min(len, l - 0.012); h.len = Math.max(0.026, len); }
    for (const h of holes) { C.x += h.x / holes.length; C.z += h.z / holes.length; } C.r = holes.reduce((m, h) => Math.max(m, hypot(h.x - C.x, h.z - C.z)), 0) + 0.04;
    return C;
  }

  // does the ground here go as the sheet laid on it does (LIES_VERTEX: three squares by three), to within a few millimetres?
  flat(x, z) {
    const L = this.land, w = 0.07, s = w / 1.5; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const X = x - w + i * s, Z = z - w + j * s, a = L.at(X, Z), b = L.at(X + s, Z), c = L.at(X, Z + s), d = L.at(X + s, Z + s); if (Math.max(L.at(X + s / 2, Z + s / 2) - (a + d) / 2, L.at(X + s / 2, Z) - (a + b) / 2, L.at(X, Z + s / 2) - (a + c) / 2) > 0.006) return false;
    } return true;
  }

  // a new night: every one by its own hole, most of them out
  deal() {
    const r = this.random = rng(this.ctx.seed * 173 + 9); this.crabs = []; this.crumbs = Array.from({ length: 4 }, () => ({ x: 0, z: 0, left: 0, max: 0, own: 0, t: 0, show: 0 })); this.pits = Array.from({ length: 14 }, () => ({ x: 0, z: 0, y: 0, r: 0.008, own: 0, turn: 0, bend: 0, len: 0, fed: 0, heap: 0, open: 0, owner: null, C: null, pit: true, mud: 0 }));
    this.band = null; this.next = 7; this.spats = 0; this.since = 9; this.ids = 1; for (const a of [...this.alarms, ...this.waves]) a.t = 9;
    this.told = { alarms: 0, waves: 0, spats: 0, bands: 0, arrived: 0, fetched: 0, dug: 0, tidied: 0 };      // (of this night: stories count these)
    for (const C of this.colonies) {
      const many = clamp(Math.round(C.holes.length * 0.78), 6, 20), big = SIZE * (0.92 + 0.16 * r()); C.crabs = []; C.wave = 1 + 5 * r();
      C.holes.forEach((h, i) => {
        h.owner = null; h.r = 0.0075; if (i >= many) { h.fed = Math.floor(h.fed) + 0.999; return; }
        const S = clamp(big * (i < 2 ? 1.05 : 0.66 + 0.34 * r()), 0.022, 0.044), own = r(), c = {
          i: this.crabs.length, S, own, rank: r(), bold: r(), tone: clamp((C.tone * 3 + (r() - 0.5) * 1.5 + 3) % 3, 0, 2.99), hand: r() < 0.7 ? (r() < 0.5 ? 1 : -1) : 0, C, hole: h, den: h,
          x: h.x, z: h.z, y: h.y, gx: 0, gz: 0, vx: 0, vz: 0, yaw: r() * TAU, walk: r(), go: 0, dx: 1, dz: 0, stride: 0.25, tilt: 0, tiltV: 0, deep: 0, sink: 0, sinkTo: 0, eyes: 0.7, eyesTo: 0.7, look: 0, feed: 0, feedTo: 0, push: 0, pushTo: 0, crouch: 0, load: 0, loadTo: 0, crumb: 0,
          job: 'feed', t: 0, wait: 0, bite: r(), lines: 0, waving: -1, beats: 2, heard: 0, saw: 0, near: 9, stage: 0, spat: null, foe: null, spin: 0, stuck: 0, face: null, faces: 0, gust: 0, tx: undefined, tz: 0, sx: 0, goes: false, goes0: 0, hide: 2, to: null, place: 0, off: 0, shown: false,
        };
        h.owner = c; h.r = 0.27 * S; h.len = Math.max(h.len, h.r * 1.7 + 0.014); this.crabs.push(c); C.crabs.push(c);
        if (c.rank > this.share(C)) { c.job = 'in'; c.sink = c.sinkTo = c.deep = 1; c.wait = 2 + 8 * r(); } else { const u = h.fed % 1, k = Math.floor(h.fed); this.along(h, k, h.r * 1.7 + (this.long(h, k) - h.r * 1.7) * u); c.x = _p.x; c.z = _p.z; }
        this.settleDown(c);
      });
    }
  }
  settleDown(c) { const L = this.land, e = 0.02; c.y = L.at(c.x, c.z); c.gx = (L.at(c.x + e, c.z) - L.at(c.x - e, c.z)) / (2 * e); c.gz = (L.at(c.x, c.z + e) - L.at(c.x, c.z - e)) / (2 * e); }
  share(C) { return this.ctx.livelyAt(C.x, C.z) * (this.low ? 0.5 : 1) * 1.15; }      // how many of a colony are up and about: a crab whose `rank` is over it stays in
  long(h, line) { const o = h.own * 13.7 + line * 0.618; return h.len * (0.62 + 0.38 * (o - Math.floor(o))); }      // how far out its owner goes along each
  along(h, line, u) { const o = h.own * 5.3 + line * 0.414, a = h.turn + (line + 0.5 * (o - Math.floor(o) - 0.5)) * TAU / LINES + h.bend * u / h.len; _p.x = h.x + Math.sin(a) * u; _p.z = h.z + Math.cos(a) * u; }      // u out along one of a hole's lines (as LIES_FRAGMENT draws them)
  say(what, x, z, hard) { if (hypot(x - this.jelly.x, z - this.jelly.z) < 1.7) bus.emit('shore_sound', { what, pos: new THREE.Vector3(x, this.land.at(x, z), z), hard }); }

  // --- alarm
  alarm(x, z, reach, hard = false) { let a = this.alarms[0]; for (const o of this.alarms) if (o.t > a.t) a = o; a.x = x; a.z = z; a.t = 0; a.id = ++this.ids; a.reach = reach; a.hard = hard; this.told.alarms++; return a; }
  fright(pos, reach, hard) { if (hypot(pos.x - this.jelly.x, pos.z - this.jelly.z) < 3) this.alarm(pos.x, pos.z, reach, hard); }
  // it looks up, and in a moment it runs
  startle(c, moment, hide) {
    c.job = 'look'; c.wait = moment; c.hide = hide; c.waving = -1; c.eyesTo = 1.15; c.loadTo = c.crumb ? c.loadTo : 0; if (c.spat) this.part(c.spat); c.to = null;
    const C = c.C; if (C.run <= 0) { C.run = 1.2; this.say('scuttle-run', c.x, c.z, 0.4 + 0.5 * Math.min(1, C.out / 12)); }
  }
  sense(c) {
    const T = this.threats, out = c.job !== 'in' && c.job !== 'peep'; if (!out && (this.frame + c.i) % 5) return;
    let near = 9, at = 0; const shy = 1.22 - 0.42 * c.bold; for (let i = 0; i < this.many; i++) { const o = i * 4, dy = Math.abs(T[o + 1] - c.y); if (dy > 0.45) continue; const dx = T[o] - c.x, dz = T[o + 2] - c.z, d = Math.sqrt(dx * dx + dz * dz) / (T[o + 3] * shy); if (d < near) { near = d; at = i; } } c.near = near;
    if (!out || c.job === 'look' || c.job === 'run' || c.job === 'dig') return;
    c.look = near < 4 ? clamp(wrap(Math.atan2(T[at * 4] - c.x, T[at * 4 + 2] - c.z) - c.yaw), -1.5, 1.5) : c.look;
    if (near < 1) { this.startle(c, 0.04 + 0.12 * c.own, 0.5 + 1.5 * (1 - c.bold) + 0.5 * c.own); if (this.since > 0.35) { this.since = 0; const a = this.alarm(c.x, c.z, 0.62); c.heard = a.id; } return; }
    for (const a of this.alarms) {
      if (a.t > 1.2 || a.id <= c.heard) continue; const d = hypot(a.x - c.x, a.z - c.z); if (d > a.reach || a.t < d / (a.hard ? 4 : 1.15)) continue; c.heard = a.id;
      if (a.hard) this.startle(c, 0.02 + 0.05 * c.own, 0.8 + 2 * (1 - c.bold) + 0.7 * c.own); else if (near < 1.1 + 0.25 * (1 - c.bold)) this.startle(c, 0.05 + 0.1 * c.own, 0.4 + 1.2 * (1 - c.bold) + 0.5 * c.own); else if (c.job === 'feed' || c.job === 'idle') { c.job = 'wary'; c.wait = 0.5 + 0.9 * c.own; c.waving = -1; }
    }
  }
  // where it hides: its own hole, if that is near and nothing stands between; another that stands empty; or a pit it digs where it is (`dig`: that at once, for there is no getting to the one it ran for)
  flee(c, dig = false) {
    const own = c.hole, D = c.den, free = (h) => this.clear(c.x, c.z, h.x, h.z); c.stuck = 0;
    if (!dig && D && D !== own && D.owner === c && this.at(c, D, 0.06) && free(D)) { c.job = 'run'; return; }      // (the pit it is only just out of)
    this.leave(c); if (!dig && own && this.at(c, own, 0.15) && free(own)) { c.den = own; c.job = 'run'; return; }
    let best = null, d = dig ? 0 : 0.1; for (const C of this.live_) if (hypot(C.x - c.x, C.z - c.z) < C.r + 0.1) for (const h of C.holes) if (!h.owner && h.open > 0.9) { const l = hypot(h.x - c.x, h.z - c.z); if (l < d && free(h)) { d = l; best = h; } }
    if (best) { best.owner = c; c.den = best; c.job = 'run'; return; }
    for (const p of this.pits) if (!p.owner && p.open < 0.02) { p.owner = c; p.x = c.x; p.z = c.z; p.y = c.y; p.r = 0.27 * c.S; p.own = c.own; p.mud = c.hole ? c.hole.mud : 0; p.open = 0.02; c.den = p; c.job = 'dig'; c.t = 0; c.spin = 9 * (c.own < 0.5 ? 1 : -1); this.told.dug++; this.say('scuttle-dig', c.x, c.z, 0.3); return; }
    if (own && !dig && free(own)) { c.den = own; c.job = 'run'; } else { c.den = own; c.job = c.band ? 'march' : 'idle'; c.wait = 0.5; }
  }

  // --- going: it speeds up and slows down, sideways on if it can. How far it still has to go
  to(c, x, z, v, dt) {
    const dx = x - c.x, dz = z - c.z, d = hypot(dx, dz), want = d > 0.0008 ? Math.min(v, d * 14) / d : 0, k = ease(v > 0.25 ? 30 : 15, dt); c.vx += (dx * want - c.vx) * k; c.vz += (dz * want - c.vz) * k; c.goes = true; return d;
  }
  body(c, dt) {
    if (!c.goes) { const k = Math.exp(-16 * dt); c.vx *= k; c.vz *= k; } c.goes = false;
    const wasX = c.vx, v = Math.sqrt(c.vx * c.vx + c.vz * c.vz), X = c.x + c.vx * dt, Z = c.z + c.vz * dt; if (v > 0.002) { if (this.may(X, Z) || !this.may(c.x, c.z)) { c.x = X; c.z = Z; c.stuck = 0; } else { c.stuck += dt; if (this.may(X, c.z)) c.x = X; else if (this.may(c.x, Z)) c.z = Z; } }
    let turn = 0; if (v > 0.02) { const a = Math.atan2(c.vx, c.vz) - c.yaw, off = wrap(a - Math.PI / 2), off2 = wrap(a + Math.PI / 2); turn = clamp((Math.abs(off) < Math.abs(off2) ? off : off2) * 9, -9, 9) * dt; } else if (c.face !== null) turn = clamp(wrap(c.face - c.yaw) * 8, -7, 7) * dt; c.face = null; turn += c.spin * dt; c.yaw += turn;
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw), sx = c.vx * k - c.vz * s, sz = c.vx * s + c.vz * k; if (v > 0.004) { const e = ease(20, dt); c.dx += (sx / v - c.dx) * e; c.dz += (sz / v - c.dz) * e; }
    c.stride += (0.2 + 0.4 * smooth(0.04, 0.34, v) - c.stride) * ease(12, dt); const turned = Math.abs(turn) * c.S * 0.35; c.walk += (v * dt + turned) / (c.S * c.stride / DOWN); c.go += (Math.min(1, v / 0.018 + (dt ? turned / dt / 0.02 : 0)) - c.go) * ease(18, dt);
    // it leans into a start and rocks back from a stop
    c.tiltV += ((-(c.goes0 || 0) - c.tilt) * 320 - c.tiltV * 20) * dt; c.tilt = clamp(c.tilt + c.tiltV * dt, -0.45, 0.45); const ax = dt ? (sx - (c.sx || 0)) / dt : 0; c.sx = sx; c.goes0 = clamp(ax * 0.045, -0.3, 0.3);
    c.sink += (c.sinkTo - c.sink) * ease(c.sinkTo > c.sink ? (c.job === 'run' || c.job === 'dig' ? 22 : 7) : 4.5, dt); const D = c.den, d = D ? hypot(D.x - c.x, D.z - c.z) : 9; c.deep += clamp(c.sink * within(d, c.S) - c.deep, -9 * dt, 11 * dt);      // (never at once: the smallest are over the edge within a frame)
   
    c.eyes += (c.eyesTo - c.eyes) * ease(9, dt); c.feed += (c.feedTo - c.feed) * ease(10, dt); c.push += (c.pushTo - c.push) * ease(10, dt); c.load += (c.loadTo - c.load) * ease(14, dt);
    const L = this.land, e = ease(14, dt), h = 0.02; c.y = L.at(c.x, c.z); if ((this.frame + c.i) % 3 === 0) { c.tx = (L.at(c.x + h, c.z) - L.at(c.x - h, c.z)) / (2 * h); c.tz = (L.at(c.x, c.z + h) - L.at(c.x, c.z - h)) / (2 * h); if ((this.frame + c.i) % 9 === 0) c.gust = this.wind ? this.wind.at(c.x, c.z) : 0; } if (c.tx !== undefined) { c.gx += (c.tx - c.gx) * e; c.gz += (c.tz - c.gz) * e; }
    c.crouch += (Math.max(c.job === 'look' ? 0.5 : 0, 0.9 * smooth(0.35, 0.8, c.gust || 0)) - c.crouch) * ease(7, dt);
  }

  // --- one step of a life
  live(c, dt) {
    const r = this.random; c.t += dt; c.wait -= dt; c.feedTo = 0; c.pushTo = 0; c.spin = 0; this.sense(c);
    if (c.waving >= 0) { c.waving += dt; c.face = c.faces; if (c.waving > c.beats * BEAT) c.waving = -1; }
    const h = c.hole, D = c.den, S = c.S;
    switch (c.job) {
      case 'look': if (c.wait <= 0) this.flee(c); return;
      case 'dig': c.sinkTo = 1; c.spin = 11 * (c.own < 0.5 ? 1 : -1) * (1 - c.sink); D.open = Math.min(1, D.open + dt * 7); if (c.sink > 0.97) { c.job = 'in'; c.wait = c.hide; } return;
      case 'run': c.sinkTo = 1; c.eyesTo = 0.5; if (this.to(c, D.x, D.z, 0.36 + 0.12 * c.own, dt) < 0.12 * S && c.sink > 0.96) { c.job = 'in'; c.wait = c.hide; if (c.crumb) { c.crumb = 0; c.loadTo = c.load = 0; this.told.fetched++; } } else if (c.stuck > 0.3) this.flee(c, true); return;
      case 'rest': c.sinkTo = this.at(c, D, 0.5 * S) ? 1 : 0; if (this.to(c, D.x, D.z, 0.05, dt) < 0.12 * S && c.sink > 0.96) { c.job = 'in'; c.wait = c.crumb ? 6 + 6 * r() : 4 + 9 * r(); if (c.crumb) { c.crumb = 0; c.loadTo = c.load = 0; this.told.fetched++; } } else if (c.stuck > 1) this.blocked(c); return;
      case 'in':
        c.sinkTo = 1; this.to(c, D.x, D.z, 0.1, dt); c.eyesTo = 0.4;
        if (D !== h && h && !this.seen(h) && !this.seen(D)) { this.leave(c); c.den = h; c.x = h.x; c.z = h.z; return; }      // (dug in far from home: it comes up there, once no one is looking)
        if (c.wait > 0) return; if (c.near < 0.95 || (c.rank > this.share(c.C) && !c.band && D === h)) { c.wait = 0.5 + 1.5 * c.own; return; }
        c.job = 'peep'; c.t = 0; c.wait = 0.5 + 0.9 * (1 - c.bold) + 0.4 * r(); return;
      case 'peep':          // eyes first
        c.sinkTo = 0.47; c.eyesTo = 1.2; c.look = Math.sin(c.t * 2.6 + c.own * 9) * 1.3; if (c.near < 0.8) { c.job = 'in'; c.wait = 0.8 + 1.2 * c.own; return; }
        if (c.wait <= 0) { c.eyesTo = 0.75; if (c.band) c.job = 'march'; else if (D !== h) c.job = 'back'; else { c.job = 'feed'; c.lines = 0; } } return;
    }
    c.sinkTo = 0; c.eyesTo = 0.72;
    if (c.job !== 'march' && c.job !== 'spat' && ((c.gust || 0) > 0.62 || c.waving >= 0)) { if (c.waving >= 0) c.eyesTo = 1; return; }          // (it stands still to wave, and crouches while a gust goes over)
    switch (c.job) {
      case 'wary': c.eyesTo = 1.15; if (hypot(h.x - c.x, h.z - c.z) > S * 1.1 && c.wait < 0.6) this.to(c, h.x, h.z, 0.12, dt); if (c.wait <= 0) this.choose(c); return;
      case 'idle': c.eyesTo = 0.9; if (c.wait <= 0) this.choose(c); return;
      case 'back': if (this.to(c, h.x, h.z, 0.1, dt) < 1.2 * S) { if (D !== h) this.leave(c); c.den = h; c.job = 'feed'; } else if (D !== h && hypot(D.x - c.x, D.z - c.z) > 1.1 * S) { this.leave(c); c.den = h; } if (c.stuck > 1.5) this.blocked(c); return;
      case 'feed': {
        const k = Math.floor(h.fed), from = h.r * 1.7, long = this.long(h, k), u = from + (long - from) * (h.fed - k); this.along(h, k, u);
        if (this.to(c, _p.x, _p.z, u < from + 0.004 ? 0.2 : 0.06, dt) > 0.0025) { if (c.stuck > 1.5) this.blocked(c); return; } c.feedTo = 1; if ((c.bite -= dt) > 0) return;
        c.bite = 0.22 + 0.4 * r(); h.fed += PELLET / (long - from); if (h.fed >= k + 1) { h.fed = (k + 1) % LINES; c.lines++; this.choose(c); } return;
      }
      case 'tidy':          // in, and up again with a lump of salt, which goes on its heap
        if (c.stage === 0) { c.sinkTo = this.at(c, h, 0.5 * S) ? 0.9 : 0; if (this.to(c, h.x, h.z, 0.07, dt) < 0.12 * S && c.sink > 0.8) { c.stage = 1; c.wait = 0.6 + 0.8 * r(); this.say('scuttle-dig', c.x, c.z, 0.2); } }
        else if (c.stage === 1) { c.sinkTo = 0.95; if (c.wait <= 0) { c.stage = 2; c.crumb = 0; c.loadTo = 1; c.wait = 0.3; } }
        else if (c.stage === 2) { const a = h.turn + 0.45 + h.bend * 0.3, l = h.r * 2.6 + 0.004 + 0.36 * S; if (c.wait <= 0 && this.to(c, h.x + Math.sin(a) * l, h.z + Math.cos(a) * l, 0.055, dt) < 0.003) { c.face = a + Math.PI; if (Math.abs(wrap(c.face - c.yaw)) < 0.3) { c.stage = 3; c.wait = 0.35; c.loadTo = 0; h.heap = h.heap > 0.95 ? 0.3 : Math.min(1, h.heap + 0.13); this.told.tidied++; } } }
        else if (c.wait <= 0) { if (r() < 0.6) c.stage = 0; else this.choose(c); } if (c.stuck > 1.5) this.blocked(c); return;
      case 'fetch': {       // out to what has fallen, take a piece, and home with it
        const F = c.to; if (!F || (c.stage === 0 && F.left <= 0)) { c.to = null; c.job = 'back'; return; }
        if (c.stage === 0) { if (c.wait > 0) return; const a = c.own * TAU; if (this.to(c, F.x + Math.sin(a) * 0.016, F.z + Math.cos(a) * 0.016, 0.13, dt) < 0.006) { c.stage = 1; c.wait = 0.5 + 0.5 * r(); } else if (c.stuck > 1) { c.to = null; c.job = 'back'; } }
        else { c.feedTo = 1; c.face = Math.atan2(F.x - c.x, F.z - c.z); if (c.wait <= 0) { if (F.left > 0) { F.left--; c.crumb = 1; c.loadTo = 1; } c.to = null; c.job = 'carry'; } } return;
      }
      case 'carry': if (this.to(c, h.x, h.z, 0.085, dt) < S) c.job = 'rest'; if (c.stuck > 1.5) this.blocked(c); return;
      case 'spat': this.quarrel(c, dt); return;
      case 'march': this.march(c, dt); return;
      default: c.job = 'feed';
    }
  }
  // no way on from here to its hole: it digs itself in, and once no one is looking it comes up at home
  blocked(c) { c.crumb = 0; c.loadTo = 0; this.flee(c, true); c.hide = 6; }
  // where no one can see it: home, whatever it was about
  home(c) { if (c.spat) this.part(c.spat); if (!c.hole) return; this.leave(c); if (c.den !== c.hole || c.stuck > 0.3) { c.den = c.hole; c.x = c.hole.x; c.z = c.hole.z; c.vx = c.vz = c.stuck = 0; c.job = 'in'; c.wait = 1 + 3 * c.own; c.sink = c.sinkTo = c.deep = 1; c.crumb = 0; c.loadTo = c.load = 0; c.to = null; this.settleDown(c); } }
  at(c, h, d) { return hypot(h.x - c.x, h.z - c.z) < d; }
  leave(c) { if (c.den && c.den !== c.hole && c.den.owner === c) c.den.owner = null; }
  seen(p) { return !this.view || this.view.sees(p.x, p.y, p.z, 0.15); }
  // what next?
  choose(c) {
    const q = this.random(), many = c.lines; c.stage = 0;
    if (many > 5 + 4 * c.own || c.rank > this.share(c.C)) { c.job = 'rest'; c.lines = 0; } else if (q < 0.56) c.job = 'feed'; else if (q < 0.72) c.job = 'tidy'; else if (q < 0.8 && this.start(c)) return; else { c.job = 'idle'; c.wait = 0.8 + 2 * this.random(); }
  }

  // --- together
  // a quarrel: it goes over to a neighbour's hole, who comes running; they push each other to and fro, and one of them runs home
  start(c) {
    if (this.spats > 1) return false; let foe = null, d = 0.17; for (const o of c.C.crabs) if (o !== c && !o.spat && (o.job === 'feed' || o.job === 'idle') && o.waving < 0) { const l = hypot(o.hole.x - c.x, o.hole.z - c.z); if (l < d) { d = l; foe = o; } } if (!foe) return false;
    const a = Math.atan2(c.x - foe.hole.x, c.z - foe.hole.z), out = foe.hole.r + 0.5 * foe.S; const Q = { a: c, b: foe, t: 0, on: false, long: 1.6 + 1.8 * this.random(), way: a, x: foe.hole.x + Math.sin(a) * (out + 0.36 * foe.S), z: foe.hole.z + Math.cos(a) * (out + 0.36 * foe.S), taps: 0, beat: 0 }; if (!this.clear(c.x, c.z, Q.x, Q.z) || !this.clear(foe.x, foe.z, Q.x, Q.z)) return false;
    c.spat = foe.spat = Q; c.job = foe.job = 'spat'; c.stuck = foe.stuck = 0; this.spats++; this.told.spats++; return true;
  }
  quarrel(c, dt) {
    const Q = c.spat, first = c === Q.a, o = first ? Q.b : Q.a, way = first ? 1 : -1; if (first) Q.t += dt; if (Q.t > 9 || c.stuck > 1) return this.part(Q);
    const shove = Q.on ? 0.0045 * Math.sin(Q.t * 6.5) + 0.0025 * Math.sin(Q.t * 15) : 0, gap = 0.37 * c.S + (Q.on ? 0 : first ? 0.012 : 0), x = Q.x + Math.sin(Q.way) * (way * gap + shove), z = Q.z + Math.cos(Q.way) * (way * gap + shove);
    if (!first && !Q.on && Q.t < 0.35) { c.face = Math.atan2(o.x - c.x, o.z - c.z); c.eyesTo = 1.1; return; }
    const d = this.to(c, x, z, Q.on ? 0.06 : first ? 0.06 : 0.16, dt); c.pushTo = Q.on ? 1 : 0.4; if (d < 0.006 || Q.on) { c.face = Q.way + (first ? Math.PI : 0); c.vx *= 0.9; c.vz *= 0.9; }
    if (first && !Q.on && d < 0.006 && hypot(o.x - c.x, o.z - c.z) < 0.45 * (c.S + o.S) + 0.012) { Q.on = true; Q.t = 0; }
    if (first && Q.on) { Q.beat -= dt; if (Q.beat <= 0) { Q.beat = 0.28 + 0.3 * this.random(); if (Q.taps++ < 6) this.say('scuttle-tap', c.x, c.z, 0.3 + 0.2 * this.random()); } if (Q.t > Q.long) { const lost = c.S * (0.8 + 0.4 * this.random()) > o.S * 1.05 ? o : c, won = lost === c ? o : c; this.part(Q); lost.job = 'back'; lost.vx = Math.sin(Q.way) * 0.2 * (lost === c ? 1 : -1); lost.vz = Math.cos(Q.way) * 0.2 * (lost === c ? 1 : -1); won.job = 'idle'; won.wait = 1.8; won.waving = 0; won.beats = 2; won.faces = won.yaw; } }
  }
  part(Q) { for (const c of [Q.a, Q.b]) { c.spat = null; if (c.job === 'spat') c.job = 'back'; } if (!Q.over) this.spats--; Q.over = true; }

  // a band sets off for the next ground, one behind another, and takes the holes that stand empty there; the ones it had stand empty now
  set() {
    if (this.band) return false; let best = null, top = 0; for (const A of this.live_) { if (A.near > 1.15) continue; let ready = 0; for (const c of A.crabs) if (c.job === 'feed' || c.job === 'idle') ready++; if (ready < 7 || A.crabs.length < 10) continue; for (const w of A.ways) { let free = 0; for (const h of w.to.holes) if (!h.owner) free++; let far = 9; for (let i = 2; i < w.line.length; i += 2) far = Math.min(far, hypot(w.line[i] - this.jelly.x, w.line[i + 1] - this.jelly.z)); const s = Math.min(free, ready, 9) + 4 * this.random() + (w.to.live ? 2 : -9); if (free < 5 || far < 0.34) continue; if (s > top) { top = s; best = w; best.from = A; } } } if (!best) return false;
    const { from: A, to: B, line, long } = best, M = this.band = { A, B, line, long, s: 0, t: 0, n: 0, list: [] }; let free = 0; for (const h of B.holes) if (!h.owner) free++;
    const way = Math.atan2(line[2] - A.x, line[3] - A.z), go = A.crabs.filter((c) => c.job === 'feed' || c.job === 'idle').sort((a, b) => ((b.x - a.x) * Math.sin(way) + (b.z - a.z) * Math.cos(way))).slice(0, Math.min(free, 12));      // (the ones on that side first)
    go.forEach((c, i) => { c.band = M; c.place = i * 0.027 + 0.012 * this.random(); c.off = (i % 2 ? 1 : -1) * (0.009 + 0.012 * this.random()); c.hole.owner = null; c.hole = null; c.job = 'march'; c.t = 0; A.crabs.splice(A.crabs.indexOf(c), 1); B.crabs.push(c); M.list.push(c); }); M.n = go.length; this.told.bands++; this.say('scuttle-run', A.x, A.z, 0.3);
    return true;
  }
  spot(M, s, off) {        // s along its way, and `off` to the side
    const L = M.line; let i = 0, l = 0; s = clamp(s, 0, M.long); for (; ; i += 2) { l = hypot(L[i + 2] - L[i], L[i + 3] - L[i + 1]); if (s <= l || i + 4 >= L.length) break; s -= l; }
    const x = (L[i + 2] - L[i]) / l, z = (L[i + 3] - L[i + 1]) / l; _p.x = L[i] + x * s - z * off; _p.z = L[i + 1] + z * s + x * off;
  }
  march(c, dt) {
    const M = c.band; if (c.den && !this.at(c, c.den, 1.1 * c.S)) { this.leave(c); c.den = null; } if (!M) { c.job = 'back'; return; }
    const s = M.s - c.place; if (s < 0) { c.eyesTo = 1; return; } this.spot(M, s, c.off + 0.008 * Math.sin(s * 17 + c.own * 30)); const d = this.to(c, _p.x, _p.z, 0.19, dt); if (d < 0.02 && M.rest) c.feedTo = 0.8;
    if (c.stuck > 0.3) { c.stuck = 0; c.off *= 0.5; } if (s < M.long - 0.75 * M.B.r) return;
    let best = null, near = 9; for (const h of M.B.holes) if (!h.owner) { const l = hypot(h.x - c.x, h.z - c.z); if (l < near) { near = l; best = h; } } if (!best) return;
    this.moveIn(c, best);
  }
  moveIn(c, h) { const M = c.band; this.leave(c); h.owner = c; h.r = 0.27 * c.S; h.len = Math.max(h.len, h.r * 1.7 + 0.014); c.hole = c.den = h; c.C = M.B; c.band = null; c.job = 'back'; c.lines = 0; M.list.splice(M.list.indexOf(c), 1); this.told.arrived++; }
  // a bug has fallen: some of what it was is left lying on the salt, and those who live near by come for it once it is quiet
  fallen(pos, r) {
    if (this.random() > 0.75 || !this.may(pos.x, pos.z) || this.land.slope(pos.x, pos.z) > 0.4) return; let C = null, d = 0.5; for (const o of this.live_) { const l = hypot(o.x - pos.x, o.z - pos.z) - o.r; if (l < d) { d = l; C = o; } } if (!C) return;
    let F = null; for (const o of this.crumbs) if (o.left <= 0 && o.show <= 0) F = o; if (!F) return; F.x = pos.x; F.z = pos.z; F.max = F.left = clamp(Math.round(r * 110), 3, 6); F.own = this.random(); F.t = 0; F.asked = 0; F.C = C;
  }
  ask(F, dt) {
    F.t += dt; if (F.left <= 0) { F.show = Math.max(0, F.show - dt * 3); return; } F.show = Math.min(1, F.show + dt * 5); if ((F.asked -= dt) > 0 || F.t < 1.2) return; F.asked = 0.9;
    if (F.t > 45 && !this.seen({ x: F.x, y: this.land.at(F.x, F.z), z: F.z })) { F.left = 0; F.show = 0; return; }
    let on = 0, best = null, top = 0.95; for (const c of F.C.crabs) if (c.to === F) on++; if (on >= F.left) return;
    for (const c of F.C.crabs) if ((c.job === 'feed' || c.job === 'idle') && c.waving < 0) { const d = hypot(c.x - F.x, c.z - F.z) - 0.25 * c.bold; if (d < top && this.clear(c.x, c.z, F.x, F.z)) { top = d; best = c; } } for (let i = 0; i < this.many; i++) if (hypot(this.threats[i * 4] - F.x, this.threats[i * 4 + 2] - F.z) < 0.24) return;
    if (best) { best.job = 'fetch'; best.to = F; best.stage = 0; best.wait = 0.3 * best.own; }
  }

  update(dt, view) {
    this.view = view; this.low = view.low; this.wind = view.shore?.wind; const E = view.eye || view.player.position;
    if (dt > 0) { dt = Math.min(dt, 0.05); this.frame++; this.since += dt; this.watch(dt, view); if (this.frame % 10 === 1 || !this.live_.length) this.gather(E); this.step(dt); }
    this.draw(view);
  }
  // who is near enough to live, the nearest first
  // (one that is left behind stands still from then on: so what its crabs had begun, a quarrel or a pit, is over with, and does not count against the rest of the shore)
  gather(E) { const l = this.live_; l.length = 0; for (const C of this.colonies) { C.near = hypot(C.x - E.x, C.z - E.z); const was = C.live; C.live = C.near < LIVE + C.r; if (!C.live) { if (was) for (const c of C.crabs) this.home(c); continue; } let i = l.length; l.push(C); while (i > 0 && l[i - 1].near > C.near) { l[i] = l[i - 1]; i--; } l[i] = C; C.out = 0; for (const c of C.crabs) if (c.deep < 0.5) C.out++; } }
  // what frightens them, and from how far: the jelly by where it will be in a moment, more the faster it goes; a bug by its size
  watch(dt, { player, foes }) {
    const P = player.position, J = this.jelly, T = this.threats, dx = P.x - J.x, dz = P.z - J.z, put = hypot(dx, dz) > 0.5, k = ease(12, dt); this.vx += ((put ? 0 : dx / dt) - this.vx) * k; this.vz += ((put ? 0 : dz / dt) - this.vz) * k; J.copy(P); this.speed = hypot(this.vx, this.vz); const f = Math.min(1, 0.6 / (this.speed + 1e-3)) * 0.2;
    T[0] = P.x + this.vx * f; T[1] = P.y; T[2] = P.z + this.vz * f; T[3] = 0.15 + 0.08 * smooth(0.05, 0.4, this.speed); this.many = 1;
    for (const e of foes) if (this.many < MINDED) { const x = e.pos.x, z = e.pos.z; if (Math.abs(x - P.x) > 2 || Math.abs(z - P.z) > 2) continue; const o = this.many++ * 4; T[o] = x; T[o + 1] = e.pos.y; T[o + 2] = z; T[o + 3] = 0.12 + 1.1 * e.r; }
  }
  step(dt) {
    for (const a of this.alarms) a.t += dt; for (const w of this.waves) w.t += dt;
    for (const C of this.live_) {
      C.run -= dt; if ((C.wave -= dt) <= 0) { C.wave = 4 + 6 * this.random(); let who = null; for (const c of C.crabs) if (c.job === 'idle' || (c.job === 'feed' && this.random() < 0.3)) who = c; if (who && C.out > 4) { let w = this.waves[0]; for (const o of this.waves) if (o.t > w.t) w = o; w.x = who.x; w.z = who.z; w.t = 0; w.id = ++this.ids; w.C = C; this.told.waves++; this.say('scuttle-wave', C.x, C.z, 0.3); } }
      for (const c of C.crabs) { for (const w of this.waves) if (w.C === C && w.t < 1.6 && c.saw < w.id && (c.job === 'feed' || c.job === 'idle') && w.t > hypot(w.x - c.x, w.z - c.z) / 0.5) { c.saw = w.id; if (c.own < 0.85) { c.waving = 0; c.beats = 2 + Math.round(c.bold); c.faces = Math.atan2(w.x - c.x, w.z - c.z); } } this.live(c, dt); this.body(c, dt); }
    }
    const M = this.band; if (M) { M.t += dt; let slow = 0; for (const c of M.list) if (c.job !== 'march') slow++; const q = Math.sin(M.t * 0.9 + 0.4); M.rest = q < -0.72; if (slow < M.list.length * 0.4 || M.t > 40) M.s += (M.rest ? 0 : 0.075) * dt; if (!M.A.live && !M.B.live) for (const c of [...M.list]) { const h = M.B.holes.find((o) => !o.owner); if (h) { this.moveIn(c, h); c.stuck = 1; this.home(c); } } if (!M.list.length) { this.band = null; this.next = 14 + 14 * this.random(); } } else if ((this.next -= dt) <= 0) { if (!this.set()) this.next = 3; }
    for (const F of this.crumbs) if (F.max && (F.left > 0 || F.show > 0)) this.ask(F, dt);
    for (const p of this.pits) if (!p.owner && p.open > 0) p.open = Math.max(0, p.open - dt * 0.6);      // (it fills in again behind it)
  }
  living(add) { for (const C of this.live_) for (const c of C.crabs) if (c.shown && c.deep < 0.6) add('crab', c.x, c.y, c.z, c.go > 0.2 || c.waving >= 0 || c.feed > 0.3 || c.push > 0.3); }

  // --- drawing them
  make() {
    const { root, uniforms } = this.ctx, own = { ...uniforms, uTones: { value: LOOK.list('shore-scuttle-shells', ['#cfc4ac', '#b59d86', '#98a3b2']).map((c) => new THREE.Color(c).convertSRGBToLinear()) }, uClaw: { value: lit('shore-scuttle-claw', '#efe6d0') }, uSalt_: { value: lit('shore-scuttle-salt', '#b4b7bf') }, uLift: { value: LOOK.num('shore-scuttle-light', 1.45) }, uCrumb: { value: lit('shore-scuttle-crumb', '#6b5a48') } };
    const buffer = (n, w) => new THREE.InstancedInterleavedBuffer(new Float32Array(n * w), w).setUsage(THREE.DynamicDrawUsage), put = (g, data, names) => names.forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(data, 4, i * 4)));
    const add = (name, g, more, order) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms: own, ...more })); m.name = name; g.instanceCount = 0; m.frustumCulled = false; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); return m; };
    // (the crabs are drawn after what lies on the ground, so that never shows over their legs: they are solid all the same)
    const crab = { vertexShader: CRAB_VERTEX, fragmentShader: CRAB_FRAGMENT, side: THREE.DoubleSide, transparent: true, blending: THREE.NoBlending, forceSinglePass: true }, names = ['aAt', 'aRot', 'aGo', 'aDo', 'aOwn', 'aMore'];
    this.fine = buffer(FINE, EACH); this.coarse = buffer(COARSE, EACH); const a = crabShape(true), b = crabShape(false); put(a, this.fine, names); put(b, this.coarse, names); this.each = { fine: a.index.count / 3, coarse: b.index.count / 3 };
    this.fineMesh = add('scuttle crabs', a, crab, -1.45); this.coarseMesh = add('scuttle crabs far off', b, crab, -1.45);
    const g = new THREE.InstancedBufferGeometry(), at = [], ix = []; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { at.push(i / 1.5 - 1, 0, j / 1.5 - 1); if (i < 3 && j < 3) { const k = j * 4 + i; ix.push(k, k + 4, k + 5, k, k + 5, k + 1); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); this.lies = buffer(LYING, LIE); put(g, this.lies, ['aAt', 'aHow', 'aWay']); this.liesMesh = add('scuttle ground', g, { vertexShader: LIES_VERTEX, fragmentShader: LIES_FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }, -1.55);
  }
  lie(n, x, z, wide, what, a, b, c, d, e, f, g, h) { const A = this.lies.array, o = n * LIE; A[o] = x; A[o + 1] = z; A[o + 2] = wide; A[o + 3] = what; A[o + 4] = a; A[o + 5] = b; A[o + 6] = c; A[o + 7] = d; A[o + 8] = e; A[o + 9] = f; A[o + 10] = g; A[o + 11] = h; return n + 1; }
  draw(view) {
    const { camera } = view, sees = view.sees, eye = camera.matrixWorld.elements, ex = eye[12], ey = eye[13], ez = eye[14]; let fine = 0, coarse = 0, n = 0; if (!sees) return; this.left = 0;
    const most = LYING - FINE - COARSE;      // (room for the shade of every crab)
    for (const C of this.live_) for (const h of C.holes) { if (n >= most) break; const far = hypot(h.x - ex, h.y - ey, h.z - ez); if (far < FAR && sees(h.x, h.y, h.z, 0.12)) n = this.lie(n, h.x, h.z, h.len + 0.008, 0.4 * h.mud, h.r, h.fed, h.own, h.heap, h.turn, h.len, h.bend, smooth(FAR, FAR - 0.6, far)); }
    for (const p of this.pits) if (n < LYING && p.open > 0.01 && sees(p.x, p.y, p.z, 0.1)) n = this.lie(n, p.x, p.z, p.r * 3.2, 0.4 * p.mud, p.r * smooth(0, 1, p.open), 0, p.own, 0, 0, 0, 0, Math.min(1, p.open * 3));
    for (const F of this.crumbs) if (n < LYING && F.show > 0 && F.left > 0) n = this.lie(n, F.x, F.z, 0.026, 2, F.left, F.max, F.own, 0, 0, 0, 0, F.show);
    for (const C of this.live_) for (const c of C.crabs) {
      c.shown = false; if (c.deep > 0.985) continue; const far = hypot(c.x - ex, c.y - ey, c.z - ez); if (far > FAR || !sees(c.x, c.y, c.z, 0.06)) continue; const near = far < 1.2 && fine < FINE; if (!near && coarse >= COARSE) { this.left++; continue; } c.shown = true;
      const E = near ? this.fine.array : this.coarse.array, o = (near ? fine++ : coarse++) * EACH, S = c.S * smooth(FAR, FAR - 0.35, far);
      _q.setFromUnitVectors(_up, _n.set(-c.gx, 1, -c.gz).normalize()).multiply(_turn.setFromAxisAngle(_up, c.yaw)).multiply(_roll.setFromAxisAngle(_z, c.tilt - c.dx * 1.6 * c.deep * (1 - c.deep) * c.go));
      E[o] = c.x; E[o + 1] = c.y - 0.52 * S * c.deep; E[o + 2] = c.z; E[o + 3] = S; _q.toArray(E, o + 4); E[o + 8] = c.walk % 64; E[o + 9] = c.go * (1 - c.deep); E[o + 10] = c.dx; E[o + 11] = c.dz; E[o + 12] = c.waving < 0 ? 0 : (c.waving / BEAT) % 1; E[o + 13] = c.feed; E[o + 14] = smooth(0.08, 0.55, c.deep); E[o + 15] = c.eyes; E[o + 16] = c.own; E[o + 17] = c.tone; E[o + 18] = c.load < 0.02 ? 0 : c.crumb ? 1 + c.load : c.load * 0.99; E[o + 19] = c.hand; E[o + 20] = c.push; E[o + 21] = c.stride; E[o + 22] = c.look; E[o + 23] = c.crouch;
      if (n < LYING) n = this.lie(n, c.x, c.z, S * 0.62, 1, 1 - smooth(0.1, 0.6, c.deep), 0, 0, 0, 0, 0, 0, 1);
    }
    this.fineMesh.geometry.instanceCount = fine; this.coarseMesh.geometry.instanceCount = coarse; this.liesMesh.geometry.instanceCount = n; upload(this.fine, fine * EACH); upload(this.coarse, coarse * EACH); upload(this.lies, n * LIE);
  }
}

export function buildScuttle(ctx) {
  const S = new Scuttle(ctx); return { scuttle: S, update: (dt, view) => S.update(dt, view), living: (add) => S.living(add), sleep: () => S.deal() };
}
