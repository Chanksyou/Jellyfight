// The Paleshore's crater: what has grown in it since the sea went. Great prisms of gypsum lean in from the walls and cross overhead, cubes of salt have
// built themselves up in steps by the pool, fans of thin blades stand between them, and three nodules lie broken open, banded like agate and lined with points.
// The spring in the pool never slept, so all of it is awake from the first.
//
// It rings. A step beside a crystal lights it from the foot up in the jelly's colour, and it hands the light on to its neighbours, a little less each time,
// until it is gone (`ring`, `pass`). A landing sets off the whole crater, in a wave going out from where it was. A bug sets them off too, in the corruption's
// colour, so one is seen coming. Stand still, and they breathe light, all in time.
// Glasswings rest on the crystals like petals. One that rings throws them off: they go round over the pool, on the side the jelly is not, and settle on another; and every few seconds a few go up by themselves (`stir`). A few slow
// Lapidaries graze the crystals' feet, points of their own on their backs, and what they rasp rings very faintly; a landing makes them draw in.
//
// Drawing: every crystal is one box of the same mesh, bent into a prism, a blade or a cube by four attributes. There is no second look at the scene: a pixel
// follows its own ray into the crystal, through what is flawed in there, to the face it leaves by (`leave`), and works out what lies that way. 5 draws: the
// crystals, the greatest of them once more in the pool, the nodules, the Glasswings, the Lapidaries. Nothing from GONE off.
import * as THREE from 'three';
import { bus } from './events.js';
import { LOOK } from './look.js';
import { PLAY, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { livingMesh } from './jungle-plants.js';
import { upload } from './batch.js';
import { CLEAR } from './mire-wood.js';
import { LIKENESS, LIKENESS_FRAGMENT, LIKENESS_VERTEX } from './shore-mirror.js';
import { SALT } from './shore-salt.js';
import { SKY } from './shore-horizon.js';

const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0), { cos, sin, min, max, hypot } = Math;
const BELLS = 72;                        // the most that ring each on its own; the small ones go with the great one they stand by
export const GONE = 4.5;                 // m: no nearer than this, nothing of a place far off is drawn
const WILD = LOOK.nums('shore-wild-pace', [0.5, 0.62, 0.6])[2];      // how fast the Glasswings' clock goes while they fly
const RUN = 0.85, HAND = 0.6;            // m/s that the light climbs; and how much of it is handed on
const PRISM = 0, CUBE = 1;
const between = (r, a, b) => a + (b - a) * r();

// What a crystal is like: all of one family, and no two the same. How often; how its faces shine, how finely they are lined along it, how far it grew in layers, how rusty its foot is (0..1 each); how milky and how clear,
// the least and the most; and its colour: between these two, and how pale
const TONES = { clear: ['shore-crystal-clear', '#cfdbe2'], smoke: ['shore-crystal-smoke', '#56749a'], deep: ['shore-crystal-deep', '#14608a'], brown: ['shore-crystal-brown', '#6b6056'], straw: ['shore-crystal-straw', '#a99e84'], dust: ['shore-salt-dust', '#777273'] };
const HABITS = [
  { often: 0.18, shine: 1, lines: 0, layers: 0.1, rust: 0.05, milk: [0, 0.1], see: [0.9, 1], of: ['smoke', 'dust'], tone: 0.42 },            // dark and clear as water, and it catches the light
  { often: 0.18, shine: 0.45, lines: 1, layers: 0.1, rust: 0.2, milk: [0.1, 0.3], see: [0.2, 0.35], of: ['smoke', 'clear'], tone: 0.62 },   // lined, like satin
  { often: 0.15, shine: 0.7, lines: 0.2, layers: 1, rust: 0.2, milk: [0.1, 0.3], see: [0.6, 0.8], of: ['deep', 'smoke'], tone: 0.7 },       // in layers, with the ghost of the smaller one it was
  { often: 0.17, shine: 0.35, lines: 0.15, layers: 0.2, rust: 0.15, milk: [0.7, 1], see: [0, 0], of: ['smoke', 'clear'], tone: 0.7 },       // milk, from the foot up
  { often: 0.15, shine: 0, lines: 0.1, layers: 0.1, rust: 0.4, milk: [0.05, 0.25], see: [0, 0], of: ['dust', 'smoke'], tone: 0.85 },        // worn dull
  { often: 0.17, shine: 0.6, lines: 0.2, layers: 0.3, rust: 0.6, milk: [0.05, 0.25], see: [0.4, 0.6], of: ['brown', 'straw'], tone: 0.8, clay: true },  // smoky brown to straw, from the clay it grew in (prisms only: a brown cube looks like wood, and a brown fan like a leaf)
];
// Which of them each is. The great ones never the same as those beside them (but what grew out of one root is all alike: `like`), the small ones round and round
function deal(list) {
  const dealt = HABITS.map(() => 0), roots = {}, done = [];
  return list.map((k, i) => {
    let kind = roots[k.like]; const big = k.great || k.kind === CUBE, at = [0, 1, 2].map((m) => [k.x, k.y, k.z][m] + k.d[m] * k.long * 0.5);
    if (kind === undefined && big) { const by = done.map((o) => [hypot(...at.map((v, m) => v - o.at[m])), o.kind]).sort((a, b) => a[0] - b[0]).slice(0, 4).map((o) => o[1]), due = HABITS.map((h, n) => (by.includes(n) ? 1e3 : 0) + (h.clay && (k.kind === CUBE || k.like !== undefined) ? 1e4 : 0) + (dealt[n] + 1) / h.often); kind = due.indexOf(min(...due)); dealt[kind]++; }
    if (kind === undefined) { let u = k.like ?? (i * 0.618034) % 1; kind = 0; while (kind < HABITS.length - 1 && (u -= HABITS[kind].often) >= 0) kind++; }
    if (big) done.push({ at, kind }); if (k.like !== undefined) roots[k.like] = kind; return kind;
  });
}
function habitOf({ own, milk }, kind) {
  const own_ = (k) => (own * k) % 1, near = (v, k) => min(1, max(0, v + 0.24 * (own_(k) - 0.5))), h = HABITS[kind];
  return { see: between(() => own_(11.9), ...h.see), milk: between(() => milk, ...h.milk), tone: h.tone * (0.8 + 0.4 * own_(5.3)), habit: [near(h.shine, 19.1), near(h.lines, 43.7), near(h.layers, 29.9), near(h.rust, 57.3)] };
}

