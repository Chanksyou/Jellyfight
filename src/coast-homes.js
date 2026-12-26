// The Morrowstrand's lights far out at sea: one for each time the Farbell was beaten. They are the jellies that got home, and they are there from the next run on.
//
// How many is kept in this browser and nowhere else is touched: a real run's win counts in HOMES, a dev run's (Dev tools, or a visit to this act by its own address) in TEST, which no backup
// carries. The shore shows the tally of the run being played, so a real one's first sight of it is an empty sea. `?homes=12` shows so many and keeps nothing.
//
// Each has its own place by its number, so a new one never moves the others: spread over the sea to either side of the dawn, well past the land's edge. One draw for all of them,
// none without a win: a card each, standing on the water as far as the light goes, and lying on it from there to the eye for its glimmer. They go out as the sea draws off for the Boss.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { juice } from './juice.js';
import { EXPERIMENTS } from './experiments.js';
import { HALF } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';

export const HOMES_KEY = 'jellyrun.homes', TEST_KEY = 'jellyrun.homes.test';      // (TEST_KEY is in move-progress.js SKIP)
export const MOST = 60;                              // how many are drawn, however many wins there are
const WIDE = 0.95, NEAR = 8, FAR = 17;               // how far to either side of the dawn they lie (radians), and how far from the middle (m)
const UP = 0.5, TOP = 1.5, LOW = -2.4;               // in a card's own size: how high the light is over the water, where the card ends, and how far its glimmer reaches

export const homes = (test) => { try { return Math.max(0, parseInt(localStorage.getItem(test ? TEST_KEY : HOMES_KEY), 10) || 0); } catch { return 0; } };
// how many got home before: what `?homes=` says, or the tally
export const before = (test) => EXPERIMENTS.homes ?? homes(test);
const another = (test) => { try { localStorage.setItem(test ? TEST_KEY : HOMES_KEY, String(homes(test) + 1)); } catch {} };

// where they lie on this coast, in the order they come: [x, z, its own number 0..1] each. Each next one falls in the widest gap, and those that no hill hides from where the jelly starts come first
export function places({ sun, at }, start) {
  const eye = [start.x * 1.15, at(start.x, start.z) + 0.3, start.z * 1.15], all = Array.from({ length: MOST }, (_, i) => { const part = (k, from) => (from + i * k) % 1, a = Math.atan2(sun.z, sun.x) + (part(0.618034, 0.42) * 2 - 1) * WIDE, r = NEAR + (FAR - NEAR) * part(0.754878, 0.25); return [Math.cos(a) * r, Math.sin(a) * r, part(0.569840, 0.6)]; });
  const seen = ([X, Z]) => { for (let k = 0.02; k < 1; k += 0.005) { const x = eye[0] + (X - eye[0]) * k, z = eye[2] + (Z - eye[2]) * k; if (Math.max(Math.abs(x), Math.abs(z)) < HALF - 0.1 && at(x, z) > eye[1] * (1 - k)) return false; } return true; };
  const open = all.map(seen); return [...all.filter((_, i) => open[i]), ...all.filter((_, i) => !open[i])];
}

