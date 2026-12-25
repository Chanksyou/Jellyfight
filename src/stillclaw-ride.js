// How the jelly comes into the Stillclaw's pan (stillclaw-rise.js): the salt plate it stands on rears up behind it, and it slides, off that one on to the next as each tips
// in its turn, down to the pan. From anywhere on the shore, never through what stands there, with no fade and no cut; off the hill's back it is shaken off.
//
// `start` lays the way out, once, as it begins: from every square, which beside it is next on the easiest way in (`ways`: worked out in the night's last minute), then a line through
// those with its corners worn off. After that all of it goes by how many seconds in it is, so it is the same at any frame rate.
import * as THREE from 'three';
import { CELL as GROUND, HALF, N as ACROSS, PLAY, smooth } from './jungle-land.js';
import { even } from './mire-hush.js';
import { PAN } from './stillclaw-pan.js';

const { atan2, ceil, cos, floor, hypot, max, min, sin, PI } = Math, clamp = (x) => max(0, min(1, x)), mix = (a, b, k) => a + (b - a) * k, turn = (a, b, k) => a + atan2(sin(b - a), cos(b - a)) * k;
const N = 72, CELL = 2 * PLAY / N, M = 160;   // squares across the map of ways; points along the way
export const DOWN = 1.08;                     // m from the middle: where it comes to rest, before the crab and not in it (its claws are held 0.98 m out, to either side)
const HERE = 0.26, STOP = 0.2, ROUND = 1.6;   // of the ride, how much it takes to get up speed, and to stop; rad: how far round the pan it is taken at most, so that the crab stands up before the moon
const square = (x, z) => max(0, min(N - 1, floor((z + PLAY) / CELL))) * N + max(0, min(N - 1, floor((x + PLAY) / CELL))), mid = (i) => (i + 0.5) * CELL - PLAY, _v = new THREE.Vector3();

