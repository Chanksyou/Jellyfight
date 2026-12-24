// The Tanglecrown's Hollow: where the test jungle's Boss is fought (src/tanglecrown.js).
//
// A strangler fig grows over a tree, squeezes it, and stands where it stood; when the tree inside rots away it
// leaves a hollow column of lattice roots. This is that column, under the Elderbell: a round floor of dark loam
// with three of the Elderbell's roots across it, walls of braided roots with the dark showing through, the
// Elderbell's taproot coming down through the middle with its light in it, and far overhead the hole it came in by.
//
// It stands off the map (`center`: beyond the jungle's edge and above it, so the bugs' floor map gives it a level of
// its own, bug-nav.js), hidden until the fight. At the 5-minute mark
// roots burst out of the ground wherever the jelly is, wrap it and drag it under (`Grab`, played by run.js through
// the stage's boss block), the screen goes black, and it comes back here. While it is here the jungle is hidden
// (`enter`), so the fight costs only what is in this room.
//
// Its solids (a floor, a ring of wall, the taproot) are colliders no one sees, kept in `solids` with the jungle's.
// No lamps: it lights itself in its shaders, as the jungle does.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { SHARED, lit } from './jungle-shader.js';
import { rng, HALF } from './jungle-land.js';

const TAU = Math.PI * 2, { sin, cos, exp, hypot, PI, max, min, abs } = Math;
export const RAD = 1.45;           // m, the floor's radius inside the roots
const TALL = 2.1;                  // m, how high the walls rise before they close in over the hole
export const FLOOR_ROOTS = 3;      // the Elderbell's roots across the floor (the Tanglecrown floods them)
const ROOT_R = 0.034;              // their radius (half buried: they stand ~1.5 cm proud)

