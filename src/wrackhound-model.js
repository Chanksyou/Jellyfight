// The Wrackhound's body: the Paleshore's strandwolf (its fight is src/wrackhound.js, its numbers content/elites.kdl).
//
// A brown hyena about 48 cm nose to rump: high shoulders, a back that slopes to low hips, striped legs, long ears, a jaw made for bone, and a pale mane with
// salt dried on the ends of it in beads. It is sculpted and combed once, outside the game (tools/wrackhound/bake.py -> assets/wrackhound.bin.gz), and bent
// here by 28 bones in the vertex shader, so nothing but those is worked out or sent again in play. Two draws, and two more for each reflection of it:
//   skin     hide, face, mouth, teeth, eyes, claws, one mesh. Its short fur is painted a pixel at a time, along the way each spot of the coat is combed
//   coat     the long fur: locks, each a strip of five triangles that turns its flat to the eye, hung on the skin's bones; and the salt beads
//   shade    the dark under it on the ground
//   glass    itself upside down in the wet floor (shore-mirror.js): its own under its feet (`own`), and up to three that have run off by themselves (`ghosts`)
//   pack     whole rows of them come up out of the floor, on their hind legs (`pack`): the lightest skin, every one bent by the same bones, in one draw
// Nothing is allocated per frame. `pose` (REST) is what it is doing at one moment; `feet` are where its four feet are put (by its fight), unless it gallops
// (`run`): then its legs are taken from `gait`. Its head reads the pose of a moment ago from `past`; its ears and tail are loose on springs (`flop`), dragged by
// whatever carries them, so they trail, swing on and settle by themselves.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { LOOK } from './look.js';
import { hills, hostile } from './vfx.js';
import { LIKENESS, LIKENESS_FRAGMENT, LIKENESS_VERTEX } from './shore-mirror.js';
import { MARK, markUniforms } from './shore-mark.js';

const { sin, cos, exp, sqrt, abs, min, max, floor, hypot, atan, atan2, acos, PI, pow } = Math, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, wrap = (a) => atan2(sin(a), cos(a));
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

// One moment of it. Lengths in metres from its spot, angles in radians.
export const REST = {
  x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0,                        // the trunk: where (y: above or below its standing height), which way, nose up, on its side
  bend: 0, arch: 0, sway: 0, puff: 0,                                 // its spine: bent aside (+ toward its left), rounded up (- stretched hollow), its hips rolled under it (its chest the other way); its ribs filled
  neck: 0, nyaw: 0, hyaw: 0, hp: 0, htilt: 0,                         // the neck lifted over its low-slung carriage; neck and head turned; the head nodding (+ up), cocked
  jaw: 0.05, ears: 0, flick: 0, eye: 1, snarl: 0, mane: 0.3,          // mouth open; ears pricked (0) to flat back (1), one of them flicked (+ left, - right); eyes open; its lip up off its teeth, its muzzle in folds; the mane lying (0) to bristling (1)
  whip: 0, wave: 0,                                                   // one hard throw of its coat, and how far down it that has got: at its nose (0), its shoulders (0.3), its hips (0.65), the tip of its tail (1)
  shake: 0, splay: 0, lie: 0, paddle: 0, squash: 0,                   // shaking its coat out like a wet dog; legs slid out flat from under it; lying down, paws before it; its legs scrabbling as it is down; squashed (- stretched)
  ty: 0, tl: 0, run: 0, gait: 0,                                      // the tail swung aside, lifted; how much its legs gallop, and where in the stride they are
};
const CH = Object.keys(REST), HIST = 48;
export const STANCE = [[0.031, 0.098], [-0.031, 0.098], [0.030, -0.142], [-0.030, -0.142]];   // its feet, standing: left fore, right fore, left hind, right hind [aside, ahead]
export const STAND_H = 0.185, LONG = 0.48;                            // how high the middle of its trunk is; nose to rump
export const STRIDE = 0.86;                                           // m it covers in one whole stride of its gallop (`gait` goes up by 1)
const SIDE = [1, -1, 1, -1], GHOSTS = 3, PACK = 40, FEW = 0.30;                  // FEW: how many of its locks a reflection has
const CELLS = [[0.008, 40], [0.007], [0.014]], CLOSE = LOOK.num('wrackhound-close', 0.8), GONE = LOOK.num('wrackhound-glass-gone', 5);   // m: how coarse its skins are, close by only under hair over 16 mm, then all of it; from how near the eye its coat is whole; from how far off its reflection has faded out
// its gallop: when in the stride each foot comes down, how long it is down, how far ahead and behind it reaches, how high it swings
const HOOF = { at: [0.46, 0.60, 0, 0.12], down: 0.30, front: [0.125, 0.125, 0.165, 0.165], back: [-0.125, -0.125, -0.10, -0.10], high: [0.075, 0.075, 0.05, 0.05] };

