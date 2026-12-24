// The Sourmere's sky, and what stands along the edge of the world: drowned trees all the way round, near ones over far ones, and
// behind the shelf the jungle's own cliff with its lights still burning.
//
// There is one haze (`hazeOf(direction)`), and everything far off ends in it: the ground, the water, the dead trees, and the sky itself where it
// comes down to them (`skyAt` at the horizon is hazeOf, exactly). So where the world stops there is no line, only a bank of mist, lit by the moon on
// one side and by the jungle on the other. A new far thing must fade to hazeOf too, not to plain uHaze.
//
// `skyAt(direction)` is what is behind everything. The dome asks it, and the black water (mire-water.js) asks it again for what it mirrors, so
// the moon and every far trunk stand in the pools the right way round for nothing. The trees are one small picture wrapped round the horizon,
// drawn here from the seed.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { noise, rng } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';

const TAU = Math.PI * 2, W = 4096, H = 384, UP = 0.62;   // the picture, and how far up the sky it reaches (as rise over run)

export const HAZE = /* glsl */`
uniform vec3 uMoonGlow, uJungleGlow; uniform vec2 uHomeWay;
// what far things sink into, looking this way: the haze, with the moon in it, and the jungle's glow on its side
vec3 hazeOf(vec3 d) { vec2 l = normalize(d.xz + 1e-5); float m = max(0.0, dot(l, normalize(uMoonDir.xz))); return uHaze + uMoonGlow * (0.028 * m * m + 0.075 * pow(m, 12.0)) + uJungleGlow * pow(max(0.0, dot(l, uHomeWay)), 6.0) * 0.045; }
`;
export const SKY = /* glsl */`
uniform sampler2D uSkyline; uniform vec3 uAirLow, uAirHigh; uniform vec3 uMoonAt;
${HAZE}
vec3 skyAt(vec3 d) {
  float up = max(d.y, 0.0), m = max(0.0, dot(d, uMoonAt)), round_ = atan(d.z, d.x);
  // (the top of the mist, uneven and slowly rolling)
  float roll = up + 0.012 * sin(round_ * 5.0 + uT * 0.03) * sin(round_ * 3.0 + 1.0) + 0.006 * sin(round_ * 13.0 - uT * 0.05), clear = smoothstep(0.012, 0.13, roll) * smoothstep(0.0, 0.02, up);
  vec2 c = d.xz / (up + 0.2);
  float cloud = texture2D(uNoise, c * 0.085 + uT * vec2(0.0016, 0.0009)).r * 0.62 + texture2D(uNoise, c * 0.23 - uT * vec2(0.0012, -0.002)).g * 0.38, thick = smoothstep(0.38, 0.66, cloud);
  vec3 air = hazeOf(d), col = mix(uAirLow, uAirHigh, smoothstep(0.05, 0.7, up)) * mix(1.0, 0.72 + 0.55 * thick, smoothstep(0.0, 0.24, up));
  vec4 line = texture2D(uSkyline, vec2(round_ * 0.1591549 + 0.5, up / max(1e-3, length(d.xz)) * ${(1 / UP).toFixed(4)})); float far_ = smoothstep(0.1, 0.62, line.g);
  col += uMoonGlow * (smoothstep(0.9983, 0.9988, m) * 4.0 * (1.0 - 0.75 * thick) * (1.0 - far_) + pow(m, 220.0) * 0.55 + pow(m, 26.0) * 0.2 * (0.5 + thick) + pow(m, 7.0) * 0.5 * thick * (1.0 - thick));
  col += uJungleGlow * pow(max(0.0, dot(d.xz, uHomeWay)), 9.0) * exp(-up * 4.0) * 0.2;
  // what stands along the edge of it: far off, then near, each paler the lower down in the mist it is
  float mist = smoothstep(0.26, 0.0, up);
  col = mix(col, air * 0.8, far_ * (0.85 - 0.35 * mist));
  col = mix(col, air * mix(0.24, 0.62, mist), smoothstep(0.1, 0.6, line.r) * 0.96);
  col += uJungleGlow * line.b * line.b * 0.9;
  return mix(air, col, clear);
}
`;

// (the moon hangs lower than its light falls: you see it, and the ground still gets some)
export function skyUniforms(land, random, moon) {
  const c = (n, d) => ({ value: lit(n, d) }), l = Math.hypot(land.home.sx, land.home.sz);
  return { uMoonAt: { value: moon.clone().setY(LOOK.num('mire-moon-hangs', 0.17)).normalize() }, uSkyline: { value: skyline(land, random) }, uAirLow: c('mire-air-low', '#33443f'), uAirHigh: c('mire-air-high', '#0c1419'), uMoonGlow: c('mire-moon-glow', '#dfe6c4'), uJungleGlow: c('mire-jungle-glow', '#4fd0b4'), uHomeWay: { value: new THREE.Vector2(land.home.sx / l, land.home.sz / l) } };
}

