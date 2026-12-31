// The Morrowstrand's water: one sea, from the wet sand in the middle out to the edge of the world.
//
//   Sea     the near sea: the ground's own squares wherever a wave can reach, lifted to where the swell has it (coast-swell.js), so it runs up the sand, thins out and
//           slides back, breaks on the teeth, and comes up the creeks. The rock pools are in the same mesh, each at a height of its own
//   Ocean   from the land's edge to the horizon: the same swell in plain ranks, and behind the way in the land going on
//
// What it looks like is worked out from how the light goes: what the bed sends back up through this much water, the sky in it along the way it comes off each slope, foam that is
// thick where a wave has just broken and tears into lace as it ages, and in the dark under all that the sea-fire: small living things that light up blue where the water is
// torn, and only there.
// Costs: two draws. No second look at the scene, nothing uploaded but Ripples' small picture.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { CELL, HALF, N } from './jungle-land.js';
import { leans } from './mire-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { RIPPLE } from './jungle-water.js';
import { LONG, PERIOD, SPEED, SWELL, TALL } from './coast-swell.js';
import { SKY } from './coast-horizon.js';

const f = (x) => x.toFixed(5), mid = (i) => (i + 0.5) * CELL - HALF, REACH = 0.15;      // (REACH: no wave comes up on ground higher than this, m)

