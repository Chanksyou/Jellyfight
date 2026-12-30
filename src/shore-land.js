// The Paleshore's land (?shore: experiments.js): a wide pan of cracked salt under the moon, a new one from every seed.
//
// In the middle a hill of salt with brine lying round it: the Stillclaw, asleep. Three of the corners are high grounds, and their flanks come
// down in steps, each step a basin with a lip, as salt springs build them; the fourth is the ledge where the bog ends, and its black water still runs a
// little way out over the salt in fingers. Between them the pan: great plates that rise and fall, here and there a line of them heaved up into a
// slab as high as a jump, with sinkholes of old brine as still as glass.
// Along its four sides lie four places like nothing else here (`places`): a mound of stacked pools and a reef in its lagoon on the two sides nearest the
// way in, and over beyond the hill a crater of crystals and a field of dunes with something's bones in it.
// And five springs (`springs`), which never went to sleep: round each the shore is awake from the first (`spring`), one of them in sight of the way in.
// From each high ground a dry channel (`channels`) winds down over the steps and through its third of the map to the brine round the hill.
// Nothing runs in it. When that ground's Elite falls the river does, and what it wakes, and when, is `third` and `when`.
//
// Water: `level(x, z)` is how high it stands here, found by filling every hollow to where it would spill (`fill`), so a pool can lie at any height.
// It has jungle-land.js's shape ({ at, slope, tops, roads, river, shore, water... }), so the jungle's plants, animals and Elites work on it.
import { CELL, HALF, N, PLAY, noise, rng, routeGrid, smooth } from './jungle-land.js';
import { openUp, surface } from './mire-land.js';

const TAU = Math.PI * 2, PAN = 0.075;       // how high the pan lies (m)
const ROAD = 0.33;                          // the steepest a road climbs
const LIP = 0.05, RISES = 0.42;              // m past the end of the way: where a channel's water goes over the edge of the rim, and where it rises
const SUNK = 0.03;                          // how far below its banks a channel's water will run (m)
const DEEP = 0.034;                         // and how deep it will be: enough to wade in
const DRIED = 0.006, DEEPEST = 0.062;       // how far a pool has sunk below where it would spill (m), and the deepest any stands: the great ones have dried back to their lowest parts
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

// thin: whether salt has grown over hidden pockets of brine (`thins`: shore-thin.js)
export function makeShore(seed, thin = true) {
  const random = rng(seed * 37 + 11), routeRng = rng(seed * 73 + 9), corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]], without = Math.floor(random() * 4);
  const home = { sx: corners[without][0], sz: corners[without][1] };
  // the three high grounds are made differently, each to suit what will rule it: one all steps, with pools on its top; one steep and dry, its top in clear
  // separate plates among towers of salt; and one the widest and flattest there is, under a film of water nothing breaks, with dead trees standing in it
  const make = ['steps', 'towers', 'mirror'].map((m) => [random(), m]).sort((a, b) => a[0] - b[0]).map(([, m]) => m);
  // Varied Elite heights following each corner's rolled height rank: low open salt terrace (PAN+0.30..0.36),
  // mid mineral shelf (PAN+0.42..0.49), high escarpment (PAN+0.56..0.64), keeping >= 2 tiers, <= 1 high ground,
  // and full downhill channel flow above the pan hills.
  const raw = corners.filter((_, i) => i !== without).map(([sx, sz], i) => ({ sx, sz, make: make[i], r: random(), wide: { steps: 1.6, towers: 1.7, mirror: 2 }[make[i]] + 0.16 * random(), side: random() < 0.5 ? 1 : -1 }));
  const order = [0, 1, 2].sort((a, b) => raw[a].r - raw[b].r), tiers = [0, 0, 0];
  tiers[order[0]] = 0;
  tiers[order[1]] = routeRng() < 0.68 ? 1 : 0;
  tiers[order[2]] = routeRng() < 0.72 ? 2 : 1;
  const band = (tier) => PAN + (tier === 0 ? 0.30 + 0.06 * routeRng() : tier === 1 ? 0.42 + 0.07 * routeRng() : 0.56 + 0.08 * routeRng());
  const tops = raw.map((c, i) => { const y = band(tiers[i]); return { sx: c.sx, sz: c.sz, x: c.sx * 2.8, z: c.sz * 2.8, make: c.make, y, tier: tiers[i], wide: c.wide, run: { steps: 1.6, towers: 0.95, mirror: 1.2 }[c.make], steps: Math.max(1, Math.round({ steps: 3, towers: 2, mirror: 3 }[c.make] * (y - PAN) / 0.56)), lean: { steps: 0.3, towers: 0.12, mirror: -0.05 }[c.make], side: c.side }; });      // (a low ground comes down in fewer steps, each as tall as a high one's: so its river still falls)
  const plates = platesOf(rng(seed * 53 + 7)), places = placesOf(rng(seed * 71 + 3), home, tops);
  const dips = thin ? rng(seed * 97 + 3) : null;    // (their own numbers, so the rest of the land is as it would be without them)
  let made, tries = 0;
  for (; tries < 12 && !made; tries++) made = shape(random, tops, home, plates, places, dips, routeRng);
  const { H, roads, deepRoot, channels, sinks, thins, fingers, terrace, soft, springs, firm, heap } = made, { at, slope, read } = surface(H);

  // the water that stands
  const bed = channels.near, W = brimful(fill(H, bed, firm, springs), H, bed, places.find((p) => p.kind === 'pools')), shoreMap = shoreline(W), shore = read(shoreMap);
  const levelAt = (x, z) => W[cell(x, z)];
  // thirds: how much of a spot is each high ground's to wake, by whose channel is nearest (they run into one another along a wandering line, and never across a
  // channel: it would leave a gap in the river), and when the river's coming reaches it, 0..1
  const n = noise(rng(seed + 90)), third = new Float32Array(N * N * 3), when = new Float32Array(N * N), lines = channels.map(({ top, line }) => ({ top, line: line.filter((_, i) => i % 4 === 0), all: line[line.length - 1].s })), far = [0, 0, 0], own = [0, 0, 0];
  for (let k = 0; k < N * N; k++) {
    const x = mid(k % N), z = mid((k / N) | 0); let first = 9, sum = 0;
    for (const { top, line } of lines) { let near = 9801; for (const p of line) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < near) near = d; } far[top] = Math.sqrt(near); }
    for (let i = 0; i < 3; i++) { const o = Math.min(far[(i + 1) % 3], far[(i + 2) % 3]); sum += own[i] = smooth(-0.2, 0.2, o - far[i] + Math.min(0.5, far[i], o) * n(x / 0.9 + i * 9, z / 0.9)); }
    for (let i = 0; i < 3; i++) third[k * 3 + i] = own[i] /= sum || 1;
    for (const { top, line, all } of lines) for (const p of line) first = Math.min(first, 0.62 * p.s / all + Math.max(0, Math.sqrt((p.x - x) ** 2 + (p.z - z) ** 2) - p.half) * 0.26 / (0.2 + own[top]));
    when[k] = Math.min(1, first + 0.05 * n(x / 0.4 + 7, z / 0.4));
  }
  const thirdAt = tops.map((_, i) => read(Float32Array.from({ length: N * N }, (_, k) => third[k * 3 + i]))), whenAt = read(when);

  // what the springs keep awake, 0..1 (never waking a dry riverbed before its river runs down it)
  const spring = Float32Array.from({ length: N * N }, (_, k) => { if (bed[k]) return 0; const x = mid(k % N), z = mid((k / N) | 0); let on = 0; for (const p of springs) on = Math.max(on, smooth(p.r + 0.06, p.r - 0.16, Math.hypot(p.x - x, p.z - z) + 0.24 * n(x / 0.42 + 3, z / 0.42) + 0.08 * n(x / 0.14, z / 0.14 + 7))); return on; });

  let low = Infinity, high = -Infinity;
  for (const h of H) { low = Math.min(low, h); high = Math.max(high, h); }
  const river = channels.flatMap((c) => c.line);
  return {
    seed, tries, H, at, slope, low, high, tops, home, roads, deepRoot, channels, river, sinks, thins: thins.filter((p) => levelAt(p.x, p.z) < p.y), fingers, plates, terrace: read(terrace), terraceMap: terrace, W, shoreMap, shore, third, when, thirdAt, whenAt, places, springs, heap, spring, springAt: read(spring), softMap: soft, soft: read(soft),
    level: levelAt,                                                                                        // how high the water stands here (below -1: none does)
    water: (x, z) => Math.max(0, levelAt(x, z) - at(x, z)),                                                // how deep
    plate: (x, z) => plateAt(plates, x, z),
  };
}

