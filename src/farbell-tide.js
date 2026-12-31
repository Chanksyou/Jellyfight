// How the Farbell's fight begins and where it is fought (coast.js): the sea goes out, and stays out.
//
// In the night's last seconds the waves stop, the sea draws off and the sound goes with it; the jelly can still do as it likes. At the night's end the last sheet of water runs off the high grounds down
// to the middle and takes the jelly along (`carry`), the sand smooths as it goes by, and far out the sea gets up on three sides and stands there. No cut and no fade. What is left is a level
// floor under a hair of dead still water, the Well open in the middle of it, and on the bare sea floor hundreds of pale lights: jellies. One of them gets up (`walkIn`).
//
//   land     every square goes to its new height in what is stood on, what is drawn, and the picture the water, the plants and the Warnings read (`draw`). What stood there goes under with it:
//            a few lines in every shader of the scenery (`dress`) ask one picture, `uTide`, how far the land moves at a place and whether it is cleared
//   floor    one sheet, 2 mm over the sand and 14 m out, not see-through: damp ribbed sand close by, and a mirror further off. What lies in it is worked out, not drawn twice
//   walls    one skin round three sides, each side moved by itself (`wall`), and drawn by the same sum in the floor
//   lights   the drowned, lying still
//
// All of it goes by how many seconds in it is (`at`), or how far home the sea is (`back`), so it is the same at any frame rate. `sleep` puts everything back.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { CELL, HALF, N, PLAY, noise, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { even } from './mire-hush.js';
import { hills } from './vfx.js';
import { juice } from './juice.js';
import { IS_TOUCH } from './touch.js';
import { SKY } from './coast-horizon.js';
import { RIPPLE } from './jungle-water.js';
import { LIKENESS, standingUniforms } from './farbell-sea.js';
import { Farbell } from './farbell.js';
import { Soldier } from './farbell-model.js';

const { sin, cos, hypot, atan2, max, min, abs, floor, ceil, PI } = Math, TAU = PI * 2, clamp = (x) => max(0, min(1, x)), mix = (a, b, k) => a + (b - a) * k, turn = (a, b, k) => a + atan2(sin(b - a), cos(b - a)) * k, mid = (i) => (i + 0.5) * CELL - HALF, f = (x) => x.toFixed(4);
export const ARENA = 1.9;                   // m from the middle: how far the jelly can go
const LEVEL = 2.6, LAND = 3.35;             // the floor is dead level to here; and from here the high grounds are as they always were
const FILM = 0.002, WIDE = 14;              // how far over the sand the floor lies, and how far out it goes (m)
const START = 1.2;                          // m from the middle, landward: where the jelly comes to rest
const GOES = 0.12, PACE = 0.34, EASE = 0.62, SPAN = EASE / PACE;      // the land smooths from this second on, this much later a metre further out, and takes this long; and how wide that front is (m)
const DONE = 12;                            // (how far out the front is when it has all been done, m)
const LAST = 11, MANY = 230;                // s before the night's end that the sea begins to go; how many lights lie there

// --- the walls: where they stand and how high, all round (l: which way, flat). For their skin and for the floor
const STAND = /* glsl */`
uniform vec4 uNear, uTall, uDark; uniform vec2 uLandWay; uniform vec3 uDeepSea, uShoal, uFoam, uLoosed; uniform vec4 uWallLook;      // uWallLook: how high (m), how far out (m), how much light comes through, how bright the drowned in it
// how much of each side this way is: +x, -x, +z, -z
vec4 sidesOf(vec2 l) { vec4 w = smoothstep(0.55, 0.85, vec4(l.x, -l.x, l.y, -l.y)); return w / max(1e-4, w.x + w.y + w.z + w.w); }
float gapAt(vec2 l) { return smoothstep(0.8, 0.99, towardSun(l)); }      // (they stand lower and further off where the light is coming from)
float outAt(vec2 l) { return uWallLook.y + 2.0 * gapAt(l) + 2.4 * (texture2D(uNoise, l * 0.21 + 0.37).r - 0.5) + 0.7 * (texture2D(uNoise, l * 0.8 + 0.1).g - 0.5); }
float highAt(vec2 l) { return uWallLook.x * (1.0 - 0.62 * gapAt(l)) * (1.0 + 0.4 * (texture2D(uNoise, l * 0.07 + 0.71).g - 0.5)); }
// How much of its height a wall keeps this way, 0..1. Beside a side that has come in or is down, one that stands slopes to the floor; and one that comes in does beside one that stands
float slopeAt(vec2 l) {
  vec4 c = vec4(l.x, -l.x, l.y, -l.y), gone = max(smoothstep(0.0, 0.35, uNear), 1.0 - clamp(uTall, 0.0, 1.0)) * (1.0 - smoothstep(0.6, 0.9, vec4(uLandWay.x, -uLandWay.x, uLandWay.y, -uLandWay.y))), up = step(0.05, uTall) * (1.0 - gone); float most = max(max(c.x, c.y), max(c.z, c.w)), k = 1.0, own = 0.0, by = 0.0;
  for (int i = 0; i < 4; i++) { if (c[i] >= most) own = gone[i]; else { k *= 1.0 - gone[i] * smoothstep(0.36, 0.705, c[i] + 0.12 * (texture2D(uNoise, l * 0.4 + 0.6).g - 0.5)); if (c[i] > 0.0) by = up[i]; } }
  return pow(max(0.0, mix(k, 1.0 - by * smoothstep(0.86, 0.715, most), own)), 0.7);
}
float roundAt(vec2 l) { return atan(dot(l, vec2(-uLandWay.y, uLandWay.x)), -dot(l, uLandWay)) * 0.159155 + 0.5; }      // 0..1 once round, its seam on the land's side
// what is seen of a wall of water: u once round, v up it (its lip at about 0.86), y the same in m, H: how high it is there, d: the way it is looked at, go: how far it has come. over: above 0 past its lip
vec3 wallAt(vec2 l, float u, float v, float y, float H, vec3 d, float dark, float go, float fine, out float over) {
  float still = uT * (1.0 - 0.92 * dark), m = u * 44.0;
  vec4 a = texture2D(uNoise, vec2(m * 0.09 + 0.006 * still, y * 0.17 - 0.008 * still)), b = texture2D(uNoise, vec2(m * 0.33 + 0.2 * a.r, y * 0.42 + 0.3 * a.b - 0.02 * still)), c = texture2D(uNoise, vec2(m * 1.1, y * 0.9 + 0.09 * still + 0.2 * b.g)), s = texture2D(uNoise, vec2(m * 1.7 + 0.25 * a.g, y * 0.16 + 0.12 * still));
  // its lip: long slow swells, and only the finest of it torn
  over = v - 0.86 - 0.2 * (texture2D(uNoise, vec2(m * 0.021 + 0.004 * still, 0.008 * still)).g - 0.5) - (0.016 + 0.2 * go) * (texture2D(uNoise, vec2(m * 0.27, 0.03 * still)).r - 0.5) - (0.006 * fine + 0.12 * go) * (c.b - 0.5);
  float sheet_ = texture2D(uNoise, vec2(m * 0.05 + 0.003 * still, y * 0.2 + 0.3 * a.r - 0.01 * still)).g, down = max(0.0, -over), band = exp(-down * (4.0 - 1.6 * go)), lip = exp(-down * 11.0); vec2 g = (a.gb - 0.5) * 0.9 + (b.rg - 0.5) * 0.6 + (c.rg - 0.5) * 0.25 * fine;
  // what comes through it: the sky behind, bent by it, most where it is thin
  vec3 behind = skyAt(normalize(vec3(d.x - l.y * g.x * 0.25, 0.04 + 0.12 * band + 0.05 * g.y, d.z + l.x * g.x * 0.25))), col = uDeepSea * (uSky * 0.5 + uUnder * 0.35) * (0.3 + 0.9 * v) * (0.5 + 0.7 * sheet_ + 0.3 * b.g);
  col = mix(col, uShoal * (behind * 2.3 + uSky * 0.65) * (0.35 + 1.1 * sheet_ + 0.25 * b.g), min(0.95, uWallLook.z * band * (0.62 + 0.75 * sheet_)) * (1.0 - 0.9 * dark)); col += (uShoal * behind * 0.7 * band * smoothstep(0.16, 0.0, abs(b.r + 0.2 * (c.g - 0.5) - 0.5)) + behind * 0.34 * lip) * (1.0 - 0.9 * dark);
#ifdef SKIN
  // and what lies on it: the sky in its slow swells, the moon, the streams that run down it
  { vec3 n = normalize(vec3(-l.x - l.y * g.x * 0.45, 0.16 + 0.45 * g.y, -l.y + l.x * g.x * 0.45)), r = reflect(d, n); r.y = abs(r.y) + 0.01; r = normalize(r); float glance = 0.05 + 0.4 * pow(1.0 - clamp(-dot(n, d), 0.0, 1.0), 3.0); col = mix(col, skyAt(r) * 0.85, glance * (1.0 - 0.6 * dark)); col += uMoon * pow(max(0.0, dot(r, uMoonDir)), 90.0) * 0.05 * (1.0 - dark); }
#endif
  col += (behind * 0.07 + uSky * 0.05) * smoothstep(0.48, 0.8, s.r * 0.6 + s.b * 0.25 + c.r * 0.15) * smoothstep(0.02, 0.3, down) * (0.25 + 0.75 * v) * (1.0 - 0.8 * dark);
  // the drowned are in it too, hung at all heights, dim
  vec2 q = vec2(m * 1.68, y * 1.75 + 0.03 * still), k = floor(q); float own = fract(sin(dot(k, vec2(12.99, 78.23))) * 43758.5); if (own > 0.68) { float o = fract(own * 57.3), beat = sin(uT * (0.9 + o) + own * 40.0); vec2 e = (fract(q) - vec2(0.25 + 0.5 * o, 0.5 + 0.3 * fract(own * 23.0))) / (0.08 + 0.06 * fract(own * 91.7)); e.x /= 1.0 + 0.1 * beat; float r = length(e * vec2(1.0, 1.15)), dome = smoothstep(1.1, 0.65, r) * smoothstep(-0.5, -0.2, e.y), tail = smoothstep(0.75, 0.0, abs(e.x + 0.18 * sin(e.y * 2.0 + uT * 0.8 + o * 9.0))) * smoothstep(-3.6, -0.8, e.y) * smoothstep(-0.2, -0.6, e.y) * (0.35 + 0.65 * smoothstep(0.1, 0.9, 0.5 + 0.5 * sin(e.x * 13.0 + sin(e.y * 1.6 + uT * 0.6))));
    col += uLoosed * uEmit * uWallLook.w * (dome * (0.35 + 0.65 * smoothstep(0.3, 0.95, r)) + 0.35 * tail) * (0.3 + 0.7 * o) * smoothstep(0.03, 0.16, down) * smoothstep(0.12, 0.3, y) * (1.0 - 0.7 * dark) * (1.0 - go); }
  // white: a thread of it along the lip; and when it runs in, all down its face, and boiling at its foot
  float lace = min(abs(b.g + 0.5 * (c.r - 0.5) - 0.5), abs(c.g - 0.5) * 1.2), white = smoothstep(0.03 + 0.25 * go, 0.0, down + 0.05 * (c.r - 0.5)) * mix(smoothstep(0.42, 0.66, b.b * 0.6 + c.g * 0.4) * 0.8, 1.0, go) + go * (smoothstep(0.01 + 0.15 * go * go, 0.0, lace) * (0.15 + 0.85 * go * go) + smoothstep(0.3 + 0.4 * go, 0.0, y / max(0.3, H) + 0.7 * (b.r - 0.5)) * (0.5 + 0.5 * c.g));
  col = mix(col, uFoam * (behind * 0.7 + uSky * 0.55) * (0.72 + 0.56 * c.r), clamp(white, 0.0, 1.0) * (1.0 - 0.8 * dark));
  // and mist lies at the foot of it
  float low = (1.0 - dark) * smoothstep(0.5 * (0.4 + 1.2 * texture2D(uNoise, vec2(u * 9.0 + uT * 0.006, uT * 0.011)).r), 0.0, y); return mix(col, uMist * 0.55 + behind * 0.14, 0.6 * low * (1.0 - go));
}`;
const HEAD = `#include <common>\n#include <logdepthbuf_pars_vertex>\n${SHARED}\n${SKY}\n`, PARS = `#include <common>\n#include <logdepthbuf_pars_fragment>\n${SHARED}\n${SKY}\n`;
const AIR = /* glsl */`float seaAir(float far) { return 1.0 - (1.0 - hazeAt(min(far, 4.0))) * exp(-max(0.0, far - 4.0) * 0.02); }`;
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

