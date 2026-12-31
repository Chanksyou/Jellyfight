// The Rosewades: small wading birds that stand well off by the pools of the Paleshore, part of the view and never of a fight. They harm nobody and nothing harms them.
// How big they are is one number in look.css (`BIG`), and every distance they keep goes by it.
//
// Two or three flocks of four or five, close together in open shallows where the roads see them from a way off with nothing between (`roosts`, `hides`), and what each does goes by the ground it stands on (`ctx.livelyAt`, and `ctx.awakeAt` for how far it goes), so a flock at a living spring
// (`land.springs`) is up, pale and feeding as the night opens. Where the ground still sleeps most of them feed too, dull and dusted with salt, but one in `NAPS` sleeps on: on one leg in the shallows, the head laid
// back in the feathers and salt on their backs; they breathe, sway, change legs. A heavy landing near by makes them look up one after another; one the jelly or
// a bug comes right up to steps away on long careful legs, and goes back to sleep. When the river has reached their pool each wakes in its own time, stretches,
// wades in and feeds as flamingos do, the head upside down and swinging from side to side, where the shrimp are if there are any near (`clouds()` of the shells);
// and what they eat turns them, feather by feather, from the bill and the wings outward, a pale sand colour (nothing that lives here is pink: that is the
// corruption's). Awake, they march together, and when a bug comes close to one the whole flock goes up, that one first, low over the water, round and home (`flush`). Every minute or two, when there is no fight, one flock goes once round far out over
// the brine (`outing`), and now and then one of it comes down on a dead tree for a while (`ctx.perches`); and once all three thirds are awake they fly together round the whole shore, and come down in the pools again.
//
// How one is made: a single shape in parts (birdShape), each part lying the way its own piece of the bird needs: rings round the neck, rings down a leg, every
// feather of a wing rooted on one of its three arm bones. A bird is a row of WIDE x 4 numbers in a small picture (`uFlock`), worked out here each
// frame: where its body is, thirteen points down its neck, its knees, ankles and feet, how far each wing is open. The vertex shader lays the shape along those.
// So every pose is made the same way, and any two run into one another: the neck is five angles along its length, its length never changes (POSE, `neckOf`).
//
// Costs: 5 draws for all of them: the nearest birds, finely made; the others; their likenesses in still water; their shadows; and what falls off them.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { PLAY, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { RIPPLE } from './jungle-water.js';
import { CLEAR } from './mire-wood.js';
import { LIKENESS, LIKENESS_FRAGMENT, LIKENESS_VERTEX } from './shore-mirror.js';
import { SALT } from './shore-salt.js';
import { SKY } from './shore-horizon.js';

const { sin, cos, min, max, abs, hypot, atan2, exp, sqrt, PI } = Math, TAU = PI * 2;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, k) => a + (b - a) * k, wrap = (a) => atan2(sin(a), cos(a)), f = (x) => x.toFixed(5);
// a curve through a table [[at, value], ...]
const through = (T, u) => { let i = 0; while (i < T.length - 2 && u > T[i + 1][0]) i++; const [a, x] = T[i], [b, y] = T[i + 1], k = clamp((u - a) / (b - a)); return x + (y - x) * k; };

export const BIG = LOOK.num('shore-bird-size', 0.45);       // how big they are, against the bird of half a metre that is built below: whatever they keep from one another, from stones and from the bank goes by it
export const PACE = BIG ** 0.75, AIR = sqrt(BIG);          // how fast they walk and fly against that one: a small bird's steps are shorter, and only a little quicker
// --- how one is built (m, for a bird of size 1: 0.45 m from its feet to its crown, its neck up). It faces +z; +x is its left
const LONG = 0.135, FRONT = 0.06;                                 // the body, from its breast to its rump, and how far the breast is before its middle
const STAND = 0.226, SHIN = 0.104, SHANK = 0.107, HIP = 0.0145;    // its middle over its feet; knee (hidden in its feathers) to ankle, ankle to foot; how far out its legs are
const NECK = 0.262, JOINTS = 13, SOCKET = [0.005, 0.036];          // its neck, and where that comes out of the body (up, forward)
const WING = [0.045, 0.052, 0.03], SHUT = [1.3, -1.12, 1.6], OPEN = [0.35, -0.3, 0.12], SHOULDER = [0.012, 0.024, 0.03];   // the wing's three bones, which way each lies shut and open (0: straight out, a quarter turn: back), and its root
const girth = (t) => { const s = max(0, sin(PI * t ** 0.6)) ** 0.8; return [0.0305 * s, 0.035 * s]; }, ridge = (t) => 0.008 * t * t;     // the body `t` of the way back: half as wide, half as high; and how high its middle runs
// a place on the body: `t` of the way back, `a` round it from the top toward its left, `off` over the skin
const skinAt = (t, a, off = 0) => { const [w, h] = girth(clamp(t)); return [(w + off) * sin(a), ridge(t) + (h + off) * cos(a), FRONT - LONG * t]; };

// The shape: position, normal, aPart (which part, and what it needs), aLook (where in its pattern, across and along; when it turns, 0 first to 1 last; its kind + how rich a colour then)
const SOFT = 0, COVERT = 1, FLIGHT = 2, LEG = 3, BILL = 4, EYE = 5;
function birdShape(fine) {
  const at = [], nor = [], part = [], look = [], index = [];
  const sheet = (rows, nv, g) => {
    const from = at.length / 3, w = nv + 1;
    for (const u of rows) for (let j = 0; j <= nv; j++) { const [p, n, q, l] = g(u, j / nv); at.push(...p); nor.push(...n); part.push(...q); look.push(...l); }
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < nv; j++) { const q = from + i * w + j; index.push(q, q + 1, q + w, q + 1, q + w + 1, q + w); }
  };
  // a closed thing: P(u, a) a place on it, a round it. Lit as it curves
  const solid = (rows, sides, P, q, l) => sheet(rows, sides, (u, v) => {
    const a = v * TAU, k = clamp(u, 0.004, 0.99), A = P(k, a), B = P(k + 0.004, a), C = P(k, a + 0.004), O = P(k, a + PI), d = (X) => X.map((x, i) => x - A[i]), b = d(B), c = d(C), o = d(O);
    let n = [b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0]]; const s = (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] > 0 ? -1 : 1) / (hypot(...n) || 1); n = n.map((x) => x * s);
    return [P(u, a), n, q(u, v), l(u, v)];
  });

  // (what is nearest whoever looks at it comes first: in its likeness the first drawn is what is seen)
  for (const side of [0, 1]) {
    // a wing: every feather by its own root, `on` 0..3 along the three bones, and which way it points open and shut. position: along it, across it, how high it lies over
    // the ones beneath, open; normal: (on, the shaft's bow, how it is lit across); aPart: which side, open, shut, how high it lies, shut
    const feather = (on, open, shut, long, wide, high, low, look, rows, bow = 0) => sheet(rows, fine ? 2 : 1, (u, v) => { const w = v * 2 - 1, r = mix(0.55, 1, smooth(0, 0.4, u)) * (u > 0.97 ? 0.3 : u > 0.8 ? 0.86 : 1); return [[long * u, w * wide * r + bow * long * u * u, high - (w * w) * 0.0009], [on, u, w * 0.35], [6 + side, open, shut, low - (w * w) * 0.0006], [w, u, ...look]]; });
    const quill = fine ? [0, 0.35, 0.72, 0.9, 1] : [0, 0.75, 1], short = fine ? [0, 0.6, 1] : [0, 1];
    for (let i = 0; i < 9; i++) { const k = i / 8; feather(2 + k, mix(1.3, 0.06, k ** 0.9), 1.56 + 0.03 * k, 0.072 + 0.028 * sin(PI * (0.18 + 0.62 * k)), 0.0068, -0.0003 * i, 0.0009 + 0.00012 * i, [0.5, FLIGHT], quill, 0.07); }        // on its hand: the black ones
    for (let i = 0; i < 10; i++) { const k = i / 9; feather(2 - k, mix(1.36, 1.72, k), mix(1.5, 1.66, k), 0.057 + 0.004 * sin(i * 4), 0.0074, 0.0003 * i, 0.002 + 0.00015 * i, [0.5, FLIGHT], quill, 0.03); }                                          // on its forearm: black too
    for (let i = 0; i < 4; i++) feather(0.95 - 0.2 * i, 1.8 + 0.06 * i, 1.56 + 0.05 * i, 0.066 - 0.004 * i, 0.0092, 0.0036, 0.0042 + 0.0004 * i, [0.24 + 0.03 * i, COVERT + 0.55], quill, 0.04);                                                       // long soft ones by the body, that lie over the black ones when it is shut
    for (let i = 0; i < 14; i++) { const k = i / 13; feather(mix(2.95, 0.7, k), mix(0.45, 1.7, k ** 0.7), mix(1.58, 1.6, k), 0.031 + 0.004 * sin(i * 3), 0.0082, 0.0014, 0.0034 + 0.0001 * i, [0.12, COVERT + 0.72], short); }
    for (let i = 0; i < 12; i++) { const k = i / 11; feather(mix(2.8, 0.6, k), mix(0.6, 1.66, k ** 0.7), mix(1.55, 1.58, k), 0.021, 0.0086, 0.0026, 0.0045 + 0.0001 * i, [0.05, COVERT + 0.82], short); }
    // its leading edge, rounded over with small feathers
    const along = Array.from({ length: fine ? 15 : 7 }, (_, i) => i / (fine ? 14 : 6) * 2.9);
    sheet(along, fine ? 4 : 2, (s, v) => [[mix(-0.0065, 0.0125, v), 0, 0.0036 * sin(PI * min(1, 0.12 + v * 0.62)) + 0.0006], [s, 0, 0], [6 + side, mix(1.6, 0.7, smooth(1.6, 2.9, s)), 1.56, mix(0.0052, 0.003, smooth(1.7, 2.3, s))], [s * 5, v * 3, 0.0, SOFT + 0.95 - 0.15 * v]]);
  }
  for (const side of [0, 1]) {
    // a leg: thigh feathers, then bare from above the ankle, a knob there, down to the foot. (The joint everyone takes for its knee is its ankle, so it bends backward)
    const R = [[0, 0.0125], [0.15, 0.0108], [0.3, 0.0068], [0.45, 0.0032], [0.6, 0.0024], [0.85, 0.0022], [0.94, 0.0028], [1, 0.0034], [1.06, 0.0028], [1.15, 0.0021], [1.5, 0.0019], [1.88, 0.0021], [2, 0.0026]];
    const tube = (rows, sides, l) => sheet(rows, sides, (s, v) => { const a = v * TAU; return [[cos(a), sin(a), 0], [cos(a), sin(a), 0], [4, s, side, through(R, s)], l(s, v)]; });
    tube(fine ? [0, 0.12, 0.24, 0.36, 0.48] : [0, 0.45], fine ? 8 : 5, (s, v) => [v * 7, s * 14, 0.7, SOFT + 0.25]);
    tube(fine ? [0.4, 0.7, 0.88, 0.95, 1, 1.05, 1.12, 1.4, 1.75, 2] : [0.4, 0.95, 1.05, 2], fine ? 6 : 3, (s, v) => [v, s * 12, 0.45, LEG]);
    sheet(fine ? [0, 0.4, 0.8, 1] : [0, 1], fine ? 8 : 4, (u, v) => { const a = (v - 0.5) * 1.35, toe = cos(v * TAU) ** 2, l = u * 0.028 * mix(0.68, v === 0.5 ? 1.08 : 1, toe); return [[sin(a) * l, 0.0022 * (1 - u) + 0.0006 * toe, cos(a) * l - 0.002], [0, 1, 0.2], [5, 0, side, 0], [toe, 6 + u * 4, 0.45, LEG]]; });
  }

  // the neck: rings laid along its joints
  const THICK = [[0, 0.021], [0.09, 0.0185], [0.2, 0.0132], [0.33, 0.0095], [0.5, 0.0079], [0.75, 0.0073], [1, 0.0071]];
  sheet(Array.from({ length: fine ? 26 : 13 }, (_, i) => (i / (fine ? 25 : 12)) ** 1.05), fine ? 10 : 6, (u, v) => { const a = v * TAU, r = through(THICK, u); return [[cos(a) * r, sin(a) * r, 0], [cos(a), sin(a), (r - through(THICK, min(1, u + 0.02))) / (0.02 * NECK)], [1, u * (JOINTS - 1), 0, 1], [v * 9, 100 + u * 40, 0.55 - 0.3 * u, SOFT + 0.22 + 0.25 * u]]; });

  // the head: a round skull run down to the root of the bill; the bill bent down halfway, the upper half thin and the lower deep; and the eyes
  const SKULL = [[0, 0], [0.06, 0.0042], [0.18, 0.0072], [0.36, 0.0089], [0.52, 0.0087], [0.7, 0.0074], [0.86, 0.006], [1, 0.0049]];
  solid(fine ? [0, 0.06, 0.18, 0.36, 0.52, 0.7, 0.86, 1] : [0, 0.18, 0.5, 1], fine ? 12 : 6, (u, a) => { const r = through(SKULL, u); return [r * 0.92 * sin(a), 0.0012 + 0.0014 * sin(PI * u) + r * 1.05 * cos(a), mix(-0.0095, 0.0185, u)]; }, () => [2, 0, 0, 1], (u, v) => [v * 9, 140 + u * 6, 0.2, SOFT + 0.45]);
  const line = [[-0.0006, 0.0165]]; for (let i = 0; i < 40; i++) { const a = -0.14 - 0.98 * smooth(0.28, 0.62, i / 40), [y, z] = line[i]; line.push([y + sin(a) * 0.0009, z + cos(a) * 0.0009]); }
  const half = (W, H, down) => solid(fine ? [0, 0.14, 0.28, 0.4, 0.5, 0.6, 0.72, 0.86, 1] : [0, 0.45, 1], fine ? 8 : 4, (u, a) => { const i = min(39, (u * 40) | 0), k = u * 40 - i, y = mix(line[i][0], line[i + 1][0], k), z = mix(line[i][1], line[i + 1][1], k), d = atan2(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]), h = through(H, u) * cos(a) - down * (1 - u); return [through(W, u) * sin(a), y + cos(d) * h, z - sin(d) * h]; }, () => [down ? 3 : 2, 0, 0, down ? 0.8 : 1], (u, v) => [v, u, 0, BILL]);
  half([[0, 0.0047], [0.35, 0.0042], [0.6, 0.0032], [0.85, 0.0019], [1, 0.0004]], [[0, 0.004], [0.35, 0.003], [0.6, 0.0021], [0.85, 0.0013], [1, 0.0004]], 0);
  half([[0, 0.0043], [0.35, 0.004], [0.6, 0.003], [0.85, 0.0016], [1, 0.0003]], [[0, 0.0028], [0.3, 0.004], [0.55, 0.0036], [0.85, 0.0017], [1, 0.0003]], 0.0032);
  for (const side of [-1, 1]) solid(fine ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1], fine ? 8 : 4, (u, a) => { const r = 0.0023, s = sin(PI * u); return [side * (0.0066 + r * 0.62 * s * sin(a)), 0.0042 - r * cos(PI * u), 0.0078 + r * s * cos(a)]; }, () => [2, 0, 0, 1], (u, v) => [cos(v * TAU) * sin(PI * u), -cos(PI * u), 0, EYE]);

  // the body, a teardrop
  solid(fine ? [0, 0.012, 0.04, 0.09, 0.16, 0.25, 0.36, 0.48, 0.6, 0.72, 0.83, 0.92, 1] : [0, 0.05, 0.16, 0.35, 0.6, 0.83, 1], fine ? 16 : 9, (t, a) => skinAt(t, a), (t, v) => [0, 0, 0, mix(0.5, 1, smooth(-1, 0.3, cos(v * TAU)))], (t, v) => [v * 16, t * 15, 0.42 + 0.3 * t + 0.16 * (1 - cos(v * TAU)) / 2, SOFT + 0.2]);
  // loose feathers over the roots of the wings, that a gust gets under; and the tail
  const plume = (t0, a0, lean, long, wide, rise, turns, rich) => sheet(fine ? [0, 0.4, 0.8, 1] : [0, 1], fine ? 2 : 1, (u, v) => { const a = a0 + lean * u + (v * 2 - 1) * wide * (u > 0.95 ? 0.25 : 1 - 0.25 * u) / 0.034, off = 0.0015 + rise * smooth(0, 0.35, u); return [skinAt(t0 + u * long / LONG, a, off), [sin(a), cos(a), 0.12], [0, u * u, a0 * 7 + t0 * 31, mix(0.55, 1, u)], [v * 2 - 1, u, turns, COVERT + rich]]; });
  for (const [t0, long, n, rise] of [[0.13, 0.036, 4, 0.0076], [0.25, 0.042, 5, 0.0086], [0.38, 0.046, 4, 0.0092]]) for (let i = 0; i < n; i++) plume(t0 + 0.03 * sin(i * 5), (i - (n - 1) / 2) * 0.42, (i - (n - 1) / 2) * 0.06, long * (0.92 + 0.16 * sin(i * 3 + t0 * 40) ** 2), 0.0085, rise, 0.3 + 0.2 * t0, 0.35);
  for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.13, own = abs(i - 3); sheet(fine ? [0, 0.5, 0.85, 1] : [0, 1], 1, (u, v) => { const l = 0.05 * u - 0.0026 * own * u, w = (v * 2 - 1) * 0.0062 * (u > 0.95 ? 0.35 : 1), y = 0.0105 - 0.0006 * own - 0.1 * l; return [[sin(a) * l + cos(a) * w, y, -0.058 - cos(a) * l + sin(a) * w], [sin(a) * 0.3 + (v - 0.5) * 0.3, 0.95, 0], [0, 0, 0, mix(0.4, 0.95, u)], [v * 2 - 1, u, 0.75, COVERT + 0.3]]; }); }
  const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', F(at, 3)); g.setAttribute('normal', F(nor, 3)); g.setAttribute('aPart', F(part, 4)); g.setAttribute('aLook', F(look, 4)); g.setIndex(index);
  return g;
}

