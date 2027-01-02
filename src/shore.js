// The Paleshore (?shore=1): a hidden test world in place of act 1's apartment, the salt the bog runs out into. The jungle gives light, the bog takes
// it, and the shore keeps it: nothing here has been let end.
//
// It is built out of the jungle's parts, as the bog is (the Weave, the plants, the ripples, the river: jungle-*.js), on a land of its own
// (shore-land.js) with a ground (shore-salt.js), water (shore-water.js) and sky (shore-horizon.js) of its own. `--shore-…` values in look.css stand
// in for their `--jungle-…` ones here, so everything shared takes the shore's colours by itself.
//
// Its story, which can be watched going round: light runs in the cracks where water used to. The jelly's steps send it out in teal, and a corrupted bug's in
// a gritty magenta. Each of the three high grounds keeps a dry channel shut; when its Elite falls (`wake`) the river comes down through that third
// of the map, and what has stood still there for an age goes on: brine clears to green and turquoise, grey stubs turn green, water lies on the plates and the sky in it.
//
//   ?shore=1   a new shore each load      ?shore=7   always shore number 7 (stories use this)      &awake=3   its three rivers run from the start (or 1, or 2)
import { weatherGround } from './ground-drift.js';
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { EXPERIMENTS } from './experiments.js';
import { STAGE1 } from './stage1.js';
import { STAGE3 } from './stage3.js';
import { RootIn } from './act-arrival.js';
import { WalkIn } from './act-opening.js';
import { ShoreLeaving } from './shore-leaving.js';
import { CELL, HALF, N, PLAY, noise, rng, smooth } from './jungle-land.js';
import { Weave, SIZE } from './jungle-weave.js';
import { Wind } from './jungle-wind.js';
import { calmOf, jungleUniforms, lightOpenAir, standsOut, wake as wakeMist } from './jungle-shader.js';
import { Ripples } from './jungle-water.js';
import { rimLine } from './jungle-rim.js';
import { Meadow } from './jungle-plants.js';
import { layRelics } from './rival-relics.js';
import { LIGHT_WAY, TreasureSeed } from './treasure-seed.js';
import { Crawl } from './bug-crawl.js';
import { corruption, hills } from './vfx.js';
import { leans } from './mire-land.js';
import { makeShore } from './shore-land.js';
import { MIRROR, saltMaterial, saltUniforms, shadePicture, stainOf } from './shore-salt.js';
import { SKY, buildSky, moonOver, skyUniforms } from './shore-horizon.js';
import { Brine, Channel } from './shore-water.js';
import { SHORE_PLANTS, drifts, rootMarks, settled, shaken, stoneOver, suitShore } from './shore-plants.js';
import { buildSalts } from './shore-salts.js';
import { buildTrees } from './shore-trees.js';
import { buildBirds } from './shore-birds.js';
import { buildShells } from './shore-shells.js';
import { buildBolt } from './shore-bolt.js';
import { THIN, buildThins } from './shore-thin.js';
import { buildReef } from './shore-reef.js';
import { buildCrystals } from './shore-crystals.js';
import { buildBones } from './shore-bones.js';
import { buildPools } from './shore-pools.js';
import { buildAir } from './shore-air.js';
import { buildSound } from './shore-sound.js';
import { buildFlock } from './shore-flock.js';
import { buildScuttle } from './shore-scuttle.js';
import { buildUnder } from './shore-under.js';
import { Wrackhound } from './wrackhound.js';
import { loadWrackhound } from './wrackhound-model.js';
import { Saltwright } from './saltwright.js';
import { Shellwarden } from './shellwarden.js';
import { Rise } from './stillclaw-rise.js';
import { Spray } from './spray.js';
import { loadStillclaw } from './stillclaw-skin.js';

