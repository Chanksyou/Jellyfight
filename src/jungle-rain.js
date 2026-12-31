// A shower that passes over the test jungle: a band of rain that comes in on the wind, crosses the land from one side to the other and is gone.
// Where it is, and how wet it has left each spot, is worked out from where its two ends are (`uRain`), so nothing has to be stored: the ground and
// leaves read `wetAt(p)` (dark, shining, puddles on the trails, thicker mist), the drops `rainAt(p)`. It wakes the life cycle as it comes and goes:
// the first drops burst the Puffcaps, the pools fill, and as it leaves the Heartroots wake (jungle.js `showered`).
// One draw for all of it: each drop a streak, and the ring it leaves where it lands. How often: --jungle-rain in content/look.css.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { PLAY, smooth } from './jungle-land.js';

const SPEED = 0.55;              // how fast the shower crosses (m/s)
const LONG = 18;                 // from its front to its end (m)
const DRY = 60;                  // the ground is dry once its end is this far past (m)
const EDGE = PLAY * 1.5;         // from the middle to beyond a corner (m)
const NONE = -1000;

export const RAIN = /* glsl */`
uniform vec4 uRain;      // a shower: which way it goes (x, z), how far its front has come, and its end (m; -1000: none)
float rainEdge(vec2 p) { return dot(p, uRain.xy) + 1.6 * (texture2D(uNoise, p * 0.09).r - 0.5); }
// how hard it rains at p, 0..1
float rainAt(vec2 p) { if (uRain.z < -100.0) return 0.0; float a = rainEdge(p); return smoothstep(0.0, 1.5, uRain.z - a) * (1.0 - smoothstep(0.0, 2.5, uRain.w - a)); }
// how wet it has left p, 0..1: soaked within seconds, and slow to dry
float wetAt(vec2 p) { if (uRain.z < -100.0) return 0.0; float a = rainEdge(p); return smoothstep(0.0, 3.5, uRain.z - a) * (1.0 - smoothstep(4.0, ${DRY.toFixed(1)}, uRain.w - a)); }
`;

