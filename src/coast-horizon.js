// The Morrowstrand's sky: the last quarter of an hour before the sun. Indigo overhead with the stars going out, and one low place on the edge of the sea where the
// light is coming from; across from that the earth's own shadow going down, a slate band with a breath of rose over it.
//
// Made as the shore's is (shore-horizon.js): one haze (`hazeOf(direction)`) that everything far off ends in, and `skyAt(direction)`, what is behind everything.
// The dome asks it, and so do the sea, the wet sand and the middle's still water along the way the light comes off them, so all of it lies in them the right way round.
// `uDawn` is how far the light has come up, a third for each Elite beaten. Even at 1 the sun is not up: the one who rules here won't let it.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';

const TAU = Math.PI * 2;

export const SKY = /* glsl */`
uniform vec3 uAirLow, uAirHigh, uAirShade, uRose, uApricot, uBelt; uniform vec2 uSunWay; uniform float uDawn;
uniform vec4 uCloud;       // the way the cloud slides (x, z), how far it has, and how much of it there is
uniform vec4 uMorning;     // the last star: which way, how bright
// how much this way (l: flat) is toward the light, 0..1
float towardSun(vec2 l) { return clamp(0.5 + 0.5 * dot(l, uSunWay), 0.0, 1.0); }      // (never a hair over 1: a power of what is left would be no number)
float hump(float x) { return exp(-x * x); }
vec3 hazeOf(vec3 d) { vec2 l = normalize(d.xz + 1e-5); float k = towardSun(l), k4 = k * k * k * k; return mix(uAirShade, uAirLow, smoothstep(0.1, 0.8, k)) + (uRose * 0.3 * k4 + uApricot * 0.42 * k4 * k4 * k4) * (0.45 + 0.75 * uDawn); }
vec3 starsAt(vec3 d) {
  if (d.y < 0.02) return vec3(0.0);
  vec2 q = d.xz / (1.0 + d.y) * 46.0, c = floor(q), o = fract(q) - 0.5; vec3 h = fract(sin(vec3(dot(c, vec2(12.99, 78.23)), dot(c, vec2(39.35, 11.14)), dot(c, vec2(73.16, 52.24)))) * 43758.545);
  float r = length(o - (h.xy - 0.5) * 0.8), far = 1.0 - towardSun(normalize(d.xz + 1e-5));
  return mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.86, 0.7), h.y) * smoothstep(0.075, 0.0, r) * smoothstep(0.7, 1.0, h.z) * (0.3 + 0.7 * h.x) * smoothstep(0.03, 0.3, d.y) * (0.12 + 0.88 * far * far) * (1.0 - 0.75 * uDawn);
}
vec3 skyAt(vec3 d) {
  float up = max(d.y, 0.0); vec2 l = d.xz / max(1e-3, length(d.xz)); float k = towardSun(l), k2 = k * k, k6 = k2 * k2 * k2, come = 0.45 + 0.75 * uDawn;
  vec3 air = hazeOf(d), col = mix(air, uAirHigh, smoothstep(0.0, 0.55, up));
  // toward the light: apricot on the sea's edge, rose over it, and a thin clear green-blue before the indigo
  col = mix(col, uRose, 0.62 * min(1.0, k2 * k2 * come) * exp(-up * up * 42.0)); col = mix(col, uApricot, min(0.9, k6 * k6 * come) * exp(-up * 15.0)); col += vec3(0.01, 0.05, 0.06) * k6 * come * hump((up - 0.3) * 6.0);
  // and across from it the earth's shadow, with its rose hem
  float away = pow(1.0 - k, 1.6); col = mix(col, uBelt, 0.5 * away * hump((up - 0.17) * 11.0) * (1.0 - 0.4 * uDawn));
  // cloud: long thin bars low over the sea, and a rippled sheet higher up. Lit from below
  float bars = texture2D(uNoise, vec2(dot(d.xz, vec2(-uSunWay.y, uSunWay.x)) * 0.55 + uCloud.z * 0.2, up * 5.2 + 0.1)).r * 0.7 + texture2D(uNoise, vec2(dot(d.xz, vec2(-uSunWay.y, uSunWay.x)) * 1.7, up * 13.0)).g * 0.3;
  vec2 q = d.xz / (up + 0.2); q = vec2(dot(q, uCloud.xy) - uCloud.z, dot(q, vec2(-uCloud.y, uCloud.x))); float sheet = texture2D(uNoise, q * vec2(0.07, 0.16)).r * 0.55 + texture2D(uNoise, q * vec2(0.5, 0.21) + 0.3).g * 0.45;
  float cloud = max(smoothstep(0.54, 0.68, bars) * smoothstep(0.015, 0.05, up) * smoothstep(0.34, 0.14, up), smoothstep(0.52, 0.8, sheet) * smoothstep(0.12, 0.35, up) * 0.6) * uCloud.w;
  col += starsAt(d) * (1.0 - cloud);
  col = mix(col, mix(air * 0.62 + uAirHigh * 0.25, mix(uRose, uApricot, k6), min(0.92, k2 * come) * exp(-up * 2.4)), cloud);
  float m = clamp(dot(d, uMorning.xyz), 0.0, 1.0); col += vec3(0.95, 0.93, 0.86) * uMorning.w * (smoothstep(0.999975, 0.999994, m) * 2.4 + pow(m, 22000.0) * 0.5 + pow(m, 900.0) * 0.045);
  return mix(air, col, smoothstep(-0.004, 0.03, up));
}
`;

