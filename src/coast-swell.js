// How the sea comes in over the Morrowstrand: one swell, in step with itself everywhere.
//
// Worked out once, from the land: how long a wave takes from the open sea to every square (`T`, s). It goes slower where the water is shallower, so it bends round the
// headlands, turns in to the beach, wraps the black teeth and runs up the creeks by itself. With that, how tall it still is (`A`, m), and how much of it has
// broken (`B`). A wave is then nothing but a clock: at any moment, how long ago did the last one go by here? The water (coast-sea.js), the sand (coast-sand.js) and
// the game ask that same clock, so the foam, the wet sand and what a crab runs from are one thing.
// On dry land T and A are those of the nearest water, and A is how high up the sand it washes.
//
// Now and then one comes that is longer than the others (`long`: coast-wave.js): the sea goes quiet and draws off, then all of it comes in, and is gone again in a few
// seconds. It fades out up the creeks and inland, so it never gets to a trail, to the middle or on to high ground.
import * as THREE from 'three';
import { CELL, HALF, N, noise, rng, smooth } from './jungle-land.js';

export const PERIOD = 5.6, DEEP = 0.36, SPEED = 0.42, TALL = 0.034;   // s from one wave to the next; the open sea: how deep (m), how fast a wave goes there (m/s) and how tall
const PULL = SPEED * SPEED / DEEP, SLOWEST = 0.09;                    // (a wave's speed squared, over the depth)
const WASH = 0.8;                                                     // of that time the wash is up the sand
// The long wave, all first guesses. s here is counted at each place from when its front gets there
export const LONG = {
  pace: 0.4, inland: 0.9,          // its time from the sea is this much of T, and past the water's edge this much more for each m (s)
  quiet: 9, out: 4.5, drawn: 0.05, // s before it the sea begins to draw off and has done so, and how far down it goes (m)
  high: 0.066, crest: 0.03,        // how high it comes (a trail's lowest is 0.072), and how much its front stands over that while it is in the water (m)
  stays: 1.1, drains: 0.95,        // s it stands, and how fast it runs off after that (of what is left, per s)
  begins: -12, ends: 38,           // s on its own clock: before the first of it is at the edge of the world, after the last of it has drained
};
const f = (x) => x.toFixed(5), mid = (i) => (i + 0.5) * CELL - HALF;

// how strong wave number k is, 0.62..1 (the shader has the same sum)
const own = (k) => 0.62 + 0.38 * ((((k * 0.618034) % 1) + 1) % 1);
// the long wave at a place, s seconds after its front got there: how far it lifts the sea (`edge`: how far to still water, m), and how much it has hushed the other waves
const lift = (s, edge) => -LONG.drawn * smooth(-LONG.quiet, -LONG.out, s) * (1 - smooth(-0.35, 0.05, s)) + LONG.high * smooth(-0.35, 0.1, s) * Math.exp(-Math.max(0, s - LONG.stays) * LONG.drains) + LONG.crest * Math.exp(-(((s - 0.02) / 0.16) ** 2)) * smooth(0.2, -0.1, edge);
const hush = (s) => smooth(-LONG.quiet, -LONG.quiet + 3, s) * (1 - smooth(3, 7, s));
// how much of it gets to a place, by how far that is from the middle and from still water (m): none at the trails' inner ends (r 1.15), none far inland
const NEAR = [1.05, 1.75], INLAND = [1.25, 0.7];

