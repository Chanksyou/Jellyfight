// The jungle's land (?jungle: experiments.js): hills, banks and hollows made from a seed, a new map every time.
//
// Rolling noise hills are cut into shelves a jump tall. Each shelf's bank fades out into a slope
// somewhere along its length, so there is a way round on foot and a quicker way up by jumping.
// Then the map is walked, both ways, on a grid: a bank that shuts somewhere off is softened a little at a
// time until every square can be reached without a jump (story jungle/every-map-can-be-walked).
export const CELL = 0.05;           // a square's side (m)
export const N = 176;               // squares a side
export const HALF = N * CELL / 2;   // the land runs -HALF..HALF in x and z
export const PLAY = 3.6;            // invisible walls stand this far from the middle; past them the land climbs into a rim
const SHELF = 0.15;                 // a bank's height: the jelly jumps 20 cm
const WALK = Math.tan(25 * Math.PI / 180);   // the steepest slope counted as walkable (the jelly really climbs 45 degrees)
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
  const n1 = noise(random), n2 = noise(random), n3 = noise(random), H = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const px = mid(i), pz = mid(j);
    const x = px + 0.35 * n3(px / 1.6, pz / 1.6), z = pz + 0.35 * n3(px / 1.6 + 20, pz / 1.6 + 7);
    const hill = 1.2 * (n1(x / 3.1, z / 3.1) + 0.32 * n1(x / 1.3 + 9, z / 1.3 + 31));
    // the same hill cut into shelves, their edges wandering up and down
    const wander = 0.1 * n2(x / 0.9 + 50, z / 0.9 + 3), q = (hill + wander) / SHELF, shelf = Math.floor(q), f = q - shelf;
    const cut = (shelf + smooth(0.4, 0.6, f) * 0.86 + f * 0.14) * SHELF - wander;
    const bank = smooth(-0.1, 0.1, n2(x / 1.25 + 37.3 * shelf, z / 1.25 + 11.7 * shelf) + 0.16);   // where this shelf is a bank rather than a slope
    let h = hill + (cut - hill) * bank + 0.01 * n3(px / 0.22, pz / 0.22);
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

// soften the banks round anywhere that is shut off, until nothing is
function openUp(H) {
  for (let round = 0; round < 60; round++) {
    const bad = lost(H);
    if (!bad.length) return;
    const near = new Uint8Array(N * N), was = H.slice();
    const each = (k, r, f) => { const i = k % N, j = (k / N) | 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (i + a >= 0 && j + b >= 0 && i + a < N && j + b < N) f((j + b) * N + i + a); };
    for (const k of bad) each(k, 3, (t) => { near[t] = 1; });
    for (let k = 0; k < N * N; k++) if (near[k]) { let s = 0, n = 0; each(k, 1, (t) => { if (inPlay(t % N, (t / N) | 0)) { s += was[t]; n++; } }); if (n) H[k] = s / n; }   // (never pulled up by the rim)
  }
}

export function makeLand(seed) {
  const H = hills(rng(seed));
  openUp(H);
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
