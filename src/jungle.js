// The living jungle (?jungle=1): a hidden test world in place of act 1's apartment. A new one grows on every load.
//
// Built here from a seed: the land (jungle-land.js), its Heartroots, stones and pools, the threads of the Weave
// between them (jungle-weave.js), the plants (jungle-plants.js) and the animals (jungle-animals.js), and the stage
// the run plays on it. Then `update` is where the game touches it: the jelly's steps and landings set off pulses,
// bugs frighten it, and a fallen bug feeds an Afterbloom. None of it changes a fight: it hurts nothing and heals nothing.
//
// Its story, which can be watched going round: a pulse makes the Puffcaps breathe out nectar; Lacewings drink it and carry it
// to the Lanterns; a Lantern that has had enough opens, and its Glimmers take the light down to a pool; a full pool pays
// it out along the roots; a Heartroot that has taken in enough sends a great pulse out, and the Puffcaps breathe again.
// Bugs break the ring wherever they walk, and an Elite holds a whole high ground sick. Take them away and it mends itself.
//
//   ?jungle=1   a new jungle each load      ?jungle=7   always jungle number 7 (stories use this)
import { weatherGround } from './ground-drift.js';
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { bus } from './events.js';
import { sfx } from './sfx.js';
import { STAGE1 } from './stage1.js';
import { CELL, FOOTING, HALF, N, PLAY, cut, lost, makeLand, noise, rng, smooth, trailTo } from './jungle-land.js';
import { Weave, SIZE } from './jungle-weave.js';
import { CALM, calmOf, jungleUniforms, SHARED, landMaterial, lit, standsOut, wake } from './jungle-shader.js';
import { WIND, Wind } from './jungle-wind.js';
import { Rain } from './jungle-rain.js';
import { along, litter, tread, wear } from './jungle-trails.js';
import { River } from './jungle-river.js';
import { Banks, chimney } from './jungle-bank.js';
import { Pools, Ripples, dig, waterUniforms } from './jungle-water.js';
import { Veilcrane } from './veilcrane.js';
import { Lampback } from './lampback.js';
import { Loomwalker } from './loomwalker.js';
import { Elder, FOOT, THICK, stepOut } from './jungle-elder.js';
import { TreasureSeed } from './treasure-seed.js';
import { Rim, rimLine } from './jungle-rim.js';
import { buildGrove } from './jungle-grove.js';
import { LastMinute } from './jungle-last.js';
import { AFTERBLOOM, Meadow, PLANTS, REGIONS, RICH, RICH_PLANTS, grow, livingMesh, thin } from './jungle-plants.js';
import { Animals } from './jungle-animals.js';
import { Floor } from './jungle-floor.js';
import { Beams } from './jungle-beams.js';
import { HIDDEN, upload } from './batch.js';
import { Crawl } from './bug-crawl.js';
import { Company } from './jungle-company.js';
import { Afar, parted, plotOf } from './jungle-afar.js';
import { Leaving } from './jungle-leaving.js';
import { Hollow, Grab, GRAB_SECS, RAD } from './jungle-hollow.js';
import { shadePicture } from './shore-salt.js';
import { Tanglecrown } from './tanglecrown.js';
import { Birth, LAND } from './jungle-birth.js';
import { layRelics } from './rival-relics.js';
import { corruption, hills } from './vfx.js';

const TAU = Math.PI * 2, TILE = 44;      // squares a side of one piece of ground (N / TILE pieces each way: the plots of jungle-afar.js)
const TRAILS = 20, HEARTS = 6, STONES = 30, POOLS = 14, BLOOMS = 40, PUFFS = 320, SPORES = 700;
const WANES = LOOK.num('jungle-moon-wanes', 0.35);   // how much of its moonlight has gone by the end of the night
const ROOM = 168000;   // triangles for the plants and the floor's litter together, at the most (4,000 went to the roots at the edge)
const PICTURE = 312000;   // and for the whole picture: where the rest of it takes more (a corner, an Elite, the whole map in view), the plants get what is left
const EMBER = new THREE.Vector3(), UNSEEN = new THREE.MeshBasicMaterial({ visible: false });

