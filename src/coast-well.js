// The Morrowstrand's Well: the hole in the middle, where the sea lets go. A wide flat of wet sand holds the sky, and in it is a shaft that goes down out of
// sight, lit from far below. What is left of the sea's light comes up it, and with it, slowly, a few of the Loosed: small pale jellies that were sent here once, as
// the player was, and are fighting nothing any more. At the top the light leaves the water as mist, and the mist goes inland, to be the jungle's rain.
//
// The hole is not in the ground, which is flat there: it is one disc of water that works out, for each pixel, where a look bent down through the surface would meet the
// shaft's wall, the lights in it or the dark. So nothing falls in, a bug can cross it, and it costs one draw. Two more: the mist, and the lights that go up in it.
// Each Elite that lets go sends one long breath of light up it, and there is a third more in it from then on (`uDawn`).
import * as THREE from 'three';
import { LOOK } from './look.js';
import { rng } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { RIPPLE } from './jungle-water.js';
import { SWELL } from './coast-swell.js';
import { SKY } from './coast-horizon.js';
import { WELL } from './coast-land.js';

const TAU = Math.PI * 2, LOOSED = 6, WISPS = 22, SPARKS = 54, OUT = WELL * 1.5, BREATH = 7, f = (x) => x.toFixed(4);   // (BREATH: s one takes to come up)
const premultiplied = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, transparent: true, depthWrite: false };

const PARS = `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vW;
uniform vec3 uSandA, uDeepLight, uLoosed; uniform float uBreath, uWell;
${SHARED}
${RIPPLE}
${SKY}
${SWELL}`;

