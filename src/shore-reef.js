// The Paleshore's reef: a lagoon the sea left behind it when it went (shore-land.js `places`), and everything that lives in it as though the sea had not gone.
// Fans and whips still sway to a swell that is not there, and the fish swim where the water used to be. It lies in a living spring, so it is awake from the first.
//
//   coral       a dozen builds of it (KINDS), each piece grown by itself, on the knolls, on the backs between them and along the lagoon's wall. Bone, and alive at its tips
//   the shy     anemones, feather worms, tree worms and daisy coral. They snap shut where the jelly goes, one after another outward, and open again one by one. Where it
//               stands still they come to trust it. A heavy landing sends it through the whole reef; a bug shuts them, and leaves them pale
//   clams       breathe with a light inside; stepped by, they shut with a puff. Three starfish creep about; one goes from clam to clam, and they shut for it too
//   fish        hide in the branching coral when the jelly wades in, come out again in ones and twos to look at it, and go along with it if it is slow. They eat the spawn
//   spawn       beads the coral lets go, a string at a time, that rise and drift off
// Round the lagoon stands more of it, dead. When the river reaches it, it takes its colour back and opens (ctx.awakeAt), and all of it spawns at once.
//
// All that is rooted is one mesh, `Reef.mesh`: a corner has two places, open and shut, and its shader goes between them by `mood`, a small map of how shut each
// spot is. What the camera sees is picked piece by piece out of three grades of each (`pick`), so it costs what is in view.
// Costs: 4 draws (the reef, its likeness in the brine, the fish, the beads), and nothing allocated a frame.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { CELL, HALF, PLAY, noise, rng, smooth } from './jungle-land.js';
import { SHARED, SOFT_EDGE, lit } from './jungle-shader.js';
import { SALT } from './shore-salt.js';
import { SKY } from './shore-horizon.js';
import { LIKENESS, LIKENESS_FRAGMENT, LIKENESS_VERTEX, mostlyBy } from './shore-mirror.js';
import { CLEAR } from './mire-wood.js';
import { upload } from './batch.js';

const TAU = Math.PI * 2, f = (x) => x.toFixed(4), mix = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (rate, dt) => 1 - Math.exp(-rate * dt), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const REACH = 0.64;                       // m: the furthest any of a piece is from its root
const TILE = 0.075;                       // m: how wide the pictures of its skin are
const SKIN = { pores: 0, cups: 1, brain: 2, net: 3, flesh: 4 };
const MOOD = 64, WIDE = 1.85;             // squares a side of the map of moods, and how far it reaches from the lagoon's middle (m)

