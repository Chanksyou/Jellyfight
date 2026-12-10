// Shared plant geometry: the pieces a real-looking houseplant is built from (a heart-shaped pothos leaf, a round peltate
// Pilea leaf, a vine of leaves on a stem). Used by set-dressing.js (the apartment's replaced plants) and tools/props-export.js
// (the prop library), so every plant is drawn from the same parts. All geometry here is indexed with position, normal and a
// per-vertex colour only, ready to merge into one solid mesh and one (double-sided) leaf mesh.
import * as THREE from 'three';
import { mergeGeometries as mergeGeos } from 'three/addons/utils/BufferGeometryUtils.js';

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// a small seeded random, so a plant is the same every load
export function rng(seed) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { rnd: next, rr: (a, b) => a + (b - a) * next() };
}

export function finish(positions, colors, indices) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// A grid of rows x cols quads over a leaf, shaped by fn(u, v) -> [x, y, z, shade, yellow]: u runs base to tip, v from edge to edge (-1..1).
// shade darkens the colour, yellow (0..1) blends toward the variegation colour.
function leafGrid(rows, cols, fn, tint, variegation) {
  const pos = [], col = [], idx = [], base = new THREE.Color(tint), pale = new THREE.Color(variegation || tint), c = new THREE.Color();
  for (let r = 0; r <= rows; r++) for (let k = 0; k < cols.length; k++) {
    const [x, y, z, shade, yellow] = fn(r / rows, cols[k]);
    pos.push(x, y, z);
    c.copy(base).lerp(pale, yellow).multiplyScalar(shade);
    col.push(c.r, c.g, c.b);
  }
  const W = cols.length;
  for (let r = 0; r < rows; r++) for (let k = 0; k < W - 1; k++) {
    const a = r * W + k, b = a + 1, d = a + W, e = d + 1;
    idx.push(a, b, d, b, e, d);
  }
  return finish(pos, col, idx);
}

// A pothos leaf: heart-shaped, the notch at the stalk (the origin), the point up +y, the face up +z. variegation (a hex) paints cream-gold splashes.
export function heartLeaf(len, wid, cup, droop, tint, variegation, seed = 1) {
  const COLS = [-1, -0.6, -0.25, 0, 0.25, 0.6, 1], ph = seed * 7.3;
  return leafGrid(7, COLS, (u, v) => {
    const t = 0.1 + 0.9 * u;
    const half = (wid / 2) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.62))), 0.75) * (u < 0.04 ? 0.8 : 1) * (u > 0.96 ? 0.35 : 1);
    const lobe = 0.2 * len * Math.pow(Math.abs(v), 1.4) * (1 - smooth(0, 0.42, u));   // the two rounded lobes hang below the notch
    const x = v * half, y = u * len - lobe + 0.03 * len * Math.abs(v) * u;
    const rib = 0.0025 * Math.exp(-Math.pow(v / 0.2, 2)) * (1 - smooth(0.6, 1, u));
    const z = cup * Math.abs(v) * half * 1.1 - droop * u * u * len + rib;
    const splash = Math.max(0, Math.sin(x * 160 + ph) * Math.sin(y * 130 + ph * 1.7) + 0.35 * Math.sin((x + y) * 90));
    const yellow = variegation ? Math.min(1, splash * 0.9) * smooth(0.05, 0.4, Math.abs(v) + u * 0.4) : 0;
    return [x, y, z, 0.8 + 0.25 * (1 - Math.abs(v)) * (1 - u * 0.5), yellow];
  }, tint, variegation);
}

// A Pilea leaf: a round coin, cupped a little, with a dimple where the stalk joins its underside (peltate), at the origin, face up +z.
export function coinLeaf(radius, cup, tint, seed = 1) {
  const RINGS = 4, SEG = 14, pos = [], col = [], idx = [], base = new THREE.Color(tint), c = new THREE.Color();
  for (let r = 0; r <= RINGS; r++) for (let s = 0; s < (r ? SEG : 1); s++) {
    const f = r / RINGS, a = (s / SEG) * Math.PI * 2 + seed, ra = radius * f * (1 + 0.035 * Math.sin(a * 5 + seed));   // a slightly wavy edge
    const z = cup * radius * f * f - 0.0025 * Math.exp(-Math.pow(f / 0.25, 2)) + 0.0012 * Math.sin(a * 7) * f;
    pos.push(Math.cos(a) * ra, Math.sin(a) * ra, z);
    c.copy(base).multiplyScalar(0.78 + 0.3 * (1 - f) + 0.06 * Math.cos(a * 7) * f);   // pale veins fan from the middle
    col.push(c.r, c.g, c.b);
  }
  for (let s = 0; s < SEG; s++) idx.push(0, 1 + s, 1 + (s + 1) % SEG);
  for (let r = 1; r < RINGS; r++) for (let s = 0; s < SEG; s++) {
    const a = 1 + (r - 1) * SEG + s, b = 1 + (r - 1) * SEG + (s + 1) % SEG, d = a + SEG, e = b + SEG;
    idx.push(a, d, b, b, d, e);
  }
  return finish(pos, col, idx);
}