// A bird's row in `uFlock`, four numbers to a place: 0 where it stands and how big it is · 1 turned, body tipped up, rolled, its own number · 2 the middle of its body, and how far it has
// breathed in · 3 how far it has turned, salt on it, eye open, bill open · 4 its head: tipped up, aside, over; how high the water lies · 5, 6 a wing: open, raised, bent up along its length,
// twisted · 7..19 the neck's joints, and which way aside each looks · 20..22, 23..25 a leg: knee, ankle, foot; and the foot's turn, how far it is shut, how far it droops · 26 ruffled
const WIDE = 27, MOST = 13;
const FLOCK = /* glsl */`
attribute float aRow; uniform highp sampler2D uFlock;
vec4 at_(int i) { return texelFetch(uFlock, ivec2(i, int(aRow + 0.5)), 0); }
void spin(inout vec2 a, float r) { float s = sin(r), c = cos(r); a = vec2(a.x * c - a.y * s, a.x * s + a.y * c); }
`;
const VERTEX = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
${FLOCK}
attribute vec4 aPart, aLook;
varying vec3 vAt, vN, vBelow; varying vec4 vLook, vHow; varying vec2 vMist;
#ifdef GLASS
${RIPPLE}
${LIKENESS_VERTEX}
varying float vOver;
#endif
vec2 way(float a) { return vec2(cos(a), sin(a)); }
vec2 girth(float t) { return vec2(0.0305, 0.035) * pow(max(0.0, sin(3.14159 * pow(t, 0.6))), 0.8); }
// a place on a wing (q: out from its root, and back) on the body, its left one: shut it lies round the flank, open it stands out along a curve
vec3 wingAt(vec2 q, float high, float low, vec4 W) {
  float g = W.y + W.z * q.x * 0.5, tip = W.y + W.z * q.x;
  vec3 open_ = vec3(${SHOULDER.map(f)}) + vec3(q.x * cos(g), q.x * sin(g) - q.y * W.w * min(1.0, q.x * 8.0), -q.y) + high * vec3(-sin(tip), cos(tip), 0.0);
  float t = max(0.02, (${f(FRONT - SHOULDER[2])} + q.y) / ${f(LONG)}), a = 0.34 + q.x * 29.0; vec2 w = max(girth(min(t, 1.0)), vec2(0.0055, 0.0075)) + low;
  vec3 shut = vec3(w.x * sin(a), 0.008 * min(t * t, 1.2) + w.y * cos(a) - 0.012 * max(0.0, t - 0.95), ${f(FRONT)} - ${f(LONG)} * t);
  return mix(shut, open_, smoothstep(0.0, 0.6, W.x));
}
void main() {
  vec4 root = at_(0), turned = at_(1), body = at_(2), how = at_(3), more = at_(26); vec3 p = position, n = normal; float part = aPart.x, occ = aPart.w;
  if (part < 0.5) {                            // on the body. A breath fills it; a gust, or a shake, gets under its loose feathers
    float gust = wind(root.xz), lift = aPart.y * (0.0045 * gust * (0.6 + 0.4 * sin(uT * (3.0 + aPart.z * 0.1) + aPart.z * 5.0)) * step(0.45, fract(aPart.z * 3.7)) + 0.006 * more.x);
    p *= 1.0 + 0.022 * body.w * vec3(1.0, 0.8, 0.0); p += n * (lift + 0.0022 * more.x * (1.0 - aPart.y));
    n = normalize(n); spin(p.zy, turned.y); spin(n.zy, turned.y); p += body.xyz;
  } else if (part < 1.5) {                     // round the neck
    float s = clamp(aPart.y, 0.0, ${f(JOINTS - 1.001)}); int i = int(s); float k = s - float(i);
    vec4 b = at_(7 + i), c = at_(8 + i), a = i > 0 ? at_(6 + i) : b * 2.0 - c, d = i < ${JOINTS - 2} ? at_(9 + i) : c * 2.0 - b;
    vec3 mid = 0.5 * (2.0 * b.xyz + (c.xyz - a.xyz) * k + (2.0 * a.xyz - 5.0 * b.xyz + 4.0 * c.xyz - d.xyz) * k * k + (3.0 * b.xyz - a.xyz - 3.0 * c.xyz + d.xyz) * k * k * k), T = normalize(mix(c.xyz - a.xyz, d.xyz - b.xyz, k));
    float side = mix(b.w, c.w, k); vec3 X = vec3(cos(side), 0.0, -sin(side)); X = normalize(X - T * dot(X, T)); vec3 U = cross(T, X);
    float puff = 1.0 + 0.16 * more.x; p = mid + (X * p.x + U * p.y) * puff; n = normalize(X * n.x + U * n.y + T * n.z);
    occ = mix(1.0, 0.72, max(0.0, -n.y));
  } else if (part < 3.5) {                     // the head, and the half of the bill that opens
    vec4 h = at_(4), c = at_(${6 + JOINTS});
    if (part > 2.5) { p.yz -= vec2(-0.001, 0.0145); spin(p.zy, -how.w); spin(n.zy, -how.w); p.yz += vec2(-0.001, 0.0145); }
    vec3 F = vec3(sin(h.y) * cos(h.x), sin(h.x), cos(h.y) * cos(h.x)), X = vec3(cos(h.y), 0.0, -sin(h.y)), U = cross(F, X);
    spin(p.xy, h.z); spin(n.xy, h.z); p = c.xyz + X * p.x + U * p.y + F * p.z; n = normalize(X * n.x + U * n.y + F * n.z);
  } else if (part < 5.5) {
    int o = aPart.z > 0.5 ? 23 : 20; vec4 K = at_(o), A = at_(o + 1), F = at_(o + 2);
    if (part < 4.5) {                          // a leg
      float s = aPart.y; vec3 d1 = normalize(A.xyz - K.xyz), d2 = normalize(F.xyz - A.xyz), T = normalize(mix(d1, d2, smoothstep(0.93, 1.07, s))), X = normalize(vec3(1.0, 0.0, 0.0) - T * T.x), U = cross(T, X);
      float r = aPart.w + (s > 0.4 ? 0.0006 * distance(root.xyz, cameraPosition) / root.w : 0.0);       // (far off it is drawn a little stouter, or it would come and go)
      p = (s < 1.0 ? mix(K.xyz, A.xyz, s) : mix(A.xyz, F.xyz, s - 1.0)) + (X * p.x + U * p.y) * r; n = X * n.x + U * n.y; occ = mix(0.55, 1.0, smoothstep(0.0, 0.7, s));
    } else {                                   // a foot: its toes come together as it is lifted, and it hangs
      p.x *= mix(1.0, 0.16, A.w); p.y += 0.004 * A.w * (1.0 - abs(aLook.x)); spin(p.zy, -F.w); spin(n.zy, -F.w); spin(p.zx, K.w); spin(n.zx, K.w); p += F.xyz;
    }
  } else {                                     // a feather of a wing
    vec4 W = at_(part > 6.5 ? 6 : 5); float on = normal.x, side = part > 6.5 ? -1.0 : 1.0, k = smoothstep(0.0, 1.0, W.x); vec3 r = mix(vec3(${SHUT.map(f)}), vec3(${OPEN.map(f)}), k);
    vec2 d = way(mix(aPart.z, aPart.y, k)), q = min(on, 1.0) * ${f(WING[0])} * way(r.x) + clamp(on - 1.0, 0.0, 1.0) * ${f(WING[1])} * way(r.y) + clamp(on - 2.0, 0.0, 1.0) * ${f(WING[2])} * way(r.z);
    q += d * position.x + vec2(-d.y, d.x) * position.y;
    vec3 a = wingAt(q, position.z, aPart.w, W), b = wingAt(q + vec2(0.004, 0.0), position.z, aPart.w, W) - a, c = wingAt(q + vec2(0.0, 0.004), position.z, aPart.w, W) - a;
    p = a; n = normalize(cross(b, c)); n = normalize(n + normal.z * normalize(c * d.x - b * d.y)); p.x *= side; n.x *= side;
    p += n * 0.004 * more.x * normal.y * (1.0 - k); spin(p.zy, turned.y); spin(n.zy, turned.y); p += body.xyz;
    occ = mix(0.6, 1.0, normal.y) * mix(mix(0.62, 1.0, smoothstep(-0.03, 0.012, p.y - body.y)), 1.0, k);
  }
  if (part < 3.5 || part > 5.5) { p.xy -= body.xy; spin(p.xy, turned.z); spin(n.xy, turned.z); p.xy += body.xy; }
  spin(p.zx, turned.x); spin(n.zx, turned.x);
  vec3 at = root.xyz + p * root.w; vec4 ground = texture2D(uGlowMap, onMap(at.xz));
  vAt = at; vN = n; vLook = aLook; vHow = vec4(how.x * 1.36 - 0.08 - aLook.z, how.y, how.z, occ); vMist = vec2(mistAt(at, max(0.0, p.y * root.w), ground.a), turned.w); vBelow = ground.rgb * 1.6 * uEmit * exp(-max(0.0, p.y * root.w) * 7.0);
  vec4 mvPosition = viewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #ifdef GLASS
    float level = at_(4).w; vOver = at.y - level; if (part > 5.5 && at_(part > 6.5 ? 6 : 5).x < 0.3) { vec2 out_ = vec2(cos(turned.x), -sin(turned.x)) * (part > 6.5 ? -1.0 : 1.0); if (dot(out_, normalize(cameraPosition.xz - at.xz)) < -0.15) { gl_Position = vec4(0.0, 0.0, 9.0, 1.0); return; } }     // (a shut wing on its other side is not seen)
    // (a ring going by bends it; and each part lies a hair lower than the one drawn before, so that what is first drawn hides the rest)
    float over = 0.005 - float(gl_VertexID) * 2e-6; likeness(at, level, over); vec3 wave = rippleAt(vGlass.xz); likeness(at + vec3(wave.x, 0.0, wave.y) * min(0.05, vOver * 0.35), level, over);
  #endif
}`;
const FRAGMENT = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${SKY}
uniform vec3 uAsh, uDown, uPale, uRich, uInk, uShank, uIris, uDust;
varying vec3 vAt, vN, vBelow; varying vec4 vLook, vHow; varying vec2 vMist;
#ifdef GLASS
${LIKENESS_FRAGMENT}
varying float vOver;
#endif
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// small round feathers in rows, each over the one behind it: how far down its own feather a spot is, 0..1, and that feather's number
vec2 tips(vec2 p) {
  for (float i = -1.0; i < 1.0; i++) { float row = floor(p.y) + i, x = p.x - 0.5 * mod(row, 2.0), c = floor(x) + 0.5; vec2 q = vec2((x - c) / 0.66, (p.y - row) / 1.62); float d = dot(q, q); if (d < 1.0 && q.y > 0.0) return vec2(sqrt(d), dice(vec2(mod(c, 16.0), row))); }
  return vec2(0.3, 0.5);
}
void main() {
  #include <logdepthbuf_fragment>
  #ifdef GLASS
    float seen = mirrored(); if (seen < 0.02 || vOver < 0.0) discard;
  #else
    ${CLEAR}
  #endif
  vec3 eye = cameraPosition - vAt, n = normalize(vN); float far = length(eye), kind = floor(vLook.w + 0.01), rich = vLook.w - kind; eye /= far;
  float faces = dot(n, eye);
  #ifdef GLASS
    if (kind < 0.5 || kind > 2.5) { vec3 up = vec3(eye.x, -eye.y, eye.z); if (dot(n, up) < -0.15) discard; }       // (only the side that is seen, or it would show through itself)
  #endif
  if (faces < 0.0 && kind > 0.5 && kind < 2.5) { n = -n; faces = -faces; }
  vec4 grit = texture2D(uNoise, vLook.xy * 0.11 + vMist.y * 7.0); float px = fwidth(vLook.y), fine, own, turn, thin = 0.0, sheen = 0.12; vec3 col, warm;
  if (kind < 0.5) {                            // plumage: small scales of feathers, softer the further off
    vec2 q = tips(vLook.xy + (grit.gb - 0.5) * 0.7); fine = smoothstep(0.7, 0.2, px) * step(vLook.y, 60.0); own = mix(0.5, q.y, fine);     // (its neck and head are as smooth as fur)
    turn = smoothstep(0.0, 0.2, vHow.x + 0.2 * (own - 0.5) + 0.12 * (grit.r - 0.5));
    float edge = smoothstep(0.55, 0.95, q.x) * fine, root = smoothstep(0.5, 0.1, q.x) * fine;
    float lies = texture2D(uNoise, vLook.xy * vec2(0.23, 0.045) + vMist.y).g - 0.5;                       // (strands of down, lying back)
    col = mix(uAsh, uDown, 0.3 + 0.13 * edge + 0.2 * (own - 0.5) + 0.7 * lies); warm = mix(uPale, uRich, clamp(rich * turn + 0.2 * (own - 0.5) - 0.12 * edge + 0.9 * lies, 0.0, 1.0)); col = mix(col, warm, turn) * (1.0 - 0.2 * root) * (1.0 + 0.5 * lies);
    thin = 0.25;
  } else if (kind < 1.5) {                     // a feather by itself: a shaft, barbs running out from it, a pale hem
    float u = vLook.y, x = abs(vLook.x), fine_ = smoothstep(0.12, 0.03, px); own = fract(vLook.w * 7.0 + vLook.z * 13.0);
    turn = smoothstep(0.0, 0.2, vHow.x + 0.16 * (grit.r - 0.5)); float hem = max(smoothstep(0.62, 0.98, x), smoothstep(0.8, 1.0, u)), barb = sin((u * 1.0 - x * 0.22) * 90.0) * 0.5 * smoothstep(0.02, 0.006, px), shaft = smoothstep(0.1, 0.03, x) * fine_;
    col = mix(uAsh, uDown, 0.22 + 0.4 * hem * fine_ + 0.2 * (grit.g - 0.5) + 0.12 * barb); warm = mix(uPale, uRich, clamp(rich * turn - 0.3 * hem * fine_ + 0.2 * (grit.g - 0.5) + 0.1 * barb, 0.0, 1.0)); col = mix(col, warm, turn) * (0.7 + 0.3 * smoothstep(0.0, 0.55, u)) * (1.0 - 0.18 * shaft);
    thin = 0.55;
  } else if (kind < 2.5) {                     // a flight feather
    float x = abs(vLook.x), u = vLook.y, near_ = smoothstep(0.02, 0.006, px); turn = smoothstep(0.0, 0.3, vHow.x); col = mix(mix(uAsh * 0.42, uInk, 0.3 + 0.6 * turn), uDown * 0.6, 0.22 * smoothstep(0.75, 1.0, x) + 0.1 * smoothstep(0.12, 0.0, x)) * (0.9 + 0.16 * sin((u - x * 0.2) * 110.0) * near_); col = mix(mix(uAsh, uRich * 0.8, turn), col, smoothstep(0.03, 0.2, u)); thin = 0.35; sheen = 0.35;
  } else if (kind < 3.5) {                     // legs and feet: rings of scales, darker at the joint
    turn = smoothstep(-0.1, 0.4, vHow.x); float ring = smoothstep(0.3, 0.05, abs(fract(vLook.y * 2.0) - 0.5)) * smoothstep(0.5, 0.15, px * 2.0); col = mix(uShank, mix(uPale, uRich, 0.9) * 0.9, turn * 0.85) * (0.96 + 0.08 * ring + 0.25 * (grit.g - 0.5)) * (1.0 - 0.3 * smoothstep(0.9, 0.0, abs(vLook.y - 12.0))); sheen = 0.5;
  } else if (kind < 4.5) {                     // the bill: pale, and black from where it bends
    float u = vLook.y + 0.06 * (grit.g - 0.5); turn = smoothstep(0.0, 0.2, vHow.x); col = mix(mix(uDown * 0.8, mix(uPale, uRich, 0.45), turn), uInk, smoothstep(0.5, 0.6, u)); sheen = 0.9;
  } else {                                     // an eye, its lid coming down over it
    float open_ = vHow.z, r = length(vLook.xy); col = mix(mix(uIris, uInk, smoothstep(0.5, 0.4, r)), uInk, smoothstep(0.86, 0.98, r)); turn = smoothstep(0.0, 0.2, vHow.x); sheen = 2.5;
    if (vLook.y > mix(-1.05, 0.98, open_)) { col = mix(uDown * 0.75, uPale, turn); sheen = 0.1; }
  }
  // salt has settled on what faces up
  float dust = vHow.y * smoothstep(0.35, 0.9, vN.y) * smoothstep(0.34, 0.6, grit.g * 0.5 + 0.5 * texture2D(uNoise, vLook.xy * 0.6).b + 0.16 * (vN.y - 0.5)); if (kind < 2.5) col = mix(col, uDust, dust * 0.75);
  // the light: soft on feathers, and through the edges of them when the moon is behind
  vec3 to = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d2 = dot(to, to), m = dot(n, uMoonDir), jn = dot(n, to) * inversesqrt(d2 + 1e-6), rim = 1.0 - max(0.0, faces); rim *= rim * rim;
  vec3 jelly = uJellyColor * uJellyLight * 1.6 / (d2 + uJellySoft.x);
  vec3 L = (mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * 1.15 + vBelow * max(0.0, 0.4 - n.y)) * vHow.w + uMoon * max(0.0, (m + 0.35) / 1.35) * mix(0.6, 1.0, vHow.w) + jelly * (0.3 + 0.7 * max(0.0, jn));
  float back = max(0.0, dot(-eye, uMoonDir));
  col = col * L + (col * 0.7 + 0.06) * uMoon * (thin * max(0.0, -m) * 0.7 + rim * (0.25 + 1.3 * back * back) * (kind < 2.5 ? 1.0 : 0.3)) + rim * jelly * 0.12;
  col += (uMoon * pow(max(0.0, dot(n, normalize(eye + uMoonDir))), 28.0) + jelly * pow(max(0.0, dot(n, normalize(eye + to * inversesqrt(d2 + 1e-6)))), 28.0) * 0.6) * sheen * 0.35;
  col = mix(col, mistLit(vBelow), vMist.x);
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
  #ifdef GLASS
    gl_FragColor.a = seen;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Its shadow, long and soft on the salt: every spot of a strip of ground asks the way to the moon how near that goes by the bird's own bones
const SHADE_VERTEX = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
${FLOCK}
uniform highp sampler2D uLand; varying vec3 vAt; varying float vRow; varying vec4 vRoot; varying vec2 vTurn;
void main() {
  vRoot = at_(0); vRow = aRow; vec2 d = -normalize(uMoonDir.xz), p = vRoot.xz + d * (position.x * ${f(0.52 * 2.38)} - 0.09) * vRoot.w + vec2(-d.y, d.x) * position.z * 0.12 * vRoot.w, m = onMap(p); float a = at_(1).x; vTurn = vec2(cos(a), sin(a));
  vAt = vec3(p.x, max(texture2D(uLand, m).r, at_(4).w * step(position.x, 0.12) - 9.0 * step(0.12, position.x)), p.y); vec3 to = normalize(cameraPosition - vAt);
  vec4 mvPosition = viewMatrix * vec4(vAt + to * 0.012, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const SHADE_FRAGMENT = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${SALT}
uniform highp sampler2D uFlock; varying vec3 vAt; varying float vRow; varying vec4 vRoot; varying vec2 vTurn;
vec3 bone(int i) { return texelFetch(uFlock, ivec2(i, int(vRow + 0.5)), 0).xyz; }
vec3 P, L, E1, E2;
// how dark one of its bones makes it here: a and b its ends, r how thick it is there
float dark(vec3 a, vec3 b, vec2 r) {
  a -= P; b -= P; vec2 s = vec2(dot(a, E1), dot(a, E2)), t = vec2(dot(b, E1), dot(b, E2)) - s; float k = clamp(-dot(s, t) / (dot(t, t) + 1e-9), 0.0, 1.0), up = max(0.0, mix(dot(a, L), dot(b, L), k)), w = mix(r.x, r.y, k), soft = 0.0015 + 0.03 * up;
  return smoothstep(w + soft, w - soft, length(s + t * k)) * min(1.0, 2.2 * w / soft);
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 q = (vAt - vRoot.xyz) / vRoot.w; P = vec3(q.x * vTurn.x - q.z * vTurn.y, q.y, q.x * vTurn.y + q.z * vTurn.x); L = vec3(uMoonDir.x * vTurn.x - uMoonDir.z * vTurn.y, uMoonDir.y, uMoonDir.x * vTurn.y + uMoonDir.z * vTurn.x);
  E1 = normalize(vec3(L.z, 0.0, -L.x)); E2 = cross(L, E1);
  vec3 body = bone(2); float tip = texelFetch(uFlock, ivec2(1, int(vRow + 0.5)), 0).y; vec3 along = vec3(0.0, sin(tip), cos(tip));
  float a = max(dark(body + along * 0.026, body - along * 0.012, vec2(0.024, 0.029)), dark(body - along * 0.012, body - along * 0.085, vec2(0.029, 0.006)));
  vec3 last = bone(7); for (int i = 2; i <= 12; i += 2) { vec3 next = bone(7 + i); float r = i < 4 ? 0.013 : 0.008; a = max(a, dark(last, next, vec2(r, 0.008))); last = next; }
  vec4 h = texelFetch(uFlock, ivec2(4, int(vRow + 0.5)), 0); a = max(a, dark(last, last + vec3(sin(h.y) * cos(h.x), sin(h.x), cos(h.y) * cos(h.x)) * 0.034, vec2(0.0085, 0.003)));
  for (int i = 20; i < 24; i += 3) { vec3 k = bone(i), n = bone(i + 1), t = bone(i + 2); a = max(a, max(dark(k, n, vec2(0.007, 0.0026)), dark(n, t, vec2(0.0026, 0.0026)))); }
  a = max(a, 0.5 * exp(-dot(P.xz, P.xz) * 420.0));                                   // (and the dark right under it)
  float over = max(0.0, vRoot.y - vAt.y);
  a *= 0.55 * (1.0 - 0.75 * glassAt(vAt.xz)) * smoothstep(0.3, 0.05, over) * (1.0 - hazeAt(distance(cameraPosition, vAt))); if (a < 0.004) discard;
  gl_FragColor = vec4(0.012, 0.016, 0.03, a);
}`;

