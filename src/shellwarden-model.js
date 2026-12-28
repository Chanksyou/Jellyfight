// The Shellwarden's body: the Paleshore's octopus Elite (its fight is src/shellwarden.js, its numbers content/elites.kdl).
//
// A land-walking octopus the size of a big cat. She is one mesh, drawn once: her head, mantle, crown and arm roots are one sculpted skin
// (shellwarden-mesh.js, written by tools/shellwarden-sculpt.py), and what is all alike is grown onto it here: the rest of each arm, ring by ring,
// her suckers, her eyes and eyelids, and the sheet of skin she can stretch between her arms.
//
// She has no bones. Each arm is a line of points in the world (`chain`, and `under`, which way its suckers face there) that her fight writes; both go to the
// graphics chip as one small picture, and the vertex shader lays her skin along a smooth curve through them. A point of skin near her crown belongs partly to
// her body and partly to one arm or the two either side of it, so an arm straight up beside one flat on the ground is still one skin.
// Nothing is allocated per frame. `pose` (REST) is what the rest of her is doing at one moment.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { LOOK } from './look.js';
import { ARMS, LEN, NODES, ROOT, azimuth, bodyFrame, thick } from './shellwarden-arms.js';
import { MARK, markUniforms } from './shore-mark.js';
import { CUT, EYE, EYER, LIFT, PACKED, PIVOT, POINTS, RING } from './shellwarden-mesh.js';

const TAU = Math.PI * 2, { sin, cos, sqrt, abs, min, max, floor, PI, hypot, pow, exp } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const V = (x, y, z) => new THREE.Vector3(x, y, z), f1 = (v) => v.toFixed(5), v3 = (a) => `vec3(${a.map(f1).join(', ')})`;

// One moment of her, but for her arms. Lengths in metres from her spot, angles in radians.
export const REST = {
  x: 0, y: 0.085, z: 0, yaw: 0, pitch: 0, roll: 0,                    // the middle of the ring her arms begin at (y: off the ground of her spot), which way she faces, nose up, on her side
  leanx: 0, leanz: 0, twist: 0,                                       // her head bent over to her left, and forward, on the ring her arms begin at, and turned to her left on it (radians): a soft neck, all of it curve
  bagx: 0, bagz: 0, squash: 0, puff: 0,                               // her mantle swung to her left, and forward; it and her head pressed flat (- drawn up tall); filled with air (- squeezed empty)
  eye: 1, lookx: 0, looky: 0, slit: 1,                                // eyelids (0 shut, 1.4 wide); where her eyes point, to her left and up; how open the pupils are
  wart: 0.6, web: 0, blanch: 0, hide: 0, shake: 0,                    // how far her warts and horns stand up; the skin between her arms stretched out; gone pale; the colour of the salt; a shudder
};
const NECK = [0.01, 0.10];                                            // where her neck begins to give, and where all above goes with it (m)
const SKIN = 0, CUP = 1, BALL = 2, UPPER = 3, LOWER = 4, WEB = 5;      // what a point is part of
const LOOKS = V(0.80, 0.10, 0.60).normalize();                       // which way her left eye looks out of her head at rest
const HINGE = V(LOOKS.z, 0, -LOOKS.x).normalize(), OVER = V().crossVectors(LOOKS, HINGE).multiplyScalar(-1);   // the line its lids turn about, front to back, and what is up from there
if (OVER.y < 0) OVER.negate();
const FROWN = 0.24, UPRIGHT = 0.20;                                     // how far the upper lids slant down to the front; how far up her mantle stands at rest from where it would lie

