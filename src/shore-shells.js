// The small life of the Paleshore. None of it can be hurt, and none can hurt.
//
//   Shellkin   hermit crabs in shells far too small for them: the Stillclaw took every big one for itself. Families of them walk in lines over the open salt from
//              water to water (`trek`), feed there, stop at one another for a knock (`greet`), run out of the way of a bug, the jelly or a Rosewade's foot (`dash`), and
//              snap shut only when it is right upon them. A pulse in the cracks makes them knock back. A few families are about wherever the player goes: one left
//              far behind is set down again on ahead, out of the picture, and comes into it on foot (`follow`)
//   the chain  now and then one of those families has found an empty shell, or a bug that falls leaves its husk on the salt. The nearest Shellkin taps it and turns it over, others come and line up behind
//              it from the biggest to the smallest, and then all of them swap within a second, each into the shell of the one before. Real hermit crabs do this.
//              The smallest shell is left lying there. Whatever falls near by (a bug, a dead tree) brings them a little closer to look
//   Sleepers   brine shrimp, dust in the dry cracks that can wait 25 years: a glint of it where light runs by. When the river reaches a pool they come up out of
//              the cracks and off the bottom, gather in it and drift in clouds that turn as one, open round the jelly and close behind it. They gather where its light is, and its landing scatters them
//   sparks     teal lights in the woken pools, as real ostracods make them: one climbs from the bed leaving a row of evenly spaced dots that hang and fade, its
//              neighbours start on the same beat, so a pool rises in step, and then it is dark a long while. In a pool still asleep a few answer the jelly
//
// All of it is up from the first second of a night (ctx.livelyAt), and where a river has come (ctx.awakeAt), or a living spring keeps the ground awake, there is more: one more
// family about, that lets the jelly closer; all of the shrimp of a pool, not half; and its sparks twice as often.
// Everything here goes by `chart`, a small map of where a Shellkin may walk and where it may stay, and by the water that really stands (`pools`).
// Costs: 7 draws (the crabs, their shells, both again upside down in the brine, their shade, the Sleepers, the sparks), and nothing allocated a frame.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { CELL, HALF, N, PLAY, rng, smooth } from './jungle-land.js';
import { past } from './shore-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { SKY } from './shore-horizon.js';
import { LIKENESS, LIKENESS_FRAGMENT, LIKENESS_VERTEX } from './shore-mirror.js';
import { upload } from './batch.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (rate, dt) => 1 - Math.exp(-rate * dt), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const colours = (name, fallback) => LOOK.list(name, fallback).map((c) => new THREE.Color(c).convertSRGBToLinear());
const mid = (i) => (i + 0.5) * CELL - HALF, square = (x, z) => clamp(Math.floor((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.floor((x + HALF) / CELL), 0, N - 1);

// --- the shells -----------------------------------------------------------------------
// Every kind is the same grid, ROWS along it from its tip to its door and ROUND round it, so one draw does for them all: where each corner of each kind goes is
// read from a small picture (`shapes`). A kind is f(u, v) -> [x, y, z] and the middle of it at u; it is then set down with its door at the origin, facing +z, and
// made 1 long. Fifths of a turn and wall thicknesses don't matter at three centimetres; its outline and its dark door do
const ROWS = 20, ROUND = 7, CORNERS = (ROWS + 1) * (ROUND + 1);
// a round thing about a line that runs from its door back to its tip: r(h, v) how thick it is, h 0 at the tip and 1 at the door
const turnedOn = (way, long, r, from = () => 0) => {
  const D = new THREE.Vector3(...way).normalize(), X = new THREE.Vector3(0, 1, 0).cross(D).normalize(), Y = D.clone().cross(X);
  const at = (u, v) => { const lo = from(v), h = lo + (1 - lo) * u, R = r(h, v), a = v * TAU, c = Math.cos(a) * R, s = Math.sin(a) * R, l = long * (1 - h); return [D.x * l + X.x * c + Y.x * s, D.y * l + X.y * c + Y.y * s, D.z * l + X.z * c + Y.z * s]; };
  return { at, mid: (u) => { const l = long * (1 - u); return [D.x * l, D.y * l, D.z * l]; } };
};
const whorls = (h, v, many) => Math.sqrt(Math.abs(Math.sin(Math.PI * (h * many - v))));        // the swell between one seam and the next
function coil(turns, grows, thick, spire, tilt) {      // a tube winding out from its tip, tipped so its spiral is seen from above
  const T = turns * TAU, end = -1.2, place = (u, v, wide) => {
    const t = T * u ** 0.75, g = Math.exp(-grows * (T - t)), a = t - T + end, b = v * TAU, q = thick * g * wide * (u > 0.97 ? 1.1 : 1), R = 0.3 * g + Math.cos(b) * q, x = (1 - g) * spire + Math.sin(b) * q, y = Math.sin(a) * R, z = Math.cos(a) * R;
    return [x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt), z];
  };
  return { at: (u, v) => place(u, v, 1), mid: (u) => place(u, 0, 0) };
}
const jag = (v, k) => 0.5 + 0.5 * Math.sin(v * TAU * 3 + k) * Math.cos(v * TAU * 2 + 2 * k);
const SHELLS = [
  coil(2.5, 0.125, 0.27, 0.34, 0.62),                                                                                                                   // a moon snail's: one fat whorl round another
  turnedOn([0.2, 0.3, -0.93], 1, (h, v) => 0.32 * h ** 0.95 * (0.84 + 0.2 * whorls(h, v, 5)) * (1 - 0.34 * smooth(0.88, 1, h))),                          // a tall spire
  turnedOn([0.32, 0.62, -0.72], 0.66, (h, v) => 0.47 * h * (0.93 + 0.09 * whorls(h, v, 3)) * (1 - 0.36 * smooth(0.86, 1, h))),                            // a squat cone
  turnedOn([-0.25, 0.26, -0.93], 1, (h, v) => 0.36 * h ** 0.8 * (0.84 + 0.2 * whorls(h, v, 4)) * (1 - 0.3 * smooth(0.88, 1, h)) * (1 - 0.18 * smooth(0.9, 1, h) * jag(v, 2)), (v) => 0.36 + 0.12 * jag(v, 0.6)),   // a spire snapped off half way, its door chipped
  turnedOn([0.05, 0.5, -0.86], 0.62, (h) => (0.25 + 0.07 * h) * Math.sqrt(smooth(-0.02, 0.3, h)) * (1 + 0.1 * smooth(0.9, 0.95, h) * smooth(1, 0.97, h))),       // a cap like a thimble
  turnedOn([0, 0.02, -1], 1, (h, v) => (0.3 * Math.sin(Math.PI * 0.82 * h) ** 0.6 * (0.93 + 0.08 * Math.abs(Math.sin(Math.PI * h * 6)) ** 0.5)) * (1 - 0.22 * Math.abs(Math.sin(v * TAU)))),              // a bug's husk, long and ribbed
  turnedOn([0, 0.02, -1], 0.8, (h, v) => (0.34 * Math.sin(Math.PI * 0.78 * h) ** 0.62) * (1 - 0.2 * Math.abs(Math.sin(v * TAU))) * (1 - 0.1 * smooth(0.9, 1, h) * jag(v, 1))),                             // and a round one
], OWN = 5;                          // (the first five are shells; the rest are husks)

// the picture of them, and of each: how far it reaches below, above and behind its door
function shapes() {
  const d = new Float32Array(CORNERS * SHELLS.length * 2 * 4), e = 1e-3, sizes = [], A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3();
  SHELLS.forEach(({ at, mid: middle }, k) => {
    const [ox, oy, oz] = middle(1), lo = [9, 9, 9], hi = [-9, -9, -9], points = [];
    // (wound so that its outside is its front, whichever way it was drawn)
    const face = (u, v) => { const p = at(u, v), a = at(Math.min(1, u + e), v), b = at(Math.max(0, u - e), v), c = at(u, v + e), g = at(u, v - e); return A.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).cross(B.set(c[0] - g[0], c[1] - g[1], c[2] - g[2])).normalize().dot(P.set(p[0], p[1], p[2]).sub(B.set(...middle(u)))); };
    const flip = face(0.6, 0.3) > 0;
    for (let i = 0; i <= ROWS; i++) for (let j = 0; j <= ROUND; j++) { const u = i / ROWS, v = flip ? 1 - j / ROUND : j / ROUND, p = at(u, v), out = face(clamp(u, 0.01, 0.99), v); points.push([p[0] - ox, p[1] - oy, p[2] - oz, ...A.clone().multiplyScalar(out < 0 ? -1 : 1).toArray()]); }
    for (const p of points) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); }
    const s = 1 / Math.max(...hi.map((h, a) => h - lo[a]));
    points.forEach((p, i) => { d.set([p[0] * s, p[1] * s, p[2] * s, 0], (k * 2 * CORNERS + i) * 4); d.set([p[3], p[4], p[5], 0], ((k * 2 + 1) * CORNERS + i) * 4); });
    const door = points.slice(-ROUND - 1).reduce((a, p) => a + Math.hypot(p[0], p[1], p[2]), 0) / (ROUND + 1);
    sizes.push({ door: door * s, down: -lo[1] * s, up: hi[1] * s, back: -lo[2] * s, side: Math.max(-lo[0], hi[0]) * s });
  });
  const t = new THREE.DataTexture(d, CORNERS, SHELLS.length * 2, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
  return { picture: t, sizes };
}

// --- the crab -------------------------------------------------------------------------
// Its parts are laid out here and put together in the shader (CRAB), out of numbers a crab: how far it has walked, how far out it is, where its eyes look. Lengths are
// in its own size. aPart: which part (0 its shield, 1 its soft hind part, 2 a leg, 3 an arm, 4 a hand, 5 its thumb, 6 the stalk of an eye, 7 the eye), its side, which
// of a pair, how far along it. Of a tube `position` is [which way round (2), how thick], of anything else where the corner is
function crabShape() {
  const at = [], out = [], part = [], ix = [];
  const sheet = (rows, round_, f) => { const from = at.length / 3; for (const u of rows) for (let j = 0; j <= round_; j++) { const [p, n, q] = f(u, j / round_ * TAU); at.push(...p); out.push(...n); part.push(...q); } for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < round_; j++) { const q = from + i * (round_ + 1) + j, w = round_ + 1; ix.push(q, q + 1, q + w, q + 1, q + w + 1, q + w); } };
  const row = (n) => Array.from({ length: n + 1 }, (_, i) => i / n), tube = (rows, round_, thick, ...who) => sheet(rows, round_, (u, a) => [[Math.cos(a), Math.sin(a), thick(u)], [0, 0, 0], [...who, u]]);
  // an egg along z, u from behind to before
  const egg = (nu, round_, [x, y, z], who, wide = () => 1) => sheet(row(nu), round_, (u, a) => { const s = Math.sin(Math.PI * u), c = -Math.cos(Math.PI * u), k = wide(u), n = new THREE.Vector3(Math.cos(a) * s / x, Math.sin(a) * s / y, c / z).normalize(); return [[Math.cos(a) * s * x * k, Math.sin(a) * s * y, c * z], n.toArray(), [...who, u]]; });
  egg(5, 7, [0.13, 0.1, 0.17], [0, 0, 0], (u) => 1.08 - 0.3 * u);
  sheet(row(5), 7, (u, a) => [[Math.cos(a), Math.sin(a), 0], [0, 0, 0], [1, 0, 0, u]]);
  for (const side of [-1, 1]) {
    for (const pair of [0, 1]) tube([0, 0.3, 0.47, 0.56, 0.8, 1], 3, (u) => 0.036 * (1 - 0.78 * u) + (Math.abs(u - 0.51) < 0.06 ? 0.006 : 0), 2, side, pair);
    tube([0, 0.5, 1], 4, () => 0.034, 3, side, 0);
    egg(4, 5, [0.075, 0.052, 0.125], [4, side, 0], (u) => 0.8 + 0.5 * u * (1 - u));
    egg(2, 4, [0.026, 0.03, 0.075], [5, side, 0]);
    tube([0, 0.5, 1], 3, (u) => 0.017 - 0.004 * u, 6, side, 0);
    egg(3, 4, [0.036, 0.036, 0.036], [7, side, 0]);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 4)); g.setIndex(ix);
  return g;
}
const STRIDE = 0.3, DOWN = 0.6;      // how far a foot goes at a step, in its own size, and how much of the time it is down: so far on the ground as the crab goes, and it never slides

