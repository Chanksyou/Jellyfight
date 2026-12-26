// The jungle's own bugs (content/worlds/wild.kdl, in="jungle"): the tiger beetle, the leafcutter ant, the vampire moth and the
// peacock katydid. Each takes the place of one of act 1's (Cockroach, Ant, Mosquito, Spotted lanternfly): the same numbers, the
// same attack with the same Warning, another body. Built as critters.js builds its own: { body, face, anim(dt, e) } in radius
// units, facing +z, posed by src/attack-motion.js. src/jungle.js bugs() loads this file, which hands them to the enemies (NATIVES).
import * as THREE from 'three';
import { NATIVES } from './enemies.js';   // (before critters.js, which it loads)
import { LOOK } from './look.js';
import { coil, eyes, restEyes, heavy, knobs, lockBeat, quiver, recoilBell, recoilKick, settle, snap, stretch } from './attack-motion.js';
import { spring } from './swim.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, eyeGroup, mats, rodGeo, seeded, standOut, wingTexture } from './critters.js';
import { loft, segmentedAbdomen, taperedLimb, paintWithUV } from './critter-kit.js';
import { GaitRig } from './bug-gait.js';

const GEO = {}, MAT = {};
const { sin, cos, abs, min, max, PI } = Math, clamp = THREE.MathUtils.clamp, S = THREE.MathUtils.smoothstep;
// parts as one, round where they are round (a crease under about 50 degrees is smoothed away)
// (and their colours taken down as a painted picture's are, so a body and its painted wings match)
const merge = (parts) => { const g = toCreasedNormals(mergeGeometries(parts), 0.9), c = g.attributes.color.array; for (let i = 0; i < c.length; i++) c[i] **= 1.7; g.computeBoundingSphere(); return g; };
const ball = (x, y, z, rx, ry, rz, hex, seg = 12) => paintWithUV(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.8)).scale(rx, ry, rz).translate(x, y, z), hex, 0.1);

// paint a merged part again by where each vertex is: fn(p, colour) changes the colour in place
function recolor(geo, fn) {
  const p = geo.attributes.position, c = geo.attributes.color, at = V(0, 0, 0), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { col.fromBufferAttribute(c, i); fn(at.fromBufferAttribute(p, i), col); c.setXYZ(i, col.r, col.g, col.b); }
  return geo;
}

// A wing (or a leaf) as a sheet from its root at the origin back along -z, spreading to side s: `lo(u)` and `hi(u)` are its inner and
// outer edge at u along it, `lift(u, v)` how it curves. Its picture runs root to tip and inner to outer edge over `wide`.
// Each side is its own geometry: a mirrored mesh draws inside out in a batch (critters.js FLAT_MIRROR).
function sheet(s, { len, lo, hi, wide, lift = () => 0, nu = 26, nv = 6 }) {
  const pos = [], uv = [], index = [];
  const least = -(wide[0] || 0), span = wide[0] + wide[1];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, w = THREE.MathUtils.lerp(lo(u), hi(u), j / nv);
    pos.push(s * w, lift(u, w), -u * len); uv.push(u, (w - least) / span);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + nv + 1;
    if (s > 0) index.push(a, a + 1, b, a + 1, b + 1, b); else index.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry().setIndex(index);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
function wingMat(map, base) {
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.62, metalness: 0.02 });
  standOut(m, { base, rim: 0.55 });
  return m;
}

// six jointed legs on one gait: LEGS a row a pair, front to back: hip (x, y, z), standing foot (rx, rz), thigh and shin with their lengths
function sixLegs(body, LEGS, mat, gait) {
  const legs = [];
  for (const s of [-1, 1]) LEGS.forEach((P, i) => {
    const hip = new THREE.Group(), swing = new THREE.Group(), femur = new THREE.Group(), knee = new THREE.Group();
    hip.position.set(s * P.x, P.y, P.z);
    hip.add(swing); swing.add(femur); femur.add(new THREE.Mesh(P.femur, mat), knee);
    knee.position.x = P.L1; knee.add(new THREE.Mesh(P.tibia, mat));
    body.add(hip);
    legs.push({ hip, swing, femur, knee, L1: P.L1, L2: P.L2, restX: s * P.rx, restZ: P.rz, group: (i + (s > 0 ? 1 : 0)) % 2, pair: i, s });
  });
  return { legs, gait: new GaitRig(legs, gait) };
}
// a pair of feelers, each built at its base so it can whip on a spring
function feelers(body, make, mat, x, y, z) {
  return [-1, 1].map((s) => {
    const p = new THREE.Group();
    p.position.set(s * x, y, z); p.add(new THREE.Mesh(make(s), mat)); body.add(p);
    return { p, s, x: { x: 0, v: 0 }, y: { x: 0, v: 0 } };
  });
}
const calmFeelers = (list) => { for (const a of list) { a.x.x = a.x.v = a.y.x = a.y.v = 0; a.p.rotation.set(0, 0, 0); } };

