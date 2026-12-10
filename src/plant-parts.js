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
  const COLS = [-1, -0.5, 0, 0.5, 1], ph = seed * 7.3;
  return leafGrid(5, COLS, (u, v) => {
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
  const RINGS = 2, SEG = 12, pos = [], col = [], idx = [], base = new THREE.Color(tint), c = new THREE.Color();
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
export function tube(points, radius, colour, sides = 5) {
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
  solid.push(tube(curve.getPoints(Math.max(6, points.length * 2)), (t) => radius * (1.15 - 0.5 * t), () => stem, 4));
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
    solid.push(tube([p.clone(), tip.clone().addScaledVector(UP, s * 0.05)], () => radius * 0.7, () => stem, 3));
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
export const lathe = (pts, color, seg = 20) => clean(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), color);

// merge geometries that came from this file (all indexed, position/normal/color)
export function mergeParts(list) {
  const out = mergeGeos(list);   // all indexed (position, normal, colour, ambient): the vertices stay shared
  list.forEach((g) => g.dispose());
  return out;
}
// one leaf: base at the origin, tip along +y, the face up +z. len x wid metres; droop bends the tip down, cup lifts the edges
export function ficusLeaf(len, wid, droop, cup, tint) {
  const ROWS = 6, COLS = [-1, -0.45, 0, 0.45, 1];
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
  const sau = lathe([[0, 0], [0.19, 0], [0.205, 0.004], [0.232, 0.018], [0.238, 0.03], [0.232, 0.032], [0.226, 0.026], [0.2, 0.014], [0, 0.014]].map(S), colors.saucer, 20);
  const POT = [[0, 0], [0.108, 0], [0.12, 0.008], [0.122, 0.016], [0.142, 0.05], [0.168, 0.12], [0.184, 0.2], [0.19, 0.25], [0.196, 0.268],
    [0.2, 0.276], [0.196, 0.284], [0.188, 0.286], [0.181, 0.282], [0.178, 0.272], [0.176, 0.24], [0.172, 0.2], [0, 0.2]];
  geos.push(vary(sau, colors.saucer, false), vary(lathe(POT.map(S), colors.pot, 20).translate(0, lift * ky, 0), colors.pot, true));
  const soilY = (lift + 0.236) * ky;
  geos.push(lathe([[0, soilY + 0.012], [0.05, soilY + 0.01], [0.1, soilY + 0.005], [0.175, soilY - 0.002], [0.175, soilY - 0.05], [0, soilY - 0.05]].map(([r, y]) => [r * kx, y]), colors.soil, 16));
  for (let i = 0; i < 8; i++) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd()) * 0.16 * kx;
    const chip = new THREE.IcosahedronGeometry(rr(0.009, 0.017) * kx, 0);
    chip.scale(1, 0.45, rr(0.7, 1.3)).rotateY(rnd() * 6.283).translate(Math.cos(a) * d, soilY + 0.012 * (1 - d / (0.2 * kx)) + 0.002, Math.sin(a) * d);
    geos.push(clean(chip, ['#4a3626', '#5b4330', '#3b2b1f', '#6a5139'][i % 4]));
  }
  geos.forEach((g) => { g.userData.rigid = true; });   // the pot, saucer, soil and chips never sway (set-dressing.js plantMeshes)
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
    const pts = [], N = 14;
    for (let i = 0; i < N; i++) pts.push(at(i / (N - 1)));
    solid.push(tube(pts, (t) => {
      let r = 0.0155 - 0.007 * t;
      for (const nt of nodes) r += 0.0035 * Math.exp(-Math.pow((t - nt) / 0.012, 2));   // a ridge at each leaf scar
      return r;
    }, (t) => new THREE.Color('#6e5b40').lerp(new THREE.Color('#6f8244'), smooth(0.35, 0.95, t)), 5));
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
      solid.push(tube([p, tip], (u) => 0.0055 - 0.002 * u, () => '#7a5a3c', 4));
      const tint = new THREE.Color('#123d1b').lerp(new THREE.Color('#2f6a2a'), smooth(0.5, 1, f) * 0.7).offsetHSL(rr(-0.012, 0.012), 0, rr(-0.025, 0.03));
      const g = ficusLeaf(len, wid, rr(0.18, 0.34) * (1 - 0.5 * f), rr(0.16, 0.3), tint);
      m.makeBasis(xAxis, yAxis, zAxis).setPosition(tip);
      g.applyMatrix4(m);
      leaves.push(clean(g));
    });
    // the growing tip: a red sheath wrapped round the next leaf, and one small leaf just opening
    const top = at(1), tt = at(0.985), dir = top.clone().sub(tt).normalize();
    const sheath = tube([top.clone().addScaledVector(dir, -0.005), top.clone().addScaledVector(dir, 0.03), top.clone().addScaledVector(dir, 0.075).add(new THREE.Vector3(0.006, 0, 0)), top.clone().addScaledVector(dir, 0.115).add(new THREE.Vector3(0.012, 0, 0.004))],
      (t) => 0.0125 * (1 - t) ** 0.7 + 0.0008, (t) => new THREE.Color('#7e2430').lerp(new THREE.Color('#b44a45'), t), 5);
    solid.push(sheath);
  }
  return { solid, leaf: leaves };
}



