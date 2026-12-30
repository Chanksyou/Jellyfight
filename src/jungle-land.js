// The jungle's land (?jungle: experiments.js): hills, banks and hollows made from a seed, a new map every time.
//
// Rolling noise hills are cut into shelves a jump tall. Each shelf's bank fades out into a slope
// somewhere along its length, so there is a way round on foot and a quicker way up by jumping.
// Then the map is walked, both ways, on a grid: a bank that shuts somewhere off is softened a little at a
// time until every square can be reached without a jump (story jungle/every-hill-can-be-walked).
// Over the hills stands high ground behind cliffs twice as tall as a jump: the way up is a ramp somewhere along
// the edge, and the animals' worn trails (`trailTo`) find it.
// Every map has the same bones: a level middle, and in three of its corners a high ground (`tops`) with a sheer edge,
// level on top for an Elite to fight on. From the middle a `road` runs up to each, never steeper than ROAD.
// And one river (`river`): it comes in over the rim as a waterfall, finds its own way down through the hills, round the
// middle and out the other side, wading deep, and falls wherever the ground does.
export const CELL = 0.05;           // a square's side (m)
export const N = 176;               // squares a side
export const HALF = N * CELL / 2;   // the land runs -HALF..HALF in x and z
export const PLAY = 3.6;            // the way ends this far from the middle, at the foot of a wall of rock
const SHELF = 0.15;                 // a bank's height: the jelly jumps 20 cm
const CLIFF = 0.42;                 // a cliff's: twice what the jelly jumps, so it has to find the way round
const BROW = 1.95, LEVEL = 1.6;     // a high ground's edge wanders about this far from its corner (m), and never nearer than this
const ROAD = 0.34;                  // the steepest a road to one gets
const WALK = Math.tan(25 * Math.PI / 180);   // the steepest slope counted as walkable (the jelly really climbs 50 degrees: config.js maxSlope)
const BROAD = 0.033;                // the most a square of open ground differs from the four beside it: ground broad and gentle enough for a crowd (a bug can climb any of it: bug-crawl.js)
export const FOOTING = 0.7;                // and the steepest it may lie in any direction: under what the jelly can climb (config.js maxSlope)
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// numbers 0..1 from a seed (mulberry32): the same seed grows the same jungle
export function rng(a) {
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// smooth hills from random slopes on a lattice (gradient noise), about -0.7..0.7
export function noise(random, every = 64) {   // every: how many squares till it repeats (a power of two, up to 64)
  const G = 64, g = new Float32Array(G * G * 2), ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  for (let i = 0; i < G * G; i++) { const a = random() * Math.PI * 2; g[2 * i] = Math.cos(a); g[2 * i + 1] = Math.sin(a); }
  return (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y;
    const corner = (i, j) => { const k = 2 * (((Y + j) & every - 1) * G + ((X + i) & every - 1)); return g[k] * (u - i) + g[k + 1] * (v - j); };
    const a = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * ease(u), b = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * ease(u);
    return a + (b - a) * ease(v);
  };
}

const mid = (i) => (i + 0.5) * CELL - HALF;      // a square's middle, in metres
const inPlay = (i, j) => Math.abs(mid(i)) < PLAY && Math.abs(mid(j)) < PLAY;

// Pick terrain-informed elevation tiers ('low' | 'mid' | 'high') for the three Elite corners:
// at least two distinct tiers and at most one highland requiring a sustained climb.
function assignTiers(tops, level, H, random) {
  for (const t of tops) {
    let sum = 0, n = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const d = Math.hypot(mid(i) - t.x, mid(j) - t.z);
      if (d > 0.4 && d < 1.4) { sum += H[j * N + i]; n++; }
    }
    t.nat = sum / (n || 1) - level;
  }
  const order = [0, 1, 2].sort((a, b) => tops[a].nat - tops[b].nat);
  const [lo, mi, hi] = order;
  tops[hi].tier = tops[hi].nat > 0.24 || random() < 0.68 ? 'high' : 'mid';
  tops[lo].tier = tops[lo].nat < 0.04 || random() < 0.72 ? 'low' : 'mid';
  tops[mi].tier = tops[mi].nat < -0.05 ? 'low' : tops[mi].nat > 0.22 && tops[hi].tier !== 'high' ? 'high' : random() < 0.3 ? 'low' : 'mid';
  if (new Set(tops.map((t) => t.tier)).size < 2) tops[lo].tier = 'low';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  for (const t of tops) {
    if (t.tier === 'low') t.y = level + clamp(t.nat - 0.04, -0.18, 0.04);
    else if (t.tier === 'mid') t.y = level + clamp(t.nat + 0.08, 0.1, 0.28);
    else t.y = level + clamp(t.nat + 0.34, 0.42, 0.62);
  }
}

