// The Clog's hair curtains (its comb): a lane's worth of wet hair that whips up out of the tub floor
// as the hit lands, stands the lane's full length and height with its tips lit in the Clog's colour,
// then goes dark, slaps down along the lane and slides back where it came from.
//   strike(i, at, len, width, height, t)    lane i's curtain, `t` s from its hit (below 0: on its way up)
//   update(dt)                              moves them all on; landed(curtain) as each one slaps down
// Every curtain is one instanced draw of flat locks, thin strands and falling drops, all moved in the
// vertex shader. Looks only: clog.js decides who is hit. Colours and times in content/look.css (--clog-hair-*).
import * as THREE from 'three';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { hostile } from './vfx.js';

const LANES = 5, LOCKS = 64, STRANDS = 230, DROPS = 36, SEG = 10;
const rng = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);

// flat ribbons: aRoot (across the lane -0.5..0.5, along it 0..1, two numbers of its own),
// aHair (root to tip 0..1, side -1/1, how wide in m, 1 for a falling drop)
function curtainGeometry() {
  const R = rng(41), root = [], hair = [], idx = [];
  const ribbon = (n, wide, drop, z) => {
    const x = (R() - 0.5) * 0.8, a = R(), b = R(), at = root.length / 4;
    for (let j = 0; j <= n; j++) for (const s of [-1, 1]) { root.push(x, z, a, b); hair.push(j / n, s, wide, drop); }
    for (let j = 0; j < n; j++) { const k = at + j * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
  };
  for (let i = 0; i < LOCKS; i++) ribbon(SEG, 0.003 + 0.004 * R(), 0, (i + R()) / LOCKS);
  for (let i = 0; i < STRANDS; i++) ribbon(SEG, 0.0008 + 0.0006 * R(), 0, (i + R()) / STRANDS);
  for (let i = 0; i < DROPS; i++) ribbon(1, 0.0016 + 0.0012 * R(), 1, (i + R()) / DROPS);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(root.length / 4 * 3), 3));
  g.setAttribute('aRoot', new THREE.Float32BufferAttribute(root, 4));
  g.setAttribute('aHair', new THREE.Float32BufferAttribute(hair, 4));
  g.setIndex(idx);
  return g;
}

