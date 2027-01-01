// The bugs: cockroaches, ants with pushpins, mosquitoes, the lanternfly, the house spider, the house fly, the dragonfly, the mantis and the worm inside it, the stag beetle. Procedural models with moving legs and
// wings, so you can see them scuttle, curl up and fly at you.
//
// Each builder returns { body, face, anim(dt, e) } in "radius units" (the enemy's collision
// radius is 1), facing +z; Enemies.spawn scales `body` to size. Everything that moves (and the
// eyes) lives in an inner group, so animation offsets stay in radius units and the eyes stay
// on the head. Geometry is built once per type
// and shared, and parts of the same material are merged, to keep draw calls down on phones.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { standOut as standOutAny } from './enemies.js';
// every bug's glow dims underneath (enemies.js), and all of it is scaled by --bug-glow-scale (a more natural look; 1 = as each bug sets it)
// and every opaque body material takes each bug's own shade (batch.js userData.tint, set in enemies.js spawn); eyes pass `eye: true` and keep theirs
// (in the jungle its see-through wings too: the shade carries which corruption it wears, enemies.js CORRUPT_LOOK)
export const standOut = (target, o = {}) => {
  const mark = (m) => { if (m?.isMaterial && !o.eye && (!m.transparent || corruption.on) && !m.userData.perInstance) m.userData.tint = true; };
  if (target.isMaterial) mark(target); else target.traverse((x) => { if (x.isMesh) [].concat(x.material).forEach(mark); });
  return standOutAny(target, { ground: LOOK.num('bug-glow-ground', 1), ...o, corrupt: corruption.on, base: (o.base ?? 0.28) * LOOK.num('bug-glow-scale', 1) });
};
import { LOOK } from './look.js';
import { corruption, hostile } from './vfx.js';
import { coil, eyes, restEyes, heavy, heavyKick, knobs, lockBeat, mixPose, quiver, recoilBell, recoilKick, settle, snap, stretch } from './attack-motion.js';
import { spring } from './swim.js';
import { prismFacets } from './prism-balls.js';
import { loft, segmentedAbdomen, taperedLimb, paintWithUV, bugNormalMap, sculpt, bump } from './critter-kit.js';
import { GaitRig } from './bug-gait.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Retain the sculpted grid so the phone renderer can sample every second latitude/longitude.
function shellGrid(w, h, ...angles) {
  const g = new THREE.SphereGeometry(1, w, h, ...angles);
  g.userData.shellGrid = true;
  return g;
}

// Give a geometry one flat vertex color and make it mergeable with the others
function tint(geo, hex) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
const ellipsoid = (sx, sy, sz, at, hex, seg = 16) => tint(new THREE.SphereGeometry(1, seg, Math.max(6, seg * 0.6)).scale(sx, sy, sz).translate(at.x, at.y, at.z), hex);
const tube = (pts, r, hex, segs = 12) => tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, r, 5), hex);
// a tapered rod from a to b
export function rodGeo(a, b, r0, r1, sides = 6) {
  const d = b.clone().sub(a), len = d.length();
  // A tapered hair is narrower than a pixel in play. Keep the tip and length without two hidden caps.
  const hair = r0 <= 0.009 && r1 <= 0.002;
  const g = new THREE.CylinderGeometry(r1, r0, len, hair ? 3 : sides, 1, hair).translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  return g.translate(a.x, a.y, a.z);
}
const rod = (a, b, r0, r1, hex) => tint(rodGeo(a, b, r0, r1), hex);
// a smooth limb segment from a to b, swelling a little at each joint (critter-kit.js taperedLimb, one flat colour)
const smoothLimb = (a, b, r0, r1, hex, sides = 8) => {
  const j0 = a.clone().lerp(b, 0.08), j1 = a.clone().lerp(b, 0.9);
  return tint(taperedLimb([a, j0, j1, b], [r0 * 0.92, r0 * 1.1, r1 * 0.96, r1 * 1.06], hex, sides), hex);
};
// segment seams on a lathed abdomen running back along -z from z0 over len: each ring a little fuller than its seam.
// Call it after the lathe's rotateX (its axis on z through x = y = 0) and before any bend or translate; uv untouched.
const seamed = (geo, z0, len, n, depth = 0.06) => sculpt(geo, (p) => {
  const f = (z0 - p.z) / len;
  if (f <= 0.02 || f >= 0.98) return;
  const d = Math.abs(((f * n) % 1) - 0.5) * 2;           // 1 at a seam, 0 mid-ring
  const k = 1 - depth * Math.pow(d, 6);
  p.x *= k; p.y *= k;
});
const merge = (parts) => { const g = mergeGeometries(parts); g.computeVertexNormals(); g.computeBoundingSphere(); return g; };

const MAT = {};
const isLowGfx = () => typeof window !== 'undefined' && (window.gfx?.quality === 'low' || window.GAME?.gfx?.quality === 'low');
export function mats() {
  const low = isLowGfx();
  MAT.shell ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.1 });
  MAT.matte ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  MAT.wing ||= new THREE.MeshStandardMaterial({ color: 0xdfe8f0, transparent: true, opacity: 0.35, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.1, depthWrite: false });
  MAT.chitin ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.08, ...(low ? {} : { normalMap: bugNormalMap('chitin', 3), normalScale: new THREE.Vector2(0.45, 0.45) }) });
  MAT.striae ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.1, ...(low ? {} : { normalMap: bugNormalMap('striae', 2), normalScale: new THREE.Vector2(0.55, 0.55) }) });
  MAT.velvet ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02, ...(low ? {} : { normalMap: bugNormalMap('velvet', 3), normalScale: new THREE.Vector2(0.42, 0.42) }) });
  MAT.compoundEye ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14, metalness: 0.15, ...(low ? {} : { normalMap: bugNormalMap('ommatidia', 2), normalScale: new THREE.Vector2(0.75, 0.75) }) });
  const lit = { base: LOOK.num('bug-glow', 0.35), rim: LOOK.num('bug-rim', 0.8) };   // content/look.css
  standOut(MAT.shell, lit);     // brighter bugs: readable in the dark room
  standOut(MAT.matte, lit);
  standOut(MAT.wing, { base: 0.3, rim: 0.5 });
  standOut(MAT.chitin, { ...lit, sheen: 0.14 });
  standOut(MAT.striae, { base: lit.base * 0.85, rim: lit.rim * 0.6, sheen: 0.18 });
  standOut(MAT.velvet, { ...lit, sheen: 0.06 });
  standOut(MAT.compoundEye, { base: 0.14, rim: 0.45, sheen: 0.35, eye: true });
  return MAT;
}

// FLAT_MIRROR: never mirror a part with a negative scale. Bugs draw through the batcher's instanced draws (batch.js), which
// can't flip face culling per instance, so a mirrored part draws inside out (its far side lit as its near side). A flat part
// (a wing in one plane) turns over half a turn instead, which is the same as its mirror (story engine/no-mirrored-parts-in-batches).

// ------------------------------------------------------------------ cockroach
const GEO = {};
function roachGeometry() {
  const brown = '#3a1608', edge = '#5c2a10', tan = '#8e5826', dark = '#1a0a04', legCol = '#52220c';
  // Body: segmented flattened abdomen + sculpted pronotum shield (pale translucent rim + dark twin maculae) + tucked head + cerci
  const abdomen = segmentedAbdomen({ z0: -1.32, z1: 0.36, y0: 0.25, y1: 0.34, rx: 0.49, ry: 0.2, rings: 7, groove: 0.09, color: dark, bandColor: '#2c1206', top: 0.9, bot: 0.65, radial: 14 });
  const pronotum = loft([
    { z: 0.24, y: 0.44, rx: 0.44, ry: 0.14, top: 1.05, bot: 0.35, color: tan, ao: 0.88 },
    { z: 0.38, y: 0.48, rx: 0.56, ry: 0.17, top: 1.1, bot: 0.3, color: tan, ao: 0.98 },
    { z: 0.58, y: 0.47, rx: 0.54, ry: 0.16, top: 1.05, bot: 0.3, color: tan, ao: 1.0 },
    { z: 0.76, y: 0.43, rx: 0.38, ry: 0.12, top: 0.95, bot: 0.3, color: tan, ao: 0.95 },
    { z: 0.87, y: 0.39, rx: 0.16, ry: 0.06, top: 0.85, bot: 0.3, color: tan, ao: 0.88 },
  ], 16);
  const maculae = [-1, 1].map((s) => loft([
    { z: 0.32, x: s * 0.16, y: 0.53, rx: 0.14, ry: 0.055, top: 1.1, bot: 0.2, color: edge, ao: 0.92 },
    { z: 0.52, x: s * 0.18, y: 0.56, rx: 0.18, ry: 0.07, top: 1.15, bot: 0.2, color: brown, ao: 1.0 },
    { z: 0.72, x: s * 0.11, y: 0.52, rx: 0.11, ry: 0.045, top: 1.0, bot: 0.2, color: edge, ao: 0.92 },
  ], 10));
  const head = loft([
    { z: 0.68, y: 0.33, rx: 0.2, ry: 0.17, color: dark, ao: 0.85 },
    { z: 0.82, y: 0.31, rx: 0.23, ry: 0.19, color: '#241008', ao: 0.96 },
    { z: 0.94, y: 0.26, rx: 0.14, ry: 0.13, color: dark, ao: 0.9 },
  ], 12);
  const cerci = [-1, 1].map((s) => taperedLimb([V(s * 0.11, 0.25, -1.24), V(s * 0.19, 0.24, -1.39), V(s * 0.27, 0.23, -1.52)], [0.036, 0.024, 0.008], brown, 6));
  const body = merge([abdomen, pronotum, ...maculae, head, ...cerci]);

  // Overlapping leathery tegmina (forewings) with longitudinal striae normal map
  const wing = (s) => loft([
    { z: -1.36, x: s * 0.1, y: 0.33, rx: 0.12, ry: 0.05, top: 1.1, bot: 0.3, color: brown, ao: 0.88 },
    { z: -1.05, x: s * 0.21, y: 0.44, rx: 0.24, ry: 0.085, top: 1.15, bot: 0.25, color: brown, ao: 0.98 },
    { z: -0.45, x: s * 0.25, y: 0.49, rx: 0.28, ry: 0.095, top: 1.15, bot: 0.25, color: '#4a1e0c', ao: 1.0 },
    { z: 0.12, x: s * 0.23, y: 0.48, rx: 0.25, ry: 0.085, top: 1.1, bot: 0.25, color: brown, ao: 0.95 },
    { z: 0.34, x: s * 0.16, y: 0.44, rx: 0.15, ry: 0.06, top: 1.0, bot: 0.25, color: dark, ao: 0.82 },
  ], 12);
  const tegmina = merge([wing(-1), wing(1)]);

  // Sweeping tapered antennae (built at their base on the head so each can whip on a spring)
  const antenna = (s) => taperedLimb([
    V(0, 0, 0), V(s * 0.26, 0.16, 0.32), V(s * 0.62, 0.14, 0.50), V(s * 1.08, 0.06, 0.44), V(s * 1.38, -0.04, 0.18),
  ], [0.022, 0.017, 0.013, 0.009, 0.004], edge, 5);

  // Shared 2-bone leg segments along +X (femur L1=0.48, spiny tibia+tarsus L2=0.62)
  const femur = taperedLimb([V(0, 0, 0), V(0.24, 0.02, 0), V(0.48, 0, 0)], [0.065, 0.072, 0.045], legCol, 6);
  const tibia = merge([
    taperedLimb([V(0, 0, 0), V(0.46, 0, 0), V(0.62, -0.02, 0)], [0.04, 0.022, 0.012], legCol, 6),
    paintWithUV(rodGeo(V(0.16, 0, 0), V(0.22, -0.09, 0.02), 0.013, 0.002, 4), dark),
    paintWithUV(rodGeo(V(0.30, 0, 0), V(0.36, -0.09, 0.02), 0.012, 0.002, 4), dark),
    paintWithUV(rodGeo(V(0.42, 0, 0), V(0.47, -0.07, 0.02), 0.01, 0.002, 4), dark),
  ]);
  return { body, tegmina, antL: antenna(-1), antR: antenna(1), femur, tibia };
}

const ROACH_LEGS = [
  { z: 0.34, rx: 0.78, rz: 0.72 },
  { z: -0.04, rx: 0.92, rz: -0.05 },
  { z: -0.44, rx: 0.96, rz: -0.92 },
];
// A bug's real eyes, gathered in one group the attack cue swells (attack-motion.js eyes) and a death pops (deathRig.eyes).
// `parts` are its modelled eye meshes, moved in where they stand; a merged pair is re-centred so it swells in place.
export function eyeGroup(parent, parts = []) {
  const g = new THREE.Group();
  parent.add(g);
  for (const m of parts) {
    const geo = m.geometry;
    if (!geo.userData.centre) {   // a pair merged round the body's middle: moved round its own, once (the geometry is shared)
      geo.computeBoundingBox();
      const c = geo.userData.centre = geo.boundingBox.getCenter(new THREE.Vector3());
      geo.translate(-c.x, -c.y, -c.z);
    }
    m.position.add(geo.userData.centre);
    m.userData.rest = m.scale.clone();   // the size the cue swells from (attack-motion.js eyes)
    g.add(m);
  }
  return g;
}
// simple dark glossy eyes for a bug modelled without any (the Cockroach, the Monarch butterfly)
function plainEyes(parent, { y, z, size, gap }) {
  const geo = (GEO.plainEye ||= paintWithUV(new THREE.SphereGeometry(1, 12, 10), '#140a06', 0.1));
  return eyeGroup(parent, [-1, 1].map((s) => {
    const m = new THREE.Mesh(geo, mats().compoundEye);
    m.position.set(s * gap, y, z);
    m.scale.set(size, size * 1.15, size * 0.85);
    return m;
  }));
}

export function buildRoach() {
  const G = (GEO.roach ||= roachGeometry()), M = mats();
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  body.add(new THREE.Mesh(G.body, M.chitin));
  const tegmina = new THREE.Mesh(G.tegmina, M.striae);
  body.add(tegmina);

  const legs = [];
  for (const s of [-1, 1]) ROACH_LEGS.forEach((P, i) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.24, 0.30, P.z);
    const swing = new THREE.Group(); hip.add(swing);
    const femur = new THREE.Group(); swing.add(femur);
    femur.add(new THREE.Mesh(G.femur, M.chitin));
    const knee = new THREE.Group(); knee.position.x = 0.48; femur.add(knee);
    knee.add(new THREE.Mesh(G.tibia, M.chitin));
    body.add(hip);
    legs.push({ hip, swing, femur, knee, L1: 0.48, L2: 0.62, restX: s * P.rx, restZ: P.rz, group: (i + (s > 0 ? 1 : 0)) % 2, pair: i, s });
  });
  const gait = new GaitRig(legs, { stride: 0.48, stepH: 0.22, stepDur: 0.11 });

  const antennae = [G.antL, G.antR].map((geo, j) => {
    const p = new THREE.Group();
    p.position.set(j ? 0.09 : -0.09, 0.38, 0.9);
    p.add(new THREE.Mesh(geo, M.chitin));
    body.add(p);
    return { p, spY: { x: 0, v: 0 }, spX: { x: 0, v: 0 }, s: j ? 1 : -1 };
  });

  // the eyes sit on the sides of the head
  const face = plainEyes(body, { y: 0.38, z: 0.86, size: 0.055, gap: 0.13 });
  let t = 0, k = 0;
  // its nip (attack-motion "nip", src/attack-motion.js): close to you it leans in, head low; its touch landing jabs
  // the head forward, then it hops back and rocks (it has no wind-up, so none is added)
  const anim = (dt, e) => {
    const speed = Math.hypot(e.vel.x, e.vel.z);
    k += (Math.min(1, speed * 6) - k) * (1 - Math.exp(-8 * dt));   // smoothed, so it never flickers
    t += dt * (3 + 14 * k);                                           // legs cycle ~2.5 steps/s at full run
    const A = e.atk, ph = A ? A.phase : 'idle';
    let head = 0, jab = 0, len = 1;
    if (ph === 'build') head = 0.28 * coil(A.k, A.style.hold, A.style.over) * A.vary;
    else if (ph === 'swing') {
      const s = snap(Math.min(1, A.pt / A.style.strike), A.tier.over);
      head = 0.28 * A.vary * (1 - s) + 0.07 * s; jab = 0.18 * A.vary * s; len = 1 + (A.tier.stretch - 1) * Math.min(1, s);
    } else if (ph === 'recoil') {
      const b = settle(A.k, A.style.bounces, A.style.damp) * Math.min(1, A.pt / 0.04);
      jab = -0.15 * b; head = -0.12 * b * A.side;
    }
    const bobY = Math.abs(Math.sin(t)) * 0.02 * k;
    body.position.y = bobY;                                          // radius units: a tiny lift per step
    body.position.z = jab;
    body.rotation.x = head - 0.13 * (e?.entryK || 0);
    body.rotation.z = Math.sin(t) * 0.03 * k;                        // and a small waddle
    stretch(body, len);
    gait.update(dt, e, { bodyY: bobY, skidZ: -jab * 0.6, trigPhase: t, trigAmp: k });
    for (let j = 0; j < antennae.length; j++) {
      const a = antennae[j];
      const w = e.resting ? 1 : 0;   // standing still in a burst (the chase word): the antennae work, quick and wide
      spring(a.spY, Math.sin(t * (0.65 + 5 * w) + j * 1.7) * (0.14 + 0.2 * w) - gait.turnRate * 0.04, 0.05, 2.0, dt);
      spring(a.spX, Math.sin(t * (0.9 + 4 * w) + j * 2.1) * (0.1 + 0.15 * w) - head * 0.6 + jab * 0.8, 0.05, 2.2, dt);
      a.p.rotation.y = a.spY.x + (e?.entryK || 0) * Math.sin(t * 4 + j * 2) * 0.42;
      a.p.rotation.x = a.spX.x;
    }
    if (A) eyes(face, A);
  };
  anim.reset = () => {
    t = 0; k = 0; gait.reset();
    for (const a of antennae) { a.spY.x = a.spY.v = a.spX.x = a.spX.v = 0; a.p.rotation.set(0, 0, 0); }
    stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0);
    restEyes(face);
  };
  return {
    body: outer, face: new THREE.Group(), anim,
    deathParts: legs.map((L) => L.hip),
    deathRig: { limbs: legs.map((L) => L.hip), detach: [tegmina, ...antennae.map((a) => a.p)], eyes: face },
  };
}

// ------------------------------------------------------------------ ant
// A red wood ant with a red pushpin in its jaws (the owner's character sheet): a dark heart-shaped
// head with black eyes, elbowed antennae, a ridged red thorax on a narrow waist, a big banded dark
// gaster, and six long jointed legs. It throws the pin (the spit word, shot="pin") and a new one
// appears in its jaws. Each ant's pins are one of the --pin-colors (content/look.css).
const PIN = { steel: '#d4d8dc', size: 1.35 };
const pinColors = () => LOOK.list('pin-colors', ['#e01a1a']);
// the pushpin in colour i of --pin-colors, in the ant's radius units, gripped at z=0 with the needle
// out along +z (one geometry per colour, built once)
function pinGeometry(i) {
  const col = pinColors()[i] || '#e01a1a', dark = '#' + new THREE.Color(col).multiplyScalar(0.72).getHexString();
  const part = (g, hex) => tint(g.rotateX(Math.PI / 2), hex);
  return merge([
    ellipsoid(0.1, 0.1, 0.05, V(0, 0, 0), dark, 12),                                             // the grip's end
    part(new THREE.CylinderGeometry(0.08, 0.07, 0.24, 12).translate(0, 0.12, 0), col),             // the grip
    part(new THREE.CylinderGeometry(0.2, 0.08, 0.1, 14).translate(0, 0.29, 0), col),               // the flare to the head
    ellipsoid(0.25, 0.25, 0.05, V(0, 0, 0.36), col, 16),                                           // the flat head
    part(new THREE.CylinderGeometry(0.004, 0.025, 0.58, 6).translate(0, 0.67, 0), PIN.steel),      // the needle
  ]).scale(PIN.size, PIN.size, PIN.size);
}
function antGeometry() {
  const red = '#742210', headCol = '#581a0a', dark = '#20100a', band = '#784420', legCol = '#66200d', jaw = '#2e0c04';
  // Continuous lofted 3-part mesosoma (propodeum -> mesonotum -> pronotum -> neck) + petiole waist node
  const thorax = loft([
    { z: -0.44, y: 0.58, rx: 0.05, ry: 0.05, color: red, ao: 0.72 },
    { z: -0.36, y: 0.63, rx: 0.095, ry: 0.145, top: 1.2, bot: 0.7, color: red, ao: 0.92 },   // petiole node
    { z: -0.29, y: 0.58, rx: 0.065, ry: 0.07, color: headCol, ao: 0.72 },
    { z: -0.20, y: 0.62, rx: 0.14, ry: 0.145, top: 1.1, bot: 0.8, color: red, ao: 0.96 },    // propodeum
    { z: -0.02, y: 0.64, rx: 0.145, ry: 0.135, top: 0.95, bot: 0.8, color: red, ao: 0.94 },  // mesonotum saddle
    { z: 0.20, y: 0.69, rx: 0.21, ry: 0.19, top: 1.12, bot: 0.82, color: red, ao: 1.0 },     // pronotum dome
    { z: 0.36, y: 0.69, rx: 0.095, ry: 0.095, color: headCol, ao: 0.8 },                     // neck
  ], 14);
  // Heart-shaped sculpted head + curved serrated mandibles
  const head = loft([
    { z: 0.38, y: 0.75, rx: 0.16, ry: 0.15, color: headCol, ao: 0.85 },
    { z: 0.52, y: 0.80, rx: 0.30, ry: 0.25, top: 1.08, bot: 0.85, color: headCol, ao: 1.0 },
    { z: 0.68, y: 0.77, rx: 0.28, ry: 0.23, top: 1.0, bot: 0.82, color: '#641e0d', ao: 0.98 },
    { z: 0.82, y: 0.70, rx: 0.18, ry: 0.15, color: headCol, ao: 0.92 },
    { z: 0.90, y: 0.65, rx: 0.09, ry: 0.08, color: jaw, ao: 0.86 },
  ], 14);
  const mandibles = [-1, 1].map((s) => taperedLimb([
    V(s * 0.15, 0.65, 0.80), V(s * 0.14, 0.62, 0.91), V(s * 0.05, 0.60, 0.98),
  ], [0.048, 0.036, 0.016], jaw, 6));
  const frontBody = merge([thorax, head, ...mandibles]);

  // Faceted compound eyes (ommatidia normal map)
  const eyesGeo = merge([-1, 1].map((s) => paintWithUV(new THREE.SphereGeometry(1, 12, 10).scale(0.085, 0.095, 0.085).translate(s * 0.25, 0.85, 0.64), '#160808', 0.1)));

  // Segmented gaster (built relative to petiole pivot at z = -0.36, y = 0.60 so it flexes in turns)
  const gaster = segmentedAbdomen({ z0: -1.04, z1: -0.04, y0: -0.05, y1: 0.0, rx: 0.39, ry: 0.33, rings: 5, groove: 0.08, color: dark, bandColor: band, top: 1.05, bot: 0.88, radial: 14, arch: 0.03 });

  // Elbowed antenna built at its base on the head
  const antenna = (s) => taperedLimb([
    V(0, 0, 0), V(s * 0.24, 0.34, 0.08), V(s * 0.34, 0.42, 0.32), V(s * 0.40, 0.36, 0.60),
  ], [0.025, 0.020, 0.017, 0.011], legCol, 6);

  // Shared 2-bone leg segments along +X (femur L1=0.52, tibia+tarsus L2=0.82)
  const femur = taperedLimb([V(0, 0, 0), V(0.26, 0.015, 0), V(0.52, 0, 0)], [0.042, 0.046, 0.032], legCol, 6);
  const tibia = taperedLimb([V(0, 0, 0), V(0.64, 0, 0), V(0.82, -0.03, 0)], [0.032, 0.020, 0.010], jaw, 6);
  return { body: frontBody, eyes: eyesGeo, gaster, antL: antenna(-1), antR: antenna(1), femur, tibia };
}

// a pin on its own in colour i, for a thrown one (enemies.js spit): in the ant's radius units
const pinGeo = (i) => (GEO['pin' + i] ||= pinGeometry(i));
export function buildPushpin(i = 0) { return new THREE.Mesh(pinGeo(i), mats().shell); }

// legs: hip z, standing foot (rx, rz) in radius units
const ANT_LEGS = [
  { z: 0.22, rx: 0.86, rz: 0.86 },
  { z: 0.02, rx: 0.96, rz: 0.04 },
  { z: -0.16, rx: 0.92, rz: -0.82 },
];
export function buildAnts() {
  const G = (GEO.ant ||= antGeometry()), M = mats();
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  const frontBody = new THREE.Mesh(G.body, M.chitin);
  body.add(frontBody);
  body.add(new THREE.Mesh(G.eyes, M.compoundEye));
  const gaster = new THREE.Group();
  gaster.position.set(0, 0.60, -0.36);
  gaster.add(new THREE.Mesh(G.gaster, M.chitin));
  body.add(gaster);

  outer.userData.pin = Math.floor(Math.random() * pinColors().length);   // this ant's pin colour, for the ones it throws too
  const legs = [];
  for (const s of [-1, 1]) ANT_LEGS.forEach((P, i) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.12, 0.54, P.z);
    const swing = new THREE.Group(); hip.add(swing);
    const femur = new THREE.Group(); swing.add(femur);
    femur.add(new THREE.Mesh(G.femur, M.chitin));
    const knee = new THREE.Group(); knee.position.x = 0.52; femur.add(knee);
    knee.add(new THREE.Mesh(G.tibia, M.chitin));
    body.add(hip);
    legs.push({ hip, swing, femur, knee, L1: 0.52, L2: 0.82, restX: s * P.rx, restZ: P.rz, group: (i + (s > 0 ? 1 : 0)) % 2, pair: i, s });
  });
  const gait = new GaitRig(legs, { stride: 0.52, stepH: 0.25, stepDur: 0.12 });

  const antennae = [G.antL, G.antR].map((geo, j) => {
    const p = new THREE.Group();
    p.position.set(j ? 0.11 : -0.11, 0.96, 0.78);
    p.add(new THREE.Mesh(geo, M.chitin));
    body.add(p);
    return p;
  });
  const pin = new THREE.Group();
  pin.name = 'ant-pin';
  pin.position.set(0, 0.6, 0.94);                                  // gripped in the mandibles
  pin.add(new THREE.Mesh(pinGeo(outer.userData.pin), M.shell));
  body.add(pin);
  for (const a of antennae) a.sp = { x: 0, v: 0 };
  const gasterYaw = { x: 0, v: 0 }, gasterPitch = { x: 0, v: 0 };
  let t = 0, k = 0, fired = 0, since = 9;
  // its pin throw (attack-motion "throw", src/attack-motion.js): braces low and coils back with its pin trembling,
  // its head snapping to the line as the aim locks (antennae flicking forward), goes dead still, then drives head
  // and pin forward as the pin leaves (the same frame as ever) with its legs skidding; it rocks back past neutral
  // and settles, the antennae whipping a beat late
  const anim = (dt, e) => {
    const speed = Math.hypot(e.vel.x, e.vel.z);
    k += (Math.min(1, speed * 7) - k) * (1 - Math.exp(-8 * dt));
    t += dt * (3 + 16 * k);
    const A = e.atk, ph = A ? A.phase : 'idle';
    let brace = 0, coilK = 0, thrust = 0, dip = 0, shake = 0, len = 1, bell = 0, rk = 1;
    if (ph === 'build') {
      const c = coil(A.k, A.style.hold, A.style.over) * A.vary;
      brace = Math.min(1, c * 1.6); coilK = c;
      dip = lockBeat(A) ? 1 : 0;                                  // the lock: its head snaps to the line, the antennae flick forward
      shake = A.still ? 0 : quiver(A.k, A.t, e.phase) * A.quiet;   // the pin trembles, then dead still for the last 0.1 s
    } else if (ph === 'swing') {
      const s = snap(Math.min(1, A.pt / A.style.strike), A.tier.over);
      brace = Math.max(0, 1 - s); coilK = A.vary * Math.max(0, 1 - s); thrust = s;
      len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * Math.min(1, s);
    } else if (ph === 'recoil') {
      const u = Math.min(1, A.k / A.tier.end); rk = knobs().recoilKick;
      thrust = (1 + A.tier.over) * recoilKick(u, 0.95 * rk);       // whips hard backward past neutral, then rebounds cleanly home
      bell = recoilBell(u);
      brace = 0.65 * bell;
      len = 1 - A.tier.squash * bell;                              // volume-preserving squash as the kick hits the rear legs
    }
    // the throw (the spit word's firedT): the pin goes the frame it is thrown, then a new one swells into its jaws
    if ((e.firedT || 0) > fired) since = 0;
    fired = e.firedT || 0;
    since += dt;
    const kickBack = Math.max(0, -thrust);
    const bodyY = Math.abs(Math.sin(t)) * 0.02 * k - brace * 0.11 + coilK * 0.03 + bell * 0.08 * rk;
    body.position.set(shake * 0.02, bodyY, coilK * -0.16 + thrust * 0.30);
    body.rotation.x = coilK * -0.18 + thrust * 0.22 + dip * 0.1 - bell * 0.34 * rk;   // catapult wheelie nose-up on kickback
    body.rotation.z = Math.sin(t) * 0.03 * k + shake * 0.05 + (A ? A.side : 1) * bell * 0.22 * rk;
    stretch(body, len);
    gait.update(dt, e, { bodyY, bend: brace * 0.7, skidZ: -thrust * 0.26, pitchLift: bell * 0.65 * rk, trigPhase: t, trigAmp: k });
    // flexible waist: gaster lags in turns and whips hard under/up to counterbalance the pin throw
    spring(gasterYaw, -gait.turnRate * 0.055 + (A ? A.side : 1) * bell * 0.22, 0.07, 2.2, dt);
    spring(gasterPitch, Math.sin(t * 0.5) * 0.04 * k + coilK * 0.18 - thrust * 0.28 + bell * 0.48 * rk, 0.07, 2.1, dt);
    gaster.rotation.set(gasterPitch.x, gasterYaw.x, 0);
    for (let j = 0; j < antennae.length; j++) {
      const p = antennae[j];
      spring(p.sp, Math.sin(t * 0.7 + j) * 0.25 - brace * 0.3 + thrust * 0.45 - dip * 0.45 - kickBack * 0.65 * rk, 0.06, 2.0, dt);
      p.rotation.x = p.sp.x - (e?.entryK || 0) * (0.35 + 0.18 * j);
      p.rotation.y = Math.sin(t * 0.9 + j * 2) * 0.2 - gait.turnRate * 0.03;
    }
    // the pin: gone as it's thrown, then a new one swells into its jaws
    const grow = THREE.MathUtils.clamp((since - 0.25) / 0.3, 0, 1);
    pin.scale.setScalar(since < 0.25 ? 0 : 1 + 2.7 * (grow - 1) ** 3 + 1.7 * (grow - 1) ** 2);   // with a little overshoot
    pin.rotation.x = coilK * 0.12;
    pin.rotation.z = shake * 0.6;
  };
  anim.reset = () => {
    t = 0; k = 0; fired = 0; since = 9; gait.reset();
    gasterYaw.x = gasterYaw.v = gasterPitch.x = gasterPitch.v = 0; gaster.rotation.set(0, 0, 0);
    stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0);
    for (const a of antennae) { a.sp.x = 0; a.sp.v = 0; }
    pin.rotation.z = 0;
  };   // (a pooled model killed mid-throw)
  return {
    body: outer, face: new THREE.Group(), anim,
    deathParts: legs.map((L) => L.hip),
    deathRig: { limbs: legs.map((L) => L.hip), detach: [gaster, ...antennae], props: [{ mesh: pin, mode: 'stick' }], split: [frontBody, gaster] },
  };
}

// ------------------------------------------------------------------ mosquito
function mosquitoGeometry() {
  const black = '#18181f', white = '#f4f4f0', blood = '#b4202c', dark = '#0c0c12';
  // Arched tiger-mosquito thorax + dorsal silver-white stripe + sculpted head + proboscis + plumose antennae
  const thorax = loft([
    { z: -0.18, y: -0.02, rx: 0.15, ry: 0.15, color: black, ao: 0.85 },
    { z: 0.04, y: 0.04, rx: 0.25, ry: 0.24, top: 1.18, bot: 0.82, color: black, ao: 1.0 },
    { z: 0.24, y: 0.05, rx: 0.22, ry: 0.21, top: 1.12, bot: 0.82, color: black, ao: 0.96 },
    { z: 0.36, y: 0.02, rx: 0.11, ry: 0.11, color: dark, ao: 0.82 },
  ], 14);
  const stripe = loft([
    { z: -0.12, y: 0.18, rx: 0.03, ry: 0.025, color: white, ao: 0.95 },
    { z: 0.10, y: 0.26, rx: 0.05, ry: 0.035, color: white, ao: 1.0 },
    { z: 0.28, y: 0.21, rx: 0.03, ry: 0.025, color: white, ao: 0.95 },
  ], 8);
  const head = loft([
    { z: 0.36, y: 0.02, rx: 0.11, ry: 0.11, color: dark, ao: 0.85 },
    { z: 0.46, y: 0.02, rx: 0.15, ry: 0.15, color: dark, ao: 1.0 },
    { z: 0.56, y: 0.0, rx: 0.08, ry: 0.08, color: dark, ao: 0.9 },
  ], 12);
  const abdomen = segmentedAbdomen({ z0: -1.24, z1: -0.18, y0: -0.34, y1: -0.04, rx: 0.21, ry: 0.18, rings: 7, groove: 0.1, color: blood, bandColor: white, top: 1.0, bot: 0.9, radial: 12, arch: 0.04 });
  const proboscis = taperedLimb([V(0, -0.02, 0.56), V(0, -0.18, 0.96), V(0, -0.36, 1.35)], [0.028, 0.015, 0.005], dark, 6);
  const ant = [-1, 1].map((s) => taperedLimb([V(s * 0.05, 0.04, 0.58), V(s * 0.14, 0.08, 0.82), V(s * 0.22, 0.11, 1.02)], [0.014, 0.009, 0.004], dark, 5));
  const body = merge([thorax, stripe, head, abdomen, proboscis, ...ant]);
  const eyesGeo = merge([-1, 1].map((s) => paintWithUV(new THREE.SphereGeometry(1, 12, 10).scale(0.1, 0.1, 0.075).translate(s * 0.105, 0.06, 0.51), '#8a1a1a', 0.1)));

  // six long legs, each jointed at the hip and the knee so they can dangle and swing in flight
  const legs = [], thighs = {};   // knee - hip is the same for every leg of a side, so a side's thighs share one geometry (one draw)
  for (const s of [-1, 1]) for (const z of [0.25, 0.1, -0.05]) {
    const hip = V(s * 0.12, -0.05, z), knee = V(s * 0.55, 0.2, z + 0.15), foot = V(s * 0.8, -1.0, z + 0.3 - (0.25 - z) * 1.8);
    const shin = foot.clone().sub(knee), bands = [];
    for (let b = 0; b < 4; b++) bands.push(paintWithUV(rodGeo(shin.clone().multiplyScalar(b / 4), shin.clone().multiplyScalar((b + 1) / 4), 0.02 - b * 0.003, 0.017 - b * 0.003, 6), b % 2 ? white : black, 0.15));
    legs.push({ s, z, hip, knee: knee.clone().sub(hip), thigh: (thighs[s] ||= taperedLimb([V(0, 0, 0), knee.clone().sub(hip)], [0.03, 0.022], black, 6)), shin: merge(bands) });
  }
  const shape = new THREE.Shape().moveTo(0, 0).bezierCurveTo(0.3, 0.2, 1.1, 0.2, 1.3, 0).bezierCurveTo(1.1, -0.14, 0.3, -0.14, 0, 0);
  const wing = new THREE.ShapeGeometry(shape, 14);
  const wp = wing.attributes.position, wuv = wing.attributes.uv;
  for (let i = 0; i < wp.count; i++) wuv.setXY(i, wp.getX(i) / 1.3, (wp.getY(i) + 0.16) / 0.36);
  wing.rotateX(-Math.PI / 2).rotateY(Math.PI * 0.62);
  const wingTex = wingTexture(256, 96, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(215,230,242,0.58)'); gr.addColorStop(0.7, 'rgba(200,222,238,0.38)'); gr.addColorStop(1, 'rgba(185,205,220,0.22)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(42,42,56,0.72)'; g.lineCap = 'round';
    g.lineWidth = 3.2; g.beginPath(); g.moveTo(0, h * 0.22); g.quadraticCurveTo(w * 0.55, h * 0.08, w * 0.96, h * 0.45); g.stroke();
    g.lineWidth = 1.6;
    for (const [y1, y2] of [[0.45, 0.28], [0.48, 0.52], [0.54, 0.78]]) {
      g.beginPath(); g.moveTo(w * 0.04, h * 0.48); g.quadraticCurveTo(w * 0.45, h * y1, w * 0.92, h * y2); g.stroke();
    }
    g.lineWidth = 1.1;
    for (const x of [0.38, 0.58, 0.75]) { g.beginPath(); g.moveTo(w * x, h * 0.22); g.lineTo(w * (x + 0.04), h * 0.72); g.stroke(); }
  });
  return { body, eyes: eyesGeo, legs, wing, wingTex };
}