// Shared half-res terrain-aware pathfinder: routes from [sx, sz] to within goal.r of (goal.x, goal.z),
// minimizing extraOf(x, z, h) + soft steepness penalty, then smooths and resamples evenly to 90 points.
export function routeGrid(H, [sx, sz], goal, extraOf, maxGrade = ROAD) {
  const M = N / 2, step2 = 2 * CELL;
  const at2 = (v) => Math.max(1, Math.min(M - 2, Math.floor((v + HALF) / step2)));
  const mid2 = (i) => (i + 0.5) * step2 - HALF;
  const h2 = (i, j) => H[(j * 2) * N + i * 2];
  const first = at2(sz) * M + at2(sx);
  const cost = new Float32Array(M * M).fill(Infinity), came = new Int32Array(M * M).fill(-1), done = new Uint8Array(M * M);
  const extra = new Float32Array(M * M);
  for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) extra[j * M + i] = extraOf(mid2(i), mid2(j), h2(i, j));
  const todo = [[first]];
  cost[first] = 0;
  let reached = -1;

  for (let q = 0; q < todo.length && reached < 0; q++) for (const k of todo[q] || []) {
    if (done[k]) continue;
    done[k] = 1;
    const i = k % M, j = (k / M) | 0;
    if (Math.hypot(mid2(i) - goal.x, mid2(j) - goal.z) <= goal.r) { reached = k; break; }
    for (const [a, b] of AROUND) {
      const I = i + a, J = j + b;
      if (I < 1 || J < 1 || I >= M - 1 || J >= M - 1) continue;
      const cellIdx = J * M + I;
      if (done[cellIdx]) continue;
      const far = step2 * Math.hypot(a, b);
      const s = Math.abs(h2(I, J) - h2(i, j)) / far;
      const steep = s <= 0.18 ? 2 * s * s : s <= maxGrade ? 8 * s * s : 8 * s * s + 34 * (s - maxGrade);
      const c = cost[k] + far * (extra[cellIdx] + steep);
      if (c < cost[cellIdx] - 1e-5) {
        cost[cellIdx] = c; came[cellIdx] = k;
        (todo[Math.floor(c / 0.04)] ||= []).push(cellIdx);
      }
    }
  }

  let raw = [];
  if (reached >= 0) {
    for (let k = reached; k >= 0; k = came[k]) raw.push([mid2(k % M), mid2((k / M) | 0)]);
    raw.reverse();
  } else {
    raw = [[sx, sz], goal.fallback];
  }
  raw[0] = [sx, sz];
  for (let g = 0; g < 10; g++) raw = raw.map((p, i) => (i && i < raw.length - 1 ? [
    Math.max(-PLAY + 0.25, Math.min(PLAY - 0.25, (raw[i - 1][0] + 2 * p[0] + raw[i + 1][0]) / 4)),
    Math.max(-PLAY + 0.25, Math.min(PLAY - 0.25, (raw[i - 1][1] + 2 * p[1] + raw[i + 1][1]) / 4)),
  ] : p));

  const S = [0];
  for (let i = 1; i < raw.length; i++) S.push(S[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const total = S[S.length - 1] || 1;
  return Array.from({ length: 90 }, (_, k) => {
    const target = total * k / 89;
    let i = 1; while (i < S.length - 1 && S[i] < target) i++;
    const seg = S[i] - S[i - 1] || 1, u = Math.max(0, Math.min(1, (target - S[i - 1]) / seg));
    return [raw[i - 1][0] + (raw[i][0] - raw[i - 1][0]) * u, raw[i - 1][1] + (raw[i][1] - raw[i - 1][1]) * u];
  });
}

function routeRoad(H, level, tops, who, chosen, nBias, random) {
  const t = tops[who], sx = t.sx * 0.28, sz = t.sz * 0.28;
  const lowBias = t.tier === 'low' ? 0.8 : t.tier === 'mid' ? 0.35 : 0;
  const phase = random() * 20;
  return routeGrid(H, [sx, sz], { x: t.x, z: t.z, r: 0.68, fallback: [t.sx * 2.35, t.sz * 2.35] }, (x, z, h) => {
    let e = 1 + 0.65 * Math.max(0, 0.35 + nBias(x / 1.35 + who * 17 + phase, z / 1.35 + who * 29));
    if (Math.max(Math.abs(x), Math.abs(z)) > PLAY - 0.32) e += 25;
    if (Math.hypot(x, z) < 0.42 && Math.hypot(x - sx, z - sz) > 0.26) e += 12;
    if (lowBias) e += lowBias * Math.max(0, h - level);
    for (let o = 0; o < tops.length; o++) if (o !== who) {
      const d = Math.hypot(x - tops[o].x, z - tops[o].z);
      if (d < 1.25) e += 18 * smooth(1.25, 0.85, d);
    }
    for (const r of chosen) {
      let near = 9;
      for (let m = 6; m < r.length; m += 4) near = Math.min(near, Math.hypot(r[m][0] - x, r[m][1] - z));
      if (near < 0.6) e += 9 * smooth(0.6, 0.2, near);
    }
    return e;
  });
}

function hills(random, routeRng, tops, via) {
  const n1 = noise(random), n2 = noise(random), n3 = noise(random), n4 = noise(random), H = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const px = mid(i), pz = mid(j);
    const x = px + 0.35 * n3(px / 1.6, pz / 1.6), z = pz + 0.35 * n3(px / 1.6 + 20, pz / 1.6 + 7);
    const hill = 0.78 * (n1(x / 3.1, z / 3.1) + 0.32 * n1(x / 1.3 + 9, z / 1.3 + 31));
    // the same hill cut into shelves, their edges wandering up and down
    const wander = 0.1 * n2(x / 0.9 + 50, z / 0.9 + 3), q = (hill + wander) / SHELF, shelf = Math.floor(q), f = q - shelf;
    const cut = (shelf + smooth(0.4, 0.6, f) * 0.86 + f * 0.14) * SHELF - wander;
    const bank = smooth(-0.1, 0.1, n2(x / 1.25 + 37.3 * shelf, z / 1.25 + 11.7 * shelf) - 0.09);   // where this shelf is a bank rather than a slope
    let h = hill + (cut - hill) * bank + 0.01 * n3(px / 0.22, pz / 0.22);
    // high ground above all that: a sheer face along most of its edge, a long ramp where the face gives out
    const face = smooth(-0.06, 0.06, n2(x / 1.9 + 81, z / 1.9 + 23) + 0.1), high = n4(x / 2 + 13, z / 2 + 5), edge = 0.42 - 0.4 * face;
    h += CLIFF * (smooth(-edge, edge, high - 0.2) - 0.5);
    H[j * N + i] = h + 0.38 * smooth(3.6, -3.6, px * via.dx + pz * via.dz) * via.tilt;   // (the whole land leans the way its river runs)
  }
  // the middle: level ground, where the Elderbell stands (jungle-elder.js)
  const c = N / 2, level = H[c * N + c];
  const each = (f) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; H[k] = f(H[k], mid(i), mid(j), k); } };
  each((h, x, z) => h + (level - h) * (1 - smooth(0.65, 1.15, Math.hypot(x, z))));

  // Elite arenas: terrain-informed elevation tiers with natural edge integration
  assignTiers(tops, level, H, routeRng);
  for (const t of tops) {
    // Highland arenas keep a dramatic cliff rim with one open flank; lowland & midground blend smoothly into the hills
    const flank = Math.atan2(-t.sz, -t.sx) + (routeRng() < 0.5 ? -0.75 : 0.75);
    each((h, x, z) => {
      const r = Math.hypot(x - t.x, z - t.z);
      const top = t.y + 0.006 * n3(x / 0.22, z / 0.22);
      if (t.tier === 'high') {
        const u = PLAY + 0.2 - x * t.sx, v = PLAY + 0.2 - z * t.sz, across = Math.cbrt(Math.max(0, u) ** 3 + Math.max(0, v) ** 3);
        const d = Math.min(across - BROW + 0.75 * n3(x / 1.1 + 3, z / 1.1 + 9) + 0.16 * n3(x / 0.4, z / 0.4 + 5), Math.max(u, v, across * 0.9) - LEVEL);
        if (d > 0.9) return h;
        const open = smooth(0.45, 0.95, Math.cos(Math.atan2(z - t.z, x - t.x) - flank));
        const under = Math.min(h, t.y - CLIFF * (1 - 0.65 * open));
        const side = under + (h - under) * smooth(0.3, 0.9, d);
        return top + (side - top) * smooth(0.02, 0.12 + 0.42 * open, d);
      }
      if (r > 1.65) return h;
      const pad = Math.min(r - 0.68, r - 0.76 + 0.16 * n3(x / 0.7 + 3, z / 0.7 + 9) + 0.05 * n3(x / 0.3, z / 0.3 + 5));
      if (pad <= 0) return top;
      return top + (h - top) * smooth(0, 0.68, pad);
    });
  }
  // where the way ends the land stands up into a wall of rock, its top uneven (what grows over it: jungle-rim.js)
  const inside = (v) => Math.max(-PLAY + CELL / 2, Math.min(PLAY - CELL / 2, v)), was = H.slice();
  each((h, x, z) => { const out = Math.max(Math.abs(x), Math.abs(z)) - PLAY; return out > 0 ? Math.max(h, was[Math.floor((inside(z) + HALF) / CELL) * N + Math.floor((inside(x) + HALF) / CELL)]) + (0.5 + 0.22 * n3(x / 0.5 + 60, z / 0.5)) * smooth(0, 0.14, out) + 0.12 * smooth(0.14, 0.7, out) : h; });

  // Terrain-aware route selection before any road reshaping
  const roads = [];
  for (let r = 0; r < tops.length; r++) roads.push(routeRoad(H, level, tops, r, roads, n2, routeRng));

  // Minimal localized road smoothing: adjust terrain only where natural grade exceeds ROAD (or locally at river fords)
  const wet = new Uint8Array(N * N), firm = new Uint8Array(N * N);
  let river = null;
  const lay = (fordOnly = false) => roads.forEach((road, r) => {
    const n = road.length, spot = ([x, z]) => Math.floor((z + HALF) / CELL) * N + Math.floor((x + HALF) / CELL);
    const rawY = road.map((p) => H[spot(p)]), y = rawY.slice();
    const ford = road.map((p) => {   // where it wades: the river's bed, and the banks either side
      let best = null, near = 0.6;
      for (const q of river || []) { const d = Math.hypot(q.x - p[0], q.z - p[1]) - q.half; if (d < near) { near = d; best = q; } }
      return !best || near > 0.1 ? null : near < -0.04 ? H[spot(p)] : best.y + 0.01;
    });
    if (fordOnly && ford.every((v) => v === null)) return;
    const rise = (i) => ROAD * Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]), hold = (v, to, by) => Math.max(to - by, Math.min(to + by, v));
    for (let go = 0; go < 6; go++) {
      const fix = () => { y[0] = level; y.fill(tops[r].y, n - 5); ford.forEach((v, i) => { if (v !== null) y[i] = v; }); };
      fix(); for (let i = 1; i < n; i++) y[i] = hold(y[i], y[i - 1], rise(i));
      fix(); for (let i = n - 2; i >= 0; i--) y[i] = hold(y[i], y[i + 1], rise(i + 1));
      for (let k = 0; k < 2; k++) for (let i = 1; i < n - 5; i++) if (Math.abs(y[i] - rawY[i]) > 0.005) y[i] = (y[i - 1] + 2 * y[i] + y[i + 1]) / 4;
    }
    const pts = [];
    for (let i = 0; i < n; i++) if (!fordOnly || ford[i] !== null || Math.abs(y[i] - rawY[i]) > 0.004) pts.push(i);
    if (!pts.length) return;
    const [x0, x1, z0, z1] = [0, 1].flatMap((a) => { const v = pts.map((i) => road[i][a]); return [Math.min(...v) - 0.42, Math.max(...v) + 0.42]; });
    each((h, x, z, k) => {
      if (wet[k] || x < x0 || x > x1 || z < z0 || z > z1) return h;
      let near = 0.42 ** 2, to = 0, raw = 0, sum = 0;
      for (const i of pts) {
        const d2 = (road[i][0] - x) ** 2 + (road[i][1] - z) ** 2;
        near = Math.min(near, d2);
        if (d2 < 0.2) { const w = Math.exp(-d2 * 140); to += y[i] * w; raw += rawY[i] * w; sum += w; }
      }
      if (!fordOnly && (near < 0.14 ** 2 || tops.some((t) => Math.hypot(t.x - x, t.z - z) < 0.72))) firm[k] = 1;
      if (near >= 0.42 ** 2 || !sum) return h;
      const d = Math.sqrt(near), target = to / sum, delta = Math.abs(target - raw / sum);
      if (fordOnly) return h + (target - h) * (1 - smooth(0.13, 0.42, d));
      // Narrow tread where natural terrain already works; wider shoulder only where a steep climb required reshaping
      const outer = 0.22 + 0.2 * smooth(0.015, 0.16, delta);
      const tread = 1 - smooth(0.12, 0.21, d);
      const shoulder = (1 - smooth(0.13, outer, d)) * smooth(0.008, 0.03, delta);
      return h + (target - h) * Math.max(tread, shoulder);
    });
  });
  lay(false);
  river = carve(H, via, n2, wet, tops, roads);
  lay(true);
  return { H, roads, river, firm };
}