export class Ride {
  constructor(shore, [from, to]) { this.shore = shore; this.set = [from, to]; this.from = from; this.to = to; this.next = null; this.there = false; this.swims = { speed: 0, walkSpeed: 0.6, grounded: false, vy: 0, swim: 0, vel: new THREE.Vector3() }; }
  // which squares have something standing in them that a jelly going by would touch, and from each square the next on the way in
  ways() {
    const { shore } = this, { land } = shore, hard = this.hard = new Uint8Array(N * N), sleeper = shore.parts.find((p) => p.sleeper).solids[0], p = [0, 1, 2].map(() => new THREE.Vector3());
    for (const m of shore.solids) {
      if (m === sleeper || /shore edge|thin salt|root's back/.test(m.name)) continue; const g = m.geometry, P = g.attributes.position, I = g.index, count = I ? I.count : P.count;
      for (let t = 0; t < count; t += 3) {
        for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(P, I ? I.getX(t + k) : t + k).add(m.position); const [a, b, c] = p, long = max(hypot(a.x - b.x, a.z - b.z), hypot(a.x - c.x, a.z - c.z), hypot(b.x - c.x, b.z - c.z)), n = min(12, ceil(long / 0.05));
        for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const u = n ? i / n : 0, v = n ? j / n : 0, w = 1 - u - v, x = a.x * w + b.x * u + c.x * v, z = a.z * w + b.z * u + c.z * v, up = a.y * w + b.y * u + c.y * v - land.at(x, z); if (up > 0.02 && up < 0.13 && max(Math.abs(x), Math.abs(z)) < PLAY) hard[square(x, z)] = 1; }
      }
    }
    const far = new Float32Array(N * N).fill(1e9), next = this.next = new Int32Array(N * N).fill(-1), H = Float32Array.from({ length: N * N }, (_, k) => land.at(mid(k % N), mid(k / N | 0))), cost = Float32Array.from(hard, (h, k) => { if (h) return 14; const i = k % N, j = k / N | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (i + a >= 0 && j + b >= 0 && i + a < N && j + b < N && hard[k + b * N + a]) return 3; return 1; });
    for (let k = 0; k < N * N; k++) if (hypot(mid(k % N), mid(k / N | 0)) < PAN + 0.12) far[k] = 0;
    for (let go = 0, more = true; more && go < 40; go++) {      // (sweeps to and fro, each square asking those beside it)
      more = false;
      for (let q = 0; q < N * N; q++) {
        const k = go % 2 ? N * N - 1 - q : q, i = k % N, j = k / N | 0; if (!far[k]) continue;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          if ((!a && !b) || i + a < 0 || j + b < 0 || i + a >= N || j + b >= N) continue;
          const o = k + b * N + a, up = H[o] - H[k], d = far[o] + CELL * hypot(a, b) * (cost[k] + cost[o]) / 2 + (up > 0 ? 5 * up : 0);
          if (d < far[k] - 1e-5) { far[k] = d; next[k] = o; more = true; }
        }
      }
    }
  }
  // the way from P, and the plates that will tip along it: what Pan.with asks for
  start(P, player) {
    if (!this.next) this.ways(); const { shore, next, hard } = this, { land } = shore, X = [P.x], Z = [P.z], r0 = hypot(P.x, P.z), a0 = r0 > 0.02 ? atan2(P.x, P.z) : player.facing;
    if (r0 > PAN + 0.12) for (let k = square(P.x, P.z); next[k] >= 0 && X.length < 400;) { k = next[k]; X.push(mid(k % N)); Z.push(mid(k / N | 0)); }
    const a = X.length > 1 ? atan2(X.at(-1), Z.at(-1)) : a0, moon = shore.uniforms.uMoonDir.value, round = atan2(sin(atan2(-moon.x, -moon.z) - a), cos(atan2(-moon.x, -moon.z) - a)), b = max(-ROUND, min(ROUND, round)), r1 = X.length > 1 ? hypot(X.at(-1), Z.at(-1)) : DOWN;
    for (let i = 1; i <= 8; i++) { const k = i / 8; X.push(sin(a + b * k) * mix(r1, DOWN, k)); Z.push(cos(a + b * k) * mix(r1, DOWN, k)); } if (hypot(X.at(-1) - P.x, Z.at(-1) - P.z) < 0.02) X[X.length - 1] += 0.02;
    const { x, z } = even(X, Z, X.length), stands = this.fallen(); for (let k = 0; k < N * N; k++) if (hard[k]) { const u = mid(k % N), v = mid(k / N | 0); if (hypot(u - P.x, v - P.z) > 0.12) stands.push({ x: u, z: v, r: 0.105 }); }
    // its corners worn off, and never through what stands there
    for (let go = 0; go < 90; go++) {
      for (let i = 1; i < M - 1; i++) { x[i] += ((x[i - 1] + x[i + 1]) / 2 - x[i]) * 0.8; z[i] += ((z[i - 1] + z[i + 1]) / 2 - z[i]) * 0.8; }
      if (go % 10 === 9) for (const o of stands) for (let i = 4; i < M - 1; i++) { const u = x[i] - o.x, v = z[i] - o.z, d = hypot(u, v); if (d < o.r && hypot(x[i], z[i]) > PAN) { x[i] = o.x + u / (d || 1) * o.r; z[i] = o.z + v / (d || 1) * o.r; } }
    }
    const W = this.way = even(x, z, M), y = W.y = new Float32Array(M), step = W.long / (M - 1); W.long = max(W.long, 1e-3); W.y0 = P.y; W.face = player.facing; W.odd = (P.x * 7.3 + P.z * 3.1) % (2 * PI); W.off = smooth(0.9, 0.6, r0); this.from = mix(this.set[0], 1.46, W.off); this.to = this.set[1];      // (off: thrown off the hill's back, up and out, and sooner there)
    // how high it goes by: over the ground, pouring down a face rather than dropping off it
    for (let i = 0; i < M; i++) { const u = W.x[i], v = W.z[i]; y[i] = hypot(u, v) < PAN + 0.4 ? -9 : max(land.at(u, v), land.level(u, v), land.at(u + 0.04, v), land.at(u - 0.04, v), land.at(u, v + 0.04), land.at(u, v - 0.04)) + 0.006; }
    for (let i = 1; i < M; i++) y[i] = max(y[i], y[i - 1] - 0.75 * step);
    for (let i = M - 2; i >= 0; i--) y[i] = max(y[i], y[i + 1] - 1.1 * step);
    this.y = P.y; this.told = 0; this.there = false; player.velocity.set(0, 0, 0); player.flight = null; player.peakY = P.y;
    // the plates: each once, as it comes on to it
    const tips = this.tips = [], by = new Map();
    for (let i = 0, t = this.from - 0.22; i < M; i++) {
      while (this.gone(t)[0] < i * step && t < this.to) t += 1 / 120; if (hypot(W.x[i], W.z[i]) < PAN + 0.3) break;
      const o = land.plate(W.x[i], W.z[i]); if (by.has(o)) continue; const j = min(M - 2, i), dx = W.x[j + 1] - W.x[j], dz = W.z[j + 1] - W.z[j], l = hypot(dx, dz) || 1, T = { x: land.plates[o], z: land.plates[o + 1], dx: dx / l, dz: dz / l, t: max(0.05, t - 0.16), much: 0.5, squares: [] }; by.set(o, T); tips.push(T);
    }
    const on = (i) => (i + 0.5) * GROUND - HALF, to = (v) => floor((v + HALF) / GROUND);
    for (const [o, T] of by) for (let j = max(0, to(T.z) - 5); j <= min(ACROSS - 1, to(T.z) + 5); j++) for (let i = max(0, to(T.x) - 5); i <= min(ACROSS - 1, to(T.x) + 5); i++) if (hypot(on(i), on(j)) > 1.8 && land.plate(on(i), on(j)) === o) T.squares.push({ k: j * ACROSS + i, x: on(i), z: on(j) });
    return tips;
  }
  // trees that lie across it
  fallen() { const out = [], trees = this.shore.parts.find((p) => p.trees); for (const t of trees?.trees || []) if (t.state) for (let u = 0; u < t.tall * 0.8; u += 0.09) out.push({ x: t.x + t.dx * u, z: t.z + t.dz * u, r: 0.1 }); return out; }
  // how far along it is `t` s in (m), and how fast (m/s): a jerk, up to speed at once, and there it stays till it is stopped short
  gone(t) { const T = this.to - this.from, u = clamp((t - this.from) / T), R = this.where ||= [0, 0], most = 1 / (1 - HERE / 2 - STOP / 2), e = 1 - u; R[1] = most * min(1, u / HERE, e / STOP); R[0] = this.way.long * (u < HERE ? most * u * u / 2 / HERE : e < STOP ? 1 - most * e * e / 2 / STOP : most * (u - HERE / 2)); R[1] *= this.way.long / T; return R; }
  // P (player.position) is moved along; what it returns is how the jelly holds itself (character.js update). onTip(i): plate i has begun to tip under it
  at(P, t, dt, player, onTip) {
    const { shore: { land }, way: W, from, to, swims } = this, u = clamp((t - from) / (to - from)), [s, v] = this.gone(t), q = s / W.long * (M - 1), i = min(M - 2, q | 0), g = q - i, dx = W.x[i + 1] - W.x[i], dz = W.z[i + 1] - W.z[i], l = hypot(dx, dz) || 1, free = sin(PI * u) ** 0.6 || 0;
    P.x = mix(W.x[i], W.x[i + 1], g); P.z = mix(W.z[i], W.z[i + 1], g); const was = P.y, floor_ = max(land.at(P.x, P.z), W.y[i] > -1 && W.y[i + 1] > -1 ? mix(W.y[i], W.y[i + 1], g) : -9) + 0.004;
    // (it rides over the edges of plates, and is thrown up a little by each)
    const up = W.off * 0.3 * sin(PI * smooth(0.02, 0.8, u)); this.y += floor_ > this.y ? (floor_ - this.y) * (1 - Math.exp(-dt * 26)) : max((floor_ - this.y) * (1 - Math.exp(-dt * 9)), -2.2 * dt); this.y = max(this.y, floor_); P.y = max(floor_, mix(W.y0, this.y, smooth(from - 0.1, from + 0.35, t)) + up);
    player.facing = turn(turn(W.face, atan2(dx, dz) + 0.25 * free * sin(t * 4.1 + W.odd), smooth(from - 0.1, from + 0.5, t)), atan2(-P.x, -P.z), smooth(0.62, 0.95, u)); player.spin = 0.35 * free * sin(t * 5.2 + W.odd);
    swims.speed = v; swims.vel.set(dx / l * v, dt > 0 ? (P.y - was) / dt : 0, dz / l * v); swims.vy = max(-1, min(1, swims.vel.y)); swims.swim = (t * 0.7) % 1;
    for (; this.told < this.tips.length && this.tips[this.told].t <= t; this.told++) onTip?.(this.told, this.tips[this.told]);
    this.there = u >= 1; return swims;
  }
}
