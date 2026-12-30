// Loose material follows the relief. The small pieces live in the unused alpha of
// the land's paint, the larger broken shelves share one static, non-solid mesh.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALF, PLAY, rng } from './jungle-land.js';
import { LOOK } from './look.js';
import { lit, SHARED } from './jungle-shader.js';

const turn = 2 * Math.PI;

// A stamp has a soft contact edge, a darker half and a raised, lit face.
// Its outline and internal ridges depend on what falls here.
function stamp(place, chip) {
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const q = c.getContext('2d'); q.translate(24, 24);
  const shape = new Path2D(chip ? 'M-18 -2 L-9 -12 L9 -10 L17 1 L6 11 L-13 8Z'
    : place === 'jungle' ? 'M-21 1 Q-9 -16 7 -7 L4 -4 L10 -5 L22 -1 Q7 5 4 8 Q-6 12 -21 1'
    : place === 'mire' ? 'M-22 5 Q-7 -7 14 -5 L21 -3 L14 -2 L18 0 Q-2 -2 -22 8Z'
    : place === 'shore' ? 'M-21 0 L-4 -13 L14 -9 L21 1 L6 12 L-13 9Z'
    : 'M-15 0 Q-8 -15 11 -15 Q23 -1 12 14 Q-3 16 -15 0');
  q.fillStyle = 'rgba(0,0,0,.38)'; q.translate(1, 4); q.fill(shape); q.translate(-1, -4);
  q.globalCompositeOperation = 'copy'; q.save(); q.clip(shape);
  const g = q.createLinearGradient(0, -10, 0, 9);
  for (const [t, a] of [[0, 1], [0.48, 0.84], [0.51, 0.51], [1, 0.7]]) g.addColorStop(t, 'rgba(0,0,0,' + a + ')');
  q.fillStyle = g; q.fillRect(-24, -24, 48, 48);
  q.globalCompositeOperation = 'destination-out'; q.strokeStyle = 'rgba(0,0,0,.48)'; q.lineWidth = 2;
  if (!chip && place === 'coast') for (let i = -2; i <= 2; i++) { q.beginPath(); q.moveTo(-15, 0); q.lineTo(18, i * 6); q.stroke(); }
  q.restore();
  return c;
}

