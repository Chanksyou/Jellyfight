// What the Morrowstrand's three walkers share (coast-crabs.js, coast-runners.js, coast-hatchlings.js): where on the sand a small thing may be and where the waves reach it, how
// it is lit (as the sand it stands on is: coast-sand.js), and one draw for all they leave on the ground: a crab's hole and what it threw out of it, their shadows, a hatchling's track.
import * as THREE from 'three';
import { CELL, HALF, N, PLAY, smooth } from './jungle-land.js';
import { SHARED } from './jungle-shader.js';
import { SKY } from './coast-horizon.js';
import { FLAT, WELL } from './coast-land.js';
import { upload } from './batch.js';

export const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = (rate, dt) => 1 - Math.exp(-rate * dt), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const mid = (i) => (i + 0.5) * CELL - HALF, square = (x, z) => clamp(Math.floor((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.floor((x + HALF) / CELL), 0, N - 1);

const ROUND = [1, -1, N, -N, N + 1, N - 1, 1 - N, -1 - N];      // the squares round one

// --- where they may be ------------------------------------------------------------------
// `map`: 0 nowhere (water, rock, a steep face, what stands there), 1 to cross only (a trail, an Elite's ground, the middle, the start), 2 to stay
export class Ground {
  constructor({ land, swell, rooted, ways, start }) {
    Object.assign(this, { land, swell }); const { H, W, rock } = land, map = this.map = new Uint8Array(N * N), washed = this.washed = new Uint8Array(N * N);
    const spot = (x, z, r, v) => { const q = Math.ceil(r / CELL), i0 = Math.floor((x + HALF) / CELL), j0 = Math.floor((z + HALF) / CELL); for (let j = Math.max(0, j0 - q); j <= Math.min(N - 1, j0 + q); j++) for (let i = Math.max(0, i0 - q); i <= Math.min(N - 1, i0 + q); i++) if (Math.hypot(mid(i) - x, mid(j) - z) < r) map[j * N + i] = Math.min(map[j * N + i], v); };
    for (let k = 0; k < N * N; k++) { const x = mid(k % N), z = mid((k / N) | 0); map[k] = Math.max(Math.abs(x), Math.abs(z)) > PLAY - 0.1 || W[k] > -1 || Math.max(rock[k * 4], rock[k * 4 + 1], rock[k * 4 + 2]) > 0.4 || land.slope(x, z, 0.04) > 0.62 ? 0 : 2; }
    for (const line of ways) for (const [x, z] of line) spot(x, z, 0.24, 1);
    for (const t of land.tops) spot(t.x, t.z, 0.78, 1);
    spot(start.x, start.z, 0.42, 1); spot(0, 0, FLAT + 0.1, 1); spot(0, 0, WELL + 0.1, 0);
    for (const p of land.river) spot(p.x, p.z, p.half + 0.04, 0);
    for (const p of rooted) spot(p.x, p.z, p.r + 0.03, 0);
    for (let k = 0; k < N * N; k++) washed[k] = map[k] === 2 && H[k] < swell.A[k] * 0.98 ? 1 : 0;      // (a common wave runs over it)
    // how far it is from each square up to sand no common wave reaches (m)
    const up = this.up = new Float32Array(N * N); for (let k = 0; k < N * N; k++) up[k] = map[k] === 2 && !washed[k] ? 0 : 9; for (const s of [1, -1]) for (let i = N + 1; i < N * N - N - 1; i++) { const k = s > 0 ? i : N * N - 1 - i; up[k] = Math.min(up[k], up[k - s] + CELL, up[k - s * N] + CELL, up[k - s * (N + 1)] + CELL * 1.414, up[k - s * (N - 1)] + CELL * 1.414); }
    this.spots = this.beaches();
  }
  may(x, z) { return this.map[square(x, z)]; }
  at(x, z) { return this.land.at(x, z); }
  square(x, z) { return square(x, z); }
  // can it go straight from here to there?
  clear(x, z, X, Z, least = 1) { const n = Math.ceil(Math.hypot(X - x, Z - z) / 0.025); for (let i = 1; i <= n; i++) if (this.may(x + (X - x) * i / n, z + (Z - z) * i / n) < least) return false; return true; }
  // how deep the sea will lie here `s` seconds from now (m; below 0: how far under the sand it is). The swell's own clock, put on
  deep(x, z, s = 0) { const S = this.swell, L = S.uniforms.uLong.value; S.time += s; L.x += s; const y = S.level(x, z); S.time -= s; L.x -= s; return y - this.land.at(x, z); }
  // will the sea be here, or anywhere on the way up from here, before one that runs at `fast` (m/s) could be past it, were it to start `s` seconds from now? (`spare`: s it wants to have left.
  // The way up is looked at as well: a wave comes at its own time to every square, and may be over that first)
  soon(x, z, fast, s = 0, spare = 0.3) {
    let k = square(x, z); for (let i = 0; i < 3; i++) if (this.deep(x, z, s + spare * i / 2) > -0.0006) return true;
    for (let i = 0, t = s; i < 6 && this.up[k] > 0; i++) { let next = k; for (const o of ROUND) if (this.up[k + o] < this.up[next]) next = k + o; if (next === k) break; t += (this.up[k] - this.up[next]) / fast; k = next; const X = mid(k % N), Z = mid((k / N) | 0); if (this.deep(X, Z, t) > -0.0006 || this.deep(X, Z, t + spare) > -0.0006) return true; }
    return false;
  }
  // which way is inland (the way out of still water), into `out`
  inland(x, z, out) { const e = 0.07, { shore } = this.land, a = shore(x + e, z) - shore(x - e, z), b = shore(x, z + e) - shore(x, z - e), l = Math.hypot(a, b) + 1e-6; out.x = a / l; out.z = b / l; return out; }
  // the beaches: places where a good patch of sand is washed by common waves, the best first: { x, z, n, sea: which way that is, wet: [the washed squares near by], dry: a place to rest above them }
  beaches() {
    const { washed, land } = this, some = [], out = [], v = { x: 0, z: 0 };
    for (let k = 0; k < N * N; k++) if (washed[k]) { let n = 0; for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) n += washed[k + b * N + a] || 0; some.push({ x: mid(k % N), z: mid((k / N) | 0), n }); }
    some.sort((a, b) => b.n - a.n);
    for (const p of some) {
      if (p.n < 9 || out.length > 9 || out.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.5)) continue;
      const wet = some.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.34); let sx = 0, sz = 0; for (const q of wet) { this.inland(q.x, q.z, v); sx -= v.x; sz -= v.z; } const l = Math.hypot(sx, sz) + 1e-6, sea = { x: sx / l, z: sz / l };
      let dry = null, best = 9; for (let b = -14; b <= 14; b++) for (let a = -14; a <= 14; a++) { const x = p.x + a * CELL, z = p.z + b * CELL, d = Math.hypot(x - p.x, z - p.z), h = land.at(x, z); if (d > 0.7 || this.may(x, z) < 2 || washed[square(x, z)] || h > 0.2 || h < 0.02) continue; let room = 0; for (let i = 0; i < 8; i++) if (this.may(x + 0.12 * Math.cos(i * TAU / 8), z + 0.12 * Math.sin(i * TAU / 8)) === 2) room++; const s = d + 2 * land.slope(x, z, 0.08) + 0.12 * (8 - room) + 4 * Math.max(0, swell_(this, x, z) + 0.012 - h); if (s < best) { best = s; dry = { x, z }; } }
      if (dry) out.push({ x: p.x, z: p.z, n: p.n, sea, wet, dry });
    }
    return out;
  }
}
const swell_ = (g, x, z) => g.swell.tall(x, z);

