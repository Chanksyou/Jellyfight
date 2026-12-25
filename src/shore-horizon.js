// The Paleshore's sky: a wide clear night with a great low moon, stars down to the ground, and the salt running out flat until the haze has it.
//
// Made as the bog's is (mire-horizon.js): one haze (`hazeOf(direction)`) that everything far off ends in, and `skyAt(direction)`, what is behind
// everything. The dome asks it, and so does all still water (shore-water.js, and the wet plates in shore-salt.js) along the way the light comes off
// it, so the moon, the stars and every far tower stand in the brine the right way round for nothing.
//
// Three pictures are in it, drawn here from the seed: the stars, the whole sky seen from below; what stands along the edge of the world (dead trees and towers of
// salt, mountains a long way behind them, and on one side the bog, dark and still steaming); and `uDawn`, a warm line that comes up along the edge
// as the shore wakes.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { noise, rng } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';

const TAU = Math.PI * 2, W = 4096, H = 384, UP = 0.62;   // the picture of the edge, and how far up the sky it reaches (as rise over run)
const STARS = 1024;

export const SKY = /* glsl */`
uniform sampler2D uSkyline, uStars; uniform vec3 uAirLow, uAirHigh, uMoonAt, uMoonGlow, uDawnA, uDawnB, uBogAir; uniform vec2 uHomeWay, uDawnWay; uniform float uDawn;
float dawnAt(vec2 l) { float k = max(0.0, 0.5 + 0.5 * dot(l, uDawnWay)); return uDawn * (0.12 + 0.88 * k * k * k); }
// what far things sink into, looking this way: the haze, the moon in it, the bog's dark breath on its side, and the dawn
vec3 hazeOf(vec3 d) { vec2 l = normalize(d.xz + 1e-5); float m = max(0.0, dot(l, normalize(uMoonDir.xz))); return mix(uHaze, uBogAir, 0.8 * pow(max(0.0, dot(l, uHomeWay)), 5.0)) + uMoonGlow * (0.02 * m * m + 0.05 * pow(m, 14.0)) + uDawnA * dawnAt(l) * 0.16; }
vec3 skyAt(vec3 d) {
  float up = max(d.y, 0.0), m = max(0.0, dot(d, uMoonAt)), round_ = atan(d.z, d.x), run = max(1e-3, length(d.xz)); vec2 l = d.xz / run;
  float clear = smoothstep(0.004, 0.11, up + 0.008 * sin(round_ * 5.0 + uT * 0.02) * sin(round_ * 3.0 + 1.0)), home = pow(max(0.0, dot(l, uHomeWay)), 4.0);
  vec3 air = hazeOf(d), col = mix(uAirLow, uAirHigh, smoothstep(0.02, 0.62, up)), s = texture2D(uStars, d.xz / (1.0 + up) * 0.498 + 0.5).rgb;
  vec4 line = texture2D(uSkyline, vec2(round_ * 0.1591549 + 0.5, up / run * ${(1 / UP).toFixed(4)})); float far_ = smoothstep(0.1, 0.62, line.g), near_ = smoothstep(0.1, 0.6, line.r);
  float open_ = (1.0 - smoothstep(0.9, 0.995, m) * 0.9) * smoothstep(0.02, 0.2, up) * (1.0 - far_) * (1.0 - near_);
  col += (vec3(0.72, 0.84, 1.0) * s.r * 1.3 + vec3(0.32, 0.4, 0.66) * s.g * 0.17 + vec3(1.0, 0.78, 0.6) * s.b * 1.1) * open_ * (1.0 - 0.6 * uDawn);
  // the moon: a great pale disc, its seas on it, and its light in the air round it
  float disc = smoothstep(0.99512, 0.99556, m);
  if (disc > 0.0) { vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonAt)), over = cross(uMoonAt, side); vec2 on = vec2(dot(d, side), dot(d, over)) * 5.0; float seas = smoothstep(0.42, 0.62, texture2D(uNoise, on * 0.55 + 0.17).r * 0.7 + texture2D(uNoise, on * 1.9).g * 0.3), limb = 1.0 - 0.35 * dot(on, on) * 4.0; col = mix(col, uMoonGlow * (1.02 - 0.42 * seas) * limb, disc * (1.0 - far_) * (1.0 - near_)); }
  col += uMoonGlow * (1.0 - disc) * (pow(m, 90.0) * 0.2 + pow(m, 14.0) * 0.07);
  // the dawn: a line of fire low down, going rose and then nothing further up
  float dawn = dawnAt(l); col += dawn * (uDawnA * exp(-up * 16.0) * 0.8 + uDawnB * exp(-up * 5.0) * 0.4);
  float mist = smoothstep(0.2, 0.0, up);
  col = mix(col, mix(air, col, 0.35) * 0.72, far_ * 0.9);
  col = mix(col, air * mix(0.3, 0.75, mist), near_ * 0.95);
  col = mix(col, uBogAir, home * mist * 0.6) + vec3(0.3, 0.8, 0.62) * line.b * line.b * 0.6;
  return mix(air, col, clear);
}
`;

