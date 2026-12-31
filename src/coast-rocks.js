// The Morrowstrand's rocks: the black columns, the old stone and its arch, the teeth in the surf, the face of the old cliff. A part as coast.js `PARTS` has it.
//
// The land is a map of heights, a square every 5 cm, so by itself a rock on it can only be a smooth lump. What stands here is laid over it, and the map is drawn lower
// under it (`uDrawn`, coast-sand.js; what is stood on stays as high as it was, land.at). What each rock looks like close up is coast-sand.js `ROCK`, the same for the ground.
//
//   the Black Stair   a six-sided column wherever the land has one standing (land.columns), as high as its step. No two are quite the same, they share their corners, and past the
//                     edge of the way they go on: up into the old cliff on one side, down into the sea in stumps on the other
//   the old stone     a face (`face`) hung along the edge of the Comb and along the foot of the old cliff. Its beds (`layBeds`) lie at the same height everywhere, hard ones standing out and
//                     soft ones eaten back into holes. The Comb has an arch, wide and tall enough to walk under; blocks have come down along both.
//                     On top, along its sea side, stands a low wall with four holes at its foot and an arch at one end (`pipes`): the Broodkeeper's (broodkeeper.js), and he hangs from that arch by his tail
//   the teeth         in the surf: worn stumps of the same columns, and crags of what they were
//   the last salt     all that is left of the Paleshore: a crust over the end of the cliff, and by its foot a few broken plates half under the sand
//
// Costs: a draw for each of the five, and 28,000 triangles or so in all. Nothing here moves, so nothing is worked out once it is made.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { CELL, HALF, N, PLAY, noise, rng, smooth } from './jungle-land.js';
import { SHARED } from './jungle-shader.js';
import { HEX } from './coast-land.js';
import { ROCK } from './coast-sand.js';
import { SWELL } from './coast-swell.js';
import { SKY } from './coast-horizon.js';

const TAU = Math.PI * 2, BLACK = 0, STONE = 1, SALT = 2;      // (what a corner is made of. Between the last two: stone with that much of a crust of salt)
const { min, max, abs, cos, sin, atan2, hypot, round, sqrt } = Math, mix = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => max(a, min(b, v));
const LOW = -0.4, TOP = 1.4;                                  // m: the heights the beds are kept for (ROCK reads them so)

// --- the beds of the old stone, from the bottom up: { y0, y1, pale, hard, red }
function layBeds(random) {
  const beds = []; let y = LOW, was = 0.5;
  while (y < TOP) { const hard = clamp(was > 0.5 ? 0.42 * random() : 0.55 + 0.45 * random(), 0, 1), thick = (hard > 0.5 ? 0.03 : 0.024) + 0.065 * random() ** 1.6; beds.push({ y0: y, y1: y + thick, pale: 0.15 + 0.7 * random(), hard, red: random() ** 2.5 }); y += thick; was = hard; }
  const at = (h) => { let a = 0, b = beds.length - 1; while (a < b) { const c = (a + b + 1) >> 1; if (beds[c].y0 <= h) a = c; else b = c - 1; } return beds[a]; };
  // how far a bed stands out (0..1), each rounded off a little into the next
  const hard = (h) => { const q = at(h), r = 0.006, up = h > q.y1 - r ? at(q.y1 + 0.001).hard : h < q.y0 + r ? at(q.y0 - 0.001).hard : q.hard, k = h > q.y1 - r ? (h - q.y1 + r) / (2 * r) : h < q.y0 + r ? (q.y0 + r - h) / (2 * r) : 0; return mix(q.hard, up, k); };
  const d = new Uint8Array(256 * 4); for (let i = 0; i < 256; i++) { const h = LOW + (i + 0.5) / 256 * (TOP - LOW), q = at(h); d.set([255 * q.pale, 255 * hard(h), 255 * min(1, min(h - q.y0, q.y1 - h) / 0.03), 255 * q.red], i * 4); }
  const picture = new THREE.DataTexture(d, 256, 1, THREE.RGBAFormat); picture.minFilter = picture.magFilter = THREE.LinearFilter; picture.needsUpdate = true;
  return { beds, at, hard, picture };
}

// the holes the wind eats: rounded, close together, thin walls between. A picture that goes on over its own edges: how the sides lean (across, up), how deep
function pitsPicture(random) {
  const n = 256, K = 7, P = Float32Array.from({ length: K * K * 4 }, random), D = new Float32Array(n * n), d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n * K, y = j / n * K, X = x | 0, Y = y | 0; let deep = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const o = ((Y + b + K) % K * K + (X + a + K) % K) * 4, r = 0.3 + 0.42 * P[o + 2], u = (X + a + 0.2 + 0.6 * P[o] - x) / r, v = (Y + b + 0.2 + 0.6 * P[o + 1] - y) / (r * (0.62 + 0.3 * P[o + 3])), q = u * u + v * v; if (q < 1) deep = max(deep, (1 - q) ** 0.55 * (0.45 + 0.75 * r)); }
    D[j * n + i] = deep;
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, g = (p, q) => clamp(0.5 + 9 * (D[p] - D[q]) / 2, 0, 1) * 255; d[k * 4] = g(j * n + (i + 1) % n, j * n + (i + n - 1) % n); d[k * 4 + 1] = g((j + 1) % n * n + i, (j + n - 1) % n * n + i); d[k * 4 + 2] = 255 * min(1, D[k] * 1.35); d[k * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// --- a growing pile of corners. aOn: where in the rock it is (a block that has fallen took its beds with it). aRock: what it is made of, a number of its own, how open it lies to the sky, and on the side of a
// column how far across it is (-1..1). aLit: whether the low light gets there, 1 if it stands clear of the ground (it thins out before the lens), how worn it is, how much of a film of water lies on it
class Pile {
  constructor() { this.at = []; this.nor = []; this.on = []; this.rock = []; this.lit = []; this.ix = []; this.n = 0; this.clear = 0; this.solid = {}; this.look = []; }
  put(x, y, z, nx, ny, nz, kind, own, open, side = 0, worn = 0, film = 0, ox = x, oy = y, oz = z) { this.at.push(x, y, z); this.nor.push(nx, ny, nz); this.on.push(ox, oy, oz); this.rock.push(kind, own, open, side); this.lit.push(1, this.clear, worn, film); return this.n++; }
  quad(a, b, c, d) { this.ix.push(a, b, c, c, b, d); }
  // corners in rows from `from` on, `wide` to a row: joined up (`round`: each row a loop), turned to face the way `out(k)` says corner k does, and given their normals. skip(a, b, c, d): leave that piece out
  weave(from, rows, wide, loop, out, skip) {
    const start = this.ix.length, { at, ix, nor } = this, across = loop ? wide : wide - 1; let sum = 0;
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < across; i++) { const a = from + j * wide + i, b = from + j * wide + (i + 1) % wide, c = a + wide, d = b + wide; if (!skip?.(a, b, c, d)) this.quad(a, b, c, d); }
    const face = (t, f) => { const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3, x = at[b] - at[a], y = at[b + 1] - at[a + 1], z = at[b + 2] - at[a + 2], u = at[c] - at[a], v = at[c + 1] - at[a + 1], w = at[c + 2] - at[a + 2]; f(y * w - z * v, z * u - x * w, x * v - y * u); };
    for (let t = start; t < ix.length; t += 3) { const o = out(ix[t]); face(t, (x, y, z) => { sum += x * o[0] + y * o[1] + z * o[2]; }); }
    if (sum < 0) for (let t = start; t < ix.length; t += 3) { const q = ix[t]; ix[t] = ix[t + 1]; ix[t + 1] = q; }
    const N_ = new Float32Array((this.n - from) * 3); for (let t = start; t < ix.length; t += 3) face(t, (x, y, z) => { for (let k = 0; k < 3; k++) { const o = (ix[t + k] - from) * 3; N_[o] += x; N_[o + 1] += y; N_[o + 2] += z; } });
    for (let k = 0; k < N_.length; k += 3) { const l = hypot(N_[k], N_[k + 1], N_[k + 2]), o = from * 3 + k; if (l > 1e-12) for (let i = 0; i < 3; i++) nor[o + i] = N_[k + i] / l; }
  }
  // what has been put down since triangle corner `i` stops the jelly. how: 'block', a bug climbs it and the camera goes through it; 'arch', a bug goes under it; 'face', the camera keeps in front of it, too
  hard(i, how = 'block') { const to = this.solid[how] ||= []; for (; i < this.ix.length; i++) to.push(this.ix[i]); }
}