const WALL_V = /* glsl */`${HEAD}uniform float uFloor;${STAND}
varying vec4 vL; varying vec3 vAt, vIs; varying float vEnd;
void main() {
  float v = position.y, a = position.x; vec2 l = vec2(cos(a) * -uLandWay.x - sin(a) * uLandWay.y, cos(a) * -uLandWay.y + sin(a) * uLandWay.x); vec4 w = sidesOf(l); { float come = max(max(uNear.x, uNear.y), max(uNear.z, uNear.w)), most = max(max(w.x, w.y), max(w.z, w.w)); vec4 one = step(most, w); w = mix(w, one / dot(one, vec4(1.0)), smoothstep(0.03, 0.25, come)); } float R = outAt(l), H = highAt(l) * dot(w, uTall) * slopeAt(l); H *= 1.0 + 0.7 * smoothstep(0.7, 1.0, dot(w, uNear)) * (texture2D(uNoise, vec2(a * 2.3, uT * 0.03)).g - 0.5);
  vec4 n = w * uNear / max(0.02, dot(w, step(0.001, uTall))); float s = n.x + n.y + n.z + n.w, go = clamp(s, 0.0, 1.0), past = max(0.0, s - 1.0); vec2 p = l * R, in_ = normalize(-l * (1.0 - go) + vec2(w.y - w.x, w.w - w.z) * go + 1e-5); in_ = normalize(mix(in_, uLandWay, smoothstep(0.0, 0.25, past)) + 1e-5); p -= p * min(vec2(n.x + n.y, n.z + n.w), 1.0); p += uLandWay * past * 8.0;      // (and once past the middle it washes out over the land's side)
  // it topples as it comes: its lip is thrown forward and falls, and over the middle there is only a low sheet of it left
  float face = min(v, 1.0), top = max(0.0, v - 1.0), u = a * 0.159155 + 0.5, m = u * 44.0, over_ = smoothstep(0.1, 0.6, go), uneven = clamp(0.5 + 1.6 * (textureLod(uNoise, vec2(m * 0.12, uT * 0.04), 4.0).g - 0.5), 0.0, 1.0), swing = texture2D(uNoise, vec2(u * 5.0, face * 0.2 + uT * 0.013)).r - 0.5; H *= mix(1.0, 0.02, smoothstep(0.45, 1.0, go + 0.25 * (uneven - 0.5) * go * (1.0 - go) * 4.0));
  float throw_ = (0.07 + 1.0 * over_ * (0.4 + 1.2 * uneven)) * pow(face, 3.5) * H, foot = 0.6 * swing * (1.0 - 0.4 * go) + go * (0.45 * (textureLod(uNoise, vec2(m * 0.31, 0.3 + uT * 0.05), 3.0).g - 0.5) + 0.22 * (textureLod(uNoise, vec2(m * 0.7, uT * 0.09), 2.0).r - 0.5));
  p += in_ * (0.55 * pow(1.0 - face, 2.5) * min(1.0, H) + throw_ + foot - top * 1.6); vAt = vec3(p.x, uFloor + H * (face - 0.12 * top - 0.42 * over_ * smoothstep(0.7, 1.0, face) * exp(-top * 1.5)), p.y); vL = vec4(l, u, v); vIs = vec3(H, dot(w, uDark), go); { vec4 come = w * step(0.001, uNear); vEnd = smoothstep(0.02, 0.2, come.x + come.y + come.z + come.w) * (1.0 - smoothstep(0.75, 0.98, max(max(w.x, w.y), max(w.z, w.w)))); }      // (vEnd: between a side that has come and one that stands)
  vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const WALL_F = /* glsl */`#define SKIN
