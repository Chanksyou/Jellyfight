// The Paleshore's ground: salt. Its pictures (worked out once, from the land) and its shader, which draws the pan, the steps, the slabs and the rim.
//
//   saltPicture   how far every spot is from the nearest crack, great (between plates) and small (within one), and which plate it is on. Distances, not
//                 a drawing of the cracks, so a crack stays sharp however near the camera comes
//   kindPicture   what the salt is like here: built up in steps by running water, near brine, stained by the bog, or a channel's bed
//   thirdPicture  whose Elite keeps this spot asleep (rgb, adding up to less than 1 where a spring has never let it sleep), and when the river's coming
//                 reaches it (a). `uAwake`: how far each one's waking has come
//   tintPicture   what is in the salt here (rgb, times what it is: half is as it is), and how loose it lies (a): in dunes and beds there are no plates
//   shadePicture  what lies in the moon's shadow. The moon never moves here, so a slab's long shadow costs nothing
//
// Salt keeps things. Its cracks hold light the way dry channels hold water: the jelly's steps run out along them in teal, a corrupted bug's in a gritty magenta, so
// one is seen coming; and where the river has been, water stands on the plates a finger's breadth deep and the sky lies in it.
// It stays a night-time grey-blue: a white floor would swallow the jelly and every shot.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { CELL, HALF, N, noise, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { GRID, platesNear } from './shore-land.js';
import { RIPPLE } from './jungle-water.js';
import { GRIT, gritUniforms } from './jungle-textures.js';
import { SKY } from './shore-horizon.js';

const WIDE = 0.064, FINE = 0.024, SMALL = 0.075;   // m: the furthest from a great crack and from a small one that is told apart; how far apart the small plates lie
export const MIRROR = 1.12;                         // m: how far round the middle of its high ground the film of water lies that nothing breaks
export const WANDERS = [0.9, 0.13];                 // how much the front of a gust wanders (m), and how often (shore-air.js `gustAt` has the same sum)
const f = (x) => x.toFixed(5);

const picture = (d, n, more) => Object.assign(new THREE.DataTexture(d, n, n, THREE.RGBAFormat), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true, ...more });

// r: how far to a great crack, g: to a small one, b: the plate's own number, a: how high it stands. `near(x, z)` reads the first back (m)
export function saltPicture(land, n = 1024) {
  const P = land.plates, d = new Uint8Array(n * n * 4), step = 2 * HALF / n, list = [], random = rng(land.seed + 61), S = 128, Q = Float32Array.from({ length: S * S * 2 }, () => 0.1 + 0.8 * random());
  const squares = Math.ceil(2 * HALF / GRID), { soft } = land;
  for (let cj = 0; cj < squares; cj++) for (let ci = 0; ci < squares; ci++) {
    platesNear(P, ci + 3, cj + 3, list);
    const i0 = Math.ceil(ci * GRID / step - 0.5), i1 = Math.min(n - 1, Math.ceil((ci + 1) * GRID / step - 0.5) - 1), j0 = Math.ceil(cj * GRID / step - 0.5), j1 = Math.min(n - 1, Math.ceil((cj + 1) * GRID / step - 0.5) - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = (i + 0.5) * step - HALF, z = (j + 0.5) * step - HALF, k = (j * n + i) * 4;
      let a = 0, best = 1e9, edge = WIDE;
      for (const o of list) { const u = P[o] - x, v = P[o + 1] - z, q = u * u + v * v; if (q < best) { best = q; a = o; } }
      for (const o of list) if (o !== a) { const u = P[o] - P[a], v = P[o + 1] - P[a + 1], q = (((P[o] + P[a]) / 2 - x) * u + ((P[o + 1] + P[a + 1]) / 2 - z) * v) / Math.sqrt(u * u + v * v); if (q < edge) edge = q; }
      // the small ones, from points of their own
      const X = (x + HALF) / SMALL, Z = (z + HALF) / SMALL, I = Math.floor(X), J = Math.floor(Z); let bx = 0, bz = 0, fine = FINE / SMALL; best = 1e9;
      for (let m = 0; m < 9; m++) { const s = I + m % 3 - 1, t = J + (m / 3 | 0) - 1, o = ((t & 127) * S + (s & 127)) * 2, u = s + Q[o] - X, v = t + Q[o + 1] - Z, q = u * u + v * v; if (q < best) { best = q; bx = u; bz = v; } }
      for (let m = 0; m < 9; m++) { const s = I + m % 3 - 1, t = J + (m / 3 | 0) - 1, o = ((t & 127) * S + (s & 127)) * 2, u = s + Q[o] - X, v = t + Q[o + 1] - Z, p = u - bx, r = v - bz, l = p * p + r * r; if (l > 1e-6) { const q = ((u + bx) * p + (v + bz) * r) / 2 / Math.sqrt(l); if (q < fine) fine = q; } }
      const loose = soft(x, z); d[k] = 255 * Math.max(edge / WIDE, loose); d[k + 1] = 255 * Math.max(fine * SMALL / FINE, loose); d[k + 2] = 255 * P[a + 5]; d[k + 3] = 127.5 + 127 * P[a + 2];
    }
  }
  const t = picture(d, n, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 2 });
  t.near = (x, z) => { const i = Math.floor((x + HALF) / step), j = Math.floor((z + HALF) / step); return i < 0 || j < 0 || i >= n || j >= n ? WIDE : d[(j * n + i) * 4] / 255 * WIDE; };
  return t;
}

