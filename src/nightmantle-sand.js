// What the Nightmantle does to its dune (src/nightmantle.js): the ground itself never changes, so all of it is laid over the sand it is in.
//
//   heaps    sand pushed up: over its back as it swims, along the lips of the furrows its wingtips cut, round its pit, over it when a slide buries it. The sand's own shader (coast-sand.js RUN)
//   hollow   sand sunk away, seen into though the ground is flat (each pixel looks down until it meets the bottom): the furrows, the dish in its own shape before it folds, the pit and its mouth
//   grains   what flies: sand pouring off it, dust, and the dawn that leaks from it. Thrown once, the shader does the rest
//   beam     the dawn it pours over the sand (Daybreak), and its light on the ground
//   wall     the sand that stands up behind it when it shuts you in (Undertow), all the way round but for the gap ahead of its jaws, and its foot on the ground (one draw)
//   sign     the constellation it draws on the sand: five stars coming down, the light that runs between them, and what goes up inside them (one draw)
//   trails   what its wingtips leave in the air when they go fast
// The first two are one patch of ground that goes where it is needed. Each is one draw, and none while nothing moves.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { SKY } from './coast-horizon.js';
import { HEAD, LIGHT, FOOT } from './coast-walk.js';
import { sandMaterial } from './coast-sand.js';
import { front, back } from './nightmantle-model.js';
import { CONTENT } from './content.js';
import { LOOK } from './look.js';

export const MOST = 900, PIT = 0.3;                // grains in the air at once; how wide its pit is (m)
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
uniform vec3 uSandA, uSandC, uDawnRed, uDawnGold, uMark; uniform float uPitT, uHot;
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
  if (uHot > 0.0) { float hot = 0.0; for (int i = 0; i < 2; i++) { vec2 c = alongCut(p, uCuts[i]); hot = max(hot, uCuts[i].w * smoothstep(0.034, 0.0, abs(c.y) + 0.02 * (a.g - 0.5)) * inCut(c, uCuts[i].z)); } col += mix(uDawnRed, uDawnGold, hot * b.g) * hot * hot * uHot * (0.5 + 0.9 * b.g); }      // (hurt, its wingtips leave the dawn in what they cut)
  if (pit > 0.0) {      // at the bottom of it, its mouth
    float wide = 0.15 * uPit.z, slot = length(o * vec2(1.0, 1.0)) / wide, open_ = 1.0 - uPit.w, lips = smoothstep(1.16, 1.02, slot), in_ = smoothstep(0.98, 0.9, slot / max(open_, 0.03)); float deep = 1.0 - slot, ribs = 1.0 - (0.45 - 0.3 * deep) * smoothstep(0.62, 0.95, abs(fract(ang * 1.9099 + 0.12 * (b.g - 0.5)) - 0.5) * 2.0) - 0.35 * smoothstep(0.5, 0.95, abs(fract(slot * 3.4 + 0.3 * (a.g - 0.5)) - 0.5) * 2.0) * slot;
    col = mix(col, shown(uSandA * 0.16, n, 0.5) + uMark * 0.12, lips); col = mix(col, uDawnRed * 0.05 + mix(uDawnRed, uDawnGold, deep * deep) * (0.1 + 1.9 * deep * deep * deep) * ribs * (0.85 + 0.15 * sin(uT * 9.0)), in_); col += uDawnRed * exp(-max(0.0, slot - 1.0) * 1.7) * 0.22 * open_ * uPit.z * (0.5 + 0.8 * fine.b) * (1.0 - in_);
    float gone = slot / max(open_, 0.03), shown_ = smoothstep(0.02, 0.1, open_); for (int k = 0; k < 2; k++) {      // two rows of teeth, pointing down it, that close with it
      float far = float(k), turn = ang * 0.15915 * (26.0 - 7.0 * far) + 0.5 * far, own = fract(sin(floor(turn) * 12.99 + far * 7.0) * 437.5), long_ = (0.24 + 0.3 * own) * (1.0 - 0.2 * far), up = (1.05 - 0.4 * far - gone) / long_, off = fract(turn) - 0.5 - (own - 0.5) * 0.5 * up * up, side = abs(off) * (2.5 + 0.8 * own);
      float in2 = 1.0 - pow(max(up, 0.0), 1.5) - side, tooth = smoothstep(0.0, 0.14, in2) * smoothstep(-0.03, 0.03, up) * shown_; col *= 1.0 - 0.6 * smoothstep(-0.7, 0.0, in2) * smoothstep(0.35, 0.0, up - 0.75) * step(0.0, up) * shown_;
      col = mix(col, mix(uDawnRed * 0.05, vec3(0.62, 0.55, 0.6), smoothstep(0.05, 0.75, up)) * (0.3 + 0.75 * smoothstep(0.5, -0.4, off * 2.0)) * (1.0 - 0.35 * far) + uDawnRed * 0.1 * up, tooth);
    }
  }
  gl_FragColor = vec4(col, smoothstep(0.0004, 0.006, here));