// ------------------------------------------------------------------ tiger beetle
// A splendid tiger beetle: copper wing cases edged in emerald and violet (its back is what the camera sees, and green would be lost
// on the jungle's floor), cream marks, an emerald waisted collar and a broad head that is
// mostly eyes, and long crossed ivory sickles for jaws, up on stilts of legs. It runs so fast that it goes blind and has to stop
// to find you again (the chase word's bursts): stopped, it stands tall and its head hunts from side to side.
function tigerParts() {
  const green = '#0f7a4a', teal = '#0b5a5c', copper = '#a8501e', violet = '#4a2a8c', dark = '#0a1c1a', ivory = '#e8dcb0', leg = '#3c5a34', shin = '#8a5a2a';
  const case_ = (s) => recolor(loft([
    { z: -1.34, x: s * 0.07, y: 0.50, rx: 0.07, ry: 0.05, top: 1.0, bot: 0.6, color: green, ao: 0.86 },
    { z: -1.18, x: s * 0.16, y: 0.55, rx: 0.17, ry: 0.13, top: 1.05, bot: 0.6, color: green, ao: 0.95 },
    { z: -0.92, x: s * 0.21, y: 0.59, rx: 0.235, ry: 0.19, top: 1.05, bot: 0.6, color: green },
    { z: -0.62, x: s * 0.225, y: 0.61, rx: 0.255, ry: 0.21, top: 1.05, bot: 0.6, color: green },
    { z: -0.32, x: s * 0.215, y: 0.61, rx: 0.24, ry: 0.205, top: 1.05, bot: 0.6, color: green },
    { z: -0.08, x: s * 0.19, y: 0.60, rx: 0.205, ry: 0.17, top: 1.05, bot: 0.6, color: green, ao: 0.96 },
    { z: 0.05, x: s * 0.14, y: 0.57, rx: 0.13, ry: 0.10, top: 1.0, bot: 0.6, color: teal, ao: 0.8 },
  ], 12), (p, c) => {
    const out = S(abs(p.x), 0.2, 0.44), back = S(-p.z, 0.5, 1.3), k = c.g / 0.48;   // (k keeps the loft's own shading)
    c.set('#c25a1c').lerp(TMP.set('#7a2414'), 0.55 * back).lerp(TMP.set('#14a060'), S(out, 0.5, 0.78)).lerp(TMP.set(violet), S(out, 0.84, 1)).multiplyScalar(clamp(k, 0.5, 1.1));
  });
  const mark = (x, y, z, rx, rz) => [-1, 1].map((s) => ball(s * x, y, z, rx, 0.022, rz, ivory, 7));
  const cases = merge([case_(-1), case_(1),
    ...mark(0.33, 0.755, -0.2, 0.05, 0.07), ...mark(0.24, 0.81, -0.62, 0.115, 0.045), ...mark(0.35, 0.745, -0.7, 0.045, 0.09), ...mark(0.2, 0.735, -1.06, 0.07, 0.055)]);
  const belly = segmentedAbdomen({ z0: -1.3, z1: 0.1, y0: 0.47, y1: 0.48, rx: 0.34, ry: 0.17, rings: 6, groove: 0.09, color: dark, bandColor: '#123a34', top: 0.6, bot: 0.95, radial: 10 });
  const collar = recolor(loft([
    { z: 0.03, y: 0.58, rx: 0.17, ry: 0.15, color: green, ao: 0.75 },
    { z: 0.09, y: 0.60, rx: 0.25, ry: 0.20, color: green, ao: 1 },
    { z: 0.14, y: 0.60, rx: 0.22, ry: 0.18, color: green, ao: 0.72 },   // the groove at each end of a tiger beetle's collar
    { z: 0.24, y: 0.62, rx: 0.27, ry: 0.225, color: green, ao: 1 },
    { z: 0.36, y: 0.62, rx: 0.26, ry: 0.22, color: green, ao: 1 },
    { z: 0.42, y: 0.61, rx: 0.21, ry: 0.18, color: green, ao: 0.72 },
    { z: 0.47, y: 0.61, rx: 0.22, ry: 0.185, color: green, ao: 0.95 },
    { z: 0.52, y: 0.60, rx: 0.13, ry: 0.12, color: green, ao: 0.7 },
  ], 12), (p, c) => c.lerp(TMP.set(copper).multiplyScalar(c.g * 2), 0.75 * S(abs(p.x), 0.1, 0.25)));
  const body = merge([belly, collar]);
  // the head on its own, so it can hunt about: broad, ridged between the eyes, an ivory lip
  const head = merge([
    loft([
      { z: -0.04, y: 0, rx: 0.14, ry: 0.12, color: teal, ao: 0.8 },
      { z: 0.08, y: 0.03, rx: 0.25, ry: 0.17, color: green, ao: 0.95 },
      { z: 0.22, y: 0.04, rx: 0.29, ry: 0.18, top: 0.85, color: '#168a52' },
      { z: 0.34, y: 0.01, rx: 0.23, ry: 0.15, top: 0.85, color: copper, ao: 0.98 },
      { z: 0.43, y: -0.03, rx: 0.16, ry: 0.10, color: copper, ao: 0.9 },
    ], 12),
    loft([
      { z: 0.38, y: 0.0, rx: 0.14, ry: 0.045, color: ivory, ao: 0.9 },
      { z: 0.47, y: -0.02, rx: 0.15, ry: 0.04, color: ivory },
      { z: 0.54, y: -0.05, rx: 0.09, ry: 0.025, color: ivory, ao: 0.95 },
    ], 12),
    ...[-1, 1].flatMap((s) => [-0.02, 0.03].map((x) => paintWithUV(rodGeo(V(s * (0.09 + x), 0.17, 0.08), V(s * (0.07 + x), 0.15, 0.32), 0.014, 0.008, 5), teal))),
    ...[-1, 1].map((s) => taperedLimb([V(s * 0.09, -0.08, 0.36), V(s * 0.17, -0.18, 0.5), V(s * 0.12, -0.27, 0.6)], [0.026, 0.02, 0.012], ivory, 6)),   // palps
  ]);
  const eye = merge([-1, 1].map((s) => ball(s * 0.27, 0.075, 0.15, 0.125, 0.145, 0.155, '#2a1608', 11)));
  // one sickle, hinged at the origin and reaching forward: ivory, black at the tip and the teeth, curving in over the other's
  const jaw = (s) => merge([
    recolor(taperedLimb([V(0, 0, 0), V(s * 0.12, -0.01, 0.14), V(s * 0.13, -0.02, 0.32), V(s * 0.03, -0.03, 0.47), V(-s * 0.13, -0.03, 0.55)], [0.062, 0.058, 0.044, 0.03, 0.006], ivory, 8),
      (p, c) => c.lerp(TMP.set('#1c0c06'), S(p.z, 0.36, 0.5))),
    ...[[0.09, 0.16, 0.10], [0.1, 0.25, 0.09], [0.07, 0.34, 0.08]].map(([x, z, l]) => paintWithUV(new THREE.ConeGeometry(0.022, l, 5).rotateZ(s * PI / 2).translate(s * (x - l * 0.4), -0.02, z), '#2a140a')),
  ]);
  const femur = taperedLimb([V(0, 0, 0), V(0.2, 0.012, 0), V(0.6, 0, 0)], [0.055, 0.058, 0.03], leg, 7);
  const bristle = (x, l) => paintWithUV(rodGeo(V(x, 0, 0), V(x + 0.05, -l, 0.015), 0.009, 0.0015, 4), ivory);
  const tibia = merge([
    recolor(taperedLimb([V(0, 0, 0), V(0.5, 0, 0), V(0.56, 0, 0), V(0.92, -0.02, 0)], [0.03, 0.02, 0.022, 0.009], shin, 6), (p, c) => c.lerp(TMP.set('#1a2a20'), S(p.x, 0.45, 0.6))),
    bristle(0.12, 0.07), bristle(0.24, 0.08), bristle(0.36, 0.07), bristle(0.46, 0.09),
  ]);
  const feeler = (s) => recolor(taperedLimb([V(0, 0, 0), V(s * 0.16, 0.13, 0.12), V(s * 0.46, 0.2, 0.24), V(s * 0.82, 0.12, 0.16), V(s * 1.08, -0.02, -0.06)], [0.022, 0.018, 0.013, 0.01, 0.005], copper, 5),
    (p, c) => c.lerp(TMP.set('#241408'), S(abs(p.x), 0.25, 0.5)));
  return { cases, body, head, eye, jawL: jaw(-1), jawR: jaw(1), femur: merge([femur]), tibia, feelL: merge([feeler(-1)]), feelR: merge([feeler(1)]) };
}
const TMP = new THREE.Color();

export function buildTigerBeetle() {
  const G = (GEO.tiger ||= tigerParts()), M = mats();
  const outer = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  outer.add(body);
  const cases = new THREE.Mesh(G.cases, M.striae);
  body.add(new THREE.Mesh(G.body, M.chitin), cases, head);
  head.position.set(0, 0.62, 0.55);
  const eye = new THREE.Mesh(G.eye, M.compoundEye);
  head.add(new THREE.Mesh(G.head, M.chitin));
  const face = eyeGroup(head, [eye]);
  const jaws = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.12, s * 0.018 - 0.05, 0.38); p.add(new THREE.Mesh(s < 0 ? G.jawL : G.jawR, M.shell)); head.add(p); return p; });   // (one a touch higher, so they cross)
  const leg = { femur: G.femur, tibia: G.tibia, L1: 0.6, L2: 0.92 };
  const { legs, gait } = sixLegs(body, [
    { ...leg, x: 0.18, y: 0.46, z: 0.26, rx: 0.86, rz: 0.94 },
    { ...leg, x: 0.22, y: 0.44, z: -0.08, rx: 1.08, rz: 0.02 },
    { ...leg, x: 0.2, y: 0.44, z: -0.36, rx: 0.98, rz: -1.06 },
  ], M.chitin, { stride: 0.62, stepH: 0.26, stepDur: 0.09 });
  const ants = feelers(head, (s) => (s < 0 ? G.feelL : G.feelR), M.chitin, 0.15, 0.08, 0.32);
  const look = { x: 0, v: 0 }, tall = { x: 0, v: 0 };
  let t = 0, k = 0;
  // its nip (attack-motion "nip"): close to you its jaws gape and its head sinks; the touch landing drives it forward as they
  // clash shut, then it hops back shaking its head, jaws working (no wind-up: it has none to add)
  const anim = (dt, e) => {
    const speed = Math.hypot(e.vel.x, e.vel.z);
    k += (min(1, speed * 6) - k) * (1 - Math.exp(-10 * dt));
    t += dt * (3 + 17 * k);
    const A = e.atk, ph = A ? A.phase : 'idle';
    let dip = 0, jab = 0, len = 1, gape = 0.16 + 0.07 * sin(t * 0.8), shake = 0;
    if (ph === 'build') { const c = coil(A.k, A.style.hold, A.style.over) * A.vary; dip = 0.2 * c; gape = 0.16 + 0.55 * c; }
    else if (ph === 'swing') {
      const s = snap(min(1, A.pt / A.style.strike), A.tier.over);
      dip = 0.2 * A.vary * (1 - s) + 0.05 * s; jab = 0.2 * A.vary * s; gape = 0.71 * (1 - s) - 0.1 * s; len = 1 + (A.tier.stretch - 1) * min(1, s);
    } else if (ph === 'recoil') {
      const b = settle(A.k, A.style.bounces, A.style.damp) * min(1, A.pt / 0.04);
      jab = -0.16 * b; dip = -0.1 * b; shake = 0.35 * b * A.side; gape = 0.1 + 0.2 * abs(b);
    }
    const rest = e.resting ? 1 : 0;   // stopped in a burst, blind: it stands up on its legs and looks for you
    spring(tall, rest, 0.06, 1.8, dt);
    spring(look, rest * sin(t * 2.1 + e.phase) * 0.55 - gait.turnRate * 0.05 + shake, 0.05, 1.9, dt);
    const bodyY = abs(sin(t)) * 0.02 * k + tall.x * 0.07;
    body.position.set(0, bodyY, jab);
    body.rotation.set(dip * 0.6 - tall.x * 0.09 - 0.13 * (e?.entryK || 0), 0, sin(t) * 0.025 * k);
    stretch(body, len);
    head.rotation.set(dip * 0.8 + 0.1 * k + tall.x * 0.05, look.x, 0);
    jaws[0].rotation.y = -gape; jaws[1].rotation.y = gape;
    gait.update(dt, e, { bodyY, skidZ: -jab * 0.6, trigPhase: t, trigAmp: k });
    for (const a of ants) {
      spring(a.y, sin(t * (0.6 + 2 * rest) + a.s * 1.7) * (0.12 + 0.2 * rest) - a.s * 0.45 * k * -1, 0.05, 2, dt);   // (streaming back as it runs)
      spring(a.x, sin(t * (0.9 + 2 * rest) + a.s * 2.1) * (0.1 + 0.15 * rest) - dip * 0.7 + jab * 0.8, 0.05, 2.2, dt);
      a.p.rotation.set(a.x.x, a.y.x + (e?.entryK || 0) * sin(t * 4 + a.s * 2) * 0.4, 0);
    }
    if (A) eyes(face, A);
  };
  anim.reset = () => {
    t = k = 0; gait.reset(); calmFeelers(ants); look.x = look.v = tall.x = tall.v = 0;
    stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); head.rotation.set(0, 0, 0);
    restEyes(face);
  };
  return { body: outer, face: new THREE.Group(), anim, deathParts: legs.map((L) => L.hip), deathRig: { limbs: legs.map((L) => L.hip), detach: [cases, ...jaws, ...ants.map((a) => a.p)], eyes: face } };
}

