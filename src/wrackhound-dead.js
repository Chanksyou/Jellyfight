// The dead the Wrackhound carried home (its fight: src/wrackhound.js): stood up in salt in a loose gathering round its high ground, all turned to the salt
// hill in the middle of the shore. Most are the jelly's own past selves, each caught at one moment, its light all but out; a stag beetle or two among them.
// Nothing hits them and nothing uses them up. Once the Wrackhound is well the salt thins from the top (`thaw`), and one after another they wake and swim away.
//
// Three draws: what is inside (every jelly's bell, arms and tentacles, or the beetle, bent into its moment in the vertex shader), the salt round it (a block
// cut by planes rolled from its own number, small cubes growing out of its foot), and that salt again in the wet floor (shore-mirror.js).
// Lengths inside a block are in blocks: 1 is its height, 0 its foot. What moves is in three instanced attributes, written only when something did.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { rng } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { LIKENESS, LIKENESS_FRAGMENT, LIKENESS_VERTEX } from './shore-mirror.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, abs, min, max } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const NEAR = 0.8, FAR = 1.3, ROAD = 0.27;                             // m from its spot they stand between, and how clear of the way up
const CLOSE = LOOK.num('wrackhound-dead-close', 0.9), GONE = LOOK.num('wrackhound-glass-gone', 5);                 // m from the eye: how near one is for them to be drawn whole, how far off their likeness in the water has faded out
const OWN = 0.36, MELT = 0.5;                                         // how much of `thaw` one of them takes, and how much of that its salt does
const _v = new THREE.Vector3();

// Who stands there: [what, how high its block (m), the jelly type whose colour it had, and its moment: bell drawn in (0..1), tipped over (rad), tentacles
// flung up (0..1), curled in (0..1)]
const WHO = [
  ['past', 0.185, 'normal', 0.15, 0.25, 1, 0], ['past', 0.15, 'plunder', 0.75, -0.55, 0, 0.1], ['past', 0.125, 'fire', 0.5, 1.15, 0, 1], ['bug', 0.13, null, 0, 0, 0, 0], ['past', 0.17, 'lightning', 0, 0.1, 0, 0],
  ['past', 0.115, 'poison', 0.9, 0.8, 0, 0.75], ['past', 0.165, 'summoner', 0.3, -0.35, 0.65, 0], ['bug', 0.11, null, 1, 0, 0, 0], ['past', 0.14, 'ice', 0.6, -0.9, 0, 0.45],
];

