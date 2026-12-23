// The trails worn through the jungle, new every map: jungle.js finds where they run (jungle-land.js trailTo), and here is
// what years of feet did to them: soil trodden down into the ground, wide here and nearly grown over there, now and then
// two ways round and back again, pebbles kicked to the sides, and roots laid bare across. No two stretches are alike,
// because everything about them comes from noise and from where they run, not from a mark repeated along a line.
import { CELL, HALF, N, noise, rng } from './jungle-land.js';

const DEEP = 0.008;                      // how far the middle of a trail is trodden down (m)

// f(x, z, which way x, which way z, number) every `step` metres along a line of points
export function along(line, step, f) {
  let left = 0, n = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], d = Math.hypot(bx - ax, bz - az) || 1e-6;
    for (; left < d; left += step) f(ax + (bx - ax) * left / d, az + (bz - az) * left / d, (bx - ax) / d, (bz - az) / d, n++);
    left -= d;
  }
}

// Where feet have been: dab(x, z, r) for every hand's width of a trail. `wide`: half its usual width
export function tread(trails, seed, dab) {
  const n = noise(rng(seed + 41));
  for (const { line, wide } of trails) along(line, 0.02, (x, z, dx, dz) => {
    const r = wide * (0.95 + 0.9 * n(x / 0.45, z / 0.45)), off = wide * 0.7 * n(x / 0.3 + 20, z / 0.3 + 9);
    dab(x - dz * off, z + dx * off, r);
    const split = n(x / 0.8 + 40, z / 0.8 + 3) - 0.12;          // a second way round, where some went wide
    if (split > 0) { const s = Math.min(1, split * 7) * wide * 1.7 * (n(x / 3 + 7, z / 3) > 0 ? 1 : -1); dab(x - dz * s, z + dx * s, r * 0.55); }
  });
}

// the ground under them sinks
export function wear(H, trails, seed, share = 1) {
  const deep = new Float32Array(N * N);
  tread(trails, seed, (x, z, r) => {
    r = Math.max(r, 0.045);
    const i0 = Math.max(0, Math.ceil((x - r + HALF) / CELL - 0.5)), i1 = Math.min(N - 1, (x + r + HALF) / CELL - 0.5), j0 = Math.max(0, Math.ceil((z - r + HALF) / CELL - 0.5)), j1 = Math.min(N - 1, (z + r + HALF) / CELL - 0.5);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d2 = (((i + 0.5) * CELL - HALF - x) ** 2 + ((j + 0.5) * CELL - HALF - z) ** 2) / (r * r); if (d2 < 1) deep[j * N + i] = Math.max(deep[j * N + i], DEEP * (1 - d2)); }
  });
  for (let k = 0; k < N * N; k++) H[k] -= deep[k] * share;
}

// what lies along them: pebble(x, z, r) kicked to the sides, in drifts, and root(points) [x, z, r] laid bare across
export function litter(trails, random, seed, pebble, root) {
  const n = noise(rng(seed + 43));
  for (const { line, wide } of trails) {
    let last = random() * 20;
    along(line, 0.022, (x, z, dx, dz, k) => {
      const drift = n(x / 0.35 + 11, z / 0.35);
      if (random() < 0.5 * Math.max(0, drift + 0.05) * 2) { const s = (random() < 0.5 ? -1 : 1) * wide * (0.75 + random() * 0.8); pebble(x - dz * s, z + dx * s, 0.003 + 0.011 * random() ** 3); }
      if (k > last) {
        last = k + 14 + random() * 40;
        const w = wide * (0.5 + random() * 0.6), slant = (random() - 0.5) * 2.4, r = 0.003 + random() * 0.004, bend = (random() - 0.5) * 0.09, s = (random() - 0.5) * wide;
        root(Array.from({ length: 7 }, (_, i) => { const u = i / 3 - 1, a = u * w, b = u * slant * w + bend * (1 - u * u) + (random() - 0.5) * 0.02; return [x - dz * (a + s) + dx * b, z + dx * (a + s) + dz * b, r * (1 - 0.6 * Math.abs(u)), u]; }));
      }
    });
  }
}
