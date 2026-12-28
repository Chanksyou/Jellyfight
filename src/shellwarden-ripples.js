// The ripples the Shellwarden's arms send out (shellwarden.js, her Reach): where an arm slaps the salt, a low swell runs on away from her past the end of
// that arm, as wide as the arm's share of the way round, over whatever ground is there, and flattens out at the end of its reach. Jump it.
// Her arms come down one after another, so together they are one swell winding outward round her. All of them are one instanced draw.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { hills, ringHits } from './vfx.js';

const MOST = 32, THICK = 0.03, DEEP = 0.21, { PI, abs, atan2, cos, hypot, max, min, sin } = Math;   // THICK: how near its crest it hits; DEEP: from the back of its wake to its foot (m)
const _c = new THREE.Vector3(), wrap = (a) => atan2(sin(a), cos(a));

export class SlapRipples {
  constructor(land, holder, color) {
    this.land = land; this.all = [];
    const at = [], ix = [], n = 20, m = 22, g = this.geometry = new THREE.InstancedBufferGeometry();
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { at.push(i / n * 2 - 1, j / m, 0); if (i && j) { const k = i * (m + 1) + j; ix.push(k - m - 2, k - 1, k, k - m - 2, k, k - m - 1); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix);
    this.where = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); this.how = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
    for (const b of [this.where, this.how]) b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iWhere', this.where); g.setAttribute('iHow', this.how); g.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      name: 'shellwarden ripple', transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uColor: { value: color.clone() }, uSalt: { value: new THREE.Color(LOOK.color('shellwarden-ripple-salt', '#8d93a6')) }, uGlow: { value: LOOK.num('warning-floor-glow', 1.45) }, uHills: { value: hills.map }, uHillsMap: { value: new THREE.Vector2(hills.scale, hills.offset) } },
      vertexShader: VERT, fragmentShader: FRAG });
    const mesh = this.mesh = new THREE.Mesh(g, this.material); mesh.name = 'shellwarden ripples'; mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.userData.noCollide = mesh.userData.noCameraFade = true; holder.add(mesh);
  }
  // one from (x, z) toward `yaw`, `half` rad to each side of it, from `r` m away out to `far`, `speed` m/s and `high` m high
  send(x, z, yaw, half, r, far, speed, high) { if (this.all.length < MOST) this.all.push({ x, z, yaw, half, r, from: r, far, speed, high, up: 0, hit: false, puff: 0, seed: (yaw * 7.3 + this.all.length) % 5 }); }
  clear() { this.all.length = 0; this.draw(); }
  // on by dt: `caught(w)` when one meets the jelly (feet P, body), `passing(w, x, z)` now and then, somewhere along one
  update(dt, P, body, caught, passing) {
    if (!this.all.length) return;
    for (const w of this.all) {
      const was = w.r; w.r += w.speed * dt; const u = (w.r - w.from) / (w.far - w.from); w.up = min(1, (w.r - w.from) / 0.05) * min(1, max(0, 1 - u) / 0.25);
      if (!w.hit && u < 1 && this.meets(w, was, P, body)) { w.hit = true; caught(w); }
      if (u < 0.9 && (w.puff -= dt) <= 0) { w.puff = 0.07; const a = w.yaw + (((w.seed += 0.618) % 1) * 2 - 1) * w.half * 0.9; passing(w, w.x + sin(a) * w.r, w.z + cos(a) * w.r); }
    }
    this.all = this.all.filter((w) => w.r < w.far); this.draw();
  }
  // (measured up from the ground the jelly is over: it runs up a step as it runs along the flat)
  meets(w, was, P, body) {
    const dx = P.x - w.x, dz = P.z - w.z, d = hypot(dx, dz); if (abs(wrap(atan2(dx, dz) - w.yaw)) * d > w.half * d + body.radius * 0.5) return false;
    return ringHits(_c.set(w.x, this.land.at(P.x, P.z), w.z), max(0, was - THICK), w.r + THICK, w.high, P, body);
  }
  draw() {
    this.all.forEach((w, i) => { this.where.setXYZW(i, w.x, w.z, w.yaw, w.r); this.how.setXYZW(i, w.half, w.high * w.up, w.up, w.seed); });
    this.mesh.visible = this.all.length > 0; this.geometry.instanceCount = this.all.length; this.where.needsUpdate = this.how.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.geometry.dispose(); this.material.dispose(); }
}