${FOOT}`];
// aFrom: where, and when. aGo: how fast each way, for how long. aWhat: how big, what (0 a grain, 1 dust, 2 dawn), how high the ground is, a number of its own
const FLY = [/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
attribute vec4 aFrom, aGo, aWhat; uniform float uNow; varying vec3 vC; varying vec3 vW; varying vec4 vD;
void main() {
  float t = uNow - aFrom.w, k = t / aGo.w, on = step(0.0, t) * step(k, 1.0), what = aWhat.y, own = aWhat.w, big, show; vec3 at;
  if (what < 0.5) { at = aFrom.xyz + aGo.xyz * t - vec3(0.0, ${(G / 2).toFixed(2)} * t * t, 0.0); at.y = max(at.y, aWhat.z + 0.001); big = aWhat.x * (0.7 + 0.6 * own); show = smoothstep(1.0, 0.75, k) * 0.95; }
  else if (what < 1.5) { float s = (1.0 - exp(-t * 3.0)) / 3.0; at = aFrom.xyz + aGo.xyz * s; big = aWhat.x * (1.0 + 2.2 * (1.0 - exp(-t * 2.0))); show = 0.5 * smoothstep(0.0, 0.1, k) * smoothstep(1.0, 0.2, k); }
  else { float s = (1.0 - exp(-t * 1.5)) / 1.5; at = aFrom.xyz + aGo.xyz * s + vec3(sin(t * 3.0 + own * 40.0), 2.0 * t, cos(t * 2.3 + own * 60.0)) * 0.014 * t; big = aWhat.x * (0.6 + 0.4 * sin(own * 90.0 + t * 7.0)); show = smoothstep(0.0, 0.1, k) * smoothstep(1.0, 0.35, k); }
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); float a = own * 40.0 + 0.4 * t; vec2 off = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * big * on; mvPosition.xy += off;
  vC = vec3(position.xy, at.y + dot(viewMatrix[1].xy, off) - aWhat.z); vW = at; vD = vec4(own * 9.0, on * show * smoothstep(0.08, 0.3, -mvPosition.z), hazeAt(-mvPosition.z), what); gl_Position = projectionMatrix * mvPosition * on;
  #include <logdepthbuf_vertex>
}`, /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform vec3 uDust, uSandC, uDawnRed, uDawnGold; varying vec3 vC; varying vec3 vW; varying vec4 vD;
void main() {
  #include <logdepthbuf_fragment>
  float soft = 1.0 - dot(vC.xy, vC.xy); if (soft <= 0.0 || vD.y < 0.004) discard; vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vW, v = normalize(cameraPosition - vW), col; float cover;
  if (vD.w > 1.5) { col = mix(uDawnRed, uDawnGold, soft * soft) * (soft * soft * 0.7 + 1.6 * pow(soft, 12.0)) * vD.y; cover = 0.0; }
  else {
    cover = vD.w < 0.5 ? smoothstep(0.0, 0.6, soft) : soft * soft * smoothstep(0.004, 0.06, vC.z) * smoothstep(0.3, 0.68, texture2D(uNoise, vC.xy * 0.22 + vD.x).r * 0.6 + texture2D(uNoise, vC.xy * 0.6 - vD.x).g * 0.4);      // (dust thins out down to the ground, so the ground cuts no edge in it)
    cover *= vD.y * (1.0 - 0.7 * smoothstep(0.12, 0.04, length(cross(to, v))) * step(0.0, -dot(to, v)));      // (thinner before the jelly, so it hides no one)
    col = mix((vD.w < 0.5 ? uSandC * 1.25 : uDust) * (uSky * 0.62 + uMoon * 0.3 + uJellyColor * uJellyLight * 0.7 / (dot(to, to) + 0.03)), hazeOf(-v), vD.z) * cover;
  }
  gl_FragColor = vec4(col, cover);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`];

// position: x how far round (or across), y how far along, z which sheet of it (0 its heart, 1 the glow round it, 2 its light on the ground). uBeam: its mouth, how strong. uBeamTo: which way (sin, cos), how long
const LONG = 18, BEAM = [/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
uniform sampler2D uLand; uniform vec4 uBeam; uniform vec3 uBeamTo; varying vec3 vQ, vN, vW;
void main() {
  float u = position.y, d = u * uBeamTo.z * min(1.0, uBeam.w * 1.4), a = position.x * 6.2832, flat_ = step(1.5, position.z); vec3 go = vec3(uBeamTo.x, 0.0, uBeamTo.y), X = vec3(uBeamTo.y, 0.0, -uBeamTo.x), at = uBeam.xyz + go * d; float ground = texture2D(uLand, onMap(at.xz)).r;
  float swirl = 0.012 * sin(uT * 31.0 - u * 19.0) * smoothstep(0.05, 0.4, u), r = mix(0.012, 0.05, smoothstep(0.0, 0.45, u)) * (1.0 + 0.22 * sin(uT * 43.0 - u * 34.0 + a * 2.0)) * mix(0.42, 1.0, position.z) * (1.0 - 0.5 * smoothstep(0.88, 1.0, u)) * uBeam.w;
  at.y = mix(at.y, ground + 0.03, smoothstep(0.0, 0.34, u)); vN = X * cos(a) + vec3(0.0, sin(a), 0.0); if (flat_ > 0.5) { at += X * position.x * 0.17 * (0.25 + 0.75 * smoothstep(0.0, 0.4, u)); at.y = texture2D(uLand, onMap(at.xz)).r + 0.006; } else { at += vN * r + X * swirl; at.y = max(at.y, ground + 0.004); }
  vQ = position; vW = at; vec4 mvPosition = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`, /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
uniform vec4 uBeam; uniform vec3 uDawnRed, uDawnGold, uColor; varying vec3 vQ, vN, vW;
void main() {
  #include <logdepthbuf_fragment>
  float u = vQ.y, end = smoothstep(1.0, 0.8, u), face = abs(dot(normalize(vN), normalize(cameraPosition - vW))), run = texture2D(uNoise, vec2(vQ.x * 0.5 + u * 0.2, u * 1.3 - uT * 2.6)).g, fine = texture2D(uNoise, vec2(vQ.x, u * 3.1 - uT * 4.3)).b; vec3 col;
  if (vQ.z > 1.5) col = mix(uColor, uDawnRed, 0.55) * pow(1.0 - abs(vQ.x), 2.0) * (0.35 + 0.8 * run) * 0.8;
  else if (vQ.z > 0.5) col = mix(uColor * 1.3, uDawnRed * 1.2, smoothstep(0.3, 0.75, face * 0.6 + run * 0.5)) * pow(face, 1.3) * (0.15 + 1.5 * smoothstep(0.35, 0.7, run)) * 0.6;
  else col = mix(uDawnRed, mix(uDawnGold, vec3(1.0, 0.95, 0.85), 0.2), smoothstep(0.35, 0.95, face * 0.7 + fine * 0.5)) * face * (0.6 + 0.9 * fine);
  gl_FragColor = vec4(col * end * min(1.0, uBeam.w * 1.2), 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`], SIGN = [/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
uniform sampler2D uLand; uniform vec2 uSign[6]; uniform vec4 uSignAt, uSignGo; varying vec4 vQ;
void main() {
  // position: x which star or side, and how far along it; y how far up (or out); z what it is: 0 the wall, 1 the wall inside that, 2 the ground, 3 and 4 a star, crosswise. uSignAt: its middle, how far apart the stars land. uSignGo: fallen, run, up, how bright
  int i = int(position.x); float u = fract(position.x), y = position.y, w = 0.0; vec2 a = uSign[i], at; vec3 p;
  if (position.z > 2.5) { float fell = clamp(uSignGo.x - float(i) * uSignAt.z, 0.0, 1.0), wide = mix(0.011, 0.016, fell); at = a + (position.z > 3.5 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * (u - 0.5) * 2.0 * wide; w = step(0.001, fell); p = vec3(at.x, texture2D(uLand, onMap(a)).r + (1.0 - fell * fell) * 1.1 + y * mix(0.42, 0.07, smoothstep(0.85, 1.0, fell)) - 0.01, at.y); }
  else { at = mix(a, uSign[i + 1], u); at = mix(uSignAt.xy, at, position.z > 1.5 ? y : position.z > 0.5 ? 0.52 : 1.0); p = vec3(at.x, texture2D(uLand, onMap(at)).r + 0.006, at.y); if (position.z < 1.5) p.y += y * max(0.05 * (1.0 - position.z), uSignGo.z * mix(0.66, 0.85, position.z)); }
  vQ = vec4(position.x > 4.999 && u < 0.001 ? 1.0 : u, y, position.z, position.z > 2.5 ? w : float(i)); vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`, /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
uniform vec4 uSignGo; uniform vec3 uColor, uStar; varying vec4 vQ;
void main() {
  #include <logdepthbuf_fragment>
  float u = vQ.x, y = vQ.y, up = uSignGo.z; vec3 col;
  if (vQ.z > 2.5) { float c = 1.0 - abs(u * 2.0 - 1.0); col = mix(uColor * 1.4, uStar, c * c) * c * c * (1.0 - y) * (1.0 - y) * 2.2 * vQ.w; }
  else if (vQ.z > 1.5) col = mix(uColor, uStar, 0.25) * up * (0.25 + 0.5 * y * y) * (0.6 + 0.8 * texture2D(uNoise, vec2(u * 0.6 + vQ.w * 0.37, y * 0.8 - uT * 1.7)).g);
  else {
    float reach = step(u, uSignGo.y), tip = smoothstep(0.12, 0.0, abs(u - uSignGo.y)) * (1.0 - up), rays = texture2D(uNoise, vec2(u * 1.7 + vQ.w * 0.31, y * 0.22 - uT * 1.9)).g, fine = texture2D(uNoise, vec2(u * 5.3 + vQ.w * 0.7, y * 0.35 - uT * 2.7)).b;
    float line = pow(1.0 - y, 3.0) * (1.1 + 0.5 * sin(uT * 27.0)), wall = pow(1.0 - y, 1.3) * (0.12 + 1.5 * smoothstep(0.42, 0.75, rays) * (0.4 + fine)); float g = mix(line * (1.0 - vQ.z), wall, up);
    col = mix(uColor * 1.5, uStar, clamp(g * 0.75 + tip * 0.6 - 0.1, 0.0, 1.0)) * (g + tip * (1.0 - y)) * reach;
  }
  gl_FragColor = vec4(col * uSignGo.w, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`], WALL = [/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
uniform sampler2D uLand; uniform vec4 uWall, uWallGap; uniform float uWallHigh; varying vec4 vQ; varying vec3 vW; varying float vHaze;
void main() {
  // position: x how far round, from one side of the gap to the other; y how far up (or across); z which sheet: 0 and 1 the wall, 2 its foot. uWall: its middle, how wide it is, how far up it is. uWallGap: which way the gap is, half as wide as it is (rad), how far the sand has run round (m)
  float x = position.x, y = position.y, a = uWallGap.x + uWallGap.y + x * (6.28319 - 2.0 * uWallGap.y), arc = a * uWall.z, foot = step(1.5, position.z), end = smoothstep(0.0, 0.09, x) * smoothstep(1.0, 0.91, x); vec2 d = vec2(sin(a), cos(a));
  float own = texture2D(uNoise, vec2((arc - uWallGap.z) * 0.55 + position.z * 0.4, uT * 0.35)).g, high = uWallHigh * uWall.w * (0.25 + 0.75 * end) * (0.8 + 0.6 * own), r = uWall.z + (position.z - 0.5) * 0.03 + y * (0.03 + 0.07 * own); if (foot > 0.5) r = uWall.z + (y - 0.5) * WIDE;
  vec2 p = uWall.xy + d * r; vW = vec3(p.x, texture2D(uLand, onMap(uWall.xy + d * uWall.z)).r + y * high, p.y); if (foot > 0.5) vW.y = texture2D(uLand, onMap(p)).r + 0.006;
  vQ = vec4(arc, y, position.z, end); vec4 mvPosition = viewMatrix * vec4(vW, 1.0); vHaze = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`, /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform vec4 uWall, uWallGap; uniform float uWallHot; uniform vec3 uDust, uSandC, uColor, uDawnRed, uDawnGold; varying vec4 vQ; varying vec3 vW; varying float vHaze;
void main() {
  #include <logdepthbuf_fragment>
  float y = vQ.y, run = vQ.x - uWallGap.z, lean = y * 0.16 * sign(uWallGap.w); vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vW, v = normalize(cameraPosition - vW);
  if (vQ.z > 1.5) { float c = 1.0 - abs(y * 2.0 - 1.0), k = uWall.w * vQ.w * (0.2 + 0.75 * smoothstep(0.2, 0.08, c)); gl_FragColor = vec4(uColor * 0.9 * k, 0.6 * k); }
  else {
    float a = texture2D(uNoise, vec2((run + lean) * 0.9 + vQ.z * 0.37, y * 0.42 - uT * 0.22)).g, b = texture2D(uNoise, vec2((run * 1.25 + lean) * 3.4, y * 1.5 - uT * 0.5 + vQ.z * 0.5)).b, f = a * 0.62 + b * 0.38;
    float cover = smoothstep(0.62 * y - 0.08, 0.2 + 0.56 * y, f) * smoothstep(1.0, 0.82, y) * mix(0.96, 0.7, vQ.z) * smoothstep(0.0, 0.3, vQ.w + 0.4 * (1.0 - y)) * min(1.0, uWall.w * 1.6);
    cover *= 1.0 - 0.72 * smoothstep(0.17, 0.05, length(cross(to, v))) * step(0.0, -dot(to, v));      // (thinner before the jelly, so it hides no one)
    vec3 sand = mix(uSandC * 0.5, mix(uSandC, uDust, 0.45) * 1.2, smoothstep(0.3, 0.72, f + 0.25 * y)) * (uSky * 0.6 + uMoon * (0.18 + 0.4 * b) + uJellyColor * uJellyLight * 0.5 / (dot(to, to) + 0.03));
    float low = exp(-y * 6.0); vec3 glow = uColor * (0.5 * low + 0.22 * smoothstep(0.55, 0.8, b)) + uWallHot * mix(uDawnRed, uDawnGold, b) * smoothstep(0.5, 0.78, b) * (0.35 + 0.9 * low);
    gl_FragColor = vec4(mix(sand + glow, hazeOf(-v), vHaze) * cover, cover);
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`], TRAILS = [/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec4 uTrail[${LONG * 2}]; varying vec3 vQ;
void main() {
  int i = int(position.y + 0.5), o = int(position.z + 0.5) * ${LONG}; vec4 t = uTrail[o + i]; vec3 a = uTrail[o + max(i - 1, 0)].xyz, b = uTrail[o + min(i + 1, ${LONG - 1})].xyz; float k = position.y / ${(LONG - 1).toFixed(1)}; vec3 side = cross(a - b, cameraPosition - t.xyz); side /= max(1e-6, length(side));
  vQ = vec3(position.x, k, max(0.0, t.w)); vec4 mvPosition = viewMatrix * vec4(t.xyz + side * position.x * 0.0075 * smoothstep(0.0, 0.2, k) * (1.0 - 0.8 * k), 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`, /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor, uDawnRed, uDawnGold; varying vec3 vQ;
void main() {
  #include <logdepthbuf_fragment>
  float c = 1.0 - vQ.x * vQ.x; vec3 col = mix(uColor * 0.8, mix(uDawnRed, uDawnGold, c * c), vQ.z) * c * c * smoothstep(0.0, 0.15, vQ.y) * (1.0 - vQ.y) * vQ.z * 0.7; gl_FragColor = vec4(col, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`];

export class NightmantleSand {
  constructor(world, home, model) {
    this.home = home; this.land = world.land; this.t = 0; this.next = 0; this.last = -9; this.busy = false; this.owed = 0;
    const v = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) }), U = this.uniforms = { ...world.uniforms, uPatch: v(0, 0, 0, 1), uSize: v(0.5, 0.5), uMound: v(), uCuts: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uCutWay: { value: new THREE.Vector2(0, 1) }, uPit: v(), uDish: v(), uDishBy: { value: new THREE.Vector2(1, 1) }, uHeap: { value: new THREE.Vector3() }, uEdge: { value: Array.from({ length: 13 }, (_, i) => new THREE.Vector2(front(i / 12), back(i / 12))) }, uPitT: { value: 0 }, uHot: { value: 0 }, uBeam: v(), uBeamTo: { value: new THREE.Vector3(0, 1, 0) }, uSign: { value: Array.from({ length: 6 }, () => new THREE.Vector2()) }, uSignAt: v(), uSignGo: v(), uWall: v(), uWallGap: v(), uWallHigh: { value: 0 }, uWallHot: { value: 0 }, uTrail: { value: Array.from({ length: LONG * 2 }, () => new THREE.Vector4()) }, uColor: { value: new THREE.Color() }, uNow: { value: 0 },
      uDust: { value: lit('coast-dust', '#b3a9ae') } };
    for (const n of ['uDawnRed', 'uDawnGold', 'uMark', 'uStar']) U[n] = model.uniforms[n];
    const g = new THREE.BufferGeometry(), P = [], ix = [], W = GRID + 1; for (let i = 0; i <= GRID; i++) for (let j = 0; j <= GRID; j++) { P.push(j / GRID * 2 - 1, 0, i / GRID * 2 - 1); if (i && j) { const k = i * W + j; ix.push(k - W - 1, k - 1, k, k - W - 1, k, k - W); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => +(i % 3 === 1)), 3)); g.setIndex(ix);
    const mesh = (geometry, material, name, order) => { const m = new THREE.Mesh(geometry, material); m.name = name; m.frustumCulled = m.visible = false; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; model.holder.add(m); return m; };
    this.heaps = mesh(g, sandMaterial(U, { name: 'nightmantle heaps', vertexShader: HEAPS, defines: { RUN: 1 }, flow: STILL, transparent: true, depthWrite: false }), 'nightmantle heaps', -3);
    this.hollow = mesh(g, new THREE.ShaderMaterial({ name: 'nightmantle hollow', uniforms: U, vertexShader: HOLLOW[0], fragmentShader: HOLLOW[1], transparent: true, depthWrite: false }), 'nightmantle hollow', -2);
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.instanceCount = MOST;
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(MOST * 12).fill(-99), 12).setUsage(THREE.DynamicDrawUsage); ['aFrom', 'aGo', 'aWhat'].forEach((n, i) => q.setAttribute(n, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4)));
    this.grains = mesh(q, new THREE.ShaderMaterial({ name: 'nightmantle grains', uniforms: U, vertexShader: FLY[0], fragmentShader: FLY[1], transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 'nightmantle grains', 4);
    const glowing = (name, vertexShader, fragmentShader) => new THREE.ShaderMaterial({ name, uniforms: U, vertexShader, fragmentShader, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const sheets = (list) => { const at = [], ix = []; for (const [nu, nv, f] of list) { const k0 = at.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { at.push(...f(i / nu, j / nv, i)); if (i && j) { const k = k0 + i * (nv + 1) + j; ix.push(k - nv - 2, k - 1, k, k - nv - 2, k, k - nv - 1); } } } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); b.setIndex(ix); return b; };
    this.beam = mesh(sheets([[30, 2, (u, w) => [w * 2 - 1, u, 2]], [30, 12, (u, w) => [w, u, 1]], [30, 8, (u, w) => [w, u, 0]]]), glowing('nightmantle beam', ...BEAM), 'nightmantle beam', 5);      // (its light on the ground, the glow round it, its heart)
    this.signs = mesh(sheets([0, 1, 2, 3, 4].flatMap((i) => [...[1, 1, 4].map((up, k) => [10, up, (u, w) => [i + u * 0.9999, w, k]]), ...[3, 4].map((k) => [2, 3, (u, w) => [i + 0.01 + u * 0.98, w, k]])])), glowing('nightmantle sign', ...SIGN), 'nightmantle sign', 5);
    this.walls = mesh(sheets([...[0, 1].map((k) => [48, 5, (u, w) => [u, w, k]]), [48, 2, (u, w) => [u, w, 2]]]), glowing('nightmantle wall', WALL[0].replace('WIDE', CONTENT.elites.nightmantle.skills.undertow.wide.toFixed(3)), WALL[1]), 'nightmantle wall', 3);
    this.trails = mesh(sheets([0, 1].map((s) => [LONG - 1, 1, (_u, w, i) => [w * 2 - 1, i, s]])), glowing('nightmantle trails', ...TRAILS), 'nightmantle trails', 4); this.speed = [0, 0];
  }
  // the dawn, from its mouth along `yaw`, `len` m; `on` 0..1 how far it has got and how strong; pour(null): none
  pour(from, yaw = 0, len = 0, on = 0) { const U = this.uniforms; if (from) { U.uBeam.value.set(from.x, from.y, from.z, on); U.uBeamTo.value.set(sin(yaw), cos(yaw), len); } else U.uBeam.value.w = 0; this.beam.visible = U.uBeam.value.w > 0.01; }
  // its constellation `A` ({ x, z, corners }): how far its stars have fallen (1 the first of them), light has run between them, and it has gone up; how bright. sign(null): none
  sign(A, fell, ran, up, bright) { this.signs.visible = !!A; if (!A) return; const U = this.uniforms; for (let i = 0; i < 6; i++) U.uSign.value[i].copy(A.corners[i % 5]); U.uSignAt.value.set(this.home.x + A.x, this.home.z + A.z, 0.125, 0); U.uSignGo.value.set(fell, ran, up, bright); }
  // the wall round `A` ({ x, z }), `r` wide, `up` 0..1 of `high`: its gap toward `gap`, `half` rad to each side, the sand in it `ran` m round by now; hot: the dawn is in it. wall(null): none
  wall(A, r, up, gap, half, ran, high, hot) { this.walls.visible = !!A && up > 0.01; if (!A) return; const U = this.uniforms; U.uWallGap.value.set(gap, half, ran, ran - U.uWallGap.value.z); U.uWall.value.set(this.home.x + A.x, this.home.z + A.z, r, up); U.uWallHigh.value = high; U.uWallHot.value = hot; }
  // where its wingtips are now; k: how bright what they leave may be
  trail(tips, dt, k) { if (!(dt > 0)) return; const T = this.uniforms.uTrail.value; let any = false; for (let s = 0; s < 2; s++) { const o = s * LONG, p = tips[s], a = T[o]; const v = Math.min(3, a.w < 0 ? 0 : Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z) / dt); for (let i = LONG - 1; i > 0; i--) T[o + i].copy(T[o + i - 1]); this.speed[s] += (Math.max(0, Math.min(1, (v - 0.75) / 0.9)) * k - this.speed[s]) * (1 - Math.exp(-14 * dt)); a.set(p.x, p.y, p.z, this.speed[s]); for (let i = 0; i < LONG; i++) if (T[o + i].w > 0.02) any = true; } this.trails.visible = any; }
  dispose() { for (const m of [this.heaps, this.hollow, this.grains, this.beam, this.signs, this.walls, this.trails]) { m.geometry.dispose(); m.material.dispose(); } }
  reset() { const U = this.uniforms; this.data.array.fill(-99); this.data.needsUpdate = true; this.last = -9; this.t = 0; U.uMound.value.z = U.uPit.value.z = U.uDish.value.z = U.uHeap.value.z = 0; for (const c of U.uCuts.value) c.w = 0; for (const t of U.uTrail.value) t.w = -1; this.speed.fill(0); this.trails.visible = false; this.pour(null); this.sign(null); this.wall(null); this.show(); }
  // where the patch lies (x, z from its spot), which way, and half its width and length
  lay(x, z, yaw, wide, long) { const U = this.uniforms; U.uPatch.value.set(this.home.x + x, this.home.z + z, sin(yaw), cos(yaw)); U.uSize.value.set(wide, long, 0, 0); }
  // one grain (0), puff of dust (1) or mote of dawn (2), from a place in the world
  fly(what, x, y, z, vx, vy, vz, life, size) { const i = this.next * 12, a = this.data.array; this.next = (this.next + 1) % MOST; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = this.t; a[i + 4] = vx; a[i + 5] = vy; a[i + 6] = vz; a[i + 7] = life; a[i + 8] = size; a[i + 9] = what; a[i + 10] = this.land.at(x, z); a[i + 11] = random(); this.last = Math.max(this.last, this.t + life); this.data.needsUpdate = true; }
  // `n` grains out of a round patch of ground, thrown up and outward
  spray(x, z, r, n, up, out, dust = 0) { for (let i = 0; i < n + dust; i++) { const a = random() * 6.283, d = r * Math.sqrt(random()), s = sin(a), c = cos(a), X = this.home.x + x + s * d, Z = this.home.z + z + c * d, y = this.land.at(X, Z), k = 0.4 + 0.6 * random(); if (i < n) this.fly(0, X, y + 0.004, Z, s * out * k, up * k, c * out * k, 0.55 + 0.6 * up * k, 0.0026 + 0.0012 * random()); else this.fly(1, X, y + 0.02, Z, s * out * k, up * 0.25 * k, c * out * k, 1 + 0.6 * random(), 0.055 + 0.045 * random()); } }
  show() { const U = this.uniforms, cut = Math.max(U.uCuts.value[0].w, U.uCuts.value[1].w), low = Math.max(cut, U.uPit.value.z, U.uDish.value.z * 20); this.hollow.visible = low > 0.01; this.heaps.visible = low > 0.01 || U.uMound.value.z > 0.001 || U.uHeap.value.z > 0.001; this.grains.visible = this.t < this.last; }
  update(dt) { this.t += dt; const U = this.uniforms; U.uNow.value = this.t; U.uPitT.value += dt * U.uPit.value.z; for (const c of U.uCuts.value) if (c.w > 0 && !this.cutting) c.w = Math.max(0, c.w - dt * 1.1); this.show(); }
}