// The four places: { kind, x, z, r (how far out it reaches), a (which way it faces: in toward the middle), knolls (the reef's: what coral stands on) and saddles (what joins them), basins (the stacked pools': basinsOf) }
// Each high ground's river comes down past one of them (`side`), and that one lies a little way off from it. None goes by the reef
function placesOf(random, home, tops) {
  const near = [[home.sx, 0], [0, home.sz]], swap = (l) => (random() < 0.5 ? l : l.reverse()), kinds = [...swap(['pools', 'reef']), ...swap(['crystals', 'bones'])];
  const i0 = kinds.indexOf('pools'), corner = (a, b) => tops.find((t) => t.sx === a * home.sx && t.sz === b * home.sz), past = [];
  past[i0] = i0 ? corner(-1, 1) : corner(1, -1); past[i0 ? 3 : 2] = i0 ? corner(1, -1) : corner(-1, 1); past[i0 ? 2 : 3] = corner(-1, -1);
  return [...near, ...near.map(([a, b]) => [-a, -b])].map(([sx, sz], i) => {
    const kind = kinds[i], t = past[i], off = t ? -Math.sign(sx * t.sz - sz * t.sx) : 0, out = 2.42 + 0.12 * random(), by = 0.42 * off + 0.16 * (random() - 0.5); if (t) t.side = Math.abs(sx * (t.sz + t.sx * 0.5) - sz * (t.sx - t.sz * 0.5)) < 1 ? 1 : -1; const r = { pools: 1.0, reef: 0.9, crystals: 0.84, bones: 1.05 }[kind], p = { kind, x: sx * out - sz * by, z: sz * out + sx * by, r, a: Math.atan2(-sz, -sx) };
    if (kind === 'pools') { p.tall = 0.36; p.basins = basinsOf(rng(Math.round(1e4 * out)), p); }
    if (kind === 'reef') { p.knolls = []; for (let t = 0; t < 400 && p.knolls.length < 9; t++) { const a = random() * TAU, d = Math.sqrt(random()) * (r - 0.14), q = { x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: 0.085 + 0.1 * random() ** 1.5, tall: 0 }; q.tall = 0.05 + q.r * (0.5 + 0.5 * random()); if (Math.max(Math.abs(q.x), Math.abs(q.z)) < PLAY - q.r - 0.05 && p.knolls.every((o) => Math.hypot(o.x - q.x, o.z - q.z) > o.r + q.r + 0.12)) p.knolls.push(q); } p.saddles = saddlesOf(p.knolls); }
    if (kind === 'bones') p.line = lying(p, off);
    return p;
  });
}
// How the bones lie, from the middle of the skull to the tail: 41 points [x, z]. The skull looks in toward the middle; the rest curves off, away from the channel on that side (`off`)
function lying(p, off) {
  const K = [[0.96, -0.2], [0.66, -0.08], [0.36, 0.06], [0.08, 0.32], [-0.2, 0.62], [-0.4, 0.85], [-0.52, 1.04], [-0.6, 1.2]], c = Math.cos(p.a), s = Math.sin(p.a);
  return Array.from({ length: 41 }, (_, i) => {
    const t = i / 40 * (K.length - 3), n = Math.min(K.length - 4, Math.floor(t)), f = t - n, [u, w] = [0, 1].map((k) => { const [a, b, d, e] = [K[n][k], K[n + 1][k], K[n + 2][k], K[n + 3][k]]; return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a))); }), v = -off * w;
    return [p.x + c * u - s * v, p.z + s * u + c * v];
  });
}

// what joins the reef's knolls into ridges: a low back between each and its nearest, if that is near, and no ring of them, so there is always a way through between two ridges
function saddlesOf(knolls) {
  const group = knolls.map((_, i) => i), out = [];
  const pairs = knolls.flatMap((a, i) => knolls.slice(i + 1).map((b, k) => ({ i, j: i + 1 + k, gap: Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r }))).filter((p) => p.gap < 0.24).sort((a, b) => a.gap - b.gap);
  for (const { i, j } of pairs) { const from = group[i], to = group[j]; if (from === to || group.filter((g) => g === from || g === to).length > 4) continue; group.forEach((g, k) => { if (g === from) group[k] = to; }); const a = knolls[i], b = knolls[j], r = 0.8 * Math.min(a.r, b.r) + 0.02; for (const u of [0.36, 0.64]) out.push({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, r, tall: 0.5 * (a.tall + (b.tall - a.tall) * u) }); }
  return out;
}