const TAU = Math.PI * 2, TILE = 44, ROOM = 104000;   // (TILE: squares a side of one piece of ground, a draw each: nearly all of them are in view at once; ROOM: triangles for the plants)
const COMING = 15;                                   // s the river takes to come all the way down its channel and out over its third
const PALES = LOOK.num('shore-stars-pale', 0.8);     // how much of its stars has gone by the end of the night
const SLEEP = 12;                                    // s from one breath of the sleeper under the hill to the next
const LIVELY = LOOK.num('shore-lively', 0.7);        // how much of what lives here is up and about while the land still sleeps (`ctx.livelyAt`, for animals; the land, its plants and its water go by `awakeAt`)
const SICK = new THREE.Vector3(), SEEN = new THREE.Matrix4(), PLACE_SIDE = { pools: 'poolsSide', reef: 'reefSide', crystals: 'crystalsSide', bones: 'bonesSide' };
// The parts of the shore that live in files of their own. Each is built before the plants, in this order, from one `ctx` (buildShore), and stands clear of
// what is in `ctx.rooted` ([{ x, z, r, tall? }]: `tall` for what is low, m), adding its own there, and puts where a bird may land in `ctx.perches` ([{ x, y, z }]) and what
// stops nobody but would stick through a bird in `ctx.spikes` ([{ x, y, z, r }], points along it); `ctx.solids` has the `solids` of those built before it. What it gives back may have, all of them optional:
//   shade(q, px, m)     draws its shadow, and the dark at its foot, on the ground's shade: canvas `q`, `px(x)` metres to pixels, `m` pixels to a metre; green, added
//   light(map, n)       adds the light that lies about it to the glow map: n x n squares, four bytes each (rgb light, a mist)
//   update(dt, view)    once a frame, after the camera has moved. view: { shore, player, bugs, foes, elites, camera, color, low, high, glow, renderer, eye, sees }: `foes` whom an animal minds (`look`), `eye` { x, z, r } the ground in the middle of the picture, and how far from
//                       there the picture reaches (m); `sees(x, y, z, more)` is that spot in the picture, or within `more` of its edge (0.2: a fifth of the picture's half)? So nothing that lives has to come or go where it is seen
//   living(add)         tells of each animal it has: add(kind, x, y, z, moving). (`Shore.living`: how much is going on where the player looks)
//   tick(run, dt)       once a step of the game, for what it does to the jelly and the bugs
//   wake(i), sleep()    high ground `i` has let its river go (how far that has come: ctx.awakeAt(x, z), 0..1); and a new night: all as it was
//   reset(P)            the jelly has been put somewhere else
//   solids              meshes no one sees, already in the scene, that stop the jelly (userData.noCollide, as main.js adds them itself); with userData.crawl a bug climbs them
//   over                meshes a bug climbs over that stop nobody
const PARTS = [buildReef, buildCrystals, buildBones, buildPools, buildSalts, buildTrees, buildBirds, buildShells, buildThins, buildBolt, buildUnder, buildScuttle, buildFlock, buildAir, buildSound];
// Its own Elites, a row each: { kind, brain, make, load }, `load` what must have come down before the shore is built (loadShore), `make` the high ground made for it (land.tops): 'mirror' the Wrackhound's, 'towers' the Saltwright's,
// 'steps' the Shellwarden's. Beaten, each lets its own river go (`spec.top`, wake).
const ELITES = [
  { kind: 'wrackhound', brain: Wrackhound, make: 'mirror', load: loadWrackhound, near: 1.6 },
  { kind: 'saltwright', brain: Saltwright, make: 'towers' },
  { kind: 'shellwarden', brain: Shellwarden, make: 'steps' },
];
export const loadShore = () => Promise.all([loadStillclaw(), ...ELITES.map((e) => e.load?.())]);

