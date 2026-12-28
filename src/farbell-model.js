// The first soldier's body (the Farbell, farbell.js), what the wet sand shows of it, and the past selves it fights beside.
//
// `Soldier` is the same kind of jelly as the player's (character.js SPECIES.nettle), the first of them, and what is left of it: half as big again (--farbell-size), a cracked bell of dark
// sea glass over something still lit, a dead eye with a scar through it and an ember far back in the other socket, nine jointed arms with claws that it stalks on, its bell hung low
// between their knees, and what is left of its mouth arms and its veil trailing after it. The fight sets straight, and nothing eases:
//   at (Vector3: what its arms stand on, or how high they hang when it is in the air), face (rad, as rotation.y goes), air (bool: off the ground)
//   ribs 0..1     the hot orange in its ribs and cracks, from the bottom up: the Tell of everything it does
//   likeness      { size (1: as big as itself; 8: huge), show 0..1, lead (Vector2, m: how far ahead of it its reflection falls) }
// and what it sets that the body follows:
//   want { lean -1..1 (back..forward), low 0..1, spread 0..1 (its arms out behind it, wide), gather 0..1 (drawn in, about to go), look (Vector3; null: the jelly), lids 0..1, stun 0..1, pale 0..1, dim 0..1, big (1; the fight's `look big` in its first two parts),
//          rage 0..1 (how near its end it is, 0 at first: more of its cracks open and leak, it breathes faster, crouches lower, leans at the jelly, and its arms twitch more often) }
//   lash(beat, k) each frame of a stroke, beat 0 left to right, 1 right to left, 2 both; k 0..1 (0: held back, coiled). The blow is at LASH_AT(k): how far round the arms have got
//   throwing(k)   each frame from the one a Shot leaves on; k 0..1
//   flash, wince(dir)   hurt; and `points` [{ p, r }], what hits it
// It is told nothing about walking: it steps by being moved, a foot that is down stays where it was put, and past a run it skims, its arms streaming behind; stopped hard, it catches
// itself on them and its bell swings on past. Its head turns to what it looks at first, and the body after it as the fight turns it. Springs are solved exactly and it is stepped at most
// 1/60 s at a time, so it moves alike at 24, 30 and 60 frames a second.
//
// Its likeness is two things. At its own size it is a reflection: itself, upside down under the floor. From about twice that on it is what it has become: a body of its own (`Great`), hung
// from the underside of the floor by nine great arms that reach and close by themselves, its face turned up at whoever looks down. Both are drawn right after the floor, only where the
// floor hides them, and broken by its glints and rings. Pale, among the past selves, the great one is still there, and is all that tells it from them.
//
// `Selves` are up to 14 pale jellies in one draw, and one more for what the sand shows of them. With want.pale at 1 the Soldier is not drawn: it is one more of them, by the same sums.
// Nothing here takes a light or casts a shadow map.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { CONFIG } from './config.js';
import { SPECIES, drawScale } from './character.js';
import { rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { RIPPLE } from './jungle-water.js';
import { hostile } from './vfx.js';

const { sin, cos, exp, min, max, sqrt, abs, hypot, floor, sign, atan2, PI } = Math, TAU = PI * 2, f = (x) => x.toFixed(4);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => max(a, min(b, x)), mix = (a, b, k) => a + (b - a) * k, wrap = (a) => atan2(sin(a), cos(a));
const XYZ = ['x', 'y', 'z'], _a = V(), _b = V(), _c = V(), _d = V(), _g = V(), _o = V(), _t = V(), _x = V(), _y = V(), _z = V(), UP = V(0, 1, 0), _q = new THREE.Quaternion(), _r = new THREE.Euler();
const NETTLE = SPECIES.nettle, R = NETTLE.R, P = [...NETTLE.profile].reverse(), CROWN = P[0][1] * R;     // (its own units: 1 is its height, 0 the middle of its bell's rim)
const ARMS = 9, SOFT = 7, GREAT = 9, ROWS = ARMS + SOFT + GREAT, JOINTS = 10;      // its walking arms; its mouth arms (4) and the strands of its veil (3); the arms of the great one; points along each
const LONG = 1.02, KNEE = 0.40;                           // how long a walking arm is (units), and how far along it bends
const STANDS = 0.56;                                      // how high a past self's rim is when it stands
const REACH = 0.65, HALF_ROUND = 1.45;                    // m: how far a lash goes out; rad: how far to each side
const MANY = 14, LEGS = 7;                                // the selves, and the arms of one
const HUGE = 9;                                           // how big a self's likeness is when it is the wrong one
const EYE = [0.112, 0.172, 0.086, 0.074];                 // its sockets: how far out, how high, and how wide and tall (half of it; units)
const SET = Math.atan2(EYE[0], 0.229);                     // rad: how far to each side its sockets look
const FACE = [0.122, 0.190, 0.080, 0.062];                // and those of the great one
const free = (i) => i !== 3 && i !== 5;                   // the two it stands on while the rest strike
const grown = (size) => smooth(2, 3.2, size), small = (size) => 1 - smooth(1.2, 2, size);           // how much of a likeness this big is the great one, and how much is still its own (never both: two bodies' triangles)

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
const INNER = 0, SHELL = 1, HAIR = 2, GROWN = 3, ARM = 4, SPOT = 5;
const profile = (t) => { const q = t * (P.length - 1), i = min(P.length - 2, floor(q)), k = q - i, at = (j, c) => P[clamp(j, 0, P.length - 1)][c], cr = (c) => { const a = i ? at(i - 1, c) : c ? at(1, 1) : -at(1, 0), b = at(i, c), d = at(i + 1, c), e = at(i + 2, c); return 0.5 * (2 * b + (d - a) * k + (2 * a - 5 * b + 4 * d - e) * k * k + (3 * b - a - 3 * d + e) * k * k * k); }; return [max(0, cr(0)) * R, cr(1) * R]; };
// the skin of its bell at (u, t), `out` over it: worn out of round, its crown sunk to one side, and in front the two sockets under a heavy brow
// (`way` -1: it hangs, and its brow is on the hem's side)
function skin(u, t, out = 0, deep = 1, eye = EYE, way = 1) {
  const a = u * TAU, [r, y] = profile(t), low = 1 - t; let k = r * (1 + (0.030 * sin(a * 3 + 1.1 + t * 2) + 0.022 * sin(a * 5 + t * 5)) * deep) + out, X = sin(a) * k + 0.030 * low * low * deep, Z = cos(a) * k, Y = y * (1 - 0.05 * deep * low * max(0, sin(a + 0.8))) + out * low;
  if (Z > 0 && deep) for (const s of [-1, 1]) {
    const e = (way > 0 ? (X - s * eye[0]) * cos(SET) - s * (Z - 0.229) * sin(SET) : X - s * eye[0]) / (eye[2] * 1.08), g = (Y - eye[1]) / (eye[3] * 1.08), d = e * e + g * g, over = (way * (Y - eye[1]) - eye[3] * 1.10 - 0.36 * (X * s - eye[0])) / 0.034, b = 0.036 * exp(-over * over - (e * 0.75) ** 2) - (way > 0 ? 0.040 * deep * exp(-d * d) - 0.011 * deep * exp(-(((sqrt(d) - 1.22) / 0.26) ** 2)) : 0.058 * deep * exp(-d * d)); X += sin(a) * b; Z += cos(a) * b;
  }
  return [X, Y, Z];
}
function maker() {
  const at = [], nor = [], part = [], put = (x, y, z, nx, ny, nz, kind, u, t, own = 0) => { at.push(x, y, z); nor.push(nx, ny, nz); part.push(kind, u, t, own); return at.length / 3 - 1; };
  const sheet = (ix, across, down, vertex) => { const from = at.length / 3; for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) vertex(i / across, j / down); for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) { const a = from + j * (across + 1) + i, b = a + across + 1; if (ix.round) ix.push(a, a + 1, b + 1, a, b + 1, b); else { if (j) ix.push(a, b + 1, a + 1); ix.push(a, b, b + 1); } } };
  // (`tight`: how much closer its columns stand in front, where the face is)
  const bell = (ix, kind, out, across, down, tight = 0, deep = 0, ...face) => sheet(ix, across, down, (q, t) => {
    const u = q - tight * sin(q * TAU) / TAU, e = 0.004, of = (u, t) => skin(u, t, out, deep, ...face), A = of(u, t), a = of(u - e, t), b = of(u + e, t), c = of(u, max(0, t - e)), d = of(u, min(1, t + e)), du = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), dt = V(d[0] - c[0], d[1] - c[1], d[2] - c[2]), n = t < 0.01 ? V(0, 1, 0) : dt.cross(du).normalize(); put(...A, n.x, n.y, n.z, kind, u, t);
  });
  const tube = (ix, sides, down, own) => { ix.round = true; sheet(ix, sides, down, (u, t) => put(u * TAU, t, own, 0, 1, 0, ARM, u, t, own)); ix.round = false; };
  const spot = (ix) => { const s = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => put(x, 0, z, 0, 1, 0, SPOT, 0, 0)); ix.push(s[0], s[2], s[1], s[0], s[3], s[2]); };
  const finish = (ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', at.attr ||= new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', nor.attr ||= new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aPart', part.attr ||= new THREE.Float32BufferAttribute(part, 4)); g.setIndex(ix); return g; };
  return { put, sheet, bell, tube, spot, finish };
}
function soldierShape() {
  const m = maker(), body = [], shell = [], arms = [], dark = [], random = rng(907);
  m.bell(body, INNER, -0.034, 30, 10, 0.4, 1.15); m.bell(shell, SHELL, 0, 40, 15, 0.45, 1);
  // the fringe at its hem: long torn strands of it, and gaps
  for (let k = 0; k < 44; k++) { const u = (k + 0.7 * random()) / 44; if (random() < 0.25) continue; const a = u * TAU, long = 0.05 + 0.22 * random() ** 3, w = 0.006 + 0.007 * random(), [r, y] = profile(1), i = [-1, 1].map((s) => m.put(sin(a) * r + cos(a) * s * w, y + 0.03, cos(a) * r - sin(a) * s * w, sin(a), 0, cos(a), HAIR, u, 0, k)), e = m.put(sin(a) * r * 1.05, y - long, cos(a) * r * 1.05, sin(a), 0, cos(a), HAIR, u, 1, k); body.push(i[0], i[1], e); }
  // what has grown on it: barnacles, thick on the crown's one side and along the hem; and what it was hit with, broken off in it
  const on = (u, t, high) => { const [x, y, z] = skin(u, t), [a, b, c] = skin(u, t, high); return [V(x, y, z), V(a - x, b - y, c - z).normalize()]; };
  const cone = (u, t, wide, high, tip, own, sides, tilt = 0) => { const [at, n] = on(u, t, 0.02); n.x += tilt * (random() - 0.5); n.y += tilt * random(); n.normalize(); const x = V(n.y, -n.x, 0.2).cross(n).normalize(), z = V().crossVectors(n, x), ring = (r, h, q) => Array.from({ length: sides }, (_, i) => { const a = i / sides * TAU, o = V().addScaledVector(x, cos(a)).addScaledVector(z, sin(a)), p = V().copy(at).addScaledVector(n, h).addScaledVector(o, r); return m.put(p.x, p.y, p.z, o.x, o.y, o.z, GROWN, i / sides, q, own); }), lo = ring(wide, -0.012, 0), hi = ring(wide * tip, high, 1); for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; body.push(lo[i], hi[j], lo[j], lo[i], hi[i], hi[j]); } if (tip > 0.2) { const c = V().copy(at).addScaledVector(n, high * 0.35), e = m.put(c.x, c.y, c.z, n.x, n.y, n.z, GROWN, 0, 0.2, 2); for (let i = 0; i < sides; i++) body.push(hi[i], e, hi[(i + 1) % sides]); } };
  for (let k = 0; k < 17; k++) { const near = k < 9; cone(near ? 0.14 + 0.16 * random() : 0.2 + 0.62 * random(), near ? 0.16 + 0.34 * random() : 0.80 + 0.13 * random(), 0.016 + 0.016 * random(), 0.003 + 0.007 * random(), 0.48, 0, 6, 0.2); }
  for (const [u, t, long, w] of [[0.80, 0.30, 0.21, 0.009], [0.835, 0.42, 0.10, 0.008], [0.62, 0.24, 0.27, 0.010]]) cone(u, t, w, long, 0.05, 1, 4, 0.9);
  for (let i = 0; i < ARMS; i++) m.tube(arms, 6, 17, i); for (let i = 0; i < SOFT; i++) m.tube(arms, 6, 19, ARMS + i); m.spot(dark);
  return { body: m.finish([...body, ...arms]), shell: m.finish(shell), likeness: m.finish([...dark, ...shell, ...arms]) };
}
// the great one: the four arms furthest off, its bell, and the five nearest over it (which arm is which row of the numbers is sorted every frame)
function greatShape() { const m = maker(), ix = []; m.spot(ix); for (let i = 0; i < GREAT; i++) { if (i === 4) m.bell(ix, SHELL, 0, 60, 26, 0.5, 1.2, FACE, -1); m.tube(ix, 7, 20, ARMS + SOFT + i); } return m.finish(ix); }
// a self: its arms first and its bell over them (it is drawn through, so nothing in it hides anything); the sand's picture of it is made of fewer
function selfShape() {
  const m = maker(), ix = [], like = []; for (let i = 0; i < LEGS; i++) m.tube(ix, 3, 8, i); m.bell(ix, SHELL, 0, 24, 9, 0.35, 0.5);
  for (let k = 0; k < 16; k++) { const a = (k + 0.5) / 16 * TAU, [r, y] = profile(1), w = 0.008, p = [-1, 1].map((s) => m.put(sin(a) * r * 0.98 + cos(a) * s * w, y + 0.02, cos(a) * r * 0.98 - sin(a) * s * w, sin(a), 0, cos(a), HAIR, k / 16, 0, k)), e = m.put(sin(a) * r, y - 0.06 - 0.13 * (k * 0.618 % 1) ** 2, cos(a) * r, sin(a), 0, cos(a), HAIR, k / 16, 1, k); ix.push(p[0], p[1], e); }
  m.spot(like); for (let i = 0; i < LEGS; i++) m.tube(like, 3, 4, i); m.bell(like, SHELL, 0, 14, 6, 0.3, 0.5);
  return [m.finish(ix), m.finish(like)];
}