// --- growing it ------------------------------------------------------------------------
// Corners, as they are made. Each piece's are measured from its root
const O = new Float64Array(16);           // what a sheet's corner is asked for: x y z, live, light, shade, sway, second colour, x y z shut
const len = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c), ROUND = Array.from({ length: 9 }, (_, n) => Array.from({ length: n + 1 }, (_, j) => [Math.cos(j / n * TAU), Math.sin(j / n * TAU), j / n * TAU]));      // (Math.hypot is slow, and this is a hundred thousand corners)
class Cast {
  constructor(most) {
    this.at = new Int16Array(most * 4); this.shut = new Int16Array(most * 4); this.out = new Int8Array(most * 4); this.skin = new Uint8Array(most * 4); this.uv = new Int16Array(most * 4);
    this.ix = new Uint32Array(most * 6); this.n = this.m = this.piece = 0; this.lean = null; this.most = most; this.P = new Float64Array(4000); this.N = new Float64Array(3);
  }
  corner(p, o, nx, ny, nz, layer, u, v, own) {
    const n = this.n++, k = n * 4, s = 32767 / REACH, b = (x) => 255 * clamp(x, 0, 1); if (n >= this.most) throw new Error('shore-reef: too many corners');
    const lx = this.lean ? this.lean[0] : 0, lz = this.lean ? this.lean[1] : 0; this.at[k] = (p[o] + lx * p[o + 1]) * s; this.at[k + 1] = p[o + 1] * s; this.at[k + 2] = (p[o + 2] + lz * p[o + 1]) * s;
    this.shut[k] = (p[o + 8] + lx * p[o + 9]) * s; this.shut[k + 1] = p[o + 9] * s; this.shut[k + 2] = (p[o + 10] + lz * p[o + 9]) * s; this.shut[k + 3] = 32767 * own;
    const l = 127 / (len(nx, ny, nz) || 1); this.out[k] = nx * l; this.out[k + 1] = ny * l; this.out[k + 2] = nz * l; this.out[k + 3] = layer;
    this.skin[k] = b(p[o + 3]); this.skin[k + 1] = b(p[o + 4]); this.skin[k + 2] = b(p[o + 5]); this.skin[k + 3] = b(p[o + 7]); this.uv[k] = clamp(u, -31, 31) * 1024; this.uv[k + 1] = clamp(v, -31, 31) * 1024; this.uv[k + 2] = this.piece; this.uv[k + 3] = 1024 * p[o + 6];
  }
  // rows by rounds: f(u, v, O) says where a corner is and what it is like, and may move its shut place; round: it closes on itself; uv(u, v, x, z): where on its skin, in metres
  sheet(rows, rounds, layer, f, { round = false, own = 0, uv = (u, v) => [u * 0.1, v * 0.1] } = {}) {
    const U = Array.isArray(rows) ? rows : Array.from({ length: rows + 1 }, (_, i) => i / rows), nu = U.length - 1, w = rounds + 1, P = this.P, from = this.n;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= rounds; j++) {
      O.fill(0); O[5] = 1; O[8] = NaN; f(U[i], j / rounds, O); if (O[8] !== O[8]) { O[8] = O[0]; O[9] = O[1]; O[10] = O[2]; }
      for (let c = 0; c < 11; c++) P[(i * w + j) * 11 + c] = O[c];
    }
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= rounds; j++) {
      const a = (Math.min(nu, i + 1) * w + j) * 11, b = (Math.max(0, i - 1) * w + j) * 11, l = round ? (j + rounds - 1) % rounds : Math.max(0, j - 1), r = round ? (j + 1) % rounds : Math.min(rounds, j + 1); let c = (i * w + r) * 11, d = (i * w + l) * 11;
      if (Math.abs(P[c] - P[d]) + Math.abs(P[c + 1] - P[d + 1]) + Math.abs(P[c + 2] - P[d + 2]) < 1e-6) { const at = i < nu ? i + 1 : i - 1, s = i < nu ? 1 : -1; c = (at * w + (s > 0 ? r : l)) * 11; d = (at * w + (s > 0 ? l : r)) * 11; if (s < 0) { const t = c; c = d; d = t; } }
      const k = (i * w + j) * 11, ax = P[a] - P[b], ay = P[a + 1] - P[b + 1], az = P[a + 2] - P[b + 2], cx = P[c] - P[d], cy = P[c + 1] - P[d + 1], cz = P[c + 2] - P[d + 2], [s, t] = uv(U[i], j / rounds, P[k], P[k + 2]);
      this.corner(P, k, cy * az - cz * ay, cz * ax - cx * az, cx * ay - cy * ax, layer, s / TILE, t / TILE, own);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < rounds; j++) { const q = from + i * w + j; this.tri(q, q + w, q + 1); this.tri(q + 1, q + w, q + w + 1); }
  }
  tri(a, b, c) { this.ix[this.m++] = a; this.ix[this.m++] = b; this.ix[this.m++] = c; }
  // a round limb along `path` [[x, y, z, r, how wide across if not r]...], its last point a tip. paint(u, O): what it is like there (its place is known); shut: the same path when shut
  limb(path, sides, layer, paint, shut = null, own = 0) {
    const n = path.length, from = this.n, N = this.N; let sx = 0, sy = 0, sz = 0, long = 0;
    for (let i = 0; i < n; i++) {
      const p = path[i], a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = len(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      if (i) long += len(p[0] - a[0], p[1] - a[1], p[2] - a[2]); else if (Math.abs(ty) > 0.9) { sx = 1; } else { const h = len(tx, tz); sx = -tz / h; sz = tx / h; }
      const d = sx * tx + sy * ty + sz * tz; sx -= tx * d; sy -= ty * d; sz -= tz * d; const q = len(sx, sy, sz) || 1; sx /= q; sy /= q; sz /= q;
      const ux = ty * sz - tz * sy, uy = tz * sx - tx * sz, uz = tx * sy - ty * sx, r = p[3], w = p[4] ?? r, e = shut ? shut[Math.min(shut.length - 1, i)] : p, er = shut ? e[3] : r, ew = shut ? e[3] : w;
      for (let j = 0; j <= sides; j++) {
        const [c, s, g] = ROUND[sides][j]; O.fill(0); O[5] = 1; paint(i / (n - 1), O);
        O[0] = p[0] + sx * c * w + ux * s * r; O[1] = p[1] + sy * c * w + uy * s * r; O[2] = p[2] + sz * c * w + uz * s * r;
        O[8] = e[0] + sx * c * ew + ux * s * er; O[9] = e[1] + sy * c * ew + uy * s * er; O[10] = e[2] + sz * c * ew + uz * s * er;
        N[0] = sx * c * r + ux * s * w; N[1] = sy * c * r + uy * s * w; N[2] = sz * c * r + uz * s * w; const k = i === n - 1 ? 0.9 * len(N[0], N[1], N[2]) + 1e-9 : 0;
        this.corner(O, 0, N[0] + tx * k, N[1] + ty * k, N[2] + tz * k, layer, long / TILE, g * Math.max(r, 0.6 * w) / TILE, own);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const q = from + i * (sides + 1) + j, w = sides + 1; this.tri(q, q + w, q + 1); this.tri(q + 1, q + w, q + w + 1); }
    const e = from + (n - 1) * (sides + 1); for (let j = 1; j < sides - 1; j++) this.tri(e, e + j + 1, e + j);
  }
}
// every other point of a path, and always its ends
const fewer = (path, by) => (by < 2 ? path : path.filter((_, i) => i % by === 0 || i === path.length - 1));

// --- the builds ------------------------------------------------------------------------
// Each is grown once out of numbers of its own (R) and gives back how to draw it at a grade: 2 close by, 1 a few steps off, 0 far. tall, wide: m. at(x, z): how high the
// ground lies beside its root
const between = (R) => (a, b) => a + (b - a) * R();

// a head: a mound with its foot drawn in under it. lumps: how uneven; flat: worn down to a level top, dead, with a living rim (an atoll as wide as an arm); bare: how much of it is only bone
function head(R, { tall, wide, at, n, layer = SKIN.brain, lumps = layer === SKIN.brain ? 0.24 : 0.42, flat = 0, bare = 0.35, foot = 0.84, rows = 12, rounds = 26, glow = 0.16 }) {
  const B = between(R), own = B(0, 9), bumps = Array.from({ length: 7 }, () => { const a = B(0, TAU), e = B(0.1, 1.2); return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e), B(0.5, 1), B(0.22, 0.42)]; });
  return (S, q) => {
    const nu = [4, 7, rows][q], nv = [Math.min(11, rounds), Math.min(16, rounds), rounds][q];
    S.sheet(nu, nv, layer, (u, v, o) => {
      const phi = u * 2.05, a = v * TAU, x = Math.cos(a) * Math.sin(phi), y = Math.cos(phi), z = Math.sin(a) * Math.sin(phi); let k = 1 + lumps * 0.9 * n(x * 1.7 + own, z * 1.7 + y);
      for (const b of bumps) { const d = (x - b[0]) ** 2 + (y - b[1]) ** 2 + (z - b[2]) ** 2; k += lumps * b[3] * Math.exp(-d / (b[4] * b[4])); }
      const under = smooth(1.45, 2, phi), up = Math.max(0, y); let h = (flat ? 0.12 : -0.1) * tall + 0.88 * tall * (y > 0 ? y * (0.55 + 0.45 * k) : y * 0.6), r = wide * k * mix(1, foot, under), live = smooth(bare - 0.2, bare + 0.12, 0.5 + 0.7 * n(x * 2.3 + own + 5, z * 2.3 - y * 1.4)) * (1 - under);
      if (flat) { const top = tall * flat; if (h > top) { const over = (h - top) / tall; h = top - 0.22 * over * tall; live *= smooth(0.16, 0.02, over); } }
      o[0] = x * r; o[2] = z * r; o[1] = u > 0.999 ? Math.min(at(o[0], o[2]), 0.02) - 0.03 : Math.max(h, Math.min(h + 0.4 * tall, at(o[0], o[2]) + 0.012 * (1 - under))); o[3] = live; o[4] = glow * live; o[5] = mix(1, 0.3, under) * (0.75 + 0.25 * up); o[7] = 0.5 + 0.7 * n(x * 1.3 + own, z * 1.3 + 9);
    }, { round: true, own: 0.1, uv: (u, v) => { const l = 2 * Math.sin(u * 1.025) * (wide * 0.62 + tall * 0.38), a = v * TAU + 0.09 * Math.sin(u * 9 + own); return [Math.cos(a) * l, Math.sin(a) * l]; } });
  };
}
// a thicket of branches that turn up toward the light. fat: how thick, against its height
function staghorn(R, { tall, wide, at, fat = 0.036, stems = 8, dense = 1 }) {
  const B = between(R), all = []; let high = 0;
  const grow = (x, y, z, a, e, long, r, order) => {
    const p = [[x, y, z, r * 1.12]]; for (let i = 1; i < 5; i++) { a += B(-0.16, 0.16); e += (1.35 - e) * B(0.12, 0.3); x += Math.cos(a) * Math.cos(e) * long / 4; z += Math.sin(a) * Math.cos(e) * long / 4; y += Math.sin(e) * long / 4; p.push([x, y, z, r * (1 - 0.13 * i)]); }
    p[4][3] *= 0.75; all.push({ p, order }); high = Math.max(high, y);
    if (order < 2) for (let k = 0, n = order ? (R() < 0.55 * dense ? 1 : 0) + 1 : 2 + (R() < 0.6 * dense ? 1 : 0), s = R() < 0.5 ? 1 : -1; k < n; k++, s = -s) { const f = p[1 + (k + (order ? 1 : 0)) % 3]; grow(f[0], f[1], f[2], a + s * B(0.6, 1.25), e * B(0.35, 0.7), long * B(0.5, 0.78), r * 0.86, order + 1); }
  };
  for (let i = 0; i < stems; i++) { const a = (i + B(-0.3, 0.3)) / stems * TAU, out = i ? B(0.2, 1) : 0; const x = Math.cos(a) * out * wide * 0.3, z = Math.sin(a) * out * wide * 0.3; grow(x, at(x, z) - 0.012, z, a, mix(1.35, 0.5, out), tall * B(0.72, 1.05), tall * fat, 0); }
  const k = tall / high; for (const { p } of all) for (const q of p) if (q[1] > 0) q[1] *= k;
  return (S, q) => { for (const { p, order } of all) { if (q === 0 && order > 1) continue; const path = q === 2 ? p : q === 1 ? [p[0], p[2], p[4]] : [p[0], p[4]]; S.limb(q ? path : path.map(([x, y, z, r]) => [x, y, z, r * 1.35]), q === 2 ? (order ? 4 : 5) : 3, SKIN.pores, (u, o) => { const t = order ? smooth(0.25, 0.95, u) : smooth(0.55, 1, u); o[3] = t; o[4] = smooth(0.8, 1, u); o[5] = 0.55 + 0.45 * Math.min(1, (order + u) * 0.7); o[7] = u; }); } };
}
// broad flat antlers, each ending in fingers
function elkhorn(R, { tall, wide, at }) {
  const B = between(R), all = []; let high = 0;
  const grow = (x, y, z, a, e, long, w, order) => {
    const p = [[x, y, z, w * 0.42, w * 0.62]]; for (let i = 1; i < 5; i++) { e += (0.62 - e) * 0.16; a += B(-0.1, 0.1); x += Math.cos(a) * Math.cos(e) * long / 4; z += Math.sin(a) * Math.cos(e) * long / 4; y += Math.sin(e) * long / 4; p.push([x, y, z, w * mix(0.42, 0.2, i / 4), w * mix(0.62, order < 2 ? 1.25 : 0.5, i / 4)]); }
    all.push({ p, order }); high = Math.max(high, y); if (order > 1) return;
    for (let k = 0, n = order ? 3 : 2 + (R() < 0.5 ? 1 : 0); k < n; k++) { const s = n === 1 ? 0 : k / (n - 1) * 2 - 1; grow(x - Math.cos(a) * w * 0.4, y - w * 0.1, z - Math.sin(a) * w * 0.4, a + s * B(0.45, 0.7), e + B(-0.1, 0.3), long * (order ? B(0.36, 0.6) : B(0.6, 0.85)), w * (order ? 0.5 : 0.82), order + 1); }
  };
  for (let i = 0, n = 4; i < n; i++) { const a = (i + B(-0.25, 0.25)) / n * TAU, x = Math.cos(a) * wide * 0.1, z = Math.sin(a) * wide * 0.1; grow(x, at(x, z) - 0.02, z, a, B(0.95, 1.3), tall * B(0.42, 0.56), tall * B(0.075, 0.095), 0); }
  const k = tall / high; for (const { p } of all) for (const q of p) if (q[1] > 0) q[1] *= k;
  return (S, q) => { for (const { p, order } of all) { if (!q && order > 1) continue; S.limb(q === 2 ? p : q ? [p[0], p[2], p[4]] : [p[0], p[4]], [4, 4, 6][q], SKIN.pores, (u, o) => { const t = (order + u) / 3; o[3] = smooth(0.35, 0.95, t); o[4] = order === 2 ? smooth(0.6, 1, u) : 0; o[5] = 0.5 + 0.5 * Math.min(1, t * 1.6); o[7] = t; }); } };
}
// a table on one leg, in tiers, its top grown over with stubs
function table(R, { tall, wide, at, tiers = 2 }) {
  const B = between(R), own = B(0, 9), all = [];
  for (let i = 0, y = tall, r = wide, a = B(0, TAU); i < tiers; i++, y -= tall * B(0.3, 0.42), r *= B(0.8, 1.05), a += B(1.8, 3)) { const off = i ? wide * B(0.35, 0.55) : wide * 0.1, stubs = []; for (let k = 0, n = Math.round(150 * (r / 0.15) ** 2 * 0.55); k < n; k++) stubs.push([Math.sqrt(R()) * 0.96, R() * TAU, B(0.6, 1.3)]); all.push({ x: Math.cos(a) * off, z: Math.sin(a) * off, y, r, a, dish: B(0.04, 0.14), lean: [B(-0.12, 0.12), B(-0.12, 0.12)], stubs }); }
  const edge = (T, v) => T.r * (1 + 0.1 * Math.sin(v * TAU * 3 + T.a) + 0.06 * Math.sin(v * TAU * 7 + own) + 0.035 * Math.sin(v * TAU * 13 + T.a * 3)), top = (T, k, v) => T.y + T.lean[0] * Math.cos(v * TAU) * k * T.r + T.lean[1] * Math.sin(v * TAU) * k * T.r + T.dish * T.r * k * k;
  return Object.assign((S, q) => { for (const T of all) {
    const foot = at(T.x * 0.2, T.z * 0.2) - 0.015, thick = tall * 0.13;
    S.limb([[T.x * 0.15, foot, T.z * 0.15, thick * 1.1], [T.x * 0.4, foot + (T.y - foot) * 0.5, T.z * 0.4, thick * 0.6], [T.x * 0.85, T.y - 0.022, T.z * 0.85, thick * 1.1], [T.x, T.y - 0.004, T.z, T.r * 0.36]].slice(0, q ? 4 : 3), [4, 5, 7][q], SKIN.pores, (u, o) => { o[5] = 0.55 - 0.3 * u; });
    S.sheet(q === 2 ? [0, 0.3, 0.55, 0.72, 0.8, 0.88, 1] : q ? [0, 0.45, 0.76, 0.84, 1] : [0, 0.8, 0.86, 1], [13, 19, 28][q], SKIN.cups, (u, v, o) => {
      const over = u <= 0.8, k = over ? (u / 0.8) ** 0.9 : u < 0.86 ? 1 : 1 - (u - 0.8) / 0.2 * 0.75, r = edge(T, v) * k, a = v * TAU, y = top(T, k, v) - (over ? 0 : 0.005 + 0.012 * (1 - k)) - 0.004 * smooth(0.7, 0.8, u);
      o[0] = T.x + Math.cos(a) * r; o[2] = T.z + Math.sin(a) * r; o[1] = y; o[3] = over ? 0.25 + 0.75 * smooth(0.5, 0.98, k) : 0; o[4] = over ? smooth(0.9, 1, k) * 0.7 : 0; o[5] = over ? 0.7 + 0.3 * k : 0.35 + 0.3 * k; o[7] = k;
    }, { round: true, own: 0.1, uv: (u, v) => { const l = T.r * Math.min(u / 0.8, 1); return [Math.cos(v * TAU) * l, Math.sin(v * TAU) * l]; } });
    if (q === 2) for (const [k, v, s] of T.stubs) { const r = edge(T, v / TAU) * k, x = T.x + Math.cos(v) * r, z = T.z + Math.sin(v) * r, y = top(T, k, v / TAU), out = 0.004 + 0.012 * k ** 3, l = 0.0105 * s; S.limb([[x, y - 0.002, z, 0.0034], [x + Math.cos(v) * out, y + l * (1 - 0.45 * k ** 4), z + Math.sin(v) * out, 0.0019]], 3, SKIN.pores, (u, o) => { o[3] = 0.35 + 0.65 * u; o[4] = u * (0.35 + 0.65 * k); o[5] = 0.6 + 0.4 * u; o[7] = k; }); }
  } }, { tops: all });
}
// leaves of stone round one middle, one outside another, as a lettuce has them
function lettuce(R, { tall, wide, at, leaves = 11 }) {
  const B = between(R), own = B(0, 9), all = Array.from({ length: leaves }, (_, i) => { const k = (i + 0.5) / leaves; return { a: i * 2.4 + B(-0.3, 0.3), k, r: wide * mix(0.42, 1, k) * B(0.85, 1.1), up: tall * mix(1, 0.4, k) * B(0.85, 1.1), half: mix(0.95, 0.75, k), w: B(0, 9) }; });
  return (S, q) => { for (const L of all) S.sheet([2, 3, 6][q], [3, 5, 9][q], SKIN.pores, (u, v, o) => {
    const s = v * 2 - 1, a = L.a + s * L.half * (0.35 + 0.65 * u), e = 1 - 0.32 * s * s + 0.07 * Math.sin(s * 5 + L.w), r = L.r * u ** 0.8 * e * (1 + 0.05 * Math.sin(a * 9 + own) * u), y = L.up * (u ** 1.5 * e + 0.05 * Math.sin(a * 11 + L.w) * u * u);
    o[0] = Math.cos(a) * r; o[2] = Math.sin(a) * r; o[1] = y + at(o[0] * 0.3, o[2] * 0.3) - 0.01 * (1 - u); o[3] = smooth(0.35, 0.95, u); o[4] = smooth(0.84, 1, u); o[5] = 0.3 + 0.7 * u; o[7] = u;
  }, { uv: (u, v) => [v * L.half * L.r * 1.6, u * L.r * 0.4] }); };
}
// a fan: ribs that fork in one plane, and a net between them. It stands across `face`
function fan(R, { tall, wide, at, face = 0 }) {
  const B = between(R), own = B(0, 9), bow = B(-0.5, 0.5), ribs = [], put = (r, a) => { const x = Math.sin(a) * r, y = Math.cos(a) * r, back = bow * x * x / wide + 0.12 * wide * Math.sin(x / wide * 3 + own) * (y / tall); return [Math.cos(face + Math.PI / 2) * x * wide / tall * 1.15 + Math.cos(face) * back, y, Math.sin(face + Math.PI / 2) * x * wide / tall * 1.15 + Math.sin(face) * back]; };
  const edge = (a) => tall * (0.86 + 0.1 * Math.sin(a * 4 + own) + 0.06 * Math.sin(a * 9 + own * 2)) * (1 - 0.28 * smooth(0.7, 1.35, Math.abs(a)));
  const fork = (r0, a0, da, w, order) => { const r1 = Math.min(edge(a0 + da), r0 + tall * B(0.24, 0.34)), p = [0, 0.5, 1].map((u) => [...put(mix(r0, r1, u), a0 + da * u), w * (1 - 0.3 * u)]); ribs.push({ p, order, u: r1 / tall }); if (order < 3 && r1 < edge(a0 + da) - 0.01) for (const s of [-1, 1]) fork(r1, a0 + da, s * B(0.1, 0.26) + da * 0.3, w * 0.72, order + 1); };
  const g = at(0, 0); ribs.push({ p: [[0, g - 0.02, 0, tall * 0.02], [...put(tall * 0.07, 0), tall * 0.014]], order: 0, u: 0 }); for (const a of [-0.95, -0.5, -0.12, 0.3, 0.75, 1.1]) fork(tall * 0.05, a * 0.35, a * B(0.55, 0.75), tall * 0.011, 1);
  return (S, q) => {
    for (const { p, order, u } of ribs) if (q || order < 2) S.limb(q === 2 ? p : fewer(p, 2), q === 2 ? 4 : 3, SKIN.pores, (t, o) => { o[3] = 0.5; o[6] = (u * u) * mix(0.5, 1, t); o[5] = 0.7 + 0.3 * u; });
    S.sheet([3, 5, 8][q], [5, 9, 16][q], SKIN.net, (u, v, o) => { const a = (v * 2 - 1) * 1.4, r = mix(tall * 0.06, edge(a), u), p = put(r, a); o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; o[3] = 0.3 + 0.7 * u; o[4] = smooth(0.9, 1, u) * 0.7; o[5] = 0.6 + 0.4 * u; o[6] = (r / tall) ** 2; o[7] = u; }, { uv: (u, v) => [(v * 2 - 1) * tall * 0.9 * (0.25 + 0.75 * u), u * tall] });
  };
}
// whips: a handful of long wands, soft with polyps
function whips(R, { tall, wide, at, many = 7 }) {
  const B = between(R), all = Array.from({ length: many }, (_, i) => { const a = (i + B(-0.4, 0.4)) / many * TAU, out = B(0.1, 0.5), x = Math.cos(a) * wide * out * 0.4, z = Math.sin(a) * wide * out * 0.4, l = tall * B(0.6, 1.05), lean = B(0.12, 0.45), curl = B(-0.8, 0.8), y = at(x, z) - 0.01; return { own: B(0, 1), r: B(0.0026, 0.0036), p: Array.from({ length: 8 }, (_, k) => { const u = k / 7, c = a + curl * u; return [x + Math.cos(c) * l * lean * u * u, y + l * u * (1 - 0.12 * lean * u), z + Math.sin(c) * l * lean * u * u]; }) }; });
  return (S, q) => { for (const { p, r, own } of all) { const path = p.map((s, i) => [...s, r * (1.5 - 0.7 * i / 7) * (i === 7 ? 0.7 : 1) * (q ? 1 : 1.4)]); S.limb(q === 2 ? path : fewer(path, q ? 2 : 3), q === 2 ? 4 : 3, SKIN.cups, (u, o) => { o[3] = 0.25 + 0.75 * u; o[4] = 0.25 * u + 0.75 * smooth(0.86, 1, u); o[5] = 0.6 + 0.4 * u; o[6] = u * u; o[7] = u; }, null, own); } };
}
// tubes, open at the top, with a light a long way down
function sponge(R, { tall, wide, at, many = 6, fat = 0.19 }) {
  const B = between(R), all = Array.from({ length: many }, (_, i) => { const a = i * 2.4 + B(-0.3, 0.3), d = i ? wide * B(0.3, 0.62) : 0, h = tall * (i ? B(0.4, 0.85) : 1), x = Math.cos(a) * d, z = Math.sin(a) * d; return { x, z, a, h, y: at(x, z) - 0.015, r: tall * fat * B(0.75, 1.1) * (0.6 + 0.4 * h / tall), lean: i ? B(0.05, 0.28) : 0.04, w: B(0, 9) }; });
  return (S, q) => { for (const T of all) S.sheet(q === 2 ? [0, 0.18, 0.4, 0.6, 0.68, 0.73, 0.8, 1] : [0, 0.35, 0.64, 0.72, 1], [5, 6, 10][q], SKIN.pores, (u, v, o) => {
    const inn = u > 0.7, h = inn ? 1 - (u - 0.7) / 0.3 * 0.5 : Math.min(1.02, u / 0.68), a = v * TAU, r = T.r * (0.72 + 0.34 * Math.sin(h * 2.6)) * (1 + 0.07 * Math.sin(a * 3 + T.w + h * 3) + 0.04 * Math.sin(h * 19 + T.w)) * (inn ? 0.68 - 0.2 * (1 - h) : 1) * (u > 0.6 && u < 0.75 ? 0.98 : 1), b = T.lean * h * h * T.h;
    o[0] = T.x + Math.cos(T.a) * b + Math.cos(a) * r; o[1] = T.y + (T.h + 0.015) * h; o[2] = T.z + Math.sin(T.a) * b + Math.sin(a) * r; o[3] = inn ? 0.7 : 0.3 + 0.7 * smooth(0.3, 1, h); o[4] = inn ? smooth(0.78, 1, u) : 0.5 * smooth(0.96, 1.02, h); o[5] = inn ? 0.8 - 0.75 * smooth(0.72, 0.95, u) : 0.5 + 0.5 * h; o[7] = h; o[6] = 0.12 * h * h;
  }, { round: true, uv: (u, v) => [v * TAU * T.r, u * T.h * 1.3] }); };
}
// blunt fingers, close together
function fingers(R, { tall, wide, at, many = 17 }) {
  const B = between(R), all = Array.from({ length: many }, (_, i) => { const d = Math.sqrt((i + 0.3) / many), a = i * 2.4 + B(-0.2, 0.2), x = Math.cos(a) * d * wide * 0.72, z = Math.sin(a) * d * wide * 0.72, l = tall * mix(1, 0.62, d * d) * B(0.82, 1.08), t = 0.45 * d, y = at(x, z) - 0.012, r = wide * 0.125 * B(0.85, 1.2); return [[x, y, z, r * 0.9], [x + Math.cos(a) * t * l * 0.35, y + l * 0.55, z + Math.sin(a) * t * l * 0.35, r], [x + Math.cos(a) * t * l * 0.8, y + l * 0.92, z + Math.sin(a) * t * l * 0.8, r * 0.95], [x + Math.cos(a) * t * l, y + l, z + Math.sin(a) * t * l, r * 0.5]]; });
  return (S, q) => { for (const p of all) S.limb(q ? p : [p[0], p[2], p[3]], [3, 4, 6][q], SKIN.cups, (u, o) => { o[3] = smooth(0.2, 0.7, u); o[4] = smooth(0.6, 1, u) * 0.6; o[5] = 0.35 + 0.65 * u; o[7] = u; }, null, 0.1); };
}
// a flower: `petals` round (x, y, z), turned to (tx, ty, tz). Shut it is drawn in to `hold`
function flower(S, x, y, z, tx, ty, tz, r, petals, own, hold, { cup = 0.35, sway = 0, light = 0.8 } = {}) {
  const l = Math.hypot(tz, tx) || 1, ax = l > 1e-3 ? tz / l : 1, az = l > 1e-3 ? -tx / l : 0, bx = ty * az, by = tz * ax - tx * az, bz = -ty * ax, from = S.n;
  const set = (d, a, up, live, glow, seen) => { const c = Math.cos(a) * d, s = Math.sin(a) * d; O.fill(0); O[0] = x + ax * c + bx * s + tx * up; O[1] = y + by * s + ty * up; O[2] = z + az * c + bz * s + tz * up; O[3] = live; O[4] = glow; O[5] = seen; O[6] = sway; O[7] = live; O[8] = hold[0]; O[9] = hold[1]; O[10] = hold[2]; S.corner(O, 0, tx + (ax * c + bx * s) / r * 0.5, ty + by * s / r * 0.5, tz + (az * c + bz * s) / r * 0.5, SKIN.flesh, 0, 0, own); };
  for (let i = 0; i < petals; i++) { const a = i / petals * TAU + own * 6, h = 0.95 / petals, long = r * (0.86 + 0.28 * ((i * 0.618 + own) % 1)), k = S.n; set(r * 0.08, a, r * 0.04, 0.5, 0.35, 0.6); set(long * 0.56, a - h, r * cup * 0.72, 0.9, 0.12, 0.9); set(long * 0.56, a + h, r * cup * 0.72, 0.9, 0.12, 0.9); set(long, a, r * cup, 1, light, 1); S.tri(k, k + 1, k + 2); S.tri(k + 1, k + 3, k + 2); }
}
// cups of stone in a clump, a flower in each
function cups(R, { tall, wide, at, many = 13 }) {
  const B = between(R), all = Array.from({ length: many }, (_, i) => { const d = Math.sqrt((i + 0.2) / many), a = i * 2.4 + B(-0.25, 0.25), t = 0.95 * d, l = tall * B(0.6, 1) * (1 - 0.35 * d), x = Math.cos(a) * d * wide * 0.55, z = Math.sin(a) * d * wide * 0.55, dir = [Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)]; return { own: B(0, 1), r: wide * B(0.16, 0.23), foot: [x, at(x, z) - 0.008, z], dir, l }; });
  return (S, q) => { for (const { foot: [x, y, z], dir: [a, b, c], l, r, own } of all) {
    S.limb([[x, y, z, r * 0.75], [x + a * l * 0.55, y + b * l * 0.55, z + c * l * 0.55, r * 0.72], [x + a * l, y + b * l, z + c * l, r]].slice(q ? 0 : 0), [3, 4, 7][q], SKIN.pores, (u, o) => { o[3] = 0.55 * smooth(0.5, 1, u); o[5] = 0.4 + 0.6 * u; o[7] = u; });
    if (q) flower(S, x + a * (l + 0.001), y + b * (l + 0.001), z + c * (l + 0.001), a, b, c, r * 2.1, q === 2 ? 12 : 7, own, [x + a * l * 0.9, y + b * l * 0.9, z + c * l * 0.9], { cup: 0.5 });
  } };
}
// daisy coral: a small head all over flowers on long soft stalks. The wave of shutting is seen best on it
function daisies(R, { tall, wide, at, n, many = 58 }) {
  const B = between(R), base = head(R, { tall: tall * 0.45, wide: wide * 0.62, at, n, lumps: 0.1, bare: 0.05, layer: SKIN.cups, rows: 6, rounds: 12 }), all = Array.from({ length: many }, (_, i) => { const y = 1 - 0.92 * (i + 0.5) / many, a = i * 2.39996 + B(-0.15, 0.15), s = Math.sqrt(1 - y * y), d = [Math.cos(a) * s, y, Math.sin(a) * s], l = Math.hypot(d[0], d[1] + 0.25, d[2]); return { d, t: [d[0] / l, (d[1] + 0.25) / l, d[2] / l], l: tall * B(0.42, 0.62), r: wide * B(0.12, 0.17), own: B(0, 1) }; });
  return (S, q) => { base(S, q); all.forEach(({ d, t, l, r, own }, i) => { if (q < 2 && i % (q ? 2 : 4)) return; const big = [1.9, 1.35, 1][q], x = d[0] * wide * 0.58, y = tall * 0.14 + d[1] * tall * 0.3, z = d[2] * wide * 0.58, X = x + t[0] * l, Y = y + t[1] * l, Z = z + t[2] * l; if (q === 2) S.limb([[x, y, z, 0.0016], [X, Y, Z, 0.0012]], 3, SKIN.flesh, (u, o) => { o[3] = 0.6; o[5] = 0.4 + 0.6 * u; o[6] = 0.35 * u; }, [[x, y, z, 0.0016], [x, y, z, 0.0012]], own); flower(S, X, Y, Z, t[0], t[1], t[2], r * big, [5, 6, 9][q], own, [x, y, z], { cup: 0.12, sway: 0.35 }); }); };
}
// an anemone: open, a head of arms leaning every way; shut, a button
function anemone(R, { tall, wide, at, arms = 34 }) {
  const B = between(R), g = at(0, 0), all = Array.from({ length: arms }, (_, i) => { const ring = i < arms * 0.45 ? 0 : i < arms * 0.8 ? 1 : 2, a = i * 2.39996, r0 = wide * [0.44, 0.3, 0.14][ring], l = tall * B(0.62, 0.85) * [1, 0.95, 0.85][ring], t = [0.98, 0.6, 0.22][ring] * B(0.85, 1.15), top = tall * 0.32, bow = B(-0.5, 0.5), p = [0, 0.36, 0.72, 1].map((u) => { const e = t * (0.75 + 0.7 * u), c = a + bow * u; return [Math.cos(a) * r0 + Math.cos(c) * Math.sin(e) * l * u, g + top + Math.cos(e * 0.92) * l * u, Math.sin(a) * r0 + Math.sin(c) * Math.sin(e) * l * u, wide * [0.05, 0.046, 0.034, 0.03][Math.round(u * 3)]]; }); return { p, s: p.map((_, k) => [Math.cos(a) * r0 * 0.4 * (1 - k * 0.3), g + top * (0.72 + 0.1 * k), Math.sin(a) * r0 * 0.4 * (1 - k * 0.3), wide * 0.02]), own: 0 }; });
  return (S, q) => {
    S.sheet([2, 4, 6][q], [6, 8, 12][q], SKIN.flesh, (u, v, o) => { const a = v * TAU, set = (h, r, k) => { o[k] = Math.cos(a) * r; o[k + 1] = g + h; o[k + 2] = Math.sin(a) * r; }; set(u < 0.7 ? tall * 0.34 * u / 0.7 - 0.012 * (1 - u) : tall * (0.34 - 0.06 * (u - 0.7) / 0.3), wide * (u < 0.7 ? 0.42 + 0.12 * Math.cos(u * 4.5) ** 2 : 0.5 * (1 - (u - 0.7) / 0.3)), 0); set(tall * 0.36 * Math.sin(u * 1.5708), wide * 0.46 * Math.cos(u * 1.5708) ** 0.6, 8); o[3] = 0.5 + 0.3 * u; o[5] = 0.5 + 0.5 * u; o[7] = 0.2; }, { round: true });
    all.forEach(({ p, s }, i) => { if (q < 2 && i % (q ? 2 : 3)) return; const big = [1.9, 1.4, 1][q]; S.limb((q === 2 ? p : [p[0], p[2], p[3]]).map(([x, y, z, r]) => [x, y, z, r * big]), 3, SKIN.flesh, (u, o) => { o[3] = 0.55 + 0.45 * u; o[4] = smooth(0.7, 1, u); o[5] = 0.55 + 0.45 * u; o[6] = 0.55 * u; o[7] = u; }, q === 2 ? s : [s[0], s[2], s[3]], 0.35); });
  };
}
// feather worms: a clump of leathery tubes with a crown out of each
function feathers(R, { tall, wide, at, many = 6 }) {
  const B = between(R), all = Array.from({ length: many }, (_, i) => { const a = i * 2.4 + B(-0.3, 0.3), d = i ? wide * B(0.35, 0.8) : 0, x = Math.cos(a) * d, z = Math.sin(a) * d, l = tall * B(0.5, 1), t = B(0.05, 0.3); return { own: B(0, 1), a, foot: [x, at(x, z) - 0.01, z], top: [x + Math.cos(a) * t * l, at(x, z) + l, z + Math.sin(a) * t * l], r: tall * B(0.24, 0.34) }; });
  return (S, q) => { for (const { foot, top, own, r, a } of all) {
    const [x, y, z] = top; S.limb([[...foot, 0.0036], [(foot[0] * 0.55 + x * 0.45), mix(foot[1], y, 0.5), (foot[2] * 0.55 + z * 0.45), 0.0032], [...top, 0.0042]], [3, 3, 5][q], SKIN.pores, (u, o) => { o[3] = 0.1; o[5] = 0.45 + 0.55 * u; o[6] = 0.1 * u; });
    const rays = [7, 10, 18][q]; for (let i = 0; i < rays; i++) { const b = i / rays * TAU + own * 6, c = Math.cos(b), s = Math.sin(b), w = r * [0.34, 0.24, 0.13][q], k0 = S.n; for (let k = 0; k < 3; k++) { const u = [0.12, 0.62, 1][k], d = r * u * (1 - 0.12 * u * u), h = r * (0.95 * u - 0.45 * u * u), e = w * [0.35, 1, 0.55][k]; for (const m of [-1, 1]) { O.fill(0); O[0] = x + c * d - s * e * m + Math.cos(a) * 0.25 * h; O[1] = y + h; O[2] = z + s * d + c * e * m + Math.sin(a) * 0.25 * h; O[3] = 0.35 + 0.65 * u; O[4] = u * u; O[5] = 0.55 + 0.45 * u; O[6] = 0.12 + 0.2 * u; O[7] = Math.abs(u - 0.6) < 0.1 ? 0 : 1; O[8] = x; O[9] = y - 0.006; O[10] = z; S.corner(O, 0, -c * 0.6, 0.8, -s * 0.6, SKIN.flesh, 0, 0, own); } } for (let k = 0; k < 2; k++) { const n = k0 + k * 2; S.tri(n, n + 2, n + 1); S.tri(n + 1, n + 2, n + 3); } }
  } };
}
// tree worms: two little spiral cones each, standing on a head of coral at `spots` [[x, y, z, nx, ny, nz]]
function treeworms(R, { spots }) {
  const B = between(R), all = spots.map((p) => ({ p, own: B(0, 1), a: B(0, TAU), h: B(0.013, 0.02) }));
  return (S, q) => { if (!q) return; for (const { p: [x, y, z, nx, ny, nz], own, a, h } of all) for (const side of [-1, 1]) {
    const X = x + Math.cos(a) * 0.0065 * side, Z = z + Math.sin(a) * 0.0065 * side, n = q === 2 ? 15 : 8, from = S.n;
    for (let i = 0; i <= n; i++) { const u = i / n, t = u * 2.6 * TAU * side + a, r = 0.0078 * (1 - u) + 0.0009, up = h * u; for (const e of [0.25, 1]) { O.fill(0); O[0] = X + Math.cos(t) * r * e + nx * up; O[1] = y + ny * up - 0.0016 * e + 0.002; O[2] = Z + Math.sin(t) * r * e + nz * up; O[3] = 0.7 + 0.3 * e; O[4] = e > 0.5 ? 0.75 : 0; O[5] = e > 0.5 ? 1 : 0.5; O[7] = u; O[8] = x; O[9] = y - 0.004; O[10] = z; S.corner(O, 0, Math.cos(t) * 0.5 + nx, 0.7 + ny, Math.sin(t) * 0.5 + nz, SKIN.flesh, 0, 0, own); } }
    for (let i = 0; i < n; i++) { const k = from + i * 2; S.tri(k, k + 1, k + 2); S.tri(k + 1, k + 3, k + 2); }
  } };
}
// a clam: two ribbed shells on a hinge, their edges waved to fit each other, and what lives between them. Shut, both lean in till they meet
function clam(R, { wide, at, face = 0 }) {
  const g = at(0, 0), c = Math.cos(face), s = Math.sin(face), own = R() * 9;
  const put = (o, k, x, y, z) => { o[k] = x * c - z * s; o[k + 1] = g + y; o[k + 2] = x * s + z * c; };
  return (S, q) => { for (const side of [-1, 1]) {
    const half = (inner) => S.sheet([2, 3, inner ? 4 : 6][q], [8, 14, 26][q], inner ? SKIN.flesh : SKIN.pores, (u, v, o) => {
      const a = (v * 2 - 1) * 1.35, folds = Math.cos(a * 5.2 + own * 0), x = Math.sin(a) * wide * u ** 0.8 * (1 + 0.05 * folds * u), r = wide * 0.86 * Math.cos(a * 0.82) * u * (1 + 0.12 * folds * u), belly = Math.sin(Math.PI * Math.min(1, u * 0.93)) * wide * 0.3;
      for (const [k, th] of [[0, 0.78], [8, 1.5]]) { const e = th, wave = 0.05 * wide * folds * u * side * (k ? 1 : 1); if (inner) { const d = r * 0.9; put(o, k, x * 0.93, d * Math.sin(e) * (k ? 0.72 : 0.94) + 0.004, side * (d * Math.cos(e) * 0.86 - belly * 0.1) + wave * 0.7); } else put(o, k, x, r * Math.sin(e) - belly * Math.cos(e) * 0.5 - 0.004, side * (r * Math.cos(e) + belly * Math.sin(e)) + wave); }
      if (inner) { o[3] = 1; o[4] = 0.25 + 0.75 * smooth(0.6, 0.95, u) * (0.6 + 0.4 * folds); o[5] = 0.5 + 0.5 * u; o[7] = 0.5 + 0.5 * folds; } else { o[3] = 0.12 * smooth(0.8, 1, u); o[5] = 0.35 + 0.5 * u + 0.15 * folds; }
    }, { uv: (u, v) => [v * wide * 2.4, u * wide] });
    half(false); half(true);
  } };
}
// a starfish, five arms, each with a row of beads down it. (It creeps: Reef.stars)
function starfish(R, { wide }) {
  const B = between(R), bend = Array.from({ length: 5 }, () => B(-0.35, 0.35)), long = Array.from({ length: 5 }, () => B(0.88, 1.1));
  return (S, q) => { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, n = [2, 4, 7][q]; S.sheet(n, [2, 4, 6][q], SKIN.cups, (u, v, o) => { const w = (v * 2 - 1), r = wide * long[i] * u, half = wide * (0.33 * (1 - u) ** 0.8 + 0.07) * (u > 0.99 ? 0.25 : 1), h = wide * (0.26 * (1 - u) ** 1.2 + 0.05), b = a + bend[i] * u * u, x = Math.cos(b) * r - Math.sin(b) * w * half, z = Math.sin(b) * r + Math.cos(b) * w * half; o[0] = x; o[1] = h * Math.sqrt(Math.max(0, 1 - w * w)) - 0.002; o[2] = z; const k = 1 - 0.5 * u; o[8] = x * k; o[9] = o[1] * (1 + 0.5 * u) + wide * 0.22 * u * u; o[10] = z * k; o[3] = 0.75; o[4] = 0.35 * smooth(0.55, 0.9, Math.sin(u * n * 3 + 1) * 0.5 + 0.5) * (1 - Math.abs(w)); o[5] = 0.55 + 0.45 * (1 - w * w); o[7] = u; }, { uv: (u, v) => [u * wide, v * wide * 0.4] }); } };
}
// a crust: coral that has gone no higher than a finger and spread, lobe by lobe, over whatever the rock does
function crust(R, { wide, at, n, layer = SKIN.cups }) {
  const B = between(R), own = B(0, 9), lobes = [B(0.08, 0.18), B(0.06, 0.13), B(0.02, 0.05)], long = B(0.65, 1), turn = B(0, TAU), steep = [Math.hypot(1, (at(0.03, 0) - at(-0.03, 0)) / 0.06), Math.hypot(1, (at(0, 0.03) - at(0, -0.03)) / 0.06)], edge = (a) => wide * (1 + lobes[0] * Math.sin(a * 2 + own) + lobes[1] * Math.sin(a * 3 + own * 2) + lobes[2] * Math.sin(a * 5 + own * 3)) * (1 - (1 - long) * Math.cos(a - turn) ** 2);
  return (S, q) => S.sheet([[0, 0.8, 1], [0, 0.45, 0.8, 0.94, 1], [0, 0.32, 0.6, 0.82, 0.95, 1]][q], [9, 14, 20][q], layer, (u, v, o) => {
    const a = v * TAU, r = edge(a) * (u > 0.99 ? 0.96 : u), x = Math.cos(a) * r, z = Math.sin(a) * r, m = n(x / 0.05 + own, z / 0.05), rim = smooth(0.55, 0.92, u); o[0] = x; o[2] = z; o[1] = at(x, z) + (u > 0.99 ? -0.006 : 0.004 + 0.004 * smooth(0.1, 0.4, m) + 0.003 * rim); o[3] = clamp(0.5 * rim + 2 * m + 0.4, 0, 1); o[4] = 0.14 * smooth(0.8, 0.95, u) + 0.4 * smooth(0.12, 0.4, m); o[5] = u > 0.99 ? 0.45 : 0.75 + 0.25 * rim; o[7] = 0.4 + m;
  }, { round: true, own: 0.1, uv: (u, v, x, z) => [x * steep[0], z * steep[1]] });      // (on a slope there is more of it than is seen from above)
}
// what has snapped off and lies about
function rubble(R, { wide, at, many = 13 }) {
  const B = between(R), all = Array.from({ length: many }, () => { const a = B(0, TAU), d = wide * Math.sqrt(R()), x = Math.cos(a) * d, z = Math.sin(a) * d, b = B(0, TAU), l = B(0.012, 0.042), r = B(0.0034, 0.0068), X = x + Math.cos(b) * l, Z = z + Math.sin(b) * l; return [[x, at(x, z) + r * 0.5, z, r], [mix(x, X, 0.55) + B(-0.004, 0.004), mix(at(x, z), at(X, Z), 0.5) + r * B(0.6, 1.4), mix(z, Z, 0.55), r * 0.95], [X, at(X, Z) + r * 0.5, Z, r * 0.6]]; });
  return (S, q) => { all.forEach((p, i) => { if (q === 2 || (q && i % 2)) S.limb(q === 2 ? p : [p[0], p[2]], q === 2 ? 4 : 3, SKIN.pores, (u, o) => { o[3] = 0.14 * ((i * 7) % 3); o[5] = 0.8; }); }); };
}
const KINDS = { head, staghorn, elkhorn, table, lettuce, fan, whips, sponge, fingers, cups, daisies, anemone, feathers, treeworms, clam, starfish, crust, rubble };