const SICK = 1.9;                                    // m: the last of a root, which an Elite may have poisoned (jungle-elder.js): no gold light goes there
export function buildJungle(scene, seed) {
  const random = rng(seed * 7919 + 13), land = makeLand(seed), { at, slope, shore } = land, weave = new Weave();
  const root = new THREE.Group(); root.name = 'The living jungle'; scene.add(root);
  const spread = (many, gap, ok, first = []) => {   // places at least `gap` apart
    const out = [...first];
    for (let t = 0; t < 900 && out.length < many; t++) { const x = (random() * 2 - 1) * PLAY, z = (random() * 2 - 1) * PLAY; if (Math.hypot(x, z) > 0.75 && out.every((p) => Math.hypot(p.x - x, p.z - z) > gap) && ok(x, z)) out.push({ x, z, y: at(x, z) }); }
    return out;
  };

  // kept open: the roads, the high grounds' middles, the Elderbell's clearing, and where the jelly comes down in it, in the gap between them
  const { tops, roads } = land, start = (() => { const x = -Math.sign(tops.reduce((n, t) => n + t.sx, 0)) * LAND * Math.SQRT1_2, z = -Math.sign(tops.reduce((n, t) => n + t.sz, 0)) * LAND * Math.SQRT1_2; return { x, z }; })();
  const open = (x, z, road, top) => roads.every((r) => r.every(([a, b]) => Math.hypot(a - x, b - z) > road)) && tops.every((t) => Math.hypot(t.x - x, t.z - z) > top) && Math.hypot(start.x - x, start.z - z) > 0.35;
  // --- what stands in the way: Heartroots and stones. One that would shut part of the map off is left out
  const solid = new Uint8Array(N * N);
  const block = (list) => { for (const [x, z, r] of list) { const n = Math.ceil(r / CELL) + 1, ci = Math.round((x + HALF) / CELL), cj = Math.round((z + HALF) / CELL); for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) if (i >= 0 && j >= 0 && i < N && j < N && Math.hypot((i + 0.5) * CELL - HALF - x, (j + 0.5) * CELL - HALF - z) < r) solid[j * N + i] = 1; } };
  const parts = [];   // [x, z, shape(coarse)] each: coarse for where it is far off (jungle-afar.js)
  const place = (prints, build) => {
    const was = solid.slice();
    block(prints);
    if (lost(land.H, solid).length || cut(land.H, solid).length) { solid.set(was); return false; }
    parts.push(...build());
    return true;
  };
  const feet = roads.map((r) => { const [x, z] = stepOut(r), l = Math.hypot(x, z); return { x: x / l * FOOT, z: z / l * FOOT, y: at(x / l * FOOT, z / l * FOOT) }; });   // (the Elderbell's)
  block(feet.map((f) => [f.x, f.z, THICK + 0.035]));
  const hearts = spread(HEARTS, 1.7, (x, z) => slope(x, z, 0.12) < 0.45 && shore(x, z) > 0.35 && open(x, z, 0.5, 1.3) && Math.max(Math.abs(x), Math.abs(z)) < PLAY - 0.45).filter((h) => {
    h.r = 0.095 + random() * 0.03;
    const roots = Array.from({ length: 6 }, (_, i) => rootPath(h, i / 6 * TAU + random() * 0.6, 0.32 + random() * 0.3));
    return place([[h.x, h.z, h.r + 0.05], ...roots.flatMap((p) => p.slice(0, 4).map((q) => [q.x, q.z, q.r + 0.035]))], () => [[h.x, h.z, bulb(h)], ...roots.map((p) => [h.x, h.z, (coarse) => (coarse ? tube(p, 7, 3) : tube(p))])]);
  });
  const stones = spread(STONES, 0.5, (x, z) => slope(x, z, 0.08) < 1.3 && open(x, z, 0.24, 1.05) && hearts.every((h) => Math.hypot(h.x - x, h.z - z) > 0.45)).filter((s) => { s.r = 0.035 + random() ** 2 * 0.1; return place([[s.x, s.z, s.r + 0.035]], () => [[s.x, s.z, stone(s)]]); });

  function rootPath(h, a, len) {
    const out = []; let { x, z } = h;
    for (let i = 0; i <= 9; i++) { const u = i / 9, r = h.r * 0.42 * (1 - u) ** 0.8 + 0.004; out.push({ x, z, y: at(x, z) + r * (0.45 - 0.9 * u), r }); a += (random() - 0.5) * 0.7; x += Math.cos(a) * len / 9; z += Math.sin(a) * len / 9; }
    return out;
  }
  function tube(path, nu = 22, nv = 7, is = 1) {
    const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(p.x, p.y, p.z))), g = new THREE.TubeGeometry(curve, nu, 1, nv), P = g.attributes.position, last = path.length - 1;
    for (let i = 0; i <= nu; i++) { const c = curve.getPointAt(i / nu), s = i / nu * last, q = path[Math.min(last - 1, Math.floor(s))], n = path[Math.min(last, Math.floor(s) + 1)], r = q.r + (n.r - q.r) * (s % 1); for (let j = 0; j <= nv; j++) { const k = i * (nv + 1) + j; P.setXYZ(k, c.x + (P.getX(k) - c.x) * r, c.y + (P.getY(k) - c.y) * r, c.z + (P.getZ(k) - c.z) * r); } }
    return bark(g, is, curve.getLength(), 0.12 * Math.max(1, Math.round(TAU * Math.max(...path.map((p) => p.r)) / 0.12)));
  }
  // a Heartroot: a knotted bulb, narrow-waisted, split into lobes
  function bulb({ x, z, r }) {
    const twist = random() * TAU, tall = 0.17 + random() * 0.07;
    return (coarse) => {
      const n = coarse ? 7 : 11, g = new THREE.LatheGeometry(Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return new THREE.Vector2(Math.max(0.0005, r * (1.35 - 0.75 * smooth(0, 0.28, u) + 0.42 * Math.sin(Math.PI * smooth(0.2, 1, u))) * (u < 1 ? 1 : 0.01) * (1 - 0.35 * smooth(0.8, 1, u))), tall * u); }), coarse ? 12 : 30), P = g.attributes.position;
      for (let k = 0; k < P.count; k++) { const a = Math.atan2(P.getZ(k), P.getX(k)), h = P.getY(k) / tall, m = 1 + (0.1 + 0.1 * h) * Math.sin(a * 5 + twist + h * 2.6); P.setXYZ(k, x + P.getX(k) * m, at(x, z) - 0.03 + P.getY(k), z + P.getZ(k) * m); }
      return bark(g, 1, tall * 1.3, 0.12 * Math.round(TAU * r * 1.1 / 0.12), true);
    };
  }
  function stone({ x, z, r }) {
    const n = noise(rng((random() * 1e9) | 0)), flat = 0.55 + random() * 0.35, long = 0.9 + random() * 0.5, a = random() * TAU, y = at(x, z);
    return (coarse) => {
      const g = new THREE.IcosahedronGeometry(1, coarse ? 1 : r < 0.06 ? 2 : 3), P = g.attributes.position;
      for (let k = 0; k < P.count; k++) { const X = P.getX(k), Y = P.getY(k), Z = P.getZ(k), m = r * (1 + 0.55 * n(X * 1.3 + Y, Z * 1.3 - Y * 0.7)), u = X * long; P.setXYZ(k, x + (u * Math.cos(a) - Z * Math.sin(a)) * m, y - r * 0.12 + Y * m * flat, z + (u * Math.sin(a) + Z * Math.cos(a)) * m); }
      return bark(g, 0);
    };
  }
  // long, round: how far its uvs run along it and round it (m; round it a whole number of the bark picture's repeats, 0.12). standing: it grows up its v
  function bark(g, is, long = 0, round = 0, standing = false) {
    const uv = (g.index ? g.toNonIndexed() : g).attributes.uv;
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    g = mergeVertices(g, 1e-5);   // (smooth over the seam and between faces)
    g.computeVertexNormals();
    g = g.toNonIndexed();
    const way = new Float32Array(uv.count * 3);
    for (let k = 0; k < uv.count; k++) way.set([is, (standing ? uv.getY(k) : uv.getX(k)) * long, (standing ? uv.getX(k) : uv.getY(k)) * round], k * 3);
    g.setAttribute('aBark', new THREE.BufferAttribute(way, 3));
    return g;
  }

  // --- pools: hollows dug where the ground is nearly level, as deep as leaves every spot within reach
  let pools = spread(POOLS, 0.75, (x, z) => slope(x, z, 0.12) < 0.24 && shore(x, z) > 0.4 && open(x, z, 0.42, 1.05) && Math.max(Math.abs(x), Math.abs(z)) < PLAY - 0.4).map((p) => ({ ...p, r: 0.12 + 0.14 * random() ** 1.5 }))
    .filter((p) => !stones.concat(hearts).some((s) => Math.hypot(s.x - p.x, s.z - p.z) < s.r + p.r * 1.5 + 0.06));
  const level = land.H.slice(), nPool = noise(rng(seed + 9));
  for (const p of pools) { p.y = Infinity; for (let i = 0; i < 12; i++) p.y = Math.min(p.y, at(p.x + Math.cos(i * TAU / 12) * p.r, p.z + Math.sin(i * TAU / 12) * p.r)); p.y -= 0.004; p.deep = Math.min(0.055, p.r * 0.26); }
  for (let go = 0; go < 4; go++) {
    land.H.set(level);
    for (const p of pools) dig(land.H, p, N, CELL, nPool);
    const shut = [...lost(land.H, solid), ...cut(land.H, solid)].map((k) => [(k % N + 0.5) * CELL - HALF, (((k / N) | 0) + 0.5) * CELL - HALF]);
    if (!shut.length) break;
    pools = go > 1 ? [] : pools.filter((p) => !shut.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < p.r * 1.7 + 0.25));   // (one that shuts ground off isn't dug)
  }

  // --- the Weave's threads: Heartroot to Heartroot, with side threads that wander off to the stones and pools
  const threads = [], wander = noise(rng(seed + 5));
  const run = (a, b, wide, main = false) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.035), out = [];
    for (let i = 0; i <= n; i++) { const u = i / n, k = Math.sin(Math.PI * u) * 0.34, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u; out.push([Math.max(-HALF + 0.1, Math.min(HALF - 0.1, x + k * wander(x * 1.4, z * 1.4))), Math.max(-HALF + 0.1, Math.min(HALF - 0.1, z + k * wander(z * 1.4 + 30, x * 1.4)))]); }
    threads.push({ line: out, wide, main });
  };
  // (the Elderbell's roots run along the roads, and the Heartroots join on to them)
  for (const r of roads) threads.push({ line: r, wide: 1, main: true, root: true });
  const joined = roads.flatMap((r) => r.filter((_, i) => i % 9 === 4).map(([x, z]) => ({ x, z }))), rest = hearts.slice();
  while (rest.length) { let best = null; for (const a of joined) for (const b of rest) { const d = Math.hypot(a.x - b.x, a.z - b.z); if (!best || d < best.d) best = { a, b, d }; } run(best.a, best.b, 1, true); joined.push(best.b); rest.splice(rest.indexOf(best.b), 1); }
  for (const h of hearts) { const o = hearts.filter((q) => q !== h).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[1]; if (o) run(h, o, 0.8, true); }
  for (const p of [...stones, ...pools, ...spread(26, 0.6, () => true)]) {
    let best = null;
    for (const T of threads) for (let i = 0; i < T.line.length; i += 4) { const d = Math.hypot(T.line[i][0] - p.x, T.line[i][1] - p.z); if (!best || d < best.d) best = { d, x: T.line[i][0], z: T.line[i][1] }; }
    if (best && best.d > 0.1) run(best, p, 0.6);
  }
  for (const [x, z] of rimLine()) weave.spot(weave.thread, x, z, 0.1, 1.4);   // (and one all the way round, in the wall's roots)
  for (const { line, wide } of threads) for (const [x, z] of line) weave.spot(weave.thread, x, z, 0.085, wide * 1.4);

  // --- trails worn by what lives here: between the pools, the stones, the Heartroots and the high ground, sharing the ways already worn.
  // They go up a cliff by its ramp, so they show the way. `wide`: half how wide it is worn, from a way hardly used to a busy one
  const blocked = (x, z, r) => pools.some((p) => Math.hypot(p.x - x, p.z - z) < p.r * 1.15 + r) || hearts.some((h) => Math.hypot(h.x - x, h.z - z) < h.r * 1.05 + r) || stones.some((s) => Math.hypot(s.x - x, s.z - z) < s.r * 0.8 + r), taken = (x, z, r) => shore(x, z) < r || blocked(x, z, r);
  // (a trail keeps off stones and the sides of faces, where the jelly would slip, and off the edges of them if it can)
  const hard = (x, z) => slope(x, z) > FOOTING || blocked(x, z, 0.06) || stones.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 0.05) ? Infinity : [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => slope(x + a * 0.035, z + b * 0.035) > 0.8) ? 6 : shore(x, z) < 0 ? 3 : 0;   // (and out of the river, but for a ford)
  const square = (x, z) => Math.floor((z + HALF) / CELL) * N + Math.floor((x + HALF) / CELL);
  const rough = Float32Array.from({ length: N * N }, (_, k) => hard((k % N + 0.5) * CELL - HALF, (((k / N) | 0) + 0.5) * CELL - HALF));
  const worn = new Uint8Array(N * N), trails = roads.map((line) => ({ line, wide: 0.105, road: true })), ends = [...pools, ...hearts, ...stones].sort(() => random() - 0.5);
  const peaks = Array.from({ length: 60 }, () => { const x = (random() * 2 - 1) * (PLAY - 0.3), z = (random() * 2 - 1) * (PLAY - 0.3); return { x, z, y: at(x, z) }; }).filter((p) => slope(p.x, p.z) < 0.3).sort((a, b) => b.y - a.y);
  for (const r of roads) for (const [x, z] of r) worn[square(x, z)] = 1;
  for (let i = 0; i < TRAILS; i++) {
    const to = i % 3 ? ends[i % ends.length] : peaks[i] || ends[i], from = ends.filter((e) => Math.hypot(e.x - to.x, e.z - to.z) > 2.2)[i * 3 % 11] || { x: 0, z: 0 };
    // beside each end, on a side of it a trail can run to
    const beside = (e) => { let x, z; for (let k = 0, a = random() * TAU; k < 16; k++, a += TAU / 16) { x = e.x + Math.cos(a) * ((e.r || 0) + 0.12); z = e.z + Math.sin(a) * ((e.r || 0) + 0.12); if (hard(x, z) < Infinity) break; } return { x, z }; };
    const start = beside(from);
    let line = trailTo(land.H, rough, worn, beside(to))(start.x, start.z);
    if (!line || line.length < 16) continue;
    for (const [x, z] of line) worn[square(x, z)] = 1;
    const raw = line, steep = () => { let most = 0, was = null; along(line, 0.05, (x, z) => { const y = at(x, z); if (was !== null) most = Math.max(most, Math.abs(y - was) / 0.05); was = y; }); return most; };
    for (const passes of [24, 12, 5, 0]) {       // smoothed as far as it stays off the steep parts
      line = raw;
      for (let k = 0; k < passes; k++) line = line.map((p, n) => {
        const b = line[n - 1] || p, c = line[n + 1] || p, q = [(b[0] + 2 * p[0] + c[0]) / 4, (b[1] + 2 * p[1] + c[1]) / 4];
        return rough[square(...q)] <= rough[square(...p)] ? q : p;
      });
      if (steep() < 0.8) break;
    }
    trails.push({ line, wide: [0.095, 0.05, 0.075][i % 3] });
  }
  // trodden into the ground, as deep as leaves every spot within reach
  const fresh = land.H.slice();
  for (const share of [1, 0.6, 0.3]) { wear(land.H, trails, seed, share); if (!lost(land.H, solid).length && !cut(land.H, solid).length) break; land.H.set(fresh); }

  // (where a trail has worn a pool's bank down, its water stands lower)
  for (const p of pools) for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, r = p.shore(a) + 0.04; p.y = Math.min(p.y, at(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r) - 0.002); }

  // --- what a spot is like, for the plants to choose by. The main threads are the open ways through the jungle, a dozen centimetres wide
  const trail = new Float32Array(SIZE * SIZE), bare = new Float32Array(SIZE * SIZE);
  for (const { line, main } of threads) if (main) for (const [x, z] of line) weave.spot(trail, x, z, 0.24, 1.7);
  tread(trails, seed, (x, z, r) => weave.spot(bare, x, z, r * 1.1 + 0.03, 1.3));
  const foot = rimLine().map(([x, z]) => [x * 0.982, z * 0.982]);   // (the wall's foot is kept bare: a clear line where the way ends)
  for (const [x, z] of foot) weave.spot(bare, x, z, 0.09, 1);
  const nThick = noise(rng(seed + 1)), nWet = noise(rng(seed + 2));
  const banks = new Banks(land, seed);
  const nearest = (list, x, z) => { let d = 9; for (const p of list) d = Math.min(d, Math.hypot(p.x - x, p.z - z) - (p.r || 0)); return d; };
  // S.edge: 1 where tall plants stand out of the way, at the foot of a cliff, against a Heartroot or a big stone, and outside the walls
  const big = [...hearts, ...stones.filter((s) => s.r > 0.07)];
  const edge = (x, z) => {
    const y = at(x, z), wall = Math.max(at(x + 0.16, z), at(x - 0.16, z), at(x, z + 0.16), at(x, z - 0.16)) - y;
    return Math.max(smooth(0.16, 0.26, wall), smooth(0.2, 0.08, nearest(big, x, z)), smooth(-0.1, 0.1, Math.max(Math.abs(x), Math.abs(z)) - PLAY));
  };
  // which region a spot belongs to: a share of each of the four, dealt to the corners, even in the middle and run together along a wandering line
  const regions = Object.values(REGIONS).map((r) => [random(), r]).sort((a, b) => a[0] - b[0]).map(([, r]) => r), nRegion = noise(rng(seed + 6));
  const share = (x, z) => {
    const e = smooth(-0.5, 0.5, x + 0.9 * nRegion(x / 1.1, z / 1.1)), s = smooth(-0.5, 0.5, z + 0.9 * nRegion(z / 1.1 + 20, x / 1.1)), k = smooth(0.45, 1.4, Math.hypot(x, z));
    return [(1 - e) * (1 - s), e * (1 - s), (1 - e) * s, e * s].map((w) => 0.25 + (w - 0.25) * k);
  };
  const here = (x, z) => {
    const low = (at(x + 0.35, z) + at(x - 0.35, z) + at(x, z + 0.35) + at(x, z - 0.35)) / 4 - at(x, z), start = smooth(0.45, 0.95, Math.hypot(x, z));
    let w;
    return {
      likes(name) { w ||= share(x, z); let sum = 0; for (let q = 0; q < 4; q++) sum += w[q] * (regions[q].likes[name] ?? regions[q].rest); return sum; },
      thick: Math.min(1, Math.max(0, (0.46 + 0.95 * nThick(x / 0.95, z / 0.95)) * (0.35 + 0.65 * start))), wet: smooth(0, 0.12, low + 0.1 * nWet(x, z)), low, slope: slope(x, z), thread: weave.read(weave.thread, x, z), trail: Math.max(weave.read(trail, x, z), 1 - start), worn: weave.read(bare, x, z), heart: nearest(hearts, x, z), pool: Math.min(shore(x, z), nearest(pools, x, z)), get bar() { const e = land.river.edge(x, z); return e && e.p.run ? (1 - smooth(0.35, 0.6, e.cut)) * smooth(-0.045, -0.02, e.off) * smooth(0.06, 0.03, e.off) : 0; }, get edge() { return edge(x, z); } };
  };
  const crowded = new Float32Array(SIZE * SIZE), crowd = { near: (x, z) => weave.read(crowded, x, z), add(x, z, r, name) { weave.spot(crowded, x, z, r, 0.9); company.add(x, z, name); } };
  const company = new Company(here, seed, weave, bare);   // (who stands with whom)
  for (const b of hearts) crowd.add(b.x, b.z, b.r + 0.16, 'heart');
  for (const b of stones) crowd.add(b.x, b.z, b.r + 0.16, 'rock');
  const spots = thin(grow(random, here, (x, z) => banks.height(x, z), taken, crowd, company.settle(PLANTS, crowd))), wild = (kinds) => grow(rng(seed + 21), here, (x, z) => banks.height(x, z), (x, z, r) => taken(x, z, r) || relics.near(x, z, 0.05 + r), crowd, company.settle(kinds, crowd));

  // --- the light and shade the plants throw on the ground, painted once
  const uniforms = Object.assign(jungleUniforms(weave), calmOf('jungle')), wind = new Wind(uniforms.uNoise.value);
  const bearing = uniforms.uMoonDir.value;
  uniforms.uForestWay = { value: new THREE.Vector2(bearing.x, bearing.z).normalize() };
  uniforms.uForestShade = { value: uniforms.uHaze.value.clone() };
  uniforms.uForestLight = { value: lit('jungle-moon-haze', '#315263') };
  Object.assign(uniforms, wind.uniforms);   // (one wind for everything: jungle-wind.js)
  corruption.on = true; corruption.uT = uniforms.uT;   // (before any bug is built)
  // (the animals live in the lanterns and the hushbells, so those stay as they are and a relic keeps clear of them)
  const homely = ['lantern', 'hushbell'], byHome = (x, z) => homely.some((name) => { const s = spots[name]; for (let i = 0; i < s.length; i += 8) if (Math.hypot(s[i] - x, s[i + 2] - z) < 0.12) return true; return false; });
  const relics = layRelics({ here: 'jungle', root, uniforms, spots, keep: homely, at, roads: land.roads, taken: (x, z, r) => taken(x, z, r) || byHome(x, z), dry: (x, z) => shore(x, z) > 0.3, seed, sky: 'vec3 hazeOf(vec3 d) { return forestAir(d); }\n' });
  uniforms.uGlowMap.value = glowMap(); uniforms.uPaint.value = paint(); uniforms.uCast.value = castMap(); uniforms.uBank.value = banks.picture();
  function castMap() {
    const n = 64, d = new Uint8Array(n * n * 4), square = 2 * HALF / n, much = LOOK.num('jungle-region-tint', 1);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const w = share((i + 0.5) * square - HALF, (j + 0.5) * square - HALF); for (let c = 0; c < 3; c++) d[(j * n + i) * 4 + c] = 127.5 * w.reduce((sum, v, q) => sum + v * regions[q].cast[c], 0) ** much; }
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }
  function glowMap() {
    const n = 176, f = new Float32Array(n * n * 3), out = new Uint8Array(n * n * 4), square = 2 * HALF / n;
    const lamp = (x, z, c, r, k) => { const ci = (x + HALF) / square, cj = (z + HALF) / square, q = r / square; for (let j = Math.max(0, Math.ceil(cj - q)); j <= Math.min(n - 1, cj + q); j++) for (let i = Math.max(0, Math.ceil(ci - q)); i <= Math.min(n - 1, ci + q); i++) { const d = ((i - ci) ** 2 + (j - cj) ** 2) / (q * q); if (d < 1) { const m = k * (1 - d) ** 2, o = (j * n + i) * 3; f[o] += c.r * m; f[o + 1] += c.g * m; f[o + 2] += c.b * m; } } };
    for (const [name, kind] of Object.entries(PLANTS)) if (kind.light) { const c = new THREE.Color(kind.light[0]).convertSRGBToLinear(), s = spots[name]; for (let i = 0; i < s.length; i += 8) lamp(s[i], s[i + 2], c, kind.light[1] * s[i + 3], 0.3); }
    const pulse = lit('jungle-pulse', '#63cdb9');
    for (const p of land.river) if (p.fall > 1) lamp(p.x, p.z, pulse, 0.4, 0.05);
    for (const h of hearts) lamp(h.x, h.z, pulse, 0.5, 0.16);
    rimLine().forEach(([x, z], i) => { if (i % 5 === 0) lamp(x * 0.985, z * 0.985, pulse, 0.45, 0.075); });   // (the wall's foot, so the edge shows in the dark)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, x = (i + 0.5) * square - HALF, z = (j + 0.5) * square - HALF;
      for (let c = 0; c < 3; c++) out[k * 4 + c] = Math.min(255, f[k * 3 + c] * 255);
      out[k * 4 + 3] = 255 * smooth(-0.02, 0.2, here(x, z).low + 0.05) * smooth(PLAY - 0.12, PLAY - 0.5, Math.max(Math.abs(x), Math.abs(z)));   // (no mist hides the wall)
    }
    const t = new THREE.DataTexture(out, n, n, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }
  function paint() {
    const n = 1024, c = document.createElement('canvas'), q = c.getContext('2d'), px = (v) => (v + HALF) / (2 * HALF) * n, m = n / (2 * HALF);
    c.width = c.height = n;
    shadePicture(land, uniforms.uMoonDir.value, q, n);
    q.globalCompositeOperation = 'lighter';
    const md = uniforms.uMoonDir.value, ml = Math.hypot(md.x, md.z) || 1, dx = md.x / ml, dz = md.z / ml, up = Math.max(0.32, md.y / ml);
    q.save(); q.lineCap = 'round'; q.filter = 'blur(3px)';
    const cast = (list, tall, width, color) => {
      q.strokeStyle = color;
      for (const s of list) { const len = Math.min(0.65, s.r * tall / up); q.lineWidth = Math.max(3, s.r * width * m); q.beginPath(); q.moveTo(px(s.x), px(s.z)); q.lineTo(px(s.x - dx * len), px(s.z - dz * len)); q.stroke(); }
    };
    cast(stones, 1.5, 1.6, '#007800'); cast(hearts, 2.6, 1.85, '#00a000');
    q.restore();
    const blob = document.createElement('canvas'), b = blob.getContext('2d'); blob.width = blob.height = 32;
    const soft = (color) => { const g = b.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, color); g.addColorStop(1, '#000'); b.fillStyle = g; b.fillRect(0, 0, 32, 32); };
    const dab = (x, z, r) => q.drawImage(blob, px(x) - r * m, px(z) - r * m, r * m * 2, r * m * 2);
    soft('#007000');
    for (const [name, kind] of Object.entries(PLANTS)) if (kind.shade) { const s = spots[name]; for (let i = 0; i < s.length; i += 8) dab(s[i], s[i + 2], kind.shade * s[i + 3]); }
    for (const s of [...stones, ...hearts]) { dab(s.x, s.z, s.r * 1.9); dab(s.x, s.z, s.r * 1.6); }
    relics.shade(q, px, m);
    soft('#0000c0');
    for (const s of [...stones, ...hearts]) dab(s.x, s.z, s.r * 1.7);
    for (const p of pools) for (let k = 0; k < 2; k++) dab(p.x, p.z, p.r * 1.9);   // (mud)
    soft('#0000ff');
    q.globalCompositeOperation = 'lighten';   // (a trail walked twice is no barer)
    tread(trails, seed, (x, z, r) => dab(x, z, r * 1.5));
    for (const [x, z] of foot) dab(x, z, 0.13);
    q.globalCompositeOperation = 'lighter';
    q.lineCap = q.lineJoin = 'round';
    for (const { line, wide, root } of threads) if (!root) for (const [w, color] of [[7, '#300000'], [3.4, '#500000'], [1.5, '#900000']]) { q.strokeStyle = color; q.lineWidth = w * wide; q.beginPath(); line.forEach(([x, z], i) => q[i ? 'lineTo' : 'moveTo'](px(x), px(z))); q.stroke(); }
    weatherGround('jungle', land, seed, root, uniforms, q);
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }

  const wet = (x, z) => land.water(x, z) > 0.002 || pools.some((p) => Math.abs(p.x - x) < p.r * 1.6 && Math.abs(p.z - z) < p.r * 1.6 && at(x, z) < p.y), elder = new Elder(root, uniforms, land, random), ripples = new Ripples(wet);
  buildGrove(root, elder.uniforms, land, rng(seed + 7));

  // --- the ground, in tiles: drawn, stood on, and kept in front of by the camera
  const landMat = landMaterial(uniforms, { head: '', last: '', far: 'forestAir(-eye)' }), H = (i, j) => land.H[Math.max(0, Math.min(N - 1, j)) * N + Math.max(0, Math.min(N - 1, i))];
  const sunk = [], plots = Array.from({ length: 16 }, () => []), shell = (g, name) => { const m = new THREE.Mesh(g, landMat); m.name = name; m.userData.structural = true; root.add(m); return m; };
  for (let b = 0; b < N / TILE; b++) for (let a = 0; a < N / TILE; a++) {
    const w = Math.min(TILE, N - 1 - a * TILE), d = Math.min(TILE, N - 1 - b * TILE), pos = [], nor = [], ix = [], under = [], v = new THREE.Vector3();
    for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) {
      const I = a * TILE + i, J = b * TILE + j;
      pos.push((I + 0.5) * CELL - HALF, H(I, J), (J + 0.5) * CELL - HALF);
      v.set(H(I - 1, J) - H(I + 1, J), 2 * CELL, H(I, J - 1) - H(I, J + 1)).normalize(); nor.push(v.x, v.y, v.z);
      if (i < w && j < d) { const k = j * (w + 1) + i, x = pos[pos.length - 3], z = pos[pos.length - 1], at2 = [[0, 0], [CELL, 0], [0, CELL], [CELL, CELL]].every(([p, q]) => banks.covers(x + p, z + q)); (at2 ? under : ix).push(k, k + w + 1, k + 1, k + 1, k + w + 1, k + w + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aBark', new THREE.BufferAttribute(new Float32Array(pos.length / 3), 1)); g.setIndex(ix);
    const m = shell(g, 'jungle ground'); m.userData.crawl = true; plots[a + 4 * b].push(m);   // (a bug crawls over it: bug-crawl.js)
    if (under.length) { const b = g.clone(); b.setIndex(under); const m = shell(b, 'the ground under the banks'); m.material = UNSEEN; m.userData.crawl = m.userData.noCollide = true; sunk.push(m); }   // (stood on, and the finer strip drawn in its place: jungle-bank.js)
  }
  // the Tanglecrown's Hollow, off the map till its fight (jungle-hollow.js); the ground, its floor included
  const hollow = new Hollow(land, rng(seed + 21), uniforms, root), ground = (x, z) => (hollow.has(x, z) ? hollow.at(x, z) : at(x, z));
  root.add(hollow.group);
  const over = parts.length ? [shell(mergeGeometries(parts.map(([, , shape]) => shape())), 'Heartroots and stones')] : [], crawl = new Crawl(ground, over, HALF);
  for (const m of over) m.userData.crawl = true;
  for (const m of over) m.layers.set(HIDDEN);   // (stood on whole; drawn in plots, with the litter)
  const bits = [], put = (g) => bits.push(g);
  litter(trails, random, seed, (x, z, r) => {
    const g = (r < 0.006 ? new THREE.OctahedronGeometry(r) : new THREE.IcosahedronGeometry(r, 0)).scale(1 + random() * 0.5, 0.6 + random() * 0.3, 1).rotateY(random() * TAU);
    put(bark(g.translate(x, at(x, z) + r * 0.15, z), 0), x, z);
  }, (path) => put(tube(path.map(([x, z, r, u]) => ({ x, z, r, y: at(x, z) + r * (0.35 - 1.6 * u * u) })), 7, 3, 0.9), path[3][0], path[3][1]));   // (0.9: bark, but no light in it)
  banks.build(put);
  const lump = (x, y, z, r, fine, tone) => { const g = r < 0.0065 ? new THREE.OctahedronGeometry(r) : new THREE.IcosahedronGeometry(r, fine), P = g.attributes.position; for (let k = 0; k < P.count; k++) { const m = 1 + 0.22 * Math.sin(P.getX(k) / r * 2.3 + x * 90) * Math.cos(P.getZ(k) / r * 1.9 + z * 70); P.setXYZ(k, P.getX(k) * m * 1.2, P.getY(k) * 0.68, P.getZ(k) * m); } const s = bark(g.rotateY(x * 99).translate(x, y, z), 0), own = s.attributes.aBark; for (let k = 0; k < own.count; k++) own.setY(k, tone); put(s, x, z); };
  const homes = banks.scatter(rng(seed + 14), lump, (path) => put(tube(path, 5, 3, 0.9), path[0].x, path[0].z), (x, z) => !blocked(x, z, 0.04) && slope(x, z) < 0.6 && !worn[square(x, z)] && open(x, z, 0.2, 0));
  new River(root, waterUniforms(uniforms, ripples), land, rng(seed + 8), banks);   // (after what lies in it: the water parts round the stones)
  for (const h of homes) put(chimney(h, random), h.x, h.z);
  const upright = (coarse) => { const lists = plots.map(() => []); for (const [x, z, shape] of parts) lists[plotOf(x, z)].push(shape(coarse)); return lists; }, near = upright(false);
  parted(mergeGeometries(bits)).map((g, i) => (g || near[i].length ? mergeGeometries([...(g ? [g] : []), ...near[i]]) : null)).forEach((g, i) => { if (!g) return; const m = shell(g, 'what lies along the trails'); m.userData.structural = false; m.userData.noCollide = m.userData.noCameraFade = true; plots[i].push(m); });   // (a mesh a sixteenth of the map, so what's behind you or far off isn't drawn)
  const afar = new Afar(root, H, landMat, plots, upright(true));
  const rim = new Rim(root, uniforms, land, rng(seed + 10), noise(rng(seed + 11)));   // the roots grown over the wall at the jungle's edge
  // and what holds the jelly in there: flat walls no one sees, on the face of it (colliders only: main.js adds `solids` to the collision world)
  const solids = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x ? 0.2 : 2 * PLAY + 0.4, 6, z ? 0.2 : 2 * PLAY + 0.4), new THREE.MeshBasicMaterial({ visible: false }));
    m.name = 'jungle edge'; m.position.set(x * (PLAY + 0.1), land.low + 2.5, z * (PLAY + 0.1)); m.userData.noCollide = m.userData.noCameraFade = true; m.visible = true;
    root.add(m);
    return m;
  });

  solids.push(...sunk);
  for (const f of feet) {   // and the Elderbell's feet
    const m = new THREE.Mesh(new THREE.CylinderGeometry(THICK, THICK * 1.3, 0.2, 8), solids[0].material);
    m.name = 'the Elderbell\'s foot'; m.position.set(f.x, f.y + 0.08, f.z); m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); solids.push(m);
  }
  solids.push(...hollow.solids);

  // the ground's height as a picture, so floor Warnings lie on the slopes (vfx.js)
  hills.map = new THREE.DataTexture(Uint16Array.from(land.H, (y) => THREE.DataUtils.toHalfFloat(y)), N, N, THREE.RedFormat, THREE.HalfFloatType);
  hills.map.minFilter = hills.map.magFilter = THREE.LinearFilter; hills.map.unpackAlignment = 2; hills.map.needsUpdate = true;
  uniforms.uLand.value = hills.map;
  hills.scale = 1 / (2 * HALF); hills.offset = 0.5;
  const floor = new Floor(root, uniforms, { here, wet: (x, z) => (wet(x, z) ? 1 : smooth(0.1, 0.05, shore(x, z))), land: hills.map });   // what lies on it

  // the moon and the sky for the jelly and the bugs (the jungle itself lights its own shaders)
  const sky = new THREE.HemisphereLight(LOOK.color('jungle-actor-sky', '#b9d3da'), LOOK.color('jungle-actor-under', '#4a4a42'), LOOK.num('jungle-actor-fill', 1.5));
  const moon = new THREE.DirectionalLight(LOOK.color('jungle-actor-moon', '#dbe8f2'), LOOK.num('jungle-actor-key', 1.6));
  moon.position.copy(uniforms.uMoonDir.value); root.add(sky, moon);

  return new Jungle({ relics, scene, root, seed, land, weave, random, uniforms, wind, spots, wild, hearts, stones, pools, threads, trails, solid, solids, crawl, hollow, ground, here, share, taken, elder, ripples, start, floor, banks, homes, rim, afar });
}

