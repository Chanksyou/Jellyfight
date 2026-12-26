// What the new world's own bugs (jungle-bugs.js, mire-bugs.js, shore-bugs.js) are built with, on top of critters.js and critter-kit.js.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import './enemies.js';   // (before critters.js, which it loads)
import { V, rodGeo, standOut } from './critters.js';
import { paintWithUV } from './critter-kit.js';
import { GaitRig } from './bug-gait.js';

export const TMP = new THREE.Color();
export const bumpAt = (u, at, w) => Math.exp(-(((u - at) / w) ** 2));
// parts as one, round where they are round (a crease under about 50 degrees is smoothed away)
// (and their colours taken down as a painted picture's are, so a body and its painted wings match)
export const merge = (parts) => { const g = toCreasedNormals(mergeGeometries(parts), 0.9), c = g.attributes.color.array; for (let i = 0; i < c.length; i++) c[i] **= 1.7; g.computeBoundingSphere(); return g; };
export const ball = (x, y, z, rx, ry, rz, hex, seg = 12) => paintWithUV(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.8)).scale(rx, ry, rz).translate(x, y, z), hex, 0.1);

// paint a merged part again by where each vertex is: fn(p, colour) changes the colour in place
export function recolor(geo, fn) {
  const p = geo.attributes.position, c = geo.attributes.color, at = V(0, 0, 0), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { col.fromBufferAttribute(c, i); fn(at.fromBufferAttribute(p, i), col); c.setXYZ(i, col.r, col.g, col.b); }
  return geo;
}

// A wing (or a leaf) as a sheet from its root at the origin back along -z, spreading to side s: `lo(u)` and `hi(u)` are its inner and
// outer edge at u along it, `lift(u, v)` how it curves. Its picture runs root to tip and inner to outer edge over `wide`.
// Each side is its own geometry: a mirrored mesh draws inside out in a batch (critters.js FLAT_MIRROR).
export function sheet(s, { len, lo, hi, wide, lift = () => 0, nu = 26, nv = 6 }) {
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
export function wingMat(map, base) {
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.62, metalness: 0.02 });
  standOut(m, { base, rim: 0.55 });
  return m;
}

// a see-through wing: its picture carries how clear it is
export function clearWing(map, base = 0.3) {
  const m = new THREE.MeshStandardMaterial({ map, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.25, depthWrite: false });
  standOut(m, { base, rim: 0.4 });
  return m;
}
// `n` hairs standing out of the top of a round of radii `q` about `c`, swept back
export function hairs(R, c, q, n, hex, long = 0.12, thick = 0.01) {
  return Array.from({ length: n }, () => {
    const a = R() * 2 * Math.PI, h = 0.1 + R() * 0.9, w = Math.sqrt(1 - h * h), out = V(Math.cos(a) * w, h, Math.sin(a) * w), l = long * (0.7 + 0.6 * R()), at = V(c.x + out.x * q.x, c.y + out.y * q.y, c.z + out.z * q.z);
    return paintWithUV(rodGeo(at, at.clone().addScaledVector(V(out.x, out.y, out.z - 0.7).normalize(), l), thick, 0.0015, 3), hex);
  });
}
// a limb's colour in bands along x: from each [x, colour] on
export const banded = (geo, bands) => recolor(geo, (p, c) => { let h = bands[0][1]; for (const [x, hex] of bands) if (p.x >= x) h = hex; const k = Math.max(c.r, c.g, c.b); c.set(h).multiplyScalar(0.75 + 0.25 * k); });

// six jointed legs on one gait: LEGS a row a pair, front to back: hip (x, y, z), standing foot (rx, rz), thigh and shin with their lengths
export function sixLegs(body, LEGS, mat, gait) {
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
export function feelers(body, make, mat, x, y, z) {
  return [-1, 1].map((s) => {
    const p = new THREE.Group();
    p.position.set(s * x, y, z); p.add(new THREE.Mesh(make(s), mat)); body.add(p);
    return { p, s, x: { x: 0, v: 0 }, y: { x: 0, v: 0 } };
  });
}
export const calmFeelers = (list) => { for (const a of list) { a.x.x = a.x.v = a.y.x = a.y.v = 0; a.p.rotation.set(0, 0, 0); } };
