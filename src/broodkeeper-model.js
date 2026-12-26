// The Broodkeeper's body: a leafy sea dragon father, 60 cm along his curve, and the weed he hides in. Two draws: his skin (with his thorns, fins, eyes and eggs), and every leaf, his and the weed's.
//
// His skin is made once, straight, as rings along a line from his snout (u = 0) to the tip of his tail (u = 1), and the vertex shader hangs it on his spine: NODES points in the world, with which way
// is up at each, worked out here every frame from a pose (REST: bends, spread over stretches of him by `BENDS`). His skin has no bones and no joints, so nothing of him moves alone: a bend asked of
// his neck runs into his head, and his tail trails what the rest of him does (`trail`), later the further down it is.
//
// A leaf limb is one shape, drawn many times over. Each has a tip that is a weight on a spring in the air (`tips`): it is left behind when he goes, and swings on when he stops. The weed on his
// ground is the same shape stood on end, larger, which is why he can hide in it.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { SHARED, SOFT_EDGE, lit } from './jungle-shader.js';
import { MARK, markUniforms } from './shore-mark.js';

const TAU = Math.PI * 2, { sin, cos, sqrt, abs, min, max, floor, PI, hypot, exp, pow } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), f1 = (v) => v.toFixed(5);

export const LEN = 0.6, NODES = 25, CHEST = 10;                       // his length (m); how many points his spine has, and which one he is moved by
const STEP = LEN / (NODES - 1), RINGS = 74;
export const EYE = 0.166;                                             // where along him his eyes are
// along him: [u, half as wide, half as deep] (dm)
const SHAPE = [[0, .012, .012], [.006, .034, .040], [.012, .052, .064], [.02, .056, .070], [.05, .044, .052], [.10, .050, .060], [.128, .075, .10], [.150, .135, .175], [.172, .150, .205], [.195, .115, .165], [.23, .105, .150], [.28, .135, .20], [.34, .215, .33], [.41, .265, .43], [.47, .235, .38], [.53, .165, .25], [.60, .130, .175], [.70, .100, .125], [.80, .070, .085], [.90, .042, .050], [.97, .022, .026], [1, .008, .008]];
const girth = (u, k) => { let i = 0; while (i < SHAPE.length - 2 && u > SHAPE[i + 1][0]) i++; const a = SHAPE[i], b = SHAPE[i + 1], t = clamp((u - a[0]) / (b[0] - a[0])); return mix(a[k], b[k], t * t * (3 - 2 * t)) * 0.1; };
const LIE = 0.03;                                                     // m over the ground his tail and his snout begin to give

// One moment of him. Metres from his spot, radians
export const REST = {
  x: 0, y: 0.2, z: 0, yaw: 0, pitch: 0.42, roll: 0,                   // his chest: over the ground of his spot, which way he faces, breast up, over on his left side
  neck: 0.62, nyaw: 0, head: -1.12, hyaw: 0,                          // his neck arched up, and to his left; his head on it, the same
  belly: 0.12, tail: 0.5, tail2: 0.62, curl: 1.9, tyaw: 0, tyaw2: 0,  // the bends behind his chest, under him: his belly, his tail, the end of it, its tip; and to his left
  gape: 0, ruff: 0, leaf: 1, flat: 0, spread: 0, up: 0,               // his mouth (0..1); his thorns standing out; his leaves' size, laid back along him, spread wide, and all turned to stand up like weed
  hide: 0, glow: 0, eye: 1, breath: 0, swim: 1,                       // how far he can't be seen; his pearls alight; his lids (0 shut); his chest full; how much of a wave runs down him
};
// where along him each bend is made: [the pose's name, from, to, up and down (1) or across (0)]
const BENDS = [['neck', 0.24, 0.4, 1], ['nyaw', 0.24, 0.4, 0], ['head', 0.14, 0.26, 1], ['hyaw', 0.14, 0.26, 0], ['belly', 0.42, 0.56, 1], ['tail', 0.54, 0.74, 1], ['tyaw', 0.5, 0.74, 0], ['tail2', 0.72, 0.88, 1], ['tyaw2', 0.72, 0.92, 0], ['curl', 0.84, 1, 1]].map(([name, a, b, up]) => {
  const w = Array.from({ length: NODES - 1 }, (_, i) => { const u = (i + 0.5) / (NODES - 1); return max(0, sin(PI * clamp((u - a) / (b - a)))) ** 0.7; }), all = w.reduce((p, q) => p + q, 0); return { name, up, w: w.map((v) => v / all) };
});
// his leaf limbs: [where along him, how far round (PI/2: his back), how long its stalk, how big its leaves (dm), how far it leans back]
const LIMBS = [[.176, PI / 2 + .35, .40, .42, .6], [.176, PI / 2 - .35, .40, .42, .6], [.160, -PI / 2, .20, .28, .7], [.262, PI / 2 + .25, .60, .52, .4], [.262, PI / 2 - .35, .55, .50, .4], [.37, PI / 2 + .2, .62, .58, .6], [.37, PI / 2 - .3, .60, .55, .6], [.47, PI / 2, .62, .60, .7], [.33, -PI / 2 + .3, .42, .46, .7], [.33, -PI / 2 - .3, .42, .46, .7], [.485, -PI / 2, .40, .44, .8], [.575, PI / 2, .55, .52, .7], [.665, PI / 2 + .2, .50, .46, .7], [.755, PI / 2, .42, .38, .8], [.84, PI / 2, .30, .28, .8], [.84, -PI / 2, .26, .24, .8]];
export const TORN = [1, 4, 6, 8, 11, 13, 14];                         // the ones he loses when he is angry
export const EGGS = 46, CLUMPS = 9, BLADES = 3;                       // his eggs; the most clumps of weed there can be, and limbs to a clump
const SKIN = 0, EYEBALL = 1, FIN = 2, THORN = 3, EGG = 4;             // what a corner is part of