// The river: the cheapest way for water from `via.from` to `via.to`, which are over the walls at two sides. It would rather
// run down than up, keeps off the middle and the high grounds, and cuts a bed where the land rises in its way.
// Gives [{ x, z, y (the water's top), half (half its width), deep (how deep its middle is), s (how far along), fall (how steeply it drops here) }]
const cutAt = (p, x, z) => p.cut[(x - p.x) * p.dz - (z - p.z) * p.dx > 0 ? 0 : 1];   // (the bank on that side of it)
const FALL = 0.3;                   // how far it falls where it goes over an edge (m)
const SUNK = 0.034;                  // how far below the land round it the water lies (m)
const SHOAL = 0.03, POOL = 0.12;     // the water's depth (m): it runs shallow over most of its bed, and stands over the jelly's head in its pools
function carve(H, via, n, wet, tops, roads) {
  const M = N / 2, at2 = (v) => Math.max(0, Math.min(M - 1, Math.floor((v + HALF) / (2 * CELL)))), mid2 = (i) => (i + 0.5) * 2 * CELL - HALF, h2 = (i, j) => H[(j * 2) * N + i * 2];
  const cost = new Float32Array(M * M).fill(Infinity), came = new Int32Array(M * M).fill(-1), done = new Uint8Array(M * M), first = at2(via.from[1]) * M + at2(via.from[0]), last = at2(via.to[1]) * M + at2(via.to[0]), todo = [[first]];
  const near = (x, z) => { let d = 9; for (const r of roads) for (let i = 0; i < r.length; i += 3) d = Math.min(d, Math.hypot(r[i][0] - x, r[i][1] - z)); return d; };
  cost[first] = 0;
  for (let q = 0; q < todo.length && !done[last]; q++) for (const k of todo[q] || []) {
    if (done[k]) continue;
    done[k] = 1;
    const i = k % M, j = (k / M) | 0;
    for (const [a, b] of AROUND) {
      const I = i + a, J = j + b, t = J * M + I, x = mid2(I), z = mid2(J), far = 2 * CELL * Math.hypot(a, b);
      if (I < 0 || J < 0 || I >= M || J >= M) continue;
      const keep = 30 * smooth(1.45, 1.15, Math.hypot(x, z)) + 40 * tops.reduce((m, c) => Math.max(m, smooth(1.5, 1.7, Math.min(x * c.sx, z * c.sz))), 0) + 20 * ((Math.max(Math.abs(x), Math.abs(z)) > PLAY - 0.3) && Math.min(Math.hypot(x - via.from[0], z - via.from[1]), Math.hypot(x - via.to[0], z - via.to[1])) > 1.2);
      const by = near(x, z), beside = 8 * smooth(0.45, 0.18, by);   // (it crosses a road, and doesn't run along it)
      const c = cost[k] + far * (1 + beside + keep + 2.4 * Math.max(0, 0.3 + n(x / 0.8 + 60, z / 0.8))) + 9 * Math.max(0, h2(I, J) - h2(i, j));
      if (c < cost[t] - 1e-5) { cost[t] = c; came[t] = k; (todo[Math.floor(c / 0.05)] ||= []).push(t); }
    }
  }
  let line = [];
  for (let k = last; k >= 0; k = came[k]) line.push([mid2(k % M), mid2((k / M) | 0)]);
  line.reverse();
  for (let g = 0; g < 14; g++) line = line.map((p, i) => (i && i < line.length - 1 ? [(line[i - 1][0] + 2 * p[0] + line[i + 1][0]) / 4, (line[i - 1][1] + 2 * p[1] + line[i + 1][1]) / 4] : p));
  // evenly spaced, and level or falling all the way
  const out = [], step = 0.035;
  let left = 0, s = 0, y = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], d = Math.hypot(bx - ax, bz - az);
    for (; left < d; left += step, s += step) {
      const x = ax + (bx - ax) * left / d, z = az + (bz - az) * left / d, on = (v) => Math.floor((Math.max(-PLAY, Math.min(PLAY, v)) + HALF) / CELL), land = (off) => H[on(z + (bx - ax) / d * off) * N + on(x - (bz - az) / d * off)];   // (over the walls: the height at them)
      const h = Math.min(land(0), land(0.27) + 0.02, land(-0.27) + 0.02);   // (it lies below both its banks)
      out.push({ x, z, y: y = Math.min(y - 0.0006, h - SUNK), half: 0.15 + 0.07 * n(s / 0.7, 4.5), deep: 0, s, fall: 0 });
    }
    left -= d;
  }
  for (let g = 0; g < 6; g++) for (let i = 1; i < out.length - 1; i++) out[i].y = (out[i - 1].y + 2 * out[i].y + out[i + 1].y) / 4;   // (smooth over the land's squares)
  // a ford can't lie so deep that the road couldn't climb out of it to the high ground, or back to the middle
  let ford = 0;
  roads.forEach((r, q) => { let best = null; out.forEach((p, i) => r.forEach(([x, z], k) => { const d = Math.hypot(x - p.x, z - p.z); if (d < 0.1 && (!best || d < best.d)) best = { d, i, k }; }));
    if (!best) return;
    ford = Math.max(ford, best.i);
    const step = Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]), least = Math.max(tops[q].y - (89 - best.k - 14) * step * 0.3, H[N * N / 2 + N / 2] - Math.max(0, best.k - 14) * step * 0.3) + 0.03;
    for (let i = 0; i < Math.min(out.length, best.i + 14); i++) out[i].y = Math.max(out[i].y, least + 0.0006 * (best.i - i)); });
  // where the ground falls fastest in the open it goes over an edge: it has cut that one back into a cliff
  let edge = null;
  out.forEach((p, i) => { const a = out[i - 5], b = out[i + 5]; if (a && b && i > ford + 14 && p.s > 1.2 && Math.max(Math.abs(p.x), Math.abs(p.z)) < PLAY - 0.5 && near(p.x, p.z) > 0.55) { const drop = a.y - b.y; if (!edge || drop > edge.drop) edge = { i, drop }; } });
  if (edge) { const top = out[edge.i].y; for (let i = edge.i + 1; i < out.length; i++) out[i].y = Math.min(out[i].y, top - FALL - 0.0006 * (i - edge.i)); }
  // and where it meets a road it runs level, a ford
  for (let i = out.length - 1; i > 0; i--) if (near(out[i].x, out[i].z) < 0.38) out[i - 1].y = Math.min(out[i - 1].y, out[i].y + 0.0006);
  for (const p of out) if (p.s < 2 && Math.max(Math.abs(p.x), Math.abs(p.z)) > PLAY + 0.03) p.y += 0.4; else if (p.s < 2) break;   // it comes in over the rim
  const falls = () => { for (let i = 1; i < out.length - 1; i++) out[i].fall = Math.max(0, (out[i - 1].y - out[i + 1].y) / (2 * step)); };
  falls();
  // pools: wide and deep where it runs level, and at the foot of every fall
  for (const p of out) {
    let calm = 1, foot = 0;
    for (const q of out) { const d = p.s - q.s; if (Math.abs(d) < 0.3) calm = Math.min(calm, smooth(0.45, 0.15, q.fall)); if (q.fall > 1 && d > 0.12 && d < 0.5) foot = Math.max(foot, smooth(0.12, 0.25, d) * smooth(0.5, 0.3, d)); }
    const ford = tops.length && roads.some((r) => r.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 0.3)) ? 0.12 : 1, k = Math.max(foot, calm * smooth(-0.02, 0.22, n(p.s / 0.75, 81.5))) * ford;
    p.deep = SHOAL + (POOL - SHOAL) * k; p.half += 0.15 * k;
  }
  for (let g = 0; g < 4; g++) for (let i = 1; i < out.length - 1; i++) { out[i].deep = (out[i - 1].deep + 2 * out[i].deep + out[i + 1].deep) / 4; out[i].half = (out[i - 1].half + 2 * out[i].half + out[i + 1].half) / 4; }
  // how each bank came to be, 0 laid down and 1 cut away, on its right [0] and its left [1] as it runs: it eats into the outside of a bend, and
  // leaves gravel on the inside. Where a road wades through, both are trodden down
  out.forEach((p, i) => {
    const a = out[Math.max(0, i - 9)], b = out[Math.min(out.length - 1, i + 9)], ux = p.x - a.x, uz = p.z - a.z, vx = b.x - p.x, vz = b.z - p.z, turn = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz), l = Math.hypot(ux + vx, uz + vz) || 1;
    p.dx = (ux + vx) / l; p.dz = (uz + vz) / l;
    p.cut = [1, -1].map((side) => smooth(-0.3, 0.5, side * turn + 0.12 + 0.6 * n(p.s / 0.55, 33 + 9 * side)) * smooth(0.2, 0.45, near(p.x, p.z)) * smooth(1, 0.3, p.fall));
  });
  // its bed, its banks, and the lip it first falls from
  const by = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = mid(i), z = mid(j), k = j * N + i;
    let best = null, near = Infinity;
    const dry = inPlay(i, j);
    for (const p of out) { if (dry && Math.max(Math.abs(p.x), Math.abs(p.z)) > PLAY + 0.03) continue; const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < near) { near = d; best = p; } }   // (what runs up on the rim shapes only the rim)
    near = Math.sqrt(near);
    const d = near - best.half;
    if (d < 0.5) by[k] = best;
    if (d < 0) { H[k] = best.y + 0.004 - best.deep * smooth(1, 0.3, near / best.half); wet[k] = 1; }
    else if (d < 0.42) { const bank = best.y + 0.012 + 0.05 * d, was = H[k]; H[k] = best.y > was + 0.2 ? bank - d * 0.4 : bank + (was - bank) * smooth(0, dry ? 0.42 : 0.12, d);
      const cut = dry ? cutAt(best, x, z) : 0; if (cut > 0) H[k] = Math.max(H[k], best.y + 0.012 + 0.034 * cut * smooth(0, 0.05, d) * smooth(0.4, 0.1, d)); }   // (through the wall it has cut only a notch)
  }
  const was = H.slice();
  // once the ways round have been worn through it (openUp): the water stands over its bed again, and its banks hold it
  out.mend = () => {
    const bed = (p) => H[Math.max(0, Math.min(N - 1, Math.floor((p.z + HALF) / CELL))) * N + Math.max(0, Math.min(N - 1, Math.floor((p.x + HALF) / CELL)))];
    for (let k = 0; k < N * N; k++) if (wet[k]) H[k] = Math.min(H[k], was[k] + 0.02);
    for (let i = out.length - 2; i >= 0; i--) out[i].y = Math.max(out[i].y, bed(out[i]) + 0.02, out[i + 1].y + 0.0006);
    falls();
    for (let k = 0; k < N * N; k++) if (by[k]) { const p = by[k], d = Math.hypot(p.x - mid(k % N), p.z - mid((k / N) | 0)) - p.half; if (d > -0.03 && p.fall < 1) H[k] = Math.max(H[k], p.y + 0.008 - 0.35 * Math.max(0, d - 0.05)); }
  };
  // over any point near it: which step of it is nearest, how far to the water's edge there (below 0: in it), and how far its bank is cut away. Null: nowhere near
  out.edge = (x, z) => {
    const p = by[Math.max(0, Math.min(N - 1, Math.floor((z + HALF) / CELL))) * N + Math.max(0, Math.min(N - 1, Math.floor((x + HALF) / CELL)))];
    if (!p) return null;
    const along = Math.max(-0.02, Math.min(0.02, (x - p.x) * p.dx + (z - p.z) * p.dz));   // (between its steps, too)
    return { p, off: Math.hypot(x - p.x - p.dx * along, z - p.z - p.dz * along) - p.half, cut: cutAt(p, x, z) };
  };
  // over each square: how far to the water's edge (below 0: in it; 9: nowhere near), and how high the water stands
  out.shore = () => Float32Array.from({ length: N * N }, (_, k) => (by[k] ? Math.hypot(by[k].x - mid(k % N), by[k].z - mid((k / N) | 0)) - by[k].half : 9));
  out.top = () => Float32Array.from({ length: N * N }, (_, k) => (by[k] ? by[k].y : -9));
  return out;
}

