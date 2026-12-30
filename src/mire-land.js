// The Sourmere's land (?mire: experiments.js): a wide bog of black water and old peat, a new one from every seed.
//
// The Underbell lies on her back in the middle, and an age of her breathing has pushed the bog into rings: long low
// ridges round her (the ways across), with pools lying between them. Four causeways run through all of it, always dry: three out to
// the high grounds in the corners, and the great one up to the shelf in the fourth, where the jungle ends, its river falls
// in and the jelly starts. The river winds down to the pool she lies in.
// All over it stand hags (`hags`): what is left of peat that once lay higher, islands with a dark face round them and one side you can walk up.
// How many, how high and where is different in every bog.
//
// Water stands at height 0, and stirs a few millimetres with her breath (`tide`, the same sum as mire-water.js's shader).
// Some pools have gone sour (`sours`): basins of their own, off the causeways and away from the start.
//
// It has jungle-land.js's shape ({ at, slope, tops, roads, river, shore, water... }) so the jungle's plants, floor and shaders work on it.
import { CELL, FOOTING, HALF, N, PLAY, cut, lost, noise, rng, routeGrid, smooth } from './jungle-land.js';

export const BREATH = 7.5, SWELL = 0.0045;  // s for one of her breaths, and how far the water follows it (m)
const SPREAD = 1.1;                         // s for the water to follow a metre further out
const DRY = 0.082;                          // the lowest a causeway runs
const RING = 0.88, SHELF = 0.52, ROAD = 0.33;   // m between ridges; how high the jungle's shelf stands; the steepest a causeway climbs
const TAU = Math.PI * 2, AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const mid = (i) => (i + 0.5) * CELL - HALF, inPlay = (i, j) => Math.abs(mid(i)) < PLAY && Math.abs(mid(j)) < PLAY;

// how high the water stands d metres from her, t s into the night
export const tide = (d, t) => SWELL * Math.sin((t - d * SPREAD) / BREATH * TAU);
// and how far it has fallen there (m), k of the way through the Underbell's drink (0 full..1 dry: mire-hush.js): the far pools go first, her own last. The
// same sum is in mire-water.js's shader
export const FALL = 0.13, REACH = 4.2, LATER = 0.6;
export const fallen = (d, k) => (k > 0 ? FALL * smooth(0, 1, k * (1 + LATER) - LATER * Math.max(0, 1 - d / REACH)) : 0);

// Which way a square is folded into its two triangles: true from its own corner to the far one, false across. Whichever is the more level, so the
// edge of a hag runs along the folds; one way everywhere would cut it into teeth
export const leans = (H, k) => Math.abs(H[k] - H[k + N + 1]) < Math.abs(H[k + 1] - H[k + N]);

