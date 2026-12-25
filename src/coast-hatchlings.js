// The Morrowstrand's hatchlings: now and then (EVERY) a few small sea turtles dig themselves up out of the sand at the foot of the Long Dune, and row down to the sea. Nothing harms them.
//
// The way down is worked out once, from the sea back over the sand (`wayDown`: how far each square is by the easiest way round the rocks), so whichever nest they come from
// they find it. On the sand they row, one fore flipper and the hind one across from it, then the other two, and it is each stroke that shoves them on: what they have gone sets their
// flippers, so what is pushing stays where it is. They stop to rest with their heads up, they stick at a ripple and row at it till they are over, and they hurry when the jelly is by them.
// Each leaves a faint track, which the next wave takes. The water lifts them, the backwash has them out, and they swim down and dim away.
import { CELL, HALF, N, rng, smooth } from './jungle-land.js';
import { lit } from './jungle-shader.js';
import { FOOT, HEAD, LIGHT, NEST, Shape, TAU, TRACK, clamp, ease, many, springs, wrap } from './coast-walk.js';
import { laid } from './coast-crabs.js';

const EVERY = [60, 100], FEW = 5, MOST = 9;          // s from one clutch to the next; how many are in one
const SIZE = 0.027;                                  // m, its shell from end to end
const PACE = 0.036, HURRY = 1.8, NEAR = 0.5;         // m/s over sand; how much faster with the jelly, or a bug, this near (m)
const STRIDE = 0.98;                                 // of SIZE: how far both strokes take it
const PRINT = 0.05, KEEP = 60, PRINTS = 230;         // m between one piece of a track and the next; s it lasts; how many there may be
const LEAST = 0.8;                                   // what a square of open water costs on the way, beside 1 for flat sand
const QUICK = [8, 7, 6, 7], [HEADUP, TIP, SWIM, DIG] = [0, 1, 2, 3];