// the moon stands low over the far side of the bog, so from the shelf it is behind the Underbell and its road of light runs up to the jelly
export function moonOver(land, random) {
  const a = Math.atan2(-land.home.sz, -land.home.sx) + (random() < 0.5 ? -1 : 1) * (0.22 + 0.2 * random()), up = LOOK.num('mire-moon-up', 0.42);
  return new THREE.Vector3(Math.cos(a), up, Math.sin(a)).normalize();
}

// red: what stands near, green: far off in the mist, blue: the jungle's lights. x: round the horizon, y: up
function skyline(land, random) {
  const c = document.createElement('canvas'), q = c.getContext('2d'), R = (a, b) => a + (b - a) * random(), hill = noise(random), NEAR = '#ff0000', FAR = '#00ff00';
  c.width = W; c.height = H; q.fillStyle = '#000'; q.fillRect(0, 0, W, H); q.globalCompositeOperation = 'lighter';
  const wrap = (x, draw) => { for (const o of [-W, 0, W]) if (x + o > -900 && x + o < W + 900) { q.save(); q.translate(x + o, 0); draw(); q.restore(); } };
  const home = (Math.atan2(land.home.sz, land.home.sx) / TAU + 0.5) * W, off = (x) => { const d = Math.abs(x - home) % W; return Math.min(d, W - d); };
  // a limb: from (x, y) l long towards a, bending by `bend` and drooping by `droop`, t thick where it starts and nothing at its end. What is on it: `each(x, y, a, u)`
  const limb = (x, y, a, l, t, bend, droop, each) => {
    const n = 9, left = [], right = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, w = t * (1 - 0.9 * u) / 2; left.push([x - Math.sin(a) * w, y - Math.cos(a) * w]); right.push([x + Math.sin(a) * w, y + Math.cos(a) * w]); each?.(x, y, a, u);
      a += (bend + droop * (Math.cos(a) > 0 ? -1 : 1)) / n; x += Math.cos(a) * l / n; y -= Math.sin(a) * l / n;
    }
    q.beginPath(); for (const [X, Y] of [...left, ...right.reverse()]) q.lineTo(X, Y); q.fill();
  };
  // lichen: a few long threads, each running out to nothing
  const beard = (x, y, wide, l) => { for (let i = 0, n = 2 + (random() * 3 | 0); i < n; i++) { const k = (i + R(0.1, 0.9)) / n * 2 - 1; limb(x + k * wide, y, -Math.PI / 2 + R(-0.12, 0.12), l * (1 - 0.6 * k * k) * R(0.5, 1), R(1.6, 3), R(-0.3, 0.3), 0); } };
  // a drowned tree: a bare trunk on a wide foot, bent a little, broken off or going out in a few crooked arms, and lichen on them
  const tree = (x, tall, thick, colour) => wrap(x, () => {
    q.fillStyle = colour; const lean = R(-0.1, 0.1), bend = R(-0.09, 0.09), own = R(0, 9), snapped = random() < 0.35, left = [], right = [], hangs = [], at = (u) => [(lean * u + bend * Math.sin(u * 3) + 0.012 * Math.sin(u * 14 + own)) * tall, H - tall * u];
    for (let i = 0; i <= 16; i++) { const u = i / 16, [X, Y] = at(u), w = thick * (0.45 + 0.9 * Math.exp(-u * 11)) * (1 - (snapped ? 0.3 : 0.86) * u); left.push([X - w, Y]); right.push([X + w, Y]); }
    const [X, Y] = at(1); if (snapped) left.push([X - thick * 0.25, Y - thick * 2.2], [X - thick * 0.05, Y - thick * 0.5], [X + thick * 0.2, Y - thick * 1.1]);
    q.beginPath(); for (const [a, b] of [...left, ...right.reverse()]) q.lineTo(a, b); q.fill();
    for (let i = 0, n = 3 + (random() * 4 | 0); i < n; i++) {
      const u = R(0.42, 0.97), [X0, Y0] = at(u), way = i % 2 ? 1 : -1, a = way > 0 ? R(0.1, 1) : Math.PI - R(0.1, 1), l = tall * R(0.14, 0.32) * (1.3 - u * 0.6);
      limb(X0, Y0, a, l, thick * R(0.32, 0.5), R(-0.7, 0.7), R(0, 0.6), (X1, Y1, b, v) => {
        if (v > 0.3 && random() < 0.22) limb(X1, Y1, b + R(0.5, 1.1) * (random() < 0.5 ? 1 : -1), l * R(0.2, 0.42), thick * 0.16, R(-0.8, 0.8), 0.3);
        if (v > 0.15 && random() < 0.4) hangs.push([X1, Y1]);
      });
    }
    for (const [a, b] of hangs) beard(a, b, R(3, 8), tall * R(0.06, 0.2));
  });
  // land a long way off: low humps, and here and there old peat standing up out of them with a flat top, as it does in the bog itself
  const land_ = (tall, colour, o) => { q.fillStyle = colour; q.beginPath(); q.moveTo(0, H); for (let x = 0; x <= W; x += 4) { const a = x / W * TAU, X = Math.cos(a), Z = Math.sin(a), m = hill(X * 2.6 + o, Z * 2.6), flat = Math.min(1, Math.max(0, (m - 0.05) / 0.07)); q.lineTo(x, H - tall * (0.55 + 0.7 * hill(X * 6 + o, Z * 6 + 3) + 0.25 * hill(X * 24 + o, Z * 24) + flat * (0.85 + 0.12 * hill(X * 40, Z * 40 + o)))); } q.lineTo(W, H); q.fill(); };
  land_(54, FAR, 11); land_(30, NEAR, 47);
  for (let i = 0; i < 84; i++) { const x = R(0, W); tree(x, R(48, 160) * (off(x) < 560 ? 0.6 : 1), R(2.2, 5), FAR); }
  for (let i = 0; i < 26; i++) { const x = (i + R(-0.38, 0.38)) / 26 * W; if (off(x) > 620) tree(x, R(110, 300), R(5, 12), NEAR); }
  // the jungle: its cliff comes up out of the mist in steps, and the forest on it is heaped crowns, one behind another, with vines let down over the edge
  const wide = 640, rise = (s, o) => Math.max(0, 1 - Math.abs(s) ** 2.4) * (0.72 + 0.5 * hill(s * 2.2 + o, o) + 0.22 * hill(s * 7 + o, 5)) * Math.min(1, (1 - Math.abs(s)) * 5);
  const leaves = (x, y, r) => { for (let k = 0, n = 10 + r * 0.7; k < n; k++) { const a = R(0, TAU), d = r * Math.sqrt(random()), e = R(3, 7) * (1 + r / 60); q.beginPath(); q.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.55, e, e * R(0.35, 0.6), R(-0.7, 0.7), 0, TAU); q.fill(); } };
  for (const [colour, high, o, crowns] of [[FAR, 150, 3, 60], [NEAR, 104, 21, 70]]) wrap(home, () => {
    const top = (s) => H - high * rise(s, o); q.fillStyle = colour; q.beginPath();
    for (let i = 0; i <= 200; i++) { const s = i / 100 - 1; q.lineTo(s * wide, i % 200 ? top(s) : H + 2); } q.fill();
    for (let i = 0; i < crowns; i++) {
      const s = R(-0.92, 0.92), x = s * wide, tall = R(6, 62) * (1 - 0.6 * s * s), r = R(14, 34) * (1 - 0.45 * Math.abs(s)), y = top(s) - tall;
      limb(x + R(-6, 6), top(s) + 8, Math.PI / 2 + R(-0.12, 0.12), tall + 8, R(3, 7), 0, 0); leaves(x, y, r); leaves(x + R(-r, r) * 0.8, y + R(2, 14), r * 0.6);
    }
    for (let i = 0; i < 46; i++) { const s = R(-0.9, 0.9); beard(s * wide, top(s) - R(0, 30), R(2, 8), R(14, 60)); }
  });
  for (let i = 0; i < 6; i++) { const x = R(-0.7, 0.7) * wide; tree(home + x, R(210, 300), R(9, 15), NEAR); wrap(home + x, () => { q.fillStyle = NEAR; for (let k = 0; k < 4; k++) leaves(R(-50, 50), H - R(190, 290), R(16, 34)); }); }
  for (let i = 0; i < 120; i++) {
    const s = R(-0.86, 0.86), y = H - 150 * rise(s, 3) * R(0.3, 1.25), r = R(1.4, 4);
    wrap(home + s * wide, () => { const g = q.createRadialGradient(0, y, 0, 0, y, r * 2.4); g.addColorStop(0, `rgba(0,0,255,${R(0.35, 1)})`); g.addColorStop(1, 'rgba(0,0,255,0)'); q.fillStyle = g; q.fillRect(-12, y - 12, 24, 24); });
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;   // (no smaller copies: they would show a seam where round meets its start)
  return t;
}

export function buildSky(root, uniforms) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 20), new THREE.ShaderMaterial({
    name: 'mire sky', side: THREE.BackSide, depthWrite: false, uniforms,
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
  m.name = 'mire sky'; m.frustumCulled = false; m.renderOrder = -9; m.userData.noCollide = m.userData.noCameraFade = true;
  root.add(m);
  return m;
}
