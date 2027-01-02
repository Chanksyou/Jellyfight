// The Sourmere (?mire=1): a hidden test world in place of act 1's apartment, the bog the jungle's river runs down into.
//
// It is built out of the jungle's parts (the Weave, the plants' and the land's shaders, the floor, the ripples: jungle-*.js), on a land of its
// own (mire-land.js) under black water (mire-water.js) and an open sky (mire-horizon.js). `--mire-…` values in look.css stand in for their
// `--jungle-…` ones here, so everything shared takes the bog's colours by itself.
//
// Its story, which can be watched going round: the river carries down what the jungle drops; the Sourpools rot it into gas; the gas fills
// the Swells, and when one bursts a Wisp is lit; the Wisps draw the Sootwings to the plants that eat them; what those eat they give back
// as sap, and the moss opens on it and cleans the water; the Underbell in the middle draws the clean light in with every breath, and
// sends it back up the deep root to the jungle. Every few breaths she lets a deep one go, and the whole bog stirs as it rolls over it (mire-air.js).
//
//   ?mire=1   a new bog each load      ?mire=7   always bog number 7 (stories use this)
import { weatherGround } from './ground-drift.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { STAGE1 } from './stage1.js';
import { STAGE2 } from './stage2.js';
import { FallIn } from './act-arrival.js';
import { WalkIn } from './act-opening.js';
import { CELL, HALF, N, PLAY, noise, rng, smooth } from './jungle-land.js';
import { Weave, SIZE } from './jungle-weave.js';
import { Wind } from './jungle-wind.js';
import { CALM, calmOf, jungleUniforms, lightOpenAir, landMaterial, lit, standsOut, wake } from './jungle-shader.js';
import { litter, tread } from './jungle-trails.js';
import { River } from './jungle-river.js';
import { Ripples, waterUniforms } from './jungle-water.js';
import { Rim, rimLine, rootSkin } from './jungle-rim.js';
import { Meadow, grow } from './jungle-plants.js';
import { Floor } from './jungle-floor.js';
import { Crawl } from './bug-crawl.js';
import { corruption, hills } from './vfx.js';
import { BREATH, fallen, leans, makeMire, tide } from './mire-land.js';
import { ASIDE, MIRE, SOAK, SPILL, Sheet, mireUniforms } from './mire-water.js';
import { HAZE, buildSky, moonOver, skyUniforms } from './mire-horizon.js';
import { ElderRoot, brightIn } from './elder-root.js';
import { layRelics } from './rival-relics.js';
import { LIGHT_WAY, TreasureSeed } from './treasure-seed.js';
import { MireLeaving } from './mire-leaving.js';
import { JUNGLE_CAST, MIRE_PLANTS, MIRE_REGIONS } from './mire-plants.js';
import { Snags, bark, placeSnags, tube } from './mire-wood.js';
import { placeHazards } from './mire-beds.js';
import { Hazards } from './mire-hazards.js';
import { Underbell } from './mire-underbell.js';
import { MireAnimals } from './mire-animals.js';
import { Sigh, Vapour } from './mire-air.js';
import { Hush } from './mire-hush.js';
import { shadePicture } from './shore-salt.js';
import { UnderbellModel } from './underbell-model.js';
import { Barrowback } from './barrowback.js';
import { Gloamwing } from './gloamwing.js';
import { Wickmother } from './wickmother.js';
import { Spray } from './spray.js';

const LIFTS = LOOK.num('mire-mist-lifts', 0.45);     // how much of its mist has gone by the end of the night
const TAU = Math.PI * 2, TILE = 22, BANK = 'the bank\'s roots';
const SPORES = 520, PUFFS = 380, ROOM = 116000;   // (ROOM: triangles for the plants and what lies on the ground)
const EMBER = new THREE.Vector3();
// slot i of a buffer has changed: sent with the one before it where they lie side by side
const sent = (A, i) => { const n = A.itemSize, R = A.updateRanges, last = R[R.length - 1]; if (last && last.start + last.count === i * n) last.count += n; else A.addUpdateRange(i * n, n); A.needsUpdate = true; };

