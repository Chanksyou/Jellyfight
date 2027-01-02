// The Morrowstrand (?coast=1): a hidden test world in place of act 1's apartment, the last of the new ones: sand, and the open sea. The jungle gives light, the bog takes it, the
// shore keeps it, and here it is let go.
//
// It is built out of the jungle's parts, as the bog and the shore are (the Weave, the plants, the ripples, the river: jungle-*.js), on a land of its own
// (coast-land.js) with a swell that comes in over it (coast-swell.js), a ground (coast-sand.js), water (coast-sea.js) and sky (coast-horizon.js) of its own. `--coast-…` values in
// look.css stand in for their `--jungle-…` ones here, so everything shared takes the coast's colours by itself.
//
// Its story, which can be watched going round: the swell brings a blue light up out of the deep, the breakers set it going, and every wash leaves a hem of it in the wet sand. What
// lives here comes down behind the wave to feed on it and runs back before the next. What is left goes up the creeks to the hole in the middle and rises off the water as mist, and the mist goes
// inland to be the jungle's rain. A corrupted bug puts that light out where it treads.
//
//   ?coast=1   a new coast each load      ?coast=7   always coast number 7 (stories use this)      &awake=3   as it is with its three Elites beaten (or 1, or 2)
import { weatherGround } from './ground-drift.js';
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { EXPERIMENTS } from './experiments.js';
import { STAGE1 } from './stage1.js';
import { STAGE4 } from './stage4.js';
import { WaveIn } from './act-arrival.js';
import { WalkIn } from './act-opening.js';
import { CELL, HALF, N, PLAY, noise, rng, smooth } from './jungle-land.js';
import { Weave, SIZE } from './jungle-weave.js';
import { Wind } from './jungle-wind.js';
import { calmOf, jungleUniforms, lightOpenAir, standsOut, wake as wakeMist } from './jungle-shader.js';
import { Ripples, waterUniforms } from './jungle-water.js';
import { River } from './jungle-river.js';
import { rimLine } from './jungle-rim.js';
import { Meadow, grow } from './jungle-plants.js';
import { Crawl } from './bug-crawl.js';
import { corruption, hills } from './vfx.js';
import { leans } from './mire-land.js';
import { shadePicture } from './shore-salt.js';
import { FLAT, makeCoast } from './coast-land.js';
import { PERIOD, Swell } from './coast-swell.js';
import { sandMaterial, sandUniforms } from './coast-sand.js';
import { SKY, buildSky, lightFrom, skyUniforms } from './coast-horizon.js';
import { ElderRoot, brightIn } from './elder-root.js';
import { layRelics } from './rival-relics.js';
import { LIGHT_WAY, TreasureSeed } from './treasure-seed.js';
import { Sea, seaUniforms } from './coast-sea.js';
import { COAST_PLANTS, likesRim, placed, settled, suitCoast } from './coast-plants.js';
import { buildRocks } from './coast-rocks.js';
import { buildWell } from './coast-well.js';
import { buildHazards } from './coast-hazards.js';
import { buildWrack } from './coast-wrack.js';
import { buildWalkers } from './coast-walkers.js';
import { buildSwimmers } from './coast-swimmers.js';
import { buildAir } from './coast-air.js';
import { buildSound } from './coast-sound.js';
import { buildHomes } from './coast-homes.js';
// (what fights here. Each keeps to the line under its own name, here and wherever else these four names stand in a row, so that they can be built side by side)
// the Nightmantle's
import { Nightmantle } from './nightmantle.js';
// the Holdfast's
import { Holdfast } from './holdfast.js';
// the Broodkeeper's
import { Broodkeeper } from './broodkeeper.js';
// the first soldier's
import { Tide } from './farbell-tide.js';

const TAU = Math.PI * 2, TILE = 44, ROOM = 66000;    // (TILE: squares a side of one piece of ground, a draw each; ROOM: triangles for the plants)
const COMING = 9;                                    // s the light takes to come up its third once an Elite falls
const SICK = new THREE.Vector3();
// The parts of the coast that live in files of their own. Each is built before the plants, in this order, from one `ctx` (buildCoast), and stands clear of
// what is in `ctx.rooted` ([{ x, z, r, tall? }]: `tall` for what is low, m), adding its own there, and puts where a bird may land in `ctx.perches` ([{ x, y, z }]).
// `ctx.solids` has the `solids` of those built before it. What it gives back may have, all of them optional:
//   shade(q, px, m)     draws its shadow, and the dark at its foot, on the ground's shade: canvas `q`, `px(x)` metres to pixels, `m` pixels to a metre; green, added
//   light(map, n)       adds the light that lies about it to the glow map: n x n squares, four bytes each (rgb light, a mist)
//   update(dt, view)    once a frame, after the camera has moved. view: { coast, player, bugs, elites, camera, color, low, high, glow, renderer }
//   tick(run, dt)       once a step of the game, for what it does to the jelly and the bugs
//   wake(i), sleep()    high ground `i`'s Elite has let go (how far that has come: coast.freed[i], 0..1); and a new night: all as it was
//   reset(P)            the jelly has been put somewhere else
//   hold(on)            keep its hazard away (true), or let it come by itself again: most stories hold them all (stories/kit.js `fresh`)
//   solids              meshes no one sees, already in the scene, that stop the jelly (userData.noCollide, as main.js adds them itself); with userData.crawl a bug climbs them
//   over                meshes a bug climbs over that stop nobody
const buildElder = ({ root, land, uniforms, seed }) => ElderRoot.lay(root, uniforms, { at: land.at, way: land.wayIn, seed, thick: 0.0065, off: 0.11, stop: 1.05, dive: 0.85, bright: brightIn('coast', 0.4), sky: SKY });   // (a thread of it, that gives out short of the Well)
const PARTS = [buildRocks, buildWell, buildHazards, buildWrack, buildWalkers, buildSwimmers, buildAir, buildSound, buildHomes, buildElder];
// Its own Elites, a row each: { kind, brain, make, near, load }, as in shore.js: `make` the high ground made for it (land.tops), `load` what must have come down before the coast is built.
const ELITES = [
  // the Nightmantle's: make 'dune'
  { kind: 'nightmantle', brain: Nightmantle, make: 'dune' },
  // the Holdfast's: make 'columns'
  { kind: 'holdfast', brain: Holdfast, make: 'columns', near: 1.95 },
  // the Broodkeeper's: make 'comb'
  { kind: 'broodkeeper', brain: Broodkeeper, make: 'comb', near: 1.8 },
];
export const loadCoast = () => Promise.all(ELITES.map((e) => e.load?.()));

