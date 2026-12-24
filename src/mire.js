// The Sourmere (?mire=1): a hidden test world in place of act 1's apartment, the bog the jungle's river runs down into.
//
// It is built out of the jungle's parts (the Weave, the plants' and the land's shaders, the floor, the ripples: jungle-*.js), on a land of its
// own (mire-land.js) under black water (mire-water.js) and an open sky (mire-horizon.js). `--mire-…` values in look.css stand in for their
// `--jungle-…` ones here, so everything shared takes the bog's colours by itself.
//
// Its story, which can be watched going round: the river carries down what the jungle drops; the Sourpools rot it into gas; the gas fills
// the Swells, and when one bursts a Wisp is lit; the Wisps draw the Sootwings to the plants that eat them; what those eat they give back
// as sap, and the moss opens on it and cleans the water; the Underbell in the middle draws the clean light in with every breath, and
// sends it back up the deep root to the jungle. Her breath is the bog's clock: when she lets a great one go, the water rises.
//
//   ?mire=1   a new bog each load      ?mire=7   always bog number 7 (stories use this)
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { STAGE1 } from './stage1.js';
import { CELL, HALF, N, PLAY, noise, rng, smooth } from './jungle-land.js';
import { Weave, SIZE } from './jungle-weave.js';
import { jungleUniforms, landMaterial, lit } from './jungle-shader.js';
import { litter, tread } from './jungle-trails.js';
import { River } from './jungle-river.js';
import { Ripples, waterUniforms } from './jungle-water.js';
import { rimLine } from './jungle-rim.js';
import { Meadow, grow } from './jungle-plants.js';
import { Floor } from './jungle-floor.js';
import { Crawl } from './bug-crawl.js';
import { corruption, hills } from './vfx.js';
import { BREATH, EVERY, FLOOD, makeMire, tide } from './mire-land.js';
import { SOAK, SPILL, Sheet, mireUniforms } from './mire-water.js';
import { buildSky, moonOver, skyUniforms } from './mire-horizon.js';
import { MIRE_PLANTS, MIRE_REGIONS } from './mire-plants.js';
import { placeHazards } from './mire-beds.js';
import { Hazards } from './mire-hazards.js';
import { Underbell } from './mire-underbell.js';
import { MireAnimals } from './mire-animals.js';

const TAU = Math.PI * 2, TILE = 22;
const SPORES = 520, PUFFS = 380, ROOM = 185000;
const FIRST = 20;                        // s into a run before her first great breath
const EMBER = new THREE.Vector3();