// Squares in play that can't be reached from the middle on foot, or can't get back to it. `solid` squares don't count.
export function lost(H, solid = null) {
  const free = (i, j) => i >= 0 && j >= 0 && i < N && j < N && inPlay(i, j) && !solid?.[j * N + i];
  const walk = (out) => {   // out: away from the middle; else which squares lead to it
    const seen = new Uint8Array(N * N), start = (N / 2) * N + N / 2, todo = [start];
    seen[start] = 1;
    while (todo.length) {
      const k = todo.pop(), i = k % N, j = (k / N) | 0;
      for (const [a, b] of AROUND) {
        const t = (j + b) * N + i + a;
        if (!free(i + a, j + b) || seen[t]) continue;
        if ((out ? H[t] - H[k] : H[k] - H[t]) <= WALK * CELL * Math.hypot(a, b)) { seen[t] = 1; todo.push(t); }
      }
    }
    return seen;
  };
  const there = walk(true), back = walk(false), bad = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (free(i, j) && !(there[j * N + i] && back[j * N + i])) bad.push(j * N + i);
  return bad;
}

// Squares a crowd can't reach: open ground (level with the squares beside it, so wide enough for a bug) that no way of open ground joins
// to the middle. Pockets under a dozen squares don't count. `joins` (if given) gets the steep squares on the gentlest way to each from the middle's ground
export function cut(H, solid = null, joins = null) {
  const open = new Uint8Array(N * N), seen = new Uint8Array(N * N), bad = [], SIDE = [1, -1, N, -N], start = (N / 2) * N + N / 2;
  const beside = (k, d) => (inPlay((k + d) % N, ((k + d) / N) | 0) ? H[k + d] : 2 * H[k] - H[k - d]);   // (the wall is no part of the slope at its foot)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; open[k] = +(inPlay(i, j) && !solid?.[k] && Math.hypot(beside(k, 1) - beside(k, -1), beside(k, N) - beside(k, -N)) <= FOOTING * 2 * CELL && SIDE.every((d) => solid?.[k + d] || Math.abs(H[k + d] - H[k]) <= BROAD || !inPlay((k + d) % N, ((k + d) / N) | 0))); }
  const fill = (k) => { const all = [k]; seen[k] = 1; for (let q = 0; q < all.length; q++) for (const d of SIDE) { const t = all[q] + d; if (open[t] && !seen[t]) { seen[t] = 1; all.push(t); } } return all; };
  const main = fill(start);
  for (let k = 0; k < N * N; k++) if (open[k] && !seen[k]) { const all = fill(k); if (all.length > 12) bad.push(all); }
  if (joins && bad.length) {     // the gentlest way over any ground from the middle's to each one cut off
    const came = new Int32Array(N * N).fill(-1), cost = new Float32Array(N * N).fill(Infinity), todo = main.slice();
    for (const k of main) { came[k] = k; cost[k] = 0; }
    for (let q = 0; q < todo.length; q++) for (const d of SIDE) {
      const k = todo[q], t = k + d, c = cost[k] + 1 + 200 * Math.max(0, Math.abs(H[t] - H[k]) - BROAD);
      if (c < cost[t] - 1e-4 && inPlay(t % N, (t / N) | 0) && !solid?.[t]) { cost[t] = c; came[t] = k; todo.push(t); }
    }
    for (const all of bad) { let k = all.reduce((a, b) => cost[b] < cost[a] ? b : a); const way = []; while (came[k] >= 0 && came[k] !== k) { if (!open[k]) way.push(k); k = came[k]; } joins.push(way); }
  }
  return bad.flat();
}