// --- where they stand ----------------------------------------------------------------
// { list: [{ x, y, z, d (which way it grows), turn, long, rx, rz, tip, kind, hue, milk, own, bell }], the greatest first; bells: [{ x, y, z, d, long }]; nodules: [{ x, y, z, r, d }] }
export function growCrystals(land, place, random) {
  const list = [], bells = [], nodules = [], R = (a, b) => between(random, a, b), { at } = land, on = (a, d) => [place.x + cos(a) * d, place.z + sin(a) * d];
  const unit = (x, y, z) => { const l = hypot(x, y, z); return [x / l, y / l, z / l]; };
  const put = (x, z, d, long, rx, rz, more) => { const sink = 0.012 + rx * 1.3, c = { x: x - d[0] * sink, y: at(x, z) - d[1] * sink, z: z - d[2] * sink, d, long: long + sink, rx, rz, turn: random() * TAU, tip: 1 - min(0.5, R(0.7, 1.9) * rx / long), kind: PRISM, hue: R(0, 1), milk: random() ** 1.6, own: random(), bell: 0, ...more }; list.push(c); return c; };
  // out of the ground where it stands, and (u, v) to the side: on a wall a small one that stood straight up would show its foot
  const out = (x, z, u, v) => unit((at(x - 0.015, z) - at(x + 0.015, z)) / 0.03 + u, 1, (at(x, z - 0.015) - at(x, z + 0.015)) / 0.03 + v);
  const bell = (c) => { if (bells.length >= BELLS) return c; c.bell = bells.length; bells.push({ x: c.x, y: c.y, z: c.z, d: c.d, long: c.long, thick: c.rx, near: [], rung: -9, k: 0 }); return c; };
  const nearest = (x, z) => { let b = 0, d = 9; bells.forEach((p, i) => { const q = hypot(p.x - x, p.z - z); if (q < d) { d = q; b = i; } }); return b; };
  // round the wall, but for the way in: a clump at a time, its greatest leaning in over the floor, this way and that by turns so they cross
  const CLUMPS = 9, OPEN = 0.72;
  for (let k = 0; k < CLUMPS; k++) {
    const a = place.a + OPEN + (TAU - 2 * OPEN) * (k + 0.5 + R(-0.22, 0.22)) / CLUMPS; let foot = 0.3; while (foot < 0.72 && at(...on(a, foot)) < at(place.x, place.z) + 0.1) foot += 0.02;
    const side = k % 2 ? 1 : -1, end = k === 0 || k === CLUMPS - 1, [x, z] = on(a, foot + 0.03);
    const inward = R(0.55, 1.05) * (end ? 0.6 : 1), across = side * R(0.15, 0.6);
    bell(put(x, z, unit(-cos(a) * inward - sin(a) * across, 1, -sin(a) * inward + cos(a) * across), R(0.42, 0.6) * (end ? 0.72 : 1), R(0.034, 0.054), R(0.03, 0.05), { great: true }));
    for (let i = 0, n = 3 + (random() * 3 | 0); i < n; i++) {
      const b = a + R(-0.3, 0.3), [u, v] = on(b, foot + R(-0.05, 0.13)), lean = R(0.1, 1.1), aside = R(-0.9, 0.9), l = R(0.13, 0.34);
      bell(put(u, v, unit(-cos(b) * lean - sin(b) * aside, 1, -sin(b) * lean + cos(b) * aside), l, l * R(0.075, 0.13), l * R(0.06, 0.13), { great: true }));
    }
  }
  // a few on the rim, straight up: what is seen of the place from the middle of the map
  for (let k = 0; k < 6; k++) { const a = place.a + OPEN + 0.25 + (TAU - 2 * OPEN - 0.5) * (k + R(0.2, 0.8)) / 6, [x, z] = on(a, R(0.68, 0.8)), l = R(0.2, 0.42); if (max(Math.abs(x), Math.abs(z)) < PLAY - 0.06) bell(put(x, z, unit(cos(a) * R(-0.2, 0.35), 1, sin(a) * R(-0.2, 0.35)), l, l * R(0.075, 0.12), l * R(0.07, 0.11), { great: true })); }
  // cubes of salt by the pool, each pile of them all one way round, the next grown out of the last one's corner
  for (let k = 0; k < 5; k++) {
    const a = place.a + (k < 2 ? (k ? 1 : -1) * R(0.55, 0.85) : R(1.2, 5)), [x, z] = on(a, R(0.3, 0.4)), turn = random() * TAU, d = unit(R(-0.16, 0.16), 1, R(-0.16, 0.16)); let s = R(0.042, 0.066), u = x, v = z;
    for (let i = 0, n = 4 + (random() * 4 | 0); i < n; i++) {
      const c = put(u, v, d, s * R(1.0, 1.7), s, s, { kind: CUBE, turn, tip: 1, hue: R(0.1, 0.55), milk: R(0.35, 0.8), great: s > 0.03 }); if (i === 0) bell(c); else c.bell = nearest(u, v);
      const b = turn + (random() * 4 | 0) * TAU / 4 + TAU / 8; u += cos(b) * s * R(0.8, 1.35); v += sin(b) * s * R(0.8, 1.35); s *= R(0.55, 0.95);
    }
  }
  // fans: blades as thin as a petal, out of one root
  for (let k = 0; k < 7; k++) {
    const a = place.a + (k < 2 ? (k ? 1 : -1) * R(0.5, 0.8) : R(0.9, 5.4)), [x, z] = on(a, R(0.42, 0.62)), way = random() * TAU, n = 9 + (random() * 5 | 0), l = R(0.09, 0.19), hue = R(0, 1), into = R(0.1, 0.6); let first = null;
    for (let i = 0; i < n; i++) {
      const f = (i / (n - 1) - 0.5) * 2.3 + R(-0.06, 0.06), d = unit(cos(way) * sin(f) - cos(a) * into * 0.6, cos(f), sin(way) * sin(f) - sin(a) * into * 0.6), long = l * (0.72 + 0.4 * cos(f)) * R(0.85, 1.1);
      const c = put(x, z, d, long, long * R(0.11, 0.17), 0.0028, { turn: 'flat', way: way + TAU / 4, hue, like: hue, milk: R(0, 0.35), great: long > 0.1 }); if (first) c.bell = first.bell; else first = bell(c);
    }
  }
  // nodules, broken open toward the middle
  for (const [k, u] of [[0, 1.45], [1, 2.75], [2, 4.55]]) {
    const a = place.a + u + R(-0.2, 0.2), [x, z] = on(a, R(0.5, 0.56)), r = R(0.085, 0.125), d = unit(-cos(a) * 0.85, 0.75, -sin(a) * 0.85), b = bells.length < BELLS ? bells.length : nearest(x, z), y = at(x, z) + r * 0.42;
    if (b === bells.length) bells.push({ x, y, z, d, long: r * 1.5, thick: r, near: [], rung: -9, k: 0 });
    nodules.push({ x, y, z, r, d, bell: b, own: random() });
    const X = new THREE.Vector3().crossVectors(UP, new THREE.Vector3(...d)).normalize(), Y = new THREE.Vector3().crossVectors(new THREE.Vector3(...d), X);
    for (let i = 0, n = 84; i < n; i++) {           // (points all over the inside of it, each toward the middle of the hollow)
      const h = 0.06 + 0.92 * (i + 0.5) / n, w = Math.sqrt(1 - h * h) * r * 0.76, b2 = i * 2.4 + k, q = [0, 1, 2].map((m) => X.getComponent(m) * cos(b2) * w + Y.getComponent(m) * sin(b2) * w - d[m] * h * r * 0.74), l = r * R(0.16, 0.4), g = unit(-q[0] + d[0] * r * 0.3, -q[1] + d[1] * r * 0.3, -q[2] + d[2] * r * 0.3);
      list.push({ x: x + q[0], y: y + q[1], z: z + q[2], d: g, long: l, rx: l * R(0.24, 0.36), rz: l * R(0.24, 0.36), turn: random() * TAU, tip: R(0.35, 0.6), kind: PRISM, hue: R(0.55, 1), milk: R(0, 0.3), own: random(), like: 0.3 + k * 0.2, bell: b });
    }
  }
  // small ones round every foot, thick where the great ones come up and few further off; and a scatter that leads in from outside
  const feet = list.filter((c) => c.great && c.kind === PRISM);
  for (let i = 0; i < 415; i++) {
    const c = feet[(random() * feet.length) | 0], a = random() * TAU, o = c.rx + 0.075 * random() ** 1.7, x = c.x + c.d[0] * 0.03 + cos(a) * o, z = c.z + c.d[2] * 0.03 + sin(a) * o, l = R(0.014, 0.06) * (1 - 4 * (o - c.rx)); if (Math.max(Math.abs(x), Math.abs(z)) > PLAY - 0.02) continue;
    put(x, z, out(x, z, cos(a) * R(0.1, 0.7), sin(a) * R(0.1, 0.7)), l, l * R(0.12, 0.22), l * R(0.12, 0.22), { bell: c.bell });
  }
  for (let k = 0; k < 11; k++) { const a = place.a + R(-0.75, 0.75), [u, v] = on(a, R(0.45, 1.2)), b = nearest(u, v); for (let i = 0, n = 3 + (random() * 5 | 0); i < n; i++) { const e = random() * TAU, o = i ? R(0.008, 0.03) : 0, x = u + cos(e) * o, z = v + sin(e) * o, l = R(0.03, 0.06) * (i ? R(0.35, 0.8) : 1); if (land.water(x, z) <= 0) put(x, z, out(x, z, cos(e) * o * 25, sin(e) * o * 25), l, l * R(0.13, 0.2), l * R(0.13, 0.2), { bell: b }); } }
  bells.forEach((p, i) => { p.near = bells.map((q, j) => [j, hypot(p.x - q.x, p.z - q.z)]).filter(([j, d]) => j !== i && d < 0.3).sort((a, b) => a[1] - b[1]).slice(0, 5); });
  list.sort((a, b) => (b.great ? 1 : 0) - (a.great ? 1 : 0) || b.long - a.long);
  return { list, bells, nodules };
}

// its point leans its own way, and one in four has broken off low. Said twice: as it is drawn, and as it stops the jelly
const TOP = 'vec3 topOf(float own, float shoulder, float cube) { return cube > 0.5 ? vec3(0.0, 1.0, 0.0) : vec3((fract(own * 7.31) - 0.5) * 1.1, 1.0 - (1.0 - shoulder) * 0.62 * step(0.75, fract(own * 23.1)), (fract(own * 13.7) - 0.5) * 1.1); }';
const part = (v) => v - Math.floor(v), topOf = (k) => (k.kind ? [0, 1, 0] : [(part(k.own * 7.31) - 0.5) * 1.1, 1 - (1 - k.tip) * 0.62 * (part(k.own * 23.1) >= 0.75 ? 1 : 0), (part(k.own * 13.7) - 0.5) * 1.1]);