export function buildMosquito() {
  const G = (GEO.mosquito ||= mosquitoGeometry()), M = mats();
  if (!M.mosqWing) {
    M.mosqWing = new THREE.MeshStandardMaterial({ map: G.wingTex, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.14, depthWrite: false });
    standOut(M.mosqWing, { base: 0.28, rim: 0.5 });
  }
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.scale.setScalar(LOOK.num('mosquito-size', 0.5));   // drawn smaller than its radius (where it can be hit and bite from don't change)
  outer.add(body);
  body.add(new THREE.Mesh(G.body, M.chitin));
  const eyeMesh = new THREE.Mesh(G.eyes, M.compoundEye);
  body.add(eyeMesh);
  const legs = G.legs.map((L, i) => {
    const hip = new THREE.Group(), knee = new THREE.Group();
    hip.position.copy(L.hip);
    knee.position.copy(L.knee);
    hip.add(new THREE.Mesh(L.thigh, M.chitin), knee);
    knee.add(new THREE.Mesh(L.shin, M.chitin));
    body.add(hip);
    return { hip, knee, s: L.s, pair: i % 3, phase: i * 1.7, swing: 0, sway: 0 };   // pair 0 front, 2 hind
  });
  const wings = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.12, 0.2, 0.12);
    const w = new THREE.Group();
    w.add(new THREE.Mesh(G.wing, M.mosqWing));
    if (s > 0) w.rotation.z = Math.PI;   // the right wing is the left one turned over: it's flat, so that is its mirror, with no negative scale (FLAT_MIRROR)
    pivot.add(w);
    body.add(pivot);
    return { pivot, s };
  });
  const face = eyeGroup(body, [eyeMesh]);   // its compound eyes
  for (const L of legs) L.sp = { x: 0, v: 0 };
  let t = 0, fwd = 0, side = 0, beat = 0;
  // its bite (attack-motion "lunge", src/attack-motion.js): draws back and rears, holds quivering with the front
  // legs reaching for you, goes dead still, darts nose first stretched out; landed, it bounces back squashed and
  // bobs; missed, it overshoots and rolls, wobbling level
  const anim = (dt, e) => {
    t += dt;
    const k = 1 - Math.exp(-14 * dt);   // (quick: it banks into every little swerve)
    // how it's flying, in its own frame: forward and sideways speed (m/s)
    const ry = e.root?.rotation.y || 0, v = e.vel;
    const vf = v ? v.x * Math.sin(ry) + v.z * Math.cos(ry) : 0, vs = v ? v.x * Math.cos(ry) - v.z * Math.sin(ry) : 0;
    fwd += (vf - fwd) * k; side += (vs - side) * k;
    const A = e.atk, ph = A ? A.phase : 'idle';
    let back = 0, rear = 0, reach = 0, dart = 0, len = 1, roll = 0, shake = 0, still = 0;
    if (ph === 'build') {
      const c = coil(A.k, A.style.hold, A.style.over) * A.vary;
      back = -0.3 * c; rear = 0.35 * c; reach = Math.min(1, c);
      if (lockBeat(A)) rear -= 0.12;             // the lock: its head dips at you
      still = A.still ? 1 : 0;
      shake = (1 - still) * quiver(A.k, A.t, e.phase) * A.quiet;
    } else if (ph === 'swing') {
      const s = snap(Math.min(1, A.pt / A.style.strike), A.tier.over);
      back = -0.3 * A.vary * (1 - s) + 0.1 * s; rear = 0.35 * A.vary * (1 - s) + 0.25 * s; reach = 1 - s; dart = 1;
      len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * Math.min(1, s);
      still = 1;
    } else if (ph === 'recoil') {
      const b = settle(A.k, A.style.bounces, A.style.damp) * Math.min(1, A.pt / 0.05);
      if (A.hit) { back = -0.5 * b; len = 1 - 0.2 * Math.max(0, b); rear = -0.2 * b; }   // knocked back off you, squashed
      else { back = 0.2 * b; roll = A.side * 0.44 * b; rear = -0.15 * b; }               // carried on past, rolling
    }
    // wings: a real mosquito beats them ~600 times a second, far past any frame rate, so each frame catches them
    // somewhere new in the stroke (the golden angle on from the last, so they never seem to flap slowly): a buzzing
    // blur, as on film. A figure-of-eight with the pitch twisting through the stroke; a wider stroke drawing back to bite
    beat += 2.39996 * Math.min(2, Math.round(dt * 60) || 1);
    const sb = Math.sin(beat), cb = Math.cos(beat), amp = 1 + reach * 0.25;
    for (const W of wings) {
      W.pivot.rotation.set(cb * 0.24, W.s * cb * 0.32 * amp, W.s * (0.25 + sb * 0.6 * amp * (1 - 0.85 * (e?.entryK || 0))));
    }
    // legs: hanging long under it, each swinging on its own like a pendulum (a spring, so they swing through
    // when it stops short), swept back by its speed and flung out sideways in a turn; the hind pair held up behind
    // (as mosquitoes do). Drawing back to bite the front legs reach for you; darting, they all stream behind.
    const trail = THREE.MathUtils.clamp(fwd * 1.2, -0.4, 0.9) * (1 - dart) + dart * 1.1;
    const free = (1 - reach * 0.6) * (1 - still);
    for (const L of legs) {
      const want = trail * (L.pair === 0 ? 0.7 : 1) + (L.pair === 2 ? 0.55 : L.pair === 1 ? 0.15 : -0.1) - reach * (L.pair === 0 ? 0.9 : L.pair === 1 ? 0.3 : -0.2);
      spring(L.sp, want, 0.07 + 0.02 * L.pair, 2.2, dt);              // the legs lag behind the body, hind last
      L.sway += (THREE.MathUtils.clamp(-side * 1.5, -0.5, 0.5) - L.sway) * (1 - Math.exp(-4 * dt));
      L.hip.rotation.x = L.sp.x + Math.sin(t * 2.6 + L.phase) * 0.12 * free;
      L.hip.rotation.z = L.sway * 0.6 + Math.sin(t * 2.1 + L.phase * 1.3) * 0.08 * free + L.s * reach * 0.15;
      L.knee.rotation.x = Math.sin(t * 3.4 + L.phase) * 0.18 * free + (L.pair === 2 ? 0.25 : 0) + reach * (L.pair === 0 ? -0.35 : 0.1);
    }
    // the body: a hovering bob, nose down into its speed, banked into turns; then the bite's own pose
    const calm = Math.max(reach, dart);
    body.position.y = (Math.sin(t * 4 + e.phase) * 0.08 + Math.sin(t * 23 + e.phase * 2) * 0.03) * (1 - calm);   // a slow bob with a quick tremble on it
    body.position.z = back;
    body.position.y -= 0.46 * (e?.entryK || 0);
    body.rotation.x = -0.15 + THREE.MathUtils.clamp(fwd * 0.5, -0.2, 0.35) * (1 - calm) - rear + shake * 0.06;
    body.rotation.z = THREE.MathUtils.clamp(side * 0.9, -0.45, 0.45) * (1 - calm) + roll + shake * 0.04;
    stretch(body, len);
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = 0; fwd = 0; side = 0; beat = 0; legs.forEach(L => { L.sp.x = 0; L.sp.v = 0; L.sway = 0; }); stretch(body, 1); body.position.set(0, 0, 0); restEyes(face); };   // (a pooled model killed mid-bite)
  return { body: outer, face: new THREE.Group(), anim, deathRig: { limbs: legs.map((L) => L.hip), detach: wings.map((W) => W.pivot), eyes: face } };
}

// ------------------------------------------------------------------ spotted lanternfly
// The adult planthopper, in detail: a tent of pinkish-tan forewings with black spots and a
// black-and-grey brick pattern at the tips, over red hindwings (black spots, a white band, a
// black edge) that only show when it opens up to leap. A black head with a short beak and red
// antennae, a yellow abdomen banded black, and six black legs, the back pair long for jumping.
// It crawls with a tripod gait; to attack it crouches, then springs high, wings flared, and
// slams down. About 2.6 radii long.
export function wingTexture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function seeded(seed) { let s = seed; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 >>> 0) / 4294967296); }

// a wing outline from its base (0, 0) back to the tip at (len, 0), `width` across at its widest;
// laid flat with the base at the origin, pointing back (-z), spreading out to +x. UVs run base->tip
function wingGeometry(len, width, tipRound, segs = 48) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(len * 0.3, -0.02, len * 0.75, -0.03, len * (1 - tipRound * 0.5), 0);   // the inner edge along the back
  s.bezierCurveTo(len * 1.02, width * 0.15, len * 1.02, width * 0.75, len * (1 - tipRound), width * 0.95);   // the round tip
  s.bezierCurveTo(len * 0.6, width * 1.05, len * 0.25, width * 0.85, 0.02, width * 0.25);   // the outer edge back to the base
  s.closePath();
  const g = new THREE.ShapeGeometry(s, segs);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getY(i);
    uv.setXY(i, u / len, v / width);
    // a gentle curve across the wing, like a real one draped over the body
    p.setXYZ(i, v, -Math.pow(v / width, 2) * width * 0.18 + Math.sin((u / len) * Math.PI) * 0.04, -u);
  }
  g.computeVertexNormals();
  return g;
}

function lanternflyParts() {
  const black = '#16141a', dark = '#2a2228', yellow = '#e6b81e', red = '#c8202a', spineCol = '#3a3036';
  const thorax = loft([
    { z: 0.02, y: 0.40, rx: 0.28, ry: 0.22, color: dark, ao: 0.85 },
    { z: 0.28, y: 0.44, rx: 0.35, ry: 0.27, top: 1.15, bot: 0.8, color: '#382e34', ao: 1.0 },
    { z: 0.56, y: 0.43, rx: 0.32, ry: 0.24, top: 1.1, bot: 0.8, color: dark, ao: 0.96 },
    { z: 0.72, y: 0.41, rx: 0.22, ry: 0.19, color: black, ao: 0.88 },
    { z: 0.88, y: 0.39, rx: 0.21, ry: 0.18, color: black, ao: 0.95 },
    { z: 0.98, y: 0.35, rx: 0.10, ry: 0.10, color: black, ao: 0.88 },
  ], 14);
  const abdomen = segmentedAbdomen({ z0: -1.08, z1: 0.04, y0: 0.28, y1: 0.38, rx: 0.31, ry: 0.24, rings: 7, groove: 0.1, color: yellow, bandColor: black, top: 1.0, bot: 0.82, radial: 12 });
  const beak = taperedLimb([V(0, 0.30, 0.92), V(0, 0.05, 0.98)], [0.035, 0.014], black, 6);
  const ants = [-1, 1].map((s) => taperedLimb([V(s * 0.1, 0.48, 0.96), V(s * 0.2, 0.58, 1.12)], [0.034, 0.026], red, 6));
  const body = merge([thorax, abdomen, beak, ...ants]);
  const eyesGeo = merge([-1, 1].map((s) => paintWithUV(new THREE.SphereGeometry(1, 12, 10).scale(0.075, 0.075, 0.055).translate(s * 0.175, 0.46, 0.88), '#5a2a2a', 0.1)));

  // Shared 2-bone leg segments along +X (femur L1=0.45, tibia+foot L2=0.64)
  const femur = taperedLimb([V(0, 0, 0), V(0.22, 0.015, 0), V(0.45, 0, 0)], [0.055, 0.06, 0.042], black, 6);
  const tibia = merge([
    taperedLimb([V(0, 0, 0), V(0.50, 0, 0), V(0.64, -0.02, 0)], [0.04, 0.024, 0.014], spineCol, 6),
    paintWithUV(rodGeo(V(0.18, 0, 0), V(0.23, -0.07, 0.02), 0.014, 0.003, 4), spineCol),
    paintWithUV(rodGeo(V(0.34, 0, 0), V(0.39, -0.07, 0.02), 0.013, 0.003, 4), spineCol),
  ]);

  // wing paintings (high resolution): u runs base -> tip, v the inner edge -> the outer edge
  const R = seeded(7);
  const fore = wingTexture(1024, 384, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#cdb6a6'); grad.addColorStop(0.6, '#bfa797'); grad.addColorStop(1, '#a8907f');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(60,40,40,.35)'; g.lineWidth = 2;
    for (let k = 1; k < 7; k++) { g.beginPath(); g.moveTo(0, h * k / 7); g.bezierCurveTo(w * 0.3, h * (k / 7 + 0.03), w * 0.5, h * (k / 7 - 0.02), w * 0.62, h * k / 7); g.stroke(); }
    g.fillStyle = '#121014';
    for (let k = 0; k < 16; k++) { const x = (0.06 + R() * 0.52) * w, y = (0.12 + R() * 0.76) * h, r = (0.022 + R() * 0.02) * w; g.beginPath(); g.ellipse(x, y, r, r * (0.8 + R() * 0.3), R() * 3, 0, 7); g.fill(); }
    const x0 = 0.63 * w;
    g.fillStyle = '#141216'; g.fillRect(x0, 0, w - x0, h);
    for (let row = 0; row < 7; row++) for (let col = 0; col < 9; col++) {
      const cw = (w - x0) / 8.5, ch = h / 7, x = x0 + col * cw + (row % 2 ? cw / 2 : 0) + 3, y = row * ch + 3;
      if (x > w) continue;
      g.fillStyle = R() < 0.5 ? '#6e625a' : '#857870';
      g.beginPath(); g.roundRect(x, y, cw - 7, ch - 7, 6); g.fill();
    }
    const fade = g.createLinearGradient(x0 - 30, 0, x0 + 20, 0);
    fade.addColorStop(0, 'rgba(18,16,20,0)'); fade.addColorStop(1, 'rgba(18,16,20,1)');
    g.fillStyle = fade; g.fillRect(x0 - 30, 0, 50, h);
  });
  const hind = wingTexture(1024, 384, (g, w, h) => {
    g.fillStyle = '#d01e2a'; g.fillRect(0, 0, w * 0.56, h);
    const shade = g.createLinearGradient(0, 0, w * 0.56, 0); shade.addColorStop(0, 'rgba(120,0,10,.35)'); shade.addColorStop(1, 'rgba(255,60,60,0)');
    g.fillStyle = shade; g.fillRect(0, 0, w * 0.56, h);
    g.fillStyle = '#121014';
    for (let k = 0; k < 8; k++) { const x = (0.08 + R() * 0.4) * w, y = (0.15 + R() * 0.7) * h, r = (0.03 + R() * 0.022) * w; g.beginPath(); g.ellipse(x, y, r, r, 0, 0, 7); g.fill(); }
    g.fillStyle = '#f1ede4'; g.fillRect(w * 0.56, 0, w * 0.12, h);
    g.fillStyle = '#121014'; g.fillRect(w * 0.68, 0, w * 0.32, h);
  });
  return { body, eyes: eyesGeo, femur, tibia, foreGeo: wingGeometry(1.95, 0.62, 0.25), hindGeo: wingGeometry(1.35, 0.8, 0.4), fore, hind };
}

const LF_LEGS = [
  { z: 0.54, rx: 0.72, rz: 0.82 },
  { z: 0.32, rx: 0.82, rz: 0.22 },
  { z: 0.10, rx: 0.86, rz: -0.62 },
];
export function buildLanternfly() {
  const G = (GEO.lanternfly ||= lanternflyParts()), M = mats();
  const wingMat = (map) => {
    const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.05 });
    standOut(m, { base: 0.25, rim: 0.6 });
    return m;
  };
  M.lfFore ||= wingMat(G.fore);
  M.lfHind ||= wingMat(G.hind);
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  body.add(new THREE.Mesh(G.body, M.chitin));
  const eyeMesh = new THREE.Mesh(G.eyes, M.compoundEye);
  body.add(eyeMesh);
  const legs = [];
  for (const s of [-1, 1]) LF_LEGS.forEach((P, i) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.18, 0.34, P.z);
    const swing = new THREE.Group(); hip.add(swing);
    const femur = new THREE.Group(); swing.add(femur);
    femur.add(new THREE.Mesh(G.femur, M.chitin));
    const knee = new THREE.Group(); knee.position.x = 0.45; femur.add(knee);
    knee.add(new THREE.Mesh(G.tibia, M.chitin));
    body.add(hip);
    legs.push({ hip, swing, femur, knee, L1: 0.45, L2: 0.64, restX: s * P.rx, restZ: P.rz, group: (i + (s > 0 ? 1 : 0)) % 2, pair: i, s });
  });
  const gait = new GaitRig(legs, { stride: 0.46, stepH: 0.22, stepDur: 0.13 });

  // wings hinge at the shoulders; at rest they make a roof over the back, the hindwings tucked under
  const wing = (geo, mat, s, y) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.06, y, 0.55);
    const m = new THREE.Mesh(geo, mat);
    m.scale.x = s;
    pivot.add(m);
    body.add(pivot);
    return { pivot, s };
  };
  const hindW = [-1, 1].map((s) => wing(G.hindGeo, M.lfHind, s, 0.6));
  const foreW = [-1, 1].map((s) => wing(G.foreGeo, M.lfFore, s, 0.66));
  const face = eyeGroup(body, [eyeMesh]);   // its compound eyes

  let t = 0, k = 0;
  // its pounce (attack-motion "pounce", src/attack-motion.js): crouches deep and holds, flicks its forewings open
  // to flash the red as its spot locks, dips once more, then springs off stretched, wings flared and beating,
  // hangs with its legs trailing and swings them forward, nose down, to land. It hits the floor squashed and
  // bounces twice, its legs splayed then gathered, its wings folding late (hind first). Landed on you, it shakes
  // itself off; missed, it looks round for you. It squares up for the last of its rest.
  const anim = (dt, e) => {
    t += dt;
    const speed = Math.hypot(e.vel.x, e.vel.z);
    k += (Math.min(1, speed * 7) - k) * (1 - Math.exp(-8 * dt));
    const A = e.atk, ph = A ? A.phase : 'idle', S = THREE.MathUtils.smoothstep;
    let crouch = 0, fore = 0, hind = 0, beat = 0, trail = 0, ahead = 0, nose = 0, squash = 0, len = 1, splay = 0, turn = 0, roll = 0;
    if (ph === 'build') {
      crouch = coil(A.k, A.style.hold, A.style.over) * A.vary + (A.still ? 0.35 : 0);   // the last 0.1 s: a second, deeper dip
      if (lockBeat(A)) fore = 0.6;                                                      // the lock: a flash of red
      roll = (A.still ? 0 : quiver(A.k, A.t, e.phase)) * 0.04 * A.quiet;
    } else if (ph === 'swing') {
      const down = S(A.k, 0.45, 0.85);           // through the leap: up with its legs trailing, then legs forward to land
      fore = hind = 1; beat = 1; trail = 1 - down; ahead = down;
      nose = -0.35 * (1 - down) + 0.3 * down;
      len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * Math.max(0, 1 - A.pt / 0.1);   // launched stretched
    } else if (ph === 'recoil') {
      const p = A.pt;
      squash = 0.2 * settle(Math.min(1, p / 0.4), A.style.bounces, A.style.damp);
      hind = 1 - S(p, 0.3, 0.5); fore = 1 - S(p, 0.4, 0.6); beat = fore * 0.5;     // the wings fold late, hind first
      splay = heavy(Math.min(1, p / 0.5));
      if (A.hit) roll = Math.sin((p - 0.5) * 50) * 0.15 * (p > 0.5 && p < 0.75 ? (0.75 - p) * 4 : 0);   // shakes itself off
      else turn = A.side * 0.35 * Math.sin(Math.PI * S(p, 0.25, 0.75));                                   // where did you go?
    }
    const walk = 1 - Math.min(1, crouch + fore);
    const step = t * (4 + 14 * k);
    const bodyY = Math.abs(Math.sin(step)) * 0.02 * k * walk - crouch * 0.14 - squash * 0.1;
    body.position.y = bodyY;
    body.rotation.set(-crouch * 0.18 + nose, turn, Math.sin(step * 0.5) * 0.03 * k * walk + roll);
    if (squash) { const y = 1 - squash, w = 1 / Math.sqrt(y); body.scale.set(w, y, w); } else stretch(body, len);
    if (trail > 0.05 || ahead > 0.05) {
      gait.reset();
      for (const L of legs) {
        L.swing.rotation.y = L.s * (trail * 0.7 - ahead * 0.55) + (L.s < 0 ? Math.PI : 0);
        L.femur.rotation.z = -0.35 * trail + 0.3 * ahead;
        L.knee.rotation.z = -0.7 * trail - 0.5 * ahead;
      }
    } else {
      gait.update(dt, e, { bodyY, bend: crouch * 0.7 + splay * 0.5, trigPhase: step, trigAmp: k * walk });
    }
    // wings: a roof at rest, lifted a little in the crouch, flared and beating mid-leap to flash the red
    const flap = beat * Math.sin(t * 38) * 0.35;
    for (const W of foreW) W.pivot.rotation.set(0, W.s * (0.04 + fore * 0.5), W.s * (-0.62 + crouch * 0.2 + fore * 1.5 + flap + 0.34 * (e?.entryK || 0)));
    for (const W of hindW) W.pivot.rotation.set(0, W.s * (0.02 + hind * 0.9), W.s * (-0.72 + crouch * 0.15 + hind * 1.45 - flap));
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = 0; k = 0; gait.reset(); stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); restEyes(face); };
  return {
    body: outer, face: new THREE.Group(), anim,
    deathRig: { limbs: legs.map((L) => L.hip), detach: [...hindW, ...foreW].map((w) => ({ mesh: w.pivot, mode: 'flutter' })), eyes: face },
  };
}

// ------------------------------------------------------------------ giant house spider
// After a giant house spider: a glossy brown carapace with dark marks radiating from a pale
// middle stripe, a big mottled tan-and-black abdomen, dark hairy chelicerae with fangs, a cluster
// of eyes, pedipalps, and eight long, hairy, banded legs (the front and back pairs longest).
// It walks with a real spider's gait: two alternating sets of four legs (front left, second
// right, third left, back right, then the others), each leg lifting at the hip and folding at
// the knee as it swings forward. To shoot it rears up, front legs raised and the abdomen tipped
// up, then flicks a web ball at you. About 2.4 radii long, legs spanning about 5.
function spiderTexture(paint, w = 512, h = 256) { return wingTexture(w, h, paint); }

function spiderParts() {
  const R = seeded(11), dark = '#1e120c', leg = '#2e1a10', legDark = '#120a06', hair = '#0a0604';
  // the carapace (u around, v from the top down): warm brown, dark marks radiating down from the
  // middle, a pale stripe front to back, a pale rim low on the sides
  const carapace = spiderTexture((g, w, h) => {
    g.fillStyle = '#5e3820'; g.fillRect(0, 0, w, h);
    const rim = g.createLinearGradient(0, h * 0.35, 0, h * 0.6); rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(150,100,60,.8)');
    g.fillStyle = rim; g.fillRect(0, h * 0.35, w, h * 0.3);
    g.strokeStyle = 'rgba(40,20,10,.85)'; g.lineCap = 'round';
    for (let k = 0; k < 10; k++) { const x = (k + 0.5) / 10 * w; g.lineWidth = 10 + R() * 8; g.beginPath(); g.moveTo(x, h * 0.08); g.lineTo(x + (R() - 0.5) * 20, h * 0.42); g.stroke(); }
    g.fillStyle = 'rgba(200,150,95,.9)';                        // the pale middle stripe (front and back are u = 0.25 / 0.75)
    for (const u of [0.25, 0.75]) { g.beginPath(); g.ellipse(u * w, h * 0.12, 16, h * 0.14, 0, 0, 7); g.fill(); }
    g.fillStyle = '#2a160c'; g.beginPath(); g.ellipse(w / 2, 0, w, h * 0.06, 0, 0, 7); g.fill();   // the dark top
  });
  // the abdomen: tan with dark blotches, a dark chevron band down the back, darker underneath
  const abdomen = spiderTexture((g, w, h) => {
    g.fillStyle = '#3a2416'; g.fillRect(0, 0, w, h);             // dark brown, blotched tan like the real thing
    for (let k = 0; k < 160; k++) {
      const x = R() * w, y = R() * h * 0.8, r = 4 + R() * 15;
      g.fillStyle = R() < 0.6 ? 'rgba(176,138,88,.85)' : 'rgba(18,10,6,.85)';
      g.beginPath(); g.ellipse(x, y, r, r * (0.5 + R() * 0.6), R() * 3, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(12,7,4,.8)';                            // chevrons along the back (u = 0.75 faces up/back)
    for (let k = 0; k < 6; k++) { const y = h * (0.12 + k * 0.1), x = w * 0.75; g.beginPath(); g.moveTo(x - 40, y); g.lineTo(x, y + 22); g.lineTo(x + 40, y); g.lineTo(x, y + 10); g.closePath(); g.fill(); }
    const under = g.createLinearGradient(0, h * 0.65, 0, h); under.addColorStop(0, 'rgba(30,18,10,0)'); under.addColorStop(1, 'rgba(30,18,10,.95)');
    g.fillStyle = under; g.fillRect(0, h * 0.65, w, h * 0.35);
  });
  // hairs: fine dark spines sticking out of a part, merged in with it
  const hairs = (n, center, radius, len, spread = 1) => {
    const out = [];
    for (let k = 0; k < n; k++) {
      const d = new THREE.Vector3(R() - 0.5, R() * spread, R() - 0.5).normalize();
      const a = center.clone().add(d.clone().multiply(radius));
      out.push(rod(a, a.clone().addScaledVector(d, len * (0.6 + R() * 0.6)), 0.008, 0.002, hair));
    }
    return out;
  };
  const head = [
    // the stalk to the abdomen
    rod(V(0, 0.58, -0.12), V(0, 0.62, -0.3), 0.1, 0.1, dark),
    // chelicerae: two dark, hairy jaws hanging below the front, glossy fangs at their tips
    ...[-1, 1].flatMap((s) => [
      ellipsoid(0.12, 0.2, 0.12, V(s * 0.1, 0.42, 0.72), '#1c100a', 18),
      rod(V(s * 0.1, 0.24, 0.76), V(s * 0.05, 0.16, 0.72), 0.03, 0.006, '#0a0604'),
      ...hairs(10, V(s * 0.1, 0.44, 0.74), V(0.1, 0.16, 0.1), 0.08),
    ]),
    // the eye cluster on the front of the carapace: six small glossy black eyes around the big pair
    ...[[-0.13, 0.84, 0.62], [0.13, 0.84, 0.62], [-0.2, 0.8, 0.56], [0.2, 0.8, 0.56], [-0.07, 0.88, 0.58], [0.07, 0.88, 0.58]].map(([x, y, z]) => ellipsoid(0.035, 0.035, 0.03, V(x, y, z), '#050304', 10)),
    // spinnerets at the tip of the abdomen
    rod(V(-0.05, 0.62, -1.38), V(-0.07, 0.6, -1.5), 0.04, 0.02, dark),
    rod(V(0.05, 0.62, -1.38), V(0.07, 0.6, -1.5), 0.04, 0.02, dark),
    ...hairs(26, V(0, 0.62, 0.25), V(0.42, 0.22, 0.52), 0.06, 1.2),       // bristles on the carapace
    ...hairs(60, V(0, 0.72, -0.78), V(0.48, 0.44, 0.7), 0.07, 1.2),       // and the abdomen
  ];
  // a leg segment along +x, `len` long, tapering with a swell at each joint, a darker band at its end and bristles
  const segment = (len, r0, r1, nHair) => {
    const parts = [
      smoothLimb(V(0, 0, 0), V(len, 0, 0), r0, r1, leg),
      smoothLimb(V(len * 0.82, 0, 0), V(len, 0, 0), r1 * 1.08, r1 * 1.05, legDark),
    ];
    for (let k = 0; k < nHair; k++) {
      const x = len * (0.1 + R() * 0.85), a = R() * Math.PI * 2, d = V(0.35, Math.cos(a), Math.sin(a)).normalize();
      const at = V(x, Math.cos(a) * r0 * 0.9, Math.sin(a) * r0 * 0.9);
      parts.push(rod(at, at.clone().addScaledVector(d, 0.06 + R() * 0.05), 0.006, 0.0015, hair));
    }
    return merge(parts);
  };
  // the four leg pairs: [angle from straight ahead, length scale]; front and back pairs longest
  const pairs = [[38, 1.18], [72, 1.0], [108, 0.92], [142, 1.12]];
  // every pair shares one femur, tibia and tarsus at length scale 1 (buildSpider stretches each along x by
  // the pair's scale), so a spider's legs are 3 draws, not 12; then roll past the bristles the other three
  // pairs once took from the stream, so the palps' bristles stay where they were
  const seg = { femur: segment(0.75, 0.065, 0.05, 14), tibia: segment(0.85, 0.05, 0.035, 16), tarsus: segment(0.75, 0.034, 0.015, 10) };
  for (let k = 0; k < (pairs.length - 1) * (14 + 16 + 10) * 3; k++) R();
  const legs = pairs.map(([deg, sc]) => ({ deg, sc, ...seg }));
  const palp = merge([rod(V(0, 0, 0), V(0.18, 0.12, 0.2), 0.04, 0.035, leg), rod(V(0.18, 0.12, 0.2), V(0.2, -0.12, 0.38), 0.035, 0.03, legDark), ...hairs(8, V(0.18, 0.05, 0.25), V(0.04, 0.1, 0.06), 0.06)]);
  return {
    head: merge(head), palp, legs, carapace, abdomen,
    // the carapace: a pear-shaped shield, narrower at the head which rises in front, the dip of the fovea in the
    // middle and faint grooves running out from it, flat underneath (sculpted from the sphere, so the paint stays)
    carapaceGeo: sculpt(shellGrid(48, 32), (p) => {
      const head = THREE.MathUtils.smoothstep(p.z, 0.1, 1);
      p.x *= 1 - 0.28 * head + 0.06 * bump(p.z * p.z, 0.5);
      if (p.y > 0) {
        p.y *= 0.82 + 0.3 * head;
        p.y -= 0.16 * bump(p.x * p.x + (p.z + 0.12) ** 2, 0.18);                                   // the fovea
        p.y -= 0.035 * Math.max(0, Math.cos(8 * Math.atan2(p.x, p.z + 0.12))) * (1 - head) * p.y;   // grooves out from it
      } else p.y *= 0.55;
    }).scale(0.42, 0.22, 0.5).translate(0, 0.62, 0.25),
    // the abdomen: an egg, fullest behind the middle, tapering to the spinnerets and in to the waist, a soft ridge down the back
    abdomenGeo: sculpt(shellGrid(48, 32), (p) => {
      const tail = THREE.MathUtils.smoothstep(-p.z, 0.3, 1), waist = THREE.MathUtils.smoothstep(p.z, 0.55, 1);
      const k = (1 - 0.3 * tail) * (1 - 0.25 * waist) * (1 + 0.06 * bump((p.z + 0.15) ** 2, 0.4));
      p.x *= k; p.y *= k;
      if (p.y > 0) p.y += 0.05 * bump(p.x * p.x, 0.18) * (1 - tail);
      else p.y *= 0.82;
    }).scale(0.48, 0.42, 0.7).translate(0, 0.72, -0.78),
  };
}

export function buildSpider() {
  const G = (GEO.spider ||= spiderParts()), M = mats(), low = isLowGfx();
  const skin = (map, rough) => {
    const m = new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: 0.05, ...(low ? {} : { normalMap: bugNormalMap('velvet', 3), normalScale: new THREE.Vector2(0.35, 0.35) }) });
    standOut(m, { base: 0.25, rim: 0.7 });
    return m;
  };
  M.spCarapace ||= skin(G.carapace, 0.3);
  M.spAbdomen ||= skin(G.abdomen, 0.55);
  // the legs and head: dark brown and a little glossy, with less of the other bugs' glow so they stay dark
  // (thin legs are nearly all rim, so a big rim light would wash them tan)
  if (!M.spLeg) { M.spLeg = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05 }); standOut(M.spLeg, { base: 0.06, rim: 0.16, sheen: 0.24 }); }
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  const front = new THREE.Group();                 // the carapace end: everything pitches about the waist
  front.position.set(0, 0.6, -0.2);
  body.add(front);
  const rear = new THREE.Group();                  // the abdomen tips up separately when it shoots and lags in turns
  rear.position.set(0, 0.62, -0.25);
  body.add(rear);
  const add = (parent, geo, mat, at) => { const m = new THREE.Mesh(geo, mat); if (at) m.position.copy(at); parent.add(m); return m; };
  add(front, G.carapaceGeo, M.spCarapace, V(0, -0.6, 0.2)).name = 'carapace';
  add(front, G.head, M.spLeg, V(0, -0.6, 0.2));
  add(rear, G.abdomenGeo, M.spAbdomen, V(0, -0.62, 0.25)).name = 'abdomen';
  const face = eyeGroup(front);   // (its eyes are modelled in the carapace)
  const palps = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.12, -0.12, 0.85); p.scale.x = s; add(p, G.palp, M.spLeg); front.add(p); return p; });

  // legs: hip -> swing (body-space yaw) -> femur -> knee -> tibia -> ankle -> tarsus
  const legs = [];
  G.legs.forEach((P, pair) => {
    for (const s of [-1, 1]) {
      const a = THREE.MathUtils.degToRad(P.deg);
      const hx = s * 0.34 * Math.sin(a), hz = 0.25 + 0.4 * Math.cos(a);
      const hip = new THREE.Group();
      hip.position.set(hx, -0.04, hz + 0.2);       // inside `front` (at y=0.6, z=-0.2)
      front.add(hip);
      const swing = new THREE.Group(); hip.add(swing);
      const femur = new THREE.Group(); swing.add(femur);
      add(femur, P.femur, M.spLeg).scale.x = P.sc;
      const knee = new THREE.Group(); knee.position.x = 0.75 * P.sc; femur.add(knee);
      add(knee, P.tibia, M.spLeg).scale.x = P.sc;
      const ankle = new THREE.Group(); ankle.position.x = 0.85 * P.sc; knee.add(ankle);
      add(ankle, P.tarsus, M.spLeg).scale.x = P.sc;
      // rest foot position on the floor (y=0) in body-local radius units
      const reach = 1.42 * P.sc;
      const restX = hx + s * reach * Math.sin(a), restZ = hz + reach * Math.cos(a);
      // two alternating sets of four: front left, second right, third left, back right
      const group = (pair % 2 === 0) === (s < 0) ? 0 : 1;
      legs.push({ s, pair, hip, swing, femur, knee, ankle, hx, hy: 0.56, hz, L1: 0.75 * P.sc, L2: 1.38 * P.sc, ankleRest: -0.32, restX, restZ, group });
    }
  });
  const gait = new GaitRig(legs, { stride: 0.65, stepH: 0.34, stepDur: 0.14 });

  const frontUp = { x: 0, v: 0 }, spread = { x: 0, v: 0 }, waistYaw = { x: 0, v: 0 };
  let t = 0, k = 0, drum = 0;
  let _rearUp = 0, probe = 0;
  const raiseFn = (L) => (L.pair === 0 ? frontUp.x + probe * (L.s > 0 ? 0.29 : 0.14) : L.pair === 1 ? _rearUp * 0.22 : 0);
  const spreadFn = (L) => (L.pair === 0 ? L.s * spread.x * 0.35 : 0);
  // its web lob (attack-motion "throw", src/attack-motion.js): rears in a quarter second with a small overshoot,
  // front legs high and the abdomen tucked, palps drumming; the front legs spread as the aim locks; then they
  // flick down and forward as the abdomen whips round to aim and the web goes; it rocks back, its knees bending
  // to take it, and settles, the front legs coming down last
  const anim = (dt, e) => {
    t += dt;
    const speed = Math.hypot(e.vel.x, e.vel.z);
    k += (Math.min(1, speed * 7) - k) * (1 - Math.exp(-8 * dt));
    const A = e.atk, ph = A ? A.phase : 'idle';
    let rearUp = 0, flick = 0, rock = 0, bend = 0, len = 1, shake = 0, dip = 0, bell = 0, rk = 1;
    if (ph === 'build') {
      rearUp = coil(A.k, A.style.hold, A.style.over) * A.vary;
      dip = lockBeat(A) ? 1 : 0;
      shake = A.still ? 0 : quiver(A.k, A.t, e.phase) * A.quiet;
    } else if (ph === 'swing') {
      const s = snap(Math.min(1, A.pt / A.style.strike), A.tier.over);
      rearUp = A.vary * Math.max(0, 1 - s); flick = s; rock = s;
      len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * Math.min(1, s);
    } else if (ph === 'recoil') {
      const u = Math.min(1, A.k / A.tier.end); rk = knobs().recoilKick;
      flick = rock = (1 + A.tier.over) * recoilKick(u, 1.1 * rk);   // slams backward into haunches, then springs cleanly home
      bell = recoilBell(u);
      bend = 1.25 * bell + (1 - u) * 0.35;                          // deep 8-leg knee compression to absorb the lob
      len = 1 - A.tier.squash * bell;
    }
    _rearUp = rearUp;
    drum += dt * (6 + 14 * rearUp);
    // standing between its bursts (or noticing you) its front legs lift and feel ahead, one then the other
    const feel = ph === 'idle' && (e.resting || e.noticeT > 0) ? 0.5 + 0.5 * Math.sin(t * LOOK.num('spider-feel-rate', 5) + e.phase) : 0;
    spring(frontUp, ph === 'build' || !A ? 0.55 * rearUp + LOOK.num('spider-feel', 0.3) * feel : -0.32 * flick + 0.38 * bell * rk, 0.07, 2.2, dt);
    spring(spread, dip + bell * 1.15 * rk, 0.05, 1.9, dt);
    const step = t * (3 + 11 * k) + e.phase;
    const bodyY = Math.abs(Math.sin(step)) * 0.02 * k * (A?.still ? 0 : 1) - bend * 0.09;
    // the body: nose up and drawn back when it rears, slings forward then kicks hard back into its haunches
    body.position.set(shake * 0.02, bodyY, -0.14 * rearUp + 0.24 * rock);
    body.rotation.z = shake * 0.04 + (A ? A.side : 1) * bell * 0.20 * rk;
    stretch(body, len);
    probe = e?.entryK || 0;
    gait.update(dt, e, { bodyY, bend, skidZ: -rock * 0.28, trigPhase: step, trigAmp: k, raiseFn, spreadFn });
    spring(waistYaw, -gait.turnRate * 0.06 + (A ? A.side : 1) * bell * 0.32 * rk, 0.08, 2.0, dt);
    front.rotation.x = -rearUp * 0.16 + rock * 0.16 - bell * 0.24 * rk + dip * 0.05;
    rear.rotation.set(-rearUp * 0.35 - flick * 0.36 + bell * 0.48 * rk, waistYaw.x, 0);   // abdomen whips back & rebounds high
    for (const p of palps) p.rotation.x = Math.sin(drum + e.phase) * 0.15 + rearUp * -0.4 - bell * 0.55 * rk;
    if (A) eyes(face, A);
  };
  anim.reset = () => {
    t = 0; k = 0; drum = 0; gait.reset();
    frontUp.x = frontUp.v = spread.x = spread.v = waistYaw.x = waistYaw.v = 0;
    rear.rotation.set(0, 0, 0);
    stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0);
    restEyes(face);
  };   // (a pooled model killed mid-throw)
  return { body: outer, face: new THREE.Group(), anim, deathRig: { limbs: legs.map((L) => L.hip), detach: [rear], split: [front, rear], eyes: face } };
}

