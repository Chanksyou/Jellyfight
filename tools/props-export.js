// Bakes the prop library (content/props.kdl) out of the apartment's own plant builders: each prop
// is built alone at the origin (pot on y=0), then its pieces are merged into at most two meshes,
// "solid" (pot, soil, stems) and "leaf" (the instanced foliage, double sided), coloured per vertex,
// so a prop costs two draw calls and a library of them one small file (assets/props.glb).
// Runs inside tools/apartment-source.html, whose builders (rubber, snake, monstera, pot, rosette …)
// are in the page's window.APT.kit; tools/props.mjs calls window.exportProps(specs).
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// source= in content/props.kdl names one of these. Each draws one plant at the origin, at the size
// it has in the living room (size=1 in the layout). The room has no builder for a spider plant, a
// loose aloe or a potted pothos (those hang from the ceiling or sit on shelves), so these three
// are drawn here from the same helpers.
const BUILD = (kit) => {
  const { rubber, snake, monstera, pot, rosette, bush, leaf, mat, V, E, rr, rnd } = kit;
  return {
    rubber: () => rubber(0, 0, 0, 1.7, mat.potGray),
    snake: () => snake(0, 0, 0, 1.3, mat.potGray),
    monstera: () => monstera(0, 0),
    aloe: () => {
      const top = pot(0, 0, 0, 0.1, 0.13, mat.potTerra);
      rosette(0, top, 0, 20, 0.34, 0.035, 'aloe', 0.2, 1.1);
    },
    pothos: () => {
      const top = pot(0, 0, 0, 0.12, 0.16, mat.potWhite);
      bush(0, top, 0, 0.13, 24, 'leafMid', null);
      for (let v = 0; v < 9; v++) {
        const a = (v / 9) * 6.28 + rr(-0.3, 0.3);
        let px = Math.cos(a) * 0.1, pz = Math.sin(a) * 0.1, py = top;
        for (let i = 0, n = 2 + (rnd() * 3 | 0); i < n; i++) {   // vines drape down the pot, never below its foot
          py -= 0.026; px += Math.cos(a) * 0.02; pz += Math.sin(a) * 0.02;
          leaf('oval', rnd() < 0.5 ? 'leafMid' : 'pothos', V(px, py, pz), E(rr(-1, 1), rnd() * 6.28, rr(-1, 1)), V(0.04, 0.007, 0.03), null);
        }
      }
    },
    spider: () => {
      const top = pot(0, 0, 0, 0.1, 0.14, mat.potWhite);
      rosette(0, top, 0, 34, 0.34, 0.016, 'leafLight', 0.5, 1.25, null);
      rosette(0, top, 0, 14, 0.3, 0.014, 'pothos', 0.9, 1.35, null);
    },
  };
};

// ---- the rubber plant, drawn here whole (not from the room's builder: that one is blobs on sticks) ----
// A Ficus elastica in a glazed pot on a saucer: woody stems with leaf scars and a red sheath on the growing tip,
// thick pointed oval leaves up a spiral, each cupped, drooping and with a raised pale midrib. Returns the two meshes'
// geometries (solid, leaf) coloured per vertex, like build() does, plus how glossy the leaf is.
const clean = (geo, color) => {
  for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'color') geo.deleteAttribute(n);
  if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
  if (!geo.attributes.color) {
    const c = new THREE.Color(color), a = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  return geo;
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lathe = (pts, color, seg = 40) => clean(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), color);