// Reading a map of heights: `at` the height under a point, on the very triangles the ground is drawn and stood on; `slope`; and `read`, any other map of the same squares, evened out
export function surface(H) {
  const at = (x, z) => {
    x = Math.min(N - 1.001, Math.max(0, (x + HALF) / CELL - 0.5)); z = Math.min(N - 1.001, Math.max(0, (z + HALF) / CELL - 0.5));
    const i = x | 0, j = z | 0, u = x - i, v = z - j, k = j * N + i, a = H[k], b = H[k + 1], c = H[k + N], d = H[k + N + 1];
    if (leans(H, k)) return u > v ? a + (b - a) * u + (d - b) * v : a + (c - a) * v + (d - c) * u;
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
  const slope = (x, z, d = 0.03) => Math.hypot(at(x + d, z) - at(x - d, z), at(x, z + d) - at(x, z - d)) / (2 * d);
  const read = (map) => (x, z) => {
    x = Math.min(N - 1.001, Math.max(0, (x + HALF) / CELL - 0.5)); z = Math.min(N - 1.001, Math.max(0, (z + HALF) / CELL - 0.5));
    const i = x | 0, j = z | 0, u = x - i, v = z - j, k = j * N + i;
    return (map[k] * (1 - u) + map[k + 1] * u) * (1 - v) + (map[k + N] * (1 - u) + map[k + N + 1] * u) * v;
  };
  return { at, slope, read };
}

export function makeMire(seed) {
  const random = rng(seed * 31 + 5), routeRng = rng(seed * 73 + 9), corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]], without = Math.floor(random() * 4);
  const home = { sx: corners[without][0], sz: corners[without][1] }, side = random() < 0.5 ? 1 : -1;   // (side: which side of the great causeway the river comes down)
  // Varied Elite heights following each corner's rolled height rank: low dry peat island (0.19-0.24 m),
  // mid raised bank (0.30-0.38 m), high peat mound (0.48-0.58 m), with >= 2 tiers and <= 1 high ground.
  const raw = corners.filter((_, i) => i !== without).map(([sx, sz]) => ({ sx, sz, r: random(), wide: 1.66 + 0.34 * random() }));
  const order = [0, 1, 2].sort((a, b) => raw[a].r - raw[b].r), tiers = [0, 0, 0];
  tiers[order[0]] = 0;
  tiers[order[1]] = routeRng() < 0.68 ? 1 : 0;
  tiers[order[2]] = routeRng() < 0.72 ? 2 : 1;
  const band = (tier) => (tier === 0 ? 0.19 + 0.05 * routeRng() : tier === 1 ? 0.30 + 0.08 * routeRng() : 0.48 + 0.10 * routeRng());
  const tops = raw.map((c, i) => ({ sx: c.sx, sz: c.sz, x: c.sx * 2.8, z: c.sz * 2.8, y: band(tiers[i]), tier: tiers[i], wide: c.wide }));
  const shelf = { ...home, x: home.sx * 2.8, z: home.sz * 2.8, y: SHELF, wide: 1.62 };
  let made;
  for (let go = 0; go < 12; go++) { made = shape(random, tops, shelf, side, routeRng); if (made) break; }
  const { H, roads, river, sours, hags, deepRoot } = made;

  const { at, slope, read } = surface(H);
  // how far to the water's edge at its usual height (below 0: in it), and what the stream on the shelf stands at
  const near = shoreline(H, river);
  const shore = read(near), stream = river.filter((p) => p.y > 0.02);
  const water = (x, z) => { const y = at(x, z); if (y < 0) return -y; for (const p of stream) if ((p.x - x) ** 2 + (p.z - z) ** 2 < p.half * p.half) return Math.max(0, p.y - y); return 0; };   // how deep it stands here, at its usual height
  // how sour the water is here, 0..1
  const n = noise(rng(seed + 77)), sourMap = new Float32Array(N * N);
  for (let k = 0; k < N * N; k++) { const x = mid(k % N), z = mid((k / N) | 0); for (const p of sours) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r * 2) sourMap[k] = Math.max(sourMap[k], 1 - smooth(1.05, 1.42, d / p.edge(Math.atan2(z - p.z, x - p.x)) + 0.12 * n(x / 0.2, z / 0.2))); } }
  let low = Infinity, high = -Infinity;
  for (const h of H) { low = Math.min(low, h); high = Math.max(high, h); }
  return { seed, H, at, slope, low, high, tops, shelf, home, side, roads, deepRoot, river, sours, hags, shore, water, sourMap, sour: read(sourMap) };
}