export function skyUniforms(land, random, moon) {
  const c = (n, d) => ({ value: lit(n, d) }), l = Math.hypot(land.home.sx, land.home.sz), dawn = Math.atan2(moon.z, moon.x) + (random() < 0.5 ? -1 : 1) * 0.95;
  return {
    uMoonAt: { value: moon.clone().setY(LOOK.num('shore-moon-hangs', 0.16)).normalize() }, uSkyline: { value: skyline(land, random) }, uStars: { value: stars(random) }, uAirLow: c('shore-air-low', '#3d5272'), uAirHigh: c('shore-air-high', '#070b18'), uMoonGlow: c('shore-moon-glow', '#e6ebf2'),
    uBogAir: c('shore-bog-air', '#0f1a18'), uDawn: { value: 0 }, uDawnA: c('shore-dawn-a', '#ff9a52'), uDawnB: c('shore-dawn-b', '#d2567a'), uDawnWay: { value: new THREE.Vector2(Math.cos(dawn), Math.sin(dawn)) }, uHomeWay: { value: new THREE.Vector2(land.home.sx / l, land.home.sz / l) },
  };
}

// the moon hangs low over the far side of the shore: from the way in it stands behind the sleeping hill, and its road of light runs up to the jelly
export function moonOver(land, random) {
  const a = Math.atan2(-land.home.sz, -land.home.sx) + (random() < 0.5 ? -1 : 1) * (0.2 + 0.2 * random()), up = LOOK.num('shore-moon-up', 0.42);
  return new THREE.Vector3(Math.cos(a), up, Math.sin(a)).normalize();
}