// `firm`: squares left as they are (the roads, and the high grounds' middles)
// where ground is cut off, wear one ramp to it, and leave the rest of its edge sheer; then soften anywhere still shut. False if some of it won't open
function openUp(H, river, firm) {
  const soften = (near, far = 1) => {   // (`far`: how many squares off it looks: a long even bank only gets gentler from further out)
     const was = H.slice(); for (const t of near) { const i = t % N, j = (t / N) | 0; if (firm[t] || !inPlay(i, j)) continue; let s = 0, n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (inPlay(i + a * far, j + b * far)) { s += was[t + (b * N + a) * far]; n++; } if (n) H[t] = s / n; } };   // (never pulled up by the wall, and the wall is left standing)
  const round = (near, k, r) => { const i = k % N, j = (k / N) | 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (a * a + b * b <= r * r + 1 && i + a > 0 && j + b > 0 && i + a < N - 1 && j + b < N - 1) near.add((j + b) * N + i + a); };
  for (let go = 0; go < 40; go++) {
    const joins = [], near = new Set();
    river.mend();
    cut(H, null, joins);
    if (joins.length) { for (const way of joins) for (const k of way) round(near, k, 4 + (go >> 3)); for (let i = 0; i < 8; i++) soften(near, go > 7 && i % 2 ? 4 : 1); continue; }
    const bad = lost(H);
    if (!bad.length) return true;
    for (const k of bad) round(near, k, 2 + (go >> 2));
    soften(near, go % 3 === 2 ? 4 : 1);
  }

  return false;
}