export function buildMire(scene, seed) {
  LOOK.vars = { ...LOOK.vars, ...Object.fromEntries(Object.entries(LOOK.vars).filter(([k]) => k.includes('mire')).map(([k, v]) => [k.replace('mire', 'jungle'), v])) };
  const random = rng(seed * 7919 + 29), land = makeMire(seed), { at, slope, shore, tops, roads, deepRoot, sours, home } = land, weave = new Weave();
  const root = new THREE.Group(); root.name = 'The Acidic Bog'; scene.add(root);
  const ways = [...roads, deepRoot], start = { x: home.sx * 2.72, z: home.sz * 2.72 };
  const toWay = (x, z) => { let d = 81; for (const r of ways) for (let i = 0; i < r.length; i += 2) d = Math.min(d, (r[i][0] - x) ** 2 + (r[i][1] - z) ** 2); return Math.sqrt(d); };
  const nearest = (list, x, z) => { let d = 9; for (const p of list) d = Math.min(d, Math.hypot(p.x - x, p.z - z) - (p.r || 0)); return d; };

  // the ground's height as a picture: for the water, the floor and the Warnings (vfx.js)
  hills.map = new THREE.DataTexture(Uint16Array.from(land.H, (y) => THREE.DataUtils.toHalfFloat(y)), N, N, THREE.RedFormat, THREE.HalfFloatType);
  hills.map.minFilter = hills.map.magFilter = THREE.LinearFilter; hills.map.unpackAlignment = 2; hills.map.needsUpdate = true;
  hills.scale = 1 / (2 * HALF); hills.offset = 0.5;
  const moonAt = moonOver(land, rng(seed + 12)), uniforms = Object.assign(jungleUniforms(weave), calmOf('mire'), mireUniforms(land, hills.map), skyUniforms(land, rng(seed + 7), moonAt)), wind = new Wind(uniforms.uNoise.value);
  uniforms.uLies.value.x = 0;   // (the bog's ground is its own: soaked, and flat between its hummocks)
  Object.assign(uniforms, wind.uniforms);   // (the jungle's wind blows here too: jungle-wind.js)
  uniforms.uViewHaze = { value: uniforms.uHaze.value.clone() };
  uniforms.uMoonDir.value.copy(moonAt);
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
  // the three far corners each have a hazard and a look of their own, dealt anew every time; the fourth, where the way in is, stands deep in water and dead trees
  const dealt = MIRE_REGIONS.slice(1).map((r) => [random(), r]).sort((a, b) => a[0] - b[0]).map(([, r]) => r), regions = corners.map(([x, z]) => (x === home.sx && z === home.sz ? MIRE_REGIONS[0] : dealt.pop()));
  // what is left of the jungle: a ragged patch along its stream and round the foot of the fall, gone a metre down the causeway. 0..1
  const stream = land.river.filter((p) => p.y > 0.02 || p.fall > 1), patch = (x, z) => { let d = 9; for (let i = 0; i < stream.length; i += 3) d = Math.min(d, Math.hypot(stream[i].x - x, stream[i].z - z)); return smooth(0.86, 0.3, d + 0.3 * nRegion(x / 0.3, z / 0.3)); };
  const share = (x, z) => {
    const e = smooth(-0.5, 0.5, x + 0.9 * nRegion(x / 1.1, z / 1.1)), s = smooth(-0.5, 0.5, z + 0.9 * nRegion(z / 1.1 + 20, x / 1.1)), k = smooth(0.6, 1.5, Math.hypot(x, z));
    return [(1 - e) * (1 - s), e * (1 - s), (1 - e) * s, e * s].map((w) => 0.25 + (w - 0.25) * k);
  };
  const here = (x, z) => {
    let w;
    const y = at(x, z), d = shore(x, z);
    return {
      likes(name) { w ||= share(x, z); let sum = 0; for (let q = 0; q < 4; q++) sum += w[q] * (regions[q].likes[name] ?? regions[q].rest); return sum; },
      y, pool: d, slope: slope(x, z), sour: nearest(sours, x, z), way: toWay(x, z), home: patch(x, z), her: Math.hypot(x, z),
      thick: Math.min(1, Math.max(0, 0.46 + 0.95 * nThick(x / 0.95, z / 0.95))), thread: weave.read(weave.thread, x, z), worn: weave.read(bare, x, z), wet: smooth(0.25, 0, d), low: 0,
      get edge() { const wall = Math.max(at(x + 0.16, z), at(x - 0.16, z), at(x, z + 0.16), at(x, z - 0.16)) - y; return Math.max(smooth(0.12, 0.22, wall), smooth(-0.35, -0.05, Math.max(Math.abs(x), Math.abs(z)) - PLAY)); },
    };
  };
  const crowded = new Float32Array(SIZE * SIZE), crowd = { near: (x, z) => weave.read(crowded, x, z), add: (x, z, r) => weave.spot(crowded, x, z, r, 0.9) };
  // the plants that bite, first: { clasps, swells, dewhands, gulpers }, each a list of { x, y, z, r (the ground it needs), size, yaw }
  const beds = placeHazards({ land, here, share, regions, start, random: rng(seed + 14) }), rooted = Object.values(beds).flat();
  const snags = placeSnags({ at, here, start, rooted, random: rng(seed + 16) }); rooted.push(...snags);
  const taken = (x, z, r) => Math.hypot(x, z) < 0.62 + r || Math.hypot(start.x - x, start.z - z) < 0.22 + r || rooted.some((p) => Math.abs(p.x - x) < 0.3 && Math.hypot(p.x - x, p.z - z) < p.r * 0.8 + r);   // (hers, where the jelly starts, and theirs)
  const spots = grow(random, here, at, taken, crowd, MIRE_PLANTS), relics = layRelics({ here: 'mire', root, uniforms, spots, at, roads, taken, dry: (x, z) => at(x, z) > 0.03 && land.water(x, z) < 0.001 && nearest(sours, x, z) > 0.4, seed, sky: HAZE });

  uniforms.uGlowMap.value = glowMap(); uniforms.uPaint.value = paint(); uniforms.uCast.value = castMap();
  function castMap() {
    const n = 64, d = new Uint8Array(n * n * 4), square = 2 * HALF / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * square - HALF, z = (j + 0.5) * square - HALF, w = share(x, z), k = patch(x, z); for (let c = 0; c < 3; c++) d[(j * n + i) * 4 + c] = 127.5 * (JUNGLE_CAST[c] * k + (1 - k) * w.reduce((sum, v, q) => sum + v * regions[q].cast[c], 0)); }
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
    shadePicture(land, moonAt, q, n);
    q.globalCompositeOperation = 'lighter';
    // the mud, from the height of the ground: a square a pixel, blown up soft
    const mud = document.createElement('canvas'), b0 = mud.getContext('2d'); mud.width = mud.height = N; const D = b0.createImageData(N, N);
    for (let k = 0; k < N * N; k++) { D.data[k * 4 + 2] = 235 * smooth(0.03, 0.004, land.H[k]); D.data[k * 4 + 3] = 255; }
    b0.putImageData(D, 0, 0); q.imageSmoothingEnabled = true; q.drawImage(mud, 0, 0, n, n);
    const ml = Math.hypot(moonAt.x, moonAt.z) || 1, dx = moonAt.x / ml, dz = moonAt.z / ml, up = Math.max(0.32, moonAt.y / ml);
    // Fade the far end of each snag's shadow into the mud, even without canvas filters.
    q.save(); q.lineCap = 'round'; q.filter = `blur(${0.032 * m}px)`;
    for (const s of snags) {
      const len = Math.min(0.85, s.tall * 0.65) / up, x = px(s.x), z = px(s.z);
      const endX = px(s.x - dx * len), endZ = px(s.z - dz * len);
      const shade = q.createLinearGradient(x, z, endX, endZ);
      shade.addColorStop(0, '#009800'); shade.addColorStop(1, '#00980000');
      q.strokeStyle = shade; q.lineWidth = Math.max(3, s.thick * 2.5 * m);
      q.beginPath(); q.moveTo(x, z); q.lineTo(endX, endZ); q.stroke();
    }
    q.restore();
    const blob = document.createElement('canvas'), b = blob.getContext('2d'); blob.width = blob.height = 32;
    const soft = (color) => { const g = b.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, color); g.addColorStop(1, '#000'); b.fillStyle = g; b.fillRect(0, 0, 32, 32); };
    const dab = (x, z, r) => q.drawImage(blob, px(x) - r * m, px(z) - r * m, r * m * 2, r * m * 2);
    soft('#007000');
    for (const s of snags) dab(s.x, s.z, s.r * 1.4);
    for (const [name, kind] of Object.entries(MIRE_PLANTS)) if (kind.shade) { const s = spots[name]; for (let i = 0; i < s.length; i += 8) dab(s[i], s[i + 2], kind.shade * s[i + 3]); }
    relics.shade(q, px, m);
    soft('#0000ff');
    q.globalCompositeOperation = 'lighten';
    tread(trails, seed, (x, z, r) => dab(x, z, r * 1.35));
    for (const [x, z] of foot) dab(x, z, 0.13);
    soft('#0000d0'); for (const p of land.river) if (p.y > 0.1) dab(p.x, p.z, p.half * 1.35);
    q.globalCompositeOperation = 'lighter'; q.lineCap = q.lineJoin = 'round';
    for (const { line, wide, root: is } of threads) if (!is) for (const [w, color] of [[7, '#300000'], [3.4, '#500000'], [1.5, '#900000']]) { q.strokeStyle = color; q.lineWidth = w * wide; q.beginPath(); line.forEach(([x, z], i) => q[i ? 'lineTo' : 'moveTo'](px(x), px(z))); q.stroke(); }
    weatherGround('mire', land, seed, root, uniforms, q);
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
      if (i < w && j < d) { const k = j * (w + 1) + i; ix.push(...(leans(land.H, J * N + I) ? [k, k + w + 1, k + w + 2, k, k + w + 2, k + 1] : [k, k + w + 1, k + 1, k + 1, k + w + 1, k + w + 2])); }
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
  const rim = new Rim(root, uniforms, land, rng(seed + 10), noise(rng(seed + 11)), { name: BANK, skin: rootSkin(uniforms, BANK, SOAK), fall: 0.5, shape: { wall: 0.3, stilts: 22, sunk: 3 } });   // what holds the bank together
  // what holds the jelly in: flat walls no one sees, at the foot of the bank
  const solids = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x ? 0.2 : 2 * PLAY + 0.4, 6, z ? 0.2 : 2 * PLAY + 0.4), new THREE.MeshBasicMaterial({ visible: false }));
    m.name = 'mire edge'; m.position.set(x * (PLAY + 0.1), 2, z * (PLAY + 0.1)); m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
    return m;
  });

  const snagged = new Snags(root, uniforms, snags, beds.gulpers, solids, rng(seed + 17)); spots.beardlichen = new Float32Array(snagged.beards);

  // --- the water
  const ripples = new Ripples((x, z) => at(x, z) < 0.012 || land.water(x, z) > 0.002);
  buildSky(root, uniforms); new Sheet(root, uniforms, ripples);
  const falls = land.river.filter((p) => p.y > 0.02 || p.fall > 0.1), last = land.river.indexOf(falls[falls.length - 1]);
  new River(root, waterUniforms(uniforms, ripples), { ...land, river: land.river.slice(0, last + 10), still: last }, rng(seed + 8));   // (off the shelf and down its face; where it lands is the sheet's)
  const floor = new Floor(root, uniforms, { here, wet: (x, z) => at(x, z) < 0.004, land: hills.map });

  const sky = new THREE.HemisphereLight(LOOK.color('jungle-actor-sky', '#b9d3da'), LOOK.color('jungle-actor-under', '#4a4a42'), LOOK.num('jungle-actor-fill', 1.5));
  const moon = new THREE.DirectionalLight(LOOK.color('jungle-actor-moon', '#dbe8f2'), LOOK.num('jungle-actor-key', 1.6));
  moon.position.copy(uniforms.uMoonDir.value); root.add(sky, moon);

  // the Elderbell's own root, beside the Underbell's great one (which lies the other way off the middle of the causeway: mire-underbell.js `runs`)
  const elder = ElderRoot.lay(root, uniforms, { at, way: deepRoot, seed, thick: 0.012, off: -0.13 * land.side, stop: 0.72, dive: 0.68, bright: brightIn('mire', 0.8), sky: HAZE });

  return new Mire({ rim, elder, relics, scene, root, seed, land, weave, random, uniforms, wind, spots, threads, trails, solids, here, share, regions, ripples, start, floor, ways, beds, snags, crawl: new Crawl(at, [], HALF) });
}

