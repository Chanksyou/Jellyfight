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
import { PERIOD, SWELL } from './coast-swell.js';
import { SKY } from './coast-horizon.js';

const f = (x) => x.toFixed(5);

export function rockPicture(land) {
  const d = new Uint8Array(N * N * 4), wander = noise(rng(land.seed + 71)), { m, b } = land; for (let k = 0; k < d.length; k++) d[k] = 255 * Math.max(0, Math.min(1, land.rock[k]));
  // (along the old cliff one rock goes over into the next in bays and tongues: the land has it change on a line)
  for (let k = 0; k < N * N; k++) {
    const x = (k % N + 0.5) * CELL - HALF, z = (((k / N) | 0) + 0.5) * CELL - HALF, up = Math.max(Math.abs(x), Math.abs(z)) > PLAY ? land.wall(x, z) : 0; if (up <= 0) continue;
    const v = x * b[0] + z * b[1] + 0.8 * wander(x / 0.7, z / 0.7) + 0.3 * wander(x / 0.21 + 9, z / 0.21), salty = smooth(1.7, 2.5, v), black = smooth(-1.6, -2, v); d[k * 4] = 255 * up * black; d[k * 4 + 1] = 255 * up * (1 - salty) * (1 - black); d[k * 4 + 2] = 255 * up * salty;
  }
  return Object.assign(new THREE.DataTexture(d, N, N, THREE.RGBAFormat), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
}

// what every shader of the coast shares besides the jungle's own: put in the same object, before any material is made of it
export function sandUniforms(land) {
  const c = (n, d) => ({ value: lit(n, d) });
  return {
    uRock: { value: rockPicture(land) }, uSandA: c('coast-sand-low', '#6d6762'), uSandB: c('coast-sand', '#a89d8e'), uSandC: c('coast-sand-dune', '#b5a792'), uBlack: c('coast-basalt', '#3a3f4a'), uBlackWorn: c('coast-basalt-worn', '#7a8394'), uStone: c('coast-stone', '#7d6459'), uStoneB: c('coast-stone-pale', '#a9947f'), uSaltA: c('coast-salt', '#8f99ac'), uSaltB: c('coast-salt-pale', '#b4bccb'), uTrail: c('coast-trail', '#63cdb9'), uFireLow: c('coast-sea-fire', '#3f8fe8'), uFoamLow: c('coast-sea-foam', '#d6dde6'),
    uWindWay: { value: new THREE.Vector2(land.wind.x, land.wind.z) }, uSandLook: { value: new THREE.Vector4(...LOOK.nums('coast-sand-look', [1, 1, 0.5, 0.8])) },   // how deep its ripples are, how dark it goes wet, how much it glints, how much of the sky it holds
  };
}

// What the three rocks look like close up: for the ground, and for what stands on it (coast-rocks.js, which also makes uBeds, uPits and uDrawn). Each takes where in the rock a point lies (m),
// which way it faces there (`w`: shared out over three walls to be looked at from, facesOf), and how much of it one pixel covers; gives its colour, and leans `n` by its grain
export const ROCK = /* glsl */`
uniform sampler2D uBeds, uPits; uniform vec3 uBlack, uBlackWorn, uStone, uStoneB, uSaltA, uSaltB;    // uBeds: for every height, how pale the bed there is, how hard, how far to the next, how red. uPits: holes, how their sides lean, how deep they are
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 facesOf(vec3 n) { vec3 w = pow(abs(n), vec3(4.0)); return w / (w.x + w.y + w.z); }
vec4 grainAt(vec3 p, vec3 w) { return texture2D(uNoise, p.xz) * w.y + texture2D(uNoise, p.xy + 0.37) * w.z + texture2D(uNoise, p.zy + 0.71) * w.x; }
// Black rock. own: the number of the column it is; column: 1 if it is one (it has cooled in lengths, joint over joint); worn: how rubbed its edge is here
vec3 basaltAt(vec3 p, inout vec3 n, vec3 w, float own, float column, float worn, float px) {
  vec4 a = grainAt(p * 1.3 + own, w), b = grainAt(p * 7.1 + own * 3.0, w), c = grainAt(p * 27.0, w); float fine = smoothstep(0.005, 0.0014, px), sheer = column * (1.0 - smoothstep(0.5, 0.85, n.y));
  float y = p.y * (8.0 + 7.0 * own) + own * 31.0 + 0.22 * (b.r - 0.5), k = fract(y), near = min(k, 1.0 - k), one = dice(vec2(floor(y), own * 91.0));
  vec3 col = uBlack * (0.55 + 0.75 * b.g + 0.5 * (a.r - 0.5) + 0.3 * (own - 0.5) * column + 0.3 * (one - 0.5) * sheer);
  col = mix(col, uBlackWorn * (0.5 + 0.9 * b.g), clamp(worn * smoothstep(0.34, 0.62, c.g * 0.55 + b.g * 0.3 + a.g * 0.2), 0.0, 1.0));      // (rubbed pale along its edges, chip by chip)
  n.y += sheer * (smoothstep(0.8, 1.0, k) - smoothstep(0.2, 0.0, k)) * 0.55 * smoothstep(0.012, 0.004, px); col *= 1.0 - 0.65 * sheer * smoothstep(0.035 + px * 6.0, 0.0, near);
  col = mix(col, uSaltA * 0.42, 0.4 * smoothstep(0.5, 0.66, a.a * 0.6 + b.g * 0.25 + c.g * 0.15) * smoothstep(0.3, 0.9, n.y));      // (what the spray has left on it as it dried)
  n = normalize(n + (b.gbr - 0.5) * 0.4 + (c.gbr - 0.5) * 0.55 * fine); return col;
}
// Sandstone: beds one on another, level right through it, and the holes the wind has eaten in the soft ones. eat: how much more of those there are here; cave: how deep in one this is
vec3 stoneAt(vec3 p, inout vec3 n, vec3 w, float eat, float px, out float cave) {
  vec4 a = grainAt(p * 0.83, w), b = grainAt(p * 3.9, w), c = grainAt(p * 21.0, w); float fine = smoothstep(0.006, 0.0016, px), up = abs(n.y), sheer = 1.0 - smoothstep(0.5, 0.88, up), side = smoothstep(0.35, 0.65, w.x / (w.x + w.z + 1e-4)), y = p.y + 0.014 * (a.r - 0.5);
  vec4 bed = texture2D(uBeds, vec2((y + 0.4) / 1.8, 0.5)); float lines = mix(texture2D(uNoise, vec2(p.x * 0.5, y * 17.0)).g, texture2D(uNoise, vec2(p.z * 0.5, y * 17.0)).g, side) - 0.5, rain = mix(texture2D(uNoise, vec2(p.x * 2.1, y * 0.24)).g, texture2D(uNoise, vec2(p.z * 2.1, y * 0.24)).g, side);
  vec3 col = mix(uStone, uStoneB, clamp(bed.r + 0.55 * (b.g - 0.5) + 0.4 * (a.g - 0.5) + lines * (0.3 + 0.7 * sheer) + 0.25 * (c.b - 0.5) * fine, 0.0, 1.0)); col *= mix(vec3(1.0), vec3(1.05, 0.88, 0.82), bed.a * 0.7);
  col *= 1.0 - 0.3 * smoothstep(0.52, 0.7, rain) * sheer;                          // (dark where rain runs down it)
  col *= 1.0 - 0.6 * sheer * smoothstep(0.0035 + px, 0.0, bed.b * 0.03);           // (the join of two beds)
  // small holes, in droves, where the bed is soft; and on top a shallow pan here and there
  vec4 h = mix(texture2D(uPits, vec2(p.x, y) * 3.1), texture2D(uPits, vec2(p.z, y) * 3.1), side), s = mix(texture2D(uPits, vec2(p.x + 0.3, y) * 7.3), texture2D(uPits, vec2(p.z + 0.3, y) * 7.3), side);
  float big = smoothstep(0.53, 0.65, a.g * 0.5 + b.r * 0.3 + 0.28 * (1.0 - bed.g) + eat) * sheer, small = smoothstep(0.5, 0.64, a.a * 0.5 + b.a * 0.3 + 0.3 * (1.0 - bed.g) + eat * 0.6) * sheer * smoothstep(0.009, 0.004, px); cave = max(h.b * big, s.b * small * 0.7);
  vec3 along = mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), side); vec2 lean = (h.rg - 0.5) * big * 3.2 + (s.rg - 0.5) * small * 2.4;
  vec4 pan = texture2D(uPits, p.xz * 1.3 + 0.2); float flat_ = smoothstep(0.8, 0.95, up) * smoothstep(0.56, 0.7, a.a * 0.7 + b.r * 0.3); cave = max(cave, pan.b * flat_ * 0.35); n += vec3(pan.r - 0.5, 0.0, pan.g - 0.5) * flat_ * 0.8;
  n = normalize(n + along * lean.x + vec3(0.0, lean.y + 0.5 * sheer * (smoothstep(0.012, 0.0, bed.b * 0.03) * (bed.g - 0.4)), 0.0) + (b.gbr - 0.5) * 0.3 + (c.gbr - 0.5) * 0.5 * fine);
  return col;
}
// Salt grown over a face: it has run down it and dried, run over run
vec3 crustAt(vec3 p, inout vec3 n, vec3 w, float px) {
  vec4 a = grainAt(p * 1.1, w), b = grainAt(p * 3.7, w), c = grainAt(p * 23.0, w); float fine = smoothstep(0.006, 0.0016, px), sheer = 1.0 - smoothstep(0.5, 0.85, abs(n.y)), side = smoothstep(0.35, 0.65, w.x / (w.x + w.z + 1e-4));
  float y = p.y * 27.0 + 3.0 * b.r + 1.6 * a.g + 0.5 * c.g, k = fract(y), rims = sheer * smoothstep(0.42, 0.62, a.a + 0.4 * (b.a - 0.5)) * smoothstep(0.014, 0.004, px), hang = mix(texture2D(uNoise, vec2(p.x * 2.9, p.y * 0.55)), texture2D(uNoise, vec2(p.z * 2.9, p.y * 0.55)), side).g - 0.5;
  n.y -= (smoothstep(0.75, 1.0, k) - 0.45 * smoothstep(0.0, 0.5, k)) * 0.55 * rims;
  n = normalize(n + (b.gbr - 0.5) * 0.4 + (c.gbr - 0.5) * 0.6 * fine);
  return mix(uSaltA, uSaltB, clamp(0.3 + 0.7 * (b.g - 0.5) + 0.5 * (a.g - 0.5) + 0.3 * (c.b - 0.5) + 0.22 * rims * smoothstep(0.0, 0.3, k) * (1.0 - smoothstep(0.6, 1.0, k)) + 0.9 * hang * sheer, 0.0, 1.0)) * (0.8 + 0.35 * a.r - 0.3 * rims * (1.0 - smoothstep(0.0, 0.12, k)));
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
uniform sampler2D uPaint, uRock;     // uPaint r: the trails' light, g: shade
uniform vec3 uSandA, uSandB, uSandC, uTrail, uFireLow, uFoamLow;
uniform vec4 uSandLook; uniform vec2 uWindWay;
varying vec3 vAt, vN;
// a ripple of sand, 0..1 over one: a long back and a short steep front
float ridge(float u, float sharp) { float x = fract(u); return smoothstep(0.0, sharp, x) * smoothstep(1.0, sharp, x); }
// the last of the salt: plates. Where there is less of it (much, 0..1) they shrink, stand apart and go under the sand. x: how much of a plate this is, y: its number, zw: how it leans
vec4 platesAt(vec2 p, vec2 bend, float much) {
  vec2 q = p * 4.6 + bend, i = floor(q), u = fract(q), va = vec2(0.0), vb = vec2(0.0); float d1 = 9.0, d2 = 9.0, own = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), r = o + 0.12 + 0.76 * vec2(dice(i + o), dice(i + o + 17.0)) - u; float d = dot(r, r); if (d < d1) { d2 = d1; vb = va; d1 = d; va = r; own = dice(i + o + 5.0); } else if (d < d2) { d2 = d; vb = r; } }
  vec2 to = normalize(vb - va + 1e-5); float edge = dot(0.5 * (va + vb), to), gap = mix(0.5, 0.028, smoothstep(0.12, 0.85, much + 0.35 * (own - 0.5)));      // (edge: how far to the side it shares with the next, in plates)
  return vec4(smoothstep(gap, gap + 0.035, edge), own, to * (smoothstep(gap - 0.02, gap + 0.02, edge) * smoothstep(gap + 0.16, gap + 0.03, edge) * 0.9 - smoothstep(gap + 0.05, gap + 0.14, edge) * smoothstep(gap + 0.3, gap + 0.14, edge) * 0.35));
}
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vAt.xz, m = onMap(p); vec3 eye = cameraPosition - vAt, n0 = normalize(vN); float far = length(eye), px = max(length(dFdx(vAt)), length(dFdy(vAt)));
  vec4 w = texture2D(uWeave, m), ground = texture2D(uGlowMap, m), paint = texture2D(uPaint, m), rock = texture2D(uRock, m), tide = swellAt(p);
  vec4 a = texture2D(uNoise, p * 0.43 + 0.3), b = texture2D(uNoise, p * 1.9), c = texture2D(uNoise, p * 8.3), g = texture2D(uNoise, p * 27.0);
  float ragged = 0.7 * (b.g - 0.5) + 0.35 * (c.g - 0.5), black = smoothstep(0.42, 0.58, rock.r + 0.5 * ragged), stone = smoothstep(0.42, 0.58, rock.g + 0.5 * ragged) * (1.0 - black), salt = smoothstep(0.12, 0.3, rock.b + 0.3 * ragged) * (1.0 - black) * (1.0 - stone), sand = 1.0 - max(black, max(stone, salt)), loose = rock.a * sand;
  float level = smoothstep(0.72, 0.94, n0.y), sheer = 1.0 - smoothstep(0.45, 0.75, n0.y), fine = smoothstep(0.016, 0.003, px), h = vAt.y;
  // --- how wet it is. The sea has just been here (s ago), or the water under the sand is near
  float ago = h < 0.16 && tide.a < 1.5 ? sinceAt(tide, h + 0.003 * (c.g - 0.5) + 0.006 * (b.g - 0.5)) : 99.0, under = smoothstep(0.05, 0.004, h + 0.012 * (b.r - 0.5)) * smoothstep(1.4, 0.2, tide.a);
  float wet = max(max(exp(-max(0.0, ago) * 0.11), under * 0.8), smoothstep(0.02, -0.02, tide.a)), full = max(smoothstep(4.5, 0.4, ago), 0.55 * under);
  float pressed = smoothstep(0.1, 0.7, w.a) * sand; full *= 1.0 - 0.8 * pressed;
  // --- its shape close up
  vec2 bump = vec2(0.0); float tone = 0.0, crest = 0.0;
  if (sand > 0.01) {
    // blown: ripples across the wind, forking as they wander; long low ones between the dunes, close ones up their backs. A face sand has run down has none
    vec2 along = uWindWay; float u = dot(p, along) + 0.09 * (a.r - 0.5) + 0.034 * (b.g - 0.5) + 0.004 * (c.g - 0.5), blown = smoothstep(0.05, 0.11, h) * (0.35 + 0.65 * loose) * (1.0 - 0.9 * wet) * smoothstep(0.62, 0.9, n0.y) * smoothstep(0.3, 0.6, a.g * 0.6 + b.a * 0.4 + 0.25 * loose);
    float r1 = ridge(u * 25.0, 0.7), up1 = (r1 - 0.5) * blown * fine, face = (fract(u * 25.0) - 0.84) / 0.11; bump += along * (exp(-face * face) * 2.1 - 0.42) * 0.17 * blown * fine * uSandLook.x; crest += up1;
    // and under the tide: across the waves, even on both sides, broken up into short tongues
    float t = tide.r * 5.2 + 0.7 * (b.r - 0.5) * 2.0 + 0.25 * (c.r - 0.5) * 2.0, washed = smoothstep(0.55, 0.05, abs(tide.a + 0.25)) * smoothstep(0.07, 0.03, h) * smoothstep(0.35, 0.6, a.a * 0.5 + b.g * 0.5 + 0.1) * smoothstep(0.012, 0.003, px);
    vec2 to = vec2(texture2D(uSwell, onMap(p + vec2(0.05, 0.0))).r, texture2D(uSwell, onMap(p + vec2(0.0, 0.05))).r) - tide.r; to /= length(to) + 1e-4; float s1 = sin(t * 6.2832); bump += to * cos(t * 6.2832) * 0.26 * washed * uSandLook.x; crest += s1 * 0.4 * washed;
    // where it has slid: runs of it, straight down
    float slid = smoothstep(0.88, 0.8, n0.y) * loose; if (slid > 0.0) { vec2 down = normalize(n0.xz + 1e-5); vec4 q = texture2D(uNoise, vec2(dot(p, vec2(-down.y, down.x)) * 5.2, dot(p, down) * 0.9)); bump += vec2(-down.y, down.x) * (q.g - 0.5) * 0.7 * slid * fine; tone += (q.b - 0.5) * 0.3 * slid; }
    bump += ((g.gb - 0.5) * 0.3 + (texture2D(uNoise, p * 61.0).gb - 0.5) * 0.34 * smoothstep(0.003, 0.0009, px)) * (1.0 - 0.6 * full) * sand * fine;
  }
  vec3 col = mix(uSandA, uSandB, clamp(0.55 + 0.7 * (b.g - 0.5) + 0.5 * (a.g - 0.5) + 0.45 * crest + tone + 0.3 * (g.b - 0.5), 0.0, 1.0));
  col = mix(col, uSandC * (0.86 + 0.3 * b.g + 0.24 * crest), 0.75 * loose * (1.0 - wet)); float gloss = 0.0;
  // (dark grains gather in the troughs, and shell dust lies in drifts)
  col *= 1.0 - 0.3 * smoothstep(0.55, 0.75, c.a * 0.5 + g.g * 0.5) * smoothstep(0.1, -0.4, crest) * fine; col = mix(col, uFoamLow * 0.42, 0.35 * smoothstep(0.66, 0.78, g.b * 0.55 + b.a * 0.45) * smoothstep(0.02, 0.09, h) * (1.0 - loose) * fine * sand);
  // the three rocks, where they lie bare: what stands up of them is coast-rocks.js
  vec3 rn = n0, w3 = facesOf(n0); float hole = 0.0;
  if (salt > 0.01) {
    float flat_ = smoothstep(0.75, 0.93, n0.y), dusty = smoothstep(0.42, 0.7, b.a * 0.6 + c.g * 0.4 + 0.4 * (0.75 - rock.b)); vec4 plate = platesAt(p, (a.ra - 0.5) * 0.9 + (b.ra - 0.5) * 0.17, rock.b); vec3 tn = n0, crust = crustAt(vAt, tn, w3, px) * (0.8 + 0.3 * plate.y);
    float on = mix(1.0, plate.x, flat_); crust = mix(crust, uSaltB * 1.05, 0.5 * clamp(length(plate.zw), 0.0, 1.0) * flat_); rn = mix(rn, normalize(tn + (vec3(plate.z, 0.0, plate.w) * 0.6 + vec3(plate.y - 0.5, 0.0, fract(plate.y * 7.0) - 0.5) * 0.12) * flat_), salt * on);
    col = mix(col, mix(crust, col * 0.92, 0.65 * dusty * flat_), salt * on); col *= 1.0 - 0.35 * salt * flat_ * (1.0 - on) * fine; gloss = max(gloss, salt * on * 0.25);
  }
  if (black > 0.01) {
    vec3 tn = n0, dark = basaltAt(vAt, tn, w3, 0.5, 0.0, 0.0, px); dark = mix(dark, vec3(0.022, 0.03, 0.014) * (0.6 + 1.2 * c.r), 0.75 * smoothstep(0.075, 0.02, h + 0.05 * (b.r - 0.5)));      // (weed, as high as the tide keeps it wet)
    col = mix(col, dark, black); rn = mix(rn, tn, black); gloss = max(gloss, black * (0.3 + 0.7 * wet));
  }
  if (stone > 0.01) { vec3 tn = n0, warm = stoneAt(vAt, tn, w3, 0.0, px, hole); warm = mix(warm, uSandB * (0.75 + 0.5 * b.g), 0.7 * level * smoothstep(0.5, 0.62, b.a * 0.7 + c.g * 0.3)); hole *= stone; col = mix(col, warm, stone) * (1.0 - 0.6 * hole); rn = mix(rn, tn, stone); }
  vec3 n = normalize(mix(rn, n0 - vec3(bump.x, 0.0, bump.y) * (1.0 - 0.75 * full), sand));
  // --- the light: the sky's, and what comes low from the side of the dawn
  float dark = paint.g; vec3 v = eye / far; col *= mix(1.0, mix(1.0, 0.46, wet), uSandLook.y * (1.0 - 0.4 * black)); col = mix(col, col * 1.55, pressed * wet * 0.8);
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.38 * dark) + uMoon * max(0.0, dot(n, uMoonDir) * 0.86 + 0.06) * (1.0 - 0.88 * dark) * (1.0 + 0.35 * uDawn);
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float dj = dot(j, j), glow = uJellyLight * 1.25 / (dj + uJellySoft.x); L += uJellyColor * glow * mix(uJellySoft.y, 1.0, max(0.0, dot(j / sqrt(dj + 1e-6), n))); L += ground.rgb * 2.2 * uEmit;
  col *= L;
  // --- what the wet of it holds of the sky, and the jelly in that
  float film = full * (1.0 - 0.7 * salt) * smoothstep(0.9, 0.985, n0.y) * uSandLook.w, sheen = max(film, max(0.22 * wet * sand, gloss * 0.35));
  if (sheen > 0.01) {
    vec3 wave = rippleAt(p), nw = normalize(mix(n, vec3((b.g - 0.5) * 0.03 - wave.x * 0.3, 1.0, (b.a - 0.5) * 0.03 - wave.y * 0.3), film * 0.94)), r = reflect(-v, nw); r.y = abs(r.y); float glance = 0.045 + 0.955 * pow(1.0 - clamp(dot(nw, v), 0.0, 1.0), 4.2);
    vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vAt; float miss = length(to - r * max(0.0, dot(to, r))); col = mix(col, col * 0.55, film * 0.6) + skyAt(r) * glance * sheen * (1.0 - 0.5 * dark) + uJellyColor * (smoothstep(0.05, 0.012, miss) * 0.16 + exp(-miss * 24.0) * 0.1) * film;
  }
  // grains that catch the light, each only from where it faces
  if (far < 1.3 && uSandLook.z > 0.0) { vec2 at = floor(p * 520.0), in_ = fract(p * 520.0) - 0.5; float own = dice(at); vec3 face = normalize(n + 1.1 * (vec3(own, dice(at + 7.0), dice(at + 19.0)) - 0.5)); col += step(0.86, dice(at + 3.0)) * smoothstep(0.4, 0.1, length(in_)) * smoothstep(0.0013, 0.0005, px) * smoothstep(1.3, 0.7, far) * uSandLook.z * (sand + 0.5 * salt) * (1.0 - film) * (uMoon * (1.0 - dark) * pow(max(0.0, dot(face, normalize(v + uMoonDir))), 60.0) + uJellyColor * min(glow, 0.8) * pow(max(0.0, dot(face, normalize(v + normalize(j)))), 50.0)); }
  // --- what each wave leaves at the top of its reach: a thread of foam that sinks in, and of the sea's own light. A bug's tread puts that out
  float sick = w.b * w.b, sparks = smoothstep(0.52, 0.72, g.g * 0.6 + c.b * 0.4), hem = 0.0, blue = 0.0;
  if (h < 0.09 && h > -0.004 && tide.a < 1.3 && tide.g > 0.004) {
    float t = (uSea - tide.r) / ${f(PERIOD)}, k = floor(t), x = t - k, y = h + 0.0045 * (b.g - 0.5) + 0.0022 * (c.g - 0.5), reached = -1.0;
    for (int i = 0; i < 4; i++) { float age = x + float(i) - 0.4, up = tide.g * ownWave(k - float(i)); if (age < 0.0) continue; if (up < reached) continue; reached = up; float d = (y - up) / (0.0016 + 0.02 * (1.0 - n0.y) + 0.4 * px * 0.07), at = exp(-d * d) , low = smoothstep(up, up - 0.014, y); hem = max(hem, at * exp(-age * 1.3)); blue = max(blue, (at + 0.22 * low * step(y, up)) * exp(-age * 0.62)); }
  }
  hem *= sand * smoothstep(0.35, 0.6, c.r * 0.5 + g.b * 0.5); col = mix(col, uFoamLow * L * 0.8, hem * 0.6);
  col += uFireLow * uEmit * (1.0 - 0.9 * smoothstep(0.05, 0.5, w.b)) * (blue * (0.05 + 0.75 * sparks) * 0.5 + wet * (w.r * 0.55 + w.a * 0.18) * (0.06 + 0.8 * sparks)) * (sand + 0.5 * black);
  // --- the trails: a soft light down in the sand, as if something had lately gone that way
  float way = paint.r * (0.72 + 0.4 * sin(a.g * 30.0 - uT * 0.7)); col += uTrail * uEmit * way * (0.05 + 0.5 * sparks * fine + 0.16 * smoothstep(0.1, -0.35, crest)) * (0.55 + 1.2 * w.r) * (1.0 - 0.85 * smoothstep(0.05, 0.4, w.b)); col += uPulse * uEmit * w.r * 0.03 * (1.0 - wet);
  // a nacred bug's tread: the sand goes dull, and a skin of pearl lies on it
  col = mix(col, col * 0.7, min(0.8, w.b)); float skin = 0.5 + 0.5 * sin(b.r * 22.0 + c.r * 6.0 + dot(v.xz, vec2(3.0, 2.0))); col += mix(uCorrupt, uCorrupt * mix(vec3(1.1, 0.8, 0.95), vec3(0.75, 1.05, 0.95), skin), 0.8) * uBlight * sick * smoothstep(0.45, 0.7, c.g * 0.6 + g.g * 0.4 + 0.15 * skin) * 0.5;
  col = mix(col, mistLit(ground.rgb * 3.0 * uEmit), mistAt(vAt, 0.3 * smoothstep(0.92, 0.6, n0.y), ground.a));
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const sandMaterial = (shared) => new THREE.ShaderMaterial({ name: 'coast sand', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: shared });