export function buildMire(scene, seed) {
  LOOK.vars = { ...LOOK.vars, ...Object.fromEntries(Object.entries(LOOK.vars).filter(([k]) => k.includes('mire')).map(([k, v]) => [k.replace('mire', 'jungle'), v])) };
  const random = rng(seed * 7919 + 29), land = makeMire(seed), { at, slope, shore, tops, roads, deepRoot, sours, home } = land, weave = new Weave();
  const root = new THREE.Group(); root.name = 'The Sourmere'; scene.add(root);
  const ways = [...roads, deepRoot], start = { x: home.sx * 2.72, z: home.sz * 2.72 };
  const toWay = (x, z) => { let d = 81; for (const r of ways) for (let i = 0; i < r.length; i += 2) d = Math.min(d, (r[i][0] - x) ** 2 + (r[i][1] - z) ** 2); return Math.sqrt(d); };
  const nearest = (list, x, z) => { let d = 9; for (const p of list) d = Math.min(d, Math.hypot(p.x - x, p.z - z) - (p.r || 0)); return d; };

  // the ground's height as a picture: for the water, the floor and the Warnings (vfx.js)
  hills.map = new THREE.DataTexture(Uint16Array.from(land.H, (y) => THREE.DataUtils.toHalfFloat(y)), N, N, THREE.RedFormat, THREE.HalfFloatType);
  hills.map.minFilter = hills.map.magFilter = THREE.LinearFilter; hills.map.unpackAlignment = 2; hills.map.needsUpdate = true;
  hills.scale = 1 / (2 * HALF); hills.offset = 0.5;
  const uniforms = Object.assign(jungleUniforms(weave), mireUniforms(land, hills.map), skyUniforms(land, rng(seed + 7)));
  uniforms.uMoonDir.value.copy(moonOver(land, rng(seed + 12)));
  corruption.on = true; corruption.uT = uniforms.uT;   // (before any bug is built)

  // --- the Weave's threads: the causeways' roots, and finer ones that wander off them to the pools and the banks
  const threads = ways.map((line) => ({ line, wide: 1, main: true, root: true })), wander = noise(rng(seed + 5));
  const ends = [...sours, ...Array.from({ length: 34 }, () => ({ x: (random() * 2 - 1) * PLAY, z: (random() * 2 - 1) * PLAY })).filter((p) => at(p.x, p.z) > 0.02)];
  for (const p of ends) {
    let best = null;
    for (const T of threads) for (let i = 0; i < T.line.length; i += 4) { const d = Math.hypot(T.line[i][0] - p.x, T.line[i][1] - p.z); if (!best || d < best.d) best = { d, x: T.line[i][0], z: T.line[i][1] }; }
    if (best.d < 0.15) continue;
    const n = Math.ceil(best.d / 0.035), clamp = (v) => Math.max(-HALF + 0.1, Math.min(HALF - 0.1, v));
    threads.push({ wide: 0.6, line: Array.from({ length: n + 1 }, (_, i) => { const u = i / n, k = Math.sin(Math.PI * u) * 0.34, x = best.x + (p.x - best.x) * u, z = best.z + (p.z - best.z) * u; return [clamp(x + k * wander(x * 1.4, z * 1.4)), clamp(z + k * wander(z * 1.4 + 30, x * 1.4))]; }) });
  }
  for (const [x, z] of rimLine()) weave.spot(weave.thread, x, z, 0.1, 1.4);
  for (const { line, wide } of threads) for (const [x, z] of line) weave.spot(weave.thread, x, z, 0.085, wide * 1.4);

  // --- what a spot is like, for the plants to choose by
  const bare = new Float32Array(SIZE * SIZE), trails = ways.map((line, i) => ({ line, wide: i === 3 ? 0.13 : 0.1, road: true })), foot = rimLine().map(([x, z]) => [x * 0.982, z * 0.982]);
  tread(trails, seed, (x, z, r) => weave.spot(bare, x, z, r * 0.9 + 0.02, 1.2));
  for (const [x, z] of foot) weave.spot(bare, x, z, 0.09, 1);
  const nThick = noise(rng(seed + 1)), nRegion = noise(rng(seed + 6)), corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  // the three far corners each have a hazard and a look of their own, dealt anew every time; the fourth is what is left of the jungle
  const dealt = MIRE_REGIONS.slice(1).map((r) => [random(), r]).sort((a, b) => a[0] - b[0]).map(([, r]) => r), regions = corners.map(([x, z]) => (x === home.sx && z === home.sz ? MIRE_REGIONS[0] : dealt.pop()));
  const share = (x, z) => {
    const e = smooth(-0.5, 0.5, x + 0.9 * nRegion(x / 1.1, z / 1.1)), s = smooth(-0.5, 0.5, z + 0.9 * nRegion(z / 1.1 + 20, x / 1.1)), k = smooth(0.6, 1.5, Math.hypot(x, z));
    return [(1 - e) * (1 - s), e * (1 - s), (1 - e) * s, e * s].map((w) => 0.25 + (w - 0.25) * k);
  };
  const here = (x, z) => {
    let w;
    const y = at(x, z), d = shore(x, z);
    return {
      likes(name) { w ||= share(x, z); let sum = 0; for (let q = 0; q < 4; q++) sum += w[q] * (regions[q].likes[name] ?? regions[q].rest); return sum; },
      y, pool: d, slope: slope(x, z), sour: nearest(sours, x, z), way: toWay(x, z), home: smooth(3.1, 1.3, Math.hypot(x - home.sx * 3, z - home.sz * 3)), her: Math.hypot(x, z),
      thick: Math.min(1, Math.max(0, 0.46 + 0.95 * nThick(x / 0.95, z / 0.95))), thread: weave.read(weave.thread, x, z), worn: weave.read(bare, x, z), wet: smooth(0.25, 0, d), low: 0,
      get edge() { const wall = Math.max(at(x + 0.16, z), at(x - 0.16, z), at(x, z + 0.16), at(x, z - 0.16)) - y; return Math.max(smooth(0.12, 0.22, wall), smooth(-0.35, -0.05, Math.max(Math.abs(x), Math.abs(z)) - PLAY)); },
    };
  };
  const crowded = new Float32Array(SIZE * SIZE), crowd = { near: (x, z) => weave.read(crowded, x, z), add: (x, z, r) => weave.spot(crowded, x, z, r, 0.9) };
  // the plants that bite, first: { clasps, swells, dewhands, gulpers }, each a list of { x, y, z, r (the ground it needs), size, yaw }
  const beds = placeHazards({ land, here, share, regions, start, random: rng(seed + 14) }), rooted = Object.values(beds).flat();
  const taken = (x, z, r) => Math.hypot(x, z) < 0.62 + r || Math.hypot(start.x - x, start.z - z) < 0.22 + r || rooted.some((p) => Math.abs(p.x - x) < 0.3 && Math.hypot(p.x - x, p.z - z) < p.r * 0.8 + r);   // (hers, where the jelly starts, and theirs)
  const spots = grow(random, here, at, taken, crowd, MIRE_PLANTS);

  uniforms.uGlowMap.value = glowMap(); uniforms.uPaint.value = paint(); uniforms.uCast.value = castMap();
  function castMap() {
    const n = 64, d = new Uint8Array(n * n * 4), square = 2 * HALF / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const w = share((i + 0.5) * square - HALF, (j + 0.5) * square - HALF); for (let c = 0; c < 3; c++) d[(j * n + i) * 4 + c] = 127.5 * w.reduce((sum, v, q) => sum + v * regions[q].cast[c], 0); }
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }
  // the light things throw on what is round them (rgb), and where the mist lies (alpha): over the water, thick between the ridges
  function glowMap() {
    const n = 176, f = new Float32Array(n * n * 3), out = new Uint8Array(n * n * 4), square = 2 * HALF / n;
    const lamp = (x, z, c, r, k) => { const ci = (x + HALF) / square, cj = (z + HALF) / square, q = r / square; for (let j = Math.max(0, Math.ceil(cj - q)); j <= Math.min(n - 1, cj + q); j++) for (let i = Math.max(0, Math.ceil(ci - q)); i <= Math.min(n - 1, ci + q); i++) { const d = ((i - ci) ** 2 + (j - cj) ** 2) / (q * q); if (d < 1) { const m = k * (1 - d) ** 2, o = (j * n + i) * 3; f[o] += c.r * m; f[o + 1] += c.g * m; f[o + 2] += c.b * m; } } };
    for (const [name, kind] of Object.entries(MIRE_PLANTS)) if (kind.light) { const c = new THREE.Color(kind.light[0]).convertSRGBToLinear(), s = spots[name]; for (let i = 0; i < s.length; i += 8) lamp(s[i], s[i + 2], c, kind.light[1] * s[i + 3], 0.3); }
    const pulse = lit('jungle-pulse', '#63cdb9'), sour = uniforms.uSour.value;
    for (const p of sours) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, r = p.edge(a); lamp(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, sour, 0.24, 0.035); }
    for (const p of land.river) if (p.fall > 1) lamp(p.x, p.z, pulse, 0.5, 0.05);
    rimLine().forEach(([x, z], i) => { if (i % 5 === 0) lamp(x * 0.985, z * 0.985, pulse, 0.4, 0.045); });   // (the bank's foot, so the edge shows in the dark)
    const drift = noise(rng(seed + 15));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, x = (i + 0.5) * square - HALF, z = (j + 0.5) * square - HALF;
      for (let c = 0; c < 3; c++) out[k * 4 + c] = Math.min(255, f[k * 3 + c] * 255);
      out[k * 4 + 3] = 255 * smooth(0.09, -0.02, at(x, z)) * (0.35 + 0.65 * smooth(-0.25, 0.25, drift(x / 0.9, z / 0.9)));
    }
    const t = new THREE.DataTexture(out, n, n, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }
  // red: the threads, green: shade under plants, blue: bare peat (the trails, the shores, under the water)
  function paint() {
    const n = 1024, c = document.createElement('canvas'), q = c.getContext('2d'), px = (v) => (v + HALF) / (2 * HALF) * n, m = n / (2 * HALF);
    c.width = c.height = n;
    // the mud, from the height of the ground: a square a pixel, blown up soft
    const mud = document.createElement('canvas'), b0 = mud.getContext('2d'); mud.width = mud.height = N; const D = b0.createImageData(N, N);
    for (let k = 0; k < N * N; k++) { D.data[k * 4 + 2] = 235 * smooth(0.03, 0.004, land.H[k]); D.data[k * 4 + 3] = 255; }
    b0.putImageData(D, 0, 0); q.imageSmoothingEnabled = true; q.drawImage(mud, 0, 0, n, n);
    q.globalCompositeOperation = 'lighter';
    const blob = document.createElement('canvas'), b = blob.getContext('2d'); blob.width = blob.height = 32;
    const soft = (color) => { const g = b.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, color); g.addColorStop(1, '#000'); b.fillStyle = g; b.fillRect(0, 0, 32, 32); };
    const dab = (x, z, r) => q.drawImage(blob, px(x) - r * m, px(z) - r * m, r * m * 2, r * m * 2);
    soft('#007000');
    for (const [name, kind] of Object.entries(MIRE_PLANTS)) if (kind.shade) { const s = spots[name]; for (let i = 0; i < s.length; i += 8) dab(s[i], s[i + 2], kind.shade * s[i + 3]); }
    soft('#0000ff');
    q.globalCompositeOperation = 'lighten';
    tread(trails, seed, (x, z, r) => dab(x, z, r * 1.35));
    for (const [x, z] of foot) dab(x, z, 0.13);
    soft('#0000d0'); for (const p of land.river) if (p.y > 0.1) dab(p.x, p.z, p.half * 1.35);
    q.globalCompositeOperation = 'lighter'; q.lineCap = q.lineJoin = 'round';
    for (const { line, wide, root: is } of threads) if (!is) for (const [w, color] of [[7, '#300000'], [3.4, '#500000'], [1.5, '#900000']]) { q.strokeStyle = color; q.lineWidth = w * wide; q.beginPath(); line.forEach(([x, z], i) => q[i ? 'lineTo' : 'moveTo'](px(x), px(z))); q.stroke(); }
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }

  // --- the ground, in tiles: drawn, stood on, and kept in front of by the camera
  const landMat = landMaterial(uniforms, SOAK), H = (i, j) => land.H[Math.max(0, Math.min(N - 1, j)) * N + Math.max(0, Math.min(N - 1, i))];
  const shell = (g, name) => { const m = new THREE.Mesh(g, landMat); m.name = name; m.userData.structural = true; root.add(m); return m; };
  const dress = (g, name) => { const m = shell(g, name); m.userData.structural = false; m.userData.noCollide = m.userData.noCameraFade = true; return m; };
  for (let b = 0; b < N / TILE; b++) for (let a = 0; a < N / TILE; a++) {
    const w = Math.min(TILE, N - 1 - a * TILE), d = Math.min(TILE, N - 1 - b * TILE), pos = [], nor = [], ix = [], v = new THREE.Vector3();
    for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) {
      const I = a * TILE + i, J = b * TILE + j;
      pos.push((I + 0.5) * CELL - HALF, H(I, J), (J + 0.5) * CELL - HALF);
      v.set(H(I - 1, J) - H(I + 1, J), 2 * CELL, H(I, J - 1) - H(I, J + 1)).normalize(); nor.push(v.x, v.y, v.z);
      if (i < w && j < d) { const k = j * (w + 1) + i; ix.push(k, k + w + 1, k + 1, k + 1, k + w + 1, k + w + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aBark', new THREE.BufferAttribute(new Float32Array(pos.length), 3)); g.setIndex(ix);
    shell(g, 'jungle ground').userData.crawl = true;   // (the name the jelly's footing knows: player.js; and a bug crawls over it: bug-crawl.js)
  }
  // what lies along the causeways, a mesh a quarter
  const bits = [[], [], [], []], put = (g, x, z) => bits[(x > 0) + 2 * (z > 0)].push(g);
  litter(trails, random, seed, (x, z, r) => put(bark((r < 0.006 ? new THREE.OctahedronGeometry(r) : new THREE.IcosahedronGeometry(r, 0)).scale(1 + random() * 0.5, 0.6 + random() * 0.3, 1).rotateY(random() * TAU).translate(x, at(x, z) + r * 0.15, z), 0), x, z),
    (path) => put(tube(path.map(([x, z, r, u]) => ({ x, z, r, y: at(x, z) + r * (0.35 - 1.6 * u * u) })), 8, 4, 0.9), path[3][0], path[3][1]));
  for (const some of bits) if (some.length) dress(mergeGeometries(some), 'what lies along the causeways');
  for (const side of bankRoots(land, rng(seed + 10), noise(rng(seed + 11)))) dress(mergeGeometries(side.map((path) => tube(path, path.length > 9 ? 44 : 9, path.length > 9 ? 7 : 5))), 'the bank\'s roots');
  // what holds the jelly in: flat walls no one sees, at the foot of the bank
  const solids = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x ? 0.2 : 2 * PLAY + 0.4, 6, z ? 0.2 : 2 * PLAY + 0.4), new THREE.MeshBasicMaterial({ visible: false }));
    m.name = 'mire edge'; m.position.set(x * (PLAY + 0.1), 2, z * (PLAY + 0.1)); m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
    return m;
  });

  // --- the water
  const ripples = new Ripples((x, z) => at(x, z) < 0.03 || land.water(x, z) > 0.002);   // (as far as high water comes, about)
  buildSky(root, uniforms); new Sheet(root, uniforms, ripples);
  const falls = land.river.filter((p) => p.y > 0.02 || p.fall > 0.1), last = land.river.indexOf(falls[falls.length - 1]);
  new River(root, waterUniforms(uniforms, ripples), { ...land, river: land.river.slice(0, last + 10) }, rng(seed + 8));   // (off the shelf and down its face; after that it is the sheet's)
  const floor = new Floor(root, uniforms, { here, wet: (x, z) => at(x, z) < 0.004, land: hills.map });

  const sky = new THREE.HemisphereLight(LOOK.color('jungle-actor-sky', '#b9d3da'), LOOK.color('jungle-actor-under', '#4a4a42'), LOOK.num('jungle-actor-fill', 1.5));
  const moon = new THREE.DirectionalLight(LOOK.color('jungle-actor-moon', '#dbe8f2'), LOOK.num('jungle-actor-key', 1.6));
  moon.position.copy(uniforms.uMoonDir.value); root.add(sky, moon);

  return new Mire({ scene, root, seed, land, weave, random, uniforms, spots, threads, trails, solids, here, share, regions, ripples, start, floor, ways, beds, crawl: new Crawl(at, [], HALF) });
}