function turtleShape() {
  const s = new Shape();
  s.egg([0, 0.14, 0.42, 0.74, 1], 8, [0.4, 0.19, 0.5], [0, 0, 0], (u) => Math.sin(Math.PI * u ** 0.86) ** 0.62);
  s.egg([0, 0.55, 1], 5, [0.105, 0.09, 0.15], [1, 0, 0], (u) => (u < 0.3 ? 0.6 : u < 0.8 ? 1 : 0.3));
  for (const side of [-1, 1]) { s.sheet([0, 0.4, 0.75, 1], 1, (u, v) => [[u, v - 0.4, 0], [0, 1, 0], [2, side, 0, u]]); s.sheet([0, 0.6, 1], 1, (u, v) => [[u, v - 0.5, 0], [0, 1, 0], [3, side, 0, u]]); }
  return s.done();
}
const VERTEX = /* glsl */`
uniform vec3 uShell, uEdge;
attribute vec4 aPart, aAt, aRot;     // under its middle, how big it is · how it is turned
attribute vec4 aGo;                  // its strokes, its head up, how much it swims, a number of its own
attribute vec4 aMore;                // how high the ground is, and the sea; how much of it is left to see
flat varying float vPart; centroid varying vec3 vSkin; varying float vLeft;
${HEAD}
void main() {
  float part = aPart.x, side = aPart.y, u = aPart.w, swim = aGo.z; vPart = part; vLeft = aMore.z; vSkin = vec3(position.xz, 1.0); vTint = uShell;
  if (part < 0.5) { float ridge = 0.02 * smoothstep(0.05, 0.0, abs(abs(position.x) - 0.16)) + 0.028 * smoothstep(0.05, 0.0, abs(position.x)); at_ = position; at_.y = 0.17 + (position.y > 0.0 ? position.y + ridge : position.y * 0.45); no_ = normal; vSkin.z = normal.y; }
  else if (part < 1.5) { vec3 p = position; no_ = normal; float up = aGo.y * 0.55 - 0.12; spin(p.zy, up); spin(no_.zy, up); at_ = vec3(0.0, 0.17 + 0.1 * aGo.y, 0.56) + p; vTint = mix(uShell, uEdge, 0.18); vSkin.z = normal.y; }
  else {
    // fore flippers row turn about, and the hind one goes with the fore one across from it; in the water both beat together, like wings
    bool fore = part < 2.5; float f = fract(aGo.x + (side > 0.0 ? 0.5 : 0.0) + (fore ? 0.0 : 0.5)), way = f < 0.55 ? 1.0 - 2.0 * f / 0.55 : 2.0 * smoothstep(0.0, 1.0, (f - 0.55) / 0.45) - 1.0, up = f < 0.55 ? 0.0 : sin(3.1416 * (f - 0.55) / 0.45), beat = sin(aGo.x * 6.2832);
    float sweep = fore ? mix(0.34 + 0.52 * way, 0.1 + 0.3 * cos(aGo.x * 6.2832), swim) : mix(-0.75 + 0.3 * way, -1.1, swim), lift = fore ? mix(0.42 * up - 0.13, 0.62 * beat, swim) : mix(0.2 * up - 0.06, 0.12 * beat, swim), reach = fore ? 0.62 : 0.26, wide = fore ? mix(0.2, 0.05, u * u) : mix(0.13, 0.16, u);
    vec2 d = vec2(cos(sweep), sin(sweep)); float out_ = u * reach, bow = fore ? -0.16 * u * u : 0.0; vec2 q = d * out_ + vec2(-d.y, d.x) * (position.y * wide + bow);
    at_ = vec3(side * ((fore ? 0.26 : 0.2) + q.x), 0.12 + out_ * lift, (fore ? 0.27 : -0.34) + q.y); if (swim < 0.5) at_.y = max(at_.y, 0.012); no_ = normalize(vec3(-side * lift, 1.0, 0.15)); vSkin = vec3(u, position.y, 2.0);
  }
  vTint *= 0.9 + 0.2 * fract(aGo.w * 7.7); vN = turned(aRot, normalize(no_)); stand(aAt.xyz + turned(aRot, at_ * aAt.w), aMore.x, aAt.w * 0.35, aMore.y);
}`;
const FRAGMENT = /* glsl */`
uniform vec3 uEdge; flat varying float vPart; centroid varying vec3 vSkin; varying float vLeft;
${LIGHT}
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), eye = normalize(cameraPosition - vAt); if (dot(n, eye) < 0.0) n = -n; vec3 col = vTint; vec4 g = texture2D(uNoise, vSkin.xy * 0.9);
  if (vPart < 0.5) {      // its shell: plates down the middle and to either side, a pale rim, and pale beneath
    float x = abs(vSkin.x), row = vSkin.y * 5.2 + (x < 0.15 ? 0.0 : 0.5), seam = min((0.5 - abs(fract(row) - 0.5)) * 0.19, abs(x - 0.15)); col *= mix(0.62, 1.0, smoothstep(0.0, 0.02, seam)) * (0.75 + 0.5 * g.g); vec2 e = vSkin.xy / vec2(0.4, 0.5); col = mix(col, uEdge, 0.55 * smoothstep(0.8, 0.98, dot(e, e))); col = mix(uEdge * 0.8, col, smoothstep(-0.25, 0.0, vSkin.z));
  } else if (vPart > 1.5) col = mix(col, uEdge, 0.75 * smoothstep(0.22, 0.42, abs(vSkin.y + (vPart < 2.5 ? -0.1 : 0.0))) + 0.15);
  gl_FragColor = vec4(shown(col, n, 0.35), vOn.w * vLeft);
${FOOT}`;