// what a spot is like, for the plants to choose by: here(x, z) gives a Spot. taken(x, z, r): something stands there
export function spotter({ land, swell, weave, seed, ways, taken }) {
  const { at, slope, shore } = land;
  const bare = new Float32Array(SIZE * SIZE); for (const line of ways) for (const [x, z] of line) weave.spot(bare, x, z, 0.12, 0.6);
  const nThick = noise(rng(seed + 1)), off = new Float32Array(N * N).fill(0.6);   // (off: how far to the nearest road, m)
  for (const line of ways) for (const [a, b] of line) { const q = 12, ci = Math.floor((a + HALF) / CELL), cj = Math.floor((b + HALF) / CELL); for (let j = Math.max(0, cj - q); j <= Math.min(N - 1, cj + q); j++) for (let i = Math.max(0, ci - q); i <= Math.min(N - 1, ci + q); i++) off[j * N + i] = Math.min(off[j * N + i], Math.hypot((i + 0.5) * CELL - HALF - a, (j + 0.5) * CELL - HALF - b)); }
  const grounds = Object.fromEntries([...land.places.map((p) => [p.kind, p]), ...land.tops.map((t) => [t.make, { x: t.x, z: t.z, r: 1.35 }]), ['salt', { x: land.shelf.x, z: land.shelf.z, r: 1.4 }]]);
  const river = land.river.filter((_, i) => i % 3 === 0 && i <= land.still);
  // (each worked out only when it is asked for: a hundred thousand spots are looked at, and most of what is asked is the first thing)
  class Spot {
    constructor(x, z) { this.x = x; this.z = z; this.k = Math.max(0, Math.min(N - 1, Math.floor((z + HALF) / CELL))) * N + Math.max(0, Math.min(N - 1, Math.floor((x + HALF) / CELL))); }
    likes(name) { return Math.max(Math.abs(this.x), Math.abs(this.z)) > PLAY + 0.05 ? likesRim(name) * land.wall(this.x, this.z) : 1; }
    get y() { return at(this.x, this.z); }
    get pool() { return shore(this.x, this.z); }                                  // how far to still water (m, below 0 in it)
    get deep() { return land.water(this.x, this.z); }                             // how much still water stands here (m)
    get wet() { return smooth(0.25, 0, this.pool); }
    get wash() { return smooth(0.01, -0.012, this.y - swell.tall(this.x, this.z)); }   // 1 where a common wave comes, 0 above its reach
    get slope() { return slope(this.x, this.z); }
    get black() { return land.rockAt[0](this.x, this.z); }                        // black rock, sandstone, salt, and how loose the sand lies: 0..1
    get stone() { return land.rockAt[1](this.x, this.z); }
    get salt() { return land.rockAt[2](this.x, this.z); }
    get loose() { return land.rockAt[3](this.x, this.z); }
    get sand() { return 1 - Math.max(this.black, this.stone, this.salt); }
    get lee() { const e = 0.12, { x, z } = this, w = land.wind; return Math.max(-1, Math.min(1, (at(x - w.x * e, z - w.z * e) - at(x + w.x * e, z + w.z * e)) / e)); }   // above 0 on a face turned from the wind, below on one it blows on
    get stream() { let d = 9; for (const p of river) d = Math.min(d, Math.hypot(p.x - this.x, p.z - this.z) - p.half); return d; }   // how far to the river (m)
    get road() { return off[this.k]; }                                            // how far to a road (m)
    get her() { return Math.hypot(this.x, this.z); }
    get entry() { return Math.hypot(land.home.sx * 2.78 - this.x, land.home.sz * 2.78 - this.z); }      // how far to where the jelly comes in (m)
    get foot() { const { x, z } = this, e = 0.45; return Math.max(land.wall(x - e, z), land.wall(x + e, z), land.wall(x, z - e), land.wall(x, z + e)); }   // 1 at the foot of the old cliff
    get thick() { return Math.min(1, Math.max(0, 0.46 + 0.95 * nThick(this.x / 0.95, this.z / 0.95))); }
    get worn() { return Math.max(weave.read(bare, this.x, this.z), smooth(0.26, 0.17, this.road)); }
    get thread() { return weave.read(weave.thread, this.x, this.z); }
    get edge() { const { x, z } = this, wall = Math.max(at(x + 0.16, z), at(x - 0.16, z), at(x, z + 0.16), at(x, z - 0.16)) - this.y; return Math.max(smooth(0.12, 0.22, wall), smooth(-0.35, -0.05, Math.max(Math.abs(x), Math.abs(z)) - PLAY)); }
    get calm() { let q = 9; for (const t of land.tops) q = Math.min(q, Math.hypot(t.x - this.x, t.z - this.z)); return smooth(0.72, 0.95, q); }   // 0 where an Elite fights
    get room() { return taken(this.x, this.z, 0.02) ? 0 : 1; }                    // 0 where something stands
    near(name) { const p = grounds[name]; return smooth(p.r + 0.35, p.r - 0.1, Math.hypot(p.x - this.x, p.z - this.z)); }   // how far in it is on one of its places (land.places' kinds, land.tops' makes, or `salt`: the rise the jelly comes in on), 0..1
    patch(own, wide) { return nThick(this.x / wide + own * 7.3, this.z / wide - own * 3.1); }                              // -0.7..0.7: a drift of one kind's own
  }
  Object.assign(Spot.prototype, { low: 0, home: 0, sour: 9 });
  return (x, z) => new Spot(x, z);
}