function shape(random, tops, shelf, side, routeRng) {
  const n1 = noise(random), n2 = noise(random), n3 = noise(random), n4 = noise(random), routePref = noise(routeRng), H = new Float32Array(N * N), corners = [...tops, shelf];
  const cell = (x, z) => Math.floor((z + HALF) / CELL) * N + Math.floor((x + HALF) / CELL);
  const each = (f) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; H[k] = f(H[k], mid(i), mid(j), k); } };
  const from = (line, x, z) => { let d = 81; for (let i = 0; i < line.length; i += 2) d = Math.min(d, (line[i][0] - x) ** 2 + (line[i][1] - z) ** 2); return Math.sqrt(d); };

  // the great causeway down from the jungle shelf is laid first (the river and jungle's edge arrange themselves beside it)
  for (let i = 0; i < 9; i++) random();
  const ownRoad = (() => {
    const turn = 0.16 * (random() < 0.5 ? -1 : 1), curl = (random() - 0.5) * 0.2, fromL = 0.34 / Math.SQRT2, to = 2.35;
    return Array.from({ length: 90 }, (_, k) => { const u = k / 89, l = fromL + (to - fromL) * u, off = turn * Math.sin(Math.PI * u) + curl * Math.sin(2 * Math.PI * u); return [shelf.sx * l - shelf.sz * off * 0.7, shelf.sz * l + shelf.sx * off * 0.7]; });
  })();

  // rings of ridge and pool, dammed here and there, with the moss heaped up on what is dry, higher in some parts than in others
  each((_, x, z) => {
    const d = Math.hypot(x, z), w = d + 0.4 * n1(x / 1.3, z / 1.3) + 0.12 * n1(x / 0.5 + 9, z / 0.5 + 4), ring = 0.5 + 0.5 * Math.cos((w - 1.2) / RING * TAU);
    const dam = smooth(0.13, 0.34, n2(x / 0.85, z / 0.85)) * smooth(0.95, 1.2, d), land = Math.max(smooth(0.46, 0.88, ring), dam * 0.85);
    const ridge = 0.056 + 0.075 * n3(x / 0.7 + 5, z / 0.7) + 0.11 * smooth(0.02, 0.4, n2(x / 1.3 + 50, z / 1.3 + 17)) + 0.05 * Math.max(0, n4(x / 0.26, z / 0.26)), pool = -0.03 - 0.028 * smooth(-0.2, 0.3, n3(x / 0.9 + 31, z / 0.9 + 8));
    return pool + (Math.max(0.022, ridge) - pool) * land + 0.004 * n4(x / 0.17 + 40, z / 0.17);
  });
  // where she lies: a low bank of mud with a pool round it
  each((h, x, z) => { const d = Math.hypot(x, z) + 0.05 * n1(x / 0.4 + 60, z / 0.4); const own = 0.052 - 0.105 * smooth(0.48, 0.74, d) + 0.01 * n4(x / 0.2, z / 0.2); return own + (h - own) * smooth(0.82, 1.02, d); });

  // the corner grounds: old peat that hasn't rotted down, its edge a dark face in some places and a slope in others; and the jungle's shelf, sheer all along
  for (const t of corners) each((h, x, z) => {
    const u = PLAY + 0.2 - x * t.sx, v = PLAY + 0.2 - z * t.sz, across = Math.cbrt(Math.max(0, u) ** 3 + Math.max(0, v) ** 3), jungle = t === shelf;
    const d = across - t.wide + 0.6 * n3(x / 1.05 + 3, z / 1.05 + 9) * (jungle ? 0.5 : 1) + 0.14 * n3(x / 0.36, z / 0.36 + 5);
    if (d > 0.9) return h;
    const wide = jungle ? 0.17 : 0.1 + 0.6 * smooth(-0.05, 0.2, n2(x / 1.4 + 81, z / 1.4 + 23)), top = t.y + 0.035 * n4(x / 0.42 + 9, z / 0.42) + 0.006 * n3(x / 0.2, z / 0.2);
    return top + (h - top) * smooth(-0.02, wide, d);
  });

  // the river: over the rim, across the shelf, down its face into a pool of its own, and away between the ridges to her
  const across = (l, o) => [shelf.sx * l - shelf.sz * o * side, shelf.sz * l + shelf.sx * o * side];   // (l along the corner's diagonal on each axis, o off it)
  const way = [across(3.7, 0.85), across(3.32, 0.7), across(3.02, 0.55), across(2.72, 0.47), across(2.5, 0.5), across(2.2, 0.62), across(1.86, 0.84), across(1.6, 0.98), across(1.3, 0.82), across(1.02, 0.98), across(0.72, 0.62), across(0.5, 0.36)], line = [];
  for (let i = 0; i < way.length - 1; i++) { const p = [way[i - 1] || way[i], way[i], way[i + 1], way[i + 2] || way[i + 1]]; for (let q = 0; q < 24; q++) { const u = q / 24, c = (a, b, e, f) => 0.5 * (2 * b + (e - a) * u + (2 * a - 5 * b + 4 * e - f) * u * u + (3 * b - a - 3 * e + f) * u ** 3); line.push([c(...p.map((s) => s[0])), c(...p.map((s) => s[1]))]); } }
  const river = [], step = 0.035;
  let left = 0, s = 0, over = null;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], d = Math.hypot(bx - ax, bz - az);
    for (; left < d; left += step, s += step) river.push({ x: ax + (bx - ax) * left / d, z: az + (bz - az) * left / d, y: 0, half: 0.13 + 0.05 * n1(s / 0.6, 4.5), deep: 0.03, s, fall: 0 });
    left -= d;
  }
  // it leaves the shelf where the ground does
  const onto = (p) => H[cell(Math.max(-PLAY, Math.min(PLAY - 0.001, p.x)), Math.max(-PLAY, Math.min(PLAY - 0.001, p.z)))];
  over = river.findIndex((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) < PLAY - 0.2 && onto(p) < SHELF * 0.55);
  if (over < 12) return null;
  river.forEach((p, i) => { const rim = Math.max(Math.abs(p.x), Math.abs(p.z)) > PLAY + 0.03; p.y = i < over ? shelf.y - 0.004 - 0.0006 * i + (rim ? 0.3 : 0) : 0; });
  for (let i = 1; i < river.length - 1; i++) river[i].fall = Math.max(0, (river[i - 1].y - river[i + 1].y) / (2 * step));
  river.forEach((p, i) => { const past = p.s - river[over].s; if (i >= over) { const plunge = smooth(-0.02, 0.1, past) * smooth(0.62, 0.3, past); p.deep = 0.032 + 0.05 * plunge; p.half += 0.13 * plunge + 0.05 * smooth(0.4, 1, past); } });
  // (clear of the great causeway, or it would cut through it)
  if (river.some((p, i) => i > 8 && i < river.length - 14 && from(ownRoad, p.x, p.z) < 0.3)) return null;
  const wet = new Uint8Array(N * N), riverNear = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = mid(i), z = mid(j), k = j * N + i, dry = inPlay(i, j);
    let best = null, d2 = 0.5;
    for (const p of river) { if (dry && Math.max(Math.abs(p.x), Math.abs(p.z)) > PLAY + 0.03) continue; const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < d2) { d2 = q; best = p; } }
    if (!best) continue;
    const r = Math.sqrt(d2), d = r - best.half;
    if (d < 0.38) riverNear[k] = 1;
    if (d < 0) { H[k] = Math.min(best.y > 0.1 ? 9 : H[k], best.y + 0.004 - best.deep * smooth(1, 0.35, r / best.half)); wet[k] = 1; }
    else if (d < 0.3 && best.y > 0.1 && H[k] < best.y + 0.02) H[k] += (best.y + 0.02 - H[k]) * smooth(0.3, 0.08, d) * (dry ? smooth(best.y - 0.34, best.y - 0.06, H[k]) : 1);
    else if (d < 0.22 && best.y < 0.1 && H[k] < 0.3) H[k] = Math.min(H[k], 0.012 + 0.45 * d);      // (its banks run gently down to it)
  }

  // the hags. Each has a way up (`up`), its other sides are sheer; some big ones have a second on their back
  const hags = [], wild = 0.8 + 0.5 * random();
  const heap = (x, z, r, foot, tall, up) => hags.push({ x, z, r, y: foot + tall, up, ramp: tall * 2.5, a: [random() * TAU, random() * TAU, random() * TAU] });
  for (const [n, r0, r1, t0, t1] of [[1 + 2 * random(), 0.5, 0.72, 0.26, 0.38], [3 + 3 * random(), 0.3, 0.46, 0.15, 0.27], [4 + 5 * random(), 0.16, 0.26, 0.08, 0.16]]) for (let t = 0, k = 0; t < 400 && k < n; t++) {
    const x = (random() * 2 - 1) * (PLAY - r0), z = (random() * 2 - 1) * (PLAY - r0), r = r0 + (r1 - r0) * random(), tall = (t0 + (t1 - t0) * random()) * wild, up = random() * TAU;
    if (Math.hypot(x, z) < 1.12 + r || from(ownRoad, x, z) < r + 0.34 || tops.some((o) => Math.hypot(o.x - x, o.z - z) < 1.15 + r) || H[cell(x, z)] > 0.18 || river.some((p, i) => i % 3 === 0 && Math.hypot(p.x - x, p.z - z) < r + 0.36) || hags.some((g) => Math.hypot(g.x - x, g.z - z) < (g.r + r) * 0.9 + 0.12)) continue;
    k++; heap(x, z, r, 0.06, tall, up);
    if (r > 0.5 && random() < 0.65) heap(x - Math.cos(up) * r * 0.36, z - Math.sin(up) * r * 0.36, r * 0.42, 0.06 + tall, (0.1 + 0.08 * random()) * wild, up + (random() - 0.5) * 1.6);
  }
  for (const g of hags) each((h, x, z) => {
    const d = Math.hypot(x - g.x, z - g.z); if (d > g.r * 1.35 + g.ramp) return h;
    const a = Math.atan2(z - g.z, x - g.x), e = d - g.r * (1 + 0.15 * Math.cos(2 * a + g.a[0]) + 0.09 * Math.cos(3 * a + g.a[1]) + 0.05 * Math.cos(5 * a + g.a[2])) + 0.09 * n4(x / 0.24 + 70, z / 0.24);
    const top = g.y + 0.03 * n3(x / 0.3 + 12, z / 0.3) - 0.02 * Math.min(1, d / g.r) ** 2;
    return Math.max(h, top + (h - top) * smooth(-0.04, 0.08 + g.ramp * smooth(0.5, 0.9, Math.cos(a - g.up)), e));
  });

  // (they stand where water would: so what is left between them lies lower, and it stays a bog)
  each((h) => (h < -0.02 || h > 0.08 ? h : -0.02 + 10 * (h + 0.02) ** 2));

  // terrain-aware Elite causeways: follow natural dry ridges and weave around hags, river and other corners
  const eliteRoads = [];
  for (let ri = 0; ri < tops.length; ri++) {
    const t = tops[ri], start = [t.sx * 0.34 / Math.SQRT2, t.sz * 0.34 / Math.SQRT2], prev = [ownRoad, ...eliteRoads];
    const road = routeGrid(H, start, { x: t.x, z: t.z, r: 0.72, fallback: [t.sx * 2.35, t.sz * 2.35] }, (x, z, h) => {
      let c = 1 + 0.55 * (routePref(x / 1.4 + ri * 11, z / 1.4 + ri * 7) + 1);
      const d0 = Math.hypot(x, z), dt = Math.hypot(x - t.x, z - t.z);
      if (h < 0.01) c += h < -0.01 ? 3.2 : 1.4;                                                     // prefer dry peat ridges over open water
      if (h > 0.2 && dt > 1.15) c += 6;                                                             // weave round tall hags
      if (riverNear[cell(x, z)]) c += 14;                                                           // stay clear of the river
      if (d0 < 0.52 && Math.hypot(x - start[0], z - start[1]) > 0.22) c += 10;                      // keep off her bank past the start
      if (Math.hypot(x - shelf.x, z - shelf.z) < 1.65) c += 14;                                     // keep off the jungle shelf
      for (let oi = 0; oi < tops.length; oi++) if (oi !== ri && Math.hypot(x - tops[oi].x, z - tops[oi].z) < 1.25) c += 12;
      if (d0 > 0.75) for (const r of prev) if (from(r, x, z) < 0.55) c += 7;                        // keep causeways distinct
      return c;
    }, ROAD);
    eliteRoads.push(road);
  }
  const roads = [...eliteRoads, ownRoad];
  const toRoad = (x, z) => { let d = 81; for (const r of roads) for (let i = 0; i < r.length; i += 2) d = Math.min(d, (r[i][0] - x) ** 2 + (r[i][1] - z) ** 2); return Math.sqrt(d); };

  // pools gone sour: basins between the ridges, each with a lip of its own round it
  const sours = [], room = (x, z, r) => toRoad(x, z) > r + 0.24 && Math.hypot(x - shelf.x, z - shelf.z) > 1.8 + r && tops.every((t) => Math.hypot(x - t.x, z - t.z) > 1.15 + r) && river.every((p, i) => i % 4 || Math.hypot(p.x - x, p.z - z) > r + 0.34) && Math.max(Math.abs(x), Math.abs(z)) < PLAY - r - 0.12 && Math.hypot(x, z) > 1.12 + r;
  for (let t = 0; t < 900 && sours.length < 11; t++) {
    const x = (random() * 2 - 1) * (PLAY - 0.3), z = (random() * 2 - 1) * (PLAY - 0.3), r = 0.18 + 0.22 * random(), h = H[cell(x, z)];
    if (h > (t < 500 ? -0.012 : 0.03) || !room(x, z, r) || sours.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + 0.3)) continue;
    const a1 = random() * TAU, a2 = random() * TAU, long = 0.12 + 0.16 * random(), edge = (a) => r * (1 + long * Math.cos(2 * (a - a1)) + 0.1 * Math.sin(3 * a + a2) + 0.05 * Math.sin(5 * a - a1));
    sours.push({ x, z, r, y: 0, edge, gas: random(), deep: 0.045 + 0.02 * random() });
  }
  for (const p of sours) each((h, x, z) => {
    const d = Math.hypot(x - p.x, z - p.z); if (d > p.r * 1.5 + 0.3) return h;
    const e = d - p.edge(Math.atan2(z - p.z, x - p.x)) * 1.12;
    const basin = e < 0 ? -p.deep * smooth(0, 0.7, -e / p.r) - 0.002 : 0.4 * e;
    return e < 0 ? Math.min(basin, h < -0.02 ? h : basin) : h < 0.034 ? basin + (Math.max(h, 0.034) - basin) * smooth(0, 0.09, e) + (h - Math.max(h, 0.034)) * smooth(0.12, 0.3, e) : h > basin ? basin + (h - basin) * smooth(0, 0.2, e) : h;
  });

  // the causeways again, through all that: never under DRY, climbing to their grounds with minimal shoulders
  const firm = new Uint8Array(N * N);
  roads.forEach((road, r) => {
    const top = corners[r].y, n = road.length, y = road.map((p) => Math.max(DRY + 0.012 * n4(p[0] / 0.5, p[1] / 0.5 + 7), Math.min(top, H[cell(...p)])));
    y.fill(top, n - (corners[r] === shelf ? 14 : 7)); for (let i = 0; i < 6; i++) y[i] = 0.07 + 0.002 * i;
    const rise = (i) => ROAD * Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]);
    for (let i = n - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - rise(i + 1));
    for (let i = 1; i < n; i++) y[i] = Math.min(Math.max(y[i], 0), Math.max(y[i - 1] + rise(i), i > n - 7 ? top : 0));
    for (let k = 0; k < 5; k++) for (let i = 1; i < n - 5; i++) y[i] = (y[i - 1] + 2 * y[i] + y[i + 1]) / 4;
    const W = corners[r] === shelf ? [0.15, 0.4] : [0.1, 0.28];
    each((h, x, z, k) => {
      let near = W[1] ** 2, to = 0, sum = 0;
      for (let i = 0; i < n; i++) { const d2 = (road[i][0] - x) ** 2 + (road[i][1] - z) ** 2; near = Math.min(near, d2); if (d2 < 0.18) { const w = Math.exp(-d2 * 160); to += y[i] * w; sum += w; } }
      if (near >= W[1] ** 2 || !sum) return h;
      const d = Math.sqrt(near), Y = to / sum;
      if (d < W[0]) firm[k] = 1;
      return h + (Y - h) * (1 - smooth(W[0], W[1], d + (wet[k] ? 0.1 : 0)));
    });
  });

  // where the way ends: a bank of peat. It follows the ground inside it, but only roughly: past the end of a high ground it falls away over a
  // metre or so, and its top is all humps and gaps, so nowhere on the skyline is there a straight line or a corner
  const inside = (v) => Math.max(-PLAY + CELL / 2, Math.min(PLAY - CELL / 2, v)), was = H.slice(), M = Math.round(2 * PLAY / CELL), round = [];
  for (const [sx, sz, along] of [[1, 0, 1], [0, 1, -1], [-1, 0, -1], [0, -1, 1]]) for (let i = 0; i < M; i++) { const l = (-PLAY + (i + 0.5) * CELL) * along, e = PLAY - CELL / 2; round.push(Math.max(0, was[cell(sx ? sx * e : l, sz ? sz * e : l)])); }
  const n = round.length, worn = (m, o) => { const w = Array.from({ length: 2 * m + 1 }, (_, k) => Math.exp(-(((k - m) / m) ** 2) * 3)), all = w.reduce((a, b) => a + b); return o.map((_, i) => w.reduce((sum, v, k) => sum + v * o[(i + k - m + n) % n], 0) / all); };
  const near = worn(3, round.map((_, i) => Math.max(...[-2, -1, 0, 1, 2].map((k) => round[(i + k + n) % n])))), wide = worn(18, near), foot = round.map((_, i) => Math.max(near[i] - 0.1, wide[i]));
  const square = (x, z) => { const i = (l) => Math.min(M - 1, Math.floor((l + PLAY) / CELL)), a = inside(x), b = inside(z); return Math.abs(x) > Math.abs(z) ? (x > 0 ? i(b) : 2 * M + i(-b)) : z > 0 ? M + i(-a) : 3 * M + i(a); };
  each((h, x, z) => {
    const out = Math.max(Math.abs(x), Math.abs(z)) - PLAY; if (out <= 0) return h;
    if (river.some((p) => p.y > 0.4 && (p.x - x) ** 2 + (p.z - z) ** 2 < p.half ** 2)) return h;
    return foot[square(x, z)] + (0.24 + 0.16 * n3(x / 0.5 + 60, z / 0.5) + 0.2 * n1(x / 1.1 + 33, z / 1.1 + 71)) * smooth(0, 0.12, out) + (0.1 + 0.26 * n2(x / 0.45 + 13, z / 0.45 + 47)) * smooth(0.14, 0.7, out);
  });

  if (!openUp(H, firm)) return null;
  return { H, roads: roads.slice(0, 3), deepRoot: roads[3], river, sours, hags };
}