// The stacked pools' basins, from the spring's own on top down: { x, z, r, y (how high its lip stands), deep, edge(a) (how far out its lip runs this way), own: [[square, how far out past its lip], ...] (what no higher one covers) }. Each hangs on the
// flank of higher ones and reaches out past them, at a height of its own: there are no tiers to count
function basinsOf(random, p) {
  const out = [], put = (d, a, r, y) => {
    const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, a1 = random() * TAU, a2 = random() * TAU, long = 0.06 + 0.12 * random(); if (d + r > p.r || Math.max(Math.abs(x), Math.abs(z)) > PLAY - r * 1.25 - 0.06) return;
    for (let t = 0; t < 9; t++) for (const b of out) if (Math.abs(b.y - y) < 0.024 && Math.hypot(b.x - x, b.z - z) < b.r + r + 0.06) y = b.y - 0.024;      // (none runs on level into the next)
    out.push({ x, z, r, y, deep: 0.036 + 0.016 * random(), edge: (b) => r * (1 + long * Math.cos(2 * (b - a1)) + 0.07 * Math.sin(3 * b + a2) + 0.05 * Math.sin(5 * b - a1)) });
  };
  put(0, 0, 0.19, PAN + p.tall);
  for (const [many, d, r] of [[4, 0.26, 0.185], [6, 0.45, 0.17], [8, 0.63, 0.165], [8, 0.79, 0.14]]) { const from = random() * TAU; for (let i = 0; i < many; i++) { const at = d + 0.13 * (random() - 0.5), a = from + (i + 0.7 * (random() - 0.5)) / many * TAU; put(at, a, r * (0.72 + 0.6 * random()), PAN + p.tall * (1 - (at + 0.05) / p.r) + 0.03 * (random() - 0.35)); } }
  // (one that higher ones all but cover is none: its rim would only run across theirs)
  const taken = new Set();
  return out.sort((a, b) => b.y - a.y).filter((b) => {
    b.own = []; round(b.x, b.z, b.r * 1.35 + 0.05, (k, d, x, z) => { const e = outOf(b, x, z); if (e < 0.004 && !taken.has(k)) b.own.push([k, e]); });
    if (b.own.length < 12) return false; for (const [k] of b.own) taken.add(k); return true;
  });
}
// Which way a small thing at `p` goes to get that way (radians): round what is in it, on the same side of that until it is past. `may(x, z)`: whether it can be there.
// `o` keeps what it is doing: `side`, and `round`: s it is still going round, which whoever asks counts down
const open = (p, a, may) => { const s = Math.sin(a), c = Math.cos(a); return may(p.x + s * 0.015, p.z + c * 0.015) && may(p.x + s * 0.04, p.z + c * 0.04) && may(p.x + s * 0.07, p.z + c * 0.07); };
export function past(o, p, way, may) {
  if (open(p, way, may)) return way;
  if (o.round < 0) for (let a = 0.35; a < 3; a += 0.35) { if (open(p, way + a, may)) { o.side = 1; break; } if (open(p, way - a, may)) { o.side = -1; break; } }
  o.round = 0.8; let a = 0.35; while (a < 3 && !open(p, way + o.side * a, may)) a += 0.35; return way + o.side * a;
}
// how far out past a basin's lip a point lies (m; below 0 inside)
export const outOf = (b, x, z) => { const d = Math.hypot(x - b.x, z - b.z); return d > b.r * 1.35 + 0.1 ? 9 : d - b.edge(Math.atan2(z - b.z, x - b.x)); };