// a crag: a rounded lump `s` = [across, up, along] half its size, cut by flat breaks, and worn. `lie`: turned, and tipped two ways. Its beds were level before it fell
function crag(pile, { x, y, z, s, lie = [0, 0, 0], kind, random, cuts = 7, rows = 7, sides = 10, rough = 0.1, fine = 0.45, flatly = 0.75, square = 3.2, wild, notch = null, beds = null, sink = -9 }) {
  const from = pile.n, own = random(), planes = Array.from({ length: cuts }, () => { const a = random() * TAU, u = random() * 1.5 - 0.45, l = hypot(1, u); return [cos(a) / l, u / l, sin(a) / l, 0.62 + 0.26 * random()]; }), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(lie[1], lie[0], lie[2], 'YXZ')), v = new THREE.Vector3(), flat = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) {
    const t = clamp(j / (rows - 1), 0.004, 0.996) * Math.PI, a = (i + 0.35 * (j & 1)) / sides * TAU, dx = sin(t) * cos(a), dy = -cos(t), dz = sin(t) * sin(a), r = (abs(dx) ** square + abs(dy) ** square + abs(dz) ** square) ** (-1 / square), X = dx * r, f = dy * r, Z = dz * r; let k = 1, cut = null;
    for (const p of planes) { const d = p[0] * X + p[1] * f + p[2] * Z; if (d > p[3]) { const t = p[3] / d; if (t < k) { k = t; cut = p; } } }
    const w = 1 + rough * (wild(X * 1.7 + own * 40, f * 1.7 + Z * 1.9) + fine * wild(X * 4.6 + own * 90, f * 4.1 - Z * 4.4)), oy = f * k * w * s[1], out = beds ? 1 + 0.014 * (beds.hard(oy + y) - 0.5) / max(0.03, hypot(X * s[0], Z * s[2])) : 1, ox = X * k * w * s[0] * out, oz = Z * k * w * s[2] * out; v.set(ox, oy, oz).applyQuaternion(q);
    if (notch !== null) { const cutIn = 1 - 0.1 * Math.exp(-(((y + v.y - notch) / 0.022) ** 2)) + 0.12 * smooth(0, -0.08, y + v.y - notch); v.x *= cutIn; v.z *= cutIn; }
    const Y = y + v.y; flat.push(cut); pile.put(x + v.x, Y, z + v.z, 0, 1, 0, kind, own, clamp(0.35 + 0.65 * smooth(-0.02, 0.07, Y - sink), 0, 1), 0, 0.25 * (cut ? 0 : 1), 0, x + ox, y + oy, z + oz);
  }
  const { at, nor } = pile; pile.weave(from, rows, sides, true, (k) => [at[k * 3] - x, at[k * 3 + 1] - y, at[k * 3 + 2] - z], (a, b, c, d) => [a, b, c, d].every((k) => at[k * 3 + 1] < sink - 0.03));
  // (a break is flat, and its edges round off over one row)
  flat.forEach((p, k) => { if (!p) return; const o = (from + k) * 3; v.set(p[0], p[1], p[2]).divide(new THREE.Vector3(...s)).normalize().applyQuaternion(q); const n = [mix(nor[o], v.x, flatly), mix(nor[o + 1], v.y, flatly), mix(nor[o + 2], v.z, flatly)], l = hypot(...n) || 1; for (let i = 0; i < 3; i++) nor[o + i] = n[i] / l; });
  return from;
}

// one six-sided column. corners: [[x, z] x 6]; y: its top; low[k]: how far down its side k shows (none: it does not); open: [how open each corner is on top, and at the foot of its sides]
function column(pile, x, z, corners, y, low, { own, plain = false, film = 0, dish = 0.002, lean = [0, 0], tilt = [0, 0], kind = BLACK, open }) {
  const top = (px, pz) => y + tilt[0] * (px - x) + tilt[1] * (pz - z), ring = (k, r, down, nx, nz, ny, worn, f) => { const X = mix(x, corners[k][0], r) + lean[0], Z = mix(z, corners[k][1], r) + lean[1], a = corners[k][0] - x, c = corners[k][1] - z, l = hypot(a, c); return pile.put(X, top(X - lean[0], Z - lean[1]) - down, Z, a / l * nx, ny, c / l * nz, kind, own, open[k], 0, worn, f); };
  const mid = pile.put(x + lean[0], top(x, z) - dish, z + lean[1], -tilt[0], 1, -tilt[1], kind, own, 1, 0, 0, film), inner = [], outer = [], { ix } = pile;
  for (let k = 0; k < 6 && !plain; k++) inner.push(ring(k, 0.88, 0, 0.08, 0.08, 1, 0.12, film * (0.35 + 0.6 * hash(own * 9, k)))); for (let k = 0; k < 6; k++) outer.push(ring(k, 0.978, 0.0045, plain ? 0.2 : 0.62, plain ? 0.2 : 0.62, 0.78, low[k] === null && low[(k + 5) % 6] === null ? 0.15 : 1, 0));
  for (let k = 0; k < 6; k++) { const n = (k + 1) % 6; if (plain) ix.push(mid, outer[n], outer[k]); else ix.push(mid, inner[n], inner[k], inner[k], inner[n], outer[k], outer[k], inner[n], outer[n]); }
  for (let k = 0; k < 6; k++) {
    if (low[k] === null) continue; const n = (k + 1) % 6, [ax, az] = corners[k], [bx, bz] = corners[n], l = hypot(bx - ax, bz - az), nx = (bz - az) / l, nz = -(bx - ax) / l, s = (nx * (ax - x) + nz * (az - z)) < 0 ? -1 : 1;
    // (across it: -1..1 where its neighbour's side shows too and the edge between them is worn; short of that in a corner)
    const e0 = low[(k + 5) % 6] === null ? -0.8 : -1, e1 = low[n] === null ? 0.8 : 1, tall = y - low[k], own_ = own + k * 0.013, at = (c, down, o, e, worn) => { const X = mix(x, corners[c][0], 0.978), Z = mix(z, corners[c][1], 0.978), t = tall > 0.02 ? 1 - down / tall : 1, Y = top(X, Z) - 0.0045 - down; return pile.put(X + lean[0] * max(0, t), Y, Z + lean[1] * max(0, t), nx * s, 0.02, nz * s, kind, own_, o, e, worn, 0); };
    const a = at(k, 0, open[k], e0, 0.85), b = at(n, 0, open[n], e1, 0.85), lip = min(0.012, tall * 0.4), c = at(k, lip, open[k], e0, 0), d = at(n, lip, open[n], e1, 0), g = at(k, max(tall, lip), 0.34, e0, 0), h = at(n, max(tall, lip), 0.34, e1, 0);
    ix.push(a, b, c, c, b, d, c, d, g, g, d, h);
  }
}
const hash = (a, b) => { const s = sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

// A few columns of the Black Stair's top never broke off level with the rest (the Holdfast's: what stops its charge, and the highest is where it lies once it is well).
// Three clumps, wide apart, clear of the middle, the edges, the trail and the river: the highest out toward the sea. Each is one of `standing`, raised by `tall` m
export const TALL = [[0.165, 0.12, 0.085], [0.13, 0.095], [0.115]];
function stoodUp(T, standing, { at, toWay, toRiver, dx }) {
  const level = (q) => q && q.o < -0.12 && q.y > T.y - 0.015 && hypot(q.x - T.x, q.z - T.z) > 0.5 && toWay(q.x, q.z) > HEX + 0.13 && toRiver(q.x, q.z)[0] > HEX + 0.02 && abs(at(q.x, q.z) - q.y) < 0.012 && !high.some((n) => hypot(n.x - q.x, n.z - q.z) < 0.38), high = standing.filter((n) => n.y > T.y + 0.06), picked = [];      // (0.38: no pocket behind it that a jelly is thrown into and can't be seen in)
  for (const clump of TALL) {
    let best = null, good = -9; for (const q of standing) { if (!level(q)) continue; const d = hypot(q.x - T.x, q.z - T.z), apart = picked.reduce((n, p) => min(n, hypot(p.x - q.x, p.z - q.z)), 1.3); if (apart < 0.55) continue;
      const v = (picked.length ? apart : ((q.x - T.x) * T.sx + (q.z - T.z) * T.sz) / d) - 1.2 * abs(d - 0.78) + 0.05 * q.own; if (v > good) { good = v; best = q; } }
    if (!best) break;
    const near = standing.filter((q) => q !== best && level(q) && hypot(q.x - best.x, q.z - best.z) < dx * 1.2).sort((a, b) => a.own - b.own);
    clump.forEach((h, i) => { const q = i ? near[i - 1] : best; if (!q) return; q.tall = h; q.y += h; picked.push(q); });
  }
  return picked;
}

// the line round where a map of the squares is below 0: the longest there is, as corners [x, z]
function edgeOf(F) {
  const next = new Map(), at = (e) => { const h = e & 1, k = e >> 1, i = k % N, j = (k / N) | 0, a = F[k], b = F[h ? k + N : k + 1], t = a / (a - b); return [(i + 0.5 + (h ? 0 : t)) * CELL - HALF, (j + 0.5 + (h ? t : 0)) * CELL - HALF]; };
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const k = j * N + i, code = (F[k] < 0) | (F[k + 1] < 0) << 1 | (F[k + N + 1] < 0) << 2 | (F[k + N] < 0) << 3; if (!code || code === 15) continue;
    const T = k * 2, L = k * 2 + 1, R = (k + 1) * 2 + 1, B = (k + N) * 2;
    for (const [a, b] of { 1: [[L, T]], 2: [[T, R]], 4: [[R, B]], 8: [[B, L]], 3: [[L, R]], 6: [[T, B]], 12: [[R, L]], 9: [[B, T]], 7: [[L, B]], 14: [[T, L]], 13: [[R, T]], 11: [[B, R]], 5: [[L, T], [R, B]], 10: [[T, R], [B, L]] }[code]) next.set(a, b);
  }
  let best = []; while (next.size) { const to = new Set(next.values()); let e = [...next.keys()].find((k) => !to.has(k)) ?? next.keys().next().value; const line = [e]; while (next.has(e)) { const n = next.get(e); next.delete(e); line.push(e = n); } if (line.length > best.length) best = line; }
  return best.map(at);
}
// that line evened out, and cut into steps as long as `step(x, z)` says, each with the way out of it (away from `inside`)
function along(line, step, inside) {
  for (let q = 0; q < 4; q++) line = line.map((p, i) => { const a = line[max(0, i - 1)], b = line[min(line.length - 1, i + 1)]; return i && i < line.length - 1 ? [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4] : p; });
  const out = [{ x: line[0][0], z: line[0][1], s: 0 }]; let s = 0, left = step(...line[0]);
  for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], d = hypot(bx - ax, bz - az); let u = 0; while (d - u > left) { u += left; s += left; const x = mix(ax, bx, u / d), z = mix(az, bz, u / d); out.push({ x, z, s }); left = step(x, z); } left -= d - u; s += d - u; }
  let turn = 0; const lean = out.map((p, i) => { const a = out[max(0, i - 2)], b = out[min(out.length - 1, i + 2)], l = hypot(b.x - a.x, b.z - a.z) || 1; return [(b.z - a.z) / l, -(b.x - a.x) / l]; });
  out.forEach((p, i) => { turn += inside(p.x + lean[i][0] * 0.06, p.z + lean[i][1] * 0.06) - inside(p.x - lean[i][0] * 0.06, p.z - lean[i][1] * 0.06); }); const way = turn > 0 ? 1 : -1; out.forEach((p, i) => { p.nx = lean[i][0] * way; p.nz = lean[i][1] * way; });
  return out;
}

