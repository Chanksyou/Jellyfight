// The hush: how the Sourmere's night ends, and how the Underbell comes to be its Boss (mire.js).
//
// In the last minute her deep breaths come one after another and the marsh lights lean to her (`near`, `lean`). At the night's end every sound stops, bugs and
// Elites fall asleep where they are (run.js startBossIntro: the block's `silent` and `sleeps`), and she breathes in: every pool runs to her
// (`uFall`: mire-water.js, mire-land.js `fallen`), the far ones first, and the last of the water carries the jelly along, by the nearest of her
// roots, to the foot of her. No cut and no fade. On the way in the ground clears for her (`uHer`), and what lies there makes way, in a burst of
// mud and mist, for the body she fights with (mire.her, if there is one). The bog stays dry until `mire.refill`, or the next night.
//
// All of it is worked out from how many seconds in it is (`at`), so it is the same at any frame rate.
//
// Her fight body is mire.her (underbell-model.js): `wake(k)` brings her up, 0..1, and the jelly, standing on her by then, is lifted with her (`floorAt`).
import * as THREE from 'three';
import { LOOK } from './look.js';
import { PLAY, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { HAZE } from './mire-horizon.js';
import { Dust } from './jungle-hollow.js';
import { FROM, STEP } from './mire-underbell.js';
import { Underbell } from './underbell.js';
import { IS_TOUCH } from './touch.js';

const { PI, atan2, exp, hypot, max, min, sin, cos, sqrt } = Math, TAU = PI * 2, clamp = (x) => max(0, min(1, x)), mix = (a, b, k) => a + (b - a) * k;
export const FOOT = 0.62, HERS = 1.08;        // m from the middle: where it puts the jelly down, and how much of the ground is hers in the fight
const ASIDE = 0.27;                           // rad round her from the root it came by: clear of it
const N = 72, CELL = 2 * PLAY / N, M = 160;   // squares across the map of ways to her roots; points along the way
const SEG = 110, WIDE = 0.2, TAIL = 1.5;      // the stream that runs with the jelly: how many pieces long, half its width, how far it trails behind (m)
const _p = new THREE.Vector3();

// from every square, which of the eight beside it is next on the easiest way to one of her roots and in along it: round what stands there, down
// rather than up. Worked out once, as the bog is made. { next (a square, or -1: here is a root), root (which, and which point of it) }
function waysIn({ land, bell, beds, snags }) {
  const far = new Float32Array(N * N).fill(1e9), next = new Int32Array(N * N).fill(-1), root = new Int32Array(N * N).fill(-1), H = new Float32Array(N * N), hard = new Float32Array(N * N), mid = (i) => (i + 0.5) * CELL - PLAY, square = (x, z) => max(0, min(N - 1, Math.floor((z + PLAY) / CELL))) * N + max(0, min(N - 1, Math.floor((x + PLAY) / CELL)));
  const things = [...Object.values(beds).flat().map((b) => ({ x: b.x, z: b.z, r: b.r + 0.05 })), ...snags.map((s) => ({ x: s.x, z: s.z, r: s.thick * 1.25 + 0.08 })), { x: 0, z: 0, r: 0.5 }];
  for (let k = 0; k < N * N; k++) { const x = mid(k % N), z = mid(k / N | 0); H[k] = land.at(x, z); hard[k] = things.some((s) => hypot(s.x - x, s.z - z) < s.r) ? 9 : 1; }
  bell.lines.forEach((L, who) => { for (let i = 0; i < L.x.length; i++) { const k = square(L.x[i], L.z[i]), d = 0.6 * i * STEP; if (hypot(L.x[i], L.z[i]) >= FOOT && max(Math.abs(L.x[i]), Math.abs(L.z[i])) < PLAY && d < far[k]) { far[k] = d; root[k] = who * 1000 + i; } } });
  for (let go = 0, more = true; more && go < 40; go++) {      // (sweeps to and fro, each square asking those beside it)
    more = false;
    for (let q = 0; q < N * N; q++) {
      const k = go % 2 ? N * N - 1 - q : q, i = k % N, j = k / N | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if ((!a && !b) || i + a < 0 || j + b < 0 || i + a >= N || j + b >= N) continue;
        const o = k + b * N + a, up = H[o] - H[k], d = far[o] + CELL * hypot(a, b) * (hard[k] + hard[o]) / 2 + (up > 0 ? 5 * up : -1.5 * up);
        if (d < far[k] - 1e-5) { far[k] = d; next[k] = o; root[k] = -1; more = true; }
      }
    }
  }
  return { next, root, square, mid, things };
}
// a line of points { x, z } again as M of them, evenly spaced
export function even(X, Z, n) {
  const x = new Float32Array(M), z = new Float32Array(M), s = [0]; for (let i = 1; i < n; i++) s.push(s[i - 1] + hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]));
  for (let i = 0, k = 1; i < M; i++) { const d = s[n - 1] * i / (M - 1); while (k < n - 1 && s[k] < d) k++; const u = clamp((d - s[k - 1]) / max(1e-9, s[k] - s[k - 1])); x[i] = mix(X[k - 1], X[k], u); z[i] = mix(Z[k - 1], Z[k], u); }
  return { x, z, long: s[n - 1] };
}