const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aHome; varying vec2 vCard; varying float vOwn, vFar; uniform vec4 uHomeLook; uniform float uStir;
${SHARED}
void main() {
  vCard = position.xy; vOwn = aHome.z; vec3 at = vec3(aHome.x, 0.0, aHome.y); vFar = distance(cameraPosition, at);
  float size = uHomeLook.x * (0.8 + 0.4 * vOwn) * (0.3 + 0.07 * vFar), bob = uStir * 0.08 * sin(uT * (0.7 + 0.3 * vOwn) + vOwn * 40.0);      // (further off it is smaller, but never too small to see)
  vec2 side = normalize(vec2(cameraPosition.z - at.z, at.x - cameraPosition.x)); at.xz += side * position.x * size; at.y = 0.006 + (position.y + bob * step(0.0, position.y)) * size;
  // (under the water's top: laid on it instead, where the eye sees it, so that the sea does not hide it)
  if (position.y < 0.0) { float eye = max(cameraPosition.y, 0.05); at = cameraPosition + (at - cameraPosition) * (eye - 0.006) / (eye - at.y); }
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vCard; varying float vOwn, vFar; uniform vec3 uHome; uniform vec4 uHomeLook; uniform float uStir, uShow;
${SHARED}
void main() {
  #include <logdepthbuf_fragment>
  float breath = 1.0 - uStir * uHomeLook.w * (0.5 + 0.5 * sin(uT * (0.45 + 0.25 * vOwn) + vOwn * 60.0)), l = length(vCard - vec2(0.0, ${UP.toFixed(2)})), down = max(0.0, -vCard.y);
  float core = smoothstep(0.24, 0.1, l), halo = pow(max(0.0, 1.0 - l), 2.6);
  // its glimmer: a path down the water toward the eye, broken by the small waves, wider and fainter as it comes
  float wave = texture2D(uNoise, vec2(vOwn * 7.0 + vCard.x * 0.05, vCard.y * 0.42 + uT * 0.03)).g, path = smoothstep(0.16 + 0.12 * down, 0.0, abs(vCard.x + (wave - 0.5) * 0.35)) * smoothstep(0.0, 0.12, down) * smoothstep(${(-LOW).toFixed(2)}, 0.2, down) * smoothstep(0.34, 0.6, wave);
  float light = (core + halo * 0.5 + path * uHomeLook.z) * breath * uShow * (1.0 - 0.5 * smoothstep(8.0, 26.0, vFar)); if (light < 0.004) discard;
  gl_FragColor = vec4(mix(uHome, vec3(1.0), 0.5 * core) * uEmit * uHomeLook.y * light, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.a = core * breath * uShow * 0.7;      // (light, added; only its heart hides what is behind it)
}`;

export function buildHomes({ root, land, uniforms, start }) {
  const g = new THREE.InstancedBufferGeometry(), at = new Float32Array(places(land, start).flat());
  g.setAttribute('position', new THREE.Float32BufferAttribute([TOP, 0, LOW].flatMap((y) => [-1, y, 0, 1, y, 0]), 3)); g.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]); g.setAttribute('aHome', new THREE.InstancedBufferAttribute(at, 3));
  const own = { uHome: { value: lit('coast-home', '#a8ecff') }, uHomeLook: { value: new THREE.Vector4(...LOOK.nums('coast-home-look', [0.25, 1.6, 0.6, 0.35])) }, uStir: { value: 1 }, uShow: { value: 1 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'coast homes', uniforms: { ...uniforms, ...own }, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  mesh.name = 'coast homes'; mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.visible = false; g.instanceCount = 0; mesh.userData.noCollide = mesh.userData.noCameraFade = true; root.add(mesh);
  bus.on('got_home', ({ dev }) => another(dev));      // (told as the jelly is out at sea, not at the Boss's last hit: a run left before that has lost neither its light nor its line)
  let fresh = true, dev = true;                          // (counted again as a night begins, and never during it)
  return {
    name: 'homes', mesh,
    sleep() { fresh = true; },
    tick(run) { if (run.dev !== dev) { dev = run.dev; fresh = true; } },
    update(dt, { coast }) {
      if (fresh) { fresh = false; g.instanceCount = Math.min(MOST, EXPERIMENTS.homes ?? homes(dev)); }
      own.uStir.value = juice.calm ? 0 : 1; const out = coast.tide.run?.boss?.home;      // (and once more at the very end, ahead of the jelly on its own way out: farbell-home.js)
      own.uShow.value = out ? Math.min(1, out.t) : 1 - coast.tide.near; mesh.visible = g.instanceCount > 0 && (!!out || !coast.tide.on) && own.uShow.value > 0;
    },
  };
}
