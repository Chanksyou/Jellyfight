// The first soldier's body (the Farbell, farbell.js), what the wet sand shows of it, and the past selves it fights beside.
//
// `Soldier` is the same kind of jelly as the player's (character.js SPECIES.nettle, the same size), only older: a clear bell worn like sea glass over a lit one, nine long arms that it
// walks on and strikes with, a pearl for its left eye. The fight sets straight, and nothing eases:
//   at (Vector3: what its arms stand on, or how high they hang when it is in the air), face (rad, as rotation.y goes), air (bool: off the ground)
//   ribs 0..1     the hot orange in its ribs, from the bottom up: the Tell of everything it does
//   likeness      { size (1: as big as itself; 9: huge), show 0..1, lead (Vector2, m: how far ahead of it its reflection falls) }
// and what it sets that the body follows:
//   want { lean -1..1 (back..forward), low 0..1, spread 0..1 (its arms out behind it, wide), gather 0..1 (drawn in, about to go), look (Vector3; null: the jelly), lids 0..1, stun 0..1, pale 0..1, dim 0..1, big (1) }
//   lash(beat, k) each frame of a stroke, beat 0 left to right, 1 right to left, 2 both; k 0..1. The blow is at LASH_AT(k): how far round the arms have got
//   throwing(k)   each frame from the one a Shot leaves on; k 0..1
//   flash, wince(dir)   hurt; and `points` [{ p, r }], what hits it
// It is told nothing about walking: it steps by being moved, a foot that is down stays where it was put, and past a run it skims, its arms streaming behind; stopped hard, it catches
// itself on them and its bell swings on past. Springs are solved exactly and it is stepped at most 1/60 s at a time, so it moves alike at 24, 30 and 60 frames a second.
//
// `Selves` are up to 14 pale jellies in one draw, and one more for what the sand shows of them. With want.pale at 1 the Soldier is not drawn: it is one more of them, by the same sums, so
// nothing tells it from them but its likeness.
//
// A likeness is the thing itself, upside down under the floor, drawn right after the floor and only where the floor hides it. Nothing here takes a light or casts a shadow map.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { CONFIG } from './config.js';
import { SPECIES, drawScale } from './character.js';
import { rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { hostile } from './vfx.js';

const { sin, cos, exp, min, max, sqrt, abs, hypot, floor, sign, atan2, PI } = Math, TAU = PI * 2, f = (x) => x.toFixed(4);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => max(a, min(b, x)), mix = (a, b, k) => a + (b - a) * k, wrap = (a) => atan2(sin(a), cos(a));
const XYZ = ['x', 'y', 'z'], _a = V(), _b = V(), _c = V(), _d = V(), _g = V(), _o = V(), _t = V(), _x = V(), _y = V(), _z = V(), UP = V(0, 1, 0), _q = new THREE.Quaternion(), _r = new THREE.Euler();
const NETTLE = SPECIES.nettle, R = NETTLE.R, P = [...NETTLE.profile].reverse(), CROWN = P[0][1] * R;     // (its own units: 1 is its height, 0 the middle of its bell's rim)
const ARMS = 9, JOINTS = 10, LONG = 0.98;                 // arms; points along one; how long one is at rest (units)
const STANDS = 0.56;                                      // how high its rim is when it stands
const REACH = 0.65, HALF_ROUND = 1.45;                    // m: how far a lash goes out; rad: how far to each side
const MANY = 14, LEGS = 7;                                // the selves, and the arms of one
const HUGE = 9;                                           // how big a self's likeness is when it is the wrong one
const free = (i) => i !== 3 && i !== 5;                   // the two it stands on while the rest strike

// a value on a spring: `w` how stiff (rad/s), `z` how damped (1: it does not swing past). Solved exactly for any dt
class Spring {
  constructor(x = 0) { this.x = x; this.v = 0; }
  to(g, w, z, dt) { const y = this.x - g; z = min(z, 0.999); const wd = w * sqrt(1 - z * z), e = exp(-z * w * dt), c = cos(wd * dt), s = sin(wd * dt) / wd, v = this.v; this.x = g + e * (y * c + (v + z * w * y) * s); this.v = e * (v * c - (z * w * v + w * w * y) * s); return this.x; }
  set(x) { this.x = x; this.v = 0; }
}
// how far a stroke has got: k 0..1 along it to -1 (where it starts) .. 1
export const LASH_AT = (k) => { const u = clamp((k - 0.12) / 0.74); return -1 - 0.10 * sin(PI * clamp(k / 0.12)) + 2 * u * u * (3 - 2 * u) + 0.06 * sin(PI * clamp((k - 0.86) / 0.14)); };

// ------------------------------------------------------------------ its shape
// aPart: what it is of, how far round (0..1), how far along (0..1; from the crown for the bell), which one
const INNER = 0, SHELL = 1, HAIR = 2, FRILL = 3, ARM = 4, SPOT = 5;
const profile = (t) => { const q = t * (P.length - 1), i = min(P.length - 2, floor(q)), k = q - i, at = (j, c) => P[clamp(j, 0, P.length - 1)][c], cr = (c) => { const a = i ? at(i - 1, c) : c ? at(1, 1) : -at(1, 0), b = at(i, c), d = at(i + 1, c), e = at(i + 2, c); return 0.5 * (2 * b + (d - a) * k + (2 * a - 5 * b + 4 * d - e) * k * k + (3 * b - a - 3 * d + e) * k * k * k); }; return [max(0, cr(0)) * R, cr(1) * R]; };
function maker() {
  const at = [], nor = [], part = [], put = (x, y, z, nx, ny, nz, kind, u, t, own = 0) => { at.push(x, y, z); nor.push(nx, ny, nz); part.push(kind, u, t, own); return at.length / 3 - 1; };
  const sheet = (ix, across, down, vertex) => { const from = at.length / 3; for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) vertex(i / across, j / down); for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) { const a = from + j * (across + 1) + i, b = a + across + 1; if (ix.round) ix.push(a, a + 1, b + 1, a, b + 1, b); else { if (j) ix.push(a, b + 1, a + 1); ix.push(a, b, b + 1); } } };
  const bell = (ix, kind, k, across, down) => sheet(ix, across, down, (u, t) => { const a = u * TAU, [r, y] = profile(t), e = 0.01, [r0, y0] = profile(max(0, t - e)), [r1, y1] = profile(min(1, t + e)), l = hypot(r1 - r0, y1 - y0) || 1, nr = -(y1 - y0) / l, ny = (r1 - r0) / l; put(sin(a) * r * k, y * k, cos(a) * r * k, sin(a) * nr, ny, cos(a) * nr, kind, u, t); });
  const tube = (ix, sides, down, own) => { ix.round = true; sheet(ix, sides, down, (u, t) => put(u * TAU, t, own, 0, 1, 0, ARM, u, t, own)); ix.round = false; };
  const finish = (ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', at.attr ||= new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', nor.attr ||= new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aPart', part.attr ||= new THREE.Float32BufferAttribute(part, 4)); g.setIndex(ix); return g; };
  return { put, sheet, bell, tube, finish };
}
function soldierShape() {
  const m = maker(), body = [], shell = [], arms = [], random = rng(907);
  m.bell(body, INNER, 0.88, 30, 8); m.bell(shell, SHELL, 1, 34, 11);
  // the fringe at its hem: thinner than a young one's, broken off here and there
  for (let k = 0; k < 40; k++) { const u = (k + 0.5 * random()) / 40, a = u * TAU, long = random() < 0.28 ? 0.03 : 0.08 + 0.12 * random() ** 2, w = 0.007; const [r, y] = profile(1), i = [-1, 1].map((s) => m.put(sin(a) * r + cos(a) * s * w, y + 0.012, cos(a) * r - sin(a) * s * w, sin(a), 0, cos(a), HAIR, u, 0, k)), e = m.put(sin(a) * r * 1.03, y - long, cos(a) * r * 1.03, sin(a), 0, cos(a), HAIR, u, 1, k); body.push(i[0], i[1], e); }
  // four ragged frills from the middle of it, as the player's jelly has
  for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + PI / 4, long = 0.30 + 0.12 * random(); body.round = true; m.sheet(body, 2, 9, (u, t) => { const s = u * 2 - 1, w = 0.045 * (1 - 0.45 * t) * (0.75 + 0.35 * sin(t * 17 + k * 3)), tw = t * 2.4 + k, ruff = 0.018 * sin(t * 26 + k) * abs(s); m.put(sin(a) * 0.05 + cos(tw) * s * w - sin(tw) * ruff, 0.06 - long * t, cos(a) * 0.05 + sin(tw) * s * w + cos(tw) * ruff, sin(tw), 0, -cos(tw), FRILL, u, t, k); }); body.round = false; }
  for (let i = 0; i < ARMS; i++) m.tube(arms, 6, 15, i);
  const spot = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => m.put(x, 0, z, 0, 1, 0, SPOT, 0, 0)), dark = [spot[0], spot[2], spot[1], spot[0], spot[3], spot[2]];
  return { body: m.finish([...body, ...arms]), shell: m.finish(shell), likeness: m.finish([...dark, ...shell, ...arms]) };
}
function selfShape() {
  const m = maker(), ix = [], like = []; m.bell(ix, SHELL, 1, 16, 7); for (let i = 0; i < LEGS; i++) m.tube(ix, 3, 5, i);
  const spot = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => m.put(x, 0, z, 0, 1, 0, SPOT, 0, 0)); like.push(spot[0], spot[2], spot[1], spot[0], spot[3], spot[2], ...ix);
  return [m.finish(ix), m.finish(like)];
}

// ------------------------------------------------------------------ its shaders
const HEAD = `#include <common>\n#include <logdepthbuf_pars_vertex>\n${SHARED}`, TAIL = '\ngl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n}', PIXEL = `#include <common>\n#include <logdepthbuf_pars_fragment>\n${SHARED}`, OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const VARY = /* glsl */`varying vec3 vW, vN, vP; varying vec4 vPart;`;

