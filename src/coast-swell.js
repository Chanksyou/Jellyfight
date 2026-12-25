// How the sea comes in over the Morrowstrand: one swell, in step with itself everywhere.
//
// Worked out once, from the land: how long a wave takes from the open sea to every square (`T`, s). It goes slower where the water is shallower, so it bends round the
// headlands, turns in to the beach, wraps the black teeth and runs up the creeks by itself. With that, how tall it still is (`A`, m), and how much of it has
// broken (`B`). A wave is then nothing but a clock: at any moment, how long ago did the last one go by here? The water (coast-sea.js), the sand (coast-sand.js) and
// the game ask that same clock, so the foam, the wet sand and what a crab runs from are one thing.
// On dry land T and A are those of the nearest water, and A is how high up the sand it washes.
//
// Now and then one comes that is longer than the others (`long`: coast-wave.js): the sea draws off first, then all of it comes in.
import * as THREE from 'three';
import { CELL, HALF, N, noise, rng, smooth } from './jungle-land.js';

export const PERIOD = 5.6, DEEP = 0.36, SPEED = 0.42, TALL = 0.05;   // s from one wave to the next; the open sea: how deep (m), how fast a wave goes there (m/s) and how tall
const PULL = SPEED * SPEED / DEEP, SLOWEST = 0.09;                    // (a wave's speed squared, over the depth)
const UP = 1.6, WASH = 0.8;                                           // it runs up the sand at this many seconds a metre; and is there for this much of the time between two
const LONG = 0.5, DRAWN = 0.05, SURGE = 0.082;                        // the long wave: its time from the sea is this much of T; how far the sea draws off first, and how high it comes (m)
const f = (x) => x.toFixed(5), mid = (i) => (i + 0.5) * CELL - HALF;

// how strong wave number k is, 0.62..1 (the shader has the same sum)
const own = (k) => 0.62 + 0.38 * ((((k * 0.618034) % 1) + 1) % 1);
// the long wave's lift, s seconds after it got here
const lift = (s) => -DRAWN * smooth(-9, -4.5, s) * (1 - smooth(-0.35, 0.05, s)) + SURGE * smooth(-0.35, 0.1, s) * Math.exp(-Math.max(0, s - 1.4) * 0.42);