// What holds the bank at the bog's edge together, a list of tubes for each side: long drowned roots lying in it one over another, the thickest
// along its foot so the line where the way ends is plain, and short ones feeling their way down out of it into the water
function bankRoots(land, random, noise) {
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([sx, sz]) => {
    const put = (l, o) => (sx ? [sx * (PLAY + o), l] : [l, sz * (PLAY + o)]), key = sx * 7 + sz * 13, reach = PLAY + 0.2, lay = (l, o) => { const [x, z] = put(Math.max(-reach, Math.min(reach, l)), o); return land.at(x, z); }, out = [];
    for (let q = 0; q < 4; q++) {
      const own = random() * 40, r = [0.045, 0.034, 0.03, 0.024][q], o = [-0.005, 0.045, 0.09, 0.15][q];
      out.push(Array.from({ length: 27 }, (_, i) => {
        const l = -reach + 2 * reach * i / 26, off = o + (q ? 0.045 : 0.012) * noise(l / 0.5 + own, key) * 1.6, dive = q ? 0.05 * noise(l / 0.6 + own, key + 5) : 0, [x, z] = put(l, off), R = r * (1 + 0.8 * noise(l / 0.7 + own, key + 9));
        // (over a hollow it spans from one side to the other)
        let y = -9; for (let d = -0.35; d <= 0.36; d += 0.07) y = Math.max(y, lay(l + d, off) - Math.abs(d) * 0.3);
        return { x, z, y: Math.max(y, 0) + dive + R * 0.2, r: R };
      }));
    }
    for (let l = -PLAY + 0.15; l < PLAY - 0.1; l += 0.22 + random() * 0.7) {
      const lean = (random() - 0.5) * 0.5, long = 0.1 + 0.22 * random() ** 2, r = 0.007 + 0.014 * random() ** 2;
      out.push(Array.from({ length: 6 }, (_, i) => { const u = i / 5, a = l + lean * u * u + 0.03 * Math.sin(u * 6 + l * 9), o = 0.14 - (0.14 + long) * u, [x, z] = put(a, o); return { x, z, y: lay(a, o) + r * (0.9 - 1.5 * u * u) + 0.03 * Math.sin(u * 3.1), r: r * (1.25 - u) }; }));
    }
    return out;
  });
}