function shape(random, tops, home, plates, places, own, routeRng) {
  const n1 = noise(random), n2 = noise(random), n3 = noise(random), n4 = noise(random), routePref = noise(routeRng), H = new Float32Array(N * N), terrace = new Float32Array(N * N), soft = new Float32Array(N * N), stand = new Uint8Array(N * N);   // (soft: no plates lie here, 0..1; stand: what stands up for jumping on, and needn't be walked to)
  const place = Object.fromEntries(places.map((p) => [p.kind, p])), tread = (f, dam = 0) => 0.016 * smooth(0.06, 0.15, f) * smooth(0.4, 0.22, f) - 0.026 * smooth(0.2, 0.42, f) * smooth(1, 0.88, f) + dam * smooth(0.1, 0.3, f);   // (a step, from its lip in: a rim, and a basin behind it)
  const each = (f) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; H[k] = f(H[k], mid(i), mid(j), k); } };
  const corners = [...tops, { ...home, home: true }];
  const toLine = (line, x, z) => { let d = 81; for (let i = 0; i < line.length; i += 2) d = Math.min(d, (line[i][0] - x) ** 2 + (line[i][1] - z) ** 2); return Math.sqrt(d); };

  // the Elderbell's deep root home is laid first (salt slabs and channels arrange themselves beside it)
  for (let i = 0; i < 9; i++) random();       // (what the Elite trails drew before they were routed: so the rest of each shore stays as it was)
  const ownRoad = (() => {
    const turn = 0.2 * (random() < 0.5 ? -1 : 1), curl = (random() - 0.5) * 0.4, from = 0.3 / Math.SQRT2, to = 2.35;
    return Array.from({ length: 90 }, (_, k) => { const u = k / 89, l = from + (to - from) * u, off = turn * Math.sin(Math.PI * u) + curl * Math.sin(2 * Math.PI * u); return [home.sx * l - home.sz * off * 0.7, home.sz * l + home.sx * off * 0.7]; });
  })();

  // the pan, which rises and falls; and across it a few lines where the plates have been pushed up one over another: a long slope one way, a sheer edge the other
  each((_, x, z) => {
    const v = n3(x / 1.35, z / 1.35) + 0.05 * n4(x / 0.3, z / 0.3), out = Math.hypot(x, z), on = smooth(-0.14, 0.04, n2(x / 1.5 + 50, z / 1.5 + 17)) * smooth(1.2, 1.5, out) * smooth(0.12, 0.42, toLine(ownRoad, x, z)), wide = 0.3;
    const slab = v > 0 && v < wide ? Math.min(0.185, 0.16 + 0.16 * n1(x / 0.7, z / 0.7)) * (1 - v / wide) * smooth(0, 0.03, v) : 0;
    return PAN + (0.17 * n1(x / 1.25, z / 1.25) + 0.055 * n2(x / 0.5, z / 0.5)) * smooth(1, 1.5, out) + slab * on;
  });
  // the high grounds, and the steps down from them
  for (const t of tops) each((h, x, z, k) => {
    const u = PLAY + 0.2 - x * t.sx, v = PLAY + 0.2 - z * t.sz, across = Math.cbrt(Math.max(0, u) ** 3 + Math.max(0, v) ** 3), d = across - t.wide + 0.5 * n3(x / 1.05 + 3, z / 1.05 + 9) + 0.1 * n3(x / 0.36, z / 0.36 + 5);
    if (d > t.run) return h;
    const top = t.y + (t.make === 'mirror' ? 0.004 : 0.022) * n4(x / 0.5 + 9, z / 0.5), down = Math.max(0, d / t.run), step = smooth(-0.07, 0.08, n2(x / 1.45 + 81, z / 1.45 + 23) + t.lean);
    const drift = h + (top - h) * (1 - smooth(0, 1, down));
    // a step's outer edge bulges out in lobes with a notch between them, and stands up in a lip that holds its water
    const lobes = 0.7 * Math.abs(n4(x / 0.6 + 40, z / 0.6)) + 0.2 * Math.abs(n3(x / 0.24, z / 0.24 + 60)), q = Math.max(0, (1 - down) * (t.steps + 1) + 0.35 - lobes), s = Math.floor(q), f = q - s, rise = (t.y - PAN) / t.steps, dam = 0.026 * smooth(0.075, 0.02, Math.abs(n2(x / 0.62 + 5, z / 0.62 + 31)));   // (level all the way along, and dammed here and there, so each step is a string of pools)
    const stair = s > t.steps ? top : Math.min(top, s ? Math.max(h - 0.01, PAN + rise * (s - 1 + smooth(0, 0.15, f)) + tread(f, dam)) : h);
    if (down > 0) terrace[k] = Math.max(terrace[k], step * smooth(1, 0.85, down)); else terrace[k] = Math.max(terrace[k], 0.35);
    return drift + (stair - drift) * step;
  });
  // --- the four places
  // stacked pools: a mound of flowstone a spring has built round itself, hung all over with basins (`basinsOf`), a higher one always over the lower. (Their lips, and
  // the curtains of stone below them, are shore-pools.js's: this is what is stood on)
  { const p = place.pools; each((h, x, z, k) => {
    const d = Math.hypot(x - p.x, z - p.z), w = d + 0.2 * n3(x / 0.5 + 21, z / 0.5) + 0.05 * Math.abs(n4(x / 0.16 + 40, z / 0.16)); if (d > p.r + 0.35) return h;
    const flat = h + (Math.min(h, PAN) - h) * smooth(p.r + 0.12, p.r - 0.15, d); let y = Math.max(flat, PAN + p.tall * (1 - Math.max(0, w - 0.15) / (p.r - 0.19)) - 0.06), on = smooth(p.r + 0.2, p.r - 0.12, w);
    for (const b of p.basins) { const e = outOf(b, x, z); if (e < 0.004) { y = b.y - 0.012 - (b.deep - 0.012 + 0.006 * n4(x / 0.1, z / 0.1)) * smooth(-0.03, -0.1, e); on = stand[k] = 1; break; } }
    terrace[k] = Math.max(terrace[k], on); return y;
  });
    // (from the lowest up, none stands further over the best foothold beside it than half a jump: `within` would wear its rim to pieces)
    for (const b of [...p.basins].reverse()) {
      const own = new Set(b.own.map(([k]) => k)), SIDE = [1, -1, N, -N], up = (k) => SIDE.some((d) => !own.has(k + d) && H[k + d] < b.y && Math.abs(H[k] - H[k + d]) < 0.078); let foot = -9;   // (up: whether there is a way on to it)
      for (const k of own) for (const d of SIDE) if (!own.has(k + d) && H[k + d] < b.y && H[k + d] > foot && up(k + d)) foot = H[k + d];
      const over = b.y - 0.012 - foot - 0.078; if (over > 0 && foot > 0) { b.y -= over; for (const k of own) H[k] -= over; }
    }
  }
  // the reef: a lagoon, a broken wall round it, and what stood up in it when it was sea
  { const p = place.reef; each((h, x, z, k) => {
    const d = Math.hypot(x - p.x, z - p.z) + 0.2 * n3(x / 0.5 + 70, z / 0.5) + 0.05 * n4(x / 0.15, z / 0.15 + 70), inn = smooth(p.r, p.r - 0.2, d); if (d > p.r + 0.3) return h;
    const wall = 0.12 * smooth(0.14, 0.03, Math.abs(d - p.r - 0.02)) * smooth(-0.16, 0.06, n2(x / 0.4 + 12, z / 0.4)); soft[k] = Math.max(soft[k], smooth(p.r + 0.1, p.r - 0.12, d));
    const bank = Math.max(h, PAN + 0.03) + wall; let y = d > p.r + 0.1 ? h + (bank - h) * smooth(p.r + 0.3, p.r + 0.1, d) : bank + (PAN - 0.035 + 0.02 * n4(x / 0.2, z / 0.2) - bank) * inn;
    // (round on top and steep at the foot; and where two meet they run into one another. What hangs over their feet is coral: shore-reef.js)
    const own = 0.03 * n4(x / 0.13 + 20, z / 0.13), bed = PAN - 0.04; let up = 0;
    for (const q of [...p.knolls, ...p.saddles]) { const e = (Math.hypot(x - q.x, z - q.z) + own) / (q.r * 1.22); if (e < 1) { const v = (q.tall + 0.055) * Math.sqrt(1 - e * e), m = Math.max(0, 0.035 - Math.abs(v - up)); up = Math.max(up, v) + m * m / 0.14; if (e < 0.95) stand[k] = 1; } }
    return Math.max(y, bed + up);
  }); }
  // the crater: its rim worn through on the side toward the middle, and deep inside, where the crystals have grown
  { const p = place.crystals; each((h, x, z, k) => {
    const d = Math.hypot(x - p.x, z - p.z) + 0.16 * n3(x / 0.45 + 30, z / 0.45) + 0.05 * n4(x / 0.14, z / 0.14 + 30), to = Math.atan2(z - p.z, x - p.x) - p.a, gap = smooth(0.75, 0.25, Math.abs(Math.atan2(Math.sin(to), Math.cos(to)))); if (d > p.r + 0.25) return h;
    const rim = (0.24 + 0.1 * n2(x / 0.4, z / 0.4 + 44)) * (1 - 0.92 * gap) * smooth(p.r + 0.25, p.r - 0.22, d) * smooth(0.4, 0.58, d); soft[k] = Math.max(soft[k], smooth(0.62, 0.5, d)); if (rim > 0.1) stand[k] = 1;
    return h + (PAN - 0.05 - h) * smooth(0.6, 0.38, d) * (1 - 0.6 * gap * smooth(0.3, 0.5, d)) + rim;
  }); }
  // dunes: salt as fine as flour, blown into ridges with a long back and a steep lee, one behind another. Round the bones' head and chest the wind has scoured
  // it away, and heaped it up over their loins
  { const p = place.bones, c = Math.cos(p.a + 0.5), s = Math.sin(p.a + 0.5); each((h, x, z, k) => {
    const d = Math.hypot(x - p.x, z - p.z) + 0.25 * n3(x / 0.6 + 15, z / 0.6), on = smooth(p.r + 0.15, p.r - 0.35, d); if (!on) return h;
    const u = (x - p.x) * c + (z - p.z) * s, v = (z - p.z) * c - (x - p.x) * s, w = (u + 0.22 * n2(v / 0.7 + 7, u / 1.4) + 0.16 * v * v) / 0.62 + 10.3, f = w - Math.floor(w); soft[k] = Math.max(soft[k], smooth(0.05, 0.4, on));
    let by = 9, t = 0; p.line.forEach(([a, b], i) => { const q = Math.hypot(a - x, b - z); if (q < by) { by = q; t = i / 40; } }); const heap = p.line[26], bare = smooth(0.46, 0.27, by) * smooth(0.62, 0.52, t);
    return h + (PAN + 0.02 + (0.2 + 0.09 * n1(v / 0.6 + 80, Math.floor(w) * 3.1)) * smooth(0, 0.72, f) * smooth(1, 0.74, f) * (1 - 0.85 * bare) + 0.13 * smooth(0.34, 0.04, Math.hypot(x - heap[0], z - heap[1])) - h) * on;
  }); }
  // where the bog ends: a ledge of peat over the whole shore, its edge gone down into the salt
  each((h, x, z) => { const u = PLAY + 0.2 - x * home.sx, v = PLAY + 0.2 - z * home.sz, across = Math.cbrt(Math.max(0, u) ** 3 + Math.max(0, v) ** 3), d = across - 1.15 + 0.5 * n3(x / 0.8 + 3, z / 0.8 + 9); return h + (PAN + 0.19 + 0.05 * n4(x / 0.35, z / 0.35) - h) * smooth(0.75, -0.1, d); });

  // the plates themselves: each a little higher or lower than its neighbours, and tilted its own way
  each((h, x, z, k) => { const o = plateAt(plates, x, z), much = (1 - 0.8 * terrace[k]) * (1 - soft[k]) * tops.reduce((q, t) => (t.make === 'mirror' ? q * smooth(0.75, 1.2, Math.hypot(t.x - x, t.z - z)) : q), 1); return h + much * (0.007 * plates[o + 2] + 0.05 * (plates[o + 3] * (x - plates[o]) + plates[o + 4] * (z - plates[o + 1]))); });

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
    const d = Math.hypot(x, z) + 0.05 * n1(x / 0.35 + 60, z / 0.35), hill = PAN + 0.03 + 0.21 * (1 - smooth(0.1, 0.66, d)) + 0.008 * n4(x / 0.16, z / 0.16), own = d < 0.66 ? hill : PAN + 0.03 - 0.125 * smooth(0.64, 0.8, d);
    return own + (h - own) * smooth(0.98, 1.1, d + 0.06 * n1(x / 0.3, z / 0.3 + 9));
  });

  // the channels: from the rim over each high ground's shoulder, down its steps, and through its third to the brine
  const wet = new Uint8Array(N * N), channels = tops.map((t, i) => carve(H, t, i, n1, wet, (x, z) => toLine(ownRoad, x, z), random));
  if (channels.some((c) => !c)) return null;
  const near = new Uint8Array(N * N), chanNear = new Uint8Array(N * N);        // (no pool stands in one, nor right beside it)
  for (const c of channels) for (const p of c.line) {
    round(p.x, p.z, p.half + 0.05, (k, d, x, z) => { if (Math.hypot(x, z) > 0.98) near[k] = 1; });
    round(p.x, p.z, p.half + 0.34, (k, d, x, z) => { if (Math.hypot(x, z) > 0.92) chanNear[k] = 1; });
  }
  channels.near = near;

  // terrain-aware Elite trails: wind through natural pan fractures, around carved channels, landmarks and salt slabs
  const eliteRoads = [];
  for (let ri = 0; ri < tops.length; ri++) {
    const t = tops[ri], start = [t.sx * 0.3 / Math.SQRT2, t.sz * 0.3 / Math.SQRT2], prev = [ownRoad, ...eliteRoads];
    const road = routeGrid(H, start, { x: t.x, z: t.z, r: t.make === 'mirror' ? 1.15 : 0.76, fallback: [t.sx * 2.35, t.sz * 2.35] }, (x, z, h) => {
      let c = 1 + 0.55 * (routePref(x / 1.4 + ri * 11, z / 1.4 + ri * 7) + 1);
      const d0 = Math.hypot(x, z), dt = Math.hypot(x - t.x, z - t.z);
      if (chanNear[cell(x, z)]) c += 16;                                                               // stay clear of carved river channels
      if (h > PAN + 0.16 && dt > 1.25) c += 4;                                                         // prefer flat pan over heaved salt slabs
      if (d0 < 0.72 && Math.hypot(x - start[0], z - start[1]) > 0.24) c += 10;                         // leave the hill cleanly past start
      if (Math.hypot(x - home.sx * 2.8, z - home.sz * 2.8) < 1.55) c += 14;                            // keep off the bog ledge
      for (const p of places) if (Math.hypot(x - p.x, z - p.z) < p.r + 0.65) c += 14;                  // route clear of the four landmarks and their sound beds
      for (let oi = 0; oi < tops.length; oi++) if (oi !== ri && Math.hypot(x - tops[oi].x, z - tops[oi].z) < 1.35) c += 12;
      if (d0 > 0.85) for (const r of prev) if (toLine(r, x, z) < 0.55) c += 7;                         // keep trails distinct
      return c;
    }, ROAD);
    eliteRoads.push(road);
  }
  const roads = [...eliteRoads, ownRoad], toRoad = (x, z) => Math.min(...roads.map((r) => toLine(r, x, z)));

  // the sinkholes: one as wide as a pond, just out from the way in, for the first spring; the rest wherever there is room
  const sinks = [], room = (x, z, r) => toRoad(x, z) > r + 0.2 && Math.hypot(x, z) > 1.25 + r && channels.every((c) => c.line.every((p, i) => i % 4 || Math.hypot(p.x - x, p.z - z) > r + p.half + 0.22)) && Math.max(Math.abs(x), Math.abs(z)) < PLAY - r - 0.1 && tops.every((t) => Math.hypot(t.x - x, t.z - z) > 1.55 + r) && fingers.every((l) => l.every((p, i) => i % 3 || Math.hypot(p[0] - x, p[1] - z) > r + 0.24)) && sinks.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + r + 0.2) && places.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + r + 0.05);
  // (the two widest take the most level spot there is, and lie in a rim of their own: on a slope they would run out)
  for (const [n, r0, r1, far] of [[1, 0.36, 0.46, 0.75], [1, 0.3, 0.4, 1.5], [3, 0.26, 0.4, 9], [6, 0.13, 0.22, 9]]) {
    let best = null;
    for (let t = 0, k = 0; t < 700 && k < n; t++) {
      const x = (random() * 2 - 1) * PLAY, z = (random() * 2 - 1) * PLAY, r = r0 + (r1 - r0) * random();
      if (Math.hypot(x - home.sx * 1.62, z - home.sz * 1.62) > far || !room(x, z, r) || terrace[cell(x, z)] > 0.1) continue;
      let low = 9, high = -9; if (n === 1) { round(x, z, r + 0.12, (q) => { low = Math.min(low, H[q]); high = Math.max(high, H[q]); }); if (best && high - low >= best.rough) continue; }
      const a1 = random() * TAU, a2 = random() * TAU, long = 0.1 + 0.18 * random(), p = { x, z, r, deep: r > 0.45 ? 0.05 : 0.055 + 0.03 * random(), edge: (a) => r * (1 + long * Math.cos(2 * (a - a1)) + 0.12 * Math.sin(3 * a + a2) + 0.06 * Math.sin(5 * a - a1)) };
      if (n === 1) best = Object.assign(p, { rough: high - low, y: low + (high - low) * 0.4, rim: 0.08 }); else { k++; sinks.push(p); }
    }
    if (best) sinks.push(best);
  }
  // the springs: in that pond, on top of the stacked pools, in the lagoon, down the crater, and in whichever sinkhole is furthest from all of those
  const springs = [sinks[0], place.pools, place.reef, place.crystals].filter(Boolean).map((p, i) => ({ x: p.x, z: p.z, r: p.kind === 'crystals' ? 0.5 : p.kind ? p.r - 0.05 : p.r + 0.42 })), lone = sinks.slice(1).map((p) => [Math.min(...springs.map((q) => Math.hypot(q.x - p.x, q.z - p.z) - q.r)), p]).sort((a, b) => b[0] - a[0])[0]; if (lone) springs.push({ x: lone[1].x, z: lone[1].z, r: lone[1].r + 0.3 });
  // and one or two on top of the ground that is all steps, off to its sides
  for (const t of tops) if (t.make === 'steps') for (let q = 0, k = 0; q < 60 && k < 2; q++) { const a = random() * TAU, d = 0.68 + 0.14 * random(), x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d, r = 0.15 + 0.07 * random(), a1 = random() * TAU; if (Math.max(Math.abs(x), Math.abs(z)) > PLAY - r - 0.08 || toRoad(x, z) < r + 0.24 || channels.some((c) => c.line.some((p) => Math.hypot(p.x - x, p.z - z) < r + p.half + 0.16)) || H[cell(x, z)] < t.y - 0.05 || sinks.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + 0.3)) continue; k++; sinks.push({ x, z, r, deep: 0.045, edge: (b) => r * (1 + 0.16 * Math.cos(2 * (b - a1)) + 0.1 * Math.sin(3 * b + a1)) }); }
  // and beside one of those, level ground left open for a heap of shells (its Elite's to be), 0.4 m across
  let heap = null; { const t = tops.find((q) => q.make === 'steps'), by = sinks.filter((p) => Math.hypot(p.x - t.x, p.z - t.z) < 0.9);
    for (let q = 0, best = -1; q < 400; q++) { const a = random() * TAU, d = 0.5 + 0.4 * random(), x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) > PLAY - 0.26 || H[cell(x, z)] < t.y - 0.05 || by.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 0.25)) continue; const room = Math.min(0.3, toRoad(x, z) - 0.2, ...channels.map((c) => Math.min(...c.line.map((p) => Math.hypot(p.x - x, p.z - z) - p.half)) - 0.22)) - 0.4 * Math.max(0, Math.min(9, ...by.map((p) => Math.hypot(p.x - x, p.z - z) - p.r)) - 0.3); if (room > best) { best = room; heap = { x, z, r: 0.22 }; } } }
  for (const p of sinks) { const y = p.y ?? H[cell(p.x, p.z)], rim = p.rim ?? 0; each((h, x, z) => {
    const d = Math.hypot(x - p.x, z - p.z); if (d > p.r * 1.5 + 0.25 + rim) return h;
    const e = d - p.edge(Math.atan2(z - p.z, x - p.x)), lip = y + (h - y) * smooth(rim, 0.22 + rim * 1.5, e);
    return e < 0 ? y - 0.012 - p.deep * smooth(0, 0.16, -e) - 0.012 * n4(x / 0.12, z / 0.12) : lip - 0.012 * smooth(0.06, 0, e);
  }); }

  { const p = place.crystals; round(p.x, p.z, 0.3, (k, d) => { H[k] -= 0.045 * smooth(0.3, 0.16, d); }); }   // (the crater's own pool)

  if (heap) { const y = H[cell(heap.x, heap.z)]; round(heap.x, heap.z, heap.r + 0.12, (k, d) => { H[k] += (y - H[k]) * smooth(heap.r + 0.12, heap.r, d); }); }

  // and on the pan a few pockets of brine that a skin of clear salt has grown over: each knee deep and gently sided, its rim level so the skin lies on it all
  // the way round, and clear of a road's shoulders, the start, whatever is wet and any sheer edge
  const thins = [], many = own ? 7 + Math.floor(own() * 3) : 0;      // (from 12000 on, what is still missing may lie a little closer to the rest)
  for (let t = 0; t < 24000 && thins.length < many; t++) {
    const near = t < 12000 ? 0 : 0.1, x = (own() * 2 - 1) * PLAY, z = (own() * 2 - 1) * PLAY, r = 0.125 + 0.1 * (t < 2500 ? own() : 0.3 * own()), a1 = own() * TAU, a2 = own() * TAU, long = 0.08 + 0.12 * own();
    if (Math.max(Math.abs(x), Math.abs(z)) > PLAY - r * 1.4 - 0.12 || terrace[cell(x, z)] > 0.1 + near * 2 || Math.hypot(home.sx * 2.78 - x, home.sz * 2.78 - z) < 1 + r || thins.some((p) => Math.hypot(p.x - x, p.z - z) < (t < 6000 ? 0.8 : 0.5)) || sinks.some((p) => Math.hypot(p.x - x, p.z - z) < p.r * 1.4 + r + 0.16 - near) || Math.hypot(x, z) < 1.15 + r || tops.some((q) => Math.hypot(q.x - x, q.z - z) < Math.max(0.92, (q.make === 'mirror' ? 1.05 : 0.6) + r * 1.4)) || channels.some((c) => c.line.some((p, i) => !(i % 4) && Math.hypot(p.x - x, p.z - z) < r * 1.3 + p.half + 0.2 - near)) || toRoad(x, z) < r + 0.28 - near * 0.5
      || springs.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r * 1.4) || soft[cell(x, z)] > 0.05 || heap && Math.hypot(heap.x - x, heap.z - z) < heap.r + r * 1.4 + 0.2) continue;
    // (the flattest spots first; the ground round each is then drawn level with its rim)
    let low = 9, high = -9; round(x, z, r + 0.2, (k) => { low = Math.min(low, H[k]); high = Math.max(high, H[k]); }); if (high - low > (t < 3000 ? 0.09 : t < 8000 ? 0.14 : 0.18)) continue;
    const y = (low + high) / 2;
    thins.push({ x, z, r, y, edge: (a) => r * (1 + long * Math.cos(2 * (a - a1)) + 0.09 * Math.sin(3 * a + a2) + 0.05 * Math.sin(5 * a - a1)) });
  }
  for (const p of thins) round(p.x, p.z, p.r * 1.4 + 0.3, (k, d, x, z) => { const e = d - p.edge(Math.atan2(z - p.z, x - p.x)); H[k] = e < 0 ? p.y - Math.min(0.045, p.r * 0.31) * smooth(0, Math.min(0.12, p.r * 0.8), -e) : p.y + (H[k] - p.y) * smooth(0.03, 0.3, e); });

  // the roads again, through all that: level across, climbing no faster than ROAD, never overwriting carved channel beds
  const firm = new Uint8Array(N * N);
  roads.forEach((road, r) => {
    const t = corners[r], n = road.length, y = road.map((p) => Math.max(PAN - 0.01, H[cell(...p)])), rise = (i) => ROAD * Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]);
    if (!t.home) y.fill(t.y, n - 7);
    for (let i = n - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - rise(i + 1));
    for (let i = 1; i < n; i++) y[i] = Math.min(y[i], Math.max(y[i - 1] + rise(i), i > n - 7 && !t.home ? t.y : 0));
    for (let k = 0; k < 5; k++) for (let i = 1; i < n - 5; i++) y[i] = (y[i - 1] + 2 * y[i] + y[i + 1]) / 4;
    const W = t.home ? [0.11, 0.33] : [0.1, 0.26];
    each((h, x, z, k) => {
      if (wet[k]) return h;
      let near = W[1] ** 2, to = 0, sum = 0;
      for (let i = 0; i < n; i++) { const d2 = (road[i][0] - x) ** 2 + (road[i][1] - z) ** 2; near = Math.min(near, d2); if (d2 < 0.18) { const w = Math.exp(-d2 * 160); to += y[i] * w; sum += w; } }
      if (near >= W[1] ** 2 || !sum) return h;
      const d = Math.sqrt(near); if (d < W[0]) { firm[k] = 1; terrace[k] *= 0.3; }
      return h + (to / sum - h) * (1 - smooth(W[0], W[1], d));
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

  // (and where a channel comes in, its water has worn a cleft: it rises in a hollow the slabs close behind, and runs out over their edge)
  for (const c of channels) notch(H, c.line, n1);

  // what is shut off on foot is worn open where that takes little. (What is left is for jumping: nothing here is taller than one, the roads lead
  // up to every top, and bugs climb anything)
  const keep = Uint8Array.from(firm, (v, k) => (v || stand[k] || wet[k] || near[k] ? 1 : 0));   // (nor is a basin's rim, a knoll, or a channel's bed with its banks: worn down on one side only, its falls would land crooked)
  openUp(H, keep, Uint8Array.from(terrace, (v, k) => ((v > 0.36 || stand[k]) && !firm[k] ? 1 : 0)), 16);
  within(H, 0.09);
  // (what was worn to open the way may have come down into a bed)
  for (const c of channels) settle(H, c.line);
  for (const p of thins) round(p.x, p.z, p.r * 1.4 + 0.1, (k, d, x, z) => { const e = d - p.edge(Math.atan2(z - p.z, x - p.x)); if (e > 0 && e < 0.08) firm[k] = 1; });   // (no pool rises over a thin salt's rim)
  return { H, roads: roads.slice(0, 3), deepRoot: roads[3], channels, sinks, thins, fingers, terrace, soft, springs, firm, heap };
}

// No ledge or pit is left that half a jump (`step`, m) wouldn't get up or out of, by some way from the middle: what none reaches is brought to where one does
function within(H, step) {
  for (const back of [0, 1]) for (let go = 0; go < 60; go++) {
    const seen = new Uint8Array(N * N), todo = [N / 2 * N + N / 2], edge = []; seen[todo[0]] = 1;
    while (todo.length) { const k = todo.pop(); for (const d of [1, -1, N, -N]) { const t = k + d; if (seen[t] || !inPlay(t % N, (t / N) | 0)) continue; if ((back ? H[k] - H[t] : H[t] - H[k]) < step) { seen[t] = 1; todo.push(t); } else edge.push(t, k); } }
    let some = false; for (let i = 0; i < edge.length; i += 2) if (!seen[edge[i]]) { some = true; H[edge[i]] = back ? Math.max(H[edge[i]], H[edge[i + 1]] - step * 0.9) : Math.min(H[edge[i]], H[edge[i + 1]] + step * 0.9); }
    if (!some) break;
  }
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
      line.push({ x, z, y: y = Math.min(y - 0.0005, Math.max(PAN - 0.028, h) - SUNK), half: 0.13 + 0.055 * n(s / 0.5, 4.5 + 9 * top), deep: DEEP, s, fall: 0 });
    }
    left -= d;
  }
  if (line.some((p, i) => i > 10 && i < line.length - 16 && toRoad(p.x, p.z) < 0.27)) return null;
  for (let g = 0; g < 2; g++) for (let i = 1; i < line.length - 1; i++) line[i].y = (line[i - 1].y + 2 * line[i].y + line[i + 1].y) / 4;
  // it rises among the slabs of the rim (`notch`; further out there is none of it), comes in over their edge, and ends by the hill
  for (const p of line) { const out = Math.max(Math.abs(p.x), Math.abs(p.z)) - PLAY; if (out <= LIP) break; p.y += 0.26; p.gone = out > RISES; p.half *= smooth(RISES + 0.22, 0.2, out); }
  const out = { top, line }; settle(H, line);
  const nearest = new Map();
  for (const p of line) { const over = Math.max(Math.abs(p.x), Math.abs(p.z)) > PLAY + LIP; round(p.x, p.z, p.half + 0.27, (k, r) => { if (over && inPlay(k % N, (k / N) | 0)) return; const was = nearest.get(k); if (!was || r < was[0]) nearest.set(k, [r, p]); }); }
  for (const [k, [far, best]] of nearest) {
    const x = mid(k % N), z = mid((k / N) | 0), r = far + 0.06 * (0.5 + 0.35 * n(x / 0.17, z / 0.17 + 40) + 0.3 * n(x / 0.075 + 9, z / 0.075));      // (its banks go in and out: broken plates, not a ditch)
    const dry = inPlay(k % N, (k / N) | 0), d = r - best.half, by = best.y + 0.014;
    if (d < 0) { H[k] = Math.min(best.fall > 1 ? H[k] : 9, best.y + 0.004 - best.deep * smooth(1, 0.35, r / best.half)); wet[k] = 1; }
    else if (d < 0.26) H[k] = H[k] < by ? H[k] + (by - H[k]) * smooth(0.2, 0.05, d) : by + (H[k] - by) * smooth(0, dry ? 0.16 : 0.1, d);
  }
  return out;
}
// how steeply it falls, step by step
function settle(H, line) { for (let i = 1; i < line.length - 1; i++) line[i].fall = Math.max(0, (line[i - 1].y - line[i + 1].y) / (2 * (line[i].s - line[i - 1].s))); }