// bare(x, z): where the land is drawn as something else, lower than it is stood on, so nothing can lie there
export function weatherGround(place, land, seed, root, uniforms, q, bare = () => false) {
  const random = rng(seed + 7153), n = q.canvas.width, scale = n / (2 * HALF);
  const bits = stamp(place, false), chip = stamp(place, true), mask = document.createElement('canvas');
  mask.width = mask.height = n;
  const ink = mask.getContext('2d'), { at } = land;
  uniforms.uFlake = { value: lit(place + '-flake', '#b69264') };
  const pos = [], tone = [];
  function point(p) { pos.push(p[0], p[1], p[2]); tone.push(p[3]); }
  function ledge(x, z, a, r) {
    const c = Math.cos(a), s = Math.sin(a), y = at(x, z), v = 0.76 + 0.68 * random();
    // Follow the contour along the bank. Bury the skirt at each corner so
    // even a sloping bank cannot leave a daylight gap under a shard.
    const rim = [], foot = [], sides = 5 + Math.floor(random() * 3), h = Math.min(0.018, r * 0.34);
    for (let i = 0; i < sides; i++) {
      const b = (i + 0.35 * random()) * turn / sides, u = r * Math.cos(b) * (0.62 + 0.56 * random()), w = r * Math.sin(b) * 0.59;
      const X = x + u * c - w * s, Z = z + u * s + w * c, floor = at(X, Z);
      rim.push([X, Math.min(floor + h * 1.25, y + h * (random() * 0.9 - 0.4)), Z, v * (0.55 + 0.62 * random())]);
      const flare = 0.45 + 0.27 * Math.sin(3 * b);
      const X0 = X + (X - x) * flare, Z0 = Z + (Z - z) * flare;
      foot.push([X0, Math.min(floor, at(X0, Z0)) - r * 0.18, Z0, 0.22 * v]);
    }
    const peak = [x, y + h, z, v * 1.28];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      point(peak); point(rim[j]); point(rim[i]);
      point(rim[i]); point(rim[j]); point(foot[i]);
      point(foot[i]); point(rim[j]); point(foot[j]);
    }
  }
  for (let i = 0; i < 920; i++) {
    const x = (2 * random() - 1) * PLAY, z = (2 * random() - 1) * PLAY;
    const dx = at(x + 0.06, z) - at(x - 0.06, z), dz = at(x, z + 0.06) - at(x, z - 0.06);
    const slope = Math.hypot(dx, dz) / 0.12, a = Math.atan2(dx, -dz) + random() * 0.48 - 0.24;
    const c = Math.cos(a), s = Math.sin(a);
    if (slope > 0.62 && pos.length / 9 < 3600) {
      const size = (0.038 + 0.05 * random()) / Math.max(1, Math.min(1.9, slope * 1.1));
      for (let j = -1; j <= 1; j++) {
        const u = j * size * (0.85 + random() * 0.55), w = size * random() * 0.65;
        const X = x + c * u - s * w, Z = z + s * u + c * w;
        if (!bare(X, Z)) ledge(X, Z, a + random() * 0.6 - 0.3, size * (j ? 0.35 + 0.52 * random() : 1));
      }
    }
    if (slope > 1.3) continue;
    const count = 3 + Math.floor(12 * random()), big = 0.65 + random() * 0.75;
    for (let j = 0; j < count; j++) {
      const u = (random() - random()) * 0.24, w = (random() - random()) * 0.11;
      const b = a + (random() - random()) * 2.8, X = x + c * u - s * w, Z = z + s * u + c * w;
      const small = random() < 0.55, width = (small ? 0.019 + 0.037 * random() : 0.056 + 0.067 * random()) * scale * big;
      ink.setTransform(Math.cos(b), Math.sin(b), -Math.sin(b), Math.cos(b), (X + HALF) * scale, (Z + HALF) * scale);
      ink.globalAlpha = 0.72 + random() * 0.28;
      ink.drawImage(small ? chip : bits, -width / 2, -width / 2, width, width);
    }
  }
  q.save(); q.filter = 'none'; q.globalCompositeOperation = 'destination-out'; q.globalAlpha = 0.8; q.drawImage(mask, 0, 0); q.restore();
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aTone', new THREE.Float32BufferAttribute(tone, 1));
  g = mergeVertices(g); g.computeVertexNormals();   // (worn round: light runs over the corners, so no flat triangle shows)
  const mat = new THREE.ShaderMaterial({
    name: 'broken ledges', uniforms: { ...uniforms, uHaze: uniforms.uViewHaze || uniforms.uHaze, uStone: { value: lit(place + '-ledge', '#665e51') } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      ${SHARED}
      uniform sampler2D uPaint; uniform vec3 uStone;
      attribute float aTone; varying vec3 vLight, vAt; varying float vFog;
      void main() {
        vec2 uv0 = onMap(position.xz);
        float shade = texture2D(uPaint, uv0).g;
        vec3 j = uJ + vec3(0.0, 0.07, 0.0) - position;
        vec3 light = mix(uUnder, uSky, normal.y * 0.5 + 0.5) * uNight + uMoon * max(dot(normal, uMoonDir), 0.0) * (1.0 - shade);
        light += uJellyColor * uJellyLight / (dot(j, j) + uJellySoft.x) * (0.25 + 0.75 * max(dot(normal, normalize(j)), 0.0));
        vLight = uStone * aTone * (light + 2.0 * uEmit * texture2D(uGlowMap, uv0).rgb);
        vAt = position;
        vec4 mv = viewMatrix * vec4(position, 1.0);
        vFog = hazeAt(-mv.z);
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      ${SHARED}
      varying vec3 vLight, vAt; varying float vFog;
      void main() {
        #include <logdepthbuf_fragment>
        // Cross the grain on two planes so a steep face never stretches it into streaks.
        vec4 grit = texture2D(uNoise, vAt.xz * 4.2 + vAt.y * vec2(2.3, 0.5));
        vec4 grain = texture2D(uNoise, vec2(vAt.x - vAt.z + vAt.y * 0.4, vAt.y + 0.28 * (vAt.x + vAt.z)) * 9.0);
        grit = mix(grit, grain, 0.45);
        float layer = fract(dot(vAt, vec3(1.8, 22.0, -2.3)) + grit.g * 0.85);
        float fissure = smoothstep(0.05, 0.22, abs(layer - 0.5) + fwidth(vAt.y) * 15.0);
        vec3 col = vLight * (0.43 + 1.35 * grit.x) * mix(0.69, 1.0, fissure);
        col *= mix(vec3(0.63, 0.57, 0.54), vec3(1.2, 1.25, 1.08), smoothstep(0.35, 0.62, grit.b));
        gl_FragColor = vec4(mix(col, ${uniforms.uForestWay ? 'forestAir(vAt - cameraPosition)' : 'uHaze'}, vFog), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'broken ledges'; mesh.userData.noCollide = mesh.userData.noCameraFade = true; root.add(mesh);
}
