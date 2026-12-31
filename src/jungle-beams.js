// Moonlight falling through the canopy's gaps: a couple of broad, faint shafts slanting down along the moon, from above the view to the
// brightest of the drifting moonlit patches near the jelly (`canopy()` in src/jungle-shader.js, worked out again here from the same noise
// picture), each a bundle of loose rays with dust drifting in it. One draw for all of it: each shaft a soft card turned about its own line
// to face the view, each mote a speck. Medium and High only. A shaft is picked slowly and fades in and out slowly.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { CELL, HALF, PLAY, smooth } from './jungle-land.js';

const MOTES = 14;         // specks of dust in each beam
const NEAR = 1.6;         // how far from the jelly a beam may fall (m), in view
const BRIGHT = 0.75;      // how bright a patch must be (canopy(), 0.12 to 1.62) to take one
const APART = 1.1;        // and from the next one (m)
const LONG = 4;           // it runs this far up toward the moon, out of view (m)

const texel = (d, n, a, b) => d[((((b % n) + n) % n) * n + (((a % n) + n) % n)) * 4] / 255;

export class Beams {
  constructor(root, uniforms, land) {
    this.n = Math.max(0, Math.min(8, Math.round(LOOK.num('jungle-beams', 2))));
    this.land = land; this.U = uniforms; this.pick = 0;
    this.slots = Array.from({ length: this.n }, () => ({ x: 0, y: 0, z: 0, k: 0, want: 0 }));
    if (!this.n) return;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = this.n * (1 + MOTES);
    this.reach = { value: new Float32Array(this.n).fill(LONG) };
    this.beams = { value: Array.from({ length: this.n }, () => new THREE.Vector4(0, 0, 0, 0)) };   // (w is how lit it is: none until the first update)
    const v = (name, d) => ({ value: LOOK.num(name, d) });
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'jungle beams', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, defines: { N: this.n },
      uniforms: { uT: uniforms.uT, uMoon: uniforms.uMoon, uMoonDir: uniforms.uMoonDir, uLand: uniforms.uLand, uNoise: uniforms.uNoise, uBeams: this.beams, uReach: this.reach, uLight: v('jungle-beam-light', 0.24), uWidth: v('jungle-beam-width', 0.34) },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        uniform vec4 uBeams[N]; uniform float uReach[N]; uniform vec3 uMoonDir, uMoon; uniform float uT, uWidth, uLight; varying vec3 vC, vUv, vAt;
        float h(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
        void main() {
        int i = gl_InstanceID; bool mote = i >= N; int slot = mote ? (i - N) % N : i; vec4 B = uBeams[slot]; float reach = uReach[slot];
        vec3 eye = normalize(cameraPosition - B.xyz), side = cross(uMoonDir, eye); float s = length(side); side /= max(s, 1e-4);
        float on = B.w * smoothstep(0.15, 0.72, reach) * smoothstep(0.3, 0.6, s) * uLight;   // seen along its own line a card is a sliver: gone
        vec4 mv;
        if (!mote) {
          vAt = B.xyz + uMoonDir * position.y * reach + side * position.x * uWidth;
          mv = viewMatrix * vec4(vAt, 1.0);
          vUv = vec3(position.xy, h(float(i))); vC = uMoon * on;
        } else {
          float k = float(i), t = fract(h(k) - uT * (0.006 + 0.01 * h(k + 7.1)));   // each drifts down its beam, slowly
          vec3 c = B.xyz + uMoonDir * t * min(1.3, reach) + side * (h(k + 3.3) - 0.5) * uWidth * 1.2 + vec3(sin(uT * 0.4 + k), 0.4 * sin(uT * 0.3 + k * 2.3), cos(uT * 0.33 + k * 1.7)) * 0.012;
          mv = viewMatrix * vec4(c, 1.0); mv.xy += vec2(position.x, position.y * 2.0 - 1.0) * 0.0035;
          vUv = vec3(position.x, position.y * 2.0 - 1.0, 2.0); vAt = mv.xyz; vC = uMoon * on * 40.0 * sin(t * 3.1416) * (0.5 + 0.5 * sin(uT * (0.7 + h(k + 1.9)) + k));
        }
        gl_Position = on > 0.0 ? projectionMatrix * mv : vec4(0.0, 0.0, -2.0, 1.0);
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform sampler2D uNoise, uLand; uniform float uT; varying vec3 vC, vUv, vAt;
        void main() {
        #include <logdepthbuf_fragment>
        float a;
        if (vUv.z > 1.5) a = max(0.0, exp(-dot(vUv.xy, vUv.xy) * 4.0) - 0.02);   // a speck
        else {   // loose rays side by side, some broad and some fine, wandering slowly; no edge at the sides, the foot, the top or close to the eye
          // Share one noise sample across the rays so the other read can fade into the actual hillside.
          vec2 streaks = texture2D(uNoise, vec2(vUv.x * 0.11 + vUv.z, vUv.y * 0.03 + uT * 0.0015)).rg;
          float ray = dot(streaks, vec2(0.65, 0.35)), side = 1.0 - vUv.x * vUv.x;
          float above = vAt.y - texture2D(uLand, vAt.xz * ${(1 / (2 * HALF)).toFixed(6)} + 0.5).r;
          a = side * side * smoothstep(0.24, 0.8, ray) * smoothstep(0.0, 0.14, above) * smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.22, 1.0, vUv.y)) * smoothstep(0.25, 0.9, distance(cameraPosition, vAt));
        }
        gl_FragColor = vec4(vC * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }));
    this.mesh.name = 'jungle beams'; this.mesh.frustumCulled = false; this.mesh.userData.noCollide = this.mesh.userData.noCameraFade = true;
    root.add(this.mesh);
    this.ahead = new THREE.Vector3();
  }

  // Trace the shaft only when picking a new patch. Check its shoulders too so
  // a cliff at one side doesn't slice a bright card in half as the view turns.
  clearLength(x, y, z) {
    const d = this.U.uMoonDir.value, r = this.mesh.material.uniforms.uWidth.value * 0.55;
    for (let t = 2 * CELL; t < LONG; t += CELL) {
      const a = x + t * d.x, b = z + t * d.z, h = y + t * d.y;
      if (this.land.at(a, b) >= h || this.land.at(a + r * d.z, b - r * d.x) >= h ||
          this.land.at(a - r * d.z, b + r * d.x) >= h) return t - CELL;
    }
    return LONG;
  }

  taken(x, z) { for (const s of this.slots) if ((s.want || s.k > 0.02) && Math.hypot(s.x - x, s.z - z) < APART) return true; return false; }
  // canopy() in the shaders: how much moon reaches the ground at (x, z) at time t
  canopy(x, z, t = this.U.uT.value) {
    const d = this.U.uNoise.value.image.data, n = this.U.uNoise.value.image.width;
    const u = (x * 0.13 + Math.sin(t * 0.21) * 0.012) * n - 0.5, v = (z * 0.13 + Math.cos(t * 0.17) * 0.012) * n - 0.5;
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    const r = (texel(d, n, i, j) * (1 - fu) + texel(d, n, i + 1, j) * fu) * (1 - fv) + (texel(d, n, i, j + 1) * (1 - fu) + texel(d, n, i + 1, j + 1) * fu) * fv;
    return 0.12 + 1.5 * smooth(0.36, 0.72, r);
  }

  update(dt, P, camera, low) {
    if (!this.n) return;
    this.mesh.visible = !low;
    if (low || dt <= 0) return;
    const S = this.slots;
    // once a second: a beam whose patch has dimmed or been left behind fades; one more may come on the brightest free patch near the jelly
    if ((this.pick -= dt) <= 0) {
      this.pick = 1;
      for (const s of S) if (s.want && (this.canopy(s.x, s.z) < BRIGHT * 0.9 || !this.seen(s.x, s.y, s.z, camera, 1.1))) s.want = 0;
      const free = S.find((s) => !s.want && s.k < 0.02);
      if (free) {
        let best = BRIGHT, bx = 0, bz = 0, reach = 0;
        for (let x = -NEAR; x <= NEAR; x += 0.1) for (let z = -NEAR; z <= NEAR; z += 0.1) {
          const X = P.x + x, Z = P.z + z;
          if (x * x + z * z > NEAR * NEAR || Math.abs(X) > PLAY - 0.1 || Math.abs(Z) > PLAY - 0.1 || this.taken(X, Z)) continue;
          const c = this.canopy(X, Z);
          if (c <= best) continue;
          const y = this.land.at(X, Z);
          if (!this.seen(X, y, Z, camera, 0.75)) continue;
          const clear = this.clearLength(X, y, Z);
          if (clear < 0.45) continue;
          best = c; bx = X; bz = Z; reach = clear;
        }
        if (best > BRIGHT) {
          free.x = bx; free.z = bz; free.y = this.land.at(bx, bz); free.want = 1;
          this.reach.value[S.indexOf(free)] = reach;
        }
      }
    }
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      s.k = Math.max(0, Math.min(1, s.k + (s.want ? 0.3 : -0.3) * dt));
      this.beams.value[i].set(s.x, s.y, s.z, s.k * smooth(BRIGHT * 0.85, 1.4, this.canopy(s.x, s.z)));
    }
  }

  // whether the foot of a beam at (x, y, z) is in view, low enough on the screen for the beam to show above it (edge: how near the sides)
  seen(x, y, z, camera, edge) {
    const q = this.ahead.set(x, y, z).project(camera);
    return Math.abs(q.x) < edge && q.y > -edge && q.y < edge - 0.35 && q.z < 1;
  }
}
