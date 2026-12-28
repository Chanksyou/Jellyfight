// The Holdfast's body: the Morrowstrand's marine iguana Elite, a metre from its nose to the tip of its tail (its fight is src/holdfast.js, its numbers content/elites.kdl).
//
// It was modelled, and moves, in metres of its own: SIZE of the world's to each. What its fight tells it (`stands`, `rim`) and what it says back (`chest`, `nose`, `boneAt`…) are the world's;
// `ground`, `J`, `feet` and all in here are its own.
// Two draws: its skin (src/holdfast-sculpt.js), bent by 29 bones in the vertex shader, and the dark under it. Nothing is allocated per frame.
//
// `pose` (REST) is what it is doing at one moment, as its fight has it. The rest of how it moves happens here, from that:
//   its hips   are dragged along behind its chest: they swing in after a turn, and take off and land a moment after it does (`trail`)
//   its tail   is a chain on the ground behind those, each piece a spring after the one before it, so it whips, drapes over an edge and swings past when it stops
//   its feet   hold on where they are put, and each lets go only when it has been left behind (`tread`)
//   its spine  goes from its skull to its hips in one curve. `over` lays all of it on the way over an edge and down a column's side instead (`way`)
// Its crest: `lit[i]`, 0..1, is how bright each of its SPINES is (0 on its neck, the last on its tail); its fight sets them.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { LOOK } from './look.js';
import { MARK, markUniforms } from './shore-mark.js';
import { drawByEye } from './shellwarden-model.js';
import { hostile } from './vfx.js';
import { ANKLE, BONES, CHEST, FACE, HEAD, HINGE, HIPS, JAW, KIND, LEG, LEGS, LONG, NODES, SEG, SPINES, scales, sculpt } from './holdfast-sculpt.js';

const TAU = Math.PI * 2, { sin, cos, exp, sqrt, abs, min, max, floor, PI, atan2, hypot } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
export const wrap = (a) => { a %= TAU; return a > PI ? a - TAU : a < -PI ? a + TAU : a; };

// One moment of it. Metres from its spot, radians
export const REST = {
  x: 0, z: 0, yaw: 0, y: 0, pitch: 0, roll: 0,      // its chest: where, which way, how far off the ground it stands on, nose up, left side up
  crouch: 0, arch: 0, bend: 0, long: 0, sway: 0,    // pressed down (1: its belly on the rock); its back humped (- hollow); its hips swung aside; drawn out (- bunched up); a wave down its back
  nyaw: 0, neck: 0, hyaw: 0, hp: 0, htilt: 0,       // its neck turned and lifted; its head turned, its nose up (from level, whatever its body does), cocked
  jaw: 0, puff: 0, lids: 1, wink: 0,                // its mouth open; its throat full; both eyes open 0..1; one shut (1 its left, -1 its right)
  crest: 0.75, tail: 0, lift: 0, stiff: 0,          // its crest up (0 laid back); its tail curled round (+ to its left), held up (m at the tip), and how hard it holds it so
  reach: 0, brace: 0, grip: 0, shake: 0,            // in the air: its forefeet out ahead, claws first (0 tucked in); on the ground: its forefeet dug in ahead; its claws in the rock; a shudder
  air: 0,                                           // is it off the rock? (a leap that goes close over a column is, however near)
  over: 0, s: 0,                                    // how far it goes by its way over an edge (`edge`), and where on that its chest is: 0 at the edge, below 0 on top, above it down the side (m)
};
export const SIZE = 1.45;      // how big it is drawn
const STAND = 0.056, TRUNK = SEG * (HIPS - CHEST);      // how high its spine is over the ground; from its shoulders to its hips
const HOMES = [[0.066, 0.030], [-0.066, 0.030], [0.076, -0.004], [-0.076, -0.004]], TURNED = [0.35, 0.62];      // each foot from its shoulder or hip [aside, ahead]; how far out its toes point, fore and hind
const STRIDE = 0.02, LEAST = 0.0035;      // the way over an edge, a point every so far; how near the rock its skin comes (m)

