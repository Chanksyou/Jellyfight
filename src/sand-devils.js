// The lacewing's sand devil (the sand-devil word): the sand it has whipped up stands, leans the way it will go, and runs: straight out through where you were,
// then, once it has leaned back toward its owner, straight home to it. It hurts what it runs through. Nothing is marked on the ground: the lean is the sign.
import * as THREE from 'three';
import { bus, PLAYER } from './events.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { hostile, LOGV_PARS, LOGF_PARS } from './vfx.js';

const _v = new THREE.Vector3(), _p = new THREE.Vector3(), S = THREE.MathUtils.smoothstep, { sin, cos, min, max, hypot, PI } = Math;
const RISE = 0.4;     // s it takes to stand up
const STEP = 0.05;    // m: a rise it can climb in a step
const HOME = 1.17;    // how much faster it comes back
const dust = () => LOOK.color('devil-dust', '#a88a70');

// The funnel: a skin of blown sand and a tighter one inside it, narrow at the foot, open at the top. A unit high and about a unit wide
function funnel() {
  const pos = [], uv = [], idx = [], A = 30, H = 18;
  for (let s = 0; s < 2; s++) for (let j = 0; j <= H; j++) for (let i = 0; i <= A; i++) {
    const y = j / H, r = (0.09 + 0.2 * y + 0.24 * y ** 3 + 0.12 * Math.exp(-y * 14)) * (s ? 0.52 : 1), a = i / A * PI * 2;
    pos.push(cos(a) * r, y, sin(a) * r); uv.push(i / A, s + y * 0.999);
    if (i < A && j < H) { const k = s * (H + 1) * (A + 1) + j * (A + 1) + i; idx.push(k, k + A + 1, k + 1, k + 1, k + A + 1, k + A + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}
const skin = () => new THREE.ShaderMaterial({
  name: 'sand devil', transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  uniforms: { uT: { value: 0 }, uFill: { value: 0 }, uFade: { value: 1 }, uLean: { value: new THREE.Vector2() }, uDark: { value: new THREE.Color(LOOK.color('devil-deep', '#4a3428')) }, uPale: { value: new THREE.Color(LOOK.color('devil-pale', '#d8b890')) }, uHot: { value: hostile('butterfly') } },
  vertexShader: /* glsl */`
    ${LOGV_PARS}
    uniform float uT; uniform vec2 uLean; varying vec2 vUv; varying float vFace;
    void main() {
      vUv = uv; float y = position.y; vec3 p = position;
      p.xz *= 1.0 + 0.1 * sin(uv.x * 18.85 + y * 7.0 - uT * 9.0);                                        // it bulges as it turns
      p.xz += uLean * y * y + vec2(sin(uT * 3.1 - y * 4.2), cos(uT * 2.6 - y * 3.7)) * 0.11 * y;          // and its top trails after its foot
      vec4 at = modelViewMatrix * vec4(p, 1.0); vFace = abs(dot(normalize(normalMatrix * normal), normalize(-at.xyz)));
      gl_Position = projectionMatrix * at;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */`
    ${LOGF_PARS}
    uniform float uT, uFill, uFade; uniform vec3 uDark, uPale, uHot; varying vec2 vUv; varying float vFace;
    float h(vec2 p) { p.x = mod(p.x, 12.0); return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }   // (12 cells round, so it meets itself)
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      #include <logdepthbuf_fragment>
      float inner = step(1.0, vUv.y), y = fract(vUv.y), turn = vUv.x * 12.0 + y * 7.0 + uT * (inner > 0.5 ? 19.0 : 13.0);
      float band = n(vec2(turn, y * 7.0 - uT * 1.6)), fine = n(vec2(turn * 2.0, y * 30.0 - uT * 5.0)), sand = band * 0.62 + fine * 0.38;
      float a = smoothstep(0.24, 0.56, sand) * (0.65 + 0.35 * vFace) * smoothstep(0.0, 0.25, vFace) * smoothstep(1.0, 0.62, y) * smoothstep(0.0, 0.04, y);
      vec3 col = mix(uDark, uPale, smoothstep(0.4, 0.85, sand) * (0.55 + 0.45 * y));
      float hot = smoothstep(0.62, 0.78, sand) * smoothstep(0.9, 0.0, y) * (0.5 + 0.5 * uFill) + inner * smoothstep(0.5, 0.0, y) * 0.5 * uFill;   // glass in it, catching its own light, more as it runs
      gl_FragColor = vec4(mix(col, uHot * 1.25, clamp(hot, 0.0, 1.0)), clamp(a + hot * 0.4, 0.0, 1.0) * uFade * 0.92);
    }`,
});

export class SandDevils {
  // ground(p, fallback): the floor's height under p
  constructor(scene, fx, world, ground) {
    Object.assign(this, { scene, fx, world, ground });
    this.list = [];     // { m, at, e (its owner), id, source, p, st ('up' 'out' 'turn' 'back'), t (s in it), age, dir, end, tall, low (crouched, 0..1), lean, hit, dustT, grainT }
    this.spare = [];
    this.geo = null;
  }
  mesh() {
    const m = this.spare.pop() || new THREE.Mesh(this.geo ||= funnel(), skin());
    m.frustumCulled = false; m.renderOrder = 5; this.scene.add(m);
    return m;
  }
  // e whips it up at `at`, for `to`
  throw(at, to, e, p) {
    const D = { m: this.mesh(), at: at.clone(), e, id: e.id, source: e.type, p, st: 'up', t: 0, age: Math.random() * 9, dir: new THREE.Vector3(), end: at.clone(), tall: 0, low: 0, lean: new THREE.Vector2(), hit: false, dustT: 0, grainT: 0, done: false };
    this.aim(D, to, p.past); this.list.push(D); this.place(D);
    this.fx.impact(_v.copy(at).setY(at.y + 0.015), hostile(D.source), 0.02, 8);
    for (let i = 0; i < 6; i++) this.fx.puff(_v.set(at.x + cos(i * 1.05) * 0.04, at.y + 0.01, at.z + sin(i * 1.05) * 0.04), dust(), 0.04, 0.6, 0.5);
    sfx.devilRise();
    return D;
  }
  // from where it is to `past` m beyond `to`
  aim(D, to, past) {
    D.dir.set(to.x - D.at.x, 0, to.z - D.at.z); const far = D.dir.length(); if (far > 1e-4) D.dir.divideScalar(far); else D.dir.set(0, 0, 1);
    D.end.copy(D.at).addScaledVector(D.dir, far + past);
  }
  phase(D, st) { D.st = st; D.t = 0; D.hit = false; }
  place(D) {
    const tall = LOOK.num('devil-height', 0.28) * D.tall * (1 - 0.3 * D.low), wide = LOOK.num('devil-width', 0.23) * (0.5 + 0.5 * D.tall), U = D.m.material.uniforms, runs = D.st === 'out' || D.st === 'back';
    D.m.position.copy(D.at); D.m.scale.set(wide, max(1e-3, tall), wide);
    U.uT.value = D.age; U.uFill.value += ((runs ? 1 : 0.25) - U.uFill.value) * 0.15; U.uFade.value = min(1, D.tall * 2 + 0.15); U.uLean.value.copy(D.lean);
  }
  // a run along D.dir: up and down over the ground. False when something stands in its way
  run(D, step) {
    const { at, dir } = D, y = this.ground(_p.set(at.x + dir.x * step, at.y, at.z + dir.z * step), null), wall = this.world.cast(_p.set(at.x, at.y + STEP, at.z), dir, 0.05);
    if (y === null || Math.abs(y - at.y) > STEP || wall && wall.distance < 0.04 && Math.abs(wall.normal?.y ?? 0) < 0.5) return false;
    at.set(at.x + dir.x * step, y, at.z + dir.z * step); return true;
  }
  // is any of the jelly in it: a pillar `radius` m round, as tall as it stands
  touches(D, player) {
    const P = player.position, up = P.y - D.at.y;
    return hypot(P.x - D.at.x, P.z - D.at.z) < D.p.radius + player.radius && up < LOOK.num('devil-height', 0.28) * 0.85 && up > -player.height;
  }
  update(dt, player) {
    if (!this.list.length) return;
    for (const D of this.list) {
      const { at, p } = D, owner = !D.e.dead && D.e.id === D.id; D.t += dt; D.age += dt;
      let to = 0;   // how hard it leans along D.dir: forward before it goes, its top left behind as it runs
      if (D.st === 'up') {
        D.tall = S(D.t, 0, RISE); if (D.t < p.wait - p.lock) this.aim(D, player.position, p.past);
        to = LOOK.num('devil-lean', 0.6) * S(D.t, 0.2, p.wait - p.lock);
        if (D.t >= p.wait) { this.phase(D, 'out'); this.off(D); }
      } else if (D.st === 'out' || D.st === 'back') {
        const left = hypot(D.end.x - at.x, D.end.z - at.z), step = min(left, p.speed * (D.st === 'back' ? HOME : 1) * dt), ok = this.run(D, step); to = -0.35;
        if (!D.hit && this.touches(D, player)) this.strike(D);
        if (!ok || left - step < 0.002) { if (D.st === 'back') { this.fall(D); continue; } this.phase(D, 'turn'); }
      } else {
        if (!owner) { this.fall(D); continue; }
        if (D.t < p.turn - 0.2) this.aim(D, D.e.pos, 0);
        to = LOOK.num('devil-lean', 0.6) * S(D.t, 0, p.turn - 0.2);
        if (D.t >= p.turn) { this.phase(D, 'back'); this.off(D); }
      }
      const fast = D.st === 'out' || D.st === 'back'; D.low += ((fast ? -0.4 : max(0, to)) - D.low) * min(1, (fast ? 18 : 7) * dt);   // (it crouches into the lean, and springs up out of it)
      const q = min(1, 9 * dt); D.lean.x += (D.dir.x * to - D.lean.x) * q; D.lean.y += (D.dir.z * to - D.lean.y) * q;
      this.place(D);
      if ((D.dustT -= dt) <= 0) { D.dustT = fast ? 0.05 : 0.09; const a = D.age * 11, back = fast ? 0 : 0.09 * max(0, to), wide = 0.03 + 0.02 * sin(D.age * 37); this.fx.puff(_v.set(at.x + cos(a) * wide - D.dir.x * back, at.y + 0.01, at.z + sin(a) * wide - D.dir.z * back), dust(), 0.03 + 0.4 * wide * (0.5 + 0.5 * sin(D.age * 53)), 0.5, fast ? 0.34 : 0.45); }   // (leaning, it scrapes the sand out behind it)
      if ((D.grainT -= dt) <= 0) {   // grains climbing round it
        D.grainT = juice.calm ? 0.12 : 0.045; const a = D.age * 23, h = (D.age * 1.7) % 1, r = 0.03 + 0.08 * h;
        this.fx.glow.emit(_v.set(at.x + cos(a) * r, at.y + 0.02 + 0.2 * h, at.z + sin(a) * r), hostile(D.source), 0.0065, 0.002, 0.3, 0.9, _p.set(-sin(a) * 0.35, 0.16, cos(a) * 0.35), 0);
      }
      sfx.devilSpin(fast ? 1 : 0.3);
    }
    if (this.list.some((D) => D.done)) this.list = this.list.filter((D) => !D.done);
  }
  // it is off: the sand kicked out behind it
  off(D) {
    const { at, dir } = D; sfx.devilGo();
    for (let i = 0; i < 6; i++) { const s = (i - 2.5) * 0.35, b = 0.03 + 0.045 * ((i * 0.618 + D.age) % 1); this.fx.puff(_v.set(at.x - dir.x * b - dir.z * s * 0.06, at.y + 0.012 + 0.012 * (i % 3), at.z - dir.z * b + dir.x * s * 0.06), dust(), 0.028 + 0.016 * (i % 3), 0.45, 0.36); this.fx.glow.emit(_v, hostile(D.source), 0.01, 0.003, 0.35, 1, _p.set(-dir.x * 0.5 - dir.z * s, 0.3, -dir.z * 0.5 + dir.x * s), 1.4); }
  }
  strike(D) {
    D.hit = true;
    this.fx.impact(_p.copy(D.at).setY(D.at.y + 0.05), hostile(D.source), 0.03, 12);
    sfx.devilHit(); juice.feel('impact');
    bus.emit('damage_taken', { targetId: PLAYER, amount: D.p.dmg, source: D.source, from: D.id, at: D.at.clone() });
  }
  drop(D) { D.done = true; this.scene.remove(D.m); this.spare.push(D.m); }
  // it falls apart: what stood there comes down, and lies there as a scuff
  fall(D) {
    this.drop(D);
    const { at } = D, R = 0.09;
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + D.age, q = R * (i % 2 ? 0.7 : 0.35); this.fx.puff(_v.set(at.x + cos(a) * q, at.y + 0.015 + 0.012 * (i % 3), at.z + sin(a) * q), dust(), R * 0.42, 0.65 + 0.05 * i, 0.5); }
    for (let i = 0; i < 3; i++) this.fx.puff(_v.set(at.x, at.y + 0.05 + 0.055 * i, at.z), dust(), R * (0.42 - 0.07 * i), 0.7 + 0.1 * i, 0.4);
    this.fx.splat(_p.copy(at), dust(), R, 'dust');
    sfx.devilFall();
  }
  // shown once while the game builds its shaders (main.js warmUp)
  warm(on, at) {
    if (!on) { if (this.warming) { this.scene.remove(this.warming); this.spare.push(this.warming); this.warming = null; } return; }
    this.warming = this.mesh(); this.warming.position.copy(at); this.warming.scale.setScalar(0.03);
  }
  clear() { for (const D of this.list) this.drop(D); this.list = []; }
}
