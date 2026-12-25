// The Paleshore's land (?shore: experiments.js): a wide pan of cracked salt under the moon, a new one from every seed.
//
// In the middle a low hill of salt with brine lying round it: the Stillclaw, asleep. Three of the corners are high grounds, and their flanks come
// down in steps, each step a basin with a lip, as salt springs build them; the fourth is where the bog ends, and its black water still runs a
// little way out over the salt in fingers. Between them the pan: great plates, none quite level with the next, here and there a line of them
// heaved up into a slab as high as a jump, with sinkholes of old brine as still as glass.
// From each high ground a dry channel (`channels`) winds down over the steps and through its third of the map to the brine round the hill.
// Nothing runs in it. When that ground's Elite falls the river does, and what it wakes, and when, is `third` and `when`.
//
// Water: `level(x, z)` is how high it stands here, found by filling every hollow to where it would spill (`fill`), so a pool can lie at any height.
// It has jungle-land.js's shape ({ at, slope, tops, roads, river, shore, water... }), so the jungle's plants, animals and Elites work on it.
import { CELL, HALF, N, PLAY, noise, rng, smooth } from './jungle-land.js';
import { openUp, surface } from './mire-land.js';

const TAU = Math.PI * 2, PAN = 0.075;       // how high the pan lies (m)
const ROAD = 0.33;                          // the steepest a road climbs
const SUNK = 0.03;                          // how far below its banks a channel's water will run (m)
const DEEP = 0.034;                         // and how deep it will be: enough to wade in
const DRIED = 0.006;                        // how far a pool has sunk below where it would spill (m)
export const GRID = 0.25;                   // m: a plate to each square of this, and some squares go without, so the next ones over are bigger
const PLATES = Math.ceil(2 * HALF / GRID) + 6;
const mid = (i) => (i + 0.5) * CELL - HALF, inPlay = (i, j) => Math.abs(mid(i)) < PLAY && Math.abs(mid(j)) < PLAY;
const cell = (x, z) => Math.max(0, Math.min(N - 1, Math.floor((z + HALF) / CELL))) * N + Math.max(0, Math.min(N - 1, Math.floor((x + HALF) / CELL)));

// every square within r of a point
function round(x, z, r, f) {
  const q = Math.ceil(r / CELL) + 1, ci = Math.floor((x + HALF) / CELL), cj = Math.floor((z + HALF) / CELL);
  for (let j = Math.max(0, cj - q); j <= Math.min(N - 1, cj + q); j++) for (let i = Math.max(0, ci - q); i <= Math.min(N - 1, ci + q); i++) { const d = Math.hypot(mid(i) - x, mid(j) - z); if (d < r) f(j * N + i, d, mid(i), mid(j)); }
}
// The plates of salt: a point for each, and whatever lies nearest to it is that plate. [x, z, how high it stands -1..1, its tilt in x and z, a number of its own] a square
function platesOf(random) {
  const P = new Float32Array(PLATES * PLATES * 6);
  for (let j = 0, o = 0; j < PLATES; j++) for (let i = 0; i < PLATES; i++, o += 6) {
    const none = random() < 0.24;
    P[o] = none ? 1e6 : (i - 3 + 0.08 + 0.84 * random()) * GRID - HALF; P[o + 1] = (j - 3 + 0.08 + 0.84 * random()) * GRID - HALF;
    P[o + 2] = random() * 2 - 1; const a = random() * TAU, t = random() ** 1.5; P[o + 3] = Math.cos(a) * t; P[o + 4] = Math.sin(a) * t; P[o + 5] = random();
  }
  return P;
}
// the plate under a point: where it begins in the list
export function plateAt(P, x, z) {
  const ci = Math.floor((x + HALF) / GRID) + 3, cj = Math.floor((z + HALF) / GRID) + 3;
  let best = 0, d = 1e9;
  for (let j = Math.max(0, cj - 2); j <= Math.min(PLATES - 1, cj + 2); j++) for (let i = Math.max(0, ci - 2); i <= Math.min(PLATES - 1, ci + 2); i++) { const o = (j * PLATES + i) * 6, q = (P[o] - x) ** 2 + (P[o + 1] - z) ** 2; if (q < d) { d = q; best = o; } }
  return best;
}
// every plate's middle that could be nearest somewhere in a square of the grid
export function platesNear(P, ci, cj, out) {
  out.length = 0;
  for (let j = Math.max(0, cj - 2); j <= Math.min(PLATES - 1, cj + 2); j++) for (let i = Math.max(0, ci - 2); i <= Math.min(PLATES - 1, ci + 2); i++) { const o = (j * PLATES + i) * 6; if (P[o] < 1e5) out.push(o); }
  return out;
}