// --- its skins -------------------------------------------------------------------------
// Five pictures that tile, TILE across: rg which way it slopes, b how light, a what lies in its hollows (a polyp's mouth, a groove; for the net, its threads)
function skins() {
  const n = 128, random = rng(407), H = new Float32Array(n * n), d = new Uint8Array(n * n * 20), at = (k) => ((k % n) + n) % n;
  // k x k scattered points: how far every spot is from the nearest [0], and how much further from the next [1]
  const cells = (k, loose) => {
    const w = k + 2, X = new Float32Array(w * w), Z = new Float32Array(w * w), near = new Float32Array(n * n), next = new Float32Array(n * n);
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { X[(j + 1) * w + i + 1] = 0.5 + loose * (random() - 0.5); Z[(j + 1) * w + i + 1] = 0.5 + loose * (random() - 0.5); }
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const o = ((j + k - 1) % k + 1) * w + (i + k - 1) % k + 1, q = j * w + i; X[q] = X[o] % 1 + i - 1; Z[q] = Z[o] % 1 + j - 1; }
    for (let j = 0, q = 0; j < n; j++) for (let i = 0; i < n; i++, q++) { const x = (i + 0.5) / n * k, z = (j + 0.5) / n * k, c = (z | 0) * w + (x | 0); let a = 9, b = 9; for (let v = 0; v < 3; v++) for (let u = 0; u < 3; u++) { const o = c + v * w + u, dx = X[o] - x, dz = Z[o] - z, l = dx * dx + dz * dz; if (l < a) { b = a; a = l; } else if (l < b) b = l; } near[q] = Math.sqrt(a); next[q] = Math.sqrt(b) - near[q]; }
    return [near, next];
  };
  const [pore] = cells(26, 0.95), [grit] = cells(41, 1), [cup] = cells(15, 0.6), [, mesh] = cells(13, 0.85), [soft] = cells(17, 1);
  // a maze is waves all of one length and every direction, added up
  const waves = Array.from({ length: 14 }, (_, i) => { const a = (i + 0.7 * random()) / 14 * Math.PI, k = 12.4; return [Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), random() * TAU]; }), turn = Float32Array.from({ length: 1024 }, (_, i) => Math.cos(i / 1024 * TAU));
  const maze = (x, y) => { let s = 0; for (const [a, b, c] of waves) s += turn[Math.floor((a * x + b * y + c / TAU) * 1024) & 1023]; return s / 2.7; };
  const draw = [
    (q) => { const a = pore[q], b = grit[q], h = smooth(0.12, 0.42, a); return [0.45 * h + 0.35 * smooth(0.1, 0.5, b), 0.5 + 0.16 * h + 0.24 * b, 0.6 * (1 - h)]; },
    (q) => { const a = cup[q], ring = Math.exp(-(((a - 0.33) / 0.1) ** 2)), b = grit[q], mouth = smooth(0.24, 0.12, a); return [ring + 0.1 * b, 0.46 + 0.28 * ring - 0.12 * mouth + 0.12 * b, mouth]; },
    (q, x, y) => { const s = maze(x, y), h = smooth(-0.7, 0.55, s), b = grit[q]; return [1.25 * h + 0.1 * b, 0.4 + 0.3 * h + 0.14 * b, 0.8 * smooth(-0.15, -0.75, s)]; },
    (q) => { const web = smooth(0.3, 0.12, mesh[q]); return [web, 0.6, web]; },
    (q) => { const a = soft[q]; return [0.3 * (1 - a), 0.5 + 0.12 * (1 - a), smooth(0.25, 0.1, a) * 0.5]; },
  ];
  draw.forEach((of, k) => {
    const o = k * n * n * 4; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * n + i, [h, tone, mark] = of(q, (i + 0.5) / n, (j + 0.5) / n); H[q] = h; d[o + q * 4 + 2] = 255 * clamp(tone, 0, 1); d[o + q * 4 + 3] = 255 * mark; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * n + i; d[o + q * 4] = 127.5 + 127 * clamp(H[j * n + at(i - 1)] - H[j * n + at(i + 1)], -1, 1); d[o + q * 4 + 1] = 127.5 + 127 * clamp(H[at(j - 1) * n + i] - H[at(j + 1) * n + i], -1, 1); }
  });
  return Object.assign(new THREE.DataArrayTexture(d, n, n, 5), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 2, generateMipmaps: true, needsUpdate: true });
}

