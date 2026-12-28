// The Nightmantle's body: the Morrowstrand's manta ray (its fight is src/nightmantle.js, its numbers content/elites.kdl).
//
// 70 cm from wingtip to wingtip. It has swallowed the dawn: that shows down its throat behind its teeth, through ten gill slits and in the seams of the mother-of-pearl that has grown over
// its head and shoulders, and leaks out of it with every wound, until its wings are torn and burn along the tears; and it keeps the last stars on its back. Two draws:
//   skin    all of it, one mesh that never changes (its shape: src/nightmantle-sculpt.js). The vertex shader bends it: each wing along a line worked out here from where the beat was a
//           moment ago (`past`), so the tips trail the roots and the back edge trails the front, and ripples; its head turns on its neck; the tail lies along where its root has lately
//           been. Above the sand, whatever would go into it lies along it instead (firm)
//   shade   its shadow on the ground, in its own shape, which says where it is and how high; and the light it lets fall
// Nothing is allocated per frame. `pose` (REST) is what it is doing at one moment.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { HEAD, LIGHT, FOOT } from './coast-walk.js';
import { LOOK } from './look.js';
import { frame, smooth } from './barrowback-model.js';
import { HALF, TAIL, back, front, sculpt, twist } from './nightmantle-sculpt.js';

const TAU = Math.PI * 2, { sin, cos, exp, abs, min, max, floor, PI, pow, sqrt } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const V = () => new THREE.Vector3();

// One moment of it. Lengths in metres, angles in radians.
export const REST = {
  x: 0, y: 0.16, z: 0, yaw: 0, pitch: 0, roll: 0,        // the middle of it: where (from its spot; y over the ground there), which way, nose up, on its right side
  flap: 0.1, curl: 0.3, asym: 0,                         // the wings: raised at the tips (PI/2: shut over its back), the tips curled up further, the right one higher than the left
  arch: 0, mouth: 0.12, lobe: 0.3,                       // nose and tail bent up; mouth open; the horns beside it: 0 spread out ahead .. 1 rolled in under it
  dawn: 0.6, right: 1, left: 1, gx: 0, gy: 0,            // how brightly it burns inside; its eyes open; where they look (ahead, up)
  ty: 0, tl: 0.05, lie: 0,                               // the tail: swung aside, lifted; 1 where it lies on the ground, and drapes over it
  bend: 0, nod: 0, scowl: 0.35, bristle: 1,              // its head turned to its right, and up; its brows down over its eyes; its thorns up (0: none)
  rip: 1, firm: 1,                                       // how much its wings' back edges ripple; 1: nothing of it goes into the sand (0: it is digging)
};
const TRAIL = ['yaw', 'pitch', 'flap', 'asym', 'curl', 'ty', 'tl'], HIST = 96;
export const STEPS = 14, LINKS = 16, STARS = 7;
export { front, back };

export const BIG = [[-0.17, 0.02], [0.2, 0.012], [-0.06, 0.045], [0.09, -0.04], [-0.235, -0.03], [0.265, -0.045], [0.015, -0.075]];      // the seven it can shake off: [across, along] (m), lit in this order