// what the bog asks of a plant besides the jungle's shader: a tall one right against the camera isn't there; the roots of a kind that
// floats ride on the water (`tide`), or lie on the ground where there is none; and where the Underbell clears her ground (uHer) none stands
function suit(material, { tall, floats }) {
  const [head, body] = material.vertexShader.split('void main() {');
  material.vertexShader = `${head}${floats ? `#define LIVING\n${MIRE}` : 'uniform float uHer;\n'}${tall < 0.04 ? '' : ASIDE}\nvoid main() { vec4 root = aRoot; if (uHer > 0.0) root.w *= smoothstep(uHer - 0.04, uHer + 0.14, length(root.xz))${tall < 0.04 ? '' : ' * aside(root.xyz)'}; ${floats ? 'root.y = max(tide(length(root.xz)), root.y);' : tall < 0.06 ? '' : 'root.w *= smoothstep(0.16, 0.42, distance(root.xyz + vec3(0.0, uTall * root.w * 0.6, 0.0), cameraPosition));'}${body.replaceAll('aRoot', 'root')}`;
}

class Mire {
  // its own bugs in place of the apartment's (content/worlds/wild.kdl, bug … in="mire"), their bodies in mire-bugs.js (loaded once the content is read: boot.js)
  get place() { return 'mire'; }
  bugs() { return import('./mire-bugs.js'); }
  constructor(parts) {
    Object.assign(this, parts);
    const { root, uniforms, spots, land, weave } = this;
    this.meadow = new Meadow(root, uniforms, spots, rng(this.seed + 3), MIRE_PLANTS);
    for (const K of this.meadow.kinds) suit(K.mesh.material, K.kind);
    this.corrupt = new THREE.Color(LOOK.color('jungle-corrupt', '#ff1a0c')); this.halo = LOOK.num('jungle-corrupt-halo', 0.1); this.trail = LOOK.nums('jungle-corrupt-trail', [0.02, 0.6]);
    this.t = 0;              // s into the night
    this.spray = new Spray(root, uniforms);
    this.makeAir(); this.sigh = new Sigh(uniforms.uSigh.value); this.vapour = new Vapour(this);
    this.bell = new Underbell(this); this.animals = new MireAnimals(this);
    this.uniforms = { ...uniforms, ...standsOut() };      // (what fights or hurts here takes these: only the scenery is quieter)
    this.hazards = new Hazards(this);
    this.hush = new Hush(this);
    this.her = new UnderbellModel(this); root.add(this.her.holder); this.her.sleep();      // (the body she fights with, made here so its shaders are ready: underbell.js)
    this.sower = new TreasureSeed(this.root, this.uniforms, { ways: [this.elder.line], dims: [this.uniforms.uPulse.value, this.uniforms.uElderLight.value], land: this.land, crawl: this.crawl, level: (x, z) => this.level(x, z), ripples: this.ripples, most: LIGHT_WAY });
    this.stage = this.makeStage(); this.stage.leaving = new MireLeaving(this); this.opening = new WalkIn(this, (w) => new FallIn(this, w));
    this.plan = [['Mire', [[-PLAY, -PLAY], [PLAY, -PLAY], [PLAY, PLAY], [-PLAY, PLAY]]]];
    this.last = new THREE.Vector3(...this.stage.start); this.stepped = 0; this.slow = 0; this.drip = 0; this.touch = 0; this.size = new THREE.Vector2();
    bus.on('land', ({ pos, drop }) => { this.ripples.push(pos.x, pos.z, 0.045, Math.min(1.4, 0.6 + drop * 4)); weave.pulse(pos.x, pos.z, Math.min(1.1, 0.55 + drop * 2)); weave.spot(weave.press, pos.x, pos.z, 0.14, 1); });
    bus.on('impact', ({ pos }) => weave.spot(weave.press, pos.x, pos.z, 0.2, 0.8));
    bus.on('elite_defeated', ({ elite }) => { if (elite.spec?.top >= 0) this.elder.wake(elite.spec.top); });
    this.ran = 0;            // how far into the night the run is
    // cotton: when light reaches a clump, or a deep breath, it lets a little go
    this.cotton = [];
    const C = spots.cottonstar; for (let i = 0; i < C.length; i += 8) { const x = C[i], y = C[i + 1], z = C[i + 2], tall = 0.075 * C[i + 3]; let ready = 0; const go = (strength) => { if (strength < 0.3 || this.t < ready) return; ready = this.t + 7 + 6 * C[i + 7]; this.spark(x, y + tall, z, 0.014, 2); this.spark(x, y + tall, z, 0.02, 2); }; weave.listen(x, z, go); this.cotton.push({ x, z, go }); }
    this.land.sours.forEach((p) => { p.gas = 0.3 + 0.5 * this.random(); });
  }