export function buildRocks(ctx) {
  const { land, uniforms, root, from, start, rooted, ways } = ctx, { at, tops, H, m, b, put, river } = land, random = rng(ctx.seed * 131 + 29), beds = layBeds(random), wild = noise(rng(ctx.seed + 61)), wild2 = noise(rng(ctx.seed + 62));
  const drawn = Float32Array.from(H), mid = (i) => (i + 0.5) * CELL - HALF, over = (x, z) => max(abs(x), abs(z)) - PLAY, R = (a, c) => a + (c - a) * random(), toWay = (x, z) => { let d = 9; for (const l of ways) for (const [p, q] of l) d = min(d, hypot(p - x, q - z)); return d; }, toRiver = (x, z) => { let d = 9, best = null; for (const p of river) { const q = hypot(p.x - x, p.z - z) - p.half; if (q < d) { d = q; best = p; } } return [d, best]; };
  const lowest = (F, k) => { let y = F[k]; const i = k % N, j = (k / N) | 0; for (let q = max(0, j - 1); q <= min(N - 1, j + 1); q++) for (let p = max(0, i - 1); p <= min(N - 1, i + 1); p++) y = min(y, F[q * N + p]); return y; };
  const stair = new Pile(), comb = new Pile(), cliff = new Pile(), teeth = new Pile(), crust = new Pile();

  // --- the Black Stair
  const T = tops.find((t) => t.make === 'columns'), dx = HEX * sqrt(3), dz = HEX * 1.5, grid = new Map(), spot = (x, z) => { const j = round((z - T.z) / dz); return [round((x - T.x) / dx - (j & 1) * 0.5), j]; }, find = (i, j) => grid.get(i * 1000 + j), standing = [], feet = [];
  for (const c of land.columns) {
    const o = over(c.x, c.z), [i, j] = spot(c.x, c.z), [wet, r] = toRiver(c.x, c.z), up = land.wall(c.x, c.z); let y = at(c.x, c.z);
    if (o < 0.04 && (up > 0 ? o < 0 : true)) { if (land.rockAt[BLACK](c.x, c.z) < 0.6 || (toWay(c.x, c.z) < 0.22 && (land.slope(c.x, c.z) > 0.2 || abs(y - c.y) > 0.015))) continue; }      // (where the ground has been cut to a slope its columns are broken off at it; not beside a trail)
    else if (up > 0.5) y += wet < 0.05 ? 0 : 0.15 * (c.own - 0.35) + 0.05 * wild(c.x / 0.3, c.z / 0.3);                    // (up in the old cliff, no two the same)
    else { const down = 0.12 + 0.3 * wild(c.x / 0.4 + 7, c.z / 0.4) + 0.12 * c.own; y = o < down ? c.y - 0.14 * c.own * smooth(0, 0.2, o) : c.y * (0.75 - 1.5 * (o - down)) - 0.32 * c.own ** 2; if (y < -0.05 || (o > down && c.own > 0.93)) continue; }      // (out to sea they go down in stumps)
    let X = c.x, Z = c.z; if (r && r.y > 0.2 && wet < 0.03) {      // (none stands in the way of falling water: at the brink it is moved back)
      const over_ = () => { let n = 0; for (let k = 0; k < 6; k++) { const a = (k + 0.5) * TAU / 6, x = X + cos(a) * HEX, z = Z + sin(a) * HEX; if (toRiver(x, z)[0] < 0.02 && at(x, z) < y - 0.1) n++; } return n; }, gx = at(c.x + 0.07, c.z) - at(c.x - 0.07, c.z), gz = at(c.x, c.z + 0.07) - at(c.x, c.z - 0.07), l = hypot(gx, gz) || 1;
      for (let t = 0; t < 6 && over_(); t++) { X += gx / l * 0.02; Z += gz / l * 0.02; } if (over_() || at(X, Z) < y - 0.05) continue; if (wet < -0.01) y = min(y, r.y - 0.012);
    }
    const q = { x: X, z: Z, y, own: c.own, i, j, o, wet, up }; grid.set(i * 1000 + j, q); standing.push(q);
  }
  const tall = stoodUp(T, standing, { at, toWay, toRiver, dx });
  const wet = new Set(); for (let k = 0; k < N * N; k++) { const x = mid(k % N), z = mid((k / N) | 0); if (x * T.sx < 0.4 || z * T.sz < 0.4) continue; const c = T.columnAt(x, z); if (!c) continue; const q = find(...spot(c.x, c.z)); if (q) { q.squares = (q.squares || 0) + 1; drawn[k] = min(q.y - 0.02, lowest(H, k) - 0.004); wet.add(k); } }
  const corner = (x, z) => { const a = round(x * 500), c = round(z * 500); return [x + 0.017 * (hash(a, c) - 0.5), z + 0.017 * (hash(c, a + 9) - 0.5)]; };
  const beside = (q) => { const o = q.j & 1; return [[q.i + o, q.j + 1], [q.i + o - 1, q.j + 1], [q.i - 1, q.j], [q.i + o - 1, q.j - 1], [q.i + o, q.j - 1], [q.i + 1, q.j]].map(([i, j]) => find(i, j)); };
  for (const q of standing) {
    const near = beside(q), corners = [0, 1, 2, 3, 4, 5].map((k) => { const a = (30 + 60 * k) * TAU / 360; return corner(q.x + cos(a) * HEX, q.z + sin(a) * HEX); });
    // how far down each side shows: to its neighbour's top, or into the ground
    const low = near.map((n, k) => { const [ax, az] = corners[k], [bx, bz] = corners[(k + 1) % 6], x = (ax + bx) / 2, z = (az + bz) / 2, X = x + (x - q.x) * 0.5, Z = z + (z - q.z) * 0.5, ground = min(at(ax, az), at(bx, bz), at(x, z), at(X, Z), at(x + (x - q.x), z + (z - q.z))) - 0.03, y = n ? n.y - 0.012 : ground; if (!n && q.o < 0.1) feet.push([ax, min(y, q.y - 0.014), az], [bx, min(y, q.y - 0.014), bz]); return q.y - y > (n ? 0.018 : 0) ? min(y, q.y - 0.014) : null; });
    const open = [0, 1, 2, 3, 4, 5].map((k) => clamp(1 - 4.5 * max(0, max(near[k]?.y ?? -9, near[(k + 5) % 6]?.y ?? -9) - q.y), 0.42, 1)), edge = near.some((n, k) => (n ? n.y : low[k]) < q.y - 0.1 && low[k] !== null), broke = edge && q.o < -0.02 && q.own > 0.86, far = q.o > 0.05;
    const away = near.reduce((v, n, k) => { if (!n || n.y < q.y - 0.12) { const a = (60 + 60 * k) * TAU / 360; v[0] += cos(a); v[1] += sin(a); } return v; }, [0, 0]), l = hypot(...away) || 1, out = (far && edge ? 0.03 + 0.05 * hash(q.i, q.j) : edge && q.own < 0.16 ? 0.014 : 0) * (l > 0.5 ? 1 : 0);
    const first = stair.ix.length; column(stair, q.x, q.z, corners, q.y, low, { own: q.own, open, plain: q.o > 0.2, film: q.wet < 0.02 ? 0 : smooth(0.35, 0.75, hash(q.i + 3, q.j)) * (0.6 + 0.4 * smooth(0.3, 0, q.wet)), dish: 0.0015 + 0.003 * hash(q.j, q.i), lean: [away[0] / l * out, away[1] / l * out], tilt: broke ? [away[0] / l * -0.16, away[1] / l * -0.16] : far ? [0.3 * (hash(q.i, q.j + 5) - 0.5), 0.3 * (hash(q.i + 5, q.j) - 0.5)] : [0, 0] });
    if (q.o < 0.1 || q.up > 0.5) stair.hard(first, q.up > 0.5 ? 'face' : 'block');
    if (q.tall) { for (let i = first; i < stair.ix.length; i++) (stair.throws ||= []).push(stair.ix[i]); rooted.push({ x: q.x, z: q.z, r: HEX, tall: 0 }); }
  }

  // --- a face of the old stone, hung along a line: [{ x, z, nx, nz, s, top, foot, back }] (`back`: rows behind its edge, [how far, how high]); shape(p, y): how far out of the line it stands there; kind(p, y)
  const face = (pile, line, { rows, shape, kind, shows = 0.03 }) => {
    const W = line.length, Q = rows.length, O = new Float32Array(W * Q), Y = new Float32Array(W * Q), from = pile.n, most = line.reduce((n, p) => max(n, p.back.length), 0), first = pile.ix.length;
    for (let r = 0; r < Q; r++) line.forEach((p, i) => { const k = r * W + i, y = Y[k] = clamp(rows[r], min(p.foot, p.top), p.top); O[k] = shape(p, y) - (p.top - y < 0.004 ? 0.012 : 0); });
    for (let r = 0; r < Q; r++) line.forEach((p, i) => {
      const k = r * W + i, y = Y[k], o = O[k]; let sum = 0, n = 0; for (let a = -3; a <= 3; a++) for (let c = -2; c <= 3; c++) { const I = clamp(i + a, 0, W - 1), J = clamp(r + c, 0, Q - 1); sum += O[J * W + I]; n++; }
      pile.put(p.x + p.nx * o, y, p.z + p.nz * o, p.nx, 0, p.nz, kind(p, y), 0, clamp(1 - 11 * max(0, sum / n - o), 0.3, 1) * mix(0.5, 1, smooth(0, 0.13, y - p.ground)));
      pile.look[from + k] = [p.x + p.nx * 0.09, p.z + p.nz * 0.09];
    });
    for (let q = 0; q < most; q++) line.forEach((p, i) => { const [far, y] = p.back[q], o = O[(Q - 1) * W + i] - far; pile.put(p.x + p.nx * o, y, p.z + p.nz * o, 0, 1, 0, kind(p, y), 0, 1); });
    const { at: A } = pile, hid = (k) => A[k * 3 + 1] < at(A[k * 3], A[k * 3 + 2]) - shows && A[k * 3 + 1] < drawnAt(A[k * 3], A[k * 3 + 2]) - shows;
    pile.weave(from, Q + most, W, false, (k) => { const i = (k - from) % W, r = ((k - from) / W) | 0; return r < Q ? [line[i].nx, 0, line[i].nz] : [0, 1, 0]; }, (a, c, d, e) => (abs(A[a * 3 + 1] - A[d * 3 + 1]) < 1e-5 && abs(A[c * 3 + 1] - A[e * 3 + 1]) < 1e-5 && a - from < (Q - 1) * W) || (hid(a) && hid(c) && hid(d) && hid(e)));
    return first;
  };
  const drawnAt = (x, z) => drawn[clamp(Math.floor((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.floor((x + HALF) / CELL), 0, N - 1)];
  // the heights a face has corners at: just under and just over every join of two beds between here and there, and the middles of the thick ones
  const rowsOf = (lo, hi, thick = 0.05, gap = 0.008) => { const out = [lo]; for (const q of beds.beds) { if (q.y1 < lo || q.y0 > hi) continue; for (const y of q.y1 - q.y0 > thick ? [q.y0 + 0.005, (q.y0 + q.y1) / 2, q.y1 - 0.005] : [q.y0 + 0.005, q.y1 - 0.005]) if (y > out[out.length - 1] + gap && y < hi - gap) out.push(y); } out.push(hi); return out; };
  // holes big enough to have a shape of their own: rows of them in the soft beds. How deep it is here (m)
  const holes = (s, y, much, own) => { const cs = 0.105, cy = 0.072, I = Math.floor(s / cs), J = Math.floor(y / cy); let deep = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const i = I + p, j = J + q, h = hash(i + own, j * 3.1), cx = (i + 0.25 + 0.5 * hash(j, i + own)) * cs, yy = (j + 0.25 + 0.5 * hash(i, j + 5.5 + own)) * cy, r = (0.35 + 0.75 * hash(i + 2.2, j + own)) * 0.046; if (h > much * (1.25 - beds.hard(yy)) * (0.35 + 1.5 * smooth(-0.15, 0.25, wild(cx / 0.5 + own, yy / 0.4)))) continue; const e = ((s - cx) / r) ** 2 + ((y - yy) / (r * 0.78)) ** 2; if (e < 1) deep = max(deep, r * 0.95 * (1 - e) ** 0.6); } return deep; };

  // --- the Comb. Where the edge of its high ground is steep a face hangs before it; where the wind has laid sand against it, or the trail comes up, the stone goes under
  const C = tops.find((t) => t.make === 'comb'), F = new Float32Array(N * N).fill(1);
  for (let k = 0; k < N * N; k++) { const x = mid(k % N), z = mid((k / N) | 0), o = over(x, z); if (x * C.sx < 0.3 || z * C.sz < 0.3 || o > HALF - PLAY - 0.06) continue; const d = C.out(x, z) - 0.1; F[k] = o <= 0 ? d : mix(d, max(d, (C.y - 0.17 - H[k]) * 0.4), smooth(0, 0.06, o)); }
  const inC = land.read(F), round_ = edgeOf(F), far = round_.reduce((q, p, i) => (p[0] * C.sx + p[1] * C.sz > round_[q][0] * C.sx + round_[q][1] * C.sz ? i : q), 0), turned = [...round_.slice(far), ...round_.slice(0, far)], cut = (step) => along(turned, (x, z) => (over(x, z) > 0.25 ? 0.085 : step), inC), edge = cut(max(0.03, 0.03 * cut(0.03).filter((p) => over(p.x, p.z) < 0.25).length / 100));      // (a long edge is cut coarser, so that it costs no more)
  for (const p of edge) {
    const g = (d) => at(p.x + p.nx * d, p.z + p.nz * d), top = max(g(-0.1), g(-0.14)), bare = smooth(0.05, 0.15, top - g(0.05)); p.ground = min(g(0.05), g(0.1)); p.foot = max(-0.07, min(p.ground, g(0.16)) - 0.045); p.bare = bare; p.o = over(p.x, p.z); p.falls = Array.from({ length: 11 }, (_, q) => g(q * 0.02));
    p.top = mix(min(g(0), g(0.05)) - 0.035, top + 0.002, bare); p.back = [0.035, 0.09, 0.17].map((d, q) => [d, mix(g(-d) - 0.04, (q < 2 ? max(g(-d), top) : g(-d)) + [0.003, 0.003, -0.012][q], bare)]);      // (level with its lip as far back as the ground is high: the step down is the face's)
  }
  for (let k = 0; k < N * N; k++) if (F[k] > -0.08 && F[k] < 0.12 && land.slope(mid(k % N), mid((k / N) | 0), 0.05) > 1.7) drawn[k] = min(drawn[k], lowest(H, k) + 0.002);
  const reach = (p, y) => { let d = 0; for (let i = max(0, p.i - 1); i <= min(edge.length - 1, p.i + 1); i++) { const f = edge[i].falls; let q = 0; while (q < 11 && f[q] > y) q++; d = max(d, q > 8 ? 0 : q * 0.02); } return d; };      // (how far out of the line the ground is still as high as y: past 16 cm it is sand laid against the rock)
  edge.forEach((p, i) => { p.i = i; });
  const worn = (p, y, much) => 0.036 * (beds.hard(y) - 0.5) * (0.5 + 0.9 * smooth(-0.3, 0.3, wild2(p.s / 0.5 + 20, y / 0.3))) + 0.05 * wild(p.s / 0.42, y / 0.5) + 0.022 * wild2(p.s / 0.12, y / 0.16) - 0.045 * smooth(0.1, 0.0, y - p.ground) * much;
  // (what looks out to sea is seen from afar, if at all: it is cut coarser)
  const lengths = (line, is) => line.reduce((l, p, i) => { if (is(p)) { if (!i || !is(line[i - 1])) l.push([]); l[l.length - 1].push(p); } return l; }, []).filter((l) => l.length > 2), rowsFor = (l, ...how) => rowsOf(l.reduce((q, p) => min(q, p.foot), 9), l.reduce((q, p) => max(q, p.top), -9), ...how);
  for (const [is, ...how] of [[(p) => p.o <= 0.25, 0.05, 0.02], [(p) => p.o >= 0.2, 9, 0.06]]) for (const l of lengths(edge, is)) comb.hard(face(comb, l, { rows: rowsFor(l, ...how), shape: (p, y) => max(reach(p, y), (0.025 + worn(p, y, 1) - (p.o < 0.2 ? holes(p.s, y, 0.85, 0.3) : 0)) * (0.35 + 0.65 * p.bare)), kind: () => STONE }), 'face');

  // its arch: a rib of the headland the sea has eaten through, from the edge out to a foot of its own. Where the ground before the face is low, dry and level, off the trail
  let best = null, good = -9; const tidy = (x, z, r) => hypot(start.x - x, start.z - z) > 0.55 + r && toWay(x, z) > r + 0.33 && !rooted.some((p) => hypot(p.x - x, p.z - z) < p.r + r) && toRiver(x, z)[0] > r + 0.1;
  edge.forEach((p, i) => {
    if (p.o > -0.3 || p.bare < 0.9) return;
    for (const L of [0.56, 0.62]) { const fx = p.x + p.nx * L, fz = p.z + p.nz * L, hx = p.x + p.nx * 0.27, hz = p.z + p.nz * 0.27; if (over(fx, fz) > -0.06 || over(hx, hz) > -0.16) continue; const y = at(fx, fz), Y = at(hx, hz), room = p.top - max(y, Y); if (room < 0.4 || y < -0.05 || land.slope(hx, hz, 0.08) > 0.5 || toWay(hx, hz) < 0.3 || !tidy(fx, fz, 0.14)) continue; const s = room - abs(y - Y) - 0.35 * hypot(hx, hz) + 0.3 * L + (Y < 0.004 ? -0.3 : 0); if (s > good) { good = s; best = { p, L, i, fx, fz, hx, hz, y, Y }; } }
  });
  let arch = null;
  if (best) {
    // (a wall of the headland, square on top, with a hole through it: `I` runs round the hole, `O` round the outside, and between them it is as thick as it is)
    const { p, L } = best, sx = -p.nz, sz = p.nx, K = 27, M = 16, from_ = comb.n, first = comb.ix.length, lo = Array.from({ length: 8 }, (_, a) => at(best.fx + 0.16 * cos(a), best.fz + 0.16 * sin(a))).reduce((a, c) => min(a, c), best.y) - 0.05, off = R(-0.04, 0.04), sag = R(0.03, 0.06), roof = p.top - R(0.13, 0.16); comb.clear = 1;
    for (let k = 0; k < K; k++) {
      const u = k / (K - 1), f_ = smooth(0, 1, u) * TAU / 4, s_ = sin(f_), c_ = max(0, cos(f_)), Ih = (L - 0.085) * s_ ** 0.8, Iy = lo + (roof - lo) * c_ ** 0.55, Oh = (L + 0.075 + 0.02 * wild(u * 5, 3)) * s_ ** 0.42, Oy = lo + (p.top - 0.004 - sag * smooth(0.15, 0.75, Oh / L) + 0.016 * wild(Oh / 0.13, 8) - lo) * c_ ** 0.3, in_ = 0.13 * (1 - u) ** 6;
      const thick = (mix(0.115, 0.074, smooth(0, 0.35, u)) + 0.05 * smooth(0.8, 1, u)) * (1 + 0.25 * wild(u * 4, 1));
      for (let i = 0; i < M; i++) {
        const a = (i + 0.5) / M * TAU, c = cos(a), d = sin(a), q = 1 / (abs(c) ** 4 + abs(d) ** 4) ** 0.25, S = c * q, U = d * q, y0 = mix(Iy, Oy, (U + 1) / 2), soft = beds.hard(y0) - 0.5, bite = 0.024 * soft * (0.4 + smooth(0.1, 0.5, abs(S))) + 0.022 * wild(u * 5 + 9, a * 0.8 + 3) + 0.01 * wild2(u * 13, a * 2) - 0.8 * holes(Ih + a * 0.05, y0 + S * 0.03, 0.6, 7.7) * smooth(0.5, 0.9, abs(S)), l = hypot(Oh - Ih, Oy - Iy) || 1, w = (U + 1) / 2 + U * q * bite / l;
        const h = mix(Ih, Oh, w) - in_, side = S * (thick + bite) + off * sin(u * 3.1); comb.put(p.x + p.nx * h + sx * side, mix(Iy, Oy, w), p.z + p.nz * h + sz * side, 0, 1, 0, STONE, 0, clamp((0.66 + 0.34 * d) * mix(0.5, 1, smooth(0, 0.12, y0 - best.y)) + 7 * min(0, bite), 0.22, 1));
      }
      if (k === 9) ctx.perches.push({ x: p.x + p.nx * Oh * 0.8, y: Oy, z: p.z + p.nz * Oh * 0.8 });
    }
    const A = comb.at; comb.weave(from_, K, M, true, (k) => { const s = (((k - from_) / M) | 0) * M + from_; let x = 0, y = 0, z = 0; for (let i = 0; i < M; i++) { x += A[(s + i) * 3] / M; y += A[(s + i) * 3 + 1] / M; z += A[(s + i) * 3 + 2] / M; } return [A[k * 3] - x, A[k * 3 + 1] - y, A[k * 3 + 2] - z]; });
    comb.hard(first, 'arch'); comb.clear = 0; rooted.push({ x: best.fx, z: best.fz, r: 0.15 }); arch = { x: best.hx, z: best.hz, nx: p.nx, nz: p.nz, foot: { x: best.fx, z: best.fz }, y: best.Y };
  }

  // and up on top the last of a higher bed: a low wall along the seaward side, with an eye worn through one end, and along its foot the row of holes the wind plays. What fights here lives
  // before it (broodkeeper.js). It goes where the ground is level all along it, and level a good way before it. `pipes`: x, z, y its middle, ox, oz the way out to sea, along(t) a place t m along it,
  // the holes and the eye
  const pipes = (() => {
    const own = rng(ctx.seed + 64), LONG = 0.86, BOW = 0.17, FAT = 0.075; let at_ = null, good = -9;
    for (let turn = -0.6; turn < 0.61; turn += 0.1) for (let d = 0.4; d < 1; d += 0.05) for (const to of [0, -0.15, 0.15]) {
      const a = atan2(C.sx, C.sz) + turn, ox = sin(a), oz = cos(a), x = C.x + ox * d + oz * to, z = C.z + oz * d - ox * to; let off = 0, room = 0;
      for (let t = -1; t <= 1; t += 0.125) for (const q of [-0.1, 0.02]) { const o = q - BOW * t * t; off = max(off, over(x + ox * o + oz * t * LONG, z + oz * o - ox * t * LONG) + 0.13); off = max(off, abs(at(x + ox * o + oz * t * LONG, z + oz * o - ox * t * LONG) - C.y)); }
      for (const t of [-0.6, 0, 0.6]) for (let q = 0.1; q < 1.5 && abs(at(x - ox * q + oz * t, z - oz * q - ox * t) - C.y) < 0.06; q += 0.1) room += 0.1;
      const s = 0.25 * room + 0.4 * d - 9 * max(0, off - 0.025) - 0.12 * abs(turn) - 0.2 * abs(to); if (s > good) { good = s; at_ = { x, z, ox, oz }; }
    }
    const { x, z, ox, oz } = at_, side = own() < 0.5 ? -1 : 1, along = (t, q = 0) => { const o = q - BOW * (t / LONG) ** 2; return { x: x + ox * o + oz * t, z: z + oz * o - ox * t }; }, EYE = -0.5 * side, HIGH = 0.5, HALF_ = 0.235;
    const holes = [-0.12, 0.13, 0.38, 0.63].map((t) => { const p = along(t * side, -FAT), o = 2 * BOW * t * side / LONG ** 2, l = hypot(1, o); return { t: t * side, x: p.x, z: p.z, y: at(p.x, p.z) + 0.075, nx: -(ox + oz * o) / l, nz: -(oz - ox * o) / l }; });
    comb.clear = 1;
    // the wall: a loop of corners round it, foot to foot over the top, every few cm along. Worn by its beds as the face below is; the four holes go well into it
    const first = comb.ix.length, from_ = comb.n, M = 12, a0 = EYE * side + HALF_ - 0.005, K = 34, ring = [[-1, -0.1], [-1, 0.12], [-1, 0.2], [-1, 0.29], [-1, 0.4], [-1, 0.52], [-1, 0.66], [-0.95, 0.85], [-0.6, 1], [0.6, 1], [1, 0.75], [1, -0.1]];
    for (let k = 0; k < K; k++) {
      const u = k / (K - 1), t = mix(a0, LONG, u), end = smooth(1, 0.9, u), tall = (0.255 + 0.055 * wild(t / 0.3 + 3, 5.5) + 0.03 * wild2(t / 0.09, 2.2) + 0.10 * smooth(0.4, 0, u) - 0.07 * smooth(0.6, 1, u)) * mix(0.45, 1, end), P = along(t * side), foot = at(P.x, P.z);
      ring.forEach(([s, h], i) => {
        const y = foot + tall * h, in_ = holes.reduce((d, q) => { const e = ((t * side - q.t) / 0.075) ** 2 + ((y - foot - 0.078) / 0.066) ** 2; return e < 1 ? max(d, 0.115 * (1 - e) ** 0.4) : d; }, 0) * (s < 0 ? 1 : 0), w = FAT * mix(0.4, 1, end) * (1 - 0.35 * max(0, h)) + 0.03 * (beds.hard(y) - 0.5) + 0.03 * wild(t / 0.2 + s * 9, y / 0.2) + 0.012 * wild2(t / 0.05, y / 0.06) + 0.02 * smooth(0.12, 0, h), p = along(t * side, s * max(0.02, w) + in_);
        comb.put(p.x, y, p.z, 0, 1, 0, STONE, 0, clamp(mix(0.55, 1, smooth(0, 0.3, h)) - 11 * in_, 0.04, 1));
      });
    }
    { const A = comb.at; comb.weave(from_, K, M, false, (k) => { const i = (k - from_) % M, s = (((k - from_) / M) | 0) * M + from_, x = (A[s * 3] + A[(s + M - 1) * 3]) / 2, z = (A[s * 3 + 2] + A[(s + M - 1) * 3 + 2]) / 2; return i > 6 && i < 10 ? [0, 1, 0] : [A[k * 3] - x, 0, A[k * 3 + 2] - z]; }); }
    comb.hard(first, 'block');
    // its eye: as the arch below, square on top, but it stands on both its feet
    const first2 = comb.ix.length, from2 = comb.n, K2 = 21, M2 = 10, mid_ = along(EYE), y0 = at(mid_.x, mid_.z), slope_ = 2 * BOW * EYE / LONG ** 2, sl = hypot(1, slope_), tx = (oz - ox * slope_) / sl, tz = (-ox - oz * slope_) / sl, nx = -tz, nz = tx;
    for (let k = 0; k < K2; k++) {
      const u = k / (K2 - 1), f = Math.PI * u, c = -cos(f), s = max(0, sin(f)), I = [Math.sign(c) * abs(c) ** 0.7 * (HALF_ - 0.055), s ** 0.6 * (HIGH - 0.09) - 0.05], O = [Math.sign(c) * abs(c) ** 0.42 * (HALF_ + 0.045 + 0.02 * wild(u * 5, 31)), s ** 0.32 * (HIGH + 0.02 * wild(u * 6, 37)) - 0.06], thick = 0.052 + 0.03 * abs(c) ** 3;
      for (let i = 0; i < M2; i++) { const a = (i + 0.5) / M2 * TAU, e = cos(a), d = sin(a), q = 1 / (abs(e) ** 4 + abs(d) ** 4) ** 0.25, w = (d * q + 1) / 2, y = y0 + mix(I[1], O[1], w), t = mix(I[0], O[0], w), bite = 0.02 * (beds.hard(y) - 0.5) + 0.02 * wild(u * 6 + 19, a * 0.8 + 13), o = e * q * (thick + bite) + 0.02 * sin(u * 4 + 1); comb.put(mid_.x + tx * t + nx * o, y, mid_.z + tz * t + nz * o, 0, 1, 0, STONE, 0, clamp((0.66 + 0.34 * d) * mix(0.5, 1, smooth(0, 0.12, y - y0)) + 6 * min(0, bite), 0.25, 1)); }
    }
    { const A = comb.at; comb.weave(from2, K2, M2, true, (k) => { const s = (((k - from2) / M2) | 0) * M2 + from2; let x = 0, y = 0, z = 0; for (let i = 0; i < M2; i++) { x += A[(s + i) * 3] / M2; y += A[(s + i) * 3 + 1] / M2; z += A[(s + i) * 3 + 2] / M2; } return [A[k * 3] - x, A[k * 3 + 1] - y, A[k * 3 + 2] - z]; }); }
    comb.hard(first2, 'arch'); comb.clear = 0;
    for (let t = -LONG; t <= LONG; t += 0.12) { const p = along(t); rooted.push({ x: p.x, z: p.z, r: 0.1 }); }
    { const p = along(0.75 * side); ctx.perches.push({ x: p.x, y: at(p.x, p.z) + 0.24, z: p.z }); }
    return { x, z, y: C.y, ox, oz, side, along, holes, eye: { x: mid_.x, z: mid_.z, y: y0, high: HIGH - 0.09, half: HALF_ - 0.055, tx, tz, nx: Math.sign(nx * ox + nz * oz) * nx, nz: Math.sign(nx * ox + nz * oz) * nz }, long: LONG, fat: FAT };
  })();

  // --- the old cliff: along the landward side, and on past the corner the jelly comes in by, into the sea. It stands higher than the ground behind it, in two steps, with gullies down it
  const side = []; for (let v = -2.6; v < HALF - 0.05; v += 0.03) side.push(put(PLAY + 0.075, v));
  const uv = (x, z) => [x * m[0] + z * m[1], x * b[0] + z * b[1]], behind = standing.filter((q) => q.up > 0.5), kept = along(side, () => 0.066, (x, z) => (over(x, z) > 0.075 ? -1 : 1)).filter((p) => land.wall(p.x, p.z) > 0.04 && behind.filter((q) => hypot(q.x - p.x, q.z - p.z) < 0.24).length < 4);
  for (const p of kept) {
    const g = (d) => at(p.x + p.nx * d, p.z + p.nz * d), [u, v] = uv(p.x, p.z), up = land.wall(p.x - p.nx * 0.1, p.z - p.nz * 0.1); p.v = v; p.u = u; p.in = max(0.26 * smooth(0.36, 0.14, behind.reduce((d, q) => min(d, hypot(q.x - p.x, q.z - p.z)), 9)), 0.2 * smooth(0.5, 0.12, up));      // (it goes in behind the columns; and where the cliff runs out, into the ground)
   
    p.gully = smooth(0.12, 0.34, wild2(p.s / 0.42 + 50, 3.3)) * smooth(0.2, 0.6, up); p.ground = max(-0.05, g(0.1)); p.foot = p.ground - 0.05; p.edge = g(-0.34); p.top = p.edge + (0.1 + 0.2 * smooth(-0.35, 0.35, wild(p.s / 0.8 + 11, 7.7)) - 0.1 * p.gully) * up; p.salty = 0.92 * smooth(1.2, 2.9, v); const q = beds.at(p.top); p.top = mix(p.top - q.y0 < q.y1 - p.top ? q.y0 : q.y1, p.top, max(p.salty, 1 - up));
    p.back = [[0.05, p.top - 0.006], [0.15, mix(p.top, g(-0.42), 0.3)], [0.33, g(-0.48) - 0.02]];
  }
  for (let k = 0; k < N * N; k++) { const x = mid(k % N), z = mid((k / N) | 0), o = over(x, z); if (o <= 0 || o > 0.34 || wet.has(k) || land.wall(x, z) < 0.05) continue; if (kept.some((p) => hypot(p.x - x, p.z - z) < 0.31)) drawn[k] = min(drawn[k], mix(H[k], at(clamp(x, -PLAY + 0.03, PLAY - 0.03), clamp(z, -PLAY + 0.03, PLAY - 0.03)), smooth(0.2, 0.55, land.wall(x, z)))); }
  const drapes = (p, y) => 0.03 * abs(sin(p.s * 23 + 3 * wild(p.s / 0.3, 4))) * (0.4 + smooth(-0.2, 0.3, wild2(p.s / 0.25, y / 0.7))) + 0.05 * wild(p.s / 0.3 + 5, y / 0.6), crusted = (p, y) => clamp(p.salty * 1.25 + 0.5 * wild(p.s / 0.35 + 3, y / 0.5) * (1 - abs(2 * p.salty - 1)) + 0.45 * ((y - p.ground) / 0.6 - 0.5) * (1 - p.salty), 0, 0.9);
  cliff.hard(face(cliff, kept, { rows: rowsFor(kept, 9, 0.027), kind: (p, y) => STONE + crusted(p, y), shape: (p, y) => { const k = crusted(p, y), t = (y - p.ground) / max(0.2, p.top - p.ground), step = p.ground + 0.34 + 0.1 * wild2(p.s / 0.7 + 31, 1.1); return min(0.055, mix(0.01 + 1.25 * worn(p, y, 1) - 0.8 * holes(p.s, y, 0.6, 3.1), 0.005 + drapes(p, y), 0.3 * k) - 0.2 * p.gully * smooth(0.0, 0.45, t) - 0.075 * smooth(step - 0.012, step + 0.02, y) - 0.05 * smooth(0.75, 1, t)) - p.in; } }), 'face');

  // --- what has come down: blocks at the foot of both, sunk into the sand, each lying as it fell
  const blocks = []; let grownOn = cliff; const fall = (x, z, r, turn) => {
    if (over(x, z) > -r * 0.3 || !tidy(x, z, r * 1.25) || blocks.some((q) => hypot(q.x - x, q.z - z) < (q.r + r) * 1.05) || (arch && hypot(arch.x - x, arch.z - z) < 0.3 + r)) return false; const y = at(x, z); if (land.slope(x, z, 0.06) > 0.7) return false;
    const s = [r * R(0.8, 1.1), r * R(0.5, 0.75), r * R(0.75, 1)], first = grownOn.ix.length, rests = y + s[1] * R(0.15, 0.55); grownOn.clear = s[1] > 0.07 ? 1 : 0;
    const lump = crag(grownOn, { x, y: rests, z, s, lie: [turn, R(-0.4, 0.4), R(-0.4, 0.4)], kind: STONE, random, cuts: 6, rows: 8, sides: 12, square: 5.5, rough: 0.12, fine: 0.2, wild, beds, sink: y }); grownOn.hard(first); grownOn.clear = 0; let low = 9; for (let k = lump; k < grownOn.n; k++) low = min(low, grownOn.at[k * 3 + 1]); blocks.push({ x, z, r, y, low, top: rests + s[1] * 0.9 }); rooted.push({ x, z, r: r * 1.05 }); return true;
  };
  const drop = (line, tries, most, wide) => { for (let t = 0, n = 0; t < tries && n < most; t++) { const p = line[(random() * line.length) | 0], r = R(...wide) * (t % 3 ? 0.7 : 1), d = 0.1 + r * R(0.6, 1.6); if (p.top - p.ground < 0.28 || (p.salty || 0) > 0.6) continue; if (fall(p.x + p.nx * d, p.z + p.nz * d, r, R(0, TAU))) { n++; if (random() < 0.6) { const a = R(0, TAU); fall(p.x + p.nx * d + cos(a) * r * 1.7, p.z + p.nz * d + sin(a) * r * 1.7, r * R(0.35, 0.55), a); } } } };
  drop(kept, 90, 5, [0.07, 0.13]); grownOn = comb; drop(edge, 90, 4, [0.055, 0.1]);

  // --- the teeth: where the Stair is near, stumps of its columns; further off, crags with a groove worn round them where the sea stands
  for (const t of land.teeth) {
    const near = hypot(t.x - T.x, t.z - T.z) < 2.5 && t.own < 0.8, tall = max(t.y, 0.02);
    if (near) {
      const r = clamp(t.r * 0.66, 0.055, 0.09), DX = r * sqrt(3), DZ = r * 1.5, all = []; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const X = (i + (j & 1) * 0.5) * DX, Z = j * DZ, d = hypot(X, Z) / t.r; if (d < 1.0 + 0.25 * hash(i + t.a, j)) all.push([t.x + X * cos(t.a) - Z * sin(t.a), t.z + X * sin(t.a) + Z * cos(t.a), tall * (1.15 - 0.75 * d * d) + 0.07 * (hash(j + t.a, i) - 0.5), hash(i, j + t.a)]); }
      for (const [x, z, y, own] of all) { const corners = [0, 1, 2, 3, 4, 5].map((k) => { const a = (30 + 60 * k) * TAU / 360 + t.a; return [x + cos(a) * r, z + sin(a) * r]; }); column(teeth, x, z, corners, max(0.004, y), Array(6).fill(-0.13), { own, open: Array(6).fill(1), film: 0.3, tilt: [0.5 * (hash(own, 3) - 0.5), 0.5 * (hash(own, 8) - 0.5)] }); }
    } else crag(teeth, { x: t.x, y: tall * 0.25 - 0.05, z: t.z, s: [t.r * R(0.95, 1.2), tall * 0.95 + 0.07, t.r * R(0.8, 1.05)], lie: [t.a, R(-0.15, 0.15), R(-0.15, 0.15)], kind: BLACK, random, cuts: 11, rows: over(t.x, t.z) > 0.4 ? 6 : 8, sides: over(t.x, t.z) > 0.4 ? 8 : 11, rough: 0.2, fine: 0.3, flatly: 0.7, square: 2.15, wild, notch: 0.015 });
    if (tall > 0.07) ctx.perches.push({ x: t.x, y: tall, z: t.z });
  }

  // --- the last of the salt: a few plates of it in twos and threes by the foot of the cliff, tipped, more than half of each under the sand
  for (let t = 0, groups = 0; t < 300 && groups < 4; t++) { const [cx, cz] = put(PLAY - R(0.22, 0.6), R(0.9, 3.4)), was = crust.n; for (let i = 0; i < 4; i++) {
    const x = cx + (i ? R(-0.22, 0.22) : 0), z = cz + (i ? R(-0.22, 0.22) : 0), r = R(0.05, 0.085) * (i ? 0.75 : 1.25); if (over(x, z) > -0.1 || !tidy(x, z, r) || rooted.some((q) => hypot(q.x - x, q.z - z) < q.r + r * 0.7) || land.slope(x, z, 0.05) > 0.7) { if (i) continue; break; }
    const sides = 7 + (random() * 4 | 0), thick = R(0.012, 0.024), tip = R(0.12, 0.45), y = at(x, z) - tip * r * R(0, 0.35) - thick * 0.3, way = R(0, TAU), turn = R(0, TAU), own = random(), rim = Array.from({ length: sides }, (_, k) => { const a = turn + (k + R(-0.35, 0.35)) / sides * TAU, q = r * R(0.68, 1.12); return [cos(a) * q, sin(a) * q]; }), Y = (X, Z) => y + 0.004 + tip * (X * cos(way) + Z * sin(way)) + thick * 0.25, first = crust.ix.length, nx = -tip * cos(way), nz = -tip * sin(way), under = (X, Y_, Z) => smooth(0.022, 0, Y_ - at(X, Z));      // (under: how much sand has blown over it there, handed on as `worn`)
    const mid_ = crust.put(x, Y(0, 0), z, nx, 1, nz, SALT, own, 1, 0, under(x, Y(0, 0), z)), ring = (q, down, w, o) => rim.map(([X, Z]) => crust.put(x + X * q, Y(X * q, Z * q) - down, z + Z * q, nx + X / r * w, 1 - w * 0.6, nz + Z / r * w, SALT, own, o, 0, under(x + X * q, Y(X * q, Z * q) - down, z + Z * q))), a = ring(0.86, 0, 0.1, 1), c = ring(1, 0.005, 0.8, 0.9), d = ring(0.97, thick + 0.02, 0.95, 0.4);
    for (let k = 0; k < sides; k++) { const q = (k + 1) % sides; crust.ix.push(mid_, a[q], a[k], a[k], a[q], c[k], c[k], a[q], c[q], c[k], c[q], d[k], d[k], c[q], d[q]); }
    crust.hard(first); rooted.push({ x, z, r });
  } if (crust.n > was) groups++; }

  // --- all that, lit (whether the low light gets to a corner, over the land as it stands), and put up
  const flat = hypot(from.x, from.z), lx = from.x / flat, lz = from.z / flat, rise = from.y / flat;
  for (const { at: A, nor, lit, n, look } of [stair, comb, cliff, teeth, crust]) for (let k = 0; k < n; k++) { if (nor[k * 3] * from.x + nor[k * 3 + 1] * from.y + nor[k * 3 + 2] * from.z < -0.25) { lit[k * 4] = 0.3; continue; } const [x, z] = look[k] || [A[k * 3] + nor[k * 3] * 0.03, A[k * 3 + 2] + nor[k * 3 + 2] * 0.03], y = A[k * 3 + 1] + 0.012; let shut = 0;      // (`look`: a hollow in a face lies inside the land as the map has it, so it is looked at from before the face)
    for (let s = 0.07; s < 1.7; s *= 1.45) shut = max(shut, (at(x + lx * s, z + lz * s) - y - rise * s) / (0.02 + 0.07 * s)); lit[k * 4] = 1 - smooth(-0.3, 0.9, shut); }
  const map = new THREE.DataTexture(drawn, N, N, THREE.RedFormat, THREE.FloatType); map.needsUpdate = true;
  Object.assign(uniforms, { uDrawn: { value: map }, uBeds: { value: beds.picture }, uPits: { value: pitsPicture(rng(ctx.seed + 63)) } });
  const material = new THREE.ShaderMaterial({ name: 'coast rock', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms }), unseen = new THREE.MeshBasicMaterial({ visible: false }), solids = [], f = (a, n) => new THREE.Float32BufferAttribute(a, n);
  const add = (g, name, mat) => { const o = new THREE.Mesh(g, mat); o.name = name; o.userData.noCollide = o.userData.noCameraFade = true; root.add(o); return o; };
  const seen = [[stair, 'the Black Stair'], [comb, 'the Comb'], [cliff, 'the old cliff'], [teeth, 'black teeth'], [crust, 'the last salt']].map(([p, name]) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', f(p.at, 3)); g.setAttribute('normal', f(p.nor, 3)); g.setAttribute('aOn', f(p.on, 3)); g.setAttribute('aRock', f(p.rock, 4)); g.setAttribute('aLit', f(p.lit, 4)); g.setIndex(p.ix);
    for (const [how, ix] of Object.entries(p.solid)) { const h = new THREE.BufferGeometry(); h.setAttribute('position', g.attributes.position); h.setIndex(ix); const o = add(h, name, unseen); o.userData.noCameraFade = false; o.userData.crawl = how !== 'arch'; o.userData.structural = how === 'face'; solids.push(o); }      // (where the camera goes through it, what is in the way thins out: CLEAR)
    return add(g, name, material);
  });

  return {
    solids, seen, arch, pipes, blocks, columns: standing.filter((q) => !q.tall), tall, feet,      // (tall: the columns that stand up out of the Stair's top, `y` their tops; feet: the lowest corners of the columns, [x, y, z]: for the stories, as the rest of this line)
    // what stands clear of the land throws its shadow away from the low light (the land's own is there already), and it is dark at its foot
    shade(q, px, m_) {
      const c = document.createElement('canvas'), n = q.canvas.width;
      // A broad penumbra even on phones without canvas blur. Keep the foot dabs at full resolution.
      c.width = c.height = Math.ceil(n / 4);
      const e = c.getContext('2d'); e.scale(c.width / n, c.height / n);
      const throw_ = (p, ix) => { for (let t = 0; t < ix.length; t += 3) { for (let k = 0; k < 3; k++) { const o = ix[t + k] * 3, x = p.at[o], z = p.at[o + 2], s = min(1.1, max(0, p.at[o + 1] - at(x, z)) / rise); e[k ? 'lineTo' : 'moveTo'](px(x - lx * s), px(z - lz * s)); } e.closePath(); } };
      e.fillStyle = 'rgb(0,150,0)'; e.beginPath(); throw_(comb, comb.solid.arch || []); e.fill(); e.beginPath(); for (const p of [cliff, comb, crust]) throw_(p, p.solid.block || []); throw_(stair, stair.throws || []); e.fill();
      q.save(); q.filter = `blur(${0.032 * m_}px)`; q.imageSmoothingEnabled = true; q.drawImage(c, 0, 0, n, n); q.restore();
      for (const p of [...blocks, ...tall.map((q) => ({ ...q, r: HEX * 0.8 })), ...(arch ? [{ ...arch.foot, r: 0.12 }] : [])]) { const r = p.r * 1.9 * m_, g = q.createRadialGradient(px(p.x), px(p.z), r * 0.3, px(p.x), px(p.z), r); g.addColorStop(0, 'rgb(0,120,0)'); g.addColorStop(1, 'rgb(0,0,0)'); q.fillStyle = g; q.fillRect(px(p.x) - r, px(p.z) - r, 2 * r, 2 * r); }
    },
  };
}