// upside down under the floor: `size` times as big about where it stands, its far end drawn on toward whoever looks. A great one is not as tall as it is wide: it would lie out of sight
const MIRRORED = /* glsl */`
uniform float uFloor;
vec3 mirrored(vec3 p, vec3 foot, float size, vec2 lead) {
  vec3 q = p - foot; float over = foot.y - uFloor, up = max(0.0, q.y) * size * pow(size, -0.30), far = clamp(up / (0.137 * size * pow(size, -0.30)), 0.0, 1.0); up = max(0.0, up + over); q.xz = q.xz * size + lead * (0.35 + 0.65 * far);
  float w = up * 9.0 / sqrt(size); q.xz += (vec2(sin(w * 3.1 + uT * 1.3), sin(w * 2.3 - uT * 1.1)) * 0.6 + vec2(sin(w * 7.7 - uT * 2.1), cos(w * 6.9 + uT * 1.7)) * 0.4) * 0.0035 * size * min(1.0, up * 14.0 / size);
  return vec3(foot.x + q.x, uFloor - 0.003 - up, foot.z + q.z);
}
`;
// where the look to a likeness goes in through the floor, and how much is left of it there: broken into the long low glints that lie across the look, and gone where the floor ends
const HELD = /* glsl */`
uniform float uFloor; uniform vec3 uDeepest;
float heldAt(vec3 at, float far, float size) {
  vec3 d = at - cameraPosition; float s = (uFloor - cameraPosition.y) / min(-1e-4, d.y); vec2 on = cameraPosition.xz + d.xz * s, way = normalize(d.xz + 1e-5), l = vec2(dot(on, vec2(-way.y, way.x)), dot(on, way));
  float wide = sqrt(size), streak = texture2D(uNoise, l * vec2(1.1, 6.5) / wide + vec2(uT * 0.012, uT * 0.02)).g * 0.6 + texture2D(uNoise, l * vec2(2.3, 17.0) / wide - uT * 0.017).r * 0.4;
  return smoothstep(0.30 + 0.16 * far, 0.44 + 0.2 * far, streak + 0.10) * (1.0 - 0.55 * smoothstep(0.55, 1.0, far)) * smoothstep(3.0, 2.3, length(on));
}
`;

const SOLDIER = /* glsl */`${HEAD}${VARY}
attribute vec4 aPart;
uniform vec3 uMid, uFoot; uniform mat3 uFrame; uniform vec4 uBell, uLike; uniform vec2 uBend; uniform vec3 uDrag; uniform float uUnit, uGround; uniform sampler2D uArms;      // uBell: squeezed, drawn up, sagging, swollen
varying float vHot; vec3 spine; float along;      // (an arm's middle there, and how far along it)
${MIRRORED}
vec3 bent(vec3 p) {
  float h = clamp(p.y / ${f(CROWN)}, -0.5, 1.0), low = 1.0 - max(h, 0.0); float a = atan(p.x, p.z);
  p.xz *= 1.0 - 0.34 * uBell.x * low * low + 0.16 * uBell.z * (0.4 + low) * (1.0 + 0.35 * sin(a * 5.0 + 1.0) * low); p.y = p.y * (1.0 + uBell.y) * (1.0 - 0.36 * uBell.z) - 0.05 * uBell.z * low * sin(a * 3.0); p.xz += uBend * low * low;
  return p;
}
vec4 joint(int i, int row) { return texelFetch(uArms, ivec2(clamp(i, 0, ${JOINTS - 1}), row), 0); }
void place() {
  vPart = aPart; vP = position; vHot = 0.0; vec3 p = position;
  if (aPart.x > 3.5 && aPart.x < 4.5) {
    int own = int(aPart.w + 0.5); float t = aPart.z * ${f(JOINTS - 1)}; int i = min(int(t), ${JOINTS - 2}); float k = t - float(i), k2 = k * k, k3 = k2 * k; vec4 a = joint(i - 1, own * 2), b = joint(i, own * 2), c = joint(i + 1, own * 2), d = joint(i + 2, own * 2); if (i == 0) a.xyz = 2.0 * b.xyz - c.xyz; if (i == ${JOINTS - 2}) d.xyz = 2.0 * c.xyz - b.xyz;
    vec3 at = 0.5 * (2.0 * b.xyz + (c.xyz - a.xyz) * k + (2.0 * a.xyz - 5.0 * b.xyz + 4.0 * c.xyz - d.xyz) * k2 + (3.0 * b.xyz - a.xyz - 3.0 * c.xyz + d.xyz) * k3), way = normalize((c.xyz - a.xyz) + 2.0 * (2.0 * a.xyz - 5.0 * b.xyz + 4.0 * c.xyz - d.xyz) * k + 3.0 * (3.0 * b.xyz - a.xyz - 3.0 * c.xyz + d.xyz) * k2 + vec3(0.0, 1e-6, 0.0));
    vec4 n0 = joint(i, own * 2 + 1), n1 = joint(i + 1, own * 2 + 1); vec3 n = mix(n0.xyz, n1.xyz, k); n = normalize(n - way * dot(n, way)); vec3 side = cross(way, n); float r = position.x, thick = mix(b.w, c.w, k) * (1.0 + 0.05 * sin(aPart.z * 60.0 + aPart.w)) * smoothstep(1.0, 0.965, aPart.z);
    vN = n * cos(r) + side * sin(r); spine = at; along = aPart.z; vW = at + vN * thick; vHot = mix(n0.w, n1.w, k); return;
  }
  if (aPart.x > 4.5) { vN = vec3(0.0, 1.0, 0.0); vW = vec3(uMid.x + p.x * uUnit * 0.85, uFloor - 0.003, uMid.z + p.z * uUnit * 0.85); return; }
  if (aPart.x > 2.5) p.xyz += uDrag * pow2(aPart.z) + vec3(sin(uT * 0.8 + aPart.w * 2.0 + aPart.z * 3.0), 0.0, cos(uT * 0.7 + aPart.w + aPart.z * 3.0)) * 0.012 * aPart.z; else if (aPart.x > 1.5) p.xz += uBend * aPart.z * 0.8 + vec2(sin(uT * 1.1 + aPart.w), cos(uT * 0.9 + aPart.w * 1.7)) * 0.008 * aPart.z;
  vN = normalize(uFrame * normal); vW = uMid + uFrame * bent(p); if (aPart.x > 1.5) vW.y = max(vW.y, uGround + 0.001);
}
`;
const BODY_V = `${SOLDIER}void main() { place(); vec4 mvPosition = viewMatrix * vec4(vW, 1.0);${TAIL}`;
const LIKE_V = `${SOLDIER}varying float vFar; void main() { place(); if (aPart.x < 4.5) { float h = vW.y - uFoot.y; vFar = clamp(h / (0.98 * uUnit), 0.0, 1.0); float great = smoothstep(1.0, 2.5, uLike.x);
  // great, it does not reach any wider than a little more than it stands: past that its arms are drawn in; and they are as round there as they are here
  if (aPart.x > 3.5) { vec2 q = spine.xz - uFoot.xz; float r = length(q), rest = 0.40 * uUnit, most = 0.55 * uUnit; if (r > rest) spine.xz = uFoot.xz + q / r * mix(r, rest + (most - rest) * (1.0 - exp((rest - r) / (most - rest))), great); vN.y = -vN.y; vW = mirrored(spine, uFoot, uLike.x, uLike.zw) + vN * uUnit * 0.026 * (1.0 - 0.8 * along) * smoothstep(1.0, 0.94, along) * pow(uLike.x, 0.8); }
  else { vW = mirrored(vW, uFoot, uLike.x, uLike.zw); vN.y = -vN.y; } } else vFar = 0.0; vec4 mvPosition = viewMatrix * vec4(vW, 1.0);${TAIL}`;

const GLASS = /* glsl */`
uniform vec3 uIvory, uGlass, uPearl, uHot, uMid; uniform vec4 uLight; uniform float uRibs, uFlash, uGone; uniform vec4 uEye;      // uLight: the inside, the outside, how frosted, the halo; uEye: which way it looks (x, y), how open, how much light is in it
// a rib: 16 of them up its bell, fine, and a little crooked
float ribAt(float u, float t) { float q = abs(fract(u * 16.0 + 0.10 * sin(t * 9.0 + floor(u * 16.0) * 2.4)) - 0.5) * 2.0; return smoothstep(0.70, 0.95, q) * smoothstep(0.02, 0.2, t); }
// how full of the hot light it is this high up it: from the hem, with a ragged top
// a lamp seen across the flat: the further it is looked at from, the more of it is light
float lampAt() { return 1.0 + 0.45 * smoothstep(0.7, 1.9, distance(cameraPosition, uMid)); }
float fullAt(float u, float t) { return smoothstep(-0.05, 0.05, uRibs * 1.15 - (1.0 - t) - 0.09 * sin(floor(u * 16.0) * 2.7) * (1.0 - uRibs)) * step(0.001, uRibs); }
`;
const BODY_F = /* glsl */`${PIXEL}${VARY}varying float vHot;${GLASS}
void main() {
  #include <logdepthbuf_fragment>
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN); bool within = dot(n, v) < 0.0; if (within) n = -n; float nv = max(0.0, dot(n, v)), rim = pow2(1.0 - nv), kind = vPart.x, u = vPart.y, t = vPart.z; vec4 grain = texture2D(uNoise, vec2(u * 3.0 + vPart.w * 0.37, t * 1.3));
  if (uGone > 0.001 && uGone * 1.1 > grain.r * 0.6 + grain.b * 0.5) discard;
  vec3 sky = mix(uUnder, uSky, 0.5 + 0.5 * n.y), day = sky * 0.55 + uMoon * 0.35 * (0.5 + 0.5 * dot(n, uMoonDir)), c; float live = uLight.x * lampAt();
  if (kind < 0.5) {
    float rib = ribAt(u, t), full = fullAt(u, t), hem = smoothstep(0.86, 0.97, t);
    vec3 deep = uIvory * uIvory; c = deep * live * (0.34 + 0.16 * t + 0.22 * nv + (within ? 0.25 : 0.0)) + uIvory * live * (0.95 * rib * (0.35 + 0.65 * t) + 1.0 * hem) + uGlass * day * 0.22;
    c = mix(c, uHot * (0.38 + 2.3 * rib + 1.5 * hem) + vec3(1.0, 0.75, 0.4) * rib * 0.35, full * (0.72 + 0.28 * rib)); c += uHot * 1.4 * full * smoothstep(0.88, 1.0, 1.0 - abs(uRibs * 1.15 - (1.0 - t)) * 3.0) * (1.0 - uRibs);
  } else if (kind > 3.5) {
    // an arm: clouded glass, lit from its root, worn pale where it bends, dark in the joints of its rings
    float ring = 0.5 + 0.5 * sin(t * 60.0 + vPart.w), worn = smoothstep(0.5, 0.75, grain.g); c = mix(uGlass, uIvory, 0.45) * day * (0.75 + 0.35 * worn) + uIvory * live * (0.44 * (1.0 - 0.45 * t) + 0.42 * rim) * (0.72 + 0.28 * ring);
    c = mix(c, uHot * (0.9 + 1.5 * rim) + vec3(1.0, 0.8, 0.5) * 0.35 * nv, vHot);
  } else { float k = kind < 2.5 ? 1.0 - 0.75 * t : 0.75 - 0.4 * t; c = uGlass * day * 0.6 + uIvory * live * k * (0.35 + 0.5 * rim); c = mix(c, uHot * k * 1.2, 0.6 * smoothstep(0.0, 0.25, uRibs)); }
  gl_FragColor = vec4(mix(c, vec3(2.2, 2.1, 1.9), uFlash), 1.0);${OUT}}`;
