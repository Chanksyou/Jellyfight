// The banks of the jungle's river, as moving water makes them (the river's own course is jungle-land.js `carve`, its water jungle-river.js).
//
// It runs fastest round the outside of a bend, and cuts in under the turf there: a lip of moss hangs over a dark hollow, roots
// lie bare in the face, and clods that broke off lie at its foot. On the inside it runs slow and drops what it carries: a bar of
// gravel, stones at the water and silt behind. Where a trail wades across, both sides are trodden down.
// The ground's own squares (5 cm) are far too coarse for that, so along the river one finer strip, bank to bank, is drawn in
// their place, with the land's own material. Feet still stand on the squares: the two are never more than a centimetre or two apart.
//
// Costs: no draw (jungle.js merges it all into what lies along the trails), one small picture, about 20,000 triangles a map.
import * as THREE from 'three';
import { CELL, HALF, N, PLAY, noise, rng, smooth } from './jungle-land.js';

const TAU = Math.PI * 2, mix = (a, b, k) => a + (b - a) * k;
const OUT = 0.16;            // how far up the bank the strip reaches (m)
const FINE = 2;              // rows of it to a step of the river (3.5 cm)
// across one side, from the bed to the land: how far from the water's edge (m; past 0: up the bank), and for a cut bank how high (below 0: m under the
// water; above: a share of the bank's height) and how dark (in the hollow under the lip)
const CUT = [[-0.06, null, 0], [-0.022, -0.016, 0.1], [0.014, -0.004, 0.7], [0.016, 0.4, 0.5], [0.001, 0.7, 0.3], [-0.01, 0.88, 0], [0.004, 1.03, 0], [0.04, 1.02, 0], [0.095, null, 0], [OUT, null, 0]];
const BAR = [-0.06, -0.035, -0.015, 0, 0.015, 0.03, 0.045, 0.065, 0.105, OUT];