export function buildShore(scene, seed) {
  LOOK.vars = { ...LOOK.vars, ...Object.fromEntries(Object.entries(LOOK.vars).filter(([k]) => k.includes('shore')).map(([k, v]) => [k.replace('shore', 'jungle'), v])) };
  const random = rng(seed * 7919 + 31), land = makeShore(seed, THIN.on), { at, slope, shore, roads, deepRoot, home } = land, weave = new Weave();
  const root = new THREE.Group(); root.name = 'The Salt Flats'; scene.add(root);
  const ways = [...roads, deepRoot], start = { x: home.sx * 2.78, z: home.sz * 2.78 };

  // the ground's height as a picture: for the water, the plants and the Warnings (vfx.js); and how high the brine by it stands, a square past its edge too (shore-mirror.js)
  const rise = new Uint16Array(N * N * 2).fill(THREE.DataUtils.toHalfFloat(-9)), stands = (k) => [k, k + 1, k - 1, k + N, k - N, k + N + 1, k + N - 1, k - N + 1, k - N - 1].map((q) => land.W[q]).find((y) => y > -1) ?? -9;
  land.H.forEach((y, k) => { rise[k * 2] = THREE.DataUtils.toHalfFloat(y); rise[k * 2 + 1] = THREE.DataUtils.toHalfFloat(stands(k)); });
  hills.map = new THREE.DataTexture(rise, N, N, THREE.RGFormat, THREE.HalfFloatType);
  hills.map.minFilter = hills.map.magFilter = THREE.LinearFilter; hills.map.unpackAlignment = 2; hills.map.needsUpdate = true;
  hills.scale = 1 / (2 * HALF); hills.offset = 0.5;
  const moonAt = moonOver(land, rng(seed + 12)), stain = stainOf(land), uniforms = Object.assign(jungleUniforms(weave), calmOf('shore'), saltUniforms(land, stain), skyUniforms(land, rng(seed + 7), moonAt), { uLand: { value: hills.map }, uHush: { value: LOOK.num('shore-quiet', 0.25) } }), wind = new Wind(uniforms.uNoise.value);
  Object.assign(uniforms, wind.uniforms);
  uniforms.uViewHaze = { value: uniforms.uHaze.value.clone() };
  uniforms.uMoonDir.value.copy(moonAt);
  corruption.on = true; corruption.uT = uniforms.uT;   // (before any bug is built)

  // --- the Weave's threads: light runs along the cracks between the plates, and a long way down the trails to the high grounds
  const crack = uniforms.uSalt.value.near, edge = 2 * HALF / SIZE;
  for (let k = 0; k < SIZE * SIZE; k++) { const x = (k % SIZE + 0.5) * edge - HALF, z = (((k / SIZE) | 0) + 0.5) * edge - HALF; weave.thread[k] = crack(x, z) < edge * 0.55 ? 0.52 : 0.08; }
  for (const line of ways) for (const [x, z] of line) weave.spot(weave.thread, x, z, 0.085, 1.4);
  for (const [x, z] of rimLine()) weave.spot(weave.thread, x, z, 0.1, 1.4);

  // --- what a spot is like, for the plants to choose by
  const bare = new Float32Array(SIZE * SIZE); for (const line of ways) for (const [x, z] of line) weave.spot(bare, x, z, 0.12, 0.6);
  const nThick = noise(rng(seed + 1)), marks = uniforms.uKind.value.image.data, off = new Float32Array(N * N).fill(0.6);   // (off: how far to the nearest road, m)
  for (const line of ways) for (const [a, b] of line) { const q = 12, ci = Math.floor((a + HALF) / CELL), cj = Math.floor((b + HALF) / CELL); for (let j = Math.max(0, cj - q); j <= Math.min(N - 1, cj + q); j++) for (let i = Math.max(0, ci - q); i <= Math.min(N - 1, ci + q); i++) off[j * N + i] = Math.min(off[j * N + i], Math.hypot((i + 0.5) * CELL - HALF - a, (j + 0.5) * CELL - HALF - b)); }
  const grounds = Object.fromEntries([...land.places.map((p) => [p.kind, p]), ...land.tops.map((t) => [t.make, { x: t.x, z: t.z, r: 1.35 }])]);
  const bedAt = (x, z) => { let d = 9; for (let i = 0; i < land.river.length; i += 3) d = Math.min(d, Math.hypot(land.river[i].x - x, land.river[i].z - z) - land.river[i].half); return smooth(0.06, -0.03, d); };
  // (each worked out only when it is asked for: a hundred thousand spots are looked at)
  class Spot {
    constructor(x, z) { this.x = x; this.z = z; this.k = Math.max(0, Math.min(N - 1, Math.floor((z + HALF) / CELL))) * N + Math.max(0, Math.min(N - 1, Math.floor((x + HALF) / CELL))); }
    get pool() { return shore(this.x, this.z); }
    get slope() { return slope(this.x, this.z); }
    get stain() { return marks[this.k * 4 + 2] / 255; }
    get crack() { return crack(this.x, this.z); }
    get bed() { return marks[this.k * 4 + 3] / 255; }
    get road() { return off[this.k]; }                                            // how far to a road (m)
    get spring() { return land.springAt(this.x, this.z); }                        // how awake it is from the first
    get her() { return Math.hypot(this.x, this.z); }
    get worn() { return Math.max(weave.read(bare, this.x, this.z), smooth(0.26, 0.17, this.road), this.bed); }
    get calm() { let q = 9; for (const t of land.tops) q = Math.min(q, Math.hypot(t.x - this.x, t.z - this.z)); return smooth(0.72, 0.95, q); }   // 0 where an Elite fights
    get room() { return taken(this.x, this.z, 0.02) ? 0 : 1; }                    // 0 where something stands
    near(name) { const p = grounds[name]; return smooth(p.r + 0.35, p.r - 0.1, Math.hypot(p.x - this.x, p.z - this.z)); }   // how far in it is on one of the seven places (land.places' kinds, land.tops' makes), 0..1
    patch(own, wide) { return nThick(this.x / wide + own * 7.3, this.z / wide - own * 3.1); }                              // -0.7..0.7: a drift of one kind's own
  }
  const here = (x, z) => new Spot(x, z);
  const rooted = land.thins.map((p) => ({ x: p.x, z: p.z, r: p.r * 1.25, tall: 0 })); if (land.heap) rooted.push({ ...land.heap, tall: 0 });   // (nothing stands on thin salt, or where the Shellwarden heaps its shells)
  const taken = (x, z, r) => Math.hypot(start.x - x, start.z - z) < 0.2 + r || rooted.some((p) => Math.abs(p.x - x) < 0.4 && Math.hypot(p.x - x, p.z - z) < p.r + r);
  const ctx = { root, land, weave, uniforms, here, start, stain, seed, moonAt, rooted, taken, ways, scene, perches: [], spikes: [], solids: [], awakeAt: (x, z) => awakeAt(land, uniforms.uAwake.value, x, z), livelyAt: (x, z) => LIVELY + (1 - LIVELY) * awakeAt(land, uniforms.uAwake.value, x, z) }, parts = PARTS.map((build) => { const p = build(ctx); ctx.solids.push(...p.solids || []); return p; });
  const stone = stoneOver(land, ctx.solids, ctx.spikes), spots = settled(drifts(land, here, rng(seed + 21), stone), land, here, stone, taken, ctx.hides);
  const relics = layRelics({ here: 'shore', root, uniforms, spots, at, roads, taken: (x, z, r) => taken(x, z, r) || stone.inside(x, z) || stone.room(x, z) < 9, dry: (x, z) => land.level(x, z) < -1 && land.shore(x, z) > 0.2 && bedAt(x, z) < 0.05, seed, sky: SKY });

  uniforms.uGlowMap.value = glowMap(); uniforms.uCast.value = castMap(); uniforms.uPaint.value = paint();
  function castMap() { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; }   // (its plants take no colour from where they stand)
  // the light things throw on what is round them (rgb: the springs a little warmth), and where the mist lies (alpha): off the bog, and thin in the channels
  function glowMap() {
    const n = N, out = new Uint8Array(n * n * 4), drift = noise(rng(seed + 15)), warm = LOOK.nums('shore-air-spring-light', [20, 15, 7]);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * CELL - HALF, z = (j + 0.5) * CELL - HALF; const o = (j * n + i) * 4, dry = land.level(x, z) > -1 ? 0 : land.springAt(x, z); for (let k = 0; k < 3; k++) out[o + k] = warm[k] * dry; out[o + 3] = 255 * Math.min(1, 0.9 * smooth(0.25, 0.8, stain(x, z)) + 0.35 * smooth(0.03, -0.01, at(x, z)) + 0.3 * bedAt(x, z)) * (0.35 + 0.65 * smooth(-0.25, 0.25, drift(x / 0.9, z / 0.9))); }
    for (const part of parts) part.light?.(out, n);
    const t = new THREE.DataTexture(out, n, n, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }
  // red: the trails' light, green: shade, blue: what is rooted there, and has broken the crust coming up (shore-salt.js)
  function paint() {
    const n = 1024, c = document.createElement('canvas'), q = c.getContext('2d'), px = (v) => (v + HALF) / (2 * HALF) * n, m = n / (2 * HALF), wander = noise(rng(seed + 5));
    c.width = c.height = n; shadePicture(land, moonAt, q, n); q.globalCompositeOperation = 'lighter';
    for (const [name, kind] of Object.entries(SHORE_PLANTS)) if (kind.foot || kind.shade) rootMarks(q, spots[name], kind, px, m);
    for (const part of [...parts, relics]) part.shade?.(q, px, m);
    // a trail is a stretch of the salt whose cracks are alight (shore-salt.js): a soft band that wanders, swells and thins, with a stray or two leaving it
    q.lineCap = q.lineJoin = 'round'; q.filter = 'blur(5px)';
    // (clipped to its own patch: a blurred stroke otherwise blurs the whole picture, over a minute of loading without a graphics card)
    const stroke = (X, Y, x, y) => { const l = Math.floor(Math.min(X, x) - q.lineWidth / 2 - 16), t = Math.floor(Math.min(Y, y) - q.lineWidth / 2 - 16); q.save(); q.beginPath(); q.rect(l, t, Math.ceil(Math.abs(X - x) + q.lineWidth) + 34, Math.ceil(Math.abs(Y - y) + q.lineWidth) + 34); q.clip(); q.beginPath(); q.moveTo(X, Y); q.lineTo(x, y); q.stroke(); q.restore(); };
    ways.forEach((line, w) => { for (let s = 0; s < 3; s++) { const own = s * 7.3 + w * 31; line.forEach(([x, z], i) => { if (!i) return; const [X, Z] = line[i - 1], l = Math.hypot(x - X, z - Z) || 1, go = s ? smooth(0.1, 0.35, wander(i / 8 + own, own)) : 0.75 + 0.25 * wander(i / 6 + own, own), o = (s ? 0.13 * (s * 2 - 3) : 0) + 0.12 * wander(i / 7 + own, 3.3), p = -(z - Z) / l * o, r = (x - X) / l * o; if (go < 0.03) return; q.strokeStyle = `rgb(${Math.round((s ? 90 : 165) * go)},0,0)`; q.lineWidth = m * (s ? 0.035 : 0.075 + 0.05 * wander(i / 5 + own, 8)); stroke(px(X + p), px(Z + r), px(x + p), px(z + r)); }); } });
    q.filter = 'none';
    weatherGround('shore', land, seed, root, uniforms, q);
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }

  // --- the ground, in tiles: drawn, stood on, and kept in front of by the camera
  const bed = channelMap(land), glass = land.tops.find((t) => t.make === 'mirror'), awake = uniforms.uAwake.value;
  // (rings run wherever water stands, and that is on the plates too, on the mirror and where the river has been)
  const ripples = new Ripples((x, z) => land.water(x, z) > 0.001 || bed.at(x, z) !== null || (slope(x, z) < 0.12 && (Math.hypot(x - glass.x, z - glass.z) < MIRROR || awakeAt(land, awake, x, z) > 0.5)));
  const salt = saltMaterial(uniforms, ripples); salt.userData.sound = 'salt';   // (no knock of wood under a landing: shore-sound.js)
  const H = (i, j) => land.H[Math.max(0, Math.min(N - 1, j)) * N + Math.max(0, Math.min(N - 1, i))];
  for (let b = 0; b < N / TILE; b++) for (let a = 0; a < N / TILE; a++) {
    const w = Math.min(TILE, N - 1 - a * TILE), d = Math.min(TILE, N - 1 - b * TILE), pos = [], nor = [], ix = [], v = new THREE.Vector3();
    for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) {
      const I = a * TILE + i, J = b * TILE + j, k = j * (w + 1) + i;
      pos.push((I + 0.5) * CELL - HALF, H(I, J), (J + 0.5) * CELL - HALF); v.set(H(I - 1, J) - H(I + 1, J), 2 * CELL, H(I, J - 1) - H(I, J + 1)).normalize(); nor.push(v.x, v.y, v.z);
      if (i < w && j < d) ix.push(...(leans(land.H, J * N + I) ? [k, k + w + 1, k + w + 2, k, k + w + 2, k + 1] : [k, k + w + 1, k + 1, k + 1, k + w + 1, k + w + 2]));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix);
    const m = new THREE.Mesh(g, salt); m.name = 'jungle ground'; m.userData.structural = m.userData.crawl = true; root.add(m);   // (the name the jelly's footing knows: player.js; and a bug crawls over it: bug-crawl.js)
  }
  // what holds the jelly in: flat walls no one sees, at the foot of the slabs
  const solids = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x ? 0.2 : 2 * PLAY + 0.4, 6, z ? 0.2 : 2 * PLAY + 0.4), new THREE.MeshBasicMaterial({ visible: false }));
    m.name = 'shore edge'; m.position.set(x * (PLAY + 0.1), 2, z * (PLAY + 0.1)); m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
    return m;
  });
  for (const p of parts) solids.push(...p.solids || []);

  // --- the water, and the sky it shows
  buildSky(root, uniforms);
  const brine = new Brine(root, uniforms, land, ripples), channels = land.channels.map((c, i) => new Channel(root, uniforms, land, ripples, c, rng(seed + 80 + i)));

  const sky = new THREE.HemisphereLight(LOOK.color('jungle-actor-sky', '#b9d3da'), LOOK.color('jungle-actor-under', '#4a4a42'), LOOK.num('jungle-actor-fill', 1.5));
  const moon = new THREE.DirectionalLight(LOOK.color('jungle-actor-moon', '#dbe8f2'), LOOK.num('jungle-actor-key', 1.6));
  moon.position.copy(moonAt); root.add(sky, moon);

  return new Shore({ relics, parts, taken, scene, root, seed, land, weave, random, uniforms, wind, spots, solids, here, ripples, start, ways, stain, bed, brine, channels, crawl: new Crawl(at, [...solids.filter((m) => m.userData.crawl), ...parts.flatMap((p) => p.over || [])], HALF) });
}

