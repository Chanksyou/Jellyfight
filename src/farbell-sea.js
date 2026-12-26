// The Farbell's last shape (farbell.js): what was only its reflection stands up out of the Well. A bell of standing sea, 1.7 m high, on arms of falling water,
// with the drowned lights going round in it and the first soldier, still its own size, for a heart.
//
// It looks like clear water and is not see-through at all: each pixel works out where a look bent by that water would come out, and paints the sky that is there
// (coast-horizon.js has one sum for all of it). So the sky behind it is never drawn twice, and only small things are ever drawn over it: the lights, which are put on
// its near skin where a look at them would come through, and the drops. Where it stands between the camera and the jelly it parts, as water does.
//
//   bell     one skin, both sides: streams run down it, the hem is torn. Two eyes: a pearl, and one that burns in the Warning's colour (`rage`)
//   limbs    nine arms of falling water, each to its own foot (`feet`), and the column it climbed out by
//   lights   the drowned, up the column, out under the crown and down again; the first of them is the heart
//   drops    what rains off the hem
//   film     the sea a hair deep over the flat round the Well, that holds the reflection of all this: worked out from the bell's shape, not drawn again
import * as THREE from 'three';
import { LOOK } from './look.js';
import { rng } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { RIPPLE } from './jungle-water.js';
import { SKY } from './coast-horizon.js';
import { WELL } from './coast-land.js';
import { hostile } from './vfx.js';

const TAU = Math.PI * 2, ARMS = 9, LIGHTS = 84, DROPS = 130, WIDE = 1.9, f = (x) => x.toFixed(4);      // (WIDE: m the film reaches from the middle)
const HIGH = 1.55, HEM = 0.62, BROAD = 0.72;                                                                // m: its crown, its hem, half its width

const SHAPE = /* glsl */`
uniform vec3 uAt; uniform vec4 uBell; uniform vec2 uLean, uEyes; uniform vec3 uHot; uniform float uFace; uniform vec4 uFeet[${ARMS}];      // uBell: how far it has stood up (0..1), its beat (-1..1), how much it swells, how far it is torn; uEyes: how the pearl and the burning eye glow; uFeet: where an arm stands, w: how hot it is
float tall() { return ${f(HIGH)} * uBell.x; } float hemAt() { return ${f(HEM)} * uBell.x * uBell.x; } float broad() { return ${f(BROAD)} * (0.45 + 0.55 * uBell.x) * (1.0 + 0.05 * uBell.z); }
// its skin: a, round it; t, from the crown (0) to the hem (1)
vec3 skin(float a, float t) {
  vec2 c = vec2(cos(a), sin(a)); float s = sin(min(1.0, t * 1.02) * 1.5708), r = broad() * pow(max(s, 1e-4), 0.74), y = mix(tall(), hemAt(), 1.0 - pow(max(cos(t * 1.5708), 0.0), 0.86));
  float push = uBell.y * (0.25 + t * t), slosh = texture2D(uNoise, c * 0.16 + vec2(uT * 0.013, y * 0.22 - uT * 0.02)).r - 0.5, fine = texture2D(uNoise, c * 0.5 + vec2(y * 0.5 - uT * 0.05, 0.3)).g - 0.5;
  r *= 1.0 - 0.07 * push + 0.3 * slosh + 0.07 * fine + 0.045 * smoothstep(0.6, 1.0, t) * cos(a * 16.0); y += 0.05 * push * uBell.x + 0.12 * slosh * s + smoothstep(0.75, 1.0, t) * (0.05 * sin(a * 8.0 + 1.0 + uT * 0.4) + 0.24 * (texture2D(uNoise, c * 0.42 + uT * 0.01).b - 0.5)) * uBell.x;
  return uAt + vec3(c.x * r, y, c.y * r) + vec3(uLean.x, 0.0, uLean.y) * y;
}
`;
const HEAD = `#include <common>\n#include <logdepthbuf_pars_vertex>\n${SHARED}${SHAPE}`, TAIL = '\n#include <logdepthbuf_vertex>\n}';
const PIXEL = `#include <common>\n#include <logdepthbuf_pars_fragment>\n${SHARED}${SKY}${SHAPE}`, OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