// what the sea looks like at a point: needs vW (where), and gives colour and cover. `FAR` is the ocean's
const SURFACE = /* glsl */`
float loud = 0.0;      // how much of the long wave's front there is here: that stands out at full strength (uHush)
uniform vec3 uShoal, uDeepSea, uFoam, uFire; uniform vec4 uSeaLook;    // uSeaLook: how clear it is, how much foam, how much sea-fire, how rough
// a net of foam: lines where two drifting noises cross, wider the more there is (much: 0..1)
float laceAt(vec2 p, float much) { vec4 a = texture2D(uNoise, p * 2.3), b = texture2D(uNoise, p * 5.9 + 0.37); float web = min(abs(a.r + 0.35 * (b.g - 0.5) - 0.5), abs(a.g + 0.3 * (b.r - 0.5) - 0.5) * 1.1) * (1.0 + 0.9 * b.b), soft = fwidth(web); return smoothstep(0.02 + 0.2 * much + soft, 0.004 + 0.1 * much - soft, web) * smoothstep(0.0, 0.14, much) / (1.0 + 5.0 * soft); }
// p: where; deep: m of water; w: the swell there; g: how the swell tilts it; still: 1 for a rock pool. Gives the colour, and how much of the bed it hides
vec4 sea(vec3 at, float deep, vec4 w, vec2 g, float still, float far) {
  vec2 p = at.xz; vec3 eye = cameraPosition - at, v = normalize(eye); float near = distance(at, uJ), look = max(0.2, abs(v.y));
  vec4 weave = texture2D(uWeave, onMap(p));
  #ifdef FAR
    weave = vec4(0.0); vec3 wave = vec3(0.0);
  #else
    vec3 wave = rippleAt(p);
  #endif
  // small wind waves, two ranks of them going different ways; none in a pool or a lagoon
  float open_ = (1.0 - still) * smoothstep(0.002, 0.02, w.g), calm = smoothstep(9.0, 1.2, far);
  vec2 s1 = texture2D(uNoise, p * 0.83 + uT * vec2(0.021, 0.013)).ga - 0.5, s2 = texture2D(uNoise, p * 2.7 - uT * vec2(0.031, -0.024)).gb - 0.5, s3 = texture2D(uNoise, p * 0.17 + uT * vec2(0.006, 0.004)).ra - 0.5;
  vec2 rough = (s1 * 0.42 + s2 * 0.34 * calm + s3 * 0.3) * uSeaLook.w * (0.16 + 0.84 * open_) * smoothstep(0.0, 0.03, deep);
  vec3 n = normalize(vec3(rough.x - wave.x * 0.42 - g.x, 1.0, rough.y - wave.y * 0.42 - g.y)), r = reflect(-v, n); r.y = abs(r.y);
  float facing = clamp(dot(n, v), 0.0, 1.0), glance = 0.03 + 0.97 * pow(1.0 - facing, 4.6);
  // what it takes of the light: red first, so the shallows are glass, then sea green, then the dark
  vec3 take = 1.0 - exp(-deep / look * uSeaLook.x * vec3(2.1, 1.0, 0.82)); float hide = dot(take, vec3(0.3, 0.4, 0.3));
  vec3 light = uSky * 0.62 + uMoon * 0.42 + uJellyColor * uJellyLight / (near * near + uJellySoft.x + 0.002);
  vec3 body = mix(uShoal, uDeepSea, smoothstep(0.015, 0.2, deep)) * light * take;
  // the light comes through a wave's back as it stands up, and through the thin of its crest
  float stands = clamp(length(g) * 2.2, 0.0, 1.0) * open_; body += uShoal * uMoon * stands * (0.35 + 0.65 * max(0.0, dot(-v.xz, uSunWay))) * 0.55;
  // light bent on to the bed: a slow net of it
  vec2 low = p - v.xz / look * deep * 0.72; float net = smoothstep(0.07, 0.0, abs(texture2D(uNoise, low * 1.9 + uT * vec2(0.017, 0.01)).r - texture2D(uNoise, low * 1.9 - uT * vec2(0.012, -0.015) + 0.37).g));
  body += light * uShoal * net * exp(-deep * 13.0) * smoothstep(0.003, 0.02, deep) * 0.4;
  // the sky in it, along the way the light comes off each slope, and the jelly
  vec3 glass = skyAt(r); vec3 to = uJ + vec3(0.0, 0.05, 0.0) - at; float miss = length(to - r * max(0.0, dot(to, r)));
  vec3 col = body * (1.0 - glance) + glass * glance + uJellyColor * (smoothstep(0.05, 0.012, miss) * 0.36 + exp(-miss * 25.0) * 0.15) * (0.3 + glance);
  col *= 1.0 - 0.35 * smoothstep(0.0, 0.5, dot(wave.xy, normalize(p - uJ.xz + 1e-4)));
  col += uJellyColor * pow(max(0.0, dot(n, normalize(v + normalize(to)))), 60.0) * min(1.0, length(wave.xy) * 4.0) * exp(-near * 3.5) * 0.5;
  // foam: on the crest as it goes over, torn into lace behind it, and along the edge of the wash
  float f_ = (uSea - w.r) / ${f(PERIOD)}, x = fract(f_), strong = ownWave(floor(f_)), age = x * ${f(PERIOD)}; vec2 drift = p + 0.02 * vec2(sin(uT * 0.4 + p.y * 5.0), cos(uT * 0.33 + p.x * 5.0)) - normalize(g + 1e-5) * age * 0.012;
  float sand = smoothstep(-0.14, 0.0, w.a), crest = w.b * strong * (exp(-age * 2.6) + 0.9 * exp((x - 1.0) * 34.0)) * (1.0 - sand * smoothstep(0.0035, 0.009, deep)),      // (up the sand only its lip is white)
    behind = w.b * strong * exp(-age * 0.55) * (1.0 - still), edge = smoothstep(0.013, 0.002, deep) * open_ * smoothstep(-0.5, -0.1, w.a), blaze = 0.0;
  // (the long wave's front, where the bed is near enough to break it: white water all through, torn along both sides, and blue with sea-fire)
  if (uLong.y > 0.0) { vec2 l = longAt(); float s = l.x + 0.3 * (texture2D(uNoise, p * 1.7).r - 0.5) + 0.12 * (s2.y + 0.5), c = (s - 0.05) / (s < 0.05 ? 0.13 : 0.26), quiet = 1.0 - hushAt(); l.y *= (1.0 - still) * smoothstep(0.34, 0.12, deep);
    crest = crest * quiet + l.y * exp(-c * c) * (0.62 + 0.8 * texture2D(uNoise, p * 3.1 + 0.2).g); blaze = l.y * smoothstep(-0.5, -0.05, s) * exp(-max(0.0, s) * 1.6); loud = l.y * smoothstep(-0.5, -0.05, s) * exp(-max(0.0, s) * 0.8);
    behind = max(behind * quiet, l.y * smoothstep(0.0, 0.25, s) * exp(-max(0.0, s) * 0.8) * 0.85); edge = max(edge, smoothstep(0.013, 0.002, deep) * l.y * smoothstep(-0.2, 0.1, s) * smoothstep(5.0, 3.0, s)); }
  float much = clamp(uSeaLook.y * (behind * 0.95 + edge * 0.55), 0.0, 1.0), froth = texture2D(uNoise, p * 13.0 + uT * 0.03).b * 0.6 + texture2D(uNoise, p * 31.0).g * 0.4;
  float foam = max(laceAt(drift, much) * (0.35 + 0.6 * much), smoothstep(0.25, 0.8, crest * uSeaLook.y + 0.7 * (froth - 0.5)) * mix(0.95, 0.15 + 0.8 * laceAt(drift * 1.7, 0.55), sand)) * smoothstep(0.0, 0.0022, deep);
  if (blaze > 0.0) { vec3 to = uJ + vec3(0.0, 0.05, 0.0) - at; foam *= 1.0 - 0.6 * smoothstep(0.13, 0.05, length(cross(to, v))) * step(0.0, -dot(to, v)); }      // (thinner before the jelly, so the wave hides no one)
  col = mix(col, uFoam * (light * 0.8 + 0.02) * (0.72 + 0.5 * froth) * (1.0 - 0.25 * blaze), foam);
  // the sea-fire: where it is torn. A bug fouls it, and it goes out
  vec4 c = texture2D(uNoise, p * 8.7 + uT * vec2(0.006, -0.004)), c2 = texture2D(uNoise, p * 21.0); float specks = smoothstep(0.56, 0.74, c.b * 0.6 + c2.g * 0.4), lit_ = 1.0 - 0.85 * weave.b;
  float torn = crest * (0.3 + 0.7 * c.r) + 0.3 * edge * exp(-age * 0.8) + 0.9 * blaze, stir = min(1.0, length(wave.xy) * 1.4) * 0.5 + weave.r * 0.7 + weave.a * 0.22 * smoothstep(0.004, 0.02, deep);
  col += uFire * uEmit * uSeaLook.z * lit_ * (torn * (0.16 + 0.85 * specks) + stir * (0.05 + 0.8 * specks) + 0.035 * specks * smoothstep(0.03, 0.12, deep) * (1.0 - still));
  col = mix(col, col * 0.62, weave.b * 0.8) + uCorrupt * uBlight * weave.b * weave.b * (0.05 + 0.3 * specks); keeps = max(keeps, weave.b * weave.b * 1.6);
  return vec4(col, clamp(max(max(hide, glance), foam), 0.0, 1.0));
}
`;