// ------------------------------------------------------------------ house fly
// A common house fly: a bristly black thorax dusted grey, a big pair of glossy red-brown
// compound eyes, a sponge-tipped proboscis, a short dark abdomen with tan sides, two clear
// amber-veined wings and six spiny reddish-brown legs. It flies with its wings a blur and its
// legs dangling; to attack it hangs beside you rubbing its front legs, draws its head back, then
// shoots its straw of a mouth out at you (the proboscis telescopes to several times its length).
// About 2.4 radii long.
function flyParts() {
  const R = seeded(29), hair = '#070606', leg = '#4e1c10', legDark = '#220a06';
  const hairs = (n, center, radius, len, up = 0.6) => {
    const out = [];
    for (let k = 0; k < n; k++) {
      const d = new THREE.Vector3(R() - 0.5, R() * up + (1 - up) * (R() - 0.5), R() - 0.5).normalize();
      const a = center.clone().add(d.clone().multiply(radius));
      out.push(rod(a, a.clone().addScaledVector(d, len * (0.5 + R() * 0.8)), 0.009, 0.002, hair));
    }
    return out;
  };
  // the thorax: black, dusted grey, with the house fly's dark stripes down the back (front u = 0.25)
  const thorax = wingTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#16161a'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${120 + R() * 60 | 0},${120 + R() * 60 | 0},${125 + R() * 60 | 0},${0.15 + R() * 0.25})`; g.fillRect(R() * w, R() * h * 0.7, 1.5, 1.5); }
    g.fillStyle = 'rgba(95,95,104,.55)';                         // grey bands between the dark stripes
    for (const u of [0.25, 0.75]) for (const off of [-0.07, 0.07]) { g.beginPath(); g.ellipse((u + off) * w, h * 0.22, 6, h * 0.24, 0, 0, 7); g.fill(); }
  });
  // the abdomen (its pole runs front to back: v = 0 at the waist): dark segments with a grey
  // checkered sheen, tan patches on the sides (u = 0 / 0.5), darker on top (u = 0.75)
  const abdomen = wingTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#1c1a1a'; g.fillRect(0, 0, w, h);
    for (const u of [0, 0.5, 1]) { const gr = g.createRadialGradient(u * w, h * 0.35, 2, u * w, h * 0.35, w * 0.16); gr.addColorStop(0, 'rgba(176,132,70,.85)'); gr.addColorStop(1, 'rgba(176,132,70,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    for (let k = 0; k < 4; k++) {                                 // segments, each a checker of grey dust
      const y = h * (0.12 + k * 0.2);
      for (let i = 0; i < 16; i++) { g.fillStyle = (i + k) % 2 ? 'rgba(130,130,140,.35)' : 'rgba(0,0,0,.25)'; g.fillRect(i * w / 16, y, w / 16, h * 0.14); }
      g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(0, y + h * 0.14, w, h * 0.04);
    }
  });
  // compound eyes: hundreds of tiny glossy facets in deep red-brown
  const eye = wingTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#5a1408'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < w; x += 4) {
      g.fillStyle = `rgb(${150 + R() * 40 | 0},${48 + R() * 20 | 0},${18 + R() * 10 | 0})`;
      g.beginPath(); g.arc(x + 2, y + 2, 1.5, 0, 7); g.fill();
    }
  });
  // a wing: clear amber membrane, smoky at the base, with dark veins fanning to the tip
  const wing = wingTexture(256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const m = g.createLinearGradient(0, 0, w, 0); m.addColorStop(0, 'rgba(120,96,60,.75)'); m.addColorStop(0.35, 'rgba(210,190,140,.45)'); m.addColorStop(1, 'rgba(225,215,180,.35)');
    g.fillStyle = m; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(70,46,22,.9)'; g.lineCap = 'round';
    for (const [y0, y1, lw] of [[0.04, 0.06, 3], [0.1, 0.3, 2.2], [0.14, 0.55, 2], [0.18, 0.78, 1.8], [0.2, 0.95, 1.5]]) {
      g.lineWidth = lw; g.beginPath(); g.moveTo(2, h * y0); g.bezierCurveTo(w * 0.4, h * y0, w * 0.7, h * (y0 + y1) / 2, w * 0.98, h * y1); g.stroke();
    }
    g.lineWidth = 1.4;                                           // two cross veins
    for (const x of [0.38, 0.62]) { g.beginPath(); g.moveTo(w * x, h * 0.12); g.lineTo(w * (x + 0.04), h * 0.6); g.stroke(); }
  });
  const body = [
    // the head: a dark capsule between the eyes, the face plate and antennae
    ellipsoid(0.3, 0.28, 0.2, V(0, 0.04, 0.66), '#18181c', 18),
    ellipsoid(0.12, 0.16, 0.06, V(0, -0.02, 0.84), '#3a3a40', 12),
    ...[-1, 1].flatMap((s) => [rod(V(s * 0.05, 0.1, 0.84), V(s * 0.07, 0.14, 0.92), 0.025, 0.02, '#2a2a2e'), rod(V(s * 0.07, 0.14, 0.92), V(s * 0.12, 0.2, 0.97), 0.01, 0.003, hair)]),
    // the neck and waist
    ellipsoid(0.14, 0.13, 0.12, V(0, 0.03, 0.52), '#101012', 10),
    ellipsoid(0.16, 0.14, 0.1, V(0, 0.0, -0.14), '#101012', 10),
    // the halteres: little knobbed balancers behind the wings
    ...[-1, 1].flatMap((s) => [rod(V(s * 0.16, 0.12, -0.08), V(s * 0.24, 0.12, -0.18), 0.012, 0.01, '#3a3020'), ellipsoid(0.03, 0.03, 0.03, V(s * 0.25, 0.12, -0.19), '#c8b080', 8)]),
    ...hairs(46, V(0, 0.08, 0.16), V(0.36, 0.3, 0.4), 0.13),      // the thorax's bristles
    ...hairs(30, V(0, 0.0, -0.46), V(0.32, 0.26, 0.42), 0.09, 0.3),   // and the abdomen's, finer
    ...hairs(14, V(0, 0.08, 0.66), V(0.24, 0.24, 0.14), 0.07),    // the head's
  ];
  // a leg, hanging down and out on the +x side from its hip; fwd tilts it toward the front (+z)
  const legGeo = (fwd, sc) => {
    const a = V(0, 0, 0), b = V(0.26 * sc, -0.1, fwd * 0.08), c = V(0.38 * sc, -0.42 * sc, fwd * 0.16), d = V(0.42 * sc, -0.7 * sc, fwd * 0.28);
    const parts = [smoothLimb(a, b, 0.05, 0.042, leg), smoothLimb(b, c, 0.04, 0.03, leg), smoothLimb(c, d, 0.026, 0.014, legDark),
      ellipsoid(0.045, 0.045, 0.045, b, legDark, 8), ellipsoid(0.034, 0.034, 0.034, c, legDark, 8),
      ...[-1, 1].map((k) => rod(d, d.clone().add(V(k * 0.03, -0.03, 0.04)), 0.01, 0.003, legDark))];   // the claws
    for (const [p, q, n] of [[a, b, 4], [b, c, 7], [c, d, 6]]) {   // spines along each segment
      for (let k = 0; k < n; k++) {
        const at = p.clone().lerp(q, 0.15 + R() * 0.8), dir = new THREE.Vector3(R() - 0.3, R() - 0.2, R() - 0.5).normalize();
        parts.push(rod(at, at.clone().addScaledVector(dir, 0.05 + R() * 0.04), 0.006, 0.0015, hair));
      }
    }
    return merge(parts);
  };
  return {
    body: merge(body), thorax, abdomen, eye, wing,
    // the proboscis: a unit-long trunk along +z (stretched to length) and the spongy pad at its tip
    trunk: merge([rod(V(0, 0, 0), V(0, 0, 1), 0.065, 0.045, '#5a3220'), rod(V(0, 0, 0.3), V(0, 0, 0.32), 0.072, 0.072, '#7a4a2c'), rod(V(0, 0, 0.65), V(0, 0, 0.67), 0.058, 0.058, '#7a4a2c')]),
    pad: merge([ellipsoid(0.075, 0.04, 0.065, V(0, 0, 0.02), '#4a2c1c', 12), ellipsoid(0.05, 0.02, 0.045, V(0, -0.02, 0.03), '#6a3a24', 10)]),
    // the thorax: the scutum humped high behind the head, narrowing to the neck, flat underneath (sculpted: the paint stays)
    thoraxGeo: sculpt(shellGrid(44, 30), (p) => {
      const neck = THREE.MathUtils.smoothstep(p.z, 0.45, 1);
      p.x *= 1 - 0.22 * neck; p.y *= 1 - 0.18 * neck;
      if (p.y > 0) p.y *= 1 + 0.12 * bump((p.z - 0.15) ** 2, 0.45); else p.y *= 0.8;
    }).scale(0.36, 0.32, 0.42).translate(0, 0.07, 0.16),
    // the abdomen: four segments, each a little fuller than the seam before it, tapering to the tip, flatter underneath
    abdomenGeo: sculpt(shellGrid(44, 30).rotateX(Math.PI / 2), (p) => {
      let k = 1 - 0.18 * THREE.MathUtils.smoothstep(-p.z, 0.55, 1);
      for (const z of [0.45, 0.05, -0.35]) k -= 0.045 * bump((p.z - z) ** 2, 0.09);
      p.x *= k; p.y *= k * (p.y < 0 ? 0.85 : 1);
    }).scale(0.32, 0.26, 0.46).translate(0, -0.02, -0.5),
    eyeGeo: sculpt(shellGrid(32, 22), (p) => { if (p.z < 0) p.z *= 0.72; }).scale(0.19, 0.25, 0.2),   // flatter where it hugs the head
    wingGeo: wingGeometry(1.25, 0.46, 0.55),
    legs: [[0.22, 1, 1.05], [0.08, 0, 1], [-0.08, -1, 1.1]].map(([z, fwd, sc]) => ({ z, geo: legGeo(fwd, sc) })),
  };
}

export function buildHouseFly() {
  const G = (GEO.housefly ||= flyParts()), M = mats(), low = isLowGfx();
  const skin = (map, rough, lit = { base: 0.2, rim: 0.55 }, norm = 'velvet', nScale = 0.36) => {
    const m = new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: 0.05, ...(low || !norm ? {} : { normalMap: bugNormalMap(norm, 3), normalScale: new THREE.Vector2(nScale, nScale) }) });
    standOut(m, lit);
    return m;
  };
  M.flyThorax ||= skin(G.thorax, 0.45, { base: 0.2, rim: 0.55, sheen: 0.08 }, 'velvet', 0.4);
  M.flyAbdomen ||= skin(G.abdomen, 0.3, { base: 0.2, rim: 0.55, sheen: 0.14 }, 'velvet', 0.32);
  if (!M.flyEye) { M.flyEye = skin(G.eye, 0.18, { base: 0.35, rim: 0.5, sheen: 0.32, eye: true }, 'ommatidia', 0.7); M.flyEye.emissive = new THREE.Color(0x3a0a02); }
  M.flyWing ||= new THREE.MeshStandardMaterial({ map: G.wing, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.15, depthWrite: false });
  if (!M.flyLeg) { M.flyLeg = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05 }); standOut(M.flyLeg, { base: 0.1, rim: 0.25, sheen: 0.14 }); }
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  const add = (parent, geo, mat, at) => { const m = new THREE.Mesh(geo, mat); if (at) m.position.copy(at); parent.add(m); return m; };
  add(body, G.thoraxGeo, M.flyThorax);
  add(body, G.abdomenGeo, M.flyAbdomen);
  add(body, G.body, M.flyLeg);
  const eyeMeshes = [-1, 1].map((s) => { const e = add(body, G.eyeGeo, M.flyEye, V(s * 0.19, 0.08, 0.7)); e.rotation.y = s * 0.35; return e; });
  const face = eyeGroup(body);   // (its big red eyes come off on their own when it dies: deathRig detach)
  // the proboscis hangs from under the head; it swings up to aim and telescopes out to poke
  const straw = new THREE.Group();
  straw.position.set(0, -0.14, 0.74);
  body.add(straw);
  const trunk = add(straw, G.trunk, M.flyLeg), pad = add(straw, G.pad, M.flyLeg);
  // wings: a sweep group at the root (spread into a V), and inside it the flap about the body's length
  const wings = [-1, 1].map((s) => {
    const sweep = new THREE.Group();
    sweep.position.set(s * 0.12, 0.3, 0.26);
    sweep.rotation.y = -s * 0.42;
    const flap = new THREE.Group();
    sweep.add(flap);
    const w = add(flap, G.wingGeo, M.flyWing);
    w.scale.x = s;
    body.add(sweep);
    return { s, sweep, flap };
  });
  // legs: three a side under the thorax, mirrored for the left
  const legs = [];
  G.legs.forEach((L, pair) => {
    for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(s * 0.14, -0.14, L.z);
      hip.scale.x = s;
      add(hip, L.geo, M.flyLeg);
      body.add(hip);
      legs.push({ s, pair, hip });
    }
  });

  pad.name = 'tip';                              // (the stories look for where the straw ends)
  straw.rotation.order = 'YXZ';                  // aimed sideways first, then up or down
  let t = 0;
  const BASE_Y = -0.14, BASE_Z = 0.74, AIM = 1.15, LEN = 0.22;   // where the straw hangs from (under its head), how it hangs at rest
  // its poke (attack-motion "lunge", src/attack-motion.js): rubs its front legs, head drawing back and straw curling
  // up; the rubbing stops dead and the legs spread (the tell); the straw shoots out on the word's own clock, the body
  // following a frame late, stretched; held out its tip buzzes, dying away. Then the straw whips back and curls past
  // its rest pose; landed, the head rocks back, missed it tips forward off balance; it wipes its face and squares up.
  // The straw's tip is always drawn on the spot the poke tests (e.pokeAt), whatever the body is doing.
  const anim = (dt, e) => {
    t += dt;
    const A = e.atk, ph = A ? A.phase : 'idle', S = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
    let back = 0, rear = 0, len = 1, roll = 0, shake = 0, rub = 0, spread = 0, tuck = 0, bob = 1, aim = AIM, slen = LEN, hit = 0, ext = 0, nod = 0;
    if (ph === 'build') {
      const c = coil(A.k, A.style.hold, A.style.over) * A.vary, k = Math.min(1, c);
      back = -0.25 * c; rear = 0.2 * c;
      if (lockBeat(A)) rear -= 0.1;              // the lock: its head dips at you
      aim = AIM + 0.3 * k; slen = LEN - 0.08 * k;
      rub = A.still ? 0 : S(A.pt, 0, 0.06); spread = A.still ? 1 : 0;   // the rubbing stops dead, the legs spread: that is the tell
      shake = (A.still ? 0 : quiver(A.k, A.t, e.phase)) * A.quiet;
      bob = 0;                                   // it hangs in the air, still
    } else if (ph === 'swing') {
      ext = e.state === 'poke' ? e.pokeK : 1;    // the straw, on the word's own clock (held out through the hold)
      const k = ext * ext * ext, bk = k * ext;   // the body follows a frame late: a steeper curve
      back = -0.25 * A.vary * (1 - bk) + 0.15 * bk; rear = 0.2 * A.vary * (1 - bk);
      len = A.smear ? 1 + (knobs().smear - 1) * 0.5 : 1 + (A.tier.stretch - 1) * bk;
      tuck = 1; bob = 0; hit = k;
      aim = AIM + 0.3 * Math.min(1, A.vary); slen = LEN - 0.08 * Math.min(1, A.vary);
    } else if (ph === 'recoil') {
      const p = A.pt, b = settle(Math.min(1, p / 0.55), A.style.bounces, A.style.damp) * Math.min(1, p / 0.05), u = 1 - S(p, 0, 0.12);
      back = 0.15 * u + (A.hit ? -0.3 : 0.12) * b; rear = (A.hit ? 0.45 : -0.35) * b;   // landed: head rocks back; missed: tips forward
      roll = A.hit ? 0 : A.side * 0.2 * b;
      len = 1 + (A.tier.stretch - 1) * u;
      tuck = 1 - S(p, 0, 0.25); bob = S(p, 0.3, 0.7);
      rub = S(p, 0.25, 0.3) * (1 - S(p, 0.65, 0.7));   // wipes its face with its front legs
      nod = Math.sin(Math.PI * clamp((A.k - 0.9) * 10, 0, 1)) * 0.12;   // and squares up in the last 0.2 s
      aim = AIM + 0.35 * settle(clamp((p - 0.1) / 0.55, 0, 1), 2, 2);   // curls past its rest pose and settles
      hit = 1 - S(p, 0, 0.1);
    }
    const w = 1 / Math.sqrt(len), by = bob ? Math.sin(t * 5 + e.phase) * 0.08 * bob : 0, rx = 0.08 - rear + nod + shake * 0.04;
    // the straw: from curled up to the spot it tests, as far as the strike has gone; the tip is solved in the body's
    // own frame (its offset, tilt and stretch) so that at full reach it is on e.pokeAt
    let sx = 0, sy = BASE_Y + slen * -Math.sin(aim), sz = BASE_Z + slen * Math.cos(aim);   // where the tip is without a strike
    if (hit > 0 && e.pokeAt) {
      const ry = e.root.rotation.y, dx = e.pokeAt.x - e.pos.x, dz = e.pokeAt.z - e.pos.z, sc = e.mesh.scale, cy = Math.cos(ry), sy0 = Math.sin(ry);
      let ty = (e.pokeAt.y - e.pos.y) / sc.y - by, tz = (dx * sy0 + dz * cy) / sc.z - back;   // its frame, minus the body's offset
      const tx = (dx * cy - dz * sy0) / sc.x / w, cs = Math.cos(rx), sn = Math.sin(rx), y2 = ty * cs + tz * sn;
      tz = (-ty * sn + tz * cs) / len; ty = y2 / w;                                       // un-tilt, un-stretch
      sx = tx * hit; sy += (ty - sy) * hit; sz += (tz - sz) * hit;
    }
    const dy = sy - BASE_Y, dz = sz - BASE_Z, h = Math.hypot(sx, dz), buzz = A && ph === 'swing' && ext >= 1 ? Math.sin(t * 90) * 0.04 * S(A.pt, 0.09, 0.1) * (1 - S(A.pt, 0.1, 0.25)) : 0;
    straw.rotation.set(Math.atan2(-dy, h) + buzz, Math.atan2(sx, dz), 0);   // (the jelly may have strafed since it locked on)
    const reach = Math.hypot(h, dy);
    trunk.scale.set(1, 1, reach);
    pad.position.z = reach;
    for (const W of wings) {
      const phW = t * 62 + (W.s > 0 ? 0 : 0.35);
      W.flap.rotation.z = W.s * (0.15 + Math.sin(phW) * 0.72 * (1 - 0.9 * (e?.entryK || 0)));
      W.flap.rotation.x = Math.cos(phW) * 0.22;
    }
    for (const L of legs) {
      const sway = Math.sin(t * 3 + L.pair + e.phase) * 0.08;
      if (L.pair === 0) {
        // the front pair: dangling, raised and rubbed together before a poke (spread wide as it locks), and to wipe its face
        L.hip.rotation.x = sway * (1 - rub) - rub * (1.15 + Math.sin(t * 32) * L.s * 0.18) + tuck * 0.3;
        L.hip.rotation.z = -L.s * (rub * (0.5 + Math.sin(t * 32 + 1) * 0.1) + spread * 0.45);
      } else {
        L.hip.rotation.x = sway + (L.pair === 2 ? 0.35 : 0.1) + tuck * 0.15;   // trailing back
        L.hip.rotation.z = 0;
      }
    }
    // the body: a hovering bob; reared back and drawn in for the poke, a jab forward with it
    body.position.set(0, by - (e?.entryK || 0) * 0.54, back);
    body.rotation.set(rx, 0, roll + shake * 0.03);
    stretch(body, len);
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = 0; stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); straw.rotation.set(AIM, 0, 0); trunk.scale.set(1, 1, LEN); pad.position.z = LEN; for (const W of wings) W.flap.rotation.z = 0; for (const L of legs) { L.hip.rotation.x = 0; L.hip.rotation.z = 0; } restEyes(face); };
  return {
    body: outer, face: new THREE.Group(), anim,
    deathRig: { limbs: legs.map((L) => L.hip), detach: [...eyeMeshes, straw, ...wings.map((w) => w.sweep)], eyes: face },
  };
}

// ------------------------------------------------------------------ millipede
// A giant millipede: a head with feelers, 22 thick glossy olive-black rings, each with an orange band at
// its back edge, a pale belly and two pairs of little orange legs, and a pointed tail. Its body
// follows the path its head took, so it slithers like a snake while the legs ripple down it in
// waves. To attack it coils into a tight spiral standing on its edge like a wheel (head in the
// middle, like the real thing), spins it up and rolls at you. The head is the enemy's middle; the
// body trails about 9 radii behind it, and the coiled ball is about 4 radii across.
const MIL = { rings: 22, gap: 0.36, a: 0.42, b: 0.9 / (Math.PI * 2), y: 0.5, fat: 1.35 };   // fat: how much thicker than the base parts   // spacing and the coil's spiral (radius units)
function millipedeParts() {
  const R = seeded(41);
  // a ring (u around the body: 0.25 belly, 0.75 back; v front 0 -> back 1)
  const ring = wingTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#12160c'; g.fillRect(0, 0, w, h);
    for (const u of [0, 0.5, 1]) { const gr = g.createRadialGradient(u * w, h * 0.42, 2, u * w, h * 0.42, w * 0.2); gr.addColorStop(0, 'rgba(84,96,40,.9)'); gr.addColorStop(1, 'rgba(84,96,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    const belly = g.createRadialGradient(w * 0.25, h * 0.45, 2, w * 0.25, h * 0.45, w * 0.16); belly.addColorStop(0, 'rgba(214,160,116,.95)'); belly.addColorStop(1, 'rgba(214,160,116,0)');
    g.fillStyle = belly; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(225,232,215,.45)';                       // the glossy highlight along the back
    g.beginPath(); g.ellipse(w * 0.7, h * 0.4, w * 0.035, h * 0.22, 0, 0, 7); g.fill();
    g.fillStyle = '#d0581c'; g.fillRect(0, h * 0.76, w, h * 0.1);  // the orange band at the back edge
    g.fillStyle = '#2a0e06'; g.fillRect(0, h * 0.86, w, h * 0.14);
    for (let k = 0; k < 120; k++) { g.fillStyle = `rgba(220,230,200,${0.1 + R() * 0.2})`; g.fillRect(R() * w, R() * h * 0.75, 1, 1); }   // a dusting of specks
  });
  // a ring: a barrel with a flatter belly, a keel along each side and the groove where the ring in front overlaps it
  const ringGeo = sculpt(shellGrid(26, 16).rotateX(Math.PI / 2), (p) => {
    let k = 1 + 0.1 * (1 - p.z * p.z) - 0.07 * bump((p.z - 0.55) ** 2, 0.12);
    p.x *= k * (1 + 0.07 * bump((p.y - 0.05) ** 2, 0.2)); p.y *= k * (p.y < 0 ? 0.8 : 1);
  }).scale(0.46, 0.42, 0.42);
  // the legs under one ring: two pairs, splayed out and down to the floor
  const leg = '#c06a2c', legTip = '#8a3a14', legs = [];
  for (const s of [-1, 1]) for (const z of [-0.07, 0.08]) {
    const a = V(s * 0.2, -0.17, z), b = V(s * 0.36, -0.2, z + 0.03), c = V(s * 0.42, -0.36, z + 0.06);
    legs.push(smoothLimb(a, b, 0.032, 0.026, leg, 6), smoothLimb(b, c, 0.026, 0.012, legTip, 6));
  }
  // the head: a dark glossy dome, the orange collar behind it, jaws and segmented feelers
  const head = [
    ellipsoid(0.32, 0.27, 0.3, V(0, 0, 0.02), '#161a10', 18),
    ellipsoid(0.36, 0.3, 0.1, V(0, 0.01, -0.2), '#c8541c', 16),
    ellipsoid(0.12, 0.08, 0.08, V(-0.09, -0.16, 0.24), '#2a1a10', 10),
    ellipsoid(0.12, 0.08, 0.08, V(0.09, -0.16, 0.24), '#2a1a10', 10),
  ];
  for (const s of [-1, 1]) {
    const pts = [V(s * 0.12, 0.08, 0.26), V(s * 0.22, 0.2, 0.42), V(s * 0.3, 0.24, 0.6), V(s * 0.42, 0.2, 0.74)];
    for (let k = 0; k < pts.length - 1; k++) head.push(smoothLimb(pts[k], pts[k + 1], 0.028 - k * 0.006, 0.022 - k * 0.006, '#2a1a10', 6), ellipsoid(0.03, 0.03, 0.03, pts[k + 1], '#5a3a20', 8));
  }
  // the tail: the last ring tapering to a point
  const tail = [ellipsoid(0.27, 0.25, 0.28, V(0, 0, 0), '#161a10', 16), rod(V(0, 0.02, -0.22), V(0, 0.04, -0.46), 0.08, 0.008, '#2a2416')];
  return { ring, ringGeo, legs: merge(legs), head: merge(head), tail: merge(tail) };
}

// the coil: where segment i sits (radius units) on a spiral in the y-z plane, head in the middle,
// and which way it faces (toward the head) with its back turned outward
function coilTable(n) {
  const out = [], C = new THREE.Vector3(), P = new THREE.Vector3(), F = new THREE.Vector3(), U = new THREE.Vector3(), X = new THREE.Vector3(), M4 = new THREE.Matrix4();
  const at = (th) => MIL.a + MIL.b * th;
  // arc length for each segment, then the angle there (stepping along the spiral)
  let th = 0, s = 0;
  const ths = [];
  for (let i = 0; i < n; i++) {
    const want = 0.45 + i * MIL.gap;
    while (s < want) { const d = 0.01; s += at(th) * d; th += d; }
    ths.push(th);
  }
  const top = at(th) + 0.43;                     // the coil's outer edge rests on the floor
  C.set(0, top, 0);
  for (const t of ths) {
    const r = at(t);
    P.set(0, r * Math.sin(t), r * Math.cos(t));
    F.set(0, -(MIL.b * Math.sin(t) + r * Math.cos(t)), -(MIL.b * Math.cos(t) - r * Math.sin(t))).normalize();   // toward smaller t: toward the head
    U.copy(P).normalize();
    U.addScaledVector(F, -U.dot(F)).normalize();
    X.crossVectors(U, F);
    out.push({ p: P.clone(), q: new THREE.Quaternion().setFromRotationMatrix(M4.makeBasis(X, U, F)) });
  }
  return { at: out, center: C.clone(), radius: top };
}

export function buildMillipede() {
  const G = (GEO.millipede ||= millipedeParts()), M = mats(), low = isLowGfx();
  if (!M.milRing) { M.milRing = new THREE.MeshStandardMaterial({ map: G.ring, roughness: 0.18, metalness: 0.1, ...(low ? {} : { normalMap: bugNormalMap('chitin', 2), normalScale: new THREE.Vector2(0.4, 0.4) }) }); standOut(M.milRing, { base: 0.18, rim: 0.55, sheen: 0.16 }); }
  if (!M.milPart) { M.milPart = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.08 }); standOut(M.milPart, { base: 0.16, rim: 0.4, sheen: 0.14 }); }
  const N = MIL.rings + 2;                       // head, rings, tail
  const spiral = (G.coil ||= coilTable(N));
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  const segs = [];
  let face = null;
  for (let i = 0; i < N; i++) {
    const seg = new THREE.Group();
    const geo = i === 0 ? G.head : i === N - 1 ? G.tail : G.ringGeo;
    const shell = new THREE.Mesh(geo, i === 0 || i === N - 1 ? M.milPart : M.milRing);
    if (i === 0 || i === N - 1) shell.scale.setScalar(MIL.fat);
    seg.add(shell);
    let legs = null;
    if (i > 0 && i < N - 2) { legs = new THREE.Mesh(G.legs, M.milPart); seg.add(legs); }
    if (i === 0) face = eyeGroup(seg);   // (its eye-spots are modelled in the head)
    body.add(seg);
    segs.push({ seg, legs, shell });
  }

  // the body as a chain (world x, z per segment): each one follows the one in front at a fixed
  // gap, like a rope pulled by the head, and segments that aren't neighbours push each other apart
  // so the body never folds through itself
  const W = [];
  const qWalk = new THREE.Quaternion(), qBall = new THREE.Quaternion(), qSpin = new THREE.Quaternion(), qSway = new THREE.Quaternion(), Y = V(0, 1, 0), X = V(1, 0, 0);
  const pWalk = new THREE.Vector3(), pBall = new THREE.Vector3(), pUp = new THREE.Vector3();
  let t = 0, move = 0, gap = 0;
  const high = new Float32Array(N);
  let hill = null;   // open hills (bug-crawl.js): the chain lies along the ground, each piece on it and flat to it
  const follow = () => {
    for (let k = 1; k < N; k++) {
      const a = W[k - 1], b = W[k], dx = b[0] - a[0], dz = b[1] - a[1], d = Math.sqrt(dx * dx + dz * dz) || 1e-6;   // (Math.sqrt, not hypot: hypot allocates a number every call)
      let far = gap;
      if (hill) { const g = hill.at(a[0] + dx / d * gap, a[1] + dz / d * gap) - hill.at(a[0], a[1]); far = gap * gap / Math.sqrt(gap * gap + g * g); }
      b[0] = a[0] + dx / d * far; b[1] = a[1] + dz / d * far;
    }
  };
  const smooth = (u) => { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); };
  // its roll (attack-motion "roll", src/attack-motion.js), on top of the word's own curl and spin (curlK, spinA):
  // spinning up it leans back against its lane and squats, rocking harder as it revs, and tips forward at the
  // end; rolling, it leans in, stretched along the lane; stopping, it skids on, over-rotates a quarter turn and
  // topples as it unrolls, tail first and head last, a ripple down the body; resting, its head sways, dizzy,
  // steadying over the last 0.3 s
  const anim = (dt, e) => {
    t += dt;
    const root = e.root, ry = root.rotation.y, sc = Math.max(1e-4, e.mesh.scale.x);
    const hx = e.pos.x, hz = e.pos.z, wide = 0.92 * sc;   // wide: the body's thickness
    gap = MIL.gap * sc; hill = e.crawl || null;
    if (!W.length) for (let k = 0; k < N; k++) W.push([hx - Math.sin(ry) * k * gap, hz - Math.cos(ry) * k * gap]);
    W[0][0] = hx; W[0][1] = hz;
    follow();
    for (let pass = 0; pass < 2; pass++) {
      let pushed = false;
      if (hill) for (let k = 0; k < N; k++) high[k] = hill.at(W[k][0], W[k][1]);
      for (let a = 0; a < N; a++) for (let b = a + 3; b < N; b++) {
        const A = W[a], B = W[b], dx = B[0] - A[0], dz = B[1] - A[1], d2 = dx * dx + dz * dz;
        if (d2 >= wide * wide || d2 < 1e-14 || (hill && d2 + (high[a] - high[b]) ** 2 >= wide * wide)) continue;   // (one above the other on a cliff isn't touching)
        const d = Math.sqrt(d2);
        const k = (wide - d) / d * 0.5;
        if (a > 0) { A[0] -= dx * k; A[1] -= dz * k; B[0] += dx * k; B[1] += dz * k; }
        else { B[0] += dx * k * 2; B[1] += dz * k * 2; }        // the head goes where it goes: the body gives way
        pushed = true;
      }
      if (!pushed) break;
      W[0][0] = hx; W[0][1] = hz;
      follow();
    }
    move += (Math.min(1, Math.hypot(e.vel.x, e.vel.z) * 8) - move) * (1 - Math.exp(-8 * dt));
    const curl = e.curlK || 0, K = e.atk, ph = K ? K.phase : 'idle';
    let lean = 0, squat = 0, len = 1, tilt = 0, skid = 0, over = 0, wave = 0, sway = 0;
    const u = K && K.len > 0 ? Math.min(1, K.st / K.len) : 0;          // through this step of the attack
    if (ph === 'build' && K.key === 'spin') {
      const c = coil(u, K.style.hold, K.style.over) * K.vary, end = smooth(1 - (K.len - K.st) / 0.15);
      lean = -0.25 * c * (1 - end) + 0.1 * end; squat = 0.06 * c;
      lean += (K.still ? 0 : 1) * quiver(u, K.t, e.phase, 18) * 0.08 * K.quiet;   // rocking harder as it revs
    } else if (ph === 'swing') {
      const s = snap(Math.min(1, K.pt / K.style.strike), K.tier.over);
      lean = 0.1 + 0.16 * s * K.vary; len = 1 + (K.tier.stretch - 1) * 0.5 * s * (K.smear ? 1.5 : 1);
      squat = 0.06 * K.vary * (1 - s);                                  // (from the spin's squat, not a pop)
    } else if (ph === 'recoil' && K.key !== 'rest') {
      const q = Math.min(1, K.k * 2);                                   // (the uncurl fills the first half of the recoil)
      skid = 0.25 * Math.sin(Math.PI * q); over = Math.PI / 2 * (1 - (1 - q) * (1 - q));
      tilt = K.side * 0.6 * Math.sin(Math.PI * q); wave = 0.05 * Math.sin(Math.PI * q);
      const ease = 1 - smooth(q * 3);                                   // the roll's lean and stretch, let go
      lean = 0.26 * K.vary * ease; len = 1 + (K.tier.stretch - 1) * 0.5 * ease;
    } else if (ph === 'recoil') sway = Math.sin(K.t * 7 + e.phase) * 0.4 * K.vary * Math.min(1, (1 - u) * K.len / 0.3, K.st / 0.1);
    const spin = (e.spinA || 0) + over, unroll = ph === 'recoil';
    qSpin.setFromAxisAngle(X, spin);
    for (let i = 0; i < N; i++) {
      const wx = W[i][0], wz = W[i][1];
      // each segment faces the one in front of it; the head faces away from the one behind (where it's going)
      const f = i === 0 ? W[0] : W[i - 1], b = i === 0 ? W[1] : W[i];
      const tx = f[0] - b[0], tz = f[1] - b[1];
      const dx = wx - hx, dz = wz - hz, c = Math.cos(ry), s = Math.sin(ry);
      pWalk.set((dx * c - dz * s) / sc, MIL.y, (dx * s + dz * c) / sc);
      if (hill) {
        hill.slope(wx, wz, wide * 0.4);
        const l = 1 / Math.sqrt(1 + hill.gx * hill.gx + hill.gz * hill.gz), nx = -hill.gx * l, nz = -hill.gz * l;
        pWalk.y = (hill.at(wx, wz) - e.pos.y) / sc + MIL.y * l; pWalk.x += (nx * c - nz * s) * MIL.y; pWalk.z += (nx * s + nz * c) * MIL.y;
        const E = hill.lie(pUp.set(nx, l, nz), Math.atan2(tx, tz)); E.y -= ry; qWalk.setFromEuler(E);
      } else qWalk.setFromAxisAngle(Y, Math.atan2(tx, tz) - ry);
      // the coil, spun about its axle
      const C = spiral.at[i];
      pBall.copy(C.p).applyQuaternion(qSpin).add(spiral.center);
      qBall.copy(qSpin).multiply(C.q);
      // the tail curls in first, the head last
      const ki = THREE.MathUtils.smoothstep(THREE.MathUtils.clamp(curl * 1.5 - (unroll ? i / N : 1 - i / N) * 0.5, 0, 1), 0, 1);   // and uncurls tail first, head last
      const S = segs[i];
      S.seg.position.lerpVectors(pWalk, pBall, ki);
      if (e?.entryK) {
        const tucked = THREE.MathUtils.smoothstep(e.entryK + 0.6 * i / N, 0.6, 1);
        S.seg.position.y -= tucked * 0.16;
        S.seg.position.x += 0.22 * tucked * Math.sin(i * 0.34);
      }
      S.seg.position.y += Math.sin(t * 9 - i * 0.7) * (0.015 * move + wave) * (1 - ki);   // a slight ripple as it goes
      S.seg.quaternion.slerpQuaternions(qWalk, qBall, ki);
      if (i === 0 && sway) S.seg.quaternion.multiply(qSway.setFromAxisAngle(Y, sway));
      if (i === 0 && !ki) {   // gliding: its head sweeps slowly from side to side while its feelers tap the floor in turn (they ride on the head: no extra draw)
        S.seg.quaternion.multiply(qSway.setFromAxisAngle(Y, Math.sin(t * LOOK.num('millipede-sweep-rate', 1.6) + e.phase) * LOOK.num('millipede-sweep', 0.35) * move));
        S.seg.quaternion.multiply(qSway.setFromAxisAngle(X, Math.sin(t * LOOK.num('millipede-tap-rate', 9)) * LOOK.num('millipede-tap', 0.12) * move));
      }
      if (S.legs) {
        // the leg wave: each pair steps a little after the one in front of it
        S.legs.rotation.x = Math.sin(t * 14 - i * 0.9) * 0.5 * (0.3 + move) * (1 - ki);
        S.legs.scale.setScalar(MIL.fat * (1 - ki * 0.6));          // tucked in when coiled
      }
    }
    body.rotation.set(lean, 0, tilt);
    body.position.set(0, 0, skid);
    const w = 1 / Math.sqrt(len) * (1 + squat * 0.5);
    body.scale.set(w, (1 - squat) / Math.sqrt(len), len);
    if (K) eyes(face, K);
  };
  anim.hugs = true;
  anim.reset = () => { t = 0; move = 0; W.length = 0; body.rotation.set(0, 0, 0); body.position.set(0, 0, 0); body.scale.set(1, 1, 1); restEyes(face); };
  return {
    body: outer, face: new THREE.Group(), anim, ballRadius: spiral.radius,
    shadowLinks: segs.map((S) => S.seg),   // its shadow: a soft spot under each link of the chain, so it bends as the body does (systems.js)
    deathParts: [segs[3].shell],
    deathRig: { detach: [segs[3].shell, segs[7].shell, segs[11].shell, segs[15].shell, segs[19].shell, segs[23].shell], split: [segs[0].seg, segs[12].seg] },
  };   // radius units: how big the rolling ball is
}

