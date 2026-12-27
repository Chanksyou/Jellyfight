// The Underbell, awake: the body she fights with (underbell.js), 2 m across. How it lies and moves is underbell-body.js; this draws it.
//
//   her bell   one skin, inside and out: the inner side (you stand on it while she lies on her back) with the canals that feed her, her muscle
//              rings and the eight pale pockets between her arms; the outer one freckled and striped like a great jelly's. Pleats and lobes at its
//              rim, a skirt of glass past it
//   her roots  four, over her rim and down onto her: what holds her there. They tear loose, and lie where they fall
//   her arms   eight, all one shape drawn eight times: a stem, branches and twigs with a lamp on each, frills and glass paddles between them. An arm's
//              points and which way it faces there are read from a small picture (`uBody`) written once a frame
//
// Colours: her own mauves and ash; the sickness is violet in her veins only; `heal` turns her pink from the middle out; `hot` lights an arm that is
// about to strike, from its foot to its tip, in her Warning colour; `mud` is what still clings to her.
// Drawing: five draws (bell, skirt, arms, the arms' glass, roots) and no lamps.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { rng, HALF } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { MIRE } from './mire-water.js';
import { HAZE } from './mire-horizon.js';
import { Pile, rail, tube, SIGHT } from './mire-underbell.js';
import { hostile } from './vfx.js';
import { ARMS, Arm, LONG, NODES, RINGS, ROOTS, Skin, clamp, girth, mix, part, reachOf, smooth } from './underbell-body.js';

const TAU = Math.PI * 2, LAPS = 32, { sin, cos, max, min, exp, PI } = Math, f = (x) => x.toFixed(5);
const FOOT = 0.125;                                         // m from her middle to where an arm stands
const ALL = ARMS + ROOTS, ROWS = ALL * 3 + 2, W = RINGS, BELL = ALL * 3, LOW = BELL + 1, REACH = 1.7;   // the picture: three rows an arm and a root (its points and girth; which way it faces; what drags on it, and its room), her skin's curve, and how high what is under her arms lies, out to REACH m
const V = () => new THREE.Vector3();