const SHELL_F = /* glsl */`${PIXEL}${VARY}varying float vHot;${GLASS}
// how near it is to one of its chips: bites out of the hem
float hemAt(float u) { float a = texture2D(uNoise, vec2(u * 2.0, 0.17)).r, b = texture2D(uNoise, vec2(u * 7.0, 0.63)).g; return 1.0 - 0.20 * smoothstep(0.56, 0.74, a) - 0.075 * smoothstep(0.55, 0.62, b); }
void main() {
  #include <logdepthbuf_fragment>
  float u = vPart.y, t = vPart.z, hem = hemAt(u) - t; if (hem < 0.0) discard;
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN); vec4 broad = texture2D(uNoise, vec2(u * 2.0, t * 0.7)), fine = texture2D(uNoise, vec2(u * 9.0, t * 3.4));
  if (uGone > 0.001 && uGone * 1.1 > broad.r * 0.6 + fine.b * 0.5) discard;
  n = normalize(n + (vec3(fine.r, broad.g, fine.g) - 0.5) * 0.5 * uLight.z); float nv = abs(dot(n, v)), rim = pow2(1.0 - nv);
  // worn: thin where the light comes through, clouded where it does not; and long scratches, that catch the sky
  float thin = smoothstep(0.52, 0.72, broad.r), pits = smoothstep(0.60, 0.72, fine.b), scratch = 0.0;
  for (int i = 0; i < 4; i++) { float q = float(i), a = 0.5 + q * 1.9; vec2 s = vec2(vP.x + vP.z * (0.3 - 0.2 * q), vP.y) * mat2(cos(a), sin(a), -sin(a), cos(a)); scratch = max(scratch, smoothstep(0.0045, 0.0, abs(fract(s.x * 1.7 + q * 0.31 + 0.02 * broad.g) - 0.5) / 1.7) * smoothstep(0.42, 0.6, texture2D(uNoise, vec2(s.y * 1.3 + q * 0.2, q * 0.21)).a)); }
  vec3 sky = mix(uUnder, uSky, 0.5 + 0.5 * n.y), day = sky * 0.6 + uMoon * 0.55 * pow2(0.5 + 0.5 * dot(n, uMoonDir)); float edge = smoothstep(0.045, 0.0, hem);
  vec3 lit_ = mix(uIvory, uHot * 1.5, 0.75 * fullAt(u, t)) * uLight.x * lampAt();
  vec3 c = uGlass * day * uLight.y * (0.30 + 0.9 * rim + 0.35 * (1.0 - thin) + 0.35 * pits + 0.9 * scratch) + lit_ * (0.16 + 0.24 * thin + 0.55 * rim + 0.5 * edge); float a = clamp(0.16 + 0.24 * (1.0 - thin) * uLight.z + 0.62 * rim + 0.14 * pits + 0.35 * scratch + 0.6 * edge, 0.0, 0.94);
  float shine = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(uMoonDir.x, 0.45, uMoonDir.z)))), 14.0); c += uMoon * shine * 0.7; a = max(a, shine * 0.5);
  // its eyes, set in the glass: its right sees, its left has gone to pearl
  float cloud = texture2D(uNoise, vP.xy * 2.3 + 0.2).r; for (int i = 0; i < 2; i++) {
    float s = i == 0 ? -1.0 : 1.0; vec2 e = (vP.xy - vec2(s * 0.106, 0.150)) / vec2(0.076, 0.083); float r = vP.z > 0.0 ? length(e) : 9.0, in_ = smoothstep(1.0, 0.92, r), socket = smoothstep(1.38, 0.95, r);
    vec3 eye; lit_ = c + uIvory * uLight.x * 0.10; c = mix(c, vec3(0.05, 0.03, 0.03), socket * 0.5); a = max(a, socket * 0.7);
    if (i == 0) { vec2 g = e - uEye.xy * vec2(0.34, 0.30); float q = length(g); eye = mix(uIvory * (day * 0.5 + 0.42 * uEye.w), vec3(0.010, 0.008, 0.012), smoothstep(0.90, 0.80, q)); eye += uIvory * uEye.w * (0.10 * smoothstep(0.22, 0.0, abs(q - 0.56)) + 1.6 * smoothstep(0.12, 0.05, length(g - vec2(-0.22, 0.30)))); }
    else { eye = uPearl * (day * 0.30 + 0.62 * uEye.w * (0.45 + 1.0 * cloud)) * (1.0 - 0.6 * smoothstep(0.3, 1.0, r)) + mix(vec3(0.30, 0.10, 0.16), vec3(0.05, 0.20, 0.20), 0.5 + 0.5 * sin(r * 5.0 + e.y * 3.0 + cloud * 5.0 + dot(v, vec3(6.0, 3.0, 5.0)))) * 0.4 * uEye.w; }
    // its lids are heavy, and come down toward the middle of its face
    float open = i == 0 ? uEye.z : 0.80, over = e.y - 0.10 * e.x * s, lid = smoothstep(-0.05, 0.05, over - mix(-1.05, 0.92, open)); eye = mix(eye, lit_, lid); eye = mix(eye, vec3(0.01), smoothstep(0.12, 0.0, abs(over - mix(-1.05, 0.92, open))) * 0.45);
    c = mix(c, eye, in_); a = max(a, in_);
  }
  c = mix(c, vec3(2.2, 2.1, 1.9), uFlash); a = mix(a, 1.0, uFlash);
  gl_FragColor = vec4(c, 1.0);${OUT}gl_FragColor.rgb *= a; gl_FragColor.a = a; }`;
// what the floor holds of it. Its own size, it is itself, paler; the greater it is the darker it gets, till there is only a shape with an edge of light on it, and two eyes
const LIKE_F = /* glsl */`${PIXEL}${VARY}varying float vHot, vFar;${GLASS}${HELD}uniform vec4 uLike;
void main() {
  #include <logdepthbuf_fragment>
  float show = uLike.y, great = smoothstep(1.4, 5.0, uLike.x), a; vec3 c;
  if (vPart.x > 4.5) { a = 0.62 * exp(-dot(vP.xz, vP.xz) * 5.5) * show * smoothstep(1.0, 0.8, length(vP.xz)) * uDeepest.x; c = vec3(0.0); gl_FragColor = vec4(c, a); return; }
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN); float nv = abs(dot(n, v)), rim = pow2(1.0 - nv), u = vPart.y, t = vPart.z, held = heldAt(vW, vFar, uLike.x) * show, full;
  if (vPart.x > 3.5) { c = mix(uIvory * (0.30 + 0.3 * rim), uIvory * (0.035 + 0.16 * rim) + uSky * 0.03, great); c = mix(c, uHot * mix(0.5, 0.20, great), vHot * 0.7); a = mix(0.72, 0.86, great); }
  else {
    float rib = ribAt(u, t); full = fullAt(u, t); c = mix(uIvory * (0.22 + 0.36 * rib + 0.4 * rim), uIvory * (0.012 + 0.10 * rib * (0.3 + 0.7 * t) + 0.34 * rim * rim) + uSky * 0.05 * rim, great); c = mix(c, uHot * mix(0.13 + 0.6 * rib + 0.25 * rim, 0.025 + 0.34 * rib + 0.10 * rim, great), full * 0.85); a = mix(0.66 + 0.3 * rim, 0.88, great);
    if (vP.z > 0.0) for (int i = 0; i < 2; i++) { float s = i == 0 ? -1.0 : 1.0; vec2 e = (vP.xy - vec2(s * 0.106, 0.150)) / vec2(0.076, 0.083); float r = length(e); c = mix(c, vec3(0.004), smoothstep(1.25, 0.85, r) * mix(0.7, 0.95, great)); vec3 own = i == 0 ? mix(uIvory, uHot, 0.5 * smoothstep(0.1, 0.6, uRibs)) : uPearl; c += own * uEye.w * (i == 0 ? smoothstep(0.62, 0.30, length(e - uEye.xy * 0.25)) * smoothstep(0.0, 0.5, uEye.z) : 0.55 * smoothstep(0.8, 0.15, r)) * mix(0.35, 0.85, great); }
  }
  c *= 0.12 + 0.88 * uEye.w; a *= held; gl_FragColor = vec4(c, 1.0);${OUT}gl_FragColor.rgb *= a; gl_FragColor.a = a; }`;
const HALO_V = /* glsl */`${HEAD}uniform vec3 uMid; uniform float uUnit; varying vec2 vAt; varying float vUp; uniform float uFloor; void main() { vAt = position.xy * 2.0; vec4 mvPosition = viewMatrix * vec4(uMid + vec3(0.0, 0.12 * uUnit, 0.0), 1.0); mvPosition.xy += position.xy * uUnit * (1.75 + 0.75 * smoothstep(0.7, 1.9, -mvPosition.z)); vUp = (inverse(viewMatrix) * mvPosition).y - uFloor;${TAIL}`;
const HALO_F = /* glsl */`${PIXEL}${GLASS}varying vec2 vAt; varying float vUp; void main() {
  #include <logdepthbuf_fragment>
  float r = length(vAt), k = pow2(max(0.0, 1.0 - r)) * uLight.w * uLight.x * smoothstep(0.0, 0.05, vUp) * (1.0 - uGone); if (k < 0.002) discard; gl_FragColor = vec4(mix(uIvory * mix(vec3(1.0), uIvory, 0.6), uHot * 1.8, 0.85 * smoothstep(0.0, 0.8, uRibs)) * k, 1.0);${OUT}gl_FragColor.a = 0.0; }`;