// where its glass is cracked, over (u, t): how near the next crack is (1: on it), and how far gone it has to be before that one opens. Broken lines out from where it was hit, and the scar through its dead eye
let cracks = null;      // (one map, for all of them)
function crackMap() {
  if (cracks) return cracks;
  const W = 256, H = 128, data = new Uint8Array(W * H * 4).fill(0), random = rng(4111), ACROSS = 1.7, DOWN = 0.55, FAR = 0.04;
  const line = (u0, t0, u1, t1, o0, o1) => {
    const x0 = u0 * ACROSS, y0 = t0 * DOWN, dx = (u1 - u0) * ACROSS, dy = (t1 - t0) * DOWN, l = dx * dx + dy * dy || 1e-9, i0 = floor((min(x0, x0 + dx) - FAR) / ACROSS * W), i1 = Math.ceil((max(x0, x0 + dx) + FAR) / ACROSS * W), j0 = max(0, floor((min(y0, y0 + dy) - FAR) / DOWN * H)), j1 = min(H - 1, Math.ceil((max(y0, y0 + dy) + FAR) / DOWN * H));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = (i + 0.5) / W * ACROSS - x0, y = (j + 0.5) / H * DOWN - y0, k = clamp((x * dx + y * dy) / l), near = 1 - hypot(x - dx * k, y - dy * k) / FAR; if (near <= 0) continue; const o = (j * W + (i % W + W) % W) * 4, order = mix(o0, o1, k), was = data[o] / 255; if (near > was) { data[o] = near * 255; data[o + 1] = order * 255; } }
  };
  const run = (u, t, a, long, order, more) => { for (let left = long; left > 0; left -= 0.055) { a += (random() - 0.5) * 1.5; const s = 0.035 + 0.03 * random(), u1 = u + cos(a) * s / ACROSS, t1 = t + sin(a) * s / DOWN, o1 = min(1, order + 0.045); line(u, t, u1, t1, order, o1); if (more > 0 && random() < 0.34) run(u1, t1, a + (random() < 0.5 ? -1 : 1) * (0.7 + 0.6 * random()), left * 0.55, o1 + 0.05, more - 1); u = u1; t = t1; order = o1; if (t > 1.02 || t < 0.02) break; } };
  { let u = 0.045, t = 0.28; for (const [u1, t1] of [[0.058, 0.44], [0.050, 0.56], [0.068, 0.68], [0.060, 0.80], [0.082, 0.99]]) { line(u, t, u1, t1, 0, 0); u = u1; t = t1; } }
  for (const [u, t, n, long, order] of [[0.055, 0.46, 4, 0.30, 0.02], [0.93, 0.34, 5, 0.42, 0.12], [0.30, 0.42, 5, 0.5, 0.05], [0.56, 0.50, 6, 0.5, 0.0], [0.77, 0.66, 5, 0.42, 0.2], [0.16, 0.78, 4, 0.34, 0.3], [0.99, 0.80, 4, 0.30, 0.35]]) for (let i = 0; i < n; i++) run(u, t, (i + random() * 0.6) / n * TAU, long, order, 2);
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat); tex.wrapS = THREE.RepeatWrapping; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true; return cracks = tex;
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
// an arm, out of its row of numbers (uArms: where each point of it is and how thick, which way is across it and how hot): a smooth line through the points, and a skin round that.
// The ones it walks on are jointed; the soft ones are flat and ruffled, torn at the edge; the great ones have knuckles
const TUBE = /* glsl */`
uniform sampler2D uArms; varying float vHot; vec3 spine; float along;
vec4 joint(int i, int row) { return texelFetch(uArms, ivec2(clamp(i, 0, ${JOINTS - 1}), row), 0); }
void tubeAt(float turn, float s, int own) {
  float t = s * ${f(JOINTS - 1)}; int i = min(int(t), ${JOINTS - 2}); float k = t - float(i), k2 = k * k, k3 = k2 * k; vec4 a = joint(i - 1, own * 2), b = joint(i, own * 2), c = joint(i + 1, own * 2), d = joint(i + 2, own * 2); if (i == 0) a.xyz = 2.0 * b.xyz - c.xyz; if (i == ${JOINTS - 2}) d.xyz = 2.0 * c.xyz - b.xyz;
  vec3 at = 0.5 * (2.0 * b.xyz + (c.xyz - a.xyz) * k + (2.0 * a.xyz - 5.0 * b.xyz + 4.0 * c.xyz - d.xyz) * k2 + (3.0 * b.xyz - a.xyz - 3.0 * c.xyz + d.xyz) * k3), way = normalize((c.xyz - a.xyz) + 2.0 * (2.0 * a.xyz - 5.0 * b.xyz + 4.0 * c.xyz - d.xyz) * k + 3.0 * (3.0 * b.xyz - a.xyz - 3.0 * c.xyz + d.xyz) * k2 + vec3(0.0, 1e-6, 0.0));
  vec4 n0 = joint(i, own * 2 + 1), n1 = joint(i + 1, own * 2 + 1); vec3 n = mix(n0.xyz, n1.xyz, k); n = normalize(n - way * dot(n, way)); vec3 side = cross(way, n); float c_ = cos(turn), s_ = sin(turn), thick = mix(b.w, c.w, k), o = float(own); bool soft = own >= ${ARMS} && own < ${ARMS + SOFT};
  if (soft) { float ruff = sin(s * 17.0 + o * 2.1 + uT * 0.6) * abs(c_), torn = 0.70 + 0.30 * sin(s * 19.0 + o * 5.0 + sign(c_) * 1.7); thick *= smoothstep(1.02, 0.90, s); vN = normalize(n * c_ * 0.35 + side * s_ + n * 0.25 * ruff); vW = at + n * c_ * thick * torn + side * (s_ * 0.24 + 0.55 * ruff) * thick; }
  else { float knee = exp(-pow2((s - ${f(KNEE)}) / 0.065)) * 0.50 + exp(-pow2((s - 0.70) / 0.050)) * 0.35; thick *= (1.0 + knee) * smoothstep(1.005, 0.93, s); vN = n * c_ + side * s_; vW = at + vN * thick; }
  spine = at; along = s; vHot = mix(n0.w, n1.w, k);
}
`;
const SOLDIER = /* glsl */`${HEAD}${VARY}
attribute vec4 aPart;
uniform vec3 uMid, uFoot; uniform mat3 uFrame; uniform vec4 uBell, uLike; uniform vec2 uBend; uniform float uUnit, uGround;      // uBell: squeezed, drawn up, sagging, swollen
${TUBE}${MIRRORED}
vec3 bent(vec3 p) {
  float h = clamp(p.y / ${f(CROWN)}, -0.5, 1.0), low = 1.0 - max(h, 0.0); float a = atan(p.x, p.z);
  p.xz *= 1.0 - 0.34 * uBell.x * low * low + 0.16 * uBell.z * (0.4 + low) * (1.0 + 0.35 * sin(a * 5.0 + 1.0) * low); p.y = p.y * (1.0 + uBell.y) * (1.0 - 0.36 * uBell.z) - 0.05 * uBell.z * low * sin(a * 3.0); p.xz += uBend * low * low;
  return p;
}
void place() {
  vPart = aPart; vP = position; vHot = 0.0; vec3 p = position;
  if (aPart.x > 3.5 && aPart.x < 4.5) { tubeAt(position.x, aPart.z, int(aPart.w + 0.5)); return; }
  if (aPart.x > 4.5) { vN = vec3(0.0, 1.0, 0.0); vW = vec3(uMid.x + p.x * uUnit * 0.85, uFloor - 0.003, uMid.z + p.z * uUnit * 0.85); return; }
  if (aPart.x > 1.5 && aPart.x < 2.5) p.xz += uBend * aPart.z * 0.8 + vec2(sin(uT * 1.1 + aPart.w), cos(uT * 0.9 + aPart.w * 1.7)) * 0.012 * aPart.z;
  vN = normalize(uFrame * normal); vW = uMid + uFrame * bent(p); if (aPart.x > 1.5) vW.y = max(vW.y, uGround + 0.001);
}
`;
const BODY_V = `${SOLDIER}void main() { place(); vec4 mvPosition = viewMatrix * vec4(vW, 1.0);${TAIL}`;
const LIKE_V = `${SOLDIER}varying float vFar; void main() { place(); vFar = 0.0; if (aPart.x < 4.5) { vFar = clamp((vW.y - uFoot.y) / uUnit, 0.0, 1.0); vW = mirrored(vW, uFoot, uLike.x, uLike.zw); vN.y = -vN.y; } vec4 mvPosition = viewMatrix * vec4(vW, 1.0);${TAIL}`;

// (a socket is set in the round of its bell, and looks a little to its side. s: which one; p from its middle, or a way, in the socket's own axes)
const SOCKET = /* glsl */`
vec3 turned(vec3 p, float s) { return vec3(p.x * ${f(cos(SET))} - s * p.z * ${f(sin(SET))}, p.y, s * p.x * ${f(sin(SET))} + p.z * ${f(cos(SET))}); }
`;
const GLASS = /* glsl */`${SOCKET}
uniform vec3 uIvory, uGlass, uPearl, uHorn, uHot, uMid, uLate; uniform mat3 uFrame; uniform vec4 uLight; uniform float uRibs, uFlash, uGone, uRage; uniform vec4 uEye; uniform sampler2D uCracks;      // uLight: the inside, the outside, how frosted, the halo; uEye: which way it looks (x, y), how open, how much it burns
// a rib: 16 of them up its bell, and a little crooked
float ribAt(float u, float t) { float q = abs(fract(u * 16.0 + 0.10 * sin(t * 9.0 + floor(u * 16.0) * 2.4)) - 0.5) * 2.0; return smoothstep(0.70, 0.95, q) * smoothstep(0.02, 0.2, t); }
// a lamp seen across the flat: the further it is looked at from, the more of it is light
float farOff() { return smoothstep(0.7, 2.2, distance(cameraPosition, uMid)); }
// how full of the hot light it is this high up it: from the hem, with a ragged top
float fullAt(float u, float t) { return smoothstep(-0.05, 0.05, uRibs * 1.15 - (1.0 - t) - 0.09 * sin(floor(u * 16.0) * 2.7) * (1.0 - uRibs)) * step(0.001, uRibs); }
// its cracks: x how much of a crack is here, y the light that spills out round it. The further gone it is the more of them are open, and at a Tell they all are
vec2 crackSome(float u, float t, float wide, float less) { vec4 c = texture2D(uCracks, vec2(u, t)); float d = (1.0 - c.r) * 0.04, open = smoothstep(c.g - 0.10, c.g + 0.12, 0.14 + 0.80 * uRage + 0.35 * uRibs + 0.5 * uFlash - less) * step(0.02, c.r); return vec2(smoothstep(wide, wide * 0.35, d) * open, exp(-d * 75.0) * open * smoothstep(0.02, 0.3, c.r)); }
vec2 crackAt(float u, float t, float wide) { return crackSome(u, t, wide, 0.0); }
// a socket: a hole in the glass, with depth: what stands in it stands behind the hole, and moves against its edge as it is looked at from the side. e: where in it (1: its edge), v: the way to the eye, in its own axes; s: which one; way: 1 it stands on its hem, -1 it hangs
// gives what is seen there; a: how much of it is hole
vec3 socketAt(vec2 e, vec3 v, float s, float way, float size, vec3 day, vec3 warm, out float a) {
  float r = length(e * vec2(1.0, 1.0 + 0.12 * sin(e.x * 3.0))), slant = way * e.y - 0.50 * e.x * s; a = smoothstep(1.06, 0.88, r); if (a < 0.004) return vec3(0.0); vec2 in_ = e - v.xy / max(0.45, v.z) * size; float q = length(in_); vec3 c = vec3(0.004, 0.003, 0.004);
  // its wall, lit from the bell behind and by the day on the lower edge
  c += warm * 0.012 * smoothstep(0.55, 1.1, q) + day * 0.07 * smoothstep(0.7, 1.05, r) * smoothstep(0.2, -0.9, way * e.y);
  if (way > 0.0) c += (day * 0.34 + warm * 0.05) * smoothstep(0.55, 1.45, q) * (0.35 + 0.9 * texture2D(uNoise, in_ * 0.23 + s).r);
  if (s < 0.0) {
    // the ember: a slit of it, narrow, that opens as it is about to strike. All of the hole glows round it
    vec2 g = in_ - uEye.xy * vec2(0.36, 0.26); g.y -= 0.42 * g.x * s * way; float open = mix(0.16, 0.62, uEye.z), d = length(g * vec2(1.0, 1.0 / open)), burn = uEye.w * (0.9 + 0.1 * sin(uT * 9.0) * sin(uT * 23.0));
    c += uHot * burn * (0.09 * exp(-q * q * 1.7) + 1.3 * smoothstep(0.75, 0.25, d)) + vec3(1.0, 0.66, 0.30) * burn * (2.2 * smoothstep(0.42, 0.05, d)) * smoothstep(0.02, 0.15, uEye.z + uEye.w * 0.1);
  } else {
    // the dead one: clouded, sunk, and split
    vec2 g = in_ * 1.12 - vec2(0.05, 0.10 * way); float d = length(g); vec3 n = vec3(g, sqrt(max(0.0, 1.0 - d * d))); float cloud = texture2D(uNoise, g * 0.35 + 0.31).r, split = abs(g.x + 0.10 * sin(g.y * 7.0) + 0.05 * sin(g.y * 17.0)); vec3 ball = uPearl * day * (0.10 + 0.75 * pow2(cloud) * n.z) * (0.4 + 0.6 * smoothstep(-0.9, 0.6, way * -g.y + 0.4)); ball *= smoothstep(0.03, 0.13, split); ball += uHot * smoothstep(0.10, 0.0, split) * (0.10 + 0.9 * uRage + 1.2 * uRibs) * uEye.w; c = mix(c, ball, smoothstep(0.92, 0.72, d));
  }
  // under a heavy brow, low toward the middle of its face
  c *= smoothstep(1.02, 0.30, slant); return c;
}
`;
const BODY_F = /* glsl */`${PIXEL}${VARY}varying float vHot;${GLASS}
// what is inside its bell, seen along d from p (its own axes): a light that is nearly out, and before and behind it the dark lobes of it and threads, that come along a moment late
vec3 inside(vec3 p, vec3 d, float live) {
  vec3 heart = vec3(0.012, 0.165, -0.02) + uLate * 0.6, q = p + d * max(0.0, dot(heart - p, d)); float r = distance(q, heart), beat = 0.86 + 0.14 * sin(uT * (1.6 + 2.4 * uRage)); vec3 c = mix(uHot * 0.55, uIvory, exp(-r * r * 260.0)) * live * beat * (1.25 * exp(-r * r * 170.0) + 0.24 * exp(-r * r * 26.0));
  for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708 + 0.5; vec3 at = vec3(cos(a) * 0.105, 0.135 + 0.03 * sin(a * 3.0), sin(a) * 0.105) + uLate, m = p + d * max(0.0, dot(at - p, d)) - at; float l = length(m * vec3(1.0, 1.35, 1.0)), lobe = smoothstep(0.066, 0.040, l) * (1.0 - 0.8 * smoothstep(0.030, 0.012, l)); c = mix(c, c * 0.10 + uHot * 0.05 * live, lobe * 0.85); }
  float a = atan(q.x, q.z), thread = smoothstep(0.035, 0.0, abs(texture2D(uNoise, vec2(a * 0.42 + uLate.x * 2.0, q.y * 1.6 - uT * 0.006)).g - 0.5)); return c * (1.0 - 0.65 * thread);
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN); bool within = dot(n, v) < 0.0; if (within) n = -n; float nv = max(0.0, dot(n, v)), rim = pow2(1.0 - nv), kind = vPart.x, u = vPart.y, t = vPart.z; vec4 grain = texture2D(uNoise, vec2(u * 3.0 + vPart.w * 0.37, t * 1.3));
  if (uGone > 0.001 && uGone * 1.1 > grain.r * 0.6 + grain.b * 0.5) discard;
  vec3 sky = mix(uUnder, uSky, 0.5 + 0.5 * n.y), day = sky * 0.55 + uMoon * 0.5 * pow2(0.5 + 0.5 * dot(n, uMoonDir)), c; float live = uLight.x * (1.0 + 0.5 * farOff()); vec3 wet = normalize(vec3(uMoonDir.x, 0.45, uMoonDir.z)); float shine = pow(max(0.0, dot(reflect(-v, n), wet)), 22.0);
  if (kind < 0.5) {
    vec3 d = normalize(-v * uFrame); float rib = ribAt(u, t), full = fullAt(u, t), hem = smoothstep(0.90, 0.99, t);
    c = within ? uIvory * uHot * live * 0.10 : inside(vP, d, live); c = c * (1.0 - 0.80 * rib) + uGlass * day * 0.03 + uIvory * live * hem * 0.10;
    { float own = floor(u * 16.0 + 0.5), left = step(0.55, fract(own * 0.618 + 0.2)) * smoothstep(-0.7, 0.4, sin(uT * (0.7 + fract(own * 0.37)) + own * 2.0) + 0.5 * sin(uT * 13.0 + own)); c += (uIvory * 0.35 + uHot * 0.5) * live * 0.55 * rib * left * t * t * (1.0 - full); }      // (a few of them still light, and flicker)
    c += uHot * full * (0.10 + 1.9 * rib + 0.9 * hem) + vec3(1.0, 0.65, 0.3) * full * rib * 0.35; c += uHot * 1.3 * full * smoothstep(0.88, 1.0, 1.0 - abs(uRibs * 1.15 - (1.0 - t)) * 3.0) * (1.0 - uRibs);
  } else if (kind > 3.5 && vPart.w < ${f(ARMS - 0.5)}) {
    // an arm it walks on: worn glass over something dark, pale where the joints rub, black horn at the claw
    float knee = exp(-pow2((t - ${f(KNEE)}) / 0.05)) + 0.7 * exp(-pow2((t - 0.70) / 0.04)), claw = smoothstep(0.76, 0.90, t), plate = 0.5 + 0.5 * sin(t * 74.0 + vPart.w), worn = smoothstep(0.45, 0.72, grain.g);
    c = mix(uHorn, uGlass, 0.16 + 0.34 * worn * (1.0 - claw) + 0.45 * knee) * day * (0.55 + 0.45 * smoothstep(0.1, 0.5, plate)) + uIvory * day * 0.55 * rim * (1.0 - 0.6 * claw) + uMoon * shine * (0.35 + 0.5 * claw);
    float vein = smoothstep(0.05, 0.0, abs(grain.r - 0.5 + 0.12 * sin(t * 21.0 + u * 6.28))) * (1.0 - claw), split = smoothstep(0.050 * (1.0 - t), 0.0, abs(fract(u + 0.5 + 0.09 * sin(t * 11.0 + vPart.w * 2.0) + 0.05 * sin(t * 31.0 + vPart.w)) - 0.5)) * smoothstep(0.38, 0.55, grain.b); c += uHot * (vein * (0.10 + 0.5 * uRage + 0.6 * vHot) + split * 3.2 * vHot); c *= mix(0.35, 1.0, smoothstep(0.0, 0.16, t));
    c = mix(c, uHot * (0.85 + 1.3 * rim) + vec3(1.0, 0.75, 0.42) * 0.35 * nv, smoothstep(0.55, 1.0, vHot) * (0.55 + 0.35 * smoothstep(0.2, 0.6, plate)));
  } else if (kind > 3.5) {
    // what is left of its mouth arms, and its veil: rags, thin enough for the light in it to come through at the root
    float k = 1.0 - t, hole = grain.b * 0.6 + grain.r * 0.4; if (t > 0.35 && hole < 0.36 * smoothstep(0.3, 1.0, t)) discard; c = mix(uHorn, uGlass, 0.35 + 0.45 * rim) * day * (0.55 + 0.7 * hole) + uIvory * live * 0.16 * k * k * (0.4 + rim) + uHot * (0.10 + 0.25 * uRibs + 0.3 * uRage) * k * k * 0.7 * (0.3 + rim) + uHot * 1.6 * (uRibs + 0.3 * uRage) * k * smoothstep(0.035, 0.0, abs(grain.r - 0.5));
  } else if (kind > 2.5) {
    // grown on it, or left in it: chalk with a black mouth; a splinter of black glass
    c = vPart.w > 1.5 ? vec3(0.004) : vPart.w > 0.5 ? uHorn * day * 0.45 + uMoon * shine * 0.6 + uHot * 0.5 * smoothstep(0.25, 0.0, t) * (0.25 + uRage + uRibs) : mix(uGlass, uPearl, 0.5) * day * (0.9 + 0.9 * t) * (0.55 + 0.45 * smoothstep(0.2, 0.6, abs(fract(u * 6.0) - 0.5) * 2.0));
  } else { float k = 1.0 - 0.75 * t; c = mix(uHorn, uGlass, 0.5) * day * 0.8 + uIvory * live * k * 0.10 + uHot * k * 0.9 * smoothstep(0.0, 0.25, uRibs); }
  gl_FragColor = vec4(mix(c, vec3(1.5, 1.05, 0.75), uFlash * (kind < 0.5 ? 0.8 : 0.30 * (1.0 - t))), 1.0);${OUT}}`;