export function buildCoast(scene, seed) {
  LOOK.vars = { ...LOOK.vars, ...Object.fromEntries(Object.entries(LOOK.vars).filter(([k]) => k.includes('coast')).map(([k, v]) => [k.replace('coast', 'jungle'), v])) };
  const random = rng(seed * 7919 + 57), land = makeCoast(seed), { at, slope, shore, roads, wayIn, home } = land, weave = new Weave(), swell = new Swell(land);
  const root = new THREE.Group(); root.name = 'The Morrow Sands'; scene.add(root);
  const ways = [...roads, wayIn], start = { x: home.sx * 2.78, z: home.sz * 2.78 };

  // the ground's height as a picture: for the water, the plants and the Warnings (vfx.js); and how high still water stands by it
  const rise = new Uint16Array(N * N * 2);
  land.H.forEach((y, k) => { rise[k * 2] = THREE.DataUtils.toHalfFloat(y); rise[k * 2 + 1] = THREE.DataUtils.toHalfFloat(land.W[k]); });
  hills.map = new THREE.DataTexture(rise, N, N, THREE.RGFormat, THREE.HalfFloatType);
  hills.map.minFilter = hills.map.magFilter = THREE.LinearFilter; hills.map.unpackAlignment = 2; hills.map.needsUpdate = true;
  hills.scale = 1 / (2 * HALF); hills.offset = 0.5;
  const from = lightFrom(land), uniforms = Object.assign(jungleUniforms(weave), calmOf('coast'), sandUniforms(land), skyUniforms(land, rng(seed + 7)), { uLand: { value: hills.map }, uHush: { value: LOOK.num('coast-quiet', 0.12) } }), wind = new Wind(uniforms.uNoise.value, Math.atan2(land.wind.z, land.wind.x), 0);      // (it blows in off the sea, all night: the way its dunes lie)
  Object.assign(uniforms, wind.uniforms);
  uniforms.uViewHaze = { value: uniforms.uHaze.value.clone() };
  uniforms.uMoonDir.value.copy(from);                  // (what the shared shaders call the moon is here the light before the sun)
  corruption.on = true; corruption.uT = uniforms.uT;   // (before any bug is built)

  // --- the Weave's threads: light runs a long way in wet sand and along the trails, and hardly at all in dry
  const edge = 2 * HALF / SIZE;
  for (let k = 0; k < SIZE * SIZE; k++) { const x = (k % SIZE + 0.5) * edge - HALF, z = (((k / SIZE) | 0) + 0.5) * edge - HALF; weave.thread[k] = 0.08 + 0.4 * smooth(0.09, 0.02, at(x, z)); }
  for (const line of ways) for (const [x, z] of line) weave.spot(weave.thread, x, z, 0.085, 1.4);
  for (const [x, z] of rimLine()) weave.spot(weave.thread, x, z, 0.1, 1.4);

  const here = spotter({ land, swell, weave, seed, ways, taken: (x, z, r) => taken(x, z, r) });
  const crowded = new Float32Array(SIZE * SIZE), crowd = { near: (x, z) => weave.read(crowded, x, z), add: (x, z, r) => weave.spot(crowded, x, z, r, 0.9) }, rooted = land.sinks.map((p) => ({ x: p.x, z: p.z, r: p.r * 1.2, tall: 0 }));   // (nothing stands where the sand gives way)
  const taken = (x, z, r) => Math.hypot(start.x - x, start.z - z) < 0.2 + r || rooted.some((p) => Math.abs(p.x - x) < 0.5 && Math.hypot(p.x - x, p.z - z) < p.r + r);
  const ripples = new Ripples((x, z) => land.water(x, z) > 0.001 || at(x, z) < 0.02);
  seaUniforms(uniforms, ripples, swell);
  const ctx = { root, land, weave, swell, uniforms, ripples, here, start, seed, from, rooted, taken, ways, scene, wind, perches: [], solids: [] }, parts = PARTS.map((build) => { const p = build(ctx); ctx.solids.push(...p.solids || []); return p; });
  const spots = settled(grow(random, here, at, taken, crowd, placed(here, random)), { land, swell, here, taken });
  const relics = layRelics({ here: 'coast', root, uniforms, spots, at, roads, taken, dry: (x, z) => shore(x, z) > 0.25 && at(x, z) > swell.tall(x, z) + 0.02 && land.rockAt[0](x, z) < 0.1, seed, sky: SKY });

  uniforms.uGlowMap.value = glowMap(); uniforms.uCast.value = castMap(); uniforms.uPaint.value = paint();
  function castMap() { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; }   // (its plants take no colour from where they stand)
  // the light things throw on what is round them (rgb), and where the mist lies (alpha): off the creeks and the lagoon, and thick over the middle
  function glowMap() {
    const n = N, out = new Uint8Array(n * n * 4), drift = noise(rng(seed + 15)), quills = land.places.find((p) => p.kind === 'quills');
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * CELL - HALF, z = (j + 0.5) * CELL - HALF; out[(j * n + i) * 4 + 3] = 255 * Math.min(1, 0.75 * smooth(1.25, 0.2, Math.hypot(x, z)) + 0.45 * smooth(0.12, -0.02, land.gutAt(x, z)) + 0.55 * smooth(quills.r + 0.3, 0.2, Math.hypot(x - quills.x, z - quills.z))) * (0.35 + 0.65 * smooth(-0.25, 0.25, drift(x / 0.9, z / 0.9))); }
    for (const part of parts) part.light?.(out, n);
    const t = new THREE.DataTexture(out, n, n, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }
  // red: the trails' light, green: shade
  function paint() {
    const n = 1024, c = document.createElement('canvas'), q = c.getContext('2d'), px = (v) => (v + HALF) / (2 * HALF) * n, m = n / (2 * HALF), wander = noise(rng(seed + 5));
    c.width = c.height = n; shadePicture(land, from, q, n); q.globalCompositeOperation = 'lighter';
    const blob = document.createElement('canvas'), b = blob.getContext('2d'); blob.width = blob.height = 32;
    const g = b.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#008000'); g.addColorStop(1, '#000'); b.fillStyle = g; b.fillRect(0, 0, 32, 32);
    for (const [name, kind] of Object.entries(COAST_PLANTS)) if (kind.shade) { const s = spots[name]; for (let i = 0; i < s.length; i += 8) { const r = kind.shade * s[i + 3]; q.drawImage(blob, px(s[i]) - r * m, px(s[i + 2]) - r * m, r * m * 2, r * m * 2); } }
    for (const part of [...parts, relics]) part.shade?.(q, px, m);
    // a trail: a soft band that wanders, swells and thins (shore.js has the same, and says why each stroke is clipped to its own patch)
    q.lineCap = q.lineJoin = 'round'; q.filter = 'blur(5px)';
    const stroke = (X, Y, x, y) => { const l = Math.floor(Math.min(X, x) - q.lineWidth / 2 - 16), t = Math.floor(Math.min(Y, y) - q.lineWidth / 2 - 16); q.save(); q.beginPath(); q.rect(l, t, Math.ceil(Math.abs(X - x) + q.lineWidth) + 34, Math.ceil(Math.abs(Y - y) + q.lineWidth) + 34); q.clip(); q.beginPath(); q.moveTo(X, Y); q.lineTo(x, y); q.stroke(); q.restore(); };
    ways.forEach((line, w) => { for (let s = 0; s < 3; s++) { const own = s * 7.3 + w * 31; line.forEach(([x, z], i) => { if (!i) return; const [X, Z] = line[i - 1], l = Math.hypot(x - X, z - Z) || 1, go = (s ? smooth(0.1, 0.35, wander(i / 8 + own, own)) : 0.75 + 0.25 * wander(i / 6 + own, own)) * smooth(FLAT - 0.15, FLAT + 0.3, Math.hypot(x, z)), o = (s ? 0.13 * (s * 2 - 3) : 0) + 0.12 * wander(i / 7 + own, 3.3), p = -(z - Z) / l * o, r = (x - X) / l * o; if (go < 0.03) return; q.strokeStyle = `rgb(${Math.round((s ? 90 : 165) * go)},0,0)`; q.lineWidth = m * (s ? 0.035 : 0.075 + 0.05 * wander(i / 5 + own, 8)); stroke(px(X + p), px(Z + r), px(x + p), px(z + r)); }); } });
    q.filter = 'none';
    weatherGround('coast', land, seed, root, uniforms, q, (x, z) => land.rockAt.some((rock) => rock(x, z) > 0.02));   // (the rocks are meshes of their own over the ground: coast-rocks.js)
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }

  // --- the ground, in tiles: drawn, stood on, and kept in front of by the camera
  const sand = sandMaterial(uniforms); sand.userData.sound = 'sand';
  const H = (i, j) => land.H[Math.max(0, Math.min(N - 1, j)) * N + Math.max(0, Math.min(N - 1, i))];
  for (let b = 0; b < N / TILE; b++) for (let a = 0; a < N / TILE; a++) {
    const w = Math.min(TILE, N - 1 - a * TILE), d = Math.min(TILE, N - 1 - b * TILE), pos = [], nor = [], ix = [], v = new THREE.Vector3();
    for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) {
      const I = a * TILE + i, J = b * TILE + j, k = j * (w + 1) + i;
      pos.push((I + 0.5) * CELL - HALF, H(I, J), (J + 0.5) * CELL - HALF); v.set(H(I - 1, J) - H(I + 1, J), 2 * CELL, H(I, J - 1) - H(I, J + 1)).normalize(); nor.push(v.x, v.y, v.z);
      if (i < w && j < d) ix.push(...(leans(land.H, J * N + I) ? [k, k + w + 1, k + w + 2, k, k + w + 2, k + 1] : [k, k + w + 1, k + 1, k + 1, k + w + 1, k + w + 2]));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix);
    const m = new THREE.Mesh(g, sand); m.name = 'jungle ground'; m.userData.structural = m.userData.crawl = true; root.add(m);   // (the name the jelly's footing knows: player.js; and a bug crawls over it: bug-crawl.js)
  }
  // what holds the jelly in: flat walls no one sees, where the deep water begins and at the foot of the old cliff
  const solids = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x ? 0.2 : 2 * PLAY + 0.4, 6, z ? 0.2 : 2 * PLAY + 0.4), new THREE.MeshBasicMaterial({ visible: false }));
    m.name = 'coast edge'; m.position.set(x * (PLAY + 0.1), 2, z * (PLAY + 0.1)); m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
    return m;
  });
  for (const p of parts) solids.push(...p.solids || []);

  // --- the water, and the sky it shows
  buildSky(root, uniforms);
  const sea = new Sea(root, uniforms, land, swell); new River(root, waterUniforms(uniforms, ripples), land, rng(seed + 80));

  const sky = new THREE.HemisphereLight(LOOK.color('jungle-actor-sky', '#b9d3da'), LOOK.color('jungle-actor-under', '#4a4a42'), LOOK.num('jungle-actor-fill', 1.5));
  const key = new THREE.DirectionalLight(LOOK.color('jungle-actor-moon', '#dbe8f2'), LOOK.num('jungle-actor-key', 1.6));
  key.position.copy(from).setY(Math.max(from.y, 0.5)); root.add(sky, key);

  return new Coast({ relics, parts, taken, scene, root, seed, land, weave, swell, random, uniforms, wind, spots, solids, here, ripples, sea, start, ways, crawl: new Crawl(at, [...solids.filter((m) => m.userData.crawl), ...parts.flatMap((p) => p.over || [])], HALF) });
}