const COMMON = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 iAt;       // where its foot is, and how high it is
attribute vec4 iTurn;     // turned, leaning in x and z, a number of its own
attribute vec4 iState;    // how much it answers the jelly, how far its salt has gone, how far it has woken and swum, how high the ground is under it
attribute vec4 iHue, iPose;   // its light, and 1 for a beetle; its moment (WHO)
varying vec3 vL, vN, vV, vHue; varying float vHaze, vHide;
vec3 leaning(vec3 p) { vec3 l = normalize(vec3(iTurn.y, 1.0, iTurn.z)), a = vec3(l.z, 0.0, -l.x); return p + cross(a, p) + cross(a, cross(a, p)) / (1.0 + l.y); }
vec3 turned(vec3 p) { float s = sin(iTurn.x), c = cos(iTurn.x); p.xz = mat2(c, -s, s, c) * p.xz; return leaning(p); }
vec3 lightAt(vec3 at, vec3 n) {
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight + uMoon * max(0.0, (dot(n, uMoonDir) + 0.35) / 1.35), j = uJ + vec3(0.0, 0.07, 0.0) - at; float d2 = dot(j, j);
  return L + uJellyColor * uJellyLight * 1.25 / (d2 + uJellySoft.x) * mix(uJellySoft.y, 1.0, max(0.0, dot(j / sqrt(d2 + 1e-6), n)));
}
// one that stands between the eye and the jelly is seen through
float hides() { vec3 mid = iAt.xyz + vec3(0.0, iAt.w * 0.5, 0.0), to = uJ + vec3(0.0, 0.05, 0.0), eye = cameraPosition - to; float k = clamp(dot(mid - to, eye) / dot(eye, eye), 0.0, 1.0); return smoothstep(iAt.w * 0.9 + 0.06, iAt.w * 0.45, distance(mid, to + eye * k)) * smoothstep(0.03, 0.12, k * length(eye)); }
void place(vec3 at) { vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z); vV = cameraPosition - at; vHue = iHue.rgb; vHide = hides(); }
`;
const OUT = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---- what is inside. A jelly's points: aShape = which part (0 bell, 1 tentacle, 2 arm), the angle it hangs at, how far along it, which edge; a beetle (3) is modelled as it is
const INNER_VERTEX = /* glsl */`
${SHARED}
${COMMON}
attribute vec4 aShape; varying vec4 vIn; varying float vWoke, vMurk;
const vec3 MID = vec3(0.0, 0.60, 0.0);     // where the middle of its bell is
vec3 strand(float a, float t, float arm, float squeeze, float reach, float curl, float own) {
  float ph = own * 6.28 + a * 3.0, r = (arm > 0.5 ? 0.055 : 0.225 - 0.075 * squeeze), len = arm > 0.5 ? 0.30 : 0.44 + 0.10 * sin(a * 5.0 + ph);
  vec3 out_ = vec3(cos(a), 0.0, sin(a)), side = vec3(-out_.z, 0.0, out_.x), p = out_ * r + vec3(0.0, -0.075 + 0.02 * squeeze, 0.0);
  float sway = sin(t * 5.0 + ph) * 0.045 * t + sin(t * 9.0 + ph * 2.3) * 0.016 * t;
  vec3 down = p + vec3(0.0, -len * t, 0.0) + out_ * (0.05 * sin(t * 3.0) * (1.0 - squeeze) + sway) + side * sway * 1.2;
  // curled: it winds in under the bell; flung up: the ones on one side go out and over the top of it
  float w = t * 4.6; vec3 in_ = p + vec3(0.0, -0.02, 0.0) + out_ * (-0.14 * (1.0 - cos(w)) * 0.8) + vec3(0.0, -0.13 * sin(w) - 0.05 * t, 0.0) + side * 0.09 * t * sin(ph);
  float some = smoothstep(-0.35, 0.45, cos(a - 0.6)) * (arm > 0.5 ? 0.0 : 1.0); vec3 up = p + out_ * (0.10 * sin(min(1.0, t * 1.5) * 3.14159)) + vec3(0.0, 0.52 * t * t - 0.03 * sin(t * 3.14), 0.0) + side * sway * 1.4;
  return mix(mix(down, in_, curl), up, reach * some);
}
void main() {
  float own = iTurn.w, woke = iState.z, beetle = step(2.5, aShape.x), wake = smoothstep(0.0, 0.3, woke), swim = uT * 2.1 + own * 30.0;
  float beat = pow(0.5 + 0.5 * sin(swim), 2.0) * 0.8, squeeze = mix(iPose.x, beat, wake), reach = iPose.z * (1.0 - wake), curl = iPose.w * (1.0 - wake), tip = iPose.y * (1.0 - wake) + 0.18 * wake * sin(uT * 0.4 + own * 9.0);
  vec3 p = position, n = normal; vWoke = wake * (1.0 - beetle);
  if (beetle < 0.5) {
    float a = aShape.y, t = aShape.z;
    if (aShape.x < 0.5) {                                              // the bell: apex to rim, sixteen lappets, drawn in as it beats
      float R = 0.235 - 0.055 * squeeze, H = 0.20 + 0.075 * squeeze, g = t * 1.72, flute = 1.0 + 0.045 * cos(a * 16.0) * smoothstep(0.55, 1.0, t);
      float r = R * sin(g + max(0.0, g - 1.571) * 2.2 * squeeze) * flute, y = H * cos(g) - 0.012 * (0.5 + 0.5 * cos(a * 16.0)) * smoothstep(0.85, 1.0, t);
      p = vec3(cos(a) * r, y, sin(a) * r); n = normalize(vec3(cos(a) * sin(g) / R, cos(g) / H, sin(a) * sin(g) / R));
    } else {
      float arm = step(1.5, aShape.x); p = strand(a, t, arm, squeeze, reach, curl, own); vec3 q = strand(a, t + 0.05, arm, squeeze, reach, curl, own);
      float late = wake * sin(swim - t * 2.6) * 0.03 * t; p.xz += late * vec2(cos(a), sin(a));
      n = normalize(q - p);
    }
    float c = cos(tip), s = sin(tip); p.xy = mat2(c, s, -s, c) * p.xy; n.xy = mat2(c, s, -s, c) * n.xy;
    p += MID + vec3(0.0, -0.04 * wake, 0.0);
  } else { float fold = iPose.x; p.y += 0.0; if (fold > 0.5) { p = vec3(p.x, 0.92 - p.y, -p.z); n = vec3(n.x, -n.y, -n.z); } }   // (one was stood on its head)
  p *= step(abs(beetle - iHue.w), 0.5);
  // awake: up out of what is left of its salt, slowly turning, and small and gone at the top
  float up = woke * woke * (3.0 - 2.0 * woke), turn = up * 5.0 * (own > 0.5 ? 1.0 : -1.0), gone = smoothstep(1.0, 0.72, woke), ts = sin(turn), tc = cos(turn);
  if (beetle < 0.5) { p = mix(MID, p, 0.35 + 0.65 * gone); p.xz = mat2(tc, -ts, ts, tc) * p.xz; n.xz = mat2(tc, -ts, ts, tc) * n.xz; p.xz += vec2(sin(turn * 0.9), 1.0 - cos(turn * 0.9)) * 2.2 * sqrt(up); p.y += up * 4.6 + 0.10 * wake * beat; p *= step(0.001, gone); }
  else { p.y -= 0.75 * up * 1.6; p *= 1.0 - 0.25 * up; }               // (a beetle sinks with the last of it)
  vMurk = 1.0 - smoothstep(-0.1, 0.1, p.y - 1.1 + 1.2 * iState.y);      // (as far as there is still salt before it)
  vec3 at = iAt.xyz + turned(p * iAt.w); n = turned(n);
  if (aShape.x > 0.5 && beetle < 0.5) {                                // strands are ribbons turned to the eye
    vec3 eye = normalize(cameraPosition - at), side = normalize(cross(n, eye)); float arm = step(1.5, aShape.x), t = aShape.z;
    at += side * aShape.w * iAt.w * (arm > 0.5 ? 0.030 * (1.0 - 0.75 * t) * (0.75 + 0.5 * sin(t * 26.0 + aShape.y * 7.0 + aShape.w)) : 0.0085 * (1.0 - 0.75 * t) + 0.0018) * gone; n = eye;
  }
  vN = n; vL = lightAt(at, n); vIn = vec4(aShape.xyz, iState.x);
  place(at);
  #include <logdepthbuf_vertex>
}`;
const INNER_FRAGMENT = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec4 uHeld;       // its light: held in the salt, how much more it answers, awake; how much of its colour is left in it
uniform vec3 uShell, uSaltCol, uSaltDeep; uniform vec4 uCloud;
varying vec3 vL, vN, vV, vHue; varying float vHaze, vHide, vWoke, vMurk; varying vec4 vIn;
void main() {
  #include <logdepthbuf_fragment>
  if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < vHide * 0.9) discard;
  vec3 n = normalize(vN), v = normalize(vV); float rim = pow(1.0 - abs(dot(n, v)), 1.6), part = vIn.x, t = vIn.z; vec3 col;
  if (part > 2.5) {
    float shine = pow(max(0.0, dot(n, normalize(v + uMoonDir))), 24.0); col = uShell * vL * (0.8 + 0.5 * rim) + uMoon * shine * 0.35 + uShell * rim * 0.25;
  } else {
    vec3 own = mix(vHue, uPulse, vWoke), dull = mix(vec3(dot(own, vec3(0.3, 0.5, 0.2))) * vec3(0.8, 0.92, 1.1), own, uHeld.w + (1.0 - uHeld.w) * max(vWoke, vIn.w));
    float ribs = pow(abs(cos(vIn.y * 8.0)), 10.0) * smoothstep(0.12, 0.35, t), edge = smoothstep(0.86, 1.0, t), heart = smoothstep(0.42, 0.18, abs(t - 0.36)) * pow(abs(sin(vIn.y * 2.0)), 0.7);
    float lit_ = part < 0.5 ? 0.20 + 0.75 * rim + 0.38 * ribs + 0.65 * edge + 0.55 * heart : part < 1.5 ? 0.75 - 0.35 * t : 0.55 + 0.25 * sin(t * 40.0);
    col = dull * (vL * 0.55 + mix(lit_, lit_ * lit_ * 0.9 + 0.12, vWoke) * (uHeld.x + uHeld.y * vIn.w + uHeld.z * vWoke));
  }
  // seen through salt: its far side and its ends go off into the murk
  vec3 murk = mix(uSaltDeep, uSaltCol, 0.35) * vL * 0.75; float deep = part > 2.5 ? 0.3 : 0.22 + 0.4 * smoothstep(0.3, -0.7, dot(n, v)) + (part > 0.5 ? 0.5 * t : 0.0) + 0.5 * (texture2D(uNoise, gl_FragCoord.xy * 0.0031 + vIn.y).r - 0.5);
  col = mix(col, murk, clamp(deep, 0.0, 0.8) * vMurk);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);${OUT}`;