// a self, by itself: where every point of it is comes out of its row of numbers, so 15 of them cost one draw
const SELF = /* glsl */`${HEAD}${VARY}
attribute vec4 aPart, iAt, iPose, iHow, iWalk, iLike, iLook; attribute vec3 iFling; uniform float uUnit; varying vec4 vHow; varying vec4 vLook; varying vec2 vShow; varying float vFar, vSize;
// iWalk.w: how far it is off the sand (0..1); iAt: where, which way; iPose: shown, leaning, low, up off the sand; iHow: whose (-1..1), hot, its own number, rolling; iWalk: how far through its stride, how long that is (x, z, m), hanging; iLike: its likeness's size, how much of it, how far ahead; iLook: which way it looks (x, y), its lids, hurt
${MIRRORED}
void place() {
  vPart = aPart; vP = position; vHow = iHow; vLook = iLook; vShow = vec2(iPose.x, iLike.y); vSize = iLike.x; float own = iHow.z, S = uUnit * (1.0 + 0.10 * (own - 0.5)), up = iPose.w, right = smoothstep(0.08, 0.62, up), tall = smoothstep(0.35, 1.0, up), out_ = 1.0 - iPose.x;
  float cf = cos(iAt.w), sf = sin(iAt.w); mat3 turn = mat3(cf, 0.0, -sf, 0.0, 1.0, 0.0, sf, 0.0, cf);
  // lying, it has rolled over on its side, whichever way it fell
  float fell = own * 19.0, lie = (1.0 - right) * 1.42, pitch = iPose.y, roll = iHow.w; vec3 ax = vec3(cos(fell), 0.0, sin(fell)); float cl = cos(lie), sl = sin(lie), cp = cos(pitch), sp = sin(pitch), cr = cos(roll), sr = sin(roll);
  mat3 tip = mat3(1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp) * mat3(cr, sr, 0.0, -sr, cr, 0.0, 0.0, 0.0, 1.0);
  float high = mix(0.235, mix(${f(STANDS)}, 0.30, iPose.z) + 0.16, tall) - 0.18 * out_ * tall + 0.004 * sin(uT * 0.9 + own * 40.0); vec3 pivot = vec3(0.0, high, 0.0) + vec3(0.0, 0.0, 0.16 * pitch), p = position;
  #define FELL(q) ((q) * cl + cross(ax, (q)) * sl + ax * dot(ax, (q)) * (1.0 - cl))
  if (aPart.x > 4.5) { vN = vec3(0.0, 1.0, 0.0); vW = vec3(iAt.x + p.x * S * 0.85, uFloor - 0.003, iAt.z + p.z * S * 0.85); vFar = 0.0; return; }
  vec3 q, n;
  if (aPart.x > 3.5) {
    vec3 hang = vec3(iFling.x * cf - iFling.z * sf, iFling.y, iFling.x * sf + iFling.z * cf); float a = (aPart.w + 0.5) * ${f(TAU / LEGS)}, t = aPart.z, foot = t; vec3 o = vec3(sin(a), 0.0, cos(a)), hip = FELL(tip * vec3(o.x * ${f(R * 0.92)}, -0.17, o.z * ${f(R * 0.92)})) + pivot;
    float go = fract(iWalk.x + aPart.w * ${f(3 / LEGS)}), swing = max(0.0, (go - 0.62) / 0.38), at = go < 0.62 ? 0.5 - go / 0.62 : -0.5 + swing * swing * (3.0 - 2.0 * swing); vec3 stride = vec3(dot(iWalk.yz, vec2(cf, -sf)), 0.0, dot(iWalk.yz, vec2(sf, cf))) / S;
    vec3 stand = o * mix(0.33, 0.46, iPose.z) + stride * at + vec3(0.0, 0.016 + 0.15 * sin(3.14159 * swing) * min(1.0, length(stride) * 4.0), 0.0), away = normalize(FELL(vec3(0.0, -1.0, 0.0)) + 1e-4), limp = hip * vec3(1.0, 0.0, 1.0) + away * vec3(0.85, 0.0, 0.85) + vec3(away.z, 0.0, -away.x) * (0.42 * sin(a * 2.0 + own * 9.0)) + vec3(0.0, 0.016, 0.0), end = mix(limp, stand, smoothstep(0.1, 0.75, up)); end = mix(end, hip + o * 0.16 + vec3(0.05 * sin(uT * 1.4 + a * 2.0 + own * 9.0), -0.60, 0.05 * cos(uT * 1.2 + a * 3.0)), iWalk.w); end.xyz += hang * iWalk.w * vec3(1.0, 0.8, 1.0);
    float slack = max(0.0, 1.0 - distance(hip, end)) * smoothstep(0.2, 0.9, up); vec3 c1 = hip + mix(away * 0.2, o * (0.10 + 0.30 * slack) + vec3(0.0, 0.10 * slack - 0.06, 0.0), right), c2 = end + o * 0.05 * right + vec3(0.0, 0.26 * mix(hip.y, 0.5, iWalk.w), 0.0) * right; float w = min(1.0, t / 0.86), k = 1.0 - w;
    q = hip * k * k * k + c1 * 3.0 * k * k * w + c2 * 3.0 * k * w * w + end * w * w * w; vec3 way = normalize((c1 - hip) * k * k + 2.0 * (c2 - c1) * k * w + (end - c2) * w * w + 1e-5); if (t > 0.861) { q += o * (t - 0.86) * 0.9; way = normalize(o + vec3(0.0, 0.2, 0.0)); }
    vec3 x = normalize(cross(way, vec3(o.z, 0.11, -o.x))), z = cross(way, x); n = x * cos(position.x) + z * sin(position.x); q += n * 0.024 * (1.0 - 0.62 * t); q.y = max(q.y, mix(0.004, -1.0, iWalk.w));
  } else {
    float h = clamp(p.y / ${f(CROWN)}, 0.0, 1.0), low = 1.0 - h; p.xz *= 1.0 + 0.10 * (1.0 - right) * low - 0.05 * iPose.z * low; p.y *= 1.0 - 0.18 * (1.0 - right) - 0.3 * out_; q = FELL(tip * (p - vec3(0.0, 0.17, 0.0))) + pivot; n = FELL(tip * normal); q.y = max(q.y, mix(0.004, -1.0, iWalk.w));
  }
  vN = turn * n; vW = iAt.xyz + turn * q * S; vFar = clamp(q.y / 0.96, 0.0, 1.0);
}
`;
const HIDDEN = 'if (iPose.x < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }';
const SELF_V = `${SELF}void main() { ${HIDDEN} place(); vec4 mvPosition = viewMatrix * vec4(vW, 1.0);${TAIL}`;
const SELF_LIKE_V = `${SELF}void main() { ${HIDDEN} place(); if (aPart.x < 4.5) { vW = mirrored(vW, vec3(iAt.x, iAt.y, iAt.z), iLike.x, iLike.zw); vN.y = -vN.y; } vec4 mvPosition = viewMatrix * vec4(vW, 1.0);${TAIL}`;
const PALE = /* glsl */`
uniform vec3 uPale, uHot, uTeal, uPearl; uniform vec4 uSelf; varying vec4 vHow, vLook; varying vec2 vShow; varying float vFar, vSize;      // uSelf: how bright, how solid, the thread, its eyes
float ribAt(float u, float t) { float q = abs(fract(u * 14.0) - 0.5) * 2.0; return smoothstep(0.80, 0.97, q) * smoothstep(0.02, 0.2, t); }
`;
const SELF_F = /* glsl */`${PIXEL}${VARY}${PALE}
void main() {
  #include <logdepthbuf_fragment>
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN); float nv = abs(dot(n, v)), rim = pow2(1.0 - nv), u = vPart.y, t = vPart.z, hot = vHow.y, a; vec3 c, tint = vHow.x < 0.0 ? uHot : uTeal; float whose = abs(vHow.x), show = vShow.x; vec4 grain = texture2D(uNoise, vec2(u * 3.0 + vHow.z * 5.0, t * 1.2));
  if (show < 0.99 && show < 0.15 + 0.8 * (grain.r * 0.6 + grain.b * 0.4) * (0.5 + 0.5 * t)) discard;
  vec3 day = mix(uUnder, uSky, 0.5 + 0.5 * n.y) * 0.5 + uMoon * 0.3 * (0.5 + 0.5 * dot(n, uMoonDir)); float lit_ = uSelf.x * (0.85 + 0.15 * sin(uT * 0.7 + vHow.z * 30.0));
  if (vPart.x > 3.5) { a = mix(0.80, 0.50, t) + 0.2 * rim; c = uPale * (day * 0.5 + lit_ * (0.24 + 0.45 * rim) * (1.0 - 0.45 * t)); float thread = whose * smoothstep(0.75, 1.0, nv) * (1.0 - t); c += tint * thread * uSelf.z * 0.35 + tint * hot * (0.35 + 0.8 * rim); }
  else {
    float rib = ribAt(u, t), hem = smoothstep(0.90, 0.99, t), cloud = grain.r; a = clamp(uSelf.y * (0.75 + 0.6 * cloud) + 0.45 * rim + 0.18 * rib + 0.4 * hem, 0.0, 0.95); c = uPale * (day * 0.45 + lit_ * a * (0.20 + 0.14 * cloud + 0.34 * rim + 0.26 * rib * (0.3 + 0.7 * t) + 0.40 * hem + 0.10 * t));
    float one = step(0.5, fract(floor(u * 14.0 + 0.5) * 0.5)) * rib; c += tint * whose * one * uSelf.z * smoothstep(0.1, 0.9, t); c = mix(c, tint * (0.30 + 2.0 * rib + 0.9 * hem), hot * smoothstep(0.0, 0.25, hot * 1.25 - (1.0 - t))); a = max(a, hot * 0.6);
    // hollow eyes: both the same, and each with one far point of light in it
    if (vP.z > 0.0) for (int i = 0; i < 2; i++) { vec2 e = (vP.xy - vec2(i == 0 ? -0.106 : 0.106, 0.150)) / vec2(0.072, 0.080); float r = length(e), in_ = smoothstep(1.05, 0.86, r), lid = smoothstep(-0.06, 0.06, e.y - mix(-1.05, 0.95, vLook.z)); vec3 eye = vec3(0.010, 0.012, 0.020) + uPale * uSelf.w * (0.9 * smoothstep(0.26, 0.10, length(e - vLook.xy * vec2(0.42, 0.36))) + 0.10 * smoothstep(0.7, 1.0, r)); eye = mix(eye, uPale * (day * 0.4 + 0.12 * lit_), lid); c = mix(c, eye, in_); a = max(a, in_ * 0.96); }
  }
  c = mix(c, vec3(1.9, 1.95, 2.1), vLook.w); a = mix(a, 1.0, vLook.w * 0.8); a *= smoothstep(0.0, 0.5, show); gl_FragColor = vec4(c, 1.0);${OUT}gl_FragColor.rgb *= a; gl_FragColor.a = a; }`;