// the whole sky laid flat, straight up in the middle and the horizon round the edge. Red: the stars, blue: the few warm ones, green: the long pale band
function stars(random) {
  const c = document.createElement('canvas'), q = c.getContext('2d'), n = STARS, h = noise(random); c.width = c.height = n; q.fillStyle = '#000'; q.fillRect(0, 0, n, n);
  const way = random() * TAU, off = 0.14, d = q.getImageData(0, 0, n, n), m = 256, big = new Float32Array(m * m);
  for (let k = 0; k < m * m; k++) { const x = (k % m) / m * 2 - 1, y = ((k / m) | 0) / m * 2 - 1, a = x * Math.cos(way) + y * Math.sin(way) - off + 0.16 * h(x * 1.7, y * 1.7), rift = Math.abs(a + 0.03 + 0.09 * h(x * 4 + 5, y * 4)); big[k] = Math.exp(-a * a * 22) * (0.55 + 0.9 * h(x * 5, y * 5 + 8) + 0.5 * h(x * 13, y * 13)) * (0.35 + 0.65 * Math.min(1, rift * 9)); }
  for (let k = 0; k < n * n; k++) { const x = (k % n) / n * m, y = ((k / n) | 0) / n * m, i = Math.min(m - 2, x | 0), j = Math.min(m - 2, y | 0), u = x - i, v = y - j, o = j * m + i; d.data[k * 4 + 1] = 255 * Math.max(0, Math.min(1, (big[o] * (1 - u) + big[o + 1] * u) * (1 - v) + (big[o + m] * (1 - u) + big[o + m + 1] * u) * v)); }
  q.putImageData(d, 0, 0); q.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2600; i++) {
    let x = random() * 2 - 1, y = random() * 2 - 1; if (x * x + y * y > 1) continue;
    const a = x * Math.cos(way) + y * Math.sin(way) - off; if (random() > 0.35 + 0.65 * Math.exp(-a * a * 16)) continue;
    const bright = random() ** 7, r = 0.55 + 1.5 * bright, X = (x + 1) / 2 * n, Y = (y + 1) / 2 * n, k = Math.round(255 * (0.3 + 0.7 * bright)), hue = random() < 0.16 ? `0,0,${k}` : `${k},0,0`;
    const g = q.createRadialGradient(X, Y, 0, X, Y, r * 1.7); g.addColorStop(0, `rgb(${hue})`); g.addColorStop(0.35, `rgba(${hue},0.7)`); g.addColorStop(1, `rgba(${hue},0)`); q.fillStyle = g; q.fillRect(X - 5, Y - 5, 10, 10);
  }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  return t;
}