const WATER = /* glsl */`${PARS}
float dots(vec2 q, float n) { vec2 c = floor(q), o = fract(q) - 0.5; c.x = mod(c.x, n); vec3 h = fract(sin(vec3(dot(c, vec2(12.99, 78.23)), dot(c, vec2(39.35, 11.14)), dot(c, vec2(73.16, 52.24)))) * 43758.545); return smoothstep(0.16, 0.0, length(o - (h.xy - 0.5) * 0.6)) * step(0.72, h.z) * (0.4 + 0.6 * h.x); }
// the shaft's wall at this height round it: no two sides alike, and it opens out as it goes down
float wide(float a, float y) { vec2 c = vec2(cos(a), sin(a)); return ${f(WELL)} * (1.0 + 0.34 * (texture2D(uNoise, c * 0.11 + 0.3).r - 0.5) + smoothstep(0.0, -0.12, y) * (0.3 * (texture2D(uNoise, c * 0.09 + vec2(0.0, y * 0.3)).g - 0.5) + 0.05 * sin(y * 38.0 + 3.0 * texture2D(uNoise, c * 0.1).r)) - 0.1 * y); }
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vW.xz; vec3 eye = cameraPosition - vW; float far = length(eye); vec3 v = eye / far; vec4 weave = texture2D(uWeave, onMap(p));
  float a = atan(p.y, p.x), r = length(p), rim = wide(a, 0.0), in_ = smoothstep(rim + 0.075, rim - 0.03, r + 0.03 * (texture2D(uNoise, p * 2.3).g - 0.5) + 0.6 * (1.0 - uWell)); if (in_ < 0.004) discard;      // (uWell: how far open it is. The sand closes over it from the rim)
  // the water comes up in the middle of it and slides off outward: slow low domes of it
  vec2 out_ = p / max(r, 0.02); vec3 wave = rippleAt(p); vec4 w1 = texture2D(uNoise, p * 0.9 - out_ * uT * 0.016), w2 = texture2D(uNoise, p * 2.6 - out_ * uT * 0.03);
  vec2 tilt = (w1.ga - 0.5) * 0.17 + (w2.gb - 0.5) * 0.11 + wave.xy * 0.4; vec3 n = normalize(vec3(-tilt.x, 1.0, -tilt.y)), d = refract(-v, n, 0.752);
  // where that look goes: a step at a time to the wall, then the last step again, finer
  vec3 at = vec3(p.x, 0.0, p.y); float go = 0.0, was = 0.0; bool hit = false;
  for (int i = 0; i < 14; i++) { was = go; go += 0.035 + go * 0.24; vec3 q = at + d * go; if (length(q.xz) > wide(atan(q.z, q.x), q.y)) { hit = true; break; } }
  if (hit) for (int i = 0; i < 4; i++) { float mid = 0.5 * (was + go); vec3 q = at + d * mid; if (length(q.xz) > wide(atan(q.z, q.x), q.y)) go = mid; else was = mid; }
  vec3 q = at + d * go; float down = -q.y, b = atan(q.z, q.x), breath = exp(-pow2((down - 2.6 * (1.0 - uBreath)) * 1.9)) * step(0.001, uBreath) * (1.0 - uBreath * 0.6);
  // the wall: beds of packed sand, darker and wetter as it goes down, runnels in it, ledges that hold a little light. Lit from above for a hand's breadth, and from below for ever
  vec2 ring = q.xz * 1.9; float bed = down * 11.0 + 1.8 * texture2D(uNoise, ring * 0.12 + down * 0.1).r, seam = smoothstep(0.0, 0.3, fract(bed)) * smoothstep(1.0, 0.7, fract(bed)), own_ = fract(sin(floor(bed) * 12.99) * 43758.5); vec4 grit = texture2D(uNoise, ring + vec2(0.0, down * 2.1)), run = texture2D(uNoise, ring * 0.9 + vec2(down * 0.12, 0.4));
  vec3 day = uSky * 0.62 + uMoon * (0.15 + 0.5 * max(0.0, dot(normalize(q.xz), -uSunWay))), deep = uDeepLight * uEmit * (0.3 + 0.3 * uDawn);
  vec3 col = uSandA * (0.35 + 0.4 * own_ + 0.5 * grit.g) * (0.35 + 0.65 * seam) * (0.6 + 0.6 * smoothstep(0.35, 0.6, run.g)) * (day * 1.3 * exp(-down * 4.4) + deep * 0.9 * smoothstep(0.15, 1.6, down) + deep * breath * 1.2 + uJellyColor * uJellyLight * 1.3 / (dot(uJ - q, uJ - q) + 0.03));
  col += deep * (1.0 - seam) * smoothstep(0.56, 0.72, grit.b) * smoothstep(0.08, 0.7, down) * 0.3;
  // how much water that look has been through: it ends in the light at the bottom, brightest straight down
  float under = 1.0 - exp(-go * go * 0.85 - go * 0.12), straight = smoothstep(0.35, 0.95, -d.y); vec3 below = deep * (0.22 + 0.55 * straight * straight + 0.5 * breath) + uDeepLight * 0.02;
  // slow shafts of it, standing in the water
  float beam = texture2D(uNoise, (p + d.xz * 0.9) * 0.45 + uT * vec2(0.006, 0.004)).r * 0.65 + texture2D(uNoise, (p + d.xz * 0.6) * 1.1 - uT * 0.007).g * 0.35; below *= 0.5 + 1.1 * smoothstep(0.38, 0.68, beam); col = mix(col, below, hit ? under : 1.0);
  // motes coming up, near and deep
  for (int i = 0; i < 3; i++) { float R = ${f(WELL)} * (0.34 + 0.24 * float(i)), A = dot(d.xz, d.xz), B = dot(p, d.xz), t = (-B + sqrt(max(0.0, B * B - A * (r * r - R * R)))) / max(A, 1e-4); if (t > go || t <= 0.0) continue; vec3 m = at + d * t; float y = m.y - uT * (0.035 + 0.012 * float(i)); col += (uDeepLight * 0.6 + uSky * 0.3) * uEmit * dots(vec2((atan(m.z, m.x) * 0.15915 + 0.5) * (14.0 + 9.0 * float(i)), y * 15.0 + float(i) * 3.7), 14.0 + 9.0 * float(i)) * smoothstep(0.35, 0.8, abs(dot(normalize(m.xz), normalize(d.xz + 1e-5)))) * exp(-t * 1.3) * 0.7; }
  // the Loosed: bells seen through the water, each a dome with a pale rim, its strands trailing under it. They rise as they pulse, and thin out near the top
  for (int i = 0; i < ${LOOSED}; i++) {
    float k = float(i), own = fract(k * 0.618034 + 0.21), T = uT * (0.021 + 0.008 * own) + own * 7.0, s = fract(T), turn = own * 40.0 + floor(T) * 2.4 + uT * 0.05 * (own - 0.4), beat = sin(uT * (1.5 + own) + k * 2.0), size = 0.036 + 0.018 * own;
    if (own > 0.35 + 0.65 * uDawn && i > 2) continue;
    vec3 c = vec3(cos(turn) * ${f(WELL * 0.55)} * (0.3 + 0.7 * own), -1.9 + 1.78 * s + 0.012 * beat, sin(turn) * ${f(WELL * 0.55)} * (0.3 + 0.7 * own)), to = c - at; float t = dot(to, d); if (t < 0.0 || t > go + 0.1) continue;
    vec3 off = at + d * t - c, side = normalize(cross(d, vec3(0.0, 1.0, 0.0)) + 1e-4), up = cross(side, d); vec2 e = vec2(dot(off, side), dot(off, up)) / size; e.x /= 1.0 + 0.13 * beat; e.y /= 0.86 - 0.1 * beat; float l = length(e), th = atan(e.y, e.x), dome = smoothstep(1.0, 0.8, l + 0.018 * sin(th * 16.0));
    vec2 four = abs(vec2(e.x + e.y, e.x - e.y)) * 0.7071; float loop_ = smoothstep(0.1, 0.0, abs(length((four.x > four.y ? vec2(four.x - 0.36, four.y) : vec2(four.y - 0.36, four.x)) * vec2(1.0, 0.8)) - 0.17));      // (the four rings a moon jelly has in it)
    float body = dome * (0.1 + 0.3 * smoothstep(0.35, 1.0, l) + 0.16 * loop_ + 0.08 * smoothstep(0.2, 1.0, sin(th * 32.0)) * smoothstep(0.4, 0.8, l)), tail = smoothstep(0.7, 0.0, abs(e.x + 0.15 * sin(e.y * 2.0 + uT * 0.9 + k))) * smoothstep(-3.4, -0.8, e.y) * smoothstep(-0.3, -0.9, e.y) * (0.5 + 0.5 * sin(e.x * 17.0 + 1.6 * sin(e.y * 1.4 + uT * 0.7))) * 0.3;
    col += uLoosed * uEmit * (body + tail) * exp(-t * 1.35) * smoothstep(0.0, 0.25, s) * smoothstep(1.0, 0.86, s) * 0.5;
  }
  // the sky lies on it, more the lower you look across it, and the jelly; a bug's tread dulls it
  float glance = 0.025 + 0.975 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.8); vec3 back = reflect(-v, n); back.y = abs(back.y); col = col * (1.0 - glance) + skyAt(back) * glance;
  vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vW; float miss = length(to - back * max(0.0, dot(to, back))); col += uJellyColor * (smoothstep(0.05, 0.012, miss) * 0.3 + exp(-miss * 25.0) * 0.12) * (0.3 + glance);
  col *= 1.0 - 0.4 * weave.b; col += uDeepLight * uEmit * (weave.r * 0.12 + 0.3 * smoothstep(0.35, 1.0, length(wave.xy)) * 0.5);
  float fog = clamp(mistAt(vW, 0.0, texture2D(uGlowMap, onMap(p)).a), 0.0, 1.0); col = mix(col, uMist * 0.8 + uDeepLight * 0.06, fog * 0.5);
  // the lip: the sand goes under, and the light of the deep comes through the last of it
  float air = hazeAt(far); gl_FragColor = vec4(mix(col, hazeOf(-v), air), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor *= in_;
}`;

