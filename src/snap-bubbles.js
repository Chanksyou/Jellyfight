// The mantis shrimp's snap bubble (the burrow word, bubble=): its clubs open so fast that the air they leave behind boils. The punch leaves a
// bubble standing where it came up: a ball, its foot in the sand, that swells, fast and then slower, until it is as wide as it will hurt, shudders, and cracks
// like a shot. No circle on the ground: its skin is the edge.
import * as THREE from 'three';
import { bus, PLAYER } from './events.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { hostile, blastHits, LOGV_PARS, LOGF_PARS } from './vfx.js';

const _v = new THREE.Vector3(), _p = new THREE.Vector3(), S = THREE.MathUtils.smoothstep, { sin, cos, min, PI } = Math;
const UP = 0.5;       // of its radius: how high its middle is over the ground
const FULL = 0.75;   // of its life, when it has swollen as wide as it will hurt

const skin = () => new THREE.ShaderMaterial({
  name: 'snap bubble', transparent: true, depthWrite: false, toneMapped: false,
  uniforms: { uT: { value: 0 }, uK: { value: 0 }, uHot: { value: hostile('cicada') }, uPale: { value: new THREE.Color(LOOK.color('snap-pale', '#f4ffe0')) } },
  vertexShader: /* glsl */`
    ${LOGV_PARS}
    uniform float uT, uK; varying vec3 vN, vEye, vP;
    void main() {
      vP = position; vec3 p = position * (1.0 + (0.03 + 0.04 * uK) * sin(position.x * 5.0 + uT * 23.0) * sin(position.y * 6.0 - uT * 19.0) * sin(position.z * 5.0 + uT * 17.0));   // it shudders
      vec4 at = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vEye = normalize(-at.xyz);
      gl_Position = projectionMatrix * at;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */`
    ${LOGF_PARS}
    uniform float uT, uK; uniform vec3 uHot, uPale; varying vec3 vN, vEye, vP;
    void main() {
      #include <logdepthbuf_fragment>
      float rim = pow(1.0 - max(0.0, dot(normalize(vN), normalize(vEye))), 4.0);
      float swirl = sin(vP.y * 9.0 + sin(vP.x * 5.0 + uT * 4.0) * 2.0 + uT * 7.0) * sin(vP.x * 7.0 - uT * 5.0 + vP.z * 6.0), froth = smoothstep(0.55, 0.95, swirl) * 0.3;
      float glint = pow(max(0.0, dot(normalize(vN), normalize(vec3(-0.4, 0.75, 0.55)))), 40.0);
      vec3 col = mix(uHot, uPale, clamp(rim * 0.55 + glint + uK * 0.3, 0.0, 1.0));
      gl_FragColor = vec4(col * (1.0 + 0.4 * uK), clamp(0.04 + rim * 0.75 + froth + glint + uK * 0.22, 0.0, 1.0));
    }`,
});

export class SnapBubbles {
  constructor(scene, fx, ground) {
    Object.assign(this, { scene, fx, ground });   // ground(p, fallback): the floor's height under p
    this.list = [];    // standing: { m, at, t, T, p, id, source }
    this.spare = [];
  }
  mesh() { const m = this.spare.pop() || new THREE.Mesh(this.geo ||= new THREE.SphereGeometry(1, 40, 24), skin()); m.renderOrder = 5; this.scene.add(m); return m; }
  // it came up: the bubble stands, for `secs`
  stand(e, p, secs) {
    const m = this.mesh(); m.scale.setScalar(0.001); m.position.copy(e.burrowAt);
    this.list.push({ m, at: e.burrowAt.clone(), t: 0, T: secs, p, id: e.id, source: e.type, frothT: 0 });
    sfx.snapSwell(secs);
  }
  update(dt, player, t) {
    if (!this.list.length) return;
    for (const B of this.list) {
      B.t += dt;
      const k = min(1, B.t / B.T), r = B.p.wide * (1 - (1 - min(1, k / FULL)) ** 2), U = B.m.material.uniforms;
      B.m.scale.setScalar(Math.max(0.001, r)); B.m.position.y = B.at.y + r * UP; B.m.rotation.y = B.t * 2; U.uT.value = t; U.uK.value = S(k, FULL, 1);
      this.fx.glow.hold(_p.copy(B.at).setY(B.at.y + 0.02), hostile('cicada'), 0.05 + 0.1 * U.uK.value, 0.3 + 0.5 * U.uK.value);
      if ((B.frothT -= dt) <= 0) { B.frothT = 0.03; const a = t * 31, u = 0.2 + 0.6 * ((t * 7) % 1), q = Math.sqrt(1 - u * u); this.fx.glow.emit(_p.set(B.at.x + cos(a) * r * q, B.at.y + r * (UP + u), B.at.z + sin(a) * r * q), U.uPale.value, 0.007, 0.002, 0.22, 0.9, _v.set(cos(a) * 0.1, 0.05, sin(a) * 0.1), 0); }   // froth coming off its skin
      if (k >= 1) this.snap(B, player);
    }
    if (this.list.some((B) => B.done)) this.list = this.list.filter((B) => !B.done);
  }
  drop(B) { B.done = true; this.scene.remove(B.m); this.spare.push(B.m); }
  snap(B, player) {
    this.drop(B);
    const { at, p } = B, col = hostile('cicada'), hurt = blastHits(_v.copy(at).setY(at.y + p.wide * UP), p.wide, player.position, player), W = p.wide, mid = _p.set(at.x, at.y + 0.05, at.z);
    this.fx.glow.emit(mid, B.m.material.uniforms.uPale.value, 0.06, 0.22, 0.09, 1.5);   // the light in it as it cracks
    this.fx.impact(mid, col, 0.04, 16);
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * PI * 2 + B.id, x = at.x + cos(a) * W * 0.8, z = at.z + sin(a) * W * 0.8;
      if (i % 2) this.fx.puff(_v.set(x, this.ground(_p.set(x, at.y, z), at.y) + 0.01, z), LOOK.color('devil-dust', '#a88a70'), W * 0.16, 0.45, 0.45);   // the sand it lifts, as far out as it hurt
      this.fx.glow.emit(_p.set(at.x + cos(a) * W, at.y + 0.02 + 0.03 * (i % 4), at.z + sin(a) * W), col, 0.012, 0.004, 0.28, 1, _v.set(-cos(a) * W * 2.4, 0.1, -sin(a) * W * 2.4), 0.4);   // its skin, falling in
    }
    sfx.snapCrack(hurt);
    juice.feel(hurt || player.position.distanceTo(at) < 0.4 ? 'impact' : 'hit');
    if (hurt) bus.emit('damage_taken', { targetId: PLAYER, amount: p.pop, source: B.source, from: B.id, at: at.clone() });
  }
  // shown once while the game builds its shaders (main.js warmUp)
  warm(on, at) {
    if (!on) { if (this.warming) { this.scene.remove(this.warming); this.spare.push(this.warming); this.warming = null; } return; }
    this.warming = this.mesh(); this.warming.position.copy(at); this.warming.scale.setScalar(0.02);
  }
  clear() { for (const B of this.list) this.drop(B); this.list = []; }
}