const SHELL_F = /* glsl */`${PIXEL}${VARY}varying float vHot;${GLASS}
// how near it is to one of its chips: bites out of the hem
float hemAt(float u) { float a = texture2D(uNoise, vec2(u * 2.0, 0.17)).r, b = texture2D(uNoise, vec2(u * 7.0, 0.63)).g; return 1.0 - 0.26 * smoothstep(0.54, 0.74, a) - 0.10 * smoothstep(0.52, 0.62, b); }
void main() {
  #include <logdepthbuf_fragment>
  float u = vPart.y, t = vPart.z, hem = hemAt(u) - t; if (hem < 0.0) discard;
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN), own = normalize(v * uFrame); vec4 broad = texture2D(uNoise, vec2(u * 2.0, t * 0.7)), fine = texture2D(uNoise, vec2(u * 9.0, t * 3.4)); float far = farOff();
  if (uGone > 0.001 && uGone * 1.1 > broad.r * 0.6 + fine.b * 0.5) discard;
  n = normalize(n + (vec3(fine.r, broad.g, fine.g) - 0.5) * 0.7 * uLight.z); float nv = abs(dot(n, v)), rim = pow2(1.0 - nv), rib = ribAt(u, t), full = fullAt(u, t);
  // smoked glass: clouded, thin here and there; salt has dried on it, thickest at the crown; long scratches catch the sky
  float thin = smoothstep(0.50, 0.70, broad.r), salt = smoothstep(0.50, 0.78, fine.b * 0.28 + broad.a * 0.72 + 0.16 * smoothstep(0.55, 0.0, t) + 0.10 * smoothstep(0.12, 0.0, hem)), scratch = 0.0;
  for (int i = 0; i < 3; i++) { float q = float(i), a = 0.5 + q * 1.9; vec2 s = vec2(vP.x + vP.z * (0.3 - 0.2 * q), vP.y) * mat2(cos(a), sin(a), -sin(a), cos(a)); scratch = max(scratch, smoothstep(0.006, 0.0, abs(fract(s.x * 1.7 + q * 0.31 + 0.02 * broad.g) - 0.5) / 1.7) * smoothstep(0.42, 0.6, texture2D(uNoise, vec2(s.y * 1.3 + q * 0.2, q * 0.21)).a)); }
  vec3 sky = mix(uUnder, uSky, 0.5 + 0.5 * n.y), day = sky * 0.6 + uMoon * 0.75 * pow2(0.5 + 0.5 * dot(n, uMoonDir)), warm = uIvory * uLight.x * (1.0 + 0.4 * far); float edge = smoothstep(0.05, 0.0, hem);
  vec3 c = mix(uHorn, uGlass, 0.22 + 0.25 * thin) * day * uLight.y * (0.55 + 0.4 * broad.g) + uGlass * day * uLight.y * (0.75 * rim + 0.8 * scratch + 0.5 * edge) + mix(uGlass, uPearl, 0.6) * day * salt * 0.75 + warm * (0.05 * thin + 0.10 * rim * smoothstep(0.4, 1.0, t)); float a = clamp(0.50 - 0.34 * thin * (1.0 - salt) + 0.45 * rim + 0.55 * salt + 0.35 * scratch + 0.5 * edge + 0.22 * rib, 0.0, 0.96);
  float shine = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(uMoonDir.x, 0.45, uMoonDir.z)))), 26.0); c += uMoon * shine * 0.9 * (1.0 - 0.7 * salt); a = max(a, shine * 0.6);
  // where the light gets out: through its ribs from below, and through every crack that has opened
  c = mix(c, uHot * (0.35 + 1.5 * rib), 0.55 * full * (0.35 + 0.65 * rib)); vec2 crack = crackAt(u, t, 0.0042 + 0.0050 * far); float leak = (0.55 + 0.7 * uRage + 1.3 * uRibs + 1.6 * uFlash) * (0.8 + 0.2 * sin(uT * (2.0 + 3.0 * uRage) + u * 20.0)) * (1.0 - 0.9 * step(uLight.x, 0.12));
  c = mix(c, uHorn * 0.05, crack.x * 0.6); c += uHot * leak * (1.7 * crack.x + 0.34 * crack.y) + vec3(1.0, 0.6, 0.25) * leak * 0.5 * crack.x * crack.x; a = max(a, max(crack.x, crack.y * 0.5));
  for (int i = 0; i < 2; i++) {
    float s = i == 0 ? -1.0 : 1.0, hole; if (vP.z < 0.0) break; vec2 e = turned(vP - vec3(s * ${f(EYE[0])}, ${f(EYE[1])}, 0.229), s).xy / vec2(${f(EYE[2])}, ${f(EYE[3])}); vec3 eye = socketAt(e, turned(own, s), s, 1.0, 0.42, day, warm, hole); float r = length(e);
    c *= 1.0 - 0.55 * smoothstep(1.75, 1.0, r) * smoothstep(-0.2, 0.7, e.y - 0.5 * e.x * s); c += (mix(uGlass, uPearl, 0.5) * day * 0.42 * (0.4 + 0.9 * fine.r)) * smoothstep(0.20, 0.0, abs(r - 1.13)) * (0.35 + 0.65 * smoothstep(0.5, -0.8, e.y)); a = max(a, 0.75 * smoothstep(0.24, 0.0, abs(r - 1.13))); c = mix(c, eye, hole); a = max(a, hole); if (i == 0) { c += uHot * uEye.w * (0.10 + 0.55 * far) * exp(-r * r * 0.9) * (0.4 + 0.6 * uEye.z); a = max(a, 0.5 * exp(-r * r * 0.9)); }
  }
  c = mix(c, vec3(1.8, 1.4, 1.1), uFlash * (0.30 + 0.5 * rim)); a = mix(a, 1.0, uFlash * 0.5);
  gl_FragColor = vec4(c, 1.0);${OUT}gl_FragColor.rgb *= a; gl_FragColor.a = a; }`;
// its reflection, as long as that is no bigger than it is
const LIKE_F = /* glsl */`${PIXEL}${VARY}varying float vHot, vFar;${GLASS}${HELD}uniform vec4 uLike;
void main() {
  #include <logdepthbuf_fragment>
  float show = uLike.y, a; vec3 c;
  if (vPart.x > 4.5) { a = 0.62 * exp(-dot(vP.xz, vP.xz) * 5.5) * show * smoothstep(1.0, 0.8, length(vP.xz)) * uDeepest.x; gl_FragColor = vec4(0.0, 0.0, 0.0, a); return; }
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN); float nv = abs(dot(n, v)), rim = pow2(1.0 - nv), u = vPart.y, t = vPart.z, held = heldAt(vW, vFar, uLike.x) * show, live = 0.12 + 0.88 * uEye.w;
  if (vPart.x > 3.5) { c = mix(uHorn, uGlass, 0.25 + 0.5 * rim) * uSky * 0.55; c = mix(c, uHot * 0.5, vHot * 0.8); a = 0.80; }
  else {
    float rib = ribAt(u, t); vec2 crack = crackAt(u, t, 0.009); c = mix(uHorn, uGlass, 0.2 + 0.6 * rim) * uSky * 0.5 + uHot * live * (0.05 + 0.5 * crack.x * (0.5 + uRage)); c = mix(c, uHot * (0.10 + 0.6 * rib + 0.2 * rim), fullAt(u, t) * 0.85); a = 0.80 + 0.15 * rim;
    if (vP.z > 0.0) for (int i = 0; i < 2; i++) { float s = i == 0 ? -1.0 : 1.0, r = length((vP.xy - vec2(s * ${f(EYE[0])}, ${f(EYE[1])})) / vec2(${f(EYE[2])}, ${f(EYE[3])})); c = mix(c, vec3(0.003), smoothstep(1.15, 0.8, r)); c += (i == 0 ? uHot * 1.2 : uPearl * 0.10) * uEye.w * smoothstep(0.6, 0.1, r); }
  }
  a *= held; gl_FragColor = vec4(c, 1.0);${OUT}gl_FragColor.rgb *= a; gl_FragColor.a = a; }`;
const HALO_V = /* glsl */`${HEAD}uniform vec3 uMid; uniform float uUnit; varying vec2 vAt; varying float vUp; uniform float uFloor; void main() { vAt = position.xy * 2.0; vec4 mvPosition = viewMatrix * vec4(uMid + vec3(0.0, 0.17 * uUnit, 0.0), 1.0); mvPosition.xy += position.xy * uUnit * (1.45 + 0.55 * smoothstep(0.7, 1.9, -mvPosition.z)); vUp = (inverse(viewMatrix) * mvPosition).y - uFloor;${TAIL}`;
const HALO_F = /* glsl */`${PIXEL}${GLASS}varying vec2 vAt; varying float vUp; void main() {
  #include <logdepthbuf_fragment>
  float r = length(vAt), k = 1.25 * pow(max(0.0, 1.0 - r), 2.8) * uLight.w * uLight.x * smoothstep(0.0, 0.05, vUp) * (1.0 - uGone); if (k < 0.002) discard; gl_FragColor = vec4(mix(mix(uIvory * uIvory, uHot, 0.35 + 0.4 * uRage), uHot * 1.8, 0.85 * smoothstep(0.0, 0.8, uRibs)) * k, 1.0);${OUT}gl_FragColor.a = 0.0; }`;

// what it has become. uDeepMid, uDeepFrame: where its hem's middle is and how it lies; uDeep: how much of it there is, how it breathes, how hot it is (0: smoldering, 1: about to strike), how big (m)
const GREAT_V = /* glsl */`${HEAD}${VARY}
attribute vec4 aPart; uniform vec3 uDeepMid, uFoot; uniform mat3 uDeepFrame; uniform vec4 uDeep; uniform float uFloor;
${TUBE}
void main() {
  vPart = aPart; vP = position; vHot = 0.0; float K = uDeep.w; vec3 p = position;
  if (aPart.x > 4.5) { vN = vec3(0.0, 1.0, 0.0); vW = vec3(mix(uFoot.x, uDeepMid.x, 0.6) + p.x * K * 0.95, uFloor - 0.003, mix(uFoot.z, uDeepMid.z, 0.6) + p.z * K * 0.95); }
  else {
    if (aPart.x > 3.5) tubeAt(position.x, aPart.z, int(aPart.w + 0.5));
    else { float low = 1.0 - clamp(p.y / ${f(CROWN)}, 0.0, 1.0); p.xz *= 1.0 + (0.05 + 0.07 * uDeep.y) * low * low + 0.05 * low * low * low * sin(atan(p.x, p.z) * 8.0 + uT * 0.4); p.y *= 1.0 - 0.04 * uDeep.y; vN = normalize(uDeepFrame * normal); vW = uDeepMid + uDeepFrame * p; }
    float w = (uFloor - vW.y) * 5.0; vW.xz += (vec2(sin(w * 1.7 + uT * 0.9 + vW.x * 3.0), sin(w * 1.3 - uT * 0.8 + vW.z * 3.0)) * 0.7 + vec2(sin(w * 4.1 - uT * 1.7), cos(w * 3.7 + uT * 1.4)) * 0.3) * 0.009 * K; vW.y = min(vW.y, uFloor - 0.004);
  }
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0);${TAIL}`;
const GREAT_F = /* glsl */`${PIXEL}${VARY}varying float vHot;${GLASS}${RIPPLE}
uniform vec3 uAbyss, uDeepMid; uniform mat3 uDeepFrame; uniform vec4 uDeep, uDeepLook; uniform vec3 uDeepEye; uniform float uFloor;      // uDeepLook: how solid, how light its edges, how bright its embers smolder, how bright they burn
void main() {
  #include <logdepthbuf_fragment>
  // the place on the floor it is seen through: the water's long glints lie over it, and every ring that goes by breaks it
  vec3 look = vW - cameraPosition; float s_ = (uFloor - cameraPosition.y) / min(-1e-4, look.y), deep = uFloor - vW.y; vec2 on = cameraPosition.xz + look.xz * s_, way = normalize(look.xz + 1e-5), l = vec2(dot(on, vec2(-way.y, way.x)), dot(on, way)); vec3 wave = rippleAt(on);
  float glint = smoothstep(0.52, 0.72, texture2D(uNoise, l * vec2(0.55, 3.4) + vec2(uT * 0.010, uT * 0.016)).g * 0.6 + texture2D(uNoise, l * vec2(1.2, 9.0) - uT * 0.013).r * 0.4), held = uDeep.x * smoothstep(3.1, 2.3, length(on)) * (1.0 - 0.62 * glint) * mix(0.70, 1.0, exp(-deep * 0.9)) * (1.0 - 0.45 * smoothstep(0.30, 0.12, -normalize(look).y)) * (1.0 - clamp(length(wave.xy) * 1.6, 0.0, 0.7));
  if (vPart.x > 4.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.55 * exp(-dot(vP.xz, vP.xz) * 3.2) * smoothstep(1.0, 0.7, length(vP.xz)) * held); return; }
  vec3 v = -normalize(look), n = normalize(vN); float u = vPart.y, t = vPart.z, sink = exp(-deep * 0.55), burn = uDeep.z, a = uDeepLook.x; bool within = !gl_FrontFacing; if (within && vPart.x > 3.5) discard;
  // from over it one looks in at its open hem, at the inside of its far wall; from anywhere else that is behind the rest of it
  if (within) { vec3 eye = (cameraPosition - uDeepMid) * uDeepFrame / (uDeep.w * uDeep.w), to = vP - eye; float s = (-0.015 - eye.y) / (abs(to.y) < 1e-4 ? 1e-4 : to.y); if (s < 0.0 || s > 1.0 || length((eye + to * s).xz) > ${f(R * 1.06)}) discard; n = -n; }
  vec4 grain = texture2D(uNoise, vec2(u * 3.0 + vPart.w * 0.37, t * 1.1)), fine = texture2D(uNoise, vec2(u * 11.0 + vPart.w, t * 4.0)); n = normalize(n + (vec3(fine.r, grain.g, fine.g) - 0.5) * 0.55);
  float nv = max(0.0, dot(n, v)), rim = pow(1.0 - nv, 2.4); vec3 sky = mix(uUnder, uSky, 0.5 + 0.5 * n.y), c = uAbyss * (0.35 + 0.65 * n.y * n.y * step(0.0, n.y)) + sky * uDeepLook.y * (0.55 * rim * (0.35 + 0.9 * grain.b) + 0.16 * max(0.0, n.y) * grain.g); c += uMoon * pow(max(0.0, dot(reflect(-v, n), normalize(vec3(uMoonDir.x, 0.8, uMoonDir.z)))), 24.0) * 0.45 * uDeepLook.y;
  float smolder = smoothstep(0.42, 0.66, texture2D(uNoise, vec2(u * 2.3 + vPart.w * 0.21, t * 0.8 + uT * 0.021)).r) * (0.7 + 0.3 * sin(uT * 0.8 + u * 12.0)), hot = uDeepLook.z * smolder * (0.6 + 0.8 * uRage) + uDeepLook.w * burn;
  if (vPart.x > 3.5) {
    float knee = exp(-pow2((t - ${f(KNEE)}) / 0.05)) + 0.8 * exp(-pow2((t - 0.70) / 0.04)), seam = smoothstep(0.86, 0.99, sin(t * 58.0 + vPart.w * 2.0)) * (1.0 - smoothstep(0.7, 0.85, t)), vein = smoothstep(0.055 * (1.0 - t), 0.0, abs(fract(u + 0.5 + 0.09 * sin(t * 11.0 + vPart.w * 2.0) + 0.05 * sin(t * 31.0 + vPart.w)) - 0.5)) * smoothstep(0.38, 0.55, grain.b);
    a *= smoothstep(0.015, 0.13, t); c *= 0.65; c += sky * uDeepLook.y * 0.14 * knee * grain.g; c += uHot * hot * (1.1 * vein + 0.12 * seam) * (1.0 - 0.7 * t); c = mix(c, uAbyss * 0.6 + uMoon * 0.5 * pow(max(0.0, dot(reflect(-v, n), normalize(vec3(uMoonDir.x, 0.8, uMoonDir.z)))), 40.0) + sky * 0.35 * rim, smoothstep(0.76, 0.88, t));
  } else {
    float q = abs(fract(u * 16.0 + 0.10 * sin(t * 9.0 + floor(u * 16.0) * 2.4)) - 0.5) * 2.0, groove = smoothstep(0.80, 0.985, q) * smoothstep(0.02, 0.2, t), ridge = smoothstep(0.75, 0.2, q); vec2 crack = crackSome(u, t, 0.0022 + 0.0100 * pow2(smoothstep(0.30, 0.70, grain.g)), 0.02 + 0.26 * smoothstep(0.55, 0.15, t)) * (0.45 + 0.9 * fine.r); groove *= smoothstep(0.12, 0.55, t) * smoothstep(0.30, 0.52, grain.b + 0.18 * t); float hem = smoothstep(0.93, 1.0, t - 0.06 * smoothstep(0.5, 0.7, fine.g)); a *= smoothstep(1.02, 0.90, t + 0.10 * (fine.g - 0.3));
    c *= 0.55 + 0.6 * ridge; c += smoothstep(0.02, 0.42, t) * uHot * hot * (1.15 * groove * (0.25 + 0.75 * t) + 0.95 * crack.x + 0.16 * crack.y + 0.5 * hem) + vec3(1.0, 0.55, 0.2) * burn * 0.25 * (groove + crack.x); c += sky * uDeepLook.y * 0.35 * smoothstep(0.60, 0.72, fine.b * 0.5 + grain.a * 0.5) * nv;
    if (within) { float in_ = 1.0 - t; c = c * 0.30 + uHot * (0.05 + 0.35 * hot) * in_ * in_ * (0.4 + 0.9 * smolder) + uIvory * uHot * (0.25 + 0.9 * burn) * exp(-t * t * 14.0); }
    vec3 own = normalize(v * uDeepFrame); for (int i = 0; i < 2 && !within; i++) {
      float s = i == 0 ? -1.0 : 1.0, hole; if (vP.z < 0.0) break; vec2 e = (vP.xy - vec2(s * ${f(FACE[0])}, ${f(FACE[1])})) / vec2(${f(FACE[2])}, ${f(FACE[3])}); vec3 eye = socketAt(e, own, s, -1.0, 0.22, sky * uDeepLook.y, uHot * (0.4 + burn), hole); float r = length(e);
      c *= 1.0 - 0.75 * smoothstep(1.9, 1.0, r); c += sky * uDeepLook.y * 0.30 * (0.3 + 1.2 * grain.g) * smoothstep(0.30, 0.0, abs(r - 1.12)) * smoothstep(-0.2, 0.8, e.y); c = mix(c, eye * (1.0 + 0.8 * burn), hole); if (i == 0) c += uHot * uEye.w * (0.05 + 0.10 * burn) * exp(-r * r * 0.9);
    }
  }
  c *= mix(0.45, 1.0, sink); c += uSky * wave.z * 0.10; a *= held; gl_FragColor = vec4(c, 1.0);${OUT}gl_FragColor.rgb *= a; gl_FragColor.a = a; }`;