// how much of the bog lies on a spot, 0..1: whole where it ends, and down the fingers its water has run out in
export function stainOf(land) {
  const n = noise(rng(land.seed + 62)), { home, fingers } = land;
  return (x, z) => {
    const d = Math.hypot(x - home.sx * 3.3, z - home.sz * 3.3) + 0.5 * n(x / 0.5, z / 0.5) + 0.16 * n(x / 0.16 + 9, z / 0.16); let k = smooth(1.35, 0.35, d);
    if (d < 3) for (const l of fingers) for (const [a, b, r] of l) { const q = Math.hypot(a - x, b - z) + 0.03 * n(x / 0.09, z / 0.09 + 5); if (q < r * 2.6) k = Math.max(k, 0.82 * smooth(r * 2.6, r * 0.7, q)); }
    return k;
  };
}

function kindPicture(land, stain) {
  const d = new Uint8Array(N * N * 4), beds = land.river.filter((p) => !p.gone || p.half > 0.03);      // (and a little of the rock it comes out of)
  for (let k = 0; k < N * N; k++) {
    const x = (k % N + 0.5) * CELL - HALF, z = (((k / N) | 0) + 0.5) * CELL - HALF; let bed = 9;
    for (let i = 0; i < beds.length; i += 2) bed = Math.min(bed, Math.hypot(beds[i].x - x, beds[i].z - z) - beds[i].half);
    d[k * 4] = 255 * land.terraceMap[k]; d[k * 4 + 1] = 255 * Math.max(0, Math.min(1, (land.shoreMap[k] + 0.1) / 0.5)); d[k * 4 + 2] = 255 * stain(x, z); d[k * 4 + 3] = 255 * smooth(0.1, -0.04, bed);
  }
  return picture(d, N);
}
function thirdPicture(land) {
  const d = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) { for (let c = 0; c < 3; c++) d[k * 4 + c] = 255 * land.third[k * 3 + c] * (1 - land.spring[k]); d[k * 4 + 3] = 255 * land.when[k]; }
  return picture(d, N);
}
// What the water has left in the salt, spring by spring: each of the places has colours of its own, every pool rings of them as it has dried back, and veins of
// them run through the pan. All of them dusty: a bright one would pass for a Warning, and pink is the corruption's
export function tintPicture(land, seed = land.seed) {
  const n = 2 * N, d = new Uint8Array(n * n * 4), n1 = noise(rng(seed + 63)), n2 = noise(rng(seed + 64)), { places, tops, shore, soft, level, terrace } = land;
  const hue = (name, or) => { const c = new THREE.Color(LOOK.color('shore-mineral-' + name, or)), m = (c.r + c.g + c.b) / 3 || 1; return [c.r / m, c.g / m, c.b / m]; };
  const gold = hue('gold', '#b59a62'), clay = hue('clay', '#b9805e'), copper = hue('copper', '#5c9c90'), violet = hue('violet', '#8179a8'), bone = hue('bone', '#b8ad9a'), moss = hue('moss', '#7f8f5c'), deep = hue('deep', '#5a78a0');
  const at = (list, u) => { for (let i = 1; i < list.length; i++) if (u < list[i][0]) { const [a, p, s] = list[i - 1], [b, q, t] = list[i], k = smooth(a, b, u); return [p, q, k, s + (t - s) * k]; } const [, p, s] = list[list.length - 1]; return [p, p, 0, s]; };
  // from a place's middle (0) out to its edge (1) and a little past it: which mineral, and how much
  const of = { pools: [[0, copper, 1], [0.3, copper, 0.9], [0.48, bone, 0.9], [0.66, gold, 1], [0.86, clay, 1], [1.05, clay, 0.6], [1.35, gold, 0]], reef: [[0, bone, 0.8], [0.5, clay, 0.55], [0.8, bone, 0.9], [1.05, violet, 0.7], [1.3, violet, 0]], crystals: [[0, violet, 1], [0.5, violet, 1], [0.75, deep, 0.9], [1, copper, 0.8], [1.35, copper, 0]], bones: [[0, bone, 1], [0.8, bone, 1], [1.05, gold, 0.6], [1.3, gold, 0]],
    steps: [[0, bone, 0.5], [0.45, clay, 0.75], [0.8, gold, 0.8], [1.1, clay, 0.6], [1.4, clay, 0]], towers: [[0, moss, 0.65], [0.6, bone, 0.6], [1, moss, 0.6], [1.3, moss, 0]], mirror: [[0, deep, 0.7], [0.8, deep, 0.7], [1.2, violet, 0.4], [1.4, violet, 0]] };
  const all = [...places.map((p) => ({ x: p.x, z: p.z, r: p.r, of: of[p.kind] })), ...tops.map((t) => ({ x: t.sx * 3.4, z: t.sz * 3.4, r: t.wide + 0.4 * t.run, of: of[t.make] }))], own = new Map(land.springs.map((p) => [level(p.x, p.z), copper]));      // (a living spring's water is copper green, wherever it is)
  for (let k = 0; k < n * n; k++) {
    const x = (k % n + 0.5) * CELL / 2 - HALF, z = (((k / n) | 0) + 0.5) * CELL / 2 - HALF, a = n1(x / 0.9, z / 0.9), b = n2(x / 0.32, z / 0.32), c = [1, 1, 1], lay = (m, s) => { for (let i = 0; i < 3; i++) c[i] += (m[i] - c[i]) * s; };
    lay(gold, 0.6 * smooth(0.02, 0.3, a + 0.4 * b)); lay(copper, 0.5 * smooth(0.02, 0.28, n2(x / 1.1 + 40, z / 1.1) + 0.35 * b)); lay(clay, 0.55 * smooth(0.06, 0.3, n1(x / 1.2 + 30, z / 1.2 + 30) - 0.35 * b));
    for (const p of all) { const u = Math.hypot(p.x - x, p.z - z) / p.r + 0.32 * a + 0.16 * b; if (u < 1.4) { const [m, q, s, much] = at(p.of, Math.max(0, u)); lay([0, 1, 2].map((i) => m[i] + (q[i] - m[i]) * s), much); } }
    // round water: a pale hem, then a ring for each time it stood higher. A pool's own colour lies on its bed
    const w = shore(x, z), wet = level(x, z);
    if (wet > -1) { if (!own.has(wet)) own.set(wet, [copper, deep, copper][own.size % 3]); lay(own.get(wet), 0.95); }
    else if (w < 0.34) { const y = w + 0.05 * b; lay(gold, 0.85 * smooth(0.03, 0.07, y) * smooth(0.15, 0.1, y)); lay(clay, 0.7 * smooth(0.13, 0.17, y) * smooth(0.27, 0.21, y)); lay(bone, 0.6 * smooth(0.05, 0.02, y)); }
    for (let i = 0; i < 3; i++) d[k * 4 + i] = Math.min(255, 127.5 * c[i]); d[k * 4 + 3] = 255 * soft(x, z) * (1 - terrace(x, z));
  }
  return picture(d, n);
}