// a tube along points { x, y, z, r }, as the land's shader wants it (jungle.js has its own)
export function tube(path, nu = 22, nv = 7, is = 1) {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(p.x, p.y, p.z))), g = new THREE.TubeGeometry(curve, nu, 1, nv), P = g.attributes.position, last = path.length - 1;
  for (let i = 0; i <= nu; i++) { const c = curve.getPointAt(i / nu), s = i / nu * last, q = path[Math.min(last - 1, Math.floor(s))], n = path[Math.min(last, Math.floor(s) + 1)], r = q.r + (n.r - q.r) * (s % 1); for (let j = 0; j <= nv; j++) { const k = i * (nv + 1) + j; P.setXYZ(k, c.x + (P.getX(k) - c.x) * r, c.y + (P.getY(k) - c.y) * r, c.z + (P.getZ(k) - c.z) * r); } }
  return bark(g, is, curve.getLength(), 0.12 * Math.max(1, Math.round(TAU * Math.max(...path.map((p) => p.r)) / 0.12)));
}
// is: 0 stone, 1 bark · long, round: how far its uvs run along it and round it (m)
export function bark(g, is, long = 0, round = 0) {
  const uv = (g.index ? g.toNonIndexed() : g).attributes.uv;
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-5); g.computeVertexNormals(); g = g.toNonIndexed();
  const way = new Float32Array(uv.count * 3);
  for (let k = 0; k < uv.count; k++) way.set([is, uv.getX(k) * long, uv.getY(k) * round], k * 3);
  g.setAttribute('aBark', new THREE.BufferAttribute(way, 3));
  return g;
}