// --- its shaders -----------------------------------------------------------------------
const STAND = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uPaint;
centroid varying vec3 vAt, vN;
${SHARED}
void stand(vec3 at) {
  vAt = at; vec4 mvPosition = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const VERTEX = /* glsl */`
uniform sampler2D uItems, uMood, uLand; uniform vec4 uBay;       // the lagoon's middle, how wide the map of moods is (one over), and how far off the last of it is gone
attribute vec4 aShut, aOut, aSkin, aUv;
centroid varying vec3 vUv3; centroid varying vec4 vFlesh, vTip, vLit;
${STAND}
#ifdef LIKE
${LIKENESS_VERTEX}
#endif
void main() {
  int i = int(aUv.z + 0.5); vec4 root = texelFetch(uItems, ivec2(i, 0), 0), flesh = texelFetch(uItems, ivec2(i, 1), 0), tip = texelFetch(uItems, ivec2(i, 2), 0), pose = texelFetch(uItems, ivec2(i, 3), 0);
  float awake = tip.a, seed = root.w; vec3 open = position * ${f(REACH)}, shut = aShut.xyz * ${f(REACH)};
  // how shut it is: each by the mood where it stands, and each lets go of that at a level of its own, so they come open one by one
  vec4 mood = texture2D(uMood, (root.xz + shut.xz - uBay.xy) * uBay.z + 0.5); float each = fract(seed * 7.3 + aShut.w * 5.1), at = 0.06 + 0.62 * each;
  float k = pose.y >= 0.0 ? pose.y : 1.0 - (1.0 - smoothstep(at, at + 0.24, mood.r)) * smoothstep(each * 0.5, each * 0.5 + 0.5, awake);
  vec3 p = mix(open, shut, k), n = normalize(aOut.xyz); float s = sin(pose.x), c = cos(pose.x); p.xz = mat2(c, s, -s, c) * p.xz; n.xz = mat2(c, s, -s, c) * n.xz;
  float far = distance(root.xyz, cameraPosition); p *= smoothstep(uBay.w, uBay.w * 0.84, far);      // (far off it is still growing, so none of it ever just appears)
  // the sea is gone, and still it rolls over them
  float soft = aUv.w / 1024.0 * (1.0 - 0.8 * k) * (0.25 + 0.75 * awake), beat = dot(root.xz, vec2(2.3, 1.7)) + p.x * 1.5; vec2 roll = vec2(sin(uT * 0.62 + beat) + 0.35 * sin(uT * 1.37 + beat * 2.0 + seed * 3.0), 0.7 * cos(uT * 0.47 + beat * 1.3 + seed));
  p.xz += roll * 0.026 * soft + 0.0022 * soft * sin(uT * 2.1 + vec2(each, seed) * 40.0 + p.y * 60.0);
  vec3 w = root.xyz + p; if (pose.z > 0.5) w.y = texture2D(uLand, onMap(w.xz)).r + p.y;
  vec2 by = w.xz - uJ.xz; float near2 = dot(by, by); w.xz += by / sqrt(near2 + 1e-5) * 0.035 * soft * exp(-near2 * 90.0) * smoothstep(0.25, 0.1, abs(w.y - uJ.y - 0.05));      // (the jelly going by leans them aside)
  float light = distance(w, uJ + vec3(0.0, 0.07, 0.0)), sick = mood.b;
  vFlesh = vec4(mix(flesh.rgb, tip.rgb, aSkin.a * 0.55) * (0.8 + 0.4 * each), aSkin.r * awake * (1.0 - 0.9 * sick));
  vTip = vec4(tip.rgb, awake * (1.0 - sick) * pose.w * (0.3 + 0.9 * exp(-light * light * 12.0) + 1.1 * mood.g)); vTip.rgb *= aSkin.g * (1.0 - 0.75 * k);
  vLit = vec4(aSkin.b, texture2D(uPaint, onMap(root.xz)).g * smoothstep(0.24, 0.02, p.y), clamp(mistAt(w, max(0.0, p.y), texture2D(uGlowMap, onMap(root.xz)).a), 0.0, 1.0), sick);
  vUv3 = vec3(aUv.xy / 1024.0, aOut.w); vN = n; stand(w);
  #ifdef LIKE
  likeness(w, flesh.a);      // (how high the brine about it stands)
  #endif
}`;
const LIGHT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
centroid varying vec3 vAt, vN;
${SHARED}
${SKY}
#ifdef LIKE
${LIKENESS_FRAGMENT}
#endif
// how much light a side of it takes that faces n; lit: how open to the sky it is, and how deep in shadow. soft: how much goes through it
vec3 lightOn(vec3 n, vec2 lit_, float soft) {
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * lit_.x * (1.0 - 0.35 * lit_.y) + uMoon * max(0.0, dot(n, uMoonDir) * (0.85 - 0.35 * soft) + 0.15 + 0.35 * soft) * (1.0 - 0.85 * lit_.y) * mix(0.35, 1.0, lit_.x), j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d = dot(j, j);
  return L + uJellyColor * uJellyLight / (d + uJellySoft.x) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d + 1e-6), n))) * mix(0.5, 1.0, lit_.x);
}
void end(vec3 col, vec3 eye, float far, float mist, float alpha) {
  col = mix(col, mistLit(vec3(0.0)), mist); gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const FRAGMENT = /* glsl */`
uniform sampler2DArray uCoral; uniform vec3 uBoneA, uBoneB; uniform vec2 uLook;       // how deep its skin is; how bright its own light
centroid varying vec3 vUv3; centroid varying vec4 vFlesh, vTip, vLit;
${LIGHT}
void main() {
  #include <logdepthbuf_fragment>
  float seen = 1.0;
  #ifdef LIKE
  seen = mirrored(); if (seen < 0.02) discard;
  #else
  ${CLEAR}
  #endif
  vec3 eye = cameraPosition - vAt, n = normalize(vN); float far = length(eye), layer = floor(vUv3.z + 0.5); eye /= far; if (dot(n, eye) < -0.12) n = -n;
  vec4 s = texture(uCoral, vec3(vUv3.xy, layer)); float alpha = 1.0;
  if (layer == ${SKIN.net}.0) { alpha = smoothstep(0.3, 0.62, s.a + 0.12); if (alpha < 0.1) discard; }
  vec3 px = dFdx(vAt), py = dFdy(vAt); vec2 tx = dFdx(vUv3.xy), ty = dFdy(vUv3.xy); vec3 a = cross(py, n), b = cross(n, px), T = a * tx.x + b * ty.x, B = a * tx.y + b * ty.y; n = normalize(n + (T * (s.r * 2.0 - 1.0) + B * (s.g * 2.0 - 1.0)) * inversesqrt(max(dot(T, T), dot(B, B)) + 1e-12) * uLook.x);
  float stain = texture2D(uNoise, vAt.xz * 5.3 + vAt.y * 3.1).g, alive = vFlesh.a * smoothstep(0.12, 0.42, stain + 0.6 * vFlesh.a - 0.25);
  vec3 bone = mix(uBoneA, uBoneB, clamp(s.b * 0.8 + 0.1 + 0.7 * (stain - 0.5), 0.0, 1.0)), col = mix(bone, vFlesh.rgb * (0.3 + 1.05 * s.b) * (0.55 + 0.95 * stain), alive);
  col = mix(col, vec3(dot(col, vec3(0.33))) * vec3(0.95, 0.97, 1.0), 0.8 * vLit.w); col *= (1.0 - 0.3 * s.a * (0.4 + 0.6 * alive) * step(layer, 2.5)) * mix(0.75, 0.66, alive) * (0.4 + 0.6 * vLit.x);
  float rim = pow(1.0 - max(0.0, dot(n, eye)), 3.0);
  col = col * (lightOn(n, vLit.xy, 0.7 * alive) + uSky * rim * 0.35 * vLit.x) + uMoon * pow(max(0.0, dot(n, normalize(eye + uMoonDir))), 24.0) * (0.05 + 0.16 * alive) * (1.0 - vLit.y) * vLit.x;
  col += (vTip.rgb * (0.5 + 0.8 * s.b + 0.6 * s.a * step(0.5, layer)) + vFlesh.rgb * alive * s.a * step(0.5, layer) * step(layer, 2.5) * 0.7) * vTip.a * uLook.y * uEmit;
  end(col, eye, far, vLit.z, alpha * seen);
}`;
// a fish: aAt (where, how long), aGo (which way, up or down, how its tail beats, how it bends), aTint (its colours, and how pale the corruption has left it)
const FISH_VERTEX = /* glsl */`
attribute vec4 aAt, aGo, aTint; attribute vec3 aPart;       // aPart: which of its colours, how much it beats, how thin it is (a fin)
uniform vec3 uBack[4], uBelly[4], uMark[4];
centroid varying vec3 vTint; centroid varying vec2 vFin;
${STAND}
void main() {
  vec3 p = position, n = normal; float beat = aPart.y * (0.055 * sin(aGo.z - p.x * 5.0) + 0.02 * sin(aGo.z)) - aGo.w * p.x * p.x * 0.5; p.z += beat * (1.0 + 0.6 * abs(aGo.w));
  float s = sin(aGo.y), c = cos(aGo.y); p.xy = mat2(c, s, -s, c) * p.xy; n.xy = mat2(c, s, -s, c) * n.xy; s = sin(aGo.x); c = cos(aGo.x); p.xz = mat2(c, s, -s, c) * p.xz; n.xz = mat2(c, s, -s, c) * n.xz;
  int i = int(aTint.x + 0.5); float side = smoothstep(-0.12, 0.13, position.y); vTint = aPart.x > 1.5 ? vec3(0.012) : mix(mix(uBelly[i], uBack[i], side), uMark[i], aPart.x); vTint = mix(vTint, vec3(0.42, 0.44, 0.46), aTint.y);
  vFin = vec2(aPart.z, texture2D(uPaint, onMap(aAt.xz)).g); vN = n; stand(aAt.xyz + p * aAt.w);
}`;
const FISH_FRAGMENT = /* glsl */`
centroid varying vec3 vTint; centroid varying vec2 vFin;
${LIGHT}
void main() {
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vAt, n = normalize(vN); float far = length(eye); eye /= far; if (dot(n, eye) < 0.0) n = -n;
  vec3 col = vTint * (lightOn(n, vec2(1.0, vFin.y * 0.4), 0.3 + 0.6 * vFin.x) + 0.12 * uSky) + (uMoon * 0.4 + uJellyColor * uJellyLight / (dot(uJ - vAt, uJ - vAt) + 0.02) * 0.25) * pow(max(0.0, dot(n, normalize(eye + uMoonDir))), 18.0) * (1.0 - vFin.x);
  end(col, eye, far, 0.0, 1.0);
}`;
// a bead of spawn, or a grain of what a clam blows out: aAt (where, how big), aTint (its colour, how much of it is there)
const BEAD_VERTEX = /* glsl */`
attribute vec4 aAt, aTint; centroid varying vec2 vOn; centroid varying vec4 vTint;
${STAND}
void main() { vOn = position.xy; vTint = aTint; vN = vec3(0.0, 1.0, 0.0); vec3 x = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); stand(aAt.xyz + (x * position.x + y * position.y) * aAt.w); }`;
const BEAD_FRAGMENT = /* glsl */`
centroid varying vec2 vOn; centroid varying vec4 vTint;
${LIGHT}
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vOn); if (r > 1.0) discard; vec3 eye = cameraPosition - vAt; float far = length(eye), dust = step(1.5, vTint.a), much = vTint.a - 2.0 * dust; vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt;
  vec3 col = vTint.rgb * mix(0.55 * uEmit * (1.0 + 2.0 * exp(-dot(j, j) * 14.0)), 0.75, dust); float a = much * mix(smoothstep(1.0, 0.15, r) * 0.35 + smoothstep(0.5, 0.3, r) * 0.65, pow(1.0 - r, 1.5) * 0.4, dust);
  end(col, eye / far, far, 0.0, 1.0); gl_FragColor *= vec4(vec3(a), a * mix(0.55, 1.0, dust));
}`;

function fishShape() {
  const at = [], out = [], part = [], ix = [], ring = [[0.5, 0.012, 0.01], [0.41, 0.075, 0.05], [0.26, 0.13, 0.078], [0.06, 0.15, 0.08], [-0.16, 0.1, 0.05], [-0.33, 0.042, 0.02], [-0.4, 0.034, 0.01]], put = (x, y, z, n, c, b, thin) => { at.push(x, y, z); out.push(...n); part.push(c, b, thin); return at.length / 3 - 1; };
  ring.forEach(([x, h, w], i) => { for (let j = 0; j <= 7; j++) { const a = j / 7 * TAU, y = Math.sin(a), z = Math.cos(a); put(x, y * h, z * w, [x > 0.3 ? 0.4 : 0, y, z * 1.6], i === 2 || i === 4 ? 0.85 : 0, 0.15 + 1.1 * Math.max(0, 0.35 - x), 0); if (i && j < 7) { const q = i * 8 + j; ix.push(q - 8, q, q - 7, q - 7, q, q + 1); } } });
  const fin = (list, c, b) => { const k = list.map(([x, y, z = 0]) => put(x, y, z, [0, 0.25, 1], c, b, 1)); for (let i = 1; i < k.length - 1; i++) ix.push(k[0], k[i], k[i + 1]); };
  fin([[-0.37, 0], [-0.47, 0.06], [-0.63, 0.17], [-0.56, 0.02], [-0.53, 0]], 0.7, 1.4); fin([[-0.37, 0], [-0.47, -0.06], [-0.61, -0.15], [-0.56, -0.02], [-0.53, 0]], 0.7, 1.4);
  fin([[0.27, 0.11], [0.17, 0.23], [-0.02, 0.235], [-0.2, 0.15], [-0.25, 0.07], [0, 0.12]], 0.5, 0.5); fin([[-0.02, -0.13], [-0.14, -0.2], [-0.27, -0.11], [-0.22, -0.06]], 0.5, 0.7);
  for (const s of [-1, 1]) { fin([[0.2, -0.02, 0.07 * s], [0.07, -0.05, 0.17 * s], [0.03, -0.1, 0.14 * s], [0.13, -0.06, 0.07 * s]], 0.35, 0.2); fin([[0.385, 0.045, 0.054 * s], [0.355, 0.062, 0.062 * s], [0.325, 0.042, 0.072 * s], [0.355, 0.022, 0.066 * s]], 2, 0.15); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 3)); g.setIndex(ix);
  return g;
}