// the moon's shadows, and the dark at the foot of what stands up. Drawn on to a canvas (`q`, its side `n` pixels), so whatever else throws one can be drawn over it
export function shadePicture(land, moon, q, n) {
  const m = 2 * N, d = q.createImageData(m, m), l = Math.hypot(moon.x, moon.z), dx = moon.x / l, dz = moon.z / l, up = moon.y / l, { at } = land;
  for (let j = 0, o = 0; j < m; j++) for (let i = 0; i < m; i++, o += 4) {
    const x = (i + 0.5) * CELL / 2 - HALF, z = (j + 0.5) * CELL / 2 - HALF, y = at(x, z); let over = -1;
    for (let s = 0.03; s < 1.1; s *= 1.28) { const h = (at(x + dx * s, z + dz * s) - y - up * s) / (0.012 + 0.05 * s); if (h > over) over = h; }
    const round = (at(x + 0.06, z) + at(x - 0.06, z) + at(x, z + 0.06) + at(x, z - 0.06)) / 4 - y;
    d.data[o + 1] = 255 * 0.76 * smooth(-0.6, 0.8, over);
    d.data[o + 2] = 255 * smooth(0.004, 0.05, round) * 0.4; d.data[o + 3] = 255;
  }
  // Feather only the cast shadow before adding contact shade. Use spare channels
  // for the horizontal pass and the hollows, then leave just green for the paint map.
  const a = d.data;
  function feather(k, step, i) {
    const left = k - (i ? step : 0), right = k + (i < m - 1 ? step : 0);
    return (a[i > 1 ? left - step : left] + 4 * a[left] + 6 * a[k] + 4 * a[right] + a[i < m - 2 ? right + step : right]) / 16;
  }
  for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < m; i++, k += 4) a[k] = feather(k + 1, 4, i);
  for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < m; i++, k += 4) a[k + 1] = a[k + 2] + feather(k, 4 * m, j);
  for (let k = 0; k < a.length; k += 4) a[k] = a[k + 2] = 0;
  const c = document.createElement('canvas'); c.width = c.height = m; c.getContext('2d').putImageData(d, 0, 0);
  q.imageSmoothingEnabled = true; q.drawImage(c, 0, 0, n, n);
}

// what every shader of the shore shares besides the jungle's own (jungleUniforms): put in the same object, before any material is made of it
export function saltUniforms(land, stain) {
  const c = (n, d) => ({ value: lit(n, d) }), glass = land.tops.find((t) => t.make === 'mirror');
  return {
    ...gritUniforms('shore'),
    uSalt: { value: saltPicture(land) }, uKind: { value: kindPicture(land, stain) }, uThirds: { value: thirdPicture(land) }, uTint: { value: tintPicture(land) }, uAwake: { value: new THREE.Vector3() }, uSwell: { value: new THREE.Vector2() }, uGust: { value: new THREE.Vector4(1, 0, 0, 0) }, uSwellLit: { value: lit('shore-tide', '#dcecff').multiplyScalar(LOOK.num('shore-tide-light', 2.6)) }, uMirror: { value: new THREE.Vector3(glass.x, glass.z, MIRROR) },
    uTrees: { value: null },   // (what stands and can fall draws its own shadow: shore-trees.js)
    uSaltA: c('shore-salt-a', '#3b4658'), uSaltB: c('shore-salt-b', '#8794a8'), uSaltC: c('shore-salt-dust', '#6d6a6c'), uCrack: c('shore-crack', '#10141f'), uPeat: c('shore-peat', '#17130f'), uMossy: c('shore-moss', '#4a5138'), uEarth: c('shore-root-earth', '#4b4438'), uGrown: { value: new THREE.Vector2(...LOOK.nums('shore-root-ground', [0.7, 1])) },
    uBrine: c('shore-brine', '#0b1a33'), uRoot: c('shore-trail', '#63cdb9'), uCrackLit: { value: new THREE.Vector4(...LOOK.nums('shore-crack-light', [1.5, 0.55, 0.3, 1.25])) }, uFilm: { value: LOOK.num('shore-film', 0.6) }, uGlint: { value: LOOK.num('shore-glint', 0.5) }, uMineral: { value: LOOK.num('shore-mineral', 1.7) }, uGritty: { value: LOOK.num('shore-corrupt-grit', 0.8) },
  };
}

