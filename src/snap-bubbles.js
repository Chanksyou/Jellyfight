// The mantis shrimp's snap bubble (the burrow word, bubble=): its clubs open so fast that the air they leave behind boils. The punch leaves a
// bubble standing where it came up; it swells, then falls in on itself and cracks like a shot, and a low wave runs out over the ground as far as
// the outer circle. That circle is there from the moment the ground locks, filling later than the punch's own, inside it. Jump, and it goes under you.
import * as THREE from 'three';
import { bus, PLAYER } from './events.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { hostile, TeleMaterial, LOGV_PARS, LOGF_PARS } from './vfx.js';

const _v = new THREE.Vector3(), _p = new THREE.Vector3(), S = THREE.MathUtils.smoothstep, { sin, cos, min, max, PI } = Math;
const FALL = 0.8;   // of its life, when it stops swelling and falls in
const STEP = 0.1;   // m: ground further than this above or below its middle has no circle drawn on it, and no wave

const skin = () => new THREE.ShaderMaterial({
  name: 'snap bubble', transparent: true, depthWrite: false, toneMapped: false,
  uniforms: { uT: { value: 0 }, uK: { value: 0 }, uHot: { value: hostile('cicada') }, uPale: { value: new THREE.Color(LOOK.color('snap-pale', '#f4ffe0')) } },
  vertexShader: /* glsl */`
    ${LOGV_PARS}
    uniform float uT, uK; varying vec3 vN, vEye, vP;
    void main() {
      vP = position; vec3 p = position * (1.0 + (0.05 + 0.09 * uK) * sin(position.x * 5.0 + uT * 23.0) * sin(position.y * 6.0 - uT * 19.0) * sin(position.z * 5.0 + uT * 17.0));   // it shudders
      vec4 at = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vEye = normalize(-at.xyz);
      gl_Position = projectionMatrix * at;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */`
    ${LOGF_PARS}
    uniform float uT, uK; uniform vec3 uHot, uPale; varying vec3 vN, vEye, vP;
    void main() {
      #include <logdepthbuf_fragment>
      float rim = pow(1.0 - max(0.0, dot(normalize(vN), normalize(vEye))), 2.4);
      float swirl = sin(vP.y * 9.0 + sin(vP.x * 5.0 + uT * 4.0) * 2.0 + uT * 7.0) * sin(vP.x * 7.0 - uT * 5.0 + vP.z * 6.0), froth = smoothstep(0.55, 0.95, swirl) * 0.45;
      float glint = pow(max(0.0, dot(normalize(vN), normalize(vec3(-0.4, 0.75, 0.55)))), 40.0);
      vec3 col = mix(uHot, uPale, clamp(rim * 0.55 + glint + uK * 0.7, 0.0, 1.0));
      gl_FragColor = vec4(col * (1.0 + 0.8 * uK), clamp(0.1 + rim * 0.85 + froth + glint + uK * 0.6, 0.0, 1.0));
    }`,
});

export class SnapBubbles {
  constructor(scene, fx, ground) {
    Object.assign(this, { scene, fx, ground });   // ground(p, fallback): the floor's height under p
    this.marks = [];   // pooled Warnings: { floor, vol, busy, owner }
    this.list = [];    // standing: { m, mark, at, t, T, wait (the share of the Warning gone when it stood up), p, id, source }
    this.spare = [];
    this.circle = new THREE.RingGeometry(0, 1, 48, 5).rotateX(-PI / 2);   // (cut into rings, so it lies on a slope)
  }
  mark(owner = null) {
    let M = this.marks.find((x) => !x.busy);
    if (!M) { M = { floor: new THREE.Mesh(this.circle, new TeleMaterial(hostile('cicada'), 'circle')), vol: this.fx.volume(hostile('cicada'), 'disc', _v.set(0, 0, 0), 1) }; M.floor.renderOrder = 3; M.floor.material.uniforms.uCut.value = STEP; this.marks.push(M); }
    M.busy = true; M.owner = owner; this.scene.add(M.floor, M.vol);
    return M;
  }
  unmark(M) { M.busy = false; M.owner = null; this.scene.remove(M.floor, M.vol); }
  place(M, at, p, k, t) {
    M.floor.position.copy(at).setY(at.y + 0.003); M.floor.scale.setScalar(p.wide); M.vol.position.copy(at); M.vol.scale.set(p.wide, p.low, p.wide);
    M.floor.material.progress = M.vol.material.progress = k; M.floor.material.opacity = LOOK.num('snap-warning-opacity', 0.34) * (0.85 + 0.15 * Math.abs(sin(t * (k > 0.7 ? 26 : 12))));
  }
  // it came up: the bubble stands, for `secs`. e.snapMark: its circle, there since the ground locked (update)
  stand(e, p, secs) {
    const m = this.spare.pop() || new THREE.Mesh(this.geo ||= new THREE.IcosahedronGeometry(1, 4), skin()), mark = e.snapMark || this.mark(); e.snapMark = null; mark.owner = null;
    m.renderOrder = 5; this.scene.add(m); m.scale.setScalar(0.001); m.position.copy(e.burrowAt);
    this.list.push({ m, mark, at: e.burrowAt.clone(), t: 0, T: secs, wait: p.warn / (p.warn + p.bubble), p, id: e.id, source: e.type, frothT: 0 });
    sfx.snapSwell(secs);
  }
  // bugs: for the circles of those locked in the ground
  update(dt, player, t, bugs) {
    for (const M of this.marks) if (M.owner && (M.owner.dead || !M.owner.under)) { M.owner.snapMark = null; this.unmark(M); }
    for (const e of bugs) if (e.snapP && !e.dead && e.under && e.burrowLocked) { const p = e.snapP; this.place(e.snapMark ||= this.mark(e), e.burrowAt, p, e.burrowK * p.warn / (p.warn + p.bubble), t); }
    if (!this.list.length) return;
    for (const B of this.list) {
      B.t += dt;
      const k = min(1, B.t / B.T), size = LOOK.num('snap-size', 0.085), r = size * (k < FALL ? 0.25 + 0.75 * (1 - (1 - k / FALL) ** 3) : max(0.04, 1 - S(k, FALL, 1) ** 0.7)), U = B.m.material.uniforms;
      B.m.position.set(B.at.x, B.at.y + size * 0.62, B.at.z); B.m.scale.setScalar(r); B.m.rotation.y = B.t * 2; U.uT.value = t; U.uK.value = S(k, FALL - 0.1, 1);
      this.place(B.mark, B.at, B.p, B.wait + (1 - B.wait) * k, t);
      this.fx.glow.hold(B.m.position, hostile('cicada'), r * (2.2 + 2 * U.uK.value), 0.3 + 0.5 * U.uK.value);
      if ((B.frothT -= dt) <= 0) { B.frothT = 0.03; const a = t * 31, q = k < FALL ? 1 : 1.9; this.fx.glow.emit(_p.set(B.at.x + cos(a) * r * q, B.at.y + size * 0.62 + sin(t * 17) * r * 0.8, B.at.z + sin(a) * r * q), U.uPale.value, 0.007, 0.002, 0.22, 0.9, _v.set(-cos(a), 0, -sin(a)).multiplyScalar(k < FALL ? -0.1 : 0.5), 0); }   // froth coming off it, then drawn in
      if (k >= 1) this.snap(B, player);
    }
    if (this.list.some((B) => B.done)) this.list = this.list.filter((B) => !B.done);
  }
  drop(B) { B.done = true; this.scene.remove(B.m); this.spare.push(B.m); this.unmark(B.mark); }
  // is any of the jelly in the wave: as far out as the circle is drawn, and no higher over the ground under it than `low`
  caught(at, p, player) {
    const f = player.position, y = this.ground(f, f.y);
    return Math.hypot(f.x - at.x, f.z - at.z) < p.wide + player.radius && f.y - y < p.low && Math.abs(y - at.y) < STEP;
  }
  snap(B, player) {
    this.drop(B);
    const { at, p } = B, col = hostile('cicada'), hurt = this.caught(at, p, player), W = p.wide, mid = _p.set(at.x, at.y + 0.05, at.z);
    this.fx.glow.emit(mid, B.m.material.uniforms.uPale.value, 0.06, 0.22, 0.09, 1.5);   // the light in it as it cracks
    this.fx.impact(mid, col, 0.04, 16);
    this.fx.ring(_v.set(at.x, at.y + 0.004, at.z), col, W, 0.3); this.fx.ring(_v.set(at.x, at.y + 0.012, at.z), B.m.material.uniforms.uPale.value, W * 0.7, 0.2);
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * PI * 2 + B.id, x = at.x + cos(a) * W * 0.8, z = at.z + sin(a) * W * 0.8;
      if (i % 2) this.fx.puff(_v.set(x, this.ground(_p.set(x, at.y, z), at.y) + 0.01, z), LOOK.color('devil-dust', '#a88a70'), W * 0.16, 0.45, 0.45);   // the wave, in the sand it lifts
      this.fx.glow.emit(_p.set(at.x + cos(a) * 0.03, at.y + 0.02, at.z + sin(a) * 0.03), col, 0.012, 0.004, 0.28, 1, _v.set(cos(a) * W * 3.4, 0.08, sin(a) * W * 3.4), 0.4);
    }
    sfx.snapCrack(hurt);
    juice.feel(hurt || player.position.distanceTo(at) < 0.4 ? 'impact' : 'hit');
    if (hurt) bus.emit('damage_taken', { targetId: PLAYER, amount: p.pop, source: B.source, from: B.id, at: at.clone() });
  }
  // shown once while the game builds its shaders (main.js warmUp)
  warm(on, at) {
    if (!on) { if (this.warming) { this.unmark(this.warming.M); this.scene.remove(this.warming.m); this.spare.push(this.warming.m); this.warming = null; } return; }
    const M = this.mark(), m = new THREE.Mesh(this.geo ||= new THREE.IcosahedronGeometry(1, 4), skin()); this.warming = { M, m };
    m.renderOrder = 5; this.scene.add(m); m.position.copy(at); m.scale.setScalar(0.02); this.place(M, at, { wide: 0.05, low: 0.02 }, 0.5, 0);
  }
  clear() { for (const B of this.list) this.drop(B); this.list = []; for (const M of this.marks) if (M.owner) { M.owner.snapMark = null; this.unmark(M); } }
}