// which step of a channel a square lies in, if any
function channelMap(land) {
  const map = new Int16Array(N * N).fill(-1), all = land.river;
  all.forEach((p, i) => { const q = Math.ceil(p.half / CELL) + 1, ci = Math.floor((p.x + HALF) / CELL), cj = Math.floor((p.z + HALF) / CELL); for (let b = -q; b <= q; b++) for (let a = -q; a <= q; a++) { const I = ci + a, J = cj + b; if (I < 0 || J < 0 || I >= N || J >= N) continue; const d = Math.hypot((I + 0.5) * CELL - HALF - p.x, (J + 0.5) * CELL - HALF - p.z), k = J * N + I, was = map[k] < 0 ? 9 : Math.hypot((I + 0.5) * CELL - HALF - all[map[k]].x, (J + 0.5) * CELL - HALF - all[map[k]].z); if (d < p.half && d < was) map[k] = i; } });
  return { at: (x, z) => { const i = Math.floor((x + HALF) / CELL), j = Math.floor((z + HALF) / CELL), p = i < 0 || j < 0 || i >= N || j >= N ? -1 : map[j * N + i]; return p < 0 ? null : all[p]; }, next: (p) => all[Math.min(all.length - 1, all.indexOf(p) + 3)] };
}

function awakeAt({ thirdAt, whenAt, springAt }, awake, x, z) { const never = springAt(x, z); if (!awake.x && !awake.y && !awake.z) return never; const w = whenAt(x, z); let sum = 0; for (let i = 0; i < 3; i++) sum += thirdAt[i](x, z) * smooth(w, w + 0.07, awake.getComponent(i) * 1.07); return Math.min(1, never + (1 - never) * sum); }

