// The Tanglecrown's Hollow: where the test jungle's Boss is fought (src/tanglecrown.js).
//
// A strangler fig grows over a tree, squeezes it, and stands where it stood; when the tree inside rots away it
// leaves a hollow column of lattice roots. This is that column, under the Elderbell: a mossy floor with three of the
// Elderbell's roots across it, a cage of braided roots, and through its gaps the drowned glow of the deep jungle, trunk
// behind trunk. The Elderbell's taproot comes down through the middle with its light in it, moonlight falls in shafts from the
// hole far overhead, and the jungle's own plants stand round the foot of the walls.
//
// It stands off the map (`center`: beyond the jungle's edge and above it, so the bugs' floor map gives it a level of
// its own, bug-nav.js), hidden until the fight. At the night's end roots burst out of the ground wherever the jelly is,
// claw over it, clamp shut and drag it under (`Grab`, played by run.js through the stage's boss block), the screen goes
// black, and it comes back here. While it is here the jungle is hidden (`enter`), so the fight costs only what is in this room.
//
// Its solids (a floor, a ring of wall, the taproot) are colliders no one sees, kept in `solids` with the jungle's. The camera
// goes through them (they are not `structural`): the wall behind it and whatever stands between it and the jelly thin away
// in the shader (`clear`). No lamps: it lights itself in its shaders, as the jungle does.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { SHARED, closeUp, lit, standsOut } from './jungle-shader.js';
import { AFTERBLOOM, PLANTS, livingMesh } from './jungle-plants.js';
import { rng, HALF } from './jungle-land.js';
import { WOOD, fused, repeats } from './jungle-wood.js';

const TAU = Math.PI * 2, { sin, cos, exp, hypot, PI, max, min, abs, sqrt } = Math;
export const RAD = 1.7;            // m, the floor's radius inside the roots
export const tapR = (y) => 0.158 + 0.11 * Math.exp(-Math.max(0, y) / 0.10);   // m, how thick the taproot is `y` m off the floor, its flare included
const TALL = 2.4;                  // m, how high the walls rise before they close in over the hole
const BEYOND = 1.5;                // m, how far past the walls the deep jungle's glow is
export const FLOOR_ROOTS = 3;      // the Elderbell's roots across the floor (sap lights in them as a shock ring passes)
export const ROOT_R = 0.034;              // their radius (half buried: they stand ~1.5 cm proud)
const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _b = new THREE.Vector3();