const PARS = `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vW; varying float vStill;
uniform highp sampler2D uLand;
${SHARED}
${RIPPLE}
${SKY}
${SWELL}
${SURFACE}
// the air before the open sea: past the land it thickens far more slowly
float seaAir(float far) { return 1.0 - (1.0 - hazeAt(min(far, 4.5))) * exp(-max(0.0, far - 4.5) * 0.028); }
// how far from the middle a place is (m, along whichever side is nearest)
float outward(vec2 p) { return max(abs(p.x), abs(p.y)); }`;

const NEAR = /* glsl */`${PARS}
// the ground's height, drawn through its squares as a curve (a plain look-up is a plane in each, and the water's edge on it a string of straight lines)
float bedAt(vec2 p) {
  vec2 t = onMap(p) * ${f(N)} - 0.5, f = fract(t), u = 1.0 - f; t += 0.5 - f; vec2 a = u * u * u / 6.0, d = f * f * f / 6.0, b = 0.6666667 - 0.5 * f * f * (2.0 - f), lo = a + b, hi = 1.0 - lo, l = (t + b / lo - 1.0) / ${f(N)}, h = (t + d / hi + 1.0) / ${f(N)};
  return lo.y * (lo.x * texture2D(uLand, l).r + hi.x * texture2D(uLand, vec2(h.x, l.y)).r) + hi.y * (lo.x * texture2D(uLand, vec2(l.x, h.y)).r + hi.x * texture2D(uLand, h).r);
}
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vW.xz; vec4 w = swellAt(p); float still = step(-0.5, vStill), far = distance(cameraPosition, vW), bed = bedAt(p);
  float level = still > 0.5 ? vStill : seaAt(w); vec2 g = vec2(0.0);
  if (still < 0.5) { const float e = 0.022; g = vec2(seaAt(swellAt(p + vec2(e, 0.0))), seaAt(swellAt(p + vec2(0.0, e)))) - level; g = g / e * smoothstep(0.02, -0.12, w.a); }
  float deep = level - bed + (0.002 + 0.014 * hushAt() * smoothstep(0.02, 0.04, bed)) * (texture2D(uNoise, p * 6.1).g - 0.5); if (deep < 0.0) discard;
  float open_ = smoothstep(${f(HALF - 0.7)} + 0.5 * (texture2D(uNoise, p * 0.31).g - 0.5), ${f(HALF - 0.06)}, outward(p)) * smoothstep(0.03, 0.1, deep);      // (toward the map's edge it goes over into the ocean, which has no bed)
  vec4 c = sea(vec3(p.x, level, p.y), mix(deep, max(deep, 0.3), open_), w, g, still, far);
  c.a *= smoothstep(0.0, 0.0035, deep); float fog = clamp(mistAt(vW, 0.0, texture2D(uGlowMap, onMap(p)).a), 0.0, 1.0); c.rgb = mix(c.rgb, uMist * 0.8, fog * 0.6); c.a = max(c.a, fog * smoothstep(0.0, 0.004, deep) * 0.6);
  float air = mix(hazeAt(far, 0.0), seaAir(far), open_), quiet = mix(hazeAt(far, uHush * (1.0 - loud)), air, open_); gl_FragColor = vec4(mix(c.rgb, hazeOf(vW - cameraPosition), quiet), 1.0);      // (quiet: its own colour sits back from a fight; what is down in it is hidden no more for that)
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor *= mix(c.a, 1.0, air * step(0.0035, deep));
}`;

