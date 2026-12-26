// What the Holdfast does to the rock (src/holdfast.js): a column it has landed on breaks in six and stays so a while, its cracks still hot; and where it gives a hit back
// (its Hold), six splinters of black rock stand up out of the ground for a moment and go down again. One draw, none while nothing is broken; nothing is allocated in a fight.
//
//   crack(x, y, z, r, secs)   a broken place r m across the middle to a corner, on ground y m high, for secs s
//   spike(x, y, z, r)         splinters round (x, z), as wide as r and as tall as it is wide
import * as THREE from 'three';
import { SHARED } from './jungle-shader.js';
import { hostile } from './vfx.js';

const MOST = 24, { sin, cos, PI, min, sqrt } = Math, TAU = PI * 2;
const VERT = `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aWay, aSet; attribute vec4 aAt, aWhen;      // aWay: which way its piece leans, and a number of its own; aSet: how far out in its piece, how high (0 its top .. -1), 1 at a broken edge. aAt: where, how wide; aWhen: when, for how long, 1 splinters or 0 a crack, turned
varying vec3 vAt, vN; varying vec4 vHow; varying float vHaze;
void main() {
  float age = uT - aWhen.x, life = aWhen.y, own = aWay.z, r = aAt.w, c = cos(aWhen.w), s = sin(aWhen.w), up, heat; mat2 turn = mat2(c, s, -s, c); vec2 way = turn * aWay.xy, on; vec3 at, n;
  float gone = smoothstep(life, life - 0.5, age);
  if (aWhen.z > 0.5) {      // up in a blink, each its own height and lean; then slowly down
    float k = smoothstep(0.0, 0.07 + 0.05 * own, age) * smoothstep(life, life * 0.45, age); float tall = min(r, 0.13) * (0.75 + 0.75 * own), t = aSet.y + 1.0; on = turn * position.xz * r * (1.25 - 0.95 * t) * 0.62 + way * r * (0.30 + 0.62 * t * (0.5 + 0.5 * own));
    vec2 nn = turn * normal.xz;
    at = vec3(aAt.x + on.x, aAt.y + t * tall - tall * 1.08 * (1.0 - k) - 0.004, aAt.z + on.y); n = normalize(vec3(way.x + nn.x, 0.35 + 0.7 * normal.y, way.y + nn.y)); heat = exp(-age * 3.2); up = t;
  } else {      // each piece has sunk by its middle and stands up at its rim, and knocks as it does; and settles back
    float k = smoothstep(0.0, 0.05, age) * gone, knock = exp(-age * 9.0) * sin(age * 40.0 + own * 6.0); on = turn * (position.xz * 0.985 + aWay.xy * 0.02) * r; float out_ = dot(position.xz, aWay.xy); at = vec3(aAt.x + on.x, aAt.y + 0.0025 + (0.075 * (0.5 + own) + 0.05 * knock) * (out_ - 0.42) * r * k * step(-0.5, aSet.y) + aSet.y * 0.02, aAt.z + on.y); at.y = mix(aAt.y - 0.004, at.y, k); n = normalize(vec3(-way.x * 0.12 * own, 1.0, -way.y * 0.12 * own)); if (aSet.y < -0.5) n = normalize(vec3(way.x, 0.1, way.y)); heat = exp(-age * 0.7) * k; up = 1.0;
  }
  if (age > life || age < 0.0) at = vec3(aAt.xyz) - vec3(0.0, 1.0, 0.0);
  vAt = at; vN = n; vHow = vec4(aSet.z, heat, own, up * gone); vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
const FRAG = `${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uBlack, uHot; varying vec3 vAt, vN; varying vec4 vHow; varying float vHaze;
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(cameraPosition - vAt); vec4 a = texture2D(uNoise, vAt.xz * 7.0 + vAt.y * 5.0), b = texture2D(uNoise, vec2(vAt.x + vAt.z, vAt.y * 2.0) * 17.0); n = normalize(n + (vec3(a.g, b.g, a.b) - 0.5) * 0.6);
  vec3 col = uBlack * (0.55 + 0.7 * a.g + 0.5 * b.r), j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d = dot(j, j);
  col *= (mix(uUnder, uSky, n.y * 0.5 + 0.5) * 0.7 + uMoon * max(0.0, dot(n, uMoonDir) + 0.1)) * 1.6 + uJellyColor * uJellyLight * 1.3 / (d + 0.014) * max(0.15, dot(n, j / sqrt(d)));
  float edge = smoothstep(0.80, 0.98, vHow.x + 0.18 * (b.g - 0.5)); col *= 1.0 - 0.75 * edge; col += uHot * vHow.y * (edge * 1.6 + 0.8 * (1.0 - smoothstep(0.0, 0.035, abs(a.r - 0.5))) * (1.0 - 0.7 * vHow.w) + 0.7 * exp(-5.0 * vHow.w) * step(0.001, vHow.w) + 0.2 * pow(1.0 - abs(dot(n, v)), 3.0) * vHow.w);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// six pieces that make a six-sided top between them, each a slab with its own way out
let shape = null;
function pieces() {
  const p = [], n = [], way = [], set = [], ix = []; let count = 0;
  for (let k = 0; k < 6; k++) {
    const a = (30 + 60 * k) * PI / 180, b = a + PI / 3, m = a + PI / 6, own = (k * 0.618 + 0.21) % 1, C = [[0, 0], [cos(a), sin(a)], [cos(b), sin(b)]], mid = [cos(m) * 0.58, sin(m) * 0.58], put = (x, z, nx, ny, nz, h, e) => { p.push(x, 0, z); n.push(nx, ny, nz); way.push(cos(m), sin(m), own); set.push(0, h, e); return count++; };
    const o = put(mid[0], mid[1], 0, 1, 0, 0, 0), top = C.map(([x, z]) => put(x, z, 0, 1, 0, 0, 1)); ix.push(o, top[1], top[0], o, top[2], top[1], o, top[0], top[2]);
    for (let q = 0; q < 3; q++) { const [ax, az] = C[q], [bx, bz] = C[(q + 1) % 3], nx = bz - az, nz = ax - bx, l = sqrt(nx * nx + nz * nz), s = [put(ax, az, nx / l, 0, nz / l, 0, 0.8), put(bx, bz, nx / l, 0, nz / l, 0, 0.8), put(ax, az, nx / l, 0, nz / l, -1, 0), put(bx, bz, nx / l, 0, nz / l, -1, 0)]; ix.push(s[0], s[1], s[2], s[2], s[1], s[3]); }
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aWay', new THREE.Float32BufferAttribute(way, 3)); g.setAttribute('aSet', new THREE.Float32BufferAttribute(set, 3)); g.setIndex(ix); return g;
}

export class Stone {
  constructor(world, holder) {
    this.uniforms = world.uniforms; const g = (shape ||= pieces()).clone(); this.at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage); this.when = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAt', this.at); g.setAttribute('aWhen', this.when); g.instanceCount = MOST;
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'holdfast stone', side: THREE.DoubleSide, uniforms: { ...world.uniforms, uHot: { value: hostile('holdfast').clone().convertSRGBToLinear() } }, vertexShader: VERT, fragmentShader: FRAG })); m.name = 'holdfast stone'; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; holder.add(m); this.clear();
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
  clear() { this.next = 0; this.till = -1; this.when.array.fill(-1e3); this.when.needsUpdate = true; this.mesh.visible = false; }
  put(x, y, z, r, secs, kind) { const i = this.next++ % MOST, t = this.uniforms.uT.value; this.at.setXYZW(i, x, y, z, r); this.when.setXYZW(i, t, secs, kind, kind ? (i * 1.7) % TAU : 0); this.at.needsUpdate = this.when.needsUpdate = true; this.till = Math.max(this.till, t + secs); this.mesh.visible = true; }
  crack(x, y, z, r, secs) { this.put(x, y, z, r, secs, 0); }
  // a wide circle is filled with several, none so tall that it hides you
  spike(x, y, z, r) { const n = r > 0.13 ? min(6, 2 + ((r / 0.09) ** 2 / 2 | 0)) : 0, s = n ? r * 0.5 : r; this.put(x, y, z, s, 0.9 + min(0.5, r), 1); for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.4, d = r * 0.62; this.put(x + sin(a) * d, y, z + cos(a) * d, s * (0.8 + 0.3 * ((i * 0.618) % 1)), 0.9 + min(0.5, r), 1); } }
  update() { if (this.mesh.visible && this.uniforms.uT.value > this.till) this.mesh.visible = false; }
}