// --- shapes
function bellShape() {
  const at = [], ix = [], round = LAPS * 6, rows = [];
  for (let i = 0; i <= 26; i++) rows.push([(i / 26) ** 0.85, 0]);
  for (const side of [0.18, 0.5, 0.82]) rows.push([1, side]);
  for (let i = 24; i >= 0; i--) rows.push([(i / 24) ** 0.85, 1]);
  rows.forEach(([s, side], i) => { for (let j = 0; j <= round; j++) { at.push(s, j / round * TAU, side); if (i && j) { const k = i * (round + 1) + j, o = k - round - 1; ix.push(o - 1, k - 1, o, o, k - 1, k); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); return g;
}
// two layers of petals, the under one between those of the upper
function skirtShape() {
  const at = [], ix = [], across = 8, out = 6;
  for (let layer = 1; layer >= 0; layer--) for (let l = 0; l < LAPS; l++) {
    const from = at.length / 3; for (let i = 0; i <= out; i++) for (let j = 0; j <= across; j++) { at.push(i / out, (l + 0.5 * layer + (j / across - 0.5) * 1.02) / LAPS * TAU, (j / across * 2 - 1) + 4 * layer + 2); if (i && j) { const k = from + i * (across + 1) + j; ix.push(k - across - 2, k - 1, k - across - 1, k - across - 1, k - 1, k); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); return g;
}
// One arm, in the arm's own directions: x and z across it, y along it, each part from the point `u` of the way up it that it grows from.
// aWay: how far the light has to come to it, u, the way round it, how much of a lamp it is (or how near a frill's edge); aSoft: how loosely it hangs (0: the stem itself), a number of its own
function armShape(random) {
  const body = new Pile(), glass = new Pile(), R = (a, b) => a + (b - a) * random(), rows = 46;
  const put = (list, x, y, z, nx, ny, nz, way, soft) => list.corner(x, y, z, nx, ny, nz, way, soft);
  // the stem: three soft ribs winding up it, and a long lamp at its end
  const club = [[1.012, 0.86], [1.03, 1.25], [1.055, 1.62], [1.082, 1.72], [1.105, 1.45], [1.122, 0.9], [1.129, 0.05]], S = []; for (let i = 0; i <= rows; i++) S.push([i / rows, girth(i / rows), 0.25 * smooth(0.9, 1, i / rows)]); club.forEach(([u, r], i) => S.push([u, r * girth(1), 0.45 + 0.55 * min(1, i / 3)]));
  S.forEach(([u, r, lamp], i) => {
    const a = S[max(0, i - 1)], b = S[min(S.length - 1, i + 1)], slope = (b[1] - a[1]) / ((b[0] - a[0]) * LONG), rib = 0.10 * (1 - smooth(0.85, 1, u));
    for (let j = 0; j <= 12; j++) { const w = j / 12 * TAU, k = 1 + rib * cos(3 * w + u * 9), d = rib * 3 * sin(3 * w + u * 9), c = cos(w), q = sin(w), nx = c - d * q, nz = q + d * c, l = Math.hypot(nx, nz, slope); put(body, c * r * k, max(0, u - 1) * LONG, q * r * k, nx / l, -slope / l, nz / l, [min(1, u), min(1, u), w, lamp], [0, 0]); if (i && j) { const o = body.n - 1; body.quad(o - 14, o - 13, o - 1, o); } }
  });
  // a stem of `n` steps from p towards d, turning up along the arm as it goes, a drop of a lamp at its end
  const UP = new THREE.Vector3(0, 1, 0), stem = (u, p, d, long, n, r0, r1, bulb, turn, sides, own, s0, flex0, flex1) => {
    const pts = [], at = p.clone(), dir = d.clone().normalize(), sway = R(0, TAU);
    for (let i = 0; i <= n; i++) { const g = i / n; pts.push({ p: at.clone(), r: mix(r0, r1, g ** 0.7), s: s0 + 0.12 * g, flex: mix(flex0, flex1, g), lamp: 0.2 * g * g }); dir.addScaledVector(UP, turn / n); dir.x += sin(sway + g * 5) * 0.25 / n; dir.z += cos(sway * 1.7 + g * 4) * 0.25 / n; dir.normalize(); at.addScaledVector(dir, long / n); }
    const last = pts[n]; for (const [o, r, lamp] of [[0.55, 0.52, 0.3], [1.4, 0.92, 0.65], [2.3, 1, 0.9], [3.0, 0.74, 1], [3.4, 0.05, 1]]) pts.push({ p: last.p.clone().addScaledVector(dir, bulb * o), r: bulb * r, s: last.s, flex: last.flex, lamp });
    const line = rail(pts); tube(body, line, sides, (o, v) => [[o.s, u, v * TAU, o.lamp], [max(0.02, o.flex), own]]); return line.slice(0, n + 1);
  };
  const count = 13;
  for (let b = 0; b < count; b++) {
    const u = 0.2 + 0.76 * (b + 0.4 * random()) / count, w = b * 2.39996, own = R(0, TAU), d = new THREE.Vector3(cos(w), 0.5, sin(w)), g = girth(u), long = (reachOf(u) - 0.02) * R(0.85, 1.05), p = new THREE.Vector3(cos(w), 0, sin(w)).multiplyScalar(g * 0.55), r = mix(0.0135, 0.0075, u);
    const line = stem(u, p, d, long, 6, r, r * 0.55, mix(0.0135, 0.0095, u) * R(0.85, 1.2), 1.9, 6, own, u, 0, 0.7);
    for (let c = 0; c < 2; c++) { const o = line[2 + 2 * c], w2 = own + c * 2.6, e = o.n.clone().multiplyScalar(cos(w2)).addScaledVector(o.b, sin(w2)).addScaledVector(o.t, 0.75); stem(u, o.p, e, long * R(0.3, 0.46), 3, r * 0.48, r * 0.3, R(0.0052, 0.0078), 1.2, 4, own + c, o.s, o.flex, 0.95); }
    // a glass paddle beside each branch: a leaf with a rib down it
    const w3 = w + 1.1, n = new THREE.Vector3(cos(w3), 0.35, sin(w3)).normalize(), side = new THREE.Vector3(-sin(w3), 0, cos(w3)), len = R(0.06, 0.085) * (1.25 - 0.6 * u), wide = len * 0.42, q = new THREE.Vector3(cos(w3), 0, sin(w3)).multiplyScalar(girth(min(1, u + 0.04)) * 0.7);
    glass.sheet(5, 4, (i, j) => { const x = (j * 2 - 1), k = sin(PI * min(1, 0.06 + i * 0.96)) ** 0.6 * wide, a = q.clone().addScaledVector(n, len * i).addScaledVector(side, x * k); a.y += 0.025 * i * i - 0.012 * x * x * k / wide; return { at: [a.x, a.y, a.z], way: [u + 0.1 * i, min(1, u + 0.04), i, max(Math.abs(x), i ** 3)], soft: [0.25 + 0.7 * i, own] }; });
  }
  // two frills winding up the stem, gathered along it and waving at their edge
  for (let q = 0; q < 2; q++) { const own = R(0, TAU); glass.sheet(88, 3, (i, j) => {
    const u = 0.1 + 0.86 * i, g = girth(u), w = q * PI + 0.6 + u * 5.2, wide = 0.062 * sin(PI * min(1, i * 1.0 + 0.03)) ** 0.7 * (1 - 0.45 * i) * (1 + 0.25 * sin(i * 23 + own)), curl = j * j * wide * 0.5 * sin(i * 92 + 1.5 * sin(i * 29 + own)), c = cos(w), d = sin(w), r = g * 0.8 + j * wide;
    return { at: [c * r - d * curl, 0.4 * curl, d * r + c * curl], way: [u, u, i * 9, j], soft: [0.02 + 0.28 * j, own] };
  }); }
  const all = pack(body, 0, ARMS); all.setAttribute('aLight', new THREE.InstancedBufferAttribute(new Float32Array(ARMS * 4), 4)); return { body: all, glass: pack(glass, 0, ARMS) };
}
// what is drawn once for each of `n` arms, from number `from` on
function pack(P, from, n) { const s = P.geometry(), g = new THREE.InstancedBufferGeometry(); for (const k in s.attributes) g.setAttribute(k, s.attributes[k]); g.setIndex(P.ix); g.instanceCount = n; g.setAttribute('aArm', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, k) => from + k), 1)); return g; }
// One of her roots, as an arm is: thick and gnarled where it comes out of the bog, forking into rootlets that grip
const rootGirth = (u) => 0.012 + 0.024 * (1 - u) ** 0.8;
function rootShape(random) {
  const P = new Pile(), R = (a, b) => a + (b - a) * random(), rows = 40;
  for (let i = 0; i <= rows; i++) { const u = i / rows, end = 1 - smooth(0.96, 1, u) * 0.95, r = rootGirth(u) * end; for (let j = 0; j <= 9; j++) { const w = j / 9 * TAU, k = 1 + 0.16 * cos(3 * w + u * 11) + 0.10 * sin(5 * w - u * 17) + 0.10 * sin(u * 60 + 2 * cos(w)); P.corner(cos(w) * r * k, 0, sin(w) * r * k, cos(w), 0, sin(w), [u, u, w, 0], [0, 0]); if (i && j) { const o = P.n - 1; P.quad(o - 11, o - 10, o - 1, o); } } }
  for (let b = 0; b < 13; b++) {
    const u = 0.42 + 0.55 * (b + 0.5 * random()) / 13, w = R(0, TAU), own = R(0, TAU), long = R(0.07, 0.15), n = 7, g = rootGirth(u), pts = [], p = new THREE.Vector3(cos(w), 0, sin(w)).multiplyScalar(g * 0.5), d = new THREE.Vector3(cos(w), R(0.4, 1.2), sin(w)).normalize();
    for (let i = 0; i <= n; i++) { const e = i / n; pts.push({ p: p.clone(), r: g * 0.5 * (1 - e) + 0.0016, s: u + 0.1 * e, flex: 0.6 * e }); d.x += R(-0.3, 0.3); d.z += R(-0.3, 0.3); d.y += 0.12; d.normalize(); p.addScaledVector(d, long / n); }
    tube(P, rail(pts), 5, (o, v) => [[min(1, o.s), u, v * TAU, 0], [max(0.02, o.flex), own]]);
  }
  return pack(P, ARMS, ROOTS);
}

// --- shaders
const BODY = /* glsl */`
uniform highp sampler2D uBody; uniform vec3 uAt; uniform vec4 uTurn;     // her place and how she is turned
uniform vec4 uArm[${ALL}];     // each arm: how far folded, how bright its lamps, how hot, how far along it the light has run
uniform vec4 uWave;      // a wave going over her bell: how far out it is (0..1), how high (m), how wide; and how far her rim lags to all sides
uniform vec4 uLean;      // how far her rim trails (x, z), how her skirt hangs, and how long her bell is from middle to rim
uniform vec4 uState;     // how well she is (0..1 and past it), what mud is on her, struck, how far her sickness shows
uniform float uDomed, uInside;     // how far she stands the right way up; how far she is over the jelly, seen from inside her
vec3 turned(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec4 cell(int x, int y) { return texelFetch(uBody, ivec2(x, y), 0); }
vec4 along(float k, int y, int n) {
  int i = clamp(int(floor(k)), 0, n - 2); float t = k - float(i); vec4 b = cell(i, y), c = cell(i + 1, y), a = i > 0 ? cell(i - 1, y) : 2.0 * b - c, d = i < n - 2 ? cell(i + 2, y) : 2.0 * c - b;
  return 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t + (3.0 * b - a - 3.0 * c + d) * t * t * t);
}
float lobe(float a) { float w = abs(fract(a * ${f(LAPS / TAU)}) * 2.0 - 1.0); return sqrt(max(0.0, 1.0 - w * w * sqrt(w))); }
// her inner side at s (0 her middle .. 1 her rim) and a (rad round her), in her own directions. past: m past her rim, bent by "hang" from the way it goes there
vec3 skinAt(float s, float a, float past, float hang) {
  float q = min(s, 1.0), hem = smoothstep(0.62, 1.0, q); vec4 c = along(q * ${f(RINGS - 1)}, ${BELL}, ${RINGS}); vec2 t = normalize(c.zw), n = vec2(-t.y, t.x), d = vec2(cos(a), sin(a));
  c.xy += t * lobe(a) * 0.03 * smoothstep(0.86, 1.0, q) + (t * cos(hang) + n * sin(hang)) * past;
  float w = (q - uWave.x) / uWave.z;
  c.xy += n * (uWave.y * exp(-w * w) + 0.0055 * hem * cos(a * ${f(LAPS)}) + (dot(d, uLean.xy) + uWave.w) * q * q + 0.006 * q * sin(a * 3.0 + uT * 0.7 - q * 4.0) * (0.4 + uDomed) + 0.0035 * hem * sin(a * 7.0 - uT * 1.3));
  return vec3(c.x * d.x, c.y, c.x * d.y);
}`;
const INSIDE = /* glsl */`
float within(vec3 at) { vec2 c = normalize(cameraPosition.xz - uAt.xz + 1e-5), d = at.xz - uAt.xz; return mix(1.0, smoothstep(0.42, 0.08, dot(c, d)), uInside); }`;
const SKINLIT = /* glsl */`
uniform vec3 uAshB, uMauve, uPink, uLamp, uPale, uDeep, uSick, uHot, uMudA, uMudB;
// what of the sky, the moon and the jelly reaches a point of her
void lights(vec3 at, vec3 n, vec3 eye, float open, out vec3 lit_, out vec3 shine, out vec3 through) {
  vec3 moon = uMoon * canopy(at.xz) * open, j = uJ + vec3(0.0, 0.05, 0.0) - at; float d2 = dot(j, j); vec3 to = j * inversesqrt(d2 + 1e-6), jelly = uJellyColor * uJellyLight * 1.15 / (d2 + 0.008); float m = dot(n, uMoonDir);
  lit_ = mix(uUnder, uSky, n.y * 0.5 + 0.5) * open + moon * max(0.0, (m + 0.35) / 1.35) + jelly * (0.2 + 0.8 * max(0.0, dot(n, to))); lit_ /= 1.0 + 0.55 * max(0.0, lit_.g - 0.75);      // (a moonbeam on her pale skin stays skin, never white)
  shine = moon * mix(vec3(1.0), uMauve * 3.0, 0.45) * 0.42 * pow(max(0.0, dot(n, normalize(uMoonDir + eye))), 80.0) + jelly * 0.4 * pow(max(0.0, dot(n, normalize(to + eye))), 34.0); shine /= 1.0 + 0.5 * max(0.0, shine.g - 0.6);      // (looking toward the moon her whole bell would catch it: a quiet sheen in her own colour, not chalk)
  through = moon * (0.25 + 0.75 * smoothstep(0.35, -0.8, m)) * (0.35 + 0.65 * pow(max(0.0, dot(-eye, uMoonDir) * 0.5 + 0.5), 3.0)); through /= 1.0 + 0.8 * max(0.0, through.g - 0.5);
}
// her flesh: deep (0 thin, 1 thick), tone (0..1), and how well she is there
vec3 flesh(float deep, float tone, float well) {
  vec3 thin = mix(uAshB, uPale, tone), full = mix(uDeep, uMauve, tone * 0.85 + 0.15);
  vec3 c = mix(thin, full, deep); return mix(c, mix(uPink, uMauve, deep * 0.75) * (0.62 + 0.6 * tone), clamp(well, 0.0, 1.0) * 0.85);
}`;
const HEAD = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', TAIL = '\n#include <logdepthbuf_vertex>\n}';
const PIXEL = '#include <common>\n#include <logdepthbuf_pars_fragment>\n', OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

const BELL_V = `${HEAD}varying vec3 vAt, vN; varying vec4 vOn; varying float vAir;
${SHARED}${BODY}
void main() {
  float s = position.x, a = position.y, side = position.z; vec3 p = skinAt(s, a, 0.0, 0.0), n = vec3(0.0, 1.0, 0.0);
  if (s > 0.02) { float e = s > 0.98 ? -0.012 : 0.012; n = normalize(cross(skinAt(s, a + 0.018, 0.0, 0.0) - p, skinAt(s + e, a, 0.0, 0.0) - p) * sign(e)); }
  vec4 c = cell(int(min(s, 1.0) * ${f(RINGS - 1)}), ${BELL}); vec3 t = vec3(c.z * cos(a), c.w, c.z * sin(a)); float w = 0.013 + 0.075 * pow(max(0.0, 1.0 - s * s), 1.6), cap = sin(side * ${f(PI)});
  // (her outside: striped with soft ribs, a little lumpy)
  p += t * cap * w * 0.55 - n * side * w; if (side > 0.9) p -= n * (0.004 * cos(a * 16.0) * smoothstep(0.15, 0.7, s) + 0.004 * sin(a * 5.0 + s * 9.0) * s);
  vN = turned(uTurn, normalize(n * cos(side * ${f(PI)}) + t * cap * step(0.99, s))); vAt = uAt + turned(uTurn, p); vOn = vec4(s, a, side, p.y);
  vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;${TAIL}`;
const BELL_F = `${PIXEL}varying vec3 vAt, vN; varying vec4 vOn; varying float vAir; uniform vec4 uTip[${ARMS}]; uniform vec4 uFeet[${ARMS}];
${SHARED}${HAZE}${BODY}${SIGHT}${INSIDE}${SKINLIT}
// how far p is from a line pulsing out through her, "wide" m across
float line(float d, float wide, float px) { return smoothstep(wide + px, wide * 0.35, d) * wide / (wide + px * 0.5); }
void main() {
  #include <logdepthbuf_fragment>
  float see = clearOf(vAt), s = vOn.x, a = vOn.y, out_ = step(0.5, vOn.z), r = s * uLean.w; see = mix(1.0, see, max(max(out_, uDomed), smoothstep(0.03, 0.09, vAt.y - uJ.y))) * within(vAt); if (see < 0.02) discard;
  vec3 eye = cameraPosition - vAt; float far = length(eye), px = far * 0.0016; eye /= far; vec3 n = normalize(vN); if (dot(n, eye) < 0.0) n = -n;
  float turn_ = a * ${f(1 / TAU)}, wide = fwidth(turn_); if (wide > 0.5) wide = 0.001;
  vec4 broad = grain(vec2(turn_ * 5.0, s * 0.8), wide * 5.0), fine = grain(vec2(turn_ * 18.0, s * 2.7 + 0.3), wide * 18.0), dust = texture2D(uNoise, vAt.xz * 2.3 + vAt.y);
  float well = clamp(uState.x * 1.35 - s * 0.35, 0.0, 1.0), arc = r + 0.02, bend = (broad.g - 0.5) * 0.05 + (fine.r - 0.5) * 0.012, deep, tone, vein, pocket = 0.0, sheen;
  if (out_ < 0.5) {
    // the inner side. Sixteen canals run out from her middle, each splitting in three before the rim; one ring joins them
    float k = (fract(turn_ * 16.0 + 0.5) - 0.5) / 16.0 * ${f(TAU)}, d = abs(k * arc + bend * smoothstep(0.1, 0.4, s) * 0.5), fork = smoothstep(0.52, 0.86, s) * 0.058, e = min(d, abs(d - fork)), ring = abs(s - 0.9 - 0.02 * (broad.r - 0.5)) * uLean.w;
    vein = max(line(e, 0.0052 * (1.15 - 0.55 * s), px) * smoothstep(0.1, 0.2, s), line(ring, 0.0045, px)) + 0.3 * net(vec2(turn_ * 14.0, s * 1.5), 0.045, wide * 14.0) * smoothstep(0.4, 0.75, s);
    // the eight pockets between her arms, each a pale horseshoe under the skin
    float p = (fract(turn_ * 8.0 + 0.0) - 0.5) / 8.0 * ${f(TAU)} * r, q = length(vec2(p * 1.15, r - 0.315)); pocket = smoothstep(0.022, 0.0, abs(q - 0.062 - 0.006 * (fine.g - 0.5))) * smoothstep(-0.06, -0.015, r - 0.315 + 0.02 * broad.r) + 0.35 * smoothstep(0.075, 0.03, q);
    // rings of muscle, fine as thread
    float rings = r / 0.0085 + 1.6 * broad.r + 0.6 * fine.g, thread = sin(rings * ${f(TAU)}), keep = smoothstep(0.24, 0.08, fwidth(r) / 0.0085) * smoothstep(0.38, 0.55, s) * smoothstep(1.0, 0.86, s);
    n = normalize(n + turned(uTurn, vec3(cos(a), 0.0, sin(a))) * (0.13 * cos(rings * ${f(TAU)}) * keep) + (vec3(fine.r, broad.b, fine.a) - 0.5) * 0.22);
    deep = clamp(0.95 - 0.62 * smoothstep(0.35, 1.0, s) + 0.18 * (broad.r - 0.5), 0.0, 1.0); tone = 0.42 + 0.55 * (broad.g - 0.5) + 0.34 * (fine.g - 0.5) + 0.09 * thread * keep + 0.28 * vein * (1.0 - 0.6 * uState.w); sheen = 0.75;
  } else {
    // the outer side: sixteen pale stripes that widen to the rim, freckles thick over her crown and thinning down, the deep of her showing through between
    float k = abs(fract(turn_ * 16.0 + 0.5) - 0.5) * 2.0, stripe = smoothstep(0.62, 0.2, k + 0.5 * (broad.g - 0.5) - 0.12 * s) * smoothstep(0.1, 0.42, s);
    vec2 g = vec2(turn_ * 72.0, s * 17.0), c = floor(g), o = fract(g) - 0.5; vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5); float spot = smoothstep(0.34 * h.z + 0.05, 0.2 * h.z, length((o - (h.xy - 0.5) * 0.5) * vec2(max(0.3, s * 2.2), 1.0))) * step(h.x, 0.75 - 0.6 * s) * smoothstep(0.02, 0.16, s) * smoothstep(0.03, 0.008, wide * 0.8);
    vein = 0.55 * net(vec2(turn_ * 9.0, s * 1.3), 0.03, wide * 9.0) * smoothstep(0.35, 0.8, s) + line(abs(k - 1.0) * arc * ${f(PI / 16)}, 0.003, px) * smoothstep(0.5, 0.9, s);
    n = normalize(n + (vec3(fine.r, broad.b, fine.a) - 0.5) * 0.26 + 0.25 * spot * (vec3(h.y, 0.5, h.x) - 0.5));
    deep = clamp(1.0 - 0.45 * smoothstep(0.55, 1.0, s) - 0.55 * stripe + 0.3 * spot, 0.0, 1.0); tone = 0.40 + 0.5 * (broad.g - 0.5) + 0.4 * (fine.g - 0.5) + 0.30 * stripe - 0.42 * spot; sheen = 1.0;
  }
  float hem = smoothstep(0.9, 1.0, s), rim = 1.0 - max(0.0, dot(n, eye)), sick = uState.w * (1.0 - well), up = n.y * 0.5 + 0.5;
  vec3 col = flesh(deep, clamp(tone, 0.0, 1.0), well);
  // her sickness: violet bleeding out of the veins into what is round them, in patches
  float ill = smoothstep(0.42, 0.75, broad.a * 0.7 + 0.5 * vein + 0.25 * (fine.b - 0.5)) * sick; col = mix(col, uSick * (0.22 + 0.5 * tone), ill * 0.55);
  // mud: thick where it has not run off yet, and what is left in every crease
  float mud = smoothstep(0.0, 0.26, uState.y * 1.25 - 0.22 - (dust.g * 0.35 + broad.g * 0.6 + fine.g * 0.10 - 0.12) * (1.0 - 0.15 * uState.y)); vec3 earth = mix(uMudA, uMudB, dust.b * 0.8 + 0.2 * fine.g);
  col = mix(col, earth, mud); vein *= 1.0 - mud; pocket *= 1.0 - mud; sheen *= mix(1.0, 0.8, mud);
  // shade: under her arms, deep in her middle, and inside her when she stands
  float shade = 1.0; if (out_ < 0.5) { shade = mix(1.0, 0.45, smoothstep(0.34, 0.08, s)); for (int i = 0; i < ${ARMS}; i++) { vec2 b = uFeet[i].xz, e = uTip[i].xz - b, q = vAt.xz - b; float t = clamp(dot(q, e) / (dot(e, e) + 1e-5), 0.0, 1.0), hgt = max(0.0, mix(uFeet[i].y, uTip[i].y, t) - vAt.y); shade *= 1.0 - 0.62 * smoothstep(0.05 + 0.35 * hgt, 0.0, length(q - e * t)) / (1.0 + 9.0 * hgt); } shade *= mix(1.0, 0.55, uDomed); }
  vec2 under = vAt.xz - uJ.xz; float over = uJ.y - vAt.y; shade *= 1.0 - 0.45 * exp(-dot(under, under) / (0.0007 + 0.004 * over * over)) * smoothstep(-0.02, 0.0, over) / (1.0 + 14.0 * max(0.0, over)) * step(0.3, n.y);
  vec3 light, shine, through; lights(vAt, n, eye, shade, light, shine, through);
  float thin = (1.0 - deep) * (1.0 - mud);
  col = col * light + mix(uMauve, uPink, 0.35 + 0.65 * well) * through * (0.10 + 0.55 * thin + 0.25 * hem) * shade;
  col += (uSky * 0.32 + uMoonGlow * 0.12) * shade * rim * rim * rim * sheen * (0.5 + 0.5 * up) + shine * sheen * (0.55 + 0.5 * mud);
  // the light in her
  vec3 own = mix(mix(uLamp, uPink, 0.35 + 0.3 * well), uSick, 0.85 * sick); float beat = 0.55 + 0.45 * sin(uT * 1.7 - s * 5.0), wave = exp(-pow((s - uWave.x) / (uWave.z * 1.3), 2.0)) * smoothstep(0.004, 0.03, uWave.y);
  col += own * uEmit * (vein * (0.10 + 0.13 * beat + 0.2 * well + 1.1 * wave) + pocket * (0.10 + 0.07 * beat + 0.35 * well) + 0.05 * hem * (1.0 + 3.0 * uDomed));
  col += uHot * uEmit * wave * (0.2 + 0.8 * vein);
  if (out_ > 0.5 || uDomed > 0.5) col += mix(uLamp, own, 0.35 + 0.4 * uInside) * uEmit * (0.07 + 0.13 * thin) * smoothstep(0.25, 0.95, s) * uDomed * (1.0 - 0.6 * mud) * (1.0 + 0.8 * uInside);      // (her lamps, through her)
  col += (vec3(0.5, 0.42, 0.55) + own * 0.4) * uState.z * (0.12 + 0.5 * rim);
  col = mix(col, hazeOf(-eye), vAir); gl_FragColor = vec4(col, 1.0);${OUT}float glass = uDomed * (1.0 - 0.7 * mud); gl_FragColor.a = see * mix(1.0, out_ > 0.5 ? 0.42 + 0.30 * deep + 0.45 * rim * rim : 0.72 + 0.2 * uInside, glass); }`;

const SKIRT_V = `${HEAD}varying vec3 vAt, vN; varying vec4 vOn; varying float vAir;
${SHARED}${BODY}
void main() {
  float u = position.x, a = position.y, layer = step(4.5, position.z), x = position.z - 2.0 - 4.0 * layer, mid = a - x * ${f(1.02 * 0.5 / LAPS * TAU)}, own = fract(sin(mid * 91.7) * 437.5);
  float tall = (0.115 + 0.045 * own) * (1.0 - 0.18 * layer), w = sqrt(max(0.0, 1.0 - pow(abs(u * 1.02 - 0.32) / 0.7, 2.6))), A = mid + x * w * ${f(1.02 * 0.5 / LAPS * TAU)}, hang = uLean.z * u + 0.16 * sin(uT * 1.1 + mid * 5.0 - u * 2.0) * u - 0.22 * layer * u + 0.35 * u * u;
  vec3 p = skinAt(1.0, A, tall * u, hang), side = skinAt(1.0, A + 0.02, tall * u, hang) - p, o = skinAt(1.0, A, tall * u + 0.01, hang) - p; vec3 n = normalize(cross(side, o)); p += n * (0.012 * (1.0 - x * x) * u - 0.004 - 0.004 * layer);
  vN = turned(uTurn, n); vAt = uAt + turned(uTurn, p); vOn = vec4(u, x, own, layer); vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;${TAIL}`;
const SKIRT_F = `${PIXEL}varying vec3 vAt, vN; varying vec4 vOn; varying float vAir;
${SHARED}${HAZE}${BODY}${SIGHT}${INSIDE}${SKINLIT}
void main() {
  #include <logdepthbuf_fragment>
  float see = clearOf(vAt) * mix(1.0, within(vAt), step(0.001, uInside)); if (see < 0.02) discard;
  vec3 eye = normalize(cameraPosition - vAt), n = normalize(vN); if (dot(n, eye) < 0.0) n = -n;
  float u = vOn.x, x = vOn.y, px = fwidth(x), well = clamp(uState.x * 1.35 - 0.35, 0.0, 1.0), edge = max(smoothstep(0.72, 1.0, abs(x)), smoothstep(0.8, 1.0, u)), rib = smoothstep(0.07 + px, 0.0, abs(x)) + 0.55 * smoothstep(0.05 + px, 0.0, abs(abs(x) - 0.42 * smoothstep(0.1, 0.7, u))), rim = 1.0 - max(0.0, dot(n, eye));
  vec4 q = grain(vec2(x * 0.18 + vOn.z, u * 0.3), px * 0.2); vec3 light, shine, through; lights(vAt, n, eye, 1.0, light, shine, through);
  float a = (0.13 + 0.3 * rim * rim + 0.2 * edge + 0.12 * rib + 0.3 * (1.0 - u) * (1.0 - u) + 0.12 * (q.g - 0.5)) * see * (1.0 - 0.35 * vOn.w), sick = uState.w * (1.0 - well);
  vec3 col = mix(flesh(0.25 * (1.0 - u), 0.6 + 0.6 * (q.g - 0.5), well), uMauve, 0.45 * (1.0 - well)) * light * a + mix(uPale, uPink, 0.3 + 0.7 * well) * through * (0.1 + 0.18 * edge) * see + shine * 0.8 * see + uSky * rim * rim * 0.12 * see;
  col += mix(mix(uLamp, uPink, 0.4), uSick, 0.6 * sick) * uEmit * (0.11 + 0.12 * well) * (edge * 0.7 + rib) * see;
  a *= 1.0 - 0.6 * vAir; col = col * (1.0 - vAir) + hazeOf(-eye) * a * vAir; gl_FragColor = vec4(col, 1.0);${OUT}gl_FragColor.a = a; }`;

const ARM_V = (glass) => `${HEAD}attribute vec4 aWay; attribute vec2 aSoft; attribute float aArm; attribute vec4 aLight; varying vec4 vLight; centroid varying vec3 vAt, vN; centroid varying vec4 vWay; centroid varying vec3 vOwn; centroid varying float vAir; varying vec4 vState;
uniform highp sampler2D uLand;
${SHARED}${BODY}
void main() {
  int row = int(aArm + 0.5) * 3; float k = min(aWay.y, 1.0) * ${f(NODES - 1)}; vec4 P = along(k, row, ${NODES}), D = along(k, row + 2, ${NODES}), q = normalize(along(k, row + 1, ${NODES})), A = uArm[int(aArm + 0.5)];
  vec3 o = position, n = normal; float own = aSoft.y + aArm * 1.7, loose = aSoft.x;
  if (loose > 0.0) {      // what grows on it: laid along it as it folds, drawn in where there is no room, swinging and dragged behind as it moves
    float r = length(o.xz) + 1e-5, t = A.x * 1.05 * smoothstep(0.0, 0.05, r); vec2 e = o.xz / r; float c = cos(t), s = sin(t), nr = dot(n.xz, e);
    n = vec3(n.xz - e * nr, 0.0).xzy + vec3(e * (nr * c - n.y * s), 0.0).xzy + vec3(0.0, nr * s + n.y * c, 0.0);
    o = vec3(e * max(0.002, r * c - o.y * s), 0.0).xzy + vec3(0.0, r * s + o.y * c, 0.0); o.xz *= mix(1.0, D.w, smoothstep(0.02, 0.05, r));
    float sway = loose * loose; o += sway * 0.011 * vec3(sin(uT * 1.1 + own), 0.5 * sin(uT * 0.9 + own * 1.7), cos(uT * 1.0 + own * 1.3));
  } else o.xz *= P.w;
  vec3 at = P.xyz + turned(q, o); if (loose > 0.0) at -= D.xyz * loose * 0.055;
  // it lies on what is under it, not in it
  float d = length(at.xz - uAt.xz), low = d < ${f(REACH)} ? cell(int(d * ${f((W - 1) / REACH)}), ${LOW}).x : -9.0; if (low < -5.0) low = texture2D(uLand, onMap(at.xz)).r; low += 0.003; float h = at.y - low; at.y = low + (h > 0.012 ? h : 0.012 * exp(min(0.0, h / 0.012 - 1.0)));
  vAt = at; vN = turned(q, n); vWay = aWay; vOwn = vec3(fract(own * 0.7131), aArm, clamp((at.y - uAt.y) * uTurn.w * 2.0 + 0.6, 0.0, 1.0)); vState = A; vLight = vec4(aLight.rgb, loose > 0.0 ? 0.0 : aLight.a);
  vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;${TAIL}`;
const ARM_F = `${PIXEL}varying vec4 vLight; centroid varying vec3 vAt, vN; centroid varying vec4 vWay; centroid varying vec3 vOwn; centroid varying float vAir; varying vec4 vState;
${SHARED}${HAZE}${BODY}${SIGHT}${INSIDE}${SKINLIT}
void main() {
  #include <logdepthbuf_fragment>
  if (clearOf(vAt) < 0.04 + 0.92 * speck(gl_FragCoord.xy)) discard;
  float s = vWay.x, lamp = vWay.w, v = vWay.z * ${f(1 / TAU)}, wide = min(fwidth(v), 0.2), well = clamp(uState.x * 1.5 - 0.25 - s * 0.25, 0.0, 1.0), sick = uState.w * (1.0 - well);
  vec3 n = normalize(vN), eye = cameraPosition - vAt; float far = length(eye); eye /= far; if (dot(n, eye) < 0.0) n = -n;
  vec4 broad = grain(vec2(v, s * 1.6 + vOwn.y * 0.37), wide), fine = grain(vec2(v * 3.0, s * 6.0 + vOwn.x), wide * 3.0); n = normalize(n + (vec3(fine.r, broad.b, fine.a) - 0.5) * 0.36);
  float vein = net(vec2(v + s * 0.6, s * 2.1 + vOwn.y * 0.29), 0.07, wide), fibre = 0.5 + 0.5 * sin((v * 9.0 + s * 7.0 + broad.r) * ${f(TAU)}), rim = 1.0 - max(0.0, dot(n, eye)), core = 0.35 + 0.65 * smoothstep(0.25, 1.0, dot(normalize(vN), eye));
  float deep = clamp(0.92 - 0.75 * smoothstep(0.1, 0.95, s) + 0.2 * (broad.r - 0.5), 0.0, 1.0) * (1.0 - lamp), tone = 0.4 + 0.5 * (broad.g - 0.5) + 0.3 * (fine.g - 0.5) + 0.12 * (fibre - 0.5) + 0.25 * vein;
  vec3 col = flesh(deep, clamp(tone, 0.0, 1.0), well); float ill = smoothstep(0.45, 0.8, broad.a * 0.75 + 0.45 * vein) * sick * smoothstep(1.0, 0.35, s); col = mix(col, uSick * (0.2 + 0.5 * tone), ill * 0.6);
  float mud = smoothstep(0.05, 0.25, uState.y * 1.3 - 0.35 - fine.g * 0.6 - 0.4 * s); col = mix(col, mix(uMudA, uMudB, fine.b), mud);
  col = mix(col, mix(uLamp * vec3(0.10, 0.34, 0.36), vLight.rgb * vLight.rgb * 0.2, vLight.a), 0.85 * lamp);
  float open = mix(0.35, 1.0, smoothstep(0.0, 0.35, s)) * mix(1.0, 0.62, uDomed); vec3 light, shine, through; lights(vAt, n, eye, open, light, shine, through);
  col = col * light + mix(uMauve, uPink, 0.4 + 0.6 * well) * through * (0.15 + 0.3 * smoothstep(0.3, 1.0, s)) + (uSky * 0.3 + uMoonGlow * 0.1) * open * rim * rim * rim * 0.8 + shine * 0.7;
  // her light: a slow one going up it, and her lamps
  vec3 own = mix(mix(uLamp, uPink, 0.5 * well), uSick, 0.8 * sick), glow_ = mix(mix(uLamp, mix(uLamp, uPink, 0.3), well), vLight.rgb, vLight.a); float front = s - vState.w, run = smoothstep(0.03, -0.02, front) * exp(min(0.0, front) * 3.5), hot = vState.z, heart = lamp * lamp * core * core;
  col += own * uEmit * vein * (0.07 + 0.1 * vState.y + 0.12 * well + 0.7 * run) * (1.0 - mud);
  vec3 lit_ = mix(glow_ * glow_, vec3(0.85, 1.0, 0.98), 0.4 * heart * heart) * heart * (0.10 + 1.5 * vState.y * (0.45 + 0.75 * vOwn.x)) + glow_ * glow_ * lamp * 0.16 * vState.y;
  float warm = hot * smoothstep(0.05, -0.05, front); lit_ = mix(lit_, uHot * (heart * 2.2 + 0.5 * lamp), min(1.0, warm * 1.2)); col += uHot * warm * (vein * 0.9 + 0.10 + 0.35 * rim * rim) + lit_ * uEmit;
  col += (vec3(0.5, 0.42, 0.55) + own * 0.4) * uState.z * (0.15 + 0.5 * rim);
  gl_FragColor = vec4(mix(col, hazeOf(-eye), vAir) + lit_ * vAir * 0.5, 1.0);${OUT}}`;
const FRILL_F = `${PIXEL}centroid varying vec3 vAt, vN; centroid varying vec4 vWay; centroid varying vec3 vOwn; centroid varying float vAir; varying vec4 vState;
${SHARED}${HAZE}${BODY}${SIGHT}${INSIDE}${SKINLIT}
void main() {
  #include <logdepthbuf_fragment>
  float see = clearOf(vAt) * mix(1.0, within(vAt), step(0.001, uInside)); if (see < 0.02) discard;
  float s = vWay.x, edge = vWay.w, well = clamp(uState.x * 1.5 - 0.25 - s * 0.25, 0.0, 1.0), sick = uState.w * (1.0 - well); vec3 n = normalize(vN), eye = normalize(cameraPosition - vAt); if (dot(n, eye) < 0.0) n = -n;
  vec2 on = vec2(vWay.z * 0.31 + vOwn.x, edge * 0.4); float wide = max(fwidth(on.x), fwidth(on.y)); vec4 q = grain(on, wide); float web = net(on * 1.7, 0.07, wide * 1.7), rim = 1.0 - max(0.0, dot(n, eye)), hem = smoothstep(0.7, 1.0, edge);
  float open = mix(0.4, 1.0, smoothstep(0.0, 0.35, s)); vec3 light, shine, through; lights(vAt, n, eye, open, light, shine, through);
  float a = (0.26 + 0.3 * rim * rim + 0.34 * hem + 0.2 * web) * see; vec3 col = flesh(0.3 * (1.0 - edge), 0.55 + 0.6 * (q.g - 0.5) + 0.2 * hem, well) * light * a + mix(uPale, uPink, 0.35 + 0.65 * well) * through * (0.08 + 0.14 * hem) * see + shine * 0.6 * see;
  float front = s - vState.w, run = smoothstep(0.03, -0.02, front) * exp(min(0.0, front) * 3.5); vec3 own = mix(mix(uLamp, uPink, 0.4), uSick, 0.5 * sick); col += (own * (0.05 + 0.1 * vState.y + 0.12 * well + 0.6 * run) + uHot * vState.z * step(front, 0.0) * 0.5) * uEmit * (0.6 * hem + 0.5 * web) * see;
  a *= 1.0 - 0.6 * vAir; col = col * (1.0 - vAir) + hazeOf(-eye) * a * vAir; gl_FragColor = vec4(col, 1.0);${OUT}gl_FragColor.a = a; }`;
const ROOT_F = `${PIXEL}centroid varying vec3 vAt, vN; centroid varying vec4 vWay; centroid varying vec3 vOwn; centroid varying float vAir; varying vec4 vState; uniform vec3 uWoodA, uWoodB;
${SHARED}${HAZE}${BODY}${SIGHT}${INSIDE}${SKINLIT}
void main() {
  #include <logdepthbuf_fragment>
  if (clearOf(vAt) < 0.04 + 0.92 * speck(gl_FragCoord.xy)) discard;
  float s = vWay.x, v = vWay.z * ${f(1 / TAU)}, wide = min(fwidth(v), 0.2), alive = vState.y; vec3 n = normalize(vN), eye = cameraPosition - vAt; eye = normalize(eye); if (dot(n, eye) < 0.0) n = -n;
  vec4 broad = grain(vec2(v, s * 3.2 + vOwn.y * 0.37), wide), fine = grain(vec2(v * 3.0, s * 11.0 + vOwn.x), wide * 3.0); n = normalize(n + (vec3(fine.r, broad.b, fine.a) - 0.5) * 0.7);
  float vein = net(vec2(v + s * 0.5, s * 3.4 + vOwn.y * 0.29), 0.08, wide), tone = clamp(0.25 + 0.7 * (broad.g - 0.5) + 0.8 * (fine.g - 0.5) + 0.3 * n.y, 0.0, 1.0), rim = 1.0 - max(0.0, dot(n, eye));
  vec3 col = mix(uWoodA, uWoodB, tone); col = mix(col, uMauve * (0.35 + 0.5 * tone), 0.3 + 0.35 * s); vec3 light, shine, through; lights(vAt, n, eye, 1.0, light, shine, through); col = col * light + uSky * 0.16 * rim * rim * rim + shine * 0.35;
  float run = 0.5 + 0.5 * sin(s * 16.0 + uT * 3.0), held = vState.z; col += mix(uSick * 0.5 * uState.w, uLamp, alive) * uEmit * vein * (0.10 + alive * (0.35 + 0.55 * run * run + 0.9 * held)) + uLamp * uEmit * alive * (0.03 + 0.10 * rim * rim + 0.12 * held);
  float mud = smoothstep(0.2, 0.5, uState.y - 0.5 * fine.g); col = mix(col, mix(uMudA, uMudB, fine.b) * light, mud * 0.8);
  gl_FragColor = vec4(mix(col, hazeOf(-eye), vAir), 1.0);${OUT}}`;
const GLASS = { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

const _a = V(), _b = V(), _c = V(), _d = V(), _x = V(), _q = new THREE.Quaternion();

export class UnderbellModel {
  // mire: the bog she lies in (mire.js). The ground under her is mire.land.at
  constructor(mire) {
    const { uniforms: shared } = mire, random = rng(97); this.mire = mire; this.y0 = mire.land.at(0, 0);
    this.at = new THREE.Vector3(0, this.y0 + 0.1, 0); this.q = new THREE.Quaternion(); this.skin = new Skin(); this.arms = Array.from({ length: ARMS }, (_, k) => new Arm(k));
    this.roots = Array.from({ length: ROOTS }, (_, k) => { const A = new Arm(ARMS + k), L = mire.bell.lines[k]; A.line = L; A.loose = 0; A.w = 9; A.z = 0.5; return A; });
    this.data = new Float32Array(W * ROWS * 4); this.picture = new THREE.DataTexture(this.data, W, ROWS, THREE.RGBAFormat, THREE.FloatType); this.t = 0;
    this.lean = V(); this.leanV = V(); this.hang = 0; this.hangV = 0; this.was = this.at.clone(); this.wasQ = this.q.clone();
    const c = (n, d) => ({ value: lit(n, d) }), hot = new THREE.Color(hostile('underbell')).convertSRGBToLinear();
    const U = this.uniforms = {
      ...shared, uBody: { value: this.picture }, uAt: { value: this.at }, uTurn: { value: new THREE.Vector4(0, 0, 0, 1) }, uArm: { value: Array.from({ length: ALL }, () => new THREE.Vector4()) }, uTip: { value: this.arms.map(() => new THREE.Vector4()) }, uFeet: { value: this.arms.map(() => new THREE.Vector4()) },
      uWave: { value: new THREE.Vector4(-1, 0, 0.07, 0) }, uLean: { value: new THREE.Vector4(0, 0, 0.3, 1) }, uState: { value: new THREE.Vector4(0, 0, 0, 1) }, uDomed: { value: 0 }, uInside: { value: 0 }, uHot: { value: hot },
      uAshB: c('underbell-ash', '#7d7389'), uMauve: c('underbell-mauve', '#7e4a7c'), uPink: c('mire-bell-pink', '#f0a9c6'), uLamp: c('mire-bell-lamp', '#7fe0d0'),
      uPale: c('underbell-pale', '#b7a3c6'), uDeep: c('underbell-deep', '#2b1636'), uSick: c('underbell-sick', '#8a2be2'), uWoodA: c('mire-bark-a', '#2b2621'), uWoodB: c('mire-bark-b', '#9a907e'), uMudA: c('underbell-mud-a', '#14100d'), uMudB: c('underbell-mud-b', '#4a3a2c'),
    };
    this.holder = new THREE.Group(); this.holder.name = 'the Underbell, awake';
    const put = (g, name, vertexShader, fragmentShader, more, order = 0) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms: U, vertexShader, fragmentShader, ...more })); m.name = name; m.renderOrder = order; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; this.holder.add(m); return m; };
    const arm = armShape(random);
    this.meshes = {
      arms: put(arm.body, 'the Underbell\'s arms', ARM_V(false), ARM_F, { side: THREE.DoubleSide }),
      roots: put(rootShape(random), 'the Underbell\'s roots', ARM_V(false), ROOT_F, { side: THREE.DoubleSide }),
      bell: put(bellShape(), 'the Underbell\'s bell', BELL_V, BELL_F, { transparent: true, side: THREE.DoubleSide, forceSinglePass: true }, 1),
      skirt: put(skirtShape(), 'the Underbell\'s skirt', SKIRT_V, SKIRT_F, GLASS, 2),
      frills: put(arm.glass, 'the Underbell\'s frills', ARM_V(true), FRILL_F, GLASS, 2),
    };
    this.floorAt = this.floorAt.bind(this);
    this.stand(); this.grip(); for (const A of [...this.arms, ...this.roots]) A.settle(); this.update(0);
  }
  // the lamp at the end of an arm in the colours of whoever is in it (underbell-kept.js: the i-th of `dead` drops out of arm i * 3); the others are hers
  lamps(dead) { const L = this.meshes.arms.geometry.attributes.aLight; L.array.fill(0); dead.forEach(({ skin: c }, i) => L.setXYZW(i * 3 % ARMS, c.r, c.g, c.b, 1)); L.needsUpdate = true; }
  // how high what the jelly and her arms rest on is at (x, z): her own bell while she lies on her back, else the ground
  floorAt(x, z) {
    const q = Math.hypot(x - this.at.x, z - this.at.z); return this.up > 0.9 && q < this.skin.wide ? max(this.at.y + this.skin.high(q), -9) : this.mire.land.at(x, z);
  }
  // how far she lies on her back: 1, or -1 the right way up
  get up() { const { x, z } = this.q; return 1 - 2 * (x * x + z * z); }
  // arm k's foot (out), and the way it leaves her (dir), wherever she is
  foot(k, out, dir) { const a = this.way(k), c = cos(a), s = sin(a); out.set(c * FOOT, this.skin.high(FOOT) - 0.012, s * FOOT).applyQuaternion(this.q).add(this.at); dir?.set(c * 0.3, 1, s * 0.3).normalize().applyQuaternion(this.q); return out; }
  way(k) { return (k + 0.5) / ARMS * TAU; }
  // at rest on her back: every arm up and out, every other one taller, swaying as if there were water over her
  stand(open = 1) {
    for (const A of this.arms) {
      const k = A.k, a = this.way(k), tall = k % 2 ? 0.86 : 1.06, out = (k % 2 ? 0.46 : 0.27) * open, t = this.t; this.foot(k, _a, _x); _b.copy(_a).addScaledVector(_x, 0.26 * tall);
      const sway = 0.045, sx = sway * sin(t * 0.63 + k * 1.9), sz = sway * cos(t * 0.51 + k * 2.7), c = cos(a + 0.35 * sin(k * 2.1)), s = sin(a + 0.35 * sin(k * 2.1));
      _d.set(c * out + sx, 0.7 * tall + 0.02 * sin(t * 0.8 + k), s * out + sz); _c.set(c * out * 1.05 - sx * 0.4, 0.44 * tall, s * out * 1.05 - sz * 0.4);
      for (const p of [_c, _d]) p.applyQuaternion(this.q).add(this.at); A.curve(_a, _b, _c, _d);
    }
  }
  // Her roots, from where they lie in the bog in over her rim and down onto her (`loose` 0); torn away (up to 1), thrown up and back; and where she has gone,
  // on the ground where they fell
  grip() {
    const land = this.mire.land.at, wide = this.skin.wide, on = this.held += ((this.up > 0.93 ? 1 : 0) - this.held) * (this.dt ? 1 - exp(-3 * this.dt) : 1);   // (on: how far they have hold of her)
    const rise = max(0, this.skin.high(wide - 0.005) - 0.05), ramp = 0.14 + 0.9 * rise;      // (the higher her rim, the longer the slope up to it)
    for (const A of this.roots) {
      const L = A.line, back = A.loose, X = L.x, Z = L.z, n = X.length - 1;
      A.trace((t, p) => {
        const r = 1.62 - 1.16 * t, i = clamp((max(r, 0.32) - 0.3) / 0.055, 0, n - 1), j = Math.floor(i), g = i - j; p.x = mix(X[j], X[min(n, j + 1)], g); p.z = mix(Z[j], Z[min(n, j + 1)], g);
        const q = Math.hypot(p.x - this.at.x, p.z - this.at.z), low = land(p.x, p.z), g_ = rootGirth(t); p.y = low + g_ * 0.35;
        if (on > 0.01 && q < wide + 0.02 + ramp) p.y = mix(p.y, max(p.y, mix(this.at.y + this.skin.high(min(q, wide)) + g_ * 0.8 + 0.055 * smooth(wide - 0.2, wide, q), low + 0.02, smooth(wide + 0.02, wide + 0.02 + ramp, q))), on);
        if (back > 0) { const u = smooth(0.25, 1, t) * back, out = 0.55 * u, d = Math.hypot(p.x, p.z) || 1; p.x += p.x / d * out; p.z += p.z / d * out; p.y = mix(p.y, low + 0.30 * sin(PI * smooth(0.25, 1.1, t)) + 0.05, u); }
      });
    }
  }
  // spent: they sink down and out over her, or hang straight down
  droop(k) {
    const up = this.up > 0; if (up) this.stand(1 + 0.3 * k); else this.hangDown(1);
    for (const A of this.arms) { const a = this.way(A.k) + 0.25 * sin(A.k * 2.1), c = cos(a), s = sin(a); this.foot(A.k, _a, _x); if (up) { const out = 0.62 + 0.14 * (A.k % 2), y = this.skin.high(out); _b.copy(_a).addScaledVector(_x, 0.26); _c.set(c * out * 0.7, mix(0.5, 0.24, k), s * out * 0.7).add(this.at); _d.set(c * out, mix(0.7, y + 0.03, k), s * out).add(this.at); } else { _b.copy(_a).addScaledVector(_x, 0.3); _c.set(c * 0.22, 0.55, s * 0.22).applyQuaternion(this.q).add(this.at); _d.set(c * 0.30, 0.92, s * 0.30).applyQuaternion(this.q).add(this.at); } A.curve(_a, _b, _c, _d); }
  }
  // a point on her inner side, `r` m out at `a` rad, wherever she is
  floorOn(a, r, out) { return out.set(cos(a) * r, this.skin.high(r), sin(a) * r).applyQuaternion(this.q.clone()).add(this.at); }
  // Coming up out of the mud (k 0..1), before the fight begins: her rim first, all the way round the jelly, then all of her; and one arm after another lights
  wake(k) {
    const S = this.skin, U = this.uniforms, up = smooth(0, 0.8, k); if (!this.waking) { this.waking = true; this.reset(); this.holder.visible = true; S.curl = 1.1; for (let i = 0; i < 120; i++) S.step(1 / 60); this.at.y = this.y0 - 0.17; for (const A of this.arms) { A.light = 0; } this.stand(0.5); for (const A of this.arms) A.settle(); this.woke = 0; }
    const was = this.woke, dt = max(0, k - was) * (this.wakes || 1.3); this.woke = k; this.at.y = mix(this.y0 - 0.17, this.y0 + 0.13, up); S.curl = mix(1.1, 0.25, smooth(0.35, 1, k)); U.uState.value.y = 1 - 0.68 * smooth(0.3, 1, k); this.stand(mix(0.5, 1, up)); this.grip(); for (const A of this.arms) A.light = smooth(0.35 + A.k * 0.07, 0.5 + A.k * 0.07, k); for (const A of this.roots) A.light = A.k - ARMS === 3 ? 1 : smooth(0.95, 0.4, k); this.update(dt);
  }
  // her fight is about to begin, or begin again: on her back, whole
  awake() { if (this.waking) { this.waking = false; return; } this.reset(); this.holder.visible = true; this.stand(); this.grip(); for (const A of [...this.arms, ...this.roots]) A.settle(); this.update(0); }
  sleep() { this.waking = false; this.holder.visible = false; }
  reset() {
    this.held = 1; this.dt = 0; const S = this.skin, U = this.uniforms; Object.assign(S, { dome: 0, curl: 0.25, shut: 0, clench: 0, wide_: 1, long: 1.04 }); S.v.fill(0); S.aim(); S.a.set(S.goal); S.lay(); this.at.set(0, this.y0 + 0.13, 0); this.q.identity(); this.was.copy(this.at); this.wasQ.copy(this.q); this.lean.set(0, 0, 0); this.leanV.set(0, 0, 0); this.hang = 0.25; this.hangV = 0;
    U.uState.value.set(0, 0.32, 0, 1); U.uWave.value.set(-1, 0, 0.07, 0); U.uInside.value = 0; for (const A of [...this.arms, ...this.roots]) Object.assign(A, { fold: 0, light: 0.7, hot: 0, run: 2, loose: 0, going: 0, held: 0, w: A.k < ARMS ? 7 : 9, lag: 0.62 });
  }
  // the right way up: they hang and sway under her
  hangDown(long = 1) {
    for (const A of this.arms) { const k = A.k, a = this.way(k), t = this.t, out = k % 2 ? 0.36 : 0.22, sx = 0.05 * sin(t * 0.63 + k * 1.9), sz = 0.05 * cos(t * 0.51 + k * 2.7); this.foot(k, _a, _x); _b.copy(_a).addScaledVector(_x, 0.25); _c.set(cos(a) * out * 1.1, 0.5 * long, sin(a) * out * 1.1).applyQuaternion(this.q).add(this.at); _d.set(cos(a) * out + sx, 0.84 * long * (k % 2 ? 0.92 : 1.05), sin(a) * out + sz).applyQuaternion(this.q).add(this.at); A.curve(_a, _b, _c, _d); }
  }
  // Once a frame, after `at`, `q`, the skin's goals and each arm's goal are set
  update(dt) {
    this.dt = dt;
    const S = this.skin, U = this.uniforms, D = this.data, inv = _q.copy(this.q).invert(); this.t += dt; S.step(dt);
    if (dt > 0) {      // her rim and her skirt trail behind as she moves and turns
      _a.subVectors(this.at, this.was).divideScalar(dt).applyQuaternion(inv); const r = this.spin(dt), L = this.lean, Q = this.leanV, k = 90, z = 9;
      const go = [clamp(-r.z * 0.055, -0.22, 0.22), clamp(-_a.y * 0.10, -0.16, 0.16), clamp(r.x * 0.055, -0.22, 0.22)];
      const n = max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { Q.x += ((go[0] - L.x) * k - Q.x * z) * h; Q.y += ((go[1] - L.y) * k - Q.y * z) * h; Q.z += ((go[2] - L.z) * k - Q.z * z) * h; L.addScaledVector(Q, h); const want = mix(0.25, -0.12, S.dome) + clamp(L.y * 5 - S.v[RINGS - 1] * 0.12, -0.8, 0.8); this.hangV += ((want - this.hang) * 60 - this.hangV * 8) * h; this.hang += this.hangV * h; }
      this.was.copy(this.at); this.wasQ.copy(this.q);
    }
    U.uTurn.value.set(this.q.x, this.q.y, this.q.z, this.q.w); U.uLean.value.set(this.lean.x, this.lean.z, this.hang, S.long); U.uWave.value.w = this.lean.y; U.uDomed.value = smooth(0.2, -0.4, this.up);
    for (const A of this.arms) A.follow(dt);
    part(this.arms, { at: this.at, q: this.q, skin: S, floor: this.floorAt }, dt);
    for (const A of this.roots) { A.follow(dt); const X = A.x; for (let n = 1; n < NODES; n++) { const o = n * 3, y = this.floorAt(X[o], X[o + 2]) + rootGirth(n / (NODES - 1)) * 0.3; if (X[o + 1] < y) X[o + 1] = y; } }
    for (const A of [...this.arms, ...this.roots]) {
      const k = A.k, a = k < ARMS ? this.way(k) : Math.atan2(A.x[2] - A.x[5], A.x[0] - A.x[3]), o = k * 3 * W * 4, g = 1 / Math.sqrt(clamp(A.stretch, 0.6, 2.4)); A.thin = g; _b.set(-sin(a), 0, cos(a)); if (k < ARMS) _b.applyQuaternion(this.q); A.frame(_b, dt);
      for (let n = 0; n < NODES; n++) { const p = o + n * 4, q = p + W * 4, r = q + W * 4; for (let c = 0; c < 3; c++) { D[p + c] = A.x[n * 3 + c]; D[r + c] = A.drag[n * 3 + c]; } D[p + 3] = g; for (let c = 0; c < 4; c++) D[q + c] = A.quat[n * 4 + c]; D[r + 3] = A.room[n]; }
      U.uArm.value[k].set(A.fold, A.light, A.hot, A.run); if (k >= ARMS) continue; A.point(NODES - 1, _a); U.uTip.value[k].set(_a.x, _a.y, _a.z, 0); A.point(0, _a); U.uFeet.value[k].set(_a.x, _a.y, _a.z, 0);
    }
    const flat = this.up > 0.9; for (let i = 0; i < RINGS; i++) { const o = (BELL * W + i) * 4; D[o] = S.r[i]; D[o + 1] = S.y[i]; D[o + 2] = cos(S.a[i]); D[o + 3] = sin(S.a[i]); const d = i / (W - 1) * REACH; D[(LOW * W + i) * 4] = flat && d < S.wide ? this.at.y + S.high(d) : -9; }
    this.picture.needsUpdate = true;
  }
  // how fast she is turning, about each of her own directions (rad/s)
  spin(dt) { _q.copy(this.wasQ).invert().multiply(this.q); const k = 2 / dt * (_q.w < 0 ? -1 : 1); return _b.set(_q.x * k, _q.y * k, _q.z * k); }
  dispose() { for (const m of this.holder.children) { m.geometry.dispose(); m.material.dispose(); } this.picture.dispose(); this.holder.removeFromParent(); }
}