// red: what stands near, green: far off, blue: small lights over the bog. x: round the horizon, y: up
function skyline(land, random) {
  const c = document.createElement('canvas'), q = c.getContext('2d'), R = (a, b) => a + (b - a) * random(), hill = noise(random), NEAR = '#ff0000', FAR = '#00ff00';
  c.width = W; c.height = H; q.fillStyle = '#000'; q.fillRect(0, 0, W, H); q.globalCompositeOperation = 'lighter';
  const wrap = (x, draw) => { for (const o of [-W, 0, W]) if (x + o > -900 && x + o < W + 900) { q.save(); q.translate(x + o, 0); draw(); q.restore(); } };
  const home = (Math.atan2(land.home.sz, land.home.sx) / TAU + 0.5) * W, off = (x) => { const d = Math.abs(x - home) % W; return Math.min(d, W - d); };
  const limb = (x, y, a, l, t, bend, each) => {
    const n = 9, left = [], right = [];
    for (let i = 0; i <= n; i++) { const u = i / n, w = t * (1 - 0.92 * u) / 2; left.push([x - Math.sin(a) * w, y - Math.cos(a) * w]); right.push([x + Math.sin(a) * w, y + Math.cos(a) * w]); each?.(x, y, a, u); a += (bend + 0.9 * (random() - 0.5)) / n; x += Math.cos(a) * l / n; y -= Math.sin(a) * l / n; }
    q.beginPath(); for (const [X, Y] of [...left, ...right.reverse()]) q.lineTo(X, Y); q.fill();
  };
  // a dead tree of the pan: short in the trunk, and flung wide in a few bare arms
  const tree = (x, tall, colour) => wrap(x, () => {
    q.fillStyle = colour; const lean = R(-0.3, 0.3), t = tall * R(0.075, 0.11);
    limb(0, H + 2, Math.PI / 2 + lean, tall * 0.5, t, R(-0.4, 0.4), (X, Y, a, u) => { if (u > 0.55 && random() < 0.62) { const s = random() < 0.5 ? -1 : 1; limb(X, Y, a + s * R(0.35, 1.0), tall * R(0.3, 0.6), t * 0.5, -s * R(-0.2, 0.9), (P, Q, b, v) => { if (v > 0.3 && random() < 0.4) limb(P, Q, b + R(-1, 1), tall * R(0.1, 0.26), t * 0.2, R(-0.7, 0.7)); }); } });
  });
  // a tower the salt has built: lumps heaped on lumps, narrower going up
  const tower = (x, tall, colour) => wrap(x, () => { q.fillStyle = colour; let y = H + 4, w = tall * R(0.2, 0.34), X = 0; while (y > H - tall) { q.beginPath(); q.ellipse(X, y, w * R(0.85, 1.15), w * R(0.6, 0.95), 0, 0, TAU); q.fill(); y -= w * R(0.35, 0.6); w *= R(0.84, 1); X += R(-1, 1) * w * 0.16; } });
  // mountains a long way off, one or two of them burnt-out cones; and slabs heaved up along the near edge
  const cones = Array.from({ length: 4 }, () => [R(0, W), R(200, 460), R(46, 96)]);
  q.fillStyle = FAR; q.beginPath(); q.moveTo(0, H); for (let x = 0; x <= W; x += 4) { const a = x / W * TAU, X = Math.cos(a), Z = Math.sin(a); let y = 14 + 26 * Math.max(0, hill(X * 2.4 + 11, Z * 2.4) + 0.2) + 9 * hill(X * 9, Z * 9 + 3); for (const [cx, wide, tall] of cones) { const d = Math.min(Math.abs(x - cx), W - Math.abs(x - cx)) / wide; if (d < 1) y = Math.max(y, tall * Math.min(0.9, (1 - d) ** 1.35 * 1.05) + 3 * hill(X * 40, Z * 40)); } q.lineTo(x, H - y); } q.lineTo(W, H); q.fill();
  q.fillStyle = NEAR; q.beginPath(); q.moveTo(0, H); for (let x = 0; x <= W; x += 4) { const a = x / W * TAU; q.lineTo(x, H - 6 - 7 * Math.max(0, hill(Math.cos(a) * 14, Math.sin(a) * 14 + 40)) - 12 * Math.max(0, hill(Math.cos(a) * 5 + 9, Math.sin(a) * 5 + 40))); } q.lineTo(W, H); q.fill();
  for (let i = 0; i < 26; i++) { const x = R(0, W); if (off(x) > 520) (random() < 0.5 ? tree : tower)(x, R(24, 60), FAR); }
  for (let i = 0; i < 15; i++) { const x = (i + R(-0.35, 0.35)) / 15 * W; if (off(x) > 620) (random() < 0.62 ? tree : tower)(x, R(70, 190), NEAR); }
  // the bog it has come out of: drowned trunks close together in their own dark, and a light or two among them
  for (let i = 0; i < 60; i++) { const s = R(-1, 1), x = home + s * 560; wrap(x, () => { q.fillStyle = random() < 0.4 ? FAR : NEAR; const tall = R(60, 250) * (1 - 0.6 * s * s); limb(0, H + 2, Math.PI / 2 + R(-0.08, 0.08), tall, R(4, 11), R(-0.2, 0.2), (X, Y, a, u) => { if (u > 0.45 && random() < 0.4) limb(X, Y, a + R(-1.1, 1.1), tall * R(0.1, 0.24), 3, R(-0.6, 0.2)); }); }); }
  for (let i = 0; i < 22; i++) { const y = H - R(14, 110), r = R(1.4, 3.4); wrap(home + R(-430, 430), () => { const g = q.createRadialGradient(0, y, 0, 0, y, r * 2.4); g.addColorStop(0, `rgba(0,0,255,${R(0.3, 0.9)})`); g.addColorStop(1, 'rgba(0,0,255,0)'); q.fillStyle = g; q.fillRect(-12, y - 12, 24, 24); }); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  return t;
}

export function buildSky(root, uniforms) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 20), new THREE.ShaderMaterial({
    name: 'shore sky', side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vWay;
      void main() { vWay = position; vec4 mvPosition = viewMatrix * vec4(cameraPosition + position, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vWay;
      ${SHARED}
      ${SKY}
      void main() {
      #include <logdepthbuf_fragment>
      vec3 d = normalize(vWay); d.y = max(d.y, 0.0);
      gl_FragColor = vec4(skyAt(d), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
  m.name = 'shore sky'; m.frustumCulled = false; m.renderOrder = -9; m.userData.noCollide = m.userData.noCameraFade = true;
  root.add(m);
  return m;
}