  // --- the water: how high it stands here now, how deep it is (below 0: how far over it the ground is), and how sour, 0..1
  level(x, z) { const d = Math.hypot(x, z); return tide(d, this.t) - fallen(d, this.uniforms.uFall.value.x); }
  deep(x, z) { return this.level(x, z) - this.land.at(x, z); }
  sour(x, z) { return this.deep(x, z) > 0 ? smooth(SPILL - 0.12, SPILL + 0.12, this.land.sour(x, z) * (1 - this.uniforms.uFall.value.y)) : 0; }

  makeStage() {
    const { at, slope, shore } = this.land, spots = [], random = this.random, { duration, clock, music, track, treasures, toughness, bugs, xpMult, eliteHp } = STAGE2, { id, power } = STAGE1, { start } = this;
    const flat = (x, z) => { for (let i = 0; i < 8; i++) if (Math.abs(at(x + Math.cos(i * TAU / 8) * 0.05, z + Math.sin(i * TAU / 8) * 0.05) - at(x, z)) > 0.014) return false; return true; };
    // where a Treasure may be: dry, level, clear of what grows and stands here (run.js levelSpot asks it too)
    const open = (x, z) => !(Math.max(Math.abs(x), Math.abs(z)) > PLAY - 0.2 || Math.hypot(x, z) < 0.8 || at(x, z) < 0.058 || slope(x, z) > 0.2 || !flat(x, z) || this.hazards.near(x, z, 0.14));
    const fill = (random, most, apart) => { for (let t = 0; t < 9000 && spots.length < most; t++) {
      const x = (random() * 2 - 1) * (PLAY - 0.2), z = (random() * 2 - 1) * (PLAY - 0.2);
      if (!open(x, z) || spots.some((s) => Math.hypot(s.at[0] - x, s.at[2] - z) < apart)) continue;
      spots.push({ at: [x, at(x, z), z], label: at(x, z) > 0.2 ? 'on high ground' : shore(x, z) < 0.25 ? 'by the water' : 'on a ridge', area: `${x > 0 ? 'east' : 'west'} ${z > 0 ? 'south' : 'north'}` });
    } };
    fill(random, 16, 0.9); fill(rng(99), 40, 0.6);   // (more between them, on dice of their own: a Treasure must find a few near you in any corner, stages.js WILD_REACH)
    return {
      id, duration, clock, music, track, treasures, toughness, power, bugPower: STAGE2.power, bossPower: 1, bugs, xpMult, eliteHp,   // as long as the apartment's act 2, and paced as it is
      signs: ['Mist thick', 'Mist stirring', 'Mist thinning', 'Mist lifting', 'Mist in shreds', 'Mist gone up'],   // how far the night has gone, in place of the hour (run.js)
      name: 'The Acidic Bog', subtitle: 'A test world', rooms: ['Mire'], parts: [],
      test: true,                          // not the apartment's: only a real run through the new world is saved and scored here, a visit is a dev run (run.js wildRun)
      wading: (p) => { const d = this.deep(p.x, p.z); return (d > 0.012 && p.y < this.level(p.x, p.z) - 0.008 && this.sour(p.x, p.z) < 0.3) || (d <= 0 && at(p.x, p.z) > 0 && this.land.water(p.x, p.z) > 0.012); },   // slower in clean water; never in sour, which hurts instead
      downstream: () => 0,                 // still water carries nobody (run.js)
      bed: 'mire', hears: (p) => this.hears(p),   // its own sound (ambience.js)
      night: 2,                            // act 2's bugs come out here, at act 2's Health (`toughness`; run.js nightOf)
      ground: at, hills: at,   // (hills: what the camera looks over, camera.js)
      regrow: (beaten) => { this.elder.sleep(); this.ran = 0; for (const e of this.stage.elites) if (beaten.has(e.kind)) this.elder.wake(e.top, 1); },   // a run picked up part way
      tick: (run, dt) => { if (run.t < this.ran) { this.elder.sleep(); this.stage.leaving.stop(); } this.ran = run.t; this.uniforms.uMistK.value = (this.mist ??= this.uniforms.uMistK.value) * (1 - LIFTS * run.night); this.hush.tick(run); this.hazards.tick(run, dt); }, shun: (x, z) => this.hazards.shun(x, z),   // what it does to whoever is in it, and where bugs won't go (run.js, bug-nav.js)
      start: [start.x, at(start.x, start.z) + 0.002, start.z], face: Math.atan2(-start.x, -start.z),   // on the shelf, the whole bog before it
      boss: this.hush.block(),
      sower: this.sower,                   // the light the Elderbell sends ahead of a scheduled Treasure (run.js scheduleTreasures)
      open, vents: [], climbs: [], walls: [], spots: this.relics.apart(spots), elites: this.elites(),
      exits: Array.from({ length: 26 }, () => { for (;;) { const x = (random() * 2 - 1) * (PLAY - 0.3), z = (random() * 2 - 1) * (PLAY - 0.3); if (at(x, z) > 0.03 && slope(x, z) < 0.4 && Math.hypot(x, z) > 1) return [x, z, shore(x, z) < 0.3 ? 'floor damp' : 'floor shade']; } }),
    };
  }