export class Rain {
  // shared: jungleUniforms; shader: the jungle's SHARED; wind: jungle-wind.js
  constructor(root, shared, shader, wind) {
    [this.every, this.first] = LOOK.nums('jungle-rain', [150, 40]);
    this.drops = Math.max(0, Math.round(LOOK.num('jungle-rain-drops', 480)));   // how many fall round the jelly at once
    this.wind = wind; this.way = shared.uRain.value; this.clear();
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));   // (one triangle round the square a drop needs: half the count, and the pixels past it stay clear)
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'jungle rain', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, premultipliedAlpha: true,
      uniforms: { ...shared, uRainLight: { value: LOOK.num('jungle-rain-light', 1) } },
      vertexShader: `${shader}
        #include <common>
        #include <logdepthbuf_pars_vertex>
        uniform sampler2D uLand; uniform float uRainLight; varying vec3 vC; varying vec3 vUv;
        float h(float a, float b) { return fract(sin(a * 12.9898 + b * 78.233) * 43758.5453); }
        void main() {
        float id = float(gl_InstanceID / 2), ring = float(gl_InstanceID % 2), t = uT * (1.0 + 0.25 * h(id, 1.0)) + h(id, 2.0), turn = mod(floor(t), 89.0), f = fract(t);
        const float WIDE = 3.6;   // the square round the jelly it falls in (m); a drop belongs to a spot on the ground, so none slides along with the jelly
        vec2 p = uJ.xz + mod(vec2(h(id, turn + 3.0), h(id, turn + 101.0)) * WIDE - uJ.xz + WIDE * 0.5, WIDE) - WIDE * 0.5, off = abs(p - uJ.xz);
        float on = step(h(id, 5.0) + 0.02, rainAt(p)) * smoothstep(WIDE * 0.5, WIDE * 0.4, max(off.x, off.y)) * smoothstep(0.4, 0.65, length(p - uJ.xz)) * uRainLight, gone = distance(uJ, cameraPosition);   // (none lands where the jelly fights)
        vec3 foot = vec3(p.x, texture2D(uLand, onMap(p)).r + 0.007, p.y), at;
        float fall = f / 0.4, after = (f - 0.4) / 0.35;
        if (ring < 0.5) {   // falling, slanted by the wind
          on *= step(fall, 1.0);
          vec3 line = normalize(vec3(-uWind.xy * (0.12 + 0.3 * wind(p)), 1.0).xzy), side = normalize(cross(line, cameraPosition - foot));
          at = foot + line * ((1.0 - fall) * 0.85 + (position.y * 0.5 + 0.5) * 0.06) + side * position.x * max(0.0009, distance(foot, cameraPosition) * 0.0011);
          on *= smoothstep(gone + 0.15, gone + 0.6, distance(at, cameraPosition));   // (only beyond the jelly and what it fights: nothing falls across them)
        } else {            // and the ring it leaves
          on *= step(0.0, after) * step(after, 1.0) * (1.0 - after) * 0.8 * smoothstep(gone * 0.6, gone, distance(foot, cameraPosition));   // (nor any big one near the eye)
          at = foot + vec3(position.x, 0.0, position.y) * (0.002 + 0.0085 * sqrt(clamp(after, 0.0, 1.0)));
        }
        vec3 j = uJ + vec3(0.0, 0.07, 0.0) - at;
        vC = on * (uSky * (ring < 0.5 ? 0.34 : 0.14) + uMoon * canopy(p) * 0.2 + uJellyColor * uJellyLight / (dot(j, j) + uJellySoft.x + 0.01) * 0.5 + texture2D(uGlowMap, onMap(p)).rgb * uEmit * 0.9);
        vUv = vec3(position.xy, ring);
        vec4 mvPosition = viewMatrix * vec4(at, 1.0);
        gl_Position = on > 0.0 ? projectionMatrix * mvPosition : vec4(0.0, 0.0, -2.0, 1.0);
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 vC; varying vec3 vUv;
        void main() {
        #include <logdepthbuf_fragment>
        float r = (length(vUv.xy) - 0.78) / 0.16, a = vUv.z > 0.5 ? exp(-r * r) : max(0.0, 1.0 - vUv.x * vUv.x) * max(0.0, 0.5 - 0.5 * vUv.y);
        gl_FragColor = vec4(vC * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }));
    this.mesh.name = 'jungle rain'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.userData.noCollide = this.mesh.userData.noCameraFade = true;
    root.add(this.mesh);
  }

  clear() { this.way.set(1, 0, NONE, NONE); if (this.wait !== Infinity) this.wait = this.first; }   // (held off for good, by a story, it stays held)
  start() { this.way.set(this.wind.x, this.wind.z, -EDGE, -EDGE - LONG); }   // (it comes in on the wind as it blows now, and keeps its way)
  met(p, from, to) { const a = this.along(p.x, p.z); return a >= from && a < to; }
  along(x, z) { return x * this.way.x + z * this.way.y; }
  // how hard it rains at (x, z), 0..1: rainAt() in the shaders, but for its ragged edge
  at(x, z) { const a = this.along(x, z); return this.way.z <= NONE ? 0 : smooth(0, 1.5, this.way.z - a) * (1 - smooth(0, 2.5, this.way.w - a)); }

  // to.showered(from, to, leaving): its front (or its end) has just gone from one line across the land to another
  update(dt, P, low, to) {
    const W = this.way;
    if (W.z <= NONE) { if (dt > 0 && this.every > 0 && (this.wait -= dt) <= 0) this.start(); }
    else if (dt > 0) {
      const d = SPEED * dt;
      to.showered(W.z, W.z + d, false); to.showered(W.w, W.w + d, true);
      W.z += d; W.w += d;
      if (W.w > EDGE + DRY) { this.clear(); this.wait = this.every; }
    }
    this.here = this.at(P.x, P.z);
    const a = this.along(P.x, P.z);
    this.mesh.visible = W.z > a - 3.4 && W.w < a + 5.4;   // (its ragged edge has reached what falls round the jelly)
    this.mesh.geometry.instanceCount = 2 * (low ? this.drops >> 1 : this.drops);
  }
}