export const SWELL = /* glsl */`
uniform sampler2D uSwell; uniform float uSea; uniform vec2 uLong;     // uSea: s the sea has been going; uLong: s since the long wave left the open sea, and how much of one there is
float ownWave(float k) { return 0.62 + 0.38 * fract(k * 0.618034); }
float longHere = 1.0;                                                  // how much of the long wave gets as far in as the last place asked of swellAt
vec4 swellAt(vec2 p) { longHere = smoothstep(${f(NEAR[0])}, ${f(NEAR[1])}, length(p)); return texture2D(uSwell, onMap(p)); }           // T, A, B, and how far to the edge of still water (m, below 0 in it)
// the long wave at a place with this swell: s since its front got here, and how much of one it is here
vec2 longAt(vec4 w) { return vec2(uLong.x - w.r * ${f(LONG.pace)} - max(0.0, w.a) * ${f(LONG.inland)}, uLong.y * longHere * smoothstep(${f(INLAND[0])}, ${f(INLAND[1])}, w.a)); }
float hushAt(vec4 w) { if (uLong.y <= 0.0) return 0.0; vec2 l = longAt(w); return l.y * smoothstep(${f(-LONG.quiet)}, ${f(-LONG.quiet + 3)}, l.x) * smoothstep(7.0, 3.0, l.x); }
float liftAt(vec4 w) {
  if (uLong.y <= 0.0) return 0.0; vec2 l = longAt(w); float s = l.x, c = (s - 0.02) / 0.16;
  return l.y * (-${f(LONG.drawn)} * smoothstep(${f(-LONG.quiet)}, ${f(-LONG.out)}, s) * (1.0 - smoothstep(-0.35, 0.05, s)) + ${f(LONG.high)} * smoothstep(-0.35, 0.1, s) * exp(-max(0.0, s - ${f(LONG.stays)}) * ${f(LONG.drains)}) + ${f(LONG.crest)} * exp(-c * c) * smoothstep(0.2, -0.1, w.a));
}
// how high the sea stands at a place with this swell
float seaAt(vec4 w) {
  float f = (uSea - w.r) / ${f(PERIOD)}, k = floor(f), x = f - k, y = clamp(x / ${f(WASH)}, 0.0, 1.0);
  float wave = ownWave(k) * exp(-x * mix(4.6, 6.0, w.b)) + ownWave(k + 1.0) * exp((x - 1.0) * mix(6.0, 15.0, w.b)) - 0.2, wash = ownWave(k) * 4.0 * y * (1.0 - y);
  return w.g * mix(wash, wave, smoothstep(0.02, -0.28, w.a)) * (1.0 - hushAt(w)) + liftAt(w);
}
// s since the sea last lay on ground this high (h, m), at a place with this swell: under 0 now, 99 if it hasn't for a while
float sinceAt(vec4 w, float h) {
  float f = (uSea - w.r) / ${f(PERIOD)}, k = floor(f), x = f - k, out_ = 99.0;
  if (uLong.y > 0.0) { vec2 l = longAt(w); float top = ${f(LONG.high)} * l.y; if (l.x > -0.2 && h < top) out_ = l.x - ${f(LONG.stays)} - log(top / max(h, 0.004)) * ${f(1 / LONG.drains)} + 16.0 * smoothstep(0.7 * top, top, h); }      // (and less and less wet to the top of its reach)
  for (int i = 0; i < 3; i++) { float up = w.g * ownWave(k - float(i)); if (h < up) { float r = sqrt(max(0.0, 1.0 - max(h, 0.0) / up)), from = 0.5 * (1.0 - r) * ${f(WASH)}, to = 0.5 * (1.0 + r) * ${f(WASH)}, at = x + float(i); if (at > from) { out_ = min(out_, (at - to) * ${f(PERIOD)}); break; } } }
  return out_;
}
`;