// what both shaders begin and end with: the light on a small thing on the salt, and what of it is seen in the brine
const HEAD = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uPaint;
centroid varying vec3 vAt, vN, vTint; centroid varying vec4 vOn;       // vOn: how much the ground near by shades it, how dark it lies here, the mist, and a light from the cracks under it
vec3 turned(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
${SHARED}
#ifdef LIKE
${LIKENESS_VERTEX}
#endif
void stand(vec3 at, vec3 foot, float size, float glass) {
  vec2 m = onMap(foot.xz); float up = at.y - foot.y;
  vOn = vec4(smoothstep(-0.05, 0.55, up / size), texture2D(uPaint, m).g, mistAt(at, max(0.0, up), texture2D(uGlowMap, m).a), texture2D(uWeave, m).r * exp(-max(0.0, up) * 60.0)); vAt = at;
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #ifdef LIKE
  likeness(at, glass);
  #endif
}`;
const LIGHT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
centroid varying vec3 vAt, vN, vTint; centroid varying vec4 vOn;
${SHARED}
${SKY}
#ifdef LIKE
${LIKENESS_FRAGMENT}
#endif
vec4 shown(vec3 col, vec3 n, float gloss) {
  vec3 eye = cameraPosition - vAt; float far = length(eye); eye /= far; float seen = 1.0;
  #ifdef LIKE
  seen = mirrored();
  #endif
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.35 * vOn.y) * vOn.x + uMoon * max(0.0, dot(n, uMoonDir) * 0.85 + 0.15) * (1.0 - 0.9 * vOn.y) * mix(0.55, 1.0, vOn.x), j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d = dot(j, j);
  L += uJellyColor * uJellyLight / (d + uJellySoft.x) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d + 1e-6), n))) + uPulse * uEmit * vOn.w * max(0.0, 0.6 - n.y) * 0.8;
  col = col * L + uMoon * pow(max(0.0, dot(n, normalize(eye + uMoonDir))), 28.0) * gloss * (1.0 - vOn.y);
  col = mix(col, mistLit(vec3(0.0)), vOn.z);
  return vec4(mix(col, hazeOf(-eye), hazeAt(far)), seen);
}`;
const FOOT = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SHELL_VERTEX = /* glsl */`
uniform highp sampler2D uShapes; uniform vec3 uTones[4], uHusk;
attribute vec2 aGrid;                       // how far along it, and round it
attribute vec4 aAt, aRot, aLook, aSet;      // where its door is, how big it is · how it is turned · its kind, its colour, a number of its own, how far up its foot is · how high the water by it lies
centroid varying vec2 vGrid; flat varying vec2 vKind;
${HEAD}
void main() {
  int k = int(aLook.x + 0.5) * 2; vec3 p = texelFetch(uShapes, ivec2(gl_VertexID, k), 0).xyz; vN = turned(aRot, texelFetch(uShapes, ivec2(gl_VertexID, k + 1), 0).xyz);
  vGrid = aGrid; vKind = vec2(aLook.x, aLook.z); vTint = aLook.x > ${(OWN - 0.5).toFixed(1)} ? uHusk : uTones[int(aLook.y * 3.99)];
  stand(aAt.xyz + turned(aRot, p * aAt.w), vec3(aAt.x, aAt.y - aLook.w, aAt.z), aAt.w, aSet.x);
}`;
const SHELL_FRAGMENT = /* glsl */`
centroid varying vec2 vGrid; flat varying vec2 vKind;
${LIGHT}
void main() {
  #ifdef LIKE
  if (mirrored() < 0.02) discard;
  #endif
  #include <logdepthbuf_fragment>
  float u = vGrid.x, v = vGrid.y, own = vKind.y, k = vKind.x, gloss = 0.16; vec3 n = normalize(vN), col = vTint; vec4 g = texture2D(uNoise, vec2(u * 0.9 + own, v * 0.5 + own * 3.0));
  float fade = smoothstep(0.09, 0.03, fwidth(u));      // (its lines go before they are finer than the picture)
  if (k > ${(OWN - 0.5).toFixed(1)}) {                 // a husk: dead chitin, dull as horn, ribbed, split down its back
    col *= (0.55 + 0.7 * g.g) * (1.0 - 0.4 * fade * smoothstep(0.35, 0.0, abs(fract(u * 6.0) - 0.5) * 2.0)); col *= 1.0 - 0.65 * smoothstep(0.03, 0.0, abs(v - 0.25)) * step(u, 0.86); gloss = 0.05;
  } else {
    float line = k < 0.5 ? u * 34.0 : u * 22.0, seam = k < 0.5 ? 0.0 : k > 3.5 ? 0.0 : smoothstep(0.24, 0.0, abs(fract(u * (k < 1.5 ? 5.0 : k < 2.5 ? 3.0 : 4.0) - v + 0.5) - 0.5));
    col *= 0.78 + 0.4 * g.r + 0.1 * sin(line + 3.0 * g.g) * fade;
    col = mix(col, col * vec3(0.5, 0.56, 0.68), 0.75 * smoothstep(0.52, 0.62, k < 0.5 ? 0.5 + 0.5 * cos((v - 0.3) * 12.6) * (0.6 + 0.6 * g.b) : texture2D(uNoise, vec2(u * 1.7 - v, v * 2.0) * 0.6 + own).g + 0.06));       // its markings, in the grey-blue of the place
    col *= 1.0 - 0.6 * seam;
    if (k > 3.5) { vec2 pit = fract(vec2(u * 7.0, v * 13.0 + 0.5 * floor(u * 7.0))) - 0.5; col *= 1.0 - 0.5 * fade * smoothstep(0.36, 0.18, length(pit)) * step(0.3, u) * step(u, 0.86); }      // (the thimble's pits)
    col = mix(col, vTint * 1.1, 0.5 * smoothstep(0.06, 0.0, u));      // worn pale at the tip
  }
  if (!gl_FrontFacing) { col *= 0.07; n = -n; gloss = 0.0; }          // hollow
  gl_FragColor = shown(col, n, gloss);
${FOOT}`;

const CRAB_VERTEX = /* glsl */`
uniform vec3 uShield, uSoft, uClaw;
attribute vec4 aPart, aAt, aRot, aSet;      // aSet: how high the water by it lies, how wide its shell's door is (in its own size)
attribute vec4 aGo;       // how far it has walked (steps), how hard it is walking, how far out it is, how far out its eyes are
attribute vec4 aDo;       // a knock of its claw, feeding, which way it looks, how high its shell's door is (in its own size)
attribute vec4 aOwn;      // a number of its own, bare, how much it bulges, which hand is the big one (-1, 1)
flat varying float vPart; centroid varying vec2 vSkin;
${HEAD}
vec3 at_, no_;
void tube(vec3 a, vec3 b, vec3 c, float u, float thick) {      // bent at b
  vec3 T = normalize(u < 0.48 ? b - a : u > 0.55 ? c - b : c - a), X = normalize(cross(T, vec3(0.02, 0.31, 0.95))), Y = cross(X, T);
  no_ = X * position.x + Y * position.y; at_ = (u < 0.5 ? mix(a, b, u * 2.0) : mix(b, c, u * 2.0 - 1.0)) + no_ * thick;
}
void main() {
  float part = aPart.x, side = aPart.y, u = aPart.w, out_ = aGo.z, own = aOwn.x, beat = aGo.x * 6.2832; vec3 door = vec3(0.0, aDo.w, 0.0), tint = uShield; vPart = part;
  float tight = aSet.y / 0.19, lift = aDo.w - 0.22 + 0.012 * sin(beat * 2.0) * aGo.y; vec3 in_ = door + vec3(0.0, 0.0, (part > 0.5 && part < 1.5 ? 0.03 : -0.13) * tight);       // in_: where it all goes when it draws in, and it fills the door
  #define BODY(p) mix(in_ + ((p) - vec3(0.0, 0.22, 0.2)) * vec3(1.0, 1.0, 0.62) * tight, (p) + vec3(0.0, lift, 0.0), out_)
  if (part < 0.5) { vec3 p = position + vec3(0.0, 0.215, 0.25); at_ = BODY(p); no_ = normal; tint *= 0.8 + 0.35 * u; }
  else if (part < 1.5) {
    // the soft hind part: a fat roll that wells over the door's rim, its end curled away in the shell. Bare, it trails behind like a comma
    float r = 0.178 * pow(sin(3.1416 * (0.12 + 0.8 * u)), 0.6) * (0.82 + 0.24 * aOwn.z), trails = mix(0.135, 0.02, u * u); vec3 c = vec3(0.0, 0.215, 0.15 - 0.27 * u);
    c = mix(c, vec3(0.2 * u * u * aOwn.w, 0.2 - 0.13 * u, 0.13 - 0.52 * u + 0.12 * u * u), aOwn.y); r = mix(r, trails, aOwn.y);
    no_ = normalize(vec3(position.xy, (0.5 - u) * 1.2)); at_ = BODY(c + vec3(position.xy * r * vec2(1.0, 0.92), 0.0)); tint = uSoft * (0.86 + 0.2 * sin(u * 26.0) * aOwn.y);
  } else if (part < 2.5) {
    // four walking legs, two and two: down, a foot goes back as fast as the crab goes on
    float pair = aPart.z, f = fract(aGo.x + (pair * side > 0.0 || (pair < 0.5 && side < 0.0) ? 0.5 : 0.0) + 0.06 * pair), back = f < ${DOWN} ? 0.5 - f / ${DOWN} : smoothstep(0.0, 1.0, (f - ${DOWN}) / ${(1 - DOWN).toFixed(2)}) - 0.5, up = f < ${DOWN} ? 0.0 : 0.1 * sin(3.1416 * (f - ${DOWN}) / ${(1 - DOWN).toFixed(2)});
    vec3 hip = BODY(vec3(side * 0.1, 0.18, 0.27 - 0.12 * pair)), foot = vec3(side * (0.37 - 0.03 * pair), 0.004 + up * aGo.y, 0.44 - 0.33 * pair + ${STRIDE} * back * aGo.y), knee = mix(hip, foot, 0.42) + vec3(side * 0.05, 0.15 + 0.3 * up * aGo.y, 0.0);
    float o = smoothstep(0.1, 0.85, out_ + 0.1 * aOwn.z); vec3 folded = door + vec3(side * (0.09 + 0.02 * pair), -0.05 + 0.1 * pair, 0.03 - 0.05 * pair) * tight;
    foot = mix(folded + vec3(-side * 0.02, -0.06, 0.02), foot, o); knee = mix(folded, knee, o); tube(hip, knee, foot, u, position.z * mix(0.7, 1.0, o)); tint = mix(uClaw, uShield * 0.75, smoothstep(0.12, 0.0, abs(u - 0.52)) + step(0.9, u));
  } else if (part < 5.5) {
    // the claws. The big one is its door: drawn in, it stands across the opening. It knocks with it, and feeds with both, one after the other
    float big = side * aOwn.w > 0.0 ? 1.0 : 0.0, size = mix(0.68, 1.16, big), knock = aDo.x * big, meal = aDo.y * (0.5 + 0.5 * sin(uT * 5.5 + side * 1.57 + own * 40.0)), in2 = 1.0 - out_;
    vec3 shoulder = BODY(vec3(side * 0.085, 0.18, 0.36)), wrist = vec3(side * 0.18, 0.13 + 0.02 * sin(beat + side) * aGo.y, 0.46), way = vec3(-side * 0.45, -0.42, 0.85), flat_ = vec3(side * 0.35, 0.9, 0.35);
    wrist = mix(wrist, vec3(side * 0.09, 0.2, 0.5), knock); way = mix(way, vec3(-side * 0.1, 0.1 - 0.75 * knock, 0.9), knock); wrist = mix(wrist, vec3(side * 0.09, 0.15, 0.44), meal); way = mix(way, vec3(-side * 0.5, 0.5, 0.3), meal);
    wrist += vec3(0.0, lift * 0.6, 0.0);
    vec3 shut = door + (big > 0.5 ? vec3(0.0, 0.1 * tight, 0.03 + 0.09 * knock) : vec3(side * 0.1, 0.06, -0.06) * tight); wrist = mix(wrist, shut, in2); way = mix(way, vec3(-side * 0.1, -1.0, 0.1 + 0.8 * knock), in2); flat_ = mix(flat_, vec3(0.0, 0.1, 1.0), in2);
    vec3 Z = normalize(way), X = normalize(cross(flat_, Z)), Y = cross(Z, X); mat3 hand = mat3(X, Y, Z);
    if (part < 3.5) { tube(shoulder, mix(shoulder, wrist, 0.5) + vec3(side * 0.05, 0.03, 0.0) * out_, wrist, u, position.z * mix(0.85, 1.1, big)); tint = uShield; }
    else { vec3 p = position; if (part > 4.5) { p.x -= side * 0.055; p.z += 0.06; } p.z += 0.1; at_ = wrist + hand * (p * mix(vec3(size), vec3(2.0, 0.9, 1.3) * tight * mix(0.6, 1.0, big), in2)); no_ = hand * normal; tint = mix(uClaw, uShield * 0.7, smoothstep(0.72, 0.95, u) * 0.7); }
  } else {
    // its eyes come out first, over the rim of the claw, and look about
    vec3 root = mix(door + vec3(side * 0.05, 0.1 * tight, 0.05 - 0.25 * (1.0 - aGo.w)), vec3(side * 0.05, 0.28 + lift, 0.36), out_), tip = root + mix(vec3(side * 0.05, 0.075, 0.13), vec3(side * 0.04, 0.17, 0.06), out_) + vec3(sin(aDo.z), 0.0, cos(aDo.z) - 1.0) * 0.06; tip = mix(root - vec3(0.0, 0.03, 0.02), tip, aGo.w);
    if (part < 6.5) { tube(root, mix(root, tip, 0.5) + vec3(side * 0.012, 0.0, 0.0), tip, u, position.z); tint = uSoft; } else { at_ = tip + position * mix(0.6, 1.0, aGo.w); no_ = normal; tint = vec3(0.012, 0.014, 0.022); }
  }
  vSkin = position.xz * 2.0 + own * 7.0; vTint = tint * (0.86 + 0.3 * fract(own * 7.3)); vN = turned(aRot, normalize(no_));
  stand(aAt.xyz + turned(aRot, at_ * aAt.w), aAt.xyz, aAt.w * 0.6, aSet.x);
}`;
const CRAB_FRAGMENT = /* glsl */`
flat varying float vPart; centroid varying vec2 vSkin;
${LIGHT}
void main() {
  #ifdef LIKE
  if (mirrored() < 0.02) discard;
  #endif
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), col = vTint; vec4 g = texture2D(uNoise, vSkin);
  if (vPart > 6.5) { gl_FragColor = shown(col, n, 1.6); }      // (a wet black eye, with the moon in it)
  else gl_FragColor = shown(col * (0.7 + 0.6 * g.g), n, vPart > 0.5 && vPart < 1.5 ? 0.3 : 0.12);
${FOOT}`;

// The shade a small thing lies in, and the long one the low moon throws off it
const SHADE_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
uniform sampler2D uPaint; attribute vec4 aAt; attribute vec3 aLie; varying vec2 vQ; varying vec2 vDark;      // where, how big · how the ground falls (2), how strong
void main() {
  vec2 away = -normalize(uMoonDir.xz), q = vec2(position.x, position.z) * aAt.w, on = away * q.x + vec2(-away.y, away.x) * q.y; vec3 p = vec3(aAt.x + on.x, aAt.y + dot(on, aLie.xy) + 0.0015, aAt.z + on.y);
  vec4 mvPosition = viewMatrix * vec4(p, 1.0); vQ = position.xz; vDark = vec2(1.0 - texture2D(uPaint, onMap(aAt.xz)).g, 1.0) * aLie.z * (1.0 - hazeAt(-mvPosition.z)); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
  vFragDepth -= 0.012;      // (it lies on the salt, however that is bent)
  #endif
}`;
const SHADE_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vQ; varying vec2 vDark;
void main() {
  #include <logdepthbuf_fragment>
  float under = exp(-dot(vQ, vQ) * 7.0), wide = 0.3 + 0.1 * vQ.x, thrown = smoothstep(-0.1, 0.25, vQ.x) * smoothstep(1.9, 0.5, vQ.x) * smoothstep(wide, wide * 0.25, abs(vQ.y));
  gl_FragColor = vec4(0.0, 0.0, 0.0, max(under * 0.72 * vDark.y, thrown * 0.5 * vDark.x));
}`;

const FAMILIES = [5, 3, 3, 3, 3, 4, 3], FIRST = 5, LOOSE = 6;    // how many to a family (24 in all; the first of them live by the springs), and how many shells may lie about with no one in them
const OFTEN = 12;                                     // s: at least so long from one husk to the next
const FAR = 2.7, MIRROR = 1.5;                        // m from the eye: farther than this only its shell is drawn, and nothing of it in the brine
const GONE = 5;                                        // m from the eye: here a shell is gone
const NEAR = 0.13, WARY = 0.27;                        // m: the jelly this close snaps one shut; and this close, coming on, it gets out of the way
const ABOUT = 3, SPREAD = 0.75, IDLE = 5;             // families there are about the player (one more where a river has come, one less on Low), as far as this past the edge of the picture (m); one nobody has seen for so long (s) doesn't count
const FINDS = 20, LONG = 1.4;                         // s from one empty shell found near the player to the next; and the most road or fighting ground they cross in one go (m)
const EACH = 24, SHELL = 16;                          // numbers a crab, and a shell
const _q = new THREE.Quaternion(), _lean = new THREE.Quaternion(), _turn = new THREE.Quaternion(), _own = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _x = new THREE.Vector3(1, 0, 0), _z = new THREE.Vector3(0, 0, 1);
const _view = new THREE.Frustum(), _vp = new THREE.Matrix4(), _ball = new THREE.Sphere(new THREE.Vector3(), 0.07);
const needs = (S) => 1.15 * S;                        // how big a shell would fit one of size S

export class Shellkin {
  constructor(ctx) {
    this.ctx = ctx; this.land = ctx.land; this.frame = this.t = 0; this.jelly = new THREE.Vector3(9, 9, 9); this.speed = 0; this.birds = []; this.elites = []; this.sees = () => true;
    this.map = this.chart(); this.homes = this.settle(rng(ctx.seed * 37 + 17));
    this.make(); this.deal();
    bus.on('land', ({ pos, drop }) => { if (drop > 0.08) this.fright(pos, 0.25 + drop, 0.8); });
    bus.on('impact', ({ pos }) => this.fright(pos, 0.13, 0.45));
    bus.on('enemy_killed', (k) => { if (k.silent || !k.pos) return; this.beckon(k.pos); if (!k.elite && this.since > OFTEN && this.random() < 0.6) this.leave(k); });
    bus.on('shore_sound', ({ what, pos }) => { if (what === 'tree-fall') this.beckon(pos); });
  }

  // --- where one may be: 0 nowhere (water, a bed, a steep face, what stands there), 1 to cross only (a road, an Elite's ground, the start), 2 to stay
  chart() {
    const { land, rooted, ways, start } = this.ctx, map = new Uint8Array(N * N);
    const spot = (x, z, r, v) => { const q = Math.ceil(r / CELL), i0 = Math.floor((x + HALF) / CELL), j0 = Math.floor((z + HALF) / CELL); for (let j = Math.max(0, j0 - q); j <= Math.min(N - 1, j0 + q); j++) for (let i = Math.max(0, i0 - q); i <= Math.min(N - 1, i0 + q); i++) if (Math.hypot(mid(i) - x, mid(j) - z) < r) map[j * N + i] = Math.min(map[j * N + i], v); };
    const e = CELL / 2, wet = (x, z) => land.shore(x, z) < 0.012 || Math.min(land.shore(x - e, z - e), land.shore(x + e, z - e), land.shore(x - e, z + e), land.shore(x + e, z + e)) < 0;     // (a square is dry to its corners)
    for (let k = 0; k < N * N; k++) { const x = mid(k % N), z = mid((k / N) | 0); map[k] = Math.max(Math.abs(x), Math.abs(z)) > PLAY - 0.12 || wet(x, z) || land.slope(x, z) > 0.9 ? 0 : 2; }
    for (const line of ways) for (const [x, z] of line) spot(x, z, 0.18, 1);
    for (const t of land.tops) spot(t.x, t.z, 0.78, 1);
    spot(start.x, start.z, 0.42, 1);
    for (const p of land.river) spot(p.x, p.z, p.half + 0.05, 0);
    for (const p of rooted) spot(p.x, p.z, p.r + 0.03, 0);
    return map;
  }
  may(x, z) { return this.map[square(x, z)]; }
  // is it out in the open there, for the player to see? (`veil`: the squares that a plant hangs over, seen from above)
  open(x, z) { return !this.veil?.[square(x, z)]; }
  veiled(meadow) {
    const map = this.veil = new Uint8Array(N * N); for (const { kind, sorted } of meadow.kinds) for (let i = 0; i < sorted.length; i += 8) { const x = sorted[i], z = sorted[i + 2], tall = kind.tall * sorted[i + 3]; if (tall < 0.045) continue; const r = 0.35 * tall, q = Math.ceil(r / CELL), ci = Math.floor((x + HALF) / CELL), cj = Math.floor((z + HALF) / CELL); for (let b = Math.max(0, cj - q); b <= Math.min(N - 1, cj + q); b++) for (let a = Math.max(0, ci - q); a <= Math.min(N - 1, ci + q); a++) if (Math.hypot(mid(a) - x, mid(b) - z) < r + CELL / 2) map[b * N + a] = 1; }
  }
  // can it go straight from here to there?
  clear(x, z, X, Z, least = 1) { const n = Math.ceil(Math.hypot(X - x, Z - z) / 0.03); for (let i = 1; i <= n; i++) if (this.may(x + (X - x) * i / n, z + (Z - z) * i / n) < least) return false; return true; }

  // where the families live as a night begins: by water, one by each living spring, the others well apart, and one (FIRST) in the picture from its first second
  settle(random) {
    const { land, start } = this.ctx, homes = [], good = [], near = [];
    for (let k = 0; k < N * N; k++) if (this.map[k] === 2) { const x = mid(k % N), z = mid((k / N) | 0), d = land.shore(x, z); if (Math.hypot(x - start.x, z - start.z) < 0.9) near.push([x, z]); if (d > 0.03 && d < 0.2 && land.slope(x, z) < 0.3) good.push([x, z]); }
    for (let f = 0; f < FAMILIES.length; f++) {
      const w = land.springs?.[f], by = w ? good.filter(([x, z]) => Math.hypot(x - w.x, z - w.z) < w.r + 0.12) : good, from = f === FIRST ? near : by.length ? by : good; let best = null, top = -9;
      for (let i = 0; i < 160 && from.length; i++) {
        const [x, z] = from[(random() * from.length) | 0], s = Math.hypot(x - start.x, z - start.z), apart = homes.reduce((d, h) => Math.min(d, Math.hypot(h.x - x, h.z - z)), 3); let room = 0;
        for (let a = 0; a < 12; a++) if (this.clear(x, z, x + 0.17 * Math.cos(a * TAU / 12), z + 0.17 * Math.sin(a * TAU / 12), 2)) room++;
        const score = room / 12 * 1.5 + (f === FIRST ? -3 * Math.abs(s - 0.62) + 0.5 * (x * start.x + z * start.z < start.x * start.x + start.z * start.z - 0.3) : Math.min(1.7, apart)) + 0.3 * random(); if (score > top) { top = score; best = { x, z }; }
      }
      if (best) homes.push({ ...best, from: best });
    }
    return homes;
  }

  // a new night: every one at home, in the shell it had
  deal() {
    const random = this.random = rng(this.ctx.seed * 211 + 5), land = this.land; this.kin = []; this.shells = []; this.husks = []; this.chain = null; this.since = 0; this.rest = 0; this.found = FINDS; this.slow = 0; this.gone = { x: 0, z: 0 };
    this.meets = this.moved = this.taps = this.chains = this.swaps = this.broken = this.fallen = 0;      // (of this night: stories count these)
    this.homes.forEach((home, f) => {
      let S = 0.0445 - 0.0014 * f + 0.0015 * random(); home.moves = 0; home.kin = []; home.x = home.from.x; home.z = home.from.z; home.lost = 0;
      for (let i = 0; i < FAMILIES[f]; i++, S *= 0.77 + 0.07 * random()) {
        let x = home.x, z = home.z, best = -9;
        for (let q = 0; q < 24; q++) { const a = random() * TAU, d = 0.03 + 0.12 * random(), X = home.x + Math.cos(a) * d, Z = home.z + Math.sin(a) * d, apart = this.kin.reduce((m, o) => Math.min(m, Math.hypot(o.x - X, o.z - Z)), 0.09); if (this.may(X, Z) === 2 && apart > best) { best = apart; x = X; z = Z; } }
        const kind = (this.kin.length * 3 + f + ((random() * 2) | 0)) % OWN, shell = this.shell(kind, needs(S) * (0.47 + 0.07 * random()), random()), c = {
          i: this.kin.length, home, S, x, z, y: land.at(x, z), yaw: random() * TAU, hop: 0, vy: 0, shell, own: random(), hand: random() < 0.75 ? 1 : -1, out: 0, outTo: 0, eyes: 0, eyesTo: 0, walk: random(), go: 0, v: 0, knock: 9, tap: 0, hold: 0, feed: 0, feeds: false, look: 0, lookTo: 0, bare: 0, rock: 0, rockV: 0, proud: 0, trek: 0, ux: x, uz: z, dash: 0, tired: 0, met: 4 * random(), who: null,
          mode: 'rest', wait: 1 + random() * 14, scare: 0, quiet: 0, due: -1, lit: 0, tx: x, tz: z, after: null, line: null, place: null, swap: null, stuck: 0, call: 0, cx: 0, cz: 0, awake: this.ctx.awakeAt(x, z), was: { kind, q: shell.q }, glass: -9, near: 9, gx: 0, gz: 0,
        };
        shell.owner = c; this.kin.push(c); home.kin.push(c); c.mode = 'feed'; c.wait = 0.2 + 3 * random() * (f !== FIRST); c.out = c.eyes = 1; this.body(c, 0);
      }
    });
    if (this.homes[FIRST]) this.find(this.homes[FIRST], () => false);
  }
  shell(kind, q, own) { const s = { kind, q, own, tone: (own * 7.7) % 1, x: 0, y: 0, z: 0, yaw: 0, roll: 0, spin: 0, h: 0, vy: 0, fall: false, show: 1, sunk: 0, rock: 0, rockV: 0, age: 0, owner: null, tries: 0, wait: 0, gx: 0, gz: 0 }; this.shells.push(s); return s; }
  say(what, x, y, z, hard) { if (Math.hypot(x - this.jelly.x, z - this.jelly.z) < 2.6) bus.emit('shore_sound', { what, pos: new THREE.Vector3(x, y, z), hard }); }

  // --- what frightens them
  // (shut within r of it; out to twice that, or `felt` m, they only jump where they stand)
  fright(pos, r, felt) { for (const c of this.kin) { const d = Math.hypot(c.x - pos.x, c.z - pos.z); if (d > felt || Math.abs(c.y - pos.y) > 0.4) continue; if (d < r) this.startle(c, 0.9 + 0.9 * c.own + 0.6 * (1 - d / r)); else if (!c.swap && !c.hop && !c.vy && c.out > 0.6) { c.vy = (0.1 + 0.1 * c.own) * (1.2 - d / felt); c.rockV += (c.own - 0.5) * 6; } } }
  // does it sit on the rim of the Stillclaw's fight? (src/stillclaw-end.js gives those homes that are none of the shore's.) It stays there, in its shell or looking out, till it is sent to the empty shell: it goes nowhere by itself
  sits(c) { return !this.homes.includes(c.home); }
  // something is coming by: out of its way in a run, each its own way, and then on with what it was about
  dash(c, x, z) {
    if (c.tired > 0 || c.line || c.swap || c.out < 0.5 || this.sits(c)) return; const r = this.random, away = Math.atan2(c.x - x, c.z - z);
    for (let i = 0; i < 6; i++) { const a = away + (r() - 0.5) * (1.6 + 0.4 * i), d = 0.09 + 0.07 * r(), X = c.x + Math.sin(a) * d, Z = c.z + Math.cos(a) * d; if (this.may(X, Z) !== 2 || !this.clear(c.x, c.z, X, Z)) continue; c.dash = 1.1; c.tired = 1.6 + c.own; c.tx = X; c.tz = Z; c.stuck = 0; if (c.mode === 'greet') c.mode = 'rest'; return; }
  }
  startle(c, long) {
    if (c.swap) return;               // (half way from one shell to the next: in, whatever is coming)
    if (c.scare <= 0 && (c.out > 0.25 || c.eyes > 0.3)) { c.vy = 0.2 + 0.12 * c.own; c.rockV += (c.own - 0.5) * 9; this.say('shell-tap', c.x, c.y, c.z, 0.35 + 0.4 * c.S / 0.032); }
    c.scare = Math.max(c.scare, long); c.due = -1;
  }
  // something has fallen: those near by will come a little closer to it, each in its own time
  beckon(pos) { for (const c of this.kin) if (Math.hypot(c.x - pos.x, c.z - pos.z) < 1.1 && !c.line && !c.swap) { c.call = 0.8 + 2.2 * c.own; c.cx = pos.x; c.cz = pos.z; } }
  come(c) {
    if (this.sits(c)) return; const dx = c.cx - c.x, dz = c.cz - c.z, d = Math.hypot(dx, dz) + 1e-5;
    for (const far of [0.3, 0.18, 0.09]) { const l = Math.min(far, d - 0.09), x = c.x + dx / d * l, z = c.z + dz / d * l; if (l < 0.03 || this.may(x, z) !== 2 || !this.clear(c.x, c.z, x, z)) continue; c.tx = x; c.tz = z; c.mode = 'walk'; c.after = null; c.proud = Math.max(c.proud, 12); c.stuck = 0; return; }
  }
  sense(c, dt, bugs) {
    const J = this.jelly, W = this.ctx.weave; c.near = Math.hypot(c.x - J.x, c.z - J.z); c.scare = Math.max(0, c.scare - dt); c.quiet -= dt;
    // (it is what moves that frightens: a jelly that keeps still beside them can watch)
    if (Math.abs(J.y - c.y) < 0.16) { const close = c.awake > 0.6 ? 0.7 * NEAR : NEAR; if (this.speed > (c.near < 0.075 ? 0.01 : c.near < close ? 0.05 : Infinity)) this.startle(c, 0.8 + 0.8 * c.own); else if (c.near < WARY && this.speed > 0.12 && (J.x - c.x) * this.gone.x + (J.z - c.z) * this.gone.z < 0) this.dash(c, J.x, J.z); } c.tired -= dt; c.met -= dt;
    if ((this.frame + c.i) % 6 === 0) {
      for (const e of bugs) if (Math.abs(e.pos.y - c.y) < 0.3) { const d = Math.hypot(e.pos.x - c.x, e.pos.z - c.z) - e.r; if (d < 0.07) { this.startle(c, 0.9 + 0.7 * c.own); break; } if (d < 0.2) this.dash(c, e.pos.x, e.pos.z); }
      for (const a of this.birds) if (a.mode !== 'fly' && a.speed > 0.01 && Math.hypot(a.x - c.x, a.z - c.z) < 0.075) { this.dash(c, a.x, a.z); break; }      // (from under a Rosewade's foot)
      c.awake = this.ctx.awakeAt(c.x, c.z);
    }
    // light goes by in the cracks: a knock back, each a moment after it has passed
    const lit_ = W.read(W.glow, c.x, c.z); if (lit_ > 0.3 && c.lit <= 0.3 && c.quiet <= 0 && c.near > 0.13 && !c.swap && c.go < 0.3) c.due = 0.06 + 0.3 * c.own;
    c.lit = lit_;
    if (c.due > 0 && (c.due -= dt) <= 0) { c.quiet = 5 + 4 * c.own; this.knock(c, 0.22); if (c.mode === 'rest') c.wait = Math.min(c.wait, 0.5 + c.own); }
  }
  knock(c, hard) { c.knock = 0; c.rockV += (c.hand * 2.4); this.taps++; this.say('shell-tap', c.x, c.y, c.z, hard); }

  // --- going
  // toward (x, z) at v (m/s): it turns, and goes as far as it faces the way. How far it still has to go
  to(c, x, z, v, dt, least = 2) {
    const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); c.outTo = 1; c.eyesTo = 1;
    if (d < 0.002 || c.out < 0.45) return d;
    const off = wrap(Math.atan2(dx, dz) - c.yaw), turn = clamp(off * 7, -3 - v * 40, 3 + v * 40) * dt, go = Math.min(d, v * smooth(0.45, 0.9, c.out) * Math.max(0, Math.cos(off)) ** 2 * smooth(0, 0.014, d + 0.002) * dt), X = c.x + dx / d * go, Z = c.z + dz / d * go;
    c.yaw += turn; c.stuck += dt;
    if (this.may(X, Z) >= Math.min(least, this.may(c.x, c.z))) { c.x = X; c.z = Z; if (go > v * dt * 0.3) c.stuck = 0; c.v += go / Math.max(dt, 1e-4); }
    c.walk += (go + Math.abs(turn) * c.S * 0.3) / (c.S * STRIDE / DOWN); c.go += (Math.min(1, (go / dt) / 0.012 + Math.abs(turn / dt) * 0.4) - c.go) * ease(12, dt);
    return d;
  }
  face(c, yaw, dt) { const turn = clamp(wrap(yaw - c.yaw) * 7, -4, 4) * dt; c.yaw += turn; c.walk += Math.abs(turn) * 0.6; c.go = Math.max(c.go, Math.min(1, Math.abs(turn / dt) * 0.4)); return Math.abs(wrap(yaw - c.yaw)); }
  // somewhere to go to from here, `near` to `far` off, that it can walk straight to: by water if there is any (for the first tries)
  course(c, near, far) {
    const r = this.random; for (let i = 0; i < 24; i++) { const a = c.yaw + (r() - 0.5) * (2.4 + 0.16 * i), d = near + (far - near) * r(), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d; if (this.may(x, z) === 2 && (i > 15 || (this.open(x, z) && this.land.shore(x, z) < (i > 7 ? 9 : 0.09))) && this.clear(c.x, c.z, x, z, Math.min(2, this.may(c.x, c.z)))) { c.tx = x; c.tz = z; return true; } }
    return false;
  }
  // The long way, the family in a line behind it: over the open salt, across a road if one lies in the way, to somewhere else near where the player looks. Never at the jelly, nor close by it
  trek(c) {
    const r = this.random, E = this.eye, J = this.jelly; if (!E || Math.hypot(c.x - E.x, c.z - E.z) > E.r + SPREAD + 0.3) return false; let best = -9;
    for (let i = 0; i < 30; i++) {
      const a = r() * TAU, d = (0.2 + 0.75 * r()) * E.r, x = E.x + Math.sin(a) * d, z = E.z + Math.cos(a) * d, l = this.way(c.x, c.z, x, z); if (!l) continue;
      const s = 0.8 * l + 0.4 * smooth(0.2, 0.04, this.land.shore(x, z)) + 0.3 * r() - 0.15 * Math.abs(wrap(Math.atan2(x - c.x, z - c.z) - c.yaw)) + (this.sees(x, c.y, z) ? 0.3 : 0) + (this.open(x, z) ? 0.5 : 0) + (this.homes.some((h) => h !== c.home && Math.hypot(h.x - x, h.z - z) < 0.2) ? 0.3 : 0); if (s > best) { best = s; c.ux = x; c.uz = z; }
    }
    if (best < 0) return false; this.setOff(c, c.ux, c.uz); return true;
  }
  setOff(c, x, z) { c.trek = 1; c.ux = c.tx = c.home.x = x; c.uz = c.tz = c.home.z = z; c.mode = 'walk'; c.stuck = 0; this.lead(c, 40); }
  // how long the straight way from here to there is, if a family may take it; 0: it may not
  way(x0, z0, x, z) {
    const { x: jx, z: jz } = this.jelly, dx = x - x0, dz = z - z0, l = Math.hypot(dx, dz); if (l < 0.28 || l > 1.9 || this.may(x, z) !== 2 || !this.clear(x0, z0, x, z)) return 0;
    let road = 0; for (let q = 0; q < l; q += 0.04) if (this.may(x0 + dx * q / l, z0 + dz * q / l) === 1) road += 0.04; if (road > LONG) return 0;
    const by = (px, pz, r) => { const k = clamp(((px - x0) * dx + (pz - z0) * dz) / (l * l), 0, 1); return Math.hypot(x0 + dx * k - px, z0 + dz * k - pz) < r; }; return by(jx, jz, 0.2) || this.elites.some((e) => !e.dead && by(e.base.x, e.base.z, e.wasAwake ? 1 : 0.35)) ? 0 : l;
  }
  // the rest of the family that is near and free, each after the one before
  lead(c, long) { let last = c; for (const o of c.home.kin) { if (o === c || o.line || o.scare > 0 || o.swap || Math.hypot(o.x - last.x, o.z - last.z) > 0.45) continue; o.after = last; o.wait = long; o.stuck = 0; last = o; } }
  // two that meet stop, and knock on each other's shells
  greet(c) { for (const o of this.kin) if (o !== c && o.home !== c.home && o.met <= 0 && !o.line && !o.swap && o.scare <= 0 && o.dash <= 0 && o.out > 0.6 && o.mode !== 'home' && Math.hypot(o.x - c.x, o.z - c.z) < 0.03 + 0.7 * (o.shell.q + c.shell.q)) { for (const [a, b, t] of [[c, o, 0.3], [o, c, 0.75]]) { a.mode = 'greet'; a.who = b; a.wait = 2.3; a.due = t; a.met = 14 + 10 * a.own; } this.meets++; return; } }

  // --- one step of a life
  live(c, dt) {
    const r = this.random; c.v = 0; c.outTo = 0; c.eyesTo = 0; c.feeds = false; c.wait -= dt; c.knock += dt; const sits = this.sits(c); if (sits) { c.trek = c.dash = 0; c.stroll = false; if (c.mode === 'walk') c.mode = 'rest'; }
    if (c.scare > 0) { c.mode = 'peek'; c.wait = 0.45 + 0.6 * c.own; c.hold = c.dash = 0; return; }      // (its eyes come first, then the rest of it)
    if (c.mode === 'peek') { c.eyesTo = 1; if (c.wait <= 0) { c.mode = c.line ? 'line' : c.after ? 'after' : 'rest'; c.wait = c.line ? 0 : c.after ? 24 : 0.3 + r(); if (c.stroll) { c.stroll = false; if (this.course(c, 0.15, 0.45)) c.mode = 'walk'; } if (c.trek && !c.after && !c.line) c.mode = 'walk'; } return; }
    if (c.line) return;                                                 // (the chain says where it goes: `queue`)
    if (c.dash > 0) { if (this.to(c, c.tx, c.tz, 0.2, dt, 1) < 0.008 || (c.dash -= dt) <= 0 || c.stuck > 0.4) { c.dash = 0; c.stuck = 0; c.wait = c.after ? 24 : 0.3 + 0.6 * c.own; if (c.trek && !c.after) { c.mode = 'walk'; c.tx = c.ux; c.tz = c.uz; } else c.mode = 'rest'; } return; }
    if (c.mode === 'greet') { c.outTo = c.eyesTo = 1; const o = c.who; this.face(c, Math.atan2(o.x - c.x, o.z - c.z), dt); if (c.wait <= 0 || o.who !== c) { c.who = null; c.mode = c.trek ? 'walk' : 'rest'; c.wait = 0.3; } return; }
    if (c.call > 0 && !this.fight && (c.call -= dt) <= 0) this.come(c);       // (once the fight is over)
    if (this.may(c.x, c.z) < 2 && c.mode !== 'home' && !(c.trek && c.mode === 'walk') && !(c.after?.trek || c.after?.after)) { c.mode = 'home'; c.after = null; const h = this.nearest(c); c.tx = h.x; c.tz = h.z; }     // (never for long on a road)
    if (c.mode === 'home') { if (this.to(c, c.tx, c.tz, 0.075, dt, 1) < 0.006 || c.stuck > (this.may(c.x, c.z) === 2 ? 1 : 4)) { c.mode = 'rest'; c.stuck = 0; } return; }
    if (c.after) {                                                      // one after another, close behind
      const a = c.after, back = 0.62 * a.shell.q + 0.62 * c.S, x = a.x - Math.sin(a.yaw) * back, z = a.z - Math.cos(a.yaw) * back;
      c.trek = a.trek; if (c.wait <= 0 || Math.hypot(a.x - c.x, a.z - c.z) > 0.5 || c.stuck > 2 || a.line) { c.trek = 0; c.after = null; c.mode = 'rest'; c.wait = 1 + 3 * r(); c.stuck = 0; return; }
      c.outTo = c.eyesTo = 1; const l = Math.hypot(x - c.x, z - c.z); if (l > 0.012 && this.may(x, z)) this.to(c, x, z, 0.05 + 0.5 * Math.min(0.08, l), dt, a.trek ? 1 : 2); else { c.stuck = 0; c.feeds = a.feeds; }
      return;
    }
    if (c.mode === 'walk') {      // (a crab goes by fits and starts; over a road it doesn't stop)
      const road = this.may(c.x, c.z) === 1, v = !c.trek ? 0.032 : road ? 0.08 : 0.06 * smooth(-0.85, -0.55, Math.sin(this.t * 1.4 + c.own * 40)); if (c.trek && !road && c.met <= 0 && (this.frame + c.i) % 6 === 0) this.greet(c);
      if (this.to(c, c.tx, c.tz, v, dt, c.trek ? 1 : 2) < 0.006 || c.stuck > 1.8) { c.stuck = c.trek = 0; c.mode = 'feed'; c.wait = 1.5 + 3 * r(); } return;
    }
    if (c.mode === 'feed') { c.outTo = c.eyesTo = 1; c.feeds = true; if (c.wait <= 0) { c.mode = 'rest'; c.wait = 0; } return; }
    if (c.wait > 0) return; if (sits) { c.mode = 'peek'; c.wait = 0.8 + 2 * r(); return; }
    const kin = c.home.kin;
    if (c === kin[0]) { if (this.husks.includes(c.home.find)) c.wait = 1; else if (++c.home.moves % 4 && this.trek(c)) return; else if (this.course(c, 0.1, 0.45)) { c.mode = 'walk'; this.lead(c, 26); } else c.wait = 1 + 2 * r(); }      // the biggest first, and the rest in a line after it
    else if (r() < 0.7 && this.course(c, 0.04, 0.2)) c.mode = 'walk'; else { c.mode = 'peek'; c.wait = 0.6 + r(); }
    c.lookTo = (r() - 0.5) * 2.4;
  }
  // the nearest it may stay, or as far along the way there, round whatever stands in it, as it can go straight
  nearest(c) {
    const from = square(c.x, c.z), was = new Map([[from, from]]), next = [from], at = (k) => ({ x: mid(k % N), z: mid((k / N) | 0) });
    for (const k of next) {
      if (this.map[k] === 2) { let p = k; for (; was.get(p) !== from; p = was.get(p)) { const q = at(p); if (this.clear(c.x, c.z, q.x, q.z)) break; } return at(p); }
      for (const q of [k - 1, k + 1, k - N, k + N]) if (this.map[q] && !was.has(q)) { was.set(q, k); next.push(q); }
    }
    return c.home;
  }

  // A few families are about wherever the player looks. Left with fewer, the one furthest off that nobody sees is set down on ahead, just out of the picture, and starts across it
  follow(dt, { sees, low }) {
    const E = this.eye, near = (h) => Math.hypot(h.x - E.x, h.z - E.z); if ((this.slow -= dt) > 0) return; this.slow = 0.4;
    for (const s of this.husks) if (s.found && !this.chain && near(s) > E.r + 1.2 && !sees(s.x, s.y, s.z, 0.2)) { this.husks.splice(this.husks.indexOf(s), 1); this.shells.splice(this.shells.indexOf(s), 1); break; }      // (one nobody came for)
    const free = (h) => h.kin.every((c) => !c.line && !c.swap && !sees(c.x, c.y, c.z, 0.25)); const on = Math.hypot(this.gone.x, this.gone.z); let far = null, most = 0, about = 0; for (const h of this.homes) { const d = Math.min(...h.kin.map(near)); h.lost = h.kin.some((c) => sees(c.x, c.y, c.z) && this.open(c.x, c.z)) ? 0 : h.lost + 0.4; const behind = on > 0.15 && h.lost > 0 && (h.kin[0].x - E.x) * this.gone.x + (h.kin[0].z - E.z) * this.gone.z < -0.3 * on; if (d < E.r + SPREAD && h.lost < IDLE && !behind) about++; else if (d > most && free(h)) { most = d; far = h; } }
    if (!far || about >= ABOUT + (this.ctx.awakeAt(E.x, E.z) > 0.6) - (low ? 1 : 0)) return;
    const r = this.random, X = E.x + clamp(this.gone.x * 2.2, -0.9, 0.9), Z = E.z + clamp(this.gone.z * 2.2, -0.9, 0.9), { land } = this; let best = -9, spot = null; const consider = (x, z, to, more) => { const s = 0.3 * smooth(0.25, 0.05, land.shore(x, z)) + 0.25 * r() - Math.hypot(x - X, z - Z) + (this.open(x, z) ? 0.3 : 0) + more; if (s > best) { best = s; spot = { x, z, to }; } };
    // (from somewhere in the picture straight outward till nobody sees it: so there is a clear way in from there. Failing that, anywhere just outside)
    for (let i = 0; i < 20; i++) {
      const b = r() * TAU, e = 0.65 * E.r * Math.sqrt(r()), tx = E.x + Math.sin(b) * e, tz = E.z + Math.cos(b) * e; if (this.may(tx, tz) !== 2 || !this.open(tx, tz) || !sees(tx, land.at(tx, tz), tz, -0.08)) continue;
      for (let j = 0; j < 9; j++) { const a = (j + r()) / 9 * TAU, dx = Math.sin(a) * 0.04, dz = Math.cos(a) * 0.04; let x = tx, z = tz, n = 0; while (this.may(x, z) && n < 45 && sees(x, land.at(x, z), z, 0.32)) { x += dx; z += dz; n++; } if (n < 45 && this.free(far, x, z) && this.way(x, z, tx, tz)) consider(x, z, { x: tx, z: tz }, 1.5); }
    }
    for (let i = 0; i < 30 && !spot; i++) { const a = r() * TAU, d = 0.4 + (E.r + SPREAD - 0.45) * r(), x = E.x + Math.sin(a) * d, z = E.z + Math.cos(a) * d; if (this.free(far, x, z) && !sees(x, land.at(x, z), z, 0.32)) consider(x, z, null, 0); }
    if (spot) { this.settleAt(far, spot, sees); if (spot.to && !this.husks.includes(far.find)) this.setOff(far.kin[0], spot.to.x, spot.to.z); }
  }
  free(h, x, z) { return this.may(x, z) === 2 && this.homes.every((o) => o === h || Math.hypot(o.x - x, o.z - z) > 0.35); }
  settleAt(h, { x, z }, sees) {
    const r = this.random, { land } = this; h.x = x; h.z = z; h.lost = 0; this.moved++;
    for (const c of h.kin) {
      let best = -9; for (let q = 0; q < 16; q++) { const a = r() * TAU, d = 0.02 + 0.1 * r(), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, apart = this.kin.reduce((m, o) => (o === c ? m : Math.min(m, Math.hypot(o.x - X, o.z - Z))), 0.09); if (this.may(X, Z) === 2 && apart > best && !sees(X, land.at(X, Z), Z, 0.12)) { best = apart; c.x = X; c.z = Z; } }
      if (best < 0) { c.x = x; c.z = z; } Object.assign(c.shell, c.was); Object.assign(c, { mode: 'rest', wait: c === h.kin[0] ? 0.1 : 1.5 + 2 * r(), scare: 0, dash: 0, trek: 0, after: null, call: 0, stuck: 0, out: 1, eyes: 1, proud: 0, who: null, met: 2, yaw: Math.atan2(this.eye.x - x, this.eye.z - z) + r() - 0.5 }); this.body(c, 0);
    }
    if (this.found > FINDS && !this.husks.length && !this.chain) this.find(h, sees);
  }
  // an empty shell beside a family, put there unseen: just what the biggest of them wants, and so the rest each want the one before's (`who`)
  find(h, sees) {
    const [c] = h.kin, r = this.random, q = needs(c.S) * 1.02;
    for (let i = 0; i < 20; i++) { const a = r() * TAU, d = 0.09 + 0.08 * r(), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d; if (this.may(x, z) !== 2 || this.land.slope(x, z) > 0.35 || sees(x, this.land.at(x, z), z, 0.1) || !this.who(x, z, q)) continue; const s = this.shell((c.shell.kind + 1 + ((r() * 3) | 0)) % OWN, q, r()); Object.assign(s, { x, z, yaw: r() * TAU, roll: Math.PI, found: true, wait: 0.3 }); s.y = this.land.at(x, z); s.h = this.lies(s); this.husks.push(s); h.find = s; this.found = 0; return; }
  }

  // its body follows: out and in, a hop, how the ground lies under it
  body(c, dt) {
    const L = this.land, e = 0.016, s = c.shell, D = this.sizes[s.kind], fit = s.q / needs(c.S);
    c.out += (Math.max(c.outTo, 0) - c.out) * ease(c.outTo < c.out ? 26 : 3.2, dt); c.eyes += (c.eyesTo - c.eyes) * ease(c.eyesTo < c.eyes ? 30 : 4.5, dt); if (!c.v) c.go *= Math.exp(-9 * dt);
    c.feed += ((c.feeds ? 1 : 0) - c.feed) * ease(4, dt); c.bulge = smooth(1, 0.5, fit); c.proud = Math.max(0, c.proud - dt);
    if (c.near < 0.8) c.lookTo = clamp(wrap(Math.atan2(this.jelly.x - c.x, this.jelly.z - c.z) - c.yaw), -1.3, 1.3); c.look += (c.lookTo - c.look) * ease(5, dt);
    c.tap = Math.max(c.hold, c.knock < 0.36 ? Math.abs(Math.sin(c.knock / 0.36 * TAU)) : 0);
    if (c.vy || c.hop > 0) { c.vy -= 4.2 * dt; c.hop += c.vy * dt; if (c.hop <= 0) { c.hop = 0; c.vy = 0; } }
    c.rockV += (-c.rock * 260 - c.rockV * 9) * dt; c.rock = clamp(c.rock + c.rockV * dt, -0.6, 0.6);
    const k = dt ? ease(10, dt) : 1; c.gx += ((L.at(c.x + e, c.z) - L.at(c.x - e, c.z)) / (2 * e) - c.gx) * k; c.gz += ((L.at(c.x, c.z + e) - L.at(c.x, c.z - e)) / (2 * e) - c.gz) * k; c.y = L.at(c.x, c.z);
    if ((this.frame + c.i) % 30 === 0 || !dt) c.glass = this.glassBy(c.x, c.z);
    if (s.owner !== c) return;
    const low = (D.down - 0.05) * s.q; s.x = c.x; s.z = c.z; s.yaw = c.yaw; s.h = low + (Math.max(low, (0.2 + 0.05 * Math.min(1, c.proud)) * c.S + 0.2 * low) - low) * smooth(0, 1, c.out); s.roll = 0; s.low = s.h - low;
  }
  // how high the water lies that would show it: the pool beside it, or what stands on the woken plates under it
  glassBy(x, z) { const L = this.land; for (let a = 0; a < 8; a++) { const y = L.level(x + Math.cos(a * TAU / 8) * 0.07, z + Math.sin(a * TAU / 8) * 0.07); if (y > -1) return y; } return this.ctx.awakeAt(x, z) > 0.5 ? L.at(x, z) : -9; }

  // the jelly goes through them: whatever is shut, or empty, is shoved aside, and rocks
  shove(o, q, dt) {
    const J = this.jelly, dx = o.x - J.x, dz = o.z - J.z, d = Math.hypot(dx, dz) + 1e-5, room = 0.034 + 0.42 * q; if (d > room || Math.abs(J.y - this.land.at(o.x, o.z)) > 0.06) return false;
    const k = Math.min(room - d, 0.5 * dt), x = o.x + dx / d * k, z = o.z + dz / d * k; if (this.may(x, z)) { o.x = x; o.z = z; o.rockV += 14 * dt * (o.own - 0.5 > 0 ? 1 : -1) * 6; }
    return true;
  }
  // no two in one place
  part(dt) {
    const K = this.kin; for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) {
      const a = K[i], b = K[j], dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(dx) > 0.06 || Math.abs(dz) > 0.06 || a.swap || b.swap || (a.placed && b.placed)) continue;
      const d = Math.hypot(dx, dz) + 1e-5, room = 0.55 * (a.shell.q + b.shell.q) + 0.004; if (d >= room) continue;
      const m = a.v && !b.v ? 1 : b.v && !a.v ? 0 : 0.5, k = Math.min(room - d, 0.05 * dt); if (!a.v && !b.v) continue;
      const x = (dx * 0.64 - dz * 0.77) / d * k, z = (dz * 0.64 + dx * 0.77) / d * k;      // (at a slant, so that it goes round the other and not up against it)
      if (m) this.aside(a, -x * m, -z * m); if (m < 1) this.aside(b, x * (1 - m), z * (1 - m));
    }
  }
  aside(c, dx, dz) { if (this.may(c.x + dx, c.z + dz) !== 2) return; c.x += dx; c.z += dz; c.walk += Math.hypot(dx, dz) / (c.S * STRIDE / DOWN); c.go = Math.max(c.go, 0.5); }      // (it steps aside)

  // --- the shell chain
  // A bug has fallen (an enemy_killed event): its husk stays behind, if there is anyone near to want it. Whether one did
  leave({ pos, r }) {
    if (this.husks.length > 1 || r < 0.025 || this.may(pos.x, pos.z) !== 2 || this.land.slope(pos.x, pos.z) > 0.35) return false;
    const want = this.who(pos.x, pos.z); if (!want) return false;
    const s = this.shell(OWN + (this.fallen++ % 2), clamp(r * 1.15, needs(want[0].S) * 0.92, needs(want[0].S) * 1.18), this.random());
    Object.assign(s, { x: pos.x, z: pos.z, fall: true, show: 0, h: Math.max(0.01, pos.y - this.land.at(pos.x, pos.z)), vy: 0.55, yaw: this.random() * TAU, roll: this.random() * TAU, spin: 9 + 4 * this.random() });
    this.husks.push(s); this.since = 0;
    return true;
  }
  // who would come for a shell of size q lying here: the biggest first, each with a smaller one than the one before; from close by, if there are enough
  who(x, z, q = 0) { return this.round(x, z, q, 0.6) || this.round(x, z, q, 1.2); }
  round(x, z, q, far) {
    const near = this.kin.filter((c) => !c.line && !c.swap && c.shell.q < needs(c.S) * 0.95 && Math.hypot(c.x - x, c.z - z) < far && this.clear(c.x, c.z, x, z)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 8).sort((a, b) => b.S - a.S), line = [];
    for (const c of near) { q ||= needs(c.S); if (c.shell.q > q * 0.97 || q > needs(c.S) * 1.6) continue; line.push(c); q = c.shell.q; if (line.length === 6) break; }
    return line.length > 2 ? line : null;
  }
  // where each stands: in a row behind it, every one's claws on the shell before it. `yaw` is the way they all face
  range(C) {
    const H = C.husk, line = C.line; let ax = 0, az = 0; for (const c of line) { ax += c.x - H.x; az += c.z - H.z; } const to = Math.atan2(ax, az);
    for (let i = 0; i < 24; i++) {
      const a = to + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU / 24, sx = Math.sin(a), sz = Math.cos(a); let l = 0, q = H.q, kind = H.kind, good = true;
      const spots = line.map((c) => { l += this.sizes[kind].back * q * 0.97 + 0.6 * c.S; q = c.shell.q; kind = c.shell.kind; const x = H.x + sx * l, z = H.z + sz * l; if (this.may(x, z) !== 2 || this.land.slope(x, z) > 0.4) good = false; return { x, z }; });
      if (!good || this.kin.some((o) => !line.includes(o) && spots.some((p) => Math.hypot(o.x - p.x, o.z - p.z) < 0.035))) continue;
      line.forEach((c, k) => { c.place = spots[k]; c.placed = false; }); C.yaw = a + Math.PI; return true;
    }
    return false;
  }
  begin(H) {
    const line = this.who(H.x, H.z, H.q), C = line && { husk: H, line, yaw: 0, t: 0, still: 0, phase: 'find', at: 0, first: null }; if (!C || !this.range(C)) return false;
    C.first = line.reduce((a, b) => (Math.hypot(b.x - H.x, b.z - H.z) < Math.hypot(a.x - H.x, a.z - H.z) ? b : a)); const side = Math.sign(Math.sin(Math.atan2(C.first.x - H.x, C.first.z - H.z) - C.yaw)) || 1;
    C.by = { x: H.x + Math.cos(C.yaw) * side * (0.5 * H.q + 0.5 * C.first.S), z: H.z - Math.sin(C.yaw) * side * (0.5 * H.q + 0.5 * C.first.S) }; if (!this.may(C.by.x, C.by.z)) C.by = { x: H.x, z: H.z };
    line.forEach((c, i) => { c.line = C; c.after = null; c.call = c.trek = c.dash = 0; c.placed = false; c.stuck = 0; c.mode = c.scare > 0 ? 'peek' : 'line'; c.off = c === C.first ? 0 : 0.3 + 0.25 * i + 0.5 * c.own; }); this.chain = C;
    return true;
  }
  // it comes to nothing for now: the husk lies there, and is tried again after a while, a few times
  break(why) { const C = this.chain; for (const c of C.line) { c.line = null; c.place = null; c.placed = false; c.hold = 0; c.mode = c.mode === 'peek' ? 'peek' : 'rest'; c.wait = 1 + 3 * c.own; } C.husk.tries++; C.husk.wait = 6; this.chain = null; this.broken++; this.why = why; }
  queue(dt) {
    const C = this.chain;
    if (!C) { for (const H of this.husks) if (!H.fall && (H.wait -= dt) <= 0 && !this.chain && (!H.found || this.sees(H.x, H.y, H.z, 0.1)) && !this.begin(H)) { H.wait = 3; H.tries++; } return; }
    const H = C.husk, calm = C.line.every((c) => c.scare <= 0); C.t += dt; C.at += dt;
    if (C.phase === 'swap') { if (C.line.every((c) => !c.swap)) this.done(C); return; }
    if (C.moved) { C.moved = false; if (!this.range(C)) return this.break('no room'); }      // (it has been kicked along)
    if (C.t > 75) return this.break('too long');
    for (const c of C.line) {
      if (c.scare > 0 || c.mode === 'peek') { c.placed = false; continue; }
      c.outTo = c.eyesTo = 1; if ((c.off -= dt) > 0) continue;                                 // (it looks up first)
      if (c === C.first && C.phase !== 'gather' && C.phase !== 'still') {                       // the one that found it: a knock or three, then over with it
        const d = this.to(c, C.by.x, C.by.z, 0.09, dt, 1); if (d > 0.012 && c.stuck < 3) { C.at = 0; continue; }
        const facing = this.face(c, Math.atan2(H.x - c.x, H.z - c.z), dt); if (C.phase === 'find' && facing < 0.25) { C.phase = 'tap'; C.at = 0; C.knocks = 0; }
        if (C.phase === 'tap') { if (C.at > 0.45 * (C.knocks + 1)) { C.knocks++; this.knock(c, 0.45); H.rockV += 5; if (C.knocks > 2) { C.phase = 'turn'; C.at = 0; } } }
        else if (C.phase === 'turn') { c.hold = 1; const k = smooth(0.1, 1.2, C.at); H.roll = Math.PI * (1 - k); H.yaw += wrap(C.yaw - H.yaw) * ease(3 * k, dt); if (C.at > 1.4) { H.roll = 0; H.yaw = C.yaw; c.hold = 0; c.stuck = 0; C.phase = 'gather'; this.say('shell-tap', H.x, H.y, H.z, 0.5); } }
        continue;
      }
      if (Math.hypot(c.place.x - c.x, c.place.z - c.z) < 0.004) { c.stuck = 0; c.placed = this.face(c, C.yaw, dt) < 0.06; c.hold += ((c.placed ? 0.6 : 0) - c.hold) * ease(5, dt); } else { this.to(c, c.place.x, c.place.z, 0.09, dt, 1); c.placed = false; c.hold = 0; }
    }
    if (C.line.some((c) => c.stuck > 4)) { C.line.filter((c) => c.stuck > 4).forEach((c) => this.drop(c)); if (C.line.length < 3) return this.break('stuck'); C.moved = true; return; }
    if (C.phase === 'gather' && calm && C.line.every((c) => c.placed)) { C.phase = 'still'; C.at = 0; C.knocks = 0; }
    if (C.phase === 'still') {                                                                  // all there. A knock goes down the line, and then
      if (!calm || C.line.some((c) => !c.placed)) { C.phase = 'gather'; return; }
      if (C.knocks < C.line.length && C.at > 0.5 + 0.13 * C.knocks) this.knock(C.line[C.knocks++], 0.2);
      if (C.at > 1.3 + 0.13 * C.line.length) this.swap(C);
    }
  }
  drop(c) { c.line.line.splice(c.line.line.indexOf(c), 1); if (c.line.first === c) c.line.first = c.line.line[0]; c.line = null; c.place = null; c.placed = false; c.hold = 0; c.mode = 'rest'; c.wait = 2; c.stuck = 0; }
  // every one out of its own shell and into the next, one after another, all inside a second
  swap(C) {
    C.phase = 'swap'; this.swaps += C.line.length; let into = C.husk; for (const c of C.line) { c.swap = { t: -0.055 * C.line.indexOf(c), x: c.x, z: c.z, into, right: C.line.length % 2 ? 1 : -1 }; const own = c.shell; own.owner = null; into = own; c.hold = 0; }
    this.husks.splice(this.husks.indexOf(C.husk), 1); const [c] = C.line; this.say('shell-swap', c.x, c.y, c.z, clamp(C.line.length / 6, 0.4, 1));
  }
  change(c, dt) {
    const w = c.swap, s = w.into, u = clamp((w.t += dt) / 0.6, 0, 1), k = smooth(0.12, 0.86, u), dx = s.x - w.x, dz = s.z - w.z, wide = (0.5 * s.q + 0.4 * c.S) * w.right * Math.sin(Math.PI * k), l = Math.hypot(dx, dz) + 1e-5, x = w.x + dx * k - dz / l * wide, z = w.z + dz * k + dx / l * wide, d = Math.hypot(x - c.x, z - c.z);
    c.outTo = 1; c.eyesTo = u > 0.8 ? 0 : 1; c.go = u > 0 && u < 1 ? 1 : c.go; c.walk += d / (c.S * STRIDE / DOWN); if (d > 1e-5 && u < 0.8) c.yaw += wrap(Math.atan2(x - c.x, z - c.z) - c.yaw) * ease(18, dt); else c.yaw += wrap(s.yaw - c.yaw) * ease(22, dt);
    c.x = x; c.z = z; c.v = 1; c.bare = smooth(0, 0.16, u) * smooth(1, 0.84, u); c.hop = 0.25 * c.S * Math.sin(Math.PI * u);
    if (u < 1) return;
    c.shell = s; s.owner = c; c.yaw = s.yaw; c.swap = null; c.bare = 0; c.hop = 0; c.go = 0; c.out = 0.5; c.scare = 0.35 + 0.16 * this.chain.line.indexOf(c); c.rockV += 5 * w.right; this.say('shell-tap', c.x, c.y, c.z, 0.3);
  }
  done(C) {
    let last = null; this.chain = null; this.chains++; this.rest = 5;
    for (const c of C.line) { c.line = null; c.place = null; c.placed = false; c.after = last; c.wait = 0.9; c.proud = 40; c.mode = 'peek'; last = c; }
    C.line[0].stroll = true;                              // (off they go, the biggest first, each a bit prouder)
    // (what lies about with no one in it is not left to heap up: the oldest goes down into the salt)
    const lie = this.shells.filter((s) => !s.owner && !this.husks.includes(s) && !s.sunk); if (lie.length > LOOSE) lie.reduce((a, b) => (b.age > a.age ? b : a)).sunk = 0.001;
  }

  // shells with no one in them: falling, lying, rocked, going under
  lie(s, dt) {
    const L = this.land, D = this.sizes[s.kind]; s.age += dt; s.show = Math.min(1, s.show + dt * 7);
    if (s.fall) {      // the husk drops out of the burst, turning over, bounces, and lies on its back
      s.vy -= 3.4 * dt; s.h += s.vy * dt; s.roll += s.spin * dt; s.low = s.h - this.lies(s);
      if (s.low <= 0) { s.h -= s.low; s.low = 0; if (s.vy < -0.16) { s.vy *= -0.38; s.spin *= 0.55; this.say('shell-tap', s.x, L.at(s.x, s.z), s.z, 0.3); } else { s.fall = false; s.vy = 0; s.wait = 0.5; s.roll = wrap(s.roll - Math.PI); } }
      if (!s.fall) s.settling = 1; s.y = L.at(s.x, s.z); return;
    }
    if (s.settling) { s.roll *= Math.exp(-7 * dt); if (Math.abs(s.roll) < 0.01) { s.settling = 0; s.roll = Math.PI; } }
    s.rockV += (-s.rock * 200 - s.rockV * 7) * dt; s.rock = clamp(s.rock + s.rockV * dt, -0.7, 0.7);
    const e = 0.016, k = ease(12, dt); s.gx += ((L.at(s.x + e, s.z) - L.at(s.x - e, s.z)) / (2 * e) - s.gx) * k; s.gz += ((L.at(s.x, s.z + e) - L.at(s.x, s.z - e)) / (2 * e) - s.gz) * k;
    if (s.sunk) s.sunk += dt * 0.25; s.h += (this.lies(s) * (1 - 2 * smooth(0, 1, s.sunk)) - s.h) * ease(14, dt); s.low = 0; s.y = L.at(s.x, s.z);
    if (this.shove(s, s.q, dt) && this.chain?.husk === s) this.chain.moved = true;
  }
  lies(s) { const D = this.sizes[s.kind], r = s.settling ? Math.PI + s.roll : s.roll, a = Math.abs(Math.sin(r)); return s.q * (a * D.side + (1 - a) * (Math.cos(r) < 0 ? D.up : D.down) - (s.kind < OWN ? 0.05 : 0.01)); }

  update(dt, view) {
    const { player, foes: bugs, camera } = view; if (view.eye) { this.eye = view.eye; this.sees = view.sees; this.elites = view.elites; if (!this.veil && view.shore.meadow) this.veiled(view.shore.meadow); if (!this.birds.length) this.birds = view.shore.parts.find((p) => p.flocks)?.birds || []; }
    if (dt > 0) {
      dt = Math.min(dt, 0.05); this.frame++; this.t += dt; this.since += dt; this.found += dt; const P = player.position, J = this.jelly, d = Math.hypot(P.x - J.x, P.z - J.z), k = d > 0.5 ? 0 : 1 / dt; this.speed += (d * k - this.speed) * ease(14, dt); this.gone.x += ((P.x - J.x) * k - this.gone.x) * ease(2, dt); this.gone.z += ((P.z - J.z) * k - this.gone.z) * ease(2, dt); J.copy(P); if (view.eye) this.follow(dt, view);
      if (this.frame % 12 === 0) this.fight = bugs.some((e) => Math.hypot(e.pos.x - P.x, e.pos.z - P.z) < 1.2);
      for (const c of this.kin) { this.sense(c, dt, bugs); if (c.swap) { c.v = 0; c.knock += dt; this.change(c, dt); } else this.live(c, dt); }
      this.rest -= dt; if (this.rest <= 0 || this.chain) this.queue(dt);
      this.part(dt);
      for (const c of this.kin) { if (!c.swap && c.out < 0.5 && this.shove(c, c.shell.q, dt) && c.line) c.placed = false; this.body(c, dt); }
      for (let i = this.shells.length - 1; i >= 0; i--) { const s = this.shells[i]; if (!s.owner) { this.lie(s, dt); if (s.sunk >= 1) this.shells.splice(i, 1); } }
      for (let i = this.husks.length - 1; i >= 0; i--) if (this.husks[i].tries > 8 && this.chain?.husk !== this.husks[i]) { this.husks[i].sunk = 0.001; this.husks.splice(i, 1); }      // (no one wants it)
    }
    this.draw(camera);
  }

  living(add) { for (const c of this.kin) add('Shellkin', c.x, c.y + 0.01, c.z, !!c.swap || c.go > 0.2 || c.feed > 0.3 || c.knock < 0.4); }

  // --- drawing them
  make() {
    const { root, uniforms } = this.ctx, { picture, sizes } = shapes(), most = FAMILIES.reduce((a, b) => a + b), loose = most + LOOSE + 4; this.sizes = sizes;
    const light = LOOK.num('shore-kin-light', 1.35), pale = (c) => c.multiplyScalar(light), own = { ...uniforms, uShapes: { value: picture }, uTones: { value: colours('shore-kin-shells', ['#dcd6c6', '#8695b0', '#a9cbbf', '#d8c692']).map(pale) }, uHusk: { value: lit('shore-husk', '#96978f') }, uShield: { value: pale(lit('shore-kin-shield', '#99a1ad')) }, uSoft: { value: lit('shore-kin-soft', '#d3cdb9') }, uClaw: { value: lit('shore-kin-claw', '#d3d4d0') } };
    const buffer = (n, w) => new THREE.InstancedInterleavedBuffer(new Float32Array(n * w), w).setUsage(THREE.DynamicDrawUsage), put = (g, data, names) => names.forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(data, 4, i * 4)));
    const crab = crabShape(); this.crabs = buffer(most, EACH); put(crab, this.crabs, ['aAt', 'aRot', 'aGo', 'aDo', 'aOwn', 'aSet']);
    const shell = new THREE.InstancedBufferGeometry(), grid = [], ix = []; for (let i = 0; i <= ROWS; i++) for (let j = 0; j <= ROUND; j++) { grid.push(i / ROWS, j / ROUND); if (i < ROWS && j < ROUND) { const q = i * (ROUND + 1) + j, w = ROUND + 1; ix.push(q, q + 1, q + w, q + 1, q + w + 1, q + w); } }
    shell.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(CORNERS * 3), 3)); shell.setAttribute('aGrid', new THREE.Float32BufferAttribute(grid, 2)); shell.setIndex(ix); this.cases = buffer(loose, SHELL); put(shell, this.cases, ['aAt', 'aRot', 'aLook', 'aSet']);
    const mesh = (name, g, vertexShader, fragmentShader, like) => {
      const { renderOrder, ...clearly } = LIKENESS, m = new THREE.Mesh(like ? g.clone() : g, new THREE.ShaderMaterial({ name, uniforms: own, vertexShader, fragmentShader, side: THREE.DoubleSide, ...(like ? { ...clearly, forceSinglePass: true, defines: { LIKE: '' } } : {}) }));
      if (like) for (const [n, a] of Object.entries(g.attributes)) m.geometry.setAttribute(n, a);      // (the same numbers, not a copy of them)
      m.name = name; m.geometry.instanceCount = 0; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; if (like) m.renderOrder = renderOrder; root.add(m); return m;
    };
    this.crabMesh = mesh('shellkin', crab, CRAB_VERTEX, CRAB_FRAGMENT); this.shellMesh = mesh('shellkin shells', shell, SHELL_VERTEX, SHELL_FRAGMENT);
    this.crabLike = mesh('shellkin in the brine', crab, CRAB_VERTEX, CRAB_FRAGMENT, true); this.shellLike = mesh('shellkin shells in the brine', shell, SHELL_VERTEX, SHELL_FRAGMENT, true);
    this.each = { crab: crab.index.count / 3, shell: ix.length / 3 };
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.7, 0, -0.75, 1.9, 0, -0.75, -0.7, 0, 0.75, 1.9, 0, 0.75], 3)); g.setIndex([0, 2, 1, 1, 2, 3]);
    this.shadeAt = new THREE.InstancedBufferAttribute(new Float32Array(loose * 4), 4).setUsage(THREE.DynamicDrawUsage); this.shadeLie = new THREE.InstancedBufferAttribute(new Float32Array(loose * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAt', this.shadeAt); g.setAttribute('aLie', this.shadeLie); g.instanceCount = 0;
    const m = this.shade = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'shellkin shade', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms, vertexShader: SHADE_VERTEX, fragmentShader: SHADE_FRAGMENT }));
    m.name = 'shellkin shade'; m.frustumCulled = false; m.renderOrder = -1.5; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
  }
  // those by a mirror first, so their likenesses are drawn from the front of the same list
  draw(camera) {
    camera.updateMatrixWorld(); _view.setFromProjectionMatrix(_vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const eye = camera.matrixWorld.elements, E = this.crabs.array, S = this.cases.array, A = this.shadeAt.array, B = this.shadeLie.array; let c_ = 0, s_ = 0, cLike = 0, sLike = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.kin) {
        const far = Math.hypot(c.x - eye[12], c.y - eye[13], c.z - eye[14]), by = far < MIRROR && c.glass > -1; if (by !== !pass || far > FAR) continue;      // (too far off to see more of it than its shell)
        _ball.center.set(c.x, c.y, c.z); if (!_view.intersectsSphere(_ball)) continue;
        const o = c_++ * EACH, k = smooth(FAR, FAR - 0.5, far); this.posed(c.gx, c.gz, c.yaw);
        E[o] = c.x; E[o + 1] = c.y + c.hop; E[o + 2] = c.z; E[o + 3] = c.S; _q.toArray(E, o + 4); E[o + 8] = c.walk % 64; E[o + 9] = c.go; E[o + 10] = c.out * k; E[o + 11] = c.eyes * k;
        E[o + 12] = c.tap; E[o + 13] = c.feed; E[o + 14] = c.look; E[o + 15] = c.swap ? 0.2 : c.shell.h / c.S; E[o + 16] = c.own; E[o + 17] = c.bare; E[o + 18] = c.bulge; E[o + 19] = c.hand; E[o + 20] = c.glass; E[o + 21] = this.sizes[c.shell.kind].door * c.shell.q / c.S;
      }
      for (const s of this.shells) {
        const c = s.owner, far = Math.hypot(s.x - eye[12], s.z - eye[14]), glass = c ? c.glass : -9, by = far < MIRROR && glass > -1; if (by !== !pass || far > GONE) continue;      // (a few cm of shell, over the whole shore from a high ground: smaller from 4 m on, and gone at 5)
        const gx = c ? c.gx : s.gx, gz = c ? c.gz : s.gz, y = this.land.at(s.x, s.z); _ball.center.set(s.x, y, s.z); if (!_view.intersectsSphere(_ball)) continue;
        const D = this.sizes[s.kind], o = s_ * SHELL, q = s.q * smooth(0, 1, s.show) * smooth(GONE, GONE - 1, far), hop = c ? c.hop : 0; this.posed(gx, gz, s.yaw);
        _q.multiply(_own.setFromAxisAngle(_z, (s.settling ? Math.PI + s.roll : s.roll) + (c ? c.rock + 0.05 * Math.sin(c.walk * TAU) * c.go : s.rock))); if (c) _q.multiply(_own.setFromAxisAngle(_x, -Math.min(0.5, (s.low || 0) / (D.back * s.q) * 0.85)));      // (what it lifts at the door drags behind)
        _n.set(-gx, 1, -gz).normalize().multiplyScalar(s.h);
        S[o] = s.x + _n.x; S[o + 1] = y + _n.y + hop; S[o + 2] = s.z + _n.z; S[o + 3] = q; _q.toArray(S, o + 4); S[o + 8] = s.kind; S[o + 9] = s.tone; S[o + 10] = s.own; S[o + 11] = s.h + hop; S[o + 12] = glass;
        const back = 0.3 * s.q, up = hop + Math.max(0, s.fall ? s.low : 0); A[s_ * 4] = s.x - Math.sin(s.yaw) * back; A[s_ * 4 + 2] = s.z - Math.cos(s.yaw) * back; A[s_ * 4 + 1] = this.land.at(A[s_ * 4], A[s_ * 4 + 2]); A[s_ * 4 + 3] = q * (c ? 1.15 : 0.95); B[s_ * 3] = gx; B[s_ * 3 + 1] = gz; B[s_ * 3 + 2] = smooth(0.12, 0, up) * (1 - s.sunk);
        s_++;
      }
      if (!pass) { cLike = c_; sLike = s_; }
    }
    this.crabMesh.geometry.instanceCount = c_; this.crabLike.geometry.instanceCount = cLike; this.shellMesh.geometry.instanceCount = this.shade.geometry.instanceCount = s_; this.shellLike.geometry.instanceCount = sLike;
    upload(this.crabs, c_ * EACH); upload(this.cases, s_ * SHELL); upload(this.shadeAt, s_ * 4); upload(this.shadeLie, s_ * 3);
  }
  posed(gx, gz, yaw) { _lean.setFromUnitVectors(_up, _n.set(-gx, 1, -gz).normalize()); _q.copy(_lean).multiply(_turn.setFromAxisAngle(_up, yaw)); }
}