class Coast {
  // its own bugs in place of the apartment's (content/worlds/wild.kdl, bug … in="coast"), their bodies in coast-bugs.js (loaded once the content is read: boot.js)
  get place() { return 'coast'; }
  bugs() { return import('./coast-bugs.js'); }
  constructor(parts) {
    Object.assign(this, parts);
    const { root, uniforms, spots, weave } = this;
    this.meadow = new Meadow(root, uniforms, spots, rng(this.seed + 3), COAST_PLANTS);
    for (const K of this.meadow.kinds) suitCoast(K.mesh.material, K.kind, K.name);
    this.uniforms = { ...uniforms, ...standsOut() };      // (what fights here takes these: only the scenery is quieter, as in shore.js)
    this.corrupt = new THREE.Color(LOOK.color('jungle-corrupt', '#f4e6d0')); this.halo = LOOK.num('jungle-corrupt-halo', 0.1); this.trail = LOOK.nums('jungle-corrupt-trail', [0.02, 0.6]);
    this.t = this.ran = 0;                       // s into the night
    this.freed = [0, 0, 0]; this.freeing = [false, false, false];       // how far each high ground's Elite has let go, 0..1
    this.parts.push(this.tide = new Tide(this));                        // (the last of them: how the night ends)
    this.sower = new TreasureSeed(this.root, this.uniforms, { ways: [this.parts.find((p) => p instanceof ElderRoot).line], dims: [this.uniforms.uPulse.value, this.uniforms.uElderLight.value], land: this.land, crawl: this.crawl, level: (x, z) => this.level(x, z), ripples: this.ripples, most: LIGHT_WAY });
    this.stage = this.makeStage(); this.opening = new WalkIn(this, (w) => new WaveIn(this, w));
    this.plan = [['Coast', [[-PLAY, -PLAY], [PLAY, -PLAY], [PLAY, PLAY], [-PLAY, PLAY]]]];
    this.last = new THREE.Vector3(...this.stage.start); this.stepped = 0; this.slow = 0; this.touch = 0;
    bus.on('land', ({ pos, drop }) => { this.ripples.push(pos.x, pos.z, 0.045, Math.min(1.4, 0.6 + drop * 4)); weave.pulse(pos.x, pos.z, Math.min(1.5, 0.7 + drop * 3)); weave.spot(weave.press, pos.x, pos.z, 0.16, 1); });
    bus.on('impact', ({ pos }) => weave.spot(weave.press, pos.x, pos.z, 0.2, 0.8));
    bus.on('elite_defeated', ({ elite }) => { if (elite.spec?.top >= 0) this.wake(elite.spec.top); });
    this.sleep();
  }