// one leaf: base at the origin, tip along +y, the face up +z. len x wid metres; droop bends the tip down, cup lifts the edges
function leafGeometry(len, wid, droop, cup, tint) {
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

// a tube along points with a radius at each, coloured by colour(t) along it
function tubeGeometry(points, radius, colour, sides = 7) {
  const n = points.length, pos = [], col = [], idx = [], c = new THREE.Color();
  const T = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    T.copy(points[Math.min(n - 1, i + 1)]).sub(points[Math.max(0, i - 1)]).normalize();
    A.crossVectors(Math.abs(T.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : up, T).normalize();
    B.crossVectors(T, A);
    const r = radius(i / (n - 1), i);
    c.set(colour(i / (n - 1)));
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      pos.push(points[i].x + (A.x * Math.cos(a) + B.x * Math.sin(a)) * r, points[i].y + (A.y * Math.cos(a) + B.y * Math.sin(a)) * r, points[i].z + (A.z * Math.cos(a) + B.z * Math.sin(a)) * r);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) {
    const a = i * sides + s, b = i * sides + (s + 1) % sides, d = a + sides, e = b + sides;
    idx.push(a, d, b, b, d, e);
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
function potSet(kx, ky, colors, kit) {
  const { rnd, rr } = kit, lift = 0.014;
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

function rubberPlant(kit) {
  const { rnd, rr } = kit;
  const solid = [], leaves = [], m = new THREE.Matrix4();
  const { geos, soilY } = potSet(1, 1, { pot: '#ded9ce', saucer: '#cfc9bd', soil: '#2d231b' }, kit);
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
    solid.push(tubeGeometry(pts, (t) => {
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
      solid.push(tubeGeometry([p, p.clone().lerp(tip, 0.5).addScaledVector(zAxis, 0.004), tip], (u) => 0.0055 - 0.002 * u, () => '#7a5a3c', 5));
      const tint = new THREE.Color('#123d1b').lerp(new THREE.Color('#2f6a2a'), smooth(0.5, 1, f) * 0.7).offsetHSL(rr(-0.012, 0.012), 0, rr(-0.025, 0.03));
      const g = leafGeometry(len, wid, rr(0.18, 0.34) * (1 - 0.5 * f), rr(0.16, 0.3), tint);
      m.makeBasis(xAxis, yAxis, zAxis).setPosition(tip);
      g.applyMatrix4(m);
      leaves.push(clean(g));
    });
    // the growing tip: a red sheath wrapped round the next leaf, and one small leaf just opening
    const top = at(1), tt = at(0.985), dir = top.clone().sub(tt).normalize();
    const sheath = tubeGeometry([top.clone().addScaledVector(dir, -0.005), top.clone().addScaledVector(dir, 0.03), top.clone().addScaledVector(dir, 0.075).add(new THREE.Vector3(0.006, 0, 0)), top.clone().addScaledVector(dir, 0.115).add(new THREE.Vector3(0.012, 0, 0.004))],
      (t) => 0.0125 * (1 - t) ** 0.7 + 0.0008, (t) => new THREE.Color('#7e2430').lerp(new THREE.Color('#b44a45'), t), 7);
    solid.push(sheath);
  }
  return { solid, leaf: leaves, leafRough: 0.3, solidRough: 0.6 };
}

// the apartment's leaves are 14x9 spheres: fine in a room of instances, too many triangles for one prop
const LOW_LEAF = new THREE.SphereGeometry(1, 8, 5);

// An imported model whose pot is a flat low-poly shell gets a drawn one: the model's own solid mesh (pot, saucer, soil) is dropped and
// potSet puts a pot in its place at the same foot, size and rim height, so the leaves still stand in it. file -> colours.
const REPOT = { 'tools/props-src/marble-snake.glb': { pot: '#b4694b', saucer: '#8e5439', soil: '#2d231b' } };
function repot(parts, colors, kit) {
  const v = new THREE.Vector3(), foot = new THREE.Vector3();
  let n = 0, rMax = 0, top = 0;
  for (const g of parts.solid) {   // the saucer's foot ring tells where the pot stands and how wide it is
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); top = Math.max(top, v.y); if (v.y < 0.005) { foot.add(v); n++; } }
  }
  foot.divideScalar(n);
  for (const g of parts.solid) {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); if (v.y < 0.005) rMax = Math.max(rMax, Math.hypot(v.x - foot.x, v.z - foot.z)); }
  }
  const kx = rMax / 0.238, ky = top / 0.286;   // the drawn pot's saucer is 0.238 wide, 0.286 tall
  const { geos } = potSet(kx, ky, colors, kit);
  parts.solid = geos.map((g) => g.translate(foot.x, 0, foot.z));
  parts.solidRough = 0.8;
}

const WHOLE = { rubberPlant };   // sources drawn whole here, with no room builder behind them

function build(source) {
  const kit = window.APT.kit, scene = window.APT.scene, { LEAF, GEO, buildLeaves } = kit;
  if (WHOLE[source]) { kit.seed(20260918); return WHOLE[source](kit); }
  const make = BUILD(kit)[source];
  if (!make) throw new Error(`props: no builder called "${source}" in tools/props-export.js`);
  const before = new Set(scene.children), saved = { ...LEAF }, oval = GEO.oval;
  for (const k in LEAF) delete LEAF[k];
  GEO.oval = LOW_LEAF;
  kit.seed(20260918);   // the same plant every bake
  try {
    make();
    buildLeaves();
  } finally {
    GEO.oval = oval;
    for (const k in LEAF) delete LEAF[k];
    Object.assign(LEAF, saved);
  }
  const made = scene.children.filter((o) => !before.has(o));
  scene.updateMatrixWorld(true);
  const parts = { solid: [], leaf: [] }, m4 = new THREE.Matrix4();
  const add = (kind, geo, matrix, color) => {
    const g = geo.clone();
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    g.applyMatrix4(matrix);
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    const rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) { rgb[i] = color.r; rgb[i + 1] = color.g; rgb[i + 2] = color.b; }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    parts[kind].push(g);
  };
  for (const o of made) o.traverse((m) => {
    if (m.isInstancedMesh) {
      for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, m4); add('leaf', m.geometry, m4.clone().premultiply(m.matrixWorld), m.material.color); }
    } else if (m.isMesh) add('solid', m.geometry, m.matrixWorld, m.material.color);
  });
  for (const o of made) scene.remove(o);
  return parts;
}