export class Hollow {
  // land: the jungle's (its lowest point); random: the jungle's dice; uniforms: the jungle's; parent: where its colliders go
  constructor(land, random, uniforms, solidsParent) {
    this.center = new THREE.Vector3(0, land.high + 1.5, HALF + RAD + 1.0);   // (off the map's +z edge, over it)
    this.y = this.center.y; this.on = false; this.t = 0;
    this.turn = random() * TAU;
    // the Elderbell's three roots across the floor: from the taproot out to the wall
    this.roots = Array.from({ length: FLOOR_ROOTS }, (_, i) => this.turn + i * TAU / FLOOR_ROOTS + (random() - 0.5) * 0.3);
    // where the walls part at the floor: bugs come out there
    this.gaps = Array.from({ length: 8 }, (_, i) => this.turn + (i + 0.5) * TAU / 8 + (random() - 0.5) * 0.2);
    this.group = new THREE.Group(); this.group.name = 'the Hollow'; this.group.visible = false;
    this.uniforms = { ...uniforms, uFloor: { value: this.y }, uC: { value: this.center }, uRootGlow: { value: lit('hollow-taproot', '#5fd9c6') }, uSapGlow: { value: lit('hollow-sap', '#ff3a12') },
      uLoam: { value: lit('hollow-loam', '#2a211b') }, uLitter: { value: lit('hollow-litter', '#4a3a2a') }, uBark: { value: lit('tanglecrown-bark', '#6b5a44') }, uBarkDark: { value: lit('tanglecrown-bark-dark', '#2b241c') },
      uFlood: { value: new THREE.Vector4(0, 0, 0, 0) }, uSick: { value: 1 } };
    this.build(rng(((random() * 1e9) | 0) + 3));
    // its colliders: a floor, the wall all the way round (as boxes), the taproot. Seen by the camera too (structural)
    this.solids = [];
    const hide = new THREE.MeshBasicMaterial({ visible: false }), C = this.center, solid = (g, x, y, z, ry = 0) => { const m = new THREE.Mesh(g, hide); m.position.set(x, y, z); m.rotation.y = ry; m.name = 'hollow solid'; m.userData.noCollide = m.userData.structural = true; solidsParent.add(m); this.solids.push(m); return m; };
    solid(new THREE.BoxGeometry(RAD * 2 + 1, 0.4, RAD * 2 + 1), C.x, C.y - 0.2, C.z);
    for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, w = TAU * (RAD + 0.12) / 28 + 0.04; solid(new THREE.BoxGeometry(w, 3, 0.2), C.x + sin(a) * (RAD + 0.12), C.y + 1.4, C.z + cos(a) * (RAD + 0.12), a); }
    solid(new THREE.CylinderGeometry(0.1, 0.13, 3, 12), C.x, C.y + 1.4, C.z);
  }

  // is (x, z) in here, and the floor's height there (the roots across it stand a little proud)
  has(x, z) { return hypot(x - this.center.x, z - this.center.z) < RAD + 0.6; }
  at(x, z) {
    const dx = x - this.center.x, dz = z - this.center.z, d = hypot(dx, dz);
    let y = this.y;
    if (d < RAD + 0.05 && d > 0.05) for (const a of this.roots) { const along = dx * sin(a) + dz * cos(a), across = abs(dx * cos(a) - dz * sin(a)); if (along > 0) y = max(y, this.y + (ROOT_R * 0.45) * max(0, 1 - (across / ROOT_R) ** 2)); }
    return y;
  }
  // a point on the floor `d` m out from the middle at bearing `a` (rad, like rotation.y)
  spot(a, d, to = new THREE.Vector3()) { return to.set(this.center.x + sin(a) * d, 0, this.center.z + cos(a) * d).setY(this.at(this.center.x + sin(a) * d, this.center.z + cos(a) * d)); }

  build(R) {
    const C = this.center, G = this.group, U = this.uniforms;
    // the floor: loam, fallen leaves, the sap in the ground showing near the roots
    const floor = new THREE.Mesh(new THREE.CircleGeometry(RAD + 0.25, 96).rotateX(-PI / 2).translate(C.x, C.y + 0.0005, C.z), new THREE.ShaderMaterial({ uniforms: U, vertexShader: FLOOR_V, fragmentShader: FLOOR_F }));
    floor.name = 'hollow floor'; floor.userData.noCollide = true; G.add(floor);
    // the walls: braided roots running up and leaning in at the top, over a dark backing
    const walls = [], tube = (pts, r0, r1, sides = 6, glow = 0) => {
      const curve = new THREE.CatmullRomCurve3(pts), n = max(8, (pts.length - 1) * 5), g = new THREE.TubeGeometry(curve, n, 1, sides), P = g.attributes.position, uv = g.attributes.uv, own = new Float32Array(P.count * 2);
      for (let i = 0; i <= n; i++) { const c = curve.getPointAt(i / n), r = r0 + (r1 - r0) * i / n; for (let j = 0; j <= sides; j++) { const k = i * (sides + 1) + j; P.setXYZ(k, c.x + (P.getX(k) - c.x) * r, c.y + (P.getY(k) - c.y) * r, c.z + (P.getZ(k) - c.z) * r); own[k * 2] = glow; own[k * 2 + 1] = curve.getLength() * i / n; } }
      g.setAttribute('aOwn', new THREE.BufferAttribute(own, 2)); g.computeVertexNormals(); return g;
    };
    const ring = (a, y, d = RAD + 0.05) => new THREE.Vector3(C.x + sin(a) * d, C.y + y, C.z + cos(a) * d);
    for (let i = 0; i < 34; i++) {
      const a0 = i / 34 * TAU + (R() - 0.5) * 0.12, lean = (R() - 0.5) * 0.9, pts = [];
      for (let k = 0; k <= 8; k++) { const u = k / 8, y = -0.05 + u * TALL, close = u > 0.7 ? (u - 0.7) / 0.3 : 0, d = RAD + 0.06 - 0.03 * sin(u * 9 + i) - close * close * (RAD - 0.75) + (k === 0 ? 0.06 : 0); pts.push(ring(a0 + lean * u + 0.05 * sin(u * 7 + i * 1.7), y, d)); }
      walls.push(tube(pts, 0.05 + R() * 0.035, 0.025, 7, R() < 0.3 ? 1 : 0));
    }
    for (let i = 0; i < 22; i++) {   // cross roots, binding them: the lattice
      const a0 = R() * TAU, y0 = 0.1 + R() * 1.5, span = 0.5 + R() * 0.7, s = R() < 0.5 ? 1 : -1, pts = [];
      for (let k = 0; k <= 6; k++) { const u = k / 6; pts.push(ring(a0 + span * u, y0 + s * u * 0.45 + 0.04 * sin(u * 5), RAD + 0.02 - 0.03 * sin(u * PI))); }
      walls.push(tube(pts, 0.022 + R() * 0.014, 0.018, 5, R() < 0.25 ? 1 : 0));
    }
    // the gaps where bugs come out: an arch of roots over each
    for (const a of this.gaps) { const pts = []; for (let k = 0; k <= 6; k++) { const u = k / 6; pts.push(ring(a - 0.12 + 0.24 * u, 0.02 + 0.13 * sin(u * PI), RAD + 0.03)); } walls.push(tube(pts, 0.03, 0.03, 6, 1)); }
    const rootMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: BARK_V, fragmentShader: BARK_F });
    const wallMesh = new THREE.Mesh(mergeGeometries(walls), rootMat); wallMesh.name = 'hollow walls'; wallMesh.userData.noCollide = true; G.add(wallMesh);
    // behind them, the dark: a backing that only glows where sap runs in it
    const back = new THREE.Mesh(new THREE.CylinderGeometry(RAD + 0.2, RAD + 0.2, TALL + 0.2, 64, 1, true).translate(C.x, C.y + TALL / 2 - 0.05, C.z), new THREE.ShaderMaterial({ uniforms: U, vertexShader: FLOOR_V, fragmentShader: BACK_F, side: THREE.BackSide }));
    back.name = 'hollow backing'; back.userData.noCollide = true; G.add(back);
    // the taproot: down from the Elderbell through the hole, flaring into the floor, the three roots leaving it
    const tap = [], tapPts = [new THREE.Vector3(C.x, C.y - 0.02, C.z), new THREE.Vector3(C.x + 0.01, C.y + 0.6, C.z - 0.01), new THREE.Vector3(C.x - 0.02, C.y + 1.4, C.z + 0.02), new THREE.Vector3(C.x, C.y + TALL + 1.2, C.z)];
    tap.push(tube(tapPts, 0.15, 0.08, 14, 2));
    for (const a of this.roots) { const pts = []; for (let k = 0; k <= 8; k++) { const u = k / 8, d = 0.08 + u * (RAD - 0.02); pts.push(new THREE.Vector3(C.x + sin(a + 0.08 * sin(u * 6)) * d, C.y + ROOT_R * 0.1 + (1 - u) * 0.04, C.z + cos(a + 0.08 * sin(u * 6)) * d)); } tap.push(tube(pts, ROOT_R * 1.5, ROOT_R * 0.9, 8, 3)); }
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.4, pts = []; for (let k = 0; k <= 4; k++) { const u = k / 4; pts.push(new THREE.Vector3(C.x + sin(a) * (0.1 + u * 0.18), C.y + 0.22 * (1 - u) ** 1.5 - 0.01, C.z + cos(a) * (0.1 + u * 0.18))); } tap.push(tube(pts, 0.04, 0.012, 6, 2)); }   // (its flare: buttress roots)
    const tapMesh = new THREE.Mesh(mergeGeometries(tap), rootMat); tapMesh.name = 'the taproot'; tapMesh.userData.noCollide = true; G.add(tapMesh);
    // motes drifting down the light from the hole
    const motes = 140, mp = new Float32Array(motes * 3); for (let i = 0; i < motes; i++) { const a = R() * TAU, d = sqrt01(R()) * (RAD - 0.2); mp.set([C.x + sin(a) * d, C.y + R() * TALL, C.z + cos(a) * d], i * 3); }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    this.motes = new THREE.Points(mg, new THREE.ShaderMaterial({ uniforms: { ...U, uSize: { value: 1 } }, vertexShader: MOTE_V, fragmentShader: MOTE_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.motes.name = 'hollow motes'; this.motes.frustumCulled = false; G.add(this.motes);
  }

  // into it for the fight, and back out (a new run): the jungle hidden meanwhile
  enter(jungleRoot) {
    if (this.on) return; this.on = true;
    this.hidden = jungleRoot.children.filter((o) => o !== this.group && !o.isLight && o.visible && !(o.material && o.material.visible === false));   // (never a light: a new light count rebuilds every shader)
    this.group.visible = true;
    for (const o of this.hidden) o.visible = false;
  }
  leave() {
    if (!this.on) return; this.on = false; this.group.visible = false;
    for (const o of this.hidden || []) o.visible = true; this.hidden = null;
    this.uniforms.uFlood.value.set(0, 0, 0, 0);
  }
  update(dt, renderer) {
    this.t += dt;
    if (renderer) { const h = renderer.getDrawingBufferSize(_size).y; this.motes.material.uniforms.uSize.value = h / 900; }
  }
  // how far sap has run out along the floor's roots (0..1 each, as a Root flood pumps), and how bright
  flood(k, bright) { this.uniforms.uFlood.value.set(k, k, k, bright); }
  dispose() { this.group.removeFromParent(); this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
const _size = new THREE.Vector2();
const sqrt01 = (v) => Math.sqrt(v);

const FLOOR_V = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vAt, vN; varying float vHaze2;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vec4 mv = viewMatrix * w; gl_Position = projectionMatrix * mv; vHaze2 = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
const COMMON_F = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uC, uRootGlow, uSapGlow, uLoam, uLitter, uBark, uBarkDark; uniform float uFloor, uSick; uniform vec4 uFlood;
float rough(vec2 p) { vec4 a = texture2D(uNoise, p * 1.7), b = texture2D(uNoise, p * 7.1); return a.g * 0.45 + b.g * 0.35 + b.b * 0.2; }
// what lights a point in here: the sky through the hole, the taproot, the jelly
vec3 hollowLight(vec3 p, vec3 n) {
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * 0.85 + uMoon * max(0.0, (dot(n, uMoonDir) + 0.2) / 1.2) * 0.55 * smoothstep(1.1, 0.0, distance(p.xz, uC.xz) - 0.2);
  vec3 r = vec3(uC.x, uFloor + 0.3, uC.z) - p; float r2 = dot(r, r);
  L += uRootGlow * 0.06 / (r2 + 0.03) * (0.3 + 0.7 * max(0.0, dot(normalize(r), n)));
  vec3 j = uJ + vec3(0.0, 0.05, 0.0) - p; float d2 = dot(j, j);
  L += uJellyColor * uJellyLight * 1.5 / (d2 + 0.006) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d2 + 1e-6), n)));
  return L * 0.62;
}`;
const FLOOR_F = /* glsl */`
${COMMON_F}
varying vec3 vAt, vN; varying float vHaze2;
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = vAt.xz - uC.xz; float d = length(q), a = atan(q.x, q.y);
  float g = rough(vAt.xz * 0.9), leaf = smoothstep(0.55, 0.75, texture2D(uNoise, vAt.xz * 2.3 + 0.3).r);
  vec3 col = mix(uLoam, uLitter, leaf * 0.8) * (0.6 + 0.7 * g);
  // veins of sap in the ground, brighter toward the walls (it is its ground)
  float vein = smoothstep(0.02, 0.0, abs(texture2D(uNoise, vAt.xz * 0.55).g - 0.5)) * smoothstep(0.9, 1.4, d) * smoothstep(0.55, 0.7, texture2D(uNoise, vAt.xz * 0.21 + 0.4).r);
  vec3 L = hollowLight(vAt, vec3(0.0, 1.0, 0.0));
  col *= L * 2.2;
  col += col * uMoon * 1.6 * smoothstep(1.0, 0.2, d) * (0.75 + 0.25 * texture2D(uNoise, vAt.xz * 0.4 + uT * 0.004).r);   // the pool of moonlight from the hole far overhead
  col += uSapGlow * vein * (0.05 + 0.03 * sin(uT * 2.0 + d * 4.0)) * uSick;
  col += uRootGlow * 0.06 * exp(-d * 5.0);
  col *= smoothstep(${(RAD + 0.25).toFixed(2)}, ${(RAD - 0.05).toFixed(2)}, d) * 0.7 + 0.3;
  gl_FragColor = vec4(mix(col, uHaze, vHaze2), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const BACK_F = /* glsl */`
${COMMON_F}
varying vec3 vAt, vN; varying float vHaze2;
void main() {
  #include <logdepthbuf_fragment>
  float h = vAt.y - uFloor, a = atan(vAt.x - uC.x, vAt.z - uC.z);
  float g = rough(vec2(a * 1.4, h * 1.1));
  vec3 col = uBarkDark * 0.25 * (0.5 + g);
  float crack = smoothstep(0.04, 0.0, abs(texture2D(uNoise, vec2(a * 0.7, h * 0.4)).g - 0.5));
  col += uSapGlow * crack * 0.015 * (0.6 + 0.4 * sin(uT * 1.3 + a * 3.0)) * uSick;
  col *= 1.0 - smoothstep(0.0, 1.8, h) * 0.6;
  gl_FragColor = vec4(mix(col, uHaze * 0.4, vHaze2 * 0.6), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const BARK_V = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aOwn; varying vec3 vAt, vN; varying vec2 vOwn, vUv0; varying float vHaze2;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vOwn = aOwn; vUv0 = uv; vec4 mv = viewMatrix * w; gl_Position = projectionMatrix * mv; vHaze2 = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
const BARK_F = /* glsl */`
${COMMON_F}
varying vec3 vAt, vN; varying vec2 vOwn, vUv0; varying float vHaze2;
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN);
  float fibre = texture2D(uNoise, vec2(vUv0.y * 0.5, vOwn.y * 1.4)).g, g = texture2D(uNoise, vec2(vUv0.y * 0.3 + 0.2, vOwn.y * 0.5)).r;
  float ridge = 0.5 + 0.5 * sin(vUv0.y * 6.2832 * 3.0 + fibre * 4.0);   // long fibres down the bark
  vec3 col = mix(uBarkDark, uBark, 0.2 + 0.45 * fibre + 0.2 * ridge) * (0.75 + 0.4 * g);
  col *= hollowLight(vAt, n) * 1.5;
  col += uMoon * col * 1.2 * max(0.0, n.y) * smoothstep(1.2, 0.3, distance(vAt.xz, uC.xz));
  float kind = vOwn.x, vein = smoothstep(0.025, 0.0, abs(texture2D(uNoise, vec2(vUv0.y * 0.35, vOwn.y * 0.7) + 0.3).g - 0.5));
  if (kind > 0.5 && kind < 1.5) col += uSapGlow * vein * 0.12 * (0.55 + 0.45 * sin(uT * 2.0 - vOwn.y * 3.0)) * uSick;     // a wall root with sap in it
  if (kind > 1.5 && kind < 2.5) col += uRootGlow * (0.03 + vein * 0.3) * (0.7 + 0.3 * sin(uT * 1.05 - vOwn.y * 2.0));     // the Elderbell's taproot, its light in its veins
  if (kind > 2.5) {                                     // its roots across the floor: its light, or a flood of sap racing out along them
    float run = vOwn.y / ${(RAD).toFixed(2)}, flooded = smoothstep(uFlood.x + 0.05, uFlood.x - 0.02, run) * uFlood.w;
    col += mix(uRootGlow * (0.02 + vein * 0.22) * (0.7 + 0.3 * sin(uT * 2.0 - vOwn.y * 4.0)), uSapGlow * (0.5 + vein * 2.0), flooded);
  }
  gl_FragColor = vec4(mix(col, uHaze, vHaze2), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const MOTE_V = /* glsl */`
uniform float uT, uFloor, uSize; uniform vec3 uC;
varying float vA;
void main() {
  vec3 p = position; float h = mod(p.y - uFloor - uT * 0.025, 2.1); p.y = uFloor + h;
  p.x += sin(uT * 0.3 + position.z * 9.0) * 0.03; p.z += cos(uT * 0.27 + position.x * 7.0) * 0.03;
  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * 7.0 / max(0.2, -mv.z);
  vA = smoothstep(0.0, 0.3, h) * smoothstep(2.1, 1.4, h) * smoothstep(${(RAD - 0.1).toFixed(2)}, 0.4, distance(p.xz, uC.xz));
}`;
const MOTE_F = /* glsl */`
uniform vec3 uMoon; varying float vA;
void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uMoon * 0.35 * vA * smoothstep(0.5, 0.0, d), 1.0); }`;

// ------------------------------------------------------------------ the grab
// Roots burst out of the ground round the jelly, wrap it and drag it under. `play(P, t, dt)` each frame of the
// Boss's arrival (run.js updateBossIntro), t from 0 to SECS; the screen fades out over its last second.
export const GRAB_SECS = 2.1;
const ROPES = 6, RN = 18, RS = 6;
export class Grab {
  constructor(scene, at) {
    this.at = at; this.scene = scene;
    const n = ROPES * (RN + 1) * (RS + 1), ix = [];
    for (let r = 0; r < ROPES; r++) for (let i = 0; i < RN; i++) for (let j = 0; j < RS; j++) { const k = r * (RN + 1) * (RS + 1) + i * (RS + 1) + j; ix.push(k, k + RS + 1, k + 1, k + 1, k + RS + 1, k + RS + 2); }
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); this.geo.setIndex(ix);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({ color: LOOK.color('tanglecrown-bark-dark', '#2b241c'), roughness: 0.95, emissive: LOOK.color('tanglecrown-sap', '#ff3a12'), emissiveIntensity: 0.06 }));
    this.mesh.name = 'grabbing roots'; this.mesh.frustumCulled = false; this.mesh.userData.noCollide = this.mesh.userData.noCameraFade = true; this.mesh.visible = false; scene.add(this.mesh);
    this.pts = Array.from({ length: RN + 1 }, () => new THREE.Vector3());
  }
  // P the jelly (player.position), base: where it stood, t s into the grab
  play(P, base, t, ground) {
    this.mesh.visible = t < GRAB_SECS;
    const grow = clamp01(t / 0.32), wrap = clamp01((t - 0.25) / 0.45), sink = clamp01((t - 0.85) / 1.0) ** 1.6, depth = sink * 0.16;
    const pos = this.geo.attributes.position, nor = this.geo.attributes.normal, _d = _v1, _s = _v2, _u = _v3;
    for (let r = 0; r < ROPES; r++) {
      const a = r / ROPES * TAU + 0.4, bx = base.x + sin(a) * 0.075, bz = base.z + cos(a) * 0.075, by = ground(bx, bz) - depth;
      for (let i = 0; i <= RN; i++) {
        const u = i / RN, reach = u * grow;
        // straight up out of the soil, then over and round the jelly's bell, spiralling in
        const upY = by + reach * 0.2, spin = a + 2.2 * wrap * u, rr = (0.075 - 0.045 * wrap * u) * (1 + 0.25 * (1 - wrap) * u);
        const wx = base.x + sin(spin) * rr, wz = base.z + cos(spin) * rr, wy = by + 0.02 + 0.075 * sin(PI * min(1, u * 1.15)) + 0.01 * u;
        this.pts[i].set(mix(bx + sin(a) * 0.02 * reach, wx, wrap * smooth01(u * 1.3)), mix(upY, wy, wrap), mix(bz + cos(a) * 0.02 * reach, wz, wrap * smooth01(u * 1.3)));
      }
      for (let i = 0; i <= RN; i++) {
        const p = this.pts[i]; _d.subVectors(this.pts[min(RN, i + 1)], this.pts[max(0, i - 1)]).normalize();
        _s.crossVectors(_d, UPV); if (_s.lengthSq() < 1e-6) _s.set(1, 0, 0); _s.normalize(); _u.crossVectors(_s, _d);
        const rad = (0.011 * (1 - 0.75 * i / RN) + 0.002) * (i / RN <= grow + 0.02 ? 1 : 0.01);
        for (let j = 0; j <= RS; j++) { const w = j / RS * TAU, k = (r * (RN + 1) + i) * (RS + 1) + j, cx = cos(w), cy = sin(w); pos.setXYZ(k, p.x + (_s.x * cx + _u.x * cy) * rad, p.y + (_s.y * cx + _u.y * cy) * rad, p.z + (_s.z * cx + _u.z * cy) * rad); nor.setXYZ(k, _s.x * cx + _u.x * cy, _s.y * cx + _u.y * cy, _s.z * cx + _u.z * cy); }
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
    return depth;   // how far the jelly is dragged down
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mesh.material.dispose(); }
}
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
const clamp01 = (v) => max(0, min(1, v)), smooth01 = (v) => { const k = clamp01(v); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
