// The Saltwright's body: the Paleshore's mason (its fight is src/saltwright.js, its numbers content/elites.kdl).
//
// A smasher mantis shrimp about 48 cm from its feelers' stems to its tail: ink-dark plates with rust along their edges and salt grown over them, two eyes
// on stalks that never look the same way, and two hammers of bone folded under its chin. Three draws:
//   body     every hard and soft part of it, modelled and painted once (saltwright-sculpt.js) and bent by 45 bones in the vertex shader; 52,600 triangles
//            up close, fewer the smaller it is on the screen (`coarse`): on a phone 26,000 or 13,000 in its fight, 7,000 from across the shore
//   feelers  six long whips, each a curve through four points the shader is given
//   shade    the dark under it, laid on the ground
// Nothing is allocated per frame. `pose` (REST) is what it is doing at one moment, `feet` where its six feet are put and `hits` where its hammers land
// (by its fight). Its back is a chain of rings laid along the ground behind its chest; each ring reads the pose of a moment ago, so its tail trails by itself.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { LOOK } from './look.js';
import { MARK, markUniforms } from './shore-mark.js';
import { ARM, BONES, EYE, FAN, FEELERS, HEAD, JOINTS, KIND, LEG, PADDLE, RINGS, SHIELD, SMALL, SPOT, TAIL, crust, sculpt } from './saltwright-sculpt.js';

const TAU = Math.PI * 2, { sin, cos, exp, sqrt, abs, min, max, floor, PI, atan2, asin, hypot } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const hash = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };

// One moment of it. Lengths in metres from its spot, angles in radians.
export const REST = {
  x: 0, z: 0, yaw: 0, y: 0.045, pitch: 0, roll: 0, squash: 0, shake: 0,   // its chest: where, which way, how far its underside is off the ground, nose up, left side up, pressed flat, a shudder
  rear: 0.35, bend: 0, curl: 0, fan: 0.35,                             // its front third raised; its back curled aside (+ its tail to its left); its tail tucked under (- thrown up); its tail fan spread
  twist: 0, arch: 0, long: 0, sway: 0,                                 // its front turned on its hips (+ to its left); its back humped (- hollow, its tail up), a wave that runs down it; its body drawn out (- bunched up); its back swung aside by its steps
  hoist: 0, brace: 0, surge: 0, gather: 0,                             // behind a blow, at once: its tail thrown up over it; its fan flung open; its rings bunched and humped, and where: at its tail (0) to its shoulders (1)
  hyaw: 0, hp: 0, htilt: 0, perk: 0,                                   // its head: turned, nodding, cocked; its eyes and paddles stood up and out (- tucked in)
  cl: 0, cr: 0, wide: 0,                                               // each big arm: -1 drawn back, 0 folded, 1 its hammer on `hits`; both thrown wide to show the eyes painted on them
  fuss: 0.2, scan: 0.6, feel: 0.3, hot: 0,                             // small arms busy; its eyes wandering (0 both on `look`); its feelers reaching; its hammers glowing
};
export const STANDING = REST.y, FRONT = 0.17, REACH = 0.3;
export const STANCE = [[0.118, 0.066], [-0.118, 0.066], [0.130, 0.008], [-0.130, 0.008], [0.118, -0.054], [-0.118, -0.054]];   // where each foot stands, [aside, ahead] of its middle: front, middle, back pairs

// ------------------------------------------------------------------ shaders
const N3 = BONES.count * 3;
const VARY = 'varying vec3 vN, vV, vL, vP, vA; varying vec4 vFx, vSick, vWell; varying vec2 vUv2; varying float vHaze, vMoon, vOwn;';
const LIGHT = `vec4 w = texture2D(uWeave, onMap(at.xz)), g = texture2D(uGlowMap, onMap(at.xz));
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - at; float d2 = dot(j, j);
  vL = uJellyColor * uJellyLight * 1.5 / (d2 + 0.006) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d2 + 1e-6), n))) + (g.rgb * 1.6 + uPulse * w.r * 1.2) * exp(-max(0.0, at.y - uGround) * 7.0);
  vL /= 1.0 + 1.1 * max(vL.g, max(vL.r, vL.b)); vL = mix(vL, vec3(dot(vL, vec3(0.3, 0.5, 0.2))), 0.35);      // (up close its light doesn't wash the bone out, or turn it all green)
  vMoon = 0.45 + 0.55 * canopy(at.xz); vN = n; vV = cameraPosition - at;
  vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);`;
