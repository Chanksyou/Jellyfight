// What moves through the Sourmere's air besides the wind, the spores and the ash (mire.js makeAir).
//
//   Sigh     every few breaths the Underbell lets a deep one go, and it rolls out over the whole bog as one slow, ragged front. Whatever it
//            passes answers in its own way, and nothing is told to: the mist and the plants read it in their shaders (`sighAt`, jungle-wind.js),
//            and here `at(x, z)` says the same to the pools, the plants that eat, the small animals, the flames and the sound. Near the end of
//            the night they come one after another, and stronger (`near`); at the end of it she draws one in from the whole bog (`draw`: mire-hush.js)
//   Vapour   thin and pale, curling up off sour water and nowhere else, so it marks what hurts and does nothing itself. The more gas a pool
//            holds the more of it there is. It thins out before the jelly and before every bug: it never hides a fight
import * as THREE from 'three';
import { LOOK } from './look.js';
import { smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { MIRE } from './mire-water.js';
import { BREATH } from './mire-land.js';
import { upload } from './batch.js';

const FAR = 5.2;       // m: from the middle to the corners of the way

export class Sigh {
  // now: the shaders' `uSigh` (jungle-wind.js)
  constructor(now) { this.now = now; [this.every, this.speed, this.strong] = LOOK.nums('mire-sigh', [6, 0.6, 1]); this.breath = null; this.wait = 2; this.count = 0; this.deep = 0; this.near = 0; this.held = false; }
  // t: the bog's own time. She lets a breath go halfway through it (mire-underbell.js)
  update(t, dt) {
    if (this.held) return;
    const S = this.now, breath = Math.floor(t / BREATH - 0.75);
    if (breath !== this.breath) { this.wait = Math.min(this.wait, 1 + Math.round((this.every - 1) * (1 - this.near))); if (this.breath !== null && --this.wait <= 0) this.go(); this.breath = breath; }
    this.deep += ((this.wait === 1 && (t / BREATH + 0.25) % 1 > 0.4 ? 1 : 0) - this.deep) * Math.min(1, dt * 1.2);   // (the breath before it, she draws in deep)
    if (S.y > 0) { S.x += this.speed * (1 + 0.35 * this.near) * dt; S.y = this.strong * (1 + 0.35 * this.near) * smooth(FAR + 1.6, FAR - 1.4, S.x); }
  }
  // she draws breath: a front that starts at the far corners and comes in, bowing everything to her as it passes. u: how far along (0..1)
  draw(u, strong) { this.held = true; this.now.set(FAR * 1.15 * (1 - u), -strong * smooth(0, 0.12, u) * smooth(1, 0.82, u)); this.deep = 0; }
  go() { this.now.set(0.35, this.strong); this.wait = this.every; this.count++; }
  still() { this.now.set(0, 0); this.deep = this.near = 0; this.held = false; }
  // how strongly it blows at (x, z), 0..1: the shader's sighAt, but for its ragged edge
  at(x, z) { const S = this.now; if (S.y <= 0) return 0; const d = Math.sqrt(x * x + z * z) - S.x; return d > 0.25 || d < -1.5 ? 0 : S.y * smooth(0.25, -0.1, d) * smooth(-1.5, -0.2, d); }
}

const ROWS = 7;
export class Vapour {
  constructor(mire) {
    const { root, uniforms, land, random } = mire, g = new THREE.InstancedBufferGeometry(), at = [], ix = [], foot = []; this.pools = []; this.mire = mire;
    for (let i = 0; i <= ROWS; i++) for (const s of [-1, 1]) { at.push(s, i / ROWS, 0); if (i && s > 0) { const q = i * 2; ix.push(q - 2, q - 1, q, q - 1, q + 1, q); } }
    // a few to a pool, well inside its edge
    for (const p of land.sours) for (let k = 0, n = 2 + Math.round(p.r * 8), t = 0; k < n && t < 90; t++) {
      const a = random() * Math.PI * 2, r = p.r * 0.75 * Math.sqrt(random()), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => land.sour(x + i * 0.05, z + j * 0.05) < 0.8 || land.at(x + i * 0.05, z + j * 0.05) > -0.01)) continue;
      foot.push(x, z, 0.19 + 0.13 * random(), random()); this.pools.push(p); k++;
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); g.setAttribute('aFoot', new THREE.InstancedBufferAttribute(new Float32Array(foot), 4));
    g.setAttribute('aThick', this.thick = new THREE.InstancedBufferAttribute(new Float32Array(this.pools.length), 1).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = this.pools.length;
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'mire vapour', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...uniforms, uVapour: { value: lit('mire-vapour', '#dfe3c4') }, uVapourK: { value: LOOK.num('mire-vapour-thick', 1) } },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec4 aFoot; attribute float aThick; varying vec4 vOn; varying vec3 vLight; varying float vAir;
        ${SHARED}${MIRE}
        void main() {
          float t = position.y, seed = aFoot.w, turns = uT / (6.0 + 4.0 * seed) + seed * 7.0, age = fract(turns), again = floor(turns) * 2.4 + seed * 40.0;
          vec2 foot = aFoot.xy + 0.045 * vec2(cos(again), sin(again)), out_ = normalize(foot + 1e-4);      // (it doesn't come up twice from one place)
          vec3 at = vec3(foot.x, tide(length(foot)) + 0.003, foot.y), eye = cameraPosition - at; vec2 side = normalize(vec2(-eye.z, eye.x) + 1e-5);
          // up, winding as it goes, over with the wind, and rolled right over by a breath going by
          float tall = aFoot.z * (0.55 + 0.6 * age), blow = sighAt(foot);
          at.y += tall * t * (1.0 - 0.35 * blow);
          at.xz += side * (position.x * (0.032 + 0.062 * t) + t * 0.036 * sin(t * 4.5 - uT * 0.7 + seed * 50.0)) + uWind.xy * t * t * (0.012 + 0.04 * wind(foot)) + out_ * t * 0.12 * blow;
          vec3 mid = at - uJ - vec3(0.0, 0.04, 0.0), look = cameraPosition - uJ; float along = clamp(dot(mid, look) / dot(look, look), 0.0, 1.0);
          float clear = smoothstep(0.1, 0.24, length(mid)) * (1.0 - smoothstep(0.02, 0.08, along) * smoothstep(0.26, 0.1, distance(mid, look * along))) * smoothstep(0.35, 0.7, length(eye));
          vOn = vec4(position.x, t, seed + floor(turns) * 0.37, aThick * sin(3.1416 * age) * clear);
          vec3 to = uJ + vec3(0.0, 0.06, 0.0) - at; vLight = uSky * 0.55 + uMoon * canopy(foot) * 0.35 + uJellyColor * uJellyLight / (dot(to, to) + 0.02);
          vec4 mvPosition = viewMatrix * vec4(at, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec4 vOn; varying vec3 vLight; varying float vAir; uniform vec3 uVapour, uSour; uniform float uVapourK;
        ${SHARED}
        void main() {
          #include <logdepthbuf_fragment>
          // two strands winding round each other, coming apart and fraying as they go up
          float t = vOn.y, z = vOn.z * 20.0, lap = texture2D(uNoise, vec2(vOn.x * 0.16 + vOn.z, t * 0.42 - uT * 0.05)).g - 0.5, X = vOn.x + lap * 1.6 * t;
          float c = sin(t * 5.5 - uT * 0.7 + z), wide = 0.14 + 0.3 * t, a0 = (X - 0.42 * t * c) / wide, a1 = (X + 0.5 * t * cos(t * 4.0 - uT * 0.55 + z)) / (wide * 0.8);
          float body = exp(-a0 * a0) + 0.65 * exp(-a1 * a1), torn = smoothstep(0.32, 0.6, texture2D(uNoise, vec2(X * 0.3 + vOn.z * 3.0, t * 0.5 - uT * 0.08)).a);
          float a = min(1.0, body) * mix(1.0, torn, 0.35 + 0.65 * t) * smoothstep(1.0, 0.7, abs(vOn.x)) * smoothstep(0.0, 0.08, t) * (1.0 - t) * vOn.w * uVapourK * (1.0 - vAir);
          gl_FragColor = vec4(uVapour * (vLight + 0.12) + uSour * uEmit * 0.08 * (1.0 - t), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor *= a;
        }`,
    }));
    m.name = 'mire vapour'; m.frustumCulled = false; m.renderOrder = -0.5; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
  }
  // ten times a second, after the pools' gas (mire.js seep)
  update(bugs, eye) {
    const a = this.thick.array, F = this.mesh.geometry.attributes.aFoot.array;
    for (let i = 0; i < a.length; i++) {
      const x = F[i * 4] - eye.x, z = F[i * 4 + 1] - eye.z, d = Math.sqrt(x * x + z * z) + 1e-5; let k = smooth(0.05, 0.85, this.pools[i].gas);
      for (let j = 0; k > 0 && j < bugs.length; j++) {      // seen through it, however far behind it: how far beside it, and how high up it, the eye finds the bug
        const e = bugs[j]; if (e.dead || e.proxy) continue;
        const X = e.pos.x - eye.x, Z = e.pos.z - eye.z, on = (X * x + Z * z) / d; if (on < d - 0.12) continue;
        const near = d / on, side = Math.abs(X * z - Z * x) / d * near, up = eye.y + (e.pos.y - eye.y) * near;
        if (up < F[i * 4 + 2] * 1.3 + e.r) k = Math.min(k, smooth(0.09, 0.2, side - e.r * near));
      }
      a[i] += (k - a[i]) * 0.4;
    }
    upload(this.thick, a.length);
  }
}