const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aOn; attribute vec4 aRock, aLit; varying vec3 vAt, vN, vOn; varying vec4 vRock, vLit;
void main() {
  vAt = position; vN = normal; vOn = aOn; vRock = aRock; vLit = aLit;
  vec4 mvPosition = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
// what stands clear of the land and between the camera and the jelly thins out, dot by dot (shore-salts.js does so too)
const CLEAR = /* glsl */`
if (vLit.y > 0.5) { vec3 to = uJ + vec3(0.0, 0.05, 0.0) - cameraPosition, from = vAt - cameraPosition; float t = clamp(dot(from, to) / dot(to, to), 0.0, 1.0);
  float thin = max(smoothstep(0.17, 0.07, distance(from, to * t)) * step(t, 0.93), smoothstep(0.4, 0.22, length(from))); ivec2 c = ivec2(gl_FragCoord.xy) & 1;
  if (thin * 0.9 > (float(c.x ^ c.y) * 2.0 + float(c.y) + 0.5) * 0.25) discard; }`;
const FRAGMENT = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${SKY}
${SWELL}
${ROCK}
uniform vec3 uSandB; varying vec3 vAt, vN, vOn; varying vec4 vRock, vLit;
void main() {
  ${CLEAR}
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vAt, n0 = normalize(vN), n = n0, w = facesOf(n0), col; float far = length(eye), px = max(length(dFdx(vOn)), length(dFdy(vOn))), h = vAt.y, open_ = vRock.z, gloss = 0.12, film = 0.0; vec3 v = eye / far; gritFrom(vOn, far);
  vec4 b = texture2D(uNoise, vAt.xz * 2.3 + vAt.y), c = texture2D(uNoise, vAt.xz * 9.7 + vAt.y * 3.0), tide = swellAt(vAt.xz);
  if (vRock.x < 0.5) {
    float worn = max(vLit.z, smoothstep(0.86, 1.0, abs(vRock.w)) * 0.8); col = basaltAt(vOn, n, w, vRock.y, 1.0, worn, px); gloss = 0.32 + 0.2 * vRock.y;
    film = smoothstep(0.38, 0.45, vLit.w * 0.75 + 0.9 * (b.g - 0.5) + 0.2 * (c.g - 0.5)) * smoothstep(0.9, 0.97, n0.y);
  } else {
    float cave, much = clamp(vRock.x - 1.0, 0.0, 1.0), salt = much > 0.97 ? 1.0 : smoothstep(0.34, 0.44, 0.24 * much + 0.7 * (b.r - 0.5) + 0.35 * (c.g - 0.5) + 0.22 * smoothstep(0.3, 0.8, n0.y)); vec3 ns = n0; col = bleached(stoneAt(vOn, n, w, -0.02 - 0.05 * much, px, cave), much) * (1.0 - 0.62 * cave); open_ *= 1.0 - 0.35 * cave;
    col = mix(col, uSandB * (0.7 + 0.5 * b.g), 0.55 * smoothstep(0.8, 0.95, n0.y) * smoothstep(0.5, 0.64, b.a * 0.6 + c.g * 0.4));      // (sand lies on what is level)
    if (salt > 0.01) { vec3 crust = crustAt(vOn, ns, w, px) * (0.85 + 0.3 * vRock.y); col = mix(col, crust, salt); n = normalize(mix(n, ns, salt)); gloss = mix(gloss, 0.2, salt); }
    if (much > 0.97) { float sand = smoothstep(0.5, 0.75, vLit.z + 0.8 * (b.g - 0.5) + 0.7 * (c.g - 0.5)); col = mix(col, uSandB * (0.7 + 0.5 * b.g), sand); n = normalize(mix(n, n0, sand)); gloss *= 1.0 - 0.8 * sand; }      // (a plate goes under the sand, not into it)
  }
  // the sea: what it has just been over is dark and shines, and as high as it always comes there is weed, with a pale line of what lives in shells over that
  float ago = h < 0.16 && tide.a < 1.5 ? sinceAt(tide, h + 0.012 * (c.g - 0.5)) : 99.0, wet = max(exp(-max(0.0, ago) * 0.1), smoothstep(0.07, 0.015, h + 0.03 * (b.g - 0.5)) * smoothstep(1.2, 0.1, tide.a));
  float shore = smoothstep(0.5, 0.0, tide.a), weed = shore * smoothstep(0.045, 0.012, h + 0.05 * (texture2D(uNoise, vec2(vAt.x + vAt.z, h * 0.3) * 4.0).g - 0.5)); col = mix(col, uSaltA * 0.55, 0.55 * shore * smoothstep(0.03, 0.0, abs(h - 0.062 - 0.03 * (b.r - 0.5))) * smoothstep(0.5, 0.62, c.g * 0.6 + b.b * 0.4)); col = mix(col, vec3(0.026, 0.034, 0.015) * (0.5 + 1.5 * c.r), 0.88 * weed);
  col *= 1.0 - 0.5 * wet; gloss = max(gloss, 0.75 * wet);
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * open_ + uMoon * max(0.0, dot(n, uMoonDir) * 0.92 + 0.04) * vLit.x * (0.4 + 0.6 * open_) * (1.0 + 0.35 * uDawn);
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float dj = dot(j, j), glow = uJellyLight * 1.25 / (dj + uJellySoft.x); L += uJellyColor * glow * mix(uJellySoft.y, 1.0, max(0.0, dot(j / sqrt(dj + 1e-6), n))) * (0.35 + 0.65 * open_);
  vec4 ground = texture2D(uGlowMap, onMap(vAt.xz)), weave = texture2D(uWeave, onMap(vAt.xz)); L += ground.rgb * 2.2 * uEmit;
  col *= L;
  // what it holds of the sky: a sheen along every edge that is turned to it, and a film of rain in the hollows
  vec3 r = reflect(-v, n); float glance = 0.05 + 0.95 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0); r.y = abs(r.y); col += hazeOf(r) * glance * gloss * open_ * (0.55 + 0.45 * n.y);
  if (film > 0.01) { vec3 nw = normalize(vec3((b.g - 0.5) * 0.05, 1.0, (b.a - 0.5) * 0.05)), to = uJ + vec3(0.0, 0.05, 0.0) - vAt; r = reflect(-v, nw); float miss = length(to - r * max(0.0, dot(to, r))); col = mix(col, col * 0.55, film) + (skyAt(r) * (0.08 + 0.92 * pow(1.0 - clamp(nw.y * v.y, 0.0, 1.0), 3.0)) * open_ + uJellyColor * smoothstep(0.05, 0.012, miss) * 0.14) * film; }
  // a pulse of the Weave runs over it, and where a nacred bug has trod it goes dull under a skin of pearl
  float lies = smoothstep(0.5, 0.9, n0.y); col += uPulse * uEmit * weave.r * 0.05 * lies; col = mix(col, col * 0.7, min(0.8, weave.b) * lies); float skin = 0.5 + 0.5 * sin(b.r * 22.0 + c.r * 6.0 + dot(v.xz, vec2(3.0, 2.0)));
  col += mix(uCorrupt, uCorrupt * mix(vec3(1.1, 0.8, 0.95), vec3(0.75, 1.05, 0.95), skin), 0.8) * uBlight * weave.b * weave.b * smoothstep(0.45, 0.7, c.g + 0.15 * skin) * 0.5 * lies; keeps = weave.b * weave.b * lies * 1.6;
  col = mix(col, mistLit(ground.rgb * 3.0 * uEmit), mistAt(vAt, max(0.0, h - 0.25), ground.a * 0.7));
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