// --- the Sleepers and the sparks ------------------------------------------------------
// Both are points, worked out in their shaders from a few numbers a cloud (uCloud: where its middle is, how high the water lies, which way it goes; uBrood: how far it has
// hatched, how wide it is, how long its sparks have been rising, and how many of them are up, of 1), so a thousand of them cost nothing to move
const CLOUDS = 20, HATCH = 11, FEW = 0.5;             // the most clouds; s from the river's coming to all of them being up; and how many of a cloud are up before that
const DOTS = 9, GAP = 0.023, BEAT = 0.36, STAYS = 5.5;      // a string of sparks: how many dots, how far apart (m), s from one to the next, and s a dot hangs
const ANSWERS = 28;                                   // and the few that answer the jelly
const POINTS_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
uniform sampler2D uLand; uniform float uScale; uniform vec4 uCloud[${CLOUDS}], uBrood[${CLOUDS}];
float landAt(vec2 p) { return texture2D(uLand, onMap(p)).r; }
void dot_(vec3 p, float size, float least, inout float on) {      // (never smaller than the picture can hold still: dimmer instead)
  vec4 mvPosition = viewMatrix * vec4(p, 1.0); float px = size * uScale * 0.87 / -mvPosition.z; on *= (1.0 - hazeAt(-mvPosition.z)) * min(1.0, px * px / (least * least));
  gl_Position = projectionMatrix * mvPosition; gl_PointSize = on > 0.003 ? max(least, px) : 0.0;
  #include <logdepthbuf_vertex>
}`;
const SLEEPERS_VERTEX = /* glsl */`
attribute vec4 aFrom, aTo;      // where its egg lies, and which cloud it is of · its place in the cloud, a number of its own
varying vec3 vC; uniform vec3 uSleeper[2], uDust;
${POINTS_VERTEX}
void main() {
  vec4 c = uCloud[int(aFrom.w)], b = uBrood[int(aFrom.w)], w = texture2D(uWeave, onMap(aFrom.xz)); float own = aTo.w, h = clamp(b.x * 1.8 - own * 0.8, 0.0, 1.0) * smoothstep(0.0, 0.12, b.w * 1.12 - fract(own * 13.7)), up = smoothstep(0.0, 1.0, h);
  // its place in the cloud, which is longer the way it goes, and turns with it; and a little round of its own
  vec2 o = (aTo.xz + 0.17 * vec2(sin(uT * (0.5 + 0.4 * own) + own * 40.0), cos(uT * (0.4 + 0.5 * own) + own * 70.0))) * vec2(0.72, 1.3) * b.y; float s = sin(c.w), k = cos(c.w);
  vec3 p = vec3(c.x + o.x * k + o.y * s, c.y + aTo.y, c.z + o.y * k - o.x * s);
  // they open before the jelly, each as far as it likes (so that no ring is ever drawn round it), and close where it has been
  vec2 q = p.xz - uJ.xz, tail = uWake - uJ.xz; float along = clamp(dot(q, tail) / (dot(tail, tail) + 1e-5), 0.0, 1.0); q -= tail * along; float off = length(q) + 1e-4, room = mix(0.06 + 0.13 * fract(own * 5.1), 0.03, along) * smoothstep(0.1, 0.03, uJ.y - c.y);
  p.xz += q / off * room * exp(-off * off / (room * room + 1e-5)) * 1.15;
  p = mix(aFrom.xyz, p, up); p.y += (0.03 + 0.05 * own) * sin(3.1416 * up);
  // in the cloud each turns its side to the light as the cloud turns, one just after another
  float wet = smoothstep(0.001, 0.008, c.y - landAt(p.xz)), side = 0.5 + 0.5 * sin(c.w * 3.0 + o.y / max(b.y, 0.01) * 2.2 - uT * 0.8), flash = side * side * side;
  float asleep = (1.0 - smoothstep(0.0, 0.15, h)) * (smoothstep(0.04, 0.5, w.r) * 2.2 * pow(0.5 + 0.5 * sin(uT * (2.0 + 2.0 * own) + own * 90.0), 4.0) + 0.3 * pow(max(0.0, sin(uT * 0.4 + own * 200.0)), 40.0));
  float on = asleep + smoothstep(0.0, 0.2, h) * mix(1.0, wet * (0.4 + 0.75 * flash + 0.5 * w.r), smoothstep(0.7, 1.0, h));
  vC = mix(uDust, mix(uSleeper[0], uSleeper[1], fract(own * 3.3)), smoothstep(0.0, 0.3, h)); dot_(p, 0.0026 + 0.003 * fract(own * 7.7) * fract(own * 7.7), 1.7, on); vC *= on;
}`;
const SLEEPERS_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vC; uniform float uEmit;
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = gl_PointCoord * 2.0 - 1.0; float a = smoothstep(1.0, 0.35, dot(q, q)); gl_FragColor = vec4(vC * uEmit * a, a);
${FOOT}`;
const SPARKS_VERTEX = /* glsl */`
attribute vec4 aAt, aHow;       // where its string stands (x, z), how high its first dot is over the water, which cloud's (-1: an answer) · which dot, the beat its string sets off on (an answer: when it was lit, and how high the water lies), a number of its own, 1 the one seen in the water
varying vec2 vOn; varying float vFlat;
${POINTS_VERTEX}
void main() {
  bool answer = aAt.w < 0.0; vec4 c = answer ? vec4(0.0, aHow.x, 0.0, 0.0) : uCloud[int(aAt.w)]; float t = answer ? uT - aHow.y : uBrood[int(aAt.w)].z - (aHow.y + aHow.x) * ${BEAT.toFixed(3)}, own = aHow.z;
  float n = answer ? 0.0 : aHow.x, stays = answer ? 1.7 : ${STAYS.toFixed(1)}; vFlat = aHow.w;
  float on = t < 0.0 || t > stays ? 0.0 : smoothstep(0.0, 0.12, t) * (1.5 * exp(-t * 2.6) + 1.0 * exp(-t * 0.4)) * smoothstep(stays, stays * 0.55, t);
  vec3 p = vec3(aAt.x + 0.0035 * sin(n * 1.9 + own * 30.0), c.y + aAt.z + n * ${GAP.toFixed(4)} - 0.0012 * t, aAt.y + 0.0035 * cos(n * 1.9 + own * 30.0)); float size = 0.028 * (0.85 + 0.3 * fract(own * 5.3));
  if (aHow.w > 0.5) {           // the spot on the water where the eye sees it
    if (p.y < c.y + 0.004) on = 0.0; vec3 m = vec3(p.x, 2.0 * c.y - p.y, p.z); float k = clamp((cameraPosition.y - c.y) / max(1e-3, cameraPosition.y - m.y), 0.0, 1.0);
    p = mix(cameraPosition, m, k); p.y = c.y + 0.0008; p.xz += (texture2D(uNoise, p.xz * 1.3 + uT * 0.03).rg - 0.5) * 0.012; size *= k; on *= (0.16 + 0.6 * pow(1.0 - normalize(cameraPosition - p).y, 2.5)) * smoothstep(0.0, 0.004, c.y - landAt(p.xz));
  }
  on *= smoothstep(0.03, 0.09, distance(p, uJ + vec3(0.0, 0.05, 0.0)));      // (none inside the jelly)
  dot_(p, size, 7.0, on); vOn = vec2(on, exp(-t * 3.5));
}`;
const SPARKS_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vOn; varying float vFlat; uniform vec3 uSpark; uniform float uEmit, uSparkLight;
void main() {
  #include <logdepthbuf_fragment>
  // small and crisp, and a breath of its light on the air round it
  vec2 q = gl_PointCoord * 2.0 - 1.0; q.x *= 1.0 + 0.8 * vFlat; float d = length(q), core = smoothstep(0.27, 0.13, d) * (1.0 - 0.5 * vFlat), halo = max(0.0, exp(-d * d * 5.0) - 0.007) * 0.26;
  gl_FragColor = vec4((mix(uSpark, vec3(1.0), 0.1 + 0.3 * vOn.y) * core * 1.5 + uSpark * halo * 1.6) * vOn.x * uEmit * uSparkLight, min(1.0, core + halo));
${FOOT}`;

export class Brood {
  constructor(ctx) {
    this.ctx = ctx; this.land = ctx.land; this.random = rng(ctx.seed * 83 + 29); this.frame = 0; this.last = new THREE.Vector3(9, 9, 9); this.gone = 0; this.next = 0;
    this.clouds = this.pools(); this.out = []; this.make(); this.sleep();
  }
  // where water really stands: every hollow the land has filled (shore-land.js W), its deepest place first, and in a wide one a few clouds
  pools() {
    const { W, shoreMap } = this.land, seen = new Uint8Array(N * N), out = [];
    for (let k0 = 0; k0 < N * N; k0++) if (W[k0] > -1 && !seen[k0]) {
      const cells = [k0]; seen[k0] = 1; for (let i = 0; i < cells.length; i++) for (const d of [1, -1, N, -N]) { const k = cells[i] + d; if (W[k] > -1 && !seen[k]) { seen[k] = 1; cells.push(k); } }
      const deep = cells.filter((k) => this.land.water(mid(k % N), mid((k / N) | 0)) > 0.014).sort((a, b) => shoreMap[a] - shoreMap[b]), mids = [];
      for (const k of deep) { const x = mid(k % N), z = mid((k / N) | 0); if (deep.length < 14 || shoreMap[k] > -0.05 || mids.length > 3 || mids.some((m) => Math.hypot(m.x - x, m.z - z) < 0.42)) continue; mids.push({ x, z, y: W[k], r: -shoreMap[k], n: cells.length }); }
      for (const m of mids) out.push({ ...m, cells: deep.filter((k) => shoreMap[k] < -0.04 && Math.hypot(mid(k % N) - m.x, mid((k / N) | 0) - m.z) < 0.5).map((k) => [mid(k % N), mid((k / N) | 0)]) });
    }
    return out.sort((a, b) => b.n - a.n).slice(0, CLOUDS);
  }
  // a new night: half of every cloud is up and the rest is dust again, but where a spring keeps the ground awake. `out`: where the middles of the clouds that are up are
  sleep() { this.answered = this.shows = this.out.length = 0; for (const c of this.clouds) { Object.assign(c, { at: { x: c.x, z: c.z }, yaw: this.random() * TAU, gx: c.x, gz: c.z, hatch: +(this.ctx.livelyAt(c.x, c.z) > 0.6), many: this.awake(c) ? 1 : FEW, show: -1, dark: 2 + 9 * this.random() * (this.awake(c) ? 1 : 2), burst: 0, wide: c.spread, round: 0, side: 1, least: 9, lost: 0, own: this.random() }); if (c.hatch) this.out.push(c.at); } }
  awake(c) { return this.ctx.awakeAt(c.x, c.z) > 0.6; }
  // the jelly has come down hard: those near scatter from it, and drift together again after
  scatter(pos) { for (const c of this.clouds) { const dx = c.at.x - pos.x, dz = c.at.z - pos.z, d = Math.hypot(dx, dz) + 1e-4; if (d > c.wide + 0.3 || Math.abs(pos.y - c.y) > 0.25) continue; c.burst = 1; let far = -1; for (const [x, z] of c.cells) { const on = (x - pos.x) * dx / d + (z - pos.z) * dz / d; if (on > far) { far = on; c.gx = x; c.gz = z; } } } }

  make() {
    const { root, uniforms, land } = this.ctx, r = this.random, from = [], to = [], at = [], how = [], near = uniforms.uSalt.value.near; this.strings = [];
    this.clouds.forEach((c, i) => {
      // (its outline is ragged, with arms: never a round patch on the floor, which would be a Warning)
      const many = Math.round(34 + 330 * Math.min(0.32, c.r)), wide = c.r + 0.34;
      for (let n = 0, q = 0; n < many && q < many * 60; q++) {       // two in three down in a crack near by, the rest on the bottom
        const a = r() * TAU, d = wide * Math.sqrt(r()), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, s = land.shore(x, z), dry = n % 3;
        if (dry ? s < 0.004 || s > 0.32 || near(x, z) > 0.0045 || land.slope(x, z) > 0.5 : s > -0.02) continue;
        const b = r() * TAU, l = Math.sqrt(r()) * (0.72 + 0.3 * Math.sin(2 * b + i * 1.7) + 0.26 * Math.sin(3 * b + i * 2.9)); from.push(x, land.at(x, z) + 0.003, z, i); to.push(Math.cos(b) * l, -0.007 + 0.009 * r(), Math.sin(b) * l, r()); n++;
      }
      // its strings of sparks, apart from each other; the first sets off alone, and those after it on the beats that follow
      const strings = []; for (let q = 0; q < 200 && strings.length < Math.round(2 + 13 * c.r); q++) { const [x, z] = c.cells[(r() * c.cells.length) | 0] || [c.x, c.z], X = x + (r() - 0.5) * CELL, Z = z + (r() - 0.5) * CELL; if (land.shore(X, Z) < -0.03 && strings.every((p) => Math.hypot(p.x - X, p.z - Z) > 0.085)) strings.push({ x: X, z: Z, cloud: i, own: r() }); }
      strings.sort((a, b) => Math.hypot(a.x - strings[0].x, a.z - strings[0].z) - Math.hypot(b.x - strings[0].x, b.z - strings[0].z)).forEach((p, n) => { p.beat = Math.ceil(n / 2); this.strings.push(p); });
      c.beats = Math.max(0, ...strings.map((p) => p.beat)) + DOTS; c.spread = clamp(c.r * 0.85, 0.05, 0.24);
    });
    for (const like of [0, 1]) for (const p of this.strings) for (let n = 0; n < DOTS; n++) { at.push(p.x, p.z, -0.016, p.cloud); how.push(n, p.beat, p.own, like); }
    this.first = at.length / 4; for (let i = 0; i < ANSWERS * 2; i++) { at.push(0, 0, 0, -1); how.push(0, -99, 0, i % 2); }
    const f = (a) => new THREE.Float32BufferAttribute(a, 4), points = (name, a, b, more, vertexShader, fragmentShader, order) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(a[1].length / 4 * 3), 3)); g.setAttribute(a[0], f(a[1])); g.setAttribute(b[0], f(b[1]));
      const m = new THREE.Points(g, new THREE.ShaderMaterial({ name, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms: { ...uniforms, ...own, ...more }, vertexShader, fragmentShader })); m.name = name; m.frustumCulled = false; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); return m;
    };
    this.scale = { value: 400 }; this.size = new THREE.Vector2(); const vec = () => Array.from({ length: CLOUDS }, () => new THREE.Vector4()), own = { uScale: this.scale, uCloud: { value: vec() }, uBrood: { value: vec() } }; this.at = own.uCloud.value; this.how = own.uBrood.value;
    this.specks = points('sleepers', ['aFrom', from], ['aTo', to], { uSleeper: { value: colours('shore-sleeper', ['#ffdcb4', '#efd6a2']) }, uDust: { value: lit('shore-sleeper-dust', '#bfe3e6') } }, SLEEPERS_VERTEX, SLEEPERS_FRAGMENT, -1.4);
    this.sparks = points('sea sparks', ['aAt', at], ['aHow', how], { uSpark: { value: lit('shore-spark', '#19cdb8') }, uSparkLight: { value: LOOK.num('shore-spark-light', 0.45) } }, SPARKS_VERTEX, SPARKS_FRAGMENT, -1.3);
    for (const n of ['aAt', 'aHow']) this.sparks.geometry.attributes[n].setUsage(THREE.DynamicDrawUsage);
  }

  living(add) { for (const c of this.clouds) { if (c.hatch > 0.5) add('shrimp', c.at.x, c.y, c.at.z, true); if (c.show >= 0) add('sea sparks', c.x, c.y, c.z, true); } }
  // a few in the water round (x, z) light up for a moment
  answer(x, z, many, wide) {
    const { land } = this, r = this.random, { aAt, aHow } = this.sparks.geometry.attributes;
    for (let i = 0, n = 0; i < many * 6 && n < many; i++) {
      const a = r() * TAU, d = 0.045 + (wide - 0.045) * r(), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (land.water(X, Z) < 0.01) continue; n++; this.answered++;
      const o = this.first + 2 * (this.next = (this.next + 1) % ANSWERS), own = r(), when = this.ctx.uniforms.uT.value + 0.5 * r();
      for (const q of [0, 1]) { aAt.setXYZW(o + q, X, Z, -0.004 + 0.03 * own * own, -1); aHow.setXYZW(o + q, land.level(X, Z), when, own, q); }
      for (const b of [aAt, aHow]) { b.addUpdateRange(o * 4, 8); b.needsUpdate = true; }
    }
  }
  update(dt, { player, renderer }) {
    renderer.getDrawingBufferSize(this.size); this.scale.value = this.size.y;
    if (dt > 0) {
      dt = Math.min(dt, 0.05); this.frame++; const P = player.position, L = this.land, d = Math.hypot(P.x - this.last.x, P.z - this.last.z); this.last.copy(P);
      if (d < 0.5 && P.y < L.level(P.x, P.z) + 0.01 && (this.gone += d) > 0.14) { this.gone = 0; this.answer(P.x, P.z, 2, 0.13); }      // (it wades)
      this.clouds.forEach((c, i) => {
        if (c.many < 1 && this.awake(c)) c.many = Math.min(1, c.many + dt * (1 - FEW) / HATCH);
        // the cloud goes from place to place in its pool, and turns as it goes; and to one side of the jelly, in its light, when that is near and quiet
        const p = c.at, gx = c.gx - p.x, gz = c.gz - p.z; c.burst = Math.max(0, c.burst - dt / 4); c.wide += (c.spread * (1 + 0.9 * c.burst) * (c.lit ? 0.72 : 1) - c.wide) * ease(c.burst > 0.7 ? 5 : 0.8, dt);
        if ((this.frame + i) % 12 === 0 && c.burst < 0.4) { let near = 0.2; c.lit = false; if (Math.hypot(P.x - p.x, P.z - p.z) < 1.1 && P.y < c.y + 0.3) for (const [x, z] of c.cells) { const l = Math.abs(Math.hypot(P.x - x, P.z - z) - 0.25); if (l < near) { near = l; c.lit = true; c.gx = x; c.gz = z; } } }
        if (!c.lit && c.burst < 0.4 && (Math.hypot(gx, gz) < 0.05 || this.random() < dt * 0.06)) [c.gx, c.gz] = c.cells[(this.random() * c.cells.length) | 0] || [c.x, c.z];
        // (gone the wrong way round a bank it would stay in the corner there: no nearer for four seconds, it tries the other way)
        const to = Math.hypot(gx, gz); if (to < c.least - 0.02 || c.aim !== c.gx) { c.aim = c.gx; c.least = to; c.lost = 0; } else if ((c.lost += dt) > 4) { c.side = -c.side; c.least = to; c.lost = 0; }
        const quick = 1 + 3 * c.burst + (c.lit ? 0.8 : 0), l = 0.03 * quick * smooth(0, 0.05, to) * dt; c.round -= dt; const way = past(c, p, Math.atan2(gx, gz), this.may ||= (x, z) => L.water(x, z) > 0.012); c.yaw += clamp(wrap(way - c.yaw) * 0.9, -0.55, 0.55) * quick * dt; const X = p.x + Math.sin(c.yaw) * l, Z = p.z + Math.cos(c.yaw) * l; if (L.water(X, Z) > 0.012) { p.x = X; p.z = Z; } else if (L.water(X, p.z) > 0.012) p.x = X; else if (L.water(p.x, Z) > 0.012) p.z = Z;      // (along the bank, where that is in the way)
        // its sparks: dark a good while, and then every string on one beat
        if (c.show >= 0) { if ((c.show += dt) > c.beats * BEAT + STAYS) { c.show = -1; c.dark = (11 + 12 * this.random()) * (c.many < 1 ? 2 : 1); } } else if (c.hatch >= 1 && (c.dark -= dt) <= 0) { c.show = 0; this.shows++; }
        this.at[i].set(p.x, c.y, p.z, c.yaw); this.how[i].set(c.hatch, c.wide, c.show, c.many);
      });
    }
  }
}

// clouds(): where the shrimp clouds are now, [{ x, z }] (always the same list: nothing is made for the asking)
export function buildShells(ctx) {
  const kin = new Shellkin(ctx), brood = new Brood(ctx);
  bus.on('land', ({ pos, drop }) => { if (drop > 0.08) { brood.answer(pos.x, pos.z, 5, 0.32); brood.scatter(pos); } });
  return { kin, brood, clouds: () => brood.out, living: (add) => { kin.living(add); brood.living(add); }, update: (dt, view) => { kin.update(dt, view); brood.update(dt, view); }, sleep: () => { kin.deal(); brood.sleep(); } };
}
