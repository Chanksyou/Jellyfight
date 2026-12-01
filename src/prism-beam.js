// The Prism Jelly's Light Beam (bubbles.js beam): how a beam looks. Every beam, refraction ray and Crit star is
// one thin open tube (local +Z from 0 to 1) scaled to its length and width, drawn instanced as one batch
// (batch.js perInstance): a white-hot middle where the tube faces the camera, its colour at the edge, and as
// it fades (userData.extra, 0 to 1 over its life) the middle narrows and the edge shifts to violet, so the
// light seems to split. Additive and unlit (no light, CLAUDE.md rule 7; no ground mist, rule 3).
// Reduce effects holds the shimmer along it still. Numbers: --prism-* in content/look.css.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { batcher } from './batch.js';
import { juice } from './juice.js';

const _z = new THREE.Vector3(0, 0, 1), _d = new THREE.Vector3(), _s = new THREE.Vector3();

export function beamMaterial() {
  const uniforms = {
    uTime: { value: 0 },
    uMotion: { value: 1 },
    uCore: { value: new THREE.Color(LOOK.color('prism-core', '#ffffff')) },
    uViolet: { value: new THREE.Color(LOOK.color('prism-violet', '#b69cff')) },
    uGlow: { value: LOOK.num('prism-glow', 1.6) },
  };
  const m = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      #include <logdepthbuf_pars_vertex>
      #ifdef USE_INSTANCING
      attribute float instanceOpacity;
      attribute float instanceExtra;
      #endif
      varying vec3 vN; varying vec3 vV; varying vec3 vTint; varying float vOp; varying float vAge; varying float vAlong;
      void main() {
        mat4 mv = modelViewMatrix;
        vTint = vec3(1.0); vOp = 1.0; vAge = 0.0;
        #ifdef USE_INSTANCING
        mv = modelViewMatrix * instanceMatrix;
        vOp = instanceOpacity; vAge = instanceExtra;
        #endif
        #ifdef USE_INSTANCING_COLOR
        vTint = instanceColor;
        #endif
        vec4 p = mv * vec4(position, 1.0);
        vN = normalize(mat3(mv) * normal);
        vV = normalize(-p.xyz);
        vAlong = position.z;
        gl_Position = projectionMatrix * p;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <logdepthbuf_pars_fragment>
      uniform float uTime, uMotion, uGlow;
      uniform vec3 uCore, uViolet;
      varying vec3 vN; varying vec3 vV; varying vec3 vTint; varying float vOp; varying float vAge; varying float vAlong;
      void main() {
        #include <logdepthbuf_fragment>
        float f = abs(dot(normalize(vN), normalize(vV)));          // 1 down the middle of the tube, 0 at its edge
        float core = smoothstep(mix(0.55, 0.97, vAge), 1.0, f);    // the white-hot middle narrows as it fades
        vec3 edge = mix(vTint, uViolet, vAge * 0.7);                // and the edge splits toward violet
        float shimmer = 1.0 + 0.18 * uMotion * sin(vAlong * 60.0 - uTime * 40.0);
        float ends = smoothstep(0.0, 0.04, vAlong) * smoothstep(1.0, 0.96, vAlong);
        vec3 c = mix(edge, uCore * uGlow, core) * (0.35 + 0.65 * f) * shimmer;
        gl_FragColor = vec4(c * vOp * ends, 1.0);
      }`,
  });
  m.userData.perInstance = true;
  m.userData.extra = true;   // batch.js: an instanceExtra float, from each mesh's userData.extra (its age)
  m.userData.renderOrder = 5;
  return m;
}

export class PrismBeams {
  constructor(scene) {
    this.scene = scene;
    this.geo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    this.mat = beamMaterial();
    this.live = []; this.pool = [];
    this.most = LOOK.num('prism-most', 32);
    this.life = LOOK.num('prism-life', 0.16);
    this.colors = {
      beam: new THREE.Color(LOOK.color('prism-color', '#a8f4ff')),
      edge: new THREE.Color(LOOK.color('prism-edge', '#7fb8ff')),
      crit: new THREE.Color(LOOK.color('prism-crit', '#e8ffff')),
      gold: new THREE.Color(0xffd86a),
    };
  }

  // a beam from `a` to `b`, `w` m in radius, in `color` (a THREE.Color), fading over `life` s
  add(a, b, w, color = this.colors.beam, life = this.life) {
    const len = _d.copy(b).sub(a).length();
    if (len < 1e-5) return null;
    if (this.live.length >= this.most) this.drop(this.live[0]);
    let m = this.pool.pop();
    if (!m) { m = new THREE.Mesh(this.geo, this.mat); batcher.track(m); }
    if (!m.parent) this.scene.add(m);
    m.position.copy(a);
    m.quaternion.setFromUnitVectors(_z, _d.divideScalar(len));
    m.scale.set(w, w, len);
    m.userData.color = color; m.userData.opacity = 1; m.userData.extra = 0;
    m.visible = true;
    const B = { m, t: 0, life, w };
    this.live.push(B);
    return B;
  }

  // a 4-point star of light at `at`, `r` m along each arm: one across `dir`, one along it, flat so it reads from above (a Crit: wider)
  star(at, r, dir, color = this.colors.crit, life = this.life * 1.2) {
    const s = _s.set(-dir.z, 0, dir.x);   // (not _d: add() reuses it)
    if (s.lengthSq() < 1e-8) s.set(1, 0, 0);
    s.normalize().multiplyScalar(r);
    const a = at.clone().sub(s), b = at.clone().add(s);
    this.add(a, b, r * 0.08, color, life);
    s.set(s.z, 0, -s.x);   // the other arm, along dir
    this.add(a.copy(at).sub(s), b.copy(at).add(s), r * 0.08, color, life);
  }

  drop(B) {
    B.m.visible = false; this.pool.push(B.m);
    const i = this.live.indexOf(B);
    if (i >= 0) { this.live[i] = this.live[this.live.length - 1]; this.live.pop(); }
  }

  update(dt) {
    this.mat.uniforms.uMotion.value = juice.calm ? 0 : 1;
    if (!juice.calm) this.mat.uniforms.uTime.value += dt;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const B = this.live[i];
      B.t += dt;
      const u = Math.min(1, B.t / B.life);
      B.m.userData.opacity = 1 - u * u; B.m.userData.extra = u;
      B.m.scale.x = B.m.scale.y = B.w * (1 - u * 0.5);
      if (u >= 1) this.drop(B);
    }
  }

  clear() { while (this.live.length) this.drop(this.live[0]); }

  // a light node (prism-node: Crystal Web, Afterimage): a small floating crystal, white and violet, at `at`
  node(at) {
    this.nodeGeo ||= new THREE.OctahedronGeometry(1, 0);
    this.nodeMat ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(LOOK.color('prism-color', '#a8f4ff')), toneMapped: false });
    let m = (this.nodePool ||= []).pop();
    if (!m) { m = new THREE.Mesh(this.nodeGeo, this.nodeMat); batcher.track(m); }
    if (!m.parent) this.scene.add(m);
    const s = LOOK.num('prism-node-size', 0.006);
    m.position.copy(at).y += LOOK.num('prism-node-height', 0.012);
    m.scale.set(s * 0.6, s, s * 0.6);
    m.userData.y = m.position.y;
    m.visible = true;
    return m;
  }
  unnode(m) { m.visible = false; this.nodePool.push(m); }
  // it turns and bobs (still in Reduce effects), and blinks in its last second
  spin(m, dt, left) {
    if (!juice.calm) { m.rotation.y += dt * 2.2; m.position.y = m.userData.y + Math.sin(m.rotation.y * 1.5) * 0.002; }
    m.visible = left > 1 || Math.floor(left * 8) % 2 === 0;
  }

  // one beam for the shader warm-up (main.js): its program built before play
  warm(at) { return this.add(at, at.clone().setY(at.y + 0.02), 0.002, this.colors.beam, 1e6); }
}