const WATER = /* glsl */`
varying vec3 vW, vN; varying vec2 vAt; varying float vOwn;
uniform vec3 uTintA, uTintB, uFoam, uLoosed;
// what a look comes out at, through the water: the sky, or under that the dark flat with a little sky on it
vec3 beyond(vec3 d) { vec3 up = skyAt(vec3(d.x, abs(d.y), d.z)); return d.y > 0.0 ? up : mix(up, up * 0.22 + uAirHigh * 0.12, smoothstep(0.0, -0.25, d.y)); }
// it parts between the camera and the jelly, and just before the camera
float partedAt(vec3 at) { vec3 j = uJ + vec3(0.0, 0.06, 0.0), e = cameraPosition - j; float l = length(e), k = clamp(dot(at - j, e) / (l * l), 0.0, 1.0); return max(smoothstep(0.16, 0.34, distance(at, j + e * k)), smoothstep(0.12, 0.05, k * l)) * smoothstep(0.12, 0.4, distance(at, cameraPosition)); }
// st: how thick the water is here; foam: how much of it is white
vec3 waterAt(vec3 n, vec3 v, float st, float foam) {
  float nv = abs(dot(n, v)), rim = pow(1.0 - nv, 2.6); vec3 through = beyond(normalize(refract(-v, n, 0.86) + 1e-5));
  vec3 col = through * mix(uTintA, uTintB, st) * (0.75 + 0.9 * st) + uTintA * (uSky * 0.5 + uLoosed * 0.1) * (0.25 + 0.75 * st) + mix(uAirLow * 1.1, uApricot * 0.8 + uRose * 0.3, pow2(towardSun(normalize(-v.xz + 1e-5)))) * rim + uFoam * foam * (uSky * 0.75 + uApricot * 0.3);
  float glint = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(uSunWay.x, 0.16, uSunWay.y)))), 60.0); return col + uApricot * glint * 0.9;
}
`;

const BELL_V = /* glsl */`${HEAD}
varying vec3 vW, vN; varying vec2 vAt; varying float vOwn;
void main() {
  float a = position.x, t = position.y; vW = skin(a, t); vec3 u = skin(a + 0.06, t) - skin(a - 0.06, t), w = skin(a, min(1.0, t + 0.03)) - skin(a, max(0.012, t - 0.03)); vN = normalize(cross(u, w) + vec3(0.0, 1e-5, 0.0)); if (t < 0.02) vN = vec3(0.0, 1.0, 0.0);
  vAt = vec2(a, t); vOwn = 0.0; vec4 mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;${TAIL}`;