// ------------------------------------------------------------------ shaders
const VARY = 'varying vec3 vN, vV, vP, vL; varying vec4 vFx, vMore; varying vec2 vUv2; varying float vHaze;';
const VERT = `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aUv; attribute vec4 aFx, aRoot; attribute vec3 aBone;
uniform vec4 uBones[${BONES * 3}], uCrest[${SPINES / 4}], uToes; uniform vec3 uSway; uniform float uRaise, uPuff, uPeel, uGround;
${VARY}
bool is(float k) { return abs(aFx.x - k) < 0.1; }
void main() {
  int a = int(aBone.x + 0.5) * 3, b = int(aBone.y + 0.5) * 3; float k = aBone.z, t = aRoot.w; vec3 p = position, nn = normal, fly = vec3(0.0); vMore = vec4(0.0);
  vec4 r0 = mix(uBones[a], uBones[b], k), r1 = mix(uBones[a + 1], uBones[b + 1], k), r2 = mix(uBones[a + 2], uBones[b + 2], k);
  if (is(${KIND.crest}.0)) {      // laid back or stood up about its root, and swept aside as it is left behind
    int i = int(aFx.w + 0.5); float down = (1.0 - uRaise) * (1.12 - 0.25 * aFx.z), c = cos(down), s = sin(down); vec2 q = p.yz - aRoot.yz; p.yz = aRoot.yz + vec2(q.x * c + q.y * s, q.y * c - q.x * s); nn.yz = vec2(nn.y * c + nn.z * s, nn.z * c - nn.y * s);
    float tall = length(q); p.x += (uSway.x + 0.05 * sin(uT * 2.1 + aFx.z * 11.0)) * tall * t; p.z += uSway.y * tall * t; vMore = vec4(uCrest[i / 4][i % 4], t, aFx.w, 0.0);
  } else if (is(${KIND.toe}.0) || is(${KIND.claw}.0)) { float g = uToes[int(aFx.w + 0.5)]; p.y += g * (0.006 * sin(min(t, 1.0) * 3.1416) - 0.0075 * t * t); p.xz *= 1.0 - 0.10 * g * t; vMore.y = t; }
  else if (is(${KIND.horn}.0) || is(${KIND.tooth}.0)) vMore.y = t;
  else if (is(${KIND.strip}.0)) {      // it flutters by its back end; then it lifts, turns over and is gone
    float own = fract(aFx.w * 0.618), go = max(0.0, uPeel - own * 0.7), k2 = go * go; vec3 out_ = normalize(vec3(aRoot.x, aRoot.y * 0.7, 0.0) + 1e-5), q = p - aRoot.xyz; float lift = 0.0035 * t * (0.6 + 0.4 * sin(uT * 3.3 + aFx.w * 5.0)) + t * t * smoothstep(0.0, 0.35, go) * 0.05; p += out_ * lift - vec3(0.0, 0.0, q.z * smoothstep(0.0, 0.5, go) * 0.6);
    float off = max(0.0, go - 0.25); fly = vec3(sign(aRoot.x) * (0.16 + 0.2 * own), 0.42 + 0.2 * own - 0.75 * off, 0.10 * sin(aFx.w * 9.0)) * off; if (off > 0.0) { float r = off * (5.0 + 6.0 * own), c = cos(r), s = sin(r); q = p - aRoot.xyz; q.yz = mat2(c, s, -s, c) * q.yz; p = aRoot.xyz + q * smoothstep(1.3, 0.8, off); nn.yz = mat2(c, s, -s, c) * nn.yz; } vMore = vec4(go, t, own, 0.0);
  } else if (is(${KIND.skin}.0) && aFx.z > 0.02) { float full = uPuff * exp(-pow((aFx.z - 0.19) / 0.085, 2.0)); p.xy *= 1.0 + full * (0.18 + 0.34 * smoothstep(0.01, -0.02, p.y)); }
  vec4 q = vec4(p, 1.0); vec3 at = vec3(dot(r0, q), dot(r1, q), dot(r2, q)) + fly, n = normalize(vec3(dot(r0.xyz, nn), dot(r1.xyz, nn), dot(r2.xyz, nn)));
  vP = position; vFx = aFx; vUv2 = aUv; vN = n; vV = cameraPosition - at;
  vec4 w = texture2D(uWeave, onMap(at.xz)), g = texture2D(uGlowMap, onMap(at.xz)); vec3 j = uJ + vec3(0.0, 0.07, 0.0) - at; float d2 = dot(j, j);
  vL = uJellyColor * uJellyLight * 1.4 / (d2 + 0.010) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d2 + 1e-6), n))) + (g.rgb * 1.6 + uPulse * w.r) * exp(-max(0.0, at.y - uGround) * 5.0); vL /= 1.0 + 1.1 * max(vL.g, max(vL.r, vL.b)); vL = mix(vL, vec3(dot(vL, vec3(0.3, 0.5, 0.2))), 0.4);
  vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
const FRAG = `#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uNoise, uScales; uniform vec3 uHaze, uMoon, uMoonDir, uSky, uUnder, uPulse, uHot, uDark, uRust, uPale, uSalt, uPearlA, uPearlB, uRoseC, uSeaC, uIris, uMouth, uHorn; uniform vec2 uLids;
uniform float uMarked, uT, uSick, uLine, uHope, uFlash, uRage, uRimK, uOld, uHeat, uWet;
${VARY}
bool is(float k) { return abs(vFx.x - k) < 0.1; }
${MARK}
vec3 pearl(float a, float b) { return mix(uPearlA, uPearlB, 0.5 + 0.5 * sin(a * 7.0 + b * 5.0)) * (0.82 + 0.18 * cos(vec3(0.0, 2.1, 4.2) + a * 9.0 + b * 3.0)); }
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n; vec3 n0 = n;
  float s = uSick * smoothstep(uLine - 0.10, uLine + 0.02, vFx.z), healing = uSick * smoothstep(0.05, 0.0, abs(vFx.z - uLine)) * step(0.01, uLine), open = vFx.y, turned = clamp(1.0 - abs(dot(n, v)), 0.0, 1.0);
  bool horn = is(${KIND.horn}.0), tooth = is(${KIND.tooth}.0), skin = is(${KIND.skin}.0), crest = is(${KIND.crest}.0), eye = is(${KIND.eye}.0), mouth = is(${KIND.mouth}.0), claw = is(${KIND.claw}.0), strip = is(${KIND.strip}.0), toe = is(${KIND.toe}.0);
  vec3 col = vec3(0.0), base, own = vec3(0.0); float shine = 0.55, high = 1.0;
  vec4 big = texture2D(uNoise, vP.xz * 1.9 + vP.y * 1.3 + 0.21), mid_ = texture2D(uNoise, vP.zy * 5.1 + vP.x * 3.0);
  if (skin || toe || strip) {
    // pebbles, each a scale of its own: larger along its back, and what leans the light
    vec3 dx = dFdx(-vV), dy = dFdy(-vV), px = dFdx(vP), py = dFdy(vP); vec2 q = vUv2, ux = dFdx(q), uy = dFdy(q);
    if (skin && vFx.z < 0.09) { vec3 w = abs(vec3(vP.x, (vP.y - 0.002) * 1.15, max(0.0, vP.z - 0.012) * 0.72)); if (w.z > w.x && w.z > w.y) { q = vP.xy; ux = px.xy; uy = py.xy; } else if (w.x > w.y) { q = vP.zy; ux = px.zy; uy = py.zy; } else { q = vP.xz; ux = px.xz; uy = py.xz; } }      // (its head: from its side, from above or from ahead, whichever it faces)
    if (strip) { float d = vP.x < 0.0 ? -1.0 : 1.0; q = vec2(vP.z, d * vP.x - vP.y); ux = vec2(px.z, d * px.x - px.y); uy = vec2(py.z, d * py.x - py.y); }      // (along it, and round it from its crest down)
    vec2 wide = vec2(19.0); vec4 c = textureGrad(uScales, q * wide, ux * wide, uy * wide), f = textureGrad(uScales, q * 43.0 + 0.3, ux * 43.0, uy * 43.0); vec3 p2 = cross(dy, n), p1 = cross(n, dx), T = p2 * ux.x + p1 * uy.x, B = p2 * ux.y + p1 * uy.y; float len = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-24)); vec2 lean = (c.rg - 0.5) * 1.5 + (f.rg - 0.5) * 0.6;
    n = normalize(n - (T * lean.x + B * lean.y) * len * (strip ? 0.7 : 0.9)); high = c.b; float up = smoothstep(-0.012, 0.016, vP.y), flank = smoothstep(0.10, 0.2, vFx.z) * smoothstep(0.62, 0.45, vFx.z), limb = toe || abs(vP.z) < 0.0001 ? 1.0 : 0.0;
    // as the sea has left it: near black, rust in it, dust on its back
    vec3 ill = mix(uDark, uRust, smoothstep(0.38, 0.66, big.r) * 0.85); ill = mix(ill, uPale, 0.5 * smoothstep(0.5, 0.72, mid_.g * 0.6 + big.b * 0.4) * up); ill *= 0.65 + 0.7 * c.a;
    // and as it is: rose red, with sea green from its nape down its back and over its feet
    vec3 well = mix(uRoseC, uSeaC, smoothstep(0.42, 0.60, big.g * 0.55 + 0.55 * up * smoothstep(0.5, 0.2, abs(vFx.z - 0.32)) + 0.12 * mid_.r)); well = mix(well, uDark * 2.2, 0.45 * smoothstep(0.52, 0.66, mid_.b)); well *= 0.75 + 0.5 * c.a;
    base = mix(well, ill, s);
    float nac = smoothstep(0.69 + 0.04 * uRage * s, 0.75 + 0.05 * uRage * s, big.a * 0.7 + mid_.r * 0.4 + 0.06 * flank) * (0.7 * s + 0.2); vec3 mother = pearl(turned * 1.4 + vP.z * 9.0, big.r * 2.0 + mid_.g);
    base = mix(base, mother * 0.38, nac * (skin ? 1.0 : 0.4)); shine = mix(0.5, 1.0, nac); own += mother * nac * 0.03;
    if (skin && vFx.w > 0.01) base = mix(base, uSalt * (0.24 + 0.34 * high), smoothstep(0.12, 0.42, vFx.w + 0.4 * (mid_.g - 0.5)));      // its white crown, salt it has sneezed
    // what it won't let go of shows in the cracks between its plates: red, brighter as it grows angry, and hot when it pays back
    float vein = abs(texture2D(uNoise, vP.zy * 2.3 + vP.x * 1.7 + 0.4).g - 0.5) + 0.35 * abs(mid_.a - 0.5), seam = smoothstep(0.050, 0.008, vein) * smoothstep(0.10, 0.22, vFx.z) * smoothstep(0.95, 0.5, vFx.z) * (1.0 - limb * 0.4);
    base *= 1.0 - 0.75 * seam * s; if (skin) own += s * uHot * seam * (1.3 - high) * (0.35 + 1.5 * uRage + 1.6 * uHeat) * (0.75 + 0.25 * sin(uT * 2.2 - vFx.z * 14.0));
    if (strip) {      // its old skin, coming off in rags: the same scales, bleached and papery, dark where it still sticks, thin and pale along its torn edge
      float torn = texture2D(uNoise, vec2(vP.z * 3.1 + vFx.w * 0.17, vP.x * 3.1)).g * 0.6 + 0.12 + 0.10 * c.a - abs(vUv2.x - 0.5) * (0.75 + 0.5 * vUv2.y); if (torn < 0.0) discard;
      base = mix(uPale * 0.62, uRust * 0.8, 0.8 * smoothstep(0.40, 0.62, big.r + 0.25 * (c.a - 0.5))) * (0.55 + 0.75 * c.a); base = mix(uPale * 1.05, base, smoothstep(0.0, 0.07, torn)); shine = 0.25; if (uOld < 0.01 || vMore.x > 1.7) discard; }
    base *= (0.35 + 0.85 * high) * (1.0 - 0.35 * uRage * s);
  } else if (crest) {
    // horn at its root and mother-of-pearl over that: dark till a hit lights it, and red hot as it gives that back
    float on = vMore.x, t = vMore.y; vec3 mother = pearl(turned + t * 0.6, vMore.z * 0.13); base = mix(uHorn, mother * 0.75, smoothstep(0.02, 0.5, t) * mix(1.0, mix(0.34, 1.0, on), s)); base = mix(base, uSalt * 0.42, 0.7 * s * (1.0 - on) * smoothstep(0.45, 1.0, t + 0.5 * (mid_.g - 0.5))); base *= 0.72 + 0.28 * sin(vUv2.x * 25.0 + t * 9.0) * sin(t * 40.0 + vMore.z); shine = 0.9; float edge = smoothstep(0.2, 0.9, turned);
    own += s * on * (mother * (0.32 + 0.6 * t) + uHot * (0.55 * (1.0 - t) + 0.35 * edge)) * (0.9 + 0.1 * sin(uT * 5.0 + vMore.z)); own += s * uHot * uHeat * on * (0.5 + t) * 1.6; own += (1.0 - s) * mother * 0.05 * t;
  } else if (eye) {
    vec2 q = vUv2; float r = length(q), open_ = vFx.w > 0.0 ? uLids.x : uLids.y, lid = q.y - (open_ * 1.75 - 0.85) + 0.18 * q.x * q.x + s * (0.36 - 0.34 * q.x * vFx.w), low = -q.y - (0.55 + 0.35 * open_);
    float rays = texture2D(uNoise, vec2(atan(q.y, q.x) * 0.35, r * 0.4)).g; base = mix(uIris * 0.45, uIris * 1.5, rays); base = mix(base, mix(uIris * 0.6, uHot, 0.35 + 0.6 * smoothstep(0.2, 0.75, r) + 0.3 * uRage) * (0.2 + 0.9 * rays) * smoothstep(1.0, 0.45, r), 0.9 * s); own += base * mix(0.10, 0.75, s) * (1.0 + 1.3 * uRage * s); float pupil = smoothstep(0.40, 0.33, length(q * mix(vec2(1.35, 0.95), vec2(3.4, 0.62), s)));      // (a slit while it is ill; round once it is well)
    base *= 1.0 - pupil; own *= 1.0 - pupil; base = mix(base, vec3(0.01), smoothstep(0.80, 0.92, r)); own *= smoothstep(0.92, 0.80, r); shine = 1.6;
    float shut = max(smoothstep(-0.03, 0.03, lid), smoothstep(-0.03, 0.03, low)); base = mix(base, mix(uSeaC, uRust, s) * 0.8 * (0.7 + 0.3 * sin(q.y * 26.0)), shut); own *= 1.0 - shut; shine = mix(shine, 0.4, shut);
  } else if (mouth) { base = uMouth * (0.45 + 0.6 * mid_.g) * mix(1.0, 1.5, vFx.w); own += uHot * s * (0.10 + 0.5 * uHeat + 0.25 * uRage); shine = 0.9; }
  else if (horn) {      // dark at its foot and worn pale to its tip, ringed; salt dried on some of it (vFx.w: how much, 0..9, and its own number). Past the end of it (vMore.y over 1): down inside a barnacle
    float t = vMore.y, pale = floor(vFx.w) / 9.0, id = fract(vFx.w); base = mix(mix(uDark, uRust, 0.35 * id + 0.2), mix(uPale, uSalt, pale) * 0.62, smoothstep(0.05, 0.75, t + 0.5 * (mid_.g - 0.5)) * (0.45 + 0.55 * pale)); base = mix(mix(uRoseC, uSalt * 0.7, 0.3 + 0.5 * t), base, 0.25 + 0.75 * s); base *= (0.80 + 0.20 * sin(t * 34.0 + id * 9.0)) * (0.72 + 0.4 * id) * smoothstep(2.0, 1.2, t); shine = 0.7; }
  else if (tooth) { base = mix(vec3(0.30, 0.20, 0.13), vec3(0.80, 0.74, 0.62), smoothstep(0.0, 0.5, vMore.y)); shine = 1.2; }
  else { base = mix(uHorn, vec3(0.5, 0.46, 0.42), 0.35 * vMore.y); shine = 1.0; }
  // the light: the sky, what is low in the east, the jelly; and wet rock's own sheen
  vec3 light = (mix(uUnder, uSky, n.y * 0.5 + 0.5) * (0.35 + 0.65 * open) + uMoon * max(0.0, (dot(n, uMoonDir) + 0.2) / 1.2) * mix(0.4, 1.0, open)) * 0.62 + vL * (0.4 + 0.6 * open); col = base * light * 2.3;
  vec3 h = normalize(v + uMoonDir), r = reflect(-v, normalize(mix(n0, n, 0.55))); float fres = 0.04 + 0.96 * pow(turned, 5.0); shine *= 0.6 + 0.6 * uWet;
  col += shine * open * (mix(uUnder * 0.5, uSky * 1.3, smoothstep(-0.15, 0.75, r.y)) * min(fres, 0.45) + uMoon * (pow(max(0.0, dot(n, h)), 38.0) * 0.30 + pow(max(0.0, dot(n0, h)), 150.0) * 0.5 * shine));
  if (eye) col += vec3(0.7, 0.75, 0.8) * pow(max(0.0, dot(n0, h)), 90.0) * 0.8;
  col += own;
  float rim = smoothstep(0.55, 0.95, turned);
  if (skin || toe) col = shoreMark(col, vP, 2.7, s * uMarked, rim * uRimK); else col += uMarkEdge * rim * s * uMarkK.w * uRimK * (strip ? 0.3 : 0.6);
  col += uHot * uHeat * rim * 0.5 * s;
  // well again, from its nose to its tail; and a hit
  col += uPulse * (healing * 0.7 + 0.06 * uHope * high * (0.6 + 0.4 * sin(uT * 1.7 - vFx.z * 8.0))) + vec3(1.0, 0.92, 0.88) * uFlash * (0.25 + 0.75 * turned);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// what it keeps the light from: its trunk, soft, and each foot, close