// ------------------------------------------------------------------ the baked body
let baked = null, asked = null;
export function loadWrackhound() { return asked ||= fetchBody().then((b) => (baked = b)); }
async function fetchBody() {
  const res = await fetch('assets/wrackhound.bin.gz'); if (!res.ok) throw new Error('assets/wrackhound.bin.gz: ' + res.status);
  let bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());   // (a host that didn't unpack it)
  const long = new DataView(bytes.buffer).getUint32(0, true), about = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + long))), kinds = { int16: Int16Array, uint16: Uint16Array, int8: Int8Array, uint8: Uint8Array }, B = { ...about }; let o = 4 + long;
  for (const [name, type, n] of about.parts) { const K = kinds[type]; B[name] = new K(bytes.buffer, o, n); o += Math.ceil(n * K.BYTES_PER_ELEMENT / 4) * 4; }
  B.pivot = about.bones.map((b) => b.slice(1, 4)); B.end = about.bones.map((b) => b.slice(4, 7)); B.at = Object.fromEntries(about.bones.map((b, i) => [b[0], i]));
  return { ...B, skin: skinOf(B), coat: coatOf(B) };
}
// Lighter skins: every point in one cell of a grid (m), of one part and on one bone (with `under`: only where hair at least that long hides it), drawn as the one of them nearest their middle. Only which points
// the triangles join is new, set after the whole skin's own in one index.
function lighter(B, cell, under = 0) {
  const cells = new Map(), n = B.kind.length, of = new Array(n), P = (i, c) => B.pos[i * 3 + c] * B.scale;
  for (let i = 0; i < n; i++) { let b = 0; for (let c = 1; c < 4; c++) if (B.weight[i * 4 + c] > B.weight[i * 4 + b]) b = c; const key = [0, 1, 2].map((c) => floor(P(i, c) / cell)).join() + '|' + B.kind[i] + '|' + B.bone[i * 4 + b] + (B.long[i] < under ? '|' + i : ''); let q = cells.get(key); if (!q) cells.set(key, q = { at: [0, 0, 0], n: 0, one: -1, far: 9 }); for (let c = 0; c < 3; c++) q.at[c] += P(i, c); q.n++; of[i] = q; }
  for (let i = 0; i < n; i++) { const q = of[i], d = hypot(P(i, 0) - q.at[0] / q.n, P(i, 1) - q.at[1] / q.n, P(i, 2) - q.at[2] / q.n); if (d < q.far) { q.far = d; q.one = i; } }
  const ix = []; for (let t = 0; t < B.index.length; t += 3) { const a = of[B.index[t]].one, b = of[B.index[t + 1]].one, c = of[B.index[t + 2]].one; if (a !== b && b !== c && a !== c) ix.push(a, b, c); }
  return ix;
}
// how much a point of its skin goes up with its lip as it snarls: along the edge of the upper lip, less toward the bridge of its nose, none at the tip or on its teeth
function lip(B, i) {
  if (B.kind[i] !== 0 && B.kind[i] !== 2) return 0; let head = 0; for (let c = 0; c < 4; c++) if (B.bone[i * 4 + c] === B.at.head) head += B.weight[i * 4 + c] / 255;
  const y = B.pos[i * 3 + 1] * B.scale, z = B.pos[i * 3 + 2] * B.scale; return head * smooth(0.040, 0, y - 0.147 - (0.3 - z) * 0.2) * smooth(0.205, 0.245, z) * smooth(0.306, 0.285, z);
}
const attr = (a, n, norm = false) => new THREE.BufferAttribute(a, n, norm);
function skinOf(B) {
  const n = B.kind.length, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), col = new Uint8Array(n * 4), own = new Uint8Array(n * 4), nor = new Int8Array(n * 4), comb = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { pos[i * 3 + c] = B.pos[i * 3 + c] * B.scale; col[i * 4 + c] = B.col[i * 3 + c]; nor[i * 4 + c] = B.nor[i * 3 + c]; comb[i * 4 + c] = B.comb[i * 3 + c]; } own[i * 4] = B.kind[i]; own[i * 4 + 1] = B.long[i]; own[i * 4 + 2] = B.mane[i]; own[i * 4 + 3] = 255 * lip(B, i); }
  g.setAttribute('position', attr(pos, 3)); g.setAttribute('normal', attr(nor, 4, true)); g.setAttribute('aComb', attr(comb, 4, true)); g.setAttribute('aCol', attr(col, 4, true)); g.setAttribute('aOwn', attr(own, 4));
  g.setAttribute('aBone', attr(B.bone, 4)); g.setAttribute('aWeight', attr(B.weight, 4, true)); const parts = CELLS.map((c) => lighter(B, ...c)), ix = new B.index.constructor(parts.reduce((k, p) => k + p.length, 0)); let o = 0;
  g.userData.cuts = parts.map((p) => { const cut = [o, p.length]; ix.set(p, o); o += p.length; return cut; }); g.setIndex(attr(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.6);
  return g;
}
// a lock: two points across at three heights and one at the tip. aLock: how far along it, which side, half its width there (cm), its shade; a bead: a cube of salt, its eight corners round a point of it
const GEM = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]), FACES = [[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]];
function coatOf(B) {
  const L = B.lockAt.length, D = B.bead.length, n = L * 7 + D * 8, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), dir = new Int8Array(n * 4), nor = new Int8Array(n * 4), lock = new Float32Array(n * 4), col = new Uint8Array(n * 4), own = new Uint8Array(n * 4), bone = new Uint8Array(n * 4), weight = new Uint8Array(n * 4), root = new Float32Array(n * 3), ix = new Uint32Array(L * 15 + D * 36), S = B.scale;
  const P = (l, k, c) => B.lock[l * 12 + k * 3 + c] * S, d = [0, 0, 0];
  const put = (o, l, k, side, wide, gem) => {
    const a = max(0, k - 1), b = min(3, k + 1), q = B.lockAt[l]; for (let c = 0; c < 3; c++) d[c] = P(l, b, c) - P(l, a, c); const len = hypot(...d) || 1;
    for (let c = 0; c < 3; c++) { pos[o * 3 + c] = P(l, k, c); root[o * 3 + c] = gem ? gem[c] : P(l, 0, c); dir[o * 4 + c] = d[c] / len * 127; nor[o * 4 + c] = B.nor[q * 3 + c]; col[o * 4 + c] = B.col[q * 3 + c]; }
    lock[o * 4] = k / 3; lock[o * 4 + 1] = side; lock[o * 4 + 2] = wide; lock[o * 4 + 3] = B.lockShade[l] / 255; own[o * 4] = gem ? 9 : 0; own[o * 4 + 1] = B.long[q]; own[o * 4 + 2] = B.mane[q];
    for (let c = 0; c < 4; c++) { bone[o * 4 + c] = B.bone[q * 4 + c]; weight[o * 4 + c] = B.weight[q * 4 + c]; }
  };
  let o = 0, t = D * 36;                                                  // (in the index the beads come before the locks, so a part of each can be left out: `coatCut`)
  for (let l = 0; l < L; l++) {
    const w = B.lockWide[l] / 2550 * 0.1; for (let k = 0; k < 3; k++) for (const s of [-1, 1]) put(o + k * 2 + (s > 0 ? 1 : 0), l, k, s, w * [1, 1.05, 0.62][k]); put(o + 6, l, 3, 0, 0);
    for (const i of [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]) ix[t++] = o + i; o += 7;
  }
  const R = turn(); t = 0;
  for (let b = 0; b < D; b++) {                                           // most hang at the ends of the locks, some further up; turned every way, few of them big
    const big = 0.0010 + 0.0017 * ((b * 0.618) % 1) ** 2, at = b % 3 ? 3 : 2; onto(I3, b * 2.4, b * 1.7, b * 0.9, R);
    for (let k = 0; k < 8; k++) put(o + k, B.bead[b], at, 0, 0, spin(R, ...GEM[k].map((v) => v * big), [0, 0, 0], [0, 0, 0])); for (const f of FACES) for (const i of f) ix[t++] = o + i; o += 8;
  }
  g.setAttribute('position', attr(pos, 3)); g.setAttribute('normal', attr(nor, 4, true)); g.setAttribute('aComb', attr(dir, 4, true)); g.setAttribute('aCol', attr(col, 4, true)); g.setAttribute('aOwn', attr(own, 4)); g.setAttribute('aLock', attr(lock, 4)); g.setAttribute('aRoot', attr(root, 3));
  g.setAttribute('aBone', attr(bone, 4)); g.setAttribute('aWeight', attr(weight, 4, true)); g.setIndex(attr(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.6); g.userData.locks = L; g.userData.beads = D;
  return g;
}

// ------------------------------------------------------------------ shaders
const BONES = 28;
const HEAD = (mirror) => `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aComb, aCol, aOwn, aBone, aWeight; uniform vec4 uBones[${BONES * 3}]; uniform float uGround, uMane, uSnarl, uSink, uWide; uniform vec3 uSwing;
varying vec3 vN, vV, vL, vRest, vComb, vCol; varying vec4 vOwn; flat varying float vKind; varying float vHaze;
${mirror ? LIKENESS_VERTEX : ''}
void bones(out vec4 a, out vec4 b, out vec4 c) {
  a = b = c = vec4(0.0);
  for (int i = 0; i < 4; i++) { int k = int(aBone[i] + 0.5) * 3; float w = aWeight[i]; a += uBones[k] * w; b += uBones[k + 1] * w; c += uBones[k + 2] * w; }
}
vec3 lightAt(vec3 at, vec3 n) {
  vec4 w = texture2D(uWeave, onMap(at.xz)), g = texture2D(uGlowMap, onMap(at.xz));
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) + uMoon * max(0.0, (dot(n, uMoonDir) + 0.35) / 1.35);
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - at; float d2 = dot(j, j);
  L += uJellyColor * uJellyLight * 1.5 / (d2 + 0.006) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d2 + 1e-6), n)));
  return L + (g.rgb * 1.6 + uPulse * w.r * 1.2) * exp(-max(0.0, at.y - uGround) * 7.0);
}`;
const PLACE = (mirror) => (mirror ? `
  gl_Position = vec4(0.0); 
  #include <logdepthbuf_vertex>
  likeness(vec3(at.x, uGround + (at.y - uGround) * uSink, at.z), uGround + 0.004); vV = cameraPosition - vGlass; vHaze = hazeAt(length(vV));` : `
  vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>`);