// metres of cliff in play: faces too tall to jump and too steep to climb
export function cliffs(H) {
  let n = 0;
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (inPlay(i, j) && Math.hypot(H[k + 1] - H[k - 1], H[k + N] - H[k - N]) > 0.28) n++; }
  return n * CELL / 2;   // (a face is about two squares deep)
}

// The way an animal would walk from anywhere to `to`: round the steep parts, over ground already worn where it can.
// rough: what each square costs more than open ground (Infinity: none may run there). Gives a function: from (x, z), the line of points to `to`, or null if it can't be walked. worn: a map of the ground's squares, 1 where a trail runs
export function trailTo(H, rough, worn, to) {
  const spot = (x, z) => { const on = (v) => Math.max(1, Math.min(N - 2, Math.floor((v + HALF) / CELL))); return on(z) * N + on(x); };
  const cost = new Float32Array(N * N).fill(Infinity), next = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N), first = spot(to.x, to.z), todo = [[first]];
  cost[first] = 0;
  // nearest first: todo[n] holds the squares about n shortest steps (0.02) away
  for (let n = 0; n < todo.length; n++) for (const k of todo[n] || []) {
    if (done[k]) continue;
    done[k] = 1;
    const i = k % N, j = (k / N) | 0;
    for (const [a, b] of AROUND) {
      const t = k + b * N + a, far = CELL * Math.hypot(a, b), steep = Math.abs(H[t] - H[k]) / far;
      if (!inPlay(i + a, j + b) || steep > WALK || rough[t] === Infinity) continue;
      const c = cost[k] + far * (1 + 12 * steep * steep + rough[t]) * (worn[t] ? 0.4 : 1);
      if (c < cost[t] - 1e-5) { cost[t] = c; next[t] = k; (todo[Math.floor(c / 0.02)] ||= []).push(t); }
    }
  }
  return (x, z) => {
    let k = spot(x, z);
    if (cost[k] === Infinity) return null;
    const line = [];
    for (; k >= 0; k = next[k]) line.push([mid(k % N), mid((k / N) | 0)]);
    return line;
  };
}