class Shore {
  // its own bugs in place of the apartment's (content/worlds/wild.kdl, bug … in="shore"), their bodies in shore-bugs.js (loaded once the content is read: boot.js)
  get place() { return 'shore'; }
  bugs() { return import('./shore-bugs.js'); }
  constructor(parts) {
    Object.assign(this, parts);
    const { root, uniforms, spots, weave } = this;
    this.meadow = new Meadow(root, uniforms, spots, rng(this.seed + 3), SHORE_PLANTS);
    for (const K of this.meadow.kinds) suitShore(K.mesh.material, K.kind);
    this.uniforms = { ...uniforms, ...standsOut() };      // (what fights here takes these: only the scenery is quieter)
    this.corrupt = new THREE.Color(LOOK.color('jungle-corrupt', '#ff6a1c')); this.halo = LOOK.num('jungle-corrupt-halo', 0.1); this.trail = LOOK.nums('jungle-corrupt-trail', [0.02, 0.6]);
    this.t = this.ran = 0;                       // s into the night
    this.awake = uniforms.uAwake.value; this.waking = [false, false, false];
    this.spray = new Spray(root, this.uniforms);
    this.rise = new Rise(this);                  // how the Stillclaw stands up at the night's end, and its fight
    this.sower = new TreasureSeed(this.root, this.uniforms, { ways: [this.parts.find((p) => p.elder).elder.line], dims: [this.uniforms.uPulse.value, this.uniforms.uElderLight.value], land: this.land, crawl: this.crawl, level: (x, z) => this.level(x, z), ripples: this.ripples, most: LIGHT_WAY });
    this.stage = this.makeStage(); this.stage.leaving = new ShoreLeaving(this); this.opening = new WalkIn(this, (w) => new RootIn(this, w, this.parts.find((p) => p.deep).deep.down));
    this.plan = [['Shore', [[-PLAY, -PLAY], [PLAY, -PLAY], [PLAY, PLAY], [-PLAY, PLAY]]]];
    this.last = new THREE.Vector3(...this.stage.start); this.stepped = 0; this.slow = 0; this.touch = 0; this.size = new THREE.Vector2();
    bus.on('land', ({ pos, drop }) => { this.ripples.push(pos.x, pos.z, 0.045, Math.min(1.4, 0.6 + drop * 4)); weave.pulse(pos.x, pos.z, Math.min(1.5, 0.7 + drop * 3)); weave.spot(weave.press, pos.x, pos.z, 0.16, 1); shaken(pos, drop, this.t); });
    bus.on('impact', ({ pos }) => weave.spot(weave.press, pos.x, pos.z, 0.2, 0.8));
    bus.on('elite_defeated', ({ elite }) => { if (elite.spec?.top >= 0) this.wake(elite.spec.top); });
    this.sleep();
  }

  // --- waking. High ground `i` (land.tops) lets its river go: it comes down in COMING seconds, and that third of the shore with it
  wake(i, at_ = 0) { if (this.waking[i]) return; this.waking[i] = true; this.awake.setComponent(i, Math.max(this.awake.getComponent(i), at_)); this.channels[i].on = true; for (const p of this.parts) p.wake?.(i, at_); bus.emit('shore_wakes', { top: i }); }
  // how awake a spot is, 0..1 (the shader's own sum: shore-salt.js `awakeAt`)
  awakeAt(x, z) { return awakeAt(this.land, this.awake, x, z); }