// One Monstera leaf: the notch where the stalk joins at the origin, the tip along +y, the face up +z. len x wid metres.
// A heart outline with `splits` slanted cuts a side that run in from the edge toward the midrib (the leaf is narrower at each cut and its
// rows line up on them, so the cuts are clean notches, not steps) and, on a big leaf, a few holes beside the midrib (a quad left out).
// The sides droop and ripple; the colour runs darker at the edge and lighter along the midrib and the ribs between the cuts.
export function monsteraLeaf(len, wid, { half = 4, splits = 4, holes = true, tint = '#1d4f25', droop = 0.25, seed = 1 } = {}) {
  const { rnd, rr } = rng(seed * 977 + 13), ph = rr(0, 6.28), W = 2 * half + 1;
  const base = new THREE.Color(tint), rib = new THREE.Color(tint).lerp(new THREE.Color('#9fc468'), 0.5), c = new THREE.Color();
  const u0 = 0.3, gap = splits > 3 ? 0.17 : 0.22, ws = 0.05;
  const us = splits ? [0, 0.09, 0.19] : [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.84, 0.94, 1], lobeRows = [];
  for (let k = 0; k < splits; k++) {
    const ck = u0 + gap * k;
    us.push(ck - ws * 0.7, ck, ck + ws * 0.7);
    if (k < splits - 1) { lobeRows.push(us.length); us.push(ck + gap * 0.55); }
  }
  if (splits) us.push(u0 + gap * (splits - 1) + 0.12, 0.96, 1);
  const cuts = (u) => { let m = 0; for (let k = 0; k < splits; k++) m = Math.max(m, 1 - smooth(0.4, 1, Math.abs(u - (u0 + gap * k)) / (ws * 0.7))); return m; };
  const pos = [], col = [], idx = [], R = us.length - 1;
  for (let r = 0; r <= R; r++) for (let k = 0; k < W; k++) {
    const u = us[r], v = (k - half) / half, av = Math.abs(v), t = 0.1 + 0.9 * u;
    const hw = (wid / 2) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.62))), 0.75) * (u > 0.96 ? 0.35 : 1);
    const cut = cuts(u) * smooth(0.2, 1, av) * 0.72;   // how far in from the edge the cut reaches at this distance from the midrib
    const lobe = 0.2 * len * Math.pow(av, 1.3) * (1 - smooth(0, 0.45, u));
    const x = v * hw * (1 - cut), y = u * len - lobe + 0.03 * len * av * u - (splits ? 0.1 * len * av * (1 - smooth(0.85, 1, u)) * smooth(0.12, 0.3, u) : 0);
    const z = -droop * u * u * len - 0.1 * wid * Math.pow(av, 1.7) * smooth(0.05, 0.4, u) + 0.006 * Math.sin(u * 9 + av * 4 + ph) * av + 0.004 * Math.exp(-Math.pow(v / 0.13, 2)) * (1 - smooth(0.7, 1, u));
    pos.push(x, y, z);
    let rb = Math.exp(-Math.pow(v / 0.1, 2)) * 0.85 * (1 - smooth(0.7, 1, u));
    for (const lr of lobeRows) rb = Math.max(rb, Math.exp(-Math.pow((u - us[lr] + 0.1 * av) / 0.025, 2)) * 0.4 * smooth(0.1, 0.4, av));
    c.copy(base).lerp(rib, rb).multiplyScalar(0.8 + 0.3 * (1 - av) * (1 - 0.4 * u) + 0.1 * Math.sin(ph + u * 5 + v * 2));
    col.push(c.r, c.g, c.b);
  }
  for (let r = 0; r < R; r++) for (let k = 0; k < W - 1; k++) {
    const av = Math.abs((k + 0.5 - half) / half);
    if (holes && lobeRows.includes(r + 1) && av > 0.4 && av < 0.6 && rnd() < 0.85) continue;   // a hole between two cuts
    const a = r * W + k, b = a + 1, d = a + W, e = d + 1;
    idx.push(a, b, d, b, e, d);
  }
  return finish(pos, col, idx);
}