// ------------------------------------------------------------------ leafcutter ant
// A leafcutter soldier: rust red, spined along the back, a huge two-lobed head, a small bumpy gaster and long thin legs, carrying a
// round of leaf it has sawn out, held up over its head like a sail. It throws it flat and spinning, a saw blade (the spit word), then
// a fresh one unrolls in its jaws. Each ant's leaves are one of the --leaf-colors (content/look.css: the blade, its veins).
const LEAF = 0.62;   // its radius (in the ant's)
const leafColors = () => LOOK.list('leaf-colors', ['#3f9a2a', '#d8e86a']);
// the round of leaf, flat (y up) round the origin: toothed where it was sawn, cupped a little, its veins standing out, thick enough to see edge on
function leafGeometry(i) {
  const L = leafColors(), blade = new THREE.Color(L[i * 2] || L[0]), vein = new THREE.Color(L[i * 2 + 1] || L[1]), rim = new THREE.Color(LOOK.color('leaf-edge', '#fff0a0'));
  const N = 30, R = [0, 0.32, 0.64, 0.87, 1], E = R.length - 1, pos = [], col = [], uv = [], index = [], c = new THREE.Color();
  for (const up of [1, -1]) R.forEach((r, j) => {
    for (let a = 0; a <= N; a++) {
      const w = (a % N) / N * PI * 2, tooth = j === E ? (a % 3 === 0 ? 1.1 : a % 3 === 1 ? 1.0 : 0.91) : 1, q = r * LEAF * tooth;   // (every tooth leans the way it turns: a saw)
      const x = sin(w) * q, z = cos(w) * q;
      // the midrib runs along z, side veins slant off it
      const rib = 1 - S(abs(x), 0.015, 0.05), side = (1 - S(abs(((z - abs(x) * 0.7) / 0.17 + 40.5) % 1 - 0.5), 0.05, 0.2)) * S(abs(x), 0.02, 0.06) * 0.6;
      pos.push(x, 0.1 * r * r - 0.045 * rib * up * -1 * 0.4 + up * 0.02 * (1 - 0.6 * r), z); uv.push(x, z);
      c.copy(blade).multiplyScalar(up > 0 ? 1 : 0.75).lerp(vein, max(rib, side)).lerp(rim, j === E ? 0.85 : 0);
      col.push(c.r, c.g, c.b);
    }
  });
  const W = N + 1, at = (f, j, a) => (f * R.length + j) * W + a;
  for (let f = 0; f < 2; f++) for (let j = 0; j < E; j++) for (let a = 0; a < N; a++) {
    const p = at(f, j, a), q = at(f, j, a + 1), r = at(f, j + 1, a), s = at(f, j + 1, a + 1);
    if (f) index.push(p, s, r, p, q, s); else index.push(p, r, s, p, s, q);
  }
  for (let a = 0; a < N; a++) index.push(at(0, E, a), at(1, E, a), at(1, E, a + 1), at(0, E, a), at(1, E, a + 1), at(0, E, a + 1));
  const g = new THREE.BufferGeometry().setIndex(index);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return merge([g.toNonIndexed()]);
}
const leafGeo = (i) => (GEO['leaf' + i] ||= leafGeometry(i));

function cutterParts() {
  const rust = '#8a3412', pale = '#b05a22', dark = '#4a1808', leg = '#7a3012', jaw = '#240a04';
  const thorax = loft([
    { z: -0.48, y: 0.62, rx: 0.045, ry: 0.045, color: dark, ao: 0.75 },
    { z: -0.41, y: 0.67, rx: 0.10, ry: 0.10, top: 1.2, color: rust, ao: 0.9 },
    { z: -0.34, y: 0.62, rx: 0.055, ry: 0.05, color: dark, ao: 0.7 },
    { z: -0.24, y: 0.66, rx: 0.125, ry: 0.13, top: 1.1, color: rust, ao: 0.95 },
    { z: -0.08, y: 0.66, rx: 0.105, ry: 0.11, color: dark, ao: 0.82 },
    { z: 0.10, y: 0.73, rx: 0.18, ry: 0.17, top: 1.1, color: pale },
    { z: 0.24, y: 0.72, rx: 0.13, ry: 0.13, color: rust, ao: 0.92 },
    { z: 0.33, y: 0.72, rx: 0.075, ry: 0.075, color: dark, ao: 0.75 },
  ], 14);
  const spine = (x, y, z, dx, dy, dz) => [-1, 1].map((s) => taperedLimb([V(s * x, y, z), V(s * (x + dx * 0.5), y + dy * 0.6, z + dz * 0.4), V(s * (x + dx), y + dy, z + dz)], [0.034, 0.022, 0.004], dark, 6));
  // the head: two great lobes either side of a cleft, narrowing to the jaws, a spine at the back of each lobe
  const lobes = [-1, 1].map((s) => loft([
    { z: 0.28, x: s * 0.12, y: 0.86, rx: 0.08, ry: 0.10, color: rust, ao: 0.85 },
    { z: 0.38, x: s * 0.17, y: 0.88, rx: 0.19, ry: 0.21, color: rust, ao: 0.98 },
    { z: 0.54, x: s * 0.16, y: 0.85, rx: 0.22, ry: 0.23, color: pale },
    { z: 0.70, x: s * 0.12, y: 0.78, rx: 0.19, ry: 0.19, color: rust, ao: 0.98 },
    { z: 0.84, x: s * 0.07, y: 0.71, rx: 0.12, ry: 0.12, color: dark, ao: 0.9 },
  ], 14));
  const jaws = [-1, 1].map((s) => merge([
    taperedLimb([V(s * 0.12, 0.68, 0.80), V(s * 0.2, 0.67, 0.93), V(s * 0.14, 0.66, 1.05), V(s * 0.01, 0.66, 1.1)], [0.055, 0.05, 0.034, 0.012], jaw, 7),
    ...[0, 1, 2].map((q) => paintWithUV(new THREE.ConeGeometry(0.016, 0.05, 4).rotateZ(s * PI / 2).translate(s * (0.13 - q * 0.035), 0.66, 0.95 + q * 0.045), jaw)),
  ]));
  const front = merge([thorax, ...lobes, ...jaws, ...spine(0.12, 0.84, 0.14, 0.08, 0.17, 0.02), ...spine(0.07, 0.75, -0.04, 0.06, 0.13, -0.04), ...spine(0.08, 0.76, -0.26, 0.08, 0.15, -0.14), ...spine(0.2, 1.0, 0.36, 0.06, 0.1, -0.12)]);
  const eye = merge([-1, 1].map((s) => ball(s * 0.33, 0.86, 0.66, 0.05, 0.06, 0.06, '#0c0504')));
  const R = seeded(23);
  const gaster = merge([
    segmentedAbdomen({ z0: -0.72, z1: -0.02, y0: 0.0, y1: 0.0, rx: 0.28, ry: 0.26, rings: 4, groove: 0.07, color: rust, bandColor: pale, top: 1.08, bot: 0.9, radial: 11, arch: 0.03 }),
    ...Array.from({ length: 16 }, () => { const a = (R() - 0.5) * 2.4, z = -0.12 - R() * 0.46, f = sin(PI * clamp(-z / 0.74, 0.05, 0.95)) ** 0.62; return ball(sin(a) * 0.28 * f, 0.03 + cos(a) * 0.28 * f, z, 0.022, 0.022, 0.022, dark, 5); }),   // its bumps
  ]);
  const feeler = (s) => taperedLimb([V(0, 0, 0), V(s * 0.26, 0.3, 0.02), V(s * 0.36, 0.34, 0.3), V(s * 0.42, 0.22, 0.6)], [0.024, 0.018, 0.018, 0.012], leg, 6);
  const femur = taperedLimb([V(0, 0, 0), V(0.3, 0.015, 0), V(0.62, 0, 0)], [0.036, 0.042, 0.026], leg, 6);
  const tibia = taperedLimb([V(0, 0, 0), V(0.5, 0, 0), V(0.56, 0, 0), V(0.9, -0.03, 0)], [0.028, 0.022, 0.018, 0.008], dark, 6);
  return { front, eye, gaster, femur: merge([femur]), tibia: merge([tibia]), feelL: merge([feeler(-1)]), feelR: merge([feeler(1)]) };
}