const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ------------------------------------------------------------------ shaders
const SPINE = /* glsl */`
uniform vec4 uP[${NODES}], uU[${NODES}];   // his spine: where, how fat; which way his back is, and how hot he is there
struct Bone { vec3 at, on, up, side; float fat, heat; };
Bone boneAt(float u) {
  float x = clamp(u, 0.0, 1.0) * ${f1(NODES - 1)}; int i = int(min(x, ${f1(NODES - 1.001)})); float f = x - float(i);
  vec4 b = uP[i], c = uP[i + 1], p = i > 0 ? uP[i - 1] : 2.0 * b - c, q = i < ${NODES - 2} ? uP[i + 2] : 2.0 * c - b;
  vec4 k1 = 0.5 * (c - p), k2 = p - 2.5 * b + 2.0 * c - 0.5 * q, k3 = 0.5 * (q - p) + 1.5 * (b - c), at = b + f * (k1 + f * (k2 + f * k3)), s = mix(uU[i], uU[i + 1], f);
  Bone o; o.at = at.xyz; o.on = -normalize((k1 + f * (2.0 * k2 + f * 3.0 * k3)).xyz); o.side = normalize(cross(s.xyz, o.on)); o.up = cross(o.on, o.side); o.fat = at.w; o.heat = s.w; return o;      // (on: toward his snout)
}`;
const VERTEX = /* glsl */`${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aOn, aRise, aWhat;   // aOn: across him, up, along (m), and how far down him; aRise: which way it goes out when his thorns stand or he breathes; aWhat: what it is, a number of its own, how far round him or along a fin, how open to the sky
uniform float uRuff, uChest, uBeat, uHatch, uGape, uGround; varying vec3 vN, vP, vB, vNb, vLow; varying vec4 vWhat; varying float vU, vHeat, vHaze;
${SPINE}
void main() {
  Bone b = boneAt(aOn.w); float kind = floor(aWhat.x + 0.5); vec3 p = aOn.xyz, n = normal;
  if (kind == ${THORN}.0) p += aRise.xyz * (0.45 + uRuff); else p += aRise.xyz * uChest;
  if (kind == ${FIN}.0) { float beat = sin(uBeat + aWhat.z * 16.0 + aWhat.y * 9.0) * aRise.w; p.x += 0.0065 * beat * step(aWhat.y, 0.5); p.z += 0.005 * beat * step(0.5, aWhat.y); }
  if (kind == ${EGG}.0) { float gone = clamp(uHatch - aWhat.y, 0.0, 1.0); p -= aRise.xyz * (gone * 0.62 + 0.10 * sin(gone * 3.14159)); }
  if (kind == ${SKIN}.0) p.y -= uGape * 0.0055 * smoothstep(0.045, 0.0, aOn.w) * smoothstep(0.1, -0.5, normal.y);
  p.xy *= b.fat; mat3 M = mat3(b.side, b.up, b.on); vP = b.at + M * p; vN = M * n; vNb = n;
  vB = vec3(aOn.xy + aRise.xy, aOn.w * ${f1(LEN)} + aOn.z); vWhat = aWhat; vU = aOn.w; vHeat = b.heat;
  vec4 w = texture2D(uWeave, onMap(vP.xz)), g = texture2D(uGlowMap, onMap(vP.xz)); vLow = (g.rgb * 1.6 + uPulse * w.r * 1.2) * exp(-max(0.0, vP.y - uGround) * 5.0);
  vec4 mv = viewMatrix * vec4(vP, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
// what the light does to him and to a leaf alike
const LIGHT = /* glsl */`
uniform vec3 uHot; uniform float uFlash, uHope, uSick, uGround;
vec3 lightAt(vec3 p, vec3 n, vec3 low, float ao, out float beside) {
  float m = dot(n, uMoonDir); vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * ao + uMoon * max(0.0, (m + 0.28) / 1.28) * mix(0.45, 1.0, ao) + low * (0.6 - 0.4 * n.y);
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - p; float d2 = dot(j, j); beside = uJellyLight / (d2 + 0.012); return L + uJellyColor * beside * 1.4 * (0.25 + 0.75 * max(0.0, dot(j / sqrt(d2 + 1e-6), n)));
}
// thinned out dot by dot
void thin(float much) { if (much < 0.004) return; ivec2 c = ivec2(gl_FragCoord.xy) & 3; int a = c.x ^ c.y; float d = float(((a & 1) << 3) | ((c.y & 1) << 2) | (a & 2) | ((c.y & 2) >> 1)); if (much > (d + 0.5) / 16.0) discard; }`;
const FRAGMENT = /* glsl */`${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${MARK}${LIGHT}
uniform float uGlow, uHatch, uHide, uRimK, uRage, uLine, uLidL, uLidR; uniform vec3 uOlive, uGold, uPlum, uPale, uBar, uPearlA, uPearlB, uYolk, uIris, uGazeL, uGazeR, uThin;
varying vec3 vN, vP, vB, vNb, vLow; varying vec4 vWhat; varying float vU, vHeat, vHaze;
void main() {
  #include <logdepthbuf_fragment>
  thin(uHide);
  vec3 v = normalize(cameraPosition - vP), n = normalize(vN); float kind = floor(vWhat.x + 0.5), ao = vWhat.w, sick = uSick * smoothstep(uLine - 0.08, uLine + 0.02, vU), beside; vec3 col;
  if (!gl_FrontFacing && kind == ${FIN}.0) n = -n;
  vec3 h = normalize(v + uMoonDir); float nv = max(0.0, dot(n, v));
  if (kind == ${EYEBALL}.0) {
    // an eye: a ring of gold round a black well, in a ball that stands out from his cheek; a lid comes down over it, and one a little way up
    vec3 d = normalize(vNb); float left = step(0.0, vB.x); vec3 g = mix(uGazeR, uGazeL, left); float lid = mix(uLidR, uLidL, left), r = acos(clamp(dot(d, g), -1.0, 1.0)), px = fwidth(r);
    float pupil = smoothstep(0.36 + px, 0.36 - px, r), iris = smoothstep(0.78 + px, 0.78 - px, r) * (1.0 - pupil), ray = texture2D(uNoise, vec2(atan(d.y - g.y, d.z - g.z) * 0.9, r * 0.4)).g;
    col = mix(uPlum * 0.55, uIris * (0.45 + 1.0 * ray) * mix(1.0, 0.45, smoothstep(0.55, 0.78, r)), iris) * (1.0 - pupil); vec3 L = lightAt(vP, n, vLow, 1.0, beside); col = col * (0.35 + 0.9 * L) + uIris * iris * ray * (0.16 + 0.2 * uRage * sick);
    float shut = max(smoothstep(-0.02, 0.02, d.y - mix(-0.3, 1.02, lid) + 0.25 * d.z * d.z), smoothstep(-0.02, 0.02, mix(-0.3, -0.92, lid) - d.y)); col = mix(col, uGold * 0.8 * L * (0.6 + 0.4 * abs(sin(d.y * 26.0))), shut);
    col += (uMoon * (pow(max(0.0, dot(n, h)), 240.0) * 3.0 + 0.12 * smoothstep(0.1, 0.8, reflect(-v, n).y)) + uJellyColor * beside * 0.03 * pow(max(0.0, dot(n, normalize(v + normalize(uJ - vP)))), 60.0) * 6.0) * (1.0 - shut);
  } else if (kind == ${EGG}.0) {
    // an egg with a pearl grown round it: something small lies curled in the light inside. Once it is open: the empty cup
    float gone = clamp(uHatch - vWhat.y, 0.0, 1.0), own = fract(vWhat.y * 0.618), film = 0.5 + 0.5 * sin(nv * 5.0 + own * 6.3 + vNb.x * 2.0); vec3 nacre = mix(uPearlA, uPearlB, film);
    vec2 q = vec2(dot(n, normalize(cross(vec3(0.0, 1.0, 0.0), v) + 1e-4)), n.y); float a = own * 6.28 + uT * 0.12 * (own - 0.5), c = cos(a), s = sin(a); q = mat2(c, -s, s, c) * q; float r = length(q - vec2(0.05, 0.0));
    float curled = smoothstep(0.24, 0.05, abs(r - 0.36)) * smoothstep(-2.6, 0.4, atan(q.y, q.x)) * 0.75, eye = smoothstep(0.2, 0.08, length(q - vec2(-0.27, 0.16)));
    vec3 L = lightAt(vP, n, vLow, ao, beside); col = nacre * 0.62 * L; float in_ = smoothstep(0.1, 0.9, nv) * (1.0 - 0.7 * curled) * (1.0 - 0.85 * eye);
    col += uYolk * in_ * (0.62 + 0.10 * sin(uT * 1.7 + own * 9.0)) * (0.8 + 0.8 * uHope) + nacre * pow(1.0 - nv, 3.0) * 0.35 + uMoon * pow(max(0.0, dot(n, h)), 90.0) * 0.9;
    col = mix(col, uHot * (0.55 + 1.1 * in_ + 0.7 * pow(1.0 - nv, 2.0)), clamp(uGlow * 1.05, 0.0, 1.0)); col = mix(col, nacre * L * 0.45 * (0.3 + 0.7 * smoothstep(0.5, 0.0, nv)), gone);
  } else if (kind == ${FIN}.0) {
    float ray = abs(sin(vWhat.z * 34.0)), w = fwidth(vWhat.z * 34.0); thin(mix(0.72, 0.18, smoothstep(0.45, 0.85, ray) * (1.0 - smoothstep(1.0, 2.0, w))));
    vec3 L = lightAt(vP, n, vLow, 1.0, beside); col = mix(uPale, uGold, 0.4) * (L * 0.8 + uMoon * 0.5 * max(0.0, -dot(n, uMoonDir)));
  } else {
    // his skin: olive and gold in clouds, plum in the deeps of it, violet bars down his sides, and a ring of bone at every joint of his armour, thick with it along seven ridges
    vec3 w3 = abs(normalize(vNb)); w3 /= w3.x + w3.y + w3.z; vec3 q = vB * 7.0; vec4 a = texture2D(uNoise, q.zy) * w3.x + texture2D(uNoise, q.xz + 0.4) * w3.y + texture2D(uNoise, q.xy) * w3.z, f = texture2D(uNoise, vB.zy * 31.0) * w3.x + texture2D(uNoise, vB.xz * 31.0) * (1.0 - w3.x);
    float armour = smoothstep(0.215, 0.26, vU), ph = vU * ${f1(RINGS)}, wide = fwidth(ph), show = armour * (1.0 - smoothstep(0.35, 0.8, wide)), up = vWhat.z, thorn = step(${THORN - 0.5}, kind), side = 1.0 - abs(vNb.y);
    float ring = pow(abs(cos(ph * 3.14159)), 5.0), seg = pow(abs(cos(up * 3.5)), 3.0), ridge = show * (0.55 * ring + 0.6 * ring * seg + 0.25 * seg);
    float tilt = show * 5.0 * pow(abs(cos(ph * 3.14159)), 4.0) * sin(ph * 6.28318) * 0.35; vec3 on = normalize(cross(n, cross(vec3(0.0, 1.0, 0.0), n)) + 1e-5), dx = dFdx(vP), dy = dFdy(vP); vec3 along = normalize(dx * dFdy(vB.x) - dy * dFdx(vB.x) + 1e-7) ; if (dot(along, dx) * dFdx(vU) + dot(along, dy) * dFdy(vU) < 0.0) along = -along;
    vec3 bent = normalize(n + along * tilt * (1.0 - thorn) + on * 0.5 * (f.g - 0.5) * smoothstep(0.004, 0.0008, length(dx)));
    vec3 base = mix(uOlive, uGold, smoothstep(0.32, 0.68, a.r * 0.7 + f.g * 0.3 + 0.12 * uHope)); base = mix(base, uPlum, 0.8 * smoothstep(0.52, 0.72, a.a)); base = mix(base, uPale, 0.62 * ridge + 0.55 * thorn * smoothstep(0.0, 1.0, vWhat.y));
    float bars = smoothstep(0.55, 0.85, abs(sin(vU * 3.14159 * 37.0 + 1.2 * (a.g - 0.5)))) * smoothstep(0.27, 0.30, vU) * smoothstep(0.60, 0.50, vU) * smoothstep(0.35, 0.75, side); base = mix(base, uBar, 0.75 * bars * (1.0 - thorn));
    vec2 e = vec2((vU - ${f1(EYE)}) * 6.0, (vNb.y) * 0.17 - 0.02); float er = length(e); base = mix(base, uPlum * 0.6, 0.85 * smoothstep(0.5, 0.85, abs(sin(atan(e.y, e.x) * 8.0))) * smoothstep(0.26, 0.13, er) * smoothstep(0.06, 0.09, er) * (1.0 - armour));      // (rays out from each eye)
    base = mix(base, uThin, 0.5 * uRage * (1.0 - ridge) * (1.0 - thorn) * smoothstep(0.24, 0.34, vU)); base *= (0.62 + 0.55 * f.r) * (1.0 - 0.35 * show * (1.0 - ring) * (1.0 - seg)) * smoothstep(0.0, 0.006, vU);
    vec3 L = lightAt(vP, bent, vLow, ao * (1.0 - 0.35 * show * (1.0 - ring)), beside); col = base * L * 1.35 + base * vec3(1.0, 0.55, 0.25) * uMoon * pow(clamp(1.0 - abs(dot(bent, uMoonDir)), 0.0, 1.0), 3.0) * 0.4;
    col += (uMoon * (pow(max(0.0, dot(bent, h)), 38.0) * 0.4 + pow(max(0.0, dot(bent, h)), 160.0) * 0.6) + mix(uUnder, uSky, smoothstep(-0.2, 0.7, reflect(-v, bent).y)) * (0.03 + 0.45 * pow(1.0 - nv, 4.0)) * 0.5) * (0.5 + 0.5 * ao);
    col = shoreMark(col, vB * 1.3, 0.7, sick * mix(0.25, 1.0, armour) * (1.0 - 0.6 * thorn) * (1.0 + 0.3 * uRage) * (1.0 - uHide), smoothstep(0.45, 0.1, nv) * uRimK);
    col += uPulse * uHope * (1.0 - sick) * 0.10 * smoothstep(0.75, 1.0, sin(uT * 1.1 - vU * 9.0)) + uCorruptEdge * uSick * smoothstep(0.03, 0.0, abs(vU - uLine)) * step(0.0, uLine) * 0.8;
    float hot = clamp(vHeat, 0.0, 1.0) * (0.35 + 0.65 * max(thorn, ridge)); col = mix(col, uHot * (0.6 + 0.7 * pow(1.0 - nv, 2.0)), hot);
  }
  col += uFlash; gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const LEAF_VERTEX = /* glsl */`${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aLeaf, iAt, iTurn, iBend, iWhat;   // aLeaf: along a leaf, across it (-1..1), which leaf (2: its stalk), how far along the limb; iAt: where it is joined on, how long; iTurn: turned (a quaternion); iBend: how far its tip is from where it would stand, a number of its own; iWhat: hidden, how wide, his (0) or weed (1), alight
uniform float uGround; varying vec3 vN, vP, vLow; varying vec4 vLeaf, vOwn; varying float vHaze;
vec3 turnBy(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 p = position; p.xz *= iWhat.y; float far = clamp(length(position), 0.0, 1.3), k = far * far; p *= iAt.w; p = turnBy(iTurn, p); vec3 b = iBend.xyz * k; float l = length(iBend.xyz) / max(1e-4, iAt.w);
  p = p * (1.0 - 0.30 * min(1.0, l * l) * k) + b;                    // (bent, it does not grow longer)
  vP = iAt.xyz + p + (aLeaf.z < 1.5 ? 0.012 * iAt.w * sin(uT * 3.1 + iBend.w * 40.0 + aLeaf.z * 17.0 + aLeaf.x * 4.0) * aLeaf.x : 0.0); vN = turnBy(iTurn, normal); vLeaf = aLeaf; vOwn = vec4(iBend.w, iWhat.x, iWhat.w, iWhat.z);
  vec4 g = texture2D(uGlowMap, onMap(vP.xz)), w = texture2D(uWeave, onMap(vP.xz)); vLow = (g.rgb * 1.6 + uPulse * w.r * 1.2) * exp(-max(0.0, vP.y - uGround) * 5.0);
  vec4 mv = viewMatrix * vec4(vP, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
const LEAF_FRAGMENT = /* glsl */`${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${MARK}${LIGHT}
uniform vec3 uLeafA, uLeafB, uLeafC, uLeafD; uniform float uWeed; varying vec3 vN, vP, vLow; varying vec4 vLeaf, vOwn; varying float vHaze;
void main() {
  #include <logdepthbuf_fragment>
  // (weed between you and the jelly, or right at your eye, lets you through)
  vec3 to_ = uJ + vec3(0.0, 0.05, 0.0) - cameraPosition, q_ = vP - cameraPosition; float l_ = length(to_), on_ = dot(q_, to_ / l_), veil = vOwn.w * max(smoothstep(0.42, 0.3, on_), 0.75 * step(on_, l_ - 0.02) * smoothstep(0.13, 0.08, length(q_ - to_ / l_ * on_)));
  thin(max(vOwn.y, veil)); float stalk = step(1.5, vLeaf.z), e = vLeaf.y, u = vLeaf.x, own = fract(vOwn.x * 7.3 + vLeaf.z * 1.37), alpha = 1.0;
  if (stalk < 0.5) { float lobes = 3.0 + 2.5 * own, out_ = 0.52 + 0.48 * pow(abs(sin(u * lobes * 3.14159 + own * 9.0 + (e > 0.0 ? 1.1 : 0.0))), 0.7), tip = smoothstep(1.0, 0.86, u); out_ *= mix(0.35, 1.0, tip); float w = fwidth(e); alpha = clamp((out_ - abs(e)) / max(w, 1e-4) + 0.5, 0.0, 1.0); if (alpha < 0.02) discard; }
  vec3 v = normalize(cameraPosition - vP), n = normalize(vN); if (dot(n, v) < 0.0) n = -n; n = normalize(n + 0.35 * e * normalize(cross(n, vec3(0.0, 1.0, 0.0)) + 1e-4) * (1.0 - stalk));
  vec4 a = texture2D(uNoise, vec2(u * 0.9 + own, e * 0.22 + own * 3.0)); float vein = (1.0 - stalk) * (smoothstep(0.12, 0.02, abs(e)) + 0.45 * smoothstep(0.8, 1.0, abs(sin(u * 20.0 + abs(e) * 4.0))) * smoothstep(0.25, 0.08, fwidth(u * 20.0)));
  vec3 base = mix(uLeafA, uLeafB, smoothstep(0.3, 0.85, own * 0.6 + a.r * 0.6)); base = mix(base, uLeafC, 0.75 * smoothstep(0.45, 0.95, u + 0.6 * (a.g - 0.5)) * step(0.4, own) * (1.0 - stalk)); base = mix(base, uLeafD, 0.7 * smoothstep(0.35, 0.7, abs(e)) * (1.0 - stalk)); base = mix(base, mix(uLeafA, uLeafD, 0.25 + 0.3 * own) * 1.15, 0.45 * vOwn.w); base *= (0.7 + 0.6 * a.b) * (1.0 - 0.3 * vein) * mix(1.0, uWeed, vOwn.w);
  float beside, m = dot(n, uMoonDir); vec3 L = lightAt(vP, n, vLow, mix(0.65, 1.0, vLeaf.w), beside); vec3 col = base * L * 1.25 + (base * 1.6 + vec3(0.05, 0.022, 0.006)) * uMoon * max(0.0, 0.25 - 0.75 * m) * (1.0 - 0.45 * vein) * (1.0 - stalk) * 1.3;
  col += uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 40.0) * 0.25;
  col = shoreMark(col, vec3(e * 0.012, u * 0.05 + own, own * 0.7), vOwn.x, uSick * (1.0 - vOwn.w) * (1.0 - stalk) * smoothstep(0.3, 0.9, u) * 0.8 * (1.0 - vOwn.y), 0.0);
  col = mix(col, uHot * (0.7 + 0.5 * a.g), clamp(vOwn.z, 0.0, 1.0) * 0.8) + uFlash * (1.0 - vOwn.w);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ------------------------------------------------------------------ his skin, straight, worked out once
let grown = null;
function growSkin() {
  if (grown) return grown;
  const on = [], nor = [], rise = [], what = [], ix = [], random = rng(12); let n = 0;
  const put = (x, y, z, u, N, r, kind, own, round, ao) => { const l = hypot(...N) || 1; on.push(x, y, z, u); nor.push(N[0] / l, N[1] / l, N[2] / l); rise.push(...r); what.push(kind, own, round, ao); return n++; };
  const weave = (from, rows, wide, loop) => { for (let j = 0; j < rows - 1; j++) for (let i = 0; i < (loop ? wide : wide - 1); i++) { const a = from + j * wide + i, b = from + j * wide + (i + 1) % wide; ix.push(a, b, a + wide, a + wide, b, b + wide); } };
  { // rings along him, closer where he changes fast
    const us = [0, 0.004, 0.009, 0.016, 0.028, 0.05, 0.08, 0.105, 0.125]; for (let u = 0.138; u < 0.2; u += 0.0105) us.push(u); for (let u = 0.205; u < 0.985; u += 0.0148) us.push(u); us.push(1);
    const M = 14, from = n; for (const u of us) { const w = girth(u, 1), d = girth(u, 2), e = 0.004, slope = (girth(min(1, u + e), 2) - girth(max(0, u - e), 2)) / ((min(1, u + e) - max(0, u - e)) * LEN); for (let i = 0; i < M; i++) { const a = i / M * TAU, c = cos(a), s = sin(a), b = 0.10 * smooth(0.27, 0.40, u) * smooth(0.6, 0.45, u); put(c * w, s * d, 0, u, [c / w, s / d, clamp(slope, -2, 2) / max(w, d) * 0.8], [c * w * b, s * d * b, 0, 0], SKIN, 0, a, 0.62 + 0.38 * smooth(-0.9, 0.5, s)); } }
    weave(from, us.length, M, true);
  }
  // his eyes: a mound of skin on each cheek and the ball in it
  for (const d of [1, -1]) {
    const at = [d * 0.0118, 0.0030], R = 0.0102;
    for (const [kind, r, flat, rows, sides, sink] of [[SKIN, 0.0128, 0.62, 5, 12, 0.002], [EYEBALL, R, 1, 7, 14, 0]]) {
      const from = n; for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) { const t = (j / (rows - 1)) * (kind ? 1.75 : 1.5) + 0.001, a = i / sides * TAU * -d, N = [cos(t) * d, sin(t) * sin(a), sin(t) * cos(a)]; put(at[0] - d * sink + N[0] * r * flat, at[1] + N[1] * r, N[2] * r, EYE, N, [0, 0, 0, 0], kind, 0, a, kind ? 1 : 0.8); }
      weave(from, rows, sides, true);
    }
  }
  // the eggs he carries, under his tail: rows of domes, each a little sunk in him
  { const rows = 7, list = []; for (let r = 0; r < rows; r++) for (let k = 0; k < 7; k++) { const u = 0.556 + r * 0.033, a = -PI / 2 + (k - 3 + (r % 2 ? 0.5 : 0)) * 0.47; if (abs(a + PI / 2) < 1.45) list.push([u, a, 0.0076 * (0.9 + 0.22 * random()) * (0.8 + 0.3 * (1 - r / rows))]); }
    const order = list.map((_, i) => i).sort(() => random() - 0.5).slice(0, EGGS); order.forEach((i, own) => {
      const [u, a, R] = list[i], w = girth(u, 1), d = girth(u, 2), c = cos(a), s = sin(a), o = [c, s], x = c * (w + R * 0.45), y = s * (d + R * 0.45), from = n, t1 = [-s, c]; const top = put(x + c * R, y + s * R, 0, u, [c, s, 0], [c * R, s * R, 0, 0], EGG, own, 0, 1);
      for (const [q, S] of [[0.62, 6], [1.2, 6], [1.75, 6]]) for (let i = 0; i < S; i++) { const b = (i + (q > 1 && q < 1.5 ? 0.5 : 0)) / S * TAU, N = [o[0] * cos(q) + t1[0] * sin(q) * cos(b), o[1] * cos(q) + t1[1] * sin(q) * cos(b), sin(q) * sin(b)]; put(x + N[0] * R, y + N[1] * R, N[2] * R, u, N, [N[0] * R, N[1] * R, N[2] * R, 0], EGG, own, 0, q > 1.5 ? 0.35 : q > 1 ? 0.7 : 1); }
      for (let i = 0; i < 6; i++) ix.push(top, from + 1 + i, from + 1 + (i + 1) % 6); weave(from + 1, 3, 6, true); }); }
  const near = ix.length;
  // thorns along his ridges: two rows on his back, one down each side, one under him
  for (let i = 0; i < RINGS; i++) { const u = i / RINGS; if (u < 0.24 || u > 0.93) continue; for (const a of [PI / 2 - 0.3, PI / 2 + 0.3, 0.06, PI - 0.06, -PI / 2]) {
    if (a === -PI / 2 && u > 0.54 && u < 0.79) continue; const w = girth(u, 1), d = girth(u, 2), back = abs(a - PI / 2) < 0.35, big = (back ? 1 : a === -PI / 2 ? 0.5 : 0.62) * (0.007 + 0.34 * w) * (i % 4 ? 0.65 : 1.35), c = cos(a), s = sin(a), r = 0.0019 + big * 0.09, from = n;
    for (let k = 0; k < 3; k++) { const b = k / 3 * TAU, x = -s * cos(b), y = c * cos(b), z = sin(b); put(c * w * 0.97 + x * r, s * d * 0.97 + y * r, z * r, u, [x + c * 0.4, y + s * 0.4, z], [0, 0, 0, 0], THORN, 0, a, 0.8); }
    const tip = put(c * w * 0.97, s * d * 0.97, 0, u, [c, s, -0.3], [c * big, s * big, -big * 0.45, 0], THORN, 1, a, 1); for (let k = 0; k < 3; k++) ix.push(from + k, from + (k + 1) % 3, tip); } }
  // fins: small, clear, always beating
  for (const [u, a, len, wide, own] of [[0.505, PI / 2, 0.030, 0.046, 0], [0.232, 0.2, 0.024, 0.014, 1], [0.232, PI - 0.2, 0.024, 0.014, 1]]) { const c = cos(a), s = sin(a), w = girth(u, 1), d = girth(u, 2), from = n; for (let j = 0; j < 4; j++) for (let i = 0; i < 10; i++) { const x = i / 9, v = j / 3, k = (x - 0.5) * 1.9, out = v * len * (0.65 + 0.35 * cos(k)); put(c * (w * 0.9 + out), s * (d * 0.9 + out), -((x - 0.5) * wide * (1 + v * 0.8) + v * len * 0.35), u, own ? [0, 1, 0.3] : [1, 0.1, 0], [0, 0, 0, v], FIN, own, x, 1); } weave(from, 4, 10, false); }
  const g = grown = new THREE.BufferGeometry(), set = (name, a, k) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, k)); set('position', new Array(n * 3).fill(0), 3); set('normal', nor, 3); set('aOn', on, 4); set('aRise', rise, 4); set('aWhat', what, 4); g.setIndex(ix); g.userData.near = near;
  // each triangle faces out: the way its corners' normals say
  { const I = g.index.array, P = (i) => [on[i * 4] + rise[i * 4] * (what[i * 4] === THORN ? 1 : 0), on[i * 4 + 1] + rise[i * 4 + 1] * (what[i * 4] === THORN ? 1 : 0), on[i * 4 + 2] - on[i * 4 + 3] * LEN]; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [P(I[t]), P(I[t + 1]), P(I[t + 2])], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; let k = 0; for (let q = 0; q < 3; q++) k += N[0] * nor[I[t + q] * 3] + N[1] * nor[I[t + q] * 3 + 1] + N[2] * nor[I[t + q] * 3 + 2]; if (k < 0) { const q = I[t]; I[t] = I[t + 1]; I[t + 1] = q; } } }
  return g;
}
// one limb, 1 long: a stalk up +y and seven leaves off it, to either side (x)
let limb = null;
function growLimb() {
  if (limb) return limb;
  const at = [], nor = [], leaf = [], ix = [], random = rng(5); let n = 0; const put = (p, N, l) => { const k = hypot(...N) || 1; at.push(...p); nor.push(N[0] / k, N[1] / k, N[2] / k); leaf.push(...l); return n++; };
  const stem = (t) => [0.10 * sin(t * 3.2) * t, t * 0.62, 0.04 * sin(t * 5)];
  for (let j = 0; j < 5; j++) { const t = j / 4, c = stem(t), r = 0.028 * (1 - 0.7 * t); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; put([c[0] + cos(a) * r, c[1], c[2] + sin(a) * r], [cos(a), 0, sin(a)], [t, 0, 2, t * 0.6]); } } for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { const a = j * 3 + i, b = j * 3 + (i + 1) % 3; ix.push(a, b, a + 3, a + 3, b, b + 3); }
  const count = 7; for (let k = 0; k < count; k++) {
    const last = k === count - 1, t = 0.3 + 0.7 * k / (count - 1), c = stem(t), s = k % 2 ? 1 : -1, a = last ? 0.1 : s * (0.85 + 0.25 * random()), len = last ? 0.52 : 0.30 + 0.16 * random(), wide = len * (0.17 + 0.05 * random()), tip = (random() - 0.5) * 0.9, cup = (random() - 0.3) * 0.5, d = [sin(a), cos(a)], from = n, J = 6;
    for (let j = 0; j <= J; j++) { const v = j / J, w = wide * (0.16 + 0.9 * pow(sin(PI * pow(v * 0.94 + 0.03, 0.62)), 0.75)), z = cup * v * v * len, x = c[0] + d[0] * v * len, y = c[1] + d[1] * v * len, tw = tip * v; for (const e of [-1, 0, 1]) put([x + e * w * d[1] * cos(tw), y - e * w * d[0] * cos(tw), c[2] + z + e * w * sin(tw) + (e ? 0.12 * wide : 0)], [-d[1] * sin(tw) - d[0] * cup * v, d[0] * sin(tw) - d[1] * cup * v, cos(tw)], [v, e, k / count, min(1, t * 0.6 + v * 0.5)]); }
    for (let j = 0; j < J; j++) for (let i = 0; i < 2; i++) { const p = from + j * 3 + i; ix.push(p, p + 1, p + 3, p + 3, p + 1, p + 4); }
  }
  limb = new THREE.BufferGeometry(); limb.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); limb.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); limb.setAttribute('aLeaf', new THREE.Float32BufferAttribute(leaf, 4)); limb.setIndex(ix); return limb;
}

