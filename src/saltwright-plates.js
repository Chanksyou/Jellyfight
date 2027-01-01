// The plates of cracked salt the Saltwright's `lift` kicks up: the shape of one as it is drawn (its Warning, and what it hits), and the slab that breaks loose.
//
//   outline(o)   the plate `o` (world.land.plate(x, z)): { x, z, r, points }, in world m. A plate is a cell of a Voronoi diagram, but the salt's shader bends
//                the cracks between them with noise (shore-salt.js `q`), so the cell's edge is bent the same way back, INSET inside the crack
//   under(x, z)  the plate whose drawn crack goes round that spot (land.plate is up to 2 cm out at an edge)
//   cover(o)     its Warning's shape on the floor, for a TeleMaterial of the shape 'plate' (vfx.js), about the plate's middle
//   hits(…)      is the jelly on it, and lower than the attack reaches
//   seams(…)     hot light in every crack between them at once: it runs out along the cracks as a Warning fills, and stands up out of them, as tall as it hurts, as they burst
//   kick(…)      the plate itself flies up, leaving its hole with hot light in it, and drops back
//
// The slab is drawn with the ground's own shader (its top is the floor it came out of: night, woken, wet, lit by the jelly), so when it is back in its hole
// the ground can take over with nothing to see. Everything it does is a function of the time since its kick, so it looks the same at any frame rate.
// Two draws while any is up (the slabs and their chips; the holes and shadows), one while the seams are lit, none otherwise.
import * as THREE from 'three';
import { HALF } from './jungle-land.js';
import { hostile } from './vfx.js';