// ------------------------------------------------------------------ homing missile
// A little guided missile, `L` long along +z: a white body with red bands, a dark ogive nose with a
// glowing seeker tip, four canards forward and four swept tail fins, a nozzle and a flame (two
// additive cones, flickered by whoever flies it). Used in flight (meters, enemies.js) and loaded
// on the ladybug's back (radius units).
const MISSILE_MAT = {};
function missileModel(L) {
  const M = MISSILE_MAT;
  M.body ||= new THREE.MeshStandardMaterial({ color: 0xf2f3f5, metalness: 0.35, roughness: 0.3 });
  M.nose ||= new THREE.MeshStandardMaterial({ color: 0x2a2e36, metalness: 0.5, roughness: 0.25 });
  M.band ||= new THREE.MeshStandardMaterial({ color: 0xd8261a, metalness: 0.2, roughness: 0.3, emissive: 0x5a0800, emissiveIntensity: 0.6 });
  M.fin ||= new THREE.MeshStandardMaterial({ color: 0x4a4f58, metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide });
  M.glass ||= new THREE.MeshStandardMaterial({ color: 0x1a0a0a, metalness: 0.2, roughness: 0.05, emissive: 0xff3a2a, emissiveIntensity: 1.4 });
  M.flame ||= new THREE.MeshBasicMaterial({ color: 0xff8a30, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  M.core ||= new THREE.MeshBasicMaterial({ color: 0xfff4c8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const r = 0.085 * L, g = new THREE.Group(), parts = new Map();
  const add = (geo, mat) => { if (!parts.has(mat)) parts.set(mat, []); parts.get(mat).push(geo); };   // merged below: the missile is rigid, so one draw a material
  const alongZ = (geo) => geo.rotateX(Math.PI / 2);
  add(alongZ(new THREE.CylinderGeometry(r, r, 0.6 * L, 20)).translate(0, 0, -0.08 * L), M.body);                    // fuselage
  add(alongZ(new THREE.CylinderGeometry(r * 1.04, r * 1.04, 0.07 * L, 20)).translate(0, 0, 0.16 * L), M.band);       // red bands
  add(alongZ(new THREE.CylinderGeometry(r * 1.04, r * 1.04, 0.03 * L, 20)).translate(0, 0, -0.3 * L), M.band);
  const ogive = [[r, 0], [r * 0.96, 0.06 * L], [r * 0.82, 0.13 * L], [r * 0.58, 0.2 * L], [r * 0.3, 0.25 * L], [0.0001, 0.27 * L]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(ogive, 20).rotateX(Math.PI / 2).translate(0, 0, 0.22 * L), M.nose);                    // nose cone
  add(new THREE.SphereGeometry(r * 0.38, 12, 8).translate(0, 0, 0.475 * L), M.glass);                                 // seeker
  add(alongZ(new THREE.CylinderGeometry(r * 0.72, r * 0.86, 0.06 * L, 16)).translate(0, 0, -0.41 * L), M.fin);       // nozzle
  const fin = (len, span, sweep, z) => {
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.lineTo(span, -sweep); s.lineTo(span, -sweep - len * 0.35); s.lineTo(0, -len); s.closePath();
    // shape in x (span) / y (length): lay its length along -z
    return new THREE.ShapeGeometry(s).rotateX(Math.PI / 2).translate(r * 0.9, 0, z);
  };
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4;
    add(fin(0.2 * L, 0.17 * L, 0.06 * L, -0.2 * L).rotateZ(a), M.fin);                                                 // swept tail fins
    add(fin(0.07 * L, 0.07 * L, 0.02 * L, 0.13 * L).rotateZ(a), M.fin);                                                // canards
  }
  for (const [mat, geos] of parts) g.add(new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], mat));
  const flame = new THREE.Group();
  flame.name = 'flame';
  flame.position.z = -0.44 * L;
  flame.add(new THREE.Mesh(new THREE.ConeGeometry(r * 0.85, 0.36 * L, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.18 * L), M.flame));
  flame.add(new THREE.Mesh(new THREE.ConeGeometry(r * 0.45, 0.2 * L, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.1 * L), M.core));
  g.add(flame);
  return { group: g, flame, length: L };
}

// Only the two model sizes used by the game are retained; meshes animate independently.
const MISSILE_MODELS = new Map();
export function buildMissile(L = 0.04) {
  if (!MISSILE_MODELS.has(L)) MISSILE_MODELS.set(L, missileModel(L).group);
  const group = MISSILE_MODELS.get(L).clone();
  return { group, flame: group.getObjectByName('flame'), length: L };
}

// ------------------------------------------------------------------ ladybug
// A seven-spot ladybird: two glossy clear-coated red elytra (the wing cases) hinged at the front,
// each with three black spots and half of the shared one by the scutellum; a black pronotum with
// cream corner patches; a small black head with cream eye-spots and clubbed feelers; six jointed
// black legs; and smoky veined hind wings folded away under the elytra. It flies with the elytra
// half raised and the hind wings a blur (like the photo); landed, it lifts its red carapace high
// to show the missile on a rail on its back, and fires it. About 2.3 radii long; landed, its feet
// are 0.76 radii below its middle.
function ladybugParts() {
  const wing = wingTexture(256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const m = g.createLinearGradient(0, 0, w, 0); m.addColorStop(0, 'rgba(60,50,46,.75)'); m.addColorStop(0.5, 'rgba(110,96,88,.45)'); m.addColorStop(1, 'rgba(150,140,130,.3)');
    g.fillStyle = m; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(30,22,18,.9)'; g.lineCap = 'round';
    for (const [y0, y1, lw] of [[0.06, 0.1, 3], [0.12, 0.4, 2.2], [0.18, 0.62, 1.8], [0.24, 0.85, 1.5]]) { g.lineWidth = lw; g.beginPath(); g.moveTo(2, h * y0); g.bezierCurveTo(w * 0.35, h * y0, w * 0.7, h * (y0 + y1) / 2, w * 0.97, h * y1); g.stroke(); }
    g.fillStyle = 'rgba(30,22,18,.85)'; g.beginPath(); g.ellipse(w * 0.55, h * 0.12, w * 0.05, h * 0.05, 0, 0, 7); g.fill();   // the dark stigma
  });
  const leg = (s, fwd) => {
    const a = V(0, 0, 0), b = V(s * 0.45, -0.12, fwd * 0.1), c = V(s * 0.7, -0.42, fwd * 0.18), d = V(s * 0.82, -0.52, fwd * 0.34);
    const parts = [smoothLimb(a, b, 0.07, 0.06, '#0e0e10'), smoothLimb(b, c, 0.055, 0.04, '#141416'), smoothLimb(c, d, 0.035, 0.022, '#2a1c14'), ellipsoid(0.06, 0.06, 0.06, b, '#0e0e10', 8)];
    for (const k of [-1, 1]) parts.push(rod(d, d.clone().add(V(k * 0.03, -0.04, 0.05)), 0.012, 0.004, '#2a1c14'));
    for (let k = 0; k < 4; k++) { const at = b.clone().lerp(c, 0.2 + k * 0.2); parts.push(rod(at, at.clone().add(V(s * 0.04, 0.01, 0.03)), 0.008, 0.002, '#3a2a20')); }   // fine spines
    return merge(parts);
  };
  return {
    wing, wingGeo: wingGeometry(1.7, 0.7, 0.55),
    legs: [[0.42, 1], [0.12, 0], [-0.2, -1]].map(([z, fwd]) => ({ z, geo: [leg(-1, fwd), leg(1, fwd)] })),
    // the belly: segment seams across it, under the shell
    under: merge([tint(sculpt(new THREE.SphereGeometry(1, 28, 16), (p) => { if (p.y < 0) for (const z of [-0.5, -0.15, 0.2]) p.y *= 1 - 0.08 * bump((p.z - z) ** 2, 0.06); }).scale(0.72, 0.32, 0.9).translate(0, -0.14, -0.12), '#121214'), ellipsoid(0.5, 0.2, 0.4, V(0, -0.2, 0.42), '#1a1a1c', 14)]),
    antenna: merge([smoothLimb(V(0, 0, 0), V(0.08, 0.06, 0.16), 0.022, 0.018, '#5a2a14', 6), smoothLimb(V(0.08, 0.06, 0.16), V(0.16, 0.1, 0.3), 0.018, 0.016, '#8a3a18', 6), ellipsoid(0.04, 0.035, 0.07, V(0.18, 0.11, 0.34), '#7a3214', 8)]),
  };
}

export function buildLadybug() {
  const G = (GEO.ladybug ||= ladybugParts()), M = mats(), low = isLowGfx();
  if (!M.lbRed) {
    const ch = low ? {} : { normalMap: bugNormalMap('chitin', 3), normalScale: new THREE.Vector2(0.28, 0.28) };
    M.lbRed = new THREE.MeshPhysicalMaterial({ color: 0xe8260e, roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, ...ch });
    M.lbBlack = new THREE.MeshPhysicalMaterial({ color: 0x0a0a0c, roughness: 0.25, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.1, ...ch });
    M.lbInside = new THREE.MeshStandardMaterial({ color: 0x2a0c08, side: THREE.BackSide, roughness: 0.6 });
    M.lbCream = new THREE.MeshStandardMaterial({ color: 0xf4e8c8, roughness: 0.4 });
    M.lbLeg = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1 });
    M.lbWing = new THREE.MeshStandardMaterial({ map: G.wing, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.2, depthWrite: false });
    standOut(M.lbRed, { base: 0.22, rim: 0.5, sheen: 0.15 }); standOut(M.lbBlack, { base: 0.08, rim: 0.35, sheen: 0.15 }); standOut(M.lbCream, { base: 0.2, rim: 0.3 }); standOut(M.lbLeg, { base: 0.06, rim: 0.25, sheen: 0.12 });
  }
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  const add = (parent, geo, mat, at) => { const m = new THREE.Mesh(geo, mat); if (at) m.position.copy(at); parent.add(m); return m; };
  add(body, G.under, M.lbLeg);
  // a disc lying on an ellipsoid (centre C, radii E) in direction d: the spots and patches
  G.spot ||= new THREE.SphereGeometry(1, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const onShell = (parent, C, E, d, r, mat, lift = 0.012) => {
    const u = d.clone().normalize(), p = V(C.x + E.x * u.x, C.y + E.y * u.y, C.z + E.z * u.z);
    const n = V(u.x / E.x, u.y / E.y, u.z / E.z).normalize();
    const m = add(parent, G.spot, mat);
    m.scale.set(r, 0.035, r * 0.92);
    m.position.copy(p).addScaledVector(n, lift);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), n);
    return m;
  };
  // pronotum and head
  const PC = V(0, -0.02, 0.74), PE = V(0.6, 0.4, 0.34);
  const HC = V(0, -0.1, 1.04), HE = V(0.32, 0.22, 0.2);
  add(body, G.front ||= mergeGeometries([   // the pronotum and the head: rigid, one material, one draw
    new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(PE.x, PE.y, PE.z).translate(PC.x, PC.y, PC.z),
    new THREE.SphereGeometry(1, 24, 14).scale(HE.x, HE.y, HE.z).translate(HC.x, HC.y, HC.z),
  ]), M.lbBlack);
  for (const s of [-1, 1]) { onShell(body, PC, PE, V(s * 0.75, 0.42, 0.5), 0.16, M.lbCream); onShell(body, PC, PE, V(s * 0.25, 0.4, 0.88), 0.07, M.lbCream); }
  for (const s of [-1, 1]) onShell(body, HC, HE, V(s * 0.6, 0.35, 0.7), 0.07, M.lbCream);
  const antennae = [-1, 1].map((s) => { const a = add(body, G.antenna, M.lbLeg, V(s * 0.12, -0.04, 1.2)); a.scale.x = s; return a; });
  const face = eyeGroup(body);   // (its eye-spots are modelled in the head)
  // the elytra: each a half dome on a hinge at its front inner corner, its spots riding on it
  const EC = V(0, -0.02, -0.16), EE = V(0.92, 0.78, 1.0);
  G.halves ||= {};
  const elytra = [-1, 1].map((s) => {
    const pivot = new THREE.Group(), hinge = V(s * 0.04, EC.y + 0.66, EC.z + 0.58);
    pivot.position.copy(hinge);
    body.add(pivot);
    const shell = new THREE.Group();
    shell.position.copy(hinge).negate();
    pivot.add(shell);
    const half = (k) => G.halves[`${s}:${k}`] ||= shellGrid(40, 24, s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI, 0, Math.PI * 0.58).scale(EE.x * k, EE.y * k, EE.z * k).translate(EC.x, EC.y, EC.z);
    add(shell, half(1), M.lbRed);
    add(shell, half(0.97), M.lbInside);
    for (const [d, r] of [[V(s * 0.08, 0.82, 0.58), 0.13], [V(s * 0.72, 0.5, 0.38), 0.13], [V(s * 0.46, 0.86, -0.05), 0.19], [V(s * 0.62, 0.42, -0.62), 0.14]]) onShell(shell, EC, EE, d, r, M.lbBlack);
    pivot.name = 'elytron';
    return { s, pivot };
  });
  // the hind wings, folded under the elytra until it flies
  const wings = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.12, 0.38, 0.36);
    body.add(pivot);
    const flap = new THREE.Group();
    pivot.add(flap);
    const w = add(flap, G.wingGeo, M.lbWing);
    w.scale.x = s;
    return { s, pivot, flap };
  });
  const legs = [];
  G.legs.forEach((L, pair) => [-1, 1].forEach((s, side) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.32, -0.24, L.z);
    add(hip, L.geo[side], M.lbLeg);
    body.add(hip);
    legs.push({ s, pair, hip, z0: L.z });
  }));
  // the missile on its rail, between the raised elytra
  const pod = new THREE.Group();
  pod.name = 'missilePod';   // (stories count its draws with the missile's)
  pod.position.set(0, 0.3, -0.2);
  body.add(pod);
  add(pod, G.rail ||= new THREE.BoxGeometry(0.12, 0.05, 0.9), M.lbBlack).position.set(0, -0.03, 0);
  const loaded = buildMissile(1.25);
  loaded.group.rotation.x = -0.35;                                       // nose up over its head
  loaded.group.position.set(0, 0.08, 0.05);
  loaded.flame.visible = false;
  pod.add(loaded.group);

  const shellSp = { x: 0, v: 0 }, tilt = { x: 0, v: 0 };      // the wing cases (a spring: they open past full and snap shut), the pod's lean at you
  let t = 0, shell = 0, fly = 0, flap = 0;
  // its sortie (attack-motion "throw", src/attack-motion.js; the word's own clocks still say when it lands, opens
  // and flies): touching down it squashes and springs, the wing cases opening a little past full; aiming it braces
  // low with its legs wide, its antennae quivering with the beeps and the pod leaning to you in the last 0.1 s;
  // the missile goes with the pod jumping and the wing cases flaring wider; it slides back with its legs
  // dragging and settles, the wing cases snap shut with a small hop, and it crouches before it takes off
  const anim = (dt, e) => {
    t += dt;
    spring(shellSp, e.shellK ?? 0, 0.08, 3.8, dt);
    shell = Math.max(0, shellSp.x);
    fly += ((e.flyK ?? 0) - fly) * (1 - Math.exp(-9 * dt));
    flap += ((e.wingK ?? 0) - flap) * (1 - Math.exp(-12 * dt));
    const A = e.atk, ph = A ? A.phase : 'idle', key = A ? A.key : '';
    let squash = 0, brace = 0, shake = 0, flare = 0, jump = 0, shove = 0, hop = 0, crouch = 0, len = 1, bell = 0, rk = 1;
    if (A) {
      if (ph === 'build') {
        if (key === 'raise') squash = 0.15 * settle(Math.min(1, A.st / 0.4), 1, 2);   // touching down: squashed, then springing up
        else if (key === 'aim') { brace = THREE.MathUtils.smoothstep(A.st / 0.1, 0, 1); shake = A.still ? 0 : quiver(A.st / A.len, A.t, e.phase) * A.quiet; }   // (the beeps quicken through the aim itself)
      } else if (ph === 'swing') {
        const s = snap(Math.min(1, A.pt / A.style.strike), A.tier.over);
        brace = Math.max(0, 1 - s); flare = s; jump = s; shove = s;
        len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * Math.min(1, s);
      } else if (ph === 'recoil') {
        const u = Math.min(1, Math.max(0, A.pt - A.style.follow) / 0.62);        // long juicy rocket blast kick after follow-through hold
        rk = knobs().recoilKick;
        shove = (1 + A.tier.over) * settle(u, A.style.bounces, A.style.damp);
        bell = recoilBell(u);
        squash = 0.30 * bell * rk;                                               // rocket exhaust slams it into the floor
        brace = 0.95 * bell;
        flare = 0.62 * bell * rk + Math.sin(u * 28) * 0.18 * (1 - u) * (1 - u);  // elytra flare & rattle from exhaust
        if (key === 'close') hop = Math.sin(Math.PI * Math.min(1, Math.max(0, A.st - 0.2) / 0.2)) * 0.07;   // the cases snap shut: a small hop
        else if (key === 'rest') crouch = THREE.MathUtils.smoothstep(1 - (A.len - A.st) / 0.15, 0, 1);       // the last 0.15 s: down before it takes off
      }
    }
    spring(tilt, A && A.still ? 1 : 0, 0.05, 2, dt);
    // elytra: the back lifts on the front hinge and the outer edges swing up and out
    for (const E of elytra) E.pivot.rotation.set(shell * 1.15, -E.s * shell * 0.2, E.s * (shell * 0.7 + flare * 0.34), 'YXZ');
    // hind wings: unfold sideways and back, beating as a blur
    for (const W of wings) {
      W.pivot.scale.setScalar(Math.max(0.001, flap));
      W.pivot.rotation.set(0.15, -W.s * (0.2 + 0.9 * flap * (1 - (e?.entryK || 0))), 0);
      W.flap.rotation.z = W.s * (0.2 + Math.sin(t * 90 + (W.s > 0 ? 0 : 0.5)) * 0.85) * flap;
    }
    const slide = -0.36 * rk * shove;
    // legs: a shuffle on the ground, tucked up in flight, wide when it braces, dragging hard as it skids back
    for (const L of legs) {
      L.hip.rotation.set(fly * 0.9, Math.sin(t * 9 + L.pair * 2.1 + (L.s > 0 ? Math.PI : 0)) * 0.12 * (1 - fly) * (e.stepK ?? 0), L.s * (fly * 0.5 + brace * 0.42));
      L.hip.position.z = L.z0 - slide * 0.85;
    }
    for (const a of antennae) a.rotation.y = Math.sin(t * 5 + e.phase) * 0.15 + (A ? shake * 0.3 + bell * 0.45 : e.state === 'aim' ? Math.sin(t * 30) * 0.1 : 0);
    // the body: nose up in flight with a wobble; a big wheelie kick back as the rocket ignites
    body.rotation.x = -fly * 0.35 + Math.sin(t * 7 + e.phase) * 0.05 * fly - (A ? 0.32 * rk * shove : 0.5 * Math.max(0, e.firedT || 0)) + 0.08 * brace + 0.1 * crouch;
    body.rotation.z = (A ? A.side : 1) * 0.18 * bell * rk;
    body.position.set(0, Math.sin(t * 6 + e.phase) * 0.06 * fly - 0.1 * brace - 0.12 * bell * rk - 0.1 * crouch + hop, slide);
    stretch(body, len);
    if (squash) { body.scale.x *= 1 + squash * 0.5; body.scale.y *= 1 - squash; body.scale.z *= 1 + squash * 0.5; }
    pod.visible = shell > 0.55 && e.loaded !== false;
    pod.position.y = 0.3 + Math.max(0, shell - 0.4) * 0.3 + jump * 0.1 - bell * 0.14;
    pod.rotation.x = -0.25 * tilt.x;
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = 0; shell = 0; fly = 0; flap = 0; shellSp.x = shellSp.v = tilt.x = tilt.v = 0; stretch(body, 1); body.position.set(0, 0, 0); pod.rotation.x = 0; for (const L of legs) L.hip.position.z = L.z0; restEyes(face); };   // (a pooled model killed mid-sortie)
  return {
    body: outer, face: new THREE.Group(), anim,
    deathParts: [elytra[1].pivot],
    deathRig: { limbs: legs.map((L) => L.hip), detach: [elytra[1].pivot, elytra[0].pivot], props: [{ mesh: pod, mode: 'corkscrew' }], eyes: face },
  };
}

// ------------------------------------------------------------------ dragonfly
// A blue darner, after the reference sheet (act 3): huge glossy blue compound eyes meeting on top
// of the head over a pale blue face, a stout hairy thorax in sky blue with black and lime-yellow
// stripes slanting back down its sides, a long thin abdomen of ten black segments each with pairs
// of bright blue spots (a little swollen at the waist and the tip, two claspers at the end), four
// clear wings held straight out, every one a net of fine veins with a dark amber pterostigma near
// the tip, and six black spiny legs held forward under the thorax like a basket. It hovers with
// the fore and hind wings beating out of step, now and then holding them flat to glide, and tips
// its nose down to dart. About 3.2 radii long and 4.2 across the wings.
function dragonflyParts() {
  const R = seeded(53), blue = '#3a9ee0', black = '#0b0d10', hair = '#c8d0d4';
  // the eyes: deep blue, a lighter facet in every cell, a few dark flecks, a bright crown on top
  const eye = wingTexture(512, 256, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#4ab4f4'); base.addColorStop(0.45, '#1866c0'); base.addColorStop(1, '#082a64');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) for (let x = (y / 3) % 2 ? 1.5 : 0; x < w; x += 3) {
      const l = 40 + R() * 22;
      g.fillStyle = `hsla(${198 + R() * 16},90%,${l}%,.6)`;
      g.beginPath(); g.arc(x + 1.5, y + 1.5, 1.1, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(5,15,40,.55)';
    for (let k = 0; k < 14; k++) { g.beginPath(); g.arc(R() * w, h * (0.3 + R() * 0.55), 3 + R() * 6, 0, 7); g.fill(); }
  });
  // the thorax (a sphere: u around from +z, v top 0 -> bottom 1): sky blue with lime patches and
  // black stripes slanting back down the sides, darker on the back
  const thorax = wingTexture(512, 256, (g, w, h) => {
    g.fillStyle = '#4aa6d8'; g.fillRect(0, 0, w, h);
    // each side's middle is at u = 0 (+x) or 0.5 (-x); `back` runs from the front of the side to its back
    const band = (c, dir, back, wd, col) => {
      g.fillStyle = col;
      for (const cc of c === 0 ? [0, 1] : [c]) {
        g.beginPath();
        const at = (b, v) => (cc + dir * (b - v * 0.07)) * w;          // slanting forward as it goes down, toward the legs
        g.moveTo(at(back - wd, 0), 0); g.lineTo(at(back + wd, 0), 0); g.lineTo(at(back + wd, 1), h); g.lineTo(at(back - wd, 1), h); g.fill();
      }
    };
    for (const [c, dir] of [[0, 1], [0.5, -1]]) {
      for (const [back, wd, col] of [[-0.21, 0.035, '#0b0d10'], [-0.15, 0.025, '#c9d84a'], [-0.06, 0.022, '#0b0d10'], [0.0, 0.03, '#b8dc48'], [0.07, 0.018, '#0b0d10'], [0.13, 0.03, '#d6dc5a'], [0.2, 0.03, '#0b0d10']]) band(c, dir, back, wd, col);
    }
    g.fillStyle = '#0b0d10'; g.fillRect(0, 0, w, h * 0.07);             // a dark collar round the top
    g.fillStyle = 'rgba(10,20,30,.6)'; g.fillRect(0, h * 0.82, w, h * 0.18);   // and a dark underside
    for (let k = 0; k < 700; k++) { g.fillStyle = `rgba(255,255,255,${R() * 0.1})`; g.fillRect(R() * w, R() * h, 2, 2); }
  });
  // the abdomen (a lathe: u around, 0 = the top, 0.25 = +x; v front 0 -> back 1): ten black
  // segments, each with a pair of blue spots on top, a smaller pair behind, blue on the sides,
  // and a thin pale ring at each joint
  const segs = 10, segAt = (k) => [0, 0.06, 0.13, 0.24, 0.35, 0.46, 0.57, 0.68, 0.79, 0.89, 1][k];
  const abdomen = wingTexture(256, 1024, (g, w, h) => {
    g.fillStyle = black; g.fillRect(0, 0, w, h);
    const spot = (u, v, rx, ry) => { for (const uu of [u, 1 - u]) { g.beginPath(); g.ellipse(uu * w, v * h, rx * w, ry * h, 0, 0, 7); g.fill(); } };
    for (let k = 0; k < segs; k++) {
      const a = segAt(k), b = segAt(k + 1), L = b - a;
      g.fillStyle = blue;
      if (k < 2) { g.fillRect(0, a * h, w, L * h * 0.85); g.fillStyle = black; g.fillRect(w * 0.42, a * h, w * 0.16, L * h); continue; }   // the waist: mostly blue
      spot(0.07, a + L * 0.3, 0.06, L * 0.24);                        // the big pair on top
      spot(0.05, a + L * 0.75, 0.035, L * 0.12);                      // a small pair behind
      spot(0.25, a + L * 0.45, 0.07, L * 0.3);                        // the sides
      g.fillStyle = 'rgba(140,200,240,.5)'; g.fillRect(0, b * h - 3, w, 2);   // the joint
    }
  });
  // a wing (span along +x from the hinge, the leading edge along z = 0, the trailing edge behind):
  // a clear membrane, amber at the root, the costa along the front, longitudinal veins fanning out,
  // cross veins between them, a fine net of cells toward the trailing edge and the pterostigma
  const wing = wingTexture(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const m = g.createLinearGradient(0, 0, w, 0);
    m.addColorStop(0, 'rgba(190,150,70,.5)'); m.addColorStop(0.12, 'rgba(210,225,235,.2)'); m.addColorStop(1, 'rgba(220,232,240,.16)');
    g.fillStyle = m; g.fillRect(0, 0, w, h);
    const line = (pts, lw, col) => { g.lineWidth = lw; g.strokeStyle = col; g.beginPath(); g.moveTo(pts[0][0] * w, pts[0][1] * h); for (const [x, y] of pts.slice(1)) g.lineTo(x * w, y * h); g.stroke(); };
    // the longitudinal veins: v(x) for each, fanning back from the root
    const veins = [0.02, 0.07, 0.13, 0.22, 0.34, 0.48, 0.62, 0.78].map((v, i) => (x) => 0.02 + (v - 0.02) * (0.25 + 0.75 * Math.pow(Math.min(1, x / 0.35), 0.5)) + (i ? Math.sin(x * 3 + i) * 0.015 : 0));
    const vc = 'rgba(30,34,40,.85)';
    veins.forEach((f, i) => line(Array.from({ length: 33 }, (_, k) => [k / 32, f(k / 32)]), i === 0 ? 5 : i < 3 ? 2.6 : 1.8, vc));
    line([[0, 0.012], [1, 0.012]], 6, 'rgba(20,22,26,.95)');          // the costa, heavy along the front
    g.lineCap = 'round';
    for (let i = 0; i < veins.length - 1; i++) {                       // the cross veins, closer toward the tip
      for (let x = 0.04 + R() * 0.02; x < 0.98; x += 0.012 + R() * 0.012) {
        const x2 = x + (R() - 0.5) * 0.008;
        line([[x, veins[i](x)], [x2, veins[i + 1](x2)]], 1, 'rgba(30,34,40,.7)');
      }
    }
    // the net behind the last vein: a jittered grid joined into little polygons
    const cols = 90, rows = 9, P = [];
    for (let r = 0; r <= rows; r++) { P[r] = []; for (let c = 0; c <= cols; c++) { const x = c / cols; P[r][c] = [x + (R() - 0.5) * 0.006, veins[7](x) + (r / rows) * (1 - veins[7](x)) + (R() - 0.5) * 0.02]; } }
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
      if (c < cols) line([P[r][c], P[r][c + 1]], 0.9, 'rgba(30,34,40,.6)');
      if (r < rows) line([P[r][c], P[r + 1][c]], 0.9, 'rgba(30,34,40,.6)');
    }
    g.fillStyle = 'rgba(30,18,8,1)'; g.beginPath(); g.roundRect(w * 0.8, 0, w * 0.09, h * 0.1, 5); g.fill();   // the pterostigma
    g.fillStyle = 'rgba(190,120,30,1)'; g.beginPath(); g.roundRect(w * 0.806, h * 0.018, w * 0.078, h * 0.06, 4); g.fill();
  });
  // a wing outline: span `len`, `chord` deep; `hind` gives the broad rounded base of a hind wing
  const wingGeo = (len, chord, hind) => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.bezierCurveTo(len * 0.4, 0.02, len * 0.85, 0.02, len * 0.97, -chord * 0.12);           // the leading edge
    s.bezierCurveTo(len * 1.01, -chord * 0.35, len * 0.97, -chord * 0.75, len * 0.86, -chord * 0.82);   // the round tip
    if (hind) s.bezierCurveTo(len * 0.55, -chord * 0.95, len * 0.3, -chord * 1.0, len * 0.12, -chord * 0.95).bezierCurveTo(len * 0.04, -chord * 0.85, 0, -chord * 0.45, 0, -chord * 0.12);
    else s.bezierCurveTo(len * 0.55, -chord * 0.95, len * 0.2, -chord * 0.7, len * 0.05, -chord * 0.32).lineTo(0, -chord * 0.12);
    s.closePath();
    const geo = new THREE.ShapeGeometry(s, 40), p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      uv.setXY(i, x / len, 1 + y / chord);                             // canvas y runs down: the front is v = 1
      p.setXYZ(i, x, Math.sin((x / len) * Math.PI) * 0.03 - (y / chord) * (y / chord) * 0.03, y);   // a slight camber
    }
    geo.computeVertexNormals();
    return geo;
  };
  // the abdomen's profile: radius along its length, swollen at the waist, pinched, clubbed at the tip
  const LEN = 2.15, prof = [[0, 0.01], [0.03, 0.12], [0.1, 0.14], [0.2, 0.12], [0.3, 0.075], [0.5, 0.072], [0.75, 0.078], [0.88, 0.09], [0.95, 0.08], [0.99, 0.05], [1, 0.005]];
  const curve = new THREE.CatmullRomCurve3(prof.map(([v, r]) => V(r, v, 0)));
  const abdomenGeo = new THREE.LatheGeometry(curve.getPoints(80).map((p) => new THREE.Vector2(Math.max(0.004, p.x), p.y * LEN)), 24)
    .rotateX(-Math.PI / 2).scale(1, 0.92, 1);                          // runs back along -z, u = 0 on top
  // a leg on the +x side, built at its hip: femur forward and down, tibia folded back, a clawed foot, spines
  const legGeo = (fwd, sc) => {
    const a = V(0, 0, 0), b = V(0.14 * sc, -0.2 * sc, (0.05 + fwd * 0.1) * sc), c = V(0.2 * sc, -0.36 * sc, (0.22 + fwd * 0.12) * sc), d = V(0.15 * sc, -0.42 * sc, (0.38 + fwd * 0.1) * sc);
    const parts = [smoothLimb(a, b, 0.035, 0.03, black), smoothLimb(b, c, 0.028, 0.02, black), smoothLimb(c, d, 0.018, 0.01, '#1a1d22'), ellipsoid(0.032, 0.032, 0.032, b, black, 8),
      ...[-1, 1].map((k) => rod(d, d.clone().add(V(k * 0.02, -0.035, 0.03)), 0.008, 0.002, black))];
    for (const [p, q, n] of [[a, b, 5], [b, c, 9]]) for (let k = 0; k < n; k++) {   // two rows of spines
      const at = p.clone().lerp(q, 0.1 + 0.85 * k / n), dir = V((k % 2 ? 1 : -0.3), -0.2, 0.8).normalize();
      parts.push(rod(at, at.clone().addScaledVector(dir, 0.05 + R() * 0.02), 0.006, 0.0015, black));
    }
    return merge(parts);
  };
  const legs = [];
  [[0.58, 1, 0.75], [0.46, 0.5, 0.85], [0.34, 0, 0.95]].forEach(([z, fwd, sc]) => { for (const s of [-1, 1]) legs.push([s, z, fwd, sc]); });
  const parts = [
    ellipsoid(0.12, 0.09, 0.08, V(0, -0.04, 1.0), '#7cc0e4', 16),      // the face (frons), pale blue
    ellipsoid(0.1, 0.06, 0.06, V(0, -0.14, 0.98), '#c8d890', 14),       // the lip below, a little yellow
    ellipsoid(0.08, 0.035, 0.05, V(0, -0.2, 0.95), '#2a3030', 12),      // the jaws
    ellipsoid(0.035, 0.03, 0.03, V(0, 0.08, 1.04), black, 10),          // the vertex between the eyes
    ellipsoid(0.16, 0.14, 0.1, V(0, 0.02, 0.78), black, 14),            // the back of the head
    ellipsoid(0.13, 0.12, 0.1, V(0, -0.02, 0.68), '#24303a', 12),       // the neck (prothorax)
    ...[-1, 1].map((s) => rod(V(s * 0.04, 0.12, 1.0), V(s * 0.09, 0.2, 1.1), 0.012, 0.004, black)),   // tiny bristle antennae
    ellipsoid(0.07, 0.035, 0.04, V(0, 0.27, 0.46), black, 8),          // the wing roots
    ellipsoid(0.07, 0.035, 0.04, V(0, 0.27, 0.26), black, 8),
  ];
  for (let k = 0; k < 60; k++) {                                       // pale hairs on the thorax
    const d = V(R() - 0.5, R() * 0.8 - 0.3, R() - 0.5).normalize(), at = V(0, 0, 0.38).add(d.clone().multiply(V(0.24, 0.27, 0.3)));
    parts.push(rod(at, at.clone().addScaledVector(d, 0.04 + R() * 0.04), 0.006, 0.0015, hair));
  }
  return {
    eye, thorax, abdomen, wing,
    eyeGeo: shellGrid(40, 28).scale(0.22, 0.22, 0.2),
    // the thorax: the synthorax's high sloping back, flat sides and a keel underneath (sculpted: the paint stays)
    thoraxGeo: sculpt(shellGrid(40, 28), (p) => {
      p.x *= 0.9 + 0.1 * Math.abs(p.y);
      if (p.y > 0) p.y *= 1 + 0.1 * bump((p.z + 0.2) ** 2, 0.5); else p.y *= 1 - 0.12 * (1 - bump(p.x * p.x, 0.25));
    }).rotateY(Math.PI).scale(0.24, 0.27, 0.3).rotateX(-0.35).translate(0, 0, 0.38),
    abdomenGeo: seamed(abdomenGeo, 0, LEN, 10, 0.08).translate(0, 0.0, 0.1),   // its ten segments
    foreGeo: wingGeo(2.0, 0.42, false), hindGeo: wingGeo(1.9, 0.56, true),
    // the claspers at the tip of the abdomen (they ride on it)
    claspers: merge([...[-1, 1].map((s) => rod(V(s * 0.02, 0.02, -0.04), V(s * 0.05, 0.0, -0.18), 0.02, 0.006, black)), rod(V(0, -0.02, -0.04), V(0, -0.05, -0.12), 0.015, 0.005, black)]).translate(0, 0, 0.1 - LEN),
    body: merge(parts), legs: merge(legs.map(([s, z, fwd, sc]) => { const g = legGeo(fwd, sc); if (s < 0) g.scale(-1, 1, 1); return g.translate(s * 0.07, -0.2, z); })).translate(0, -DF_HIP.y, -DF_HIP.z),   // (built about the hips: they swing from there)
  };
}
// Perched, its legs swing down and back about the hips by DF_PERCH_LEGS radians, which brings all six claws level.
// Where they stand then, read off the legs (model units): `y` under its middle, `z` ahead of it, and each claw (x, z)
// round that point. Perched, its body is drawn back by `z` so its claws stand round its middle (the perch spot).
const DF_HIP = V(0, -0.2, 0.46), DF_PERCH_LEGS = 0.34;
function dragonflyFeet(legs) {
  const p = legs.attributes.position, c = Math.cos(DF_PERCH_LEGS), s = Math.sin(DF_PERCH_LEGS), ys = [], zs = [];
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); ys.push(y * c - z * s + DF_HIP.y); zs.push(y * s + z * c + DF_HIP.z); }
  const low = Math.min(...ys), tips = [];   // each claw's lowest point
  for (let i = 0; i < p.count; i++) {
    if (ys[i] > low + 0.05) continue;
    const t = tips.find((q) => Math.hypot(q.x - p.getX(i), q.z - zs[i]) < 0.1);
    if (!t) tips.push({ x: p.getX(i), y: ys[i], z: zs[i] }); else if (ys[i] < t.y) Object.assign(t, { x: p.getX(i), y: ys[i], z: zs[i] });
  }
  const z = tips.reduce((a, q) => a + q.z, 0) / tips.length;
  return { y: -low, z, claws: tips.map((q) => [q.x, q.z - z]) };
}