// the cleft in the rim that a channel's water comes out of: a bed for it, sides that stand over it, and slabs behind
function notch(H, line, n) {
  const over = line.filter((p) => !p.gone && Math.max(Math.abs(p.x), Math.abs(p.z)) > PLAY + LIP), was = H.slice();
  for (let k = 0; k < N * N; k++) {
    const x = mid(k % N), z = mid((k / N) | 0), out = Math.max(Math.abs(x), Math.abs(z)) - PLAY; if (out <= 0) continue;
    let d = 9, p = null; for (const q of over) { const l = Math.hypot(q.x - x, q.z - z); if (l < d) { d = l; p = q; } }
    if (!p || d > p.half + 0.4) continue;
    const e = d - p.half + 0.03 * n(x / 0.13 + 7, z / 0.13), bank = p.y + 0.03 + 0.1 * smooth(0.25, 0.5, out) + 0.03 * n(x / 0.2, z / 0.2 + 5);
    if (e < 0) H[k] = Math.min(was[k], p.y - DEEP * smooth(0, -0.05, e) * smooth(RISES + 0.04, 0.2, out) + 0.004); else if (out > 0.05) H[k] = was[k] < bank ? bank + (was[k] - bank) * smooth(0.16, 0.34, e) : bank + (was[k] - bank) * smooth(0, 0.13, e);
  }
}