// the ocean: the same, over deep water; and past the land's edge on the side of the old cliff, the land going on: dune behind dune
const FAR = /* glsl */`#define FAR
${PARS}
uniform vec4 uSide; uniform vec3 uSandA, uSandB; uniform vec2 uWay; uniform float uFrom;
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vW.xz; float far = distance(cameraPosition, vW), T = (dot(p, uWay) + uFrom) / ${f(SPEED)}, up = dot(p, uSide.xy), along = dot(p, uSide.zw);
  vec4 big = texture2D(uNoise, p * 0.043), small = texture2D(uNoise, p * 0.31);
  float inland = up - 4.6 - 0.5 * max(0.0, abs(along) - 4.0) + 2.2 * (big.r - 0.5) + 0.5 * (small.g - 0.5), off = max(0.0, -inland);
  float gone = smoothstep(4.4, 5.4, outward(p)); T += gone * 1.6 * (texture2D(uNoise, p * 0.07).r - 0.5); float beach = exp(-off * 1.1); vec4 w = vec4(T, ${f(TALL)} * (1.0 + gone * 0.4 * (big.g - 0.5)), beach * 0.8, -1.0 - off); surge = vec2(T * ${f(LONG.pace)}, 1.0);
  const float e = 0.05; vec2 g = uWay * (seaAt(w + vec4(e / ${f(SPEED)}, 0.0, 0.0, 0.0)) - seaAt(w)) / e * smoothstep(26.0, 4.0, far);
  vec3 col = sea(vW, 0.3 + off, w, g, 0.0, far).rgb;
  if (inland > -0.3) {
    float ridge = fract(inland * 0.21 + 1.7 * (big.g - 0.5) + 0.12 * (small.r - 0.5)), lee = smoothstep(0.62, 0.72, ridge) * (1.0 - smoothstep(0.86, 1.0, ridge)), wet = smoothstep(0.5, 0.0, inland);      // (their steep sides are to the land, away from the light: long dark bands, one behind another)
    vec3 n = normalize(vec3((small.g - 0.5) * 1.1 + (big.r - 0.5) * 1.6, 1.0, (small.a - 0.5) * 1.1 + (big.a - 0.5) * 1.6));
    vec3 land = mix(uSandA, uSandB, clamp(0.5 + (small.b - 0.5) * 0.8 + 0.4 * (big.g - 0.5) + 0.5 * smoothstep(0.1, 0.62, ridge), 0.0, 1.0)) * (1.0 - 0.45 * wet) * (1.0 - 0.6 * lee * smoothstep(0.8, 2.5, inland)) * (mix(uUnder, uSky, 0.8) * uNight + uMoon * max(0.0, dot(n, uMoonDir)));
    col = mix(col, land, smoothstep(-0.02, 0.05, inland - 0.1 * sin(uSea * ${f(Math.PI * 2 / PERIOD)} + along * 1.3)));
  }
  float air = seaAir(far);
  gl_FragColor = vec4(mix(col, hazeOf(vW - cameraPosition), air), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const seaUniforms = (shared, ripples, swell) => Object.assign(shared, swell.uniforms, { uRipple: { value: ripples.texture }, uSheet: { value: ripples.middle }, uShoal: { value: lit('coast-sea-shoal', '#4f8f96') }, uDeepSea: { value: lit('coast-sea-deep', '#0d2238') }, uFoam: { value: lit('coast-sea-foam', '#d6dde6') }, uFire: { value: lit('coast-sea-fire', '#3f8fe8') }, uSeaLook: { value: new THREE.Vector4(...LOOK.nums('coast-sea-look', [9, 0.9, 0.7, 1])) } });

export class Sea {
  // shared: every uniform of the coast (seaUniforms' in them)
  constructor(root, shared, land, swell) {
    const { H, W } = land, at = [], still = [], ix = [], id = new Int32Array(N * N).fill(-1);
    const may = (k) => W[k] > -1 || (H[k] < REACH && swell.A[k] * 1.02 + 0.005 > H[k]) || H[k] < LONG.high + 0.006;      // (the last: the long wave)
    const put = (k) => { if (id[k] < 0) { id[k] = at.length / 3; at.push(mid(k % N), H[k], mid((k / N) | 0)); let y = -1; for (const q of [k, k + 1, k - 1, k + N, k - N, k + N + 1, k + N - 1, k - N + 1, k - N - 1]) if (W[q] > 0.001) y = Math.max(y, W[q]); still.push(y); } return id[k]; };
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const k = j * N + i, four = [k, k + N, k + 1, k + N + 1]; if (!four.some(may)) continue; const [a, b, c, d] = four.map(put); ix.push(...(leans(H, k) ? [a, b, d, a, d, c] : [a, b, c, c, b, d])); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aStill', new THREE.Float32BufferAttribute(still, 1)); g.setIndex(ix); this.triangles = ix.length / 3;
    const more = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, transparent: true, depthWrite: false };
    this.mesh = this.add(root, g, 'coast sea', -2, new THREE.ShaderMaterial({ name: 'coast sea', ...more, uniforms: shared, fragmentShader: NEAR,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute float aStill; varying vec3 vW; varying float vStill;
        ${SHARED}
        ${SWELL}
        void main() { vStill = aStill; float level = aStill > -0.5 ? aStill : seaAt(swellAt(position.xz)); vW = vec3(position.x, max(level, position.y + 0.0016), position.z); vec4 mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }` }));
    // the ocean: square rings, each wider than the last
    const E = HALF - CELL / 2, rings = 22, M = 48, pos = [], tri = [];
    for (let q = 0; q <= rings; q++) { const r = E - 0.02 + (Math.exp(q / rings * 3.4) - 1) * 2.1; for (let s = 0; s < 4 * M; s++) { const u = (s % M) / M * 2 - 1, k = (s / M) | 0, [x, z] = [[u, -1], [1, u], [-u, 1], [-1, -u]][k], round = smoothRing(q / rings), l = Math.hypot(x, z); pos.push(r * x * (1 + (1 / l - 1) * round), 0, r * z * (1 + (1 / l - 1) * round)); if (q < rings) { const a = q * 4 * M + s, b = q * 4 * M + (s + 1) % (4 * M); tri.push(a, b, a + 4 * M, b, b + 4 * M, a + 4 * M); } } }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(tri);
    const { way } = swell, look = { uSide: { value: new THREE.Vector4(...land.m, ...land.b) }, uSandA: { value: lit('coast-sand-low', '#6d6762') }, uSandB: { value: lit('coast-sand', '#a89d8e') }, uWay: { value: new THREE.Vector2(way.x, way.z) }, uFrom: { value: HALF * (Math.abs(way.x) + Math.abs(way.z)) } };
    this.ocean = this.add(root, o, 'coast ocean', -3, new THREE.ShaderMaterial({ name: 'coast ocean', side: THREE.DoubleSide, uniforms: Object.assign({}, shared, look), fragmentShader: FAR,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vW; varying float vStill; uniform vec2 uWay; uniform float uFrom;
        ${SHARED}
        ${SWELL}
        void main() { vStill = -1.0; vec2 p = position.xz; float out_ = max(abs(p.x), abs(p.y)), T = (dot(p, uWay) + uFrom) / ${f(SPEED)} + 1.6 * (texture2D(uNoise, p * 0.07).r - 0.5) * smoothstep(4.4, 5.4, out_); surge = vec2(T * ${f(LONG.pace)}, 1.0); vW = vec3(p.x, seaAt(vec4(T, ${f(TALL)}, 0.0, -1.0)) * smoothstep(9.0, 5.0, out_) - 0.004, p.y); vec4 mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }` }));
  }
  add(root, geometry, name, order, material) { const m = new THREE.Mesh(geometry, material); m.name = name; m.frustumCulled = false; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); return m; }
}
const smoothRing = (u) => Math.min(1, u * 1.6);
