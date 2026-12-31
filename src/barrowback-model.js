// The Barrowback's body: the Sourmere's first Elite of its own (its fight is src/barrowback.js, its numbers content/elites.kdl).
//
// An alligator snapping turtle about 50 cm nose to tail, so long still that the bog has grown over it: a knobbed shell
// with three saw-toothed keels and a serrated back edge, a cap of moss, sedge and one small pitcher on top, and under the
// front of it a huge hooked head with a pink worm of a lure on its tongue. Four meshes and one instanced:
//   shell    the carapace and the plastron under it, worked out once in its own frame and turned into the world each frame
//   mantle   the bog on its back (moss cushions, sedge, the pitcher), the same, sliding when it heaves and torn off in a frenzy
//   limbs    its head, jaw, legs and feet, modelled once (barrowback-sculpt.js) and bent by 14 bones in the vertex shader
//   skin     what bends all along (neck, tongue, lure, tail and its spikes): tubes laid along a curve, worked out each frame
//   lights   the lure's glow, and the motes that drift to the lure
// Nothing is allocated per frame. `pose` (REST) is what it is doing at one moment; `feet` are where its four feet are put
// (by its fight). The neck and tail read the pose of a moment ago from `past`, so they trail by themselves.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { LOOK } from './look.js';
import { BONES, LEG, scales, sculpt } from './barrowback-sculpt.js';

const TAU = Math.PI * 2, { sin, cos, exp, sqrt, abs, min, max, floor, PI, pow } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const hash = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };
const vnoise = (x, y) => { const i = floor(x), j = floor(y), u = x - i, v = y - j, a = hash(i + j * 57), b = hash(i + 1 + j * 57), c = hash(i + (j + 1) * 57), d = hash(i + 1 + (j + 1) * 57), su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v); return mix(mix(a, b, su), mix(c, d, su), sv); };

// One moment of it. Lengths in metres from its spot, angles in radians.
export const REST = {
  x: 0, y: 0.034, z: 0, yaw: 0, pitch: 0, roll: 0,                    // the shell: where (y: its underside off the ground), which way, nose up, on its side
  squash: 0, splay: 0, shake: 0, shed: 0, gob: 0,                     // squashed (- stretched); legs out flat (a mound); a shudder; the bog on its back sliding off; what it heaves up: 0 at its tail, 0.6 under its neck, 1 in its mouth
  neck: 0.3, nlift: 0, hyaw: 0, hp: 0, htilt: 0,                      // the neck: how far out (0 in under the shell, 1 all out), lifted; the head: turned, nodding, cocked
  jaw: 0.04, lure: 0.3, eye: 1, ty: 0, tl: 0,                         // mouth open; the lure wriggling; eyes open; the tail: swung aside, lifted
};
const CH = Object.keys(REST), HIST = 96;
export const MOUND = 0.004, STANDING = REST.y;                       // how high its shell rides lying low as a mound, and standing
export const SHELL = { L: 0.19, W: 0.15, H: 0.078, rim: 0.016 };     // half its shell's length and width, how high its dome stands over its rim, and the rim over its underside

// ------------------------------------------------------------------ shaders
export const VERTEX = `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aFx; attribute vec2 aUv; uniform float uGround;
varying vec3 vN, vV, vL; varying vec3 vFx; varying vec2 vUv2; varying float vHaze;
void main() {
  vec3 at = position, n = normalize(normal);
  vec4 w = texture2D(uWeave, onMap(at.xz)), g = texture2D(uGlowMap, onMap(at.xz));
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) + uMoon * (0.45 + 0.55 * canopy(at.xz)) * max(0.0, (dot(n, uMoonDir) + 0.35) / 1.35);
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - at; float d2 = dot(j, j);
  L += uJellyColor * uJellyLight * 1.5 / (d2 + 0.006) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d2 + 1e-6), n)));
  L += (g.rgb * 1.6 + uPulse * w.r * 1.2) * exp(-max(0.0, at.y - uGround) * 7.0);
  vL = L * 0.62; vN = n; vV = cameraPosition - at; vFx = aFx; vUv2 = aUv;
  vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
// the same, for what the bones bend: aBone is two of them and how much of the second
const BENT = VERTEX.replace('uniform float uGround;', `uniform float uGround; attribute vec3 aBone; uniform mat4 uBones[${BONES.count}];`)
  .replace('vec3 at = position, n = normalize(normal);', `mat4 bone = uBones[int(aBone.x + 0.5)] * (1.0 - aBone.z) + uBones[int(aBone.y + 0.5)] * aBone.z;
  vec3 at = (bone * vec4(position, 1.0)).xyz, n = normalize(mat3(bone) * normal);`);
// and for its shell and the bog on it, which only turn with its body: aSlide is where a piece slides off to, and how far, when it heaves
const RIGID = VERTEX.replace('uniform float uGround;', 'uniform float uGround, uSquash, uShed; uniform vec2 uGob; attribute vec3 aSlide; uniform mat4 uBody;')
  .replace('vec3 at = position, n = normalize(normal);', `vec3 p = position * vec3(1.0, uSquash, 1.0); float hump = (p.z - uGob.y) / 0.06; p.xy *= 1.0 + uGob.x * exp(-hump * hump) * vec2(0.3, 1.0); float off = uShed * aSlide.y, r = length(aSlide.xz) + 1e-4;
  p += vec3(aSlide.x / r * 0.05, -off * 0.05 - 0.096 * r, aSlide.z / r * 0.05 - 0.03) * off;
  vec3 at = (uBody * vec4(p, 1.0)).xyz, n = normalize(mat3(uBody) * normal);`);
export const FHEAD = `#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uNoise; uniform vec3 uHaze, uMoon, uMoonDir, uPulse, uRot, uRotEdge, uHide, uBelly, uHorn, uMoss, uSedge, uFlesh;
uniform float uT, uSick, uLine, uHope, uFlash, uRage, uMossLeft, uWet, uRimK;
varying vec3 vN, vV, vL; varying vec3 vFx; varying vec2 vUv2; varying float vHaze;
// how sick here: healed from its tail to its nose as uLine climbs (vFx.y: 0 at the tail, 1 at the beak)
float sickHere() { return uSick * smoothstep(uLine - 0.1, uLine + 0.02, vFx.y); }
float edgeOf() { return uSick * smoothstep(0.08, 0.0, abs(vFx.y - uLine)) * step(0.01, uLine); }
vec3 mark(float k, float rim) { return mix(uRotEdge * 0.45, uRot, smoothstep(0.04, 0.22, k)) * k + uRotEdge * rim; }   // the bog's mark: its hot colour where it burns, its edge colour at the fading edges and rims
`;
export const TAIL = `
  col += uFlash * vec3(1.0);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// the shell: plates (a row down the middle, four a side, the small ones round the edge), each in growth rings, knobbed