// ------------------------------------------------------------------ shaders
const VERTEX = `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aRise, aHorned; attribute vec4 aWhose, aSkin, aPaint;   // aRise, aHorned: how far it stands up when she does, and its normal then; aWhose: its two arms, and what it is part of
uniform highp sampler2D uChain; uniform mat4 uBody; uniform vec2 uBag; uniform vec3 uShape, uLids; uniform vec4 uTail, uNeck; uniform float uWart, uWeb;   // uShape: squash, puff, how much of a squash her mantle has of its own; uLids: upper, lower, how far shut; uTail: how much further round than the rest of it the far end of her mantle is, and the wave running along it (where, how much); uNeck: the way she bends (left, forward, by how much), and turned
varying vec3 vN, vP, vB, vNb, vLow; varying vec4 vSkin, vPaint, vWhat; varying float vHaze;
vec4 node(int row, int i) { return texelFetch(uChain, ivec2(i, row), 0); }
vec3 turn(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
struct Arm { vec3 at, along, up, side; float thin, heat; };
// arm a at s metres along it: a smooth curve through its nodes, and which way is up (away from its suckers) there
Arm armAt(int a, float s) {
  float x = s * ${f1((NODES - 1) / LEN)}, on = clamp(x, 0.0, ${f1(NODES - 1 - 1e-3)}); int i = int(on); float f = on - float(i);
  vec4 b = node(a, i), c = node(a, i + 1), p = i > 0 ? node(a, i - 1) : 2.0 * b - c, q = i < ${NODES - 2} ? node(a, i + 2) : 2.0 * c - b;
  vec4 k1 = 0.5 * (c - p), k2 = p - 2.5 * b + 2.0 * c - 0.5 * q, k3 = 0.5 * (q - p) + 1.5 * (b - c);
  vec4 at = b + f * (k1 + f * (k2 + f * k3)); vec3 go = (k1 + f * (2.0 * k2 + f * 3.0 * k3)).xyz;
  vec4 u = mix(node(a + ${ARMS}, i), node(a + ${ARMS}, i + 1), f);
  Arm o; float l = length(go) + 1e-6; o.along = go / l; o.at = at.xyz + go * (x - on);
  o.up = normalize(-u.xyz + o.along * dot(o.along, u.xyz) + vec3(0.0, 1e-5, 0.0)); o.side = cross(o.up, o.along);
  o.thin = at.w * pow(clamp(${f1(LEN / (NODES - 1))} / l, 0.3, 1.5), 0.42); o.heat = u.w;                    // (a stretched arm is a thinner one)
  return o;
}
vec2 wayOf(float a) { float z = (a + 0.5) * ${f1(TAU / ARMS)}; return vec2(sin(z), cos(z)); }
void ride(float a, float w, vec3 p, vec3 n, inout vec3 at, inout vec3 nor, inout float heat, inout float all) {
  if (w < 0.004) return; all += w;
  vec2 d = wayOf(a); Arm A = armAt(int(a + 0.5), dot(p.xz, d) - ${f1(ROOT)}); vec2 e = vec2(d.y, -d.x);
  at += w * (A.at + (A.side * dot(p.xz, e) + A.up * p.y) * A.thin); nor += w * (A.along * dot(n.xz, d) + A.side * dot(n.xz, e) + A.up * n.y); heat += w * A.heat;
}
const vec3 PIV = ${v3(PIVOT)}, NAPE = vec3(0.0, ${f1(NECK[0])}, 0.0);
// her head and mantle, in her own frame: breathing, squashed, and her mantle hung back and swinging. bag: how much of her mantle this is
vec2 swing(vec3 p, float bag) { return uBag + uTail.xy * smoothstep(0.03, 0.16, length(p - PIV)) * bag; }
vec3 soft(vec3 p, float bag) {
  vec2 by = swing(p, bag); float far = length(p - PIV);
  float s = uShape.x + uShape.z * bag, high = max(0.0, p.y); p.y -= high * 0.40 * s; p.xz *= 1.0 + 0.24 * s * smoothstep(0.02, 0.06, high);
  const vec3 mid = ${v3([0.010, PIVOT[1] + 0.085, PIVOT[2] - 0.048])}; p += (p - mid) * bag * (0.20 * uShape.y + uTail.w * sin(uTail.z - far * 34.0));
  p = PIV + turn(p - PIV, vec3(1.0, 0.0, 0.0), bag * (by.y - ${f1(LIFT)}));
  return PIV + turn(p - PIV, vec3(0.0, -0.7071, -0.7071), bag * by.x);
}
vec3 softly(vec3 p, vec3 n, float bag) { vec2 by = swing(p, bag); return turn(turn(n, vec3(1.0, 0.0, 0.0), bag * (by.y - ${f1(LIFT)})), vec3(0.0, -0.7071, -0.7071), bag * by.x); }
// her neck: not at all down where her arms begin, all of it from her brow up (and her whole mantle), a curve between
float neckAt(float y, float bag) { return max(bag, smoothstep(${f1(NECK[0])}, ${f1(NECK[1])}, y)); }
vec3 neck(vec3 v, float k) { return turn(turn(v, vec3(uNeck.y, 0.0, -uNeck.x), uNeck.z * k), vec3(0.0, 1.0, 0.0), uNeck.w * k); }
void main() {
  float kind = aWhose.z, wart = kind < 1.5 ? uWart : 0.0, body = 1.0 - aSkin.x - aSkin.y, bag = kind < 0.5 ? aSkin.z : 0.0, heat = 0.0;
  vec3 p = position + aRise * wart, n = normalize(mix(normal, aHorned, min(1.0, wart))), at = vec3(0.0), nor = vec3(0.0);
  vB = p; vNb = n; vSkin = aSkin; vPaint = aPaint; vWhat = vec4(kind, 0.0, 0.0, 0.0);
  if (kind > ${WEB - 0.5}) {
    // the web: position is how far along the two arms, how far across from one to the other
    float k = position.x, t = position.y, hang = 4.0 * t * (1.0 - t), s = ${f1(LEN * 0.66)} * uWeb * k * (1.0 - 0.36 * hang * k);
    Arm A = armAt(int(aWhose.x + 0.5), s), B = armAt(int(aWhose.y + 0.5), s);
    at = mix(A.at, B.at, t); vec3 up = normalize(mix(A.up, B.up, t) + 1e-5); at += up * 0.022 * uWeb * hang * k;                    // (it bellies up with the air under it)
    vec3 across = B.at - A.at + (A.side - B.side) * 0.001; nor = normalize(cross(across, mix(A.along, B.along, t)) + up * 0.02); if (dot(nor, up) < 0.0) nor = -nor;
    vec2 d = normalize(mix(wayOf(aWhose.x), wayOf(aWhose.y), t)); vB = vec3(d.x, 0.0, d.y) * (${f1(ROOT)} + s); vNb = vec3(0.0, 1.0, 0.0); heat = mix(A.heat, B.heat, t); vWhat.zw = vec2(k, t);
  } else {
    float all = 0.0;                                                  // (what is too little to count is left out, so what is counted is evened up)
    if (body > 0.004) {
      vec3 q = p, m = n; all = body;
      if (kind > 1.5) {                                               // eyes and lids go with the middle of the eye, and keep their shape
        vec3 side = vec3(sign(p.x), 1.0, 1.0), c = ${v3(EYE)}; q = p * side - c; m = n * side;
        if (kind > 2.5) { bool up = kind < ${UPPER + 0.5}; float a = up ? uLids.x : uLids.y; vec3 hinge = turn(${v3([HINGE.x, HINGE.y, HINGE.z])}, ${v3([LOOKS.x, LOOKS.y, LOOKS.z])}, up ? ${f1(FROWN)} : -0.05); q = turn(q, hinge, a); m = turn(m, hinge, a); }
        vec3 on = soft(c, 0.0); float k = neckAt(on.y, 0.0); q = NAPE + neck((q + on) * side - NAPE, k); m = neck(m * side, k);
      } else {
        vec3 from = vec3(abs(p.x), p.yz) - ${v3(EYE)}; float near = smoothstep(0.052, 0.030, length(from));     // her brow comes down, and the fold under her eye up, as it shuts
        q.y -= near * uLids.z * 0.0075 * smoothstep(-0.012, 0.016, from.y) - near * uLids.z * 0.005 * smoothstep(0.004, -0.018, from.y);
        m = softly(q, m, bag); q = soft(q, bag); float k = neckAt(q.y, bag); q = NAPE + neck(q - NAPE, k); m = neck(m, k);
      }
      at += body * (uBody * vec4(q, 1.0)).xyz; nor += body * (mat3(uBody) * m);
    }
    ride(aWhose.x, aSkin.x, p, n, at, nor, heat, all); ride(aWhose.y, aSkin.y, p, n, at, nor, heat, all);
    at /= all; if (kind > 0.5 && kind < 1.5) vWhat.z = aSkin.z;                    // (a sucker keeps there how far out from its middle this is: none is on her mantle)
  }
  nor = normalize(nor); vN = nor; vP = at; vWhat.w = kind > ${WEB - 0.5} ? vWhat.w : heat; vSkin.z = bag;
  vec4 w = texture2D(uWeave, onMap(at.xz)), g = texture2D(uGlowMap, onMap(at.xz));                                       // the light in the cracks under her
  vLow = (g.rgb * 1.6 + uPulse * w.r * 1.2) * exp(-max(0.0, at.y - uGround) * 7.0);
  vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`.replace('uniform highp', 'uniform float uGround; uniform highp');