export function skyUniforms(land, random) {
  const c = (n, d) => ({ value: lit(n, d) }), { sun } = land, side = random() < 0.5 ? -1 : 1, a = Math.atan2(sun.z, sun.x) + side * (0.24 + 0.16 * random()), up = 0.3, wind = Math.atan2(land.wind.z, land.wind.x) + side * 0.6;
  return {
    uAirLow: c('coast-air-low', '#5a6a94'), uAirHigh: c('coast-air-high', '#111a3c'), uAirShade: c('coast-air-shade', '#33426a'), uRose: c('coast-rose', '#b87a88'), uApricot: c('coast-apricot', '#e8a888'), uBelt: c('coast-belt', '#8a6c8c'), uSunWay: { value: new THREE.Vector2(sun.x, sun.z) }, uDawn: { value: 0 },
    uCloud: { value: new THREE.Vector4(Math.cos(wind), Math.sin(wind), 0, LOOK.num('coast-air-cloud', 0.8)) }, uMorning: { value: new THREE.Vector4(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up), LOOK.num('coast-air-morning', 0.9)) },
  };
}

// where the light on the land comes from: low, from the side the sun will come up
export const lightFrom = (land) => new THREE.Vector3(land.sun.x, LOOK.num('coast-light-up', 0.34), land.sun.z).normalize();

export function buildSky(root, uniforms) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 20), new THREE.ShaderMaterial({
    name: 'coast sky', side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vWay;
      void main() { vWay = position; vec4 mvPosition = viewMatrix * vec4(cameraPosition + position, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vWay; uniform vec3 uDeepSea;
      ${SHARED}
      ${SKY}
      void main() {
      #include <logdepthbuf_fragment>
      // (well under the horizon it is only ever seen through the clear water, past where the sea's bed ends: there it is the dark of the deep, not sky)
      vec3 d = normalize(vWay); gl_FragColor = vec4(mix(skyAt(d), uDeepSea * (uSky * uNight + uUnder * 0.5), 0.85 * smoothstep(-0.035, -0.1, d.y)), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
  m.name = 'coast sky'; m.frustumCulled = false; m.renderOrder = 9; m.userData.noCollide = m.userData.noCameraFade = true;      // (after all that is solid, so that what the ground hides is never worked out)
  root.add(m);
  return m;
}