// and keeled; old algae and mud in the seams; wet where it shines. The plastron under it is pale and small.
const SHELLF = `${FHEAD}
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n;
  float s = sickHere(), rim = smoothstep(0.5, 0.95, 1.0 - abs(dot(n, v))), under = step(0.5, -vFx.z);
  vec2 p = vUv2;                                                       // across (-1..1), along (-1 tail .. 1 nose)
  float g1 = texture2D(uNoise, p * vec2(0.7, 0.55) + 0.3).g, g2 = texture2D(uNoise, p * vec2(2.3, 1.9)).b, g3 = texture2D(uNoise, p * vec2(6.1, 5.3)).r;
  // the plates: the middle row and the side rows split along their length, the edge into small ones
  float ax = abs(p.x), r = length(p * vec2(1.0, 0.8));
  float row = ax < 0.26 ? 0.0 : 1.0, cellZ = row < 0.5 ? p.y * 2.5 + 0.2 : p.y * 2.0 - 0.1;
  float seamZ = abs(fract(cellZ) - 0.5), seamX = abs(ax - 0.26) + (ax > 0.26 ? 0.0 : 0.0), edge = smoothstep(0.83, 0.86, r);
  float seamM = abs(fract(atan(p.x, p.y) * 4.5) - 0.5) * edge;
  float seam = max(max(smoothstep(0.44, 0.5, seamZ), smoothstep(0.025, 0.0, seamX)), max(smoothstep(0.012, 0.0, abs(r - 0.845)), smoothstep(0.44, 0.5, seamM + (1.0 - edge) * 0.0)));
  seam *= 1.0 - under;
  float rings = 0.5 + 0.5 * sin((0.5 - seamZ) * 60.0 + g2 * 3.0);   // growth rings in each plate
  // the plates stand up off the screen: rings, worn pits and deep seams lean the light
  float high = (1.0 - seam) * 0.0022 + rings * 0.0005 * (1.0 - under) + g3 * 0.0005 + g2 * 0.0012;
  vec3 dpx = dFdx(-vV), dpy = dFdy(-vV), r1 = cross(dpy, n), r2 = cross(n, dpx); float det = dot(dpx, r1);
  vec3 bent = normalize(abs(det) * n - sign(det) * (dFdx(high) * r1 + dFdy(high) * r2));
  vec3 light = max(vL + uMoon * (dot(bent, uMoonDir) - dot(n, uMoonDir)) * 0.7, vL * 0.3);
  vec3 horn = mix(uHide, uHide * vec3(1.5, 1.35, 1.1), g1) * (0.72 + 0.4 * g2) * (0.86 + 0.14 * rings);
  horn = mix(horn, uMoss * (0.6 + 0.6 * g3), smoothstep(0.5, 0.75, g1 + 0.25 * seam) * max(0.0, n.y) * 0.65);   // algae
  horn = mix(horn, horn * 0.35, seam * 0.8);
  vec3 belly = uBelly * (0.75 + 0.35 * g2) * (0.85 + 0.15 * sin(p.y * 40.0));
  vec3 base = mix(horn, belly, under);
  vec3 burnt = vec3(dot(base, vec3(0.33))) * vec3(0.4, 0.44, 0.34);
  vec3 col = mix(base, burnt, s * 0.4) * light * 2.0;
  float gloss = (0.25 + 0.75 * uWet) * (1.0 - seam) * (0.4 + 0.6 * g3);
  col += uMoon * pow(max(0.0, dot(bent, normalize(v + uMoonDir))), 30.0) * 0.5 * gloss;
  col += (1.0 - s) * uPulse * (rim * 0.1 + vFx.x * 0.4) * (0.4 + 0.6 * uHope);
  // the mark runs in its seams and up its keels, and glows from inside once its moss is torn off
  float crack = smoothstep(0.03, 0.0, abs(texture2D(uNoise, p * vec2(0.5, 0.42) + 0.17).g - 0.5)) * smoothstep(0.5, 0.7, g3) * (1.0 - under);   // a few cracks, where the plate is worn
  float hot = s * (seam * (0.22 + 0.6 * uRage) * smoothstep(0.3, 0.65, g1) + crack * 0.6 + vFx.x * (0.04 + 0.6 * uRage)) * (0.75 + 0.25 * sin(uT * 3.3 + p.y * 6.0));
  col += mark(clamp(hot, 0.0, 1.0), s * rim * uRimK);
  col += edgeOf() * (uPulse + 0.25) * 0.8;
${TAIL}`;
// its skin: horny plates packed together, big ones with small ones between (barrowback-sculpt.js scales), darker on top,
// pale and soft under; its mouth dark inside (vFx.z -3); claws and beak streaked horn (1); the lure on its tongue flesh
// pink, lit from inside (2); its eyelids (0.3), which don't burn; its eyes (6; vUv2 is where on the eye)
const SKINF = `${FHEAD}
uniform vec3 uLure, uEye; uniform float uLid; uniform sampler2D uScales;
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n;
  float s = sickHere(), kind = vFx.z;
  if (kind > 5.0) {
    // the eye: a bright ring with dark rays through it round a small pupil, the upper lid cutting down across it
    float r = length(vUv2), a = atan(vUv2.y, vUv2.x), ray = smoothstep(0.35, 0.95, abs(sin(a * 4.0))) * smoothstep(0.25, 0.5, r);
    float iris = smoothstep(0.86, 0.78, r), pupil = smoothstep(0.36, 0.28, length(vUv2 * vec2(1.25, 0.8)));
    vec3 lit = mix(uEye, uRot * 2.2 + 0.12, s) * (0.55 + 0.9 * smoothstep(0.75, 0.3, r)) * (1.0 - 0.6 * ray);
    vec3 col = mix(vec3(0.02, 0.018, 0.015), lit * mix(0.55 + 0.6 * dot(vL, vec3(0.33)), 1.0 + 0.5 * uRage, s), iris) * (1.0 - pupil);
    float lid = 0.5 * uLid - 0.05 - 0.42 * vUv2.x; if (vUv2.y > lid || vUv2.y < -0.72 * uLid - 0.02) col = uHide * 0.7 * vL;
    else { col *= 0.45 + 0.55 * smoothstep(0.0, 0.3, lid - vUv2.y); col += 1.1 * smoothstep(0.17, 0.09, length(vUv2 - vec2(0.24, 0.2))); }
    col += edgeOf() * (uPulse + 0.25) * 0.8;
    gl_FragColor = vec4(mix(col + uFlash, uHaze, vHaze), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  float horn = smoothstep(0.35, 0.75, kind) * step(kind, 1.5), lure = step(1.5, kind), inside = smoothstep(-1.6, -2.4, kind);
  // the plates lean the light: the way the skin runs on the screen gives which way is along and which is round
  vec2 q = vUv2 * vec2(1.0, 1.55); vec4 big = texture2D(uScales, q * 0.52 + 0.13), small = texture2D(uScales, q * 1.7);
  float grain = texture2D(uNoise, vUv2 * vec2(5.0, 0.7)).b;
  vec3 dpx = dFdx(vV), dpy = dFdy(vV); vec2 dux = dFdx(q), duy = dFdy(q);
  vec3 p2 = cross(dpy, n), p1 = cross(n, dpx), T = p2 * dux.x + p1 * duy.x, B = p2 * dux.y + p1 * duy.y; float len = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  vec2 lean = ((big.rg - 0.5) * 1.5 + (small.rg - 0.5) * 0.8) * (1.0 - horn) * (1.0 - lure) * (1.0 - inside);
  vec3 bent = normalize(n + (T * lean.x + B * lean.y) * len * 1.5);
  float rim = smoothstep(0.5, 0.95, 1.0 - abs(dot(n, v))), groove = (1.0 - big.b) * (1.0 - horn) * (1.0 - inside), g1 = texture2D(uNoise, vUv2 * vec2(0.9, 1.4)).g, g3 = texture2D(uNoise, vUv2 * vec2(0.4, 0.6)).r;
  float underK = smoothstep(-0.2, -0.8, kind) * smoothstep(-2.2, -1.6, kind) * 0.8;
  vec3 hide = uHide * (0.55 + 0.75 * big.a) * mix(vec3(1.0), vec3(1.3, 1.12, 0.8), step(0.6, big.a)) * (0.75 + 0.5 * small.a) * mix(0.8, 1.3, g3);   // each plate its own shade
  hide = mix(hide, uMoss * (0.5 + 0.6 * small.b), smoothstep(0.6, 0.8, g1) * max(0.0, n.y) * 0.45);
  vec3 base = mix(hide, uBelly * (0.7 + 0.5 * small.b), underK) * mix(0.3, 1.12, smoothstep(0.0, 0.75, big.b)) * mix(0.65, 1.08, small.b);
  vec3 claw = mix(uHorn * 1.8, uHorn * vec3(11.0, 8.0, 4.6), smoothstep(0.35, 0.75, grain)) * (0.8 + 0.3 * g1);
  base = mix(base, claw, horn); base = mix(base, uFlesh * vec3(0.4, 0.22, 0.26) * (0.6 + 0.6 * g1), inside); base = mix(base, uFlesh, lure);
  // the light again on the leaning plates: the moon and the jelly's side of what the corners were given
  float moon = dot(bent, uMoonDir) - dot(n, uMoonDir), sky = bent.y - n.y;
  vec3 light = max(vL * (1.0 + 0.55 * sky) + uMoon * moon * 0.75, vL * 0.25) * mix(1.0, 0.35, inside);
  vec3 burnt = vec3(dot(base, vec3(0.33))) * vec3(0.5, 0.42, 0.56);
  vec3 col = mix(base, burnt, s * 0.35 * (1.0 - lure)) * light * 2.1;
  col += uMoon * pow(max(0.0, dot(bent, normalize(v + uMoonDir))), mix(22.0, 48.0, horn)) * (0.16 + 0.5 * uWet) * (0.35 + 0.65 * big.b) * (1.0 - inside * 0.5);
  col += (1.0 - s) * uPulse * (rim * 0.12 + vFx.x * 0.15) * (0.4 + 0.6 * uHope);
  col = mix(col, uLure * (0.45 + 0.35 * vFx.x) * (0.7 + 0.3 * sin(uT * 7.0 + vUv2.y * 9.0)), lure * 0.85);   // its own light, keeping its colour
  // the mark burns up between the plates, in patches that wander, and round its whole edge
  float patchy = smoothstep(0.42, 0.68, texture2D(uNoise, vUv2 * vec2(0.3, 0.42) + vec2(0.0, uT * 0.006)).g);
  col += (1.0 - lure) * mark(clamp(s * groove * patchy * (0.75 + 0.6 * uRage) * (0.8 + 0.2 * sin(uT * 3.3 + vUv2.y * 5.0)), 0.0, 1.0), s * rim * uRimK * (1.0 - inside) * (1.0 - step(0.25, kind) * step(kind, 0.35)) * (0.35 + 0.65 * big.b));
  col += edgeOf() * (uPulse + 0.25) * 0.8;
${TAIL}`;
// the bog on its back: deep sphagnum in cushions (vFx.x 0), sedge and rush (1), the pitcher's tube and lip (2). vFx.y: how
// much of the moss must still be there for this piece to stay (a frenzy tears it off in patches)
const MANTLEF = `${FHEAD}
void main() {
  #include <logdepthbuf_fragment>
  if (vFx.y > uMossLeft) discard;
  vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.0) n = -n;
  float s = sickHere(), kind = vFx.x, rim = pow(1.0 - abs(dot(n, v)), 2.0);
  vec2 q = vUv2;                                                       // (about -1.4..1.4 over the cap)
  float c1 = texture2D(uNoise, q * 0.45 + vFx.z).r, c2 = texture2D(uNoise, q * 1.5 + 0.2).g, c3 = texture2D(uNoise, q * 4.2 + 0.5).b;
  float g1 = c2, g2 = c3, g3 = c1;
  float cushion = smoothstep(0.32, 0.72, c1 * 0.55 + c2 * 0.45), tips = smoothstep(0.5, 0.85, c3) * cushion;
  vec3 moss = mix(uMoss * 0.28, uMoss * vec3(1.3, 1.3, 0.8), cushion) * (0.75 + 0.5 * c3);   // dark wet hollows, bright cushions
  moss = mix(moss, uSedge * vec3(1.1, 1.15, 0.6), tips * 0.45);                              // the sphagnum's pale tips
  moss = mix(moss, vec3(0.36, 0.14, 0.07) * (0.6 + 0.6 * c3), smoothstep(0.6, 0.78, c2) * smoothstep(0.3, 0.6, c1) * 0.6);   // its red-brown patches
  vec3 sedge = mix(uSedge * 0.55, uSedge * vec3(1.25, 1.1, 0.7), vUv2.y) * (0.8 + 0.35 * g2);
  vec3 pitch = mix(uSedge * vec3(0.9, 0.6, 0.35), vec3(0.55, 0.12, 0.1), smoothstep(0.4, 1.0, vUv2.y)) * (0.75 + 0.4 * g2);
  // a sphagnum head: green at its heart going to ochre, some of them red-brown (vUv2: 0 heart .. 1 arm's tip, how red)
  vec3 head = mix(uMoss * vec3(0.7, 0.85, 0.55), mix(uSedge * vec3(1.2, 1.15, 0.65), vec3(0.6, 0.22, 0.12), step(0.72, vUv2.y)), smoothstep(0.0, 1.0, vUv2.x)) * (0.85 + 0.3 * vUv2.y);
  vec3 strand = mix(uMoss * 0.9, uMoss * vec3(0.75, 0.6, 0.35), vUv2.y) * (0.8 + 0.4 * g2);     // dark and dripping toward its end
  float dew = smoothstep(0.82, 1.0, vUv2.y) * step(0.5, fract(vUv2.x * 2.0 + 0.25));
  vec3 sundew = mix(vec3(0.38, 0.2, 0.08), vec3(0.75, 0.12, 0.08), vUv2.y) * (0.8 + 0.3 * g2);
  vec3 base = kind < 0.5 ? moss : kind < 1.5 ? sedge : kind < 2.5 ? pitch : kind < 3.5 ? head : kind < 4.5 ? strand : sundew;
  vec3 col = mix(base, base * vec3(0.8, 0.85, 0.45), s * 0.45) * vL * 1.1;
  col += uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 12.0) * 0.1 * (kind < 0.5 ? tips + 0.2 * cushion : 1.0);
  col += (1.0 - s) * uPulse * rim * 0.1 * uHope;
  col += step(4.5, kind) * dew * (uMoon * 0.6 + vec3(0.25, 0.22, 0.18));                    // the dew catches the light
  col += step(3.5, kind) * step(kind, 4.5) * uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 30.0) * 0.35 * uWet;   // wet strands shine
  col += mark(clamp(s * 0.25 * smoothstep(0.7, 0.95, g1) * (0.6 + 0.4 * sin(uT * 2.0 + vFx.z * 9.0)), 0.0, 1.0), 0.0);
${TAIL}`;

