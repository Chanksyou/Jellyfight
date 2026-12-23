// The far grove: giant trunks all round the land, past where anyone can go, and the dark between them. The Elderbell's
// roots reach them too: when it beats (jungle-elder.js), a light climbs every trunk. One mesh, one draw.
import * as THREE from 'three';
import { HALF } from './jungle-land.js';
import { SHARED } from './jungle-shader.js';

const TAU = Math.PI * 2, TRUNKS = 17, SIDES = 14, RINGS = 9, TALL = 7, FAR = 11;

// trunks as [x, z, how thick, how far off it is 0..1], none in front of another
export function trunks(random) {
  return Array.from({ length: TRUNKS }, (_, i) => {
    const a = (i + (random() - 0.5) * 0.5) / TRUNKS * TAU, off = [0, 0.6, 0.25, 1][i % 4], c = Math.cos(a), s = Math.sin(a), thick = 0.22 + 0.3 * random();
    const r = HALF / Math.max(Math.abs(c), Math.abs(s)) + 0.35 + thick * 2.4 + off * 2.2;   // (outside the square of the land, buttresses and all)
    return [c * r, s * r, thick, off];
  });
}

export function buildGrove(root, uniforms, land, random) {
  const at = [], nor = [], way = [], ix = [];
  const grid = (nu, nv, f) => { const from = at.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const [p, n, w] = f(i / nu, j / nv); at.push(...p); nor.push(...n); way.push(...w); if (i && j) { const k = from + i * (nv + 1) + j; ix.push(k, k - nv - 1, k - 1, k - 1, k - nv - 1, k - nv - 2); } } };
  const foot = land.low - 0.6;
  for (const [x, z, R, off] of trunks(random)) {
    const twist = random() * TAU, lobes = 5 + (random() * 3 | 0), lean = (random() - 0.5) * 0.8, own = random() * 9;
    grid(RINGS, SIDES, (u, v) => {   // buttressed at the foot, fluted all the way up, turning as it goes
      const y = u * u * TALL, a = v * TAU, flare = Math.exp(-y / 0.75), r = R * (0.8 + 1.5 * flare) * (1 + (0.09 + 0.3 * flare) * Math.sin(a * lobes + twist + y * 0.5));
      return [[x + Math.cos(a) * r + lean * u * u, foot + y, z + Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], [y, a + own, off]];
    });
    for (let q = 0; q < 5; q++) {    // shelves that grow out of it, lit underneath, on the side facing the land
      const y = 1 + q * 0.55 + random() * 0.4, a = Math.atan2(-z, -x) + (random() - 0.5) * 1.9, w = R * (0.35 + 0.4 * random()), bx = x + lean * y / TALL + Math.cos(a) * R * 0.78, bz = z + Math.sin(a) * R * 0.78;
      grid(2, 6, (u, v) => { const t = a + (v - 0.5) * Math.PI, d = w * u; return [[bx + Math.cos(t) * d, foot + y + 0.05 * w * Math.sin(u * 3), bz + Math.sin(t) * d], [0, -1, 0], [y, u, -1 - off]]; });
    }
  }
  grid(1, 32, (u, v) => { const a = -v * TAU; return [[Math.cos(a) * FAR, foot - 3 + u * (TALL + 6), Math.sin(a) * FAR], [0, 1, 0], [u, a, 3]]; });   // the dark behind them
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aWay', new THREE.Float32BufferAttribute(way, 3)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'jungle grove', uniforms, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 aWay;      // how high up, round it, how far off (below 0 a shelf: -1 less that; 3 the dark behind)
      varying vec3 vAt, vN, vWay;
      void main() { vAt = position; vN = normal; vWay = aWay; vec4 mvPosition = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${SHARED}
      uniform vec3 uBell, uBellHeart; uniform float uBeat, uBloom;
      varying vec3 vAt, vN, vWay;
      void main() {
        #include <logdepthbuf_fragment>
        float y = vWay.x, off = vWay.z < 0.0 ? -1.0 - vWay.z : vWay.z;
        vec3 dark = uHaze * 0.5;
        if (off > 2.0) {         // far trees, nothing but shapes
          float bole = smoothstep(0.42, 0.6, texture2D(uNoise, vec2(vWay.y * 0.95493, 0.3)).r);
          gl_FragColor = vec4(mix(uHaze * (0.95 - 0.55 * vWay.x), dark * 0.6, bole * 0.7), 1.0);
        } else {
          if (distance(vAt, cameraPosition) < 1.1) discard;
          // the light that left the Elderbell on its last beat, climbing
          float up = y - (uBeat - 1.6) * 1.9, rise = smoothstep(0.35, 0.0, up) * smoothstep(-2.2, 0.0, up) * (0.4 + 0.6 * uBloom), near = 1.0 - 0.62 * off;
          vec3 c;
          if (vWay.z < 0.0) c = mix(uBell, uBellHeart, 0.75) * (0.05 + 0.3 * vWay.y * vWay.y * (0.5 + rise * 1.6)) * uEmit;
          else {
            vec4 k = texture2D(uNoise, vec2(vWay.y * 0.31831, y * 0.12)), f = texture2D(uNoise, vec2(vWay.y * 0.159155 + y * 0.03, y * 0.07));
            float lit = max(0.0, dot(vN, uMoonDir) + 0.35);
            c = mix(uHaze * 0.55, uUnder, 0.35) * (0.35 + 1.0 * k.g) * (0.5 + lit);
            float vein = smoothstep(0.045, 0.0, abs(f.r - 0.5)) + 0.6 * smoothstep(0.045, 0.0, abs(f.a - 0.45));
            c += uBell * uEmit * vein * (0.08 + 0.75 * rise);
          }
          c = mix(uHaze * 0.8, c, near * smoothstep(${TALL.toFixed(1)}, 3.5, y));
          gl_FragColor = vec4(mix(c, uMist, 0.3 * smoothstep(1.4, 0.2, y)), 1.0);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.name = 'the far grove'; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true;
  root.add(m);
  return m;
}