const LIFT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aOwn; varying vec2 vAt; varying vec3 vW; varying float vGo, vOwn; uniform vec2 uInland; uniform float uBreath;
${SHARED}
${SKY}`;

// the mist: soft cards that stand up off the water, turn about each other, lean inland and are gone. aOwn: where it starts (turn, out), its own time, its size
const MIST_V = /* glsl */`${LIFT}
void main() {
  float T = uT * (0.045 + 0.02 * fract(aOwn.z * 7.0)) + aOwn.z * 9.0; vGo = fract(T); vOwn = fract(aOwn.z * 13.7 + floor(T) * 0.618); float a = aOwn.x + vGo * 1.5 + floor(T) * 2.4, r = aOwn.y * (1.0 - 0.35 * vGo), y = 0.02 + 0.95 * vGo * (0.55 + 0.45 * vOwn);
  vec3 c = vec3(cos(a) * r, y, sin(a) * r); c.xz += uInland * 0.75 * vGo * vGo + 0.05 * vec2(sin(uT * 0.4 + aOwn.z * 30.0), cos(uT * 0.33 + aOwn.z * 20.0)) * vGo; vAt = position.xy * 2.0; float size = aOwn.w * (0.55 + 1.1 * vGo);
  vec4 mvPosition = viewMatrix * vec4(c, 1.0); mvPosition.xy += position.xy * size * vec2(1.0, 1.35); vW = c; vW.y += position.y * size; gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const MIST_F = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vAt; varying vec3 vW; varying float vGo, vOwn; uniform vec3 uDeepLight; uniform float uBreath, uMistUp, uWell;
${SHARED}
${SKY}
void main() {
  #include <logdepthbuf_fragment>
  float l = length(vAt), torn = texture2D(uNoise, vAt * 0.16 + vec2(vOwn * 3.0, -uT * 0.02 - vGo * 0.2)).r * 0.6 + texture2D(uNoise, vAt * 0.43 + vec2(vOwn, -uT * 0.035)).g * 0.4;
  vec3 eye = cameraPosition - vW; float far = length(eye), k = smoothstep(1.0, 0.15, l) * smoothstep(0.4, 0.68, torn) * smoothstep(0.0, 0.2, vGo) * smoothstep(1.0, 0.45, vGo) * smoothstep(0.0, 0.06, vW.y) * uMistUp * uWell * (1.0 + 0.5 * uDawn + uBreath * (1.0 - uBreath) * 3.0) * smoothstep(0.35, 0.8, far) * smoothstep(0.1, 0.35, distance(vW.xz, uJ.xz) + smoothstep(0.1, 0.35, vW.y));      // (it thins before the lens and round the jelly)
  if (k < 0.004) discard;
  vec3 col = uMist * (0.8 + 0.3 * uDawn) + (uRose * 0.3 + uApricot * 0.2) * uDawn * vGo + uDeepLight * uEmit * 0.3 * (1.0 - vGo) * (1.0 - vGo);
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor *= min(0.55, k);
}`;

// the last of the light: single small sparks that let go of the water, rise in the mist and go out
const SPARK_V = /* glsl */`${LIFT}
void main() {
  float T = uT * (0.07 + 0.05 * fract(aOwn.z * 7.0)) + aOwn.z * 9.0; vGo = fract(T); vOwn = fract(aOwn.z * 13.7 + floor(T) * 0.618); float a = aOwn.x + floor(T) * 2.4 + 0.5 * sin(vGo * 5.0 + vOwn * 9.0), r = aOwn.y * (0.35 + 0.65 * vOwn);
  vec3 c = vec3(cos(a) * r, 0.004 + (0.18 + 0.5 * vOwn) * vGo * vGo, sin(a) * r); c.xz += uInland * 0.3 * vGo * vGo; vW = c; vAt = position.xy * 2.0; vec4 mvPosition = viewMatrix * vec4(c, 1.0); mvPosition.xy += position.xy * max(aOwn.w * (1.0 - 0.6 * vGo), -mvPosition.z * 0.0035); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const SPARK_F = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vAt; varying vec3 vW; varying float vGo, vOwn; uniform vec3 uDeepLight; uniform float uBreath, uWell;
${SHARED}
void main() {
  #include <logdepthbuf_fragment>
  float l = length(vAt), k = (smoothstep(0.35, 0.0, l) + 0.25 * smoothstep(1.0, 0.0, l)) * smoothstep(0.0, 0.08, vGo) * smoothstep(1.0, 0.3, vGo) * (0.55 + 0.45 * sin(uT * 3.0 + vOwn * 40.0)) * (0.5 + 0.5 * step(vOwn, 0.4 + 0.6 * uBreath)) * uWell; if (k < 0.01) discard;
  gl_FragColor = vec4(mix(uDeepLight, uSky, 0.25) * uEmit * 1.3 * k * (1.0 - hazeAt(distance(cameraPosition, vW))), 0.0);
}`;

export function buildWell(ctx) {
  const { root, uniforms, land, seed } = ctx, random = rng(seed + 61), shared = Object.assign(uniforms, { uDeepLight: { value: lit('coast-well-light', '#4fb4d8') }, uLoosed: { value: lit('coast-well-loosed', '#b9d8e2') }, uBreath: { value: 0 }, uWell: { value: 1 }, uWellUp: { value: -0.004 }, uMistUp: { value: LOOK.num('coast-well-mist', 0.5) }, uInland: { value: new THREE.Vector2(...land.m) } });
  const put = (name, geometry, order, material) => { const m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ name, ...premultiplied, uniforms: shared, ...material })); m.name = name; m.frustumCulled = false; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); return m; };
  const disc = new THREE.CircleGeometry(OUT, 40).rotateX(-Math.PI / 2);
  put('coast well', disc, -1, { fragmentShader: WATER, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, vertexShader: `#include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec3 vW;
    ${SHARED}
    ${SWELL}
    uniform float uWellUp;
    void main() { vW = vec3(position.x, max(seaAt(swellAt(position.xz)), uWellUp) + 0.0025, position.z); vec4 mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;
    #include <logdepthbuf_vertex>
    }` });
  const cards = (n, own) => { const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)), o = new Float32Array(n * 4); for (let i = 0; i < n; i++) o.set(own(i), i * 4); g.setAttribute('aOwn', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n; return g; };
  const mist = put('coast well mist', cards(WISPS, (i) => [i / WISPS * TAU + random(), WELL * (0.25 + 0.75 * random()), random(), 0.24 + 0.22 * random()]), 3, { vertexShader: MIST_V, fragmentShader: MIST_F });
  const sparks = put('coast well sparks', cards(SPARKS, () => [random() * TAU, WELL * (0.3 + 0.7 * random()), random(), 0.007 + 0.006 * random()]), 4, { vertexShader: SPARK_V, fragmentShader: SPARK_F });
  let breath = 0;
  return {
    name: 'well', get breath() { return breath; },
    // what comes up out of it lies on the wet sand round it
    light(map, n) { const c = shared.uDeepLight.value, half = n / 2, per = 8.8 / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const d = Math.hypot((i + 0.5 - half) * per, (j + 0.5 - half) * per); if (d > 1.1) continue; const k = 34 * Math.exp(-Math.max(0, d - WELL) * 4.5), o = (j * n + i) * 4; map[o] = Math.min(255, map[o] + c.r * k); map[o + 1] = Math.min(255, map[o + 1] + c.g * k); map[o + 2] = Math.min(255, map[o + 2] + c.b * k); } },
    wake() { breath = 1e-3; },
    sleep() { breath = 0; shared.uBreath.value = 0; },
    update(dt, { low }) { if (breath > 0) { breath += dt / BREATH; if (breath >= 1) breath = 0; } shared.uBreath.value = breath; mist.geometry.instanceCount = low ? WISPS / 2 : WISPS; sparks.geometry.instanceCount = low ? SPARKS / 2 : SPARKS; },
  };
}
