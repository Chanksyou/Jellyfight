// The Prism Jelly's Light Beam (bubbles.js beam): how a beam and its crystals look. Every beam, outer
// dispersion sheath, refraction ray and 6-point star is one thin open tube (local +Z from 0 to 1) scaled to
// its length and width, drawn instanced as one batch (batch.js perInstance): a white-hot middle that snaps
// bright on release, a cool optical pulse wave racing down its length, and as it fades (userData.extra, 0 to 1)
// the middle narrows while the edge splits toward violet. Directional hexagonal iris rings (ring) mark the
// muzzle, impacts and wall reflections in one instanced draw. Light nodes (Crystal Web, Afterimage) are
// multi-part faceted prismatic spires with cool-spectrum vertex colours and counter-rotating hexagonal halo
// rings (distinct silhouettes for persistent Crystal Web pylons vs one-shot Afterimage nodes). Additive and
// unlit (no light, CLAUDE.md rule 7; no ground mist, rule 3). Reduce effects holds shimmer and spin still.
// Numbers: --prism-* in content/look.css.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { batcher } from './batch.js';
import { juice } from './juice.js';

const _z = new THREE.Vector3(0, 0, 1), _d = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

// build a faceted 6-sided crystal bipyramid (taller upper spire, tapered base) with cool-spectrum per-face vertex colours
function prismSpireGeometry(colors) {
  const sides = 6, topY = 1.15, midY = 0.1, botY = -0.95;
  const pos = [], col = [];
  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz, c) => {
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    col.push(c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b);
  };
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = Math.cos(a0), z0 = Math.sin(a0), x1 = Math.cos(a1), z1 = Math.sin(a1);
    const cTop = colors[i % colors.length];
    const cBot = colors[(i + 2) % colors.length];
    pushTri(0, topY, 0, x1, midY, z1, x0, midY, z0, cTop);
    pushTri(0, botY, 0, x0, midY, z0, x1, midY, z1, cBot);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function beamMaterial() {
  const uniforms = {
    uTime: { value: 0 },
    uMotion: { value: 1 },
    uCore: { value: new THREE.Color(LOOK.color('prism-core', '#ffffff')) },
    uViolet: { value: new THREE.Color(LOOK.color('prism-violet', '#b69cff')) },
    uGlow: { value: LOOK.num('prism-beam-glow', 2.3) },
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
        float f = abs(dot(normalize(vN), normalize(vV)));            // 1 down the middle of the tube, 0 at its edge
        float snap = 1.0 + 1.25 * (1.0 - smoothstep(0.0, 0.24, vAge));   // blinding release snap over the first quarter
        float core = smoothstep(mix(0.42, 0.96, vAge), 1.0, f);      // the white-hot needle narrows as it fades
        vec3 edge = mix(vTint, uViolet, smoothstep(0.08, 0.9, vAge) * 0.85);   // chromatic split toward violet
        float wave = pow(0.5 + 0.5 * sin(vAlong * 44.0 - uTime * 68.0), 3.0);  // optical pulse racing down the beam
        float shimmer = 1.0 + uMotion * (0.22 * sin(vAlong * 60.0 - uTime * 40.0) + 0.35 * wave * (1.0 - vAge));
        float ends = smoothstep(0.0, 0.03, vAlong) * smoothstep(1.0, 0.95, vAlong);
        vec3 c = mix(edge * 1.25, uCore * uGlow, core) * (0.4 + 0.6 * f) * snap * shimmer;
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
    this.ringGeo = new THREE.TorusGeometry(1, 0.09, 4, 6);   // crisp 6-sided faceted optical iris ring
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    this.ringMat.userData.perInstance = true;
    this.ringMat.userData.renderOrder = 5;
    this.live = []; this.pool = [];
    this.rings = []; this.ringPool = [];
    this.most = LOOK.num('prism-most', 64);
    this.life = LOOK.num('prism-life', 0.21);
    this.sheath = LOOK.num('prism-sheath', 2.2);
    this.colors = {
      beam: new THREE.Color(LOOK.color('prism-color', '#a8f4ff')),
      edge: new THREE.Color(LOOK.color('prism-edge', '#7fb8ff')),
      violet: new THREE.Color(LOOK.color('prism-violet', '#b69cff')),
      crit: new THREE.Color(LOOK.color('prism-crit', '#e8ffff')),
      gold: new THREE.Color(0xffd86a),
    };
  }

  // a beam from `a` to `b`, `w` m in radius, in `color` (a THREE.Color), fading over `life` s (optional base opacity & swell)
  add(a, b, w, color = this.colors.beam, life = this.life, op = 1, swell = false) {
    const len = _d.copy(b).sub(a).length();
    if (len < 1e-5) return null;
    if (this.live.length >= this.most) this.drop(this.live[0]);
    let m = this.pool.pop();
    if (!m) { m = new THREE.Mesh(this.geo, this.mat); batcher.track(m); }
    if (!m.parent) this.scene.add(m);
    m.position.copy(a);
    m.quaternion.setFromUnitVectors(_z, _d.divideScalar(len));
    m.scale.set(w, w, len);
    m.userData.color = color; m.userData.opacity = op; m.userData.extra = 0;
    m.visible = true;
    const B = { m, t: 0, life, w, op, swell };
    this.live.push(B);
    return B;
  }

  // a layered primary beam: blinding inner core + wider violet-cyan dispersion sheath (same instanced draw)
  addLayered(a, b, w, color = this.colors.beam, life = this.life, crit = false) {
    const core = this.add(a, b, w, color, life * 0.9, 1, false);
    this.add(a, b, w * this.sheath * (crit ? 1.25 : 1), crit ? this.colors.violet : this.colors.edge, life, crit ? 0.62 : 0.45, true);
    return core;
  }

  // a crisp 6-sided optical iris ring at `at`, perpendicular to `dir`, expanding out to `r` m
  ring(at, r, dir, color = this.colors.beam, life = this.life * 0.72) {
    if (this.rings.length >= 24) this.dropRing(this.rings[0]);
    let m = this.ringPool.pop();
    if (!m) { m = new THREE.Mesh(this.ringGeo, this.ringMat); batcher.track(m); }
    if (!m.parent) this.scene.add(m);
    m.position.copy(at);
    _d.copy(dir);
    if (_d.lengthSq() < 1e-8) _d.set(0, 0, 1); else _d.normalize();
    m.quaternion.setFromUnitVectors(_z, _d);
    const r0 = r * 0.32;
    m.scale.set(r0, r0, r0);
    m.userData.color = color; m.userData.opacity = 0.95;
    m.visible = true;
    const R = { m, t: 0, life, r, spin: (Math.random() < 0.5 ? 1 : -1) * 5.5 };
    this.rings.push(R);
    return R;
  }

  // a 6-point 3D star of light at `at`, `r` m along each arm (horizontal across `dir`, vertical, and diagonal) so it pops from every angle
  star(at, r, dir, color = this.colors.crit, life = this.life * 1.1) {
    const s = _s.set(-dir.z, 0, dir.x);
    if (s.lengthSq() < 1e-8) s.set(1, 0, 0);
    s.normalize().multiplyScalar(r);
    this.add(_a.copy(at).sub(s), _b.copy(at).add(s), r * 0.1, color, life);
    _u.set(0, r * 0.9, 0);
    this.add(_a.copy(at).sub(_u), _b.copy(at).add(_u), r * 0.09, color, life);
    s.set(s.z * 0.72, r * 0.55, -s.x * 0.72);
    this.add(_a.copy(at).sub(s), _b.copy(at).add(s), r * 0.075, this.colors.violet, life * 0.9);
  }

  drop(B) {
    B.m.visible = false; this.pool.push(B.m);
    const i = this.live.indexOf(B);
    if (i >= 0) { this.live[i] = this.live[this.live.length - 1]; this.live.pop(); }
  }

  dropRing(R) {
    R.m.visible = false; this.ringPool.push(R.m);
    const i = this.rings.indexOf(R);
    if (i >= 0) { this.rings[i] = this.rings[this.rings.length - 1]; this.rings.pop(); }
  }

  update(dt) {
    this.mat.uniforms.uMotion.value = juice.calm ? 0 : 1;
    if (!juice.calm) this.mat.uniforms.uTime.value += dt;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const B = this.live[i];
      B.t += dt;
      const u = Math.min(1, B.t / B.life);
      B.m.userData.opacity = B.op * (1 - u * u); B.m.userData.extra = u;
      // core snaps wide on release then contracts to a needle; outer sheath blooms slightly outward as it dissolves
      const k = B.swell ? 0.85 + u * 0.65 : (u < 0.15 ? 1.25 - u : 1.1 - u * 0.72);
      B.m.scale.x = B.m.scale.y = B.w * k;
      if (u >= 1) this.drop(B);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const R = this.rings[i];
      R.t += dt;
      const u = Math.min(1, R.t / R.life);
      const ease = 1 - (1 - u) * (1 - u);
      const sc = R.r * (0.32 + ease * 0.88);
      R.m.scale.set(sc, sc, sc * 0.6);
      if (!juice.calm) R.m.rotateZ(R.spin * dt);
      R.m.userData.opacity = 0.95 * (1 - u * u);
      if (u >= 1) this.dropRing(R);
    }
  }

  clear() {
    while (this.live.length) this.drop(this.live[0]);
    while (this.rings.length) this.dropRing(this.rings[0]);
  }

  // build the shared geometries & materials for light nodes (Crystal Web pylons & Afterimage prisms) once
  _initNodes() {
    if (this.spireGeo) return;
    const palette = [
      new THREE.Color(LOOK.color('prism-core', '#ffffff')),
      new THREE.Color(LOOK.color('prism-color', '#a8f4ff')),
      new THREE.Color(LOOK.color('prism-edge', '#7fb8ff')),
      new THREE.Color(LOOK.color('prism-violet', '#b69cff')),
    ];
    this.spireGeo = prismSpireGeometry(palette);
    this.spireMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, toneMapped: false });
    this.haloGeo = new THREE.TorusGeometry(LOOK.num('prism-node-ring', 1.45), 0.11, 4, 6);
    this.haloWebMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(LOOK.color('prism-violet', '#b69cff')), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    this.haloOnceMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(LOOK.color('prism-crit', '#e8ffff')), transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    this.moteGeo = new THREE.OctahedronGeometry(0.24, 0);
    this.moteMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(LOOK.color('prism-crit', '#e8ffff')), toneMapped: false });
    this.nodePools = { web: [], once: [] };
  }

  // a light node (prism-node: Crystal Web or Afterimage): a faceted cool-spectrum crystal spire inside a
  // tilted counter-rotating hexagonal halo ring (Crystal Web adds 2 orbiting crystal motes + a floor anchor ring;
  // Afterimage uses a sleeker twin-ring astrolabe that flares when consumed)
  node(at, once = false) {
    this._initNodes();
    const pool = once ? this.nodePools.once : this.nodePools.web;
    let g = pool.pop();
    if (!g) {
      g = new THREE.Group();
      const spire = new THREE.Mesh(this.spireGeo, this.spireMat);
      spire.scale.set(0.68, once ? 0.95 : 1.15, 0.68);
      const ring = new THREE.Mesh(this.haloGeo, once ? this.haloOnceMat : this.haloWebMat);
      ring.rotation.x = Math.PI * 0.38;
      g.add(spire, ring);
      const extras = { spire, ring, ring2: null, motes: [], base: null };
      if (once) {
        const ring2 = new THREE.Mesh(this.haloGeo, this.haloWebMat);
        ring2.scale.setScalar(0.76);
        ring2.rotation.set(-Math.PI * 0.32, Math.PI / 6, 0);
        g.add(ring2);
        extras.ring2 = ring2;
      } else {
        const base = new THREE.Mesh(this.haloGeo, this.haloWebMat);
        base.rotation.x = Math.PI / 2;
        base.scale.setScalar(0.95);
        base.position.y = -1.35;
        g.add(base);
        extras.base = base;
        for (let i = 0; i < 2; i++) {
          const mote = new THREE.Mesh(this.moteGeo, this.moteMat);
          g.add(mote);
          extras.motes.push(mote);
        }
      }
      g.userData.parts = extras;
      g.userData.once = once;
      batcher.track(g);
    }
    if (!g.parent) this.scene.add(g);
    const s = LOOK.num('prism-node-size', 0.0085);
    g.position.copy(at).y += LOOK.num('prism-node-height', 0.017);
    g.userData.y = g.position.y;
    g.userData.size = s;
    g.userData.age = 0;
    g.userData.kick = 0;
    g.userData.phase = Math.random() * Math.PI * 2;
    g.scale.setScalar(juice.calm ? s : s * 0.25);
    g.visible = true;
    g.traverse((o) => { if (o.isMesh) o.visible = true; });
    return g;
  }

  unnode(g) {
    g.visible = false;
    g.traverse((o) => { if (o.isMesh) o.visible = false; });
    (g.userData.once ? this.nodePools.once : this.nodePools.web).push(g);
  }

  // flare and spin-kick a node when it discharges a Light Beam
  kickNode(g, dir) {
    if (!g) return;
    g.userData.kick = 1;
    if (dir) this.ring(g.position, (g.userData.size || 0.0085) * 3.4, dir, g.userData.once ? this.colors.crit : this.colors.violet, this.life * 0.65);
  }

  // it pops in, turns its faceted spire while its halo ring counter-rotates and motes orbit (still in Reduce effects), and blinks in its last second
  spin(g, dt, left) {
    const u = g.userData, p = u.parts, s = u.size || 0.0085;
    u.age = (u.age || 0) + dt;
    u.kick = Math.max(0, (u.kick || 0) - dt * 4.5);
    // crisp elastic pop-in over 0.16 s + discharge kick swell
    const pop = juice.calm ? 1 : Math.min(1, u.age / 0.16);
    const popScale = pop < 1 ? 0.25 + 0.9 * Math.sin(pop * Math.PI * 0.65) : 1;
    const sc = s * popScale * (1 + u.kick * 0.55);
    g.scale.setScalar(sc);
    if (!juice.calm && p) {
      const boost = 1 + u.kick * 4;
      u.phase = (u.phase || 0) + dt * (u.once ? 3.2 : 2.1) * boost;
      p.spire.rotation.y = u.phase;
      p.ring.rotation.z -= dt * 2.6 * boost;
      p.ring.rotation.y += dt * 1.1 * boost;
      if (p.ring2) { p.ring2.rotation.z += dt * 3.4 * boost; p.ring2.rotation.y -= dt * 1.6 * boost; }
      if (p.base) p.base.rotation.z += dt * 1.2;
      for (let i = 0; i < p.motes.length; i++) {
        const a = u.phase * 1.45 + i * Math.PI;
        p.motes[i].position.set(Math.cos(a) * 1.55, Math.sin(a * 2) * 0.35, Math.sin(a) * 1.55);
        p.motes[i].rotation.y = a * 2;
      }
      g.position.y = u.y + Math.sin(u.phase * 0.9) * 0.0028;
    }
    const show = left > 1 || Math.floor(left * 8) % 2 === 0;
    g.visible = show;
    g.traverse((o) => { if (o.isMesh) o.visible = show; });
  }

  // one beam for the shader warm-up (main.js): its program built before play
  warm(at) { return this.add(at, at.clone().setY(at.y + 0.02), 0.002, this.colors.beam, 1e6); }
}
