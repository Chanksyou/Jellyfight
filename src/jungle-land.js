// The jungle's land (?jungle: experiments.js): hills, banks and hollows made from a seed, a new map every time.
//
// Rolling noise hills are cut into shelves a jump tall. Each shelf's bank fades out into a slope
// somewhere along its length, so there is a way round on foot and a quicker way up by jumping.
// Then the map is walked, both ways, on a grid: a bank that shuts somewhere off is softened a little at a
// time until every square can be reached without a jump (story jungle/every-hill-can-be-walked).
// Over the hills stands high ground behind cliffs twice as tall as a jump: the way up is a ramp somewhere along
// the edge, and the animals' worn trails (`trailTo`) find it.
export const CELL = 0.05;           // a square's side (m)
export const N = 176;               // squares a side
export const HALF = N * CELL / 2;   // the land runs -HALF..HALF in x and z
export const PLAY = 3.6;            // invisible walls stand this far from the middle; past them the land climbs into a rim
const SHELF = 0.15;                 // a bank's height: the jelly jumps 20 cm
const CLIFF = 0.42;                 // a cliff's: twice what the jelly jumps, so it has to find the way round
const WALK = Math.tan(25 * Math.PI / 180);   // the steepest slope counted as walkable (the jelly really climbs 39 degrees: config.js maxSlope)
const BROAD = 0.033;                // the most a square of open ground differs from the four beside it: a slope a bug can walk (bug-nav.js CLIMB_HILL)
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
export function noise(random) {
  const G = 64, g = new Float32Array(G * G * 2), ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  for (let i = 0; i < G * G; i++) { const a = random() * Math.PI * 2; g[2 * i] = Math.cos(a); g[2 * i + 1] = Math.sin(a); }
  return (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y;
    const corner = (i, j) => { const k = 2 * (((Y + j) & 63) * G + ((X + i) & 63)); return g[k] * (u - i) + g[k + 1] * (v - j); };
    const a = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * ease(u), b = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * ease(u);
    return a + (b - a) * ease(v);
  };
}

const mid = (i) => (i + 0.5) * CELL - HALF;      // a square's middle, in metres
const inPlay = (i, j) => Math.abs(mid(i)) < PLAY && Math.abs(mid(j)) < PLAY;

function hills(random) {
  const n1 = noise(random), n2 = noise(random), n3 = noise(random), n4 = noise(random), H = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const px = mid(i), pz = mid(j);
    const x = px + 0.35 * n3(px / 1.6, pz / 1.6), z = pz + 0.35 * n3(px / 1.6 + 20, pz / 1.6 + 7);
    const hill = 1.2 * (n1(x / 3.1, z / 3.1) + 0.32 * n1(x / 1.3 + 9, z / 1.3 + 31));
    // the same hill cut into shelves, their edges wandering up and down
    const wander = 0.1 * n2(x / 0.9 + 50, z / 0.9 + 3), q = (hill + wander) / SHELF, shelf = Math.floor(q), f = q - shelf;
    const cut = (shelf + smooth(0.4, 0.6, f) * 0.86 + f * 0.14) * SHELF - wander;
    const bank = smooth(-0.1, 0.1, n2(x / 1.25 + 37.3 * shelf, z / 1.25 + 11.7 * shelf) + 0.04);   // where this shelf is a bank rather than a slope
    let h = hill + (cut - hill) * bank + 0.01 * n3(px / 0.22, pz / 0.22);
    // high ground above all that: a sheer face along most of its edge, a long ramp where the face gives out
    const face = smooth(-0.06, 0.06, n2(x / 1.9 + 81, z / 1.9 + 23) + 0.1), high = n4(x / 2 + 13, z / 2 + 5), edge = 0.42 - 0.4 * face;
    h += CLIFF * (smooth(-edge, edge, high - 0.06) - 0.5);
    const out = Math.max(Math.abs(px), Math.abs(pz)) - PLAY;
    if (out > 0) h += 0.42 * smooth(0, 0.55, out);
    H[j * N + i] = h;
  }
  // level ground to start on
  const c = N / 2, level = H[c * N + c];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = 1 - smooth(0.3, 0.75, Math.hypot(mid(i), mid(j)));
    H[j * N + i] += (level - H[j * N + i]) * k;
  }
  return H;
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
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; open[k] = +(inPlay(i, j) && !solid?.[k] && Math.hypot(H[k + 1] - H[k - 1], H[k + N] - H[k - N]) <= FOOTING * 2 * CELL && SIDE.every((d) => solid?.[k + d] || Math.abs(H[k + d] - H[k]) <= BROAD || !inPlay((k + d) % N, ((k + d) / N) | 0))); }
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

