// The Sourmere's water: one still black sheet over the whole bog, and what the land's own shader needs to be wet by it.
//
//   MIRE      the shader's words for the water: how high it stands (`tide`, mire-land.js has the same sum; `brim`: had she not drunk it,
//             mire-hush.js), how the ground lies under it, which way it drifts, how sour it is
//   Sheet     the sheet: a disc round the Underbell that rises and falls with her breath from the middle out. A pixel knows its depth from
//             the ground's own picture, so every shoreline is where the water meets the land right now
//   SOAK      lines for the ground's shader (landMaterial): dark and shining where water has just been, lit by a sour pool's rim
//
// Black water is a mirror: it shows the sky, the moon and the far trees (mire-horizon.js `skyAt`, asked again along the way the light comes
// off it), the lights near it, and the jelly. Clean water has teal light living in it that wakes when it is stirred. Sour water is thick
// and marbled, breathes bubbles, and burns along its edge, so where it ends is always plain.
//
// Costs: one draw, no second look at the scene, nothing uploaded but Ripples' small picture (jungle-water.js).
import * as THREE from 'three';
import { LOOK } from './look.js';
import { CELL, HALF, N, noise, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { fallsOf } from './jungle-falls.js';
import { WATER, waterUniforms } from './jungle-water.js';
import { BREATH, FALL, LATER, REACH, SWELL } from './mire-land.js';
import { HAZE, SKY } from './mire-horizon.js';

const TAU = Math.PI * 2, f = (x) => x.toFixed(5);
export const SPILL = 0.55;                // how sour a spot has to be to burn

// In the fight nothing tall stands between the eye and her (as wide as she is there, narrow here): 1 it stays .. 0 it is gone. Asked of a plant's foot, or of a point of a tree
export const ASIDE = /* glsl */`
float aside(vec3 at) { if (uHer <= 0.0) return 1.0; vec2 c = cameraPosition.xz; float l = length(c), k = dot(at.xz, c) / (l * l), w = mix(uHer * 0.95, 0.2, clamp((k * l - uHer) / max(0.1, l - uHer), 0.0, 1.0)); return max(1.0 - smoothstep(0.25, 0.6, k * l), smoothstep(w, w + 0.14, length(at.xz - c * k))); }`;
export const MIRE = /* glsl */`
uniform sampler2D uWays; uniform vec3 uSour;
uniform vec4 uFall;     // the Underbell drinks the bog (mire-hush.js): how far along (0..1), how clear it is (0..1), how hard it streams to her, and how far it has (m)
uniform float uHer;     // m from the middle that is hers, bare of all that grew there (0: nothing is)
#if !defined(LIVING) && !defined(HAS_ULAND)
uniform highp sampler2D uLand;     // (a plant's shader has it already)
#endif
// how far over its usual height the water stands, d metres from the Underbell
float brim(float d) { return ${f(SWELL)} * sin((uT - d * 1.1) * ${f(TAU / BREATH)}); }
float tide(float d) { return brim(d) - ${f(FALL)} * smoothstep(0.0, 1.0, uFall.x * ${f(1 + LATER)} - ${f(LATER)} * max(0.0, 1.0 - d / ${f(REACH)})); }
vec4 waysAt(vec2 p) { vec4 w = texture2D(uWays, onMap(p)); return vec4(w.rg * 2.0 - 1.0, w.b * (1.0 - uFall.y), w.a); }      // its drift (x, z), how sour, how much lives in it
float sourAt(float sour) { return smoothstep(${f(SPILL - 0.12)}, ${f(SPILL + 0.12)}, sour); }
// the ground's height, evened out over its squares
float bedAt(vec2 p) { vec2 m = onMap(p); const float e = ${f(0.55 / N)}; return (texture2D(uLand, m + vec2(e, e)).r + texture2D(uLand, m + vec2(-e, e)).r + texture2D(uLand, m + vec2(e, -e)).r + texture2D(uLand, m - vec2(e, e)).r) * 0.25; }
`;

// what the land's shader does with it, just before the haze (jungle-shader.js landMaterial `last`): col, n, vAt, eye, far, moon are that shader's
export const SOAK = {
  head: MIRE + HAZE + 'uniform vec3 uMud; uniform vec2 uMudShine;\n', far: 'hazeOf(-eye)',
  last: /* glsl */`
  {
    float away = length(vAt.xz), lies = tide(away), full = brim(away), over = vAt.y - lies + 0.006 * (texture2D(uNoise, vAt.xz * 3.1).g - 0.5), damp2 = smoothstep(0.058, 0.0, over - full + lies);
    // hers: bare black mud, its edge ragged; and what the water has left, still running with it
    vec4 slick = texture2D(uNoise, vAt.xz * 1.7 + 0.3); float hers = uHer > 0.0 ? smoothstep(uHer + 0.05, uHer - 0.09, away + 0.22 * (slick.g - 0.5) + 0.1 * (tuft.b - 0.5)) : 0.0, mud = max(hers, smoothstep(0.004, 0.03, full - lies) * smoothstep(0.012, -0.012, over - full + lies));
    if (mud > 0.0) {
      // smooth and slick, with a film of water still lying flat in its hollows: it shows the sky at a slant, the moon in long smears, and the jelly
      float lod = max(0.0, log2(far * 1.6)); vec4 lumps = textureLod(uNoise, vAt.xz * 2.9, lod + 1.0), grit = textureLod(uNoise, vAt.zx * 11.0, lod + 1.5); vec3 e = eye / far; vec4 ran = mix(textureLod(uNoise, vec2(atan(vAt.z, vAt.x) * ${f(9 / TAU)}, away * 0.45 + 0.14 * slick.g), lod), slick, smoothstep(1.1, 2.2, away)); float film = smoothstep(0.34, 0.7, ran.r * 0.55 + ran.g * 0.3 + lumps.g * 0.15);      // (ran: which way it ran off, to her)
      vec3 m = normalize(mix(normalize(vN), vec3(0.0, 1.0, 0.0), 0.25 + 0.5 * film) + (vec3(lumps.r - 0.5, 0.0, lumps.a - 0.5) * 0.45 + vec3(ran.g - 0.5, 0.0, ran.b - 0.5) * 0.3 + vec3(grit.r - 0.5, 0.0, grit.a - 0.5) * 0.3) * mix(1.0, 0.5, film)), r = reflect(-e, m); r.y = abs(r.y);
      col = mix(col, uMud * 1.6 * L / (0.7 + L) * (0.5 + 0.6 * lumps.g + 0.4 * grit.g) * (1.0 - 0.35 * film), mud * mix(0.85, 1.0, hers)); damp2 *= 1.0 - 0.8 * mud; ground.a *= 1.0 - 0.85 * hers;
      col += (hazeOf(r) + uSky * 0.12) * uMudShine.x * mud * (0.19 + 0.81 * pow(1.0 - max(0.0, dot(m, e)), 4.0)) * mix(0.4, 1.7, film);
      col += (moon * mix(0.03, 0.13, film) * uMudShine.y * pow(max(0.0, dot(m, normalize(uMoonDir + e))), 34.0) + uJellyColor * uJellyLight / (d2 + uJellySoft.x) * 0.6 * uMudShine.y * pow(max(0.0, dot(m, normalize(j * inversesqrt(d2 + 1e-6) + e))), 30.0)) * mud;
    }
    vec4 way = waysAt(vAt.xz); float bad = sourAt(way.b + 0.08) * step(vAt.y, 0.25);
    col *= mix(vec3(1.0), vec3(0.42, 0.4, 0.4), damp2);
    // Old high-water stain stays put as the tide falls. Keep the active acid edge bright.
    float mark = vAt.y - full + 0.012 * (slick.r - 0.5) + 0.006 * (tuft.g - 0.5);
    float residue = (1.0 - smoothstep(0.007, 0.032, abs(mark - 0.023))) * smoothstep(0.3, 0.68, slick.g);
    col = mix(col, uMud * L * (1.3 + tuft.b), residue * uSurface.z * (1.0 - bad));
    col += uSky * (0.16 * uSurface.x * damp2 * slick.g) + moon * 0.28 * damp2 * pow(max(0.0, dot(normalize(n + vec3(0.0, 0.6, 0.0)), normalize(uMoonDir + eye / far))), 24.0);
    keeps = max(keeps, bad); col += uSour * uEmit * bad * (0.55 * exp(-max(0.0, over) * 95.0) + 0.05 * exp(-max(0.0, over) * 22.0)) * (0.65 + 0.7 * texture2D(uNoise, vAt.xz * 1.9 + uT * 0.02).g);
  }`,
};

// which way the water drifts, how sour it is and how much lives in it, once a square
function waysMap(land, foot) {
  const d = new Uint8Array(N * N * 4), n = noise(rng(land.seed + 21)), flow = new Float32Array(N * N * 2), R = land.river;
  for (let k = 0; k < N * N; k++) {
    const x = (k % N + 0.5) * CELL - HALF, z = (((k / N) | 0) + 0.5) * CELL - HALF, far = Math.hypot(x, z) || 1;
    let near = 0.36, best = -1;
    for (let i = 0; i < R.length; i += 2) if (R[i].y < 0.1) { const q = Math.hypot(R[i].x - x, R[i].z - z); if (q < near) { near = q; best = i; } }
    // down the river; round her in the pool she lies in; and a slow drift towards her everywhere else
    let fx = -x / far * 0.1 + 0.12 * n(x / 0.7, z / 0.7), fz = -z / far * 0.1 + 0.12 * n(x / 0.7 + 30, z / 0.7);
    if (best >= 0) { const a = R[Math.max(0, best - 2)], b = R[Math.min(R.length - 1, best + 2)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, k = smooth(0.36, 0.1, near) * 0.85; fx += (b.x - a.x) / l * k; fz += (b.z - a.z) / l * k; }
    // and out from under the fall, every way at once
    const fx0 = x - foot.x, fz0 = z - foot.y, away = Math.hypot(fx0, fz0), out = smooth(0.62, 0.12, away); fx += (fx0 / (away + 0.03) * 1.2 - fx) * out; fz += (fz0 / (away + 0.03) * 1.2 - fz) * out;
    const ring = smooth(1.15, 0.8, far) * 0.4; fx += -z / far * ring; fz += x / far * ring;
    flow[k * 2] = fx; flow[k * 2 + 1] = fz;
    const H = land.home, young = smooth(2.4, 0.9, Math.hypot(x - H.sx * 2.6, z - H.sz * 2.6));   // (the jungle's own water is still clear where it falls in)
    d[k * 4] = 127.5 + 127 * Math.max(-1, Math.min(1, fx)); d[k * 4 + 1] = 127.5 + 127 * Math.max(-1, Math.min(1, fz));
    d[k * 4 + 2] = 255 * land.sourMap[k];
    d[k * 4 + 3] = 255 * Math.min(1, 0.12 + 0.75 * young + 0.6 * smooth(0.3, 0.05, near) + 0.35 * smooth(1.2, 0.8, far)) * (1 - land.sourMap[k]);
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// what every shader of the bog shares besides the jungle's own (jungleUniforms): put in the same object, before any material is made of it
export function mireUniforms(land, height) {
  const F = fallsOf(land.river).at(-1), foot = new THREE.Vector4(F.end.x, F.end.z, F.end.dx * F.half, F.end.dz * F.half);   // (where the river lands: its middle, and which way it was going times half its width)
  return { uLand: { value: height }, uWays: { value: waysMap(land, foot) }, uFoot: { value: foot }, uSour: { value: lit('mire-sour', '#c9f227') },
    uFall: { value: new THREE.Vector4() }, uHer: { value: 0 }, uMud: { value: lit('mire-hush-mud', '#1d1a17') }, uMudShine: { value: new THREE.Vector2(...LOOK.nums('mire-hush-shine', [1, 1])) } };
}

const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vW; varying float vAir, vLies;
uniform vec3 uTea, uBlack, uSourDeep; uniform vec4 uFoot;
${SHARED}
${WATER}
${SKY}
${MIRE}
// a bubble that swells and bursts, one to a square: how it tilts the water (xy), and its lit edge
vec3 bubbles(vec2 p, float size, float often) {
  vec2 q = p / size, c = floor(q); vec4 r = fract(sin(vec4(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)), dot(c, vec2(57.3, 149.1)))) * 43758.5);
  float t = fract(uT / (3.0 + 4.0 * r.z) + r.w), on = step(r.x * 0.999, often), grow = smoothstep(0.0, 0.7, t) * (0.1 + 0.13 * r.y), burst = smoothstep(0.9, 0.93, t);
  vec2 d = fract(q) - 0.5 - (r.zy - 0.5) * 0.4; float l = length(d), R = mix(grow, grow + 0.24 * (t - 0.9) * 10.0, burst);
  float edge = smoothstep(0.05, 0.0, abs(l - R)) * (1.0 - burst * smoothstep(0.93, 1.0, t)) * on * smoothstep(0.02, 0.1, t);
  return vec3(d / (l + 1e-3) * step(l, R) * (1.0 - burst) * (l / (R + 1e-3)) * on, edge * (0.5 + 0.5 * burst + 0.4 * smoothstep(0.2, -0.6, d.y / (R + 1e-3))));
}
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vW.xz; float inside = step(max(abs(p.x), abs(p.y)), ${f(HALF - 0.05)}), near = distance(vW, uJ), away = distance(cameraPosition, vW);
  vec4 way = waysAt(p) * inside;
  float fine = texture2D(uNoise, p * 5.3).b - 0.5, deep = mix(0.2, vLies - bedAt(p) + 0.004 * fine, inside);
  if (deep < 0.0) discard;
  float sour = sourAt(way.b + 0.05 * fine);
  // it drifts: the same noise read twice, each carried off a little way and faded back in while the other is out
  float a0 = fract(uT * 0.16), a1 = fract(uT * 0.16 + 0.5), turn = abs(1.0 - 2.0 * a0); vec2 go = way.xy * mix(0.5, 0.22, sour);
  vec4 a = mix(texture2D(uNoise, (p - go * (a0 - 0.5)) * 0.9), texture2D(uNoise, (p - go * (a1 - 0.5)) * 0.9 + 0.37), turn), b = mix(texture2D(uNoise, (p - go * (a0 - 0.5)) * 2.7 + 0.2), texture2D(uNoise, (p - go * (a1 - 0.5)) * 2.7 + 0.61), turn);
  vec3 wave = rippleAt(p) * inside; float calm = exp(-away * 0.22), blow = sighAt(p) * inside;      // (blow: her deep breath going by)
  vec3 n = normalize(vec3((a.g - b.r) * 0.1 * calm + (b.g - 0.5) * 0.05 * calm - wave.x * 0.42, 1.0, (a.r - b.g) * 0.1 * calm + (b.a - 0.5) * 0.05 * calm - wave.y * 0.42) + blow * calm * vec3(b.r - 0.5, 0.0, b.a - 0.5) * 0.3);
  // where the river lands: it heaves, and carries its foam out in strings until the last of it comes apart
  vec2 from = p - uFoot.xy, along = normalize(vec2(-uFoot.w, uFoot.z)); float foam = 0.0, half_ = length(uFoot.zw) * 0.85, beat = distance(from, along * clamp(dot(from, along), -half_, half_)) + 0.2 * (a.r - 0.5) + 0.1 * (b.b - 0.5);
  if (beat < 0.45) {
    float k = smoothstep(0.45, 0.0, beat), boil = k * k * inside, lod = max(0.0, log2(away)); vec2 out_ = from / (length(from) + 0.02);
    vec4 f0 = textureLod(uNoise, (p - out_ * 0.2 * (a0 - 0.5)) * 6.1, lod), f1 = textureLod(uNoise, (p - out_ * 0.2 * (a1 - 0.5)) * 6.1 + 0.5, lod); vec2 f2 = mix(f0.rb, f1.rb, turn);
    float strings = 1.0 - abs(b.g - 0.5) * 5.0; foam = smoothstep(1.0 - 0.52 * boil, 1.25 - 0.4 * boil, f2.x * 0.75 + 0.45 * strings + 0.3 * boil) * (0.5 + 0.8 * f2.y);
    n = normalize(n + boil * vec3(f2.x - 0.5 + b.r - 0.5, 0.0, f2.y - 0.5 + a.g - 0.5) * 0.7);
  }
  // she drinks: it all runs to her, drawn out into long threads of foam, quicker and thinner the nearer it comes
  if (uFall.z > 0.0) {
    float d = length(p), lod = max(0.0, log2(away) + 0.6), turned = atan(p.y, p.x) * ${f(1 / TAU)}; vec2 q = vec2(0.05 * (a.r - 0.5) + 0.03 * sin(d * 5.0), d + uFall.w);
    vec4 s = textureLod(uNoise, vec2(turned * 17.0, 0.42) * vec2(1.0, q.y) + q.x, lod), s2 = textureLod(uNoise, vec2(turned * 41.0, 0.9) * vec2(1.0, q.y * 1.3) + q.x, lod); vec2 aside = vec2(-p.y, p.x) / (d + 0.05);
    float threads = smoothstep(0.055, 0.0, abs(s.g - 0.5)) * smoothstep(0.35, 0.65, s2.r) + 0.7 * smoothstep(0.63, 0.75, s2.b); foam = max(foam, threads * uFall.z * inside * 0.8 * (1.0 - 0.5 * sour));
    n = normalize(n + uFall.z * inside * vec3(aside.x, 0.0, aside.y) * (s.r - 0.5 + 0.7 * (s2.g - 0.5)) * 0.8);
  }
  vec3 fizz = vec3(0.0);
  if (sour > 0.02 && away < 2.6) { fizz = bubbles(p + 0.02 * vec2(a.r, b.r), 0.062, 0.5 + 0.5 * blow) + bubbles(p + 0.7, 0.027, 0.35 + 0.65 * blow) * vec3(1.0, 1.0, 0.8); fizz *= sour * smoothstep(0.006, 0.02, deep) * smoothstep(2.6, 1.8, away); n = normalize(n + vec3(fizz.x, 0.0, fizz.y) * 0.5); }
  vec3 v = normalize(cameraPosition - vW), r = reflect(-v, n); r.y = abs(r.y);
  // The drifting slick breaks up the reflected sky. Leave the acid's own colour clear.
  float slickness = uSurface.x * (1.0 - sour) * smoothstep(0.36, 0.63, a.g * 0.7 + b.r * 0.3);
  float look = max(0.22, abs(v.y)), facing = max(0.0, dot(n, v)), glance = mix(0.05 + 0.32 * slickness, 1.0, pow(1.0 - facing, 3.6));
  // what it swallows: clear brown tea over the shallows, black a finger down
  float take = 1.0 - exp(-deep / look * mix(26.0, 60.0, sour));
  vec3 light = uSky * 0.45 + uMoon * canopy(p) * 0.4 + uJellyColor * uJellyLight / (near * near + 0.006);
  vec4 w = texture2D(uWeave, onMap(p)) * inside;
  float lives = clamp(way.a + w.g * 1.2, 0.0, 1.0) * (1.0 - sour);
  vec3 body = mix(mix(uTea, uShoal, lives * 0.75), mix(uBlack, uDeep, lives * 0.7), smoothstep(0.004, 0.045, deep)) * light * (0.7 + 0.6 * a.r);
  // sour: oil and rot, marbled, folding slowly over itself
  vec2 fold = vec2(a.g, b.a) - 0.5; float vein = texture2D(uNoise, p * 1.25 + fold * 0.55 + uT * vec2(0.006, -0.004)).r, marble = smoothstep(0.055, 0.0, abs(vein - 0.5)) + 0.6 * smoothstep(0.035, 0.0, abs(vein - 0.62));
  vec3 rot = uSourDeep * light * (0.6 + 0.9 * vein) + uSour * uEmit * (0.02 + 0.13 * marble * (0.4 + b.g) + 0.05 * smoothstep(0.6, 0.8, b.b));
  vec3 c = mix(body, rot, sour) * take;
  // the mirror: the sky along the way the light comes off it, the lights round about, and the jelly
  vec3 glass = mix(skyAt(r), hazeOf(r), smoothstep(2.6, 6.0, away)) * glance * mix(1.0, 0.62, sour);
  vec2 off = r.xz / max(0.16, r.y); vec3 lamps = (texture2D(uGlowMap, onMap(p + off * 0.05)).rgb * 0.8 + texture2D(uGlowMap, onMap(p + off * 0.13)).rgb * 0.6 + texture2D(uGlowMap, onMap(p + off * 0.24)).rgb * 0.4) * inside;
  glass += lamps * uEmit * (0.12 + glance) * 1.3;
  vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vW; float miss = length(to - r * max(0.0, dot(to, r)));
  glass += uJellyColor * (smoothstep(0.05, 0.014, miss) * 0.4 + exp(-miss * 24.0) * 0.17) * (0.3 + glance);
  c = c * (1.0 - glance * 0.7) + glass;
  c = bankLight(c, deep, fine + 0.5, facing);
  // glints on the waves
  float lean = dot(n, normalize(v + normalize(to))), up = min(1.0, length(wave.xy) * 4.0);
  c *= 1.0 - 0.4 * smoothstep(0.0, 0.5, dot(wave.xy, normalize(p - uJ.xz + 1e-4)));
  c += uJellyColor * pow(max(0.0, lean), 60.0) * up * exp(-near * 3.5) * 0.5;
  // what lives in clean water wakes where it is stirred; and the edge of it, a thread of light
  float specks = smoothstep(0.6, 0.74, b.b) + 0.35 * smoothstep(0.5, 0.62, a.b), moved = min(1.0, length(wave.xy) * 1.3);
  float stir = w.a * 0.35 + 0.45 * moved + w.r * 0.9 + 0.2 * exp(-near * 12.0) + 0.05 * lives;
  c += uAlive * uEmit * (1.0 - 0.8 * w.b) * (1.0 - sour) * (stir * (0.08 + 0.65 * specks) * (0.35 + 0.65 * lives) + 0.05 * specks * lives * smoothstep(0.02, 0.06, deep) + smoothstep(0.007, 0.0, deep) * (0.05 + 0.35 * stir) * (0.3 + lives));
  c = mix(c, uFoam * (light * 0.85 + 0.03), clamp(foam, 0.0, 1.0) * 0.85);
  // the sour rim: always lit, brightest where the water ends
  float rim = exp(-deep * deep / 1.7e-5), hem = exp(-deep * 85.0);
  c += uSour * uEmit * sour * ((rim * 1.05 + hem * 0.3) * (0.6 + 0.8 * a.g) + fizz.z * 0.75 + moved * 0.25 * (0.3 + marble));
  keeps = max(sour, w.b * w.b); c = mix(c, c * vec3(0.4, 0.3, 0.45), w.b) + uCorrupt * uBlight * w.b * w.b * (0.05 + 0.3 * specks);
  // mist lies on it, thickest far off
  float fog = clamp(mistAt(vW, 0.0, inside > 0.5 ? texture2D(uGlowMap, onMap(p)).a : 0.7), 0.0, 1.0);
  c = mix(c, uMist * 0.8, fog * 0.75);
  float cover = max(max(max(take, glance), foam), max(fog, sour * hem)) * smoothstep(0.0, 0.0035, deep);
  c = mix(c, hazeOf(-v), vAir);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor *= mix(cover, 1.0, vAir);
}`;

export class Sheet {
  // shared: the jungle's uniforms with mireUniforms' and the sky's in them; ripples: jungle-water.js
  constructor(root, shared, ripples) {
    const at = [], ix = [], ROUND = 72, rings = [0, ...Array.from({ length: 34 }, (_, i) => 0.3 + i * 0.145), 6.5, 9, 14, 24];
    rings.forEach((r, i) => { for (let j = 0; j < ROUND; j++) { const a = (j + 0.5 * (i % 2)) / ROUND * TAU; at.push(Math.cos(a) * r, 0, Math.sin(a) * r); if (i) { const k = i * ROUND + j, o = i * ROUND + (j + 1) % ROUND; ix.push(k, k - ROUND, o, o, k - ROUND, o - ROUND); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix);
    const uniforms = { ...waterUniforms(shared, ripples), uTea: { value: lit('mire-water-tea', '#5a3d1f') }, uBlack: { value: lit('mire-water-black', '#07100f') }, uSourDeep: { value: lit('mire-sour-deep', '#4c5a12') } };
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'mire water', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vW; varying float vAir, vLies;
        ${SHARED}
        ${MIRE}
        void main() { float d = length(position.xz); vLies = tide(d) * step(d, 6.0); vW = vec3(position.x, vLies, position.z); vec4 mvPosition = viewMatrix * vec4(vW, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: FRAGMENT,
    }));
    m.name = 'mire water'; m.frustumCulled = false; m.renderOrder = -2; m.userData.noCollide = m.userData.noCameraFade = true;
    root.add(m);
  }
}