// A tube along points; radius(t, i) and colour(t) along it.
export function tube(points, radius, colour, sides = 6) {
  const n = points.length, pos = [], col = [], idx = [], c = new THREE.Color();
  const T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < n; i++) {
    T.copy(points[Math.min(n - 1, i + 1)]).sub(points[Math.max(0, i - 1)]).normalize();
    A.crossVectors(Math.abs(T.y) > 0.95 ? side : up, T).normalize();
    B.crossVectors(T, A);
    const r = radius(i / (n - 1), i);
    c.set(colour(i / (n - 1)));
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2, ca = Math.cos(a) * r, sa = Math.sin(a) * r;
      pos.push(points[i].x + A.x * ca + B.x * sa, points[i].y + A.y * ca + B.y * sa, points[i].z + A.z * ca + B.z * sa);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) {
    const a = i * sides + s, b = i * sides + (s + 1) % sides, d = a + sides, e = b + sides;
    idx.push(a, d, b, b, d, e);
  }
  return finish(pos, col, idx);
}

// put a leaf geometry (base at the origin, tip +y, face +z) at pos, its tip along dir, its face as near `up` as it can be
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
export function placeLeaf(geo, pos, dir, face = UP, roll = 0) {
  _y.copy(dir).normalize();
  _z.copy(face).addScaledVector(_y, -face.dot(_y));
  if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1).addScaledVector(_y, -_y.z);
  _z.normalize().applyAxisAngle(_y, roll);
  _x.crossVectors(_y, _z);
  _m.makeBasis(_x, _y, _z).setPosition(pos);
  return geo.applyMatrix4(_m);
}

// A trailing vine: a thin stem along `points` with a heart leaf on a short stalk at each of `count` places, alternating sides,
// largest near the start and smaller toward the growing tip. Leaves hang off the vine (their tips lean down), never across it.
// Returns { solid: [geometries], leaf: [geometries] }.
export function pothosVine(points, { count = 8, size = 0.06, tint = '#3d7a2e', variegation = '#d8cf62', stem = '#5d8a3a', radius = 0.0022, seed = 1 } = {}) {
  const { rnd, rr } = rng(seed), curve = new THREE.CatmullRomCurve3(points), solid = [], leaf = [];
  solid.push(tube(curve.getPoints(Math.max(8, points.length * 3)), (t) => radius * (1.15 - 0.5 * t), () => stem, 5));
  const p = new THREE.Vector3(), tan = new THREE.Vector3(), out = new THREE.Vector3(), dir = new THREE.Vector3(), tip = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const t = (i + 0.7) / (count + 0.4), s = size * (1.1 - 0.5 * t) * rr(0.85, 1.15);
    curve.getPoint(t, p); curve.getTangent(t, tan);
    const sideSign = i % 2 ? 1 : -1;
    out.crossVectors(tan, UP);
    if (out.lengthSq() < 1e-4) out.set(1, 0, 0);
    out.normalize().multiplyScalar(sideSign);
    dir.copy(out).multiplyScalar(0.8).addScaledVector(tan, 0.25).add(new THREE.Vector3(0, rr(-0.55, -0.1), 0)).normalize();
    tip.copy(p).addScaledVector(dir, s * 0.35);
    solid.push(tube([p.clone(), tip.clone().addScaledVector(UP, s * 0.05)], () => radius * 0.7, () => stem, 4));
    const g = heartLeaf(s, s * 0.85, rr(0.15, 0.3), rr(0.1, 0.3), new THREE.Color(tint).offsetHSL(rr(-0.015, 0.015), 0, rr(-0.03, 0.04)), variegation, seed + i);
    leaf.push(placeLeaf(g, tip, dir, UP, rr(-0.35, 0.35)));
  }
  return { solid, leaf };
}

// strip a geometry to position, normal and colour (painted one colour if it has none), indexed: what merges with the rest
export function clean(geo, color) {
  for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'color') geo.deleteAttribute(n);
  if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
  if (!geo.attributes.color) {
    const c = new THREE.Color(color), a = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  return geo;
}
export const lathe = (pts, color, seg = 32) => clean(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), color);