// How high water stands over each square, -9 where none does. It is let in from wherever it could run out (past the edge, or into a square of `not`),
// always over the lowest ground next, so every hollow is found full to where it would spill, however uneven its bed. None stands on `firm` squares
function fill(H, not, firm, springs) {
  const early = new Uint8Array(N * N); for (const p of springs) for (let k = 0; k < N * N; k++) if ((mid(k % N) - p.x) ** 2 + (mid((k / N) | 0) - p.z) ** 2 < p.r * p.r) early[k] = 1;   // (the springs have their water before any other pool)
  const W = new Float32Array(N * N).fill(-9), full = new Float32Array(N * N).fill(-9), SIDE = [1, -1, N, -N, N + 1, N - 1, 1 - N, -1 - N], heap = [], up = (k) => full[k];
  const push = (k) => { let i = heap.push(k) - 1; while (i) { const p = (i - 1) >> 1; if (up(heap[p]) <= up(k)) break; heap[i] = heap[p]; i = p; } heap[i] = k; };
  const pop = () => { const top = heap[0], k = heap.pop(), n = heap.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && up(heap[c + 1]) < up(heap[c])) c++; if (up(heap[c]) >= up(k)) break; heap[i] = heap[c]; i = c; } heap[i] = k; } return top; };
  for (let k = 0; k < N * N; k++) if (!inPlay(k % N, (k / N) | 0) || not[k]) { full[k] = H[k]; if (k % N > 1 && k % N < N - 2 && k > 2 * N && k < N * N - 2 * N) push(k); }
  while (heap.length) { const k = pop(); for (const d of SIDE) if (full[k + d] === -9) { full[k + d] = Math.max(H[k + d], full[k]); push(k + d); } }
  // (each hollow's water stands a little below where it would spill, or lower; and what is then too small or too thin to be a pool is dry)
  const seen = new Uint8Array(N * N), used = new Uint8Array(N * N);
  for (let k0 = 0; k0 < N * N; k0++) {
    if (seen[k0] || full[k0] - DRIED <= H[k0] || !inPlay(k0 % N, (k0 / N) | 0) || not[k0]) continue;
    const from = [k0], hollow = full[k0]; seen[k0] = 1;
    for (let q = 0; q < from.length; q++) for (const d of SIDE) { const k = from[q] + d; if (seen[k] || not[k] || Math.abs(full[k] - hollow) > 1e-5) continue; seen[k] = 1; from.push(k); }
    // (what lies under it now may be several pools: each stands no deeper than DEEPEST over its own lowest square, and clear of any other and of `firm`
    // squares. One that would lie against another at another height, as down a long slope, is let down till it doesn't, or there is none)
    const rest = from.filter((k) => H[k] < hollow - DRIED).sort((a, b) => early[b] - early[a] || H[a] - H[b]);
    for (const k1 of rest) {
      if (used[k1]) continue; used[k1] = 1;
      for (const much of [1, 0.75, 0.55, 0.4, 0.25]) {
        const top = Math.min(hollow - DRIED, H[k1] + DEEPEST * much), pool = [k1], mine = new Set(pool); let clear = true; if (top - H[k1] < 0.012) break;
        for (let q = 0; q < pool.length && clear; q++) for (const d of SIDE) { const k = pool[q] + d; if (W[k] > -1 || firm[k] && H[k] < top + 0.012) { clear = false; break; } if (!mine.has(k) && !not[k] && Math.abs(full[k] - hollow) < 1e-5 && H[k] < top) { mine.add(k); pool.push(k); } }
        if (!clear) continue;
        for (const k of pool) { used[k] = 1; if (pool.length >= 7) W[k] = top; } break;
      }
    }
  }
  return W;
}

// The stacked pools are fed all the time, so each basin stands full to its lip, and a dry lip lies between any two (as `fill` has it: no two pools touch at different heights). One whose lip has been worn through (by a road, a river's bed) is left as `fill` found it, and is no basin
export const BRIM = 0.004;                  // how far below its lip its water lies (m)
function brimful(W, H, not, p) {
  const beside = (k, y) => [1, -1, N, -N, N + 1, N - 1, 1 - N, -1 - N].filter((d) => W[k + d] > -1 && W[k + d] !== y).map((d) => k + d); let kept = 0;
  p.basins = p.basins.filter((b) => {
    const rim = b.own.filter(([, e]) => e > -0.035), worn = rim.filter(([k]) => not[k] || H[k] < b.y - 0.045);
    if (worn.length > 0.1 * rim.length || kept++ >= 20) return false;      // (and no more than its lips and curtains can be drawn for: shore-pools.js)
    for (const [k, e] of b.own) W[k] = e < -0.036 && H[k] < b.y - BRIM ? b.y - BRIM : -9;
    return true;
  });
  for (const b of p.basins) for (const [k] of b.own) if (W[k] > -1) for (const q of beside(k, W[k])) W[W[q] < W[k] ? q : k] = -9;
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