// ------------------------------------------------------------------ shaders
const BEND = /* glsl */`
uniform mat4 uBody; uniform vec3 uWing[${(STEPS + 1) * 4}], uTail[${LINKS}]; uniform vec4 uPose, uMove, uMore;      // uPose: mouth, horns, arch, lying. uMove: head turned, head up, brows down, thorns. uMore: ripple, firm, breath
uniform sampler2D uLand;
float landAt(vec2 p) { return texture2D(uLand, onMap(p)).r; }
vec3 wingAt(float side, float s, float c) { float f = clamp(s, 0.0, 0.9999) * ${STEPS.toFixed(1)}; int i = int(f), o = side > 0.0 ? 0 : ${(STEPS + 1) * 2}; float k = fract(f); return mix(mix(uWing[o + i + ${STEPS + 1}], uWing[o + i + ${STEPS + 2}], k), mix(uWing[o + i], uWing[o + i + 1], k), c); }
`;
// (what the points say of themselves: src/nightmantle-sculpt.js)
const VERTEX = /* glsl */`
${HEAD}
attribute vec4 aMouth, aHow, aOn, aGrow;
varying vec4 vOnIt; varying vec3 vKind;
${BEND}
vec2 turn_(vec2 v, float a) { float s = sin(a), c = cos(a); return vec2(v.x * c + v.y * s, v.y * c - v.x * s); }
void main() {
  float kind = aHow.x, side = aHow.y, s = aHow.z, c = aHow.w, thorn = step(8.5, aOn.z); vec3 p = position + aMouth.xyz * mix(uPose.x, uMove.z, aMouth.w), n = normal, at, grow = aGrow.xyz * uMove.w * (1.0 + 0.12 * thorn * sin(uT * 7.0 + aOn.y * 40.0) * max(0.0, uMove.w - 1.0));
  if (kind > 0.5 && kind < 1.5) {
    float f = min(s, 0.9999) * ${(LINKS - 1).toFixed(1)}; int i = int(f); float k = fract(f); vec3 along = normalize(mix(uTail[i + 1] - uTail[i], uTail[min(i + 2, ${LINKS - 1})] - uTail[min(i + 1, ${LINKS - 2})], smoothstep(0.3, 1.0, k) * 0.5)), X = normalize(cross(vec3(0.0, 1.0, 0.0), along) + 1e-5), Y = cross(along, X); p += grow;
    at = mix(uTail[i], uTail[i + 1], k) + X * p.x + Y * p.y; n = X * n.x + Y * n.y;
  } else {
    float neck = smoothstep(-0.03, 0.115, position.z);
    if (kind < 0.5) {
      vec3 w = wingAt(side, s, c), a = wingAt(side, s, 1.0), b = wingAt(side, s, 0.0); float cs = cos(w.z), sn = sin(w.z), nx = n.x * side, free = (1.0 - c) * (1.0 - c) * smoothstep(0.12, 0.55, s); neck *= smoothstep(0.42, 0.14, s);
      w.y += uMore.x * (0.0085 * free * sin(uT * 6.5 - s * 13.0 + side) + 0.004 * (1.0 - c) * s * sin(uT * 3.1 + s * 6.0 + side * 2.0)); p.y *= 1.0 + 0.09 * uMore.z * smoothstep(0.4, 0.05, s) * step(p.z, 0.09); float gx = grow.x * side; p.y += grow.y;
      p = vec3(side * (w.x + cs * gx - sn * p.y), w.y + sn * gx + cs * p.y, p.z + grow.z); n = vec3(side * (nx * cs - n.y * sn), nx * sn + n.y * cs, n.z); n.z -= (a.y - b.y) * 8.0 * n.y * s * smoothstep(1.0, 0.7, s);
    } else { p += grow; if (kind < 2.5) { float u = s * s, in_ = uPose.y; p.x -= side * 0.036 * in_ * u; p.y -= 0.03 * in_ * u; p.z -= 0.05 * max(0.0, in_ - 0.4) * u; n.xz = mat2(cos(in_ * u), side * sin(in_ * u), -side * sin(in_ * u), cos(in_ * u)) * n.xz; } }
    p.xz = turn_(p.xz - vec2(0.0, 0.01), uMove.x * neck) + vec2(0.0, 0.01); n.xz = turn_(n.xz, uMove.x * neck); p.yz = turn_(p.yz - vec2(0.0, 0.01), uMove.y * neck) + vec2(0.0, 0.01); n.yz = turn_(n.yz, uMove.y * neck);
    p.y += uPose.z * p.z * abs(p.z) * (p.z > 0.0 ? 1.0 : -1.0); n.z -= 2.0 * uPose.z * abs(p.z) * (p.z > 0.0 ? 1.0 : -1.0) * n.y;
    at = (uBody * vec4(p, 1.0)).xyz; n = mat3(uBody) * n;
  }
  float ground = landAt(at.xz), hold = max(uPose.w, uMore.y), rest = ground + 0.003 + max(0.0, position.y + grow.y) * 0.9; at.y = mix(at.y, max(at.y, rest), hold);      // (it lies over the bumps, never in them)
  vN = normalize(n); vTint = vec3(1.0); vOnIt = aOn; vKind = vec3(kind, side, aGrow.w); stand(at, ground, 0.1, -9.0);
}`;
const FRAGMENT = /* glsl */`
${LIGHT}
uniform vec3 uTop, uTopLit, uBelly, uDark, uPlain, uPlainBelly, uPearl, uDawnRed, uDawnGold, uMark, uStar, uBig[${STARS}]; uniform vec4 uIs, uGlows, uEyes, uMove;      // uIs: sick, the line it heals along, leaking, white when hit. uGlows: its gills, its throat, its stars, its rim
varying vec4 vOnIt; varying vec3 vKind;
vec2 dots(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float sky_(vec2 q, float size, float most) { vec2 c = floor(q), h = dots(c), o = fract(q) - 0.5 - (h - 0.5) * 0.6; float on = step(1.0 - most, dots(c + 31.0).x); return on * smoothstep(size, 0.0, length(o)) * (0.45 + 0.55 * h.y) * (0.75 + 0.25 * sin(uT * (1.0 + 3.0 * h.x) + h.y * 40.0)); }
// how a surface leans whose height over the skin is h (m), from how h changes from one pixel to the next
vec3 leaning(vec3 n, float h) { vec3 a = dFdx(vAt), b = dFdy(vAt), r = cross(b, n), t = cross(n, a); float d = dot(a, r); return normalize(abs(d) * n - sign(d) * (dFdx(h) * r + dFdy(h) * t) + 1e-12 * n); }
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), eye = normalize(cameraPosition - vAt); if (!gl_FrontFacing) n = -n;
  float kind = vKind.x, sick = uIs.x * smoothstep(uIs.y - 0.08, uIs.y + 0.02, vOnIt.w), edge = uIs.x * step(0.0, uIs.y) * smoothstep(0.07, 0.0, abs(vOnIt.w - uIs.y)); vec3 col;
  if (kind > 2.5) {      // an eye: a coal behind a slit; well, black glass with a pale ring. A lid over it, slanting down to its nose when it scowls
    vec3 e = vOnIt.xyz; float open_ = vKind.y > 0.0 ? uEyes.x : uEyes.y; vec2 look = uEyes.zw * 0.4, q = vec2(e.z, e.y) - look; float r = length(q * vec2(0.8, 1.05)), on = step(-0.1, e.x), ring = smoothstep(0.62, 0.52, r) * smoothstep(0.3, 0.38, r) * on, slant = uMove.z * (0.32 * e.z + 0.18) * sick, lid = smoothstep(-0.05, 0.05, max(e.y - open_ * 1.02 + slant, -e.y - open_ * 1.02 + 0.1 * sick));
    float slit = smoothstep(0.05, 0.11, abs(q.x) + 0.09 * q.y * q.y), spoke = texture2D(uNoise, vec2(atan(q.y, q.x) * 0.9, r * 0.25)).g; vec3 coal = mix(uDawnGold * 1.5, uDawnRed * 0.75, smoothstep(0.08, 0.62, r)) * (0.55 + 0.9 * spoke) * smoothstep(0.86, 0.6, r) * slit * (1.0 + 0.8 * uIs.z);
    col = vec3(0.012, 0.014, 0.022) + mix(ring * uPlainBelly * 0.16, coal, sick) * on + 0.9 * pow(max(0.0, dot(n, normalize(eye + vec3(0.2, 0.8, 0.1)))), 70.0);
    col = mix(col, mix(uPlain, uTopLit * 0.7, sick) * lightOn(n, 1.0, 0.0), lid); gl_FragColor = vec4(mix(col + uIs.w, hazeOf(-eye), hazeAt(length(cameraPosition - vAt))), 1.0);
  } else if (vOnIt.z > 8.5) {      // a thorn or a tooth: mother-of-pearl, dark at its root, worn bright at its point, the light in it when it is hurt
    float u = vOnIt.x, grain = texture2D(uNoise, vec2(vOnIt.y * 7.0, u * 0.6)).g, skin = 0.5 + 0.5 * sin(u * 9.0 + vOnIt.y * 40.0 + dot(eye.xz, vec2(3.0, 2.0)));
    col = mix(uTop * 1.6, uPearl * mix(vec3(1.05, 0.82, 0.98), vec3(0.78, 1.0, 1.05), skin), smoothstep(0.02, 0.6, u)) * (0.6 + 0.55 * grain); vec3 lit_ = shown(col, n, 1.1);
    lit_ += uDawnRed * smoothstep(0.55, 0.0, u) * min(uGlows.x, 1.2) * (0.06 + 0.3 * uIs.z) + uMark * pow(1.0 - abs(dot(n, eye)), 3.0) * uGlows.w * 0.35; gl_FragColor = vec4(lit_ + uIs.w, 1.0);
  } else {
    vec2 q = vOnIt.xy; float up = vOnIt.z, cave = smoothstep(1.4, 2.4, up) * smoothstep(0.0, 0.3, uGlows.y + 0.3), back_ = smoothstep(-0.25, 0.25, up) * (1.0 - cave), ax = abs(q.x), out_ = ax / 3.5, of_ = step(kind, 0.5);
    vec4 a = texture2D(uNoise, q * 0.11 + 0.2), b = texture2D(uNoise, q * 0.43), c = texture2D(uNoise, q * 1.9), f = texture2D(uNoise, q * vec2(4.3, 3.7)); float ang = atan(q.y + 2.6, ax + 0.4), fibre = texture2D(uNoise, vec2(ang * 2.6, ax * 0.05 + sign(q.x) * 0.3)).g, web = smoothstep(0.25, 0.42, out_) * step(kind, 0.5), skin_ = mix(0.3, 1.0, step(kind, 0.5));      // (its wings are strung from its shoulders like a fan)
    // its back edge is torn: ragged, split between the rays; and with every wound holes open in its wings, and burn round their rims
    float leak = uIs.z, ray = ang * 15.0 + sign(q.x) * 3.7, cell = dots(vec2(floor(ray), 7.0)).x, ragged = (0.05 + 0.32 * smoothstep(0.5, 0.75, texture2D(uNoise, vec2(q.x * 0.19 + 0.13, 0.37)).r) + 0.1 * (c.r - 0.3)) * mix(0.18, 1.0 + 0.8 * leak, sick) * smoothstep(0.1, 0.25, out_);
    float split_ = vKind.z + 9.0 * step(cell, mix(0.86, 0.45, leak) + 0.2 * (1.0 - sick)), long_ = (0.35 + 1.1 * fract(cell * 17.0)) * (0.7 + 0.6 * leak) * smoothstep(0.99, 0.72, out_), gap = abs(fract(ray) - 0.5 + 0.12 * (b.g - 0.5)) - 0.1 * (1.0 - split_ / long_);
    float hole = texture2D(uNoise, q * vec2(0.16, 0.21) + 0.41).g + 0.1 * (c.g - 0.5) - mix(0.98, 0.665, smoothstep(0.25, 1.0, leak)) - 0.5 * smoothstep(0.34, 0.24, out_) - 0.5 * smoothstep(0.86, 0.96, out_); float rip = min(min((vKind.z - ragged) * 0.6, split_ < long_ ? gap * 0.7 : 9.0), sick > 0.5 ? -hole * 1.6 : 9.0);
    if (of_ > 0.5 && rip < 0.0) discard;
    // mother-of-pearl grown over its skull and shoulders, in plates; the light shows between them
    float crust = smoothstep(0.12, 0.3, smoothstep(1.75, 0.55, ax + 0.45 * abs(q.y - 0.3)) + 0.55 * (b.r - 0.5)) * smoothstep(0.1, 0.45, up) * (1.0 - cave) * sick * step(kind, 2.5), seam = 1.0, plate = 0.0, which = 0.0;
    if (crust > 0.01) { vec2 g = vec2(ax * 2.9, q.y * 2.3 - ax * 0.9) + 0.35 * (b.gb - 0.5), i = floor(g), o = fract(g); float d1 = 9.0, d2 = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 k = vec2(float(x), float(y)), h = dots(i + k); float d = length(k + 0.15 + 0.7 * h - o); if (d < d1) { d2 = d1; d1 = d; which = h.x; } else d2 = min(d2, d); } seam = smoothstep(0.02, 0.16, d2 - d1); plate = seam * (1.0 - 0.45 * d1); crust *= step(0.22, which + 0.35 * (a.g - 0.3)); }
    // how high it stands: leather and grit, the rays, the plates, old scars, the flaps of its gills
    float strings = pow(0.5 + 0.5 * sin(ang * 102.0 + 2.0 * b.r), 2.0), wrinkle = 1.0 - abs(b.g - 0.5) * 2.0, scar = smoothstep(0.05, 0.0, abs(q.y - 0.55 * ax + 0.5 + 0.12 * (b.a - 0.5) - 0.5 * step(q.x, 0.0))) * smoothstep(0.7, 0.9, ax) * smoothstep(2.2, 1.7, ax) * back_ * of_ + smoothstep(0.04, 0.0, abs(q.y + 0.9 * ax - 1.3 + 0.1 * (b.g - 0.5))) * step(q.x, 0.0) * smoothstep(0.8, 1.1, ax) * smoothstep(1.9, 1.5, ax) * back_ * of_;
    float gx = ax - (0.42 + 0.1 * sin(q.y * 2.2)), slit = 0.0, flap = 0.0; for (int k = 0; k < 5; k++) { float d = q.y - (0.62 - 0.21 * float(k)) - 0.55 * gx * gx - 0.1 * gx, w = 0.036 * (1.0 - smoothstep(0.1, 0.22, abs(gx))), in_ = smoothstep(0.23, 0.17, abs(gx)); slit = max(slit, smoothstep(w, w * 0.3, abs(d)) * in_); flap = max(flap, smoothstep(0.17, 0.03, d) * step(0.0, d) * in_); }
    float belly = 1.0 - back_, far_ = length(fwidth(q)), fine_ = smoothstep(0.02, 0.006, far_), h = 0.0011 * strings * web * smoothstep(1.0, 0.8, out_) + 0.0012 * wrinkle * (1.0 - 0.6 * web) + (0.0007 * c.g + 0.00028 * f.r) * fine_ + 0.0034 * crust * plate - 0.0012 * scar + 0.0032 * flap * belly * of_;
    vec3 smooth_ = n; skin_ *= mix(1.0, 0.35, smoothstep(0.006, 0.022, far_)); n = leaning(n, h * skin_ * (1.0 - cave)); float rim = pow(1.0 - abs(dot(mix(smooth_, n, 0.35), eye)), 4.5) * (0.5 + 0.8 * strings * web + 0.4 * c.g);
    // sick: night over it, and mother-of-pearl growing in its skin. Well: slate, and a white belly with a few spots of its own
    float blot = smoothstep(0.6, 0.68, b.r * 0.6 + a.g * 0.4 + 0.08 * (c.g - 0.5)), low = 0.55 + 0.6 * mix(wrinkle, strings, web) + 0.35 * (f.r - 0.5); vec3 night = mix(uTop, uTopLit, clamp(0.3 + 0.9 * (a.r - 0.5) + 0.8 * (fibre - 0.5) + 0.35 * strings * web, 0.0, 1.0)) * low, under = uBelly * (0.7 + 0.5 * b.g) * low * mix(1.0, 0.4, smoothstep(0.3, 0.9, out_)) * (1.0 - 0.7 * blot);
    vec3 slate = uPlain * (0.7 + 0.35 * a.r + 0.35 * fibre) * mix(1.0, low, 0.5), white = uPlainBelly * (0.85 + 0.25 * b.g); white = mix(white, uPlain * 0.6, max(smoothstep(0.6, 1.0, out_), 0.85 * blot * smoothstep(0.55, 0.25, out_)));
    float hook = smoothstep(0.25, 0.6, ax + 0.7 * (b.g - 0.5)) * smoothstep(1.8, 0.8, ax) * smoothstep(0.1, 0.45, q.y - 0.12 * ax + 0.6 * (b.r - 0.5)) * smoothstep(1.05, 0.65, q.y + 0.1 * ax);      // (the pale marks a manta has on its shoulders)
    slate = mix(slate, uPlainBelly * 0.62, hook * 0.75); col = mix(mix(white, slate, back_), mix(under, night, back_), sick); col = mix(col, mix(uBelly, uPlainBelly * 0.5, 0.3) * 0.9, scar * 0.55);
    float hue = 0.5 + 0.5 * sin(which * 9.0 + b.r * 14.0 + dot(eye.xz, vec2(4.0, 3.0))); vec3 nacre = uPearl * mix(vec3(1.0, 0.68, 0.98), vec3(0.62, 0.92, 1.05), hue) * (0.24 + 0.2 * mix(0.5, c.g, 0.4 + 0.6 * fine_) + 0.24 * which) * (1.0 - 0.35 * leak); col = mix(col, nacre * mix(0.12, 1.0, seam), crust * 0.85);
    // down its throat
    col = mix(col, mix(uDark, uDark * 0.3, smoothstep(1.8, 5.0, up)), cave);
    vec3 lit_ = shown(col, n, (0.75 + 0.7 * crust) * (0.5 + 0.7 * mix(0.5, c.b, fine_)));
    // the dawn in it: ten slits, its throat, between its plates, and the red of it through its skin; where it is hurt it cracks open and lets more out
    float heart = exp(-dot(q - vec2(0.0, 0.45), q - vec2(0.0, 0.45)) * 1.1), burn = uGlows.x; vec3 warm = mix(uDawnRed, uDawnGold, clamp(0.25 + 0.6 * leak + 0.5 * (c.r - 0.5), 0.0, 1.0));
    lit_ *= 1.0 - 0.85 * slit * belly * of_ * max(sick, 0.5); vec3 glow = warm * slit * belly * of_ * burn * 2.0 + uDawnRed * heart * belly * burn * 0.16 + uDawnRed * exp(-ax * 2.2) * smoothstep(1.5, 0.6, q.y) * smoothstep(-0.6, 0.6, q.y) * back_ * burn * 0.05;
    glow += mix(uDawnRed, uDawnGold, 0.5 * leak) * crust * pow(1.0 - seam, 2.0) * min(burn, 1.6) * (0.5 + 0.5 * leak) * (0.55 + 0.45 * sin(uT * 2.6 - ax * 3.0 - q.y * 2.0));
    float ribs = 0.25 + 0.75 * smoothstep(0.25, 0.8, abs(fract(q.x * 9.0) - 0.5) * 2.0); glow += cave * mix(uDawnRed, uDawnGold, 0.55 * smoothstep(3.0, 5.6, up)) * pow(smoothstep(1.7, 5.4, up), 1.5) * ribs * uGlows.y * 1.9;
    float torn = smoothstep(0.0, 0.3, leak * 1.3 - 0.45 * out_ - 1.1 * texture2D(uNoise, q * 0.07 + 0.6).r + 0.12) * of_ * (1.0 - cave), crackle = abs(texture2D(uNoise, q * 0.1 + 0.37 + 0.02 * b.rg).g - 0.5), crack = smoothstep(0.03, 0.0, crackle) * torn; glow += (mix(uDawnRed, uDawnGold, crack * crack) * crack * 1.2 + uDawnRed * smoothstep(0.13, 0.0, crackle) * torn * 0.14) * sick * (1.0 - 0.75 * crust) * (0.75 + 0.25 * sin(uT * 2.2 + q.x * 3.0));
    float ember = of_ * sick * smoothstep(0.075 + 0.06 * leak, 0.0, rip) * smoothstep(0.12, 0.5, leak) * (0.6 + 0.4 * sin(uT * 5.0 + q.x * 7.0 + c.r * 6.0)); glow += mix(uDawnRed, uDawnGold, ember) * ember * 1.7; lit_ *= 1.0 - 0.75 * of_ * smoothstep(0.1, 0.0, rip) * sick;
    // light from behind it shows through its wings, but for the rays
    glow += (uSky * 0.22 + uMoon * 0.1 + uDawnRed * 0.12 * leak) * mix(uBelly, uDawnRed, 0.35) * web * (1.0 - 0.75 * strings) * smoothstep(0.45, 0.85, out_) * of_;
    // the night it saved, on its back
    float keep = smoothstep(1.0, 0.85, out_) * smoothstep(0.2, 0.8, up) * step(up, 1.4) * sick * uGlows.z * (1.0 - 0.8 * crust), milky = smoothstep(0.5, 0.75, a.g * 0.6 + b.a * 0.4) * keep * web; glow += uStar * keep * (sky_(q * 3.1, 0.12, 0.16) * 1.6 + sky_(q * 6.7 + 9.0, 0.16, 0.24) * 0.8 + sky_(q * 13.0 + 3.0, 0.22, 0.3) * 0.35) + uMark * milky * 0.09;
    if (keep > 0.0) for (int k = 0; k < ${STARS}; k++) { vec2 d = q - uBig[k].xy; float r2 = dot(d, d); glow += uBig[k].z * keep * (uStar * exp(-r2 * 900.0) * 3.0 + uMark * exp(-r2 * 60.0) * 1.1); }
    col = lit_ + glow + mix(uSky * 0.35, uMark, 0.62 * sick) * rim * uGlows.w * mix(0.45, 1.0, sick) + edge * mix(uDawnGold, uPearl, 0.4) * 0.9;
    gl_FragColor = vec4(col + uIs.w, 1.0);
  }
${FOOT}`;
// its shadow: its own outline laid on the ground under it, softer the higher it is, with the light out of its throat in the middle
const SHADE = [/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
attribute vec4 aHow; varying vec3 vShade; uniform float uSoft;
${BEND}
void main() {
  vec3 w = wingAt(aHow.x, min(aHow.y, 1.0), aHow.z), at = (uBody * vec4(aHow.x * w.x * (1.0 + 0.6 * uSoft * aHow.w), w.y, position.z * (1.0 + uSoft * aHow.w), 1.0)).xyz; float ground = landAt(at.xz), high = at.y - ground;
  vShade = vec3(1.0 - aHow.w, smoothstep(-0.03, 0.02, high) / (1.0 + 2.2 * max(0.0, high - 0.05)), exp(-(w.x * w.x + position.z * position.z) * 130.0) * (1.0 - aHow.w)); vec4 mvPosition = viewMatrix * vec4(at.x, ground + 0.0045, at.z, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`, /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec4 uIs, uGlows; uniform vec3 uDawnRed; uniform float uDeep; varying vec3 vShade;
void main() {
  #include <logdepthbuf_fragment>
  float a = smoothstep(0.0, 1.0, vShade.x) * vShade.y * uDeep; vec3 warm = uDawnRed * vShade.z * vShade.y * min(0.16, 0.02 * uGlows.x + 0.05 * uGlows.y + 0.1 * uIs.z * uIs.x);
  gl_FragColor = vec4(warm, a);
}`];

const _A = { F: V(), R: V(), U: V(), f: V(), r: V(), at: V() }, _p = V(), _q = V();

export class NightmantleModel {
  // world: the stage it lives in (its uniforms and land); home: its spot
  constructor(world, home) {
    this.home = home.clone(); this.land = world.land; this.t = 0; this.pose = { ...REST }; this.head = 0; this.q = {}; this.past = Array.from({ length: HIST }, () => ({ t: -1 }));
    this.sick = 1; this.line = -1; this.leak = 0; this.stars = new Float32Array(STARS); this.floor = home.y;                 // (floor: how high the ground is that it is over: its fight says)
    const c = (n, d) => ({ value: lit(n, d) }), v4 = () => ({ value: new THREE.Vector4() }), arr = (n) => ({ value: Array.from({ length: n }, V) });
    this.uniforms = { ...world.uniforms, uBody: { value: new THREE.Matrix4() }, uWing: arr((STEPS + 1) * 4), uTail: arr(LINKS), uPose: v4(), uMove: v4(), uMore: v4(), uIs: v4(), uGlows: v4(), uEyes: v4(), uBig: { value: BIG.map(([x, z]) => new THREE.Vector3(x * 10, z * 10, 0)) }, uSoft: { value: 0.3 }, uDeep: { value: LOOK.num('nightmantle-shade', 0.6) },
      uTop: c('nightmantle-back', '#141629'), uTopLit: c('nightmantle-back-lit', '#2c2a52'), uBelly: c('nightmantle-belly', '#5b5578'), uDark: c('nightmantle-gum', '#3a1c22'), uPlain: c('nightmantle-well', '#5c6674'), uPlainBelly: c('nightmantle-belly-well', '#e2e2dc'), uPearl: c('coast-corrupt', '#f0e2cc'),
      uDawnRed: c('nightmantle-dawn', '#ff6a45'), uDawnGold: c('nightmantle-dawn-hot', '#ffc27a'), uStar: c('nightmantle-star', '#dfe8ff'), uMark: c('nightmantle-edge', '#a24bff') };
    this.holder = new THREE.Group(); this.holder.name = 'nightmantle';
    this.chest = V(); this.mouth = V(); this.root = V(); this.tips = [V(), V()]; this.eyes = [V(), V()];      // where those are in the world (its fight aims with them): the right one, and the left
    this.X = new Float32Array(STEPS + 1); this.buildSkin(); this.buildShade(); this.reset();
  }
  mesh(g, material, name, order) {
    g.boundingSphere = new THREE.Sphere(this.home.clone(), 0.62); const m = new THREE.Mesh(g, material); m.name = name; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;      // (its points are the world's)
    this.holder.add(m); return m;
  }
  dispose() { this.holder.removeFromParent(); for (const m of this.holder.children) { m.geometry.dispose(); m.material.dispose(); } }
  reset() { this.t = 0; for (const p of this.past) { for (const q of TRAIL) p[q] = this.pose[q]; p.t = -1; } this.update(0); }

  buildSkin() {
    const g = sculpt(), cuts = g.userData.cuts, from = [0, cuts[0], cuts[0] + cuts[1]], enough = [LOOK.num('nightmantle-detail-near', 620), LOOK.num('nightmantle-detail-far', 230)]; let now = 0; g.setDrawRange(0, cuts[0]);
    this.skin = this.mesh(g, new THREE.ShaderMaterial({ name: 'nightmantle', uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide }), 'nightmantle skin', 0);
    // no more of it than shows: which cut goes by how many pixels a metre of it covers, a little less to lose detail than to win it back
    this.skin.onBeforeRender = (renderer, _s, camera) => { const fine = renderer.domElement.height / 2 * camera.projectionMatrix.elements[5] / max(0.05, this.chest.distanceTo(_q.setFromMatrixPosition(camera.matrixWorld))); let i = 0; while (i < 2 && fine < enough[i] * (i < now ? 1 : 0.92)) i++; now = i; g.setDrawRange(from[i], cuts[i]); };
  }
  buildShade() {
    const P = [], H = [], ix = [], S = [0, 0.1, 0.22, 0.36, 0.52, 0.68, 0.84, 1, 1], C = [[1, 1], [1, 0], [0.5, 0], [0, 0], [0, 1]]; let k = 0;      // (each rib: an outer edge, the front, the middle, the back, an outer edge)
    for (const d of [-1, 1]) { S.forEach((s, i) => { for (const [c, soft] of C) { P.push(0, 0, mix(back(s), front(s), c)); H.push(d, s, twist(s, c), max(soft, i === S.length - 1 ? 1 : 0)); } }); for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < C.length - 1; j++) { const a = k + i * C.length + j, b = a + C.length; ix.push(a, a + 1, b, a + 1, b + 1, b); } k += S.length * C.length; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aHow', new THREE.Float32BufferAttribute(H, 4)); g.setIndex(ix);
    this.shade = this.mesh(g, new THREE.ShaderMaterial({ name: 'nightmantle shade', uniforms: this.uniforms, vertexShader: SHADE[0], fragmentShader: SHADE[1], side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 'nightmantle shade', 1);
  }

  // what it was doing `back_` s ago (into this.q)
  ago(back_) {
    const at = this.t - back_, q = this.q; let i = this.head, n = 0; while (n < HIST - 1 && this.past[i].t > at) { i = (i + HIST - 1) % HIST; n++; }
    const a = this.past[i], b = this.past[(i + 1) % HIST], k = n && b.t > a.t ? clamp((at - a.t) / (b.t - a.t)) : 0, to = n ? b : a; for (const c of TRAIL) q[c] = a[c] + (to[c] - a[c]) * k; return q;
  }
  // a point of its body, in its own frame, in the world
  world(x, y, z, to) { return to.copy(_A.at).addScaledVector(_A.R, x).addScaledVector(_A.U, y).addScaledVector(_A.F, z); }
  // the same, of its head: turned on its neck as the shader turns it
  onHead(x, y, z, to) { const { bend, nod, arch } = this.pose, a = z - 0.01, X = x * cos(bend) + a * sin(bend), Z = a * cos(bend) - x * sin(bend), Y = y * cos(nod) + Z * sin(nod), W = Z * cos(nod) - y * sin(nod) + 0.01; return this.world(X, Y + arch * W * abs(W), W, to); }
  // where star `i` is
  star(i, to) { const [x, z] = BIG[i], s = abs(x) / HALF * STEPS, j = min(STEPS - 1, floor(s)), W = this.uniforms.uWing.value, o = x > 0 ? 0 : (STEPS + 1) * 2; _q.copy(W[o + j]).lerp(W[o + j + 1], s - j); return this.world(Math.sign(x) * _q.x, _q.y + 0.012, z, to); }

  // what of it is solid (elite-solid.js): the thick of it, its head, and its tail where that leaves it. Its wings give way
  solid(S) {
    const at = (x, z, r) => { this.world(x, 0, z, _q); S.at(_q.x, _q.y, _q.z, r); };
    for (const x of [0, 0.045, -0.045]) { S.cut(); at(x, -0.1, 0.022); at(x, 0.03, 0.03); this.onHead(x, 0, 0.115, _q); S.at(_q.x, _q.y, _q.z, 0.028); }
    const T = this.uniforms.uTail.value; S.cut(); S.at(this.root.x, this.root.y, this.root.z, 0.018); S.at(T[4].x, T[4].y, T[4].z, 0.012);
  }

  update(dt) {
    const o = this.pose, U = this.uniforms; if (dt > 0) { this.t += dt; this.head = (this.head + 1) % HIST; const p = this.past[this.head]; p.t = this.t; for (const q of TRAIL) p[q] = o[q]; }
    frame(o, _A); _A.at.x += this.home.x; _A.at.y += this.floor; _A.at.z += this.home.z; U.uBody.value.makeBasis(_A.R, _A.U, _A.F).setPosition(_A.at);
    // the wings: how each stands at every step out to its tip, by where the beat was when it passed there; the back edge a little later than the front
    const W = U.uWing.value, ds = HALF / STEPS;
    for (let e = 0; e < 4; e++) {
      const side = e < 2 ? 1 : -1, late = e % 2 ? 0.075 : 0; let x = 0, y = 0;
      for (let i = 0; i <= STEPS; i++) { const s = i / STEPS, q = this.ago(late + 0.17 * s), a = clamp((q.flap + side * q.asym) * smooth(0.08, 0.45, s) + q.curl * s * s, -1.75, 1.75); if (i) { x += cos(a) * ds; y += sin(a) * ds; } W[e * (STEPS + 1) + i].set(x, y, a); }
      if (!(e % 2)) { this.world(side * x, y, back(1), this.tips[e / 2]); }
    }
    this.chest.copy(_A.at); this.onHead(0, -0.012, 0.11, this.mouth); this.onHead(0.068, 0.0095, 0.112, this.eyes[0]); this.onHead(-0.068, 0.0095, 0.112, this.eyes[1]);
    // the tail: each link goes the way its root went a moment ago
    const T = U.uTail.value, step = TAIL * (this.stretch || 1) / (LINKS - 1); this.world(0, 0.002 - o.arch * 0.0146, -0.121, this.root); T[0].copy(this.root); const hold = max(o.lie, o.firm); if (hold > 0) T[0].y = mix(T[0].y, max(T[0].y, this.land.at(T[0].x, T[0].z) + 0.01), hold);
    for (let i = 1; i < LINKS; i++) { const u = i / (LINKS - 1), q = this.ago(0.34 * u), a = q.yaw + PI + q.ty * u * 1.35, l = -q.pitch * (1 - 0.5 * u) + q.tl * u - 0.12 * u; T[i].copy(T[i - 1]); T[i].x += sin(a) * cos(l) * step; T[i].z += cos(a) * cos(l) * step; T[i].y += sin(l) * step; if (hold > 0) T[i].y = mix(T[i].y, max(T[i].y, this.land.at(T[i].x, T[i].z) + 0.008), hold); }
    U.uPose.value.set(o.mouth, o.lobe, o.arch, o.lie); U.uMove.value.set(o.bend, o.nod, o.scowl, o.bristle); U.uMore.value.set(o.rip, o.firm, o.breath || 0, 0); U.uIs.value.set(this.sick, this.line, this.leak, this.flash || 0); U.uEyes.value.set(clamp(o.right), clamp(o.left), o.gx, o.gy);
    U.uGlows.value.set(o.dawn, o.dawn * smooth(0.05, 0.6, o.mouth), 1, this.rim ??= LOOK.num('nightmantle-rim', 0.7)); this.stars.forEach((k, i) => { U.uBig.value[i].z = k; }); U.uSoft.value = 0.18 + 1.1 * clamp(o.y - 0.05, 0, 0.8);
    for (const m of [this.skin, this.shade]) m.geometry.boundingSphere.center.copy(_A.at);
  }
}