// file= in content/props.kdl: a model tools/prop-import.mjs made from a download (tools/props-src/),
// already two vertex-coloured meshes "solid" and "leaf" with its shading baked in. Its leaves may
// carry the one colour texture a prop is allowed; they then get a leaf material of their own.
async function load(file) {
  const { scene } = await new GLTFLoader().loadAsync('/' + file);
  scene.updateMatrixWorld(true);
  const rootUc = scene.userData?.usdcraft || scene.children.find((c) => c.userData?.usdcraft?.parts)?.userData.usdcraft || null;
  if (rootUc) {
    const items = [];
    scene.traverse((m) => {
      if (!m.isMesh) return;
      const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
      for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'color', ...(m.material.map ? ['uv'] : [])].includes(n)) g.deleteAttribute(n);
      const map = m.material.map || null;
      if (map) map.userData.mimeType = 'image/jpeg';
      items.push({ name: m.name, geo: g, map, usdcraft: m.userData?.usdcraft || rootUc.parts?.[m.name] || null });
    });
    return { usdcraft: rootUc, items };
  }
  const parts = { solid: [], leaf: [] };
  let map = null;
  scene.traverse((m) => {
    if (!m.isMesh) return;
    const kind = m.name.startsWith('leaf') ? 'leaf' : 'solid', g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'color', ...(kind === 'leaf' && m.material.map ? ['uv'] : [])].includes(n)) g.deleteAttribute(n);
    if (kind === 'leaf' && m.material.map) map = m.material.map;
    parts[kind].push(g);
  });
  if (map) map.userData.mimeType = 'image/jpeg';
  if (REPOT[file]) { window.APT.kit.seed(20260918); repot(parts, REPOT[file], window.APT.kit); }
  return { parts, map };
}

export async function exportProps(specs) {
  const solid = new THREE.MeshStandardMaterial({ name: 'prop-solid', vertexColors: true, roughness: 0.65, metalness: 0 });
  const softM = new THREE.MeshStandardMaterial({ name: 'prop-soft', vertexColors: true, roughness: 0.88, metalness: 0 });
  const clothM = new THREE.MeshStandardMaterial({ name: 'prop-cloth', vertexColors: true, roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
  const leafM = new THREE.MeshStandardMaterial({ name: 'prop-leaf', vertexColors: true, roughness: 0.5, metalness: 0, side: THREE.DoubleSide });
  const root = new THREE.Group();
  for (const { id, source, file } of specs) {
    const loaded = file ? await load(file) : { parts: build(source) }, g = new THREE.Group();
    g.name = id;
    if (loaded.usdcraft) {
      g.userData.usdcraft = loaded.usdcraft;
      for (const it of loaded.items) {
        const kind = it.usdcraft?.kind || it.name;
        const baseMat = kind === 'cloth' ? clothM : kind === 'soft' ? softM : solid;
        const material = it.map ? new THREE.MeshStandardMaterial({ name: `${id}-${it.name}`, map: it.map, vertexColors: true, roughness: baseMat.roughness, metalness: 0, side: baseMat.side }) : baseMat;
        const mesh = new THREE.Mesh(it.geo, material);
        mesh.name = `${id}-${it.name}`;
        if (it.usdcraft) mesh.userData.usdcraft = it.usdcraft;
        g.add(mesh);
      }
      root.add(g);
      continue;
    }
    const { parts, map } = loaded;
    const leafGloss = parts.leafRough != null && new THREE.MeshStandardMaterial({ name: id + '-leaf', vertexColors: true, roughness: parts.leafRough, metalness: 0, side: THREE.DoubleSide });
    const solidOwn = parts.solidRough != null && new THREE.MeshStandardMaterial({ name: id + '-solid', vertexColors: true, roughness: parts.solidRough, metalness: 0 });
    const leafOwn = map && new THREE.MeshStandardMaterial({ name: id + '-leaf', map, vertexColors: true, roughness: 0.45, metalness: 0, side: THREE.DoubleSide });
    for (const [kind, material] of [['solid', solidOwn || solid], ['leaf', leafGloss || leafOwn || leafM]]) {
      if (!parts[kind].length) continue;
      const mesh = new THREE.Mesh(mergeGeometries(parts[kind]), material);
      mesh.name = id + '-' + kind;
      g.add(mesh);
    }
    root.add(g);
  }
  const glb = await new GLTFExporter().parseAsync(root, { binary: true });
  let bin = '';
  const bytes = new Uint8Array(glb);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