// The big Monstera deliciosa in its white planter, as the room's prop (1.1 m at the layout's half scale): a moss pole with the climbing stem along it,
// shorter shoots from the soil, aerial roots, and leaves of every age on long curved stalks: big cut ones low, smaller ones up, a new one still rolled.
export function monsteraParts(seed = 20261210) {
  const { rnd, rr } = rng(seed), solid = [], leaves = [];
  const { geos, soilY } = potSet(1.4, 1.45, { pot: '#ebe7dd', saucer: '#d9d4c8', soil: '#2a2119' }, seed);
  solid.push(...geos);
  const V = (x, y, z) => new THREE.Vector3(x, y, z), UP3 = V(0, 1, 0), mossC = new THREE.Color();
  // the moss pole
  const pole = tube(Array.from({ length: 10 }, (_, i) => V(0, soilY - 0.06 + (1.95 * i) / 9, 0)), (t, i) => 0.036 + 0.005 * Math.sin(i * 2.3) - 0.01 * smooth(0.9, 1, t),
    (t) => mossC.set('#51602f').offsetHSL(0.02 * Math.sin(t * 70), 0.05 * Math.sin(t * 41), 0.05 * Math.sin(t * 93)).getStyle(), 8);
  pole.userData.rigid = true; solid.push(pole);
  const stems = [   // [point at t, nodes, leaf size scale, first petiole length]
    { at: (t) => V(0.075 * Math.cos(0.4 + t * 1.5), soilY + 1.85 * t, 0.075 * Math.sin(0.4 + t * 1.5)), n: 11, t0: 0.1, r: 0.021, size: 1, phase: 0.3 },
    { at: (t) => V(0.04 + 0.08 * t, soilY + 1.15 * t, -0.03 + 0.05 * t * t), n: 5, t0: 0.3, r: 0.015, size: 0.95, phase: 2.2 },
    { at: (t) => V(-0.04 - 0.1 * t, soilY + 1.0 * t, 0.04 + 0.06 * t), n: 4, t0: 0.34, r: 0.014, size: 0.9, phase: 4.0 },
    { at: (t) => V(0.0 + 0.03 * t, soilY + 0.8 * t, 0.06 + 0.1 * t * t), n: 3, t0: 0.4, r: 0.012, size: 0.85, phase: 5.2 },
  ];
  const GOLD = 2.39996, tint = new THREE.Color(), out = V(0, 0, 0), dir = V(0, 0, 0);
  let seedN = 1, mainTop = null;
  for (const st of stems) {
    const pts = Array.from({ length: 9 }, (_, i) => st.at(i / 8)), nodes = [];
    for (let i = 0; i < st.n; i++) nodes.push(st.t0 + ((1 - st.t0) * i) / (st.n - 1 || 1) * 0.97);
    solid.push(tube(pts, (t) => { let r = st.r * (1 - 0.35 * t); for (const nt of nodes) r += 0.005 * Math.exp(-Math.pow((t - nt) / 0.02, 2)); return r; },
      (t) => new THREE.Color('#5d7a3a').lerp(new THREE.Color('#7a6a45'), 1 - smooth(0.1, 0.6, t)), 4));
    nodes.forEach((t, i) => {
      const p = st.at(t), a = st.phase + i * GOLD + rr(-0.25, 0.25), f = t, top = i === st.n - 1 && st === stems[0];
      out.set(Math.cos(a), 0, Math.sin(a)); out.x *= out.x > 0 ? 0.2 : 0.6; out.z *= out.z < 0 ? 0.3 : 0.5;   // the room's shelf is on the +x side, the wall on -z: lean the other way
      if (top) {   // the newest leaf, still rolled up like a green cigar, with its sheath
        mainTop = p;
        solid.push(tube([p.clone(), p.clone().addScaledVector(UP3, 0.08).addScaledVector(out, 0.015), p.clone().addScaledVector(UP3, 0.17).addScaledVector(out, 0.04), p.clone().addScaledVector(UP3, 0.26).addScaledVector(out, 0.05)],
          (u) => 0.02 * Math.pow(1 - u, 0.55) + 0.002, (u) => new THREE.Color('#9db85e').lerp(new THREE.Color('#d6e29a'), u), 6));
        return;
      }
      const lowF = 1 - smooth(0.3, 1, f), len = (0.2 + 0.3 * lowF + (st.size - 1) * 0.08) * rr(0.86, 1.12), wid = len * rr(1.08, 1.22);
      const L = (0.1 + 0.14 * lowF) * rr(0.85, 1.2);
      const pet = [p.clone(), p.clone().addScaledVector(out, 0.3 * L).addScaledVector(UP3, 0.4 * L), p.clone().addScaledVector(out, 0.75 * L).addScaledVector(UP3, 0.65 * L), p.clone().addScaledVector(out, L).addScaledVector(UP3, 0.58 * L)];
      const curve = new THREE.CatmullRomCurve3(pet), tip = pet[3];
      const pr = 0.006 + 0.004 * lowF;
      solid.push(tube(curve.getPoints(4), (u) => pr * (1.1 - 0.5 * u), () => '#5f8040', 4));
      const young = f > 0.82, pitch = young ? rr(0.3, 0.8) : rr(-0.35, 0.15);
      dir.copy(out).multiplyScalar(Math.cos(pitch)).addScaledVector(UP3, Math.sin(pitch));
      tint.set('#1b4d24').lerp(new THREE.Color('#4e8f33'), young ? 0.75 : smooth(0.5, 1, f) * 0.55).offsetHSL(rr(-0.012, 0.012), 0, rr(-0.03, 0.025));
      const big = len > 0.4, mid = len > 0.26;
      const lg = monsteraLeaf(len, wid, { half: 3, splits: big ? 4 : mid ? 3 : 0, holes: big, tint: tint.getStyle(), droop: rr(0.08, 0.2) * (young ? 0.5 : 1), seed: seedN++ });
      leaves.push(clean(placeLeaf(lg, tip, dir, UP3, rr(-0.3, 0.3))));
    });
  }
  // aerial roots: brown cords off the climbing stem, looping out and hanging, some reaching the soil
  [[0.34, 0.5, 0.15, true], [0.48, 3.4, 0.2, false], [0.6, 1.9, 0.12, false], [0.78, 5.0, 0.22, false], [0.24, 2.6, 0.1, true]].forEach(([t, a, reach, ground], i) => {
    const p = stems[0].at(t), ox = Math.cos(a), oz = Math.sin(a), drop = ground ? p.y - soilY - 0.01 : rr(0.3, 0.55);
    const pts = [p.clone(), V(p.x + ox * reach * 0.6, p.y + 0.015, p.z + oz * reach * 0.6), V(p.x + ox * reach, p.y - drop * 0.25, p.z + oz * reach), V(p.x + ox * reach * 1.05, p.y - drop * 0.65, p.z + oz * reach * 1.05), V(p.x + ox * reach * 0.95, p.y - drop, p.z + oz * reach * 0.95)];
    solid.push(tube(new THREE.CatmullRomCurve3(pts).getPoints(7), (u) => 0.006 - 0.0025 * u, (u) => new THREE.Color('#7b5b3b').lerp(new THREE.Color('#b08a5c'), u * 0.4 + 0.1 * i), 4));
  });
  void mainTop; void rnd;
  return { solid, leaf: leaves };
}