// ------------------------------------------------------------------ the parts
const NR = 15, NU = 6, NA = 96;                                      // the shell: rings over the top, under the rim, and points round
const HIPS = [[0.62, 1], [0.62, -1], [-0.6, 1], [-0.6, -1]];         // where each leg leaves the shell (along it, -1 tail .. 1 nose; side), front pair first
export const STANCE = [[0.155, 0.128], [-0.155, 0.128], [0.145, -0.128], [-0.145, -0.128]];   // where each foot stands, [aside, ahead] of its middle
const CHIN = [[0.112, -0.042, 0], [0.06, -0.012, 0], [0.03, -0.024, 1], [0.089, -0.008, 1]];   // [ahead, up, on the jaw]: the lowest points of its head, for keeping it off the ground
const NN = 20, NT = 26, SPIKES = 9, MOTES = 6;
const _F = { F: V(), R: V(), U: V(), f: V(), r: V(), at: V() }, _Q = { F: V(), R: V(), U: V(), f: V(), r: V(), at: V() };
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _p = V(), _s = V(), _u = V(), _n = V(), _last = V(), _hF = V(), _hR = V(), _hU = V(), _base = V(), _hinge = V(), _jF = V(), _jU = V(), _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4(), _col = new THREE.Color(), _col2 = new THREE.Color();
let _ra = 0, _rb = 0;
// the shell's frame for a pose: F ahead along it, R across it, U its back
export function frame(o, A) {
  const cy = cos(o.yaw), sy = sin(o.yaw), cp = cos(o.pitch), sp = sin(o.pitch), cr = cos(o.roll), sr = sin(o.roll);
  A.f.set(sy, 0, cy); A.r.set(cy, 0, -sy);
  A.F.copy(A.f).multiplyScalar(cp).addScaledVector(UP, sp);
  _u.copy(UP).multiplyScalar(cp).addScaledVector(A.f, -sp);
  A.R.copy(A.r).multiplyScalar(cr).addScaledVector(_u, sr);
  A.U.crossVectors(A.F, A.R); A.at.set(o.x, o.y, o.z);
  return A;
}
const tube = (n, sides, keep) => ({ n, sides, P: Array.from({ length: n }, V), fr: keep ? Array.from({ length: n }, () => ({ p: V(), side: V(), up: V(), dir: V(), a: 0, b: 0 })) : null });