// --- where it all grows ----------------------------------------------------------------
// what stops the jelly, as plain shapes: a head is a dome (and a bug climbs it), a table a slab on a leg, the rest a post no wider than what is seen of it
const POSTS = { staghorn: [0.3, 0.75], elkhorn: [0.22, 0.7], lettuce: [0.42, 0.7], sponge: [0.42, 0.8], fingers: [0.78, 0.85] };
function plant({ land, start, ways }, R, p) {
  const B = between(R), n = noise(R, 16), all = [], from = (list) => { let i = Math.floor(R() * list.length); return () => list[i++ % list.length]; }, colours = {};
  const tint = (kind) => { const c = (colours[kind] ||= from(LOOK.list('shore-reef-' + kind, ['#7fae9f', '#c4f2dc']).join(' ').match(/\S+ \S+/g)))(); return c.split(' ').map((h) => new THREE.Color(h).convertSRGBToLinear()); };      // (each kind goes round its pairs of colours, so none comes up again and again)
  const room = (x, z, r, near) => Math.max(Math.abs(x), Math.abs(z)) < PLAY - 0.04 && Math.hypot(x - start.x, z - start.z) > 0.4 + r && all.every((o) => Math.hypot(o.x - x, o.z - z) > (o.r + r) * near);
  // tall: how high it is to be; wide: how far it reaches from its root (m), by its kind if not given
  const put = (name, x, z, tall, { near = 0.7, lean = null, wide, ...more } = {}) => {
    const kind = name.split(':')[0]; wide ??= { staghorn: 0.66 * tall, elkhorn: 0.6 * tall, table: 0.05 + 0.45 * tall, lettuce: 1.05 * tall, fan: 0.72 * tall, whips: 0.09, sponge: 0.05 + 0.2 * tall, fingers: 0.9 * tall, cups: 1.2 * tall, daisies: tall, anemone: 0.75 * tall, feathers: 0.6 * tall, rubble: 0.09, treeworms: 0.02 }[kind] ?? tall;
    const r = wide * ({ crust: 0, fan: 0.35, whips: 0.5, rubble: 0.4, staghorn: 0.8, table: 0.9, starfish: 0.8 }[kind] ?? 1); if (near && !room(x, z, r, near)) return null;
    const y = land.at(x, z), at = (a, b) => land.at(x + a, z + b) - y, make = KINDS[kind](R, { tall, wide, at, n, ...more }), [flesh, tip] = tint(kind), it = { kind, x, y, z, r, tall, wide, lean, make, flesh, tip, tops: make.tops, own: R(), awake: 1, grades: [], yaw: 0, shut: -1, lies: 0, shine: 1, ...more };
    all.push(it); return it;
  };
  const head = (x, z, tall, o = {}) => { const wide = tall * B(1.05, 1.5), layer = R() < 0.6 ? SKIN.brain : SKIN.cups, it = put('head', x, z, tall, { wide, layer, bare: B(0.2, 0.42), ...o }); if (it && tall > 0.075 && !o.flat && R() < 0.75) { const spots = Array.from({ length: 3 + Math.floor(R() * 4) }, () => { const a = B(0, TAU), e = B(0.15, 1), s = Math.sin(e), c = Math.cos(e); return [Math.cos(a) * s * wide * 1.02, tall * (0.86 * c - 0.1), Math.sin(a) * s * wide * 1.02, Math.cos(a) * s, c, Math.sin(a) * s]; }); put('treeworms', x, z, tall, { near: 0, spots }); } return it; };
  const spread = (x, z, wide) => put('crust', x, z, 0.012, { near: 0, wide, layer: R() < 0.35 ? SKIN.brain : R() < 0.5 ? SKIN.cups : SKIN.pores });
  const grow = (name, x, z, tall, o) => (name === 'head' ? head(x, z, tall, o) : put(name, x, z, tall, o));
  const back = p.a + Math.PI, bx = Math.cos(back), bz = Math.sin(back), high = from(['table', 'staghorn', 'elkhorn', 'fan', 'table', 'sponge']), low = from(['head', 'lettuce', 'fingers', 'daisies', 'head', 'staghorn']), side = from(['anemone', 'fingers', 'cups', 'feathers', 'head', 'whips', 'daisies', 'lettuce', 'anemone', 'fan', 'cups', 'sponge']), wall = from(['fan', 'table', 'whips', 'elkhorn', 'head', 'sponge', 'staghorn']), hem = from(['fingers', 'cups', 'lettuce', 'anemone', 'head', 'feathers', 'daisies']);
  const HIGH = { anemone: 0.075, cups: 0.05, feathers: 0.085, daisies: 0.078, fingers: 0.075, head: 0.065, lettuce: 0.085, whips: 0.2, fan: 0.16, sponge: 0.1, staghorn: 0.12, table: 0.13, elkhorn: 0.15 };
  // the knolls: one great piece on each, tall at the back and low in front, so it stands in tiers from the way in; and smaller ones down its sides
  for (const q of p.knolls) {
    const deep = ((q.x - p.x) * bx + (q.z - p.z) * bz) / p.r, tall = mix(0.1, 0.3, smooth(-0.55, 0.5, deep)) * B(0.85, 1.15), name = tall > 0.165 ? high() : low(); grow(name, q.x + B(-0.02, 0.02), q.z + B(-0.02, 0.02), name === 'head' ? Math.min(tall * 0.72, 0.8 * q.r) : tall);
    for (let k = 0, a0 = B(0, TAU); k < 5; k++) { const a = a0 + (k + B(-0.3, 0.3)) / 5 * TAU, d = q.r * B(0.2, 0.8); spread(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, B(0.04, 0.085)); }
    for (let k = 0, n = Math.round(3 + 20 * q.r), a0 = B(0, TAU); k < n; k++) { const a = a0 + (k + B(-0.3, 0.3)) / n * TAU, d = q.r * B(0.72, 1.12), s = side(); grow(s, q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, HIGH[s] * B(0.8, 1.25), { near: 0.62, lean: [Math.cos(a) * 0.3, Math.sin(a) * 0.3], face: a }); }
  }
  for (const [i, q] of p.saddles.entries()) { spread(q.x + B(-0.04, 0.04), q.z + B(-0.04, 0.04), B(0.05, 0.085)); if (i % 2) continue; const s = hem(), a = B(0, TAU); grow(s, q.x + Math.cos(a) * q.r * 0.7, q.z + Math.sin(a) * q.r * 0.7, HIGH[s] * B(0.7, 1), { near: 0.62 }); }
  // the lagoon's wall: high all along the far side, a hem of small ones by the way in
  for (let k = 0; k < 20; k++) { const a = back + (k + B(-0.3, 0.3)) / 20 * TAU, off = Math.abs(wrap(a - back)); if (off > 2.75) { spread(p.x + Math.cos(a) * (p.r + B(-0.05, 0.09)), p.z + Math.sin(a) * (p.r + B(-0.05, 0.09)), B(0.06, 0.11)); continue; } const d = p.r + B(-0.07, 0.03), s = off < 1.5 ? wall() : hem(); if (k % 2) spread(p.x + Math.cos(a) * (d - 0.03), p.z + Math.sin(a) * (d - 0.03), B(0.06, 0.11)); grow(s, p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, off < 1.5 ? HIGH[s] * B(1.05, 1.7) : HIGH[s] * B(0.8, 1.15), { near: 0.66, lean: [-Math.cos(a) * 0.18, -Math.sin(a) * 0.18], face: a + Math.PI }); }
  // on its bed
  const bed = (d0, d1, near, fn) => { for (let t = 0; t < 40; t++) { const a = B(0, TAU), d = p.r * B(d0, d1), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (p.knolls.some((q) => Math.hypot(q.x - x, q.z - z) < q.r * near) || land.slope(x, z) > 0.55) continue; const it = fn(x, z, a); if (it) return it; } return null; };
  for (let i = 0; i < 2; i++) bed(0.1, 0.75, 1.15, (x, z, a) => put('clam', x, z, B(0.055, 0.075), { near: 0.85, face: B(0, TAU), shine: 1.2 }));
  for (let i = 0; i < 3; i++) bed(0.2, 0.8, 1, (x, z) => put('starfish', x, z, B(0.028, 0.036), { near: 0.5, lies: 1, yaw: B(0, TAU) }));
  for (let i = 0; i < 2; i++) bed(0.2, 0.75, 1.1, (x, z) => head(x, z, B(0.045, 0.06), { wide: B(0.07, 0.1), flat: 0.62, near: 0.85 }));
  for (let i = 0; i < 9; i++) bed(0.1, 0.95, 0.9, (x, z) => { const s = i < 6 ? 'rubble' : 'feathers'; return put(s, x, z, HIGH[s] ?? 0.02, { near: 0.6 }); });
  // and the dead, round about: what there was of the reef before the sea went
  const far = from(['head', 'staghorn', 'fingers', 'table', 'rubble', 'lettuce', 'fan', 'head', 'elkhorn', 'cups', 'rubble', 'sponge', 'daisies', 'whips']), clear = (x, z, r) => land.shore(x, z) > 0.05 && land.slope(x, z) < 0.6 && ways.every((l) => l.every(([a, b]) => Math.hypot(a - x, b - z) > 0.13 + r)) && land.river.every((q) => Math.hypot(q.x - x, q.z - z) > q.half + 0.03 + r) && land.places.every((q) => q === p || Math.hypot(q.x - x, q.z - z) > q.r + r);
  for (let i = 0, n = 0, s = far(); i < 300 && n < 14; i++) { const a = B(0, TAU), d = p.r + B(0.32, 0.8), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (!clear(x, z, 0.08)) continue; if (grow(s, x, z, (HIGH[s] ?? 0.02) * B(0.8, 1.25), { near: 1, face: B(0, TAU) })) { n++; s = far(); } }
  return all;
}