const BELL_F = /* glsl */`${PIXEL}${WATER}
void main() {
  #include <logdepthbuf_fragment>
  float a = vAt.x, t = vAt.y, h = vW.y - uAt.y; vec2 c = vec2(cos(a), sin(a)); vec3 eye = cameraPosition - vW; float far = length(eye); vec3 v = eye / far;
  // streams run down it: long and thin, and finer ones over them
  vec4 s1 = texture2D(uNoise, vec2(a * 0.6366, h * 0.23 + uT * 0.05)), s2 = texture2D(uNoise, vec2(a * 1.9099 + s1.g * 0.1, h * 0.5 + uT * 0.12)); float st = clamp(0.5 + 1.5 * (s1.r - 0.5) + 0.8 * (s2.g - 0.5), 0.0, 1.0);
  float torn = smoothstep(0.8, 1.0, t + 0.5 * (s2.b - 0.5)); if (torn + uBell.w * 0.8 > 0.5 + s1.a * 0.8 || partedAt(vW) < 0.25 + 0.6 * s2.r) discard;
  vec3 n = normalize(vN), side = vec3(-c.y, 0.0, c.x); bool outside = dot(n, v) > 0.0; if (!outside) n = -n; n = normalize(n + side * ((s1.g - 0.5) * 1.1 + (s2.r - 0.5) * 0.7) + vec3(0.0, (s2.a - 0.5) * 0.35, 0.0));
  float k = abs(fract(a * 2.5465) - 0.5) * 2.0, rib = smoothstep(0.75, 0.98, k + 0.12 * (s2.g - 0.5)) * smoothstep(0.06, 0.3, t) * smoothstep(1.0, 0.8, t), white = smoothstep(0.42, 0.95, s2.b * 0.7 + s1.a * 0.3 + 0.3 * smoothstep(0.72, 1.0, t)) * (0.1 + 0.9 * smoothstep(0.62, 1.0, t));
  vec3 col = waterAt(n, v, st, white * 0.6 + rib * 0.16);
  // its eyes: two holes of dark water, ragged round, a light far back in each
  if (outside) for (int i = 0; i < 2; i++) {
    float turn = a - uFace + (i == 0 ? 0.5 : -0.5); turn = atan(sin(turn), cos(turn)); vec2 e = vec2(turn * 0.66, (t - 0.57) * 0.95); float r = length(e) + 0.09 * (s1.b - 0.5) + 0.05 * (s2.g - 0.5), hole = smoothstep(0.16, 0.11, r); if (r > 0.24) continue;
    float lit = i == 0 ? uEyes.x : uEyes.y; vec3 own = i == 0 ? mix(vec3(0.9, 0.86, 0.95), uRose, 0.25) : uHot * 1.4; vec2 back_ = e - vec2(dot(v, side), v.y) * 0.03; float pupil = smoothstep(i == 0 ? 0.06 : 0.045, 0.02, length(back_));
    col = mix(col, uAirHigh * 0.06 + own * lit * (0.16 * exp(-r * 22.0)), hole * 0.94) + own * lit * (pupil * (i == 0 ? 0.6 : 1.5) + 0.1 * exp(-pow2((r - 0.155) * 30.0)));
  }
  gl_FragColor = vec4(mix(col, hazeOf(-v), hazeAt(far) * 0.6), 1.0);${OUT}}`;

// an arm: from the hem (0) to its foot (1); own is which (ARMS: the column). Its ring is square to the way it falls
const LIMB_V = /* glsl */`${HEAD}
attribute vec3 aLimb; varying vec3 vW, vN; varying vec2 vAt; varying float vOwn;
// aLimb: round it (rad), along it (0..1), which
vec3 way(float t, int i) {
  vec3 foot = uAt + uFeet[i].xyz; float a = (float(i) + 0.5) * ${f(TAU / ARMS)}; vec3 from = mix(uAt + vec3(uLean.x, 0.0, uLean.y) * hemAt(), skin(a, 0.7), vec3(0.88, 1.0, 0.88)), out_ = vec3(cos(a), 0.0, sin(a)); float s = 0.05 * sin(uT * 0.7 + float(i) * 2.4);
  vec3 p1 = from + vec3(0.0, -0.5 * uBell.x, 0.0) + out_ * 0.05, p2 = mix(from, foot, 0.62) + vec3(-out_.z, 0.0, out_.x) * s - out_ * 0.05 + vec3(0.0, 0.02, 0.0); float q = 1.0 - t; return from * q * q * q + p1 * 3.0 * q * q * t + p2 * 3.0 * q * t * t + foot * t * t * t;
}
void main() {
  float r = aLimb.x, t = aLimb.y; vOwn = aLimb.z; int i = int(aLimb.z + 0.5); vec3 at, along; float thick;
  if (i < ${ARMS}) { at = way(t, i); along = normalize(way(min(1.0, t + 0.04), i) - way(max(0.0, t - 0.04), i)); thick = 0.066 - 0.036 * smoothstep(0.1, 0.7, t) + 0.045 * pow(smoothstep(0.82, 1.0, t), 2.0); }
  else { float up = hemAt() + 0.42 * uBell.x; at = uAt + vec3(uLean.x, 0.0, uLean.y) * up * t + vec3(0.03 * sin(t * 5.0 - uT * 0.9), up * t, 0.03 * cos(t * 4.0 - uT * 0.7)) * smoothstep(0.0, 0.4, t); at.y = uAt.y + up * t; along = vec3(0.0, 1.0, 0.0); thick = mix(${f(WELL * 0.92)}, 0.075, smoothstep(0.0, 0.42, t)) + 0.24 * pow(smoothstep(0.62, 1.0, t), 2.0); }
  vec3 x = normalize(cross(along, vec3(0.31, 0.0, 0.95))), z = cross(along, x), n = x * cos(r) + z * sin(r); thick *= (0.4 + 0.6 * uBell.x) * (1.0 + 0.7 * (texture2D(uNoise, vec2(cos(r), sin(r)) * 0.12 + vec2(vOwn * 0.31, t * 0.4 - uT * 0.09)).r - 0.5));
  vW = at + n * thick; vN = n; vAt = vec2(r, t); vec4 mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;${TAIL}`;