  // --- the parts that what fights here has to do with: the hazards (`wave`, `slip`, `sinks`: coast-hazards.js), and the rocks (`columns`, `arch`, `blocks`: coast-rocks.js)
  get hazards() { return this.parts.find((p) => p.sinks); }
  get rocks() { return this.parts.find((p) => p.columns); }

  // --- an Elite lets go of its high ground, and the light comes up a third
  wake(i, at_ = 0) { if (this.freeing[i]) return; this.freeing[i] = true; this.freed[i] = Math.max(this.freed[i], at_); for (const p of this.parts) p.wake?.(i, at_); bus.emit('coast_wakes', { top: i }); }

  // --- the water: how high it stands here now, whether or not the ground is higher; and how deep that is (below 0: how far over it the ground is)
  level(x, z) { if (this.tide?.on) return this.tide.y + 0.002; const y = this.land.level(x, z); if (y > 0.001) return y; const s = this.stream(x, z); return s ? s.y : this.land.shore(x, z) < 1.5 ? this.swell.level(x, z) : -9; }
  deep(x, z) { return this.level(x, z) - this.land.at(x, z); }
  sour() { return 0; }
  // the river's own piece here, or null
  stream(x, z) { if (this.tide?.on) return null; const { river, still } = this.land; let best = null, d = 1; for (let i = 0; i <= still; i++) { const p = river[i], q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < p.half * p.half && q < d) { d = q; best = p; } } return best; }

  makeStage() {
    const { at, slope, shore } = this.land, spots = [], random = this.random, { duration, clock, music, treasures, toughness, bugs, xpMult, eliteHp } = STAGE4, { id } = STAGE1, { start } = this;
    const flat = (x, z) => { for (let i = 0; i < 8; i++) if (Math.abs(at(x + Math.cos(i * TAU / 8) * 0.05, z + Math.sin(i * TAU / 8) * 0.05) - at(x, z)) > 0.016) return false; return true; };
    // where a Treasure may be: dry, level, clear of what grows and stands here (run.js levelSpot asks it too)
    const open = (x, z) => !(Math.max(Math.abs(x), Math.abs(z)) > PLAY - 0.2 || Math.hypot(x, z) < 0.9 || at(x, z) < 0.055 || slope(x, z) > 0.2 || !flat(x, z) || this.stream(x, z) || this.taken(x, z, 0.08));
    const fill = (random, most, apart) => { for (let t = 0; t < 9000 && spots.length < most; t++) {
      const x = (random() * 2 - 1) * (PLAY - 0.2), z = (random() * 2 - 1) * (PLAY - 0.2);
      if (!open(x, z) || spots.some((s) => Math.hypot(s.at[0] - x, s.at[2] - z) < apart)) continue;
      spots.push({ at: [x, at(x, z), z], label: at(x, z) > 0.3 ? 'on high ground' : shore(x, z) < 0.3 ? 'by the water' : 'out on the sand', area: `${x > 0 ? 'east' : 'west'} ${z > 0 ? 'south' : 'north'}` });
    } };
    fill(random, 16, 0.9); fill(rng(99), 40, 0.6);   // (more between them, on dice of their own: a Treasure must find a few near you in any corner, stages.js WILD_REACH)
    return {
      id, duration, clock, music, track: 'music-sands', treasures, bugs, xpMult,   // as long as the apartment's act 4 night, and paced as it is
      toughness, eliteHp,                  // Health as in the apartment's act 4
      power: 1, bugPower: STAGE4.power, bossPower: 1,   // (what a hit is multiplied by: a bug's as in act 4, the Boss's by nothing)
      signs: ['High tide', 'Tide turning', 'Tide going out', 'Tide far out', 'Low tide', 'The sea gone out'],   // how far the night has gone, in place of the hour (run.js)
      name: 'The Morrow Sands', subtitle: 'A test world', rooms: ['Coast'], parts: [],
      tick: (run, dt) => { if (run.t < this.ran) this.sleep(); this.ran = run.t; for (const p of this.parts) p.tick?.(run, dt); },   // (a new night: it is all as it was)
      test: true,                          // not the apartment's: only a real run through the new world is saved and scored here, a visit is a dev run (run.js wildRun)
      won: 'You are home, little light.',   // the ending's line (victory.js)
      regrow: (beaten) => { this.sleep(); this.ran = 0; for (const e of this.stage.elites) if (beaten.has(e.kind)) this.wake(e.top, 1); },   // a run picked up part way: what its beaten Elites freed is free
      wading: (p) => { const d = this.deep(p.x, p.z); return d > 0.012 && p.y < this.level(p.x, p.z) - 0.008; },
      downstream: (p, v) => { const c = this.stream(p.x, p.z), { river } = this.land, q = c && river[Math.min(this.land.still, river.indexOf(c) + 3)]; if (!c || c === q) return 0; const l = Math.hypot(q.x - c.x, q.z - c.z) || 1, s = Math.hypot(v.x, v.z); return s > 0.05 ? Math.max(0, ((q.x - c.x) * v.x + (q.z - c.z) * v.z) / (l * s)) : 0; },   // 1 going down with the river (run.js)
      bed: 'coast', hears: (p) => this.hears(p),   // its own sound (ambience.js)
      night: 4,                            // act 4's bugs come out here, at act 4's Health (`toughness`; run.js nightOf)
      ground: at, hills: at,
      start: [start.x, at(start.x, start.z) + 0.002, start.z], face: Math.atan2(-start.x, -start.z),   // on a rise of sand under the old cliff, the whole strand before it and the dawn over that
      boss: this.tide.block(), hush: () => this.tide.hush,
      sower: this.sower,                   // the light the Elderbell sends ahead of a scheduled Treasure (run.js scheduleTreasures)
      open, vents: [], climbs: [], walls: [], spots: this.relics.apart(spots), elites: this.elites(),
      exits: Array.from({ length: 26 }, () => { for (;;) { const x = (random() * 2 - 1) * (PLAY - 0.3), z = (random() * 2 - 1) * (PLAY - 0.3); if (at(x, z) > 0.05 && slope(x, z) < 0.4 && Math.hypot(x, z) > 1 && !this.taken(x, z, 0.05)) return [x, z, shore(x, z) < 0.3 ? 'floor damp' : 'floor shade']; } }),
    };
  }

  // where each of ELITES waits: in the middle of its own high ground, awake once the jelly is up there with it (as in shore.js)
  elites() {
    const { at, tops } = this.land, low = 0.15, box = (s, near) => (s > 0 ? [near, 3.5] : [-3.5, -near]);
    return ELITES.map(({ kind, brain, make, near = 2.15 }) => {
      const t = tops.find((q) => q.make === make), y = at(t.x, t.z), [x0, x1] = box(t.sx, near), [z0, z1] = box(t.sz, near);
      return { kind, brain, jungle: this, top: tops.indexOf(t), at: [t.x, y, t.z], face: Math.atan2(-t.x, -t.z), area: `${t.sx > 0 ? 'east' : 'west'} ${t.sz > 0 ? 'south' : 'north'} high ground`, wake: { min: [x0, y - low, z0], max: [x1, y + 0.9, z1] } };
    });
  }

  // What reaches the jelly at p, for its bed of sound (ambience.js COAST says what each is)
  hears(p) {
    const { land, swell, weave: W, uniforms: U, t } = this, { x, z } = p, H = this.heard ||= { calm: 1, t: -1 }, E = this.earshot ||= this.listenTo();
    if (t >= H.t && t < H.t + 0.1) return H;      // (ten times a second is enough: the bed follows it more slowly than that)
    H.gust = this.wind.at(x, z); H.dawn = U.uDawn.value; H.sea = smooth(3.4, 0.2, land.inland(x, z));
    // the waves are the ones that are seen: each stretch of beach is asked how long ago the last one got there (coast-swell.js), and how far the long one has it now
    let all = 1e-9, most = 0, side = 0, crash = 0, wash = 0, back = 0, long = 0;
    for (const q of E.surf) {
      const u = q.x - x, v = q.z - z, d = u * u + v * v, k = q.tall / (1 + 12 * d) ** 2, since = swell.since(q.x, q.z), comes = Math.max(0, 1 - (PERIOD - since) / 0.5);
      all += k; most = Math.max(most, q.tall / (1 + 2.2 * d) ** 2);      // (what is right beside it counts for most: a wave gets to one end of a beach well before the other)
      side += k * this.aside(u, v); long += k * swell.longAt(q.x, q.z);
      crash += k * Math.max(comes * comes, Math.exp(-since * 1.7)); wash += k * smooth(0, 0.5, since) * smooth(2.9, 0.9, since); back += k * smooth(1.6, 2.7, since) * smooth(4.7, 3.4, since);
    }
    H.surf = Math.sqrt(most); H.surfSide = side / all; H.drawn = Math.min(1, Math.max(0, -long / all / 0.045)); H.surge = Math.min(1, Math.max(0, long / all / 0.056)) * (0.3 + 0.7 * H.surf);
    const here = H.surf / all * (1 - H.drawn); H.crash = crash * here; H.wash = wash * here; H.back = back * here;
    // the river, where it comes over, and still water close by
    const by = (list, k) => { let near = 1e9, at = null; for (const c of list) { const d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < near) { near = d; at = c; } } return at ? [1 / (1 + k * near), this.aside(at.x - x, at.z - z)] : [0, 0]; };
    [H.water, H.side] = by(land.river, 4); H.water *= 0.8; [H.fall, H.fallSide] = by(E.falls, 3);
    const e = 0.06, u = land.shore(x - e, z) - land.shore(x + e, z), v = land.shore(x, z - e) - land.shore(x, z + e), l = Math.hypot(u, v);
    H.lap = smooth(0.7, 0, land.shore(x, z)) * (1 - 0.85 * H.surf); H.lapSide = this.aside(u, v) * Math.min(1, l * 9);
    const d = Math.hypot(x, z), breath = U.uBreath.value; H.well = smooth(1.9, 0.35, d) ** 1.4; H.wellSide = this.aside(-x, -z); H.breath = breath ? Math.sin(Math.PI * breath) : 0;
    for (const q of E.places) { H[q.kind] = smooth(q.r + 0.8, q.r * 0.3, Math.hypot(q.x - x, q.z - z)); H[q.side] = this.aside(q.x - x, q.z - z); }
    let fear = 0; for (let k = 0; k < 6; k++) fear = Math.max(fear, W.read(W.fear, x + Math.cos(k) * 0.3, z + Math.sin(k) * 0.3));
    H.calm += ((fear > 0.25 ? 0 : 1) - H.calm) * (1 - Math.exp(Math.min(0, H.t - t) * 1.8)); H.t = t;
    return H;
  }
  // what there is to be heard, found once: a point every so often along each beach the waves break on, the steep of the river, and the middles of the places
  listenTo() {
    const { land, swell } = this, surf = [], places = [...land.tops.map(({ make, x, z }) => ({ kind: make, x, z, r: 1.15 })), ...land.places].map(({ kind, x, z, r }) => ({ kind, x, z, r, side: `${kind}Side` }));
    for (let x = -PLAY; x < PLAY; x += 0.24) for (let z = -PLAY; z < PLAY; z += 0.24) { const tall = swell.tall(x, z); if (Math.abs(land.shore(x, z)) < 0.13 && tall > 0.02 && !this.stream(x, z)) surf.push({ x, z, tall: Math.min(1, tall / 0.04) }); }
    return { surf, places, falls: land.river.filter((c) => c.fall > 0.8) };
  }

  // which side of the picture (x, z) m from the jelly is on: -1 left..1 right, 0 right under it
  aside(x, z) { const yaw = this.yaw || 0; return (x * Math.cos(yaw) - z * Math.sin(yaw)) / Math.max(Math.hypot(x, z), 0.5); }

  // Once a frame, after the camera has moved (the jungle's `update`, and called as it is: main.js)
  update(dt, view) {
    const { player, bugs, camera, color, low, glow } = view; view.coast = this;
    const W = this.weave, P = player.position, U = this.uniforms;
    this.t += dt; this.relics.settle(); this.opening?.comes?.flows(dt, this.opening.on);
    U.uT.value = this.t; this.swell.set(this.t, this.swell.uniforms.uLong.value.x, this.swell.uniforms.uLong.value.y); this.wind.set(this.t); U.uJ.value.copy(P); wakeMist(U, P, dt); U.uJellyColor.value.copy(color); U.uCloud.value.z = this.t * 0.006;
    if (dt > 0) {
      const step = Math.hypot(P.x - this.last.x, P.z - this.last.z), near = P.y - this.land.at(P.x, P.z) < 0.03;
      if (step > 0.6) { this.last.copy(P); this.reset(P); }   // put somewhere else (a new run)
      this.last.copy(P);
      if (near) { W.spot(W.press, P.x, P.z, 0.075, 5 * dt); this.stepped += step; if (this.stepped > 0.24) { this.stepped = 0; W.pulse(P.x, P.z, 0.62); } }
      const edge = Math.max(Math.abs(P.x), Math.abs(P.z));
      if (edge > PLAY - 0.09 && (this.touch -= dt) <= 0) { this.touch = 0.9; const q = (PLAY + 0.04) / edge; W.pulse(P.x * q, P.z * q, 0.8); }
      for (const e of bugs) if (!e.dead && !e.proxy && Math.abs(e.pos.x - P.x) < 2.4 && Math.abs(e.pos.z - P.z) < 2.4) glow.hold(SICK.set(e.pos.x, e.pos.y + e.r * 0.6, e.pos.z), this.corrupt, e.r * 5, this.halo * (0.85 + 0.15 * Math.sin(this.t * 5 + e.pos.x * 9)));
      if ((this.slow -= dt) <= 0) {        // the slower things, ten times a second
        this.slow = 0.1;
        for (const e of bugs) if (!e.dead && !e.proxy && Math.abs(e.pos.x - P.x) < 2.2 && Math.abs(e.pos.z - P.z) < 2.2) W.spot(W.fear, e.pos.x, e.pos.z, this.trail[0] + e.r, 0.4, e.T.fly ? 0.35 : this.trail[1]);
      }
      let light = 0; for (let i = 0; i < 3; i++) { if (this.freeing[i]) this.freed[i] = Math.min(1, this.freed[i] + dt / COMING); light += smooth(0, 1, this.freed[i]) / 3; } U.uDawn.value = light;
      this.stirWater(dt, P, step / dt, bugs);
      this.sower.update(dt, glow, W); W.update(dt);
    }
    lightOpenAir(this, camera);
    this.yaw = Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10]);
    this.meadow.update(camera, dt, low ? 0.45 : 1, ROOM);
    for (const p of this.parts) p.update?.(dt, view);
  }

  stirWater(dt, P, speed, bugs) {
    const R = this.ripples, low = (x, y, z) => y - this.land.at(x, z) < 0.03;
    R.move(P.x, P.z);
    if (low(P.x, P.y, P.z)) R.push(P.x, P.z, 0.036, Math.min(9, 0.9 + speed * 22) * dt * (1 + 0.8 * Math.sin(this.t * 5)));
    for (const e of bugs) if (!e.dead && !e.proxy && low(e.pos.x, e.pos.y, e.pos.z)) R.push(e.pos.x, e.pos.z, 0.02, 4 * dt * (0.5 + 0.5 * Math.sin(this.t * 17 + e.pos.x * 40)));
    R.update(dt);
  }

  reset(P) { this.ripples.clear(); this.weave.clear(); this.stepped = 0; for (const p of this.parts) p.reset?.(P); }
  holdBack(on) { for (const p of this.parts) p.hold?.(on); }          // its hazards stay away, or come again (kit.js fresh)
  sleep() { this.freed.fill(0); this.freeing.fill(false); this.uniforms.uDawn.value = 0; for (const p of this.parts) p.sleep?.(); for (let i = 0; i < EXPERIMENTS.awake; i++) this.wake(i, 1); }
}