// what any of the shore's shaders may ask
export const SALT = /* glsl */`
uniform sampler2D uSalt, uKind, uThirds, uTint; uniform vec3 uAwake;
uniform vec3 uMirror;             // the high ground that lies under water all the time: where, and how far round
uniform vec4 uGust;               // a gust going over the land (shore-air.js, roll): which way it goes (x, z), how far along that way its front has got (m), how strong it is (0: none)
// how far behind that front a spot is (m; below 0: it is still to come). The front is one broad line that wanders
float gustPast(vec2 p) { return uGust.z - dot(p, uGust.xy) + ${WANDERS[0].toFixed(2)} * (texture2D(uNoise, p * ${WANDERS[1].toFixed(2)}).r - 0.5); }
// how hard it blows there, 0..1: up within a hand's breadth, and off again over most of a metre
float gustAt(vec2 p) { if (uGust.w <= 0.0) return 0.0; float d = gustPast(p); return uGust.w * smoothstep(-0.1, 0.16, d) * smoothstep(0.95, 0.2, d); }
// how awake this spot is, 0..1: whose it is, and whether the river's coming has reached it yet
float awakeAt(vec2 p) { vec4 t = texture2D(uThirds, onMap(p)); return smoothstep(0.02, 0.98, 1.0 - dot(t.rgb, 1.0 - smoothstep(vec3(t.a), vec3(t.a + 0.07), uAwake * 1.07))); }
// that high ground's film: how much of a mirror it is here
float sheetAt(vec2 p) { return smoothstep(uMirror.z, uMirror.z - 0.05, distance(p, uMirror.xy) + 0.5 * (texture2D(uNoise, p * 0.43 + 0.3).g - 0.5) + 0.25 * (texture2D(uNoise, p * 1.9).g - 0.5)); }
// how much of a mirror anything is here: a pool of brine, that film, and what stands on woken plates
float glassAt(vec2 p) {
  vec4 k = texture2D(uKind, onMap(p)); float brine = smoothstep(0.2, 0.19, k.g), a = texture2D(uNoise, p * 0.43 + 0.3).g, plates = awakeAt(p) * (1.0 - smoothstep(0.3, 0.6, k.r)) * smoothstep(0.012, 0.022, texture2D(uSalt, onMap(p)).r * 0.064) * smoothstep(0.62, 0.5, texture2D(uSalt, onMap(p)).a * 0.55 + a * 0.5);
  return max(brine, max(sheetAt(p), plates * 0.8)) * (1.0 - k.b) * (1.0 - k.a);
}
`;

// How far off the salt's picture is read at a spot (`q` in FRAGMENT), which is what makes the cracks wander, from the 128 x 128 noise picture: into `out`, [x, z] in m
export function wander(noise, x, z, out) {
  const D = noise.image.data; out[0] = out[1] = 0;
  for (let n = 0; n < 2; n++) {
    const k = n ? 8.3 * 128 : 1.9 * 128, much = n ? 0.007 : 0.034, X = x * k - 0.5, Z = z * k - 0.5, i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j, a = i & 127, b = (i + 1) & 127, c = (j & 127) * 128, d = ((j + 1) & 127) * 128;
    for (let h = 0; h < 2; h++) out[h] += much * (((D[(c + a) * 4 + h] * (1 - u) + D[(c + b) * 4 + h] * u) * (1 - v) + (D[(d + a) * 4 + h] * (1 - u) + D[(d + b) * 4 + h] * u) * v) / 255 - 0.5);
  }
  return out;
}
// The same cracks for whatever shines down in one (shore-under.js): how far in the crack p is, 0..1, how much of its light reaches the salt beside it there, and whether there is a crack to be seen here at all. px: m to a pixel. Needs SHARED and SALT
export const CRACK = /* glsl */`
vec3 crackAt(vec2 p, float px) {
  vec4 a = texture2D(uNoise, p * 0.43 + 0.3), b = texture2D(uNoise, p * 1.9), c = texture2D(uNoise, p * 8.3), kind = texture2D(uKind, onMap(p));
  float d0 = texture2D(uSalt, onMap(p + (b.rg - 0.5) * 0.034 + (c.rg - 0.5) * 0.007)).r * ${f(WIDE)}, wide = mix(0.3, 1.15, smoothstep(0.3, 0.72, a.b * 0.62 + b.a * 0.38));
  return vec3(smoothstep(0.0055 + px, 0.0012, d0 / max(0.55, wide)), exp(-d0 * 90.0), smoothstep(0.02, 0.008, d0)) * (1.0 - 0.85 * smoothstep(0.35, 0.8, kind.r)) * (1.0 - smoothstep(0.45, 0.8, kind.b)) * (1.0 - kind.a);
}
`;