// How far it is from every square to the open sea, by the easiest way (1e9: no way there)
export function wayDown({ land }, rooted, ways) {
  const { H, W, rock } = land, n = N * N, D = new Float32Array(n).fill(1e9), cost = new Float32Array(n), mid = (i) => (i + 0.5) * CELL - HALF;
  for (let k = 0; k < n; k++) { const i = k % N, j = (k / N) | 0, edge = i < 2 || j < 2 || i > N - 3 || j > N - 3, rocky = Math.max(rock[k * 4], rock[k * 4 + 1]), swims = W[k] === 0 && H[k] < (rocky > 0.3 ? -0.16 : -0.05), h = edge || swims ? 0 : Math.hypot(H[k + 1] - H[k - 1], H[k + N] - H[k - N]) / (2 * CELL), stone = swims ? 0 : rocky; cost[k] = edge || stone > 0.3 || h > 0.8 ? 0 : swims ? LEAST : 1 + 5 * h * h + (W[k] > -1 ? 1.5 : 0) + 3 * stone; if (cost[k] && swims && H[k] < -0.12 && Math.max(Math.abs(mid(i)), Math.abs(mid(j))) > HALF - 0.25) D[k] = 0; }
  const spot = (x, z, r, f) => { const q = Math.ceil(r / CELL), a = Math.floor((x + HALF) / CELL), b = Math.floor((z + HALF) / CELL); for (let j = Math.max(0, b - q); j <= Math.min(N - 1, b + q); j++) for (let i = Math.max(0, a - q); i <= Math.min(N - 1, a + q); i++) if (Math.hypot(mid(i) - x, mid(j) - z) < r) cost[j * N + i] = f(cost[j * N + i]); };
  for (const p of rooted) spot(p.x, p.z, p.r + 0.045, () => 0); for (const p of land.river) spot(p.x, p.z, p.half + 0.03, () => 0); for (const line of ways) for (const [x, z] of line) spot(x, z, 0.16, (c) => c && Math.max(c, 2));
  // (a square next to rock costs more: they keep off it)
  const near = cost.slice(); for (let k = N + 1; k < n - N - 1; k++) if (cost[k] && !(cost[k - 1] && cost[k + 1] && cost[k - N] && cost[k + N])) near[k] += 2.5;
  const by = [[-1, 1], [1, 1], [-N, 1], [N, 1], [-N - 1, Math.SQRT2], [-N + 1, Math.SQRT2], [N - 1, Math.SQRT2], [N + 1, Math.SQRT2]];
  // (nearest first: put by in heaps LEAST wide, no step being shorter, so that all in one are done once it is come to)
  const heaps = [], put = (k) => { (heaps[Math.floor(D[k] / LEAST)] ??= []).push(k); }; for (let k = 0; k < n; k++) if (!D[k]) put(k);
  for (let h = 0; h < heaps.length; h++) for (const k of heaps[h] || []) if (Math.floor(D[k] / LEAST) === h) for (const [o, l] of by) { const c = near[k + o], d = Math.fround(D[k] + l * c); if (c && d < D[k + o]) { D[k + o] = d; put(k + o); } }
  return { D, open: (x, z) => cost[clamp(Math.floor((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.floor((x + HALF) / CELL), 0, N - 1)] > 0 };
}

const _w = { x: 0, z: 0 }, _i = { x: 0, z: 0 };
export class Hatchlings {
  constructor(ctx, ground, marks, say, holes = []) {
    Object.assign(this, { ground, marks, say, seed: ctx.seed, out: { x: -ctx.swell.way.x, z: -ctx.swell.way.z } }); const G = ground, { land, swell } = G; this.way = wayDown(G, ctx.rooted, ctx.ways);
    // the nests: at the foot of the Long Dune, where the way down is not long, on the side of the Mirror Flats, and clear of the crabs' holes
    const dune = land.tops.find((t) => t.make === 'dune'), flats = land.places.find((p) => p.kind === 'flats'), some = []; for (let k = 0; k < N * N; k++) { const x = (k % N + 0.5) * CELL - HALF, z = (((k / N) | 0) + 0.5) * CELL - HALF, far = this.way.D[k]; if (far > 1e8 || G.may(x, z) !== 2) continue; const o = dune.out(x, z), h = G.at(x, z), steep = land.slope(x, z, 0.1); if (o < 0.55 || o > 1.5 || h > 0.2 || h < swell.tall(x, z) + 0.006 || steep > 0.42) continue; some.push({ x, z, far, s: Math.max(0, far - 26) + 10 * o + 30 * steep + 14 * Math.max(0, Math.hypot(flats.x - x, flats.z - z) - flats.r) + 60 * Math.max(0, 0.4 - Math.min(9, ...holes.map((q) => Math.hypot(q.x - x, q.z - z)))) }); }
    some.sort((a, b) => a.s - b.s); this.nests = []; for (const p of some) if (this.nests.length < 5 && !this.nests.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.35)) this.nests.push(p);
    const own = { ...ctx.uniforms, uShell: { value: lit('coast-hatchling', '#3b3f45') }, uEdge: { value: lit('coast-hatchling-edge', '#8f9296') } };
    this.of = many(ctx.root, 'hatchlings', turtleShape(), ['aAt', 'aRot', 'aGo', 'aMore'], MOST, own, VERTEX, FRAGMENT, -1, { side: 2, forceSinglePass: true });
    this.prints = Array.from({ length: PRINTS }, () => ({ x: 0, z: 0, yaw: 0, own: 0, left: 0, wash: 1, born: 0 })); this.sleep();
  }
  sleep() { this.random = rng(this.seed * 307 + 11); this.all = []; this.clutches = this.reached = this.t = this.stir = this.next = 0; this.wait = 28 + 30 * this.random(); this.nest = null; for (const p of this.prints) p.left = 0; }

  // a clutch comes up. (`at`: which nest; the stories ask for one)
  hatch(at) {
    const r = this.random; this.nest = this.nests[at ?? (r() * Math.min(3, this.nests.length)) | 0]; if (!this.nest) return false; this.clutches++; const n = FEW + (r() * (MOST - FEW + 1) | 0); this.stir = 0.01; this.stirred = 0;
    this.all = Array.from({ length: n }, (_, i) => { const a = i * 2.4 + r(), d = 0.012 + 0.011 * Math.sqrt(i), x = this.nest.x + Math.cos(a) * d, z = this.nest.z + Math.sin(a) * d; return { i, own: r(), S: SIZE * (0.9 + 0.1 * r()), x, z, y: this.ground.at(x, z), yaw: 0, face: 0, up: 0, t: -(2.4 + i * (0.7 + 0.8 * r())), mode: 'dig', go: r(), v: new Float32Array(4), s: new Float32Array(4), to: new Float32Array(4), gx: 0, gz: 0, speed: 0, left: 1, afloat: 0, under: 0, out: 0, reached: false, sx: 0, sz: 0, since: 0, snag: 0.12 + 0.2 * r(), pace: 0.82 + 0.36 * r(), sea: -9, gone: false, last: i === n - 1, tail: false }; });
    for (const a of this.all) { this.lean(a.x, a.z, _w); a.yaw = a.face = Math.atan2(_w.x, _w.z) + (r() - 0.5) * 0.9; } return true;
  }
  // which way is down to the sea from here
  lean(x, z, to) {
    const { D } = this.way, i = clamp(Math.floor((x + HALF) / CELL), 2, N - 3), j = clamp(Math.floor((z + HALF) / CELL), 2, N - 3), here = D[j * N + i]; let X = 0, Z = 0;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { if (!a && !b) continue; const d = D[(j + b) * N + i + a], l = Math.hypot(a, b), w = d > 1e8 ? -0.8 / l : (here > 1e8 ? 1 : (here - d) / l) / l; X += a / l * w; Z += b / l * w; }
    const l = Math.hypot(X, Z); if (l < 1e-4) { to.x = this.out.x; to.z = this.out.z; } else { to.x = X / l; to.z = Z / l; } return to;
  }

  update(dt, J, bugs, dawn) {
    this.t += dt; if (!this.all.length) { if ((this.wait -= dt * (1 + 0.5 * dawn)) <= 0 && this.nests.length) this.hatch(); } else if (this.all.every((a) => a.gone)) { this.all = []; this.wait = EVERY[0] + (EVERY[1] - EVERY[0]) * this.random(); }
    if (this.stir > 0) { this.stirred += dt; this.stir = smooth(0, 2.6, this.stirred) * smooth(75, 45, this.stirred); }
    for (const a of this.all) if (!a.gone) this.live(a, dt, J, bugs);
    for (const p of this.prints) if (p.left > 0) { p.left -= dt; if (p.wash === 1 && this.ground.deep(p.x, p.z) > 0) p.wash = 0.999; if (p.wash < 1 && (p.wash -= dt * 1.4) <= 0) p.left = 0; }
  }
  live(a, dt, J, bugs) {
    const G = this.ground, r = this.random, { to } = a, x0 = a.x, z0 = a.z; a.t += dt; to.fill(0); const near = Math.abs(J.y - a.y) < 0.4 ? Math.hypot(a.x - J.x, a.z - J.z) : 9; let haste = near < NEAR; for (const e of bugs) if (!haste && !e.dead && !e.proxy && Math.hypot(e.pos.x - a.x, e.pos.z - a.z) < NEAR) haste = true;
    if (a.mode === 'dig') {      // up through the sand: a heave, and a rest, and a heave
      if (a.t > 0) { const heave = Math.max(0, Math.sin(a.t * 2.6 + a.own * 6)); a.up = Math.min(1, a.up + dt * 0.55 * heave * (0.7 + 0.6 * a.own)); a.go += dt * 0.75 * heave; } to[DIG] = to[HEADUP] = 1; to[TIP] = 0.55 * (1 - a.up); a.y = G.at(a.x, a.z) - (1 - a.up) * 0.75 * a.S; springs(a, QUICK, dt); if (a.up >= 1) { a.mode = 'rest'; a.t = -0.5 - 1.6 * r(); this.say('hatchling-scrape', a, 0.3); } return;
    }
    const deep = G.deep(a.x, a.z), sea = a.sea = G.at(a.x, a.z) + deep; a.afloat += ((deep > 0.0055 ? 1 : 0) - a.afloat) * ease(deep > 0.0055 ? 5 : 8, dt); const wet = a.afloat; let push = 0; this.lean(a.x, a.z, _w);
    // on the sand: its strokes shove it on
    if (a.mode === 'rest') { to[HEADUP] = 1; a.speed *= Math.exp(-8 * dt); if (a.t > 0 || haste || wet > 0.5) { a.mode = 'row'; a.t = -(2 + 4 * r()); } }
    else if (a.mode === 'stuck') { a.speed *= Math.exp(-14 * dt); a.go += dt * 1.25; to[TIP] = 0.2 + 0.16 * Math.sin(a.go * TAU * 2); to[HEADUP] = 0.5; if (a.t > 0 || wet > 0.4) { a.mode = 'row'; a.t = -(2 + 3 * r()); a.speed = PACE * 2.2; } }
    else { a.speed += (PACE * a.pace * (haste ? HURRY : 1) - a.speed) * ease(3, dt); push = 0.3 + 1.25 * Math.sin(a.go * TAU) ** 2; to[TIP] = 0.05 * Math.sin(a.go * TAU * 2); if (wet < 0.3 && !haste) { if (a.t > 0) { a.mode = 'rest'; a.t = -(0.6 + 1.6 * r()); } else if (a.since > a.snag) { a.since = 0; a.snag = 0.16 + 0.3 * r(); a.mode = 'stuck'; a.t = -(0.9 + 1.1 * r()); this.say('hatchling-scrape', a, 0.25); } } }
    // which way: down to the sea, each with a will of its own, not over each other, and round the jelly
    const own = 0.42 * Math.sin(this.t * 0.31 + a.own * 50) * (1 - wet) + 0.12 * Math.sin(this.t * 0.9 + a.own * 90), c = Math.cos(own), s = Math.sin(own); let X = _w.x * c - _w.z * s, Z = _w.z * c + _w.x * s;
    for (const o of this.all) if (o !== a && !o.gone && o.up > 0.5) { const dx = a.x - o.x, dz = a.z - o.z, d = Math.hypot(dx, dz) + 1e-5; if (d < 0.05) { const k = (0.05 - d) / 0.05 * 1.1; X += dx / d * k; Z += dz / d * k; } } const by = smooth(0.17, 0.08, near); if (by) { const k = by * 3 / (near + 1e-5); X += (a.x - J.x) * k; Z += (a.z - J.z) * k; }
    const turn = a.mode === 'row' || wet > 0.4 ? 1 : 0; a.yaw += clamp(wrap(Math.atan2(X, Z) - a.yaw) * (2.2 + 5 * by), -1.1 - 3 * by, 1.1 + 3 * by) * dt * turn; a.face = a.yaw + 0.13 * Math.sin(a.go * TAU) * (1 - wet) * turn; let vx = Math.sin(a.yaw) * a.speed * push * (1 - wet), vz = Math.cos(a.yaw) * a.speed * push * (1 - wet); a.go += Math.hypot(vx, vz) * dt / (STRIDE * a.S);
    if (wet > 0.02) {            // in the water it swims, and goes where that goes: a little way up with the wash, and a long way out with what runs back
      const shore = G.land.shore(a.x, a.z), rise = (deep - G.deep(a.x, a.z, -0.12)) / 0.12, run = shore > -0.12 ? clamp(rise * 7, -0.2, 0.07) : clamp(rise * 1.5, -0.05, 0.05), swim = (0.05 + 0.06 * smooth(-0.05, -0.5, shore)) * a.pace; G.inland(a.x, a.z, _i); a.go += dt * (1.5 + 0.5 * a.own) * wet; to[SWIM] = 1; to[TIP] = -0.1 - 0.25 * smooth(-0.5, -1, shore); vx += wet * (Math.sin(a.yaw) * swim + _i.x * run); vz += wet * (Math.cos(a.yaw) * swim + _i.z * run);
      if (shore < -0.2 && deep > 0.05) a.out += dt; if (!a.reached && a.out > 0.5) { a.reached = true; this.reached++; } a.under += ((a.out > 1.5 ? Math.max(0, Math.min(0.24, deep - 0.02)) * smooth(1.5, 9, a.out) : 0) - a.under) * ease(1.2, dt); a.left = smooth(12, 7, a.out); if (a.left <= 0) a.gone = true;
    }
    // (never through a rock)
    const { open } = this.way; let nx = a.x + vx * dt, nz = a.z + vz * dt; if (!open(nx, nz) && open(a.x, a.z)) { if (open(nx, a.z)) nz = a.z; else if (open(a.x, nz)) nx = a.x; else { nx = a.x; nz = a.z; } } a.x = nx; a.z = nz; if (wet < 0.3) a.since += Math.hypot(a.x - x0, a.z - z0);
    const h = G.at(a.x, a.z), e = 0.018, k = ease(8, dt); a.y = h + Math.max(0, sea - 0.2 * a.S - a.under - h) * smooth(0, 1, wet); a.gx += ((G.at(a.x + e, a.z) - G.at(a.x - e, a.z)) / (2 * e) * (1 - wet) - a.gx) * k; a.gz += ((G.at(a.x, a.z + e) - G.at(a.x, a.z - e)) / (2 * e) * (1 - wet) - a.gz) * k; springs(a, QUICK, dt);
    // its track
    if (wet < 0.15 && deep < 0) { if (!a.sx && !a.sz) { a.sx = a.x; a.sz = a.z; } const dx = a.x - a.sx, dz = a.z - a.sz; if (Math.hypot(dx, dz) >= PRINT) { const p = this.prints[this.next++ % PRINTS]; p.x = a.sx + dx / 2; p.z = a.sz + dz / 2; p.yaw = Math.atan2(dx, dz); p.own = a.own; p.left = KEEP; p.wash = 1; p.born = this.t; a.sx = a.x; a.sz = a.z; } } else a.sx = a.sz = 0;
  }
  draw(seen) {
    const E = this.of.rows, w = this.of.wide, G = this.ground; let n = 0; if (this.stir > 0 && this.nest) this.marks.put(NEST, this.nest.x, this.nest.z, 1, -0.06, 0.06, 0.06, 0.8 * this.stir, 0.4);
    for (const p of this.prints) if (p.left > 0 && seen(p.x, G.at(p.x, p.z), p.z, 0.05)) this.marks.put(TRACK, p.x, p.z, p.yaw, -PRINT / 2 - 0.005, PRINT / 2 + 0.005, 0.017, 0.6 * smooth(0, KEEP * 0.5, p.left) * smooth(0, 0.8, this.t - p.born) * Math.max(0, p.wash), p.own, PRINT / 2 + 0.005);
    for (const a of this.all) {
      if (a.gone || a.up <= 0 || !seen(a.x, a.y, a.z, 0.05)) continue; const o = n++ * w, { v } = a; E[o] = a.x; E[o + 1] = a.y; E[o + 2] = a.z; E[o + 3] = a.S; laid(a.gx, a.gz, a.face, 0.07 * Math.sin(a.go * TAU) * (1 - v[SWIM]), -v[TIP]).toArray(E, o + 4); E[o + 8] = a.go % 64; E[o + 9] = v[HEADUP]; E[o + 10] = clamp(v[SWIM], 0, 1); E[o + 11] = a.own; E[o + 12] = G.at(a.x, a.z); E[o + 13] = a.sea; E[o + 14] = a.left; E[o + 15] = 0;
      this.marks.shade(a.x, a.z, 0.12 * a.S, 0.46 * a.S, 0.42 * a.S, a.up * (1 - a.afloat));
    }
    this.of.send(n);
  }
}