const { PI, abs, cos, exp, hypot, max, min, sin, sqrt, floor } = Math, TAU = PI * 2;
const M = 72;                                       // points round an outline
const INSET = 0.0045;                               // m: the outline lies this far inside the middle of the crack
const RINGS = [0, 0.18, 0.36, 0.54, 0.7, 0.84, 0.93, 1];
const SLOTS = 4;                                    // this many plates up at once
const THICK = 0.05, DEEP = 0.085;                   // m: how thick the salt is; how deep the hole looks
const CHIPS = 20, LEFT = 0.55;                      // chips broken off one; s they lie there before they are gone
const TOP = [0.35, 0.7, 0.9, 1], SIDE = [[0, 1, 0], [0.09, 1.004, 0.002], [0.3, 0.985, 0.008], [0.62, 0.955, 0.012], [1, 0.84, 0.014]];   // its sides, row by row: how far down (of THICK), how wide, how jagged (m)
const clamp01 = (x) => min(1, max(0, x)), smooth = (a, b, x) => { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const _n = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class Plates {
  // world: the Paleshore (shore.js); holder: what its two meshes are put in
  constructor(world, holder) {
    this.land = world.land; this.plates = new Map(); this.covers = new Map();
    const t = world.uniforms.uNoise.value.image; this.noise = t.data; this.n = t.width;
    this.slots = Array.from({ length: SLOTS }, () => ({ o: -1, t: 0, secs: 0, high: 0, end: 0 }));
    const ground = world.root.getObjectByName('jungle ground').material, four = (f) => Array.from({ length: SLOTS }, f), hot = hostile('saltwright').clone().convertSRGBToLinear();
    this.own = { uBase: { value: four(() => new THREE.Vector4()) }, uLift: { value: four(() => new THREE.Vector4()) }, uLean: { value: four(() => new THREE.Vector3(0, 1, 0)) }, uHole: { value: four(() => new THREE.Vector3()) }, uHot: { value: hot } };   // uBase: its middle, and s since its kick; uLift: up (m), tilted in x and z, turned; uLean: the ground's normal there; uHole: how open it shows, how hot it is, how dark its shadow
    const uniforms = { ...ground.uniforms, ...this.own };
    this.slab = this.mesh(holder, slabIndex(), { position: 3, normal: 3, aKind: 4, aFly: 4, aFrom: 4 }, SLAB, new THREE.ShaderMaterial({ name: 'saltwright slab', vertexShader: SLAB_VERTEX, fragmentShader: ground.fragmentShader.replace('void main()', 'void ground()') + SLAB_FRAGMENT, uniforms }));
    this.hole = this.mesh(holder, holeIndex(), { position: 3, normal: 3, aKind: 4 }, HOLE, new THREE.ShaderMaterial({ name: 'saltwright hole', vertexShader: HOLE_VERTEX, fragmentShader: HOLE_FRAGMENT, uniforms, transparent: true, depthWrite: false }));
    { const g = new THREE.BufferGeometry(); for (const [name, size] of [['position', 3], ['aUp', 4]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(size * 3), size)); g.setIndex([0, 1, 2]);
      const m = this.seam = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'saltwright seams', vertexShader: SEAM_VERTEX, fragmentShader: SEAM_FRAGMENT, uniforms: { ...ground.uniforms, uHot: this.own.uHot, uFrom: { value: new THREE.Vector3() }, uSeam: { value: new THREE.Vector2() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, premultipliedAlpha: true }));
      m.name = 'saltwright seams'; m.frustumCulled = m.visible = false; m.userData.noCollide = m.userData.noCameraFade = true; m.renderOrder = 4; holder.add(m); }
    this.hole.renderOrder = -1;                     // (before the jelly and the rest of what is see-through)
  }
  mesh(holder, index, attributes, count, material) {
    const g = new THREE.BufferGeometry(); g.setIndex(index);
    for (const [name, size] of Object.entries(attributes)) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * SLOTS * size), size).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.Mesh(g, material); m.name = material.name; m.frustumCulled = m.visible = false; m.userData.noCollide = m.userData.noCameraFade = true; holder.add(m);
    return m;
  }

  // ---- its shape
  // the noise picture as the shader reads it, one channel (0 r, 1 g)
  read(u, v, c) {
    const { n, noise } = this; u = u * n - 0.5; v = v * n - 0.5; const i = floor(u), j = floor(v), a = u - i, b = v - j, at = (p, q) => noise[(((q % n) + n) % n * n + ((p % n) + n) % n) * 4 + c] / 255;
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  }
  // how far the shader bends the cracks at a spot: shore-salt.js `q`
  bend(x, z, c) { return (this.read(x * 1.9, z * 1.9, c) - 0.5) * 0.034 + (this.read(x * 8.3, z * 8.3, c) - 0.5) * 0.007; }
  under(x, z) { return this.land.plate(x + this.bend(x, z, 0), z + this.bend(x, z, 1)); }
  outline(o) {
    const was = this.plates.get(o); if (was) return was;
    const P = this.land.plates, X = P[o], Z = P[o + 1];
    let cell = [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]];
    for (let i = 0; i < P.length; i += 6) {         // its cell: what is left of a square once every other plate has had its half
      const u = P[i] - X, v = P[i + 1] - Z, l = hypot(u, v); if (i === o || l > 1.6 || !l) continue;
      const far = (p) => (p[0] * u + p[1] * v) / l - l / 2 + INSET, next = [];
      cell.forEach((p, k) => { const q = cell[(k + 1) % cell.length], a = far(p), b = far(q); if (a <= 0) next.push(p); if (a * b < 0) next.push([p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)]); });
      cell = next;
    }
    // M points along it, one on every corner, each bent as the crack is
    const long = cell.map((p, i) => { const q = cell[(i + 1) % cell.length]; return hypot(q[0] - p[0], q[1] - p[1]); }), all = long.reduce((a, b) => a + b), points = [];
    cell.forEach((p, i) => {
      const q = cell[(i + 1) % cell.length], before = long.slice(0, i).reduce((a, b) => a + b, 0), k0 = Math.round(before / all * M), k1 = Math.round((before + long[i]) / all * M);
      for (let k = k0; k < k1; k++) { const t = (k - k0) / (k1 - k0); points.push([X + p[0] + (q[0] - p[0]) * t, Z + p[1] + (q[1] - p[1]) * t]); }
    });
    for (const p of points) { const [x, z] = p; for (let k = 0; k < 16; k++) { const a = x - this.bend(p[0], p[1], 0), b = z - this.bend(p[0], p[1], 1); p[0] += (a - p[0]) * 0.6; p[1] += (b - p[1]) * 0.6; } }
    let area = 0, x = 0, z = 0; points.forEach(([a, b], i) => { const [c, d] = points[(i + 1) % M], w = (a - X) * (d - Z) - (c - X) * (b - Z); area += w; x += (a + c - 2 * X) * w; z += (b + d - 2 * Z) * w; });
    x = X + x / 3 / area; z = Z + z / 3 / area;
    const shape = { x, z, r: max(...points.map((p) => hypot(p[0] - x, p[1] - z))), points }; this.plates.set(o, shape);
    return shape;
  }
  cover(o) {
    const was = this.covers.get(o); if (was) return was;
    const { x, z, points } = this.outline(o), pos = [], uv = [], ix = [];
    for (const t of RINGS) for (const [a, b] of points) { const u = (a - x) * t, v = (b - z) * t; pos.push(u, 0, v); uv.push(t, t === 1 ? 0 : inside(points, x + u, z + v)); }
    for (let k = 0; k < RINGS.length - 1; k++) for (let i = 0; i < M; i++) { const a = k * M + i, b = k * M + (i + 1) % M; if (k) ix.push(a, b, a + M); ix.push(b, b + M, a + M); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); this.covers.set(o, g);
    return g;
  }
  // the covers of the plates within `far` m of (x, z), one a call: worked out as it wakes, so none is while you fight
  ready(x, z, far) { const P = this.land.plates; for (let i = 0; i < P.length; i += 6) if (!this.covers.has(i) && hypot(P[i] - x, P[i + 1] - z) < far) { this.cover(i); return; } }
  // every crack within `far` of (x, z) where the ground is within `flat` m of `y`, as one shape: a low wall along each plate's edge. Made once, the first time it is asked for
  sew(x, z, far, y, flat) {
    if (this.sewn) return; this.sewn = true; const P = this.land.plates, pos = [], up = [], ix = [], { at } = this.land;
    for (let i = 0; i < P.length; i += 6) {
      if (hypot(P[i] - x, P[i + 1] - z) > far) continue; const { points } = this.outline(i); let along = i * 0.37, last = -1;
      for (let k = 0; k <= M; k += 2) { const [a, b] = points[k % M], [c, d] = points[(k + M - 2) % M], h = at(a, b), n = pos.length / 3; along += hypot(a - c, b - d); if (abs(h - y) > flat) { last = -1; continue; } const [e, f] = points[(k + 2) % M], l = hypot(e - c, f - d) || 1, u = (e - c) / l, v = (f - d) / l; pos.push(a, h, b, a, h, b); up.push(0, along, u, v, 1, along, u, v); if (last >= 0) ix.push(last, n, last + 1, last + 1, n, n + 1); last = n; }
    }
    const g = this.seam.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aUp', new THREE.Float32BufferAttribute(up, 4)); g.setIndex(ix);
  }
  // the light in them now: out as far as `front` from (x, z), `k` bright and `tall` m high (nothing: out)
  seams(x = 0, z = 0, front = 0, k = 0, tall = 0) { const U = this.seam.material.uniforms; this.seam.visible = k > 0.01; U.uFrom.value.set(x, z, front); U.uSeam.value.set(k, tall); }
  // is the jelly's middle on it, its feet lower than `height` over the ground? (body: kept for the hit rules' shape; a plate hits what stands on it)
  hits(o, feet, body, height) { return feet.y - this.land.at(feet.x, feet.z) < height && within(this.outline(o).points, feet.x, feet.z); }

  // ---- it flies: `high` m up in a few frames, back in its hole after `secs`
  kick(o, high, secs) {
    let k = this.slots.findIndex((s) => s.o === o); if (k < 0) k = this.slots.findIndex((s) => s.o < 0); if (k < 0) k = this.slots.reduce((b, s, i, S) => (S[b].end - S[b].t < s.end - s.t ? b : i), 0);
    const S = this.slots[k], C = this.outline(o), a = Math.random() * TAU; Object.assign(S, { o, t: 0, secs, high, end: secs + 0.75 + LEFT, ax: cos(a), az: sin(a), turn: (Math.random() - 0.5) * 0.7, thick: THICK * min(1.15, 0.7 + C.r * 1.6) });
    const { x, z } = C, y = this.land.at(x, z); this.lean(C, y, this.own.uLean.value[k]); this.own.uBase.value[k].set(x, y, z, 0);
    this.fillSlab(k, S, C, y); this.fillHole(k, S, C, y); this.pose(k);
    this.slab.visible = this.hole.visible = true;
  }
  normal(x, z, to) { const { at } = this.land, e = 0.025; return to.set(at(x - e, z) - at(x + e, z), 2 * e, at(x, z - e) - at(x, z + e)).normalize(); }
  // which way its rim lies: the level its hole is seen through
  lean({ x, z, points }, y, to) { let a = 0, b = 0, c = 0, d = 0, e = 0; for (const [p, q] of points) { const u = p - x, v = q - z, h = this.land.at(p, q) - y; a += u * u; b += u * v; c += v * v; d += u * h; e += v * h; } const l = a * c - b * b; return to.set((b * e - c * d) / l, 1, (b * d - a * e) / l).normalize(); }
  update(dt) {
    if (!this.slab.visible) return;
    let any = false; this.slots.forEach((S, k) => { if (S.o < 0) return; S.t += dt; if (S.t >= S.end) S.o = -1; else any = true; this.pose(k); });
    this.slab.visible = this.hole.visible = any;
  }
  // where slab `k` is now
  pose(k) {
    const S = this.slots[k], { t, secs: T, high } = S, H = this.own.uHole.value[k], L = this.own.uLift.value[k]; this.own.uBase.value[k].w = S.o < 0 ? -1 : t;
    if (S.o < 0) { H.set(0, 0, 0); L.set(0, 0, 0, 0); return; }
    const rise = min(0.15, T * 0.24), drop = min(0.26, T * 0.36), hang = T - drop, u = clamp01(t / rise), v = clamp01((t - hang) / drop), after = t - T;
    let up = high * (1 - (1 - u) ** 3) * (1 - 0.1 * clamp01((t - rise) / (hang - rise)) ** 2) * (1 - v * v);
    if (after > 0) up = 0.007 * max(0, sin(after / 0.13 * PI)) * exp(-after * 14);
    const far = up / high, tip = 0.36 * far * (0.75 + 0.35 * sin(t * 5 + 0.4)) + (after > 0 ? 0.05 * sin(after * 38) * exp(-after * 13) : 0);
    L.set(up, S.ax * tip, S.az * tip, S.turn * far * (0.5 + 0.5 * clamp01(t / hang)));
    if (after > 0.35) L.x = -1;                      // (it is the floor again)
    H.set(min(1, t / 0.02) * smooth(0.32, 0.03, after), 1.5 * exp(-t * 7) + 0.42 * (1 - v) + (after > 0 ? 0.9 * exp(-after * 9) : 0), 0.62 * smooth(0, 0.35, far));
  }

  // ---- a kick's shapes, written into the pool
  fillSlab(k, S, { x, z, points }, y) {
    const g = this.slab.geometry.attributes, { at } = this.land; let v = k * SLAB; const rough = jag(k + S.ax * 9);
    const put = (px, py, pz, nx, ny, nz, what, down, along) => { g.position.setXYZ(v, px, py, pz); g.normal.setXYZ(v, nx, ny, nz); g.aKind.setXYZW(v, k, what, down, along); g.aFly.setXYZW(v, 0, 0, 0, 0); g.aFrom.setXYZW(v, 0, 0, 0, 0); v++; };
    const top = (t, i) => { const X = x + (points[i][0] - x) * t, Z = z + (points[i][1] - z) * t; this.normal(X, Z, _n); put(X - x, at(X, Z) - y, Z - z, _n.x, _n.y, _n.z, 0, 0, 0); };
    this.normal(x, z, _n); put(0, 0, 0, _n.x, _n.y, _n.z, 0, 0, 0);
    for (const t of TOP) for (let i = 0; i < M; i++) top(t, i);
    // the sides: broken, not cut. Each row lies in or out of the one over it, lumps running down through several
    let along = 0; const p = this.side ||= Array.from({ length: SIDE.length * M }, () => new THREE.Vector3());
    SIDE.forEach(([down, wide, by], j) => points.forEach(([a, b], i) => {
      const d = down * S.thick * (j === SIDE.length - 1 ? 1 + 0.28 * rough(i / M * 7) : 1 + (j ? 0.2 * rough(i / M * 16 + j) : 0)), l = hypot(a - x, b - z), r = l * wide + by * (rough(i / M * 11 + 5 + j * 0.35) + 0.8 * rough(i / M * 27 + 9 * j)) - (j === 0 ? 0 : 0.0004);
      p[j * M + i].set((a - x) / l * r, at(a, b) - y - d, (b - z) / l * r);
    }));
    for (let j = 0; j < SIDE.length; j++) { along = 0; for (let i = 0; i <= M; i++) {
      const c = j * M + i % M, q = p[c]; _a.subVectors(p[j * M + (i + 1) % M], p[j * M + (i + M - 1) % M]); _b.subVectors(p[min(SIDE.length - 1, j + 1) * M + i % M], p[max(0, j - 1) * M + i % M]); _n.crossVectors(_b, _a).normalize(); if (_n.x * q.x + _n.z * q.z < 0) _n.negate();
      if (i) along += p[i % M].distanceTo(p[(i - 1) % M]);
      put(q.x, q.y, q.z, _n.x, _n.y, _n.z, 1, (points[i % M] && at(points[i % M][0], points[i % M][1]) - y) - q.y, along);
    } }
    put(0, -S.thick * 1.12, 0, 0, -1, 0, 1, S.thick * 1.12, 0);
    // chips off its edge: some as it breaks loose, the rest as it comes down
    for (let c = 0; c < CHIPS; c++) {
      const i = floor(Math.random() * M), [a, b] = points[i], l = hypot(a - x, b - z), late = c >= CHIPS * 0.4, from = late ? S.secs : 0.015, out = 0.14 + 0.5 * Math.random(), up = (late ? 0.55 : 1) * (0.7 + 0.7 * Math.random()), side = (Math.random() - 0.5) * 0.3, size = 0.0045 + 0.0095 * Math.random() ** 1.6;
      const vx = (a - x) / l * out - (b - z) / l * side, vz = (b - z) / l * out + (a - x) / l * side, y0 = at(a, b) - y; let land = 2 * up / 9.81; for (let q = 0; q < 3; q++) { const y1 = at(a + vx * land, b + vz * land) - y - y0 + size * 0.4; land = (up + sqrt(max(0, up * up - 2 * 9.81 * y1))) / 9.81; }
      const spin = (Math.random() - 0.5) * 40, corner = (q) => _a.set(q & 1 ? 1 : -1, q & 2 ? 0.7 : -0.7, q & 4 ? 0.8 : -0.8).multiplyScalar(size * (0.55 + 0.6 * abs(rough(c * 1.7 + q * 0.37)))); 
      for (const face of FACES) { const P = face.map((q) => corner(q).clone()); _n.crossVectors(_b.subVectors(P[1], P[0]), _a.subVectors(P[2], P[0])).normalize(); for (const q of P) { g.position.setXYZ(v, q.x, q.y, q.z); g.normal.setXYZ(v, _n.x, _n.y, _n.z); g.aKind.setXYZW(v, k, 2, land, spin); g.aFly.setXYZW(v, vx, up, vz, from); g.aFrom.setXYZW(v, a - x, y0, b - z, c); v++; } }
    }
    send(g, k * SLAB, SLAB);
  }
  fillHole(k, S, { x, z, points }, y) {
    const g = this.hole.geometry.attributes, { at } = this.land; let v = k * HOLE;
    const put = (px, py, pz, nx, ny, nz, what, down, along) => { g.position.setXYZ(v, px, py, pz); g.normal.setXYZ(v, nx, ny, nz); g.aKind.setXYZW(v, k, what, down, along); v++; };
    put(0, 0, 0, 0, 1, 0, 0, 1, 0);                 // its shadow: whole in the middle, gone at its edge
    for (const [t, dark] of [[0.72, 1], [1.08, 0]]) for (const [a, b] of points) put((a - x) * t, 0, (b - z) * t, 0, 1, 0, 0, dark, 0);
    put(0, -DEEP, 0, 0, 1, 0, 1, DEEP, 0);          // the floor of the hole, then its walls
    for (const [a, b] of points) put((a - x) * 0.9, at(a, b) - y - DEEP, (b - z) * 0.9, 0, 1, 0, 1, DEEP, 0);
    for (const [down, wide] of [[0, 1.012], [0.35, 0.99], [1, 0.9]]) { let along = 0; for (let i = 0; i <= M; i++) { const [a, b] = points[i % M], [c, d] = points[(i + M - 1) % M], [e, f] = points[(i + 1) % M], l = hypot(e - c, f - d) || 1; if (i) along += hypot(a - c, b - d); put((a - x) * wide, at(a, b) - y - DEEP * down, (b - z) * wide, -(f - d) / l, 0, (e - c) / l, 1, DEEP * down, along); } }
    send(g, k * HOLE, HOLE);
  }

  reset() { this.seams(); for (const S of this.slots) S.o = -1; this.slots.forEach((_, k) => this.pose(k)); this.slab.visible = this.hole.visible = false; }
  dispose() { for (const m of [this.slab, this.hole, this.seam]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } for (const g of this.covers.values()) g.dispose(); this.covers.clear(); this.plates.clear(); }
}