const LIMB_F = /* glsl */`${PIXEL}${WATER}
void main() {
  #include <logdepthbuf_fragment>
  float r = vAt.x, t = vAt.y, column = step(${f(ARMS - 0.5)}, vOwn), down = mix(1.0, -1.0, column); vec3 eye = cameraPosition - vW; float far = length(eye); vec3 v = eye / far;
  float round_ = r * 0.15915; vec4 s1 = texture2D(uNoise, vec2(round_ * (1.0 + column) + vOwn * 0.37, t * 0.5 - uT * 0.16 * down)), s2 = texture2D(uNoise, vec2(round_ * (2.0 + column * 2.0) + vOwn * 0.21, t * 1.3 - uT * 0.42 * down)); float st = clamp(0.45 + 1.4 * (s1.r - 0.5) + 1.2 * (s2.g - 0.5), 0.0, 1.0), feet = mix(smoothstep(0.78, 1.0, t), smoothstep(0.3, 0.0, t), column);
  if (uBell.w * 0.8 + 0.25 * smoothstep(0.1, 0.0, t) * (1.0 - column) > 0.35 + s1.a * 0.8 || partedAt(vW) < 0.25 + 0.6 * s2.r) discard;
  vec3 n = normalize(vN); if (dot(n, v) < 0.0) n = -n; n = normalize(n + normalize(cross(n, vec3(0.0, 1.0, 0.0)) + 1e-4) * (s2.r - 0.5) * 1.3 + vec3(0.0, s2.a - 0.5, 0.0) * 0.4);
  vec3 col = waterAt(n, v, st, smoothstep(0.42, 1.0, s2.b * 0.6 + s1.b * 0.4 + 0.34 * feet) * (0.3 + 0.6 * feet)); int i = int(vOwn + 0.5); float hot = 0.0; for (int q = 0; q < ${ARMS}; q++) if (q == i) hot = uFeet[q].w;
  col += uHot * hot * (0.25 + 1.1 * smoothstep(0.35, 0.8, s2.g));
  gl_FragColor = vec4(mix(col, hazeOf(-v), hazeAt(far) * 0.6), 1.0);${OUT}}`;

