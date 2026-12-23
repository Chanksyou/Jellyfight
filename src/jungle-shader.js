// The jungle's two shaders. LIVING draws every plant and animal; LAND draws the ground, the stones and the Heartroots.
//
// The jungle has no lamps: the moon through a canopy, the jelly and the Weave light it, worked out here a corner
// at a time (the lights are read in the vertex shader), so a leaf's pixel costs a couple of texture reads.
// Every shape comes in two poses, `position` (at rest) and `aOpen`; the Weave under its root says how far between
// them it is (uOpen), so a flower opening, a leaf folding shut and a Puffcap swelling are one line of shader.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { HALF, noise, rng } from './jungle-land.js';

// a look.css colour as light (this game keeps three.js's colour management off, so hex values are used as they are)
export const lit = (name, fallback) => new THREE.Color(LOOK.color(name, fallback)).convertSRGBToLinear();

// Soft noise in a small tiling picture: r broad, g finer, b finest, a unrelated broad. Read instead of worked out
function noisePicture() {
  const n = 128, d = new Uint8Array(n * n * 4), f = noise(rng(77));   // (noise repeats every 64)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const at = (k, o) => 127 + 170 * f(i * k / n + o * 64, j * k / n), o = (j * n + i) * 4;
    d[o] = at(8, 0); d[o + 1] = at(16, 0) * 0.6 + at(64, 0) * 0.4; d[o + 2] = at(64, 0); d[o + 3] = 127 + 170 * f(j * 8 / n + 0.5, i * 8 / n + 0.5);
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// what both shaders share, one object for every material: set once a frame (jungle.js)
export function jungleUniforms(weave) {
  const c = (n, d) => ({ value: lit(n, d) }), v = (n, d) => ({ value: LOOK.num(n, d) });
  return {
    uT: { value: 0 }, uJ: { value: new THREE.Vector3() }, uJellyColor: { value: new THREE.Color() }, uJellyLight: v('jungle-jelly-light', 0.011),
    uWeave: { value: weave.texture }, uGlowMap: { value: null }, uCast: { value: null }, uPaint: { value: null }, uNoise: { value: noisePicture() },
    uSky: c('jungle-sky-light', '#7c99a3'), uUnder: c('jungle-under-light', '#36383d'), uMoon: c('jungle-moon', '#c3d3df'), uMoonDir: { value: new THREE.Vector3(...LOOK.nums('jungle-moon-from', [-0.5, 0.8, -0.35])).normalize() },
    uPulse: c('jungle-pulse', '#63cdb9'), uNectar: c('jungle-nectar', '#d9a05e'), uCorrupt: c('jungle-corrupt', '#ff1a0c'), uBlight: v('jungle-corrupt-ground', 0.45),
    uHaze: c('haze-color-jungle', '#1a272c'), uHazeK: v('haze-jungle', 0.38), uMist: c('jungle-mist-color', '#6d8791'), uMistK: v('jungle-mist', 0.62),
    uEmit: v('jungle-glow', 1),
  };
}

export const SHARED = /* glsl */`
uniform float uT, uHazeK, uMistK, uJellyLight, uEmit, uBlight;
uniform vec3 uJ, uJellyColor, uSky, uUnder, uMoon, uMoonDir, uPulse, uNectar, uCorrupt, uHaze, uMist;
uniform sampler2D uWeave, uGlowMap, uNoise, uCast;   // uCast: the colour a region lends what grows in it, halved
vec2 onMap(vec2 p) { return p * ${(1 / (2 * HALF)).toFixed(6)} + 0.5; }
// how much moonlight falls through the leaves overhead, drifting with the wind
float canopy(vec2 p) { return 0.12 + 1.5 * smoothstep(0.36, 0.72, texture2D(uNoise, p * 0.13 + vec2(sin(uT * 0.21), cos(uT * 0.17)) * 0.012).r); }
// mist lies in the hollows (the glow map's alpha) and parts round the jelly
float mistAt(vec3 p, float above, float hollow) {
  float drift = texture2D(uNoise, p.xz * 0.21 + uT * vec2(0.006, 0.004)).r * 0.6 + texture2D(uNoise, p.xz * 0.6 - uT * vec2(0.007, -0.003)).a * 0.4;
  return uMistK * hollow * smoothstep(0.38, 0.68, drift) * exp(-above * 14.0) * smoothstep(0.05, 0.34, distance(p.xz, uJ.xz));
}
float hazeAt(float d) { float k = d * uHazeK; return 1.0 - exp(-k * k); }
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
attribute vec4 aRoot;     // where it stands, how big
attribute vec4 aTurn;     // turned, leaning in x and z (an animal: its pose, its roll), and a number of its own 0..1
uniform vec4 uOpen;       // how open at rest, and by glow, nectar and (shut) fear
uniform vec3 uTintA, uTintB, uPale;
uniform float uBend, uTall, uPosed;
centroid varying vec2 vUv2;
centroid varying vec3 vTint, vLight, vN, vV;
centroid varying vec4 vLife;       // glow, light of its own, along the plant, its own number
centroid varying vec2 vAir;        // haze, mist
void main() {
  vec4 w = texture2D(uWeave, onMap(aRoot.xz));
  float seed = aTurn.w, k = uPosed > 0.5 ? aTurn.y : clamp(uOpen.x + uOpen.y * w.r + uOpen.z * w.g - uOpen.w * w.b, 0.0, 1.0);
  vec3 p = mix(position, aOpen, k) * aRoot.w, n = normal;
  float s = sin(aTurn.x), c = cos(aTurn.x);
  if (uPosed > 0.5) { float r = aTurn.z; p.xy = mat2(cos(r), sin(r), -sin(r), cos(r)) * p.xy; }
  p.xz = mat2(c, -s, s, c) * p.xz; n.xz = mat2(c, -s, s, c) * n.xz;
  float up = p.y;
  if (uPosed < 0.5) {
    p.xz += aTurn.yz * up;
    // gusts roll over the jungle; each leaf shivers on its own
    float b = aMat.x * aMat.x * uBend, gust = 0.5 + 0.5 * sin(aRoot.x * 1.6 + aRoot.z * 1.1 - uT * 1.5);
    p.x += b * (0.006 * sin(uT * 2.1 + aRoot.x * 9.0 + position.x * 20.0) + 0.016 * gust);
    p.z += b * (0.006 * cos(uT * 1.7 + aRoot.z * 8.0) + 0.009 * gust);
    // it bows: away from the jelly beside it, where it has just been, where a bug has scared it, and out of the jelly's sight
    vec3 mid = aRoot.xyz + vec3(0.0, uTall * aRoot.w * 0.6, 0.0), eye = cameraPosition - uJ;
    float beside = smoothstep(uTall * 1.1 + 0.08, 0.04, distance(aRoot.xz, uJ.xz)) * smoothstep(0.25, 0.08, abs(aRoot.y - uJ.y));
    float along = clamp(dot(mid - uJ, eye) / dot(eye, eye), 0.0, 1.0);
    float hides = smoothstep(0.05, 0.12, uTall * aRoot.w) * smoothstep(uTall * aRoot.w * 1.1 + 0.12, 0.05, distance(mid, uJ + vec3(0.0, 0.04, 0.0) + eye * along));
    float bow = clamp(max(max(beside, hides), max(w.a * 0.55, w.b * 0.6)), 0.0, 1.0);
    vec2 away = aRoot.xz - uJ.xz;
    p.xz += away / (length(away) + 1e-3) * up * bow * 0.95;
    p.y *= 1.0 - 0.8 * bow;
  }
  vec3 at = aRoot.xyz + p;
  n = normalize(n);
  if (uPosed < 0.5 && n.y < 0.0) n = -n;      // a leaf is lit from above on both faces
  // light: the canopy's sky, the moon, the jelly, and what glows on the ground below
  vec4 ground = texture2D(uGlowMap, onMap(aRoot.xz));
  float shade = mix(0.22, 1.0, clamp(abs(up) / (uTall * aRoot.w + 1e-4) + (uPosed > 0.5 ? 0.6 : 0.0), 0.0, 1.0));
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * shade;
  L += uMoon * canopy(at.xz) * max(0.0, (dot(n, uMoonDir) + 0.3) / 1.3) * shade;
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - at;
  float d2 = dot(j, j);
  L += uJellyColor * uJellyLight / (d2 + 0.004) * (0.35 + 0.65 * abs(dot(j / sqrt(d2 + 1e-6), n)));
  L += (ground.rgb * 1.6 + uPulse * w.r * 1.7 + uNectar * w.g * 0.35) * exp(-max(0.0, up) * 7.0) * uEmit;
  // a bug's corruption: it chars the plants it passes and lights them from below
  vLight = L * (1.0 - 0.45 * w.b) + uCorrupt * uBlight * w.b * w.b * 1.1 * exp(-max(0.0, up) * 16.0) * (uPosed > 0.5 ? 0.0 : 1.0);
  vTint = mix(uPale, mix(uTintA, uTintB, seed), aMat.y) * (0.78 + 0.44 * fract(seed * 7.3));
  if (uPosed < 0.5) vTint *= texture2D(uCast, onMap(aRoot.xz)).rgb * 2.0;
  if (uPosed < 0.5) vTint = mix(vTint, vec3(dot(vTint, vec3(0.33))) * vec3(0.7, 0.5, 0.5), 0.8 * w.b);
  vUv2 = aUv; vN = n; vV = cameraPosition - at;
  vLife = vec4(uPosed > 0.5 ? 0.15 : w.r * (1.0 - w.b), aMat.z * (uPosed > 0.5 ? 1.0 : (0.35 + 0.9 * w.r + 0.7 * w.g) * (1.0 - 0.8 * w.b)), aMat.x, seed);
  vec4 mvPosition = viewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  vAir = vec2(hazeAt(-mvPosition.z), mistAt(at, max(0.0, up), ground.a));
}`;

// (centroid: where edges are smoothed, a thin stem's varyings would otherwise be read a little outside its triangles, and
// a stray pixel there comes out hundreds of times too bright: with bloom, a light that flickers in the leaves)
const LIVING_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uNoise;
uniform vec3 uGlow, uHaze, uMist, uMoonDir, uMoon;
uniform vec2 uVeins;      // how strong its veins are, and its lit edge
uniform float uSheen, uEmit, uSpots;
centroid varying vec2 vUv2;
centroid varying vec3 vTint, vLight, vN, vV;
centroid varying vec4 vLife;
centroid varying vec2 vAir;
void main() {
  #include <logdepthbuf_fragment>
  float across = abs(vUv2.x), rib = smoothstep(0.1, 0.0, across);
  float side = abs(fract(vUv2.y * 7.0 - across * 1.3) - 0.5);
  float vein = max(rib, smoothstep(0.09, 0.0, side) * (1.0 - across * 0.6) * 0.7) * uVeins.x;
  float grain = texture2D(uNoise, vUv2 * vec2(0.22, 0.6) + vLife.w * 3.0).g;
  vec3 col = vTint * (0.45 + 1.1 * grain) * (1.0 - 0.3 * smoothstep(0.2, 0.0, abs(side - 0.12)) * uVeins.x) * vLight;
  col = mix(col, vec3(0.62, 0.56, 0.5) * vLight, uSpots * smoothstep(0.66, 0.72, texture2D(uNoise, vUv2 * vec2(0.18, 0.3) + vLife.w * 5.0).b));
  // damp leaves catch the moon
  vec3 h = normalize(normalize(vV) + uMoonDir);
  float shine = max(0.0, abs(dot(normalize(vN), h)));
  shine *= shine; shine *= shine; shine *= shine; shine *= shine; shine *= shine;
  col += uMoon * shine * uSheen * 0.22 * grain * vLight.g;
  float edge = smoothstep(0.7, 1.0, across) * max(0.0, uVeins.y), cage = 1.0 - max(0.0, -uVeins.y) * smoothstep(0.45, 0.8, across);   // (below 0: dark ribs round a light)
  // some stand brighter than others, lit from the heart out and at the tips
  float alive = 0.25 + 1.5 * vLife.w * vLife.w, heart = exp(-vUv2.y * 4.5) * 0.35 + smoothstep(0.75, 1.0, vUv2.y) * 0.12;
  col += uGlow * uEmit * ((vein * 0.42 + edge * 0.6 + heart * uVeins.x) * vLife.z * alive + vLife.x * (vein * 2.2 + edge * 1.9 + 0.16 * vLife.z) + vLife.y * cage);
  col = mix(col, uMist, vAir.y);
  gl_FragColor = vec4(mix(col, uHaze, vAir.x), 1.0);
  ${OUT}
}`;

// One kind of plant or animal. open: [at rest, by glow, by nectar, shut by fear]; tall: its height (m)
export function livingMaterial(shared, { tint, pale = '#b9ab9a', glow = '#7fd8c4', open = [0, 0, 0, 0], veins = [0.8, 0], bend = 1, tall = 0.1, sheen = 0.5, spots = 0, posed = false }) {
  const c = (hex) => ({ value: new THREE.Color(hex).convertSRGBToLinear() });
  return new THREE.ShaderMaterial({
    name: posed ? 'jungle animal' : 'jungle plant', vertexShader: LIVING_VERTEX, fragmentShader: LIVING_FRAGMENT, side: THREE.DoubleSide,
    uniforms: { ...shared, uTintA: c(tint[0]), uTintB: c(tint[1]), uPale: c(pale), uGlow: c(glow), uOpen: { value: new THREE.Vector4(...open) }, uVeins: { value: new THREE.Vector2(...veins) }, uBend: { value: bend }, uTall: { value: tall }, uSheen: { value: sheen }, uSpots: { value: spots }, uPosed: { value: posed ? 1 : 0 } },
  });
}

const LAND_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aBark;    // 0 the ground and its stones, 1 a Heartroot's bark
varying vec3 vAt, vN;
varying float vBark;
void main() {
  vAt = position; vN = normal; vBark = aBark;
  vec4 mvPosition = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const LAND_FRAGMENT = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uPaint;     // r: the Weave's threads, g: shade under plants, b: bare soil
uniform vec3 uMossA, uMossB, uSoilA, uSoilB, uBarkA, uBarkB;
varying vec3 vAt, vN;
varying float vBark;
float rough(vec2 p) { vec4 a = texture2D(uNoise, p * 1.7), b = texture2D(uNoise, p * 7.1); return a.g * 0.45 + b.g * 0.35 + b.b * 0.2; }
void main() {
  #include <logdepthbuf_fragment>
  vec4 w = texture2D(uWeave, onMap(vAt.xz)), ground = texture2D(uGlowMap, onMap(vAt.xz)), paint = texture2D(uPaint, onMap(vAt.xz));
  vec3 n = normalize(vN), eye = cameraPosition - vAt;
  float far = length(eye), steep = 1.0 - smoothstep(0.5, 0.86, n.y), sheer = 1.0 - smoothstep(0.3, 0.55, n.y);
  vec2 side = vec2(abs(n.x) > abs(n.z) ? vAt.z : vAt.x, vAt.y * mix(2.2, 1.1, sheer));   // a bank's face is textured by its height
  float g = mix(rough(vAt.xz), rough(side), steep), broad = texture2D(uNoise, vAt.xz * 0.55).r;
  // moss on what faces up, soil and stone on what doesn't
  // (a carpet: rounded tufts packed together, dark in the gaps)
  vec4 tuft = texture2D(uNoise, vAt.xz * 2.7); float pile = smoothstep(0.3, 0.7, tuft.b * 0.55 + tuft.g * 0.45);
  vec3 moss = mix(uMossA, uMossB, g * g * 1.3 + 0.55 * pile * (0.4 + broad)) * mix(vec3(1.0), vec3(0.78, 1.0, 1.14), broad) * mix(vec3(1.0), vec3(1.45, 1.12, 0.72), smoothstep(0.5, 0.75, texture2D(uNoise, vAt.xz * 0.37 + 0.6).a)) * texture2D(uCast, onMap(vAt.xz)).rgb * 2.0;   // blue-green, green and gold in drifts
  vec3 soil = mix(uSoilA, uSoilB, g * (0.6 + 0.8 * texture2D(uNoise, side * mix(vec2(0.6, 5.0), vec2(1.3, 2.6), sheer)).r));
  vec3 bark = mix(uBarkA, uBarkB, texture2D(uNoise, vec2(atan(n.x, n.z) * 1.1, vAt.y * 2.4)).g * 0.7 + g * 0.5);
  // a cliff: cracked, damp and dark low down, moss running down it from the lip
  vec4 rock = texture2D(uNoise, side * vec2(1.5, 0.8));
  float crack = sheer * max(smoothstep(0.07, 0.0, abs(rock.a - 0.5)), 0.7 * smoothstep(0.09, 0.0, abs(rock.g - 0.45)));
  soil *= 1.0 - 0.65 * crack; soil = mix(soil, soil * vec3(1.0, 1.15, 1.3) * (0.8 + 1.4 * rock.b), sheer);
  steep *= 1.0 - 0.85 * sheer * smoothstep(0.5, 0.62, texture2D(uNoise, vec2(vAt.x + vAt.z * 0.7, vAt.y * 0.18)).r + 0.25 * (rock.b - 0.5));
  // a worn trail: packed hard and dark down the middle, damp where it lies low, crumbling to loose pale soil at the sides, where the moss
  // hangs over the edge and creeps back in
  float tread = paint.b * (1.0 - vBark), creep = smoothstep(0.52, 0.66, tuft.a * 0.6 + tuft.g * 0.4);
  float worn = smoothstep(0.2, 0.46, tread + 0.75 * (g - 0.5) - 0.3 * creep * smoothstep(0.95, 0.4, tread)), packed = smoothstep(0.5, 0.95, tread + 0.5 * (broad - 0.5));
  float lip = smoothstep(0.04, 0.3, worn) * smoothstep(0.75, 0.3, worn), damp = packed * smoothstep(0.5, 0.68, texture2D(uNoise, vAt.xz * 0.8 + 0.15).a);
  vec4 clod = texture2D(uNoise, vAt.xz * 5.3);
  vec3 trod = mix(uSoilB * (0.5 + 1.05 * clod.g * clod.g * 1.6), mix(uSoilA, uSoilB, 0.42 + 0.3 * g) * (0.9 + 0.25 * broad), packed);
  trod *= 1.0 - 0.35 * packed * (1.0 - damp) * smoothstep(0.035, 0.0, abs(texture2D(uNoise, vAt.xz * 1.15 + 0.7).g - 0.5));   // dry, it cracks
  soil = mix(soil, trod * (1.0 - 0.45 * damp), worn * 0.92);
  float bare = clamp(steep * 1.15 + worn + 0.5 * smoothstep(0.6, 0.75, texture2D(uNoise, vAt.xz * 0.9 + 0.3).g), 0.0, 1.0);
  vec3 col = mix(mix(moss, soil, bare), mix(bark, moss, smoothstep(0.55, 0.9, n.y + 0.5 * (broad - 0.5))), vBark);
  col *= 1.0 - 0.5 * lip;
  // the fine relief
  vec2 e = vec2(0.0022, 0.0);
  n = normalize(n + (1.0 - smoothstep(0.7, 1.6, far)) * 2.2 * vec3(g - mix(rough(vAt.xz + e.xy), rough(side + e.xy), steep), 0.0, g - mix(rough(vAt.xz + e.yx), rough(side + e.yx), steep)));
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) + uMoon * canopy(vAt.xz) * max(0.0, dot(n, uMoonDir));
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt;
  float d2 = dot(j, j);
  L += uJellyColor * uJellyLight * 1.25 / (d2 + 0.004) * max(0.0, dot(j / sqrt(d2 + 1e-6), n));
  L += ground.rgb * 2.2 * uEmit;
  col *= L * (1.0 - 0.62 * paint.g * (1.0 - vBark));
  // the Weave: its threads light as a pulse runs along them, the moss about them warms with it, and nectar stains it
  vec2 fray = texture2D(uNoise, vAt.xz * 2.3).gb;       // a thread is many fine roots, not one band
  float thread = paint.r * (0.18 + 1.3 * smoothstep(0.07, 0.0, abs(fray.x - 0.5)) + 0.5 * smoothstep(0.55, 0.75, fray.y));
  thread *= 1.0 - vBark;
  float seam = smoothstep(0.92, 1.0, vBark) * smoothstep(0.1, 0.0, abs(texture2D(uNoise, vec2(atan(vN.x, vN.z) * 0.5, vAt.y * 1.1)).r - 0.5)) * 0.8;
  col += uMoon * canopy(vAt.xz) * damp * worn * pow(max(0.0, dot(n, normalize(uMoonDir + eye / far))), 24.0) * 0.1;
  col += uPulse * uEmit * (max(thread, seam) * (0.16 + 2.4 * w.r) + w.r * 0.12) * (1.0 - 0.8 * w.b);
  // the corruption runs down the same threads, and through cracks of its own
  float sick = w.b * w.b, rot = smoothstep(0.06, 0.0, abs(texture2D(uNoise, vAt.xz * 1.6 + 0.2).g - 0.5));
  col = mix(col, col * vec3(0.34, 0.24, 0.24), min(1.0, w.b * 1.3) * (1.0 - vBark)) + uCorrupt * uBlight * sick * (0.02 + 0.9 * max(thread, rot) * (0.8 + 0.2 * sin(uT * 5.0)));
  col += uNectar * uEmit * w.g * 0.06;
  col = mix(col, uMist, mistAt(vAt, 0.0, ground.a));
  gl_FragColor = vec4(mix(col, uHaze, hazeAt(far)), 1.0);
  ${OUT}
}`;
export function landMaterial(shared) {
  const c = (n, d) => ({ value: lit(n, d) });
  return new THREE.ShaderMaterial({
    name: 'jungle land', vertexShader: LAND_VERTEX, fragmentShader: LAND_FRAGMENT,
    uniforms: { ...shared, uMossA: c('jungle-moss-a', '#2b3a2c'), uMossB: c('jungle-moss-b', '#667654'), uSoilA: c('jungle-soil-a', '#2a221e'), uSoilB: c('jungle-soil-b', '#786454'), uBarkA: c('jungle-bark-a', '#2b211c'), uBarkB: c('jungle-bark-b', '#8a7058') },
  });
}