// thin: whether salt has grown over hidden pockets of brine (`thins`: shore-crust.js)
export function makeShore(seed, thin = true) {
  const random = rng(seed * 37 + 11), corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]], without = Math.floor(random() * 4);
  const home = { sx: corners[without][0], sz: corners[without][1] };
  // the three high grounds are made differently, each to suit what will rule it: one all steps, with pools on its top; one steep and dry, its top in clear
  // separate plates among towers of salt; and one the widest and flattest there is, under a film of water nothing breaks, with dead trees standing in it
  const make = ['steps', 'towers', 'mirror'].map((m) => [random(), m]).sort((a, b) => a[0] - b[0]).map(([, m]) => m);
  const tops = corners.filter((_, i) => i !== without).map(([sx, sz], i) => ({ sx, sz, x: sx * 2.8, z: sz * 2.8, make: make[i], y: PAN + 0.36 + 0.16 * random(), wide: { steps: 1.6, towers: 1.7, mirror: 2 }[make[i]] + 0.16 * random(), run: { steps: 1.6, towers: 0.95, mirror: 1.2 }[make[i]], steps: { steps: 3, towers: 2, mirror: 3 }[make[i]], lean: { steps: 0.3, towers: 0.12, mirror: -0.05 }[make[i]], side: random() < 0.5 ? 1 : -1 }));
  const plates = platesOf(rng(seed * 53 + 7));
  const own = thin ? rng(seed * 97 + 3) : null;    // (their own numbers, so the rest of the land is as it would be without them)
  let made, tries = 0;
  for (; tries < 12 && !made; tries++) made = shape(random, tops, home, plates, own);
  const { H, roads, deepRoot, channels, sinks, thins, fingers, terrace } = made, { at, slope, read } = surface(H);

  // the water that stands
  const bed = channels.near, W = fill(H, bed), shoreMap = shoreline(W), shore = read(shoreMap);
  const levelAt = (x, z) => W[cell(x, z)];
  // thirds: how much of a spot is each high ground's to wake (they run into one another), and when the river's coming reaches it, 0..1
  const n = noise(rng(seed + 90)), third = new Float32Array(N * N * 3), when = new Float32Array(N * N), base = Math.atan2(home.sz, home.sx), turn = (a) => { a %= TAU; return a < 0 ? a + TAU : a; };
  const order = tops.map((t, i) => [turn(Math.atan2(t.sz, t.sx) - base), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  for (let k = 0; k < N * N; k++) {
    const x = mid(k % N), z = mid((k / N) | 0), a = turn(Math.atan2(z, x) - base + 0.5 * n(x / 1.2, z / 1.2)), soft = 0.16, one = Math.PI * 0.75, two = Math.PI * 1.25;
    const b1 = smooth(one - soft, one + soft, a), b2 = smooth(two - soft, two + soft, a);
    const homeward = smooth(0.35, 0, Math.min(a, TAU - a)) * 0.5;                 // (behind the start the first and the last meet)
    const w = [1 - b1, b1 * (1 - b2), b2]; if (a < Math.PI) { w[2] += homeward; w[0] -= homeward; } else { w[0] += homeward; w[2] -= homeward; }
    order.forEach((i, q) => { third[k * 3 + i] = w[q]; });
    let first = 9;
    for (const c of channels) { const l = c.line, all = l[l.length - 1].s; for (let i = 0; i < l.length; i += 4) { const d = Math.hypot(l[i].x - x, l[i].z - z); first = Math.min(first, 0.62 * l[i].s / all + Math.max(0, d - l[i].half) * 0.26 / (0.2 + w[order.indexOf(c.top)])); } }
    when[k] = Math.min(1, first + 0.05 * n(x / 0.4 + 7, z / 0.4));
  }
  const thirdAt = tops.map((_, i) => read(Float32Array.from({ length: N * N }, (_, k) => third[k * 3 + i]))), whenAt = read(when);

  let low = Infinity, high = -Infinity;
  for (const h of H) { low = Math.min(low, h); high = Math.max(high, h); }
  const river = channels.flatMap((c) => c.line);
  return {
    seed, tries, H, at, slope, low, high, tops, home, roads, deepRoot, channels, river, sinks, thins: thins.filter((p) => levelAt(p.x, p.z) < p.y), fingers, plates, terrace: read(terrace), terraceMap: terrace, W, shoreMap, shore, third, when, thirdAt, whenAt,
    level: levelAt,                                                                                        // how high the water stands here (below -1: none does)
    water: (x, z) => Math.max(0, levelAt(x, z) - at(x, z)),                                                // how deep
    plate: (x, z) => plateAt(plates, x, z),
  };
}

function shape(random, tops, home, plates, own) {
  const n1 = noise(random), n2 = noise(random), n3 = noise(random), n4 = noise(random), H = new Float32Array(N * N), terrace = new Float32Array(N * N);
  const each = (f) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; H[k] = f(H[k], mid(i), mid(j), k); } };
  const corners = [...tops, { ...home, home: true }];

  // the roads: each wanders out from the hill and comes in over its corner's inner edge. The one home is the Elderbell's deep root
  const roads = corners.map((t) => {
    const turn = (t.home ? 0.2 : 0.3 + 0.3 * random()) * (random() < 0.5 ? -1 : 1), curl = (random() - 0.5) * 0.4, from = 0.3 / Math.SQRT2, to = 2.35;
    return Array.from({ length: 90 }, (_, k) => { const u = k / 89, l = from + (to - from) * u, off = turn * Math.sin(Math.PI * u) + curl * Math.sin(2 * Math.PI * u); return [t.sx * l - t.sz * off * 0.7, t.sz * l + t.sx * off * 0.7]; });
  });
  const toLine = (line, x, z) => { let d = 81; for (let i = 0; i < line.length; i += 2) d = Math.min(d, (line[i][0] - x) ** 2 + (line[i][1] - z) ** 2); return Math.sqrt(d); }, toRoad = (x, z) => Math.min(...roads.map((r) => toLine(r, x, z)));

  // the pan, all but level; and across it a few lines where the plates have been pushed up one over another: a long slope one way, a sheer edge the other
  each((_, x, z) => {
    const v = n3(x / 1.55, z / 1.55) + 0.05 * n4(x / 0.3, z / 0.3), on = smooth(-0.04, 0.12, n2(x / 1.5 + 50, z / 1.5 + 17)) * smooth(1.25, 1.6, Math.hypot(x, z)) * smooth(0.12, 0.42, toLine(roads[3], x, z)), wide = 0.3;
    const slab = v > 0 && v < wide ? (0.1 + 0.09 * n1(x / 0.8, z / 0.8)) * (1 - v / wide) * smooth(0, 0.03, v) : 0;
    return PAN + 0.026 * n1(x / 1.7, z / 1.7) + 0.012 * n2(x / 0.55, z / 0.55) + slab * on;
  });
  // the high grounds, and the steps down from them
  for (const t of tops) each((h, x, z, k) => {
    const u = PLAY + 0.2 - x * t.sx, v = PLAY + 0.2 - z * t.sz, across = Math.cbrt(Math.max(0, u) ** 3 + Math.max(0, v) ** 3), d = across - t.wide + 0.5 * n3(x / 1.05 + 3, z / 1.05 + 9) + 0.1 * n3(x / 0.36, z / 0.36 + 5);
    if (d > t.run) return h;
    const top = t.y + (t.make === 'mirror' ? 0.004 : 0.022) * n4(x / 0.5 + 9, z / 0.5), down = Math.max(0, d / t.run), step = smooth(-0.07, 0.08, n2(x / 1.45 + 81, z / 1.45 + 23) + t.lean);
    const drift = h + (top - h) * (1 - smooth(0, 1, down));
    // a step's outer edge bulges out in lobes with a notch between them, and stands up in a lip that holds its water
    const lobes = 0.7 * Math.abs(n4(x / 0.6 + 40, z / 0.6)) + 0.2 * Math.abs(n3(x / 0.24, z / 0.24 + 60)), q = Math.max(0, (1 - down) * (t.steps + 1) + 0.35 - lobes), s = Math.floor(q), f = q - s, rise = (t.y - PAN) / t.steps, dam = 0.026 * smooth(0.075, 0.02, Math.abs(n2(x / 0.62 + 5, z / 0.62 + 31)));   // (level all the way along, and dammed here and there, so each step is a string of pools)
    const stair = s > t.steps ? top : Math.min(top, s ? Math.max(h - 0.01, PAN + rise * (s - 1 + smooth(0, 0.15, f)) + 0.016 * smooth(0.06, 0.15, f) * smooth(0.4, 0.22, f) - 0.026 * smooth(0.2, 0.42, f) * smooth(1, 0.88, f) + dam * smooth(0.1, 0.3, f)) : h);
    if (down > 0) terrace[k] = Math.max(terrace[k], step * smooth(1, 0.85, down)); else terrace[k] = Math.max(terrace[k], 0.35);
    return drift + (stair - drift) * step;
  });
  // where the bog ends: a low shelf of peat, its edge gone down into the salt
  each((h, x, z) => { const u = PLAY + 0.2 - x * home.sx, v = PLAY + 0.2 - z * home.sz, across = Math.cbrt(Math.max(0, u) ** 3 + Math.max(0, v) ** 3), d = across - 1.15 + 0.5 * n3(x / 0.8 + 3, z / 0.8 + 9); return h + (PAN + 0.075 + 0.05 * n4(x / 0.35, z / 0.35) - h) * smooth(0.75, -0.1, d); });

  // the plates themselves: each a little higher or lower than its neighbours, and tilted its own way
  each((h, x, z, k) => { const o = plateAt(plates, x, z), much = (1 - 0.8 * terrace[k]) * tops.reduce((q, t) => (t.make === 'mirror' ? q * smooth(0.75, 1.2, Math.hypot(t.x - x, t.z - z)) : q), 1); return h + much * (0.007 * plates[o + 2] + 0.05 * (plates[o + 3] * (x - plates[o]) + plates[o + 4] * (z - plates[o + 1]))); });

  // the bog's water, run out over the salt in black fingers
  const fingers = [], ha = Math.atan2(home.sz, home.sx);
  for (let f = 0; f < 5; f++) {
    const line = [], a0 = ha + Math.PI + (f - 2) * 0.33 + 0.14 * (random() - 0.5), long = 0.8 + 0.95 * random(), from = 2.95 + 0.25 * random(); let x = home.sx * from - home.sz * (f - 2) * 0.3, z = home.sz * from + home.sx * (f - 2) * 0.3, a = a0;
    for (let s = 0; s < long; s += 0.04) { line.push([x, z, 0.1 * (1 - 0.75 * s / long) * (0.75 + 0.6 * random())]); a += 0.5 * n4(x / 0.5 + 9 * f, z / 0.5) * 0.35 + (a0 - a) * 0.05; x += Math.cos(a) * 0.04; z += Math.sin(a) * 0.04; }
    fingers.push(line);
  }
  const black = new Float32Array(N * N); for (const l of fingers) for (const [a, b, r] of l) round(a, b, r * 1.7, (k, d) => { black[k] = Math.max(black[k], smooth(r * 1.7, r * 0.5, d)); });
  for (let k = 0; k < N * N; k++) H[k] -= 0.034 * black[k];

  // the hill in the middle, and the brine round it
  each((h, x, z) => {
    const d = Math.hypot(x, z) + 0.05 * n1(x / 0.35 + 60, z / 0.35), hill = PAN + 0.03 + 0.15 * (1 - smooth(0.12, 0.66, d)) + 0.008 * n4(x / 0.16, z / 0.16), own = d < 0.66 ? hill : PAN + 0.03 - 0.125 * smooth(0.64, 0.8, d);
    return own + (h - own) * smooth(0.98, 1.1, d + 0.06 * n1(x / 0.3, z / 0.3 + 9));
  });

  // the channels: from the rim over each high ground's shoulder, down its steps, and through its third to the brine
  const wet = new Uint8Array(N * N), channels = tops.map((t, i) => carve(H, t, i, n1, wet, toRoad, random));
  if (channels.some((c) => !c)) return null;
  const near = new Uint8Array(N * N);        // (no pool stands in one, nor right beside it)
  for (const c of channels) for (const p of c.line) round(p.x, p.z, p.half + 0.05, (k, d, x, z) => { if (Math.hypot(x, z) > 0.98) near[k] = 1; });
  channels.near = near;

  // the sinkholes: one as wide as a pond, near the way in, so the sky lies at the jelly's feet early on; the rest wherever there is room
  const sinks = [], room = (x, z, r) => toRoad(x, z) > r + 0.2 && Math.hypot(x, z) > 1.25 + r && channels.every((c) => c.line.every((p, i) => i % 4 || Math.hypot(p.x - x, p.z - z) > r + p.half + 0.22)) && Math.max(Math.abs(x), Math.abs(z)) < PLAY - r - 0.1 && tops.every((t) => Math.hypot(t.x - x, t.z - z) > 1.55 + r) && fingers.every((l) => l.every((p, i) => i % 3 || Math.hypot(p[0] - x, p[1] - z) > r + 0.24)) && sinks.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + r + 0.2);
  for (const [n, r0, r1, far] of [[1, 0.46, 0.62, 1.5], [3, 0.26, 0.4, 9], [6, 0.13, 0.22, 9]]) for (let t = 0, k = 0; t < 700 && k < n; t++) {
    const x = (random() * 2 - 1) * PLAY, z = (random() * 2 - 1) * PLAY, r = r0 + (r1 - r0) * random();
    if (Math.hypot(x - home.sx * 1.5, z - home.sz * 1.5) > far || !room(x, z, r) || terrace[cell(x, z)] > 0.1) continue;
    const a1 = random() * TAU, a2 = random() * TAU, long = 0.1 + 0.18 * random(); k++;
    sinks.push({ x, z, r, deep: r > 0.45 ? 0.05 : 0.055 + 0.03 * random(), edge: (a) => r * (1 + long * Math.cos(2 * (a - a1)) + 0.12 * Math.sin(3 * a + a2) + 0.06 * Math.sin(5 * a - a1)) });
  }
  // and one or two on top of the ground that is all steps, off to its sides
  for (const t of tops) if (t.make === 'steps') for (let q = 0, k = 0; q < 60 && k < 2; q++) { const a = random() * TAU, d = 0.68 + 0.14 * random(), x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d, r = 0.15 + 0.07 * random(), a1 = random() * TAU; if (Math.max(Math.abs(x), Math.abs(z)) > PLAY - r - 0.08 || toRoad(x, z) < r + 0.24 || channels.some((c) => c.line.some((p) => Math.hypot(p.x - x, p.z - z) < r + p.half + 0.16)) || H[cell(x, z)] < t.y - 0.05 || sinks.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + 0.3)) continue; k++; sinks.push({ x, z, r, deep: 0.045, edge: (b) => r * (1 + 0.16 * Math.cos(2 * (b - a1)) + 0.1 * Math.sin(3 * b + a1)) }); }
  for (const p of sinks) { const y = H[cell(p.x, p.z)]; each((h, x, z) => {
    const d = Math.hypot(x - p.x, z - p.z); if (d > p.r * 1.5 + 0.25) return h;
    const e = d - p.edge(Math.atan2(z - p.z, x - p.x)), lip = y + (h - y) * smooth(0, 0.22, e);
    return e < 0 ? y - 0.012 - p.deep * smooth(0, 0.16, -e) - 0.012 * n4(x / 0.12, z / 0.12) : lip - 0.012 * smooth(0.06, 0, e);
  }); }

  // and on the pan a few pockets of brine that a skin of clear salt has grown over: each knee deep and gently sided, its rim level so the skin lies on it all
  // the way round, and clear of a road's shoulders, the start, whatever is wet and any sheer edge
  const thins = [], many = own ? 5 + Math.floor(own() * 3) : 0;
  for (let t = 0; t < 12000 && thins.length < many; t++) {
    const x = (own() * 2 - 1) * PLAY, z = (own() * 2 - 1) * PLAY, r = 0.125 + 0.1 * (t < 2500 ? own() : 0.3 * own()), y = H[cell(x, z)], a1 = own() * TAU, a2 = own() * TAU, long = 0.08 + 0.12 * own();
    if (Math.max(Math.abs(x), Math.abs(z)) > PLAY - r * 1.4 - 0.25 || terrace[cell(x, z)] > 0.1 || Math.hypot(home.sx * 2.78 - x, home.sz * 2.78 - z) < 1 + r || thins.some((p) => Math.hypot(p.x - x, p.z - z) < (t < 6000 ? 0.8 : 0.5)) || sinks.some((p) => Math.hypot(p.x - x, p.z - z) < p.r * 1.4 + r + 0.25) || !room(x, z, r) || toRoad(x, z) < r + 0.34) continue;
    let rough = false; round(x, z, r + 0.2, (k) => { if (Math.abs(H[k] - y) > 0.045) rough = true; }); if (rough) continue;
    thins.push({ x, z, r, y, edge: (a) => r * (1 + long * Math.cos(2 * (a - a1)) + 0.09 * Math.sin(3 * a + a2) + 0.05 * Math.sin(5 * a - a1)) });
  }
  for (const p of thins) round(p.x, p.z, p.r * 1.4 + 0.2, (k, d, x, z) => { const e = d - p.edge(Math.atan2(z - p.z, x - p.x)); H[k] = e < 0 ? p.y - Math.min(0.045, p.r * 0.31) * smooth(0, Math.min(0.12, p.r * 0.8), -e) : p.y + (H[k] - p.y) * smooth(0.03, 0.2, e); });

  // the roads again, through all that: level across, and climbing no faster than ROAD
  const firm = new Uint8Array(N * N);
  roads.forEach((road, r) => {
    const t = corners[r], n = road.length, y = road.map((p) => Math.max(PAN - 0.01, H[cell(...p)])), rise = (i) => ROAD * Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]);
    if (!t.home) y.fill(t.y, n - 9);
    for (let i = n - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - rise(i + 1));
    for (let i = 1; i < n; i++) y[i] = Math.min(y[i], Math.max(y[i - 1] + rise(i), i > n - 9 && !t.home ? t.y : 0));
    for (let k = 0; k < 5; k++) for (let i = 1; i < n - 5; i++) y[i] = (y[i - 1] + 2 * y[i] + y[i + 1]) / 4;
    each((h, x, z, k) => {
      let near = 0.33 ** 2, to = 0, sum = 0;
      for (let i = 0; i < n; i++) { const d2 = (road[i][0] - x) ** 2 + (road[i][1] - z) ** 2; near = Math.min(near, d2); if (d2 < 0.18) { const w = Math.exp(-d2 * 160); to += y[i] * w; sum += w; } }
      if (near >= 0.33 ** 2 || !sum) return h;
      const d = Math.sqrt(near); if (d < 0.11) { firm[k] = 1; terrace[k] *= 0.3; }
      return h + (to / sum - h) * (1 - smooth(0.11, 0.33, d + (wet[k] ? 0.12 : 0)));
    });
  });

  // where the way ends: the salt has been driven up into a bank of broken slabs, each leaning its own way. It follows the ground inside it, but only roughly
  const inside = (v) => Math.max(-PLAY + CELL / 2, Math.min(PLAY - CELL / 2, v)), was = H.slice(), M = Math.round(2 * PLAY / CELL), edge = [];
  for (const [sx, sz, along] of [[1, 0, 1], [0, 1, -1], [-1, 0, -1], [0, -1, 1]]) for (let i = 0; i < M; i++) { const l = (-PLAY + (i + 0.5) * CELL) * along, e = PLAY - CELL / 2; edge.push(Math.max(0, was[cell(sx ? sx * e : l, sz ? sz * e : l)])); }
  const n = edge.length, worn = (m, o) => { const w = Array.from({ length: 2 * m + 1 }, (_, k) => Math.exp(-(((k - m) / m) ** 2) * 3)), all = w.reduce((a, b) => a + b); return o.map((_, i) => w.reduce((sum, v, k) => sum + v * o[(i + k - m + n) % n], 0) / all); };
  const close = worn(3, edge.map((_, i) => Math.max(...[-2, -1, 0, 1, 2].map((k) => edge[(i + k + n) % n])))), broad = worn(18, close), foot = edge.map((_, i) => Math.max(close[i] - 0.1, broad[i]));
  const square = (x, z) => { const i = (l) => Math.min(M - 1, Math.floor((l + PLAY) / CELL)), a = inside(x), b = inside(z); return Math.abs(x) > Math.abs(z) ? (x > 0 ? i(b) : 2 * M + i(-b)) : z > 0 ? M + i(-a) : 3 * M + i(a); };
  each((h, x, z) => {
    const out = Math.max(Math.abs(x), Math.abs(z)) - PLAY; if (out <= 0) return h;
    const o = plateAt(plates, x * 0.8, z * 0.8), lean = 0.9 * (plates[o + 3] * (x * 0.8 - plates[o]) + plates[o + 4] * (z * 0.8 - plates[o + 1]));   // (its slabs are bigger than the pan's plates)
    const slabs = 0.3 + 0.13 * plates[o + 2] + lean + 0.12 * n1(x / 1.1 + 33, z / 1.1 + 71), bog = smooth(1.9, 1.1, Math.hypot(x - home.sx * 3.6, z - home.sz * 3.6)), peat = 0.26 + 0.16 * n3(x / 0.5 + 60, z / 0.5);
    return foot[square(x, z)] + Math.max(0.21, slabs + (peat - slabs) * bog) * smooth(0, 0.1, out) - 0.1 * smooth(0.45, 0.8, out);
  });

  // what is shut off on foot is worn open where that takes little. (What is left is for jumping: nothing here is taller than one, the roads lead
  // up to every top, and bugs climb anything)
  openUp(H, firm, Uint8Array.from(terrace, (v, k) => (v > 0.36 && !firm[k] ? 1 : 0)), 12);
  // (what was worn to open the way may have come down into a bed)
  for (const c of channels) settle(H, c.line);
  return { H, roads: roads.slice(0, 3), deepRoot: roads[3], channels, sinks, thins, fingers, terrace };
}