// one root: a tube along a curve through `pts`, r0 thick at its foot and r1 at its end, many fibres grown together (`lump`: how much they show). aOwn: what it is (0 a wall, 1 a wall with sap in it, 2 the taproot, 3 a root across the floor, 4 one of those that grab the jelly), m along it, how often its bark's fibres repeat round it, a number of its own; uv: how far round it (0..1), how thick it is (m)
function root(pts, r0, r1, sides = 7, kind = 0, lump = 0.14) {
  const curve = new THREE.CatmullRomCurve3(pts), long = curve.getLength(), n = max(6, Math.round(long / 0.085)), F = curve.computeFrenetFrames(n), at = [], nor = [], uv = [], own = [], ix = [], seed = pts[0].x * 31 + pts[0].z * 17, often = repeats((r0 + r1) / 2);
  for (let i = 0; i <= n; i++) {
    const u = i / n; curve.getPointAt(u, _p); const s = u * long;
    for (let j = 0; j <= sides; j++) {
      const w = j / sides * TAU, thick = r0 + (r1 - r0) * u, r = thick * fused(w, s, seed, lump * 6);
      _n.copy(F.normals[i]).multiplyScalar(cos(w)).addScaledVector(F.binormals[i], sin(w)); at.push(_p.x + _n.x * r, _p.y + _n.y * r, _p.z + _n.z * r); nor.push(_n.x, _n.y, _n.z); uv.push(j / sides, thick); own.push(kind, s, often, abs(seed) % 40);
      if (i < n && j < sides) { const k = i * (sides + 1) + j; ix.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1); }
    }
  }
  const g = new THREE.BufferGeometry(), f = (a, q) => new THREE.Float32BufferAttribute(a, q);
  g.setAttribute('position', f(at, 3)); g.setAttribute('normal', f(nor, 3)); g.setAttribute('uv', f(uv, 2)); g.setAttribute('aOwn', f(own, 4)); g.setIndex(ix);
  g.computeVertexNormals(); const N = g.attributes.normal;   // (and the same either side of its seam)
  for (let i = 0; i <= n; i++) { const a = i * (sides + 1), b = a + sides; _n.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, _n.x, _n.y, _n.z); N.setXYZ(b, _n.x, _n.y, _n.z); }
  return g;
}
const flat = (r, g, b, a) => { const t = new THREE.DataTexture(new Float32Array([r, g, b, a]), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };

export class Hollow {
  // land: the jungle's (its lowest point); random: the jungle's dice; uniforms: the jungle's; parent: where its colliders go
  constructor(land, random, uniforms, solidsParent) {
    this.center = new THREE.Vector3(0, land.high + 1.5, HALF + RAD + 1.0);   // (off the map's +z edge, over it)
    this.y = this.center.y; this.on = false; this.t = 0; this.dark = 0;
    this.turn = random() * TAU; this.halo = LOOK.num('hollow-bug-halo', 0.32);
    // the Elderbell's three roots across the floor: from the taproot out to the wall
    this.roots = Array.from({ length: FLOOR_ROOTS }, (_, i) => this.turn + i * TAU / FLOOR_ROOTS + (random() - 0.5) * 0.3);
    // where the walls part at the floor: bugs come out there
    this.gaps = Array.from({ length: 8 }, (_, i) => this.turn + (i + 0.5) * TAU / 8 + (random() - 0.5) * 0.2);
    this.group = new THREE.Group(); this.group.name = 'the Hollow'; this.group.visible = false;
    const c = (n, d) => ({ value: lit(n, d) });
    this.uniforms = { ...uniforms, uDetail: { value: closeUp() }, uFloor: { value: this.y }, uC: { value: this.center }, uRootGlow: c('hollow-taproot', '#5fd9c6'), uSapGlow: c('hollow-sap', '#ff3a12'), uDeep: c('hollow-deep', '#3f8f8c'),
      uLoam: c('hollow-loam', '#4a3a2c'), uMossA: c('hollow-moss-a', '#2c4030'), uMossB: c('hollow-moss-b', '#7d9058'), uBark: c('hollow-bark', '#8a7660'), uBarkDark: c('hollow-bark-dark', '#2b241c'), uCrust: c('jungle-rim-lichen', '#7c897c'),
      uHaze: c('hollow-haze', '#17343a'), uHazeK: { value: LOOK.num('hollow-haze-thick', 0.22) }, uFlood: { value: new THREE.Vector4(0, 0, 0, 0) }, uWall: { value: 1 }, uShut: { value: 0 }, uLit: { value: 1 },
      uR01: { value: new THREE.Vector4(sin(this.roots[0]), cos(this.roots[0]), sin(this.roots[1]), cos(this.roots[1])) }, uR2: { value: new THREE.Vector2(sin(this.roots[2]), cos(this.roots[2])) } };
    // The same leaf shader underground, with no moonlight from either direction.
    this.uniforms.uForestLight = this.uniforms.uForestShade = this.uniforms.uHaze;
    this.shut = 0; this.calm = this.uniforms.uRootGlow.value.clone(); this.sore = this.uniforms.uSapGlow.value.clone().multiplyScalar(LOOK.num('hollow-strangled', 0.8));   // how far (m) its walls have closed in (`close`), and the taproot's light: its own, and strangled
    this.build(rng(((random() * 1e9) | 0) + 3));
    // its colliders: a floor, the wall all the way round (as boxes), the taproot
    this.solids = [];
    const hide = new THREE.MeshBasicMaterial({ visible: false }), C = this.center, solid = (g, x, y, z, ry = 0) => { const m = new THREE.Mesh(g, hide); m.position.set(x, y, z); m.rotation.y = ry; m.name = 'hollow solid'; m.userData.noCollide = m.userData.noCameraFade = true; solidsParent.add(m); this.solids.push(m); return m; };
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
    const C = this.center, G = this.group, U = this.uniforms, V = (x, y, z) => new THREE.Vector3(x, y, z), ring = (a, y, d = RAD + 0.05) => V(C.x + sin(a) * d, C.y + y, C.z + cos(a) * d);
    const put = (g, name, m, order = 0) => { const M = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, ...m })); M.name = name; M.userData.noCollide = M.userData.noCameraFade = true; M.frustumCulled = false; M.renderOrder = order; G.add(M); return M; };
    // the floor, running out under the walls into the haze
    put(new THREE.RingGeometry(0.02, RAD + BEYOND, 96, 10).rotateX(-PI / 2).translate(C.x, C.y + 0.0005, C.z), 'hollow floor', { vertexShader: PLAIN_V, fragmentShader: FLOOR_F });
    // the cage: old trunks of the fig, thinner roots winding about them, and what binds them across
    const walls = [], old = [];
    for (let i = 0; i < 15; i++) {   // (the old ones, standing a little back)
      const a0 = (i + (R() - 0.5) * 0.5) / 15 * TAU, lean = (R() - 0.5) * 0.35, r = 0.075 + R() * 0.06, pts = [];
      for (let k = 0; k <= 8; k++) { const u = k / 8, close = max(0, (u - 0.65) / 0.35); pts.push(ring(a0 + lean * u + 0.04 * sin(u * 6 + i * 1.7), -0.06 + u * TALL, RAD + 0.20 + 0.05 * sin(u * 7 + i) - close * close * 0.75 + (k ? 0 : 0.03))); }
      walls.push(root(pts, r * 1.25, r * 0.5, 10, R() < 0.35 ? 1 : 0, 0.2)); old.push((y, u = (y + 0.06) / TALL) => a0 + lean * u + 0.04 * sin(u * 6 + i * 1.7));   // (where it stands at y m)
      for (let q = 0; q < 2; q++) {   // one or two wound about it
        const turn = (q ? 1 : -1) * (3 + R() * 2), ph = R() * TAU, wind = pts.map((p, k) => { const u = k / 8, w = ph + turn * u, a = Math.atan2(p.x - C.x, p.z - C.z), o = r * 1.25; return V(p.x + (cos(a) * cos(w) + sin(a) * sin(w)) * o, p.y, p.z + (-sin(a) * cos(w) + cos(a) * sin(w)) * o); });
        walls.push(root(wind, 0.026 + R() * 0.018, 0.012, 6, R() < 0.3 ? 1 : 0));
      }
      for (let q = 0; q < 3; q++) { const w = a0 + (q - 1) * 0.10 + (R() - 0.5) * 0.05, far = 0.16 + R() * 0.16; walls.push(root([ring(a0, 0.26, RAD + 0.17), ring((a0 + w) / 2, 0.08, RAD + 0.08), ring(w, 0.012, RAD + 0.06 - far * 0.5), ring(w + (R() - 0.5) * 0.1, -0.02, RAD + 0.04 - far)], r * 0.5, 0.010, 6, 0)); }   // its feet, over the floor
    }
    for (let i = 0; i < 24; i++) {   // thinner, in front of the gaps
      const a0 = R() * TAU, lean = (R() - 0.5) * 1.0, pts = [];
      for (let k = 0; k <= 8; k++) { const u = k / 8, close = max(0, (u - 0.7) / 0.3); pts.push(ring(a0 + lean * u + 0.05 * sin(u * 7 + i * 1.7), -0.05 + u * TALL, RAD + 0.08 - 0.03 * sin(u * 9 + i) - close * close * 0.6)); }
      walls.push(root(pts, 0.024 + R() * 0.02, 0.010, 6, R() < 0.25 ? 1 : 0));
    }
    for (let i = 0; i < 20; i++) {
      const a0 = R() * TAU, y0 = 0.25 + R() * 1.6, span = 0.4 + R() * 0.6, s = R() < 0.5 ? 1 : -1, pts = [];
      const from = Math.floor(a0 / TAU * 15), to = from + max(1, Math.round(span / TAU * 15)), at = (k, y) => old[k % 15](y) + (k > 14 ? TAU : 0), A = at(from, y0), Z = at(to, y0 + s * 0.4) - A;   // (from one of the old ones to another, its ends grown into them)
      for (let k = 0; k <= 6; k++) { const u = k / 6; const y = y0 + s * u * 0.4 - 0.10 * sin(u * PI), close = max(0, ((y + 0.06) / TALL - 0.65) / 0.35); pts.push(ring(A + Z * u + 0.03 * sin(u * 9 + i), y, RAD + 0.22 - 0.18 * sin(u * PI) - close * close * 0.75)); }
      walls.push(root(pts, 0.018 + R() * 0.012, 0.010, 5, R() < 0.2 ? 1 : 0));
    }
    for (let i = 0; i < 46; i++) {   // hanging from the dark, feeling for the ground
      const a = R() * TAU, d = 0.35 + sqrt(R()) * (RAD - 0.4), y0 = TALL + 0.1, y1 = 1.05 + R() * 0.75, pts = [];
      for (let k = 0; k <= 4; k++) { const u = k / 4; pts.push(V(C.x + sin(a) * d + 0.03 * sin(u * 5 + i), C.y + y0 + (y1 - y0) * u, C.z + cos(a) * d + 0.03 * cos(u * 4 + i * 2))); }
      walls.push(root(pts, 0.007 + R() * 0.006, 0.0015, 4, 0));
    }
    // the gaps where bugs come out: an arch of roots over each, sap in it
    for (const a of this.gaps) { const pts = []; for (let k = 0; k <= 6; k++) { const u = k / 6; pts.push(ring(a - 0.10 + 0.20 * u, 0.02 + 0.13 * sin(u * PI), RAD + 0.02)); } walls.push(root(pts, 0.024, 0.024, 7, 1)); }
    const bark = { vertexShader: BARK_V, fragmentShader: BARK_F };
    put(mergeGeometries(walls), 'hollow walls', bark);
    // the taproot: down from the Elderbell through the hole, strands of it wound together, flaring into the floor, the three roots leaving it
    const tap = [root([V(C.x, C.y - 0.04, C.z), V(C.x + 0.01, C.y + 0.6, C.z - 0.01), V(C.x - 0.02, C.y + 1.4, C.z + 0.02), V(C.x, C.y + TALL + 1.2, C.z)], 0.125, 0.07, 14, 2, 0.1)];
    for (let q = 0; q < 5; q++) { const pts = []; for (let k = 0; k <= 14; k++) { const u = k / 14, w = q / 5 * TAU + u * 5.2, d = 0.118 - 0.04 * u; pts.push(V(C.x + cos(w) * d, C.y - 0.03 + u * (TALL + 0.8), C.z + sin(w) * d)); } tap.push(root(pts, 0.040, 0.022, 8, 2)); }
    for (const a of this.roots) { const pts = []; for (let k = 0; k <= 10; k++) { const u = k / 10, d = 0.08 + u * (RAD + 0.1); pts.push(V(C.x + sin(a + 0.02 * sin(u * 6)) * d, C.y + ROOT_R * 0.1 + (1 - u) ** 6 * 0.10, C.z + cos(a + 0.02 * sin(u * 6)) * d)); } tap.push(root(pts, ROOT_R * 1.55, ROOT_R * 1.0, 10, 3, 0.1)); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.4, far = 0.2 + R() * 0.16, pts = []; for (let k = 0; k <= 5; k++) { const u = k / 5, b = a + 0.5 * (R() - 0.5) * u; pts.push(V(C.x + sin(b) * (0.09 + u * far), C.y + 0.26 * (1 - u) ** 2.2 - 0.012, C.z + cos(b) * (0.09 + u * far))); } tap.push(root(pts, 0.040, 0.007, 8, 2)); }   // (its flare)
    put(mergeGeometries(tap), 'the taproot', bark);
    // beyond the cage: the drowned glow of the deep jungle, trunk behind trunk
    put(new THREE.CylinderGeometry(RAD + BEYOND, RAD + BEYOND, 5, 72, 1, true).translate(C.x, C.y + 1.5, C.z), 'hollow backing', { vertexShader: PLAIN_V, fragmentShader: BACK_F, side: THREE.BackSide });
    // moonlight from the hole far overhead, in shafts: upright sheets that turn to the camera (aBeam: x, z, half width, a number of its own)
    const beams = 7, q = new THREE.PlaneGeometry(2, 1, 1, 1).translate(0, 0.5, 0), B = new THREE.InstancedBufferGeometry(); B.index = q.index; B.setAttribute('position', q.attributes.position); B.instanceCount = beams;
    B.setAttribute('aBeam', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: beams }, (_, i) => { const a = R() * TAU, d = i ? 0.25 + sqrt(R()) * 0.95 : 0.05; return [C.x + sin(a) * d, C.z + cos(a) * d, i ? 0.10 + R() * 0.16 : 0.42, R()]; }).flat()), 4));
    put(B, 'hollow light', { vertexShader: BEAM_V, fragmentShader: BEAM_F, ...LIGHT, side: THREE.DoubleSide }, 4);
    // motes drifting down it
    const motes = 190, mp = new Float32Array(motes * 3); for (let i = 0; i < motes; i++) { const a = R() * TAU, d = sqrt(R()) * (RAD + 0.4); mp.set([C.x + sin(a) * d, C.y + R() * TALL, C.z + cos(a) * d], i * 3); }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    this.motes = new THREE.Points(mg, new THREE.ShaderMaterial({ uniforms: { ...U, uSize: { value: 1 } }, vertexShader: MOTE_V, fragmentShader: MOTE_F, ...LIGHT }));
    this.motes.name = 'hollow motes'; this.motes.frustumCulled = false; G.add(this.motes);
    this.grow(R);
    this.clouds = new Dust(U); G.add(this.clouds.mesh);
  }
  // soil thrown up in soft clouds: n of them from `at`, `size` m across, flung out at `speed` m/s
  dust(at, size, n = 1, speed = 0.3) { this.clouds.throw(at, size, n, speed); }
  // the jungle's own plants (jungle-plants.js) round the foot of the walls and beyond them, a little moss and grass on the floor: always lit a little (`uWeave`), on level ground
  grow(R) {
    const C = this.center, shared = { ...this.uniforms, uWeave: { value: flat(0.30, 0.10, 0, 0) }, uGlowMap: { value: flat(0.02, 0.055, 0.05, 0) }, uCast: { value: flat(0.5, 0.5, 0.5, 1) }, uLand: { value: flat(this.y, 0, 0, 0) } };
    const near = (a) => this.gaps.some((g) => abs(Math.atan2(sin(a - g), cos(a - g))) < 0.10) || this.roots.some((g) => abs(Math.atan2(sin(a - g), cos(a - g))) < 0.05);
    const some = (kind, n, d0, d1, k = 1) => {
      const K = PLANTS[kind], M = livingMesh(K, shared, n, R), A = M.data.array; M.mesh.material.uniforms.uFar.value.set(7, 8);   // (all of them, however far)
      for (let i = 0; i < n; i++) {
        let a = R() * TAU; if (d0 < RAD) for (let q = 0; q < 6 && near(a); q++) a = R() * TAU;
        const d = d0 + (d1 - d0) * sqrt(R()), size = K.size[0] + (K.size[1] - K.size[0]) * R();
        A.set([C.x + sin(a) * d, C.y, C.z + cos(a) * d, size * k, R() * TAU, (R() - 0.5) * 0.2, (R() - 0.5) * 0.2, R()], i * 8);
      }
      M.data.needsUpdate = true; M.mesh.geometry.instanceCount = n; M.mesh.name = 'hollow ' + kind; this.group.add(M.mesh);
    };
    some('moongrass', 900, 0.30, RAD + 0.1, 0.62); some('mosscushion', 90, 0.35, RAD, 0.7);
    some('veilfern', 60, RAD - 0.12, RAD + 0.5); some('umbraleaf', 34, RAD - 0.08, RAD + 0.4); some('puffcap', 30, RAD - 0.15, RAD + 0.25, 0.8);
    // (and what opens along the Tanglecrown's back once it is healed: tanglecrown-arrival.js)
    this.flowers = livingMesh(AFTERBLOOM, shared, 40, R); this.flowers.mesh.name = 'healed flowers'; this.flowers.mesh.material.uniforms.uFar.value.set(7, 8); this.flowers.mesh.visible = false; this.group.add(this.flowers.mesh);
    some('skyfrond', 26, RAD + 0.25, RAD + 1.0); some('sailleaf', 18, RAD + 0.25, RAD + 0.9);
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
    this.uniforms.uFlood.value.set(0, 0, 0, 0); this.close(0, 0); this.dark = 0; this.shade(); this.flowers.mesh.visible = false;
  }
  // how dark it is in here (`dark`, 0..1): the whole picture's exposure, so nothing in it needs a light of its own or a new shader
  shade() { const R = this.renderer; if (!R) return; this.bright ??= R.toneMappingExposure; R.toneMappingExposure = this.bright * (1 - (1 - LOOK.num('hollow-dark', 0.06)) * this.dark); }
  update(dt, renderer) {
    this.t += dt; this.clouds.update(); this.renderer = renderer || this.renderer; this.shade();
    if (renderer) { const h = renderer.getDrawingBufferSize(_size).y; this.motes.material.uniforms.uSize.value = h / 900; }
  }
  // the radius of the floor there is left, its walls where they now stand
  get edge() { return RAD - this.shut; }
  // the cage drawn in `shut` m, its sap hot and the taproot's light turned to it by `red` (0..1): the Tanglecrown strangling it (tanglecrown-strangle.js)
  close(shut, red) { this.shut = this.uniforms.uShut.value = shut; this.uniforms.uRootGlow.value.copy(this.calm).lerp(this.sore, red); this.uniforms.uWall.value = 1 + LOOK.num('hollow-strangled-walls', 2.2) * red; }
  // how far sap has run out along the floor's roots (0..1 each, lit by a slam's shock ring as it passes), and how bright
  flood(k, bright) { this.uniforms.uFlood.value.set(k, k, k, bright); }
  dispose() { this.group.removeFromParent(); this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
const _size = new THREE.Vector2();
const LIGHT = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true };   // light only: added to the picture, whose own alpha it leaves be

