// The Morrowstrand's ground: sand. Its pictures (worked out once, from the land) and its shader, which draws the sand and the three rocks that stand in it.
//
//   rockPicture   what a spot is made of besides sand: black rock, sandstone, salt, and how loose its sand lies
//   shadePicture  what lies in the shade of the low light. It never moves here, so a dune's long shadow costs nothing (shore-salt.js has the same)
//
// Sand is what the water and the wind did last. Blown sand lies in ripples across the wind; under the tide it lies in ripples across the waves, which is the
// swell's own clock drawn on the ground (coast-swell.js `T`). Where the sea has just been it is dark and full and holds the sky; that sinks away in a few seconds, and leaves a
// thread of foam and of blue light at the highest place each wave got to. The jelly's weight presses the water out of it: wet sand goes pale round it.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { CELL, HALF, N, PLAY, noise, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { RIPPLE } from './jungle-water.js';
import { GRIT, gritUniforms } from './jungle-textures.js';
import { PERIOD, SWELL } from './coast-swell.js';
import { SKY } from './coast-horizon.js';

const f = (x) => x.toFixed(5), SINKS = 5;      // SINKS: the most patches of sinking sand a coast has (coast-land.js)

export function rockPicture(land) {
  const d = new Uint8Array(N * N * 4), wander = noise(rng(land.seed + 71)), { m, b } = land; for (let k = 0; k < d.length; k++) d[k] = 255 * Math.max(0, Math.min(1, land.rock[k]));
  // (along the old cliff one rock goes over into the next in bays and tongues: the land has it change on a line)
  for (let k = 0; k < N * N; k++) {
    const x = (k % N + 0.5) * CELL - HALF, z = (((k / N) | 0) + 0.5) * CELL - HALF, o = Math.max(Math.abs(x), Math.abs(z)) - PLAY; let up = o > 0 ? land.wall(x, z) : 0; if (up <= 0) continue; up *= smooth(0.08, 0.16, o);      // (sand lies against its foot)
   
    const v = x * b[0] + z * b[1] + 0.8 * wander(x / 0.7, z / 0.7) + 0.3 * wander(x / 0.21 + 9, z / 0.21), salty = smooth(1.7, 2.5, v), black = smooth(-1.6, -2, v); d[k * 4] = 255 * up * black; d[k * 4 + 1] = 255 * up * (1 - black); d[k * 4 + 2] = 255 * up * salty;
  }
  return Object.assign(new THREE.DataTexture(d, N, N, THREE.RGBAFormat), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
}

// what every shader of the coast shares besides the jungle's own: put in the same object, before any material is made of it
export function sandUniforms(land) {
  const c = (n, d) => ({ value: lit(n, d) });
  return {
    ...gritUniforms('coast'),
    uRock: { value: rockPicture(land) }, uSandA: c('coast-sand-low', '#6d6762'), uSandB: c('coast-sand', '#a89d8e'), uSandC: c('coast-sand-dune', '#b5a792'), uBlack: c('coast-basalt', '#3a3f4a'), uBlackWorn: c('coast-basalt-worn', '#7a8394'), uStone: c('coast-stone', '#7d6459'), uStoneB: c('coast-stone-pale', '#a9947f'), uSaltA: c('coast-salt', '#8f99ac'), uSaltB: c('coast-salt-pale', '#b4bccb'), uTrail: c('coast-trail', '#63cdb9'), uFireLow: c('coast-sea-fire', '#3f8fe8'), uFoamLow: c('coast-sea-foam', '#d6dde6'),
    uSinks: { value: Array.from({ length: SINKS }, (_, i) => { const q = land.sinks[i]; return q ? new THREE.Vector4(q.x, q.z, q.r, i * 0.37) : new THREE.Vector4(99, 99, 1, 0); }) }, uSinkRim: { value: Array.from({ length: SINKS }, (_, i) => new THREE.Vector2(land.sinks[i]?.a1 ?? 0, land.sinks[i]?.a2 ?? 0)) }, uSwirl: { value: 0 },      // where sand gives way: (x, z, how wide, a number of its own), how its rim runs (coast-land.js `edge`), and how far it has turned (s: coast-sinks.js)
    uSinkLook: { value: new THREE.Vector3(...LOOK.nums('coast-sink-look', [1, 1, 1])) },
    uWindWay: { value: new THREE.Vector2(land.wind.x, land.wind.z) }, uBlown: { value: LOOK.num('coast-air-sand', 0.5) }, uSandLook: { value: new THREE.Vector4(...LOOK.nums('coast-sand-look', [1, 1, 0.5, 0.8])) },   // how deep its ripples are, how dark it goes wet, how much it glints, how much of the sky it holds
  };
}

// What the three rocks look like close up: for the ground, and for what stands on it (coast-rocks.js, which also makes uBeds, uPits and uDrawn). Each takes where in the rock a point lies (m),
// which way it faces there (`w`: shared out over three walls to be looked at from, facesOf), and how much of it one pixel covers; gives its colour, and leans `n` by its grain
export const ROCK = /* glsl */`
${GRIT}
uniform sampler2D uBeds, uPits; uniform vec3 uBlack, uBlackWorn, uStone, uStoneB, uSaltA, uSaltB;    // uBeds: for every height, how pale the bed there is, how hard, how far to the next, how red. uPits: holes, how their sides lean, how deep they are
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 facesOf(vec3 n) { vec3 w = pow(abs(n), vec3(4.0)); return w / (w.x + w.y + w.z); }
vec4 grainAt(vec3 p, vec3 w) { return texture2D(uNoise, p.xz) * w.y + texture2D(uNoise, p.xy + 0.37) * w.z + texture2D(uNoise, p.zy + 0.71) * w.x; }
// Black rock. own: the number of the column it is; column: 1 if it is one (it has cooled in lengths, joint over joint); worn: how rubbed its edge is here
vec3 basaltAt(vec3 p, inout vec3 n, vec3 w, float own, float column, float worn, float px) {
  vec4 a = grainAt(p * 1.3 + own, w), b = grainAt(p * 7.1 + own * 3.0, w), c = grainAt(p * 27.0, w); float fine = smoothstep(0.005, 0.0014, px), sheer = column * (1.0 - smoothstep(0.5, 0.85, n.y));
  float y = p.y * (8.0 + 7.0 * own) + own * 31.0 + 0.22 * (b.r - 0.5), k = fract(y), near = min(k, 1.0 - k), one = dice(vec2(floor(y), own * 91.0));
  vec3 col = uBlack * (0.55 + 0.75 * b.g + 0.5 * (a.r - 0.5) + 0.5 * (own - 0.5) * column + 0.3 * (one - 0.5) * sheer);
  col = mix(col, uBlackWorn * (0.5 + 0.9 * b.g), clamp(worn * smoothstep(0.34, 0.62, c.g * 0.55 + b.g * 0.3 + a.g * 0.2), 0.0, 1.0));      // (rubbed pale along its edges, chip by chip)
  n.y += sheer * (smoothstep(0.8, 1.0, k) - smoothstep(0.2, 0.0, k)) * 0.55 * smoothstep(0.012, 0.004, px); col *= 1.0 - 0.65 * sheer * smoothstep(0.035 + px * 6.0, 0.0, near);
  col = mix(col, uSaltA * 0.42, 0.4 * smoothstep(0.5, 0.66, a.a * 0.6 + b.g * 0.25 + c.g * 0.15) * smoothstep(0.3, 0.9, n.y));      // (what the spray has left on it as it dried)
  n = normalize(n + (b.gbr - 0.5) * 0.4 + (c.gbr - 0.5) * 0.55 * fine); gritOn(1.0, p, w, 1.0, col, n); return col;
}
// Sandstone: beds one on another, level right through it, and the holes the wind has eaten in the soft ones. eat: how much more of those there are here; cave: how deep in one this is
vec3 stoneAt(vec3 p, inout vec3 n, vec3 w, float eat, float px, out float cave) {
  vec4 a = grainAt(p * 0.83, w), b = grainAt(p * 3.9, w), c = grainAt(p * 21.0, w); float fine = smoothstep(0.006, 0.0016, px), up = abs(n.y), sheer = 1.0 - smoothstep(0.5, 0.88, up), side = smoothstep(0.35, 0.65, w.x / (w.x + w.z + 1e-4)), y = p.y + 0.014 * (a.r - 0.5);
  vec4 bed = texture2D(uBeds, vec2((y + 0.4) / 1.8, 0.5)); float lines = mix(texture2D(uNoise, vec2(p.x * 0.5, y * 17.0)).g, texture2D(uNoise, vec2(p.z * 0.5, y * 17.0)).g, side) - 0.5, rain = mix(texture2D(uNoise, vec2(p.x * 2.1, y * 0.24)).g, texture2D(uNoise, vec2(p.z * 2.1, y * 0.24)).g, side);
  vec3 col = mix(uStone, uStoneB, clamp(mix(0.5, bed.r, 0.45 + 0.55 * sheer) + 0.45 * (b.g - 0.5) * (0.4 + 0.6 * sheer) + 0.4 * (a.g - 0.5) + lines * (0.3 + 0.7 * sheer) + 0.25 * (c.b - 0.5) * fine, 0.0, 1.0)); col *= mix(vec3(1.0), vec3(1.05, 0.88, 0.82), bed.a * 0.7);
  col *= 1.0 - 0.3 * smoothstep(0.52, 0.7, rain) * sheer;                          // (dark where rain runs down it)
  col *= 1.0 - 0.6 * sheer * smoothstep(0.0035 + px, 0.0, bed.b * 0.03);           // (the join of two beds)
  // small holes, in droves, where the bed is soft; and on top a shallow pan here and there
  vec4 h = mix(texture2D(uPits, vec2(p.x, y) * 3.1), texture2D(uPits, vec2(p.z, y) * 3.1), side), s = mix(texture2D(uPits, vec2(p.x + 0.3, y) * 7.3), texture2D(uPits, vec2(p.z + 0.3, y) * 7.3), side);
  float big = smoothstep(0.53, 0.65, a.g * 0.5 + b.r * 0.3 + 0.28 * (1.0 - bed.g) + eat) * sheer, small = smoothstep(0.5, 0.64, a.a * 0.5 + b.a * 0.3 + 0.3 * (1.0 - bed.g) + eat * 0.6) * sheer * smoothstep(0.009, 0.004, px); cave = max(h.b * big, s.b * small * 0.7);
  vec3 along = mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), side); vec2 lean = (h.rg - 0.5) * big * 3.2 + (s.rg - 0.5) * small * 2.4;
  vec4 pan = texture2D(uPits, p.xz * 1.3 + 0.2); float flat_ = smoothstep(0.8, 0.95, up) * smoothstep(0.56, 0.7, a.a * 0.7 + b.r * 0.3); cave = max(cave, pan.b * flat_ * 0.35); n += vec3(pan.r - 0.5, 0.0, pan.g - 0.5) * flat_ * 0.8;
  n = normalize(n + along * lean.x + vec3(0.0, lean.y + 0.5 * sheer * (smoothstep(0.012, 0.0, bed.b * 0.03) * (bed.g - 0.4)), 0.0) + (b.gbr - 0.5) * 0.3 + (c.gbr - 0.5) * 0.5 * fine); gritOn(2.0, p, w, 1.0 - 0.7 * cave, col, n);
  return col;
}
vec3 bleached(vec3 stone, float much) { return mix(stone, uSaltA * (0.35 + 1.3 * dot(stone, vec3(0.4)) / dot(uStoneB, vec3(0.4))), 0.6 * smoothstep(0.0, 0.7, much)); }      // (where the salt has got into it)
// Salt grown over a face: knobs and grains of it, a little thicker where it has run
vec3 crustAt(vec3 p, inout vec3 n, vec3 w, float px) {
  vec4 a = grainAt(p * 1.1, w), b = grainAt(p * 5.3, w), c = grainAt(p * 23.0, w); float fine = smoothstep(0.006, 0.0016, px);
  n = normalize(n + (b.gbr - 0.5) * 0.5 + (c.gbr - 0.5) * 0.7 * fine);
  return mix(uSaltA, uSaltB, clamp(0.4 + 0.9 * (b.g - 0.5) + 0.5 * (a.g - 0.5) + 0.4 * (c.b - 0.5), 0.0, 1.0)) * (0.72 + 0.4 * a.r);
}
`;

const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vAt, vN; uniform highp sampler2D uDrawn; const float CELL = ${f(CELL)};
float lies(vec2 p) { return texture2D(uDrawn, p / ${f(2 * HALF)} + 0.5).r; }      // (how high it is drawn: under a rock that stands on it, lower than it is stood on)
void main() {
  vec2 p = position.xz, e = vec2(CELL, 0.0); vAt = vec3(p.x, lies(p), p.y); vN = normalize(vec3(lies(p - e) - lies(p + e), 2.0 * CELL, lies(p - e.yx) - lies(p + e.yx)));
  vec4 mvPosition = viewMatrix * vec4(vAt, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${SKY}
${SWELL}
${RIPPLE}
${ROCK}
uniform sampler2D uPaint, uRock;     // uPaint r: the trails' light, g: shade, b: where the sand gives way (coast-sinks.js)
uniform vec3 uSandA, uSandB, uSandC, uTrail, uFireLow, uFoamLow;
uniform vec4 uSandLook; uniform vec2 uWindWay; uniform float uBlown;      // uBlown: how much of the sand smokes along the ground in a gust
uniform vec4 uSinks[${SINKS}]; uniform vec2 uSinkRim[${SINKS}]; uniform vec3 uSinkLook; uniform float uSwirl;      // uSinkLook: how deep the swirl's furrows are, how dark its middle, how pale the grains that slide in
varying vec3 vAt, vN;
//FLOW
// Sinking sand at p. Everything in it lies along arms that wind in to the middle, and slides down them, finer and finer: a turn that never winds itself up. Gives how far in p is (0 the middle, 1 the
// rim, where it takes hold), how much of a furrow it lies on, and how many grains ride by; and which way the ground leans there
vec3 swirlAt(vec2 p, float px, out vec2 lean) {
  vec4 s = uSinks[0]; vec2 e = uSinkRim[0]; float near = 99.0; for (int i = 0; i < ${SINKS}; i++) { vec2 q = p - uSinks[i].xy; float d = dot(q, q); if (d < near) { near = d; s = uSinks[i]; e = uSinkRim[i]; } }
  vec2 q = p - s.xy; float d = max(0.004, length(q)), a = atan(q.y, q.x), in_ = d / (s.z * (1.0 + 0.13 * cos(2.0 * (a - e.x)) + 0.07 * sin(3.0 * a + e.y))), deep = log(d / s.z), turn = a / 6.283185;
  vec2 out_ = q / d; float lod = log2(max(1.0, px / d * 420.0));      // (its own: across the seam of the turn the picture's would jump)
  float arm = 3.0 * turn + 1.1 * deep + s.w + 0.06 * uSwirl, along = 0.42 * deep + 0.032 * uSwirl;
  vec4 wide = texture2DLodEXT(uNoise, vec2(arm, along), lod), thin = texture2DLodEXT(uNoise, vec2(arm * 3.0, along * 2.0 + 0.3), lod + 1.5), grain = texture2DLodEXT(uNoise, vec2(arm * 5.0 + 0.5, along * 14.0), lod + 2.3);
  float furrow = clamp(0.5 + 1.4 * (0.62 * wide.g + 0.38 * thin.b - 0.5), 0.0, 1.0); lean = normalize(vec2(-out_.y, out_.x) * 0.48 + out_ * 1.1) * (furrow - 0.5) * 1.5 * uSinkLook.x + out_ * 0.22 * smoothstep(0.0, 0.3, in_);
  return vec3(in_, furrow, smoothstep(0.58, 0.72, grain.g * 0.7 + thin.g * 0.3));
}
// a ripple of sand, 0..1 over one: a long back and a short steep front
float ridge(float u, float sharp) { float x = fract(u); return smoothstep(0.0, sharp, x) * smoothstep(1.0, sharp, x); }
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vAt.xz, m = onMap(p); vec3 eye = cameraPosition - vAt, n0 = normalize(vN); float far = length(eye), px = max(length(dFdx(vAt)), length(dFdy(vAt))); gritFrom(vAt, far);
  vec4 w = texture2D(uWeave, m), ground = texture2D(uGlowMap, m), paint = texture2D(uPaint, m), rock = texture2D(uRock, m), tide = swellAt(p);
  vec4 a = texture2D(uNoise, p * 0.43 + 0.3), b = texture2D(uNoise, p * 1.9), c = texture2D(uNoise, p * 8.3), g = texture2D(uNoise, p * 27.0);
  float ragged = 0.7 * (b.g - 0.5) + 0.35 * (c.g - 0.5), black = smoothstep(0.42, 0.58, rock.r + 0.5 * ragged), stone = max(smoothstep(0.42, 0.58, rock.g + 0.5 * ragged), smoothstep(0.7, 0.58, n0.y + 0.2 * ragged) * smoothstep(0.05, 0.1, vAt.y) * smoothstep(0.01, 0.04, rock.g)) * (1.0 - black),      // (by the Comb, what stands steeper than sand can lie is stone)
    sand = 1.0 - max(black, stone), loose = rock.a * sand, cover = 1.0;
  float split = 0.0, rill = 0.0, clod = 0.5, flow = 1.0;
  #ifdef RUN      // (sand that has run down a dune, laid over the ground: coast-slip.js. Dry, smooth but for its runs, torn at the edges, and worn away again until the ripples under it are back)
    black = stone = 0.0; sand = loose = 1.0; float up = vRun.y + 0.05 * (c.g - 0.5), wide = abs(vRun.x) + 0.35 * (b.g - 0.5) + 0.12 * (c.r - 0.5), back = smoothstep(BACK.x, BACK.y, vRun.w);
    cover = smoothstep(0.0, 0.016, vHow.w - vRun.y + 0.09 * (c.g - 0.5) + 0.05 * (b.r - 0.5) - 0.006) * smoothstep(-0.03, 0.02, up) * smoothstep(1.0, 0.86, wide) * smoothstep(1.35 * back - 0.35, 1.35 * back, 0.5 + 0.9 * (b.g - 0.5) + 0.7 * (c.b - 0.5)); 
    #ifdef SLIP      // (while it hums: the crest splits, crack behind crack, and sand trickles out of them in threads. Once it goes they are the scar it leaves)
      split = splitAt(vRun, vHow.z, b, c) * (1.0 - back); rill = rillAt(vRun, vHow.z, c) * smoothstep(1.0, 0.6, goneAt(vRun.w) * 2.0);
      float d0 = vHow.w - vRun.y; { vec4 q = texture2D(uNoise, vec2(vRun.x * 1.9 + vHow.z, d0 * 5.0 - vRun.w * 0.25)), q2 = texture2D(uNoise, vec2(vRun.x * 4.3 - vHow.z, d0 * 11.0 - vRun.w * 0.7)); clod = 0.6 * q.g + 0.4 * q2.b; }
      flow = cover; float ahead = 0.75 * smoothstep(-0.06, 0.0, d0 + 0.05 * (c.g - 0.5)) * smoothstep(0.02, 0.0, d0) * smoothstep(0.02, 0.12, goneAt(vRun.w)) * min(1.0, 2.0 * (1.0 - goneAt(vRun.w))) * smoothstep(1.0, 0.8, wide);      // (its shadow runs ahead of it)
      split = max(split, ahead * (1.0 - cover)); cover = max(cover, max(split, 0.9 * rill));
    #endif
    if (cover < 0.01) discard;
  #endif
  float level = smoothstep(0.72, 0.94, n0.y), sheer = 1.0 - smoothstep(0.45, 0.75, n0.y), fine = smoothstep(0.016, 0.003, px), h = vAt.y;
  // --- how wet it is. The sea has just been here (s ago), or the water under the sand is near
  float ago = h < 0.16 && tide.a < 1.5 ? sinceAt(tide, h + 0.003 * (c.g - 0.5) + 0.006 * (b.g - 0.5)) : 99.0, under = smoothstep(0.05, 0.004, h + 0.012 * (b.r - 0.5)) * smoothstep(1.4, 0.2, tide.a);
  float wet = max(max(exp(-max(0.0, ago) * 0.11), under * 0.8), smoothstep(0.02, -0.02, tide.a)), full = max(smoothstep(4.5, 0.4, ago), 0.55 * under);
  float pressed = smoothstep(0.1, 0.7, w.a) * sand; full *= 1.0 - 0.8 * pressed;
  float gives = 0.0, lip = 0.0, crumbs = 0.0; vec3 swirl = vec3(2.0, 0.5, 0.0); vec2 slope = vec2(0.0);
  #ifndef RUN
  if (paint.b > 0.004) {      // (its lip breaks off in bites: a step down into it, another where a slab has slumped, and cracks in the dry sand behind that will go next)
    swirl = swirlAt(p, px, slope); float r = swirl.x + 0.3 * (b.g - 0.5) + 0.13 * (c.g - 0.5) + 0.03 * (g.g - 0.5), step_ = 0.86 + 0.1 * (a.g - 0.5), slab = smoothstep(0.42, 0.58, b.r); gives = smoothstep(1.02, 0.97, r) * sand;
    lip = max((0.3 + 0.7 * smoothstep(0.35, 0.6, c.a * 0.4 + a.g * 0.6)) * smoothstep(0.86, 0.985, r) * smoothstep(1.02, 0.995, r), 0.75 * slab * smoothstep(step_ - 0.09, step_ - 0.01, r) * smoothstep(step_ + 0.02, step_, r));
    { float k = abs(r - 1.1 - 0.12 * (a.b - 0.5)); lip = max(lip, 0.8 * smoothstep(0.022, 0.006, k) * smoothstep(0.46, 0.6, b.a)); }
    crumbs = smoothstep(0.6, 0.7, c.b * 0.5 + g.b * 0.5) * smoothstep(0.62, 0.95, r) * gives; lip *= sand; slope *= gives; swirl.y = mix(0.5, swirl.y, gives); swirl.z *= gives;
  }
  #endif
  wet = max(wet, 0.62 * gives); full = max(full, gives * (1.0 - 0.8 * crumbs) * (0.45 + 0.55 * smoothstep(0.6, 0.42, swirl.y)));      // (sand that gives way holds its water: no ripples, dark, and it shines)
  #ifdef RUN
    wet *= 0.25; full = 0.0;
  #endif
  // --- its shape close up
  vec2 bump = vec2(0.0); float tone = 0.0, crest = 0.0;
  if (sand > 0.01) {
    // blown: ripples across the wind, forking as they wander; long low ones between the dunes, close ones up their backs. A face sand has run down has none
    vec2 along = uWindWay; float u = dot(p, along) + 0.09 * (a.r - 0.5) + 0.034 * (b.g - 0.5) + 0.004 * (c.g - 0.5), blown = smoothstep(0.05, 0.11, h) * (0.35 + 0.65 * loose) * (1.0 - 0.9 * wet) * (1.0 - gives) * smoothstep(0.62, 0.9, n0.y) * smoothstep(0.3, 0.6, a.g * 0.6 + b.a * 0.4 + 0.25 * loose);
    float r1 = ridge(u * 25.0, 0.7), up1 = (r1 - 0.5) * blown * fine, face = (fract(u * 25.0) - 0.84) / 0.11; bump += along * (exp(-face * face) * 2.1 - 0.42) * 0.17 * blown * fine * uSandLook.x; crest += up1;
    // and under the tide: across the waves, even on both sides, broken up into short tongues
    float t = tide.r * 5.2 + 0.7 * (b.r - 0.5) * 2.0 + 0.25 * (c.r - 0.5) * 2.0, washed = smoothstep(0.55, 0.05, abs(tide.a + 0.25)) * smoothstep(0.07, 0.03, h) * smoothstep(0.35, 0.6, a.a * 0.5 + b.g * 0.5 + 0.1) * smoothstep(0.012, 0.003, px);
    vec2 to = vec2(texture2D(uSwell, onMap(p + vec2(0.05, 0.0))).r, texture2D(uSwell, onMap(p + vec2(0.0, 0.05))).r) - tide.r; to /= length(to) + 1e-4; float s1 = sin(t * 6.2832); bump += to * cos(t * 6.2832) * 0.26 * washed * uSandLook.x; crest += s1 * 0.4 * washed;
    // where it has slid: runs of it, straight down
    float slid = smoothstep(0.88, 0.8, n0.y) * loose; if (slid > 0.0) { vec2 down = normalize(n0.xz + 1e-5); vec4 q = texture2D(uNoise, vec2(dot(p, vec2(-down.y, down.x)) * 5.2, dot(p, down) * 0.9)); bump += vec2(-down.y, down.x) * (q.g - 0.5) * 0.7 * slid * fine; tone += (q.b - 0.5) * 0.3 * slid; }
    #ifdef RUN
      { vec2 over = vec2(-vHow.y, vHow.x); float go = vRun.y - 0.75 * vRun.z * goneAt(vRun.w); vec4 q = texture2D(uNoise, vec2(vRun.x * 0.9 + vHow.z, go * 0.7)), q2 = texture2D(uNoise, vec2(vRun.x * 2.7 - vHow.z, go * 2.1)); bump = over * ((q.g - 0.5) * 0.75 + (q2.g - 0.5) * 0.5) * fine; float on = 1.0 - goneAt(vRun.w); tone = (q.b - 0.5) * (0.5 + 0.7 * on) + (q2.b - 0.5) * (0.35 + 0.9 * on); crest = 0.0;
        #ifdef SLIP      // (its front rolls over itself, all lumps, and lies down as it stops)
          float roll = smoothstep(0.2, 0.06, vHow.w - vRun.y) * smoothstep(0.0, 0.1, goneAt(vRun.w)) * min(1.0, 0.25 + 1.6 * on); tone += 2.4 * (clod - 0.5) * roll; bump += (vec2(clod, c.r) - 0.5) * 2.2 * roll * fine;
        #endif
      }
    #endif
    bump += slope * fine; tone += 1.5 * (swirl.y - 0.5) + 0.5 * crumbs; bump += ((g.gb - 0.5) * 0.3 + (texture2D(uNoise, p * 61.0).gb - 0.5) * 0.34 * smoothstep(0.003, 0.0009, px)) * (1.0 - 0.6 * full) * sand * fine;
  }
  vec3 col = mix(uSandA, uSandB, clamp(0.55 + 0.7 * (b.g - 0.5) + 0.5 * (a.g - 0.5) + 0.45 * crest + tone + 0.3 * (g.b - 0.5), 0.0, 1.0));
  col = mix(col, uSandC * (0.86 + 0.3 * b.g + 0.24 * crest), 0.75 * loose * (1.0 - wet)); float gloss = 0.0;
  // (dark grains gather in the troughs, and shell dust lies in drifts)
  // Heavy grains left at the limit of the wash, visible between waves.
  float wrack = (1.0 - smoothstep(0.006, 0.031, abs(h - tide.g + 0.018 * (b.g - 0.5))));
  wrack *= sand * level * smoothstep(0.005, 0.028, tide.g) * (1.0 - full) * (1.0 - gives);
  col *= 1.0 - uSurface.z * wrack * smoothstep(0.24, 0.66, c.g * 0.7 + g.b * 0.3);
  col *= 1.0 - 0.3 * smoothstep(0.55, 0.75, c.a * 0.5 + g.g * 0.5) * smoothstep(0.1, -0.4, crest) * fine; col = mix(col, uFoamLow * 0.42, 0.35 * smoothstep(0.66, 0.78, g.b * 0.55 + b.a * 0.45) * smoothstep(0.02, 0.09, h) * (1.0 - loose) * fine * sand);
  col *= mix(1.0, 0.6 + 0.8 * swirl.y, gives); col = mix(col, uSandC * 1.15, 0.8 * swirl.z * smoothstep(0.1, 0.45, swirl.x) * uSinkLook.z); col *= (1.0 - 0.62 * lip) * (1.0 - 0.6 * uSinkLook.y * gives * smoothstep(0.62, 0.05, swirl.x)) * (1.0 + 0.25 * smoothstep(1.0, 1.04, swirl.x) * smoothstep(1.16, 1.06, swirl.x) * sand);      // (grains that slide in, the shade under its lip, the dark it all goes down to, and its dry rim)
  #ifdef RUN      // (its rolling lip, fresh and pale, and the dark under that)
    { float d = vHow.w - vRun.y + 0.09 * (c.g - 0.5) + 0.05 * (b.r - 0.5); float some = 1.0; 
      #ifdef SLIP
        some = flow * smoothstep(0.0, 0.06, goneAt(vRun.w)); col = mix(col, uSandC * (0.8 + 0.9 * c.b), rill * (1.0 - some)); col *= (1.0 - 0.78 * split) * (1.0 - 0.75 * some * min(1.0, 2.0 * (1.0 - goneAt(vRun.w))) * smoothstep(0.62, 0.4, clod) * smoothstep(0.2, 0.05, vHow.w - vRun.y));
      #endif
      col *= (1.0 + 0.3 * some * exp(-(d - 0.05) * (d - 0.05) * 900.0)) * (1.0 - 0.5 * some * smoothstep(0.026, 0.006, d)); }
  #endif
  // the three rocks, where they lie bare: what stands up of them is coast-rocks.js
  vec3 rn = n0, w3 = facesOf(n0); float hole = 0.0;
  if (black > 0.01) {
    vec3 tn = n0, dark = basaltAt(vAt, tn, w3, 0.5, 0.0, 0.0, px); dark = mix(dark, vec3(0.022, 0.03, 0.014) * (0.6 + 1.2 * c.r), 0.75 * smoothstep(0.075, 0.02, h + 0.05 * (b.r - 0.5)));      // (weed, as high as the tide keeps it wet)
    col = mix(col, dark, black); rn = mix(rn, tn, black); gloss = max(gloss, black * (0.3 + 0.7 * wet));
  }
  if (stone > 0.01) { vec3 tn = n0, warm = bleached(stoneAt(vAt, tn, w3, 0.0, px, hole), rock.b); warm = mix(warm, uSandB * (0.75 + 0.5 * b.g), 0.6 * level * smoothstep(0.4, 0.68, a.a * 0.7 + b.a * 0.2 + c.g * 0.1)); hole *= stone; col = mix(col, warm, stone) * (1.0 - 0.6 * hole); rn = mix(rn, tn, stone); }
  vec3 n = normalize(mix(rn, n0 - vec3(bump.x, 0.0, bump.y) * (1.0 - 0.75 * full), sand));
  gritOn(0.0, vAt, w3, sand * (1.0 - 0.6 * full), col, n);      // (its grains and crumbs: photo scans)
  // --- the light: the sky's, and what comes low from the side of the dawn
  #ifndef RUN
    col = underfoot(col, (1.0 - paint.a) * (1.0 - full), vAt, 1.0 - smoothstep(0.5, 0.9, n0.y), b.gb);
  #endif
  float dark = paint.g; vec3 v = eye / far; col *= mix(1.0, mix(1.0, 0.31, wet), uSandLook.y * (1.0 - 0.4 * black)); col = mix(col, col * 1.55, pressed * wet * 0.8);
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.38 * dark) + uMoon * max(0.0, dot(n, uMoonDir) * 0.86 + 0.06) * (1.0 - 0.88 * dark) * (1.0 + 0.35 * uDawn);
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float dj = dot(j, j), glow = uJellyLight * 1.25 / (dj + uJellySoft.x); L += uJellyColor * glow * mix(uJellySoft.y, 1.0, max(0.0, dot(j / sqrt(dj + 1e-6), n))); L += ground.rgb * 2.2 * uEmit;
  col *= L;
  #ifndef RUN      // a gust goes over dry sand: long threads of it run ahead along the ground, and over a crest. The same gusts as bow the grass (jungle-wind.js)
  { float dry = sand * (1.0 - wet) * (1.0 - gives) * smoothstep(0.05, 0.12, h) * (0.55 + 0.45 * loose), gust = dry > 0.02 ? wind(p) * dry * uBlown : 0.0;
    if (gust > 0.01) { vec2 q = p - uWindAt * 2.3; float u = dot(q, uWind.xy), v = dot(q, vec2(-uWind.y, uWind.x)) + 0.035 * (a.g - 0.5); float run = texture2D(uNoise, vec2(u * 0.35, v * 1.15)).g * 0.62 + texture2D(uNoise, vec2(u * 0.5 + 0.3, v * 2.1)).b * 0.38; col = mix(col, uSandC * L * 1.4, min(0.75, gust * smoothstep(0.42, 0.74, run))); } }
  #endif
  // --- what the wet of it holds of the sky, and the jelly in that
  float film = full * smoothstep(0.9, 0.985, n0.y) * uSandLook.w, sheen = max(film, max(0.22 * wet * sand, gloss * 0.35));
  if (sheen > 0.01) {
    // Standing water stays smooth. Between waves, scattered shell grit breaks the reflection.
    sheen += uSurface.x * (1.0 - film) * wet * sand * (1.0 - smoothstep(0.35, 0.7, 0.6 * c.a + 0.4 * g.b));
    vec3 wave = rippleAt(p); wave.xy += 1.1 * slope; vec3 nw = normalize(mix(n, vec3((b.g - 0.5) * 0.03 - wave.x * 0.3, 1.0, (b.a - 0.5) * 0.03 - wave.y * 0.3), film * 0.94)), r = reflect(-v, nw); r.y = abs(r.y); float glance = 0.18 + 0.5 * gives * film + 0.82 * pow(1.0 - clamp(dot(nw, v), 0.0, 1.0), 4.2 - 1.8 * gives);
    vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vAt; float miss = length(to - r * max(0.0, dot(to, r))); col = mix(col, col * 0.55, film * 0.6) + skyAt(r) * glance * sheen * (1.0 - 0.5 * dark) + uJellyColor * (smoothstep(0.05, 0.012, miss) * 0.16 + exp(-miss * 24.0) * 0.1) * film;
  }
  // grains that catch the light, each only from where it faces
  if (far < 1.3 && uSandLook.z > 0.0) { vec2 at = floor(p * 520.0), in_ = fract(p * 520.0) - 0.5; float own = dice(at); vec3 face = normalize(n + 1.1 * (vec3(own, dice(at + 7.0), dice(at + 19.0)) - 0.5)); col += step(0.86, dice(at + 3.0)) * smoothstep(0.4, 0.1, length(in_)) * smoothstep(0.0013, 0.0005, px) * smoothstep(1.3, 0.7, far) * uSandLook.z * sand * (1.0 - film) * (uMoon * (1.0 - dark) * pow(max(0.0, dot(face, normalize(v + uMoonDir))), 60.0) + uJellyColor * min(glow, 0.8) * pow(max(0.0, dot(face, normalize(v + normalize(j)))), 50.0)); }
  // --- what each wave leaves at the top of its reach: a thread of foam that sinks in, and of the sea's own light. A bug's tread puts that out
  float sick = w.b * w.b, sparks = smoothstep(0.52, 0.72, g.g * 0.6 + c.b * 0.4), hem = 0.0, blue = 0.0;
  if (h < 0.09 && h > -0.004 && tide.a < 1.3 && tide.g > 0.004) {
    float t = (uSea - tide.r) / ${f(PERIOD)}, k = floor(t), x = t - k, y = h + 0.0045 * (b.g - 0.5) + 0.0022 * (c.g - 0.5), reached = -1.0;
    for (int i = 0; i < 4; i++) { float age = x + float(i) - 0.4, up = tide.g * ownWave(k - float(i)); if (age < 0.0) continue; if (up < reached) continue; reached = up; float d = (y - up) / (0.0038 + 0.02 * (1.0 - n0.y) + 0.4 * px * 0.07), at = exp(-d * d) , low = smoothstep(up, up - 0.014, y); hem = max(hem, at * exp(-age * 0.85)); blue = max(blue, (at + 0.22 * low * step(y, up)) * exp(-age * 0.62)); }
  }
  { float quiet = 1.0 - 0.85 * hushAt(); hem *= quiet; blue *= quiet; }      // (none while the long wave draws the sea off)
  hem *= sand * smoothstep(0.35, 0.6, c.r * 0.5 + g.b * 0.5); col = mix(col, uFoamLow * L * 1.1, hem * 0.85);
  col += uFireLow * uEmit * (1.0 - 0.9 * smoothstep(0.05, 0.5, w.b)) * (blue * (0.05 + 0.75 * sparks) * 0.5 + wet * (w.r * 0.55 + w.a * 0.18) * (0.06 + 0.8 * sparks)) * (sand + 0.5 * black);
  // --- the trails: a soft light down in the sand, as if something had lately gone that way
  float way = paint.r * (0.72 + 0.4 * sin(a.g * 30.0 - uT * 0.7)); col += uTrail * uEmit * way * (0.05 + 0.5 * sparks * fine + 0.16 * smoothstep(0.1, -0.35, crest)) * (0.55 + 1.2 * w.r) * (1.0 - 0.85 * smoothstep(0.05, 0.4, w.b)); col += uPulse * uEmit * w.r * 0.03 * (1.0 - wet);
  // a nacred bug's tread: the sand goes dull, and a skin of pearl lies on it
  col = mix(col, col * 0.7, min(0.8, w.b)); float skin = 0.5 + 0.5 * sin(b.r * 22.0 + c.r * 6.0 + dot(v.xz, vec2(3.0, 2.0))); col += mix(uCorrupt, uCorrupt * mix(vec3(1.1, 0.8, 0.95), vec3(0.75, 1.05, 0.95), skin), 0.8) * uBlight * sick * smoothstep(0.45, 0.7, c.g * 0.6 + g.g * 0.4 + 0.15 * skin) * 0.5;
  col = mix(col, mistLit(ground.rgb * 3.0 * uEmit), mistAt(vAt, 0.3 * smoothstep(0.92, 0.6, n0.y), ground.a));
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far, uHush * (1.0 - gives))), cover);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// (own: what is different about sand that is not the ground itself, and `flow`, what its shader needs besides: coast-slip.js)
export const sandMaterial = (shared, { flow = '', ...own } = {}) => new THREE.ShaderMaterial({ name: 'coast sand', vertexShader: VERTEX, fragmentShader: FRAGMENT.replace('//FLOW', () => flow), uniforms: shared, ...own });