// What falls off them: grains of salt, drops, now and then a feather
const LOOSE = 72;
const LOOSE_VERTEX = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aAt; attribute vec3 aHow; uniform float uScale; varying vec3 vHow; varying vec3 vLit;     // where, how big; what it is (0 salt, 1 water, 2 a feather), how it lies, how much of it is left
void main() {
  vHow = aHow; vec4 mvPosition = viewMatrix * vec4(aAt.xyz, 1.0); vec3 to = uJ + vec3(0.0, 0.05, 0.0) - aAt.xyz;
  vLit = uSky * uNight + uMoon * 0.6 + uJellyColor * uJellyLight / (dot(to, to) + uJellySoft.x); vHow.z *= 1.0 - hazeAt(-mvPosition.z);
  gl_Position = projectionMatrix * mvPosition; gl_PointSize = aAt.w > 0.0 ? max(1.5, aAt.w * uScale / -mvPosition.z) : 0.0;
  #include <logdepthbuf_vertex>
}`;
const LOOSE_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uDust, uDown; varying vec3 vHow, vLit;
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = gl_PointCoord * 2.0 - 1.0; float a; vec3 c = uDust;
  if (vHow.x < 1.5) { a = smoothstep(1.0, 0.4, length(q)); if (vHow.x > 0.5) { c = uDust * 0.7; a *= 0.75; } }
  else { float s = sin(vHow.y), k = cos(vHow.y); q = vec2(k * q.x - s * q.y, s * q.x + k * q.y); q.y += 0.25 * (q.x * q.x - 0.4); float w = 0.32 * sqrt(max(0.0, 1.0 - q.x * q.x)) * smoothstep(-1.0, -0.4, q.x); a = smoothstep(w + 0.05, w - 0.05, abs(q.y)); c = uDown * (0.8 + 0.4 * smoothstep(0.05, 0.0, abs(q.y))); }
  if (a * vHow.z < 0.02) discard;
  gl_FragColor = vec4(c * vLit, a * vHow.z);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// --- how it holds itself --------------------------------------------------------------
const deg = (...v) => v.map((x) => x * PI / 180);
// neck: which way it runs at its root, a quarter, half and three quarters along it and at the head (0 ahead, 90 straight up, 180 back); side: how far each of
// those is turned aside; head: how far its brow is tipped up, turned aside, and over
const POSE = {
  asleep: { neck: deg(-20, 54, 157, 199, 211), side: deg(0, 9, 22, 8, -14), head: deg(-26, 154, 0) },
  up: { neck: deg(38, 96, 112, 100, 58), side: deg(0, 0, 0, 0, 0), head: deg(-6, 0, 0) },
  easy: { neck: deg(8, 78, 146, 116, 34), side: deg(0, 0, 0, 0, 0), head: deg(-12, 0, 0) },
  deep: { neck: deg(-24, -72, -92, -98, -112), side: deg(0, 0, 0, 0, 0), head: deg(-122, 0, 0) },        // its bill in the water: as far down as it goes,
  shallow: { neck: deg(38, 5, -81, -134, -116), side: deg(0, 0, 0, 0, 0), head: deg(-122, 0, 0) },    // and with its neck bent up on itself
  tall: { neck: deg(66, 88, 93, 92, 74), side: deg(0, 0, 0, 0, 0), head: deg(4, 0, 0) },
  preen: { neck: deg(54, 84, 162, 239, 265), side: deg(-6, -20, -26, -33, -38), head: deg(-37, -140, 0) },
  fly: { neck: deg(8, 3, -2, -5, -4), side: deg(0, 0, 0, 0, 0), head: deg(-5, 0, 0) },
};
// what of it moves by itself, each toward what is asked of it (`to`), as a weight on a spring does: [name, how quick (1/s)]
const MOVES = [...[5.2, 5, 4.7, 4.4, 4.1].map((q, i) => ['neck' + i, q]), ...[5, 5, 5, 5, 5].map((q, i) => ['side' + i, q]), ['headUp', 6], ['headAside', 6], ['headOver', 5], ['bill', 16], ['lid', 9], ['high', 4], ['tip', 4], ['roll', 4], ['aside', 3], ['lift0', 4.2], ['lift1', 4.2], ['open0', 5], ['open1', 5], ['rise0', 6], ['rise1', 6], ['flex', 6], ['ruff', 7], ['air', 6], ['flap', 6], ['reach0', 3.5], ['reach1', 3.5], ['swing', 5], ['twist', 6]];
export const AT = Object.fromEntries(MOVES.map(([name], i) => [name, i])), QUICK = MOVES.map(([, q]) => q);

// How far each spot is from anything a bird standing there would stick through (m, WINGS at most): `solids` (meshes) and `spikes` (points, [{ x, y, z, r }]). They lean
// and hang over, so it goes by where they are as high up as a bird is; what is lower than its belly has only its legs to miss, and counts LOW further off
const ROOM = 0.02 + 0.085 * BIG, WINGS = 0.02 + 0.18 * BIG, LOW = 0.05 * BIG, FINE = 240;       // ROOM: what its body and neck need, whichever way it turns; WINGS: to open those (0.02: a spot is known to half a square)
function spaces(land, solids, spikes) {
  const step = 2 * PLAY / FINE, gap = new Float32Array(FINE * FINE).fill(WINGS), high = new Float32Array(FINE * FINE).fill(-9), cell = (v) => Math.floor((v + PLAY) / step), mid = (i) => (i + 0.5) * step - PLAY, v = [0, 1, 2].map(() => new THREE.Vector3()), done = new Uint8Array(FINE * FINE);
  const near = (x, z, r) => { const q = WINGS + r; for (let j = max(0, cell(z - q)); j <= min(FINE - 1, cell(z + q)); j++) for (let i = max(0, cell(x - q)); i <= min(FINE - 1, cell(x + q)); i++) gap[j * FINE + i] = min(gap[j * FINE + i], max(0, hypot(mid(i) - x, mid(j) - z) - r)); };
  const put = (x, y, z, r) => { const up = y - land.at(x, z), k = cell(z) * FINE + cell(x); if (up < 0.45 && max(abs(x), abs(z)) < PLAY) high[k] = max(high[k], y + r); if (up + r > 0.02 * BIG && up - r < 0.5 * BIG) near(x, z, up < 0.13 * BIG ? r - LOW : r); };
  for (const m of solids) {
    m.updateMatrixWorld(true); const { position: p, index = m.geometry.index } = m.geometry.attributes;
    for (let t = 0, n = index ? index.count : p.count; t < n; t += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, index ? index.getX(t + k) : t + k).applyMatrix4(m.matrixWorld); const [a, b, c] = v, many = Math.ceil(max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / step);
      for (let i = 0; i <= many; i++) for (let j = 0; i + j <= many; j++) {      // (each square once for what is low there, and once for what is high)
        const g = i / many, h = j / many, x = a.x + (b.x - a.x) * g + (c.x - a.x) * h, y = a.y + (b.y - a.y) * g + (c.y - a.y) * h, z = a.z + (b.z - a.z) * g + (c.z - a.z) * h; if (max(abs(x), abs(z)) >= PLAY) continue;
        const k = cell(z) * FINE + cell(x), up = y - land.at(x, z), part = up < 0.13 * BIG ? 1 : 2; if (up < 0.45) high[k] = max(high[k], y); if (up > 0.02 * BIG && up < 0.5 * BIG && !(done[k] & part)) { done[k] |= part; put(x, y, z, 0); }
      }
    }
  }
  for (const s of spikes) put(s.x, s.y, s.z, s.r);
  const was = gap.slice(); return { put, clear: () => gap.set(was), gap: (x, z) => (max(abs(x), abs(z)) < PLAY ? gap[cell(z) * FINE + cell(x)] : 0), top: (x, z) => (max(abs(x), abs(z)) < PLAY ? max(high[cell(z) * FINE + cell(x)], land.at(x, z)) : -9) };      // (`top`: how high the ground, or what stands on it, comes there)
}
// Where they can go, and where they can stand: a net of squares over the land, 0 shut, 1 open. Never on a road, a fighting ground, the way in, a channel's bed,
// the hill in the middle and its brine, anything steep, or against what is rooted there or leans over it
const SIDE = 120, STEP = 2 * PLAY / SIDE, square = (x, z) => { const i = Math.floor((x + PLAY) / STEP), j = Math.floor((z + PLAY) / STEP); return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? -1 : j * SIDE + i; };
const ROAD = 0.7, BESIDE = 0.5, GROUND = 1.2;       // m: how far off they keep from a road, from one that goes by a living spring, and from the middle of a high ground, where an Elite is fought
export function rangeOf(land, start, rooted, solids = [], spikes = []) {
  const space = spaces(land, solids, spikes), open = new Uint8Array(SIDE * SIDE), at = (i) => (i + 0.5) * STEP - PLAY;
  for (let k = 0; k < SIDE * SIDE; k++) { const x = at(k % SIDE), z = at((k / SIDE) | 0); open[k] = max(abs(x), abs(z)) < PLAY - 0.16 && hypot(x, z) > 1.06 && land.slope(x, z) < 0.5 ? 1 : 0; }
  const springs = land.springs || [], shut = (x, z, r, least = r) => { const q = Math.ceil(r / STEP), ci = Math.floor((x + PLAY) / STEP), cj = Math.floor((z + PLAY) / STEP); for (let j = max(0, cj - q); j <= min(SIDE - 1, cj + q); j++) for (let i = max(0, ci - q); i <= min(SIDE - 1, ci + q); i++) { const d = hypot(at(i) - x, at(j) - z); if (d < least || (d < r && springs.every((s) => hypot(at(i) - s.x, at(j) - s.z) > s.r))) open[j * SIDE + i] = 0; } };       // (`least`: by a living spring, that is meant to be seen close to)
  for (const line of [...land.roads, land.deepRoot]) for (let i = 0; i < line.length; i += 2) shut(line[i][0], line[i][1], ROAD, BESIDE);
  for (const c of land.channels) for (let i = 0; i < c.line.length; i += 3) shut(c.line[i].x, c.line[i].z, c.line[i].half + 0.05);
  for (const t of land.tops) shut(t.x, t.z, GROUND);
  shut(start.x, start.z, 0.55, 0.4); for (const p of rooted) shut(p.x, p.z, p.r + 0.02 + 0.05 * BIG);
  return { ...space, open, free: (x, z) => { const k = square(x, z); return k >= 0 && open[k] === 1 && space.gap(x, z) >= ROOM; } };
}
// Where they live: [{ x, z, n, stands: [{ x, z }], posts: [[x, z]] }], two or three flocks of four or five standing close together in open shallows, as something seen a way off from the road.
// So a place counts by how much of the roads sees it with nothing between (`posts`), and the next by what of them sees none yet. The first `n` stands have a bird at nightfall, the others are for any that fly in
const WADE = 0.14 * BIG;                    // how deep they go in: over the ankle, and clear of the belly
const CAMERA = [0.6, 0.36], AWAY = 2.5;        // m: the camera, so far behind the jelly and so high over the road; and how far off a flock is still something to look at
// how high over the ground at (x, z) anyone on the road at `post` still sees the whole of a bird that stands at p past it; none (9): it isn't between them. `wide`: how far to either side of the line counts
const over = (land, p, [px, pz], x, z, wide) => { const dx = px - p.x, dz = pz - p.z, d = hypot(dx, dz), t = ((x - p.x) * dx + (z - p.z) * dz) / d, foot = land.level(p.x, p.z) + 0.07 * BIG; return t < 0 || t > d + CAMERA[0] || abs((x - p.x) * dz - (z - p.z) * dx) / d > wide ? 9 : mix(foot, land.at(px, pz) + CAMERA[1], t / (d + CAMERA[0])); };
export function roosts(land, range, random, awakeAt) {
  const wet = [], edge = [], reef = land.places.find((p) => p.kind === 'reef');
  for (let k = 0; k < SIDE * SIDE; k++) if (range.open[k]) {
    const x = (k % SIDE + 0.5) * STEP - PLAY, z = (((k / SIDE) | 0) + 0.5) * STEP - PLAY, d = land.water(x, z); if (range.gap(x, z) < WINGS || (reef && hypot(reef.x - x, reef.z - z) < reef.r + 0.1)) continue;      // (not among the coral: too much else to look at there)
    if (d > 0.004 && d < WADE) wet.push({ x, z }); else if (d < 0.004 && land.shore(x, z) < 0.02 + 0.08 * BIG) edge.push({ x, z });
  }
  const flocks = [], posts = land.roads.flatMap((line) => line.filter((_, i) => i % 6 === 0)), told = new Set(), off = (p, q) => hypot(p[0] - q.x, p[1] - q.z);
  const sees = (post, p) => { const d = off(post, p), n = Math.ceil(d / 0.05), foot = land.level(p.x, p.z) + 0.07 * BIG, up = (land.at(...post) + CAMERA[1] - foot) * d / (d + CAMERA[0]); for (let i = 1; i < n; i++) if (range.top(mix(p.x, post[0], i / n), mix(p.z, post[1], i / n)) > foot + up * i / n) return false; return true; };
  const all = [...wet, ...edge]; for (const from of [wet, all]) {      // (where there is little shallow water, round a spot by the edge of it)
    const spots = from.map((p) => ({ p, n: from.reduce((n, q) => n + (hypot(q.x - p.x, q.z - p.z) < 0.45 * BIG ? 1 : 0), 0) })).filter((s) => s.n > 4); for (const s of spots) { const by = posts.filter((q) => off(q, s.p) < AWAY), near = min(...by.map((q) => off(q, s.p))) + 0.5; s.by = by.filter((q) => sees(q, s.p)); s.posts = s.by.filter((q) => off(q, s.p) < near); s.open = s.posts.reduce((n, q) => { const k = 0.3 / off(q, s.p); return n + (land.water(s.p.x + (s.p.x - q[0]) * k, s.p.z + (s.p.z - q[1]) * k) > 0.004 ? 1 : 0.7); }, 0) / by.filter((q) => off(q, s.p) < near).length || 0; }      // (`open`: how much of the stretch of road that is nearest sees it, and with the dark of the water behind it)
    while (flocks.length < 3) {
      let best = 0, spot = null; for (const s of spots) { if (flocks.some((F) => hypot(F.x - s.p.x, F.z - s.p.z) < 1.5)) continue; let k = 0; for (const q of s.by) k += told.has(q) ? 0.25 : 1; k *= s.open * (0.6 + 0.4 * min(1, s.n / 20)) * (awakeAt(s.p.x, s.p.z) > 0.7 ? 1.2 : 1) * (0.9 + 0.2 * random()); if (k > best) { best = k; spot = s; } }
      if (best < (flocks.length < 2 ? 1 : 3)) break;
      const F = { x: spot.p.x, z: spot.p.z, n: 0, stands: [], posts: spot.posts }, many = flocks.length ? 4 : 5; fill(F, many + 2); F.n = min(many, F.stands.filter((p) => hypot(p.x - F.x, p.z - F.z) < 0.85 * BIG).length); if (F.n < 4) { spot.by = []; continue; }
      flocks.push(F); for (const q of spot.by) told.add(q);
    }
    if (flocks.length > 1) break;
  }
  return flocks;
  function fill({ x, z, stands }, n) {
    for (let t = wet.length ? 0 : 300; t < 1200 && stands.length < n; t++) { const from = t < 300 ? wet : all, s = from[(random() * from.length) | 0], p = { x: s.x + (random() - 0.5) * STEP * 0.6, z: s.z + (random() - 0.5) * STEP * 0.6 }; if (hypot(p.x - x, p.z - z) < (0.5 + t * 0.0006) * BIG && stands.every((q) => hypot(q.x - p.x, q.z - p.z) > (t < 200 ? 0.36 : 0.22) * BIG)) stands.push(p); }
    stands.sort((p, q) => hypot(p.x - x, p.z - z) - hypot(q.x - x, q.z - z));      // (the nearest together have the birds)
  }
}
// would anything that comes up to `y` at (x, z) hide one of the flocks from the nearest stretch of road, or stand taller among them than they do on their legs?
export const hides = (land, flocks, x, y, z) => flocks.some((F) => { const d = hypot(F.x - x, F.z - z); return d < 0.6 * BIG ? y > land.level(F.x, F.z) + 0.1 * BIG : d < AWAY + 1 && F.posts.some((q) => y > over(land, F, q, x, z, 0.45 * BIG)); });

const _view = new THREE.Frustum(), _vp = new THREE.Matrix4(), _ball = new THREE.Sphere(), _size = new THREE.Vector2(), _d = new Float32Array(3);
const _v = new THREE.Vector3();
const NEAR = 0.21;                         // m: nearer than this and one moves off
const CRUISE = 1.3 * AIR, WILD = LOOK.nums('shore-wild-pace', [0.5, 0.62])[1];      // m/s, flying, by a clock that goes WILD as fast (`fly`): wings and way slow together
const DULL = LOOK.num('shore-bird-dull', 0.4), NAPS = 4;      // how much of its colour one has that feeds where no river has come; and one in so many of those sleeps on till it does

export const buildBirds = (ctx) => new Rosewades(ctx);
class Rosewades {
  constructor(ctx) {
    const { root, land, uniforms, start, rooted, solids, spikes, seed, awakeAt, livelyAt, weave } = ctx; this.perches = ctx.perches ||= [];      // (flat places up on dead trees and bones: [{ x, y, z }])
    Object.assign(this, { land, uniforms, awakeAt, livelyAt, random: rng(seed * 173 + 29) }); const random = this.random;
    this.range = rangeOf(land, start, rooted, solids, spikes); this.rooted = rooted.filter((p) => !(p.tall < 0.15)); this.flocks = roosts(land, this.range, random, awakeAt);
    this.t = 0; this.voice = 3; this.flown = false; this.gather = 0; this.next = 25; this.think = 0; this.way = random() < 0.5 ? 1 : -1; this.ripples = null; this.trees = []; this.felled = new Set(); this.clouds = () => [];
    this.looks = this.moved = this.marches = this.flights = this.flushes = 0;                                          // (stories count these)
    this.birds = this.flocks.flatMap((F) => F.stands.slice(0, F.n).map((p) => ({ born: F, home: p }))).slice(0, MOST);
    // no two the same size: one from each step of the way from the smallest to the biggest, dealt out
    const n = this.birds.length, sizes = this.birds.map((_, i) => BIG * (0.76 + 0.31 * (i + 0.15 + 0.7 * random()) / n)).map((s) => [random(), s]).sort((a, b) => a[0] - b[0]);
    this.birds.forEach((a, i) => {
      Object.assign(a, { i, size: sizes[i][1], own: random(), hand: random() < 0.5 ? 1 : -1, need: 30 + 30 * random(), v: new Float32Array(MOVES.length), s: new Float32Array(MOVES.length), to: new Float32Array(MOVES.length), joints: new Float32Array(JOINTS * 4), feet: [0, 1].map((k) => ({ k, side: k ? -1 : 1, x: 0, y: 0, z: 0, up: 0, yaw: 0, t: 1, long: 1, x0: 0, z0: 0, x1: 0, z1: 0, yaw0: 0, K: new Float32Array(3), A: new Float32Array(3), F: new Float32Array(3), shut: 0, droop: 0 })), path: new Float32Array(40 * 3), at: new THREE.Vector3(), eyes: new THREE.Vector3() });
      weave.listen(a.home.x, a.home.z, (hard) => { if (a.mode === 'asleep' && hard > 0.2) a.peek = max(a.peek, 1.4); });     // light going by in the cracks under it opens an eye
      this.settle(a);
    });
    for (const F of this.flocks) for (const p of F.stands) rooted.push({ x: p.x, z: p.z, r: 0.02 + 0.06 * BIG });          // (nothing takes root where they stand)
    ctx.hides = (x, y, z) => hides(land, this.flocks, x, y, z);                                          // (nor anything tall between them and the road: shore-plants.js)
    this.order = this.birds.slice(); this.build(root);
    bus.on('land', ({ pos, drop }) => { if (drop > 0.08) this.startle(pos); });
  }

  build(root) {
    const c = (n, d) => ({ value: lit('shore-bird-' + n, d) }), pale = LOOK.num('shore-bird-light', 1.4), down = (n, d) => ({ value: c(n, d).value.multiplyScalar(pale) }), data = this.data = new Float32Array(WIDE * MOST * 4), flock = this.picture = new THREE.DataTexture(data, WIDE, MOST, THREE.RGBAFormat, THREE.FloatType); flock.needsUpdate = true;
    const uniforms = { ...this.uniforms, uFlock: { value: flock }, uAsh: down('ash', '#8d8779'), uDown: down('down', '#aba391'), uPale: down('pale', '#d8cdb6'), uRich: down('rich', '#bcae97'), uInk: c('ink', '#1f2128'), uShank: c('shank', '#77756f'), uIris: c('iris', '#b8ac8a'), uDust: { value: lit('shore-rim', '#aab6c6') } };
    const glass = this.glass = { ...uniforms, uRipple: { value: null }, uSheet: { value: new THREE.Vector2(1e6, 1e6) } }, fine = birdShape(true), plain = birdShape(false);
    const body = new THREE.ShaderMaterial({ name: 'shore bird', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, side: THREE.DoubleSide }), { renderOrder, ...clear } = LIKENESS;
    const strip = new THREE.PlaneGeometry(1, 2, 14, 2).rotateX(-PI / 2).translate(0.5, 0, 0);
    const mesh = (name, from, material, order = 0) => {
      const g = new THREE.InstancedBufferGeometry().copy(from), row = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRow', row); g.instanceCount = 0;
      const m = new THREE.Mesh(g, material); m.name = name; m.frustumCulled = false; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
      return { m, g, row, triangles: from.index.count / 3 };
    };
    this.near = mesh('shore birds, near', fine, body); this.far = mesh('shore birds', plain, body);
    this.likeness = mesh('shore birds in the water', plain, new THREE.ShaderMaterial({ name: 'shore bird in the water', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: glass, side: THREE.DoubleSide, defines: { GLASS: 1 }, ...clear, depthWrite: true, depthFunc: THREE.LessDepth }), renderOrder);
    this.shades = mesh('shore birds\' shadows', strip, new THREE.ShaderMaterial({ name: 'shore bird shadow', vertexShader: SHADE_VERTEX, fragmentShader: SHADE_FRAGMENT, uniforms, transparent: true, depthWrite: false }), renderOrder - 0.5);
    // what falls off them: [x, y, z, size], [what, how it lies, how much is left], and how fast it goes
    const g = new THREE.BufferGeometry(); this.loose = { n: 0, at: new Float32Array(LOOSE * 4), how: new Float32Array(LOOSE * 3), go: new Float32Array(LOOSE * 3), left: new Float32Array(LOOSE), busy: 0 };
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LOOSE * 3), 3)); g.setAttribute('aAt', this.loose.a = new THREE.BufferAttribute(this.loose.at, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aHow', this.loose.h = new THREE.BufferAttribute(this.loose.how, 3).setUsage(THREE.DynamicDrawUsage));
    const p = this.loose.m = new THREE.Points(g, new THREE.ShaderMaterial({ name: 'shore birds\' loose things', vertexShader: LOOSE_VERTEX, fragmentShader: LOOSE_FRAGMENT, uniforms: { ...uniforms, uScale: { value: 400 } }, transparent: true, depthWrite: false })); p.name = 'what falls off the shore birds'; p.frustumCulled = false; p.userData.noCollide = p.userData.noCameraFade = true; root.add(p);
  }

  // --- where it lives, as the night begins: up and feeding, dull and salted (one in NAPS asleep and grey), or, where the ground never slept, all of them up, fed and in full colour
  settle(a) {
    const { x, z } = a.home; let face = a.own * TAU; for (let i = 0; i < 12; i++) { if (this.wet(x + sin(face) * 0.1 * a.size, z + cos(face) * 0.1 * a.size) > 0.004) break; face += 0.55; }
    Object.assign(a, { x, z, y: 0, yaw: face, speed: 0, flock: a.born, perch: null, goal: null, mode: 'asleep', dozes: true, act: 4 + 20 * this.random(), both: 0, leg: a.own < 0.5 ? 0 : 1, peek: 0, due: -1, left: 0, startled: -1, fed: 0, colour: 0, salt: 0.75 + 0.25 * a.own, shake: 0, reach: 0.5, sweep: a.own * 9, gx: x, gz: z, stuck: 0, seen: 0, phase: a.own * 6, bug: null, tired: 0, level: this.land.level(x, z), rate: 1, step: 0, face: null, glance: a.own * 0.25, wary: 0, flee: 0, dull: this.awakeAt(x, z) <= 0.6 });
    for (const p of a.feet) { this.wants(a, p); p.t = 1; p.up = 0; } a.y = this.footing(a); a.v.fill(0); a.s.fill(0); a.to.fill(0);
    if (!a.dull || (this.livelyAt(x, z) > 0.6 && a.i % NAPS)) { Object.assign(a, { mode: 'feed', dozes: false, fed: 1.2 * a.need, colour: a.dull ? DULL : 1, salt: a.dull ? 0.4 * a.salt : 0, act: 2 * a.own }); this.rest(a); this.hold(a, POSE.easy); } else this.asleep(a, 0, 9);
    a.v.set(a.to);
  }
  living(add) { for (const a of this.birds) add('Rosewade', a.x, a.y + 0.2 * a.size, a.z, a.mode !== 'asleep' && a.mode !== 'look'); }
  sleep() { if (this.felled.size) { this.felled.clear(); this.range.clear(); } this.flown = false; this.gather = 0; this.next = 25; this.loose.left.fill(0); for (const F of this.flocks) { F.rest = undefined; F.flushed = 0; } for (const a of this.birds) this.settle(a); }

  // how deep the water is; and how high what it stands on or runs over is
  wet(x, z) { return this.land.water(x, z); }
  // is it level enough to walk from here to there, and (unless `anywhere`) in their range all the way? (One that has strayed out of it may step back in)
  canGo(x0, z0, x1, z1, anywhere) { const d = hypot(x1 - x0, z1 - z0), e = 0.03 * BIG, n = Math.ceil(d / e), all = this.range.free(x0, z0); let y = this.land.at(x0, z0), g = this.range.gap(x0, z0); for (let i = 1; i <= n; i++) { const x = mix(x0, x1, i / n), z = mix(z0, z1, i / n), h = this.land.at(x, z), q = this.range.gap(x, z); if (abs(h - y) > e || (q < ROOM && (q < g || i === n)) || (!anywhere && (all || i === n) && !this.range.free(x, z))) return false; y = h; g = q; } return true; }
  // is another bird in its way there?
  blocked(a, x, z) { const dx = x - a.x, dz = z - a.z; return this.birds.some((b) => { if (b === a || b.mode === 'fly') return false; const k = clamp(((b.x - a.x) * dx + (b.z - a.z) * dz) / (dx * dx + dz * dz + 1e-9)); return k > 0.03 && hypot(a.x + dx * k - b.x, a.z + dz * k - b.z) < 0.155 * BIG; }); }
  // is any other bird, or where it is going, within d of here?
  taken(a, x, z, d) { return this.birds.some((b) => b !== a && (hypot(b.x - x, b.z - z) < d || hypot(b.gx - x, b.gz - z) < d)); }
  say(what, a, hard) { if (what === 'bird-call') { if (this.voice > 0) return; this.voice = a.dozes ? 7 + 9 * this.random() : 2.5 + 5 * this.random(); } bus.emit('shore_sound', { what, pos: a.at.clone(), hard }); }

  // something has come down hard: those within 2 m look up, the nearest first
  startle(pos) { for (const a of this.birds) { const d = hypot(a.x - pos.x, a.z - pos.z); if (d < 2 && a.mode !== 'fly' && a.startled < 0) { a.startled = 0.12 + 0.42 * d + 0.35 * a.own; a.eyes.set(pos.x, pos.y + 0.06, pos.z); } } }

  // --- what it asks of its body -------------------------------------------------------
  hold(a, A, B = A, k = 0, turn = 0) {        // a pose, or something between two; `turn`: its head and neck that far aside besides
    const to = a.to, h = a.hand; for (let i = 0; i < 5; i++) { to[i] = mix(A.neck[i], B.neck[i], k); to[5 + i] = h * mix(A.side[i], B.side[i], k) + turn * [0, 0.12, 0.34, 0.62, 0.86][i]; }
    to[AT.headUp] = mix(A.head[0], B.head[0], k); to[AT.headAside] = h * mix(A.head[1], B.head[1], k) + turn; to[AT.headOver] = 0;
  }
  rest(a) {                                    // whatever nothing else is asked of
    const to = a.to; for (let i = AT.bill; i < to.length; i++) to[i] = 0; to[AT.lid] = 1; to[AT.high] = 1;
  }
  // which way aside, as it stands, (x, z) is
  aside(a, x, z) { return clamp(wrap(atan2(x - a.x, z - a.z) - a.yaw), -2.3, 2.3); }

  asleep(a, dt, near) {
    const to = a.to, t = this.t + a.own * 50; this.rest(a); this.hold(a, POSE.asleep); a.rate = 0.42;
    to[AT.headAside] += 0.05 * sin(t * 0.23); to[AT.lid] = a.peek > 0 ? 0.42 : 0; a.peek -= dt; to[AT.high] = 0.985 + 0.006 * sin(t * 0.31); to[AT.tip] = 0.1; to[AT.roll] = 0.022 * sin(t * 0.47) + 0.012 * sin(t * 1.13); a.both -= dt;
    // it stands on one leg, and after a while on the other
    const other = 1 - a.leg; if (a.both <= 0) { to[AT.lift0 + other] = 1; to[AT.aside] = (a.leg ? -1 : 1) * 0.0105 + 0.0022 * sin(t * 0.47 + 0.6); }
    if ((a.act -= dt) < 0) { a.act = 9 + 22 * this.random(); const k = this.random(); if (k < 0.45) { a.both = 1.5; a.leg = other; } else if (k < 0.75) a.peek = 1.2 + this.random(); else { a.shake = 0.35; this.shed(a, 2, 0); } }
    to[AT.ruff] = 0.1 + 0.4 * a.shake;
    this.wakes(a, dt);
  }
  // the river has come to where it stands, and it was asleep there or dull: in its own time it shakes itself out of the salt (`waking`)
  wakes(a, dt) { if (dt > 0 && this.awakeAt(a.x, a.z) > 0.6) { if (a.due < 0) a.due = 0.4 + 5.5 * this.random(); if ((a.due -= dt) <= 0) { a.dozes = a.dull = false; a.due = -1; a.mode = 'waking'; a.left = 7; a.step = 0; this.say('bird-call', a, 0.35); } } }
  // it has heard something: up comes the head, and turns to it; a while, and it is tucked away again
  look(a, dt) {
    const to = a.to, one = a.dozes && a.left > 0 ? 1 - a.leg : -1; this.rest(a); if (a.bug) a.eyes.copy(a.bug.pos);
    this.hold(a, POSE.up, POSE.easy, 0.25 + 0.25 * a.own, this.aside(a, a.eyes.x, a.eyes.z)); a.rate = 1; to[AT.headUp] = clamp(atan2(a.eyes.y - a.y - 0.4 * a.size, hypot(a.eyes.x - a.x, a.eyes.z - a.z)) * 0.6, -0.9, 0.2); to[AT.headOver] = 0.12 * sin(this.t * 1.7 + a.own * 9);
    if (one >= 0) { to[AT.lift0 + one] = 1; to[AT.aside] = (a.leg ? -1 : 1) * 0.0105; }
    if ((a.left -= dt) <= 0) { a.bug = null; a.mode = a.dozes ? 'asleep' : 'feed'; }
  }
  // the jelly right beside it: on long careful legs to somewhere else
  leave(a, J) {
    let best = -9, x = a.x, z = a.z; const { flock } = a;
    for (let i = 0; i < 40 || (i < 80 && best === -9); i++) {             // (nowhere in its range? then anywhere it can walk)
      const b = this.random() * TAU, r = 0.16 * BIG + 0.5 * this.random(), gx = a.x + sin(b) * r, gz = a.z + cos(b) * r, off = hypot(gx - J.x, gz - J.z); if (off < NEAR + 0.1 || hypot(gx - this.J.x, gz - this.J.z) < NEAR + 0.1 || !this.canGo(a.x, a.z, gx, gz, i > 39) || this.taken(a, gx, gz, 0.16 * BIG) || this.blocked(a, gx, gz)) continue;
      const by = clamp(((J.x - a.x) * (gx - a.x) + (J.z - a.z) * (gz - a.z)) / (r * r)), miss = hypot(a.x + (gx - a.x) * by - J.x, a.z + (gz - a.z) * by - J.z);     // (not past the jelly)
      const s = min(off, 0.55) * 1.6 + (this.wet(gx, gz) > 0.006 ? 0.6 : 0) - 0.7 * max(0, hypot(gx - flock.x, gz - flock.z) - 0.35 * BIG) - (miss < 0.055 + 0.065 * BIG ? 1 : 0) + 0.15 * this.random();
      if (s > best) { best = s; x = gx; z = gz; }
    }
    if (best > -9) { a.gx = x; a.gz = z; a.face = null; if (a.mode !== 'away') { this.moved++; if (this.random() < 0.5) this.say('bird-call', a, 0.3); } a.mode = 'away'; a.left = 1 + 1.5 * this.random(); }
    return best > -9;
  }
  away(a, dt, near, J) {
    this.rest(a); this.hold(a, POSE.up, POSE.easy, 0.4 + 0.3 * sin(a.phase), this.aside(a, J.x, J.z) * (near < 0.5 ? 0.5 : 0.15)); a.rate = 1.15;
    if (this.walk(a, dt, (0.125 + 0.05 * smooth(0.35, 0.15, near)) * PACE) && (a.left -= dt) <= 0) { a.mode = a.dozes ? 'asleep' : 'feed'; a.leg = this.random() < 0.5 ? 0 : 1; a.both = 0.4; a.left = 0; }
  }
  // the water has come. Up, a shake that throws off the salt; one wing and the leg beneath it out behind; then both wings; and off to eat
  waking(a, dt) {
    const to = a.to, t = 7 - a.left, w = a.hand > 0 ? 0 : 1; this.rest(a); this.hold(a, POSE.up, POSE.easy, t < 2.3 ? 0.1 : 0.6, 0.5 * sin(t * 0.9 + a.own * 6) * smooth(5, 2, t)); a.rate = 0.9; to[AT.lid] = smooth(0.1, 0.8, t);
    if (a.step === 0 && t > 1.3) { a.step = 1; a.shake = 1; this.shed(a, 16, 0); this.say('bird-wings', a, 0.25); }
    if (t > 1.3) a.salt = max(0, a.salt - dt * 0.9);
    if (t > 2.4 && t < 4.3) { if (a.step === 1) { a.step = 2; this.say('bird-wings', a, 0.35); } to[AT.open0 + w] = 1; to[AT.rise0 + w] = -0.5; to[AT.reach0 + w] = 1; to[AT.aside] = (w ? 1 : -1) * 0.0105; to[AT.tip] = -0.08; to[AT.flex] = -1.2; }
    if (t > 4.9 && t < 6.1) { to[AT.open0] = to[AT.open1] = 0.62; to[AT.rise0] = to[AT.rise1] = 0.95; to[AT.high] = 1.03; to[AT.tip] = -0.12; to[AT.flex] = 1.5; }
    if ((a.left -= dt) <= 0) { a.mode = 'feed'; a.left = 0; a.act = 0; a.seen = 0; }
  }
  // Head down and upside down, the bill swung from side to side through the water; a step, and again; now and then up for a look round
  feed(a, dt, near, J) {
    const to = a.to; this.rest(a); a.rate = 0.95; if (a.dull) this.wakes(a, dt); if (a.mode !== 'feed') return;
    if (a.left > 0) {                          // up: a swallow, a look about; or a while spent on its feathers
      const t = a.left -= dt, preens = a.step === 9; if (preens) { this.hold(a, POSE.preen); to[AT.neck0 + 4] += 0.16 * sin(this.t * 3.1); to[AT.headUp] += 0.14 * sin(this.t * 9); to[AT.bill] = 0.05 + 0.05 * sin(this.t * 13); to[AT.ruff] = 0.35; to[AT.open0 + (a.hand > 0 ? 0 : 1)] = 0.16; }
      else { this.hold(a, POSE.up, POSE.easy, 0.35 + 0.4 * a.own, a.turn * sin(this.t * 0.8 + a.own * 20)); to[AT.bill] = t > a.seen ? 0.12 * max(0, sin(this.t * 14)) : 0; }
      this.walk(a, dt, 0); return;
    }
    // somewhere with water before it to put its bill in
    const going = hypot(a.gx - a.x, a.gz - a.z) > 0.015 * BIG; a.act -= dt;
    if (going || a.act <= 0) {
      if (!going) {                            // a step or two to somewhere it has water before it, and that way round
        a.act = 3.5 + 5 * this.random();
        if (this.random() < 0.22 && a.fed > 4) { a.left = 2 + 2.5 * this.random(); a.step = this.random() < 0.35 ? 9 : 0; a.left += a.step ? 3 : 0; a.seen = a.left - 1; a.turn = (this.random() < 0.5 ? -1 : 1) * (0.4 + 0.7 * this.random()); return; }
        // (a cloud of shrimp near by draws it: half its tries are that way)
        let cloud = null, off = 0.9; for (const c of this.clouds()) { const d = hypot(c.x - a.x, c.z - a.z); if (d < off) { off = d; cloud = c; } }
        let best = 0; for (let i = 0; i < 40; i++) {
          const b = cloud && i % 2 ? atan2(cloud.x - a.x, cloud.z - a.z) + this.random() - 0.5 : this.random() * TAU, r = 0.24 * BIG * this.random(), y = this.random() * TAU, x = a.x + sin(b) * r, z = a.z + cos(b) * r, before = (off) => this.wet(x + sin(y + off) * 0.1 * a.size, z + cos(y + off) * 0.1 * a.size) > 0.004; if (!before(0)) continue;
          if (this.wet(x, z) > WADE || !this.canGo(a.x, a.z, x, z) || this.taken(a, x, z, 0.24 * BIG) || this.blocked(a, x, z) || hypot(x - J.x, z - J.z) < NEAR + 0.05) continue;
          const s = 2 + (before(0.4) ? 0.3 : 0) + (before(-0.4) ? 0.3 : 0) + (this.wet(x, z) > 0.005 ? 0.4 : 0) + 0.4 * this.random() - 1.4 * r / BIG - 0.12 * abs(wrap(y - a.yaw)) - 0.9 * max(0, hypot(x - a.flock.x, z - a.flock.z) / BIG - 0.5) + (cloud ? 1.6 * (1 - hypot(x + sin(y) * 0.1 * a.size - cloud.x, z + cos(y) * 0.1 * a.size - cloud.z) / off) : 0); if (s > best) { best = s; a.gx = x; a.gz = z; a.face = y; }
        }
        if (!best) { a.act = 1; const F = a.flock, b = atan2(F.x - a.x, F.z - a.z), x = a.x + sin(b) * 0.12 * BIG, z = a.z + cos(b) * 0.12 * BIG; if (this.canGo(a.x, a.z, x, z) && !this.taken(a, x, z, 0.12 * BIG)) { a.gx = x; a.gz = z; } }      // (none near: back toward the pool)
      }
      this.walk(a, dt, 0.05 * PACE);
    } else this.walk(a, dt, 0);
    const x = a.x + sin(a.yaw) * 0.1 * a.size, z = a.z + cos(a.yaw) * 0.1 * a.size;
    if (this.wet(x, z) < 0.003 || this.range.gap(x, z) < 0.02 + 0.02 * BIG) { this.hold(a, POSE.easy, POSE.up, 0.2, 0.3 * sin(this.t * 0.7 + a.own * 9)); return; }      // (no water here, or something stands in it: it goes on with its head up)
    a.sweep += dt * 1.75; const k = sin(a.sweep), want = (this.land.level(x, z) + 0.028 * a.size - a.y) / a.size;
    a.reach = clamp(a.reach + (want - a.joints[(JOINTS - 1) * 4 + 1]) * dt * 26, 0, 1.35);            // (its neck bent just so much that its bill is in the water; where that is deep, its head goes under)
    this.hold(a, POSE.deep, POSE.shallow, a.reach); to[AT.tip] = -0.2; to[AT.swing] = 0.42 * k; to[AT.headAside] = 0.35 * cos(a.sweep); to[AT.headOver] = -0.12 * k; to[AT.bill] = 0.07 + 0.05 * sin(this.t * 24); to[AT.high] = 0.97; to[AT.aside] = 0.004 * k;
    const h = a.joints[(JOINTS - 1) * 4 + 1] - want; if (h < 0.02) { a.fed += dt; this.stir(a, dt); }
  }
  // the courtship march: necks up, all one way in step, heads flagged from side to side; about, and back; and a salute with both wings
  marching(a, dt) {
    const to = a.to, M = a.flock.march, t = M.t - 0.05 * a.i, k = max(-1, min(1, 1.7 * sin(t * 6.2))), back = t > 3.1 ? PI : 0, on = t > 0.9 && t < 5; this.rest(a); this.hold(a, POSE.tall); a.rate = 1.5;
    to[AT.side0 + 4] += 0.35 * k; to[AT.headAside] = (on ? 1.15 : 0) * k; to[AT.high] = 1.02; to[AT.tip] = 0.08; const w = wrap(M.yaw + back - a.yaw); a.yaw += clamp(w, -1, 1) * min(1, dt * 7);
    const go = on && abs(w) < 0.5 ? 0.15 * PACE : 0; a.speed += (go - a.speed) * min(1, dt * 8); const x = a.x + sin(a.yaw) * a.speed * dt, z = a.z + cos(a.yaw) * a.speed * dt; if (go > 0 && (!this.range.free(x, z) || this.stopped(a, x, z))) a.speed = 0; else { a.x = x; a.z = z; } a.gx = a.x; a.gz = a.z; a.face = null;
    const beat = Math.floor(t / 0.27 * PACE / BIG); if (on && beat !== a.beat) { a.beat = beat; const p = a.feet[beat & 1]; if (p.t >= 1) this.lift(a, p, 0.2 * BIG / PACE, 0.034 * a.size); }
    if (t > 5.5 && t < 6.7) { to[AT.open0] = to[AT.open1] = 0.9; to[AT.rise0] = to[AT.rise1] = 0.42; to[AT.flex] = 1; if (a.step !== 3) { a.step = 3; this.say('bird-wings', a, 0.4); } }
    if (M.t > 7.4) { a.mode = 'feed'; a.left = 0; a.act = 0.5; a.step = 0; }
  }

  // --- its feet -----------------------------------------------------------------------
  // where a foot wants to be, for how it stands and goes. One stays where it was put until it steps
  wants(a, p) { const v = a.speed / PACE, g = (0.026 + v * 0.24) * smooth(0, 0.03, v) * a.size, w = p.side * HIP * a.size; p.x1 = a.x + cos(a.yaw) * w + sin(a.yaw) * g; p.z1 = a.z - sin(a.yaw) * w + cos(a.yaw) * g; if (p.t >= 1) { p.x = p.x1; p.z = p.z1; p.yaw = a.yaw; } }
  lift(a, p, long, high) { p.x0 = p.x; p.z0 = p.z; p.yaw0 = p.yaw; p.t = 0; this.wants(a, p); p.long = long; p.high = high; this.splash(p, 0.25); }
  walk(a, dt, speed) {                         // toward (gx, gz), and round to `face` once there; there yet?
    const dx = a.gx - a.x, dz = a.gz - a.z, d = hypot(dx, dz), there = d < 0.012 * BIG || speed === 0, off = there ? 0 : wrap(atan2(dx, dz) - a.yaw), one = max(a.v[AT.lift0], a.v[AT.lift1]) > 0.12;
    const go = there || one ? 0 : speed * smooth(0.6, 0.2, abs(off)) * min(1, 0.25 + d / BIG * 9); a.speed += (go - a.speed) * min(1, dt * 5); if (!one) a.yaw += clamp(there ? a.face === null ? 0 : wrap(a.face - a.yaw) : off, -1, 1) * min(1, dt * (there ? 1.6 : 2.6));
    const k = min(a.speed * dt, d), x = a.x + sin(a.yaw) * k, z = a.z + cos(a.yaw) * k; if (k > 0 && this.stopped(a, x, z)) { a.speed = 0; a.gx = a.x; a.gz = a.z; a.act = min(a.act, 0.6); } else { a.x = x; a.z = z; }
    if (!there && !one) { a.stuck += dt; if (a.stuck > 1.5 + d / (0.02 * PACE)) { a.gx = a.x; a.gz = a.z; } } else a.stuck = 0;
    return there;
  }
  // up against another bird there, or something solid?
  stopped(a, x, z) { const q = this.range.gap(x, z); if (q < ROOM - 0.02 * BIG && q < this.range.gap(a.x, a.z)) return true; for (const b of this.birds) if (b !== a && b.mode !== 'fly') { const d = hypot(b.x - x, b.z - z); if (d < 0.145 * BIG && d < hypot(b.x - a.x, b.z - a.z)) return true; } return false; }
  feet(a, dt) {
    const G = a.feet, v = a.speed / PACE;
    for (const p of G) {
      const up = a.v[AT.lift0 + p.k] > 0.5 || a.v[AT.reach0 + p.k] > 0.5;
      if (up) { p.t = 1; p.up = 0; this.wants(a, p); }
      else if (p.t < 1) {
        p.t = min(1, p.t + dt / p.long); const k = smooth(0, 1, p.t), l = p.t * (1 - p.t); p.x = mix(p.x0, p.x1, k); p.z = mix(p.z0, p.z1, k); p.yaw = p.yaw0 + wrap(a.yaw - p.yaw0) * k; p.up = p.high * sin(PI * p.t ** 0.8); p.shut = min(1, l * 6);
        if (p.t >= 1) { p.up = p.shut = 0; this.splash(p, 0.5); }
      } else {
        const x = p.x, z = p.z, y = p.yaw, w = p.t; p.t = 1; this.wants(a, p); const off = hypot(p.x1 - x, p.z1 - z), turned = abs(wrap(a.yaw - y)); p.x = x; p.z = z; p.yaw = y; p.t = w;
        const o = G[1 - p.k]; if (o.t >= 1 && a.mode !== 'marching' && (off > (0.014 + (0.045 + v * 0.42) * smooth(0, 0.03, v)) * a.size || turned > 0.5) && a.v[AT.lift0 + o.k] < 0.3 && a.v[AT.reach0 + o.k] < 0.3) this.lift(a, p, clamp(0.052 / max(v, 0.06), 0.24, 0.62) * BIG / PACE, (0.03 + 0.22 * min(0.12, v)) * a.size);
      }
      p.y = this.land.at(p.x, p.z) + 0.002;
    }
  }
  footing(a) { const [p, q] = a.feet; for (const o of a.feet) o.y = this.land.at(o.x, o.z) + 0.002; return min(p.y, q.y) + 0.3 * abs(p.y - q.y); }

  // --- what it does to the water, and what falls off it -----------------------------------
  splash(p, hard) { if (this.ripples && this.wet(p.x, p.z) > 0.003) this.ripples.push(p.x, p.z, 0.02 * BIG, hard * BIG); }
  stir(a, dt) { if (!this.ripples) return; const h = a.joints, o = (JOINTS - 1) * 4, x = h[o] * a.size, z = (h[o + 2] - 0.03) * a.size; this.ripples.push(a.x + x * cos(a.yaw) + z * sin(a.yaw), a.z - x * sin(a.yaw) + z * cos(a.yaw), 0.022 * BIG, dt * (3 + 2.5 * abs(cos(a.sweep))) * BIG); }
  // n things off its back; what: 0 salt, 1 water, 2 a feather
  shed(a, n, what, y = STAND + 0.03) {
    const L = this.loose, R = this.random; if (!L) return;
    for (let i = 0; i < n; i++) { const k = L.n++ % LOOSE, b = R() * TAU, w = 0.05 * sqrt(R()) * a.size, v = (what === 2 ? 0.05 : 0.12 + 0.2 * R()) * AIR; L.at.set([a.x + cos(b) * w, a.y + (y + 0.02 * R()) * a.size, a.z + sin(b) * w, (what === 2 ? 0.026 : 0.0022 + 0.002 * R()) * BIG], k * 4); L.how.set([what, R() * TAU, 1], k * 3); L.go.set([cos(b) * v, (what === 2 ? 0.1 : 0.15 + 0.25 * R()) * AIR, sin(b) * v], k * 3); L.left[k] = what === 2 ? 9 : 1.6; L.busy = 1; }
  }
  fall(dt) {
    const L = this.loose; if (!L.busy) return; L.busy = 0;
    for (let k = 0; k < LOOSE; k++) {
      if (L.left[k] <= 0) { L.at[k * 4 + 3] = 0; continue; }
      L.busy = 1; L.left[k] -= dt; const o = k * 4, q = k * 3, feather = L.how[q] === 2, y = max(this.land.at(L.at[o], L.at[o + 2]), this.land.level(L.at[o], L.at[o + 2])) + 0.002, drag = exp(-(feather ? 2.4 : 0.8) * dt);
      if (L.at[o + 1] > y) { L.go[q + 1] -= (feather ? 0.16 : 3.2) * dt; for (let i = 0; i < 3; i++) { L.go[q + i] *= drag; L.at[o + i] += L.go[q + i] * dt; } if (feather) { const t = this.t * 2.1 + k; L.at[o] += cos(t) * 0.05 * dt; L.at[o + 2] += sin(t * 0.8) * 0.05 * dt; L.how[q + 1] = 0.9 * sin(t) + k; } }
      else { L.at[o + 1] = y; L.left[k] = min(L.left[k], feather ? 4 : 0.5); }
      L.how[q + 2] = min(1, L.left[k] * (feather ? 0.6 : 3));
    }
    L.a.needsUpdate = L.h.needsUpdate = true;
  }

  // --- in the air ---------------------------------------------------------------------
  // The whole way at once, as a curve through points: a run along the water and up, or a drop off a perch; round the shore high up, the same way about for all of them (and once more
  // all round unless it only `hops`); down, and a run to a stop, or on to a perch. `to`: { x, z }, and y if it is a perch. False if there is no clear way off or down.
  // (`tight`: where there is no room for a whole run, one as long as this part of it, and that much steeper, with its wings held higher.)
  // It runs a few steps where it could walk and climbs steeply (`rise`: how high it is, so far along); what is low of it keeps off everything rooted that it isn't over by then, and the rest goes over the trees
  // (off along the water, the way round they all go, and not at ground that climbs faster than it does. All together it is about two rounds, the same for those
  // that come down side by side)
  // `wide`: one round, out over the open brine past where the trees stand, and no higher than the camera, which looks down on the jelly and sees nothing that flies over it
  plan(a, to, hops, wide) {
    const P = a.path, land = this.land, w = this.way, R = wide ? 4.1 + 0.4 * ((a.i * 0.37) % 1) : hops ? 1.9 + 0.5 * a.own : 2.9 + 0.35 * ((a.i * 0.37) % 1), H = wide ? 0.68 + 0.2 * ((a.i * 0.61) % 1) : (hops ? 0.95 : 1.35) + 0.35 * ((a.i * 0.61) % 1); let tight = 1, long = 1;
    const near = (p, x0, z0, x1, z1) => { const dx = x1 - x0, dz = z1 - z0, k = clamp(((p.x - x0) * dx + (p.z - z0) * dz) / (dx * dx + dz * dz + 1e-9)); return hypot(x0 + dx * k - p.x, z0 + dz * k - p.z); };
    const rise = (d) => max(0, d / tight - 0.3) * 0.62, along = (p, x0, z0, x1, z1) => ((p.x - x0) * (x1 - x0) + (p.z - z0) * (z1 - z0)) / hypot(x1 - x0, z1 - z0);
    const clear = (x0, z0, x1, z1, own) => this.rooted.every((p) => (own && hypot(p.x - x0, p.z - z0) < 0.6) || near(p, x0, z0, x1, z1) > p.r + 0.24 * a.size * tight || rise(along(p, x0, z0, x1, z1) - p.r) > (p.tall ?? 0.5) + 0.05) && this.trees.every((t) => t === own || near(t, x0, z0, x1 * 1.2 - x0 * 0.2, z1 * 1.2 - z0 * 0.2) > 0.14 + 0.22 * tight);
    const run = (px, pz, s, anywhere) => { let best = -9, to = null; for (tight of [1, 0.6, 0.35]) for (let i = 0; i < 32 && (i || to === null); i++) { const b = i / 32 * TAU, X = sin(b), Z = cos(b); if (!this.canGo(px, pz, px + s * X * 0.3 * tight, pz + s * Z * 0.3 * tight, anywhere) || !clear(px, pz, px + s * X * 1.5 * tight, pz + s * Z * 1.5 * tight)) continue; const out = hypot(px, pz), ex = px + s * X * 1.5 * tight, ez = pz + s * Z * 1.5 * tight, o = hypot(ex, ez), tx = -pz / out * w, tz = px / out * w; let wet = 0; for (let k = 1; k < 5; k++) if (this.wet(px + s * X * 0.1 * k, pz + s * Z * 0.1 * k) > 0.004) wet += 0.2; for (let k = 2; k < 8; k++) { const d = 0.2 * k; wet -= 9 * max(0, land.at(px + s * X * d, pz + s * Z * d) - land.at(px, pz) - 0.36 * max(0, d - 0.42)); } const q = X * tx + Z * tz + wet - (near(this.J, px, pz, px + s * X * 1.5, pz + s * Z * 1.5) < 0.6 ? 3 : 0) - (this.trees.some((t) => near(t, ex, ez, ex - ez / o * w * s * 1.8, ez + ex / o * w * s * 1.8) < 0.5) ? 4 : 0);       // (and not low across the jelly's way, nor up into a tree where it turns)
      if (q > best) { best = q; to = b; long = tight; } } return to === null && !anywhere ? run(px, pz, s, true) : to; };
    // off a perch, or on to it: straight out from the trunk it is on, or as near that as is clear
    const out = (p) => { tight = 1; let own = null, d = 1; for (const t of this.trees) { const q = hypot(t.x - p.x, t.z - p.z); if (q < d) { d = q; own = t; } } const b = own ? atan2(p.x - own.x, p.z - own.z) : a.own * TAU; for (let i = 0; i < 13; i++) { const c = b + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.24; if (clear(p.x, p.z, p.x + sin(c) * 1.5, p.z + cos(c) * 1.5, own || p)) return c; } return null; };
    const from = a.perch, off = from ? out(from) : run(a.x, a.z, 1), S = from ? 1 : long, high = to.y !== undefined, back = high ? out(to) : null, on = high ? back === null ? null : back + PI : run(to.x, to.z, -1), T = high ? 1 : long; if (off === null || on === null) return false;
    let n = 0; const put = (px, y, pz) => { P[n * 3] = px; P[n * 3 + 1] = y; P[n * 3 + 2] = pz; n++; }, low = (px, pz) => max(land.at(px, pz), land.level(px, pz)), X = sin(off), Z = cos(off), U = sin(on), V = cos(on), over = (px, pz, y) => put(px, max(low(px, pz) + y, land.at(px, pz) + min(y, 0.3)), pz);
    const go = (d, y) => over(a.x + X * d, a.z + Z * d, y), drop = (d, y) => put(a.x + X * d, max(from.y + y, low(a.x + X * d, a.z + Z * d) + 0.3), a.z + Z * d);
    if (from) { put(a.x, a.y, a.z); drop(0.22, 0.02); drop(0.7, 0.06); drop(1.5, 0.3); } else { put(a.x, low(a.x, a.z), a.z); go(0.14 * S, 0); go(0.3 * S, 0.008); go(0.78 * S, 0.31); go(1.5 * S, 0.75); }
    // (it stands on one leg up there: so that foot is what comes down on the perch)
    const side = high ? (a.leg ? 1 : -1) * HIP * a.size : 0, x = to.x + V * side, z = to.z - U * side, cx = P[n * 3 - 3], cz = P[n * 3 - 1], ex = x - U * 1.5 * T, ez = z - V * 1.5 * T, r0 = hypot(cx, cz), r1 = hypot(ex, ez), a0 = atan2(cz, cx), arc = ((atan2(ez, ex) - a0) * w % TAU + TAU) % TAU, all = arc + (hops ? arc > 0.9 ? 0 : TAU : (arc < PI ? TAU : 0) + (wide ? 0 : TAU)), many = max(5, Math.ceil(all / 0.55)), y0 = P[n * 3 - 2], y1 = high ? max(to.y + 0.3, low(ex, ez) + 0.5) : low(ex, ez) + 0.78, ring = n - 1;
    for (let i = 1; i < many; i++) { const near = min(1, i / 3.5), last = min(1, (many - i) / 3.5), b = a0 + w * all * i / many, r = mix(r0, R, smooth(0, 1, near)) + (r1 - R) * (1 - smooth(0, 1, last)), px = cos(b) * r, pz = sin(b) * r; put(px, max(min(mix(y0, H, smooth(0, 1, near)), mix(y1, H, smooth(0, 1, last))) + 0.05 * sin(i * 1.7 + a.own * 9), land.at(px, pz) + (wide ? 0.25 : 0.5)), pz); }
    put(ex, high ? y1 : max(low(ex, ez) + 0.75, 0), ez);
    // (over the trees: and where one stands by the first stretch up there or the last, that much higher at the far end of it, since it is low at the near one)
    for (let i = ring; i < n - 1; i++) for (const t of this.trees) if (near(t, P[i * 3], P[i * 3 + 2], P[i * 3 + 3], P[i * 3 + 5]) < 0.5) for (const [k, q] of [[i, i + 1], [i + 1, i]]) if (k > ring && k < n - 1) {
      const top = t.y + t.tall + 0.25, dx = P[q * 3] - P[k * 3], dz = P[q * 3 + 2] - P[k * 3 + 2], u = q > ring && q < n - 1 ? 0 : clamp(((t.x - P[k * 3]) * dx + (t.z - P[k * 3 + 2]) * dz) / (dx * dx + dz * dz), 0, 0.5); P[k * 3 + 1] = max(P[k * 3 + 1], (top - u * P[q * 3 + 1]) / (1 - u));
    }
    if (high) { put(x - U * 0.7, max(to.y + 0.12, low(x - U * 0.7, z - V * 0.7) + 0.2), z - V * 0.7); put(x - U * 0.25, to.y + 0.045, z - V * 0.25); put(x, to.y, z); }
    else { for (const [d, y] of [[0.78, 0.31], [0.3, 0.008], [0.14, 0]]) over(x - U * d * T, z - V * d * T, y); put(x, low(x, z), z); }
    a.points = n; a.u = 0; a.gone = 0; a.end = 0; let [qx, qy, qz] = P; for (let i = 1; i <= (n - 1) * 5; i++) { const [px, py, pz] = this.along(a, min(n - 1, i / 5), _d); a.end += hypot(px - qx, py - qy, pz - qz); qx = px; qy = py; qz = pz; }
    a.gx = x; a.gz = z; return true;
  }
  // a place on that curve, `u` points along it
  along(a, u, out) { const P = a.path, n = a.points, i = min(n - 2, Math.floor(u)), k = u - i, A = max(0, i - 1) * 3, B = i * 3, C = (i + 1) * 3, D = min(n - 1, i + 2) * 3; for (let j = 0; j < 3; j++) { const p = P[A + j], q = P[B + j], r = P[C + j], s = P[D + j]; out[j] = 0.5 * (2 * q + (r - p) * k + (2 * p - 5 * q + 4 * r - s) * k * k + (3 * q - p - 3 * r + s) * k * k * k); } return out; }
  off(a, to, wait, hops, wide) { if (!this.plan(a, to, hops, wide)) return false; a.mode = 'fly'; a.wait = wait; a.speed = 0; a.step = 0; a.phase = 0; a.goal = to; this.flights++; return true; }
  // a flock up together: every one to a place in its own pool (the one it lives in, if that is awake), though not the one it left
  rise(F, all, wide, wait = (a) => 0.3 + 2.2 * this.random() * a.own) { all.forEach((a, i) => { if (this.livelyAt(a.born.x, a.born.z) > 0.6) a.flock = a.born; const { stands } = a.flock; for (let k = 1; k <= stands.length; k++) { const p = stands[(i + k) % stands.length]; if (!this.birds.some((b) => b !== a && (b.goal === p || (b.flock !== F && b.mode !== 'fly' && hypot(b.x - p.x, b.z - p.z) < 0.2 * BIG))) && this.off(a, p, wait(a), false, wide)) return; } }); }
  // something has come right up to one of a flock: all of it goes, that one first and the rest as the fright gets to them, low over the water and off round the brine
  flush(a, pos) { const F = a.flock, all = this.birds.filter((b) => b.flock === F && !b.dozes && (b.mode === 'feed' || b.mode === 'look' || b.mode === 'away')); if (F.flushed > 0 || all.length < 3) return false; F.flushed = 40; this.flushes++; this.rise(F, all, true, (b) => 0.05 + 0.9 * hypot(b.x - pos.x, b.z - pos.z)); return a.mode === 'fly'; }
  together() { for (const F of this.flocks) this.rise(F, this.birds.filter((a) => a.flock === F && a.mode !== 'fly')); }
  // one by itself, to another pool that is awake: home, if it has been away; failing that round to its own again
  flit(a, wait = 0) {
    const can = (F) => F.stands.filter((p) => this.livelyAt(p.x, p.z) > 0.6 && hypot(p.x - a.x, p.z - a.z) > 0.3 && !this.taken(a, p.x, p.z, 0.2 * BIG)), others = this.flocks.filter((F) => F !== a.flock).sort(() => this.random() - 0.5); if (a.flock !== a.born && this.random() < 0.6) others.unshift(a.born);
    for (const F of [...(a.perch ? [a.flock] : []), ...others, a.flock]) for (const p of can(F)) if (this.off(a, p, wait, true)) { a.flock = F; return true; }
    return false;
  }
  // now and then one of the flocks, all of it that is up: once round far out over the brine, and home. Sometimes one of them comes down on a dead tree instead, for a while
  outing(F, all) { const up = this.perches.filter((p) => !this.birds.some((b) => b.goal === p)); if (up.length && this.random() < 0.3 && this.off(all[0], up[(this.random() * up.length) | 0], 0.4, true)) all = all.slice(1); this.rise(F, all, true); }
  // up there: on one leg, looking about, seeing to its feathers; till it has had enough, or the tree gives
  perched(a, dt) {
    const to = a.to, t = this.t + a.own * 50; this.rest(a); this.hold(a, sin(t * 0.21) > 0.45 ? POSE.preen : POSE.up, POSE.easy, 0.6, sin(t * 0.21) > 0.45 ? 0 : 0.9 * sin(t * 0.37)); a.rate = 0.8; to[AT.lift0 + 1 - a.leg] = 1; to[AT.aside] = (a.leg ? -1 : 1) * 0.0105; to[AT.roll] = 0.04 * sin(t * 1.3);
    if ((a.left -= dt) < 0 || !this.perches.includes(a.perch)) a.left = this.flit(a) ? 0 : 1;
  }
  fly(a, dt) {
    dt *= WILD; const to = a.to, D = _d; this.rest(a); a.rate = 1.25;
    if (a.wait > 0) { a.wait -= dt; this.hold(a, POSE.up); a.speed = 0; if (a.wait <= 0) this.say('bird-call', a, 0.8); if (a.wait > 0) { const w = wrap(atan2(a.path[3] - a.path[0], a.path[5] - a.path[2]) - a.yaw); a.yaw += clamp(w, -1, 1) * min(1, dt * 4); return; } }
    const left = max(0, a.end - a.gone), fast = min(CRUISE, AIR * sqrt(0.02 + 2.6 * a.gone), AIR * sqrt(0.012 + 1.5 * left)); a.speed += (fast - a.speed) * min(1, dt * 6);
    const x = a.x, z = a.z, y = a.y; for (let i = 0; i < 4; i++) { this.along(a, a.u, D); const X = D[0], Y = D[1], Z = D[2]; this.along(a, min(a.points - 1, a.u + 0.01), D); a.u = min(a.points - 1, a.u + a.speed * dt / 4 / max(0.05, hypot(D[0] - X, D[1] - Y, D[2] - Z) / 0.01)); }      // (as fast wherever its points lie closer together)
    this.along(a, a.u, D); a.gone += a.speed * dt; a.x = D[0]; a.z = D[2];
    const ground = this.land.at(a.x, a.z), lies = max(ground, this.land.level(a.x, a.z)), over = D[1] - lies, sunk = (lies - ground) * (1 - (a.perch ? 1 : smooth(0, 0.3, a.gone)) * (a.goal.y ? 1 : smooth(0, 0.34, left))); a.y += clamp(max(lies, D[1]) - sunk - a.y, -1.5 * dt, 2.4 * dt);     // (it runs along on top of the water, and sinks to its feet's depth as it slows)
    const w = hypot(a.x - x, a.z - z) > 1e-5 ? wrap(atan2(a.x - x, a.z - z) - a.yaw) : 0, turn = w * min(1, dt * 9); a.yaw += turn; const high = over > 0.03, slope = dt > 0 ? clamp(atan2(a.y - y, a.speed * dt), -0.7, 0.8) : 0, flare = smooth(1.25, 0.5, left) * smooth(0.02, 0.3, left);
    a.phase += dt * PACE / BIG * TAU * (high ? 2.7 + 0.9 * smooth(0.02, 0.5, slope) + 0.5 * flare : 3.4) * (1.06 - 0.12 * a.own); const glide = high && left > 2 ? smooth(0.62, 0.9, sin(this.t * 0.55 + a.own * 30)) * smooth(0.25, 0.05, slope) : 0, stop = smooth(0.02, 0.16, left);
    this.hold(a, POSE.fly, POSE.up, max(smooth(0.5, 0.1, a.gone) * 0.7, flare * 0.55, 1 - stop)); for (let i = 0; i < 5; i++) to[i] += slope * 0.7 * stop * (high ? 1 : 0); to[AT.headUp] += slope * 0.4 * stop;
    to[AT.tip] = (high ? slope * 0.75 : 0.12) + 0.42 * flare; to[AT.roll] = clamp(dt > 0 ? -turn / dt * 0.34 : 0, -0.6, 0.6) * (high ? 1 : 0); to[AT.air] = high && left > 0.72 ? 1 : 0; to[AT.open0] = to[AT.open1] = stop; to[AT.flap] = stop * (1 - 0.88 * glide) * (0.75 + 0.25 * smooth(0, 0.4, slope)); to[AT.rise0] = to[AT.rise1] = 0.08 + 0.1 * glide + 0.22 * flare; to[AT.twist] = 0.5 * flare;
    if (a.step === 0) { a.step = 1; this.say('bird-wings', a, 1); this.shed(a, 7, 1, 0.02); } if (a.step === 1 && high) { a.step = 2; if (this.random() < 0.5) this.shed(a, 1, 2); } if (a.step === 2 && !high && left < 1) { a.step = 3; this.say('bird-wings', a, 0.7); this.shed(a, 6, 1, 0.02); if (this.ripples) this.ripples.push(a.x, a.z, 0.04 * BIG, BIG); }
    a.fed = max(a.fed, 1);
    if (a.u >= a.points - 1.001) { a.perch = a.goal.y ? a.goal : null; a.goal = a.perch; a.mode = a.perch ? 'perched' : 'feed'; a.left = a.perch ? 14 + 22 * this.random() : 2 + 2 * this.random(); a.step = 0; a.seen = 0; a.turn = 0.8; a.gx = a.x; a.gz = a.z; a.face = null; a.speed = 0; for (const p of a.feet) { const c = cos(a.yaw), s = sin(a.yaw); p.x = a.x + (p.F[0] * c + p.F[2] * s) * a.size; p.z = a.z + (-p.F[0] * s + p.F[2] * c) * a.size; p.yaw = a.yaw; p.t = 1; p.up = 0; } }
  }

  // --- a frame ------------------------------------------------------------------------
  update(dt, view) {
    const J = this.J = view.player.position; if (!this.ripples) { const R = this.ripples = view.shore.ripples; this.glass.uRipple.value = R.texture; this.glass.uSheet.value = R.middle; for (const p of view.shore.parts) { if (p.trees && p !== this) { this.trees = p.trees; this.wood = p; } if (p.clouds) this.clouds = p.clouds; } }     // (what else lives here: shore-trees.js, shore-shells.js)
    this.t += dt;
    if (dt > 0) { this.plans(dt, view.foes); for (const a of this.birds) this.live(a, dt, J, view.foes); this.fall(dt); }
    this.draw(view);
  }
  // what they do together, thought of four times a second
  plans(dt, bugs) {
    this.voice -= dt; for (const F of this.flocks) if (F.march && (F.march.t += dt) > 7.6) F.march = null;
    if ((this.think += dt) < 0.25) return; dt = this.think; this.think = 0;
    // (a tree that has come down is in their way from then on)
    for (const t of this.trees) if (t.state === 'lies' && !this.felled.has(t)) { this.felled.add(t); for (const b of t.bones) { const p = this.wood.gone(t, b, t.over, _v); this.range.put(p.x, p.y, p.z, b.r); } }
    const up = this.birds.filter((a) => a.mode === 'feed'), A = this.uniforms.uAwake.value, whole = this.flocks.filter((F) => up.filter((a) => a.flock === F).length > 2);
    if (bugs.some((e) => hypot(e.pos.x - this.J.x, e.pos.z - this.J.z) < 1.6)) this.next = max(this.next, 8);      // (never while there is a fight to look at)
    if (!this.flown && up.length === this.birds.length && min(A.x, A.y, A.z) >= 0.999) { if ((this.gather += dt) > 9 && (this.gather > 50 || this.birds.every((a) => a.fed > 20))) {     // (with some colour in all of them)
      this.flown = true; this.together(); this.next = 60 / WILD; } }
    else if ((this.next -= dt) < 0 && whole.length) { const F = whole[(this.random() * whole.length) | 0]; this.next = 60 + 60 * this.random(); this.outing(F, up.filter((a) => a.flock === F)); }
    for (const F of this.flocks) {
      F.flushed = (F.flushed || 0) - dt; if (F.march) continue;
      F.rest = (F.rest ?? 6 + 14 * this.random()) - dt * (up.some((a) => a.flock === F) ? 1 : 0); if (F.rest > 0) continue;
      const mine = up.filter((a) => a.flock === F && a.left <= 0 && a.fed > 12); F.rest = 5; if (mine.length < 2) continue;
      for (let i = 0; i < 14; i++) { const yaw = this.random() * TAU, X = sin(yaw) * 0.36 * PACE, Z = cos(yaw) * 0.36 * PACE; if (!mine.every((a) => this.canGo(a.x, a.z, a.x + X, a.z + Z))) continue; F.march = { t: 0, yaw }; F.rest = 45 + 45 * this.random(); this.marches++; for (const a of mine) { a.mode = 'marching'; a.step = 0; a.beat = -1; } this.say('bird-call', mine[0], 0.6); break; }
    }
  }
  live(a, dt, J, bugs) {
    const near = hypot(J.x - a.x, J.z - a.z), beside = near < NEAR * (0.7 + 0.3 * a.size / BIG) && abs(J.y - a.y) < 0.3, free = a.mode !== 'fly' && a.mode !== 'marching' && a.mode !== 'perched';
    if (beside && free && (a.mode !== 'away' || hypot(a.gx - J.x, a.gz - J.z) < NEAR + 0.04 || a.speed < 0.02 * PACE) && (a.tired -= dt) <= 0) { a.tired = 0.5; this.leave(a, J); }
    // a bug going by has its head turn after it. One that comes close: up, it is off and its flock with it; asleep, it steps out of the way
    if ((a.glance -= dt) < 0) {
      a.glance = 0.25; a.wary = max(0, a.wary - 0.25); a.flee = max(0, a.flee - 0.25);
      if (a.mode === 'asleep' || a.mode === 'feed' || a.mode === 'look') {
        let bug = null, d = 0.42; for (const e of bugs) { const q = hypot(e.pos.x - a.x, e.pos.z - a.z); if (q < d) { d = q; bug = e; } }
        if (bug && d < 0.19 + bug.r && !a.flee) { a.flee = a.dozes ? 6 : 14; if (a.dozes || !(this.flush(a, bug.pos) || this.flit(a))) this.leave(a, bug.pos); }
        else if (bug && !a.wary && a.mode !== 'look') { a.bug = bug; a.eyes.copy(bug.pos); a.mode = 'look'; a.left = 1.5 + this.random(); a.wary = 9 + 8 * this.random(); }
      }
    }
    if (a.startled >= 0 && (a.startled -= dt) < 0) { a.startled = -1; if (a.mode === 'asleep' || a.mode === 'feed' || a.mode === 'look') { if (a.mode !== 'look') this.looks++; a.mode = 'look'; a.bug = null; a.left = 1.9 + 1.4 * this.random(); this.say('bird-call', a, 0.25); } }
    this[a.mode](a, dt, near, J);
    // each part of it goes to where it is wanted as a weight on a spring does, never past it
    const { v, s, to } = a; for (let i = 0; i < v.length; i++) { const w = QUICK[i] * a.rate, d = v[i] - to[i], q = (s[i] + w * d) * dt, e = exp(-w * dt); v[i] = to[i] + (d + q) * e; s[i] = (s[i] - w * q) * e; }
    a.shake = max(0, a.shake - dt * 1.3); a.colour += ((a.dull ? DULL : 1) * clamp(a.fed / a.need) - a.colour) * min(1, dt * 0.8); if (a.perch) { if (a.mode !== 'fly') for (const p of a.feet) { this.wants(a, p); p.t = 1; p.up = 0; p.y = a.perch.y; a.y += (p.y - a.y) * min(1, dt * 5); } } else if (a.mode !== 'fly') { this.feet(a, dt); a.y += (this.footing(a) - a.y) * min(1, dt * 7); }
    const y = this.land.level(a.x, a.z); if (y > -1) a.level = a.mode === 'fly' ? y : a.level + (y - a.level) * min(1, dt * 6); else if (a.mode !== 'fly') a.level += (this.land.at(a.x, a.z) - a.level) * min(1, dt * 3);
  }

  // --- its bones, for the shader --------------------------------------------------------
  // the neck from its five angles: thirteen joints, each as far from the last as ever
  neckOf(a, x, y, z) {
    const { v, joints: J } = a, l = NECK / (JOINTS - 1), swing = v[AT.swing];
    for (let i = 0; ; i++) {
      const u = min(1, (i + 0.5) / (JOINTS - 1)) * 4, k = min(3, Math.floor(u)), q = u - k, s = q * q * (3 - 2 * q), at = (o) => { const A = v[o + max(0, k - 1)], B = v[o + k], C = v[o + k + 1], D = v[o + min(4, k + 2)]; return 0.5 * (2 * B + (C - A) * q + (2 * A - 5 * B + 4 * C - D) * q * q + (3 * B - A - 3 * C + D) * q * q * q) * 0.7 + mix(B, C, s) * 0.3; };
      const t = at(0), side = at(5), o = i * 4; J[o] = x; J[o + 1] = y; J[o + 2] = z; J[o + 3] = side; if (i === JOINTS - 1) return;
      const c = cos(t), dx = sin(side) * c, dy = sin(t), w = swing * (1 - 0.35 * i / JOINTS), S = sin(w), C = cos(w); x += l * (dx * C - dy * S); y += l * (dx * S + dy * C); z += l * cos(side) * c;
    }
  }
  // a leg: from the knee in its feathers to the foot, bent back at the ankle just as far as it must be
  legOf(a, p, body) {
    const { v } = a, c = cos(a.yaw), s = sin(a.yaw), lift = v[AT.lift0 + p.k], back = v[AT.reach0 + p.k], air = v[AT.air], tip = v[AT.tip], K = p.K, A = p.A, F = p.F, runs = a.mode === 'fly' && a.wait <= 0;
    const put = (x, y, z) => { F[0] = x; F[1] = y; F[2] = z; }, on = (x, y, z, k) => { F[0] = mix(F[0], x, k); F[1] = mix(F[1], y, k); F[2] = mix(F[2], z, k); }, ct = cos(tip), st = sin(tip);
    K[0] = body[0] + p.side * HIP; K[1] = body[1] - 0.016 * ct + 0.004 * st; K[2] = body[2] + 0.004 * ct + 0.016 * st;
    if (runs) { const q = a.phase * 0.5 * 1.7 + p.k * PI, k = smooth(0, 0.35, a.speed) * (a.perch || a.goal.y ? 0 : 1); put(p.side * 0.012, 0.002 + max(0, -sin(q)) * 0.05 * k, cos(q) * 0.062 * k); p.shut = max(0, -sin(q)) * k; if (a.v[AT.air] < 0.3 && sin(q) > 0 !== p.down) { p.down = !p.down; if (p.down) this.splash({ x: a.x + p.side * c * 0.012, z: a.z - p.side * s * 0.012 }, 0.7); } }
    else { const dx = (p.x - a.x) / a.size, dz = (p.z - a.z) / a.size; put(dx * c - dz * s, (p.y + p.up - a.y) / a.size, dx * s + dz * c); if (p.t >= 1) p.shut = 0; }
    on(p.side * 0.006, body[1] - 0.0265, body[2] + 0.013, lift); on(p.side * 0.03, body[1] - 0.105, body[2] - 0.155, back); on(p.side * 0.007, body[1] - 0.012 * ct - 0.2 * st, body[2] - 0.2 * ct, air);
    // (which way the ankle goes: back; for one drawn up, back and down under the belly)
    let bx = 0, by = -0.42 * lift, bz = -1, dx = F[0] - K[0], dy = F[1] - K[1], dz = F[2] - K[2], d = hypot(dx, dy, dz) || 1e-4; dx /= d; dy /= d; dz /= d; const reach = SHIN + SHANK, most = max(1, d / (reach * 0.998)), l = SHIN * most, m = SHANK * most, h = (d * d + l * l - m * m) / (2 * d), out = sqrt(max(0, l * l - h * h)), dot = by * dy + bz * dz;
    bx -= dx * dot; by -= dy * dot; bz -= dz * dot; const q = hypot(bx, by, bz) || 1; A[0] = K[0] + dx * h + bx / q * out; A[1] = K[1] + dy * h + by / q * out; A[2] = K[2] + dz * h + bz / q * out;
    const loose = max(lift, back, air); p.close = max(p.shut, loose * 0.95); p.droop = max(p.shut * 0.9, lift * 0.1, back * 1.3, air * 1.5); p.turn = loose > 0.5 ? 0 : wrap(p.yaw - a.yaw); if (runs) p.turn = 0;
  }
  write(a, row) {
    const D = this.data, { v, joints } = a, o = row * WIDE * 4, set = (i, x, y, z, w) => { const k = o + i * 4; D[k] = x; D[k + 1] = y; D[k + 2] = z; D[k + 3] = w; }, t = this.t + a.own * 50;
    const flap = v[AT.flap], beat = sin(a.phase), lag = cos(a.phase - 0.5), breath = sin(t * (a.dozes ? 1.15 : 1.9)), walk = a.feet[0].t < 1 ? a.feet[0].t : a.feet[1].t < 1 ? a.feet[1].t : 0, body = [v[AT.aside], STAND * v[AT.high] - 0.004 * a.speed / (0.15 * PACE) * (a.mode === 'fly' ? 0 : cos(walk * PI) ** 2) - 0.01 * flap * beat, 0], tip = v[AT.tip], ct = cos(tip), st = sin(tip), roll = v[AT.roll] + 0.13 * a.shake * sin(this.t * 34);
    if (flap > 0.01 && a.mode === 'fly' && a.v[AT.air] < 0.5) body[1] -= 0.008;
    this.neckOf(a, body[0], body[1] + SOCKET[0] * ct + SOCKET[1] * st, body[2] + SOCKET[1] * ct - SOCKET[0] * st);
    set(0, a.x, a.y, a.z, a.size); set(1, a.yaw, tip, roll, a.own); set(2, ...body, breath); set(3, a.colour, a.salt, v[AT.lid] * (sin(t * 0.7) > 0.992 ? 0.1 : 1), v[AT.bill]); set(4, v[AT.headUp], v[AT.headAside], v[AT.headOver], a.level);
    for (const i of [0, 1]) set(5 + i, v[AT.open0 + i], v[AT.rise0 + i] + flap * (0.12 + 0.72 * beat), v[AT.flex] - flap * (0.6 + 2.6 * lag), v[AT.twist] + 0.45 * flap * lag);
    D.set(joints, o + 28);
    a.feet.forEach((p, i) => { this.legOf(a, p, body); const q = 20 + i * 3; set(q, p.K[0], p.K[1], p.K[2], p.turn); set(q + 1, p.A[0], p.A[1], p.A[2], p.close); set(q + 2, p.F[0], p.F[1], p.F[2], p.droop); });
    set(26, v[AT.ruff] + a.shake * (0.7 + 0.3 * sin(this.t * 40)), 0, 0, 0);
    a.at.set(a.x, a.y + 0.24 * a.size, a.z);
  }
  // the birds in view: the nearest finely made, and in still water all of them again
  draw({ camera, low, high, renderer }) {
    camera.updateMatrixWorld(); _view.setFromProjectionMatrix(_vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth); const C = camera.position, { near, far, likeness, shades } = this;
    let n = 0, f_ = 0, g = 0, l = 0, s = 0; for (const a of this.birds) a.off = hypot(a.x - C.x, a.y + 0.25 * BIG - C.y, a.z - C.z);
    for (const a of this.order.sort((a, b) => a.off - b.off)) {
      this.write(a, n); _ball.center.copy(a.at).y -= 0.1 * BIG; _ball.radius = 0.42 * BIG; const seen = _view.intersectsSphere(_ball), over = a.y - a.level; _ball.center.y = 2 * a.level - a.at.y; const down = a.off < (high ? 5.5 : 4.5) && _view.intersectsSphere(_ball); _ball.center.copy(a.at); _ball.radius = 1.25 * BIG; const cast = a.off < 4 && a.y - this.land.at(a.x, a.z) < 0.3 && _view.intersectsSphere(_ball);
      if (seen) { if (f_ < (low ? 1 : high ? 3 : 2) && a.off < 2.6 * BIG) near.row.array[f_++] = n; else far.row.array[g++] = n; } if (down) likeness.row.array[l++] = n; if (cast && !low) shades.row.array[s++] = n;
      if (seen || down || cast) n++;
    }
    for (const [m, k] of [[near, f_], [far, g], [likeness, l], [shades, s]]) { m.g.instanceCount = k; m.m.visible = k > 0; if (k) m.row.needsUpdate = true; }
    if (n) this.picture.needsUpdate = true;
    this.triangles = f_ * near.triangles + (g + l) * far.triangles + s * shades.triangles;
    this.loose.m.visible = !!this.loose.busy; if (this.loose.busy) { this.loose.m.material.uniforms.uScale.value = renderer.getDrawingBufferSize(_size).y * 0.5 * camera.projectionMatrix.elements[5]; }
  }
}