export function buildLeafcutter() {
  const G = (GEO.cutter ||= cutterParts()), M = mats();
  const outer = new THREE.Group(), body = new THREE.Group(), gaster = new THREE.Group(), hold = new THREE.Group(), leaf = new THREE.Group();
  outer.add(body);
  const front = new THREE.Mesh(G.front, M.chitin), eye = new THREE.Mesh(G.eye, M.compoundEye);
  gaster.position.set(0, 0.64, -0.44); gaster.add(new THREE.Mesh(G.gaster, M.chitin));
  body.add(front, gaster, hold);
  const face = eyeGroup(body, [eye]);
  const i = Math.floor(Math.random() * Math.floor(leafColors().length / 2));   // this ant's leaf, for the ones it throws too
  const mesh = new THREE.Mesh(leafGeo(i), M.matte);
  leaf.name = 'ant-leaf'; leaf.position.set(0, 0, LEAF * 0.92); leaf.add(mesh);   // gripped by its edge
  hold.position.set(0, 0.7, 1.02); hold.add(leaf);
  outer.userData.throws = { key: 'leaf' + i, make: () => new THREE.Mesh(leafGeo(i), M.matte), flat: true, sink: 0.55 };   // what the spit word sends off (enemies.js spit)
  const leg = { femur: G.femur, tibia: G.tibia, L1: 0.62, L2: 0.9 };
  const { legs, gait } = sixLegs(body, [
    { ...leg, x: 0.12, y: 0.6, z: 0.18, rx: 0.9, rz: 0.96 },
    { ...leg, x: 0.1, y: 0.58, z: -0.02, rx: 1.04, rz: 0.04 },
    { ...leg, x: 0.1, y: 0.58, z: -0.2, rx: 0.96, rz: -0.96 },
  ], M.chitin, { stride: 0.56, stepH: 0.26, stepDur: 0.12 });
  const ants = feelers(body, (s) => (s < 0 ? G.feelL : G.feelR), M.chitin, 0.13, 0.94, 0.74);
  const yaw = { x: 0, v: 0 }, pitch = { x: 0, v: 0 }, sail = { x: 0, v: 0 };
  let t = 0, k = 0, fired = 0, since = 9;
  // its throw (attack-motion "throw", the Ant's own timing): walking, it holds the leaf up like a sail that sways with its steps.
  // It braces and coils, the leaf sweeping back flat over its head; its head snaps to the line as the aim locks; dead still; then it
  // whips head and leaf forward, lets go, and rocks back on its hind legs while a new round unrolls in its jaws
  const anim = (dt, e) => {
    const speed = Math.hypot(e.vel.x, e.vel.z);
    k += (min(1, speed * 7) - k) * (1 - Math.exp(-8 * dt));
    t += dt * (3 + 16 * k);
    const A = e.atk, ph = A ? A.phase : 'idle';
    let brace = 0, back = 0, thrust = 0, dip = 0, shake = 0, len = 1, bell = 0, kick = 1;
    if (ph === 'build') {
      back = coil(A.k, A.style.hold, A.style.over) * A.vary; brace = min(1, back * 1.6);
      dip = lockBeat(A) ? 1 : 0; shake = A.still ? 0 : quiver(A.k, A.t, e.phase) * A.quiet;
    } else if (ph === 'swing') {
      const s = snap(min(1, A.pt / A.style.strike), A.tier.over);
      brace = max(0, 1 - s); back = A.vary * brace; thrust = s;
      len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * min(1, s);
    } else if (ph === 'recoil') {
      const u = min(1, A.k / A.tier.end); kick = knobs().recoilKick;
      thrust = (1 + A.tier.over) * recoilKick(u, 0.95 * kick); bell = recoilBell(u); brace = 0.65 * bell; len = 1 - A.tier.squash * bell;
    }
    if ((e.firedT || 0) > fired) since = 0;   // (the leaf goes the frame it is thrown)
    fired = e.firedT || 0; since += dt;
    const bodyY = abs(sin(t)) * 0.02 * k - brace * 0.12 + back * 0.03 + bell * 0.08 * kick;
    body.position.set(shake * 0.02, bodyY, back * -0.18 + thrust * 0.3);
    body.rotation.set(back * -0.24 + thrust * 0.24 + dip * 0.1 - bell * 0.34 * kick, 0, sin(t) * 0.03 * k + shake * 0.05 + (A ? A.side : 1) * bell * 0.2 * kick);
    stretch(body, len);
    gait.update(dt, e, { bodyY, bend: brace * 0.7, skidZ: -thrust * 0.26, pitchLift: bell * 0.65 * kick, trigPhase: t, trigAmp: k });
    spring(yaw, -gait.turnRate * 0.055 + (A ? A.side : 1) * bell * 0.2, 0.07, 2.2, dt);
    spring(pitch, sin(t * 0.5) * 0.04 * k + back * 0.22 - thrust * 0.28 + bell * 0.48 * kick, 0.07, 2.1, dt);
    gaster.rotation.set(pitch.x, yaw.x, 0);
    for (const a of ants) {
      spring(a.x, sin(t * 0.7 + a.s) * 0.25 - brace * 0.3 + thrust * 0.45 - dip * 0.45, 0.06, 2, dt);
      a.p.rotation.set(a.x.x - (e?.entryK || 0) * 0.45, sin(t * 0.9 + a.s * 2) * 0.2 - gait.turnRate * 0.03, 0);
    }
    // the leaf: up and slanted across it like a sail (so its face shows from ahead), swept back flat over its head to throw
    const ready = min(1, max(back, thrust)), grow = clamp((since - 0.25) / 0.3, 0, 1);
    spring(sail, sin(t * 0.5 + e.phase) * 0.1 * (0.4 + k) + gait.turnRate * 0.05, 0.09, 1.7, dt);
    hold.position.y = 0.7 + 0.34 * back;
    hold.rotation.set(-1.95 - 0.6 * back + 1.95 * min(1, max(0, thrust)), 0, sail.x * (1 - ready) + shake * 0.12);
    leaf.rotation.z = 0.75 * (1 - ready);
    hold.scale.setScalar(since < 0.25 ? 0 : 1 + 2.7 * (grow - 1) ** 3 + 1.7 * (grow - 1) ** 2);
    if (A) eyes(face, A);
  };
  anim.reset = () => {
    t = k = fired = 0; since = 9; gait.reset(); calmFeelers(ants);
    yaw.x = yaw.v = pitch.x = pitch.v = sail.x = sail.v = 0; gaster.rotation.set(0, 0, 0);
    stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); restEyes(face);
  };
  return { body: outer, face: new THREE.Group(), anim, sounds: { pinStick: 'leafStick' }, deathParts: legs.map((L) => L.hip), deathRig: { limbs: legs.map((L) => L.hip), detach: [gaster, ...ants.map((a) => a.p)], props: [{ mesh: hold, mode: 'flutter' }], split: [front, gaster], eyes: face } };
}