// shapes no one sees, all in one mesh: { x, y, z, g }
function solid(root, list, crawl) {
  const at = [], ix = []; for (const { x, y, z, g } of list) { const n = at.length / 3, q = g.attributes.position; for (let i = 0; i < q.count; i++) at.push(q.getX(i) + x, q.getY(i) + y, q.getZ(i) + z); for (let i = 0; i < g.index.count; i++) ix.push(g.index.getX(i) + n); g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ visible: false })); m.name = 'coral'; m.userData.noCollide = true; m.userData.noCameraFade = false; m.userData.crawl = crawl; root.add(m); return m;      // (the camera goes through it: what is in the way thins out, CLEAR)
}

// --- the reef --------------------------------------------------------------------------
const FAR = 4.3, NEAR = [1.05, 2.1], MOST = 31000;      // m: how far off the last of it is seen, and where it goes from fine to plain and from plain to plainest; triangles of it at the most
const FISH = 13, BEADS = 110, WAVES = 8;
const _view = new THREE.Frustum(), _vp = new THREE.Matrix4(), _ball = new THREE.Sphere(), _at = new THREE.Vector3();

class Reef {
  constructor(ctx, p) {
    const R = this.random = rng(ctx.seed * 131 + 409), { land, root } = ctx; Object.assign(this, { name: 'reef', ctx, p, land, B: between(R) });
    const tide = this.tide = mostlyBy(land, p.x, p.z, p.r), all = this.items = plant(ctx, R, p);
    for (const it of all) { const own = mostlyBy(land, it.x, it.z, 0.25); it.tide = own > -1 ? own : tide; }      // (each stands in the water about it: a pool of the reef's may lie higher than the lagoon)
    this.draw(); this.stand();
    this.shut = new Float32Array(MOOD * MOOD); this.hold = new Float32Array(MOOD * MOOD); this.front = new Float32Array(MOOD * MOOD); this.sick = new Float32Array(MOOD * MOOD); this.own = Float32Array.from({ length: MOOD * MOOD }, R);
    this.waves = Array.from({ length: WAVES }, () => ({ x: 0, z: 0, r: 0, reach: 0, speed: 1, hold: 0, on: false }));
    this.clams = all.filter((i) => i.kind === 'clam').map((it) => ({ it, open: 1, held: 0, own: R() * 9 })); this.stars = all.filter((i) => i.kind === 'starfish').map((it, i) => ({ it, to: null, wait: 2 * i, go: 0, clam: i ? null : 0 }));
    this.spawners = all.filter((i) => ['staghorn', 'table', 'head', 'elkhorn', 'fingers', 'lettuce'].includes(i.kind)); this.dens = all.filter((i) => ['staghorn', 'table', 'elkhorn', 'lettuce', 'fan', 'sponge'].includes(i.kind) && Math.hypot(i.x - p.x, i.z - p.z) < p.r + 0.1);
    this.posts = all.filter((i) => i.kind in POSTS || i.kind === 'head').map((i) => ({ x: i.x, z: i.z, r: i.kind === 'head' ? i.wide : i.wide * POSTS[i.kind][0], top: i.y + i.tall }));
    this.shoal(); this.last = new THREE.Vector3(9, 0, 9); this.still = 0; this.walked = 0; this.slow = 0; this.next = 2; this.calm = 9; this.inside = false;
    ctx.perches.push(...all.filter((i) => ['staghorn', 'table', 'elkhorn'].includes(i.kind) && i.tall > 0.13).sort((a, b) => b.y + b.tall - a.y - a.tall).slice(0, 5).map((i) => ({ x: i.x, y: i.y + i.tall, z: i.z })));
    for (const i of all) if (i.kind !== 'treeworms' && i.kind !== 'starfish' && i.kind !== 'crust') ctx.rooted.push({ x: i.x, z: i.z, r: Math.min(i.r, 0.16), tall: i.tall });
    bus.on('land', ({ pos, drop }) => { if (this.far(pos) > p.r + 0.6) return; const hard = drop > 0.08; this.wave(pos.x, pos.z, hard ? 3.2 : 0.32, hard ? 1 : 1.4, hard ? 1.9 : 0.8); this.scare(pos.x, pos.z, hard ? 1.4 : 0.35); });
    bus.on('impact', ({ pos }) => { if (this.far(pos) < p.r + 0.3) { this.wave(pos.x, pos.z, 0.4, 1.4, 1); this.scare(pos.x, pos.z, 0.6); } });
    this.sleep();
  }
  far(q) { return Math.hypot(q.x - this.p.x, q.z - this.p.z); }