  // --- the water: how high it stands here now, how deep it is (below 0: how far over it the ground is). A channel has none until its river has come
  level(x, z) { if (this.rise?.pan.has(x, z)) return -9; const y = this.land.level(x, z); if (y > -1) return y; const p = this.bed.at(x, z); return p && this.awakeAt(x, z) > 0.5 ? p.y : -9; }
  deep(x, z) { return this.level(x, z) - this.land.at(x, z); }
  sour() { return 0; }

  makeStage() {
    const { at, slope, shore } = this.land, spots = [], random = this.random, { duration, clock, music, track, treasures, toughness, bugs, xpMult, eliteHp } = STAGE3, { id, power } = STAGE1, { start } = this, trees = this.parts.find((p) => p.nestSpots); let hung = null;
    const flat = (x, z) => { for (let i = 0; i < 8; i++) if (Math.abs(at(x + Math.cos(i * TAU / 8) * 0.05, z + Math.sin(i * TAU / 8) * 0.05) - at(x, z)) > 0.016) return false; return true; };
    // where a Treasure may be: dry, level, clear of what grows and stands here (run.js levelSpot asks it too)
    const open = (x, z) => !(Math.max(Math.abs(x), Math.abs(z)) > PLAY - 0.2 || Math.hypot(x, z) < 0.8 || shore(x, z) < 0.05 || this.bed.at(x, z) || slope(x, z) > 0.2 || !flat(x, z) || this.taken(x, z, 0.08));
    const fill = (random, most, apart) => { for (let t = 0; t < 9000 && spots.length < most; t++) {
      const x = (random() * 2 - 1) * (PLAY - 0.2), z = (random() * 2 - 1) * (PLAY - 0.2);
      if (!open(x, z) || spots.some((s) => Math.hypot(s.at[0] - x, s.at[2] - z) < apart)) continue;
      spots.push({ at: [x, at(x, z), z], label: at(x, z) > 0.25 ? 'on high ground' : shore(x, z) < 0.25 ? 'by the brine' : 'out on the salt', area: `${x > 0 ? 'east' : 'west'} ${z > 0 ? 'south' : 'north'}` });
    } };
    fill(random, 16, 0.9); fill(rng(99), 40, 0.6);   // (more between them, on dice of their own: a Treasure must find a few near you in any corner, stages.js WILD_REACH)
    return {
      id, duration, clock, music, track, treasures, toughness, power, bugPower: STAGE3.power, bossPower: 1, bugs, xpMult, eliteHp,   // as long as the apartment's act 3, and paced as it is
      signs: ['Stars bright', 'Stars turning', 'Stars fading', 'Few stars left', 'Last stars', 'First light'],   // how far the night has gone, in place of the hour (run.js)
      name: 'The Salt Flats', subtitle: 'A test world', rooms: ['Shore'], parts: [],
      tick: (run, dt) => { if (run.t < this.ran) this.sleep(); this.ran = run.t; this.uniforms.uPales.value = PALES * run.night; this.rise.tick(run); for (const p of this.parts) p.tick?.(run, dt); },   // (a new night: it is all asleep again)
      test: true,                          // not the apartment's: only a real run through the new world is saved and scored here, a visit is a dev run (run.js wildRun)
      regrow: (beaten) => { this.sleep(); this.ran = 0; for (const e of this.stage.elites) if (beaten.has(e.kind)) this.wake(e.top, 1); },   // a run picked up part way: what its beaten Elites woke is awake
      wading: (p) => { const d = this.deep(p.x, p.z); return d > 0.012 && p.y < this.level(p.x, p.z) - 0.008; },
      downstream: (p, v) => { const c = this.bed.at(p.x, p.z), q = c && this.bed.next(c); if (!c || c === q) return 0; const l = Math.hypot(q.x - c.x, q.z - c.z) || 1, s = Math.hypot(v.x, v.z); return s > 0.05 ? Math.max(0, ((q.x - c.x) * v.x + (q.z - c.z) * v.z) / (l * s)) : 0; },   // 1 going down with the river (run.js)
      bed: 'shore', hears: (p) => this.hears(p),   // its own sound (ambience.js)
      night: 3,                            // act 3's bugs come out here, at act 3's Health (`toughness`; run.js nightOf)
      ground: at, hills: at,
      start: [start.x, at(start.x, start.z) + 0.002, start.z], face: Math.atan2(-start.x, -start.z),   // at the bog's edge, the whole shore before it
      boss: this.rise.block(),
      nests: { ...STAGE3.nests, spots: (wide, tall) => hung ||= trees.nestSpots(wide, tall) },   // act 3's Wasp nests, on the dead trees
      sower: this.sower,                   // the light the Elderbell sends ahead of a scheduled Treasure (run.js scheduleTreasures)
      open, vents: [], climbs: [], walls: [], spots: this.relics.apart(spots), elites: this.elites(),
      exits: Array.from({ length: 26 }, () => { for (;;) { const x = (random() * 2 - 1) * (PLAY - 0.3), z = (random() * 2 - 1) * (PLAY - 0.3); if (shore(x, z) > 0.04 && slope(x, z) < 0.4 && Math.hypot(x, z) > 1 && !this.taken(x, z, 0.05)) return [x, z, shore(x, z) < 0.3 ? 'floor damp' : 'floor shade']; } }),
    };
  }

