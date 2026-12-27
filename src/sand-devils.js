// The lacewing's sand devil (the prism word, devil=#true): the sand it has whipped up stands and walks. It wanders toward you over the ground,
// swaying, and on every beat of the song throws a turn of glassy grit out all round it (prism-balls.js `grit`), each turned on from the last, so
// the gaps spiral. The circle under it is the Blast it goes in: it walks with it and fills till it does. For its last beats it only spins.
import * as THREE from 'three';
import { bus, PLAYER } from './events.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { hostile, blastHits, LOGV_PARS, LOGF_PARS } from './vfx.js';

const _v = new THREE.Vector3(), _p = new THREE.Vector3(), S = THREE.MathUtils.smoothstep, { sin, cos, min, max, PI } = Math;
const STAND = 1.5;    // beats before the end that it stops walking
const STEP = 0.05;    // m: a rise it can climb in a step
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
      float hot = smoothstep(0.62, 0.78, sand) * smoothstep(0.9, 0.0, y) * (0.5 + 0.5 * uFill) + inner * smoothstep(0.5, 0.0, y) * 0.5 * uFill;   // glass in it, catching its own light, more as it comes to burst
      gl_FragColor = vec4(mix(col, uHot * 1.25, clamp(hot, 0.0, 1.0)), clamp(a + hot * 0.4, 0.0, 1.0) * uFade * 0.92);
    }`,
});

export class SandDevils {
  // balls: PrismBalls, whose Warnings and bolts it shares; ground(p, fallback): the floor's height under p
  constructor(scene, fx, world, balls, ground) {
    Object.assign(this, { scene, fx, world, balls, ground });
    this.list = [];     // walking: { m, mark, at, b0 (the beat it stood up on), beats, last, ring, way (heading), lean, p, id, source, t, dustT, grainT }
    this.spare = [];
    this.geo = null;
  }
  flying() { return this.list.length; }
  mesh() {
    const m = this.spare.pop() || new THREE.Mesh(this.geo ||= funnel(), skin());
    m.frustumCulled = false; m.renderOrder = 5; this.scene.add(m);
    return m;
  }
  // it stands up on the ground at `at`, on beat `beat`, and goes for `to`
  throw(at, to, p, id, source, beat) {
    const D = { m: this.mesh(), mark: this.balls.mark(), at: at.clone(), to: at.clone(), b0: beat, beats: p.beats, last: Math.floor(beat), ring: 0, way: Math.atan2(to.x - at.x, to.z - at.z), lean: new THREE.Vector2(), p, id, source, t: Math.random() * 9, dustT: 0, grainT: 0 };
    this.list.push(D); this.place(D, 0);
    this.fx.impact(_v.copy(at).setY(at.y + 0.015), hostile(source), 0.02, 8);
    for (let i = 0; i < 6; i++) this.fx.puff(_v.set(at.x + cos(i * 1.05) * 0.04, at.y + 0.01, at.z + sin(i * 1.05) * 0.04), dust(), 0.04, 0.6, 0.5);
    sfx.devilRise();
  }
  place(D, f) {
    const { at, m, mark } = D, tall = LOOK.num('devil-height', 0.28) * S(f, -0.02, 0.1) * (1 + 0.25 * S(f, 0.8, 1)), wide = LOOK.num('devil-width', 0.23) * (0.5 + 0.5 * S(f, 0, 0.12)) * (1 + 0.45 * S(f, 0.82, 1)), U = m.material.uniforms;
    m.position.copy(at); m.scale.set(wide, max(1e-3, tall), wide);
    U.uT.value = D.t; U.uFill.value = f; U.uFade.value = min(1, f * 12 + 0.15); U.uLean.value.copy(D.lean);
    mark.floor.position.copy(at).setY(at.y + 0.003); mark.vol.position.copy(at);
    mark.floor.scale.setScalar(D.p.radius); mark.vol.scale.setScalar(D.p.radius);
    mark.floor.material.progress = mark.vol.material.progress = f;
    mark.floor.material.opacity = LOOK.num('devil-warning-opacity', 0.4) * (0.85 + 0.15 * Math.abs(sin(D.t * (f > 0.7 ? 22 : 10)))); mark.vol.material.opacity = LOOK.num('prism-dome-opacity', 0.26);
  }
  update(dt, player, beat) {
    if (!this.list.length) return;
    for (const D of this.list) {
      D.t += dt;
      const f = min(1, max(0, (beat - D.b0) / D.beats)), { at } = D, left = D.beats * (1 - f);
      // toward you, but it comes round slowly and never goes straight; its last beats it stands
      const go = D.p.walk * S(beat - D.b0, 0.2, 1) * S(left, STAND, STAND + 0.7);
      let turn = Math.atan2(player.position.x - at.x, player.position.z - at.z) - D.way; turn = Math.atan2(sin(turn), cos(turn)); D.way += max(-2.2 * dt, min(2.2 * dt, turn));
      if (go > 0.001) {
        const a = D.way + 0.95 * sin(D.t * 3.3), dx = sin(a) * go * dt, dz = cos(a) * go * dt, y = this.ground(_p.set(at.x + dx, at.y, at.z + dz), null);
        const wall = this.world.cast(_p.set(at.x, at.y + STEP, at.z), _v.set(sin(a), 0, cos(a)), 0.05);
        if (y !== null && Math.abs(y - at.y) < STEP && !(wall && wall.distance < 0.04 && Math.abs(wall.normal?.y ?? 0) < 0.5)) at.set(at.x + dx, y, at.z + dz); else D.way += 2.6 * dt;   // (it slides off what it can't climb)
        D.lean.x += (-sin(a) * 0.35 - D.lean.x) * min(1, 4 * dt); D.lean.y += (-cos(a) * 0.35 - D.lean.y) * min(1, 4 * dt);
      } else D.lean.multiplyScalar(Math.exp(-4 * dt));
      this.place(D, f);
      if ((D.dustT -= dt) <= 0) { D.dustT = 0.1; const a = D.t * 11; this.fx.puff(_v.set(at.x + cos(a) * 0.045, at.y + 0.01, at.z + sin(a) * 0.045), dust(), 0.045, 0.6, 0.5); }
      if ((D.grainT -= dt) <= 0) {   // grains climbing round it
        D.grainT = juice.calm ? 0.12 : 0.045; const a = D.t * 23, h = (D.t * 1.7) % 1, r = 0.03 + 0.08 * h;
        this.fx.glow.emit(_v.set(at.x + cos(a) * r, at.y + 0.02 + 0.2 * h, at.z + sin(a) * r), hostile(D.source), 0.0065, 0.002, 0.3, 0.9, _p.set(-sin(a) * 0.35, 0.16, cos(a) * 0.35), 0);
      }
      sfx.devilSpin(f);
      const n = Math.floor(beat);
      if (n > D.last && f < 1) { D.last = n; this.fling(D); }
      if (f >= 1) this.burst(D, player);
    }
    if (this.list.some((D) => D.done)) this.list = this.list.filter((D) => !D.done);
  }
  fling(D) { D.to.copy(D.at); const n = this.balls.grit(D, D.at, D.ring * PI * 2 / D.p.count * 0.38); sfx.devilFling(); return n; }
  drop(D) { D.done = true; this.scene.remove(D.m); this.spare.push(D.m); this.balls.unmark(D.mark); }
  // it goes: a Blast as wide as its circle, the sand of it thrown out, and one last turn of grit
  burst(D, player) {
    this.drop(D);
    const { at } = D, R = D.p.radius, col = hostile(D.source), hurt = blastHits(at, R, player.position, player);
    this.fling(D);
    this.fx.impact(_p.copy(at).setY(at.y + 0.015), col, R * 0.3, 14);
    this.fx.ring(_p.copy(at).setY(at.y + 0.003), col, R, 0.35);          // the Blast's real reach
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + D.t, q = R * (i % 2 ? 0.7 : 0.35); this.fx.puff(_v.set(at.x + cos(a) * q, at.y + 0.015 + 0.012 * (i % 3), at.z + sin(a) * q), dust(), R * 0.42, 0.65 + 0.05 * i, 0.55); }
    for (let i = 0; i < 3; i++) this.fx.puff(_v.set(at.x, at.y + 0.05 + 0.055 * i, at.z), dust(), R * (0.42 - 0.07 * i), 0.7 + 0.1 * i, 0.4);   // what stood there, coming down
    for (let i = 0; i < 10; i++) { const a = i * 0.63 + D.t; this.fx.glow.emit(_p.copy(at).setY(at.y + 0.01), col, 0.011, 0.003, 0.5 + 0.03 * i, 1, _v.set(cos(a) * 0.3, 0.35 + 0.05 * (i % 4), sin(a) * 0.3), 1.7); }
    this.fx.splat(_p.copy(at), dust(), R * 0.6, 'dust');
    sfx.devilBurst(hurt);
    juice.feel(hurt ? 'impact' : 'hit');
    if (hurt) bus.emit('damage_taken', { targetId: PLAYER, amount: D.p.burst, source: D.source, from: D.id, at: at.clone() });
  }
  // shown once while the game builds its shaders (main.js warmUp)
  warm(on, at) {
    if (!on) { if (this.warming) { this.scene.remove(this.warming); this.spare.push(this.warming); this.warming = null; } return; }
    this.warming = this.mesh(); this.warming.position.copy(at); this.warming.scale.setScalar(0.03);
  }
  clear() { for (const D of this.list) this.drop(D); this.list = []; }
}