// merge geometries that came from this file (all indexed, position/normal/color)
export function mergeParts(list) {
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = mergeGeos(geos);
  list.forEach((g, i) => { if (geos[i] !== g) geos[i].dispose(); g.dispose(); });
  return out;
}
// one leaf: base at the origin, tip along +y, the face up +z. len x wid metres; droop bends the tip down, cup lifts the edges
export function ficusLeaf(len, wid, droop, cup, tint) {
  const ROWS = 8, COLS = [-1, -0.55, -0.15, 0, 0.15, 0.55, 1];
  const pos = [], col = [], idx = [], c = new THREE.Color();
  const body = new THREE.Color(tint), vein = new THREE.Color(tint).lerp(new THREE.Color('#a9c77a'), 0.55);
  for (let r = 0; r <= ROWS; r++) {
    const u = r / ROWS;
    const half = (wid / 2) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.8))), 0.7 + 0.5 * smooth(0.4, 0.95, u)) * (u > 0.97 ? 0.4 : 1);
    for (const v of COLS) {
      const bend = droop * u * u * len;
      const rib = 0.0045 * Math.exp(-Math.pow(v / 0.17, 2)) * smooth(0, 0.15, u) * (1 - smooth(0.7, 1, u));
      const x = v * half;
      const y = u * len * Math.cos(droop * u * 1.2) + Math.abs(v) * half * 0.12 * u;   // the edges trail a little behind the midrib
      const z = -bend + cup * Math.abs(v) * half * 1.2 + rib + cup * v * v * wid * 0.12;
      pos.push(x, y, z);
      c.copy(body).lerp(vein, Math.exp(-Math.pow(v / 0.14, 2)) * 0.9 * (1 - smooth(0.6, 1, u)));
      c.multiplyScalar(0.82 + 0.28 * (1 - u) * 0.5 + 0.12 * (1 - Math.abs(v)));   // darker out to the tip and edge
      col.push(c.r, c.g, c.b);
    }
  }
  const W = COLS.length;
  for (let r = 0; r < ROWS; r++) for (let k = 0; k < W - 1; k++) {
    const a = r * W + k, b = a + 1, d = a + W, e = d + 1;
    idx.push(a, b, d, b, e, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}


// A glazed or matte ceramic pot on a saucer with soil and bark chips, drawn as one set of geometries: a rolled rim, a belly, a foot ring.
// kx scales the radii and ky the heights of the 20 cm pot this was drawn as; colours are the pot's, the saucer's and the soil's.
// Each colour varies a little round the pot and down it, so the clay is not one flat tint. Returns { geos, soilY }.
export function potSet(kx, ky, colors, seed = 3) {
  const { rnd, rr } = rng(seed), lift = 0.014;
  const S = ([r, y]) => [r * kx, y * ky];
  const vary = (g, hex, ring) => {   // per-vertex colour: darker toward the foot, a lighter worn rim, a slow wobble round it
    const pos = g.attributes.position, base = new THREE.Color(hex), c = new THREE.Color(), col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / (0.3 * ky), a = Math.atan2(pos.getZ(i), pos.getX(i));
      c.copy(base).multiplyScalar(0.86 + 0.14 * smooth(0, 0.6, y) + 0.05 * Math.sin(a * 3 + y * 5) + (ring && y > 0.92 ? 0.06 : 0));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const geos = [];
  const sau = lathe([[0, 0], [0.19, 0], [0.205, 0.004], [0.232, 0.018], [0.238, 0.03], [0.232, 0.032], [0.226, 0.026], [0.2, 0.014], [0, 0.014]].map(S), colors.saucer, 36);
  const POT = [[0, 0], [0.108, 0], [0.12, 0.008], [0.122, 0.016], [0.142, 0.05], [0.168, 0.12], [0.184, 0.2], [0.19, 0.25], [0.196, 0.268],
    [0.2, 0.276], [0.196, 0.284], [0.188, 0.286], [0.181, 0.282], [0.178, 0.272], [0.176, 0.24], [0.172, 0.2], [0, 0.2]];
  geos.push(vary(sau, colors.saucer, false), vary(lathe(POT.map(S), colors.pot, 36).translate(0, lift * ky, 0), colors.pot, true));
  const soilY = (lift + 0.236) * ky;
  geos.push(lathe([[0, soilY + 0.012], [0.05, soilY + 0.01], [0.1, soilY + 0.005], [0.175, soilY - 0.002], [0.175, soilY - 0.05], [0, soilY - 0.05]].map(([r, y]) => [r * kx, y]), colors.soil, 28));
  for (let i = 0; i < 16; i++) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd()) * 0.16 * kx;
    const chip = new THREE.IcosahedronGeometry(rr(0.009, 0.017) * kx, 0);
    chip.scale(1, 0.45, rr(0.7, 1.3)).rotateY(rnd() * 6.283).translate(Math.cos(a) * d, soilY + 0.012 * (1 - d / (0.2 * kx)) + 0.002, Math.sin(a) * d);
    geos.push(clean(chip.toNonIndexed(), ['#4a3626', '#5b4330', '#3b2b1f', '#6a5139'][i % 4]));
  }
  return { geos, soilY };
}