export function buildDragonfly() {
  const G = (GEO.dragonfly ||= dragonflyParts()), M = mats(), low = isLowGfx();
  if (!M.dfEye) {
    M.dfEye = new THREE.MeshPhysicalMaterial({ map: G.eye, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, ...(low ? {} : { normalMap: bugNormalMap('ommatidia', 3), normalScale: new THREE.Vector2(0.75, 0.75) }) });
    M.dfThorax = new THREE.MeshStandardMaterial({ map: G.thorax, roughness: 0.46, ...(low ? {} : { normalMap: bugNormalMap('velvet', 3), normalScale: new THREE.Vector2(0.32, 0.32) }) });
    M.dfAbdomen = new THREE.MeshStandardMaterial({ map: G.abdomen, roughness: 0.26, metalness: 0.14, ...(low ? {} : { normalMap: bugNormalMap('chitin', 3), normalScale: new THREE.Vector2(0.38, 0.38) }) });
    M.dfWing = new THREE.MeshStandardMaterial({ map: G.wing, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.12, metalness: 0.2, depthWrite: false });
    M.dfLeg = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05 });
    standOut(M.dfEye, { base: 0.3, rim: 0.5, sheen: 0.32, eye: true }); standOut(M.dfThorax, { base: 0.2, rim: 0.45, sheen: 0.16 }); standOut(M.dfAbdomen, { base: 0.25, rim: 0.45, sheen: 0.22 });
    standOut(M.dfWing, { base: 0.25, rim: 0.4 }); standOut(M.dfLeg, { base: 0.12, rim: 0.3, sheen: 0.12 });
  }
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  const add = (parent, geo, mat, at) => { const m = new THREE.Mesh(geo, mat); if (at) m.position.copy(at); parent.add(m); return m; };
  add(body, G.body, M.dfLeg);
  const thorax = add(body, G.thoraxGeo, M.dfThorax);
  const face = eyeGroup(body, [-1, 1].map((s) => { const e = add(body, G.eyeGeo, M.dfEye, V(s * 0.13, 0.1, 0.86)); e.rotation.set(0, s * 0.4, -s * 0.25); return e; }));
  const legs = add(body, G.legs, M.dfLeg, DF_HIP);
  legs.name = 'legs';
  const feet = (G.feet ||= dragonflyFeet(G.legs));
  // the abdomen hangs from the back of the thorax and sways a little
  const tail = new THREE.Group();
  tail.position.set(0, -0.02, 0.12);
  tail.name = 'tail';
  body.add(tail);
  add(tail, G.abdomenGeo, M.dfAbdomen, V(0, 0, -0.12));
  add(tail, G.claspers, M.dfLeg, V(0, 0, -0.12));
  // four wings, each on a hinge at its root: the forewings ahead of the hind ones
  const wings = [];
  for (const [geo, z, fore] of [[G.foreGeo, 0.52, true], [G.hindGeo, 0.28, false]]) for (const s of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set(s * 0.08, 0.27, z);
    hinge.rotation.y = s * (fore ? -0.1 : 0.14);                       // the forewings sweep forward a touch, the hind ones back
    hinge.name = 'wing';
    const m = add(hinge, geo, M.dfWing);
    m.scale.x = s;
    body.add(hinge);
    wings.push({ s, fore, hinge });
  }

  let t = 0, dart = 0, glide = 0, perch = 0;
  // its beam and whirlwind (attack-motion "throw", src/attack-motion.js). Winding up the rotor, its wings
  // stop dead and its tail curls up and forward over its back, holding quivering; the beam snaps the tail straight,
  // stretched along it, then it rocks back (knocked back if it hit, nose dipping if it missed) and the wings restart,
  // fore pair first. Winding up the whirlwind its wings beat faster and sweep forward as it leans back, freezing
  // there when the aim locks; flinging it they clap back and it lunges, then it is thrown back and up and bobs.
  const anim = (dt, e) => {
    t += dt;
    const A = e.atk, ph = A ? A.phase : 'idle', whirl = A && (A.key === 'whirl' || A.key === 'whirl-rest');
    let back = 0, lean = 0, curl = 0, sweep = 0, up = 0, len = 1, held = 0, shake = 0, fast = 0, restart = 1, hindRestart = 1;
    if (ph === 'build') {
      const c = coil(A.k, A.style.hold, A.style.over) * A.vary;
      held = Math.min(1, c);
      shake = A.still ? 0 : quiver(A.k, A.t, e.phase) * A.quiet;
      if (whirl) { lean = -0.26 * c; sweep = 0.6 * c; fast = held; restart = A.lockT >= 0 ? 0 : 1; hindRestart = restart; }
      else { back = -0.15 * c; curl = 1.1 * c; restart = hindRestart = 1 - Math.min(1, A.pt / 0.08); }
    } else if (ph === 'swing') {
      const s = snap(Math.min(1, A.pt / A.style.strike), A.tier.over);
      held = 1; restart = hindRestart = 0;
      len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * Math.min(1, s);
      if (whirl) { sweep = 0.6 * (1 - s) - 0.8 * s; back = 0.2 * s * A.vary; lean = -0.26 * (1 - s) * A.vary; }
      else { back = -0.15 * (1 - s) * A.vary; curl = 1.1 * (1 - s) * A.vary; }
    } else if (ph === 'recoil') {
      const u = Math.min(1, A.k / A.tier.end), rk = knobs().recoilKick;
      const b = settle(u, A.style.bounces, A.style.damp) * (whirl ? 1 : Math.min(1, A.pt / 0.05));
      const bell = recoilBell(u);
      restart = Math.min(1, A.k * 2.5); hindRestart = Math.min(1, Math.max(0, A.k * 2.5 - 0.4)); held = 1 - restart;
      if (whirl) {
        back = -0.19 * rk * b; up = 0.38 * rk * b; lean = -0.52 * rk * b; curl = 0.72 * rk * b; sweep = -0.78 * rk * b;
        fast = Math.max(fast, bell * 1.4);
        len = 1 - A.tier.squash * bell;
      } else if (A.hit) { back = -0.2 * b; lean = -0.35 * b; curl = 0.3 * b; }
      else { lean = 0.2 * b; curl = 0.3 * b; back = 0.1 * b; }
    }
    const roll = ph === 'recoil' && whirl ? A.side * 0.28 * knobs().recoilKick * recoilBell(Math.min(1, A.k / A.tier.end)) : 0;
    const g = ph === 'idle' && (e.perched || Math.sin(t * 0.9 + e.phase) > 0.8) ? 1 : 0;   // every few seconds it holds its wings up still and glides for a moment
    glide += (g - glide) * (1 - Math.exp(-10 * dt));
    // perched (the perch word): its legs reach down to grip, its body settles onto them, still, its tail lifts and its wings
    // stay up; eased in as it lands and out as it takes off (Reduce effects: no easing, it just sits)
    const sits = e.perched ? 1 : 0;
    perch = A?.quiet < 1 ? sits : perch + (sits - perch) * (1 - Math.exp(-LOOK.num('dragonfly-perch-ease', 8) * dt));
    const speed = Math.hypot(e.vel.x, e.vel.z);
    dart += (Math.min(1, speed * 4) - dart) * (1 - Math.exp(-6 * dt));
    const idle = (1 - held) * (1 - perch), wingUp = LOOK.num('dragonfly-wings-held', 0.4);
    for (const W of wings) {
      // fore and hind beat out of step, a quarter turn apart; a dragonfly's wings are a blur
      const a = Math.sin(t * (70 + 40 * fast) + (W.fore ? 0 : Math.PI * 0.6)), amp = (W.fore ? restart : hindRestart) * (1 - glide);
      W.hinge.rotation.z = W.s * (0.05 + (wingUp - 0.05) * glide + a * 0.55 * amp);   // held still (gliding, perched), they are held up
      W.hinge.rotation.x = a * 0.25 * amp * (W.fore ? 1 : -1);        // the wings twist through the stroke
      W.hinge.rotation.y = W.s * ((W.fore ? -0.1 : 0.14) - sweep + 0.48 * (e?.entryK || 0));
    }
    legs.rotation.x = (-0.1 + Math.sin(t * 2.1 + e.phase) * 0.05) * (1 - perch) + DF_PERCH_LEGS * perch;
    tail.rotation.x = (Math.sin(t * 1.7 + e.phase) * 0.05 + dart * 0.08) * idle + curl + shake * 0.1 + LOOK.num('dragonfly-perch-tail', 1.1) * perch;
    tail.rotation.y = Math.sin(t * 1.3 + e.phase) * 0.04 * idle;
    // its claws on the top read under them (e.perchFloor), round its middle: its body is drawn that far down and back (its hit sphere stays where it is)
    const sc = e.mesh?.scale.y, plant = perch && Number.isFinite(e.perchFloor) && sc > 1e-4 ? (e.perchFloor - e.pos.y) / sc + feet.y : 0;
    body.position.y = Math.sin(t * 3 + e.phase) * 0.06 * (1 - dart * 0.5) * idle + up + plant * perch;
    body.position.z = back - feet.z * perch - 0.5 * (e?.entryK || 0);
    const kick = A ? 0 : Math.max(0, e.firedT || 0, e.whirlKick || 0) * 1.6;   // (a model with no attack clock, a preview: its beam or whirlwind fired, it rocks back, tail flicking)
    body.rotation.x = 0.1 * dart * idle + Math.sin(t * 2.3 + e.phase) * 0.03 * idle + lean - kick + shake * 0.04;   // nose down to dart
    tail.rotation.x += kick * 0.8;
    body.rotation.z = (ph === 'recoil' ? 0 : Math.sin(t * 1.1 + e.phase) * 0.04 * idle) + shake * 0.03 + roll;
    stretch(body, len);
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = 0; dart = 0; glide = 0; perch = 0; stretch(body, 1); body.position.set(0, 0, 0); restEyes(face); };
  anim.feet = feet;
  return {
    body: outer, face: new THREE.Group(), anim,
    deathRig: { detach: [...wings.map((w) => ({ mesh: w.hinge, mode: 'flutter' })), tail], split: [thorax, tail], eyes: face },
  };
}

// ------------------------------------------------------------------ praying mantis
// A green praying mantis, after the reference sheet (act 3): a long neck (the prothorax) rising
// from a short thorax to a triangular head with two big yellow-green eyes (each with its dark
// pseudopupil), brown-tipped jaws and long thin antennae; raptorial forelegs (a long coxa, a thick
// femur with two rows of brown-tipped spines and a spined tibia folding back against it, ending in a
// hook) held up in prayer; four long thin walking legs; and a long, broad, segmented abdomen under
// two leaf-green wings veined like a leaf, its tip curling up. It stalks on its four legs; to swat
// it rears up with its forelegs raised and opened wide, then lunges and snaps them shut.
// About 3.2 radii long, its head 1.2 radii up; its feet are at its origin.
const MANTIS = { head: V(0, 1.2, 1.15), tail: V(0, 0.8, -1.93), shoulder: V(0.1, 0.98, 0.9), neck: V(0, 1.05, 1.0) };
function mantisParts() {
  const R = seeded(71), green = '#6aa826', dark = '#4a7c1c', pale = '#94c440', spine = '#9a6a2a';
  const bend = (z) => { const t = Math.max(0, -z / 1.9); return 0.22 * t * t; };   // the abdomen's tip curls up
  // the abdomen (a lathe: u around, 0 = the top; v front 0 -> back 1): green segments with darker
  // joints, a paler belly stripe and fine speckles
  const abdomen = wingTexture(256, 1024, (g, w, h) => {
    g.fillStyle = green; g.fillRect(0, 0, w, h);
    const belly = g.createLinearGradient(0, 0, w, 0);
    belly.addColorStop(0.3, 'rgba(200,228,120,0)'); belly.addColorStop(0.5, 'rgba(200,228,120,.75)'); belly.addColorStop(0.7, 'rgba(200,228,120,0)');
    g.fillStyle = belly; g.fillRect(0, 0, w, h);
    for (let k = 1; k < 9; k++) {
      const y = h * (0.04 + k * 0.105);
      g.fillStyle = 'rgba(60,96,24,.8)'; g.fillRect(0, y, w, 5);
      g.fillStyle = 'rgba(210,236,140,.45)'; g.fillRect(0, y + 5, w, 3);
    }
    for (let k = 0; k < 1400; k++) { g.fillStyle = `rgba(${40 + R() * 40 | 0},${80 + R() * 40 | 0},20,${R() * 0.25})`; g.fillRect(R() * w, R() * h, 2, 2); }
  });
  // a wing (u along it from the shoulder, v across): translucent leaf green, a stout midrib, side veins
  // branching off it and a net of fine cells, the leading edge a little brighter
  const wing = wingTexture(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const m = g.createLinearGradient(0, 0, 0, h);
    m.addColorStop(0, 'rgba(176,220,96,.95)'); m.addColorStop(0.5, 'rgba(140,196,70,.85)'); m.addColorStop(1, 'rgba(120,180,60,.7)');
    g.fillStyle = m; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(70,110,30,.8)'; g.lineCap = 'round';
    g.lineWidth = 5; g.beginPath(); g.moveTo(0, h * 0.32); g.bezierCurveTo(w * 0.4, h * 0.36, w * 0.75, h * 0.42, w, h * 0.5); g.stroke();
    g.lineWidth = 2;
    for (let k = 1; k < 14; k++) {                                   // side veins off the midrib, both ways
      const x = w * k / 14, y = h * (0.32 + 0.18 * k / 14);
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w * 0.04, y + s * h * 0.2, x + w * 0.09, y + s * h * 0.45); g.stroke(); }
    }
    g.strokeStyle = 'rgba(70,110,30,.35)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 9 + R() * 6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (R() - 0.5) * 8, h); g.stroke(); }
    g.fillStyle = 'rgba(230,250,170,.5)'; g.fillRect(0, 0, w, 6);
  });
  // an eye: yellow-green, brighter at the front, fine facets and the dark pseudopupil looking at you (+z: u = 0.25)
  const eye = wingTexture(512, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w * 0.25, h * 0.5, 4, w * 0.25, h * 0.5, w * 0.4);
    gr.addColorStop(0, '#e8f070'); gr.addColorStop(0.6, '#b4d040'); gr.addColorStop(1, '#6a9a28');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) for (let x = (y / 3) % 2 ? 1.5 : 0; x < w; x += 3) { g.fillStyle = `rgba(255,255,200,${0.08 + R() * 0.12})`; g.fillRect(x, y, 1.4, 1.4); }
    g.fillStyle = '#100c08'; g.beginPath(); g.ellipse(w * 0.25, h * 0.5, 9, 12, 0, 0, 7); g.fill();
  });
  // the abdomen's profile, front to back: narrow at the waist, broad in the middle, tapering to the tip
  const LEN = 1.95, prof = [[0, 0.04], [0.04, 0.12], [0.15, 0.18], [0.4, 0.22], [0.65, 0.2], [0.85, 0.13], [0.97, 0.06], [1, 0.01]];
  const curve = new THREE.CatmullRomCurve3(prof.map(([v, r]) => V(r, v, 0)));
  const abdomenGeo = new THREE.LatheGeometry(curve.getPoints(60).map((p) => new THREE.Vector2(Math.max(0.006, p.x), p.y * LEN)), 20).rotateX(-Math.PI / 2).scale(1.15, 0.85, 1);
  seamed(abdomenGeo, 0, LEN, 7, 0.05);   // seven overlapping segments (round its own axis, before it bends)
  const ap = abdomenGeo.attributes.position;
  for (let i = 0; i < ap.count; i++) ap.setY(i, ap.getY(i) + 0.58 + bend(ap.getZ(i)));
  abdomenGeo.translate(0, 0, 0.02).computeVertexNormals();
  // the wings: a long leaf each, lying over the abdomen, overlapping down the middle
  const leaf = new THREE.Shape().moveTo(0, 0).bezierCurveTo(0.5, 0.2, 1.3, 0.24, 1.75, 0.05).bezierCurveTo(1.3, -0.02, 0.5, -0.04, 0, 0);
  const wingGeo = new THREE.ShapeGeometry(leaf, 24);
  { const p = wingGeo.attributes.position, uv = wingGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getY(i), z = 0.3 - u;
      uv.setXY(i, u / 1.75, 1 - v / 0.24);
      p.setXYZ(i, 0.02 + v * 0.9, 0.79 + bend(z) - v * v * 1.2 + Math.sin((u / 1.75) * Math.PI) * 0.03, z);
    }
    wingGeo.computeVertexNormals(); }
  const body = [
    ellipsoid(0.17, 0.15, 0.3, V(0, 0.62, 0.18), green, 16),           // the thorax
    tube([V(0, 0.64, 0.36), V(0, 0.8, 0.6), V(0, 0.98, 0.86), V(0, 1.1, 1.04)], 0.075, green, 16),   // the neck (prothorax)
    ellipsoid(0.1, 0.07, 0.15, V(0, 0.98, 0.86), green, 14),            // its collar, where the forelegs join
    rod(V(-0.04, 0.6 + bend(-1.95), -1.9), V(-0.08, 0.66 + bend(-2.1), -2.05), 0.025, 0.008, dark),   // cerci at the tip
    rod(V(0.04, 0.6 + bend(-1.95), -1.9), V(0.08, 0.66 + bend(-2.1), -2.05), 0.025, 0.008, dark),
  ];
  const head = [                                                        // its own mesh: it turns to watch you before the body does (buildMantis)
    ellipsoid(0.2, 0.1, 0.07, V(0, 1.25, 1.13), green, 18),             // the head: a triangle, broad across the top...
    ellipsoid(0.12, 0.08, 0.06, V(0, 1.15, 1.15), green, 14),
    ellipsoid(0.06, 0.07, 0.05, V(0, 1.06, 1.16), pale, 12),            // ...narrowing to the mouth
    ellipsoid(0.04, 0.035, 0.035, V(0, 0.99, 1.17), '#b08038', 10),     // jaws
    ...[-1, 1].map((s) => rod(V(s * 0.015, 0.99, 1.18), V(s * 0.035, 0.95, 1.2), 0.016, 0.004, '#7a4a1c')),
    ...[-1, 1].map((s) => tube([V(s * 0.05, 1.3, 1.2), V(s * 0.12, 1.6, 1.32), V(s * 0.28, 1.95, 1.3), V(s * 0.46, 2.2, 1.12)], 0.012, '#9cb84a', 14)),   // antennae
    ...[0, 1, 2].map((k) => ellipsoid(0.02, 0.02, 0.02, V((k - 1) * 0.04, 1.33, 1.16), '#dfe890', 6)),                // the three little ocelli
  ];
  for (let k = 0; k < 24; k++) {                                        // little bumps down the neck
    const t = R(), at = V(0, 0.64, 0.36).lerp(V(0, 1.1, 1.04), t).add(V((R() - 0.5) * 0.1, 0.06, 0));
    body.push(rod(at, at.clone().add(V(0, 0.03, 0.01)), 0.008, 0.002, dark));
  }
  // a walking leg on the +x side, built at its hip: the femur up and out to the knee, the tibia down to the floor
  const walkLeg = (fwd, hipY) => {
    const a = V(0, 0, 0), b = V(0.42, 0.24, fwd * 0.12), c = V(0.72, -hipY + 0.04, fwd * 0.4), d = V(0.82, -hipY, fwd * 0.5);
    const parts = [smoothLimb(a, b, 0.035, 0.03, green), smoothLimb(b, c, 0.026, 0.02, green), smoothLimb(c, d, 0.016, 0.012, '#a8c858'), ellipsoid(0.03, 0.03, 0.03, b, dark, 8)];
    for (let k = 0; k < 5; k++) { const at = b.clone().lerp(c, 0.15 + k * 0.17); parts.push(rod(at, at.clone().add(V(0.02, 0.02, 0.03)), 0.006, 0.0015, spine)); }
    parts.push(rod(d, d.clone().add(V(0.03, -0.01, 0.05)), 0.008, 0.003, '#6a4a1c'));
    return merge(parts);
  };
  // the raptorial foreleg on the +x side, three segments each built along +z from its own joint
  const coxa = merge([smoothLimb(V(0, 0, 0), V(0, 0, 0.38), 0.05, 0.045, green), ellipsoid(0.05, 0.05, 0.05, V(0, 0, 0.38), pale, 8)]);
  const femurParts = [ellipsoid(0.055, 0.075, 0.27, V(0, -0.01, 0.25), green, 14)];
  for (let k = 0; k < 9; k++) for (const s of [-1, 1]) {               // two rows of spines along its inner edge
    const z = 0.08 + k * 0.045, at = V(s * 0.025, -0.07, z), len = 0.05 + (k % 3 === 1 ? 0.04 : 0) + R() * 0.015;
    femurParts.push(rod(at, at.clone().add(V(s * 0.01, -len, 0.015)), 0.011, 0.002, k % 2 ? spine : '#c09040'));
  }
  const tibiaParts = [ellipsoid(0.035, 0.045, 0.2, V(0, 0, 0.19), pale, 12), rod(V(0, 0, 0.36), V(0, -0.06, 0.44), 0.02, 0.004, '#7a4a1c')];   // ...and its hook
  for (let k = 0; k < 7; k++) { const at = V(0, -0.035, 0.06 + k * 0.045); tibiaParts.push(rod(at, at.clone().add(V(0, -0.045, -0.01)), 0.009, 0.0015, spine)); }
  return {
    abdomen, wing, eye, abdomenGeo, wingGeo, body: merge(body), head: merge(head), coxa, femur: merge(femurParts), tibia: merge(tibiaParts),
    eyeGeo: shellGrid(28, 20).scale(0.1, 0.11, 0.1),
    legs: [{ z: 0.26, fwd: 1, y: 0.58 }, { z: 0.06, fwd: -1, y: 0.56 }].map((L) => ({ ...L, geo: walkLeg(L.fwd, L.y) })),
  };
}

// the pose of the forelegs: shoulder pitch, femur and tibia folds (radians; see buildMantis)
const PRAY = [1.1, -2.0, 2.75], RAISED = [0.1, -1.4, 1.1], STRUCK = [1.35, -1.15, 2.95], LIMP = [1.5, -0.6, 2.2];
export function buildMantis({ dead = false } = {}) {
  const G = (GEO.mantis ||= mantisParts()), M = mats(), low = isLowGfx();
  if (!M.mtAbdomen) {
    M.mtAbdomen = new THREE.MeshStandardMaterial({ map: G.abdomen, roughness: 0.4, ...(low ? {} : { normalMap: bugNormalMap('chitin', 3), normalScale: new THREE.Vector2(0.32, 0.32) }) });
    M.mtWing = new THREE.MeshStandardMaterial({ map: G.wing, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.35, depthWrite: false });
    M.mtEye = new THREE.MeshPhysicalMaterial({ map: G.eye, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, ...(low ? {} : { normalMap: bugNormalMap('ommatidia', 3), normalScale: new THREE.Vector2(0.7, 0.7) }) });
    M.mtBody = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });
    standOut(M.mtAbdomen, { base: 0.25, rim: 0.5, sheen: 0.14 }); standOut(M.mtWing, { base: 0.25, rim: 0.4 }); standOut(M.mtEye, { base: 0.3, rim: 0.4, sheen: 0.3, eye: true }); standOut(M.mtBody, { base: 0.2, rim: 0.45, sheen: 0.14 });
  }
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  const add = (parent, geo, mat, at) => { const m = new THREE.Mesh(geo, mat); if (at) m.position.copy(at); parent.add(m); return m; };
  add(body, G.body, M.mtBody);
  add(body, G.abdomenGeo, M.mtAbdomen);
  for (const s of [-1, 1]) { const w = add(body, G.wingGeo, M.mtWing); w.scale.x = s; w.position.y = s * 0.004; }
  // the head turns on the neck's top (NECK): the pivot sits there, its parts keep their coordinates inside
  const neck = new THREE.Group(), skull = new THREE.Group();
  neck.name = 'neck'; neck.position.copy(MANTIS.neck); skull.position.copy(MANTIS.neck).negate();
  neck.add(skull); body.add(neck);
  add(skull, G.head, M.mtBody);
  const mtEyes = [-1, 1].map((s) => { const e = add(skull, G.eyeGeo, M.mtEye, V(s * 0.19, 1.24, 1.13)); e.rotation.y = s * 0.55; return e; });
  const face = dead ? null : eyeGroup(skull, mtEyes);
  const tail = new THREE.Object3D();                                   // the tip of the abdomen (the worm comes out here)
  tail.position.copy(MANTIS.tail);
  body.add(tail);
  const fore = [-1, 1].map((s) => {
    const shoulder = new THREE.Group(), femur = new THREE.Group(), tibia = new THREE.Group();
    shoulder.position.set(s * MANTIS.shoulder.x, MANTIS.shoulder.y, MANTIS.shoulder.z);
    shoulder.rotation.y = s * 0.08;
    add(shoulder, G.coxa, M.mtBody);
    femur.position.z = 0.38; shoulder.add(femur); add(femur, G.femur, M.mtBody);
    tibia.position.z = 0.5; tibia.name = 'foreleg'; femur.add(tibia); add(tibia, G.tibia, M.mtBody);   // (named: its hook is the striking part, motion/contact-pose-is-on-the-hit)
    body.add(shoulder);
    return { s, shoulder, femur, tibia };
  });
  const legs = [];
  G.legs.forEach((L, pair) => [-1, 1].forEach((s) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.1, L.y, L.z);
    hip.scale.x = s;
    add(hip, L.geo, M.mtBody);
    body.add(hip);
    legs.push({ s, pair, hip, phase: (pair + (s > 0 ? 1 : 0)) % 2 ? Math.PI : 0 });
  }));
  const pose = (P) => { for (const F of fore) { F.shoulder.rotation.x = P[0]; F.femur.rotation.x = P[1]; F.tibia.rotation.x = P[2]; } };
  if (dead) {
    // a carcass: rolled onto its side, the legs crumpled, the forelegs limp
    pose(LIMP);
    for (const L of legs) { L.hip.rotation.z = L.s * -0.9; L.hip.rotation.x = 0.4 * (L.pair ? -1 : 1); }
    body.rotation.z = -1.3;
    body.position.y = 0.12;
    return { body: outer, face: new THREE.Group(), anim: null, rig: { body, tail } };
  }
  pose(PRAY);
  const stuck = LOOK.num('bug-attack-mantis-stuck', 0.15);   // s a missed swat leaves its forelegs out, crossed
  let t = 0, k = 0, walk = 1, rocked = 0, headTurn = 0;
  const P = [0, 0, 0];
  // its swat (attack-motion "swipe", src/attack-motion.js): rears and throws its forelegs open past raised, holds
  // them quivering, goes dead still; on the frame its swat is tested the forelegs are shut crossed and the body
  // lunged (one frame, smeared); landed, the forelegs pull back in an arc to prayer as the body
  // rocks back past upright; missed, they stay crossed and stuck out, head down, before it recovers
  const anim = (dt, e) => {
    t += dt;
    const speed = Math.hypot(e.vel.x, e.vel.z);
    k += (Math.min(1, speed * 6) - k) * (1 - Math.exp(-8 * dt));
    const A = e.atk, ph = A ? A.phase : 'idle';
    let z = 0, y = 0, rx = 0, cross = 0, len = 1, shake = 0;
    if (ph === 'build') {
      const c = coil(A.k, A.style.hold, A.style.over) * A.vary;      // open by 40% (0.12 s), past raised, then held
      for (let i = 0; i < 3; i++) P[i] = PRAY[i] + (RAISED[i] - PRAY[i]) * c;
      shake = (A.still ? 0 : 1) * quiver(A.k, A.t, e.phase) * A.quiet;
      z = -0.1 * c; y = 0.06 * c; rx = -0.27 * c + (lockBeat(A) ? 0.08 : 0);   // the lock: its head dips at you
    } else if (ph === 'swing') {
      // its swat is tested on the first swing frame, so the strike is the one-frame jump from the still coil:
      // forelegs shut and crossed, body lunged, from that frame on (a 0.05 s strike is a frame at 30 fps anyway)
      const b = 1 + A.tier.over;                                       // snap's end
      for (let i = 0; i < 3; i++) P[i] = RAISED[i] + (STRUCK[i] - RAISED[i]) * b;
      cross = b;
      z = -0.1 * A.vary + (0.45 * A.vary) * b; y = 0.06 * A.vary * (1 - b); rx = -0.22 * A.vary + 0.42 * b;
      len = 1 + (A.tier.stretch - 1) * 0.5 * b;
    } else if (ph === 'recoil') {
      // a miss leaves the forelegs out, crossed, `stuck` s longer (the punish window), its head down
      const span = Math.max(1e-3, A.len - A.style.follow), miss = !A.hit;
      const E = A.tier.end;                                            // (home by k = E, the last fifth is the window closing)
      const q = miss ? Math.max(0, Math.min(1, (A.k * span - stuck) / Math.max(1e-3, E * span - stuck))) : Math.min(1, A.k / E);
      const h = heavy(q), u = 1 - h, rock = Math.sin(Math.PI * q) * 0.14;
      mixPose(STRUCK, PRAY, u * 1.3, P, 0.15);                         // back to prayer, shoulder first, hook last
      P[0] += (RAISED[0] - PRAY[0]) * Math.sin(Math.PI * u) * 0.35;    // up and round in an arc
      cross = h;
      z = 0.35 * A.vary * h; rx = 0.2 * h - rock * (miss ? 0.4 : 1) + (miss ? 0.18 * h : 0);
    } else for (let i = 0; i < 3; i++) P[i] = PRAY[i];
    pose(P);
    for (const F of fore) {
      F.shoulder.rotation.x += Math.sin(t * 1.6 + e.phase) * 0.04 * walk + shake * 0.08;   // a slow sway as it watches you; tension in the hold
      F.tibia.rotation.x += shake * 0.1 + 0.42 * (e?.entryK || 0);
      F.shoulder.rotation.y = F.s * (0.08 - 0.3 * cross + 0.29 * (e?.entryK || 0));              // snapped shut past the middle: crossed
      F.tibia.scale.z = ph === 'swing' && A.pt < 1 / 30 && dt > 0 ? knobs().smear : 1;   // the smear on the strike frame itself (a held pose never smears)
    }
    const step = t * (3 + 10 * k);
    walk += ((ph === 'idle' ? 1 : 0) - walk) * (1 - Math.exp(-12 * dt));   // its walk eases out as it attacks
    for (const L of legs) {
      L.hip.rotation.y = Math.sin(step + L.phase) * 0.35 * k * walk;
      L.hip.rotation.z = Math.max(0, Math.cos(step + L.phase)) * 0.2 * k * walk;
    }
    // it rocks its body from side to side where it is (chase `sway` is the angle, enemies' `rock`), and its head turns on its neck to the jelly, ahead of the body
    e.lookAt = true;   // (asks enemies.js for e.look: which way the jelly lies from where it faces)
    rocked += ((e.rock || 0) - rocked) * (1 - Math.exp(-6 * dt));
    const rocking = Math.sin(t * LOOK.num('mantis-rock-rate', 5) + e.phase) * rocked * walk;
    headTurn += (THREE.MathUtils.clamp(e.look || 0, -LOOK.num('mantis-head-turn', 1.3), LOOK.num('mantis-head-turn', 1.3)) * walk - rocking * 0.6 - headTurn) * (1 - Math.exp(-14 * dt));   // (quicker than the body's turn, 10 a second capped at 6 radians: the head leads)
    neck.rotation.y = headTurn;
    body.rotation.x = rx;
    body.position.set(0, y, z);
    body.rotation.y = rocking * 0.6;
    body.rotation.z = Math.sin(step * 0.5) * 0.03 * k * walk + rocking * 0.2;
    stretch(body, len);
    if (A && face) eyes(face, A);
  };
  anim.reset = () => { t = 0; k = 0; walk = 1; rocked = 0; headTurn = 0; neck.rotation.y = 0; body.rotation.y = 0; P.fill(0); stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); for (const F of fore) { F.shoulder.rotation.y = F.s * 0.08; F.tibia.scale.z = 1; } if (face) restEyes(face); };
  return { body: outer, face: new THREE.Group(), anim, deathRig: { eyes: face } };
}

// ------------------------------------------------------------------ stag beetle
// The stag beetle (act 3), after the character sheet, in an iridescent green-black: long glossy wing
// cases (elytra) with a seam down the middle, fine ridges along them and a paler rim; an armoured
// pronotum with a groove down its middle and a tooth at each side corner, and a head with a raised
// crest and bulging compound eyes, thin metallic-green lines between the segments; big branched
// mandibles like antlers, curving up and in, prongs and a row of small teeth along the inside;
// elbowed antennae with comb tips; six long jointed legs with spiny tibiae and beaded feet ending in
// hooks; a low, long body. The shell shimmers through greens, blues and violets as it turns (the
// material's iridescence). Its mandibles part as it charges its electric ball between them (the
// charge-shot word: enemies.js draws the ball there, BALL_AT) and snap wide as it fires.
// About 3.3 radii long, mandible tips to wing tips (3x the jelly); its feet are at its origin.
// a sphere pushed toward a box (e < 1: boxier), for armour plates that meet edge to edge; lighter on top
function plate(sx, sy, sz, at, dark, light, e = 0.6, seg = 24) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.6)), p = g.attributes.position;
  const a = new THREE.Color(dark), b = new THREE.Color(light), c = new THREE.Color(), col = new Float32Array(p.count * 3);
  const f = (v) => Math.sign(v) * Math.pow(Math.abs(v), e);
  for (let i = 0; i < p.count; i++) {
    const x = f(p.getX(i)), y = f(p.getY(i)), z = f(p.getZ(i));
    c.copy(a).lerp(b, Math.max(0, y) * 0.9);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    p.setXYZ(i, x * sx + at.x, y * sy + at.y, z * sz + at.z);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g.toNonIndexed();
}
const STAG = { dark: '#030805', red: '#1a5a2c', armour: '#030604', armourLit: '#1a4a2a', gold: '#4f9a4a', ridge: '#1a4426', rim: '#2c6a3a', leg: '#0a1a10', mandible: '#123a20', tip: '#010302' };
// a gold edge line round the top and sides of a plate's cross-section (half-width w, height h) at z
const edge = (w, h, y, z) => tube(Array.from({ length: 13 }, (_, i) => { const a = -0.15 + (Math.PI + 0.3) * i / 12; return V(Math.cos(a) * w, y + Math.sin(a) * h, z); }), 0.012, STAG.gold, 24);
function beetleParts() {
  const C = STAG, elyY = (z) => 0.42 + 0.3 * Math.sqrt(Math.max(0, 1 - ((z + 0.32) / 0.8) ** 2));
  // the top of the wing cases' plate at (x, z): |x|^p + |y|^p + |z|^p = 1 with p = 2 / e
  const elytra = (x, z) => 0.42 + 0.3 * Math.max(0, 1 - Math.abs(x / 0.54) ** (2 / 0.78) - Math.abs((z + 0.32) / 0.8) ** (2 / 0.78)) ** (0.78 / 2);
  const shell = [
    plate(0.54, 0.3, 0.8, V(0, 0.42, -0.32), C.dark, C.red, 0.78),          // the wing cases
    tube(Array.from({ length: 10 }, (_, i) => { const z = 0.42 - i * 0.16; return V(0, elyY(z) + 0.004, z); }), 0.01, C.tip, 20),   // the seam down the middle
    // fine ridges along each wing case, then the paler rim round its edge
    ...[0.12, 0.24, 0.35].flatMap((x) => [-1, 1].map((s) => tube(Array.from({ length: 12 }, (_, i) => { const z = 0.36 - i * 0.135; return V(s * x * (1 - 0.18 * ((z + 0.32) / 0.8) ** 2), elytra(x, z) + 0.003, z); }), 0.007, C.ridge, 22))),
    tube(Array.from({ length: 33 }, (_, i) => { const a = Math.PI * 2 * i / 32, c = Math.cos(a), sn = Math.sin(a); return V(Math.sign(sn) * 0.545 * Math.abs(sn) ** 0.78, 0.43, -0.32 + Math.sign(c) * 0.805 * Math.abs(c) ** 0.78); }), 0.012, C.rim, 64),
  ];
  const body = [
    plate(0.48, 0.16, 0.84, V(0, 0.32, -0.28), '#030604', '#08120c', 0.7),   // the belly under them
    plate(0.012, 0.012, 0.22, V(0, 0.665, 0.7), C.armour, C.tip, 0.8, 10),  // the groove down the pronotum
    ...[-1, 1].map((s) => rod(V(s * 0.42, 0.47, 0.62), V(s * 0.53, 0.46, 0.6), 0.03, 0.004, C.armourLit)),   // a tooth at each side corner of the pronotum
    plate(0.08, 0.04, 0.07, V(0, 0.7, 0.36), C.armour, C.armourLit, 0.7, 12),   // the little shield where they meet the pronotum
    plate(0.47, 0.22, 0.25, V(0, 0.45, 0.7), C.armour, C.armourLit, 0.5),    // the pronotum
    plate(0.38, 0.16, 0.19, V(0, 0.43, 1.12), C.armour, C.armourLit, 0.6),   // the head
    plate(0.08, 0.05, 0.06, V(0, 0.35, 1.32), C.tip, C.mandible, 0.7, 12),   // the mouth
    plate(0.3, 0.035, 0.05, V(0, 0.57, 1.2), C.armour, C.armourLit, 0.6, 14),   // the crest across the front of the head
    ...[-1, 1].map((s) => ellipsoid(0.07, 0.06, 0.08, V(s * 0.36, 0.46, 1.08), C.tip, 10)),   // the bulging compound eyes
    ...[-1, 1].map((s) => plate(0.05, 0.03, 0.09, V(s * 0.34, 0.52, 1.0), C.armour, C.armourLit, 0.7, 10)),   // the ridge over each eye
    edge(0.44, 0.2, 0.45, 0.47), edge(0.37, 0.16, 0.44, 0.94),               // metallic lines between the segments
  ];
  // the elbowed antennae: a long scape out to the side, the rest bent forward, a comb at the tip
  for (const s of [-1, 1]) {
    const a = V(s * 0.3, 0.46, 1.24), b = V(s * 0.5, 0.62, 1.4), c = V(s * 0.6, 0.58, 1.62);
    body.push(smoothLimb(a, b, 0.022, 0.016, C.leg, 6), smoothLimb(b, c, 0.016, 0.014, C.leg, 6));
    for (let k = 0; k < 4; k++) { const at = c.clone().add(V(s * 0.01 * k, -0.005 * k, -0.025 * k)); body.push(rod(at, at.clone().add(V(s * 0.07, 0.01, 0.03)), 0.01, 0.006, C.tip)); }
  }
  // a mandible on side s, built at its hinge: out and forward, then up and curving in, with prongs on the inside
  const mandible = (s) => {
    const pts = [V(0, 0, 0), V(0.16, 0.08, 0.24), V(0.28, 0.24, 0.5), V(0.28, 0.46, 0.7), V(0.15, 0.66, 0.84), V(-0.04, 0.74, 0.86)].map((p) => p.setX(p.x * s));
    const parts = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const r0 = 0.09 - i * 0.014, col = new THREE.Color(C.mandible).lerp(new THREE.Color(C.tip), i / (pts.length - 1)).getHex();
      parts.push(smoothLimb(pts[i], pts[i + 1], r0, r0 - 0.014, col), ellipsoid(r0 - 0.01, r0 - 0.01, r0 - 0.01, pts[i + 1], col, 8));
    }
    for (const [i, d] of [[2, V(-0.18, 0.05, 0.06)], [3, V(-0.15, 0.1, 0.03)], [4, V(0.03, 0.18, 0.04)]]) {   // prongs: two on the inside, a fork at the tip
      const at = pts[i], to = at.clone().add(d.setX(d.x * s));
      parts.push(rod(at, to, 0.038, 0.007, C.tip));
    }
    for (let k = 0; k < 7; k++) {   // a row of small teeth along the inside, from the base to the first prong
      const i = Math.min(3, Math.floor(k / 2.4)), f = (k / 2.4) % 1, at = pts[i].clone().lerp(pts[i + 1], f);
      parts.push(rod(at, at.clone().add(V(-s * 0.05, 0.015, 0.02)), 0.016, 0.003, C.tip));
    }
    return merge(parts);
  };
  // Shared 2-bone armored leg segments along +X (femur L1=0.52, spiny tibia + hooked tarsus L2=0.76)
  const femur = merge([
    smoothLimb(V(0, 0, 0), V(0.52, 0, 0), 0.052, 0.04, C.leg),
    ellipsoid(0.046, 0.046, 0.046, V(0.52, 0, 0), C.leg, 8),
  ]);
  const tibiaParts = [
    smoothLimb(V(0, 0, 0), V(0.52, 0, 0), 0.036, 0.026, C.leg),
    smoothLimb(V(0.52, 0, 0), V(0.70, -0.02, 0), 0.022, 0.014, C.leg),
    rod(V(0.70, -0.02, 0), V(0.76, -0.04, 0), 0.012, 0.005, C.tip),
  ];
  for (let k = 0; k < 4; k++) { const x = 0.12 + k * 0.10; tibiaParts.push(rod(V(x, 0, 0), V(x + 0.04, -0.06, 0.02), 0.01, 0.002, C.tip)); }
  for (const z of [-1, 1]) tibiaParts.push(rod(V(0.75, -0.04, 0), V(0.79, -0.07, z * 0.025), 0.008, 0.002, C.tip));
  return {
    body: merge(body),
    shell: merge(shell),
    mandibles: [-1, 1].map((s) => mandible(s)),
    femur,
    tibia: merge(tibiaParts),
  };
}
const BEETLE_LEGS = [
  { z: 0.74, rx: 1.05, rz: 1.18 },
  { z: 0.30, rx: 1.12, rz: 0.30 },
  { z: -0.12, rx: 1.12, rz: -0.68 },
];
// Shared by the beetle and its held orb. Lower it onto the real launch point before release.
export function stagLift(k) {
  return THREE.MathUtils.smoothstep(k, 0.06, 0.58) * (1 - THREE.MathUtils.smoothstep(k, 0.83, 0.97));
}

