// The Broodkeeper's body: a leafy sea dragon father, 60 cm along his curve, and the weed he hides in. Three draws: his skin (with his horns, thorns, fins, eyes and eggs), his leaves, and the weed. Their shapes are made in broodkeeper-skin.js.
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
import { RINGS, EGG, EGGS, EYE, EYEBALL, FIN, HINGE, HORN, LEN, MOUTH, SKIN, THORN, girth, growLimb, growSkin, SIZE } from './broodkeeper-skin.js';
export { EGGS };

const TAU = Math.PI * 2, { sin, cos, sqrt, abs, min, max, floor, PI, hypot, exp, pow, atan2 } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, wrap = (a) => atan2(sin(a), cos(a));
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), f1 = (v) => v.toFixed(5);

export const NODES = 25, CHEST = 10;                                  // how many points his spine has, and which one he is moved by
const STEP = LEN / (NODES - 1);
const LIE = 0.022;                                                    // m of air there is always under his tail and his snout

// One moment of him. Metres from his spot, radians
export const REST = {
  x: 0, y: 0.27, z: 0, yaw: 0, pitch: 0.5, roll: 0,                   // his chest: over the ground of his spot, which way he faces, breast up, over on his left side
  neck: 0.7, nyaw: 0, head: -1.3, hyaw: 0,                            // his neck arched up, and to his left; his head on it, the same
  belly: 0.3, tail: 0.5, tail2: -0.7, curl: -2.1, tyaw: 0, tyaw2: 0,  // the bends behind his chest, under him (less than 0: up over him): his belly, his tail, the end of it, its tip; and to his left
  gape: 0.06, ruff: 0, leaf: 1, flat: 0, spread: 0, up: 0,            // his mouth (0..1); his spines standing out and his sail open; his leaves' size, laid back along him, spread wide, and all turned to stand up like weed
  hide: 0, glow: 0, eye: 1, breath: 0, swim: 1,                       // how far he can't be seen; his pearls alight; his lids (0 shut); his chest full; how much of a wave runs down him
};
// where along him each bend is made: [the pose's name, from, to, up and down (1) or across (0)]
const BENDS = [['neck', 0.24, 0.4, 1], ['nyaw', 0.24, 0.4, 0], ['head', 0.14, 0.26, 1], ['hyaw', 0.14, 0.26, 0], ['belly', 0.42, 0.56, 1], ['tail', 0.54, 0.74, 1], ['tyaw', 0.5, 0.74, 0], ['tail2', 0.72, 0.88, 1], ['tyaw2', 0.72, 0.92, 0], ['curl', 0.84, 1, 1]].map(([name, a, b, up]) => {
  const w = Array.from({ length: NODES - 1 }, (_, i) => { const u = (i + 0.5) / (NODES - 1); return max(0, sin(PI * clamp((u - a) / (b - a)))) ** 0.7; }), all = w.reduce((p, q) => p + q, 0); return { name, up, w: w.map((v) => v / all) };
});
// He moves as a ribbon in water does, not as a figure with joints: each point of his spine does what his chest did a moment ago (LATE: s, by point), so that every turn, lunge and crack runs down
// him and out at the tip of his tail. PAST is how many moments he remembers, TOLD what of each
const LATE = Array.from({ length: NODES }, (_, i) => (i < CHEST ? 0.045 * (CHEST - i) / CHEST : 0.24 * ((i - CHEST) / (NODES - 1 - CHEST)) ** 1.15)), PAST = 72, TOLD = [...BENDS.map((B) => B.name), 'pitch', 'yaw'], P_ = TOLD.length - 2, Y_ = TOLD.length - 1;
// his leaf limbs: [where along him, how far round (PI/2: his back), how long its stalk, how big its leaves (dm), how far it leans back]
const LIMBS = [[.214, PI / 2 + .5, .30, .36, 1.2], [.214, PI / 2 - .5, .30, .36, 1.2], [.186, -PI / 2, .18, .26, .9], [.262, PI / 2 + .25, .60, .52, .4], [.262, PI / 2 - .35, .55, .50, .4], [.37, PI / 2 + .2, .62, .58, .6], [.37, PI / 2 - .3, .60, .55, .6], [.47, PI / 2, .62, .60, .7], [.33, -PI / 2 + .3, .42, .46, .7], [.33, -PI / 2 - .3, .42, .46, .7], [.485, -PI / 2, .40, .44, .8], [.575, PI / 2, .55, .52, .7], [.665, PI / 2 + .2, .50, .46, .7], [.755, PI / 2, .42, .38, .8], [.84, PI / 2, .30, .28, .8], [.84, -PI / 2, .26, .24, .8]];
export const TORN = [1, 4, 6, 8, 11, 13, 14];                         // the ones he loses when he is angry
export const CLUMPS = 9, BLADES = 3;                                  // the most clumps of weed there can be, and limbs to a clump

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
attribute vec4 aOn, aRise, aWhat;   // aOn: across him, up, ahead (m), and how far down him; aRise: which way it goes out when his spines stand, his sail opens or he breathes, and how it goes with his jaw; aWhat: what it is, a number of its own (on his skin: how high it stands), how far round him or along a fin, how open to the sky
uniform float uRuff, uChest, uBeat, uHatch, uGape, uGround; varying vec3 vN, vP, vB, vNb, vLow, vLook; varying vec4 vWhat; varying float vU, vHeat, vHaze;
${SPINE}
void main() {
  Bone b = boneAt(aOn.w); float kind = floor(aWhat.x + 0.5); vec3 p = aOn.xyz, n = normal;
  if (kind == ${THORN}.0) p += aRise.xyz * (0.72 + 0.55 * uRuff);
  else if (kind == ${FIN}.0) { bool sail = aWhat.y > 1.5; float open = sail ? 0.34 + 0.72 * clamp(uRuff, -0.2, 1.1) : 1.0, beat = sin(uBeat * (sail ? 0.13 : 1.0) + aWhat.z * (sail ? 0.55 : 1.1) + aWhat.y * 9.0) * aRise.w; p += aRise.xyz * vec3(1.0, open, sail ? 1.6 - 0.6 * open : 1.0); p.x += (sail ? 0.004 : 0.0065) * beat * (1.0 - step(0.5, aWhat.y) * step(aWhat.y, 1.5)); p.z += 0.005 * beat * step(0.5, aWhat.y) * step(aWhat.y, 1.5); }
  else if (kind == ${EGG}.0) { float gone = clamp(uHatch - aWhat.y, 0.0, 1.0); p -= aRise.xyz * (gone * 0.62 + 0.10 * sin(gone * 3.14159)); }
  else { p += aRise.xyz * uChest; float g = uGape * 0.62 * aRise.w, c = cos(g), s = sin(g), ahead = (${f1(HINGE + 0.008)} - aOn.w) * ${f1(LEN)} + p.z; vec2 q = vec2(p.y * c - ahead * s, ahead * c + p.y * s); p.z += q.y - ahead; p.y = q.x; n.yz = vec2(n.y * c - n.z * s, n.z * c + n.y * s); }      // (his jaw hangs from its hinge)
  p.xy *= b.fat; mat3 M = mat3(b.side, b.up, b.on); vP = b.at + M * p; vN = M * n; vNb = n; vLook = (cameraPosition - vP) * M;
  vB = (vec3(aOn.xy + aRise.xy, aOn.w * ${f1(LEN)} - aOn.z)) / ${f1(SIZE)}; vWhat = aWhat; vU = aOn.w; vHeat = b.heat;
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
const BUMP = /* glsl */`// n, tipped by a height h (m) that is only known pixel by pixel
vec3 bumped(vec3 n, float h) { vec3 dx = dFdx(vP), dy = dFdy(vP), a = cross(dy, n), b = cross(n, dx); float det = dot(dx, a); vec3 g = sign(det) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(det) * n - g); }`;
const FRAGMENT = /* glsl */`${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${MARK}${LIGHT}
uniform float uGlow, uHatch, uHide, uRimK, uRage, uLine, uLidL, uLidR, uGape, uSlit; uniform vec3 uOlive, uGold, uPlum, uPale, uBar, uPearlA, uPearlB, uYolk, uIris, uGazeL, uGazeR, uThin, uFlesh;
varying vec3 vN, vP, vB, vNb, vLow, vLook; varying vec4 vWhat; varying float vU, vHeat, vHaze;
${BUMP}
// what is wet shines twice: a broad sheen and a hard glint, and the sky in it, most where it turns away
vec3 wet(vec3 v, vec3 n, float ao, float how) {
  vec3 h = normalize(v + uMoonDir), j = uJ + vec3(0.0, 0.07, 0.0) - vP; float nh = max(0.0, dot(n, h)), away = pow(1.0 - max(0.0, dot(n, v)), 4.0);
  return ((uMoon * (0.35 * pow(nh, 26.0) + 1.1 * pow(nh, 190.0)) + mix(uUnder, uSky, smoothstep(-0.2, 0.7, reflect(-v, n).y)) * (0.04 + 0.55 * away)) * (0.35 + 0.65 * ao) + uJellyColor * uJellyLight / (dot(j, j) + 0.012) * 0.10 * pow(max(0.0, dot(n, normalize(v + normalize(j)))), 60.0)) * how;
}
void main() {
  #include <logdepthbuf_fragment>
  thin(uHide);
  vec3 v = normalize(cameraPosition - vP), n = normalize(vN); float kind = floor(vWhat.x + 0.5), ao = vWhat.w, sick = uSick * smoothstep(uLine - 0.08, uLine + 0.02, vU), beside, near = length(dFdx(vP)); vec3 col;
  if (!gl_FrontFacing && (kind == ${FIN}.0 || kind == ${MOUTH}.0)) n = -n;
  float nv = max(0.0, dot(n, v)), hot = clamp(vHeat, 0.0, 1.0);
  if (kind == ${EYEBALL}.0) {
    // an eye with a depth to it: under a clear dome, a disc of gold fibers set back in the dark, and in that a slit. His lids slant down to his snout while he is sick, and he glares from under them
    vec3 d = normalize(vNb), look = normalize(vLook); float left = step(0.0, vB.x); vec3 g = mix(uGazeR, uGazeL, left); float lid = mix(uLidR, uLidL, left); vec3 in_ = refract(-look, d, 0.72); float down = dot(in_, g); vec3 q = d + in_ * clamp((0.66 - dot(d, g)) / min(down, -0.15), 0.0, 1.2) - g * 0.66;
    vec3 up = normalize(vec3(0.0, 1.0, 0.0) - g * g.y), across = cross(up, g); vec2 e = vec2(dot(q, across), dot(q, up)); float r = length(e), a = atan(e.y, e.x), px = max(fwidth(r), 1e-3), open = mix(0.31, 0.075, uSlit * uSick), tall = mix(0.33, 0.56, uSlit * uSick), far = smoothstep(0.04, 0.13, px);
    float slit = abs(e.x) - open * sqrt(max(0.0, 1.0 - pow(abs(e.y) / tall, 2.0))) * (1.0 - 0.18 * sin(e.y * 26.0) * uSick), pupil = max(1.0 - smoothstep(-px, px, slit), 0.0) * step(abs(e.y), tall), iris = smoothstep(0.70 + px, 0.70 - px, r);
    float ray = texture2D(uNoise, vec2(a * 1.6, r * 0.22)).g, fine = texture2D(uNoise, vec2(a * 4.2, r * 0.5 + 0.3)).r, ring = smoothstep(0.05, 0.13, max(slit, 0.0)); vec3 fibers = mix(uIris * 1.5, mix(uIris, uHot, 0.55 * uRage * sick) * vec3(0.8, 0.42, 0.25), smoothstep(0.16, 0.62, r + 0.25 * (ray - 0.5))) * (0.25 + 1.6 * ray * ray + 0.9 * fine * fine) * mix(1.4, 0.8, ring) * mix(1.0, 0.12, smoothstep(0.54, 0.70, r));
    vec3 white = mix(uPlum * 0.22, uHot * 0.25, 0.5 * sick * smoothstep(0.62, 0.70, texture2D(uNoise, vec2(a * 0.8, r * 0.9)).a)); vec3 L = lightAt(vP, n, vLow, 1.0, beside), inside = mix(white, fibers, iris) * (1.0 - pupil); float shade = smoothstep(0.75, 0.1, d.y) * 0.6 + 0.4;
    col = inside * (0.30 + 0.95 * L) * shade + fibers * iris * (1.0 - pupil) * (0.12 + (0.30 + 0.5 * uRage + 0.8 * far) * sick) + uHot * hot * 0.35 * iris;
    float slant = uSlit * uSick * 0.46 * d.z, line = d.y + slant, top = mix(-0.35, mix(0.98, 0.50, uSlit * uSick), lid), shut = max(smoothstep(-0.02, 0.02, line - top), smoothstep(-0.02, 0.02, mix(-0.38, -0.86, lid) - d.y + 0.2 * slant)); vec3 lidded = mix(uPlum * 0.5, uGold * 0.62, 0.5 + 0.5 * sin(line * 34.0)) * L; lidded += wet(v, n, 1.0, 0.6);
    col = mix(col + uMoon * 2.6 * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 420.0) + wet(v, n, 1.0, 0.9), lidded, shut); col *= 1.0 - 0.75 * smoothstep(0.10, 0.0, abs(line - top)) * step(line, top);
  } else if (kind == ${EGG}.0) {
    // an egg with a pearl grown round it: something small lies curled in the light inside. Once it is open: the empty cup
    vec3 h = normalize(v + uMoonDir); float gone = clamp(uHatch - vWhat.y, 0.0, 1.0), own = fract(vWhat.y * 0.618), film = 0.5 + 0.5 * sin(nv * 5.0 + own * 6.3 + vNb.x * 2.0); vec3 nacre = mix(uPearlA, uPearlB, film);
    vec2 q = vec2(dot(n, normalize(cross(vec3(0.0, 1.0, 0.0), v) + 1e-4)), n.y); float a = own * 6.28 + uT * 0.12 * (own - 0.5), c = cos(a), s = sin(a); q = mat2(c, -s, s, c) * q; float r = length(q - vec2(0.05, 0.0));
    float curled = smoothstep(0.24, 0.05, abs(r - 0.36)) * smoothstep(-2.6, 0.4, atan(q.y, q.x)) * 0.75, eye = smoothstep(0.2, 0.08, length(q - vec2(-0.27, 0.16)));
    vec3 L = lightAt(vP, n, vLow, ao, beside); col = nacre * 0.62 * L; float in_ = smoothstep(0.1, 0.9, nv) * (1.0 - 0.7 * curled) * (1.0 - 0.85 * eye);
    col += uYolk * in_ * (0.62 + 0.10 * sin(uT * 1.7 + own * 9.0)) * (0.8 + 0.8 * uHope) + nacre * pow(1.0 - nv, 3.0) * 0.35 + uMoon * pow(max(0.0, dot(n, h)), 90.0) * 0.9;
    col = mix(col, uHot * (0.55 + 1.1 * in_ + 0.7 * pow(1.0 - nv, 2.0)), clamp(uGlow * 1.05, 0.0, 1.0)); col = mix(col, nacre * L * 0.45 * (0.3 + 0.7 * smoothstep(0.5, 0.0, nv)), gone);
  } else if (kind == ${FIN}.0) {
    // a fin: rays of bone, and between them skin so thin that the moon comes through it
    float ray = pow(abs(cos(vWhat.z * 3.14159)), 10.0), tip = length(vB.xy) * 9.0; vec4 a = texture2D(uNoise, vB.yz * 9.0); vec3 L = lightAt(vP, n, vLow, mix(0.6, 1.0, ray), beside), skin = mix(mix(uPlum, uThin, a.r), uBar, 0.35 * a.g);
    col = mix(skin * (0.7 + 0.5 * a.b), uPale * 0.8, ray) * L + skin * 1.7 * uMoon * max(0.0, -dot(n, uMoonDir) * 0.8 + 0.2) * (1.0 - ray) + wet(v, n, 0.7, 0.5); col += uHot * sick * (0.05 + 0.5 * uRage + hot) * (1.0 - ray) * (0.3 + 0.7 * smoothstep(0.35, 0.8, a.r)) * 0.5;
  } else if (kind == ${MOUTH}.0) {
    // the wet dark red of his mouth: folds across it, a vein or two, dark down the middle; and only far back in his throat, a glow
    float deep = smoothstep(0.75, 1.3, vWhat.z), tongue = step(0.01, vWhat.y); vec4 a = texture2D(uNoise, vB.xz * vec2(26.0, 14.0)), f = texture2D(uNoise, vB.xz * 60.0 + 0.3); float fold = 0.5 + 0.5 * sin(vB.z * 1500.0 + 5.0 * a.r + abs(vB.x) * 900.0);
    n = bumped(n, smoothstep(0.0010, 0.0002, near) * (0.0006 * fold + 0.0002 * f.g)); vec3 L = lightAt(vP, n, vLow, ao, beside), flesh = mix(uFlesh * 0.35, uFlesh, clamp(0.25 + 0.55 * a.g + 0.35 * fold, 0.0, 1.0)); flesh = mix(flesh, uPlum * 0.35, 0.65 * smoothstep(0.45, 0.70, a.a)); flesh = mix(flesh, flesh * 1.4 + 0.03, tongue);
    col = flesh * L * mix(0.35, 1.25, ao) + wet(v, n, ao, 0.45) + uHot * sick * clamp(uGape, 0.0, 1.0) * deep * deep * (0.35 + 0.4 * a.b) * (0.8 + 0.2 * sin(uT * 9.0));
  } else {
    // his armor: near black in its joints, olive and old gold over its plates, bone along every ridge and lip, violet bars down his sides; and his horns, spines and teeth, bone at the tip and dark at the root
    vec3 w3 = abs(normalize(vNb)); w3 /= w3.x + w3.y + w3.z; vec3 q = vB * 7.0; vec4 a = texture2D(uNoise, q.zy) * w3.x + texture2D(uNoise, q.xz + 0.4) * w3.y + texture2D(uNoise, q.xy) * w3.z, f = texture2D(uNoise, vB.zy * 31.0) * w3.x + texture2D(uNoise, vB.xz * 31.0) * (1.0 - w3.x), g = texture2D(uNoise, vB.zy * 74.0 + 0.2) * w3.x + texture2D(uNoise, vB.xz * 74.0) * (1.0 - w3.x);
    bool bone = kind == ${THORN}.0 || kind == ${HORN}.0; float v_ = bone ? vWhat.y : 0.0, high = bone ? 0.0 : clamp(vWhat.y, 0.0, 1.0), tooth = bone && kind == ${HORN}.0 && vWhat.z > 8.0 ? 1.0 : 0.0, armor = smoothstep(${f1(0.212)}, 0.235, vU), side = 1.0 - abs(vNb.y);
    float wart = smoothstep(0.46, 0.74, f.g), fade = smoothstep(0.0010, 0.0002, near); vec3 bent = bumped(n, fade * (bone ? 0.0004 * sin(v_ * 60.0) * (1.0 - v_) * (1.0 - tooth) * step(4.5, kind) : 0.0007 * wart));
    vec3 base = mix(uOlive, uGold, smoothstep(0.34, 0.66, a.r * 0.6 + f.g * 0.4 + 0.12 * uHope)); base = mix(base, uPlum, 0.85 * smoothstep(0.50, 0.70, a.a)); base = mix(base, uPlum * 0.45, 0.80 * smoothstep(0.55, 0.25, ao) * (1.0 - high)); base = mix(base, uPale, 0.85 * smoothstep(0.35, 0.95, high) * (0.55 + 0.45 * f.r)); base = mix(base, uGold * 1.15, 0.35 * wart * (1.0 - high)); base = mix(base, uPlum * 0.5, 0.75 * smoothstep(0.0, 0.95, vNb.y + 0.3 * (a.g - 0.5)) * (1.0 - high));      // (dark along his back, as what lives in the sea is)
    float bars = smoothstep(0.35, 0.8, sin(vU * 3.14159 * 23.0 + 1.6 * (a.g - 0.5))) * smoothstep(0.24, 0.28, vU) * smoothstep(0.62, 0.50, vU) * smoothstep(0.30, 0.75, side); base = mix(base, uBar, 0.75 * bars * (1.0 - 0.7 * high));
    vec2 e = vec2((vU - ${f1(EYE)}) * 6.0, vB.y * 10.0 - 0.36); float er = length(e * vec2(1.0, 1.0)); base = mix(base, uPlum * 0.4, 0.9 * smoothstep(0.35, 0.8, abs(sin(atan(e.y, e.x) * 5.5 + 0.6 * a.g))) * smoothstep(0.42, 0.16, er) * (1.0 - armor)); base = mix(base, uPlum * 0.25, smoothstep(0.17, 0.12, er) * (1.0 - armor));      // (dark round his eyes, and rays out from them)
    if (bone) { base = mix(mix(uPlum * 0.7, uOlive, 0.4 * a.r), uPale * 1.05, smoothstep(0.05, 0.85, v_ + 0.25 * (f.g - 0.5))); base = mix(base, mix(uGold * 0.7, uPale * 1.25, smoothstep(0.0, 0.45, v_)), tooth); }
    base = mix(base, uThin, 0.4 * uRage * (1.0 - high) * float(!bone) * smoothstep(0.24, 0.34, vU)); base *= 0.62 + 0.62 * f.r;
    vec3 L = lightAt(vP, bent, vLow, ao, beside); col = base * L * 1.4 * mix(0.45, 1.0, ao) + base * vec3(1.0, 0.5, 0.25) * uMoon * pow(clamp(1.0 - abs(dot(bent, uMoonDir)), 0.0, 1.0), 3.0) * 0.3 + wet(v, normalize(n * 1.5 + bent), ao, bone ? 0.8 : 0.55 + 0.6 * g.b);
    col = shoreMark(col, vB * 2.0, 0.7, 0.65 * sick * mix(0.25, 1.0, armor) * (bone ? 0.35 * (1.0 - v_) : 1.0) * (1.0 - tooth) * (1.0 + 0.3 * uRage) * (1.0 - uHide), smoothstep(0.45, 0.1, nv) * uRimK);
    col += uPulse * uHope * (1.0 - sick) * 0.10 * smoothstep(0.75, 1.0, sin(uT * 1.1 - vU * 9.0)) + uCorruptEdge * uSick * smoothstep(0.03, 0.0, abs(vU - uLine)) * step(0.0, uLine) * 0.8;
    // in his joints a heat shows between the plates, more of it the angrier he is, going down him in slow waves
    float step_ = fract(vU * ${f1(RINGS)}), joint = bone ? 0.0 : (smoothstep(0.30, 0.02, step_) + smoothstep(0.95, 1.0, step_)) * armor * (1.0 - 0.6 * high); col += uHot * joint * sick * (0.05 + 0.75 * uRage) * (0.45 + 0.55 * sin(uT * 3.4 - vU * 21.0)) * (0.4 + 1.2 * a.b);
    col = mix(col, uHot * (0.45 + 0.7 * pow(1.0 - nv, 2.0) + 0.5 * v_), hot * (bone ? 0.25 + 0.75 * v_ : 0.25 + 0.6 * max(high, joint)) * (1.0 - 0.6 * tooth));
  }
  col += uFlash; gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const LEAF_VERTEX = /* glsl */`${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aLeaf, iAt, iTurn, iBend, iWhat;   // aLeaf: along a leaf, across it (-1..1), which leaf (2: its stalk), how far along the limb; iAt: where it is joined on, how long; iTurn: turned (a quaternion); iBend: how far its tip is from where it would stand, a number of its own; iWhat: hidden, how wide, his (0) or weed (1), how high the ground is under it (his only)
uniform float uGround; varying vec3 vN, vP, vLow; varying vec4 vLeaf, vOwn; varying float vHaze;
vec3 turnBy(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 p = position; p.xz *= iWhat.y; float far = clamp(length(position), 0.0, 1.3), k = far * far; p *= iAt.w; p = turnBy(iTurn, p); vec3 b = iBend.xyz * k; float l = length(iBend.xyz) / max(1e-4, iAt.w);
  p = p * (1.0 - 0.30 * min(1.0, l * l) * k) + b;                    // (bent, it does not grow longer)
  vN = turnBy(iTurn, normal); if (aLeaf.z < 1.5) p += vN * iAt.w * aLeaf.x * (0.035 * sin(uT * 2.3 + iBend.w * 40.0 + aLeaf.z * 17.0 - aLeaf.x * 4.0) + 0.014 * aLeaf.y * sin(uT * 5.1 + aLeaf.z * 31.0 - aLeaf.x * 9.0));
  vP = iAt.xyz + p; vLeaf = aLeaf; vOwn = vec4(iBend.w, iWhat.x, 0.0, iWhat.z);
  if (iWhat.z < 0.5) { float over = vP.y - iWhat.w - 0.004; if (over < 0.022) vP.y += 0.022 * exp(over / 0.022 - 1.0) - over; }      // (his leaves lie on the ground, and don't go into it)
  vec4 g = texture2D(uGlowMap, onMap(vP.xz)), w = texture2D(uWeave, onMap(vP.xz)); vLow = (g.rgb * 1.6 + uPulse * w.r * 1.2) * exp(-max(0.0, vP.y - uGround) * 5.0);
  vec4 mv = viewMatrix * vec4(vP, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
const LEAF_FRAGMENT = /* glsl */`${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${MARK}${LIGHT}
uniform vec3 uLeafA, uLeafB, uLeafC, uLeafD; uniform float uWeed; varying vec3 vN, vP, vLow; varying vec4 vLeaf, vOwn; varying float vHaze;
${BUMP}
void main() {
  #include <logdepthbuf_fragment>
  // (weed between you and the jelly, or right at your eye, lets you through)
  vec3 to_ = uJ + vec3(0.0, 0.05, 0.0) - cameraPosition, q_ = vP - cameraPosition; float l_ = length(to_), on_ = dot(q_, to_ / l_), veil = vOwn.w * max(smoothstep(0.42, 0.3, on_), 0.75 * step(on_, l_ - 0.02) * smoothstep(0.13, 0.08, length(q_ - to_ / l_ * on_)));
  thin(max(vOwn.y, veil)); float stalk = step(1.5, vLeaf.z), e = vLeaf.y, u = vLeaf.x, own = fract(vOwn.x * 7.3 + vLeaf.z * 1.37), alpha = 1.0;
  float edge = 0.0; if (stalk < 0.5) { float lobes = 3.0 + 2.5 * own, out_ = 0.52 + 0.48 * pow(abs(sin(u * lobes * 3.14159 + own * 9.0 + (e > 0.0 ? 1.1 : 0.0))), 0.7), tip = smoothstep(1.0, 0.86, u); out_ *= mix(0.35, 1.0, tip); float w = fwidth(e); alpha = clamp((out_ - abs(e)) / max(w, 1e-4) + 0.5, 0.0, 1.0); if (alpha < 0.02) discard; edge = smoothstep(0.20, 0.03, out_ - abs(e)); }
  // a leaf is thick: a rib down it, veins off that toward its tip, and between them it swells. Its underside is another color, so that where it curls it shows
  vec3 v = normalize(cameraPosition - vP), n = normalize(vN); float blade = 1.0 - stalk, under = blade * (gl_FrontFacing ? 1.0 : 0.0), near = length(dFdx(vP)), row = u * 9.0 - abs(e) * 2.2 + own; if (dot(n, v) < 0.0) n = -n;
  float rib = smoothstep(0.16, 0.0, abs(e)), swell = abs(sin(row * 3.14159)), fine = smoothstep(0.55, 0.15, fwidth(row)), vein = blade * max(rib, 0.8 * fine * smoothstep(0.35, 0.05, swell) * (1.0 - 0.5 * abs(e)));
  n = bumped(n, blade * smoothstep(0.0012, 0.0003, near) * (0.0011 * sqrt(swell) * smoothstep(0.02, 0.25, abs(e)) + 0.0010 * rib * (under * 2.0 - 1.0)));
  vec4 a = texture2D(uNoise, vec2(u * 0.9 + own, e * 0.22 + own * 3.0)), f = texture2D(uNoise, vec2(u * 3.1 + own * 5.0, e * 0.8 + own));
  vec3 base = mix(uLeafA, uLeafB, smoothstep(0.35, 0.9, own * 0.55 + 0.4 * f.r + 0.25 * u)); base = mix(base, uLeafC, 0.8 * smoothstep(0.55, 1.0, u + 0.5 * (a.g - 0.5)) * step(0.4, own) * blade); base = mix(base, uLeafD, 0.55 * under); base = mix(base, uLeafD * 0.8, 0.8 * edge * smoothstep(0.1, 0.4, u));
  base = mix(base, mix(uLeafA, uLeafD, 0.25 + 0.3 * own) * 1.15, 0.45 * vOwn.w); base *= (0.75 + 0.5 * f.b) * (1.0 - 0.45 * vein) * mix(1.0, uWeed, vOwn.w) * mix(1.0, mix(0.42, 1.0, smoothstep(0.0, 0.45, u)) * mix(0.6, 1.1, vLeaf.w), blade);      // (dark where leaves crowd at the stalk)
  float beside, m = dot(n, uMoonDir), nv = max(0.0, dot(n, v)); vec3 L = lightAt(vP, n, vLow, mix(0.45, 1.0, vLeaf.w), beside); vec3 col = base * L * 1.7 + (base * 1.6 + vec3(0.03, 0.013, 0.004)) * uMoon * max(0.0, 0.25 - 0.75 * m) * (1.0 - 0.6 * vein) * (1.0 - 0.6 * edge) * blade * 1.2;
  col += uMoon * mix(vec3(1.0), base * 3.0, 0.6) * (pow(max(0.0, dot(n, normalize(v + uMoonDir))), 60.0) * 0.22 + 0.06 * pow(1.0 - nv, 3.0)) * (1.0 - 0.6 * vOwn.w) * (1.0 - 0.7 * under);
  col = shoreMark(col, vec3(e * 0.03, u * 0.15 + own, own * 0.7), vOwn.x, uSick * (1.0 - vOwn.w) * blade * smoothstep(0.3, 0.9, u) * 0.3 * (1.0 - vOwn.y), 0.0);
  col += uFlash * (1.0 - vOwn.w);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ------------------------------------------------------------------ him
const _t = V(), _u = V(), _s = V(), _p = V(), _q = V(), _d = V(), _x = V(), _z = V(), _m = new THREE.Matrix4(), _r = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _o = { ...REST };
export class BroodkeeperModel {
  // world: the stage he lives in (its uniforms and land); home: the ground he was put on. Add `holder` to the scene
  constructor(world, home) {
    this.home = home.clone(); this.land = world.land; this.t = 0; this.pose = { ...REST };
    this.nodes = Array.from({ length: NODES }, () => ({ p: V(), t: V(0, 0, 1), u: V(0, 1, 0), s: V(1, 0, 0) })); this.fat = 1; this.torn = 0; this.sick = 1; this.line = -1; this.hope = 0; this.rage = 0; this.flash = 0; this.hatched = 0; this.heat = null; this.lag = 1;
    const c = (n, d) => ({ value: lit('broodkeeper-' + n, d) }), n = (v) => ({ value: v }), U0 = world.uniforms, vec = () => Array.from({ length: NODES }, () => new THREE.Vector4(0, 0, 0, 1));
    const both = { ...U0, ...markUniforms(U0), uGround: n(home.y), uSick: n(1), uHope: n(0), uFlash: n(0), uHot: { value: lit('hostile-broodkeeper', '#ff2f9e') } };
    const U = this.uniforms = { ...both, uP: n(vec()), uU: n(vec()), uRuff: n(0), uChest: n(0), uBeat: n(0), uHatch: n(0), uGape: n(0), uGlow: n(0), uHide: n(0), uRage: n(0), uLine: n(-1), uLidL: n(1), uLidR: n(1), uRimK: n(LOOK.num('broodkeeper-rim', 0.35)), uGazeL: n(V(1, 0, 0)), uGazeR: n(V(-1, 0, 0)),
      uOlive: c('olive', '#6b6a42'), uGold: c('gold', '#a88a4c'), uPlum: c('plum', '#4a2b45'), uPale: c('ridge', '#cbbb94'), uBar: c('bar', '#8f83b4'), uThin: c('thin', '#7c5a5c'), uPearlA: c('pearl-a', '#f2e4dc'), uPearlB: c('pearl-b', '#c9cfe6'), uYolk: c('egg', '#ff9a5e'), uIris: c('iris', '#e9b45a'), uFlesh: c('flesh', '#8a2c3c'), uSlit: n(1) };
    this.leaves = { ...both, uLeafA: c('leaf-a', '#4c5a3a'), uLeafB: c('leaf-b', '#a08a44'), uLeafC: c('leaf-tip', '#a85c58'), uLeafD: c('leaf-edge', '#4d2f48'), uWeed: n(LOOK.num('broodkeeper-weed', 0.62)) };
    this.holder = new THREE.Group(); this.holder.name = 'broodkeeper';
    const add = (g, mat, name) => { const m = new THREE.Mesh(g, mat); m.name = name; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; g.boundingSphere = new THREE.Sphere(V(), 0.5); this.holder.add(m); return m; };
    this.mesh = add(growSkin().clone(), new THREE.ShaderMaterial({ name: 'broodkeeper skin', uniforms: U, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide }), 'broodkeeper skin');
    this.inst = {}; const paint = new THREE.ShaderMaterial({ name: 'broodkeeper leaves', uniforms: this.leaves, vertexShader: LEAF_VERTEX, fragmentShader: LEAF_FRAGMENT, side: THREE.DoubleSide, ...SOFT_EDGE });
    [this.leafMesh, this.weedMesh] = [[true, LIMBS.length], [false, CLUMPS * BLADES]].map(([his, most]) => { const G = new THREE.InstancedBufferGeometry(), L = growLimb(his), inst = this.inst[his] = {}; for (const k in L.attributes) G.setAttribute(k, L.attributes[k]); G.setIndex(L.index); G.userData = L.userData; for (const k of ['iAt', 'iTurn', 'iBend', 'iWhat']) { inst[k] = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); inst[k].setUsage(THREE.DynamicDrawUsage); G.setAttribute(k, inst[k]); } G.instanceCount = most; return add(G, paint, his ? 'broodkeeper leaves' : 'broodkeeper weed'); });
    const random = rng(77); this.tips = LIMBS.map(() => ({ o: V(), v: V(), p: V(), own: random(), fresh: true, big: 1 }));
    this.meshes = [this.mesh, this.leafMesh, this.weedMesh]; const off = LOOK.num('broodkeeper-detail', 2.4); for (const m of this.meshes) { const g = m.geometry, { far, full } = g.userData; m.onBeforeRender = (r, s, cam) => { const away = this.chest.distanceTo(_x.setFromMatrixPosition(cam.matrixWorld)) > off; g.setDrawRange(away ? 0 : far, away ? far : full); }; }      // (from far off, the light set)
    this.clumps = [];                                                 // the weed: { x, z (from his spot), tall (m), grown 0..1, own, sway: V (how far its top is off), turn }
    this.chest = V(); this.eyeAt = V(); this.mouth = V(); this.eggsAt = V(); this.tailAt = V(); this.trail = [0, 1, 2, 3].map(() => ({ x: 0, v: 0 })); this.was = V(); this.loose = true;
    this.gaze = [V(1, 0, 0), V(-1, 0, 0)]; this.reset();
  }
  dispose() { this.holder.removeFromParent(); for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); } }
  ground(x, z) { return this.land.at(this.home.x + x, this.home.z + z) - this.home.y; }
  reset() { this.loose = true; for (const q of this.trail) q.x = q.v = 0; for (const t of this.tips) { t.fresh = true; t.big = 1; } this.update(0); }

  // remember this moment of him
  told(o, fresh) { const Q = this.past ||= { n: 0, t: new Float32Array(PAST), v: new Float32Array(PAST * TOLD.length), q: Array.from({ length: NODES }, () => new Float32Array(TOLD.length)) }; if (fresh) Q.n = 0; else if (Q.n && this.t - Q.t[(Q.n - 1) % PAST] < 1e-4) Q.n--; const i = Q.n++ % PAST; Q.t[i] = this.t; TOLD.forEach((name, k) => { Q.v[i * TOLD.length + k] = o[name]; }); }
  unwind(n) { const Q = this.past; for (let i = 0; i < PAST; i++) Q.v[i * TOLD.length + P_] -= n; }
  // what he was told `late` s ago, into `to`
  then(late, to) { const Q = this.past, K = TOLD.length, at = this.t - late, first = max(0, Q.n - PAST); let i = Q.n - 1; while (i > first && Q.t[i % PAST] > at) i--; const a = i % PAST, b = min(Q.n - 1, i + 1) % PAST, k = b === a ? 0 : clamp((at - Q.t[a]) / (Q.t[b] - Q.t[a] || 1)); for (let q = 0; q < K; q++) to[q] = mix(Q.v[a * K + q], Q.v[b * K + q], k); return to; }

  // his spine, from `pose` (o): out from his chest both ways, turning a little at each point, each later than the last
  spine(o, dt, fresh) {
    const N = this.nodes, t = this.t, w = this.wave || 0, [a, b, c, d] = this.trail, Q = this.past.q, fast = min(1, this.speed || 0); _e.set(-o.pitch, o.yaw, -o.roll); _r.setFromEuler(_e); const root = N[CHEST]; root.t.set(0, 0, 1).applyQuaternion(_r); root.u.set(0, 1, 0).applyQuaternion(_r); root.p.set(this.home.x + o.x, this.home.y + o.y, this.home.z + o.z);
    const turned = (from, to, up, side) => { _t.copy(from.t); _u.copy(from.u); _s.crossVectors(_u, _t); const cu = cos(up), su = sin(up); to.t.copy(_t).multiplyScalar(cu).addScaledVector(_u, su); _x.copy(_u).multiplyScalar(cu).addScaledVector(_t, -su); const cs = cos(side), ss = sin(side); _z.copy(to.t); to.t.multiplyScalar(cs).addScaledVector(_s, ss); to.u.copy(_x); };
    const bend = (i, q) => { let up = 0, side = 0; for (let k = 0; k < BENDS.length; k++) { const B = BENDS[k]; if (B.w[i]) { if (B.up) up += q[k] * B.w[i]; else side += q[k] * B.w[i]; } } return [up, side]; };
    // no point of him goes into the ground: where one would, he bends along it, and comes off it over a moment. `fold`: the way each point lies from the one before (x, z), and how far that is from
    // where it would be in free air (ox, oy, oz). It turns with him no faster than he could: hanging straight down it has no way of its own, and would flip
    const fold = this.fold ||= Array.from({ length: NODES }, () => ({ x: 0, z: 1, ox: 0, oy: 0, oz: 0 })), turn = 1 - exp(-10 * dt), off = fresh ? 0 : exp(-22 * dt);
    const clear = (i, from) => {
      const p = N[i].p, f = N[from].p, F = fold[i], x = p.x - f.x, y = p.y - f.y, z = p.z - f.z, l = hypot(x, z), low = this.land.at(p.x, p.z) + girth(i / (NODES - 1), 2) * this.fat + LIE * (i === 0 || i === NODES - 1 ? 0.6 : 1);
      if (p.y < low) {
        const a = atan2(F.x, F.z), b = a + wrap(atan2(x, z) - a) * (fresh ? 1 : turn * min(1, 2 * l / STEP)), dy = clamp(low - f.y, -STEP, STEP), k = sqrt(max(0, STEP * STEP - dy * dy));
        F.x = sin(b); F.z = cos(b); p.set(f.x + F.x * k, f.y + dy, f.z + F.z * k); F.ox = p.x - f.x - x; F.oy = dy - y; F.oz = p.z - f.z - z;
      } else {
        F.ox *= off; F.oy *= off; F.oz *= off; if (abs(F.ox) + abs(F.oy) + abs(F.oz) > 1e-4) { _x.set(x + F.ox, y + F.oy, z + F.oz).setLength(STEP); p.copy(f).add(_x); }
        const X = p.x - f.x, Z = p.z - f.z, r = hypot(X, Z); if (r > 1e-3) { F.x = X / r; F.z = Z / r; }
      }
    };
    for (let i = 0; i < NODES; i++) this.then(LATE[i] * this.lag, Q[i]);
    for (let i = CHEST; i > 0; i--) { const k = (CHEST - i) / CHEST, [up, side] = bend(i - 1, Q[i - 1]); turned(N[i], N[i - 1], up + o.swim * 0.020 * sin(w * 0.9 + k * 3.4), side + o.swim * 0.026 * sin(w * 0.62 + k * 3.0)); N[i - 1].p.copy(N[i].p).addScaledVector(_d.copy(N[i].t).add(N[i - 1].t).normalize(), STEP); clear(i - 1, i); }
    for (let i = CHEST; i < NODES - 1; i++) {
      const k = (i - CHEST) / (NODES - 1 - CHEST), [up, side] = bend(i, Q[i + 1]), late = i < 14 ? a : i < 17 ? b : i < 20 ? c : d, was = Q[i], then = Q[i + 1]; turned(N[i], N[i + 1], up + then[P_] - was[P_] + o.swim * (0.055 + 0.03 * fast) * (0.35 + k) * sin(w - k * 4.2) + this.dip * 0.05 * k, side + then[Y_] - was[Y_] + late.x * 0.085 + o.swim * (0.085 + 0.06 * fast) * (0.25 + k) * sin(w * 1.23 - k * 4.8));
      N[i + 1].p.copy(N[i].p).addScaledVector(_d.copy(N[i].t).add(N[i + 1].t).normalize(), -STEP); clear(i + 1, i);
    }
    for (let i = 0; i < NODES; i++) if (i !== CHEST) { const q = N[i]; _t.copy(q.t); q.t.copy(N[max(0, i - 1)].p).sub(N[min(NODES - 1, i + 1)].p).normalize(); q.u.applyQuaternion(_r.setFromUnitVectors(_t, q.t)); q.u.addScaledVector(q.t, -q.u.dot(q.t)).normalize(); }
  }
  // a place on him in the world: u down him, x across, y up (m)
  on(u, x, y, to) { const f = clamp(u) * (NODES - 1), i = min(NODES - 2, floor(f)), k = f - i, A = this.nodes[i], B = this.nodes[i + 1]; _t.copy(A.t).lerp(B.t, k).normalize(); _u.copy(A.u).lerp(B.u, k).normalize(); _s.crossVectors(_u, _t); return to.copy(A.p).lerp(B.p, k).addScaledVector(_s, x * this.fat).addScaledVector(_u, y * this.fat); }      // (and leaves its way on, up and across in _t, _u, _s)
  // one eye (0 his left, 1 his right) turns to a place in the world, as far as it can
  look(eye, at, k) { const N = this.nodes[4]; _d.copy(at).sub(this.eyeAt); _s.crossVectors(N.u, N.t); _q.set(_d.dot(_s), _d.dot(N.u), _d.dot(N.t)).normalize(); const s = eye ? -1 : 1; if (_q.x * s < 0.35) { _q.x = 0.35 * s; _q.normalize(); } this.gaze[eye].lerp(_q, k).normalize(); }

  // what of it is solid (elite-solid.js): all of him but the thin end of his tail. His leaves give way
  solid(S) { for (let i = 0; i < NODES - 4; i += 2) { const p = this.nodes[i].p, u = i / (NODES - 1); S.at(p.x, p.y, p.z, (girth(u, 1) + girth(u, 2)) / 2 * this.fat); } }

  // Draw `pose`, dt later than the last time
  update(dt) {
    this.t += dt; const o = Object.assign(_o, this.pose), U = this.uniforms, N = this.nodes, t = this.t, wind = this.wind || (this.wind = V());
    // what his tail trails: he goes sideways, and each piece of it follows, slower and further than the last
    const fresh = this.loose; if (fresh) { this.was.set(o.x, o.y, o.z); this.dip = 0; }
    if (dt > 0) { const vx = (o.x - this.was.x) / dt, vy = (o.y - this.was.y) / dt, vz = (o.z - this.was.z) / dt, across = vx * cos(o.yaw) - vz * sin(o.yaw), want = clamp(across * 2.6, -4.5, 4.5); this.dip += (clamp(-vy * 5, -3, 3) - this.dip) * (1 - exp(-6 * dt)); let to = want; const n = max(1, Math.ceil(dt / 0.008)), h = dt / n; this.trail.forEach((q, i) => { const s = (TAU * [2.6, 1.9, 1.5, 1.2][i]) ** 2, d = 2 * [0.6, 0.5, 0.42, 0.36][i] * sqrt(s); for (let k = 0; k < n; k++) { q.v += (s * (to - q.x) - d * q.v) * h; q.x += q.v * h; } to = q.x * 1.05; }); }
    if (dt > 0) { const v = hypot(o.x - this.was.x, o.y - this.was.y, o.z - this.was.z) / dt; this.speed = (this.speed || 0) + (min(2, v) - (this.speed || 0)) * (1 - exp(-7 * dt)); this.wave = (this.wave || 0) + dt * (2.0 + 5.5 * this.speed + 1.4 * this.rage); }      // (the faster he goes and the angrier he is, the faster the wave down him)
    this.was.set(o.x, o.y, o.z); this.told(o, fresh); this.spine(o, dt, fresh);
    const heat = this.heat; N.forEach((q, i) => { U.uP.value[i].set(q.p.x, q.p.y, q.p.z, this.fat); U.uU.value[i].set(q.u.x, q.u.y, q.u.z, heat ? heat(i / (NODES - 1)) : 0); });
    this.chest.copy(N[CHEST].p); this.on(EYE, 0, 0.003, this.eyeAt); this.on(0, 0, 0, this.mouth); this.on(0.66, 0, -girth(0.66, 2), this.eggsAt); this.on(0.9, 0, 0, this.tailAt);
    U.uRuff.value = o.ruff; U.uChest.value = o.breath + 0.35 * sin(t * 1.6); U.uBeat.value = t * 34; U.uHatch.value = this.hatched; U.uGape.value = o.gape; U.uGlow.value = o.glow; U.uHide.value = clamp(o.hide); U.uRage.value = this.rage; U.uLine.value = this.line; U.uLidL.value = U.uLidR.value = o.eye;
    for (const W of [U, this.leaves]) { W.uSick.value = this.sick; W.uHope.value = this.hope; W.uFlash.value = this.flash; } U.uGazeL.value.copy(this.gaze[0]); U.uGazeR.value.copy(this.gaze[1]);
    this.leafy(dt, o, fresh); this.loose = false;
    const S = this.mesh.geometry.boundingSphere; S.center.copy(N[12].p); let far = 0; for (const q of N) far = max(far, S.center.distanceTo(q.p)); S.radius = far + 0.1;
  }
  leafy(dt, o, fresh) {
    let { iAt, iTurn, iBend, iWhat } = this.inst[true]; const n = max(1, Math.ceil(dt / 0.012)), h = dt / n; let k = 0; const set = (a, x, y, z, w) => { a.array[k * 4] = x; a.array[k * 4 + 1] = y; a.array[k * 4 + 2] = z; a.array[k * 4 + 3] = w; };
    const S = this.leafMesh.geometry.boundingSphere; S.center.copy(this.home); let far = 0.3;
    LIMBS.forEach(([u, round, stalk, size, back], i) => {
      const T = this.tips[i], c = cos(round), s = sin(round), gone = this.torn && TORN.includes(i) ? this.torn : 0; T.big = (1 - gone) * (1 - 0.999 * clamp(o.up)); const long = (stalk + size * 0.9) * 0.1 * SIZE * o.leaf * T.big * 1.05; this.on(u, c * girth(u, 1) * 0.9, s * girth(u, 2) * 0.9, _p);
      // which way it stands: out from him, leaning back; laid flat along him; or (hidden: o.up) none of it: then he is `self`, a clump among the clumps
      const wide = 1 + 0.35 * o.spread; _d.copy(_s).multiplyScalar(c * wide).addScaledVector(_u, s).addScaledVector(_t, -back * 0.5 * (1 - 0.6 * o.spread) - 2.6 * o.flat).normalize();
      _x.copy(_t).addScaledVector(_d, -_t.dot(_d)); if (_x.lengthSq() < 1e-4) _x.copy(_s); _x.normalize(); _z.crossVectors(_x, _d); _m.makeBasis(_x, _d, _z); _r.setFromRotationMatrix(_m);
      _q.copy(_p).addScaledVector(_d, long);                          // where its tip would be; the tip itself is a weight on a spring there, in still air
      if (fresh || T.fresh) { T.p.copy(_q); T.v.set(0, 0, 0); T.fresh = false; }
      const kS = (TAU * (1.05 + 0.5 * T.own + 1.4 * o.flat)) ** 2, kD = 2 * 0.3 * sqrt(kS); for (let q = 0; q < n; q++) { T.v.x += ((_q.x - T.p.x) * kS - (T.v.x - this.wind.x) * kD) * h; T.v.y += ((_q.y - T.p.y) * kS - (T.v.y - this.wind.y) * kD) * h; T.v.z += ((_q.z - T.p.z) * kS - (T.v.z - this.wind.z) * kD) * h; T.p.addScaledVector(T.v, h); }
      T.o.copy(T.p).sub(_q); const l = T.o.length(), most = long * 0.95; if (l > most) { T.o.multiplyScalar(most / l); if (l > most * 1.6) T.p.copy(_q).add(T.o); }
      set(iAt, _p.x, _p.y, _p.z, long); set(iTurn, _r.x, _r.y, _r.z, _r.w); set(iBend, T.o.x, T.o.y, T.o.z, T.own); set(iWhat, clamp(o.hide), 1.05, 0, this.land.at((_p.x + T.p.x) / 2, (_p.z + T.p.z) / 2)); k++; far = max(far, S.center.distanceTo(_p) + long * 2);
    });
    this.leafMesh.geometry.instanceCount = k; k = 0; ({ iAt, iTurn, iBend, iWhat } = this.inst[false]);
    for (const C of o.up > 0.001 && this.self ? [...this.clumps, this.self] : this.clumps) for (let b = 0; b < BLADES; b++) {
      const own = (C.own * 7.7 + b * 0.37) % 1, a = C.turn + b * TAU / BLADES, tall = C.tall * C.grown * (1 - 0.28 * b * (0.5 + own)); _p.set(this.home.x + C.x + sin(a) * 0.022, 0, this.home.z + C.z + cos(a) * 0.022); _p.y = this.land.at(_p.x, _p.z) - 0.006; const lean = 0.16 + 0.16 * own; _d.set(sin(a) * lean, 1, cos(a) * lean).normalize(); _x.set(cos(a + own), 0, -sin(a + own)); _x.addScaledVector(_d, -_x.dot(_d)).normalize(); _z.crossVectors(_x, _d); _m.makeBasis(_x, _d, _z); _r.setFromRotationMatrix(_m);
      set(iAt, _p.x, _p.y, _p.z, max(1e-4, tall)); set(iTurn, _r.x, _r.y, _r.z, _r.w); set(iBend, C.sway.x * (0.85 + 0.3 * own), C.sway.y, C.sway.z * (0.85 + 0.3 * own), own); set(iWhat, 0, 0.72, 1, 0); k++; far = max(far, S.center.distanceTo(_p) + 0.6);
    }
    this.weedMesh.geometry.instanceCount = k; for (const I of [this.inst[true], this.inst[false]]) for (const q in I) I[q].needsUpdate = true; S.radius = far; this.weedMesh.geometry.boundingSphere.copy(S);
  }
}
