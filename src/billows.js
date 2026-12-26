// Soft clouds an attack throws into the air (the Kettle's steam, the Mushroom Pillow's spore dust): one instanced draw, one shader, no lights.
//
//   new Billows(scene)
//   puff(p, v, look, size, life, floor, hot, opacity, stretch)
//       one wisp at p (m) thrown along v (m/s; the air stops it: it gets v / look.drag far), swelling to `size` (m, its radius) and torn apart over
//       `life` s, never sinking under `floor` (a height). `hot` s: how long it glows from inside (it can still hurt), then it is plain vapour.
//       `stretch` over 1 draws it that many times as long along v (a jet)
//   update(dt, jelly, still)   once a frame; it thins where it is in front of `jelly`; `still` (Reduce effects): it neither boils nor sways
//
// A wisp is written once, as it is made: the shader works out where it is and how torn from its age, so nothing is sent while it lives.
// `look`: { lit, shade, hot } colours, drag, lift (m/s up, or down under 0), grain (0 vapour .. 1 fine dust). Drawn before the Warnings, so it never hides one.
import * as THREE from 'three';
import { LOOK } from './look.js';

const CAP = 360, N = 26, SIZE = 128;   // (the oldest goes past CAP)

// tiling noise, painted once: r how thick, g and b which way it slopes (its billows are lit by that), alpha plain specks
let tex = null;
function noiseTexture() {
  if (tex) return tex;
  let seed = 11;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, h = new Float32Array(SIZE * SIZE), d = new Uint8Array(SIZE * SIZE * 4);
  for (let cells = 4, amp = 0.5; cells <= 64; cells *= 2, amp *= 0.52) {
    const g = Float32Array.from({ length: cells * cells }, r), at = (x, y) => g[(y % cells) * cells + x % cells];
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE * cells, v = y / SIZE * cells, i = u | 0, j = v | 0, a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
      const n = (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
      h[y * SIZE + x] += amp * (cells < 32 ? 1 - Math.abs(n * 2 - 1) : n);   // folded: round billows with creases between them, not a smooth haze
    }
  }
  let lo = 9, hi = 0; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const k = (x, y) => (h[((y + SIZE) % SIZE) * SIZE + (x + SIZE) % SIZE] - lo) / (hi - lo);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const o = (y * SIZE + x) * 4;
    d[o] = k(x, y) * 255; d[o + 1] = 127.5 + 127.5 * Math.max(-1, Math.min(1, (k(x + 1, y) - k(x - 1, y)) * 3)); d[o + 2] = 127.5 + 127.5 * Math.max(-1, Math.min(1, (k(x, y + 1) - k(x, y - 1)) * 3)); d[o + 3] = r() * 255;
  }
  tex = new THREE.DataTexture(d, SIZE, SIZE);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  return tex;
}