// One channel: { top, line: [{ x, z, y (the top of the water that will run here), half, deep, s, fall }] }, cut into the land
function carve(H, t, top, n, wet, toRoad, random) {
  const { side } = t, across = (l, o) => [t.sx * l - t.sz * o * side, t.sz * l + t.sx * o * side], bend = 0.75 + 0.5 * random();
  const way = [across(3.75, 0.95), across(3.35, 0.86), across(2.95, 0.72), across(2.55, 0.7), across(2.2, 0.78), across(1.88, 0.62 + 0.4 * bend), across(1.58, 0.5 + 0.68 * bend), across(1.28, 0.62 + 0.3 * bend), across(1.02, 0.78), across(0.78, 0.62), across(0.62, 0.42), across(0.52, 0.3)], points = [];
  for (let i = 0; i < way.length - 1; i++) { const p = [way[i - 1] || way[i], way[i], way[i + 1], way[i + 2] || way[i + 1]]; for (let q = 0; q < 24; q++) { const u = q / 24, c = (a, b, e, f) => 0.5 * (2 * b + (e - a) * u + (2 * a - 5 * b + 4 * e - f) * u * u + (3 * b - a - 3 * e + f) * u ** 3); points.push([c(...p.map((s) => s[0])), c(...p.map((s) => s[1]))]); } }
  points.forEach((p, i) => { const k = 0.34 * smooth(20, 70, i) * smooth(points.length - 10, points.length - 70, i); p[0] += k * n(i / 38 + 20 * top, 0.5); p[1] += k * n(i / 38 + 20 * top, 30.5); });   // (it wanders)
  const line = [], step = 0.035; let left = 0, s = 0, y = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], d = Math.hypot(bx - ax, bz - az), on = (v) => Math.max(-PLAY + 0.03, Math.min(PLAY - 0.03, v));
    for (; left < d; left += step, s += step) {
      const x = ax + (bx - ax) * left / d, z = az + (bz - az) * left / d, land = (off) => H[cell(on(x - (bz - az) / d * off), on(z + (bx - ax) / d * off))], h = Math.min(land(0), land(0.2) + 0.03, land(-0.2) + 0.03);
      line.push({ x, z, y: y = Math.min(y - 0.0005, Math.max(PAN - 0.028, h) - SUNK), half: 0.12 + 0.045 * n(s / 0.55, 4.5 + 9 * top), deep: DEEP, s, fall: 0 });
    }
    left -= d;
  }
  if (line.some((p, i) => i > 10 && i < line.length - 16 && toRoad(p.x, p.z) < 0.27)) return null;
  for (let g = 0; g < 2; g++) for (let i = 1; i < line.length - 1; i++) line[i].y = (line[i - 1].y + 2 * line[i].y + line[i + 1].y) / 4;
  // it comes in over the rim, and ends in the brine
  for (const p of line) if (Math.max(Math.abs(p.x), Math.abs(p.z)) > PLAY + 0.03) p.y += 0.26; else break;
  const out = { top, line }; settle(H, line);
  const nearest = new Map();
  for (const p of line) { const over = Math.max(Math.abs(p.x), Math.abs(p.z)) > PLAY + 0.03; round(p.x, p.z, p.half + 0.27, (k, r) => { if (over && inPlay(k % N, (k / N) | 0)) return; const was = nearest.get(k); if (!was || r < was[0]) nearest.set(k, [r, p]); }); }
  for (const [k, [r, best]] of nearest) {
    const dry = inPlay(k % N, (k / N) | 0), d = r - best.half, by = best.y + 0.014;
    if (d < 0) { H[k] = Math.min(best.fall > 1 ? H[k] : 9, best.y + 0.004 - best.deep * smooth(1, 0.35, r / best.half)); wet[k] = 1; }
    else if (d < 0.26) H[k] = H[k] < by ? H[k] + (by - H[k]) * smooth(0.2, 0.05, d) : by + (H[k] - by) * smooth(0, dry ? 0.16 : 0.1, d);
  }
  return out;
}
// how steeply it falls, step by step
function settle(H, line) { for (let i = 1; i < line.length - 1; i++) line[i].fall = Math.max(0, (line[i - 1].y - line[i + 1].y) / (2 * (line[i].s - line[i - 1].s))); }