// The shell pitches independently of the floor frame. Solve from each moving
// hip to the actual hooked claw tip, rather than the end of the straight shin.
const clawAngle = Math.atan2(0.07, 0.79);
class StagGait extends GaitRig {
  _poseLeg(L, x, y, z) {
    const up = L.pair === 0 ? this.front : L.pair === 1 ? this.middle : 0;
    const brace = this.brace;
    // Finish the approach step before loading the rear pair. Unweight the
    // forelegs first and tuck the middle pair only once the hips start rising.
    x += (L.restX - x) * brace;
    z += (L.restZ - z) * brace;
    y *= 1 - brace;
    x -= L.s * up * (L.pair === 0 ? 0.23 : 0.14);
    z -= up * (L.pair === 0 ? 0.09 : 0.23);
    y += up * (L.pair === 0 ? 1.41 : 0.64);
    super._poseLeg(L, x, y + 0.004, z, 0, 0, 0);
    L.knee.rotation.z += clawAngle;
  }
}

export function buildBeetle() {
  const G = (GEO.beetle ||= beetleParts()), M = mats();
  // a glossy clear coat over an iridescent shell (shimmering green to blue and violet as it turns), and big enough to read without the small bugs' glow
  if (!M.stag) standOut(M.stag = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.85, clearcoat: 1, clearcoatRoughness: 0.1,
    iridescence: LOOK.num('beetle-iridescence', 1), iridescenceIOR: 1.8, iridescenceThicknessRange: LOOK.list('beetle-film', [260, 620]).map(Number) }), { base: 0.1, rim: 0.2, sheen: 0.14 });
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  const trunk = new THREE.Group();
  body.add(trunk);
  trunk.add(new THREE.Mesh(G.body, M.stag));
  const shell = new THREE.Mesh(G.shell, M.stag);
  trunk.add(shell);
  const face = eyeGroup(trunk);   // (its eyes are modelled in the head)
  const jaws = G.mandibles.map((geo, i) => {
    const s = i ? 1 : -1, hinge = new THREE.Group();
    hinge.position.set(s * 0.17, 0.38, 1.3);
    hinge.add(new THREE.Mesh(geo, M.stag));
    trunk.add(hinge);
    return { s, hinge };
  });
  const legs = [];
  for (const s of [-1, 1]) BEETLE_LEGS.forEach((P, i) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.28, 0.30, P.z);
    const swing = new THREE.Group(); swing.name = 'leg'; hip.add(swing);
    const femur = new THREE.Group(); swing.add(femur);
    femur.add(new THREE.Mesh(G.femur, M.stag));
    const knee = new THREE.Group(); knee.position.x = 0.52; femur.add(knee);
    knee.add(new THREE.Mesh(G.tibia, M.stag));
    outer.add(hip);
    legs.push({ mount: hip.position.clone(), hip, swing, femur, knee, L1: 0.52, L2: Math.hypot(0.79, 0.07), restX: s * P.rx, restZ: P.rz, group: (i + (s > 0 ? 1 : 0)) % 2, pair: i, s });
  });
  const gait = new StagGait(legs, { stride: 0.54, stepH: 0.22, stepDur: 0.16 });
  let t = 0, k = 0, open = 0;
  // Brace, lever the charge up, pinch at lock, then load the forelegs for the throw.
  const anim = (dt, e) => {
    const speed = Math.hypot(e.vel.x, e.vel.z);
    k += (Math.min(1, speed * 8) - k) * (1 - Math.exp(-8 * dt));
    t += dt * (2.5 + 9 * k);
    const A = e.atk, ph = A ? A.phase : 'idle';
    const charge = e.state === 'charge' ? e.ballK || 0 : 0;
    let plant = 0, shove = 0, len = 1, still = 0, kick = A ? 0 : Math.max(0, (e.firedT || 0) / 0.3), bell = 0, rattle = 0, rk = knobs().recoilKick;
    if (ph === 'build') {
      plant = THREE.MathUtils.smoothstep(A.pt / 0.2, 0, 1);
      still = A.still ? 1 : 0;
    } else if (ph === 'swing') {
      const s = snap(Math.min(1, A.pt / A.style.strike), A.tier.over);
      plant = 1; shove = kick = s;
      len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * Math.min(1, s);
    } else if (ph === 'recoil') {
      const u = Math.min(1, A.k / A.tier.end);
      plant = 1 - u; shove = kick = heavyKick(u);                        // strictly monotonic tank drag home, zero forward bounce
      bell = recoilBell(u);
      len = 1 - A.tier.squash * bell;                                    // heavy cannon compression squash
      rattle = Math.sin(u * 38) * 0.14 * (1 - u) * (1 - u);
    }
    const slide = A ? -0.34 * rk * shove : -0.12 * kick;
    const bodyY = Math.abs(Math.sin(t)) * 0.012 * k * (1 - still) - 0.08 * plant;
    // the charge: its jaws part and tremble round the growing ball; the shot: massive cannon kick, jaws snap wide & rattle
    open += (charge * 0.27 - open) * (1 - Math.exp(-10 * dt));
    const lift = stagLift(charge);
    const smooth = THREE.MathUtils.smoothstep;
    const rear = smooth(charge, 0.12, 0.56) * (1 - smooth(charge, 0.735, 0.92));
    gait.brace = plant;
    gait.front = smooth(charge, 0.11, 0.51) * (1 - smooth(charge, 0.755, 0.935));
    gait.middle = smooth(charge, 0.24, 0.57) * (1 - smooth(charge, 0.695, 0.885));
    const pinch = THREE.MathUtils.smoothstep(charge, 0.46, 0.50) * (1 - THREE.MathUtils.smoothstep(charge, 0.5, 0.62));
    for (const J of jaws) J.hinge.rotation.y = J.s * (open + lift * 0.24 - pinch * 0.18 + kick * 0.55 + rattle + Math.sin(t * 0.8) * 0.02 * (1 - plant));
    shell.scale.y = 1 + lift * 0.035 + bell * 0.08;
    // The back of the abdomen needs clearance as the hips extend.
    trunk.rotation.x = -0.68 * rear + pinch * 0.035;
    trunk.position.set(0, 0.71 * rear + 0.055 * kick, -0.085 * rear);
    body.rotation.x = -(A ? 0.045 * rk : 0.04) * kick;
    if (e?.entryK) {
      body.rotation.x -= 0.1 * e.entryK;
      for (const J of jaws) J.hinge.rotation.y += J.s * 0.19 * e.entryK;
    }
    body.position.set(0, bodyY, slide);
    body.rotation.z = Math.sin(t) * LOOK.num('beetle-roll', 0.05) * k + (A ? A.side : 1) * bell * 0.12 * rk;   // (it was 0.02: heavier, rolling with each step)
    stretch(body, len);
    body.updateMatrix();
    trunk.updateMatrix();
    for (const L of legs) L.hip.position.copy(L.mount).applyMatrix4(trunk.matrix).applyMatrix4(body.matrix);
    gait.update(dt, e, { trigPhase: t, trigAmp: k });
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = 0; k = 0; open = 0; gait.reset(); trunk.rotation.x = 0; trunk.position.set(0, 0, 0); for (const L of legs) L.hip.position.copy(L.mount); stretch(body, 1); shell.scale.y = 1; body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); restEyes(face); };   // (a pooled model killed mid-shot)
  return {
    body: outer, face: new THREE.Group(), anim,
    deathParts: [shell],
    deathRig: { limbs: legs.map((L) => L.hip), detach: [shell, ...jaws.map((m) => m.hinge)], eyes: face },
  };
}

// ------------------------------------------------------------------ cicada
// The cicada (act 4): a periodical cicada, the kind that lives underground for years and digs its way out.
// A stocky glossy black body (a domed thorax with a sculpted shield and the orange X at its back, a wide
// blunt head with grooves down its face), big red-orange eyes far apart on its sides with three small red
// eyes between, a tapering abdomen black on top and banded orange underneath, a pale ribbed tymbal on
// each side behind the wings (where its song comes from), six orange legs, the front pair thick for
// digging, and four clear wings with orange veins and a black W near each forewing's tip, folded like a
// roof over its back. Its look is two painted pictures (src/critters.js `cicadaSkin`, `cicadaWing`),
// colours in content/look.css (--cicada-*). Under the burrow word it digs into the floor and sinks out of
// sight, leaving a mound of grit with a glowing rim that trails after you, shakes as it locks and is left
// behind when it bursts up; dazed, it sways with its wings buzzing. About 2.8 radii long; feet at its origin.
const CICADA = { cols: 4, rows: 2, cell: 128 };   // its skin: one picture of 4 x 2 cells, each part's UVs squeezed into one
const CELL = { thorax: [0, 0], head: [1, 0], abdomen: [2, 0], eye: [3, 0], leg: [0, 1], tymbal: [1, 1], collar: [2, 1], plain: [3, 1] };
// a part whose own UVs are squeezed into one cell of the skin, tinted by a vertex colour (white shows the picture as painted)
function inCell(geo, cell, hex = '#ffffff') {
  geo = geo.index ? geo.toNonIndexed() : geo;
  const [c, r] = CELL[cell], uv = geo.attributes.uv, pad = 0.05, { cols, rows } = CICADA;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (c + pad + uv.getX(i) * (1 - 2 * pad)) / cols, 1 - (r + pad + (1 - uv.getY(i)) * (1 - 2 * pad)) / rows);
  const col = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { a[k * 3] = col.r; a[k * 3 + 1] = col.g; a[k * 3 + 2] = col.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
// a sphere's UVs: u runs round it from its left side (0) through the front (0.25), right (0.5) and back (0.75); v from top (0) to bottom (1)
// `shape` (optional) sculpts the unit sphere first (critter-kit.js sculpt: its uv, so the paint, stays)
const ovoid = (sx, sy, sz, at, cell, seg = 20, hex, shape) => { const g = new THREE.SphereGeometry(1, seg, Math.max(8, Math.round(seg * 0.6))); if (shape) sculpt(g, shape); return inCell(g.scale(sx, sy, sz).translate(at.x, at.y, at.z), cell, hex); };
const limb = (a, b, r0, r1, hex, cell = 'leg') => inCell(rodGeo(a, b, r0, r1, 7), cell, hex);

// the skin, painted once: glossy black plates with sculpted seams and a sheen, the orange underside bands, the eyes, the legs, the tymbals' ribs
function cicadaSkin() {
  const { cols, rows, cell: S } = CICADA, rnd = seeded(1717);
  const C = (n, f) => LOOK.color(`cicada-${n}`, f);
  const black = C('black', '#0c0b0b'), sheen = C('sheen', '#5a5c66'), orange = C('orange', '#d0581a'), deep = C('deep', '#6a2408'), eyeCol = C('eye', '#e8441a'), leg = C('leg', '#c0521c'), pale = C('tymbal', '#d8c6a0');
  return wingTexture(cols * S, rows * S, (g) => {
    const at = (cell, f) => { const [c, r] = CELL[cell]; g.save(); g.translate(c * S, r * S); g.beginPath(); g.rect(0, 0, S, S); g.clip(); f(); g.restore(); };
    const fill = (col) => { g.fillStyle = col; g.fillRect(0, 0, S, S); };
    const specks = (n, col, a0, a1, y0 = 0, y1 = 1) => { for (let i = 0; i < n; i++) { g.globalAlpha = a0 + rnd() * (a1 - a0); g.fillStyle = col; g.fillRect(rnd() * S, (y0 + rnd() * (y1 - y0)) * S, 1 + rnd() * 1.5, 1 + rnd() * 1.5); } g.globalAlpha = 1; };
    const groove = (pts, w = 2) => {   // a sculpted seam: a dark cut with a lit edge just above it
      for (const [col, dy, lw, a] of [[sheen, -1.2, w * 0.7, 0.55], ['#000', 0.6, w, 0.9]]) {
        g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
        pts.forEach(([x, y], i) => (i ? g.lineTo(x * S, y * S + dy) : g.moveTo(x * S, y * S + dy))); g.stroke();
      }
      g.globalAlpha = 1;
    };
    const glow = (x, y, rx, ry, col, a) => { const gr = g.createRadialGradient(x * S, y * S, 0, x * S, y * S, rx * S); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a; g.save(); g.scale(1, ry / rx); g.fillStyle = gr; g.fillRect(0, 0, S, S * rx / ry); g.restore(); g.globalAlpha = 1; };
    const hairs = (n, y0, y1) => { g.strokeStyle = '#b08a50'; g.lineWidth = 0.7; for (let i = 0; i < n; i++) { const x = rnd() * S, y = (y0 + rnd() * (y1 - y0)) * S, a = rnd() * 6.28; g.globalAlpha = 0.25 + rnd() * 0.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 3, y + Math.sin(a) * 3); g.stroke(); } g.globalAlpha = 1; };
    // the thorax: the shield over the front half with its curved grooves, the dome behind with the orange X at its back, an orange patch behind each eye, pale hairs underneath
    at('thorax', () => {
      fill(black); specks(260, sheen, 0.05, 0.25, 0, 0.6);
      glow(0.25, 0.12, 0.18, 0.08, sheen, 0.5); glow(0.75, 0.15, 0.16, 0.08, sheen, 0.35);   // the sheen breaking on the ridges
      for (const x of [0.25 - 0.09, 0.25 + 0.09]) groove([[x, 0.05], [x + (x < 0.25 ? -0.03 : 0.03), 0.2], [x, 0.36]]);   // the shield's pair of grooves
      groove([[0.08, 0.38], [0.25, 0.42], [0.42, 0.38]], 2.5);   // where the shield meets the dome
      groove([[0.62, 0.05], [0.66, 0.25]]); groove([[0.88, 0.05], [0.84, 0.25]]);   // the dome's two dark wedges
      g.strokeStyle = deep; g.lineWidth = 3; g.globalAlpha = 0.9;   // the X at its back
      g.beginPath(); g.moveTo(0.7 * S, 0.24 * S); g.lineTo(0.8 * S, 0.36 * S); g.moveTo(0.8 * S, 0.24 * S); g.lineTo(0.7 * S, 0.36 * S); g.stroke();
      g.strokeStyle = orange; g.lineWidth = 1.2; g.stroke(); g.globalAlpha = 1;
      for (const x of [0.05, 0.45]) glow(x, 0.5, 0.06, 0.1, deep, 0.9);   // orange behind each eye
      hairs(90, 0.62, 1);
    });
    // the head: black, the face's swollen front with grooves across it, a sheen on top
    at('head', () => {
      fill(black); specks(160, sheen, 0.05, 0.2); glow(0.25, 0.15, 0.2, 0.08, sheen, 0.5);
      for (let i = 0; i < 7; i++) groove([[0.17, 0.4 + i * 0.07], [0.25, 0.42 + i * 0.07], [0.33, 0.4 + i * 0.07]], 1.5);
      hairs(40, 0.6, 1);
    });
    // an abdomen ring: black and glossy on top, the faint orange edge at its back, orange underneath
    at('abdomen', () => {
      fill(black); specks(200, sheen, 0.05, 0.2, 0, 0.55); glow(0.25, 0.1, 0.25, 0.08, sheen, 0.45);
      const under = g.createLinearGradient(0, 0.45 * S, 0, 0.75 * S); under.addColorStop(0, black); under.addColorStop(1, orange);
      g.fillStyle = under; g.fillRect(0.5 * S, 0.45 * S, 0.5 * S, 0.55 * S); g.fillRect(0, 0.45 * S, 0.06 * S, 0.55 * S);   // the band on its back half, underneath
      g.globalAlpha = 0.55; g.fillStyle = deep; g.fillRect(0.72 * S, 0, 0.06 * S, S); g.globalAlpha = 1;   // the ring's hind edge
      for (let i = 0; i < 9; i++) groove([[rnd(), 0.08 + rnd() * 0.4], [rnd(), 0.08 + rnd() * 0.4]], 0.8);   // fine wrinkles
      hairs(50, 0.55, 1);
    });
    // an eye: red-orange with a fine facet grain, a dark spot looking out of each side, brighter on top
    at('eye', () => {
      fill(eyeCol);
      const top = g.createLinearGradient(0, 0, 0, S); top.addColorStop(0, 'rgba(255,150,80,0.55)'); top.addColorStop(0.5, 'rgba(255,120,60,0)'); top.addColorStop(1, 'rgba(60,0,0,0.5)');
      g.fillStyle = top; g.fillRect(0, 0, S, S);
      for (let y = 0; y < S; y += 3) for (let x = (y / 3) % 2 ? 1.5 : 0; x < S; x += 3) { g.globalAlpha = 0.12 + rnd() * 0.12; g.fillStyle = rnd() < 0.5 ? '#ffb070' : '#7a1000'; g.fillRect(x, y, 1.4, 1.4); }
      g.globalAlpha = 1;
      for (const x of [0, 0.5, 1]) glow(x, 0.5, 0.09, 0.12, '#3a0600', 0.85);
    });
    // a leg: orange, darker toward each joint, a dark line down one side, little spines
    at('leg', () => {
      const lg = g.createLinearGradient(0, 0, 0, S); lg.addColorStop(0, deep); lg.addColorStop(0.18, leg); lg.addColorStop(0.8, leg); lg.addColorStop(1, deep);
      g.fillStyle = lg; g.fillRect(0, 0, S, S);
      g.globalAlpha = 0.5; g.fillStyle = '#2a0c04'; g.fillRect(0.6 * S, 0, 0.12 * S, S); g.globalAlpha = 1;
      specks(120, '#ffd0a0', 0.1, 0.3); specks(80, '#2a0c04', 0.3, 0.6);
    });
    // a tymbal: pale, with dark ribs across it
    at('tymbal', () => {
      fill(pale);
      for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(70,40,20,0.75)'; g.fillRect(0, (i + 0.5) / 12 * S, S, S / 30); g.fillStyle = 'rgba(255,250,230,0.6)'; g.fillRect(0, (i + 0.5) / 12 * S - 2, S, 1.2); }
    });
    // the collar behind the head: black with an orange rim along its lower edge
    at('collar', () => {
      fill(black); specks(120, sheen, 0.05, 0.25, 0, 0.5); glow(0.25, 0.15, 0.2, 0.1, sheen, 0.45);
      g.globalAlpha = 0.85; g.fillStyle = deep; g.fillRect(0, 0.52 * S, S, 0.16 * S); g.fillStyle = orange; g.fillRect(0, 0.56 * S, S, 0.06 * S); g.globalAlpha = 1;
    });
    at('plain', () => { fill('#ffffff'); specks(60, '#a0a0a0', 0.1, 0.3); });
  });
}

// a wing: clear, a thick orange leading edge, a real network of orange veins darkening toward the tip, and the
// black W near a forewing's tip. Painted over the wing's own outline (`outline`, its bounding box filling the picture)
function cicadaWing(outline) {
  const W = 256, H = 512, P = outline.getPoints(48), rnd = seeded(17);
  const xs = P.map((p) => p.x), x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...P.map((p) => p.y));
  const at = (x, y) => [(x - x0) / (x1 - x0) * W, H - y / y1 * H];   // the base at the bottom, the tip at the top
  const C = (n, f) => LOOK.color(`cicada-${n}`, f);
  const vein = C('vein', '#f0801c'), tip = C('vein-tip', '#9a4410'), membrane = C('membrane', '#f0d8b0'), wMark = C('w-mark', '#1a0c06');
  return wingTexture(W, H, (g) => {
    const pts = P.map((p) => at(p.x, p.y)), half = Math.floor(pts.length / 2);
    const path = () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
    const veinCol = g.createLinearGradient(0, H, 0, 0); veinCol.addColorStop(0, vein); veinCol.addColorStop(0.55, vein); veinCol.addColorStop(1, tip);
    path(); g.save(); g.clip();
    g.globalAlpha = 0.24; g.fillStyle = membrane; g.fillRect(0, 0, W, H);   // the clear membrane, faintly warm
    const base = g.createLinearGradient(0, H, 0, H * 0.78); base.addColorStop(0, vein); base.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.85; g.fillStyle = base; g.fillRect(0, 0, W, H);   // the root, nearly solid orange
    g.globalAlpha = 1; g.strokeStyle = veinCol; g.lineCap = 'round'; g.lineJoin = 'round';
    // the leading edge (the outline from the tip back to the root along the straighter side): thick, thinning toward the tip
    for (let i = half; i < pts.length - 1; i++) { const u = (i - half) / (pts.length - half); g.lineWidth = 3 + 14 * u * u; g.beginPath(); g.moveTo(...pts[i]); g.lineTo(...pts[i + 1]); g.stroke(); }
    // the vein round the edge
    g.lineWidth = 5; path(); g.stroke();
    // the vein running inside the tip, parallel to the edge, and the cells between it and the edge
    const mid = [W * 0.5, H * 0.45], inner = [];
    for (let i = 4; i < pts.length - 4; i++) if (pts[i][1] < H * 0.55) inner.push([pts[i][0] + (mid[0] - pts[i][0]) * 0.16, pts[i][1] + (mid[1] - pts[i][1]) * 0.16, pts[i]]);
    g.lineWidth = 3.2; g.beginPath(); inner.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    for (let i = 0; i < inner.length; i += 3) { g.beginPath(); g.moveTo(inner[i][0], inner[i][1]); g.lineTo(...inner[i][2]); g.stroke(); }
    // the long veins fanning from the root out to the inner vein, and the cross veins joining them
    const root = at(x0 + (x1 - x0) * 0.25, y1 * 0.06), ends = [0.12, 0.28, 0.42, 0.56, 0.7, 0.86].map((u) => inner[Math.floor(u * (inner.length - 1))]);
    const along = ends.map(([x, y]) => (t) => { const cx = root[0] + (x - root[0]) * 0.35, cy = y + (root[1] - y) * 0.45, s = 1 - t; return [s * s * root[0] + 2 * s * t * cx + t * t * x, s * s * root[1] + 2 * s * t * cy + t * t * y]; });
    g.lineWidth = 3.6;
    for (const f of along) { g.beginPath(); for (let t = 0; t <= 1.001; t += 0.05) g.lineTo(...f(t)); g.stroke(); }
    g.lineWidth = 2.6;
    for (const t of [0.42, 0.62, 0.8]) for (let i = 0; i < along.length - 1; i++) { const j = t + (rnd() - 0.5) * 0.08; g.beginPath(); g.moveTo(...along[i](j)); g.lineTo(...along[i + 1](j + (rnd() - 0.5) * 0.06)); g.stroke(); }
    // the black W near the tip, on the leading-edge side
    const w = at(x0 + (x1 - x0) * 0.3, y1 * 0.74);
    g.strokeStyle = wMark; g.lineWidth = 3.5; g.globalAlpha = 0.9; g.beginPath();
    [[-14, -10], [-7, 8], [0, -4], [7, 8], [14, -10]].forEach(([dx, dy], i) => (i ? g.lineTo(w[0] + dx, w[1] + dy) : g.moveTo(w[0] + dx, w[1] + dy))); g.stroke();
    g.restore();
  });
}

// merged keeping each part's own smooth normals (the shared `merge` recomputes them, flat on unindexed parts: facets on a glossy body)
const keepNormals = (parts) => { const g = mergeGeometries(parts); g.computeBoundingSphere(); return g; };
function cicadaParts() {
  const red = LOOK.color('cicada-ocellus', '#ff3a1a'), dark = '#2a120a';
  const bodyParts = [
    ovoid(0.6, 0.5, 0.62, V(0, 0.8, 0.02), 'thorax', 24),                    // the domed thorax
    ovoid(0.64, 0.42, 0.4, V(0, 0.84, 0.46), 'thorax', 24),                  // its sculpted shield, wide over the front
    ovoid(0.52, 0.17, 0.2, V(0, 1.04, 0.52), 'collar'),                      // the collar behind the head
    ovoid(0.7, 0.34, 0.27, V(0, 0.75, 0.8), 'head', 24),                     // the wide blunt head
    ovoid(0.24, 0.22, 0.14, V(0, 0.6, 1.0), 'head', 24, undefined, (p) => { if (p.z > 0) { const k = 1 - 0.07 * Math.pow(Math.abs(Math.cos(p.y * Math.PI * 3)), 10) * p.z; p.x *= k; p.z *= k; } }),   // the face's swollen front, grooved across
    ovoid(0.25, 0.27, 0.25, V(-0.68, 0.82, 0.82), 'eye', 20),               // the big red-orange eyes, far apart on its sides
    ovoid(0.25, 0.27, 0.25, V(0.68, 0.82, 0.82), 'eye', 20),
    ...[V(-0.14, 1.0, 0.98), V(0.14, 1.0, 0.98), V(0, 1.06, 0.92)].map((p) => ovoid(0.05, 0.05, 0.05, p, 'plain', 8, red)),   // three small red eyes between
  ];
  const ringLip = (p) => { const k = 1 + 0.07 * THREE.MathUtils.smoothstep(p.z, 0.45, 0.9) - 0.05 * bump((p.z + 0.65) ** 2, 0.12); p.x *= k; p.y *= k; };   // each ring's front edge laps over the one ahead
  for (let i = 0; i < 5; i++) bodyParts.push(ovoid(0.5 - i * 0.045, 0.4 - i * 0.035, 0.3, V(0, 0.66, -0.35 - i * 0.28), 'abdomen', 24, undefined, ringLip));   // the tapering ringed abdomen
  for (const s of [-1, 1]) bodyParts.push(limb(V(s * 0.28, 0.52, 0.4), V(s * 0.45, 0.86, 0.65), 0.03, 0.01, dark, 'plain'));   // short antennae
  // a leg: thick femur out and down (thicker on the front pair: the digging legs), short tibia to the ground, a dark foot; built at the hip
  const legGeo = (s, reach, fore) => keepNormals([
    limb(V(0, 0, 0), V(s * 0.4, 0.05, 0), fore ? 0.13 : 0.1, fore ? 0.09 : 0.07),
    limb(V(s * 0.4, 0.05, 0), V(s * reach, -0.52, 0), 0.07, 0.03),
    limb(V(s * reach, -0.52, 0), V(s * (reach + 0.08), -0.55, 0.06), 0.03, 0.012, dark),
    ...(fore ? [limb(V(s * 0.3, 0.0, 0.02), V(s * 0.36, -0.12, 0.05), 0.03, 0.004, dark)] : []),   // the spine under a digging leg's femur
  ]);
  // a wing out from its root along +z' (turned backwards when hung); its outline's box fills the painted picture
  const outline = (len, wid) => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.bezierCurveTo(wid * 0.9, len * 0.1, wid * 1.1, len * 0.7, 0, len); sh.bezierCurveTo(-wid * 0.3, len * 0.7, -wid * 0.2, len * 0.15, 0, 0);
    return sh;
  };
  const wing = (len, wid) => {
    const g = new THREE.ShapeGeometry(outline(len, wid), 24), uv = g.attributes.uv;
    g.computeBoundingBox();
    const b = g.boundingBox;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - b.min.x) / (b.max.x - b.min.x), uv.getY(i) / b.max.y);
    return g.rotateX(Math.PI / 2);
  };
  // the tymbals: a pale ribbed patch on each side of the first ring, behind the wings (one mesh, so the song can show on them)
  const tymbals = keepNormals([-1, 1].map((s) => ovoid(0.07, 0.19, 0.15, V(s * 0.44, 0.7, -0.3), 'tymbal', 12)));
  return {
    body: keepNormals(bodyParts), tymbals, skin: cicadaSkin(), wingSkin: cicadaWing(outline(1, 1)),
    legs: [[0.55, 1.1], [0.1, 1.2], [-0.35, 1.3]].map(([z, reach]) => ({ z, geo: [-1, 1].map((s) => legGeo(s, reach, z > 0.3)) })), fore: wing(2.3, 0.62), hind: wing(1.6, 0.5),
  };
}
export function buildCicada() {
  const G = (GEO.cicada ||= cicadaParts()), M = mats(), low = isLowGfx();
  if (!M.cicada) {
    M.cicada = new THREE.MeshStandardMaterial({ map: G.skin, vertexColors: true, roughness: LOOK.num('cicada-roughness', 0.3), metalness: 0.1, ...(low ? {} : { normalMap: bugNormalMap('chitin', 3), normalScale: new THREE.Vector2(0.35, 0.35) }) });
    M.cicadaWing = new THREE.MeshStandardMaterial({ map: G.wingSkin, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.12, metalness: 0.1, depthWrite: false });
    standOut(M.cicada, { base: 0.25, rim: LOOK.num('cicada-rim', 0.6), sheen: 0.14 }); standOut(M.cicadaWing, { base: 0.3, rim: 0.35 });
  }
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  body.add(new THREE.Mesh(G.body, M.cicada));
  const tymbals = new THREE.Mesh(G.tymbals, M.cicada);
  tymbals.name = 'tymbals';
  body.add(tymbals);
  const legs = [];
  for (const L of G.legs) [-1, 1].forEach((s, j) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.45, 0.48, L.z);
    hip.add(new THREE.Mesh(L.geo[j], M.cicada));
    body.add(hip);
    legs.push({ hip, base: s * (L.z - 0.1) * 0.5, s, front: L.z > 0.3, phase: (L.z > 0.3) !== (s > 0) ? Math.PI : 0 });
  });
  // the four wings: hinged on its back, each a (left, right) pair lying along its sides like a roof
  const wings = [[G.fore, 0.2], [G.hind, 0.05]].flatMap(([geo, z]) => [-1, 1].map((s) => {
    const hinge = new THREE.Group();
    hinge.position.set(s * 0.22, 1.12, z);
    const m = new THREE.Group();   // wing lies back along -z, tilted down at its outer edge
    m.rotation.set(0, Math.PI, s * LOOK.num('cicada-wing-tent', 0.35));   // sloping down its sides like a tent
    const w = new THREE.Mesh(geo, M.cicadaWing);
    if (s > 0) w.rotation.z = Math.PI;   // the right wing: the left one turned over, flat, so the same as its mirror (FLAT_MIRROR)
    m.add(w);
    hinge.add(m); body.add(hinge);
    return { hinge, s };
  }));
  // the mound, mud chimney and crater left by the burrow (shared geometries, drawn instanced with the rest)
  const D = (GEO.cicadaMound ||= (() => {
    // craggy dirt mound: hemisphere displaced by deterministic radial lumps
    const dome = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const dp = dome.attributes.position;
    for (let i = 0; i < dp.count; i++) {
      const x = dp.getX(i), y = dp.getY(i), z = dp.getZ(i);
      const a = Math.atan2(z, x), n = 1 + 0.14 * Math.sin(a * 5 + y * 4) + 0.08 * Math.cos(a * 9 - y * 3);
      dp.setXYZ(i, x * n, y * (0.95 + 0.12 * Math.cos(a * 4)), z * n);
    }
    dome.computeVertexNormals();
    // hollow tapered mud chimney with irregular lip
    const chPts = [[1.05, 0], [0.82, 0.25], [0.56, 0.65], [0.46, 0.96], [0.32, 1.0], [0.24, 0.5]].map(([r, y]) => new THREE.Vector2(r, y));
    const chimney = new THREE.LatheGeometry(chPts, 14);
    const cp = chimney.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i), a = Math.atan2(z, x);
      const n = 1 + 0.12 * Math.sin(a * 5 + y * 5);
      cp.setXYZ(i, x * n, y * (y > 0.8 ? 0.94 + 0.1 * Math.sin(a * 3) : 1), z * n);
    }
    chimney.computeVertexNormals();
    // annular sunken crater with raised jagged dirt rim
    const crPts = [[0, 0.06], [0.55, 0.08], [0.78, 0.65], [0.92, 0.95], [1.08, 0.45], [1.18, 0]].map(([r, y]) => new THREE.Vector2(r, y));
    const crater = new THREE.LatheGeometry(crPts, 16);
    const rp = crater.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), a = Math.atan2(z, x);
      rp.setY(i, y * (0.85 + 0.25 * Math.sin(a * 7)));
    }
    crater.computeVertexNormals();
    return { dome, chimney, crater, rim: new THREE.RingGeometry(0.8, 1.2, 28).rotateX(-Math.PI / 2).translate(0, 0.02, 0) };
  })());
  const glow = hostile('cicada');
  M.mound ||= new THREE.MeshStandardMaterial({ color: 0x2a2018, emissive: glow, emissiveIntensity: 0.08, roughness: 1, flatShading: true });
  M.moundRim ||= new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: LOOK.num('burrow-mound-rim', 0.25), depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 });   // dim: only the locked Warning is bright
  const mound = new THREE.Group();
  mound.add(new THREE.Mesh(D.dome, M.mound), new THREE.Mesh(D.rim, M.moundRim));
  mound.visible = false;
  // the mud chimney it pushes up through the hush, and the brown shell it leaves behind (the mound's material, drawn instanced)
  M.burrowCrater ||= new THREE.MeshStandardMaterial({ color: LOOK.color('burrow-crater', '#3a2a1c'), roughness: 1, flatShading: true });   // harmless leftovers: plain brown, no hostile glow
  M.burrowShell ||= new THREE.MeshStandardMaterial({ color: LOOK.color('burrow-shell', '#9a7448'), roughness: 0.75 });
  const chimney = new THREE.Mesh(D.chimney, M.mound), shell = new THREE.Mesh(G.body, M.burrowShell), crater = new THREE.Mesh(D.crater, M.burrowCrater);
  crater.visible = false;
  outer.add(crater);
  chimney.visible = shell.visible = false;
  outer.add(mound, chimney, shell);
  mound.name = 'mound'; chimney.name = 'chimney'; shell.name = 'shell'; crater.name = 'crater';
  const K = (GEO.cicadaBurrow ||= Object.fromEntries(['rear', 'heave', 'hush', 'chimney', 'swell', 'still', 'rise', 'stretch', 'up', 'hang', 'fall', 'overshoot', 'back', 'crater']
    .map((n) => [n, LOOK.num('burrow-' + n, { rear: 0.55, heave: 0.3, hush: 0.8, chimney: 1.1, swell: 2.3, still: 0.9, rise: 2, stretch: 2.1, up: 0.06, hang: 0.1, fall: 0.1, overshoot: 1.3, back: 0.47, crater: 1.8 }[n])])));
  let t = 0, k = 0, mt = 0, shellYaw = 0;
  const outAt = LOOK.num('dig-out-climb', 0.5);
  // its burrow (attack-motion "pounce" tier="heavy", src/attack-motion.js), on the word's own clocks (digK, burrowBeats,
  // burrowK, burstT: never the wall clock). Digging in it rears back first, wings flared and tymbals flashing, then its
  // forelegs scoop in turn and it shimmies down in three pulses. Under, the mound humps after you on every beat. Locked,
  // it sinks flat and a mud chimney pushes up (the hush), then the floor bulges wide, the chimney shaking (the swell),
  // and for the last tenth of a second everything holds dead still. On the beat it rockets up from the floor stretched
  // long, wings thrown wide, hangs, and drops: a hit lands heavy and squashed and sways dazed, wings drooped and buzzing;
  // a miss overshoots and lands on its back, kicking, then rolls upright. A crater and its shed shell stay, fading.
  // For the last 0.25 s it shakes its head and snaps its wings shut: the window to hit it is closing.
  const anim = (dt, e) => {
    const speed = Math.hypot(e.vel.x, e.vel.z);
    k += (Math.min(1, speed * 10) - k) * (1 - Math.exp(-8 * dt));
    t += dt * (2 + 8 * k);
    mt += dt;
    const A = e.atk, S = THREE.MathUtils.smoothstep, calm = A ? A.quiet < 1 : false;
    const dig = e.state === 'dig' ? e.digK || 0 : 0, P = Math.PI * 6;   // (three pulses: 6π)
    const out = e.state === 'dig-out' ? e.digOutK || 0 : -1, climb = out >= 0 ? S(out, outAt, 1) : 0;   // arriving (the digs-out word): the mound rises, then it climbs out, forelegs scooping
    const rear = dig > 0 ? S(dig, 0, 0.12) * (1 - S(dig, 0.28, 0.4)) : 0, d2 = out >= 0 ? climb : Math.max(0, (dig - 0.35) / 0.65);
    const locked = e.under && e.burrowLocked, lock = locked ? e.burrowK || 0 : 0;
    const hush = locked ? S(lock, 0, 0.2) : 0, swell = locked ? S(lock, 0.5, 0.85) : 0, still = calm || (locked && lock >= K.still);
    let sink = out >= 0 ? 1 - climb : e.under ? 1 : d2 - Math.sin(d2 * P) / P, up = 0, len = 1, open = rear * 0.9, daze = 0, shut = 0, squash = 0, shake = 0, flip = 0, kick = 0, air = 0, after = -1;
    if (e.state === 'dazed') {
      const bt = e.burstT || 0, miss = A && !A.hit, top = K.rise * (miss ? K.overshoot : 1), land = K.up + K.hang + K.fall;
      if (bt < K.up) { const u = bt / K.up; up = (1 - (1 - u) ** 3) * top; len = 1 + (K.stretch - 1) * u; }   // out of the floor (on the hit frame still at it)
      else if (bt < K.up + K.hang) { up = top; len = K.stretch - (K.stretch - 1) * 0.6 * (bt - K.up) / K.hang; }   // hanging at the top
      else if (bt < land) { const u = (bt - K.up - K.hang) / K.fall; up = top * (1 - u * u); len = 1 + (K.stretch - 1) * 0.4 * (1 - u); }   // down it drops
      air = bt < land ? 1 : 0;
      after = bt - land;
      const left = Math.max(0, e.stateT);
      open = air ? 1 : 1 - S(after, 0, 0.15);
      if (after >= 0) {
        squash = 0.35 * heavy(Math.min(1, after / 0.6));
        daze = S(left, 0, 0.1) * S(after, 0, 0.1);              // dazed until the very end (its wings shut first)
        shut = left < 0.25 ? 1 - left / 0.25 : 0;
        shake = Math.sin(mt * 45) * 0.25 * shut * (1 - shut) * 4;
      }
      if (miss) { flip = S(bt, K.up, land) * (1 - S(after, K.back, K.back + 0.3)); kick = after >= 0 ? flip : 0; }   // on its back, kicking, then over
      // the crater and the shed shell, fading over the dazed beats; the shell stays where it fell as the cicada turns
      const fade = after >= 0 ? S(after, 0, 0.12) * (1 - S(bt, K.crater * 0.6, K.crater)) : 0;
      if (after < 0) shellYaw = e.root.rotation.y;
      shell.visible = fade > 0.02;
      if (shell.visible) {
        const a = shellYaw - e.root.rotation.y;
        shell.position.set(-1.4 * Math.cos(a) - 0.8 * Math.sin(a), 0.1, 1.4 * Math.sin(a) - 0.8 * Math.cos(a));
        shell.rotation.set(0.25, a + 2.4, 0.5);
        shell.scale.setScalar(0.85 * fade);
      }
      mound.visible = chimney.visible = false;
      crater.visible = fade > 0.02 && !air;
      crater.scale.set(2.1, 0.14 * fade, 2.1);
    } else {
      shell.visible = crater.visible = false;
      // the mound: swells as it digs, humps on every beat as it travels, sinks flat on the hush, bulges wide on the swell
      const rise = Math.min(1, sink * 1.6) * (out >= 0 ? S(out, 0, outAt) : 1), move = e.under && !locked && !climb ? 1 : 0, heave = move ? Math.exp(-(Math.max(0, (out >= 0 ? e.digOutBeats : e.burrowBeats) || 0) % 1) * 7) : 0;
      const shiver = still ? 0 : 1, wide = 1.3 * rise * (1 + (K.swell / 1.3 - 1) * swell) * (1 + 0.08 * lock * Math.sin(mt * 40) * shiver);
      mound.visible = rise > 0.02;
      mound.scale.set(wide, rise * (0.55 + K.heave * heave + 0.08 * move * Math.sin(mt * 9)) * (1 - K.hush * hush + 0.9 * swell), wide);
      mound.position.x = Math.sin(mt * 55) * 0.05 * swell * shiver;
      const ch = locked ? S(lock, 0.05, 0.45) : 0;
      chimney.visible = ch > 0.02;
      chimney.scale.set(0.32, K.chimney * ch * (1 + 0.12 * swell * Math.sin(mt * 60) * shiver), 0.32);
      chimney.position.set(Math.sin(mt * 70) * 0.04 * swell * shiver, rise * 0.3 * swell, 0);
    }
    for (const L of legs) {
      // digging: the forelegs scoop in turn; in the air they trail; on its back they kick
      const scoop = L.front && d2 > 0 ? Math.max(0, Math.sin(d2 * P + (L.s > 0 ? Math.PI : 0))) * 0.7 : 0;
      L.hip.rotation.set(0, L.base + Math.sin(t + L.phase) * 0.3 * k - L.s * scoop, -L.s * (Math.max(0, Math.cos(t + L.phase)) * 0.2 * k + scoop * 0.5 - 0.5 * air + Math.sin(mt * 26 + L.phase + L.base * 3) * 0.6 * kick));
    }
    const buzz = Math.sin((A ? A.t : mt) * 120) * (0.08 * daze * (1 - shut) + 0.12 * rear);
    for (const W of wings) W.hinge.rotation.set(0, 0, W.s * (-0.35 - 0.2 * daze * (1 - shut) + buzz + open * 1.2));
    tymbals.scale.set(1 + 0.6 * rear * Math.abs(Math.sin(mt * 70)), 1, 1);   // the song's drums flashing as it rears
    body.visible = sink < 0.97;
    body.position.y = -sink * 1.5 + up - squash * 0.15 + 0.75 * (1 - Math.cos(Math.PI * flip)) + Math.abs(Math.sin(t)) * 0.015 * k;
    body.rotation.set(0.18 * daze * (1 - flip) - rear * K.rear, shake, (A ? A.side : 1) * Math.PI * flip + Math.sin(t) * 0.025 * k + Math.sin(mt * 5) * 0.16 * daze * (1 - shut) * (1 - flip) + (d2 > 0 ? Math.sin(d2 * P) * 0.08 : 0));
    { const y = squash ? 1 - squash : len, w = 1 / Math.sqrt(y); body.scale.set(w, y, w); }   // stretched up, squashed down
  };
  anim.reset = () => { t = 0; k = 0; mt = 0; body.visible = true; mound.visible = chimney.visible = shell.visible = crater.visible = false; body.scale.set(1, 1, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); tymbals.scale.set(1, 1, 1); };
  return {
    body: outer, face: new THREE.Group(), anim,
    deathParts: wings.map((W) => W.hinge),
    deathRig: { limbs: legs.map((L) => L.hip), detach: wings.map((W) => ({ mesh: W.hinge, mode: 'flutter' })), props: [{ mesh: shell, mode: 'husk' }] },
  };
}