class Jungle {
  constructor(parts) {
    Object.assign(this, parts);
    const { root, uniforms, spots, random, land, weave } = this, { at } = land;
    this.meadow = new Meadow(root, uniforms, spots, rng(this.seed + 3), PLANTS, () => ({ kinds: RICH_PLANTS, spots: this.wild(RICH_PLANTS) }), Object.keys(PLANTS).filter((name) => !PLANTS[name].hang && !PLANTS[name].whole));
    const each = (name, f) => { const s = spots[name]; for (let i = 0; i < s.length; i += 8) f({ x: s[i], y: s[i + 1], z: s[i + 2], size: s[i + 3], ready: 0, full: 0 }); };

    // Puffcaps answer a pulse with a breath of nectar
    this.puffed = 0; this.opened = 0; this.woken = 0;
    this.puffcaps = [];
    each('puffcap', (p) => this.puffcaps.push(p) && weave.listen(p.x, p.z, (strength) => { if (strength > 0.12 && this.t > p.ready) { p.ready = this.t + 3.5; this.puff(p); } }));
    this.lanterns = [];
    each('lantern', (l) => this.lanterns.push(l));
    // Dewcups gather the pools' breath: now and then one near the jelly brims over, and the Lacewings come to drink
    this.cups = []; this.brimmed = 0; this.brim = 0;
    each('dewcup', (c) => { if (c.size > 0.8) this.cups.push(c); });
    // a Heartroot takes in every pulse that reaches it; when it has had enough it sends one great pulse out
    for (const h of this.hearts) { h.full = 0; h.ready = 0; for (let i = 0; i < 8; i++) weave.listen(h.x + Math.cos(i / 8 * TAU) * h.r, h.z + Math.sin(i / 8 * TAU) * h.r, (strength) => { if (this.t > h.ready) h.full += strength * 0.09; }); }

    this.corrupt = new THREE.Color(LOOK.color('jungle-corrupt', '#ff1a0c')); this.halo = LOOK.num('jungle-corrupt-halo', 0.1); this.trail = LOOK.nums('jungle-corrupt-trail', [0.02, 0.6]);
    this.water = new Pools(root, waterUniforms(uniforms, this.ripples), { pools: this.pools, ripples: this.ripples, land, random }); this.makeAir();
    this.beams = new Beams(root, uniforms, land);   // moonlight through the canopy's gaps
    this.rain = new Rain(root, uniforms, SHARED, this.wind); this.pour = 0;
    this.animals = new Animals(root, uniforms, { land, weave, random, lanterns: this.lanterns, hearts: this.hearts, homes: this.homes, banks: this.banks, bells: spots.hushbell, water: this.water, wind: this.wind, open: (x, z) => !this.taken(x, z, 0.01) });
    // Afterblooms, one for each bug that falls
    this.bloom = livingMesh(AFTERBLOOM, uniforms, BLOOMS, random);
    this.bloom.mesh.name = 'afterbloom'; root.add(this.bloom.mesh);
    this.blooms = []; this.bloomed = 0;

    this.calm = { uCalm: uniforms.uCalm, uGentle: uniforms.uGentle }; this.uniforms = { ...uniforms, ...standsOut() };      // (what fights here, and what is to be found, takes these: only the scenery is quieter)
    this.sower = new TreasureSeed(root, this.uniforms, {
      ways: land.roads.map((road) => { const line = road.slice(road.indexOf(stepOut(road))), long = (i) => { let s = 0; for (let k = i + 1; k < line.length; k++) s += Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]); return s; }; return line.filter((_, i) => !i || long(i) > SICK); }),   // (each root from its foot out, as far as it is always sound)
      dims: [uniforms.uPulse.value, this.elder.uniforms.uBell.value], land, crawl: this.crawl, level: (x, z) => land.at(x, z) + land.water(x, z), ripples: this.ripples });
    this.stage = this.makeStage(); this.stage.leaving = new Leaving(this); this.opening = new Birth(this);
    this.plan = [['Jungle', [[-PLAY, -PLAY], [PLAY, -PLAY], [PLAY, PLAY], [-PLAY, PLAY]]]];
    this.sick = this.stage.elites.map(() => false);
    this.t = 0; this.last = new THREE.Vector3(...this.stage.start); this.stepped = 0; this.slow = 0; this.drip = 0; this.touch = 0; this.drawn = this.rest = 0; this.touched = 0; this.air = false; this.top = 0; this.size = new THREE.Vector2();
    bus.on('enemy_killed', ({ pos, silent }) => { if (pos && !silent) this.feed(pos.x, pos.z); });
    bus.on('land', ({ pos, drop }) => { this.ripples.push(pos.x, pos.z, 0.045, Math.min(1.4, 0.6 + drop * 4)); weave.pulse(pos.x, pos.z, Math.min(1.1, 0.55 + drop * 2)); weave.spot(weave.press, pos.x, pos.z, 0.14, 1); });
    // an Elite falls: its root is free, and the great pulse that lets go runs home along it
    bus.on('elite_defeated', ({ elite }) => {
      const i = this.stage.elites.findIndex((s) => s.kind === elite.kind), t = land.tops[i];
      if (!t) return;
      for (let k = 0; k < 6; k++) weave.pulse(t.x + Math.cos(k / 6 * TAU) * 0.15, t.z + Math.sin(k / 6 * TAU) * 0.15, 1.9);
      this.heal(t);
      for (let k = 0; k < 40; k++) this.spark(t.x, t.y + 0.05, t.z, 0.05 + 0.4 * (k * 0.618 % 1));
    });
    bus.on('impact', ({ pos }) => weave.spot(weave.press, pos.x, pos.z, 0.2, 0.8));
  }

  // the stage act 1's run plays here: its bugs, its Treasures and its clock, its Elites on the three high grounds (the Veilcrane, the Loomwalker and the Lampback), and no Boss yet
  makeStage() {
    const { at, slope } = this.land, spots = [], random = this.random;
    const flat = (x, z) => { for (let i = 0; i < 8; i++) if (Math.abs(at(x + Math.cos(i * TAU / 8) * 0.05, z + Math.sin(i * TAU / 8) * 0.05) - at(x, z)) > 0.011) return false; return true; };
    // where a Treasure may be: dry, level, clear of what grows and stands here (run.js levelSpot asks it too)
    const open = (x, z) => !(Math.max(Math.abs(x), Math.abs(z)) > PLAY - 0.2 || Math.hypot(x, z) < 0.7 || this.land.tops.some((q) => Math.hypot(q.x - x, q.z - z) < 0.7) || slope(x, z) > 0.2 || !flat(x, z) || this.taken(x, z, 0.12));
    const fill = (random, most, apart) => { for (let t = 0; t < 6000 && spots.length < most; t++) {
      const x = (random() * 2 - 1) * (PLAY - 0.2), z = (random() * 2 - 1) * (PLAY - 0.2);
      if (!open(x, z) || spots.some((s) => Math.hypot(s.at[0] - x, s.at[2] - z) < apart)) continue;
      const S = this.here(x, z);
      spots.push({ at: [x, at(x, z), z], label: S.pool < 0.4 ? 'by a pool' : S.heart < 0.5 ? 'by a Heartroot' : S.low < -0.05 ? 'on high ground' : S.thick > 0.6 ? 'in the ferns' : 'in a clearing', area: `${x > 0 ? 'east' : 'west'} ${z > 0 ? 'south' : 'north'}` });
    } };
    fill(random, 16, 0.9); fill(rng(99), 40, 0.6);   // (more between them, on dice of their own: a Treasure must find a few near you in any corner, stages.js WILD_REACH)
    const { id, duration, clock, music, track, treasures, toughness, power, xpMult, eliteHp } = STAGE1, { start } = this;
    return {
      id, duration, clock, music, track, treasures, toughness, power, bossPower: 1, xpMult, eliteHp,
      signs: ['Moon high', 'Moon sinking', 'Moon in leaves', 'Moon low', 'Moon setting', 'Moon down'],   // how far the night has gone, in place of the hour (run.js)
      name: 'The Living Jungle', subtitle: 'A test world', rooms: ['Jungle'], parts: [],
      tick: (run) => { this.uniforms.uMoon.value.copy(this.moonlight ||= this.uniforms.uMoon.value.clone()).multiplyScalar(1 - WANES * (run.boss ? 0 : run.night)); this.lastMinute.tick(run); },   // its moon goes down (not over the Boss's Hollow)
      test: true,                          // not the apartment's: only a real run through the new world is saved and scored here, a visit is a dev run (run.js wildRun)
      wading: (p) => this.land.water(p.x, p.z) > 0.012 && p.y < at(p.x, p.z) + this.land.water(p.x, p.z) - 0.008,   // in the river: slower (run.js)
      downstream: (p, v) => this.land.downstream(p, v),   // unless it goes with the current
      bed: 'jungle',                       // its own sound (ambience.js), and what of it reaches the jelly:
      hears: (p) => this.hears(p),
      sower: this.sower,                   // the light the Elderbell sends ahead of a scheduled Treasure (run.js scheduleTreasures)
      ground: this.ground,                 // the floor isn't flat: its height under a point (bug-nav.js, habitats.js), the Hollow's floor included
      hills: (x, z) => this.ground(x, z) + this.crawl.rise(x, z),   // what the camera looks over: that, and the Heartroots and stones on it (camera.js)
      start: [start.x, at(start.x, start.z) + 0.002, start.z], face: Math.atan2(-start.x, -start.z),   // looking across the clearing at the Elderbell and the three roads
      boss: this.bossBlock(),
      soften: (run, amount) => (amount > 0 && run.boss?.lights?.take() ? 0 : amount),   // a light freed from the Tanglecrown takes the jelly's next hit (tanglecrown-lights.js)
      open, vents: [], climbs: [], walls: [], spots: this.relics.apart(spots),
      elites: [{ kind: 'veilcrane', brain: Veilcrane, near: 1.55, low: 0.35 }, { kind: 'loomwalker', brain: Loomwalker, near: 1.55, low: 0.35 }, { kind: 'lampback', brain: Lampback, near: 1.55, low: 0.35 }].map(({ kind, brain, near = 2.15, low = 0.15 }, i) => { const t = this.land.tops[i], box = (s) => (s > 0 ? [near, 3.5] : [-3.5, -near]),   // (near, low: how far down its road it still fights you; one with a long reach needs room to be dodged)
        [x0, x1] = box(t.sx), [z0, z1] = box(t.sz); return { kind, brain, jungle: this, at: [t.x, at(t.x, t.z), t.z], face: Math.atan2(-t.x, -t.z), area: `${t.sx > 0 ? 'east' : 'west'} ${t.sz > 0 ? 'south' : 'north'} high ground`, wake: { min: [x0, t.y - low, z0], max: [x1, t.y + 0.9, z1] } }; }),
      // where bugs come out: beside the stones and Heartroots
      exits: [...this.stones, ...this.hearts].map((s) => { const a = random() * TAU; return [s.x + Math.cos(a) * (s.r + 0.09), s.z + Math.sin(a) * (s.r + 0.09), 'floor shade']; }),
    };
  }

  // its own bugs in place of the apartment's: their names and bodies in content/worlds/wild.kdl (bug … in="jungle"),
  // the bodies built by jungle-bugs.js (loaded once the content is read: boot.js)
  get place() { return 'jungle'; }
  bugs() { return import('./jungle-bugs.js'); }

  // the Boss: the Tanglecrown (tanglecrown.js), fought in its Hollow (jungle-hollow.js). At the night's end roots burst out of the ground
  // wherever the jelly is, grab it and drag it under (pull, run.js updateBossIntro), the screen goes black, and it wakes in there
  bossBlock() {
    const H = this.hollow, C = H.center, y = H.y;
    let base = null, was = Infinity; const grab = this.grab ||= new Grab(this.root, H);   // (one, built with the jungle so its shaders are ready)
    this.lastMinute ||= new LastMinute(this);
    return {
      name: 'The Tanglecrown', kind: 'tanglecrown', brain: Tanglecrown, line: 'Ruler of the jungle.', lineLost: 'It still has your light.', lineWon: 'It remembers letting go.', falls: 'The Tanglecrown lets go.', track: 'music-tanglecrown', namesItself: true, hollow: H, jungle: this,
      arenaMin: [C.x - RAD, y, C.z - RAD], arenaMax: [C.x + RAD, y + 2, C.z + RAD],   // (its own level on the bugs' floor map: bug-nav.js)
      playerStart: [C.x + Math.sin(H.turn + Math.PI) * RAD * 0.62, y + 0.002, C.z + Math.cos(H.turn + Math.PI) * RAD * 0.62],
      walls: [], fade: '#000',
      pullSecs: GRAB_SECS,
      pull: (P, t) => {
        if (t < was) { base = P.clone(); sfx.rootsGrab(); this.weave.pulse(P.x, P.z, 1.6); juice.shake(LOOK.num('tanglecrown-grab-shake', 0.16)); }
        was = t;
        P.y = base.y - grab.play(P, base, t, this.land.at);
      },
      enter: () => { grab.stop(); was = Infinity; H.enter(this.root); },
    };
  }

  // each bug's corruption burns in the air round it, `halo` bright
  embers(bugs, P, glow, halo) {
    for (const e of bugs) if (!e.dead && !e.proxy && Math.abs(e.pos.x - P.x) < 2.4 && Math.abs(e.pos.z - P.z) < 2.4) glow.hold(EMBER.set(e.pos.x, e.pos.y + (e.T.fly ? 0 : e.r * 0.6), e.pos.z), this.corrupt, e.r * 5, halo * (0.85 + 0.15 * Math.sin(this.t * 5 + e.pos.x * 9)));
  }

  // the river, how near and on which side; and how calm it is: everything that sings goes quiet round a bug
  hears(p) {
    const H = this.heard ||= { water: 0, side: 0, calm: 1, gust: 0, rain: 0, t: this.t }, W = this.weave;
    let near = 1e9, x = 0, z = 0;
    for (let i = 0; i < this.land.river.length; i += 4) { const q = this.land.river[i], d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2 - (q.fall > 1 ? 0.3 : 0); if (d < near) { near = d; x = q.x - p.x; z = q.z - p.z; } }   // (a fall carries further)
    const yaw = this.yaw || 0, far = Math.hypot(x, z);
    H.water = 1 / (1 + Math.max(0, near) * 2.2); H.side = far > 0.1 ? (x * Math.cos(yaw) - z * Math.sin(yaw)) / Math.max(far, 0.5) : 0;
    let fear = 0; for (let k = 0; k < 6; k++) fear = Math.max(fear, W.read(W.fear, p.x + Math.cos(k) * 0.3, p.z + Math.sin(k) * 0.3));
    H.gust = this.wind.at(p.x, p.z); H.rain = this.rain.here || 0;
    H.calm += ((fear > 0.25 ? 0 : 1 - 0.7 * H.rain) - H.calm) * (1 - Math.exp((H.t - this.t) * 1.8)); H.t = this.t;
    H.still = this.lastMinute.still; return H;
  }

  // --- one thing sets off the next ---
  // while its Elite stands, a high ground is sick: dark leaves, red threads, nothing small out in the open
  blight(i) {
    const t = this.land.tops[i];
    for (let k = 0; k < 9; k++) { const a = k * 2.4, d = 0.85 * Math.sqrt(k / 9); this.weave.spot(this.weave.fear, t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, 0.42, 0.25, 0.4); }
  }
  // and when the Elite falls, it comes back: flowers, nectar, and light all the way home
  heal(t) {
    for (let k = 0; k < 12; k++) { const a = k * 2.4, d = 0.12 + 0.6 * Math.sqrt(k / 12); this.feed(t.x + Math.cos(a) * d, t.z + Math.sin(a) * d); }
  }
  puff(p) {
    this.puffed++;
    for (let i = 0; i < 9; i++) this.spark(p.x, p.y + 0.05 * p.size, p.z, 0.03 * p.size);
    this.weave.spot(this.weave.nectar, p.x + 0.05, p.z + 0.03, 0.17, 0.42);   // (downwind)
  }
  feed(x, z) {
    this.bloomed++;
    const y = this.land.at(x, z);
    if (this.blooms.length >= BLOOMS) this.blooms.shift();
    this.blooms.push({ x, y: y - 0.002, z, t: 0, yaw: (this.bloomed * 2.4) % TAU, size: 0.85 + (this.bloomed * 0.37 % 1) * 0.5 });
    this.weave.pulse(x, z, 0.8);
    this.weave.spot(this.weave.nectar, x, z, 0.12, 0.6);
  }
  wake(h) {
    this.woken++;
    h.full = 0; h.ready = this.t + 7;
    for (let i = 0; i < 6; i++) this.weave.pulse(h.x + Math.cos(i / 6 * TAU) * (h.r + 0.07), h.z + Math.sin(i / 6 * TAU) * (h.r + 0.07), 1.9);
    for (let i = 0; i < 26; i++) this.spark(h.x, h.y + 0.16, h.z, 0.1);
    this.animals.call(h.x, h.z);
  }

  // a shower's front (or, leaving, its end) has just crossed from one line over the land to another (jungle-rain.js): the first drops burst the
  // Puffcaps and fill the pools, and as the rain leaves, the Heartroots have drunk their fill
  showered(from, to, leaving) {
    from -= 1; to -= 1;   // (once it is raining there in earnest)
    if (leaving) { for (const h of this.hearts) if (this.rain.met(h, from, to)) h.full = 1; return; }
    for (const p of this.puffcaps) if (this.rain.met(p, from, to) && this.t > p.ready) { p.ready = this.t + 3.5; this.puff(p); }
    for (const p of this.water.pools) if (this.rain.met(p, from, to)) p.life = Math.min(1, p.life + 0.5);
  }
  // and round the jelly it patters on the water, and sets the threads glimmering
  patter(dt, P) {
    for (this.pour += 16 * this.rain.here * dt; this.pour >= 1; this.pour--) {
      const x = P.x + (this.random() - 0.5) * 2, z = P.z + (this.random() - 0.5) * 2;
      if (this.land.water(x, z) > 0.002) this.ripples.push(x, z, 0.012, 0.3); else if (this.random() < 0.25) this.weave.pulse(x, z, 0.35);
    }
  }

  // Built-in fog has a single colour. Match the centre ray of forestAir.
  lightHaze(camera) {
    const { uHaze, uForestWay, uForestShade, uForestLight } = this.uniforms, m = uForestWay.value, e = camera.matrixWorld.elements;
    const facing = -(e[8] * m.x + e[10] * m.y) / Math.max(0.35, Math.hypot(e[8], e[10]));
    const glow = this.hollow.on ? 0 : 0.5 + 0.5 * facing;
    uHaze.value.lerpColors(uForestShade.value, uForestLight.value, glow * glow);
    this.scene.fog?.color.copy(uHaze.value);
  }

  // Once a frame, after the camera has moved. bugs: the enemies' list; elites: those of this run still standing; color: the jelly's glow; glow: fx.glow; drawn: the triangles of the last frame
  update(dt, { player, bugs, elites, camera, color, low, high = false, slow = false, renderer, glow, drawn = 0 }) {
    const W = this.weave, P = player.position, U = this.uniforms, R = this.ripples;
    this.t += dt; if (dt > 0) { this.grab?.update(); this.lastMinute?.rests(dt); }
    U.uT.value = this.t; this.wind.set(this.t); U.uJ.value.copy(P); wake(U, P, dt); U.uJellyColor.value.copy(color);
    this.lightHaze(camera);
    if (this.hollow.on) {                  // in the Tanglecrown's Hollow: nothing of the jungle is drawn, so nothing of it moves
      if (this.hollow.has(P.x, P.z)) { this.hollow.update(dt, renderer); if (dt > 0) this.embers(bugs, P, glow, this.hollow.halo); return; }
      this.hollow.leave(); this.last.copy(P); this.reset(P);   // (a new run: back in the jungle)
    }
    renderer.getDrawingBufferSize(this.size); this.scale.value = this.animals.scale.value = this.size.y;
    this.rain.update(dt, P, low, this);
    this.rim.near(P, high ? 1.8 : 0.8, camera); this.afar.update(camera.position);
    if (dt > 0) {
      // the jelly presses down what it swims over, and every few steps sets off a pulse
      const step = Math.hypot(P.x - this.last.x, P.z - this.last.z);
      const near = P.y - this.land.at(P.x, P.z) < 0.03;
      if (step > 0.6) { this.last.copy(P); this.reset(P); }   // put somewhere else (a new run)
      this.last.copy(P);
      if (near) { W.spot(W.press, P.x, P.z, 0.075, 5 * dt); this.stepped += step; if (this.stepped > 0.24) { this.stepped = 0; W.pulse(P.x, P.z, 0.62); } }
      // it swims up against the wall: a light runs off both ways through the wall's roots
      const edge = Math.max(Math.abs(P.x), Math.abs(P.z));
      this.touch -= dt;   // (it runs down away from the wall too, or the next touch would wait out the last one's)
      if (edge > PLAY - 0.09 && this.touch <= 0) { this.touch = 0.9; this.touched++; const q = (PLAY + 0.04) / edge; W.pulse(P.x * q, P.z * q, 0.8); }
      this.embers(bugs, P, glow, this.halo);
      if ((this.slow -= dt) <= 0) {        // the slower things, ten times a second
        this.slow = 0.1;
        for (const e of bugs) if (!e.dead && !e.proxy && Math.abs(e.pos.x - P.x) < 2.2 && Math.abs(e.pos.z - P.z) < 2.2) W.spot(W.fear, e.pos.x, e.pos.z, this.trail[0] + e.r, 0.4, e.T.fly ? 0.35 : this.trail[1]);
        // an Elite's poison lies over its high ground, and along the last of its root
        this.sick.forEach((is, i) => { if (is) { this.blight(i); const r = this.land.roads[i]; for (let k = 62; k < r.length; k += 3) W.spot(W.fear, r[k][0], r[k][1], 0.11, 0.4, 0.42 * smooth(60, 78, k)); } });
        for (const l of this.lanterns) if (this.t > l.ready && W.read(W.nectar, l.x, l.z) > 0.6) { l.ready = this.t + 12; this.opened++; this.animals.release(l); W.pulse(l.x, l.z, 0.7); }
        // a pool that has been given enough light pays it out along the roots; one that a bug has fouled loses it
        for (const p of this.water.pools) {
          if (p.life >= 1) { p.life = 0.3; this.water.paid++; for (let i = 0; i < 6; i++) W.pulse(p.x + Math.cos(i / 6 * TAU) * p.r, p.z + Math.sin(i / 6 * TAU) * p.r, 1.5); R.push(p.x, p.z, p.r * 0.5, 0.5); }
          p.life = Math.max(0.1, p.life - 0.0006 - 0.03 * W.read(W.fear, p.x, p.z));
        }
        for (const h of this.hearts) if (h.full >= 1 && this.t > h.ready) this.wake(h);
        if (this.cups.length && (this.brim -= 0.1) <= 0) for (let i = 0; i < 12; i++) {
          const c = this.cups[(this.random() * this.cups.length) | 0], d = Math.hypot(c.x - P.x, c.z - P.z);
          if (this.t < c.ready || d < 0.2 || d > 1.8 || W.read(W.fear, c.x, c.z) > 0.2) continue;
          c.ready = this.t + 15; this.brim = 1.2; this.brimmed++; W.spot(W.nectar, c.x, c.z, 0.07, 0.4); break;
        }
      }
      // each beat of the Elderbell goes out along its roots, and through whatever grows by them
      for (let i = 0; i < this.sick.length; i++) { this.sick[i] = false; for (const e of elites) if (e.kind === this.stage.elites[i].kind) this.sick[i] = true; }
      if (!this.opening.on) this.elder.meet(player);
      if (this.elder.update(dt, this.sick)) for (const r of this.land.roads) W.pulse(r[4][0], r[4][1], 0.95 + 0.5 * this.elder.bloom);
      this.patter(dt, P); this.stirWater(dt, P, step / dt, bugs);
      W.update(dt); this.water.update(dt, W);
      this.animals.update(dt, P, Math.min(1, step / dt / 0.42));
      this.updateBlooms(dt); this.sower.update(dt, glow, W);
    }
    this.yaw = Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10]);
    if (high && slow && this.t > 5) this.spare = true;   // (a computer that can't keep up goes without them from then on)
    this.meadow.enrich(high && !this.spare);
    if (drawn !== this.drawn) { this.drawn = drawn; this.rest = Math.max(0, drawn - (this.meadow.triangles || 0) - this.floor.triangles); }   // (all but the plants, as the last frame was drawn)
    const room = this.meadow.rich ? RICH.room : Math.min(ROOM, PICTURE - this.rest);
    this.meadow.pictured(!low, renderer, camera, this.size.y);
    this.meadow.update(camera, dt, low ? 0.45 : 1, room);
    this.floor.update(this.meadow.jumped ? 9 : dt, P, camera, room - this.meadow.triangles);
    this.beams.update(dt, P, camera, low);
  }

  // whatever moves in the water near the jelly pushes it about
  stirWater(dt, P, speed, bugs) {
    const R = this.ripples, low = (x, y, z) => y - this.land.at(x, z) < 0.03;
    R.move(P.x, P.z);
    if (low(P.x, P.y, P.z)) R.push(P.x, P.z, 0.036, Math.min(9, 0.9 + speed * 22) * dt * (1 + 0.8 * Math.sin(this.t * 5)));   // (it breathes, so even standing it rocks the water)
    for (const e of bugs) if (!e.dead && !e.proxy && low(e.pos.x, e.pos.y, e.pos.z)) R.push(e.pos.x, e.pos.z, 0.02, 4 * dt * (0.5 + 0.5 * Math.sin(this.t * 17 + e.pos.x * 40)));
    if ((this.drip -= dt) <= 0) { this.drip = 0.25 + this.random() * 0.5; const p = this.water.nearest(P.x, P.z); if (p) R.push(p.x + (this.random() - 0.5) * p.r, p.z + (this.random() - 0.5) * p.r, 0.014, 0.3); }   // (and the leaves drip)
    R.update(dt);
  }

  reset(P) {
    this.ripples.clear(); this.rain.clear(); this.drip = 0; this.weave.clear(); this.slow = 0; this.animals.reset(P.x, P.z); this.blooms.length = 0; this.stepped = 0;
    for (const h of this.hearts) h.full = 0;
  }

  updateBlooms(dt) {
    const B = this.blooms, a = this.bloom.data.array;
    let n = 0;
    for (const b of B) {
      b.t += dt;
      const k = smooth(0, 1.4, b.t) * (1 - smooth(20, 24, b.t));
      if (b.t > 24) continue;
      a.set([b.x, b.y, b.z, b.size, b.yaw, k, 0, b.size % 1], n * 8); B[n++] = b;
    }
    B.length = n;
    this.bloom.mesh.geometry.instanceCount = n; this.bloom.mesh.visible = n > 0;
    if (n) upload(this.bloom.data, n * 8);
  }

  // --- what floats: spores everywhere, and the sparks things throw (a ring of slots; the shader flies each from its birth)
  makeAir() {
    const n = SPORES + PUFFS, g = new THREE.BufferGeometry(), from = new Float32Array(n * 4), way = new Float32Array(n * 4), random = this.random;
    const falls = this.land.river.filter((p, i, R) => p.fall > 1 && !(R[i + 1]?.fall > 1));   // (the foot of each fall: its spray hangs there)
    for (let i = 0; i < SPORES; i++) { let x = (random() * 2 - 1) * PLAY, z = (random() * 2 - 1) * PLAY, y = this.land.at(x, z) + 0.03 + random() * 0.3; if (i < 90 && falls.length) { const f = falls[i % falls.length], a = random() * TAU, d = 0.22 * Math.sqrt(random()); x = f.x + Math.cos(a) * d; z = f.z + Math.sin(a) * d; y = f.y + 0.02 + 0.2 * random() ** 2; } from.set([x, y, z, -1], i * 4); way.set([0, 0, 0, random()], i * 4); }
    for (let i = SPORES; i < n; i++) from[i * 4 + 3] = -100;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aFrom', this.from = new THREE.BufferAttribute(from, 4).setUsage(THREE.DynamicDrawUsage));   // where, and when it was thrown (-1: a spore, always there)
    g.setAttribute('aWay', this.way = new THREE.BufferAttribute(way, 4).setUsage(THREE.DynamicDrawUsage));
    this.scale = { value: 400 };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      name: 'jungle air', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms: { ...this.uniforms, uScale: this.scale },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float uT, uScale; uniform vec3 uJ, uPulse, uNectar; uniform sampler2D uNoise; attribute vec4 aFrom, aWay; varying vec3 vC;
        ${WIND}
        void main() {
        float s = aWay.w * 6.283, age = uT - aFrom.w; vec3 p = aFrom.xyz; float on, size;
        if (aFrom.w == -1.0) { p += vec3(sin(uT * (0.3 + aWay.w) + s), sin(uT * (0.5 + aWay.w * 0.6) + s * 2.0) * 0.6, cos(uT * (0.3 + aWay.w * 0.7) + s)) * 0.05; on = 0.12 + 0.35 * pow(0.5 + 0.5 * sin(uT * (0.8 + aWay.w) + s * 3.0), 2.0); size = 0.0032; vC = mix(uPulse, uNectar, step(0.7, aWay.w)); }
        else { float k = clamp(age / 2.6, 0.0, 1.0); p += aWay.xyz * (1.0 - exp(-age * 2.2)) + vec3(0.05, 0.03 * sin(s + age * 2.0), 0.03) * age * 0.5; on = age >= 0.0 && age < 2.6 ? (1.0 - k) * (1.0 - k) * 1.3 : 0.0; size = 0.0075; vC = uNectar; }
        p.xz += uWind.xy * wind(p.xz) * (aFrom.w == -1.0 ? 0.06 * (0.6 + aWay.w) : 0.05 * max(0.0, age));   // a gust carries them off downwind (a spore drifts back after it)
        vec3 d = p - uJ - vec3(0.0, 0.04, 0.0); p += normalize(d + 1e-4) * smoothstep(0.18, 0.0, length(d)) * 0.08;   // they part round the jelly
        vC *= on;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition; gl_PointSize = on > 0.0 ? max(1.5, size * uScale / -mvPosition.z) : 0.0;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        ${CALM}uniform float uEmit; varying vec3 vC;
        void main() {
        #include <logdepthbuf_fragment>
        float d = length(gl_PointCoord - 0.5) * 2.0, a = max(0.0, exp(-d * d * 4.0) - 0.018);
        gl_FragColor = vec4(vC * a * 1.6 * uEmit, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }));
    m.name = 'jungle air'; m.frustumCulled = false; this.root.add(m);
    this.slot = 0;
  }
  spark(x, y, z, r) {
    const i = SPORES + (this.slot = (this.slot + 1) % PUFFS), a = this.slot * 2.399, up = 0.03 + 0.07 * ((this.slot * 0.618) % 1);
    this.from.setXYZW(i, x + Math.cos(a) * r, y, z + Math.sin(a) * r, this.t); this.way.setXYZW(i, Math.cos(a) * 0.07, up, Math.sin(a) * 0.07, (this.slot * 0.37) % 1);
    for (const A of [this.from, this.way]) { A.addUpdateRange(i * 4, 4); A.needsUpdate = true; }
  }
}