  // Its own Elites, each on a high ground (land.tops): the Barrowback lies on the steepest, where the mound falls away
  // fastest on every side (its lure and its lunge want a hill to come down). Of the two left, the Gloamwing flies
  // over the wider (its circles want the room; `stands`: where its reeds are) and the Wickmother has the last.
  elites() {
    const { at, tops } = this.land, drop = (t) => { let d = 0; for (let i = 0; i < 12; i++) d += t.y - at(t.x + Math.cos(i * TAU / 12) * 0.7, t.z + Math.sin(i * TAU / 12) * 0.7); return d; };
    const [steep, ...rest] = [...tops].sort((a, b) => drop(b) - drop(a)), [wide, last] = rest.sort((a, b) => b.wide - a.wide), near = 2.15, low = 0.15, box = (s) => (s > 0 ? [near, 3.5] : [-3.5, -near]);
    return [['barrowback', Barrowback, steep], ['gloamwing', Gloamwing, wide], ['wickmother', Wickmother, last]].map(([kind, brain, t]) => {
      const [x0, x1] = box(t.sx), [z0, z1] = box(t.sz);
      return { kind, brain, jungle: this, stands: [[0, 0], [0.5 * t.sx, 0.12 * t.sz], [-0.1 * t.sx, 0.52 * t.sz]], top: tops.indexOf(t), at: [t.x, at(t.x, t.z), t.z], face: Math.atan2(-t.x, -t.z), area: `${t.sx > 0 ? 'east' : 'west'} ${t.sz > 0 ? 'south' : 'north'} high ground`, wake: { min: [x0, t.y - low, z0], max: [x1, t.y + 0.9, z1] } };
    });
  }