const SELF_LIKE_F = /* glsl */`${PIXEL}${VARY}${PALE}${HELD}
void main() {
  #include <logdepthbuf_fragment>
  float show = vShow.x * vShow.y, great = smoothstep(1.4, 5.0, vSize), a; vec3 c;
  if (vPart.x > 4.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.62 * exp(-dot(vP.xz, vP.xz) * 5.5) * vShow.x * smoothstep(1.0, 0.8, length(vP.xz)) * uDeepest.x); return; }
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN), tint = vHow.x < 0.0 ? uHot : uTeal; float nv = abs(dot(n, v)), rim = pow2(1.0 - nv), u = vPart.y, t = vPart.z;
  if (vPart.x > 3.5) { c = mix(uPale * (0.16 + 0.2 * rim), uPale * (0.05 + 0.2 * rim), great); a = mix(0.45, 0.86, great); }
  else { float rib = ribAt(u, t); c = mix(uPale * (0.17 + 0.18 * rib + 0.35 * rim), uPale * (0.02 + 0.13 * rib * (0.3 + 0.7 * t) + 0.42 * rim * rim), great); c += tint * vHow.y * (0.2 + rib); a = mix(0.42 + 0.35 * rim, 0.88, great);
    if (vP.z > 0.0) for (int i = 0; i < 2; i++) { vec2 e = (vP.xy - vec2(i == 0 ? -0.106 : 0.106, 0.150)) / vec2(0.074, 0.081); float r = length(e); c = mix(c, vec3(0.004), smoothstep(1.2, 0.85, r) * 0.9); c += (i == 0 ? uPale : uPearl) * great * uSelf.w * 0.8 * smoothstep(0.6, 0.25, r); } }
  a *= heldAt(vW, vFar, vSize) * show; gl_FragColor = vec4(c, 1.0);${OUT}gl_FragColor.rgb *= a; gl_FragColor.a = a; }`;

const GHOST = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };      // (premultiplied: what it gives, and how much it hides)
const BELOW = { ...GHOST, depthWrite: false, depthFunc: THREE.GreaterDepth };      // (in the solid pass, `transparent` false: right after the floor, before all that stands on it)
const meshOf = (name, g, uniforms, vertexShader, fragmentShader, order, more) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms, vertexShader, fragmentShader, ...more })); m.name = name; m.frustumCulled = false; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; return m; };
const unit = () => CONFIG.player.height * drawScale();      // m: as tall as the player's jelly is drawn