export class Banks {
  // land: the finished land (its river's steps are given the shape of their banks here)
  constructor(land, seed) {
    this.land = land; this.n = noise(rng(seed + 51));
    const R = land.river, inside = (p) => Math.max(Math.abs(p.x), Math.abs(p.z)) < PLAY - 0.12;
    // the stretches it runs along the ground (a fall, and where it leaves the map, keep the ground's own squares): each step's place in one
    this.runs = [];
    let from = -1;
    for (let i = 0; i <= R.length; i++) {
      const on = i < R.length && inside(R[i]) && !R.slice(Math.max(0, i - 3), i + 4).some((p) => p.fall > 0.5);
      if (on && from < 0) from = i;
      if (!on && from >= 0) { if (i - from > 10) this.runs.push([from, i - 1]); from = -1; }
    }
    const { at } = land, even = (list) => list.map((v, i) => ((list[i - 1] ?? v) + 2 * v + (list[i + 1] ?? v)) / 4);
    R.forEach((p, i) => { p.run = this.runs.find(([a, b]) => i >= a && i <= b) || null; p.i = i; });
    let bed = R.map((p) => p.y - at(p.x, p.z)), top = [0, 1].map((s) => R.map((p) => at(...this.beside(p, s, 0.075)) - p.y));
    for (let k = 0; k < 2; k++) { bed = even(bed); top = top.map(even); }
    R.forEach((p, i) => { p.bed = Math.max(0.012, bed[i]); p.top = top.map((t) => Math.max(0.006, t[i])); });
  }
  beside(p, side, off) { const s = (side ? -1 : 1) * (p.half + off); return [p.x + p.dz * s, p.z - p.dx * s]; }
  // the river `u` steps along
  step(u) {
    const R = this.land.river, i = Math.min(R.length - 2, Math.floor(u)), a = R[i], b = R[i + 1], k = u - i, m = (n) => mix(a[n], b[n], k), l = Math.hypot(m('dx'), m('dz')) || 1;
    return { x: m('x'), z: m('z'), y: m('y'), s: m('s'), half: m('half'), bed: m('bed'), dx: m('dx') / l, dz: m('dz') / l, cut: [0, 1].map((s) => mix(a.cut[s], b.cut[s], k)), top: [0, 1].map((s) => mix(a.top[s], b.top[s], k)) };
  }
  // how far a bank is hollowed out (0..1; none where it is hardly higher than the water), and how its edge wanders (m)
  hollow(p, side) { return smooth(0.3, 0.7, p.cut[side]) * smooth(0.012, 0.028, p.top[side]); }
  wander(p, side) { return 0.03 * this.n(p.s / 0.2, 5 + 9 * side) + 0.016 * this.n(p.s / 0.065, 55 + 9 * side); }
  // the height of the river's bed, and of a bank laid down, this far from the water's edge
  laid(p, side, off) { return off < 0 ? p.y - p.bed * smooth(0, 0.75, -off / p.half) : p.y + p.top[side] * smooth(-0.004, 0.08, off); }
  // how deep the water stands there, for the river's own shader
  depth(p, off, side) {
    const c = this.hollow(p, side), o = off - this.wander(p, side);
    return mix(p.y - this.laid(p, side, o), Math.max(o < 0.012 ? 0.018 : -0.02, p.y - this.laid(p, side, o)), c);
  }
  // how high the ground is drawn here: the banks' own shape near the water, the land's anywhere else
  height(x, z) {
    const e = this.land.river.edge(x, z), g = this.land.at(x, z);
    if (!e || !e.p.run || e.off > 0.1 || e.off < -e.p.half) return g;
    const s = (x - e.p.x) * e.p.dz - (z - e.p.z) * e.p.dx > 0 ? 0 : 1, o = e.off - this.wander(e.p, s);
    return mix(mix(this.laid(e.p, s, o), o > -0.008 ? e.p.y + e.p.top[s] : this.laid(e.p, s, o), this.hollow(e.p, s)), g, smooth(0.05, 0.1, e.off));
  }
  // does the strip cover this spot, so that the ground's own square needn't be drawn?
  covers(x, z) {
    const e = this.land.river.edge(x, z), r = e && e.p.run;
    return !!r && e.off < OUT - 0.02 && e.p.i > r[0] + 2 && e.p.i < r[1] - 2;
  }
  // the strip itself, in pieces: put(geometry, x, z)
  build(put) {
    const { at, slope } = this.land, side = CUT.length, W = side * 2 + 1;
    const normal = (x, z, v) => v.set(at(x - CELL, z) - at(x + CELL, z), 2 * CELL, at(x, z - CELL) - at(x, z + CELL)).normalize(), v = new THREE.Vector3();
    for (const [from, to] of this.runs) {
      const rows = (to - from) * FINE, pos = [], dark = [];
      for (let r = 0; r <= rows; r++) {
        const p = this.step(from + r / FINE), end = smooth(0, 5, Math.min(r, rows - r) / FINE);   // (at its ends it lies on the ground's squares)
        const corner = (s, off, y, d) => { const [x, z] = this.beside(p, s, off), g = at(x, z) + 0.0008; pos.push(x, y === null ? g : mix(g, y, end), z); dark.push(d * end); };
        const half = (s, j) => {
          const c = this.hollow(p, s) * end, w = this.wander(p, s) * end, [co, ch, d] = CUT[j], bo = BAR[j], keep = Math.abs(bo) < 0.08 ? 1 : 0, off = mix(bo, co, c) + w * keep;
          if (j >= side - 2) return corner(s, off, null, 0);
          const o = mix(bo, co, c), lay = this.laid(p, s, Math.max(-p.half, o)) + (o > 0 ? 0.004 * this.n(p.s / 0.05, o * 30 + 70 + 9 * s) : 0);
          corner(s, Math.max(-p.half * 0.9, off), ch === null ? lay : mix(this.laid(p, s, bo), p.y + (ch < 0 ? ch : ch * p.top[s]), c), d * c);
        };
        for (let j = side - 1; j >= 0; j--) half(0, j);
        corner(0, -p.half, p.y - p.bed, 0);
        for (let j = 0; j < side; j++) half(1, j);
      }
      const g = new THREE.BufferGeometry(), ix = [];
      for (let r = 0; r < rows; r++) for (let j = 0; j < W - 1; j++) { const k = r * W + j; ix.push(k, k + 1, k + W, k + 1, k + W + 1, k + W); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
      const M = g.attributes.normal, bark = new Float32Array(pos.length);
      for (let k = 0; k < M.count; k++) { if (k % W === 0 || k % W === W - 1) { normal(pos[k * 3], pos[k * 3 + 2], v); M.setXYZ(k, v.x, v.y, v.z); } bark[k * 3 + 2] = dark[k]; }   // (its edges are lit as the ground beside them)
      g.setAttribute('aBark', new THREE.BufferAttribute(bark, 3));
      // cut up, so that what is out of sight isn't drawn
      for (let r = 0; r < rows; r += 24) { const q = g.clone(), p = this.step(from + r / FINE); q.setIndex(ix.slice(r * (W - 1) * 6, (r + 24) * (W - 1) * 6)); put(q.toNonIndexed(), p.x, p.z); }
    }
  }
  // what lies along them. stone(x, y, z, r, fine, tone (0: a clod of turf)) and root(points { x, y, z, r }) are jungle.js's; clear(x, z): nothing stands there
  scatter(random, stone, root, clear) {
    const { at } = this.land;
    this.homes = []; this.stones = [];   // (stones: the ones big enough for the river to part round, jungle-current.js)
    for (const [from, to] of this.runs) for (let i = from + 3; i < to - 3; i++) for (const s of [0, 1]) {
      const p = this.step(i + random()), c = this.hollow(p, s), w = this.wander(p, s), spot = (off, up) => { const [x, z] = this.beside(p, s, off + w); return { x, y: p.y + up, z }; };
      const lies = (off, r) => this.stones.push({ s: p.s, off: (s ? 1 : -1) * (p.half + off + w), r });
      if (c > 0.6) {
        if (random() < 0.42 + 1.1 * this.n(p.s / 0.13, 90 + 9 * s)) {   // a root (they come in bunches), out of the face and down into the water, or along it
          const r = 0.0016 + 0.004 * random() ** 2, along = (random() - 0.5) * 0.34, out = 0.014 + random() * 0.03, down = random() < 0.35 ? 0.35 * random() + 0.15 : -0.03 / p.top[s], h = p.top[s];
          root([0, 0.2, 0.45, 0.72, 1].map((u) => { const q = spot(0.022 - out * Math.sin(u * 1.9) * 1.5, h * mix(0.75, down, u * u) + 0.004 * Math.sin(u * 9 + i)); return { x: q.x + p.dx * along * u, y: q.y, z: q.z + p.dz * along * u, r: r * (1 - 0.75 * u) }; }));
        }
        if (random() < 0.09) { const off = -0.03 - random() * 0.02, q = spot(off, -0.004), r = 0.012 + random() * 0.014; stone(q.x, q.y, q.z, r, 1, 0); lies(off, r); }   // a clod broken off
      } else if (p.cut[s] < 0.5) {
        for (let k = 0; k < 2; k++) if (this.n(p.s / 0.4, 20 + 9 * s) + 0.55 > random()) { const off = -0.045 + 0.1 * random() ** 1.3, r = (0.003 + 0.011 * random() ** 2.5) * mix(1, 0.5, smooth(0, 0.05, off)), q = spot(off, 0); stone(q.x, this.laid(p, s, off) + r * 0.2, q.z, r, 0, 0.1 + 0.9 * random()); }   // (the bigger the nearer the water)
        if (random() < 0.05) { const off = -0.02 + random() * 0.02, q = spot(off, 0), r = 0.014 + random() * 0.016; stone(q.x, p.y - r * 0.15, q.z, r, 1, 0.1 + 0.9 * random()); lies(off, r); }
      }
      // where it can be dug and there is gravel near, a Siltling has its chimney (jungle-animals.js)
      const [x, z] = this.beside(p, s, 0.085);
      if (p.cut[s] < 0.45 && clear(x, z) && this.homes.every((h) => Math.hypot(h.x - x, h.z - z) > 0.42)) this.homes.push({ x, y: at(x, z), z, at: i, side: s, run: [from, to], yaw: random() * TAU });
    }
    return this.homes;
  }
  // over the whole map: how far to the water's edge (m), how far its bank is cut away, how high the water stands, and whether it is near at all
  picture() {
    const d = new Uint16Array(N * N * 4), h = THREE.DataUtils.toHalfFloat;
    for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) { const e = this.land.river.edge((i + 0.5) * CELL - HALF, (j + 0.5) * CELL - HALF); d[o] = h(e ? e.off : 0.5); d[o + 1] = h(e ? e.cut : 0); d[o + 2] = h(e ? e.p.y : -9); d[o + 3] = h(e ? 1 : 0); }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }
}

// a Siltling's chimney: pellets of mud set round a hole, a few high, with a dark throat
export function chimney({ x, y, z, yaw }, random) {
  const rows = [[0.017, -0.004, 0], [0.0155, 0.005, 0], [0.012, 0.011, 0], [0.0125, 0.0165, 0], [0.0095, 0.0205, 0], [0.0062, 0.0195, 0.4], [0.005, 0.012, 0.95], [0.0005, 0.006, 1]], M = 11, pos = [], dark = [], ix = [], lean = 0.2 * (random() - 0.5);
  rows.forEach(([r, h, d], i) => { for (let j = 0; j < M; j++) { const a = yaw + (j + (i % 2) * 0.5) / M * TAU, k = i < 5 ? 0.88 + 0.26 * random() : 1; pos.push(x + Math.cos(a) * r * k + lean * h, y + h * (i < 5 ? 0.9 + 0.2 * random() : 1), z + Math.sin(a) * r * k); dark.push(d); } });
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M; ix.push(a, a + M, b, b, a + M, b + M); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
  const own = new Float32Array(pos.length); dark.forEach((d, k) => { own[k * 3 + 2] = d; }); g.setAttribute('aBark', new THREE.BufferAttribute(own, 3));
  return g.toNonIndexed();
}