export class Hush {
  constructor(mire) {
    this.mire = mire; this.ways = waysIn(mire); this.on = false; this.t = this.k = this.lean = 0; this.way = null; this.there = false;
    [this.from, this.to] = LOOK.nums('mire-hush-ride', [0.3, 3.3]); [this.drinks, this.dry] = LOOK.nums('mire-hush-drink', [0.1, 2.6]);
    this.wakes = LOOK.num('mire-hush-wake', 1.3); this.clears = LOOK.num('mire-hush-clear', 1); [this.sway, this.lift, this.roll] = LOOK.nums('mire-hush-sway', [0.035, 0.022, 0.32]);
    this.last = LOOK.num('mire-hush-near', 60); this.muds = LOOK.list('mire-hush-splash', ['#2a2520', '#3d362e', '#5a5145']); this.shine = LOOK.num('mire-hush-light', 0.5);
    this.swims = { speed: 0, walkSpeed: 0.6, grounded: false, vy: 0, swim: 0, vel: new THREE.Vector3() };      // (character.js update)
    this.makeStream(); this.mist = new Dust({ ...mire.uniforms, uDust: { value: lit('mire-hush-mist', '#eef4f0') }, uSoft: { value: 3 } }); mire.root.add(this.mist.mesh);
  }

  block() {
    const { mire } = this, { land, bell } = mire, y = land.at(0, 0), L = bell.lines[3], i = L.x.findIndex((x, k) => hypot(x, L.z[k]) >= FOOT), R = HERS + 0.27, look = (n, d) => LOOK.num('underbell-camera-' + n, d);
    return {
      name: 'The Underbell', kind: 'underbell', brain: Underbell, line: 'She holds her breath.', lineLost: 'She kept what you left.', lineWon: 'She knows your beat.', falls: 'The Underbell rings again.', track: 'music-underbell', mire,
      arenaMin: [-R, y, -R], arenaMax: [R, y + 2, R], walls: [],
      playerStart: [L.x[i], y + 0.24, L.z[i]],
      view: { distance: look(`distance-1${IS_TOUCH ? '-phone' : ''}`, 0.95), pitch: look('tilt-1', 0.75), ahead: look('ahead-1', 0.25), wide: look('wide', 4), rise: 0, blur: look('blur', 0.25) },      // (how the ride is seen: as the fight is at first, so its camera only goes on: underbell.js)
      silent: true, sleeps: (x, z) => 0.9 + 0.35 * hypot(x, z),      // (those by her go under first, and all of them by the time the fight begins)
      pullSecs: this.to + 0.1, pull: (P, t, dt, player) => this.ride(P, t, dt, player), carried: () => this.there,
      enter: () => { this.on = true; this.at(this.to + 1); this.there = false; this.stream.visible = false; },
    };
  }