// a self, by itself: where every point of it is comes out of its row of numbers, so 15 of them cost one draw
const SELF = /* glsl */`${HEAD}${VARY}
attribute vec4 aPart, iAt, iPose, iHow, iWalk, iLike, iLook, iSkin, iRim; attribute vec3 iFling; uniform float uUnit, uTall; uniform vec3 uPale, uTeal, uOwn; varying vec4 vHow, vLook; varying vec3 vShow, vCore, vOwn, vPale, vTeal; varying float vFar;
// iWalk.w: how far it is off the sand (0..1); iAt: where, which way; iPose: shown, leaning, low, up off the sand; iHow: whose (-1..1), hot, its own number, rolling; iWalk: how far through its stride, how long that is (x, z, m), hanging; iLike: its likeness's size, how much of it, how far ahead; iLook: which way it looks (x, y), its lids, hurt
// iSkin, iRim: its own colours, how far it has no side, and how far it is freed; uOwn: how much of them its bell and its arms have while it has none, and all of it when free. vPale: what its glass is made of there, as bright as the hour makes uPale; vTeal: the light in it once it is the jelly's, or free
// vShow: how much of it is there, how much of its likeness, and how big that is; vCore: where the last light in it is; vOwn: the way to the eye, in its bell's own axes
${MIRRORED}
void place() {
  vPart = aPart; vP = position; vHow = iHow; vLook = iLook; bool arm = aPart.x > 1.5; vPale = mix(uPale, mix(iSkin.rgb, iRim.rgb, arm ? 1.0 - (1.0 - iRim.a) * mod(aPart.w, 2.0) : smoothstep(0.7, 1.0, aPart.z)) * dot(uPale, vec3(0.6)), max(iSkin.a * (arm ? uOwn.y : uOwn.x), iRim.a * uOwn.z)); vTeal = mix(uTeal, iSkin.rgb, iRim.a); vShow = vec3(iPose.x, iLike.y, iLike.x); float own = iHow.z, S = uUnit * uTall * (1.0 + 0.16 * (fract(own * 5.3) - 0.5)), up = iPose.w, right = smoothstep(0.08, 0.62, up), tall = smoothstep(0.35, 1.0, up), out_ = 1.0 - iPose.x;
  float cf = cos(iAt.w), sf = sin(iAt.w); mat3 turn = mat3(cf, 0.0, -sf, 0.0, 1.0, 0.0, sf, 0.0, cf);
  // lying, it has rolled over on its side, whichever way it fell; standing, its bell lolls, and is turned after the jelly further than its body is
  float fell = own * 19.0, lie = (1.0 - right) * 1.42, pitch = iPose.y + tall * (0.06 + 0.07 * sin(uT * 0.83 + own * 40.0)), roll = iHow.w + tall * (0.10 * sin(uT * 0.57 + own * 23.0) + 0.14 * (fract(own * 7.1) - 0.5)), yaw = iLook.x * 0.45 * tall; vec3 ax = vec3(cos(fell), 0.0, sin(fell)); float cl = cos(lie), sl = sin(lie), cp = cos(pitch), sp = sin(pitch), cr = cos(roll), sr = sin(roll), cy = cos(yaw), sy = sin(yaw);
  mat3 tip = mat3(1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp) * mat3(cr, sr, 0.0, -sr, cr, 0.0, 0.0, 0.0, 1.0), head = tip * mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  float high = mix(0.235, mix(${f(STANDS)}, 0.30, iPose.z) + 0.16, tall) - 0.18 * out_ * tall + tall * 0.014 * sin(uT * 0.9 + own * 40.0); vec3 pivot = vec3(0.0, high, 0.0) + vec3(0.0, 0.0, 0.16 * pitch), p = position, hang = vec3(iFling.x * cf - iFling.z * sf, iFling.y, iFling.x * sf + iFling.z * cf);
  #define FELL(q) ((q) * cl + cross(ax, (q)) * sl + ax * dot(ax, (q)) * (1.0 - cl))
  vCore = iAt.xyz + turn * (FELL(head * vec3(0.0, -0.03, 0.0)) + pivot) * S;
  if (aPart.x > 4.5) { vN = vec3(0.0, 1.0, 0.0); vW = vec3(iAt.x + p.x * S * 0.85, uFloor - 0.003, iAt.z + p.z * S * 0.85); vFar = 0.0; vOwn = vN; return; }
  vec3 q, n;
  if (aPart.x > 3.5) {
    float a = (aPart.w + 0.5) * ${f(TAU / LEGS)}, t = aPart.z, limpArm = step(0.5, mod(aPart.w, 2.0)); vec3 o = vec3(sin(a), 0.0, cos(a)), hip = FELL(tip * vec3(o.x * ${f(R * 0.72)}, -0.15, o.z * ${f(R * 0.72)})) + pivot;
    float go = fract(iWalk.x + aPart.w * ${f(3 / LEGS)}), swing = max(0.0, (go - 0.62) / 0.38), at = go < 0.62 ? 0.5 - go / 0.62 : -0.5 + swing * swing * (3.0 - 2.0 * swing); vec3 stride = vec3(dot(iWalk.yz, vec2(cf, -sf)), 0.0, dot(iWalk.yz, vec2(sf, cf))) / S, drift = vec3(sin(uT * 0.7 + a * 2.0 + own * 9.0), 0.0, cos(uT * 0.6 + a * 3.0 + own * 5.0));
    // it steps on every other arm; the rest hang, and are dragged along behind it
    vec3 stand = o * mix(0.33, 0.46, iPose.z) + stride * at + vec3(0.0, 0.016 + 0.15 * sin(3.14159 * swing) * min(1.0, length(stride) * 4.0), 0.0), drag = o * (0.16 + 0.16 * fract(own * 21.0 + aPart.w * 0.41)) + drift * 0.08 + vec3(hang.x, 0.0, hang.z) * 0.8 + vec3(0.0, 0.014, 0.0), away = normalize(FELL(vec3(0.0, -1.0, 0.0)) + 1e-4), limp = hip * vec3(1.0, 0.0, 1.0) + away * vec3(0.85, 0.0, 0.85) + vec3(away.z, 0.0, -away.x) * (0.42 * sin(a * 2.0 + own * 9.0)) + vec3(0.0, 0.016, 0.0), end = mix(limp, mix(stand, drag, limpArm), smoothstep(0.1, 0.75, up)); end = mix(end, hip + o * 0.16 + vec3(0.0, -0.60, 0.0) + drift * 0.06, iWalk.w); end += hang * iWalk.w * vec3(1.0, 0.8, 1.0);
    float slack = max(0.0, 1.0 - distance(hip, end)) * smoothstep(0.2, 0.9, up); vec3 c1 = hip + mix(away * 0.2, o * mix(0.10 + 0.30 * slack, 0.10, limpArm) + vec3(0.0, mix(0.10 * slack - 0.06, -0.20, limpArm), 0.0) + drift * 0.07 * limpArm, right), c2 = end + (o * mix(0.05, -0.06, limpArm) - drift * 0.13 * limpArm + vec3(0.0, mix(0.26, 0.16, limpArm) * mix(hip.y, 0.5, iWalk.w), 0.0)) * right; float w = min(1.0, t / 0.86), k = 1.0 - w;
    q = hip * k * k * k + c1 * 3.0 * k * k * w + c2 * 3.0 * k * w * w + end * w * w * w; vec3 way = normalize((c1 - hip) * k * k + 2.0 * (c2 - c1) * k * w + (end - c2) * w * w + 1e-5), trail = normalize(o + mix(vec3(0.0), drift * 0.8 + vec3(hang.x, 0.0, hang.z) * 4.0, limpArm)); if (t > 0.861) { q += trail * (t - 0.86) * mix(0.7, 1.5, limpArm); way = normalize(trail + vec3(0.0, 0.2, 0.0)); }
    vec3 x = normalize(cross(way, vec3(o.z, 0.11, -o.x))), z = cross(way, x); n = x * cos(position.x) + z * sin(position.x); q += n * 0.030 * (1.0 - 0.80 * t) * (1.0 + 0.25 * sin(t * 23.0 + aPart.w * 2.0)); q.y = max(q.y, mix(0.004, -1.0, iWalk.w)); vOwn = n;
  } else {
    // no two bells are the same: one is sunk to a side, one has fallen in, one is drawn thin
    float h = clamp(p.y / ${f(CROWN)}, 0.0, 1.0), low = 1.0 - h; vec3 in_ = vec3(sin(own * 61.0), 0.9, cos(own * 61.0)) * vec3(0.2, 0.28, 0.2), off = p - in_; p.xz *= 1.0 + 0.10 * (1.0 - right) * low - 0.05 * iPose.z * low + 0.05 * sin(atan(p.x, p.z) * 3.0 + own * 30.0) * low; p.xz += vec2(sin(own * 31.0), cos(own * 31.0)) * 0.045 * h * h; p.y *= 0.92 + 0.20 * fract(own * 3.7) - 0.18 * (1.0 - right) - 0.3 * out_; p -= normal * 0.055 * fract(own * 9.7) * exp(-dot(off, off) * 70.0);
    if (aPart.x > 1.5) p.xz += (vec2(sin(uT * 1.1 + aPart.w * 1.9), cos(uT * 0.9 + aPart.w * 2.7)) * 0.022 + hang.xz * 0.22) * aPart.z;
    q = FELL(head * (p - vec3(0.0, 0.17, 0.0))) + pivot; n = FELL(head * normal); q.y = max(q.y, mix(0.004, -1.0, iWalk.w)); vec3 e = transpose(turn) * (cameraPosition - iAt.xyz - turn * q * S); e = e * cl - cross(ax, e) * sl + ax * dot(ax, e) * (1.0 - cl); vOwn = e * head;
  }
  vN = turn * n; vW = iAt.xyz + turn * q * S; vFar = clamp(q.y / 0.96, 0.0, 1.0);
}
`;
const HIDDEN = 'if (iPose.x < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }';
const SELF_V = `${SELF}void main() { ${HIDDEN} place(); vec4 mvPosition = viewMatrix * vec4(vW, 1.0);${TAIL}`;
const SELF_LIKE_V = `${SELF}void main() { ${HIDDEN} place(); if (aPart.x < 4.5) { vW = mirrored(vW, vec3(iAt.x, iAt.y, iAt.z), iLike.x, iLike.zw); vN.y = -vN.y; } vec4 mvPosition = viewMatrix * vec4(vW, 1.0);${TAIL}`;
const PALE = /* glsl */`${SOCKET}
uniform vec3 uHot, uPearl; uniform vec4 uSelf; uniform float uUnit; uniform sampler2D uCracks; varying vec4 vHow, vLook; varying vec3 vShow, vCore, vOwn, vPale, vTeal; varying float vFar;      // uSelf: how bright, how solid, the thread, its eyes
float ribAt(float u, float t) { float q = abs(fract(u * 16.0 + 0.12 * sin(t * 8.0 + vHow.z * 40.0)) - 0.5) * 2.0; return smoothstep(0.74, 0.97, q) * smoothstep(0.02, 0.2, t); }
// what is left of its bell (below 0: gone). A bite out of one side of it, another out of its hem, and how big they are, are its own
float leftAt(vec3 p, float u, float t, float own) {
  float jag = (abs(fract(dot(p, vec3(5.0, 7.0, 3.0)) + own * 7.0) - 0.5) + 0.6 * abs(fract(dot(p, vec3(-9.0, 6.0, 8.0))) - 0.5) - 0.40) * 0.11 + 0.05 * (texture2D(uNoise, p.xy * 0.7 + own).a - 0.5), s = fract(own * 3.3) < 0.5 ? -1.0 : 1.0, a = s * (0.75 + 1.1 * fract(own * 5.9)), h = 0.20 + 0.20 * fract(own * 11.3), far = distance(p, vec3(sin(a) * 0.25 * (1.25 - h), h, cos(a) * 0.25 * (1.25 - h))) - 0.05 - 0.17 * pow(fract(own * 4.7 + 0.2), 1.4);
  float b = -s * (0.9 + 1.5 * fract(own * 6.1)), hem = distance(p, vec3(sin(b) * 0.27, -0.03, cos(b) * 0.27)) - 0.05 - 0.13 * fract(own * 8.3); return min(min(far, hem) + jag, (1.0 - t) * 0.42 - 0.006 + jag * 0.45);
}
// its cracks: x on one, y near one. The hotter, the more of them are open
vec2 crackOf(float u, float t, float own, float hot) { vec4 c = texture2D(uCracks, vec2(u + own * 3.7, t)); float d = (1.0 - c.r) * 0.04, open = smoothstep(c.g - 0.10, c.g + 0.12, 0.16 + 0.34 * fract(own * 2.9) + 0.55 * hot) * step(0.02, c.r); return vec2(smoothstep(0.0062, 0.0020, d), exp(-d * 80.0) * smoothstep(0.02, 0.3, c.r)) * open; }
// a hollow where an eye was: how much of a hole is here; e: where in it. One of the two is always the larger, and both hang down outward
float hollowAt(vec3 p, float s, float own, out vec2 e) { float big = 1.0 + 0.16 * s * sign(fract(own * 13.7) - 0.5); e = turned(p - vec3(s * 0.112, 0.158, 0.229), s).xy / (vec2(0.076, 0.088) * big); e.y += 0.42 * e.x * s; return smoothstep(1.04, 0.90, length(e) * (1.0 + 0.07 * sin(atan(e.x, e.y) * 5.0 + own * 40.0 + s) + 0.05 * sin(atan(e.x, e.y) * 11.0 + own * 17.0))) * step(0.0, p.z); }
`;
const SELF_F = /* glsl */`${PIXEL}${VARY}${PALE}
void main() {
  #include <logdepthbuf_fragment>
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN); float u = vPart.y, t = vPart.z, own = vHow.z, hot = vHow.y, a, show = vShow.x; vec3 c, tint = vHow.x < 0.0 ? uHot : vTeal; float whose = abs(vHow.x); vec4 grain = texture2D(uNoise, vec2(u * 3.0 + own * 5.0, t * 1.2)), fine = texture2D(uNoise, vec2(u * 9.0 + own, t * 3.1));
  if (show < 0.99 && show < 0.15 + 0.8 * (grain.r * 0.6 + grain.b * 0.4) * (0.5 + 0.5 * t)) discard;
  bool within = dot(n, v) < 0.0; if (within) n = -n; float nv = abs(dot(n, v)), rim = pow2(1.0 - nv), up = reflect(-v, n).y;
  // the sky in its glass, and what little light is left in it: cold, or the jelly's own again, or the Farbell's
  vec3 day = mix(uUnder, uSky, 0.5 + 0.5 * n.y) * 0.6 + uMoon * 0.35 * (0.5 + 0.5 * dot(n, uMoonDir)), sky = mix(uUnder, uSky, smoothstep(-0.4, 0.8, up)), last = mix(vPale, tint, whose * (vHow.x < 0.0 ? 0.35 + 0.65 * hot : 0.85)); float beat = 0.75 + 0.25 * sin(uT * (0.8 + 5.0 * hot) + own * 30.0) * sin(uT * 0.37 + own * 11.0), near = length(cross(vCore - cameraPosition, v)) / uUnit, core = (exp(-near * near * 130.0) + 0.45 * exp(-near * near * 22.0)) * beat;
  if (vPart.x > 3.5) {
    // an arm: rags of one, seen through, torn off short on some; a line of the light still in it
    float cut = 0.62 + 0.75 * fract(own * 13.0 + vPart.w * 0.37) - 0.14 * fine.g; if (t > cut) discard; float vein = smoothstep(0.07, 0.0, abs(grain.r - 0.5)); a = clamp(mix(0.72, 0.30, t) + 0.4 * rim - 0.25 * smoothstep(0.5, 0.65, grain.b), 0.0, 0.95) * smoothstep(0.0, 0.10, t);
    c = vPale * day * (0.40 + 0.45 * grain.g) + sky * uSelf.x * 0.34 * rim + vPale * uSelf.x * (0.05 + 0.12 * rim) * (1.0 - 0.5 * t) + last * uSelf.z * (0.05 + 0.30 * max(0.0, vHow.x)) * (1.0 - t) * smoothstep(0.6, 1.0, nv) + tint * hot * 0.9 * smoothstep(0.030, 0.0, abs(grain.r - 0.5)) * pow2(1.0 - t);
  } else if (vPart.x > 1.5) { a = 0.55 * (1.0 - t); c = vPale * day * 0.8 + tint * hot * 0.3; }
  else {
    float left = leftAt(vP, u, t, own); if (left < 0.0) discard; float edge = smoothstep(0.020, 0.004, left), rib = ribAt(u, t) * (0.45 + 0.55 * smoothstep(0.35, 0.6, grain.b)), frost = smoothstep(0.50, 0.70, grain.a * 0.7 + fine.b * 0.3 + 0.14 * smoothstep(0.35, 0.0, t)); vec2 crack = crackOf(u, t, own, hot);
    if (within) { a = 0.16 + 0.25 * rim + 0.5 * edge; c = vPale * day * (0.22 + 0.25 * rib) + sky * 0.5 * edge + last * core * 0.3; }
    else {
      float shine = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(uMoonDir.x, 0.45, uMoonDir.z)))), 26.0);
      a = clamp(uSelf.y * (0.42 + 0.5 * frost) + 0.62 * rim + 0.34 * rib + 0.55 * edge + 0.5 * core + 0.6 * crack.x + shine, 0.0, 0.95);
      c = vPale * day * (0.26 + 0.50 * frost) + sky * uSelf.x * (0.10 + 0.50 * rim) + vPale * day * uSelf.x * (0.75 * rib * (0.35 + 0.65 * t) + 0.70 * edge) + uMoon * shine * 1.1 + vPale * uSelf.x * (0.035 + 0.13 * rim + 0.10 * edge + 0.06 * frost + 0.07 * rib * t); c *= 1.0 - 0.75 * crack.x * (1.0 - whose);
      c += last * uSelf.z * core * (0.42 + 0.35 * whose + 0.9 * hot) + tint * whose * uSelf.z * (0.45 * crack.x + 0.06 * crack.y) + tint * hot * (1.9 * crack.x + 0.22 * crack.y);
      c += vTeal * max(0.0, vHow.x) * uSelf.z * (0.05 + 0.42 * rib * (0.35 + 0.65 * t));
      vec3 way = normalize(vOwn);
      for (int i = 0; i < 2; i++) {
        float s = i == 0 ? -1.0 : 1.0; vec2 e; float hole = hollowAt(vP, s, own, e), r = length(e); if (vP.z < 0.0) break;
        // what ran out of it, down its face
        float run = abs(vP.x - s * 0.116 - 0.010 * sin(vP.y * 40.0 + own * 9.0)), stain = smoothstep(0.022, 0.006, run) * smoothstep(0.13, 0.08, vP.y) * smoothstep(-0.02 + 0.07 * fract(own * 7.7 + float(i) * 0.4), 0.07, vP.y); c *= 1.0 - 0.72 * stain; a = max(a, 0.62 * stain); c *= 1.0 - 0.45 * smoothstep(1.6, 1.0, r);
        // a hole, and the inside of the far wall a way behind it, lit by what is left
        vec3 w = turned(way, s); vec2 in_ = e - w.xy / max(0.4, w.z) * 0.62; float q = length(in_); vec3 deep = vec3(0.004, 0.005, 0.009) + vPale * (day + 0.10) * (0.55 * smoothstep(0.62, 1.35, q) * (0.5 + 0.9 * fine.r) + 0.50 * smoothstep(0.80, 1.02, r) * smoothstep(0.2, -0.8, e.y)) + last * core * 0.04;
        vec2 g = in_ * 0.9 - vLook.xy * vec2(0.34, 0.26); deep += tint * whose * uSelf.w * (0.22 + 1.5 * hot) * beat * (exp(-dot(g, g) * 60.0) + 0.10 * exp(-dot(g, g) * 6.0)) * vLook.z; c = mix(c, deep, hole); a = max(a, hole * 0.95);
      }
    }
  }
  c = mix(c, vec3(1.9, 1.95, 2.1), vLook.w * (0.35 + 0.5 * rim)); a = mix(a, 1.0, vLook.w * 0.5); a *= smoothstep(0.0, 0.5, show); gl_FragColor = vec4(c, 1.0);${OUT}gl_FragColor.rgb *= a; gl_FragColor.a = a; }`;