const send = (g, from, count) => { for (const a of Object.values(g)) { a.addUpdateRange(from * a.itemSize, count * a.itemSize); a.needsUpdate = true; } };
// how far inside an outline a point of it is (m), and whether it is inside at all
function inside(points, x, z) { let d = 9; points.forEach(([a, b], i) => { const [c, e] = points[(i + 1) % points.length], u = c - a, v = e - b, t = clamp01(((x - a) * u + (z - b) * v) / (u * u + v * v)); d = min(d, hypot(x - a - u * t, z - b - v * t)); }); return d; }
function within(points, x, z) { let is = false; for (let i = 0, j = points.length - 1; i < points.length; j = i++) { const [a, b] = points[i], [c, d] = points[j]; if ((b > z) !== (d > z) && x < a + (z - b) * (c - a) / (d - b)) is = !is; } return is; }
// a rough line of its own for each number: -1..1
const jag = (own) => (x) => (sin(x * 2.1 + own * 7.7) + sin(x * 3.7 + own * 3.1 + 1.3 * sin(x * 1.3)) + 0.7 * sin(x * 8.3 + own)) / 2.7;

// ---- how the pool is laid out: a slab's corners (its top, its sides, its underside, its chips), then the triangles between them, for every slot
const FACES = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
const TOPS = 1 + TOP.length * M, SIDES = SIDE.length * (M + 1), SLAB = TOPS + SIDES + 1 + CHIPS * 24, HOLE = 1 + 2 * M + 1 + M + 3 * (M + 1);
function slabIndex() {
  const ix = [];
  for (let s = 0; s < SLOTS; s++) {
    const o = s * SLAB, e = o + TOPS, under = e + SIDES;
    for (let i = 0; i < M; i++) { const n = (i + 1) % M; ix.push(o, o + 1 + n, o + 1 + i); for (let j = 0; j < TOP.length - 1; j++) { const a = o + 1 + j * M + i, b = o + 1 + j * M + n; ix.push(a, b, a + M, b, b + M, a + M); } }
    for (let j = 0; j < SIDE.length - 1; j++) for (let i = 0; i < M; i++) { const a = e + j * (M + 1) + i, b = a + M + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
    for (let i = 0; i < M; i++) { const a = e + (SIDE.length - 1) * (M + 1) + i; ix.push(under, a, a + 1); }
    for (let c = 0; c < CHIPS * 6; c++) { const a = under + 1 + c * 4; ix.push(a, a + 1, a + 2, a, a + 2, a + 3); }
  }
  return ix;
}
function holeIndex() {
  const ix = [];
  for (let s = 0; s < SLOTS; s++) {
    const o = s * HOLE, f = o + 1 + 2 * M, w = f + 1 + M;
    for (let i = 0; i < M; i++) { const n = (i + 1) % M, a = o + 1 + i, b = o + 1 + n; ix.push(o, b, a, a, b, a + M, b, b + M, a + M); }
    for (let i = 0; i < M; i++) ix.push(f, f + 1 + (i + 1) % M, f + 1 + i);
    for (let j = 0; j < 2; j++) for (let i = 0; i < M; i++) { const a = w + j * (M + 1) + i, b = a + M + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  return ix;
}

// ---- the shaders
const MAP = (1 / (2 * HALF)).toFixed(6);
const POSE = /* glsl */`
uniform vec4 uBase[${SLOTS}], uLift[${SLOTS}]; uniform vec3 uLean[${SLOTS}], uHole[${SLOTS}];
attribute vec4 aKind;        // which slab, what it is a part of, how far down (m), how far round (m)
mat3 turned(vec3 axis, float a) { float c = cos(a), s = sin(a), k = 1.0 - c; return mat3(c + axis.x * axis.x * k, axis.x * axis.y * k + axis.z * s, axis.x * axis.z * k - axis.y * s, axis.x * axis.y * k - axis.z * s, c + axis.y * axis.y * k, axis.y * axis.z * k + axis.x * s, axis.x * axis.z * k + axis.y * s, axis.y * axis.z * k - axis.x * s, c + axis.z * axis.z * k); }
mat3 tipped(vec4 lift) { float a = length(lift.yz); return turned(a > 1e-5 ? vec3(lift.z, 0.0, -lift.y) / a : vec3(1.0, 0.0, 0.0), a) * turned(vec3(0.0, 1.0, 0.0), lift.w); }
`;
const SLAB_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${POSE}
attribute vec4 aFly;         // a chip: how fast it goes, and when it leaves (s). (Its aKind: when it lands, how fast it spins)
attribute vec4 aFrom;        // where from, and its number
varying vec3 vAt, vN;        // what the ground's shader asks: where on the ground (where it broke out of it), and which way it faces now
varying vec3 vNow; varying vec4 vPart;   // where it is now; what it is (0 its top, 1 broken salt), how far down, how far round, and how lit from below
void main() {
  int s = int(aKind.x + 0.5); vec4 base = uBase[s], lift = uLift[s]; vec3 p = position, n = normal;
  vPart = vec4(aKind.y, aKind.z, aKind.w, uHole[s].y);
  if (aKind.y > 1.5) {
    float t = base.w - aFly.w, on = min(t, aKind.z); mat3 spun = turned(normalize(vec3(sin(aFrom.w * 5.1), cos(aFrom.w * 3.7), sin(aFrom.w * 2.3 + 1.0))), aFrom.w + aKind.w * on);
    n = spun * n; vAt = base.xyz + aFrom.xyz + position * 1.5; vPart.y = 0.009 * fract(aFrom.w * 0.37); vPart.z = aFrom.w * 0.13 + dot(position, vec3(3.0, 1.0, 2.0)); vPart.w *= exp(-3.0 * on * 4.0);
    p = aFrom.xyz + aFly.xyz * on - vec3(0.0, 4.905 * on * on, 0.0) + spun * p * step(0.0, t) * step(0.0, base.w) * smoothstep(${LEFT.toFixed(2)}, ${(LEFT - 0.25).toFixed(2)}, t - aKind.z);
  } else {
    mat3 how = tipped(lift); vAt = base.xyz + p; if (aKind.y > 0.5) vAt.y = base.y;
    p = how * p + vec3(0.0, lift.x, 0.0); n = how * n;
    if (lift.x < -0.5 || base.w < 0.0) p = vec3(0.0);
  }
  vNow = base.xyz + p; vN = n;
  vec4 mvPosition = viewMatrix * vec4(vNow, 1.0); mvPosition.xyz *= mix(0.987, 0.9975, clamp(lift.x * 40.0, 0.0, 1.0));      // (back in its hole it lies over the ground it was, and over the hole: a hair nearer the eye)
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
// broken salt: a white crust, then grey bands, all of it snapped off in lumps (the ground's own small cracks, drawn finer), dark and damp at its foot
const BROKEN = /* glsl */`
float lumps(vec2 q) {
  vec4 a = texture2D(uNoise, q * vec2(4.0, 3.0)), b = texture2D(uNoise, q * 11.0 + 0.4); q += (a.rg - 0.5) * 0.03 + (b.gb - 0.5) * 0.012;      // (bent, or its lumps come out as even as scales)
  return 0.2 * smoothstep(0.0, 0.5, texture2D(uSalt, (q * vec2(2.6, 4.2) - 2.0) * ${MAP} + 0.5).g) + 0.55 * a.g + 0.3 * b.g + 0.22 * texture2D(uNoise, q * 27.0).b - 0.12;
}
vec3 broken(vec2 q, float down, out float high) {
  high = lumps(q); float y = down + 0.022 * (high - 0.5), band = texture2D(uNoise, vec2(q.x * 0.5 + 0.35 * high, y * 6.0)).g;
  vec3 c = mix(uSaltB * 1.1, mix(uSaltA * 0.7, uSaltB * 0.85, smoothstep(0.32, 0.68, band)), smoothstep(0.003, 0.012, y));
  c = mix(c, uSaltC * 0.42, smoothstep(0.02, 0.055, y) * 0.75);
  return c * (0.3 + 1.3 * high);
}
`;
const SLAB_FRAGMENT = /* glsl */`
varying vec3 vNow; varying vec4 vPart; uniform vec3 uHot;
${BROKEN}
void main() {
  ground();
  vec2 q = vec2(vPart.z, vPart.y); float h, a, b; vec3 col = broken(q, vPart.y, h); broken(q + vec2(0.0012, 0.0), vPart.y, a); broken(q + vec2(0.0, 0.0012), vPart.y, b);
  if (vPart.x < 0.5) return;
  vec3 n = normalize(vN), side = normalize(vec3(n.z, 0.0, -n.x) + 1e-5), v = cameraPosition - vNow; float far = length(v);
  n = normalize(n + (side * (a - h) - vec3(0.0, 1.0, 0.0) * (b - h)) * -7.0);
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight + uMoon * max(0.0, dot(n, uMoonDir)), j = uJ + vec3(0.0, 0.07, 0.0) - vNow; float dj = dot(j, j);
  L += uJellyColor * uJellyLight * 1.25 / (dj + uJellySoft.x) * mix(uJellySoft.y, 1.0, max(0.0, dot(j / sqrt(dj + 1e-6), n)));
  L += uHot * vPart.w * (0.12 + 0.9 * max(0.0, 0.35 - n.y)) * smoothstep(-0.005, 0.05, vPart.y);      // the hot light out of the hole, on what hangs over it
  keeps = min(1.0, vPart.w * 1.6); gl_FragColor = vec4(mix(col * L, uHaze, hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// The hole. Nothing is cut out of the ground: the inside of a hole seen through its mouth covers just the mouth, so it is drawn over the ground, as deep into
// the picture as the mouth is (what stands in front of it still hides it)
const HOLE_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${POSE}
uniform sampler2D uLand; uniform vec3 uMoonDir;
varying vec3 vIn, vShow; varying vec4 vPart;
void main() {
  int s = int(aKind.x + 0.5); vec4 base = uBase[s]; vec3 p = base.xyz + position; vPart = vec4(aKind.yzw, 0.0); vShow = uHole[s]; vIn = p;
  if (aKind.y < 0.5) {       // the slab's shadow, slid away from the moon as it rises
    p.xz -= uMoonDir.xz / max(0.3, uMoonDir.y) * uLift[s].x; p.y = texture2D(uLand, p.xz * ${MAP} + 0.5).r;
  } else { vec3 d = p - cameraPosition; p = cameraPosition + d * min(1.0, dot(base.xyz - cameraPosition, uLean[s]) / min(-1e-4, dot(d, uLean[s]))); }
  if (vShow.x <= 0.0) p = cameraPosition;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0); mvPosition.xyz *= aKind.y < 0.5 ? 0.996 - 0.03 * smoothstep(0.03, 0.09, uLift[s].x) : uBase[s].w > 0.1 && uLift[s].x < 0.02 ? 0.998 : 0.992;   // (its shadow well over the bumps it lies on, once the slab is clear of it; the hole under the slab, once that is back)
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const HOLE_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uNoise, uSalt; uniform vec3 uSaltA, uSaltB, uSaltC, uCrack, uHot, uSky, uMoon; uniform float uNight;
varying vec3 vIn, vShow; varying vec4 vPart;
${BROKEN}
void main() {
  #include <logdepthbuf_fragment>
  if (vPart.x < 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, smoothstep(0.0, 1.0, vPart.y) * vShow.z * vShow.x); return; }
  float h, down = vPart.y, low = down / ${DEEP.toFixed(3)}; vec3 col = broken(vec2(vPart.z, down), down, h) * (uSky * uNight + uMoon * 0.2) * (1.0 - 0.93 * smoothstep(0.02, 0.6, low));
  // the hot light comes up out of the cracks in its floor
  vec4 a = texture2D(uNoise, vIn.xz * 0.9), b = texture2D(uNoise, vIn.xz * 4.0); float v = abs(a.g + 0.12 * (b.g - 0.5) - 0.5), wall = 1.0 - step(0.999, low);
  col += uHot * vShow.y * mix(0.03 + (0.3 * exp(-v * 30.0) + 1.5 * smoothstep(0.02, 0.0, v)) * smoothstep(0.42, 0.62, a.r), 0.8 * low * low * (0.1 + 1.1 * h), wall);
  gl_FragColor = vec4(col, vShow.x);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// The light in the seams: brightest in the crack, thinning to nothing at the top of it, and as uneven as a flame
const SEAM_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uT; uniform vec3 uFrom; uniform vec2 uSeam; attribute vec4 aUp; varying vec2 vUp;      // aUp: its foot (0) or its top, how far along (m), which way the crack goes there
void main() {
  float d = distance(position.xz, uFrom.xy), on = smoothstep(uFrom.z, uFrom.z - 0.05, d), lick = 0.72 + 0.28 * sin(aUp.y * 71.0 + uT * 23.0) * sin(aUp.y * 29.0 - uT * 17.0);
  vUp = vec2(aUp.x, on * uSeam.x * (1.0 + 2.6 * smoothstep(0.2, 0.0, uFrom.z - d)) * (0.45 + 0.9 * smoothstep(0.7, 0.0, d)));      // (brightest where it runs, and round the fists it comes from)
  vec3 at = position + vec3(0.0, 0.002 + aUp.x * uSeam.y * lick, 0.0), aside = normalize(cross(vec3(aUp.z, 0.0, aUp.w), cameraPosition - at));      // (and a few millimetres wide to the eye, or one that runs straight away from it would not be seen)
  vec4 mv = viewMatrix * vec4(at + aside * (aUp.x - 0.5) * 0.009, 1.0); mv.xyz *= 0.996; gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;
const SEAM_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uHot; varying vec2 vUp;
void main() {
  #include <logdepthbuf_fragment>
  float a = vUp.y * (1.0 - vUp.x) * (1.0 - 0.6 * vUp.x); gl_FragColor = vec4(uHot * a * 1.6 + vec3(0.5, 0.32, 0.2) * a * a, min(1.0, a));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