  // where each of ELITES waits: in the middle of its own high ground, awake once the jelly is up there with it (as in mire.js)
  elites() {
    const { at, tops } = this.land, low = 0.15, box = (s, near) => (s > 0 ? [near, 3.5] : [-3.5, -near]);
    return ELITES.map(({ kind, brain, make, near = 2.15 }) => {
      const t = tops.find((q) => q.make === make), y = at(t.x, t.z), [x0, x1] = box(t.sx, near), [z0, z1] = box(t.sz, near);
      return { kind, brain, jungle: this, top: tops.indexOf(t), at: [t.x, y, t.z], face: Math.atan2(-t.x, -t.z), area: `${t.sx > 0 ? 'east' : 'west'} ${t.sz > 0 ? 'south' : 'north'} high ground`, wake: { min: [x0, y - low, z0], max: [x1, y + 0.9, z1] } };
    });
  }

  // What of the shore reaches the jelly, for its sound (ambience.js): 0..1, but the sides (-1 left..1 right) and `breath`.
  //   bog, bogSide          what is left of the bog: 1 where it ends, gone 1.5 m out       calm    0 with a bug close by
  //   gust                  the wind here
  //   tree, tower (+ Side)  the high ground dead trees stand on, and the one of salt towers: each gives the wind a note
  //   her, herSide          how near the sleeper under the hill is                         breath  1 breathing in .. -1 out
  //   lap, lapSide          standing water: the brine, or what lies on woken plates
  //   awake, woke           how far the ground round this spot has woken (it ends sharply about a spring: the ear must not), and the whole shore
  //   water, side           the nearest river that has come, as far as it has got
  //   rush, rushSide        a river on its way: it grows for 12 s, from its high ground in toward the middle      held   the breath held before it
  //   spring, springSide    the nearest spring that never slept        pools, reef, crystals, bones (+ Side)     how far into that place it is: 1 well in, 0 from 0.8 m outside it
  hears(p) {
    const H = this.heard ||= { bog: 0, bogSide: 0, calm: 1, gust: 0, tree: 0, treeSide: 0, tower: 0, towerSide: 0, her: 0, herSide: 0, breath: 0, lap: 0, lapSide: 0, awake: 0, woke: 0, water: 0, side: 0, rush: 0, rushSide: 0, held: 0, spring: 0, springSide: 0, pools: 0, poolsSide: 0, reef: 0, reefSide: 0, crystals: 0, crystalsSide: 0, bones: 0, bonesSide: 0, t: this.t }, { land, weave: W, awake, t } = this, { x, z } = p;
    const bx = land.home.sx * 3.3 - x, bz = land.home.sz * 3.3 - z, off = Math.hypot(bx, bz);
    H.bog = smooth(2.15, 0.75, off); H.bogSide = this.aside(bx, bz);
    H.gust = this.wind.at(x, z);
    for (const q of land.tops) if (q.make !== 'steps') { const u = q.x - x, v = q.z - z, near = 1 / (1 + 0.5 * (u * u + v * v)), side = this.aside(u, v); if (q.make === 'towers') { H.tower = near; H.towerSide = side; } else { H.tree = near; H.treeSide = side; } }
    H.her = smooth(1.9, 0.5, Math.hypot(x, z)) ** 1.5; H.herSide = this.aside(-x, -z); H.breath = Math.cos(this.rise.breath / SLEEP * TAU);
    const e = 0.06, by = smooth(0.7, 0, land.shore(x, z)), u = land.shore(x - e, z) - land.shore(x + e, z), v = land.shore(x, z - e) - land.shore(x, z + e), l = Math.hypot(u, v) || 1;
    H.awake = (this.awakeAt(x - 0.14, z) + this.awakeAt(x + 0.14, z) + this.awakeAt(x, z - 0.14) + this.awakeAt(x, z + 0.14)) / 4; H.woke = (awake.x + awake.y + awake.z) / 3;
    H.lap = Math.max(by, 0.5 * H.awake); H.lapSide = by * this.aside(u / l, v / l);
    for (const q of land.places) { H[q.kind] = smooth(q.r + 0.8, q.r * 0.3, Math.hypot(q.x - x, q.z - z)); H[PLACE_SIDE[q.kind]] = this.aside(q.x - x, q.z - z); }
    H.spring = H.springSide = 0; for (const q of land.springs) { const near = smooth(q.r + 0.8, 0.1, Math.hypot(q.x - x, q.z - z)); if (near > H.spring) { H.spring = near; H.springSide = this.aside(q.x - x, q.z - z); } }
    H.water = H.side = H.rush = H.rushSide = H.held = 0;
    for (let i = 0; i < 3; i++) {
      const a = awake.getComponent(i); if (a <= 0) continue;
      const line = land.channels[i].line, front = Math.min(line.length - 1, Math.floor(a * 1.07 / 0.62 * (line.length - 1))); let near = 1e9, at = null;   // (as shore-land.js `when` has it come down)
      for (let k = 0; k <= front; k += 4) { const d = (line[k].x - x) ** 2 + (line[k].z - z) ** 2; if (d < near) { near = d; at = line[k]; } }
      const run = 0.8 * smooth(0.1, 0.3, a) / (1 + near * 4); if (run > H.water) { H.water = run; H.side = this.aside(at.x - x, at.z - z); }
      const q = line[front], far = (q.x - x) ** 2 + (q.z - z) ** 2, rush = smooth(0.08, 0.8, a) * smooth(1, 0.82, a) * (0.35 + 0.65 / (1 + 0.5 * far)); if (rush > H.rush) { H.rush = rush; H.rushSide = this.aside(q.x - x, q.z - z); }
      H.held = Math.max(H.held, smooth(0, 0.015, a) * smooth(0.13, 0.075, a));
    }
    let fear = 0; for (let k = 0; k < 6; k++) fear = Math.max(fear, W.read(W.fear, x + Math.cos(k) * 0.3, z + Math.sin(k) * 0.3));
    if (this.foes?.some((e) => e.proxy && Math.hypot(e.pos.x - x, e.pos.z - z) < 1.6)) fear = 1;      // (an Elite or a Boss leaves no fear in the ground, and is a fight all the same)
    H.calm += ((fear > 0.25 ? 0 : 1) - H.calm) * (1 - Math.exp(Math.min(0, H.t - t) * 1.8)); H.t = t;
    return H;
  }
  // which side of the picture (x, z) m from the jelly is on: -1 left..1 right, 0 right under it
  aside(x, z) { const yaw = this.yaw || 0; return (x * Math.cos(yaw) - z * Math.sin(yaw)) / Math.max(Math.hypot(x, z), 0.5); }