// the top of the shell at (x across, z along) in its own frame, and how high a keel lifts it there
// three keels: knobbed rows that rise to a point at the back of each plate, the middle one highest
function shellTop(x, z) {
  const { L, W, H, rim } = SHELL, u = x / W, w = z / L, r2 = u * u + w * w;
  if (r2 >= 1) return rim;
  const dome = H * pow(1 - r2, 0.62) * (1 - 0.12 * w);                // a little higher toward the tail
  let keel = 0;
  for (const [k, hgt, per] of [[0, 0.020, 2.5], [0.5, 0.012, 2.0], [-0.5, 0.012, 2.0]]) {
    const across = exp(-(((u - k) / 0.085) ** 2)), plate = (z / L) * per + (k ? 0.4 : 0.2), f = plate - floor(plate);   // each plate's knob rises toward its back end
    keel += hgt * across * pow(f, 1.6) * smooth(0.96, 0.6, sqrt(r2));
  }
  return rim + dome + keel;
}
// the shell's edge, all round (a: round it from the nose): wider at the shoulders, saw-toothed behind
function edgeAt(a) {
  const back = smooth(0.35, -0.8, cos(a)), teeth = back * 0.055 * pow(abs(sin(a * 13 / 2 * 2)), 3);
  return 1 + 0.02 * cos(2 * a) + teeth;
}