const FRAGMENT = `${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uHidePic; uniform float uSick, uLine, uHope, uRage, uFlash, uWart, uWeb, uBlanch, uHideK, uSlit, uRimK;
uniform vec3 uDark, uMid, uPale, uUnderside, uDarkW, uMidW, uPaleW, uCupC, uEyeC, uEyeW, uSaltA, uSaltB, uHot, uGazeL, uGazeR, uLevel;
varying vec3 vN, vP, vB, vNb, vLow; varying vec4 vSkin, vPaint, vWhat; varying float vHaze;
// how sick here: healed from the tips of her arms to her head as uLine climbs (vPaint.w: 0 at a tip, 1 at her eyes)
float sickHere() { return uSick * smoothstep(uLine - 0.1, uLine + 0.02, vPaint.w); }
float edgeOf() { return uSick * smoothstep(0.035, 0.0, abs(vPaint.w - uLine + 0.05 * (texture2D(uNoise, vB.xz * 6.0 + vB.y * 5.0).g - 0.5))) * step(0.01, uLine); }
// her hide's picture laid on from three sides, by where the skin was before she moved, so it never swims: xyz which way it rises, w how high
vec4 hide(vec3 p, vec3 w, out float tone) {
  vec4 x = texture2D(uHidePic, p.zy), y = texture2D(uHidePic, p.xz + 0.37), z = texture2D(uHidePic, p.xy + 0.71);
  tone = dot(vec3(x.a, y.a, z.a), w);
  return vec4(vec3(0.0, x.g - 0.5, x.r - 0.5) * w.x + vec3(y.r - 0.5, 0.0, y.g - 0.5) * w.y + vec3(z.rg - 0.5, 0.0) * w.z, dot(vec3(x.b, y.b, z.b), w));
}
${MARK}
// how much of an edge against what is behind her this is: 1 on the last few millimetres (never thinner than a pixel or two) before her skin turns away. Skin seen at a slant all over is not an edge
float edge(float nv, vec3 v, float off) { float pix = off * length(dFdx(v)), away = nv / (2.0 * max(1e-5, length(vec2(dFdx(nv), dFdy(nv))))); return smoothstep(1.0, 0.35, away / max(1.8, 0.0024 / pix)) * smoothstep(0.42, 0.22, nv); }
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP); float kind = floor(vWhat.x + 0.5); if (kind == ${WEB}.0 && dot(n, v) < 0.0) n = -n;
  float s = sickHere(), well = uHope * (1.0 - s);
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vP; float d2 = dot(j, j);
  if (kind == ${BALL}.0) {
    // an eye: gold, its rays running in to a flat black slit that stays level whichever way she leans
    vec3 d = normalize(vec3(abs(vB.x), vB.yz) - ${v3(EYE)}); d.x *= sign(vB.x); vec3 g = vB.x > 0.0 ? uGazeL : uGazeR, up = normalize(uLevel - g * dot(g, uLevel)), side = cross(up, g);
    vec2 q = vec2(dot(d, side), dot(d, up)); float r = length(q), ahead = step(0.0, dot(d, g)), a = atan(q.y, q.x);
    float half_ = 0.165 * uSlit * sqrt(max(0.0, 1.0 - q.x * q.x / 0.40)) + 0.010, slit = smoothstep(half_ + 0.022, half_ - 0.012, abs(q.y - 0.035 + 0.10 * q.x * q.x));
    float ray = 0.5 + 0.5 * sin(a * 58.0 + 5.0 * texture2D(uNoise, q * 0.9).g), iris = smoothstep(0.90, 0.84, r) * ahead;
    vec3 gold = mix(uEyeC, uEyeW, well) * (0.40 + 0.75 * ray) * (0.55 + 0.65 * smoothstep(0.1, 0.7, r)) * (1.0 - 0.75 * smoothstep(0.68, 0.9, r)) * (1.0 - 0.45 * smoothstep(0.13, 0.0, abs(q.y - 0.035) - half_));
    float lamp = 0.42 + 0.58 * dot(uMoon, vec3(0.33)) * max(0.0, dot(n, uMoonDir) * 0.6 + 0.4);
    vec3 col = mix(uDark * 0.5, gold * (lamp + 0.45 * s + 0.5 * s * uRage), iris) * (1.0 - slit * ahead);
    col *= mix(0.32, 1.0, smoothstep(0.66, 0.12, q.y + 0.18 * q.x * sign(vB.x))) * mix(0.6, 1.0, smoothstep(-0.75, -0.35, q.y));     // (its lids and her brow shade it)
    vec3 h = normalize(v + uMoonDir), r2 = reflect(-v, n);
    col += uMoon * (pow(max(0.0, dot(n, h)), 260.0) * 2.6 + 0.10 * smoothstep(0.2, 0.9, r2.y)) + uJellyColor * uJellyLight * 0.6 / (d2 + 0.02) * pow(max(0.0, dot(n, normalize(v + normalize(j)))), 60.0) * 6.0;
    col += edgeOf() * (uPulse + 0.25) * 0.8 + uFlash;
    gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  vec3 w = pow(abs(normalize(vNb)), vec3(4.0)); w /= w.x + w.y + w.z;
  float web = step(${WEB - 0.5}, kind), cup = step(0.5, kind) * step(kind, 1.5), lid = step(2.5, kind) * step(kind, 4.5), arm = smoothstep(0.075, 0.13, length(vB.xz)) * (1.0 - vSkin.z) * (1.0 - web);
  float t1, t2, ao = vSkin.w; vec4 big = hide(vB * 9.0, w, t1), fine = hide(vB * 33.0 + 0.13, w, t2);
  float under = 1.0 - smoothstep(-0.45, 0.12, normalize(vNb).y); under *= 1.0 - 0.75 * vSkin.z;
  // her skin leans the light: how the picture climbs across the screen, by how where-it-was runs across it
  float raised = mix(0.28, 1.0, clamp(uWart, 0.0, 1.2)), rough = (1.0 - 0.72 * under) * (1.0 - 0.3 * lid) * (1.0 - cup) * (1.0 - 0.7 * web);
  vec3 climb = (big.xyz * 1.9 * raised + fine.xyz * 1.7 * (0.6 + 0.4 * raised)) * rough;
  vec3 bx = dFdx(vB), by = dFdy(vB), px = dFdx(vP), py = dFdy(vP), r1 = cross(py, n), r2 = cross(n, px); float det = dot(px, r1), hx = dot(climb, bx), hy = dot(climb, by);
  float rho = vWhat.z; if (cup > 0.5) { float up = (smoothstep(0.30, 0.72, rho) - smoothstep(0.80, 1.0, rho) * 0.5) * 0.0050; hx = dFdx(up); hy = dFdy(up); }
  if (lid > 0.5) { vec3 e = vec3(abs(vB.x), vB.yz) - ${v3(EYE)}; float fold = abs(sin(dot(e, vec3(-0.25, 0.95, 0.18)) * 620.0 + 7.0 * t1 + 3.0 * t2)); hx += dFdx(fold) * 0.0007; hy += dFdy(fold) * 0.0007; ao *= mix(0.55, 1.0, smoothstep(0.0, 0.45, fold)); }          // (thin skin, folded fine along them)
  vec3 bent = normalize(abs(det) * n - sign(det) * (hx * r1 + hy * r2));
  float high = mix(big.w, fine.w, 0.35) * rough;                       // 0 down in a crease .. 1 on top of a wart
  // its colours: dark wine brown in clouds, warts paler, her arms banded, pale underneath
  float cloud = smoothstep(0.34, 0.66, vPaint.z + (t1 - 0.5) * 0.35), band = arm * smoothstep(0.50, 0.85, 0.5 + 0.5 * sin(length(vB.xz) * 118.0 + 5.0 * vPaint.z + 3.0 * t1));
  vec3 dark = mix(uDark, uDarkW, well), mid = mix(uMid, uMidW, well), pale = mix(uPale, uPaleW, well);
  vec3 base = mix(dark, mid, cloud); base = mix(base, pale, clamp((smoothstep(0.52, 0.95, big.w) * 0.42 + smoothstep(0.62, 0.95, fine.w) * 0.16) * rough + smoothstep(0.70, 0.86, vPaint.z + (t2 - 0.5) * 0.25) * 0.30, 0.0, 0.75) * (1.0 - 0.4 * well));
  float crest = vPaint.x * min(1.0, uWart * 1.6); base = mix(base, pale, crest * crest * 0.38 * (1.0 - 0.6 * well)); base *= 1.0 - 0.45 * min(1.0, uWart * 1.6) * smoothstep(0.16, 0.0, vPaint.x) * (1.0 - under) * (1.0 - 0.5 * arm) * (1.0 - lid);
  base *= mix(1.0, 0.42, smoothstep(0.42, 0.12, big.w) * rough) * (1.0 - 0.45 * band * (1.0 - under));
  base = mix(base, uUnderside * (0.8 + 0.4 * t2), under * (0.30 + 0.50 * arm));
  if (cup > 0.5) base = mix(uCupC * (0.85 + 0.3 * t2), uUnderside * 0.18, smoothstep(0.66, 0.30, rho)) * mix(1.0, 0.55, smoothstep(0.88, 1.0, rho));
  base = mix(base, base * 0.7, lid * 0.5);
  base = mix(base, uPale * vec3(1.35, 1.3, 1.3) * (0.7 + 0.3 * high), uBlanch * 0.85);
  float salty = clamp(uHideK * 1.5 - 0.5 * (1.0 - t1) * 1.0, 0.0, 1.0); base = mix(base, mix(uSaltA, uSaltB, smoothstep(0.35, 0.8, vPaint.z * 0.4 + 0.6 * big.w)) * (0.8 + 0.4 * t2), salty);
  // the light: open sky, the salt below, the moon wrapped round her, the jelly beside her
  float m = dot(bent, uMoonDir);
  vec3 L = mix(uUnder, uSky, bent.y * 0.5 + 0.5) * ao + uMoon * max(0.0, (m + 0.28) / 1.28) * mix(0.45, 1.0, ao) + vLow * (0.6 - 0.4 * n.y);
  L += uJellyColor * uJellyLight * 1.5 / (d2 + 0.012) * (0.25 + 0.75 * max(0.0, dot(j / sqrt(d2 + 1e-6), bent)));
  float nv = abs(dot(bent, v)), rim = edge(abs(dot(n, v)), v, distance(cameraPosition, vP)) * smoothstep(0.30, 0.65, ao);
  vec3 col = base * L * 1.35;
  col += base * vec3(1.0, 0.45, 0.35) * uMoon * pow(clamp(1.0 - abs(m), 0.0, 1.0), 3.0) * 0.12 * ao;                                   // (light gets a little way into her)
  if (web > 0.5) {
    // the web stretched thin: what is behind comes through it, ruddy, with veins branching from the arms
    float t = vWhat.w, k = vWhat.z, in_ = min(t, 1.0 - t), a1 = abs(texture2D(uNoise, vec2(k * 0.42 + in_ * 0.35, in_ * 0.22 + step(0.5, t) * 0.37)).g - 0.5), a2 = abs(texture2D(uNoise, vec2(k * 1.1 - in_ * 0.9, in_ * 0.7 + step(0.5, t) * 0.61) + 0.2).r - 0.5);
    float vein = max(smoothstep(0.045, 0.008, a1), 0.6 * smoothstep(0.035, 0.0, a2)) * smoothstep(0.50, 0.30, in_), thin = smoothstep(0.02, 0.34, in_) * smoothstep(0.05, 0.55, k), cord = smoothstep(0.93, 1.0, k);
    vec3 behind = mix(uUnder * 0.9 + vLow * 0.3, uSky * 0.75, smoothstep(-0.5, 0.35, -v.y)); float sun = max(0.0, 0.30 - 0.70 * m) + 0.30 * pow(1.0 - nv, 2.0);
    vec3 lit_ = mix(vec3(0.42, 0.105, 0.125), uMidW * vec3(0.95, 0.62, 0.55), well) * (0.55 + 0.75 * smoothstep(0.25, 0.75, t1)) * mix(0.7, 1.15, k);
    col = mix(col, behind * lit_ * 1.5 + lit_ * uMoon * sun * 1.25 + col * 0.25, 0.25 + 0.65 * thin) * (1.0 - 0.62 * vein * (1.0 - cord)) + lit_ * uMoon * cord * 0.35;
  }
  // wet: the moon on it, and the sky in it
  float wet = (0.35 + 0.65 * smoothstep(0.30, 0.62, vPaint.z * 0.5 + 0.5 * t1)) * mix(0.55, 1.0, high) * (1.0 - 0.6 * salty), F = 0.035 + 0.5 * pow(1.0 - nv, 4.0); vec3 hv = normalize(v + uMoonDir), rr = reflect(-v, bent);
  col += uMoon * (pow(max(0.0, dot(bent, hv)), 46.0) * 0.55 + pow(max(0.0, dot(bent, hv)), 220.0) * 1.1) * wet * mix(0.3, 1.0, ao);
  col += mix(uUnder, uSky * 1.25, smoothstep(-0.2, 0.7, rr.y)) * F * wet * ao;
  col += uPulse * well * (rim * 0.10 + 0.05 * smoothstep(0.75, 1.0, sin(uT * 1.1 - vPaint.w * 9.0)) * smoothstep(0.45, 0.8, t1));     // healed: a little of the shore's own light goes along her now and then
  col = shoreMark(col, vB * 1.25, 0.4, s * (1.0 - 0.8 * under) * (1.0 - cup) * (1.0 - 0.8 * lid) * (1.0 + 0.35 * uRage), rim * uRimK * (0.7 + 0.6 * t2));
  float heat = web > 0.5 ? 0.0 : vWhat.w;
  col = mix(col, uHot * (0.30 + 0.55 * high + 0.35 * under + 0.9 * rim + 0.8 * cup), clamp(heat, 0.0, 1.0) * (0.30 + 0.20 * under + 0.25 * cup)); col += uHot * heat * (0.10 + 0.25 * high + 0.6 * rim);
  col += edgeOf() * (uPulse + 0.25) * 0.8;
  col += uFlash * vec3(1.0);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ------------------------------------------------------------------ her skin, worked out once
const hash = (a, b, c) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vnoise = (x, y, z) => {
  const i = floor(x), j = floor(y), k = floor(z); let u = x - i, v = y - j, w = z - k; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
  const q = (b, c) => mix(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u); return mix(mix(q(0, 0), q(1, 0), v), mix(q(0, 1), q(1, 1), v), w);
};
const cloud = (x, y, z) => vnoise(x, y, z) * 0.57 + vnoise(x * 2.03 + 7, y * 2.03 + 7, z * 2.03 + 7) * 0.29 + vnoise(x * 4.1 + 14, y * 4.1 + 14, z * 4.1 + 14) * 0.14;   // 0..1, about 0.5
// her warts: a bump round most of a scatter of points, each its own size. c: how far apart they are (m). How high it is there, 0..1; `g`: how that climbs along x, y and z (1/m)
function warts(x, y, z, c, g) {
  x /= c; y /= c; z /= c; const I = floor(x), J = floor(y), K = floor(z); let h = 0; g[0] = g[1] = g[2] = 0;
  for (let i = I - 1; i <= I + 1; i++) for (let j = J - 1; j <= J + 1; j++) for (let k = K - 1; k <= K + 1; k++) {
    const own = hash(i, j, k + 77); if (own < 0.25) continue;
    const r = 0.45 + 0.4 * own, dx = (x - i - 0.15 - 0.7 * hash(i, j, k)) / r; if (dx * dx >= 1) continue;
    const dy = (y - j - 0.15 - 0.7 * hash(i + 31, j, k)) / r, dz = (z - k - 0.15 - 0.7 * hash(i, j + 57, k)) / r, in_ = 1 - dx * dx - dy * dy - dz * dz; if (in_ <= 0) continue;
    const big = 0.35 + 0.65 * own, q = in_ ** 0.25 * big, v = q * in_; if (v > h) { h = v; const s = -2.5 * q / (r * c); g[0] = dx * s; g[1] = dy * s; g[2] = dz * s; }
  }
  return h;
}
let picture = null;
// her hide close up, a tile: warts of all sizes crowded together, creases winding between them, fine grain over all. rg: which way it rises, b: how high, a: its tone
function hidePicture() {
  if (picture) return picture;
  const n = 256, H = new Float32Array(n * n), T = new Float32Array(n * n), d = new Uint8Array(n * n * 4), wrap = (a, m) => ((a % m) + m) % m;
  const soft = (x, y, c) => { const i = floor(x), j = floor(y); let u = x - i, v = y - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const q = (a, b) => hash(wrap(i + a, c), wrap(j + b, c), c); return mix(mix(q(0, 0), q(1, 0), u), mix(q(0, 1), q(1, 1), u), v); };
  const bumps = (x, y, c, keep) => { const i = floor(x), j = floor(y); let h = 0; for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const A = wrap(a, c), B = wrap(b, c), own = hash(A, B, c + 9); if (own < keep) continue; const e = hypot(a + 0.15 + 0.7 * hash(A, B, c + 1) - x, b + 0.15 + 0.7 * hash(A, B, c + 2) - y) / (0.42 + 0.5 * own); if (e < 1) h = max(h, sqrt(1 - e * e) * (0.3 + 0.7 * own)); } return h; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, bx = u + 0.035 * (soft(u * 6, v * 6, 6) - 0.5), by = v + 0.035 * (soft(u * 6 + 3, v * 6, 6) - 0.5);
    const crease = min(1, abs(soft(bx * 5, by * 5, 5) * 0.65 + soft(bx * 11, by * 11, 11) * 0.35 - 0.5) * 11), one = bumps(bx * 9, by * 9, 9, 0.35), two = bumps(bx * 21, by * 21, 21, 0.2), three = soft(u * 64, v * 64, 64);
    H[y * n + x] = 0.12 + 0.44 * one + 0.24 * two * (1 - 0.4 * one) + 0.06 * three + 0.14 * sqrt(crease) + 0.05 * soft(u * 7, v * 7, 7);
    T[y * n + x] = soft(u * 4, v * 4, 4) * 0.42 + soft(u * 13, v * 13, 13) * 0.33 + soft(u * 37, v * 37, 37) * 0.25;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const h = (i, j) => H[wrap(y + j, n) * n + wrap(x + i, n)], k = (y * n + x) * 4; d[k] = clamp(0.5 + (h(1, 0) - h(-1, 0)) * 2.2) * 255; d[k + 1] = clamp(0.5 + (h(0, 1) - h(0, -1)) * 2.2) * 255; d[k + 2] = clamp(H[y * n + x]) * 255; d[k + 3] = clamp(T[y * n + x]) * 255; }
  picture = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); picture.wrapS = picture.wrapT = THREE.RepeatWrapping; picture.magFilter = THREE.LinearFilter; picture.minFilter = THREE.LinearMipmapLinearFilter; picture.generateMipmaps = true; picture.anisotropy = 4; picture.needsUpdate = true;
  return picture;
}
const unpack = (s, T) => new T(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
// Draw no more of `mesh` than shows. Its triangles lie in its index in three cuts, finest first (`cuts`: how many corners each): near, from the play camera, from far off.
// Which it takes goes by how many pixels a metre of it covers (--shellwarden-detail-near, -far), a little less to lose detail than to win it back, so it never flickers between two
export function drawByEye(mesh, cuts) {
  const g = mesh.geometry, from = [0, cuts[0], cuts[0] + cuts[1]], enough = [LOOK.num('shellwarden-detail-near', 760), LOOK.num('shellwarden-detail-far', 260)]; let now = 0; g.setDrawRange(0, cuts[0]);
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const at = (mesh.boundingSphere || g.boundingSphere).center, fine = renderer.domElement.height / 2 * camera.projectionMatrix.elements[5] / max(0.05, at.distanceTo(_eye.setFromMatrixPosition(camera.matrixWorld)));
    let i = 0; while (i < 2 && fine < enough[i] * (i < now ? 1 : 0.92)) i++; now = i; g.setDrawRange(from[i], cuts[i]);
  };
}
const _eye = V(), FAR = 0.0125;   // (FAR: how big a lump of her skin is one point from far off, m)
let grown = null;
function grow() {
  if (grown) return grown;
  const P = [], N = [], R = [], M = [], W = [], S = [], ix = [], less = [], least = [];   // points, normals; how far each rises and its normal then; whose it is; what it goes with; her triangles: near, from the play camera, from far off
  const put = (p, n, whose, skin) => { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); R.push(0, 0, 0); M.push(n[0], n[1], n[2]); W.push(whose[0], whose[1], whose[2], 0); S.push(skin[0], skin[1], skin[2], skin[3]); return P.length / 3 - 1; };
  // her head and mantle get four triangles for each sculpted one, bowed out as its corners' normals say, so that her warts are real and nothing of her outline is flat
  const refine = () => {
    const mid = new Map(), fine = (i) => i < POINTS && (S[i * 4 + 2] > 0.3 || (N[i * 3 + 1] > -0.1 && P[i * 3 + 1] > 0.004)), old = ix.splice(0), t = [0, 0, 0], e = [0, 0, 0];
    const half = (a, b) => {
      if (!fine(a) || !fine(b) || hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) < 0.0053) return -1; const key = a < b ? a * 65536 + b : b * 65536 + a; let k = mid.get(key); if (k !== undefined) return k;
      let wa = 0, wb = 0; for (let q = 0; q < 3; q++) { const d = P[b * 3 + q] - P[a * 3 + q]; wa += d * N[a * 3 + q]; wb -= d * N[b * 3 + q]; }
      const whose = [0, 0, 0, 0, 0, 0, 0, 0]; let all = 0; for (const i of [a, b]) for (const q of [0, 1]) { whose[W[i * 4 + q]] += S[i * 4 + q] / 2; all += S[i * 4 + q] / 2; }
      const best = [0, 1, 2, 3, 4, 5, 6, 7].sort((i, j) => whose[j] - whose[i]), two = whose[best[0]] + whose[best[1]] || 1, avg = (A, w, q) => (A[a * w + q] + A[b * w + q]) / 2;
      k = put([0, 1, 2].map((q) => avg(P, 3, q) - (wa * N[a * 3 + q] + wb * N[b * 3 + q]) / 8), [0, 1, 2].map((q) => avg(N, 3, q)), [best[0], best[1], SKIN], [whose[best[0]] * all / two, whose[best[1]] * all / two, avg(S, 4, 2), avg(S, 4, 3)]);
      for (let q = 0; q < 3; q++) { R[k * 3 + q] = avg(R, 3, q); M[k * 3 + q] = avg(M, 3, q); } if (high.has(a) || high.has(b)) high.add(k);
      mid.set(key, k); return k;
    };
    for (let i = 0; i < old.length; i += 3) {
      for (let q = 0; q < 3; q++) t[q] = old[i + q]; for (let q = 0; q < 3; q++) e[q] = half(t[q], t[(q + 1) % 3]);
      const many = (e[0] >= 0) + (e[1] >= 0) + (e[2] >= 0); if (!many) { ix.push(...t); continue; }
      if (many === 3) { ix.push(t[0], e[0], e[2], e[0], t[1], e[1], e[2], e[1], t[2], e[0], e[1], e[2]); continue; }
      const r = many === 1 ? e.findIndex((q) => q >= 0) : (e.findIndex((q) => q < 0) + 1) % 3, [a, b, c, x, y] = [t[r], t[(r + 1) % 3], t[(r + 2) % 3], e[r], e[(r + 1) % 3]];   // (cut one side, or that and the next)
      if (many === 1) ix.push(a, x, c, x, b, c); else ix.push(x, b, y, a, x, y, a, y, c);
    }
  };
  // --- the sculpted skin
  const at = unpack(PACKED.at, Int16Array), nor = unpack(PACKED.normal, Int8Array), arms = unpack(PACKED.arms, Uint8Array), skin = unpack(PACKED.skin, Uint8Array), horn = unpack(PACKED.horn, Uint16Array), rise = unpack(PACKED.rise, Int8Array), horned = unpack(PACKED.horned, Int8Array);
  for (let i = 0; i < POINTS; i++) put([0, 1, 2].map((q) => at[i * 3 + q] / 32767 * 0.32), [0, 1, 2].map((q) => nor[i * 3 + q] / 127), [arms[i] & 7, arms[i] >> 3, SKIN], [0, 1, 2, 3].map((q) => skin[i * 4 + q] / 255));
  const high = new Set(horn); horn.forEach((i, k) => { for (let q = 0; q < 3; q++) { R[i * 3 + q] = rise[k * 3 + q] / 127 * 0.076; M[i * 3 + q] = horned[k * 3 + q] / 127; } });
  for (const i of unpack(PACKED.index, Uint16Array)) { ix.push(i); less.push(i); }
  { // from far off, the sculpted skin's points in lumps of FAR, each lump one of its own points (where they stand risen, or her horns would melt)
    const lumps = new Map(), one = (i) => { if (i >= POINTS) return i; const key = [0, 1, 2].map((q) => floor((P[i * 3 + q] + R[i * 3 + q]) / FAR)).join(); if (!lumps.has(key)) lumps.set(key, i); return lumps.get(key); };
    for (let i = 0; i < less.length; i += 3) { const a = one(less[i]), b = one(less[i + 1]), c = one(less[i + 2]); if (a !== b && b !== c && c !== a) least.push(a, b, c); }
  }
  // --- the rest of each arm, on from the ring it was sewn to: rings of fewer points as it thins, each half a step round from the last
  const rings = []; for (let s = CUT, k = 0; s < LEN - 0.004; k++) { rings.push([s, s < 0.19 ? RING : s < 0.27 ? 12 : s < 0.345 ? 10 : s < 0.395 ? 8 : 6, k % 2 / 2]); s += mix(0.0112, 0.0075, (s - CUT) / (LEN - CUT)); }
  const ways = Array.from({ length: ARMS }, (_, a) => [sin(azimuth(a)), cos(azimuth(a))]), slim = (thick(0.6) - thick(0.4)) / (0.2 * LEN);
  const starts = Array.from({ length: ARMS }, () => []);
  const ring = (a, k) => { const [s, n, off] = rings[k], [dx, dz] = ways[a], r = thick(s / LEN) * sqrt(1 - clamp((s - LEN + 0.012) / 0.0125) ** 2 * 0.75), flat = 0.16 * smooth(0, 5, k); starts[a][k] = P.length / 3;
    for (let j = 0; j < n; j++) { const w = (j + off) / n * TAU, c = cos(w), h = sin(w), low = h < 0 ? 1 - flat * h * h : 1, nx = c, ny = h; put([dx * (ROOT + s) + dz * c * r, h * r * low, dz * (ROOT + s) - dx * c * r], [dz * nx - dx * slim, ny, -dx * nx - dz * slim], [a, a, SKIN], [1, 0, 0, 0.72 + 0.28 * smooth(-0.8, 0.3, h)]); } };
  for (let a = 0; a < ARMS; a++) ring(a, 0);                            // (the sculpted skin's triangles count on these coming first)
  for (let a = 0; a < ARMS; a++) {
    for (let k = 1; k < rings.length; k++) ring(a, k);
    // rows `step` apart, `skip` of each one's points at a time (all of the first's, which are the sculpted skin's)
    const last = rings.length - 1, sleeve = (to, step, skip) => { for (let k = 0; k < last;) { const k1 = min(last, k + step), e = k ? skip : 1, A = starts[a][k], B = starts[a][k1], n = rings[k][1] / e, u = rings[k][2] / e, m = rings[k1][1] / skip, w = rings[k1][2] / skip;
      for (let i = 0, j = 0; i < n || j < m;) if (j >= m || (i < n && (i + 1 + u) / n <= (j + 1 + w) / m)) { to.push(A + i % n * e, A + (i + 1) % n * e, B + j % m * skip); i++; } else { to.push(A + i % n * e, B + (j + 1) % m * skip, B + j % m * skip); j++; } k = k1; } };
    sleeve(ix, 1, 1); sleeve(less, 2, 1); sleeve(least, 3, 2);
    const [dx, dz] = ways[a], tip = put([dx * (ROOT + LEN + 0.003), 0, dz * (ROOT + LEN + 0.003)], [dx, 0, dz], [a, a, SKIN], [1, 0, 0, 1]), B = starts[a][rings.length - 1], m = rings[rings.length - 1][1];
    for (const to of [ix, less, least]) for (let j = 0; j < m; j++) to.push(B + j, B + (j + 1) % m, tip);
  }
  refine();
  const skins = P.length / 3;
  // --- how far each point of it all stands up: warts big and small crowded together, biggest on her mantle, least toward the ends of her arms; on top of the horns she was sculpted with
  const tall = new Float32Array(skins), ga = [0, 0, 0], gb = [0, 0, 0], g_ = [0, 0, 0];
  for (let i = 0; i < skins; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], l = hypot(nx, ny, nz) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l;
    const bag = S[i * 4 + 2], out = clamp(S[i * 4] + S[i * 4 + 1]) * smooth(0.10, LEN * 0.8, hypot(x, z) - ROOT), eye = hypot(abs(x) - EYE[0], y - EYE[1], z - EYE[2]), horn = high.has(i) ? hypot(R[i * 3], R[i * 3 + 1], R[i * 3 + 2]) : 0;
    const head = (1 - clamp(S[i * 4] + S[i * 4 + 1])) * smooth(0.02, 0.05, y), much = (1 - 0.92 * out) * max(smooth(-0.30, 0.30, ny / l), 0.9 * max(bag, head)) * smooth(0.0290, 0.0355, eye) * (1 - 0.7 * smooth(0.002, 0.009, horn)), ml = hypot(M[i * 3], M[i * 3 + 1], M[i * 3 + 2]) || 1, ux = M[i * 3] / ml, uy = M[i * 3 + 1] / ml, uz = M[i * 3 + 2] / ml;
    const A = bag && warts(x, y, z, 0.031, ga), B = warts(x + 5, y, z, 0.0185, gb), ka = 0.0118 * bag, kb = 0.0084 - 0.0014 * bag, less = 0.35 * bag; if (!bag) ga.fill(0);
    const at0 = ka * A + kb * B * (1 - less * A); for (let q = 0; q < 3; q++) g_[q] = much * (ka * ga[q] + kb * (gb[q] * (1 - less * A) - B * less * ga[q]));
    const [gx, gy, gz] = g_, d = gx * ux + gy * uy + gz * uz, qx = ux - gx + d * ux, qy = uy - gy + d * uy, qz = uz - gz + d * uz, q = hypot(qx, qy, qz);
    R[i * 3] += ux * at0 * much; R[i * 3 + 1] += uy * at0 * much; R[i * 3 + 2] += uz * at0 * much; M[i * 3] = qx / q; M[i * 3 + 1] = qy / q; M[i * 3 + 2] = qz / q; tall[i] = clamp(at0 * much / 0.0105 + horn / 0.022);
  }
  // --- suckers, two rows down the big part of every arm: a cup each, whose hollow the shader draws. Near her crown one goes with whatever skin it sits on
  const low = []; for (let i = 0; i < POINTS; i++) if (P[i * 3 + 1] < 0.005) low.push(i);
  for (let a = 0; a < ARMS; a++) for (let s = 0.046, k = 0; s < LEN * 0.80; k++) {
    const r = thick(s / LEN), q = 0.40 * r + 0.0010, [dx, dz] = ways[a];
    for (const side of [1, -1]) {
      const l = s + side * q * 0.45, c0 = 0.60 * side, u0 = -0.80, R0 = thick(l / LEN) * (1 - 0.10 * smooth(CUT, CUT + 0.05, l)), C = [dx * (ROOT + l) + dz * c0 * R0, u0 * R0, dz * (ROOT + l) - dx * c0 * R0], D = [dz * c0, u0, -dx * c0], T = [dx, 0, dz], B = [D[1] * T[2] - D[2] * T[1], D[2] * T[0] - D[0] * T[2], D[0] * T[1] - D[1] * T[0]];
      let whose = [a, a, CUP], goes = [1, 0, 0, 0.85];
      if (l < CUT + 0.004) { let best = 9, i0 = 0; for (const i of low) { const e = (P[i * 3] - C[0]) ** 2 + (P[i * 3 + 1] - C[1]) ** 2 + (P[i * 3 + 2] - C[2]) ** 2; if (e < best) { best = e; i0 = i; } } whose = [W[i0 * 4], W[i0 * 4 + 1], CUP]; goes = [S[i0 * 4], S[i0 * 4 + 1], 0, 0.8]; }
      const n = q > 0.0105 ? 10 : q > 0.0062 ? 8 : 6, first = P.length / 3;
      for (const [rr, hh, rho, tilt] of [[1.0, -0.42, 1, 2.5], [0.88, 0.30, 0.78, 0.6]]) for (let j = 0; j < n; j++) { const w = j / n * TAU, c = cos(w), e = sin(w), o = [0, 1, 2].map((i) => T[i] * c + B[i] * e); put([0, 1, 2].map((i) => C[i] + (o[i] * rr + D[i] * hh) * q), D.map((d, i) => (d + o[i] * tilt) / hypot(1, tilt)), whose, [goes[0], goes[1], rho, goes[3]]); }
      const mid = put(C.map((c, i) => c + D[i] * q * 0.12), D, whose, goes);
      for (let j = 0; j < n; j++) { const j1 = (j + 1) % n; for (const to of [ix, less]) to.push(first + j, first + n + j1, first + j1, first + j, first + n + j, first + n + j1, first + n + j, mid, first + n + j1); }
      const rim = P.length / 3; for (let j = 0; j < n; j += 2) { const w = j / n * TAU, c = cos(w), e = sin(w); put([0, 1, 2].map((i) => C[i] + ((T[i] * c + B[i] * e) * 1.25 + D[i] * 0.12) * q), D.map((d, i) => (d + (T[i] * c + B[i] * e) * 1.2) / 1.562), whose, [goes[0], goes[1], 1, goes[3]]); least.push(rim + j / 2, mid, rim + (j / 2 + 1) % (n / 2)); }      // (from far off a cup is a disc, a little wider for the wall it hasn't got)
    }
    s += q * 2.05;
  }
  // a sheet's triangles, row after row of its points from k0 on: all of them near, and every `by` rows and columns from far off
  const weave = (k0, rows, cols, turned, by) => { for (const [to, di, dj] of [[ix, 1, 1], [less, 1, 1], [least, ...by]]) for (let i = 0; i < rows; i += di) for (let j = 0; j < cols; j += dj) { const k = k0 + i * (cols + 1) + j, d = di * (cols + 1), q = [k, k + dj, k + d, k + dj, k + d + dj, k + d]; to.push(...(turned ? [q[0], q[2], q[1], q[3], q[5], q[4]] : q)); } };
  // --- her eyes, and a lid over and under each: caps a little bigger than the eye, that turn down and up over it
  for (const side of [1, -1]) {
    const flip = (v) => [v[0] * side, v[1], v[2]], sheet = (rows, cols, f, kind) => { const k0 = P.length / 3; for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const [p, n, ao] = f(i, j); put(flip(p), flip(n), [0, 0, kind], [0, 0, 0, ao]); } weave(k0, rows, cols, side < 0, kind === BALL ? [2, 2] : [1, 2]); };
    const from = (d, r) => [0, 1, 2].map((i) => EYE[i] + d[i] * r), g = LOOKS.toArray(), h = HINGE.toArray(), o = OVER.toArray();
    sheet(8, 20, (i, j) => { const a = i / 8 * 1.9, b = j / 20 * TAU, d = g.map((q, k) => q * cos(a) + sin(a) * (h[k] * cos(b) + o[k] * sin(b))); return [from(d, EYER), d, 1]; }, BALL);
    for (const [kind, up] of [[UPPER, 1], [LOWER, -1]]) {
      const hinge = V(...h).applyAxisAngle(LOOKS, up > 0 ? FROWN : -0.05), over = V(...o).applyAxisAngle(LOOKS, up > 0 ? FROWN : -0.05), H = hinge.toArray(), O = over.toArray();
      const rows = [[1.012, 0.22, -1], [1.015, 0.02, -0.7], [1.045, -0.015, 0.1], [1.072, 0.045, 0.75], [1.072, 0.3, 1], [1.07, 0.75, 1], [1.055, 1.3, 1], [1.03, 1.9, 1]];
      sheet(rows.length - 1, 14, (i, j) => { const [r, a, out] = rows[i], b = 0.02 + j / 14 * (PI - 0.04), A = a * up, d = g.map((q, k) => H[k] * cos(b) + sin(b) * (q * cos(A) + O[k] * sin(A))), e = g.map((q, k) => q * sin(A) * up - O[k] * cos(A) * up), m = d.map((q, k) => q * out + e[k] * (1 - abs(out))), l = hypot(...m); return [from(d, EYER * r), m.map((q) => q / l), out < 0 ? 0.35 : 1]; }, kind);
    }
  }
  // --- the web, a sheet from each arm to the next (its points: how far along, how far across)
  for (let a = 0; a < ARMS; a++) { const k0 = P.length / 3, b = (a + 1) % ARMS; for (let i = 0; i <= 6; i++) for (let j = 0; j <= 10; j++) put([i / 6, j / 10, 0], [0, 1, 0], [a, b, WEB], [0.5, 0.5, 0, 0.9]); weave(k0, 6, 10, false, [2, 2]); }
  // --- what the shader paints by: how high it stands (its warts' tops are paler, and what is between them dark), how dark it is, and how far toward her head
  const n = P.length / 3, paint = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; const kind = W[i * 4 + 2]; if (kind === WEB) { const u = ways[W[i * 4]], v = ways[W[i * 4 + 1]], r = ROOT + x * LEN * 0.66, t = y; x = mix(u[0], v[0], t) * r; z = mix(u[1], v[1], t) * r; y = 0; }
    const r = hypot(x, z), body = clamp(1 - S[i * 4] - S[i * 4 + 1]);
    paint[i * 4] = i < skins ? tall[i] * 255 : 0; paint[i * 4 + 2] = clamp((cloud(x * 17 + 5, y * 17 + 5, z * 17 + 5) - 0.5) * 1.5 + 0.5) * 255;
    paint[i * 4 + 3] = (kind === BALL || kind === UPPER || kind === LOWER ? 1 : mix(0.72 * (1 - smooth(ROOT, ROOT + LEN, r)) + 0.02, 0.8 + 0.2 * smooth(0.02, 0.1, y), body)) * 255;
  }
  const g = grown = new THREE.BufferGeometry(), set = (name, A, s, norm) => g.setAttribute(name, new THREE.BufferAttribute(A, s, norm)), byte = (a) => Int8Array.from(a, (v) => Math.round(clamp(v, -1, 1) * 127));
  set('position', new Float32Array(P), 3); set('normal', byte(N), 3, true); set('aRise', new Float32Array(R), 3); set('aHorned', byte(M), 3, true); set('aWhose', Uint8Array.from(W), 4, false); set('aSkin', Uint8Array.from(S, (v) => Math.round(clamp(v) * 255)), 4, true); set('aPaint', paint, 4, true);
  g.setIndex([...ix, ...less, ...least]); g.userData.cuts = [ix.length, less.length, least.length]; return g;
}

// ------------------------------------------------------------------ her
const _p = V(), _q = V(), _r = V(), _axis = V(), UP = V(0, 1, 0), _n = new THREE.Quaternion(), _m = new THREE.Matrix4(), _o = { ...REST };
// Something soft on its way to where it should be: it swings `hz` times a second and dies away (`give`: 0 never, nearly 1 with no swing at all). Worked out exactly, so it is alike at any frame rate
export class Sway {
  constructor(hz, give) { this.x = this.v = 0; this.d = TAU * hz * give; this.w = TAU * hz * sqrt(1 - give * give); }
  set(x) { this.x = x; this.v = 0; return x; }
  to(want, dt) { const { d, w } = this, a = this.x - want, b = (this.v + d * a) / w, e = exp(-d * dt), c = cos(w * dt), s = sin(w * dt); this.x = want + e * (a * c + b * s); this.v = e * ((b * w - a * d) * c - (a * w + b * d) * s); return this.x; }
}
const LOWEST = 0.26, SPRING = (TAU * 2.3) ** 2, DAMP = 2 * 0.24 * TAU * 2.3;   // how her mantle swings after her: 2.3 times a second, a few times over
export class ShellwardenModel {
  // world: the stage she lives in (its uniforms and land); home: the ground she was put on. Add `holder` to the scene
  constructor(world, home) {
    this.home = home.clone(); this.land = world.land; this.t = 0; this.pose = { ...REST };
    this.sick = 1; this.line = -1; this.hope = 0; this.rage = 0;
    this.data = new Float32Array(2 * ARMS * NODES * 4); this.chain = this.data.subarray(0, ARMS * NODES * 4); this.under = this.data.subarray(ARMS * NODES * 4);   // (one picture: her arms' points, and under them which way the suckers face)
    this.picture = new THREE.DataTexture(this.data, NODES, 2 * ARMS, THREE.RGBAFormat, THREE.FloatType); this.picture.needsUpdate = true;
    const c = (n, d) => ({ value: lit('shellwarden-' + n, d) }), n = (v) => ({ value: v }), U0 = world.uniforms;
    const U = this.uniforms = { ...U0, ...markUniforms(U0), uChain: n(this.picture), uHidePic: n(hidePicture()), uBody: n(new THREE.Matrix4()), uBag: n(new THREE.Vector2()), uShape: n(V()), uLids: n(V()), uTail: n(new THREE.Vector4()), uNeck: n(new THREE.Vector4(1, 0, 0, 0)), uGround: n(home.y),
      uSick: n(1), uLine: n(-1), uHope: n(0), uRage: n(0), uFlash: n(0), uWart: n(0.6), uWeb: n(0), uBlanch: n(0), uHideK: n(0), uSlit: n(1), uRimK: n(LOOK.num('shellwarden-rim', 0.8)),
      uDark: c('dark', '#37202e'), uMid: c('skin', '#74403c'), uPale: c('wart', '#b59d91'), uUnderside: c('under', '#9d7b7e'), uDarkW: c('dark-well', '#734741'), uMidW: c('skin-well', '#bc7c6a'), uPaleW: c('wart-well', '#cebcac'),
      uCupC: c('sucker', '#d0a8a4'), uEyeC: c('eye', '#f9bc59'), uEyeW: c('eye-well', '#e0cd9a'), uSaltA: c('salt-a', '#454449'), uSaltB: c('salt-b', '#98949a'), uHot: { value: lit('hostile-shellwarden', '#7a18f0') },
      uGazeL: n(V()), uGazeR: n(V()), uLevel: n(V(0, 1, 0)) };
    this.holder = new THREE.Group(); this.holder.name = 'shellwarden';
    const m = this.mesh = new THREE.Mesh(grow().clone(), new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide }));
    m.name = 'shellwarden skin'; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.geometry.boundingSphere = new THREE.Sphere(V(), 0.6); drawByEye(m, m.geometry.userData.cuts); this.holder.add(m);   // (its points are the world's)
    this.chest = V(); this.eyeAt = V(); this.siphon = V();              // where those are in the world (her fight aims with them)
    this.bagAt = V(); this.bagV = V(); this.bagWas = V();               // her mantle's weight, trailing after where it hangs
    this.tail = [new Sway(1.5, 0.3), new Sway(1.5, 0.3)]; this.neck = new THREE.Quaternion();   // the far end of it, later still; how her head is turned on her neck
    this.reset();
  }
  dispose() { this.holder.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.picture.dispose(); }
  ground(x, z) { return this.land.at(this.home.x + x, this.home.z + z) - this.home.y; }
  // her arms straight out and level, as she was sculpted, until her fight says otherwise
  reset() {
    bodyFrame(this.pose, this.home, _m);
    for (let a = 0; a < ARMS; a++) for (let n = 0; n < NODES; n++) { const k = (a * NODES + n) * 4, r = ROOT + n / (NODES - 1) * LEN; _p.set(sin(azimuth(a)) * r, 0, cos(azimuth(a)) * r).applyMatrix4(_m).toArray(this.chain, k); this.chain[k + 3] = 1; _p.set(0, -1, 0).transformDirection(_m).toArray(this.under, k); this.under[k + 3] = 0; }
    this.loose = true; this.update(0);
  }
  // a point of her sculpted head (m, in her own frame, with nothing pressed or swung) in the world
  spot(x, y, z, to) { return this.bent(to.set(x, y - max(0, y) * 0.4 * this.pose.squash, z), smooth(...NECK, y)).applyMatrix4(this.uniforms.uBody.value); }
  // a point of hers, in her own frame, as far round on her neck as it goes (as the shader's `neck`)
  bent(p, k) { p.y -= NECK[0]; p.applyQuaternion(k < 1 ? _n.identity().slerp(this.neck, k) : this.neck); p.y += NECK[0]; return p; }

  // what of it is solid (elite-solid.js): her head, her mantle, and the thick of each arm where it leaves her. Further out her arms are what she strikes with, and the gaps between them are the way out
  solid(S) {
    const at = (x, y, z, r) => { this.spot(x, y, z, _p); S.at(_p.x, _p.y, _p.z, r); }, C = this.chain, B = this.bagAt;
    at(0, 0.03, 0.015, 0.058); at(0, 0.08, 0.025, 0.052); S.cut(); at(0, 0.07, -0.01, 0.052); S.at(B.x, B.y, B.z, 0.07);
    for (let a = 0; a < ARMS; a++) { S.cut(); for (const n of [0, 4]) { const k = (a * NODES + n) * 4; S.at(C[k], C[k + 1], C[k + 2], thick(n / (NODES - 1))); } }
  }

  // Draw `pose`, `chain` and `under`, dt later than the last time
  update(dt) {
    this.t += dt;
    const o = Object.assign(_o, this.pose), t = this.t, U = this.uniforms, M = U.uBody.value;
    if (o.shake) { o.yaw += o.shake * 0.05 * sin(t * 47); o.roll += o.shake * 0.06 * sin(t * 39 + 1); o.x += o.shake * 0.002 * sin(t * 53); }
    bodyFrame(o, this.home, M);
    { const l = hypot(o.leanx, o.leanz), on = l > 1e-5; U.uNeck.value.set(on ? o.leanx / l : 1, on ? o.leanz / l : 0, l, o.twist); this.neck.setFromAxisAngle(_axis.set(U.uNeck.value.y, 0, -U.uNeck.value.x), l).premultiply(_n.setFromAxisAngle(UP, o.twist)); }
    U.uSick.value = this.sick; U.uLine.value = this.line; U.uHope.value = this.hope; U.uRage.value = this.rage; U.uWart.value = o.wart; U.uWeb.value = clamp(o.web); U.uBlanch.value = clamp(o.blanch); U.uHideK.value = clamp(o.hide); U.uSlit.value = max(0, o.slit);
    // her mantle: a weight on a spring, so it is late to start, late to stop, and wobbles
    const rest = this.bent(_p.set(0.01, PIVOT[1] + 0.085, PIVOT[2] - 0.048), 1).applyMatrix4(M), X = this.bagAt, W = this.bagV, from = this.bagWas;
    const fresh = this.loose; if (this.loose || rest.distanceToSquared(from) > 0.09) { X.copy(rest); W.set(0, 0, 0); from.copy(rest); this.loose = false; }
    const steps = Math.ceil(min(dt, 0.1) * 240); for (let i = 1; i <= steps; i++) { const h = min(dt, 0.1) / steps; _q.lerpVectors(from, rest, i / steps); _r.subVectors(rest, from).divideScalar(max(dt, 1e-4)); W.addScaledVector(_q.sub(X), SPRING * h).addScaledVector(_r.sub(W), DAMP * h); X.addScaledVector(W, h); }
    from.copy(rest); _q.subVectors(X, rest); const e = M.elements, across = _q.x * e[0] + _q.y * e[1] + _q.z * e[2], up = _q.x * e[4] + _q.y * e[5] + _q.z * e[6], ahead = _q.x * e[8] + _q.y * e[9] + _q.z * e[10], lim = (v, a) => a * Math.tanh(v / a);
    const breath = sin(t * 1.7) + 0.35 * sin(t * 3.4 + 0.6);
    const B = U.uBag.value.set(o.bagx + lim(across * 7, 0.5) + 0.02 * sin(t * 0.8), o.bagz + UPRIGHT + lim((ahead + up * 0.5) * 7, 0.45) + 0.018 * breath), T = this.tail; if (fresh) { T[0].set(B.x); T[1].set(B.y); }
    U.uTail.value.set(lim((T[0].to(B.x, dt) - B.x) * 1.5, 0.6), lim((T[1].to(B.y, dt) - B.y) * 1.5, 0.6), t * 3.4 % TAU, 0.028);
    U.uShape.value.set(o.squash, o.puff + 0.16 * breath, lim(-up * 7, 0.35));
    U.uLids.value.set(-mix(-0.10, 0.56, o.eye), -mix(-0.10, -0.58, o.eye), clamp(1 - o.eye));
    // where her eyes point, each out of its own side of her head, and which way is level for the slits
    const lx = clamp(o.lookx, -0.7, 0.7), ly = clamp(o.looky, -0.5, 0.5);
    for (let s = 1; s > -2; s -= 2) { const g = s > 0 ? U.uGazeL.value : U.uGazeR.value, x = LOOKS.x * s, z = LOOKS.z; g.set(x * cos(lx) + z * sin(lx), LOOKS.y, z * cos(lx) - x * sin(lx)); g.y += Math.tan(ly); g.normalize(); }
    U.uLevel.value.set(e[1], e[5], e[9]).applyQuaternion(_n.copy(this.neck).invert());
    this.spot(0, 0.055, 0.075, this.chest); this.spot(0, 0.10, 0.06, this.eyeAt); this.spot(0.098, 0.0615, 0.012, this.siphon);
    const S = this.mesh.geometry.boundingSphere, C = this.chain; S.center.setFromMatrixPosition(M); let far = LOWEST * LOWEST;
    for (let k = 0; k < C.length; k += 4) far = max(far, (C[k] - S.center.x) ** 2 + (C[k + 1] - S.center.y) ** 2 + (C[k + 2] - S.center.z) ** 2);
    S.radius = sqrt(far) + 0.05; this.picture.needsUpdate = true;
  }
}