const VERTEX = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 aRoot, aHair;
  vec4 own;                // its root's numbers, turned over lane by lane so no two curtains are alike
  attribute vec4 aLane;    // its length, width, height, and seconds from the hit
  uniform float uTime, uRise, uStand, uFall, uLie, uBack, uCalm;
  varying vec3 vAlong; varying vec4 vHair; varying float vHot, vSeed;
  // where a lock is at s (0 root .. 1 tip), from its root
  vec3 hang(float s, float t, float tall) {
    float late = 0.05 * own.w, up = clamp((t + uRise) / uRise * (1.25 - 0.25 * own.z), 0.0, 1.0);
    float down = clamp((t - uStand - late) / uFall, 0.0, 1.0), back = clamp((t - uStand - uFall - uLie - late) / uBack, 0.0, 1.0);
    float side = own.z < 0.5 ? -1.0 : 1.0;
    // it comes up curled over and cracks straight; it falls root first, the tip whipping over after
    float lean = side * ((1.0 - up) * 1.9 * s + 0.16 * (own.w - 0.3) + (1.0 - down) * 0.35 * own.z * s * s * s + down * down * (1.45 - 0.25 * (1.0 - down) * s));   // (wet, so its tip droops over)
    float grown = tall * (1.0 - (1.0 - up) * (1.0 - up)) * (1.0 - back * back) * s;
    float live = (1.0 - down) * (1.0 - uCalm), lies = down * (1.0 - 0.6 * back);
    vec3 p = vec3(0.0, cos(lean), sin(lean)) * grown;
    p.x += aLane.y * s * (0.2 * sin(s * 7.0 + own.z * 40.0) + 0.05 * live * sin(uTime * 17.0 + own.w * 30.0 - s * 5.0) + 0.14 * lies * sin(s * 11.0 + own.w * 50.0));
    p.z += tall * s * (0.09 * sin(s * 8.0 + own.w * 40.0) + 0.05 * live * sin(uTime * 13.0 + own.z * 30.0 - s * 6.0));
    p.y = max(p.y, 0.0015 + 0.004 * own.w * min(1.0, s * 6.0));
    return p;
  }
  void main() {
    own = vec4(aRoot.xy, fract(aRoot.zw + instanceMatrix[3].x * vec2(7.13, 3.71)));
    float t = aLane.w, s = aHair.x, tall = aLane.z * (0.62 + 0.38 * own.w);
    vec3 root = vec3(aRoot.x * aLane.y, 0.0, aRoot.y * aLane.x), p, along;
    float wide = aHair.z;
    if (aHair.w > 0.5) {            // a drop, flung off a tip and falling
      float age = t - uStand * 0.8 * own.w, y = tall * 0.95 + 0.25 * age - 3.2 * age * age;
      along = vec3(0.0, 1.0, 0.0);
      p = root + vec3(0.12 * aLane.y * sin(own.z * 40.0), y + (s - 0.5) * wide * 5.0, 0.0);
      wide *= step(0.0, age) * step(0.0, y) * (1.0 - uCalm);
    } else {
      vec3 a = hang(s, t, tall), b = hang(s + 0.04, t, tall);
      along = normalize(b - a + vec3(0.0, 1e-5, 0.0)); p = root + a;
      wide *= 1.0 - 0.94 * s * s;
      p.x = clamp(p.x, -0.5 * aLane.y, 0.5 * aLane.y); p.z = clamp(p.z, 0.0, aLane.x);   // never outside the lane it hurts in
    }
    vec3 at = (modelMatrix * instanceMatrix * vec4(p, 1.0)).xyz, eye = cameraPosition - at;
    vec3 across = normalize(cross(along, eye) + vec3(1e-6, 0.0, 0.0));
    at += across * aHair.y * max(wide, step(1e-6, wide) * length(eye) * 0.0007);           // a far strand keeps about a pixel
    vAlong = along; vHair = aHair; vSeed = own.z;
    vHot = (aHair.z > 0.0025 || own.w < 0.4 ? 1.0 : 0.15) * smoothstep(-uRise * 0.6, 0.0, t)   // (every lock's tip, and some of the strands')
      * (1.0 - smoothstep(uStand * 0.75, uStand + uFall * 0.6, t));
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
    #include <logdepthbuf_vertex>
  }`;

const FRAGMENT = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform vec3 uDark, uLight, uShine, uHot; uniform float uGlow;
  varying vec3 vAlong; varying vec4 vHair; varying float vHot, vSeed;
  void main() {
    #include <logdepthbuf_fragment>
    vec3 T = normalize(vAlong); vec3 col;
    float s = vHair.x, u = vHair.y;
    if (vHair.w > 0.5) {
      if (u * u + pow2(s * 2.0 - 1.0) > 1.0) discard;
      col = mix(uShine, uHot, 0.45 * vHot);
    } else {
      float fibre = 0.5 + 0.5 * sin(u * 13.0 + vSeed * 60.0 + s * 5.0);                    // the hairs stuck together in it
      float lit = sqrt(max(0.0, 1.0 - T.y * T.y));                                         // lit from the ceiling, as a fibre is
      float gloss = pow(max(0.0, 1.0 - abs(dot(T, normalize(vec3(0.35, 0.55, 0.6))))), 5.0) * (0.35 + 0.65 * fibre) * (1.0 - 0.6 * abs(u));
      col = mix(uDark, uLight, 0.25 + 0.6 * vSeed * fibre) * (0.55 + 0.6 * lit) * (0.6 + 0.4 * fibre) * (0.55 + 0.45 * s + 0.2);
      col += uShine * gloss * 0.5;
      float tip = smoothstep(0.7, 1.0, s);
      col = mix(col, uHot * uGlow, vHot * tip) + uHot * vHot * 0.05 * s;
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class ClogHair {
  constructor(scene, landed) {
    this.scene = scene; this.landed = landed;
    const num = (k, d) => ({ value: LOOK.num(`clog-hair-${k}`, d) }), col = (c) => ({ value: new THREE.Color(c) });
    this.uniforms = {
      uTime: { value: 0 }, uCalm: { value: 0 }, uGlow: num('glow', 1.7),
      uRise: num('rise', 0.12), uStand: num('stand', 0.17), uFall: num('fall', 0.15), uLie: num('lie', 0.1), uBack: num('back', 0.28),
      uDark: col(LOOK.color('clog-hair-dark', '#0d0705')), uLight: col(LOOK.color('clog-hair-light', '#38200f')), uShine: col(LOOK.color('clog-hair-shine', '#a9bcc4')), uHot: col(hostile('clog')),
    };
    const g = curtainGeometry();
    this.lane = new THREE.InstancedBufferAttribute(new Float32Array(LANES * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aLane', this.lane);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ name: 'clog hair', uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide }), LANES);
    this.mesh.name = 'Clog hair curtains'; this.mesh.frustumCulled = false; this.mesh.userData.noCollide = true; this.mesh.visible = false;
    this.list = Array.from({ length: LANES }, () => ({ on: false, t: 0, down: false, x: 0, y: 0, z: 0, len: 1, width: 0.1, height: 0.2 }));
    scene.add(this.mesh);
  }

  get rise() { return this.uniforms.uRise.value; }
  get life() { const U = this.uniforms; return U.uStand.value + U.uFall.value + U.uLie.value + U.uBack.value + 0.05; }

  strike(i, at, len, width, height, t) {
    Object.assign(this.list[i], { on: true, down: false, t, x: at.x, y: at.y, z: at.z, len, width, height });
    this.draw();
  }

  update(dt) {
    if (!this.mesh.visible) return;
    this.uniforms.uTime.value += dt; this.uniforms.uCalm.value = juice.calm ? 1 : 0;
    for (const c of this.list) {
      if (!c.on) continue;
      c.t += dt;
      if (!c.down && c.t >= this.uniforms.uStand.value + this.uniforms.uFall.value) { c.down = true; this.landed(c); }
      if (c.t >= this.life) c.on = false;
    }
    this.draw();
  }

  draw() {
    let n = 0;
    for (const c of this.list) {
      if (!c.on) continue;
      this.mesh.setMatrixAt(n, _m.compose(_p.set(c.x, c.y, c.z), _q, _s));
      this.lane.setXYZW(n++, c.len, c.width, c.height, c.t);
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = this.lane.needsUpdate = true;
  }

  clear() { for (const c of this.list) c.on = false; this.mesh.visible = false; }
  // shown while the game builds its shaders (clog.js warm)
  warm(on) { this.mesh.count = 1; this.mesh.visible = on; }
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