const SKINV = (mirror) => `${HEAD(mirror)}
void main() {
  vec4 a, b, c; bones(a, b, c); float lip = aOwn.w / 255.0 * uSnarl; vec4 p = vec4(position + vec3(sign(position.x) * 0.0015, 0.0085, -0.002) * lip, 1.0);
  vec3 at = vec3(dot(a, p), dot(b, p), dot(c, p)), n = normalize(vec3(dot(a.xyz, normal), dot(b.xyz, normal), dot(c.xyz, normal)));
  vec3 m = aComb.xyz; vComb = aOwn.x > 4.5 && aOwn.x < 5.5 ? m : vec3(dot(a.xyz, m), dot(b.xyz, m), dot(c.xyz, m));
  vRest = position; vCol = aCol.rgb * aCol.rgb; vOwn = vec4(aOwn.x, aOwn.y / 255.0, aOwn.z / 255.0, lip); vKind = aOwn.x; vN = n; vV = cameraPosition - at; vL = lightAt(at, n) * 0.62;
  ${PLACE(mirror)}
}`;
const COATV = (mirror) => `${HEAD(mirror)}
attribute vec4 aLock; attribute vec3 aRoot; varying vec4 vLock;
void main() {
  vec4 a, b, c; bones(a, b, c); float t = aLock.x, bead = step(8.5, aOwn.x), mane = aOwn.z / 255.0, len = aOwn.y / 255.0 * 0.1;
  vec3 rest = position + normal * (uMane - 0.3) * mane * len * t * (0.75 - 0.3 * t) + aComb.xyz * (uMane - 0.3) * mane * len * 0.12 * t;
  vec4 p = vec4(rest, 1.0);
  vec3 at = vec3(dot(a, p), dot(b, p), dot(c, p)), n = normalize(vec3(dot(a.xyz, normal), dot(b.xyz, normal), dot(c.xyz, normal))), d = normalize(vec3(dot(a.xyz, aComb.xyz), dot(b.xyz, aComb.xyz), dot(c.xyz, aComb.xyz)));
  float own = fract(aLock.w * 41.7 + dot(aLock.ww, vec2(3.1, 7.7)));
  at += (uSwing * (0.7 + 0.6 * own) + 0.0035 * vec3(sin(uT * 1.7 + position.z * 14.0 + own * 2.0), 0.0, cos(uT * 1.3 + position.y * 17.0))) * t * t * min(1.0, len * 26.0);
  at.y = max(at.y, uGround + 0.002);
  vec3 eye = normalize(cameraPosition - at)${mirror ? ' * vec3(1.0, -1.0, 1.0)' : ''}, s = cross(d, eye); float sl = length(s); s = sl > 0.05 ? s / sl : normalize(cross(d, n));
  at += bead > 0.5 ? vec3(dot(a.xyz, aRoot), dot(b.xyz, aRoot), dot(c.xyz, aRoot)) : s * aLock.y * aLock.z * uWide;
  vRest = bead > 0.5 ? position : aRoot + (position - aRoot) * 0.35; vComb = d; vCol = aCol.rgb * aCol.rgb; vOwn = vec4(aOwn.x, len * 10.0, mane, 0.0); vKind = aOwn.x; vLock = vec4(t, aLock.y, aLock.w, own);
  vN = normalize(n + s * aLock.y * 0.45 + d * 0.25 * t); vV = cameraPosition - at; vL = lightAt(at, normalize(n + d * 0.2)) * 0.62;
  ${PLACE(mirror)}
}`;
const FHEAD = (mirror) => `${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uRot, uGhost, uIris, uSaltBead; uniform float uSick, uLine, uHope, uFlash, uRage, uRimK, uLid, uSnarl, uGone, uWell, uLift;
varying vec3 vN, vV, vL, vRest, vComb, vCol; varying vec4 vOwn; flat varying float vKind; varying float vHaze;
${mirror ? LIKENESS_FRAGMENT : ''}
${MARK}
float along() { return clamp((vRest.z + 0.2) / 0.5, 0.0, 1.0); }          // 0 at its rump, 1 at its nose: the way it heals, as uLine climbs
float sickHere() { return uSick * smoothstep(uLine - 0.1, uLine + 0.02, along()); }
float edgeOf() { return uSick * smoothstep(0.08, 0.0, abs(along() - uLine)) * step(0.01, uLine); }
// the shore's mark (shore-mark.js), asked once a strand in the fur; angry it burns harder
vec3 markOn(vec3 p, float s, float rim, float keep) {
  vec2 m = markAt(p, 1.6) * keep * s; float throb = 0.85 + 0.15 * sin(uT * 2.7 + p.z * 22.0);
  return (mix(uMarkEdge * 0.5, uMark, smoothstep(0.1, 0.5, m.x)) * m.x * throb * (1.0 + 0.5 * uRage) + uMarkEdge * 0.1 * m.y) * uMarkK.x + uMarkEdge * rim * s * uRimK;
}
// (it takes the place of the fur's own colour, so it stays deep pink on the pale mane)
vec3 burn(vec3 col, vec3 mark) { return col * (1.0 - 0.88 * smoothstep(0.0, 0.45, max(mark.r, mark.b))) + mark; }
`;
const TAIL = (mirror) => (mirror ? `
  float lum = dot(col, vec3(0.3, 0.5, 0.2)); col = mix(col * 0.42, uGhost * (0.04 + 0.85 * min(lum, 0.8) + 0.9 * rim * rim) + vec3(0.5, 0.35, 0.3) * uGone * smoothstep(0.55, 1.1, lum), uGone);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), seen);
` : `
  col += uFlash * vec3(1.0);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
`) + `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const START = (mirror) => `
void main() {
  #include <logdepthbuf_fragment>
  ${mirror ? 'float m = mirrored(), seen = mix(m * 0.85, max(m, 0.72 * smoothstep(0.02, 0.14, m)), uGone) * uLift; if (seen < 0.02) discard;' : ''}
  vec3 n = normalize(vN), v = normalize(vV)${mirror ? ' * vec3(1.0, -1.0, 1.0)' : ''}; float s = sickHere(), rim = smoothstep(0.55, 1.0, 1.0 - abs(dot(n, v)));`;
const DIM = 'vec3 well = vCol * mix(1.0, uWell, (1.0 - s) * (1.0 - vOwn.z));';
const SKINF = (mirror) => `${FHEAD(mirror)}
${START(mirror)}
  float kind = vKind; vec3 col;
  if (kind > 4.5 && kind < 5.5) {
    // the eye: an amber ring lit from behind, a round pupil, the brow cutting down across it
    float r = length(vComb.xy), a = atan(vComb.y, vComb.x), ray = 0.75 + 0.25 * sin(a * 17.0 + 3.0 * sin(a * 5.0)), iris = smoothstep(0.84, 0.74, r), pupil = smoothstep(0.36, 0.29, r);
    vec3 glow = uIris * (0.5 + 0.8 * smoothstep(0.78, 0.36, r)) * ray * mix(0.45 + 0.5 * dot(vL, vec3(0.33)), 1.5 + 0.6 * uRage, s);
    col = mix(vec3(0.022, 0.016, 0.014), glow, iris) * (1.0 - pupil); float lid = mix(-0.75, 0.50, uLid) - 0.12 * uSnarl + (0.48 + 0.3 * uSnarl) * vComb.x;     // (lower toward the nose: it scowls)
    if (vComb.y > lid || vComb.y < -0.86) col = vec3(0.028, 0.018, 0.015) * vL * 2.0; else { col *= 0.4 + 0.6 * smoothstep(0.0, 0.35, lid - vComb.y); col += 0.8 * smoothstep(0.13, 0.07, length(vComb.xy - vec2(0.22, 0.30))); }
  } else {
    // its short fur: strokes of fine noise dragged along the way it is combed, on whichever plane the skin faces there; they lean the light and shade it
    vec3 r = abs(normalize(cross(dFdx(vRest), dFdy(vRest)))); vec2 q = r.x > max(r.y, r.z) ? vRest.zy : r.y > r.z ? vRest.xz : vRest.xy, way = r.x > max(r.y, r.z) ? vComb.zy : r.y > r.z ? vComb.xz : vComb.xy;
    vec3 m = vComb; float furry = kind > 5.5 ? 0.55 : step(kind, 0.5), tone = 0.0, w0 = texture2D(uNoise, q * 5.0).g - 0.5; vec2 go = way * 0.0011 + vec2(-way.y, way.x) * w0 * 0.0011;
    for (int i = 0; i < 4; i++) tone += texture2D(uNoise, (q - go * float(i)) * 10.5).b * 0.25;
    float stroke = smoothstep(0.32, 0.68, tone), patchy = texture2D(uNoise, q * 3.1 + 0.2).g;
    float face = smoothstep(0.17, 0.22, vRest.z), high = furry * tone * 0.0011 + (1.0 - furry) * texture2D(uNoise, q * 13.0).b * (kind < 1.5 ? 0.0009 : 0.0004);
    high += vOwn.w * furry * 0.0016 * sin(vRest.z * 620.0 + vRest.y * 380.0);                                                    // (the folds of a snarl, up its muzzle)
    vec3 dpx = dFdx(-vV), dpy = dFdy(-vV), r1 = cross(dpy, n), r2 = cross(n, dpx); float det = dot(dpx, r1);
    vec3 bent = normalize(abs(det) * n - sign(det) * (dFdx(high) * r1 + dFdy(high) * r2) + 1e-9 * n);
    vec3 light = max(vL + uMoon * (dot(bent, uMoonDir) - dot(n, uMoonDir)) * 0.55, vL * 0.3);
    ${DIM}
    vec3 base = mix(well, well * mix(0.45, 1.65, stroke) * (0.7 + 0.6 * patchy), furry); base *= mix(1.0, 0.42, furry * smoothstep(0.06, 0.3, vOwn.y));   // (dark down between the locks)
    if (kind > 2.5 && kind < 3.5) base *= mix(1.0, 0.45, smoothstep(0.45, 0.75, patchy));                                      // teeth, stained
    col = base * light * 2.0;
    vec3 h = normalize(v + uMoonDir); float wet = kind > 0.5 && kind < 2.5 ? 1.0 : kind > 2.5 && kind < 4.5 ? 0.6 : 0.0;
    col += (uMoon * pow(max(0.0, dot(bent, h)), 40.0) * 0.7 + uSky * pow(1.0 - abs(dot(bent, v)), 3.0) * 0.25) * wet * (kind > 1.5 && kind < 2.5 ? 0.35 : 1.0);
    if (wet < 0.1) col += (0.05 + well) * uSky * rim * 0.35 * (0.4 + 0.9 * stroke);                                             // the sky along the fur's edge
    col = burn(col, markOn(vRest, s, rim * furry * mix(1.0, 0.45, face), furry * mix(1.0, 0.45, face)) * (0.45 + 0.75 * mix(1.0, stroke, furry)));
    if (kind > 1.5 && kind < 2.5) col += uRot * s * 0.10 * uRage;
  }
  col += edgeOf() * (uPulse + 0.25) * 0.8;
${TAIL(mirror)}`;
const COATF = (mirror) => `${FHEAD(mirror)}
varying vec4 vLock;
${START(mirror)}
  vec3 col, h = normalize(v + uMoonDir);
  if (vOwn.x > 8.5) {                                                    // a bead of salt: flat faces, one of them always catching something
    vec3 f = normalize(cross(dFdx(vV), dFdy(vV))); if (dot(f, v) < 0.0) f = -f;
    float shine = pow(max(0.0, dot(f, h)), 18.0), sky = pow(1.0 - max(0.0, dot(f, v)), 2.0);
    col = uSaltBead * (vL * (0.5 + 0.7 * max(0.0, f.y * 0.5 + 0.5)) + uSky * sky * 0.5 + uMoon * shine * 2.2) + uRot * s * 0.10;
  } else {
    float t = vLock.x, side = vLock.y, strand = smoothstep(0.30, 0.70, texture2D(uNoise, vec2(side * 0.055 + vLock.w * 7.0, t * 0.07 + vLock.z * 3.0)).b), mane = vOwn.z;
    ${DIM}
    vec3 hair = well * mix(1.0, 0.62, mane) * (0.5 + vLock.z) * mix(0.5, 1.4, strand) * mix(0.28, 1.2, smoothstep(0.0, 0.7, t));                                   // darker at the root, each lock its own shade
    hair *= mix(vec3(1.0), vec3(0.80, 0.74, 0.70), mane * smoothstep(0.35, 0.0, t));
    vec3 T = normalize(vComb + n * 0.25 * (strand - 0.5)); float th = dot(T, h), gleam = pow(max(0.0, sqrt(max(0.0, 1.0 - th * th))), 60.0) * max(0.0, dot(n, uMoonDir) * 0.6 + 0.4);
    col = hair * vL * 2.0 + uMoon * gleam * (0.05 + hair) * 0.55 * strand + (0.04 + hair) * uSky * rim * t * 0.5;
    col = burn(col, markOn(vRest, s, rim * smoothstep(0.1, 0.8, t) * mix(1.0, 0.32, mane), mix(1.0, 0.6, mane * smoothstep(0.1, 0.6, t))) * (0.35 + 0.95 * strand));
  }
  col += edgeOf() * (uPulse + 0.25) * 0.8;
${TAIL(mirror)}`;
// The pack: its reflection stood up out of the floor. One skin bent once, drawn wherever `aAt` says (from where it was bent to where this one is, and how far it is out of the
// floor), larger than life and hung with its own colour: lit from its edges, eyes and teeth white hot, running to wet strings of light at its feet
const PACKV = `${HEAD(false)}
attribute vec4 aAt; uniform vec3 uFrom, uBig; varying vec3 vUp;
void main() {
  vec4 a, b, c; bones(a, b, c); float lip = aOwn.w / 255.0 * uSnarl; vec4 p = vec4(position + vec3(sign(position.x) * 0.0015, 0.0085, -0.002) * lip, 1.0);
  vec3 at = vec3(dot(a, p), dot(b, p), dot(c, p)), n = normalize(vec3(dot(a.xyz, normal), dot(b.xyz, normal), dot(c.xyz, normal)));
  at = uFrom + (at - uFrom) * uBig; float sunk = (1.0 - aAt.w) * 0.35; vUp = vec3(at.y - uFrom.y - sunk, aAt.w, dot(aAt.xz, vec2(3.1, 7.7))); at += aAt.xyz - vec3(0.0, sunk, 0.0); vL = lightAt(at, n) * 0.62;
  vRest = position; vCol = aCol.rgb * aCol.rgb; vComb = aOwn.x > 4.5 && aOwn.x < 5.5 ? aComb.xyz : vec3(0.0); vOwn = vec4(0.0); vKind = aOwn.x; vN = n; vV = cameraPosition - at;
  vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`, PACKF = `${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uGhost, uPackK; varying vec3 vN, vV, vL, vRest, vComb, vCol, vUp; varying vec4 vOwn; flat varying float vKind; varying float vHaze;
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(vV); float rim = smoothstep(0.35, 1.0, 1.0 - abs(dot(n, v))), up = clamp(vUp.x / 0.5, 0.0, 1.0);
  float run = texture2D(uNoise, vec2(vRest.x * 3.0 + vRest.z * 2.0 + vUp.z, vRest.y * 1.2 + uT * 0.55)).g, fur = texture2D(uNoise, vRest.zy * vec2(3.0, 9.0) + vRest.x * 4.0).b;      // (water, running down it)
  float lum = dot(vCol * vL, vec3(0.6, 1.0, 0.4)), hot = vKind > 4.5 && vKind < 5.5 ? step(length(vComb.xy), 0.85) : vKind > 2.5 && vKind < 3.5 ? 0.6 : 0.0;
  vec3 col = uGhost * (uPackK.x + 0.6 * lum + 0.35 * fur + uPackK.y * rim * rim) + vec3(0.6, 0.45, 0.4) * smoothstep(0.62, 0.8, run) * rim + hot * vec3(1.6, 1.25, 1.0);
  float seen = vUp.y * mix(smoothstep(0.35, 0.6, run + up), 1.0, smoothstep(0.02, 0.3, up)) * mix(uPackK.z, 1.0, max(rim, hot)); if (seen < 0.02 || vUp.x < 0.0) discard;
  gl_FragColor = vec4(mix(col, uHaze, vHaze), seen);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// what it keeps the light from under it: its trunk, soft, and each foot, close
const SHADEV = `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uLand; varying vec2 vAt; varying float vHaze;
void main() { vAt = position.xz; vec3 at = vec3(position.x, texture2D(uLand, onMap(position.xz)).r + 0.0022, position.z); vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
const SHADEF = `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec4 uFeet[4]; uniform vec4 uTrunk; uniform float uShadeK; varying vec2 vAt; varying float vHaze;
void main() {
  #include <logdepthbuf_fragment>
  float k = 0.0; for (int i = 0; i < 4; i++) { float d = distance(vAt, uFeet[i].xy); k = max(k, uFeet[i].z * smoothstep(0.034, 0.006, d)); }
  vec2 q = vAt - uTrunk.xy, f = vec2(sin(uTrunk.z), cos(uTrunk.z)); q = vec2(dot(q, vec2(f.y, -f.x)) / 0.085, dot(q, f) / 0.21);
  k = 1.0 - (1.0 - k) * (1.0 - uTrunk.w * smoothstep(1.0, 0.15, length(q)));
  gl_FragColor = vec4(0.012, 0.015, 0.028, k * uShadeK * (1.0 - vHaze));
}`;

// ------------------------------------------------------------------ bending it: a bone is a turn (nine numbers, by rows) about its own joint, and where that joint is
const turn = () => new Float64Array(9), I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mul = (A, B, to) => { const [a, b, c, d, e, f, g, h, i] = A, [j, k, l, m, n, o, p, q, r] = B; to[0] = a * j + b * m + c * p; to[1] = a * k + b * n + c * q; to[2] = a * l + b * o + c * r; to[3] = d * j + e * m + f * p; to[4] = d * k + e * n + f * q; to[5] = d * l + e * o + f * r; to[6] = g * j + h * m + i * p; to[7] = g * k + h * n + i * q; to[8] = g * l + h * o + i * r; return to; };
const _t = turn();
const yawed = (a, to) => { const c = cos(a), s = sin(a); to[0] = c; to[1] = 0; to[2] = s; to[3] = 0; to[4] = 1; to[5] = 0; to[6] = -s; to[7] = 0; to[8] = c; return to; };
const lifted = (a, to) => { const c = cos(a), s = sin(a); to[0] = 1; to[1] = 0; to[2] = 0; to[3] = 0; to[4] = c; to[5] = s; to[6] = 0; to[7] = -s; to[8] = c; return to; };   // + nose up
const rolled = (a, to) => { const c = cos(a), s = sin(a); to[0] = c; to[1] = -s; to[2] = 0; to[3] = s; to[4] = c; to[5] = 0; to[6] = 0; to[7] = 0; to[8] = 1; return to; };
const _r = turn(), _r2 = turn(), _y = turn(), _p = turn();
// `from` turned further by yaw, pitch, roll in its own frame
const onto = (from, y, p, r, to) => { mul(yawed(y, _y), lifted(p, _p), _t); mul(_t, rolled(r, _r), _r2); return mul(from, _r2, to); };
const vec = () => new Float64Array(3);
const spin = (A, x, y, z, at, to) => { const a = A[0] * x + A[1] * y + A[2] * z + at[0], b = A[3] * x + A[4] * y + A[5] * z + at[1], c = A[6] * x + A[7] * y + A[8] * z + at[2]; to[0] = a; to[1] = b; to[2] = c; return to; };
// three axes: z along d, x as near `side` as it goes
const frame = (dx, dy, dz, sx, sy, sz, to) => { let l = hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; let k = sx * dx + sy * dy + sz * dz; sx -= dx * k; sy -= dy * k; sz -= dz * k; l = hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l; to[0] = sx; to[3] = sy; to[6] = sz; to[2] = dx; to[5] = dy; to[8] = dz; to[1] = dy * sz - dz * sy; to[4] = dz * sx - dx * sz; to[7] = dx * sy - dy * sx; return to; };
const flip = (A) => { const T = turn(); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) T[i * 3 + j] = A[j * 3 + i]; return T; };
const _f = turn(), _v = vec(), _w = vec(), _k = vec(), _s = vec(), _q = vec(), _m = new THREE.Vector3();
const TAIL_UP = [0.75, 0.42, 0.22];                                    // how much of its lift each part of its tail does

export class WrackhoundModel {
  constructor(world, home) {
    if (!baked) throw new Error('loadWrackhound() first');
    this.home = home.clone(); this.land = world.land; this.t = 0; this.B = baked;
    this.pose = { ...REST }; this.past = Array.from({ length: HIST }, () => ({ t: -1, ...REST })); this.head = 0; this.o2 = { ...REST }; this.o3 = { ...REST }; this.loose = Array.from({ length: 9 }, () => ({ at: 0, v: 0 }));
    this.feet = STANCE.map(([x, z]) => ({ x, z, up: 0 }));
    this.ghosts = Array.from({ length: GHOSTS }, () => ({ on: false, x: 0, z: 0, yaw: 0, gait: 0, k: 1 }));   // its reflections run loose: in the world's own metres from `home`, like the pose
    this.sick = 1; this.line = -1; this.hope = 0; this.rage = 0; this.own = 1;
    const c = (n, d) => ({ value: lit(n, d) }), v = (n) => ({ value: n }), U0 = world.uniforms;
    this.rows = () => Array.from({ length: BONES * 3 }, () => new THREE.Vector4());
    const U = this.uniforms = { ...U0, uBones: v(this.rows()), uGround: v(home.y), uSick: v(1), uLine: v(-1), uHope: v(0), uFlash: v(0), uRage: v(0), uLid: v(1), uMane: v(0.3), uSnarl: v(0), uSwing: v(new THREE.Vector3()), uSink: v(1), uWide: v(1), uGone: v(0), uLift: v(1),
      uRot: U0.uCorrupt, uRimK: v(LOOK.num('wrackhound-rim', 1.2)), ...markUniforms(U0), uWell: v(LOOK.num('wrackhound-well', 1.35)),
      uIris: c('wrackhound-eye', '#ffb02e'), uSaltBead: c('wrackhound-bead', '#dfe9f4'), uGhost: v(hostile('wrackhound').clone().convertSRGBToLinear()) };
    this.holder = new THREE.Group(); this.holder.name = 'wrackhound';
    const mat = (vs, fs, uniforms, more = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide, ...more });
    const add = (g, m, name, order = 0) => { const o = new THREE.Mesh(g, m); o.name = 'wrackhound ' + name; o.renderOrder = order; o.userData.noCollide = o.userData.noCameraFade = true; o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.boundingSphere = new THREE.Sphere(home.clone(), 0.6); this.holder.add(o); return o; };   // (its points are the world's, so where it is comes from `update`)
    this.skin = add(baked.skin, mat(SKINV(false), SKINF(false), U), 'skin'); this.coat = add(baked.coat, mat(COATV(false), COATF(false), U), 'coat');
    // How much of it is drawn, asked as each is drawn: whole near the eye, then a lighter skin and ever fewer, wider locks and beads, so nothing is seen to change.
    // A reflection has the lighter skin, fewer locks and no beads.
    const off = (o, camera) => camera.position.distanceTo(o.boundingSphere.center);
    const skinCut = (o, glass) => { o.onBeforeRender = (_r, _s, camera, g) => { const d = off(o, camera) / CLOSE; g.setDrawRange(...g.userData.cuts[d > 3 ? 2 : glass || d > 1.6 ? 1 : 0]); }; };
    const coatCut = (o, wide, glass) => { o.onBeforeRender = (_r, _s, camera, g) => {
      const d = max(1, off(o, camera) / CLOSE), k = max(0.12, d ** -1.2), { locks, beads } = g.userData, b = glass ? 0 : floor(beads * max(0, 1.3 * d ** -1.5 - 0.3)) * 36;
      wide.value = min(2.4, k ** -0.55) * (glass ? 1.45 : 1); g.setDrawRange(beads * 36 - b, b + floor(locks * k * (glass ? FEW : 1)) * 15);
    }; };
    skinCut(this.skin, false); coatCut(this.coat, U.uWide, false);
    const { renderOrder, ...clear } = LIKENESS;
    this.glass = [0, 1, 2, 3].map((i) => { const G = { ...U, uWide: v(1.45), uGone: v(i ? 1 : 0), uLift: v(1), uSink: v(i ? LOOK.num('wrackhound-ghost-deep', 0.8) : 1), uGround: v(home.y), uMane: v(0.3), uSwing: v(new THREE.Vector3()) }; if (i) G.uBones = v(this.rows()); else { G.uMane = U.uMane; G.uSwing = U.uSwing; }   // (0: its own, bent as it is)
      const S = { U: G, skin: add(baked.skin, mat(SKINV(true), SKINF(true), G, { ...clear, side: THREE.BackSide }), 'glass skin ' + i, renderOrder), coat: add(baked.coat, mat(COATV(true), COATF(true), G, clear), 'glass coat ' + i, renderOrder) }; skinCut(S.skin, true); coatCut(S.coat, G.uWide, true); return S; });
    { const g = new THREE.InstancedBufferGeometry(), { attributes, index, userData } = baked.skin; for (const n in attributes) g.setAttribute(n, attributes[n]); g.setIndex(index); g.setDrawRange(...userData.cuts[2]);
      const at = new THREE.InstancedBufferAttribute(new Float32Array(PACK * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAt', at); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(home.clone(), 3);
      const M = { ...U, uBones: v(this.rows()), uFrom: v(new THREE.Vector3()), uBig: v(new THREE.Vector3(...LOOK.nums('wrackhound-pack-size', [1.05, 1.2, 1.05]))), uPackK: v(new THREE.Vector3(...LOOK.nums('wrackhound-pack-glow', [0.12, 1.5, 0.7]))), uSnarl: v(1), uGround: v(home.y) };
      const mesh = add(g, mat(PACKV, PACKF, M, { transparent: true, side: THREE.FrontSide }), 'pack', 4); mesh.boundingSphere = g.boundingSphere; mesh.visible = false;
      this.pack = { n: 0, x: 0, z: 0, yaw: 0, beat: 0, mesh, M, put: (x, z, k) => { if (this.pack.n < PACK) at.setXYZW(this.pack.n++, x, this.ground(x, z), z, k); } }; }   // (`n` of them, each at (x, z) from its home, k of the way out of the floor; all in one stride, `beat`)
    // (its own reflection fades out with how far off it is, and past that it isn't drawn; its loose ones are an attack, and stay)
    for (const o of [this.skin, this.glass[0].skin]) { const cut = o.onBeforeRender; o.onBeforeRender = (...a) => { const d = off(o, a[2]); this.distant = d > GONE; this.glass[0].U.uLift.value = clamp(this.own) * clamp(GONE - d); cut(...a); }; }
    { const g = new THREE.BufferGeometry(), S = 12, P = [], ix = []; for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) { P.push(i / S - 0.5, 0, j / S - 0.5); if (i < S && j < S) { const k = j * (S + 1) + i; ix.push(k, k + S + 1, k + 1, k + 1, k + S + 1, k + S + 2); } } this.sheet = P; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix); g.boundingSphere = baked.coat.boundingSphere;
      const F = this.shadeU = { uFeet: v(Array.from({ length: 4 }, () => new THREE.Vector4())), uTrunk: v(new THREE.Vector4()), uShadeK: v(LOOK.num('wrackhound-shade', 0.55)), uLand: { value: hills.map } }; this.shade = add(g, mat(SHADEV, SHADEF, { ...U0, ...F }, { transparent: true, depthWrite: false }), 'shade', -2); }
    const at = baked.at, P = baked.pivot; this.J = P.map(() => ({ R: turn(), at: vec() }));   // each bone as it stands now
    // a leg's own bones as they were baked: how long, and each one's axes turned back
    this.legs = [0, 1, 2, 3].map((i) => { const b = 9 + i * 4, A = P[b], E = P[b + 1], W = P[b + 2], N = P[b + 3], len = (p, q) => hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), back = (p, q) => flip(frame(q[0] - p[0], q[1] - p[1], q[2] - p[2], 1, 0, 0, turn()));
      return { b, l1: len(A, E), l2: len(E, W), l3: len(W, N), r1: back(A, E), r2: back(E, W), r3: back(W, N), lean: [(W[0] - N[0]) / len(W, N), (W[1] - N[1]) / len(W, N), (W[2] - N[2]) / len(W, N)], ankle: [N[0] - STANCE[i][0], N[1], N[2] - STANCE[i][1]], fore: i < 2, side: SIDE[i] }; });
    this.at = at; this.Rt = turn(); this.C = vec(); this.sway = new THREE.Vector3(); this.swayV = new THREE.Vector3(); this.was = new THREE.Vector3(); this.goes = new THREE.Vector3(); this.ghost = { ...REST };
    this.headAt = new THREE.Vector3(); this.mouth = new THREE.Vector3(); this.chest = new THREE.Vector3(); this.backAt = new THREE.Vector3(); this.muzzleDir = new THREE.Vector3();   // where those are in the world (its fight aims with them), and which way its muzzle points
    this.reset();
  }
  dispose() { this.holder.removeFromParent(); for (const m of this.holder.children) m.material.dispose(); this.shade.geometry.dispose(); const g = this.pack.mesh.geometry; for (const n in g.attributes) if (n !== 'aAt') g.deleteAttribute(n); g.setIndex(null); g.dispose(); }   // (the baked shapes are kept: another run draws them again)
  reset() { for (const p of this.past) { Object.assign(p, this.pose); p.t = this.t - 1; } for (const g of this.ghosts) g.on = false; this.pack.n = 0; this.own = 1; this.sway.set(0, 0, 0); this.swayV.set(0, 0, 0); this.goes.set(0, 0, 0); this.was.set(NaN, 0, 0); this.update(0); this.held = undefined; }
  // the ground's height at (x, z) from its spot
  ground(x, z) { return this.land.at(this.home.x + x, this.home.z + z); }
  // what it was doing `lag` seconds ago
  ago(lag, to) {
    const want = this.t - lag; let i = this.head, a = this.past[i], b = a;
    for (let n = 1; n < HIST && a.t > want; n++) { b = a; i = (i + HIST - 1) % HIST; a = this.past[i]; if (a.t > b.t) { a = b; break; } }
    const k = b.t > a.t ? clamp((want - a.t) / (b.t - a.t)) : 0;
    for (let q = 0; q < CH.length; q++) { const c = CH[q]; to[c] = a[c] + (b[c] - a[c]) * k; }
    return to;
  }

  // its ears (each back; both aside) and its tail (each part aside; up): every one a spring toward where it holds it, left behind by the turn and the lurch of what it grows from
  flop(o, dt) {
    const L = this.loose, head = this.J[this.at.head], hips = this.J[this.at.pelvis], up = head.R[5], side = head.R[3], tip = hips.R[5], y = hips.at[1], run = clamp(o.run); if (this.held === undefined || !(dt > 0)) { this.held = { up, side, yaw: o.yaw - o.bend * 0.5, tip, y }; if (!(dt > 0)) for (const s of L) s.v = 0; }
    const H = this.held, yaw = o.yaw - o.bend * 0.5, turn = clamp(wrap(yaw - H.yaw), -0.5, 0.5), nod = clamp(up - H.up, -0.3, 0.3), rock = clamp(side - H.side, -0.3, 0.3), dip = clamp(tip - H.tip + (y - H.y) * 5, -0.3, 0.3), t = this.t; Object.assign(H, { up, side, yaw, tip, y });
    const n = max(1, Math.ceil(dt / 0.008)), e = dt / n, go = (s, want, hz, damp, moved) => { s.at += moved; const w = TAU * hz; for (let k = 0; k < n; k++) { s.v += (w * w * (want - s.at) - 2 * damp * w * s.v) * e; s.at += s.v * e; } };
    const ears = clamp(o.ears + run * 0.75) * 0.95; go(L[0], ears, 4.6, 0.38, nod * 0.9); go(L[1], ears, 4.1, 0.36, nod * 0.9); go(L[2], 0, 4.3, 0.3, -rock * 0.7);
    for (let i = 0; i < 3; i++) { const k = 1 + i * 0.35, hz = 2.6 - i * 0.45; go(L[3 + i], o.ty * 0.55 * k + 0.06 * sin(t * 1.3 - i * 0.8), hz, 0.32, turn * [0.55, 0.3, 0.15][i]); go(L[6 + i], (o.tl + run * 0.75) * TAIL_UP[i], hz + 0.4, 0.34, -dip * [0.6, 0.4, 0.3][i]); L[3 + i].at = clamp(L[3 + i].at, -1.1, 1.1); L[6 + i].at = clamp(L[6 + i].at, -0.5, 1.2); }
  }

  // ---- one bone: turned `R` about its joint, which is now where its parent's turn puts it
  hang(i, parent) { const P = this.B.pivot, J = this.J[i], Q = this.J[parent], a = P[i], b = P[parent]; spin(Q.R, a[0] - b[0], a[1] - b[1], a[2] - b[2], Q.at, J.at); return J; }
  // Everything about how it stands: from a pose `o` (and what it did a moment ago, `o2`, and longer, `o3`), its feet, and how its ears and tail hang (`loose`), to its bones, into `rows`
  solve(o, o2, o3, feet, rows, t, loose = null) {
    const { at, J, B } = this, H = this.home, run = clamp(o.run), g = o.gait - floor(o.gait), G = (a) => cos(TAU * (g - a));
    // the ground under it: it leans with it, never far
    const sy = sin(o.yaw), cy = cos(o.yaw), y0 = this.ground(o.x + sy * 0.09, o.z + cy * 0.09), y1 = this.ground(o.x - sy * 0.12, o.z - cy * 0.12), s0 = this.ground(o.x + cy * 0.05, o.z - sy * 0.05), s1 = this.ground(o.x - cy * 0.05, o.z + sy * 0.05);
    const floorY = (y0 * 0.12 + y1 * 0.09) / 0.21, slope = clamp(atan((y0 - y1) / 0.21), -0.5, 0.5), lean = clamp(atan((s0 - s1) / 0.1), -0.3, 0.3);
    const sp = clamp(o.splay), li = clamp(o.lie), sq = o.squash, arch = o.arch + run * 0.52 * G(0.95), pitch = o.pitch + run * 0.15 * G(0.24), y = o.y + run * (0.020 * G(0.95) - 0.012) - sp * 0.112 - li * 0.104 - sq * 0.012 + o.puff * 0.0016;
    const at_ = (lag) => o.whip * exp(-(((lag / 3.8 - o.wave) / 0.3) ** 2)), wob = (lag, k, throwing = k) => (lag < 0.8 ? o : lag < 2 ? o2 : o3).shake * k * sin(t * 31 - lag) + 1.6 * throwing * at_(lag) * sin(t * 27 - lag), snake = (lag) => 0.5 * at_(lag) * cos(t * 27 - lag);   // the shake runs down it from its head to its hips: it starts there, and is gone from there, first. A throw is one place in it, going down it
    const C = this.C; C[0] = H.x + o.x; C[1] = floorY + STAND_H + y; C[2] = H.z + o.z;
    mul(yawed(o.yaw, _y), lifted(pitch + slope, _p), _t); mul(_t, rolled(o.roll + lean * (1 - 0.4 * sp), _r), this.Rt);
    // the spine: the loin in the middle, the hips and the chest each turned off it
    const loin = J[at.loin], hips = J[at.pelvis], chest = J[at.chest], P = B.pivot;
    onto(this.Rt, 0, 0, wob(1.5, 0.36), loin.R); spin(loin.R, P[at.loin][0], P[at.loin][1] - STAND_H, P[at.loin][2], C, loin.at);
    onto(loin.R, -o.bend * 0.5 + snake(2.3), arch * 0.62, o.sway + wob(2.3, 0.40), this.hang(at.pelvis, at.loin).R);
    onto(loin.R, o.bend * 0.5 + snake(0.9), -arch * 0.45, -o.sway * 0.6 + wob(0.9, 0.40), this.hang(at.chest, at.loin).R);
    // neck and head: they give way to the spine's rise and fall, so the head goes level while it runs
    const level = arch * 0.40 - (pitch + slope) * 0.55, nk = o2.neck, bob = run * 0.10 * G(0.40);
    onto(chest.R, o2.nyaw * 0.45, nk * 0.40 + level * 0.4 + run * 0.10, wob(0.5, 0.25), this.hang(at.neck, at.chest).R);
    onto(J[at.neck].R, o2.nyaw * 0.55 + o2.hyaw * 0.25, nk * 0.45 + level * 0.3 + bob, wob(0.2, 0.35), this.hang(at.nape, at.neck).R);
    onto(J[at.nape].R, o2.hyaw * 0.75 + snake(0), o2.hp - nk * 0.55 + level * 0.3 + run * 0.12 - bob * 0.8 + max(0, o.jaw) * 0.10, o2.htilt + wob(0, 0.75, 0.3), this.hang(at.head, at.nape).R);
    onto(J[at.head].R, 0, B.mouth - 0.045 - clamp(o.jaw) * 0.80, 0, this.hang(at.jaw, at.head).R);
    for (let q = 0; q < 2; q++) { const s = q ? -1 : 1, f = clamp(o.flick * s), back = loose ? loose[q].at : clamp(o.ears + run * 0.75) * 0.95; onto(J[at.head].R, -s * back * 0.35 - s * f * 0.5 + wob(2.6 + s, 0.6), back + o.shake * 0.25 + f * 0.25, -s * back * 0.10 + (loose ? loose[2].at : 0) + wob(2.2, 1.0), this.hang(q ? at.earR : at.earL, at.head).R); }
    // the tail: hung from its hips, dragging behind what they do
    for (let i = 0, up = at.pelvis; i < 3; i++) { const b = at.tail0 + i, side = loose ? loose[3 + i].at : 0, lift = loose ? loose[6 + i].at : 0.75 * TAIL_UP[i]; onto(J[up].R, -side + snake(3 + i * 0.4) * 1.6, -lift + (i ? 0 : -0.62 * arch * 0.4), wob(3 + i * 0.6, 0.45), this.hang(b, up).R); up = b; }
    // the legs
    for (let i = 0; i < 4; i++) this.leg(i, o, feet[i], run, g, sp, li, t);
    // into the shader: a point p goes to R (p - joint) + where the joint is now; squashed or stretched as it lands
    const wide = 1 + sq * 0.07, tall = 1 - sq * 0.14;
    for (let b = 0; b < BONES; b++) { const { R, at: q } = J[b], p = P[b], body = b < 4, X = body ? wide * (b === at.loin || b === at.chest ? 1 + 0.045 * o.puff : 1) : 1, Y = body ? tall : 1; for (let r = 0; r < 3; r++) { const a = R[r * 3] * X, c = R[r * 3 + 1] * Y, d = R[r * 3 + 2]; rows[b * 3 + r].set(a, c, d, q[r] - a * p[0] - c * p[1] - d * p[2]); } }
    return floorY;
  }
  // a leg from its shoulder or hip to a foot on the ground: the shank stands off the paw, and what is above it bends to reach (elbows back, knees ahead)
  leg(i, o, foot, run, g, sp, li, t) {
    const L = this.legs[i], { J, B, home: H } = this, up = J[L.b], low = J[L.b + 1], shank = J[L.b + 2], paw = J[L.b + 3], body = J[L.fore ? this.at.chest : this.at.pelvis], yaw = o.yaw + o.bend * (L.fore ? 0.5 : -0.5), sy = sin(yaw), cy = cos(yaw), S = STANCE[i];   // (its forelegs go the way its chest does, its hind legs its hips)
    let x = foot.x, z = foot.z, h = foot.up, swing = clamp(foot.up / 0.045), ahead = (x - o.x) * sy + (z - o.z) * cy - S[1];
    if (run > 0) {
      const u0 = g - HOOF.at[i], u = u0 - floor(u0), D = HOOF.down, on = u < D, k = on ? u / D : (u - D) / (1 - D), q = on ? k : k * k * (3 - 2 * k), a = on ? mix(HOOF.front[i], HOOF.back[i], q) : mix(HOOF.back[i], HOOF.front[i], q), r = on ? 0 : HOOF.high[i] * pow(sin(PI * k), 0.8);
      const gx = o.x + cy * S[0] * 0.75 + sy * (S[1] + a), gz = o.z - sy * S[0] * 0.75 + cy * (S[1] + a); x = mix(x, gx, run); z = mix(z, gz, run); h = mix(h, r, run); ahead = mix(ahead, a, run); swing = mix(swing, on ? 0 : sin(PI * k), run);
    }
    const kick = o.paddle * clamp(sp + li), beat = t * 17 + i * 2.3, kx = L.side * 0.016 * kick * cos(beat), kz = 0.05 * kick * sin(beat); h += kick * 0.022 * max(0, cos(beat));
    if (sp > 0) { const wx = L.side * (L.fore ? 0.165 : 0.15) + kx, wz = (L.fore ? 0.15 : -0.20) + kz; x = mix(x, o.x + cy * wx + sy * wz, sp); z = mix(z, o.z - sy * wx + cy * wz, sp); }
    if (li > 0) { const wx = L.side * (L.fore ? 0.036 : 0.062) + kx, wz = (L.fore ? 0.215 : -0.075) + kz; x = mix(x, o.x + cy * wx + sy * wz, li); z = mix(z, o.z - sy * wx + cy * wz, li); ahead *= 1 - li; }
    const gy = this.ground(x, z) + h, turned = yaw + L.side * (0.10 + 0.75 * sp);
    // the paw: flat on the ground, its toes hanging as it swings; its heel up as it is left behind
    const toe = -1.0 * swing * (L.fore ? 1 : 0.8) - clamp((-ahead - 0.03) / 0.09) * 0.75 * (1 - swing) + clamp((ahead - 0.05) / 0.08) * 0.25 * swing;
    mul(yawed(turned, _y), lifted(toe, _p), paw.R);
    const heel = clamp(-toe) * 0.022 * (1 - swing); spin(paw.R, L.ankle[0], 0, L.ankle[2], [0, 0, 0], _v);
    const ax = H.x + x + _v[0], ay = gy + L.ankle[1] + heel, az = H.z + z + _v[2];
    // the shoulder slides on the ribs with the foot, and drops as it is lifted: the other one stands up over the leg that bears its weight
    spin(body.R, B.pivot[L.b][0] - B.pivot[L.fore ? this.at.chest : this.at.pelvis][0], B.pivot[L.b][1] - B.pivot[L.fore ? this.at.chest : this.at.pelvis][1] - (L.fore ? 0.012 : 0.004) * swing * (1 - run), B.pivot[L.b][2] - B.pivot[L.fore ? this.at.chest : this.at.pelvis][2] + clamp(ahead, -0.12, 0.12) * (L.fore ? 0.16 : 0.08), body.at, up.at);
    // the shank: as it stands at rest, leaned the way the leg goes, folded under it as it swings
    const lean = (L.fore ? -1.15 : 0.35) * swing * (1 - 0.5 * clamp(ahead / 0.1)) - clamp(ahead, -0.14, 0.14) * (L.fore ? 2.6 : 1.7) + sp * (L.fore ? -0.9 : 0.55) + li * (L.fore ? 1.0 : 0.9); const lz = L.lean[2] * cos(lean) - L.lean[1] * sin(lean), ly = L.lean[2] * sin(lean) + L.lean[1] * cos(lean);
    const side = L.lean[0] + L.side * -0.75 * sp; let wx = ax + L.l3 * (cy * side + sy * lz), wy = ay + L.l3 * max(ly, 0.12), wz = az + L.l3 * (-sy * side + cy * lz);
    // two bones from the shoulder to the wrist
    let dx = wx - up.at[0], dy = wy - up.at[1], dz = wz - up.at[2]; const far = hypot(dx, dy, dz) || 1e-6, D = clamp(far, abs(L.l1 - L.l2) * 1.15 + 0.004, (L.l1 + L.l2) * 0.992); dx /= far; dy /= far; dz /= far;
    const a = (L.l1 * L.l1 - L.l2 * L.l2 + D * D) / (2 * D), hgt = sqrt(max(0, L.l1 * L.l1 - a * a)), f = L.fore ? -1 : 1;
    // which way it bends: elbows back, knees ahead, both a little out; right out to the side as its legs slide from under it
    let px = body.R[2] * f + body.R[0] * L.side * (0.22 + 1.3 * sp), py = body.R[5] * f + body.R[3] * L.side * (0.22 + 1.3 * sp) + 0.9 * sp, pz = body.R[8] * f + body.R[6] * L.side * (0.22 + 1.3 * sp); const k = px * dx + py * dy + pz * dz; px -= dx * k; py -= dy * k; pz -= dz * k; const pl = hypot(px, py, pz) || 1;
    low.at[0] = up.at[0] + dx * a + px / pl * hgt; low.at[1] = up.at[1] + dy * a + py / pl * hgt; low.at[2] = up.at[2] + dz * a + pz / pl * hgt;
    shank.at[0] = up.at[0] + dx * D; shank.at[1] = up.at[1] + dy * D; shank.at[2] = up.at[2] + dz * D;
    // a foot out of its reach comes with the leg
    let bx = ax - shank.at[0], by = ay - shank.at[1], bz = az - shank.at[2]; const bl = hypot(bx, by, bz) || 1; paw.at[0] = shank.at[0] + bx / bl * L.l3; paw.at[1] = max(shank.at[1] + by / bl * L.l3, this.ground(x, z) + 0.012); paw.at[2] = shank.at[2] + bz / bl * L.l3;
    const X = body.R[0], Y = body.R[3], Z = body.R[6];
    mul(frame(low.at[0] - up.at[0], low.at[1] - up.at[1], low.at[2] - up.at[2], X, Y, Z, _f), L.r1, up.R); mul(frame(shank.at[0] - low.at[0], shank.at[1] - low.at[1], shank.at[2] - low.at[2], X, Y, Z, _f), L.r2, low.R);
    mul(frame(paw.at[0] - shank.at[0], paw.at[1] - shank.at[1], paw.at[2] - shank.at[2], cos(turned), 0, -sin(turned), _f), L.r3, shank.R);
  }

  // what of it is solid (elite-solid.js): its trunk and head, its legs, and the low space between them, so there is no way under its belly. Its reflections are not
  solid(S) {
    const { J, at, B, legs } = this, on = (b, x, y, z, r) => { const p = B.pivot[b]; spin(J[b].R, x - p[0], y - p[1], z - p[2], J[b].at, _q); S.at(_q[0], _q[1], _q[2], r); }, bone = (b, r) => { const q = J[b].at; S.at(q[0], q[1], q[2], r); };
    on(at.pelvis, 0, 0.17, -0.12, 0.045); on(at.loin, 0, 0.17, -0.03, 0.05); on(at.chest, 0, 0.175, 0.075, 0.056); bone(at.nape, 0.036); S.at(this.headAt.x, this.headAt.y, this.headAt.z, 0.034); S.at(this.mouth.x, this.mouth.y, this.mouth.z, 0.018);
    for (const L of legs) { S.cut(); bone(L.b, 0.026); bone(L.b + 1, 0.017); bone(L.b + 2, 0.012); bone(L.b + 3, 0.013); }
    const f = J[legs[0].b + 1].at, g = J[legs[1].b + 1].at, h = J[legs[2].b + 1].at, k = J[legs[3].b + 1].at; S.cut(); S.at((f[0] + g[0]) / 2, (f[1] + g[1]) / 2, (f[2] + g[2]) / 2, 0.034); S.at((h[0] + k[0]) / 2, (h[1] + k[1]) / 2, (h[2] + k[2]) / 2, 0.034);
  }

  // Draw `this.pose`, `this.feet` and `this.ghosts`, dt later than the last one. Everything below only reads them.
  update(dt) {
    this.t += dt;
    const o = this.pose, t = this.t, U = this.uniforms, S = this.sway;
    if (dt > 0 || this.past[this.head].t < t) { if (t - this.past[this.head].t > 0.008) this.head = (this.head + 1) % HIST; const p = this.past[this.head]; p.t = t; for (let q = 0; q < CH.length; q++) p[CH[q]] = o[CH[q]]; }
    U.uSick.value = this.sick; U.uLine.value = this.line; U.uHope.value = this.hope; U.uRage.value = this.rage; U.uLid.value = clamp(o.eye, 0, 1.3); this.fling = o.whip * exp(-(((o.wave - 0.32) / 0.3) ** 2)); U.uMane.value = o.mane + 0.7 * this.fling; U.uSnarl.value = clamp(o.snarl);
    this.flop(o, dt);                                                  // (while the bones still stand as it last stood)
    // the loose ones first: they and it share the same bones to work with
    for (let i = 0; i < GHOSTS; i++) {
      const g = this.ghosts[i], M = this.glass[i + 1]; M.skin.visible = M.coat.visible = g.on && g.k > 0.01; if (!M.skin.visible) continue;
      const q = this.ghost; Object.assign(q, REST, { x: g.x, z: g.z, yaw: g.yaw, gait: g.gait, run: 1, jaw: 0.75, snarl: 1, mane: 0.7, neck: -0.05 });
      M.U.uGround.value = this.solve(q, q, q, this.feet, M.U.uBones.value, t); M.U.uLift.value = clamp(g.k); M.U.uMane.value = 0.5; M.U.uSwing.value.set(-sin(g.yaw), 0.2, -cos(g.yaw)).multiplyScalar(0.02);
    }
    { const K = this.pack, { mesh, M } = K; if ((mesh.visible = K.n > 0)) {   // up on its hind legs and leaping, one bound a beat
      const q = this.ghost, k = K.beat - floor(K.beat), hop = sin(PI * k), H = this.home, a = mesh.geometry.attributes.aAt; Object.assign(q, REST, { x: K.x, z: K.z, yaw: K.yaw, gait: K.beat + 0.3, run: 0.8, jaw: 0.95, snarl: 1, pitch: 0.42 + 0.2 * hop, y: 0.05 + 0.07 * hop, arch: -0.25 + 0.35 * k, neck: 0.1, hp: -0.55, ears: 0.3 });
      const g = M.uGround.value = this.solve(q, q, q, this.feet, M.uBones.value, t); M.uFrom.value.set(H.x + K.x, g, H.z + K.z);
      for (let i = 0; i < K.n; i++) a.setXYZ(i, a.getX(i) - K.x, a.getY(i) - g, a.getZ(i) - K.z); a.clearUpdateRanges(); a.addUpdateRange(0, K.n * 4); a.needsUpdate = true; mesh.geometry.instanceCount = K.n; K.n = 0;
    } }
    U.uGround.value = this.solve(o, this.ago(0.045, this.o2), this.ago(0.14, this.o3), this.feet, U.uBones.value, t, this.loose);
    const M = this.glass[0]; M.skin.visible = M.coat.visible = this.own > 0.01 && !this.distant; M.U.uGround.value = U.uGround.value;
    // the mane hangs back from how it moves, and swings on when it stops (a spring, taken in small steps so it is the same at any frame rate)
    const c = this.J[this.at.chest].at, W = this.was; if (!(abs(c[0] - W.x) + abs(c[1] - W.y) + abs(c[2] - W.z) < 0.4)) { W.set(...c); this.goes.set(0, 0, 0); }
    if (dt > 0) {
      const vx = (c[0] - W.x) / dt, vy = (c[1] - W.y) / dt, vz = (c[2] - W.z) / dt, V = this.swayV, n = max(1, Math.ceil(dt / 0.008)), e = dt / n; W.set(...c);
      for (let k = 0; k < n; k++) { const s = 1 - exp(-20 * e); this.goes.x += (vx - this.goes.x) * s; this.goes.y += (vy - this.goes.y) * s; this.goes.z += (vz - this.goes.z) * s; V.x += ((-this.goes.x * 0.022 - S.x) * 260 - V.x * 17) * e; V.y += ((-this.goes.y * 0.022 - S.y) * 260 - V.y * 17) * e; V.z += ((-this.goes.z * 0.022 - S.z) * 260 - V.z * 17) * e; S.addScaledVector(V, e); }
      S.clampLength(0, 0.04);
    }
    { const f = this.fling, k = o.shake * 0.034 + f * 0.062, a = sin(t * (f > 0.05 ? 27 : 31) - 1.4), R = this.Rt;   // (as a throw goes through its shoulders the whole mane flies, from one side to the other)
      U.uSwing.value.set(S.x + R[0] * k * a, S.y + abs(a) * k * 0.6, S.z + R[6] * k * a); }
    // where its parts are, for its fight
    const J = this.J, { at, B } = this, on = (b, x, y, z, to) => { spin(J[b].R, x - B.pivot[b][0], y - B.pivot[b][1], z - B.pivot[b][2], J[b].at, _q); return to.set(_q[0], _q[1], _q[2]); };
    on(at.head, 0, 0.205, 0.205, this.headAt); on(at.head, 0, 0.150, 0.290, this.mouth); on(at.jaw, 0, 0.125, 0.262, _m); this.mouth.lerp(_m, 0.5); on(at.chest, 0, 0.175, 0.075, this.chest); on(at.chest, 0, 0.262, 0.01, this.backAt); this.muzzleDir.subVectors(this.mouth, this.headAt).normalize();
    // and where each of them is, to be left out when it is out of the picture: a reflection as far under the ground as what it shows is above
    const put = (M, x, y, z) => { M.skin.boundingSphere.center.set(x, y, z); M.coat.boundingSphere.center.set(x, y, z); }, H = this.home, { x: cx, y: cy, z: cz } = this.chest, g0 = U.uGround.value; put(this, cx, cy, cz); put(M, cx, 2 * g0 - cy, cz); this.shade.boundingSphere.center.set(cx, g0, cz);
    for (let i = 0; i < GHOSTS; i++) { const g = this.ghosts[i], Q = this.glass[i + 1]; if (g.on) put(Q, H.x + g.x, Q.U.uGround.value - STAND_H, H.z + g.z); }
    // the dark under it
    const F = this.shadeU, sh = this.shade.geometry.attributes.position, A = sh.array, X = this.home.x + o.x, Z = this.home.z + o.z; for (let i = 0; i < A.length; i += 3) { A[i] = X + this.sheet[i] * 0.62; A[i + 2] = Z + this.sheet[i + 2] * 0.62; } sh.needsUpdate = true;
    const low = clamp(1.25 - (J[at.chest].at[1] - U.uGround.value) / 0.4); F.uTrunk.value.set(X, Z, o.yaw, 0.75 * low); for (let i = 0; i < 4; i++) { const p = J[12 + i * 4].at; F.uFeet.value[i].set(p[0] + sin(o.yaw) * 0.014, p[2] + cos(o.yaw) * 0.014, clamp(1 - (p[1] - U.uGround.value - 0.02) / 0.05), 0); }
  }
}