${PARS}uniform float uFloor;${STAND}
${AIR}
varying vec4 vL; varying vec3 vAt, vIs; varying float vEnd;
void main() {
  #include <logdepthbuf_fragment>
  if (vIs.x < 0.02) discard; vec3 eye = vAt - cameraPosition; float far = length(eye), y = vAt.y - uFloor, go = vIs.z, over; vec3 d = eye / far, col = wallAt(vL.xy, vL.z, min(vL.w, 1.0), y, vIs.x, d, vIs.y, go, smoothstep(12.0, 5.0, far), over);
  // what follows the lip, and all of it once it is low: broken water seen from above, that the floor shows through as it drains
  float low = smoothstep(0.7, 0.2, vIs.x) * smoothstep(0.5, 0.9, go), on_ = max(low, smoothstep(1.0, 1.2, vL.w) * smoothstep(0.05, 0.3, go)) * smoothstep(0.25, 0.75, abs(normalize(cross(dFdx(vAt), dFdy(vAt)) + 1e-9).y) + smoothstep(0.3, 0.1, vIs.x)); if (vL.w > 1.03 && go < 0.02) discard;
  if (vL.w > 0.999 && low < 0.5) { vec2 q = vAt.xz; if (vL.w - 1.0 < 0.03 + 0.42 * smoothstep(0.3, 0.75, texture2D(uNoise, q * 0.8 + 0.1).g * 0.55 + texture2D(uNoise, q * 3.1).b * 0.3 + texture2D(uNoise, q * 9.0).r * 0.15)) discard; }      // (its edge is torn)
  if (on_ > 0.0) { vec2 q = vAt.xz - uLandWay * uT * 0.35; vec4 a = texture2D(uNoise, q * 0.6), b = texture2D(uNoise, q * 2.3 + 0.3 * a.r), c = texture2D(uNoise, q * 7.0); vec3 n = normalize(vec3((a.r - 0.5) * 0.5 + (b.g - 0.5) * 0.3, 1.0, (a.b - 0.5) * 0.5 + (b.r - 0.5) * 0.3)), r = reflect(d, n); r.y = abs(r.y); float glance = 0.05 + 0.95 * pow(1.0 - clamp(-dot(n, d), 0.0, 1.0), 4.0), lace = min(abs(a.g + 0.5 * (b.b - 0.5) - 0.5), abs(b.r + 0.3 * (c.g - 0.5) - 0.5)), web = smoothstep(0.13, 0.03, lace + 0.05 * (c.r - 0.5));
    if (low > 0.0 && lace + 0.12 * mix(0.5, c.b, smoothstep(6.0, 2.0, far)) > (0.05 + 5.0 * max(0.0, vIs.x - 0.02)) * mix(1.0, smoothstep(0.98, 1.35, vL.w + 0.35 * (a.r - 0.5)), low) + (1.0 - low)) discard;
    col = mix(col, mix(uDeepSea * uSky * 0.7 + uShoal * uSky * 0.15 + skyAt(r) * glance, uFoam * (uSky * 0.85 + 0.02) * (0.7 + 0.6 * c.r), web * 0.85), on_); over = mix(over, -1.0, step(0.05, on_)); }
  { vec4 b = texture2D(uNoise, vec2(vAt.x + vAt.z, y * 0.35 + uT * 0.12) * 1.3); col = mix(col, uDeepSea * uSky * (0.35 + 0.5 * b.g) + uFoam * uSky * 0.35 * smoothstep(0.6, 0.75, b.r) * smoothstep(0.5, 0.0, y), clamp(vEnd, 0.0, 1.0) * smoothstep(0.12, 0.4, y)); }      // (the end of a side that stands on: the dark of the water, and what runs down it)
  // spray stands off the lip, and the wind takes it: against the sky, which is all there is behind it
  float px = fwidth(over); if (over > -px) { float up = max(0.0, over), blown = texture2D(uNoise, vec2(vL.z * 44.0 * 0.4 - up * 1.2 - uT * 0.03, up * 1.6 - uT * 0.05)).r * 0.6 + texture2D(uNoise, vec2(vL.z * 44.0 * 1.7 - up * 3.0 - uT * 0.09, up * 5.0)).g * 0.4, spray = smoothstep(0.14, 0.0, up) * smoothstep(0.34, 0.7, blown + 0.25 * smoothstep(0.05, 0.0, up)) * (1.0 - vIs.y) * (1.0 - smoothstep(0.02, 0.3, go)); if (over > px && (spray < 0.02 || vL.w > 0.999)) discard; vec3 sky = skyAt(d); col = mix(col, mix(sky, uFoam * (sky * 0.9 + uSky * 0.35), spray * 0.6), clamp(0.5 + 0.5 * over / px, 0.0, 1.0) * (over > 0.0 ? 1.0 : 1.0 - vEnd)); }
  if (go > 0.0 && vL.w < 0.5 && y < 0.14 * go * min(1.0, vIs.x * 2.0) * texture2D(uNoise, vAt.xz * 2.1 + uT * 0.05).g - 0.02) discard;      // (and running in, its foot is torn too)
  vec3 j = uJ - vAt; col += uJellyColor * uJellyLight * 0.05 / (dot(j, j) + 0.1); col = mix(col, hazeOf(d), seaAir(far) * 0.3);
  gl_FragColor = vec4(col, 1.0);${END}}`;

// --- the floor
const FLOOR_V = `${HEAD}varying vec3 vAt; uniform float uFloor;\nvoid main() { vAt = vec3(position.x, uFloor + ${f(FILM)}, position.z); vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n}`;
const FLOOR_F = /* glsl */`${PARS}${RIPPLE}
uniform highp sampler2D uLand; uniform float uFloor, uReach, uStill, uGather, uDraw, uDrew; uniform vec2 uSlide, uSlid; uniform vec3 uSandA, uSandB; uniform vec4 uFloorLook; varying vec3 vAt;      // uFloorLook: how light the sand is, how much of it stands out of the water, how strong the mirror, how much the mirror is broken far off
${LIKENESS}
${STAND.replace('uFoam, uLoosed', 'uLoosed')}
${AIR}
float bedAt(vec2 p) {      // (coast-sea.js: the ground as a curve, so that the edge of the water on it is one)
  vec2 t = onMap(p) * ${f(N)} - 0.5, f = fract(t), u = 1.0 - f; t += 0.5 - f; vec2 a = u * u * u / 6.0, d = f * f * f / 6.0, b = 0.6666667 - 0.5 * f * f * (2.0 - f), lo = a + b, hi = 1.0 - lo, l = (t + b / lo - 1.0) / ${f(N)}, h = (t + d / hi + 1.0) / ${f(N)};
  return lo.y * (lo.x * texture2D(uLand, l).r + hi.x * texture2D(uLand, vec2(h.x, l.y)).r) + hi.y * (lo.x * texture2D(uLand, vec2(l.x, h.y)).r + hi.x * texture2D(uLand, h).r);
}
// what lies in the water, looking along r from p: the sky; before it the walls, the high grounds
vec3 liesAt(vec3 p, vec3 r, float fine) {
  vec3 col = skyAt(r); float flat_ = max(1e-4, length(r.xz)); vec2 l = r.xz / flat_, to = normalize(p.xz + l * 9.0); float b = dot(p.xz, l), c = dot(p.xz, p.xz), t = 0.0, R;
  for (int i = 0; i < 2; i++) { R = outAt(to); t = -b + sqrt(max(0.0, b * b - c + R * R)); to = normalize(p.xz + l * t); }
  vec4 w = sidesOf(to), n = w * uNear; float go = 0.0, ends = 1.0;
  if (dot(uNear, vec4(1.0)) > 0.001) for (int i = 0; i < 4; i++) { float k = uNear[i], s = i == 0 || i == 2 ? 1.0 : -1.0; if (k < 0.001 || k > 0.97) continue; vec2 e = i < 2 ? vec2(s, 0.0) : vec2(0.0, s); float on = dot(l, e), q = (outAt(e) * (1.0 - k) - dot(p.xz, e)) / max(1e-3, on); vec2 at = p.xz + l * q; if (on > 0.01 && q > 0.0 && q < t && abs(dot(at, e.yx)) < 5.0) { t = q; to = normalize(vec2(e * outAt(e)) + at - e * dot(at, e)); w = sidesOf(to); go = k; ends = smoothstep(4.8, 3.2, abs(dot(at, e.yx))); } }
  float H = highAt(to) * ends * (go > 0.0 ? 1.0 : slopeAt(to)) * dot(w, uTall * (go > 0.0 ? vec4(1.0) : 1.0 - smoothstep(0.3, 0.9, uNear))) * mix(1.0, 0.02, smoothstep(0.45, 1.0, go)), y = r.y / flat_ * t; if (H > 0.03 && y < H) { float over; vec3 wall = wallAt(to, roundAt(to), y / H, y, H, r, dot(w, uDark), go, fine, over); col = mix(mix(wall, hazeOf(r), 0.1), col, smoothstep(-0.02, 0.02, over)); }
  // the land that is left, dark against that: a few steps along the look, where it goes by a corner
  vec2 end = p.xz + l * (-b + sqrt(max(0.0, b * b - c + 14.4))); float corner = min(abs(end.x), abs(end.y)); if (corner > 0.9 || dot(end, uLandWay) > 2.0) { float dark = 0.0; for (int i = 0; i < 5; i++) { float s = -b + sqrt(max(0.0, b * b - c + pow(2.7 + 0.38 * float(i), 2.0))), up = texture2D(uLand, onMap(p.xz + l * s)).r - uFloor; dark = max(dark, smoothstep(-0.09, 0.09, up - 0.05 - r.y / flat_ * s + 0.12 * (texture2D(uNoise, (p.xz + l * s) * 0.9).r - 0.5))); } col = mix(col, mix(uSandB * (uSky * 0.5 + uUnder * 0.25) * 0.55, hazeOf(r), 0.22), dark * 0.8); }
  return col;
}
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vAt.xz; float r0 = length(p); vec3 eye = cameraPosition - vAt; float far = length(eye), px = far * 0.0016 / max(0.08, eye.y / far); vec3 v = eye / far;
  vec4 a = texture2D(uNoise, p * 0.31 + 0.2), b = texture2D(uNoise, p * 1.3), c = texture2D(uNoise, p * 6.7);
  // only as far out as the sea has gone; and where the land comes up out of it its edge wanders with the sand
  float front = uReach - r0 + 0.7 * (b.r - 0.5) + 0.25 * (c.g - 0.5); if (front < 0.0) discard; float edge = 1.0;
  if (max(abs(p.x), abs(p.y)) < ${f(HALF - CELL / 2)}) { float bed = bedAt(p) - uFloor; edge = 0.0016 - 0.0012 * b.g - 0.0009 * c.g - bed; if (edge < 0.0) discard; edge = smoothstep(0.0, 0.0011, edge); }
  else { float up = dot(p, uLandWay), along = dot(p, vec2(-uLandWay.y, uLandWay.x)), inland = up - 4.6 - 0.5 * max(0.0, abs(along) - 4.0) + 2.2 * (texture2D(uNoise, p * 0.043).r - 0.5) + 0.5 * (a.g - 0.5); if (inland > -0.05) discard; }
  // the sand: ripples of it a few cm apart, that wander, fork and die out; the water lies in their troughs, and here and there over all of it
  vec2 way = normalize(uLandWay + 0.55 * (vec2(a.r, a.b) - 0.5) * 2.0); float s = dot(p, uLandWay) * 34.0 + 5.0 * (a.g - 0.5) + 0.9 * (b.g - 0.5) + 0.3 * (c.r - 0.5), ridge_ = 0.5 + 0.5 * sin(s * 6.28318), seen = smoothstep(0.014, 0.004, px), high = pow(ridge_, 1.5) * (0.4 + 0.9 * b.a) + 0.35 * (c.b - 0.5), dry = smoothstep(0.42, 0.62, a.a * 0.55 + b.b * 0.45 + uFloorLook.y - 0.5 + 0.5 * (1.0 - edge));
  float out_ = smoothstep(0.52, 0.72, high * dry * seen + (1.0 - seen) * 0.2 * dry), slope = cos(s * 6.28318) * seen * (0.4 + 0.9 * b.a);
  // the water: glass, or stirred; and where it slides, long streaks go with it
  vec3 wave = rippleAt(p); float slide = length(uSlide), loose = 1.0 - uStill; vec2 swell = (texture2D(uNoise, (p - uSlid) * 0.9 + uT * vec2(0.012, -0.008)).ga - 0.5) * 0.9 + (texture2D(uNoise, (p - uSlid) * 3.3 - uT * vec2(0.02, 0.015)).gb - 0.5) * 0.5;
  vec2 tilt = swell * (0.012 * uFloorLook.w + 0.09 * loose + 0.05 * min(1.0, slide)) - wave.xy * 0.34 * (1.0 - 0.6 * out_); float streak = 0.0;
  if (slide > 0.01) { vec2 e = uSlide / slide, q = p - uSlid; streak = smoothstep(0.52, 0.72, texture2D(uNoise, vec2(dot(q, e) * 0.35, dot(q, vec2(-e.y, e.x)) * 4.2)).g * 0.65 + texture2D(uNoise, vec2(dot(q, e) * 1.1, dot(q, vec2(-e.y, e.x)) * 11.0)).b * 0.35) * min(1.0, slide * 1.6); tilt += vec2(-e.y, e.x) * (streak - 0.4) * 0.05 * min(1.0, slide); }
  if (uDraw > 0.01) { float u = roundAt(p / max(r0, 1e-3)), k = min(1.0, uDraw * 1.6), s2 = smoothstep(0.52, 0.72, textureLod(uNoise, vec2((r0 + uDrew) * 0.35, u * 19.0), 0.0).g * 0.65 + textureLod(uNoise, vec2((r0 + uDrew) * 1.1, u * 53.0), 0.0).b * 0.35) * k * smoothstep(0.1, 0.4, r0); streak = max(streak, s2); tilt += vec2(-p.y, p.x) / max(r0, 0.1) * (s2 - 0.4 * k) * 0.05; }      // (and where it is drawn to the middle they all run in there)
  tilt -= uLandWay * slope * 0.03 * out_; vec3 n = normalize(vec3(tilt.x, 1.0, tilt.y)), r = reflect(-v, n); r.y = max(0.004, abs(r.y)); r = normalize(r);
  float look = clamp(dot(n, v), 0.0, 1.0), glance = 0.1 + 0.9 * pow(1.0 - look, 3.2);
  // the sand under it, wet and dark, lit by the sky, the low light and the jelly
  vec3 up = normalize(vec3(-uLandWay.x * slope * 0.25 + (c.g - 0.5) * 0.3, 1.0, -uLandWay.y * slope * 0.25 + (c.a - 0.5) * 0.3)), j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float dj = dot(j, j);
  vec3 L = mix(uUnder, uSky, up.y * 0.5 + 0.5) * uNight * 0.8 + uMoon * max(0.0, dot(up, uMoonDir) * 0.86 + 0.06) + uJellyColor * uJellyLight * 1.25 / (dj + uJellySoft.x) * mix(uJellySoft.y, 1.0, max(0.0, dot(j / sqrt(dj + 1e-6), up)));
  vec3 sand = mix(uSandA, uSandB, clamp(0.35 + 0.6 * (b.g - 0.5) + 0.5 * (a.g - 0.5) + 0.1 * (high - 0.5) * seen * dry + 0.22 * (c.b - 0.5), 0.0, 1.0)) * uFloorLook.x * mix(0.91, 1.0, out_) * (1.0 - 0.1 * smoothstep(0.35, 0.1, ridge_) * seen * dry) * L;
  vec3 lies = liesAt(vAt, r, smoothstep(5.0, 2.0, far)); lies = held(vAt, r, lies);
  float hold = min(1.0, glance * uFloorLook.z * mix(1.0, 0.92, out_ * seen)); vec3 col = sand * (1.0 - glance) + lies * hold;
  // the jelly in it, and what its ripples catch
  vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vAt; float miss = length(to - r * max(0.0, dot(to, r))); col += uJellyColor * (smoothstep(0.055, 0.012, miss) * 0.4 + exp(-miss * 22.0) * 0.16) * (0.25 + glance) * (1.0 - 0.6 * out_);
  col += uJellyColor * pow(max(0.0, dot(n, normalize(v + normalize(to)))), 60.0) * min(1.0, length(wave.xy) * 4.0) * exp(-length(to) * 3.5) * 0.5; col += lies * streak * 0.35 + uFoam * uSky * streak * 0.05;
  col += texture2D(uGlowMap, onMap(p)).rgb * uEmit * 0.25 * step(max(abs(p.x), abs(p.y)), ${f(HALF)});      // (the Well's own light lies round it)
  // the last of the water, running out before the front, and mist where the walls stand
  float lace = abs(texture2D(uNoise, p * 2.3 + 0.1).r + 0.35 * (texture2D(uNoise, p * 5.9).g - 0.5) - 0.5), white = smoothstep(0.55, 0.0, front) * smoothstep(0.16, 0.02, lace) + smoothstep(0.1, 0.0, front) * 0.8; if (uReach < ${f(DONE - 0.5)}) col = mix(col, uFoam * (uSky * 0.8 + 0.03), clamp(white, 0.0, 1.0) * 0.85);
  vec2 l = p / max(r0, 1e-3); float foot = (1.0 - smoothstep(0.0, 2.2, outAt(l) - r0 + 1.4 * (a.r - 0.5))) * min(1.0, highAt(l) * dot(sidesOf(l), uTall)); col = mix(col, uMist * 0.55 + hazeOf(-v) * 0.14, 0.6 * clamp(foot, 0.0, 1.0));
  gl_FragColor = vec4(mix(col, hazeOf(-v), seaAir(far) * 0.55), 1.0);${END}}`;

// --- the lights: a bell fallen on its side and what trails from it. aOwn: x, z, which way it lies, its own number
const DROWNED = /* glsl */`uniform float uFloor, uGather, uReach; attribute vec4 aOwn; varying float vDim, vHow, vRim;
vec3 lain(vec3 p, float c, float s) { return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }`;
const LIGHT_V = /* glsl */`${HEAD}${DROWNED}
void main() {
  float own = aOwn.w, size = 0.022 + 0.016 * fract(own * 7.31), c = cos(aOwn.z), s = sin(aOwn.z), go = clamp(uGather * 1.9 - 0.9 * fract(own * 3.7), 0.0, 1.0), beat = sin(uT * (0.5 + 0.5 * fract(own * 5.1)) + own * 40.0);
  vec3 q = position, n = normal; q.xy *= 1.0 + 0.05 * beat * (0.3 + go); q.y *= mix(1.0, 1.35, go);
  float a = go * 1.35; { float C = cos(a), S = sin(a); q.yz = vec2(q.y * C + q.z * S, q.z * C - q.y * S); n.yz = vec2(n.y * C + n.z * S, n.z * C - n.y * S); }      // (it gets up)
  vec3 at = vec3(aOwn.x, uFloor + ${f(FILM)}, aOwn.y) + lain(q, c, s) * size; float rise = go * go; at.y += rise * (1.2 + 1.6 * fract(own * 11.0)) ; at.xz += rise * 0.5 * vec2(sin(uT * 0.4 + own * 30.0), cos(uT * 0.33 + own * 20.0));
  vec3 eye = cameraPosition - at; float far = length(eye); vRim = 1.0 - abs(dot(normalize(lain(n, c, s)), eye / far)); vHow = position.z; vDim = (0.45 + 0.55 * fract(own * 13.0)) * (0.86 + 0.14 * beat) * exp(-max(0.0, far - 3.0) * 0.1) * smoothstep(0.7, 1.7, far) * smoothstep(1.0, 0.55, go) * smoothstep(0.0, 1.5, uReach - length(aOwn.xy));
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const LIGHT_F = /* glsl */`${PARS}varying float vDim, vHow, vRim; uniform vec3 uLoosed; uniform float uLightK;
void main() {
  #include <logdepthbuf_fragment>
  float bell = step(vHow, 0.02); gl_FragColor = vec4(uLoosed * uEmit * uLightK * vDim * (bell > 0.5 ? 0.16 + 0.6 * vRim * vRim * (1.0 - 0.6 * smoothstep(0.8, 1.0, vRim)) : 0.3 * smoothstep(3.4, 0.2, vHow)), 0.0);${END}gl_FragColor.a = 0.0; }`;
// and each one's light in the wet of the floor: a soft streak toward whoever looks
const GLEAM_V = /* glsl */`${HEAD}${DROWNED} varying vec2 vC;
void main() {
  float own = aOwn.w, go = clamp(uGather * 1.9 - 0.9 * fract(own * 3.7), 0.0, 1.0); vec3 at = vec3(aOwn.x, uFloor + ${f(FILM + 0.0008)}, aOwn.y); vec2 to = normalize(cameraPosition.xz - at.xz); float far = distance(cameraPosition, at), reach_ = min(0.7, 0.05 + 0.055 * far); vC = position.xy * 2.0;
  at.xz += to * (position.y + 0.42) * reach_ + vec2(-to.y, to.x) * position.x * (0.1 + 0.012 * far); vRim = own; vHow = 0.0; vDim = (0.45 + 0.55 * fract(own * 13.0)) * (1.0 - go) * exp(-max(0.0, far - 3.0) * 0.1) * smoothstep(0.9, 2.0, far) * smoothstep(0.0, 1.5, uReach - length(aOwn.xy));
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const GLEAM_F = /* glsl */`${PARS}varying float vDim, vHow, vRim; varying vec2 vC; uniform vec3 uLoosed; uniform float uLightK;
void main() {
  #include <logdepthbuf_fragment>
  float broken = smoothstep(0.3, 0.7, texture2D(uNoise, vec2(vC.x * 0.07 + vRim * 7.0, vC.y * 0.5 + uT * 0.02)).g), k = smoothstep(1.0, 0.0, abs(vC.x)) * smoothstep(1.0, -0.6, vC.y) * smoothstep(-1.0, -0.8, vC.y); gl_FragColor = vec4(uLoosed * uEmit * uLightK * vDim * k * k * (0.35 + 0.9 * broken) * 0.55, 0.0);${END}gl_FragColor.a = 0.0; }`;

// the last of the water, that carries the jelly: a sheet of it over the ground, wherever the jelly is, streaked along the way it runs and torn at its edges. uRuns: its middle (x, z), and how much of it there is; uRunsTo: which way, and how far it has run
const RUNS_V = /* glsl */`${HEAD}uniform highp sampler2D uLand; uniform vec3 uRuns, uRunsTo; uniform float uFloor; varying vec3 vAt, vN; varying vec2 vC;
float lies(vec2 p) { return max(texture2D(uLand, onMap(p)).r, uFloor); }
void main() {
  vec2 e = uRunsTo.xy, q = vec2(position.x * 0.62, position.y * 1.25 - 0.18), p = uRuns.xy + e * q.y + vec2(-e.y, e.x) * q.x; const float s = ${f(CELL)}; vC = vec2(position.x, position.y) * 2.0;
  vAt = vec3(p.x, max(lies(p), 0.25 * (lies(p + vec2(s, 0.0)) + lies(p - vec2(s, 0.0)) + lies(p + vec2(0.0, s)) + lies(p - vec2(0.0, s)))) + 0.007, p.y); vAt.y = min(vAt.y, lies(uRuns.xy) + 0.03 + 0.6 * length(p - uRuns.xy));      // (it does not run up a cliff)
  vN = normalize(vec3(lies(p - vec2(s, 0.0)) - lies(p + vec2(s, 0.0)), 2.0 * s, lies(p - vec2(0.0, s)) - lies(p + vec2(0.0, s))));
  vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const RUNS_F = /* glsl */`${PARS}uniform vec3 uRuns, uRunsTo, uFoam, uShoal; varying vec3 vAt, vN; varying vec2 vC;
void main() {
  #include <logdepthbuf_fragment>
  vec2 e = uRunsTo.xy, q = vec2(dot(vAt.xz, vec2(-e.y, e.x)), dot(vAt.xz - uRuns.xy, e)); q.y -= uRunsTo.z * 0.55; vec4 a = texture2D(uNoise, q * vec2(1.7, 0.6)), b = texture2D(uNoise, q * vec2(5.3, 1.5) + 0.3);
  float r = length(vC * vec2(1.0, 1.0)) + 0.8 * (a.r - 0.5) + 0.3 * (b.g - 0.5), k = smoothstep(1.0, 0.62, r) * smoothstep(1.0, 0.8, max(abs(vC.x), abs(vC.y))) * uRuns.z; if (k < 0.01) discard;
  vec3 eye = cameraPosition - vAt; float far = length(eye); vec3 v = eye / far, n = normalize(vN + vec3((b.g - 0.5) * 0.35, 0.0, (a.b - 0.5) * 0.35)), d = reflect(-v, n); d.y = abs(d.y); float glance = 0.06 + 0.94 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.6), web = min(abs(a.r + 0.4 * (b.b - 0.5) - 0.5), abs(b.r - 0.5) * 1.3), rim = smoothstep(0.55, 0.9, r);
  vec3 j = uJ + vec3(0.0, 0.05, 0.0) - vAt, light = uSky * 0.7 + uMoon * 0.3 + uJellyColor * uJellyLight * 0.8 / (dot(j, j) + 0.02); float foam = smoothstep(0.05 + 0.07 * rim, 0.01, web) * (0.35 + 0.65 * rim) + smoothstep(0.6, 0.72, b.a) * 0.3;
  vec3 col = uShoal * light * 0.12 + skyAt(d) * glance; col = mix(col, uFoam * light * 0.75, clamp(foam, 0.0, 1.0)); float much = k * clamp(0.3 + glance + foam, 0.0, 1.0);
  gl_FragColor = vec4(mix(col, hazeOf(-v), hazeAt(far)), 1.0);${END}gl_FragColor *= much; }`;

// a few lines more in a shader of the scenery: where the land has moved it has gone along, and what stood on the flat has gone under (the way stillclaw-pan.js does it)
const PUT = 'gl_Position = projectionMatrix * mvPosition;', MOVED = `if (uReach > 0.0) { vec3 isAt = cameraPosition + mvPosition.xyz * mat3(viewMatrix); vec2 moved = texture2D(uTide, isAt.xz * ${f(1 / (2 * HALF))} + 0.5).rg; float gone_ = smoothstep(0.0, uSpan, uReach - length(isAt.xz)); mvPosition.xyz += mat3(viewMatrix)[1] * (moved.r * gone_ - moved.g * 1.3 * gone_ * gone_); } ${PUT}`;
const STAYS = /^(jungle ground|coast (sky|sea|ocean|edge|well.*|far|fish|rays|grains|Loosed)|black teeth|runners|the Farbell.*)$/;      // (what is drawn as ever)
const HIDES = /^(coast (sea|far|fish|rays|grains|Loosed)|marks on the sand|ghost crabs|runners|hatchlings|the long wave|the slip.*)$/;      // (and what there is nothing of while the sea is out)
const see = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, _d = new THREE.Vector3();

export class Tide {
  constructor(coast) {
    this.coast = coast; const { land, root, uniforms: U } = coast, { m, sun, tops, shelf } = land, c = (n, d) => ({ value: lit(n, d) }), four = (n, d) => ({ value: new THREE.Vector4(...LOOK.nums(n, d)) });
    this.y = 0; this.long = LOOK.num('farbell-tide', 3); this.on = this.there = this.solid = false; this.t = this.near = this.home = 0; this.reach = 0; this.toDawn = { x: sun.x, z: sun.z }; this.dawnYaw = atan2(sun.x, sun.z); this.walks = 4; this.hidden = [];
    this.m = m; this.landSide = m[0] > 0.5 ? 0 : m[0] < -0.5 ? 1 : m[1] > 0.5 ? 2 : 3;
    // the land: how much of the way each square goes to the level. All of it in the middle; out to the edge on the sea's three sides; not the high grounds, nor the land's side
    const [mx, mz] = this.m, corners = [...tops, shelf]; this.was = Float32Array.from(land.H); this.drawn = Float32Array.from(U.uDrawn.value.image.data); this.level = new Float32Array(N * N); this.r = new Float32Array(N * N); const moves = new Uint16Array(N * N * 2), half = THREE.DataUtils.toHalfFloat;
    for (let k = 0; k < N * N; k++) { const x = mid(k % N), z = mid(k / N | 0), r = this.r[k] = hypot(x, z), off = min(...corners.map((t) => t.out(x, z))), k_ = max(1 - smooth(LEVEL, LAND, r), smooth(0.08, 0.6, off) * smooth(1.3, 0.3, x * mx + z * mz)); this.level[k] = k_; moves[k * 2] = half((this.y - this.was[k]) * k_); moves[k * 2 + 1] = half(smooth(0.45, 0.85, k_)); }
    const map = new THREE.DataTexture(moves, N, N, THREE.RGFormat, THREE.HalfFloatType); map.minFilter = map.magFilter = THREE.LinearFilter; map.unpackAlignment = 2; map.needsUpdate = true;
    this.tiles = root.children.filter((o) => o.name === 'jungle ground').map((o) => { const p = o.geometry.attributes.position, sq = (v) => Math.round((v + HALF) / CELL - 0.5); return { g: o.geometry, y: Float32Array.from(p.array), n: Float32Array.from(o.geometry.attributes.normal.array), at: Int32Array.from({ length: p.count }, (_, v) => sq(p.getZ(v)) * N + sq(p.getX(v))) }; });
    // --- what is drawn
    this.mirror = { uStill: { value: 1 }, uSlide: { value: new THREE.Vector2() }, uDraw: { value: 0 }, uGather: { value: 0 }, uWell: U.uWell };
    const own = this.u = { ...U, ...this.mirror, uReach: { value: 0 }, uSpan: { value: SPAN }, uTide: { value: map }, uFloor: { value: this.y }, uSlid: { value: new THREE.Vector2() }, uDrew: { value: 0 }, uNear: { value: new THREE.Vector4() }, uTall: { value: new THREE.Vector4() }, uDark: { value: new THREE.Vector4() }, uLandWay: { value: new THREE.Vector2(mx, mz) },
      uWallLook: four('farbell-wall-look', [1.95, 7, 0.9, 0.55]), uFloorLook: four('farbell-floor-look', [0.75, 0.52, 1, 1]), uLightK: { value: LOOK.num('farbell-lights', 0.8) } };
    const S = standingUniforms(coast); S.uAt.value.y = this.y; const held = { uFoam: U.uFoam }; for (const k of ['uAt', 'uBell', 'uLean', 'uEyes', 'uFace', 'uFeet', 'uHot', 'uHeart', 'uTintA', 'uTintB']) held[k] = S[k];
    this.holder = new THREE.Group(); this.holder.name = 'the Farbell\'s tide'; this.holder.visible = false; root.add(this.holder);
    const put = (name, g, order, vertexShader, fragmentShader, more, extra) => { const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, vertexShader, fragmentShader, uniforms: { ...own, ...extra }, ...more })); o.name = name; o.renderOrder = order; o.frustumCulled = false; o.userData.noCollide = o.userData.noCameraFade = true; this.holder.add(o); return o; };
    const grid = (across, down, at) => { const v = [], ix = []; for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) { v.push(...at(i / across, j / down)); if (i && j) { const k = j * (across + 1) + i, o = k - across - 1; ix.push(o - 1, k - 1, o, o, k - 1, k); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); return g; };
    this.floor = put('the Farbell\'s floor', new THREE.CircleGeometry(WIDE, 48).rotateX(-PI / 2), -2, FLOOR_V, FLOOR_F, {}, held);
    this.walls = put('the Farbell\'s walls', grid(192, 15, (u, v) => [(u - 0.5) * TAU, v * 15 <= 12 ? v * 15 / 12 : 1 + (v * 15 - 12) ** 1.6, 0]), -1.9, WALL_V, WALL_F, { side: THREE.DoubleSide });
    const lie = this.lay(), many = (g) => { const i = new THREE.InstancedBufferGeometry().copy(g); i.setAttribute('aOwn', new THREE.InstancedBufferAttribute(lie, 4)); i.instanceCount = lie.length / 4; return i; };
    this.gleams = put('the Farbell\'s gleams', many(new THREE.PlaneGeometry(1, 1)), -0.6, GLEAM_V, GLEAM_F, { ...see, side: THREE.DoubleSide }); this.lights = put('the Farbell\'s drowned', many(drowned()), -0.5, LIGHT_V, LIGHT_F, { ...see, side: THREE.DoubleSide });
    this.runs = put('the Farbell\'s runoff', new THREE.PlaneGeometry(1, 1, 20, 34), -0.4, RUNS_V, RUNS_F, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, { uRuns: { value: new THREE.Vector3() }, uRunsTo: { value: new THREE.Vector3(0, 1, 0) } });
    this.from = this.farthest(); this.dress(); this.soldier = new Soldier(this.coast); this.swims = { speed: 0, walkSpeed: 0.6, grounded: false, vy: 0, swim: 0, vel: new THREE.Vector3() };
  }

  // the light that gets up: as far out toward the dawn as there is open floor all the way in from
  farthest() {
    const { x, z } = this.toDawn, a0 = atan2(x, z); let best = { x: x * 2.4, z: z * 2.4 }, top = -1;
    for (let i = -12; i <= 12; i++) { const a = a0 + i * 0.06, X = sin(a), Z = cos(a); let r = 1; for (; r < 4.2 && this.open(X * r, Z * r) && this.open(X * r + Z * 0.12, Z * r - X * 0.12) && this.open(X * r - Z * 0.12, Z * r + X * 0.12); r += 0.05); const s = r - abs(i) * 0.09; if (s > top) { top = s; best = { x: X * (r - 0.15), z: Z * (r - 0.15) }; } }
    return best;
  }
  open(x, z) { return max(abs(x), abs(z)) < HALF - 0.1 && this.level[floor((z + HALF) / CELL) * N + floor((x + HALF) / CELL)] > 0.97 && !this.coast.land.teeth.some((t) => hypot(t.x - x, t.z - z) < t.r * 1.8); }
  // where the lights lie: beyond the arena, on the bare floor, most of them near, fewer and fewer further out, never two together
  lay() {
    const random = rng(this.coast.seed * 53 + 17), out = [], { m } = this, clear = (x, z) => (max(abs(x), abs(z)) > HALF - 0.1 ? x * m[0] + z * m[1] < 1.5 : this.open(x, z));
    const clumps = noise(rng(this.coast.seed + 71)); for (let t = 0; t < 30000 && out.length < MANY * 4; t++) { const a = random() * TAU, r = 2.25 + 4.6 * random() ** 1.5, x = cos(a) * r, z = sin(a) * r; let near = 9; for (let i = 0; i < out.length; i += 4) near = min(near, hypot(out[i] - x, out[i + 1] - z)); if (near < 0.08 + 0.25 * random() || clumps(x / 0.7, z / 0.7) < 0.5 * random() - 0.2 || !clear(x, z) || !clear(x * (1 + 0.5 / r), z * (1 + 0.5 / r))) continue; out.push(x, z, random() * TAU, random()); }      // (and none in a row along the foot of the land)
    return new Float32Array(out);
  }

  // the stage's Boss (coast.js)
  block() {
    const { y } = this, ph = IS_TOUCH ? '-phone' : '', look = (n, d) => LOOK.num('farbell-camera-' + n, d), { x, z } = this.toDawn;
    return {
      name: 'The Farbell', kind: 'farbell', brain: Farbell, line: 'It was the first to be sent.', lineLost: 'It counted you.', lineWon: 'One of you got past it.', falls: 'The Farbell lets them go.', track: 'music-farbell', coast: this.coast, tide: this,
      arenaMin: [-ARENA, y, -ARENA], arenaMax: [ARENA, y + 2.5, ARENA], walls: [], playerStart: [-x * START, y + 0.01, -z * START], look: [x * 5, z * 5],
      view: { distance: look('distance' + ph, 1.5), pitch: look('tilt', 0.13), ahead: look('ahead', 1.2), wide: look('wide', 10), rise: look('rise', 0.5), blur: look('blur', 0.25), over: true },
      silent: true, pullSecs: this.long + 0.1, pull: (P, t, dt, player) => this.carry(P, t, dt, player), carried: () => this.there,
      leave: () => this.sleep(),
      enter: () => { if (!this.on) this.begin(_d.set(-x * START, y, -z * START)); this.at(this.long + 1); this.there = false; },
    };
  }

  // --- the night's last seconds: the sea goes, and the sound with it
  tick(run) {
    this.run = run; if (run.phase !== 'explore') return; if (this.on) this.sleep(); const left = run.duration - run.t, was = this.near; this.near = left < LAST ? clamp(1 - left / LAST) : 0; if (!this.near) { if (was) this.sleep(); return; }
    if (!was) { this.hold(true); const P = run.player.position; bus.emit('coast_sound', { kind: 'sea-draws-off', pos: { x: P.x + this.toDawn.x, y: 0.03, z: P.z + this.toDawn.z }, size: 1 }); }
    this.draws(this.near); this.leave();
  }
  // is there nothing to be heard? (run.js hushed)
  get hush() { return this.near > 0.45; }
  // (its hazards are held back, and let go again afterward if they were free)
  hold(on) { const H = this.coast.hazards; if (on && !this.held) { this.held = true; this.free = !H.held; H.hold(true); } else if (!on && this.held) { this.held = false; if (this.free) H.hold(false); } }
  // how far the sea has drawn off and the waves with it (coast-swell.js has it for the long wave: this is the first half of one, that does not come)
  draws(k) { this.coast.swell.uniforms.uLong.value.set(k > 0 ? mix(-9, -1.6, min(1, k * 1.35)) : -1e3, k > 0 ? 1 : 0); }
  // whoever lives here goes: the birds up and out over the sea for good, the crabs down their holes
  leave() {
    const W = this.coast.parts.find((p) => p.runners); if (!W) return; const J = this.run.player.position, { x, z } = this.toDawn;
    for (const F of W.runners.flocks) if (!F.left) { if (F.mode !== 'air') W.runners.lift(F, J); if (F.mode === 'air' && !F.down) { F.left = true; const side = F.x * -z + F.z * x > 0 ? 1 : -1; F.air.way = [[F.air.x - z * side * 1.2 + x, F.air.z + x * side * 1.2 + z], [x * 60 - z * side * 40, z * 60 + x * side * 40]]; } }
    for (const c of W.crabs.all) if (c.mode !== 'bolt') W.crabs.scare(c, c.x + this.toDawn.x * 0.3, c.z + this.toDawn.z * 0.3);
  }

  // --- the night's end
  begin(P, player) { this.on = true; this.t = this.home = 0; this.there = this.solid = false; this.hold(true); this.near = 1; this.draws(1); this.empty(true); this.holder.visible = true; this.mirror.uStill.value = 0; this.mirror.uSlide.value.set(0, 0); this.mirror.uDraw.value = 0; this.mirror.uGather.value = 0; this.mirror.uWell.value = 1; for (const k of ['uNear', 'uDark', 'uTall']) this.u[k].value.set(0, 0, 0, 0); this.order(true); this.runs.visible = false; this.way = player ? this.lead(P, player) : null; }
  // everything but the jelly, t seconds in
  at(t) {
    this.t = t; const { long } = this, up = smooth(0.9, long + 0.5, t); this.spread(t >= long + 0.9 ? DONE + SPAN : max(0, (t - GOES) / PACE)); for (let i = 0; i < 4; i++) this.wall(i, 0, i === this.landSide ? 0 : up, 0); this.mirror.uStill.value = smooth(0.8, long, t); if (t >= long && !this.solid) { this.solid = true; this.settle(); }
  }
  // how far out the flat has come (m): the land, the floor and all that stood there go by it
  spread(reach, span = SPAN) {
    if (reach === this.reach) return; this.reach = reach; this.u.uSpan.value = span; this.u.uReach.value = reach; const { land, uniforms: U } = this.coast, { H } = land, { was, drawn, level, r } = this, pic = hills.map.image.data, D = U.uDrawn.value.image.data, half = THREE.DataUtils.toHalfFloat;
    for (let k = 0; k < N * N; k++) { const l = level[k]; if (!l) continue; const g = l * smooth(0, span, reach - r[k]), h = was[k] + (this.y - was[k]) * g; if (h === H[k]) continue; H[k] = h; pic[k * 2] = half(h); D[k] = drawn[k] + (this.y - drawn[k]) * g; } hills.map.needsUpdate = U.uDrawn.value.needsUpdate = true;
  }
  // it lies still, and is stood on
  settle() { const { H } = this.coast.land; for (const { g, at } of this.tiles) { const { position: p, normal: n } = g.attributes; for (let v = 0; v < at.length; v++) { const q = at[v], i = q % N, x = H[q - (i > 0)] - H[q + (i < N - 1)], z = H[max(i, q - N)] - H[min(N * N - N + i, q + N)], l = hypot(x, 2 * CELL, z); p.setY(v, H[q]); n.setXYZ(v, x / l, 2 * CELL / l, z / l); } this.stood(g); } }
  stood(g) { g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); g.boundsTree?.refit(); }
  // what stopped the jelly and carried the bugs there: gone, or back
  empty(on) {
    const { solids, crawl: C } = this.coast; if (!!this.bare === on) return; if (!on) { for (const [g, p] of this.gone) { g.setAttribute('position', p); g.computeBoundingBox(); g.computeBoundingSphere(); g.boundsTree?.refit(); } C.over.set(this.bare); this.bare = null; return; }
    const flat = (x, z) => max(abs(x), abs(z)) < HALF && this.level[floor((z + HALF) / CELL) * N + floor((x + HALF) / CELL)] > 0.45; this.gone = [];
    for (const m of solids) { if (m.name === 'coast edge') continue; const g = m.geometry, p = g.attributes.position; let own = null; for (let v = 0; v < p.count; v++) if (flat(p.getX(v), p.getZ(v))) (own ||= p.clone()).setY(v, -60 - 0.001 * (v % 7)); if (!own) continue; this.gone.push([g, p]); g.setAttribute('position', own); g.computeBoundingBox(); g.computeBoundingSphere(); g.boundsTree?.refit(); }      // (its own corners: what is drawn shares them)
    this.bare = C.over.slice(); const step = 2 * C.half / (C.n - 1); for (let j = 0; j < C.n; j++) for (let i = 0; i < C.n; i++) if (flat(i * step - C.half, j * step - C.half)) C.over[j * C.n + i] = 0;
  }
  // (the ocean is drawn after the floor while that lies over it: what can't be seen of it costs nothing)
  order(on) { this.coast.sea.ocean.renderOrder = on ? -1.8 : -3; this.coast.uniforms.uWellUp.value = on ? this.y + 0.0006 : -0.004; }
  dress() {
    const done = new Set(), u = this.u; this.dressed = [];
    this.coast.root.traverse((o) => { const m = o.material; if (!m?.vertexShader?.includes(PUT) || done.has(m) || STAYS.test(o.name)) return; done.add(m); for (const k of ['uReach', 'uSpan', 'uTide']) m.uniforms[k] = u[k]; if (!m.vertexShader.includes('uniform sampler2D uTide;')) m.vertexShader = `uniform sampler2D uTide; uniform float uReach, uSpan;\n${m.vertexShader}`; m.vertexShader = m.vertexShader.replace(PUT, () => MOVED); this.dressed.push(o.name); });
    { const m = this.coast.sea.mesh.material, UP = 'position.y + 0.0016'; if (!m.vertexShader.includes(UP)) throw new Error('farbell-tide: the near sea lies on the land some other way now'); for (const k of ['uReach', 'uSpan', 'uTide']) m.uniforms[k] = u[k]; m.vertexShader = m.vertexShader.replace('void main() {', 'uniform sampler2D uTide; uniform float uReach, uSpan;\nvoid main() {').replace(UP, `${UP} + (uReach > 0.0 ? texture2D(uTide, position.xz * ${f(1 / (2 * HALF))} + 0.5).r * smoothstep(0.0, uSpan, uReach - length(position.xz)) : 0.0)`); }      // (the near sea knows how high the land under it was)
  }

  // --- the ride: P (player.position) is moved along with the last of the water; what it returns is how the jelly holds itself (character.js update)
  carry(P, t, dt, player) {
    if (!this.on || t < this.t) this.begin(P, player); if (t <= dt * 1.5) { juice.shake(0.12); this.coast.weave.pulse(P.x, P.z, 1); } this.at(t); this.soldier.update(dt); const { way: W, swims, long, coast: { land, ripples } } = this, from = 0.15, to = long - 0.1, T = to - from, u = clamp((t - from) / T), q = u * u * (3 - 2 * u) * (W.x.length - 1), i = min(W.x.length - 2, q | 0), g = q - i, v = W.long * 6 * u * (1 - u) / T, dx = W.x[i + 1] - W.x[i], dz = W.z[i + 1] - W.z[i], l = hypot(dx, dz) || 1, y0 = P.y, k = min(1, W.long / 0.6), free = k * sin(PI * u) ** 0.6 || 0;
    P.x = mix(W.x[i], W.x[i + 1], g); P.z = mix(W.z[i], W.z[i + 1], g); const least = max(land.at(P.x, P.z), W.y[i] > -1 && W.y[i + 1] > -1 ? mix(W.y[i], W.y[i + 1], g) : -9) + 0.004; this.py += least > this.py ? (least - this.py) * (1 - Math.exp(-dt * 26)) : max((least - this.py) * (1 - Math.exp(-dt * 9)), -2.2 * dt); P.y = this.py = max(this.py, least);
    player.facing = turn(turn(W.face, atan2(dx, dz) + 0.25 * free * sin(t * 4.1 + W.odd), k * smooth(from - 0.1, from + 0.5, t)), atan2(this.toDawn.x * 5 - P.x, this.toDawn.z * 5 - P.z), smooth(0.55, 0.95, u)); player.spin = 0.35 * free * sin(t * 5.2 + W.odd); if (v > 0.2) ripples.push(P.x - dx / l * 0.05, P.z - dz / l * 0.05, 0.05, min(12, v * 9) * dt);
    { const { uRuns, uRunsTo } = this.runs.material.uniforms, e = uRunsTo.value, c = 1 - Math.exp(-dt * (t <= dt * 1.5 ? 1e3 : 7)), a = turn(atan2(e.x, e.y), atan2(dx, dz), c); e.set(sin(a), cos(a), q / (W.x.length - 1) * W.long); uRuns.value.set(P.x, P.z, smooth(0.05, 0.4, t) * smooth(0.97, 0.75, u) * min(1, W.long / 0.8)); this.runs.visible = uRuns.value.z > 0; }
    swims.speed = v; swims.vel.set(dx / l * v, dt > 0 ? (P.y - y0) / dt : 0, dz / l * v); swims.vy = max(-1, min(1, swims.vel.y)); swims.swim = (t * 0.7) % 1; this.there = u >= 1; return swims;
  }
  // which squares have something standing in them that a jelly going by would touch, and from each the next on the way to where it comes to rest
  ways() {
    const { land, solids } = this.coast, hard = this.hard = new Uint8Array(W * W), p = [0, 1, 2].map(() => new THREE.Vector3()), gone = new Map(this.gone || []);
    for (const m of solids) {
      if (m.name === 'coast edge') continue; const g = m.geometry, A = gone.get(g) || g.attributes.position, I = g.index, count = I ? I.count : A.count;
      for (let t = 0; t < count; t += 3) { for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(A, I ? I.getX(t + k) : t + k); const [a, b, c] = p, n = min(14, ceil(max(hypot(a.x - b.x, a.z - b.z), hypot(a.x - c.x, a.z - c.z), hypot(b.x - c.x, b.z - c.z)) / 0.05)); for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const u = n ? i / n : 0, v = n ? j / n : 0, w = 1 - u - v, x = a.x * w + b.x * u + c.x * v, z = a.z * w + b.z * u + c.z * v, up = a.y * w + b.y * u + c.y * v - land.at(x, z); if (up > 0.02 && up < 0.13 && max(abs(x), abs(z)) < PLAY) hard[square(x, z)] = 1; } }
    }
    const far = new Float32Array(W * W).fill(1e9), next = this.next = new Int32Array(W * W).fill(-1), H = Float32Array.from({ length: W * W }, (_, k) => land.at(on(k % W), on(k / W | 0))), cost = Float32Array.from(hard, (h, k) => { if (h) return 14; const i = k % W, j = k / W | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (i + a >= 0 && j + b >= 0 && i + a < W && j + b < W && hard[k + b * W + a]) return 8; return 1; }); far[square(-this.toDawn.x * START, -this.toDawn.z * START)] = 0;
    for (let go = 0, more = true; more && go < 60; go++) { more = false; for (let q = 0; q < W * W; q++) { const k = go % 2 ? W * W - 1 - q : q, i = k % W, j = k / W | 0; if (!far[k]) continue; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if ((!a && !b) || i + a < 0 || j + b < 0 || i + a >= W || j + b >= W) continue; const o = k + b * W + a, up = H[o] - H[k], d = far[o] + SQ * hypot(a, b) * (cost[k] + cost[o]) / 2 + (up > 0 ? 5 * up : 0); if (d < far[k] - 1e-5) { far[k] = d; next[k] = o; more = true; } } } }
  }
  // those squares: where, and how near its middle the jelly may come
  stands() { const out = []; for (let k = 0; k < W * W; k++) if (this.hard[k]) out.push({ x: on(k % W), z: on(k / W | 0), r: 0.105 }); return out; }
  // the way from P: along those squares, its corners worn off. On the flat already, it is only let drift a hand's breadth
  lead(P, player) {
    this.ways(); const { next, hard } = this, { land } = this.coast, X = [P.x], Z = [P.z], sx = -this.toDawn.x * START, sz = -this.toDawn.z * START, r0 = hypot(P.x, P.z), near = r0 < ARENA - 0.12;
    if (near) { const l = max(1e-3, hypot(sx - P.x, sz - P.z)), d = min(0.12, l); X.push(P.x + (sx - P.x) / l * d + 1e-3); Z.push(P.z + (sz - P.z) / l * d); } else { for (let k = square(P.x, P.z); next[k] >= 0 && X.length < 600;) { k = next[k]; X.push(on(k % W)); Z.push(on(k / W | 0)); } X[X.length - 1] = sx; Z[Z.length - 1] = sz; }
    const { x, z } = even(X, Z, X.length), M = x.length, stands = []; if (!near) for (let k = 0; k < W * W; k++) if (hard[k]) { const u = on(k % W), v = on(k / W | 0); if (hypot(u - P.x, v - P.z) > 0.12) stands.push(u, v); }
    if (!near) for (let go = 0; go < 90; go++) { for (let i = 1; i < M - 1; i++) { x[i] += ((x[i - 1] + x[i + 1]) / 2 - x[i]) * 0.8; z[i] += ((z[i - 1] + z[i + 1]) / 2 - z[i]) * 0.8; } if (go % 10 === 9) for (let again = 0; again < 6; again++) for (let i = 4; i < M - 1; i++) { let a = 0, b = 0; for (let o = 0; o < stands.length; o += 2) { const u = x[i] - stands[o], v = z[i] - stands[o + 1], d = hypot(u, v), k = d < 0.105 ? (0.105 - d) / (d || 1) : 0; a += u * k; b += v * k; } x[i] += a * 0.6; z[i] += b * 0.6; } }      // (pushed from all sides at once: it keeps to the middle of a gap)
    const w = even(x, z, M), y = w.y = new Float32Array(M), step = w.long / (M - 1); w.long = max(w.long, 1e-3); w.face = player.facing; w.odd = (P.x * 7.3 + P.z * 3.1) % TAU;
    for (let i = 0; i < M; i++) { const u = w.x[i], v = w.z[i], e = 0.04; y[i] = hypot(u, v) < LEVEL ? -9 : max(land.at(u, v), land.at(u + e, v), land.at(u - e, v), land.at(u, v + e), land.at(u, v - e)) + 0.006; } for (let i = 1; i < M; i++) y[i] = max(y[i], y[i - 1] - 0.75 * step); for (let i = M - 2; i >= 0; i--) y[i] = max(y[i], y[i + 1] - 1.1 * step);
    this.py = P.y; player.velocity.set(0, 0, 0); player.flight = null; player.peakY = P.y; return w;
  }

  // one of the walls: how near (0: where it stands, 1: over the middle; a little more and it has gone by), how tall (times its height at rest), how dark
  wall(i, near, tall = 1, dark = 0) { this.u.uNear.value.setComponent(i, near); this.u.uTall.value.setComponent(i, tall); this.u.uDark.value.setComponent(i, dark); }
  // a light gets up from among the others and walks in from the dawn, t s in (0..`walks`), to half a metre beyond the Well. Its likeness is its own size: what it has become shows only when it is hurt (farbell.js `under`). True once it has come
  walkIn(t) {
    const S = this.soldier, { x, z } = this.toDawn, P = this.run?.player.position, go = smooth(0.7, 3.9, t), stop = P ? max(0.88, min(1.7, P.x * x + P.z * z + 1.15)) : 0.88, side = 0.16 * sin(go * 5) * (1 - go), X = mix(this.from.x, x * stop, go), Z = mix(this.from.z, z * stop, go); if (!S.holder.visible) S.awake(); S.stand?.();
    S.at.set(X - z * side, this.y, Z + x * side); S.face = P ? atan2(P.x - S.at.x, P.z - S.at.z) : atan2(-x, -z); S.air = 0; S.want.low = 1 - smooth(0, 0.8, t); S.want.lean = 0.25 * smooth(0.7, 1.2, t) * smooth(3.9, 3.3, t); S.want.dim = 1 - smooth(0, 0.7, t); S.want.look = P || null;
    S.likeness.show = smooth(0.5, 1.6, t); S.likeness.size = 1; return t >= this.walks;
  }

  // --- the end, 0..1: the sea comes home, quietly. The jelly stands where it is, on what is left of the film
  back(k) { this.home = k; const a = smooth(0, 0.65, k), near = this.u.uNear.value; for (let i = 0; i < 4; i++) this.wall(i, near.getComponent(i) * (1 - k), i === this.landSide ? 0 : 1 - a, 0); const span = mix(SPAN, 0.55, smooth(0, 0.3, k)); this.spread(mix(DONE + SPAN, ARENA + 0.05 + span, smooth(0.1, 0.95, k) ** 0.6), span); this.coast.swell.uniforms.uLong.value.set(-1.6, 1 - smooth(0.25, 1, k)); if (k >= 1) this.settle(); }

  update(dt) {
    if (!this.on) return; const { uSlide, uSlid, uDraw, uDrew } = this.u; uSlid.value.addScaledVector(uSlide.value, dt); uDrew.value += uDraw.value * dt; const out = this.reach > 5 + SPAN;
    if (out) for (const o of this.coast.root.children) if (o.visible && HIDES.test(o.name)) { o.visible = false; this.hidden.push(o); } if (!out && this.hidden.length) this.shown();
  }
  shown() { for (const o of this.hidden) o.visible = true; this.hidden.length = 0; }
  // a new night: all of it as it was
  sleep() {
    if (this.near) { this.near = 0; this.draws(0); } this.hold(false); const W = this.coast.parts.find((p) => p.runners); if (W) for (const F of W.runners.flocks) F.left = false; if (!this.on) return; this.on = this.there = this.solid = false; this.t = this.home = 0; this.shown(); this.empty(false); this.spread(0);
    const { land, uniforms: U } = this.coast, half = THREE.DataUtils.toHalfFloat, pic = hills.map.image.data; land.H.set(this.was); U.uDrawn.value.image.data.set(this.drawn); for (let k = 0; k < N * N; k++) pic[k * 2] = half(land.H[k]); hills.map.needsUpdate = U.uDrawn.value.needsUpdate = true;
    for (const T of this.tiles) { T.g.attributes.position.array.set(T.y); T.g.attributes.normal.array.set(T.n); this.stood(T.g); } this.order(false); this.holder.visible = false; this.soldier.sleep(); this.mirror.uWell.value = 1;
  }
  // its shaders are built with the rest, at loading (main.js warmBoss)
  warm() { this.holder.visible = this.runs.visible = true; } cool() { if (!this.on) this.holder.visible = false; }
}
const W = 72, SQ = 2 * PLAY / W, on = (i) => (i + 0.5) * SQ - PLAY, square = (x, z) => max(0, min(W - 1, floor((z + PLAY) / SQ))) * W + max(0, min(W - 1, floor((x + PLAY) / SQ)));