const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vAt, vN;
void main() {
  vAt = position; vN = normal;
  vec4 mvPosition = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${SKY}
${SALT}
${RIPPLE}
${GRIT}
uniform sampler2D uPaint;         // r: the trails' light, g: shade, b: what is rooted there (shore-plants.js rootMarks)
uniform sampler2D uTrees;         // r: the dead trees' shadows
uniform vec3 uSaltA, uSaltB, uSaltC, uCrack, uPeat, uMossy, uRoot, uEarth;
uniform vec2 uGrown;              // where something is rooted: how much of the ground there is earth, and how broken up it is
uniform vec4 uCrackLit;           // how bright a crack is under a pulse, where the jelly has just been, along a trail, and by a bug
uniform vec2 uSwell; uniform vec3 uSwellLit;      // the swell under the salt (shore-tide.js): how far out from the hill it has got, how strong
uniform float uFilm, uGlint, uMineral, uGritty;      // how much of a mirror the standing water is; how much the crystals glint; how strong its colours are; how grainy the corruption
varying vec3 vAt, vN;
// how high the salt stands over the ground's own shape (m): each great plate has a trench round it and a lip of crystals pushed up along that; the small ones only a seam
float relief(vec4 s, float lip, float small, float wide) {
  float d = s.r * ${f(WIDE)} / wide, e = s.g * ${f(FINE)}, a = (d - 0.0125) / 0.0085;
  return 0.0052 * lip * exp(-a * a) - 0.0075 * min(1.0, wide * 1.4) * smoothstep(0.0075, 0.001, d) - (0.0022 * smoothstep(0.0036, 0.0004, e) - 0.0008 * smoothstep(0.003, 0.012, e)) * small;
}
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vAt.xz, m = onMap(p); vec3 eye = cameraPosition - vAt, n0 = normalize(vN);
  float far = length(eye), px = max(length(dFdx(vAt)), length(dFdy(vAt))); gritFrom(vAt, far);
  vec4 w = texture2D(uWeave, m), ground = texture2D(uGlowMap, m), paint = texture2D(uPaint, m), kind = texture2D(uKind, m);
  vec4 a = texture2D(uNoise, p * 0.43 + 0.3), b = texture2D(uNoise, p * 1.9), c = texture2D(uNoise, p * 8.3);
  // (up a face the pictures are laid on from the side: from above they would be drawn out into threads)
  float turned = smoothstep(0.35, 0.65, abs(n0.x) / (abs(n0.x) + abs(n0.z) + 1e-5)), up = smoothstep(0.86, 0.62, n0.y); vec3 gx = dFdx(vAt), gy = dFdy(vAt);
  if (up > 0.0) {
    b = mix(b, mix(textureGrad(uNoise, vAt.xy * 1.9, gx.xy * 1.9, gy.xy * 1.9), textureGrad(uNoise, vAt.zy * 1.9 + 0.4, gx.zy * 1.9, gy.zy * 1.9), turned), up);
    c = mix(c, mix(textureGrad(uNoise, vAt.xy * 8.3, gx.xy * 8.3, gy.xy * 8.3), textureGrad(uNoise, vAt.zy * 8.3 + 0.4, gx.zy * 8.3, gy.zy * 8.3), turned), up);
  }
  float awake = awakeAt(p), level = smoothstep(0.7, 0.94, n0.y), sheer = 1.0 - smoothstep(0.45, 0.72, n0.y), steps = kind.r, stain = kind.b, bed = kind.a;
  // --- the cracks. They wander a little, and give out where running water has built the salt up smooth, on a face, and under peat
  vec2 q = p + (b.rg - 0.5) * 0.034 + (c.rg - 0.5) * 0.007; float plates = level * (1.0 - 0.85 * smoothstep(0.35, 0.8, steps)) * (1.0 - smoothstep(0.45, 0.8, stain)) * (1.0 - bed);
  float small = smoothstep(0.42, 0.62, a.r + 0.25 * (b.a - 0.5)) * (1.0 - 0.7 * steps) * (1.0 - stain) + bed, lip = plates * (0.35 + 1.1 * b.g + 0.5 * c.b), e = max(0.0042, px * 1.2);
  // (some are a hand wide and some a hair, and each goes from one to the other)
  float wide = mix(0.3, 1.15, smoothstep(0.3, 0.72, a.b * 0.62 + b.a * 0.38)); small = max(small, max(smoothstep(0.08, 0.4, paint.r), 0.9 * smoothstep(0.1, 0.45, paint.b)));
  vec4 s = texture2D(uSalt, onMap(q)); float d0 = s.r * ${f(WIDE)}, d1 = d0 / wide, d2 = s.g * ${f(FINE)}, h = relief(s, lip, small * level, wide);
  vec2 bump = vec2(relief(texture2D(uSalt, onMap(q + vec2(e, 0.0))), lip, small * level, wide), relief(texture2D(uSalt, onMap(q + vec2(0.0, e))), lip, small * level, wide)) - h;
  bump = bump / e * smoothstep(0.03, 0.006, px);
  float line = smoothstep(0.0055 + px, 0.0012, d1) * plates, seam = smoothstep(0.0024 + px, 0.0003, d2) * small * level * smoothstep(0.012, 0.003, px), raised = exp(-pow((d1 - 0.0125) / 0.0095, 2.0)) * lip;
  // --- what is rooted here has broken the crust coming up: damp dark earth right round it, and further out the salt cracked into flakes that stand up off it. All of it broken by the noise, so that it ends nowhere in particular
  float grown = 0.0, flaked = 0.0, flake = 0.0;
  if (paint.b > 0.004 && far < 4.0) {   // (far off, what grew there is gone from sight too)
    vec4 fleck = textureLod(uNoise, p * 23.0, max(0.0, log2(px * 23.0 * 128.0))); float ragged = (0.5 * (c.g - 0.5) + 0.35 * (c.r - 0.5) + 0.3 * (fleck.b - 0.5)) * smoothstep(0.0, 0.2, paint.b);
    grown = smoothstep(0.4, 0.62, paint.b + ragged); flaked = smoothstep(0.06, 0.24, paint.b + 0.7 * ragged) * (1.0 - 0.8 * grown); flake = smoothstep(0.44, 0.52, 0.55 * fleck.g + 0.45 * c.g + 0.2 * (fleck.r - 0.5)); float seen = smoothstep(4.0, 2.2, far); grown *= seen; flaked *= seen;
    vec2 heave = vec2(textureLod(uPaint, onMap(p + vec2(0.009, 0.0)), 0.0).b, textureLod(uPaint, onMap(p + vec2(0.0, 0.009)), 0.0).b) - paint.b;
    bump += (heave * 1.6 + ((c.ga - 0.5) * 1.2 + (fleck.gb - 0.5) * 1.8 * smoothstep(0.004, 0.0012, px)) * max(grown, flaked)) * uGrown.y;
  }
  // --- running water left it in rims, one over another, on whatever slopes; and in curtains down a face
  float rims = 0.0, slope = 1.0 - n0.y;
  if (steps > 0.02 || sheer > 0.0) {
    float y = vAt.y * 46.0 + 3.4 * b.r + 1.5 * a.g + 0.5 * c.g, on = steps * smoothstep(0.004, 0.03, slope) * (1.0 - sheer), k = fract(y); rims = on * smoothstep(0.0, 0.25, k) * smoothstep(1.0, 0.55, k) * smoothstep(0.02, 0.005, px);
    bump -= n0.xz * (smoothstep(0.75, 1.0, k) - 0.45 * smoothstep(0.0, 0.5, k)) * on * 1.1 * smoothstep(0.012, 0.003, px);
  }
  // (beds of salt, that sag and swell and are cut off; and where it dripped, here and there)
  float high = vAt.y + 0.07 * (a.r - 0.5) + 0.11 * (b.g - 0.5) + 0.022 * (c.r - 0.5), sway = 0.09 * (b.r - 0.5) + 0.02 * (c.b - 0.5), drip = smoothstep(0.42, 0.62, a.b * 0.5 + b.a * 0.5);
  vec4 hang = mix(texture2D(uNoise, vec2((p.x + sway) * 2.6, vAt.y * 0.9 + 0.3)), texture2D(uNoise, vec2((p.y + sway) * 2.6, vAt.y * 0.9 + 0.3)), turned), band = mix(texture2D(uNoise, vec2(p.x * 0.4 + 0.2, high * 4.2)), texture2D(uNoise, vec2(p.y * 0.4 + 0.2, high * 4.2)), turned);
  bump += vec2(-n0.z, n0.x) * ((hang.g - 0.5) * 1.5 * drip + (c.g - 0.5) * 0.8) * sheer - n0.xz * ((band.r - 0.5) * 1.3 + (b.b - 0.5) * 0.7) * sheer;
  bump += (c.ga - 0.5) * 0.22 * (1.0 - 0.6 * steps) + (texture2D(uNoise, p * 23.0).gb - 0.5) * 0.34 * smoothstep(0.004, 0.0012, px);        // (its grain)
  vec3 n = normalize(n0 - vec3(bump.x, 0.0, bump.y));
  // --- what colour it is
  float tone = 0.34 + 0.34 * (s.b - 0.5) + 0.75 * (b.g - 0.5) + 0.5 * (a.g - 0.5) + 0.3 * (c.b - 0.5);
  vec3 col = mix(uSaltA, uSaltB, clamp(tone + 0.42 * raised + 0.25 * steps + 0.2 * rims, 0.0, 1.0));
  col = mix(col, uSaltC * (0.6 + 0.9 * c.g), 0.55 * smoothstep(0.52, 0.72, a.a + 0.3 * (b.b - 0.5)) * (1.0 - 0.7 * steps) * (1.0 - raised));      // dust, blown into drifts
  col = mix(col, mix(uSaltA * 0.6, uSaltB, clamp(band.g * 0.75 + 0.3 * mix(0.5, hang.r, drip) + 0.35 * (c.g - 0.5), 0.0, 1.0)), sheer * 0.8);
  // what is in it: a face shows it in bands, and it is richest where the shore is awake
  vec4 tint = texture2D(uTint, onMap(p + (b.gb - 0.5) * 0.09 + (c.gb - 0.5) * 0.03)); float loose = tint.a; vec3 mineral = pow(tint.rgb * 2.0, vec3(uMineral));
  col *= mix(vec3(1.0), mineral, (0.66 + 0.34 * awake) * (0.72 + 0.4 * sheer * band.r + 0.28 * c.g) * (1.0 - 0.5 * raised));
  // blown salt lies in ripples across the wind, a hand's breadth apart and less
  if (loose > 0.02) { float along = dot(p, vec2(0.83, 0.56)) + 0.03 * b.r + 0.055 * a.g, r1 = along * 24.0, s1 = fract(r1), k1 = loose * smoothstep(0.02, 0.004, px) * smoothstep(0.75, 0.95, n0.y); bump += vec2(0.83, 0.56) * (smoothstep(0.0, 0.7, s1) * smoothstep(1.0, 0.7, s1) - 0.5) * 0.5 * k1; col *= 1.0 + 0.16 * k1 * (smoothstep(0.5, 0.75, s1) * smoothstep(1.0, 0.8, s1) - 0.3); n = normalize(n0 - vec3(bump.x, 0.0, bump.y)); }
  // by the brine it is caked: a pale hem where the water ends, then rings, one for each time it has sunk
  float by = kind.g * 0.5 - 0.1, ring = by + 0.016 * (b.r - 0.5) + 0.007 * (c.g - 0.5);
  if (by < 0.3) { float cake = smoothstep(0.2, 0.0, abs(ring - 0.015)); col = mix(col, uSaltB * 1.15, 0.55 * cake * (0.5 + c.g)); col *= 1.0 - 0.34 * smoothstep(0.0, -0.05, ring); col *= 1.0 + 0.2 * smoothstep(0.75, 1.0, sin(ring * 260.0)) * smoothstep(0.14, 0.04, ring) * smoothstep(0.015, 0.004, px); }
  col = mix(col, mix(uSaltA * vec3(0.72, 0.7, 0.72), uSaltC * 0.8, b.g), 0.75 * bed);      // silt
  if (flaked + grown > 0.0) {
    vec3 stuff = mix(vec3(1.0), mineral, 0.6); float on = uGrown.x * (1.0 - stain); col = mix(col * (1.0 - 0.5 * flaked * (1.0 - flake) * on), uSaltB * stuff * (0.6 + 0.7 * c.b), 0.4 * flaked * flake * on);
    col = mix(col, mix(vec3(1.0), mineral, 0.4) * mix(uEarth * (0.5 + 1.1 * c.g), uMossy * (0.45 + 1.3 * c.b * (0.6 + 0.8 * texture2D(uNoise, p * 31.0).g)), smoothstep(0.4, 0.62, 0.6 * b.a + 0.4 * c.r)), grown * on);
  }
  col = mix(col, uCrack, max(line, 0.55 * seam) * (1.0 - 0.75 * stain));
  // Broken crystals on the shoulders of the cracks. Keep the channel itself open.
  float crust = (1.0 - smoothstep(0.006, 0.025, abs(d1 - 0.015))) * plates * (1.0 - line);
  crust *= smoothstep(0.32, 0.59, c.g * 0.65 + b.a * 0.35) * (1.0 - grown) * (1.0 - stain);
  col = mix(col, uSaltB * mix(vec3(1.0), mineral, 0.4) * (1.05 + 0.95 * c.b), crust * uSurface.z);
  col *= 1.0 - 0.3 * smoothstep(0.012, 0.0, d1) * plates * (1.0 - line);
  // where the bog lies on it: moss, then black silt, and a bloom of white where that has dried out
  if (stain > 0.01) {
    float over = stain + 0.34 * (c.g - 0.5) + 0.3 * (b.b - 0.5), peat = smoothstep(0.34, 0.56, over), moss = smoothstep(0.78, 0.98, over + 0.12 * (c.b - 0.5)) * smoothstep(0.6, 0.85, n0.y);
    col = mix(col, uSaltB * 1.05, 0.5 * smoothstep(0.1, 0.3, over) * (1.0 - peat) * smoothstep(0.45, 0.7, c.g + 0.3 * b.g));
    col = mix(col, uPeat * (0.6 + 1.5 * c.g), peat * 0.93); col = mix(col, uMossy * (0.3 + 1.7 * c.b * c.b + 0.4 * b.g), moss);
    bump *= 1.0 - peat;
  }
  { vec3 w3 = pow(abs(n0), vec3(4.0)); gritOn(0.0, vAt, w3 / (w3.x + w3.y + w3.z), (1.0 - 0.8 * line) * (1.0 - 0.8 * stain) * (1.0 - 0.7 * grown) * (1.0 - 0.5 * loose), col, n); }      // (its crust: photo scans)
  // --- the light on it
  col = underfoot(col, (1.0 - paint.a) * (1.0 - line), vAt, up, b.gb);
  float tree = texture2D(uTrees, m, 1.6).r, dark = max(paint.g, tree), jag = 0.5 + 0.5 * dot(n, uMoonDir); vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.35 * dark) + uMoon * max(0.0, dot(n, uMoonDir)) * (1.0 - 0.9 * dark);
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float dj = dot(j, j), glow = uJellyLight * 1.25 / (dj + uJellySoft.x);
  L += uJellyColor * glow * mix(uJellySoft.y, 1.0, max(0.0, dot(j / sqrt(dj + 1e-6), n)));
  L += ground.rgb * 2.2 * uEmit;
  col *= L * (1.0 - 0.45 * smoothstep(0.009, 0.0, d1) * plates) * (1.0 - 0.22 * tree);
  col += uSaltB * uJellyColor * glow * raised * 0.35;                      // (light goes a little way into the crystals)
  // where the river has been: water stands on the plates a finger's breadth deep, held in by their lips, and the sky lies in it
  float damp = max(awake * (1.0 - 0.5 * steps), smoothstep(0.03, -0.01, ring)) * (1.0 - bed);
  col *= 1.0 - 0.3 * damp * (1.0 - raised);
  // and by the river, and behind its falls, the salt is soaked: dark, out to an edge as uneven as itself, and shining
  float bank = smoothstep(0.02, 0.3, awake) * smoothstep(0.14, 0.27, bed + 0.36 * (b.g - 0.5) + 0.2 * (c.b - 0.5));
  if (bank > 0.01) { vec3 v0 = eye / far, r0 = reflect(-v0, normalize(n0 + 0.5 * (n - n0))); r0.y = abs(r0.y); col = col * (1.0 - (0.34 + 0.24 * smoothstep(0.3, 0.8, bed)) * bank) + bank * skyAt(r0) * (0.04 + 0.32 * pow(1.0 - max(0.0, dot(n0, v0)), 4.0)) * uFilm; }
  float film = awake * level * (1.0 - stain) * (1.0 - bed) * smoothstep(0.97, 0.995, n0.y) * smoothstep(0.012, 0.022, d1 + 0.012 * (b.g - 0.5)) * smoothstep(0.62, 0.5, s.a * 0.55 + a.g * 0.5 + 0.12 * (c.g - 0.5)) * (1.0 - smoothstep(0.3, 0.6, steps));
  float glass = level * smoothstep(0.985, 0.996, n0.y) * (1.0 - bed) * sheetAt(p);
  film = max(film * (1.0 - max(grown, 0.7 * flaked)), glass * (1.0 - 0.35 * line));
  film *= 1.0 - uSurface.x * crust;
  vec3 v = eye / far;
  if (film > 0.01) {
    vec3 wave = rippleAt(p), nw = normalize(vec3((b.r - 0.5) * 0.03 + (texture2D(uNoise, p * 0.9 + uT * vec2(0.012, 0.007)).g - 0.5) * 0.03 - wave.x * 0.4, 1.0, (b.a - 0.5) * 0.03 - wave.y * 0.4)), r = reflect(-v, nw), even = reflect(-v, normalize(vec3(-wave.x * 0.3, 1.0, -wave.y * 0.3))); r.y = abs(r.y); even.y = abs(even.y);
    vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vAt; float miss = length(to - r * max(0.0, dot(to, r))), glance = 0.35 + 0.65 * pow(1.0 - max(0.0, v.y), 2.5);
    col = mix(col, col * mix(0.45, 0.3, glass) * (1.0 - 0.35 * smoothstep(0.0, 0.5, dot(wave.xy, normalize(p - uJ.xz + 1e-4)))) + skyAt(r) * glance * mix(uFilm, 1.0, glass) + starsAt(even) * (1.0 - glance) * 0.7 + uJellyColor * pow(max(0.0, dot(nw, normalize(v + normalize(to)))), 60.0) * min(1.0, length(wave.xy) * 4.0) * exp(-length(to) * 3.5) * 0.4 + uJellyColor * (smoothstep(0.05, 0.012, miss) * 0.16 + exp(-miss * 24.0) * 0.1) * (0.6 + 0.8 * c.r), film);
  }
  // crystals catch the moon and the jelly, each only from where it faces
  if (far < 1.3 && uGlint > 0.0) {
    vec2 at = floor(p * 480.0), in_ = fract(p * 480.0) - 0.5; float own = dice(at); in_ -= 0.5 * (vec2(own, dice(at + 31.0)) - 0.5); vec3 face = normalize(n + 1.1 * (vec3(own, dice(at + 7.0), dice(at + 19.0)) - 0.5));
    float some = step(0.8, dice(at + 3.0)) * smoothstep(0.45, 0.1, length(in_)) * smoothstep(0.002, 0.0007, px) * smoothstep(1.3, 0.7, far) * (1.0 - film) * (1.0 - stain) * (0.35 + raised + rims + crust);
    col += some * uGlint * (uMoon * (1.0 - dark) * pow(max(0.0, dot(face, normalize(v + uMoonDir))), 70.0) + uJellyColor * min(glow, 0.8) * pow(max(0.0, dot(face, normalize(v + normalize(j)))), 50.0));
  }
  // --- light in the cracks: a thread down the middle of each, and a little of it on the salt either side
  float fine = smoothstep(0.0018 + px * 0.8, 0.0002, d2) * small * level * (1.0 - bed), deep = smoothstep(0.0042 + px, 0.0006, d0) * plates, thread = (deep + 0.3 * fine) * (1.0 - stain), halo = exp(-d0 * 95.0) * plates * 0.16, held = 0.55 + 0.9 * c.r;
  float calm = 1.0 - 0.85 * smoothstep(0.05, 0.4, w.b), wash = awake * (0.42 + 0.3 * sin(a.r * 26.0 - uT * 0.7));
  float way = paint.r * (0.75 + 0.35 * sin(a.g * 30.0 - uT * 0.9)), ways = way * ((deep + halo * 1.6) * 1.25 + (0.75 * fine + 0.1 * exp(-d2 * 190.0) * level) * held);      // (a trail: every crack along it alight, to the finest)
  col += uPulse * uEmit * calm * ((thread + halo) * held * (uCrackLit.x * w.r + uCrackLit.y * w.a + 0.55 * wash) + w.r * 0.035);
  // the swell going by underneath: sharp in front, a tail behind, and none under a third that is awake
  if (uSwell.y > 0.0) { float off = uSwell.x - length(p) + 0.05 * (a.g - 0.5), by_ = smoothstep(-0.05, 0.02, off) * exp(-max(0.0, off) * 5.5) * uSwell.y * (1.0 - awake); col += uSwellLit * uEmit * by_ * ((thread + halo * 1.7) * held + 0.012); }
  col += uRoot * uEmit * calm * ways * (uCrackLit.z + 1.6 * w.r);
  float sick = w.b * w.b; col = mix(col, col * vec3(0.62, 0.56, 0.55), min(0.8, w.b) * (1.0 - stain));
  // (the corruption's light is not clean: it comes up in grains, some of them flung out on the salt)
  float grit = texture2D(uNoise, p * 27.0).g * 0.6 + texture2D(uNoise, p * 61.0).b * 0.4, coarse = mix(1.0, 0.2 + 1.7 * smoothstep(0.4, 0.62, grit), uGritty);
  col += uCorrupt * uBlight * ((thread * 1.2 + halo * 1.6) * coarse + uGritty * 0.35 * smoothstep(0.62, 0.7, grit) * (0.25 + smoothstep(0.03, 0.004, d1))) * held * sick * uCrackLit.w;
  col = mix(col, mistLit(ground.rgb * 3.0 * uEmit), mistAt(vAt, 0.3 * smoothstep(0.92, 0.6, n0.y), ground.a));
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const saltMaterial = (shared, ripples) => new THREE.ShaderMaterial({ name: 'shore salt', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...shared, uRipple: { value: ripples.texture }, uSheet: { value: ripples.middle } } });
