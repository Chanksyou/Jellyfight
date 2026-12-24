// Moonlight falling through the canopy's gaps: a few faint beams slanting down along the moon to the brightest of the drifting moonlit
// patches near the jelly (`canopy()` in src/jungle-shader.js, worked out again here from the same noise picture), with dust drifting in them.
// One draw for all of it: each beam a soft card turned about its own line to face the view, each mote a speck. Medium and High only.
// A beam is picked slowly, fades in and out, and fades away wherever it would lie over the jelly or a bug near it.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { PLAY, smooth } from './jungle-land.js';

const MOTES = 7;          // specks of dust in each beam
const NEAR = 1.1;         // how far from the jelly a beam may fall (m), in view
const BRIGHT = 0.75;      // how bright a patch must be (canopy(), 0.12 to 1.62) to take one
const LIFT = 0.11;        // a beam stops this far above the ground, over the ferns and moss
const LONG = 0.6;         // and runs this far up toward the moon (m)

const texel = (d, n, a, b) => d[((((b % n) + n) % n) * n + (((a % n) + n) % n)) * 4] / 255;

export class Beams {
  constructor(root, uniforms, land) {
    this.n = Math.max(0, Math.min(8, Math.round(LOOK.num('jungle-beams', 5))));
    this.land = land; this.U = uniforms; this.pick = 0;
    this.slots = Array.from({ length: this.n }, () => ({ x: 0, y: 0, z: 0, k: 0, want: 0, clear: 1 }));
    if (!this.n) return;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = this.n * (1 + MOTES);
    this.beams = { value: Array.from({ length: this.n }, () => new THREE.Vector4()) };
    const v = (name, d) => ({ value: LOOK.num(name, d) });
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'jungle beams', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, defines: { N: this.n },
      uniforms: { uT: uniforms.uT, uMoon: uniforms.uMoon, uMoonDir: uniforms.uMoonDir, uNoise: uniforms.uNoise, uBeams: this.beams, uLight: v('jungle-beam-light', 0.6), uWidth: v('jungle-beam-width', 0.04), uLong: { value: LONG } },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        uniform vec4 uBeams[N]; uniform vec3 uMoonDir, uMoon; uniform float uT, uWidth, uLong, uLight; varying vec3 vC; varying vec3 vUv;
        float h(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
        void main() {
        int i = gl_InstanceID; bool mote = i >= N; vec4 B = uBeams[mote ? (i - N) % N : i];
        vec3 eye = normalize(cameraPosition - B.xyz), side = cross(uMoonDir, eye); float s = length(side); side /= max(s, 1e-4);
        float on = B.w * smoothstep(0.3, 0.6, s) * uLight;   // seen along its own line a card is a sliver: gone
        vec4 mv;
        if (!mote) {
          mv = viewMatrix * vec4(B.xyz + uMoonDir * position.y * uLong + side * position.x * uWidth * mix(1.3, 0.8, position.y), 1.0);
          vUv = vec3(position.xy, h(float(i))); vC = uMoon * on;
        } else {
          float k = float(i), t = fract(h(k) - uT * (0.006 + 0.01 * h(k + 7.1)));   // each drifts down its beam, slowly
          vec3 c = B.xyz + uMoonDir * t * uLong * 0.7 + side * (h(k + 3.3) - 0.5) * uWidth * 1.4 + vec3(sin(uT * 0.4 + k), 0.4 * sin(uT * 0.3 + k * 2.3), cos(uT * 0.33 + k * 1.7)) * 0.012;
          mv = viewMatrix * vec4(c, 1.0); mv.xy += vec2(position.x, position.y * 2.0 - 1.0) * 0.0035;
          vUv = vec3(position.x, position.y * 2.0 - 1.0, 2.0); vC = uMoon * on * 9.0 * sin(t * 3.1416) * (0.5 + 0.5 * sin(uT * (0.7 + h(k + 1.9)) + k));
        }
        gl_Position = on > 0.0 ? projectionMatrix * mv : vec4(0.0, 0.0, -2.0, 1.0);
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform sampler2D uNoise; uniform float uT; varying vec3 vC; varying vec3 vUv;
        void main() {
        #include <logdepthbuf_fragment>
        float a;
        if (vUv.z > 1.5) a = max(0.0, exp(-dot(vUv.xy, vUv.xy) * 4.0) - 0.02);   // a speck
        else a = exp(-vUv.x * vUv.x * 3.5) * smoothstep(0.0, 0.3, vUv.y) * pow(1.0 - vUv.y, 0.8) * (0.65 + 0.7 * texture2D(uNoise, vec2(vUv.x * 0.12 + vUv.z, vUv.y * 0.35 - uT * 0.004)).g);   // soft at the edges, frayed along
        gl_FragColor = vec4(vC * a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }));
    this.mesh.name = 'jungle beams'; this.mesh.frustumCulled = false; this.mesh.userData.noCollide = this.mesh.userData.noCameraFade = true;
    root.add(this.mesh);
    this.ahead = new THREE.Vector3();
  }

  taken(x, z) { for (const s of this.slots) if ((s.want || s.k > 0.02) && Math.hypot(s.x - x, s.z - z) < 0.4) return true; return false; }
  // canopy() in the shaders: how much moon reaches the ground at (x, z) at time t
  canopy(x, z, t = this.U.uT.value) {
    const d = this.U.uNoise.value.image.data, n = this.U.uNoise.value.image.width;
    const u = (x * 0.13 + Math.sin(t * 0.21) * 0.012) * n - 0.5, v = (z * 0.13 + Math.cos(t * 0.17) * 0.012) * n - 0.5;
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    const r = (texel(d, n, i, j) * (1 - fu) + texel(d, n, i + 1, j) * fu) * (1 - fv) + (texel(d, n, i, j + 1) * (1 - fu) + texel(d, n, i + 1, j + 1) * fu) * fv;
    return 0.12 + 1.5 * smooth(0.36, 0.72, r);
  }

  update(dt, P, camera, bugs, low) {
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
        let best = BRIGHT, bx = 0, bz = 0;
        for (let x = -NEAR; x <= NEAR; x += 0.1) for (let z = -NEAR; z <= NEAR; z += 0.1) {
          const X = P.x + x, Z = P.z + z;
          if (x * x + z * z > NEAR * NEAR || Math.abs(X) > PLAY - 0.1 || Math.abs(Z) > PLAY - 0.1 || this.taken(X, Z)) continue;
          const c = this.canopy(X, Z);
          if (c <= best) continue;
          if (this.seen(X, this.land.at(X, Z), Z, camera, 0.75)) { best = c; bx = X; bz = Z; }
        }
        if (best > BRIGHT) { free.x = bx; free.z = bz; free.y = this.land.at(bx, bz) + LIFT; free.want = 1; }
      }
    }
    // where a beam would lie over the jelly, or a bug near it, it fades
    const C = camera.position, w = this.mesh.material.uniforms.uWidth.value, D = this.U.uMoonDir.value;
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      s.k = Math.max(0, Math.min(1, s.k + (s.want ? 0.5 : -0.5) * dt));
      let clear = s.k > 0 ? this.clearOf(s, P.x, P.y + 0.04, P.z, C, D, w) : 1;
      if (s.k > 0) for (const e of bugs) if (!e.dead && !e.proxy && Math.abs(e.pos.x - P.x) < 1.6 && Math.abs(e.pos.z - P.z) < 1.6) clear = Math.min(clear, this.clearOf(s, e.pos.x, e.pos.y + e.r * 0.5, e.pos.z, C, D, w + e.r));
      s.clear += (clear - s.clear) * Math.min(1, dt * 5);
      this.beams.value[i].set(s.x, s.y, s.z, s.k * s.clear * smooth(BRIGHT * 0.85, 1.4, this.canopy(s.x, s.z)));
    }
  }

  // whether the foot of a beam at (x, y, z) is in view, low enough on the screen for the beam to show above it (edge: how near the sides)
  seen(x, y, z, camera, edge) {
    const q = this.ahead.set(x, y, z).project(camera);
    return Math.abs(q.x) < edge && q.y > -edge && q.y < edge - 0.35 && q.z < 1;
  }

  // 1 where the beam keeps well off the line from the camera to (x, y, z), 0 where it crosses it
  clearOf(s, x, y, z, C, D, w) {
    const lx = x - C.x, ly = y - C.y, lz = z - C.z, ll = lx * lx + ly * ly + lz * lz;
    let near = Infinity;
    for (let k = 0; k <= 6; k++) {   // points down the beam against the line of sight
      const t = k / 6 * LONG, px = s.x + D.x * t - C.x, py = s.y + D.y * t - C.y, pz = s.z + D.z * t - C.z;
      const f = Math.max(0, Math.min(1, (px * lx + py * ly + pz * lz) / ll)), dx = px - lx * f, dy = py - ly * f, dz = pz - lz * f;
      near = Math.min(near, dx * dx + dy * dy + dz * dz);
    }
    return smooth(w * 1.2, w * 3, Math.sqrt(near));
  }
}