// ------------------------------------------------------------------ him
const _t = V(), _u = V(), _s = V(), _p = V(), _q = V(), _d = V(), _x = V(), _z = V(), _m = new THREE.Matrix4(), _r = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _o = { ...REST };
export class BroodkeeperModel {
  // world: the stage he lives in (its uniforms and land); home: the ground he was put on. Add `holder` to the scene
  constructor(world, home) {
    this.home = home.clone(); this.land = world.land; this.t = 0; this.pose = { ...REST };
    this.nodes = Array.from({ length: NODES }, () => ({ p: V(), t: V(0, 0, 1), u: V(0, 1, 0), s: V(1, 0, 0) })); this.fat = 1; this.torn = 0; this.sick = 1; this.line = -1; this.hope = 0; this.rage = 0; this.flash = 0; this.hatched = 0; this.heat = null;
    const c = (n, d) => ({ value: lit('broodkeeper-' + n, d) }), n = (v) => ({ value: v }), U0 = world.uniforms, vec = () => Array.from({ length: NODES }, () => new THREE.Vector4(0, 0, 0, 1));
    const both = { ...U0, ...markUniforms(U0), uGround: n(home.y), uSick: n(1), uHope: n(0), uFlash: n(0), uHot: { value: lit('hostile-broodkeeper', '#ff2f9e') } };
    const U = this.uniforms = { ...both, uP: n(vec()), uU: n(vec()), uRuff: n(0), uChest: n(0), uBeat: n(0), uHatch: n(0), uGape: n(0), uGlow: n(0), uHide: n(0), uRage: n(0), uLine: n(-1), uLidL: n(1), uLidR: n(1), uRimK: n(LOOK.num('broodkeeper-rim', 0.35)), uGazeL: n(V(1, 0, 0)), uGazeR: n(V(-1, 0, 0)),
      uOlive: c('olive', '#6b6a42'), uGold: c('gold', '#a88a4c'), uPlum: c('plum', '#4a2b45'), uPale: c('ridge', '#cbbb94'), uBar: c('bar', '#8f83b4'), uThin: c('thin', '#7c5a5c'), uPearlA: c('pearl-a', '#f2e4dc'), uPearlB: c('pearl-b', '#c9cfe6'), uYolk: c('egg', '#ff9a5e'), uIris: c('iris', '#e9b45a') };
    this.leaves = { ...both, uLeafA: c('leaf-a', '#4c5a3a'), uLeafB: c('leaf-b', '#a08a44'), uLeafC: c('leaf-tip', '#a85c58'), uLeafD: c('leaf-edge', '#4d2f48'), uWeed: n(LOOK.num('broodkeeper-weed', 0.62)) };
    this.holder = new THREE.Group(); this.holder.name = 'broodkeeper';
    const add = (g, mat, name) => { const m = new THREE.Mesh(g, mat); m.name = name; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; g.boundingSphere = new THREE.Sphere(V(), 0.5); this.holder.add(m); return m; };
    this.mesh = add(growSkin().clone(), new THREE.ShaderMaterial({ name: 'broodkeeper skin', uniforms: U, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide }), 'broodkeeper skin');
    { const g = this.mesh.geometry, all = g.index.count, near = growSkin().userData.near, far = LOOK.num('broodkeeper-detail', 2.4); this.mesh.onBeforeRender = (r, s, cam) => g.setDrawRange(0, g.boundingSphere.center.distanceTo(_x.setFromMatrixPosition(cam.matrixWorld)) > far ? near : all); }      // (from far off, without his thorns and fins)
    const G = new THREE.InstancedBufferGeometry(), L = growLimb(), most = LIMBS.length + CLUMPS * BLADES; for (const k in L.attributes) G.setAttribute(k, L.attributes[k]); G.setIndex(L.index); this.inst = {}; for (const k of ['iAt', 'iTurn', 'iBend', 'iWhat']) { this.inst[k] = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); this.inst[k].setUsage(THREE.DynamicDrawUsage); G.setAttribute(k, this.inst[k]); } G.instanceCount = most;
    this.leafMesh = add(G, new THREE.ShaderMaterial({ name: 'broodkeeper leaves', uniforms: this.leaves, vertexShader: LEAF_VERTEX, fragmentShader: LEAF_FRAGMENT, side: THREE.DoubleSide, ...SOFT_EDGE }), 'broodkeeper leaves');
    const random = rng(77); this.tips = LIMBS.map(() => ({ o: V(), v: V(), p: V(), own: random(), fresh: true, big: 1 }));
    this.meshes = [this.mesh, this.leafMesh]; this.clumps = [];                                                 // the weed: { x, z (from his spot), tall (m), grown 0..1, own, sway: V (how far its top is off), turn }
    this.chest = V(); this.eyeAt = V(); this.mouth = V(); this.eggsAt = V(); this.tailAt = V(); this.trail = [0, 1, 2, 3].map(() => ({ x: 0, v: 0 })); this.was = V(); this.wasYaw = 0; this.spin = 0; this.loose = true;
    this.gaze = [V(1, 0, 0), V(-1, 0, 0)]; this.reset();
  }
  dispose() { this.holder.removeFromParent(); for (const m of [this.mesh, this.leafMesh]) { m.geometry.dispose(); m.material.dispose(); } }
  ground(x, z) { return this.land.at(this.home.x + x, this.home.z + z) - this.home.y; }
  reset() { this.loose = true; for (const q of this.trail) q.x = q.v = 0; for (const t of this.tips) { t.fresh = true; t.big = 1; } this.update(0); }

  // his spine, from `pose` (o): out from his chest both ways, turning a little at each point
  spine(o) {
    const N = this.nodes, t = this.t, [a, b, c, d] = this.trail; _e.set(-o.pitch, o.yaw, -o.roll); _r.setFromEuler(_e); const root = N[CHEST]; root.t.set(0, 0, 1).applyQuaternion(_r); root.u.set(0, 1, 0).applyQuaternion(_r); root.p.set(this.home.x + o.x, this.home.y + o.y, this.home.z + o.z);
    const turned = (from, to, up, side) => { _t.copy(from.t); _u.copy(from.u); _s.crossVectors(_u, _t); const cu = cos(up), su = sin(up); to.t.copy(_t).multiplyScalar(cu).addScaledVector(_u, su); _x.copy(_u).multiplyScalar(cu).addScaledVector(_t, -su); const cs = cos(side), ss = sin(side); _z.copy(to.t); to.t.multiplyScalar(cs).addScaledVector(_s, ss); to.u.copy(_x); };
    const bend = (i) => { let up = 0, side = 0; for (const B of BENDS) if (B.w[i]) { if (B.up) up += o[B.name] * B.w[i]; else side += o[B.name] * B.w[i]; } return [up, side]; };
    for (let i = CHEST; i > 0; i--) { const [up, side] = bend(i - 1); turned(N[i], N[i - 1], up + 0.010 * o.swim * sin(t * 1.9 + i * 0.5), side + 0.012 * o.swim * sin(t * 1.3 + i * 0.4)); N[i - 1].p.copy(N[i].p).addScaledVector(_d.copy(N[i].t).add(N[i - 1].t).normalize(), STEP); }
    for (let i = CHEST; i < NODES - 1; i++) { const [up, side] = bend(i), k = (i - CHEST) / (NODES - 1 - CHEST), late = i < 14 ? a : i < 17 ? b : i < 20 ? c : d; turned(N[i], N[i + 1], up + o.swim * 0.02 * (0.3 + k) * sin(t * 1.7 - k * 4) + this.dip * 0.05 * k, side + late.x * 0.12 + o.swim * 0.045 * (0.2 + k) * sin(t * 2.1 - k * 4.6)); N[i + 1].p.copy(N[i].p).addScaledVector(_d.copy(N[i].t).add(N[i + 1].t).normalize(), -STEP); }
    for (let i = 0; i < NODES; i++) if (i !== CHEST) { const p = N[i].p, low = this.land.at(p.x, p.z) + girth(i / (NODES - 1), 2) * this.fat, d = p.y - low; if (d < LIE) p.y = low + LIE * Math.exp(d / LIE - 1); }      // (his tail and his snout lie along the ground, and don't go into it)
  }
  // a place on him in the world: u down him, x across, y up (m)
  on(u, x, y, to) { const f = clamp(u) * (NODES - 1), i = min(NODES - 2, floor(f)), k = f - i, A = this.nodes[i], B = this.nodes[i + 1]; _t.copy(A.t).lerp(B.t, k).normalize(); _u.copy(A.u).lerp(B.u, k).normalize(); _s.crossVectors(_u, _t); return to.copy(A.p).lerp(B.p, k).addScaledVector(_s, x * this.fat).addScaledVector(_u, y * this.fat); }      // (and leaves its way on, up and across in _t, _u, _s)
  // one eye (0 his left, 1 his right) turns to a place in the world, as far as it can
  look(eye, at, k) { const N = this.nodes[4]; _d.copy(at).sub(this.eyeAt); _s.crossVectors(N.u, N.t); _q.set(_d.dot(_s), _d.dot(N.u), _d.dot(N.t)).normalize(); const s = eye ? -1 : 1; if (_q.x * s < 0.35) { _q.x = 0.35 * s; _q.normalize(); } this.gaze[eye].lerp(_q, k).normalize(); }

  // Draw `pose`, dt later than the last time
  update(dt) {
    this.t += dt; const o = Object.assign(_o, this.pose), U = this.uniforms, N = this.nodes, t = this.t, wind = this.wind || (this.wind = V());
    // what his tail trails: he turns, or goes sideways, and each piece of it follows, slower and further than the last
    const fresh = this.loose; if (fresh) { this.was.set(o.x, o.y, o.z); this.wasYaw = o.yaw; this.spin = 0; this.dip = 0; }
    if (dt > 0) { const w = Math.atan2(sin(o.yaw - this.wasYaw), cos(o.yaw - this.wasYaw)) / dt, vx = (o.x - this.was.x) / dt, vy = (o.y - this.was.y) / dt, vz = (o.z - this.was.z) / dt, across = vx * cos(o.yaw) - vz * sin(o.yaw), want = clamp(w * 0.55 + across * 2.6, -4.5, 4.5); this.dip += (clamp(-vy * 5, -3, 3) - this.dip) * (1 - exp(-6 * dt)); let to = want; const n = max(1, Math.ceil(dt / 0.008)), h = dt / n; this.trail.forEach((q, i) => { const s = (TAU * [2.6, 1.9, 1.5, 1.2][i]) ** 2, d = 2 * [0.6, 0.5, 0.42, 0.36][i] * sqrt(s); for (let k = 0; k < n; k++) { q.v += (s * (to - q.x) - d * q.v) * h; q.x += q.v * h; } to = q.x * 1.05; }); }
    this.was.set(o.x, o.y, o.z); this.wasYaw = o.yaw; this.spine(o);
    const heat = this.heat; N.forEach((q, i) => { U.uP.value[i].set(q.p.x, q.p.y, q.p.z, this.fat); U.uU.value[i].set(q.u.x, q.u.y, q.u.z, heat ? heat(i / (NODES - 1)) : 0); });
    this.chest.copy(N[CHEST].p); this.on(EYE, 0, 0.003, this.eyeAt); this.on(0, 0, 0, this.mouth); this.on(0.66, 0, -girth(0.66, 2), this.eggsAt); this.on(0.9, 0, 0, this.tailAt);
    U.uRuff.value = o.ruff; U.uChest.value = o.breath + 0.35 * sin(t * 1.6); U.uBeat.value = t * 34; U.uHatch.value = this.hatched; U.uGape.value = o.gape; U.uGlow.value = o.glow; U.uHide.value = clamp(o.hide); U.uRage.value = this.rage; U.uLine.value = this.line; U.uLidL.value = U.uLidR.value = o.eye;
    for (const W of [U, this.leaves]) { W.uSick.value = this.sick; W.uHope.value = this.hope; W.uFlash.value = this.flash; } U.uGazeL.value.copy(this.gaze[0]); U.uGazeR.value.copy(this.gaze[1]);
    this.leafy(dt, o, fresh); this.loose = false;
    const S = this.mesh.geometry.boundingSphere; S.center.copy(N[12].p); let far = 0; for (const q of N) far = max(far, S.center.distanceTo(q.p)); S.radius = far + 0.07;
  }
  leafy(dt, o, fresh) {
    const { iAt, iTurn, iBend, iWhat } = this.inst, n = max(1, Math.ceil(dt / 0.012)), h = dt / n; let k = 0; const set = (a, x, y, z, w) => { a.array[k * 4] = x; a.array[k * 4 + 1] = y; a.array[k * 4 + 2] = z; a.array[k * 4 + 3] = w; };
    const S = this.leafMesh.geometry.boundingSphere; S.center.copy(this.home); let far = 0.3;
    LIMBS.forEach(([u, round, stalk, size, back], i) => {
      const T = this.tips[i], c = cos(round), s = sin(round), gone = this.torn && TORN.includes(i) ? this.torn : 0; T.big = (1 - gone) * (1 - 0.999 * clamp(o.up)); const long = (stalk + size * 0.9) * 0.1 * o.leaf * T.big * 1.05; this.on(u, c * girth(u, 1) * 0.9, s * girth(u, 2) * 0.9, _p);
      // which way it stands: out from him, leaning back; laid flat along him; or (hidden: o.up) none of it: then he is `self`, a clump among the clumps
      const wide = 1 + 0.35 * o.spread; _d.copy(_s).multiplyScalar(c * wide).addScaledVector(_u, s).addScaledVector(_t, -back * 0.5 * (1 - 0.6 * o.spread) - 2.6 * o.flat).normalize();
      _x.copy(_t).addScaledVector(_d, -_t.dot(_d)); if (_x.lengthSq() < 1e-4) _x.copy(_s); _x.normalize(); _z.crossVectors(_x, _d); _m.makeBasis(_x, _d, _z); _r.setFromRotationMatrix(_m);
      _q.copy(_p).addScaledVector(_d, long);                          // where its tip would be; the tip itself is a weight on a spring there, in still air
      if (fresh || T.fresh) { T.p.copy(_q); T.v.set(0, 0, 0); T.fresh = false; }
      const kS = (TAU * (1.05 + 0.5 * T.own + 1.4 * o.flat)) ** 2, kD = 2 * 0.3 * sqrt(kS); for (let q = 0; q < n; q++) { T.v.x += ((_q.x - T.p.x) * kS - (T.v.x - this.wind.x) * kD) * h; T.v.y += ((_q.y - T.p.y) * kS - (T.v.y - this.wind.y) * kD) * h; T.v.z += ((_q.z - T.p.z) * kS - (T.v.z - this.wind.z) * kD) * h; T.p.addScaledVector(T.v, h); }
      T.o.copy(T.p).sub(_q); const l = T.o.length(), most = long * 0.95; if (l > most) { T.o.multiplyScalar(most / l); if (l > most * 1.6) T.p.copy(_q).add(T.o); }
      set(iAt, _p.x, _p.y, _p.z, long); set(iTurn, _r.x, _r.y, _r.z, _r.w); set(iBend, T.o.x, T.o.y, T.o.z, T.own); set(iWhat, clamp(o.hide), 1.05, 0, 0); k++; far = max(far, S.center.distanceTo(_p) + long * 2);
    });
    for (const C of o.up > 0.001 && this.self ? [...this.clumps, this.self] : this.clumps) for (let b = 0; b < BLADES; b++) {
      const own = (C.own * 7.7 + b * 0.37) % 1, a = C.turn + b * TAU / BLADES, tall = C.tall * C.grown * (1 - 0.28 * b * (0.5 + own)); _p.set(this.home.x + C.x + sin(a) * 0.022, 0, this.home.z + C.z + cos(a) * 0.022); _p.y = this.land.at(_p.x, _p.z) - 0.006; const lean = 0.16 + 0.16 * own; _d.set(sin(a) * lean, 1, cos(a) * lean).normalize(); _x.set(cos(a + own), 0, -sin(a + own)); _x.addScaledVector(_d, -_x.dot(_d)).normalize(); _z.crossVectors(_x, _d); _m.makeBasis(_x, _d, _z); _r.setFromRotationMatrix(_m);
      set(iAt, _p.x, _p.y, _p.z, max(1e-4, tall)); set(iTurn, _r.x, _r.y, _r.z, _r.w); set(iBend, C.sway.x * (0.85 + 0.3 * own), C.sway.y, C.sway.z * (0.85 + 0.3 * own), own); set(iWhat, 0, 0.72, 1, 0); k++; far = max(far, S.center.distanceTo(_p) + 0.6);
    }
    this.leafMesh.geometry.instanceCount = k; for (const q in this.inst) this.inst[q].needsUpdate = true; S.radius = far;
  }
}