// ------------------------------------------------------------------ horsehair worm
// What was inside the mantis: its carcass lies rolled on its side and a long, thin, glossy
// dark-brown worm writhes up out of the tip of its abdomen in loose coils. It can't leave the body. To attack
// it rears up and back, coiling, then cracks down along the floor like a whip, tip last.
// The worm is a chain of short tube pieces (one geometry: drawn as one instanced batch) laid along
// a curve that blends between its poses every frame.
const WORM = { n: 64, thick: 0.085 };
// (another world's worm brings its own: the `carcass` it comes out of, what it is made of (`skin`, `bead`) and a `head` for its tip)
export function buildWorm({ carcass = buildMantis({ dead: true }), skin = null, bead = null, head = null, thick = WORM.thick } = {}) {
  const M = mats(), low = isLowGfx();
  if (!M.worm) {
    M.worm = new THREE.MeshStandardMaterial({ color: 0x1e130c, roughness: 0.22, metalness: 0.1, ...(low ? {} : { normalMap: bugNormalMap('velvet', 2), normalScale: new THREE.Vector2(0.3, 0.3) }) });
    standOut(M.worm, { base: 0.15, rim: 0.7, sheen: 0.22 });
    // a unit piece along +z, a little fuller in the middle so the chain reads as a round, ringed hair
    GEO.wormBead ||= sculpt(new THREE.CylinderGeometry(1, 1, 1, 12, 4, true), (p) => { const k = 1 + 0.06 * (1 - 4 * p.y * p.y); p.x *= k; p.z *= k; }).rotateX(Math.PI / 2);
  }
  const outer = new THREE.Group(), body = carcass.body;
  outer.add(body);
  body.updateMatrixWorld(true);
  const base = carcass.rig.tail.getWorldPosition(new THREE.Vector3());   // in the outer group's space (radius units)
  const beads = [];   // born too small to see, not hidden: the warm-up shows a worm before it moves, and a hidden piece builds no shader
  for (let i = 0; i < WORM.n; i++) { const b = new THREE.Mesh((i === WORM.n - 1 && head) || bead || GEO.wormBead, skin || M.worm); b.name = 'worm piece'; b.scale.setScalar(0.001); outer.add(b); beads.push(b); }
  const pts = Array.from({ length: WORM.n + 1 }, () => new THREE.Vector3()), tmp = new THREE.Vector3(), PA = new THREE.Vector3(), PB = new THREE.Vector3();
  const UPV = V(0, 1, 0), FWD = V(0, 0, 1), q = new THREE.Quaternion(), dir = new THREE.Vector3();
  // the poses, s from 0 (in the head) to 1 (the tip); d: the way it lashes (local, flat)
  const idle = (s, t, out) => {
    const a = s * 4.2 * Math.PI + t * 1.6, rho = 0.3 + 0.35 * s;
    return out.set(base.x + rho * Math.cos(a) - rho * 0.6, base.y + s * 1.8 + Math.sin(s * 9 + t * 3) * 0.08, base.z + rho * Math.sin(a));
  };
  const back = (s, t, d, wig, out) => {
    const lift = Math.sin(s * Math.PI * 0.9);
    return out.set(base.x - d.x * lift * 1.3 + Math.sin(s * 12 + t * 8) * 0.06 * wig, base.y + s * 2.8 - Math.max(0, s - 0.75) * 2.4, base.z - d.z * lift * 1.3);
  };
  // the metronome word: lying out toward `yaw` (in the world), its tip trailing the swing (lag), lifted (tip). It follows the ground under it, whichever way the
  // slope tips the rest of the body: `lay` reads the land at 17 places along it, `sweep` lies over them
  // (All of it in the world, in metres, and back: the body may be tipped, and is drawn a little bigger or smaller than its radius)
  const B = new THREE.Vector3(), TO = new THREE.Matrix4(), LIE = 16, gs = new Float32Array(LIE + 1);
  const along = (e, s, yaw, W, out) => { const a = yaw + W.lag * s * s, r = Math.sin(s * 1.5) / Math.sin(1.5) * e.whipReach, k = (1 - s) * (1 - s), E = e.emergeAt; return out.set(E.x + (B.x - E.x) * k + Math.sin(a) * r, 0, E.z + (B.z - E.z) * k + Math.cos(a) * r); };
  const lay = (e, yaw, W) => {
    outer.updateWorldMatrix(true, false); TO.copy(outer.matrixWorld).invert(); B.copy(base).applyMatrix4(outer.matrixWorld);   // where it comes out, as drawn (the hits count it from emergeAt)
    for (let j = 0; j <= LIE; j++) { along(e, j / LIE, yaw, W, PB); gs[j] = e.crawl ? e.crawl.land(PB.x, PB.z) : e.pos.y; }
  };
  const sweep = (e, s, yaw, W, out) => {
    const j = Math.min(LIE - 1, (s * LIE) | 0), g = gs[j] + (gs[j + 1] - gs[j]) * (s * LIE - j), clear = 0.24 * e.r; along(e, s, yaw, W, out);
    out.y = g + clear + Math.max(0, B.y - gs[0] - clear) * (1 - s) * (1 - s) + W.tip * s * s * e.r; return out.applyMatrix4(TO);
  };
  const lash = (s, len, d, out) => out.set(base.x + d.x * s * len, 0.06 + base.y * (1 - s) * (1 - s), base.z + d.z * s * len);
  const smooth = (u) => { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); };
  let t = 0, grow = 0;
  // its whip (attack-motion "swipe", src/attack-motion.js): rears back into an S, holds it with the tip quivering,
  // goes dead still; cracks down tip last, thinning as it stretches, and a ripple runs base to tip along the floor;
  // then it lifts off base first, a wave running out to the tip, and sways back to idle
  const anim = (dt, e) => {
    t += dt;
    // where it lashes, in the body's own space (the body never turns: it's rooted)
    const a = Math.atan2(e.whipDir?.x ?? 0, e.whipDir?.z ?? 1) - e.root.rotation.y;
    dir.set(Math.sin(a), 0, Math.cos(a));
    const len = (e.whipReach ?? 0.25) / e.r;
    const emerging = e.state === 'emerge';
    grow = emerging ? 0 : Math.min(1, grow + dt * 3);
    const K = e.atk, ph = K ? K.phase : 'idle';
    let wind = 0, out = 0, rise = -1, wig = 1, tipQ = 0, thin = 0, rip = 0, at = 0, sway = 0;
    if (ph === 'build') {
      wind = coil(K.k, K.style.hold, K.style.over) * K.vary;           // reared back by 40%, past, then held
      wig = K.still ? 0 : 1;
      tipQ = wig * quiver(Math.max(0, (K.k - 0.57) / 0.43), K.t, e.phase) * K.quiet;   // the tip, over the last 0.3 s
    } else if (ph === 'swing') {
      // the lash (its step's own clock), then lying along its line (down); held as it was after that (the contact)
      const lashing = K.key === 'lash', d = K.key === 'down' ? Math.min(1, K.st / Math.max(1e-3, K.len)) : lashing ? 0 : 1;
      wind = K.vary; out = lashing ? Math.min(1, K.st / Math.max(1e-3, K.len)) : 1;
      thin = 0.15 * (out < 1 ? out : 1 - d);
      rip = 0.16 * (1 - d) * Math.min(1, d * 8); at = d * 1.2;            // a ripple running base to tip, dying away
    } else if (ph === 'recoil') {
      rise = K.k;
      sway = settle(K.k, K.style.bounces, K.style.damp) * Math.min(1, K.pt / 0.15) * 0.35 * K.side;
    }
    const W = e.sweep; if (W) { wind = out = thin = rip = sway = 0; rise = -1; }   // (the metronome word lays it out itself)
    const yaw = W ? Math.atan2(e.whipDir.x, e.whipDir.z) : 0; if (W?.lie > 0) lay(e, yaw, W);
    // the carcass twitches while the worm is coming
    body.rotation.x = emerging ? Math.sin(t * 40) * 0.05 * Math.min(1, t) : 0;
    for (let i = 0; i <= WORM.n; i++) {
      const s = (i / WORM.n) * grow;
      idle(s, t, PA);
      if (wind) PA.lerp(back(s, t, dir, wig, PB), wind);
      if (tipQ) { const w = tipQ * 0.3 * s * s * s; PA.x += dir.z * w; PA.z -= dir.x * w; }
      // on the floor along its line: lashing, the tip arrives last (a whip's crack); lifting off, the base goes first
      const u = W ? 0 : ph === 'swing' ? smooth(out * 1.6 - s * 0.6) : rise >= 0 ? 1 - smooth(rise * 1.8 - s * 0.8) : 0;
      if (u > 0) PA.lerp(lash(s, len, dir, PB), u);
      if (W?.lie > 0) PA.lerp(sweep(e, s, yaw, W, PB), smooth(W.lie * 1.5 - (1 - s) * 0.5));
      if (rip) { const g = (s - at) / 0.12; PA.y += rip * Math.exp(-g * g); }
      if (sway) { const w = sway * s * (1 - u); PA.x += dir.z * w; PA.z -= dir.x * w; }
      pts[i].copy(PA);
    }
    // the pieces, each from one point to the next (a little longer, so the joins close), thinning to the tip
    for (let i = 0; i < WORM.n; i++) {
      const b = beads[i], p = pts[i], n = pts[i + 1];
      const l = tmp.copy(n).sub(p).length(), th = thick * (1 - 0.55 * i / WORM.n) * (1 - thin) * (W ? 1 + 0.45 * W.lie : 1);
      b.visible = grow > 0.02;
      b.position.copy(p).add(n).multiplyScalar(0.5);
      if (l > 1e-5) b.quaternion.copy(q.setFromUnitVectors(FWD, tmp.divideScalar(l)));
      b.scale.set(th, th, (l * 1.15 + th * 0.5) * (K?.smear && i > WORM.n - 8 ? knobs().smear : 1));   // the smear frame: the tip stretched
    }
    // where the worm comes out, in the world: the burst and whip words read it
    (e.emergeAt ||= new THREE.Vector3()).copy(base).applyAxisAngle(UPV, e.root.rotation.y).multiplyScalar(e.r).add(e.pos);
  };
  anim.reset = () => { t = 0; grow = 0; };
  return { body: outer, face: new THREE.Group(), anim, deathRig: { detach: [beads[8], beads[18], beads[28], beads[38], beads[48], beads[58]] } };
}

// ------------------------------------------------------------------ wasp
// A yellowjacket, after the photo: a black head with big kidney-shaped compound eyes notched
// with yellow, a yellow face with a black mark and orange jaws, long black elbowed antennae; a
// fuzzy black thorax with yellow edges and spots; a thin waist; a plump abdomen in yellow and
// black bands (a black dot on each yellow band) tapering to its sting; two pairs of clear,
// amber-veined wings with an orange leading edge; and six yellow legs with orange feet, black at
// the hips. It flies with its wings a blur, legs hanging and abdomen pumping. Facing +z, centred
// on its thorax; about 3 radii long, antennae to sting.
function waspParts() {
  const R = seeded(83), black = '#121010', yellow = '#f2d21a', orange = '#e08a1c', hair = '#3a3228';
  // the abdomen (a lathe: u around, 0 = the top; v front 0 -> back 1): black at the waist, then
  // yellow bands with black between, each band dipping to a point in the middle of the back and
  // carrying a black dot each side, a black tip
  const gaster = wingTexture(512, 512, (g, w, h) => {
    g.fillStyle = black; g.fillRect(0, 0, w, h);
    const bands = [[0.12, 0.25], [0.3, 0.42], [0.47, 0.58], [0.63, 0.73], [0.78, 0.86]];
    for (const [a, b] of bands) {
      g.fillStyle = yellow; g.beginPath();
      g.moveTo(0, h * a);
      for (let x = 0; x <= w; x += 4) {                              // the band's front edge dips at the top (u = 0 / 1)
        const u = x / w, top = Math.min(u, 1 - u);
        g.lineTo(x, h * (a + Math.max(0, 0.06 - top * 0.3)));
      }
      g.lineTo(w, h * b); g.lineTo(0, h * b); g.closePath(); g.fill();
      g.fillStyle = black;
      for (const u of [0.12, 0.88]) { g.beginPath(); g.ellipse(u * w, h * (a + b) / 2 + 2, w * 0.035, h * (b - a) * 0.28, 0, 0, 7); g.fill(); }
    }
    for (let k = 0; k < 1500; k++) { g.fillStyle = `rgba(255,255,255,${R() * 0.06})`; g.fillRect(R() * w, R() * h, 2, 1); }
  });
  // the thorax (a sphere: u around from -x, v top -> bottom): fuzzy black, a yellow collar at the
  // front, two yellow spots behind, yellow side patches
  const thorax = wingTexture(512, 256, (g, w, h) => {
    g.fillStyle = black; g.fillRect(0, 0, w, h);
    g.fillStyle = yellow;
    g.beginPath(); g.ellipse(w * 0.75, h * 0.28, w * 0.2, h * 0.05, 0, 0, 7); g.fill();       // the collar along the front
    for (const u of [0.18, 0.32]) { g.beginPath(); g.ellipse(u * w, h * 0.28, w * 0.025, h * 0.04, 0, 0, 7); g.fill(); }   // two spots behind
    for (const u of [0, 0.5, 1]) { g.beginPath(); g.ellipse(u * w, h * 0.55, w * 0.06, h * 0.1, 0.4, 0, 7); g.fill(); }  // the side patches
    for (let k = 0; k < 2500; k++) { g.fillStyle = `rgba(${90 + R() * 60 | 0},${70 + R() * 40 | 0},40,${R() * 0.25})`; g.fillRect(R() * w, R() * h, 1, 2); }
  });
  // an eye: glossy black-brown with faint facets
  const eye = wingTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#1a1614'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) for (let x = (y / 3) % 2 ? 1.5 : 0; x < w; x += 3) { g.fillStyle = `rgba(120,100,80,${R() * 0.18})`; g.fillRect(x, y, 1.2, 1.2); }
  });
  // a wing (u along the span, v from the leading edge): clear with an amber tint, an orange-brown
  // leading edge, dark veins making a few big cells, smoky near the root
  const wing = wingTexture(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const m = g.createLinearGradient(0, 0, w, 0);
    m.addColorStop(0, 'rgba(160,110,50,.7)'); m.addColorStop(0.3, 'rgba(225,215,190,.42)'); m.addColorStop(1, 'rgba(235,230,215,.36)');
    g.fillStyle = m; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(200,110,30,.9)'; g.fillRect(0, 0, w * 0.62, h * 0.07);              // the leading edge
    g.fillStyle = 'rgba(150,80,20,.95)'; g.beginPath(); g.ellipse(w * 0.6, h * 0.06, w * 0.05, h * 0.05, 0, 0, 7); g.fill();   // the stigma
    g.strokeStyle = 'rgba(90,60,30,.95)'; g.lineCap = 'round'; g.lineWidth = 4;
    const vein = (pts) => { g.beginPath(); g.moveTo(pts[0][0] * w, pts[0][1] * h); for (const [x, y] of pts.slice(1)) g.lineTo(x * w, y * h); g.stroke(); };
    vein([[0, 0.2], [0.35, 0.22], [0.6, 0.12]]); vein([[0, 0.38], [0.3, 0.4], [0.55, 0.42], [0.85, 0.3]]); vein([[0, 0.55], [0.28, 0.6], [0.5, 0.65], [0.75, 0.62]]);
    g.lineWidth = 2;
    vein([[0.35, 0.22], [0.3, 0.4]]); vein([[0.55, 0.42], [0.6, 0.12]]); vein([[0.45, 0.17], [0.42, 0.41]]); vein([[0.5, 0.65], [0.55, 0.42]]); vein([[0.28, 0.6], [0.3, 0.4]]);
    vein([[0.6, 0.12], [0.75, 0.1], [0.85, 0.3]]); vein([[0.75, 0.62], [0.85, 0.3]]);
  });
  const wingGeo = (len, chord) => {
    const s = new THREE.Shape().moveTo(0, 0)
      .bezierCurveTo(len * 0.4, 0.01, len * 0.8, 0.0, len * 0.97, -chord * 0.25)
      .bezierCurveTo(len * 1.02, -chord * 0.55, len * 0.9, -chord * 0.85, len * 0.7, -chord * 0.85)
      .bezierCurveTo(len * 0.4, -chord * 0.8, len * 0.15, -chord * 0.55, 0, -chord * 0.15).closePath();
    const geo = new THREE.ShapeGeometry(s, 32), p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      uv.setXY(i, x / len, 1 + y / chord);
      p.setXYZ(i, x, Math.sin((x / len) * Math.PI) * 0.03, y);
    }
    geo.computeVertexNormals();
    return geo;
  };
  // the abdomen: plump, widest a third of the way back, tapering to the sting
  const LEN = 1.45, prof = [[0, 0.06], [0.05, 0.2], [0.18, 0.36], [0.38, 0.42], [0.6, 0.38], [0.8, 0.26], [0.93, 0.12], [1, 0.02]];
  const curve = new THREE.CatmullRomCurve3(prof.map(([v, r]) => V(r, v, 0)));
  const gasterGeo = new THREE.LatheGeometry(curve.getPoints(60).map((p) => new THREE.Vector2(Math.max(0.006, p.x), p.y * LEN)), 28)
    .rotateX(-Math.PI / 2).scale(1, 0.95, 1);
  seamed(gasterGeo, 0, LEN, 6, 0.05);   // its six bands, each overlapping the next
  const hairs = (n, c, rad, len, col = hair) => {
    const out = [];
    for (let k = 0; k < n; k++) {
      const d = V(R() - 0.5, R() * 0.9 - 0.2, R() - 0.5).normalize(), a = c.clone().add(d.clone().multiply(rad));
      out.push(rod(a, a.clone().addScaledVector(d, len * (0.6 + R() * 0.7)), 0.007, 0.0015, col));
    }
    return out;
  };
  // a leg on the +x side from its hip: black coxa, yellow femur and tibia, orange tarsus in segments
  const legGeo = (fwd, sc) => {
    const a = V(0, 0, 0), b = V(0.12, -0.08, fwd * 0.05), c = V(0.3 * sc, -0.42 * sc, fwd * 0.18), d = V(0.34 * sc, -0.85 * sc, fwd * 0.12 - 0.05), f = V(0.36 * sc, -1.15 * sc, fwd * 0.1 - 0.1);
    const parts = [smoothLimb(a, b, 0.05, 0.045, black), smoothLimb(b, c, 0.042, 0.035, yellow), smoothLimb(c, d, 0.032, 0.026, yellow), ellipsoid(0.038, 0.038, 0.038, c, orange, 8)];
    for (let k = 0; k < 5; k++) { const p = d.clone().lerp(f, k / 5), q = d.clone().lerp(f, (k + 0.85) / 5); parts.push(rod(p, q, 0.022, 0.016, orange), ellipsoid(0.02, 0.02, 0.02, q, '#c86a14', 6)); }
    parts.push(...[-1, 1].map((k) => rod(f, f.clone().add(V(k * 0.02, -0.04, 0.03)), 0.008, 0.002, '#5a2a0c')));
    return merge(parts);
  };
  const body = [
    ellipsoid(0.3, 0.27, 0.16, V(0, 0.05, 0.86), black, 24),             // the head, wide and flat-fronted
    ellipsoid(0.14, 0.13, 0.05, V(0, -0.06, 0.99), yellow, 18),           // the face (clypeus)...
    ellipsoid(0.03, 0.06, 0.02, V(0, -0.04, 1.04), black, 8),             // ...with its black mark
    ellipsoid(0.09, 0.05, 0.03, V(0, 0.14, 0.98), yellow, 12),            // yellow brow between the antennae
    ...[-1, 1].flatMap((s) => [rod(V(s * 0.03, -0.17, 1.0), V(s * 0.07, -0.26, 1.06), 0.04, 0.015, orange), ellipsoid(0.03, 0.06, 0.03, V(s * 0.2, 0.06, 0.95), yellow, 8)]),   // jaws, the yellow eye notches
    ...[-1, 1].map((s) => tube([V(s * 0.06, 0.12, 1.0), V(s * 0.1, 0.32, 1.12), V(s * 0.16, 0.36, 1.22), V(s * 0.22, 0.12, 1.42), V(s * 0.26, -0.2, 1.52)], 0.026, black, 18)),   // elbowed antennae
    ellipsoid(0.15, 0.15, 0.12, V(0, 0.0, 0.7), black, 14),               // the neck
    ellipsoid(0.13, 0.12, 0.14, V(0, -0.02, 0.07), black, 14),            // the waist (petiole)
    ...hairs(70, V(0, 0.05, 0.42), V(0.3, 0.3, 0.38), 0.07),               // fuzz on the thorax
    ...hairs(30, V(0, 0.05, 0.86), V(0.28, 0.25, 0.14), 0.05),             // and the head
  ];
  return {
    gaster, thorax, eye, wing,
    gasterGeo: gasterGeo.translate(0, 0, 0.02),
    sting: merge([rod(V(0, 0, -LEN + 0.04), V(0, -0.03, -LEN - 0.1), 0.024, 0.003, '#3a2210')]),
    // the thorax: the scutum domed high, narrowing to the neck, the scutellum's bump behind (sculpted: the paint stays)
    thoraxGeo: sculpt(shellGrid(40, 28), (p) => {
      const neck = THREE.MathUtils.smoothstep(p.z, 0.5, 1);
      p.x *= 1 - 0.2 * neck; p.y *= 1 - 0.15 * neck;
      if (p.y > 0) p.y *= 1 + 0.08 * bump((p.z - 0.1) ** 2, 0.4) + 0.06 * bump((p.z + 0.7) ** 2, 0.15); else p.y *= 0.85;
    }).scale(0.3, 0.3, 0.4).translate(0, 0.02, 0.42),
    eyeGeo: shellGrid(24, 16).scale(0.1, 0.2, 0.13),
    foreGeo: wingGeo(1.55, 0.36), hindGeo: wingGeo(1.05, 0.28),
    body: merge(body),
    legs: [[0.55, 1, 0.9], [0.4, 0, 1], [0.27, -1, 1.1]].map(([z, fwd, sc]) => ({ z, geo: legGeo(fwd, sc) })),
  };
}

// (another world's wasp brings its own parts and materials: `parts`, named as waspParts does, and `skins`)
export function buildWasp({ parts = null, skins = null } = {}) {
  const G = parts || (GEO.wasp ||= waspParts()), low = isLowGfx(); let M = mats();
  if (skins) M = skins;
  else if (!M.wpGaster) {
    M.wpGaster = new THREE.MeshPhysicalMaterial({ map: G.gaster, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2, ...(low ? {} : { normalMap: bugNormalMap('chitin', 3), normalScale: new THREE.Vector2(0.32, 0.32) }) });
    M.wpThorax = new THREE.MeshStandardMaterial({ map: G.thorax, roughness: 0.58, ...(low ? {} : { normalMap: bugNormalMap('velvet', 3), normalScale: new THREE.Vector2(0.38, 0.38) }) });
    M.wpEye = new THREE.MeshPhysicalMaterial({ map: G.eye, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, ...(low ? {} : { normalMap: bugNormalMap('ommatidia', 3), normalScale: new THREE.Vector2(0.7, 0.7) }) });
    M.wpWing = new THREE.MeshStandardMaterial({ map: G.wing, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.15, depthWrite: false });
    M.wpBody = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 });
    for (const [m, l] of [[M.wpGaster, { base: 0.25, rim: 0.5, sheen: 0.16 }], [M.wpThorax, { base: 0.2, rim: 0.5, sheen: 0.08 }], [M.wpEye, { base: 0.15, rim: 0.4, sheen: 0.3, eye: true }], [M.wpWing, { base: 0.25, rim: 0.4 }], [M.wpBody, { base: 0.2, rim: 0.45, sheen: 0.14 }]]) standOut(m, l);
  }
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  const add = (parent, geo, mat, at) => { const m = new THREE.Mesh(geo, mat); if (at) m.position.copy(at); parent.add(m); return m; };
  add(body, G.body, M.wpBody);
  add(body, G.thoraxGeo, M.wpThorax);
  const face = eyeGroup(body, [-1, 1].map((s) => { const e = add(body, G.eyeGeo, M.wpEye, V(s * 0.24, 0.04, 0.88)); e.rotation.set(0.15, s * 0.5, 0); return e; }));
  // the abdomen hangs from the waist, a little low, and pumps as it flies
  const tail = new THREE.Group();
  tail.position.set(0, -0.04, 0.02);
  tail.rotation.x = -0.35;
  body.add(tail);
  add(tail, G.gasterGeo, M.wpGaster, V(0, 0, -0.02));
  add(tail, G.sting, M.wpBody);
  G.sting.computeBoundingBox();
  const tip = new THREE.Object3D();                // where the sting ends (the stories look for it)
  tip.name = 'tip';
  tip.position.set(0, -0.03, G.sting.boundingBox.min.z);
  tail.add(tip);
  const wings = [];
  for (const [geo, z, fore] of [[G.foreGeo, 0.52, true], [G.hindGeo, 0.36, false]]) for (const s of [-1, 1]) {
    const hinge = new THREE.Group(), flap = new THREE.Group();
    hinge.position.set(s * 0.14, 0.26, z);
    hinge.rotation.y = s * (fore ? 0.55 : 0.7);                           // swept back over the abdomen
    hinge.add(flap);
    const m = add(flap, geo, M.wpWing);
    m.scale.x = s;
    body.add(hinge);
    wings.push({ s, fore, flap, hinge, sweep: hinge.rotation.y });
  }
  const legs = [];
  G.legs.forEach((L, pair) => [-1, 1].forEach((s) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.12, -0.2, L.z);
    hip.scale.x = s;
    add(hip, L.geo, M.wpBody);
    body.add(hip);
    legs.push({ s, pair, hip });
  }));
  let t = 0;
  const CURL = 2.25;   // how far the abdomen curls under to point its sting ahead (radians, past its rest angle)
  // its dive (attack-motion "lunge", src/attack-motion.js): rears, the abdomen curling under to point the sting at
  // you, pumping faster; the pumping stops and the wings sweep half back; it darts nose-down along its line, wings
  // held swept back, stretched, legs tucked, the sting ahead. A miss pulls up (a landed sting kills it): its nose
  // swings through level, it banks, and its wings start up again, fore then hind.
  const anim = (dt, e) => {
    t += dt;
    const ph0 = e?.phase || 0, speed = e?.vel ? Math.hypot(e.vel.x, e.vel.z) : 0, A = e?.atk, ph = A ? A.phase : 'idle', S = THREE.MathUtils.smoothstep;
    let rear = 0, curl = 0, pump = 6, still = 0, sweep = 0, foreAmp = 1, hindAmp = 1, tuck = 0, len = 1, roll = 0, bob = 1, pitch = 0.05, dive = 0;
    const down = e?.diveDir ? Math.asin(THREE.MathUtils.clamp(-e.diveDir.y, -1, 1)) : 0;   // its nose-down angle along the dive line
    if (ph === 'build') {
      const c = Math.min(1.1, coil(A.k, A.style.hold, A.style.over) * A.vary);
      rear = 0.52 * c; curl = c; pump = 6 + 20 * A.k;
      if (lockBeat(A)) rear -= 0.1;              // the lock: its nose dips at you
      still = A.still ? 1 : 0; sweep = still * 0.5;   // the last 0.1 s: the pumping stops, the wings sweep half back
      roll = (1 - still) * quiver(A.k, A.t, ph0) * 0.05 * A.quiet;
      bob = 1 - S(A.pt, 0, 0.1);
    } else if (ph === 'swing') {
      dive = S(A.pt, 0, 0.06);                   // tips over, not jumps, to nose-down
      rear = 0.52 * Math.min(1.1, A.vary) * (1 - dive); curl = Math.min(1.1, A.vary); pitch = 0.05 + (down - 0.05) * dive; sweep = 1; still = 1; tuck = 1;
      foreAmp = hindAmp = 0;                     // no flapping: a dart silhouette
      len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * dive;
      bob = 0;
    } else if (ph === 'recoil') {
      const u = settle(A.k, A.style.bounces, A.style.damp), p = A.pt;
      pitch = 0.05 + (down - 0.05) * u; curl = S(1 - p / 0.4, 0, 1); sweep = 1 - S(p, 0.05, 0.3); tuck = 1 - S(p, 0, 0.3);
      roll = A.side * 0.52 * Math.sin(Math.PI * Math.min(1, A.k / A.tier.end));   // banks past level, and is level again by the last fifth
      foreAmp = S(p, 0.1, 0.25); hindAmp = S(p, 0.2, 0.35);              // the wings restart, fore then hind
      len = 1 + (A.tier.stretch - 1) * Math.max(0, u);
      bob = S(p, 0.3, 0.6);
    } else {
      pitch += Math.min(1, speed * 4) * 0.15;
      if (e?.onSentry) { foreAmp = hindAmp = LOOK.num('bug-sentry-wings', 0.4); bob = 0.5; }   // on sentry by its nest: a low, idle buzz
    }
    // Wriggle through the throat head-first. Folded wings clear the lip before beating.
    const exit = e?.hatchYaw != null ? 1 - S(e.spawnT, 0, 1) : 0;
    if (exit) {
      sweep = exit * 1.6;
      foreAmp = 1 - S(exit, 0.06, 0.48);
      hindAmp = 1 - S(exit, 0, 0.35);
      pitch += (0.65 - pitch) * exit;
      bob *= 1 - exit;
    }
    for (const W of wings) {
      const amp = W.fore ? foreAmp : hindAmp;
      W.flap.rotation.z = W.s * (0.1 + Math.sin(t * 80 + (W.fore ? 0 : 0.5)) * 0.7 * amp);   // a blur of wings
      W.hinge.rotation.y = W.sweep + W.s * sweep * 0.45;
    }
    for (const L of legs) L.hip.rotation.x = 0.4 + L.pair * 0.15 + Math.sin(t * 3 + L.pair + ph0) * 0.06 * (1 - tuck) + tuck * 0.5;   // hanging, trailing back (tucked in a dive)
    tail.rotation.x = -0.35 - curl * CURL + Math.sin(t * pump + ph0) * 0.06 * (1 - still);   // the abdomen pumps, faster as it winds up
    const yaw = exit ? e.hatchYaw - e.root.rotation.y : 0;
    body.position.set(-Math.sin(yaw) * 1.25 * exit, Math.sin(t * 5 + ph0) * 0.08 * bob + 0.96 * exit, -Math.cos(yaw) * 1.25 * exit);
    body.rotation.set(pitch - rear, Math.atan2(Math.sin(yaw), Math.cos(yaw)) * exit, roll, 'YXZ');
    stretch(body, len);
    if (A) eyes(face, A);
  };
  anim.reset = () => {
    t = 0; stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); tail.rotation.x = -0.35;
    for (const W of wings) { W.flap.rotation.z = 0; W.hinge.rotation.y = W.sweep; }
    for (const L of legs) L.hip.rotation.x = 0.4 + L.pair * 0.15;
    restEyes(face);
  };
  return { body: outer, face: new THREE.Group(), anim, deathRig: { detach: wings.map((w) => ({ mesh: w.hinge, mode: 'flutter' })), props: [{ mesh: tail, mode: 'stick' }], eyes: face } };
}

// ------------------------------------------------------------------ butterfly
// A monarch: a slim black body (thorax, head and a long abdomen) with the monarch's white dots on its
// head and thorax, clubbed antennae and six thin tucked legs; two pairs of big wings painted at load
// (a canvas, no download): deep orange cells between thick black veins, a black border with two rows
// of white dots, pale orange spots by the forewing's tip. It flies like a real one: a few quick
// beats, then a glide on wings held in a shallow V, its body bobbing up on every downstroke and the
// hindwings a little behind the forewings. Facing +z, centred on its thorax; about 2 radii long and
// 3.8 across the wings. Its prism (attack-motion "throw"): it rears, wings clapped high, while a ball
// of hot rainbow light grows between its forelegs, then flings it with one big downstroke.

// A wing's outline: a start point, then cubic béziers [c1, c2, end], in the wing's own plane (x out
// from the hinge, y forward), radius units. `margin` lists the segments along the outer edge.
const FOREWING = { at: [0, 0.12], segs: [[[0.6, 0.36], [1.55, 0.44], [2.0, 0.2]], [[2.16, 0.04], [1.62, -0.6], [1.24, -0.8]], [[0.9, -0.72], [0.3, -0.36], [0.02, -0.12]]], margin: [1], costa: 0,
  cell: [[0.05, 0.02], [0.95, 0.13], [0.86, -0.26], [0.1, -0.08]] };
const HINDWING = { at: [0, 0], segs: [[[0.4, 0.12], [0.95, 0.1], [1.25, -0.06]], [[1.56, -0.3], [1.28, -0.96], [0.76, -1.06]], [[0.36, -1.14], [0.14, -1.0], [0.04, -0.62]], [[0.0, -0.32], [0.0, -0.2], [0, -0.12]]], margin: [1, 2],
  cell: [[0.04, -0.04], [0.8, -0.14], [0.6, -0.62], [0.06, -0.25]] };
const bez = (a, b, c, d, t) => { const u = 1 - t; return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]; };
const segStart = (W, i) => (i ? W.segs[i - 1][2] : W.at);
// n points along segment i, from t0 to t1
const along = (W, i, n, t0 = 0, t1 = 1) => Array.from({ length: n }, (_, k) => bez(segStart(W, i), ...W.segs[i], t0 + (t1 - t0) * (n > 1 ? k / (n - 1) : 0.5)));