const BODYV = `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aFx, aSick, aWell; attribute vec3 aBone; attribute vec2 aUv; uniform float uGround, uSalt, uSwim; uniform vec4 uBones[${N3}];
${VARY}
void main() {
  int a = int(aBone.x + 0.5) * 3, b = int(aBone.y + 0.5) * 3; float k = aBone.z, kind = aFx.z;
  vec4 r0 = mix(uBones[a], uBones[b], k), r1 = mix(uBones[a + 1], uBones[b + 1], k), r2 = mix(uBones[a + 2], uBones[b + 2], k), p = vec4(position, 1.0);
  // the leaves it swims with beat one after another, from the back
  if (abs(kind - ${KIND.swim}.0) < 0.1) { float low = max(0.0, -0.018 - p.y); p.z += low * uSwim * sin(uT * 7.0 - aFx.w); p.y += low * 0.25 * uSwim * cos(uT * 7.0 - aFx.w); }
  vec3 at = vec3(dot(r0, p), dot(r1, p), dot(r2, p)), n = normalize(vec3(dot(r0.xyz, normal), dot(r1.xyz, normal), dot(r2.xyz, normal)));
  // a grain of salt breaks off its back once less salt is left than it needs: it flies out and drops
  if (abs(kind - ${KIND.grain}.0) < 0.1) { float off = max(0.0, aFx.w - uSalt) * 7.0, t = fract(aFx.w * 91.7) * 6.2832; at += (vec3(cos(t), 0.0, sin(t)) * 0.12 + vec3(0.0, 0.16 - 0.30 * off, 0.0)) * off; if (off > 1.0) at = vec3(dot(r0, vec4(0.0, 0.0, position.z, 1.0)), dot(r1, vec4(0.0, 0.0, position.z, 1.0)), dot(r2, vec4(0.0, 0.0, position.z, 1.0))); }
  vA = vec3(r0.y, r1.y, r2.y); vP = position; vFx = aFx; vUv2 = aUv; vOwn = floor(max(0.0, aBone.x - ${BONES.arm(0, 0) - 1}.5) * 0.5) * 1.7; vSick = vec4(aSick.rgb * aSick.rgb, aSick.a); vWell = vec4(aWell.rgb * aWell.rgb, aWell.a);
  ${LIGHT}
  #include <logdepthbuf_vertex>
}`;
// a feeler: position is [how far along it, round it, which one]
const FEELERV = `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uGround; uniform vec3 uFeel[24], uRust, uOrange;
${VARY}
void main() {
  float u = position.x, v = 1.0 - u; int o = int(position.z + 0.5) * 4;
  vec3 A = uFeel[o], B = uFeel[o + 1], C = uFeel[o + 2], D = uFeel[o + 3], c = A * v * v * v + B * 3.0 * v * v * u + C * 3.0 * v * u * u + D * u * u * u;
  vec3 z = normalize((B - A) * v * v + (C - B) * 2.0 * v * u + (D - C) * u * u + 1e-6), x = normalize(cross(z, vec3(0.13, 0.31, 0.94))), y = cross(z, x), n = x * cos(position.y) + y * sin(position.y);
  float knot = fract(u * 26.0);
  vec3 at = c + n * (0.0017 * (1.0 - u) + 0.0005) * (0.84 + 0.3 * smoothstep(0.0, 0.75, knot) * smoothstep(1.0, 0.88, knot));
  vA = z; vP = vec3(u * 0.22, 0.0, position.z * 0.07); vOwn = 4.3; vFx = vec4(0.6 + 0.4 * u, 1.0, 10.0, u); vUv2 = vec2(position.y * 0.05, u * 3.0); float band = smoothstep(0.35, 0.65, abs(fract(u * 6.5) - 0.5) * 2.0);
  vSick = vec4(uRust * (0.45 + 0.9 * band), 0.7); vWell = vec4(uOrange * (0.4 + 0.8 * band), 0.3);
  ${LIGHT}
  #include <logdepthbuf_vertex>
}`;
const BODYF = `#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uNoise, uCrust; uniform vec3 uHaze, uMoon, uMoonDir, uSky, uUnder, uPulse, uHot, uSaltC, uGold, uSpot; uniform float uT, uSick, uLine, uHope, uFlash, uRage, uRimK, uSalt, uHeat;
${VARY}
bool is(float k) { return abs(vFx.z - k) < 0.1; }
${MARK}
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = vN / max(length(vN), 1e-4), v = normalize(vV); if (!gl_FrontFacing) n = -n;
  float s = uSick * smoothstep(uLine - 0.10, uLine + 0.02, vFx.y), healing = uSick * smoothstep(0.05, 0.0, abs(vFx.y - uLine)) * step(0.01, uLine), open = vFx.x, turned = clamp(1.0 - abs(dot(n, v)), 0.0, 1.0);
  float open0 = open; vec3 base = mix(vWell.rgb, vSick.rgb, s); float shine = vSick.a, rough = vWell.a, glow = 0.0; vec3 own = vec3(0.0), smoothN = n;
  bool eye = is(${KIND.eye}.0), grain = is(${KIND.grain}.0), hair = is(${KIND.bristle}.0), bone = is(${KIND.bone}.0);
  vec2 q = vUv2; vec4 big = texture2D(uCrust, q * 0.62), small = texture2D(uCrust, q * 1.9 + 0.37); vec3 far = texture2D(uNoise, q * 0.35).rgb;
  if (!eye && !grain && !hair) {
    // its shell leans the light: how the skin runs across the screen says which way is along and which is round
    vec3 dpx = dFdx(-vV), dpy = dFdy(-vV); vec2 dux = dFdx(q), duy = dFdy(q);
    vec3 p2 = cross(dpy, n), p1 = cross(n, dpx), T = p2 * dux.x + p1 * duy.x, B = p2 * dux.y + p1 * duy.y; float len = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-24));
    vec2 lean = ((big.rg - 0.5) * 1.25 + (small.rg - 0.5) * 0.85) * rough; n = normalize(n - (T * lean.x + B * lean.y) * len * 1.35);
    smoothN = normalize(mix(smoothN, n, 0.55));
    float pit = smoothstep(0.30, 0.02, big.a) * smoothstep(0.35, 0.6, far.r), worn = smoothstep(0.62, 0.86, big.a);
    base *= mix(1.0, 0.55 + 0.75 * big.b + 0.45 * (small.a - 0.3), rough); base = mix(base, base * 0.35, pit * rough); base = mix(base, base * 1.5 + 0.03, worn * 0.5 * rough); open *= mix(1.0, 0.65 + 0.5 * big.b, rough);
    base *= 0.72 + 0.56 * far.g;
    // salt dried on it, in tide lines; it goes as the crust does
    if (is(${KIND.shell}.0) || is(${KIND.arm}.0)) { float tide = smoothstep(0.03, 0.0, abs(fract(texture2D(uNoise, q * 0.16).r * 5.0) - 0.5) - 0.02) * smoothstep(0.35, 0.6, small.a), dust = smoothstep(0.66, 0.80, far.r * 0.75 + 0.35 * small.b + 0.05) * smoothstep(0.1, 0.7, smoothN.y), k = max(tide * 0.35, dust * 0.55) * smoothstep(0.0, 0.5, uSalt) * s; base = mix(base, uSaltC * 0.62, k); shine *= 1.0 - 0.7 * k; }
  }
  if (is(${KIND.arm}.0)) {                                             // the eye painted on the inside of each upper arm: a white ring, a red-violet one, a black heart
    vec2 d = (vP.xz - vec2(0.0, ${SPOT.z.toFixed(4)})) * vec2(1.0, 0.86) / ${SPOT.r.toFixed(4)}; float r = length(d) + 0.10 * (far.g - 0.5) + 0.05 * (small.b - 0.5), on = smoothstep(0.004, 0.008, vP.y);
    base = mix(base, vec3(0.62, 0.58, 0.50) * (0.7 + 0.5 * small.b), on * smoothstep(1.0, 0.93, r)); base = mix(base, uSpot * (0.75 + 0.5 * big.b), on * smoothstep(0.74, 0.67, r)); base = mix(base, vec3(0.012, 0.006, 0.016), on * smoothstep(0.34, 0.28, r));
    float ring = on * smoothstep(1.0, 0.9, r); own += uSpot * 0.10 * ring * smoothstep(0.76, 0.66, r) * smoothstep(0.28, 0.36, r); glow -= ring;
  }
  if (bone) { vec2 bent = q + (far.rg - 0.5) * 0.25; float split = smoothstep(0.020, 0.002, abs(texture2D(uNoise, bent * 0.23 + 0.1).g - 0.5)) * smoothstep(0.48, 0.62, texture2D(uNoise, q * 0.17 + 0.6).r), hole = smoothstep(0.62, 0.74, texture2D(uNoise, q * 0.52 + 0.7).g); base *= mix(vec3(1.0), vec3(0.42, 0.33, 0.27), hole * (0.5 + 0.5 * small.b)); float heat = uHeat * (0.35 + 0.65 * vFx.w); own += uHot * heat * (0.10 + 1.0 * smoothstep(0.42, 0.62, far.g) * (0.4 + small.b) + 1.5 * split + 1.2 * smoothstep(0.45, 0.15, big.a) + 0.5 * turned) * (0.88 + 0.12 * sin(uT * 23.0)); base = mix(base, base * uHot * 0.5, min(1.0, 0.8 * heat)); shine *= 1.0 - 0.6 * heat; }
  if (is(${KIND.blade}.0)) { float x = abs(fract(q.x * 26.0) - 0.5) * 2.0; base *= 0.70 + 0.5 * smoothstep(0.1, 0.8, x); own += base * uMoon * 0.9 * max(0.0, dot(-smoothN, uMoonDir)); }   // (thin: the moon comes through)
  if (is(10.0)) { float k = fract(vFx.w * 60.0), near = smoothstep(1.2, 0.3, fwidth(vFx.w * 60.0)); base *= mix(0.8, 0.45 + 0.75 * smoothstep(0.0, 0.35, k) * smoothstep(1.0, 0.8, k), near); }   // (a feeler is all little joints)
  if (grain) { base = uSaltC; shine = 1.0; }
  // the light: the sky and what comes back off the salt, the moon, the jelly
  float moon = dot(n, uMoonDir); vec3 light = (mix(uUnder, uSky, n.y * 0.5 + 0.5) * (0.35 + 0.65 * open) + uMoon * vMoon * max(0.0, (moon + 0.22) / 1.22) * mix(0.25, 1.0, open)) * 0.62 + vL * (0.4 + 0.6 * open);
  vec3 col = base * light * 2.1;
  // wet and polished: the sky slides over it, the moon burns on it
  vec3 h = normalize(v + uMoonDir), r = reflect(-v, smoothN); float fres = 0.045 + 0.955 * pow(clamp(1.0 - dot(smoothN, v), 0.0, 1.0), 5.0), nh = max(0.0, dot(n, h)), nh2 = max(0.0, dot(smoothN, h));
  vec3 sky = mix(uUnder * 0.55, uSky * 1.25, smoothstep(-0.15, 0.75, r.y)); float film = shine * shine * mix(0.3, 1.0, open);
  if (!eye) col += film * (sky * min(fres, 0.5) * 1.1 + uMoon * vMoon * (pow(nh, 34.0) * 0.34 + pow(nh2, 160.0) * 1.1)) + (hair ? vec3(0.0) : film * uSky * 0.035);
  if (eye) {
    // an egg of facets with a bright band about its middle, six rows deep; and three dark false pupils, over, on and under the band, that point at whoever looks at it
    vec3 A = normalize(vA), e = normalize(vN); float up = dot(e, A), vu = clamp(dot(v, A), -0.7, 0.7); vec3 e1 = normalize(e - A * up), v1 = normalize(v - A * vu); float side = acos(clamp(dot(e1, v1), -1.0, 1.0)) * sqrt(max(1e-5, 1.0 - up * up)), y0 = up - vu * 0.55;
    float band = smoothstep(0.155, 0.135, abs(up)), rows = 0.72 + 0.28 * cos(up * 125.0), fine = smoothstep(0.9, 0.3, fwidth(q.x * 74.0)); vec2 f = vec2(q.x * 74.0, q.y * 34.0); f.x += 0.5 * floor(mod(f.y, 2.0)); float cell = mix(0.75, smoothstep(0.62, 0.25, length(fract(f) - 0.5)), fine);
    vec3 dome = mix(vWell.rgb, vSick.rgb, s) * (0.55 + 0.7 * cell) * (0.8 + 0.5 * far.r); dome += mix(uPulse, uMarkEdge, s) * 0.05 * pow(turned, 2.0);
    vec3 belt = mix(uGold * 0.9, uMark * 1.25, s) * rows * (0.75 + 0.5 * cell);
    float pupil = max(smoothstep(0.17, 0.12, length(vec2(side, (y0 - 0.46) * 0.72))), max(smoothstep(0.17, 0.12, length(vec2(side, (y0 + 0.46) * 0.72))), smoothstep(0.15, 0.10, side) * smoothstep(0.24, 0.2, abs(up))));
    col = mix(dome * light * 2.2, belt * (0.40 + dot(light, vec3(0.45)) + s * (0.55 + 0.8 * uRage)), band); col = mix(col, vec3(0.004, 0.004, 0.006), pupil * 0.96);
    col += sky * fres * 1.3 + uSky * smoothstep(0.86, 0.93, dot(e, normalize(v * 0.6 + vec3(0.10, 0.85, 0.0)))) * 0.55 + uMoon * pow(max(0.0, dot(e, h)), 420.0) * 3.0; glow = -1.0;
  }
  // the shore's mark, and its outline: wider from as far off as play is, or it is lost; not on a ring's own back edge, or it would be striped with it
  float off = smoothstep(0.45, 0.85, length(vV)), rim = smoothstep(0.72 - 0.10 * off, 0.96 - 0.08 * off, turned) * smoothstep(0.35, 0.8, open0) * uRimK * (0.55 + 0.75 * small.b) * (hair ? 0.25 : eye ? 0.35 : is(7.0) || is(3.0) ? 0.3 : is(0.0) ? 0.85 - 0.70 * vFx.w : 1.0);
  float much = grain || hair || eye || is(9.0) ? 0.0 : (1.0 + glow) * (bone ? 0.35 : is(10.0) ? 0.5 : vFx.y > 0.965 ? 0.6 : 1.0);
  much *= smoothstep(0.50, 0.62, texture2D(uNoise, vP.xz * 1.3 + vP.y * vec2(0.9, -0.7) + vOwn * 0.37 + 0.21).r + 0.05 * uRage);      // (in places: most of it keeps its own colours)
  if (much > 0.0) { vec4 grit = texture2D(uCrust, q * 2.7 + 0.11); much *= 0.16 + 1.05 * smoothstep(0.40, 0.56, 0.6 * grit.b + 0.4 * texture2D(uCrust, q * 5.9 + 0.43).b); }   // (and in grains, on the knobs of its skin)
  if (!grain && s > 0.0) col = mix(col, shoreMark(col, vP * 2.3, vOwn, s, 0.0), clamp(much * (1.0 + 0.3 * uRage), 0.0, 1.3)) + uMarkEdge * rim * s;   // (a small animal: its streaks and their grain are finer)
  col += own + (1.0 - s) * uPulse * turned * turned * 0.10 * uHope + healing * (uPulse * 1.3 + 0.06) + uFlash * vec3(1.0);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// the dark under it: x across, y how dark, on a strip laid over the ground
const SHADEV = `#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aDark; varying float vDark;
void main() { vDark = aDark; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`;
const SHADEF = `#include <common>
#include <logdepthbuf_pars_fragment>
varying float vDark; uniform vec3 uShade;
void main() {
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(uShade, vDark * vDark * (3.0 - 2.0 * vDark) * 0.62);
}`;

// ------------------------------------------------------------------ how it moves
const NR = RINGS.length, HIST = 96, CHEST = 2;                        // CHEST: the ring its middle legs hang from, which stands where `pose` says
const HIP = [1, 1, 2, 2, 3, 3], SEATS = [0.036, -0.026, -0.012];      // which ring each leg hangs from, and where on it
const CLEAR = [0, 0, 0, 0.040, 0.034, 0.029, 0.025, 0.021, 0.017, 0.014, 0.012];   // how far off the ground the underside of each ring behind its legs is carried (and its tail shield)
const FEELS = [[0.80, 1.05, 0.62, 0.20], [1.30, 0.42, 0.72, 0.17], [0.42, 0.62, 1.0, 0.15]];   // a feeler's way from its brow [aside, up, ahead] and how long
const SHROWS = NR + 5, SHCOLS = 7;
const frame = () => ({ p: V(), X: V(), Y: V(), Z: V() });
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _p = V(), _q = V(), _x = V(), _y = V(), _z = V(), _n = V(), _f = V(), _r = V(), _gF = V(), _gU = V(), _gR = V(), _S = V(), _E = V(), _W = V(), _H = V(), _T = V(), _m = V(), _k = V(), _l = V();
const TRAILS = ['x', 'z', 'bend', 'roll', 'curl', 'fan', 'arch', 'long', 'sway'], _past = Object.fromEntries(['t', 'yaw', ...TRAILS].map((k) => [k, 0]));   // what its back does a moment after its chest
const XYZ = ['x', 'y', 'z'], wrap = (a) => a - TAU * floor((a + PI) / TAU);
// a spring that never overshoots or breaks, whatever the frame took: `at` goes to `to`, `vel` its speed, w how quick
function follow(at, vel, to, w, dt) { const e = exp(-w * dt); for (const k of XYZ) { const d = at[k] - to[k], t = vel[k] + w * d; at[k] = to[k] + (d + t * dt) * e; vel[k] = (vel[k] - w * t * dt) * e; } }
// and one that swings past and settles: z how soon (1 never swings)
export function swing(s, to, w, z, dt) { for (let n = Math.ceil(dt / 0.01), h = dt / n; n > 0; n--) { s.v += (w * w * (to - s.x) - 2 * z * w * s.v) * h; s.x += s.v * h; } return s.x; }
// b turned as little as it takes to stand square on unit z; if they point the same way, `or` is used
function square(b, z, or) { b.addScaledVector(z, -b.dot(z)); if (b.lengthSq() < 1e-6) b.copy(or).addScaledVector(z, -or.dot(z)); if (b.lengthSq() < 1e-8) b.set(z.y, z.z, z.x).addScaledVector(z, -(z.y * z.x + z.z * z.y + z.x * z.z)); return b.normalize(); }

export class SaltwrightModel {
  // world: the stage it lives in (its uniforms and land); home: the ground it was put on. Add `holder` to the scene
  constructor(world, home) {
    this.home = home.clone(); this.land = world.land; this.t = 0;
    this.pose = { ...REST }; this.feet = STANCE.map(([x, z]) => ({ x, z, up: 0 })); this.hits = [0, 1].map((i) => ({ x: i ? -0.05 : 0.05, z: 0.25, y: 0.02 })); this.look = home.clone().add(new THREE.Vector3(0, 0.05, 1));
    this.sick = 1; this.line = -1; this.hope = 0; this.rage = 0; this.salt = 1;
    this.past = Array.from({ length: HIST }, () => ({ ..._past, t: -1 })); this.head = 0; this.turned = 0; this.lastYaw = 0;
    this.F = Array.from({ length: BONES.count }, frame);               // each bone this frame: where it begins and its axes, from its spot (y: over `home`)
    const c = (n, d) => ({ value: lit('saltwright-' + n, d) }), U0 = world.uniforms;
    const U = this.uniforms = { ...U0, ...markUniforms(U0), uGround: { value: home.y }, uSick: { value: 1 }, uLine: { value: -1 }, uHope: { value: 0 }, uFlash: { value: 0 }, uRage: { value: 0 }, uSalt: { value: 1 }, uHeat: { value: 0 }, uSwim: { value: 0.5 }, uRimK: { value: LOOK.num('saltwright-rim', 0.7) },
      uHot: { value: lit('hostile-saltwright', '#ff4000') }, uSaltC: c('salt', '#d9e2ea'), uGold: c('eye-band', '#ffb63a'), uSpot: c('spot', '#c0168c'), uRust: c('rust', '#a8431c'), uOrange: c('orange', '#e07a24'),
      uCrust: { value: crust() }, uBones: { value: new Float32Array(N3 * 4) }, uFeel: { value: Array.from({ length: 24 }, V) }, uShade: { value: lit('saltwright-shade', '#05080d') } };
    const P = (n, d) => { const k = lit('saltwright-' + n, d); return [k.r, k.g, k.b]; };
    const paints = { ink: P('ink', '#1c2226'), shell: P('shell', '#46513c'), rust: P('rust', '#a8431c'), limb: P('limb', '#7c3a22'), cream: P('cream', '#b8a486'), soft: P('soft', '#6e5146'), bone: P('bone', '#ded2bd'), salt: P('salt', '#d9e2ea'), eye: P('eye', '#4c5236'),
      teal: P('teal', '#0f7f86'), green: P('green', '#35a25c'), orange: P('orange', '#e07a24'), pale: P('pale', '#f2dcae'), softWell: P('soft-well', '#d9a27a'), boneWell: P('bone-well', '#f4ecdc'), eyeWell: P('eye-well', '#2f9a8c') };
    this.holder = new THREE.Group(); this.holder.name = 'saltwright';
    const mesh = (g, v, f, name, more) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: v, fragmentShader: f, side: THREE.DoubleSide, ...more })); m.name = name; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; this.holder.add(m); return m; };   // (their points are the world's)
    this.body = mesh(sculpt(paints), BODYV, BODYF, 'saltwright body');
    this.body.onBeforeRender = coarse;
    this.whips = mesh(whips(), FEELERV, BODYF, 'saltwright feelers');
    this.shade = mesh(shade(), SHADEV, SHADEF, 'saltwright shade', { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); this.shade.renderOrder = -1;
    // what moves by itself: its eyes (which way, how rolled, when they jump next), its paddles, the middle and the end of each feeler
    this.eyes = [0, 1].map((s) => ({ az: 0, el: 0, roll: 0, a: 0, e: 0, r: 0, next: 0, n: s * 57 + 3, dir: V() }));
    this.paddles = [0, 1].map(() => ({ d: V(), v: V() })); this.heft = [0, 1].map(() => ({ p: V(), v: V() })); this.whip = Array.from({ length: 6 }, () => ({ m: V(), mv: V(), e: V(), ev: V() }));
    this.headAt = V(); this.chest = V(); this.backAt = V(); this.fists = [V(), V()];                // where those are in the world (its fight aims with them)
    this.reset();
  }
  dispose() { this.holder.removeFromParent(); for (const m of this.holder.children) { m.geometry.dispose(); m.material.dispose(); } }
  reset() { this.lastYaw = this.turned = this.pose.yaw; for (const p of this.past) { this.note(p); p.t = this.t - 1; } this.still = true; this.update(0); }
  // the ground's height at (x, z) from its spot
  ground(x, z) { return this.land.at(this.home.x + x, this.home.z + z) - this.home.y; }
  world(p, to) { return to.addVectors(this.home, p); }

  note(p) { const o = this.pose; p.yaw = this.turned; for (const c of TRAILS) p[c] = o[c]; }
  // what it was doing `lag` seconds ago
  ago(lag) {
    const want = this.t - lag; let i = this.head, a = this.past[i], b = a;
    for (let n = 1; n < HIST && a.t > want; n++) { b = a; i = (i + HIST - 1) % HIST; a = this.past[i]; if (a.t > b.t) { a = b; break; } }
    const k = b.t > a.t ? clamp((want - a.t) / (b.t - a.t)) : 0, o = _past;
    o.yaw = mix(a.yaw, b.yaw, k); for (const c of TRAILS) o[c] = mix(a[c], b[c], k); return o;
  }
  // bone i: its frame, `sx`, `sy`, `sz` how far it is stretched each way, sent to the shader so that its joint in the rest pose lies at its beginning
  send(i, sx = 1, sy = 1, sz = 1) {
    const { p, X, Y, Z } = this.F[i], J = JOINTS[i], B = this.uniforms.uBones.value, h = this.home, o = i * 12;
    for (let r = 0; r < 3; r++) { const x = X.getComponent(r) * sx, y = Y.getComponent(r) * sy, z = Z.getComponent(r) * sz, k = o + r * 4; B[k] = x; B[k + 1] = y; B[k + 2] = z; B[k + 3] = h.getComponent(r) + p.getComponent(r) - x * J[0] - y * J[1] - z * J[2]; }
  }
  // a point of the rest pose, as bone i carries it
  on(i, x, y, z, to) { const { p, X, Y, Z } = this.F[i], J = JOINTS[i]; return to.copy(p).addScaledVector(X, x - J[0]).addScaledVector(Y, y - J[1]).addScaledVector(Z, z - J[2]); }
  // f's axes: ahead (yaw, pitch), rolled
  // what of it is solid (elite-solid.js): its shield, all its rings to the tail, and its two big arms. Its legs are not
  solid(S) {
    const at = (i, z, w, h) => { this.world(this.on(i, 0, h - w, z, _p), _p); S.at(_p.x, _p.y, _p.z, w); };
    at(BONES.shield, SHIELD.z + SHIELD.l * 0.7, 0.034, 0.03); at(BONES.shield, SHIELD.z + 0.02, 0.042, 0.036);
    for (let i = 1; i < NR; i += 2) at(i, RINGS[i].z - RINGS[i].l / 2, RINGS[i].w * 0.95, RINGS[i].h); at(BONES.tail, TAIL.z - 0.03, 0.036, 0.024);
    for (let q = 0; q < 2; q++) { S.cut(); for (let k = 0; k < 3; k++) { this.world(this.F[BONES.arm(q, k)].p, _p); S.at(_p.x, _p.y, _p.z, 0.018); } }
  }
  aim(f, yaw, pitch, roll) {
    const cp = cos(pitch); f.Z.set(sin(yaw) * cp, sin(pitch), cos(yaw) * cp); _x.set(cos(yaw), 0, -sin(yaw)); _y.crossVectors(f.Z, _x);
    f.X.copy(_x).multiplyScalar(cos(roll)).addScaledVector(_y, sin(roll)); f.Y.crossVectors(f.Z, f.X); return f;
  }

  // Draw `this.pose`, `this.feet` and `this.hits`, dt later than the last one. Everything below only reads them.
  update(dt) {
    this.t += dt;
    const o = this.pose, t = this.t, U = this.uniforms, F = this.F, now = this.still ? 0 : dt; if (this.still) dt = 1;   // (put somewhere: everything that trails is there at once)
    this.turned += wrap(o.yaw - this.lastYaw); this.lastYaw = o.yaw;
    if (t - this.past[this.head].t > 0.008) this.head = (this.head + 1) % HIST; { const p = this.past[this.head]; p.t = t; this.note(p); }
    U.uSick.value = this.sick; U.uLine.value = this.line; U.uHope.value = this.hope; U.uRage.value = this.rage; U.uSalt.value = this.salt; U.uHeat.value = clamp(o.hot, 0, 1.5);
    const out = max(0, o.cl, o.cr), twist = o.twist + (max(0, o.cr) - max(0, o.cl)) * 0.20 - (min(0, o.cr) - min(0, o.cl)) * -0.12, shake = o.shake * 0.05 * sin(t * 47), sq = clamp(o.squash, -1, 1), flat = 1 - 0.28 * sq, broad = 1 + 0.10 * sq, breath = 1 + 0.016 * sin(t * 2.1);
    // --- its chest, over the ground its legs stand on, leaning with it
    const yaw = this.turned, cy = cos(yaw), sy = sin(yaw), g = (a, b) => this.ground(o.x + cy * a + sy * b, o.z - sy * a + cy * b), gf = g(0, 0.075), gb = g(0, -0.075), gl = g(0.07, 0), gr = g(-0.07, 0), g0 = g(0, 0);
    const lie = max(g0, (max(gf, g0 - 0.03) + max(gb, g0 - 0.03) + max(gl, g0 - 0.03) + max(gr, g0 - 0.03) + g0 * 2) / 6), slope = clamp((max(gf, g0 - 0.05) - max(gb, g0 - 0.05)) / 0.15, -0.4, 0.4), side = clamp((max(gl, g0 - 0.05) - max(gr, g0 - 0.05)) / 0.14, -0.4, 0.4);
    const up = clamp(o.rear, -0.2, 1.2), raise = (up < 0 ? up : 0.08 + 1.28 * Math.pow(up, 0.8)) * (1 - (0.42 + 0.12 * smooth(0.5, 1, up)) * smooth(0, 1, out)), high = max(0, raise - 0.62), drawn = 1 + 0.12 * o.long;   // (reared high, its chest tips up too)
    const P0 = slope * 0.8 + o.pitch + 0.26 * high + shake * 0.5, R0 = side * 0.7 + o.roll + shake, lift = lie + o.y + 0.012 * high + 0.036 * flat;
    const chest = this.aim(F[CHEST], yaw, P0, R0); chest.p.set(o.x, lift, o.z).addScaledVector(chest.Z, 0.012);
    // --- ahead of it: two rings, then the shield, each raised more than the last
    for (let i = CHEST - 1; i >= 0; i--) { const f = this.aim(F[i], yaw + twist * (i ? 0.3 : 0.65), P0 + raise * (i ? 0.22 : 0.58), R0 * 0.9); f.p.copy(F[i + 1].p).addScaledVector(f.Z, RINGS[i].l * drawn); }
    const S = BONES.shield, shield = this.aim(F[S], yaw + twist + o.hyaw * 0.22, P0 + raise + o.hp * 0.15, R0 * 0.8 + o.htilt * 0.15); shield.p.copy(F[0].p).addScaledVector(shield.Z, 0.022 * out);
    // --- behind it: each ring goes the way its chest went a moment before, and lies along the ground
    { let y = F[CHEST].p.y, tilt = P0, x, z; const c = RINGS[CHEST]; _a.copy(F[CHEST].p).addScaledVector(F[CHEST].Z, -c.l * drawn);
      for (let i = CHEST + 1; i <= NR; i++) {
        const tail = i === NR, r = tail ? TAIL : RINGS[i], q = (i - CHEST) / (NR - CHEST), p = this.ago(0.03 + 0.045 * (i - CHEST)), f = F[tail ? BONES.tail : i], back = 0.012 + 0.032 * (i - CHEST), bunch = o.surge * exp(-(((1 - q - o.gather) / 0.24) ** 2)), k = (1 + (tail ? 0.04 : 0.12) * p.long) * (1 - 0.3 * bunch), l = r.l * k;
        // which way: as its chest pointed then, leaning over to where its chest was then, and curled aside
        const dx = p.x - o.x, dz = p.z - o.z, off = dx * cos(p.yaw) - dz * sin(p.yaw), h = p.yaw - clamp(off * 0.8 / (back + 0.05), -0.7, 0.7) - (p.bend * 1.35 + p.sway) * q * q ** 0.2;
        x = -sin(h); z = -cos(h);
        // how steep: to the height its underside is carried at over the ground there, never turning far from the ring before
        const w = tail ? 0.030 : r.h * 0.76, gx = this.ground(_a.x + x * l, _a.z + z * l), want = gx + (CLEAR[i] * (o.y / STANDING) + w) * flat + 0.036 * p.arch * (1 - 0.35 * q) * sin(3.6 * q) + 0.042 * bunch;
        let a = asin(clamp((_a.y - want) / l, -0.8, 0.8)); a = clamp(clamp(a, tilt - 0.34 - 0.3 * bunch, tilt + 0.34 + 0.3 * bunch), -0.65, 0.65); tilt = a;
        a += p.curl < 0 ? p.curl * 2.0 * q * q : p.curl * (2.2 * smooth(0.45, 1, q) - 0.55 * exp(-(((q - 0.35) / 0.22) ** 2))); a -= 1.9 * o.hoist * q ** 1.6; a = clamp(a, -2.4, 2.4);
        this.aim(f, atan2(-x, -z), a, mix(R0, p.roll + shake * 1.5 * sin(i), q) * (1 - 0.55 * q)); f.p.copy(_a);
        _b.copy(_a).addScaledVector(f.Z, -l); const low = this.ground(_b.x, _b.z) + w * 0.92 * flat + 0.004; if (_b.y < low) { _b.y = low; f.Z.subVectors(_a, _b).normalize(); square(f.X, f.Z, UP); f.Y.crossVectors(f.Z, f.X); _b.copy(_a).addScaledVector(f.Z, -l); _b.y = max(_b.y, low); }
        this.send(tail ? BONES.tail : i, broad * (1 + 0.2 * bunch), flat * (tail ? 1 : breath) * (1 + 0.12 * bunch), k); _a.copy(_b); y = _a.y;
      } }
    for (let i = 0; i <= CHEST; i++) this.send(i, broad, flat * breath, drawn); this.send(S, broad, flat * breath);
    this.fan(o); this.face(o, dt, now, raise); this.arms(o, raise, dt); this.legs(o); this.dark(o);
    U.uSwim.value = 0.35 + 0.45 * this.hope; this.still = false;
    this.world(this.on(S, 0, 0, SHIELD.z + 0.045, _p), this.chest); this.world(this.on(5, 0, RINGS[5].h + 0.012, RINGS[5].z - 0.016, _p), this.backAt);
    this.world(F[CHEST].p, this.body.geometry.boundingSphere.center); this.whips.geometry.boundingSphere.center.copy(this.shade.geometry.boundingSphere.center.copy(this.body.geometry.boundingSphere.center));
  }

  // its tail fan: two blades a side, folded along its tail shield or spread
  fan(o) {
    const T = this.F[BONES.tail], p = this.ago(0.4), open = clamp(max(p.fan, o.brace)) + 0.05 * sin(this.t * 1.3);
    for (let s = 0; s < 2; s++) for (let k = 0; k < 2; k++) { const m = s ? -1 : 1, b = BONES.fan(s, k), f = this.F[b], a = m * (k ? 0.10 + 0.55 * open : 0.16 + 1.0 * open), dip = -0.10 - 0.05 * k; this.on(BONES.tail, FAN[k][0] * m, FAN[k][1], FAN[k][2], f.p);
      f.Z.copy(T.Z).multiplyScalar(cos(a)).addScaledVector(T.X, -sin(a)).addScaledVector(T.Y, -dip).normalize(); f.X.copy(T.X); square(f.X, f.Z, T.Y); f.Y.crossVectors(f.Z, f.X);
      _b.copy(f.p).addScaledVector(f.Z, -0.06); const low = this.ground(_b.x, _b.z) + 0.004; if (_b.y < low) { f.Z.y -= (low - _b.y) / 0.06; f.Z.normalize(); square(f.X, f.Z, T.Y); f.Y.crossVectors(f.Z, f.X); }
      this.send(b); }
  }

  // its head on the end of the shield, its eyes, paddles, feelers and small arms
  face(o, dt, now, raise) {
    const S = BONES.shield, B = BONES.head, F = this.F, h = F[B], sh = F[S], t = this.t;
    this.on(S, 0, HEAD.y, HEAD.z, h.p);
    { const y = o.hyaw * 0.78, p = -raise * 0.58 + o.hp; _z.copy(sh.Z).multiplyScalar(cos(p)).addScaledVector(sh.Y, sin(p)); _y.crossVectors(_z, sh.X); h.Z.copy(_z).multiplyScalar(cos(y)).addScaledVector(sh.X, sin(y)); _x.crossVectors(_y, h.Z).normalize(); h.X.copy(_x).multiplyScalar(cos(o.htilt)).addScaledVector(_y, sin(o.htilt)); h.Y.crossVectors(h.Z, h.X); }
    this.send(B); this.world(this.on(B, 0, HEAD.y, HEAD.z + 0.015, _p), this.headAt);
    for (let s = 0; s < 2; s++) {
      const m = s ? -1 : 1, E = this.eyes[s], b = BONES.eye(s), f = F[b];
      // an eye looks somewhere of its own, holds dead still, then jerks away; each has its own time, and they roll as well as turn
      if (t >= E.next || this.still) { E.n++; E.az = (hash(E.n * 1.7) - 0.42) * 1.5; E.el = (hash(E.n * 2.9 + 1) - 0.45) * 1.1; E.roll = (hash(E.n * 4.3 + 2) - 0.5) * 1.3; E.next = t + 0.22 + 1.25 * hash(E.n * 5.9 + s) ** 2; }
      const k = 1 - exp(-dt * 24); E.a += (E.az - E.a) * k; E.e += (E.el - E.e) * k; E.r += (E.roll - E.r) * k;
      const w = clamp(o.scan), az = m * (0.62 + E.a), ce = cos(E.e + 0.1);
      _d.copy(h.X).multiplyScalar(sin(az) * ce).addScaledVector(h.Y, sin(E.e + 0.1)).addScaledVector(h.Z, cos(az) * ce);
      _e.subVectors(this.look, this.home).sub(h.p); if (_e.lengthSq() < 1e-6) _e.copy(h.Z); _e.normalize(); { const d = _e.dot(h.Z); if (d < -0.1) _e.addScaledVector(h.Z, -0.1 - d).normalize(); }
      _d.multiplyScalar(w).addScaledVector(_e, 1 - w); if (_d.lengthSq() < 1e-4) _d.copy(h.Z); _d.normalize(); if (this.still || E.dir.lengthSq() < 0.5) E.dir.copy(_d); else E.dir.lerp(_d, 1 - exp(-dt * 30)); if (E.dir.lengthSq() < 0.05) E.dir.copy(_d); E.dir.normalize();
      this.on(B, EYE[0] * m, EYE[1], EYE[2], f.p).addScaledVector(E.dir, 0.0055).addScaledVector(h.Y, 0.0016 * sin(t * 1.9 + s * 2) + 0.005 * o.perk).addScaledVector(h.X, 0.003 * m * o.perk);
      const roll = E.r * w * 0.8 - m * 0.42; f.Z.copy(E.dir); f.Y.copy(h.Y).multiplyScalar(cos(roll)).addScaledVector(h.X, sin(roll)); square(f.Y, f.Z, h.X); f.X.crossVectors(f.Y, f.Z); this.send(b);
      // a paddle: held out and up beside its face, trailing it, flicking now and then
      const q = this.paddles[s], pb = BONES.paddle(s), pf = F[pb], flick = 0.22 * max(0, sin(t * 0.9 + s * 2.1)) ** 24 * sin(t * 26); this.on(B, PADDLE[0] * m, PADDLE[1], PADDLE[2], pf.p);
      _d.copy(h.X).multiplyScalar(m * (1.15 - 0.45 * o.feel + 0.3 * o.perk)).addScaledVector(h.Y, 0.22 + 0.55 * o.perk + 0.10 * sin(t * 1.1 + s) + flick).addScaledVector(h.Z, 0.45 + 0.8 * o.feel).normalize(); if (this.still) { q.d.copy(_d); q.v.set(0, 0, 0); } else follow(q.d, q.v, _d, 17, dt);
      pf.Z.copy(q.d); if (pf.Z.lengthSq() < 1e-4) pf.Z.copy(_d); pf.Z.normalize(); pf.X.copy(h.X).multiplyScalar(0.55).addScaledVector(h.Y, -m * 0.55).addScaledVector(h.Z, -m * 0.4); square(pf.X, pf.Z, h.Y); pf.Y.crossVectors(pf.Z, pf.X); this.send(pb);
      // its small arms picking at one another, one after the next
      for (let j = 0; j < 3; j++) { const a = BONES.small(s, j), g = F[a], T = t * (5.0 + 1.3 * j) + s * 2.4 + j * 1.9, busy = o.fuss, up = 0.10 * sin(t * 1.4 + j) * (1 - busy) + busy * 0.75 * sin(T) * (0.6 + 0.4 * sin(T * 0.31)), in_ = -m * (0.15 + busy * (0.35 + 0.35 * cos(T * 0.8)));
        this.on(S, SMALL[j][0] * m, SMALL[j][1], SMALL[j][2], g.p); g.Z.copy(sh.Z).addScaledVector(sh.Y, up).addScaledVector(sh.X, in_).normalize(); g.X.copy(sh.X); square(g.X, g.Z, sh.Y); g.Y.crossVectors(g.Z, g.X); this.send(a); }
      // feelers: whips that sway, are thrown back or reach ahead, and trail behind every move of its head
      for (let j = 0; j < 3; j++) { const W = this.whip[s * 3 + j], [x, y, z, l] = FEELS[j], P = this.uniforms.uFeel.value, k0 = (s * 3 + j) * 4, sway = 0.16 * sin(t * (1.1 + 0.23 * j) + s * 1.7 + j * 2.2), bob = 0.12 * sin(t * (1.5 + 0.2 * j) + j + s), ahead = z * mix(-0.75, 1.75, o.feel), high = y * mix(1.25, 0.75, o.feel);
        const A = this.on(B, FEELERS[j][0] * m, FEELERS[j][1], FEELERS[j][2], _a); _d.copy(h.X).multiplyScalar(m * x * 0.5 + sway * 0.5).addScaledVector(h.Y, high * 0.9 + bob).addScaledVector(h.Z, ahead * 0.5 + 0.75).normalize();
        _b.copy(A).addScaledVector(_d, l * 0.36); _e.copy(h.X).multiplyScalar(m * x + sway).addScaledVector(h.Y, high * 0.8 + bob).addScaledVector(h.Z, ahead).normalize(); _c.copy(_b).addScaledVector(_e, l * 0.36);
        _e.y -= 0.35; _p.copy(_c).addScaledVector(_e, l * 0.36); _p.y = max(_p.y, this.ground(_p.x, _p.z) + 0.006);
        if (this.still) { W.m.copy(_c); W.e.copy(_p); W.mv.set(0, 0, 0); W.ev.set(0, 0, 0); } else { follow(W.m, W.mv, _c, 15, dt); follow(W.e, W.ev, _p, 8.5, dt); keep(W.m, _b, l * 0.55); keep(W.e, W.m, l * 0.62); }
        this.world(A, P[k0]); this.world(_b, P[k0 + 1]); this.world(W.m, P[k0 + 2]); this.world(W.e, P[k0 + 3]); }
    }
  }

  // its big arms. Four ways to hold one, each as the ways its three parts point: folded (a boxer's guard under its chin), drawn back, thrown wide, and struck
  // out so that the hammer's face lies on `hits`. On the way out the elbow opens first and the fist comes last and fastest, as the real blow does
  arms(o, raise, dt) {
    const S = BONES.shield, sh = this.F[S], h = this.F[BONES.head], show = smooth(0, 1, o.wide);
    _gR.copy(sh.X); _gF.copy(sh.Z).multiplyScalar(cos(-raise * 0.62)).addScaledVector(sh.Y, sin(-raise * 0.62)).normalize(); _gU.crossVectors(_gF, _gR).normalize();   // (its guard keeps level as its chest rises)
    for (let s = 0; s < 2; s++) {
      const m = s ? -1 : 1, c = clamp(s ? o.cr : o.cl, -1, 1), back = smooth(0, 1, -c) , [a, b, d] = [BONES.arm(s, 0), BONES.arm(s, 1), BONES.arm(s, 2)], A = this.F[a], B = this.F[b], D = this.F[d];
      this.on(S, m * 0.0300, -0.0250, SHIELD.z + 0.052, _S);
      const way = (to, x0, y0, z0, x1, y1, z1, x2, y2, z2) => { const x = mix(mix(x0, x1, back), x2, show), y = mix(mix(y0, y1, back), y2, show), z = mix(mix(z0, z1, back), z2, show); return to.copy(_gR).multiplyScalar(m * x).addScaledVector(_gU, y).addScaledVector(_gF, z).normalize(); };
      const sway = 0.03 * sin(this.t * 1.7 + s);
      way(A.Z, 0.62, -0.62, 0.05, 0.80, -0.30, -0.62, 0.95, 0.16 + sway, 0.18); way(B.Z, 0.10, -0.12, 1, 0.55, 0.42, 0.45, 0.70, 0.62, 0.25); way(D.Z, -0.26, 0.62 + sway, 0.74, 0.05, 0.98, -0.10, 0.18, 1, 0.16 + sway);
      // its hammers are heavy: they hang back as it goes, and swing on when it stops
      { const W = this.heft[s], loose = 1 - smooth(0, 0.35, c); if (this.still) { W.p.copy(_S); W.v.set(0, 0, 0); } for (let n = Math.ceil(dt / 0.01), h = dt / n; n > 0 && !this.still; n--) for (const q of XYZ) { W.v[q] += (210 * (_S[q] - W.p[q]) - 11 * W.v[q]) * h; W.p[q] += W.v[q] * h; }
        _p.subVectors(W.p, _S); const l = _p.length(); if (l > 0.03) { _p.multiplyScalar(0.03 / l); W.p.addVectors(_S, _p); } B.Z.addScaledVector(_p, 6 * loose).normalize(); D.Z.addScaledVector(_p, 11 * loose).normalize(); }
      if (c > 0) {
        const H = this.hits[s]; _T.set(H.x, this.ground(H.x, H.z) + H.y, H.z); _d.subVectors(_T, _S); const far = max(1e-4, _d.length()), all = ARM.upper + ARM.mid + ARM.fist, long = all * 1.10; if (far > long) _T.copy(_S).addScaledVector(_d, long / far); const D0 = min(far, long); _d.multiplyScalar(1 / far);
        const grow = max(1, D0 / (all * 0.985)), l1 = ARM.upper * grow, l2 = ARM.mid * grow, l3 = ARM.fist * grow;
        // three links from its shoulder to the spot: begin bent out and up, then walk them in from either end until they meet
        const slack = clamp(1 - D0 / all, 0, 1); _E.copy(_S).addScaledVector(_d, l1 * 0.6).addScaledVector(_gR, m * l1 * (0.15 + 1.1 * slack)).addScaledVector(UP, l1 * (0.10 + 0.8 * slack)); _W.copy(_T).addScaledVector(_d, -l3 * 0.8).addScaledVector(UP, l3 * (0.15 + 0.7 * slack)).addScaledVector(_gR, m * 0.02 * slack);
        for (let n = 0; n < 7; n++) { stretch(_W, _T, l3); stretch(_E, _W, l2); stretch(_E, _S, l1); stretch(_W, _E, l2); } _H.copy(_T);
        const k1 = smooth(0, 0.62, c), k2 = smooth(0.12, 0.82, c), k3 = smooth(0.34, 1, c) ** 1.4; _m.subVectors(_E, _S).normalize(); _k.subVectors(_W, _E).normalize(); _l.subVectors(_H, _W); const l3b = _l.length(); _l.normalize();
        A.Z.lerp(_m, k1); B.Z.lerp(_k, k2); D.Z.lerp(_l, k3); if (A.Z.lengthSq() < 1e-3) A.Z.copy(_m); if (B.Z.lengthSq() < 1e-3) B.Z.copy(_k); if (D.Z.lengthSq() < 1e-3) D.Z.copy(_l); A.Z.normalize(); B.Z.normalize(); D.Z.normalize();
        const e = mix(1, grow, k3); A.p.copy(_S); B.p.copy(_S).addScaledVector(A.Z, ARM.upper * e); D.p.copy(B.p).addScaledVector(B.Z, ARM.mid * e); this.hold(s, k3, show, e, mix(ARM.fist, l3b, k3) / ARM.fist);
      } else { A.p.copy(_S); B.p.copy(_S).addScaledVector(A.Z, ARM.upper); D.p.copy(B.p).addScaledVector(B.Z, ARM.mid); this.hold(s, 0, show, 1, 1); }
    }
  }
  // which way the insides of an arm's parts face (y): ahead and in, toward its fist; a struck fist's heel turns down
  hold(s, k, show, e, e3) {
    const m = s ? -1 : 1, [a, b, d] = [BONES.arm(s, 0), BONES.arm(s, 1), BONES.arm(s, 2)], F = this.F;
    for (const i of [a, b]) { const f = F[i]; f.Y.copy(_gF).multiplyScalar(1 - 0.75 * k).addScaledVector(_gR, -m * mix(0.45, 0.05, show)).addScaledVector(_gU, 0.25 + 0.6 * k); square(f.Y, f.Z, _gU); f.X.crossVectors(f.Y, f.Z); }
    // (the fist's inside faces back to the upper arm: its spear lies there)
    const f = F[d]; f.Y.copy(_gF).multiplyScalar(-(1 - k)).addScaledVector(_gU, 0.2 + 0.8 * k).addScaledVector(_gR, -m * 0.25); square(f.Y, f.Z, _gU); f.X.crossVectors(f.Y, f.Z);
    this.send(a, 1, 1, e); this.send(b, 1, 1, e); this.send(d, 1, 1, e3); this.world(_p.copy(f.p).addScaledVector(f.Z, ARM.fist * e3), this.fists[s]);
  }

  // its six legs: each foot stays where it was put, the knee up and out over it
  legs(o) {
    const paw = smooth(0.72, 1, o.rear) * (1 - smooth(0, 0.5, max(o.cl, o.cr)));
    for (let i = 0; i < 6; i++) {
      const m = i % 2 ? -1 : 1, g = this.F[HIP[i]], T = this.feet[i], a = BONES.leg(i, 0), b = BONES.leg(i, 1), A = this.F[a], B = this.F[b], r = RINGS[HIP[i]];
      this.on(HIP[i], m * SEATS[0], SEATS[1], r.z + SEATS[2], A.p); _T.set(T.x, this.ground(T.x, T.z) + T.up, T.z);
      if (i < 2 && paw > 0) { _T.lerp(_q.copy(A.p).addScaledVector(g.X, m * (0.055 + 0.008 * sin(this.t * 9 + i * 2))).addScaledVector(g.Z, 0.05 + 0.014 * sin(this.t * 11 + i * 2.6)).addScaledVector(g.Y, -0.045), paw); }   // (reared right up, its front pair comes off the ground and paws)
      _d.subVectors(_T, A.p);
      const far = max(1e-4, _d.length()), l = LEG.upper + LEG.lower, e = clamp(far / (l * 0.985), 1, 1.25), l1 = LEG.upper * e, l2 = LEG.lower * e, D = clamp(far, abs(l1 - l2) + 0.002, (l1 + l2) * 0.999); _d.multiplyScalar(1 / far);
      const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), y = sqrt(max(0, l1 * l1 - x * x)); _n.copy(UP).addScaledVector(g.X, m * 0.45).addScaledVector(g.Z, (i < 2 ? 0.12 : i > 3 ? -0.12 : 0)); square(_n, _d, g.Y);
      B.p.copy(A.p).addScaledVector(_d, x).addScaledVector(_n, y); _e.copy(A.p).addScaledVector(_d, D);
      A.Z.subVectors(B.p, A.p).normalize(); A.Y.copy(_n); square(A.Y, A.Z, UP); A.X.crossVectors(A.Y, A.Z); B.Z.subVectors(_e, B.p).normalize(); B.Y.copy(_n); square(B.Y, B.Z, UP); B.X.crossVectors(B.Y, B.Z); this.send(a, 1, 1, e); this.send(b, 1, 1, e);
    }
  }

  // the dark under it: a strip down the middle of it on the ground, fading as it is lifted
  dark() {
    const p = this.shade.geometry.attributes.position, a = this.shade.geometry.attributes.aDark, h = this.home; let k = 0;
    for (let i = 0; i < SHROWS; i++) {
      // from ahead of its face, down its rings, to past its tail
      const at = i === 0 ? 0 : i === 1 ? 0.35 : i === 2 ? 1 : 0, f = i < 3 ? this.F[BONES.shield] : i < NR + 3 ? this.F[i - 3] : this.F[BONES.tail], w = i < 3 ? 0.075 : i < NR + 3 ? RINGS[i - 3].w + 0.036 : 0.075 - 0.02 * (i - NR - 3);
      _p.copy(f.p).addScaledVector(f.Z, i < 3 ? 0.125 - 0.11 * at : i < NR + 3 ? 0 : i === NR + 3 ? -0.03 : -0.115); _x.set(f.Z.z, 0, -f.Z.x); if (_x.lengthSq() < 1e-6) _x.copy(f.X); _x.normalize(); const high = _p.y - this.ground(_p.x, _p.z), dark = (i === 0 || i === SHROWS - 1 ? 0 : 1) * smooth(0.24, 0.05, high);
      for (let j = 0; j < SHCOLS; j++, k++) { const q = j / (SHCOLS - 1) * 2 - 1, X = _p.x + _x.x * q * w, Z = _p.z + _x.z * q * w; p.setXYZ(k, h.x + X, h.y + this.ground(X, Z) + 0.0025, h.z + Z); a.setX(k, dark * (1 - q * q)); }
    }
    p.needsUpdate = a.needsUpdate = true;
  }
}
// Before each draw of its body: the coarsest index whose points are off by less than `--saltwright-detail` pixels in this picture
// (a tenth more before it goes back to a finer one, so a camera at rest between two never flickers).
function coarse(renderer, scene, camera, g) {
  const to = renderer.getRenderTarget() || renderer.domElement, pixels = camera.projectionMatrix.elements[5] * to.height / 2 / max(0.05, _p.setFromMatrixPosition(camera.matrixWorld).distanceTo(g.boundingSphere.center));
  const { detail } = g.userData, most = LOOK.num('saltwright-detail', 1.6), was = g.drawRange.start; let k = detail.length - 1;
  while (k > 0 && detail[k].off * pixels > most * (detail[k].from === was ? 1.1 : 1)) k--;
  g.setDrawRange(detail[k].from, detail[k].count);
}
// a moved to `long` from b, the way it lay; and no farther than `long`
function stretch(a, b, long) { _q.subVectors(a, b); const l = _q.length() || 1e-6; a.copy(b).addScaledVector(_q, long / l); }
function keep(a, b, long) { _q.subVectors(a, b); const l = _q.length(); if (l > long) a.copy(b).addScaledVector(_q, long / l); }

function whips() {
  const n = 22, s = 5, P = [], ix = []; for (let w = 0; w < 6; w++) for (let i = 0; i <= n; i++) for (let j = 0; j <= s; j++) { const k = P.length / 3; P.push(i / n, j / s * TAU, w); if (i < n && j < s) ix.push(k, k + 1, k + s + 1, k + 1, k + s + 2, k + s + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(V(), 0.6); return g;
}
function shade() {
  const g = new THREE.BufferGeometry(), n = SHROWS * SHCOLS, ix = []; for (let i = 0; i < SHROWS - 1; i++) for (let j = 0; j < SHCOLS - 1; j++) { const k = i * SHCOLS + j; ix.push(k, k + SHCOLS, k + 1, k + 1, k + SHCOLS, k + SHCOLS + 1); }
  for (const [name, s] of [['position', 3], ['aDark', 1]]) { const a = new THREE.BufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); } g.setIndex(ix); g.boundingSphere = new THREE.Sphere(V(), 0.5); return g;
}