// ------------------------------------------------------------------ the first soldier
export class Soldier {
  constructor(coast) {
    this.coast = coast; const c = (n, d) => ({ value: lit(n, d) }), look = LOOK.nums('farbell-look', [1, 1, 1, 0.34]); this.unit = unit();
    this.holder = new THREE.Group(); this.holder.name = 'the first soldier'; this.holder.visible = false; coast.root.add(this.holder);
    this.joints = new Float32Array(JOINTS * ARMS * 2 * 4); const tex = this.tex = new THREE.DataTexture(this.joints, JOINTS, ARMS * 2, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
    const U = this.uniforms = { ...coast.uniforms, uMid: { value: V() }, uFoot: { value: V() }, uFrame: { value: new THREE.Matrix3() }, uBell: { value: new THREE.Vector4() }, uBend: { value: new THREE.Vector2() }, uDrag: { value: V() }, uUnit: { value: this.unit }, uGround: { value: 0 }, uFloor: { value: 0 }, uArms: { value: tex }, uLike: { value: new THREE.Vector4(1, 0, 0, 0) },
      uIvory: c('farbell-ivory', '#f6e2bd'), uGlass: c('farbell-glass', '#c3cdbd'), uPearl: c('farbell-pearl', '#dfe2ee'), uHot: { value: new THREE.Color(hostile('farbell')).convertSRGBToLinear() }, uLight: { value: new THREE.Vector4(...look) }, uRibs: { value: 0 }, uFlash: { value: 0 }, uGone: { value: 0 }, uEye: { value: new THREE.Vector4(0, 0, 1, 1) }, uDeepest: { value: V(1, 0, 0) } };
    this.glow = look[0]; const g = soldierShape(), plane = new THREE.PlaneGeometry(1, 1);
    this.meshes = { body: meshOf('the first soldier', g.body, U, BODY_V, BODY_F, 0, { side: THREE.DoubleSide }), shell: meshOf('the first soldier\'s glass', g.shell, U, BODY_V, SHELL_F, 2, { ...GHOST, transparent: true, depthWrite: false }), likeness: meshOf('the first soldier\'s likeness', g.likeness, U, LIKE_V, LIKE_F, -1, { ...BELOW, side: THREE.DoubleSide }), halo: meshOf('the first soldier\'s light', plane, U, HALO_V, HALO_F, 1, { ...GHOST, transparent: true, depthWrite: false }) };
    this.holder.add(...Object.values(this.meshes));
    this.at = V(); this.face = 0; this.air = false; this.ribs = 0; this.flash = 0; this.likeness = { size: 1, show: 1, lead: new THREE.Vector2() }; this.t = 0; this.want = {}; this.now = {}; this.jelly = coast.uniforms.uJ.value;
    const S = () => new Spring(); this.eased = { lean: S(), low: S(), spread: S(), gather: S(), stun: S(), pale: S(), dim: S(), big: S(), lids: S() }; this.sway = { x: S(), y: S(), z: S() }; this.tilt = { pitch: S(), roll: S(), yaw: S() }; this.bend = { x: S(), z: S() }; this.drag = { x: S(), y: S(), z: S() }; this.shut = S(); this.drawn = S(); this.gaze = { x: S(), y: S() }; this.high = S();
    this.q = new THREE.Quaternion(); this.mid = V(); this.here = V(); this.was = V(); this.prev = V(); this.go = V(); this.gone = V(); this.wasFace = 0; this.turn = 0; this.phase = 0; this.fast = 0; this.stroke = { on: 0, beat: 0, k: 0, w: 0 }; this.throw = { on: 0, k: 1 }; this.blink = 3; this.pace = 0;
    this.points = [{ p: V(), r: 0 }, { p: V(), r: 0 }, { p: V(), r: 0 }];
    this.arms = Array.from({ length: ARMS }, (_, i) => { const side = i < 4 ? 1 : -1, m = i < 3 ? i : i > 5 ? 8 - i : 3, line = () => Array.from({ length: JOINTS }, () => V()); return { i, a: (i + 0.5) / ARMS * TAU, side: i === 4 ? 1 : side, m, off: (i * 4 % ARMS) / ARMS, foot: V(), from: V(), toe: V(0, 0, 1), beat: 0, arc: 0, skew: 0, k: 1, long: 0.1, down: true, g: 1, hip: V(), out: V(), goal: line(), was: line(), x: line(), v: line(), p: line(), len: new Float32Array(JOINTS), own: i * 2.399 % 1 }; });
    this.settle();
  }
  settle() { Object.assign(this.want, { lean: 0, low: 0, spread: 0, gather: 0, look: null, lids: 1, stun: 0, pale: 0, dim: 0, big: 1 }); this.ribs = 0; this.flash = 0; this.air = false; this.likeness.size = 1; this.likeness.show = 1; this.likeness.lead.set(0, 0); }
  awake() { this.settle(); this.holder.visible = true; this.stand(); }
  sleep() { this.holder.visible = false; this.coast.selves?.guest(null); }
  // at rest at once, where it is
  stand() {
    for (const q in this.eased) { this.eased[q].set(this.want[q]); this.now[q] = this.want[q]; } for (const s of [this.sway, this.tilt, this.bend, this.drag, this.gaze]) for (const q in s) s[q].set(0); this.shut.set(0); this.drawn.set(0); this.stroke.w = this.stroke.on = 0; this.throw.k = 1; this.fast = 0; this.go.set(0, 0, 0);
    this.was.copy(this.at); this.prev.copy(this.at); this.here.copy(this.at); this.wasFace = this.turn = this.face; this.high.set(this.height()); this.frame(0);
    for (const l of this.arms) { this.home(l, l.foot); l.toe.copy(l.out); l.k = 1; l.down = !this.air; l.g = this.air ? 0 : 1; this.pose(l); for (let j = 0; j < JOINTS; j++) { l.x[j].copy(l.goal[j]); l.was[j].copy(l.goal[j]); l.p[j].copy(l.goal[j]); l.v[j].set(0, 0, 0); } }
    this.draw(0);
  }
  lash(beat, k) { const s = this.stroke; s.on = 2; s.beat = beat; s.k = k; }
  throwing(k) { this.throw.on = 2; this.throw.k = k; }
  // struck from `dir` (Vector3 or null: the way it is thrown)
  wince(dir) { this.flash = 1; const s = sin(this.turn), c = cos(this.turn), x = dir ? dir.x * c - dir.z * s : 0, z = dir ? dir.x * s + dir.z * c : -1, l = hypot(x, z) || 1; this.sway.x.v += x / l * 0.9; this.sway.z.v += z / l * 0.9; this.sway.y.v -= 0.3; this.tilt.pitch.v += z / l * 12; this.tilt.roll.v -= x / l * 12; this.shut.v += 7; this.blink = 0.16; }
  get floor() { return this.coast.tide?.y ?? this.coast.land.at(0, 0); }
  get ground() { return this.air ? this.floor : this.here.y; }

  height() { const n = this.now, up = mix(mix(STANDS, 0.30, n.low) - 0.05 * n.gather - 0.10 * n.spread, 0.30, this.stroke.w); return this.air ? 0.60 : mix(mix(up, 0.42, this.fast), 0.14, n.stun); }
  // the way its bell lies, and where the middle of its rim is
  frame() {
    const { now: n, sway, tilt } = this, S = this.unit * n.big, k = this.throw.k, flick = this.throw.on > 0 ? sin(PI * clamp(k / 0.45)) * 0.62 - 0.26 * sin(PI * clamp((k - 0.45) / 0.55)) : 0;
    _r.set(n.lean * 0.52 + tilt.pitch.x + flick + 0.10 * n.spread + 0.16 * n.stun, this.turn + tilt.yaw.x, tilt.roll.x + 0.34 * n.stun, 'YXZ'); this.q.setFromEuler(_r); this.flick = flick;
    this.mid.set(sway.x.x, 0, sway.z.x + (n.lean * 0.17 + flick * 0.35) * S).applyAxisAngle(UP, this.turn).add(this.here); this.mid.y += (this.high.x + 0.16) * S + sway.y.x + 0.0035 * S * sin(this.t * 0.9) * (1 - n.dim); _a.set(0, -0.16 * S, 0).applyQuaternion(this.q); this.mid.add(_a);
  }
  home(l, o) { const n = this.now, r = (0.36 + 0.18 * n.low + 0.5 * n.stun - 0.12 * n.gather) * this.unit * n.big, a = l.a + this.turn; o.set(this.here.x + sin(a) * r, 0, this.here.z + cos(a) * r); o.y = this.ground + 0.016 * this.unit * n.big; return o; }

  update(dt) {
    if (!this.holder.visible || !(dt >= 0)) return;
    if (this.at.distanceTo(this.was) > 0.7) this.carry(_a.subVectors(this.at, this.was));      // (put somewhere else)
    const n = max(1, Math.ceil(dt * 60 - 0.02)), h = dt / n, spin = wrap(this.face - this.wasFace), from = this.wasFace;
    if (h > 0) for (let i = 1; i <= n; i++) { this.here.lerpVectors(this.was, this.at, i / n); this.turn = from + spin * i / n; this.step(h, spin / dt); }
    this.was.copy(this.at); this.wasFace = this.turn = this.face; this.draw(dt);
  }
  carry(d) { this.was.add(d); this.prev.add(d); this.here.add(d); for (const l of this.arms) { l.foot.add(d); l.from.add(d); for (let j = 0; j < JOINTS; j++) { l.x[j].add(d); l.was[j].add(d); l.p[j].add(d); } } }

  step(h, spin) {
    const { now: n, want: W, eased: E, sway, tilt, stroke, go } = this, S = this.unit; this.t += h;
    n.lean = E.lean.to(W.lean, 17, 0.95, h); n.low = E.low.to(W.low, 20, 0.95, h); n.spread = E.spread.to(W.spread, 13, 0.85, h); n.gather = E.gather.to(W.gather, 18, 1, h); n.stun = clamp(E.stun.to(W.stun, W.stun > 0.5 ? 13 : 7, 0.9, h), 0, 1.1); n.pale = clamp(E.pale.to(W.pale, 9, 1, h)); if (abs(n.pale - W.pale) < 0.01) n.pale = W.pale; n.dim = E.dim.to(W.dim, 5, 1, h); n.big = max(0.02, E.big.to(W.big, 9, 1, h));
    stroke.w += ((stroke.on > 0 ? 1 : 0) - stroke.w) * (1 - exp(-(stroke.on > 0 ? 34 : 9) * h)); if (stroke.w < 0.001) stroke.w = 0;
    // how it is going, and what its starts and stops do to the bell: it is left behind, and it swings on past; and comes back without a wobble
    _b.subVectors(this.here, this.prev).multiplyScalar(1 / h); this.prev.copy(this.here); this.gone.copy(go); go.lerp(_b, 1 - exp(-30 * h)); _c.subVectors(go, this.gone).applyAxisAngle(UP, -this.turn); _d.copy(go).applyAxisAngle(UP, -this.turn); const pace = this.pace = hypot(go.x, go.z);
    sway.x.v -= _c.x * 0.30; sway.z.v -= _c.z * 0.30; sway.y.v -= _c.y * (_c.y > 0 && !this.air ? 0.30 : 0.05); tilt.pitch.v -= _c.z * 2.0; tilt.roll.v += _c.x * 2.0; this.bend.x.v -= _c.x * 2.6; this.bend.z.v -= _c.z * 2.6; if (_c.y > 0) this.shut.v += _c.y * (this.air ? 2.2 : 1.0); this.drag.x.v -= _c.x * 5; this.drag.y.v -= _c.y * 5; this.drag.z.v -= _c.z * 5;
    sway.x.to(0, 12, 0.92, h); sway.y.to(0, 15, 0.92, h); sway.z.to(0, 12, 0.92, h); sway.x.x = clamp(sway.x.x, -0.6 * S, 0.6 * S); sway.z.x = clamp(sway.z.x, -0.6 * S, 0.6 * S); sway.y.x = clamp(sway.y.x, -0.30 * S, 0.12 * S);
    const lie = this.air ? 0.05 : 0.10 + 0.10 * this.fast, over = 0.42 + 0.43 * this.fast, soon = 11 + 9 * this.fast; tilt.pitch.to(clamp(_d.z * lie, -over, over), soon, 0.92, h); tilt.roll.to(clamp(-_d.x * lie, -over, over), soon, 0.92, h); tilt.yaw.to(0, 12, 0.9, h); tilt.pitch.x = clamp(tilt.pitch.x, -0.95, 0.95); tilt.roll.x = clamp(tilt.roll.x, -0.95, 0.95);
    for (const q in this.bend) { const s = this.bend[q]; s.to(clamp(-_d[q] * 0.02, -0.07, 0.07), 17, 0.6, h); s.x = clamp(s.x, -0.12, 0.12); } for (const q in this.drag) { const s = this.drag[q]; s.to(clamp(-_d[q] * 0.16, -0.32, 0.4), 11, 0.55, h); s.x = clamp(s.x, -0.35, 0.45); }
    const k = this.throw.k, flick = this.throw.on > 0 ? sin(PI * clamp(k / 0.5)) : 0; this.shut.to(0.55 * n.gather + 0.18 * n.low + 0.40 * this.fast + 0.75 * flick + 0.25 * stroke.w + (this.air ? clamp(abs(go.y) * 0.09, 0, 0.5) : 0) - 0.12 * n.spread, 24, 0.85, h); this.shut.x = clamp(this.shut.x, -0.35, 1.15); this.drawn.to((this.air ? clamp(abs(go.y) * 0.035, 0, 0.2) : 0) - 0.14 * n.gather * n.low + 0.05 * this.fast, 20, 0.85, h);
    // past a run it skims; and it goes on doing that only as long as it is not pulling up
    const slowing = pace < hypot(this.gone.x, this.gone.z) - 6 * h; this.skim = !this.air && pace > (slowing ? 5 : 1.5); this.fast += ((this.skim ? 1 : 0) - this.fast) * (1 - exp(-(this.skim ? 18 : 30) * h)); if (this.fast < 0.001) this.fast = 0;
    this.high.to(this.height(), this.air ? 16 : 19, 0.96, h); this.frame();
    this.walk(h, abs(spin)); const less = exp(-h / 0.045); for (const l of this.arms) { this.pose(l); this.follow(l, h); l.skew *= less; }
    stroke.on--; this.throw.on--; if (this.throw.on < 0) this.throw.on = 0; if (stroke.on < 0) stroke.on = 0;
  }

  // its feet. The ground goes by under it, and each arm is lifted when its turn comes and put down as far ahead as it will be left behind
  walk(h, spin) {
    const { go, pace, now: n } = this, S = this.unit * n.big, going = pace + spin * 0.045, stride = clamp(0.055 + 0.17 * pace, 0.055, 0.20), was = this.phase, swing = clamp(0.38 * stride / max(going, 0.05), 0.075, 0.2); this.phase += going * h / stride; let up = 0; for (const l of this.arms) if (l.k < 1) up++;
    for (const l of this.arms) {
      const on = !this.air && !this.skim && !(free(l.i) && (n.spread > 0.35 || this.stroke.w > 0.3));
      if (!on) { l.down = false; l.k = 1; l.g *= exp(-(this.air ? 20 : 26) * h); if (l.g < 0.002) l.g = 0; continue; }
      let long = 0;      // (s that its next step takes; 0: it stays down)
      if (!l.down && l.k >= 1) long = 0.07 + 0.02 * (l.i % 3);                                                  // (it comes down on them: the feet go straight there)
      else if (l.k >= 1) { const off = this.home(l, _a).distanceTo(l.foot); long = off > 0.115 ? 0.075 : going > 0.05 ? (floor(this.phase + l.off) !== floor(was + l.off) ? swing : 0) : off > 0.13 * S && up < (n.stun > 0.2 || n.low > 0.2 ? 4 : 3) ? 0.13 : 0; }
      if (long) { l.from.copy(l.g > 0.5 ? l.foot : l.p[7]); l.k = 0; l.long = long; l.down = false; up++; }
      if (l.k < 1) {
        l.k = min(1, l.k + h / l.long); this.home(l, _a); const left = (1 - l.k) * l.long, ahead = pace > 0.03 ? min(0.05, 0.5 * max(0, stride - pace * l.long)) / pace : 0; _a.x += go.x * (left + ahead); _a.z += go.z * (left + ahead); _b.subVectors(_a, this.here); const far = hypot(_b.x, _b.z), most = 0.16; if (far > most) { _a.x = this.here.x + _b.x * most / far; _a.z = this.here.z + _b.z * most / far; }
        const e = smooth(0, 1, l.k); l.foot.lerpVectors(l.from, _a, e); l.foot.y += sin(PI * l.k) * (0.10 + 0.5 * min(0.16, l.from.distanceTo(_a) / S * 0.3)) * S; l.toe.lerp(l.out, 1 - exp(-20 * h)).normalize(); l.g = max(l.g, l.k); if (l.k >= 1) { l.foot.copy(_a); l.down = true; l.g = 1; }
      }
    }
  }

  // where an arm would be if it did as it was told at once
  pose(l) {
    const { now: n, go, stroke, t } = this, S = this.unit * n.big, low = this.ground + 0.016 * S, q = clamp(this.shut.x, -0.3, 1), rr = R * 0.92 * (1 - 0.34 * q + 0.16 * n.stun), H = l.hip.set(sin(l.a) * rr + this.bend.x.x, -0.02, cos(l.a) * rr + this.bend.z.x).multiplyScalar(S).applyQuaternion(this.q).add(this.mid); H.y = max(H.y, low);
    const O = l.out.set(sin(l.a + this.turn), 0, cos(l.a + this.turn)), G = l.goal, last = JOINTS - 1, g = l.g, open = free(l.i), sp = open ? n.spread : 0, la = open ? stroke.w : 0, st = this.air ? 0 : n.stun; for (let j = 0; j < JOINTS; j++) G[j].set(0, 0, 0);
    // standing: out from under the hem, over, and down; the end of it lies along the sand and turns up
    if (g > 0) {
      const F = l.foot, d = H.distanceTo(F), slack = max(0, LONG * S - d), up = max(0, H.y - F.y); _c.copy(H).addScaledVector(O, 0.08 * S + 0.34 * slack).addScaledVector(UP, -0.08 * S + 0.14 * slack); _d.copy(F).addScaledVector(l.toe, 0.03 * S + 0.12 * slack).addScaledVector(UP, 0.24 * up + 0.10 * slack);
      for (let j = 0; j < 8; j++) { const w = j / 7, k = 1 - w; G[j].set(0, 0, 0).addScaledVector(H, k * k * k).addScaledVector(_c, 3 * k * k * w).addScaledVector(_d, 3 * k * w * w).addScaledVector(F, w * w * w); } const curl = clamp(l.k < 1 ? 1.6 : 1); G[8].copy(F).addScaledVector(l.toe, 0.075 * S).addScaledVector(UP, 0.004 * S); G[9].copy(F).addScaledVector(l.toe, 0.135 * S).addScaledVector(UP, 0.03 * S * curl);
      if (st > 0) for (let j = 1; j < JOINTS; j++) { const s = j / last, r = (0.10 + 1.02 * s) * S, w = 0.13 * S * sin(s * 5 + l.i * 2.1) * s; _t.set(H.x + O.x * r + O.z * w, mix(low, H.y, 1 - smooth(0, 0.32, s)) + 0.03 * S * max(0, sin(t * 7 + l.i * 1.9) - 0.75) * s, H.z + O.z * r - O.x * w); G[j].lerp(_t, min(1, st)); }
    }
    // hanging, or streaming behind it
    if (g < 1) {
      const v = go.length(), flare = (0.30 + 0.35 * clamp(1 - v * 0.6)) * (1 - 0.7 * n.gather) + 0.6 * n.spread, seg = LONG * S / last; _g.copy(H); _o.set(O.x * 0.75, -0.65, O.z * 0.75);
      for (let j = 0; j < JOINTS; j++) {
        const s = j / last; if (j) { _t.set(O.x * flare, -1 / (1 + 0.45 * v), O.z * flare).addScaledVector(go, -0.62 * (0.8 + 0.4 * l.own)); const w = 0.16 * sin(t * 1.5 + l.i * 2 - s * 3); _t.x += O.z * w; _t.z -= O.x * w; _t.normalize().lerp(_o, 1 - smooth(0, 0.4, s)).normalize(); _g.addScaledVector(_t, seg); _g.y = max(_g.y, low + 0.02 * S * s); } G[j].lerpVectors(_g, G[j], g);
      }
    }
    // drawn back to both sides, high and wide
    if (sp > 0) for (let j = 1; j < JOINTS; j++) { const s = j / last, a = this.turn + l.side * (1.45 + 0.36 * l.m + 0.30 * s), r = (0.26 + 1.12 * s) * S; _t.set(this.mid.x + sin(a) * r, H.y + (0.50 * sin(PI * min(1, s * 0.92)) + 0.10 * s - 0.10 * l.m * s) * S, this.mid.z + cos(a) * r); G[j].lerp(_t, sp * (1 - la)); }
    // and round, all of them at once, low over the sand
    if (la > 0) {
      const both = stroke.beat === 2, side = both ? l.side : stroke.beat ? -1 : 1, order = both ? l.m / 3 : (l.side > 0 ? l.m : 3 + (2 - min(2, l.m))) / 5, far = REACH * n.big * mix(0.5, 1, smooth(0, 0.22, stroke.k)) * (1 - 0.3 * smooth(0.9, 1, stroke.k)) * (1 - 0.07 * order);
      // where the last beat left it is not always where this one starts: it is flung there round behind its back
      const end = LASH_AT(clamp(stroke.k * 1.24 - 0.14 * order - 0.10)), arc = -side * HALF_ROUND * (both ? min(end, 0.12) : end); if (l.beat !== stroke.beat) { l.beat = stroke.beat; let d = la > 0.3 ? wrap(l.arc - arc) : 0; if (abs(d) > 1 && cos(arc + d / 2) > 0) d -= sign(d) * TAU; l.skew = d; } l.arc = arc + l.skew;
      for (let j = 1; j < JOINTS; j++) { const s = j / last, at = LASH_AT(clamp(stroke.k * 1.24 - 0.14 * order - 0.10 * s)), a = this.turn + l.skew - side * HALF_ROUND * (both ? min(at, 0.12) : at), r = mix(0.2 * S, far, s ** 0.9); _t.set(this.here.x + sin(a) * r, mix(H.y, low + 0.010 + 0.05 * S * order, smooth(0, 0.34, s)), this.here.z + cos(a) * r); G[j].lerp(_t, la); }
    }
  }
  // and where it is: each point of it on a spring to that, the further out the later. A foot that is down is exactly where it stands
  follow(l, h) {
    const { x, v, p, goal: G, was, len } = l, last = JOINTS - 1, S = this.unit * this.now.big, la = free(l.i) ? this.stroke.w : 0, lock = l.g * (1 - min(1, this.now.stun)) * (free(l.i) ? (1 - min(1, this.now.spread)) * (1 - la) : 1), low = this.ground + 0.010 * S; p[0].copy(G[0]); x[0].copy(G[0]); was[0].copy(G[0]);
    for (let j = 1; j < JOINTS; j++) {
      const s = j / last, w = mix(60, 15, s ** 0.7) * (1 + 2.2 * la), z = 0.62, wd = w * sqrt(1 - z * z), e = exp(-z * w * h), c = cos(wd * h), n = sin(wd * h) / wd; let lag = 0;
      for (let a = 0; a < 3; a++) { const q = XYZ[a], u = (G[j][q] - was[j][q]) / h, y = x[j][q] - was[j][q] + 2 * z * u / w, r = v[j][q] - u; x[j][q] = G[j][q] - 2 * z * u / w + e * (y * c + (r + z * w * y) * n); v[j][q] = u + e * (r * c - (z * w * r + w * w * y) * n); lag += (x[j][q] - G[j][q]) ** 2; }
      was[j].copy(G[j]); const most = (0.10 + 0.55 * s) * S * (1 - 0.4 * la), off = sqrt(lag); if (off > most) { x[j].sub(G[j]).multiplyScalar(most / off).add(G[j]); }
      const held = lock * smooth(0.25, 0.72, s); p[j].copy(x[j]).lerp(G[j], max(held, 0.6 * la)); if (held < 1) { len[j] = G[j].distanceTo(G[j - 1]); _t.subVectors(p[j], p[j - 1]); const d = _t.length() || 1e-6, m = clamp(d, len[j] * 0.75, len[j] * 1.18); if (m !== d) p[j].lerp(_t.multiplyScalar(m / d).add(p[j - 1]), 1 - held); } p[j].y = max(p[j].y, low);
    }
  }

  // --- and out to be drawn
  draw(dt) {
    const { now: n, want: W, uniforms: U, unit } = this, S = unit * n.big, M = U.uFrame.value.elements, J = this.joints, hurt = this.flash; _x.set(1, 0, 0).applyQuaternion(this.q); _y.set(0, 1, 0).applyQuaternion(this.q); _z.set(0, 0, 1).applyQuaternion(this.q); M[0] = _x.x * S; M[1] = _x.y * S; M[2] = _x.z * S; M[3] = _y.x * S; M[4] = _y.y * S; M[5] = _y.z * S; M[6] = _z.x * S; M[7] = _z.y * S; M[8] = _z.z * S;
    this.flash = max(0, this.flash - dt * 6); U.uMid.value.copy(this.mid); U.uFoot.value.copy(this.here); U.uUnit.value = S; U.uGround.value = this.ground; U.uFloor.value = this.floor; U.uBell.value.set(this.shut.x, this.drawn.x, n.stun, 0); U.uBend.value.set(this.bend.x.x, this.bend.z.x); U.uDrag.value.set(this.drag.x.x, this.drag.y.x, this.drag.z.x);
    const flicker = 1 - n.stun * (0.30 + 0.16 * sin(this.t * 23) * sin(this.t * 7.3)); U.uLight.value.x = this.glow * (1 - 0.92 * n.dim) * flicker * (0.94 + 0.06 * sin(this.t * 0.9)); U.uRibs.value = clamp(this.ribs) * (1 - n.pale); U.uFlash.value = hurt * hurt * 0.85; U.uGone.value = this.coast.selves ? n.pale : 0;
    // what it looks at, and its one lid: a slow blink, and none while it is about to strike
    const look = W.look || this.jelly; _a.subVectors(look, this.mid).addScaledVector(UP, 0.03); const far = _a.length() || 1; this.gaze.x.to(clamp(_a.dot(_x) / far * 1.5, -1, 1) * (1 - n.stun * 0.7), 20, 0.95, dt); this.gaze.y.to(clamp(_a.dot(_y) / far * 1.4, -1, 1) - 0.5 * n.stun - 0.6 * n.dim, 20, 0.95, dt);
    this.blink -= dt; if (this.blink < 0) this.blink = this.ribs > 0.05 || this.stroke.w > 0.1 ? 0.8 : 4.2 + 2.6 * abs(sin(this.t * 7.7)); const shut = this.blink < 0.24 ? sin(PI * this.blink / 0.24) : 0; n.lids = this.eased.lids.to(W.lids * (1 - 0.55 * n.stun) * (1 - n.dim), 22, 0.95, dt); U.uEye.value.set(this.gaze.x.x, this.gaze.y.x, clamp(n.lids * 0.86 * (1 - shut)), (1 - 0.9 * n.dim) * (1 - 0.3 * n.stun));
    for (const l of this.arms) {
      const hot = free(l.i) ? this.stroke.w * smooth(0.02, 0.16, this.stroke.k) * (1 - smooth(0.9, 1, this.stroke.k)) : 0; _t.subVectors(l.p[1], l.p[0]).normalize(); _b.set(cos(l.a + this.turn), 0.05, -sin(l.a + this.turn)); _b.addScaledVector(_t, -_b.dot(_t)).normalize();
      for (let j = 0; j < JOINTS; j++) {      // (the way across it is carried along it, so that no ring of it ever turns on the one before)
        const o = (l.i * 2 * JOINTS + j) * 4, q = o + JOINTS * 4, s = j / (JOINTS - 1), a = l.p[max(0, j - 1)], b = l.p[min(JOINTS - 1, j + 1)]; _t.subVectors(b, a); if (_t.lengthSq() > 1e-12) _t.normalize(); _c.copy(_b).addScaledVector(_t, -_b.dot(_t)); if (_c.lengthSq() > 1e-4) _b.copy(_c).normalize();
        J[o] = l.p[j].x; J[o + 1] = l.p[j].y; J[o + 2] = l.p[j].z; J[o + 3] = (0.029 * (1 - 0.62 * s) + 0.008 * (1 - s) ** 4) * S * (1 + 1.1 * hot * sin(PI * min(1, s * 1.1))); J[q] = _b.x; J[q + 1] = _b.y; J[q + 2] = _b.z; J[q + 3] = max(hot * smooth(0, 0.35, s), clamp(this.ribs) * 0.55 * (1 - smooth(0, 0.5, s)));
      }
    } this.tex.needsUpdate = true;
    const [A, B, C] = this.points; A.p.copy(this.mid).addScaledVector(_y, 0.17 * S); A.r = 0.29 * S; B.p.copy(this.mid).addScaledVector(_y, -0.06 * S); B.r = 0.24 * S; C.p.copy(this.mid).lerp(this.here, 0.55); C.r = 0.2 * S;
    const L = this.likeness; U.uLike.value.set(L.size, 0, L.lead.x, L.lead.y); const there = this.coast.selves, own = !there || n.pale < 0.999; U.uLike.value.y = there ? L.show * (1 - n.pale) : L.show; for (const q in this.meshes) this.meshes[q].visible = own; this.meshes.likeness.visible = own && L.show > 0.01; there?.guest(n.pale > 0.001 ? this : null);
  }
  dispose() { this.sleep(); this.holder.removeFromParent(); this.tex.dispose(); for (const m of Object.values(this.meshes)) { m.geometry.dispose(); m.material.dispose(); } }
}

// ------------------------------------------------------------------ the past selves
export class Selves {
  constructor(coast) {
    this.coast = coast; coast.selves = this; this.t = 0; const c = (n, d) => ({ value: lit(n, d) }), n = MANY + 1, [body, like] = selfShape();
    this.list = Array.from({ length: MANY }, () => ({ at: V(), face: 0, show: 0, side: 0, hot: 0, lean: 0, low: 0, down: 0, wrong: 0, flash: 0 }));
    // what each is doing, eased; the last is the first soldier, when it stands among them
    this.moving = Array.from({ length: n }, (_, i) => ({ own: i < MANY ? (i * 0.618 + 0.21) % 1 : 0.5, was: V(), go: V(), fresh: true, phase: 0, sx: 0, sz: 0, pitch: new Spring(), roll: new Spring(), low: new Spring(), gx: new Spring(), gy: new Spring(), fx: new Spring(), fy: new Spring(), fz: new Spring(), blink: 1 + i * 0.7, far: 0 })); this.order = Array.from({ length: n }, (_, i) => i); this.eye = V(0, 1, 0); this.host = null; this.guestRow = { at: null, face: 0, show: 0, side: 0, hot: 0, lean: 0, low: 0, down: 1, wrong: 0, flash: 0, like: null };
    this.uniforms = { ...coast.uniforms, uUnit: { value: unit() }, uFloor: { value: 0 }, uPale: c('farbell-pale', '#b4c0d4'), uPearl: c('farbell-pearl', '#dfe2ee'), uHot: { value: new THREE.Color(hostile('farbell')).convertSRGBToLinear() }, uTeal: c('jelly-color', '#2ff0c4'), uSelf: { value: new THREE.Vector4(...LOOK.nums('farbell-selves', [0.8, 0.24, 0.9, 0.9])) }, uDeepest: { value: V(1, 0, 0) } };
    this.rows = ['iAt', 'iPose', 'iHow', 'iWalk', 'iLike', 'iLook'].map((name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); a.name = name; return a; }); this.rows.push(Object.assign(new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), { name: 'iFling', usage: THREE.DynamicDrawUsage }));
    const many = (g) => { const q = new THREE.InstancedBufferGeometry(); q.index = g.index; for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); for (const a of this.rows) q.setAttribute(a.name, a); q.instanceCount = 0; return q; };
    this.holder = new THREE.Group(); this.holder.name = 'the past selves'; coast.root.add(this.holder);
    this.meshes = { bodies: meshOf('the past selves', many(body), this.uniforms, SELF_V, SELF_F, 1, { ...GHOST, transparent: true }), likenesses: meshOf('the past selves\' likenesses', many(like), this.uniforms, SELF_LIKE_V, SELF_LIKE_F, -1, { ...BELOW, side: THREE.DoubleSide }) };
    this.meshes.bodies.onBeforeRender = (r, s, camera) => { this.eye.setFromMatrixPosition(camera.matrixWorld); }; for (const m of Object.values(this.meshes)) { m.visible = false; this.holder.add(m); }
  }
  guest(soldier) { if (this.host && !soldier) { this.host = null; this.moving[MANY].fresh = true; } else this.host = soldier; }
  // one of them, dt later
  move(s, m, dt) {
    if (m.fresh || dt <= 0 || s.at.distanceTo(m.was) > 0.7) { if (m.fresh) { m.go.set(0, 0, 0); m.pitch.set(s.lean * 0.52); m.low.set(s.low); } m.was.copy(s.at); m.fresh = false; if (dt <= 0) return; }
    _a.subVectors(s.at, m.was); const step = hypot(_a.x, _a.z), stride = 0.105; m.was.copy(s.at); m.fx.to(clamp(-_a.x / dt * 0.22, -0.6, 0.6), 13, 0.65, dt); m.fy.to(clamp(-_a.y / dt * 0.34, -0.25, 1.15), 13, 0.65, dt); m.fz.to(clamp(-_a.z / dt * 0.22, -0.6, 0.6), 13, 0.65, dt); _b.copy(m.go); m.go.lerp(_a.multiplyScalar(1 / dt), 1 - exp(-20 * dt)); _b.subVectors(m.go, _b);
    m.phase = (m.phase + step / stride) % 1; const v = hypot(m.go.x, m.go.z); if (step > 1e-5 && v > 1e-3) { const k = 1 - exp(-step / 0.02), most = min(1, v / 0.05) * 0.62 * stride; m.sx += (m.go.x / v * most - m.sx) * k; m.sz += (m.go.z / v * most - m.sz) * k; }
    const sn = sin(s.face), cs = cos(s.face), fwd = m.go.x * sn + m.go.z * cs, side = m.go.x * cs - m.go.z * sn; m.pitch.v -= (_b.x * sn + _b.z * cs) * 1.6; m.roll.v += (_b.x * cs - _b.z * sn) * 1.6; if (s.flash > 0.95) m.pitch.v -= 60 * dt; m.pitch.to(s.lean * 0.52 + clamp(fwd * 0.16, -0.3, 0.3), 11 + 2 * m.own, 0.9, dt); m.roll.to(clamp(-side * 0.16, -0.3, 0.3) + 0.05 * (m.own - 0.5), 11, 0.9, dt); m.low.to(s.low, 16, 0.95, dt);
    _c.subVectors(this.coast.uniforms.uJ.value, s.at); _c.y -= 0.02; const l = _c.length() || 1; m.gx.to(clamp((_c.x * cs - _c.z * sn) / l * 1.5, -1, 1), 9, 0.95, dt); m.gy.to(clamp(_c.y / l * 1.4, -1, 1), 9, 0.95, dt); m.blink -= dt; if (m.blink < 0) m.blink = 5 + 4 * m.own;
  }
  write(o, s, m) {
    const [A, P_, H, W, L, K, F] = this.rows, i = o * 4, l = s.like, up = clamp(s.down); A.array[i] = s.at.x; A.array[i + 1] = s.at.y; A.array[i + 2] = s.at.z; A.array[i + 3] = s.face; P_.array[i] = clamp(s.show); P_.array[i + 1] = m.pitch.x * up; P_.array[i + 2] = m.low.x; P_.array[i + 3] = up; H.array[i] = s.side; H.array[i + 1] = clamp(s.hot); H.array[i + 2] = m.own; H.array[i + 3] = m.roll.x * up;
    W.array[i] = m.phase + m.own * 0.12; W.array[i + 1] = m.sx; W.array[i + 2] = m.sz; W.array[i + 3] = smooth(0.02, 0.09, abs(s.at.y - this.uniforms.uFloor.value)); F.array[o * 3] = m.fx.x; F.array[o * 3 + 1] = m.fy.x; F.array[o * 3 + 2] = m.fz.x;
    if (l) { L.array[i] = l.size; L.array[i + 1] = l.show; L.array[i + 2] = l.lead.x; L.array[i + 3] = l.lead.y; } else { const d = hypot(this.eye.x - s.at.x, this.eye.z - s.at.z) || 1, a = 0.25 * clamp(s.wrong); L.array[i] = mix(1, HUGE, clamp(s.wrong)); L.array[i + 1] = 1; L.array[i + 2] = (this.eye.x - s.at.x) / d * a; L.array[i + 3] = (this.eye.z - s.at.z) / d * a; }
    const shut = m.blink < 0.26 ? sin(PI * m.blink / 0.26) : 0; K.array[i] = m.gx.x; K.array[i + 1] = m.gy.x; K.array[i + 2] = up * 0.86 * (1 - shut); K.array[i + 3] = max(0, s.flash || 0);
  }
  update(dt) {
    this.uniforms.uFloor.value = this.coast.tide?.y ?? this.coast.land.at(0, 0); this.t += dt; const h = this.host, G = this.guestRow, { moving, order, list, eye } = this; if (h) { const n = h.now; Object.assign(G, { face: h.face, show: n.pale, hot: h.ribs, lean: h.want.lean, low: h.want.low, flash: h.flash, like: h.likeness }); G.at = h.at; G.side = -1 * n.pale; } else G.show = 0;
    let n = 0; for (let i = 0; i <= MANY; i++) { const s = i < MANY ? list[i] : G, m = moving[i]; if (!(s.show >= 0.01)) { m.fresh = true; continue; } this.move(s, m, dt); m.far = (eye.x - s.at.x) ** 2 + (eye.z - s.at.z) ** 2; let j = n++; while (j > 0 && moving[order[j - 1]].far < m.far) { order[j] = order[j - 1]; j--; } order[j] = i; }      // (the furthest first)
    for (let o = 0; o < n; o++) { const i = order[o]; this.write(o, i < MANY ? list[i] : G, moving[i]); }
    for (const m of Object.values(this.meshes)) { m.visible = n > 0; m.geometry.instanceCount = n; } if (n) for (const a of this.rows) a.needsUpdate = true;
  }
  sleep() { for (const s of this.list) s.show = 0; this.host = null; for (const m of Object.values(this.meshes)) m.visible = false; }
  dispose() { this.holder.removeFromParent(); if (this.coast.selves === this) this.coast.selves = null; for (const m of Object.values(this.meshes)) { m.geometry.dispose(); m.material.dispose(); } }
}