// the wing as a flat mesh in the XZ plane (x out, z forward), UVs over its bounding box
function monarchWing(W) {
  const s = new THREE.Shape().moveTo(...W.at);
  for (const [a, b, c] of W.segs) s.bezierCurveTo(...a, ...b, ...c);
  const g = new THREE.ShapeGeometry(s, 16);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox, p = g.attributes.position, uv = g.attributes.uv, S = Math.max(max.x - min.x, max.y - min.y);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    uv.setXY(i, (x - min.x) / S, (y - min.y) / S);   // one scale both ways, as the painting has
    p.setXYZ(i, x, Math.sin(Math.min(1, x / 2) * Math.PI) * 0.04 - (y * y) * 0.03, y);   // a soft camber, like a real wing's
  }
  g.computeVertexNormals();
  W.box = { x0: min.x, y0: min.y, w: max.x - min.x, h: max.y - min.y };
  return g;
}

// its painting: the same outline drawn on a canvas (canvas y runs down, so the wing's y is flipped)
function paintMonarch(W, fore) {
  const B = W.box, size = 512, R = seeded(fore ? 23 : 41);
  return wingTexture(size, size, (g) => {
    const k = size / Math.max(B.w, B.h), X = (x) => (x - B.x0) * k, Y = (y) => size - (y - B.y0) * k;
    const path = new Path2D(); path.moveTo(X(W.at[0]), Y(W.at[1]));
    for (const [a, b, c] of W.segs) path.bezierCurveTo(X(a[0]), Y(a[1]), X(b[0]), Y(b[1]), X(c[0]), Y(c[1]));
    path.closePath();
    g.fillStyle = '#120c08'; g.fillRect(0, 0, size, size);                          // (outside the outline: never drawn)
    g.save(); g.clip(path);
    const glow = g.createRadialGradient(X(0), Y(0), 0, X(0), Y(0), 2 * k);           // deep at the base, brighter out
    glow.addColorStop(0, '#b8430c'); glow.addColorStop(0.35, '#e0600f'); glow.addColorStop(1, '#f5891e');
    g.fillStyle = glow; g.fill(path);
    g.strokeStyle = '#120c08'; g.lineCap = 'round'; g.lineJoin = 'round';
    // the veins: the cell by the body, then veins running out from its far edge to the outer edge, side
    // by side as on a real wing (spread along the cell's edge), thickening as they reach the border
    const cell = W.cell, ends = W.margin.flatMap((i) => along(W, i, fore ? 7 : 5, 0.1, 0.9));
    if (fore) ends.unshift(...along(W, W.costa, 2, 0.7, 0.85).reverse());
    g.lineWidth = 0.04 * k;
    g.beginPath(); cell.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); g.stroke();
    ends.forEach(([x, y], j) => {
      const f = ends.length > 1 ? j / (ends.length - 1) : 0.5, sx = cell[1][0] + (cell[2][0] - cell[1][0]) * f, sy = cell[1][1] + (cell[2][1] - cell[1][1]) * f;
      const mx = sx + (x - sx) * 0.55, my = sy + (y - sy) * 0.55 + (fore ? 0.04 : 0);
      for (const [w, a] of [[0.026, 0], [0.038, 0.5], [0.055, 0.8]]) {             // (each a little thicker further out)
        g.lineWidth = w * k; g.beginPath();
        const ax = sx + (x - sx) * a, ay = sy + (y - sy) * a;
        g.moveTo(X(ax), Y(ay)); g.quadraticCurveTo(X(mx), Y(my), X(x), Y(y)); g.stroke();
      }
    });
    g.lineWidth = 0.04 * k;
    for (const [x, y] of [cell[0], cell[3]]) { g.beginPath(); g.moveTo(X(0.02), Y(y * 0.5)); g.lineTo(X(x), Y(y)); g.stroke(); }
    if (!fore) for (const f of [0.35, 0.65]) { const [x, y] = bez(segStart(W, 2), ...W.segs[2], f); g.lineWidth = 0.035 * k; g.beginPath(); g.moveTo(X(0.05), Y(-0.15)); g.quadraticCurveTo(X(x * 0.6), Y(y * 0.5), X(x), Y(y)); g.stroke(); }   // the veins along the inner edge
    // the black border (and the dark front edge), then the dots in it
    g.lineWidth = (fore ? 0.3 : 0.28) * k; g.stroke(path);
    if (fore) {                                                                       // the black tip, with its pale orange spots
      g.fillStyle = '#120c08'; g.beginPath(); g.moveTo(X(1.3), Y(0.42)); g.quadraticCurveTo(X(1.55), Y(0.12), X(1.98), Y(-0.08)); g.lineTo(X(2.3), Y(0.3)); g.closePath(); g.fill();
      for (const [x, y, r, c] of [[1.62, 0.18, 0.05, '#f7a43c'], [1.74, 0.08, 0.045, '#f7a43c'], [1.5, 0.26, 0.04, '#f5b85a'], [1.84, 0.0, 0.035, '#f4efe6'], [1.68, 0.3, 0.03, '#f4efe6'], [1.38, 0.34, 0.03, '#f4efe6']]) {
        g.fillStyle = c; g.beginPath(); g.ellipse(X(x), Y(y), r * k * 1.3, r * k, 0.5, 0, 7); g.fill();
      }
    }
    // two rows of white dots in the border, set in from the edge toward the wing's middle
    const mid = [B.x0 + B.w * 0.45, B.y0 + B.h * 0.5];
    for (const [row, n, r] of [[0.05, fore ? 18 : 16, 0.022], [0.12, fore ? 12 : 10, 0.026]]) {
      for (const [x, y] of W.margin.flatMap((i) => along(W, i, Math.round(n / W.margin.length), 0.04, 0.96))) {
        const dx = mid[0] - x, dy = mid[1] - y, d = Math.hypot(dx, dy), j = 1 + (R() - 0.5) * 0.4;
        g.fillStyle = '#f4efe6'; g.beginPath(); g.ellipse(X(x + dx / d * row), Y(y + dy / d * row), r * k * j, r * k * 0.8 * j, Math.atan2(dy, dx), 0, 7); g.fill();
      }
    }
    if (fore) for (const [x, y] of along(W, W.costa, 5, 0.5, 0.92)) { g.fillStyle = '#f4efe6'; g.beginPath(); g.arc(X(x), Y(y - 0.06), 0.02 * k, 0, 7); g.fill(); }
    g.restore();
  });
}

function butterflyParts() {
  const black = '#141012', soot = '#241c1e', white = '#f2ede4';
  const thorax = loft([
    { z: -0.14, y: -0.02, rx: 0.11, ry: 0.10, color: black, ao: 0.85 },
    { z: 0.08, y: 0.02, rx: 0.17, ry: 0.16, top: 1.08, bot: 0.85, color: black, ao: 1.0 },
    { z: 0.30, y: 0.02, rx: 0.15, ry: 0.14, color: black, ao: 0.95 },
    { z: 0.40, y: 0.02, rx: 0.09, ry: 0.09, color: black, ao: 0.82 },
    { z: 0.50, y: 0.02, rx: 0.13, ry: 0.12, color: black, ao: 1.0 },
    { z: 0.60, y: 0.01, rx: 0.07, ry: 0.07, color: black, ao: 0.9 },
  ], 12);
  const abdomen = segmentedAbdomen({ z0: -1.18, z1: -0.12, y0: -0.05, y1: -0.02, rx: 0.115, ry: 0.105, rings: 7, groove: 0.08, color: soot, bandColor: black, top: 1.0, bot: 0.88, radial: 10 });
  const spots = [[0.05, 0.08, 0.54], [-0.05, 0.08, 0.54], [0.08, 0.02, 0.58], [-0.08, 0.02, 0.58], [0.1, 0.1, 0.3], [-0.1, 0.1, 0.3], [0.13, 0.04, 0.05], [-0.13, 0.04, 0.05], [0.06, 0.15, 0.12], [-0.06, 0.15, 0.12]]
    .map(([x, y, z]) => paintWithUV(new THREE.SphereGeometry(1, 6, 5).scale(0.022, 0.022, 0.022).translate(x, y, z), white, 0.05));
  const antennae = [-1, 1].flatMap((s) => [
    taperedLimb([V(s * 0.04, 0.1, 0.56), V(s * 0.16, 0.36, 0.9), V(s * 0.3, 0.5, 1.2)], [0.014, 0.011, 0.016], black, 5),
    paintWithUV(new THREE.SphereGeometry(1, 8, 6).scale(0.035, 0.035, 0.07).translate(s * 0.31, 0.51, 1.23), black, 0.15),
  ]);
  const legs = [-1, 1].flatMap((s) => [0.3, 0.12, -0.08].map((z) => taperedLimb([V(s * 0.08, -0.1, z), V(s * 0.18, -0.34, z + 0.12)], [0.018, 0.008], black, 5)));
  const body = merge([thorax, abdomen, ...spots, ...antennae, ...legs]);
  const fore = monarchWing(FOREWING), hind = monarchWing(HINDWING);
  return { body, fore, hind, foreMap: paintMonarch(FOREWING, true), hindMap: paintMonarch(HINDWING, false), ball: prismFacets(LOOK.list('prism-colors', ['#ff2a2a', '#ff7a1a', '#ffcc1a', '#ff4fa0', '#ff2ad4']).map((c) => new THREE.Color(c))) };
}

export function buildButterfly() {
  const G = (GEO.butterfly ||= butterflyParts()), M = mats();
  if (!M.bfFore) {
    const wing = (map) => { const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.7 }); standOut(m, { base: 0.3, rim: 0.15 }); return m; };   // (little rim: seen edge-on a wing would wash out white)
    M.bfFore = wing(G.foreMap); M.bfHind = wing(G.hindMap);
    M.bfBall = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, toneMapped: false });   // the ball it holds: the thrown ball's faceted rainbow shell (batch.js perInstance); unlit, bloom lifts it
    M.bfBall.userData.perInstance = true;
  }
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  body.add(new THREE.Mesh(G.body, M.velvet));
  const face = plainEyes(body, { y: 0.06, z: 0.58, size: 0.03, gap: 0.07 });
  const ball = new THREE.Mesh(G.ball, M.bfBall);
  ball.userData.color = new THREE.Color();
  ball.position.set(0, -0.22, 0.72); ball.scale.setScalar(0.001);
  body.add(ball);
  const wings = [];
  for (const [geo, mat, z, y, hind] of [[G.fore, M.bfFore, 0.2, 0.1, false], [G.hind, M.bfHind, 0.02, 0.085, true]]) for (const s of [-1, 1]) {
    const hinge = new THREE.Group(), m = new THREE.Mesh(geo, mat);
    hinge.position.set(s * 0.1, y, z);
    hinge.scale.setScalar(0.85);   // about 3.8 radii across: a real monarch's wings, against its body
    m.scale.x = s;
    hinge.add(m);
    body.add(hinge);
    wings.push({ s, hind, hinge });
  }
  const beatT = LOOK.num('butterfly-beat', 0.17), glideT = LOOK.num('butterfly-glide', 0.45), V0 = LOOK.num('butterfly-glide-v', 0.3);
  let t = 0, held = 0;
  const anim = (dt, e) => {
    t += dt;
    const ph0 = e?.phase || 0, A = e?.atk, ph = A ? A.phase : 'idle', S = THREE.MathUtils.smoothstep;
    // the flight: 2 to 4 beats, then a glide (each butterfly on its own count)
    const n = 2 + Math.floor((ph0 * 7) % 3), cyc = n * beatT + glideT, c = (t + ph0 * 3) % cyc;
    const flap = c < n * beatT ? Math.sin((c / beatT) * Math.PI * 2) : 0;   // up, then down through the glide angle
    let lift = 0, clap = 0, down = 0, len = 1, shake = 0, glow = 0, bell = 0, rk = 1;
    if (ph === 'build') {
      lift = coil(A.k, A.style.hold, A.style.over) * A.vary; clap = S(A.k, 0, 0.3);
      shake = A.still ? 0 : quiver(A.k, A.t, ph0) * A.quiet; glow = A.k;
    } else if (ph === 'swing') {
      const s = snap(Math.min(1, A.pt / A.style.strike), A.tier.over);
      lift = A.vary * Math.max(0, 1 - s); clap = 1 - s; down = s; bell = 0.65 * Math.min(1, s); rk = knobs().recoilKick;
      len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * Math.min(1, s);
    } else if (ph === 'recoil') {
      const u = Math.min(1, A.k / A.tier.end); rk = knobs().recoilKick;
      down = recoilKick(u, 0.9 * rk);                              // hard fling snaps back into a big wing-billow catch
      bell = recoilBell(u);
      len = 1 - A.tier.squash * bell;
    }
    if (ph === 'idle') lift = held *= Math.exp(-12 * dt); else held = lift;   // (broken off: it settles, not pops)
    const still = Math.max(clap, Math.min(1, Math.abs(down) * 1.4));
    for (const W of wings) {
      const f = W.hind ? Math.sin(((c - 0.025) / beatT) * Math.PI * 2) * (c < n * beatT ? 1 : 0) : flap;   // the hindwing trails
      let a = V0 + 0.85 * f;
      a += (1.45 + shake * 0.08 - a) * clap;                       // clapped high over its back, quivering
      a += (-0.65 - a) * Math.min(1, Math.max(0, down) * 1.25);    // the fling: one hard downstroke
      a += Math.max(0, -down) * (W.hind ? 0.95 : 0.72);            // overlapping sail-billow catch on recoil (hindwings trail higher)
      W.hinge.rotation.set(0, W.s * (0.08 * f + (W.hind ? -0.18 : 0.05) - down * (W.hind ? 0.34 : 0.25)), W.s * THREE.MathUtils.lerp(a, 1.34, e?.entryK || 0));
    }
    body.position.set(shake * 0.02, -0.08 * flap * (1 - still) - 0.05 * (c >= n * beatT ? (c - n * beatT) / glideT : 0) + 0.12 * lift + 0.28 * rk * bell, -0.44 * rk * bell);
    body.rotation.set(0.12 * (c < n * beatT ? 1 : 0.3) - lift * 0.5 + down * 0.45 - 0.32 * rk * bell, 0, shake * 0.05 + (A ? A.side : 1) * 0.24 * rk * bell);
    stretch(body, len);
    // the ball between its forelegs: grows and spins as it winds up; gone as it's thrown
    const b = ph === 'build' ? 0.06 + 0.16 * glow : 0.001;
    ball.scale.setScalar(b);
    ball.rotation.set(t * 3, t * 10, 0);
    ball.userData.color.setScalar(LOOK.num('prism-glow', 1));
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = 0; held = 0; stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); ball.scale.setScalar(0.001); restEyes(face); };
  return { body: outer, face: new THREE.Group(), anim, deathRig: { detach: wings.map((w) => ({ mesh: w.hinge, mode: 'flutter' })), props: [{ mesh: ball, mode: 'pop' }], eyes: face } };
}

// ------------------------------------------------------------------ firefly
// A firefly beetle in flight, after the photo: an orange shield over a tucked black head with big
// glossy eyes and long beaded antennae, an orange thorax, a dark banded abdomen ending in the
// lantern (its last two segments). Its wing covers, dark with orange edges, are raised up and out on
// hinges at their front inner corners, and under them the smoky, veined hind wings beat as a blur.
// The lantern is a glowing mesh (not a light) that swells and fades once every --firefly-blink-beats
// beats of the song in the hostile colour (--hostile-firefly), and stays lit while it lifts its tail
// to throw. Facing +z, centred on its thorax; about 2.6 radii long.
function fireflyParts() {
  const dark = '#1c100c', band = '#5a2e12', orange = '#c85410', shieldCol = '#d8621a', ink = '#140c08', eyeCol = '#0a0e22', leg = '#b4500e';
  const thorax = loft([
    { z: -0.18, y: -0.04, rx: 0.25, ry: 0.20, color: orange, ao: 0.85 },
    { z: 0.16, y: -0.02, rx: 0.30, ry: 0.25, top: 1.05, bot: 0.82, color: orange, ao: 1.0 },
    { z: 0.50, y: 0.0, rx: 0.26, ry: 0.22, color: orange, ao: 0.94 },
    { z: 0.76, y: -0.03, rx: 0.18, ry: 0.16, color: ink, ao: 0.88 },
    { z: 0.98, y: -0.05, rx: 0.14, ry: 0.13, color: ink, ao: 0.94 },
  ], 14);
  const pronotum = loft([
    { z: 0.30, y: 0.14, rx: 0.34, ry: 0.11, top: 1.1, bot: 0.35, color: shieldCol, ao: 0.9 },
    { z: 0.58, y: 0.16, rx: 0.42, ry: 0.13, top: 1.15, bot: 0.3, color: shieldCol, ao: 1.0 },
    { z: 0.88, y: 0.12, rx: 0.32, ry: 0.10, top: 1.0, bot: 0.3, color: orange, ao: 0.94 },
    { z: 1.02, y: 0.09, rx: 0.14, ry: 0.05, top: 0.9, bot: 0.3, color: orange, ao: 0.88 },
  ], 14);
  const abdomen = segmentedAbdomen({ z0: -0.96, z1: -0.16, y0: -0.12, y1: -0.06, rx: 0.29, ry: 0.19, rings: 5, groove: 0.1, color: dark, bandColor: band, top: 1.0, bot: 0.84, radial: 12 });
  const beads = (s) => taperedLimb([V(s * 0.07, 0.0, 1.02), V(s * 0.16, 0.11, 1.24), V(s * 0.24, 0.16, 1.48), V(s * 0.30, 0.12, 1.75)], [0.034, 0.030, 0.025, 0.018], ink, 6);
  const legs = [-1, 1].flatMap((s) => [0.5, 0.22, -0.06].flatMap((z, i) => {
    const hip = V(s * 0.18, -0.18, z), knee = V(s * 0.4, -0.3, z - 0.06), foot = V(s * (0.32 + i * 0.04), -0.48, z - 0.34);
    return [taperedLimb([hip, knee], [0.045, 0.035], leg, 5), taperedLimb([knee, foot], [0.03, 0.014], ink, 5)];
  }));
  const body = merge([thorax, pronotum, abdomen, beads(-1), beads(1), ...legs]);
  const eyesGeo = merge([-1, 1].map((s) => paintWithUV(new THREE.SphereGeometry(1, 12, 10).scale(0.1, 0.12, 0.1).translate(s * 0.14, -0.04, 0.96), eyeCol, 0.1)));

  // a wing cover: half an elongated dome, dark with an orange rim round its outer edge and down the seam (UVs kept for MAT.striae)
  const EC = V(0, 0.08, -0.42), EE = V(0.34, 0.22, 0.92);
  const cover = (s) => {
    const out = new THREE.SphereGeometry(1, 20, 12, s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI, 0, Math.PI * 0.56).scale(EE.x, EE.y, EE.z).translate(EC.x, EC.y, EC.z).toNonIndexed();
    const p = out.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), D = new THREE.Color(dark), O = new THREE.Color(orange);
    for (let i = 0; i < p.count; i++) {
      const y = (p.getY(i) - EC.y) / EE.y, x = Math.abs(p.getX(i)) / EE.x;
      c.copy(D).lerp(O, Math.max(THREE.MathUtils.smoothstep(-y, -0.02, 0.12), 1 - THREE.MathUtils.smoothstep(x, 0.03, 0.09)));
      col.set([c.r, c.g, c.b], i * 3);
    }
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const inside = paintWithUV(out.clone().translate(-EC.x, -EC.y, -EC.z).scale(0.95, 0.9, 0.97).translate(EC.x, EC.y, EC.z), '#3a2416', 0.1);
    const q = inside.attributes.position;
    for (let i = 0; i < q.count; i += 3) { const a = [q.getX(i), q.getY(i), q.getZ(i)]; q.setXYZ(i, q.getX(i + 1), q.getY(i + 1), q.getZ(i + 1)); q.setXYZ(i + 1, ...a); }
    return merge([out, inside]);
  };
  // a hind wing: smoky see-through membrane, darker at the root and along the front, veins fanning to the edge
  const membrane = wingTexture(512, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const m = g.createLinearGradient(0, 0, w, 0);
    m.addColorStop(0, 'rgba(70,50,34,.7)'); m.addColorStop(0.35, 'rgba(96,82,60,.42)'); m.addColorStop(1, 'rgba(120,110,90,.3)');
    g.fillStyle = m; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(24,16,10,.9)'; g.lineCap = 'round';
    const veins = [0.04, 0.16, 0.32, 0.5, 0.68, 0.86].map((v) => (x) => 0.03 + (v - 0.03) * Math.pow(Math.min(1, x / 0.9), 0.6));
    veins.forEach((f, i) => { g.lineWidth = i === 0 ? 6 : i < 2 ? 3 : 2; g.beginPath(); g.moveTo(0, f(0) * h); for (let k = 1; k <= 24; k++) g.lineTo(k / 24 * w, f(k / 24) * h); g.stroke(); });
    g.lineWidth = 1.4;
    for (let i = 1; i < veins.length - 1; i++) for (const x of [0.3 + i * 0.05, 0.55 + i * 0.04, 0.78]) { g.beginPath(); g.moveTo(x * w, veins[i](x) * h); g.lineTo((x + 0.04) * w, veins[i + 1](x + 0.04) * h); g.stroke(); }
    g.fillStyle = 'rgba(30,20,12,.85)'; g.beginPath(); g.ellipse(w * 0.62, h * 0.08, w * 0.05, h * 0.045, 0, 0, 7); g.fill();
  });
  return {
    body, eyes: eyesGeo, covers: [cover(-1), cover(1)], membrane, wing: wingGeometry(1.55, 0.72, 0.5, 24), hinge: V(0, EC.y + EE.y * 0.9, EC.z + EE.z * 0.92),
    lamp: merge([ellipsoid(0.26, 0.17, 0.17, V(0, -0.1, -1.08), '#ffffff'), ellipsoid(0.21, 0.14, 0.15, V(0, -0.1, -1.29), '#ffffff')]),
  };
}

// how lit a firefly's lantern is at `beat` of the song: a flash every `every` beats, up in a quarter beat,
// then fading over about a beat and a half (dark the rest of the time)
export function fireflyFlash(beat, every) {
  const u = ((beat % every) + every) % every;
  return u < 0.25 ? THREE.MathUtils.smoothstep(u, 0, 0.25) : Math.exp(-(u - 0.25) * 2.2);
}

// the J a flashing firefly flies (0 level, 1 the bottom of the dip): it sinks over the `dip` beats before the
// flash starts, hits bottom as the lamp starts to light, and climbs back over the `rise` beats the lamp is lit
export function fireflySwoop(beat, every, dip, rise) {
  const u = ((beat % every) + every) % every, S = THREE.MathUtils.smoothstep;
  return u >= every - dip ? Math.sin((u - (every - dip)) / dip * Math.PI / 2) : 1 - S(u, 0, rise);
}

export function buildFirefly() {
  const G = (GEO.firefly ||= fireflyParts()), M = mats();
  if (!M.ffLamp) {   // one shared glow, tinted per bug (batch.js perInstance); unlit, so bloom lifts it
    M.ffLamp = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    M.ffLamp.userData.perInstance = true;
    M.ffWing = new THREE.MeshStandardMaterial({ map: G.membrane, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.2, depthWrite: false });
  }
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  body.add(new THREE.Mesh(G.body, M.chitin));
  const eyeMesh = new THREE.Mesh(G.eyes, M.compoundEye);
  body.add(eyeMesh);
  const lamp = new THREE.Mesh(G.lamp, M.ffLamp);
  lamp.userData.color = new THREE.Color();
  lamp.name = 'firefly-lamp';
  body.add(lamp);
  // the wing covers, each on a hinge at its front inner corner
  const covers = [-1, 1].map((s, i) => {
    const pivot = new THREE.Group(), m = new THREE.Mesh(G.covers[i], M.striae);
    pivot.position.set(s * 0.03, G.hinge.y, G.hinge.z);
    m.position.set(-s * 0.03, -G.hinge.y, -G.hinge.z);
    pivot.add(m);
    body.add(pivot);
    pivot.name = 'firefly-cover';
    return { pivot, s };
  });
  // the hind wings, from under the covers' hinges, out to the sides
  const wings = [-1, 1].map((s) => {
    const pivot = new THREE.Group(), flap = new THREE.Group(), w = new THREE.Mesh(G.wing, M.ffWing);
    pivot.position.set(s * 0.1, 0.2, 0.3);
    w.scale.x = s;
    flap.add(w); pivot.add(flap); body.add(pivot);
    pivot.name = 'firefly-wing';
    return { pivot, flap, s };
  });
  const face = eyeGroup(body, [eyeMesh]);   // its compound eyes
  const dim = new THREE.Color(LOOK.color('firefly-dim', '#4e4018')), hot = new THREE.Color();
  const every = LOOK.num('firefly-blink-beats', 4), beat = 60 / 128;
  const dipBeats = LOOK.num('firefly-swoop-dip-beats', 1), riseBeats = LOOK.num('firefly-swoop-rise-beats', 1.5), dipDepth = LOOK.num('firefly-swoop-depth', 0.09);
  let t = 0, wind = 0, held = 0;
  // flying: the covers held up and out, trembling with the beat of the hind wings (about 15 a second), the
  // body hanging tail down and bobbing gently, leaning into where it's going.
  // its lob (attack-motion "throw", src/attack-motion.js): its tail lifts (nose down) with a quiver, dips a
  // little more in the last 0.1 s as it winds back, then the tail flicks up and over, stretched along the throw;
  // it tumbles nose up and corrects. The lamp is the word's own: lit and swelling as it aims, squeezed as it throws
  const anim = (dt, e) => {
    t += dt;
    wind += (((e?.state === 'windup') ? 1 : 0) - wind) * (1 - Math.exp(-14 * dt));
    const kick = Math.max(0, e?.firedT || 0) / 0.3;     // the lob word: 0.3 s after the throw
    // the lamp: a slow flash on the song's beat (once every `every` beats), held lit while it lifts its tail and throws
    const k = Math.max(fireflyFlash(e?.beatAt ?? t / beat, every), wind, kick);
    hot.copy(hostile('firefly')).multiplyScalar(LOOK.num('firefly-glow', 2.4));
    lamp.userData.color.copy(dim).lerp(hot, k * k);
    const A = e?.atk, ph = A ? A.phase : 'idle', still = A?.still ? 1 : 0;
    let lift = wind, jolt = kick * kick, tumble = kick * 0.54, len = 1, shake = 0, bell = 0, rk = 1;   // (without an attack clock: the word's own blends)
    if (A) {
      lift = jolt = tumble = 0;
      if (ph === 'build') {
        lift = coil(A.k, A.style.hold, A.style.over) * A.vary + 0.17 * THREE.MathUtils.smoothstep(A.k, 0.78, 0.92);   // (10 degrees more, winding back)
        shake = A.still ? 0 : quiver(A.k, A.t, e.phase) * A.quiet;
      } else if (ph === 'swing') {
        const s = snap(Math.min(1, A.pt / A.style.strike), A.tier.over);
        lift = (A.vary + 0.17) * Math.max(0, 1 - s); jolt = s; tumble = s;
        len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * Math.min(1, s);
      } else if (ph === 'recoil') {
        const u = Math.min(1, A.k / A.tier.end); rk = knobs().recoilKick;
        jolt = tumble = (1 + A.tier.over) * settle(u, A.style.bounces, A.style.damp);
        bell = recoilBell(u);
        len = 1 - A.tier.squash * bell;
      }
      if (ph === 'idle') lift = held *= Math.exp(-14 * dt);   // broken off (frozen, stunned): the tail comes down, not pops
      else held = lift;
    }
    const beatW = Math.sin(t * (95 + 45 * bell) + (e?.phase || 0));
    for (const C of covers) C.pivot.rotation.set(0.6 + beatW * 0.03 * (1 - still) + bell * 0.25 * rk, -C.s * 0.25, C.s * (0.6 + bell * 0.38 * rk), 'YXZ');
    for (const W of wings) {
      W.pivot.rotation.set(0.1, -W.s * 1.05, 0);
      W.flap.rotation.z = W.s * (0.15 + Math.sin(t * (95 + 45 * bell) + (W.s > 0 ? 0 : 0.4) + (e?.phase || 0)) * (0.9 + 0.15 * bell));
    }
    const calm = 1 - Math.max(wind, still);                  // it stops bobbing as it aims
    const speed = e?.vel ? Math.hypot(e.vel.x, e.vel.z) : 0;
    const swoop = document.body.classList.contains('calm') ? 0 : fireflySwoop(e?.beatAt ?? t / beat, every, dipBeats, riseBeats) * dipDepth;   // the J: down, then up as the lamp lights (Reduce effects: none)
    body.position.set(shake * 0.03, (Math.sin(t * 3 + (e?.phase || 0)) * 0.1 + beatW * 0.012 - swoop) * calm + bell * 0.24 * rk, jolt * 0.48 * rk);   // mortar pop blasts it forward & up off its tail
    body.rotation.x = -0.35 * calm + Math.min(0.25, speed * 1.2) * calm + lift * 0.55 - tumble * 0.92 * rk;   // exaggerated cork-pop nose-up tumble
    body.rotation.z = shake * 0.06 + Math.sin(t * 1.7 + (e?.phase || 0)) * 0.06 * calm + (A ? A.side : 1) * bell * 0.28 * rk;
    stretch(body, len);
    lamp.scale.setScalar(1 - 0.48 * (e?.entryK || 0) + wind * 0.25 - kick * 0.15 - bell * 0.30);  // the lamp swells as it aims, pinches down hard on mortar pop
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = 0; wind = 0; held = 0; stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); restEyes(face); };   // (a pooled model killed mid-throw)
  return {
    body: outer, face: new THREE.Group(), anim,
    deathRig: { detach: [...covers.map((c) => c.pivot), ...wings.map((w) => ({ mesh: w.pivot, mode: 'flutter' }))], props: [{ mesh: lamp, mode: 'flicker' }], eyes: face },
  };
}

// ------------------------------------------------------------------ wasp nest
// A layered paper nest, centred on its hanging bounds in nest radius units.
export const NEST = { height: 12, width: 5.3 };
// An enclosed paper envelope. The last rings turn out toward the room, then curl
// back into the throat. The mouth centre also locates the brood spawn.
const MOUTH = { down: 10.73, out: 3.75, tilt: 0.91 };
function nestParts() {
  const R = seeded(97);
  // Overlapping patches of pulp, built from short, curved runs of different woods.
  const paper = wingTexture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#b59d80'; g.fillRect(0, 0, w, h);
    const woods = ['#ddd1b9', '#b8b2a2', '#988875', '#d5b283', '#e5dbc6', '#aea493', '#827567', '#bc9772'];
    for (let row = -1; row < 19; row++) for (let j = 0; j < 6; j++) {
      const x = (j + R() * 0.84) * w / 6, y = row * 61 + R() * 38;
      const width = 95 + R() * 122, dip = 20 + R() * 85, slope = (R() - 0.5) * 0.62;
      const layers = Array.from({ length: 14 }, () => woods[Math.floor(R() * woods.length)]);
      for (const dx of [0, x < w / 2 ? w : -w]) {
        g.save(); g.translate(x + dx, y); g.rotate(slope);
        for (let k = 0; k < layers.length; k++) {
          const a = width * (1 - k * 0.046), b = -k * 6;
          g.beginPath(); g.moveTo(-a, b); g.bezierCurveTo(-a * 0.45, dip + b, a * 0.35, dip * 0.68 + b, a, b);
          g.bezierCurveTo(a * 0.45, b - 72, -a * 0.76, b - 49, -a, b); g.closePath();
          g.fillStyle = layers[k]; g.fill();
          g.strokeStyle = k ? 'rgba(65,43,24,.19)' : 'rgba(58,37,17,.48)'; g.lineWidth = k ? 1 : 3; g.stroke();
        }
        g.restore();
      }
    }
    for (let i = 0; i < 27000; i++) {
      const x = R() * w, y = R() * h;
      g.fillStyle = R() < 0.5 ? 'rgba(255,249,222,.37)' : 'rgba(52,39,24,.24)';
      g.fillRect(x, y, 1 + R() * 9, 0.6 + R() * 1.6);
    }
  });
  // radius, depth, offset out from the wall, tilt. Use the same curve for
  // every azimuth, but shift the edge of each overlapping sheet independently.
  const path = [[0.01,0,0,0],[3.5,0,0,0],[4.78,1.25,0,0],[5.18,3.45,0,0],
    [5.05,5.65,0.08,0.025],[4.44,7.62,0.28,0.14],[3.48,9.24,0.88,0.38],
    [2.52,10.15,2.13,0.68],[1.92,10.57,3.17,0.87]];
  const curve = new THREE.CatmullRomCurve3(path.map(([r,d,z]) => V(r,d,z)));
  const rings = [], seg = 80;
  for (let i = 0; i <= 96; i++) {
    const u = i / 96, p = curve.getPoint(u), f = u * 8, j = Math.min(7, Math.floor(f));
    rings.push([p.x, Math.max(0, p.y), p.z, THREE.MathUtils.lerp(path[j][3], path[j+1][3], f-j), 1]);
  }
  for (const [r, depth, shade] of [[1.82,-0.32,0.66],[1.79,-0.18,1.05],[1.72,0,1.18],[1.58,0.08,1.15],
    [1.46,0,0.65],[1.41,-0.17,0.25],[1.36,-0.48,0.07],[1.32,-1.35,0.014],[1.27,-2.4,0.005],[0.001,-2.45,0.003]]) {
    rings.push([r, MOUTH.down + depth * Math.cos(MOUTH.tilt), MOUTH.out + depth * Math.sin(MOUTH.tilt), MOUTH.tilt, shade]);
  }
  const geo = new THREE.LatheGeometry(rings.map(([r,d]) => new THREE.Vector2(r,-d)), seg);
  const { position: pos, uv } = geo.attributes, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const j = i % rings.length, [r,d,z,tilt,shade] = rings[j];
    const u = uv.getX(i), a = u * Math.PI * 2, edge = Math.sin(a*5 + d*0.77) + 0.42*Math.sin(a*11 - d);
    const mask = THREE.MathUtils.smoothstep(j, 8, 21) * (1 - THREE.MathUtils.smoothstep(j, 82, 98));
    const wave = 0.31*Math.sin(a*3 + d*0.62) + 0.19*edge + 0.08*Math.cos(a*8 - d*0.7);
    const lip = Math.pow((j % 9) / 8, 2), fold = (0.07 + 0.16*(0.5 + 0.5*Math.cos(4*a + d))) * lip;
    const rad = r * (1 + 0.024*edge + 0.025*Math.sin(a*2 + d*0.52)) + mask * fold;
    const front = rad * Math.cos(a);
    pos.setXYZ(i, rad*Math.sin(a), -d + mask*wave + front*Math.sin(tilt), z + front*Math.cos(tilt));
    const value = shade * (1 + mask * (0.16*lip - (j%9 === 0 ? 0.36 : 0) + 0.06*edge));
    col.set([value, value, value], i*3);
    uv.setXY(i, u, 1 - j / rings.length);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const flake = new THREE.PlaneGeometry(0.18, 0.09);
  flake.attributes.position.setX(0, -0.02);
  flake.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(1.4), 3));
  return { paper, geo, flake };
}

export function buildNest() {
  const G = (GEO.nest ||= nestParts()), M = mats();
  if (!M.nest) {
    G.paper.wrapS = G.paper.wrapT = THREE.RepeatWrapping;
    M.nest = new THREE.MeshStandardMaterial({ map: G.paper, vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
    standOut(M.nest, { base: 0.65, ground: 0.25, rim: 0.09 });
  }
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  const mesh = new THREE.Mesh(G.geo, M.nest);
  mesh.position.y = NEST.height / 2;                                     // its middle at the origin
  body.add(mesh);
  const flakes = Array.from({ length: isLowGfx() ? 0 : 3 }, () => {
    const m = new THREE.Mesh(G.flake, M.nest);
    m.visible = false;
    outer.add(m);
    return m;
  });
  const UPV = V(0, 1, 0), door = V(0, NEST.height / 2 - MOUTH.down, MOUTH.out);
  let t = 0, shake = 0;
  // 0.3 s before each wasp crawls out (the brood word's timer, only if one will) it squeezes across and bulges down
  // at its entrance, hung from its top, then relaxes as the wasp comes out
  const anim = (dt, e, calm) => {
    t += dt;
    if (e.hatchedT > 0) { shake = 1; e.hatchedT = 0; }                   // a wasp just crawled out: it trembles
    shake *= Math.exp(-6 * dt);
    const N = knobs().nest, q = e.broodT > 0 && e.broodT < N.lead && !e.broodFull ? 1 - e.broodT / N.lead : 0, w = 1 - N.squeeze * q;
    // Unfold from the attachment, rather than popping into the room full size.
    const grow = e.spot && !calm ? THREE.MathUtils.smoothstep(t, 0, 0.64) : 1;
    body.scale.set(w * grow, (1 + N.bulge * q) * grow, w * grow);
    body.position.set(0, (1 - body.scale.y) * NEST.height / 2, (grow - 1) * NEST.width);
    body.rotation.z = calm ? 0 : Math.sin(t * 30) * 0.022 * shake;
    // Small paper fibres loosen at the lip and drift away between hatches.
    for (let i = 0; i < flakes.length; i++) {
      const m = flakes[i], u = (t * 0.53 + i / flakes.length + e.phase) % 1;
      const drift = u * 5 + i * 4;
      m.visible = !calm && grow === 1 && u < 0.73;
      if (!m.visible) continue;
      const k = Math.sin(u * Math.PI / 0.73);
      m.position.set(Math.sin(drift) * (1.22 + u), door.y - 0.42 - 6.4 * u, door.z + 0.8 + 2.1 * u + Math.cos(drift) * 0.42);
      m.rotation.set(drift * 1.7, drift, drift * 2.8);
      m.scale.setScalar(k);
    }
    // where wasps come out, in the world: the brood word reads it
    (e.emergeAt ||= new THREE.Vector3()).copy(door).multiply(body.scale).applyQuaternion(body.quaternion).add(body.position)
      .multiply(outer.scale).applyAxisAngle(UPV, e.root.rotation.y).add(e.pos);
  };
  anim.reset = () => { t = 0; shake = 0; body.scale.set(1, 1, 1); body.position.set(0, 0, 0); body.rotation.z = 0; for (const m of flakes) m.visible = false; };
  return { body: outer, face: new THREE.Group(), anim, deathRig: { crush: true } };
}