  // What of the bog reaches the jelly, for its sound (ambience.js): 0..1, but the sides (-1 left..1 right) and `breath`.
  //   water, side           the stream on the shelf and its fall       calm    0 with a bug close by
  //   sour, sourSide, gas   the nearest Sourpool: 1 at its edge, and how full of gas it is
  //   wade                  in clean water
  //   her, herSide          how near the Underbell is                  breath  -1 drawing in .. 1 letting go
  //   deep, sigh            she is drawing in a deep one                       and how strongly it blows here as it goes by
  hears(p) {
    const H = this.heard ||= { water: 0, side: 0, calm: 1, sour: 0, sourSide: 0, gas: 0, wade: 0, her: 0, herSide: 0, breath: 0, deep: 0, sigh: 0, t: this.t }, W = this.weave, { t } = this;
    let near = 1e9, x = 0, z = 0;
    for (const q of this.land.river) { if (q.y < 0.02 && q.fall < 1) break; const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2 - (q.fall > 1 ? 0.3 : 0); if (d < near) { near = d; x = q.x - p.x; z = q.z - p.z; } }   // (the rest of the river is still)
    H.water = 1 / (1 + Math.max(0, near) * 2.2); H.side = this.aside(x, z);
    near = 9;
    for (const q of this.land.sours) { const u = q.x - p.x, v = q.z - p.z, d = Math.hypot(u, v) - q.edge(Math.atan2(-v, -u)); if (d < near) { near = d; x = u; z = v; H.gas = q.gas; } }
    const F = this.uniforms.uFall.value; H.sour = Math.max(smooth(1.2, 0, near) * (1 - F.x) * (1 - F.y), this.sour(p.x, p.z)); H.sourSide = this.aside(x, z);      // (a pool she has drunk makes no sound)
    H.her = 1 / (1 + Math.max(0, Math.hypot(p.x, p.z) - 0.6) ** 2 * 0.9); H.herSide = this.aside(-p.x, -p.z);
    H.sigh = this.sigh.at(p.x, p.z); H.deep = this.sigh.deep; H.breath = Math.cos(t / BREATH * TAU); H.wade = this.stage.wading(p) ? 1 : 0;
    let fear = 0; for (let k = 0; k < 6; k++) fear = Math.max(fear, W.read(W.fear, p.x + Math.cos(k) * 0.3, p.z + Math.sin(k) * 0.3));
    H.calm += ((fear > 0.25 ? 0 : 1) - H.calm) * (1 - Math.exp(Math.min(0, H.t - t) * 1.8)); H.t = t;
    return H;
  }
  // which side of the picture (x, z) m from the jelly is on: -1 left..1 right, 0 right under it
  aside(x, z) { const yaw = this.yaw || 0; return (x * Math.cos(yaw) - z * Math.sin(yaw)) / Math.max(Math.hypot(x, z), 0.5); }

