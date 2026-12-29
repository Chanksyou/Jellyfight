// The Morrowstrand's land (?coast: experiments.js): the last of it, low sand with the sea coming in, a new one from every seed.
//
// One side of it is land still: the old sea cliff (`wall`) with sand heaped against its foot, the Black Stair at one end and at the other the rise of sand the
// jelly comes in on (`home`, `shelf`), where the last broken plates of the Paleshore's salt lie. The other three sides are open sea. The swell comes in from where the sun will rise (`sun`), out
// over the far corner from the way in, so the whole strand lies between the jelly and the dawn.
// Three of the corners are high grounds (`tops`): `columns`, a headland of six-sided black columns the river comes over; `dune`, one great dune; and `comb`,
// sandstone the wind has eaten into cells. Along the sides lie four places (`places`): `quills`, a still lagoon under the old cliff; `flats`, the open
// beach the waves come in on; and `kelp`, a deep bay, and `pools`, a reef of black rock, across from each other. In the middle a flat of wet sand, with a hole in it
// that goes down out of sight (`well`). Tidal creeks (`guts`) join the sea to it. The roads run on the diagonals, so none of them ever wades.
// The wind comes in off the sea. It has heaped up dunes (`dunes`) with their steep sides to the land.
//
// The sea stands at height 0; `W` is how high still water stands over each square (the rock pools have heights of their own), below -1 where there is none.
// How a wave comes in over all this is worked out once, too (coast-swell.js).
// It has jungle-land.js's shape ({ at, slope, tops, roads, river, shore, water... }), so the jungle's plants, animals and Elites work on it.
import { CELL, HALF, N, PLAY, noise, rng, routeGrid, smooth } from './jungle-land.js';
import { openUp, surface } from './mire-land.js';

const TAU = Math.PI * 2, ROAD = 0.33;         // the steepest a road climbs
const DRY = 0.075;                            // the lowest a road runs once it is off the wet sand, over anything but the Long Wave
const LOW = -0.36;                            // how far down the sea bed goes at the land's edge (m)
export const WELL = 0.36, FLAT = 0.78;        // m: how wide the hole in the middle is, and the wet sand round it
export const HEX = 0.085;                     // m: from the middle of a black column to its corners
const FILM = 0.008;                           // how deep the water lies on that sand: not enough to wade in
const mid = (i) => (i + 0.5) * CELL - HALF, inPlay = (i, j) => Math.abs(mid(i)) < PLAY && Math.abs(mid(j)) < PLAY;
const cell = (x, z) => Math.max(0, Math.min(N - 1, Math.floor((z + HALF) / CELL))) * N + Math.max(0, Math.min(N - 1, Math.floor((x + HALF) / CELL)));
const mix = (a, b, k) => a + (b - a) * k;

export function makeCoast(seed) {
  const random = rng(seed * 41 + 17), corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]], [hx, hz] = corners[Math.floor(random() * 4)], turned = random() < 0.5;
  // two ways across it: `m` in toward the old cliff, `b` along that from the Black Stair toward the way in
  const m = turned ? [hx, 0] : [0, hz], b = turned ? [0, hz] : [hx, 0], put = (u, v) => [m[0] * u + b[0] * v, m[1] * u + b[1] * v];
  const home = { sx: hx, sz: hz }, swap = random() < 0.5, make = ['columns', swap ? 'dune' : 'comb', swap ? 'comb' : 'dune'];
  // varied ground heights: Black Stair and Comb stay mid or high for the waterfall, walk-under arch, Holdfast and Broodkeeper; Dune spans low, mid and high (at least two tiers, at most one high)
  const routeRng = rng(seed * 73 + 9);
  const tiers = make.map((k) => { const r = routeRng(); return k === 'dune' ? (r < 0.6 ? 'low' : r < 0.85 ? 'mid' : 'high') : r < 0.35 ? 'high' : 'mid'; });
  let highs = tiers.map((t, i) => (t === 'high' ? i : -1)).filter((i) => i >= 0);
  while (highs.length > 1) { const drop = highs.splice(Math.floor(routeRng() * highs.length), 1)[0]; tiers[drop] = 'mid'; }
  if (new Set(tiers).size < 2) tiers[make.indexOf('dune')] = 'low';
  const heightOf = (k, tier, u) => k === 'dune'
    ? (tier === 'low' ? 0.34 + 0.06 * u : tier === 'mid' ? 0.46 + 0.08 * u : 0.58 + 0.08 * u)
    : k === 'columns'
      ? (tier === 'high' ? 0.59 + 0.07 * u : 0.52 + 0.05 * u)
      : tier === 'high' ? 0.60 + 0.08 * u : 0.50 + 0.06 * u;
  const tops = [[1, -1], [-1, 1], [-1, -1]].map(([u, v], i) => { const [sx, sz] = put(u, v), tier = tiers[i]; return { sx, sz, x: sx * 2.8, z: sz * 2.8, make: make[i], tier, y: heightOf(make[i], tier, random()), wide: { columns: 1.62, dune: 1.78, comb: 1.66 }[make[i]] + 0.16 * random() }; });
  const shelf = { ...home, x: hx * 2.8, z: hz * 2.8, y: 0.3, wide: 1.52, make: 'rise' };
  const turn = 0.3 + 0.4 * random(), [sx, sz] = put(-Math.cos(turn), -Math.sin(turn)), sun = { x: sx, z: sz };            // (which way the sun will come up, and the swell comes from: over the beach, a little toward the far corner)
  let made, tries = 0;
  for (; tries < 12 && !made; tries++) made = shape(random, { tops, shelf, m, b, put, sun });
  const { H, W, rock } = made, { at, slope, read } = surface(H), near = shoreline(W, H), shore = read(near), levelAt = (x, z) => W[cell(x, z)];
  let low = Infinity, high = -Infinity; for (const h of H) { low = Math.min(low, h); high = Math.max(high, h); }
  return { seed, tries, at, slope, read, low, high, tops, home, shelf, sun, m, b, put, ...made, rockAt: [0, 1, 2, 3].map((c) => read(Float32Array.from({ length: N * N }, (_, k) => rock[k * 4 + c]))), shoreMap: near, shore, level: levelAt, water: (x, z) => Math.max(0, levelAt(x, z) - at(x, z)) };
}