const SELF_LIKE_F = /* glsl */`${PIXEL}${VARY}${PALE}${HELD}
void main() {
  #include <logdepthbuf_fragment>
  float show = vShow.x * vShow.y, great = smoothstep(1.4, 5.0, vShow.z), own = vHow.z, a; vec3 c;
  if (vPart.x > 4.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.62 * exp(-dot(vP.xz, vP.xz) * 5.5) * vShow.x * smoothstep(1.0, 0.8, length(vP.xz)) * uDeepest.x); return; }
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN), tint = vHow.x < 0.0 ? uHot : vTeal; float nv = abs(dot(n, v)), rim = pow2(1.0 - nv), u = vPart.y, t = vPart.z;
  if (vPart.x > 3.5) { if (t > 0.70 + 0.75 * fract(own * 13.0 + vPart.w * 0.37)) discard; c = mix(vPale * (0.13 + 0.2 * rim), vPale * (0.05 + 0.2 * rim), great); a = mix(0.42, 0.86, great); }
  else { if (leftAt(vP, u, t, own) < 0.0) discard; float rib = ribAt(u, t); vec2 crack = crackOf(u, t, own, vHow.y); c = mix(vPale * (0.12 + 0.12 * rib + 0.35 * rim), vPale * (0.02 + 0.13 * rib * (0.3 + 0.7 * t) + 0.42 * rim * rim), great); c += tint * (vHow.y * (0.05 + 0.6 * crack.x + 0.12 * crack.y) + 0.10 * abs(vHow.x) * rib); a = mix(0.38 + 0.35 * rim, 0.88, great);
    if (vP.z > 0.0) for (int i = 0; i < 2; i++) { vec2 e; float s = i == 0 ? -1.0 : 1.0; c = mix(c, vec3(0.004), hollowAt(vP, s, own, e) * 0.92); c += (i == 0 ? vPale : uPearl) * great * uSelf.w * 0.8 * smoothstep(0.6, 0.25, length(e)); } }
  a *= heldAt(vW, vFar, vShow.z) * show; gl_FragColor = vec4(c, 1.0);${OUT}gl_FragColor.rgb *= a; gl_FragColor.a = a; }`;

const GHOST = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };      // (premultiplied: what it gives, and how much it hides)
const BELOW = { ...GHOST, depthWrite: false, depthFunc: THREE.GreaterDepth };      // (in the solid pass, `transparent` false: right after the floor, before all that stands on it)
const meshOf = (name, g, uniforms, vertexShader, fragmentShader, order, more) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms, vertexShader, fragmentShader, ...more })); m.name = name; m.frustumCulled = false; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; return m; };
const unit = () => CONFIG.player.height * drawScale();      // m: as tall as the player's jelly is drawn
const line = () => Array.from({ length: JOINTS }, () => V());
const over = (f) => Float32Array.from({ length: JOINTS }, (_, j) => f(j / (JOINTS - 1))), THROWN = over((s) => sin(PI * min(1, s * 1.1))), OUTER = over((s) => smooth(0, 0.35, s)), ROOT = over((s) => 1 - smooth(0, 0.5, s));      // (along an arm: where a stroke swells it, where that is hot, where a Tell is)
// (`wide`: how thick it is along it)
const chain = (more) => ({ hip: V(), goal: line(), was: line(), x: line(), v: line(), p: line(), len: new Float32Array(JOINTS), ...more });
const starts = (l) => { for (let j = 0; j < JOINTS; j++) { l.x[j].copy(l.goal[j]); l.was[j].copy(l.goal[j]); l.p[j].copy(l.goal[j]); l.v[j].set(0, 0, 0); } };
// each point of it on a spring to where it is told to be (`goal`), the further out the later: `stiff` at its root, `slack` at its end (rad/s), never further off than `most` m there. `held` (j's share, 0..1) is how much of it is exactly where it should be
function swing(l, h, stiff, slack, z, most, held, floorY, roofY = 1e9) {
  const { x, v, p, goal: G, was, len } = l, last = JOINTS - 1; p[0].copy(G[0]); x[0].copy(G[0]); was[0].copy(G[0]);
  for (let j = 1; j < JOINTS; j++) {
    const s = j / last, w = mix(stiff, slack, s ** 0.7), wd = w * sqrt(1 - z * z), e = exp(-z * w * h), c = cos(wd * h), n = sin(wd * h) / wd; let lag = 0;
    for (let a = 0; a < 3; a++) { const q = XYZ[a], u = (G[j][q] - was[j][q]) / h, y = x[j][q] - was[j][q] + 2 * z * u / w, r = v[j][q] - u; x[j][q] = G[j][q] - 2 * z * u / w + e * (y * c + (r + z * w * y) * n); v[j][q] = u + e * (r * c - (z * w * r + w * w * y) * n); lag += (x[j][q] - G[j][q]) ** 2; }
    was[j].copy(G[j]); const far = most * (0.15 + 0.85 * s), off = sqrt(lag); if (off > far) x[j].sub(G[j]).multiplyScalar(far / off).add(G[j]);
    const k = held ? held[j] : 0; p[j].copy(x[j]).lerp(G[j], k); if (k < 1) { len[j] = G[j].distanceTo(G[j - 1]); _t.subVectors(p[j], p[j - 1]); const d = _t.length() || 1e-6, m = clamp(d, len[j] * 0.75, len[j] * 1.18); if (m !== d) p[j].lerp(_t.multiplyScalar(m / d).add(p[j - 1]), 1 - k); } p[j].y = min(roofY, max(p[j].y, floorY));
  }
}

// ------------------------------------------------------------------ what it has become
// a body under the floor, hung there by nine great arms. It does what it likes with them; the soldier only tells it where it is, what it looks at, how hot it is and how it stands
class Great {
  constructor(size) { this.K = 0; this.size = size; this.turn = 0; this.t = 0; this.mid = V(); this.at = V(); this.eye = V(0, 1, 0); this.held = new Float32Array(JOINTS); this.lean = new Spring(1); this.nod = new Spring(); this.side = new Spring(); this.rear = new Spring(); this.lunge = new Spring(); this.sag = new Spring(); this.big = new Spring(); this.gx = new Spring(); this.gy = new Spring(); this.x = V(); this.y = V(); this.z = V(); this.arms = Array.from({ length: GREAT }, (_, i) => chain({ i, wide: over((s) => 0.034 * (1 - s) ** 1.2 + 0.013 * (1 - 0.6 * s)), side: i < 4 ? 1 : i > 4 ? -1 : 0.12, way: i < 4 ? 1 : i > 4 ? -1 : 0, m: i < 4 ? i : i > 4 ? 8 - i : 4, far: 0 })); this.order = Array.from({ length: GREAT }, (_, i) => i); }
  // (m: how big. The smaller it still is, the nearer to what it is a likeness of)
  target(o) { const s = o.likeness.size; return max(1e-3, o.unit0 * s * mix(1.1, this.size, smooth(1.5, 7, s)) * mix(1, 0.62, o.now.pale) * min(1, o.now.big)); }      // (it is as great whether the one that stands on the floor is `big` or not)
  begin(o) { this.K = this.target(o); this.big.set(this.K); this.turn = this.toward(o); for (const s of [this.nod, this.side, this.rear, this.lunge, this.sag, this.gx, this.gy]) s.set(0); this.lie(o); for (const l of this.arms) { this.pose(o, l); starts(l); } }
  // which way its face is turned: between whoever looks and the jelly, which are mostly the same way
  toward(o) { const J = o.jelly, a = atan2(this.eye.x - o.here.x, this.eye.z - o.here.z), b = atan2(J.x - o.here.x, J.z - o.here.z); return a + clamp(wrap(b - a), -0.6, 0.6); }
  lie(o) {
    const K = this.K, r = this.rear.x, g = this.sag.x, tilt = 0.64 + 0.12 * r + 0.05 * sin(this.t * 0.31) + this.nod.x + 0.35 * g, a = this.turn, F = _a.set(sin(a), 0, cos(a)), L = o.likeness.lead;
    this.y.copy(F).multiplyScalar(sin(tilt)).setY(-cos(tilt)); this.z.copy(F).multiplyScalar(cos(tilt)).setY(sin(tilt)); this.x.crossVectors(this.y, this.z); _q.setFromAxisAngle(this.z, 0.10 * sin(this.t * 0.23) + this.side.x + 0.16 * g); this.x.applyQuaternion(_q); this.y.applyQuaternion(_q);
    this.mid.copy(o.here).setY(o.floor - K * (0.26 + 0.015 * sin(this.t * 0.62) - 0.03 * r + 0.10 * g)).addScaledVector(F, K * (0.10 + 0.05 * this.lunge.x)); this.mid.x += L.x * 0.5; this.mid.z += L.y * 0.5;
  }
  // an arm: out from under its hem, down and round, and up to the glass, where the claw of it lies along the underside
  pose(o, l) {
    const { K, t, turn } = this, J = o.jelly, m = l.m, a = PI + l.way * [2.25, 1.75, 1.2, 0.6, 0][m], own = t * (0.42 + 0.05 * (l.i % 3)) + l.i * 2.4, open = 0.5 + 0.5 * sin(own), lift = max(0, sin(own * 0.71 + l.i)) ** 3, r = this.rear.x, g = this.sag.x, y0 = o.floor, fx = sin(turn), fz = cos(turn), near = smooth(0.4, 1.0, K) * (1 - o.now.pale);
    const H = l.hip.copy(this.mid).addScaledVector(this.x, sin(a) * R * 0.94 * K).addScaledVector(this.z, cos(a) * R * 0.94 * K).addScaledVector(this.y, 0.02 * K);
    let side = [0.52, 0.86, 0.92, 0.60, 0.5][m] * l.side * (0.80 + 0.28 * open), fwd = [0.98, 0.62, 0.10, -0.34, -0.50][m] * (0.90 + 0.16 * open) + (m < 3 ? 0.14 * this.lunge.x : 0); const back = 1 - (m < 3 ? 0.30 : 0.1) * r - 0.35 * g; side *= back; fwd *= back;
    let X = o.here.x + (fx * fwd + fz * side) * K, Z = o.here.z + (fz * fwd - fx * side) * K;
    if (m < 2) { const k = (m ? 0.18 : 0.45) * near * (1 - r) * (1 - g), w = l.side * (0.16 + 0.14 * open + 0.18 * m); X += (J.x + fz * w - fx * 0.05 - X) * k; Z += (J.z - fx * w - fz * 0.05 - Z) * k; }
    const Y = y0 - K * (0.018 + 0.10 * lift + 0.10 * r + 0.16 * g), ox = X - H.x, oz = Z - H.z, d = hypot(ox, oz) || 1e-6, ux = ox / d, uz = oz / d, G = l.goal, bow = 0.20 + 0.10 * r;
    const wide = (m < 2 ? 0.34 : 0.14) * l.side * K; _c.set(H.x + ux * d * 0.10 + fz * wide, H.y - bow * K, H.z + uz * d * 0.10 - fx * wide); _d.set(X - ux * d * 0.10, Y - (0.26 + 0.08 * open) * K, Z - uz * d * 0.10);
    for (let j = 0; j < 8; j++) { const w = j / 7, k = 1 - w; G[j].set(0, 0, 0).addScaledVector(H, k * k * k).addScaledVector(_c, 3 * k * k * w).addScaledVector(_d, 3 * k * w * w); G[j].x += X * w * w * w; G[j].y += Y * w * w * w; G[j].z += Z * w * w * w; }
    // (its claw: over, and in toward the middle; as it closes it is drawn along the glass)
    const c = l.side * (0.9 - 0.7 * open), hx = -fz * c + fx * (m < 3 ? 0.55 : -0.3), hz = fx * c + fz * (m < 3 ? 0.55 : -0.3), hl = (0.075 / (hypot(hx, hz) || 1)) * K; G[8].set(X + hx * hl, Y + 0.004 * K, Z + hz * hl); G[9].set(X + hx * hl * 2, Y - 0.045 * K * (1 + r), Z + hz * hl * 2);
  }
  step(o, h) {
    const J = o.jelly, n = o.now, tell = clamp(o.ribs), hit = o.stroke.on > 0 && o.stroke.k > 0.05 || o.throw.on > 0 && o.throw.k < 0.3 ? 1 : 0; this.t += h * (1 + 0.5 * n.rage); this.K = max(1e-3, this.big.to(this.target(o), 7, 1, h));
    this.turn += wrap(this.toward(o) - this.turn) * (1 - exp(-1.6 * h)); this.rear.to(tell * (1 - hit), hit ? 16 : 5, 0.9, h); if (this.told > 0.6 && tell < 0.6 || hit && !this.hit) this.lunge.v += 7; this.told = tell; this.hit = hit; this.lunge.to(0, 4.5, 0.62, h); this.sag.to(n.stun, 3.5, 0.8, h);
    _b.subVectors(J, this.mid); const d = hypot(_b.x, _b.z) || 1e-3, off = wrap(atan2(_b.x, _b.z) - this.turn); this.side.to(clamp(off, -0.9, 0.9) * -0.22 * smooth(0, 0.5, d), 2.6, 0.7, h); this.nod.to(0.05 * clamp(d / this.K - 0.7, -1, 1), 2.6, 0.7, h); if (o.flash > 0.95) { this.side.v += 0.9 * (sin(this.t * 7) > 0 ? 1 : -1); this.nod.v -= 0.6; }
    const l = _b.length() || 1; this.gx.to(clamp(_b.dot(this.x) / l * 1.4, -1, 1), 11, 0.95, h); this.gy.to(clamp(_b.dot(this.y) / l * 1.4, -1, 1), 11, 0.95, h);
    this.lie(o); for (const a of this.arms) { this.pose(o, a); swing(a, h, 11 + 7 * this.rear.x, 3.4 + 4 * n.rage + 5 * max(0, this.lunge.x), 0.72, 0.35 * this.K, null, -1e9, o.floor - 0.004 * this.K); }
  }
}