// ------------------------------------------------------------------ vampire moth
// A vampire moth (Calyptra), the moth that drills through skin to drink: a thick furred body, forewings cut and lined like a dead leaf
// with a hooked tip, straw-coloured hindwings, long upturned palps, feathered feelers and a barbed tongue it carries curled and
// runs out to bite. It rows through the air on slow, deep beats, never still, as the Mosquito it stands in for.
function mothParts() {
  const fur = '#6a3a34', pale = '#b8826a', dark = '#3a1e22', straw = '#e8b070', wine = '#7a1a2c';
  const R = seeded(31);
  const trunk = [
    loft([
      { z: -0.22, y: 0, rx: 0.18, ry: 0.17, color: dark, ao: 0.85 },
      { z: -0.04, y: 0.04, rx: 0.28, ry: 0.26, color: fur },
      { z: 0.18, y: 0.06, rx: 0.29, ry: 0.27, top: 1.1, color: pale },
      { z: 0.36, y: 0.04, rx: 0.19, ry: 0.18, color: fur, ao: 0.9 },
      { z: 0.46, y: 0.02, rx: 0.17, ry: 0.16, color: pale },
      { z: 0.60, y: -0.01, rx: 0.10, ry: 0.10, color: fur, ao: 0.92 },
    ], 12),
    segmentedAbdomen({ z0: -1.18, z1: -0.14, y0: -0.1, y1: 0, rx: 0.24, ry: 0.21, rings: 7, groove: 0.1, color: fur, bandColor: pale, top: 1, bot: 0.92, radial: 10, arch: 0.02 }),
    // its fur: tufts standing off the collar, the back and the tail
    ...Array.from({ length: 44 }, () => {
      const a = (R() - 0.5) * 4.4, z = -0.2 + R() * 0.6, r = 0.25 - 0.16 * max(0, z - 0.2), at = V(sin(a) * r, 0.05 + cos(a) * r, z);
      return paintWithUV(rodGeo(at, at.clone().add(V(sin(a) * 0.08, cos(a) * 0.08, -0.12 - R() * 0.08)), 0.028, 0.003, 3), R() < 0.4 ? dark : R() < 0.6 ? pale : fur);
    }),
    ...Array.from({ length: 12 }, () => { const a = R() * 6.28; return paintWithUV(rodGeo(V(sin(a) * 0.05, -0.1 + cos(a) * 0.05, -1.1), V(sin(a) * 0.12, -0.12 + cos(a) * 0.1, -1.34), 0.026, 0.003, 3), pale); }),
    ...[-1, 1].map((s) => taperedLimb([V(s * 0.07, -0.05, 0.56), V(s * 0.09, 0.0, 0.74), V(s * 0.08, 0.13, 0.86), V(s * 0.06, 0.25, 0.88)], [0.05, 0.06, 0.045, 0.012], dark, 7)),   // palps
  ];
  const body = merge(trunk);
  const eye = merge([-1, 1].map((s) => ball(s * 0.15, 0.05, 0.52, 0.09, 0.105, 0.09, '#c83a1a', 11)));
  // a feathered feeler: a stem with barbs down both sides
  const feeler = (s) => merge([
    taperedLimb([V(0, 0, 0), V(s * 0.2, 0.14, 0.2), V(s * 0.46, 0.18, 0.3), V(s * 0.7, 0.12, 0.28)], [0.018, 0.014, 0.01, 0.004], pale, 5),
    ...Array.from({ length: 11 }, (_, i) => { const u = 0.15 + i * 0.075, at = V(s * (0.04 + 0.66 * u), 0.14 * sin(u * 2.4) + 0.05 * u, 0.3 * sin(min(1, u * 1.2) * 1.5)), l = 0.12 * sin(PI * (0.15 + 0.8 * u)); return [-1, 1].map((q) => paintWithUV(rodGeo(at, at.clone().add(V(s * 0.05, -0.02, q * l)), 0.007, 0.002, 3), fur)); }).flat(),
  ]);
  // the tongue, straight out from its root: wine red, barbed near the tip. It is drawn curled small and run out to bite
  const tongue = merge([
    taperedLimb([V(0, 0, 0), V(0, -0.05, 0.34), V(0, -0.14, 0.66), V(0, -0.2, 0.84)], [0.03, 0.026, 0.022, 0.003], wine, 7),
    ...Array.from({ length: 8 }, (_, i) => { const z = 0.52 + (i >> 1) * 0.07, s = i % 2 ? 1 : -1, y = -0.1 - (z - 0.52) * 0.3; return paintWithUV(rodGeo(V(s * 0.012, y, z), V(s * 0.055, y + 0.015, z - 0.06), 0.011, 0.002, 4), '#f0c8a0'); }),
  ]);
  const femur = merge([taperedLimb([V(0, 0, 0), V(0.16, -0.16, 0.03)], [0.036, 0.026], fur, 6)]), shin = merge([taperedLimb([V(0, 0, 0), V(0.03, -0.24, 0.03), V(0.08, -0.4, 0.08)], [0.026, 0.02, 0.007], dark, 6), paintWithUV(rodGeo(V(0.02, -0.18, 0.02), V(0.06, -0.26, 0), 0.01, 0.002, 4), pale)]);
  const shinL = shin.clone().scale(-1, 1, 1), femurL = femur.clone().scale(-1, 1, 1);
  for (const g of [shinL, femurL]) for (const n in g.attributes) { const a = g.attributes[n], w = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let c = 0; c < w; c++) { const x = a.array[(i + 1) * w + c]; a.array[(i + 1) * w + c] = a.array[(i + 2) * w + c]; a.array[(i + 2) * w + c] = x; } }   // (mirrored, so its faces are wound back)

  // the forewing: out to +x is its outer edge; here "root to tip" runs back along -z and is turned out sideways by its pivot
  const foreShape = { len: 1.5, wide: [0.42, 0.42], nu: 20, nv: 4,
    hi: (u) => 0.08 + 0.2 * sin(min(1, u * 1.15) * PI * 0.55) - 0.12 * S(u, 0.86, 1),        // the leading edge, arched
    lo: (u) => 0.04 - 0.42 * S(u, 0, 0.3) + 0.1 * bumpAt(u, 0.42, 0.09) + 0.02 * sin(u * 34) - 0.0 + 0.55 * S(u, 0.62, 1),   // the trailing edge: a lobe, a bite out of it, then up to the hooked tip
    lift: (u, w) => 0.05 * sin(u * PI) - 0.14 * w * w };
  const hindShape = { len: 0.98, wide: [0.62, 0.2], nu: 14, nv: 4, hi: (u) => 0.1 + 0.05 * sin(u * PI) - 0.2 * S(u, 0.75, 1), lo: (u) => -0.06 - 0.56 * sin(min(1, u * 1.1 + 0.08) * PI * 0.62) ** 1.2 + 0.52 * S(u, 0.68, 1) + 0.012 * sin(u * 40), lift: (u, w) => -0.08 * w * w };
  const fore = wingTexture(768, 432, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, w, 0);
    base.addColorStop(0, '#8a5648'); base.addColorStop(0.45, '#b07a5e'); base.addColorStop(0.7, '#9a5e58'); base.addColorStop(1, '#5c3040');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = R() < 0.5 ? 'rgba(60,26,30,.22)' : 'rgba(240,200,160,.2)'; g.beginPath(); g.ellipse(R() * w, R() * h, 2 + R() * 7, 1 + R() * 2, 0, 0, 7); g.fill(); }
    g.lineCap = 'round'; g.strokeStyle = 'rgba(60,24,30,.5)'; g.lineWidth = 3;
    for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(w * 0.02, h * 0.56); g.quadraticCurveTo(w * 0.4, h * (0.3 + i * 0.07), w * (0.72 + 0.03 * (i % 3)), h * (0.02 + i * 0.12)); g.stroke(); }
    // the slanting line that makes a leaf of it, dark with a pale edge, and fainter ones inside
    for (const [x, a, l, c] of [[0.6, 1, 13, '#2c1018'], [0.625, 1, 6, '#f0c8a4'], [0.36, 0.5, 7, '#4a2028'], [0.2, 0.4, 5, '#4a2028']]) { g.globalAlpha = a; g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(w * (x - 0.17), 0); g.quadraticCurveTo(w * (x + 0.02), h * 0.5, w * (x + 0.3), h); g.stroke(); }
    g.globalAlpha = 1; g.fillStyle = '#1e0a10'; g.beginPath(); g.ellipse(w * 0.42, h * 0.66, 13, 19, 0.3, 0, 7); g.fill();
    g.strokeStyle = '#f0b48a'; g.lineWidth = 4; g.stroke();
  });
  const hind = wingTexture(512, 384, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, w, 0);
    base.addColorStop(0, '#f0c48c'); base.addColorStop(0.55, straw); base.addColorStop(0.72, '#7a4034'); base.addColorStop(1, '#3c1c22');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(110,54,40,.6)'; g.lineWidth = 3;
    for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(0, h * 0.72); g.quadraticCurveTo(w * 0.4, h * (0.72 - i * 0.03), w, h * (0.98 - i * 0.15)); g.stroke(); }
  });
  return { body, eye, feelL: feeler(-1), feelR: feeler(1), tongue, femur: [femurL, femur], shin: [shinL, shin], fore: [sheet(-1, foreShape), sheet(1, foreShape)], hind: [sheet(-1, hindShape), sheet(1, hindShape)], foreMap: fore, hindMap: hind };
}
const bumpAt = (u, at, w) => Math.exp(-(((u - at) / w) ** 2));