  // Once a frame, after the camera has moved (the jungle's `update`, and called as it is: main.js)
  update(dt, view) {
    const { player, bugs, camera, color, low, glow } = view; view.shore = this;
    const W = this.weave, P = player.position, U = this.uniforms, R = this.ripples;
    this.t += dt;
    U.uT.value = this.t; this.wind.set(this.t); U.uJ.value.copy(P); wakeMist(U, P, dt); U.uJellyColor.value.copy(color);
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
      for (let i = 0; i < 3; i++) if (this.waking[i]) this.awake.setComponent(i, Math.min(1, this.awake.getComponent(i) + dt / COMING));
      const woke = (this.awake.x + this.awake.y + this.awake.z) / 3; U.uDawn.value += (woke * woke - U.uDawn.value) * Math.min(1, dt * 0.5);
      this.stirWater(dt, P, step / dt, bugs);
      this.sower.update(dt, glow, W); W.update(dt);
    }
    lightOpenAir(this, camera);
    this.yaw = Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10]);
    this.meadow.update(camera, dt, low ? 0.45 : 1, ROOM);
    this.look(view); for (const p of this.parts) p.update?.(dt, view);
    this.rise.update(dt, view);
  }

  // where the player is looking, for what lives here (`eye`, `sees`: PARTS)
  look(view) {
    const { camera } = view, P = view.player.position, E = this.eye ||= { x: 0, z: 0, r: 1 }, M = SEEN.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    // (the ground through the middle of the picture; the camera can look level, and then it is a little before the jelly)
    const e = camera.matrixWorld.elements, down = Math.max(0.35, e[9]), far = Math.max(0.2, e[13] - P.y) / down; E.x = e[12] - e[8] * far; E.z = e[14] - e[10] * far; const d = Math.hypot(E.x - P.x, E.z - P.z); if (d > 0.6) { E.x = P.x + (E.x - P.x) * 0.6 / d; E.z = P.z + (E.z - P.z) * 0.6 / d; }
    E.r = far * Math.tan(camera.fov * Math.PI / 360) * Math.hypot(1, camera.aspect); view.eye = E;
    view.sees = (x, y, z, more = 0) => { const w = M[3] * x + M[7] * y + M[11] * z + M[15]; return w > 0 && Math.abs(M[0] * x + M[4] * y + M[8] * z + M[12]) < w * (1 + more) && Math.abs(M[1] * x + M[5] * y + M[9] * z + M[13]) < w * (1 + more); };
    // whom an animal minds (`foes`): every bug, an Elite once it is awake, and a Boss that is up, not a Blight (`conf`), which only stands there. (Elites and Bosses stand in the bugs' list as stand-ins, `proxy`: src/enemies.js)
    const F = view.foes = this.foes ||= []; F.length = 0; for (const e of view.bugs) if (!e.dead && (!e.proxy || !(e.proxy.dead || e.proxy.decor || e.proxy.conf || (e.proxy.awake === false && e.proxy.state === 'idle')))) F.push(e);
    this.view = view;
  }
  // every animal in the picture just now: [{ kind, x, y, z, moving }]
  living() { const out = [], { view } = this; if (view) for (const p of this.parts) p.living?.((kind, x, y, z, moving) => { if (view.sees(x, y, z)) out.push({ kind, x, y, z, moving }); }); return out; }

  stirWater(dt, P, speed, bugs) {
    const R = this.ripples, low = (x, y, z) => y - this.land.at(x, z) < 0.03;
    R.move(P.x, P.z);
    if (low(P.x, P.y, P.z)) R.push(P.x, P.z, 0.036, Math.min(9, 0.9 + speed * 22) * dt * (1 + 0.8 * Math.sin(this.t * 5)));
    for (const e of bugs) if (!e.dead && !e.proxy && low(e.pos.x, e.pos.y, e.pos.z)) R.push(e.pos.x, e.pos.z, 0.02, 4 * dt * (0.5 + 0.5 * Math.sin(this.t * 17 + e.pos.x * 40)));
    R.update(dt);
  }

  reset(P) { this.ripples.clear(); this.weave.clear(); this.stepped = 0; for (const p of this.parts) p.reset?.(P); }
  sleep() { this.stage?.leaving?.stop(); this.rise.reset(); this.awake.set(0, 0, 0); this.uniforms.uDawn.value = 0; this.waking.fill(false); for (const c of this.channels) c.on = false; for (const p of this.parts) p.sleep?.(); for (let i = 0; i < EXPERIMENTS.awake; i++) this.wake(i, 1); }
}