export function rubberPlantParts(seed = 20260918) {
  const { rnd, rr } = rng(seed);
  const solid = [], leaves = [], m = new THREE.Matrix4();
  const { geos, soilY } = potSet(1, 1, { pot: '#ded9ce', saucer: '#cfc9bd', soil: '#2d231b' }, seed);
  solid.push(...geos);
  // three stems that lean apart; leaves climb each one in a spiral
  const stems = [
    { lean: [0.04, -0.02], h: 0.6, bow: [0.06, 0.02], phase: 0 },
    { lean: [-0.1, 0.07], h: 0.74, bow: [-0.05, 0.05], phase: 2.1 },
    { lean: [0.09, 0.1], h: 0.5, bow: [0.04, 0.06], phase: 4.2 },
  ];
  const yAxis = new THREE.Vector3(), zAxis = new THREE.Vector3(), xAxis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const GOLD = Math.PI * (3 - Math.sqrt(5));
  for (const st of stems) {
    const base = new THREE.Vector3(rr(-0.025, 0.025), soilY, rr(-0.025, 0.025));
    const at = (t) => new THREE.Vector3(base.x + st.lean[0] * t + st.bow[0] * Math.sin(t * Math.PI) * 0.6, base.y + st.h * t, base.z + st.lean[1] * t + st.bow[1] * Math.sin(t * Math.PI) * 0.6);
    const nodes = [];
    const NL = 11;
    for (let i = 0; i < NL; i++) nodes.push(0.22 + (0.78 * i) / (NL - 1) + rr(-0.02, 0.02));
    const pts = [], N = 22;
    for (let i = 0; i < N; i++) pts.push(at(i / (N - 1)));
    solid.push(tube(pts, (t) => {
      let r = 0.0155 - 0.007 * t;
      for (const nt of nodes) r += 0.0035 * Math.exp(-Math.pow((t - nt) / 0.012, 2));   // a ridge at each leaf scar
      return r;
    }, (t) => new THREE.Color('#6e5b40').lerp(new THREE.Color('#6f8244'), smooth(0.35, 0.95, t)), 8));
    // leaves, big and low, small and upright toward the tip
    nodes.forEach((t, i) => {
      const f = t, size = 1.1 - 0.6 * smooth(0.3, 1, f) + rr(-0.08, 0.08);
      const len = 0.27 * size, wid = 0.185 * size;
      const a = st.phase + i * GOLD + rr(-0.2, 0.2);
      const pitch = THREE.MathUtils.lerp(-0.05, 0.75, smooth(0.4, 1, f)) + rr(-0.15, 0.15);
      yAxis.set(Math.sin(a) * Math.cos(pitch), Math.sin(pitch), Math.cos(a) * Math.cos(pitch));
      zAxis.copy(up).addScaledVector(yAxis, -up.dot(yAxis)).normalize().applyAxisAngle(yAxis, rr(-0.25, 0.25));
      xAxis.crossVectors(yAxis, zAxis);
      const p = at(t), pet = 0.03;
      const tip = p.clone().addScaledVector(yAxis, pet).addScaledVector(zAxis, 0.004);
      solid.push(tube([p, p.clone().lerp(tip, 0.5).addScaledVector(zAxis, 0.004), tip], (u) => 0.0055 - 0.002 * u, () => '#7a5a3c', 5));
      const tint = new THREE.Color('#123d1b').lerp(new THREE.Color('#2f6a2a'), smooth(0.5, 1, f) * 0.7).offsetHSL(rr(-0.012, 0.012), 0, rr(-0.025, 0.03));
      const g = ficusLeaf(len, wid, rr(0.18, 0.34) * (1 - 0.5 * f), rr(0.16, 0.3), tint);
      m.makeBasis(xAxis, yAxis, zAxis).setPosition(tip);
      g.applyMatrix4(m);
      leaves.push(clean(g));
    });
    // the growing tip: a red sheath wrapped round the next leaf, and one small leaf just opening
    const top = at(1), tt = at(0.985), dir = top.clone().sub(tt).normalize();
    const sheath = tube([top.clone().addScaledVector(dir, -0.005), top.clone().addScaledVector(dir, 0.03), top.clone().addScaledVector(dir, 0.075).add(new THREE.Vector3(0.006, 0, 0)), top.clone().addScaledVector(dir, 0.115).add(new THREE.Vector3(0.012, 0, 0.004))],
      (t) => 0.0125 * (1 - t) ** 0.7 + 0.0008, (t) => new THREE.Color('#7e2430').lerp(new THREE.Color('#b44a45'), t), 7);
    solid.push(sheath);
  }
  return { solid, leaf: leaves };
}