class Mire {
  constructor(parts) {
    Object.assign(this, parts);
    const { root, uniforms, spots, land, weave } = this;
    this.meadow = new Meadow(root, uniforms, spots, rng(this.seed + 3), MIRE_PLANTS);
    this.corrupt = new THREE.Color(LOOK.color('jungle-corrupt', '#ff1a0c')); this.halo = LOOK.num('jungle-corrupt-halo', 0.1); this.trail = LOOK.nums('jungle-corrupt-trail', [0.02, 0.6]);
    this.t = 0; this.since = EVERY - FIRST; this.breaths = 0;              // her clock: s into the night, and since her last great breath
    this.makeAir();
    this.bell = new Underbell(this); this.hazards = new Hazards(this); this.animals = new MireAnimals(this);
    this.stage = this.makeStage();
    this.plan = [['Mire', [[-PLAY, -PLAY], [PLAY, -PLAY], [PLAY, PLAY], [-PLAY, PLAY]]]];
    this.last = new THREE.Vector3(...this.stage.start); this.stepped = 0; this.slow = 0; this.drip = 0; this.touch = 0; this.size = new THREE.Vector2();
    bus.on('land', ({ pos, drop }) => { this.ripples.push(pos.x, pos.z, 0.045, Math.min(1.4, 0.6 + drop * 4)); weave.pulse(pos.x, pos.z, Math.min(1.1, 0.55 + drop * 2)); weave.spot(weave.press, pos.x, pos.z, 0.14, 1); });
    bus.on('impact', ({ pos }) => weave.spot(weave.press, pos.x, pos.z, 0.2, 0.8));
    this.land.sours.forEach((p) => { p.gas = 0.3 + 0.5 * this.random(); });
  }

  // --- the water: how high it stands here now, how deep it is (below 0: how far over it the ground is), and how sour, 0..1
  level(x, z) { return tide(Math.hypot(x, z), this.t, this.since); }
  deep(x, z) { return this.level(x, z) - this.land.at(x, z); }
  sour(x, z) { const y = this.level(x, z); return y > this.land.at(x, z) ? smooth(SPILL - 0.12, SPILL + 0.12, this.land.sour(x, z) + y * 4) : 0; }