  // once a frame, whatever the run is doing (stage.tick): the last minute of the night; and a new one puts everything back
  tick(run) {
    this.run = run;
    if (run.phase !== 'explore') return;
    if (this.on) this.reset();
    this.mire.sigh.near = this.lean = smooth(run.duration - this.last, run.duration - this.last * 0.25, run.t);
  }
  update(glow) {
    this.mist.update(); if (!this.on) return;
    if (this.k > 0.12 && !this.mire.bell.gone) this.mire.bell.away(true);
    if (this.stream.visible) glow.hold(_p.copy(this.mire.ctx.P).setY(this.mire.ctx.P.y + 0.02), this.streamU.uFoamLit.value, 0.3, this.shine * 0.5 * this.streamU.uRun.value.z);
  }

  // everything but the jelly, t seconds in
  at(t) {
    const { mire } = this, U = mire.uniforms, F = U.uFall.value, { to } = this;
    this.t = t; F.x = clamp((t - this.drinks) / (this.dry - this.drinks)); F.y = 0; F.z = smooth(this.drinks, this.drinks + 0.6, t) * smooth(this.dry + 0.3, this.dry - 0.5, t); F.w = 0.9 * t + 0.55 * t * t;
    U.uHer.value = t > to - this.clears ? HERS * mix(0.36, 1, smooth(to - this.clears, to, t)) : 0;
    this.lean = 1 + smooth(0, 0.8, t) * smooth(to + 0.9, to, t); mire.sigh.draw(clamp(t / this.dry), 1.25);
    this.k = clamp((t - (to - this.wakes)) / this.wakes); if (this.k > 0) { mire.her.wakes = this.wakes; mire.her.wake(this.k); }
  }