// Soft clouds of soil, turned to the camera: thrown once (`throw`), then flown, spread and faded by the shader from the time they were thrown
const CLOUDS = 96;
export class Dust {
  constructor(uniforms) {
    const q = new THREE.PlaneGeometry(2, 2), g = this.geo = new THREE.InstancedBufferGeometry(), own = () => new THREE.InstancedBufferAttribute(new Float32Array(CLOUDS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.instanceCount = CLOUDS;
    g.setAttribute('aFrom', this.from = own()); g.setAttribute('aWay', this.way = own()); this.from.array.fill(-99); this.i = 0; this.uT = uniforms.uT;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uDust: { value: lit('tanglecrown-dust', '#a08a6c') }, uSoft: { value: 0 }, ...uniforms }, vertexShader: DUST_V, fragmentShader: DUST_F, transparent: true, depthWrite: false }));
    this.mesh.name = 'thrown soil'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false; this.mesh.userData.noCollide = this.mesh.userData.noCameraFade = true;
  }
  throw(at, size, n, speed) {
    for (let k = 0; k < n; k++) {
      const i = this.i = (this.i + 1) % CLOUDS, a = this.i * 2.39996, s = speed * (0.45 + 0.55 * ((this.i * 0.618) % 1));
      this.from.setXYZW(i, at.x, at.y, at.z, this.uT.value); this.way.setXYZW(i, sin(a) * s, 0.35 * speed + 0.25 * s * ((this.i * 0.37) % 1), cos(a) * s, size * (0.7 + 0.6 * ((this.i * 0.73) % 1)));
    }
    this.from.needsUpdate = this.way.needsUpdate = true; this.till = this.uT.value + 2; this.mesh.visible = true;
  }
  update() { if (this.mesh.visible && this.uT.value > this.till) this.mesh.visible = false; }   // (all of it settled: nothing to draw)
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mesh.material.dispose(); }
}
const DUST_V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aFrom, aWay; uniform float uT; varying vec2 vQ; varying float vAge, vSeed; varying vec3 vAt;
void main() {
  float age = (uT - aFrom.w) / (0.8 + 3.0 * aWay.w), t = uT - aFrom.w, slow = (1.0 - exp(-3.2 * t)) / 3.2;
  vec3 at = aFrom.xyz + aWay.xyz * slow; at.y += aWay.w * 0.35;
  float size = aWay.w * (0.45 + 1.3 * sqrt(clamp(age, 0.0, 1.0))) * step(0.0, age) * step(age, 1.0), turn = fract(aFrom.x * 71.3 + aWay.x * 31.7) * 6.28 + t * 0.4; vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy;
  vec4 mv = viewMatrix * vec4(at, 1.0); mv.xy += q * size; vAt = at; vAt.y += position.y * size;
  vQ = position.xy; vAge = age; vSeed = fract(aWay.x * 91.0 + aWay.z * 17.0); gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;
const DUST_F = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uNoise; uniform vec3 uDust, uSky, uUnder, uMoon, uJ, uJellyColor; uniform float uJellyLight, uSoft; varying vec2 vQ; varying float vAge, vSeed; varying vec3 vAt;
void main() {
  #include <logdepthbuf_fragment>
  float d = length(vQ), n = texture2D(uNoise, vQ * 0.16 + vSeed * 7.0 + vAge * 0.03, uSoft).g * 0.6 + texture2D(uNoise, vQ * 0.45 + vSeed * 3.0, uSoft).b * 0.4;   // (uSoft: soil is grainy, mist isn't)
  float a = smoothstep(0.0, 0.35, n - 0.18 - 0.45 * d - 0.22 * vAge) * smoothstep(1.0, 0.45, d) * (1.0 - vAge) * smoothstep(0.0, 0.06, vAge) * 0.85;
  if (a < 0.004) discard;
  vec3 j = uJ - vAt; vec3 L = mix(uUnder, uSky, 0.55 + 0.35 * vQ.y) * 0.9 + uMoon * 0.3 * max(0.0, vQ.y + 0.4) + uJellyColor * uJellyLight * 1.2 / (dot(j, j) + 0.02);
  gl_FragColor = vec4(uDust * L * (0.6 + 0.8 * n), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const PLAIN_V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vAt;
void main() { vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`;
const COMMON_F = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uC, uRootGlow, uSapGlow, uDeep, uLoam, uMossA, uMossB, uBark, uBarkDark; uniform float uFloor, uWall, uShut; uniform vec4 uFlood, uR01; uniform vec2 uR2;   // which way its three floor roots run
${WOOD}
vec4 detail(float layer, vec2 p) { vec4 t = texture(uDetail, vec3(p, layer)); t.xy = t.xy * 2.0 - 1.0; return t; }
// the pool of moonlight under the hole, broken by leaves far overhead
float pool(vec3 p) { float d = distance(p.xz, uC.xz); return smoothstep(${(RAD + 0.35).toFixed(2)}, 0.15, d) * (0.35 + 0.9 * smoothstep(0.38, 0.62, texture2D(uNoise, p.xz * 0.32 + vec2(sin(uT * 0.21), cos(uT * 0.17)) * 0.012).r)); }
// what lights a point in here: the sky through the hole, the glow beyond the walls, the taproot, the jelly
vec3 hollowLight(vec3 p, vec3 n) {
  vec2 out_ = p.xz - uC.xz; float d = length(out_); out_ /= d + 1e-3;
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * 0.95 + uMoon * pool(p) * max(0.0, (dot(n, uMoonDir) + 0.15) / 1.15) * 2.0;
  L += uDeep * (0.25 + 0.75 * max(0.0, dot(n.xz, out_))) * smoothstep(0.7, ${(RAD + 0.2).toFixed(2)}, d) * 0.8;
  vec3 r = vec3(uC.x, clamp(p.y, uFloor + 0.1, uFloor + 1.2), uC.z) - p; float r2 = dot(r, r);
  L += uRootGlow * 0.16 / (r2 + 0.06) * (0.25 + 0.75 * max(0.0, dot(normalize(r), n)));
  vec3 j = uJ + vec3(0.0, 0.05, 0.0) - p; float d2 = dot(j, j);
  L += uJellyColor * uJellyLight * 1.5 / (d2 + 0.006) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d2 + 1e-6), n)));
  return L;
}
// what the camera needs out of its way: 0 where it is between the camera and the jelly, close to the lens, or on the near side of the cage
void clear(vec3 p) {
  vec3 j = uJ + vec3(0.0, 0.05, 0.0), e = cameraPosition - j; float l = length(e), k = clamp(dot(p - j, e) / (l * l), 0.0, 1.0);
  float show = mix(1.0, smoothstep(0.12 + 0.60 * k, 0.28 + 1.0 * k, distance(p, j + e * k)), smoothstep(0.02, 0.12, k)) * smoothstep(0.55, 1.0, distance(p, cameraPosition));
  show = smoothstep(0.50, 0.85, show);   // (gone rather than a scatter of dots)
  if (show < 0.99) { vec2 q = mod(floor(gl_FragCoord.xy), 4.0); float h = fract(dot(q, vec2(0.25, 0.5625)) + 0.5 * mod(q.x + q.y, 2.0)); if (h >= show) discard; }
}`;
const END = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const FLOOR_F = /* glsl */`
${COMMON_F}
varying vec3 vAt;
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = vAt.xz - uC.xz; float d = length(q); vec3 eye = cameraPosition - vAt; float far = length(eye); vec3 v = eye / far;
  vec2 at = mat2(0.8, 0.6, -0.6, 0.8) * vAt.xz; at += (texture2D(uNoise, at * 0.31).rb - 0.5) * 0.4 + (texture2D(uNoise, at * 1.1).gr - 0.5) * 0.06;   // (pushed about, so no straight edge of the noise shows)
  vec4 broad = texture2D(uNoise, at * 0.37), mid = texture2D(uNoise, at * 1.3 + 0.3), small = texture2D(uNoise, vAt.xz * 5.1);
  vec2 push = (broad.ga - 0.5) * 0.05;
  vec4 m = detail(0.0, (vAt.xz + push) * 7.5), s = detail(1.0, (vAt.xz + push) * 7.5);
  // moss in drifts, thick toward the walls; where the snake has worn it away, dark soil
  float worn = smoothstep(0.36, 0.64, broad.r * 0.55 + mid.g * 0.45 + 0.16 * smoothstep(${(RAD - 0.2).toFixed(2)}, 0.5, d) - 0.05), bare = smoothstep(0.25, 0.75, worn + 0.6 * (s.a - m.a));
  vec3 moss = mix(uMossA, uMossB, 0.25 + 0.55 * mid.b * small.g * 1.6) * mix(vec3(1.0), vec3(1.35, 1.1, 0.75), smoothstep(0.5, 0.7, broad.a)) * (0.25 + 1.5 * m.b), soil = uLoam * (0.55 + 0.5 * mid.r) * (0.25 + 1.5 * s.b);
  // fallen leaves lying about
  vec3 col = mix(moss, soil, bare), n = normalize(vec3(0.0, 1.0, 0.0) + vec3(mix(m.x, s.x, bare), 0.0, mix(m.y, s.y, bare)) * 1.3);
  vec3 L = hollowLight(vAt, n);
  float under = smoothstep(${(RAD + 0.25).toFixed(2)}, ${(RAD - 0.25).toFixed(2)}, d + uShut) * 0.65 + 0.35; under *= 1.0 - 0.6 * smoothstep(0.30, 0.12, d);
  for (int i = 0; i < 3; i++) { vec2 w = i == 0 ? uR01.xy : i == 1 ? uR01.zw : uR2; float along = dot(q, w), across = abs(q.x * w.y - q.y * w.x + 0.08 * along * sin(along * 3.5)); if (along > 0.0) under *= 1.0 - 0.55 * smoothstep(0.10, 0.03, across); }
  col *= L * under;
  float wet = bare * smoothstep(0.45, 0.7, broad.b) * (0.4 + 0.6 * s.b);   // damp soil glints
  col += (uMoon * pool(vAt) * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 22.0) * 0.5 + uRootGlow * 0.10 / (d * d + 0.1) * pow(max(0.0, dot(n, normalize(v + normalize(vec3(uC.x, uFloor + 0.4, uC.z) - vAt)))), 16.0)) * (0.08 + wet);
  col *= 1.0 - 0.8 * smoothstep(0.02, 0.30, d + uShut - ${RAD.toFixed(2)}) * smoothstep(0.0, 0.2, uShut);   // (dark behind the cage as it closes in)
  // its sap in the ground, out by the walls: this is its ground
  float vein = smoothstep(0.022, 0.0, abs(texture2D(uNoise, vAt.xz * 0.55 + 0.1 * mid.rg).g - 0.5)) * smoothstep(0.75, ${(RAD).toFixed(2)}, d) * smoothstep(0.50, 0.62, texture2D(uNoise, vAt.xz * 0.21 + 0.4).r);
  col += uSapGlow * vein * bare * (0.25 + 0.15 * sin(uT * 2.0 + d * 4.0)) * uWall;
  float gone = hazeAt(far); gone = max(gone, smoothstep(${(RAD + 0.2).toFixed(2)}, ${(RAD + BEYOND).toFixed(2)}, d));
  gl_FragColor = vec4(mix(col, mix(uHaze, uDeep * 0.30, smoothstep(${(RAD + 0.2).toFixed(2)}, ${(RAD + BEYOND).toFixed(2)}, d)), gone), 1.0);
${END}`;
const BACK_F = /* glsl */`
${COMMON_F}
varying vec3 vAt;
// trunks standing in the glow, seen from the middle: each layer a little further off, slower, paler
float trunks(float a, float h, float many, float seed) { float x = a * many + 0.10 * sin(h * 1.1 + seed) + seed, i = floor(x), own = fract(sin(i * 91.7 + seed * 7.1) * 437.5), wide = 0.10 + 0.22 * own; return smoothstep(wide + 0.05, wide, abs(fract(x) - 0.5 + 0.3 * (own - 0.5)) + 0.05 * (texture2D(uNoise, vec2(x * 0.3, h * 0.7)).g - 0.5) - 0.10 * smoothstep(0.5, 0.0, h)) * step(0.35, own + 0.25); }
void main() {
  #include <logdepthbuf_fragment>
  vec3 way = normalize(vAt - cameraPosition); float h = vAt.y - uFloor, a = atan(vAt.x - uC.x, vAt.z - uC.z), turn = atan(way.x, way.z);
  float drift = texture2D(uNoise, vec2(a * 0.4 + uT * 0.004, h * 0.25)).r, lightK = exp(-abs(h - 0.55) * 0.75) * (0.55 + 0.9 * smoothstep(0.35, 0.7, drift));
  vec3 glow = uDeep * lightK * 0.85, col = glow;
  col = mix(col, glow * 0.62, trunks(a - 0.12 * turn, h, 9.0, 2.0) * 0.9);
  col = mix(col, glow * 0.34, trunks(a - 0.06 * turn, h, 6.1, 5.0));
  col = mix(col, glow * 0.12, trunks(a, h, 3.8, 9.0));
  col += uDeep * 0.22 * exp(-max(0.0, h) * 5.0);                       // mist on the ground
  col *= smoothstep(3.4, 0.9, h);
  gl_FragColor = vec4(col, 1.0);
${END}`;
const BARK_V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aOwn; uniform vec3 uC; uniform float uFloor, uShut; varying vec3 vAt, vN; varying vec4 vOwn; varying vec2 vSkin;
void main() {
  vAt = position;
  if (aOwn.x < 1.5) { vec2 o = position.xz - uC.xz; float d = length(o); vAt.xz -= o / (d + 1e-4) * uShut * smoothstep(0.8, 1.35, d) * (1.0 - 0.55 * smoothstep(0.7, 2.3, position.y - uFloor)); }   // (the cage drawn in, its foot the most)
  vN = normal; vOwn = aOwn; vSkin = uv; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
  #include <logdepthbuf_vertex>
}`;
const BARK_F = /* glsl */`
${COMMON_F}
uniform vec3 uCrust; uniform float uLit; varying vec3 vAt, vN; varying vec4 vOwn; varying vec2 vSkin;
void main() {
  #include <logdepthbuf_fragment>
  float kind = vOwn.x; if (kind < 2.5) clear(vAt);
  vec3 eye = cameraPosition - vAt; float far = length(eye); vec3 v = eye / far;
  Wood W = woodAt(vAt, normalize(vN), vec4(vOwn.y, vSkin.x, vOwn.z, vOwn.w), vSkin.y, kind > 1.5 ? 0.3 : 1.0, far, uBarkDark, uBark, uMossA, uMossB, uCrust);
  vec3 n = W.n, col = W.col * (0.7 + 0.7 * W.high);
  float h = vAt.y - uFloor, low = kind > 2.5 ? 0.75 : mix(0.35, 1.0, smoothstep(-0.02, 0.16, h)) * smoothstep(3.0, 1.0, h);
  col *= hollowLight(vAt, n) * low * uLit;
  // the glow behind it runs round its edge
  float rim = pow(1.0 - max(0.0, dot(normalize(vN), v)), 3.0); vec2 out_ = normalize(vAt.xz - uC.xz + 1e-4); col += uDeep * rim * 0.50 * max(0.0, dot(-v.xz, out_)) * low * (kind < 1.5 ? 1.0 : 0.3);
  float vein = smoothstep(0.045, 0.0, abs(texture2D(uNoise, vec2(vSkin.x + 0.06 * (W.high - 0.5), vOwn.y * 0.26 + vOwn.w)).r - 0.5)), crack = W.split;
  if (kind > 0.5 && kind < 1.5) col += uSapGlow * vein * (0.25 + 0.75 * crack) * 0.55 * (0.55 + 0.45 * sin(uT * 2.0 - vOwn.y * 3.0)) * uWall;     // a wall root with its sap in it
  if (kind > 1.5 && kind < 2.5) { float up = 0.55 + 0.45 * sin(uT * 1.05 - vOwn.y * 3.0); col += uRootGlow * ((vein * 0.85 + crack * 0.16) * up + 0.02 + rim * 0.12); }     // the Elderbell's taproot, its light rising in its veins
  if (kind > 3.5) col += uSapGlow * vein * (0.35 + 0.65 * crack) * 0.8 * uLit * uLit;   // one that grabs the jelly
  if (kind > 2.5 && kind < 3.5) {                       // its roots across the floor: its light, or a flood of sap racing out along them
    float run = vOwn.y / ${(RAD).toFixed(2)}, flooded = smoothstep(uFlood.x + 0.05, uFlood.x - 0.02, run) * uFlood.w;
    col += mix(uRootGlow * (vein * 0.45 + crack * 0.10) * (0.7 + 0.3 * sin(uT * 2.0 - vOwn.y * 4.0)), uSapGlow * (0.6 + vein * 2.2 + crack), flooded);
  }
  gl_FragColor = vec4(mix(col, uHaze, hazeAt(far)), 1.0);
${END}`;
const BEAM_V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aBeam; uniform vec3 uC, uMoonDir; uniform float uFloor; varying vec2 vQ; varying float vSeed, vNear;
void main() {
  vec3 at = vec3(aBeam.x, uFloor, aBeam.y), up = normalize(vec3(uMoonDir.x * 0.35, 1.0, uMoonDir.z * 0.35)), side = normalize(cross(cameraPosition - at, up));
  at += up * position.y * 2.6 + side * position.x * aBeam.z * (1.0 - 0.45 * position.y);
  vQ = position.xy; vSeed = aBeam.w; vNear = smoothstep(0.35, 1.1, distance(at, cameraPosition));
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  #include <logdepthbuf_vertex>
}`;
const BEAM_F = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uMoon, uDeep; uniform float uT; uniform sampler2D uNoise; varying vec2 vQ; varying float vSeed, vNear;
void main() {
  #include <logdepthbuf_fragment>
  float x = 1.0 - vQ.x * vQ.x, streak = texture2D(uNoise, vec2(vQ.x * 0.22 + vSeed * 5.0 + uT * 0.003, vSeed)).r;
  float k = x * x * smoothstep(0.30, 0.68, streak) * smoothstep(0.0, 0.18, vQ.y) * (0.35 + 0.65 * vQ.y) * (0.75 + 0.25 * sin(uT * 0.37 + vSeed * 20.0)) * vNear;
  gl_FragColor = vec4(mix(uMoon, uDeep, 0.45) * k * 0.30, 0.0);
${END}`;
const MOTE_V = /* glsl */`
uniform float uT, uFloor, uSize; uniform vec3 uC;
varying float vA, vWarm;
void main() {
  vec3 p = position; float h = mod(p.y - uFloor - uT * 0.025, 2.4); p.y = uFloor + h;
  p.x += sin(uT * 0.3 + position.z * 9.0) * 0.05; p.z += cos(uT * 0.27 + position.x * 7.0) * 0.05;
  vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; vWarm = step(0.86, fract(position.x * 71.3));
  gl_PointSize = uSize * (7.0 + 5.0 * vWarm) / max(0.2, -mv.z);
  vA = smoothstep(0.0, 0.3, h) * smoothstep(2.4, 1.6, h) * smoothstep(${(RAD + 0.4).toFixed(2)}, 0.6, distance(p.xz, uC.xz)) * (0.5 + 0.5 * sin(uT * (0.8 + fract(position.z * 13.0)) + position.x * 40.0));
}`;
const MOTE_F = /* glsl */`
uniform vec3 uMoon, uRootGlow; varying float vA, vWarm;
void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(mix(uMoon * 0.4, uRootGlow * 1.2, vWarm) * vA * smoothstep(0.5, 0.0, d), 0.0); }`;

// ------------------------------------------------------------------ the grab
// The fig's roots burst out of the ground in a ring round the jelly, rear up over it like a claw, hang there a moment,
// clamp shut round it and haul it under in jerks. `play(P, base, t, ground)` each frame of the Boss's arrival (run.js
// updateBossIntro), t from 0 to GRAB_SECS; the screen fades out over its last second. Built once, with the jungle, so its shaders are ready.
export const GRAB_SECS = 2.1;
const ROPES = 9, RN = 26, RS = 8, REACH = 0.46;   // roots, points along each, points round it, m each reaches out of the ground
const clamp01 = (v) => max(0, min(1, v)), ease = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
export class Grab {
  constructor(parent, hollow) {
    const n = ROPES * (RN + 1) * (RS + 1), ix = [], own = [], uv = [], f = (k) => new THREE.BufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage), g = this.geo = new THREE.BufferGeometry();
    for (let r = 0; r < ROPES; r++) for (let i = 0; i <= RN; i++) for (let j = 0; j <= RS; j++) {
      const k = r * (RN + 1) * (RS + 1) + i * (RS + 1) + j; own.push(4, i / RN * REACH, 1, r * 0.37); uv.push(j / RS, 0.018 * (1 - i / RN) ** 0.9 + 0.0022);
      if (i < RN && j < RS) ix.push(k, k + 1, k + RS + 1, k + 1, k + RS + 2, k + RS + 1);
    }
    g.setAttribute('position', f(3)); g.setAttribute('normal', f(3)); g.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    this.at = new THREE.Vector3(); const U = this.uniforms = { ...hollow.uniforms, ...standsOut(), uC: { value: this.at }, uFloor: { value: 0 }, uLit: { value: 1 }, uRootGlow: { value: hollow.uniforms.uSapGlow.value.clone().multiplyScalar(0.30) }, uHaze: { value: lit('haze-color-jungle', '#1a272c') } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: BARK_V, fragmentShader: BARK_F, side: THREE.DoubleSide }));
    this.mesh.name = 'grabbing roots'; this.mesh.frustumCulled = false; this.mesh.userData.noCollide = this.mesh.userData.noCameraFade = true; this.mesh.visible = false; parent.add(this.mesh);
    this.clouds = new Dust(U); parent.add(this.clouds.mesh);
    this.pts = Array.from({ length: RN + 1 }, () => new THREE.Vector3()); this.last = -1;
  }
  // P the jelly (player.position), base: where it stood, t s into the grab; returns how far (m) the jelly is dragged down
  play(P, base, t, ground) {
    if (t <= 0 || t < this.last) this.last = -1;
    const now = (at) => this.last < at && t >= at;
    this.at.copy(base); this.uniforms.uFloor.value = base.y - 0.05; this.uniforms.uLit.value = 1; this.mesh.visible = t < GRAB_SECS;
    if (now(0)) this.clouds.throw(_n.copy(base).setY(base.y + 0.01), 0.10, 10, 0.5);
    if (now(0.72)) this.clouds.throw(_n.copy(base).setY(base.y + 0.03), 0.09, 8, 0.4);
    if (now(1.1) || now(1.4)) this.clouds.throw(_n.copy(base).setY(base.y + 0.01), 0.10, 7, 0.35);
    const pull = clamp01((t - 0.95) / 1.0), depth = 0.26 * (pull * pull * 0.7 + 0.3 * pull + 0.035 * sin(pull * 22) * pull);
    const pos = this.geo.attributes.position, nor = this.geo.attributes.normal;
    for (let r = 0; r < ROPES; r++) {
      const own = (r * 0.618) % 1, late = 0.09 * own, a = r / ROPES * TAU + 0.35 * own, ring = 0.125 + 0.05 * own, sx = sin(a), cz = cos(a), hand = r % 2 ? 1 : -1;
      const up = ease(late, 0.26 + late, t) * (1 + 0.10 * sin(PI * clamp01((t - late) / 0.45))), by = ground(base.x + sx * ring, base.z + cz * ring) - depth - 0.012, long = REACH * (0.82 + 0.3 * own);
      let ox = ring, oy = -(1 - up) * long, tw = 0, lean = 0;
      for (let i = 0; i <= RN; i++) {
        const u = i / RN, step = long / RN, shut = ease(0.60 + 0.10 * u + late * 0.4, 0.80 + 0.06 * u + late * 0.4, t);
        // open: up out of the soil leaning away, its tip hooked back over the jelly, trembling
        lean = -0.42 + 2.5 * u * u + 0.10 * sin(t * 9 + r * 2 + u * 3) * u;
        if (i) { ox -= sin(lean) * step; oy += cos(lean) * step; tw += hand * 0.18 * step / 0.1 * u; }
        // shut: over and down onto it, and round and round its bell
        const cr = mix(ring, 0.042, ease(0.05, 0.5, u)), ch = 0.13 * sin(PI * min(1, u * 1.25 + 0.02)) + 0.05 * u, cw = hand * 4.4 * ease(0.35, 1, u);
        const rr = mix(ox, cr, shut), hh = mix(oy, ch, shut), w = a + mix(tw, cw, shut);
        this.pts[i].set(base.x + sin(w) * rr, by + hh - 0.06 * max(0, 1 - u * 9), base.z + cos(w) * rr);
      }
      this.skin(r, own, sx, cz);
    }
    pos.needsUpdate = nor.needsUpdate = true; this.last = t; this.held = true;
    return depth;
  }
  // in the jungle's last minute (jungle-last.js): up through the moss, and lying on it round `base`, drawn in by `tight` (0..1); `up`: how far they are out (0..1)
  creep(base, tight, up, ground) {
    this.at.copy(base); this.uniforms.uFloor.value = base.y - 0.05; this.uniforms.uLit.value = LOOK.num('jungle-last-roots-lit', 0.24); this.mesh.visible = up > 0; this.last = -1; this.held = true;
    for (let r = 0; r < ROPES; r++) {
      const own = (r * 0.618) % 1, a = r / ROPES * TAU + 0.5 * own, from = 0.46 + 0.12 * own, to = mix(from - 0.1, 0.15 + 0.05 * own, tight), round = 0.5 + 1.3 * tight + 0.3 * own;
      for (let i = 0; i <= RN; i++) {
        const u = i / RN, q = from + (to - from) * u * (1.6 - 0.6 * u), w = a + round * u * u + 0.05 * sin(u * 7 + r), x = base.x + sin(w) * q, z = base.z + cos(w) * q, out = ease(0.9 * (1 - up) - 0.05, 0.9 * (1 - up) + 0.3, 1 - u * 0.75);   // (the foot is out first, and last in)
        this.pts[i].set(x, ground(x, z) + 0.002 + 0.009 * sin(PI * min(1, u * 1.1)) * (0.5 + 0.6 * sin(u * 11 + r * 2)) - 0.045 * (1 - out * up) - 0.05 * max(0, 1 - u * 7), z);
      }
      this.skin(r, own, sin(a), cos(a));
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
  // root `r`'s bark round the points it goes through
  skin(r, own, sx, cz) {
    const pos = this.geo.attributes.position, nor = this.geo.attributes.normal;
    for (let i = 0; i <= RN; i++) {
      const p = this.pts[i], u = i / RN; _t.subVectors(this.pts[min(RN, i + 1)], this.pts[max(0, i - 1)]).normalize();
      _s.set(-cz, 0, sx).addScaledVector(_t, _t.x * cz - _t.z * sx).normalize(); _b.crossVectors(_t, _s);
      const thick = (0.018 * (1 - u) ** 0.9 + 0.0022) * (0.8 + 0.5 * own) * (1 + 0.16 * sin(u * 23 + r * 3));
      for (let j = 0; j <= RS; j++) {
        const w = j / RS * TAU, k = (r * (RN + 1) + i) * (RS + 1) + j, cx = cos(w), cy = sin(w), q = thick * (1 + 0.14 * sin(w * 3 + u * 9 + r));
        _n.copy(_s).multiplyScalar(cx).addScaledVector(_b, cy); pos.setXYZ(k, p.x + _n.x * q, p.y + _n.y * q, p.z + _n.z * q); nor.setXYZ(k, _n.x, _n.y, _n.z);
      }
    }
  }
  stop() { this.mesh.visible = false; this.last = -1; }
  update() { if (this.mesh.visible && !this.held) this.stop(); this.held = false; this.clouds.update(); }   // once a frame: a pull cut short (a new run begun) takes its roots with it
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mesh.material.dispose(); this.clouds.dispose(); }
}
const _t = new THREE.Vector3(), _s = new THREE.Vector3();