// where ground is cut off, wear one ramp to it, and leave the rest of its edge sheer; then soften anywhere still shut. False if some of it won't open
function openUp(H) {
  const soften = (near) => { const was = H.slice(); for (const t of near) { const i = t % N, j = (t / N) | 0; let s = 0, n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (inPlay(i + a, j + b)) { s += was[t + b * N + a]; n++; } if (n) H[t] = s / n; } };   // (never pulled up by the rim)
  const round = (near, k, r) => { const i = k % N, j = (k / N) | 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (a * a + b * b <= r * r + 1 && i + a > 0 && j + b > 0 && i + a < N - 1 && j + b < N - 1) near.add((j + b) * N + i + a); };
  for (let go = 0; go < 30; go++) {
    const joins = [], near = new Set();
    cut(H, null, joins);
    if (joins.length) { for (const way of joins) for (const k of way) round(near, k, 4 + (go >> 3)); for (let i = 0; i < 5; i++) soften(near); continue; }
    const bad = lost(H);
    if (!bad.length) return true;
    for (const k of bad) round(near, k, 2 + (go >> 2));
    soften(near);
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
// Gives a function: from (x, z), the line of points to `to`, or null if it can't be walked. worn: a map of STEPS x STEPS, 1 where a trail runs
export const STEPS = N / 2;
export function trailTo(H, solid, worn, to) {
  const wide = 2 * CELL, spot = (v) => Math.max(0, Math.min(STEPS - 1, Math.floor((v + HALF) / wide))), high = (k) => H[(((k / STEPS) | 0) * 2) * N + (k % STEPS) * 2];
  const cost = new Float32Array(STEPS * STEPS).fill(Infinity), next = new Int32Array(STEPS * STEPS).fill(-1), todo = [spot(to.z) * STEPS + spot(to.x)];
  cost[todo[0]] = 0;
  for (let q = 0; q < todo.length; q++) {
    const k = todo[q], i = k % STEPS, j = (k / STEPS) | 0;
    for (const [a, b] of AROUND) {
      const x = i + a, z = j + b, t = z * STEPS + x;
      if (x < 0 || z < 0 || x >= STEPS || z >= STEPS || !inPlay(x * 2, z * 2) || solid[z * 2 * N + x * 2]) continue;
      const far = wide * Math.hypot(a, b), half = H[(j * 2 + b) * N + i * 2 + a], steep = 2 * Math.max(Math.abs(high(t) - half), Math.abs(half - high(k))) / far;   // (the square between counts too)
      if (steep > WALK) continue;
      const c = cost[k] + far * (1 + 12 * steep * steep) * (worn[t] ? 0.4 : 1);
      if (c < cost[t] - 1e-5) { cost[t] = c; next[t] = k; todo.push(t); }
    }
  }
  return (x, z) => {
    let k = spot(z) * STEPS + spot(x);
    if (cost[k] === Infinity) return null;
    const line = [];
    for (; k >= 0; k = next[k]) line.push([(k % STEPS + 0.25) * wide - HALF, (((k / STEPS) | 0) + 0.25) * wide - HALF]);
    return line;
  };
}

export function makeLand(seed) {
  const random = rng(seed);
  let H;
  for (let i = 0; i < 8; i++) { H = hills(random); if (openUp(H) && cliffs(H) > 7) break; }   // (a jungle with hardly a cliff, or with ground shut off, is thrown back)
  // the height under a point, on the very triangles the ground is drawn and stood on (landIndex below)
  const at = (x, z) => {
    x = Math.min(N - 1.001, Math.max(0, (x + HALF) / CELL - 0.5)); z = Math.min(N - 1.001, Math.max(0, (z + HALF) / CELL - 0.5));
    const i = x | 0, j = z | 0, u = x - i, v = z - j, k = j * N + i;
    return u + v <= 1 ? H[k] + (H[k + 1] - H[k]) * u + (H[k + N] - H[k]) * v
      : H[k + N + 1] + (H[k + N] - H[k + N + 1]) * (1 - u) + (H[k + 1] - H[k + N + 1]) * (1 - v);
  };
  const slope = (x, z, d = 0.03) => Math.hypot(at(x + d, z) - at(x - d, z), at(x, z + d) - at(x, z - d)) / (2 * d);
  let low = Infinity, high = -Infinity;
  for (const h of H) { low = Math.min(low, h); high = Math.max(high, h); }
  return { seed, H, at, slope, low, high };
}