export function makeLand(seed) {
  const random = rng(seed), pick = rng(seed + 31), without = Math.floor(pick() * 4);   // (the corner with no high ground)
  const tops = [[1, 1], [1, -1], [-1, -1], [-1, 1]].filter((_, i) => i !== without).map(([sx, sz]) => ({ sx, sz, x: sx * 2.8, z: sz * 2.8, y: 0 }));
  // the river comes in between two high grounds, crosses the road to one of them and leaves by the side that has none
  const [ox, oz] = [[1, 1], [1, -1], [-1, -1], [-1, 1]][without], other = pick() < 0.5, off = () => (pick() - 0.5) * 1.3;
  let H, roads, river, best = null;
  for (let i = 0; i < 12; i++) {
    for (let k = 0; k < 9; k++) random();   // preserve each seed's hill noise fields (n1..n4) for 1:1 terrain continuity
    const from = other ? [-ox * HALF, off()] : [off(), -oz * HALF], to = other ? [ox * (0.9 + 0.8 * pick()), oz * HALF] : [ox * HALF, oz * (0.9 + 0.8 * pick())], l = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const made = hills(random, rng(seed + 101 + i * 97), tops, { from, to, dx: (to[0] - from[0]) / l, dz: (to[1] - from[1]) / l, tilt: 1 });
    H = made.H; roads = made.roads; river = made.river;

    const steep = ([x, z]) => { const k = Math.floor((z + HALF) / CELL) * N + Math.floor((x + HALF) / CELL); return Math.hypot(H[k + 1] - H[k - 1], H[k + N] - H[k - N]) > FOOTING * 2 * CELL; };
    const open = openUp(H, made.river, made.firm), c = cliffs(H), flat = !roads.some((r) => r.some(steep));
    if (open && c > 6.5 && flat) { best = null; break; }
    if (open && (!best || (flat && !best.flat) || (flat === best.flat && c > best.c))) best = { H, roads, river, tops: tops.map((t) => ({ ...t })), c, flat };
  }
  if (best) { H = best.H; roads = best.roads; river = best.river; best.tops.forEach((t, i) => Object.assign(tops[i], t)); }
  // where the ground at its foot was raised, the wall stands as tall as ever over it (but for the river's notch)
  const bank = river.shore(), inner = (i) => Math.max(0, Math.min(N - 1, Math.floor((Math.max(-PLAY + CELL / 2, Math.min(PLAY - CELL / 2, mid(i))) + HALF) / CELL)));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, out = Math.max(Math.abs(mid(i)), Math.abs(mid(j))) - PLAY; if (out > 0 && bank[k] > 0.12) H[k] = Math.max(H[k], H[inner(j) * N + inner(i)] + 0.42 * smooth(0, 0.14, out)); }
  // the height under a point, on the very triangles the ground is drawn and stood on (landIndex below)
  const at = (x, z) => {
    x = Math.min(N - 1.001, Math.max(0, (x + HALF) / CELL - 0.5)); z = Math.min(N - 1.001, Math.max(0, (z + HALF) / CELL - 0.5));
    const i = x | 0, j = z | 0, u = x - i, v = z - j, k = j * N + i;
    return u + v <= 1 ? H[k] + (H[k + 1] - H[k]) * u + (H[k + N] - H[k]) * v
      : H[k + N + 1] + (H[k + N] - H[k + N + 1]) * (1 - u) + (H[k + 1] - H[k + N + 1]) * (1 - v);
  };
  const slope = (x, z, d = 0.03) => Math.hypot(at(x + d, z) - at(x - d, z), at(x, z + d) - at(x, z - d)) / (2 * d);
  const near = river.shore(), top = river.top(), square = (x, z) => Math.max(0, Math.min(N - 1, Math.floor((z + HALF) / CELL))) * N + Math.max(0, Math.min(N - 1, Math.floor((x + HALF) / CELL)));
  const shore = (x, z) => near[square(x, z)];                                                              // how far to the river's edge
  const water = (x, z) => { const k = square(x, z); return near[k] < 0 ? Math.max(0, top[k] - at(x, z)) : 0; };   // how deep it is here
  let low = Infinity, high = -Infinity;
  for (const h of H) { low = Math.min(low, h); high = Math.max(high, h); }
  // how much a thing moving at v goes with the river's current here: 1 straight down it, 0 across it, against it or at rest
  const downstream = (p, v) => {
    let near = Infinity, k = 0;
    for (let i = 0; i < river.length; i++) { const d = (river[i].x - p.x) ** 2 + (river[i].z - p.z) ** 2; if (d < near) { near = d; k = i; } }
    const a = river[Math.max(0, k - 2)], b = river[Math.min(river.length - 1, k + 2)], dx = b.x - a.x, dz = b.z - a.z, far = Math.hypot(dx, dz) * Math.hypot(v.x, v.z);
    return far > 1e-6 ? Math.max(0, (dx * v.x + dz * v.z) / far) : 0;
  };
  return { seed, H, at, slope, low, high, tops, roads, river, shore, water, downstream };
}