// position: across it (-1..1), and through it from its back (0) to its foot in front (1): one tall crest that hits, and two smaller ones in its wake
const VERT = /* glsl */`#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 iWhere, iHow; uniform sampler2D uHills; uniform vec2 uHillsMap; varying vec4 vOn; varying vec3 vN, vAt; varying float vWall;
float ground(vec2 p) { return texture2D(uHills, p * uHillsMap.x + uHillsMap.y).r; }
float swell(float u) { vec3 q = (vec3(u) - vec3(0.86, 0.52, 0.22)) * vec3(10.0, 11.0, 12.0); return dot(exp(-q * q), vec3(1.0, 0.42, 0.18)); }
void main() {
  float a = iWhere.z + position.x * iHow.x * 1.12, u = position.y, end = smoothstep(1.0, 0.8, abs(position.x)), rough = 0.86 + 0.2 * sin(a * 31.0 + iHow.w * 9.0 + iWhere.w * 26.0);
  float r = iWhere.w + (u - 0.86) * DEEP + 0.006 * sin(a * 19.0 + iWhere.w * 9.0); vec2 d = vec2(sin(a), cos(a)), p = iWhere.xy + d * r; float y = ground(p), k = iHow.y * (0.5 + 0.5 * end) * rough;
  vWall = max(abs(ground(p + d * 0.03) - y), abs(ground(p - d * 0.03) - y));                                                              // (how steep the ground is there: on a cliff it isn't drawn)
  vAt = vec3(p.x, y + 0.004 + k * swell(u), p.y); float s = k * (swell(u + 0.02) - swell(u - 0.02)) / (0.04 * DEEP); vN = normalize(vec3(-d.x * s, 1.0, -d.y * s)); vOn = vec4(position.x, u, iHow.z, swell(u));
  vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`.replaceAll('DEEP', DEEP.toFixed(3));
// salt lifted and let go again: dark and wet-looking on its slopes, grains catching the light, and her purple along the crests
const FRAG = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor, uSalt; uniform float uGlow; varying vec4 vOn; varying vec3 vN, vAt; varying float vWall;
float grain(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  #include <logdepthbuf_fragment>
  float u = vOn.y, w = vOn.z * smoothstep(1.0, 0.72, abs(vOn.x)) * smoothstep(0.045, 0.02, vWall), g = grain(vAt.xz * 330.0), g2 = grain(vAt.zx * 150.0 + 7.0); vec3 n = normalize(vN), eye = normalize(cameraPosition - vAt);
  vec3 at = abs(vec3(u) - vec3(0.86, 0.52, 0.22)), line = smoothstep(vec3(0.045, 0.034, 0.028), vec3(0.008), at) * vec3(1.0, 0.5, 0.25); float crest = line.x + line.y + line.z, body = smoothstep(0.03, 0.5, vOn.w), rim = pow(1.0 - abs(dot(n, eye)), 2.0), wake = smoothstep(0.0, 0.3, u) * smoothstep(1.0, 0.9, u);
  float lit = max(0.0, dot(n, normalize(vec3(-0.4, 0.8, -0.45))));
  vec3 col = uSalt * body * (0.10 + 0.32 * lit * (0.6 + 0.6 * g)) + uColor * uGlow * (0.16 * wake + 0.38 * body + 0.5 * rim * body + crest * (0.75 + 0.6 * step(0.5, g2))) + vec3(0.8, 0.7, 1.0) * line.x * step(0.74, g) * 0.55;
  float a = clamp(0.16 * wake + 0.62 * body + 0.7 * crest, 0.0, 0.95);
  gl_FragColor = vec4(col * w, a * w);
}`;
