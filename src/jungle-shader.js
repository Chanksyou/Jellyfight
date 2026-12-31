// The jungle's two shaders. LIVING draws every plant and animal; LAND draws the ground, the stones and the Heartroots.
//
// The jungle has no lamps: the moon through a canopy, the jelly and the Weave light it, worked out here a corner
// at a time (what reaches a plant is read in the vertex shader), so a leaf's pixel costs two texture reads: its skin and its blemishes.
// Every shape comes in two poses, `position` (at rest) and `aOpen`; the Weave under its root says how far between
// them it is (uOpen), so a flower opening, a leaf folding shut and a Puffcap swelling are one line of shader.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { HALF, noise, rng, smooth } from './jungle-land.js';
import { landDetail, loadScans, scannedSkins } from './jungle-textures.js';
import { WIND } from './jungle-wind.js';
import { RAIN } from './jungle-rain.js';

// a look.css colour as light (this game keeps three.js's colour management off, so hex values are used as they are)
export const lit = (name, fallback) => new THREE.Color(LOOK.color(name, fallback)).convertSRGBToLinear();

// Soft noise in a small tiling picture: r broad, g finer, b finest, a unrelated broad. Read instead of worked out
function noisePicture() {
  // (each layer repeats just where the picture does, or its edges show as straight lines across the mist, the moss and the water)
  const n = 128, d = new Uint8Array(n * n * 4), layer = (k) => { const f = noise(rng(77), k); return (i, j) => 127 + 170 * f(i * k / n, j * k / n); }, broad = layer(8), some = layer(16), fine = layer(64);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = (j * n + i) * 4;
    d[o] = broad(i, j); d[o + 1] = some(i, j) * 0.6 + fine(i, j) * 0.4; d[o + 2] = fine(i, j); d[o + 3] = broad(j + 8, i + 8);
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// The skin of plants close up, four small pictures drawn here: a leaf (the space between its midrib and its edge, three side veins long, with a
// net of cells puffed up between the veins), a blade (fibres along it: grass, stems, gills), a mushroom's cap and moss (both seen from above).
// rg: how the surface tilts across and along, b: its tone, a: its veins (or the cap's freckles). Far off they blur away to nothing
// how a plant's leaves are cut out of their sheets (`cut` in LIVING_FRAGMENT)
const CUTS = { fern: 1, clover: 2, ivy: 3, tuft: 4, star: 5, palm: 6, leaf: 7 };
// a pixel's alpha only smooths its edge: the picture's own stays whole, or High's corner shadows light the edges up
export const SOFT_EDGE = { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation };
export const SKINS = { leaf: 0, blade: 1, cap: 2, moss: 3, stipe: 4, hide: 5, shell: 6, puff: 7 };   // (from stipe on: photo scans, jungle-textures.js scannedSkins)
const bow = (a) => 1.75 * a - 0.45 * a * a;      // how a side vein curves up toward the tip
function skinPicture() {
  const n = 256, random = rng(41), f = noise(rng(78)), { leaf, skins: scans } = scannedSkins() || { skins: [] }, d = new Uint8Array(n * n * 4 * (4 + scans.length)), clamp = (x) => Math.max(0, Math.min(1, x)), step = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  // scattered points in nx x ny squares, tiling: [how far to the nearest, how much farther to the next, the nearest's number, and which way it lies (2)]
  const cells = (nx, ny) => {
    const P = Float32Array.from({ length: nx * ny * 3 }, random), out = new Float64Array(5), by = new Float64Array(27);
    let was = -1;
    return (x, y) => {
      const X = Math.floor(x), Y = Math.floor(y), here = (Y + 99) * 999 + X;
      if (here !== was) for (let k = 0; k < 9; k++) {      // (the nine squares about it, kept until it leaves its own)
        const i = X + k % 3 - 1, j = Y + (k / 3 | 0) - 1, o = (((j % ny) + ny) % ny * nx + ((i % nx) + nx) % nx) * 3;
        by[k * 3] = i + 0.12 + 0.76 * P[o]; by[k * 3 + 1] = j + 0.12 + 0.76 * P[o + 1]; by[k * 3 + 2] = P[o + 2];
      }
      was = here;
      let a = 9, b = 9, m = 0;
      for (let k = 0; k < 27; k += 3) { const u = by[k] - x, v = by[k + 1] - y, q = u * u + v * v; if (q < a) { b = a; a = q; m = k; } else if (q < b) b = q; }
      out[0] = Math.sqrt(a); out[1] = Math.sqrt(b) - out[0]; out[2] = by[m + 2]; out[3] = by[m] - x; out[4] = by[m + 1] - y;
      return out;
    };
  };
  const wide = cells(5, 12), fine = cells(14, 33), wart = cells(7, 7), pore = cells(26, 26), tuft = cells(9, 9), under = cells(12, 12);
  // soft noise, worked out once and read back at 8 (and 16) and 32 to a picture
  const tile = (k) => { const t = new Float32Array(n * n); for (let i = 0; i < t.length; i++) t[i] = f((i % n + 0.5) * k / n, ((i / n | 0) + 0.5) * k / n); return t; }, broad = tile(8), grit = tile(32);
  const N = (t, x, y) => t[((y * n) & 255) * n + ((x * n) & 255)];
  // each gives [height, tone, veins]
  const draw = [
    (x, y) => {
      const q = 3 * y - bow(x) + 0.05 * N(broad, x, y), s = Math.abs(q - Math.floor(q) - 0.5), main = step(0.075 - 0.045 * x, 0, s);
      const w = wide(x * 5, q * 4), w1 = w[1], tone = w[2], c = fine(x * 14, q * 11);
      const net = step(0.13, 0, w1) * 0.6, web = step(0.16, 0, c[1]) * 0.35;
      return [0.95 * Math.sqrt(Math.min(1, s * 2.4)) + 0.34 * step(0, 0.45, w1) + 0.13 * step(0, 0.4, c[1]), 0.43 + 0.3 * Math.max(main, net, web) + 0.12 * (tone - 0.5) + 0.12 * N(grit, x, y) - 0.1 * step(0.16, 0.06, s) * (1 - main), main];
    },
    (x, y) => {
      const X = x + 0.012 * N(broad, 0.3, y), a = Math.abs((X * 5) % 1 - 0.5), b = (0.25 + 0.25 * Math.cos((X + 0.03 * N(broad, x, 0.1)) * 82)) * (0.6 + 0.8 * N(broad, 2 * x, 0.7)), main = step(0.13, 0, a), g = 0.8 * f(x * 40, y * 8);
      return [0.5 * Math.sin(a * 3.14) + 0.2 * b * 2 + 0.25 * g, 0.46 + 0.1 * main + 0.05 * (1 - b * 2) + 0.3 * g, main];
    },
    (x, y) => {
      const X = x + 0.02 * N(broad, x, y), Y = y + 0.02 * N(broad, y, x), w = wart(X * 7, Y * 7), size = w[2] > 0.45 ? 0.1 + 0.28 * w[2] : 0, spot = size && step(size, size * 0.45, w[0] + 0.1 * N(grit, x, y)), c = pore(x * 26, y * 26);
      return [0.8 * spot + 0.22 * step(0, 0.5, c[1]) + 0.3 * N(broad, 2 * x, 2 * y), 0.4 + 0.42 * spot + 0.1 * step(0.05, 0.5, c[1]) + 0.22 * N(broad, 2 * x, 2 * y) - 0.08 * step(0.5, 0.2, w[0]) * (1 - spot), spot];
    },
    (x, y) => {
      let best = 0, own = 0;          // little stars of leaves, some over others
      for (const [t, k] of [[tuft, 9], [under, 12]]) {
        const w = t(x * k, y * k), r = w[0] * (0.8 + 0.5 * w[2]);
        if (r > 0.88) continue;
        const leaf = Math.sqrt(0.5 + 0.5 * Math.cos((Math.atan2(w[4], w[3]) + w[2] * 6 + r) * (w[2] > 0.5 ? 5 : 6))), h = clamp(1.2 - r * 1.35) * (0.4 + 0.6 * Math.max(leaf, 1 - r * 4)) * (0.65 + 0.35 * w[2]);
        if (h > best) { best = h; own = w[2]; }
      }
      const lump = N(broad, x, y);
      return [best + 0.8 * lump, 0.1 + 0.6 * best + 0.2 * (own - 0.5) + 0.25 * lump + 0.12 * N(grit, x, y), 0.25 * best];
    },
    ...scans,
  ];
  if (leaf) draw[0] = leaf;
  const H = new Float32Array(n * n);
  draw.forEach((at, k) => {
    const o = k * n * n * 4;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [h, tone, vein] = at((i + 0.5) / n, (j + 0.5) / n), q = j * n + i; H[q] = h; d[o + q * 4 + 2] = 255 * clamp(tone); d[o + q * 4 + 3] = 255 * clamp(vein); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const q = j * n + i, l = i ? q - 1 : q, r = i < n - 1 ? q + 1 : q, u = ((j + 1) % n) * n + i, b = ((j + n - 1) % n) * n + i;
      d[o + q * 4] = 127.5 + 127 * Math.max(-1, Math.min(1, (H[r] - H[l]) * 5)); d[o + q * 4 + 1] = 127.5 + 127 * Math.max(-1, Math.min(1, (H[u] - H[b]) * 5));
    }
  });
  const t = new THREE.DataArrayTexture(d, n, n, draw.length);
  t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.RepeatWrapping;       // (a leaf's other half is its mirror)
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 2; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// How quiet the scenery's colours are, so that what fights stands out (look.css --<land>-calm, --<land>-tone, --<land>-soft): every pixel of it leans to one tone, as bright as it was but
// for its lights, which are held down. Written into three's own last step, so it holds for each scenery shader with CALM (SHARED has it) that is given the land's uCalm; what fights,
// warns or is to be picked up takes standsOut() instead, and a shader keeps a part of its own (sour water, the ground a bug sickens) by raising `keeps`
export const CALM = /* glsl */`
#define SCENERY
uniform vec4 uCalm;      // the tone, and how far to it
uniform float uGentle;     // how far its lights and darks draw together (0 as painted, 1 all as bright)
float keeps = 0.0;
`;
THREE.ShaderChunk.tonemapping_fragment = /* glsl */`#ifdef SCENERY
  if (uCalm.a + uGentle > 0.0) {
    float bright = max(1e-4, dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722))), own = 1.0 - min(1.0, keeps), even = mix(1.0, min(4.0, pow(bright / 0.05, -uGentle)), own);   // (0.05: a middling dark ground, left as bright as it is)
    gl_FragColor.rgb *= even; bright *= even; gl_FragColor.rgb = mix(gl_FragColor.rgb, uCalm.rgb * bright / (1.0 + 1.2 * bright), uCalm.a * own);
  }
#endif
${THREE.ShaderChunk.tonemapping_fragment}`;
export function calmOf(place) {
  const c = lit(`${place}-tone`, '#8090a0'), l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return { uCalm: { value: new THREE.Vector4(c.r / l, c.g / l, c.b / l, LOOK.num(`${place}-calm`, 0)) }, uGentle: { value: LOOK.num(`${place}-soft`, 0) } };
}
export const standsOut = () => ({ uHush: { value: 0 }, uCalm: { value: new THREE.Vector4(0, 0, 0, 0) }, uGentle: { value: 0 } });

// what both shaders share, one object for every material: set once a frame (jungle.js)
export function jungleUniforms(weave) {
  const c = (n, d) => ({ value: lit(n, d) }), v = (n, d) => ({ value: LOOK.num(n, d) });
  return {
    uT: { value: 0 }, uJ: { value: new THREE.Vector3() }, uWake: { value: new THREE.Vector2(1e3, 1e3) }, uJellyColor: { value: new THREE.Color() }, uJellyLight: v('jungle-jelly-light', 0.05), uJellySoft: { value: new THREE.Vector2(...LOOK.nums('jungle-jelly-soft', [0.014, 0.2])) },
    uWeave: { value: weave.texture }, uLand: { value: null }, uGlowMap: { value: null }, uCast: { value: null }, uPaint: { value: null }, uBank: { value: null }, uNoise: { value: noisePicture() }, uSkins: { value: skinPicture() },
    uLies: { value: new THREE.Vector4(loadScans.has('jungle') ? LOOK.num('jungle-lie', 1) : 0, 1 / LOOK.num('jungle-lie-size', 0.8), LOOK.num('jungle-lie-dip', 0.3), LOOK.num('jungle-lie-relief', 0.9)) },
    uSurface: { value: new THREE.Vector3(...LOOK.nums('jungle-surface', [0.68, 0.65, 0.45])) },
    uSky: c('jungle-sky-light', '#7c99a3'), uUnder: c('jungle-under-light', '#36383d'), uMoon: c('jungle-moon', '#95a1aa'), uMoonDir: { value: new THREE.Vector3(...LOOK.nums('jungle-moon-from', [-0.5, 0.8, -0.35])).normalize() },
    uPulse: c('jungle-pulse', '#63cdb9'), uNectar: c('jungle-nectar', '#d9a05e'), uCorrupt: c('jungle-corrupt', '#ff1a0c'), uCorruptEdge: c('jungle-corrupt-edge', '#ff1a0c'), uBlight: v('jungle-corrupt-ground', 0.45),
    uHaze: c('haze-color-jungle', '#1a272c'), uHazeK: v('haze-jungle', 0.38), uMist: c('jungle-mist-color', '#6d8791'), uMistK: v('jungle-mist', 0.62),
    uEmit: v('jungle-glow', 1.5), uRelief: v('jungle-leaf-relief', 1.05), uThrough: v('jungle-leaf-through', 2.2), uAge: v('jungle-leaf-age', 1), uWax: v('jungle-leaf-wax', 2), uTorn: v('jungle-leaf-torn', 1), uDew: v('jungle-leaf-dew', 1),
    uNight: v('jungle-night', 0.3), uFootShade: v('jungle-foot-shade', 0), uNod: v('jungle-rain-nod', 0.01), uRain: { value: new THREE.Vector4(1, 0, -1000, -1000) }, uMistLit: { value: new THREE.Vector2(...LOOK.nums('jungle-mist-lit', [0.4, 0.5])) }, uWade: { value: new THREE.Vector2(...LOOK.nums('jungle-mist-wade', [0.5, 0.38])) },
  };
}

// the mist closes slowly behind the jelly (P): the end of its opening trails after it, never far (each frame)
export function wake(U, P, dt) {
  const W = U.uWake.value, k = Math.exp(-dt / 0.9);
  W.set(P.x + (W.x - P.x) * k, P.z + (W.y - P.z) * k);
  const d = Math.hypot(W.x - P.x, W.y - P.z);
  if (d > 0.45) { const far = d > 2 ? 0 : 0.45 / d; W.set(P.x + (W.x - P.x) * far, P.z + (W.y - P.z) * far); }   // (beyond 2 m it was put there, not swum)
}
// Each ray has its own bearing. Keep the vertical view finite and neutral.
export const FOREST_AIR = /* glsl */`
uniform vec2 uForestWay;
uniform vec3 uForestShade, uForestLight;
vec3 forestAir(vec3 ray) {
  float span2 = max(dot(ray.xz, ray.xz), 0.1225 * dot(ray, ray));
  float glow = 0.5 + 0.5 * dot(ray.xz, uForestWay) * inversesqrt(max(span2, 1e-6));
  return mix(uForestShade, uForestLight, glow * glow);
}
`;
// How moss lies on real ground: in clumps, thin over the dips between them, dry and gold on top. It is a photo scan of a mossy forest floor (jungle-textures.js, picture 4), read by the
// ground and by the pile of moss round the jelly alike, so that the one runs on into the other. Needs uDetail
export const LIES = /* glsl */`
uniform vec4 uLies;       // how much of it there is, repeats a metre, how high the dips reach, how strong its slopes are
vec2 lieAt(vec2 p, float broad, float drift) { return (p + (vec2(broad, drift) - 0.5) * 0.12) * uLies.y; }   // (pushed about, so the repeats don't line up)
float dipAt(float high) { return smoothstep(uLies.z + 0.09, uLies.z - 0.07, high); }
vec3 lieTint(float light) { return (0.2 + 1.6 * light) * mix(vec3(0.76, 0.88, 0.88), vec3(1.14, 1.12, 0.8), light); }
float lieHere(float up) { return uLies.x * smoothstep(0.68, 0.88, up); }      // (not down a bank: it would smear)
`;
export const SHARED = /* glsl */`${CALM}
${FOREST_AIR}
// The paint's alpha holds contact shade at the edges and a light face inside.
uniform vec3 uFlake;
vec3 underfoot(vec3 colour, float amount, vec3 at, float slope, vec2 grain) {
  // Eroded seams dip along a bank, breaking up in the existing grain.
  float bed = abs(fract(dot(at, vec3(0.5, 9.0, -0.7)) + grain.x * 1.4 + 0.18 * grain.y) - 0.5);
  colour *= 1.0 + slope * (0.21 * grain.y - 0.52 * (1.0 - smoothstep(0.02, 0.19, bed)));
  amount *= 1.0 - slope;

  float face = smoothstep(0.29, 0.62, amount);
  return mix(colour * (1.0 - 0.5 * min(amount, 0.32)), uFlake * (0.25 + amount * (0.52 + grain.y)), face * 0.73);
}
uniform vec3 uSurface;   // wet grain, bank contact, deposits
uniform float uT, uHazeK, uMistK, uJellyLight, uEmit, uBlight, uNight, uHush;   // uNight: how much of the sky's light reaches the floor; uHush: how much of the haze lies over what is near, too (the Paleshore's and the Morrowstrand's scenery: shore.js, coast.js)
uniform vec2 uJellySoft;     // the jelly's light: its size squared, so it never burns out right under it, and how far it reaches round onto the ground
uniform vec3 uJ, uJellyColor, uSky, uUnder, uMoon, uMoonDir, uPulse, uNectar, uCorrupt, uCorruptEdge, uHaze, uMist;
uniform vec2 uWake;      // where the jelly was a moment ago: it draws an opening through the mist behind it (wake)
uniform vec2 uWade;      // that opening: how wide (m), and how much of a wisp is left in the middle of it (0..1)
uniform vec2 uMistLit;   // the mist's own colour, and how much it takes of the light glowing beneath it
uniform sampler2D uWeave, uGlowMap, uNoise, uCast;   // uCast: the colour a region lends what grows in it, halved
${WIND}${RAIN}vec2 onMap(vec2 p) { return p * ${(1 / (2 * HALF)).toFixed(6)} + 0.5; }
// how much moonlight falls through the leaves overhead, drifting with the wind
float canopy(vec2 p) { return 0.12 + 1.5 * smoothstep(0.36, 0.72, texture2D(uNoise, p * 0.13 + vec2(sin(uT * 0.21), cos(uT * 0.17)) * 0.012).r); }
// mist lies in the hollows (the glow map's alpha). The jelly wades an opening in it with no outline of its own: longer behind it than
// ahead, thick wisps leaning in and thin air giving way far out, tattered by finer curls that keep moving
float mistAt(vec3 p, float above, float hollow) {
  float drift = texture2D(uNoise, (p.xz - uWindAt * 0.08) * 0.21).r * 0.6 + texture2D(uNoise, (p.xz - uWindAt * 0.05) * 0.6).a * 0.4;   // (it goes with the wind, the upper layer faster)
  vec2 q = p.xz - uJ.xz, tail = uWake - uJ.xz;
  float along = clamp(dot(q, tail) / (dot(tail, tail) + 1e-5), 0.0, 1.0), off = length(q - tail * along);
  if (off < 0.8) {
    vec2 curl = texture2D(uNoise, p.xz * 1.1 + uT * vec2(0.013, -0.009)).ra - 0.5;
    off += 0.16 * along + 0.9 * (drift - 0.5) + 0.35 * curl.x + 0.25 * curl.y * (1.0 - along * 0.5);
    drift *= mix(uWade.y, 1.0, smoothstep(-0.05, uWade.x, off) * smoothstep(0.02, 0.16, length(q)));   // (it thins the wisps rather than wiping them out, so what is left keeps their shapes)
  }
  float s = sighAt(p.xz);      // (a breath going by carries its own mist, over high ground too, and stands it up)
  return min(0.9, uMistK * (1.0 + 0.2 * wetAt(p.xz))) * max(hollow, 0.85 * s) * smoothstep(0.38, 0.68, drift + 0.14 * s) * exp(-above * (14.0 - 11.0 * s));   // (it thickens after rain)
}
// The broad sky between sharp highlights on wet soil, stone and wood.
vec3 wetSky(vec3 n, vec3 view, float polish) {
  float grazing = 1.0 - clamp(dot(n, view), 0.0, 1.0);
  return uSky * mix(uNight, 1.0, 0.25) * uSurface.x * polish * (0.105 + 0.82 * grazing * grazing);
}
vec3 mistLit(vec3 below) { return uMist * uMistLit.x + below * uMistLit.y; }
float hazeAt(float d, float hush) { float k = d * uHazeK; return 1.0 - exp(-k * k) * (1.0 - hush * smoothstep(0.15, 0.7, d)); }
float hazeAt(float d) { return hazeAt(d, uHush); }
`;
const OUT = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

const LIVING_VERTEX = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aOpen;     // the other pose
attribute vec2 aUv;       // across a leaf (-1..1), along it (0..1)
attribute vec3 aMat;      // how far it bends in the wind (0 the root), how much it takes the plant's colour (else uPale), light of its own
attribute vec4 aPart;     // where its petal is joined on (x, z), which leaf it is of (1 on, 0 none), which petal of that leaf (1 on, 0 none)
attribute vec4 aRoot;     // where it stands, how big
attribute vec4 aTurn;     // turned, leaning in x and z (an animal: its pose, its roll), and a number of its own 0..1
#ifdef WALKS
attribute mat4 aWalk;     // an animal that steps. A column a foot (which: aPart.w, 1 on): how far it is from where it rests (m, the land's axes). Their last numbers: its body's nose up, its left side up, its head turned, its neck stretched (m)
#endif
uniform vec4 uOpen;       // how open at rest, and by glow, nectar and (shut) fear
uniform vec3 uTintA, uTintB, uPale;
uniform sampler2D uLand, uPaint;   // the ground's height, and its baked shade (g)
uniform vec4 uSway;       // beside the jelly: how far it bows, how much leaf by leaf, how far its leaves swing aside, how far it is pressed down
uniform vec2 uRing;       // once let go: how fast it swings, and how far
uniform float uBend, uTall, uPosed, uPetals, uNod;
uniform vec2 uFar;        // how far off the first of its kind are gone, and the last (each at a distance of its own, by its number)
#ifdef SCANNED
  #define LEAF 1.0          // (how many times a leaf's picture is laid along it: the scan is all of one, the drawn one three of its veins)
#else
  #define LEAF 7.0 / 3.0
#endif
uniform vec2 uSkin;       // which skin its coloured parts have, and its pale ones (SKINS)
centroid varying vec2 vUv2;
centroid varying vec3 vTint, vBelow, vN, vV, vJ;
centroid varying vec3 vSkin;       // where on its skin, and which
centroid varying vec4 vLit;        // how much sky and moon reach it, and where in the noise its blemishes are
centroid varying vec4 vLife;       // glow, light of its own, along the plant, its own number
centroid varying vec3 vAir;        // haze, mist, and the dew it still holds
centroid varying float vWet;       // how wet the rain has left it
float dice(float a, float b) { return fract(sin(a * 91.7 + b * 37.3) * 4375.5); }
void turnBy(float a, inout vec2 p) { float s = sin(a), c = cos(a); p = mat2(c, s, -s, c) * p; }
void main() {
  vec4 w = texture2D(uWeave, onMap(aRoot.xz));
  float seed = aTurn.w, k = uPosed > 0.5 ? aTurn.y : clamp(uOpen.x + uOpen.y * w.r + uOpen.z * w.g - uOpen.w * w.b, 0.0, 1.0);
  float size = aRoot.w;
  if (uPosed < 0.5) { float gone = mix(uFar.y, uFar.x, seed); size *= smoothstep(gone, gone * 0.82, distance(aRoot.xyz, cameraPosition)); }   // far off it is still sprouting, so none ever just appears
  vec3 p = mix(position, aOpen, k), n = normal;
  // no two plants alike: some leaves never grew, and each that did is longer or shorter and turned its own way; so is each petal on it
  float leaf = aPart.z, own = dice(seed, leaf);
  if (uPosed < 0.5 && leaf > 0.5) {
    if (aPart.w > 0.5) {
      float each = dice(seed + leaf * 0.17, aPart.w + 7.0), many = own < 0.14 ? 2.0 : own < 0.7 ? 3.0 : 4.0, a = (each - 0.5) * 0.45;
      if (uPetals > 0.5) a += (aPart.w - 1.0) * 6.2832 / many;
      vec2 q = p.xz - aPart.xy;
      turnBy(a, q); turnBy(a, n.xz);
      p.xz = aPart.xy + q * (uPetals > 0.5 ? step(aPart.w, many + 0.5) * (0.72 + 0.42 * each) * (many > 3.5 ? 0.9 : 1.0) : step(0.12, each) * (0.6 + 0.65 * each));
    }
    float bigger = dice(seed + 0.31, leaf), a = (dice(seed + 0.67, leaf) - 0.5) * 0.7;
    p *= leaf > 1.5 && dice(seed + 0.11, leaf) < 0.2 ? 0.0 : 0.72 + 0.5 * bigger;
    turnBy(a, p.xz); turnBy(a, n.xz);
  }
  p *= size;
  if (uPosed < 0.5) p.xz *= 1.0 + 0.22 * sin(vec2(seed * 41.0, seed * 67.0 + 1.0));   // (no two spread quite alike)
  float s = sin(aTurn.x), c = cos(aTurn.x);
  if (uPosed > 0.5) { float r = floor(aTurn.z / 6.2831853 + 0.5) * 0.02; mat2 nose = mat2(cos(r), -sin(r), sin(r), cos(r)); p.yz = nose * p.yz; n.yz = nose * n.yz; }   // (whole turns of its roll say how far its nose is up, in fiftieths)
  if (uPosed > 0.5) { float r = aTurn.z; p.xy = mat2(cos(r), sin(r), -sin(r), cos(r)) * p.xy; }
  #ifdef WALKS
    // the body rides on its feet and the head on the body; a leg goes from the one (aMat.x 0) to the other (1), so a foot stays where it was put
    float leg = aPart.w > 0.5 && aPart.w < 4.5 ? aMat.x : 0.0;
    if (aPart.w > 4.5) { p.z -= 0.016 * size; turnBy(-aWalk[2].w, p.xz); turnBy(-aWalk[2].w, n.xz); p.z += 0.016 * size + aWalk[3].w; }
    float rise = aWalk[0].w * (1.0 - leg), tip = aWalk[1].w * (1.0 - leg);
    turnBy(-rise, p.yz); turnBy(-rise, n.yz); turnBy(tip, p.xy); turnBy(tip, n.xy);
  #endif
  p.xz = mat2(c, -s, s, c) * p.xz; n.xz = mat2(c, -s, s, c) * n.xz;
  #ifdef WALKS
    if (leg > 0.0) p += aWalk[int(aPart.w - 0.5)].xyz * leg;
  #endif
  float up = p.y;
  if (uPosed < 0.5) {
    // the wind's gusts roll over the jungle (jungle-wind.js), bowing it downwind, the big plants less; in a gust it swings
    // at its own kind's pace (uRing), and each leaf shivers on its own, harder in a gust
    float b = aMat.x * aMat.x * uBend * mix(1.25, 0.75, smoothstep(0.35, 1.2, aRoot.w)), falls = rainAt(aRoot.xz), gust = wind(aRoot.xz) * (1.0 - 0.5 * falls), pace = 1.1 + 0.16 * uRing.x, swing = sin(uT * uRing.x * 0.45 + seed * 40.0);
    p.xz += b * (uWind.xy * (0.003 * uWind.z + 0.022 * gust + 0.005 * gust * swing) + (1.0 + 1.5 * gust) * 0.006 * vec2(sin(uT * pace + aRoot.x * 9.0 + position.x * 20.0), cos(uT * pace * 0.8 + aRoot.z * 8.0)));
    p.xz += b * sighAt(aRoot.xz) * normalize(aRoot.xz + 1e-4) * (0.045 + 0.012 * sin(uT * 6.0 + seed * 40.0));   // (a breath going by bows it outward)
    p.y -= b * uNod * falls * pow(max(0.0, sin(uT * (1.0 + 0.6 * own) + own * 40.0 + seed * 90.0)), 3.0);   // (under rain the gusts are softer, and now and then a leaf nods slowly under the water it holds)
    // it answers the jelly beside it, where the jelly has just been, and a bug that has scared it, in the way of its own kind (uSway, uRing).
    // No two of a kind do it quite alike: the bigger the stiffer, each to its own side, some sooner than others
    vec3 mid = aRoot.xyz + vec3(0.0, uTall * aRoot.w * 0.6, 0.0), eye = cameraPosition - uJ;
    // Part alongside the path, not radially around the jelly's current position.
    // Retain the bend in the wake, so a stalk does not flip as the jelly crosses it.
    vec2 offset = aRoot.xz - uJ.xz, trail = uWake - uJ.xz;
    float run2 = dot(trail, trail), alongTrail = clamp(dot(offset, trail) / (run2 + 0.0004), 0.0, 1.0);
    vec2 side = offset - trail * alongTrail;
    float brushed = (1.0 - smoothstep(0.025, 0.14, length(side))) * smoothstep(0.001, 0.025, run2)
                  * (1.0 - smoothstep(0.07, 0.24, abs(aRoot.y - uJ.y)));
    vec2 away = mix(offset, side - trail * 0.12, brushed);
    away /= sqrt(dot(away, away) + 0.0003);
    float mood = dice(seed, 21.0), each = dice(seed + 0.43, leaf), far_ = distance(aRoot.xz, uJ.xz), stiff = (0.65 + 0.7 * mood) * mix(1.25, 0.75, smoothstep(0.35, 1.2, aRoot.w));
    float beside = smoothstep(uTall * 1.1 + 0.05 + 0.06 * mood, 0.04, far_) * smoothstep(0.25, 0.08, abs(aRoot.y - uJ.y));
    float touch = clamp(max(max(beside, brushed * (1.0 - 0.55 * alongTrail)), max(w.a * 0.55, w.b * 0.6)), 0.0, 1.0);
    // the leaves on the jelly's side give way first
    vec2 out2 = p.xz / (length(p.xz) + 0.004);
    float faces = max(0.0, -dot(out2, away)), own_ = mix(1.0, (0.25 + 1.1 * faces) * (0.6 + 0.8 * each), uSway.y);
    turnBy((mood - 0.5) * 1.3, away);
    float a2 = uSway.z * touch * faces * (each < 0.5 ? -0.5 - each : each);                                   // (some swing aside round the stem)
    turnBy(a2, p.xz); turnBy(a2, n.xz);
    float give = min(1.15, touch * uSway.x * own_ * stiff), ring = w.a * (1.0 - max(beside, brushed)) * uRing.y * stiff, turnT = uT * uRing.x * (0.8 + 0.4 * mood) + seed * 40.0 + leaf * 1.7;   // ring: still swinging after the jelly has gone by
    // The flexible tips lag the stem. Tilt their normals with the bend, so the
    // moon catches the returning leaf instead of shining on a stationary normal.
    float tip = clamp(aMat.x, 0.0, 1.0);
    vec2 bow = away * (give + ring * sin(turnT - tip)) + vec2(-away.y, away.x) * ring * 0.6 * cos(turnT * 0.83);
    bow += b * uWind.xy * gust * (0.08 + 0.08 * swing + 0.05 * sin(uT * pace - tip * 1.7 + seed * 16.0 + leaf * 0.7));   // (from upright to downwind, hardly ever against it, and none of it in still air or under water)
    p.xz += abs(up) * bow;
    vec2 tilt = bow * tip * 0.65;
    n += vec3(tilt.x * n.y, -dot(n.xz, tilt), tilt.y);
    p.y *= 1.0 - min(0.85, 0.7 * give + uSway.w * (touch + 0.8 * ring * sin(turnT * 1.3)));
    // and whatever it is, it lies down out of the jelly's sight
    float along = clamp(dot(mid - uJ, eye) / dot(eye, eye), 0.0, 1.0);
    float hides = smoothstep(0.05, 0.12, uTall * aRoot.w) * smoothstep(uTall * aRoot.w * 1.1 + 0.12, 0.05, distance(mid, uJ + vec3(0.0, 0.04, 0.0) + eye * along)) * smoothstep(0.05, 0.22, along) * (0.8 + 0.2 * each);   // (only what stands between it and the eye: not everything beside it)
    p.xz += away * abs(up) * hides * 0.95 * (1.0 - min(1.0, give));
    p.y *= 1.0 - 0.8 * hides;
    // and it leans: the ground cover with the slope it lies on
    vec3 lean = normalize(vec3(aTurn.y, 1.0, aTurn.z)), axis = vec3(lean.z, 0.0, -lean.x);
    p += cross(axis, p) + cross(axis, cross(axis, p)) / (1.0 + lean.y); n += cross(axis, n) + cross(axis, cross(axis, n)) / (1.0 + lean.y);
  }
  vec3 at = aRoot.xyz + p;
  if (uPosed < 0.5) {
    #ifdef STANDS
      // where the ground rises in a leaf's way, however it sways, the leaf lies up against it: it goes out as far as there is room, and the rest of its length turns up
      float room = 1.0, last = 0.01;
      for (int i = 1; i <= 4; i++) {
        float t = float(i) * 0.25, over = at.y + 0.006 - texture2D(uLand, onMap(aRoot.xz + p.xz * t)).r;
        if (over < 0.0 && room > 0.99) room = t - 0.25 * over / (over - last);
        last = max(over, 1e-4);
      }
      at.xz = aRoot.xz + p.xz * room; at.y += (1.0 - room) * length(p.xz) * 0.9;
    #endif
    // and none of it but its foot sinks into the ground
    at.y += clamp(texture2D(uLand, onMap(at.xz)).r + min(0.003, up * 0.3) - at.y, 0.0, clamp(up * 3.0, 0.0, 0.03));
  }
  n = normalize(n);
  // light: the canopy's sky, the moon, the jelly (each pixel turns to them itself), and what glows on the ground below
  vec4 ground = texture2D(uGlowMap, onMap(aRoot.xz));
  // deep in a plant, low and near its middle, it is dark
  float high = clamp(abs(up) / (uTall * aRoot.w + 1e-4), 0.0, 1.0), out_ = clamp(length(position.xz) / (uTall * 0.8), 0.0, 1.0);
  float shade = uPosed > 0.5 ? min(1.0, 0.7 + high) : mix(0.13, 1.0, clamp(high * 0.75 + out_ * 0.4, 0.0, 1.0)), char = 1.0 - 0.45 * w.b;
  vJ = uJ + vec3(0.0, 0.07, 0.0) - at;
  // a bug's corruption: it chars the plants it passes and lights them from below
  vBelow = (ground.rgb * 1.6 + uPulse * w.r * 1.7 + uNectar * w.g * 0.35) * exp(-max(0.0, up) * 7.0) * uEmit * char + uCorrupt * uBlight * w.b * w.b * 1.1 * exp(-max(0.0, up) * 16.0) * (uPosed > 0.5 ? 0.0 : 1.0);
  float inShade = smoothstep(0.22, 0.78, texture2D(uPaint, onMap(aRoot.xz)).g);   // (above a lone plant's own foot dab, so only cliff/dune/prop shade darkens it)
  vLit = vec4(shade * char * (1.0 - 0.42 * inShade), canopy(at.xz) * shade * char * (1.0 - 0.9 * inShade), (position.xz + position.y * vec2(0.37, 0.61)) * 0.3 / uTall + seed * 3.0);
  vSkin.z = aMat.y > 0.5 ? uSkin.x : uSkin.y;
  // (a cap or a cushion is wrapped from above, let out where its sides fall away; their normals point inward as they are wound)
  vSkin.xy = vSkin.z > 1.5 ? (position.xz - normalize(normal.xz + 1e-5) * (vSkin.z > 2.5 ? 0.006 * (1.0 - aUv.y) : 0.014 * aUv.y * aUv.y)) * (vSkin.z > 2.5 ? 75.0 : 26.0) + seed : aUv * vec2(1.0, vSkin.z > 0.5 ? 2.0 : LEAF);
  if (vSkin.z > 3.5) vSkin.xy = vSkin.z > 6.5 ? (position.xz + normal.xz * 0.012 * (1.0 - abs(normal.y))) * 26.0 + seed : aUv;   // (a scan: laid on as its part says, or on a cap from above)
  vTint = mix(uPale, mix(uTintA, uTintB, fract(seed * 3.7)), aMat.y) * (0.78 + 0.44 * fract(seed * 7.3));
  if (uPosed < 0.5) vTint *= 0.86 + 0.28 * own;
  if (uPosed < 0.5) vTint *= texture2D(uCast, onMap(aRoot.xz)).rgb * 2.0;
  if (uPosed < 0.5) vTint = mix(vTint, vec3(dot(vTint, vec3(0.33))) * vec3(0.7, 0.5, 0.5), 0.8 * w.b);
  vWet = uPosed > 0.5 ? 0.0 : wetAt(aRoot.xz); vTint *= 1.0 - 0.22 * vWet;
  vUv2 = aUv; vN = n; vV = cameraPosition - at;
  vLife = vec4(uPosed > 0.5 ? 0.15 : w.r * (1.0 - w.b), aMat.z * (uPosed > 0.5 ? 1.0 : (0.35 + 0.9 * w.r + 0.7 * w.g) * (1.0 - 0.8 * w.b)), aMat.x, seed);
  #ifdef WALKS
    if (aPart.w > 0.5 && vSkin.z > 1.5) { vLife.z = 0.0; if (aPart.w < 4.5) vTint *= 1.0 - 0.6 * abs(aUv.y * 1.7 - 0.85); }   // (a leg has no glow, and is darkest under the shell and where it meets the ground)
  #endif
  vec4 mvPosition = viewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  vAir = vec3(hazeAt(-mvPosition.z), mistAt(at, max(0.0, up), ground.a), 1.0 - smoothstep(0.05, 0.35, w.a));   // (brushed by the jelly, it has shaken its dew off)
}`;

// (centroid: where edges are smoothed, a thin stem's varyings would otherwise be read a little outside its triangles, and
// a stray pixel there comes out hundreds of times too bright: with bloom, a light that flickers in the leaves)
const LIVING_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${CALM}uniform sampler2D uNoise;
uniform sampler2DArray uSkins;
#ifdef FOREST
${FOREST_AIR}
#endif
uniform vec3 uGlow, uHaze, uMist, uMoonDir, uMoon, uSky, uUnder, uJellyColor;
uniform vec2 uVeins, uMistLit;      // how strong its veins are, and its lit edge; the mist (SHARED)
uniform float uPairs, uSheen, uEmit, uPosed, uJellyLight, uRelief, uThrough, uAge, uWax, uNight;
uniform vec2 uJellySoft;
uniform vec4 uMark;       // pale spots, a pale stripe down its middle (below 0: pale edges), how much dew it holds, and how many beads' squares to one of the noise
uniform float uTorn, uDew;
centroid varying vec2 vUv2;
centroid varying vec3 vTint, vBelow, vN, vV, vJ;
centroid varying vec3 vSkin;
centroid varying vec4 vLit;
centroid varying vec4 vLife;
centroid varying vec3 vAir;
centroid varying float vWet;
#ifdef CUT
// The outline of a leaf, cut out of a plain sheet by the pixel, so it is round however near it is (and costs no triangles).
// How far inside its edge a place is, over how much one pixel spans; and uv becomes the place on the one leaflet
float cut(inout vec2 uv) {
  float x = abs(uv.x), u = uv.y, own = fract(vLife.w * 13.7), other = fract(vLife.w * 29.3);   // (each plant's leaves have a shape of their own)
  #if CUT == 1        // a fern's frond: leaflets either side of a rib, swept forward, their edges finely toothed
    float many = uPairs * (0.78 + 0.4 * own), s = u * many - x * 1.4 + 0.4 * step(0.0, uv.x), f = fract(s) - 0.5, w = (0.38 + 0.08 * other) * (1.0 - x * x * x) * (0.94 + 0.06 * sin(x * 70.0)), span = fwidth(u) * many + fwidth(x) * 1.4;
    float d = max(w - abs(f), (0.045 * (1.2 - u) - x) * 6.0), a = mix(clamp(d / max(span, 1e-4) + 0.5, 0.0, 1.0), 1.0, smoothstep(0.7, 1.6, span));   // (too far off to tell them apart: a whole sheet)
    uv = vec2(f * 2.1, x);
    return a;
  #elif CUT == 2      // a lobe of clover: a heart, narrow at the stalk
    float w = u < 0.62 ? pow(u / 0.62, 0.7) : sqrt(max(0.0, 1.0 - (u - 0.62) * (u - 0.62) / 0.1444)), d = min((0.76 + 0.24 * own) * w - x, 1.8 * (1.0 - u - (0.02 + 0.2 * other) * max(0.0, 1.0 - x / 0.4)));
    return clamp(d / max(fwidth(x) + fwidth(u), 1e-4) + 0.5, 0.0, 1.0);
  #elif CUT == 3      // ivy: five blunt lobes round where the stalk joins it
    vec2 q = vec2(uv.x * 0.56, u - 0.24); float way = abs(atan(q.x, q.y + 1e-5)), d = (0.5 + (0.06 + 0.12 * other) * cos(way * (4.6 + 1.6 * own))) * (1.2 - 0.17 * way) - length(q) * 1.02;
    return clamp(d / max(fwidth(q.x) + fwidth(q.y), 1e-4) + 0.5, 0.0, 1.0);
  #elif CUT == 5      // a star: uPairs rays round a whole middle, each run out to a soft point (a head of bog moss, a puff of cotton)
    if (vSkin.z > 0.5 && vSkin.z < 1.5) return 1.0;   // (its stalks are whole)
    vec2 q = vec2(uv.x, u * 2.0 - 1.0); float l = length(q), s = abs(fract(atan(q.y, q.x + 1e-5) * uPairs * 0.15915494) - 0.5), one = 6.2831853 / uPairs, span = fwidth(q.x) + fwidth(q.y), long_ = 1.0 - 0.3 * fract(sin(floor(atan(q.y, q.x + 1e-5) * uPairs * 0.15915494) * 12.9898) * 437.5);
    float a = mix(clamp((one * (uPairs > 16.0 ? 0.42 : 0.9) * (long_ - l) - s * one * l) / max(span, 1e-4) + 0.5, 0.0, 1.0), clamp((0.72 - l) / max(span, 1e-4) + 0.5, 0.0, 1.0), smoothstep(0.35, 0.8, span / one));   // (too far off to tell the rays apart: a round patch)
    uv = vec2(s * 1.6, l);
    return a;
  #elif CUT == 6      // a hand of uPairs fingers round where the stalk joins; with ten or more, a round leaf scalloped all the way about
    if (vSkin.z > 0.5) return 1.0;                    // (its stalks are whole)
    vec2 q = vec2(uv.x, u * 2.0 - 1.0); float l = length(q), way = atan(q.x, q.y), span = fwidth(q.x) + fwidth(q.y);
    if (uPairs > 9.5) { float s = way * uPairs * 0.15915494; uv = vec2((fract(s) - 0.5) * 2.0, l); return clamp((0.94 + 0.05 * cos(s * 6.2831853 + 3.1416) - 0.1 * other * step(2.7, abs(way)) - l) / max(span, 1e-4) + 0.5, 0.0, 1.0); }
    float many = uPairs + floor(own * 2.99) - 1.0, gap = 4.5 / (many - 1.0), i = clamp(floor(way / gap + many * 0.5), 0.0, many - 1.0), off = way - (i - (many - 1.0) * 0.5) * gap, side = i / (many - 1.0) * 2.0 - 1.0;
    float t = l / (0.97 - (0.24 + 0.2 * other) * side * side), w = (0.045 + 0.34 * (0.7 + 0.5 * own) * t) * sqrt(max(0.0, 1.0 - t * t * t)), a = l * sin(off);
    uv = vec2(a / max(w, 1e-3), t);
    return mix(clamp((w - abs(a)) / max(span, 1e-4) + 0.5, 0.0, 1.0), clamp((0.8 - l) / max(span, 1e-4) + 0.5, 0.0, 1.0), smoothstep(0.12, 0.3, span));   // (too far off to tell them apart: a round leaf)
  #elif CUT == 7      // a leaf whose outline is its sheet's: only torn (below)
    return 1.0;
  #else               // a cushion of moss: its skirt runs out in sprigs
    if (vSkin.z < 2.5) return 1.0;
    float d = vLife.z * 2.5 - 0.62 * texture2D(uNoise, vSkin.xy * 0.21).b;
    return clamp(d / max(fwidth(d), 1e-4) + 0.5, 0.0, 1.0);
  #endif
}
#endif
void main() {
  #include <logdepthbuf_fragment>
  vec2 uv = vUv2, on = vSkin.xy; float solid = 1.0;
  vec4 mark = texture2D(uNoise, vLit.zw); float bitten = 0.0;
  #ifdef CUT
    solid = cut(uv);
    #if CUT == 1
      on = uv;
    #elif CUT == 6
      if (uPairs < 9.5) on = uv;
    #endif
    #if CUT != 4 && CUT != 5
      // something has been at it: a few leaves have holes and torn edges, browned round them
      float gnaw = mark.g * 0.62 + mark.b * 0.2 + 0.3 * smoothstep(0.5, 0.75, mark.r) + 0.08 * abs(uv.x) - 0.93 + 0.12 * (1.0 - uTorn);
      if (vSkin.z < 0.5 && uTorn > 0.0) { solid = min(solid, clamp(0.5 - gnaw / max(fwidth(gnaw), 1e-4), 0.0, 1.0)); bitten = smoothstep(-0.07, 0.0, gnaw); }
    #endif
  #endif
  float wrapped = step(1.5, vSkin.z), leafy = (1.0 - wrapped) * (1.0 - uPosed), across = abs(uv.x), hand = 1.0 - 2.0 * mod(floor(on.x), 2.0);   // hand: which way round the picture is
  vec4 skin = texture(uSkins, vec3(on, floor(vSkin.z + 0.5)));
  float far = length(vV), near = 1.0 - smoothstep(0.45, 0.9, far), scan = step(3.5, vSkin.z), rib = smoothstep(0.1, 0.0, across) * (1.0 - scan), vein = max(rib, skin.a * (1.0 - across * 0.6) * 0.7) * uVeins.x;
  vec3 eye = vV / far, n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  #ifdef CUT
    if (CUT == 5) n = normalize(vN);   // (a puff is lit the same from every side)
  #endif
  // which way its skin runs, from how it lies on the screen
  vec3 px = dFdx(vV), py = dFdy(vV); vec2 sx = dFdx(on), sy = dFdy(on);
  float bead = 0.0;
  if (solid < 0.4) discard;   // (only now: what a pixel compares with its neighbours is worked out above)
  if (near > 0.0) {
    float det = sx.x * sy.y - sx.y * sy.x, s = det < 0.0 ? 1.0 : -1.0;
    vec3 T = (px * sy.y - py * sx.y) * s, B = (py * sx.x - px * sy.x) * s;
    T *= inversesqrt(dot(T, T) + 1e-20); B *= inversesqrt(dot(B, B) + 1e-20);
    vec2 tilt = (skin.rg - 0.498) * uRelief * 2.0; tilt.x *= hand;
    tilt.x += (1.0 - wrapped) * hand * (0.7 * smoothstep(0.3, 0.05, across) - 0.55 * across);   // each half of it swells between the midrib and the edge
    n = normalize(n - (T * tilt.x + B * tilt.y) * near);
    // dew: beads standing on the leaf, each its own size, that a touch shakes off
    vec2 c = vLit.zw * uMark.w, cx = dFdx(c), cy = dFdy(c), f = fract(c) - 0.5; vec3 h = fract(sin(dot(floor(c), vec2(127.1, 311.7)) + vec3(0.0, 2.1, 4.7)) * 4375.85);
    float wide = (0.07 + 0.2 * h.z * h.z * h.z) * near * vAir.z * step(h.x, uMark.z * uDew * (0.4 + 0.9 * vLife.w)); vec2 b = (f - (h.yx - 0.5) * 0.6) / max(wide, 1e-3); float q = dot(b, b);
    if (q < 1.0 && vSkin.z < 0.5) {
      float d = cx.x * cy.y - cx.y * cy.x, sg = d < 0.0 ? 1.0 : -1.0; vec3 U = (px * cy.y - py * cx.y) * sg, W = (py * cx.x - px * cy.x) * sg;
      bead = smoothstep(1.0, 0.6, q) * smoothstep(0.42, 0.2, length(cx) + length(cy));   // (gone before a bead is a speck of a few pixels)
      n = normalize(n + (U * inversesqrt(dot(U, U) + 1e-20) * b.x + W * inversesqrt(dot(W, W) + 1e-20) * b.y) * 1.1 * bead);
    }
  }
  vec3 tint = vTint;
  // age: some leaves yellow, from the edges and tips in, with a few brown flecks
  float rim = max(smoothstep(0.55, 1.0, across), smoothstep(0.7, 1.0, uv.y)), old = uAge * leafy * smoothstep(0.5, 0.8, mark.r * 0.75 + 0.3 * rim * mark.g + 0.12 * (1.0 - vLife.z));
  tint = mix(tint, dot(tint, vec3(0.4)) * vec3(1.75, 1.3, 0.5), 0.75 * old);
  tint = mix(tint, vec3(0.13, 0.085, 0.045), uAge * leafy * max((1.0 - step(0.5, vSkin.z)) * smoothstep(0.66, 0.76, mark.b) * smoothstep(0.45, 0.62, mark.r), smoothstep(0.75, 1.0, rim * (0.45 + mark.g * 0.9)) * 0.8) * 0.75);
  // what is its kind's own: pale spots, a pale stripe or pale edges; and where it was bitten it is brown
  vec2 dot_ = vec2(across * 2.6, uv.y * 11.0 - across * 2.0); vec3 fleck = fract(sin(dot(floor(dot_), vec2(127.1, 311.7)) + floor(vLife.w * 97.0) + vec3(0.0, 2.1, 4.7)) * 4375.85); float freckle = 0.12 + 0.3 * fleck.z;
  float pale_ = leafy * max(uMark.x * smoothstep(freckle, freckle * 0.6, length(fract(dot_) - 0.5 - (fleck.xy - 0.5) * 0.4) + 0.12 * (mark.b - 0.5)) * step(0.3, fleck.y), uMark.y > 0.0 ? uMark.y * smoothstep(0.55, 0.3, across + 0.25 * skin.b) : -uMark.y * smoothstep(0.55, 0.8, across + 0.25 * mark.g));
  tint = mix(tint, tint * 0.6 + dot(tint, vec3(0.8)) * vec3(0.9, 1.0, 0.8), pale_);
  tint = mix(tint, vec3(0.16, 0.1, 0.05), 0.8 * bitten);
  #ifdef SCANNED
    tint *= mix(vec3(1.0), mix(vec3(0.72, 0.92, 1.0), vec3(1.3, 1.12, 0.78), skin.b), leafy * (1.0 - step(0.5, vSkin.z)));   // (a leaf is deeper between its veins, and yellower along them)
  #endif
  vec3 col = tint * mix(1.0, 0.25 + 1.5 * skin.b, 0.5 + 0.5 * near) * (0.75 + 0.5 * mark.g);
  // its light, on the face seen and, through a leaf, from behind
  float d2 = dot(vJ, vJ), m = dot(n, uMoonDir), jn = dot(n, vJ) * inversesqrt(d2 + 1e-6), thin = leafy * uThrough;
  vec3 jelly = uJellyColor * uJellyLight / (d2 + uJellySoft.x), moon = uMoon * vLit.y;
  vec3 lit = mix(uUnder, uSky, n.y * 0.5 + 0.5) * vLit.x * uNight + moon * max(0.0, (m + 0.3) / 1.3) + jelly * (0.3 + 0.7 * max(0.0, jn)) + vBelow;
  vec3 behind = (uSky * vLit.x * 0.45 * uNight * max(0.0, -n.y) + moon * max(0.0, (0.2 - m) / 1.2) + jelly * 0.8 * max(0.0, -jn)) * thin;
  vec3 pure = 0.62 + 0.38 * tint / (max(tint.r, max(tint.g, tint.b)) + 1e-3);
  col = col * lit + col * pure * behind * 1.5 * (1.0 - 0.5 * vein);
  // damp wax catches the moon and the jelly
  float gloss = uSheen * uWax * (0.5 + skin.b) * (1.0 - 0.6 * old);
  #ifdef WALKS
    gloss *= 1.0 - 0.85 * wrapped;   // (dry, wrinkled hide)
  #endif
  gloss = mix(gloss, max(gloss, 0.5) * 2.2, vWet);
  gloss = mix(gloss, 3.5, bead); col = mix(col, col * 1.35 + 0.04 * lit, bead);
  float shine = max(0.0, dot(n, normalize(eye + uMoonDir))), shineJ = max(0.0, dot(n, normalize(eye + vJ * inversesqrt(d2 + 1e-6))));
  shine *= shine; shine *= shine; shine *= shine; shine *= shine; shine *= shine; shineJ *= shineJ; shineJ *= shineJ; shineJ *= shineJ; shineJ *= shineJ; shineJ *= shineJ;
  col += (moon * shine * 0.16 + jelly * shineJ * 0.12) * gloss;
  // a soft bloom of fine hairs where a cap or a cushion turns away
  float turned = 1.0 - max(0.0, dot(n, eye)); turned *= turned;
  col += vTint * lit * wrapped * turned * turned * 0.6;
  float edge = smoothstep(0.7, 1.0, across) * max(0.0, uVeins.y), cage = 1.0 - max(0.0, -uVeins.y) * smoothstep(0.45, 0.8, across);   // (below 0: dark ribs round a light)
  // some stand brighter than others, lit from the heart out and at the tips
  float alive = 0.25 + 1.5 * vLife.w * vLife.w, heart = exp(-vUv2.y * 4.5) * 0.35 + smoothstep(0.75, 1.0, vUv2.y) * 0.12;
  col += uGlow * uEmit * ((vein * 0.42 + edge * 0.6 + heart * uVeins.x) * vLife.z * alive + vLife.x * (vein * 2.2 + edge * 1.9 + 0.16 * vLife.z) + vLife.y * cage * mix(1.0, 0.25 + 2.8 * skin.b * skin.b, scan));   // (its own light comes out through a scanned skin's cracks)
  col = mix(col, uMist * uMistLit.x + vBelow * 1.4 * uMistLit.y, vAir.y);
  #ifndef FOREST
    gl_FragColor = vec4(mix(col, uHaze, vAir.x), solid);
  #else
    gl_FragColor = vec4(mix(col, forestAir(-vV), vAir.x), solid);
  #endif
  ${OUT}
}`;

// --jungle-leaf-rich: how far each plant's own colour stands from grey (1 = as jungle-plants.js has it), and how warm it leans
function richer(v) {
  const [rich, warm] = LOOK.nums('jungle-leaf-rich', [1, 1]), { r, g, b } = v.value, l = 0.21 * r + 0.72 * g + 0.07 * b, out = (x) => Math.max(0, l + (x - l) * rich);
  v.value.setRGB(out(r) * warm, out(g), out(b) / warm);
  return v;
}

// One kind of plant or animal. skin: that of its coloured parts, and of its pale ones (SKINS); scan: the photo-scanned ones it wears instead where the scans are loaded, and scanTint their colours; open: [at rest, by glow, by nectar, shut by fear]; tall: its height (m)
export function livingMaterial(shared, { tint, pale = '#b9ab9a', glow = '#7fd8c4', open = [0, 0, 0, 0], veins = [0.8, 0], bend = 1, tall = 0.1, sheen = 0.5, skin = ['leaf', 'blade'], scan, scanTint = tint, cut, pairs = 1, petals = 0, stands, hang = 0, spots = 0, stripe = 0, dew = 0.2, sway = [0.9, 0.3, 0, 0.1], ring = [6, 0.3], posed = false, walks = false }) {
  const c = (hex) => ({ value: new THREE.Color(hex).convertSRGBToLinear() }), leaf = (hex) => { const v = c(hex); return posed ? v : richer(v); };
  if (scan && loadScans.has('land')) { skin = scan; tint = scanTint; }
  return new THREE.ShaderMaterial({
    name: posed ? 'jungle animal' : 'jungle plant', vertexShader: LIVING_VERTEX, fragmentShader: LIVING_FRAGMENT, side: THREE.DoubleSide,
    ...(cut && SOFT_EDGE), defines: { ...(loadScans.has('jungle') && { SCANNED: 1 }), ...(shared.uForestWay && { FOREST: 1 }), ...(cut && { CUT: CUTS[cut] }), ...((stands ?? tall >= 0.06) && !hang && !posed && { STANDS: 1 }), ...(walks && { WALKS: 1 }) },
    uniforms: { ...shared, uHaze: shared.uViewHaze || shared.uHaze, uTintA: leaf(tint[0]), uTintB: leaf(tint[1]), uPale: c(pale), uGlow: c(glow), uOpen: { value: new THREE.Vector4(...open) }, uVeins: { value: new THREE.Vector2(...veins) }, uBend: { value: bend }, uTall: { value: tall }, uFar: { value: new THREE.Vector2(1, 1) }, uSheen: { value: sheen }, uSkin: { value: new THREE.Vector2(...skin.map((k) => SKINS[k])) }, uPosed: { value: posed ? 1 : 0 }, uPairs: { value: pairs }, uPetals: { value: petals }, uMark: { value: new THREE.Vector4(spots, stripe, posed ? 0 : dew, Math.round(tall / 0.3 / 0.0065)) }, uSway: { value: new THREE.Vector4(...sway) }, uRing: { value: new THREE.Vector2(...ring) } },
  });
}

const LAND_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aBark;     // 0 the ground and its stones, 1 a Heartroot's bark; and where on the bark: along the root, round it (m)
varying vec3 vAt, vN;
varying float vBark;
varying vec2 vGrain;
void main() {
  vAt = position; vN = normal; vBark = aBark.x; vGrain = aBark.yz;
  vec4 mvPosition = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const LAND_FRAGMENT = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
#define HAS_ULAND
uniform highp sampler2D uLand;
uniform sampler2D uBank;      // the river (jungle-bank.js): how far to its water, how far its bank is cut away, how high it stands, whether it is near
uniform sampler2D uPaint;     // r: the Weave's threads, g: shade under plants, b: bare soil
uniform vec3 uMossA, uMossB, uSoilA, uSoilB, uBarkA, uBarkB;
uniform float uFootShade; // how much of every light, the jelly's too, is gone at the foot of what grows here
varying vec3 vAt, vN;
varying float vBark;
varying vec2 vGrain;
uniform highp sampler2DArray uDetail;     // jungle-textures.js: slope, how light, how high; moss, soil, rock, bark, how moss lies
uniform float uSink;      // how deep it looks (m)
uniform vec4 uClose;      // the detail: how big its pictures are (repeats a metre), how strong its tone and its slopes, and how far off it is gone (m)
float rough(vec2 p) { vec4 a = texture2D(uNoise, p * 1.7), b = texture2D(uNoise, p * 7.1); return a.g * 0.45 + b.g * 0.35 + b.b * 0.2; }
${LIES}
vec3 stepX, stepY;        // how vAt changes from this pixel to the next (read in a branch, a picture can't tell for itself how small it is drawn)
vec4 read(float layer, vec2 p, vec2 x, vec2 y) { vec4 t = textureGrad(uDetail, vec3(p, layer), x, y); t.xy = t.xy * 2.0 - 1.0; return t; }
// a picture laid on whichever way the surface faces, and where it turns from one way to the next, both
vec4 faced(float layer, vec3 at, vec3 n, float size, inout vec3 bump, float much, vec3 eye, float sink) {
  vec3 a = n * n; a *= a; a = max(a / (a.x + a.y + a.z) - 0.3, 0.0); a /= a.x + a.y + a.z;
  vec4 t = vec4(0.0), k; vec3 p = at * size, x = stepX * size, y = stepY * size;
  if (a.y > 0.0) {   // (what is low lies further off along the way we look, so clumps and stones stand up; from a softer reading of the height, or it would crawl)
    if (sink > 0.0) p.xz -= eye.xz / max(eye.y, 0.5 * length(eye)) * (0.6 - read(layer, p.xz, x.xz * 3.0, y.xz * 3.0).a) * sink * size;
    k = read(layer, p.xz, x.xz, y.xz); t += k * a.y; bump += much * a.y * vec3(k.x, 0.0, k.y);
  }
  if (a.x > 0.0) { k = read(layer, p.zy, x.zy, y.zy); t += k * a.x; bump += much * a.x * vec3(0.0, k.y, k.x); }
  if (a.z > 0.0) { k = read(layer, p.xy + 0.37, x.xy, y.xy); t += k * a.z; bump += much * a.z * vec3(k.x, k.y, 0.0); }
  return t;
}
void main() {
  #include <logdepthbuf_fragment>
  stepX = dFdx(vAt); stepY = dFdy(vAt);
  vec2 grainX = dFdx(vGrain), grainY = dFdy(vGrain);
  vec4 w = texture2D(uWeave, onMap(vAt.xz)), ground = texture2D(uGlowMap, onMap(vAt.xz)), paint = texture2D(uPaint, onMap(vAt.xz));
  vec3 n = normalize(vN), eye = cameraPosition - vAt;
  float far = length(eye), near = 1.0 - smoothstep(uClose.w * 0.7, uClose.w, far), steep = 1.0 - smoothstep(0.5, 0.86, n.y), sheer = 1.0 - smoothstep(0.3, 0.55, n.y);
  vec2 side = vec2(abs(n.x) > abs(n.z) ? vAt.z : vAt.x, vAt.y * mix(2.2, 1.1, sheer));   // a bank's face is textured by its height
  vec2 q = vAt.xz + vAt.y * vec2(0.8, 0.6) * sheer;   // where in the noise: a cliff's face runs through it too, not only the ground
  float g = mix(rough(vAt.xz), rough(side), steep), broad = texture2D(uNoise, q * 0.55).r, drift = texture2D(uNoise, q * 0.37 + 0.6).a, soft = mix(g, 0.5, near * 0.8);   // (close up, the detail takes over from the blur)
  // moss on what faces up, soil and stone on what doesn't
  // (a carpet: rounded tufts packed together, dark in the gaps)
  vec4 tuft = texture2D(uNoise, q * 2.7); float pile = smoothstep(0.3, 0.7, tuft.b * 0.55 + tuft.g * 0.45);
  vec3 moss = mix(uMossA, uMossB, soft * soft * 1.3 + 0.55 * pile * (0.4 + broad)) * mix(vec3(1.0), vec3(0.78, 1.0, 1.14), broad) * mix(vec3(1.0), vec3(1.45, 1.12, 0.72), smoothstep(0.5, 0.75, drift)) * texture2D(uCast, onMap(vAt.xz)).rgb * 2.0;   // blue-green, green and gold in drifts
  vec3 soil = mix(uSoilA, uSoilB, soft * (0.6 + 0.8 * mix(texture2D(uNoise, side * mix(vec2(0.6, 5.0), vec2(1.3, 2.6), sheer)).r, 0.5, near)));
  // (what only a root or a bank shows is only read there: most of the screen is neither)
  vec3 bark = uBarkA; if (vBark > 0.0) bark = mix(uBarkA, uBarkB, textureGrad(uNoise, vGrain * vec2(1.1, 2.4), grainX * vec2(1.1, 2.4), grainY * vec2(1.1, 2.4)).g * 0.7 + soft * 0.5);
  // a cliff: broken into blocks, damp and dark low down, moss running down it from the lip
  vec4 rock = vec4(0.5); vec2 faceX = dFdx(side) * vec2(1.5, 0.8), faceY = dFdy(side) * vec2(1.5, 0.8), runs = vec2(vAt.x + vAt.z * 0.7, vAt.y * 0.3), runsX = dFdx(runs), runsY = dFdy(runs);
  if (sheer > 0.0 || vGrain.x > 0.0) rock = textureGrad(uNoise, side * vec2(1.5, 0.8), faceX, faceY);
  vec3 bump = vec3(0.0), fine = vec3(0.0), under = vec3(0.0);
  float wet = 0.0;
  if (sheer * (1.0 - vBark) > 0.0) { vec4 block = faced(2.0, vAt, n, uClose.x * 0.2, bump, 0.8 * sheer, eye, 0.0); soil *= mix(1.0, 0.45 + 1.1 * block.b, sheer); }
  soil = mix(soil, soil * vec3(1.0, 1.15, 1.3) * (0.8 + 1.4 * rock.b), sheer);
  if (sheer > 0.0) steep *= 1.0 - 0.85 * sheer * smoothstep(0.5, 0.6, 0.55 * tuft.r + 0.3 * broad + 0.3 * textureGrad(uNoise, runs + vec2(0.06 * rock.g, 0.0), runsX, runsY).g + 0.35 * (g - 0.5) - 0.06);
  // a worn trail: packed hard and dark down the middle, damp where it lies low, crumbling to loose pale soil at the sides, where the moss
  // hangs over the edge and creeps back in
  float tread = paint.b * (1.0 - vBark), creep = smoothstep(0.52, 0.66, tuft.a * 0.6 + tuft.g * 0.4);
  float worn = smoothstep(0.2, 0.46, tread + 0.75 * (g - 0.5) - 0.3 * creep * smoothstep(0.95, 0.4, tread)), packed = smoothstep(0.5, 0.95, tread + 0.5 * (broad - 0.5));
  float lip = smoothstep(0.04, 0.3, worn) * smoothstep(0.75, 0.3, worn), damp = packed * smoothstep(0.5, 0.68, texture2D(uNoise, vAt.xz * 0.8 + 0.15).a);
  float clod = mix(texture2D(uNoise, vAt.xz * 5.3).g, 0.5, near * 0.8);
  vec3 trod = mix(uSoilB * (0.5 + 1.05 * clod * clod * 1.6), mix(uSoilA, uSoilB, 0.42 + 0.3 * soft) * (0.9 + 0.25 * broad), packed);
  trod *= 1.0 - 0.35 * packed * (1.0 - damp) * smoothstep(0.035, 0.0, abs(texture2D(uNoise, vAt.xz * 1.15 + 0.7).g - 0.5));   // dry, it cracks
  soil = mix(soil, trod * (1.0 - 0.45 * damp), worn * 0.92);
  // the river's banks: gravel and pale silt where it laid them down, raw earth where it cut them, black and soaked up to a hand over the water,
  // with a line of slime where it laps
  vec4 bank = texture2D(uBank, onMap(vAt.xz)); float soak = 0.0, bar = 0.0;
  if (bank.a > 0.0 && vBark < 0.95) {
    float over = vAt.y - bank.b, beside = bank.a * smoothstep(0.3, 0.12, bank.r), ragged = 0.6 * (tuft.g - 0.5) + 0.5 * (broad - 0.5);
    bar = beside * (1.0 - vBark) * smoothstep(0.6, 0.3, bank.g) * smoothstep(0.075, 0.045, bank.r + 0.11 * ragged);
    bar = max(bar, beside * (1.0 - vBark) * smoothstep(0.004, -0.004, over));
    soak = beside * smoothstep(0.024, 0.004, over + 0.016 * ragged);
    vec4 grit = texture2D(uNoise, vAt.xz * 9.0);
    soil = mix(soil, mix(uSoilB * vec3(1.05, 1.02, 0.95), uSoilB * vec3(1.5, 1.5, 1.42), grit.g * grit.g * 1.5) * (0.6 + 0.5 * broad), bar * 0.85);
    soil = mix(soil, uMossA * vec3(1.1, 1.5, 0.8), 0.6 * beside * smoothstep(0.011, 0.004, abs(over - 0.004 - 0.008 * ragged)) * smoothstep(0.4, 0.6, tuft.a));
    // Fine sediment left on the drier side of the moss line, broken up by gravel.
    float silt = 1.0 - smoothstep(0.003, 0.014, abs(over - 0.021 + 0.018 * ragged));
    soil = mix(soil, uSoilB * (0.85 + grit.b), uSurface.z * silt * bar * smoothstep(0.28, 0.68, grit.r));
  }
  // how it lies (LIES): from higher up than the sprigs can be told apart, this is what shows
  vec4 lie = vec4(0.0, 0.0, 0.5, 1.0); float lies = lieHere(n.y) * (1.0 - vBark) * (1.0 - smoothstep(uClose.w * 1.5, uClose.w * 3.0, far));
  if (lies > 0.0) { lie = read(4.0, lieAt(vAt.xz, broad, drift), stepX.xz * uLies.y, stepY.xz * uLies.y); moss *= mix(vec3(1.0), lieTint(lie.b), lies); }
  float bare = clamp(0.9 * lies * dipAt(lie.a) + steep * 1.15 + worn + bar * 1.4 + 0.5 * smoothstep(0.6, 0.75, texture2D(uNoise, q * 0.9 + 0.3).g), 0.0, 1.0);
  bare = mix(bare, 1.0 - smoothstep(0.55, 0.9, n.y + 0.5 * (broad - 0.5)), vBark);
  bump += vec3(lie.x, 0.0, lie.y) * lies * uLies.w * (1.0 - bare);
  soil = mix(soil, bark, vBark);
  // close up: every sprig, crumb, crack and fibre; and the moss gives way to what is under it tuft by tuft
  if (near > 0.0) {
    float sink = uSink * smoothstep(0.7, 0.5, far);   // (only right up close: it costs another reading)
    vec4 m = vec4(0.0, 0.0, 0.5, 0.5), u = m;
    vec3 at = vAt + (vec3(broad, drift, drift) - 0.5) * vec3(0.05, 0.02, 0.05);   // (pushed about a little, so the repeats don't line up)
    if (bare < 0.99) m = faced(0.0, at, n, uClose.x, fine, 1.0, eye, sink);
    if (bare > 0.01) {
      if (vBark > 0.5) {
        u = read(3.0, vGrain * 8.3333, grainX * 8.3333, grainY * 8.3333);
        // which way the picture lies on the root
        vec3 px = cross(stepY, n), py = cross(n, stepX), T = px * grainX.x + py * grainY.x, B = px * grainX.y + py * grainY.y;
        under = (T * u.x + B * u.y) * inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
      } else u = faced(sheer + 0.6 * (g - 0.5) > 0.5 ? 2.0 : 1.0, at, n, uClose.x, under, 1.0, eye, sink);
    }
    float over = smoothstep(0.0, 1.0, (bare + 0.75 * (u.a - m.a) * smoothstep(0.0, 0.15, bare) * smoothstep(1.0, 0.85, bare) - 0.5) * 2.6 + 0.5);
    bare = mix(bare, over, near);
    bump += mix(fine, under, over) * near * uClose.z;
    moss *= mix(vec3(1.0), (m.b * 2.0) * mix(vec3(0.72, 0.95, 1.1), vec3(1.2, 1.06, 0.82), m.b), near * uClose.y);
    soil *= mix(vec3(1.0), (u.b * 2.0) * mix(vec3(0.88, 0.97, 1.08), vec3(1.1, 1.04, 0.93), u.b), near * uClose.y);
    wet = near * over * (0.35 + 0.9 * damp + 0.3 * sheer) * (1.0 - 0.7 * vBark) * smoothstep(0.1, 0.6, u.b);   // damp grit and rock glint where they catch a light
  }
  float cobble = vGrain.x * (1.0 - step(0.001, vBark));   // a stone the river has rolled smooth: grey, rust or slate
  if (cobble > 0.05) { soil = mix(mix(uBarkB, vec3(0.2, 0.23, 0.26), smoothstep(0.2, 0.5, cobble)), vec3(0.42, 0.4, 0.36), smoothstep(0.6, 0.9, cobble)) * (0.55 + 0.7 * rock.g) * (0.8 + 0.4 * n.y); bare = max(bare, 0.92); }
  if (soak > 0.0) { soil *= 1.0 - 0.5 * soak; moss *= 1.0 - 0.35 * soak; wet = max(wet, soak * (0.5 + near * 0.5) * (1.0 - 0.6 * vBark)); }
  // rain: earth goes dark, everything glints, and water stands in the dips of the trails
  float rained = wetAt(vAt.xz), puddle = rained * worn * (1.0 - vBark) * smoothstep(0.9, 0.97, normalize(vN).y) * smoothstep(0.55, 0.575, texture2D(uNoise, vAt.xz * 1.3 + 0.15).a * 0.7 + 0.3 * tuft.r + 0.1 * (g - 0.5));
  if (rained > 0.0) { soil *= 1.0 - 0.45 * rained; moss *= 1.0 - 0.25 * rained; wet = max(wet, rained * (0.35 + 0.4 * near)); }
  vec3 col = mix(moss, soil, bare) * (1.0 - vGrain.y * (1.0 - step(0.001, vBark)));   // (vGrain.y on the ground: how deep in a hollow it lies)
  float foot = vBark > 0.5 ? smoothstep(0.12, -0.005, vAt.y - texture2D(uLand, onMap(vAt.xz)).r) : 0.0;
  col = mix(col, moss * 0.58, foot * 0.65 * bare);
  col *= (1.0 - 0.5 * lip) * (1.0 - 0.65 * foot * foot);
  n = normalize(mix(n + bump, vec3(0.0, 1.0, 0.0), puddle));
  col = underfoot(col, (1.0 - paint.a) * (1.0 - vBark) * (1.0 - step(0.05, cobble)), vAt, (1.0 - vBark) * (1.0 - smoothstep(0.52, 0.94, vN.y)), rock.gb);
  float dark = paint.g * (1.0 - vBark);
  vec3 skyShade = mix(vec3(1.0), vec3(0.76, 0.88, 1.06), dark * 0.55);
  vec3 moon = uMoon * canopy(vAt.xz) * (1.0 - 0.95 * dark), L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.30 * dark) * skyShade + moon * max(0.0, dot(n, uMoonDir));
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt;
  float d2 = dot(j, j);
  L += uJellyColor * uJellyLight * 1.25 / (d2 + uJellySoft.x) * mix(uJellySoft.y, 1.0, max(0.0, dot(j / sqrt(d2 + 1e-6), n)));   // (a glowing body, not a point: it reaches round onto the ground, as on the moss over it)
  L += ground.rgb * 2.2 * uEmit;
  col *= L * (1.0 - uFootShade * dark);
  // the Weave: its threads light as a pulse runs along them, the moss about them warms with it, and nectar stains it
  vec2 fray = texture2D(uNoise, vAt.xz * 2.3).gb;       // a thread is many fine roots, not one band
  float thread = paint.r * (0.18 + 1.3 * smoothstep(0.07, 0.0, abs(fray.x - 0.5)) + 0.5 * smoothstep(0.55, 0.75, fray.y));
  thread *= 1.0 - vBark;
  float seam = smoothstep(0.92, 1.0, vBark) * smoothstep(0.1, 0.0, abs(texture2D(uNoise, vec2(atan(vN.x, vN.z) * 0.5, vAt.y * 1.1)).r - 0.5)) * 0.8 * smoothstep(0.9, 0.7, abs(normalize(vN).y));   // (not where a root lies flat: which way round it faces spins there, and the seams burst into a star)
  // damp earth shines under the moon, and close up under the jelly
  // Broad sky reflection between the point highlights. Rough moss scatters it,
  // rain polishes bark and stone. Puddles have their own canopy below.
  float polish = clamp(max(wet, damp * worn) * (0.38 + 0.62 * bare) * (0.12 + 1.65 * tuft.g), 0.0, 1.0);
  col += wetSky(n, eye / far, polish * (1.0 - puddle) * (1.0 - 0.65 * paint.g));
  col += moon * 0.1 * (damp * worn + wet) * pow(max(0.0, dot(n, normalize(uMoonDir + eye / far))), 20.0);
  if (puddle > 0.0) {   // (the canopy upside down in it, as in the river, shivering while it rains)
    vec3 r = reflect(-eye / far, n); float shiver = rainAt(vAt.xz) * 0.03 * sin(uT * 9.0 + 60.0 * texture2D(uNoise, vAt.xz * 3.1).b);
    vec4 over = texture2D(uNoise, (vAt.xz + r.xz / max(0.3, r.y) * 0.9 + shiver) * 0.42);
    col = mix(col, col * 0.4 + uSky * mix(uNight, 1.0, 0.3) * (0.02 + 0.34 * smoothstep(0.47, 0.6, over.r * 0.6 + over.g * 0.4)), puddle);
  }
  col += moon * 0.2 * rained * (1.0 - puddle) * pow(max(0.0, dot(n, normalize(uMoonDir + eye / far))), 12.0) * smoothstep(0.45, 0.7, tuft.b);   // (rain glints on every tuft and stone)
  if (wet > 0.0) col += uJellyColor * uJellyLight / (d2 + uJellySoft.x) * (0.16 + 0.5 * rained) * wet * pow(max(0.0, dot(n, normalize(j * inversesqrt(d2 + 1e-6) + eye / far))), 18.0);
  col += uPulse * uEmit * (max(thread, seam) * (0.16 + 2.4 * w.r) + w.r * 0.12) * (1.0 - 0.8 * w.b);
  // the corruption runs down the same threads, and through cracks of its own
  float sick = w.b * w.b, rot = smoothstep(0.06, 0.0, abs(texture2D(uNoise, vAt.xz * 1.6 + 0.2).g - 0.5));
  col = mix(col, col * vec3(0.34, 0.24, 0.24), min(1.0, w.b * 1.3) * (1.0 - vBark)) + mix(uCorruptEdge, uCorrupt, rot) * uBlight * sick * (0.02 + 0.9 * max(thread, rot) * (0.8 + 0.2 * sin(uT * 5.0)));
  keeps = min(1.0, sick * 1.6);
  col += uNectar * uEmit * w.g * 0.06;
  //last
  col = mix(col, mistLit(ground.rgb * 3.0 * uEmit), mistAt(vAt, 0.3 * smoothstep(0.92, 0.6, normalize(vN).y), ground.a));   // (it lies on the ground, and doesn't climb a cliff)
  gl_FragColor = vec4(mix(col, uHaze, hazeAt(far)), 1.0);
  ${OUT}
}`;
let detail = null;
export const closeUp = () => detail ||= landDetail();   // the ground's and bark's detail (jungle-textures.js), made once
// also: more for its pixel shader (mire-water.js SOAK): `head` before main, `last` once it has its colour
export function landMaterial(shared, also = { head: '', last: '' }) {
  const c = (n, d) => ({ value: lit(n, d) });
  return new THREE.ShaderMaterial({
    name: 'jungle land', vertexShader: LAND_VERTEX, fragmentShader: LAND_FRAGMENT.replace('//last', also.last).replace('uHaze, hazeAt', `${also.far || 'uHaze'}, hazeAt`).replace('void main() {', also.head + 'void main() {'),
    uniforms: { ...shared, uDetail: { value: closeUp() }, uSink: { value: LOOK.num('jungle-detail-deep', 0.007) }, uClose: { value: new THREE.Vector4(1 / LOOK.num('jungle-detail-size', 0.1), LOOK.num('jungle-detail-tone', 0.95), LOOK.num('jungle-detail-relief', 1.6), LOOK.num('jungle-detail-far', 1.1)) },
      uMossA: c('jungle-moss-a', '#2b3a2c'), uMossB: c('jungle-moss-b', '#667654'), uSoilA: c('jungle-soil-a', '#2a221e'), uSoilB: c('jungle-soil-b', '#786454'), uBarkA: c('jungle-bark-a', '#2b211c'), uBarkB: c('jungle-bark-b', '#8a7058') },
  });
}

// Actors and leaves have one fog colour. Sample the centre of the horizon once per
// frame, leaving uHaze alone for the land and water that evaluate hazeOf per ray.
const facing = new THREE.Vector2(), tint = new THREE.Color();
export function lightOpenAir({ uniforms: u, scene }, camera) {
  const e = camera.matrixWorld.elements, air = u.uViewHaze.value;
  facing.set(-e[8], -e[10]).divideScalar(Math.max(0.35, Math.hypot(e[8], e[10])));
  if (u.uSunWay) {  // coast-horizon: the sun is still below the water
    const k = 0.5 + 0.5 * facing.dot(u.uSunWay.value), dawn = 0.45 + 0.75 * u.uDawn.value;
    air.lerpColors(u.uAirShade.value, u.uAirLow.value, smooth(0.1, 0.8, k));
    air.add(tint.copy(u.uRose.value).multiplyScalar(0.3 * k ** 4 * dawn));
    air.add(tint.copy(u.uApricot.value).multiplyScalar(0.42 * k ** 12 * dawn));
  } else {
    const moon = u.uMoonDir.value, m = (facing.x * moon.x + facing.y * moon.z) / Math.hypot(moon.x, moon.z);
    const n = Math.max(0, m), home = Math.max(0, facing.dot(u.uHomeWay.value));
    air.copy(u.uHaze.value);
    if (u.uBogAir) {  // shore-horizon: looking back at the bog, or ahead to dawn
      const k = (0.5 + 0.5 * facing.dot(u.uDawnWay.value)) ** 3;
      const dawn = u.uDawn.value * (0.12 + 0.88 * k) + u.uHeld.value * k * k;
      air.r *= (0.98 + 0.04 * m) * (1 + 0.05 * dawn);
      air.g *= (0.99 + 0.06 * m) * (1 - 0.04 * dawn);
      air.b *= (1.05 - 0.05 * m) * (1 - 0.3 * dawn);
      air.lerp(u.uBogAir.value, 0.8 * home ** 5);
      air.add(tint.copy(u.uMoonGlow.value).multiplyScalar(0.02 * n * n + 0.05 * n ** 14));
      air.add(tint.copy(u.uDawnA.value).multiplyScalar(0.06 * dawn));
    } else {  // mire-horizon: moonlight and the green glow behind us
      air.add(tint.copy(u.uMoonGlow.value).multiplyScalar(0.028 * n * n + 0.075 * n ** 12));
      air.add(tint.copy(u.uJungleGlow.value).multiplyScalar(0.045 * home ** 6));
    }
  }
  scene.fog?.color.copy(air);
}