// Springs: each of an animal's joints goes to where it is wanted as a weight on a spring does. `quick`: how fast each is (1/s); v: where they are, s: how fast they go, to: where they are wanted
export function springs(o, quick, dt, rate = 1) { const { v, s, to } = o; for (let i = 0; i < v.length; i++) { const w = quick[i] * rate, d = v[i] - to[i], q = (s[i] + w * d) * dt, e = Math.exp(-w * dt); v[i] = to[i] + (d + q) * e; s[i] = (s[i] - w * q) * e; } }

// --- how they are lit --------------------------------------------------------------------
export const HEAD = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uPaint;
centroid varying vec3 vAt, vN, vTint; centroid varying vec4 vOn;       // vOn: how much of the sky reaches it, how dark it lies here, the mist, and how much of it the water over it leaves
vec3 turned(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void spin(inout vec2 a, float r) { float s = sin(r), c = cos(r); a = vec2(a.x * c - a.y * s, a.x * s + a.y * c); }
${SHARED}
// a pipe from a by b to c: position.xy goes round it; u how far along (needs at_, no_)
vec3 at_, no_;
void pipe(vec3 a, vec3 b, vec3 c, float u, float thick) {
  vec3 T = normalize(u < 0.45 ? b - a : u > 0.55 ? c - b : c - a), X = normalize(cross(T, vec3(0.02, 0.31, 0.95))), Y = cross(X, T);
  no_ = X * position.x + Y * position.y; at_ = (u < 0.5 ? mix(a, b, u * 2.0) : mix(b, c, u * 2.0 - 1.0)) + no_ * thick;
}
void stand(vec3 at, float foot, float size, float sea) {      // foot: how high the ground is under it; sea: how high the water stands there
  vec2 m = onMap(at.xz); float up = at.y - foot; vec4 mvPosition = viewMatrix * vec4(at, 1.0);
  vOn = vec4(smoothstep(-0.25, 0.7, up / size), texture2D(uPaint, m).g, mistAt(at, max(0.0, up), texture2D(uGlowMap, m).a), exp(-max(0.0, sea - at.y) * 11.0 / max(0.2, normalize(cameraPosition - at).y))); vAt = at;
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
export const LIGHT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
centroid varying vec3 vAt, vN, vTint; centroid varying vec4 vOn;
${SHARED}
${SKY}
vec3 lightOn(vec3 n, float open_, float dark) {
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d = dot(j, j);
  return mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.38 * dark) * open_ + uMoon * max(0.0, dot(n, uMoonDir) * 0.86 + 0.08) * (1.0 - 0.88 * dark) * mix(0.55, 1.0, open_) * (1.0 + 0.35 * uDawn) + uJellyColor * uJellyLight * 1.25 / (d + uJellySoft.x) * (0.25 + 0.75 * max(0.0, dot(j / sqrt(d + 1e-6), n)));
}
vec3 shown(vec3 col, vec3 n, float gloss) {
  vec3 eye = cameraPosition - vAt; float far = length(eye); eye /= far;
  col = col * lightOn(n, vOn.x, vOn.y) + (uMoon * (1.0 - vOn.y) * pow(max(0.0, dot(n, normalize(eye + uMoonDir))), 28.0) + uSky * 0.12 * pow(max(0.0, dot(n, normalize(eye + vec3(0.0, 1.0, 0.0)))), 18.0)) * gloss;
  return mix(mix(col, mistLit(vec3(0.0)), vOn.z), hazeOf(-eye), hazeAt(far));
}`;
export const FOOT = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// One kind of thing, many times over: `names` are its numbers, four to a name. `rows` are written from the front, and sent with `send(n)`
export function many(root, name, geometry, names, most, uniforms, vertexShader, fragmentShader, order = -1, more = {}) {
  const w = names.length * 4, data = new THREE.InstancedInterleavedBuffer(new Float32Array(most * w), w).setUsage(THREE.DynamicDrawUsage), m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ name, uniforms, vertexShader, fragmentShader, transparent: true, ...more }));
  names.forEach((n, i) => geometry.setAttribute(n, new THREE.InterleavedBufferAttribute(data, 4, i * 4)));
  geometry.instanceCount = 0; m.name = name; m.renderOrder = order; m.frustumCulled = m.visible = false; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
  return { m, rows: data.array, wide: w, most, triangles: geometry.index.count / 3, n: 0, send(n) { this.n = n; geometry.instanceCount = n; m.visible = n > 0; if (n) upload(data, n * w); } };
}
// a shape out of parts: each a sheet of rows x round corners, f(u, v) -> [position, normal, aPart (4)]
export class Shape {
  constructor() { this.at = []; this.nor = []; this.part = []; this.ix = []; }
  sheet(rows, round, f) { const { at, nor, part, ix } = this, from = at.length / 3, w = round + 1; for (const u of rows) for (let j = 0; j <= round; j++) { const [p, n, q] = f(u, j / round); at.push(...p); nor.push(...n); part.push(...q); } for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < round; j++) { const q = from + i * w + j; ix.push(q, q + 1, q + w, q + 1, q + w + 1, q + w); } return this; }
  // a pipe the shader lays: `who` is the part, its side, which of them; u goes along it
  pipe(rows, round, thick, ...who) { return this.sheet(rows, round, (u, v) => [[Math.cos(v * TAU), Math.sin(v * TAU), thick(u)], [0, 0, 0], [...who, u]]); }
  // an egg along z, from behind to before: r(u) how wide and how high it is there (of its half width and height), and how its middle lies
  egg(rows, round, [x, y, z], who, r = (u) => Math.sin(Math.PI * u), middle = () => 0) {
    const P = (u, a) => { const k = r(u); return [Math.cos(a) * k * x, Math.sin(a) * k * y + middle(u), (2 * u - 1) * z]; }, e = 1e-3, A = new THREE.Vector3(), B = new THREE.Vector3();
    return this.sheet(rows, round, (u, v) => { const a = v * TAU, q = clamp(u, 0.02, 0.98), p = P(q, a), b = P(q + e, a), c = P(q, a + e), n = B.set(c[0] - p[0], c[1] - p[1], c[2] - p[2]).cross(A.set(b[0] - p[0], b[1] - p[1], b[2] - p[2])).normalize(); return [P(u, a), n.toArray(), [...who, u]]; });
  }
  done() { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 4)); g.setIndex(this.ix); return g; }
}

// --- what lies on the sand ---------------------------------------------------------------
export const HOLE = 0, SHADE = 1, TRACK = 2, NEST = 3;
const MARK_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
uniform sampler2D uPaint; uniform highp sampler2D uLand;
attribute vec4 aAt, aHow, aOwn;      // where (x, z), which way it runs, its kind · from and to along that (m), half as wide, how strong · a number of its own; a shade: how high up what throws it is, and half as long and wide as that is
varying vec3 vAt; varying vec2 vQ; flat varying vec4 vHow, vOwn; varying float vDark;
void main() {
  vec2 d = vec2(sin(aAt.z), cos(aAt.z)); vQ = vec2(mix(aHow.x, aHow.y, position.x), position.z * aHow.z); vec2 p = aAt.xy + d * vQ.x + vec2(d.y, -d.x) * vQ.y;
  vAt = vec3(p.x, texture2D(uLand, onMap(p)).r + 0.0012, p.y); vHow = vec4(aAt.w, aHow.w, d); vOwn = aOwn; vDark = texture2D(uPaint, onMap(p)).g;
  // (it lies on the sand, though that is a little bent: each corner comes a little nearer along the line it is seen on, which moves nothing in the picture and serves every kind of depth buffer)
  vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); mvPosition.xyz *= 1.0 - min(0.3, 0.018 / length(mvPosition.xyz)); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const MARK_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform vec3 uSandA, uSandB; varying vec3 vAt; varying vec2 vQ; flat varying vec4 vHow, vOwn; varying float vDark;
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 lit_(vec3 n) { vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d = dot(j, j); return mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.38 * vDark) + uMoon * max(0.0, dot(n, uMoonDir) * 0.86 + 0.06) * (1.0 - 0.88 * vDark) * (1.0 + 0.35 * uDawn) + uJellyColor * uJellyLight * 1.25 / (d + uJellySoft.x) * max(0.0, dot(j / sqrt(d + 1e-6), n)); }
// how much sand lies thrown at q (the hole's own frame: it was thrown along +x), and pellets of it: normal in xz, cover in y; and the dark beside each
void pellets(vec2 q, float size, float seed, vec2 sun, inout vec3 ball, inout float under) {
  vec2 c = floor(q / size); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = c + vec2(float(i), float(j)), at = (o + 0.5 + 0.7 * (vec2(dice(o + seed), dice(o + seed + 9.0)) - 0.5)) * size; float own = dice(o + seed + 31.0), r = size * (0.2 + 0.24 * own * own);
    float way = abs(atan(at.y, at.x + 0.006)), much = smoothstep(1.1, 0.15, way + 0.25 * own) * smoothstep(0.053, 0.044, abs(at.y)) * smoothstep(0.08, 0.018, at.x) * smoothstep(0.008, 0.018, length(at)) * smoothstep(0.3, 0.62, texture2D(uNoise, at * 9.0 + seed).g + 0.12); if (dice(o + seed + 3.0) > much * 0.8) continue;
    vec2 e = (q - at) / r; float l = dot(e, e); if (l < 1.0) ball = vec3(e.x, 1.0, e.y); e = (q - at + sun * r * 1.1) / (r * 1.15); under = max(under, smoothstep(1.0, 0.3, dot(e, e)));
  }
}
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = vQ, d = vHow.zw; float a = 0.0, far = distance(cameraPosition, vAt), px = max(length(dFdx(vAt)), length(dFdy(vAt))), fine = smoothstep(0.0022, 0.0009, px); vec3 c = vec3(0.0);
  vec4 g = texture2D(uNoise, vAt.xz * 6.3 + vOwn.x), h = texture2D(uNoise, vAt.xz * 23.0);
  if (vHow.x < 0.5) {                          // a hole: a dark mouth with a worn lip, and what was carried out of it lying in a fan
    vec2 s = normalize(uMoonDir.xz), sun = vec2(dot(s, d), dot(s, vec2(d.y, -d.x))); float r = length(q * vec2(0.92, 1.1)) + 0.004 * (h.g - 0.5), R = 0.0096 * (0.88 + 0.24 * vOwn.x), mouth = smoothstep(R, R * 0.72, r), lip = smoothstep(R * 2.1, R, r) * (1.0 - mouth);
    vec3 ball = vec3(0.0); float under = 0.0; pellets(q, 0.0052, vOwn.x * 40.0, sun, ball, under); pellets(q, 0.0034, vOwn.x * 40.0 + 7.0, sun, ball, under);
    vec3 sand = mix(uSandA, uSandB, 0.75 + 0.6 * (h.b - 0.5)), n = vec3(0.0, 1.0, 0.0); float thrown = smoothstep(1.2, 0.2, abs(atan(q.y, q.x + 0.006)) + 0.5 * (g.g - 0.5)) * smoothstep(0.085, 0.02, q.x + 0.03 * (g.r - 0.5)) * smoothstep(-0.004, 0.012, q.x);
    float side = dot(q / max(r, 1e-4), sun); a = 0.3 * lip * smoothstep(0.1, 0.9, side) + 0.4 * under * fine * (1.0 - ball.y) + 0.12 * thrown * (0.5 + h.r) * fine; c = vec3(0.0);        // (shade first, and then what is lit over it; from further off, one pale patch)
    float pale = 0.6 * thrown * smoothstep(0.25, 0.6, g.g + 0.2 * h.r) * (1.0 - fine); a = max(a, pale); c = sand * 1.35 * lit_(n) * pale / max(a, 1e-3);
    float on = max(ball.y * fine, 0.4 * lip * smoothstep(0.0, -0.8, side)); if (on > 0.0) { if (ball.y > 0.5) n = normalize(vec3(ball.x * d.x + ball.z * d.y, 1.6 * sqrt(max(0.05, 1.0 - dot(ball.xz, ball.xz))), ball.x * d.y - ball.z * d.x) + 0.7 * vec3(h.r - 0.5, 0.0, h.g - 0.5)); else n = normalize(vec3(uMoonDir.x, 1.2, uMoonDir.z)); vec3 l = sand * 1.05 * lit_(n); c = mix(c * a, l, on) / max(max(a, on), 1e-3); a = max(a, on); }
    vec3 deep = uSandA * 0.17 * lit_(vec3(0.0, 1.0, 0.0)) * (1.0 + 2.5 * smoothstep(0.2, 1.0, -side) * smoothstep(R * 0.4, R, r)); c = mix(c, deep, mouth); a = mix(a, mix(0.62, 0.9, fine), mouth);
  } else if (vHow.x < 1.5) {                   // a shade: the dark right under a thing, and the long soft one the low light throws off it
    float up = vOwn.y * length(uMoonDir.xz) / uMoonDir.y, soft = 1.0 + up * 5.0; vec2 e = vec2(q.x - up, q.y) / (vOwn.zw * vec2(1.5, 1.0) * soft); float body = exp(-dot(e, e) * 1.5) / soft, stalk = exp(-pow(q.y / 0.0022, 2.0)) * smoothstep(-0.002, 0.004, q.x) * smoothstep(up, up * 0.6, q.x) * 0.4 * step(0.012, vOwn.y);
    vec2 u = q / (vOwn.zw * 1.15 + 0.002); a = max(max(body, stalk) * 0.8 * (1.0 - 0.9 * vDark), 0.62 * exp(-dot(u, u) * 1.6) * smoothstep(0.03, 0.004, vOwn.y - vOwn.w));
  } else if (vHow.x < 2.5) {                   // a hatchling's track: the commas its flippers left, turn about, and its shell's drag between them
    vec2 s = normalize(uMoonDir.xz), sun = vec2(dot(s, d), dot(s, vec2(d.y, -d.x))); float to = 0.0; for (int k = 0; k < 2; k++) { vec2 p = q + (k == 0 ? vec2(0.0) : sun * 0.0016); float side = p.y > 0.0 ? 0.5 : 0.0, w = abs(p.y), x = (p.x + 0.35 * (w - 0.006)) / 0.0125 + side, m = smoothstep(0.42, 0.12, abs(fract(x) - 0.5) + 0.35 * (h.g - 0.5)) * smoothstep(0.0035, 0.006, w) * smoothstep(0.0155, 0.011, w + 0.004 * (h.r - 0.5)); m = max(m, 0.55 * smoothstep(0.003, 0.001, w)); to = k == 0 ? m : to; if (k == 1) a = to * 0.3 + max(0.0, m - to) * -0.12; }
    float shows = smoothstep(0.004, 0.0018, px); a = mix(0.05 * smoothstep(0.016, 0.008, abs(q.y)), a, shows); if (a < 0.0) { c = uSandB * 1.25 * lit_(vec3(0.0, 1.0, 0.0)); a = -a * 2.0; } a *= smoothstep(vOwn.y, vOwn.y - 0.006, abs(q.x)) * (0.6 + 0.8 * g.g);
  } else {                                     // sand that has been stirred from below
    float r = length(q) + 0.02 * (g.g - 0.5), lumps = (h.g - 0.5) * 0.9 + (texture2D(uNoise, vAt.xz * 51.0).b - 0.5) * 0.7; a = smoothstep(0.05, 0.02, r) * (0.18 + 0.6 * max(0.0, lumps)); c = vec3(0.0);
  }
  a *= vHow.y * (1.0 - hazeAt(far)); if (a < 0.004) discard;
  gl_FragColor = vec4(c, min(a, 1.0));
${FOOT}`;
export class Marks {
  constructor(root, uniforms, most) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 1, 0, -1, 0, 0, 1, 1, 0, 1], 3)); g.setIndex([0, 2, 1, 1, 2, 3]); this.of = many(root, 'marks on the sand', g, ['aAt', 'aHow', 'aOwn'], most, uniforms, MARK_VERTEX, MARK_FRAGMENT, -1.5, { depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }); this.n = 0; const d = uniforms.uMoonDir.value; this.away = Math.atan2(-d.x, -d.z); this.long = Math.hypot(d.x, d.z) / d.y; }
  put(kind, x, z, yaw, from, to, wide, strong, own, a = 0, b = 0, c = 0) { const { rows, most } = this.of; if (this.n >= most || strong <= 0) return; const o = this.n++ * 12; rows[o] = x; rows[o + 1] = z; rows[o + 2] = yaw; rows[o + 3] = kind; rows[o + 4] = from; rows[o + 5] = to; rows[o + 6] = wide; rows[o + 7] = strong; rows[o + 8] = own; rows[o + 9] = a; rows[o + 10] = b; rows[o + 11] = c; }
  // what something at (x, z) throws, `high` over the ground, half `l` by `w`
  shade(x, z, high, l, w, strong) { const up = high * this.long, soft = 1 + up * 5; this.put(SHADE, x, z, this.away, -1.6 * l, up + 2.2 * l * soft, 1.7 * w * soft + 0.002, strong, 0, high, l, w); }
  send() { this.of.send(this.n); this.n = 0; }
}