  // the ride: P (player.position) is moved along; what it returns is how the jelly holds itself (character.js update). The same way every time from
  // the same place, `t` s in
  ride(P, t, dt, player) {
    const first = !this.way || t < this.t; if (first) this.start(P, player);
    const { mire, way: W, from, to, swims } = this, { land, bell } = mire, gone = bell.gone; this.on = true; this.at(t);
    const u = clamp((t - from) / (to - from)), [s, v] = this.gone(t), q = s / W.long * (M - 1), i = min(M - 2, q | 0), g = q - i;
    const dx = W.x[i + 1] - W.x[i], dz = W.z[i + 1] - W.z[i], l = hypot(dx, dz) || 1, free = sin(PI * min(1, u * 1.06)) ** 0.6 || 0, side = this.sway * free * sin(t * 3.7 + W.odd);
    P.x = mix(W.x[i], W.x[i + 1], g) - dz / l * side; P.z = mix(W.z[i], W.z[i + 1], g) + dx / l * side;
    const was = P.y; let floor = land.at(P.x, P.z);
    if (this.k > 0) for (let n = -2; n <= 2; n++) floor = max(floor, mire.her.floorAt(P.x * (1 + 0.08 * n), P.z * (1 + 0.08 * n)) + 0.004 - 0.07 * Math.abs(n));      // (up and over her rim, not into it)
    P.y = max(floor, mix(W.y0, mix(W.y[i], W.y[i + 1], g) + this.lift * free * (1 + 0.45 * sin(t * 5.3 + W.odd)), smooth(0, 0.75, t)));
    // it faces the way it goes, then her
    const ahead = atan2(dx, dz) + 0.35 * free * sin(t * 3.7 + W.odd + 1.2), turn = (a, b, k) => a + atan2(sin(b - a), cos(b - a)) * k;
    player.facing = turn(turn(W.face, ahead, smooth(from - 0.1, from + 0.8, t)), atan2(-P.x, -P.z), smooth(0.8, 1, u)); player.spin = this.roll * free * sin(t * 4.4 + W.odd * 2);
    swims.speed = v; swims.vel.set(dx / l * v, dt > 0 && !first ? (P.y - was) / dt : 0, dz / l * v); swims.vy = max(-1, min(1, swims.vel.y)); swims.swim = (t * 0.55) % 1;
    // the light runs in along her roots with it, and wakes what it goes by; foam and sparks come off the stream
    (bell.drink ||= { s: 0, k: 0 }).s = FROM + max(0, W.long - s) * smooth(1, 0.9, u) - 0.35 * smooth(0.9, 1, u); bell.drink.k = smooth(0, 1.2, t);
    this.streamU.uRun.value.set(s + 0.22 + 0.3 * smooth(0.7, 1, u), t, smooth(from - 0.1, from + 0.5, t) * smooth(to + 0.05, to - 0.5, t), v); this.stream.visible = true;
    for (; this.shed < s; this.shed += 0.07) { const a = this.shed * 40; mire.spark(P.x + 0.05 * sin(a), floor + 0.015, P.z + 0.05 * cos(a), 0.03, a % 3 > 1 ? 3 : 2); }
    if (this.lit < s) { this.lit = s + 0.25; mire.weave.pulse(P.x, P.z, 0.75); }
    if (this.k > 0.12 && !gone) { bell.away(true); this.splash(); }
    this.there = u >= 1;
    return swims;
  }
  // how far along it is `t` s in (m), and how fast (m/s): drawn off slowly, faster and faster, till it is inside her ring; and there set down
  gone(t) {
    const { long } = this.way, last = min(long, HERS - FOOT - 0.04), far = long - last, slow = 0.8, T = this.to - this.from - slow, over = min(2 * last / slow, 2.7 * far / T), a = clamp((t - this.from) / T), b = clamp((t - this.to + slow) / slow), R = this.where ||= [0, 0];
    if (b <= 0) { R[0] = far * (3 * a * a - 2 * a ** 3) + over * T * (a ** 3 - a * a); R[1] = far / T * 6 * a * (1 - a) + over * (3 * a * a - 2 * a); }
    else { R[0] = far + last * (3 * b * b - 2 * b ** 3) + over * slow * (b ** 3 - 2 * b * b + b); R[1] = last / slow * 6 * b * (1 - b) + over * (3 * b * b - 4 * b + 1); }
    return R;
  }
  start(P, player) {
    const { mire, ways: { next, root, square, mid, things } } = this, { land, bell } = mire, X = [P.x], Z = [P.z];
    let k = square(P.x, P.z); while (next[k] >= 0 && X.length < 400) { k = next[k]; X.push(mid(k % N)); Z.push(mid(k / N | 0)); }
    const L = bell.lines[Math.floor(root[k] / 1000)] || bell.lines[3], from = X.length; for (let i = max(0, root[k] % 1000); i >= 0 && hypot(L.x[i], L.z[i]) > FOOT; i--) { X.push(L.x[i]); Z.push(L.z[i]); }
    const last = X.length - 1, a = atan2(X[last], Z[last]), by = a + ASIDE * (sin(atan2(P.x, P.z) - a) < 0 ? -1 : 1); if (from < last) X.length = Z.length = max(from, last - 3); X.push(sin(by) * FOOT); Z.push(cos(by) * FOOT);
    const wide = L === bell.lines[3] ? 0.036 : 0.016; let { x, z } = even(X, Z, X.length);
    // its corners worn off, and never through what stands there
    for (let go = 0; go < 130; go++) {
      for (let i = 1; i < M - 1; i++) { x[i] += ((x[i - 1] + x[i + 1]) / 2 - x[i]) * 0.8; z[i] += ((z[i - 1] + z[i + 1]) / 2 - z[i]) * 0.8; }
      if (go % 10 === 9) for (const o of things) for (let i = 8; i < M - 1; i++) { const a = x[i] - o.x, b = z[i] - o.z, d = hypot(a, b); if (d < o.r) { x[i] = o.x + a / (d || 1) * o.r; z[i] = o.z + b / (d || 1) * o.r; } }
    }
    const W = this.way = even(x, z, M), y = W.y = new Float32Array(M), step = W.long / (M - 1); W.long = max(W.long, 1e-3); W.y0 = P.y; W.face = player.facing; W.odd = (P.x * 7.3 + P.z * 3.1) % TAU;
    // how high the water carries it: over the ground (and the root it follows), pouring down a face rather than dropping off it
    for (let i = 0; i < M; i++) { const px = W.x[i], pz = W.z[i], on = wide * smooth(from / X.length * 0.8, 1, i / M) * smooth(1, 0.8, i / M); y[i] = max(land.at(px, pz), land.at(px + 0.04, pz), land.at(px - 0.04, pz), land.at(px, pz + 0.04), land.at(px, pz - 0.04)) + on; }
    for (let i = 1; i < M; i++) y[i] = max(y[i], y[i - 1] - 0.75 * step);
    for (let i = M - 2; i >= 0; i--) y[i] = max(y[i], y[i + 1] - 1.1 * step);
    for (let i = 0; i < M; i++) y[i] = mix(y[i], land.at(W.x[i], W.z[i]), smooth(0.93, 1, i / (M - 1)));
    this.shed = this.lit = 0; player.velocity.set(0, 0, 0); player.flight = null; player.peakY = P.y; this.lay(W);
  }
  // what lay there goes, in a burst of mud and mist
  splash() {
    const { mire, run } = this, y = mire.bell.y; if (!run) return;
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.2 * sin(i * 5), r = i % 2 ? 0.36 : 0.14; this.mist.throw(_p.set(cos(a) * r, y + (i % 2 ? 0.03 : 0.26), sin(a) * r), i % 2 ? 0.22 : 0.3, 3, 0.34); mire.spark(cos(a) * r, y + 0.05, sin(a) * r, 0.05, 3); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; run.fx.burst(_p.set(cos(a) * 0.36, y + 0.06, sin(a) * 0.36), this.muds, 5, 0.008, 0.55, y); }
  }

  reset() {
    const { mire } = this, U = mire.uniforms; this.on = this.there = false; this.t = this.k = this.lean = 0; this.way = null; this.stream.visible = false;
    U.uFall.value.set(0, 0, 0, 0); U.uHer.value = 0; mire.sigh.still(); mire.bell.drink = null; mire.bell.away(false); mire.her.sleep();
    for (const p of mire.land.sours) p.gas = 0.3 + 0.5 * mire.random();
  }

  // --- the stream: a strip lying along the way, laid once as it starts; its shader draws only what is running past the jelly now
  makeStream() {
    const { root, uniforms } = this.mire, g = new THREE.BufferGeometry(), n = (SEG + 1) * 5, on = [], ix = [];
    for (let i = 0; i <= SEG; i++) for (let j = 0; j < 5; j++) { on.push(0, j / 2 - 1); if (i && j) { const k = i * 5 + j; ix.push(k - 6, k - 5, k - 1, k - 5, k, k - 1); } }
    g.setAttribute('position', this.lies = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aOn', this.along = new THREE.Float32BufferAttribute(on, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix);
    this.streamU = { ...uniforms, uRun: { value: new THREE.Vector4() }, uFoam: { value: lit('mire-hush-foam', '#cfd8d0') }, uFoamLit: { value: lit('mire-hush-glow', '#7fe0d0') }, uFoamK: { value: this.shine }, uLong: { value: 1 } };      // uLong: how long the way is (m); uRun: how far along its front is (m), s, how strong, m/s
    const m = this.stream = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'the last of the water', uniforms: this.streamU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec2 aOn; varying vec2 vOn; varying vec3 vAt;
        void main() { vOn = aOn; vAt = position; vec4 mvPosition = viewMatrix * vec4(position, 1.0); mvPosition.xyz *= 0.985; gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform vec4 uRun; uniform vec3 uFoam, uFoamLit; uniform float uFoamK, uLong; varying vec2 vOn; varying vec3 vAt;
        ${SHARED}${HAZE}
        void main() {
        #include <logdepthbuf_fragment>
        float back = uRun.x - vOn.x, v = vOn.y, q = vOn.x - uRun.x * 0.86;
        vec4 a = texture2D(uNoise, vec2(v * 0.16 + 0.2 + 0.03 * sin(vOn.x * 7.0), q * 0.5)), b = texture2D(uNoise, vec2(v * 0.45 + 0.7, q * 1.3 + 0.4));
        float wide = 1.0 - smoothstep(0.35, 0.95, abs(v) + 0.5 * (a.r - 0.5) + 0.25 * smoothstep(0.1, 0.0, back)), on = uRun.z * wide * smoothstep(0.0, 0.16, back + 0.14 * (b.r - 0.5)) * smoothstep(${TAIL.toFixed(2)}, 0.3, back + 0.5 * (a.a - 0.5)) * smoothstep(uLong, uLong - 0.22, vOn.x + 0.12 * (b.r - 0.5));
        if (on < 0.004) discard;
        vec3 eye = cameraPosition - vAt; float far = length(eye); eye /= far;
        vec3 n = normalize(vec3((a.g - 0.5) * 0.9, 1.0, (b.g - 0.5) * 0.9)), r = reflect(-eye, n), j = uJ + vec3(0.0, 0.05, 0.0) - vAt; r.y = abs(r.y); float d2 = dot(j, j);
        // threads drawn out along it, a boil of foam at its front
        float thread = smoothstep(0.07, 0.0, abs(a.g - 0.5)) * smoothstep(0.3, 0.62, b.r) + 0.8 * smoothstep(0.1, 0.0, abs(b.b - 0.5)) * smoothstep(0.42, 0.65, a.a), front = smoothstep(0.34, 0.03, back) * smoothstep(0.32, 0.6, b.g + 0.3 * b.b);
        float foam = clamp(thread * 0.75 + front, 0.0, 1.0);
        vec3 jelly = uJellyColor * uJellyLight / (d2 + 0.012), light = uSky * 0.7 + uMoon * canopy(vAt.xz) * 0.6 + jelly;
        vec3 col = hazeOf(r) * (0.15 + 0.85 * pow(1.0 - max(0.0, dot(n, eye)), 3.0)) + jelly * 0.4 * pow(max(0.0, dot(n, normalize(j * inversesqrt(d2 + 1e-6) + eye))), 24.0);
        col = mix(col, uFoam * light, foam * 0.8) + uFoamLit * uFoamK * uEmit * (0.14 * exp(-v * v * 9.0) + 0.5 * foam * exp(-v * v * 4.0)) * exp(-back * 1.6);
        float air = hazeAt(far), alpha = on * mix(0.6, 0.95, foam); col = mix(col, hazeOf(-eye), air);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor *= alpha; }`,
    }));
    m.name = 'the last of the water'; m.renderOrder = 1; m.frustumCulled = false; m.visible = false; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
  }
  lay(W) {
    const { land } = this.mire, at = this.lies.array, on = this.along.array, more = 0.24, long = this.streamU.uLong.value = W.long + more;      // (it runs on past where the jelly is put down, to her rim)
    for (let i = 0; i <= SEG; i++) {
      const s = long * i / SEG, q = min(1, s / W.long) * (M - 1), k = min(M - 2, q | 0), g = q - k, dx = W.x[k + 1] - W.x[k], dz = W.z[k + 1] - W.z[k], l = hypot(dx, dz) || 1, past = max(0, s - W.long), x = mix(W.x[k], W.x[k + 1], g) + dx / l * past, z = mix(W.z[k], W.z[k + 1], g) + dz / l * past, wide = WIDE * (1 + 0.18 * sin(s * 5.1 + W.odd)) * (1 - 0.4 * past / more);
      for (let j = 0; j < 5; j++) { const v = j / 2 - 1, o = i * 5 + j, a = x - dz / l * v * wide, b = z + dx / l * v * wide; at[o * 3] = a; at[o * 3 + 1] = max(land.at(a, b), mix(land.at(a, b), W.y[min(M - 1, Math.round(q))], 0.7 * (1 - v * v))) + 0.006; at[o * 3 + 2] = b; on[o * 2] = s; }
    }
    this.lies.needsUpdate = this.along.needsUpdate = true;
  }
}