const SHADEV = `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vAt; varying float vHaze;
void main() { vAt = position.xz / ${SIZE.toFixed(3)}; vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
const SHADEF = `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec4 uFeet[4], uTrunk; uniform float uDarkK; varying vec2 vAt; varying float vHaze;
void main() {
  #include <logdepthbuf_fragment>
  float k = 0.0; for (int i = 0; i < 4; i++) k = max(k, uFeet[i].z * smoothstep(0.042, 0.008, distance(vAt, uFeet[i].xy)));
  vec2 a = uTrunk.xy, d = uTrunk.zw - a, q = vAt - a - d * clamp(dot(vAt - a, d) / max(dot(d, d), 1e-6), -0.35, 1.55); k = 1.0 - (1.0 - k * 0.7) * (1.0 - uFeet[0].w * smoothstep(0.085, 0.012, length(q)));
  gl_FragColor = vec4(0.008, 0.009, 0.02, k * uDarkK * (1.0 - vHaze));
}`;

// ------------------------------------------------------------------ bending it. A bone is nine numbers by rows: its own x, y and z axes are the columns
const turn = () => new Float64Array(9), vec = () => new Float64Array(3);
// z along d, y as near `up` as it goes
const frame = (d, u, to) => { let [x, y, z] = d, l = hypot(x, y, z) || 1; x /= l; y /= l; z /= l; let a = u[1] * z - u[2] * y, b = u[2] * x - u[0] * z, c = u[0] * y - u[1] * x; l = hypot(a, b, c) || 1; a /= l; b /= l; c /= l; to[0] = a; to[3] = b; to[6] = c; to[1] = y * c - z * b; to[4] = z * a - x * c; to[7] = x * b - y * a; to[2] = x; to[5] = y; to[8] = z; return to; };
const spin = (A, x, y, z, at, to) => { const a = A[0] * x + A[1] * y + A[2] * z + at[0], b = A[3] * x + A[4] * y + A[5] * z + at[1], c = A[6] * x + A[7] * y + A[8] * z + at[2]; to[0] = a; to[1] = b; to[2] = c; return to; };
const pointing = (yaw, pitch, to) => { const c = cos(pitch); to[0] = sin(yaw) * c; to[1] = sin(pitch); to[2] = cos(yaw) * c; return to; };
const tipped = (d, u, a, to) => { const c = cos(a), s = sin(a), x = d[1] * u[2] - d[2] * u[1], y = d[2] * u[0] - d[0] * u[2], z = d[0] * u[1] - d[1] * u[0]; to[0] = u[0] * c + x * s; to[1] = u[1] * c + y * s; to[2] = u[2] * c + z * s; return to; };      // `u` turned about `d`
const UP = [0, 1, 0], O = [0, 0, 0], _d = vec(), _u = vec(), _v = vec(), _w = vec(), _q = vec(), _s = vec(), HIST = 24;

let baked = null;
export class HoldfastModel {
  // world: the coast ({ uniforms, land }); home: its spot; ground(x, z): how high what it stands on is there, columns and all
  constructor(world, home, ground) {
    baked ||= { skin: sculpt(), scales: scales() };
    // how far down from each of its spine's bones, and its head and jaw, its skin goes, points under its chin and all: what keeps it off the rock
    baked.deep ||= (() => { const g = baked.skin.attributes, P = g.position.array, F = g.aFx.array, B = g.aBone.array, D = new Float64Array(BONES); for (let i = 0; i < P.length / 3; i++) { const k = F[i * 4], b = B[i * 3]; if (k !== KIND.skin && k !== KIND.horn || b > JAW) continue; const c = b < NODES && B[i * 3 + 2] > 0.5 ? b + 1 : b; D[c] = max(D[c], -P[i * 3 + 1]); } return D; })();
    this.home = home.clone().divideScalar(SIZE); this.ground = (x, z) => ground(x * SIZE, z * SIZE) / SIZE; this.t = 0; this.pose = { ...REST }; this.lit = new Float32Array(SPINES); this.shown = new Float32Array(SPINES);
    this.J = Array.from({ length: BONES }, () => ({ R: turn(), at: vec(), x: 1, y: 1 })); this.rows = Array.from({ length: BONES * 3 }, () => new THREE.Vector4());
    this.feet = HOMES.map((_, i) => ({ x: 0, y: 0, z: 0, yaw: 0, up: 0, k: 1, secs: 0.1, fx: 0, fz: 0, fy: 0, fyaw: 0, n: vec(), d: vec(), grip: 0, i }));
    this.links = Array.from({ length: NODES - HIPS - 1 }, () => ({ a: 0, av: 0, y: 0, yv: 0, round: 0, under: 0 })); this.up = new Float64Array(NODES); this.path = { n: 0, x: [], y: [], nx: [], ny: [], zero: 0 }; this.past = Array.from({ length: HIST }, () => ({ t: -1, y: 0, pitch: 0 })); this.now = 0;
    this.hips = { x: 0, z: 0, yaw: 0 }; this.vel = { x: 0, z: 0, wx: 0, wz: 0 }; this.edge = { x: 0, z: 0, nx: 0, nz: 1, y: 0, way: 1 }; this.sway = { x: 0, z: 0, vx: 0, vz: 0, wx: 0, wz: 0 };
    this.sick = 1; this.line = -1; this.hope = 0; this.rage = 0; this.heat = 0; this.wet = 0.5; this.old = 1; this.peel = -1;
    this.steps = 0; this.stepAt = new THREE.Vector3();      // how many times a foot has come down, and where the last did
    const c = (n, d) => ({ value: lit('holdfast-' + n, d) }), v = (n) => ({ value: n }), U0 = world.uniforms;
    const U = this.uniforms = { ...U0, ...markUniforms(U0), uBones: v(this.rows), uCrest: v(Array.from({ length: SPINES / 4 }, () => new THREE.Vector4())), uToes: v(new THREE.Vector4()), uSway: v(new THREE.Vector3()), uRaise: v(0.75), uPuff: v(0), uPeel: v(-1), uGround: v(home.y), uScales: v(baked.scales), uLids: v(new THREE.Vector2(1, 1)),
      uSick: v(1), uLine: v(-1), uHope: v(0), uFlash: v(0), uRage: v(0), uOld: v(1), uHeat: v(0), uWet: v(0.5), uRimK: v(LOOK.num('holdfast-rim', 1)), uMarked: v(LOOK.num('holdfast-marked', 0.14)), uHot: v(hostile('holdfast').clone().convertSRGBToLinear()),
      uDark: c('dark', '#2a2226'), uRust: c('rust', '#6d342a'), uPale: c('dust', '#8d8078'), uSalt: c('salt', '#e6e2da'), uPearlA: c('pearl', '#f1dfd6'), uPearlB: c('pearl-b', '#b9cfd4'), uRoseC: c('rose', '#c44a4e'), uSeaC: c('sea', '#3f9c86'), uIris: c('eye', '#f0a63a'), uMouth: c('mouth', '#8d3f42'), uHorn: c('horn', '#2b2526') };
    this.holder = new THREE.Group(); this.holder.name = 'holdfast';
    const add = (g, m, name, order = 0) => { const o = new THREE.Mesh(g, m); o.name = 'holdfast ' + name; o.renderOrder = order; o.userData.noCollide = o.userData.noCameraFade = true; o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.boundingSphere = new THREE.Sphere(home.clone(), 0.55 * SIZE); this.holder.add(o); return o; };      // (its points are the world's, so where it is comes from `update`)
    this.skin = add(baked.skin, new THREE.ShaderMaterial({ name: 'holdfast skin', uniforms: U, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }), 'skin'); drawByEye(this.skin, baked.skin.userData.cuts);
    { const W = 9, L = 15, P = [], ix = []; for (let j = 0; j <= L; j++) for (let i = 0; i <= W; i++) { P.push(0, 0, 0); if (i < W && j < L) { const k = j * (W + 1) + i; ix.push(k, k + 1, k + W + 1, k + 1, k + W + 2, k + W + 1); } } this.sheet = [W, L]; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix);
      this.shadeU = { ...U0, uFeet: v(Array.from({ length: 4 }, () => new THREE.Vector4())), uTrunk: v(new THREE.Vector4()), uDarkK: v(LOOK.num('holdfast-shade', 0.6)) }; this.shade = add(g, new THREE.ShaderMaterial({ name: 'holdfast shade', uniforms: this.shadeU, vertexShader: SHADEV, fragmentShader: SHADEF, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide }), 'shade', -2); }
    for (const k of ['headAt', 'nose', 'chest', 'hipsAt', 'tip', 'eyeL', 'eyeR']) this[k] = new THREE.Vector3();      // where those are in the world, and which way its nose points: its fight aims by them
    this.noseWay = new THREE.Vector3(); this.reset();
  }
  dispose() { this.holder.removeFromParent(); this.skin.material.dispose(); this.shade.material.dispose(); this.shade.geometry.dispose(); }      // (the baked shape is kept: another run draws it again)

  // put down as `pose` has it, all of it at rest
  reset() {
    const o = this.pose; this.floor = this.stern = null; this.hips.round = 0; this.hips.yaw = o.yaw; this.hips.x = o.x - sin(o.yaw) * TRUNK; this.hips.z = o.z - cos(o.yaw) * TRUNK; Object.assign(this.vel, { x: 0, z: 0, wx: o.x, wz: o.z }); Object.assign(this.sway, { x: 0, z: 0, vx: 0, vz: 0, wx: NaN, wz: 0 });
    for (const p of this.past) { p.t = this.t - 1; p.y = this.ground(this.home.x + o.x, this.home.z + o.z) + o.y; p.pitch = o.pitch; } this.links.forEach((l) => { l.a = o.yaw; l.av = 0; l.yv = l.round = 0; l.y = NaN; }); this.up.fill(0); this.shown.set(this.lit);
    for (const f of this.feet) { this.homeOf(f, _v); f.x = _v[0]; f.z = _v[2]; f.yaw = this.footYaw(f); f.k = 1; f.up = 0; f.air = false; }
    this.update(0);
  }
  footYaw(f) { return (f.i < 2 ? this.pose.yaw : this.hips.yaw) + (f.i % 2 ? -1 : 1) * TURNED[f.i >> 1]; }
  // where a foot stands under it now, in metres from its spot
  homeOf(f, to) { const o = this.pose, [a, b] = HOMES[f.i], fore = f.i < 2, yaw = fore ? o.yaw : this.hips.yaw, X = fore ? o.x : this.hips.x, Z = fore ? o.z : this.hips.z, w = a * (1 + 0.25 * o.crouch), l = b + (fore ? 0.032 * o.brace : 0); to[0] = X + cos(yaw) * w + sin(yaw) * l; to[1] = 0; to[2] = Z - sin(yaw) * w + cos(yaw) * l; return to; }

  // The way over an edge, down the rock as it is there, ledges and all: the line its spine takes when that is STAND off the rock, a point every STRIDE of it (`out` from the edge and up), and
  // which way is off the rock at each. What stands out furthest within a shoulder's width of it counts
  pave() {
    const E = this.edge, W = this.path, D = 0.02, from = -0.95, n = 125, g = [], o = [], R = STAND; for (let i = 0; i < n; i++) { const d = from + i * D; let y = -9; for (const a of [-0.04, 0, 0.04]) y = max(y, this.ground(E.x + E.nx * d - E.nz * a, E.z + E.nz * d + E.nx * a) - E.y); g.push(y); }
    for (let i = 0; i < n; i++) { let y = -9; for (let q = -2; q <= 2; q++) if (g[i + q] !== undefined) y = max(y, g[i + q] + sqrt(max(0, R * R - (q * D) ** 2))); o.push(y); }
    let x = from, y = o[0], left = 0; const P = [[x, y]]; for (let i = 1; i < n; i++) { const X = from + i * D, Y = o[i]; let l = hypot(X - x, Y - y), dx = (X - x) / l, dy = (Y - y) / l; while (l >= STRIDE - left) { const k = STRIDE - left; x += dx * k; y += dy * k; l -= k; left = 0; P.push([x, y]); } left += l; x = X; y = Y; }
    for (let k = 0; k < 6; k++) { const Q = P.map((p) => p.slice()); for (let i = 1; i < P.length - 1; i++) for (const c of [0, 1]) P[i][c] = (Q[i - 1][c] + 2 * Q[i][c] + Q[i + 1][c]) / 4; }
    W.n = P.length; W.zero = 0; P.forEach(([a, b], i) => { W.x[i] = a; W.y[i] = b; const p = P[max(0, i - 1)], q = P[min(P.length - 1, i + 1)], l = hypot(q[0] - p[0], q[1] - p[1]) || 1; W.nx[i] = -(q[1] - p[1]) / l; W.ny[i] = (q[0] - p[0]) / l; if (a <= 0) W.zero = i; });
  }
  // where that goes: `s` along it (0 at the edge), `h` off the rock and `aside` to its left; and what is up and what is ahead there
  way(s, h, aside, to, up = null, ahead = null) {
    const E = this.edge, W = this.path, q = clamp(s / STRIDE + W.zero, 0, W.n - 1.001), i = floor(q), k = q - i, off = h - STAND, n = mix(W.nx[i], W.nx[i + 1], k), u = mix(W.ny[i], W.ny[i + 1], k), out = mix(W.x[i], W.x[i + 1], k) + n * off, sx = -E.nz * -E.way, sz = E.nx * -E.way;
    to[0] = E.x + E.nx * out + sx * aside; to[1] = E.y + mix(W.y[i], W.y[i + 1], k) + u * off; to[2] = E.z + E.nz * out + sz * aside; if (up) { up[0] = E.nx * n; up[1] = u; up[2] = E.nz * n; } if (ahead) { ahead[0] = E.nx * u * E.way; ahead[1] = -n * E.way; ahead[2] = E.nz * u * E.way; } return to;
  }
  // how far along it (in the world's metres) it is `down` m below the edge
  fallen(down) { const W = this.path; let i = W.zero; while (i < W.n - 1 && W.y[i] > -down / SIZE) i++; return (i - W.zero) * STRIDE * SIZE; }

  // its hips are pulled along behind its chest, and swing in line with it
  trail(dt) {
    const o = this.pose, H = this.hips, L = TRUNK * (1 + 0.16 * o.long); let yaw = atan2(o.x - H.x, o.z - H.z); if (hypot(o.x - H.x, o.z - H.z) > 0.6) yaw = o.yaw;
    const want = o.yaw - o.bend; yaw += wrap(want - yaw) * (1 - exp(-dt * (7 + 26 * clamp(o.stiff)))); const off = wrap(yaw - want); if (abs(off) > 0.75) yaw = want + 0.75 * Math.sign(off);
    if (dt > 0 && !o.air && !o.over) { const X = this.home.x + o.x, Z = this.home.z + o.z; this.skirt(H, yaw, X, Z, this.ground(X, Z) + 0.03, L, 0.034, dt); yaw += H.round; } else H.round = 0; H.yaw = wrap(yaw); H.x = o.x - sin(yaw) * L; H.z = o.z - cos(yaw) * L;
    const V = this.vel; if (dt > 0) { const k = 1 - exp(-dt * 22); V.x += ((o.x - V.wx) / dt - V.x) * k; V.z += ((o.z - V.wz) / dt - V.z) * k; V.wx = o.x; V.wz = o.z; }
  }
  // its feet: each holds on till it is left behind, one of a pair at a time, and comes down ahead of where it stands
  tread(dt) {
    const o = this.pose, V = this.vel, fast = hypot(V.x, V.z), air = o.air; let busy = 0; for (const f of this.feet) if (f.k < 1) busy |= 1 << f.i;
    for (const f of this.feet) {
      const fore = f.i < 2, side = f.i % 2 ? -1 : 1; this.homeOf(f, _v);
      if (air || o.over > 0.5) { f.air = true; f.k = 1; f.x = _v[0]; f.z = _v[2]; f.yaw = this.footYaw(f); f.up = 0; continue; }
      if (f.air) { f.air = false; f.k = 0; f.secs = 0.05; f.fx = f.x; f.fz = f.z; f.fy = 0; f.fyaw = f.yaw; }
      const lead = 0.05 + 0.02 * fast, X = _v[0] + V.x * lead, Z = _v[2] + V.z * lead, yaw = this.footYaw(f), off = hypot(f.x - X, f.z - Z) + 0.03 * abs(wrap(f.yaw - yaw)), far = 0.022 + min(0.03, fast * 0.045), mate = 1 << (f.i ^ 1), behind = 1 << (f.i ^ 2);
      if (f.k >= 1 && off > far && (!(busy & (mate | behind)) || off > far * 2.2)) { f.k = 0; f.secs = clamp(0.17 - fast * 0.09, 0.055, 0.17); f.fx = f.x; f.fz = f.z; f.fyaw = f.yaw; f.fy = 0; busy |= 1 << f.i; }
      { const x = f.x - _v[0], z = f.z - _v[2], l = hypot(x, z), most = 0.068; if (l > most) { const k = most / l; f.x = _v[0] + x * k; f.z = _v[2] + z * k; if (f.k < 1) { f.fx += f.x - _v[0] - x; f.fz += f.z - _v[2] - z; } } }      // (at the end of its reach it is dragged)
      if (f.k < 1) { f.k = min(1, f.k + dt / f.secs); const e = f.k * f.k * (3 - 2 * f.k), tx = _v[0] + V.x * (lead + 0.03), tz = _v[2] + V.z * (lead + 0.03); f.x = mix(f.fx, tx, e); f.z = mix(f.fz, tz, e); f.yaw = f.fyaw + wrap(yaw - f.fyaw) * e; f.up = sin(PI * f.k) * (0.016 + min(0.012, fast * 0.02)); if (f.k >= 1) { f.up = 0; this.steps++; this.stepAt.set(this.home.x + f.x, 0, this.home.z + f.z); this.stepAt.y = this.ground(this.stepAt.x, this.stepAt.z); this.stepAt.multiplyScalar(SIZE); } }
    }
  }

  // Draw `pose`, dt later than the last
  update(dt) {
    this.t += dt; const o = this.pose, t = this.t, H = this.home, { J, hips } = this, breath = sin(t * 1.9) * (1 - 0.4 * o.grip);
    this.trail(dt); this.tread(dt);
    { let p = this.past[this.now]; if (t - p.t > 0.006) { this.now = (this.now + 1) % HIST; p = this.past[this.now]; } p.t = t; p.y = this.ground(H.x + o.x, H.z + o.z) + o.y; p.pitch = o.pitch; }
    let late = this.past[this.now].y, tilt = o.pitch; { let i = this.now, b = this.past[i]; for (let n = 1; n < HIST; n++) { const a = this.past[(i + HIST - n) % HIST]; if (a.t > b.t) break; if (a.t <= t - 0.075) { const k = b.t > a.t ? clamp((t - 0.075 - a.t) / (b.t - a.t)) : 1; late = mix(a.y, b.y, k); tilt = mix(a.pitch, b.pitch, k); break; } b = a; } }
    const press = clamp(o.crouch, -0.5, 1.1), flat = 1 - 0.26 * press, low = STAND * (1 - 0.36 * press) + 0.0012 * breath, X = H.x + o.x, Z = H.z + o.z, hx = H.x + hips.x, hz = H.z + hips.z, shiver = o.shake * sin(t * 47) * 0.05;
    const gc = this.ground(X, Z), gw = clamp(this.ground(hx, hz), gc - 0.075, gc + 0.1), gh = this.stern = this.stern === null || dt === 0 ? gw : mix(this.stern, gw, 1 - exp(-20 * dt));  late = o.air || late - gc > 0.02 ? max(0, late - gh) : 0; const C = J[CHEST].at, P = J[HIPS].at, next = mix(max(gc, this.ground(X + sin(o.yaw) * 0.05, Z + cos(o.yaw) * 0.05)), gc, 0.5), floorY = this.floor = o.air || this.floor === null || dt === 0 ? (o.air ? gc : next) : mix(this.floor, next, 1 - exp(-26 * dt));      // (it clambers up a step, it isn't put there)
    C[0] = X; C[1] = floorY + low + o.y + max(0, sin(o.pitch)) * 0.05; C[2] = Z; P[0] = hx; P[1] = gh + low * 0.98 + (o.air || late > 0.02 ? late : 0) - sin(tilt) * (late > 0.02 ? 0.06 : 0) + 0.10 * max(0, -sin(tilt)) * (late > 0.02 ? 0 : 1); P[2] = hz;
    const lean = atan2(C[1] - P[1], TRUNK), yawC = o.yaw + shiver, pc = lean + o.pitch * 0.8, ph = lean - o.arch * 0.5;
    // its trunk, shoulders to hips, in one curve; and its neck from its shoulders on
    const bow = (j, k) => { const J_ = J[j].at, L = TRUNK * 1.15, a = (2 * k - 3) * k * k + 1, b = ((k - 2) * k + 1) * k, c = (3 - 2 * k) * k * k, d = (k - 1) * k * k, hump = sin(PI * k); pointing(yawC, pc - o.arch * 0.5, _d); pointing(hips.yaw - shiver, ph, _v); for (let i = 0; i < 3; i++) J_[i] = a * C[i] - b * _d[i] * L + c * P[i] - d * _v[i] * L; J_[1] += o.arch * 0.022 * hump; J_[0] += cos(o.yaw) * o.sway * 0.02 * hump; J_[2] -= sin(o.yaw) * o.sway * 0.02 * hump; };
    for (let j = CHEST + 1; j < HIPS; j++) bow(j, (j - CHEST) / (HIPS - CHEST));
    if (!o.over) for (let j = CHEST; j <= HIPS; j++) this.clears(j, J[j].at, baked.deep[j] * (o.air ? 1 : flat), dt);
    const ny = yawC + o.nyaw, np = pc + o.neck; pointing(yawC + o.nyaw * 0.45, pc + o.neck * 0.55, _d); for (let i = 0; i < 3; i++) J[1].at[i] = C[i] + _d[i] * SEG; pointing(ny, np, _d); for (let i = 0; i < 3; i++) J[0].at[i] = J[1].at[i] + _d[i] * SEG;
    if (!o.over) this.chin(o, ny, np, dt);
    this.drag(dt, o, P, gh, late);
    // laid on its way over an edge instead, as far as `over` says
    if (o.over > 0) for (let j = 0; j < NODES; j++) { const s = o.s + this.edge.way * (CHEST - j) * SEG; this.way(s, j <= HIPS ? low : max(0.030, baked.deep[j] + 2 * LEAST), j > HIPS ? 0.03 * sin(t * 3 - j * 0.6) * (j - HIPS) / 8 : 0, _v); for (let i = 0; i < 3; i++) J[j].at[i] = mix(J[j].at[i], _v[i], o.over); }
    // each bone along the way from the one behind it to the one before
    for (let j = 0; j < NODES; j++) {
      const a = J[max(0, j - 1)].at, b = J[min(NODES - 1, j + 1)].at; for (let i = 0; i < 3; i++) _d[i] = a[i] - b[i]; let up = UP;
      if (o.over > 0) { this.way(o.s + this.edge.way * (CHEST - j) * SEG, 0, 0, _v, _u); for (let i = 0; i < 3; i++) _u[i] = mix(UP[i], _u[i], o.over); up = _u; }
      const r = o.roll * (j <= HIPS ? 1 : exp(-(j - HIPS) * 0.35)) + shiver * 3 * cos(j * 1.3); if (abs(r) > 1e-4) { const l = hypot(_d[0], _d[1], _d[2]) || 1; _v[0] = _d[0] / l; _v[1] = _d[1] / l; _v[2] = _d[2] / l; up = tipped(_v, up, -r, _w); }
      frame(_d, up, J[j].R); const trunk = j >= CHEST - 1 && j <= HIPS ? 1 : 0; J[j].x = 1 + trunk * (0.022 * breath + 0.16 * press - 0.04 * o.long); J[j].y = 1 + trunk * (0.018 * breath + (flat - 1) - 0.04 * o.long);
    }
    // its head: level, whatever its body does, but for what it is told
    { const N = J[0], K = J[HEAD], over = o.over; pointing(ny + o.hyaw, mix(np * 0.25, 0, over) + o.hp, _d); if (over > 0) for (let i = 0; i < 3; i++) _d[i] = mix(_d[i], N.R[2 + i * 3], over); let up = UP; if (over > 0) { for (let i = 0; i < 3; i++) _u[i] = mix(UP[i], N.R[1 + i * 3], over); up = _u; } const r = o.htilt + o.roll + shiver * 4; up = tipped(_d, up, -r, _w); frame(_d, up, K.R); K.at.set(N.at);
      const g = J[JAW], a = clamp(o.jaw) * 0.62, c = cos(a), s = sin(a), R = K.R, Q = g.R; for (let i = 0; i < 3; i++) { Q[i * 3] = R[i * 3]; Q[i * 3 + 1] = R[i * 3 + 1] * c + R[i * 3 + 2] * s; Q[i * 3 + 2] = R[i * 3 + 2] * c - R[i * 3 + 1] * s; } spin(R, 0, HINGE[1], HINGE[2] + FACE, K.at, _v); spin(Q, 0, -HINGE[1], -HINGE[2], _v, g.at); }
    for (const f of this.feet) this.leg(f, dt, o);
    this.pack(dt, o);
  }
  // what of it is solid (elite-solid.js): its head, its trunk, its legs, and its tail but for the thin end
  solid(S) {
    const at = (b, r) => { const p = this.J[b].at; S.at(p[0] * SIZE, p[1] * SIZE, p[2] * SIZE, r * SIZE); };
    S.at(this.nose.x, this.nose.y, this.nose.z, 0.024); for (let j = 0; j < NODES - 3; j++) at(j, baked.deep[j] * 0.9);
    for (let i = 0; i < 4; i++) { S.cut(); at(LEG(i), 0.02); at(LEG(i) + 1, 0.015); at(LEG(i) + 2, 0.012); }
  }
  // spine bone j is lifted off the rock, as far as what hangs `deep` below it needs; quickly up, and slowly let down again
  clears(j, at, deep, dt, more = 0) { const need = max(more, this.ground(at[0], at[2]) + deep + LEAST - at[1], 0), u = this.up; u[j] += dt > 0 ? min((need - u[j]) * (1 - exp(-dt * (need > u[j] ? 45 : 11))), 1.5 * dt) : need - u[j]; at[1] += u[j]; }
  // and its head by its neck: its chin, its nose, and its jaw when that hangs open, wherever they are held
  chin(o, ny, np, dt) {
    const { J } = this, N = J[0].at, yaw = ny + o.hyaw, p = np * 0.25 + o.hp, open = clamp(o.jaw) * 0.62; let need = 0; for (const [ahead, down, tip] of [[-0.012, baked.deep[JAW], 0.3], [FACE, 0.030, 0.6], [FACE + 0.043, 0.020, 1]]) { pointing(yaw, p, _s); const x = N[0] + _s[0] * ahead, z = N[2] + _s[2] * ahead, y = N[1] + _s[1] * ahead - cos(p) * down - sin(open) * 0.058 * tip; need = max(need, this.ground(x, z) + LEAST - y); }
    need = min(need, 0.16); const u = this.up; this.clears(1, J[1].at, baked.deep[1], dt, need * 0.55); this.clears(0, N, baked.deep[0], dt, need);
  }
  // its tail: each piece is pulled after the one before it, then springs back toward how it holds it
  drag(dt, o, P, ground, late) {
    const { J, links, hips } = this, n = max(1, Math.ceil(dt / 0.009)), e = dt / n, held = clamp(o.stiff), M = links.length, air = late > 0.02;
    for (let q = 0; q < n; q++) {
      let a = hips.yaw, px = P[0], py = P[1], pz = P[2];
      for (let j = 0; j < M; j++) {
        const l = links[j], at = J[HIPS + 1 + j].at, u = (j + 1) / M, first = Number.isNaN(l.y);
        if (first) { l.a = a; l.av = l.yv = 0; } else if (dt > 0) { const x = px - at[0], z = pz - at[2]; if (x * x + z * z > 1e-8) { const was = atan2(x, z); l.a += wrap(was - l.a) * (1 - 0.35 * held); } }
        const want = a - o.tail * (0.05 + 0.23 * u) + 0.10 * u * sin(this.t * 1.1 - j * 0.55) * (1 - held), hz = mix(4.6, 2.1, u) * (1 + 2.6 * held), w = TAU * hz; if (dt > 0 && !air && q === 0) this.skirt(l, l.a - l.round, px, pz, py - baked.deep[HIPS + 1 + j] + 0.028, SEG, 0.018, dt); if (dt > 0) { l.av += (w * w * wrap(want + l.round - l.a) - 2 * 0.42 * w * l.av) * e; l.a += l.av * e; } const off = wrap(l.a - a); if (abs(off) > 0.85) { l.a = a + 0.85 * Math.sign(off); l.av *= 0.5; } a = l.a;
        const rest = baked.deep[HIPS + 1 + j] + LEAST, gx = px - sin(a) * SEG, gz = pz - cos(a) * SEG, floor_ = max(this.ground(gx, gz), min(this.ground(mix(px, gx, 0.5), mix(pz, gz, 0.5)), py)) + rest, hang = air ? py - SEG * (0.16 + 0.2 * u) : mix(max(floor_, py - SEG * 0.55), floor_, 0.6), up = max(floor_, hang) + o.lift * u * u + 0.004 * u * sin(this.t * 1.7 - j);
        if (first) l.y = up; else if (dt > 0) { const v = TAU * mix(6, 3.2, u); l.yv += (v * v * (up - l.y) - 2 * 0.5 * v * l.yv) * e; l.y += l.yv * e; } if (l.y < floor_) { l.y = floor_; l.yv = max(0, l.yv); } l.y = clamp(l.y, py - SEG * 0.94, py + SEG * 0.94);
        const flat = sqrt(max(1e-6, SEG * SEG - (l.y - py) ** 2)); px -= sin(a) * flat; pz -= cos(a) * flat; py = l.y; at[0] = px; at[1] = py; at[2] = pz;
      }
    }
    if (dt === 0) { let a = hips.yaw, px = P[0], pz = P[2], py = P[1]; for (let j = 0; j < M; j++) { const l = links[j], at = J[HIPS + 1 + j].at; a = l.a; const flat = sqrt(max(1e-6, SEG * SEG - (l.y - py) ** 2)); px -= sin(a) * flat; pz -= cos(a) * flat; py = l.y; at[0] = px; at[1] = py; at[2] = pz; } }
  }
  // its hips, and each piece of its tail, go round what stands up beside them: how far aside (`l.round`) of where they would lie, `long` behind (x, z) with their back to `a`, they have to be
  // held; to whichever side is nearer. What stands over `y` is in the way, to `wide` each side
  skirt(l, a, x, z, y, long, wide, dt) {
    const wall = (t) => { const s = sin(t), c = cos(t); for (const k of [0.6, 1.12]) for (const e of [-wide, wide]) if (this.ground(x - s * long * k + c * e, z - c * long * k - s * e) > y) return true; return false; }; let want = 0;
    if (wall(a)) for (const d of [0.25, 0.5, 0.8, 1.1]) { const s = l.round < 0 ? -1 : 1; if (!wall(a + d * s)) { want = d * s; break; } if (!wall(a - d * s)) { want = -d * s; break; } }
    l.round += (want - l.round) * (1 - exp(-dt * (want ? 20 : 5)));
  }
  // a leg, from where it hangs to where its foot is: its elbow out and back, its knee out and up
  leg(f, dt, o) {
    const { J, home: H } = this, i = f.i, fore = i < 2, side = i % 2 ? -1 : 1, L = LEGS[i >> 1], body = J[fore ? CHEST : HIPS], a = J[LEG(i)], b = J[LEG(i) + 1], c = J[LEG(i) + 2], R = body.R;
    spin(R, side * (fore ? 0.024 : 0.026), -0.010, fore ? 0.006 : -0.002, body.at, a.at);
    // where its foot is: on the rock; or in the air, tucked in or reaching; or along its way over an edge
    // (never down the side of what it lies on, nor with its toes in what stands up beside it: it is drawn in till it has room)
    let fx = H.x + f.x, fz = H.z + f.z, gy = this.ground(fx, fz); if (!o.air && !o.over) {
      const X = body.at[0], Z = body.at[2], top = this.ground(X, Z), tx = sin(f.yaw), tz = cos(f.yaw), stands = (x, z, y) => this.ground(x + tx * 0.062, z + tz * 0.062) > y || this.ground(x + tx * 0.05 + tz * 0.028, z + tz * 0.05 - tx * 0.028) > y || this.ground(x + tx * 0.05 - tz * 0.028, z + tz * 0.05 + tx * 0.028) > y; let k = 1; for (; k > 0.2; k -= 0.1) { const x = mix(X, fx, k), z = mix(Z, fz, k), y = this.ground(x, z); if (y > top - 0.045 && y < top + 0.06 && !stands(x, z, y + 0.03)) break; } if (k < 0.15) k = 0.3;
      f.in = dt > 0 ? (f.in ?? 1) + (k - (f.in ?? 1)) * (1 - exp(-dt * 28)) : k; fx = mix(X, fx, f.in); fz = mix(Z, fz, f.in); gy = this.ground(fx, fz); if (gy < top - 0.045 || gy > top + 0.06) gy = top;
    }
    // (it lies as the rock does under its toes, or on whichever of the two is higher)
    const tx = fx + sin(f.yaw) * 0.034, tz = fz + cos(f.yaw) * 0.034, rise = clamp(this.ground(tx, tz) - gy, -0.012, 0.045), tilt = f.k < 1 ? rise * f.k : rise; f.lie = dt > 0 ? (f.lie || 0) + (tilt - (f.lie || 0)) * (1 - exp(-dt * 30)) : tilt;
    _v[0] = fx; _v[1] = gy + ANKLE + 0.002 + f.up + max(0, f.lie) * 0.75; _v[2] = fz; pointing(f.yaw, -f.up * 14 + f.lie * 7, _s); f.n[0] = 0; f.n[1] = 1; f.n[2] = 0; let grip = o.grip;
    if (o.air) {
      const k = smooth(0.02, 0.07, o.y), out = clamp(o.reach), ahead = fore ? mix(-0.012, 0.078, out) : mix(0.03, -0.075, clamp(1 - out * 1.2)), wide = fore ? mix(0.060, 0.044, out) : 0.064, down = fore ? mix(-0.050, -0.030, out) : -0.044; spin(R, side * wide, down, ahead, body.at, _w); _w[1] = max(_w[1], this.ground(_w[0], _w[2]) + ANKLE);
      for (let q = 0; q < 3; q++) { _v[q] = mix(_v[q], _w[q], k); _s[q] = mix(_s[q], R[q * 3 + 2] - (fore ? 0.35 : 0.9) * R[q * 3 + 1] + side * 0.35 * R[q * 3], k); f.n[q] = mix(f.n[q], R[q * 3 + 1], k); } grip = mix(grip, 0.9 * out - 0.4, k);
    }
    if (o.over > 0) {
      const E = this.edge, base = o.s - (fore ? 0 : 1) * E.way * TRUNK, gait = (o.s * E.way) / 0.11 + (i === 0 || i === 3 ? 0 : 0.5), k = gait - floor(gait), on = k < 0.6, p = on ? k / 0.6 : 1 - (k - 0.6) / 0.4, s = base + E.way * (HOMES[i][1] + 0.045 * (0.5 - p)); const aside = side * abs(HOMES[i][0]); let h = STAND; for (; h > -0.045; h -= 0.008) { this.way(s, h, aside, _w); if (this.ground(_w[0], _w[2]) > _w[1]) break; } this.way(s, h + ANKLE + (on ? 0 : 0.016 * sin(PI * (1 - p))), aside, _w, _u, _q);
      for (let q = 0; q < 3; q++) { _v[q] = mix(_v[q], _w[q], o.over); _s[q] = mix(_s[q], _q[q], o.over); f.n[q] = mix(f.n[q], _u[q], o.over); } grip = mix(grip, 0.8, o.over);
    }
    f.grip += (grip - f.grip) * (dt > 0 ? 1 - exp(-dt * 16) : 1); f.y = _v[1];
    // two bones to it
    let dx = _v[0] - a.at[0], dy = _v[1] - a.at[1], dz = _v[2] - a.at[2]; const far = hypot(dx, dy, dz) || 1e-6, D = clamp(far, 0.02, (L.l1 + L.l2) * 0.995); dx /= far; dy /= far; dz /= far; const along = (L.l1 * L.l1 - L.l2 * L.l2 + D * D) / (2 * D), high = sqrt(max(0, L.l1 * L.l1 - along * along)), back_ = fore ? -0.7 : 0.55;
    let px = R[0] * side + R[2] * back_ + R[1] * 0.85, py = R[3] * side + R[5] * back_ + R[4] * 0.85, pz = R[6] * side + R[8] * back_ + R[7] * 0.85; const k = px * dx + py * dy + pz * dz; px -= dx * k; py -= dy * k; pz -= dz * k; const pl = hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl;
    b.at[0] = a.at[0] + dx * along + px * high; b.at[1] = a.at[1] + dy * along + py * high; b.at[2] = a.at[2] + dz * along + pz * high; c.at[0] = a.at[0] + dx * D; c.at[1] = a.at[1] + dy * D; c.at[2] = a.at[2] + dz * D;
    for (let q = 0; q < 3; q++) _d[q] = b.at[q] - a.at[q]; _u[0] = px; _u[1] = py; _u[2] = pz; frame(_d, _u, a.R); for (let q = 0; q < 3; q++) _d[q] = c.at[q] - b.at[q]; frame(_d, _u, b.R); b.away = L.l1; frame(_s, f.n, c.R);
  }

  // all of that into the shaders, and where its parts are for its fight
  pack(dt, o) {
    const { J, rows, uniforms: U, home: H } = this;
    for (let b = 0; b < BONES; b++) {
      const { R, at, x, y } = J[b], z0 = b < NODES ? -b * SEG : b === HEAD ? -FACE : 0, leg = b >= LEG(0) ? (b - LEG(0)) % 3 : -1, pz = leg === 1 ? LEGS[(b - LEG(0)) / 6 | 0].l1 : z0;      // (where it hangs as it was modelled)
      for (let r = 0; r < 3; r++) rows[b * 3 + r].set(R[r * 3] * x, R[r * 3 + 1] * y, R[r * 3 + 2], at[r] - R[r * 3 + 2] * pz).multiplyScalar(SIZE);
    }
    const S = this.shown, k = dt > 0 ? 1 - exp(-dt * 13) : 1; for (let i = 0; i < SPINES; i++) { S[i] += (this.lit[i] - S[i]) * k; U.uCrest.value[i >> 2].setComponent(i & 3, S[i]); }
    U.uToes.value.set(this.feet[0].grip, this.feet[1].grip, this.feet[2].grip, this.feet[3].grip).multiplyScalar(0.55); U.uRaise.value = o.crest; U.uPuff.value = o.puff; const gy = this.ground(H.x + o.x, H.z + o.z); U.uGround.value = gy * SIZE; U.uSick.value = this.sick; U.uLine.value = this.line; U.uHope.value = this.hope; U.uRage.value = this.rage; U.uHeat.value = this.heat; U.uWet.value = this.wet; U.uOld.value = this.old; U.uPeel.value = this.peel;
    const wink = clamp(o.wink, -1, 1); U.uLids.value.set(clamp(o.lids) * (1 - max(0, wink)), clamp(o.lids) * (1 - max(0, -wink)));
    // its crest is left behind by its shoulders, and swings on
    const W = this.sway, C = J[CHEST].at; if (!(abs(C[0] - W.wx) + abs(C[2] - W.wz) < 0.4)) { W.wx = C[0]; W.wz = C[2]; W.gx = W.gz = 0; }
    if (dt > 0) { const n = max(1, Math.ceil(dt / 0.009)), e = dt / n, vx = (C[0] - W.wx) / dt, vz = (C[2] - W.wz) / dt, side = clamp(-(vx * cos(o.yaw) - vz * sin(o.yaw)) * 0.8 - this.links[0].av * 0.05, -1, 1), back_ = clamp(-(vx * sin(o.yaw) + vz * cos(o.yaw)) * 0.4, -0.7, 0.5); W.wx = C[0]; W.wz = C[2]; for (let q = 0; q < n; q++) { W.vx += ((side - W.x) * 420 - W.vx * 14) * e; W.vz += ((back_ - W.z) * 420 - W.vz * 14) * e; W.x += W.vx * e; W.z += W.vz * e; } }
    U.uSway.value.set(clamp(W.x, -1.1, 1.1) + o.shake * 0.25 * sin(this.t * 43), clamp(W.z, -0.8, 0.6), 0);
    const on = (b, x, y, z, to) => { spin(J[b].R, x, y, z, J[b].at, _v); return to.set(_v[0], _v[1], _v[2]).multiplyScalar(SIZE); };
    on(HEAD, 0, 0.004, FACE, this.headAt); on(HEAD, 0, 0.005, FACE + 0.047, this.nose); on(HEAD, 0.021, 0.006, FACE + 0.011, this.eyeL); on(HEAD, -0.021, 0.006, FACE + 0.011, this.eyeR); on(CHEST, 0, 0, 0, this.chest); on(HIPS, 0, 0, 0, this.hipsAt); on(NODES - 1, 0, 0, 0, this.tip); const Q = J[HEAD].R; this.noseWay.set(Q[2], Q[5], Q[8]);
    this.skin.boundingSphere.center.lerpVectors(this.chest, this.hipsAt, 0.6); this.shade.boundingSphere.center.copy(this.skin.boundingSphere.center);
    // the dark under it
    const F = this.shadeU, A = this.shade.geometry.attributes.position, D = J[HIPS].at, yaw = o.yaw, sy = sin(yaw), cy = cos(yaw), [w, l] = this.sheet; let q = 0; for (let j = 0; j <= l; j++) for (let i = 0; i <= w; i++) { const a = (i / w - 0.5) * 0.36, b = (0.36 - j / l) * 0.62, x = C[0] + cy * a + sy * b, z = C[2] - sy * a + cy * b; A.array[q++] = x * SIZE; A.array[q++] = this.ground(x, z) * SIZE + 0.003; A.array[q++] = z * SIZE; } A.needsUpdate = true;
    const off = clamp(1 - (C[1] - gy - STAND) / 0.35) * (1 - o.over); F.uTrunk.value.set(C[0], C[2], D[0], D[2]); this.feet.forEach((f, i) => F.uFeet.value[i].set(J[LEG(i) + 2].at[0], J[LEG(i) + 2].at[2], clamp(1 - (J[LEG(i) + 2].at[1] - gy - ANKLE) / 0.05) * (1 - o.over), 0.85 * off)); this.shade.visible = off > 0.02;
  }
  // what its fight says of where it is, in the world's metres
  stands(o) { for (const q in this.pose) this.pose[q] = o[q]; for (const q of ['x', 'z', 'y', 's']) this.pose[q] /= SIZE; this.pose.air ||= this.pose.y > 0.02; }
  // the edge it goes over ({ x, y, z } in the world; way: 1 down, -1 up)
  rim(E) { const g = this.edge; Object.assign(g, E); for (const q of ['x', 'y', 'z']) g[q] = E[q] / SIZE; if (E.nx !== undefined) this.pave(); }
  // where bone `a` is in the world, k of the way to `b`; and forefoot i
  boneAt(a, b, k, to) { const A = this.J[a].at, B = this.J[b].at; return to.set(mix(A[0], B[0], k), mix(A[1], B[1], k), mix(A[2], B[2], k)).multiplyScalar(SIZE); }
}