function shape(random, { tops, shelf, m, b, put, sun }) {
  const n1 = noise(random), n2 = noise(random), n3 = noise(random), n4 = noise(random), H = new Float32Array(N * N), corners = [...tops, shelf], W = new Float32Array(N * N).fill(-9);
  const rock = new Float32Array(N * N * 4);                // what a square is made of besides sand: black rock, sandstone, salt (only in the old cliff's face), and how loose its sand lies (dunes)
  const each = (f) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; H[k] = f(H[k], mid(i), mid(j), k); } };
  const uOf = (x, z) => x * m[0] + z * m[1], vOf = (x, z) => x * b[0] + z * b[1], way = (l) => Math.hypot(...l) || 1;
  const routePref = corners.map(() => ({ bias: (random() - 0.5) * 1.4, sign: random() < 0.5 ? -1 : 1, phase: random() * 20 }));

  // --- the places, in the middles of the sides (kelp and the reef always across from each other: the reef is the Black Stair's rock)
  const at_ = (u, v) => { const [x, z] = put(u, v); return { x, z, a: Math.atan2(-z, -x) }; }, off = () => 0.24 * (random() - 0.5);
  const places = [{ kind: 'quills', ...at_(2.55, 0.12 + off()), r: 0.86 }, { kind: 'flats', ...at_(-2.62, off()), r: 1.15 }, { kind: 'kelp', ...at_(-0.25 + off(), 2.72), r: 0.98 }, { kind: 'pools', ...at_(0.1 + off(), -2.62), r: 0.95 }], [quills, flats, kelp, pools] = places;

  // --- how far inland a spot is from the sea's edge (m, below 0 in the sea). The sea takes three of the sides, and stops short of the old cliff
  const inset = [0.9 + 0.2 * random(), 0.4, 0.36], soft = (p, q) => { const k = Math.max(0, 0.5 - Math.abs(p - q)) / 0.5; return Math.min(p, q) - k * k * 0.125; };
  const inland = (x, z) => {
    const u = uOf(x, z), v = vOf(x, z), w = 0.5 * n1(x / 1.05 + 70, z / 1.05) + 0.13 * n2(x / 0.4 + 9, z / 0.4);
    const c = PLAY + u - inset[0] + w, s = PLAY - v - inset[1] + w + 3 * smooth(2.2, 3.2, u), d = PLAY + v - inset[2] + w + 3 * smooth(1.2, 2, u);
    return soft(soft(c, s), d);
  };

  // --- the sand: long smooth hills, never down to the water by themselves
  each((_, x, z) => { const h = 0.19 + 0.62 * (n1(x / 3.1, z / 3.1) + 0.32 * n1(x / 1.3 + 9, z / 1.3 + 31)); return h < 0.1 ? 0.1 + 0.25 * Math.max(-0.12, h - 0.1) : h; });
  each((h, x, z) => h + (0.05 + 0.13 * smooth(-0.35, 0.4, n2(vOf(x, z) / 0.8, 7.7))) * smooth(0.65, 0.03, PLAY - uOf(x, z)));      // (and heaped against the foot of the old cliff)

  // --- the dunes the wind has heaped: each a crescent, its long back to the sea and its steep face to the land, horns downwind
  const wind = { x: -sun.x, z: -sun.z }, dunes = [], heap = (x, z, tall, wide) => dunes.push({ x, z, tall, wide, back: tall / (0.24 + 0.05 * random()), bow: 0.4 / wide, turn: Math.atan2(wind.z, wind.x) + (random() - 0.5) * 0.5 });
  for (let t = 0, many = 3 + Math.floor(2.4 * random()); t < 500 && dunes.length < many; t++) {
    const x = (random() * 2 - 1) * 2.9, z = (random() * 2 - 1) * 2.9, tall = 0.2 + 0.16 * random(), wide = tall * (2.7 + 0.8 * random());
    if (inland(x, z) < 0.9 || Math.hypot(x, z) < 1.5 || corners.some((c) => Math.hypot(c.x - x, c.z - z) < 1.75 + wide * 0.4) || places.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + wide * 0.5) || dunes.some((d) => Math.hypot(d.x - x, d.z - z) < (d.wide + wide) * 0.9)) continue;
    heap(x, z, tall, wide);
  }
  for (const d of dunes) { const c = Math.cos(d.turn), s = Math.sin(d.turn); each((h, x, z, k) => {
    if (Math.abs(x - d.x) > 2 || Math.abs(z - d.z) > 2) return h;
    const X = (x - d.x) * c + (z - d.z) * s, Y = (z - d.z) * c - (x - d.x) * s + 0.05 * n3(x / 0.4, z / 0.4 + 60), a = Math.abs(Y) / d.wide; if (a > 1.02) return h;
    const crest = d.bow * Y * Y, top = d.tall * Math.max(0, 1 - a * a) ** 0.8, u = X - crest, y = u < 0 ? top * smooth(-d.back, 0.02, u) : top - 0.6 * u;
    if (y <= 0) return h; rock[k * 4 + 3] = Math.max(rock[k * 4 + 3], smooth(0, 0.06, y)); return h + y;
  }); }

  // --- the wet sand in the middle
  each((h, x, z) => { const d = Math.hypot(x, z) + 0.09 * n2(x / 0.45 + 60, z / 0.45); return -FILM + (h + FILM) * smooth(FLAT, 1.35, d); });

  // --- down to the sea: a beach, with a bar of sand under water off it
  each((h, x, z) => {
    const s = inland(x, z); if (s > 1.9) return h;
    const beach = s > 0 ? 0.068 * s + 0.02 * smooth(0.5, 1.2, s) : Math.max(LOW, 0.085 * s - 0.1 * smooth(-0.6, -1.5, s)) + 0.028 * Math.exp(-(((s + 0.62) / 0.16) ** 2));
    return beach + (h - beach) * smooth(0.55, 1.9, s);
  });

  // --- the bay the kelp stands in, and the lagoon
  const edges = new Map(places.map((p) => { const a1 = random() * TAU, a2 = random() * TAU; return [p, (a) => 1 + 0.12 * Math.cos(2 * (a - a1)) + 0.08 * Math.sin(3 * a + a2) + 0.05 * Math.sin(5 * a - a1)]; }));
  const within = (p, x, z) => Math.hypot(x - p.x, z - p.z) / (p.r * edges.get(p)(Math.atan2(z - p.z, x - p.x))) + 0.1 * n2(x / 0.3, z / 0.3 + 40);
  const dig = (p, deep, bank) => each((h, x, z) => { const q = within(p, x, z); if (q > 1.9) return h; const y = q < 1 ? -deep * smooth(1, 0.35, q) - 0.05 * (1 - q) : bank * (q - 1);      // (it goes through the water's height at a slope: at a step, the edge would be the ground's squares)
    return q < 1 ? Math.min(h, y) : Math.min(h, y + (Math.max(h, y) - y) * smooth(0, 0.8, q - 1)); });
  dig(kelp, 0.155, 0.16); dig(quills, 0.062, 0.13);

  // --- the creeks: from each water in to the wet sand, winding. A creek is shallow enough to wade, and the tide runs in it
  const bend = (from, to, sway) => { const l = Math.hypot(to[0] - from[0], to[1] - from[1]), nx = -(to[1] - from[1]) / l, nz = (to[0] - from[0]) / l, p1 = random() * TAU; return Array.from({ length: 60 }, (_, i) => { const u = i / 59, o = sway * Math.sin(Math.PI * u) * Math.sin(p1 + u * 5.2); return [mix(from[0], to[0], u) + nx * o, mix(from[1], to[1], u) + nz * o]; }); };
  const inward = (p, r) => [p.x + Math.cos(p.a) * r, p.z + Math.sin(p.a) * r], middle = (p) => [-Math.cos(p.a) * 0.6, -Math.sin(p.a) * 0.6];
  const guts = [[flats, -0.15], [kelp, 0.4], [quills, 0.4]].map(([p, r]) => ({ to: p.kind, half: 0.12 + 0.05 * random(), line: bend(inward(p, r), middle(p), 0.34) }));
  const gutAt = (x, z) => { let best = 9; for (const g of guts) for (const [a, c] of g.line) best = Math.min(best, Math.hypot(a - x, c - z) - g.half); return best + 0.07 * n1(x / 0.6 + 21, z / 0.6); };
  each((h, x, z) => { const d = gutAt(x, z) + 0.05 * n3(x / 0.25, z / 0.25); if (d > 0.5 || Math.hypot(x, z) < 0.55) return h; const bed = -0.034 * smooth(0, -0.1, d) + 0.08 * Math.max(-0.1, d); return d < 0 ? Math.min(h, bed) : Math.min(h, mix(0.16 * d, Math.max(h, 0.01), smooth(0.04, 0.5, d))); });

  // --- the reef: a sill of black rock at the sea's edge, broken into blocks with clefts between them, and pools on it that the tide has left at heights of their own
  const ledge = []; { const q = pools; for (let t = 0; t < 700 && ledge.length < 22; t++) { const a = random() * TAU, d = Math.sqrt(random()) * q.r * 1.02, r = 0.12 + 0.14 * random(), o = { x: q.x + Math.cos(a) * d, z: q.z + Math.sin(a) * d, r, y: 0.07 + 0.12 * random() * (1 - 0.4 * d / q.r), p1: random() * TAU, pool: null }; if (Math.max(Math.abs(o.x), Math.abs(o.z)) > PLAY - 0.03 || gutAt(o.x, o.z) < r + 0.1 || ledge.some((e) => Math.hypot(e.x - o.x, e.z - o.z) < (e.r + r) * 0.8)) continue; if (r > 0.17) o.pool = { x: o.x, z: o.z, r: r * 0.6, y: o.y - 0.006, deep: 0.035 + 0.02 * random() }; ledge.push(o); } }
  each((h, x, z, k) => {
    if (Math.hypot(x - pools.x, z - pools.z) > pools.r + 0.5) return h;
    const base = within(pools, x, z), sill = smooth(1.12, 0.75, base); let y = mix(h, Math.min(h, -0.02 + 0.03 * n2(x / 0.3, z / 0.3)), sill); rock[k * 4] = Math.max(rock[k * 4], smooth(1.2, 0.95, base));
    for (const o of ledge) { const a = Math.atan2(z - o.z, x - o.x), e = Math.hypot(x - o.x, z - o.z) - o.r * (1 + 0.14 * Math.cos(3 * a + o.p1) + 0.1 * Math.cos(5 * a - o.p1)) + 0.05 * n4(x / 0.12, z / 0.12); if (e > 0.12) continue; y = Math.max(y, mix(o.y + 0.012 * n4(x / 0.09 + 5, z / 0.09), Math.min(y, o.y), smooth(-0.02, 0.1, e))); rock[k * 4] = Math.max(rock[k * 4], smooth(0.1, 0.02, e)); if (o.pool) { const q = Math.hypot(x - o.x, z - o.z) / o.pool.r; if (q < 1.15) y = Math.min(y, o.pool.y + 0.008 - (o.pool.deep + 0.008) * smooth(1.15, 0.5, q)); } }
    return y;
  });

  // --- the high grounds, and the rise of sand where the jelly comes in
  const columns = [];
  for (const t of corners) {
    const kind = t.make, lee = [-t.sx * Math.SQRT1_2, -t.sz * Math.SQRT1_2];
    const out = (x, z) => { const u = PLAY + 0.2 - x * t.sx, v = PLAY + 0.2 - z * t.sz, across = Math.cbrt(Math.max(0, u) ** 3 + Math.max(0, v) ** 3), rough = { columns: 0.42, dune: 0.36, comb: 0.62, rise: 0.4 }[kind]; return Math.min(across - t.wide - 0.3 + rough * n3(x / 1.05 + 3, z / 1.05 + 9) + (kind === 'dune' ? 0.03 : 0.12) * n3(x / 0.36, z / 0.36 + 5), Math.max(u, v, across * 0.9) - 1.5); };
    t.out = out;
    if (kind === 'columns') {                       // its edge in six-sided steps, three or four down to the sand, no two the same height
      const dx = HEX * Math.sqrt(3), dz = HEX * 1.5, near = new Map();
      for (let j = -40; j <= 40; j++) for (let i = -40; i <= 40; i++) {
        const x = t.x + (i + (j & 1) * 0.5) * dx, z = t.z + j * dz, d = out(x, z); if (d > 0.42 || Math.max(Math.abs(x), Math.abs(z)) > HALF - 0.12) continue;
        const own = random(), step = Math.max(0, Math.ceil((d + 0.05) / 0.115)), y = d < -0.06 ? t.y + 0.006 * (own - 0.5) : Math.max(0.05, t.y * (1 - step / 4.4) + 0.1 * (own - 0.5)), c = { x, z, y, d, own, top: d < -0.06 };
        columns.push(c); near.set(`${i} ${j}`, c);
      }
      t.columnAt = (x, z) => { const j0 = Math.round((z - t.z) / dz); let best = null, q = 1; for (let j = j0 - 1; j <= j0 + 1; j++) { const i0 = Math.round((x - t.x) / dx - (j & 1) * 0.5); for (let i = i0 - 1; i <= i0 + 1; i++) { const c = near.get(`${i} ${j}`); if (!c) continue; const d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < q) { q = d; best = c; } } } return best && q < (HEX * 1.05) ** 2 ? best : null; };
      each((h, x, z, k) => { if (x * t.sx < 0.4 || z * t.sz < 0.4) return h; const c = t.columnAt(x, z), d = out(x, z); rock[k * 4] = Math.max(rock[k * 4], smooth(0.5, 0.3, d)); return c ? Math.max(c.y, Math.min(h, c.y)) : d < 0.6 ? Math.min(h, mix(0.05, Math.max(h, 0.05), smooth(0.3, 0.6, d))) : h; });
      continue;
    }
    each((h, x, z, k) => {
      const d = out(x, z); if (d > 1.3) return h;
      if (kind === 'dune') {                         // one great dune: its crest along its inner edge, the face below that as steep as sand will lie, its flanks long
        const face = smooth(-0.25, 0.3, ((x - t.x) * wind.x + (z - t.z) * wind.z) / 1.4 + 0.35), fall = d > 0 ? mix(0.3, 0.62, face) * d : 0, crest = 0.075 * Math.exp(-(((d + 0.05) / 0.16) ** 2)) * face, y = t.y + crest + 0.03 * n1(x / 0.9, z / 0.9) - 0.03 * smooth(-0.2, -1, d) - fall;
        rock[k * 4 + 3] = Math.max(rock[k * 4 + 3], smooth(1.1, 0.7, d)); return y > h ? y + (h - y) * smooth(0.06, 0, y - h) * 0.5 : d < 0 ? y : h;
      }
      if (kind === 'comb') {                         // a head of sandstone, sheer but where the wind has laid sand against it
        const lean = smooth(-0.04, 0.14, n2(x / 1.4 + 81, z / 1.4 + 23)), under = Math.min(h, t.y - 0.4), top = t.y + 0.018 * n4(x / 0.4, z / 0.4) + 0.006 * n3(x / 0.2, z / 0.2), side = under + (h - under) * smooth(0.3, 0.9, d);
        rock[k * 4 + 1] = Math.max(rock[k * 4 + 1], smooth(0.34, 0.16, d), 0.2 * smooth(0.9, 0.6, d)); return top + (side - top) * smooth(0.0, 0.11 + 0.62 * lean, d);
      }
      // the rise: smooth, blown against the old cliff, and down to a beach on the side of the sea
      const swell = 0.022 * n1(x / 0.8 + 40, z / 0.8) + 0.09 * smooth(0.5, 0.02, PLAY - uOf(x, z)) * (0.6 + 0.8 * n2(vOf(x, z) / 0.6, 3.1)), y = Math.min(t.y - 0.4 * Math.max(0, d) + 0.05 * smooth(0.12, 0, Math.abs(d)), Math.max(-0.12, 0.75 * (PLAY - vOf(x, z) - 0.16 - 0.14 * n1(uOf(x, z) / 0.6 + 12, 5.5)))) + swell * smooth(0.12, 0.45, PLAY - vOf(x, z));
      const to = mix(y, Math.min(y, h), smooth(0.7, 1.1, d)), near = Math.max(0, 0.14 - Math.abs(to - h));
      return d < 0 ? mix(Math.max(h, y), y, smooth(0, -0.25, d)) + near * near / 0.56 * smooth(-0.25, 0, d) : Math.max(h, to) + near * near / 0.56 * smooth(1.1, 0.7, d);      // (one runs into the other: no crease)
    });
  }

  // --- the river the Paleshore let go: in over the old cliff, across the head of the Black Stair, off its edge into a pool, and over the sand into the lagoon
  const stair = tops[0], line = [], P = (u, v) => put(u, v), to = [uOf(quills.x, quills.z), vOf(quills.x, quills.z)];
  const via = [P(3.75, -2.62), P(3.35, -2.6), P(2.98, -2.42), P(2.76, -2.12), P(2.7, -1.8), P(2.66, -1.45), P(2.58, -1.1), P(2.62, -0.8), P(to[0] + 0.02, to[1] - 0.55), P(to[0], to[1] - 0.25)];
  for (let i = 0; i < via.length - 1; i++) { const p = [via[i - 1] || via[i], via[i], via[i + 1], via[i + 2] || via[i + 1]]; for (let q = 0; q < 24; q++) { const u = q / 24, c = (a, e, f, g) => 0.5 * (2 * e + (f - a) * u + (2 * a - 5 * e + 4 * f - g) * u * u + (3 * e - a - 3 * f + g) * u ** 3); line.push([c(...p.map((s) => s[0])), c(...p.map((s) => s[1]))]); } }
  const river = [], stride = 0.035; let left = 0, s = 0;
  for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [ex, ez] = line[i], d = Math.hypot(ex - ax, ez - az); for (; left < d; left += stride, s += stride) river.push({ x: ax + (ex - ax) * left / d, z: az + (ez - az) * left / d, y: 0, half: 0.12 + 0.04 * n1(s / 0.6, 4.5), deep: 0.028, s, fall: 0 }); left -= d; }
  const rim = (p) => Math.max(Math.abs(p.x), Math.abs(p.z)) > PLAY + 0.03, over = river.findIndex((p, i) => i > 14 && !rim(p) && stair.out(p.x, p.z) > -0.02);
  if (over < 12) return null;
  const foot = 0.052, end = river.findIndex((p, i) => i > over && within(quills, p.x, p.z) < 0.93); if (end < 0) return null;
  river.forEach((p, i) => { p.y = i < over ? stair.y - 0.006 - 0.0006 * i + (rim(p) ? 0.34 : 0) : Math.max(0.0005, foot * smooth(end, over + 6, i)); });
  river.still = end;
  for (let i = 1; i < river.length - 1; i++) river[i].fall = Math.max(0, (river[i - 1].y - river[i + 1].y) / (2 * stride));
  river.forEach((p, i) => { const past = p.s - river[over].s; if (i >= over) { const plunge = smooth(-0.02, 0.1, past) * smooth(0.6, 0.3, past); p.deep = 0.026 + 0.05 * plunge; p.half += 0.12 * plunge + 0.07 * smooth(0.5, 1.2, past); } });
  const wet = new Uint8Array(N * N);
  each((h, x, z, k) => {
    const dry = Math.max(Math.abs(x), Math.abs(z)) < PLAY; let best = null, d2 = 0.6; for (const p of river) { if (dry && rim(p)) continue; const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < d2) { d2 = q; best = p; } } if (!best) return h;
    const r = Math.sqrt(d2), d = r - best.half;
    if (d < 0) { wet[k] = 1; if (best.y < 0.01 && h < 0) return h; if (best.y > 0.2) rock[k * 4] = 1; return Math.min(best.y > 0.2 ? 9 : h, best.y + 0.004 - best.deep * smooth(1, 0.35, r / best.half)); }
    if (best.y > 0.2) return d < 0.16 ? Math.max(h, mix(best.y + 0.014, h, smooth(0.05, 0.16, d))) : h;
    return d < 0.45 && h > best.y ? Math.min(h, best.y + 0.012 + mix(0.12 * d, Math.max(0, h - best.y), smooth(0.05, 0.45, d))) : h < best.y + 0.01 && d < 0.2 && h > 0 ? mix(best.y + 0.012, h, smooth(0.05, 0.2, d)) : h;
  });

  // --- sand stands no steeper than it can: where a creek or a pool has cut into a hill, the hill has come down to meet it
  const lax = Uint8Array.from({ length: N * N }, (_, k) => Math.max(rock[k * 4], rock[k * 4 + 1], rock[k * 4 + 2]) < 0.3), loose = (k) => lax[k] > 0, lie = Float32Array.from({ length: N * N }, (_, k) => CELL * (0.6 + 0.24 * n1(mid(k % N) / 0.7 + 50, mid((k / N) | 0) / 0.7))), kept = (k) => Math.max(Math.abs(mid(k % N)), Math.abs(mid((k / N) | 0))) < PLAY;
  const lies = Float32Array.from(H, (h, k) => (kept(k) ? h : 9));      // (worked out from inside the map only: at its edge the sea has cut the sand sheer)
  for (let go = 0; go < 2; go++) for (const way of [1, -1]) for (let i = 0; i < N * N; i++) { const k = way > 0 ? i : N * N - 1 - i, x = k % N; for (const [a, b] of [[1, 0], [0, 1], [1, 1], [-1, 1], [2, 1], [1, 2], [-1, 2], [-2, 1]]) { const l = Math.hypot(a, b), q = k - way * (b * N + a), c = x - way * a; if (q >= 0 && q < N * N && c >= 0 && c < N) lies[k] = Math.min(lies[k], lies[q] + lie[k] * l); } }
  // (how much of it has come down, evened out: worked out square by square, its slopes meet in edges)
  let down = Float32Array.from(H, (h, k) => (loose(k) ? Math.max(0, h - lies[k]) : 0)); for (let go = 0; go < 7; go++) { const was = down; down = was.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (!loose(k)) continue; let sum = 4 * was[k]; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (a || b) { const q = k + b * N + a; sum += (loose(q) ? was[q] : was[k]) * (a && b ? 1 : 2); } down[k] = sum / 16; } }      // (rock beside it says nothing of how far sand came down)
  for (let k = 0; k < N * N; k++) if (loose(k)) H[k] -= down[k] * smooth(-0.004, 0.03, H[k]); else if (Math.hypot(mid(k % N) - pools.x, mid((k / N) | 0) - pools.z) < pools.r + 0.5) H[k] = Math.min(H[k], Math.max(lies[k], 0.2 * smooth(0.3, 0.6, rock[k * 4])));   // (the reef keeps its ledges, but no hill stands on it)

  // --- the roads: routed over dry sand around dunes, creeks, river and side places, then smoothed locally
  const roads = [];
  for (let r = 0; r < corners.length; r++) {
    const t = corners[r], { bias, phase } = routePref[r];
    const extraOf = (x, z, h) => {
      const rad = Math.hypot(x, z);
      let e = 1 + 0.5 * Math.max(0, 0.35 + n3(x / 1.8 + phase, z / 1.8 + r * 7) * 0.8 + bias * ((x * -t.sz + z * t.sx) / 3));
      if (Math.max(Math.abs(x), Math.abs(z)) > PLAY - 0.32) e += 25;
      if (rad > 0.55) {
        const g = gutAt(x, z); if (g < 0.48) e += 45 * (0.48 - g);            // keep clear of tidal creeks so waves run cleanly up them
      }
      if (rad > 0.78) {
        if (h < DRY) e += 12 + 40 * (DRY - h);                                // stay on dry sand above wave run-up
        const inl = inland(x, z); if (inl < 1.25) e += 16 * (1.25 - inl);     // stay inland from the beach
      }
      for (const p of places) { const d = Math.hypot(x - p.x, z - p.z) - p.r; if (d < 0.48) e += 24 * (0.48 - d); }
      for (let i = 0; i < river.length; i += 3) { const d = Math.hypot(x - river[i].x, z - river[i].z); if (d < 0.38) { e += 18 * (0.38 - d); break; } }
      for (let j = 0; j < corners.length; j++) if (j !== r) { const d = Math.hypot(x - corners[j].x, z - corners[j].z); if (d < 1.5) e += 10 * (1.5 - d); }
      for (const prev of roads) for (let i = 10; i < prev.length; i += 3) { const d = Math.hypot(x - prev[i][0], z - prev[i][1]); if (d < 0.6) { e += 4 * (0.6 - d); break; } }
      return e;
    };
    const goal = t.make === 'comb'
      ? { x: t.sx * 2.45, z: t.sz * 2.45, r: 0.25, fallback: [t.sx * 2.3, t.sz * 2.3] }
      : { x: t.x, z: t.z, r: 0.72, fallback: [t.sx * 2.3, t.sz * 2.3] };
    const road = routeGrid(H, [t.sx * 0.44, t.sz * 0.44], goal, extraOf, ROAD);
    roads.push(road);
  }
  const toRoad = (x, z) => { let d = 81; for (const r of roads) for (let i = 0; i < r.length; i += 2) d = Math.min(d, (r[i][0] - x) ** 2 + (r[i][1] - z) ** 2); return Math.sqrt(d); };

  const firm = new Uint8Array(N * N);
  roads.forEach((road, r) => {
    const top = corners[r].y, n = road.length, y = road.map((p) => Math.max(mix(-FILM, DRY + 0.012 * n4(p[0] / 0.5, p[1] / 0.5 + 7), smooth(FLAT - 0.1, 1.15, Math.hypot(...p))), Math.min(top, H[cell(...p)])));
    y.fill(top, n - (r === 3 ? 13 : 9)); y[0] = -FILM;
    const rise = (i) => ROAD * Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]);
    for (let i = n - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - rise(i + 1));
    y[0] = -FILM; for (let i = 1; i < n; i++) y[i] = Math.min(y[i], y[i - 1] + rise(i)); if (y[n - 1] < top - 0.02) { let all = 0, gone = 0; for (let i = 1; i < n; i++) all += rise(i); for (let i = 1; i < n; i++) { gone += rise(i); y[i] = Math.max(y[i], mix(-FILM, top, gone / all)); } }      // (a road too short for its hill is steeper all the way, and still starts on the flat)
    for (let k = 0; k < 5; k++) for (let i = 1; i < n - 5; i++) y[i] = (y[i - 1] + 2 * y[i] + y[i + 1]) / 4;
    const maxW = r === 1 || r === 2 ? 0.46 : 0.38;
    each((h, x, z, k) => {
      let near = maxW ** 2, to_ = 0, sum = 0;
      for (let i = 0; i < n; i++) { const d2 = (road[i][0] - x) ** 2 + (road[i][1] - z) ** 2; near = Math.min(near, d2); if (d2 < 0.2) { const w = Math.exp(-d2 * 150); to_ += y[i] * w; sum += w; } }
      if (near >= maxW ** 2 || !sum) return h;
      const rad = Math.hypot(x, z); if (rad < FLAT - 0.22) return h;
      const d = Math.sqrt(near), Y = to_ / sum, nearRim = corners[r].out(x, z) < 0.35, outer = nearRim ? maxW : mix(0.24, maxW, smooth(0.03, 0.14, Math.abs(Y - h)));
      if (d >= outer || (h < 0 && d > 0.13 && gutAt(x, z) < 0.08)) return h;
      const on = (1 - smooth(0.13, outer, d + (wet[k] ? 0.1 : 0))) * smooth(FLAT - 0.22, FLAT - 0.04, rad); if (d < 0.13 && rad > FLAT - 0.12) firm[k] = 1;
      for (let c = 0; c < 3; c++) rock[k * 4 + c] *= 1 - 0.8 * on * smooth(corners[r].y - 0.02, corners[r].y - 0.12, Y);      // (sand lies on it)
      return h + (Y - h) * on;
    });
  });
  for (const c of columns) { const h = H[cell(c.x, c.z)]; c.gone = Math.abs(h - c.y) > 0.035; if (c.gone) c.y = h; }      // (where a road or the river goes through there are none standing)

  // --- sand that gives way: low ground out of everyone's way. Where a coast has too few such places, a second look takes less good ones (with numbers of its own, so
  // the rest of the coast is as it would be), never nearer a road
  const sinks = [], again = rng(Math.round(sun.x * 1e6));
  for (let t = 0; t < 7000 && sinks.length < (t < 900 ? 5 : 4); t++) {
    const lax = t >= 900 ? 1 : 0, dice = lax ? again : random, x = (dice() * 2 - 1) * 3.1, z = (dice() * 2 - 1) * 3.1, r = 0.17 + 0.1 * dice() - 0.02 * lax, h = H[cell(x, z)];
    if (h < 0.03 - 0.006 * lax || h > (t < 500 ? 0.13 : 0.2) || Math.hypot(x, z) < 1.05 + r || toRoad(x, z) < r + 0.3 || Math.hypot(shelf.x - x, shelf.z - z) < 2.1 - 0.2 * lax || gutAt(x, z) < r + 0.12 - 0.08 * lax || sinks.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + 0.5 - 0.1 * lax) || river.some((p, i) => i % 4 === 0 && Math.hypot(p.x - x, p.z - z) < r + 0.3)) continue;
    let ok = true; for (let a = 0; a < 12; a++) for (const l of [0.6, 1.2]) { const X = x + Math.cos(a / 12 * TAU) * r * l, Z = z + Math.sin(a / 12 * TAU) * r * l; if (Math.abs(H[cell(X, Z)] - h) > 0.05 + 0.03 * lax || rock[cell(X, Z) * 4] > 0.1) ok = false; } if (!ok) continue;
    const a1 = dice() * TAU, a2 = dice() * TAU; sinks.push({ x, z, r, y: h, a1, a2, edge: (a) => r * (1 + 0.13 * Math.cos(2 * (a - a1)) + 0.07 * Math.sin(3 * a + a2)) });
  }
  for (const p of sinks) each((h, x, z) => { const d = Math.hypot(x - p.x, z - p.z); if (d > p.r * 1.8) return h; return mix(p.y - 0.012 * smooth(1, 0.4, d / p.r), h, smooth(p.r * 0.95, p.r * 1.8, d)); });

  // --- where the way ends. On the land's side the old cliff stands up, and runs on past the corner into the sea; everywhere else the ground goes down into the sea, sheer under a high ground, past
  // a line of half-drowned black teeth that the waves break on
  const inside = (l) => Math.max(-PLAY + CELL / 2, Math.min(PLAY - CELL / 2, l)), was = H.slice(), teeth = [], wall = (x, z) => { const u = uOf(x, z), v = vOf(x, z); return u > PLAY ? (1 - smooth(0.05, 0.4, -v - PLAY)) * (1 - smooth(0.35, 0.75, v - PLAY)) : 0; };
  for (const side of [0, 1, 2]) for (let l = -PLAY - 0.4; l < PLAY + 0.4; l += 0.2 + 0.3 * random()) {
    const o = PLAY + 0.17 + 0.42 * random() ** 1.4, r = 0.07 + 0.13 * random() ** 1.6, [x, z] = side === 0 ? put(-o, l) : put(l, side === 1 ? o : -o); if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 0.1 || wall(x, z) > 0) continue;
    if (tops.some((t) => t.make !== 'columns' && t.out(x, z) < -0.3) && random() < 0.4) continue;
    teeth.push({ x, z, r, y: mix(-0.05, 0.15, random() ** 1.3) * (0.6 + 2.4 * r), a: random() * TAU, own: random() });
  }
  each((h, x, z, k) => {
    const o = Math.max(Math.abs(x), Math.abs(z)) - PLAY; if (o <= 0) return h;
    const from = was[cell(inside(x), inside(z))], up = wall(x, z), brink = Math.max(0.02, 0.2 + 0.34 * n1(x / 0.55 + 90, z / 0.55) + 0.16 * n3(x / 0.2, z / 0.2 + 30));      // (brink: how far out a high ground goes before it drops)
    const cliff = Math.max(0.05, from) + (0.46 + 0.2 * n3(x / 0.5 + 60, z / 0.5) + 0.12 * n1(x / 1.1 + 33, z / 1.1)) * smooth(0.06 * n2(x / 0.35, z / 0.35), 0.15, o) + 0.14 * smooth(0.14, 0.7, o);
    let sea = mix(from, -0.13 + (LOW + 0.13) * smooth(0.1, 0.8, o) + 0.02 * n3(x / 0.3, z / 0.3), mix(smooth(-0.02, 0.3, o), smooth(brink, brink + 0.16, o), smooth(0.14, 0.26, from)));
    if (up < 1) for (const t of teeth) { const d = Math.hypot(x - t.x, z - t.z) / t.r; if (d < 1.6) { const y = t.y - (t.y - LOW) * smooth(0.35, 1.6, d); if (y > sea) { sea = y; rock[k * 4] = Math.max(rock[k * 4], smooth(1.5, 1.1, d)); } } }
    if (wet[k] && h > 0.3) return h;
    if (up > 0) { const salty = smooth(1.9, 2.4, vOf(x, z)); rock[k * 4 + 2] = Math.max(rock[k * 4 + 2], up * salty); rock[k * 4 + 1] = Math.max(rock[k * 4 + 1], up * (1 - salty) * smooth(-2, -1.5, vOf(x, z))); rock[k * 4] = Math.max(rock[k * 4], up * smooth(-1.5, -2, vOf(x, z))); }
    return mix(sea, cliff, up);
  });

  // --- what water stands, and where. The sea is whatever lies under 0 and is joined to it; a hollow it can't reach is filled up
  const reach = new Uint8Array(N * N), todo = []; for (let i = 0; i < N; i++) for (const k of [i, (N - 1) * N + i, i * N, i * N + N - 1]) if (H[k] < 0 && !reach[k]) { reach[k] = 1; todo.push(k); }
  while (todo.length) { const k = todo.pop(), i = k % N, j = (k / N) | 0; for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = k + a + c * N; if (i + a < 0 || i + a >= N || j + c < 0 || j + c >= N || reach[t] || H[t] >= 0) continue; reach[t] = 1; todo.push(t); } }
  for (let k = 0; k < N * N; k++) { if (reach[k]) W[k] = 0; else if (H[k] < 0.012 && !wet[k]) H[k] = 0.012; }
  if (!reach[cell(0, 0)]) return null;                       // (the wet sand in the middle is the sea's too, or nothing comes and goes there)
  if (!openUp(H, firm)) return null;
  // (a rock pool stands no higher than the lowest place in its own rim: over that it would hang in the air)
  for (const o of ledge) if (o.pool) {
    const q = o.pool, from = cell(q.x, q.z); let held = null;
    for (; !held && q.y > H[from] + 0.008; q.y -= 0.003) { held = new Set([from]); for (const k of held) { if (Math.hypot(mid(k % N) - q.x, mid((k / N) | 0) - q.z) > q.r * 1.3 || W[k] === 0) { held = null; break; } for (const t of [k - 1, k + 1, k - N, k + N]) if (H[t] < q.y) held.add(t); } if (held) break; }
    if (held) for (const k of held) W[k] = q.y; else o.pool = null;
  }
  for (let k = 0; k < N * N; k++) if (W[k] === 0 && H[k] >= 0) W[k] = -9;
  return { H, W, rock, roads: roads.slice(0, 3), wayIn: roads[3], river, strands: 14, still: river.still, melts: 16, places, dunes, guts, gutAt, reef: ledge, columns, sinks, teeth, wind, wall, inland, firm };
}

// over each square, how far it is to the edge of still water: below 0 in it, up to 1.6 m out on dry land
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
  return Float32Array.from(W, (w, k) => (w > -1 ? CELL / 2 - inn[k] : Math.min(1.6, out[k] - CELL / 2)));
}