export class Swell {
  constructor(land) {
    const { H, W } = land, n = N * N, T = this.T = new Float32Array(n).fill(1e9), A = this.A = new Float32Array(n), B = this.B = new Float32Array(n), carry = new Float32Array(n), done = new Uint8Array(n), way = this.way = { x: -land.sun.x, z: -land.sun.z };
    const sea = (k) => W[k] === 0, depth = (k) => Math.max(0.004, -H[k]), pace = (k) => Math.max(SLOWEST, Math.sqrt(PULL * Math.min(DEEP, depth(k)))), far = HALF * (Math.abs(way.x) + Math.abs(way.z));
    this.start = (x, z) => (x * way.x + z * way.z + far) / SPEED;      // (the open sea's: plain ranks of it)
    // a heap of the squares it has got to, nearest first
    const heap = [], put = (t, k) => { let i = heap.push([t, k]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const take = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    for (let i = 0; i < N; i++) for (const k of [i, (N - 1) * N + i, i * N, i * N + N - 1]) if (sea(k) && H[k] < -0.2) { T[k] = this.start(mid(k % N), mid((k / N) | 0)); carry[k] = 1; put(T[k], k); }
    while (heap.length) {
      const [, k] = take(); if (done[k]) continue; done[k] = 1; const i = k % N, j = (k / N) | 0;
      // (what is left of it: some goes into the bed, most of it where that is near; and what breaks is gone)
      const d = depth(k), full = TALL * carry[k] * Math.min(1.35, (DEEP / d) ** 0.25), most = 0.62 * d + 0.002; A[k] = Math.min(full, most); B[k] = smooth(0.8, 1.35, full / most); if (full > most) carry[k] *= 1 - 0.16 * smooth(1, 1.8, full / most);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const I = i + a, J = j + b, t = J * N + I; if (I < 0 || J < 0 || I >= N || J >= N || done[t] || !sea(t)) continue;
        const get = (x, z) => (x < 0 || z < 0 || x >= N || z >= N || !done[z * N + x] ? 1e9 : T[z * N + x]), px = Math.min(get(I - 1, J), get(I + 1, J)), pz = Math.min(get(I, J - 1), get(I, J + 1)), s = CELL / pace(t), lo = Math.min(px, pz), hi = Math.max(px, pz), v = hi - lo >= s ? lo + s : (lo + hi + Math.sqrt(2 * s * s - (hi - lo) ** 2)) / 2;
        if (v < T[t]) { T[t] = v; carry[t] = carry[k] * Math.exp(-CELL * (0.12 + 0.022 / (depth(t) + 0.012))); put(v, t); }
      }
    }
    // on dry land: the nearest water's, and how high it washes there
    const from = Int32Array.from({ length: n }, (_, k) => (done[k] ? k : -1)), off = (k, q) => Math.hypot(k % N - q % N, ((k / N) | 0) - ((q / N) | 0));
    for (let go = 0; go < 2; go++) for (const [s, a, b] of [[1, 0, N], [-1, N - 1, -1]]) for (let j = a; j !== b; j += s) for (let i = a; i !== b; i += s) { const k = j * N + i; if (done[k]) continue; for (const [p, q] of [[-s, 0], [0, -s], [-s, -s], [s, -s]]) { const I = i + p, J = j + q; if (I < 0 || J < 0 || I >= N || J >= N) continue; const o = from[J * N + I]; if (o >= 0 && (from[k] < 0 || off(k, o) < off(k, from[k]))) from[k] = o; } }
    // (how high: from the most there is a little way out)
    const wash = new Float32Array(n); for (let k = 0; k < n; k++) if (done[k] && H[k] > -0.09) { const i = k % N, j = (k / N) | 0; let most = 0; for (let b = -8; b <= 8; b += 2) for (let a = -8; a <= 8; a += 2) { const q = (j + b) * N + i + a; if (i + a >= 0 && i + a < N && j + b >= 0 && j + b < N && done[q] && T[q] <= T[k]) most = Math.max(most, TALL * carry[q] * 1.3); } wash[k] = 0.004 + 1.02 * most; }
    for (let k = 0; k < n; k++) if (!done[k]) { const o = from[k]; if (o < 0) { T[k] = 0; continue; } T[k] = T[o] + off(k, o) * CELL * 0.35; A[k] = wash[o]; B[k] = B[o]; } else if (H[k] > -0.05) A[k] = Math.max(A[k], wash[k] * smooth(-0.05, -0.012, H[k]) * 0.85);
    const soft = (M, times, only) => { for (let g = 0; g < times; g++) { const was = M.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (only(k)) M[k] = (was[k - 1] + was[k + 1] + was[k - N] + was[k + N] + 4 * was[k]) / 8; } } };
    soft(T, 6, (k) => !done[k]); soft(A, 4, () => true); soft(B, 3, () => true);
    // (nowhere is a wave ruler-straight)
    const w1 = noise(rng(land.seed + 301)), data = new Uint16Array(n * 4), half = THREE.DataUtils.toHalfFloat;
    for (let k = 0; k < n; k++) { const x = mid(k % N), z = mid((k / N) | 0), out = Math.max(Math.abs(x), Math.abs(z)); T[k] += (0.55 * w1(x / 0.8, z / 0.8) + 0.2 * w1(x / 0.3 + 9, z / 0.3)) * smooth(HALF, HALF - 0.6, out); data[k * 4] = half(T[k]); data[k * 4 + 1] = half(A[k]); data[k * 4 + 2] = half(B[k]); data[k * 4 + 3] = half(land.shoreMap[k]); }
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    this.land = land; this.uniforms = { uSwell: { value: t }, uSea: { value: 0 }, uLong: { value: new THREE.Vector2(-1e3, 0) } }; this.time = 0; this.read = [T, A, B].map((M) => land.read(M));
  }
  // each frame. The long wave, while there is one: s since it left the open sea (`long`), and how much of one it is (`strong`)
  set(time, long = -1e3, strong = 0) { this.time = this.uniforms.uSea.value = time; this.uniforms.uLong.value.set(long, strong); }
  // the time from the open sea to here (s), how tall a wave is here (m), how much of it has broken (0..1)
  T_(x, z) { return this.read[0](x, z); }
  tall(x, z) { return this.read[1](x, z); }
  broken(x, z) { return this.read[2](x, z); }
  // the long wave here: s from when it left the open sea till its front is here; and how much of one it is here (0..1)
  longTime(x, z) { return this.T_(x, z) * LONG.pace + Math.max(0, this.land.shore(x, z)) * LONG.inland; }
  longShare(x, z) { return smooth(...NEAR, Math.hypot(x, z)) * smooth(...INLAND, this.land.shore(x, z)); }
  // s since the last wave got here, and how strong it is
  since(x, z) { const v = (this.time - this.T_(x, z)) / PERIOD; return (v - Math.floor(v)) * PERIOD; }
  // how high the sea stands here now (m), whether or not the ground is higher (the shader's seaAt)
  level(x, z) {
    const v = (this.time - this.T_(x, z)) / PERIOD, k = Math.floor(v), a = v - k, y = Math.min(1, a / WASH), b = this.broken(x, z), edge = this.land.shore(x, z), at = smooth(0.02, -0.28, edge), wave = own(k) * Math.exp(-a * (4.6 + 1.4 * b)) + own(k + 1) * Math.exp((a - 1) * (6 + 9 * b)) - 0.2, wash = own(k) * 4 * y * (1 - y);
    const L = this.uniforms.uLong.value, y0 = this.tall(x, z) * (wash + (wave - wash) * at); if (L.y <= 0) return y0;
    const s = L.x - this.longTime(x, z), much = L.y * this.longShare(x, z); return y0 * (1 - much * hush(s)) + much * lift(s, edge);
  }
}