  makeStage() {
    const { at, slope, shore } = this.land, spots = [], random = this.random, { id, duration, clock, music, track, treasures, toughness, power, xpMult, eliteHp } = STAGE1, { start } = this;
    const flat = (x, z) => { for (let i = 0; i < 8; i++) if (Math.abs(at(x + Math.cos(i * TAU / 8) * 0.05, z + Math.sin(i * TAU / 8) * 0.05) - at(x, z)) > 0.014) return false; return true; };
    for (let t = 0; t < 9000 && spots.length < 16; t++) {
      const x = (random() * 2 - 1) * (PLAY - 0.2), z = (random() * 2 - 1) * (PLAY - 0.2);
      if (Math.hypot(x, z) < 0.8 || at(x, z) < 0.058 || slope(x, z) > 0.2 || !flat(x, z) || spots.some((s) => Math.hypot(s.at[0] - x, s.at[2] - z) < 0.9) || this.hazards.near(x, z, 0.14)) continue;
      spots.push({ at: [x, at(x, z), z], label: at(x, z) > 0.2 ? 'on high ground' : shore(x, z) < 0.25 ? 'by the water' : 'on a ridge', area: `${x > 0 ? 'east' : 'west'} ${z > 0 ? 'south' : 'north'}` });
    }
    return {
      id, duration, clock, music, track, treasures, toughness, power, xpMult, eliteHp,
      name: 'The Sourmere', subtitle: 'A test world', rooms: ['Mire'], parts: [],
      test: true,                          // never saved, never scored: every run here is a dev run (run.js)
      wading: (p) => { const d = this.deep(p.x, p.z); return (d > 0.012 && p.y < this.level(p.x, p.z) - 0.008 && this.sour(p.x, p.z) < 0.3) || (d <= 0 && this.land.water(p.x, p.z) > 0.012); },   // slower in clean water; never in sour, which hurts instead
      bed: 'mire', hears: (p) => this.hears(p),   // its own sound (ambience.js)
      openEnd: true, ground: at,
      tick: (run, dt) => this.hazards.tick(run, dt), shun: (x, z) => this.hazards.shun(x, z),   // what it does to whoever is in it, and where bugs won't go (run.js, bug-nav.js)
      start: [start.x, at(start.x, start.z) + 0.002, start.z], face: Math.atan2(-start.x, -start.z),   // on the shelf, the whole bog before it
      boss: { name: 'No Boss yet', kind: null, walls: [] },
      vents: [], climbs: [], walls: [], spots, elites: [],
      exits: Array.from({ length: 26 }, () => { for (;;) { const x = (random() * 2 - 1) * (PLAY - 0.3), z = (random() * 2 - 1) * (PLAY - 0.3); if (at(x, z) > 0.03 && slope(x, z) < 0.4 && Math.hypot(x, z) > 1) return [x, z, 'floor shade']; } }),
    };
  }

  // What of the bog reaches the jelly, for its sound (ambience.js): 0..1, but the sides (-1 left..1 right) and `breath`.
  //   water, side           the stream on the shelf and its fall       calm    0 with a bug close by
  //   sour, sourSide, gas   the nearest Sourpool: 1 at its edge or in what it has spilled, and how full of gas it is
  //   wade                  in clean water                             rise    how far high water has come up here
  //   her, herSide          how near the Underbell is                  breath  her quiet breath: -1 drawing in .. 1 letting go
  //   draw, groan           her great breath: drawn in over the last 7 s before it, 0 to 1; then let go over 10 s, 1 to 0
  hears(p) {
    const H = this.heard ||= { water: 0, side: 0, calm: 1, sour: 0, sourSide: 0, gas: 0, wade: 0, rise: 0, her: 0, herSide: 0, breath: 0, draw: 0, groan: 0, t: this.t }, W = this.weave, { t, since } = this;
    let near = 1e9, x = 0, z = 0;
    for (const q of this.land.river) { if (q.y < 0.02 && q.fall < 1) break; const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2 - (q.fall > 1 ? 0.3 : 0); if (d < near) { near = d; x = q.x - p.x; z = q.z - p.z; } }   // (the rest of the river is still)
    H.water = 1 / (1 + Math.max(0, near) * 2.2); H.side = this.aside(x, z);
    near = 9;
    for (const q of this.land.sours) { const u = q.x - p.x, v = q.z - p.z, d = Math.hypot(u, v) - q.edge(Math.atan2(-v, -u)); if (d < near) { near = d; x = u; z = v; H.gas = q.gas; } }
    H.sour = Math.max(smooth(1.2, 0, near), this.sour(p.x, p.z)); H.sourSide = this.aside(x, z);
    const d = Math.hypot(p.x, p.z), wait = EVERY - since;   // (s to her next great breath)
    H.her = 1 / (1 + Math.max(0, d - 0.6) ** 2 * 0.9); H.herSide = this.aside(-p.x, -p.z);
    H.breath = Math.cos(t / BREATH * TAU); H.draw = smooth(7, 0.3, wait); H.groan = Math.max(0, 1 - since / 10);
    H.rise = Math.min(1, Math.max(0, this.level(p.x, p.z) / FLOOD)); H.wade = this.stage.wading(p) ? 1 : 0;
    let fear = 0; for (let k = 0; k < 6; k++) fear = Math.max(fear, W.read(W.fear, p.x + Math.cos(k) * 0.3, p.z + Math.sin(k) * 0.3));
    H.calm += ((fear > 0.25 ? 0 : 1) - H.calm) * (1 - Math.exp((H.t - t) * 1.8)); H.t = t;
    return H;
  }
  // which side of the picture (x, z) m from the jelly is on: -1 left..1 right, 0 right under it
  aside(x, z) { const yaw = this.yaw || 0; return (x * Math.cos(yaw) - z * Math.sin(yaw)) / Math.max(Math.hypot(x, z), 0.5); }