export const SWELL = /* glsl */`
uniform sampler2D uSwell; uniform float uSea; uniform vec2 uLong;     // uSea: s the sea has been going; uLong: s since the long wave left the open sea, and how much of one there is
float ownWave(float k) { return 0.62 + 0.38 * fract(k * 0.618034); }
vec4 swellAt(vec2 p) { return texture2D(uSwell, onMap(p)); }           // T, A, B, and how far to the edge of still water (m, below 0 in it)
float longAt(float T) { if (uLong.y <= 0.0) return 0.0; float s = uLong.x - T * ${f(LONG)}; return uLong.y * (-${f(DRAWN)} * smoothstep(-9.0, -4.5, s) * (1.0 - smoothstep(-0.35, 0.05, s)) + ${f(SURGE)} * smoothstep(-0.35, 0.1, s) * exp(-max(0.0, s - 1.4) * 0.42)); }
// how high the sea stands at a place with this swell
float seaAt(vec4 w) {
  float f = (uSea - w.r) / ${f(PERIOD)}, k = floor(f), x = f - k, y = clamp(x / ${f(WASH)}, 0.0, 1.0);
  float wave = ownWave(k) * exp(-x * mix(4.6, 6.0, w.b)) + ownWave(k + 1.0) * exp((x - 1.0) * mix(6.0, 15.0, w.b)) - 0.2, wash = ownWave(k) * 4.0 * y * (1.0 - y);
  return w.g * mix(wash, wave, smoothstep(0.02, -0.28, w.a)) + longAt(w.r);
}
// s since the sea last lay on ground this high (h, m), at a place with this swell: under 0 now, 99 if it hasn't for a while
float sinceAt(vec4 w, float h) {
  float f = (uSea - w.r) / ${f(PERIOD)}, k = floor(f), x = f - k, out_ = 99.0;
  if (uLong.y > 0.0) { float s = uLong.x - w.r * ${f(LONG)}; if (s > -0.2 && h < ${f(SURGE)} * uLong.y) out_ = s - 1.4 - log(${f(SURGE)} * uLong.y / max(h, 0.004)) * 2.38; }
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
    // when it gets from the squares it has been to (`seen`) to this one next to them, that takes it s seconds to cross: a front, not a walk from square to square, so its line is a curve
    const front = (seen, I, J, s) => { const get = (x, z) => (x < 0 || z < 0 || x >= N || z >= N || !seen[z * N + x] ? 1e9 : T[z * N + x]), px = Math.min(get(I - 1, J), get(I + 1, J)), pz = Math.min(get(I, J - 1), get(I, J + 1)), lo = Math.min(px, pz), hi = Math.max(px, pz); return Math.fround(hi - lo >= s ? lo + s : (lo + hi + Math.sqrt(2 * s * s - (hi - lo) ** 2)) / 2); };
    for (let i = 0; i < N; i++) for (const k of [i, (N - 1) * N + i, i * N, i * N + N - 1]) if (sea(k) && H[k] < -0.2) { T[k] = this.start(mid(k % N), mid((k / N) | 0)); carry[k] = 1; put(T[k], k); }
    while (heap.length) {
      const [, k] = take(); if (done[k]) continue; done[k] = 1; const i = k % N, j = (k / N) | 0;
      // (what is left of it: some goes into the bed, most of it where that is near; and what breaks is gone)
      const d = depth(k), full = TALL * carry[k] * Math.min(1.35, (DEEP / d) ** 0.25), most = 0.66 * d + 0.004; A[k] = Math.min(full, most); B[k] = smooth(0.75, 1.3, full / most); if (full > most) carry[k] *= 1 - 0.09 * smooth(1, 1.8, full / most);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const I = i + a, J = j + b, t = J * N + I; if (I < 0 || J < 0 || I >= N || J >= N || done[t] || !sea(t)) continue;
        const v = front(done, I, J, CELL / pace(t));
        if (v < T[t]) { T[t] = v; carry[t] = carry[k] * Math.exp(-CELL * (0.1 + 0.012 / (depth(t) + 0.012))); put(v, t); }
      }
    }
    // on dry land it goes on up the sand, from whichever water it leaves first; and it washes there as high as it does at the nearest
    const seen = new Uint8Array(n); for (let k = 0; k < n; k++) if (done[k]) put(T[k], k);
    while (heap.length) { const [, k] = take(), i = k % N, j = (k / N) | 0; if (seen[k]) continue; seen[k] = 1; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + a, J = j + b, t = J * N + I; if (I < 0 || J < 0 || I >= N || J >= N || done[t] || seen[t]) continue; const v = front(seen, I, J, CELL * UP); if (v < T[t]) { T[t] = v; put(v, t); } } }
    const from = Int32Array.from({ length: n }, (_, k) => (done[k] ? k : -1)), off = (k, q) => Math.hypot(k % N - q % N, ((k / N) | 0) - ((q / N) | 0));
    for (let go = 0; go < 2; go++) for (const [s, a, b] of [[1, 0, N], [-1, N - 1, -1]]) for (let j = a; j !== b; j += s) for (let i = a; i !== b; i += s) { const k = j * N + i; if (done[k]) continue; for (const [p, q] of [[-s, 0], [0, -s], [-s, -s], [s, -s]]) { const I = i + p, J = j + q; if (I < 0 || J < 0 || I >= N || J >= N) continue; const o = from[J * N + I]; if (o >= 0 && (from[k] < 0 || off(k, o) < off(k, from[k]))) from[k] = o; } }
    // (how high: from the most there is a little way out)
    const wash = new Float32Array(n); for (let k = 0; k < n; k++) if (done[k] && H[k] > -0.09) { const i = k % N, j = (k / N) | 0; let most = 0; for (let b = -8; b <= 8; b += 2) for (let a = -8; a <= 8; a += 2) { const q = (j + b) * N + i + a; if (i + a >= 0 && i + a < N && j + b >= 0 && j + b < N && done[q] && T[q] <= T[k]) most = Math.max(most, TALL * carry[q]); } wash[k] = 0.004 + 0.95 * most; }
    for (let k = 0; k < n; k++) if (!done[k]) { const o = from[k]; if (o < 0) { T[k] = 0; continue; } A[k] = wash[o]; B[k] = B[o]; } else if (H[k] > -0.05) A[k] = Math.max(A[k], wash[k] * smooth(-0.05, -0.012, H[k]) * 0.85);
    const soft = (M, times, only) => { for (let g = 0; g < times; g++) { const was = M.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (only(k)) M[k] = (was[k - 1] + was[k + 1] + was[k - N] + was[k + N] + 4 * was[k]) / 8; } } };
    soft(T, 6, (k) => !done[k]); soft(A, 10, (k) => !done[k]); soft(A, 4, () => true); soft(B, 3, () => true);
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
  longAt(x, z) { const L = this.uniforms.uLong.value; return L.y > 0 ? L.y * lift(L.x - this.T_(x, z) * LONG) : 0; }
  // s since the last wave got here, and how strong it is
  since(x, z) { const v = (this.time - this.T_(x, z)) / PERIOD; return (v - Math.floor(v)) * PERIOD; }
  // how high the sea stands here now (m), whether or not the ground is higher (the shader's seaAt)
  level(x, z) {
    const v = (this.time - this.T_(x, z)) / PERIOD, k = Math.floor(v), a = v - k, y = Math.min(1, a / WASH), b = this.broken(x, z), at = smooth(0.02, -0.28, this.land.shore(x, z)), wave = own(k) * Math.exp(-a * (4.6 + 1.4 * b)) + own(k + 1) * Math.exp((a - 1) * (6 + 9 * b)) - 0.2, wash = own(k) * 4 * y * (1 - y);
    return this.tall(x, z) * (wash + (wave - wash) * at) + this.longAt(x, z);
  }
}