export class Billows {
  constructor(scene) {
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(CAP * N), N).setUsage(THREE.DynamicDrawUsage);
    ['aFrom', 'aGo', 'aSize', 'aLit', 'aShade', 'aHot', 'aOn'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.data, i < 6 ? 4 : 2, i * 4)));
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uBoil: { value: 0 }, uNoise: { value: noiseTexture() }, uJelly: { value: new THREE.Vector3() }, uClear: { value: LOOK.num('billow-over-jelly', 0.3) } },
      vertexShader: /* glsl */`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec4 aFrom, aGo, aSize, aLit, aShade, aHot; attribute vec2 aOn;   // from + when, thrown + drag, size life lift stretch, lit + opacity, shade + grain, hot + how long, floor + seed
        uniform float uTime, uBoil; uniform vec3 uJelly;
        varying vec2 vP, vJelly, vAlong; varying vec3 vLit, vShade, vHot; varying vec4 vHow; varying float vSeed;
        void main() {
          float t = uTime - aFrom.w, u = t / max(aSize.y, 0.001);
          if (t < 0.0 || u >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          vSeed = aOn.y;
          float size = aSize.x * (0.65 + 0.35 * (1.0 - pow(1.0 - u, 4.0)));
          vec3 at = aFrom.xyz + aGo.xyz * (1.0 - exp(-aGo.w * t)) / aGo.w;   // (Billows.where says the same)
          at.y = max(at.y + aSize.z * t * min(1.0, t * 2.0), aOn.x + size * 0.3);
          at.xz += size * 0.35 * u * sin(uBoil * 1.6 + vSeed * vec2(40.0, 71.0));
          vec4 v = viewMatrix * vec4(at, 1.0), j = viewMatrix * vec4(uJelly, 1.0);
          float near = max(0.4, 1.0 - 0.6 * size / length(v.xyz));   // drawn a little nearer the eye, on the same pixels: the floor doesn't cut it in half
          v.xyz *= near; size *= near;
          vAlong = aSize.w > 1.0 ? normalize((viewMatrix * vec4(aGo.xyz, 0.0)).xy + 1e-5) : vec2(1.0, 0.0);
          vP = position.xy;
          v.xy += (vAlong * vP.x * aSize.w + vec2(-vAlong.y, vAlong.x) * vP.y) * size;
          vJelly = (v.xy / v.z - j.xy / j.z) * j.z / 0.045;
          vLit = aLit.rgb; vShade = aShade.rgb; vHot = aHot.rgb;
          vHow = vec4(u, aLit.a * (0.5 + 0.5 * smoothstep(0.0, 0.05, t)), 1.0 - smoothstep(aHot.a, aHot.a + 0.3, t), aShade.a);
          gl_Position = projectionMatrix * v;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform sampler2D uNoise; uniform float uBoil, uClear;
        varying vec2 vP, vJelly, vAlong; varying vec3 vLit, vShade, vHot; varying vec4 vHow; varying float vSeed;
        void main() {
          #include <logdepthbuf_fragment>
          float d = 1.0 - dot(vP, vP);
          if (d <= 0.0) discard;
          float c = cos(vSeed * 6.28), s = sin(vSeed * 6.28); mat2 turn = mat2(c, s, -s, c);
          vec2 q = turn * vP * 0.17 + vSeed * vec2(17.0, 31.0);
          vec3 big = texture2D(uNoise, q + uBoil * 0.02).rgb, small = texture2D(uNoise, q * 2.7 - uBoil * vec2(0.03, 0.05)).rgb;
          float thick = big.r * 0.62 + small.r * 0.38;
          float body = d * 1.1 + (thick - 0.5) * 1.5 - vHow.x * vHow.x * 1.5;   // it goes from its rim and its creases as it ages
          float a = smoothstep(0.0, 1.2, body) * smoothstep(0.0, 0.5, d);
          vec2 slope = ((big.gb - 0.5) * 1.5 + (small.gb - 0.5)) * turn;
          vec3 n = normalize(vec3(vP * 0.8 - slope * 1.6, 0.35 + sqrt(d)));
          n.xy = vec2(vAlong.x * n.x - vAlong.y * n.y, vAlong.y * n.x + vAlong.x * n.y);
          float light = smoothstep(-0.25, 0.95, dot(n, vec3(-0.35, 0.72, 0.6)));
          vec3 col = mix(vShade, vLit, light);
          // still hot: lit from inside, so its creases and its underside burn and only the tops of its billows are white
          float ember = (1.08 - 0.82 * light) * (1.5 - 0.9 * thick);
          col = mix(col, mix(vLit, vHot, clamp(ember, 0.0, 1.0)) + vHot * ember * ember * 0.5, vHow.z);
          // dust: a haze with specks in it, no billows
          float grain = texture2D(uNoise, q * 2.3 + vSeed).a;
          vec2 torn = vP * 1.1 + (vec2(big.r, small.r) - 0.45) * 1.1; float haze = max(0.0, 1.0 - dot(torn, torn));
          a = mix(a, haze * haze * smoothstep(0.0, 0.4, d) * 1.2 * (0.5 + 0.6 * thick) * (0.6 + 0.8 * smoothstep(0.35, 0.8, grain)) * (1.0 - vHow.x * vHow.x), vHow.w);
          a *= vHow.y * mix(uClear, 1.0, smoothstep(0.7, 1.9, length(vJelly)));
          gl_FragColor = vec4(col, min(a, 1.0));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.name = 'Billows'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 2;
    this.mesh.userData.noCollide = this.mesh.userData.noCameraFade = true;
    scene.add(this.mesh);
    this.next = 0; this.until = 0; this.fresh = 0; this.roll = 7;
  }

  // its own dice: a wisp more or less never moves the game's
  rand() { return (this.roll = (this.roll * 16807) % 2147483647) / 2147483647; }

  puff(p, v, look, size, life, floor, hot = 0, opacity = 1, stretch = 1) {
    const i = this.next, d = this.data.array, t = this.mat.uniforms.uTime.value;
    let o = i * N;
    this.next = (i + 1) % CAP; this.until = Math.max(this.until, t + life); this.fresh++;
    d[o++] = p.x; d[o++] = p.y; d[o++] = p.z; d[o++] = t;
    d[o++] = v.x; d[o++] = v.y; d[o++] = v.z; d[o++] = look.drag;
    d[o++] = size; d[o++] = life; d[o++] = look.lift; d[o++] = stretch;
    d[o++] = look.lit.r; d[o++] = look.lit.g; d[o++] = look.lit.b; d[o++] = opacity * look.opacity;
    d[o++] = look.shade.r; d[o++] = look.shade.g; d[o++] = look.shade.b; d[o++] = look.grain;
    d[o++] = look.hot.r; d[o++] = look.hot.g; d[o++] = look.hot.b; d[o++] = hot > 0 ? hot : -1;
    d[o++] = floor; d[o] = this.rand();
    this.mesh.visible = true;
    this.mesh.geometry.instanceCount = Math.max(this.mesh.geometry.instanceCount, i + 1);
  }

  update(dt, jelly, still) {
    const U = this.mat.uniforms;
    if (!this.mesh.visible) return;
    if (U.uTime.value >= this.until) { this.clear(); return; }
    U.uTime.value += dt; if (!still) U.uBoil.value += dt;
    U.uJelly.value.copy(jelly);
    if (this.fresh) {   // send what was made since the last frame (all of it if that went round the end)
      const from = this.next - this.fresh;
      this.data.addUpdateRange(from < 0 ? 0 : from * N, (from < 0 ? CAP : this.fresh) * N);
      this.data.needsUpdate = true; this.fresh = 0;
    }
  }

  // the wisps showing now: [{ at, size, long (its stretch, along go), age 0..1, hot 0..1, glow }] (stories)
  where() {
    const d = this.data.array, t1 = this.mat.uniforms.uTime.value, out = [];
    for (let i = 0; i < this.mesh.geometry.instanceCount; i++) {
      const o = i * N, t = t1 - d[o + 3], u = t / d[o + 9];
      if (!(t >= 0 && u < 1)) continue;
      const k = (1 - Math.exp(-d[o + 7] * t)) / d[o + 7], size = d[o + 8] * (0.65 + 0.35 * (1 - (1 - u) ** 4));
      out.push({ at: new THREE.Vector3(d[o] + d[o + 4] * k, Math.max(d[o + 1] + d[o + 5] * k + d[o + 10] * t * Math.min(1, t * 2), d[o + 24] + size * 0.3), d[o + 2] + d[o + 6] * k), size, long: d[o + 11], go: new THREE.Vector3(d[o + 4], d[o + 5], d[o + 6]).normalize(), age: u,
        hot: 1 - THREE.MathUtils.smoothstep(t, d[o + 23], d[o + 23] + 0.3), glow: new THREE.Color(d[o + 20], d[o + 21], d[o + 22]) });
    }
    return out;
  }

  clear() {
    this.data.array.fill(0); this.next = this.fresh = this.until = this.mesh.geometry.instanceCount = 0;
    this.mat.uniforms.uTime.value = 0; this.mesh.visible = false;
  }
}

// a look out of content/look.css: --<name>-lit, -shade, -glow, -drag, -lift, -grain, -opacity
export function billowLook(name) {
  const c = (part, fallback) => new THREE.Color(LOOK.color(`${name}-${part}`, fallback)), n = (part, fallback) => LOOK.num(`${name}-${part}`, fallback);
  return { lit: c('lit', '#e8ebee'), shade: c('shade', '#6d7580'), hot: c('glow', '#ff8a2a'), drag: n('drag', 6), lift: n('lift', 0.06), grain: n('grain', 0), opacity: n('opacity', 0.6) };
}