// a light: a small bell seen through the water, always turned to the camera. aOwn: its own number, how far out it goes, how big, how fast. The first is the heart
const LIGHT_V = /* glsl */`${HEAD}
attribute vec4 aOwn; varying vec2 vAt; varying float vOwn, vDim; uniform float uHeart;
void main() {
  float heart = step(aOwn.x, 0.0), T = fract(uT * aOwn.w + aOwn.x * 7.31), up = smoothstep(0.0, 0.34, T), over = smoothstep(0.3, 1.0, T), a = aOwn.x * 41.0 + uT * (0.1 + 0.12 * aOwn.y) + up * 4.0; vec3 hold = skin(a, 0.18 + 0.7 * over) - uAt;
  vec3 at = mix(vec3(cos(a) * 0.05, (hemAt() + 0.3 * uBell.x) * up, sin(a) * 0.05), vec3(hold.x * aOwn.y, hold.y - 0.07, hold.z * aOwn.y), smoothstep(0.22, 0.5, T)) + uAt; at = mix(at, uAt + vec3(uLean.x, 0.0, uLean.y) * hemAt() + vec3(0.0, mix(hemAt(), tall(), 0.36) + 0.02 * sin(uT * 0.9), 0.0), heart);
  float beat = sin(uT * (2.0 + aOwn.y) + aOwn.x * 30.0), size = mix(aOwn.z, uHeart, heart); vAt = position.xy * vec2(2.6, 5.0) - vec2(0.0, 1.35); vOwn = aOwn.x; vDim = mix(smoothstep(0.02, 0.12, T) * smoothstep(1.0, 0.86, T), 1.0, heart) * smoothstep(0.4, 1.0, uBell.x);
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); mvPosition.xy += position.xy * size * vec2(1.3 * (1.0 + 0.12 * beat), 2.5 * (1.0 - 0.06 * beat));
  // where a look at it comes in through the skin: there it is put, a hair before it (an egg of about the bell's shape)
  vec3 mid = uAt + vec3(uLean.x, 0.0, uLean.y) * hemAt() + vec3(0.0, hemAt(), 0.0), egg = vec3(broad() * 1.16, (tall() - hemAt()) * 1.1, broad() * 1.16), e = (cameraPosition - mid) / egg, d = (at - cameraPosition) / egg; float A = dot(d, d), B = dot(e, d), C = dot(e, e) - 1.0, D = B * B - A * C, in_ = D > 0.0 && C > 0.0 && at.y > hemAt() * 0.92 + uAt.y ? clamp((-B - sqrt(D)) / A, 0.0, 1.0) : 1.0;
  gl_Position = projectionMatrix * mvPosition; vec4 nearer = projectionMatrix * vec4(mvPosition.xyz * in_, 1.0);
  #ifdef USE_LOGDEPTHBUF
    vFragDepth = 1.0 + nearer.w; vIsPerspective = 1.0;
  #else
    gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  #endif
}`;
const LIGHT_F = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
varying vec2 vAt; varying float vOwn, vDim; uniform vec3 uLoosed, uHot;
void main() {
  #include <logdepthbuf_fragment>
  vec2 e = vAt; float l = length(e), th = atan(e.y, e.x), dome = smoothstep(1.0, 0.82, l + 0.018 * sin(th * 16.0)) * smoothstep(-0.42, -0.3, e.y + 0.05 * sin(e.x * 14.0));
  float body = dome * (0.16 + 0.5 * smoothstep(0.55, 1.0, l) + 0.35 * smoothstep(0.35, 1.0, abs(sin(atan(e.x, e.y + 1.2) * 9.0))) * smoothstep(0.2, 0.7, l)), tail = smoothstep(0.75, 0.0, abs(e.x + 0.14 * sin(e.y * 2.2 + uT * 1.1 + vOwn * 60.0))) * smoothstep(-3.7, -1.0, e.y) * smoothstep(-0.2, -0.6, e.y) * smoothstep(0.2, 1.0, 0.5 + 0.5 * sin(e.x * 15.0 + 1.6 * sin(e.y * 1.4 + uT * 0.8))) * 0.55;
  float k = (body + tail) * vDim; if (k < 0.01) discard; bool heart = vOwn <= 0.0; gl_FragColor = vec4((heart ? uHot * 1.7 + vec3(0.12, 0.05, 0.02) : uLoosed * uEmit * 0.62) * k * partedLight(), 0.0);${OUT}}`.replace('* partedLight()', '');

const DROP_V = /* glsl */`${HEAD}
attribute vec4 aOwn; varying vec2 vAt; varying float vDim;
void main() {
  float T = fract(uT * aOwn.w + aOwn.x * 9.7), a = aOwn.x * 53.0 + floor(uT * aOwn.w + aOwn.x * 9.7) * 2.4; vec3 at = skin(a, 1.0); at.xz = uAt.xz + (at.xz - uAt.xz) * aOwn.y; float h = at.y - uAt.y; at.y = uAt.y + h * (1.0 - T * T); vDim = smoothstep(0.0, 0.1, T) * smoothstep(0.5, 1.0, uBell.x);
  vAt = position.xy * 2.0; vec4 mvPosition = viewMatrix * vec4(at, 1.0); mvPosition.xy += position.xy * vec2(max(aOwn.z, -mvPosition.z * 0.002), 0.02 + 0.07 * T); gl_Position = projectionMatrix * mvPosition;${TAIL}`;
const DROP_F = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
varying vec2 vAt; varying float vDim; uniform vec3 uFoam;
void main() {
  #include <logdepthbuf_fragment>
  float k = smoothstep(1.0, 0.2, abs(vAt.x)) * smoothstep(1.0, 0.3, abs(vAt.y)) * vDim * 0.4; if (k < 0.01) discard; gl_FragColor = vec4(uFoam * k, 0.0);${OUT}}`;

// The film: a hair of water over the flat, dead still but for what treads in it. What it holds is worked out: a look off it either meets the egg of the bell, an arm's
// line or the column, or goes on to the sky
const FILM_V = /* glsl */`${HEAD}
varying vec3 vW; void main() { vW = vec3(uAt.x + position.x, uAt.y + 0.004, uAt.z + position.z); vec4 mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;${TAIL}`;
const FILM_F = /* glsl */`${PIXEL}${RIPPLE}
varying vec3 vW; uniform vec3 uTintA, uTintB, uFoam; uniform float uFilm;
// how near the look (from p, along d) passes to the line a-b, as a part of w; and how far along it that is
vec2 passes(vec3 p, vec3 d, vec3 a, vec3 b) { vec3 u = b - a, w = p - a; float B = dot(d, u), C = dot(u, u), D = dot(d, w), E = dot(u, w), q = max(1e-4, C - B * B), t = clamp((E - B * D) / q, 0.0, 1.0); vec3 at = a + u * t; float s = max(0.0, dot(at - p, d)); return vec2(distance(p + d * s, at), t); }
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vW.xz - uAt.xz; float r = length(p), edge = r + 0.35 * (texture2D(uNoise, vW.xz * 0.3).r - 0.5) + 0.1 * (texture2D(uNoise, vW.xz * 1.3).g - 0.5), wet = smoothstep(${f(WIDE)}, ${f(WIDE * 0.84)}, edge) * uFilm; if (wet < 0.01) discard;
  vec3 eye = cameraPosition - vW; float far = length(eye); vec3 v = eye / far, wave = rippleAt(vW.xz); vec2 slow = texture2D(uNoise, vW.xz * 0.5 + uT * 0.01).rg + texture2D(uNoise, vW.xz * 1.7 - uT * 0.016).gb - 1.0;
  vec3 n = normalize(vec3(-slow.x * 0.05 - wave.x * 0.5, 1.0, -slow.y * 0.05 - wave.y * 0.5)), d = reflect(-v, n); d.y = abs(d.y) + 0.001; d = normalize(d); vec3 col = skyAt(d);
  vec3 mid = uAt + vec3(uLean.x, 0.0, uLean.y) * hemAt() + vec3(0.0, hemAt(), 0.0), egg = vec3(broad() * 1.05, tall() - hemAt(), broad() * 1.05), e = (vW - mid) / egg, q = d / egg; float A = dot(q, q), B = dot(e, q), C = dot(e, e) - 1.0, D = B * B - A * C, s = D > 0.0 ? (-B - sqrt(D)) / A : -1.0, hot = 0.0, near = 0.0;
  vec3 hit = vW + d * s, own = (hit - mid) / egg; if (s > 0.0 && hit.y < mid.y) { s = (-B + sqrt(D)) / A; hit = vW + d * s; own = (hit - mid) / egg; }
  if (s > 0.0 && hit.y >= mid.y) { float facing = abs(dot(normalize(own / egg), d)), a = atan(own.z, own.x), st = texture2D(uNoise, vec2(a * 0.6366, (hit.y - uAt.y) * 0.23 + uT * 0.05)).r; vec3 bell = skyAt(normalize(vec3(d.x, d.y * 0.4, d.z))) * mix(uTintA, uTintB, st) * (0.45 + 0.6 * st) + (uApricot * 0.4 + uRose * 0.2) * pow(1.0 - facing, 2.2); float turn = a - uFace; turn = atan(sin(turn), cos(turn)); vec2 q0 = vec2(turn + 0.5, (own.y - 0.6) * 1.3), q1 = vec2(turn - 0.5, q0.y); bell = mix(bell, uAirHigh * 0.08, 0.9 * max(smoothstep(0.24, 0.14, length(q0)), smoothstep(0.24, 0.14, length(q1)))) + vec3(0.9, 0.86, 0.95) * uEyes.x * 0.4 * smoothstep(0.09, 0.03, length(q0)) + uHot * uEyes.y * (1.3 * smoothstep(0.08, 0.03, length(q1)) + 0.2 * exp(-length(q1) * 9.0)); col = mix(col, bell, smoothstep(0.0, 0.25, facing)); }
  for (int i = 0; i < ${ARMS}; i++) { float a = (float(i) + 0.5) * ${f(TAU / ARMS)}; vec2 m = passes(vW, d, uAt + uFeet[i].xyz, uAt + vec3(cos(a) * broad(), hemAt(), sin(a) * broad())); float k = smoothstep(1.0, 0.45, m.x / (0.034 + 0.03 * m.y + 0.04 * smoothstep(0.15, 0.0, m.y))); near = max(near, k); hot = max(hot, k * uFeet[i].w); }
  vec2 m = passes(vW, d, uAt, uAt + vec3(0.0, hemAt() + 0.3, 0.0)); near = max(near, smoothstep(1.0, 0.5, m.x / mix(${f(WELL)}, 0.08, smoothstep(0.0, 0.42, m.y))));
  float run = texture2D(uNoise, vec2(atan(d.z, d.x) * 2.5, d.y * 0.9 + uT * 0.1)).g; col = mix(col, (skyAt(vec3(d.x, 0.35, d.z)) * mix(uTintA, uTintB, run) * (0.75 + 0.9 * run) + uTintA * uSky * 0.35 + uFoam * uSky * 0.35 * smoothstep(0.5, 0.75, run)) * 0.9, near * 0.85 * uBell.x) + uHot * hot;
  float glance = 0.2 + 0.8 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.4); col *= glance; col += uJellyColor * uJellyLight * 0.05 / (dot(uJ - vW, uJ - vW) + 0.02) * 0.1 + uFoam * 0.25 * smoothstep(0.3, 1.0, length(wave.xy));
  gl_FragColor = vec4(mix(col, hazeOf(-v), hazeAt(far)), 1.0);${OUT}gl_FragColor *= wet * (0.55 + 0.45 * glance);
}`;

const see = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const sheet = (across, down, at) => { const v = [], ix = []; for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) { v.push(...at(i / across, j / down)); if (i && j) { const k = j * (across + 1) + i, o = k - across - 1; ix.push(o - 1, k - 1, o, o, k - 1, k); } } return { v, ix }; };