  // Once a frame, after the camera has moved (the jungle's `update`, and called as it is: main.js)
  update(dt, { player, bugs, camera, color, low, high = false, renderer, glow }) {
    const W = this.weave, P = player.position, U = this.uniforms, R = this.ripples;
    this.t += dt;
    U.uT.value = this.t; this.wind.set(this.t); this.sigh.update(this.t, dt); U.uJ.value.copy(P); wake(U, P, dt); U.uJellyColor.value.copy(color);
    renderer.getDrawingBufferSize(this.size); this.scale.value = this.size.y; this.rim.near(P, high ? 1.8 : 0.9, camera);
    if (dt > 0) {
      const step = Math.hypot(P.x - this.last.x, P.z - this.last.z), near = P.y - this.land.at(P.x, P.z) < 0.03;
      if (step > 0.6) { this.last.copy(P); this.reset(P); }   // put somewhere else (a new run)
      this.last.copy(P);
      if (near) { W.spot(W.press, P.x, P.z, 0.075, 5 * dt); this.stepped += step; if (this.stepped > 0.24) { this.stepped = 0; W.pulse(P.x, P.z, 0.62); } }
      const edge = Math.max(Math.abs(P.x), Math.abs(P.z));
      if (edge > PLAY - 0.09 && (this.touch -= dt) <= 0) { this.touch = 0.9; const q = (PLAY + 0.04) / edge; W.pulse(P.x * q, P.z * q, 0.8); }
      for (const e of bugs) if (!e.dead && !e.proxy && Math.abs(e.pos.x - P.x) < 2.4 && Math.abs(e.pos.z - P.z) < 2.4) glow.hold(EMBER.set(e.pos.x, e.pos.y + e.r * 0.6, e.pos.z), this.corrupt, e.r * 5, this.halo * (1 - 0.9 * (e.sleep || 0)) * (0.85 + 0.15 * Math.sin(this.t * 5 + e.pos.x * 9)));
      if ((this.slow -= dt) <= 0) {        // the slower things, ten times a second
        this.slow = 0.1;
        for (const e of bugs) if (!e.dead && !e.proxy && Math.abs(e.pos.x - P.x) < 2.2 && Math.abs(e.pos.z - P.z) < 2.2) W.spot(W.fear, e.pos.x, e.pos.z, this.trail[0] + e.r, 0.4, e.T.fly ? 0.35 : this.trail[1]);
        this.seep(); this.blow(P); this.vapour.update(bugs, camera.position);
      }
      this.stirWater(dt, P, step / dt, bugs);
      const ctx = this.ctx ||= {}; ctx.player = player; ctx.P = P; ctx.speed = step / dt; ctx.bugs = bugs; ctx.glow = glow; ctx.camera = camera; ctx.low = low;
      this.elder.update(dt); this.hush.update(glow); this.bell.update(dt, ctx); this.hazards.update(dt, ctx); this.animals.update(dt, ctx);
      this.sower.update(dt, glow, W); W.update(dt);
    }
    lightOpenAir(this, camera);
    this.yaw = Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10]);
    this.meadow.update(camera, dt, low ? 0.45 : 1, ROOM);
    this.floor.update(dt, P, camera, ROOM - this.meadow.triangles);
  }

  // gas gathers in the Sourpools, and a little of it is always coming up: a deep breath going over one fetches up a lot more
  seep() {
    const { x: gone, y: clear } = this.uniforms.uFall.value;
    for (const p of this.land.sours) {
      if (gone > 0 || clear > 0) { p.gas = Math.max(0, p.gas - 0.09); continue; }      // (nothing to rot in: mire-hush.js)
      const blow = this.sigh.at(p.x, p.z); p.gas = Math.min(1, p.gas + 0.0012 + 0.006 * blow);
      for (let n = this.random() < 0.05 + 0.12 * p.gas ? 1 : 0, k = n + (this.random() < blow ? 1 : 0) + (this.random() < blow ? 1 : 0); k > 0; k--) { const a = this.random() * TAU, r = p.r * 0.8 * Math.sqrt(this.random()), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; this.spark(x, this.level(x, z) + 0.004, z, 0.006, 1); this.ripples.push(x, z, 0.012, 0.25); }
    }
  }

  // a deep breath's front, where it goes by near the jelly: it roughens the water and takes the cotton with it
  blow(P) {
    const r = this.sigh.now.x, a = Math.atan2(P.z, P.x), l = Math.hypot(P.x, P.z);
    if (this.sigh.now.y <= 0 || Math.abs(r - l) > 1) return;
    for (let i = 0; i < 5; i++) { const b = a + (this.random() - 0.5) * 1.2 / Math.max(l, 0.6), d = r + (this.random() - 0.5) * 0.3, x = Math.cos(b) * d, z = Math.sin(b) * d; if (this.deep(x, z) > 0.004) this.ripples.push(x, z, 0.02 + 0.02 * this.random(), 0.7); }
    for (const c of this.cotton) if ((c.x - P.x) ** 2 + (c.z - P.z) ** 2 < 4 && this.sigh.at(c.x, c.z) > 0.6 && this.random() < 0.05) c.go(1);
  }

  stirWater(dt, P, speed, bugs) {
    const R = this.ripples, low = (x, y, z) => y - this.land.at(x, z) < 0.03;
    R.move(P.x, P.z);
    if (low(P.x, P.y, P.z)) R.push(P.x, P.z, 0.036, Math.min(9, 0.9 + speed * 22) * dt * (1 + 0.8 * Math.sin(this.t * 5)));
    for (const e of bugs) if (!e.dead && !e.proxy && low(e.pos.x, e.pos.y, e.pos.z)) R.push(e.pos.x, e.pos.z, 0.02, 4 * dt * (0.5 + 0.5 * Math.sin(this.t * 17 + e.pos.x * 40)));
    if ((this.drip -= dt) <= 0) { this.drip = 0.25 + this.random() * 0.6; const a = this.random() * TAU, d = 0.15 + 0.4 * this.random(), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (this.deep(x, z) > 0.004) R.push(x, z, 0.014, 0.3); }
    R.update(dt);
  }

  reset(P) { this.ripples.clear(); this.weave.clear(); this.sigh.still(); this.stepped = 0; for (const part of [this.bell, this.hazards, this.animals]) part.reset(P); }

  // Once she is beaten the bog fills again, k of the way (0..1), from her out: the same water, clear now and never sour (the boss fight calls it)
  refill(k) { this.uniforms.uFall.value.set(1 - k, 1, 0, 0); }

  // --- what floats: spores everywhere, a little ash going up here and there (off the dead trees, and off her), and what things throw (a ring of slots; the shader flies each from its birth)
  makeAir() {
    const n = SPORES + PUFFS, g = new THREE.BufferGeometry(), from = new Float32Array(n * 4), way = new Float32Array(n * 4), kind = new Float32Array(n), random = this.random, land = this.land;
    const foot = land.river.find((p, i, R) => p.fall > 1 && !(R[i + 1]?.fall > 1));
    for (let i = 0; i < SPORES; i++) { let x = (random() * 2 - 1) * PLAY, z = (random() * 2 - 1) * PLAY, y = Math.max(0, land.at(x, z)) + 0.03 + random() * 0.34; if (i < 60 && foot) { const a = random() * TAU, d = 0.24 * Math.sqrt(random()); x = foot.x + Math.cos(a) * d; z = foot.z + Math.sin(a) * d; y = 0.02 + 0.24 * random() ** 2; } from.set([x, y, z, -1], i * 4); way.set([0, 0, 0, random()], i * 4); kind[i] = i < 60 || random() < 0.4 ? 3 : 2; }
    const [some, bright] = LOOK.nums('mire-ash-drift', [0.3, 1.3]), ash = Math.round(SPORES * some);
    for (let i = 60; i < Math.min(SPORES, 60 + ash); i++) {      // (how far it goes up, how fast, how it turns)
      const s = i % 3 ? this.snags[i % this.snags.length] : null, a = random() * TAU, d = s ? 0.05 + 0.4 * random() : 0.7 + 0.8 * random(), x = (s ? s.x : 0) + Math.cos(a) * d, z = (s ? s.z : 0) + Math.sin(a) * d;
      from.set([x, Math.max(0, land.at(x, z)) + 0.01, z, -1], i * 4); way.set([0.4 + 0.35 * random(), 0.02 + 0.022 * random(), 1.2 + 2 * random(), random()], i * 4); kind[i] = 4;
    }
    for (let i = SPORES; i < n; i++) from[i * 4 + 3] = -100;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aFrom', this.from = new THREE.BufferAttribute(from, 4).setUsage(THREE.DynamicDrawUsage));   // where, and when it was thrown (-1: a spore, always there)
    g.setAttribute('aWay', this.way = new THREE.BufferAttribute(way, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aKind', this.kind = new THREE.BufferAttribute(kind, 1).setUsage(THREE.DynamicDrawUsage));   // 0 sap, 1 gas (sour, rises), 2 fluff (pale, drifts far), 3 teal, 4 ash (a flake, always there)
    this.scale = { value: 400 };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      name: 'mire air', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms: { ...this.uniforms, uScale: this.scale, uFluff: { value: lit('mire-fluff', '#d8dccb') }, uAsh: { value: lit('mire-ash', '#cfc4b6').multiplyScalar(bright) } },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float uT, uScale; uniform vec2 uSigh; uniform vec3 uJ, uPulse, uNectar, uSour, uFluff, uAsh; attribute vec4 aFrom, aWay; attribute float aKind; varying vec3 vC; varying vec4 vFlake;
        void main() {
        float s = aWay.w * 6.283, age = uT - aFrom.w, gas = step(0.5, aKind) * step(aKind, 1.5), fluff = step(1.5, aKind) * step(aKind, 2.5); vec3 p = aFrom.xyz; float on, size;
        vC = aKind < 0.5 ? uNectar : aKind < 1.5 ? uSour : aKind < 2.5 ? uFluff * 0.6 : aKind < 3.5 ? uPulse : uAsh; vFlake = vec4(1.0, 0.0, 1.0, 0.0);
        if (aKind > 3.5) {      // ash: slowly up, turning over as it goes, so it shows now flat and now edge on; only beyond the jelly, never across it
          float u = fract(uT * aWay.y / aWay.x + aWay.w), a = uT * aWay.z * 0.4 + s;
          p += vec3(0.05 * sin(u * 9.0 + s) + 0.05 * u, u * aWay.x, 0.05 * cos(u * 7.0 + s * 2.0)); size = 0.009 + 0.008 * fract(aWay.w * 7.3);
          on = 0.6 * smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.7, u) * smoothstep(-0.05, 0.25, distance(p, cameraPosition) - distance(uJ, cameraPosition)); vFlake = vec4(cos(a), sin(a), 0.22 + 0.78 * abs(sin(uT * aWay.z + s)), 1.0);
        } else if (aFrom.w == -1.0) { p += vec3(sin(uT * (0.2 + aWay.w * 0.7) + s) + 0.6 * sin(uT * 0.11 + s * 3.0), sin(uT * (0.4 + aWay.w * 0.5) + s * 2.0) * 0.6, cos(uT * (0.2 + aWay.w * 0.6) + s)) * 0.07; on = 0.1 + 0.3 * pow(0.5 + 0.5 * sin(uT * (0.7 + aWay.w) + s * 3.0), 2.0); size = 0.003; }
        else {
          float life = 2.6 + 3.4 * fluff + 0.8 * gas, k = clamp(age / life, 0.0, 1.0);
          p += aWay.xyz * (1.0 - exp(-age * 2.2)) + vec3(0.05, 0.03 * sin(s + age * 2.0), 0.03) * age * (0.5 + fluff) + vec3(0.02 * sin(age * 3.0 + s), 0.055 * age, 0.02 * cos(age * 2.6 + s)) * gas;
          on = age >= 0.0 && age < life ? (1.0 - k) * (1.0 - k) * mix(1.3, 0.8, fluff) : 0.0; size = mix(0.0075, 0.0055, max(gas, fluff)) * (1.0 + gas * k * 1.4);
        }
        float r = length(p.xz) - uSigh.x; p += vec3(normalize(p.xz + 1e-4), 0.25).xzy * 0.13 * uSigh.y * smoothstep(0.25, -0.1, r) * smoothstep(-1.5, -0.2, r);   // a deep breath takes them along
        vec3 d = p - uJ - vec3(0.0, 0.04, 0.0); p += normalize(d + 1e-4) * smoothstep(0.18, 0.0, length(d)) * 0.08;   // they part round the jelly
        vC *= on;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition; gl_PointSize = on > 0.0 ? max(1.5, size * uScale / -mvPosition.z) : 0.0;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        ${CALM}uniform float uEmit; varying vec3 vC; varying vec4 vFlake;
        void main() {
        #include <logdepthbuf_fragment>
        vec2 q = gl_PointCoord - 0.5; q = vec2(q.x * vFlake.x + q.y * vFlake.y, (q.y * vFlake.x - q.x * vFlake.y) / vFlake.z); float d = length(q) * 2.0;
        float a = max(0.0, exp(-d * d * 4.0) - 0.018), flake = smoothstep(0.85, 0.35, d); gl_FragColor = vec4(vC * mix(a * 1.6 * uEmit, flake, vFlake.w), mix(a, flake, vFlake.w));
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
    sent(this.from, i); sent(this.way, i); sent(this.kind, i);
  }
}