  // Once a frame, after the camera has moved (the jungle's `update`, and called as it is: main.js)
  update(dt, { player, bugs, camera, color, low, renderer, glow }) {
    const W = this.weave, P = player.position, U = this.uniforms, R = this.ripples;
    this.t += dt; this.since += dt;
    if (this.since > EVERY) { this.since = 0; this.breaths++; }
    U.uT.value = this.t; U.uSince.value = this.since; U.uJ.value.copy(P); U.uJellyColor.value.copy(color);
    renderer.getDrawingBufferSize(this.size); this.scale.value = this.size.y;
    if (dt > 0) {
      const step = Math.hypot(P.x - this.last.x, P.z - this.last.z), near = P.y - this.land.at(P.x, P.z) < 0.03;
      if (step > 0.6) { this.last.copy(P); this.reset(P); }   // put somewhere else (a new run)
      this.last.copy(P);
      if (near) { W.spot(W.press, P.x, P.z, 0.075, 5 * dt); this.stepped += step; if (this.stepped > 0.24) { this.stepped = 0; W.pulse(P.x, P.z, 0.62); } }
      const edge = Math.max(Math.abs(P.x), Math.abs(P.z));
      if (edge > PLAY - 0.09 && (this.touch -= dt) <= 0) { this.touch = 0.9; const q = (PLAY + 0.04) / edge; W.pulse(P.x * q, P.z * q, 0.8); }
      for (const e of bugs) if (!e.dead && !e.proxy && Math.abs(e.pos.x - P.x) < 2.4 && Math.abs(e.pos.z - P.z) < 2.4) glow.hold(EMBER.set(e.pos.x, e.pos.y + e.r * 0.6, e.pos.z), this.corrupt, e.r * 5, this.halo * (0.85 + 0.15 * Math.sin(this.t * 5 + e.pos.x * 9)));
      if ((this.slow -= dt) <= 0) {        // the slower things, ten times a second
        this.slow = 0.1;
        for (const e of bugs) if (!e.dead && !e.proxy && Math.abs(e.pos.x - P.x) < 2.2 && Math.abs(e.pos.z - P.z) < 2.2) W.spot(W.fear, e.pos.x, e.pos.z, this.trail[0] + e.r, 0.4, e.T.fly ? 0.35 : this.trail[1]);
        this.seep();
      }
      this.stirWater(dt, P, step / dt, bugs);
      const ctx = this.ctx ||= {}; ctx.player = player; ctx.P = P; ctx.speed = step / dt; ctx.bugs = bugs; ctx.glow = glow; ctx.camera = camera; ctx.low = low;
      this.bell.update(dt, ctx); this.hazards.update(dt, ctx); this.animals.update(dt, ctx);
      W.update(dt);
    }
    this.yaw = Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10]);
    this.meadow.update(camera, dt, low ? 0.45 : 1, ROOM);
    this.floor.update(dt, P, camera, ROOM - this.meadow.triangles);
  }

  // gas gathers in the Sourpools, and a little of it is always coming up
  seep() {
    for (const p of this.land.sours) {
      p.gas = Math.min(1, p.gas + 0.0012);
      if (this.random() < 0.05 + 0.12 * p.gas) { const a = this.random() * TAU, r = p.r * 0.8 * Math.sqrt(this.random()), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; this.spark(x, this.level(x, z) + 0.004, z, 0.006, 1); this.ripples.push(x, z, 0.012, 0.25); }
    }
  }

  stirWater(dt, P, speed, bugs) {
    const R = this.ripples, low = (x, y, z) => y - this.land.at(x, z) < 0.03;
    R.move(P.x, P.z);
    if (low(P.x, P.y, P.z)) R.push(P.x, P.z, 0.036, Math.min(9, 0.9 + speed * 22) * dt * (1 + 0.8 * Math.sin(this.t * 5)));
    for (const e of bugs) if (!e.dead && !e.proxy && low(e.pos.x, e.pos.y, e.pos.z)) R.push(e.pos.x, e.pos.z, 0.02, 4 * dt * (0.5 + 0.5 * Math.sin(this.t * 17 + e.pos.x * 40)));
    if ((this.drip -= dt) <= 0) { this.drip = 0.25 + this.random() * 0.6; const a = this.random() * TAU, d = 0.15 + 0.4 * this.random(), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (this.deep(x, z) > 0.004) R.push(x, z, 0.014, 0.3); }
    R.update(dt);
  }

  reset(P) { this.ripples.clear(); this.weave.clear(); this.stepped = 0; this.since = EVERY - FIRST; for (const part of [this.bell, this.hazards, this.animals]) part.reset(P); }

  // --- what floats: ash and spores everywhere, and what things throw (a ring of slots; the shader flies each from its birth)
  makeAir() {
    const n = SPORES + PUFFS, g = new THREE.BufferGeometry(), from = new Float32Array(n * 4), way = new Float32Array(n * 4), kind = new Float32Array(n), random = this.random, land = this.land;
    const foot = land.river.find((p, i, R) => p.fall > 1 && !(R[i + 1]?.fall > 1));
    for (let i = 0; i < SPORES; i++) { let x = (random() * 2 - 1) * PLAY, z = (random() * 2 - 1) * PLAY, y = Math.max(0, land.at(x, z)) + 0.03 + random() * 0.34; if (i < 60 && foot) { const a = random() * TAU, d = 0.24 * Math.sqrt(random()); x = foot.x + Math.cos(a) * d; z = foot.z + Math.sin(a) * d; y = 0.02 + 0.24 * random() ** 2; } from.set([x, y, z, -1], i * 4); way.set([0, 0, 0, random()], i * 4); kind[i] = i < 60 || random() < 0.4 ? 3 : 2; }
    for (let i = SPORES; i < n; i++) from[i * 4 + 3] = -100;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aFrom', this.from = new THREE.BufferAttribute(from, 4).setUsage(THREE.DynamicDrawUsage));   // where, and when it was thrown (-1: a spore, always there)
    g.setAttribute('aWay', this.way = new THREE.BufferAttribute(way, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aKind', this.kind = new THREE.BufferAttribute(kind, 1).setUsage(THREE.DynamicDrawUsage));   // 0 sap, 1 gas (sour, rises), 2 fluff (pale, drifts far), 3 teal
    this.scale = { value: 400 };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      name: 'mire air', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...this.uniforms, uScale: this.scale, uFluff: { value: lit('mire-fluff', '#d8dccb') } },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float uT, uScale; uniform vec3 uJ, uPulse, uNectar, uSour, uFluff; attribute vec4 aFrom, aWay; attribute float aKind; varying vec3 vC;
        void main() {
        float s = aWay.w * 6.283, age = uT - aFrom.w, gas = step(0.5, aKind) * step(aKind, 1.5), fluff = step(1.5, aKind) * step(aKind, 2.5); vec3 p = aFrom.xyz; float on, size;
        vC = aKind < 0.5 ? uNectar : aKind < 1.5 ? uSour : aKind < 2.5 ? uFluff * 0.6 : uPulse;
        if (aFrom.w == -1.0) { p += vec3(sin(uT * (0.2 + aWay.w * 0.7) + s) + 0.6 * sin(uT * 0.11 + s * 3.0), sin(uT * (0.4 + aWay.w * 0.5) + s * 2.0) * 0.6, cos(uT * (0.2 + aWay.w * 0.6) + s)) * 0.07; on = 0.1 + 0.3 * pow(0.5 + 0.5 * sin(uT * (0.7 + aWay.w) + s * 3.0), 2.0); size = 0.003; }
        else {
          float life = 2.6 + 3.4 * fluff + 0.8 * gas, k = clamp(age / life, 0.0, 1.0);
          p += aWay.xyz * (1.0 - exp(-age * 2.2)) + vec3(0.05, 0.03 * sin(s + age * 2.0), 0.03) * age * (0.5 + fluff) + vec3(0.02 * sin(age * 3.0 + s), 0.055 * age, 0.02 * cos(age * 2.6 + s)) * gas;
          on = age >= 0.0 && age < life ? (1.0 - k) * (1.0 - k) * mix(1.3, 0.8, fluff) : 0.0; size = mix(0.0075, 0.0055, max(gas, fluff)) * (1.0 + gas * k * 1.4);
        }
        vec3 d = p - uJ - vec3(0.0, 0.04, 0.0); p += normalize(d + 1e-4) * smoothstep(0.18, 0.0, length(d)) * 0.08;   // they part round the jelly
        vC *= on;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition; gl_PointSize = on > 0.0 ? max(1.5, size * uScale / -mvPosition.z) : 0.0;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform float uEmit; varying vec3 vC;
        void main() {
        #include <logdepthbuf_fragment>
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vC * max(0.0, exp(-d * d * 4.0) - 0.018) * 1.6 * uEmit, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }));
    m.name = 'mire air'; m.frustumCulled = false; this.root.add(m);
    this.slot = 0;
  }
  spark(x, y, z, r, kind = 0) {
    const i = SPORES + (this.slot = (this.slot + 1) % PUFFS), a = this.slot * 2.399, up = 0.03 + 0.07 * ((this.slot * 0.618) % 1);
    this.from.setXYZW(i, x + Math.cos(a) * r, y, z + Math.sin(a) * r, this.t); this.way.setXYZW(i, Math.cos(a) * 0.07, up, Math.sin(a) * 0.07, (this.slot * 0.37) % 1); this.kind.setX(i, kind);
    for (const [A, n] of [[this.from, 4], [this.way, 4], [this.kind, 1]]) { A.addUpdateRange(i * n, n); A.needsUpdate = true; }
  }
}