// --- drawing them --------------------------------------------------------------------
const VERTEX = /* glsl */`
${SHARED}
${SALT}
#include <common>
#include <logdepthbuf_pars_vertex>
// position: which of its six faces, which end of that (0, 1), and how far up: its foot, its shoulder, its point · normal.x: 1 on the faces of its point
attribute vec4 aFoot, aQuat, aSize, aLook, aHabit; attribute vec3 aBody;   // where it stands, how long · which way it grows · half as wide, as deep, where its shoulder is, cube or prism · its bell, how clear, how milky, a number of its own · what it is like (HABITS): its shine, lines, layers, rust · its colour
uniform vec4 uBells[${BELLS}];     // when each was last rung, how hard, and by whom (1: a bug)
uniform float uSmall;              // m: how far off the small ones are gone
varying vec3 vAt, vN, vIn, vTall; varying vec4 vQuat, vSize, vLook, vBell, vHabit, vFace; varying vec3 vBody, vFate;   // vFace: across a face (-1..1), half as wide as it is (m), 1 on those of its point (a cube's lid), how far up its point · vFate: three numbers of this face's own
#ifdef GLASS
uniform float uPool;
${LIKENESS_VERTEX}
#endif
vec3 turned(vec4 q, vec3 p) { return p + 2.0 * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
vec2 corner(float k, float cube) { float a = cube > 0.5 ? (min(k, 4.0) + 0.5) * 1.5707963 : k * 1.0471976; return vec2(cos(a), sin(a)) * (cube > 0.5 ? 1.4142136 : 1.0); }
${TOP}
void main() {
  float cube = aSize.w, own = aLook.w;
  vec2 a = corner(position.x, cube), b = corner(position.x + 1.0, cube), c = position.y > 0.5 ? b : a; vec3 top = topOf(own, aSize.z, cube);
  vec3 p = position.z > 1.5 ? top : vec3(c.x, position.z * aSize.z, c.y), size = vec3(aSize.x, aFoot.w, aSize.y);
  vec2 m = normalize(a + b + 1e-5); vec3 tip = cube > 0.5 ? vec3(0.0, 1.0, 0.0) : cross(top - vec3(a.x, aSize.z, a.y), vec3(b.x - a.x, 0.0, b.y - a.y));
  vec3 n = normal.x > 0.5 ? tip : vec3(m.x, 0.0, m.y);
  float far = distance(aFoot.xyz, cameraPosition), small = 1.0 - smoothstep(0.03, 0.1, aFoot.w); size *= 1.0 - small * smoothstep(uSmall * 0.7, uSmall, far);
  vIn = p; vAt = aFoot.xyz + turned(aQuat, p * size); vN = turned(aQuat, normalize(n / max(size, 1e-5)));
  vTall = vec3(p.y * aFoot.w, aFoot.w, awakeAt(aFoot.xz)); vQuat = aQuat; vSize = vec4(max(size, 1e-5), aSize.z); vLook = vec4(cube, aLook.yzw); vBell = uBells[int(aLook.x + 0.5)];
  vHabit = aHabit;
  vFace = vec4(position.y * 2.0 - 1.0, length(b - a) * 0.5 * mix(aSize.x, aSize.y, abs(m.y)), normal.x, max(0.0, position.z - 1.0));
  vFate = fract(sin((position.x * (1.0 - cube * normal.x) + 6.0 * normal.x + 1.0) * vec3(12.99, 78.23, 37.72) + own * vec3(311.7, 74.7, 191.3)) * 437.58); vBody = aBody * (0.82 + 0.36 * vFate.y);
  vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #ifdef GLASS
  likeness(vAt, uPool);
  #endif
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
#ifdef GLASS
${LIKENESS_FRAGMENT}
#endif
uniform vec3 uSaltA, uSaltB, uClear, uGold, uRust; uniform float uBreath, uFloor;
uniform vec4 uShine;               // how bright: a ring, a breath, the edges, what the spring gives them
uniform vec2 uSheen;               // how bright: the face of a clear one that is turned to the moon, the band across a lined one
varying vec3 vAt, vN, vIn, vTall; varying vec4 vQuat, vSize, vLook, vBell, vHabit, vFace; varying vec3 vBody, vFate;   // vFace: across a face (-1..1), half as wide as it is (m), 1 on those of its point (a cube's lid), how far up its point · vFate: three numbers of this face's own
const vec2 FACES[6] = vec2[6](vec2(0.8660254, 0.5), vec2(0.0, 1.0), vec2(-0.8660254, 0.5), vec2(-0.8660254, -0.5), vec2(0.0, -1.0), vec2(0.8660254, -0.5));
vec3 turned(vec4 q, vec3 p) { return p + 2.0 * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
${TOP}
// From o the way d (both as the crystal has them: a unit wide, 1 long): how far to the face it leaves by, which that is, and how much further the next would have been
vec2 leave(vec3 o, vec3 d, vec3 top, float shoulder, float cube, out vec3 face) {
  float t = 1e3, u = 1e3, q; face = vec3(0.0, -1.0, 0.0);
  if (cube > 0.5) { vec3 k = (sign(d) - (o * vec3(1.0, 2.0, 1.0) - vec3(0.0, 1.0, 0.0))) / (d * vec3(1.0, 2.0, 1.0) + sign(d) * 1e-5); t = min(k.x, min(k.y, k.z)); u = min(max(k.x, k.y), min(max(k.y, k.z), max(k.x, k.z))); face = sign(d) * (t == k.x ? vec3(1.0, 0.0, 0.0) : t == k.y ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0)); return vec2(max(t, 0.0), u - t); }
  for (int i = 0; i < 6; i++) {
    vec2 c = FACES[i]; vec3 k = vec3(c.x, 0.0, c.y); float e = dot(k, d);
    if (e > 1e-4) { q = (0.8660254 - dot(k, o)) / e; if (q < t) { u = t; t = q; face = k; } else u = min(u, q); }
    vec3 on = vec3(c.x * 0.8660254, shoulder, c.y * 0.8660254); k = cross(top - on, vec3(-c.y, 0.0, c.x)); k *= sign(k.y); e = dot(k, d);
    if (e > 1e-4) { q = dot(k, on - o) / e; if (q < t) { u = t; t = q; face = k; } else u = min(u, q); }
  }
  if (d.y < -1e-4) { q = -o.y / d.y; if (q < t) { u = t; t = q; face = vec3(0.0, -1.0, 0.0); } }
  return vec2(max(t, 0.0), u - t);
}
// what lies that way from a point in the crater: the air, or the salt, with the jelly's light on it; and the jelly, bent
vec3 beyond(vec3 q, vec3 d) {
  float down = smoothstep(0.12, -0.2, d.y); vec2 p = q.xz + d.xz * min(0.3, max(0.0, q.y - uFloor) / max(0.12, -d.y)); vec3 j = vec3(p.x, min(q.y, uFloor + 0.05), p.y) - uJ;
  vec3 air = hazeOf(d) * (0.8 + 1.1 * max(0.0, d.y)) + uMoon * pow(max(0.0, dot(d, uMoonDir)), 24.0) * 0.9;
  vec3 salt = mix(uSaltA, uSaltB, 0.45) * (mix(uUnder, uSky, 0.7) * uNight * 0.75 + uMoon * 0.22 + uJellyColor * uJellyLight * 1.4 / (dot(j, j) + uJellySoft.x));
  vec3 to = uJ + vec3(0.0, 0.06, 0.0) - q; float miss = length(to - d * max(0.0, dot(to, d)));
  return mix(air, salt, down) + uJellyColor * (smoothstep(0.045, 0.018, miss) * 0.4 + exp(-miss * 17.0) * 0.16);
}
void main() {
  #ifdef GLASS
  float seen = mirrored(); if (seen < 0.02) discard;
  #endif
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vAt; float far = length(eye); vec3 v = eye / far, n = normalize(vN);
  #ifndef GLASS
  ${CLEAR}
  if (far > ${(GONE - 0.5).toFixed(2)}) { ivec2 c = ivec2(gl_FragCoord.xy) & 1; if ((far - ${(GONE - 0.5).toFixed(2)}) * 2.0 > (float(c.x ^ c.y) * 2.0 + float(c.y) + 0.5) * 0.25) discard; }
  #endif
  float cube = vLook.x, milk = vLook.z, own = vLook.w, tall = vTall.x, up = vFace.w, lid = vFace.z, close = smoothstep(1.7, 0.5, far), px = length(fwidth(vAt)) * 0.6 + 1e-5;
  vec3 size = vSize.xyz, along = turned(vQuat, vec3(0.0, 1.0, 0.0)), wide = normalize(cross(along, n) + 1e-5), fate = vFate, flat_ = n;
  // its face. No two of one crystal are alike (fate); two looks at the noise, one drawn out along it (lines) and one not (what is worn, clouded and stained)
  vec2 skin = (cube * lid > 0.5 ? vIn.xz * size.xz : vec2(vFace.x * vFace.y, tall)) + fate.yz * 3.0; vec4 g = texture2D(uNoise, skin * vec2(9.0, 0.5)), w = texture2D(uNoise, skin * vec2(5.0, 4.0));
  float lines = vHabit.y * (1.0 - cube), gloss = clamp(vHabit.x * (0.6 + 0.6 * fate.x), 0.0, 1.0) * (1.0 - 0.6 * fate.z * smoothstep(0.46, 0.62, w.r)), edge = max(0.0, (1.0 - abs(vFace.x) - up) * vFace.y), pit = 0.0;
  n += (wide * ((g.r - 0.5) * 0.1 + (g.b + 0.6 * g.g - 0.8) * (0.02 + 0.28 * lines)) + (vec3(w.g, g.g, w.r) - 0.5) * 0.3 * (1.0 - gloss)) * close;
  if (cube > 0.5) {      // salt: some faces hollowed out in steps, off the middle, uneven, and broken away here and there
    vec3 h = vec3(vIn.x, vIn.y * 2.0 - 1.0, vIn.z), a = abs(h), across = lid < 0.5 && a.x > a.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), down = lid > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    edge = (1.0 - max(min(a.x, a.y), max(min(a.y, a.z), min(a.x, a.z)))) * size.x;
    vec2 off = (fate.yz - 0.5) * 0.9, c = vec2(dot(h, across), dot(h, down)) - off; c /= 1.0 - off * sign(c); float s = max(abs(c.x), abs(c.y)), t = (1.0 - s) * (2.2 + 2.6 * fate.z) + 0.7 * (w.r - 0.5) + 0.5 * (w.g - 0.5); t += 0.3 * sin(t * 2.3 + own * 40.0);
    float has = step(0.4, fract(fate.x * 7.0 + own)) * smoothstep(0.3, 0.46, w.a) * smoothstep(1.3, 0.6, far), wall = smoothstep(0.55, 0.85, abs(fract(t) - 0.5) * 2.0) * (1.0 - smoothstep(0.25, 0.7, fwidth(t))) * step(0.5, t);
    pit = has * min(1.0, floor(max(t, 0.0) + 0.5) * 0.34); n -= turned(vQuat, abs(c.x) > abs(c.y) ? across * sign(c.x) : down * sign(c.y)) * wall * has * 0.8;
  }
  // where an edge has been knocked, a small rough bite is out of it; and it is rounder the duller it is
  float worn = 1.0 - vHabit.x, bite = 0.008 * max(0.0, w.g * 0.9 + w.r * 0.6 - 0.9 + 0.17 * worn) * close, chip = smoothstep(0.0, 0.0006 + px * 0.5, bite - edge * 0.3);
  n = normalize(n + wide * sign(vFace.x) * smoothstep(0.001 + 0.004 * worn, 0.0, edge) * 0.5 * (1.0 - cube) * close + (w.arg - 0.5) * chip * 1.4); gloss *= 1.0 - 0.8 * chip;
  vec3 j = uJ + vec3(0.0, 0.06, 0.0) - vAt, half_ = normalize(v + uMoonDir); float dj = dot(j, j), glow = uJellyLight / (dj + uJellySoft.x), slim = smoothstep(0.0125, 0.004, min(size.x, size.z));
  vec3 light = mix(uUnder, uSky, 0.5 + 0.5 * n.y) * uNight * 0.8 + uMoon * (0.18 + 0.36 * max(0.0, dot(n, uMoonDir))) + uJellyColor * glow * (0.55 + 0.45 * max(0.0, dot(n, j / sqrt(dj + 1e-6))));
  // --- into it, if it is clear: bent at the face, through what is flawed in there, and out by whichever face it comes to
  float see = vLook.y * (0.5 + 0.5 * gloss), flaw = 0.0, behind = 0.0; vec3 mid = vIn, col = vBody * light;
  if (see > 0.03) {
    vec4 back_ = vec4(-vQuat.xyz, vQuat.w); vec3 top = topOf(own, vSize.w, cube), d = refract(-v, n, 0.66), o = clamp(vIn, vec3(-1.0, 0.0, -1.0), vec3(1.0)), l = turned(back_, d) / size, face; vec2 way = leave(o, l, top, vSize.w, cube, face);
    vec3 n2 = normalize(turned(vQuat, face / size)), out_ = refract(d, -n2, 1.45); float shut = step(dot(out_, out_), 0.1); out_ = shut > 0.5 ? reflect(d, -n2) : out_; mid = o + l * way.x * 0.45;
    float thick = min(way.x / (size.x * 1.6), 2.2), deep = thick * 0.95 + way.x * 6.0 + slim * 1.5; vec3 through = exp(-deep * (1.0 - min(vBody * 1.6, 0.95)) * 0.7);
    vec3 in_ = (beyond(vAt + d * way.x, out_) * (0.75 - 0.25 * shut) + mix(uClear, vBody, 0.5) * (uMoon * max(0.0, dot(n2, uMoonDir)) + uUnder * uNight * max(0.0, -n2.y)) * 0.35) * through + col * (0.55 * (1.0 - exp(-deep)) + 0.4 * exp(-thick * 3.5));      // (where it is thin the light comes through)
    behind = smoothstep(0.0032 + px * 1.5, 0.0, way.y) * (1.0 - 0.9 * slim) * step(0.02, o.y + l.y * way.x) * gloss;      // where two faces of its back meet
    // an old break across the inside of one in three, healed again: a wisp of cloud, seen only where the ray goes through it, that lights up as it turns to the moon. In a very few it healed in gold
    if (cube < 0.5 && fract(own * 61.0) < 0.35) {
      float a = fract(own * 17.3) * 6.2831853; vec3 k = normalize(vec3(cos(a), (fract(own * 5.1) - 0.3) * 1.6, sin(a))); float e = dot(k, l), s = dot(k, vec3(0.0, 0.3 + 0.4 * fract(own * 41.0), 0.0) - o) / (abs(e) < 1e-4 ? 1e-4 : e); vec3 at = o + l * s;
      flaw = 0.7 * smoothstep(0.46, 0.85, textureLod(uNoise, vec2(dot(at.xz, vec2(-k.z, k.x)), at.y * size.y / size.x) * 0.06 + own * vec2(7.0, 11.0), 0.0).g) * smoothstep(1.0, 0.6, length(at.xz)) * step(0.0, s) * step(s, way.x);
      in_ += mix(uClear, uGold, step(0.93, fract(own * 87.0))) * flaw * (light * 0.3 + uMoon * 0.5 * pow(abs(dot(normalize(turned(vQuat, k / size)), half_)), 6.0));
    }
    col = mix(col, in_, see);
  }
  // milk: thick at the foot, and gone this far up in one and that far in another. One that grew by fits has it in layers, each the shape its point had then; the clearest of those is a ghost, with dust settled on it
  vec3 m_ = abs(vec3(mid.x, mid.y * 2.0 - 1.0, mid.z)); float layers = vHabit.z, grown = cube > 0.5 ? max(m_.x, max(m_.y, m_.z)) * 0.5 : mid.y + (1.0 - vSize.w) * 0.9 * length(mid.xz), reach = 0.25 + 0.7 * milk + 0.8 * fract(own * 29.3), root = smoothstep(reach, reach * 0.1, mid.y);
  vec4 c4 = texture2D(uNoise, vec2(mid.x, mid.z) * mix(0.22, 0.02, layers) + vec2(own * 9.0, mix(mid.y * 3.0, grown * 6.0, layers) * size.y)); float cloud = mix(c4.g, 0.2 + 0.55 * smoothstep(0.4, 0.62, c4.r) * smoothstep(0.3, 0.6, c4.a), layers), ghost = 0.0;
  if (layers > 0.5) { float was = (grown - 0.5 - 0.35 * fract(own * 53.0)) * size.y; ghost = smoothstep(0.5, 0.8, layers) * (0.4 * exp(-was * was * 1.2e5) + 0.3 * smoothstep(-0.035, 0.0, was) * step(was, 0.0)); }
  float veil = clamp(milk * (0.2 + 1.1 * root) * (0.35 + 1.4 * cloud) + layers * 0.3 * max(0.0, cloud - 0.35) + ghost * c4.a * 1.6, 0.0, 1.0);
  col = mix(col, mix(uClear, vBody, 0.4) * light * 0.85, veil * 0.75);
  // its skin: what is worn is dusty; salt in a chip, rust and clay drawn up from the ground, and a crust of the ground itself at the very foot
  float dull = (1.0 - gloss) * (1.0 - gloss) * (0.35 + 0.8 * w.g), ground = tall - 0.012 - vSize.x * 0.6 * (1.0 - cube), rust = vHabit.w * smoothstep(min(0.035 + 0.16 * vHabit.w, 0.4 * vTall.y), 0.0, ground + 0.12 * (w.r - 0.5) + 0.06 * (g.g - 0.5));
  col *= 1.0 + 0.35 * worn * worn * close * (w.r + w.g - 1.0); col = mix(col, (vBody + 0.12 * uClear) * light, chip * 0.7); col *= (1.0 - 0.28 * pit) * (1.0 + 0.5 * lines * close * (g.b * 0.6 + g.g * 0.4 - 0.5)); col = mix(col, mix(uRust, uClear, 0.25 * cube) * light * (0.6 + 0.8 * w.g), rust * (0.75 - 0.35 * cube));
  // its edges take the light in, here and there: what is seen of them far off is no wider and only dimmer. Those behind show through it
  float thin = 0.0014 / (0.0014 + px), line = smoothstep(0.0014 + px, 0.0, edge) * thin, rim = exp(-edge * 260.0) * (1.0 - 0.9 * slim), struck = smoothstep(0.3, 0.9, fate.x) * smoothstep(0.42, 0.62, g.r); behind *= 1.0 - veil;
  col += (uClear * light * (0.9 * line * struck + 0.2 * rim * gloss) + mix(uClear, vBody, 0.4) * light * behind * 0.35) * uShine.z;
  // and it shines: what stands round about in it, the moon and the jelly on it. A clear one has one whole face alight, toward the bright side of the sky (always a little to the right of whoever looks: with the moon alone most
  // would have none), a lined one a broad soft band across it, that slides as one goes by, and a worn one nothing
  float turn_ = 1.0 - max(0.0, dot(n, v)), glance = 0.045 + 0.95 * turn_ * turn_ * turn_ * turn_ * turn_, tight = mix(7.0, 90.0, gloss), glass = smoothstep(0.55, 0.95, vHabit.x), at = tall / vTall.y; vec3 r = reflect(-v, n);
  col = mix(col, hazeOf(r) * 1.1 + uMoonGlow * 0.12 * smoothstep(0.55, 1.0, dot(r, uMoonDir)), glance * 0.85 * (0.15 + 0.85 * gloss));
  col += (uMoon * pow(max(0.0, dot(n, half_)), tight) * (1.0 - 0.65 * cube) + uJellyColor * min(glow, 0.9) * pow(max(0.0, dot(n, normalize(v + normalize(j)))), tight * 0.7)) * 0.6 * gloss;
  if (glass > 0.0) { vec3 b = normalize(v + 0.8 * vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x)); b = normalize(b - along * dot(along, b) * (1.0 - lid)); col += uMoon * uClear * glass * smoothstep(0.82, 0.97, dot(flat_, b)) * (0.36 + 0.2 * fate.x) * uSheen.x; }
  if (lines > 0.4) { float over = dot(along, v) - 0.6 + (at - 0.5) * 0.9 + 0.1 * (g.b - 0.5); col += uClear * light * lines * exp(-over * over * 18.0) * max(0.0, dot(n, v)) * (0.45 + 0.55 * fate.x) * uSheen.y; }
  col = mix(col, mix(uSaltA, uSaltB, w.g) * light * 0.8, smoothstep(0.013, 0.002, ground - 0.02 * (w.g - 0.5)) * 0.8 * smoothstep(0.03, 0.12, vTall.y));
  // --- light of its own. The jelly's goes in beside it and comes out where it is milky and at the point; a ring climbs from the foot, along every edge; and it breathes
  float held = glow / (glow + 0.55), point = smoothstep(0.72, 1.0, at), rest = 0.13 + 0.3 * rim * gloss + 0.3 * point + 0.4 * veil + 0.4 * flaw, where = 0.13 + 1.1 * line + 0.42 * rim + 0.5 * behind + 0.35 * point + 0.3 * veil + 0.4 * flaw + 0.1 * dull;
  float since = uT - vBell.x - tall / ${RUN.toFixed(2)}, rung = vBell.y * smoothstep(-0.06, 0.1, since) * (0.5 * exp(-max(since, 0.0) * 1.35) + 0.7 * exp(-since * since * 30.0));
  float breath = uBreath * (0.5 - 0.5 * cos(uT * 1.15 - tall * 3.0)) * (0.4 + 0.6 * at);
  col += uJellyColor * (rest * held * 0.2 * exp(-tall * 2.0) + where * (rung * uShine.x * (1.0 - vBell.z) + breath * uShine.y)) + uCorrupt * where * rung * uShine.x * 0.8 * vBell.z
    + mix(vBody, uClear, 0.3) * rest * uShine.w * 0.22 * (0.65 + 0.35 * sin(uT * 0.6 + own * 6.3 - tall * 9.0)) * uEmit * vTall.z;
  col *= 1.0 - 0.45 * smoothstep(0.03, 0.0, tall - 0.012 - vSize.x * 0.6);
  #ifdef GLASS
  col *= 0.75;
  #endif
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef GLASS
  gl_FragColor.a = seen;
  #endif
}`;