export class Standing {
  constructor(coast) {
    const random = rng(41), c = (n, d) => ({ value: lit(n, d) }), hot = new THREE.Color(hostile('farbell')).convertSRGBToLinear(), look = LOOK.list('farbell-sea', ['0.34', '0.2']).map(Number); this.coast = coast; this.t = 0;
    this.feet = Array.from({ length: ARMS }, (_, i) => { const a = (i + 0.5) / ARMS * TAU + 0.2 * (random() - 0.5), r = BROAD * (1.15 + 0.3 * random()); return new THREE.Vector4(Math.cos(a) * r, 0, Math.sin(a) * r, 0); });
    const U = this.uniforms = { ...coast.uniforms, uAt: { value: new THREE.Vector3(0, coast.land.at(0, 0), 0) }, uBell: { value: new THREE.Vector4(1, 0, 0, 0) }, uLean: { value: new THREE.Vector2() }, uEyes: { value: new THREE.Vector2(1, 1) }, uFace: { value: 0 }, uFeet: { value: this.feet }, uHot: { value: hot }, uHeart: { value: look[1] }, uFilm: { value: 1 },
      uTintA: c('farbell-sea-deep', '#4b7a86'), uTintB: c('farbell-sea-light', '#a9d8d6'), uFoam: c('farbell-sea-foam', '#c9d6dc') };
    this.holder = new THREE.Group(); this.holder.name = 'the Farbell, standing'; coast.root.add(this.holder);
    const put = (name, g, vertexShader, fragmentShader, more, order) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms: U, vertexShader, fragmentShader, ...more })); m.name = name; m.frustumCulled = false; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; this.holder.add(m); return m; };
    const geo = ({ v, ix }, name = 'position') => { const g = new THREE.BufferGeometry(); g.setAttribute(name, new THREE.Float32BufferAttribute(v, 3)); if (name !== 'position') g.setAttribute('position', g.getAttribute(name)); g.setIndex(ix); return g; };
    const limbs = { v: [], ix: [] }; for (let i = 0; i <= ARMS; i++) { const s = sheet(i < ARMS ? 7 : 16, i < ARMS ? 13 : 11, (u, t) => [u * TAU, t, i]), o = limbs.v.length / 3; limbs.v.push(...s.v); for (const k of s.ix) limbs.ix.push(k + o); }
    const many = (n, own) => { const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)), o = new Float32Array(n * 4); for (let i = 0; i < n; i++) o.set(own(i), i * 4); g.setAttribute('aOwn', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n; return g; };
    this.meshes = {
      bell: put('the Farbell\'s bell', geo(sheet(64, 20, (u, t) => [u * TAU, t, 0])), BELL_V, BELL_F, { side: THREE.DoubleSide }, 0),
      limbs: put('the Farbell\'s arms', geo(limbs, 'aLimb'), LIMB_V, LIMB_F, { side: THREE.DoubleSide }, 0),
      film: put('the Farbell\'s film', new THREE.CircleGeometry(WIDE * 1.15, 40).rotateX(-Math.PI / 2), FILM_V, FILM_F, { ...see, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, 1),
      lights: put('the Farbell\'s lights', many(LIGHTS, (i) => [i ? i / LIGHTS : 0, 0.25 + 0.65 * Math.sqrt(random()), 0.02 + 0.024 * random(), 0.022 + 0.016 * random()]), LIGHT_V, LIGHT_F, { ...see }, 2),
      drops: put('the Farbell\'s drops', many(DROPS, (i) => [(i + random()) / DROPS, 0.5 + 0.55 * random(), 0.0025 + 0.002 * random(), 0.9 + 0.7 * random()]), DROP_V, DROP_F, { ...see }, 2),
    };
  }
  update(dt) { this.t += dt; const U = this.uniforms, s = Math.sin(this.t * 1.15); U.uBell.value.y = s * Math.abs(s) ** 0.4; }
  dispose() { this.holder.removeFromParent(); for (const m of Object.values(this.meshes)) { m.geometry.dispose(); m.material.dispose(); } }
}