export class BarrowbackModel {
  // world: the stage it lives in (its uniforms and land); home: the ground it was put on. Add `holder` to the scene
  constructor(world, home) {
    this.home = home.clone(); this.land = world.land; this.t = 0;
    this.pose = { ...REST }; this.past = Array.from({ length: HIST }, () => ({ t: -1, ...REST })); this.head = 0; this.o2 = { ...REST }; this.q = { ...REST };
    this.feet = STANCE.map(() => ({ x: 0, z: 0, up: 0 }));
    this.motes = Array.from({ length: MOTES }, () => ({ on: false, x: 0, y: 0, z: 0, k: 1 }));   // little lights drifting to its lure: in the world
    this.jelly = V(); this.sick = 1; this.line = -1; this.hope = 0; this.rage = 0; this.moss = 1; this.wet = 0.3;
    this.g0 = 0; this.gx = 0; this.gz = 0; this.lift = 0; this.buried = false;
    const c = (n, d) => ({ value: lit(n, d) }), U0 = world.uniforms;
    const U = this.uniforms = { ...U0, uGround: { value: home.y }, uSick: { value: 1 }, uLine: { value: -1 }, uHope: { value: 0 }, uFlash: { value: 0 }, uRage: { value: 0 }, uMossLeft: { value: 1 }, uWet: { value: 0.3 }, uRimK: { value: LOOK.num('barrowback-rim', 0.7) },
      uRot: U0.uCorruptEdge ? U0.uCorrupt : c('mire-corrupt', '#a020ff'), uRotEdge: U0.uCorruptEdge || c('mire-corrupt-edge', '#b030ff'),   // the bog's own mark (mire.js) once it has one of two colours
      uHide: c('barrowback-hide', '#4a4636'), uBelly: c('barrowback-belly', '#6a604a'), uHorn: c('barrowback-horn', '#2c2620'), uMoss: c('barrowback-moss', '#3d5a22'),
      uSedge: c('barrowback-sedge', '#7a7a3a'), uFlesh: c('barrowback-flesh', '#c97a80'), uLure: c('mire-corrupt', '#a020ff'), uEye: c('barrowback-eye', '#c8922e'), uLid: { value: 1 }, uScales: { value: scales() }, uBody: { value: new THREE.Matrix4() }, uSquash: { value: 1 }, uGob: { value: new THREE.Vector2() }, uShed: { value: 0 }, uBones: { value: Array.from({ length: BONES.count }, () => new THREE.Matrix4()) } };   // the lure and the sick eye glow in the bog's own mark
    this.lureSick = new THREE.Color(LOOK.color('mire-corrupt', '#a020ff')); this.lureWell = new THREE.Color(LOOK.color('barrowback-lure-well', '#63cdb9'));
    this.holder = new THREE.Group(); this.holder.name = 'barrowback';
    this.buildShell(); this.buildMantle(); this.buildSkin();
    const ball = new THREE.SphereGeometry(1, 12, 9);
    this.lights = new THREE.InstancedMesh(ball, new THREE.MeshBasicMaterial({ color: 0xffffff }), 1 + MOTES);
    const L = this.lights; L.name = 'barrowback lights'; L.boundingSphere = new THREE.Sphere(V(), 0.8); L.userData.noCollide = L.userData.noCameraFade = true; L.instanceMatrix.setUsage(THREE.DynamicDrawUsage); L.matrixAutoUpdate = L.matrixWorldAutoUpdate = false; L.setColorAt(0, _col.set(0)); this.holder.add(L);
    const C = (n, d) => new THREE.Color(LOOK.color(n, d));
    this.colors = { mote: C('barrowback-mote', '#e8ffd0') };
    this.headAt = V(); this.chest = V(); this.backAt = V(); this.mouth = V(); this.snout = V(); this.lureAt = V();   // where those are in the world (its fight aims with them)
    this.reset();
  }
  mesh(n, ix, frag, name) {
    const g = new THREE.BufferGeometry(), f = (s) => new THREE.BufferAttribute(new Float32Array(n * s), s);
    g.setAttribute('position', f(3)); g.setAttribute('normal', f(3)); g.setAttribute('aFx', f(3)); g.setAttribute('aUv', f(2)); g.setIndex(ix);
    if (frag === SKINF) { g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage); }
    g.boundingSphere = new THREE.Sphere(V(), 0.5);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: frag === SKINF ? VERTEX : RIGID, fragmentShader: frag, side: THREE.DoubleSide }));   // (one set of uniforms for all three)
    m.name = name; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;   // its points are the world's
    this.holder.add(m); return m;
  }
  dispose() { this.holder.removeFromParent(); for (const m of this.holder.children) { m.geometry.dispose(); m.material.dispose(); } }
  reset() { for (const p of this.past) { Object.assign(p, this.pose); p.t = this.t - 1; } for (const m of this.motes) m.on = false; this.update(0); }

  // ---- the shell: a grid round it, over the top from the middle out to the rim, then in under it to the plastron
  buildShell() {
    const { L, W, rim } = SHELL, rings = NR + NU, n = rings * (NA + 1) + 2, ix = [];
    const P = new Float32Array(n * 3), fx = [], uv = [];
    const put = (k, x, y, z, f, u) => { P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = z; fx.push(...f); uv.push(...u); };
    for (let i = 0; i < rings; i++) for (let j = 0; j <= NA; j++) {
      const a = j / NA * TAU, e = edgeAt(a), k = i * (NA + 1) + j;
      if (i < NR) {
        const r = pow((i + 1) / NR, 0.85) * e, x = sin(a) * W * r, z = cos(a) * L * r;
        const keelGlow = smooth(0.2, 0.9, (shellTop(x, z) - SHELL.rim - SHELL.H * pow(max(0, 1 - (x / W) ** 2 - (z / L) ** 2), 0.62)) / 0.02);
        put(k, x, i === NR - 1 ? rim * 0.85 : shellTop(x / e, z / e) - (r > 1 ? (r - 1) * 0.2 : 0), z, [keelGlow, 0.5 + 0.5 * z / L, 0], [x / W, z / L]);
      } else {
        const q = (i - NR + 1) / NU, r = mix(1, 0.55, smooth(0, 1, q)) * e * (1 - 0.06 * (j % 2 === 0 ? 0 : 0)), x = sin(a) * W * r * (1 - 0.15 * q), z = cos(a) * L * r;
        put(k, x, rim * 0.85 * (1 - smooth(0, 0.5, q)) + 0.001, z, [0, 0.5 + 0.5 * z / L, -1], [x / W, z / L]);
      }
    }
    const top = rings * (NA + 1), bottom = top + 1;
    put(top, 0, shellTop(0, 0), 0, [0, 0.5, 0], [0, 0]); put(bottom, 0, 0.001, 0, [0, 0.5, -1], [0, 0]);
    for (let j = 0; j < NA; j++) ix.push(top, j + 1, j);
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < NA; j++) { const k = i * (NA + 1) + j; ix.push(k, k + 1, k + NA + 1, k + 1, k + NA + 2, k + NA + 1); }
    for (let j = 0; j < NA; j++) { const k = (rings - 1) * (NA + 1) + j; ix.push(bottom, k, k + 1); }
    this.shell = this.mesh(n, ix, SHELLF, 'barrowback shell');
    this.shell.geometry.attributes.aFx.array.set(fx); this.shell.geometry.attributes.aUv.array.set(uv);
    this.settle(this.shell.geometry, P, ix);
  }
  // a mesh's points in its own frame, for good, and its normals from its faces
  settle(g, P, ix) {
    const N = g.attributes.normal.array; g.attributes.position.array.set(P);
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      _a.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]); _b.set(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]); _n.crossVectors(_b, _a);
      for (const k of [a, b, c]) { N[k] += _n.x; N[k + 1] += _n.y; N[k + 2] += _n.z; }
    }
    for (let k = 0; k < N.length; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; }
  }

  // ---- the bog on its back: a lumpy cap of moss, sedge in clumps, and one small pitcher. Each piece keeps a `drop` (how
  // far it slides when it heaves) and a `tear` (the moss left below which it is torn off)
  buildMantle() {
    const { L, W } = SHELL, P = [], F = [], UV = [], ix = [], slide = [];
    const vert = (x, y, z, f, u, s) => { P.push(x, y, z); F.push(...f); UV.push(...u); slide.push(...s); return P.length / 3 - 1; };
    // the cap: rings out to most of the way to the rim, lumpy and ragged at its edge
    const CR = 9, CA = 40, cap0 = P.length / 3;
    for (let i = 0; i <= CR; i++) for (let j = 0; j < CA; j++) {
      const a = j / CA * TAU, ragged = 0.78 + 0.12 * vnoise(cos(a) * 3 + 7, sin(a) * 3 + 2) + 0.06 * sin(a * 7.3), r = (i / CR) * ragged, x = sin(a) * W * r, z = cos(a) * L * r * 0.96 - 0.01;
      const lump = 0.024 * vnoise(x * 34 + 3, z * 34) + 0.012 * vnoise(x * 80, z * 80 + 5), thick = (0.006 + lump) * smooth(1, 0.55, i / CR) + 0.0015;
      const patch = floor(vnoise(x * 18 + 11, z * 18 + 4) * 6);
      vert(x, shellTop(x, z) + thick - 0.001, z, [0, i < CR * 0.4 ? 0.95 : [0.25, 0.4, 0.55, 0.7, 0.85, 0.92][patch], hash(patch + 0.3)], [x * 9, z * 9], [x, 0.3 + hash(patch) * 0.7, z]);
    }
    for (let i = 0; i < CR; i++) for (let j = 0; j < CA; j++) { const k = cap0 + i * CA + j, k1 = cap0 + i * CA + (j + 1) % CA; ix.push(k, k1, k + CA, k1, k1 + CA, k + CA); }
    // sedge and rush in five clumps, the blades bent over, each a strip of 2 x 5
    const clumps = [[0.03, 0.04, 9], [-0.06, -0.05, 7], [0.07, -0.08, 6], [-0.05, 0.08, 6], [0.0, -0.1, 7]];
    clumps.forEach(([cx, cz, nb], ci) => {
      const tear = [0.6, 0.35, 0.8, 0.5, 0.95][ci];
      for (let b = 0; b < nb; b++) {
        const seed = ci * 13 + b, a = hash(seed) * TAU, lean = 0.25 + 0.6 * hash(seed + 1), tall = 0.05 + 0.06 * hash(seed + 2), wide = 0.0035 + 0.002 * hash(seed + 3);
        const bx = cx * W / 0.15 + 0.012 * sin(a), bz = cz * L / 0.19 + 0.012 * cos(a), y0 = shellTop(bx, bz) + 0.008, k0 = P.length / 3;
        for (let i = 0; i <= 4; i++) {
          const u = i / 4, bend = lean * u * u, hx = bx + sin(a) * bend * tall * 0.8, hz = bz + cos(a) * bend * tall * 0.8, hy = y0 + tall * u * (1 - 0.35 * bend);
          for (const s of [-1, 1]) vert(hx + cos(a) * s * wide * (1 - u), hy, hz - sin(a) * s * wide * (1 - u), [1, tear, hash(seed + 4)], [0.5 + 0.5 * s, u], [bx * 1.4, 0.6 + 0.5 * u, bz * 1.4]);
        }
        for (let i = 0; i < 4; i++) { const k = k0 + i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
    });
    // the pitcher: a small ribbed tube leaning out of the moss, its lip rolled over
    { const px = 0.07, pz = 0.02, y0 = shellTop(px, pz) + 0.006, k0 = P.length / 3, S = 8, N = 7;
      for (let i = 0; i <= N; i++) { const u = i / N, r = 0.008 + 0.004 * sin(PI * u * 0.8) + (u > 0.85 ? 0.004 : 0), cx = px + 0.012 * u * u, h = y0 + 0.045 * u;
        for (let j = 0; j <= S; j++) { const a = j / S * TAU; vert(cx + cos(a) * r, h + (u > 0.85 ? -0.003 * (1 + cos(a)) : 0), pz + sin(a) * r, [2, 0.7, 0.3], [j / S, u], [px, 0.4 + 0.4 * u, pz]); } }
      for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) { const k = k0 + i * (S + 1) + j; ix.push(k, k + 1, k + S + 1, k + 1, k + S + 2, k + S + 1); } }
    // how high the cap stands at (x, z), as the rings above lay it, and which patch tears off with it
    const capY = (x, z) => { const rr = Math.hypot(x / (W * 0.86), z / (L * 0.82)), lump = 0.024 * vnoise(x * 34 + 3, z * 34) + 0.012 * vnoise(x * 80, z * 80 + 5); return shellTop(x, z) + (0.006 + lump) * smooth(1, 0.55, rr) + 0.0005; };
    const tearAt = (x, z) => { const patch = floor(vnoise(x * 18 + 11, z * 18 + 4) * 6), rr = Math.hypot(x / W, z / L); return [rr < 0.35 ? 0.95 : [0.25, 0.4, 0.55, 0.7, 0.85, 0.92][patch], 0.3 + hash(patch) * 0.7]; };
    // sphagnum: the cushions are furred all over with little tufts, five leaning blades each (kind 3)
    for (let n = 0, tries = 0; n < 900 && tries < 6000; tries++) {
      const a = hash(tries * 3.1) * TAU, rr = Math.sqrt(hash(tries * 7.7 + 1)) * 0.84, x = sin(a) * W * rr, z = cos(a) * L * rr * 0.96 - 0.01;
      if (vnoise(x * 34 + 3, z * 34) < 0.2 + 0.25 * rr) continue;           // on the cushions, thinning toward the edge
      const [tear, sl] = tearAt(x, z), y = capY(x, z) - 0.001, size = 0.007 + 0.007 * hash(tries + 0.5), turn = hash(tries + 0.9) * TAU, red = 0.75 * hash(tries * 1.3 + 4);
      for (let m = 0; m < 5; m++) {
        const b = turn + m / 5 * TAU, l = size * (0.7 + 0.6 * hash(tries * 11 + m)), k0 = P.length / 3, cb = cos(b), sb = sin(b), s = [x, sl, z];
        vert(x - sb * 0.0016, y, z + cb * 0.0016, [3, tear, red], [0, red], s); vert(x + sb * 0.0016, y, z - cb * 0.0016, [3, tear, red], [0, red], s); vert(x + cb * l * 0.75, y + l * 0.8, z + sb * l * 0.75, [3, tear, red], [1, red], s);
        ix.push(k0, k0 + 1, k0 + 2);
      }
      n++;
    }
    // wet strands of moss hanging over the shell's edge, each a strip of 2 x 4 (kind 4)
    for (let m = 0; m < 16; m++) {
      const a = (m + 0.7 * hash(m * 5.3)) / 16 * TAU, k0 = P.length / 3, wide = 0.004 + 0.005 * hash(m * 2.1), long = 0.006 + 0.012 * hash(m * 3.7), e = 0.8 + 0.06 * hash(m), curl = (hash(m * 4.4) - 0.5) * 0.5;
      if (Math.abs(cos(a)) > 0.93 && cos(a) > 0) continue;                // (not over its neck)
      const [tear, sl] = tearAt(sin(a) * W * 0.8, cos(a) * L * 0.8);
      for (let i = 0; i <= 3; i++) {
        const u = i / 3, r = e + 0.2 * u, b = a + curl * u, x = sin(b) * W * r, z = cos(b) * L * r * 0.96 - 0.01, y = (u < 0.5 ? capY(sin(a) * W * e, cos(a) * L * e * 0.96 - 0.01) : shellTop(x, z)) - long * smooth(0.3, 1, u) + 0.002;
        for (const sd of [-1, 1]) vert(x + cos(a) * sd * wide * (1 - 0.6 * u), y, z - sin(a) * sd * wide * (1 - 0.6 * u), [4, tear, hash(m * 9.1)], [0.5 + 0.5 * sd, u], [x, sl, z]);
      }
      for (let i = 0; i < 3; i++) { const k = k0 + i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    // three sundews, red rosettes of spoon-leaves with a drop of dew on each hair (kind 5): the bog's own plants
    for (const [sx, sz, nl] of [[-0.06, 0.06, 9], [0.08, -0.04, 7], [-0.02, -0.11, 8]]) {
      const cx = sx * W / 0.15, cz = sz * L / 0.19, y0 = capY(cx, cz), [tear, sl] = tearAt(cx, cz);
      for (let m = 0; m < nl; m++) {
        const b = m / nl * TAU + hash(m + sx * 50), len = 0.011 + 0.005 * hash(m * 3 + sz * 40), k0 = P.length / 3;
        for (let i = 0; i <= 3; i++) { const u = i / 3, w = 0.0012 + 0.0022 * smooth(0.3, 0.85, u) * (u < 0.98 ? 1 : 0.6), r = len * u, x = cx + cos(b) * r, z = cz + sin(b) * r, y = y0 + 0.004 * sin(PI * u * 0.8);
          for (const sd of [-1, 1]) vert(x - sin(b) * sd * w, y, z + cos(b) * sd * w, [5, tear, hash(m)], [0.5 + 0.5 * sd, u], [x, sl, z]); }
        for (let i = 0; i < 3; i++) { const k = k0 + i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
    }
    
    this.mantle = this.mesh(P.length / 3, ix, MANTLEF, 'barrowback mantle');
    this.mantle.geometry.attributes.aFx.array.set(F); this.mantle.geometry.attributes.aUv.array.set(UV);
    this.mantle.geometry.setAttribute('aSlide', new THREE.BufferAttribute(new Float32Array(slide), 3)); this.settle(this.mantle.geometry, P, ix);
  }

  // ---- the soft parts, all tubes in one mesh. fx(u along, w round) -> [light of its own, how far toward its nose, kind:
  //   -1 belly, 0 skin, 1 horn (claws, beak), 2 the lure, -3 inside its mouth (never next to the lure's 2 in one tube)]
  buildSkin() {
    this.tubes = []; let count = 0; const ix = [], fxs = [];
    const add = (t, fx) => { t.from = count; this.tubes.push(t); fxs.push(fx); for (let i = 0; i < t.n - 1; i++) for (let j = 0; j < t.sides; j++) { const k = count + i * (t.sides + 1) + j; ix.push(k, k + 1, k + t.sides + 1, k + 1, k + t.sides + 2, k + t.sides + 1); } count += t.n * (t.sides + 1); return t; };
    const below = (w) => sin(w * TAU) < -0.3 ? -1 : 0;
    this.neck = add(tube(NN, 20, true), (u, w) => [0, 0.75 + 0.1 * u, below(w)]);
    this.tongue = add(tube(7, 8), () => [0, 0.92, -3]);
    this.lures = [0, 1].map(() => add(tube(7, 6), (u) => [0.4 + 0.6 * u, 0.93, 2]));
    this.folds = Array.from({ length: 22 }, () => add(tube(4, 5), () => [0, 0.82, 0]));
    this.tail = add(tube(NT, 12, true), (u, w) => [0, 0.22 * (1 - u), below(w)]);
    this.spikes = Array.from({ length: SPIKES * 3 }, () => add(tube(3, 4), () => [0.3, 0.15, 1]));
    this.skin = this.mesh(count, ix, SKINF, 'barrowback skin');
    this.limbs = new THREE.Mesh(sculpt(), new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: BENT, fragmentShader: SKINF, side: THREE.DoubleSide }));
    { const m = this.limbs; m.name = 'barrowback limbs'; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; this.holder.add(m); }
    const fx = this.skin.geometry.attributes.aFx, uv = this.skin.geometry.attributes.aUv;
    this.tubes.forEach((t, q) => { for (let i = 0; i < t.n; i++) for (let j = 0; j <= t.sides; j++) { const k = t.from + i * (t.sides + 1) + j, w = j / t.sides; fx.setXYZ(k, ...fxs[q](i / (t.n - 1), w)); uv.setXY(k, (1 - abs(w * 2 - 1)) * 1.5 + q * 0.37, i / (t.n - 1) * (t === this.tail || t === this.neck ? 1.6 : 0.8) + q * 0.21); } });
  }

  // one bone: its axes and where it starts, in its own (from its spot) frame, laid on the lie of the ground as `world` does
  bone(i, X, Y, Z, at) { this.lay4(this.uniforms.uBones.value[i], X, Y, Z, at); }
  lay4(m, X, Y, Z, at) {
    const { gx, gz, home: h, pose: o } = this, up = (v) => v.y + gx * v.x + gz * v.z;
    m.set(X.x, Y.x, Z.x, h.x + at.x, up(X), up(Y), up(Z), h.y + up(at) + this.g0 - gx * o.x - gz * o.z, X.z, Y.z, Z.z, h.z + at.z, 0, 0, 0, 1);
  }

  // what it was doing `lag` seconds ago
  ago(lag, to) {
    const want = this.t - lag; let i = this.head, a = this.past[i], b = a;
    for (let n = 1; n < HIST && a.t > want; n++) { b = a; i = (i + HIST - 1) % HIST; a = this.past[i]; if (a.t > b.t) { a = b; break; } }
    const k = b.t > a.t ? clamp((want - a.t) / (b.t - a.t)) : 0;
    for (let q = 0; q < CH.length; q++) { const c = CH[q]; to[c] = a[c] + (b[c] - a[c]) * k; }
    return to;
  }
  // the ground's height at (x, z) from its spot
  ground(x, z) { return this.land.at(this.home.x + x, this.home.z + z) - this.home.y; }
  plane(x, z) { return this.g0 + this.gx * (x - this.pose.x) + this.gz * (z - this.pose.z); }
  world(p, to) { return to.set(this.home.x + p.x, this.home.y + p.y + this.plane(p.x, p.z), this.home.z + p.z); }
  write(arr, k, p) { arr[k] = this.home.x + p.x; arr[k + 1] = this.home.y + p.y + this.plane(p.x, p.z); arr[k + 2] = this.home.z + p.z; }
  // a point of the shell's own frame (x across, y up, z along) into its own (from its spot) frame
  local(x, y, z, A, to) { return to.copy(A.at).addScaledVector(A.R, x).addScaledVector(A.U, y).addScaledVector(A.F, z); }

  lay(t, side0, r) {
    const pos = this.skin.geometry.attributes.position.array, nrm = this.skin.geometry.attributes.normal.array, n = t.n, S = t.sides;
    _last.copy(side0);
    for (let i = 0; i < n; i++) {
      _d.subVectors(t.P[min(n - 1, i + 1)], t.P[max(0, i - 1)]); if (_d.lengthSq() < 1e-14) _d.set(0, 1, 0); _d.normalize();
      _s.copy(_last).addScaledVector(_d, -_last.dot(_d)); if (_s.lengthSq() < 1e-10) _s.set(1, 0, 0).addScaledVector(_d, -_d.x); _s.normalize(); _last.copy(_s); _u.crossVectors(_d, _s);
      r(i / (n - 1)); const a = _ra, b = _rb, P = t.P[i];
      if (t.fr) { const f = t.fr[i]; f.p.copy(P); f.side.copy(_s); f.up.copy(_u); f.dir.copy(_d); f.a = a; f.b = b; }
      for (let j = 0; j <= S; j++) {
        const w = j / S * TAU, cw = cos(w), sw = sin(w), k = (t.from + i * (S + 1) + j) * 3;
        _p.copy(P).addScaledVector(_s, cw * a).addScaledVector(_u, sw * b); this.write(pos, k, _p);
        _n.copy(_s).multiplyScalar(cw * b).addScaledVector(_u, sw * a).normalize(); nrm[k] = _n.x; nrm[k + 1] = _n.y; nrm[k + 2] = _n.z;
      }
    }
  }
  on(t, s, w, h, to) {
    const n = t.n - 1, x = clamp(s) * n, i = min(n - 1, floor(x)), k = x - i, a = t.fr[i], b = t.fr[i + 1], ang = w * TAU;
    _a.copy(a.side).lerp(b.side, k); _b.copy(a.up).lerp(b.up, k);
    return to.copy(a.p).lerp(b.p, k).addScaledVector(_a, cos(ang) * (mix(a.a, b.a, k) + h)).addScaledVector(_b, sin(ang) * (mix(a.b, b.b, k) + h));
  }
  // the head's frame: f ahead, u up, r aside of its base (the back of its skull)
  hp(f, u, r, to) { return to.copy(_base).addScaledVector(_hF, f).addScaledVector(_hU, u).addScaledVector(_hR, r); }
  // the lower jaw's frame: f ahead of its hinge, u up
  jp(f, u, r, to) { return to.copy(_hinge).addScaledVector(_jF, f).addScaledVector(_jU, u).addScaledVector(_hR, r); }

  // Draw `this.pose` and `this.feet`, dt later than the last one. Everything below only reads them.
  // what of it is solid (elite-solid.js): its shell in three rows, its neck and head, its legs and its tail, all but the thin end
  solid(S) {
    const to = (p, r) => { this.world(p, _p); S.at(_p.x, _p.y, _p.z, r); }, on = (x, y, z, r) => to(this.local(x, y, z, _F, _c), r);
    on(0, 0.025, -0.115, 0.07); on(0, 0.03, 0.115, 0.07); for (const x of [0.075, -0.075]) { S.cut(); on(x, 0.02, -0.085, 0.07); on(x, 0.02, 0.085, 0.07); }
    const N = this.neck.P, T = this.tail.P; S.cut(); to(N[0], 0.034); to(N[NN - 1], 0.034); S.at(this.headAt.x, this.headAt.y, this.headAt.z, 0.034); S.at(this.snout.x, this.snout.y, this.snout.z, 0.018);
    S.cut(); to(T[0], 0.026); to(T[NT >> 1], 0.015);
  }
  update(dt) {
    this.t += dt;
    const o = this.pose, t = this.t, U = this.uniforms;
    if (dt > 0 || this.past[this.head].t < t) { if (t - this.past[this.head].t > 0.008) this.head = (this.head + 1) % HIST; const p = this.past[this.head]; p.t = t; for (let q = 0; q < CH.length; q++) p[CH[q]] = o[CH[q]]; }
    U.uSick.value = this.sick; U.uLine.value = this.line; U.uHope.value = this.hope; U.uRage.value = this.rage; U.uMossLeft.value = this.moss; U.uWet.value = this.wet;
    U.uLure.value.copy(this.lureSick).lerp(this.lureWell, 1 - clamp(this.sick * (this.line < 0 ? 1 : smooth(0.95, 0.75, this.line))));
    const X = this.home.x + o.x, Z = this.home.z + o.z, Ld = this.land;
    this.g0 = Ld.at(X, Z) - this.home.y; this.gx = (Ld.at(X + 0.1, Z) - Ld.at(X - 0.1, Z)) / 0.2; this.gz = (Ld.at(X, Z + 0.1) - Ld.at(X, Z - 0.1)) / 0.2;
    { const steep = Math.hypot(this.gx, this.gz); if (steep > 0.5) { this.gx *= 0.5 / steep; this.gz *= 0.5 / steep; } }   // (it leans with the ground, never up on end beside a drop)
    const shake = o.shake * 0.04 * sin(t * 47), shk = { ...o };
    shk.roll = o.roll + shake; shk.pitch = o.pitch + shake * 0.5;
    const A = frame(shk, _F), breath = 1 + 0.012 * sin(t * 1.6), sq = 1 - o.squash * 0.25;
    // the shell and the bog on it: turned and moved with it
    this.lay4(U.uBody.value, A.R, A.U, A.F, A.at); U.uSquash.value = sq; U.uShed.value = o.shed;
    const gob = smooth(0, 0.12, o.gob) * smooth(1, 0.94, o.gob), gobAt = (o.gob - 0.6) / 0.4; U.uGob.value.set(0.5 * gob * smooth(0.72, 0.5, o.gob), SHELL.L * (o.gob / 0.3 - 1) * 0.9);
    // the neck: out from under the front of its shell, low and thick and wrinkled; lagging what the body did a little
    const o2 = this.ago(0.05, this.o2), out = o.neck, long = 0.025 + 0.15 * out;
    this.local(0, 0.03, SHELL.L * 0.78, A, _base);
    _hF.copy(A.F).applyAxisAngle(A.U, o2.hyaw * 0.6); _hF.multiplyScalar(cos(o.nlift)).addScaledVector(A.U, sin(o.nlift)).normalize();
    const jaw = o.jaw * 0.95, nod = o2.hp + o.nlift + jaw * 0.3;                // it throws its head back a little to gape
    const nF = _x.copy(_hF);                                           // (which way its neck goes)
    // the head's frame, at the neck's end
    _hF.copy(A.F).applyAxisAngle(A.U, o2.hyaw); _hR.copy(A.R).applyAxisAngle(A.U, o2.hyaw);
    _hF.multiplyScalar(cos(nod)).addScaledVector(A.U, sin(nod)).normalize(); _hU.crossVectors(_hF, _hR).normalize().negate();
    _hR.multiplyScalar(cos(o2.htilt)).addScaledVector(_hU, sin(o2.htilt)); _hU.crossVectors(_hR, _hF).normalize();
    if (_hU.dot(A.U) < 0) _hU.negate();
    // it carries its chin and the hook of its beak clear of the ground, unless its jaws are buried in it (`buried`)
    { let low = 0; const ex = _base.x + nF.x * long, ey = _base.y + nF.y * long, ez = _base.z + nF.z * long;
      if (!this.buried) for (const [f, u, down] of CHIN) { const c = down ? cos(jaw) : 1, s = down ? sin(jaw) : 0, F = f * c + u * s, Q = u * c - f * s - (down ? 0.0165 : 0), x = ex + _hF.x * F + _hU.x * Q, z = ez + _hF.z * F + _hU.z * Q; low = max(low, this.ground(x, z) - this.plane(x, z) + 0.004 - (ey + _hF.y * F + _hU.y * Q)); }
      this.lift = dt > 0 ? this.lift + (min(low, 0.09) - this.lift) * min(1, dt * 14) : min(low, 0.09); }
    { const P = this.neck.P;
      for (let i = 0; i < NN; i++) { const u = i / (NN - 1); P[i].copy(_base).addScaledVector(nF, long * u).addScaledVector(A.U, 0.012 * sin(PI * u) * (1 - out) - 0.006 * u); P[i].y += this.lift * u * u; }
      _base.copy(P[NN - 1]);
      this.lay(this.neck, A.R, (u) => { const w = (0.033 - 0.004 * sin(PI * u) + 0.0022 * sin(u * 44) * (1.2 - out)) * breath * (1 + 0.6 * gob * Math.exp(-(((u - gobAt) / 0.2) ** 2))); _ra = w * 1.2; _rb = w * 0.92; });
      // rows of soft points down it, pointing back
      for (let i = 0; i < 22; i++) { const F = this.folds[i], u = 0.14 + 0.8 * hash(i * 3.3), w = hash(i * 5.7 + 2), l = 0.006 + 0.007 * hash(i + 40); this.on(this.neck, u, w, -0.001, F.P[0]); this.on(this.neck, u - 0.03, w, l * 0.45, F.P[1]); this.on(this.neck, u - 0.07, w, l * 0.8, F.P[2]); this.on(this.neck, u - 0.12, w, l, F.P[3]); this.lay(F, A.R, (e) => { _ra = _rb = 0.0032 * (1 - e) + 0.0003; }); }
    }
    this.bone(BONES.head, _hR, _hU, _hF, _base); U.uLid.value = clamp(o.eye);
    // the lower jaw hinges open at the back of the mouth; on its floor the tongue and the lure
    this.hp(0.018, -0.0165, 0, _hinge); _jF.copy(_hF).multiplyScalar(cos(-jaw)).addScaledVector(_hU, sin(-jaw)); _jU.crossVectors(_hR, _jF).normalize(); if (_jU.dot(_hU) < 0) _jU.negate();
    this.bone(BONES.jaw, _hR, _jU, _jF, _hinge);
    for (let i = 0; i < 7; i++) { const u = i / 6; this.jp(0.012 + 0.05 * u, 0.0005 + 0.002 * sin(PI * u), 0, this.tongue.P[i]); }
    this.lay(this.tongue, _hR, (u) => { const w = 0.014 * sin(PI * clamp(0.1 + 0.9 * u)) + 0.002; _ra = w; _rb = 0.0035; });
    for (let q = 0; q < 2; q++) {
      const s = q ? 1 : -1, P = this.lures[q].P, wig = o.lure;
      for (let i = 0; i < 7; i++) { const u = i / 6, wav = wig * sin(t * 9 + u * 5 + q * 1.7) * 0.006 * u; this.jp(0.045 + 0.018 * u, 0.004 + 0.008 * sin(PI * u * 0.8) * (0.4 + wig), s * (0.002 + 0.004 * u) + wav, P[i]); }
      this.lay(this.lures[q], _hR, (u) => { _ra = _rb = 0.0028 * (1 - 0.5 * u) + 0.0008; });
    }
    this.world(this.hp(0.05, 0.0, 0, _p), this.headAt); this.world(this.hp(0.10, -0.012, 0, _p), this.snout);
    this.world(this.jp(0.06, 0.012, 0, _p), this.lureAt); this.world(_p.copy(this.hp(0.07, -0.012, 0, _e)).lerp(this.jp(0.07, 0, 0, _c), 0.5), this.mouth);
    // legs: thick, scaled and bowed out from under the rim; each foot stays where it was put; flat out when it lies as a mound
    for (let i = 0; i < 4; i++) {
      const [s0, side] = HIPS[i], Fo = this.feet[i];
      const H = this.local(side * SHELL.W * 0.7, 0.012, s0 * SHELL.L * 0.8, A, _c);
      const foot = _e.set(Fo.x, Fo.up + this.ground(Fo.x, Fo.z) - this.plane(Fo.x, Fo.z) + 0.004, Fo.z);
      if (o.splay > 0) { this.local(side * (SHELL.W + 0.035), -0.01, s0 * SHELL.L * 0.95, A, _p); _p.y = max(_p.y, this.ground(_p.x, _p.z) - this.plane(_p.x, _p.z) + 0.006); foot.lerp(_p, clamp(o.splay)); }
      const l1 = LEG.upper, l2 = LEG.lower; _d.subVectors(foot, H); const D = min(_d.length(), (l1 + l2) * 0.995); _d.normalize();
      const a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), hgt = sqrt(max(0, l1 * l1 - a * a));
      _n.copy(A.R).multiplyScalar(side).addScaledVector(A.U, 0.7); _n.addScaledVector(_d, -_n.dot(_d)).normalize();
      const knee = _s.copy(H).addScaledVector(_d, a).addScaledVector(_n, hgt), end = _b.copy(H).addScaledVector(_d, D);
      // its three bones: down to the knee, down to the ankle, and the foot flat on the ground, dropping its toes as it lifts
      _z.subVectors(knee, H).normalize(); _y.copy(_n).addScaledVector(_z, -_n.dot(_z)).normalize(); _x.crossVectors(_y, _z);
      this.bone(BONES.leg(i), _x, _y, _z, H);
      _z.subVectors(end, knee).normalize(); _y.crossVectors(_z, _x).normalize();
      this.bone(BONES.leg(i) + 1, _x, _y, _z, _p.copy(knee).addScaledVector(_z, -LEG.upper));
      const Y = o.yaw + side * 0.22 + (i < 2 ? 0 : side * 0.75), dip = 0.9 * clamp(Fo.up / 0.02);
      _z.set(sin(Y) * cos(dip), -sin(dip), cos(Y) * cos(dip)); _x.set(cos(Y), 0, -sin(Y)); _y.crossVectors(_z, _x);
      this.bone(BONES.leg(i) + 2, _x, _y, _z, end);
    }
    // the tail: long, heavy at the root, three rows of saw teeth along its top; it drags behind
    { const P = this.tail.P, tl = 0.2;
      this.local(0, 0.02, -SHELL.L * 0.9, A, P[0]);
      for (let k = 1; k < NT; k++) {
        const u = k / (NT - 1), q = this.ago(0.05 + 0.35 * u, this.q), Q = frame(q, _Q);
        const sw = q.ty * (0.4 + 0.9 * u) + 0.12 * sin(t * 0.9 - u * 3) * u, lf = q.tl * u - 0.35;
        _e.copy(Q.F).negate().applyAxisAngle(Q.U, sw); _e.multiplyScalar(cos(lf)).addScaledVector(Q.U, sin(lf)).normalize();
        P[k].copy(P[k - 1]).addScaledVector(_e, tl / (NT - 1));
        const floor0 = this.ground(P[k].x, P[k].z) - this.plane(P[k].x, P[k].z) + 0.006 * (1 - u) + 0.003; if (P[k].y < floor0) P[k].y = floor0;
      }
      this.lay(this.tail, _a.copy(A.R).negate(), (u) => { const w = 0.026 * pow(1 - u, 1.1) + 0.0025; _ra = w * 1.05; _rb = w * 0.85; });
      for (let i = 0; i < SPIKES; i++) for (let r = 0; r < 3; r++) {
        const S = this.spikes[i * 3 + r], s = 0.06 + 0.88 * i / SPIKES, w = 0.25 + (r - 1) * 0.11, big = (r === 1 ? 0.011 : 0.006) * (1 - 0.6 * s);
        this.on(this.tail, s, w, -0.001, S.P[0]); this.on(this.tail, s - 0.03, w, big * 0.5, S.P[1]); this.on(this.tail, s - 0.06, w, big, S.P[2]);
        this.lay(S, A.R, (u) => { _ra = _rb = (r === 1 ? 0.004 : 0.0028) * (1 - u) * (1 - 0.5 * s) + 0.0003; });
      }
    }
    this.lightsOn(o, A, t);
    this.world(this.local(0, 0.03, SHELL.L * 0.6, A, _p), this.chest); this.world(this.local(0, shellTop(0, 0) + 0.02, 0, A, _p), this.backAt);
    for (const m of [this.limbs, this.skin, this.shell, this.mantle]) this.world(A.at, m.geometry.boundingSphere.center);
    this.skin.geometry.attributes.position.needsUpdate = this.skin.geometry.attributes.normal.needsUpdate = true;
    this.world(A.at, this.lights.boundingSphere.center); this.lights.boundingSphere.radius = this.motes.some((m) => m.on) ? 1.2 : 0.5;
  }
  // ---- the lure's glow, motes
  put(i, p, sx, sy, sz, color) { _m.makeScale(sx, sy, sz).setPosition(p); this.lights.setMatrixAt(i, _m); this.lights.setColorAt(i, color); }
  lightsOn(o, A, t) {
    const C = this.colors, L = this.lights;
    const glow = (0.35 + 0.65 * o.lure) * (0.7 + 0.3 * sin(t * 5)) * (o.jaw > 0.1 ? 1 : 0.25);
    _col.copy(this.uniforms.uLure.value).multiplyScalar(1.2 + 1.6 * glow); this.put(0, this.lureAt, 0.004 * glow, 0.004 * glow, 0.004 * glow, _col);
    for (let i = 0; i < MOTES; i++) { const m = this.motes[i], r = m.on ? 0.0028 * m.k : 0; _e.set(m.x, m.y, m.z); this.put(1 + i, _e, r, r, r, _col.copy(m.well ? this.lureWell : C.mote).multiplyScalar(2)); }
    L.instanceMatrix.needsUpdate = true; L.instanceColor.needsUpdate = true;
  }
}