// soften wherever is shut off from the rest on foot (jungle-land.js has the same rule), away from the causeways
export function openUp(H, firm, solid = null, most = 60) {   // solid: squares that needn't be reached; most: how many times it may try
  for (let go = 0; go < most; go++) {
    const joins = [], near = new Set(), bad = cut(H, solid, joins);
    if (!bad.length) bad.push(...lost(H, solid));
    if (!bad.length) return true;
    const r = 2 + (go >> 3);
    for (const k of joins.length ? joins.flat() : bad) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (a * a + b * b <= r * r + 1) near.add(k + b * N + a);
    for (let q = 0; q < 6; q++) {
      const was = H.slice();
      for (const t of near) { const i = t % N, j = (t / N) | 0; if (firm[t] || !inPlay(i, j)) continue; let s = 0, n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (inPlay(i + a, j + b)) { s += was[t + b * N + a]; n++; } H[t] = s / n; }
    }
  }
  return false;
}

// over each square, how far it is to the water's edge: below 0 in the water, up to 0.8 m out on dry land
function shoreline(H, river) {
  const far = (is) => {      // (two sweeps, each square asking its neighbours)
    const d = Float32Array.from({ length: N * N }, (_, k) => (is(k) ? 0 : 9)), D = CELL * Math.SQRT2;
    for (const [from, to, by, s] of [[0, N, 1, -1], [N - 1, -1, -1, 1]]) for (let j = from; j !== to; j += by) for (let i = from; i !== to; i += by) {
      const k = j * N + i, ask = (a, b, c) => { if (i + a >= 0 && j + b >= 0 && i + a < N && j + b < N) d[k] = Math.min(d[k], d[k + b * N + a] + c); };
      ask(s, 0, CELL); ask(0, s, CELL); ask(s, s, D); ask(-s, s, D);
    }
    return d;
  };
  const wet = Uint8Array.from(H, (h, k) => (h < 0 && inPlay(k % N, (k / N) | 0) ? 1 : 0));
  for (const p of river) if (p.y > 0.1) { const q = Math.ceil(p.half / CELL), ci = Math.floor((p.x + HALF) / CELL), cj = Math.floor((p.z + HALF) / CELL); for (let b = -q; b <= q; b++) for (let a = -q; a <= q; a++) if (Math.hypot(a, b) * CELL < p.half && ci + a >= 0 && cj + b >= 0 && ci + a < N && cj + b < N) wet[(cj + b) * N + ci + a] = 1; }
  const out = far((k) => wet[k]), inn = far((k) => !wet[k]);
  return Float32Array.from(H, (_, k) => (wet[k] ? CELL / 2 - inn[k] : Math.min(0.8, out[k] - CELL / 2)));
}