// How high water stands over each square, -9 where none does: from the bottom of every hollow the lowest ground round it goes under next, until what
// would go under next lies lower than what has. `not`: squares it doesn't gather in
function fill(H, not) {
  const W = new Float32Array(N * N).fill(-9), seen = new Int32Array(N * N).fill(-1), SIDE = [1, -1, N, -N, N + 1, N - 1, 1 - N, -1 - N];
  let go = 0;
  for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) {
    const k0 = j * N + i; if (!inPlay(i, j) || not[k0] || W[k0] > -1 || SIDE.some((d) => H[k0 + d] < H[k0])) continue;
    const open = [k0], under = []; let level = H[k0], ok = false; go++; seen[k0] = go;
    while (open.length && under.length < 1100) {
      let m = 0; for (let q = 1; q < open.length; q++) if (H[open[q]] < H[open[m]]) m = q;
      const k = open[m]; open[m] = open[open.length - 1]; open.pop();
      if (H[k] < level - 0.004 || !inPlay(k % N, (k / N) | 0) || not[k] || W[k] > -1) { ok = true; break; }       // it runs out here
      level = Math.max(level, H[k]); under.push(k);
      for (const d of SIDE) if (seen[k + d] !== go) { seen[k + d] = go; open.push(k + d); }
    }
    const top = level - DRIED; if (!ok || top - H[k0] < 0.012 || under.filter((k) => H[k] < top).length < 7) continue;
    for (const k of under) if (H[k] < top) W[k] = top;
  }
  return W;
}

// over each square, how far to the water's edge: below 0 in it, up to 0.8 m out on dry land
function shoreline(W) {
  const far = (is) => {
    const d = Float32Array.from({ length: N * N }, (_, k) => (is(k) ? 0 : 9)), D = CELL * Math.SQRT2;
    for (const [from, to, by, s] of [[0, N, 1, -1], [N - 1, -1, -1, 1]]) for (let j = from; j !== to; j += by) for (let i = from; i !== to; i += by) {
      const k = j * N + i, ask = (a, b, c) => { if (i + a >= 0 && j + b >= 0 && i + a < N && j + b < N) d[k] = Math.min(d[k], d[k + b * N + a] + c); };
      ask(s, 0, CELL); ask(0, s, CELL); ask(s, s, D); ask(-s, s, D);
    }
    return d;
  };
  const out = far((k) => W[k] > -1), inn = far((k) => W[k] < -1);
  return Float32Array.from(W, (w, k) => (w > -1 ? CELL / 2 - inn[k] : Math.min(0.8, out[k] - CELL / 2)));
}