const TRAIL = [-0.1, 0.25, 0.6], REACH = [0.9, 0.3, -0.2];   // how each pair of its legs hangs, and reaches as it bites
export function buildVampireMoth() {
  const G = (GEO.moth ||= mothParts()), M = mats();
  MAT.mothFore ||= wingMat(G.foreMap, 0.3); MAT.mothHind ||= wingMat(G.hindMap, 0.3);
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.scale.setScalar(LOOK.num('moth-size', 0.72));   // drawn smaller than its radius (where it can be hit and bite from don't change)
  outer.add(body);
  body.add(new THREE.Mesh(G.body, M.velvet));
  const eye = new THREE.Mesh(G.eye, M.compoundEye), face = eyeGroup(body, [eye]);
  const tongue = new THREE.Group();
  tongue.position.set(0, -0.06, 0.6); tongue.add(new THREE.Mesh(G.tongue, M.shell)); body.add(tongue);
  const ants = feelers(body, (s) => (s < 0 ? G.feelL : G.feelR), M.matte, 0.06, 0.14, 0.52);
  const legs = [];
  for (const [j, s] of [[0, -1], [1, 1]]) for (let i = 0; i < 3; i++) {
    const hip = new THREE.Group(), knee = new THREE.Group();
    hip.position.set(s * 0.13, -0.15, 0.26 - i * 0.17); knee.position.set(s * 0.16, -0.16, 0.03);
    hip.add(new THREE.Mesh(G.femur[j], M.velvet), knee); knee.add(new THREE.Mesh(G.shin[j], M.velvet)); body.add(hip);
    legs.push({ hip, knee, s, i, own: i * 1.9 + j, sp: { x: 0, v: 0 }, sway: 0 });
  }
  // each wing: a hinge that beats (z), holding a turn out to the side (y), holding the sheet
  const wing = (geo, mat, s, z, out) => { const beat = new THREE.Group(), turn = new THREE.Group(); beat.position.set(s * 0.12, 0.17, z); beat.add(turn); turn.add(new THREE.Mesh(geo, mat)); body.add(beat); return { beat, turn, s, out }; };
  const wings = [-1, 1].flatMap((s, j) => [wing(G.hind[j], MAT.mothHind, s, 0.02, 1.0), wing(G.fore[j], MAT.mothFore, s, 0.18, 1.72)]);
  let t = 0, fwd = 0, side = 0, beat = 0;
  // its bite (attack-motion "lunge", the Mosquito's own timing): it draws back and rears, wings thrown up and shivering, its barbed
  // tongue running out at you as the flutter climbs; dead still; then it folds its wings back and darts in tongue first. Landed, it
  // bounces off squashed; missed, it is carried past, rolling
  const anim = (dt, e) => {
    t += dt;
    const near = 1 - Math.exp(-12 * dt), ry = e.root?.rotation.y || 0, v = e.vel;
    fwd += ((v ? v.x * sin(ry) + v.z * cos(ry) : 0) - fwd) * near; side += ((v ? v.x * cos(ry) - v.z * sin(ry) : 0) - side) * near;
    const A = e.atk, ph = A ? A.phase : 'idle';
    let back = 0, rear = 0, reach = 0, dart = 0, len = 1, roll = 0, shake = 0, still = 0;
    if (ph === 'build') {
      const c = coil(A.k, A.style.hold, A.style.over) * A.vary;
      back = -0.3 * c; rear = 0.42 * c; reach = min(1, c);
      if (lockBeat(A)) rear -= 0.12;
      still = A.still ? 1 : 0; shake = (1 - still) * quiver(A.k, A.t, e.phase) * A.quiet;
    } else if (ph === 'swing') {
      const s = snap(min(1, A.pt / A.style.strike), A.tier.over);
      back = -0.3 * A.vary * (1 - s) + 0.1 * s; rear = 0.42 * A.vary * (1 - s) + 0.1 * s; reach = 1; dart = min(1, s); still = 1;
      len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * min(1, s);
    } else if (ph === 'recoil') {
      const b = settle(A.k, A.style.bounces, A.style.damp) * min(1, A.pt / 0.05); reach = max(0, 1 - A.k * 3); dart = max(0, 1 - A.pt / 0.09);   // (its wings open again, not snap)
      if (A.hit) { back = -0.5 * b; len = 1 - 0.2 * max(0, b); rear = -0.2 * b; } else { back = 0.2 * b; roll = A.side * 0.44 * b; rear = -0.15 * b; }
    }
    // wings: deep rowing beats you can see (about 9 a second, quicker as it draws back), the hindwings a touch late; thrown up to
    // strike, swept back along it as it darts
    beat += dt * (56 + 40 * reach * (1 - dart));
    const up = reach * (1 - dart), folded = 0.85 * (e?.entryK || 0);
    for (const W of wings) {
      const late = W.out < 1.5 ? 0.5 : 0, stroke = sin(beat - late) * (0.78 - 0.48 * up) * (1 - dart) * (1 - folded);
      W.beat.rotation.set(0.14 * cos(beat - late) * (1 - dart), 0, W.s * (0.16 + stroke + 0.62 * up + 0.1 * dart));
      W.turn.rotation.y = -W.s * (W.out - dart * (W.out - 0.5) - folded * 0.5);
    }
    const free = (1 - reach * 0.6) * (1 - still), trail = clamp(fwd * 1.2, -0.4, 0.9) * (1 - dart) + dart * 1.1;
    for (const L of legs) {
      spring(L.sp, trail * (L.i ? 1 : 0.7) + TRAIL[L.i] - reach * REACH[L.i], 0.07 + 0.02 * L.i, 2.2, dt);
      L.sway += (clamp(-side * 1.5, -0.5, 0.5) - L.sway) * (1 - Math.exp(-4 * dt));
      L.hip.rotation.set(L.sp.x + sin(t * 2.6 + L.own) * 0.12 * free, 0, L.sway * 0.6 + L.s * reach * 0.15);
      L.knee.rotation.x = sin(t * 3.4 + L.own) * 0.18 * free + (L.i ? 0.1 : -0.35 * reach);
    }
    // the tongue: curled away small under its chin, run out straight as it means to bite
    tongue.scale.set(1, 1, 0.3 + 0.95 * reach); tongue.rotation.x = 1.25 * (1 - reach) - 0.1 * reach + shake * 0.05;
    for (const a of ants) { spring(a.x, -0.25 * reach + 0.5 * dart - fwd * 0.4 + sin(t * 3 + a.s) * 0.08 * free, 0.06, 2, dt); a.p.rotation.set(-a.x.x, a.s * 0.25 * dart * 3, 0); }
    // the body rises on every downstroke, noses down into its speed and banks through its swerves
    const calm = max(reach, dart);
    body.position.set(0, (-0.09 * cos(beat) + sin(t * 4 + e.phase) * 0.06) * (1 - calm) - 0.46 * (e?.entryK || 0), back);
    body.rotation.set(-0.18 + clamp(fwd * 0.5, -0.2, 0.35) * (1 - calm) - rear + 0.05 * sin(beat) * (1 - calm) + shake * 0.06, 0, clamp(side * 0.9, -0.45, 0.45) * (1 - calm) + roll + shake * 0.05);
    stretch(body, len);
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = fwd = side = beat = 0; calmFeelers(ants); for (const L of legs) L.sp.x = L.sp.v = L.sway = 0; stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); restEyes(face); };
  return { body: outer, face: new THREE.Group(), anim, sounds: { biteWind: 'mothWind', biteGo: 'mothGo' }, deathRig: { limbs: legs.map((L) => L.hip), detach: wings.map((W) => W.beat), eyes: face } };
}

