// The Sourmere's sky, and what stands along the edge of the world: drowned trees all the way round, near ones over far ones, and
// behind the shelf the jungle's own cliff with its lights still burning.
//
// It is one function in the shaders, `skyAt(direction)`. The dome asks it for what is behind everything, and the black water
// (mire-water.js) asks it again for what it mirrors, so the moon and every far trunk stand in the pools the right way round for nothing.
// The trees are one small picture wrapped round the horizon, drawn here from the seed.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { rng } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';

const TAU = Math.PI * 2, W = 2048, H = 192, UP = 0.62;   // the picture, and how far up the sky it reaches (as rise over run)

export const SKY = /* glsl */`
uniform sampler2D uSkyline; uniform vec3 uAirLow, uAirHigh, uMoonGlow, uJungleGlow; uniform vec2 uHomeWay; uniform vec3 uMoonAt;
float mooned(vec3 d) { return max(0.0, dot(d, uMoonAt)); }
// what far things sink into, looking this way: the haze, with the moon in it, and the jungle's glow on its side
vec3 hazeOf(vec3 d) { vec2 l = normalize(d.xz + 1e-5); float m = max(0.0, dot(l, normalize(uMoonDir.xz))); return uHaze + uMoonGlow * (0.022 * m * m + 0.04 * pow(m, 14.0)) + uJungleGlow * pow(max(0.0, dot(l, uHomeWay)), 6.0) * 0.035; }
vec3 skyAt(vec3 d) {
  float up = max(d.y, 0.0), m = mooned(d);
  vec2 c = d.xz / (up + 0.2);
  float cloud = texture2D(uNoise, c * 0.085 + uT * vec2(0.0016, 0.0009)).r * 0.62 + texture2D(uNoise, c * 0.23 - uT * vec2(0.0012, -0.002)).g * 0.38, thick = smoothstep(0.38, 0.66, cloud);
  vec3 col = mix(hazeOf(d), mix(uAirLow, uAirHigh, smoothstep(0.05, 0.7, up)), smoothstep(0.0, 0.16, up));
  col *= mix(1.0, 0.72 + 0.55 * thick, smoothstep(0.0, 0.24, up));
  col += uMoonGlow * (smoothstep(0.9983, 0.9988, m) * 4.0 * (1.0 - 0.75 * thick) + pow(m, 220.0) * 0.55 + pow(m, 26.0) * 0.2 * (0.5 + thick) + pow(m, 7.0) * 0.5 * thick * (1.0 - thick));
  // what stands along the edge of it
  vec4 line = texture2D(uSkyline, vec2(atan(d.z, d.x) * 0.1591549 + 0.5, up / max(1e-3, length(d.xz)) * ${(1 / UP).toFixed(4)}));
  vec3 air = hazeOf(d); float mist = smoothstep(0.24, 0.0, up); line.rg *= smoothstep(0.004, 0.075, up + 0.008 * sin(atan(d.z, d.x) * 5.0 + uT * 0.03) + 0.006 * sin(atan(d.z, d.x) * 13.0 - uT * 0.05));   // (they stand up out of the mist)
  col = mix(col, air * 0.8, smoothstep(0.1, 0.62, line.g) * (0.85 - 0.35 * mist));
  col = mix(col, air * mix(0.24, 0.62, mist), smoothstep(0.1, 0.6, line.r) * 0.96);
  return col + uJungleGlow * line.b * line.b * 0.9;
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
  const c = document.createElement('canvas'), q = c.getContext('2d'), R = (a, b) => a + (b - a) * random();
  c.width = W; c.height = H; q.fillStyle = '#000'; q.fillRect(0, 0, W, H); q.globalCompositeOperation = 'lighter'; q.lineCap = 'round'; q.lineJoin = 'round';
  const wrap = (x, draw) => { for (const o of [-W, 0, W]) if (x + o > -400 && x + o < W + 400) { q.save(); q.translate(x + o, 0); draw(); q.restore(); } };
  const home = (Math.atan2(land.home.sz, land.home.sx) / TAU + 0.5) * W, off = (x) => { const d = Math.abs(x - home) % W; return Math.min(d, W - d); };
  // a drowned tree: a bare trunk, bent a little, broken off or tapering to a few crooked arms, lichen hanging from them
  const tree = (x, tall, thick, colour) => {
    const lean = R(-0.12, 0.12), bend = R(-0.1, 0.1), snapped = random() < 0.35, arms = [], at = (u) => [(lean * u + bend * Math.sin(u * 3)) * tall, H - tall * u];
    const limb = (x0, y0, a, l, t, deep) => {
      const x1 = x0 + Math.cos(a) * l, y1 = y0 - Math.sin(a) * l, mx = (x0 + x1) / 2 + R(-0.18, 0.18) * l, my = (y0 + y1) / 2 + R(-0.05, 0.16) * l;
      arms.push([x0, y0, mx, my, x1, y1, t]);
      if (deep) for (let k = 0; k < 2; k++) limb(x1 + (mx - x1) * R(0, 0.5), y1 + (my - y1) * R(0, 0.5), a + R(-0.9, 0.9), l * R(0.4, 0.65), t * 0.6, deep - 1);
    };
    for (let i = 0, n = 2 + (random() * 4 | 0); i < n; i++) { const [X, Y] = at(R(0.45, snapped ? 0.92 : 1)); limb(X, Y, R(0, 1) < 0.5 ? R(0.2, 1.1) : Math.PI - R(0.2, 1.1), tall * R(0.12, 0.3), thick * 0.3, 1); }
    const hang = Array.from({ length: 5 + (random() * 6 | 0) }, () => { const b = arms[random() * arms.length | 0], u = R(0.3, 1); return [b[0] + (b[4] - b[0]) * u, b[1] + (b[5] - b[1]) * u, tall * R(0.05, 0.16), R(1, 2.4)]; });
    wrap(x, () => {
      q.fillStyle = q.strokeStyle = colour; q.beginPath();
      const n = 10, w = (u) => thick * (0.5 + 0.7 * Math.exp(-u * 9)) * (1 - (snapped ? 0.35 : 0.82) * u);
      for (let i = 0; i <= n; i++) { const [X, Y] = at(i / n); q.lineTo(X - w(i / n), Y); }
      if (snapped) { const [X, Y] = at(1); q.lineTo(X - w(1) * 0.3, Y - thick * 1.6); q.lineTo(X + w(1) * 0.2, Y - thick * 0.3); q.lineTo(X + w(1) * 0.8, Y - thick * 0.9); }
      for (let i = n; i >= 0; i--) { const [X, Y] = at(i / n); q.lineTo(X + w(i / n), Y); }
      q.fill();
      for (const [a, b, d, e, f, g, t] of arms) { q.lineWidth = Math.max(0.8, t); q.beginPath(); q.moveTo(a, b); q.quadraticCurveTo(d, e, f, g); q.stroke(); }
      for (const [X, Y, l, t] of hang) { q.lineWidth = t; q.beginPath(); q.moveTo(X, Y); q.quadraticCurveTo(X + 1, Y + l * 0.6, X - 1, Y + l); q.stroke(); }
    });
  };
  const ground = (tall, colour, seed) => { q.fillStyle = colour; q.beginPath(); q.moveTo(0, H); for (let x = 0; x <= W; x += 6) { const t = x / W * TAU; q.lineTo(x, H - tall * (1 + 0.35 * Math.sin(t * 7 + seed) + 0.25 * Math.sin(t * 17 + seed * 2) + 0.2 * Math.sin(t * 41 + seed))); } q.lineTo(W, H); q.fill(); };
  ground(9, '#00ff00', 2); ground(4.5, '#ff0000', 5);
  for (let i = 0; i < 74; i++) { const x = R(0, W); tree(x, R(26, 78) * (off(x) < 260 ? 0.6 : 1), R(1.4, 3.2), '#00ff00'); }
  for (let i = 0; i < 25; i++) { const x = (i + R(-0.35, 0.35)) / 25 * W; if (off(x) > 210) tree(x, R(60, 150), R(3.4, 8), '#ff0000'); }
  // the jungle: its cliff, and the crowns heaped up on it, its lights among them
  for (let i = 0; i < 150; i++) {
    const s = R(-1, 1), x = home + s * 270, high = 112 * Math.sqrt(1 - s * s * 0.96) * R(0.55, 1), r = R(8, 26);
    wrap(x, () => { q.fillStyle = i % 3 ? '#ff0000' : '#00ff00'; for (let k = 0; k < 6; k++) { q.beginPath(); q.ellipse(R(-r, r), H - high + R(-r, r) * 0.4, r * R(0.4, 0.8), r * R(0.25, 0.5), R(-0.5, 0.5), 0, TAU); q.fill(); } q.fillRect(-r * 0.6, H - high, r * 1.2, high); });
  }
  for (let i = 0; i < 9; i++) tree(home + R(-200, 200), R(130, 180), R(8, 13), '#ff0000');
  for (let i = 0; i < 90; i++) {
    const s = R(-1, 1), y = H - 108 * Math.sqrt(1 - s * s) * R(0.15, 1), r = R(1, 2.6);
    wrap(home + s * 240, () => { const g = q.createRadialGradient(0, y, 0, 0, y, r * 2.4); g.addColorStop(0, `rgba(0,0,255,${R(0.35, 1)})`); g.addColorStop(1, 'rgba(0,0,255,0)'); q.fillStyle = g; q.fillRect(-8, y - 8, 16, 16); });
  }
  wrap(home, () => { const g = q.createRadialGradient(0, H - 40, 0, 0, H - 40, 190); g.addColorStop(0, 'rgba(0,0,255,0.42)'); g.addColorStop(1, 'rgba(0,0,255,0)'); q.fillStyle = g; q.fillRect(-200, 0, 400, H); });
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