// ------------------------------------------------------------------ the first soldier
export class Soldier {
  constructor(coast) {
    this.coast = coast; const c = (n, d) => ({ value: lit(n, d) }), look = LOOK.nums('farbell-look', [1, 1, 1, 0.34]); this.unit0 = unit(); this.unit = this.unit0 * LOOK.num('farbell-size', 1.55);
    this.holder = new THREE.Group(); this.holder.name = 'the first soldier'; this.holder.visible = false; coast.root.add(this.holder);
    this.joints = new Float32Array(JOINTS * ROWS * 2 * 4); const tex = this.tex = new THREE.DataTexture(this.joints, JOINTS, ROWS * 2, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
    const U = this.uniforms = { ...coast.uniforms, uMid: { value: V() }, uFoot: { value: V() }, uFrame: { value: new THREE.Matrix3() }, uBell: { value: new THREE.Vector4() }, uBend: { value: new THREE.Vector2() }, uLate: { value: V() }, uUnit: { value: this.unit }, uGround: { value: 0 }, uFloor: { value: 0 }, uArms: { value: tex }, uLike: { value: new THREE.Vector4(1, 0, 0, 0) }, uCracks: { value: crackMap() }, uRage: { value: 0 },
      uIvory: c('farbell-ivory', '#f6e2bd'), uGlass: c('farbell-glass', '#c3cdbd'), uPearl: c('farbell-pearl', '#dfe2ee'), uHorn: c('farbell-horn', '#241c26'), uAbyss: c('farbell-abyss', '#070a14'), uHot: { value: new THREE.Color(hostile('farbell')).convertSRGBToLinear() }, uLight: { value: new THREE.Vector4(...look) }, uRibs: { value: 0 }, uFlash: { value: 0 }, uGone: { value: 0 }, uEye: { value: new THREE.Vector4(0, 0, 1, 1) }, uDeepest: { value: V(1, 0, 0) },
      uDeepMid: { value: V() }, uDeepFrame: { value: new THREE.Matrix3() }, uDeep: { value: new THREE.Vector4() }, uDeepLook: { value: new THREE.Vector4(...LOOK.nums('farbell-likeness-look', [0.94, 1, 0.5, 1.6])) } };
    this.glow = look[0]; const g = soldierShape(), plane = new THREE.PlaneGeometry(1, 1);
    this.meshes = { body: meshOf('the first soldier', g.body, U, BODY_V, BODY_F, 0, { side: THREE.DoubleSide }), shell: meshOf('the first soldier\'s glass', g.shell, U, BODY_V, SHELL_F, 2, { ...GHOST, transparent: true, depthWrite: false }), likeness: meshOf('the first soldier\'s likeness', g.likeness, U, LIKE_V, LIKE_F, -1, { ...BELOW, side: THREE.DoubleSide }), great: meshOf('what the first soldier has become', greatShape(), { ...U, uEye: { value: new THREE.Vector4() } }, GREAT_V, GREAT_F, -1, { ...BELOW, side: THREE.DoubleSide }), halo: meshOf('the first soldier\'s light', plane, U, HALO_V, HALO_F, 1, { ...GHOST, transparent: true, depthWrite: false }) };
    this.holder.add(...Object.values(this.meshes)); this.great = new Great(LOOK.num('farbell-likeness-size', 1.55)); this.meshes.great.onBeforeRender = (r, s, camera) => { this.great.eye.setFromMatrixPosition(camera.matrixWorld); };
    this.at = V(); this.face = 0; this.air = false; this.ribs = 0; this.flash = 0; this.likeness = { size: 1, show: 1, lead: new THREE.Vector2() }; this.t = 0; this.want = {}; this.now = {}; this.jelly = coast.uniforms.uJ.value;
    const S = () => new Spring(); this.eased = { lean: S(), low: S(), spread: S(), gather: S(), stun: S(), pale: S(), dim: S(), big: S(), lids: S(), rage: S() }; this.sway = { x: S(), y: S(), z: S() }; this.tilt = { pitch: S(), roll: S(), yaw: S() }; this.bend = { x: S(), z: S() }; this.late = { x: S(), y: S(), z: S() }; this.shut = S(); this.drawn = S(); this.gaze = { x: S(), y: S() }; this.high = S(); this.burn = S();
    this.q = new THREE.Quaternion(); this.mid = V(); this.here = V(); this.was = V(); this.prev = V(); this.go = V(); this.gone = V(); this.wasFace = 0; this.turn = 0; this.phase = 0; this.fast = 0; this.stroke = { on: 0, beat: 0, k: 0, w: 0 }; this.throw = { on: 0, k: 1 }; this.blink = 3; this.pace = 0; this.twitch = 1; this.twitched = 0; this.held = new Float32Array(JOINTS);
    this.points = [{ p: V(), r: 0 }, { p: V(), r: 0 }, { p: V(), r: 0 }];
    this.arms = Array.from({ length: ARMS }, (_, i) => { const side = i < 4 ? 1 : -1, m = i < 3 ? i : i > 5 ? 8 - i : 3; return chain({ i, wide: over((s) => 0.030 * (1 - 0.70 * s) + 0.010 * (1 - s) ** 4), a: (i + 0.5) / ARMS * TAU, side: i === 4 ? 1 : side, m, off: (i * 4 % ARMS) / ARMS, foot: V(), from: V(), toe: V(0, 0, 1), beat: 0, arc: 0, skew: 0, k: 1, long: 0.1, down: true, g: 1, out: V(), own: i * 2.399 % 1 }); });
    // its mouth arms, round the middle; and its veil, from the back of its hem
    this.soft = Array.from({ length: SOFT }, (_, i) => { const veil = i > 3; return chain({ i, veil, a: veil ? PI + (i - 5) * 0.75 : i / 4 * TAU + 0.6, r: veil ? 0.235 : 0.07, high: veil ? 0.03 : 0.05, long: veil ? 1.05 - 0.16 * abs(i - 5) : 0.60 + 0.16 * (i % 2), wide: over((s) => (veil ? 0.062 : 0.040) * (0.75 + 0.55 * sin(PI * min(1, s * 0.9 + 0.1))) * (1 - 0.35 * s)) }); });
    this.settle();
  }
  settle() { Object.assign(this.want, { lean: 0, low: 0, spread: 0, gather: 0, look: null, lids: 1, stun: 0, pale: 0, dim: 0, big: 1, rage: 0 }); this.ribs = 0; this.flash = 0; this.air = false; this.likeness.size = 1; this.likeness.show = 1; this.likeness.lead.set(0, 0); }
  awake() { this.settle(); this.holder.visible = true; this.rest(); }
  sleep() { this.holder.visible = false; this.coast.selves?.guest(null); }
  // at rest at once, where it is. Asked for again before it has been put anywhere else, it goes on as it was (it is walked in with one of these a frame)
  stand() { if (this.at.distanceToSquared(this.was) > 1e-8 || this.want.pale !== this.now.pale) this.rest(); }
  rest() {
    for (const q in this.eased) { this.eased[q].set(this.want[q]); this.now[q] = this.want[q]; } for (const s of [this.sway, this.tilt, this.bend, this.late, this.gaze]) for (const q in s) s[q].set(0); this.shut.set(0); this.drawn.set(0); this.burn.set(0); this.stroke.w = this.stroke.on = 0; this.throw.k = 1; this.fast = 0; this.go.set(0, 0, 0); this.twitch = 1; this.twitched = 0;
    this.was.copy(this.at); this.prev.copy(this.at); this.here.copy(this.at); this.wasFace = this.turn = this.face; this.high.set(this.height()); this.frame();
    for (const l of this.arms) { this.home(l, l.foot); l.toe.copy(l.out); l.k = 1; l.down = !this.air; l.g = this.air ? 0 : 1; this.pose(l); starts(l); } for (const l of this.soft) { this.hang(l); starts(l); } this.great.t = 0; this.great.begin(this);
    this.draw(0);
  }
  lash(beat, k) { const s = this.stroke; s.on = 2; s.beat = beat; s.k = k; }
  throwing(k) { this.throw.on = 2; this.throw.k = k; }
  // struck from `dir` (Vector3 or null: the way it is thrown): its bell is knocked off its line, and it goes out through its arms
  wince(dir) {
    this.flash = 1; const s = sin(this.turn), c = cos(this.turn), x = dir ? dir.x * c - dir.z * s : 0, z = dir ? dir.x * s + dir.z * c : -1, l = hypot(x, z) || 1; this.sway.x.v += x / l * 1.3; this.sway.z.v += z / l * 1.3; this.sway.y.v -= 0.5; this.tilt.pitch.v += z / l * 11; this.tilt.roll.v -= x / l * 13; this.tilt.yaw.v += (x > 0 ? 1 : -1) * 5; this.shut.v += 8; this.blink = 0.16;
    const X = (x * c + z * s) / l, Z = (z * c - x * s) / l; for (const q of [this.arms, this.soft]) for (const a of q) for (let j = 1; j < JOINTS; j++) { const k = sin(PI * min(1, j / 7)) * 0.9; a.v[j].x += X * k; a.v[j].z += Z * k; a.v[j].y += k * 0.7; }
  }
  get floor() { return this.coast.tide?.y ?? this.coast.land.at(0, 0); }
  get ground() { return this.air ? this.floor : this.here.y; }

  height() { const n = this.now, up = mix(mix(0.31, 0.15, n.low) - 0.03 * n.gather - 0.05 * n.spread - 0.04 * n.rage, 0.20, this.stroke.w); return this.air ? 0.34 : mix(mix(up, 0.30, this.fast), 0.05, min(1, n.stun)); }
  // the way its bell lies, and where the middle of its rim is
  frame() {
    const { now: n, sway, tilt } = this, S = this.size, k = this.throw.k, flick = this.throw.on > 0 ? sin(PI * clamp(k / 0.45)) * 0.62 - 0.26 * sin(PI * clamp((k - 0.45) / 0.55)) : 0, breath = sin(this.t * (1.35 + 1.5 * n.rage)) * (1 - n.dim) * (1 - this.fast);
    _r.set(-0.10 + n.lean * 0.50 + 0.10 * n.rage + tilt.pitch.x + flick + 0.10 * n.spread + 0.20 * n.stun + 0.018 * breath, this.turn + tilt.yaw.x, tilt.roll.x + 0.38 * n.stun, 'YXZ'); this.q.setFromEuler(_r); this.flick = flick;
    this.mid.set(sway.x.x, 0, sway.z.x + (n.lean * 0.24 + 0.05 + 0.05 * n.rage + flick * 0.35) * S).applyAxisAngle(UP, this.turn).add(this.here); this.mid.y += (this.high.x + 0.16) * S + sway.y.x + 0.018 * S * breath; _a.set(0, -0.16 * S, 0).applyQuaternion(this.q); this.mid.add(_a);
  }
  get size() { return this.unit * this.now.big * mix(1, this.unit0 / this.unit, this.now.pale); }      // (as it goes pale it is as big as the rest of them)
  home(l, o) { const n = this.now, r = (0.60 + 0.10 * n.low + 0.06 * n.rage + 0.22 * n.stun - 0.20 * n.gather) * (1 + 0.10 * (l.own - 0.5)) * this.size, a = l.a + this.turn; o.set(this.here.x + sin(a) * r, 0, this.here.z + cos(a) * r); o.y = this.ground + 0.006 * this.size; return o; }

  update(dt) {
    if (!this.holder.visible || !(dt >= 0)) return;
    if (this.at.distanceTo(this.was) > 0.7) this.carry(_a.subVectors(this.at, this.was));      // (put somewhere else)
    const n = max(1, Math.ceil(dt * 60 - 0.02)), h = dt / n, spin = wrap(this.face - this.wasFace), from = this.wasFace;
    if (h > 0) for (let i = 1; i <= n; i++) { this.here.lerpVectors(this.was, this.at, i / n); this.turn = from + spin * i / n; this.step(h, spin / dt); }
    this.was.copy(this.at); this.wasFace = this.turn = this.face; this.draw(dt);
  }
  carry(d) { this.was.add(d); this.prev.add(d); this.here.add(d); for (const l of this.arms) { l.foot.add(d); l.from.add(d); } for (const q of [this.arms, this.soft, this.great.arms]) for (const l of q) for (let j = 0; j < JOINTS; j++) { l.x[j].add(d); l.was[j].add(d); l.p[j].add(d); } }

  step(h, spin) {
    const { now: n, want: W, eased: E, sway, tilt, stroke, go } = this, S = this.size; this.t += h;
    n.lean = E.lean.to(W.lean, 15, 0.86, h); n.low = E.low.to(W.low, 17, 0.88, h); n.spread = E.spread.to(W.spread, 13, 0.8, h); n.gather = E.gather.to(W.gather, 16, 0.9, h); n.stun = clamp(E.stun.to(W.stun, W.stun > 0.5 ? 13 : 5.5, 0.8, h), 0, 1.15); n.pale = clamp(E.pale.to(W.pale, 9, 1, h)); if (abs(n.pale - W.pale) < 0.01) n.pale = W.pale; n.dim = E.dim.to(W.dim, 5, 1, h); n.big = max(0.02, E.big.to(W.big, 9, 1, h)); n.rage = clamp(E.rage.to(W.rage || 0, 3, 1, h));
    stroke.w += ((stroke.on > 0 ? 1 : 0) - stroke.w) * (1 - exp(-(stroke.on > 0 ? (stroke.k > 0 ? 40 : 15) : 7) * h)); if (stroke.w < 0.001) stroke.w = 0;
    // how it is going, and what its starts and stops do to the bell: it is left behind, and it swings on past; and comes back without a wobble
    _b.subVectors(this.here, this.prev).multiplyScalar(1 / h); this.prev.copy(this.here); this.gone.copy(go); go.lerp(_b, 1 - exp(-30 * h)); _c.subVectors(go, this.gone).applyAxisAngle(UP, -this.turn); _d.copy(go).applyAxisAngle(UP, -this.turn); const pace = this.pace = hypot(go.x, go.z);
    sway.x.v -= _c.x * 0.34; sway.z.v -= _c.z * 0.34; sway.y.v -= _c.y * (_c.y > 0 && !this.air ? 0.34 : 0.05); tilt.pitch.v -= _c.z * 2.0; tilt.roll.v += _c.x * 2.0; this.bend.x.v -= _c.x * 2.2; this.bend.z.v -= _c.z * 2.2; if (_c.y > 0) this.shut.v += _c.y * (this.air ? 2.2 : 1.0); for (const q in this.late) { const s = this.late[q]; s.v -= _c[q] * 0.9; s.to(0, 7, 0.32, h); s.x = clamp(s.x, -0.07, 0.07); }
    sway.x.to(0, 10, 0.82, h); sway.y.to(0, 13, 0.8, h); sway.z.to(0, 10, 0.82, h); sway.x.x = clamp(sway.x.x, -0.45 * S, 0.45 * S); sway.z.x = clamp(sway.z.x, -0.45 * S, 0.45 * S); sway.y.x = clamp(sway.y.x, -0.16 * S, 0.12 * S);
    // its head goes to what it looks at first, and hangs over that way; and a stroke is thrown from the whole of it: wound up the other way, then round with its arms
    const at = W.look || this.jelly, off = clamp(wrap(atan2(at.x - this.here.x, at.z - this.here.z) - this.turn), -0.75, 0.75) * (1 - this.fast) * (1 - n.stun) * (1 - stroke.w), both = stroke.beat === 2, way = both ? 0 : stroke.beat ? -1 : 1, wring = stroke.w * way * -LASH_AT(stroke.k) * 0.62, dip = both ? stroke.w * mix(-0.35, 0.45, smooth(0.1, 0.5, stroke.k)) : 0;
    const lie = this.air ? 0.05 : 0.16 + 0.05 * this.fast, over = 0.30 + 0.50 * this.fast, soon = 9 + 9 * this.fast; tilt.pitch.to(clamp(_d.z * lie, -over, over) + dip, soon, 0.85, h); tilt.roll.to(clamp(-_d.x * lie, -over, over) - 0.22 * off - 0.35 * wring, soon, 0.85, h); tilt.yaw.to(off + wring, stroke.w > 0.3 && stroke.k > 0 ? 34 : 11, 0.82, h); tilt.pitch.x = clamp(tilt.pitch.x, -0.95, 0.95); tilt.roll.x = clamp(tilt.roll.x, -0.95, 0.95);
    for (const q in this.bend) { const s = this.bend[q]; s.to(clamp(-_d[q] * 0.02, -0.07, 0.07), 15, 0.45, h); s.x = clamp(s.x, -0.10, 0.10); }
    const k = this.throw.k, flick = this.throw.on > 0 ? sin(PI * clamp(k / 0.5)) : 0, breath = sin(this.t * (1.35 + 1.5 * n.rage) + 0.7); this.shut.to(0.60 * n.gather + 0.18 * n.low + 0.40 * this.fast + 0.75 * flick + 0.25 * stroke.w + (this.air ? clamp(abs(go.y) * 0.09, 0, 0.5) : 0) - 0.12 * n.spread + 0.07 * breath * (1 - n.dim), 22, 0.75, h); this.shut.x = clamp(this.shut.x, -0.35, 1.15); this.drawn.to((this.air ? clamp(abs(go.y) * 0.035, 0, 0.2) : 0) - 0.14 * n.gather * n.low + 0.05 * this.fast, 20, 0.85, h);
    // past a run it skims; and it goes on doing that only as long as it is not pulling up
    const slowing = pace < hypot(this.gone.x, this.gone.z) - 6 * h; this.skim = !this.air && pace > (slowing ? 5 : 2.1); this.fast += ((this.skim ? 1 : 0) - this.fast) * (1 - exp(-(this.skim ? 18 : 30) * h)); if (this.fast < 0.001) this.fast = 0;
    // now and then one arm of it jerks, by itself, its foot where it was
    if ((this.twitch -= h) <= 0) { const i = this.twitched++, l = this.arms[i * 4 % ARMS]; this.twitch = (0.5 + 1.7 * (0.5 + 0.5 * sin(i * 12.9))) / (1 + 2 * n.rage); if (this.stroke.w < 0.05) for (let j = 1; j < 7; j++) { const q = sin(PI * j / 7) * (0.8 + 0.8 * n.rage); l.v[j].y += q; l.v[j].x += l.out.x * q * 0.7; l.v[j].z += l.out.z * q * 0.7; } }
    this.high.to(this.height(), this.air ? 16 : 15, 0.82, h); this.frame();
    const most = (this.air ? 0.9 : 0.75) * S, floorY = this.ground + 0.004 * S; this.walk(h, abs(spin)); const less = exp(-h / 0.045); for (const l of this.arms) { this.pose(l); this.follow(l, h); l.skew *= less; } for (const l of this.soft) { this.hang(l); swing(l, h, l.veil ? 26 : 30, l.veil ? 6.5 : 8, 0.42, most, null, floorY); }
    if (this.likeness.show > 0.01 && this.likeness.size > 1.4) this.great.step(this, h); else this.great.idle = true;
    stroke.on--; this.throw.on--; if (this.throw.on < 0) this.throw.on = 0; if (stroke.on < 0) stroke.on = 0;
  }

  // its feet. The ground goes by under it, and each arm is lifted when its turn comes and put down as far ahead as it will be left behind. Its weight goes over to the side that stands
  walk(h, spin) {
    const { go, pace, now: n } = this, S = this.size, going = pace + spin * 0.06, stride = clamp(0.30 * S + 0.16 * pace, 0.30 * S, 0.95 * S), was = this.phase, swing = clamp(0.40 * stride / max(going, 0.05), 0.085, 0.24); this.phase += going * h / stride; let up = 0; for (const l of this.arms) if (l.k < 1) up++;
    for (const l of this.arms) {
      const on = !this.air && !this.skim && !(free(l.i) && (n.spread > 0.35 || this.stroke.w > 0.3));
      if (!on) { l.down = false; l.k = 1; l.g *= exp(-(this.air ? 20 : 26) * h); if (l.g < 0.002) l.g = 0; continue; }
      let long = 0;      // (s that its next step takes; 0: it stays down)
      if (!l.down && l.k >= 1) long = 0.08 + 0.025 * (l.i % 3);                                                  // (it comes down on them: the feet go straight there)
      else if (l.k >= 1) { const off = this.home(l, _a).distanceTo(l.foot); long = off > 0.80 * S ? 0.075 : going > 0.05 ? (floor(this.phase + l.off) !== floor(was + l.off) ? swing : 0) : off > 0.16 * S && up < (n.stun > 0.2 || n.low > 0.2 ? 4 : 2) ? 0.17 : 0; }
      if (long) { l.from.copy(l.g > 0.5 ? l.foot : l.p[9]); l.k = 0; l.long = long; l.down = false; up++; this.tilt.roll.v += l.side * 0.35 * (going > 0.05 ? 1 : 0.4); }
      if (l.k < 1) {
        l.k = min(1, l.k + h / l.long); this.home(l, _a); const left = (1 - l.k) * l.long, ahead = pace > 0.03 ? min(0.36 * S, 0.5 * max(0, stride - pace * l.long)) / pace : 0; _a.x += go.x * (left + ahead); _a.z += go.z * (left + ahead); _b.subVectors(_a, this.here); const far = hypot(_b.x, _b.z), most = 0.98 * S; if (far > most) { _a.x = this.here.x + _b.x * most / far; _a.z = this.here.z + _b.z * most / far; }
        // (up fast, held over it, and down hard)
        const e = smooth(0, 0.85, l.k), arc = sin(PI * l.k ** 0.75); l.foot.lerpVectors(l.from, _a, e); l.foot.y += arc * (0.14 + 0.5 * min(0.30, l.from.distanceTo(_a) / S * 0.3)) * S; l.toe.lerp(l.out, 1 - exp(-20 * h)).normalize(); l.g = max(l.g, l.k); if (l.k >= 1) { l.foot.copy(_a); l.down = true; l.g = 1; this.sway.y.v -= 0.045; }
      }
    }
  }

  // where an arm would be if it did as it was told at once
  pose(l) {
    const { now: n, go, stroke, t } = this, S = this.size, low = this.ground + 0.010 * S, q = clamp(this.shut.x, -0.3, 1), rr = R * 0.80 * (1 - 0.34 * q + 0.16 * n.stun), H = l.hip.set(sin(l.a) * rr + this.bend.x.x, 0.03, cos(l.a) * rr + this.bend.z.x).multiplyScalar(S).applyQuaternion(this.q).add(this.mid); H.y = max(H.y, low);
    const O = l.out.set(sin(l.a + this.turn), 0, cos(l.a + this.turn)), G = l.goal, last = JOINTS - 1, g = l.g, open = free(l.i), sp = open ? n.spread : 0, la = open ? stroke.w : 0, st = this.air ? 0 : min(1, n.stun); for (let j = 0; j < JOINTS; j++) G[j].set(0, 0, 0);
    // standing: up from under the hem to a knee higher than that, and down on its claw. (Two bones: the lower it hangs between them the higher its knees)
    if (g > 0) {
      const F = l.foot, A = KNEE * LONG * S, B = (1 - KNEE) * LONG * S, d = max(1e-4, H.distanceTo(F)), far = min(d, (A + B) * 0.995), x = (A * A - B * B + far * far) / (2 * far), up = sqrt(max(0, A * A - x * x)); _c.subVectors(F, H).multiplyScalar(1 / d); _d.copy(UP).addScaledVector(O, 0.35); _d.addScaledVector(_c, -_d.dot(_c)).normalize(); _o.copy(H).addScaledVector(_c, x * d / far).addScaledVector(_d, up);
      for (let j = 0; j < JOINTS; j++) { const s = j / last; if (s < KNEE) { const k = s / KNEE; G[j].lerpVectors(H, _o, k).addScaledVector(O, 0.035 * S * sin(PI * k)); G[j].y -= 0.030 * S * sin(PI * k); } else { const k = (s - KNEE) / (1 - KNEE); G[j].lerpVectors(_o, F, k).addScaledVector(l.toe, (0.075 * sin(PI * k ** 0.8) - 0.05 * smooth(0.75, 0.9, k) * (1 - k) * 4) * S); G[j].y += 0.02 * S * sin(PI * k); } }
      if (st > 0) for (let j = 1; j < JOINTS; j++) { const s = j / last, r = (0.10 + 0.98 * s) * S, w = 0.16 * S * sin(s * 5 + l.i * 2.1) * s; _t.set(H.x + O.x * r + O.z * w, mix(low, H.y, 1 - smooth(0, 0.32, s)) + (0.10 * exp(-(((s - 0.3) / 0.16) ** 2)) + 0.05 * max(0, sin(t * 7 + l.i * 1.9) - 0.75) * s) * S, H.z + O.z * r - O.x * w); G[j].lerp(_t, st); }
    }
    // hanging, or streaming behind it
    if (g < 1) {
      const v = go.length(), flare = (0.42 + 0.35 * clamp(1 - v * 0.6)) * (1 - 0.7 * n.gather) + 0.6 * n.spread, seg = LONG * S / last; _g.copy(H); _o.set(O.x * 1.0, 0.10 - 0.6 * clamp(v), O.z * 1.0);
      for (let j = 0; j < JOINTS; j++) {
        const s = j / last; if (j) { _t.set(O.x * flare * (1 - 0.9 * s), -1 / (1 + 0.45 * v), O.z * flare * (1 - 0.9 * s)).addScaledVector(go, -0.62 * (0.8 + 0.4 * l.own)); const w = 0.18 * sin(t * 1.7 + l.i * 2 - s * 3.4); _t.x += O.z * w; _t.z -= O.x * w; _t.normalize().lerp(_o, 1 - smooth(0.05, 0.45, s)).normalize(); _g.addScaledVector(_t, seg); _g.y = max(_g.y, low + 0.02 * S * s); } if (g > 0) G[j].lerpVectors(_g, G[j], g); else G[j].copy(_g);
      }
    }
    // drawn back to both sides, high and wide, the claws of them hanging forward over it
    if (sp > 0) for (let j = 1; j < JOINTS; j++) { const s = j / last, a = this.turn + l.side * (1.45 + 0.36 * l.m + 0.30 * s - 0.9 * smooth(0.6, 1, s)), r = (0.26 + 0.92 * s) * S; _t.set(this.mid.x + sin(a) * r, H.y + (0.74 * sin(PI * min(1, s * 0.80)) - 0.10 * l.m * s) * S, this.mid.z + cos(a) * r); G[j].lerp(_t, sp * (1 - la)); }
    // and round, all of them at once, low over the sand. Until it lets go they are wound up on the side they come from, high and curled over
    if (la > 0) {
      const both = stroke.beat === 2, side = both ? l.side : stroke.beat ? -1 : 1, order = both ? l.m / 3 : (l.side > 0 ? l.m : 3 + (2 - min(2, l.m))) / 5, far = REACH * mix(0.5, 1, smooth(0, 0.22, stroke.k)) * (1 - 0.3 * smooth(0.9, 1, stroke.k)) * (1 - 0.07 * order), coil = 1 - smooth(0, 0.16, stroke.k);
      // where the last beat left it is not always where this one starts: it is flung there round behind its back
      const end = LASH_AT(clamp(stroke.k * 1.24 - 0.14 * order - 0.10)), arc = -side * HALF_ROUND * (both ? min(end, 0.12) : end); if (l.beat !== stroke.beat) { l.beat = stroke.beat; let d = la > 0.3 ? wrap(l.arc - arc) : 0; if (abs(d) > 1 && cos(arc + d / 2) > 0) d -= sign(d) * TAU; l.skew = d; } l.arc = arc + l.skew;
      for (let j = 1; j < JOINTS; j++) {
        const s = j / last, at = LASH_AT(clamp(stroke.k * 1.24 - 0.14 * order - 0.10 * s)), a = this.turn + l.skew - side * HALF_ROUND * (both ? min(at, 0.12) : at), r = mix(0.2 * S, far, s ** 0.9); _t.set(this.here.x + sin(a) * r, mix(H.y, low + 0.010 + 0.05 * S * order, smooth(0, 0.34, s)), this.here.z + cos(a) * r);
        if (coil > 0) { const b = this.turn + l.skew + side * (HALF_ROUND + 0.55 - 0.75 * order - 0.8 * smooth(0.55, 1, s)), e = (0.24 + 1.15 * s - 0.30 * smooth(0.6, 1, s)) * S; _x.set(this.here.x + sin(b) * e, H.y + ((0.62 + 0.22 * order) * sin(PI * min(1, s * 0.86)) + 0.04 * sin(t * 13 + l.i * 2) * s) * S, this.here.z + cos(b) * e); _t.lerp(_x, coil); } G[j].lerp(_t, la);
      }
    }
  }
  // and where it is. A foot that is down is exactly where it stands
  follow(l, h) {
    const n = this.now, S = this.size, open = free(l.i), la = open ? this.stroke.w * smooth(0, 0.1, this.stroke.k) : 0, lock = l.g * (1 - min(1, n.stun)) * (open ? (1 - min(1, n.spread)) * (1 - this.stroke.w) : 1), k = 1 + 2.2 * la; for (let j = 1; j < JOINTS; j++) this.held[j] = max(lock * smooth(0.45, 0.95, j / (JOINTS - 1)), 0.6 * la);
    swing(l, h, 50 * k, 15 * k, 0.55, 0.62 * S * (1 - 0.4 * la), this.held, this.ground + 0.004 * S);
  }
  // what hangs from it: down, then along the sand after it
  hang(l) {
    const { now: n, go, t } = this, S = this.size, low = this.ground + 0.012 * S, a = l.a, G = l.goal, seg = l.long * S / (JOINTS - 1) * (1 - 0.3 * n.gather), rr = l.r * (l.veil ? 1 - 0.34 * clamp(this.shut.x) : 1); l.hip.set(sin(a) * rr + this.bend.x.x * 0.5, l.high, cos(a) * rr + this.bend.z.x * 0.5).multiplyScalar(S).applyQuaternion(this.q).add(this.mid); l.hip.y = max(l.hip.y, low);
    const b = this.turn + this.tilt.yaw.x + (l.veil ? a : PI + (a > PI ? a - TAU : a) * 0.35), bx = sin(b), bz = cos(b), sag = this.air ? 1 : 0.55; G[0].copy(l.hip); _g.copy(l.hip);
    for (let j = 1; j < JOINTS; j++) { const s = j / (JOINTS - 1), w = 0.22 * sin(t * (0.9 + 0.13 * l.i) + l.i * 1.7 - s * 4) * (0.3 + s); _t.set(bx * (0.35 + 0.5 * (1 - sag)) + bz * w, -sag - 0.5 * (1 - n.spread), bz * (0.35 + 0.5 * (1 - sag)) - bx * w).addScaledVector(go, -0.9); if (this.air) _t.y -= 0.4; _t.normalize(); const y = _g.y + _t.y * seg; if (y < low) { _t.y = (low - _g.y) / seg; const f = sqrt(max(0, 1 - _t.y * _t.y)) / (hypot(_t.x, _t.z) || 1); _t.x *= f; _t.z *= f; } _g.addScaledVector(_t, seg); G[j].copy(_g); }
  }

  // --- and out to be drawn
  // one arm into its row: where its points are, how thick (`size`: m to its unit), which way is across it (_b, at its root) and how hot: `hot` as it strikes, `glow` at its root
  row(o, l, size, hot, glow) {
    const J = this.joints; for (let j = 0; j < JOINTS; j++) {      // (the way across it is carried along it, so that no ring of it ever turns on the one before)
      const i = (o * 2 * JOINTS + j) * 4, q = i + JOINTS * 4, a = l.p[max(0, j - 1)], b = l.p[min(JOINTS - 1, j + 1)]; _t.subVectors(b, a); if (_t.lengthSq() > 1e-12) _t.normalize(); _c.copy(_b).addScaledVector(_t, -_b.dot(_t)); if (_c.lengthSq() > 1e-4) _b.copy(_c).normalize();
      J[i] = l.p[j].x; J[i + 1] = l.p[j].y; J[i + 2] = l.p[j].z; J[i + 3] = l.wide[j] * size * (1 + hot * THROWN[j]); J[q] = _b.x; J[q + 1] = _b.y; J[q + 2] = _b.z; J[q + 3] = max(hot * OUTER[j], glow * ROOT[j]);
    }
  }
  draw(dt) {
    const { now: n, want: W, uniforms: U } = this, S = this.size, M = U.uFrame.value.elements, hurt = this.flash; _x.set(1, 0, 0).applyQuaternion(this.q); _y.set(0, 1, 0).applyQuaternion(this.q); _z.set(0, 0, 1).applyQuaternion(this.q); M[0] = _x.x * S; M[1] = _x.y * S; M[2] = _x.z * S; M[3] = _y.x * S; M[4] = _y.y * S; M[5] = _y.z * S; M[6] = _z.x * S; M[7] = _z.y * S; M[8] = _z.z * S;
    this.flash = max(0, this.flash - dt * 6); U.uMid.value.copy(this.mid); U.uFoot.value.copy(this.here); U.uUnit.value = S; U.uGround.value = this.ground; U.uFloor.value = this.floor; U.uBell.value.set(this.shut.x, this.drawn.x, n.stun, 0); U.uBend.value.set(this.bend.x.x, this.bend.z.x); U.uLate.value.set(this.late.x.x, this.late.y.x, this.late.z.x); U.uRage.value = n.rage;
    const flicker = 1 - n.stun * (0.45 + 0.25 * sin(this.t * 23) * sin(this.t * 7.3)); U.uLight.value.x = this.glow * (this.shines || 1) * (1 - 0.92 * n.dim) * flicker * (0.94 + 0.06 * sin(this.t * 0.9)); U.uRibs.value = clamp(this.ribs) * (1 - n.pale); U.uFlash.value = hurt * hurt; U.uGone.value = this.coast.selves ? n.pale : 0;
    // what it looks at, and the ember it looks with: narrow, and wide open as it is about to strike
    const look = W.look || this.jelly; _a.subVectors(look, this.mid).addScaledVector(UP, 0.03); const far = _a.length() || 1, tell = clamp(this.ribs) * (1 - n.pale); this.gaze.x.to(clamp(_a.dot(_x) / far * 1.5, -1, 1) * (1 - n.stun * 0.7), 24, 0.95, dt); this.gaze.y.to(clamp(_a.dot(_y) / far * 1.4, -1, 1) - 0.5 * n.stun - 0.6 * n.dim, 24, 0.95, dt);
    this.blink -= dt; if (this.blink < 0) this.blink = this.ribs > 0.05 || this.stroke.w > 0.1 ? 0.8 : 4.2 + 2.6 * abs(sin(this.t * 7.7)); const shut = this.blink < 0.24 ? sin(PI * this.blink / 0.24) : 0; n.lids = this.eased.lids.to(W.lids * (1 - 0.55 * n.stun) * (1 - n.dim), 22, 0.95, dt); const burn = this.burn.to(0.62 + 0.25 * n.rage + 0.9 * tell, 16, 0.7, dt), eye = (1 - 0.95 * n.dim) * (1 - 0.6 * n.stun) * (1 - 0.7 * shut); U.uEye.value.set(this.gaze.x.x, this.gaze.y.x, clamp(n.lids * (0.26 + 0.12 * n.rage + 0.7 * tell) * (1 - shut)), max(0, burn) * eye * (1 - 0.5 * (1 - n.lids)));
    for (const l of this.arms) {
      const hot = free(l.i) ? this.stroke.w * smooth(0.02, 0.16, this.stroke.k) * (1 - smooth(0.9, 1, this.stroke.k)) : 0; _t.subVectors(l.p[1], l.p[0]).normalize(); _b.set(cos(l.a + this.turn), 0.05, -sin(l.a + this.turn)); _b.addScaledVector(_t, -_b.dot(_t)).normalize();
      this.row(l.i, l, S, hot, tell * 0.5);
    }
    for (const l of this.soft) { _b.set(cos(l.a + this.turn), 0, -sin(l.a + this.turn)); this.row(ARMS + l.i, l, S, 0, tell * 0.5); }
    const L = this.likeness, big = grown(L.size), there = this.coast.selves, own = !there || n.pale < 0.999; this.beneath(L.show * big, big); this.tex.needsUpdate = true;
    const [A, B, C] = this.points; A.p.copy(this.mid).addScaledVector(_y, 0.17 * S); A.r = 0.27 * S; B.p.copy(this.mid).addScaledVector(_y, 0.0); B.r = 0.24 * S; C.p.copy(this.mid).lerp(this.here, 0.45); C.r = 0.2 * S;
    U.uLike.value.set(L.size, L.show * small(L.size) * (there ? 1 - n.pale : 1), L.lead.x, L.lead.y); for (const q in this.meshes) if (q !== 'great') this.meshes[q].visible = own; this.meshes.likeness.visible = own && U.uLike.value.y > 0.01; there?.guest(n.pale > 0.001 ? this : null);
  }
  // the great one
  beneath(show, big) {
    const g = this.great, m = this.meshes.great, U = this.uniforms, K = g.K, n = this.now; m.visible = show > 0.01; if (!m.visible) return; if (g.idle) { g.idle = false; g.begin(this); }
    const M = U.uDeepFrame.value.elements; g.x.toArray(M, 0); g.y.toArray(M, 3); g.z.toArray(M, 6); for (let i = 0; i < 9; i++) M[i] *= g.K; U.uDeepMid.value.copy(g.mid); const tell = clamp(this.ribs), live = (1 - 0.9 * n.dim) * (1 - 0.6 * min(1, n.stun)); U.uDeep.value.set(show, sin(g.t * 0.62) + 0.8 * g.rear.x, max(tell, 0.5 * max(0, g.lunge.x)) * live, K); m.material.uniforms.uEye.value.set(g.gx.x, g.gy.x, clamp(0.34 + 0.6 * tell) * live, (0.75 + 0.9 * tell + 0.3 * n.rage) * live);
    const { order, arms, eye } = g; for (const l of arms) l.far = l.p[5].distanceToSquared(eye); for (let i = 1; i < GREAT; i++) { const o = order[i]; let j = i; while (j > 0 && arms[order[j - 1]].far < arms[o].far) { order[j] = order[j - 1]; j--; } order[j] = o; }      // (the furthest first)
    for (let i = 0; i < GREAT; i++) { const l = arms[order[i]]; _b.set(0.02, 1, 0.03); this.row(ARMS + SOFT + i, l, K, 0, 0); }
  }
  dispose() { this.sleep(); this.holder.removeFromParent(); this.tex.dispose(); this.uniforms.uCracks.value.dispose(); for (const m of Object.values(this.meshes)) { m.geometry.dispose(); m.material.dispose(); } }
}

// ------------------------------------------------------------------ the past selves
export class Selves {
  constructor(coast) {
    this.coast = coast; coast.selves = this; this.t = 0; const c = (n, d) => ({ value: lit(n, d) }), n = MANY + 1, [body, like] = selfShape();
    this.list = Array.from({ length: MANY }, () => ({ at: V(), face: 0, show: 0, side: 0, hot: 0, lean: 0, low: 0, down: 0, wrong: 0, flash: 0, own: null, freed: 0 }));
    // what each is doing, eased; the last is the first soldier, when it stands among them
    this.moving = Array.from({ length: n }, (_, i) => ({ own: i < MANY ? (i * 0.618 + 0.21) % 1 : 0.5, was: V(), go: V(), fresh: true, phase: 0, sx: 0, sz: 0, pitch: new Spring(), roll: new Spring(), low: new Spring(), gx: new Spring(), gy: new Spring(), fx: new Spring(), fy: new Spring(), fz: new Spring(), blink: 1 + i * 0.7, far: 0 })); this.order = Array.from({ length: n }, (_, i) => i); this.eye = V(0, 1, 0); this.host = null; this.guestRow = { at: null, face: 0, show: 0, side: 0, hot: 0, lean: 0, low: 0, down: 1, wrong: 0, flash: 0, like: null };
    this.uniforms = { ...coast.uniforms, uUnit: { value: unit() }, uTall: { value: LOOK.num('farbell-selves-size', 1.55) }, uFloor: { value: 0 }, uPale: c('farbell-pale', '#b4c0d4'), uPearl: c('farbell-pearl', '#dfe2ee'), uHot: { value: new THREE.Color(hostile('farbell')).convertSRGBToLinear() }, uTeal: c('jelly-color', '#2ff0c4'), uOwn: { value: new THREE.Vector3(...LOOK.nums('farbell-selves-own', [0.12, 0.55, 0.9])) }, uSelf: { value: new THREE.Vector4(...LOOK.nums('farbell-selves', [0.8, 0.24, 0.9, 0.9])) }, uDeepest: { value: V(1, 0, 0) }, uCracks: { value: crackMap() } };
    this.rows = ['iAt', 'iPose', 'iHow', 'iWalk', 'iLike', 'iLook', 'iSkin', 'iRim'].map((name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); a.name = name; return a; }); this.rows.push(Object.assign(new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), { name: 'iFling', usage: THREE.DynamicDrawUsage }));
    const many = (g) => { const q = new THREE.InstancedBufferGeometry(); q.index = g.index; for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); for (const a of this.rows) q.setAttribute(a.name, a); q.instanceCount = 0; return q; };
    this.holder = new THREE.Group(); this.holder.name = 'the past selves'; coast.root.add(this.holder);
    this.meshes = { bodies: meshOf('the past selves', many(body), this.uniforms, SELF_V, SELF_F, 1, { ...GHOST, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), likenesses: meshOf('the past selves\' likenesses', many(like), this.uniforms, SELF_LIKE_V, SELF_LIKE_F, -1, { ...BELOW, side: THREE.DoubleSide }) };
    this.meshes.bodies.onBeforeRender = (r, s, camera) => { this.eye.setFromMatrixPosition(camera.matrixWorld); }; for (const m of Object.values(this.meshes)) { m.visible = false; this.holder.add(m); }
  }
  // (it is broken another way every time it comes among them: nobody is to know it by its bell)
  guest(soldier) { if (soldier && !this.host) this.moving[MANY].own = (this.moving[MANY].own + 0.377) % 1; if (this.host && !soldier) { this.host = null; this.moving[MANY].fresh = true; } else this.host = soldier; }
  // one of them, dt later
  move(s, m, dt) {
    if (m.fresh || dt <= 0 || s.at.distanceTo(m.was) > 0.7) { if (m.fresh) { m.go.set(0, 0, 0); m.pitch.set(s.lean * 0.52); m.low.set(s.low); } m.was.copy(s.at); m.fresh = false; if (dt <= 0) return; }
    _a.subVectors(s.at, m.was); const step = hypot(_a.x, _a.z), stride = 0.105; m.was.copy(s.at); m.fx.to(clamp(-_a.x / dt * 0.22, -0.6, 0.6), 13, 0.65, dt); m.fy.to(clamp(-_a.y / dt * 0.34, -0.25, 1.15), 13, 0.65, dt); m.fz.to(clamp(-_a.z / dt * 0.22, -0.6, 0.6), 13, 0.65, dt); _b.copy(m.go); m.go.lerp(_a.multiplyScalar(1 / dt), 1 - exp(-20 * dt)); _b.subVectors(m.go, _b);
    m.phase = (m.phase + step / stride) % 1; const v = hypot(m.go.x, m.go.z); if (step > 1e-5 && v > 1e-3) { const k = 1 - exp(-step / 0.02), most = min(1, v / 0.05) * 0.62 * stride; m.sx += (m.go.x / v * most - m.sx) * k; m.sz += (m.go.z / v * most - m.sz) * k; }
    const sn = sin(s.face), cs = cos(s.face), fwd = m.go.x * sn + m.go.z * cs, side = m.go.x * cs - m.go.z * sn; m.pitch.v -= (_b.x * sn + _b.z * cs) * 1.6; m.roll.v += (_b.x * cs - _b.z * sn) * 1.6; if (s.flash > 0.95) m.pitch.v -= 60 * dt; m.pitch.to(s.lean * 0.52 + clamp(fwd * 0.16, -0.3, 0.3), 11 + 2 * m.own, 0.9, dt); m.roll.to(clamp(-side * 0.16, -0.3, 0.3) + 0.05 * (m.own - 0.5), 11, 0.9, dt); m.low.to(s.low, 16, 0.95, dt);
    _c.subVectors(this.coast.uniforms.uJ.value, s.at); _c.y -= 0.02; const l = _c.length() || 1; m.gx.to(clamp((_c.x * cs - _c.z * sn) / l * 1.5, -1, 1), 9, 0.95, dt); m.gy.to(clamp(_c.y / l * 1.4, -1, 1), 9, 0.95, dt); m.blink -= dt; if (m.blink < 0) m.blink = 5 + 4 * m.own;
  }
  write(o, s, m) {
    const [A, P_, H, W, L, K, C, D, F] = this.rows, i = o * 4, l = s.like, own = s.own, up = clamp(s.down); A.array[i] = s.at.x; A.array[i + 1] = s.at.y; A.array[i + 2] = s.at.z; A.array[i + 3] = s.face; P_.array[i] = clamp(s.show); P_.array[i + 1] = m.pitch.x * up; P_.array[i + 2] = m.low.x; P_.array[i + 3] = up; H.array[i] = s.side; H.array[i + 1] = clamp(s.hot); H.array[i + 2] = m.own; H.array[i + 3] = m.roll.x * up;
    W.array[i] = m.phase + m.own * 0.12; W.array[i + 1] = m.sx; W.array[i + 2] = m.sz; W.array[i + 3] = smooth(0.02, 0.09, abs(s.at.y - this.uniforms.uFloor.value)); F.array[o * 3] = m.fx.x; F.array[o * 3 + 1] = m.fy.x; F.array[o * 3 + 2] = m.fz.x;
    if (l) { L.array[i] = 1; L.array[i + 1] = l.show * small(l.size); L.array[i + 2] = l.lead.x; L.array[i + 3] = l.lead.y; } else { const d = hypot(this.eye.x - s.at.x, this.eye.z - s.at.z) || 1, a = 0.25 * clamp(s.wrong); L.array[i] = mix(1, HUGE, clamp(s.wrong)); L.array[i + 1] = 1; L.array[i + 2] = (this.eye.x - s.at.x) / d * a; L.array[i + 3] = (this.eye.z - s.at.z) / d * a; }
    const shut = m.blink < 0.26 ? sin(PI * m.blink / 0.26) : 0; K.array[i] = m.gx.x; K.array[i + 1] = m.gy.x; K.array[i + 2] = up * 0.86 * (1 - shut); K.array[i + 3] = max(0, s.flash || 0);
    // its own colours are only its glass, never its light (that says whose side it is on), and while there are sides hardly in its bell: a red one is not the Farbell's, a teal one not yet yours
    if (own) { own.skin.toArray(C.array, i); own.rim.toArray(D.array, i); } C.array[i + 3] = own ? 1 - abs(s.side) : 0; D.array[i + 3] = own ? s.freed : 0;
  }
  update(dt) {
    this.uniforms.uFloor.value = this.coast.tide?.y ?? this.coast.land.at(0, 0); this.t += dt; const h = this.host, G = this.guestRow, { moving, order, list, eye } = this; if (h) { const n = h.now; Object.assign(G, { face: h.face, show: n.pale, hot: h.ribs, lean: h.want.lean, low: h.want.low, flash: h.flash, like: h.likeness }); G.at = h.at; G.side = -1 * n.pale; } else G.show = 0;
    let n = 0; for (let i = 0; i <= MANY; i++) { const s = i < MANY ? list[i] : G, m = moving[i]; if (!(s.show >= 0.01)) { m.fresh = true; continue; } this.move(s, m, dt); m.far = (eye.x - s.at.x) ** 2 + (eye.z - s.at.z) ** 2; let j = n++; while (j > 0 && moving[order[j - 1]].far < m.far) { order[j] = order[j - 1]; j--; } order[j] = i; }      // (the furthest first)
    for (let o = 0; o < n; o++) { const i = order[o]; this.write(o, i < MANY ? list[i] : G, moving[i]); }
    for (const m of Object.values(this.meshes)) { m.visible = n > 0 && !(this.afloat && m === this.meshes.likenesses); m.geometry.instanceCount = n; } if (n) for (const a of this.rows) a.needsUpdate = true;      // (afloat: out over the sea, which holds no likeness: farbell-home.js)
  }
  sleep() { for (const s of this.list) s.show = 0; this.afloat = false; this.host = null; for (const m of Object.values(this.meshes)) m.visible = false; }
  dispose() { this.holder.removeFromParent(); if (this.coast.selves === this) this.coast.selves = null; for (const m of Object.values(this.meshes)) { m.geometry.dispose(); m.material.dispose(); } }
}