// ------------------------------------------------------------------ peacock katydid
// A peacock katydid: shut, a dead leaf on legs, ribbed, nibbled and spotted with mould; open, two great staring eyes. A small slant
// face, feelers longer than itself, and long folded hind legs to spring with. It creeps, crouches, blinks the eyes at you as its
// spot locks, then leaps with them wide open and slams down.
function katydidParts() {
  const bark = '#6a4426', tan = '#a8743c', dark = '#2c1a10', moss = '#6a6a2c';
  const R = seeded(47);
  const trunk = recolor(merge([
    loft([
      { z: -0.05, y: 0.36, rx: 0.2, ry: 0.18, color: bark, ao: 0.85 },
      { z: 0.2, y: 0.42, rx: 0.25, ry: 0.23, color: tan },
      { z: 0.42, y: 0.46, rx: 0.24, ry: 0.23, top: 1.05, color: bark },
      { z: 0.6, y: 0.47, rx: 0.2, ry: 0.2, color: tan, ao: 0.95 },
      { z: 0.68, y: 0.46, rx: 0.13, ry: 0.13, color: dark, ao: 0.75 },
    ], 14),
    // the saddle over its neck, flared at the back edge
    loft([
      { z: 0.22, y: 0.54, rx: 0.27, ry: 0.19, top: 1.15, bot: 0.4, color: dark, ao: 0.9 },
      { z: 0.27, y: 0.53, rx: 0.25, ry: 0.17, top: 1.1, bot: 0.4, color: tan },
      { z: 0.36, y: 0.52, rx: 0.22, ry: 0.15, top: 1.1, bot: 0.4, color: bark },
      { z: 0.41, y: 0.52, rx: 0.205, ry: 0.13, top: 1.0, bot: 0.4, color: dark, ao: 0.8 },   // its cross groove
      { z: 0.46, y: 0.52, rx: 0.21, ry: 0.155, top: 1.05, bot: 0.4, color: tan },
      { z: 0.64, y: 0.51, rx: 0.19, ry: 0.16, top: 1.05, bot: 0.4, color: bark },
      { z: 0.7, y: 0.5, rx: 0.17, ry: 0.14, bot: 0.4, color: dark, ao: 0.85 },
    ], 14),
    // the face: long and slanting back under, to small jaws
    loft([
      { z: 0.66, y: 0.5, rx: 0.13, ry: 0.13, color: bark, ao: 0.85 },
      { z: 0.78, y: 0.48, rx: 0.175, ry: 0.19, color: tan },
      { z: 0.9, y: 0.42, rx: 0.15, ry: 0.19, color: moss },
      { z: 0.98, y: 0.32, rx: 0.10, ry: 0.13, color: bark, ao: 0.92 },
      { z: 1.02, y: 0.24, rx: 0.05, ry: 0.06, color: dark, ao: 0.85 },
    ], 14),
    segmentedAbdomen({ z0: -0.98, z1: 0.06, y0: 0.3, y1: 0.36, rx: 0.25, ry: 0.22, rings: 7, groove: 0.1, color: tan, bandColor: bark, top: 1, bot: 0.85, radial: 12 }),
    ...[-1, 1].map((s) => taperedLimb([V(s * 0.06, 0.24, 0.96), V(s * 0.12, 0.13, 1.02), V(s * 0.08, 0.05, 0.98)], [0.024, 0.02, 0.012], tan, 6)),
    ...[-1, 1].map((s) => taperedLimb([V(s * 0.05, 0.3, -0.94), V(s * 0.08, 0.33, -1.1), V(s * 0.06, 0.4, -1.2)], [0.03, 0.022, 0.006], dark, 6)),
  ]), (p, c) => c.multiplyScalar(0.72 + 0.4 * sin(p.x * 19 + 3 * sin(p.z * 11)) * sin(p.z * 23 + p.y * 17)));   // mottled like bark
  const eye = merge([-1, 1].map((s) => ball(s * 0.155, 0.56, 0.83, 0.07, 0.08, 0.07, '#d89a2a', 12)));
  const feeler = (s) => taperedLimb([V(0, 0, 0), V(s * 0.14, 0.26, 0.3), V(s * 0.42, 0.42, 0.66), V(s * 0.86, 0.36, 0.8), V(s * 1.34, 0.12, 0.62)], [0.02, 0.014, 0.01, 0.008, 0.003], dark, 5);
  const spine = (x, y) => paintWithUV(rodGeo(V(x, 0, 0), V(x + 0.05, y, 0.01), 0.013, 0.002, 4), dark);
  const shin = (len, n) => merge([taperedLimb([V(0, 0, 0), V(len * 0.8, 0, 0), V(len, -0.02, 0)], [0.036, 0.024, 0.012], bark, 6), ...Array.from({ length: n }, (_, i) => spine(len * (0.18 + 0.6 * i / n), -0.07))]);
  const femur = taperedLimb([V(0, 0, 0), V(0.22, 0.015, 0), V(0.45, 0, 0)], [0.048, 0.055, 0.036], tan, 6);
  // the hind thigh: a drumstick, chevron-barred
  const thigh = recolor(taperedLimb([V(0, 0, 0), V(0.14, 0.03, 0), V(0.32, 0.03, 0), V(0.56, 0.01, 0), V(0.86, 0, 0)], [0.07, 0.125, 0.115, 0.06, 0.04], tan, 9), (p, c) => { if (sin(p.x * 34 - abs(p.z) * 24) > 0.55) c.lerp(TMP.set(dark), 0.6); });

  // the leaf: a stalk end, a broad blade, a drawn-out tip, with nibbles along the lower edge. "lo" is its top seam (along the back)
  const nibble = [[0.38, 0.03, 0.1], [0.56, 0.045, 0.17], [0.74, 0.025, 0.09], [0.86, 0.02, 0.06]];
  const foreShape = { len: 1.92, wide: [0.16, 0.8], nu: 32, nv: 4,
    lo: (u) => -0.12 * sin(PI * min(1, u * 1.05)) ** 0.8, hi: (u) => max(0.02 + lo0(u), 0.1 + 0.68 * sin(PI * clamp(u * 0.94 + 0.03, 0, 1)) ** 0.8 * (1 - 0.25 * u) - nibble.reduce((q, [at, w, d]) => q + d * bumpAt(u, at, w), 0) + 0.012 * sin(u * 60)),
    lift: (u, w) => 0.05 * sin(u * PI) - 0.2 * w * w + 0.012 * sin((u * 9 - w * 5) * PI) };
  const hindShape = { len: 1.42, wide: [0.1, 1.12], nu: 18, nv: 6, lo: (u) => -0.05 * sin(PI * u), hi: (u) => 0.12 + 0.98 * sin(PI * clamp(u * 0.88 + 0.08, 0, 1)) ** 0.7 + 0.02 * sin(u * 44), lift: (u, w) => 0.03 * sin(w * 22) * w - 0.06 * w * w };
  const fore = wingTexture(1024, 512, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, '#9a6a34'); base.addColorStop(0.4, '#b47e3e'); base.addColorStop(0.75, '#8a5228'); base.addColorStop(1, '#5a3018');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { const x = R() * w, y = R() * h, r = 16 + R() * 60, q = g.createRadialGradient(x, y, 0, x, y, r); const c = ['70,34,16', '196,150,84', '96,96,40', '46,22,14'][i % 4]; q.addColorStop(0, `rgba(${c},.5)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    const mid = (x) => h * (0.36 - 0.14 * (x / w) ** 2);
    g.lineCap = 'round';
    for (const [dx, dy, c, l] of [[0, 4, '#3a1c0c', 1.5], [0, 0, '#e2b878', 1]]) {   // the ribs, each with its shadow
      g.strokeStyle = c; g.lineWidth = 11 * l; g.beginPath(); g.moveTo(0, mid(0) + dy); for (let x = 0; x <= w; x += 32) g.lineTo(x + dx, mid(x) + dy); g.stroke();
      for (let i = 1; i < 11; i++) { const x = w * i / 11.5; g.lineWidth = 5 * l; g.beginPath(); g.moveTo(x, mid(x) + dy); g.quadraticCurveTo(x + 50, h * 0.66 + dy, x + 120, h + dy); g.stroke(); g.beginPath(); g.moveTo(x, mid(x) + dy); g.quadraticCurveTo(x + 30, mid(x) * 0.5 + dy, x + 80, dy); g.stroke(); }
    }
    g.strokeStyle = 'rgba(60,30,14,.4)'; g.lineWidth = 2;
    for (let i = 0; i < 150; i++) { const x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 26 * (R() - 0.3), y + 24 * (R() - 0.5)); g.stroke(); }
    for (let i = 0; i < 9; i++) { const x = w * (0.12 + R() * 0.76), y = h * (0.42 + R() * 0.45), r = 9 + R() * 20; g.fillStyle = '#2a140c'; g.beginPath(); g.ellipse(x, y, r, r * 0.8, R() * 3, 0, 7); g.fill(); g.strokeStyle = '#d8b070'; g.lineWidth = 4; g.stroke(); }   // mould
  });
  const hind = wingTexture(512, 512, (g) => {
    const w = 1024, h = 1024; g.scale(0.5, 0.5);
    g.fillStyle = '#a04a1e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) { g.strokeStyle = R() < 0.55 ? 'rgba(48,16,10,.5)' : 'rgba(246,176,92,.4)'; g.lineWidth = 3 + R() * 6; const x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 30, y + 26 * (R() - 0.5), x + 60 + R() * 40, y + 40 * (R() - 0.5)); g.stroke(); }
    g.strokeStyle = 'rgba(40,12,8,.55)'; g.lineWidth = 5; for (let i = 0; i < 13; i++) { g.beginPath(); g.moveTo(0, h * 0.09); g.lineTo(w * cos(i * 0.12) * 1.3, h * (0.09 + sin(i * 0.12) * 1.3)); g.stroke(); }
    // the eye: ringed gold and black, a deep wet iris, and the two white glints that make it look at you
    const x = w * 0.6, y = h * 0.52, r = w * 0.27, eye = (k, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r * k, r * k * 1.12, 0, 0, 7); g.fill(); };
    eye(1.2, '#3a100a'); eye(1.08, '#ffc04a'); eye(0.94, '#1a0808');
    const iris = g.createRadialGradient(x, y, r * 0.2, x, y, r * 0.85); iris.addColorStop(0, '#12060e'); iris.addColorStop(0.55, '#4a1030'); iris.addColorStop(1, '#c0402a'); eye(0.82, iris); eye(0.46, '#080306');
    g.fillStyle = '#fff6e0'; g.beginPath(); g.ellipse(x - r * 0.26, y - r * 0.4, r * 0.3, r * 0.13, -0.6, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + r * 0.3, y - r * 0.1, r * 0.09, r * 0.13, 0.4, 0, 7); g.fill();
  });
  return { trunk, eye, feelL: merge([feeler(-1)]), feelR: merge([feeler(1)]), femur: merge([femur]), tibia: shin(0.64, 3), thigh: merge([thigh]), shank: shin(1.0, 6), fore: [sheet(-1, foreShape), sheet(1, foreShape)], hind: [sheet(-1, hindShape), sheet(1, hindShape)], foreMap: fore, hindMap: hind };
}
const lo0 = (u) => -0.12 * sin(PI * min(1, u * 1.05)) ** 0.8;

export function buildPeacockKatydid() {
  const G = (GEO.katydid ||= katydidParts()), M = mats();
  MAT.katyFore ||= wingMat(G.foreMap, 0.25); MAT.katyHind ||= wingMat(G.hindMap, 0.5);   // (the eyes burn a little: they are its flash)
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  body.add(new THREE.Mesh(G.trunk, M.velvet));
  const eye = new THREE.Mesh(G.eye, M.compoundEye), face = eyeGroup(body, [eye]);
  const small = { femur: G.femur, tibia: G.tibia, L1: 0.45, L2: 0.64 };
  const { legs, gait } = sixLegs(body, [
    { ...small, x: 0.16, y: 0.36, z: 0.56, rx: 0.68, rz: 0.92 },
    { ...small, x: 0.18, y: 0.34, z: 0.3, rx: 0.82, rz: 0.24 },
    { femur: G.thigh, tibia: G.shank, L1: 0.86, L2: 1.0, x: 0.2, y: 0.36, z: 0.04, rx: 0.82, rz: -0.86 },
  ], M.chitin, { stride: 0.46, stepH: 0.2, stepDur: 0.14 });
  const ants = feelers(body, (s) => (s < 0 ? G.feelL : G.feelR), M.matte, 0.06, 0.62, 0.86);
  const wing = (geo, mat, s, y) => { const p = new THREE.Group(); p.position.set(s * 0.05, y, 0.36); p.add(new THREE.Mesh(geo, mat)); body.add(p); return { p, s }; };
  const hind = [-1, 1].map((s, j) => wing(G.hind[j], MAT.katyHind, s, 0.6)), fore = [-1, 1].map((s, j) => wing(G.fore[j], MAT.katyFore, s, 0.66));
  let t = 0, k = 0;
  // its pounce (attack-motion "pounce", the Spotted lanternfly's own timing): it creeps with a leaf's sway; it crouches deep, blinks its
  // eyes open as its spot locks, sinks again, then springs with them wide, legs trailing, and swings them forward to land. It hits
  // squashed, bounces, and the leaf shuts over the eyes, hind wings first
  const anim = (dt, e) => {
    t += dt;
    const speed = Math.hypot(e.vel.x, e.vel.z);
    k += (min(1, speed * 7) - k) * (1 - Math.exp(-8 * dt));
    const A = e.atk, ph = A ? A.phase : 'idle';
    let crouch = 0, open = 0, eyesUp = 0, beat = 0, trail = 0, ahead = 0, nose = 0, squash = 0, len = 1, splay = 0, turn = 0, roll = 0;
    if (ph === 'build') {
      crouch = coil(A.k, A.style.hold, A.style.over) * A.vary + (A.still ? 0.35 : 0);
      if (lockBeat(A)) open = eyesUp = 0.7;                    // the lock: a blink of the eyes
      roll = (A.still ? 0 : quiver(A.k, A.t, e.phase)) * 0.04 * A.quiet;
    } else if (ph === 'swing') {
      const down = S(A.k, 0.45, 0.85);
      open = eyesUp = beat = 1; trail = 1 - down; ahead = down; nose = -0.42 * (1 - down) + 0.3 * down;
      len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * max(0, 1 - A.pt / 0.1);
    } else if (ph === 'recoil') {
      const p = A.pt;
      squash = 0.2 * settle(min(1, p / 0.4), A.style.bounces, A.style.damp);
      eyesUp = 1 - S(p, 0.3, 0.5); open = 1 - S(p, 0.4, 0.6); beat = open * 0.5; splay = heavy(min(1, p / 0.5));
      if (A.hit) roll = sin((p - 0.5) * 50) * 0.15 * (p > 0.5 && p < 0.75 ? (0.75 - p) * 4 : 0); else turn = A.side * 0.35 * sin(PI * S(p, 0.25, 0.75));
    }
    const walk = 1 - min(1, crouch + open), step = t * (4 + 14 * k), sway = sin(t * 2.3 + e.phase) * 0.05 * walk;   // (it rocks as it creeps, like a leaf in the air)
    const bodyY = abs(sin(step)) * 0.02 * k * walk - crouch * 0.15 - squash * 0.1;
    body.position.y = bodyY;
    body.rotation.set(-crouch * 0.16 + nose, turn, sway + roll);
    if (squash) { const y = 1 - squash, w = 1 / Math.sqrt(y); body.scale.set(w, y, w); } else stretch(body, len);
    if (trail > 0.05 || ahead > 0.05) {
      gait.reset();
      for (const L of legs) {
        const hindLeg = L.pair === 2 ? 1 : 0;   // the springing pair is flung out straight behind
        L.swing.rotation.y = L.s * (trail * (0.7 + 0.45 * hindLeg) - ahead * 0.55) + (L.s < 0 ? PI : 0);
        L.femur.rotation.z = -0.35 * trail + 0.3 * ahead; L.knee.rotation.z = -(0.7 - 0.55 * hindLeg) * trail - 0.5 * ahead;
      }
    } else gait.update(dt, e, { bodyY, bend: crouch * 0.7 + splay * 0.5, trigPhase: step, trigAmp: k * walk });
    // the wings: shut, the forewings stand steep and meet along the back, one leaf; open, they swing up and out of the eyes' way
    const flap = beat * sin(t * 34) * 0.22, ek = e?.entryK || 0;
    for (const W of fore) W.p.rotation.set(0.35 * open, W.s * (0.02 - 1.15 * open), W.s * (-1.02 + crouch * 0.12 + open * 1.3 + flap + 0.3 * ek));
    for (const W of hind) { W.p.rotation.set(1.05 * eyesUp, W.s * (0.02 - 0.45 * eyesUp), W.s * (-1.12 + crouch * 0.08 + eyesUp * 1.3 - flap)); W.p.scale.set(0.45 + 0.55 * eyesUp, 1, 0.85 + 0.15 * eyesUp); }   // (folded away like a fan under the leaf; up, they face whoever it leaps at)
    for (const a of ants) { spring(a.x, sin(t * 1.4 + a.s * 1.3) * 0.16 - crouch * 0.2 - trail * 0.7 + ahead * 0.4, 0.09, 1.7, dt); a.p.rotation.set(a.x.x, sin(t * 1.1 + a.s) * 0.18 * walk, 0); }
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = k = 0; gait.reset(); calmFeelers(ants); stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); restEyes(face); };
  return { body: outer, face: new THREE.Group(), anim, deathRig: { limbs: legs.map((L) => L.hip), detach: [...hind, ...fore].map((w) => ({ mesh: w.p, mode: 'flutter' })), eyes: face } };
}

Object.assign(NATIVES, { tigerbeetle: buildTigerBeetle, leafcutter: buildLeafcutter, vampiremoth: buildVampireMoth, katydid: buildPeacockKatydid });