const BAND = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aBand;              // how far from its rind (0) through its bands to the bottom of the hollow (1); its bell; a number of its own
uniform vec4 uBells[${BELLS}];
varying vec3 vAt, vN, vBand; varying vec4 vBell;
void main() {
  vAt = position; vN = normal; vBand = aBand; vBell = uBells[int(aBand.y + 0.5)];
  vec4 mvPosition = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const NODULE = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform vec3 uSaltA, uSaltB, uClear, uSmoke, uDeep, uGold; uniform vec4 uShine;
varying vec3 vAt, vN, vBand; varying vec4 vBell;
void main() {
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vAt; float far = length(eye); vec3 v = eye / far;
  if (far > ${(GONE - 0.5).toFixed(2)}) { ivec2 c = ivec2(gl_FragCoord.xy) & 1; if ((far - ${(GONE - 0.5).toFixed(2)}) * 2.0 > (float(c.x ^ c.y) * 2.0 + float(c.y) + 0.5) * 0.25) discard; }
  vec4 a = texture2D(uNoise, vAt.xz * 1.7 + vAt.y), b = texture2D(uNoise, vAt.xz * 7.0 + vAt.y * 5.0); vec3 n = normalize(vN + (b.rgb - 0.5) * 0.9);
  float u = vBand.x + 0.05 * (a.g - 0.5) + 0.02 * (b.g - 0.5), cut_ = smoothstep(0.4, 0.415, u), hollow = smoothstep(0.6, 0.64, u), k = (u - 0.41) * 30.0 + vBand.z * 4.0, px = fwidth(k), s = fract(k), one = floor(k);
  float pick = fract(sin(one * 12.9898 + vBand.z * 40.0) * 437.5); vec3 band = pick < 0.35 ? uClear : pick < 0.5 ? mix(uGold, uClear, 0.35) : pick < 0.8 ? uSmoke : mix(uDeep, uSmoke, 0.4); band = mix(mix(band, uClear, smoothstep(0.75, 0.95, s) * 0.6), mix(uSmoke, uClear, 0.4), 0.55) * (0.6 + 0.5 * a.g);
  vec3 col = mix(mix(uSaltA, uSaltB, 0.2 + 0.9 * b.g * a.g) * vec3(0.86, 0.9, 0.86), mix(band, mix(uSmoke, uClear, 0.5), smoothstep(0.4, 1.2, px)), cut_); col = mix(col, uDeep * 0.5, hollow);
  vec3 j = uJ + vec3(0.0, 0.06, 0.0) - vAt; float dj = dot(j, j), glow = uJellyLight * 1.25 / (dj + uJellySoft.x);
  vec3 light = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.6 * hollow) + uMoon * max(0.0, dot(n, uMoonDir)) * (1.0 - 0.7 * hollow) + uJellyColor * glow * mix(uJellySoft.y, 1.0, max(0.0, dot(n, j / sqrt(dj + 1e-6))));
  col *= light;
  col += cut_ * (1.0 - hollow) * (uMoon * pow(max(0.0, dot(normalize(vN), normalize(v + uMoonDir))), 50.0) * 0.12 + uJellyColor * min(glow, 0.8) * pow(max(0.0, dot(normalize(vN), normalize(v + normalize(j)))), 40.0) * 0.6);
  float since = uT - vBell.x, rung = since > 0.0 ? vBell.y * (0.7 * exp(-since * 1.35) + exp(-since * since * 40.0)) : 0.0;
  col += (mix(uJellyColor, uCorrupt, vBell.z) * rung * uShine.x + uDeep * 0.12) * (hollow * 0.5 + cut_ * (1.0 - hollow) * step(0.8, pick) * 0.35);
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// a nodule: a stone's rind, broken across, and hollow
function noduleShape(nodules, random) {
  const P = [], B = [], ix = [], SIDES = 18, X = new THREE.Vector3(), Y = new THREE.Vector3(), D = new THREE.Vector3(), rows = [[0, 0, 1.02], [0.08, 0.42, 0.93], [0.17, 0.76, 0.68], [0.28, 0.96, 0.32], [0.36, 1, 0.04], [0.4, 0.985, -0.06], [0.44, 0.95, -0.075], [0.52, 0.87, -0.06], [0.6, 0.79, -0.045], [0.65, 0.76, 0.06], [0.75, 0.68, 0.3], [0.86, 0.45, 0.56], [1, 0, 0.7]];   // [how far through, how wide, how far back]
  for (const { x, y, z, r, d, bell, own } of nodules) {
    D.set(...d); X.crossVectors(UP, D).normalize(); Y.crossVectors(D, X); const from = P.length / 3, lump = Array.from({ length: SIDES }, (_, i) => 1 + 0.09 * sin(i / SIDES * TAU * 2 + own * 9) + 0.06 * sin(i / SIDES * TAU * 3 + own * 20) + 0.05 * (random() - 0.5));
    for (const [u, w, back] of rows) for (let i = 0; i < SIDES; i++) { const a = i / SIDES * TAU, c = cos(a) * w * r * lump[i], s = sin(a) * w * r * lump[i], e = -r * back * (u < 0.4 ? 0.9 + 0.1 * lump[i] : 1) + (w > 0.75 ? r * 0.1 * sin(a * 2 + own * 30) : 0); P.push(x + X.x * c + Y.x * s + D.x * e, y + X.y * c + Y.y * s + D.y * e, z + X.z * c + Y.z * s + D.z * e); B.push(u, bell, own); }
    for (let j = 1; j < rows.length; j++) for (let i = 0; i < SIDES; i++) { const a = from + (j - 1) * SIDES + i, b = from + (j - 1) * SIDES + (i + 1) % SIDES; ix.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aBand', new THREE.Float32BufferAttribute(B, 3)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}

// --- who lives there -----------------------------------------------------------------
// A Glasswing: a soft body, four wings clear between their veins. Two poses: its wings down, and up (the shader goes between them: aTurn.y)
function glasswingShape(S) {
  for (const side of [-1, 1]) for (const fore of [true, false]) {
    const span = fore ? 0.0285 : 0.021, hinge = fore ? 0.0035 : -0.0015;
    S.sheet([0, 0.18, 0.42, 0.68, 0.88, 1], 3, (u, v, k) => {
      const a = (k ? 1.22 : -0.42) * (fore ? 1 : 0.86), chord = (fore ? 0.0155 : 0.0165) * Math.sin(Math.PI * (0.14 + 0.8 * u ** 0.8)) ** 0.7, sweep = fore ? 0.012 * u : -0.013 * u, b = (0.35 - v) * chord + sweep, o = 0.0012 + span * u * (1 - 0.12 * (2 * v - 1) ** 2 * u);
      return [side * o * cos(a), 0.0032 + o * sin(a) + 0.0012 * Math.sin(Math.PI * v) * u, hinge + b];
    }, (u) => [0.2, 1, 0.02 + 0.05 * u], (u, v) => [v * 2 - 1, u]);
  }
  const body = (rows, sides, f, m) => S.sheet(rows, sides, (u, v) => { const a = v * TAU, [r, y, z] = f(u); return [cos(a) * r, y + sin(a) * r, z]; }, () => m, (u, v) => [sin(v * TAU), u]);
  body(8, 6, (u) => [0.0021 * Math.sin(Math.PI * min(1, 0.06 + 0.94 * u)) ** 0.6 * (u > 0.8 ? 1.15 : 1 - 0.25 * Math.abs(u - 0.62) * 3), 0.0022, -0.013 + 0.022 * u], [0.1, 0, 0]);
  for (const side of [-1, 1]) S.sheet(5, 1, (u, v) => [side * (0.0006 + 0.008 * u ** 1.4) + (v - 0.5) * 0.0006, 0.003 + 0.004 * Math.sin(u * 1.9), 0.0085 + 0.0075 * u], () => [0.1, 0, 0.05]);
}
// A Lapidary: a low soft thing under a mantle, two stalks in front, and on its back the points that have grown on it. Two poses: drawn in, and stretched out
function lapidaryShape(S, r) {
  const long = (k) => (k ? 0.062 : 0.042), wide = (u) => Math.sin(Math.PI * min(1, 0.05 + 0.93 * u)) ** 0.55;
  S.sheet(10, 12, (u, v, k) => { const a = v * Math.PI * 2, w = wide(u), s = sin(a), z = (u - 0.52) * long(k); return [cos(a) * w * (k ? 0.0125 : 0.0145), max(0.0004, 0.004 + s * w * (s > 0 ? (k ? 0.0105 : 0.0145) : 0.0042)), z]; }, (u, v) => [0.1, 1, 0.015]);
  S.sheet(9, 10, (u, v, k) => { const a = v * TAU, w = Math.sin(Math.PI * min(1, 0.04 + 0.95 * u)) ** 0.5, z = (u * 0.7 - 0.44) * long(k), f = 1 + 0.07 * Math.sin(u * 40 + v * 12); return [cos(a) * w * (k ? 0.0142 : 0.0158), 0.0072 + max(-0.0015, sin(a) * w * (k ? 0.0108 : 0.0142)) * f, z]; }, () => [0.1, 0, 0]);
  for (let i = 0; i < 15; i++) {
    const u = 0.1 + 0.62 * r(), side = (r() * 2 - 1) * 0.85, l = 0.006 + 0.011 * r() ** 1.6 * (1 - Math.abs(side) * 0.5), w = l * (0.17 + 0.1 * r()), t = r() * TAU, base = (k) => [Math.sin(side) * (k ? 0.0125 : 0.0138), 0.006 + Math.cos(side) * (k ? 0.0104 : 0.0138), (u * 0.92 - 0.42) * long(k)], out = [Math.sin(side) * 0.9 + (r() - 0.5) * 0.4, Math.cos(side), (r() - 0.5) * 0.7];
    S.sheet([0, 0.68, 1], 5, (q, v, k) => { const p = base(k), a = v * TAU + t, e = q > 0.9 ? 0 : w; return [p[0] + out[0] * l * q + cos(a) * e, p[1] + out[1] * l * q - 0.001, p[2] + out[2] * l * q + sin(a) * e]; }, (q) => [0.1, 1, 0.1 + 0.3 * q]);
  }
  for (const side of [-1, 1]) S.sheet(5, 4, (u, v, k) => { const a = v * TAU, e = 0.0011 * (u > 0.82 ? 1.5 : 1 - 0.3 * u) * (u > 0.98 ? 0.1 : 1), o = k ? u : 0.12 * u; return [side * (0.004 + 0.0052 * o) + cos(a) * e, 0.0062 + 0.0125 * o, long(k) * 0.44 + 0.0085 * o + sin(a) * e]; }, (u) => [0.1, 0, u > 0.8 ? 0.35 : 0]);
}
const GLASSWING = { tint: ['#c9d2cb', '#d9cda6'], pale: '#8f8a76', glow: '#cfeee6', sheen: 1.5, tall: 0.02, skin: ['leaf', 'moss'], veins: [0.9, 0.35], posed: true, shape: glasswingShape };
// (its wings are glass between their veins: what is behind them shows)
function glassy(m) { m.transparent = true; m.depthWrite = false; m.fragmentShader = m.fragmentShader.replace('vAir.x), solid);', 'vAir.x), vSkin.z < 0.5 ? mix(0.3, 1.0, max(min(1.0, vein * 1.3), smoothstep(0.7, 0.95, across))) : 1.0);'); }
const LAPIDARY = { tint: ['#6f8c97', '#7f9a98'], pale: '#b9b094', glow: '#9fdcd8', sheen: 1.4, tall: 0.025, skin: ['cap', 'moss'], veins: [0.1, 0.1], posed: true, shape: lapidaryShape };
const WINGS = 16, SLOW = 6;

const ease = (rate, dt) => 1 - Math.exp(-rate * dt), _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Color();

export class Crater {
  constructor(ctx, place) {
    const { root, land, uniforms, seed } = ctx, random = this.random = rng(seed + 131), { list, bells, nodules } = growCrystals(land, place, random);
    Object.assign(this, { land, place, weave: ctx.weave, list, bells, nodules, due: [], rang: 0, still: 0, stepped: 0, bugs: 0, first: true }); this.last = new THREE.Vector3(1e3, 0, 0);
    this.pool = land.level(place.x, place.z); this.great = list.findIndex((c) => !c.great); if (this.great < 0) this.great = list.length;
    this.rings = Array.from({ length: BELLS }, () => new THREE.Vector4(-1e3, 0, 0, 0));
    const c = (n, d) => ({ value: lit(n, d) });
    this.u = { ...uniforms, uBells: { value: this.rings }, uSmall: { value: LOOK.num('shore-crystal-far', 2.6) }, uBreath: { value: 0 }, uPool: { value: this.pool }, uFloor: { value: land.at(place.x, place.z) }, uShine: { value: new THREE.Vector4(...LOOK.nums('shore-crystal-shine', [1.1, 0.5, 1, 1])) }, uSheen: { value: new THREE.Vector2(...LOOK.nums('shore-crystal-sheen', [1, 1])) },
      uClear: c(...TONES.clear), uSmoke: c(...TONES.smoke), uDeep: c(...TONES.deep), uGold: c('shore-crystal-gold', '#d9a552'), uRust: c('shore-crystal-rust', '#7a5a2c') };
    // six faces: each a side and a side of the point
    const at = [], nor = [], ix = [], g = new THREE.InstancedBufferGeometry();
    for (let f = 0; f < 6; f++) { const o = at.length / 3; at.push(f, 0, 0, f, 1, 0, f, 1, 1, f, 0, 1, f, 0, 1, f, 1, 1, f, 0.5, 2); nor.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0); ix.push(o, o + 2, o + 1, o, o + 3, o + 2, o + 4, o + 6, o + 5); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix);
    const foot = [], quat = [], size = [], look = [], habits = [], body = [], kinds = deal(list), tones = HABITS.map((h) => h.of.map((n) => lit(...TONES[n])));
    for (const [i, k] of list.entries()) {
      _v.set(...k.d); _q.setFromUnitVectors(UP, _v);
      if (k.turn === 'flat') { _w.set(cos(k.way), 0, sin(k.way)).applyQuaternion(_p.copy(_q).invert()); k.turn = Math.atan2(_w.x, _w.z); }          // (a blade of a fan: its thin side the way the fan is thin)
      _q.multiply(_p.setFromAxisAngle(UP, k.turn)); foot.push(k.x, k.y, k.z, k.long); quat.push(_q.x, _q.y, _q.z, _q.w); size.push(k.rx, k.rz, k.tip, k.kind); const { see, milk, tone, habit } = habitOf(k, kinds[i]); look.push(k.bell, see, milk, k.own); habits.push(...habit); body.push(..._c.lerpColors(...tones[kinds[i]], k.hue).multiplyScalar(tone).toArray());
    }
    for (const [n, a] of [['aFoot', foot], ['aQuat', quat], ['aSize', size], ['aLook', look], ['aHabit', habits]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('aBody', new THREE.InstancedBufferAttribute(new Float32Array(body), 3));
    const ball = g.boundingSphere = new THREE.Sphere(new THREE.Vector3(place.x, 0.25, place.z), 1.35), material = (defines) => new THREE.ShaderMaterial({ name: 'crystals', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.u, defines, ...(defines.GLASS && { transparent: LIKENESS.transparent, depthWrite: LIKENESS.depthWrite }) });
    const add = (name, geometry, m, order = 0) => { const o = new THREE.Mesh(geometry, m); o.name = name; o.renderOrder = order; o.userData.noCollide = o.userData.noCameraFade = true; root.add(o); return o; };
    this.crystals = add('crystals', g, material({}));
    const under = new THREE.InstancedBufferGeometry().copy(g); under.boundingSphere = new THREE.Sphere(new THREE.Vector3(place.x, this.pool, place.z), 0.4); under.instanceCount = this.great;
    this.likeness = add('crystals in the pool', under, material({ GLASS: 1 }), LIKENESS.renderOrder);
    this.stones = add('nodules', noduleShape(nodules, random), new THREE.ShaderMaterial({ name: 'nodules', vertexShader: BAND, fragmentShader: NODULE, uniforms: this.u, side: THREE.DoubleSide }));
    // who lives there
    this.wings = livingMesh(GLASSWING, uniforms, WINGS, random); this.slow = livingMesh(LAPIDARY, uniforms, SLOW, random); glassy(this.wings.mesh.material); this.wings.mesh.name = 'Glasswings'; this.slow.mesh.name = 'Lapidaries'; root.add(this.wings.mesh, this.slow.mesh);
    this.seats = this.seatsOf(); this.flock = []; this.herd = [];
    this.solids = [this.solid(add)];
    this.settle();
  }

  // what of it is solid: the great ones, as they are; and the nodules
  solid(add) {
    const P = [], v = [];
    for (const k of this.list) {
      if (!k.great || k.rx < 0.012 || k.rz < 0.01) continue;
      _q.setFromUnitVectors(UP, _v.set(...k.d)).multiply(_p.setFromAxisAngle(UP, k.turn)); const n = k.kind ? 4 : 6, ring = (h) => Array.from({ length: n }, (_, i) => { const a = (i + (k.kind ? 0.5 : 0)) / n * TAU, m = k.kind ? Math.SQRT2 : 1; _v.set(cos(a) * k.rx * m, h * k.long, sin(a) * k.rz * m).applyQuaternion(_q); return [k.x + _v.x, k.y + _v.y, k.z + _v.z]; }), a = ring(0), b = ring(k.tip), [u, h, w] = topOf(k); _v.set(u * k.rx, h * k.long, w * k.rz).applyQuaternion(_q); const t = [k.x + _v.x, k.y + _v.y, k.z + _v.z];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; P.push(...a[i], ...b[j], ...a[j], ...a[i], ...b[i], ...b[j], ...b[i], ...t, ...b[j]); }
    }
    for (const s of this.nodules) { const g = new THREE.SphereGeometry(s.r * 0.95, 8, 6).toNonIndexed().attributes.position; for (let i = 0; i < g.count; i++) { v[0] = g.getX(i); v[1] = g.getY(i); v[2] = g.getZ(i); P.push(s.x - s.d[0] * s.r * 0.35 + v[0], s.y - s.d[1] * s.r * 0.35 + v[1], s.z - s.d[2] * s.r * 0.35 + v[2]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
    const m = add('crystals, as solid as they are', g, new THREE.MeshBasicMaterial({ visible: false })); m.userData.noCameraFade = false;      // (the camera goes through them: what is in the way thins out, CLEAR)
    return m;
  }

  // where a Glasswing may sit: on the upper side of a great prism, below its point, its head toward the point: [{ x, y, z, yaw, nose, bell }]
  seatsOf() {
    const out = [];
    for (const k of this.list) if (k.great && !k.kind && k.long > 0.14 && k.rz > 0.008) for (const f of [0.62, min(0.86, k.tip)]) {
      const [a, b, c] = k.d, up = hypot(a, c) || 1e-3, o = max(k.rx, k.rz) * 0.86, x = k.x + a * k.long * f, y = k.y + b * k.long * f, z = k.z + c * k.long * f;
      out.push({ x: x - a * b / up * o, y: y + up * o + 0.001, z: z - c * b / up * o, yaw: Math.atan2(a, c), nose: Math.asin(b), bell: k.bell, taken: null });
    }
    return out;
  }
  // as they are when a night begins
  settle() {
    const { random: r } = this; for (const s of this.seats) s.taken = null;
    this.flock = Array.from({ length: min(WINGS, this.seats.length) }, (_, i) => { let s; do s = this.seats[(r() * this.seats.length) | 0]; while (s.taken); const m = { x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, yaw: s.yaw, nose: s.nose, roll: 0, seat: s, up: false, left: 0, way: r() < 0.5 ? 1 : -1, far: between(r, 0.1, 0.2), high: between(r, 0.1, 0.24), phase: r() * TAU, own: (i + 0.5) / WINGS, size: between(r, 0.6, 0.92), open: 0.6 }; s.taken = m; return m; });
    const { at, slope, water } = this.land, fit = this.bells.map((b, i) => i).filter((i) => { const b = this.bells[i]; return slope(b.x, b.z) < 1 && water(b.x, b.z) <= 0 && hypot(b.x - this.place.x, b.z - this.place.z) < 0.8; }); this.meals = fit;
    this.herd = Array.from({ length: fit.length ? SLOW : 0 }, (_, i) => { const b = fit[Math.floor((i + r()) / SLOW * fit.length)], a = r() * TAU, B = this.bells[b], o = B.thick + 0.035; return { bell: b, a, way: r() < 0.5 ? 1 : -1, x: B.x + cos(a) * o, z: B.z + sin(a) * o, yaw: a, shy: 0, k: 1, t: r() * 9, meal: 3 + r() * 8, own: r(), size: between(r, 0.5, 0.72), y: at(B.x, B.z), nose: 0, roll: 0 }; });
  }

  // --- ringing. Bell i is rung, now or `wait` s from now: how hard, and by whom (1: a bug). `on`: it hands it on
  ring(i, hard, who = 0, wait = 0, on = true, loud = true) { this.due.push({ i, hard, who, at: this.t + wait, on, loud }); }
  pass() {
    for (let q = 0; q < this.due.length; q++) {
      const r = this.due[q]; if (r.at > this.t) continue;
      this.due[q--] = this.due[this.due.length - 1]; this.due.pop();
      const b = this.bells[r.i], held = b.k * Math.exp(-(this.t - b.rung) * 1.6); if (this.t - b.rung < 0.45 || held > r.hard * 0.8) continue;
      b.rung = this.t; b.k = r.hard; this.rings[r.i].set(this.u.uT.value, r.hard, r.who, 0); this.rang++;
      if (r.loud) bus.emit('shore_sound', { what: 'crystal-ring', pos: b, hard: r.hard * (1 - 0.6 * r.who), note: smooth(0.6, 0.08, b.long) });    // (note: 0 the longest, that rings lowest .. 1)
      for (const m of this.flock) if (!m.up && m.seat.bell === r.i && r.hard > 0.2) this.lift(m);
      for (const s of this.herd) if (s.bell === r.i && r.hard > 0.5) s.shy = 2.5 + 2 * s.own;
      if (r.on && r.hard * HAND > 0.09) for (const [j, d] of b.near) this.ring(j, r.hard * HAND * (1 - d), r.who, 0.1 + d / 1.1, true, r.hard * HAND > 0.3);
    }
  }
  // a landing: the light goes out over the whole crater from where it was
  wave(x, z, hard) { this.bells.forEach((b, i) => { const d = hypot(b.x - x, b.z - z); this.ring(i, hard * (1 - 0.35 * min(1, d)), 0, d / 1.3, false, i % 3 === 0 || d < 0.3); }); }
  near(x, z, m = 0.35) { return hypot(x - this.place.x, z - this.place.z) < this.place.r + m; }

  // every few seconds one goes up for nothing, and some of those about it go after it
  stir() { const r = this.random, one = this.flock[(r() * this.flock.length) | 0]; this.whim = between(r, 2.5, 6); if (!one || one.up) return; for (const m of this.flock) if (!m.up && (m === one || (hypot(m.x - one.x, m.z - one.z) < 0.25 && r() < 0.5))) this.lift(m); }
  lift(m) { m.seat.taken = null; m.up = true; m.left = between(this.random, 2.6, 5.5); m.vy = 0.35; m.goal = null; }
  fly(m, dt, P, close) {
    // round over the pool, or off to the side the jelly is not on; then down on a crystal that isn't ringing
    dt *= WILD; const t = this.t * WILD; m.left -= dt; m.phase += dt * m.way * 2.1; let gx, gy, gz;
    if (m.left < 0 && (!m.goal || (m.goal.taken && m.goal.taken !== m))) { const s = this.seats[(this.random() * this.seats.length) | 0]; if (!s.taken && this.t - this.bells[s.bell].rung > 1.5 && hypot(s.x - P.x, s.z - P.z) > 0.16) { m.goal = s; s.taken = m; } }
    const to = m.left < 0 ? m.goal : null;
    if (to) { const off = hypot(to.x - m.x, to.z - m.z); gx = to.x; gz = to.z; gy = to.y + min(0.06, off * 0.5); }
    else { const c = this.place, l = hypot(c.x - P.x, c.z - P.z) || 1, away = close ? max(0, 0.55 - l) : 0, o = m.far * 1.5; gx = c.x + (c.x - P.x) / l * away + cos(m.phase) * o; gz = c.z + (c.z - P.z) / l * away + sin(m.phase) * o; gy = max(this.pool, this.u.uFloor.value) + m.high + 0.03 * sin(m.phase * 2.3 + m.own * 9); }
    const dx = gx - m.x, dy = gy - m.y, dz = gz - m.z, d = hypot(dx, dy, dz) || 1, want = min(0.55, d * 3.2), k = ease(5, dt), jig = 0.12 * min(1, d * 6);
    m.vx += (dx / d * want + jig * sin(t * 7 + m.own * 60) - m.vx) * k; m.vy += (dy / d * want + jig * sin(t * 9.3 + m.own * 40) - m.vy) * k; m.vz += (dz / d * want + jig * cos(t * 6.1 + m.own * 50) - m.vz) * k;
    // over a wall it climbs before it gets there: what is under it is never what lifts it
    const { at } = this.land, over = max(at(m.x, m.z), at(m.x + m.vx * 0.12, m.z + m.vz * 0.12), at(m.x + m.vx * 0.25, m.z + m.vz * 0.25)) + 0.02 - m.y; if (over > 0) { m.vy = max(m.vy, min(0.9, 0.1 + over * 10)); const slow = 1 - ease(9, dt); m.vx *= slow; m.vz *= slow; }
    m.x += m.vx * dt; m.z += m.vz * dt; m.y = max(m.y + m.vy * dt, at(m.x, m.z) + 0.005);
    const s = hypot(m.vx, m.vz), turn = to && d < 0.05 ? to.yaw : Math.atan2(m.vx, m.vz), by = Math.atan2(sin(turn - m.yaw), cos(turn - m.yaw)); m.yaw += by * ease(to && d < 0.05 ? 12 : 7, dt); m.roll += (max(-0.7, min(0.7, -by * 0.8)) - m.roll) * ease(6, dt); m.nose += ((to && d < 0.05 ? to.nose : 0.25 + 0.3 * (s < 0.1)) - m.nose) * ease(7, dt);
    m.open = 0.5 + 0.5 * sin(t * (34 + 6 * m.own) + m.own * 50);
    if (to && d < 0.008) { m.up = false; m.seat = to; m.x = to.x; m.y = to.y; m.z = to.z; m.vx = m.vy = m.vz = 0; m.way = -m.way; }
  }
  graze(s, dt) {
    const b = this.bells[s.bell], { at } = this.land, o = b.thick + 0.03; s.shy -= dt; s.t += dt * (1.1 + 0.4 * s.own);
    const pull = 0.5 + 0.5 * sin(s.t * 1.6), go = s.shy > 0 ? 0 : 0.011 * (0.25 + 1.5 * max(0, cos(s.t * 1.6)));
    s.k += ((s.shy > 0 ? 0 : 0.55 + 0.45 * pull) - s.k) * ease(s.shy > 0 ? 9 : 2.5, dt);
    const dx = s.x - b.x, dz = s.z - b.z, d = hypot(dx, dz) || 1, on = smooth(o + 0.05, o, d), ux = -dx / d * (1 - on) - dz / d * s.way * on, uz = -dz / d * (1 - on) + dx / d * s.way * on, by = Math.atan2(sin(Math.atan2(ux, uz) - s.yaw), cos(Math.atan2(ux, uz) - s.yaw));
    s.yaw += by * ease(1.5, dt); s.x += (sin(s.yaw) * go + dx / d * max(0, o - d) * 0.5) * dt; s.z += (cos(s.yaw) * go + dz / d * max(0, o - d) * 0.5) * dt;
    // it rasps, and what it is on rings under its breath; once it has eaten it goes on to the next
    if (on > 0.9 && s.shy <= 0 && (s.meal -= dt) < 0) { s.meal = 6 + 9 * this.random(); this.ring(s.bell, 0.17, 0, 0, false, true); if (this.random() < 0.4) { const n = b.near.filter(([j]) => this.meals.includes(j)); if (n.length) s.bell = n[(this.random() * n.length) | 0][0]; } }
    const e = 0.02, c = sin(s.yaw), f = cos(s.yaw), y = at(s.x, s.z), a = Math.atan2(at(s.x + c * e, s.z + f * e) - at(s.x - c * e, s.z - f * e), 2 * e), r = Math.atan2(at(s.x + f * e, s.z - c * e) - at(s.x - f * e, s.z + c * e), 2 * e); s.y = y; s.nose += (a - s.nose) * ease(5, dt); s.roll += (r - s.roll) * ease(5, dt);
  }

  update(dt, { player, bugs, camera }) {
    this.t = this.u.uT.value; const P = player.position, far = hypot(camera.position.x - this.place.x, camera.position.z - this.place.z) - this.place.r, show = far < GONE, close = far < 2.2;
    this.crystals.visible = this.stones.visible = show; this.likeness.visible = far < 2.2 && this.pool > -1; this.crystals.geometry.instanceCount = close ? this.list.length : this.great;
    this.wings.mesh.geometry.instanceCount = this.slow.mesh.geometry.instanceCount = 0;
    if (dt <= 0) return;
    const step = hypot(P.x - this.last.x, P.z - this.last.z), here = this.near(P.x, P.z); this.last.copy(P);
    if (step > 0.5) this.still = 0; else this.still = step / dt > 0.03 ? 0 : this.still + dt;
    this.u.uBreath.value += ((here && !this.first ? smooth(1.2, 3.2, this.still) : 0) - this.u.uBreath.value) * ease(1.4, dt); this.first = false;
    if (!show) { this.due.length = 0; return; }
    // a step beside one (or against it: they lean, so all the way up)
    if (here && step < 0.5 && (this.stepped += step) > 0.05) { this.stepped = 0; this.bells.forEach((b, i) => { const f = max(0, min(0.8, ((P.x - b.x) * b.d[0] + (P.y + 0.05 - b.y) * b.d[1] + (P.z - b.z) * b.d[2]) / b.long)) * b.long, d = hypot(b.x + b.d[0] * f - P.x, b.y + b.d[1] * f - P.y - 0.05, b.z + b.d[2] * f - P.z); if (d < 0.15 + b.thick && this.t - b.rung > 0.9) this.ring(i, 0.55 + 0.4 * smooth(0.15, 0.05, d)); }); }
    if ((this.bugs -= dt) < 0) { this.bugs = 0.2; for (const e of bugs) if (!e.dead && !e.proxy && this.near(e.pos.x, e.pos.z)) this.bells.forEach((b, i) => { if (hypot(b.x - e.pos.x, b.z - e.pos.z) < 0.1 + b.thick + e.r && this.t - b.rung > 1.4) this.ring(i, 0.5, 1, 0, false); }); }
    this.pass();
    if (far > 1.6) return;
    const by = this.near(P.x, P.z, 0.1); if ((this.whim = (this.whim ?? 1) - dt) < 0) this.stir();
    for (const m of this.flock) {
      if (m.up) { this.fly(m, dt, P, by); continue; }
      if (hypot(m.x - P.x, m.y - P.y - 0.06, m.z - P.z) < 0.2) this.lift(m); else { const a = this.t * 0.9 + m.own * 40; m.open += (0.62 + 0.3 * Math.max(0, sin(a)) ** 6 - m.open) * ease(5, dt); m.roll *= 1 - ease(8, dt); m.nose += (m.seat.nose - m.nose) * ease(8, dt); }
    }
    for (const s of this.herd) this.graze(s, dt);
    this.lay(this.wings, this.flock, 1); this.lay(this.slow, this.herd, 1);
  }
  // each as the living shader has it: where, how big; which way, which pose, its roll and (in whole turns of that) how far its nose is up, its own number
  lay({ mesh, data }, list) { const A = data.array; let o = 0; for (const m of list) { A[o++] = m.x; A[o++] = m.y; A[o++] = m.z; A[o++] = m.size; A[o++] = m.yaw; A[o++] = m.k ?? m.open; A[o++] = m.roll + Math.round(m.nose * 50) * TAU; A[o++] = m.own; } mesh.geometry.instanceCount = list.length; upload(data, o); }

  reset() { this.due.length = 0; this.still = 0; for (const b of this.bells) { b.rung = -9; b.k = 0; } for (const r of this.rings) r.set(-1e3, 0, 0, 0); this.last.set(1e3, 0, 0); this.settle(); }

  living(add) { for (const m of this.flock) add('Glasswing', m.x, m.y, m.z, m.up); for (const s of this.herd) add('Lapidary', s.x, s.y, s.z, s.k > 0.6); }

  shade(q, px, m) {
    const { x, z } = this.u.uMoonDir.value, up = this.u.uMoonDir.value.y / hypot(x, z), l = hypot(x, z); q.lineCap = 'round';
    for (const k of this.list) if (k.great) { const X = k.x + k.d[0] * k.long, Z = k.z + k.d[2] * k.long, h = k.d[1] * k.long / up; q.strokeStyle = 'rgba(0,120,0,0.55)'; q.lineWidth = m * (k.rx + k.rz); q.beginPath(); q.moveTo(px(k.x), px(k.z)); q.lineTo(px(X - x / l * h), px(Z - z / l * h)); q.stroke(); }
    for (const k of [...this.list, ...this.nodules.map((s) => ({ x: s.x, z: s.z, rx: s.r }))]) { const r = m * (k.rx * 1.8 + (k.long < 0.1 ? 0.012 : 0.03)), g = q.createRadialGradient(px(k.x), px(k.z), 0, px(k.x), px(k.z), r); g.addColorStop(0, 'rgba(0,150,0,1)'); g.addColorStop(1, 'rgba(0,150,0,0)'); q.fillStyle = g; q.fillRect(px(k.x) - r, px(k.z) - r, 2 * r, 2 * r); }
  }
}

export function buildCrystals(ctx) {
  const place = ctx.land.places.find((p) => p.kind === 'crystals'), C = new Crater(ctx, place);
  for (const k of C.list) if (k.great) ctx.rooted.push({ x: k.x, z: k.z, r: k.rx + 0.01, tall: k.d[1] * k.long }); for (const s of C.nodules) ctx.rooted.push({ x: s.x, z: s.z, r: s.r, tall: s.r });
  for (const k of C.list) for (let u = 0; u <= k.long; u += 0.03) ctx.spikes.push({ x: k.x + k.d[0] * u, y: k.y + k.d[1] * u, z: k.z + k.d[2] * u, r: k.rx });
  bus.on('land', ({ pos, drop }) => { if (C.near(pos.x, pos.z, 0.1) && drop > 0.03) C.wave(pos.x, pos.z, min(1, 0.55 + drop * 3)); });
  bus.on('impact', ({ pos }) => { if (C.near(pos.x, pos.z, 0)) C.wave(pos.x, pos.z, 0.4); });
  return { solids: C.solids, shade: (...a) => C.shade(...a), living: (add) => C.living(add), update: (dt, view) => C.update(dt, view), reset: () => C.reset(), crater: C };
}