// one of the drowned, as it lies: a slumped bell (z below 0) and five strands behind it, in sizes of its own
function drowned() {
  const at = [], nor = [], ix = [], rows = 6, cols = 14, v = new THREE.Vector3(); for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const p = j / rows * 1.75, a = i / cols * TAU, r = sin(p) * (1 + 0.1 * sin(a * 3 + 1)); v.set(cos(a) * r * 1.05, sin(a) * r * 0.62 + 0.52, -cos(p) * 1.1 - 0.2); at.push(v.x, max(0.02, v.y), v.z); v.set(cos(a) * sin(p), sin(a) * sin(p) * 1.4, -cos(p)).normalize(); nor.push(v.x, v.y, v.z); if (i && j) { const k = j * (cols + 1) + i, o = k - cols - 1; ix.push(o - 1, o, k - 1, k - 1, o, k); } }
  for (let s = 0; s < 5; s++) { const x = (s - 2) * 0.36, long = 2.2 + 0.9 * sin(s * 2.3 + 1), n = at.length / 3; for (let k = 0; k <= 4; k++) { const q = k / 4, w = 0.09 * (1 - 0.7 * q), c = x * (1 + 0.5 * q) + 0.22 * sin(q * 4 + s * 1.7); at.push(c - w, 0.03 + 0.2 * (1 - q) ** 3, 0.03 + long * q, c + w, 0.03 + 0.2 * (1 - q) ** 3, 0.03 + long * q); nor.push(0, 1, 0, 0, 1, 0); if (k) ix.push(n + k * 2 - 2, n + k * 2, n + k * 2 - 1, n + k * 2 - 1, n + k * 2, n + k * 2 + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); return g;
}