// ---- the salt: a ball of points drawn in to whichever plane is nearest (aCube.x 0), or a cube grown out of its foot (aCube: 1, which way, how big)
const SALT_VERTEX = /* glsl */`
${SHARED}
${COMMON}
#ifdef LIKENESS_OF
${LIKENESS_VERTEX}
#endif
attribute vec4 aCube; attribute vec3 aFace; varying vec3 vP, vEye; varying vec4 vSalt;
float dice(float n) { return fract(sin(n * 127.1 + iTurn.w * 311.7) * 43758.5453); }
const vec3 HEART = vec3(0.0, 0.47, 0.0);
// where the block's skin is, going from its heart along d
vec3 skin(vec3 d) {
  float r = 9.0;
  for (int i = 0; i < 9; i++) { float k = float(i), a = k * 0.6981 + dice(k) * 0.55, up = k < 5.5 ? (dice(k + 20.0) - 0.42) * 0.55 : 0.55 + 0.75 * dice(k + 20.0); vec3 n = normalize(vec3(cos(a * (k < 5.5 ? 1.5 : 3.4)), up, sin(a * (k < 5.5 ? 1.5 : 3.4)))); float far = k < 5.5 ? 0.285 + 0.075 * dice(k + 40.0) : 0.44 + 0.10 * dice(k + 40.0); float c = dot(n, d); if (c > 0.001) r = min(r, far / c); }
  if (d.y > 0.001) r = min(r, 0.53 / d.y); if (d.y < -0.001) r = min(r, -0.49 / d.y);
  vec3 p = HEART + d * r; float low = smoothstep(0.38, 0.0, p.y); p.xz *= 1.0 + 0.24 * low * low;       // (it has crept out at the foot)
  return p;
}
void main() {
  vec3 d = normalize(position), p, n = d;
  if (aCube.x < 0.5) { p = skin(d); float lump = texture2D(uNoise, d.xy * 0.9 + iTurn.w * 7.0).r + texture2D(uNoise, d.zy * 1.1 + iTurn.w * 3.0).g - 1.0; p += d * lump * 0.05; n = normalize(vec3(d.x, max(d.y, 0.12), d.z)); }
  else {
    float a = aCube.y + iTurn.w * 6.28, y = aCube.z, big = aCube.w * (0.55 + 0.9 * dice(aCube.y * 3.0)); vec3 e = normalize(vec3(cos(a), y, sin(a))); vec3 c = skin(e); vec3 out_ = turned(vec3(e.x, 0.0, e.z)); big *= smoothstep(-0.35, 0.0, dot(normalize(out_.xz), normalize(cameraPosition.xz - iAt.xz)));   // (none on the far side: nothing here hides anything)
    
    float q = dice(aCube.y + 5.0) * 1.57, s = sin(q), k = cos(q), tl = (dice(aCube.y + 9.0) - 0.5) * 0.9, ts = sin(tl), tk = cos(tl); vec3 b = position; b.xy = mat2(tk, ts, -ts, tk) * b.xy; b.xz = mat2(k, -s, s, k) * b.xz; n = aFace; n.xy = mat2(tk, ts, -ts, tk) * n.xy; n.xz = mat2(k, -s, s, k) * n.xz;
    p = HEART + (c - HEART) * 0.965 + b * big; p.y = max(p.y, -0.03);
  }
  // it goes from the top down, and what is left of it is thinner
  float left = 1.0 - smoothstep(0.0, 1.0, iState.y); vSalt = vec4(p.y, left, aCube.x, iState.x); p.xz *= 1.0 - 0.18 * iState.y * smoothstep(left * 1.15 - 0.45, left * 1.15, p.y); if (iState.y > 0.999) p *= 0.0;
  vec3 at = iAt.xyz + turned(p * iAt.w); n = turned(n);
  vN = n; vP = p + iTurn.w * 5.0; vL = lightAt(at, n); place(at);
  // the eye, in the block's own frame but for its turn: how near a line of sight goes by what is inside
  vEye = (at - iAt.xyz) / iAt.w;
  #include <logdepthbuf_vertex>
  #ifdef LIKENESS_OF
  likeness(at, iState.w);
  #endif
}`;
const SALT_FRAGMENT = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
#ifdef LIKENESS_OF
uniform float uSeen;
${LIKENESS_FRAGMENT}
#endif
uniform vec3 uSaltCol, uSaltDeep; uniform vec4 uCloud;   // how thick it is at its clearest and its cloudiest, how much of the light inside comes out through it, its sparkle
uniform vec4 uHeld;
varying vec3 vL, vN, vV, vHue, vP, vEye; varying vec4 vSalt; varying float vHaze, vHide;
void main() {
  #include <logdepthbuf_fragment>
  #ifdef LIKENESS_OF
  float seen = mirrored() * uSeen; if (seen < 0.02) discard;
  #endif
  vec3 flat_ = normalize(cross(dFdx(vV), dFdy(vV))), v = normalize(vV); if (dot(flat_, v) < 0.0) flat_ = -flat_;
  vec3 w = abs(flat_); w /= w.x + w.y + w.z;
  vec4 a = texture2D(uNoise, vP.zy * 0.55) * w.x + texture2D(uNoise, vP.xz * 0.55) * w.y + texture2D(uNoise, vP.xy * 0.55) * w.z, b = texture2D(uNoise, vP.zy * 2.7) * w.x + texture2D(uNoise, vP.xz * 2.7) * w.y + texture2D(uNoise, vP.xy * 2.7) * w.z;
  float cube = step(0.5, vSalt.z), line = vSalt.y * 1.18 - 0.08 + 0.16 * (a.g - 0.5) + 0.05 * (b.b - 0.5), over = vSalt.x - line;
  if (vSalt.y < 0.999 && over > 0.0) discard;
  vec3 n = normalize(flat_ + (b.rgb - 0.5) * 0.45); float rim = pow(1.0 - max(0.0, dot(n, v)), 2.2);
  // cloudy in veils, clear in windows between; thick at the foot; a white line of worn crystal where two faces meet
  float veil = smoothstep(0.42, 0.68, a.r * 0.7 + b.g * 0.35), foot = smoothstep(0.46, 0.04, vSalt.x + 0.25 * (a.b - 0.5)), wear = clamp(length(fwidth(flat_)) * 1.6, 0.0, 1.0);
  float thick = clamp(mix(uCloud.x, uCloud.y, veil) + 0.5 * foot + 0.3 * rim + 0.4 * cube + 0.3 * wear, 0.0, 0.97);
  if (vSalt.y < 0.999) thick *= mix(0.45, 1.0, smoothstep(0.0, -0.22, over));
  float side = max(0.0, dot(flat_, uMoonDir)); vec3 light = vL * 0.72 + uMoon * side * 0.5; float grain = 0.82 + 0.5 * (texture2D(uNoise, vP.xy * 6.0 + vP.z * 4.0).g - 0.2) * smoothstep(1.6, 0.5, length(vV)); vec3 col = mix(uSaltDeep, uSaltCol, clamp(0.3 + 0.5 * veil + 0.7 * (b.r - 0.5) + 0.35 * foot + 0.45 * wear, 0.0, 1.0)) * light * grain;
  // the light of what is in it, spread through it
  vec3 to = vec3(0.0, 0.56, 0.0) - vEye; float miss = length(to + v * max(0.0, dot(to, -v))) ; miss = length(to - (-v) * dot(to, -v));
  col += vHue * uCloud.z * (uHeld.x + uHeld.y * vSalt.w) * exp(-miss * miss * 16.0) * (0.55 + 0.75 * veil) * vSalt.y;
  float spark = smoothstep(0.80, 0.92, texture2D(uNoise, vP.xy * 9.0 + vP.z * 5.0).b) * pow(max(0.0, dot(normalize(n + b.gbr - 0.5), normalize(v + uMoonDir))), 14.0);
  col += uMoon * (spark * uCloud.w + pow(max(0.0, dot(n, normalize(v + uMoonDir))), 40.0) * 0.35); thick = max(thick, spark);
  thick *= 1.0 - 0.8 * vHide;
  #ifdef LIKENESS_OF
  col = col * 0.8 + vHue * uHeld.x * exp(-miss * miss * 26.0) * 0.8; thick = min(1.0, thick + 0.25) * seen;
  #endif
  gl_FragColor = vec4(mix(col, uHaze, vHaze), thick);${OUT}`;

// ------------------------------------------------------------------ shapes
function geometry(P, N, extra, ix, few) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (N) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  for (const [name, a, n] of extra) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n)); g.setIndex([...ix, ...few]); g.userData = { all: ix.length, few: few.length }; return g;
}
// `ix`, the triangles close by, and `few`, those from further off or in the water: the same points, only some of the rows and the columns of them
const some = (n, k) => Array.from({ length: k + 1 }, (_, i) => Math.round(i * n / k)), every = (n) => some(n, n);
function sheet(ix, k0, s, rows, cols) { for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < cols.length; j++) { const a = k0 + rows[i] * (s + 1) + cols[j], b = k0 + rows[i] * (s + 1) + cols[j + 1], c = k0 + rows[i + 1] * (s + 1) + cols[j], d = k0 + rows[i + 1] * (s + 1) + cols[j + 1]; ix.push(a, b, c, b, d, c); } }
function innerShape() {
  const P = [], N = [], S = [], ix = [], few = [], grid = (n, s, put, rows, cols) => { const k0 = P.length / 3; for (let i = 0; i <= n; i++) for (let j = 0; j <= s; j++) put(i / n, j / s); sheet(ix, k0, s, every(n), every(s)); sheet(few, k0, s, some(n, rows), some(s, cols)); };
  const point = (part, a, t, e) => { P.push(0, 0, 0); N.push(0, 1, 0); S.push(part, a, t, e); };
  grid(9, 32, (t, a) => point(0, a * TAU, t, 0), 5, 16);
  for (let k = 0; k < 15; k++) grid(9, 1, (t, e) => point(1, (k + 0.3 * sin(k * 7)) / 15 * TAU, t, e * 2 - 1), 4, 1);
  for (let k = 0; k < 4; k++) grid(10, 1, (t, e) => point(2, (k + 0.5) / 4 * TAU, t, e * 2 - 1), 4, 1);
  // a stag beetle, stood up on its tail with its legs drawn in: each piece an egg [middle, half sizes, tipped] or a limb [through points, how thick]
  const egg = (c, r, n = 6, s = 10) => grid(n, s, (u, w) => { const a = u * Math.PI, b = w * TAU, q = [sin(a) * cos(b), cos(a), sin(a) * sin(b)], p = q.map((v, i) => v * r[i]); P.push(p[0] + c[0], p[1] + c[1], p[2] + c[2]); const l = hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]); N.push(q[0] / r[0] / l, q[1] / r[1] / l, q[2] / r[2] / l); S.push(3, 0, 0, 0); }, 4, 5);
  const limb = (pts, r) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), F = c.computeFrenetFrames(6), at = new THREE.Vector3(); grid(6, 4, (u, w) => { const i = Math.round(u * 6), a = w * TAU, q = r * (1 - 0.65 * u); c.getPoint(u, at); const n = [0, 1, 2].map((k) => cos(a) * F.normals[i].getComponent(k) + sin(a) * F.binormals[i].getComponent(k)); P.push(at.x + n[0] * q, at.y + n[1] * q, at.z + n[2] * q); N.push(...n); S.push(3, 0, 0, 0); }, 2, 3); };
  for (const s of [-1, 1]) egg([s * 0.062, 0.34, -0.015], [0.078, 0.215, 0.088], 8, 12);   // wing cases, a seam between
  egg([0, 0.565, 0], [0.128, 0.072, 0.075]); egg([0, 0.655, 0.012], [0.088, 0.05, 0.05]);
  for (const s of [-1, 1]) {
    limb([[s * 0.045, 0.69, 0.02], [s * 0.115, 0.76, 0.03], [s * 0.115, 0.85, 0.035], [s * 0.035, 0.90, 0.04]], 0.021); limb([[s * 0.112, 0.80, 0.03], [s * 0.075, 0.825, 0.035], [s * 0.055, 0.83, 0.036]], 0.012);
    for (const [y, o, d] of [[0.53, 0.20, 0.13], [0.42, 0.21, -0.05], [0.30, 0.17, -0.12]]) limb([[s * 0.05, y, 0.05], [s * o, y + 0.03, 0.10], [s * (o - 0.03), y + d * 0.6, 0.155], [s * 0.05, y + d, 0.14]], 0.017);
  }
  return geometry(P, N, [['aShape', S, 4]], ix, few);
}
function saltShape() {
  const P = [], C = [], F = [], ix = [], few = [], n = 20, s = 34;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= s; j++) { const a = i / n * Math.PI, b = j / s * TAU; P.push(sin(a) * cos(b), cos(a), sin(a) * sin(b)); C.push(0, 0, 0, 0); F.push(0, 1, 0); }
  for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) { const k = i * (s + 1) + j; if (i) ix.push(k, k + 1, k + s + 1); if (i < n - 1) ix.push(k + 1, k + s + 2, k + s + 1); }
  sheet(few, 0, s, some(n, 10), some(s, 17));
  // salt grows in cubes: round the foot
  const box = new THREE.BoxGeometry(2, 2, 2), bp = box.attributes.position.array, bn = box.attributes.normal.array, random = rng(5);
  for (let k = 0; k < 38; k++) { const k0 = P.length / 3, a = k * 2.399963, up = -0.95 - 0.5 * random(), big = 0.022 + 0.055 * random() ** 2; for (let i = 0; i < 24; i++) { P.push(bp[i * 3], bp[i * 3 + 1], bp[i * 3 + 2]); F.push(bn[i * 3], bn[i * 3 + 1], bn[i * 3 + 2]); C.push(1, a, up, big); } for (const i of box.index.array) { ix.push(k0 + i); if (big > 0.04) few.push(k0 + i); } }
  box.dispose();
  return geometry(P, null, [['aCube', C, 4], ['aFace', F, 3]], ix, few);
}

export class Dead {
  // jungle: the shore (its land and uniforms); home: the Wrackhound's spot; more.spots: [[x, z], ...] from it, instead of finding them
  constructor(jungle, home, { spots, seed = jungle.seed ?? 1 } = {}) {
    this.jungle = jungle; this.home = home.clone(); this.thaw = 0; this.carry = null; this.was = -1;
    const random = rng(seed * 131 + 17), at = spots || this.find(random), n = this.many = min(at.length, WHO.length), v4 = (use) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max(1, n) * 4), 4); if (use) a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.iAt = v4(1); this.iTurn = v4(1); this.iState = v4(1); this.iHue = v4(); this.iPose = v4();
    this.first = Array.from({ length: n }, (_, i) => { const [x, z] = at[i], a = atan2(-(home.x + x), -(home.z + z)) + (random() - 0.5) * 0.9, way = random() * TAU, off = 0.03 + 0.10 * random(); return { x, z, yaw: a, lx: sin(way) * off, lz: cos(way) * off }; });
    this.list = this.first.map((f, i) => {
      const [kind, size, type, squeeze, tip, reach, curl] = WHO[i], c = type ? new THREE.Color(LOOK.color(`type-${type}`, '#2ff0c4')).convertSRGBToLinear() : new THREE.Color(0, 0, 0);
      this.iHue.setXYZW(i, c.r, c.g, c.b, kind === 'bug' ? 1 : 0); this.iPose.setXYZW(i, squeeze, tip, reach, curl);
      return { kind, size, own: random(), x: 0, z: 0, yaw: 0, up: 0, y: 0, ground: 0, lx: 0, lz: 0, tx: 0, tz: 0, vx: 0, vz: 0, drop: 0, fall: 0, glow: 0, asked: 9, away: true, moving: true, mx: 0, mz: 0 };
    });
    const c = (name, d) => ({ value: lit(name, d) }), v = (name, d) => ({ value: new THREE.Vector4(...LOOK.nums(name, d)) }), U = this.uniforms = { ...jungle.uniforms, uSaltCol: c('wrackhound-dead-salt', '#b9c6d8'), uSaltDeep: c('wrackhound-dead-deep', '#4a5a74'), uShell: c('wrackhound-dead-beetle', '#241a18'), uCloud: v('wrackhound-dead-cloud', [0.3, 0.8, 0.5, 0.8]), uHeld: v('wrackhound-dead-light', [0.35, 0.35, 1.1, 0.7]) };
    this.holder = new THREE.Group(); this.holder.name = 'wrackhound dead';
    const inner = innerShape(), salt = saltShape(), add = (g, m, name, order) => { const o = new THREE.Mesh(g, m); o.name = name; o.renderOrder = order; o.userData.noCollide = o.userData.noCameraFade = true; o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.visible = n > 0; this.holder.add(o); return o; };
    for (const g of [inner, salt]) { g.instanceCount = n; for (const k of ['iAt', 'iTurn', 'iState', 'iHue', 'iPose']) g.setAttribute(k, this[k]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(home.x, home.y + 0.5, home.z), 2.2); }
    add(inner, new THREE.ShaderMaterial({ name: 'wrackhound dead inside', uniforms: U, vertexShader: INNER_VERTEX, fragmentShader: INNER_FRAGMENT, side: THREE.DoubleSide }), 'wrackhound dead', 0);
    this.salt = add(salt, new THREE.ShaderMaterial({ name: 'wrackhound dead salt', uniforms: U, vertexShader: SALT_VERTEX, fragmentShader: SALT_FRAGMENT, transparent: true, depthWrite: false }), 'wrackhound dead salt', 1);
    this.likeness = add(salt, new THREE.ShaderMaterial({ name: 'wrackhound dead likeness', uniforms: { ...U, uSeen: this.seen = { value: 1 } }, vertexShader: SALT_VERTEX, fragmentShader: SALT_FRAGMENT, defines: { LIKENESS_OF: 1 }, transparent: LIKENESS.transparent, depthWrite: LIKENESS.depthWrite, side: THREE.BackSide }), 'wrackhound dead likeness', LIKENESS.renderOrder);
    // how fine each is drawn, asked as it is drawn: whole with one of them near the eye, lighter further off and always in the water
    const near = (eye) => this.list.some((d) => hypot(eye.x - home.x - d.x, eye.y - d.y, eye.z - home.z - d.z) < CLOSE), range = (g, whole) => (whole ? g.setDrawRange(0, g.userData.all) : g.setDrawRange(g.userData.all, g.userData.few));
    for (const o of this.holder.children) o.onBeforeRender = (_r, _s, camera, g) => { range(g, o !== this.likeness && near(camera.position)); this.fade(camera); };
    this.reset();
  }
  // their likeness in the water goes with how far off they are, and past that it isn't drawn
  fade(camera) { const d = camera.position.distanceTo(this.home); this.seen.value = clamp(GONE - d); this.distant = d > GONE; this.likeness.visible = this.salt.visible && !this.distant; }
  // where they stand: on level, dry, firm ground at the edge of its high ground, off the way up and the river's bed, near one another in twos and threes
  find(random) {
    const { land: L, start } = this.jungle, { x: X, y: Y, z: Z } = this.home, out = [], lines = [...(L.roads || []), L.river || []];
    const good = (x, z, r) => {
      const y = L.at(X + x, Z + z); if (abs(y - Y) > 0.14 || L.shore(X + x, Z + z) < 0.03 || hypot(X + x - (start?.x ?? 99), Z + z - (start?.z ?? 99)) < 0.4) return false;
      for (let i = 0; i < 8; i++) if (abs(L.at(X + x + sin(i * TAU / 8) * 0.07, Z + z + cos(i * TAU / 8) * 0.07) - y) > 0.022) return false;
      for (const line of lines) for (const p of line) if (hypot((p.x ?? p[0]) - X - x, (p.z ?? p[1]) - Z - z) < ROAD) return false;
      return !this.jungle.rooted?.some((p) => hypot(p.x - X - x, p.z - Z - z) < p.r + 0.08) && !out.some(([a, b]) => hypot(a - x, b - z) < r);
    };
    for (let k = 0; k < 4000 && out.length < WHO.length; k++) {
      const by = out.length % 3 && k < 2500 ? out[out.length - 1] : null, a = by ? atan2(by[0], by[1]) + (random() - 0.5) * 0.7 : random() * TAU, d = NEAR + (FAR - NEAR) * random() * (0.5 + min(0.5, k / 3000)), x = sin(a) * d, z = cos(a) * d;
      if (good(x, z, by ? 0.19 : k < 2500 ? 0.55 : 0.22)) out.push([x, z]);
    }
    return out;
  }
  reset() {
    this.thaw = 0; this.carry = null;
    this.list.forEach((d, i) => { const f = this.first[i]; Object.assign(d, { x: f.x, z: f.z, yaw: f.yaw, up: 0, lx: f.lx, lz: f.lz, tx: f.lx, tz: f.lz, vx: 0, vz: 0, drop: 0, fall: 0, glow: 0, asked: 9, away: true, moving: true }); });
    this.update(0, null, null);
  }
  // stood down at (x, z) from its spot: it drops the last of the way, rocks, and stands a touch crooked
  put(i, x, z, yaw = this.list[i].yaw) {
    const d = this.list[i], g = this.jungle.land.at(this.home.x + x, this.home.z + z), a = yaw + 1.9; if (this.carry === i) this.carry = null;
    Object.assign(d, { x, z, yaw, up: 0, tx: sin(a) * 0.13, tz: cos(a) * 0.13, drop: clamp(d.y - g, 0, 0.06), fall: 0, moving: true });
  }
  // set straight, gently
  nudge(i) { const d = this.list[i]; d.tx = d.tz = 0; d.up = 1; d.moving = true; }

  // each step: `P` the jelly's feet (or null)
  update(dt, brain, P) {
    const { land } = this.jungle, { home: h, iAt, iTurn, iState, many } = this; let wrote = false;
    for (let i = 0; i < many; i++) {
      const d = this.list[i], held = this.carry === i;
      // the jelly comes close: once, slowly, its light comes up a little and goes down again
      if (P && !held) { const far = hypot(P.x - h.x - d.x, P.z - h.z - d.z); if (far > 0.7) d.away = true; else if (far < 0.34 && d.away && d.asked > 5) { d.away = false; d.asked = 0; } }
      let glow = 0; if (d.asked < 5) { d.asked += dt; glow = smooth(0, 1.6, d.asked) * smooth(5, 2.2, d.asked); }
      const thaws = this.thaw !== this.was; if (!held && !d.moving && !thaws && glow === d.glow) continue;
      d.glow = glow; wrote = true;
      if (held && brain) {
        const m = brain.model.mouth, o = brain.model.pose, yaw = brain.yaw ?? 0, tip = (o?.pitch ?? 0) + (o?.hp ?? 0) * 0.5; d.yaw = yaw + 1.2; d.moving = true;
        const k = dt > 0 ? 1 / dt : 0, ax = clamp((m.x - d.mx) * k, -1, 1), az = clamp((m.z - d.mz) * k, -1, 1); d.mx = m.x; d.mz = m.z;     // (it hangs back a little from the way it is going)
        this.rock(d, dt, -ax * 0.35 - sin(yaw) * tip * 0.4 + cos(yaw) * (o?.htilt ?? 0) * 0.5, -az * 0.35 - cos(yaw) * tip * 0.4 - sin(yaw) * (o?.htilt ?? 0) * 0.5, 60, 7);
        d.x = m.x - h.x - d.lx * d.size * 0.85; d.z = m.z - h.z - d.lz * d.size * 0.85; d.ground = land.at(h.x + d.x, h.z + d.z); d.y = max(d.ground, m.y - d.size * 0.88);
      } else {
        if (d.moving) {
          d.fall += 5 * dt; if (d.drop > 0) { d.drop = max(0, d.drop - d.fall * dt); if (!d.drop && dt > 0) { d.vx += d.tx * 9; d.vz += d.tz * 9; } }
          this.rock(d, dt, d.tx, d.tz, d.up ? 22 : 130, d.up ? 8 : 9);
          if (dt > 0 && !d.drop && abs(d.lx - d.tx) + abs(d.lz - d.tz) + (abs(d.vx) + abs(d.vz)) * 0.1 < 1e-4) d.moving = false;
        }
        d.ground = land.at(h.x + d.x, h.z + d.z); d.y = d.ground + d.drop;
      }
      const own = clamp((this.thaw - i / max(1, many - 1) * (1 - OWN)) / OWN);
      iAt.setXYZW(i, h.x + d.x, d.y - 0.004, h.z + d.z, d.size); iTurn.setXYZW(i, d.yaw, d.lx, d.lz, d.own); iState.setXYZW(i, glow, clamp(own / MELT), clamp((own - MELT * 0.7) / (1 - MELT * 0.7)), d.ground);
    }
    this.was = this.thaw;
    if (wrote) iAt.needsUpdate = iTurn.needsUpdate = iState.needsUpdate = true;
    this.salt.visible = many > 0 && this.thaw < 1; this.likeness.visible = this.salt.visible && !this.distant; this.holder.children[0].visible = many > 0 && this.thaw < 1;
  }
  // a lean on a spring, toward (tx, tz)
  rock(d, dt, tx, tz, k, c) { const n = Math.ceil(dt / 0.01); for (let q = 0; q < n; q++) { const s = dt / n; d.vx += ((tx - d.lx) * k - d.vx * c) * s; d.vz += ((tz - d.lz) * k - d.vz * c) * s; d.lx += d.vx * s; d.lz += d.vz * s; } }
  dispose() { this.holder.removeFromParent(); for (const m of this.holder.children) { m.geometry.dispose(); m.material.dispose(); } }
}