  // --- drawing it
  draw() {
    const { items, ctx: { root, uniforms, land }, p } = this, S = new Cast(150000);
    for (const q of [2, 1, 0]) items.forEach((it, i) => { S.piece = i; S.lean = it.lean; const from = S.m; it.make(S, q); it.grades[q] = { from, count: S.m - from }; });
    this.corners = S.n; this.all = S.ix.slice(0, S.m); const n = S.n;
    this.table = new Float32Array(items.length * 16); const T = this.table, t = this.rows = new THREE.DataTexture(T, items.length, 4, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter;
    items.forEach((it, i) => { const o = i * 4, w = items.length * 4; T.set([it.x, it.y, it.z, it.own], o); T.set([it.flesh.r, it.flesh.g, it.flesh.b, it.tide], w + o); T.set([it.tip.r, it.tip.g, it.tip.b, 1], 2 * w + o); T.set([it.yaw, it.shut, it.lies, it.shine], 3 * w + o); }); t.needsUpdate = true;
    this.mood = new Uint8Array(MOOD * MOOD * 4); const m = this.moodMap = new THREE.DataTexture(this.mood, MOOD, MOOD, THREE.RGBAFormat); m.minFilter = m.magFilter = THREE.LinearFilter; m.needsUpdate = true;
    const own = { ...uniforms, uItems: { value: t }, uMood: { value: m }, uCoral: { value: skins() }, uBay: { value: new THREE.Vector4(p.x, p.z, 0.5 / WIDE, FAR) }, uBoneA: { value: lit('shore-reef-bone-dark', '#6b665f') }, uBoneB: { value: lit('shore-reef-bone', '#d8cfbd') }, uLook: { value: new THREE.Vector2(...LOOK.nums('shore-reef-look', [0.8, 1.4])) } };
    // (uPaint, uGlowMap and uLand get their pictures later, so the shaders share the shore's own holders of them)
    const put = { position: new THREE.BufferAttribute(S.at.slice(0, n * 4), 4, true), aShut: new THREE.BufferAttribute(S.shut.slice(0, n * 4), 4, true), aOut: new THREE.BufferAttribute(S.out.slice(0, n * 4), 4), aSkin: new THREE.BufferAttribute(S.skin.slice(0, n * 4), 4, true), aUv: new THREE.BufferAttribute(S.uv.slice(0, n * 4), 4) };
    const make = (name, most, more) => {
      const g = new THREE.InstancedBufferGeometry(); for (const [k, a] of Object.entries(put)) g.setAttribute(k, a);
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(most * 3), 1).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms: own, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, ...more })); mesh.name = name; mesh.frustumCulled = false; mesh.userData.noCollide = mesh.userData.noCameraFade = true; root.add(mesh); return mesh;
    };
    const { renderOrder, ...clearly } = LIKENESS; this.mesh = make('reef', MOST, SOFT_EDGE); this.like = make('reef in the brine', 6000, { ...clearly, forceSinglePass: true, defines: { LIKE: '' } }); this.like.renderOrder = renderOrder;
    this.seen = new Int8Array(items.length * 2).fill(-2); this.now = new Int8Array(items.length * 2); this.dist = new Float32Array(items.length);
    for (const it of items) it.wet = this.far(it) < p.r + 0.05 && it.kind !== 'rubble' && it.kind !== 'crust' && it.kind !== 'starfish' && it.y + it.tall > it.tide + 0.02;
    const live = (names, n) => { const o = {}; for (const k of names) { o[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); } return o; }, small = (name, g, atts, vertexShader, fragmentShader, more) => { for (const [k, a] of Object.entries(atts)) g.setAttribute(k, a); g.instanceCount = 0; const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms: { ...own, ...more.uniforms }, vertexShader, fragmentShader, side: THREE.DoubleSide, ...more.look })); m.name = name; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); return m; }, four = (k, d) => ({ value: LOOK.list('shore-reef-fish-' + k, d).map((c) => new THREE.Color(c).convertSRGBToLinear()) });
    this.fishAt = live(['aAt', 'aGo', 'aTint'], FISH); this.fishMesh = small('reef fish', fishShape(), this.fishAt, FISH_VERTEX, FISH_FRAGMENT, { uniforms: { uBack: four('back', ['#2f6f78', '#46618f', '#8a7a5a', '#3f7d63']), uBelly: four('belly', ['#d8cf9f', '#cfd3cf', '#e6cfab', '#d9d7b8']), uMark: four('mark', ['#e3cf8c', '#1f2c4a', '#48658f', '#e0c98f']) } });
    const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); quad.setIndex([0, 1, 2, 2, 1, 3]);
    this.beadAt = live(['aAt', 'aTint'], BEADS); this.beadMesh = small('reef spawn', quad, this.beadAt, BEAD_VERTEX, BEAD_FRAGMENT, { look: { transparent: true, depthWrite: false, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } });
    this.beads = Array.from({ length: BEADS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, life: 1, size: 0, dust: 0, own: this.random() })); this.bead = 0; this.spawnColour = lit('shore-reef-spawn', '#e2c98a'); this.dustColour = lit('shore-reef-dust', '#b9b4a6'); this.clamGlow = new THREE.Color(LOOK.color('shore-reef-clam-light', '#7fd8cc'));
  }
  // what of it the camera sees, and how finely
  pick(camera, low) {
    camera.updateMatrixWorld(); _view.setFromProjectionMatrix(_vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const eye = camera.matrixWorld.elements, { items, now, seen, dist } = this, n = items.length;
    for (let i = 0; i < n; i++) { const it = items[i], d = Math.hypot(it.x - eye[12], it.y - eye[13], it.z - eye[14]); _ball.center.set(it.x, it.y + it.tall * 0.5, it.z); _ball.radius = Math.max(it.tall * 0.6, it.wide) + 0.12; dist[i] = d < FAR && _view.intersectsSphere(_ball) ? d : -1; }
    let near = low ? 0.6 : 1; for (let t = 0; t < 12; t++, near *= 0.86) { let sum = 0; for (let i = 0; i < n; i++) { const d = dist[i], g = now[i] = d < 0 ? -1 : d < NEAR[0] * near ? 2 : d < NEAR[1] * near ? 1 : 0; if (g >= 0) sum += items[i].grades[g].count; } if (sum <= MOST * 3) break; }
    let room = 18000; for (let i = 0; i < n; i++) { const d = dist[i], it = items[i], g = d < 0 || d > 2.7 || !it.wet || low ? -1 : d < 0.9 ? 1 : 0; now[n + i] = g >= 0 && (room -= it.grades[g].count) > 0 ? g : -1; }
    let same = true; for (let i = 0; i < 2 * n; i++) if (now[i] !== seen[i]) { same = false; seen[i] = now[i]; } if (same) return;
    this.fill(this.mesh.geometry, 0); this.fill(this.like.geometry, n);
  }
  fill(g, o) {
    const a = g.index; let m = 0; for (let i = 0; i < this.items.length; i++) { const q = this.now[o + i]; if (q < 0) continue; const { from, count } = this.items[i].grades[q]; if (m + count > a.array.length) break; a.array.set(this.all.subarray(from, from + count), m); m += count; }
    g.setDrawRange(0, m); g.instanceCount = m ? 1 : 0; if (m) upload(a, m);
  }
  // what of it stops the jelly
  stand() {
    const posts = [], domes = [];
    for (const { kind, x, y, z, tall, wide, tops } of this.items) {
      if (kind === 'head') { const g = new THREE.SphereGeometry(1, 9, 5, 0, TAU, 0, 1.9); g.scale(wide * 0.98, tall * 0.86, wide * 0.98); domes.push({ x, y: y - tall * 0.08, z, g }); }
      else if (kind in POSTS) { const [w, h] = POSTS[kind]; posts.push({ x, y: y + tall * h / 2 - 0.02, z, g: new THREE.CylinderGeometry(wide * w * 0.85, wide * w, tall * h + 0.04, 8) }); }
      else if (kind === 'table') { posts.push({ x, y: y + tall * 0.45, z, g: new THREE.CylinderGeometry(tall * 0.1, tall * 0.13, tall * 0.95, 7) }); for (const t of tops) posts.push({ x: x + t.x, y: y + t.y + 0.001, z: z + t.z, g: new THREE.CylinderGeometry(t.r * 0.94, t.r * 0.8, 0.014, 10) }); }
    }
    this.solids = [solid(this.ctx.root, posts, false), solid(this.ctx.root, domes, true)];
  }
  // its shadows on the ground: a dark foot, and what the moon throws behind it
  shade(q, px, m) {
    const { x: mx, y: my, z: mz } = this.ctx.moonAt; q.save(); q.lineCap = 'round'; q.filter = 'blur(3px)';
    const R = Math.max(...this.items.map((o) => Math.hypot(o.x - this.p.x, o.z - this.p.z) + o.tall * 0.8 / Math.max(0.25, my) + o.wide * 2)) + 12 / m; q.beginPath(); q.rect(Math.floor(px(this.p.x - R)), Math.floor(px(this.p.z - R)), Math.ceil(R * 2 * m), Math.ceil(R * 2 * m)); q.clip();   // (each blur stays on the reef's own patch: shore.js paint)
    for (const { kind, x, z, tall, wide } of this.items) { if (kind === 'treeworms' || kind === 'starfish' || kind === 'crust') continue; const thin = { fan: 0.35, whips: 0.18, staghorn: 0.62, elkhorn: 0.55, sponge: 0.6, rubble: 0.4 }[kind] ?? 0.9, long = tall * 0.8 / Math.max(0.25, my); q.strokeStyle = `rgb(0,${kind === 'rubble' ? 30 : 74},0)`; q.lineWidth = Math.max(2, wide * thin * 1.7 * m); q.beginPath(); q.moveTo(px(x), px(z)); q.lineTo(px(x - mx * long), px(z - mz * long)); q.stroke(); q.fillStyle = 'rgb(0,58,0)'; q.beginPath(); q.arc(px(x), px(z), wide * thin * 1.05 * m, 0, TAU); q.fill(); }
    q.restore();
  }

  // the light that lies about it: `map` is the shore's glow map (rgb light, a mist), n squares a side
  light(map, n) {
    const c = lit('shore-reef-light', '#3fae9f'); for (const it of this.items) { const much = { anemone: 0.7, daisies: 0.8, fingers: 0.5, cups: 0.5, whips: 0.4, staghorn: 0.6, clam: 1, sponge: 0.5, head: 0.35, table: 0.4 }[it.kind]; if (!much || this.far(it) > this.p.r + 0.05) continue; const r = 2 + it.wide / CELL, I = (it.x + HALF) / CELL - 0.5, J = (it.z + HALF) / CELL - 0.5; for (let j = Math.max(0, Math.ceil(J - r)); j <= Math.min(n - 1, J + r); j++) for (let i = Math.max(0, Math.ceil(I - r)); i <= Math.min(n - 1, I + r); i++) { const k = much * smooth(r, 0, Math.hypot(i - I, j - J)) * 60, o = (j * n + i) * 4; map[o] = Math.min(255, map[o] + c.r * k); map[o + 1] = Math.min(255, map[o + 1] + c.g * k); map[o + 2] = Math.min(255, map[o + 2] + c.b * k); } }
  }

  // --- how shut it is
  // x, z: where; r: how far about; hold: s that it stays shut; sick: a bug's doing
  hit(x, z, r, hold, sick = 0) {
    const k = MOOD / (2 * WIDE), X = (x - this.p.x + WIDE) * k - 0.5, Z = (z - this.p.z + WIDE) * k - 0.5, q = r * k;
    for (let j = Math.max(1, Math.ceil(Z - q)); j <= Math.min(MOOD - 2, Z + q); j++) for (let i = Math.max(1, Math.ceil(X - q)); i <= Math.min(MOOD - 2, X + q); i++) { const c = j * MOOD + i; if ((i - X) ** 2 + (j - Z) ** 2 > q * q) continue; if (this.hold[c] <= 0 && this.shut[c] < 0.5) this.front[c] = sick ? 0 : 1; this.hold[c] = Math.max(this.hold[c], hold * (0.7 + 0.6 * this.own[c])); if (sick) this.sick[c] = Math.min(1, this.sick[c] + sick); }
  }
  // a wave of it, running out from a spot
  wave(x, z, reach, speed, hold) { const w = this.waves.find((o) => !o.on) || this.waves[0]; Object.assign(w, { x, z, reach, speed, hold, r: 0, on: true }); }
  // 1 where what grows there is as open as it goes, 0 shut
  openAt(x, z) { const k = MOOD / (2 * WIDE), i = Math.floor((x - this.p.x + WIDE) * k), j = Math.floor((z - this.p.z + WIDE) * k); return i < 0 || j < 0 || i >= MOOD || j >= MOOD ? 1 : 1 - this.shut[j * MOOD + i]; }
  feel(dt) {
    const { shut, hold, front, sick, own, mood, p } = this, k = MOOD / (2 * WIDE);
    for (const w of this.waves) if (w.on) {
      const was = w.r; w.r += w.speed * dt; const X = (w.x - p.x + WIDE) * k - 0.5, Z = (w.z - p.z + WIDE) * k - 0.5, q = Math.min(w.r, w.reach) * k + 1;
      for (let j = Math.max(1, Math.ceil(Z - q)); j <= Math.min(MOOD - 2, Z + q); j++) for (let i = Math.max(1, Math.ceil(X - q)); i <= Math.min(MOOD - 2, X + q); i++) { const c = j * MOOD + i, d = Math.hypot(i - X, j - Z) / k + 0.05 * (own[c] - 0.5); if (d > w.r || d <= was - 0.03 || d > w.reach) continue; if (hold[c] <= 0 && shut[c] < 0.5) front[c] = 1; hold[c] = Math.max(hold[c], w.hold * (0.7 + 0.6 * own[c])); }
      for (const c of this.clams) { const d = Math.hypot(c.it.x - w.x, c.it.z - w.z); if (w.reach > 1 && d <= w.r && d > was) this.snap(c); }
      if (w.r > w.reach) w.on = false;
    }
    for (let c = 0; c < MOOD * MOOD; c++) {
      if (hold[c] > 0) { hold[c] -= dt; shut[c] = Math.min(1, shut[c] + dt * 8); } else if (shut[c] > 0) shut[c] = Math.max(0, shut[c] - dt * 0.27);
      if (front[c] > 0) front[c] = Math.max(0, front[c] - dt * 2.6); if (sick[c] > 0) sick[c] = Math.max(0, sick[c] - dt * 0.22);
      const o = c * 4; mood[o] = 255 * shut[c]; mood[o + 1] = 255 * front[c] * front[c]; mood[o + 2] = 255 * sick[c];
    }
    this.moodMap.needsUpdate = true;
  }

  // --- its animals
  snap(c, hard = 0.4) {
    if (c.held > 0) return; const { x, y, z, wide } = c.it, open = c.open; c.held = this.B(3.2, 6); this.wave(x, z, 0.16, 0.9, 0.7);
    if (open > 0.4) { for (let i = 0; i < 11; i++) { const a = this.B(0, TAU); this.loose(x + Math.cos(a) * wide * 0.5, y + wide * 0.75, z + Math.sin(a) * wide * 0.5, Math.cos(a) * this.B(0.04, 0.14), this.B(0.08, 0.2), Math.sin(a) * this.B(0.04, 0.14), this.B(0.6, 1.1), this.B(0.008, 0.015), 1); } bus.emit('shore_sound', { what: 'shell-tap', pos: _at.set(x, y, z), hard }); }
  }
  // one bead, or a grain of dust
  loose(x, y, z, vx, vy, vz, life, size, dust = 0) { const b = this.beads[this.bead = (this.bead + 1) % BEADS]; b.x = x; b.y = y; b.z = z; b.vx = vx; b.vy = vy; b.vz = vz; b.t = 0; b.life = life; b.size = size; b.dust = dust; }
  spawn(it, n) { const { B } = this; for (let i = 0; i < n; i++) { const a = B(0, TAU), d = it.wide * 0.8 * Math.sqrt(this.random()); this.loose(it.x + Math.cos(a) * d, it.y + it.tall * B(0.7, 1.02), it.z + Math.sin(a) * d, B(-0.008, 0.008), B(0.02, 0.05), B(-0.008, 0.008), B(4, 8.5), B(0.0019, 0.0032)); } }
  shoal() {
    const { B, p } = this; this.fish = Array.from({ length: FISH }, (_, i) => { const a = B(0, TAU), d = p.r * Math.sqrt(this.random()) * 0.8, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, y = Math.max(this.land.at(x, z), this.tide) + B(0.1, 0.3); return { x, y, z, vx: 0, vy: 0, vz: 0, yaw: a, pitch: 0, beat: B(0, 9), bend: 0, long: [0.052, 0.04, 0.046, 0.036][i % 4] * B(0.88, 1.15), tint: i % 4, own: this.random(), state: 'roam', t: B(0, 3), gx: x, gy: y, gz: z, den: null, sick: 0 }; });
  }
  // what is near dives into the coral, each into the best place away from it
  scare(x, z, r) { for (const f of this.fish) if (Math.hypot(f.x - x, f.z - z) < r) this.hide(f, x, z); }
  hide(f, x, z) {
    if (f.state === 'hide') { f.t = Math.max(f.t, this.B(1.2, 2.5)); return; }
    let best = null, least = 1e9; for (const d of this.dens) { const s = Math.hypot(d.x - f.x, d.z - f.z) - 0.8 * Math.min(0.8, Math.hypot(d.x - x, d.z - z)) + 0.12 * ((f.own * 7 + d.own) % 1); if (s < least) { least = s; best = d; } }
    if (!best) return; const a = Math.atan2(best.z - z, best.x - x) + this.B(-0.7, 0.7), w = best.wide * 0.5; Object.assign(f, { state: 'hide', den: best, t: this.B(1.6, 4.5), gx: best.x + Math.cos(a) * w, gz: best.z + Math.sin(a) * w }); f.gy = Math.max(this.land.at(f.gx, f.gz), this.tide) + Math.min(0.06, best.tall * 0.4);
  }
  swim(dt, P, speed) {
    const { fish, p, land, B, tide } = this, D = this.far(P), here = D < p.r + 0.3; this.calm = speed > 0.22 ? 0 : this.calm + dt; let out = 0; for (const f of fish) if (f.state === 'look' || f.state === 'follow') out++;
    if (here && !this.inside) this.scare(P.x, P.z, 1.1); this.inside = here;      // (it has waded in)
    for (const f of fish) {
      const dx = f.x - P.x, dz = f.z - P.z, d = Math.hypot(dx, dz) || 1e-3; f.t -= dt; let quick = 0.13, look = false;
      if (speed > 0.3 && d < 0.34) this.hide(f, P.x, P.z);
      if (f.state === 'hide') {
        quick = 0.95; if (f.t <= 0 && (!here || this.calm > 0.9)) { if (here && out < Math.min(4, 1 + this.calm * 0.7)) { f.state = 'look'; f.t = B(3, 6.5); out++; } else if (here) f.t = B(0.3, 0.9); else { f.state = 'roam'; f.t = 0; } }
      } else if (f.state === 'look') {
        const a = Math.atan2(dz, dx) + 0.25 * Math.sin(f.t * 0.7 + f.own * 9), r = 0.2 + 0.1 * f.own; f.gx = P.x + Math.cos(a) * r; f.gz = P.z + Math.sin(a) * r; f.gy = P.y + 0.05 + 0.09 * f.own + 0.012 * Math.sin(f.t * 1.7); quick = 0.16; look = d < r + 0.12;
        if (f.t <= 0 || !here) { f.state = here && f.own < 0.7 ? 'follow' : 'roam'; f.t = B(4, 9); }
      } else if (f.state === 'follow') {
        const a = Math.atan2(-Math.sin(this.heading), -Math.cos(this.heading)) + (f.own * 2 - 0.7) * 1.5, r = 0.27 + 0.16 * f.own; f.gx = P.x + Math.cos(a) * r; f.gz = P.z + Math.sin(a) * r; f.gy = P.y + 0.06 + 0.12 * ((f.own * 5) % 1); quick = 0.24; look = speed < 0.03 && d < r + 0.1; if (f.t <= 0 || !here) { f.state = 'roam'; f.t = 0; }
      } else if (f.t <= 0) {      // about its own business: from coral to coral, or to a bead that has been let go
        f.t = B(2.5, 6); const b = this.beads[Math.floor(this.random() * BEADS)], i = this.dens[Math.floor(this.random() * this.dens.length)], a = B(0, TAU), w = (i?.wide ?? 0.1) + B(0.03, 0.1); if (b.t < b.life * 0.6 && !b.dust && Math.hypot(b.x - f.x, b.z - f.z) < 0.6) { f.gx = b.x; f.gy = b.y + 0.04; f.gz = b.z; } else if (i) { f.gx = i.x + Math.cos(a) * w; f.gz = i.z + Math.sin(a) * w; f.gy = i.y + i.tall * B(0.5, 1.3) + 0.02; }
        if (here && D < p.r && this.calm > 1.2 && f.own > 0.35 && out < 4 && d < 0.9) { f.state = 'look'; f.t = B(3, 6); out++; }
      }
      // toward where it is going, round the coral and each other
      let wx = f.gx - f.x, wy = f.gy - f.y, wz = f.gz - f.z; const l = Math.hypot(wx, wy, wz) || 1e-4, want = Math.min(quick * (0.8 + 0.4 * f.own), l * (f.state === 'hide' ? 7 : 1.6)); wx *= want / l; wy *= want / l; wz *= want / l;
      for (const q of this.posts) { const ax = f.x - q.x, az = f.z - q.z, r = Math.hypot(ax, az), room = q.r + 0.03; if (r < room && f.y < q.top + 0.01 && !(f.state === 'hide' && l < 0.06)) { const k = (room - r) / room * 0.6 / (r + 1e-4); wx += ax * k; wz += az * k; wy += 0.12 * (1 - r / room); } }
      for (const o of fish) if (o !== f) { const ax = f.x - o.x, ay = f.y - o.y, az = f.z - o.z, r2 = ax * ax + ay * ay + az * az; if (r2 < 0.0036) { const k = 0.9 * (0.06 - Math.sqrt(r2)) / (Math.sqrt(r2) + 1e-4); wx += ax * k; wy += ay * k; wz += az * k; } }
      const floor = Math.max(land.at(f.x, f.z), tide) + 0.6 * f.long; if (f.y < floor) wy = Math.max(wy, (floor - f.y) * 6 + 0.02);
      const e = ease(f.state === 'hide' && l > 0.08 ? 11 : 3, dt); f.vx += (wx - f.vx) * e; f.vy += (wy - f.vy) * e; f.vz += (wz - f.vz) * e; f.x += f.vx * dt; f.y = Math.max(floor - 0.01, f.y + f.vy * dt); f.z += f.vz * dt;
      const flat = Math.hypot(f.vx, f.vz), aim = look ? Math.atan2(-dz, -dx) : flat > 0.012 ? Math.atan2(f.vz, f.vx) : f.yaw, turn = wrap(aim - f.yaw), by = turn * ease(look ? 4 : 7, dt); f.yaw = wrap(f.yaw + by); f.bend += (clamp(by / Math.max(dt, 1e-3) * 0.25, -1.1, 1.1) - f.bend) * ease(8, dt); f.pitch += (clamp(Math.atan2(f.vy, flat + 0.05), -0.7, 0.7) - f.pitch) * ease(5, dt); f.beat += dt * (4.5 + 62 * Math.hypot(flat, f.vy)); f.sick = Math.max(0, f.sick - dt * 0.3);
      if (f.y < floor + 0.045 && flat > 0.02) this.hit(f.x, f.z, 0.04, 0.35);      // (a worm draws in as one goes over it)
    }
  }
  creep(dt) {
    const { B, p, land } = this;
    for (const s of this.stars) {
      const it = s.it; if (s.wait > 0) { s.wait -= dt; s.go += (0 - s.go) * ease(1.5, dt); } else {
        if (!s.to) { if (s.clam !== null && this.clams.length) { s.clam = (s.clam + 1) % this.clams.length; const c = this.clams[s.clam].it; s.to = { x: c.x, z: c.z }; } else for (let t = 0; t < 12 && !s.to; t++) { const a = B(0, TAU), d = B(0.08, 0.3), x = it.x + Math.cos(a) * d, z = it.z + Math.sin(a) * d; if (Math.hypot(x - p.x, z - p.z) < p.r * 0.85 && land.slope(x, z) < 0.6) s.to = { x, z }; } if (!s.to) { s.wait = 1; continue; } }
        const dx = s.to.x - it.x, dz = s.to.z - it.z, d = Math.hypot(dx, dz), near = s.clam !== null ? this.clams[s.clam].it.wide + 0.02 : 0.01; s.go += (1 - s.go) * ease(1, dt);
        if (d < near) { s.to = null; s.wait = B(5, 14); continue; } if (s.clam !== null && d < near + 0.012) this.snap(this.clams[s.clam], 0.2);
        const v = 0.0075 * s.go * dt / d; it.x += dx * v; it.z += dz * v; it.yaw += 0.06 * s.go * dt;
      }
      it.y = land.at(it.x, it.z); it.shut = 0.5 * s.go * (0.5 - 0.5 * Math.cos(this.t * 1.5 + it.own * 9));
    }
    for (const c of this.clams) { c.held -= dt; const to = c.held > 0 ? 0 : 0.86 + 0.14 * Math.sin(this.t * 0.8 + c.own); c.open += (to - c.open) * ease(to < c.open - 0.3 ? 26 : 0.9, dt); c.it.shut = 1 - c.open; c.it.shine = 0.25 + 1.1 * c.open; }
  }
  drift(dt) {
    for (const b of this.beads) if (b.t < b.life) { b.t += dt; if (b.dust) { const k = Math.exp(-dt * 3.2); b.vx *= k; b.vy *= k; b.vz *= k; } const w = b.dust ? 0 : 0.012; b.x += (b.vx + w * Math.sin(this.t * 0.8 + b.own * 20)) * dt; b.y += b.vy * dt; b.z += (b.vz + w * Math.cos(this.t * 0.7 + b.own * 31)) * dt; }
    if ((this.next -= dt) <= 0) { this.next = this.B(0.8, 2.4); const it = this.spawners[Math.floor(this.random() * this.spawners.length)]; if (it.awake > 0.6 && this.openAt(it.x, it.z) > 0.6) this.spawn(it, 5 + Math.floor(this.random() * 5)); }
  }

  // --- each frame
  update(dt, view) {
    const { camera, player, low } = view, { p } = this, P = player.position, eye = camera.matrixWorld.elements;
    this.t = this.ctx.uniforms.uT.value; const off = Math.hypot(eye[12] - p.x, eye[14] - p.z), away = off > p.r + 0.8 + FAR;
    if (dt > 0) this.live(dt, view, P, away);
    if (away) { this.mesh.geometry.instanceCount = this.like.geometry.instanceCount = this.fishMesh.geometry.instanceCount = this.beadMesh.geometry.instanceCount = 0; this.seen.fill(-2); return; }
    this.pick(camera, low); this.show(view, dt, smooth(p.r + 3.4, p.r + 2.8, off));
  }
  live(dt, view, P, away) {
    const step = Math.hypot(P.x - this.last.x, P.z - this.last.z), speed = step > 0.4 ? 0 : step / dt, here = this.far(P) < this.p.r + 0.25; if (step > 0.002 && step < 0.4) this.heading = Math.atan2(P.z - this.last.z, P.x - this.last.x); this.last.copy(P);
    if ((this.slow -= dt) <= 0) {
      this.slow = 0.1; for (const e of view.bugs) if (!e.dead && !e.proxy && this.far(e.pos) < this.p.r + 0.9) { this.hit(e.pos.x, e.pos.z, 0.24 + e.r, 1.6, 0.35); this.scare(e.pos.x, e.pos.z, 0.38); for (const c of this.clams) if (Math.hypot(c.it.x - e.pos.x, c.it.z - e.pos.z) < 0.2) this.snap(c); }
      if (this.woken) for (const it of this.items) if (it.awake < 1) { const a = this.ctx.awakeAt(it.x, it.z); if (it.awake < 0.5 && a >= 0.5) this.spawn(it, 7); it.awake = a; }
    }
    if (away) return;
    // the jelly: what it goes by shuts, and a little wave of it runs on ahead; where it stands still they come to trust it
    if (speed > 0.05) { this.still = 0; if (here) { this.hit(P.x, P.z, 0.15, 1.5); if ((this.walked += step) > 0.2) { this.walked = 0; this.wave(P.x, P.z, 0.36, 0.8, 1); } } for (const c of this.clams) if (Math.hypot(c.it.x - P.x, c.it.z - P.z) < c.it.wide + 0.09) this.snap(c); }
    else if ((this.still += dt) > 1.2 && here) { const { hold, p } = this, k = MOOD / (2 * WIDE), X = (P.x - p.x + WIDE) * k, Z = (P.z - p.z + WIDE) * k; for (let j = Math.max(0, Math.floor(Z - 9)); j < Math.min(MOOD, Z + 9); j++) for (let i = Math.max(0, Math.floor(X - 9)); i < Math.min(MOOD, X + 9); i++) hold[j * MOOD + i] -= dt * 1.5; }
    this.feel(dt); this.swim(dt, P, speed); this.creep(dt); this.drift(dt);
  }
  // near: 1..0, what small things shrink by before they are too far off to be drawn at all
  show(view, dt, near) {
    const { items, table: T, fish } = this, w = items.length * 4, { aAt, aGo, aTint } = this.fishAt, A = this.beadAt.aAt, C = this.beadAt.aTint; let n = 0;
    for (let i = 0; i < items.length; i++) { const it = items[i], o = i * 4; T[2 * w + o + 3] = it.awake; if (it.shut >= 0) { T[o] = it.x; T[o + 1] = it.y; T[o + 2] = it.z; T[3 * w + o] = it.yaw; T[3 * w + o + 1] = it.shut; T[3 * w + o + 3] = it.shine; } } this.rows.needsUpdate = true;
    for (let i = 0; i < FISH; i++) { const f = fish[i], o = i * 4; aAt.array[o] = f.x; aAt.array[o + 1] = f.y; aAt.array[o + 2] = f.z; aAt.array[o + 3] = f.long * near; aGo.array[o] = f.yaw; aGo.array[o + 1] = f.pitch; aGo.array[o + 2] = f.beat % (TAU * 64); aGo.array[o + 3] = f.bend; aTint.array[o] = f.tint; aTint.array[o + 1] = f.sick; }
    upload(aAt, FISH * 4); upload(aGo, FISH * 4); upload(aTint, FISH * 4); this.fishMesh.geometry.instanceCount = near > 0 ? FISH : 0;
    if (near > 0) for (const b of this.beads) if (b.t < b.life) { const o = n++ * 4, u = b.t / b.life, c = b.dust ? this.dustColour : this.spawnColour; A.array[o] = b.x; A.array[o + 1] = b.y; A.array[o + 2] = b.z; A.array[o + 3] = b.size * (b.dust ? 0.6 + 1.8 * Math.sqrt(u) : 1); C.array[o] = c.r; C.array[o + 1] = c.g; C.array[o + 2] = c.b; C.array[o + 3] = 2 * b.dust + 0.99 * (b.dust ? (1 - u) * smooth(0, 0.08, u) : smooth(0, 0.12, u) * smooth(1, 0.7, u)); }
    this.beadMesh.geometry.instanceCount = n; if (n) { upload(A, n * 4); upload(C, n * 4); }
    if (dt > 0) for (const c of this.clams) if (c.open > 0.15) view.glow.hold(_at.set(c.it.x, c.it.y + c.it.wide * 0.6, c.it.z), this.clamGlow, c.it.wide * 2.6, 0.07 * c.open);
  }
  wake() { this.woken = true; }
  sleep() { this.woken = false; for (const it of this.items) it.awake = this.ctx.awakeAt(it.x, it.z); this.reset(); }
  reset() { for (const a of [this.shut, this.hold, this.front, this.sick]) a.fill(0); for (const w of this.waves) w.on = false; for (const b of this.beads) b.t = b.life; for (const c of this.clams) { c.held = 0; c.open = 0.9; } for (const f of this.fish) { f.state = 'roam'; f.t = 0; f.sick = 0; } this.still = this.walked = 0; this.calm = 9; this.inside = false; }
}

export function buildReef(ctx) { const p = ctx.land.places.find((q) => q.kind === 'reef'); return p ? new Reef(ctx, p) : {}; }
